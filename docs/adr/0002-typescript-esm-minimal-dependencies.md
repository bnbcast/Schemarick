# ADR 0002: TypeScript ESM with Minimal Runtime Dependencies

- **Status:** Accepted
- **Date:** 2026-12-20
- **Deciders:** Schemarick maintainers

## Context

The app started as vanilla JS with UMD core libraries. Long-term maintenance,
strictness, and supply-chain safety matter more than convenience.

## Decision

All of `src/`, `scripts/`, and `tests/` is native ESM TypeScript. Runtime
dependencies are limited to React and React DOM; everything else is dev
tooling. Modules must be strippable by Node (`--experimental-strip-types`): no
enums, no parameter properties, no namespaces in tested modules.

## Consequences

### Positive

- One language across app, scripts, and tests.
- Strict mode catches null/undefined and shape errors.
- Tiny dependency surface: easier audit, faster install, less supply-chain risk.
- Pure TS helpers run directly in Node tests without a bundler.

### Negative / trade-offs

- Type stripping limits some TS ergonomics (enums, decorators).
- Browser-only code must stay out of pure helpers.
- Hand-written types for legacy JS interop until the migration is fully done.

### Follow-ups

- Any new dependency requires an ADR and license review
  (`docs/sre/DEPENDENCY-REVIEW.md`).

## Alternatives considered

| Alternative | Why not |
|---|---|
| Stay on JS/UMD | Weak guarantees, harder refactors |
| Add a state/UI framework | Extra dependency without demonstrated need |
| Babel/ts-node toolchain | Slower; Node 22 strips types natively |
