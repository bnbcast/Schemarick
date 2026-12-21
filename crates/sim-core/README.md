# schemarick-sim-core

Typed Rust/WASM simulation kernels for Schemarick Studio: nodal solver, DRC/ERC,
interop formatters, parsers, CRDT, and the supporting math/DSP helpers.

The crate is `#![no_std]`-free (it uses `std`), has a single optional dependency
(`wasm-bindgen` behind the `wasm` feature), and is built for both native tests and
`wasm32-unknown-unknown`.

## Public ABI contract

There are two ABI surfaces:

1. **WASM (wasm-bindgen)** - the `*_wasm` functions in `src/lib.rs`, typed on the
   TypeScript side by the generated block in `src/types/schemarick.d.ts`
   (`scripts/gen-wasm-bindings.ts`). `ABI_VERSION` (`lib.rs`) is exported as
   `abi_version_wasm()`; `src/wasm/sim-core-loader.ts` refuses a module whose
   version does not match.
2. **C ABI** - `src/c_abi.rs`, mirrored by `include/schemarick_sim_core.h`:
   - `sch_solve_nodal_f64(...) -> int32_t`
   - `sch_crc32(data, len) -> uint32_t`

   Return codes: `0` (`SCH_OK`), `-1` (`SCH_ERR_POINTER`: null/misaligned
   pointer), `-2` (`SCH_ERR_RANGE`: count above `MAX_ABI_NETS`).

### Memory ownership

All pointers crossing the C ABI are **caller-owned**. The functions only read
input buffers and write output buffers; they never retain a pointer, never free
anything, and never allocate on behalf of the caller. `out_volts` and
`out_valid` must be valid for `net_count` writes. Zero-length input arrays may be
null; anything else must be non-null and correctly aligned.

### Panic policy

- Library code contains no `.unwrap()`/`.expect()`: the crate denies
  `clippy::unwrap_used` and `clippy::expect_used` outside tests.
- C ABI entry points validate every pointer and count before touching memory.
- WASM builds use `panic = "abort"` (the platform default), so a panic aborts the
  module; the JS loader catches the trap, counts it, and falls back to the pure-JS
  solver after `MAX_WASM_FAULTS`. There is no unwinding across the ABI.

### Unsafe code

The library is written in safe Rust; the only `unsafe` is the C ABI boundary in
`src/c_abi.rs`, where every block is preceded by a `// SAFETY:` comment stating
the pointer/length invariant it relies on. `#![deny(unsafe_op_in_unsafe_fn)]`
forces explicit `unsafe` blocks inside `unsafe fn`s.

## Error codes

`src/error.rs` defines `SimCoreError` with stable `SIM_CORE_*` codes
(`INVALID_ARGUMENT`, `BUFFER_TOO_SHORT`, `BAD_MAGIC`, `UNSUPPORTED_VERSION`,
`CHECKSUM_MISMATCH`, `ALLOCATION_LIMIT`, `CANCELLED`, `NUMERICAL_FAILURE`).
The same strings are mirrored in `src/wasm/sim-core-loader.ts`.

## Determinism & numeric policy

- No `Date.now()`, `rand`, or thread-based nondeterminism in kernels; the
  seedable `noise::SplitMix64` covers reproducible sampling.
- NaN/Inf inputs are either rejected (`newton`, `fft` spectra, meander) or
  mapped to a documented neutral value (`noise`, `math::map_range`); nothing
  silently turns a valid input into NaN.
- Dense Gaussian elimination is capped at `MAX_DENSE_NODES` (4096) to bound
  WASM memory; use `sparse` for larger networks.
- Test/dev profiles enable `overflow-checks`; the only intentional wrapping
  arithmetic is hash mixing in `noise::hash4` (documented).

## Building & testing

CI (`.github/workflows/rust-sim-core.yml`) is the source of truth:

```sh
cargo test --manifest-path crates/sim-core/Cargo.toml
cargo clippy --manifest-path crates/sim-core/Cargo.toml --lib -- -D warnings
cargo check --manifest-path crates/sim-core/Cargo.toml --target wasm32-unknown-unknown --features wasm
cargo deny --manifest-path crates/sim-core/Cargo.toml check
cargo miri test --manifest-path crates/sim-core/Cargo.toml --lib   # nightly
```

There is no local Rust toolchain in every development environment; the workflows
above run on GitHub Actions.
