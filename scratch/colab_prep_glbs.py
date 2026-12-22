import pathlib, subprocess, tarfile, time

glb_dir = pathlib.Path("/content/kicad_glbs")
glb_dir.mkdir(parents=True, exist_ok=True)
for i in range(1, 5):
    p = pathlib.Path(f"/content/kicad_glbs_part{i}.tar.gz")
    if not p.exists():
        print("missing part", i, flush=True)
        continue
    with tarfile.open(p, "r:gz") as tf:
        tf.extractall(glb_dir)
    print("extracted part", i, "total glbs", len(list(glb_dir.glob("*.glb"))), flush=True)
# verify blender script compiles
subprocess.run(["/content/tools/blender/4.2/python/bin/python3.11", "-m", "py_compile", "/content/colab_render_kicad_models.py"], check=True)
print("blender script compile ok", flush=True)
