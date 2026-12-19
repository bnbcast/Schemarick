# Schemarick

**Electronics encyclopedia & circuit simulator** — reference-grade component articles
(lead, infobox, TOC, pinouts, specs, official datasheet PDFs) fused with a
real-time interactive circuit studio, in a macOS-principled UI (vibrancy sidebar,
traffic lights, ⌘K palette, light/dark themes).

- **10,128 components**: 42 hand-written core articles (Uno, ESP32, Pico, DHT22, BME280,
  SG90, NE555, OLED, …) deterministically expanded into permutations — E-series resistor/
  capacitor/inductor values × tolerance × voltage/power × package, LEDs, transistors,
  batteries, crystals, switches, MCU/sensor module variants. Every entry is addressable
  (`#/c/<slug>`) with its own pinout/specs and a live mini-simulation widget.
- **Circuit Studio**: drag parts, click-pin-to-wire (orthogonal routing), keyboard
  wire-by-list fallback, 10 Hz two-pass tick (rails + behaviour) over a resistive
  **nodal-analysis solver**. 8 pre-wired presets, serial monitor, A0 plotter, equivalent
  Arduino sketches, JSON export/import, shareable links, BOM CSV.
- **Calculators**: Ohm's law, divider, LED resistor, 555 astable, RC, ADC, color-band
  encoder, battery runtime — same equations as the simulator, golden-value tested.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # catalog integrity + calculator goldens + solver cases (node, zero deps)
npm run build      # production build to dist/
npm run preview    # serve dist/
```

Requires Node 18+. No backend, no accounts — static hosting (HTTPS) is enough.

## Architecture

| File | Role |
|---|---|
| `src/core/` | Pure UMD core: `logic.js` (calculators, color bands, nodal solver), `data.js` (catalog, presets, projects), `learn.js` (curriculum & quiz engine). |
| `src/App.jsx` + `src/app/` | React shell, router, Home, virtualized Explore, Article, Projects, ⌘K palette, Commons photo client. |
| `src/Studio.jsx` + `src/studio/` | Circuit engine, SVG canvas, inspector, modals, serial/plotter/code docks, shared helpers & constants. |
| `src/styles/styles.css` | macOS design tokens, vibrancy/glass, light+dark, coarse-pointer targets, reduced-motion. |
| `tests/` | `node tests/smoke.js` (`npm test`) — focused suites for catalog, logic, sketch, studio-sim, and learn. |
| `scripts/` | Build, sitemap, icons, bundle gate, datasheet verification, and agent-roster scripts. |
| `docs/` | Planning roadmap (`PLAN.md`) and agent roster (`agents.json`). |
| `legacy/` | Pre-framework vanilla reference implementation (`legacy-app.js`, `legacy-index.html`; not built). |

## Offline / PWA

`public/sw.js` precaches the app shell and runtime-caches hashed assets (versioned by
`SCHEMARICK_VERSION` — bump it in lockstep with `package.json` on every JS/CSS release).
External datasheet links are never intercepted. Manifest + icons in `public/`.

## Production notes

- Production origin is the GitHub Pages URL (`https://bnbcast.github.io/Schemarick`), single-sourced
  in `scripts/apply-domain.mjs`. For a custom domain: `SCHEMARICK_BASE_URL=https://your-domain npm run build`
  rewrites canonical/OG/`robots.txt` and regenerates `public/sitemap-core.xml` accordingly.
- Hash routing (`#/c/dht22`) is intentional for zero-server deployment; crawlers collapse
  fragments to `/`. For per-article indexing, see PLAN.md roadmap (prerendered shells).
- Always verify pinouts against the exact vendor datasheet revision before PCB layout.

## License

MIT — see `LICENSE`. Third-party datasheets/trademarks are linked, not redistributed.
