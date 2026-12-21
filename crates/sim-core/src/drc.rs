//! Zero-dependency PCB Design Rules Check (DRC) engine built on `crate::bvh::Bvh2`.

use crate::bvh::{Aabb2, Bvh2};
use crate::geometry::Point2;

/// Shared cross-engine conformance corpus (rules + golden violation lists).
/// The same file is parsed by `src/studio/drc-parity.ts`, so the Rust and JS
/// DRC engines cannot drift apart silently.
pub const PARITY_CORPUS: &str = include_str!("../include/drc-parity-corpus.txt");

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
        Self::from_shared_corpus(PARITY_CORPUS).unwrap_or(Self {
            min_clearance_mm: 0.15,
            min_edge_mm: 0.30,
            min_drill_mm: 0.30,
            min_angle_deg: 60.0,
        })
    }
}

impl DrcRules {
    /// Parse the `rule` lines of the shared conformance corpus. Returns
    /// `None` unless all four rules are declared, so a truncated or
    /// mistyped corpus fails loudly in the parity test instead of silently
    /// falling back to different limits on one side.
    pub fn from_shared_corpus(spec: &str) -> Option<Self> {
        let mut rules = Self {
            min_clearance_mm: f64::NAN,
            min_edge_mm: f64::NAN,
            min_drill_mm: f64::NAN,
            min_angle_deg: f64::NAN,
        };
        for raw in spec.lines() {
            let line = raw.trim();
            let mut parts = line.split_whitespace();
            if parts.next() != Some("rule") {
                continue;
            }
            let name = parts.next();
            let value = parts.next().and_then(|token| token.parse::<f64>().ok());
            let name = match name {
                Some(name) => name,
                None => continue,
            };
            let value = match value {
                Some(value) => value,
                None => continue,
            };
            match name {
                "clearance" => rules.min_clearance_mm = value,
                "board-edge" => rules.min_edge_mm = value,
                "min-drill" => rules.min_drill_mm = value,
                "acid-trap-min-angle" => rules.min_angle_deg = value,
                _ => {}
            }
        }
        let complete = rules.min_clearance_mm.is_finite()
            && rules.min_edge_mm.is_finite()
            && rules.min_drill_mm.is_finite()
            && rules.min_angle_deg.is_finite();
        if complete {
            Some(rules)
        } else {
            None
        }
    }
}

/// Euclidean gap between two axis-aligned boxes (0 when they overlap).
pub fn aabb_gap(a: &Aabb2, b: &Aabb2) -> f64 {
    let dx = (b.min_x - a.max_x).max(a.min_x - b.max_x).max(0.0);
    let dy = (b.min_y - a.max_y).max(a.min_y - b.max_y).max(0.0);
    (dx * dx + dy * dy).sqrt()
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
            if item.id >= other_id {
                continue;
            }
            if let Some(other) = items.iter().find(|candidate| candidate.id == other_id) {
                let gap = aabb_gap(item, other);
                if gap < rules.min_clearance_mm {
                    out.push(DrcViolation {
                        kind: DrcKind::Clearance,
                        item_a: item.id,
                        item_b: Some(other_id),
                        value_mm: gap,
                        limit_mm: rules.min_clearance_mm,
                    });
                }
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

    #[test]
    fn aabb_gap_is_euclidean_and_zero_on_overlap() {
        let a = Aabb2 { id: 1, min_x: 0.0, min_y: 0.0, max_x: 1.0, max_y: 1.0 };
        let b = Aabb2 { id: 2, min_x: 2.0, min_y: 1.0, max_x: 3.0, max_y: 2.0 };
        assert!((aabb_gap(&a, &b) - 1.0).abs() < 1e-12);
        let c = Aabb2 { id: 3, min_x: 2.0, min_y: 2.0, max_x: 3.0, max_y: 3.0 };
        assert!((aabb_gap(&a, &c) - 2f64.sqrt()).abs() < 1e-12);
        let d = Aabb2 { id: 4, min_x: 0.5, min_y: 0.5, max_x: 0.75, max_y: 0.75 };
        assert_eq!(aabb_gap(&a, &d), 0.0);
    }

    struct ParityCase {
        name: String,
        board_w_mm: f64,
        board_h_mm: f64,
        items: Vec<Aabb2>,
        drills: Vec<(u32, f64)>,
        bends: Vec<(u32, Point2, Point2, Point2)>,
        expected: Vec<DrcViolation>,
    }

    fn parse_violation_kind(token: &str) -> Option<DrcKind> {
        match token {
            "clearance" => Some(DrcKind::Clearance),
            "board-edge" => Some(DrcKind::BoardEdge),
            "min-drill" => Some(DrcKind::MinDrill),
            "acid-trap" => Some(DrcKind::AcidTrap),
            _ => None,
        }
    }

    fn kind_rank(kind: &DrcKind) -> u8 {
        match kind {
            DrcKind::Clearance => 0,
            DrcKind::BoardEdge => 1,
            DrcKind::MinDrill => 2,
            DrcKind::AcidTrap => 3,
        }
    }

    fn violation_sort_key(v: &DrcViolation) -> (u8, u32, u32) {
        (kind_rank(&v.kind), v.item_a, v.item_b.unwrap_or(u32::MAX))
    }

    fn violations_match(actual: &[DrcViolation], expected: &[DrcViolation]) -> bool {
        if actual.len() != expected.len() {
            return false;
        }
        let mut a = actual.to_vec();
        let mut e = expected.to_vec();
        a.sort_by_key(violation_sort_key);
        e.sort_by_key(violation_sort_key);
        a.iter().zip(e.iter()).all(|(x, y)| {
            x.kind == y.kind
                && x.item_a == y.item_a
                && x.item_b == y.item_b
                && (x.value_mm - y.value_mm).abs() <= 1e-5
                && (x.limit_mm - y.limit_mm).abs() <= 1e-9
        })
    }

    fn parse_parity_cases(spec: &str) -> Vec<ParityCase> {
        let mut cases = Vec::new();
        let mut current: Option<ParityCase> = None;
        for raw in spec.lines() {
            let line = raw.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            let tokens: Vec<&str> = line.split_whitespace().collect();
            let head = match tokens.first() {
                Some(token) => *token,
                None => continue,
            };
            match head {
                "case" => {
                    current = Some(ParityCase {
                        name: tokens.get(1).copied().unwrap_or("unnamed").to_string(),
                        board_w_mm: f64::NAN,
                        board_h_mm: f64::NAN,
                        items: Vec::new(),
                        drills: Vec::new(),
                        bends: Vec::new(),
                        expected: Vec::new(),
                    });
                }
                "board" => {
                    if let Some(case) = current.as_mut() {
                        case.board_w_mm = tokens.get(1).copied().and_then(|t| t.parse().ok()).unwrap_or(f64::NAN);
                        case.board_h_mm = tokens.get(2).copied().and_then(|t| t.parse().ok()).unwrap_or(f64::NAN);
                    }
                }
                "item" => {
                    if let Some(case) = current.as_mut() {
                        case.items.push(Aabb2 {
                            id: tokens.get(1).copied().and_then(|t| t.parse().ok()).unwrap_or(u32::MAX),
                            min_x: tokens.get(2).copied().and_then(|t| t.parse().ok()).unwrap_or(f64::NAN),
                            min_y: tokens.get(3).copied().and_then(|t| t.parse().ok()).unwrap_or(f64::NAN),
                            max_x: tokens.get(4).copied().and_then(|t| t.parse().ok()).unwrap_or(f64::NAN),
                            max_y: tokens.get(5).copied().and_then(|t| t.parse().ok()).unwrap_or(f64::NAN),
                        });
                    }
                }
                "drill" => {
                    if let Some(case) = current.as_mut() {
                        let id = tokens.get(1).copied().and_then(|t| t.parse().ok()).unwrap_or(u32::MAX);
                        let dia = tokens.get(2).copied().and_then(|t| t.parse().ok()).unwrap_or(f64::NAN);
                        case.drills.push((id, dia));
                    }
                }
                "bend" => {
                    if let Some(case) = current.as_mut() {
                        let num = |index: usize| tokens.get(index).copied().and_then(|t| t.parse().ok()).unwrap_or(f64::NAN);
                        case.bends.push((
                            tokens.get(1).copied().and_then(|t| t.parse().ok()).unwrap_or(u32::MAX),
                            Point2::new(num(2), num(3)),
                            Point2::new(num(4), num(5)),
                            Point2::new(num(6), num(7)),
                        ));
                    }
                }
                "expect" => {
                    if let Some(case) = current.as_mut() {
                        if let Some(kind) = tokens.get(1).copied().and_then(parse_violation_kind) {
                            let item_a = tokens.get(2).copied().and_then(|t| t.parse().ok()).unwrap_or(u32::MAX);
                            let item_b = match tokens.get(3).copied() {
                                Some("-") | None => None,
                                Some(token) => token.parse::<u32>().ok(),
                            };
                            let value_mm = tokens.get(4).copied().and_then(|t| t.parse().ok()).unwrap_or(f64::NAN);
                            let limit_mm = tokens.get(5).copied().and_then(|t| t.parse().ok()).unwrap_or(f64::NAN);
                            case.expected.push(DrcViolation { kind, item_a, item_b, value_mm, limit_mm });
                        }
                    }
                }
                "end" => {
                    if let Some(case) = current.take() {
                        cases.push(case);
                    }
                }
                _ => {}
            }
        }
        cases
    }

    #[test]
    fn shared_parity_corpus_matches_js_engine() {
        let rules = match DrcRules::from_shared_corpus(PARITY_CORPUS) {
            Some(rules) => rules,
            None => panic!("shared corpus must declare all four DRC rules"),
        };
        assert_eq!(DrcRules::default().min_clearance_mm, rules.min_clearance_mm);
        assert_eq!(DrcRules::default().min_edge_mm, rules.min_edge_mm);
        assert_eq!(DrcRules::default().min_drill_mm, rules.min_drill_mm);
        assert_eq!(DrcRules::default().min_angle_deg, rules.min_angle_deg);

        let cases = parse_parity_cases(PARITY_CORPUS);
        assert!(cases.len() >= 8, "expected at least eight parity cases, got {}", cases.len());
        let mut covered = [false; 4];
        for case in &cases {
            for violation in &case.expected {
                covered[kind_rank(&violation.kind) as usize] = true;
            }
        }
        assert!(covered.iter().all(|kind| *kind), "corpus must exercise every DrcKind");
        for case in &cases {
            assert!(
                case.board_w_mm.is_finite() && case.board_h_mm.is_finite(),
                "parity case {} is missing its board size",
                case.name
            );
            let actual = run_drc(&case.items, &case.drills, case.board_w_mm, case.board_h_mm, &case.bends, rules);
            assert!(
                violations_match(&actual, &case.expected),
                "DRC parity case {} diverged: actual {:?}, expected {:?}",
                case.name,
                actual,
                case.expected
            );
        }
    }
}
