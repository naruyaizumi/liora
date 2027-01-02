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
        let info = &ctx.info;
        let msg = &ctx.message;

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
            timestamp: info.timestamp.as_secs() as i64,
            text,
            mentions,
            quoted,
        }
    }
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
