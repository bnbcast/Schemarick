# Transport Security, Response Headers & Host Allowlisting

Covers hardening items **0553-0555, 0593, 0594** (and informs **0588**). The
controls below are configured at the hosting/deployment layer; this repository
can only ship the policy, the exact configuration snippets, and the verifier.

## Required response headers

```http
Content-Security-Policy: default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://commons.wikimedia.org https://upload.wikimedia.org; font-src 'self'; connect-src 'self' wss:; media-src 'self' blob: mediastream:; worker-src 'self' blob:; frame-src https:; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(self), microphone=(self), geolocation=(self), serial=(self), bluetooth=(self), usb=(self)
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: credentialless
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

Notes:

- `style-src 'unsafe-inline'` is still required by the React UI's inline style
  props (item 0552 remains open until the CSS extraction refactor).
- `frame-ancestors 'none'` is the clickjacking control; it is ignored in a
  `<meta>` CSP, so it must be a real response header (or pair with
  `X-Frame-Options: DENY`).
- `frame-src https:` is needed for sandboxed datasheet PDF previews.
- COEP `credentialless` keeps cross-origin datasheet iframes working; use
  `require-corp` only after auditing every embedded resource.

## HTTPS-only + HSTS (0593)

1. Redirect every `http://` request to `https://` with a 301 at the edge.
2. Send `Strict-Transport-Security: max-age=31536000; includeSubDomains` on the
   HTTPS response (add `preload` only after the whole domain tree is HTTPS and
   you intend to submit to hstspreload.org).
3. Never serve the app over plain HTTP except `localhost` development.

## Platform snippets

nginx:

```nginx
server {
  listen 80;
  server_name example.com;
  return 301 https://$host$request_uri;
}
server {
  listen 443 ssl http2;
  server_name example.com;
  add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
  add_header X-Content-Type-Options nosniff always;
  add_header Referrer-Policy strict-origin-when-cross-origin always;
  add_header Permissions-Policy "camera=(self), microphone=(self), geolocation=(self), serial=(self), bluetooth=(self), usb=(self)" always;
  add_header Cross-Origin-Opener-Policy same-origin always;
  add_header Cross-Origin-Embedder-Policy credentialless always;
  add_header Content-Security-Policy "default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://commons.wikimedia.org https://upload.wikimedia.org; font-src 'self'; connect-src 'self' wss:; media-src 'self' blob: mediastream:; worker-src 'self' blob:; frame-src https:; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'" always;
  root /srv/schemarick/dist;
  try_files $uri /index.html;
}
```

Caddy (HSTS/redirect are automatic for HTTPS sites):

```caddyfile
example.com {
  header {
    X-Content-Type-Options nosniff
    Referrer-Policy strict-origin-when-cross-origin
    Permissions-Policy "camera=(self), microphone=(self), geolocation=(self), serial=(self), bluetooth=(self), usb=(self)"
    Cross-Origin-Opener-Policy same-origin
    Cross-Origin-Embedder-Policy credentialless
    Content-Security-Policy "default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://commons.wikimedia.org https://upload.wikimedia.org; font-src 'self'; connect-src 'self' wss:; media-src 'self' blob: mediastream:; worker-src 'self' blob:; frame-src https:; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'"
    Strict-Transport-Security "max-age=31536000; includeSubDomains"
  }
  root * /srv/schemarick/dist
  try_files {path} /index.html
  file_server
}
```

Netlify (`public/_headers`):

```text
/*
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(self), microphone=(self), geolocation=(self), serial=(self), bluetooth=(self), usb=(self)
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: credentialless
  Content-Security-Policy: default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://commons.wikimedia.org https://upload.wikimedia.org; font-src 'self'; connect-src 'self' wss:; media-src 'self' blob: mediastream:; worker-src 'self' blob:; frame-src https:; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'
```

GitHub Pages cannot send custom response headers, which is why `index.html`
carries a meta CSP; HSTS and clickjacking protection are not possible there.
Move to a header-capable host for industrial deployments.

## allowedHosts hardening (0594)

`vite.config.mjs` currently sets `server.allowedHosts: true`, which disables
Vite's Host-header check and enables DNS-rebinding against the dev server. The
file is owned by another worker; the exact proposed change is:

```diff
-    server: { host: '0.0.0.0', port: 3000, allowedHosts: true },
+    server: {
+      host: '127.0.0.1',
+      port: 3000,
+      allowedHosts: ['localhost', '127.0.0.1', '[::1]']
+    },
+    preview: {
+      host: '127.0.0.1',
+      allowedHosts: ['localhost', '127.0.0.1', '[::1]']
+    },
```

If LAN access is needed for hardware testing, add the single exact hostname
(`my-laptop.lan`) instead of `true`; never ship a permissive allowlist in
non-local environments.

## Container runtime (0595)

The runtime image already uses `USER node` (verified by CI). Run it with a
read-only root filesystem and dropped capabilities:

```bash
docker run --rm -p 8080:8080 \
  --read-only --tmpfs /tmp \
  --cap-drop=ALL --security-opt=no-new-privileges \
  --pids-limit=128 --memory=512m \
  schemarick
```

`node --experimental-strip-types scripts/check-container-hardening.ts --run "docker run ..."` validates
both the Dockerfile and the run command.

## Notes on the in-repo static server

`scripts/serve-dist.mjs` currently sends `script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'`,
which is weaker than the shipped meta CSP. Running the verifier against it:

```
[headers] http://127.0.0.1:8123/ -> 200
  ERROR csp-unsafe-eval: script-src allows 'unsafe-eval'.
  ERROR csp-unsafe-inline-script: script-src allows 'unsafe-inline'.
  WARN csp-style-unsafe-inline: style-src allows 'unsafe-inline' (documented React inline-style limit).
```

The server owner should tighten `script-src` to `'self' 'wasm-unsafe-eval'` and
add HSTS/COOP/COEP at the edge.

## Data retention (0588)

- Signaling payloads are validated in memory and never persisted.
- Projects, comments, and notes stay in the user's browser storage until deleted;
  no Schemarick telemetry or analytics upload exists.
- Collaboration traffic must use `wss:` (TLS in transit); plain `ws:` is allowed
  only on loopback. No backend is hosted from this repository, so no server-side
  retention schedule is defined; any future backend must publish one before
  enabling sharing.

## Verification

```bash
node --experimental-strip-types scripts/check-security-headers.ts https://example.com --require-hsts
node --experimental-strip-types scripts/post-deploy-health.ts https://example.com --require-csp
node --experimental-strip-types scripts/check-container-hardening.ts
```
