import os, pathlib
for name in ["setup", "render", "strict"]:
    pid_path = pathlib.Path(f"/content/{name}.pid")
    alive = None
    if pid_path.exists():
        try:
            os.kill(int(pid_path.read_text().strip()), 0)
            alive = True
        except Exception:
            alive = False
    log_path = pathlib.Path(f"/content/{name}.log")
    print(f"=== {name}: alive={alive} log_exists={log_path.exists()}", flush=True)
    if log_path.exists():
        size = log_path.stat().st_size
        with open(log_path, "rb") as f:
            f.seek(max(0, size - 6000))
            tail = f.read().decode("utf-8", errors="ignore")
        print(tail[-4000:], flush=True)
