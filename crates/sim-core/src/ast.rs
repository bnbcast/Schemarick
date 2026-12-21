//! Zero-dependency recursive-descent Arduino/C++ AST & parser built on `crate::tokenizer`.

use crate::tokenizer::{tokenize, Token, TokenKind};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Expr {
    Ident(String),
    Number(String),
    Str(String),
    Call { callee: String, args: Vec<Expr> },
    Binary { op: String, left: Box<Expr>, right: Box<Expr> },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Stmt {
    Expr(Expr),
    VarDecl { ty: String, name: String, init: Option<Expr> },
    Return(Option<Expr>),
    Block(Vec<Stmt>),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FunctionDef {
    pub ret_ty: String,
    pub name: String,
    pub params: Vec<(String, String)>,
    pub body: Vec<Stmt>,
}

struct Parser<'a> {
    toks: Vec<Token<'a>>,
    pos: usize,
    depth: usize,
}

/// Maximum recursive descent depth (nested blocks/call expressions).
const MAX_PARSE_DEPTH: usize = 128;

impl<'a> Parser<'a> {
    fn enter(&mut self) -> bool {
        if self.depth >= MAX_PARSE_DEPTH {
            false
        } else {
            self.depth += 1;
            true
        }
    }

    fn leave(&mut self) {
        self.depth = self.depth.saturating_sub(1);
    }

    fn peek(&self) -> Option<Token<'a>> {
        self.toks.get(self.pos).copied()
    }

    fn next(&mut self) -> Option<Token<'a>> {
        let t = self.peek()?;
        self.pos += 1;
        Some(t)
    }

    fn eat_punct(&mut self, p: &str) -> bool {
        if let Some(t) = self.peek() {
            if t.kind == TokenKind::Punct && t.lexeme == p {
                self.pos += 1;
                return true;
            }
        }
        false
    }

    fn parse_program(&mut self) -> Vec<FunctionDef> {
        let mut funcs = Vec::new();
        while let Some(t) = self.peek() {
            if t.kind == TokenKind::Preproc {
                self.pos += 1;
                continue;
            }
            if t.kind == TokenKind::Ident {
                if let Some(f) = self.try_parse_func() {
                    funcs.push(f);
                    continue;
                }
            }
            self.pos += 1;
        }
        funcs
    }

    fn try_parse_func(&mut self) -> Option<FunctionDef> {
        let save = self.pos;
        let ret_ty = self.next()?.lexeme.to_string();
        let name_tok = self.next()?;
        if name_tok.kind != TokenKind::Ident || !self.eat_punct("(") {
            self.pos = save;
            return None;
        }
        let mut params = Vec::new();
        while let Some(t) = self.peek() {
            if t.kind == TokenKind::Punct && t.lexeme == ")" {
                break;
            }
            let p_ty = self.next()?.lexeme.to_string();
            let p_name = self.next()?.lexeme.to_string();
            params.push((p_ty, p_name));
            if !self.eat_punct(",") {
                break;
            }
        }
        if !self.eat_punct(")") || !self.eat_punct("{") {
            self.pos = save;
            return None;
        }
        let body = self.parse_block_inner();
        Some(FunctionDef {
            ret_ty,
            name: name_tok.lexeme.to_string(),
            params,
            body,
        })
    }

    fn parse_block_inner(&mut self) -> Vec<Stmt> {
        if !self.enter() {
            return Vec::new();
        }
        let mut stmts = Vec::new();
        while let Some(t) = self.peek() {
            if t.kind == TokenKind::Punct && t.lexeme == "}" {
                self.pos += 1;
                break;
            }
            if let Some(st) = self.parse_stmt() {
                stmts.push(st);
            } else {
                self.pos += 1;
            }
        }
        self.leave();
        stmts
    }

    fn parse_stmt(&mut self) -> Option<Stmt> {
        let t = self.peek()?;
        if t.kind == TokenKind::Punct && t.lexeme == "{" {
            self.pos += 1;
            return Some(Stmt::Block(self.parse_block_inner()));
        }
        if t.kind == TokenKind::Ident && t.lexeme == "return" {
            self.pos += 1;
            let expr = if self.eat_punct(";") {
                None
            } else {
                let e = self.parse_expr();
                self.eat_punct(";");
                e
            };
            return Some(Stmt::Return(expr));
        }
        if t.kind == TokenKind::Ident && matches!(t.lexeme, "int" | "float" | "double" | "bool" | "char" | "long" | "const") {
            let mut ty = self.next()?.lexeme.to_string();
            if ty == "const" {
                if let Some(nt) = self.next() {
                    ty.push(' ');
                    ty.push_str(nt.lexeme);
                }
            }
            let name = self.next()?.lexeme.to_string();
            let init = if self.eat_punct("=") { self.parse_expr() } else { None };
            self.eat_punct(";");
            return Some(Stmt::VarDecl { ty, name, init });
        }
        let expr = self.parse_expr()?;
        self.eat_punct(";");
        Some(Stmt::Expr(expr))
    }

    fn parse_expr(&mut self) -> Option<Expr> {
        if !self.enter() {
            return None;
        }
        let result = self.parse_expr_inner();
        self.leave();
        result
    }

    fn parse_expr_inner(&mut self) -> Option<Expr> {
        let mut left = self.parse_primary()?;
        while let Some(t) = self.peek() {
            if t.kind == TokenKind::Punct && matches!(t.lexeme, "+" | "-" | "*" | "/" | "==" | "!=" | "<" | ">" | "<=" | ">=") {
                let op = self.next()?.lexeme.to_string();
                let right = self.parse_primary()?;
                left = Expr::Binary {
                    op,
                    left: Box::new(left),
                    right: Box::new(right),
                };
            } else {
                break;
            }
        }
        Some(left)
    }

    fn parse_primary(&mut self) -> Option<Expr> {
        let t = self.next()?;
        match t.kind {
            TokenKind::Number => Some(Expr::Number(t.lexeme.to_string())),
            TokenKind::StringLit | TokenKind::CharLit => Some(Expr::Str(t.lexeme.to_string())),
            TokenKind::Ident => {
                if self.eat_punct("(") {
                    let mut args = Vec::new();
                    while let Some(nt) = self.peek() {
                        if nt.kind == TokenKind::Punct && nt.lexeme == ")" {
                            break;
                        }
                        if let Some(a) = self.parse_expr() {
                            args.push(a);
                        } else {
                            break;
                        }
                        if !self.eat_punct(",") {
                            break;
                        }
                    }
                    self.eat_punct(")");
                    Some(Expr::Call { callee: t.lexeme.to_string(), args })
                } else {
                    Some(Expr::Ident(t.lexeme.to_string()))
                }
            }
            _ => None,
        }
    }
}

/// Parse top-level Arduino/C++ function definitions from source code.
pub fn parse_sketch_functions(src: &str) -> Vec<FunctionDef> {
    let mut p = Parser {
        toks: tokenize(src),
        pos: 0,
        depth: 0,
    };
    p.parse_program()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_setup_and_var_decl() {
        let funcs = parse_sketch_functions(
            "void setup() { int pin = 13; pinMode(pin, OUTPUT); }",
        );
        assert_eq!(funcs.len(), 1);
        assert_eq!(funcs[0].name, "setup");
        assert_eq!(funcs[0].body.len(), 2);
    }

    #[test]
    fn deeply_nested_blocks_are_capped_without_stack_overflow() {
        let src = format!("void f() {{ {} }}", "{".repeat(10_000));
        let funcs = parse_sketch_functions(&src);
        assert_eq!(funcs.len(), 1, "the outer function must still parse");
    }

    #[test]
    fn deeply_nested_calls_are_capped_without_stack_overflow() {
        let mut src = String::from("int main() { return ");
        src.push_str(&"f(".repeat(10_000));
        src.push('1');
        src.push_str(&")".repeat(10_000));
        src.push_str("; }");
        let funcs = parse_sketch_functions(&src);
        assert_eq!(funcs.len(), 1);
    }
}
