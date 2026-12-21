# Anomaly Detection & Alerting

Covers hardening item **0960**. Implementation: `src/studio/diagnostics.ts`.

## What is detected

| Category | Matched messages | Default threshold | Window |
|---|---|---|---|
| `quota_exceeded` | `QuotaExceededError`, "storage quota", "quota exceeded" | 5 events | 60 s |
| `wasm_trap` | `RuntimeError`, `unreachable`, out-of-bounds, "WASM trap" | 3 events | 60 s |
| `webgl_context_lost` | `CONTEXT_LOST_WEBGL`, "WebGL context lost" | 3 events | 60 s |

`classifyAnomaly(message)` maps free text to a category or `null`.

## How it works

`AnomalyDetector` keeps a timestamp list per category and prunes entries older
than the window on every `record()`. When the count reaches the threshold it
emits exactly one `AnomalyAlert` (`count`, `threshold`, `windowMs`, `firstTs`,
`lastTs`) and suppresses repeats until the window drains below the threshold.
Subscriber exceptions are isolated so a broken alert channel cannot break
diagnostics. Thresholds and windows are constructor-configurable.

`reportError()` feeds the detector automatically, so uncaught WASM traps and
WebGL context losses routed through the global handlers are classified. Call
sites that catch errors themselves can call `recordAnomaly(category)` directly.

## Alert routing

Register a listener and route it by severity (`docs/sre/INCIDENT-SEVERITY.md`):

```ts
import { anomalyDetector } from './studio/diagnostics.ts';

anomalyDetector.onAlert((alert) => {
  const sev = alert.category === 'wasm_trap' ? 'SEV-2' : 'SEV-3';
  console.warn(`[${sev}] anomaly ${alert.category} x${alert.count}/${alert.threshold}`);
  // Hand off to the error-tracking sink only when consent is granted.
});
```

Recommended handling:

- `wasm_trap` spike → SEV-2, open an incident, capture the Support Bundle, check
  whether the JS fallback engaged (`wasmMode`).
- `quota_exceeded` spike → SEV-2 if saves fail; guide the user to export and
  clean up storage.
- `webgl_context_lost` spike → SEV-3 unless the 3D/PCB view is unusable.

## Tuning

Thresholds are deliberately low because these events are rare in healthy
sessions. Raise them only with data from real sessions; lower them for
manufacturing-critical deployments. Detection is local and ephemeral by design:
no event data leaves the device without consent.
