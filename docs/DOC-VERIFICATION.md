# Documentation Verification Report

Covers hardening item **0988** (verify examples, tutorials, and interactive docs match the current production UI).

- **Checked against:** version 3.5.2, `src/`, `tests/smoke.ts` catalog output.
- **Date:** 2026-12-20 (re-checked 2026-12-21: `npm test` still reports
  `Catalog total: 13195` and `SMOKE PASS failures=0`).

## Verified accurate

| Claim | Source | Result |
|---|---|---|
| Catalog is 13,195 entries | `README.md`, `docs/PLAN.md` | ✅ `npm test` prints `Catalog total: 13195` |
| 810 hand-written core articles | `README.md` | ✅ `npm test` prints `core: 810` |
| Roadmap 1,000/1,000 tracked | `README.md`, `docs/ROADMAP-1000.md` | ✅ 1000 checked, 0 unchecked |
| Dev server on port 3000 | `README.md` quick start | ✅ `package.json` `dev` script |
| Node 22+ required | `README.md` | ✅ type-stripping scripts |
| Stack: React + Vite + TS, Rust/WASM core | `README.md` | ✅ matches repository |

## Found stale and fixed

- `docs/PLAN.md` described the pre-React-migration world (10,128 entries from
  `data.js`, `src/main.jsx`, `Studio.jsx`, `logic.js`, port 5173, roadmap items
  already shipped). It was rewritten to match the current architecture.

## Found stale, not fixable here

- `README.md` architecture table lists only four unit suites while eight exist,
  and `docs/` is described without the governance docs added by this hardening
  pass. These are incomplete lists, not false claims. Editing `README.md` is
  outside this task's file scope.

## Not fully verified

- The 12-project tutorial content and the example catalog were spot-checked for
  existence, not exhaustively compared screen-by-screen with the production UI.
- Browser-specific UI behaviour (Safari/iOS) was not exercised.

Because the verification is not exhaustive and `README.md` could not be
corrected, item 0988 stays open. This report is the evidence for the work done.
