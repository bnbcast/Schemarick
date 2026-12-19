//! Zero-dependency Arduino sketch lexer and static linter for Schemarick.
//!
//! Covers the core diagnostics from `src/sketch.js:lint` with typed enums,
//! line/column tracking, and machine-applicable fix descriptors.

use std::collections::HashSet;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Severity {
    Error,
    Warn,
}

impl Severity {
    pub fn as_str(self) -> &'static str {
        match self {
            Severity::Error => "error",
            Severity::Warn => "warn",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LintFix {
    PinMode { pin: String },
    SerialBegin,
    AddDelay { line: usize },
    RemoveLines { start_line: usize, end_line: usize },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LintIssue {
    pub line: usize,
    pub col: usize,
    pub kind: Severity,
    pub message: String,
    pub fix: Option<LintFix>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum TokKind {
    Ident(String),
    Number(String),
    Str,
    Char,
    Punct(char),
}

#[derive(Debug, Clone)]
struct Tok {
    kind: TokKind,
    line: usize,
    col: usize,
}

fn is_ident_start(b: u8) -> bool {
    b.is_ascii_alphabetic() || b == b'_'
}

fn is_ident_cont(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_'
}

fn tokenize(source: &str) -> Result<Vec<Tok>, LintIssue> {
    let bytes = source.as_bytes();
    let mut i = 0usize;
    let mut line = 1usize;
    let mut col = 1usize;
    let mut out = Vec::new();

    while i < bytes.len() {
        let b = bytes[i];
        if b == b'\n' {
            i += 1;
            line += 1;
            col = 1;
            continue;
        }
        if b.is_ascii_whitespace() {
            i += 1;
            col += 1;
            continue;
        }
        // Line comment
        if b == b'/' && i + 1 < bytes.len() && bytes[i + 1] == b'/' {
            while i < bytes.len() && bytes[i] != b'\n' {
                i += 1;
                col += 1;
            }
            continue;
        }
        // Block comment
        if b == b'/' && i + 1 < bytes.len() && bytes[i + 1] == b'*' {
            let sl = line;
            let sc = col;
            i += 2;
            col += 2;
            let mut closed = false;
            while i + 1 < bytes.len() {
                if bytes[i] == b'\n' {
                    line += 1;
                    col = 1;
                    i += 1;
                } else if bytes[i] == b'*' && bytes[i + 1] == b'/' {
                    i += 2;
                    col += 2;
                    closed = true;
                    break;
                } else {
                    i += 1;
                    col += 1;
                }
            }
            if !closed {
                return Err(LintIssue {
                    line: sl,
                    col: sc,
                    kind: Severity::Error,
                    message: "Unterminated block comment.".to_string(),
                    fix: None,
                });
            }
            continue;
        }
        // Preprocessor line
        if b == b'#' {
            while i < bytes.len() && bytes[i] != b'\n' {
                i += 1;
                col += 1;
            }
            continue;
        }
        // String or char literal
        if b == b'"' || b == b'\'' {
            let quote = b;
            let sl = line;
            let sc = col;
            i += 1;
            col += 1;
            let mut closed = false;
            while i < bytes.len() {
                let c = bytes[i];
                if c == b'\\' && i + 1 < bytes.len() {
                    if bytes[i + 1] == b'\n' {
                        line += 1;
                        col = 1;
                    } else {
                        col += 2;
                    }
                    i += 2;
                    continue;
                }
                if c == b'\n' {
                    break;
                }
                i += 1;
                col += 1;
                if c == quote {
                    closed = true;
                    break;
                }
            }
            if !closed {
                return Err(LintIssue {
                    line: sl,
                    col: sc,
                    kind: Severity::Error,
                    message: "Unterminated string or character literal.".to_string(),
                    fix: None,
                });
            }
            out.push(Tok {
                kind: if quote == b'"' { TokKind::Str } else { TokKind::Char },
                line: sl,
                col: sc,
            });
            continue;
        }
        // Identifier
        if is_ident_start(b) {
            let start = i;
            let sc = col;
            while i < bytes.len() && is_ident_cont(bytes[i]) {
                i += 1;
                col += 1;
            }
            let s = source[start..i].to_string();
            out.push(Tok { kind: TokKind::Ident(s), line, col: sc });
            continue;
        }
        // Number
        if b.is_ascii_digit() {
            let start = i;
            let sc = col;
            while i < bytes.len() && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'.') {
                i += 1;
                col += 1;
            }
            let s = source[start..i].to_string();
            out.push(Tok { kind: TokKind::Number(s), line, col: sc });
            continue;
        }
        out.push(Tok { kind: TokKind::Punct(b as char), line, col });
        i += 1;
        col += 1;
    }

    Ok(out)
}

fn is_type_word(s: &str) -> bool {
    matches!(
        s,
        "void" | "bool" | "boolean" | "char" | "byte" | "short" | "int" | "long" | "float"
            | "double" | "unsigned" | "signed" | "const" | "static" | "volatile" | "String"
            | "uint8_t" | "uint16_t" | "uint32_t" | "int8_t" | "int16_t" | "int32_t" | "size_t"
    )
}

fn find_matching(toks: &[Tok], open_idx: usize, open: char, close: char) -> Option<usize> {
    let mut depth = 0usize;
    for (idx, t) in toks.iter().enumerate().skip(open_idx) {
        if t.kind == TokKind::Punct(open) {
            depth += 1;
        } else if t.kind == TokKind::Punct(close) {
            depth = depth.saturating_sub(1);
            if depth == 0 {
                return Some(idx);
            }
        }
    }
    None
}

fn is_punct(tok: Option<&Tok>, ch: char) -> bool {
    matches!(tok.map(|t| &t.kind), Some(TokKind::Punct(c)) if *c == ch)
}

fn json_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c => out.push(c),
        }
    }
    out
}

/// Serialize `LintIssue` slices to JSON without pulling in `serde`.
pub fn issues_to_json(issues: &[LintIssue]) -> String {
    let mut out = String::from("[");
    for (i, iss) in issues.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!(
            "{{\"line\":{},\"col\":{},\"kind\":\"{}\",\"message\":\"{}\"",
            iss.line,
            iss.col,
            iss.kind.as_str(),
            json_escape(&iss.message)
        ));
        if let Some(fix) = &iss.fix {
            out.push_str(",\"fix\":");
            match fix {
                LintFix::PinMode { pin } => {
                    out.push_str(&format!("{{\"type\":\"pinMode\",\"pin\":\"{}\"}}", json_escape(pin)));
                }
                LintFix::SerialBegin => {
                    out.push_str("{\"type\":\"serialBegin\"}");
                }
                LintFix::AddDelay { line } => {
                    out.push_str(&format!("{{\"type\":\"addDelay\",\"line\":{line}}}"));
                }
                LintFix::RemoveLines { start_line, end_line } => {
                    out.push_str(&format!(
                        "{{\"type\":\"removeLines\",\"startLine\":{start_line},\"endLine\":{end_line}}}"
                    ));
                }
            }
        }
        out.push('}');
    }
    out.push(']');
    out
}

/// Run static lint diagnostics on Arduino/C++ sketch source.
pub fn lint_sketch(source: &str) -> Vec<LintIssue> {
    let toks = match tokenize(source) {
        Ok(t) => t,
        Err(e) => return vec![e],
    };

    // Quick delimiter balance & dangling assignment check.
    let mut brace_stack: Vec<&Tok> = Vec::new();
    let mut paren_stack: Vec<&Tok> = Vec::new();
    for i in 0..toks.len() {
        match toks[i].kind {
            TokKind::Punct('{') => brace_stack.push(&toks[i]),
            TokKind::Punct('}') => {
                if brace_stack.pop().is_none() {
                    return vec![LintIssue {
                        line: toks[i].line,
                        col: toks[i].col,
                        kind: Severity::Error,
                        message: "Unexpected '}'.".to_string(),
                        fix: None,
                    }];
                }
            }
            TokKind::Punct('(') => paren_stack.push(&toks[i]),
            TokKind::Punct(')') => {
                if paren_stack.pop().is_none() {
                    return vec![LintIssue {
                        line: toks[i].line,
                        col: toks[i].col,
                        kind: Severity::Error,
                        message: "Unexpected ')'.".to_string(),
                        fix: None,
                    }];
                }
            }
            TokKind::Punct('=') if is_punct(toks.get(i + 1), ';') => {
                return vec![LintIssue {
                    line: toks[i].line,
                    col: toks[i].col,
                    kind: Severity::Error,
                    message: "Expected expression after '='.".to_string(),
                    fix: None,
                }];
            }
            _ => {}
        }
    }
    if let Some(unclosed) = brace_stack.last() {
        return vec![LintIssue {
            line: unclosed.line,
            col: unclosed.col,
            kind: Severity::Error,
            message: "Unclosed '{'.".to_string(),
            fix: None,
        }];
    }
    if let Some(unclosed) = paren_stack.last() {
        return vec![LintIssue {
            line: unclosed.line,
            col: unclosed.col,
            kind: Severity::Error,
            message: "Unclosed '('.".to_string(),
            fix: None,
        }];
    }

    let mut issues = Vec::new();
    let mut seen_funcs: HashSet<String> = HashSet::new();
    let mut seen_globals: HashSet<String> = HashSet::new();
    let mut global_lines: Vec<(String, usize)> = Vec::new();
    let mut used_idents: HashSet<String> = HashSet::new();

    let mut pin_mode_setup: HashSet<String> = HashSet::new();
    let mut written_pins: Vec<(String, usize)> = Vec::new();
    let mut serial_begin = false;
    let mut serial_use_lines: Vec<usize> = Vec::new();
    let mut loop_has_delay = false;
    let mut loop_end_line = 0usize;

    let mut i = 0usize;
    let mut depth = 0usize;
    let mut in_setup = false;
    let mut in_loop = false;

    while i < toks.len() {
        match &toks[i].kind {
            TokKind::Punct('{') => {
                depth += 1;
                i += 1;
                continue;
            }
            TokKind::Punct('}') => {
                depth = depth.saturating_sub(1);
                if depth == 0 {
                    in_setup = false;
                    in_loop = false;
                }
                i += 1;
                continue;
            }
            _ => {}
        }

        // Top-level declarations and function definitions.
        if depth == 0 {
            if let TokKind::Ident(w) = &toks[i].kind {
                if is_type_word(w) {
                    let start_line = toks[i].line;
                    let mut j = i;
                    while j < toks.len() {
                        match &toks[j].kind {
                            TokKind::Ident(tw) if is_type_word(tw) => j += 1,
                            TokKind::Punct('*') => j += 1,
                            _ => break,
                        }
                    }
                    if let Some(Tok { kind: TokKind::Ident(name), line: nline, .. }) = toks.get(j) {
                        if is_punct(toks.get(j + 1), '(') {
                            // Function definition/prototype
                            if let Some(close_paren) = find_matching(&toks, j + 1, '(', ')') {
                                if is_punct(toks.get(close_paren + 1), '{') {
                                    let close_brace = find_matching(&toks, close_paren + 1, '{', '}')
                                        .unwrap_or(toks.len().saturating_sub(1));
                                    let end_line = toks[close_brace].line;
                                    if seen_funcs.contains(name) {
                                        issues.push(LintIssue {
                                            line: start_line,
                                            col: 0,
                                            kind: Severity::Warn,
                                            message: format!(
                                                "Duplicate function \"{name}\" — the later definition replaces the earlier one."
                                            ),
                                            fix: Some(LintFix::RemoveLines { start_line, end_line }),
                                        });
                                    }
                                    seen_funcs.insert(name.clone());
                                    if name == "setup" {
                                        in_setup = true;
                                    } else if name == "loop" {
                                        in_loop = true;
                                        loop_end_line = end_line;
                                    }
                                    i = close_paren + 1;
                                    continue;
                                }
                            }
                        } else {
                            // Global variable declaration
                            let mut k = j + 1;
                            while k < toks.len() && !is_punct(Some(&toks[k]), ';') {
                                if let TokKind::Ident(id) = &toks[k].kind {
                                    used_idents.insert(id.clone());
                                }
                                k += 1;
                            }
                            let end_line = toks.get(k).map(|t| t.line).unwrap_or(*nline);
                            if seen_globals.contains(name) {
                                issues.push(LintIssue {
                                    line: *nline,
                                    col: 0,
                                    kind: Severity::Warn,
                                    message: format!(
                                        "Duplicate declaration of \"{name}\" — the later value replaces the earlier one."
                                    ),
                                    fix: Some(LintFix::RemoveLines { start_line, end_line }),
                                });
                            } else {
                                seen_globals.insert(name.clone());
                                global_lines.push((name.clone(), *nline));
                            }
                            i = (k + 1).min(toks.len());
                            continue;
                        }
                    }
                }
            }
        }

        // Inside function bodies: track calls, Serial, pinMode, delay, and identifier reads.
        if depth > 0 {
            if let TokKind::Ident(name) = &toks[i].kind {
                // Serial.begin / Serial.print*
                if name == "Serial" && is_punct(toks.get(i + 1), '.') {
                    if let Some(Tok { kind: TokKind::Ident(method), line: mline, .. }) = toks.get(i + 2) {
                        if method == "begin" {
                            serial_begin = true;
                        } else {
                            serial_use_lines.push(*mline);
                        }
                    }
                } else if is_punct(toks.get(i + 1), '(') {
                    if name == "delay" || name == "delayMicroseconds" {
                        if in_loop {
                            loop_has_delay = true;
                        }
                    } else if name == "pinMode" && in_setup {
                        if let Some(arg0) = toks.get(i + 2) {
                            match &arg0.kind {
                                TokKind::Ident(s) | TokKind::Number(s) => {
                                    pin_mode_setup.insert(s.clone());
                                }
                                _ => {}
                            }
                        }
                    } else if matches!(name.as_str(), "digitalWrite" | "analogWrite" | "tone") {
                        if let Some(arg0) = toks.get(i + 2) {
                            match &arg0.kind {
                                TokKind::Ident(s) | TokKind::Number(s) => {
                                    written_pins.push((s.clone(), toks[i].line));
                                }
                                _ => {}
                            }
                        }
                    }
                } else {
                    used_idents.insert(name.clone());
                }
            }
        }

        i += 1;
    }

    if !seen_funcs.contains("loop") {
        issues.push(LintIssue {
            line: 0,
            col: 0,
            kind: Severity::Warn,
            message: "Sketch has no loop() function — nothing will run repeatedly.".to_string(),
            fix: None,
        });
    } else if !loop_has_delay {
        issues.push(LintIssue {
            line: loop_end_line,
            col: 0,
            kind: Severity::Warn,
            message: "loop() never calls delay() — simulation may spin fast.".to_string(),
            fix: Some(LintFix::AddDelay { line: loop_end_line }),
        });
    }

    let mut warned_pins: HashSet<String> = HashSet::new();
    for (pin, pline) in written_pins {
        if !pin_mode_setup.contains(&pin) && warned_pins.insert(pin.clone()) {
            issues.push(LintIssue {
                line: pline,
                col: 0,
                kind: Severity::Warn,
                message: format!(
                    "Pin {pin} is written but pinMode({pin}, OUTPUT) never appears in setup()."
                ),
                fix: Some(LintFix::PinMode { pin }),
            });
        }
    }

    if !serial_begin {
        if let Some(&first_line) = serial_use_lines.first() {
            issues.push(LintIssue {
                line: first_line,
                col: 0,
                kind: Severity::Warn,
                message: "Serial is used without Serial.begin() in setup().".to_string(),
                fix: Some(LintFix::SerialBegin),
            });
        }
    }

    for (gname, gline) in global_lines {
        if !used_idents.contains(&gname) {
            issues.push(LintIssue {
                line: gline,
                col: 0,
                kind: Severity::Warn,
                message: format!("Global \"{gname}\" is never used."),
                fix: Some(LintFix::RemoveLines { start_line: gline, end_line: gline }),
            });
        }
    }

    issues
}

#[cfg(test)]
mod tests {
    use super::*;

    fn has(issues: &[LintIssue], needle: &str) -> bool {
        issues.iter().any(|i| i.message.contains(needle))
    }

    #[test]
    fn detects_missing_pinmode_serial_delay_and_unused() {
        let src = "const int LED = 9;\nconst int UNUSEDV = 3;\nvoid setup() { Serial.print(\"hi\"); }\nvoid loop() { digitalWrite(LED, HIGH); }\n";
        let iss = lint_sketch(src);
        assert!(has(&iss, "pinMode(LED"));
        assert!(has(&iss, "Serial.begin"));
        assert!(has(&iss, "never calls delay"));
        assert!(has(&iss, "UNUSEDV"));
        assert!(iss.iter().any(|i| matches!(i.fix, Some(LintFix::PinMode { .. }))));
        assert!(iss.iter().any(|i| matches!(i.fix, Some(LintFix::SerialBegin))));
        assert!(iss.iter().any(|i| matches!(i.fix, Some(LintFix::AddDelay { .. }))));
    }

    #[test]
    fn detects_duplicate_global_and_function() {
        let dup_g = lint_sketch("const int A = 1;\nconst int A = 2;\nvoid loop() { delay(10); }\n");
        assert!(has(&dup_g, "Duplicate declaration of \"A\""));

        let dup_f = lint_sketch(
            "void loop() {\n  digitalWrite(9, HIGH); delay(100);\n}\nvoid loop() {\n  digitalWrite(9, LOW); delay(200);\n}\n",
        );
        let found = dup_f
            .iter()
            .find(|i| i.message.contains("Duplicate function \"loop\""))
            .expect("expected duplicate loop warning");
        assert_eq!(found.fix, Some(LintFix::RemoveLines { start_line: 4, end_line: 6 }));
    }

    #[test]
    fn reports_parse_error_with_line_and_col() {
        let iss = lint_sketch("int x = ;\nvoid loop() {}\n");
        assert_eq!(iss.len(), 1);
        assert_eq!(iss[0].kind, Severity::Error);
        assert_eq!(iss[0].line, 1);
        assert!(iss[0].col > 0);
    }

    #[test]
    fn clean_sketch_has_no_errors_or_warnings() {
        let iss = lint_sketch(
            "void setup() { pinMode(9, OUTPUT); Serial.begin(9600); }\nvoid loop() { digitalWrite(9, HIGH); delay(100); }\n",
        );
        assert!(iss.is_empty(), "expected clean sketch, got {iss:?}");
    }

    #[test]
    fn json_serialization_is_valid_shape() {
        let iss = lint_sketch("int x = ;\n");
        let j = issues_to_json(&iss);
        assert!(j.starts_with('[') && j.ends_with(']'));
        assert!(j.contains("\"kind\":\"error\""));
    }
}
