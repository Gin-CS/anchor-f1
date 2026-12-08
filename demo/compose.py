"""Builds web/anchor-demo.mp4 from the recorded parts, the hackathon live run, Qoder screenshots and Ava narration.

Run from anything: python3 demo/compose.py   (inputs in demo/build/v3, see record.sh)
"""
import subprocess
import textwrap
from pathlib import Path

DEMO = Path(__file__).resolve().parent
B = DEMO / "build" / "v3"
SEG = B / "seg"
SEG.mkdir(exist_ok=True)
W, H, FPS = 1440, 900, 30
FONT = "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"
BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(f"FAILED: {' '.join(map(str, cmd))[:300]}\n{r.stderr[-1500:]}")


def dur(p):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)], capture_output=True, text=True).stdout)


def esc(s):
    return s.replace("\\", "\\\\").replace(":", "\\:").replace("'", "’").replace("%", "\\%")


ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", str(FPS), "-an"]
NORM = f"fps={FPS},scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color=0x0b1020,setsar=1"


from PIL import Image, ImageDraw, ImageFont

TXT = SEG / "txt"
TXT.mkdir(exist_ok=True)
_n = [0]


def text_png(text, kind):
    """A rounded label as a transparent PNG: 'chip' (teal, bold) or 'cap' (caption, dark)."""
    font = ImageFont.truetype(BOLD if kind == "chip" else FONT, 26 if kind == "chip" else 31)
    pad_x, pad_y = (18, 10) if kind == "chip" else (20, 12)
    l, t_, r, b = font.getbbox(text)
    w, h = r - l + 2 * pad_x, b - t_ + 2 * pad_y
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    fill = (31, 75, 165, 235) if kind == "chip" else (0, 0, 0, 165)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=12, fill=fill)
    d.text((pad_x - l, pad_y - t_), text, font=font, fill=(255, 255, 255, 255))
    _n[0] += 1
    out = TXT / f"{kind}-{_n[0]:03d}.png"
    img.save(out)
    return out


def encode(inputs, chain, chips, out, length):
    """chain: filters on [0:v]; chips: [(png, y)] overlaid top-center."""
    ins = [*inputs]
    g = f"[0:v]{chain}[b0]"
    for i, (png, y) in enumerate(chips):
        ins += ["-i", str(png)]
        g += f";[b{i}][{i + 1}:v]overlay=x=(W-w)/2:y={y}[b{i + 1}]"
    run(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", g, "-map", f"[b{len(chips)}]", "-t", f"{length:.3f}", *ENC, str(out)])
    return out


def clip(name, src, start, length, pre="", chips=(), speed=1.0):
    chain = (f"setpts=(PTS-STARTPTS)/{speed}," if speed != 1 else "") + NORM + ("," + pre if pre else "")
    return encode(["-ss", f"{start}", "-t", f"{length * speed:.3f}", "-i", str(src)], chain, list(chips), SEG / f"{name}.mp4", length)


def still(name, imgs):
    """imgs: [(png, seconds, label)]: screenshot fitted under a label, with a gentle push-in."""
    parts = []
    for i, (png, secs, label) in enumerate(imgs):
        frames = int(secs * FPS)
        chain = (f"scale={W - 120}:{H - 130}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:90+((oh-90-ih)/2):color=0x0b1020,"
                 f"zoompan=z='1+0.03*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{H}:fps={FPS}")
        parts.append(encode(["-framerate", str(FPS), "-loop", "1", "-t", f"{secs}", "-i", str(png)], chain, [(text_png(label, "chip"), 24)], SEG / f"{name}-{i}.mp4", secs))
    return parts


N = {f.stem: dur(f) for f in sorted(B.glob("n*.aiff"))}
timeline = []  # (absolute start, line id)
pieces = []
t = 0.0

def add(paths, length, lines):
    global t
    for lid, at in lines:
        timeline.append((t + at, lid))
    pieces.extend(paths if isinstance(paths, list) else [paths])
    t += length

# 1. Story (black cover ends at 1.19 s in the recording)
add(clip("01-story", B / "story.mp4", 1.183, 30.6), 30.6, [("n01", 0.6), ("n02", 6.8), ("n03", 14.2), ("n04", 25.0)])
# 2. Part A, split after Today so the Calendar scene sits between Today and My Documents
add(clip("02-part-a1", B / "part-a.mp4", 1.173, 11.0), 11.0, [("n05", 0.6)])
add(clip("02-part-c", B / "part-c.mp4", 1.189, 12.0), 12.0, [("n05b", 0.5)])
add(clip("02-part-a2", B / "part-a.mp4", 1.173 + 11.0, 45.5), 45.5, [("n06", 0.3), ("n07", 14.7), ("n08", 29.2), ("n09", 35.3)])
# 3. Hackathon live run (old video 38-70 s), sped up 1.63x, old captions covered
live_chip = text_png("● Recorded live at the hackathon · Dec 4 · Qoder agent: live · sped up 1.6×", "chip")
add(clip("03-live", DEMO / "anchor-demo-2min.mp4", 38.0, 19.6, "drawbox=x=300:y=770:w=840:h=118:color=0x0b1020@1:t=fill",
         [(live_chip, 56)], speed=32.0 / 19.6), 19.6, [("n10", 0.6)])
# 4. Part B: Ask Anchor, 中文, What-if, Watcher, How it's built
add(clip("04-part-b", B / "part-b.mp4", 1.196, 35.5), 35.5, [("n11", 0.6), ("n12", 11.8), ("n13", 21.5), ("n14", 31.0)])
# 5. Qoder desktop screenshots
Q = B / "qoder"
# Tight crops (retina pixels) so the text stays readable; the right panel is left out.
for src, dst, crop in (("q1-docs", "s1", "2237:1102:99:441"), ("q2-travel", "s2", "1586:970:750:485"), ("q3-plan", "s3", "1586:665:750:880")):
    run(["ffmpeg", "-v", "error", "-y", "-i", str(Q / f"{src}.png"), "-vf", f"crop={crop}", str(Q / f"{dst}.png")])
qp = still("05-qoder", [
    (Q / "s1.png", 8.5, "Qoder desktop · Cantus High · every Anchor task in one workspace"),
    (Q / "s3.png", 3.8, "Plan first: each agent wrote .qoder/specs/ before code"),
    (Q / "s2.png", 4.0, "Qoder agent task: Travel check · 5 files · +1,636 lines"),
    (Q / "c4.png", 5.2, "Qoder Automation · Anchor Morning Watch · daily at 9:00"),
])
add(qp, 21.5, [("n15", 0.6)])
# 6. Closing card
add(clip("06-close", B / "close.mp4", 1.175, 7.4), 7.4, [("n16", 0.5)])
total = t

# Video: concatenate the pieces
lst = SEG / "list.txt"
lst.write_text("".join(f"file '{p}'\n" for p in pieces))
run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(B / "video.mp4")])

# Narration: every line at its absolute time, then the clarity chain
ins, delays = [], []
for i, (start, lid) in enumerate(timeline):
    ins += ["-i", str(B / f"{lid}.aiff")]
    ms = int(start * 1000)
    delays.append(f"[{i}]aresample=48000,adelay={ms}|{ms}[d{i}]")
mix = ";".join(delays) + ";" + "".join(f"[d{i}]" for i in range(len(timeline))) + \
    f"amix=inputs={len(timeline)}:normalize=0,apad=whole_dur={total:.2f}," \
    "highpass=f=75,equalizer=f=180:t=q:w=1.2:g=1.5,equalizer=f=3200:t=q:w=1.5:g=1.2,deesser=i=0.35," \
    "acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120:makeup=2,loudnorm=I=-16:TP=-1.5:LRA=7"
run(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", mix, "-ac", "2", "-ar", "48000", str(B / "voice.wav")])

# Soft music bed: a slow, warm chord with breathing amplitude
chord = "+".join(f"{a}*sin(2*PI*{f}*t)*(0.65+0.35*sin(2*PI*{lfo}*t))" for f, a, lfo in
                 ((130.81, 0.22, 0.031), (164.81, 0.16, 0.043), (196.0, 0.15, 0.027), (246.94, 0.10, 0.051), (392.0, 0.05, 0.037)))
run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"aevalsrc='{chord}':s=48000:d={total:.2f}",
     "-af", f"lowpass=f=900,aecho=0.8:0.6:420|780:0.25|0.18,volume=-10dB,afade=t=in:d=3,afade=t=out:st={total - 4:.2f}:d=4",
     "-ac", "2", str(B / "pad.wav")])
run(["ffmpeg", "-v", "error", "-y", "-i", str(B / "voice.wav"), "-i", str(B / "pad.wav"), "-filter_complex",
     "[0]asplit=2[v1][v2];[1]volume=0.16[p];[p][v1]sidechaincompress=threshold=0.05:ratio=3:attack=30:release=500[duck];"
     "[duck][v2]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5", "-ar", "48000", str(B / "audio.wav")])

# Captions: each narration line split into short pieces, timed by length
import re
lines = {k: re.sub(r"\s+", " ", re.sub(r"\[\[[^\]]*\]\]", "", v)).strip()
         for k, v in (l.split("|", 1) for l in (B / "lines.txt").read_text().strip().splitlines())}
caps = []
for start, lid in timeline:
    chunks = textwrap.wrap(lines[lid], 62)
    total_chars = sum(len(c) for c in chunks)
    cur = start
    for c in chunks:
        d = N[lid] * len(c) / total_chars
        caps.append((cur, cur + d, c))
        cur += d
ins, g = ["-i", str(B / "video.mp4"), "-i", str(B / "audio.wav")], "[0:v]null[c0]"
for i, (a, b, c) in enumerate(caps):
    ins += ["-i", str(text_png(c, "cap"))]
    g += f";[c{i}][{i + 2}:v]overlay=x=(W-w)/2:y=H-h-40:enable='between(t,{a:.2f},{b:.2f})'[c{i + 1}]"
g += f";[c{len(caps)}]fade=t=in:d=0.6,fade=t=out:st={total - 1.2:.2f}:d=1.2[vout]"
(SEG / "vf.txt").write_text(g)
out = DEMO.parent / "web" / "anchor-demo.mp4"
run(["ffmpeg", "-v", "error", "-y", *ins, "-/filter_complex", str(SEG / "vf.txt"),
     "-map", "[vout]", "-map", "1:a", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
     "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", str(out)])
print(f"done {out.name} {dur(out):.1f}s, {len(caps)} captions, {len(timeline)} lines")
