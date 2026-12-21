//! C ABI surface declared in `include/schemarick_sim_core.h`.
//!
//! # Memory ownership
//!
//! Every pointer accepted here is caller-owned. The functions only read from
//! input buffers and only write to output buffers, never retain a pointer, and
//! never free anything. Output buffers must be valid for `net_count` writes.
//!
//! # Panic policy
//!
//! Arguments are validated before any memory is touched, and no panicking
//! operation is reachable with validated input. In `panic = "abort"` builds
//! (the WASM default) a panic aborts the module; callers should treat an abort
//! as a contract violation. The WASM entry points in `lib.rs` are panic-free by
//! the crate-level `clippy::unwrap_used`/`expect_used` denials.

use crate::Edge;

/// Success.
pub const SCH_OK: i32 = 0;
/// A required pointer was null or misaligned.
pub const SCH_ERR_POINTER: i32 = -1;
/// A count exceeded [`MAX_ABI_NETS`] or another documented range.
pub const SCH_ERR_RANGE: i32 = -2;

/// Hard cap on every element count accepted across the C ABI (prevents
/// `usize::MAX`-style length bombs from reaching slice construction).
pub const MAX_ABI_NETS: usize = 1_000_000;

/// Symbols that must be declared in `include/schemarick_sim_core.h`.
/// Kept next to the definitions so the header-sync test cannot drift.
pub const EXPORTED_C_SYMBOLS: &[&str] = &["sch_solve_nodal_f64", "sch_crc32"];

fn readable<T>(ptr: *const T, len: usize) -> bool {
    len == 0 || (!ptr.is_null() && (ptr as usize).is_multiple_of(std::mem::align_of::<T>()))
}

fn writable<T>(ptr: *mut T, len: usize) -> bool {
    len == 0 || (!ptr.is_null() && (ptr as usize).is_multiple_of(std::mem::align_of::<T>()))
}

/// Build a slice from a validated pointer, using a static empty slice for
/// zero lengths so a null pointer is never passed to `from_raw_parts`.
///
/// # Safety
///
/// `ptr` must point to `len` readable elements when `len > 0`.
unsafe fn slice_or_empty<'a, T>(ptr: *const T, len: usize) -> &'a [T] {
    if len == 0 {
        &[]
    } else {
        // SAFETY: the caller guarantees `len` readable, aligned elements.
        unsafe { std::slice::from_raw_parts(ptr, len) }
    }
}

/// Solve a resistive nodal network (returns 0 on success).
///
/// Writes `net_count` voltages to `out_volts` (`NaN` for floating nets) and the
/// matching validity flags to `out_valid` (`1` = solved, `0` = floating).
///
/// # Safety
///
/// `edge_a`, `edge_b`, `edge_ohms` must each point to `edge_count` readable,
/// properly aligned elements (or be null when `edge_count == 0`).
/// `fixed_nets`, `fixed_volts` must each point to `fixed_count` readable,
/// aligned elements (or be null when `fixed_count == 0`).
/// `out_volts` and `out_valid` must point to `net_count` writable elements.
#[no_mangle]
#[allow(clippy::too_many_arguments)] // the arity is fixed by the published C header
pub unsafe extern "C" fn sch_solve_nodal_f64(
    net_count: usize,
    edge_a: *const u32,
    edge_b: *const u32,
    edge_ohms: *const f64,
    edge_count: usize,
    fixed_nets: *const u32,
    fixed_volts: *const f64,
    fixed_count: usize,
    out_volts: *mut f64,
    out_valid: *mut u8,
) -> i32 {
    if net_count > MAX_ABI_NETS || edge_count > MAX_ABI_NETS || fixed_count > MAX_ABI_NETS {
        return SCH_ERR_RANGE;
    }
    if !readable(edge_a, edge_count)
        || !readable(edge_b, edge_count)
        || !readable(edge_ohms, edge_count)
        || !readable(fixed_nets, fixed_count)
        || !readable(fixed_volts, fixed_count)
        || !writable(out_volts, net_count)
        || !writable(out_valid, net_count)
    {
        return SCH_ERR_POINTER;
    }

    // SAFETY: each pointer was checked for null/alignment above and the caller
    // contract guarantees the element counts are readable/writable; the counts
    // are capped so the slices stay far below isize::MAX.
    let (ea, eb, eo, fnets, fvolts) = unsafe {
        (
            slice_or_empty(edge_a, edge_count),
            slice_or_empty(edge_b, edge_count),
            slice_or_empty(edge_ohms, edge_count),
            slice_or_empty(fixed_nets, fixed_count),
            slice_or_empty(fixed_volts, fixed_count),
        )
    };

    let edges: Vec<Edge> = ea
        .iter()
        .zip(eb)
        .zip(eo)
        .map(|((&a, &b), &ohms)| Edge { a: a as usize, b: b as usize, ohms })
        .collect();
    let fixed: Vec<(usize, f64)> =
        fnets.iter().zip(fvolts).map(|(&k, &v)| (k as usize, v)).collect();

    let volts = crate::solve_nodal(net_count, &edges, &fixed);
    for (i, v) in volts.iter().enumerate() {
        // SAFETY: out_volts/out_valid were validated for net_count writes and
        // `i < volts.len() == net_count`.
        unsafe {
            *out_volts.add(i) = v.unwrap_or(f64::NAN);
            *out_valid.add(i) = if v.is_some() { 1 } else { 0 };
        }
    }
    SCH_OK
}

/// Compute IEEE 802.3 CRC-32 checksum (returns 0 for a null `data` pointer).
///
/// # Safety
///
/// `data` must point to `len` readable bytes, or be null when `len == 0`.
#[no_mangle]
pub unsafe extern "C" fn sch_crc32(data: *const u8, len: usize) -> u32 {
    if len > isize::MAX as usize || !readable(data, len) {
        return 0;
    }
    if len == 0 {
        return crate::crc::crc32(&[]);
    }
    // SAFETY: `data` is non-null and aligned for u8 when len > 0 (checked), and
    // the caller guarantees `len` readable bytes; `len <= isize::MAX`.
    let bytes = unsafe { std::slice::from_raw_parts(data, len) };
    crate::crc::crc32(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn header_declares_exactly_the_exported_symbols() {
        const HEADER: &str = include_str!("../include/schemarick_sim_core.h");
        let declared: Vec<&str> = HEADER
            .match_indices("sch_")
            .map(|(i, _)| {
                HEADER[i..]
                    .split(|c: char| !(c.is_ascii_alphanumeric() || c == '_'))
                    .next()
                    .unwrap_or("")
            })
            .filter(|s| !s.is_empty())
            .collect();
        for symbol in EXPORTED_C_SYMBOLS {
            assert_eq!(
                declared.iter().filter(|d| *d == symbol).count(),
                1,
                "header must declare {symbol} exactly once; declared: {declared:?}"
            );
        }
        for symbol in &declared {
            assert!(
                EXPORTED_C_SYMBOLS.contains(symbol),
                "header declares {symbol} but no Rust export maintains it"
            );
        }
    }

    #[test]
    fn crc_matches_ieee_vector_and_empty_input() {
        let bytes = b"123456789";
        // SAFETY: valid slice pointer/length.
        assert_eq!(unsafe { sch_crc32(bytes.as_ptr(), bytes.len()) }, 0xcbf4_3926);
        // SAFETY: null is allowed when len == 0.
        assert_eq!(unsafe { sch_crc32(std::ptr::null(), 0) }, 0);
    }

    #[test]
    fn solve_writes_voltages_and_validity_flags() {
        let a = [0u32, 1];
        let b = [1u32, 2];
        let ohms = [1000.0f64, 1000.0];
        let fixed_nets = [0u32, 2];
        let fixed_volts = [10.0f64, 0.0];
        let mut volts = [0.0f64; 3];
        let mut valid = [0u8; 3];
        // SAFETY: all pointers are valid for their declared lengths.
        let rc = unsafe {
            sch_solve_nodal_f64(
                3,
                a.as_ptr(),
                b.as_ptr(),
                ohms.as_ptr(),
                a.len(),
                fixed_nets.as_ptr(),
                fixed_volts.as_ptr(),
                fixed_nets.len(),
                volts.as_mut_ptr(),
                valid.as_mut_ptr(),
            )
        };
        assert_eq!(rc, SCH_OK);
        assert!((volts[1] - 5.0).abs() < 1e-9);
        assert_eq!(valid, [1, 1, 1]);
    }

    #[test]
    fn null_and_misaligned_pointers_are_rejected() {
        let mut volts = [0.0f64; 1];
        let mut valid = [0u8; 1];
        // SAFETY: null pointers are explicitly allowed to be passed; the function
        // must reject them before dereferencing.
        let rc = unsafe {
            sch_solve_nodal_f64(
                1,
                std::ptr::null(),
                std::ptr::null(),
                std::ptr::null(),
                0,
                std::ptr::null(),
                std::ptr::null(),
                0,
                volts.as_mut_ptr(),
                valid.as_mut_ptr(),
            )
        };
        assert_eq!(rc, SCH_OK, "zero-length edge/fixed arrays may be null");

        let raw = [0u8; 32];
        // SAFETY: the pointer is inside a live array; misalignment is the point.
        let misaligned = unsafe { raw.as_ptr().add(1) } as *const f64;
        // SAFETY: null out pointer case.
        let rc = unsafe {
            sch_solve_nodal_f64(1, std::ptr::null(), std::ptr::null(), misaligned, 1, std::ptr::null(), std::ptr::null(), 0, volts.as_mut_ptr(), valid.as_mut_ptr())
        };
        assert_eq!(rc, SCH_ERR_POINTER);

        // SAFETY: null output buffer is rejected before writes.
        let rc = unsafe {
            sch_solve_nodal_f64(1, std::ptr::null(), std::ptr::null(), std::ptr::null(), 0, std::ptr::null(), std::ptr::null(), 0, std::ptr::null_mut(), valid.as_mut_ptr())
        };
        assert_eq!(rc, SCH_ERR_POINTER);
    }

    #[test]
    fn oversized_counts_are_rejected() {
        let mut volts = [0.0f64; 1];
        let mut valid = [0u8; 1];
        // SAFETY: the range check must fire before any pointer is used.
        let rc = unsafe {
            sch_solve_nodal_f64(
                MAX_ABI_NETS + 1,
                std::ptr::null(),
                std::ptr::null(),
                std::ptr::null(),
                0,
                std::ptr::null(),
                std::ptr::null(),
                0,
                volts.as_mut_ptr(),
                valid.as_mut_ptr(),
            )
        };
        assert_eq!(rc, SCH_ERR_RANGE);
    }
}
