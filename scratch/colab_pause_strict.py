import os, pathlib, signal
p = pathlib.Path("/content/strict.pid")
if p.exists():
    try:
        os.kill(int(p.read_text().strip()), signal.SIGTERM)
        print("paused strict photo job", flush=True)
    except Exception as e:
        print("pause err", e, flush=True)
else:
    print("no strict pid", flush=True)
