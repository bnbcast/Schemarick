import os, pathlib, shutil, signal, subprocess, sys, time

pid_path = pathlib.Path("/content/strict.pid")
if pid_path.exists():
    try:
        os.kill(int(pid_path.read_text().strip()), signal.SIGTERM)
        time.sleep(1)
    except Exception:
        pass
for sub in ("photos", "qa"):
    d = pathlib.Path("/content/strict_out") / sub
    if d.exists():
        shutil.rmtree(d)
log = open("/content/strict.log", "w")
p = subprocess.Popen(
    [sys.executable, "-u", "/content/colab_route_s_strict.py", "--jobs", "/content/strict_jobs.json", "--old-dir", "/content/old_photos", "--out", "/content/strict_out"],
    stdout=log,
    stderr=subprocess.STDOUT,
    stdin=subprocess.DEVNULL,
    start_new_session=True,
    env={**os.environ, "PYTHONUNBUFFERED": "1"},
)
pid_path.write_text(str(p.pid))
time.sleep(3)
print("strict FULL started pid", p.pid, "alive", p.poll() is None, flush=True)
