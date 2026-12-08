"""Usage: python3 sheet.py VIDEO OUT.jpg T1 T2 ... -- grid of frames (4 columns) at the given seconds."""
import subprocess, sys, tempfile
from pathlib import Path

video, out, times = sys.argv[1], sys.argv[2], sys.argv[3:]
tmp = Path(tempfile.mkdtemp(prefix="sheet-"))
ins = []
for i, t in enumerate(times):
    f = tmp / f"{i:02d}.png"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", t, "-i", video, "-frames:v", "1", "-vf", "scale=480:-1", str(f)], check=True)
    ins += ["-i", str(f)]
n = len(times)
rows = (n + 3) // 4
pads = "".join(f"[{i}]" for i in range(n))
subprocess.run(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", f"{pads}xstack=inputs={n}:grid=4x{rows}:fill=black", out], check=True)
print("ok", out)
