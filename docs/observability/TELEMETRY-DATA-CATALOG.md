# Telemetry Data Catalog

Covers hardening item **0955**. Implementation: `src/studio/diagnostics.ts`.

## Allowed fields

`buildTelemetryPayload()` is the only sanctioned constructor. It emits exactly:

| Field | Source | Purpose | Sensitive? |
|---|---|---|---|
| `event` | caller, `[\w.:-]` only, ≤64 chars | Event name | No |
| `timestamp` | ISO-8601 clock | Correlation | No |
| `sessionId` | random per session | Correlate reports | No (random) |
| `appVersion` | build config | Version triage | No |
| `gitCommit` | build config | Exact revision | No |
| `browser` | coarse UA family | Compatibility triage | No |
| `os` | coarse UA family | Compatibility triage | No |
| `wasmMode` | `wasm` / `js-fallback` / `unknown` | Solver mode triage | No |
| `level` | optional log level | Severity | No |
| `module` | optional subsystem tag | Ownership | No |
| `message` | optional, redacted, ≤500 chars | Error text | Caller's responsibility |
| `metrics` | optional finite numbers | Latency/counts | No |

The raw user agent is **not** part of telemetry (it is only in the locally
exported Support Bundle, which the user chooses to share).

## Prohibited data

Never collected, in any telemetry payload:

- Schematics, PCB layouts, copper pours, footprints, board outlines
- Net names, netlists, wire lists, reference designators tied to a design
- MPNs, manufacturer names, BOM rows, supplier or pricing data
- Project JSON, autosave blobs, source code, sketch code, file names
- User identity fields (name, handle, e-mail, location, website)

`scrubTelemetryPayload()` recursively removes keys matching a denylist
(`schematic`, `pcb`, `net`, `netNames`, `netlist`, `mpn`, `partNumber`, `bom`,
`source`, `code`, `files`, `slug(s)`, `project`, `wires`, `instances`,
`footprint`, `gerber`, `excellon`, …), caps arrays at 50 entries, redacts
secrets/paths/e-mails from strings, and replaces non-finite numbers with `0`.

## Data retention

Telemetry is not stored by the client: `forwardTelemetry()` hands the payload to
the registered sink and keeps no copy. Retention at the receiving service is set
by whoever operates that service and must be documented in its privacy notice.

## Consent

Opt-in only. `setTelemetryConsent('granted')` is required; the default is
`'denied'`. The explicit toggle, the field table above, and the "never
collected" list are rendered by `TelemetrySettingsPanel.tsx`
(`src/studio/observability-telemetry.ts` holds the model). Preferences persist
under `schemarick:telemetry-settings:v1` and are re-applied at startup by
`initializeTelemetry()`.
