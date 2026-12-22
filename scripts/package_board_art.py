#!/usr/bin/env python3
"""Package Qwen vector board art (scratch/qwen_vector_out) into public/board-art/.

Outputs:
  public/board-art/boards/{boardId}.webp        1024x1024 RGBA WebP (alpha from KiCad 3D render)
  public/board-art/manifest.json                board metadata + catalog slug map + artBbox
  public/board-art/ATTRIBUTION.md               source repo / license attribution
"""
from __future__ import annotations

import argparse
import json
import pathlib
import sys
from datetime import datetime, timezone

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[1]


def alpha_bbox(img: Image.Image, thresh: int = 8) -> list[float]:
    a = img.getchannel("A")
    w, h = a.size
    # Use a downsampled mask for speed but keep 4-decimal precision.
    mask = a.point(lambda v: 255 if v > thresh else 0)
    box = mask.getbbox()
    if not box:
        return [0.06, 0.06, 0.94, 0.94]
    x0, y0, x1, y1 = box
    return [round(x0 / w, 4), round(y0 / h, 4), round(x1 / w, 4), round(y1 / h, 4)]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=str(ROOT / "scratch" / "qwen_vector_out" / "generated"))
    ap.add_argument("--out", default=str(ROOT / "public" / "board-art"))
    ap.add_argument("--map", default=str(ROOT / "scratch" / "board_art_catalog_map.json"))
    ap.add_argument("--index", default=str(ROOT / "scratch" / "mcu_ai_dataset" / "index.json"))
    ap.add_argument("--targets", default=str(ROOT / "scratch" / "mcu_targets.json"))
    ap.add_argument("--quality", type=int, default=88)
    ap.add_argument("--method", type=int, default=2)
    args = ap.parse_args()

    src = pathlib.Path(args.src)
    out = pathlib.Path(args.out)
    boards_dir = out / "boards"
    boards_dir.mkdir(parents=True, exist_ok=True)

    raw_map = json.loads(pathlib.Path(args.map).read_text(encoding="utf-8"))
    cat_map: dict[str, list[str]] = {k: v for k, v in raw_map.items() if not k.startswith("_")}
    idx = json.loads(pathlib.Path(args.index).read_text(encoding="utf-8"))
    lic_by_id = {b["id"]: b.get("license", "unknown") for b in idx.get("boards", [])}
    targets = {t["id"]: t for t in json.loads(pathlib.Path(args.targets).read_text(encoding="utf-8"))}

    # Load catalog slugs to validate mapping targets
    catalog_path = ROOT / "public" / "kicad-pack" / "hardware-assets.json"
    catalog = json.loads(catalog_path.read_text(encoding="utf-8")) if catalog_path.exists() else {}

    catalog_index: dict[str, str] = {}
    for bid, slugs in cat_map.items():
        for s in slugs:
            if catalog and s not in catalog:
                print(f"WARN mapping slug not in catalog: {bid} -> {s}")
                continue
            catalog_index[s] = bid

    entries: dict[str, dict] = {}
    skipped = 0
    if not src.exists():
        print(f"ERROR source dir missing: {src}")
        return 1
    for d in sorted(src.iterdir()):
        if not d.is_dir():
            continue
        ai = d / "ai_00.png"
        meta_p = d / "meta.json"
        if not ai.exists() or not meta_p.exists():
            skipped += 1
            continue
        meta = json.loads(meta_p.read_text(encoding="utf-8"))
        bid = meta.get("id") or d.name.split("__", 1)[0]
        img = Image.open(ai).convert("RGBA")
        w, h = img.size
        bbox = alpha_bbox(img)
        webp_rel = f"board-art/boards/{bid}.webp"
        webp_path = boards_dir / f"{bid}.webp"
        img.save(webp_path, "WEBP", quality=args.quality, method=args.method)
        t = targets.get(bid, {})
        entry = {
            "id": bid,
            "name": meta.get("name") or pathlib.Path(t.get("relpath", bid)).stem.replace("_", " "),
            "file": webp_rel,
            "w": w,
            "h": h,
            "artBbox": bbox,
            "catalogSlugs": cat_map.get(bid, []),
            "repo": meta.get("repo") or t.get("repo"),
            "relpath": meta.get("relpath") or t.get("relpath"),
            "license": lic_by_id.get(bid, "unknown"),
            "model": meta.get("model"),
            "pipeline": meta.get("pipeline"),
            "style": meta.get("style", "vector"),
            "provenance": "ai-cad-hybrid",
            "silkscreen": meta.get("silkscreen"),
            "loraWeight": meta.get("lora_weight"),
            "steps": meta.get("steps"),
            "bytes": webp_path.stat().st_size,
        }
        entries[bid] = entry

    # Drop catalog slugs whose art was not packaged in this run.
    catalog_index = {s: bid for s, bid in catalog_index.items() if bid in entries}

    manifest = {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "model": "Qwen/Qwen-Image-Edit-2511",
        "adapter": "lightx2v/Qwen-Image-Edit-2511-Lightning (8-step bf16 LoRA)",
        "pipeline": "clean-silk-v5-vector",
        "provenance": "ai-cad-hybrid",
        "note": "AI restyle of KiCad 10 2D layout + 3D render with deterministic KiCad F.Silkscreen overlay; alpha mask from KiCad 3D render. Canonical hardware-photos assets remain the default; these are an additive labelled variant.",
        "count": len(entries),
        "catalog": dict(sorted(catalog_index.items())),
        "boards": dict(sorted(entries.items())),
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    # Attribution doc grouped by repo/license
    lines = [
        "# AI Vector Board Art — Attribution",
        "",
        "These images are `ai-cad-hybrid` restyles generated from open KiCad PCB layouts in the harvested board corpus",
        "(`scratch/mcu_ai_dataset/index.json`) with Qwen-Image-Edit-2511 + Lightning 8-step LoRA, overlaid with the",
        "deterministic KiCad F.Silkscreen layer. Source layouts retain their original repository licenses listed below.",
        "",
        "| Board | Name | Source repo | License | File |",
        "| --- | --- | --- | --- | --- |",
    ]
    for bid, e in sorted(entries.items()):
        lines.append(f"| {bid} | {e['name']} | {e['repo']} | {e['license']} | `{e['file']}` |")
    (out / "ATTRIBUTION.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

    total_mb = sum(e["bytes"] for e in entries.values()) / (1024 * 1024)
    print(f"packaged {len(entries)} boards (skipped {skipped}) -> {out} ({total_mb:.1f} MB webp)")
    print(f"catalog mappings: {len(catalog_index)} slugs -> {len({v for v in catalog_index.values()})} boards")
    return 0


if __name__ == "__main__":
    sys.exit(main())
