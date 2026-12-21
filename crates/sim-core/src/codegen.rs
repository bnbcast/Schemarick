//! Zero-dependency bytecode compiler lowering `crate::ast` into `crate::vm::Op`.

use std::collections::BTreeMap;

use crate::ast::{Expr, FunctionDef, Stmt};
use crate::vm::Op;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CompileError {
    UnknownVariable(String),
    UnsupportedExpr,
    UnsupportedOp(String),
    /// A variable/parameter name is not a plain C identifier (injection guard).
    InvalidIdentifier(String),
    /// Expression nesting exceeded [`MAX_CODEGEN_DEPTH`].
    NestingTooDeep,
}

/// Maximum expression nesting accepted by the compiler (also capped earlier by
/// the parser, but hand-built ASTs can bypass it).
pub const MAX_CODEGEN_DEPTH: usize = 256;

fn is_valid_ident(name: &str) -> bool {
    let mut chars = name.chars();
    match chars.next() {
        Some(c) if c.is_ascii_alphabetic() || c == '_' => {}
        _ => return false,
    }
    chars.all(|c| c.is_ascii_alphanumeric() || c == '_')
}

pub struct CompiledUnit {
    pub ops: Vec<Op>,
    pub num_locals: usize,
}

/// Compile a single function body into bounded stack-VM bytecode.
pub fn compile_function(func: &FunctionDef) -> Result<CompiledUnit, CompileError> {
    let mut locals: BTreeMap<String, u16> = BTreeMap::new();
    let mut ops: Vec<Op> = Vec::new();

    for (_, name) in &func.params {
        if !is_valid_ident(name) {
            return Err(CompileError::InvalidIdentifier(name.clone()));
        }
        let slot = locals.len() as u16;
        locals.entry(name.clone()).or_insert(slot);
    }

    for stmt in &func.body {
        compile_stmt(stmt, &mut locals, &mut ops, 0)?;
    }
    ops.push(Op::Halt);
    Ok(CompiledUnit {
        ops,
        num_locals: locals.len(),
    })
}

fn compile_stmt(
    stmt: &Stmt,
    locals: &mut BTreeMap<String, u16>,
    ops: &mut Vec<Op>,
    depth: usize,
) -> Result<(), CompileError> {
    if depth > MAX_CODEGEN_DEPTH {
        return Err(CompileError::NestingTooDeep);
    }
    match stmt {
        Stmt::VarDecl { name, init, .. } => {
            if !is_valid_ident(name) {
                return Err(CompileError::InvalidIdentifier(name.clone()));
            }
            let next_slot = locals.len() as u16;
            let slot = *locals.entry(name.clone()).or_insert(next_slot);
            if let Some(expr) = init {
                compile_expr(expr, locals, ops, depth + 1)?;
            } else {
                ops.push(Op::Push(0));
            }
            ops.push(Op::Store(slot));
            Ok(())
        }
        Stmt::Expr(expr) => compile_expr(expr, locals, ops, depth + 1),
        Stmt::Return(Some(expr)) => {
            compile_expr(expr, locals, ops, depth + 1)?;
            ops.push(Op::Halt);
            Ok(())
        }
        Stmt::Return(None) => {
            ops.push(Op::Halt);
            Ok(())
        }
        Stmt::Block(stmts) => {
            for s in stmts {
                compile_stmt(s, locals, ops, depth + 1)?;
            }
            Ok(())
        }
    }
}

fn compile_expr(
    expr: &Expr,
    locals: &BTreeMap<String, u16>,
    ops: &mut Vec<Op>,
    depth: usize,
) -> Result<(), CompileError> {
    if depth > MAX_CODEGEN_DEPTH {
        return Err(CompileError::NestingTooDeep);
    }
    match expr {
        Expr::Number(raw) => {
            let val = raw.parse::<i64>().map_err(|_| CompileError::UnsupportedExpr)?;
            ops.push(Op::Push(val));
            Ok(())
        }
        Expr::Ident(name) => {
            let slot = locals
                .get(name)
                .copied()
                .ok_or_else(|| CompileError::UnknownVariable(name.clone()))?;
            ops.push(Op::Load(slot));
            Ok(())
        }
        Expr::Binary { op, left, right } => {
            compile_expr(left, locals, ops, depth + 1)?;
            compile_expr(right, locals, ops, depth + 1)?;
            match op.as_str() {
                "+" => ops.push(Op::Add),
                "-" => ops.push(Op::Sub),
                "*" => ops.push(Op::Mul),
                "/" => ops.push(Op::Div),
                other => return Err(CompileError::UnsupportedOp(other.to_string())),
            }
            Ok(())
        }
        _ => Err(CompileError::UnsupportedExpr),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ast::parse_sketch_functions;
    use crate::vm::Vm;

    #[test]
    fn compiles_and_runs_end_to_end() {
        let funcs = parse_sketch_functions("int main() { int x = 6 * 7; return x + 1; }");
        let unit = compile_function(&funcs[0]).expect("should compile");
        let mut vm = Vm::new(unit.num_locals, 16, 100);
        assert_eq!(vm.run(&unit.ops), Ok(Some(43)));
    }

    #[test]
    fn rejects_identifier_injection() {
        let func = FunctionDef {
            ret_ty: "int".into(),
            name: "main".into(),
            params: vec![("int".into(), "x); system(\"rm -rf /\")".into())],
            body: vec![],
        };
        assert!(matches!(compile_function(&func), Err(CompileError::InvalidIdentifier(_))));

        let func = FunctionDef {
            ret_ty: "int".into(),
            name: "main".into(),
            params: vec![("int".into(), "_a1".into())],
            body: vec![Stmt::VarDecl {
                ty: "int".into(),
                name: "b; drop".into(),
                init: None,
            }],
        };
        assert!(matches!(compile_function(&func), Err(CompileError::InvalidIdentifier(_))));
    }

    #[test]
    fn deeply_nested_expressions_are_rejected_without_stack_overflow() {
        let mut expr = Expr::Number("1".into());
        for _ in 0..(MAX_CODEGEN_DEPTH + 10) {
            expr = Expr::Binary {
                op: "+".into(),
                left: Box::new(expr),
                right: Box::new(Expr::Number("1".into())),
            };
        }
        let func = FunctionDef {
            ret_ty: "int".into(),
            name: "main".into(),
            params: vec![],
            body: vec![Stmt::Return(Some(expr))],
        };
        assert!(matches!(compile_function(&func), Err(CompileError::NestingTooDeep)));
    }
}
