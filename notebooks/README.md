# Schemarick Google Colab Expansion Toolkit

Use Google Colab to expand Schemarick's **component catalog, schematic symbols, IPC-7351B PCB footprints, and 3D package models (`.glb`)** without bloating the main JS bundle or wasting compute units.

## Two notebooks included

1. **[`schemarick_colab_expander.ipynb`](schemarick_colab_expander.ipynb)** — Starter pack generator (CPU-first)
   - Outputs `catalog-batch.json`, `footprints-batch.json`, `symbols/*.svg`, `models/*.glb`, and `models-manifest.json`.
   - Best for small curated batches (50–500 parts) and validating parametric IPC footprints & `.glb` packages.
2. **[`schemarick_mega_catalog_pipeline.ipynb`](schemarick_mega_catalog_pipeline.ipynb)** — Mega-scale sharded pipeline (100k+ parts)
   - Resumable **SQLite + Google Drive checkpoint DB** across disconnects.
   - Polite, cached **JLC/LCSC/EasyEDA** ingestion queue + category seeds (MCUs, sensors, actuators, displays, passives, connectors, power).
   - **Package & 3D deduplication** (100,000+ parts share a few thousand unique packages — ~20×–50× storage savings).
   - Exports gzipped category shards (`<= 10,000` parts/shard) + deterministic **SCHB v1** binary index shards matching `src/studio/library-catalog-bin.ts` (`MAX_CATALOG_PARTS = 100,000`).

> **Hosting note for 100k+ scale:** Do **not** commit hundreds of thousands of parts or `.glb` meshes into Git or the main Vite bundle (`scripts/bundle-baseline.json`). Host generated `shards/` externally (e.g., object storage / CDN / release assets) and lazy-load shards on demand. Check third-party redistribution terms before publicly redistributing fetched LCSC/EasyEDA/datasheet assets.

## Runtime strategy (conserving 200 compute units)

| Phase | Recommended runtime | Why |
|---|---|---|
| EasyEDA/LCSC JSON ingestion + SQLite queue | **CPU** | Network-bound & rate-limited — near-zero CU burn. |
| Parametric footprints (IPC-7351B) & symbol SVGs | **CPU** | Pure Python math — takes seconds. |
| Parametric 3D `.glb` packages (`trimesh`) | **CPU** | Deduplicated by **package** (1 `SOIC-8.glb` serves hundreds of ICs). |
| Datasheet PDF OCR / VLM pinout extraction | **GPU (T4/L4)** | Switch to GPU only for this cell; cache PDFs in Google Drive. |
| Hero / organic 3D meshes (boards, servos, displays) | **GPU (T4/L4/A100)** | Optional image-to-3D + mesh decimation to low-poly `.glb`. |

## Local validation & SCHB binary shard building

```bash
# Validate a pack exported from schemarick_colab_expander.ipynb
node --experimental-strip-types scripts/validate-colab-pack.ts .colab-pack

# Build a deterministic SCHB v1 binary index shard from a catalog JSON array
node --experimental-strip-types scripts/build-catalog-shard-index.ts .colab-pack/catalog-batch.json
```
