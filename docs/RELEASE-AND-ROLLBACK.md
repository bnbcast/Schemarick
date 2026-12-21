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
--require-cache --require-compression` in `ci.yml`).

## Rollback (0915, 0943)

`deploy.yml` is manually dispatchable with an optional `ref` input, so any previous
tag/commit can be rebuilt and redeployed:

```sh
gh workflow run deploy.yml -f ref=v3.5.1
gh run watch
```

Pages keeps the previous deployment until the new one succeeds, so a failed
rollback leaves the site untouched. Runbook drill (not yet executed):

1. Pick the last known-good tag: `git tag --sort=-v:refname | head -1`.
2. Dispatch `deploy.yml` with that ref; note the start time.
3. Verify `https://bnbcast.github.io/Schemarick/` loads and `/healthz`-equivalent
   asset checks pass (the workflow's post-deploy health check).
4. Record wall-clock time; the target is < 5 minutes.

### Staged rollout / canary (0915)

GitHub Pages has a single production deployment per environment: no percentage
rollout, no instant traffic shift, no canary. True canary requires an edge provider
with gradual deployments (e.g. Cloudflare Pages deployments API or a load balancer
splitting two origins). Until then, the supported model is **deploy, verify,
rollback**, using the immutable Pages deployment history.

## Mirror / backup deployment (0950)

Recommended standby, cheapest first:

1. **Artifact mirror:** for every release tag, keep the built `dist/` (or the
   container image) attached to the GitHub release. `deploy.yml` already uploads
   `sourcemaps` and `bundle-stats`; add `dist` to the release workflow when
   releases are cut. This guarantees an offline copy of exactly what shipped.
2. **Static mirror:** connect the same repository to Cloudflare Pages or Netlify
   (build command `npm run build`, output `dist/`, env `VITE_BASE=/`). Both serve
   the app at their own URL with zero server maintenance.
3. **DNS failover (only with a custom domain):** keep the primary CNAME at a low
   TTL (60 s) and point it at the mirror when the primary host is down. Verify the
   mirror with `scripts/post-deploy-health.ts <mirror-url>`.
4. **Container standby:** for air-gapped/on-prem customers, the `Dockerfile` image
   is the mirror; push it to the customer registry and run behind their ingress.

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

To make tags immutable and artifacts verifiable:

1. **Immutable tags:** GitHub repository ruleset → target tags matching `v*` →
   block deletion and non-fast-forward updates.
2. **Checksums:** release workflow writes `SHA256SUMS` over `dist/` and the
   container image digest, attached to the release.
3. **Signing:** `cosign sign-blob --yes dist.tar.gz` (keyless via GitHub OIDC) and
   `cosign sign <image>@<digest>` for the container.
4. **SLSA provenance:** `slsa-framework/slsa-github-generator` must be pinned to a
   verified commit SHA; do not add it until the SHA is reviewed.
5. **Deploy only signed artifacts:** `deploy.yml` should refuse a tag whose
   signature/provenance does not verify (`cosign verify-blob --certificate ...`).

These steps need repository admin rights and release secrets, so 0926/0948 are
listed as blocked with this plan as the deliverable.
