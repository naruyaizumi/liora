//! Upload-service response parsers, ported from `lib/uploader.ts`
//! (jsonUrl / anabot / tempfileOnline / filebinUrl / tmpfilesDirect).
//! Pure JSON→URL extraction, offline-testable. The HTTP upload itself is
//! external and not ported.

/// jsonUrl: walk a key path into parsed JSON; stringify non-null scalars.
pub fn json_url(raw: &str, path: &[&str]) -> Option<String> {
    let mut node: serde_json::Value = serde_json::from_str(raw).ok()?;
    for key in path {
        node = node.get(*key)?.clone();
    }
    match node {
        serde_json::Value::String(s) => Some(s),
        serde_json::Value::Null => None,
        other => Some(other.to_string()),
    }
}

/// anabot: `success && data.result[key]`.
pub fn anabot_url(raw: &str, key: &str) -> Option<String> {
    let json: serde_json::Value = serde_json::from_str(raw).ok()?;
    let value = json.get("data")?.get("result")?.get(key)?;
    if json
        .get("success")
        .and_then(|s| s.as_bool())
        .unwrap_or(false)
    {
        match value {
            serde_json::Value::String(s) => Some(s.clone()),
            serde_json::Value::Null => None,
            other => Some(other.to_string()),
        }
    } else {
        None
    }
}

/// tempfile.online: ok && file.id → download URL.
pub fn tempfile_online_url(raw: &str) -> Option<String> {
    let json: serde_json::Value = serde_json::from_str(raw).ok()?;
    if !json.get("ok").and_then(|v| v.as_bool()).unwrap_or(false) {
        return None;
    }
    let id = json.get("file")?.get("id")?.as_str()?;
    Some(format!("https://api.tempfile.online/api/files/{id}/dl"))
}

/// filebin: bin.id + file.filename → share URL.
pub fn filebin_url(raw: &str) -> Option<String> {
    let json: serde_json::Value = serde_json::from_str(raw).ok()?;
    let bin = json.get("bin")?.get("id")?.as_str()?;
    let name = json.get("file")?.get("filename")?.as_str()?;
    Some(format!("https://filebin.net/{bin}/{}", url_encode(name)))
}

/// tmpfiles: data.url, forced to https, /file/ → /dl/.
pub fn tmpfiles_url(raw: &str) -> Option<String> {
    let url = json_url(raw, &["data", "url"])?;
    let url = url.replace("http:", "https:");
    if url.contains("/dl/") {
        Some(url)
    } else if url.contains("/file/") {
        Some(url.replace("/file/", "/dl/"))
    } else {
        Some(url)
    }
}

fn url_encode(s: &str) -> String {
    s.chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || "-._~".contains(c) {
                c.to_string()
            } else {
                format!("%{:02X}", c as u32)
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn json_url_walks_paths() {
        let raw = r#"{"data":{"url":"https://x/y"}}"#;
        assert_eq!(json_url(raw, &["data", "url"]), Some("https://x/y".into()));
        assert_eq!(json_url(raw, &["data", "missing"]), None);
        assert_eq!(json_url("not json", &["a"]), None);
        assert_eq!(json_url(r#"{"n":42}"#, &["n"]), Some("42".into()));
    }

    #[test]
    fn anabot_requires_success() {
        let ok = r#"{"success":true,"data":{"result":{"url":"https://a/b"}}}"#;
        let no = r#"{"success":false,"data":{"result":{"url":"https://a/b"}}}"#;
        assert_eq!(anabot_url(ok, "url"), Some("https://a/b".into()));
        assert_eq!(anabot_url(no, "url"), None);
    }

    #[test]
    fn tempfile_and_filebin() {
        let tf = r#"{"ok":true,"file":{"id":"abc"}}"#;
        assert_eq!(
            tempfile_online_url(tf),
            Some("https://api.tempfile.online/api/files/abc/dl".into())
        );
        assert_eq!(tempfile_online_url(r#"{"ok":false}"#), None);
        let fb = r#"{"bin":{"id":"xyz"},"file":{"filename":"a b.txt"}}"#;
        assert_eq!(
            filebin_url(fb),
            Some("https://filebin.net/xyz/a%20b.txt".into())
        );
    }

    #[test]
    fn tmpfiles_forces_https_and_dl() {
        assert_eq!(
            tmpfiles_url(r#"{"data":{"url":"http://tmpfiles.org/file/123"}}"#),
            Some("https://tmpfiles.org/dl/123".into())
        );
        assert_eq!(
            tmpfiles_url(r#"{"data":{"url":"https://x/dl/9"}}"#),
            Some("https://x/dl/9".into())
        );
    }
}
