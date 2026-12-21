# API Contract (CLI / SDK / Headless)

Covers hardening item **0978** (conditional: applies when headless automation is exposed externally).

## Current state

There is **no external headless API**. The package is private and the TypeScript CLIs in `scripts/` are internal build helpers. The only public automation surface today is the npm script names in `package.json`:

| Script | Behaviour |
|---|---|
| `npm run typecheck` / `lint` | strict TS check |
| `npm run test:unit` / `test` | Node test suites |
| `npm run build` / `build:budget` | Vite build (+ budget check) |
| `npm run preview` | serve dist |
| `npm run sitemap` / `icons` | generate sitemap / icons |
| `npm run sync-version` (`--check`) | sync or verify versions |
| `npm run verify:datasheets` (`:strict`) | datasheet checks |
| `npm run security:check` | security scan |

These are development commands, not a compatibility contract.

## Contract rules for any future external API

1. **Versioned** (`/v1/...` or `@schemarick/sdk@1`), semver for SDKs.
2. **Documented schema** for requests/responses (JSON Schema or OpenAPI), checked in.
3. **Deprecation**: 6 months or two minor versions, whichever is longer.
4. **Breaking change** only in a major version.
5. **Stable exit codes** and machine-readable errors for CLIs.
6. **No private data** in logs; redact paths and secrets.
7. **Deterministic outputs** for the same input and version.
8. Contract tests in CI against the published spec.

Example error envelope:

```json
{ "error": { "code": "INVALID_INPUT", "message": "board outline is not closed", "details": { "field": "outline" } } }
```

## Status

No external API exists, so there is nothing to version yet. This document is the policy for the first exposure; the checkbox stays open.
