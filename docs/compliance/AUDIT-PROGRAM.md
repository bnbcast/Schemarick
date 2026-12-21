# Annual Audit Program

Covers hardening item **0996** (operational: external audits must be
commissioned and executed; this is the supporting program).

## Annual audit slate

| Audit | Scope | Suggested auditor | Output |
|---|---|---|---|
| Accessibility | Keyboard, screen reader, contrast, reduced motion on core flows | External WCAG 2.2 AA specialist | Findings + remediation plan |
| Security | Threat model, sandboxing, supply chain, dependency CVEs, secrets | External pentest firm | Report + CVSS-rated issues |
| Solver accuracy | Nodal solver vs analytic references, DRC/ERC corpus, Gerber round-trip | Independent EE reviewer | Accuracy report + tolerance table |
| Manufacturing (optional) | Sample board fabricated and electrically tested | Fab house / hardware lab | Fab report |

## Preparation

1. Freeze a release candidate and record its commit SHA.
2. Provide scope, test accounts/sample projects (non-proprietary), and the
   architecture summary (`docs/adr/`).
3. Define acceptance: zero SEV-1, no unfixed high findings, documented residual
   risk.

## Handling findings

- Every finding gets a severity (CVSS for security, WCAG level for a11y, error
  magnitude for solver) and a tracking issue.
- High/critical findings block the next major release until fixed or formally
  risk-accepted (see `docs/CHANGE-CONTROL.md`).
- The audit report summary (not the exploitable details) is recorded in the
  release notes.

## Record template

```md
# Audit YYYY: <type>
- Auditor / date / scope:
- Findings (count by severity):
- Fixed / accepted / deferred:
- Follow-up issues:
```

## Status

No external audit has been commissioned in this repository; the checkbox stays
open until one is completed and its record filed.
