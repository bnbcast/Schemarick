# Release, Rollback, Mirrors & Desktop Packaging

This is the operational runbook for the items in Domain 19 that depend on
repository settings, signing keys or infrastructure rather than code.

## Deployment targets

| Target | Status | Notes |
| --- | --- | --- |
| GitHub Pages (`https://bnbcast.github.io/Schemarick/`) | primary | `deploy.yml`; headers/caching controlled by GitHub |
| Self-hosted container (`Dockerfile`) | optional | `node scripts/serve-dist.mjs`; full CSP, caching, brotli/gzip |
| Mirror / standby | documented below | for CDN or host outages (0950) |

### Why headers differ

GitHub Pages ignores custom headers, so `index.html`/`sw.js`/`manifest` get the
Pages default TTL (~10 min) and hashed assets are not `immutable`; CSP cannot be
set at all. The container image serves the same `dist/` with
`Cache-Control: immutable` on hashed assets, `no-cache` on the shell, a real CSP,
`application/wasm`, brotli/gzip negotiation and SPA fallback
(`scripts/serve-dist.mjs`, verified by `scripts/post-deploy-health.ts --require-csp
--require-cache --require-compression` in `ci.yml`). The image is multi-stage, pins
`node:22-alpine` by digest, runs as the unprivileged `node` user and strips
npm/corepack/yarn from the runtime stage (`scripts/check-container-hardening.ts`).

## Rollback (0915, 0943)

Every deploy archives its exact Pages tree as the immutable artifact
`release-dist-<sha>` together with `dist.sha256` (and the SBOM/checksums
artifacts). `rollback.yml` downloads a previous artifact by run id, re-verifies
every file against the SHA-256 manifest and redeploys it through Pages without
rebuilding:

```sh
gh workflow run rollback.yml -f run_id=<deploy-run-id> -f artifact=release-dist-<sha>
gh run watch
```

For a rollback *drill*, pass `-f dry_run=true`: it downloads and verifies the
artifact (no deployment) and records the elapsed time in the job summary. The
target is under 5 minutes; the actual wall-clock figure must be observed on a
real run, since it depends on the Pages deployment queue.

Rebuilding a tag through `deploy.yml` is still supported as a fallback:

```sh
gh workflow run deploy.yml -f ref=v3.5.1
gh run watch
```

Pages keeps the previous deployment until the new one succeeds, so a failed
rollback leaves the site untouched.

### Staged rollout / canary (0915)

GitHub Pages has a single production deployment per environment: no percentage
rollout, no instant traffic shift, no canary. True canary requires an edge provider
with gradual deployments (e.g. Cloudflare Pages deployments API or a load balancer
splitting two origins). Until then, the supported model is **deploy, verify,
rollback**, using the immutable Pages deployment history.

## Mirror / backup deployment (0950)

Recommended standby, cheapest first:

1. **Artifact mirror:** every deploy now uploads `release-dist-<sha>` +
   `dist.sha256` (90-day retention) and `sbom` + `release-checksums`; attach the
   same files to the GitHub release when releases are cut for permanent storage.
   This guarantees an offline copy of exactly what shipped, verifiable with
   `scripts/release-checksums.ts --verify`.
2. **Static mirror:** connect the same repository to Cloudflare Pages or Netlify
   (build command `npm run build`, output `dist/`, env `VITE_BASE=/`). Both serve
   the app at their own URL with zero server maintenance; `dist/_redirects` and
   `dist/_headers` are generated for them.
3. **DNS failover (only with a custom domain):** keep the primary CNAME at a low
   TTL (60 s) and point it at the mirror when the primary host is down. Verify the
   mirror with `scripts/post-deploy-health.ts <mirror-url>`.
4. **Container standby:** for air-gapped/on-prem customers, the `Dockerfile` image
   is the mirror; push it to the customer registry and run behind their ingress.

The actual mirror hosting account/DNS record is external infrastructure: it must
be configured by a maintainer with access to Cloudflare/Netlify or the DNS zone.

Health check any mirror before switching:

```sh
node --experimental-strip-types scripts/post-deploy-health.ts https://mirror.example/
```

## Desktop packaging (0930, 0931)

The web build is already a complete offline app (`dist/` + service worker). A
Tauri v2 shell is the intended desktop wrapper because it can load the exact same
`dist/` directory instead of rebuilding the UI:

- `tauri.conf.json`: `build.frontendDist = "../dist"`, no dev server in release.
- Bundle targets: MSI/NSIS (Windows), `.app`/DMG (macOS), AppImage/deb (Linux).
- **Windows signing:** Authenticode certificate (EV or OV) stored in a secret;
  `signtool sign /tr http://timestamp.digicert.com ...`.
- **macOS signing:** Developer ID Application certificate + `notarytool submit
  --wait` + `stapler staple`.
- **Auto-update:** Tauri updater with a minisign keypair; serve `latest.json` and
  signed bundles; keep the previous version installable for rollback.
- Linux packages are unsigned by default; publish SHA-256 checksums at minimum.

None of this can be completed without code-signing certificates, so it remains a
documented plan (the `Dockerfile` is the only packaging path that can be built
hermetically today).

## Release signing & provenance (0926, 0948)

`deploy.yml` now writes `dist.sha256` (SHA-256 over the exact Pages artifact) via
`scripts/release-checksums.ts` and archives it with the release artifacts; the
rollback workflow refuses an artifact whose checksum manifest does not match.

To make tags immutable and artifacts verifiable:

1. **Immutable tags:** GitHub repository ruleset → target tags matching `v*` →
   block deletion and non-fast-forward updates.
2. **Checksums:** done for `dist/`; still to do: container image digest in the
   release notes.
3. **Signing:** `cosign sign-blob --yes dist.tar.gz` (keyless via GitHub OIDC) and
   `cosign sign <image>@<digest>` for the container.
4. **SLSA provenance:** `slsa-framework/slsa-github-generator` must be pinned to a
   verified commit SHA; do not add it until the SHA is reviewed.
5. **Deploy only signed artifacts:** `deploy.yml` should refuse a tag whose
   signature/provenance does not verify (`cosign verify-blob --certificate ...`).

Steps 1 and 3-5 need repository admin rights, release secrets and reviewed action
pins, so 0926 (signing/provenance half) and 0948 remain blocked.
