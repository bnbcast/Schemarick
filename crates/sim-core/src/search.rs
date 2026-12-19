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
}
