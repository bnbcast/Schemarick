# Release QA sign-off

Every release ships with a signed `release-qa.json` record that aggregates the
pass status of the six required gates. `scripts/release-qa-signoff.ts` refuses
to sign off while any gate is missing, failed, pending or skipped without a
recorded reason.

```bash
node --experimental-strip-types scripts/release-qa-signoff.ts --template > release-qa.json
# fill in commit, signedOffBy and one evidence link per gate, then:
node --experimental-strip-types scripts/release-qa-signoff.ts release-qa.json
```

| Gate | What it proves | Producing command / workflow |
| --- | --- | --- |
| `unit` | TS unit suites + coverage floors | `npm run test:unit`, `npm run coverage:check` (`.github/workflows/ci.yml`) |
| `e2e` | Browser journeys, offline boot, accessibility | `cd e2e && npm test` (`.github/workflows/e2e.yml`) |
| `fuzz` | Rust parser fuzzing + JS interop fuzzing | `cargo fuzz run <target>`, `npm run test:fuzz` (nightly `fuzz` job) |
| `visual` | Breadboard/Schematic/PCB/3D/modal screenshots | `cd e2e && npm run test:visual` |
| `security` | Static sinks, XSS regressions, dependency/license audits | `npm run security:check`, `tests/domain18-quality.test.ts`, `npm audit` |
| `benchmark` | Performance regression ceilings | `tests/domain18-quality.test.ts` (benchmarks), `tests/perf-hardening.test.ts` |

Each gate record is `{ "status": "pass", "evidence": "<run URL or report path>" }`.
A `skip` is only accepted as *documented*, never as a pass: it still blocks the
sign-off until a maintainer accepts it in the release notes.

Optional extra gates (`rust`, `bundle`, `drc-corpus`, ...) may be added; they are
validated for shape and shown in the summary but are not required.
