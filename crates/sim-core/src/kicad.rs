//! Zero-dependency KiCad S-expression netlist exporter & lightweight parser.

/// Escape a string for inclusion inside a KiCad S-expression quoted value.
fn sexp_escape(s: &str) -> String {
    s.replace('\\', "\\\\").replace('"', "\\\"")
}

/// Format a KiCad `.net` S-expression netlist from `(refdes, value, footprint)` parts and `(net_name, nodes)` nets.
pub fn format_kicad_netlist(
    parts: &[(&str, &str, &str)],
    nets: &[(&str, &[(&str, &str)])],
) -> String {
    let mut out = String::from("(export (version D)\n  (components\n");
    for &(r, val, fp) in parts {
        out.push_str(&format!(
            "    (comp (ref \"{}\") (value \"{}\") (footprint \"{}\"))\n",
            sexp_escape(r),
            sexp_escape(val),
            sexp_escape(fp)
        ));
    }
    out.push_str("  )\n  (nets\n");
    for (idx, &(name, nodes)) in nets.iter().enumerate() {
        out.push_str(&format!("    (net (code {}) (name \"{}\")", idx + 1, sexp_escape(name)));
        for &(r, pin) in nodes {
            out.push_str(&format!(
                " (node (ref \"{}\") (pin \"{}\"))",
                sexp_escape(r),
                sexp_escape(pin)
            ));
        }
        out.push_str(")\n");
    }
    out.push_str("  )\n)\n");
    out
}

/// Lightweight S-expression tokenizer returning atom strings (unquoted) and `(` / `)`.
pub fn parse_sexp_tokens(src: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut chars = src.chars().peekable();
    while let Some(c) = chars.next() {
        if c.is_ascii_whitespace() {
            continue;
        }
        if c == '(' || c == ')' {
            out.push(c.to_string());
        } else if c == '"' {
            let mut s = String::new();
            while let Some(ch) = chars.next() {
                if ch == '\\' {
                    if let Some(esc) = chars.next() {
                        s.push(esc);
                    }
                } else if ch == '"' {
                    break;
                } else {
                    s.push(ch);
                }
            }
            out.push(s);
        } else {
            let mut s = String::from(c);
            while let Some(&nc) = chars.peek() {
                if nc.is_ascii_whitespace() || nc == '(' || nc == ')' {
                    break;
                }
                s.push(nc);
                chars.next();
            }
            out.push(s);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_minimal_kicad_netlist() {
        let net = format_kicad_netlist(
            &[("R1", "220", "AXIAL-0.3")],
            &[("N1", &[("R1", "1")])],
        );
        assert!(net.starts_with("(export (version D)"));
        let toks = parse_sexp_tokens(&net);
        assert!(toks.iter().any(|t| t == "R1"));
        assert!(toks.iter().any(|t| t == "AXIAL-0.3"));
    }
}
