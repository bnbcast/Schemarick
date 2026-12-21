# Data Retention Policy

Covers hardening item **0998** in part. Full configurable retention for every
store is not implemented; see "Status" at the end.

## Retention by data class

| Data class | Store | Default retention | User control | Code support |
|---|---|---|---|---|
| Projects / autosaves | `localStorage`, IndexedDB | Until deleted | Delete project / clear site data | Existing app UI |
| Diagnostic logs | Memory ring | 200 entries (`MAX_LOG_RING`) | `setLogRetention(10–1000)` | Implemented |
| Oscilloscope captures | IndexedDB | Until deleted | Delete capture / clear site data | Existing app UI |
| Build photos | IndexedDB | Until deleted | Delete photo / clear site data | Existing app UI |
| Maker profile | `localStorage` | Until deleted | Clear site data | Existing app UI |
| Collaborative session history | Local/CRDT store | Until project deletion | Clear site data | Not configurable yet |
| Support Bundle | User download | User-controlled | Delete file | N/A |
| Telemetry | Optional sink | Set by sink operator | Consent withdrawal | Consent API |
| Release manifests, waivers, sign-offs | Release archive | ≥10 years | Immutable by design | `docs/compliance/AUDIT-TRAILS.md` |
| Post-mortems | Internal tracker | ≥3 years | Redact/delete personal data | Policy |

## Principles

1. Retention is as short as needed for the purpose.
2. Manufacturing/audit records are kept long enough to support a recall.
3. No telemetry is stored client-side; nothing accumulates while offline.
4. Deletion means deletion: clearing site data removes all local stores
   (verified procedure in `DATA-PROTECTION-GDPR-CCPA.md`).

## What is configurable today

- Log ring size: `setLogRetention(n)` (`src/studio/diagnostics.ts`), also driven
  by the retention model.
- Retention policy model (`src/studio/observability-retention.ts`): typed
  per-class policies with safety limits, persistence helpers, an expiry
  predicate, `splitRetention()` planning, and a `RetentionController` that
  applies the configured age + entry caps to any registered store adapter
  (autosave, captures, collaboration history) and reports unregistered stores as
  skipped instead of silently ignoring them.
- Diagnostic log ring: both `maxEntries` and `maxAgeDays` are enforced via
  `applyRetentionSettings()` (`setLogRetention` + `pruneLogs`).
- Everything else is deleted through the app's existing UI or the browser's
  site-data controls.

## Status

Partially implemented. The policy model, the `RetentionController`, and the
diagnostic log ring are done and tested
(`tests/observability-retention.test.ts`), but the autosave, capture, and
collaborative-history stores do not register their adapters yet. Wiring those
stores requires changes in `src/studio/idb-store.ts`, `projects.ts`, and the
collaboration modules, which are outside this hardening task's file scope, so
the checkbox stays open.
