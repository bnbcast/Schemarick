# Schemarick

**Electronics encyclopedia, circuit simulator, & industrial PCB/Schematic Studio** — reference-grade
component articles (lead, infobox, TOC, pinouts, specs, official datasheet PDFs) fused with a
real-time interactive circuit studio, creative coding & EDA toolset, and a Rust/WASM simulation core.

- **13,195 components**: **810** hand-written core articles (Uno, ESP32, Pico, DHT22, BME280,
  SG90, NE555, OLED, …) deterministically expanded into permutations — E-series resistor/
  capacitor/inductor values × tolerance × voltage/power × package, LEDs, transistors,
  batteries, crystals, switches, MCU/sensor module variants. Every entry is addressable
  (`#/c/<slug>`) with its own pinout/specs and a live mini-simulation widget.
- **Circuit Studio**: drag parts, click-pin-to-wire (orthogonal routing), keyboard wire-by-list
  fallback, 10 Hz two-pass tick over a resistive **nodal-analysis solver** (JS + Rust/WASM core).
  Includes 8 pre-wired presets, serial monitor, plotter, editable Arduino sketch interpreter,
  JSON export/import, shareable links, and BOM CSV.
- **Schematic & PCB Studio**:
  - **Light & dark theme sync**: Schematic auto-switches between crisp `'paper'` (white canvas,
    dark ink) and `'dark'` (plus manual `'blueprint'`); PCB outer canvas matches active app theme
    with no black backdrop box.
  - **Docked `PCB Tools & Layers` sidebar**: collapsible `220px` left column with quick-route
    tools (`W` Track, `V` Via, `E` Copper Pour, `N` Measure), **custom board outline presets**
    (`Standard Rect`, `Rounded Enclosure`, `Circular Badge`, `Uno Shield`, and **150×85 mm Gamepad**),
    and full **13-layer stack** (`All | Copper | Non-Cu | Object` tabs with eye visibility toggles).
  - **Top Menu Bar & mm Rulers**: `File | Edit | Place | View | Design | Route | Tools | Fabrication | Help`
    dropdown bar plus zoom-synced top/left millimeter rulers with live cursor tracking.
  - **Design Manager (`DM`)**: filterable tree of `Components`, `Nets` (click to highlight), and
    `DRC / ERC Issues`.
  - **Searchable Library Browser (`Lib`)**: Engine/Type/Class filters, expandable 27-category tree,
    `SMT` & verified badges, and footprint/category metadata table.
  - **Industrial Engineering Console (`Eng`)**: Net Class manager & classifier, thermal junction
    derating monitor (`Tj`, margin, SOA bar), IPC-2141 microstrip / differential-pair SI & skew
    calculator, BOM lifecycle/single-source risk rollup, pre-fab **Release Gate** (`READY` / `BLOCKED`),
    declarative electrical assertion runner, JSONL audit log, and Markdown sign-off export.
- **Calculators**: Ohm's law, divider, LED resistor, 555 astable, RC, ADC, color-band encoder,
  battery runtime — same equations as the simulator, golden-value tested.
- **1,000-Item Roadmap**: **1,000 / 1,000** items tracked in [`docs/ROADMAP-1000.md`](docs/ROADMAP-1000.md).

## Quick start

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # catalog integrity + calculators + solver + sketch + learn (ESM TypeScript)
npm run test:unit    # Node unit suites: roadmap batches, industrial engine, PCB outlines & UI state
npm run typecheck    # strict TypeScript check (app, node, and test tsconfigs)
npm run lint         # eslint . --max-warnings=0 && npm run typecheck
npm run version:check
npm run build        # production build to dist/
npm run preview      # serve dist/
```

Requires **Node 22+** (uses native `--experimental-strip-types` for `scripts/*.ts` and `tests/*.ts`).
No backend, no accounts — static hosting (HTTPS) is enough.

## Architecture

Native **ESM + TypeScript** across `src/`, `scripts/`, and `tests/` (with parity `.js`/`.jsx`/`.mjs` shims and ESLint rule helpers retained where still needed):

| Path | Role |
|---|---|
| `src/core/` | Pure ESM core (`logic.ts`, `data.ts`, `learn.ts`) plus typed facade (`index.ts`) and type definitions (`*-types.ts`). |
| `src/App.tsx` + `src/app/` | React shell, router, Home, virtualized Explore, Article, Projects, ⌘K palette, Commons photo client. |
| `src/Studio.tsx` + `src/studio/` | Circuit engine, SVG canvas, Schematic/PCB Studio (`SchemPcbView.tsx`, `PcbStudioDock.tsx`, `PcbTopMenuBar.tsx`, `PcbRulers.tsx`, `DesignManagerPanel.tsx`, `LibraryBrowserModal.tsx`, `IndustrialConsole.tsx`), `industrial-engine.ts`, `pcb-custom-shapes.ts`, `batch1–batch7` roadmap modules & `roadmap-integration.ts`. |
| `src/sketch.ts` + `src/studio-sim.ts` | Arduino-subset sketch interpreter & state-parameterised simulation engine (with typed facade `src/runtime-core.ts` and `*-types.ts`). |
| `crates/sim-core/` | Zero-dependency, no-panic Rust/WASM simulation & EDA core (including `batch_core.rs` and `industrial.rs`), built & tested automatically via `.github/workflows/rust-sim-core.yml` and `deploy.yml`. |
| `src/styles/` | Design tokens, vibrancy/glass, light + dark themes, coarse-pointer targets, reduced-motion. |
| `tests/` | Smoke suite (`npm test`) plus Node unit suites (`npm run test:unit`) covering roadmap batches, PCB/geometry, persistence, security, interop, simulation, accessibility and export packages. |
| `scripts/` | TypeScript CLI scripts for domain rewriting, sitemap generation, icons, bundle gate, version sync, and datasheet verification. |
| `docs/` | Roadmap and hardening backlogs (`ROADMAP-1000.md`, `HARDENING-1000.md`), planning (`PLAN.md`), ADRs, SRE/compliance/release/legal governance, and agent roster (`agents.json`). |
| `legacy/` | Pre-framework vanilla reference implementation (not built). |

## Offline / PWA

`public/sw.js` precaches the app shell and runtime-caches hashed assets (versioned by
`SCHEMARICK_VERSION` — synced with `package.json` and `crates/sim-core/Cargo.toml` via
`npm run sync-version`). External datasheet links are never intercepted. Manifest + icons in `public/`.

## CI/CD Workflows (`.github/workflows/`)

- **`deploy.yml`**: builds Rust/WASM `sim-core` via `wasm-pack`, runs `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:unit`, builds `dist/`, and deploys `main` to GitHub Pages.
- **`rust-sim-core.yml`**: runs `cargo clippy` (`-D clippy::unwrap_used -D clippy::expect_used`), `cargo test`, WASM release build, `wasm-pack`, and `wasm-opt -Oz`.
- **`verify-datasheets.yml`**: runs `node --experimental-strip-types scripts/verify-datasheets.ts --strict --write-report` on **Node 22**.

## Production notes

- Production origin is the GitHub Pages URL (`https://bnbcast.github.io/Schemarick`), single-sourced
  in `scripts/apply-domain.ts`. For a custom domain: `SCHEMARICK_BASE_URL=https://your-domain npm run build`
  rewrites canonical/OG/`robots.txt` and regenerates `public/sitemap-core.xml` accordingly.
- Hash routing (`#/c/dht22`) is intentional for zero-server deployment; crawlers collapse
  fragments to `/`.
- Always verify pinouts against the exact vendor datasheet revision before PCB layout.

## License

MIT — see `LICENSE`. Third-party datasheets/trademarks are linked, not redistributed.
