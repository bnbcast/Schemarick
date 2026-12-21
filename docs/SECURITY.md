# Security & Hardening Notes

This document describes the security controls implemented in this repository, how to
verify them, and which controls must be configured at the hosting/deployment layer.
For vulnerability reporting, supported versions, and response expectations see the
root [`SECURITY.md`](../SECURITY.md).

## Content Security Policy (CSP)

`index.html` ships a strict CSP as a `<meta http-equiv="Content-Security-Policy">`
element because GitHub Pages (the current host) cannot set response headers. The
policy blocks `unsafe-eval`, inline scripts, plugin content (`object-src 'none'`),
and third-party script/style/font origins:

```
default-src 'self'; base-uri 'self'; object-src 'none';
script-src 'self' 'wasm-unsafe-eval';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https://commons.wikimedia.org https://upload.wikimedia.org;
font-src 'self'; connect-src 'self' ws://localhost:* ws://127.0.0.1:* wss:;
media-src 'self' blob: mediastream:; worker-src 'self' blob:; frame-src https:;
manifest-src 'self'; form-action 'self'
```

Notes and known limits:

- `style-src` keeps `'unsafe-inline'` because the React UI uses inline style props
  (1,359 `style={{…}}` attributes across TSX today) and the Vite dev server injects
  CSS at runtime. Removing it requires an app-wide refactor to extracted CSS
  (not completed; item 0552 stays open).
- `'wasm-unsafe-eval'` is required to instantiate the `sim-core` WebAssembly module;
  it is narrower than `'unsafe-eval'` and does not permit JavaScript `eval`.
- `frame-ancestors` is ignored in `<meta>` CSP. Clickjacking protection therefore
  requires the response header below (or `X-Frame-Options: DENY`).
- Datasheet PDFs are embedded in sandboxed iframes, hence `frame-src https:`.

### Required response headers (deployment layer)

Hosts that support headers (or a reverse proxy/static server) should send:

```
Content-Security-Policy: default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://commons.wikimedia.org https://upload.wikimedia.org; font-src 'self'; connect-src 'self' wss:; media-src 'self' blob: mediastream:; worker-src 'self' blob:; frame-src https:; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(self), microphone=(self), geolocation=(self), serial=(self), bluetooth=(self), usb=(self)
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: credentialless
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

The self-hosted production server (`scripts/serve-dist.mjs`) sends these headers, and
`scripts/post-deploy-health.ts` verifies the policy in the container CI job (errors are
fatal there under `--require-csp`). The GitHub Pages deployment cannot set response
headers, so HSTS/HTTPS enforcement (0593) remains a reverse-proxy concern documented
in `docs/security/TRANSPORT-HEADERS.md`.

The policy is verified by `scripts/check-security-headers.ts` (pure evaluator covered by
`tests/domain12-scripts.test.ts`): it checks CSP directives, `nosniff`, `Referrer-Policy`,
`Permissions-Policy`, HSTS, COOP/COEP, and clickjacking protection. Run it against an origin:

```
node --experimental-strip-types scripts/check-security-headers.ts https://example.com --require-hsts
```

Delivering these headers on every host is a deployment concern; 0593 (HSTS/HTTPS-only)
remains open until the reverse proxy is configured and verified.
Exact nginx/Caddy/Netlify snippets, the HSTS policy, the `allowedHosts` proposal, and
container run flags live in `docs/security/TRANSPORT-HEADERS.md`.

## Untrusted content handling

- **SVG artwork**: `src/studio/svg-art.ts` exports `sanitizeSvgArtwork()`, an allowlist
  sanitizer that strips `<script>`, `<foreignObject>`, event-handler attributes,
  `javascript:`/`vbscript:` URLs, unsafe CSS, and non-local `url(...)` references before
  artwork is injected into the DOM. Thumbnails and article stage art are sanitized at
  the sink; oversized artwork is rejected (512 KiB / depth / node caps).
- **Markdown and HTML**: `parseSafeMarkdown()` tokenizes only `**bold**`, `*italic*`,
  and `` `code` `` into typed segments. `ArticleView.tsx` renders those segments as
  React nodes, so raw HTML in article text is always displayed as text, never parsed.
  JSON-LD is written with `textContent` from `escapeJsonForInlineScript()` (escapes
  `<`, `>`, `&`, U+2028/9) instead of `dangerouslySetInnerHTML`.
- **URLs**: `safeExternalUrl()` / `safeImageSrc()` in `src/studio/part-generators.ts`
  allow only `https:`, optional `http:`, `mailto:` where appropriate, and safe relative
  paths. `javascript:`, `data:text/html`, `file:`, `blob:`, `vbscript:`, embedded
  credentials, control characters, and disallowed hosts are rejected. Applied to
  article/datasheet links and images, embed iframes, and maker-profile links.
- **Embed snippets**: `buildEmbedIframeHtml()` validates the URL, escapes attributes,
  and adds `sandbox` + `referrerpolicy` by default.
- **Share codes**: `src/studio/share.ts` caps encoded input (2 MB) and decompressed
  output (5 MiB, streamed with cancellation), rejects prototype-polluting keys, and
  validates param/file names.
- **Archive import**: `src/studio/zip.ts` normalizes entry names against zip-slip,
  and `parseZipStoredEntries()` applies that normalization on import plus entry-count
  and total-expanded-size caps.
- **No dynamic code execution**: `npm run security:check` fails on `eval()`,
  `new Function()`, `document.write()`, `.innerHTML =` writes, `.outerHTML =`, and
  likely hardcoded secrets. `App.tsx` and `ArticleView.tsx` no longer use
  `dangerouslySetInnerHTML` (SVG is sanitized, parsed, and imported through the DOM;
  JSON-LD is written with `textContent`). Remaining sinks are in `Studio.tsx`,
  `PinoutPoster.tsx`, and other legacy renderer files, reported as 34 tracked
  `innerHTML` warnings (`--warn-inner-html`, the CI mode) until item 0556 closes.
  `tests/domain12-audits.test.ts` also bans string-bodied timers and verifies shader
  `#include` directives cannot reference paths.

## Sketch sandbox (`compiler-runtime.ts`)

User sketches are interpreted by `src/sketch.ts` (an AST interpreter with a step
budget - user source is never passed to `eval` or `new Function`). For execution in
an isolated Web Worker, `SketchSandboxRunner` supervises a worker speaking a
nonce-authenticated protocol:

- `validateSandboxMessage()` enforces the exact channel/version/nonce/kind/sequence
  schema, rejects unexpected fields, caps message size, and strips prototype keys.
- `buildSketchSandboxBootstrapSource()` generates the worker prelude that blocks
  `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `importScripts`,
  `indexedDB`, `caches`, `localStorage`, and `sessionStorage`; workers already lack
  the parent DOM and cookies. Input is rate-limited and size-capped.
- A watchdog terminates code that stops responding (infinite loops) and a lifetime
  cap bounds total wall time; `SandboxMemoryBudget` plus the prelude's
  `performance.memory` check bound allocations and output (heap enforcement is
  best-effort where the browser does not expose heap usage).

## Shader source guards (`display-shader-helpers.ts`)

`validateShaderSource()` caps GLSL at 64 KiB, rejects NUL/control bytes, and allows
`#include` only for named local chunks (no URLs, absolute paths, or `..`), with an
optional exact chunk allowlist and an include-count cap. `compileShaderGuarded()`
and `ShaderProgramCache` validate before calling `gl.shaderSource`, capture compiler
logs, and delete failed shader objects so hostile shaders cannot hang or leak the GPU
compiler path.

## Hardware access (`src/studio/hardware-bridge.ts`)

- Web Serial/Bluetooth/MIDI prompts require a secure context, a direct user gesture,
  a non-opaque origin, and are refused inside cross-origin frames. Callers may pass an
  exact `allowedOrigins` allowlist.
- `HardwareConsentGate` provides an explicit, single-use approval gate for reconnect
  and flash actions; the bridge has no automatic reconnect or flashing path, so
  hardware is never retried or written without fresh user confirmation.
- WebSocket relays must use `wss:` (plain `ws:` is accepted only on loopback).

## Collaboration (`src/studio/collab-tools.ts`)

- `CollabSignalingGuard` checks the message origin against an allowlist, compares the
  session token in constant time, validates the typed schema (`type`, `roomId`,
  `peerId`, `seq`, `payload`), strips prototype keys and oversized values, enforces a
  64 KiB payload cap, and rate-limits per peer (`SlidingWindowRateLimiter`,
  60 messages / 10 s by default).
- `validateWindowMessageEvent()` does the same for `window` `postMessage` events:
  origin allowlist, expected-sender identity, allowed `type`, size cap, and payload
  sanitization.
- `RoomAccessControl` models Owner / Editor / Viewer membership and is enforced by
  the signaling guard when supplied (wrong room, non-member, or insufficient role is
  rejected). A real multi-user backend still has to host the authoritative instance;
  no backend exists in this repository.
- Signaling endpoints must be `wss:`; `isSecureCollabEndpoint()` accepts plain `ws:`
  only on loopback.

### Transport and data retention

- Collaboration traffic must use `wss:` (TLS in transit); plain `ws:` is loopback-only.
  The production static server sends HSTS and redirects proxied HTTP requests to HTTPS;
  certificate management stays with the deployment. No backend is hosted from this repository.
- Signaling messages are validated in memory and are not persisted.
- Projects, comments, and notes live in the user's browser storage until the user
  deletes them; there is no Schemarick telemetry or analytics upload.
- No collaboration backend exists in this repository, so no server-side retention
  schedule is defined. Any future backend must publish one before enabling sharing.

## Git remote handling (`src/studio/git-vcs.ts`)

- `validateGitRemoteUrl()` accepts only `https://`, `ssh://`, or scp-like
  `git@host:path` remotes, rejects embedded passwords/credentials, control characters,
  and unsupported schemes (`javascript:`, `data:`, `file:`, `http:`).
- Branch and tag names are checked against `git check-ref-format` safety rules
  (`isSafeGitRefName` / `assertSafeGitRefName`), and `redactGitSecrets()` removes
  credentials, tokens, and query secrets before URLs or errors are logged.

## Datasheet verifier command-injection audit (0584)

`scripts/verify-datasheets.ts` uses only `fetch` and `node:fs` - it never spawns a
shell or child process, URLs are parsed and validated hop-by-hop before fetching, and
the workflow passes no `github.event`/user input into `run:` steps (verified by
`tests/domain12-audits.test.ts`). CLI output paths (`--markdown`, `--snapshot`,
`--checksums`) are operator-supplied arguments, not remote input.

## Secrets

- `.env.example` contains placeholders only; `.env`, `.env.*` (except the example),
  keys, certificates, and credential stores are gitignored.
- No API keys, tokens, or passwords are required by the client bundle.
- `npm run security:check` (CI + `.githooks/pre-commit`) scans for credential shapes.

## Supply chain status

Implemented in this repo: secret scanning (`security:check`), SBOM generation
(`scripts/generate-sbom.ts`), license audit (`scripts/audit-licenses.ts`), external
asset audit (`scripts/audit-external-assets.ts`), source-map leakage check
(`scripts/check-sourcemap-leak.ts`), dependency advisory summarizers
(`scripts/audit-dependencies.ts`), container hardening check
(`scripts/check-container-hardening.ts`), and the header policy checker
(`scripts/check-security-headers.ts`). `npm audit`/`cargo audit` CI gating,
Dependabot grouping/validation, SBOM publication, Actions SHA pinning, and
least-privilege workflow review require `.github/` changes and remain **open** - see
`docs/security/SUPPLY-CHAIN.md`.

Penetration testing is governed by `docs/security/PEN-TEST-PROGRAM.md`; no
independent test has been performed yet (0600 open).

## Verification

```
npm run security:check   # static sinks + secret patterns
npm run typecheck        # strict TypeScript (app, scripts, tests)
npm run test:unit        # includes XSS / prototype-pollution / path-traversal regressions
node --experimental-strip-types --test tests/domain12-security.test.ts tests/domain12-audits.test.ts tests/domain12-scripts.test.ts tests/domain12b-security.test.ts
```

