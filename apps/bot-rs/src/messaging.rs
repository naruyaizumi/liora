//! Normalized inbound/outbound message types. This is the provider-independent
//! seam: the transport layer produces `InboundMessage`, and the command
//! router (today) or a future intelligence layer (later) consumes it without
//! knowing anything about whatsapp-rust internals.

use whatsapp_rust::prelude::*;
use whatsapp_rust::waproto::whatsapp as wa;

/// A quoted (replied-to) message reference.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QuotedRef {
    pub id: String,
    pub participant: Option<String>,
    pub chat: Option<String>,
}

/// Normalized inbound message.
#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct InboundMessage {
    pub id: String,
    pub chat: String,
    pub sender: String,
    pub sender_alt: Option<String>,
    pub is_group: bool,
    pub is_from_me: bool,
    pub timestamp: i64,
    pub text: Option<String>,
    /// Structured mention metadata (mentioned JIDs), never naive substring matches.
    pub mentions: Vec<String>,
    pub quoted: Option<QuotedRef>,
}

impl InboundMessage {
    pub fn from_context(ctx: &MessageContext) -> Self {
        Self::from_parts(&ctx.message, &ctx.info)
    }

    /// Pure normalization seam: no Client required, unit-testable offline.
    pub fn from_parts(msg: &wa::Message, info: &MessageInfo) -> Self {
        let text = msg.text_content().map(str::to_string);
        let mut mentions = Vec::new();
        let mut quoted = None;

        if let Some(ext) = msg.extended_text_message.as_option() {
            if let Some(ci) = ext.context_info.as_option() {
                for jid in &ci.mentioned_jid {
                    mentions.push(jid.to_string());
                }
                if ci.quoted_message.as_option().is_some() {
                    quoted = Some(QuotedRef {
                        id: ci.stanza_id.clone().unwrap_or_default(),
                        participant: ci.participant.clone(),
                        chat: ci.remote_jid.clone(),
                    });
                }
            }
        }

        Self {
            id: info.id.as_str().to_string(),
            chat: info.source.chat.to_string(),
            sender: info.source.sender.to_string(),
            sender_alt: info.source.sender_alt.as_ref().map(|j| j.to_string()),
            is_group: info.source.is_group,
            is_from_me: info.source.is_from_me,
            timestamp: info.timestamp.as_secs(),
            text,
            mentions,
            quoted,
        }
    }
}

/// True when the message quotes (replies to) a message sent by the bot itself,
/// mirroring the Bun handler's `quoted.fromMe` check. Pure.
#[allow(dead_code)] // used by the group mention/reply gating in Stage 5 interaction work
pub fn is_reply_to_bot(msg: &InboundMessage, bot_jid: &str) -> bool {
    msg.quoted
        .as_ref()
        .map(|q| q.participant.as_deref() == Some(bot_jid))
        .unwrap_or(false)
}

/// Outbound text message to a chat.
#[allow(dead_code)]
pub fn text_outbound(chat: &str, text: &str) -> anyhow::Result<(Jid, wa::Message)> {
    let jid: Jid = chat
        .parse()
        .map_err(|e| anyhow::anyhow!("invalid jid {chat}: {e}"))?;
    Ok((jid, wa::Message::text(text.to_string())))
}

#[cfg(test)]
mod tests {
    use super::*;
    use whatsapp_rust::wacore::time::Timestamp;
    use whatsapp_rust::wacore::types::message::{MessageInfo, MessageSource};

    fn info(chat: &str, sender: &str, is_group: bool, id: &str) -> MessageInfo {
        MessageInfo {
            source: MessageSource {
                chat: chat.parse().unwrap(),
                sender: sender.parse().unwrap(),
                is_from_me: false,
                is_group,
                ..Default::default()
            },
            id: id.parse().unwrap(),
            timestamp: Timestamp::from_secs(1_700_000_000).unwrap(),
            ..Default::default()
        }
    }

    #[test]
    fn normalizes_dm_text_message() {
        let msg = wa::Message::text("hello".to_string());
        let m = InboundMessage::from_parts(
            &msg,
            &info(
                "6281@s.whatsapp.net",
                "6281@s.whatsapp.net",
                false,
                "ABC123",
            ),
        );
        assert_eq!(m.text.as_deref(), Some("hello"));
        assert_eq!(m.chat, "6281@s.whatsapp.net");
        assert!(!m.is_group);
        assert!(!m.is_from_me);
        assert!(m.mentions.is_empty());
        assert!(m.quoted.is_none());
    }

    #[test]
    fn extracts_structured_mentions_and_quote() {
        let mut ext = wa::message::ExtendedTextMessage::default();
        let mut ci = wa::ContextInfo::default();
        ci.mentioned_jid = vec!["6282@s.whatsapp.net".to_string(), "12036@g.us".to_string()];
        ci.stanza_id = Some("QID42".to_string());
        ci.participant = Some("6283@s.whatsapp.net".to_string());
        ci.quoted_message =
            whatsapp_rust::waproto::protobuf::MessageField::some(wa::Message::default());
        ext.context_info = whatsapp_rust::waproto::protobuf::MessageField::some(ci);
        let mut msg = wa::Message::default();
        msg.extended_text_message = whatsapp_rust::waproto::protobuf::MessageField::some(ext);
        let m = InboundMessage::from_parts(
            &msg,
            &info("12036@g.us", "6282@s.whatsapp.net", true, "G1"),
        );
        assert!(m.is_group);
        assert_eq!(m.mentions, vec!["6282@s.whatsapp.net", "12036@g.us"]);
        let q = m.quoted.unwrap();
        assert_eq!(q.id, "QID42");
        assert_eq!(q.participant.as_deref(), Some("6283@s.whatsapp.net"));
    }

    #[test]
    fn lid_alt_sender_is_preserved() {
        let mut i = info("6281@s.whatsapp.net", "999@lid", false, "X1");
        i.source.sender_alt = Some("6281@s.whatsapp.net".parse().unwrap());
        let m = InboundMessage::from_parts(&wa::Message::default(), &i);
        assert_eq!(m.sender, "999@lid");
        assert_eq!(m.sender_alt.as_deref(), Some("6281@s.whatsapp.net"));
    }

    #[test]
    fn reply_to_bot_detection() {
        let i = info("6281@s.whatsapp.net", "6281@s.whatsapp.net", false, "R1");
        let m = InboundMessage::from_parts(&wa::Message::default(), &i);
        assert!(!is_reply_to_bot(&m, "bot@s.whatsapp.net"));
        let mut m2 = m.clone();
        m2.quoted = Some(QuotedRef {
            id: "X".into(),
            participant: Some("bot@s.whatsapp.net".into()),
            chat: None,
        });
        assert!(is_reply_to_bot(&m2, "bot@s.whatsapp.net"));
        assert!(!is_reply_to_bot(&m2, "other@s.whatsapp.net"));
    }

    #[test]
    fn text_outbound_parses_jid() {
        let (jid, msg) = text_outbound("6281@s.whatsapp.net", "hi").unwrap();
        assert_eq!(jid.to_string(), "6281@s.whatsapp.net");
        assert_eq!(msg.conversation, Some("hi".to_string()));
    }

    #[test]
    fn text_outbound_rejects_garbage() {
        assert!(text_outbound("not a jid", "hi").is_err());
    }
}
