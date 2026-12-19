//! Zero-dependency bytecode compiler lowering `crate::ast` into `crate::vm::Op`.

use std::collections::BTreeMap;

use crate::ast::{Expr, FunctionDef, Stmt};
use crate::vm::Op;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CompileError {
    UnknownVariable(String),
    UnsupportedExpr,
    UnsupportedOp(String),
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
        let slot = locals.len() as u16;
        locals.entry(name.clone()).or_insert(slot);
    }

    for stmt in &func.body {
        compile_stmt(stmt, &mut locals, &mut ops)?;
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
) -> Result<(), CompileError> {
    match stmt {
        Stmt::VarDecl { name, init, .. } => {
            let next_slot = locals.len() as u16;
            let slot = *locals.entry(name.clone()).or_insert(next_slot);
            if let Some(expr) = init {
                compile_expr(expr, locals, ops)?;
            } else {
                ops.push(Op::Push(0));
            }
            ops.push(Op::Store(slot));
            Ok(())
        }
        Stmt::Expr(expr) => compile_expr(expr, locals, ops),
        Stmt::Return(Some(expr)) => {
            compile_expr(expr, locals, ops)?;
            ops.push(Op::Halt);
            Ok(())
        }
        Stmt::Return(None) => {
            ops.push(Op::Halt);
            Ok(())
        }
        Stmt::Block(stmts) => {
            for s in stmts {
                compile_stmt(s, locals, ops)?;
            }
            Ok(())
        }
    }
}

fn compile_expr(
    expr: &Expr,
    locals: &BTreeMap<String, u16>,
    ops: &mut Vec<Op>,
) -> Result<(), CompileError> {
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
            compile_expr(left, locals, ops)?;
            compile_expr(right, locals, ops)?;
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
}
