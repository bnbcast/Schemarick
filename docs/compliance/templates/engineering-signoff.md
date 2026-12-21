# Engineering Sign-Off

- **Release / version:**
- **Commit / tag:**
- **Board / project identifier (non-proprietary):**

## Verification checklist

| Check | Result | Evidence (command / file) |
|---|---|---|
| Typecheck (`npm run typecheck`) | pass / fail | |
| Unit tests (`npm run test:unit`) | pass / fail | |
| Smoke tests (`npm test`) | pass / fail | |
| Rust core (`cargo test`, clippy no-panic) | pass / fail / not run | |
| ERC: 0 errors | pass / fail | |
| DRC: 0 errors, waivers listed | pass / fail | |
| Gerber ZIP: all expected layers present | pass / fail | |
| Excellon drill: tool table matches holes | pass / fail | |
| CPL / BOM: refs and quantities match | pass / fail | |
| Sample fab export reviewed by a second person | pass / fail / n/a | |
| Known issues documented in release notes | pass / fail | |

## Disposition

- [ ] Approved for fabrication
- [ ] Approved for release (software only)
- [ ] Approved with exceptions (list below)
- [ ] Rejected

Exceptions / notes:

## Signatures

| Role | Name | Date | Signature / decision |
|---|---|---|---|
| Engineering |  |  |  |
| QA |  |  |  |
| Security |  |  |  |
| Hardware / Fabrication |  |  |  |

> Always verify manufacturing Gerbers and safety creepage against the exact
> vendor datasheet revision before ordering boards. See
> `docs/legal/ENGINEERING-DISCLAIMERS.md`.
