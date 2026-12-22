import os, pathlib

pid_path = pathlib.Path("/content/run_c.pid")
alive = None
if pid_path.exists():
    try:
        pid = int(pid_path.read_text().strip())
        os.kill(pid, 0)
        alive = True
    except Exception:
        alive = False
log_path = pathlib.Path("/content/run_c.log")
print("pipeline_alive:", alive, flush=True)
if log_path.exists():
    size = log_path.stat().st_size
    with open(log_path, "rb") as f:
        f.seek(max(0, size - 12000))
        tail = f.read().decode("utf-8", errors="ignore")
    print(tail[-8000:], flush=True)
else:
    print("no log yet", flush=True)
