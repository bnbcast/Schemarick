//! Zero-dependency SVG sanitizer for custom uploaded part artwork.

/// Strip `<script>` / `<foreignObject>` blocks and neutralize `javascript:` URIs.
pub fn sanitize_svg(input: &str) -> String {
    let mut s = input.to_string();
    for tag in &["script", "foreignobject", "iframe"] {
        loop {
            let lower = s.to_ascii_lowercase();
            let open = format!("<{tag}");
            let close = format!("</{tag}>");
            let Some(start) = lower.find(&open) else { break };
            if let Some(rel_end) = lower[start..].find(&close) {
                s.replace_range(start..start + rel_end + close.len(), "");
            } else if let Some(rel_gt) = lower[start..].find('>') {
                s.replace_range(start..start + rel_gt + 1, "");
            } else {
                s.truncate(start);
                break;
            }
        }
    }
    let lower = s.to_ascii_lowercase();
    if lower.contains("javascript:") {
        let mut out = String::with_capacity(s.len());
        let bytes = s.as_bytes();
        let lbytes = lower.as_bytes();
        let needle = b"javascript:";
        let mut i = 0;
        while i < bytes.len() {
            if i + needle.len() <= lbytes.len() && &lbytes[i..i + needle.len()] == needle {
                out.push_str("about:blank");
                i += needle.len();
            } else {
                out.push(bytes[i] as char);
                i += 1;
            }
        }
        return out;
    }
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strips_script_and_javascript_uri() {
        let dirty = r#"<svg><script>alert(1)</script><a href="javascript:x()"><circle/></a></svg>"#;
        let clean = sanitize_svg(dirty);
        assert!(!clean.to_ascii_lowercase().contains("<script"));
        assert!(!clean.to_ascii_lowercase().contains("javascript:"));
        assert!(clean.contains("<circle/>"));
    }
}
