//! Message filters, ported from `lib/core/message/filter.ts`: message-type
//! classification for moderation, readability, and the not-moderated set.
//! Pure and offline-testable.

use whatsapp_rust::waproto::protobuf::MessageField;
use whatsapp_rust::waproto::whatsapp as wa;

/// Message content types that are never moderated (auto-deleted), mirroring
/// NOT_MODERATED in the Bun filter.
pub const NOT_MODERATED: &[&str] = &[
    "protocolMessage",
    "reactionMessage",
    "encReactionMessage",
    "pollUpdateMessage",
    "encEventResponseMessage",
    "pinInChatMessage",
    "keepInChatMessage",
    "secretEncryptedMessage",
];

/// Best-effort content-type classification of a protobuf message, mirroring
/// Baileys' getContentType(normalizeMessageContent(...)) for the common kinds.
pub fn content_type(msg: &wa::Message) -> Option<&'static str> {
    fn has<T: Default>(f: &MessageField<T>) -> bool {
        f.as_option().is_some()
    }
    if msg.conversation.is_some() || msg.extended_text_message.as_option().is_some() {
        return Some("conversation");
    }
    if has(&msg.image_message) {
        return Some("imageMessage");
    }
    if has(&msg.video_message) {
        return Some("videoMessage");
    }
    if has(&msg.audio_message) {
        return Some("audioMessage");
    }
    if has(&msg.sticker_message) {
        return Some("stickerMessage");
    }
    if has(&msg.document_message) {
        return Some("documentMessage");
    }
    if has(&msg.reaction_message) {
        return Some("reactionMessage");
    }
    if has(&msg.poll_creation_message)
        || has(&msg.poll_creation_message_v2)
        || has(&msg.poll_creation_message_v3)
    {
        return Some("pollCreationMessage");
    }
    if has(&msg.poll_update_message) {
        return Some("pollUpdateMessage");
    }
    if has(&msg.protocol_message) {
        return Some("protocolMessage");
    }
    if has(&msg.contact_message) {
        return Some("contactMessage");
    }
    if has(&msg.location_message) {
        return Some("locationMessage");
    }
    None
}

/// Mirror of isModeratable: a real content message that is not in NOT_MODERATED.
pub fn is_moderatable(msg: &wa::Message) -> bool {
    match content_type(msg) {
        Some(t) => !NOT_MODERATED.contains(&t),
        None => false,
    }
}

/// Port of `isBaileysId` in lib/core/message/shared.ts.
pub fn is_baileys_id(id: Option<&str>) -> bool {
    match id {
        Some(id) => id.len() == 16 || (id.starts_with("3EB0") && id.len() == 12),
        None => false,
    }
}

/// Port of `MEDIA_TYPES` / `mediaKeyOf` in lib/core/message/shared.ts.
pub fn media_key_of(msg: &wa::Message) -> Option<&'static str> {
    match content_type(msg) {
        Some(
            t @ ("imageMessage" | "videoMessage" | "audioMessage" | "stickerMessage"
            | "documentMessage"),
        ) => Some(t),
        _ => {
            if msg.ptv_message.as_option().is_some() {
                Some("ptvMessage")
            } else {
                None
            }
        }
    }
}

/// Mirror of isReadable: not from me, not a newsletter, not an unread-status
/// broadcast, and not a protocol message.
pub fn is_readable(chat: &str, from_me: bool, read_status: bool, msg: &wa::Message) -> bool {
    if from_me || chat.ends_with("@newsletter") {
        return false;
    }
    if chat == "status@broadcast" && !read_status {
        return false;
    }
    msg.protocol_message.as_option().is_none()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn msg_with(f: impl FnOnce(&mut wa::Message)) -> wa::Message {
        let mut m = wa::Message::default();
        f(&mut m);
        m
    }

    #[test]
    fn baileys_id_and_media_key() {
        assert!(is_baileys_id(Some("ABCDEFGHIJKLMNOP"))); // 16 chars
        assert!(is_baileys_id(Some("3EB012345678"))); // 3EB0 + 12 total
        assert!(!is_baileys_id(Some("3EB0123456"))); // too short
        assert!(!is_baileys_id(Some("ABC")));
        assert!(!is_baileys_id(None));

        let img = msg_with(|m| m.image_message = MessageField::some(Default::default()));
        assert_eq!(media_key_of(&img), Some("imageMessage"));
        let ptv = msg_with(|m| m.ptv_message = MessageField::some(Default::default()));
        assert_eq!(media_key_of(&ptv), Some("ptvMessage"));
        let text = msg_with(|m| m.conversation = Some("hi".into()));
        assert_eq!(media_key_of(&text), None);
    }

    #[test]
    fn content_type_classification() {
        let text = msg_with(|m| m.conversation = Some("hi".into()));
        assert_eq!(content_type(&text), Some("conversation"));
        let img = msg_with(|m| m.image_message = MessageField::some(Default::default()));
        assert_eq!(content_type(&img), Some("imageMessage"));
        let proto = msg_with(|m| m.protocol_message = MessageField::some(Default::default()));
        assert_eq!(content_type(&proto), Some("protocolMessage"));
        assert_eq!(content_type(&wa::Message::default()), None);
    }

    #[test]
    fn moderatable_excludes_not_moderated() {
        let proto = msg_with(|m| m.protocol_message = MessageField::some(Default::default()));
        assert!(!is_moderatable(&proto));
        let reaction = msg_with(|m| m.reaction_message = MessageField::some(Default::default()));
        assert!(!is_moderatable(&reaction));
        let text = msg_with(|m| m.conversation = Some("hi".into()));
        assert!(is_moderatable(&text));
    }

    #[test]
    fn readable_rules() {
        let text = msg_with(|m| m.conversation = Some("hi".into()));
        assert!(is_readable("6281@s.whatsapp.net", false, false, &text));
        assert!(!is_readable("6281@s.whatsapp.net", true, false, &text));
        assert!(!is_readable("123@newsletter", false, false, &text));
        assert!(!is_readable("status@broadcast", false, false, &text));
        assert!(is_readable("status@broadcast", false, true, &text));
        let proto = msg_with(|m| m.protocol_message = MessageField::some(Default::default()));
        assert!(!is_readable("6281@s.whatsapp.net", false, false, &proto));
    }
}
