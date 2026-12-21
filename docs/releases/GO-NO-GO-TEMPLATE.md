# Go / No-Go Review Template

Covers hardening item **0999** (operational: the review must be held before a major release).

## Meeting

- **Release / version:**
- **Candidate commit:**
- **Date / time (UTC):**
- **Facilitator:**

## Required participants

| Area | Lead | Present? |
|---|---|---|
| Engineering |  |  |
| QA |  |  |
| Security |  |  |
| Hardware / Fabrication |  |  |
| Product / Support (optional) |  |  |

## Inputs (circulated 24 h before)

- [ ] Release readiness gate completed (`RELEASE-READINESS-GATE.md`)
- [ ] Release notes draft (`RELEASE-NOTES-POLICY.md`)
- [ ] Quality KPI sheet (`QUALITY-KPIS.md`)
- [ ] Open incident list + post-mortems since last release
- [ ] Risk register delta (`docs/risk/RISK-REGISTER.md`)
- [ ] Archive manifest draft (`RELEASE-ARCHIVE.md`)

## Review questions

1. Is CI green on the candidate commit, including Rust?
2. Are there any open SEV-1 or unexcepted SEV-2 issues?
3. Has a sample fab export been verified by someone other than the author?
4. Are known issues documented and acceptable?
5. Are schema migrations tested against old fixtures?
6. Is the SBOM signed and the archive manifest complete?
7. Is the rollback procedure tested?
8. Do all areas accept the residual risk?

## Votes

| Area | GO | NO-GO | Conditions |
|---|---|---|---|
| Engineering |  |  |  |
| QA |  |  |  |
| Security |  |  |  |
| Hardware / Fabrication |  |  |  |

## Decision

- [ ] **GO**
- [ ] **NO-GO** (reconvene after fixes)
- [ ] **GO WITH CONDITIONS** (list, owner, deadline)

Conditions:

## Sign-off

Record names and time. A NO-GO from Security or Hardware/Fabrication cannot be overridden by Engineering alone; it requires written risk acceptance from the maintainer.
