# Latency Percentiles (p50 / p95 / p99)

Covers hardening item **0959**. Implementation: `src/studio/diagnostics.ts`.

## Instrumented operations

`LATENCY_OPERATIONS` is the canonical list:

- `project.load`
- `project.save`
- `drc`
- `erc`
- `autoroute`
- `simulation.step`
- `gerber.export`

Other operation names are accepted by `recordLatency()` but should be added to
the constant first so dashboards stay consistent.

## Recording

```ts
import { recordLatency } from './studio/diagnostics.ts';

const t0 = performance.now();
await saveProject();
recordLatency('project.save', performance.now() - t0);
```

`LatencyTracker` keeps up to 512 samples per operation by default (constructor
argument), rejects `NaN`/negative durations, and rounds to microseconds. The ring
is bounded per operation, so long sessions do not grow memory without limit.

## Calculation

`percentile(sorted, p)` uses the nearest-rank method:
`rank = ceil(p/100 × n)`, clamped to `[1, n]`. `summary(operation)` returns
`{ count, p50, p95, p99, max }`. Empty samples return zeros rather than `NaN`.

## Where the numbers go

- `getLatencySnapshot()` feeds the Support Bundle (`latency` field).
- `buildSystemHealthSnapshot()` exposes the same snapshot to the Diagnostics panel.
- SLOs for load/save/export are defined in `docs/sre/SLOs.md`.

## Budgets

The SLO document owns targets; this module only measures. Until call sites across
the app record samples, a snapshot for an operation has `count: 0` and must be
read as "no data", not "0 ms".
