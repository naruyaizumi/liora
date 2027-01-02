//! SQLite Cold Store: authoritative application storage (messages for
//! duplicate-claim + getMessage, contacts, chats), mirroring the Bun bot's
//! store.db schema with age/row retention. Uses diesel/sqlite sharing the
//! same libsqlite3-sys as whatsapp-rust's SqliteStore. The whatsapp-rust
//! protocol database is a separate file owned by SqliteStore and is never
//! touched here.

use diesel::prelude::*;
use diesel::r2d2::{ConnectionManager, Pool};
use std::path::Path;

type SqlitePool = Pool<ConnectionManager<SqliteConnection>>;

pub struct ColdStore {
    pool: SqlitePool,
    retention_days: i64,
    max_messages: i64,
}

impl ColdStore {
    pub fn open(path: &Path, retention_days: u32, max_messages: u32) -> anyhow::Result<Self> {
        if let Some(parent) = path.parent() {
            if !parent.as_os_str().is_empty() {
                std::fs::create_dir_all(parent)?;
            }
        }
        let url = path.to_string_lossy().to_string();
        let manager = ConnectionManager::<SqliteConnection>::new(url);
        let pool = Pool::builder().max_size(4).build(manager)?;
        let store = Self {
            pool,
            retention_days: retention_days as i64,
            max_messages: max_messages as i64,
        };
        store.migrate()?;
        Ok(store)
    }

    fn conn(
        &self,
    ) -> anyhow::Result<diesel::r2d2::PooledConnection<ConnectionManager<SqliteConnection>>> {
        Ok(self.pool.get()?)
    }

    fn migrate(&self) -> anyhow::Result<()> {
        let mut c = self.conn()?;
        diesel::sql_query("PRAGMA journal_mode = WAL").execute(&mut c)?;
        diesel::sql_query("PRAGMA foreign_keys = ON").execute(&mut c)?;
        diesel::sql_query(
            "CREATE TABLE IF NOT EXISTS messages (
                chat TEXT NOT NULL,
                id TEXT NOT NULL,
                from_me INTEGER NOT NULL,
                participant TEXT,
                ts INTEGER NOT NULL,
                data BLOB,
                PRIMARY KEY (chat, id, from_me)
            )",
        )
        .execute(&mut c)?;
        diesel::sql_query("CREATE INDEX IF NOT EXISTS messages_ts ON messages (ts)")
            .execute(&mut c)?;
        diesel::sql_query(
            "CREATE TABLE IF NOT EXISTS contacts (
                jid TEXT PRIMARY KEY,
                lid TEXT,
                pn TEXT,
                name TEXT,
                notify TEXT
            )",
        )
        .execute(&mut c)?;
        diesel::sql_query("CREATE INDEX IF NOT EXISTS contacts_lid ON contacts (lid)")
            .execute(&mut c)?;
        diesel::sql_query("CREATE INDEX IF NOT EXISTS contacts_pn ON contacts (pn)")
            .execute(&mut c)?;
        diesel::sql_query(
            "CREATE TABLE IF NOT EXISTS chats (
                jid TEXT PRIMARY KEY,
                name TEXT,
                archived INTEGER,
                pinned INTEGER,
                mute_until INTEGER,
                unread INTEGER,
                locked INTEGER
            )",
        )
        .execute(&mut c)?;
        Ok(())
    }

    /// Atomically claim a message id for a chat. Returns false if the message
    /// was already seen (duplicate), true if this call claimed it. Survives
    /// restarts because the claim is a SQLite insert, not in-memory state.
    pub fn claim(&self, chat: &str, id: &str, from_me: bool, ts: i64) -> anyhow::Result<bool> {
        let mut c = self.conn()?;
        let res = diesel::sql_query(
            "INSERT OR IGNORE INTO messages (chat, id, from_me, participant, ts, data)
             VALUES (?1, ?2, ?3, NULL, ?4, NULL)",
        )
        .bind::<diesel::sql_types::Text, _>(chat)
        .bind::<diesel::sql_types::Text, _>(id)
        .bind::<diesel::sql_types::Bool, _>(from_me)
        .bind::<diesel::sql_types::BigInt, _>(ts)
        .execute(&mut c)?;
        Ok(res == 1)
    }

    /// Remember a (sent) message's serialized data so quoted replies and
    /// retries can resolve it later, mirroring the Bun store's `remember`.
    #[allow(dead_code)] // wired to the send path in Stage 3
    pub fn remember_message(
        &self,
        chat: &str,
        id: &str,
        from_me: bool,
        ts: i64,
        data: &[u8],
    ) -> anyhow::Result<()> {
        let mut c = self.conn()?;
        diesel::sql_query(
            "INSERT OR IGNORE INTO messages (chat, id, from_me, participant, ts, data)
             VALUES (?1, ?2, ?3, NULL, ?4, ?5)",
        )
        .bind::<diesel::sql_types::Text, _>(chat)
        .bind::<diesel::sql_types::Text, _>(id)
        .bind::<diesel::sql_types::Bool, _>(from_me)
        .bind::<diesel::sql_types::BigInt, _>(ts)
        .bind::<diesel::sql_types::Binary, _>(data)
        .execute(&mut c)?;
        Ok(())
    }

    /// Fetch a stored message blob by (chat, id), mirroring `getMessage`.
    #[allow(dead_code)] // quoted-reply/retry lookups in Stage 3
    pub fn get_message(&self, chat: &str, id: &str) -> anyhow::Result<Option<Vec<u8>>> {
        let mut c = self.conn()?;
        #[derive(QueryableByName)]
        struct DataRow {
            #[diesel(sql_type = diesel::sql_types::Nullable<diesel::sql_types::Binary>)]
            data: Option<Vec<u8>>,
        }
        let rows =
            diesel::sql_query("SELECT data FROM messages WHERE chat = ?1 AND id = ?2 LIMIT 1")
                .bind::<diesel::sql_types::Text, _>(chat)
                .bind::<diesel::sql_types::Text, _>(id)
                .load::<DataRow>(&mut c)?;
        Ok(rows.into_iter().next().and_then(|r| r.data))
    }

    /// Age- and count-bounded pruning, run periodically by the caller.
    pub fn prune(&self) -> anyhow::Result<(u64, u64)> {
        let mut c = self.conn()?;
        let cutoff = now_secs() - self.retention_days * 86_400;
        let by_age = diesel::sql_query("DELETE FROM messages WHERE ts < ?1")
            .bind::<diesel::sql_types::BigInt, _>(cutoff)
            .execute(&mut c)? as u64;
        let count: i64 = diesel::sql_query("SELECT COUNT(*) AS c FROM messages")
            .load::<CountRow>(&mut c)?
            .first()
            .map(|r| r.c)
            .unwrap_or(0);
        let by_cap = if count > self.max_messages {
            let drop = (count - self.max_messages) as i64;
            diesel::sql_query(
                "DELETE FROM messages WHERE rowid IN (
                    SELECT rowid FROM messages ORDER BY ts ASC LIMIT ?1
                 )",
            )
            .bind::<diesel::sql_types::BigInt, _>(drop)
            .execute(&mut c)? as u64
        } else {
            0
        };
        Ok((by_age, by_cap))
    }
}

#[derive(QueryableByName)]
struct CountRow {
    #[diesel(sql_type = diesel::sql_types::BigInt)]
    c: i64,
}

fn now_secs() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn open_test() -> ColdStore {
        ColdStore::open(Path::new(":memory:"), 14, 100).unwrap()
    }

    #[test]
    fn claim_is_idempotent() {
        let store = open_test();
        assert!(store.claim("c@g.us", "m1", false, 100).unwrap());
        assert!(!store.claim("c@g.us", "m1", false, 100).unwrap());
        assert!(store.claim("c@g.us", "m2", false, 100).unwrap());
        assert!(store
            .claim("other@s.whatsapp.net", "m1", false, 100)
            .unwrap());
    }

    #[test]
    fn message_data_roundtrips_and_survives_reopen() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("liora.db");
        {
            let store = open_test_at(&path);
            store
                .remember_message("c@g.us", "m9", true, 100, b"protobuf-bytes")
                .unwrap();
            assert_eq!(
                store.get_message("c@g.us", "m9").unwrap(),
                Some(b"protobuf-bytes".to_vec())
            );
            assert!(store.get_message("c@g.us", "missing").unwrap().is_none());
        }
        {
            let store = open_test_at(&path);
            assert_eq!(
                store.get_message("c@g.us", "m9").unwrap(),
                Some(b"protobuf-bytes".to_vec())
            );
        }
    }

    fn open_test_at(path: &std::path::Path) -> ColdStore {
        ColdStore::open(path, 14, 100).unwrap()
    }

    #[test]
    fn claim_survives_reopen_stage4_restart_recovery() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("liora.db");
        {
            let store = ColdStore::open(&path, 14, 100).unwrap();
            assert!(store.claim("c@g.us", "m1", false, 100).unwrap());
        }
        {
            let store = ColdStore::open(&path, 14, 100).unwrap();
            assert!(!store.claim("c@g.us", "m1", false, 100).unwrap());
            assert!(store.claim("c@g.us", "m2", false, 101).unwrap());
        }
    }

    #[test]
    fn prune_respects_retention_and_cap() {
        let store = ColdStore::open(Path::new(":memory:"), 1, 5).unwrap();
        let now = now_secs();
        for i in 0..8 {
            store
                .claim("c", &format!("m{i}"), false, now - i * 10)
                .unwrap();
        }
        let (by_age, by_cap) = store.prune().unwrap();
        assert!(by_age > 0 || by_cap > 0);
        let mut c = store.conn().unwrap();
        let count: i64 = diesel::sql_query("SELECT COUNT(*) AS c FROM messages")
            .load::<CountRow>(&mut c)
            .unwrap()
            .first()
            .map(|r| r.c)
            .unwrap_or(0);
        assert!(count <= 5);
    }
}
