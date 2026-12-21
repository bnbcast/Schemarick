# Quarterly Dependency, Security & License Review

Covers hardening item **0977** (operational: reviews must actually be conducted;
this checklist is the supporting deliverable).

## Cadence

Every quarter, or immediately on a security advisory affecting a dependency.
Owner: maintainer on-call. Output: a short review record in `docs/sre/reviews/`.

## JS / npm

1. `npm audit --omit=dev` and `npm audit` (record findings).
2. `npm outdated`; decide update/defer for each direct dependency.
3. Confirm lockfile integrity (`npm ci` from a clean checkout).
4. Run `npm run security:check -- --warn-inner-html`.
5. Verify the dependency list is still minimal (React, React DOM, Vite,
   TypeScript, ESLint tooling). Any new dependency needs an ADR.
6. License check: all packages must be MIT/Apache-2.0/BSD/ISC-compatible with
   the MIT license. Record any new license.

## Rust / WASM

1. `cargo audit` (install `cargo-audit` if missing).
2. `cargo outdated --manifest-path crates/sim-core/Cargo.toml`.
3. `cargo deny check licenses` if `cargo-deny` is configured; otherwise review
   `Cargo.lock` licenses manually.
4. Confirm the crate still builds zero-dependency and no-panic:
   `cargo clippy --manifest-path crates/sim-core/Cargo.toml --lib -- -D warnings -D clippy::unwrap_used -D clippy::expect_used`
5. Rebuild WASM and compare size (`wasm-opt -Oz`); record the delta.

## License inventory

- Project license: MIT (`LICENSE`).
- Datasheet PDFs and trademarks are linked, not redistributed.
- Third-party notices: `docs/legal/THIRD_PARTY_NOTICES.txt`.

## Review record template

```md
# Dependency Review YYYY-QN
- npm audit: N advisories (severity breakdown, links)
- cargo audit: N advisories
- Updated packages:
- Deferred packages (reason):
- License changes:
- WASM size delta:
- Action items:
```

## Status

No quarterly review record exists yet in this repository; the checkbox stays
open until the first review is completed and filed.
