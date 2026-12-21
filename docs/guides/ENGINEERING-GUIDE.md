# Engineering Guide

Covers part of hardening item **0987**. See `docs/adr/` for the decisions behind these rules.

## Language & build

- Native ESM + TypeScript everywhere in `src/`, `scripts/`, `tests/`.
- `import type` for type-only imports; `.ts`/`.tsx` extensions in relative imports
  (`allowImportingTsExtensions`).
- No enums or parameter properties in modules run by Node's type stripping.
- Zero runtime dependencies beyond React/React DOM. New dependencies need an ADR
  and a license review.

## Layering

```text
src/core (pure data/logic)
  -> src/wasm (solver loader + fallback)
    -> src/studio/domain (pure engineering helpers)
      -> src/studio/ui (React components)
```

Pure helpers must not import React/DOM. That is what makes them unit-testable in
Node.

## Robustness rules

1. Guard `NaN`, `Infinity`, negatives, empty arrays, and absurd sizes.
2. Cap allocations and loop counts (untrusted input is hostile).
3. Never trust imported JSON: validate shape, drop prototype keys, remap IDs.
4. Handle missing browser APIs gracefully (WebGL2, WebGPU, WebSerial, SAB,
   OffscreenCanvas, IndexedDB).
5. Errors are typed and reported: no silent `catch {}`; use
   `logEvent`/`reportError` from `src/studio/diagnostics.ts`.
6. Deterministic output: stable ordering and number formatting for exports.

## Security

- Block XSS in SVG/HTML generation; escape attributes.
- Block CSV formula injection (`escapeCsvCell`).
- Block zip-slip (`sanitizeZipEntryName`) and prototype pollution.
- Never log design content, net names, MPNs, or source code to telemetry.
- Run `npm run security:check -- --warn-inner-html`.

## Testing

- Node `node:test` + `assert/strict`, one suite per domain.
- Cover happy path, boundary, hostile input, and determinism.
- Rust: `cargo test` plus clippy `-D warnings -D clippy::unwrap_used -D clippy::expect_used`.

## Performance

- Simulation ticks must not trigger full React rerenders.
- Use spatial indexes and memoized selectors for large boards.
- Measure p50/p95/p99 with `recordLatency()`.

## Definition of done

Typecheck green, unit + smoke tests green, no new lint/security findings, docs
updated, and a regression test for every fix.
