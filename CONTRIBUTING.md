# Contributing to Schemarick

## Local Development

- **Node.js:** v22+ (unit tests use `--experimental-strip-types`, so keep pure TS modules free of parameter properties and enums).
- **Install:** `npm ci`
- **Dev server:** `npm run dev`
- **Typecheck:** `npm run typecheck`
- **Lint:** `npx eslint src tests scripts`
- **Security scan:** `npm run security:check -- --warn-inner-html`
- **Unit tests:** `npm run test:unit`
- **Smoke suite:** `npm test`
- **Version check:** `npm run version:check`
- **Production build:** `npm run build`
- **Bundle budget build:** `npm run build:budget`

## Git Hooks (recommended)

Enable the checked-in pre-commit gate once per clone:

```sh
git config core.hooksPath .githooks
# macOS/Linux only, if the hook is not executable:
chmod +x .githooks/pre-commit
```

The hook runs `npm run typecheck`, ESLint with `--max-warnings=0`, the
`.editorconfig` formatting + secret scan (`scripts/precommit-check.ts`), and
`npm run security:check` before a commit is created. You can run the
formatting/secret guard on specific files without committing:

```sh
node --experimental-strip-types scripts/precommit-check.ts src/studio/history.ts
node --experimental-strip-types scripts/precommit-check.ts --self-test
```

## Rust/WASM Core (`crates/sim-core`)

If Rust and `wasm-pack` are installed locally:
- `cargo clippy --manifest-path crates/sim-core/Cargo.toml --lib -- -D warnings -D clippy::unwrap_used -D clippy::expect_used`
- `cargo test --manifest-path crates/sim-core/Cargo.toml`
- `wasm-pack build crates/sim-core --target web --release -- --features wasm`

## Pull Request Expectations

1. Keep `npm run typecheck`, `npm run security:check`, `npm run test:unit`, `npm test`, and `npm run version:check` green.
2. Add regression tests in `tests/hardening.test.ts` (or the relevant domain test file) for bug fixes and security hardening.
3. Update `docs/HARDENING-1000.md` only for items that are genuinely implemented and verified.
