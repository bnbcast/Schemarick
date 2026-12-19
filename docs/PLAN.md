# Schemarick — Plan & Architecture

**Wikipedia × Wokwi/Tinkercad electronics encyclopedia + live circuit simulator.**
React + Vite SPA (hash routing, works from `dist/` static hosting). macOS UI principles:
vibrancy sidebar, traffic-light chrome, grouped inset lists, segmented controls, ⌘K palette,
spring motion, dark/light themes.

## Run

```
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/
npm test         # node test-smoke.js — catalog integrity + calculator goldens + solver cases
```

Legacy vanilla build preserved as `legacy-app.js` / `legacy-index.html` (reference only;
`index.html` is now the Vite entry). Pure core libs `logic.js` + `data.js` (UMD) are shared
by the React app and the Node tests — no build step needed for them.

## Catalog: 10,128 entries from 42 core articles

Hand-written core articles (pins, specs, lead/how/wiring, datasheet, sim behaviour) act as
family templates. `data.js:generateCatalog()` deterministically expands permutations —
every generated variant is addressable, inherits family pins/behaviour/datasheet, and carries
its own value/tolerance/rating/package specs:

| Family | Entries | Permutation axes |
|---|---:|---|
| Resistors (+fuses) | 4,092 | E24 × 7 decades × tol {1,5%} × power {125m–1W} × pkg {Axial,0805,1206} (+fuse ratings) |
| Capacitors | 3,780 | ceramic E12×WV×pkg×dielectric (2,700) · electrolytic (696) · film (384) |
| Inductors | 648 | E12 × 6 decades × tol × pkg |
| LEDs | 360 | 8 colors × 5 pkg × 3 lens × 3 drive class (Vf per color) |
| Potentiometers | 156 | 13 values × taper × size × mount |
| Diodes/Zeners | 72 | 12 types × pkg + 12 Vz × pkg |
| Transistors | 72 | 12 families × pkg × grade |
| Batteries | 96 | 4 chemistries × 8 sizes × 3 classes |
| Crystals | 96 | 16 freq × 3 load × 2 pkg |
| Switches | 96 | 8 types × 6 colors × 2 mount |
| MCU boards | 120 | 20 boards × form × headers (6 core templates rotate) |
| Sensor modules | 450 | 30 modules × 5 interfaces × 3 supplies (6 templates rotate) |
| Actuator modules | 48 | 16 modules × 3 variants |
| **Core deep articles** | **42** | Uno, ESP32, Pico, NodeMCU, Nano, STM32, DHT22/11, BME280, HC-SR04, PIR, MPU6050, soil, MQ-2, LDR, LED, SG90, OLED, LCD, buzzer, relay, L298N, DC motor, stepper, WS2812B, resistor, capacitor, pot, pushbutton, NE555, 74HC595, 2N2222, 1N4148, inductor, LM7805, 18650, TP4056, HC-05, NEO-6M, RC522, DS3231, breadboard |

Explore is a **virtualized list** (~30 DOM rows for 10k entries), faceted by category/protocol,
full-text search over name/slug/aliases/specs. Each entry (core or variant) renders a
Wikipedia-style article: lead, infobox, TOC with scroll-spy, interactive pinout SVG + pin table,
specs, wiring steps, live mini-simulation widget, datasheet PDF links, references, categories.

Datasheet policy: direct manufacturer PDFs where verified live (TI NE555/74HC595/SLVS056,
ST L298/STM32F103, Espressif ESP32/ESP8266, Raspberry Pi RP2040, Bosch BME280, SparkFun DHT22/HC-SR04,
Adafruit-hosted SSD1306/WS2812B, Vishay 1N4148, ST 2N2222A); DigiKey datasheet-library search
otherwise. SG90/TP4056 have no verifiable manufacturer PDF — search links used rather than guessed URLs.

## Circuit Studio (simulation)

SVG schematic canvas: palette (42 core families, click-to-add in view), drag parts,
click-pin→click-pin wiring (Manhattan routing, fat hit areas, CTM-correct pointer mapping),
plus a keyboard wire-by-list fallback. 10 Hz two-pass tick:

1. **Rails pass** — controller 5 V/3.3 V pins, GND, battery, PIR/sensor-analog sources fixed;
   fixed-voltage conflicts on a net = short warning, sim halts.
2. **Behaviour pass** — controller sketch modes (blink, traffic, servo-from-A0, env-sensor→Serial+OLED,
   ultrasonic zones, LDR dimmer, PIR burglar alarm, analog logger) use a per-board pin-role map
   (Uno/ESP32/NodeMCU/Pico/STM32); NE555 astable output from R/C params; LM7805 dropout model.
3. **Resistive nodal solve** (`logic.js:solveNodal`, Gaussian elimination) with resistor, pot-wiper,
   LDR, LED-approx and button edges; floating nets stay `null` (dashed red wires).
4. **Actuators** — LED brightness from anode−cathode volts vs Vf, servo slew toward PWM-duty angle,
   OLED/LCD text mirroring, buzzer/relay/motor/stepper state — all painted from solver state.

8 pre-wired presets (blink, traffic, servo-pot, temp station, ultrasonic parking, LDR dimmer,
555 RC timer, burglar alarm) with equivalent Arduino sketches, serial monitor, A0 plotter,
JSON export/import, base64 share links, BOM CSV download.

## Files

- `index.html` — Vite entry (meta/OG, favicon)
- `src/main.jsx`, `src/App.jsx` — shell, router, Home/Explore/Article/Tools/Projects/About, ⌘K palette
- `src/Studio.jsx` — circuit engine + canvas + inspector + dock
- `logic.js` — pure calculators, color bands, nodal solver (UMD; Node-tested)
- `data.js` — 42 core articles + permutation generator + presets + projects (UMD; Node-tested)
- `styles.css` — macOS design tokens (dark/light), vibrancy, glass, virtual list, studio, a11y/coarse-pointer/reduced-motion
- `test-smoke.js` — golden values, catalog integrity (≥10,000, unique slugs), preset pin resolution
- `agents.json` — the 100-role swarm manifest

## 100-agent swarm

Planned and executed as parallel subagent clusters in waves (41 clusters launched):
(1) domain research A–J — MCUs, sensors, actuators, passives, power/comms, Wokwi/Tinkercad UX,
Wikipedia/macOS IA, datasheets, architecture; (2) K–T — virtualization, generator, physics,
netlist, SVG art, code/serial UX, a11y, QA goldens, curriculum, motion design;
(3) U–AD — breadboard pedagogy, analog deep-dive, battery safety, export/share, PWA/perf,
article writing, component codes, SEO, perfection audit; (4) AE–AI — datasheet verification
retry, breadboard-mode spec, op-amp spec, touch audit, independent perfection review
(its P0/P1 findings are fixed in the React port); (5) AJ–AO — production readiness,
breadboard/op-amp implementation plans, SEO prerender, perf measurement, visual QA.
Waves repeat until audits report zero P0/P1.

## Roadmap (next waves)

- **Breadboard mode** (Cluster AF/AK): MB-102 geometry as union-find strip nets feeding the same
  solver; click-hole wiring; hint ladder. Phase A ≈ geometry + wiring + generic faults.
- **Op-amp parts** (Cluster AG/AL): LM358/LM393/TL431 via output-probing over the nodal solver;
  pure helpers `opAmpSolve/lm393Sink/tl431Target` with golden tests.
- **Production**: PWA manifest + service worker, `robots.txt`/`sitemap-core.xml`, JSON-LD meta
  manager, bundle-size budget in CI (`npm test` + size check).

## Known limitations

- Generated sensor/board variants inherit a rotating family template's pinout (disclosed on-page);
  core 42 pinouts are hand-verified.
- Simulation is behavioral + resistive-nodal, not SPICE: capacitors/inductors are open at DC,
  LED/diode are 240 Ω/120 Ω linearized edges, radios (Wi-Fi/BLE/GPS/RFID) are state models.
- Hash routing (`#/c/...`) is not crawlable per-page; SEO wave adds prerendered shells for core URLs.
