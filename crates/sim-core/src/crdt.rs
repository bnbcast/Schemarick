//! Zero-dependency Last-Write-Wins (LWW) Map CRDT with Lamport timestamps for multiplayer sync.

use std::collections::BTreeMap;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LwwEntry {
    pub clock: u64,
    pub peer_id: u32,
    pub value: Option<String>, // `None` = tombstone deletion
}

/// Deterministic, commutative, associative, idempotent LWW-Map CRDT.
#[derive(Debug, Clone)]
pub struct LwwMap {
    peer_id: u32,
    clock: u64,
    entries: BTreeMap<String, LwwEntry>,
}

impl LwwMap {
    pub fn new(peer_id: u32) -> Self {
        Self {
            peer_id,
            clock: 0,
            entries: BTreeMap::new(),
        }
    }

    pub fn set(&mut self, key: impl Into<String>, value: impl Into<String>) -> (String, LwwEntry) {
        self.clock = self.clock.saturating_add(1);
        let k = key.into();
        let entry = LwwEntry {
            clock: self.clock,
            peer_id: self.peer_id,
            value: Some(value.into()),
        };
        self.entries.insert(k.clone(), entry.clone());
        (k, entry)
    }

    pub fn delete(&mut self, key: impl Into<String>) -> (String, LwwEntry) {
        self.clock = self.clock.saturating_add(1);
        let k = key.into();
        let entry = LwwEntry {
            clock: self.clock,
            peer_id: self.peer_id,
            value: None,
        };
        self.entries.insert(k.clone(), entry.clone());
        (k, entry)
    }

    pub fn get(&self, key: &str) -> Option<&str> {
        self.entries.get(key).and_then(|e| e.value.as_deref())
    }

    /// Merge a single remote update; ties break deterministically by higher `peer_id`.
    pub fn apply(&mut self, key: String, remote: LwwEntry) {
        self.clock = self.clock.max(remote.clock);
        let should_replace = match self.entries.get(&key) {
            None => true,
            Some(local) => (remote.clock, remote.peer_id) > (local.clock, local.peer_id),
        };
        if should_replace {
            self.entries.insert(key, remote);
        }
    }

    /// Merge an entire remote `LwwMap` state into `self`.
    pub fn merge(&mut self, other: &LwwMap) {
        for (k, v) in &other.entries {
            self.apply(k.clone(), v.clone());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn merges_commutatively_with_tombstones() {
        let mut a = LwwMap::new(1);
        let mut b = LwwMap::new(2);
        a.set("r1.ohms", "220");
        b.set("r1.ohms", "330"); // same clock 1, higher peer_id=2 wins

        let mut ab = a.clone();
        ab.merge(&b);
        let mut ba = b.clone();
        ba.merge(&a);
        assert_eq!(ab.get("r1.ohms"), Some("330"));
        assert_eq!(ba.get("r1.ohms"), Some("330"));

        ab.delete("r1.ohms");
        ba.merge(&ab);
        assert_eq!(ba.get("r1.ohms"), None);
    }
}
