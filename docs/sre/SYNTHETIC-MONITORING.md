# Synthetic Monitoring & Uptime Probes

Covers hardening item **0993** (operational: probes require hosting/CI
infrastructure; this is the supporting plan).

## What to probe

| Probe | URL / action | Assertion | Interval |
|---|---|---|---|
| Availability | production origin (`SCHEMARICK_BASE_URL` or GitHub Pages) | HTTP 200, HTML contains the app title | 5 min |
| Asset integrity | hashed JS/CSS from the deployed `index.html` | 200 and non-empty body | 5 min |
| Studio boot | headless browser opens `/#/studio` | canvas visible, no fatal boundary, < 10 s | 15 min |
| Sim smoke | load a preset, tick 10 times | no WASM trap, tick latency recorded | 15 min |
| Export smoke | export Gerber ZIP for a fixed sample board | 7 expected files, non-zero sizes | hourly |
| Datasheet link health | sampled datasheet URLs | warn on 4xx/5xx (external links are best-effort) | daily |

## Probe script (implemented)

`scripts/synthetic-monitor.ts` is the executable probe:

```bash
node --experimental-strip-types scripts/synthetic-monitor.ts https://<origin>/ \
  [--json] [--timeout 10000] [--skip-assets] [--expect-title Schemarick]
```

It checks, over plain HTTP with no browser dependency:

- **availability** - HTTP 200, `text/html`, and the expected title marker;
- **studio-shell** - `#root` and a script entry are present (boot precondition);
- **assets** - every same-origin `src`/`href` referenced by `index.html`
  responds 200 with a non-empty body (capped at 50, extras warned);
- **service-worker / manifest** - served and well-formed (missing = warn);
- **wasm** - the solver binary is served as `application/wasm` (missing = warn,
  JS fallback).

Exit codes: `0` pass (warnings allowed), `1` probe failure, `2` usage. `--json`
emits a `schemarick.synthetic-monitor/v1` record with a summary and the derived
severity. The probe never schedules itself - cron, CI, or an uptime service must
invoke it.

The pure parts (`parseMonitorArgs`, `normalizeBaseUrl`, `extractAssetUrls`,
`severityForFailures`, `summarizeProbeResults`, `formatProbeResults`,
`runSyntheticChecks`) are covered by
`tests/observability-synthetic-monitor.test.ts` against a local HTTP server.

## Where to run it

- `.github/workflows/synthetic-monitor.yml` runs the probe every 15 minutes
  (and on demand) against `vars.SCHEMARICK_BASE_URL`, defaulting to the GitHub
  Pages origin. A red run is the alert.
- GitHub schedules are best-effort (queued runs can be late, and schedules are
  disabled after long repository inactivity). For real 24/7 paging, point an
  external uptime service (Pingdom, UptimeRobot, Checkly, ...) at the same
  origin; the probe is plain HTTP and needs no browser.

## Alerting

- 2 consecutive failures → SEV-2 (site down) via `docs/sre/INCIDENT-SEVERITY.md`.
- Flapping (>2 failures in 30 min) → SEV-3.
- Export probe failure is always SEV-1: fabrication data must never be wrong.

## Status page

See `docs/legal/TRUST-STATUS-PAGE.md`. There is no hosted status page yet.

## Status

The probe script exists, passes its tests, and is scheduled by
`.github/workflows/synthetic-monitor.yml`. True 24/7 coverage (external uptime
service, paging/on-call routing, recorded probe history) is still operational
work outside the repository; the checkbox stays open until that is in place.

## Studio boot / sim / export smoke

The script covers the served shell and assets. A real headless browser boot,
simulation tick, and Gerber export smoke need the app runtime; run them from the
release checklist or the export CLI until a browser-based probe is added.
