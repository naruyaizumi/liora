//! Storage layer: bounded in-memory Hot Store in front of the SQLite
//! Cold Store. Protocol (Signal) state lives only in whatsapp-rust's own
//! SqliteStore database and is never cached here.

pub mod cold;
pub mod hot;

pub use cold::ColdStore;
pub use hot::HotStore;
