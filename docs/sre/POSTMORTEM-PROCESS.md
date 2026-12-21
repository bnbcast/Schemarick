# Blameless Post-Mortem Process

Covers hardening item **0965**. Template: `POSTMORTEM-TEMPLATE.md`.

## When required

Every **SEV-1** and **SEV-2** incident (`INCIDENT-SEVERITY.md`) gets a written
post-mortem, including near misses that could have produced wrong fabrication
data. SEV-3 reviews are optional; SEV-4 does not require one.

## Rules

1. **Blameless.** We examine systems, incentives, and guardrails, never
   individuals. "Human error" is a starting point, not a root cause.
2. **Evidence-based.** Times, commit SHAs, versions, log excerpts (redacted), and
   reproduction steps are recorded.
3. **Actionable.** Every root cause and contributing factor gets at least one
   preventive task with an owner and a due date.
4. **Tracked.** Preventive tasks are filed as GitHub issues labeled
   `hardening` and linked from the post-mortem; they are reviewed at the next
   Go/No-Go (`docs/releases/GO-NO-GO-TEMPLATE.md`).

## Lifecycle

| Step | Owner | Due |
|---|---|---|
| Draft opened | Incident commander | 2 business days after mitigation |
| Review meeting | Engineering + QA + reporter | 5 business days |
| Final published | IC | 5 business days |
| Preventive tasks closed | Task owners | Target dates in doc |
| Follow-up check | Engineering lead | Next release gate |

## Content checklist

- Impact: affected versions, users, data, and whether fabricated boards are at risk
- Detection: how and when we found out; time to detect
- Timeline in UTC with decisions, not just events
- Root cause(s) and contributing factors (use "five whys" or fault-tree)
- What went well / what was luck
- Preventive actions: tests, guards, docs, monitors, process changes
- User-facing communication record

## Storage

Post-mortems live with the private advisory or in the internal issue tracker
when they quote user data. Public post-mortems must be redacted: no schematics,
net names, MPNs, e-mail addresses, or file paths. Sensitive post-mortems are
retained for at least 3 years for audit purposes.
