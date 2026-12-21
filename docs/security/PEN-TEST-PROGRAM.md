# Penetration-Test & Threat-Model Review Program

Covers hardening item **0600** (`Perform periodic third-party penetration testing /
threat-model review before major industrial releases`). The program is defined here;
the item stays **open** until an independent test is actually performed and its
report is recorded.

## Cadence

- Before every major industrial release (or at least once a year).
- After a material architecture change (new backend, collaboration service,
  hardware bridge, file-import format, or authentication flow).
- Ad-hoc after a security incident, alongside the post-incident review.

## Scope

1. **Web app** - the deployed studio origin: XSS sinks (SVG/markdown/JSON-LD),
   URL allowlists, CSP/header posture, clickjacking, prototype pollution.
2. **Untrusted inputs** - share codes, ZIP import/export, datasheet/embed URLs,
   user sketches and shader sources, postMessage and signaling payloads.
3. **Supply chain** - lockfile integrity, SBOM/license output, workflow
   permissions and action pinning, secret exposure in artifacts and source maps.
4. **Collaboration (when hosted)** - origin/token validation, room roles,
   rate limits, TLS, retention.
5. **Hardware bridge** - user-gesture and origin checks, consent gate, no
   automatic reconnect/flash path.

Out of scope unless agreed in writing: social engineering of staff, physical
access to maintainer machines, and attacks on GitHub/Wikimedia infrastructure.

## Rules of engagement

- Test only the deployed preview/staging origin and a designated test account;
  never real user projects.
- No destructive tests, no data exfiltration, no denial-of-service against
  production; stop and report if a critical issue is found.
- Coordinate disclosure through `SECURITY.md`; findings stay confidential until
  fixed or the agreed disclosure date.

## Deliverables

A written report with: severity (CVSS), reproduction steps, affected
version/commit, evidence, and remediation advice. Critical/high findings must be
triaged within 2 business days and retested after the fix. The report summary
(without exploit details) is recorded in the release notes and this file.

## Status

No independent penetration test or formal threat-model review has been
performed yet in this repository. Record each completed engagement below:

| Date | Scope | Tester | Critical | High | Medium | Low | Retest |
|---|---|---|---|---|---|---|---|
| _(none yet)_ | | | | | | | |
