#!/usr/bin/env python3
"""Publish trained board-art model artifacts to a GitHub repo + release.

Uses the stored git credential for github.com (x-access-token) for API auth.
Large files (ControlNet weights) are uploaded as GitHub Release assets; small
files (LoRA, scripts, README, showcase images, metadata) are pushed via git.

Usage:
  python scripts/publish_model_github.py --stage-dir scratch/model_repo \
      --repo-name schemarick-board-art-ai --tag v1.0.0
"""
from __future__ import annotations

import argparse
import json
import mimetypes
import pathlib
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request


def get_token() -> str:
    r = subprocess.run(["git", "credential", "fill"], input="protocol=https\nhost=github.com\n\n",
                       text=True, capture_output=True, check=True)
    for line in r.stdout.splitlines():
        if line.startswith("password="):
            return line.split("=", 1)[1].strip()
    raise RuntimeError("no github credential found")


def api(method: str, path: str, token: str, body: dict | None = None, raw: bytes | None = None,
        content_type: str = "application/json") -> tuple[int, object]:
    url = path if path.startswith("http") else "https://api.github.com" + path
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(url, data=data, method=method, headers={
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "User-Agent": "schemarick-model-publisher",
        "Content-Type": content_type,
        "X-GitHub-Api-Version": "2022-11-28",
    })
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            txt = resp.read().decode("utf-8", errors="replace")
            return resp.status, (json.loads(txt) if txt.strip() else None)
    except urllib.error.HTTPError as e:
        txt = e.read().decode("utf-8", errors="replace")
        return e.code, txt


def run(cmd: list[str], cwd: pathlib.Path | None = None, check: bool = True) -> str:
    print("+", " ".join(cmd[:4]), "...", flush=True)
    r = subprocess.run(cmd, cwd=cwd, text=True, capture_output=True)
    if r.stdout.strip():
        print(r.stdout.strip()[-1200:], flush=True)
    if r.stderr.strip():
        print(r.stderr.strip()[-1200:], file=sys.stderr, flush=True)
    if check and r.returncode != 0:
        raise RuntimeError(f"command failed rc={r.returncode}: {cmd}")
    return r.stdout


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage-dir", default="scratch/model_repo")
    ap.add_argument("--repo-name", default="schemarick-board-art-ai")
    ap.add_argument("--tag", default="v1.0.0")
    ap.add_argument("--assets-dir", default="", help="dir with large release assets (controlnet)")
    ap.add_argument("--private", action="store_true")
    ap.add_argument("--description", default="Schemarick MCU board art AI: SD1.5 LoRA + ControlNet trained on 1,300+ open KiCad boards")
    args = ap.parse_args()

    stage = pathlib.Path(args.stage_dir).resolve()
    if not stage.exists():
        raise SystemExit(f"missing stage dir {stage}")
    token = get_token()
    code, me = api("GET", "/user", token)
    if code != 200:
        raise SystemExit(f"auth failed {code}: {me}")
    owner = me["login"]
    print(f"authenticated as {owner}", flush=True)
    code, repo = api("GET", f"/repos/{owner}/{args.repo_name}", token)
    if code == 404:
        code, repo = api("POST", "/user/repos", token, body={
            "name": args.repo_name, "description": args.description,
            "private": bool(args.private), "has_issues": True, "has_wiki": False,
            "auto_init": False,
        })
        if code not in (200, 201):
            raise SystemExit(f"create repo failed {code}: {repo}")
        print(f"created repo {repo['full_name']}", flush=True)
    elif code == 200:
        print(f"repo exists {repo['full_name']}", flush=True)
    else:
        raise SystemExit(f"repo lookup failed {code}: {repo}")

    remote = f"https://github.com/{owner}/{args.repo_name}.git"
    if not (stage / ".git").exists():
        run(["git", "init", "-b", "main"], cwd=stage)
    run(["git", "config", "user.name", "bnbcast"], cwd=stage, check=False)
    run(["git", "config", "user.email", "mirsieolien@gmail.com"], cwd=stage, check=False)
    run(["git", "add", "-A"], cwd=stage)
    # allow empty? no
    run(["git", "commit", "-m", "Add Schemarick board-art AI model, LoRA, showcase and training pipeline"], cwd=stage, check=False)
    run(["git", "remote", "remove", "origin"], cwd=stage, check=False)
    run(["git", "remote", "add", "origin", remote], cwd=stage)
    run(["git", "push", "-u", "origin", "main"], cwd=stage)

    # create release + upload large assets
    assets_dir = pathlib.Path(args.assets_dir).resolve() if args.assets_dir else None
    asset_files: list[pathlib.Path] = []
    if assets_dir and assets_dir.exists():
        for p in sorted(assets_dir.iterdir()):
            if p.is_file() and p.stat().st_size > 0:
                asset_files.append(p)
    if asset_files:
        code, rel = api("POST", f"/repos/{owner}/{args.repo_name}/releases", token, body={
            "tag_name": args.tag, "name": f"Model weights {args.tag}",
            "body": "Trained LoRA + ControlNet weights and generated showcase for Schemarick MCU board art.",
            "draft": False, "prerelease": False,
        })
        if code not in (200, 201):
            # maybe release exists
            code, rel = api("GET", f"/repos/{owner}/{args.repo_name}/releases/tags/{args.tag}", token)
        if code == 200:
            upload_url = rel["upload_url"].split("{")[0]
            for p in asset_files:
                size_mb = p.stat().st_size / 1e6
                print(f"uploading release asset {p.name} ({size_mb:.1f} MB)...", flush=True)
                ctype = mimetypes.guess_type(p.name)[0] or "application/octet-stream"
                code, resp = api("POST", f"{upload_url}?name={urllib.parse.quote(p.name)}", token,
                                 raw=p.read_bytes(), content_type=ctype)
                if code in (200, 201):
                    print(f"  uploaded: {resp.get('browser_download_url')}", flush=True)
                else:
                    print(f"  upload failed {code}: {str(resp)[:300]}", flush=True)
        else:
            print(f"release creation failed {code}: {str(rel)[:300]}", flush=True)
    print(f"repo: https://github.com/{owner}/{args.repo_name}", flush=True)


if __name__ == "__main__":
    import urllib.parse
    main()
