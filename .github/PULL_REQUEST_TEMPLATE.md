## Summary

<!-- What changed and why. One or two sentences. -->

## Type of change

- [ ] Bug fix
- [ ] Feature
- [ ] Refactor (no behaviour change)
- [ ] Electrical math / DRC / ERC / Gerber / Excellon (requires change control)
- [ ] Documentation / governance
- [ ] Build / CI / dependencies
- [ ] Security fix

## Linked issues

Closes #

## Verification

<!-- Paste commands and results, not just "works". -->

- [ ] `npm run typecheck`
- [ ] `npm run test:unit`
- [ ] `npm test`
- [ ] `npm run security:check -- --warn-inner-html`
- [ ] Rust: `cargo test` + clippy (if `crates/sim-core` changed)
- [ ] New/updated regression test covers the change

Test evidence:

```text
(paste output summary)
```

## Safety-critical checklist (only if it affects math, DRC, or manufacturing output)

- [ ] Before/after comparison on a golden board (Gerber diff, DRC counts, BOM rows)
- [ ] Independent cross-check (viewer / datasheet / hand calculation)
- [ ] Regression test fails before, passes after
- [ ] Risk assessed; DRC waiver attached if needed
- [ ] Second reviewer signed off (or "self-reviewed, no independent reviewer" stated)

## Hardening backlog

- [ ] I updated `docs/HARDENING-1000.md` **only** for items that are genuinely complete, with file evidence.
- [ ] Items I created supporting docs for but could not complete are left unchecked.

## Privacy & security

- [ ] No secrets, credentials, personal data, proprietary schematics, net names, or MPNs added.
- [ ] Telemetry payloads (if any) go through `buildTelemetryPayload` / `scrubTelemetryPayload`.

## Screenshots / recordings

<!-- UI changes only. -->

## Rollback

<!-- How to revert safely (feature flag, revert commit, project schema note). -->
