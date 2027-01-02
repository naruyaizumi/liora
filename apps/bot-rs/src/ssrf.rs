//! SSRF guard ported from `lib/fetch.ts`: private/loopback/link-local IP
//! blocklist plus Content-Disposition filename extraction and sanitization.
//! Pure and offline-testable; the HTTP plumbing lands with the live fetch path.

use regex::Regex;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use std::sync::LazyLock;

const IPV4_BLOCKED: &[(Ipv4Addr, u8)] = &[
    (Ipv4Addr::UNSPECIFIED, 8),          // 0.0.0.0/8
    (Ipv4Addr::new(10, 0, 0, 0), 8),     // 10.0.0.0/8
    (Ipv4Addr::new(100, 64, 0, 0), 10),  // 100.64.0.0/10 (CGNAT)
    (Ipv4Addr::new(127, 0, 0, 0), 8),    // 127.0.0.0/8
    (Ipv4Addr::new(169, 254, 0, 0), 16), // 169.254.0.0/16 link-local
    (Ipv4Addr::new(172, 16, 0, 0), 12),  // 172.16.0.0/12
    (Ipv4Addr::new(192, 0, 0, 0), 24),   // 192.0.0.0/24
    (Ipv4Addr::new(192, 168, 0, 0), 16), // 192.168.0.0/16
    (Ipv4Addr::new(198, 18, 0, 0), 15),  // 198.18.0.0/15 benchmark
    (Ipv4Addr::new(224, 0, 0, 0), 4),    // 224.0.0.0/4 multicast
    (Ipv4Addr::new(240, 0, 0, 0), 4),    // 240.0.0.0/4 reserved
];

const IPV6_BLOCKED: &[(Ipv6Addr, u8)] = &[
    (Ipv6Addr::UNSPECIFIED, 128),                        // ::
    (Ipv6Addr::LOCALHOST, 128),                          // ::1
    (Ipv6Addr::new(0xfc00, 0, 0, 0, 0, 0, 0, 0), 7),     // fc00::/7 unique-local
    (Ipv6Addr::new(0xfe80, 0, 0, 0, 0, 0, 0, 0), 10),    // fe80::/10 link-local
    (Ipv6Addr::new(0xff00, 0, 0, 0, 0, 0, 0, 0), 8),     // ff00::/8 multicast
    (Ipv6Addr::new(0x64, 0xff9b, 0, 0, 0, 0, 0, 0), 96), // 64:ff9b::/96 NAT64
];

fn v4_in_subnet(ip: Ipv4Addr, net: Ipv4Addr, prefix: u8) -> bool {
    if prefix == 0 {
        return true;
    }
    let shift = 32 - prefix;
    (u32::from(ip) >> shift) == (u32::from(net) >> shift)
}

fn v6_in_subnet(ip: Ipv6Addr, net: Ipv6Addr, prefix: u8) -> bool {
    if prefix == 0 {
        return true;
    }
    let shift = 128 - prefix;
    (u128::from(ip) >> shift) == (u128::from(net) >> shift)
}

/// Port of `isBlockedAddress`. Non-IP strings are treated as blocked (the Bun
/// version returns true for them too, forcing DNS resolution first).
pub fn is_blocked_str(address: &str) -> bool {
    match address.parse::<IpAddr>() {
        Ok(ip) => is_blocked_address(ip),
        Err(_) => true,
    }
}

pub fn is_blocked_address(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(ip) => IPV4_BLOCKED
            .iter()
            .any(|(net, p)| v4_in_subnet(ip, *net, *p)),
        IpAddr::V6(ip) => {
            if let Some(v4) = ip.to_ipv4_mapped() {
                return IPV4_BLOCKED
                    .iter()
                    .any(|(net, p)| v4_in_subnet(v4, *net, *p));
            }
            IPV6_BLOCKED
                .iter()
                .any(|(net, p)| v6_in_subnet(ip, *net, *p))
        }
    }
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (hex_val(bytes.get(i + 1)), hex_val(bytes.get(i + 2))) {
                out.push(h * 16 + l);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_val(b: Option<&u8>) -> Option<u8> {
    b.and_then(|c| (*c as char).to_digit(16)).map(|v| v as u8)
}

fn sanitize_name(raw: &str) -> String {
    static RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r#"[\\/:*?"<>|]"#).unwrap());
    RE.replace_all(raw, "_").into_owned()
}

/// Port of `fileNameFrom`: Content-Disposition `filename*` (RFC 5987) first,
/// then `filename=`, else the basename of the URL path. Result is
/// percent-decoded and sanitized; empty results yield `None`.
pub fn file_name_from(content_disposition: &str, url_path: &str) -> Option<String> {
    static RE_STAR: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"(?i)filename\*\s*=\s*(?:[\w-]+'[^']*')?"?([^";]+)"#).unwrap()
    });
    static RE_PLAIN: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r#"(?i)filename\s*=\s*"?([^";]+)"?"#).unwrap());

    let raw = RE_STAR
        .captures(content_disposition)
        .and_then(|c| c.get(1))
        .or_else(|| {
            RE_PLAIN
                .captures(content_disposition)
                .and_then(|c| c.get(1))
        })
        .map(|m| m.as_str().trim().to_string())
        .or_else(|| {
            url_path
                .rsplit('/')
                .next()
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string())
        });

    let raw = raw?;
    let decoded = percent_decode(&raw);
    let cleaned = sanitize_name(&decoded);
    if cleaned.is_empty() || cleaned == "." || cleaned == ".." {
        None
    } else {
        Some(cleaned)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocked_v4_ranges() {
        for ip in [
            "0.0.0.1",
            "10.1.2.3",
            "100.64.0.1",
            "127.0.0.1",
            "169.254.1.1",
            "172.16.0.1",
            "172.31.255.255",
            "192.0.0.1",
            "192.168.1.1",
            "198.18.0.1",
            "224.0.0.1",
            "240.0.0.1",
            "255.255.255.255",
        ] {
            assert!(is_blocked_str(ip), "{ip} should be blocked");
        }
        for ip in [
            "8.8.8.8",
            "172.15.0.1",
            "172.32.0.1",
            "192.167.1.1",
            "198.20.0.1",
            "100.63.0.1",
            "11.0.0.1",
        ] {
            assert!(!is_blocked_str(ip), "{ip} should be allowed");
        }
    }

    #[test]
    fn blocked_v6_ranges_and_mapped_v4() {
        for ip in [
            "::",
            "::1",
            "fc00::1",
            "fd12::1",
            "fe80::1",
            "ff02::1",
            "64:ff9b::127.0.0.1",
            "::ffff:127.0.0.1",
            "::ffff:10.0.0.1",
        ] {
            assert!(is_blocked_str(ip), "{ip} should be blocked");
        }
        assert!(!is_blocked_str("2606:4700:4700::1111"));
        assert!(!is_blocked_str("::ffff:8.8.8.8"));
        assert!(is_blocked_str("not-an-ip"));
    }

    #[test]
    fn file_name_extraction() {
        assert_eq!(
            file_name_from("attachment; filename=\"report.pdf\"", "/dl/x"),
            Some("report.pdf".into())
        );
        assert_eq!(
            file_name_from("attachment; filename*=UTF-8''na%C3%AFve%20file.txt", "/x"),
            Some("naïve file.txt".into())
        );
        assert_eq!(
            file_name_from("attachment", "/downloads/archive.tar.gz"),
            Some("archive.tar.gz".into())
        );
        assert_eq!(file_name_from("attachment", "/"), None);
        assert_eq!(
            file_name_from("attachment; filename=\"a/b:c*d?.txt\"", "/x"),
            Some("a_b_c_d_.txt".into())
        );
    }
}
