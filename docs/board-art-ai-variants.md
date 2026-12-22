# AI Vector Board Art (`ai-cad-hybrid` variants)

Additive, clearly labelled vector-style board illustrations generated from the harvested
open KiCad PCB corpus (`scratch/mcu_ai_dataset/index.json`, 1,320 unique boards). Canonical
`public/hardware-photos/*.webp` studio cutouts remain the default everywhere; these images
are only served as an opt-in variant keyed by catalog slug.

## Pipeline

1. **Clean inputs** (`scripts/colab_mcu_ai_clean_inputs.py`): for each prepared board
   - `condition_clean.png` — 2D PCB layout (`F.Cu`, `F.Mask`, `Edge.Cuts`) without silkscreen
   - `target_clean.png` — top-down KiCad 10 3D render with silkscreen hidden
   - `silk_1024.png` — deterministic KiCad `F.Silkscreen` overlay (URL/credit/watermark
     strings stripped)
2. **Generation** (`scripts/colab_mcu_ai_qwen_edit_fast.py`): Qwen-Image-Edit-2511 +
   Lightning 8-step distilled LoRA (`lightx2v/Qwen-Image-Edit-2511-Lightning`,
   `true_cfg_scale=1.0`, 1024², ~16 s/board on A100 80GB).
   - All board inputs preloaded into RAM; PNG/meta post-processing overlapped in a thread pool.
   - Prompt asks for flat vector / Fritzing-style art with blank solder mask (no text) and
     brushed-steel-gray connectors (not white).
3. **Deterministic post-processing** (inside `postprocess_board`):
   - `tone_blown_metals()` — large near-white low-saturation regions inside the board
     silhouette are toned down to brushed steel gray (fixes blown-out USB shells); tiny
     highlights and white-solder-mask boards are left untouched.
   - `fix_silk_overlay()` — inverted/knockout silkscreen labels (e.g. Arduino `GND`/`RC`
     markers drawn as filled boxes with knocked-out text) are normalized to white text on a
     transparent background; silkscreen elements mostly outside the board silhouette are
     recolored dark teal so they stay legible on the white poster background.
   - Alpha mask comes from the KiCad 3D render (`render.png`) so cutouts stay 1:1 with CAD.
4. **Packaging** (`scripts/package_board_art.py`): converts `ai_00.png` to 1024² RGBA WebP
   under `public/board-art/boards/{id}.webp`, computes `artBbox` from the alpha trim, joins
   licenses from `scratch/mcu_ai_dataset/index.json`, and writes
   `public/board-art/manifest.json` + `ATTRIBUTION.md`.

## Studio integration

- `src/studio/board-art.ts` lazy-loads `board-art/manifest.json` and maps a catalog slug
  (or `familySlug`) to an art entry, with `remapPinsForArt()` translating normalized pin
  coordinates from the photo frame into the square art frame using `artBbox`.
- `src/PinoutPoster.tsx` adds a **Studio Photo / AI Vector Art** toggle when art exists for
  the current slug (canonical studio photo stays selected by default). The footer labels the
  variant `ai-cad-hybrid` with source repo + license. SVG export inlines the active WebP.
- `src/studio/svg-art.ts` allowlists `board-art/boards/*.webp` hrefs for the SVG sanitizer.

## Catalog mapping

Conservative explicit mapping lives in `scratch/board_art_catalog_map.json` (only exact
boards): `arduino-leonardo`, `arduino-mega-2560`, `arduino-micro`, `arduino-nano`,
`arduino-uno`, `arduino-uno-r4-minima`, `arduino-uno-r4-wifi`, `attiny85`. All other corpus
boards remain available in the manifest by board id.

## Licensing / provenance

Every entry carries `provenance: "ai-cad-hybrid"` and the source repository + license from
the corpus index. See `public/board-art/ATTRIBUTION.md` for the per-board table. Corpus
licenses vary per repo (GPL/MIT/Apache/WTFPL/CC0/per-board); keep attribution when shipping.
