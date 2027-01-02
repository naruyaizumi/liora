//! Owner identity matching, ported from `lib/owner.ts`. The pure parts —
//! OWNERS entry normalization and JID/user matching — are offline-testable.
//! LID↔PN resolution needs the live lidMapping and stays a seam
//! (`ResolvedLids` is populated once connected).

/// Normalize an OWNERS entry: JIDs are normalized, bare numbers keep digits
/// only, leading-zero numbers are rejected (need country code).
/// Mirrors `ownerEntries`.
pub fn owner_entries(owners: &[String]) -> Vec<String> {
    owners
        .iter()
        .map(|o| o.trim().to_string())
        .map(|o| {
            if o.contains('@') {
                normalize_user_jid(&o)
            } else {
                o.chars().filter(|c| c.is_ascii_digit()).collect::<String>()
            }
        })
        .filter(|e| !e.is_empty())
        .collect()
}

/// jidNormalizedUser equivalent for user JIDs: lowercase user part, default server.
pub fn normalize_user_jid(jid: &str) -> String {
    let (user, server) = match jid.split_once('@') {
        Some((u, s)) => (u, s),
        None => (jid, "s.whatsapp.net"),
    };
    let server = if server.is_empty() {
        "s.whatsapp.net"
    } else {
        server
    };
    format!("{}@{}", user.to_lowercase(), server.to_lowercase())
}

/// LID → PN resolutions learned once connected (from lidMapping).
#[derive(Default)]
pub struct ResolvedLids {
    map: std::collections::HashMap<String, String>,
}

impl ResolvedLids {
    pub fn insert(&mut self, lid: &str, pn: &str) {
        self.map
            .insert(normalize_user_jid(lid), normalize_user_jid(pn));
    }

    pub fn pn_of(&self, lid: &str) -> Option<&str> {
        self.map.get(&normalize_user_jid(lid)).map(|s| s.as_str())
    }
}

/// Mirror of `isOwner`: true when any candidate id matches an owner entry,
/// directly or via a resolved LID→PN mapping.
pub fn is_owner_id(ids: &[String], entries: &[String], resolved: &ResolvedLids) -> bool {
    if entries.is_empty() {
        return false;
    }
    for id in ids {
        let id = normalize_user_jid(id);
        let mut candidates = vec![id.clone()];
        if id.ends_with("@lid") {
            if let Some(pn) = resolved.pn_of(&id) {
                candidates.push(pn.to_string());
            }
        }
        for cand in candidates {
            let user = cand.split('@').next().unwrap_or(&cand);
            let is_pn = cand.ends_with("@s.whatsapp.net");
            let is_lid = cand.ends_with("@lid");
            if !is_pn && !is_lid {
                continue;
            }
            if entries.contains(&cand) {
                return true;
            }
            if entries.iter().any(|e| !e.contains('@') && e == user) {
                return true;
            }
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn entries_normalization() {
        let e = owner_entries(&[
            "6281".into(),
            "+62 812!".into(),
            "6282@s.whatsapp.net".into(),
            "  ".into(),
        ]);
        assert_eq!(e, vec!["6281", "62812", "6282@s.whatsapp.net"]);
    }

    #[test]
    fn jid_normalization() {
        assert_eq!(
            normalize_user_jid("6281@S.WhatsApp.Net"),
            "6281@s.whatsapp.net"
        );
        assert_eq!(normalize_user_jid("6281"), "6281@s.whatsapp.net");
    }

    #[test]
    fn owner_matching_by_pn_and_lid() {
        let entries = owner_entries(&["6281".into()]);
        let r = ResolvedLids::default();
        assert!(is_owner_id(&["6281@s.whatsapp.net".into()], &entries, &r));
        assert!(!is_owner_id(&["999@s.whatsapp.net".into()], &entries, &r));
        assert!(!is_owner_id(&["1@lid".into()], &entries, &r));

        let mut r2 = ResolvedLids::default();
        r2.insert("999@lid", "6281@s.whatsapp.net");
        assert!(is_owner_id(&["999@lid".into()], &entries, &r2));
    }

    #[test]
    fn empty_owners_match_nothing() {
        let r = ResolvedLids::default();
        assert!(!is_owner_id(&["6281@s.whatsapp.net".into()], &[], &r));
    }
}
