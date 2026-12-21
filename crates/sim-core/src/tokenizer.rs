//! Zero-allocation Arduino C++ tokenizer returning borrowed slices of the source string.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TokenKind {
    Ident,
    Number,
    StringLit,
    CharLit,
    Preproc,
    Punct,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Token<'a> {
    pub kind: TokenKind,
    pub lexeme: &'a str,
    pub line: usize,
}

/// Tokenize Arduino/C++ source code without allocating strings for lexemes.
pub fn tokenize(src: &str) -> Vec<Token<'_>> {
    let bytes = src.as_bytes();
    let len = bytes.len();
    let mut i = 0;
    let mut line = 1usize;
    let mut out = Vec::new();

    while i < len {
        let b = bytes[i];
        if b == b'\n' {
            line += 1;
            i += 1;
            continue;
        }
        if b.is_ascii_whitespace() {
            i += 1;
            continue;
        }
        // Line comment
        if b == b'/' && i + 1 < len && bytes[i + 1] == b'/' {
            i += 2;
            while i < len && bytes[i] != b'\n' {
                i += 1;
            }
            continue;
        }
        // Block comment
        if b == b'/' && i + 1 < len && bytes[i + 1] == b'*' {
            i += 2;
            while i + 1 < len && !(bytes[i] == b'*' && bytes[i + 1] == b'/') {
                if bytes[i] == b'\n' {
                    line += 1;
                }
                i += 1;
            }
            i = (i + 2).min(len);
            continue;
        }
        // Preprocessor directive
        if b == b'#' {
            let start = i;
            let start_line = line;
            while i < len && bytes[i] != b'\n' {
                i += 1;
            }
            out.push(Token {
                kind: TokenKind::Preproc,
                lexeme: &src[start..i],
                line: start_line,
            });
            continue;
        }
        // String or char literal
        if b == b'"' || b == b'\'' {
            let quote = b;
            let start = i;
            let start_line = line;
            i += 1;
            while i < len {
                if bytes[i] == b'\\' && i + 1 < len {
                    i += 2;
                    continue;
                }
                if bytes[i] == b'\n' {
                    line += 1;
                }
                let ch = bytes[i];
                i += 1;
                if ch == quote {
                    break;
                }
            }
            out.push(Token {
                kind: if quote == b'"' { TokenKind::StringLit } else { TokenKind::CharLit },
                lexeme: &src[start..i],
                line: start_line,
            });
            continue;
        }
        // Number literal (int, float, hex/bin)
        if b.is_ascii_digit() {
            let start = i;
            i += 1;
            while i < len
                && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'.' || bytes[i] == b'_')
            {
                i += 1;
            }
            out.push(Token {
                kind: TokenKind::Number,
                lexeme: &src[start..i],
                line,
            });
            continue;
        }
        // Identifier / keyword
        if b.is_ascii_alphabetic() || b == b'_' {
            let start = i;
            i += 1;
            while i < len && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'_') {
                i += 1;
            }
            out.push(Token {
                kind: TokenKind::Ident,
                lexeme: &src[start..i],
                line,
            });
            continue;
        }
        // Punctuation / operator (keep common 2-char operators together).
        // Advance by whole UTF-8 characters so arbitrary input can never split
        // a multi-byte char boundary (fuzz regression, 0935).
        let start = i;
        let char_len = src[i..].chars().next().map_or(1, char::len_utf8);
        let two = if char_len == 1 && i + 1 < len && bytes[i + 1].is_ascii() {
            &src[i..i + 2]
        } else {
            ""
        };
        if matches!(two, "==" | "!=" | "<=" | ">=" | "&&" | "||" | "++" | "--" | "+=" | "-=" | "*=" | "/=" | "<<" | ">>" | "->") {
            i += 2;
        } else {
            i += char_len;
        }
        out.push(Token {
            kind: TokenKind::Punct,
            lexeme: &src[start..i],
            line,
        });
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokenizes_arduino_blink_snippet() {
        let toks = tokenize("#define LED 13\nvoid setup() { pinMode(LED, OUTPUT); // init\n}");
        assert_eq!(toks[0].kind, TokenKind::Preproc);
        assert_eq!(toks[0].lexeme, "#define LED 13");
        assert!(toks.iter().any(|t| t.kind == TokenKind::Ident && t.lexeme == "pinMode"));
        assert!(toks.iter().any(|t| t.kind == TokenKind::Punct && t.lexeme == ";"));
    }

    #[test]
    fn tokenizes_multibyte_punctuation_without_splitting_chars() {
        let toks = tokenize("int x = 1; // caf\u{e9}\ncaf\u{e9} + \u{3b1} \u{1f600} == y");
        let punct: Vec<&str> = toks
            .iter()
            .filter(|t| t.kind == TokenKind::Punct)
            .map(|t| t.lexeme)
            .collect();
        assert!(punct.contains(&"\u{3b1}"));
        assert!(punct.contains(&"\u{1f600}"));
        assert!(punct.contains(&"=="));
        assert!(toks.iter().any(|t| t.kind == TokenKind::Ident && t.lexeme == "caf"));
    }
}
