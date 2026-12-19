//! Zero-dependency lexical scope stack for safe sketch variable lifetimes & shadowing.

use std::collections::BTreeMap;

#[derive(Debug, Clone, PartialEq)]
pub struct ScopeEnv<T> {
    frames: Vec<BTreeMap<String, T>>,
}

impl<T> Default for ScopeEnv<T> {
    fn default() -> Self {
        Self::new()
    }
}

impl<T> ScopeEnv<T> {
    pub fn new() -> Self {
        Self { frames: vec![BTreeMap::new()] }
    }

    pub fn push_scope(&mut self) {
        self.frames.push(BTreeMap::new());
    }

    /// Pop the innermost block scope; keeps the global root frame intact.
    pub fn pop_scope(&mut self) -> bool {
        if self.frames.len() > 1 {
            self.frames.pop();
            true
        } else {
            false
        }
    }

    pub fn depth(&self) -> usize {
        self.frames.len()
    }

    /// Declare a binding in the innermost scope (returns `false` if already declared there).
    pub fn declare(&mut self, name: impl Into<String>, val: T) -> bool {
        let key = name.into();
        if let Some(top) = self.frames.last_mut() {
            if top.contains_key(&key) {
                return false;
            }
            top.insert(key, val);
            true
        } else {
            false
        }
    }

    /// Look up a binding searching from innermost to outermost scope.
    pub fn get(&self, name: &str) -> Option<&T> {
        for frame in self.frames.iter().rev() {
            if let Some(v) = frame.get(name) {
                return Some(v);
            }
        }
        None
    }

    /// Mutate the nearest existing binding; returns `false` if undeclared.
    pub fn assign(&mut self, name: &str, val: T) -> bool {
        for frame in self.frames.iter_mut().rev() {
            if let Some(slot) = frame.get_mut(name) {
                *slot = val;
                return true;
            }
        }
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn handles_shadowing_and_scope_exit() {
        let mut env = ScopeEnv::new();
        assert!(env.declare("x", 10));
        assert!(!env.declare("x", 20)); // duplicate in same scope
        env.push_scope();
        assert!(env.declare("x", 99)); // shadow
        assert_eq!(env.get("x"), Some(&99));
        assert!(env.pop_scope());
        assert_eq!(env.get("x"), Some(&10));
        assert!(env.assign("x", 42));
        assert_eq!(env.get("x"), Some(&42));
    }
}
