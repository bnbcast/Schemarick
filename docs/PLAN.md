# Schemarick Studio — Plan & Architecture

Current as of **3.5.2** (`package.json`). Historical roadmap items live in
`docs/ROADMAP-1000.md`; production hardening is tracked in `docs/HARDENING-1000.md`.

## Product

Schemarick is an electronics encyclopedia, live circuit simulator, and
schematic/PCB Studio in one React + Vite SPA:

- **Encyclopedia** — 13,195 addressable components (810 hand-written core
  articles expanded by deterministic permutations) with pinouts, specs,
  datasheet links, and mini simulations.
- **Circuit Studio** — drag-and-place parts, pin-to-pin wiring, 10 Hz nodal
  simulation (JS solver + Rust/WASM core), serial monitor, plotter, sketch
  interpreter, JSON export/import, share links, BOM CSV.
- **Schematic & PCB Studio** — schematic capture, ERC, PCB layout with DRC,
  autorouter, board outlines, layer stack, Design Manager, Library Browser,
  Industrial Engineering Console, 3D/photo views, and fabrication exports
  (Gerber, Excellon, CPL, BOM, IPC-D-356, DXF, STL, KiCad, SPICE).

The app is local-first and works as a static deployment (hash routing).

## Run

```bash
npm ci
npm run dev        # http://localhost:3000
npm run typecheck
npm run test:unit
npm test
npm run build      # dist/
npm run preview
```

Requires Node 22+ for `--experimental-strip-types`. Optional Rust toolchain +
`wasm-pack` for the WASM core.

## Architecture

| Path | Role |
|---|---|
| `src/core/` | Pure catalog, learning, and logic core (typed facade + types). |
| `src/app/` | React shell, router, Home/Explore/Article/Projects/Profile, ErrorBoundary. |
| `src/Studio.tsx` + `src/studio/` | Circuit engine, SVG canvas, Schematic/PCB/3D Studio, industrial engine, diagnostics, domain helpers (`batch1–7`, `roadmap-integration`). |
| `src/sketch.ts`, `src/studio-sim.ts` | Arduino-subset interpreter and simulation engine. |
| `src/wasm/` | WASM loader with pure-JS fallback. |
| `crates/sim-core/` | Zero-dependency, no-panic Rust solver and EDA core (DRC/ERC, Gerber, Excellon, KiCad, Fritzing, SPICE, CRDT, geometry, …). |
| `src/styles/` | Design tokens, themes, accessibility rules. |
| `scripts/` | Build, sitemap, icons, bundle budget, version sync, datasheet verification, security scan. |
| `tests/` | Smoke suite (`npm test`) plus Node unit suites (`npm run test:unit`). |
| `docs/` | Roadmap, hardening backlog, SRE/compliance/release governance, ADRs, guides. |
| `legacy/` | Pre-framework vanilla reference (not built). |

Layering rule: `src/core` → `src/wasm` → `src/studio` domain helpers → UI.

## Simulation model

Two-pass 10 Hz tick: rails pass (fixed sources, short detection) then behaviour
pass (MCU sketch modes, 555 astable, regulator dropout, sensor/actuator models),
followed by a resistive nodal solve. Floating nets stay `null` (dashed wires).
This is a behavioural + resistive model, not a certified SPICE engine.

## Data & features

- 13,195 catalog entries, 810 core articles.
- 8 pre-wired presets, 12-project curriculum.
- Projects saved in `localStorage`/IndexedDB, with autosave recovery.
- Diagnostics: structured log ring, redaction, support bundle, consent-gated
  error tracking (`src/studio/diagnostics.ts`).

## Quality gates

- `npm run typecheck` (strict TypeScript).
- `npm run test:unit` and `npm test`.
- `npm run security:check -- --warn-inner-html`.
- Rust: `cargo test` + clippy `-D warnings -D clippy::unwrap_used -D clippy::expect_used`.
- Bundle budget (`npm run build:budget`).
- Release governance: `docs/releases/RELEASE-READINESS-GATE.md`.

## Known limitations

- Generated component variants inherit a rotating family template (disclosed in the UI).
- Simulation is behavioural + resistive, not SPICE; radios are state models.
- Hash routing (`#/c/...`) is not per-page crawlable without prerendered shells.
- No accounts or cloud sync: data lives in the browser and must be exported for backup.
- WASM has memory limits; the JS fallback takes over on failure.

## Roadmap

- `docs/ROADMAP-1000.md` — feature roadmap (1,000 items, complete).
- `docs/HARDENING-1000.md` — industrial production hardening (in progress).
- `docs/risk/RISK-REGISTER.md` — known risks and mitigations.
