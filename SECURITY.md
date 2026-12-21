# Security Policy

## Supported Versions

Only the latest release version (`package.json`) receives security fixes and hardening updates.

## Reporting a Vulnerability

If you discover a security vulnerability (XSS, CSV/ZIP injection, prototype pollution, WASM memory/overflow issue, or unsafe external file parsing), please report it privately via a GitHub Security Advisory rather than opening a public issue.

Please include:
- Affected version and file/module
- Minimal reproduction steps or payload
- Potential impact

## Security Controls in CI

- `npm run security:check -- --warn-inner-html` — blocks `eval()`, `new Function()`, `document.write()`, `.outerHTML =`, and likely hardcoded secrets.
- `eslint` — enforces `no-eval`, `no-implied-eval`, `no-new-func`, and `no-undef`.
- `crates/sim-core` CI — enforces `-D clippy::unwrap_used -D clippy::expect_used -D warnings`.
