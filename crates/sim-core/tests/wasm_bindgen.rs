//! wasm32-unknown-unknown integration tests (hardening 0884).
//!
//! Run with `wasm-pack test --node crates/sim-core`. Threaded tests are gated
//! out on wasm (no std threads); this file re-checks the solver and encoders
//! single-threaded on the real wasm target.

#![cfg(target_arch = "wasm32")]

use wasm_bindgen_test::*;

// Node.js is the default wasm-bindgen-test runner, so no configure macro is needed.

use schemarick_sim_core::{solve_nodal, DisjointSet, Edge};

#[wasm_bindgen_test]
fn nodal_divider_matches_native_expectation() {
    let edges = [Edge { a: 0, b: 1, ohms: 1000.0 }, Edge { a: 1, b: 2, ohms: 1000.0 }];
    let volts = solve_nodal(3, &edges, &[(0, 10.0), (2, 0.0)]);
    let mid = volts[1].expect("midpoint solved");
    assert!((mid - 5.0).abs() < 1e-9, "expected 5 V, got {mid}");
    assert_eq!(volts[2], Some(0.0));
}

#[wasm_bindgen_test]
fn disjoint_set_merges_and_compresses() {
    let mut ds = DisjointSet::new(6);
    ds.union(0, 1);
    ds.union(1, 2);
    ds.union(3, 4);
    assert_eq!(ds.find(0), ds.find(2));
    assert_eq!(ds.find(3), ds.find(4));
    assert_ne!(ds.find(0), ds.find(3));
}

#[wasm_bindgen_test]
fn lz4_roundtrip_inside_wasm() {
    let data: Vec<u8> = (0..512u32).map(|i| (i.wrapping_mul(31) % 251) as u8).collect();
    let compressed = schemarick_sim_core::lz4::compress_block(&data);
    let restored = schemarick_sim_core::lz4::decompress_block(&compressed, data.len()).expect("roundtrip decompresses");
    assert_eq!(restored, data);
}

#[wasm_bindgen_test]
fn crc32_check_vector_inside_wasm() {
    assert_eq!(schemarick_sim_core::crc::crc32(b"123456789"), 0xcbf4_3926);
}

#[wasm_bindgen_test]
fn cancellation_handle_cancels_autorouter_and_resets() {
    use schemarick_sim_core::cancel::CancellationHandle;
    let handle = CancellationHandle::new();
    let blocked = vec![0u8; 64 * 64];
    handle.cancel();
    assert!(handle.is_cancelled());
    assert!(handle.route_astar_cancellable(64, 64, &blocked, 0, 0, 63, 63).is_empty());

    handle.reset();
    assert!(!handle.is_cancelled());
    let path = handle.route_astar_cancellable(4, 4, &vec![0u8; 16], 0, 0, 3, 3);
    assert_eq!(path.len(), 7 * 2);
    assert_eq!(path.first().copied(), Some(0));
    assert_eq!(path.last().copied(), Some(3));
    assert!(handle.route_astar_cancellable(4, 4, &vec![1u8; 16], 0, 0, 3, 3).is_empty());
}

#[wasm_bindgen_test]
fn memory_bytes_wasm_reports_whole_pages() {
    let bytes = schemarick_sim_core::memory_bytes_wasm();
    assert!(bytes >= 65536, "expected at least one wasm page, got {bytes}");
    assert_eq!(bytes % 65536, 0);
}
