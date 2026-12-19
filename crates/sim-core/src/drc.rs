//! Zero-dependency PCB Design Rules Check (DRC) engine built on `crate::bvh::Bvh2`.

use crate::bvh::{Aabb2, Bvh2};
use crate::geometry::Point2;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DrcKind {
    Clearance,
    BoardEdge,
    MinDrill,
    AcidTrap,
}

#[derive(Debug, Clone, PartialEq)]
pub struct DrcViolation {
    pub kind: DrcKind,
    pub item_a: u32,
    pub item_b: Option<u32>,
    pub value_mm: f64,
    pub limit_mm: f64,
}

#[derive(Debug, Clone, Copy)]
pub struct DrcRules {
    pub min_clearance_mm: f64,
    pub min_edge_mm: f64,
    pub min_drill_mm: f64,
    pub min_angle_deg: f64,
}

impl Default for DrcRules {
    fn default() -> Self {
        Self {
            min_clearance_mm: 0.15,
            min_edge_mm: 0.30,
            min_drill_mm: 0.30,
            min_angle_deg: 60.0,
        }
    }
}

/// Run clearance, board-edge, and minimum-drill checks over a set of copper/pad AABBs.
pub fn run_drc(
    items: &[Aabb2],
    drills_mm: &[(u32, f64)],
    board_w_mm: f64,
    board_h_mm: f64,
    trace_bends: &[(u32, Point2, Point2, Point2)],
    rules: DrcRules,
) -> Vec<DrcViolation> {
    let mut out = Vec::new();
    let bvh = Bvh2::build(items.to_vec());

    for item in items {
        for other_id in bvh.query_clearance(item, rules.min_clearance_mm) {
            if item.id < other_id {
                out.push(DrcViolation {
                    kind: DrcKind::Clearance,
                    item_a: item.id,
                    item_b: Some(other_id),
                    value_mm: 0.0,
                    limit_mm: rules.min_clearance_mm,
                });
            }
        }
        let edge_min = item
            .min_x
            .min(item.min_y)
            .min(board_w_mm - item.max_x)
            .min(board_h_mm - item.max_y);
        if edge_min < rules.min_edge_mm {
            out.push(DrcViolation {
                kind: DrcKind::BoardEdge,
                item_a: item.id,
                item_b: None,
                value_mm: edge_min,
                limit_mm: rules.min_edge_mm,
            });
        }
    }

    for &(id, dia) in drills_mm {
        if dia < rules.min_drill_mm {
            out.push(DrcViolation {
                kind: DrcKind::MinDrill,
                item_a: id,
                item_b: None,
                value_mm: dia,
                limit_mm: rules.min_drill_mm,
            });
        }
    }

    for &(id, a, corner, b) in trace_bends {
        let v1x = a.x - corner.x;
        let v1y = a.y - corner.y;
        let v2x = b.x - corner.x;
        let v2y = b.y - corner.y;
        let m1 = v1x.hypot(v1y);
        let m2 = v2x.hypot(v2y);
        if m1 > 1e-9 && m2 > 1e-9 {
            let cos_t = ((v1x * v2x + v1y * v2y) / (m1 * m2)).clamp(-1.0, 1.0);
            let deg = cos_t.acos().to_degrees();
            if deg < rules.min_angle_deg {
                out.push(DrcViolation {
                    kind: DrcKind::AcidTrap,
                    item_a: id,
                    item_b: None,
                    value_mm: deg,
                    limit_mm: rules.min_angle_deg,
                });
            }
        }
    }

    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn flags_clearance_edge_drill_and_acid_trap() {
        let items = [
            Aabb2 { id: 1, min_x: 0.1, min_y: 2.0, max_x: 1.1, max_y: 3.0 },
            Aabb2 { id: 2, min_x: 1.2, min_y: 2.0, max_x: 2.2, max_y: 3.0 },
        ];
        let bends = [(9, Point2::new(10.0, 0.0), Point2::new(0.0, 0.0), Point2::new(10.0, 1.0))];
        let v = run_drc(&items, &[(3, 0.2)], 50.0, 50.0, &bends, DrcRules::default());
        assert!(v.iter().any(|x| x.kind == DrcKind::Clearance));
        assert!(v.iter().any(|x| x.kind == DrcKind::BoardEdge));
        assert!(v.iter().any(|x| x.kind == DrcKind::MinDrill));
        assert!(v.iter().any(|x| x.kind == DrcKind::AcidTrap));
    }
}
