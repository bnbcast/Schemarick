import os, pathlib, subprocess, sys, time

extra = os.environ.get("STRICT_EXTRA", "").split()
log = open("/content/strict.log", "a")
p = subprocess.Popen(
    [sys.executable, "-u", "/content/colab_route_s_strict.py", "--jobs", "/content/strict_jobs.json", "--old-dir", "/content/old_photos", "--out", "/content/strict_out", *extra],
    stdout=log,
    stderr=subprocess.STDOUT,
    stdin=subprocess.DEVNULL,
    start_new_session=True,
    env={**os.environ, "PYTHONUNBUFFERED": "1"},
)
pathlib.Path("/content/strict.pid").write_text(str(p.pid))
time.sleep(3)
print("strict started pid", p.pid, "alive", p.poll() is None, "extra", extra, flush=True)
