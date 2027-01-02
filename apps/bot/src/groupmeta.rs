//! Pure group-metadata helpers ported from `plugins/group/group-settings.ts`
//! and `plugins/group/group-community.ts`. Offline-testable.

use regex::Regex;
use std::sync::LazyLock;

/// Port of `toggle` in group-settings.ts.
pub fn toggle(value: &str) -> Result<bool, String> {
    match value {
        "on" => Ok(true),
        "off" => Ok(false),
        _ => Err("Use on or off".to_string()),
    }
}

/// Port of `TIMERS` (disappearing-message durations, shared by both group plugins).
pub fn disappear_seconds(label: &str) -> Option<u64> {
    match label {
        "off" => Some(0),
        "24h" => Some(86_400),
        "7d" => Some(604_800),
        "90d" => Some(7_776_000),
        _ => None,
    }
}

/// Port of `GROUP_JID` in group-community.ts.
pub fn is_group_jid(value: &str) -> bool {
    static RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[\d-]+@g\.us$").unwrap());
    RE.is_match(value)
}

/// Port of `resolveCommunity`: explicit flag wins, else the current chat when
/// it is a community, else its linked parent.
pub fn resolve_community(
    group_is_community: bool,
    linked_parent: Option<&str>,
    chat: &str,
    flag: Option<&str>,
) -> Result<String, String> {
    let current = if group_is_community {
        Some(chat)
    } else {
        linked_parent
    };
    flag.map(|f| f.to_string())
        .or_else(|| current.map(|c| c.to_string()))
        .ok_or_else(|| "c=<community id>, or use this inside a community group".to_string())
}

/// Plain view of the Baileys `GroupMetadata` fields used by `describe`.
pub struct GroupMetaView<'a> {
    pub subject: &'a str,
    pub id: &'a str,
    pub owner: Option<&'a str>,
    pub participant_count: usize,
    pub admin_count: usize,
    pub announce: bool,
    pub restrict: bool,
    pub member_add_mode: bool,
    pub join_approval_mode: bool,
    pub ephemeral_duration: u32,
    pub member_share_history_mode: Option<&'a str>,
    pub allow_admin_reports: Option<bool>,
    pub is_community: bool,
    pub linked_parent: Option<&'a str>,
    pub suspended: bool,
    pub desc: Option<&'a str>,
}

fn user_of(jid: &str) -> &str {
    jid.split('@').next().unwrap_or(jid)
}

/// Port of `describe` in group-settings.ts.
pub fn describe_group(meta: &GroupMetaView) -> String {
    let yes_no = |flag: bool| if flag { "yes" } else { "no" };
    let mut lines = vec![
        format!("*{}*", meta.subject),
        format!("ID: {}", meta.id),
        format!(
            "Members: {} ({} admins)",
            meta.participant_count, meta.admin_count
        ),
        format!("Admins only chat: {}", yes_no(meta.announce)),
        format!("Admins only settings: {}", yes_no(meta.restrict)),
        format!(
            "Who adds members: {}",
            if meta.member_add_mode {
                "all"
            } else {
                "admins"
            }
        ),
        format!("Join approval: {}", yes_no(meta.join_approval_mode)),
        format!("Disappearing: {}s", meta.ephemeral_duration),
    ];
    if let Some(owner) = meta.owner {
        lines.insert(2, format!("Creator: @{}", user_of(owner)));
    }
    if let Some(mode) = meta.member_share_history_mode {
        lines.push(format!("History sharing: {mode}"));
    }
    if let Some(reports) = meta.allow_admin_reports {
        lines.push(format!("Reports: {}", yes_no(reports)));
    }
    if meta.is_community {
        lines.push("Type: community".to_string());
    }
    if let Some(parent) = meta.linked_parent {
        lines.push(format!("Community: {parent}"));
    }
    if meta.suspended {
        lines.push("SUSPENDED by WhatsApp".to_string());
    }
    if let Some(desc) = meta.desc {
        lines.push(format!("\n{desc}"));
    }
    lines.join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn toggle_and_timers() {
        assert_eq!(toggle("on"), Ok(true));
        assert_eq!(toggle("off"), Ok(false));
        assert!(toggle("yes").is_err());
        assert_eq!(disappear_seconds("off"), Some(0));
        assert_eq!(disappear_seconds("90d"), Some(7_776_000));
        assert_eq!(disappear_seconds("30d"), None);
    }

    #[test]
    fn group_jid_and_community_resolution() {
        assert!(is_group_jid("12345-67890@g.us"));
        assert!(!is_group_jid("12345@s.whatsapp.net"));
        assert!(!is_group_jid("123@g.us.evil.com"));

        assert_eq!(
            resolve_community(true, None, "111@g.us", None).as_deref(),
            Ok("111@g.us")
        );
        assert_eq!(
            resolve_community(false, Some("222@g.us"), "333@g.us", None).as_deref(),
            Ok("222@g.us")
        );
        assert_eq!(
            resolve_community(false, None, "333@g.us", Some("444@g.us")).as_deref(),
            Ok("444@g.us")
        );
        assert!(resolve_community(false, None, "333@g.us", None).is_err());
    }

    #[test]
    fn describe_formatting() {
        let meta = GroupMetaView {
            subject: "Test Group",
            id: "123@g.us",
            owner: Some("6281@s.whatsapp.net"),
            participant_count: 10,
            admin_count: 2,
            announce: true,
            restrict: false,
            member_add_mode: false,
            join_approval_mode: true,
            ephemeral_duration: 604_800,
            member_share_history_mode: Some("all"),
            allow_admin_reports: Some(true),
            is_community: true,
            linked_parent: Some("999@g.us"),
            suspended: false,
            desc: Some("hello"),
        };
        let out = describe_group(&meta);
        assert!(out.contains("*Test Group*"));
        assert!(out.contains("Creator: @6281"));
        assert!(out.contains("Members: 10 (2 admins)"));
        assert!(out.contains("Admins only chat: yes"));
        assert!(out.contains("Who adds members: admins"));
        assert!(out.contains("Disappearing: 604800s"));
        assert!(out.contains("Type: community"));
        assert!(out.contains("Community: 999@g.us"));
        assert!(out.ends_with("hello"));
    }
}
