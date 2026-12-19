//! Zero-dependency obstacle-avoiding A* grid maze autorouter for 2-layer PCB routing.

use std::cmp::Ordering;
use std::collections::BinaryHeap;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Node {
    idx: usize,
    f_score: usize,
}

impl Ord for Node {
    fn cmp(&self, other: &Self) -> Ordering {
        other.f_score.cmp(&self.f_score).then_with(|| self.idx.cmp(&other.idx))
    }
}

impl PartialOrd for Node {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

/// Route a Manhattan path on a `width x height` grid avoiding `blocked` cells (`true` = obstacle).
/// Returns the ordered list of `(x, y)` cells from `start` to `goal`, or `None` if unroutable.
pub fn route_astar(
    width: usize,
    height: usize,
    blocked: &[bool],
    start: (usize, usize),
    goal: (usize, usize),
) -> Option<Vec<(usize, usize)>> {
    let total = width.checked_mul(height)?;
    if blocked.len() != total || start.0 >= width || start.1 >= height || goal.0 >= width || goal.1 >= height {
        return None;
    }
    let idx_of = |x: usize, y: usize| y * width + x;
    let s_idx = idx_of(start.0, start.1);
    let g_idx = idx_of(goal.0, goal.1);
    if blocked[g_idx] && g_idx != s_idx {
        return None;
    }

    let mut g_score = vec![usize::MAX; total];
    let mut came_from = vec![usize::MAX; total];
    let mut heap = BinaryHeap::new();

    let h = |x: usize, y: usize| x.abs_diff(goal.0) + y.abs_diff(goal.1);
    g_score[s_idx] = 0;
    heap.push(Node { idx: s_idx, f_score: h(start.0, start.1) });

    while let Some(Node { idx, .. }) = heap.pop() {
        if idx == g_idx {
            let mut path = Vec::new();
            let mut cur = idx;
            while cur != usize::MAX {
                path.push((cur % width, cur / width));
                if cur == s_idx {
                    break;
                }
                cur = came_from[cur];
            }
            path.reverse();
            return Some(path);
        }

        let x = idx % width;
        let y = idx / width;
        let cur_g = g_score[idx];

        let mut neighbors = [(0usize, 0usize); 4];
        let mut n_count = 0;
        if x > 0 { neighbors[n_count] = (x - 1, y); n_count += 1; }
        if x + 1 < width { neighbors[n_count] = (x + 1, y); n_count += 1; }
        if y > 0 { neighbors[n_count] = (x, y - 1); n_count += 1; }
        if y + 1 < height { neighbors[n_count] = (x, y + 1); n_count += 1; }

        for &(nx, ny) in &neighbors[..n_count] {
            let n_idx = idx_of(nx, ny);
            if blocked[n_idx] && n_idx != g_idx {
                continue;
            }
            let tentative_g = cur_g.saturating_add(1);
            if tentative_g < g_score[n_idx] {
                came_from[n_idx] = idx;
                g_score[n_idx] = tentative_g;
                heap.push(Node { idx: n_idx, f_score: tentative_g.saturating_add(h(nx, ny)) });
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn routes_around_vertical_wall() {
        let mut blocked = vec![false; 25];
        blocked[1 * 5 + 2] = true;
        blocked[2 * 5 + 2] = true;
        blocked[3 * 5 + 2] = true;
        let path = route_astar(5, 5, &blocked, (0, 2), (4, 2)).expect("path should exist");
        assert_eq!(path.first().copied(), Some((0, 2)));
        assert_eq!(path.last().copied(), Some((4, 2)));
        assert!(!path.contains(&(2, 2)));
    }
}
