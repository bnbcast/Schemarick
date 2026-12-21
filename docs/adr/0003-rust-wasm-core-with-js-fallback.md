# ADR 0003: Rust/WASM Simulation Core with JS Fallback

- **Status:** Accepted
- **Date:** 2026-12-20
- **Deciders:** Schemarick maintainers

## Context

Nodal analysis, DRC/ERC, and manufacturing writers are CPU-heavy and
correctness-critical. The app must still work when WASM fails to load or traps.

## Decision

`crates/sim-core` is a zero-dependency, no-panic Rust core compiled to WASM
(`wasm-pack`, `wasm-opt -Oz`). The TypeScript loader (`src/wasm/sim-core-loader.ts`)
initializes it in production and falls back to the pure-JS solver on any failure.
The WASM mode (`wasm` / `js-fallback` / `unknown`) is recorded in the diagnostic
context.

## Consequences

### Positive

- Memory-safe high-performance kernels shared across platforms.
- The JS fallback keeps the app usable and provides differential testing.
- `no-panic` lints (`unwrap_used`, `expect_used`) force explicit error handling.

### Negative / trade-offs

- Two implementations must stay behaviourally aligned (differential tests).
- WASM memory limits require caps and graceful failure.
- Shipping a binary artifact complicates the release archive (hash it).

### Follow-ups

- Keep the JS/WASM parity corpus green.
- Record the WASM binary hash in the release manifest.

## Alternatives considered

| Alternative | Why not |
|---|---|
| JS only | Too slow for large boards, no memory safety benefits |
| WASM only | Any trap or browser restriction would brick the app |
| Native backend | Requires a server; violates local-first |
