//! Minimal SPICE `.cir` netlist summary parser and validator.

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SpiceSummary {
    pub resistors: usize,
    pub capacitors: usize,
    pub inductors: usize,
    pub sources: usize,
    pub subcircuits: usize,
    pub has_end: bool,
}

/// Inspect a SPICE netlist string and count element cards.
pub fn summarize_spice(source: &str) -> SpiceSummary {
    let mut s = SpiceSummary {
        resistors: 0,
        capacitors: 0,
        inductors: 0,
        sources: 0,
        subcircuits: 0,
        has_end: false,
    };
    for raw in source.lines() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with('*') {
            continue;
        }
        let upper = line.to_ascii_uppercase();
        if upper == ".END" || upper.starts_with(".END ") {
            s.has_end = true;
            continue;
        }
        match upper.as_bytes()[0] {
            b'R' => s.resistors += 1,
            b'C' => s.capacitors += 1,
            b'L' => s.inductors += 1,
            b'V' | b'I' => s.sources += 1,
            b'X' => s.subcircuits += 1,
            _ => {}
        }
    }
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn summarizes_basic_cir() {
        let cir = "* test\nV1 1 0 DC 5\nR1 1 2 220\nC1 2 0 1u\nX_U1 1 2 0 uno\n.end\n";
        let sum = summarize_spice(cir);
        assert_eq!(sum.sources, 1);
        assert_eq!(sum.resistors, 1);
        assert_eq!(sum.capacitors, 1);
        assert_eq!(sum.subcircuits, 1);
        assert!(sum.has_end);
    }
}
