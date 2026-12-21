# Build, Bundle Budgets & CI

Schemarick Studio builds with Vite 5 + TypeScript and ships a Rust/WASM simulation
core (`crates/sim-core`). This document covers reproducible builds, bundle budgets,
the PWA service worker contract and the CI workflows.

## Toolchain pinning

| Tool | Pin | Status |
| --- | --- | --- |
| Node.js | `.nvmrc` / `.node-version` = `22.20.0` (read by `actions/setup-node`) | ✅ |
| npm dependencies | `package-lock.json` + `npm ci` everywhere | ✅ |
| Rust toolchain | `rust-toolchain.toml` (`stable`, clippy + rustfmt) | ✅ |
| Rust dependencies | `Cargo.lock` | ❌ not committed (generated in CI by cargo/wasm-pack) |

`rust-toolchain.toml` pins the stable channel that CI installs with
`dtolnay/rust-toolchain`; bump both together. `crates/sim-core/Cargo.lock` cannot
be generated in this environment (no Rust toolchain) and is produced by CI, so
reproducible Rust builds are only partly guaranteed until it is committed from a
machine with cargo (`cargo generate-lockfile --manifest-path crates/sim-core/Cargo.toml`).

## Local commands

```sh
npm ci                     # locked install
npm run dev                # Vite dev server on :3000
npm run typecheck          # tsc --noEmit
npm test                   # smoke suite
npm run test:unit          # unit suites
npm run build              # production build (hidden source maps)
npm run build:budget       # domain + sitemap + build + per-category bundle gate
npm run version:check      # package.json == sw.js == Cargo.toml
```

Rust core:

```sh
cargo clippy --manifest-path crates/sim-core/Cargo.toml --lib -- -D warnings -D clippy::unwrap_used -D clippy::expect_used
cargo test --manifest-path crates/sim-core/Cargo.toml
wasm-pack build crates/sim-core --target web --release -- --features wasm
```

## Bundle budgets (0901–0904)

`vite.config.mjs` runs a `schemarick:bundle-stats` plugin that writes
`node_modules/.cache/schemarick/bundle-stats.json` and `bundle-report.md`
(per-chunk gzip/brotli sizes, module attribution, duplicate-module detection).
`scripts/check-bundle.ts` enforces separate gzip **and** brotli ceilings:

| Category | Contents |
| --- | --- |
| `shell` | entry JS + entry CSS |
| `studio` | Studio core chunk |
| `viewer3d` | 3D viewer / PCB photo pane |
| `catalog` | component catalog data |
| `wasm` | Rust sim-core `.wasm` (512 KiB gzip, matching `rust-sim-core.yml`) |
| `vendor` | React + vendor runtime |
| `hardware-art`, `optional` | generated art and lazy panes |

Manual chunks: `react` (React runtime), `vendor`, `catalog`, `hardware-art`,
`viewer3d`; the build fails on duplicate modules across chunks. CI uploads the
stats/report as the `bundle-stats` artifact.

Source maps are **hidden**: `*.map` files are generated, stripped from the deployed
Pages artifact and uploaded as a private `sourcemaps` artifact instead.

## CI workflows

| Workflow | Trigger | Purpose |
| --- | --- | --- |
| `ci.yml` | PR, push, manual | typecheck, lint, smoke + unit tests, coverage, build + budgets, dist/SEO/PWA checks, container build + strict health check |
| `deploy.yml` | push to main/master, manual (`ref` input) | builds WASM + frontend, deploys Pages, post-deploy health check |
| `rust-sim-core.yml` | Rust changes | clippy, tests, WASM build, 512 KiB WASM budget |
| `verify-datasheets.yml` | daily + manual | datasheet link/security verification, audit artifacts |
| `nightly.yml` | nightly + manual | `npm audit`, `cargo audit`, Rust parser fuzzing + soak, frontend soak, datasheet verification, failure issue |

`npm ci` (never `npm install`) is used in every workflow that installs dependencies.
All workflows cancel superseded runs via `concurrency`.

Post-build gates in `ci.yml` (all run from the repo root):

```sh
node --experimental-strip-types scripts/check-bundle.ts        # in build:budget
node --experimental-strip-types scripts/check-dist.ts          # dev URLs, local paths, orphan assets, tracked dist, dev markers
node --experimental-strip-types scripts/check-seo.ts           # robots.txt + sitemap + canonical/OG (PNG fallback)
node --experimental-strip-types scripts/check-pwa.ts           # SW caches, update prompt + manifest
node --experimental-strip-types scripts/check-crossplatform.ts # npm scripts are shell-agnostic
```

`scripts/ci-summary.ts` writes the Actions step summary: bundle totals and the
delta against `scripts/bundle-baseline.json` (refresh with `--write-baseline`),
unit test counts, coverage, the DRC parity-corpus pass rate and the WASM size.

Datasheet audits upload as `datasheet-audit-<sha>` (and `nightly-datasheet-audit`)
for 90 days; diff two releases with
`node --experimental-strip-types scripts/diff-datasheet-audit.ts old.json new.json --fail-on-regression`.

## Branch protection on `main` (0908)

Branch protection is a repository setting and cannot be stored in git. Required
checks should be:

- `CI / build-test`
- `CI / container`
- `Rust sim-core CI / check-and-test`
- `Daily Datasheet Verification & Security Audit / verify-datasheets`
- at least one approving review (CODEOWNERS applies)

Apply with GitHub CLI (admin rights required). `verify-datasheets.yml` runs daily,
not per PR, so either add a PR trigger to it or omit it from required checks:

```json
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["CI / build-test", "CI / container", "Rust sim-core CI / check-and-test"]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": { "required_approving_review_count": 1 },
  "restrictions": null
}
```

```sh
gh api -X PUT repos/{owner}/{repo}/branches/main/protection --input protection.json
```

## Service worker / PWA

`public/sw.js` uses versioned cache names (`schemarick-static-v<version>`,
`schemarick-runtime-v<version>`), deletes stale `schemarick-*` caches on activate,
never caches API/auth/collaboration traffic (or authenticated requests), and falls
back to `application/wasm` MIME for offline WASM.

**Update prompt (0911):** a new worker installs and then *waits*; `src/main.tsx`
listens for `updatefound`/`controllerchange` and shows a non-blocking
"New version available — Reload to update" banner. `SKIP_WAITING` is posted only
when the user accepts, so an update never force-reloads mid-edit.
`scripts/check-pwa.ts` enforces this contract.

## SPA fallback per host (0921)

`gen-path-shells.ts` (part of `build:budget`) writes per-route `index.html` shells
and a bootable `dist/404.html` for GitHub Pages, plus `dist/_redirects` and
`dist/_headers` for Netlify and Cloudflare Pages:

- **GitHub Pages:** unknown paths get `404.html` (app shell); known routes are 200 shells.
- **Netlify / Cloudflare Pages:** `/*  /index.html  200` (base-prefixed for subpath deploys)
  falls back to the shell; `_headers` adds immutable caching for `/assets/*` and
  `no-cache` for `index.html`, `sw.js`, `manifest.webmanifest` and `/wasm/*`.

Existing files win over the rewrite, so hashed assets are never shadowed. The
generator asserts the 404 shell contains the root mount and module entry.

## Open-graph preview (0939)

`public/og-image.png` (1200×630, committed) is the meta-tag image because Slack,
Teams and most social crawlers do not render SVG. `public/og-image.svg` remains
the design source; regenerate the PNG on Windows with
`powershell -ExecutionPolicy Bypass -File scripts/gen-og-image.ps1`.
`check-seo.ts` validates the PNG header/dimensions and that
`og:image`/`twitter:image` point at the PNG (absolute URL, rewritten per domain by
`apply-domain.ts`).
