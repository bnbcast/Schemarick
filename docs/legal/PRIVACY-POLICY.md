# Privacy Policy

> **Status:** draft v0.1 (2026-12-20). This is a good-faith engineering draft, not
> legal advice. It must be reviewed by counsel before publication.

## Summary

Schemarick Studio is **local-first**: it runs entirely in your browser and has no
account system or backend. Your projects stay on your device unless you export or
share them yourself. Telemetry is **off by default**.

## Data the app stores on your device

| Data | Storage | Purpose |
|---|---|---|
| Projects / autosaves | `localStorage`, IndexedDB | Reopen your work |
| Circuit and PCB state | in-memory + autosave | Editing |
| Maker profile, captures, photos | IndexedDB / `localStorage` | Optional local features |
| Diagnostic log ring | in-memory (max 200 entries by default) | Support bundle |
| Git VCS repository data | IndexedDB / local | Local version control |

Nothing above is uploaded by the app.

## Data that can leave your device

1. **Optional error tracking** — only after you explicitly opt in. Payloads are
   limited to environment metadata (session ID, app version, commit, browser/OS
   family, WASM mode, an error message). Schematics, net names, MPNs, BOMs, and
   source code are prohibited and scrubbed. See
   `docs/observability/TELEMETRY-DATA-CATALOG.md`.
2. **User-initiated exports/shares** — project JSON, Gerber, BOM, CSV, share
   links, and Support Bundles are created only when you ask for them.
3. **External content** — component images load from Wikimedia Commons and
   datasheet links open the manufacturer's site. Those servers see your IP
   address, as with any web request. The app makes no other background calls.
4. **Hosting** — when served from GitHub Pages (or another host), the host may
   log standard request data (IP, user agent) under its own policy.

## What we never collect

Proprietary schematics, PCB layouts, net names, MPNs, BOM contents, project
files, or source code. No advertising identifiers, no cross-site tracking, no
sale of personal data.

## Your controls

- Clear all local data: browser "clear site data" for the app origin, or delete
  projects inside the app.
- Export your data: JSON / KiCad / Gerber / CSV (see `DATA-PORTABILITY.md`).
- Withdraw telemetry consent at any time in the telemetry settings; the
  default is already denied and nothing is queued while off.
- Do Not Track / Global Privacy Control: no tracking runs by default, so there
  is nothing to opt out of.

## Children

The app is not directed at children under 13 and collects no personal data by
default.

## Changes and contact

Material changes are recorded in `CHANGELOG.md`. Questions or privacy reports:
open an issue at the project repository, or use the security advisory channel
for sensitive reports (`SECURITY.md`).
