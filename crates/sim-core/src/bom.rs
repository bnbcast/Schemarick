//! RFC 4180 BOM CSV formatter with spreadsheet formula-injection neutralization.
//! Zero external dependencies so `schemarick-sim-core` stays tiny for WASM builds.

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BomItem {
    pub qty: u32,
    pub refs: String,
    pub part: String,
    pub value: String,
    pub slug: String,
    pub footprint: String,
}

/// Escape a single CSV cell per RFC 4180 and guard leading `=`, `+`, `@`, `-`.
pub fn csv_escape(raw: &str) -> String {
    let mut s = raw.to_string();
    if let Some(first) = s.chars().next() {
        if first == '=' || first == '+' || first == '@' || first == '-' {
            s.insert(0, '\'');
        }
    }
    if s.contains(',') || s.contains('"') || s.contains('\n') || s.contains('\r') {
        let escaped = s.replace('"', "\"\"");
        format!("\"{escaped}\"")
    } else {
        s
    }
}

/// Format structured BOM items as CSV.
pub fn format_bom_csv(items: &[BomItem]) -> String {
    let mut out = String::from("Qty,Reference,Part,Value,Slug,Footprint\n");
    for item in items {
        out.push_str(&item.qty.to_string());
        out.push(',');
        out.push_str(&csv_escape(&item.refs));
        out.push(',');
        out.push_str(&csv_escape(&item.part));
        out.push(',');
        out.push_str(&csv_escape(&item.value));
        out.push(',');
        out.push_str(&csv_escape(&item.slug));
        out.push(',');
        out.push_str(&csv_escape(&item.footprint));
        out.push('\n');
    }
    out
}

/// Extract a JSON string value for `"key":"..."` inside a flat JSON object slice.
fn extract_str(obj: &str, key: &str) -> String {
    let pat = format!("\"{key}\":\"");
    let Some(start) = obj.find(&pat) else {
        return String::new();
    };
    let rest = &obj[start + pat.len()..];
    let mut out = String::new();
    let mut chars = rest.chars();
    while let Some(c) = chars.next() {
        if c == '\\' {
            if let Some(n) = chars.next() {
                match n {
                    '"' => out.push('"'),
                    '\\' => out.push('\\'),
                    'n' => out.push('\n'),
                    't' => out.push('\t'),
                    other => out.push(other),
                }
            }
        } else if c == '"' {
            break;
        } else {
            out.push(c);
        }
    }
    out
}

/// Extract a JSON string array `["A","B"]` as space-separated refs.
fn extract_refs(obj: &str) -> String {
    let pat = "\"refs\":[";
    let Some(start) = obj.find(pat) else {
        return String::new();
    };
    let rest = &obj[start + pat.len()..];
    let Some(end) = rest.find(']') else {
        return String::new();
    };
    let inner = &rest[..end];
    let mut refs = Vec::new();
    let mut cur = String::new();
    let mut in_q = false;
    for c in inner.chars() {
        if c == '"' {
            if in_q {
                if !cur.is_empty() {
                    refs.push(cur.clone());
                    cur.clear();
                }
                in_q = false;
            } else {
                in_q = true;
            }
        } else if in_q {
            cur.push(c);
        }
    }
    refs.join(" ")
}

/// Extract an unsigned integer for `"qty":N`.
fn extract_u32(obj: &str, key: &str) -> u32 {
    let pat = format!("\"{key}\":");
    let Some(start) = obj.find(&pat) else {
        return 1;
    };
    let rest = obj[start + pat.len()..].trim_start();
    let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
    digits.parse::<u32>().unwrap_or(1)
}

/// Parse the flat JSON array emitted by `src/studio/schematic.ts:buildBomRows` and format CSV.
pub fn bom_json_to_csv(json: &str) -> String {
    let mut items = Vec::new();
    let mut depth = 0i32;
    let mut obj_start = None;
    let mut in_str = false;
    let mut escape = false;
    for (idx, ch) in json.char_indices() {
        if in_str {
            if escape {
                escape = false;
            } else if ch == '\\' {
                escape = true;
            } else if ch == '"' {
                in_str = false;
            }
            continue;
        }
        match ch {
            '"' => in_str = true,
            '{' => {
                if depth == 0 {
                    obj_start = Some(idx);
                }
                depth += 1;
            }
            '}' => {
                depth -= 1;
                if depth == 0 {
                    if let Some(s) = obj_start {
                        let slice = &json[s..=idx];
                        items.push(BomItem {
                            qty: extract_u32(slice, "qty"),
                            refs: extract_refs(slice),
                            part: extract_str(slice, "part"),
                            value: extract_str(slice, "value"),
                            slug: extract_str(slice, "slug"),
                            footprint: extract_str(slice, "footprint"),
                        });
                        obj_start = None;
                    }
                }
            }
            _ => {}
        }
    }
    format_bom_csv(&items)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn escapes_commas_quotes_and_formulas() {
        assert_eq!(csv_escape("220 ohm"), "220 ohm");
        assert_eq!(csv_escape("R,1"), "\"R,1\"");
        assert_eq!(csv_escape("=SUM(A1)"), "'=SUM(A1)");
        assert_eq!(csv_escape("5\" display"), "\"5\"\" display\"");
    }

    #[test]
    fn converts_bom_json_array_to_csv() {
        let json = r#"[{"qty":2,"refs":["R1","R2"],"part":"Resistor, 1/4W","value":"220 Ω","slug":"resistor","footprint":"THT-2P"}]"#;
        let csv = bom_json_to_csv(json);
        assert!(csv.starts_with("Qty,Reference,Part,Value,Slug,Footprint\n"));
        assert!(csv.contains("2,R1 R2,\"Resistor, 1/4W\",220 Ω,resistor,THT-2P\n"));
    }
}
