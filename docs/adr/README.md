# Architecture Decision Records (ADRs)

Covers hardening item **0975**. One file per significant decision:
`NNNN-short-title.md`.

## Index

| ADR | Title | Status |
|---|---|---|
| 0001 | Local-first static SPA architecture | Accepted |
| 0002 | TypeScript ESM with minimal runtime dependencies | Accepted |
| 0003 | Rust/WASM simulation core with JS fallback | Accepted |
| 0004 | Privacy-first, opt-in telemetry | Accepted |
| 0005 | Hash routing for static hosting | Accepted |
| 0006 | Deterministic manufacturing exports with audit trails | Accepted |
| 0007 | Release governance: LTS, schema compatibility, readiness gate | Accepted |

## Process

1. Copy `template.md` to `NNNN-title.md` (next number).
2. Open a PR with the proposal; discuss in the PR.
3. Status moves `Proposed` → `Accepted` | `Rejected` | `Superseded by NNNN`.
4. Never delete an ADR; supersede it and update the index.
5. ADRs are immutable once accepted except for status/links.
