# System Health / Diagnostics Panel & Bug Report Info

Covers hardening items **0961-0962**.

- Data layer: `src/studio/diagnostics.ts`
- Display helpers: `src/studio/observability-support.ts`
- UI: `src/studio/SystemHealthPanel.tsx` (mount from `Studio.tsx` or a modal;
  the coordinator owns the wiring edit)

## Data layer

`buildSystemHealthSnapshot()` returns a non-sensitive snapshot:

- **Build**: app version, git commit (build SHA), WASM mode
  (`wasm` / `js-fallback` / `unknown`)
- **Browser**: user agent, coarse browser/OS family, online state, language
- **Capabilities**: WebAssembly, WebGL2, WebGPU, WebSerial, SharedArrayBuffer,
  OffscreenCanvas, Service Worker, IndexedDB, Web Worker
- **Storage**: `navigator.storage.estimate()` usage/quota in MiB and persisted
  flag (best effort; `null` when unavailable)
- **Worker health**: reports registered through `reportWorkerHealth()` /
  `getWorkerHealth()` (the solver, interop, and export workers can report
  `ok` / `degraded` / `failed`); empty means no worker has reported
- **Log ring**: current entries and configured capacity
- **Telemetry**: consent state and whether error tracking is currently active
- **Latency**: per-operation p50/p95/p99 summaries
- **Anomalies**: current counts for quota / WASM trap / WebGL context loss

`formatBugReportInfo()` returns Markdown with environment details only
(version, commit, browser/OS, WASM mode, session ID, online state, viewport) plus
empty "What happened / Steps to reproduce / Additional context" sections. It
explicitly warns against pasting proprietary schematics, netlists, MPNs, or code.

## Panel

`SystemHealthPanel` renders the snapshot as:

- an overall tone (`ok` / `warn` / `bad`) computed by `summarizeSystemHealth()`
  with one row per capability, connectivity, worker health, storage quota,
  anomalies, and build;
- storage, worker, latency, anomaly, and recent-log sections;
- a **Copy Bug Report Info** button that copies `formatBugReportInfo()` via the
  async clipboard API, falls back to a hidden textarea + `execCommand('copy')`,
  and shows the formatted text for manual copying if both paths fail.

It accepts `open`, `onClose`, and `embedded` props, uses only theme CSS
variables, and pulls no CSS classes, so it can be mounted anywhere.

## Verification

`tests/observability-diagnostics.test.ts` covers the health summarizer,
formatters, clipboard fallback, worker registry, and the Node-safe snapshot and
bug-report builders.
