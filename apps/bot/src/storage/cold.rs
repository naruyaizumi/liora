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

/// Per-connection pragmas applied to every pooled connection: WAL, foreign
/// keys, NORMAL sync (durable across app crashes; protocol state lives in
/// the separate SqliteStore DB), and a busy timeout so pool contention waits
/// instead of failing immediately with SQLITE_BUSY.
#[derive(Debug)]
struct Pragmas;

impl diesel::r2d2::CustomizeConnection<SqliteConnection, diesel::r2d2::Error> for Pragmas {
    fn on_acquire(&self, conn: &mut SqliteConnection) -> Result<(), diesel::r2d2::Error> {
        use diesel::connection::SimpleConnection;
        conn.batch_execute(
            "PRAGMA journal_mode = WAL;
             PRAGMA foreign_keys = ON;
             PRAGMA synchronous = NORMAL;
             PRAGMA busy_timeout = 5000;",
        )
        .map_err(diesel::r2d2::Error::QueryError)
    }
}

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
        // Pragmas must apply to every pooled connection, not just the one that
        // runs migrations — use a connection customizer.
        let pool = Pool::builder()
            .max_size(4)
            .connection_customizer(Box::new(Pragmas))
            .build(manager)?;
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

    /// Upsert a contact row (jid/lid/pn/name/notify), mirroring the Bun store.
    #[allow(dead_code)] // used by Stage 3 plugins
    pub fn upsert_contact(
        &self,
        jid: &str,
        lid: Option<&str>,
        pn: Option<&str>,
        name: Option<&str>,
        notify: Option<&str>,
    ) -> anyhow::Result<()> {
        let mut c = self.conn()?;
        diesel::sql_query(
            "INSERT INTO contacts (jid, lid, pn, name, notify) VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(jid) DO UPDATE SET
               lid = COALESCE(excluded.lid, contacts.lid),
               pn = COALESCE(excluded.pn, contacts.pn),
               name = COALESCE(excluded.name, contacts.name),
               notify = COALESCE(excluded.notify, contacts.notify)",
        )
        .bind::<diesel::sql_types::Text, _>(jid)
        .bind::<diesel::sql_types::Nullable<diesel::sql_types::Text>, _>(lid)
        .bind::<diesel::sql_types::Nullable<diesel::sql_types::Text>, _>(pn)
        .bind::<diesel::sql_types::Nullable<diesel::sql_types::Text>, _>(name)
        .bind::<diesel::sql_types::Nullable<diesel::sql_types::Text>, _>(notify)
        .execute(&mut c)?;
        Ok(())
    }

    /// Upsert a chat row (name/archived/pinned/mute_until/unread/locked).
    #[allow(dead_code)] // used by Stage 3 plugins
    pub fn upsert_chat(
        &self,
        jid: &str,
        name: Option<&str>,
        unread: Option<i64>,
    ) -> anyhow::Result<()> {
        let mut c = self.conn()?;
        diesel::sql_query(
            "INSERT INTO chats (jid, name, unread) VALUES (?1, ?2, ?3)
             ON CONFLICT(jid) DO UPDATE SET
               name = COALESCE(excluded.name, chats.name),
               unread = COALESCE(excluded.unread, chats.unread)",
        )
        .bind::<diesel::sql_types::Text, _>(jid)
        .bind::<diesel::sql_types::Nullable<diesel::sql_types::Text>, _>(name)
        .bind::<diesel::sql_types::Nullable<diesel::sql_types::BigInt>, _>(unread)
        .execute(&mut c)?;
        Ok(())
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
    fn contact_upsert_merges_without_clobbering() {
        let store = open_test();
        store
            .upsert_contact(
                "6281@s.whatsapp.net",
                None,
                Some("6281"),
                Some("Alice"),
                None,
            )
            .unwrap();
        store
            .upsert_contact(
                "6281@s.whatsapp.net",
                Some("999@lid"),
                None,
                None,
                Some("A"),
            )
            .unwrap();
        let mut c = store.conn().unwrap();
        #[derive(QueryableByName)]
        struct ContactRow {
            #[diesel(sql_type = diesel::sql_types::Nullable<diesel::sql_types::Text>)]
            lid: Option<String>,
            #[diesel(sql_type = diesel::sql_types::Nullable<diesel::sql_types::Text>)]
            pn: Option<String>,
            #[diesel(sql_type = diesel::sql_types::Nullable<diesel::sql_types::Text>)]
            name: Option<String>,
            #[diesel(sql_type = diesel::sql_types::Nullable<diesel::sql_types::Text>)]
            notify: Option<String>,
        }
        let row: ContactRow = diesel::sql_query(
            "SELECT lid, pn, name, notify FROM contacts WHERE jid = '6281@s.whatsapp.net'",
        )
        .get_result(&mut c)
        .unwrap();
        assert_eq!(row.lid.as_deref(), Some("999@lid"));
        assert_eq!(row.pn.as_deref(), Some("6281"));
        assert_eq!(row.name.as_deref(), Some("Alice"));
        assert_eq!(row.notify.as_deref(), Some("A"));
    }

    #[test]
    fn chat_upsert_sets_and_preserves_unread() {
        let store = open_test();
        store.upsert_chat("g@g.us", Some("Group"), Some(3)).unwrap();
        store.upsert_chat("g@g.us", None, None).unwrap();
        let mut c = store.conn().unwrap();
        #[derive(QueryableByName)]
        struct ChatRow {
            #[diesel(sql_type = diesel::sql_types::Nullable<diesel::sql_types::Text>)]
            name: Option<String>,
            #[diesel(sql_type = diesel::sql_types::Nullable<diesel::sql_types::BigInt>)]
            unread: Option<i64>,
        }
        let row: ChatRow = diesel::sql_query("SELECT name, unread FROM chats WHERE jid = 'g@g.us'")
            .get_result(&mut c)
            .unwrap();
        assert_eq!(row.name.as_deref(), Some("Group"));
        assert_eq!(row.unread, Some(3));
    }

    #[test]
    fn soak_many_claims_then_prune_holds_cap() {
        let dir = tempfile::tempdir().unwrap();
        let store = ColdStore::open(&dir.path().join("liora.db"), 14, 1_000).unwrap();
        let now = now_secs();
        let start = std::time::Instant::now();
        let n = 50_000;
        for i in 0..n {
            store
                .claim("c@g.us", &format!("soak-{i}"), false, now - (i % 100))
                .unwrap();
        }
        let claim_secs = start.elapsed().as_secs_f64();
        let (_, by_cap) = store.prune().unwrap();
        let mut c = store.conn().unwrap();
        let count: i64 = diesel::sql_query("SELECT COUNT(*) AS c FROM messages")
            .load::<CountRow>(&mut c)
            .unwrap()
            .first()
            .map(|r| r.c)
            .unwrap_or(0);
        assert!(count <= 1_000, "prune must hold the row cap, got {count}");
        assert!(by_cap > 0);
        eprintln!("soak: {n} claims in {claim_secs:.2}s, pruned {by_cap}, remaining {count}");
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
