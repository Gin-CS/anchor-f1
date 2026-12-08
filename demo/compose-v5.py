"""Builds web/anchor-demo.mp4 (1920x1200) from the v5 recordings, live Qoder runs, Qoder screenshots and Siri narration.

Run from anything: python3 demo/compose.py   (inputs in demo/build/v4, see record-v4.sh)
"""
import subprocess
import textwrap
from pathlib import Path

DEMO = Path(__file__).resolve().parent
B = DEMO / "build" / "v5"
SEG = B / "seg"
SEG.mkdir(exist_ok=True)
W, H, FPS = 1920, 1200, 30
K = W / 1440  # layout scale versus the old 1440x900 design
S = 1.08  # whole video plays 8% faster (the narration was voiced faster to match)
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


ENC = ["-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-r", str(FPS), "-an"]
NORM = f"fps={FPS},scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color=0x0b1020,setsar=1"


from PIL import Image, ImageDraw, ImageFont

TXT = SEG / "txt"
TXT.mkdir(exist_ok=True)
_n = [0]


def text_png(text, kind):
    """A rounded label as a transparent PNG: 'chip' (teal, bold) or 'cap' (caption, dark)."""
    font = ImageFont.truetype(BOLD if kind == "chip" else FONT, round((26 if kind == "chip" else 31) * K))
    pad_x, pad_y = (round(24 * K), round(13 * K)) if kind == "chip" else (round(26 * K), round(15 * K))
    l, t_, r, b = font.getbbox(text)
    w, h = r - l + 2 * pad_x, b - t_ + 2 * pad_y
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    fill = (31, 75, 165, 235) if kind == "chip" else (0, 0, 0, 165)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=round(14 * K), fill=fill)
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
    chain = f"setpts=(PTS-STARTPTS)/{speed * S}," + NORM + ("," + pre if pre else "")
    return encode(["-ss", f"{start}", "-t", f"{length * speed:.3f}", "-i", str(src)], chain, list(chips), SEG / f"{name}.mp4", length / S)


def still(name, imgs):
    """imgs: [(png, seconds, label)]: screenshot fitted under a label; slow sub-pixel push-in and fades, label fixed."""
    parts = []
    for i, (png, secs, label) in enumerate(imgs):
        secs = secs / S
        canvas = SEG / f"{name}-{i}-canvas.png"
        run(["ffmpeg", "-v", "error", "-y", "-i", str(png), "-vf",
             f"scale={2 * (W - 160)}:{2 * (H - 175)}:force_original_aspect_ratio=decrease:flags=lanczos,"
             f"pad={2 * W}:{2 * H}:(ow-iw)/2:{2 * 120}+((oh-{2 * 120}-ih)/2):color=0x0b1020", str(canvas)])
        img = Image.open(canvas).convert("RGB")
        bg = Image.new("RGB", (W, H), (11, 16, 32))
        raw = SEG / f"{name}-{i}-raw.mp4"
        proc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
                                 "-i", "-", "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", str(raw)],
                                stdin=subprocess.PIPE)
        n = int(round(secs * FPS))
        for f in range(n):
            tt = f / FPS
            z = 1 + 0.04 * tt / secs
            bw, bh = 2 * W / z, 2 * H / z
            x0, y0 = (2 * W - bw) / 2, (2 * H - bh) * 0.45
            fr = img.resize((W, H), Image.LANCZOS, box=(x0, y0, x0 + bw, y0 + bh))
            a = min(1.0, tt / 0.3, (secs - tt) / 0.3)
            if a < 1:
                fr = Image.blend(bg, fr, max(0.0, a))
            proc.stdin.write(fr.tobytes())
        proc.stdin.close()
        if proc.wait():
            raise SystemExit("still encode failed")
        parts.append(encode(["-i", str(raw)], "null", [(text_png(label, "chip"), round(30 * K))], SEG / f"{name}-{i}.mp4", secs))
    return parts


N = {f.stem: dur(f) for f in sorted(B.glob("n*.aiff"))}
timeline = []  # (absolute start, line id)
pieces = []
t = 0.0

def add(paths, length, lines):
    global t
    for lid, at in lines:
        timeline.append((t + at / S, lid))
    pieces.extend(paths if isinstance(paths, list) else [paths])
    t += length / S

# 0. Title card first, so the first frame (what a player shows before you press play) is never black
add(encode(["-framerate", str(FPS), "-loop", "1", "-t", "1.6", "-i", str(B / "poster.png")], NORM, [], SEG / "00-title.mp4", 1.6 / S), 1.6, [])
# 1. Story (black cover ends at 1.18 s in the recording)
add(clip("01-story", B / "story.mp4", 1.183, 30.6), 30.6, [("n01", 0.6), ("n02", 6.8), ("n03", 14.2), ("n04", 25.0)])
# 1b. The problem and why it matters: five systems, one student
import problem_card_v5
problem_text = [l.split("|", 1)[1] for l in (B / "lines.txt").read_text().splitlines() if l.startswith("n04b|")][0]
problem_card_v5.render(SEG / "01b-problem.mp4", 19.2 / S, 0.6 / S, dur(B / "n04b.aiff"), problem_text, W, H, FPS)
add(SEG / "01b-problem.mp4", 19.2, [("n04b", 0.6)])
# 2. Part A, split after Today so the Calendar scene sits between Today and My Documents
OA, OB, OC = 1.206, 1.204, 1.200
add(clip("02-part-a1", B / "part-a.mp4", OA, 11.0), 11.0, [("n05", 0.6)])
add(clip("02-part-c", B / "part-c.mp4", OC, 12.8), 12.8, [("n05b", 1.3)])
add(clip("02-part-a2", B / "part-a.mp4", OA + 11.0, 45.5), 45.5, [("n06", 0.3), ("n07", 14.7), ("n08", 29.2), ("n09", 35.3)])


# 3. Three live Qoder runs (MiniMax-M4), recorded tonight. The wait is sped up and says so; the result plays at 1x.
def live(name, src, off, c, d, wait_len, result_len, line):
    secs = round(d - c)
    chip = text_png("● Live on Qoder · MiniMax-M4", "chip")
    wchip = text_png(f"● Live on Qoder · MiniMax-M4 · {secs}-second run, sped up", "chip")
    y = round(56 * K)
    parts = [clip(f"{name}-pre", src, off, c, chips=[(chip, y)]),
             clip(f"{name}-wait", src, off + c, wait_len, chips=[(wchip, y)], speed=(d - c) / wait_len),
             clip(f"{name}-res", src, off + d, result_len, chips=[(chip, y)])]
    add(parts, c + wait_len + result_len, [(line, 0.4)])


live("03-inbox", B / "part-d1.mp4", 1.215, 3.600, 77.729, 4.6, 12.6, "n10")
live("03-money", B / "part-d2.mp4", 1.179, 2.003, 34.064, 2.8, 7.4, "n10b")
live("03-watch", B / "part-d3.mp4", 1.174, 2.606, 22.659, 2.8, 6.4, "n10c")
# 4. Part B: Ask Anchor, 中文, What-if, Watcher, How it's built
add(clip("04-part-b", B / "part-b.mp4", OB, 35.5), 35.5, [("n11", 0.6), ("n12", 11.8), ("n13", 21.5), ("n14", 31.0)])
# 5. Qoder desktop screenshots
Q = DEMO / "build" / "v4" / "qoder"
for src, dst, crop in (("q1-docs", "s1", "2237:1102:99:441"), ("q2-travel", "s2", "1586:970:750:485"), ("q3-plan", "s3", "1586:665:750:880")):
    run(["ffmpeg", "-v", "error", "-y", "-i", str(Q / f"{src}.png"), "-vf", f"crop={crop}", str(Q / f"{dst}.png")])
qp = still("05-qoder", [
    (Q / "s1.png", 9.6, "Qoder desktop · Cantus High · every Anchor task in one workspace"),
    (Q / "s3.png", 3.8, "Plan first: each agent wrote .qoder/specs/ before code"),
    (Q / "s2.png", 4.0, "Qoder agent task: Travel check · 5 files · +1,636 lines"),
    (Q / "c4.png", 6.4, "Qoder Automation · Anchor Morning Watch · daily at 9:00"),
])
add(qp, 23.8, [("n15", 0.6)])
# 6. Closing card
add(clip("06-close", B / "close.mp4", 1.179, 7.4), 7.4, [("n16", 0.5)])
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
    g += f";[c{i}][{i + 2}:v]overlay=x=(W-w)/2:y=H-h-{round(44 * K)}:enable='between(t,{a:.2f},{b:.2f})'[c{i + 1}]"
g += f";[c{len(caps)}]fade=t=out:st={total - 1.2:.2f}:d=1.2[vout]"
(SEG / "vf.txt").write_text(g)
out = DEMO.parent / "web" / "anchor-demo.mp4"
run(["ffmpeg", "-v", "error", "-y", *ins, "-/filter_complex", str(SEG / "vf.txt"),
     "-map", "[vout]", "-map", "1:a", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p",
     "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", str(out)])
print(f"done {out.name} {dur(out):.1f}s, {len(caps)} captions, {len(timeline)} lines")
