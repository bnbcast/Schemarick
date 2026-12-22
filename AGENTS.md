# AGENTS.md — Current State (Schemarick MCU board-art AI pipeline)

Last updated: 2026-12-23 ~01:50 local time.

## Goal

Turn photos / PCB CAD data of electronics (reference: `public/exampleIwantedfor.png`,
an Arduino Leonardo) into Fritzing-style 2D/2.5D or photoreal 1:1 board artwork for
the catalog electronics, **MCU/dev boards first**. The user additionally wants an AI
model trained on the harvested KiCad board corpus on Colab GPU, producing showcase
1:1 results, with model weights/outputs pushed to a new GitHub repo.

## Hard rules

- Do NOT overwrite existing user assets/work (865 WebPs in `public/hardware-photos/`,
  `public/kicad-pack/*`, catalog files) without explicit confirmation.
- Keep strict reference-preserving assets as canonical. Deterministic KiCad 10 CLI
  renders are the canonical 1:1 route; AI output is a photoreal restyle/assist
  (provenance must be labelled `ai-cad-hybrid`), never silently replacing canonical
  assets.
- Corpus licenses vary per repo (GPL/MIT/Apache/WTFPL/CC0/per-board). Filter and
  keep attribution before shipping any corpus-derived artifact.
- Be honest about coverage: 1,320 unique layouts is enough to **start** training,
  not enough to guarantee 1:1 art for all 136 catalog MCU boards. There is no
  paired real-photo↔CAD dataset yet; corpus is mostly keyboards/Eurorack/misc.
- Report exact counts as things finish. Stop Colab VMs when done to avoid burning
  compute units (user balance ~188 CU, expiry ~19h from 2026-12-22 ~22:00).
- Do not leave the user waiting silently on long jobs; use background shells and
  report state.

## Corpus (done)

- Harvested **1,360 `.kicad_pcb` files / 1,320 unique SHA-256** into
  `scratch/kicad-mcu/vendor/boards/` (1.26 GB) via:
  - `scripts/harvest_mcu_board_sources.py`
  - `scripts/harvest_extra_boards.py`
  - `scripts/harvest_extra_boards2.py`
  - `scripts/harvest_fast_boards.py`
- Deduped/staged with `scripts/package_board_corpus.py`:
  - `scratch/mcu_ai_dataset/` — 1,320 boards + licenses + `index.json`
    (staged size 1,238.9 MB; 40 duplicate files skipped).
  - `scratch/mcu_ai_corpus.tar.gz` — 272.8 MB upload tarball for Colab.
- Real hardware photo corpus: 865 WebPs, 22.2 MB in `public/hardware-photos/`;
  packed as `scratch/hardware_photos.tar.gz` (21.4 MB).
- Existing 2,350 GLBs in `scratch/kicad_glbs_part{1..4}.tar.gz` are component/3D
  models, NOT board corpus (`scratch/kicad_glbs_names.txt`).
- `scratch/kicad-mcu/manifest/schemarick-mcu-mapping.json` has catalog MCU mapping
  (136 MCU slugs, symbols/candidate chips/vendor footprints).
- 169 corpus boards match MCU-ish keywords (arduino/esp32/pico/rp2040/rp2350/
  stm32/teensy/xiao/feather/etc.); mapping to exact catalog slugs not built yet.
- Proof renders: 6 Easyduino boards (Arduino Uno/Nano, ESP32, ESP32-S3, Pi Pico,
  STM32 Bluepill) in `scratch/mcu_boards/` with layer SVGs, Gerbers, contact
  sheets, `render_top.png` (1600x1200 RGBA) and `render_iso.png`.
  KiCad 10 CLI render on CPU took 90–188 s/board at high quality — too slow for
  1,320 boards without parallel/low-quality/2D-first strategy.

## Colab status

- CLI auth works; `colab usage` showed 188.06 CU, 0 active assignments.
- GPU allocation via CLI has been failing:
  - A100 attempt 1: hung at "Creating session…" (killed).
  - G4: HTTP 503 capacity unavailable (~201 s).
  - L4: HTTP 503 capacity unavailable.
  - A100 retry loop running in background shell `sh_29e87736d0011VUIqx7J3DXTBd`
    (logs `scratch/colab_a100_retry.log`, 30 attempts, 10 s sleep). Attempt 1
    returned HTTP 503 at 23:16; attempt 2 started 23:17:01 and was still
    "Creating session 'mcu-train'…" as of 23:29 (possibly slow provisioning or hung).
  - `colab sessions` shows no active sessions; user also tried A100 in browser UI
    and then disconnected.
- Next: check retry log / sessions; if A100 still failing, try L4 or other GPU;
  once a session is up, run setup + prepare + train + generate + publish.

## Git push status (ALL pushed)

- `4ec042e9` — code, docs, scripts, tests, `AGENTS.md`, 865 hardware photos, example image.
- `c8b65dcf` — full deduped MCU KiCad dataset (1,320 boards + licenses, 3,210 files).
- `22f74f9f` — remaining 12,412 files: KiCad vendor sources, manifests, proof renders,
  GLB bundles, and split `.part-00..03` chunks for the two >100MB archives.
- `scratch/mcu_ai_corpus.tar.gz` (272.4MB) and `scratch/kicad-mcu/vendor/easyduino.zip`
  (250MB) exceed GitHub's 100MB blob limit; their full bytes are committed as
  `.part-00..03` next to them (rejoin with `cat X.part-* > X`). Originals are in
  `.gitignore` locally; `scratch/corpus.sha256` has the tar SHA-256
  (`065dd50f009d0fd2b88651ce96c49e1053efc5d452d5f86f62be63f5c1307056`).

## Colab status (A100 attached via CLI)

- CLI attached to browser-created A100 session as `mcu-train`
  (`gpu-a100-hm-ass1c0-23rx25ea1dksr`, A100 80GB High-RAM, 12 vCPU, 167GB RAM).
  Attachment done by `scratch/colab_attach.py` (adds assignment to `sessions.json`).
- Balance ~176 CU at 01:41, rate 13.10 CU/hr, 1 active assignment.
- Setup done: KiCad 10.0.9, diffusers 0.43.0, 865 photos unpacked.
- Dataset on Colab pulled directly from GitHub commit `c8b65dcf` (42s, 318.8MB
  tarball) into `/content/mcu_ai_dataset` — 1,320 `.kicad_pcb` files, 1,258.4MB.
- Prepare run 1 interrupted by a concurrent `colab exec --timeout 45` probe
  (do NOT run `colab exec` while a long kernel job is running: timeout interrupts
  the running cell). 50 boards got condition.png cached.
- Prepare script fixed: 2D pass now uses `ProcessPoolExecutor` (cairosvg is
  Python CPU-bound, ThreadPool serialized to ~4.1s/board). Benchmark single board:
  SVG 1.07s + cairosvg 3.57s + basic 3D render 11.43s.
- Next: upload updated `scripts/colab_mcu_ai_prepare.py`, run
  `--svg-workers 12 --render-workers 10 --render-budget 2400 --quality basic --res 512`
  in one `colab exec --timeout 0`; monitor with `colab ls` only.

## Training / generation scripts (written, py_compile OK, not yet run on GPU)

All under `scripts/`, designed for `/content/mcu_ai/` on Colab:

1. `scripts/colab_mcu_ai_setup.py`
   - verifies GPU/CUDA, installs KiCad 10 + libraries via PPA
     `ppa:kicad/kicad-10.0-releases`, installs diffusers/transformers/peft/
     accelerate/safetensors/datasets/cairosvg/opencv/scikit-image/einops/
     huggingface_hub/Pillow/tqdm.
   - unpacks `/content/mcu_ai_corpus.tar.gz` → `/content/mcu_ai_dataset` and
     `/content/hardware_photos.tar.gz` → `/content/hardware-photos`.
2. `scripts/colab_mcu_ai_prepare.py`
   - for every unique board (skips `unrouted` paths by default):
     - `condition.png` 512x512: `kicad-cli pcb export svg --layers
       F.Cu,F.Silkscreen,Edge.Cuts,F.Mask --exclude-drawing-sheet
       --page-size-mode 2` → cairosvg raster → trim/pad on dark navy `(10,16,28)`.
     - `render.png` / `target.png`: `kicad-cli pcb render --side top
       --background transparent --zoom 0.86 --width/height 512 --quality basic`
       → trim/pad RGBA on white. Time-budgeted (`--render-budget 9000` s,
       `--render-workers 4`), falls back to `high` quality if `basic` fails.
     - `meta.json` per board; `dataset_summary.json`, `dataset_contact_sheet.png`.
   - CLI flags: `--svg-workers 8 --render-workers 4 --max-render 0
     --render-budget 9000 --skip-3d --skip-2d --res 512 --limit 0 --quality basic
     --zoom 0.86 --include-unrouted`.
3. `scripts/colab_mcu_ai_train.py`
   - `--stage lora|controlnet|both` (default both).
   - LoRA: SD1.5 base candidates (`Lykon/dreamshaper-8`,
     `emilianJR/epiCRealism`, `stable-diffusion-v1-5/stable-diffusion-v1-5`,
     `CompVis/stable-diffusion-v1-4`; env `BASE_MODEL` override). UNet attention
     LoRA r=16 on to_k/to_q/to_v/to_out.0, VAE latents cached in
     `/content/mcu_ai/latents_lora.pt` (bfloat16 if supported else fp16; VAE kept
     fp32), mix synthetic renders + real photos, prompt:
     "top-down studio photograph of a printed circuit board, isolated on white
     background, macro product photography, 5600K softbox lighting, high detail,
     sharp focus". Saves `pytorch_lora_weights.safetensors` (fallbacks PEFT /
     raw state `lora_raw_state.pt`) + `training_meta.json` in
     `/content/mcu_ai/out/lora_board_style`.
   - ControlNet: init candidates `lllyasviel/control_v11p_sd15_canny`,
     `..._lineart`, `..._scribble` (env `CONTROLNET_MODEL`). Frozen UNet (loads
     LoRA if present), caches target latents in `latents_pairs.pt`, pairs
     `condition.png` → `target.png`. Saves
     `/content/mcu_ai/out/controlnet_layout2render` + `training_meta.json`.
   - Defaults: 1200 LoRA steps batch 4 lr 1e-4; 600 CN steps batch 2 grad accum 4
     lr 1e-5. `MCU_AI_OUT` env overrides output dir.
4. `scripts/colab_mcu_ai_generate.py`
   - loads ControlNet + base + LoRA (safetensors or raw state fallback), DPM++
     Karras scheduler; targets MCU-ish boards from `dataset_manifest.json`
     (priority leonardo/uno/nano/mega/micro/esp32/pico/rp2040/bluepill/stm32).
   - outputs `/content/mcu_ai/out/generated/<id>__<slug>/{ai_00.png,...,condition.png,
     cad_render.png,meta.json}` (RGBA cutout using CAD render alpha mask), plus
     `showcase_contact_sheet.png`, `showcase_contact_sheet_64.png`,
     `generation_summary.json`.
5. `scripts/publish_model_github.py`
   - uses git credential for github.com (x-access-token, login `bnbcast`) via
     GitHub API; creates repo `schemarick-board-art-ai` if missing, git init/commit/
     push small artifacts from `--stage-dir`, creates release `--tag` and uploads
     large assets from `--assets-dir` (ControlNet weights) via release upload URL.
   - Note: needs `urllib.parse` (imported at bottom in `if __name__` block; fine).

## Docs / runbook

- `docs/mcu-kicad-colab-pipeline.md` — Colab KiCad setup + proof renders.
- `docs/mcu-source-repos.md` — verified board sources, licenses, gaps.
- `docs/hardware-asset-factory.md` — existing 3-pipeline asset factory (Blender 4.2
  Cycles + BiRefNet + Qwen) and GPU runbook.
- `scripts/colab_mcu_kicad_setup.py`, `scripts/colab_mcu_kicad_batch.py` — earlier
  working Easyduino KiCad 10 proof pipeline (`ZOOM_TOP=0.8`, `ZOOM_ISO=0.72`).

## Next steps

1. Resolve Colab GPU: check `scratch/colab_a100_retry.log` / `colab sessions`.
   If A100 keeps returning 503, try L4, then T4/H100. Remember to stop sessions.
2. Upload to Colab session: `scratch/mcu_ai_corpus.tar.gz` (272.8 MB),
   `scratch/hardware_photos.tar.gz` (21.4 MB), and scripts
   `scripts/colab_mcu_ai_*.py`.
3. Run `colab_mcu_ai_setup.py` then `colab_mcu_ai_prepare.py` (benchmark 2D SVG
   pass first; 3D render budgeted). Verify `dataset_summary.json` counts.
4. Run `colab_mcu_ai_train.py --stage both` (monitor loss/it/s; checkpoints every
   300–400 steps), then `colab_mcu_ai_generate.py` for showcase outputs.
5. Package artifacts into `scratch/model_repo` (+ large assets dir), run
   `scripts/publish_model_github.py` to create/push `bnbcast/schemarick-board-art-ai`
   and release assets.
6. Build explicit catalog-slug ↔ corpus board mapping for the 136 MCU catalog
   boards; decide deliverable format (SVG/WebP RGBA vs `.fzpz`) and whether AI
   output is added as a new labelled variant (do not overwrite strict assets).

## Environment notes

- Windows, PowerShell; repo `C:\Users\User\Documents\Schemarick`, remote
  `https://github.com/bnbcast/Schemarick.git`, git user `bnbcast`
  <mirsieolien@gmail.com>.
- No `gh` CLI; GitHub token available only via `git credential fill`
  (x-access-token, 40 chars; login `bnbcast`, id 127808721, 45 owner repos).
- Git status contains many pre-existing modified/untracked user files; only add
  new scripts/docs/scratch artifacts, never reset/overwrite user work.
- Disk C: free ~25 GB. Colab CLI GPU values: `T4|L4|G4|H100|A100`; unknown value
  falls back to A100.
- KiCad SVG `-o` accepts a file path for single composite export (as used in
  working batch script); layer names use `F.Silkscreen`, `Edge.Cuts`, `F.Mask`.
