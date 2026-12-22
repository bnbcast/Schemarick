#!/usr/bin/env python3
"""Batch-render all 2,350 unique official KiCad / SparkFun / Adafruit / Espressif / Seeed
1:1 .glb 3D package models to strict top-down studio art.

Run inside Blender:
  blender -b -P /content/colab_render_kicad_models.py -- \
     --glb-dir /content/kicad_glbs --manifest /content/models-manifest.json \
     --out /content/strict_out/kicad --res 512 --limit 0

Outputs:
  photos/<package>.webp  (lossy q92 RGBA, alpha preserved)  -> web art
  qa/<package>.json      (strict CAD provenance + render QA)
  hires/<package>.png    (optional with --save-hires)
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Euler, Vector
from PIL import Image


def configure_cycles_gpu() -> str:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    chosen = "CPU"
    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            devs = [d for d in prefs.devices if d.type in ("OPTIX", "CUDA")]
            if devs:
                for d in prefs.devices:
                    d.use = True
                scene.cycles.device = "GPU"
                chosen = f"{backend}:{devs[0].name}"
                break
        except Exception:
            continue
    scene.cycles.samples = 20
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.use_denoising = True
    scene.render.use_persistent_data = True
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 1
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 2
    scene.cycles.transparent_max_bounces = 2
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    for vt in ("AgX", "Filmic", "Standard"):
        try:
            scene.view_settings.view_transform = vt
            if vt == "AgX":
                scene.view_settings.look = "AgX - Medium High Contrast"
                scene.view_settings.exposure = -0.25
            elif vt == "Filmic":
                scene.view_settings.look = "Medium High Contrast"
                scene.view_settings.exposure = -0.35
            break
        except Exception:
            continue
    return chosen


def setup_rig():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    backend = configure_cycles_gpu()
    scene = bpy.context.scene
    world = bpy.data.worlds.new("StrictStudioWorld")
    scene.world = world
    world.use_nodes = True
    wn = world.node_tree.nodes
    wl = world.node_tree.links
    wn.clear()
    bg = wn.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.48, 0.49, 0.52, 1.0)
    bg.inputs["Strength"].default_value = 0.42
    wout = wn.new("ShaderNodeOutputWorld")
    wl.new(bg.outputs["Background"], wout.inputs["Surface"])

    rig = bpy.data.collections.new("StudioRig")
    scene.collection.children.link(rig)
    cam_data = bpy.data.cameras.new("OrthoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 0.03
    cam_data.clip_start = 0.0005
    cam_data.clip_end = 5.0
    cam = bpy.data.objects.new("OrthoCam", cam_data)
    cam.location = (0.0, 0.0, 0.35)
    cam.rotation_euler = (0.0, 0.0, 0.0)
    rig.objects.link(cam)
    scene.camera = cam

    def light(name, loc, rot_deg, size, energy, color=(1.0, 0.99, 0.97)):
        ld = bpy.data.lights.new(name=name, type="AREA")
        ld.shape = "RECTANGLE"
        ld.size = size
        ld.size_y = size * 0.8
        ld.energy = energy
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        rig.objects.link(lo)

    light("KeySoftbox", (-0.42, 0.45, 0.85), (-24.0, -22.0, 0.0), 0.72, 5.0)
    light("FillSoftbox", (0.48, -0.36, 0.80), (22.0, 26.0, 0.0), 0.80, 3.0)
    light("RimLight", (-0.52, -0.40, 0.42), (46.0, -40.0, 0.0), 0.42, 2.0, (0.95, 0.97, 1.0))
    col = bpy.data.collections.new("PartAssets")
    scene.collection.children.link(col)
    return cam, col, backend


def clear_col(col):
    for obj in list(col.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.textures, bpy.data.node_groups):
        for block in list(coll):
            if block.users == 0:
                try:
                    coll.remove(block)
                except Exception:
                    pass


def import_and_normalize(col, glb_path: Path, source: str):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    imported = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in imported if o.type == "MESH"]
    if not meshes:
        return None, "no-mesh"
    for o in imported:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        col.objects.link(o)
    bpy.context.view_layer.update()
    pts = [m.matrix_world @ Vector(c) for m in meshes for c in m.bound_box]
    arr = np.array([[p.x, p.y, p.z] for p in pts], dtype=np.float64)
    spans = arr.max(axis=0) - arr.min(axis=0)
    if spans.max() < 1e-9:
        return None, "degenerate-bounds"
    root = bpy.data.objects.new("CadRoot", None)
    col.objects.link(root)
    for o in imported:
        if o.parent is None:
            o.parent = root

    # Determine height axis and rotate so it becomes Z.
    min_axis = int(np.argmin(spans))
    if min_axis == 1:
        root.rotation_euler = Euler((math.pi / 2, 0.0, 0.0), "XYZ")
    elif min_axis == 0:
        root.rotation_euler = Euler((0.0, math.pi / 2, 0.0), "XYZ")
    bpy.context.view_layer.update()

    # Scale mm -> m if the model is in millimetres.
    pts2 = [m.matrix_world @ Vector(c) for m in meshes for c in m.bound_box]
    arr2 = np.array([[p.x, p.y, p.z] for p in pts2], dtype=np.float64)
    spans2 = arr2.max(axis=0) - arr2.min(axis=0)
    max_xy = float(max(spans2[0], spans2[1]))
    if max_xy > 0.35:
        root.scale = (0.001, 0.001, 0.001)
    bpy.context.view_layer.update()

    # For multi-part official assemblies, flip so the protruding component side faces +Z.
    if not str(source).startswith("kicad-footprints-1to1") and len(meshes) >= 2:
        stats = []
        for m in meshes:
            if not m.data.vertices:
                continue
            mw = m.matrix_world
            mp = [mw @ Vector(c) for c in m.bound_box]
            xs = [p.x for p in mp]
            ys = [p.y for p in mp]
            zs = [p.z for p in mp]
            stats.append(((max(xs) - min(xs)) * (max(ys) - min(ys)), 0.5 * (max(zs) + min(zs))))
        if len(stats) >= 2:
            stats.sort(key=lambda t: t[0], reverse=True)
            if float(np.mean([t[1] for t in stats[1:]])) < stats[0][1] - 1e-5:
                root.rotation_euler.x += math.pi
                bpy.context.view_layer.update()

    # Tune generic gray materials from STEP conversions (leave authored PBR materials alone).
    if not str(source).startswith("kicad-footprints-1to1"):
        for m in meshes:
            for slot in m.material_slots:
                mat = slot.material
                if not mat or not mat.use_nodes:
                    continue
                bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if not bsdf:
                    continue
                try:
                    r, g, b, _ = bsdf.inputs["Base Color"].default_value
                except Exception:
                    continue
                spread = max(r, g, b) - min(r, g, b)
                if spread < 0.08 and r > 0.16:
                    bsdf.inputs["Base Color"].default_value = (0.70, 0.72, 0.76, 1.0)
                    bsdf.inputs["Metallic"].default_value = 0.88
                    bsdf.inputs["Roughness"].default_value = 0.26
                elif r > 0.45 and g > 0.25 and b < 0.2:
                    bsdf.inputs["Metallic"].default_value = 0.92
                    bsdf.inputs["Roughness"].default_value = 0.20
                elif spread < 0.08 and r <= 0.16:
                    bsdf.inputs["Base Color"].default_value = (0.035, 0.038, 0.045, 1.0)
                    bsdf.inputs["Metallic"].default_value = 0.05
                    bsdf.inputs["Roughness"].default_value = 0.36

    pts3 = [m.matrix_world @ Vector(c) for m in meshes for c in m.bound_box]
    arr3 = np.array([[p.x, p.y, p.z] for p in pts3], dtype=np.float64)
    c3 = (arr3.max(axis=0) + arr3.min(axis=0)) * 0.5
    root.location = Vector((-c3[0], -c3[1], -c3[2]))
    bpy.context.view_layer.update()
    return meshes, None


def render_one(cam, col, meshes, tmp_png: Path, res: int):
    scene = bpy.context.scene
    pts = [m.matrix_world @ Vector(c) for m in meshes for c in m.bound_box]
    arr = np.array([[p.x, p.y, p.z] for p in pts], dtype=np.float64)
    mn, mx = arr.min(axis=0), arr.max(axis=0)
    cx, cy, cz = float((mn[0] + mx[0]) * 0.5), float((mn[1] + mx[1]) * 0.5), float(mx[2])
    span_x = max(1e-6, float(mx[0] - mn[0]))
    span_y = max(1e-6, float(mx[1] - mn[1]))
    margin = 1.15
    if span_x >= span_y:
        res_x = res
        res_y = max(128, int(round(res * (span_y / span_x))))
        ortho = span_x * margin
    else:
        res_y = res
        res_x = max(128, int(round(res * (span_x / span_y))))
        ortho = span_y * margin
    res_x += res_x % 2
    res_y += res_y % 2
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    cam.location = (cx, cy, cz + max(0.05, max(span_x, span_y) * 6.0 + 0.15))
    cam.data.ortho_scale = ortho
    cam.data.clip_end = max(5.0, cam.location.z - cz + max(span_x, span_y) + 1.0)
    bpy.context.view_layer.update()
    scene.render.filepath = str(tmp_png)
    bpy.ops.render.render(write_still=True)
    im = Image.open(tmp_png).convert("RGBA")
    rgba = np.asarray(im)
    alpha = rgba[:, :, 3]
    fg = alpha > 12
    if fg.sum() < 16:
        return None, None, (res_x, res_y)
    ys, xs = np.where(fg)
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    cropped = im.crop((x0, y0, x1, y1))
    cw, ch = cropped.size
    pad = max(8, int(round(max(cw, ch) * 0.055)))
    canvas = Image.new("RGBA", (cw + pad * 2, ch + pad * 2), (0, 0, 0, 0))
    canvas.paste(cropped, (pad, pad), cropped)
    cov = float((np.asarray(canvas)[:, :, 3] >= 128).mean())
    return canvas, cov, (res_x, res_y)


def main():
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--glb-dir", default="/content/kicad_glbs")
    ap.add_argument("--manifest", default="/content/models-manifest.json")
    ap.add_argument("--out", default="/content/strict_out/kicad")
    ap.add_argument("--res", type=int, default=512)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--only", default="")
    ap.add_argument("--save-hires", action="store_true")
    ap.add_argument("--quality", type=int, default=92)
    args = ap.parse_args(argv)

    out_dir = Path(args.out)
    photos = out_dir / "photos"
    qa = out_dir / "qa"
    hires = out_dir / "hires"
    photos.mkdir(parents=True, exist_ok=True)
    qa.mkdir(parents=True, exist_ok=True)
    if args.save_hires:
        hires.mkdir(parents=True, exist_ok=True)
    tmp_png = Path("/tmp/_strict_kicad_render.png")

    records = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    # One canonical render per unique package name (dedupe repeated sparkfun_step_model records).
    uniq = {}
    for m in records:
        pkg = str(m.get("package") or "")
        if pkg and pkg not in uniq:
            uniq[pkg] = m
    items = list(uniq.items())
    if args.only:
        want = {s.strip() for s in args.only.split(",") if s.strip()}
        items = [(p, m) for p, m in items if p in want]
    if args.limit > 0:
        items = items[: args.limit]
    todo = []
    for pkg, m in items:
        if (photos / f"{pkg}.webp").exists() and (qa / f"{pkg}.json").exists():
            try:
                old = json.loads((qa / f"{pkg}.json").read_text(encoding="utf-8"))
                if old.get("overall_pass"):
                    continue
            except Exception:
                pass
        todo.append((pkg, m))
    print(f"KICAD RENDER: total_unique={len(items)} todo={len(todo)}", flush=True)
    if not todo:
        print("KICAD RENDER DONE nothing to do", flush=True)
        return

    t0 = time.time()
    start_all = time.time()
    cam, col, backend = setup_rig()
    print(f"Cycles backend {backend}", flush=True)
    ok = fail = 0
    for i, (pkg, m) in enumerate(todo, 1):
        t1 = time.time()
        rel_file = str(m.get("file") or f"models/{pkg}.glb")
        glb_path = Path(args.glb_dir) / Path(rel_file).name
        rec = {
            "package": pkg,
            "footprintRef": m.get("footprintRef"),
            "symbolCount": m.get("symbolCount", 0),
            "source": m.get("source"),
            "sourceUrl": m.get("sourceUrl"),
            "license": m.get("license") or "CC-BY-SA-4.0",
            "referenceType": "kicad-3d",
            "physicalSide": "top",
            "mirrored": False,
            "route": "ROUTE_S_CAD_CYCLES",
            "dimsMm": [m.get("widthMm"), m.get("depthMm"), m.get("heightMm")],
            "overall_pass": False,
        }
        try:
            if not glb_path.exists():
                raise RuntimeError(f"missing glb {glb_path}")
            rec["glbFile"] = glb_path.name
            rec["glbSha256"] = hashlib.sha256(glb_path.read_bytes()).hexdigest()
            rec["glbBytes"] = glb_path.stat().st_size
            clear_col(col)
            meshes, err = import_and_normalize(col, glb_path, str(m.get("source") or ""))
            if err or not meshes:
                raise RuntimeError(err or "import failed")
            canvas, cov, raw_res = render_one(cam, col, meshes, tmp_png, args.res)
            if canvas is None:
                raise RuntimeError("empty render")
            out_webp = photos / f"{pkg}.webp"
            buf = io.BytesIO()
            canvas.save(buf, format="WEBP", quality=args.quality, method=4)
            out_webp.write_bytes(buf.getvalue())
            if args.save_hires:
                canvas.save(hires / f"{pkg}.png")
            # verify decoded output round-trip
            back = Image.open(out_webp).convert("RGBA")
            back_arr = np.asarray(back)
            rec.update(
                {
                    "file": f"photos/{pkg}.webp",
                    "w": canvas.size[0],
                    "h": canvas.size[1],
                    "renderRes": list(raw_res),
                    "bytes": out_webp.stat().st_size,
                    "alphaCoverage": round(float((back_arr[:, :, 3] >= 128).mean()), 5),
                    "maxAlpha": int(back_arr[:, :, 3].max()),
                    "overall_pass": bool(back_arr[:, :, 3].max() > 200 and 0.02 <= cov <= 0.995),
                    "notes": "Official 1:1 KiCad/SparkFun/Adafruit CAD package rendered via Cycles studio orthographic top view; source GLB hash recorded.",
                    "durationSec": round(time.time() - t1, 2),
                }
            )
            if rec["overall_pass"]:
                ok += 1
                if i <= 5 or i % 50 == 0 or i == len(todo):
                    print(f"[{i}/{len(todo)}] PASS {pkg} {canvas.size} cov={cov:.3f} {rec['bytes']}B {rec['durationSec']}s", flush=True)
            else:
                fail += 1
                print(f"[{i}/{len(todo)}] FAIL {pkg} alpha coverage {cov:.4f}", flush=True)
        except Exception as exc:
            fail += 1
            rec["error"] = f"{type(exc).__name__}: {exc}"
            rec["durationSec"] = round(time.time() - t1, 2)
            if i <= 10 or i % 50 == 0:
                print(f"[{i}/{len(todo)}] FAIL {pkg} :: {rec['error']}", flush=True)
        qa.write_text(json.dumps(rec, indent=2), encoding="utf-8")
        if i % 100 == 0:
            print(f"  progress {i}/{len(todo)} ok={ok} fail={fail} elapsed={time.time()-start_all:.0f}s", flush=True)
    print(f"KICAD RENDER DONE ok={ok} fail={fail} in {time.time()-t0:.1f}s", flush=True)


if __name__ == "__main__":
    main()
