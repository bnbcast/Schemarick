#!/usr/bin/env python3
"""Download and convert the 175 SparkFun STEP models (distinct sourceUrls that
were previously collapsed onto one placeholder GLB) into individual .glb files
for strict Cycles rendering. Outputs /content/sparkfun_glbs/*.glb and a
renderer-compatible manifest at /content/sparkfun_render_manifest.json.
"""
from __future__ import annotations

import concurrent.futures
import json
import time
import urllib.request
from pathlib import Path

OUT_DIR = Path("/content/sparkfun_glbs")
RAW_DIR = Path("/content/sparkfun_steps")
JOBS = Path("/content/sparkfun_jobs.json")
MANIFEST = Path("/content/sparkfun_render_manifest.json")


def fetch(job: dict) -> tuple[dict, str | None]:
    pkg = job["package"]
    url = job["sourceUrl"]
    raw = RAW_DIR / f"{pkg}.step"
    glb = OUT_DIR / f"{pkg}.glb"
    if glb.exists() and glb.stat().st_size > 0:
        return job, None
    try:
        if not raw.exists() or raw.stat().st_size == 0:
            req = urllib.request.Request(url, headers={"User-Agent": "Schemarick-KiCad-Strict/1.0"})
            with urllib.request.urlopen(req, timeout=45) as resp:
                raw.write_bytes(resp.read(20_000_000))
        import trimesh

        scene = trimesh.load(str(raw), file_type="step", force="scene")
        bounds = scene.bounds
        dims = [float(x) for x in (bounds[1] - bounds[0])] if bounds is not None else [0, 0, 0]
        if max(dims) < 1e-9:
            raise RuntimeError("empty STEP bounds")
        data = scene.export(file_type="glb")
        if len(data) < 100:
            raise RuntimeError("empty GLB")
        glb.write_bytes(data)
        return job, None
    except Exception as exc:
        return job, f"{type(exc).__name__}: {exc}"


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    jobs = json.loads(JOBS.read_text(encoding="utf-8"))
    t0 = time.time()
    ok = 0
    errors = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        for i, (job, err) in enumerate(ex.map(fetch, jobs), 1):
            if err:
                errors.append({"package": job["package"], "error": err})
                print(f"[{i}/{len(jobs)}] FAIL {job['package']} {err}", flush=True)
            else:
                ok += 1
                if i % 20 == 0 or i == len(jobs):
                    print(f"[{i}/{len(jobs)}] ok={ok} err={len(errors)} elapsed={time.time()-t0:.0f}s", flush=True)
    manifest = []
    for job in jobs:
        pkg = job["package"]
        glb = OUT_DIR / f"{pkg}.glb"
        if glb.exists() and glb.stat().st_size > 0:
            manifest.append({
                "package": pkg,
                "footprintRef": None,
                "symbolCount": 0,
                "file": f"models/{pkg}.glb",
                "source": job.get("source") or f"sparkfun:{pkg}",
                "sourceUrl": job.get("sourceUrl"),
                "license": "CC-BY-SA-4.0",
                "widthMm": job.get("widthMm"),
                "depthMm": job.get("depthMm"),
                "heightMm": job.get("heightMm"),
                "bytes": glb.stat().st_size,
            })
    MANIFEST.write_text(json.dumps(manifest, indent=1), encoding="utf-8")
    print(f"SPARKFUN DONE glbs={len(manifest)}/{len(jobs)} errors={len(errors)} in {time.time()-t0:.1f}s", flush=True)
    (Path("/content/sparkfun_errors.json")).write_text(json.dumps(errors, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
