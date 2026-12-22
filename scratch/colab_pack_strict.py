import pathlib, subprocess, tarfile
src = pathlib.Path("/content/strict_out")
tar_path = pathlib.Path("/content/strict_out_pack.tar.gz")
with tarfile.open(tar_path, "w:gz", compresslevel=6) as tf:
    for sub in ("photos", "qa"):
        d = src / sub
        if d.exists():
            for f in sorted(d.iterdir()):
                if f.is_file():
                    tf.add(f, arcname=f"{sub}/{f.name}")
print("packed", tar_path.stat().st_size, "files", len(list((src/"photos").glob("*.webp"))), len(list((src/"qa").glob("*.json"))), flush=True)
