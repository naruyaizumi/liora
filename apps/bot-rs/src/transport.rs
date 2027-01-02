//! WhatsApp transport: whatsapp-rust Bot lifecycle, authentication (QR /
//! pairing code), bounded event delivery, reconnection via bot.run(), and
//! graceful shutdown via Client::shutdown. Produces normalized
//! messaging::InboundMessage values for the command router; contains no
//! command or AI logic.

use crate::commands::Router;
use crate::config::Config;
use std::sync::Arc;
use whatsapp_rust::pair_code::PairCodeOptions;
use whatsapp_rust::prelude::*;

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub struct Transport {
    pub bot: Bot,
    pub tracker: std::sync::Arc<crate::diag::ConnTracker>,
}

pub async fn build(config: &Config, router: Arc<Router>) -> anyhow::Result<Transport> {
    let db_path = config.protocol_db_path();
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let tracker = std::sync::Arc::new(crate::diag::ConnTracker::new());
    let backend = SqliteStore::open(db_path.to_string_lossy().as_ref()).await?;
    tracing::info!(path = %db_path.display(), "opened protocol store");

    let mut builder = Bot::builder()
        .with_backend(backend)
        .with_event_delivery(EventDelivery::BoundedConcurrent {
            capacity: 256,
            max_concurrency: 8,
        })
        .on_qr_code({
            let tracker = std::sync::Arc::clone(&tracker);
            move |code, timeout| {
                let tracker = std::sync::Arc::clone(&tracker);
                async move {
                    tracker.transition(crate::diag::ConnState::AwaitingQrScan {
                        issued_at_ms: now_ms(),
                    });
                    tracing::info!(?timeout, "pairing QR issued (render and scan it)");
                    println!("Scan to pair:\n{code}");
                }
            }
        })
        .on_pair_code({
            let tracker = std::sync::Arc::clone(&tracker);
            move |code, _timeout| {
                let tracker = std::sync::Arc::clone(&tracker);
                async move {
                    tracker.transition(crate::diag::ConnState::AwaitingPairCode {
                        issued_at_ms: now_ms(),
                    });

                    let pretty = code
                        .chars()
                        .collect::<Vec<_>>()
                        .chunks(4)
                        .map(|c| c.iter().collect::<String>())
                        .collect::<Vec<_>>()
                        .join("-");
                    tracing::info!(pair_code = %pretty, "pairing code");
                }
            }
        })
        .on_pair_code_error(|err, _client| async move {
            tracing::warn!(rejection = ?err.rejection, "pairing code request failed");
        })
        .on_connected({
            let tracker = std::sync::Arc::clone(&tracker);
            move |_client| {
                let tracker = std::sync::Arc::clone(&tracker);
                async move {
                    tracker.transition(crate::diag::ConnState::Connected);
                    tracing::info!("connected to WhatsApp");
                }
            }
        })
        .on_logged_out({
            let tracker = std::sync::Arc::clone(&tracker);
            move |_| {
                let tracker = std::sync::Arc::clone(&tracker);
                async move {
                    tracker.transition(crate::diag::ConnState::LoggedOut);
                    tracing::error!("logged out / unlinked");
                }
            }
        })
        .on_message(move |ctx| {
            let router = Arc::clone(&router);
            async move {
                router.handle(ctx).await;
            }
        })
        // Non-message lifecycle events: structured observability only, no
        // routing. Verified against wacore 0.9.0 `Event`/`EventKind`.
        .on_event_for(
            &[
                whatsapp_rust::wacore::types::events::EventKind::GroupUpdate,
                whatsapp_rust::wacore::types::events::EventKind::Receipt,
                whatsapp_rust::wacore::types::events::EventKind::ServerAck,
            ],
            |event, _client| async move {
                use whatsapp_rust::wacore::types::events::Event;
                match &*event {
                    Event::GroupUpdate(g) => tracing::debug!(
                        group = %g.group_jid,
                        participant = ?g.participant,
                        action = g.action_index,
                        "group update"
                    ),
                    Event::Receipt(r) => tracing::trace!(
                        chat = %r.source.chat,
                        count = r.message_ids.len(),
                        r#type = ?r.r#type,
                        "receipt"
                    ),
                    Event::ServerAck(a) => tracing::trace!(id = %a.id, "server ack"),
                    _ => {}
                }
            },
        );

    if let Some(number) = &config.pairing_number {
        builder = builder.with_pair_code(PairCodeOptions {
            phone_number: number.clone(),
            custom_code: config.pairing_code.clone(),
            ..Default::default()
        });
    }

    let bot = builder.build().await?;
    Ok(Transport { bot, tracker })
}

/// WS close codes that are terminal for the session, mirroring the Bun
/// bot's TERMINAL_CODES (loggedOut 401, forbidden 403, multideviceMismatch
/// 440, connectionReplaced 428). Exit code 78 matches the Bun runtime.
#[allow(dead_code)] // documented terminal set; exit_code_for classifies via diag::classify_close_code
pub const TERMINAL_WS_CODES: &[u16] = &[401, 403, 428, 440];
pub const EXIT_TERMINAL: i32 = 78;

/// Map a run completion reason to a process exit code, mirroring main.ts.
pub fn exit_code_for(reason: &RunCompletionReason) -> i32 {
    match reason {
        RunCompletionReason::ShutdownRequested => 0,
        RunCompletionReason::AutoReconnectDisabled { connection, .. } => {
            let code = match connection {
                Some(whatsapp_rust::wacore::net::DisconnectReason::ServerClose {
                    code: Some(c),
                    ..
                }) => *c,
                _ => return 1,
            };
            match crate::diag::classify_close_code(code) {
                crate::diag::ErrorClass::LoggedOut
                | crate::diag::ErrorClass::ConnectionReplaced
                | crate::diag::ErrorClass::Forbidden { .. } => EXIT_TERMINAL,
                crate::diag::ErrorClass::Transient { .. } | crate::diag::ErrorClass::Shutdown => 1,
            }
        }
        _ => 1,
    }
}

impl Transport {
    pub fn client(&self) -> Arc<Client> {
        self.bot.client()
    }

    /// Run the bot until completion (logout or shutdown requested elsewhere).
    pub async fn run(self) -> RunCompletionReason {
        self.bot.run().await
    }

    /// Graceful shutdown: request client shutdown, then await the run task
    /// with a bounded timeout (mirrors the Bun bot's 5s disconnect budget,
    /// widened to 15s to cover the 10s command drain).
    pub async fn shutdown(
        client: Arc<Client>,
        run: tokio::task::JoinHandle<RunCompletionReason>,
        timeout: std::time::Duration,
    ) {
        let mem = client.memory_report().await;
        let res = client.resource_report().await;
        tracing::info!(?mem, ?res, "resource report at shutdown");
        let report = client.shutdown().await;
        tracing::info!(?report, "client shutdown requested");
        match tokio::time::timeout(timeout, run).await {
            Ok(Ok(reason)) => {
                let code = exit_code_for(&reason);
                tracing::info!(?reason, code, "bot run completed");
            }
            Ok(Err(e)) => tracing::error!(error = %e, "bot run task failed"),
            Err(_) => tracing::warn!("bot run did not finish within shutdown timeout"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use whatsapp_rust::wacore::net::DisconnectReason;

    #[test]
    fn terminal_codes_map_to_78() {
        for code in [401u16, 403, 428, 440] {
            let reason = RunCompletionReason::AutoReconnectDisabled {
                connection: Some(DisconnectReason::ServerClose {
                    code: Some(code),
                    reason: String::new(),
                }),
                connect_error: None,
                protocol_error: None,
            };
            assert_eq!(exit_code_for(&reason), EXIT_TERMINAL, "code {code}");
        }
    }

    #[test]
    fn non_terminal_and_shutdown_codes() {
        assert_eq!(exit_code_for(&RunCompletionReason::ShutdownRequested), 0);
        let transient = RunCompletionReason::AutoReconnectDisabled {
            connection: Some(DisconnectReason::ServerClose {
                code: Some(500),
                reason: String::new(),
            }),
            connect_error: None,
            protocol_error: None,
        };
        assert_eq!(exit_code_for(&transient), 1);
        assert_eq!(exit_code_for(&RunCompletionReason::Stopped), 1);
    }
}
