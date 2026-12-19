//! Zero-dependency compact stack VM with explicit step & stack caps for untrusted sketches.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Op {
    Push(i64),
    Load(u16),
    Store(u16),
    Add,
    Sub,
    Mul,
    Div,
    Jump(u32),
    JumpIfZero(u32),
    Halt,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum VmError {
    StackOverflow,
    StackUnderflow,
    DivisionByZero,
    InvalidLocal,
    InvalidJump,
    StepLimitExceeded,
}

/// Safe bounded stack VM executing compact sketch bytecode.
pub struct Vm {
    stack: Vec<i64>,
    locals: Vec<i64>,
    max_stack: usize,
    max_steps: usize,
}

impl Vm {
    pub fn new(num_locals: usize, max_stack: usize, max_steps: usize) -> Self {
        Self {
            stack: Vec::with_capacity(max_stack.min(256)),
            locals: vec![0; num_locals],
            max_stack,
            max_steps,
        }
    }

    pub fn local(&self, idx: u16) -> Option<i64> {
        self.locals.get(idx as usize).copied()
    }

    fn push(&mut self, val: i64) -> Result<(), VmError> {
        if self.stack.len() >= self.max_stack {
            return Err(VmError::StackOverflow);
        }
        self.stack.push(val);
        Ok(())
    }

    fn pop(&mut self) -> Result<i64, VmError> {
        self.stack.pop().ok_or(VmError::StackUnderflow)
    }

    /// Execute `code` until `Op::Halt` or end of slice, returning the top-of-stack value (if any).
    pub fn run(&mut self, code: &[Op]) -> Result<Option<i64>, VmError> {
        let mut ip = 0usize;
        let mut steps = 0usize;
        while ip < code.len() {
            if steps >= self.max_steps {
                return Err(VmError::StepLimitExceeded);
            }
            steps += 1;
            let op = code[ip];
            ip += 1;
            match op {
                Op::Push(v) => self.push(v)?,
                Op::Load(idx) => {
                    let v = *self.locals.get(idx as usize).ok_or(VmError::InvalidLocal)?;
                    self.push(v)?;
                }
                Op::Store(idx) => {
                    let v = self.pop()?;
                    let slot = self.locals.get_mut(idx as usize).ok_or(VmError::InvalidLocal)?;
                    *slot = v;
                }
                Op::Add => {
                    let b = self.pop()?;
                    let a = self.pop()?;
                    self.push(a.wrapping_add(b))?;
                }
                Op::Sub => {
                    let b = self.pop()?;
                    let a = self.pop()?;
                    self.push(a.wrapping_sub(b))?;
                }
                Op::Mul => {
                    let b = self.pop()?;
                    let a = self.pop()?;
                    self.push(a.wrapping_mul(b))?;
                }
                Op::Div => {
                    let b = self.pop()?;
                    if b == 0 {
                        return Err(VmError::DivisionByZero);
                    }
                    let a = self.pop()?;
                    self.push(a.wrapping_div(b))?;
                }
                Op::Jump(target) => {
                    let t = target as usize;
                    if t > code.len() {
                        return Err(VmError::InvalidJump);
                    }
                    ip = t;
                }
                Op::JumpIfZero(target) => {
                    let cond = self.pop()?;
                    if cond == 0 {
                        let t = target as usize;
                        if t > code.len() {
                            return Err(VmError::InvalidJump);
                        }
                        ip = t;
                    }
                }
                Op::Halt => break,
            }
        }
        Ok(self.stack.last().copied())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evaluates_arithmetic_and_enforces_step_limit() {
        let mut vm = Vm::new(2, 16, 100);
        let prog = [Op::Push(6), Op::Push(7), Op::Mul, Op::Store(0), Op::Load(0), Op::Push(1), Op::Add, Op::Halt];
        assert_eq!(vm.run(&prog), Ok(Some(43)));
        assert_eq!(vm.local(0), Some(42));

        let mut spin_vm = Vm::new(0, 4, 10);
        assert_eq!(spin_vm.run(&[Op::Jump(0)]), Err(VmError::StepLimitExceeded));
    }
}
