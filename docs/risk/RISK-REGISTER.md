# Risk Register

Covers hardening item **0995**. Living document: review at every release and quarterly.

Scoring: likelihood (1-5) × impact (1-5) = score; ≥15 high, 8-14 medium, <8 low.

| ID | Risk | Category | L | I | Score | Mitigation | Owner | Status |
|---|---|---|---:|---:|---:|---|---|---|
| R-001 | Single-maintainer bus factor | People | 4 | 5 | 20 | ADRs, docs, tests, release archive, onboarding guide | maintainer | open |
| R-002 | WASM memory/stack limits on huge boards | Technical | 3 | 4 | 12 | memory caps, JS fallback, solver guards | eng | open |
| R-003 | WASM trap → silent wrong simulation | Technical | 3 | 5 | 15 | anomaly detection, fallback logging, regression corpus | eng | open |
| R-004 | Browser API deprecation (WebGL, WebSerial, SAB, IndexedDB) | Platform | 3 | 4 | 12 | capability detection, graceful degradation, support matrix | eng | open |
| R-005 | Wrong Gerber/BOM reaching fabrication | Manufacturing | 2 | 5 | 10 | DRC, export determinism, sign-off, fab defect policy | QA/fab | open |
| R-006 | Browser storage eviction / quota loss | Data | 4 | 4 | 16 | autosave recovery, export guidance, retention policy | eng | open |
| R-007 | No schema versioning → old projects break | Data | 4 | 4 | 16 | schema compatibility policy (not implemented yet) | eng | open |
| R-008 | Supply-chain compromise (npm/Rust) | Security | 2 | 5 | 10 | lockfiles, minimal deps, `npm audit`, `cargo audit`, SBOM | security | open |
| R-009 | Telemetry privacy leak | Privacy | 2 | 5 | 10 | opt-in, allowlist, scrubber, data catalog | eng | open |
| R-010 | No independent second reviewer for safety-critical changes | Process | 4 | 4 | 16 | CODEOWNERS, sign-off template, external audit program | maintainer | open |
| R-011 | Stale docs vs UI | Process | 4 | 2 | 8 | doc verification, version sync | docs | open |
| R-012 | Datasheet value misread → wrong design | Knowledge | 3 | 4 | 12 | provenance notes, strict verification script | data | open |

## Review log

| Date | Reviewer | Changes |
|---|---|---|
| 2026-12-20 | hardening pass | Initial register |

## Rules

- New risk during an incident or post-mortem → add a row immediately.
- High risks need a mitigation task with an owner and a link.
- Closed risks keep the row with status `closed` and evidence.
