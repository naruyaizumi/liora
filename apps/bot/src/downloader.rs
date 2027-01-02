//! Downloader URL classifier, ported from `lib/downloader.ts` (`ext`).
//! Pure URL extraction/classification, offline-testable. The actual media
//! fetch goes through external downloader APIs — not ported (external
//! network services; documented in the parity matrix).

use regex::Regex;
use std::sync::LazyLock;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Service {
    Tiktok,
    Instagram,
    Facebook,
    Twitter,
    Youtube,
}

impl Service {
    pub fn label(self) -> &'static str {
        match self {
            Service::Tiktok => "tiktok",
            Service::Instagram => "instagram",
            Service::Facebook => "facebook",
            Service::Twitter => "twitter",
            Service::Youtube => "youtube",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ExtractedUrl {
    pub service: Service,
    pub url: String,
}

fn patterns() -> [(Service, Regex); 5] {
    [
        (
            Service::Tiktok,
            Regex::new(r"https?://(www\.)?(vm\.|vt\.|m\.)?tiktok\.com/\S+").unwrap(),
        ),
        (
            Service::Instagram,
            Regex::new(r"https?://(www\.)?instagram\.com/\S+").unwrap(),
        ),
        (
            Service::Facebook,
            Regex::new(r"https?://(www\.|m\.|web\.)?facebook\.com/\S+").unwrap(),
        ),
        (
            Service::Twitter,
            Regex::new(r"https?://(www\.)?(twitter\.com|x\.com)/\S+").unwrap(),
        ),
        (
            Service::Youtube,
            Regex::new(r"https?://(www\.)?(youtube\.com/watch\?v=|youtu\.be/)\S+").unwrap(),
        ),
    ]
}

/// Strip one trailing sentence punctuation char, mirroring `clean`.
fn clean(url: &str) -> String {
    url.trim_end_matches(['.', ',', '!', '?']).to_string()
}

/// Extract and classify all supported URLs in a text, in order of appearance.
pub fn extract_urls(text: &str) -> Vec<ExtractedUrl> {
    let mut found: Vec<(usize, ExtractedUrl)> = Vec::new();
    for (service, re) in patterns() {
        for cap in re.captures_iter(text) {
            let m = cap.get(0).unwrap();
            found.push((
                m.start(),
                ExtractedUrl {
                    service,
                    url: clean(m.as_str()),
                },
            ));
        }
    }
    found.sort_by_key(|(pos, _)| *pos);
    found.into_iter().map(|(_, e)| e).collect()
}

/// True when the text contains at least one supported URL (mirrors `ext` null check).
pub fn has_supported_url(text: &str) -> bool {
    !extract_urls(text).is_empty()
}

/// Port of `YT_REGEX` + `extractUrl` in downloader-ytplay.ts: returns the text
/// itself when it is exactly a YouTube watch/shorts/live/youtu.be URL.
pub fn extract_youtube_url(text: Option<&str>) -> Option<String> {
    static RE: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"(?i)^(https?://)?((www|m|music)\.)?(youtube(-nocookie)?\.com/(watch\?v=|shorts/|live/)|youtu\.be/)[\w-]+(\S+)?$").unwrap()
    });
    let text = text?;
    if RE.is_match(text) {
        Some(text.to_string())
    } else {
        None
    }
}

/// Port of `cleanUsername` in tool-stalk.ts: strips one leading `@`.
pub fn clean_username(username: &str) -> &str {
    username.strip_prefix('@').unwrap_or(username)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn youtube_url_extraction() {
        assert_eq!(
            extract_youtube_url(Some("https://www.youtube.com/watch?v=abc123")).as_deref(),
            Some("https://www.youtube.com/watch?v=abc123")
        );
        assert_eq!(
            extract_youtube_url(Some("youtu.be/abc123")).as_deref(),
            Some("youtu.be/abc123")
        );
        assert_eq!(
            extract_youtube_url(Some("https://m.youtube.com/shorts/xyz-9")).as_deref(),
            Some("https://m.youtube.com/shorts/xyz-9")
        );
        assert_eq!(
            extract_youtube_url(Some("watch this https://youtu.be/abc")),
            None
        );
        assert_eq!(extract_youtube_url(None), None);
        assert_eq!(
            extract_youtube_url(Some("https://example.com/watch?v=abc")),
            None
        );
    }

    #[test]
    fn username_cleaning() {
        assert_eq!(clean_username("@naraya"), "naraya");
        assert_eq!(clean_username("naraya"), "naraya");
    }

    #[test]
    fn classifies_each_service() {
        let cases = [
            (
                "watch https://www.youtube.com/watch?v=abc123 now",
                Service::Youtube,
                "https://www.youtube.com/watch?v=abc123",
            ),
            (
                "https://youtu.be/xyz",
                Service::Youtube,
                "https://youtu.be/xyz",
            ),
            (
                "https://vm.tiktok.com/Z123/",
                Service::Tiktok,
                "https://vm.tiktok.com/Z123/",
            ),
            (
                "https://www.instagram.com/p/C1/",
                Service::Instagram,
                "https://www.instagram.com/p/C1/",
            ),
            (
                "https://www.facebook.com/watch/?v=9",
                Service::Facebook,
                "https://www.facebook.com/watch/?v=9",
            ),
            (
                "https://x.com/user/status/1",
                Service::Twitter,
                "https://x.com/user/status/1",
            ),
        ];
        for (text, svc, url) in cases {
            let got = extract_urls(text);
            assert_eq!(got.len(), 1, "text: {text}");
            assert_eq!(got[0].service, svc);
            assert_eq!(got[0].url, url);
        }
    }

    #[test]
    fn strips_trailing_punctuation() {
        let got = extract_urls("check https://youtu.be/abc.");
        assert_eq!(got[0].url, "https://youtu.be/abc");
    }

    #[test]
    fn ignores_unsupported_and_orders_by_position() {
        let text = "see https://x.com/a and https://youtu.be/b plus https://example.com";
        let got = extract_urls(text);
        assert_eq!(got.len(), 2);
        assert_eq!(got[0].service, Service::Twitter);
        assert_eq!(got[1].service, Service::Youtube);
        assert!(!has_supported_url("no links here"));
        assert!(has_supported_url("https://tiktok.com/@u/video/1"));
    }
}
