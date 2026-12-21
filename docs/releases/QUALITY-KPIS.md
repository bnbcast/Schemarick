# Engineering Quality KPIs (Release-over-Release)

Covers hardening item **0990**. Definitions and the recording template; the data is filled in per release.

## KPI definitions

| KPI | Formula | Direction | Target |
|---|---|---|---|
| Escape rate | defects found by users after release / total defects | lower | ≤ 5% |
| Regression count | bugs that reopen a previously fixed issue | lower | 0 per release |
| DRC accuracy | (true positives + true negatives) / corpus cases | higher | ≥ 99% |
| ERC accuracy | same on ERC corpus | higher | ≥ 99% |
| Test coverage | lines/branches covered by unit tests | higher | no drop per release |
| Cold-load p95 | 95th percentile cold load (ms) | lower | ≤ 3000 ms |
| Crash-free sessions | sessions without fatal error | higher | ≥ 99.5% |
| Save success | saves without error | higher | ≥ 99.99% |
| Export success | valid export archives / attempts | higher | ≥ 99.9% |
| Open SEV-1 at release | count | lower | 0 |
| Mean time to mitigate | minutes for SEV-1/2 | lower | SEV-1 ≤ 240 min |

## Recording template

```md
# Quality KPIs - vX.Y.Z (YYYY-MM-DD)
- Escape rate:            % (N user-found / M total)
- Regression count:
- DRC accuracy:           % (corpus N)
- ERC accuracy:           % (corpus N)
- Coverage:               %
- Cold-load p95:          ms
- Crash-free sessions:    %
- Save success:           %
- Export success:         %
- Open SEV-1:
- MTTR (SEV-1/2):
- Trend vs previous release: better / flat / worse (explain)
- Actions:
```

## Rules

- Measure on the same corpus and hardware class every release, or mark the number non-comparable.
- Never remove a KPI to make a release look better; mark it "not measured" with a reason.
- A worsening KPI requires a linked issue and owner before the next release.

## Baseline

No historical KPI records exist yet; the first release that fills this template sets the baseline.
