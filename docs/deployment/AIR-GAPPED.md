# Air-Gapped & Self-Hosted Deployment

Covers hardening item **0981** (the "air-gapped" half; CMEK is addressed below).

## Why it works

Schemarick Studio is a static SPA with no backend, no accounts, and no required network calls for editing, simulation, or export. You can build it once and serve it from an intranet or a local machine.

## Build once (connected machine)

```bash
npm ci
npm run build          # produces dist/
```

Optional: `VITE_BASE=/schemarick/ npm run build` for a subpath.

Verify the build (`npm run typecheck`, `npm run test:unit`, `npm test`) and record
the artifact hashes (`docs/releases/RELEASE-ARCHIVE.md`). Generate the manifest
with `node --experimental-strip-types scripts/release-checksums.ts --dir dist --out dist.sha256`
and re-verify it on the target with `--verify dist.sha256 --dir dist`.

## Transfer

Copy `dist/` plus the release manifest and checksums to removable media. Verify
SHA-256 on the target machine before serving.

## Serve

```text
dist/ must be served over HTTP(S), not opened as file://,
because ES modules require an origin.
```

Use any static server on the intranet (nginx, IIS, `python -m http.server` for a
lab). No outbound internet is required.

## What degrades offline

- Datasheet links and Wikimedia Commons images are external; they fail cleanly.
- External CDN assets are not used, so the app shell loads.
- Service worker caching still works on the intranet origin.
- Telemetry: off. No error-tracking sink exists in an air-gapped deployment.

## Updates

Repeat build/transfer/serve with the new `dist/`, keeping the previous version
archived for rollback (`docs/sre/DISASTER-RECOVERY-DRILL.md`).

## CMEK / encryption at rest

There is no server-side data store, so there is no cloud KMS to integrate. Data
lives in the user's browser profile and exported files on their machine. For
customer-managed keys, use full-disk encryption (BitLocker, FileVault, LUKS) or
an encrypted volume for the browser profile and project archive; exports can be
encrypted with the organization's tooling (age, GPG, 7-Zip AES). Document the key
custody with the customer.

## Checklist

- [ ] dist artifact hash recorded
- [ ] served over intranet HTTPS
- [ ] no outbound access required for core flows
- [ ] rollback copy retained
- [ ] disk/volume encryption enabled where CMEK is required
