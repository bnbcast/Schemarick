import os, pathlib, subprocess, sys, tarfile, time

print("=== GPU ===", flush=True)
print(subprocess.run(["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"], capture_output=True, text=True).stdout.strip(), flush=True)
old_dir = pathlib.Path("/content/old_photos")
old_dir.mkdir(parents=True, exist_ok=True)
with tarfile.open("/content/strict_old_photos.tar.gz", "r:gz") as tf:
    tf.extractall(old_dir)
print("old photos:", len(list(old_dir.glob("*.webp"))), flush=True)
for f in ["/content/colab_setup_env.py", "/content/colab_route_s_strict.py"]:
    subprocess.run([sys.executable, "-m", "py_compile", f], check=True)
log = open("/content/setup.log", "w")
p = subprocess.Popen([sys.executable, "-u", "/content/colab_setup_env.py"], stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, start_new_session=True)
pathlib.Path("/content/setup.pid").write_text(str(p.pid))
time.sleep(2)
print("setup started pid", p.pid, "alive", p.poll() is None, flush=True)
