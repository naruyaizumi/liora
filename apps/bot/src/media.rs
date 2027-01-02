//! Media classification, ported from `lib/converter.ts` (`findMedia` +
//! MEDIA_TYPES). Pure and offline-testable; actual download/upload is live.

use whatsapp_rust::waproto::protobuf::MessageField;
use whatsapp_rust::waproto::whatsapp as wa;

pub const MEDIA_TYPES: &[&str] = &[
    "imageMessage",
    "videoMessage",
    "audioMessage",
    "documentMessage",
    "stickerMessage",
    "ptvMessage",
];

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MediaHit {
    pub r#type: &'static str,
    /// True when the media node carries a (direct or url) reference.
    pub has_url: bool,
    /// fileLength when present (bytes).
    pub file_length: Option<u64>,
}

fn hit<T: Default>(field: &MessageField<T>, r#type: &'static str) -> Option<MediaHit> {
    field.as_option().map(|_| MediaHit {
        r#type,
        has_url: false, // refined below for typed fields
        file_length: None,
    })
}

/// Classify the first media message in a protobuf message, mirroring
/// findMedia's MEDIA_TYPES order.
pub fn find_media(msg: &wa::Message) -> Option<MediaHit> {
    if let Some(m) = msg.image_message.as_option() {
        return Some(MediaHit {
            r#type: "imageMessage",
            has_url: m.url.is_some() || m.direct_path.is_some(),
            file_length: m.file_length,
        });
    }
    if let Some(m) = msg.video_message.as_option() {
        return Some(MediaHit {
            r#type: "videoMessage",
            has_url: m.url.is_some() || m.direct_path.is_some(),
            file_length: m.file_length,
        });
    }
    if let Some(m) = msg.audio_message.as_option() {
        return Some(MediaHit {
            r#type: "audioMessage",
            has_url: m.url.is_some() || m.direct_path.is_some(),
            file_length: m.file_length,
        });
    }
    if let Some(m) = msg.document_message.as_option() {
        return Some(MediaHit {
            r#type: "documentMessage",
            has_url: m.url.is_some() || m.direct_path.is_some(),
            file_length: m.file_length,
        });
    }
    if msg.sticker_message.as_option().is_some() {
        return Some(MediaHit {
            r#type: "stickerMessage",
            has_url: false,
            file_length: None,
        });
    }
    if let Some(m) = msg.ptv_message.as_option() {
        return Some(MediaHit {
            r#type: "ptvMessage",
            has_url: m.url.is_some() || m.direct_path.is_some(),
            file_length: m.file_length,
        });
    }
    None
}

/// True when the message is a visual media kind (image/video/sticker/ptv),
/// mirroring `isVisual` in maker-sticker.
pub fn is_visual(msg: &wa::Message) -> bool {
    matches!(
        find_media(msg).map(|h| h.r#type),
        Some("imageMessage") | Some("videoMessage") | Some("stickerMessage") | Some("ptvMessage")
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn media_types_order_matches_bun() {
        assert_eq!(
            MEDIA_TYPES,
            &[
                "imageMessage",
                "videoMessage",
                "audioMessage",
                "documentMessage",
                "stickerMessage",
                "ptvMessage"
            ]
        );
    }

    #[test]
    fn find_media_classifies() {
        let mut img = wa::Message::default();
        let mut im = wa::message::ImageMessage::default();
        im.url = Some("https://mmg.whatsapp.net/x".into());
        im.file_length = Some(12345);
        img.image_message = MessageField::some(im);
        let h = find_media(&img).unwrap();
        assert_eq!(h.r#type, "imageMessage");
        assert!(h.has_url);
        assert_eq!(h.file_length, Some(12345));
        assert!(is_visual(&img));

        let mut aud = wa::Message::default();
        aud.audio_message = MessageField::some(Default::default());
        let h = find_media(&aud).unwrap();
        assert_eq!(h.r#type, "audioMessage");
        assert!(!is_visual(&aud));

        assert!(find_media(&wa::Message::default()).is_none());
    }
}
