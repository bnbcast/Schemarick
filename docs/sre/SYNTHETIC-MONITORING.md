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

## Where to run it

- GitHub Actions scheduled workflow (`on: schedule`) is the cheapest option, but
  adding a workflow is outside this hardening task's allowed files.
- Any external uptime service (Pingdom, UptimeRobot, Checkly) can hit the
  availability probe today.

## Alerting

- 2 consecutive failures → SEV-2 (site down) via `docs/sre/INCIDENT-SEVERITY.md`.
- Flapping (>2 failures in 30 min) → SEV-3.
- Export probe failure is always SEV-1: fabrication data must never be wrong.

## Status page

See `docs/legal/TRUST-STATUS-PAGE.md`. There is no hosted status page yet.

## Status

No automated 24/7 probes are configured in this repository; the checkbox stays
open until the workflow or external monitor exists.
