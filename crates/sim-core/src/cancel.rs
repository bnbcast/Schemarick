//! Cooperative cancellation shared by long-running kernels.
//!
//! A [`CancelToken`] is a cheap, cloneable handle around an `AtomicBool`: the
//! JavaScript side flips it from another task and the Rust kernel polls it at
//! safe checkpoints, returning early instead of running to completion.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

/// Cheap clone-able cooperative cancellation token.
#[derive(Debug, Clone, Default)]
pub struct CancelToken {
    flag: Arc<AtomicBool>,
}

impl CancelToken {
    pub fn new() -> Self {
        Self::default()
    }

    /// Request cancellation; the running kernel stops at its next checkpoint.
    pub fn cancel(&self) {
        self.flag.store(true, Ordering::Relaxed);
    }

    pub fn is_cancelled(&self) -> bool {
        self.flag.load(Ordering::Relaxed)
    }

    /// Reuse the token for a new run.
    pub fn reset(&self) {
        self.flag.store(false, Ordering::Relaxed);
    }
}

/// Opaque handle exported to JavaScript so a long WASM call can be cancelled
/// from another task (`handle.cancel()`).
#[cfg(feature = "wasm")]
#[wasm_bindgen::prelude::wasm_bindgen]
pub struct CancellationHandle {
    token: CancelToken,
}

#[cfg(feature = "wasm")]
impl Default for CancellationHandle {
    fn default() -> Self {
        Self { token: CancelToken::new() }
    }
}

#[cfg(feature = "wasm")]
#[wasm_bindgen::prelude::wasm_bindgen]
impl CancellationHandle {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn cancel(&self) {
        self.token.cancel();
    }

    pub fn is_cancelled(&self) -> bool {
        self.token.is_cancelled()
    }

    pub fn reset(&self) {
        self.token.reset();
    }

    /// Route on a grid, polling this handle's token at every checkpoint.
    /// Returns `[x0, y0, x1, y1, ...]`, or an empty vector when cancelled or
    /// unroutable. The token can be flipped from JS via `cancel()` before or
    /// while a long search is in progress.
    pub fn route_astar_cancellable(
        &self,
        width: u32,
        height: u32,
        blocked: &[u8],
        start_x: u32,
        start_y: u32,
        goal_x: u32,
        goal_y: u32,
    ) -> Vec<i32> {
        let obstacles: Vec<bool> = blocked.iter().map(|&b| b != 0).collect();
        match crate::autorouter::route_astar_cancellable(
            width as usize,
            height as usize,
            &obstacles,
            (start_x as usize, start_y as usize),
            (goal_x as usize, goal_y as usize),
            &self.token,
        ) {
            Some(path) => path.into_iter().flat_map(|(x, y)| [x as i32, y as i32]).collect(),
            None => Vec::new(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clones_share_one_flag() {
        let a = CancelToken::new();
        let b = a.clone();
        assert!(!a.is_cancelled());
        b.cancel();
        assert!(a.is_cancelled());
        a.reset();
        assert!(!b.is_cancelled());
    }
}
