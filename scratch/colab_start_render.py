import os, pathlib, subprocess, sys, time

extra = os.environ.get("RENDER_EXTRA", "").split()
log = open("/content/render.log", "a")
p = subprocess.Popen(
    [
        "/content/tools/blender/blender",
        "-b",
        "-P",
        "/content/colab_render_kicad_models.py",
        "--",
        "--glb-dir",
        os.environ.get("RENDER_GLB_DIR", "/content/kicad_glbs"),
        "--manifest",
        os.environ.get("RENDER_MANIFEST", "/content/models-manifest.json"),
        "--out",
        os.environ.get("RENDER_OUT", "/content/strict_out/kicad"),
        "--res",
        "512",
        *extra,
    ],
    stdout=log,
    stderr=subprocess.STDOUT,
    stdin=subprocess.DEVNULL,
    start_new_session=True,
    env={**os.environ, "PYTHONUNBUFFERED": "1"},
)
pathlib.Path("/content/render.pid").write_text(str(p.pid))
time.sleep(4)
print("render started pid", p.pid, "alive", p.poll() is None, "extra", extra, flush=True)
