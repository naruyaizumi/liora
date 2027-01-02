//! Bounded in-memory Hot Store. Never authoritative: every entry is
//! reconstructable from the SQLite Cold Store, so eviction is always a
//! recoverable cache miss. Enforces both an entry-count cap and a
//! byte-budget cap with insertion-order (FIFO) eviction.

use parking_lot::Mutex;
use std::collections::{HashMap, VecDeque};

pub struct HotStore {
    max_entries: usize,
    max_bytes: usize,
    state: Mutex<HotState>,
}

struct HotState {
    map: HashMap<String, Vec<u8>>,
    order: VecDeque<String>,
    bytes: usize,
}

impl HotStore {
    pub fn new(max_entries: usize, max_bytes: usize) -> Self {
        Self {
            max_entries,
            max_bytes,
            state: Mutex::new(HotState {
                map: HashMap::new(),
                order: VecDeque::new(),
                bytes: 0,
            }),
        }
    }

    #[allow(dead_code)] // used by tests; hot path uses contains()
    pub fn get(&self, key: &str) -> Option<Vec<u8>> {
        self.state.lock().map.get(key).cloned()
    }

    /// Clone-free membership check for the hot-path dedup lookup.
    pub fn contains(&self, key: &str) -> bool {
        self.state.lock().map.contains_key(key)
    }

    pub fn put(&self, key: String, value: Vec<u8>) {
        let mut st = self.state.lock();
        let value_len = value.len();
        if let Some(old) = st.map.insert(key.clone(), value) {
            st.bytes = st.bytes.saturating_sub(old.len());
        } else {
            st.order.push_back(key);
        }
        st.bytes += value_len;
        while st.map.len() > self.max_entries || st.bytes > self.max_bytes {
            match st.order.pop_front() {
                Some(old_key) => {
                    if let Some(old) = st.map.remove(&old_key) {
                        st.bytes = st.bytes.saturating_sub(old.len());
                    }
                }
                None => break,
            }
        }
    }

    #[allow(dead_code)]
    pub fn len(&self) -> usize {
        self.state.lock().map.len()
    }

    #[allow(dead_code)]
    pub fn bytes(&self) -> usize {
        self.state.lock().bytes
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn contains_and_put_avoid_extra_clones() {
        let h = HotStore::new(10, 1024);
        assert!(!h.contains("k"));
        h.put("k".to_string(), vec![1, 2, 3]);
        assert!(h.contains("k"));
        assert_eq!(h.get("k"), Some(vec![1, 2, 3]));
        // replace in place: entry count stays 1, bytes tracked once
        h.put("k".to_string(), vec![9]);
        assert_eq!(h.len(), 1);
        assert_eq!(h.get("k"), Some(vec![9]));
    }

    #[test]
    fn evicts_oldest_beyond_entry_cap() {
        let hot = HotStore::new(3, usize::MAX);
        for i in 0..5 {
            hot.put(format!("k{i}"), vec![1u8]);
        }
        assert_eq!(hot.len(), 3);
        assert!(hot.get("k0").is_none());
        assert!(hot.get("k4").is_some());
    }

    #[test]
    fn evicts_until_under_byte_cap() {
        let hot = HotStore::new(usize::MAX, 10);
        hot.put("a".into(), vec![0u8; 8]);
        hot.put("b".into(), vec![0u8; 8]);
        assert!(hot.bytes() <= 10);
        assert!(hot.get("a").is_none());
        assert!(hot.get("b").is_some());
    }

    #[test]
    fn overwrite_does_not_double_count() {
        let hot = HotStore::new(10, 100);
        hot.put("a".into(), vec![0u8; 10]);
        hot.put("a".into(), vec![0u8; 4]);
        assert_eq!(hot.bytes(), 4);
        assert_eq!(hot.len(), 1);
    }
}
