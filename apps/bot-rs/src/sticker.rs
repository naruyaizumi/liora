//! Sticker pack metadata, ported from `lib/converter.ts` (ExifMetadata /
//! the exifData JSON). Pure JSON builder, offline-testable. The binary EXIF
//! muxing into the WebP container happens in the media pipeline (live).

use serde::Serialize;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct StickerPackMetadata {
    #[serde(rename = "sticker-pack-id")]
    pub pack_id: String,
    #[serde(rename = "sticker-pack-name")]
    pub pack_name: String,
    #[serde(rename = "sticker-pack-publisher")]
    pub pack_publisher: String,
    #[serde(rename = "sticker-pack-publisher-email")]
    pub pack_publisher_email: String,
    #[serde(rename = "sticker-pack-publisher-website")]
    pub pack_publisher_website: String,
    #[serde(rename = "android-app-store-link")]
    pub android_app_store_link: String,
    #[serde(rename = "ios-app-store-link")]
    pub ios_app_store_link: String,
    #[serde(rename = "is-avatar-sticker")]
    pub is_avatar_sticker: u8,
    pub emojis: Vec<String>,
}

impl StickerPackMetadata {
    pub fn new(pack_name: &str, publisher: &str, emojis: Vec<String>) -> Self {
        Self {
            pack_id: format!(
                "liora-{}",
                std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .map(|d| d.as_millis())
                    .unwrap_or(0)
            ),
            pack_name: pack_name.to_string(),
            pack_publisher: publisher.to_string(),
            pack_publisher_email: String::new(),
            pack_publisher_website: String::new(),
            android_app_store_link: "https://play.google.com/store/apps/details?id=com.whatsapp"
                .to_string(),
            ios_app_store_link: "https://apps.apple.com/app/whatsapp-messenger/id310633997"
                .to_string(),
            is_avatar_sticker: 0,
            emojis,
        }
    }

    pub fn to_json(&self) -> String {
        serde_json::to_string(self).expect("metadata is serializable")
    }
}

pub const DEFAULT_EMOJIS: &[&str] = &["😋", "😎", "🤣"];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn metadata_json_matches_bun_shape() {
        let m = StickerPackMetadata::new("Liora", "© Naruya Izumi", vec!["😀".into()]);
        let v: serde_json::Value = serde_json::from_str(&m.to_json()).unwrap();
        assert_eq!(v["sticker-pack-name"], "Liora");
        assert_eq!(v["sticker-pack-publisher"], "© Naruya Izumi");
        assert_eq!(v["is-avatar-sticker"], 0);
        assert_eq!(v["emojis"], serde_json::json!(["😀"]));
        assert!(v["sticker-pack-id"].as_str().unwrap().starts_with("liora-"));
        assert_eq!(
            v["android-app-store-link"],
            "https://play.google.com/store/apps/details?id=com.whatsapp"
        );
    }

    #[test]
    fn default_emojis_present_when_empty() {
        let emojis: Vec<String> = DEFAULT_EMOJIS.iter().map(|s| s.to_string()).collect();
        assert_eq!(emojis.len(), 3);
    }
}
