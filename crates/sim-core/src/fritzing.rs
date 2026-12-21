//! Zero-dependency lightweight Fritzing `.fzp` XML metadata & connector parser.

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FzpConnector {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FzpModule {
    pub module_id: String,
    pub title: String,
    pub connectors: Vec<FzpConnector>,
}

fn extract_attr(tag: &str, attr: &str) -> Option<String> {
    let key = format!("{attr}=\"");
    let start = tag.find(&key)? + key.len();
    let rest = &tag[start..];
    let end = rest.find('"')?;
    Some(rest[..end].to_string())
}

fn extract_text(xml: &str, tag: &str) -> Option<String> {
    let open = format!("<{tag}>");
    let close = format!("</{tag}>");
    let start = xml.find(&open)? + open.len();
    let end = xml[start..].find(&close)?;
    Some(xml[start..start + end].trim().to_string())
}

/// Parse core module identity, title, and connector list from a Fritzing `.fzp` XML document.
pub fn parse_fzp(xml: &str) -> FzpModule {
    let module_id = xml
        .find("<module")
        .and_then(|s| xml[s..].find('>').map(|e| &xml[s..s + e]))
        .and_then(|tag| extract_attr(tag, "moduleId"))
        .unwrap_or_default();

    let title = extract_text(xml, "title").unwrap_or_default();

    let mut connectors = Vec::new();
    let mut cursor = 0usize;
    while let Some(rel) = xml[cursor..].find("<connector") {
        let start = cursor + rel;
        let Some(end_rel) = xml[start..].find('>') else { break };
        let tag = &xml[start..start + end_rel + 1];
        if let Some(id) = extract_attr(tag, "id") {
            let name = extract_attr(tag, "name").unwrap_or_else(|| id.clone());
            connectors.push(FzpConnector { id, name });
        }
        cursor = start + end_rel + 1;
    }

    FzpModule {
        module_id,
        title,
        connectors,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_fzp_module_and_connectors() {
        let xml = r#"<module moduleId="led_red_5mm"><title>Red LED</title><connectors><connector id="connector0" name="cathode"/><connector id="connector1" name="anode"/></connectors></module>"#;
        let m = parse_fzp(xml);
        assert_eq!(m.module_id, "led_red_5mm");
        assert_eq!(m.title, "Red LED");
        assert_eq!(m.connectors.len(), 2);
        assert_eq!(m.connectors[1].name, "anode");
    }

    #[test]
    fn fzp_parser_survives_adversarial_input() {
        // Deterministic xorshift corpus of tag soup: unterminated tags, stray
        // quotes, multibyte text. Must never panic and never exceed the input.
        let fragments = [
            "<module", ">", "moduleId=\"", "\"", "<title>", "</title>", "<connector", "id=\"", "name=\"",
            "é", "😀", "\0", "</connector>",
        ];
        let mut state = 0x9e37_79b9u32;
        for _ in 0..500 {
            state ^= state << 13;
            state ^= state >> 17;
            state ^= state << 5;
            let len = (state % 60) as usize;
            let mut xml = String::new();
            for _ in 0..len {
                state ^= state << 13;
                state ^= state >> 17;
                state ^= state << 5;
                xml.push_str(fragments[(state as usize) % fragments.len()]);
            }
            let m = parse_fzp(&xml);
            assert!(m.module_id.len() <= xml.len());
            assert!(m.title.len() <= xml.len());
            assert!(m.connectors.len() <= xml.len());
            assert!(m.connectors.iter().all(|c| c.id.len() <= xml.len()));
        }
    }
}
