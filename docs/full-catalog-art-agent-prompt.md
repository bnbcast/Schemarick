# Schemarick Full-Catalog 1:1 Art Factory — Master Agent Prompt (Strict 99% Mode)

**Visual north star:** `public/exampleIwantedfor.png` (Arduino Leonardo, real 90° top-down board photograph, 932×699).

**Use this file by pasting the MASTER PROMPT section below into your coding agent (Codex / Claude Code / OpenCode) with repo access and Google Colab CLI access.**

---

## Read this first: what "99% pixel-identical" means in practice

A diffusion/generative model **cannot** produce art that is 99% pixel-identical to a real board photo while also redrawing it. Every generative pass changes traces, pin counts, silkscreen glyphs, and pixel values. So the factory must use **reference-preserving strict mode**:

1. **Canonical art = the real reference itself**, cleaned non-destructively:
   - Start from the highest-resolution canonical real photo (or exact KiCad 3D/CAD orthographic render when no photo exists).
   - Preserve the board/product pixels. Remove only the background (BiRefNet alpha matting + edge decontamination), optionally fix orientation with an exact homography when the source is slightly off-axis, and keep the original physical side/view.
   - No diffusion restyle, no redrawing, no invented parts, no re-upscaling that changes geometry. If upscaling is needed for UI, keep the native strict master as canonical and label any upscale as a display variant.
   - Save lossless WebP for strict masters (or evaluate the gate on the lossless RGBA master before encoding) so compression doesn't break pixel identity.
2. **99% gate** (measured against the aligned canonical reference at native resolution, board/product region only, excluding transparent background):
   - ≥ 99.0% of opaque product pixels within ΔE2000 ≤ 2 (or exact RGB when `strictRgbIdentity` is requested)
   - silhouette/alpha IoU ≥ 0.995
   - SSIM ≥ 0.99 on the product region
   - pin/header/mounting-hole/connector coordinates within 1 px; OCR of required silkscreen exact; zero overlapping/garbled text
   - same physical side/orientation: no mirroring, no flipping, no swapped connector sides (`view` must match reference `view`)
3. **If a candidate does not pass the 99% gate, it is rejected.** The fallback is the preserved real photo / exact CAD render. Generative "Route D" candidates are optional bonus art only; they must never replace the canonical strict asset unless they themselves pass the pixel gate (practically only near-identity restoration can).
4. **No real photo exists?** Then "pixel-identical to a real photo" is impossible. Use the exact KiCad 3D / CAD orthographic render as canonical and mark provenance `referenceType: cad-3d` (verified against the model with silhouette IoU/SSIM/edge checks). If a real photo is required for that row, harvest an authoritative real photo first. Never pretend a Cycles/generated image is a real photo.
5. **Real side matching:** every artKey gets a canonical `view` (`top`, `front`, `back`, `left`, `right`, `port-side`, etc.). Silkscreen orientation, header rows, connector sides, camera/port positions and logos must match that exact side of the real product. Do not mirror. For double-sided PCBs, only create a back-side asset when a row explicitly needs it and a real back reference exists.

**Honest scope note:** real photos currently cover 326 of 865 CORE rows (plus 6 CAD, 533 Cycles). To make all 38,684 rows strict-real, the agent must harvest real references for missing CORE/modules/catalog variants and use exact KiCad 3D renders for package models; rows with neither must be recorded as `referenceStatus: unverified` fallback, not falsely claimed as photo-identical. Also, 38,684 rows are not 38,684 unique physical objects: 11,756 passives are value permutations, 22,910 KiCad symbols share ~2,231 footprints, and 2,524 package models are reused. Key strict art by canonical `artKey`, then fan out.

---

## Inventory math (verified in this repo)

| Source | Rows | Strict-mode art source |
| :--- | ---: | :--- |
| CORE catalog (`src/core/data.ts` `CORE`) | 865 | Real reference photo (preferred) or exact CAD/Cycles render; preserve pixels, alpha-cutout only; harvest missing real refs |
| Generated catalog variants (`generateCatalog()`) | 12,385 (13,250 total catalog) | Map to canonical `artKey`. Preserve same physical photo/render; derive resistor color bands/capacitor markings/value prints deterministically only where the real part carries them |
| KiCad symbols (`public/kicad-pack/catalog/kicad-official-*.json.gz`) | 22,910 | Map by exact footprint/package to canonical KiCad 3D render; never invent geometry for symbols without a real package |
| KiCad 3D package models (`public/kicad-pack/models-manifest.json`) | 2,524 | Render once per package model in Blender Cycles orthographic, reuse for every linked symbol |
| **Total rows** | **38,684** | 865 + 12,385 + 22,910 + 2,524 |

Run the GPU/render job **per unique artKey / package**, not per row. This keeps the job well inside 1,000 compute units.

---

## MASTER PROMPT (copy everything below this line)

```text
You are the lead graphics pipeline engineer and art director for Schemarick. Upgrade the existing 3-pipeline hardware asset factory into a full-catalog, reference-locked, STRICT 99% PIXEL-IDENTICAL art factory covering all 38,684 inventory rows. Run it on Google Colab GPU (24–80 GB VRAM, high RAM), stay within the user's 1,000 compute-unit budget, download the verified bundle, extract it into the repo, stop all Colab sessions, and prove coverage with tests.

## 0. Non-negotiable outcome, visual bar, and strict definition

Reference image: `public/exampleIwantedfor.png` — a real 90° top-down photo of an Arduino Leonardo (green/teal PCB, notched outline, mounting holes, black headers, micro-USB left, barrel jack bottom-left, 6-pin ICSP right, QFP MCU, crystal, dense copper traces and vias, white silkscreen `DIGITAL - PWM~`, `POWER`, `ANALOG IN`, full pin names).

Every canonical asset must match its real reference 1:1 in geometry, physical side, orientation, silkscreen, materials, and colors. "99% pixel-identical" is a measurable gate, not an art style:
- Canonical strict asset = the real reference image (or exact CAD/KiCad orthographic render if no real photo exists), non-destructively isolated on transparent background. Preserve the product pixels. Alpha-cutout, remove shadows/background, and (only if needed) apply an exact orientation homography. Do NOT redraw with diffusion, do NOT invent traces/pins/text, do NOT mirror, do NOT change the physical side.
- Strict acceptance thresholds measured against the aligned canonical reference at native resolution over opaque product pixels (background excluded):
  - `pixel_identity_score`: fraction of product pixels with ΔE2000 ≤ 2 must be ≥ 0.990 (if `strictRgbIdentity` is set, exact RGB match ≥ 0.990)
  - silhouette/alpha IoU ≥ 0.995
  - product-region SSIM ≥ 0.99
  - pin/header/mounting-hole/connector positions within 1 px of reference/spec
  - OCR exact match for every required silkscreen string; zero garbled/misspelled/overlapping text; no extra/missing pins or components
  - same canonical physical side: `view` (`top` | `front` | `back` | `left` | `right` | `port-side` | etc.) must equal reference `view`; silkscreen and logos read in the correct orientation (not mirrored)
- Save strict masters as lossless WebP (RGBA) or evaluate the gate on the lossless RGBA master before lossy display encoding. Keep native reference resolution for strict masters; if a larger display version is generated, keep it as a separate `displayVariant` and never call it pixel-identical.
- Generative "Route D" candidates (Qwen-Image-Edit/etc.) are optional bonus/display art only. They may NEVER replace a canonical strict asset unless they themselves pass the 99% gate above. In practice, a true strict asset is preserved reference / exact CAD, not diffusion output. If a generated candidate fails the gate, reject it and use the preserved real photo or exact CAD/Cycles render.
- If no real photo exists for an artKey, use the exact KiCad 3D / CAD orthographic render as canonical and label `referenceType: cad-3d`; do not claim it is photo-identical. If neither photo nor authoritative CAD exists, record `referenceStatus: unverified` with fallback and list it; do not fabricate.
- End result still needs the visual polish of the reference image: crisp edges, clean alpha with zero halo, sharp traces/silkscreen, balanced 5600K studio color. Achieve that by selecting high-quality real references and clean matting, not by hallucinating pixels.
- Transparent RGBA background, no baked pinout callouts/arrows/pills/watermarks/UI, no background scene or drop shadow, no floating labels. Interactive pin labels stay in the app overlay.

Preserve the existing 865 CORE contract. `public/hardware-photos/{slug}.webp`, `public/kicad-pack/hardware-assets.json`, `verified-photos.json`, `qa-summary.json` and `tests/hardware-asset-factory.test.ts` must keep passing. Never downgrade an existing asset; replace only with a strict-gate pass or clearly superior verified reference.

## 1. Verified inventory breakdown (verify before/after)

- 865 CORE components in `src/core/data.ts` (`D.CORE`): currently 6 Route A CAD/Cycles, 533 Route B Cycles, 326 Route C photo cutouts from the last run.
- 13,250 total catalog entries via `D.generateCatalog()` = 865 CORE + 12,385 generated permutations.
- 22,910 KiCad symbols in `public/kicad-pack/catalog/kicad-official-*.json.gz` (`index.json` totalParts).
- 2,524 KiCad 3D package models in `public/kicad-pack/models-manifest.json`.
- Total = 38,684 rows. Never hardcode counts in app logic; compute them.
- Local `public/kicad-pack/models/` GLBs may be absent (gitignored/generated). Check `models-manifest.json` entries against disk; if missing, use existing conversion scripts (`scripts/colab_convert_kicad*.py`, `scripts/colab_convert_top_kicad_3d.py`, `scripts/run-mega-pipeline.ts`) or official KiCad `packages3D` CC-BY-SA-4.0 sources on Colab. Report symbols with no authoritative package/3D model.

## 2. Architecture to build: Route S — Strict Reference-Preserving Art (plus optional Route D bonus)

Keep Routes A/B/C working: `colab_setup_env.py`, `colab_run_ab.py`, `colab_golden_studio_and_cycles.py`, `colab_route_c_and_vlm_qa.py`, `colab_vlm_qa_and_package.py`.

Create resumable scripts (names may follow repo convention, suggested):
1. `scripts/hardware_asset_factory/build_full_catalog_art_specs.ts`
   - Reads CORE + generateCatalog() + KiCad catalog/index/models manifest.
   - Emits sharded `stage2_art_specs/*.jsonl` keyed by `artKey`:
     `artKey`, `slugs[]`, `source` (`catalog-core` | `catalog-generated` | `kicad-symbol` | `kicad-3d`), `name`, `category`, `subtype`, `view` (canonical physical side), `canonicalReference` (local path/URL), `referenceType` (`real-photo` | `cad-3d` | `kicad-3d` | `none`), `referenceStatus` (`verified` | `needs-harvest` | `unverified`), `referenceSha256`, `referenceNativeSize`, `referenceLicense`, `mirrored` (must be false), `dimsMm`, `outline`, `headerBanks`, `fixedSilkscreenLabels`, `packages[]`, `color`, `screenRect`, `fallbackRoute`, `variantTransform` (`resistor-bands` | `cap-marking` | `value-label` | `none`), `strictRgbIdentity`.
   - Dedupe: generated rows inherit family CORE artKey unless a visual parameter changes; KiCad symbols map by exact footprint/package to `kicad-3d` artKey; CORE stays one artKey per slug. Every one of the 38,684 rows must resolve to an artKey or explicit fallback/reason.
2. `scripts/hardware_asset_factory/colab_route_s_strict.py`
   - Reference harvester/verifier for missing CORE/catalog photos (priority: official manufacturer/curated URLs like existing `CURATED_HERO_URLS`, top-down / canonical side; reject angled, isometric, pinout charts, watermarks, wrong revision).
   - BiRefNet alpha matting (`ZhengPeng7/BiRefNet_HR-matting`, MIT) with edge decontamination; exact orientation homography only if source is tilted; preserve product pixels; output strict RGBA WebP.
   - Deterministic marking transforms for generated variants (resistor color bands via IEC 60062, capacitor/package markings) applied with collision-free text layout matching the real physical part.
   - Optional Route D candidate generator only for non-canonical bonus art; strict canonical output never depends on it.
   - SQLite/JSONL checkpoint keyed by artKey + reference sha256; resumable.
3. `scripts/hardware_asset_factory/colab_full_catalog_cycles.py`
   - Blender 4.2.4 Cycles GPU (OPTIX/CUDA) renders of exact KiCad `.glb` package models and Route A/B fallback using the existing golden studio rig, true orthographic camera matched to canonical `view` (top/front/etc.), transparent film, 5600K studio lighting.
   - For no-photo CORE parts, use exact parametric/CAD geometry already in `colab_golden_studio_and_cycles.py`; do not use diffusion to invent geometry.
4. `scripts/hardware_asset_factory/colab_package_full_catalog.py`
   - Strict QA, sharded manifests, contact sheets, deterministic bundle tar.gz, cost/coverage stats.
5. Local integration (`src/studio/hardware-assets.ts`, `src/studio/eda-pack.ts`, `src/hardware-art.ts`, `src/PinoutPoster.tsx`, tests):
   - Keep `hardware-assets.json` for the 865 contract. For 38k rows add sharded lazy-loaded manifests (`public/kicad-pack/art-index.json` + `art-shards/*.json`) mapping every row to `{artKey, file, route, referenceType, physicalSide, qa, fallback}`. Do not load a monolithic 38k JSON in app startup.
   - Frontend fallback chain: strict reference art → verified photo → Cycles/KiCad 3D render → procedural SVG. Never show a broken image. Add tests for manifest coverage, artKey mapping, fallback, file existence, and 865 contract.
   - Fix known weak CORE assets first: `bme280`, `oled-ssd1306` (7-pin vs catalog 4-pin note), `esp32-cam`, `sg90-servo` are angled/soft; `hc-sr04` VLM `studio_quality=false`. Harvest strict references for them.

## 3. Reference locking, physical side, and pixels (critical)

- One canonical reference revision per artKey. Record part number, revision, source URL, license, SHA-256. Never mix Arduino Uno R3/R4, ESP32 variants, or different module revisions. If the catalog pinout disagrees with the reference photo (e.g. OLED 7-pin photo vs 4-pin catalog), choose and record the matching real revision or mark the mismatch in QA; do not alter pin count by guessing.
- Physical side/view: define `view` for each artKey; boards default to real top side; phones/laptops/front-facing products use canonical front/top product view; never flip or mirror. Silkscreen, header banks (`DIGITAL - PWM~`, `POWER`, `ANALOG IN`, `ICSP`, `I2C/SDA/SCL`), and connector sides must match the reference exactly in position and orientation.
- Strict cutout pipeline:
  1. Verify reference resolution/orientation; align to exact orthographic if needed (only tiny corrective homography; never redraw).
  2. Segment with BiRefNet; refine alpha edges; remove background/shadow; do not alter interior product pixels except optional minimal global color consistency if it still passes the pixel gate (default: leave interior RGB untouched).
  3. Keep native pixel dimensions for strict master; lossless WebP. Store display-upscaled copy separately if needed and label it.
  4. For real photos with baked-in shadows/backgrounds, alpha cutout is allowed and expected; pixel gate is evaluated on the opaque product mask after alignment, not on removed background.
- For generative candidates: use Qwen-Image-Edit (Apache-2.0) / Qwen-Image with Canny/depth/reference conditioning ONLY as optional extra art; verify license (FLUX.1-dev/Kontext are non-commercial by default; FLUX.1-schnell is Apache-2.0). Record model/seed/license. Reject any output that changes pins, outline, side, or text. Strict canonical files should never be replaced by a generative candidate that scores below the pixel gate.
- QA stack: OpenCV structural/pixel diff (ΔE2000, SSIM, alpha IoU, edge overlay) + OCR (PaddleOCR/EasyOCR) for silkscreen + CLIP + Qwen2.5-VL-7B-Instruct (Apache-2.0, 4-bit on 24 GB) side-by-side reference/candidate audit. Every candidate gets a JSON verdict; human/vision contact-sheet audit for pilots and heroes.

## 4. Per-asset direction prompt template (only if generating optional Route D candidates)

Always supply the reference/blueprint image and control maps; never rely on text alone for boards.
Positive: "90-degree orthographic studio product image of {name} ({revision}), strictly preserving the supplied reference image 1:1 with no geometric change: exact notched PCB outline, rounded corners, true mounting holes, exact connector types/sides, exact IC/package count, exact pin headers and order, dense routed copper traces under translucent glossy solder mask, stitched vias, ENIG/HAL pads and solder fillets, razor-sharp physical silkscreen {silkscreenLabels} including DIGITAL - PWM~ / POWER / ANALOG IN bars where present, clean 5600K studio lighting, transparent RGBA background, zero shadow, zero watermark, zero pinout callouts, zero overlapping or garbled text."
Category modules:
- Microcontrollers/dev boards: exact board color/outline/notches/holes, black female/male headers, USB/barrel/ICSP/Qwiic connectors on correct edges, QFP/QFN/BGA MCU laser etch, crystal, regulator, USB-UART bridge, reset/boot buttons, LEDs, SMD passives, traces/vias, full pin silkscreen and header bars.
- Sensors/breakouts: exact compact PCB, actual sensor package (metal can/LGA/TO-92/probe/lens), pull-ups, decoupling caps, address jumpers, mounting hole, correct header pin count/labels.
- Actuators/displays: exact servo/motor/relay/OLED/LCD/matrix/buzzer/speaker; display glass/FPC/bezel/mounting tabs and `screenRect`; screen off/neutral with subtle reflection, no fake UI; servo spline/horn/mounting ears/lead/connector.
- Passives/discrete ICs: single real package on transparent background, macro studio, true proportions/materials, exact value bands/polarity stripe/laser marking from spec, no PCB unless it is a module.
- Power/modules: exact module PCB with terminal blocks/screws, bulk caps, toroidal/power inductors, transformer laminations, heatsinks, fuses, ICs, optocouplers, RF shield cans, polarity labels, dense traces/vias.
- Phones/computers: canonical front/top product studio view, exact chassis color/material, screen off/neutral, exact camera arrays/ports/keyboard/trackpad/vents; SBCs like Raspberry Pi remain PCB hero shots.
Negative: "isometric, 3/4 angle, tilted, perspective, fisheye, lens distortion, cropped, missing pins, extra pins, wrong pin count/order, fused pins, malformed headers, duplicate components, wrong connector/side, missing notch, wrong outline/color, garbled/misspelled/overlapping text, floating callout pills, arrows, pinout infographic, chart, watermark, signature, background scene, tabletop, drop shadow, motion blur, low resolution, flat vector clipart, cartoon, schematic symbol, plastic toy look, invented logos/certifications, halo, jagged alpha."

## 5. QA acceptance gate JSON (strict)

Save per candidate in `qa/strict/{artKey}.json`:
`artKey`, `slugs`, `reference` (path/URL/sha256/license/revision), `referenceType`, `view`/`physicalSide`, `mirrored` (false), `outputFile`, `nativeSize`, `pixel_identity_score`, `strictRgbIdentity`, `silhouette_iou`, `ssim`, `pin_position_max_error_px`, `silkscreen_ocr_ok`, `zero_overlap_ok`, `missing_or_extra_parts_ok`, `same_side_orientation_ok`, `studio_quality_score`, `alpha_edge_ok`, `overall_pass`, `failures[]`, `route` (`ROUTE_S_REFERENCE_STRICT` | `ROUTE_S_CAD_CYCLES` | `ROUTE_S_FALLBACK`), `seed/model` (if any), `notes`.
Critical failures (any → reject/fallback): pixel_identity_score < 0.99 (when real-photo strict), silhouette IoU < 0.995, SSIM < 0.99, any pin/part mismatch, any silkscreen/overlap failure, wrong/mirrored side, non-transparent/background/halo.
Retry/fallback: prefer improving reference harvest/alignment/segmentation; never reroll diffusion to fake identity. Fallback order: preserved real photo → exact Cycles/KiCad 3D render → existing verified asset → procedural SVG with `referenceStatus: unverified`. Never label fallback as photo-identical.

## 6. Compute plan and Colab discipline

- Budget: user has up to 1,000 compute units and wants the job run on Colab GPU (24–80 GB VRAM, high RAM). Track with `colab usage`; hard stop at 950 CU; target far lower via dedupe/reference reuse. Don't idle or waste CU just to spend it; stop early when coverage + QA complete and report remaining CU.
- Prefer L4 24 GB, A100 40/80 GB, H100 via `colab new --gpu ... --high-mem`. A100/L4 can return HTTP 503 capacity unavailable; retry with backoff, then T4 `--high-mem` for Cycles/BiRefNet/QA/quantized small models only. Never load 20B BF16 on T4.
- Reuse `colab_setup_env.py` (Blender 4.2.4, vision/ML stack). Add only needed OCR/segmentation packages; smoke-test imports. Detached execution + log file for long runs (avoid `colab exec` timeouts); SQLite/JSONL checkpoint; periodic tar checkpoints/downloads; skip completed artKeys on resume.
- Pilot first: 12 assets (Arduino Leonardo/Uno/Mega, ESP32 DevKit, Pi Pico W, NodeMCU, STM32 Blue Pill, BME280, OLED SSD1306, HC-SR04, SG90, DHT22) with contact sheets. If any row lacks a real photo, harvest one or explicitly mark cad-3d/unverified. Visually self-check against `public/exampleIwantedfor.png`; only scale after strict gates pass.
- Scale order: (1) fix weak CORE + missing real references, (2) complete strict CORE 865, (3) unique catalog prototype/passive artKeys + value transforms, (4) KiCad 3D package Cycles renders, (5) fan out to all 38,684 rows.
- After package: download bundle locally, extract, verify counts/hashes, run repo validation, IMMEDIATELY stop all GPU/CPU sessions (`colab stop ...`; confirm `colab usage` 0.00 CU/hr and no lingering unnamed CPU High-RAM session).

## 7. Package, integrate, validate

- Bundle: strict assets (`hardware-photos/{slug}.webp` for 865 compatibility; `art/{source}/{artKey}.webp` for the rest), `pins/`, `qa/strict/`, `art-index.json` + `art-shards/*.json` mapping all 38,684 rows, contact sheets (heroes + per category + failures), `qa-summary.json` with counts by source/category/route/referenceType/fallback and CU usage, provenance/licenses.
- Keep `public/hardware-photos/` and `public/kicad-pack/hardware-assets.json`/`verified-photos.json` backward compatible; update integration and tests. Update docs (`docs/hardware-asset-factory.md`, this file) and `ATTRIBUTION.md` (KiCad CC-BY-SA-4.0, model licenses).
- Run `npm run lint`, `npm test`, `npm run test:unit`, audits (`audit:dead-code`, `audit:spdx`), `npm run security:check`, and `VITE_BASE=/Schemarick/ npm run build:budget`. Note pre-existing unrelated failures accurately; do not revert unrelated user changes in the working tree.
- Final report: 38,684-row coverage table, unique artKeys, real-photo strict pass count, cad-3d pass count, fallback/unverified counts, CU spent/remaining, bundle path/size, validation results, caveats. Be honest: never claim 99% photo identity for rows sourced from CAD or fallback.

## 8. Definition of done

1. Every one of the 38,684 rows resolves to a strict verified asset or honest recorded fallback; no broken files/links.
2. Every strict real-photo asset passes the ≥99% pixel-identity, ≥0.995 silhouette IoU, ≥0.99 SSIM, exact pin/silkscreen, zero-overlap, correct-side gates against its canonical real reference. CAD-3D assets pass equivalent structural/geometry gates against the exact model and are labeled `cad-3d`.
3. Pilot + final contact sheets look clean/polished like the reference image, with transparent alpha, no halos, no overlapping text, no hallucinations.
4. Existing 865 contract and repo validation remain green (or only pre-existing unrelated failures remain, explicitly listed).
5. Final bundle downloaded/extracted, all Colab sessions stopped at 0.00 CU/hr, final report includes real counts, costs, provenance, fallbacks, and next steps.
```

---

## Short version (to append to an existing agent prompt)

> Build a STRICT reference-preserving art factory on Colab. Treat `public/exampleIwantedfor.png` (real Arduino Leonardo top-down photo) as the reference bar. Canonical art = the real photo / exact KiCad 3D orthographic render, alpha-cutout and preserved pixel-for-pixel — no diffusion redraw, no mirroring, same physical side/view. Enforce ≥99% pixel identity (ΔE2000 ≤ 2 over opaque product pixels), silhouette IoU ≥ 0.995, SSIM ≥ 0.99, pin/header coordinates within 1 px, exact silkscreen OCR, zero overlap. Generative Route D candidates are optional bonus only and never replace a strict asset unless they pass that gate; otherwise fallback to preserved real photo → exact KiCad/CAD Cycles render → verified existing asset → SVG. Cover 38,684 rows (865 CORE + 12,385 generated catalog + 22,910 KiCad symbols + 2,524 KiCad package models) by deduping to canonical artKeys: 865 CORE done first (harvest real photos for missing refs), 11,756 passive permutations mapped to package art with deterministic IEC 60062 color bands/markings, 2,524 KiCad GLBs rendered once in Blender Cycles and reused across symbols. Use Colab L4/A100 24–80 GB (T4 only for Cycles/BiRefNet/QA/quantized fallback), Qwen2.5-VL-7B + OCR + OpenCV pixel/SSIM QA, BiRefNet matting. Budget cap 1,000 CU (hard stop 950), checkpoint/resume, pilot 12 assets first, download bundle, extract, run repo validation, stop all Colab sessions, and report exact real-photo/cad-3d/fallback counts and costs. Never claim photo identity for CAD/fallback rows.
