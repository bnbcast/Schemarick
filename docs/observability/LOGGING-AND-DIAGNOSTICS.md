# Logging, Error Capture & Support Bundles

Covers hardening items **0951–0953** and **0957**. Implementation: `src/studio/diagnostics.ts`.

## Structured logger (0951)

`logEvent(level, module, message)` writes typed entries:

| Field | Meaning |
|---|---|
| `ts` | ISO-8601 timestamp of the latest occurrence |
| `level` | `DEBUG` \| `INFO` \| `WARN` \| `ERROR` \| `FATAL` |
| `module` | Dot-namespaced subsystem, e.g. `wasm.sim-core`, `window.error`, `drc` |
| `message` | Redacted, truncated to 1,000 characters |
| `count` | Present when consecutive identical entries were coalesced |

Every message passes through `redactSensitiveText()` first: Windows/POSIX home
directories become `<USER_DIR>`, bearer tokens become `Bearer <REDACTED>`, and
e-mail addresses become `<EMAIL>`.

## Rolling ring buffer and Support Bundle (0952)

- The buffer keeps the newest `200` entries by default (`MAX_LOG_RING`).
- Retention is configurable with `setLogRetention(n)` (`10–1000` entries); see
  `getLogRetention()`.
- Consecutive duplicate entries are folded into one entry with `count`.
- `buildDiagnosticBundle(instances, wires, recentErrors)` returns the JSON that
  the Studio's **File → Export Diagnostics** action downloads. It contains:
  build/session context, user agent, online state, viewport, service-worker state,
  WASM support, circuit *counts* and library slugs, recent errors, recent logs,
  and latency summaries.

The bundle is generated locally and downloaded by the user. It is never sent
anywhere automatically.

## Global error capture (0953)

`installGlobalErrorHandlers()` is called once from `src/main.tsx` and registers:

- `window.onerror` → module `window.error`
- `unhandledrejection` → module `promise.rejection`

Both funnel through `reportError()`, which logs locally, feeds the anomaly
detector, and forwards to error tracking only when the user has consented.

Error storms are deduplicated twice:

1. `logEvent()` coalesces consecutive identical `(level, module, message)` entries.
2. The anomaly detector emits at most one alert per category per window.

## Crash-report context (0957)

`getDiagnosticContext()` attaches the following to every bundle and crash report:

```json
{
  "sessionId": "UUID (or sess-<time>-<random> when crypto.randomUUID is unavailable)",
  "appVersion": "from VITE_APP_VERSION or configureDiagnostics()",
  "gitCommit": "from VITE_GIT_COMMIT or configureDiagnostics()",
  "browser": "Chromium | Firefox | Safari | Edge | Opera | Other | Unknown",
  "os": "Windows | macOS | Linux | Android | iOS/iPadOS | Other | Unknown",
  "wasmMode": "wasm | js-fallback | unknown",
  "timestamp": "ISO-8601"
}
```

Release builds should call `configureDiagnostics({ appVersion, gitCommit, wasmMode })`
at startup. `rotateSessionId()` starts a new correlation ID (e.g. when a project
is opened); `getSessionId()` reads the current one.

## Privacy

Never pass schematic content, net names, MPNs, BOM rows, or source code as
`message` text. The telemetry scrubber is a second line of defence, not a
license to log design data. See `TELEMETRY-DATA-CATALOG.md`.
