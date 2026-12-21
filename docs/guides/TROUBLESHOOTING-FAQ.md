# Troubleshooting FAQ

Covers part of hardening item **0987**. Version-synced with `package.json` (3.5.2).

## App

**Blank page after deploy.**
Check the base path. GitHub Pages subpath needs `VITE_BASE=/Schemarick/` at build
time; root deploys use `/`. Look at devtools for 404s on hashed assets.

**Old version keeps loading.**
The service worker caches the shell. Hard-reload or unregister the service worker
(devtools → Application → Service Workers), then reload. A new deploy bumps the
version via `npm run sync-version`.

**Studio is slow.**
Close the 3D/PCB photo views, reduce the board size, and check the telemetry pill
(fps / tick ms). Export the Support Bundle for latency percentiles.

## Simulation

**WASM mode shows `js-fallback`.**
The Rust core failed to load or trap; the JS solver is running. This is safe but
slower. Check the console log module `wasm.sim-core` for the reason.

**Floating nets / dashed red wires.**
A net has no driver or is isolated. Add a source (supply pin, battery) or a
ground reference; check that pins actually connect.

**Simulation halts with a short warning.**
Two fixed sources drive the same net (e.g. 5 V and GND). Remove the conflicting
connection.

## Data

**"QuotaExceededError" when saving.**
Browser storage is full. Export projects as JSON, delete old projects/captures,
then retry. Private windows have very small quotas.

**My project disappeared.**
Private browsing, cleared site data, or a different origin/subpath can hide
projects. Check IndexedDB/localStorage for the old origin; restore a JSON export.

**How do I back up everything?**
Export each project as JSON (and keep a Gerber ZIP of critical boards). Browser
storage is not a backup.

## Manufacturing output

**Gerber layers look mirrored/offset.**
Check the board origin and layer polarity in an independent viewer; verify the
outline units (mm vs inch). Do not order until resolved.

**Drill holes are offset from pads.**
Drill and Gerber must share the same origin and units. Re-export both from the
same board revision.

**CPL rotation is wrong at the assembler.**
JLCPCB and others expect different rotation conventions. Compare with the
assembler's viewer and adjust per part; document offsets.

**BOM has wrong quantities.**
Check for duplicate refdes and DNP parts. Export the BOM and CPL from the same
revision.

## Security & privacy

**What is sent to a server?**
Nothing by default. Telemetry is opt-in and consent-gated; images/datasheets
load from external sites when displayed/clicked.

**How do I delete everything?**
Browser site-data settings for the app origin (see `docs/legal/DATA-RETENTION.md`).

## Development

**Typecheck fails after editing a test?**
`tsconfig.json` includes `src` only; tests run via Node type stripping. Run
`npm run test:unit` for test errors.

**Node complains about enums / parameter properties.**
Type stripping does not transform them. Use union types and explicit fields.
