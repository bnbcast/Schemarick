# Schemarick

**Electronics encyclopedia & circuit simulator** — Wikipedia-grade component articles
(lead, infobox, TOC, pinouts, specs, official datasheet PDFs) fused with a
Wokwi/Tinkercad-style live circuit studio, in a macOS-principled UI (vibrancy sidebar,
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
| `logic.js` | Pure UMD core: calculators, resistor color bands, nodal solver. Imported by app + Node tests. |
| `data.js` | Pure UMD core: 42 core articles, permutation generator (10,128 entries), 8 studio presets, 12 projects. |
| `src/App.jsx` | React shell: hash router, Home, virtualized Explore (10k rows @60fps), Wikipedia Article, Tools, Projects, About, ⌘K palette. |
| `src/Studio.jsx` | Circuit engine: nets (union-find), two-pass tick, SVG canvas, inspector, serial/plotter/code docks. |
| `styles.css` | macOS design tokens, vibrancy/glass, light+dark, coarse-pointer targets, reduced-motion. |
| `test-smoke.js` | `node test-smoke.js` — asserts ≥10,000 unique slugs, https datasheets, golden values, preset pin resolution. |
| `scripts/` | `generate-sitemap-core.mjs` (sitemap), `gen-icons.mjs` (pure-Node PNG icons). |
| `legacy-app.js` | Pre-framework vanilla reference implementation (kept for history; not built). |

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
