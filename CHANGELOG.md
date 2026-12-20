# Changelog

All notable changes to Schemarick are documented here.
Keep-a-Changelog format; version source of truth is `package.json` (sync `public/sw.js` and `crates/sim-core/Cargo.toml` via `npm run sync-version`).

## [Unreleased]

### Added
- **1,000-item Roadmap Complete** (`docs/ROADMAP-1000.md`): 7 strict, zero-dependency TypeScript modules (`src/studio/batch1-eda-extras.ts` through `batch7-platform-perf-extras.ts`), unified barrel `src/studio/roadmap-integration.ts` re-exported via `src/studio/studio-wiring.ts`, and unit suite `tests/roadmap-batches.test.ts`.
- **Industrial Engineering Engine & Console**: `src/studio/industrial-engine.ts` + `src/studio/IndustrialConsole.tsx` (net class rules & classifier, thermal junction derating, IPC-2141 microstrip / differential impedance & skew budget, BOM lifecycle/single-source risk rollup, pre-fab Release Gate, declarative electrical assertion runner, JSONL audit log, Markdown sign-off export).
- **Industrial PCB Studio UI**:
  - Docked, collapsible **`PCB Tools & Layers`** sidebar (`src/studio/PcbStudioDock.tsx`) with 13-layer stack (`All | Copper | Non-Cu | Object` tabs) and quick-route tools.
  - Parametric custom board outline generator (`src/studio/pcb-custom-shapes.ts`): `Standard Rect`, `Rounded Enclosure`, `Circular Badge`, `Uno Shield`, and **150×85 mm Gamepad** silhouette with mounting holes and mm dimension callouts.
  - Top/left zoom-synced millimeter rulers with live cursor tracking (`src/studio/PcbRulers.tsx`, `src/studio/pcb-ui-state.ts`).
  - Filterable **`Design Manager`** panel (`src/studio/DesignManagerPanel.tsx`) for components, nets, and DRC/ERC findings.
  - Top menu bar (`src/studio/PcbTopMenuBar.tsx`): `File | Edit | Place | View | Design | Route | Tools | Fabrication | Help`.
  - Searchable **`Library Browser`** modal (`src/studio/LibraryBrowserModal.tsx`) with Engine/Type/Class filters, expandable 27-category tree, and `SMT` badges.
- **Rust Core Additions** (`crates/sim-core/src/`): zero-dependency, no-panic `batch_core.rs` (transient RC MNA, partial-pivot linear solver, ironbow thermal mapping, MIDI-to-Hz, PCM-to-ADC) and `industrial.rs` (net class classifier, thermal derating, microstrip impedance, release gate, BOM risk).

### Changed
- **Zero-JS TypeScript & ESM Migration**: migrated `src/Studio.jsx` → `Studio.tsx`, `src/hardware-art.js` → `hardware-art.ts`, `src/core/{data,learn,logic}.js` → `.ts`, `src/sketch.js` → `.ts`, `src/studio-sim.js` → `.ts`, all 10 `scripts/*.mjs` → `.ts`, and all 6 `tests/*.js` → `.ts`. Enabled `"type": "module"` in `package.json`, added typed facades (`src/core/index.ts`, `src/runtime-core.ts`) with `*-types.ts` declarations.
- **CI/CD Fixes**: updated `package.json` `"lint"` to `tsc --noEmit` (eliminating ESLint exit 2 after removing all legacy JS/JSX from `src/`), bumped `verify-datasheets.yml` from Node 20 to Node 22 for `--experimental-strip-types`, and added `npm run test:unit` to `deploy.yml`.

### Fixed
- **Schematic & PCB light/dark theme sync**: `SchemPcbView.tsx` now tracks `data-theme` via `MutationObserver`, auto-switching Schematic between `'paper'` (light) and `'dark'` (while preserving `'blueprint'`) and matching the PCB outer canvas to the active theme.
- **PCB Studio layout polish**: removed the hardcoded `#080c12` black backdrop box around the PCB SVG, docked `PCB Tools & Layers` into its own non-overlapping flex column, and fixed top/left ruler tick label clipping.

## [1.1.0] — pre-changelog baseline

- React + Vite app: Wikipedia-style articles, virtualized 13k catalog, circuit Studio with nodal solver
- Editable Arduino sketch interpreter (setup/loop, editor in Code dock, templates, localStorage persistence)
- Real reference photos (Wikimedia Commons, attributed) with SVG-art fallback
- Datasheet cards with PDF preview, calculators, 12-project curriculum
- PWA manifest + service worker, sitemap-core, bundle budget gate
