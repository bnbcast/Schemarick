# Build, Bundle Budgets & CI

Schemarick Studio builds with Vite 5 + TypeScript and ships a Rust/WASM simulation
core (`crates/sim-core`). This document covers reproducible builds, bundle budgets,
the PWA service worker contract and the CI workflows.

## Toolchain pinning

| Tool | Pin | Status |
| --- | --- | --- |
| Node.js | `.nvmrc` / `.node-version` = `22.20.0` (read by `actions/setup-node`) | ✅ |
| npm dependencies | `package-lock.json` + `npm ci` everywhere | ✅ |
| Rust dependencies | `Cargo.lock` | ❌ not committed (generated in CI) |
| Rust toolchain | `rust-toolchain.toml` | ❌ not present; CI uses `dtolnay/rust-toolchain@stable` |

To finish reproducible Rust builds, commit `crates/sim-core/Cargo.lock` and a
`rust-toolchain.toml` pinning the same stable toolchain. Both are outside the scope
of the build-pipeline hardening pass that added the Node pins.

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
| `nightly.yml` | nightly + manual | `npm audit`, `cargo audit`, Rust/frontend soak, datasheet verification, failure issue |

`npm ci` (never `npm install`) is used in every workflow that installs dependencies.
All workflows cancel superseded runs via `concurrency`.

Post-build gates in `ci.yml` (all run from the repo root):

```sh
node --experimental-strip-types scripts/check-bundle.ts        # in build:budget
node --experimental-strip-types scripts/check-dist.ts          # dev URLs, local paths, orphan assets, tracked dist
node --experimental-strip-types scripts/check-seo.ts           # robots.txt + sitemap + canonical/OG
node --experimental-strip-types scripts/check-pwa.ts           # SW caches + manifest
node --experimental-strip-types scripts/check-crossplatform.ts # npm scripts are shell-agnostic
```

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

Still missing for a full "New version available" flow: `src/main.tsx` registers the
SW but does not listen for `updatefound`/`controllerchange` and has no prompt UI.
The SW already accepts `{ type: 'SKIP_WAITING' }`; the page needs to show a
non-blocking banner ("New version available — Reload") and post that message only
when the user accepts, so an update never force-reloads mid-edit. That change is in
`src/` and outside this pipeline pass.
