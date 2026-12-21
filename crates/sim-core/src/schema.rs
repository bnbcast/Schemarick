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

/// Current major version of the on-disk Schemarick project schema.
pub const SCHEMA_MAJOR: u64 = 3;

/// Reject project documents written by an incompatible future/past major schema.
pub fn check_schema_major(major: u64) -> Result<(), SchemaError> {
    if major == SCHEMA_MAJOR {
        Ok(())
    } else {
        Err(SchemaError {
            field: "schema.major".into(),
            message: format!("unsupported major version {major} (this build reads {SCHEMA_MAJOR})"),
        })
    }
}

/// Decode an unsigned LEB128 varint, returning the value and bytes consumed.
///
/// Rejects truncated input, more than ten bytes, and values wider than `u64`.
pub fn decode_varint(bytes: &[u8]) -> Result<(u64, usize), SchemaError> {
    let mut value = 0u64;
    let mut shift = 0u32;
    for (i, &b) in bytes.iter().enumerate() {
        if i >= 10 {
            return Err(SchemaError {
                field: "schema.varint".into(),
                message: "varint longer than 10 bytes".into(),
            });
        }
        let payload = u64::from(b & 0x7f);
        if shift == 63 && payload > 1 {
            return Err(SchemaError {
                field: "schema.varint".into(),
                message: "varint overflows u64".into(),
            });
        }
        value |= payload << shift;
        if b & 0x80 == 0 {
            return Ok((value, i + 1));
        }
        shift += 7;
    }
    Err(SchemaError {
        field: "schema.varint".into(),
        message: "truncated varint".into(),
    })
}

/// Validate a length-delimited UTF-8 field before it is used as an identifier.
pub fn decode_utf8(bytes: &[u8]) -> Result<&str, SchemaError> {
    std::str::from_utf8(bytes).map_err(|e| SchemaError {
        field: "schema.utf8".into(),
        message: format!("invalid UTF-8 at byte {}", e.valid_up_to()),
    })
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

    #[test]
    fn rejects_unknown_major_versions() {
        assert!(check_schema_major(SCHEMA_MAJOR).is_ok());
        assert!(check_schema_major(SCHEMA_MAJOR + 1).is_err());
        assert!(check_schema_major(0).is_err());
    }

    #[test]
    fn decodes_valid_varints() {
        assert_eq!(decode_varint(&[0x00]), Ok((0, 1)));
        assert_eq!(decode_varint(&[0x7f]), Ok((127, 1)));
        assert_eq!(decode_varint(&[0xac, 0x02]), Ok((300, 2)));
        let max = [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01];
        assert_eq!(decode_varint(&max), Ok((u64::MAX, 10)));
    }

    #[test]
    fn rejects_malformed_varints() {
        assert!(decode_varint(&[]).is_err(), "empty is truncated");
        assert!(decode_varint(&[0x80]).is_err(), "continuation without payload");
        let overflow = [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x02];
        assert!(decode_varint(&overflow).is_err(), "u64 overflow");
        let too_long = [0x80; 11];
        assert!(decode_varint(&too_long).is_err(), "more than 10 bytes");
    }

    #[test]
    fn utf8_fields_are_validated() {
        assert_eq!(decode_utf8("résistor".as_bytes()), Ok("résistor"));
        let err = decode_utf8(&[0x66, 0x80, 0x6f]).expect_err("invalid UTF-8 must be rejected");
        assert_eq!(err.field, "schema.utf8");
        assert!(err.message.contains("byte 1"));
    }
}
