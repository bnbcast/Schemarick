//! Zero-dependency static type-checker pass over `crate::ast`.

use std::collections::BTreeMap;

use crate::ast::{Expr, FunctionDef, Stmt};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Ty {
    Void,
    Int,
    Float,
    Bool,
    Str,
    Unknown,
}

impl Ty {
    pub fn from_name(name: &str) -> Self {
        let base = name.split_ascii_whitespace().last().unwrap_or(name);
        match base {
            "void" => Self::Void,
            "int" | "long" | "short" | "byte" | "char" | "unsigned" => Self::Int,
            "float" | "double" => Self::Float,
            "bool" => Self::Bool,
            "String" => Self::Str,
            _ => Self::Unknown,
        }
    }

    pub fn is_numeric(self) -> bool {
        matches!(self, Self::Int | Self::Float)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TypeError {
    pub message: String,
}

/// Type-check a parsed function body, returning any discovered diagnostics.
pub fn check_function(func: &FunctionDef) -> Vec<TypeError> {
    let mut env: BTreeMap<String, Ty> = BTreeMap::new();
    let mut errs = Vec::new();
    let ret_ty = Ty::from_name(&func.ret_ty);

    for (ty_name, param_name) in &func.params {
        env.insert(param_name.clone(), Ty::from_name(ty_name));
    }

    for stmt in &func.body {
        check_stmt(stmt, ret_ty, &mut env, &mut errs);
    }
    errs
}

fn check_stmt(stmt: &Stmt, ret_ty: Ty, env: &mut BTreeMap<String, Ty>, errs: &mut Vec<TypeError>) {
    match stmt {
        Stmt::VarDecl { ty, name, init } => {
            let decl_ty = Ty::from_name(ty);
            if let Some(expr) = init {
                let init_ty = infer_expr(expr, env, errs);
                if decl_ty != Ty::Unknown
                    && init_ty != Ty::Unknown
                    && decl_ty != init_ty
                    && !(decl_ty == Ty::Float && init_ty == Ty::Int)
                {
                    errs.push(TypeError {
                        message: format!("Cannot assign {init_ty:?} to {decl_ty:?} variable `{name}`"),
                    });
                }
            }
            env.insert(name.clone(), decl_ty);
        }
        Stmt::Expr(e) => {
            infer_expr(e, env, errs);
        }
        Stmt::Return(Some(e)) => {
            let actual = infer_expr(e, env, errs);
            if ret_ty == Ty::Void {
                errs.push(TypeError {
                    message: "Void function cannot return a value".to_string(),
                });
            } else if ret_ty != Ty::Unknown
                && actual != Ty::Unknown
                && ret_ty != actual
                && !(ret_ty == Ty::Float && actual == Ty::Int)
            {
                errs.push(TypeError {
                    message: format!("Return type mismatch: expected {ret_ty:?}, got {actual:?}"),
                });
            }
        }
        Stmt::Return(None) => {
            if ret_ty != Ty::Void && ret_ty != Ty::Unknown {
                errs.push(TypeError {
                    message: format!("Non-void function returning {ret_ty:?} requires a value"),
                });
            }
        }
        Stmt::Block(stmts) => {
            for s in stmts {
                check_stmt(s, ret_ty, env, errs);
            }
        }
    }
}

fn infer_expr(expr: &Expr, env: &BTreeMap<String, Ty>, errs: &mut Vec<TypeError>) -> Ty {
    match expr {
        Expr::Number(n) => {
            if n.contains('.') {
                Ty::Float
            } else {
                Ty::Int
            }
        }
        Expr::Str(_) => Ty::Str,
        Expr::Ident(name) => {
            if matches!(name.as_str(), "HIGH" | "LOW" | "INPUT" | "OUTPUT" | "INPUT_PULLUP" | "LED_BUILTIN") {
                Ty::Int
            } else if matches!(name.as_str(), "true" | "false") {
                Ty::Bool
            } else if let Some(&t) = env.get(name) {
                t
            } else {
                errs.push(TypeError {
                    message: format!("Undeclared identifier `{name}`"),
                });
                Ty::Unknown
            }
        }
        Expr::Binary { op, left, right } => {
            let lt = infer_expr(left, env, errs);
            let rt = infer_expr(right, env, errs);
            if matches!(op.as_str(), "==" | "!=" | "<" | ">" | "<=" | ">=") {
                Ty::Bool
            } else if lt.is_numeric() && rt.is_numeric() {
                if lt == Ty::Float || rt == Ty::Float { Ty::Float } else { Ty::Int }
            } else {
                Ty::Unknown
            }
        }
        Expr::Call { args, .. } => {
            for a in args {
                infer_expr(a, env, errs);
            }
            Ty::Unknown
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ast::parse_sketch_functions;

    #[test]
    fn accepts_valid_and_flags_type_mismatch() {
        let ok = parse_sketch_functions("int main() { int x = 5; return x + 1; }");
        assert!(check_function(&ok[0]).is_empty());

        let bad = parse_sketch_functions("void setup() { int x = \"oops\"; return x; }");
        let errs = check_function(&bad[0]);
        assert!(errs.len() >= 2);
    }
}
