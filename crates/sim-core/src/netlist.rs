//! Typed ERC/DRC checker, orthogonal Manhattan router, and netlist summary for Schemarick.
//!
//! Designed to run natively in CI tests and as a compact WASM module in the browser
//! (zero serde / zero DOM dependency, minimal allocations).

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Point {
    pub x: i32,
    pub y: i32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

impl Rect {
    pub fn overlaps(&self, other: &Rect, clearance: i32) -> bool {
        self.x - clearance < other.x + other.w
            && self.x + self.w + clearance > other.x
            && self.y - clearance < other.y + other.h
            && self.y + self.h + clearance > other.y
    }
}

/// Compute a clean 4-point orthogonal (Manhattan) wire route between two schematic/PCB pins.
pub fn route_manhattan(a: Point, b: Point, lane_offset: i32) -> [Point; 4] {
    let mid_x = (a.x + b.x) / 2 + lane_offset;
    [
        a,
        Point { x: mid_x, y: a.y },
        Point { x: mid_x, y: b.y },
        b,
    ]
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ErcKind {
    Error,
    Warn,
    Info,
}

impl ErcKind {
    pub fn as_str(self) -> &'static str {
        match self {
            ErcKind::Error => "error",
            ErcKind::Warn => "warn",
            ErcKind::Info => "info",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ErcFinding {
    pub kind: ErcKind,
    pub net: Option<u32>,
    pub message: String,
}

/// Check for power-to-ground shorts and single-pin floating nets from compact net arrays.
pub fn run_erc(rail_nets: &[u32], gnd_nets: &[u32], net_pin_counts: &[u32]) -> Vec<ErcFinding> {
    let mut findings = Vec::new();
    for &r in rail_nets {
        if gnd_nets.contains(&r) {
            findings.push(ErcFinding {
                kind: ErcKind::Error,
                net: Some(r),
                message: format!("Short circuit: power rail and GND share net N{r}."),
            });
        }
    }
    let floating = net_pin_counts.iter().filter(|&&c| c == 1).count();
    if floating > 0 {
        findings.push(ErcFinding {
            kind: ErcKind::Info,
            net: None,
            message: format!(
                "{floating} pin{} on single-pin nets (unconnected).",
                if floating == 1 { " is" } else { "s are" }
            ),
        });
    }
    findings
}

/// Design Rules Check (DRC): detect overlapping or too-close PCB footprints.
pub fn check_drc_footprints(rects: &[Rect], min_clearance: i32) -> Vec<ErcFinding> {
    let mut findings = Vec::new();
    for i in 0..rects.len() {
        for j in (i + 1)..rects.len() {
            if rects[i].overlaps(&rects[j], min_clearance) {
                findings.push(ErcFinding {
                    kind: ErcKind::Warn,
                    net: None,
                    message: format!(
                        "DRC: footprint #{i} and #{j} violate {min_clearance}px clearance."
                    ),
                });
            }
        }
    }
    findings
}

/// Serialize `ErcFinding` slice to JSON without pulling in `serde`.
pub fn erc_to_json(findings: &[ErcFinding]) -> String {
    let mut out = String::from("[");
    for (i, f) in findings.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let net_json = match f.net {
            Some(n) => n.to_string(),
            None => "null".to_string(),
        };
        let msg = f.message.replace('\\', "\\\\").replace('"', "\\\"");
        out.push_str(&format!(
            "{{\"kind\":\"{}\",\"net\":{net_json},\"message\":\"{msg}\"}}",
            f.kind.as_str()
        ));
    }
    out.push(']');
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn manhattan_route_is_orthogonal() {
        let pts = route_manhattan(Point { x: 10, y: 20 }, Point { x: 90, y: 60 }, 4);
        assert_eq!(pts[0], Point { x: 10, y: 20 });
        assert_eq!(pts[1], Point { x: 54, y: 20 });
        assert_eq!(pts[2], Point { x: 54, y: 60 });
        assert_eq!(pts[3], Point { x: 90, y: 60 });
    }

    #[test]
    fn erc_detects_short_and_floating_pins() {
        let out = run_erc(&[0, 2], &[2, 5], &[2, 1, 2, 1]);
        assert!(out.iter().any(|f| f.kind == ErcKind::Error && f.net == Some(2)));
        assert!(out.iter().any(|f| f.kind == ErcKind::Info && f.message.contains("2 pins")));
    }

    #[test]
    fn erc_clean_circuit_is_empty() {
        assert!(run_erc(&[0], &[1], &[2, 2, 3]).is_empty());
    }

    #[test]
    fn drc_detects_overlapping_footprints() {
        let rects = [
            Rect { x: 0, y: 0, w: 50, h: 40 },
            Rect { x: 54, y: 0, w: 50, h: 40 },
            Rect { x: 140, y: 0, w: 50, h: 40 },
        ];
        let out = check_drc_footprints(&rects, 6);
        assert_eq!(out.len(), 1);
        assert!(out[0].message.contains("#0 and #1"));
        assert!(check_drc_footprints(&rects, 2).is_empty());
    }

    #[test]
    fn erc_handles_single_floating_pin_and_serializes_json() {
        let findings = run_erc(&[1], &[1], &[1, 2]);
        assert!(findings.iter().any(|f| f.message.contains("1 pin is")));
        let warn = ErcFinding {
            kind: ErcKind::Warn,
            net: None,
            message: "quote \" and \\ slash".to_string(),
        };
        let mut all = findings;
        all.push(warn);
        let json = erc_to_json(&all);
        assert!(json.starts_with('[') && json.ends_with(']'));
        assert!(json.contains("\"kind\":\"error\",\"net\":1"));
        assert!(json.contains("\"kind\":\"info\",\"net\":null"));
        assert!(json.contains("\"kind\":\"warn\",\"net\":null"));
        assert!(json.contains("\\\" and \\\\ slash"));
    }

    #[test]
    fn erc_to_json_handles_empty_slice() {
        assert_eq!(erc_to_json(&[]), "[]");
    }
}
