import pathlib, subprocess, sys, time

log = open("/content/sparkfun.log", "a")
p = subprocess.Popen(
    [sys.executable, "-u", "/content/colab_convert_sparkfun_steps.py"],
    stdout=log,
    stderr=subprocess.STDOUT,
    stdin=subprocess.DEVNULL,
    start_new_session=True,
)
pathlib.Path("/content/sparkfun.pid").write_text(str(p.pid))
time.sleep(2)
print("sparkfun started pid", p.pid, "alive", p.poll() is None, flush=True)
