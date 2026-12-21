//! Zero-dependency push-and-shove orthogonal trace clearance solver.

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ParallelTrace {
    pub id: u32,
    pub pos_mm: f64,
    pub width_mm: f64,
    pub locked: bool,
}

/// Centre distance required between two parallel traces, mm.
fn required_gap(a: &ParallelTrace, b: &ParallelTrace, min_clearance_mm: f64) -> f64 {
    0.5 * (a.width_mm + b.width_mm) + min_clearance_mm
}

/// Per-adjacent-pair clearance violation flags for a sorted trace list.
fn violation_flags(traces: &[ParallelTrace], min_clearance_mm: f64) -> Vec<bool> {
    traces
        .windows(2)
        .map(|pair| match pair {
            [a, b] => b.pos_mm - a.pos_mm < required_gap(a, b, min_clearance_mm) - 1e-9,
            _ => false,
        })
        .collect()
}

/// Push unlocked parallel traces apart so every pair satisfies `min_clearance_mm`
/// while staying within `[min_bound_mm, max_bound_mm]`. Returns count of shoved traces.
///
/// The bounded relaxation never leaves illegal geometry behind: if the final state
/// still contains a clearance violation (e.g. a locked trace or the board bound
/// makes the push impossible), every position is restored and zero is returned.
pub fn shove_parallel_traces(
    traces: &mut [ParallelTrace],
    min_clearance_mm: f64,
    min_bound_mm: f64,
    max_bound_mm: f64,
) -> usize {
    if traces.len() < 2
        || !min_clearance_mm.is_finite()
        || min_clearance_mm < 0.0
        || !min_bound_mm.is_finite()
        || !max_bound_mm.is_finite()
        || min_bound_mm > max_bound_mm
    {
        return 0;
    }
    traces.sort_by(|a, b| a.pos_mm.total_cmp(&b.pos_mm));
    let before: Vec<f64> = traces.iter().map(|t| t.pos_mm).collect();
    if violation_flags(traces, min_clearance_mm).iter().all(|&v| !v) {
        return 0;
    }
    let max_passes = traces.len().saturating_mul(4).max(8);
    for _ in 0..max_passes {
        let mut moved = false;
        for i in 0..traces.len() - 1 {
            let (left_pos, left_width, left_locked) = {
                let t = &traces[i];
                (t.pos_mm, t.width_mm, t.locked)
            };
            let (right_pos, right_width, right_locked) = {
                let t = &traces[i + 1];
                (t.pos_mm, t.width_mm, t.locked)
            };
            let gap = right_pos - left_pos;
            let required = 0.5 * (left_width + right_width) + min_clearance_mm;
            if gap + 1e-9 >= required {
                continue;
            }
            let mut remaining = required - gap;
            if !right_locked {
                let room = (max_bound_mm - 0.5 * right_width - right_pos).max(0.0);
                let shift = remaining.min(room);
                if shift > 1e-9 {
                    traces[i + 1].pos_mm += shift;
                    remaining -= shift;
                    moved = true;
                }
            }
            if remaining > 1e-9 && !left_locked {
                let room = (left_pos - (min_bound_mm + 0.5 * left_width)).max(0.0);
                let shift = remaining.min(room);
                if shift > 1e-9 {
                    traces[i].pos_mm -= shift;
                    moved = true;
                }
            }
        }
        if !moved {
            break;
        }
    }
    if violation_flags(traces, min_clearance_mm).iter().any(|&v| v) {
        for (trace, pos) in traces.iter_mut().zip(before) {
            trace.pos_mm = pos;
        }
        return 0;
    }
    traces
        .iter()
        .zip(before)
        .filter(|(trace, pos)| (trace.pos_mm - *pos).abs() > 1e-9)
        .count()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn trace(id: u32, pos_mm: f64, locked: bool) -> ParallelTrace {
        ParallelTrace { id, pos_mm, width_mm: 0.4, locked }
    }

    #[test]
    fn shoves_unlocked_trace_respecting_clearance_and_locks() {
        let mut traces = [trace(1, 2.0, true), trace(2, 2.2, false)];
        let moved = shove_parallel_traces(&mut traces, 0.2, 0.0, 20.0);
        assert_eq!(moved, 1);
        assert!((traces[0].pos_mm - 2.0).abs() < 1e-9);
        assert!(traces[1].pos_mm >= 2.6 - 1e-9);
        assert!(violation_flags(&traces, 0.2).iter().all(|&v| !v));
    }

    #[test]
    fn cascade_shove_keeps_every_pair_clear() {
        let mut traces = [trace(1, 0.0, false), trace(2, 0.5, false), trace(3, 1.2, false)];
        let moved = shove_parallel_traces(&mut traces, 0.2, 0.0, 20.0);
        assert_eq!(moved, 1);
        assert!(violation_flags(&traces, 0.2).iter().all(|&v| !v));
    }

    #[test]
    fn deadlock_rolls_back_to_the_exact_pre_shove_board() {
        // The locked trace on the right forces the middle trace left, which would
        // violate the first pair: the solver must restore everything.
        let mut traces = [trace(1, 0.0, false), trace(2, 1.0, false), trace(3, 1.1, true)];
        let moved = shove_parallel_traces(&mut traces, 0.2, 0.0, 20.0);
        assert_eq!(moved, 0);
        assert!((traces[0].pos_mm - 0.0).abs() < 1e-9);
        assert!((traces[1].pos_mm - 1.0).abs() < 1e-9);
        assert!((traces[2].pos_mm - 1.1).abs() < 1e-9);
    }

    #[test]
    fn impossible_bounds_leave_the_board_untouched() {
        // Required centre distance is 0.6 mm but the 0.7 mm board only allows 0.3 mm.
        let mut traces = [trace(1, 0.0, false), trace(2, 0.2, false)];
        let moved = shove_parallel_traces(&mut traces, 0.2, 0.0, 0.7);
        assert_eq!(moved, 0);
        assert!((traces[0].pos_mm - 0.0).abs() < 1e-9);
        assert!((traces[1].pos_mm - 0.2).abs() < 1e-9);
    }

    #[test]
    fn clear_board_is_untouched() {
        let mut traces = [trace(1, 0.0, false), trace(2, 2.0, false)];
        assert_eq!(shove_parallel_traces(&mut traces, 0.2, 0.0, 20.0), 0);
        assert!((traces[0].pos_mm - 0.0).abs() < 1e-9);
        assert!((traces[1].pos_mm - 2.0).abs() < 1e-9);
    }
}
