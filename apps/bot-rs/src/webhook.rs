//! GitHub App webhook receiver, ported from `lib/webhook.ts`. HMAC-SHA256
//! verification, bounded delivery dedup, and notification formatting are
//! offline-testable; forwarding to WhatsApp goes through a callback seam
//! (live send is restricted to an authorized account).

use hmac::{Hmac, Mac};
use sha2::Sha256;
use std::collections::VecDeque;
use std::sync::Arc;

type HmacSha256 = Hmac<Sha256>;

pub const MAX_BODY: usize = 25 * 1024 * 1024;
pub const DELIVERY_CACHE_SIZE: usize = 200;

/// Constant-time HMAC-SHA256 verification of `X-Hub-Signature-256`.
pub fn verify_signature(secret: &str, body: &[u8], signature_header: &str) -> bool {
    let Some(hex_sig) = signature_header.strip_prefix("sha256=") else {
        return false;
    };
    let Ok(received) = hex::decode(hex_sig) else {
        return false;
    };
    let Ok(mut mac) = HmacSha256::new_from_slice(secret.as_bytes()) else {
        return false;
    };
    mac.update(body);
    mac.verify_slice(&received).is_ok()
}

/// Bounded FIFO set of seen delivery IDs (dedup, mirroring DELIVERY_CACHE_SIZE).
pub struct DeliveryCache {
    seen: parking_lot::Mutex<VecDeque<String>>,
    capacity: usize,
}

impl DeliveryCache {
    pub fn new(capacity: usize) -> Self {
        Self {
            seen: parking_lot::Mutex::new(VecDeque::new()),
            capacity,
        }
    }

    /// Returns true if this delivery ID is new (and records it).
    pub fn claim(&self, id: &str) -> bool {
        let mut seen = self.seen.lock();
        if seen.iter().any(|d| d == id) {
            return false;
        }
        if seen.len() >= self.capacity {
            seen.pop_front();
        }
        seen.push_back(id.to_string());
        true
    }
}

#[allow(dead_code)] // used by tests; live notification labels land with forwarding
pub const JOB_LABELS: &[(&str, &str)] = &[
    ("eslint", "Code Quality"),
    ("static", "Static Checks"),
    ("test", "Tests"),
    ("shell", "ShellCheck"),
    ("workflows", "Workflow Lint"),
    ("dependency-review", "Dependency Review"),
    ("dependency-audit", "Dependency Audit"),
    ("osv", "OSV Scanner"),
    ("gitleaks", "Gitleaks"),
    ("trivy-scan", "Security Scan"),
    ("codeql", "Code Analysis"),
    ("check-version", "Version Check"),
    ("verify", "Release Verification"),
    ("create-release", "Publish Release"),
];

pub const STATUS_ICONS: &[(&str, &str)] = &[
    ("success", "✓ Passed"),
    ("failure", "✗ Failed"),
    ("cancelled", "⊘ Cancelled"),
    ("skipped", "○ Skipped"),
];

#[allow(dead_code)] // used by tests
pub fn job_label(job: &str) -> String {
    JOB_LABELS
        .iter()
        .find(|(k, _)| *k == job)
        .map(|(_, v)| v.to_string())
        .unwrap_or_else(|| job.to_string())
}

pub fn status_icon(status: &str) -> &'static str {
    STATUS_ICONS
        .iter()
        .find(|(k, _)| *k == status)
        .map(|(_, v)| *v)
        .unwrap_or("○ Unknown")
}

/// Format a `check_suite`/`workflow_run` style payload summary. Pure and
/// offline-testable; the Bun version renders the same fields.
pub fn format_run_notification(event: &str, repo: &str, status: &str, url: &str) -> String {
    format!(
        "*{event}* — `{repo}`\nStatus: {}\n{url}",
        status_icon(status)
    )
}

/// Minimal HTTP/1.1 POST handler: returns (status_code, body).
pub fn handle_webhook(
    secret: &str,
    cache: &Arc<DeliveryCache>,
    headers: &[(String, String)],
    body: &[u8],
) -> (u16, String) {
    if body.len() > MAX_BODY {
        return (413, "payload too large".into());
    }
    let get = |name: &str| -> String {
        headers
            .iter()
            .find(|(k, _)| k.eq_ignore_ascii_case(name))
            .map(|(_, v)| v.clone())
            .unwrap_or_default()
    };
    if !verify_signature(secret, body, &get("x-hub-signature-256")) {
        return (401, "bad signature".into());
    }
    let delivery = get("x-github-delivery");
    if !delivery.is_empty() && !cache.claim(&delivery) {
        return (200, "duplicate delivery".into());
    }
    let event = get("x-github-event");
    let payload: serde_json::Value = match serde_json::from_slice(body) {
        Ok(v) => v,
        Err(_) => return (400, "invalid json".into()),
    };
    let repo = payload
        .get("repository")
        .and_then(|r| r.get("full_name"))
        .and_then(|v| v.as_str())
        .unwrap_or("unknown")
        .to_string();
    let status = payload
        .get("check_suite")
        .and_then(|c| c.get("conclusion"))
        .or_else(|| {
            payload
                .get("workflow_run")
                .and_then(|w| w.get("conclusion"))
        })
        .and_then(|v| v.as_str())
        .unwrap_or("unknown")
        .to_string();
    let url = payload
        .get("check_suite")
        .and_then(|c| c.get("html_url"))
        .or_else(|| payload.get("workflow_run").and_then(|w| w.get("html_url")))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let msg = format_run_notification(&event, &repo, &status, &url);
    (200, msg)
}

/// Minimal HTTP/1.1 server on a loopback/plain listener. Parses one POST
/// request (headers + content-length body), dispatches to `handle_webhook`,
/// writes a simple response. Intended for the local webhook port (3000).
pub async fn serve(listener: tokio::net::TcpListener, secret: String, cache: Arc<DeliveryCache>) {
    loop {
        let (mut stream, _) = match listener.accept().await {
            Ok(v) => v,
            Err(_) => continue,
        };
        let secret = secret.clone();
        let cache = Arc::clone(&cache);
        tokio::spawn(async move {
            use tokio::io::{AsyncReadExt, AsyncWriteExt};
            let mut buf = Vec::with_capacity(4096);
            let mut tmp = [0u8; 4096];
            let header_end;
            loop {
                let n = match stream.read(&mut tmp).await {
                    Ok(0) => return,
                    Ok(n) => n,
                    Err(_) => return,
                };
                buf.extend_from_slice(&tmp[..n]);
                if let Some(pos) = find_subslice(&buf, b"\r\n\r\n") {
                    header_end = pos + 4;
                    break;
                }
                if buf.len() > 64 * 1024 {
                    let _ = stream
                        .write_all(b"HTTP/1.1 431\r\nContent-Length: 0\r\n\r\n")
                        .await;
                    return;
                }
            }
            let head = String::from_utf8_lossy(&buf[..header_end]).to_string();
            let mut lines = head.lines();
            let request_line = lines.next().unwrap_or("");
            let mut headers = Vec::new();
            let mut content_length = 0usize;
            for line in lines {
                if let Some((k, v)) = line.split_once(':') {
                    if k.trim().eq_ignore_ascii_case("content-length") {
                        content_length = v.trim().parse().unwrap_or(0);
                    }
                    headers.push((k.trim().to_string(), v.trim().to_string()));
                }
            }
            if !request_line.starts_with("POST ") {
                let _ = stream
                    .write_all(b"HTTP/1.1 405\r\nContent-Length: 0\r\n\r\n")
                    .await;
                return;
            }
            while buf.len() < header_end + content_length {
                let n = match stream.read(&mut tmp).await {
                    Ok(0) => break,
                    Ok(n) => n,
                    Err(_) => return,
                };
                buf.extend_from_slice(&tmp[..n]);
            }
            let body = &buf[header_end..header_end + content_length.min(buf.len() - header_end)];
            let (code, msg) = handle_webhook(&secret, &cache, &headers, body);
            let resp = format!("HTTP/1.1 {code}\r\nContent-Type: text/plain\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{msg}", msg.len());
            let _ = stream.write_all(resp.as_bytes()).await;
        });
    }
}

fn find_subslice(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack.windows(needle.len()).position(|w| w == needle)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sign(secret: &str, body: &[u8]) -> String {
        let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).unwrap();
        mac.update(body);
        format!("sha256={}", hex::encode(mac.finalize().into_bytes()))
    }

    #[test]
    fn hmac_verification_accepts_and_rejects() {
        let body = br#"{"hello":"world"}"#;
        let sig = sign("s3cret", body);
        assert!(verify_signature("s3cret", body, &sig));
        assert!(!verify_signature("wrong", body, &sig));
        assert!(!verify_signature("s3cret", body, "sha256=00"));
        assert!(!verify_signature("s3cret", body, "md5=abc"));
    }

    #[test]
    fn delivery_cache_dedups_and_bounds() {
        let cache = DeliveryCache::new(2);
        assert!(cache.claim("a"));
        assert!(cache.claim("b"));
        assert!(!cache.claim("a"));
        assert!(cache.claim("c"));
        assert!(!cache.claim("b")); // evicted by capacity
    }

    #[test]
    fn webhook_handler_end_to_end() {
        let secret = "hook-secret";
        let cache = Arc::new(DeliveryCache::new(10));
        let body = serde_json::json!({
            "repository": {"full_name": "naruyaizumi/liora"},
            "check_suite": {"conclusion": "success", "html_url": "https://example/run/1"}
        })
        .to_string();
        let headers = vec![
            ("x-github-event".into(), "check_suite".into()),
            ("x-github-delivery".into(), "d-1".into()),
            ("x-hub-signature-256".into(), sign(secret, body.as_bytes())),
        ];
        let (code, msg) = handle_webhook(secret, &cache, &headers, body.as_bytes());
        assert_eq!(code, 200);
        assert!(msg.contains("naruyaizumi/liora"));
        assert!(msg.contains("✓ Passed"));
        // duplicate delivery
        let (code, msg) = handle_webhook(secret, &cache, &headers, body.as_bytes());
        assert_eq!(code, 200);
        assert_eq!(msg, "duplicate delivery");
        // bad signature
        let bad = vec![("x-hub-signature-256".into(), "sha256=00".into())];
        assert_eq!(handle_webhook(secret, &cache, &bad, body.as_bytes()).0, 401);
    }

    #[tokio::test]
    async fn http_listener_roundtrip_on_loopback() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let secret = "loopback-secret".to_string();
        let cache = Arc::new(DeliveryCache::new(10));
        let server = serve(listener, secret.clone(), cache);
        let server_handle = tokio::spawn(server);

        let body = serde_json::json!({
            "repository": {"full_name": "naruyaizumi/liora"},
            "check_suite": {"conclusion": "failure", "html_url": "https://example/run/9"}
        })
        .to_string();
        let sig = sign(&secret, body.as_bytes());
        let req = format!(
            "POST /webhook HTTP/1.1\r\nHost: localhost\r\nX-GitHub-Event: check_suite\r\nX-GitHub-Delivery: loop-1\r\nX-Hub-Signature-256: {sig}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        );
        let mut stream = tokio::net::TcpStream::connect(addr).await.unwrap();
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        stream.write_all(req.as_bytes()).await.unwrap();
        let mut resp = Vec::new();
        stream.read_to_end(&mut resp).await.unwrap();
        let resp = String::from_utf8_lossy(&resp);
        assert!(resp.starts_with("HTTP/1.1 200"), "resp: {resp}");
        assert!(resp.contains("✗ Failed"));
        assert!(resp.contains("naruyaizumi/liora"));
        server_handle.abort();
    }

    #[test]
    fn formatting_helpers() {
        assert_eq!(job_label("gitleaks"), "Gitleaks");
        assert_eq!(job_label("unknown-job"), "unknown-job");
        assert_eq!(status_icon("failure"), "✗ Failed");
    }
}
