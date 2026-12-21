# Engineering SLOs

Covers hardening item **0958**. Client primitives: `SloTracker` in `src/studio/diagnostics.ts`.

## Service level objectives

| SLO | SLI (good / total) | Target | Window | Error budget |
|---|---|---:|---|---:|
| Cold-load success | App shell renders and Studio route is interactive / cold loads | **99.9%** | 28 days | 0.1% |
| Crash-free sessions | Sessions without `FATAL`/uncaught error / sessions | **99.5%** | 28 days | 0.5% |
| Save success | `project.save` completes without error / save attempts | **99.99%** | 28 days | 0.01% |
| Export success | Gerber/drill/BOM/JSON exports that produce a valid archive / attempts | **99.9%** | 28 days | 0.1% |

## Measurement

- **Cold load**: navigation start → first interactive paint of the Studio.
  Count success when the app reaches a usable canvas within 10 s and shows no
  fatal boundary.
- **Crash-free**: one session = one `sessionId` from `getDiagnosticContext()`.
  A session is bad when it logs a `FATAL` entry or the global handler reports an
  uncaught error it could not recover from.
- **Save**: wrap the save call with `recordSloEvent('save_success', ok)`; latency
  goes through `recordLatency('project.save', ms)`.
- **Export**: same pattern around each export entry point
  (`exportGerber`, drill, BOM CSV, project JSON).

Latency percentiles (p50/p95/p99) for load, save, DRC, ERC, autoroute, simulation
step, and Gerber export are tracked separately (`LatencyTracker`); SLOs judge
success, not speed.

## Error budgets and burn-rate alerts

An SLO is **met** while `ratio >= target`. `SloTracker.attainment()` reports
`ratio`, `met`, and the remaining error budget (1 = untouched, 0 = exhausted).

Alert when the budget is burning too fast, not when a single request fails:

| Severity | Condition | Action |
|---|---|---|
| Page (SEV-2) | 2% of the 28-day budget consumed in 1 hour | Incident commander joins |
| Ticket (SEV-3) | 10% of the budget consumed in 1 day | Triage next working day |
| Freeze | Budget exhausted | No non-fix release until review |

## Data collection

Client counters are in-memory only. Shipping them to a backend requires the
consent-gated telemetry sink (`docs/observability/ERROR-TRACKING.md`); with
tracking disabled, SLOs are evaluated from user-exported Support Bundles on
request. That limitation is intentional: the app is local-first.
