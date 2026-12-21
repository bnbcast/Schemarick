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

    /// Merge a single remote update; ties break deterministically by higher
    /// `peer_id`, then by value, so merges converge regardless of delivery order.
    pub fn apply(&mut self, key: String, remote: LwwEntry) {
        self.clock = self.clock.max(remote.clock);
        let should_replace = match self.entries.get(&key) {
            None => true,
            Some(local) => {
                let remote_rank = (remote.clock, remote.peer_id, remote.value.as_deref());
                let local_rank = (local.clock, local.peer_id, local.value.as_deref());
                remote_rank > local_rank
            }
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

    /// Canonical snapshot encoding: a version header followed by stably sorted
    /// `key\tclock\tpeer\tvalue` rows. Keys and values are escaped so any string
    /// (tabs, newlines, backslashes, unicode) survives a round trip unchanged.
    pub fn encode_snapshot(&self) -> String {
        use std::fmt::Write as _;

        let mut out = String::new();
        let _ = writeln!(out, "lww1\t{}\t{}", self.peer_id, self.clock);
        for (key, entry) in &self.entries {
            let value = match &entry.value {
                Some(value) => format!("={}", escape_snapshot_field(value)),
                None => String::from("-"),
            };
            let _ = writeln!(
                out,
                "{}\t{}\t{}\t{}",
                escape_snapshot_field(key),
                entry.clock,
                entry.peer_id,
                value
            );
        }
        out
    }

    /// Strict inverse of [`LwwMap::encode_snapshot`]: malformed input is rejected
    /// with an error, never trusted or panicked on.
    pub fn decode_snapshot(encoded: &str) -> Result<LwwMap, &'static str> {
        let mut lines = encoded.split('\n');
        let mut header = lines.next().ok_or("missing snapshot header")?.split('\t');
        if header.next() != Some("lww1") {
            return Err("unsupported snapshot version");
        }
        let peer_id = header
            .next()
            .ok_or("missing peer id")?
            .parse::<u32>()
            .map_err(|_| "invalid peer id")?;
        let clock = header
            .next()
            .ok_or("missing clock")?
            .parse::<u64>()
            .map_err(|_| "invalid clock")?;
        if header.next().is_some() {
            return Err("trailing header fields");
        }
        let mut map = LwwMap {
            peer_id,
            clock,
            entries: BTreeMap::new(),
        };
        for line in lines {
            if line.is_empty() {
                continue; // trailing newline
            }
            let mut parts = line.splitn(4, '\t');
            let key = unescape_snapshot_field(parts.next().ok_or("missing key")?)?;
            let entry_clock = parts
                .next()
                .ok_or("missing entry clock")?
                .parse::<u64>()
                .map_err(|_| "invalid entry clock")?;
            let entry_peer = parts
                .next()
                .ok_or("missing entry peer")?
                .parse::<u32>()
                .map_err(|_| "invalid entry peer")?;
            let raw = parts.next().ok_or("missing entry value")?;
            let value = if raw == "-" {
                None
            } else {
                Some(unescape_snapshot_field(
                    raw.strip_prefix('=').ok_or("invalid value tag")?,
                )?)
            };
            let entry = LwwEntry {
                clock: entry_clock,
                peer_id: entry_peer,
                value,
            };
            if map.entries.insert(key, entry).is_some() {
                return Err("duplicate snapshot key");
            }
        }
        Ok(map)
    }
}

fn escape_snapshot_field(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for ch in text.chars() {
        match ch {
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            other => out.push(other),
        }
    }
    out
}

fn unescape_snapshot_field(text: &str) -> Result<String, &'static str> {
    let mut out = String::with_capacity(text.len());
    let mut chars = text.chars();
    while let Some(ch) = chars.next() {
        if ch != '\\' {
            out.push(ch);
            continue;
        }
        match chars.next() {
            Some('\\') => out.push('\\'),
            Some('n') => out.push('\n'),
            Some('r') => out.push('\r'),
            Some('t') => out.push('\t'),
            _ => return Err("invalid snapshot escape"),
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lz4::{compress_block, decompress_block};

    /// Deterministic xorshift PRNG so property failures are reproducible by seed.
    struct XorShift32(u32);

    impl XorShift32 {
        fn new(seed: u32) -> Self {
            Self(if seed == 0 { 0x9e37_79b9 } else { seed })
        }

        fn next(&mut self) -> u32 {
            let mut x = self.0;
            x ^= x << 13;
            x ^= x >> 17;
            x ^= x << 5;
            self.0 = x;
            x
        }

        fn below(&mut self, n: usize) -> usize {
            (self.next() as usize) % n
        }
    }

    fn same_state(a: &LwwMap, b: &LwwMap) -> bool {
        a.entries == b.entries && a.clock == b.clock
    }

    fn random_replica(rng: &mut XorShift32, peer: u32, keys: &[&str], ops: usize) -> LwwMap {
        let mut map = LwwMap::new(peer);
        for _ in 0..ops {
            let key = keys[rng.below(keys.len())];
            if rng.below(4) == 0 {
                map.delete(key);
            } else {
                map.set(key, format!("v{}", rng.next()));
            }
        }
        map
    }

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

    #[test]
    fn property_merge_is_commutative_associative_and_idempotent() {
        let keys = ["r1.ohms", "r2.ohms", "net:1", "w1.points"];
        for seed in 1..=32u32 {
            let mut rng = XorShift32::new(seed);
            let a = random_replica(&mut rng, 1, &keys, 6);
            let b = random_replica(&mut rng, 2, &keys, 6);
            let c = random_replica(&mut rng, 3, &keys, 6);

            // Commutativity: A merge B == B merge A.
            let mut ab = a.clone();
            ab.merge(&b);
            let mut ba = b.clone();
            ba.merge(&a);
            assert!(same_state(&ab, &ba), "commutativity failed for seed {seed}");

            // Idempotency: A merge A == A.
            let mut aa = a.clone();
            aa.merge(&a);
            assert!(same_state(&aa, &a), "idempotency failed for seed {seed}");

            // Associativity: (A merge B) merge C == A merge (B merge C).
            let mut left = a.clone();
            left.merge(&b);
            left.merge(&c);
            let mut bc = b.clone();
            bc.merge(&c);
            let mut right = a.clone();
            right.merge(&bc);
            assert!(same_state(&left, &right), "associativity failed for seed {seed}");

            // Order-independent convergence of the full three-replica state.
            let mut reversed = c.clone();
            reversed.merge(&b);
            reversed.merge(&a);
            assert!(same_state(&left, &reversed), "convergence failed for seed {seed}");
        }
    }

    #[test]
    fn fuzz_network_reordering_duplication_and_loss_converges() {
        let keys = ["U1.x", "U1.value", "W1.points", "net:1"];
        for seed in 1..=64u32 {
            let mut rng = XorShift32::new(seed);
            let peers = 4usize;
            let mut replicas: Vec<LwwMap> =
                (0..peers).map(|p| LwwMap::new(p as u32 + 1)).collect();
            let mut in_flight: Vec<(usize, String, LwwEntry)> = Vec::new();
            let mut delivered = 0usize;
            let mut dropped = 0usize;
            let mut duplicated = 0usize;

            for _ in 0..40 {
                let from = rng.below(peers);
                let key = keys[rng.below(keys.len())].to_string();
                let (key, entry) = if rng.below(5) == 0 {
                    replicas[from].delete(key)
                } else {
                    let value = format!("v{}", rng.next() % 997);
                    replicas[from].set(key, value)
                };
                for to in 0..peers {
                    if to == from {
                        continue;
                    }
                    // Deterministic loss and duplication so every seed exercises both.
                    if to == (from + 1) % peers {
                        dropped += 1;
                        continue;
                    }
                    in_flight.push((to, key.clone(), entry.clone()));
                    if to == (from + 2) % peers {
                        in_flight.push((to, key.clone(), entry.clone()));
                        duplicated += 1;
                    }
                }
                // Deliver a random subset in arbitrary order.
                for _ in 0..rng.below(4) {
                    if in_flight.is_empty() {
                        break;
                    }
                    let index = rng.below(in_flight.len());
                    let (to, key, entry) = in_flight.swap_remove(index);
                    replicas[to].apply(key, entry);
                    delivered += 1;
                }
            }

            // Network heals: deliver delayed packets, then run anti-entropy.
            while let Some((to, key, entry)) = in_flight.pop() {
                replicas[to].apply(key, entry);
                delivered += 1;
            }
            for _ in 0..2 {
                let states = replicas.clone();
                for (index, replica) in replicas.iter_mut().enumerate() {
                    for (other, state) in states.iter().enumerate() {
                        if index != other {
                            replica.merge(state);
                        }
                    }
                }
            }
            for i in 0..peers {
                for j in 0..peers {
                    assert!(
                        same_state(&replicas[i], &replicas[j]),
                        "seed {seed}: replicas {i}/{j} diverged"
                    );
                }
            }
            assert!(delivered > 0, "seed {seed}: nothing delivered");
            assert!(dropped > 0, "seed {seed}: no packet loss exercised");
            assert!(duplicated > 0, "seed {seed}: no duplicated packets exercised");
        }
    }

    #[test]
    fn fuzz_concurrent_delete_vs_edit_is_deterministic_and_never_resurrects() {
        for seed in 1..=64u32 {
            let mut rng = XorShift32::new(seed);
            let key = "U1.value";
            let mut editor = LwwMap::new(1);
            let mut deleter = LwwMap::new(2);
            editor.set(key, format!("edit-{}", rng.next()));
            deleter.delete(key); // same clock, higher peer id => delete wins
            let stale_edit = editor
                .entries
                .get(key)
                .cloned()
                .expect("editor's entry exists");

            let mut merged = editor.clone();
            merged.merge(&deleter);
            let mut merged_reverse = deleter.clone();
            merged_reverse.merge(&editor);
            assert!(same_state(&merged, &merged_reverse), "seed {seed}: merge order changed the result");
            assert_eq!(merged.get(key), None, "seed {seed}: tombstone must win the tie");

            merged.apply(key.to_string(), stale_edit); // reordered / duplicated stale edit
            assert_eq!(merged.get(key), None, "seed {seed}: stale edit resurrected a delete");

            let (_, newer) = merged.set(key, "newer");
            assert_eq!(merged.get(key), Some("newer"));
            assert_eq!(newer.clock, 2);
            merged.merge(&deleter); // the older delete cannot override a newer edit
            assert_eq!(merged.get(key), Some("newer"));
        }
    }

    #[test]
    fn snapshot_round_trips_identically_through_lz4() {
        let mut map = LwwMap::new(42);
        map.set("U1.value", "10k\nresistor\t\\tab");
        map.set("W1.points", "[[0,0],[10,10]]");
        map.set("unicode.µF", "µF😀\r\n");
        map.set("empty", "");
        map.delete("U2.value"); // tombstones survive the round trip too

        let encoded = map.encode_snapshot();
        let packed = compress_block(encoded.as_bytes());
        let unpacked = decompress_block(&packed, 1 << 20).expect("valid lz4 block");
        assert_eq!(unpacked.as_slice(), encoded.as_bytes());

        let text = std::str::from_utf8(&unpacked).expect("snapshot is utf-8");
        let decoded = LwwMap::decode_snapshot(text).expect("valid snapshot");
        assert!(same_state(&decoded, &map));
        assert_eq!(decoded.peer_id, map.peer_id);
        assert_eq!(decoded.encode_snapshot(), encoded, "re-encoding is byte-identical");

        assert!(LwwMap::decode_snapshot("").is_err());
        assert!(LwwMap::decode_snapshot("lww2\t1\t0\n").is_err());
        assert!(LwwMap::decode_snapshot("lww1\tnot-a-peer\t0\n").is_err());
        assert!(LwwMap::decode_snapshot("lww1\t1\t0\nkey\t1\t1\t?\n").is_err());
        assert!(LwwMap::decode_snapshot("lww1\t1\t0\nkey\t1\t1\t=x\nkey\t2\t1\t=x\n").is_err());
        assert!(LwwMap::decode_snapshot("lww1\t1\t0\nkey\t1\t1\t=bad\\escape\n").is_err());
    }

    #[test]
    fn chaos_kills_delays_and_corrupt_frames_converge_without_panics() {
        let rounds = std::env::var("CHAOS_ITERATIONS")
            .ok()
            .and_then(|value| value.parse::<usize>().ok())
            .unwrap_or(48)
            .clamp(8, 10_000);
        let keys = ["U1.x", "U2.value", "W1.points"];

        for seed in 1..=16u32 {
            let mut rng = XorShift32::new(seed);
            let peers = 3usize;
            let mut replicas: Vec<LwwMap> =
                (0..peers).map(|p| LwwMap::new(p as u32 + 1)).collect();
            let mut pending: Vec<(usize, String, LwwEntry, usize)> = Vec::new();
            let crashed_peer = rng.below(peers);
            let crash_at = rounds / 2;
            let revive_at = crash_at + (rounds / 4).max(1);
            let mut delayed = 0usize;
            let mut queued_for_crash = 0usize;
            let mut corrupt_frames = 0usize;

            for tick in 0..rounds {
                let crashed = if tick >= crash_at && tick < revive_at {
                    Some(crashed_peer)
                } else {
                    None
                };
                let from = (0..peers).find(|peer| Some(*peer) != crashed).unwrap_or(0);
                let key = keys[rng.below(keys.len())].to_string();
                let (key, entry) = if rng.below(5) == 0 {
                    replicas[from].delete(key)
                } else {
                    let value = format!("v{}", rng.next() % 1000);
                    replicas[from].set(key, value)
                };
                for to in 0..peers {
                    if to == from {
                        continue;
                    }
                    // Immediate delivery to the crashed peer and a guaranteed delay
                    // for another peer keep both network-chaos paths exercised.
                    let delay = if Some(to) == crashed {
                        0
                    } else if to == (from + 1) % peers {
                        2
                    } else {
                        rng.below(5)
                    };
                    if delay > 0 {
                        delayed += 1;
                    }
                    pending.push((to, key.clone(), entry.clone(), tick + delay));
                }

                // Corrupt frames: flipped LZ4/snapshot bytes must be rejected or
                // decoded safely, never panic.
                if tick % 7 == 0 || rng.below(4) == 0 {
                    let mut frame = replicas[from].encode_snapshot().into_bytes();
                    if !frame.is_empty() {
                        let index = rng.below(frame.len());
                        frame[index] ^= 0xff;
                    }
                    let mut compressed = compress_block(&frame);
                    if !compressed.is_empty() {
                        let index = rng.below(compressed.len());
                        compressed[index] ^= 0x5a;
                    }
                    if let Ok(unpacked) = decompress_block(&compressed, 1 << 20) {
                        if let Ok(text) = std::str::from_utf8(&unpacked) {
                            let _ = LwwMap::decode_snapshot(text);
                        }
                    }
                    corrupt_frames += 1;
                }

                // Adversarial delivery order (Fisher-Yates), honouring delays.
                for i in (1..pending.len()).rev() {
                    let j = rng.below(i + 1);
                    pending.swap(i, j);
                }
                let mut index = 0;
                while index < pending.len() {
                    if pending[index].3 > tick {
                        index += 1;
                        continue;
                    }
                    let (to, key, entry, _) = pending.swap_remove(index);
                    if Some(to) == crashed {
                        queued_for_crash += 1;
                        pending.push((to, key, entry, tick + 1));
                    } else {
                        replicas[to].apply(key, entry);
                    }
                }
            }

            // Heal: flush every queued packet, then run anti-entropy.
            while let Some((to, key, entry, _)) = pending.pop() {
                replicas[to].apply(key, entry);
            }
            for _ in 0..2 {
                let states = replicas.clone();
                for (index, replica) in replicas.iter_mut().enumerate() {
                    for (other, state) in states.iter().enumerate() {
                        if index != other {
                            replica.merge(state);
                        }
                    }
                }
            }
            for i in 0..peers {
                for j in 0..peers {
                    assert!(
                        same_state(&replicas[i], &replicas[j]),
                        "seed {seed}: replicas {i}/{j} diverged after healing"
                    );
                }
            }

            // Known-garbage frames are rejected, never accepted.
            assert!(decompress_block(&[0xff, 0xff, 0xff], 64).is_err());
            assert!(LwwMap::decode_snapshot("lww1\t1\t0\nbroken\tnot-a-clock\t1\t=x\n").is_err());
            assert!(delayed > 0, "seed {seed}: no delayed packets exercised");
            assert!(corrupt_frames > 0, "seed {seed}: no corrupt frames exercised");
            assert!(queued_for_crash > 0, "seed {seed}: no packets held for the crashed peer");
        }
    }
}
