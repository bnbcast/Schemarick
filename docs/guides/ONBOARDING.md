# Onboarding Guide

Covers part of hardening item **0987**. Version-synced with `package.json` (3.5.2).

## Prerequisites

- **Node.js 22+** (tests use `--experimental-strip-types`); npm.
- Optional: Rust toolchain + `wasm-pack` for `crates/sim-core`.
- Git and a modern Chromium/Firefox/Safari browser.

## First run

```bash
npm ci
npm run dev        # http://localhost:3000
npm run typecheck
npm run test:unit
npm test
```

## Repository map

| Path | What lives there |
|---|---|
| `src/Studio.tsx`, `src/studio/*` | Circuit engine and the Schematic/PCB/3D Studio |
| `src/app/*` | React shell, routing, article/explore/projects views |
| `src/core/*` | Pure catalog/learning/logic core |
| `src/wasm/*` | WASM loader with JS fallback |
| `crates/sim-core/` | Zero-dependency Rust/WASM solver and EDA core |
| `scripts/*` | Build/verification CLIs |
| `tests/*` | Node test suites |
| `docs/` | Roadmap, hardening backlog, SRE/compliance/release governance |

## Conventions

- Strict TypeScript ESM; no `.js`/`.jsx` in `src` (see `ENGINEERING-GUIDE.md`).
- Every engineering helper must handle `NaN`, negative values, empty input, and
  runaway sizes, and must be testable in Node (no DOM required).
- Security-sensitive parsing blocks prototype pollution and path traversal.
- New behaviour gets a regression test in the matching `tests/*.test.ts`.
- Update `docs/HARDENING-1000.md` only for genuinely verified items.

## Where to look

- Architecture: `docs/PLAN.md`, `docs/adr/`.
- Engineering rules: `docs/guides/ENGINEERING-GUIDE.md`.
- Standards: `docs/guides/IPC-REFERENCE.md`.
- Problems: `docs/guides/TROUBLESHOOTING-FAQ.md`.
- Release process: `docs/releases/`, `docs/sre/`, `docs/compliance/`.
- Security: `SECURITY.md`.

## Getting help

Open a GitHub issue using the structured templates in `.github/ISSUE_TEMPLATE/`.
For security reports, use a private advisory instead.
