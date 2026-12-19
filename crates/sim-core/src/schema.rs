//! Zero-dependency schema validation helpers for imported Schemarick circuit files.

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SchemaError {
    pub field: String,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq)]
pub struct CircuitPartSpec<'a> {
    pub id: &'a str,
    pub slug: &'a str,
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, PartialEq)]
pub struct CircuitWireSpec<'a> {
    pub inst_a: Option<&'a str>,
    pub inst_b: Option<&'a str>,
}

/// Validate imported circuit parts and wire endpoint references (IDs unique, finite coords, valid refs).
pub fn validate_circuit(
    parts: &[CircuitPartSpec<'_>],
    wires: &[CircuitWireSpec<'_>],
) -> Vec<SchemaError> {
    use std::collections::BTreeSet;

    let mut errs = Vec::new();
    let mut ids = BTreeSet::new();

    for p in parts {
        if p.id.trim().is_empty() {
            errs.push(SchemaError { field: "parts.id".into(), message: "empty part id".into() });
        } else if !ids.insert(p.id) {
            errs.push(SchemaError { field: p.id.into(), message: "duplicate part id".into() });
        }
        if p.slug.trim().is_empty() {
            errs.push(SchemaError { field: format!("{}.slug", p.id), message: "empty component slug".into() });
        }
        if !p.x.is_finite() || !p.y.is_finite() {
            errs.push(SchemaError { field: format!("{}.pos", p.id), message: "non-finite coordinates".into() });
        }
    }

    for (idx, w) in wires.iter().enumerate() {
        if let Some(a) = w.inst_a {
            if !ids.contains(a) {
                errs.push(SchemaError {
                    field: format!("wires[{idx}].a"),
                    message: format!("unknown part id `{a}`"),
                });
            }
        }
        if let Some(b) = w.inst_b {
            if !ids.contains(b) {
                errs.push(SchemaError {
                    field: format!("wires[{idx}].b"),
                    message: format!("unknown part id `{b}`"),
                });
            }
        }
    }
    errs
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_unique_ids_and_wire_refs() {
        let parts = [
            CircuitPartSpec { id: "u1", slug: "arduino-uno", x: 100.0, y: 120.0 },
            CircuitPartSpec { id: "r1", slug: "resistor", x: 260.0, y: 120.0 },
        ];
        let ok = [CircuitWireSpec { inst_a: Some("u1"), inst_b: Some("r1") }];
        assert!(validate_circuit(&parts, &ok).is_empty());

        let bad = [CircuitWireSpec { inst_a: Some("u1"), inst_b: Some("missing") }];
        assert_eq!(validate_circuit(&parts, &bad).len(), 1);
    }
}
