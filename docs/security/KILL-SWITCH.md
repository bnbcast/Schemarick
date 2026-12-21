# Emergency Kill Switch

Covers hardening item **0966**. Implementation:
`src/studio/observability-kill-switch.ts`; UI in `TelemetrySettingsPanel.tsx`;
tests in `tests/observability-kill-switch.test.ts`.

## Goal

Disable a newly rolled-out experimental feature without a full redeploy.

## How it works

1. **Typed registry** (`DEFAULT_FEATURES`) with a stable string id, safe
   default, owner, and expiry date per feature.
2. **Resolution order** - a disable always wins over an enable, then:
   1. URL override `?disable=drc-fast-path,auto-route-v2` (per-tab, no storage)
   2. `localStorage['schemarick:killswitch:v1']` JSON (survives reload; the
      Settings panel writes it)
   3. Remote config JSON passed to `resolve()` (optional, offline-safe - this
      module never fetches)
   4. Compiled default from the registry
3. **Fail-safe**: corrupt JSON is ignored, unknown feature IDs resolve
   disabled, and a parse error never means "disable everything".
4. **Observability**: `snapshot()` returns the resolved state and source for
   every feature; the Settings panel lists them.
5. **Expiry**: `expired(now)` lists flags past their `expiresOn` date for
   removal in the next release.

## Consumers

- `diagnostics.ts` checks `telemetry.error-tracking` in
  `isErrorTrackingActive()`, so disabling it immediately stops error
  forwarding (no reload).
- `observability-telemetry.ts` checks the per-category feature ids before
  building a payload.
- The Settings panel can force-disable any registered feature; the override is
  stored locally and takes effect on the next read.

## Acceptance tests

`tests/observability-kill-switch.test.ts` covers:

- Disabled feature resolves disabled (and a real consumer stops forwarding is
  covered by the telemetry test).
- Invalid JSON and unregistered ids do not break startup.
- Disable beats enable across sources.
- Overrides round-trip through storage and the summary reflects them.
- No network fetch is required for the switch to work offline.

## Adoption

The central feature-flag registry (item 0014) can import this module unchanged:
`register()` new features into a `KillSwitchRegistry` or consult
`isFeatureKilled(id)` from any consumer.
