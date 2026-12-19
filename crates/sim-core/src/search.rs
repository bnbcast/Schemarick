//! Fast ASCII fuzzy/token search over catalog part names for Schemarick.
//! Designed for zero-dependency WASM builds with predictable O(N) scan and top-K ranking.

/// Rank candidate part names against a whitespace-tokenized query.
/// Returns indices sorted by descending match score (prefix > all-tokens > substring).
pub fn search_indices(query: &str, names: &[&str], limit: usize) -> Vec<u32> {
    let q = query.trim().to_ascii_lowercase();
    if q.is_empty() || limit == 0 {
        return Vec::new();
    }
    let toks: Vec<&str> = q.split_ascii_whitespace().collect();
    let mut scored: Vec<(i32, u32)> = Vec::new();

    for (idx, raw) in names.iter().enumerate() {
        let hay = raw.to_ascii_lowercase();
        let mut all_match = true;
        let mut score = 0i32;

        if hay == q {
            score = 1000;
        } else if hay.starts_with(&q) {
            score = 500;
        } else if hay.contains(&q) {
            score = 250;
        }

        for tok in &toks {
            if let Some(pos) = hay.find(tok) {
                score += 40;
                if pos == 0 {
                    score += 20;
                }
            } else {
                all_match = false;
                break;
            }
        }

        if all_match {
            // Favor shorter, more specific names on tie.
            let len_penalty = (hay.len() as i32).min(80) / 8;
            scored.push((score - len_penalty, idx as u32));
        }
    }

    scored.sort_unstable_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
    scored.truncate(limit);
    scored.into_iter().map(|(_, i)| i).collect()
}

/// Extract deduplicated ASCII trigrams (`[u8; 3]`) from a lowercased string.
fn extract_trigrams(s: &str) -> Vec<[u8; 3]> {
    let b = s.as_bytes();
    if b.len() < 3 {
        return Vec::new();
    }
    let mut out: Vec<[u8; 3]> = b.windows(3).map(|w| [w[0], w[1], w[2]]).collect();
    out.sort_unstable();
    out.dedup();
    out
}

/// Fuzzy trigram search over part names (typo-tolerant overlap score, top-K indices).
pub fn trigram_search(query: &str, names: &[&str], limit: usize) -> Vec<u32> {
    let q = query.trim().to_ascii_lowercase();
    if q.len() < 3 || limit == 0 {
        return search_indices(query, names, limit);
    }
    let qt = extract_trigrams(&q);
    let mut scored: Vec<(usize, u32)> = Vec::new();
    for (idx, raw) in names.iter().enumerate() {
        let hay = raw.to_ascii_lowercase();
        let ht = extract_trigrams(&hay);
        let mut hits = 0usize;
        for g in &qt {
            if ht.binary_search(g).is_ok() {
                hits += 1;
            }
        }
        if hits > 0 {
            scored.push((hits, idx as u32));
        }
    }
    scored.sort_unstable_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
    scored.truncate(limit);
    scored.into_iter().map(|(_, i)| i).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ranks_exact_then_prefix_then_token_match() {
        let names = [
            "Arduino Mega 2560",
            "Arduino Uno R3",
            "Resistor 1k",
            "ESP32 DevKit",
            "Arduino Uno",
        ];
        let hits = search_indices("arduino uno", &names, 3);
        assert_eq!(hits[0], 4);
        assert_eq!(hits[1], 1);
        assert_eq!(hits.len(), 2);
    }

    #[test]
    fn empty_query_returns_empty() {
        assert!(search_indices("   ", &["LED"], 10).is_empty());
    }

    #[test]
    fn trigram_matches_with_typo() {
        let names = ["ATmega328P", "ESP32-WROOM", "NE555 Timer"];
        let hits = trigram_search("atmga328", &names, 2);
        assert_eq!(hits[0], 0);
    }
}
