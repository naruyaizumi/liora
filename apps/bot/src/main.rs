//! Liora Rust runtime entry point (Stage 1+2): config, logging, storage,
//! transport lifecycle, graceful shutdown.

mod commands;
mod config;
#[allow(dead_code)] // observability wired into transport; more transitions land with live reconnect
mod diag;
#[allow(dead_code)] // fetch layer lands with the live downloader plugins
mod downloader;
#[allow(dead_code)] // pure file-inspection helpers for the owner file-manager port
mod fileinspect;
#[allow(dead_code)] // message filters; moderation wiring lands with live group handling
mod filter;
#[allow(dead_code)] // group/community subcommand tables wired via plugins.rs
mod group;
#[allow(dead_code)] // group metadata formatting/toggles for the group plugin ports
mod groupmeta;
#[allow(dead_code)] // owner identity matching (phone/LID)
mod identity;
#[allow(dead_code)] // bounded job slots for the media pipeline
mod limiter;
#[allow(dead_code)] // media classification; download/upload pipeline is live
mod media;
mod messaging;
#[allow(dead_code)] // pin/RSVP/gate tables for the tool-msg port
mod msgaction;
#[allow(dead_code)] // owner command tables; live app-state calls pending
mod owner;
mod plugins;
mod router;
#[allow(dead_code)] // SSRF guard for the live safe-fetch path
mod ssrf;
#[allow(dead_code)] // EXIF muxing lands with the live media pipeline
mod sticker;
mod storage;
#[allow(dead_code)] // consumed by the group/owner/tool plugin ports
mod subcommand;
mod transport;
#[allow(dead_code)] // upload-service response parsers; HTTP upload is external
mod uploader;
mod webhook;

use std::sync::Arc;

/// Crate version reported by `--version` and startup logs.
pub const VERSION: &str = env!("CARGO_PKG_VERSION");

/// Returns true when the first CLI argument asks for the version banner.
fn wants_version(arg: Option<&str>) -> bool {
    matches!(arg, Some("--version") | Some("-V"))
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    if wants_version(std::env::args().nth(1).as_deref()) {
        println!("liora {VERSION}");
        return Ok(());
    }
    let config = config::Config::from_env()?;
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| {
                format!("liora={},whatsapp_rust=info", config.log_level).into()
            }),
        )
        .init();

    tracing::info!(version = VERSION, ?config.database_dir, self_mode = config.self_mode, "starting Liora (rust)");

    let cold = Arc::new(storage::ColdStore::open(
        &config.app_db_path(),
        config.store_retention_days,
        config.store_max_messages,
    )?);
    let hot = Arc::new(storage::HotStore::new(
        config.hot_max_entries,
        config.hot_max_bytes,
    ));
    tracing::info!(
        entries = config.hot_max_entries,
        bytes = config.hot_max_bytes,
        "hot store bounded"
    );

    let router = Arc::new(commands::Router::new(
        Arc::new(config.clone()),
        Arc::clone(&cold),
        hot,
    ));

    if let Some(secret) = config.github_webhook_secret.clone() {
        if !secret.trim().is_empty() {
            let listener = tokio::net::TcpListener::bind(("0.0.0.0", 3000)).await?;
            tracing::info!(port = 3000, "webhook listening");
            tokio::spawn(webhook::serve(
                listener,
                secret,
                Arc::new(webhook::DeliveryCache::new(webhook::DELIVERY_CACHE_SIZE)),
            ));
        } else {
            tracing::warn!("webhook disabled: GITHUB_WEBHOOK_SECRET is empty");
        }
    } else {
        tracing::warn!("webhook disabled: GITHUB_WEBHOOK_SECRET is not set");
    }

    let transport = transport::build(&config, Arc::clone(&router)).await?;

    if std::env::var("LIORA_DRY_RUN").as_deref() == Ok("1") {
        tracing::info!(
            state = transport.tracker.state().label(),
            "LIORA_DRY_RUN=1: transport built and wired; exiting before connecting"
        );
        return Ok(());
    }

    let client = transport.client();
    let metrics = tokio::spawn(periodic_metrics(Arc::clone(&client)));
    let mut run = tokio::spawn(transport.run());

    let mut sigterm = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())?;
    let mut sighup = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::hangup())?;

    tokio::select! {
        _ = tokio::signal::ctrl_c() => tracing::info!("SIGINT received"),
        _ = sigterm.recv() => tracing::info!("SIGTERM received"),
        _ = sighup.recv() => tracing::info!("SIGHUP received"),
        reason = &mut run => tracing::info!(?reason, "run completed before signal"),
    }

    metrics.abort();
    let remaining = router_drain(&router, std::time::Duration::from_secs(10)).await;
    if remaining > 0 {
        tracing::warn!(
            remaining,
            "shutdown drain timed out with handlers still running"
        );
    }
    transport::Transport::shutdown(client, run, std::time::Duration::from_secs(15)).await;
    cold.prune()?;
    tracing::info!("Liora (rust) stopped");
    Ok(())
}

async fn router_drain(router: &Arc<commands::Router>, timeout: std::time::Duration) -> usize {
    router.drain(timeout).await
}

async fn periodic_metrics(client: Arc<whatsapp_rust::prelude::Client>) {
    let mut tick = tokio::time::interval(std::time::Duration::from_secs(60));
    loop {
        tick.tick().await;
        let mem = client.memory_report().await;
        let res = client.resource_report().await;
        let stats = client.stats();
        tracing::info!(?mem, ?res, ?stats, "periodic resource report");
    }
}

#[cfg(test)]
mod tests {
    use super::wants_version;

    #[test]
    fn version_flag_recognized() {
        assert!(wants_version(Some("--version")));
        assert!(wants_version(Some("-V")));
        assert!(!wants_version(Some("--help")));
        assert!(!wants_version(None));
    }

    #[test]
    fn version_matches_crate() {
        assert_eq!(super::VERSION, env!("CARGO_PKG_VERSION"));
        let mut parts = super::VERSION.split('.');
        assert!(
            parts.clone().count() == 3
                && parts.all(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_digit())),
            "version must be numeric X.Y.Z, got {}",
            super::VERSION
        );
    }
}
