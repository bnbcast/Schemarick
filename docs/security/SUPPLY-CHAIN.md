# Supply-Chain Hardening Policy

Covers hardening items **0574-0582** and **0597** in
`docs/HARDENING-1000.md`. This document states the policy and the tooling that
exists in the repository, including the `.github/` workflow wiring.

## CI dependency and vulnerability gates

| Gate | Command | Status |
|---|---|---|
| Runtime JS advisories | `npm audit --omit=dev` (fails on high/critical) | Done (`ci.yml`, `nightly.yml`) |
| Rust advisories | `cargo audit` on `crates/sim-core/Cargo.lock` | Done (`rust-sim-core.yml`, `nightly.yml`) |
| Static sinks / secrets | `npm run security:check` | Done (CI + `.githooks/pre-commit`) |
| License compatibility | `node --experimental-strip-types scripts/audit-licenses.ts --include-dev` | Done (npm gated in `ci.yml`; Rust report in `nightly.yml`) |
| SBOM | `node --experimental-strip-types scripts/generate-sbom.ts --release-dir sbom` | Done (`deploy.yml` publishes CycloneDX + SPDX + sha256 per release) |

Never merge a high/critical runtime advisory without either an upgrade or a
written, time-boxed exception in the release notes.

## GitHub Actions pinning (0576)

Policy: **every third-party action must be pinned to a full 40-character commit
SHA**, with the human-readable version in a trailing comment:

```yaml
- uses: actions/checkout@b4ffde65f46336ab88eb53be808477a3936bae11 # v4.1.1
```

Rules:

1. No floating tags (`@v4`, `@main`, `@latest`) for any action that executes code.
2. Dependabot/Renovate updates the SHA and the comment together.
3. First-party actions (`actions/*`) are pinned too; the SHA is the trust anchor.
4. A review step checks the SHA against the upstream release before merging.

All `.github/workflows/*.yml` actions are pinned to 40-character SHAs with the
version in a trailing comment; Dependabot updates the SHA and comment together.

## Least privilege (0577)

Every workflow starts from `permissions: contents: read` and each job adds only
the scopes it needs (`pages: write`, `id-token: write`, `issues: write`, ...).
The default `GITHUB_TOKEN` must never be write-all. Every workflow now has a
top-level `contents: read` default and each job declares its own scopes (deploy:
`pages: write` + `id-token: write`; issue-reporting jobs: `issues: write`).

## Automated dependency updates (0578)

Dependabot is configured for npm, Cargo, GitHub Actions, and Docker in
`.github/dependabot.yml`, with grouped security updates plus grouped minor/patch
version updates. Dependabot pull requests run the regular `ci.yml` workflow.

## Secret scanning (0582)

- CI runs `npm run security:check`, which fails on known credential shapes
  (GitHub, OpenAI, AWS, Google, Slack tokens and private keys).
- `.githooks/pre-commit` runs the same scan locally (`git config core.hooksPath .githooks`).
- `.env`, `.env.*` (except `.env.example`), certificates, and key stores are gitignored.

## SRI and self-hosted assets (0580/0581)

`scripts/audit-external-assets.ts` scans shipped HTML/CSS. Fonts, icons, and
scripts are self-hosted; there are no third-party `<script>`/stylesheet/font
loads, so SRI is not applicable to the current shell. The only third-party
origins in `index.html` are Wikimedia preconnect hints used by the catalog photo
feature, so a strict "zero third-party request" claim is not made.

## Source maps (0592)

`scripts/check-sourcemap-leak.ts` fails if a shipped file references a source
map, or a map embeds credentials or developer-local paths. `dist/` contains
hidden maps (no `sourceMappingURL`); `deploy.yml` uploads them as a private
artifact and deletes them from the Pages artifact. Run with `--strict` against
the final deploy artifact to also require zero `.map` files.

## SBOM (0579)

`scripts/generate-sbom.ts` emits CycloneDX 1.5 or SPDX 2.3 JSON from
`package-lock.json` and `Cargo.lock`, sorted and deduplicated for reproducible
artifacts (`SOURCE_DATE_EPOCH` supported). `deploy.yml` generates the SBOM with
`SOURCE_DATE_EPOCH=$(git log -1 --format=%ct)` and uploads `sbom/` as a
90-day release artifact on every production deployment.

## License audit (0597)

`scripts/audit-licenses.ts` accepts MIT, Apache-2.0, BSD-2/3-Clause, ISC, 0BSD,
Unlicense, CC0-1.0, MIT-0, Blue Oak, Zlib, and WTFPL; MPL/LGPL/CC-BY are reported
for human review and GPL/AGPL/SSPL/BUSL are denied. npm licenses are read from
the lockfile plus `node_modules`; Rust licenses require `cargo metadata`
(`--rust-metadata <file>`) because `Cargo.lock` has no license field. `ci.yml`
runs the npm audit with `--strict`; `nightly.yml` generates `cargo metadata` and
runs the combined audit as a report until a cargo-capable maintainer signs off
on the unknown/review buckets.

## Verification

```bash
npm run security:check
node --experimental-strip-types scripts/audit-licenses.ts --include-dev
node --experimental-strip-types scripts/generate-sbom.ts --out sbom.cdx.json
node --experimental-strip-types scripts/generate-sbom.ts --release-dir release/sbom
node --experimental-strip-types scripts/audit-external-assets.ts --root .
node --experimental-strip-types scripts/check-sourcemap-leak.ts --dir dist
node --experimental-strip-types scripts/audit-dependencies.ts --npm
```

## Exact workflow steps for the CI owners

`.github/workflows/**` is owned by the release maintainers; these are the
commands to add once the items above are to be closed.

**0574 - runtime advisory gate (pull_request + push):**

```yaml
- name: npm audit (runtime, high+)
  run: node --experimental-strip-types scripts/audit-dependencies.ts --npm --min-severity high
```

**0575 - Rust advisory gate (push + nightly):**

```yaml
- name: Cargo audit
  run: |
    cargo generate-lockfile --manifest-path crates/sim-core/Cargo.toml
    cargo install cargo-audit --locked
    node --experimental-strip-types scripts/audit-dependencies.ts --cargo --min-severity high
```

**0579 - SBOM per release:**

```yaml
- name: Generate SBOM (CycloneDX + SPDX + checksums)
  run: node --experimental-strip-types scripts/generate-sbom.ts --release-dir sbom
- name: Upload SBOM
  uses: actions/upload-artifact@<pinned-sha> # v4
  with:
    name: sbom
    path: sbom/
    retention-days: 90
```

**0576 - pin actions:** resolve each tag once and commit the SHA:

```bash
gh api repos/actions/checkout/commits/v4 --jq .sha
# then: uses: actions/checkout@<sha> # v4.x.y
# or run: npx pinact run   (updates every workflow in place)
```

**0577 - least privilege:** each workflow starts with

```yaml
permissions:
  contents: read
```

and each job adds only what it needs (`pages: write`, `id-token: write`,
`issues: write`, `pull-requests: write`).

**0578 - grouped Dependabot:**

```yaml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule: { interval: weekly }
    groups: { npm-security: { applies-to: security-updates } }
  - package-ecosystem: cargo
    directory: /crates/sim-core
    schedule: { interval: weekly }
  - package-ecosystem: github-actions
    directory: /
    schedule: { interval: weekly }
```

**0599 - header verification against the preview server:**

```yaml
- name: Security headers (preview)
  run: |
    node scripts/serve-dist.mjs &
    SERVER_PID=$!
    trap "kill $SERVER_PID" EXIT
    for i in $(seq 1 30); do curl -sf http://127.0.0.1:8080/healthz && break; sleep 1; done
    node --experimental-strip-types scripts/check-security-headers.ts http://127.0.0.1:8080/
```

This step currently fails against `scripts/serve-dist.mjs` because its
`script-src` still allows `'unsafe-inline'` and `'unsafe-eval'` and it does not
send HSTS/COOP/COEP; fix the server or the check stays red.

