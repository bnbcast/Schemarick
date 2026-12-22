# 3-Pipeline 1:1 Hardware Asset Factory & Collision-Free Pinout Architecture

Schemarick strictly separates **1:1 studio hardware artwork** from **interactive pinout UI** so component bodies achieve macro hardware photography fidelity while pinout callouts guarantee **zero overlapping text forever**.

---

## 1. Three-Layer Asset Contract

Every component in the catalog resolves into three strictly separated layers:

1. **`public/hardware-photos/{slug}.webp` (`{id}_board.webp`)**
   - Pure `90°` orthographic top-down (or front-view) photorealistic hardware on a transparent `RGBA` background.
   - Standardized `5600K` diffused overhead softbox macro studio lighting with realistic specular highlights on metallic pins, solder fillets, brushed RF shields, and glossy solder mask.
   - Contains **only** real physical silkscreen and laser-etched markings printed on the actual part — **zero** baked UI callout pills, leader arrows, drop-shadow backgrounds, or watermarks.
2. **`public/kicad-pack/hardware-assets.json` (`{id}_pins.json`)**
   - Exact normalized `[0.0–1.0]` `(x, y)` center coordinates for every pin/pad/port on `{slug}.webp`.
   - Physical bounding box `bbox: [x0, y0, x1, y1]`, physical dimensions `dimsMm: [w, d, h]`, pipeline provenance (`ROUTE_A_CAD_CYCLES`, `ROUTE_B_PARAMETRIC_CYCLES`, `ROUTE_C_STUDIO_RELIGHT_BIREFNET`), `qaPassed` verification gate status, and optional `screenRect` mask for live display rendering.
3. **Frontend Deterministic Collision-Free Overlay (`src/studio/pinout-layout-solver.ts` + `src/PinoutPoster.tsx`)**
   - Renders `{slug}.webp` at its true aspect ratio inside `boardRect` (never stretched).
   - Places all pinout badges strictly **outside** `boardRect` using a quadratic minimum-displacement Pool-Adjacent-Violators (`solveMinimumDisplacement1D`) solver and concentric zero-crossing Manhattan bus tracks.

---

## 2. Category Routing Across the 3 Colab GPU Pipelines

| Category | Assigned Colab GPU Pipeline | Commercial-Safe Stack |
| :--- | :--- | :--- |
| **1. Microcontrollers & Dev Boards** | **Pipeline A** (when open-source `.kicad_pcb` / `.step` exists) + **Pipeline C** (official orthographic board photo + `BiRefNet`) | `kicad-cli`, `cascadio`/`trimesh`, Headless **Blender 4.2 LTS Cycles GPU** (`OPTIX`/`CUDA`), `BiRefNet` (MIT) |
| **2. Passive Components & Discrete ICs** | **Pipeline B: Procedural Parametric `bpy` → Blender Cycles GPU** | JEDEC / EIA / IEC 60062 parametric 3D generators + dynamic laser-etched IC textures + exact camera-matrix `3D → 2D` pin projection |
| **3. Sensors & Breakout Modules** | **Pipeline A** (KiCad/Adafruit/Seeed CAD) or **Pipeline B** (bare `MEMS_LGA` ICs) or **Pipeline C** | OpenCV homography deskew + 5600K LAB studio normalization + `Qwen-Image-Edit` / `BiRefNet` (MIT) |
| **4. Actuators & Displays** | **Pipeline A/B** (LEDs, WS2812B, Buzzers, OLED CAD) + **Pipeline C** (`screenRect` mask export) | Refractive Cycles Glass/Epoxy shaders + `BiRefNet` transparent wire/housing cutouts |
| **5. Power Electronics & RF Modules** | **Pipeline A/B** (`TO-220`, `SOT-223`, Espressif `WROOM`/`MINI` RF shields) + **Pipeline C** | Punched transparent heatsink mounting holes, copper toroids, brushed EMI shield cans |
| **6. Phones & Computers** | **Pipeline C: Reference-Anchored Orthographic Standardization** (+ Cycles 3D unibody/PCB fallback) | Multi-source manufacturer reference harvest, CLIP negative chart rejection, `BiRefNet` cutouts |

---

## 3. Master Orchestrator System Prompt & Studio Prompts

All Stage 1 grounding (`scripts/hardware_asset_factory/build_stage1_specs.ts`) embeds the **Shared Global Studio Lock** plus the 6 category-specific prompt modules:

- **Shared Global Studio Lock:**
  > *"Orthographic 90-degree flat-lay studio macro product photograph, zero perspective distortion, zero lens warp, crisp edge-to-edge focus (f/16 focus-stacked sharpness), uniform 5600K diffused overhead softbox illumination, subtle realistic specular highlights on metallic and glossy surfaces, isolated on pure solid `#FFFFFF` background (for clean alpha extraction), zero cast background shadows, zero watermarks, zero floating labels or UI graphics. Preserve 100% of original component layout, pin count, physical outline, and printed markings exactly 1:1."*

---

## 4. Operating via Google Colab CLI (`colab`)

Run the end-to-end GPU pipeline directly from the terminal using `colab` CLI (saving 4–7× Compute Units by preferring `L4` / `T4` for batch Cycles + `BiRefNet` jobs and always stopping the VM immediately after download):

```powershell
# 1. Ground all 865 CORE component specs & route assignments locally
node --experimental-strip-types scripts/hardware_asset_factory/build_stage1_specs.ts

# 2. Allocate a Colab GPU runtime (prefer L4 24GB or T4 16GB for batch efficiency)
colab new -s hw-factory --gpu L4

# 3. Upload specs & pipeline scripts and bootstrap Blender 4.2 Cycles + BiRefNet
colab upload -s hw-factory scripts/hardware_asset_factory/stage1_specs.json /content/stage1_specs.json
colab upload -s hw-factory scripts/hardware_asset_factory/colab_setup_env.py /content/colab_setup_env.py
colab upload -s hw-factory scripts/hardware_asset_factory/colab_prepare_route_a_cad.py /content/colab_prepare_route_a_cad.py
colab upload -s hw-factory scripts/hardware_asset_factory/colab_golden_studio_and_cycles.py /content/colab_golden_studio_and_cycles.py
colab upload -s hw-factory scripts/hardware_asset_factory/colab_route_c_and_vlm_qa.py /content/colab_route_c_and_vlm_qa.py
colab upload -s hw-factory scripts/hardware_asset_factory/colab_vlm_qa_and_package.py /content/colab_vlm_qa_and_package.py
colab exec -s hw-factory -f scripts/hardware_asset_factory/colab_setup_env.py

# 4. Run Pipeline A (CAD -> Cycles GPU) + Pipeline B (JEDEC/IEC Parametric -> Cycles GPU)
colab exec -s hw-factory -f scripts/hardware_asset_factory/colab_run_ab.py

# 5. Run Pipeline C (Studio Standardization + BiRefNet MIT Cutouts) + Stage 3 VLM QA + Stage 4 Packaging
colab exec -s hw-factory -f scripts/hardware_asset_factory/colab_run_c_and_package.py

# 6. Download verified WebP cutouts + hardware-assets.json and IMMEDIATELY stop the GPU VM
colab download -s hw-factory /content/schemarick-hardware-factory-bundle.tar.gz ./schemarick-hardware-factory-bundle.tar.gz
colab stop -s hw-factory
colab usage
```

For interactive Colab execution with Google Drive / S3 / Cloudflare R2 checkpointing, open [`notebooks/schemarick_3pipeline_asset_factory.ipynb`](../notebooks/schemarick_3pipeline_asset_factory.ipynb).
