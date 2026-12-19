//! Zero-dependency push-and-shove orthogonal trace clearance solver.

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ParallelTrace {
    pub id: u32,
    pub pos_mm: f64,
    pub width_mm: f64,
    pub locked: bool,
}

/// Push unlocked parallel traces apart so every pair satisfies `min_clearance_mm`
/// while staying within `[min_bound_mm, max_bound_mm]`. Returns count of shoved traces.
pub fn shove_parallel_traces(
    traces: &mut [ParallelTrace],
    min_clearance_mm: f64,
    min_bound_mm: f64,
    max_bound_mm: f64,
) -> usize {
    if traces.len() < 2 {
        return 0;
    }
    traces.sort_by(|a, b| a.pos_mm.total_cmp(&b.pos_mm));
    let mut moved = 0usize;

    for i in 1..traces.len() {
        let required = 0.5 * (traces[i - 1].width_mm + traces[i].width_mm) + min_clearance_mm;
        let gap = traces[i].pos_mm - traces[i - 1].pos_mm;
        if gap < required {
            let delta = required - gap;
            if !traces[i].locked {
                let target = (traces[i].pos_mm + delta).min(max_bound_mm - 0.5 * traces[i].width_mm);
                if (target - traces[i].pos_mm).abs() > 1e-9 {
                    traces[i].pos_mm = target;
                    moved += 1;
                }
            } else if !traces[i - 1].locked {
                let target = (traces[i - 1].pos_mm - delta).max(min_bound_mm + 0.5 * traces[i - 1].width_mm);
                if (target - traces[i - 1].pos_mm).abs() > 1e-9 {
                    traces[i - 1].pos_mm = target;
                    moved += 1;
                }
            }
        }
    }
    moved
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shoves_unlocked_trace_respecting_clearance_and_locks() {
        let mut traces = [
            ParallelTrace { id: 1, pos_mm: 2.0, width_mm: 0.4, locked: true },
            ParallelTrace { id: 2, pos_mm: 2.2, width_mm: 0.4, locked: false },
        ];
        let moved = shove_parallel_traces(&mut traces, 0.2, 0.0, 20.0);
        assert_eq!(moved, 1);
        assert!((traces[0].pos_mm - 2.0).abs() < 1e-9);
        assert!(traces[1].pos_mm >= 2.6 - 1e-9);
    }
}
