#!/usr/bin/env python3
"""Generate one narration mp3 per scene with the `speech` tool, print durations."""
import json, os, subprocess, sys, time

ROOT = os.path.dirname(os.path.abspath(__file__))
cfg = json.load(open(os.path.join(ROOT, "scenes.json")))
only = sys.argv[1:]
total = 0.0
for sc in cfg["scenes"]:
    if only and sc["id"] not in only:
        continue
    out = os.path.join(ROOT, "audio", f"{sc['id']}.mp3")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    t0 = time.time()
    rel = os.path.relpath(out, "/workspace")
    r = subprocess.run(["speech", sc["text"], "--voice", cfg["voice"], "--out", rel], capture_output=True, text=True, cwd="/workspace", timeout=180, env={**os.environ, "PATH": "/workspace/.local/bin:" + os.environ.get("PATH", "")})
    if r.returncode != 0:
        print("FAILED", sc["id"], r.stdout[-300:], r.stderr[-300:]); sys.exit(1)
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out], capture_output=True, text=True).stdout.strip())
    total += dur
    print(f"{sc['id']}: {dur:5.2f}s audio (gen {time.time()-t0:.1f}s)  {sc['title']}")
print(f"total narration: {total:.2f}s ({total/60:.2f} min)")
