# Release Readiness Gate

Covers hardening item **0985**. A release may ship only when every applicable
box is checked and signed.

## Gate checklist

### Build & test

- [ ] `npm run typecheck` passes.
- [ ] `npm run test:unit` passes (record counts).
- [ ] `npm test` (smoke) passes.
- [ ] Rust: `cargo test` + clippy no-panic passes (or explicitly "not run" with reason).
- [ ] `npm run security:check -- --warn-inner-html` passes.
- [ ] `npm run version:check` passes.
- [ ] `npm run build` succeeds and the bundle budget check passes.

### Quality

- [ ] Zero open **SEV-1** bugs.
- [ ] Every SEV-2 is fixed or has a signed exception.
- [ ] DRC/ERC regression corpus pass rate recorded and not worse than the last release.
- [ ] No known wrong-Gerber/BOM issue without a prominent known-issue entry.

### Manufacturing

- [ ] Sample board exported and reviewed layer-by-layer in an independent Gerber viewer.
- [ ] Drill tool table matches holes; CPL/BOM quantities match.
- [ ] DRC waivers documented and approved.
- [ ] Engineering sign-off completed (`docs/compliance/templates/engineering-signoff.md`).

### Supply chain & compliance

- [ ] SBOM generated and **signed**.
- [ ] Dependency/license review current (`docs/sre/DEPENDENCY-REVIEW.md`).
- [ ] Third-party notices updated.
- [ ] Privacy/terms changes reviewed if applicable.

### Documentation

- [ ] Release notes written (`docs/releases/RELEASE-NOTES-POLICY.md`).
- [ ] Migration notes written if the schema or UI changed.
- [ ] Known issues listed.
- [ ] Docs version-synced (`docs/guides/`).

### Archive

- [ ] Release manifest created and validated against
      `docs/compliance/templates/release-manifest.schema.json`.
- [ ] Artifacts archived (`docs/releases/RELEASE-ARCHIVE.md`).

## Decision

- [ ] **GO** — release approved.
- [ ] **NO-GO** — reason and required actions:
- [ ] **GO WITH EXCEPTIONS** — each exception signed by the owner:

| Exception | Risk | Approver | Expiry |
|---|---|---|---|
|  |  |  |  |

Signed: Engineering ____ QA ____ Security ____ Fabrication ____ Date ____
