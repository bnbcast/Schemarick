//! Structured, machine-readable error type shared with the TypeScript loader.
//!
//! Every variant maps to a stable `SIM_CORE_*` code string. The TypeScript side
//! (`src/wasm/sim-core-loader.ts`) mirrors these codes verbatim, so the two
//! languages can never drift into different error taxonomies.

use std::fmt;

/// Failure modes of the simulation core.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SimCoreError {
    /// A caller supplied a value outside of its documented contract.
    InvalidArgument(&'static str),
    /// An input buffer ended before a complete record could be read.
    BufferTooShort { needed: usize, got: usize },
    /// A binary container did not start with the expected magic bytes.
    BadMagic { expected: [u8; 4], got: [u8; 4] },
    /// A binary container declared a version this build cannot decode.
    UnsupportedVersion { found: u8, supported: u8 },
    /// A checksum embedded in the input does not match its payload.
    ChecksumMismatch { expected: u32, actual: u32 },
    /// A length header exceeds the hard allocation cap.
    AllocationLimit { requested: usize, limit: usize },
    /// The operation was cancelled cooperatively before completion.
    Cancelled,
    /// A numeric kernel failed to converge or produced a non-finite result.
    NumericalFailure(&'static str),
}

impl SimCoreError {
    /// Stable machine-readable code, identical on the TypeScript side.
    pub fn code(&self) -> &'static str {
        match self {
            Self::InvalidArgument(_) => "SIM_CORE_INVALID_ARGUMENT",
            Self::BufferTooShort { .. } => "SIM_CORE_BUFFER_TOO_SHORT",
            Self::BadMagic { .. } => "SIM_CORE_BAD_MAGIC",
            Self::UnsupportedVersion { .. } => "SIM_CORE_UNSUPPORTED_VERSION",
            Self::ChecksumMismatch { .. } => "SIM_CORE_CHECKSUM_MISMATCH",
            Self::AllocationLimit { .. } => "SIM_CORE_ALLOCATION_LIMIT",
            Self::Cancelled => "SIM_CORE_CANCELLED",
            Self::NumericalFailure(_) => "SIM_CORE_NUMERICAL_FAILURE",
        }
    }
}

impl fmt::Display for SimCoreError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidArgument(field) => write!(f, "invalid argument: {field}"),
            Self::BufferTooShort { needed, got } => {
                write!(f, "buffer too short: needed {needed} bytes, got {got}")
            }
            Self::BadMagic { expected, got } => {
                write!(f, "bad magic: expected {expected:?}, got {got:?}")
            }
            Self::UnsupportedVersion { found, supported } => {
                write!(f, "unsupported version {found} (this build supports {supported})")
            }
            Self::ChecksumMismatch { expected, actual } => {
                write!(f, "checksum mismatch: expected {expected:#010x}, got {actual:#010x}")
            }
            Self::AllocationLimit { requested, limit } => {
                write!(f, "allocation of {requested} exceeds limit {limit}")
            }
            Self::Cancelled => write!(f, "operation cancelled"),
            Self::NumericalFailure(detail) => write!(f, "numerical failure: {detail}"),
        }
    }
}

impl std::error::Error for SimCoreError {}

/// All codes emitted by [`SimCoreError::code`], for parity checks with TypeScript.
pub const ERROR_CODES: &[&str] = &[
    "SIM_CORE_INVALID_ARGUMENT",
    "SIM_CORE_BUFFER_TOO_SHORT",
    "SIM_CORE_BAD_MAGIC",
    "SIM_CORE_UNSUPPORTED_VERSION",
    "SIM_CORE_CHECKSUM_MISMATCH",
    "SIM_CORE_ALLOCATION_LIMIT",
    "SIM_CORE_CANCELLED",
    "SIM_CORE_NUMERICAL_FAILURE",
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_variant_has_a_unique_stable_code() {
        let variants = [
            SimCoreError::InvalidArgument("x"),
            SimCoreError::BufferTooShort { needed: 4, got: 2 },
            SimCoreError::BadMagic { expected: *b"SCHB", got: *b"XXXX" },
            SimCoreError::UnsupportedVersion { found: 9, supported: 1 },
            SimCoreError::ChecksumMismatch { expected: 1, actual: 2 },
            SimCoreError::AllocationLimit { requested: 10, limit: 5 },
            SimCoreError::Cancelled,
            SimCoreError::NumericalFailure("singular"),
        ];
        assert_eq!(variants.len(), ERROR_CODES.len());
        for (v, code) in variants.iter().zip(ERROR_CODES) {
            assert_eq!(v.code(), *code);
            assert!(code.starts_with("SIM_CORE_"));
        }
        let mut unique = std::collections::BTreeSet::new();
        for code in ERROR_CODES {
            assert!(unique.insert(*code), "duplicate error code {code}");
        }
    }

    #[test]
    fn display_never_panics_on_extremes() {
        let e = SimCoreError::AllocationLimit { requested: usize::MAX, limit: 0 };
        assert!(e.to_string().contains(&usize::MAX.to_string()));
    }
}
