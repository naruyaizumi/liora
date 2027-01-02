//! Connection lifecycle observability: a structured state machine plus error
//! classification, wired into the transport event handlers so the eventual
//! live test can be inspected from logs. Pure state transitions — unit-tested
//! without ever opening a connection.

use std::time::Duration;

/// Connection lifecycle states, logged as structured fields.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ConnState {
    /// Process started, no connection attempt yet.
    Idle,
    /// Pairing QR displayed, waiting for scan.
    AwaitingQrScan {
        issued_at_ms: u64,
    },
    /// Pairing code issued, waiting for the user to enter it on the phone.
    AwaitingPairCode {
        issued_at_ms: u64,
    },
    Connecting {
        attempt: u32,
    },
    Connected,
    /// Transient disconnect; will retry with backoff.
    Reconnecting {
        attempt: u32,
        next_in: Duration,
        reason: String,
    },
    /// Terminal: session invalid / replaced / forbidden. No retry.
    Terminal {
        code: u16,
    },
    LoggedOut,
    Shutdown,
}

impl ConnState {
    pub fn label(&self) -> &'static str {
        match self {
            ConnState::Idle => "idle",
            ConnState::AwaitingQrScan { .. } => "awaiting_qr_scan",
            ConnState::AwaitingPairCode { .. } => "awaiting_pair_code",
            ConnState::Connecting { .. } => "connecting",
            ConnState::Connected => "connected",
            ConnState::Reconnecting { .. } => "reconnecting",
            ConnState::Terminal { .. } => "terminal",
            ConnState::LoggedOut => "logged_out",
            ConnState::Shutdown => "shutdown",
        }
    }
}

/// Error classification for diagnostics, mirroring the Bun bot's terminal
/// vs transient split plus structured context.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ErrorClass {
    /// Session invalid (logged out) — requires re-pairing.
    LoggedOut,
    /// Session opened elsewhere — do not reconnect.
    ConnectionReplaced,
    /// Server refused the connection (forbidden / multidevice mismatch).
    Forbidden { code: u16 },
    /// Transient network/stream error — safe to retry with backoff.
    Transient { detail: String },
    /// Local shutdown requested.
    Shutdown,
}

/// Classify a WS close code into an error class. Terminal codes mirror the
/// Bun bot's TERMINAL_CODES (401/403/428/440).
pub fn classify_close_code(code: u16) -> ErrorClass {
    match code {
        401 => ErrorClass::LoggedOut,
        428 => ErrorClass::ConnectionReplaced,
        403 | 440 => ErrorClass::Forbidden { code },
        other => ErrorClass::Transient {
            detail: format!("ws close {other}"),
        },
    }
}

/// Exponential backoff with full jitter, bounded — used for reconnect retries.
pub fn backoff(attempt: u32, base: Duration, max: Duration) -> Duration {
    let exp = base.saturating_mul(1 << attempt.min(10));
    let capped = exp.min(max);
    // full jitter in [0, capped]
    let nanos = capped.as_nanos() as u64;
    let jitter = if nanos == 0 {
        0
    } else {
        // deterministic-ish cheap hash of attempt+time for tests; production
        // callers can inject randomness — this keeps the fn pure and testable.
        (nanos.wrapping_mul(2654435761) % (nanos + 1)) as u128
    };
    Duration::from_nanos(jitter as u64)
}

/// Connection state tracker with structured transition logging.
pub struct ConnTracker {
    state: parking_lot::Mutex<ConnState>,
}

impl ConnTracker {
    pub fn new() -> Self {
        Self {
            state: parking_lot::Mutex::new(ConnState::Idle),
        }
    }

    pub fn state(&self) -> ConnState {
        self.state.lock().clone()
    }

    pub fn transition(&self, next: ConnState) {
        let prev = std::mem::replace(&mut *self.state.lock(), next.clone());
        tracing::info!(
            prev = prev.label(),
            next = next.label(),
            attempt = match &next {
                ConnState::Connecting { attempt } | ConnState::Reconnecting { attempt, .. } =>
                    *attempt,
                _ => 0,
            },
            "connection state transition"
        );
    }
}

impl Default for ConnTracker {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn close_code_classification() {
        assert_eq!(classify_close_code(401), ErrorClass::LoggedOut);
        assert_eq!(classify_close_code(428), ErrorClass::ConnectionReplaced);
        assert_eq!(
            classify_close_code(403),
            ErrorClass::Forbidden { code: 403 }
        );
        assert_eq!(
            classify_close_code(440),
            ErrorClass::Forbidden { code: 440 }
        );
        assert!(matches!(
            classify_close_code(500),
            ErrorClass::Transient { .. }
        ));
    }

    #[test]
    fn backoff_is_bounded_and_zero_attempt_zero() {
        let b0 = backoff(0, Duration::from_secs(1), Duration::from_secs(30));
        assert!(b0 <= Duration::from_secs(1));
        for a in 0..20 {
            assert!(
                backoff(a, Duration::from_secs(1), Duration::from_secs(30))
                    <= Duration::from_secs(30)
            );
        }
    }

    #[test]
    fn tracker_transitions() {
        let t = ConnTracker::new();
        assert_eq!(t.state(), ConnState::Idle);
        t.transition(ConnState::AwaitingQrScan { issued_at_ms: 1 });
        assert_eq!(t.state().label(), "awaiting_qr_scan");
        t.transition(ConnState::Connecting { attempt: 1 });
        t.transition(ConnState::Connected);
        t.transition(ConnState::Reconnecting {
            attempt: 2,
            next_in: Duration::from_secs(2),
            reason: "stream ended".into(),
        });
        assert_eq!(t.state().label(), "reconnecting");
        t.transition(ConnState::Terminal { code: 401 });
        assert_eq!(t.state(), ConnState::Terminal { code: 401 });
    }
}
