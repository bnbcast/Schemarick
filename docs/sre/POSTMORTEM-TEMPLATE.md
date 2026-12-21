# Post-Mortem: <incident title>

- **Incident ID / issue:** <link>
- **Severity:** SEV-1 | SEV-2
- **Status:** Draft | In review | Final
- **Authors:** <names>
- **Incident commander:** <name>
- **Detected (UTC):** YYYY-MM-DDTHH:MMZ
- **Mitigated (UTC):** YYYY-MM-DDTHH:MMZ
- **Resolved (UTC):** YYYY-MM-DDTHH:MMZ
- **Affected versions / commits:** <version, SHA>

## Summary

One paragraph in plain language: what happened, for whom, for how long, and
whether any manufacturing data was wrong.

## Impact

- Users/sessions affected (estimate and how measured):
- Data loss/corruption: none | describe
- Fabrication risk: none | describe (Gerber/drill/CPL/BOM)
- Security impact: none | describe

## Detection

How was it found (user report, anomaly alert, CI)? Time to detect:
`<minutes>`. Could monitoring have caught it sooner? What signal was missing?

## Timeline (UTC)

| Time | Actor | Event / decision |
|---|---|---|
|  |  |  |

## Root cause analysis

Five whys or fault tree. Distinguish the **trigger** from the **root cause**.

1. Why did the failure happen?
2. Why was it not caught?
3. Why did the guardrail not exist or not work?
4. ...

## Contributing factors

- Technical:
- Process:
- Documentation / observability:

## What went well

- ...

## What was luck

- ...

## Preventive actions

| # | Action | Type (test/guard/doc/monitor) | Owner | Due | Issue |
|---|---|---|---|---|---|
| 1 |  |  |  |  |  |

## Lessons for the hardening backlog

Link each action to a `docs/HARDENING-1000.md` item if applicable.

## Appendix

Redacted logs, Support Bundle excerpts, screenshots. **Never** attach user
schematics, net names, MPNs, source code, or personal data.
