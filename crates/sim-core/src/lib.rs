//! Typed resistive nodal solver and union-find net builder for Schemarick.
//!
//! Mirrors `src/core/logic.js:solveNodal` with:
//! - contiguous flat `Vec<f64>` storage (no array-of-arrays allocations),
//! - dead-net compression (only active non-fixed nets enter the dense matrix),
//! - explicit `Option<f64>` voltages so floating islands never silently turn into `NaN`.

#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used))]
#![deny(unsafe_op_in_unsafe_fn)]

/// Version of the WASM/C ABI surface. `src/wasm/sim-core-loader.ts` refuses a
/// module whose `abi_version_wasm()` does not return this exact value.
pub const ABI_VERSION: u32 = 1;

/// Dense Gaussian elimination allocates `n * n` f64 cells; above this many
/// unknowns callers should use the sparse solver in [`sparse`] instead.
pub const MAX_DENSE_NODES: usize = 4096;

pub mod ast;
pub mod autorouter;
pub mod batch_core;
pub mod bom;
pub mod bvh;
pub mod c_abi;
pub mod cancel;
pub mod catalog_bin;
pub mod clipper;
pub mod codegen;
pub mod crc;
pub mod crdt;
pub mod drc;
pub mod dxf;
pub mod erc;
pub mod error;
pub mod excellon;
pub mod fft;
pub mod fritzing;
pub mod geometry;
pub mod gerber;
pub mod ipc;
pub mod industrial;
pub mod kicad;
pub mod lz4;
pub mod math;
pub mod meander;
pub mod net_shove;
pub mod netlist;
pub mod newton;
pub mod noise;
pub mod pdf;
pub mod png;
pub mod protocol_analyzer;
pub mod protocols;
pub mod scheduler;
pub mod schema;
pub mod scope;
pub mod search;
pub mod sketch_lint;
pub mod sparse;
pub mod spice;
pub mod stl;
pub mod svg_sanitize;
pub mod thermal;
pub mod tokenizer;
pub mod typecheck;
pub mod vm;
pub mod zip;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Edge {
    pub a: usize,
    pub b: usize,
    pub ohms: f64,
}

/// Union-find (disjoint-set) with path compression and union by rank for netlist building.
#[derive(Debug, Clone)]
pub struct DisjointSet {
    parent: Vec<usize>,
    rank: Vec<u8>,
}

impl DisjointSet {
    pub fn new(len: usize) -> Self {
        Self {
            parent: (0..len).collect(),
            rank: vec![0; len],
        }
    }

    pub fn find(&mut self, mut x: usize) -> usize {
        while self.parent[x] != x {
            let p = self.parent[x];
            self.parent[x] = self.parent[p];
            x = p;
        }
        x
    }

    pub fn union(&mut self, a: usize, b: usize) -> usize {
        let mut ra = self.find(a);
        let mut rb = self.find(b);
        if ra == rb {
            return ra;
        }
        if self.rank[ra] < self.rank[rb] {
            std::mem::swap(&mut ra, &mut rb);
        }
        self.parent[rb] = ra;
        if self.rank[ra] == self.rank[rb] {
            self.rank[ra] = self.rank[ra].saturating_add(1);
        }
        ra
    }
}

/// Number of `f64` cells for an `n x n` dense matrix, or `None` when `n`
/// exceeds [`MAX_DENSE_NODES`] or the size computation would overflow.
fn dense_matrix_len(n: usize) -> Option<usize> {
    if n > MAX_DENSE_NODES {
        return None;
    }
    n.checked_mul(n)
}

/// Solve resistive nodal voltages for `n_count` nets.
///
/// - `edges`: resistive edges connecting nets `(a, b)` with resistance `ohms > 0`.
/// - `fixed`: slice of `(net_index, voltage)` fixed-rail constraints.
/// - Returns a `Vec<Option<f64>>` of length `n_count` (`None` = floating / unconnected).
pub fn solve_nodal(n_count: usize, edges: &[Edge], fixed: &[(usize, f64)]) -> Vec<Option<f64>> {
    let mut is_fixed = vec![false; n_count];
    let mut volts = vec![None; n_count];
    for &(k, v) in fixed {
        if k < n_count && v.is_finite() {
            is_fixed[k] = true;
            volts[k] = Some(v);
        }
    }

    // Dead-net compression: only nets touched by at least one valid non-self edge enter the matrix.
    let mut active = vec![false; n_count];
    for e in edges {
        if e.ohms > 0.0 && e.ohms.is_finite() && e.a != e.b && e.a < n_count && e.b < n_count {
            if !is_fixed[e.a] {
                active[e.a] = true;
            }
            if !is_fixed[e.b] {
                active[e.b] = true;
            }
        }
    }

    let mut idx = vec![usize::MAX; n_count];
    let mut n = 0usize;
    for i in 0..n_count {
        if !is_fixed[i] && active[i] {
            idx[i] = n;
            n += 1;
        }
    }
    if n == 0 {
        return volts;
    }
    // Never let a pathological net count drive an unbounded dense allocation:
    // fixed rails keep their voltage and everything else degrades to `None`.
    let Some(dense_len) = dense_matrix_len(n) else {
        return volts;
    };

    let mut a = vec![0.0f64; dense_len];
    let mut b = vec![0.0f64; n];

    for e in edges {
        if !e.ohms.is_finite() || e.ohms <= 0.0 || e.a == e.b || e.a >= n_count || e.b >= n_count
        {
            continue;
        }
        let g = 1.0 / e.ohms;
        let ia = idx[e.a];
        let ib = idx[e.b];
        if ia != usize::MAX {
            a[ia * n + ia] += g;
            if ib != usize::MAX {
                a[ia * n + ib] -= g;
            } else if let Some(vb) = volts[e.b] {
                b[ia] += g * vb;
            }
        }
        if ib != usize::MAX {
            a[ib * n + ib] += g;
            if ia != usize::MAX {
                a[ib * n + ia] -= g;
            } else if let Some(va) = volts[e.a] {
                b[ib] += g * va;
            }
        }
    }

    // Gaussian elimination with partial pivoting.
    for i in 0..n {
        let mut piv = i;
        let mut max = a[i * n + i].abs();
        for j in (i + 1)..n {
            let v = a[j * n + i].abs();
            if v > max {
                max = v;
                piv = j;
            }
        }
        if max < 1e-12 {
            continue; // floating node stays None
        }
        if piv != i {
            for k in i..n {
                a.swap(i * n + k, piv * n + k);
            }
            b.swap(i, piv);
        }
        let diag = a[i * n + i];
        for j in (i + 1)..n {
            let f = a[j * n + i] / diag;
            if f == 0.0 {
                continue;
            }
            for k in i..n {
                let sub = f * a[i * n + k];
                a[j * n + k] -= sub;
            }
            b[j] -= f * b[i];
        }
    }

    // Back-substitution preserving floating islands as None.
    let mut x = vec![None; n];
    for i in (0..n).rev() {
        let diag = a[i * n + i];
        if diag.abs() < 1e-12 {
            x[i] = None;
            continue;
        }
        let mut s = b[i];
        let mut floating = false;
        for j in (i + 1)..n {
            if a[i * n + j].abs() > 1e-15 {
                match x[j] {
                    None => floating = true,
                    Some(xj) => s -= a[i * n + j] * xj,
                }
            }
        }
        x[i] = if floating { None } else { Some(s / diag) };
    }

    for i in 0..n_count {
        if idx[i] != usize::MAX {
            volts[i] = x[idx[i]];
        }
    }
    volts
}

/// Flat typed-array WASM entrypoint (`f64::NAN` represents a floating/`null` net).
#[cfg(feature = "wasm")]
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn solve_nodal_wasm(
    n_count: usize,
    edge_a: &[u32],
    edge_b: &[u32],
    edge_ohms: &[f64],
    fixed_idx: &[u32],
    fixed_val: &[f64],
) -> Vec<f64> {
    solve_nodal_flat(n_count, edge_a, edge_b, edge_ohms, fixed_idx, fixed_val)
}

/// ABI version handshake consumed by `src/wasm/sim-core-loader.ts`.
#[cfg(feature = "wasm")]
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn abi_version_wasm() -> u32 {
    ABI_VERSION
}

/// Current WASM linear-memory size in bytes (0 on non-wasm targets).
/// The loader samples this around solver calls to track growth and leaks.
#[cfg(feature = "wasm")]
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn memory_bytes_wasm() -> usize {
    #[cfg(target_arch = "wasm32")]
    {
        core::arch::wasm32::memory_size::<0>().saturating_mul(65536)
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        0
    }
}

/// Length-validating body of [`solve_nodal_wasm`], kept feature-independent so
/// mismatched and zero-length buffers can be unit-tested on native targets.
#[cfg_attr(not(feature = "wasm"), allow(dead_code))]
fn solve_nodal_flat(
    n_count: usize,
    edge_a: &[u32],
    edge_b: &[u32],
    edge_ohms: &[f64],
    fixed_idx: &[u32],
    fixed_val: &[f64],
) -> Vec<f64> {
    // Zip truncates to the shortest buffer: mismatched typed arrays never index
    // out of bounds.
    let edges: Vec<Edge> = edge_a
        .iter()
        .zip(edge_b)
        .zip(edge_ohms)
        .map(|((&a, &b), &ohms)| Edge { a: a as usize, b: b as usize, ohms })
        .collect();
    let fixed: Vec<(usize, f64)> =
        fixed_idx.iter().zip(fixed_val).map(|(&k, &v)| (k as usize, v)).collect();
    solve_nodal(n_count, &edges, &fixed)
        .into_iter()
        .map(|v| v.unwrap_or(f64::NAN))
        .collect()
}

/// JSON-encoded static lint diagnostics for Arduino/C++ sketch source.
#[cfg(feature = "wasm")]
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn lint_sketch_wasm(source: &str) -> String {
    sketch_lint::issues_to_json(&sketch_lint::lint_sketch(source))
}

/// JSON-encoded Electrical Rules Check findings from compact net arrays.
#[cfg(feature = "wasm")]
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn run_erc_wasm(rail_nets: &[u32], gnd_nets: &[u32], net_pin_counts: &[u32]) -> String {
    netlist::erc_to_json(&netlist::run_erc(rail_nets, gnd_nets, net_pin_counts))
}

/// Flat `[x0, y0, x1, y1, x2, y2, x3, y3]` orthogonal Manhattan wire route.
#[cfg(feature = "wasm")]
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn route_manhattan_wasm(ax: i32, ay: i32, bx: i32, by: i32, lane_offset: i32) -> Vec<i32> {
    let pts = netlist::route_manhattan(
        netlist::Point { x: ax, y: ay },
        netlist::Point { x: bx, y: by },
        lane_offset,
    );
    vec![pts[0].x, pts[0].y, pts[1].x, pts[1].y, pts[2].x, pts[2].y, pts[3].x, pts[3].y]
}

/// JSON-encoded DRC findings from flat `[x, y, w, h, ...]` footprint rectangles.
#[cfg(feature = "wasm")]
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn check_drc_wasm(rects_flat: &[i32], min_clearance: i32) -> String {
    let mut rects = Vec::with_capacity(rects_flat.len() / 4);
    for chunk in rects_flat.chunks_exact(4) {
        rects.push(netlist::Rect {
            x: chunk[0],
            y: chunk[1],
            w: chunk[2],
            h: chunk[3],
        });
    }
    netlist::erc_to_json(&netlist::check_drc_footprints(&rects, min_clearance))
}

/// JSON BOM array → RFC 4180 CSV export accelerated in Rust/WASM.
#[cfg(feature = "wasm")]
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn export_bom_csv_wasm(items_json: &str) -> String {
    bom::bom_json_to_csv(items_json)
}

/// Newline-delimited part names searched in Rust/WASM, returning ranked indices.
#[cfg(feature = "wasm")]
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn search_parts_wasm(query: &str, names_newline: &str, limit: usize) -> Vec<u32> {
    let names: Vec<&str> = names_newline.lines().collect();
    search::search_indices(query, &names, limit)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn approx(a: Option<f64>, expected: f64, eps: f64) {
        let v = a.expect("expected finite voltage, got None");
        assert!((v - expected).abs() <= eps, "{v} !~= {expected}");
    }

    #[test]
    fn nodal_divider_10v_1k_1k() {
        let edges = [
            Edge { a: 0, b: 1, ohms: 1000.0 },
            Edge { a: 1, b: 2, ohms: 1000.0 },
        ];
        let volts = solve_nodal(3, &edges, &[(0, 10.0), (2, 0.0)]);
        approx(volts[0], 10.0, 1e-12);
        approx(volts[1], 5.0, 1e-9);
        approx(volts[2], 0.0, 1e-12);
    }

    #[test]
    fn nodal_floating_net_stays_none() {
        let volts = solve_nodal(2, &[], &[(0, 5.0)]);
        approx(volts[0], 5.0, 1e-12);
        assert_eq!(volts[1], None);
    }

    #[test]
    fn nodal_loaded_divider_12v() {
        let edges = [
            Edge { a: 0, b: 1, ohms: 10_000.0 },
            Edge { a: 1, b: 2, ohms: 5_000.0 },
        ];
        let volts = solve_nodal(3, &edges, &[(0, 12.0), (2, 0.0)]);
        approx(volts[1], 4.0, 1e-9);
    }

    #[test]
    fn nodal_dead_net_compression_and_floating_island() {
        let base_edges = [
            Edge { a: 0, b: 2, ohms: 1000.0 },
            Edge { a: 2, b: 1, ohms: 1000.0 },
        ];
        let fixed = [(0, 5.0), (1, 0.0)];
        let small = solve_nodal(3, &base_edges, &fixed);
        approx(small[2], 2.5, 1e-9);

        let mut padded_edges = base_edges.to_vec();
        padded_edges.push(Edge { a: 5, b: 6, ohms: 100.0 });
        let padded = solve_nodal(380, &padded_edges, &fixed);
        assert_eq!(padded.len(), 380);
        approx(padded[2], 2.5, 1e-9);
        assert_eq!(padded[3], None, "isolated net floats");
        assert_eq!(padded[5], None, "disconnected island floats");
        assert_eq!(padded[6], None, "disconnected island floats");
    }

    #[test]
    fn disjoint_set_merges_and_compresses() {
        let mut ds = DisjointSet::new(6);
        ds.union(0, 1);
        ds.union(1, 2);
        ds.union(3, 4);
        assert_eq!(ds.find(0), ds.find(2));
        assert_eq!(ds.find(3), ds.find(4));
        assert_ne!(ds.find(0), ds.find(3));
        assert_ne!(ds.find(5), ds.find(0));
    }

    #[test]
    fn dense_matrix_len_is_checked_and_capped() {
        assert_eq!(dense_matrix_len(0), Some(0));
        assert_eq!(dense_matrix_len(3), Some(9));
        assert_eq!(dense_matrix_len(MAX_DENSE_NODES), Some(MAX_DENSE_NODES * MAX_DENSE_NODES));
        assert_eq!(dense_matrix_len(MAX_DENSE_NODES + 1), None);
        assert_eq!(dense_matrix_len(usize::MAX), None);
    }

    #[test]
    fn oversized_network_degrades_to_floating_instead_of_allocating() {
        let n = MAX_DENSE_NODES + 2;
        let edges: Vec<Edge> =
            (0..n - 1).map(|i| Edge { a: i, b: i + 1, ohms: 1000.0 }).collect();
        let volts = solve_nodal(n, &edges, &[(0, 5.0)]);
        assert_eq!(volts.len(), n);
        approx(volts[0], 5.0, 0.0);
        assert!(volts.iter().skip(1).all(|v| v.is_none()), "unsolved nets stay floating instead of OOMing");
    }

    #[test]
    fn flat_wasm_entrypoint_validates_buffer_lengths() {
        // Zero-length buffers are accepted and produce an empty result.
        assert!(solve_nodal_flat(0, &[], &[], &[], &[], &[]).is_empty());
        // Mismatched typed arrays are truncated to the shortest length.
        let flat = solve_nodal_flat(3, &[0, 1], &[1], &[1000.0, 1000.0], &[0], &[10.0, 0.0]);
        assert_eq!(flat.len(), 3);
        assert!((flat[0] - 10.0).abs() < 1e-12);
        assert!(flat[2].is_nan());
        // Out-of-range net indices are ignored rather than panicking.
        let flat = solve_nodal_flat(1, &[0], &[99], &[1000.0], &[7], &[1.0]);
        assert_eq!(flat.len(), 1);
        assert!(flat[0].is_nan());
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn ten_thousand_repeated_solves_stay_consistent() {
        // Mirrors the repeated JS↔WASM call soak: no accumulating state, no
        // drift between runs (actual linear-memory accounting needs the wasm
        // runtime and lives in the loader).
        let edges = [Edge { a: 0, b: 1, ohms: 1000.0 }, Edge { a: 1, b: 2, ohms: 500.0 }];
        let fixed = [(0, 12.0), (2, 0.0)];
        let expected = solve_nodal(3, &edges, &fixed);
        for _ in 0..10_000 {
            assert_eq!(solve_nodal(3, &edges, &fixed), expected);
        }
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn concurrent_solver_instances_share_no_state() {
        use std::sync::Arc;
        let shared = Arc::new(sparse::CsrMatrix::from_triplets(
            2,
            &[(0, 0, 2.0), (0, 1, -1.0), (1, 0, -1.0), (1, 1, 2.0)],
        ));
        let handles: Vec<_> = (0..4)
            .map(|k| {
                let m = Arc::clone(&shared);
                std::thread::spawn(move || {
                    let edges = [Edge { a: 0, b: 1, ohms: 1000.0 + k as f64 }];
                    let volts = solve_nodal(2, &edges, &[(0, 10.0), (1, 0.0)]);
                    let cg = sparse::solve_cg(&m, &[10.0, 0.0], 1e-9, 32);
                    (volts[1], cg[0])
                })
            })
            .collect();
        for handle in handles {
            let (v, cg) = handle.join().expect("worker thread must not panic");
            assert!(v.is_some());
            assert!((cg - 20.0 / 3.0).abs() < 1e-6);
        }
    }
}
