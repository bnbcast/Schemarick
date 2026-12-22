import os, pathlib, subprocess, sys, time

py = sys.executable
print("python:", py, flush=True)

# Verify uploaded pipeline scripts compile and contain expected updates
for f in [
    "/content/colab_route_c_and_vlm_qa.py",
    "/content/colab_vlm_qa_and_package.py",
    "/content/colab_run_c_and_package.py",
]:
    subprocess.run([py, "-m", "py_compile", f], check=True)
route_src = pathlib.Path("/content/colab_route_c_and_vlm_qa.py").read_text(encoding="utf-8")
print("route_c region fix present:", 'region="us-en"' in route_src, "| BiRefNet HR:", "BiRefNet_HR-matting" in route_src, flush=True)
vlm_src = pathlib.Path("/content/colab_vlm_qa_and_package.py").read_text(encoding="utf-8")
print("vlm 7B present:", "Qwen2.5-VL-7B" in vlm_src, "| 4bit fallback:", "BitsAndBytesConfig" in vlm_src, flush=True)

manifest = pathlib.Path("/content/factory/manifest.sqlite")
print("manifest exists:", manifest.exists(), manifest.stat().st_size if manifest.exists() else 0, flush=True)
print("existing photos:", len(list(pathlib.Path("/content/existing_photos").glob("*.webp"))), flush=True)

log_path = pathlib.Path("/content/run_c.log")
pid_path = pathlib.Path("/content/run_c.pid")
log_f = open(log_path, "w")
p = subprocess.Popen(
    [py, "-u", "/content/colab_run_c_and_package.py"],
    stdout=log_f,
    stderr=subprocess.STDOUT,
    stdin=subprocess.DEVNULL,
    start_new_session=True,
    env={**os.environ, "PYTHONUNBUFFERED": "1"},
)
pid_path.write_text(str(p.pid))
time.sleep(2)
print("started pipeline pid", p.pid, "alive", p.poll() is None, "log", log_path, flush=True)
