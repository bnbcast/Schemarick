# Optional Error Tracking (Consent-Gated)

Covers hardening item **0954**. Implementation: `src/studio/diagnostics.ts`
(consent gate, scrubber, offline check) and
`src/studio/observability-telemetry.ts` (settings model, HTTP transport,
startup wiring). The user-facing toggle is `TelemetrySettingsPanel.tsx`
(item 0956).

## Guarantees

Error tracking is **off by default** and has four independent gates:

1. **Consent** - `setTelemetryConsent('granted')` must have been called. The
   default is `'denied'`, and any value other than `'granted'` stays denied.
   `applyTelemetryPreferences()` derives it from the persisted opt-in toggle.
2. **Sink** - a transport must be registered with `setErrorTrackingSink(fn)`.
   `initializeTelemetry()` registers the HTTP JSON sink when a deployment
   configures an endpoint; no vendor SDK ships with the app.
3. **Connectivity** - `navigator.onLine` (or an installed
   `setConnectivityProbe()` signal) must not report offline.
4. **Kill switch** - the `telemetry.error-tracking` feature must not be
   disabled via `observability-kill-switch.ts`.

`isErrorTrackingActive()` returns true only when all four gates are open.
`forwardTelemetry(payload)` returns `false` instead of queuing when tracking is
disabled, so offline or opted-out sessions never accumulate a hidden backlog.
The per-category toggles are enforced in `reportError()` through the gate
registered by `applyTelemetryPreferences()`.

## Settings and transport

```ts
import { initializeTelemetry, sendTelemetry } from './studio/observability-telemetry.ts';

// At startup (storage is any localStorage-compatible object):
initializeTelemetry({ storage: localStorage, endpoint: import.meta.env.VITE_TELEMETRY_ENDPOINT });

// Later, only if the user opted in:
sendTelemetry('crash_reports', 'error', { level: 'ERROR', module: 'drc', message: 'boom' });
```

- Preferences live under `schemarick:telemetry-settings:v1`; the master toggle
  is `enabled` and defaults to `false`.
- `validateTelemetryEndpoint()` accepts `https:` URLs (and `http:` only for
  localhost development).
- `createHttpTelemetrySink()` POSTs the sanitized payload once with
  `keepalive`, never retries, and never throws into the caller.
- A Sentry or OpenTelemetry adapter can be written as another
  `ErrorTrackingSink`; neither library may be imported by `diagnostics.ts`.

## What is sent

Only environment metadata and an explicitly-constructed event object:
event name, timestamp, session ID, app version, git commit, browser, OS, WASM
mode, optional level/module/message, and numeric metrics. Proprietary design
fields are stripped recursively by `scrubTelemetryPayload()`. The complete
field list is in `TELEMETRY-DATA-CATALOG.md` and is rendered verbatim in the
settings panel.

## Offline and opt-out behaviour

- Toggling consent to `'denied'` takes effect immediately for the next call.
- Setting the sink to `null` disables forwarding instantly.
- No retries, no localStorage queue, no background flush.
- A failed HTTP request is dropped (the outcome is reported to an optional
  observer only).

## Verification

`tests/observability-telemetry.test.ts` covers opt-in defaults, persistence,
consent application, endpoint validation, single-shot delivery, and the
offline / opted-out / killed cases (no calls, no queue).
`tests/observability-diagnostics.test.ts` covers the four-gate
`isErrorTrackingActive()` check.
