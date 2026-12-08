"""Builds the v10 demo cut (1920x1200): hook on the problem, the product within 8 seconds, one end-to-end story (the
internship email caught live by Qoder MiniMax-M4), a fast tour, the idea (AI reads, code checks), how Qoder built it,
close. App footage is recorded at 2560x1600 (demo/record-v10.sh) and always shown in the same browser-window frame
(demo/frame.py); captions sit in their own strip under the window. Narration: demo/build/v10/lines.txt, `say -r 235`.

Run: uv run --with pillow python3 demo/compose-v10.py
"""
import re
import subprocess
import textwrap
from pathlib import Path

DEMO = Path(__file__).resolve().parent
R = DEMO / "build" / "v10"  # recordings
B = DEMO / "build" / "v10"  # narration and output pieces
SEG = B / "seg"
SEG.mkdir(exist_ok=True)
W, H, FPS = 1920, 1200, 30
K = W / 1440  # layout scale versus the old 1440x900 design
S = 1.0  # speeds are set per piece below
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


ENC = ["-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-color_range", "tv", "-r", str(FPS), "-an"]
NORM = f"fps={FPS},scale={W}:{H}:force_original_aspect_ratio=decrease:out_range=tv,format=yuv420p,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color=0x0b1020,setsar=1"


from PIL import Image, ImageDraw, ImageFont

TXT = SEG / "txt"
TXT.mkdir(exist_ok=True)
_n = [0]


def text_png(text, kind):
    """A rounded label as a transparent PNG: 'chip' (teal, bold) or 'cap' (caption, dark)."""
    is_chip = kind != "cap"
    font = ImageFont.truetype(BOLD if is_chip else FONT, round((24 if is_chip else 28) * K))
    pad_x, pad_y = (round(22 * K), round(12 * K)) if is_chip else (round(22 * K), round(10 * K))
    l, t_, r, b = font.getbbox(text)
    w, h = r - l + 2 * pad_x, b - t_ + 2 * pad_y
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    fill = {"chip": (31, 75, 165, 235), "red": (176, 48, 58, 235), "green": (22, 122, 84, 235)}.get(kind, (0, 0, 0, 0))
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=round(14 * K), fill=fill)
    d.text((pad_x - l, pad_y - t_), text, font=font, fill=(255, 255, 255, 255))
    _n[0] += 1
    out = TXT / f"{kind}-{_n[0]:03d}.png"
    img.save(out)
    return out


def encode(inputs, chain, chips, out, length, fade_chips=True):
    """chain: filters on [0:v]; chips: [(png, y)] overlaid top-center, fading in unless fade_chips is False."""
    ins = [*inputs]
    g = f"[0:v]{chain}[b0]"
    for i, (png, y) in enumerate(chips):
        ins += ["-loop", "1", "-i", str(png)]
        out_at = max(0.8, min(2.6, length - 0.55))
        fade = f",fade=t=in:st=0.15:d=0.4:alpha=1,fade=t=out:st={out_at:.2f}:d=0.4:alpha=1" if fade_chips else ""
        g += f";[{i + 1}:v]format=rgba{fade}[k{i}];[b{i}][k{i}]overlay=x=(W-w)/2:y={y}:shortest=1[b{i + 1}]"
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



N = {f.stem: dur(f) for f in sorted(B.glob("*.aiff"))}
timeline, groups = [], [[]]
t = 0.0
D = 0.45  # cross-fade between sections
_k = [0]
import frame
FBG, FMASK = frame.build(B)
# The live Qoder run was recorded on the local server, so its window shows that address, not the public site.
FBG_LIVE, _ = frame.build(B, url="localhost:5173  ·  live Qoder server", name="frame-bg-live.png")
WHOOSH = []
POPS = []


def black_end(src):
    out = subprocess.run(["ffmpeg", "-v", "info", "-i", str(src), "-t", "8", "-vf", "blackdetect=d=0.1:pix_th=0.05", "-an", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    m = re.findall(r"black_end:([0-9.]+)", out)
    return float(m[0]) if m else 0.0


def framed(src, s0, s1, out_len, chips=(), fade=True, hold=0.0, bg=None):
    """Source seconds s0..s1 of a 2560x1600 recording, in the browser-window frame, played in out_len seconds."""
    _k[0] += 1
    speed = (s1 - s0) / (out_len - hold)
    g = (f"[0:v]setpts=(PTS-STARTPTS)/{speed:.5f}," + (f"tpad=stop_mode=clone:stop_duration={hold:.3f}," if hold else "")
         + f"fps={FPS},scale={frame.PW}:{frame.PH}:flags=lanczos,format=rgba[p];[2:v]format=gray,scale={frame.PW}:{frame.PH}[m];"
         f"[p][m]alphamerge[pm];[1:v][pm]overlay=x={frame.X}:y={frame.PY}:shortest=1,format=yuv420p,setsar=1[b0]")
    ins = ["-ss", f"{s0:.3f}", "-t", f"{s1 - s0:.3f}", "-i", str(src), "-loop", "1", "-i", str(bg or FBG), "-loop", "1", "-i", str(FMASK)]
    for i, (png, y) in enumerate(chips):
        ins += ["-loop", "1", "-i", str(png)]
        out_at = max(0.8, min(2.6, out_len - 0.55))
        fd = f",fade=t=in:st=0.15:d=0.4:alpha=1,fade=t=out:st={out_at:.2f}:d=0.4:alpha=1" if fade else ""
        g += f";[{i + 3}:v]format=rgba{fd}[k{i}];[b{i}][k{i}]overlay=x=(W-w)/2:y={y}:shortest=1[b{i + 1}]"
    out = SEG / f"f{_k[0]:02d}.mp4"
    run(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", g, "-map", f"[b{len(chips)}]", "-t", f"{out_len:.3f}", *ENC, str(out)])
    return out


def full(src, out_len=None):
    """A finished full-frame scene (Pillow-drawn), re-encoded with the shared settings."""
    _k[0] += 1
    out = SEG / f"s{_k[0]:02d}.mp4"
    run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-vf", NORM, *(["-t", f"{out_len:.3f}"] if out_len else []), *ENC, str(out)])
    return out


def scene(paths, lines, dissolve=False, whoosh=False):
    global t
    if dissolve:
        t -= D
        groups.append([])
    if whoosh:
        WHOOSH.append(t)
    length = sum(dur(p) for p in paths)
    groups[-1].extend(paths)
    for lid, at in lines:
        timeline.append((t + at, lid))
        assert at + N[lid] <= length + 0.05, (lid, at, N[lid], length)
    t += length


def spans(lid):
    out = subprocess.run(["ffmpeg", "-v", "info", "-i", str(B / f"{lid}.aiff"), "-af", "silencedetect=n=-35dB:d=0.2", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    m = [float(x) for x in re.findall(r"silence_(?:start|end): ([0-9.]+)", out)]
    e = [0.0] + m + [N[lid]]
    return [(e[i], e[i + 1]) for i in range(0, len(e) - 1, 2) if e[i + 1] - e[i] > 0.15]


import json
_log = (B / "rec.log").read_text()
def marks(name):
    line = [l for l in _log.splitlines() if l.startswith(name)][-1]
    return json.loads(json.loads(line.split(":", 1)[1].strip()))


R0, R1, R2 = B / "r0.mp4", B / "r1.mp4", B / "r2.mp4"
o0, o1, o2 = black_end(R0), black_end(R1), black_end(R2)
m0 = {"deadlines": 5, "verified": 9, "moves": 12}
m2 = marks("r2:")
m1 = {**marks("r1 run:"), **marks("  wait"), **marks("r1 post:")}
print("offsets", o0, o1, o2, "r1", m1)
_tl = Path("/tmp/anchor-predeploy.log").read_text()
TESTS_TOTAL = int(re.search(r"ℹ pass (\d+)", _tl).group(1))
assert re.search(r"ℹ fail 0", _tl), "the last test run had failures"
TEST_SUITES = []
for f in sorted((DEMO.parent / "tests").glob("*.test.mjs")):
    r = subprocess.run(["node", "--test", str(f)], cwd=DEMO.parent, capture_output=True, text=True)
    assert r.returncode == 0, f"{f.name} failed"
    TEST_SUITES.append((f.name, int(re.search(r"ℹ pass (\d+)", r.stdout).group(1))))
assert sum(c for _, c in TEST_SUITES) == TESTS_TOTAL, (TEST_SUITES, TESTS_TOTAL)
TEST_SUITES.sort(key=lambda x: -x[1])
TEST_SUITES = [f"{n:<26}{c} tests" for n, c in TEST_SUITES]
chip_y = frame.PY + 18
LIVE = "● Live on Qoder · MiniMax-M4"
REC = "Qoder MiniMax-M4 · recorded live run"
import jobscene, diagram, qoderscene, os
REUSE = os.environ.get("REUSE") == "1"

# 1. Hook: the internship offer that asks for the wrong form (animated)
h = spans("h1")
V = 0.25
if not (REUSE and (SEG / "p-job.mp4").exists()):
    jobscene.render(SEG / "p-job.mp4", V, W, H, FPS, length=V + N["h1"] + 0.75, beats=dict(t_card=-0.35, t_cpt=V + 1.55, t_line=V + h[1][0], t_bad=V + h[2][0]))
scene([full(SEG / "p-job.mp4", V + N["h1"] + 0.75)], [("h1", V)])
# 2. What Anchor is, on the product (Today), within 8 seconds
s0 = o0 + 0.08
scene([framed(R0, s0, s0 + 13.7, 13.7)], [("i1", 0.35)], dissolve=True)
# 3. One end-to-end story: the internship email, read live by Qoder, checked by the rule engine, added to her plan
run_at, done = o1 + m1["run"], o1 + m1["done"]
p1 = framed(R1, o1 + 0.05, run_at + 1.05, run_at + 1.0 - 0.05, [(text_png("Agent Inbox", "chip"), chip_y)], bg=FBG_LIVE)
wsec = round(done - run_at)
p2 = framed(R1, run_at + 1.05, done + 0.2, 4.2, [(text_png(f"{LIVE} · {wsec}-second run, sped up", "chip"), chip_y)], fade=False, bg=FBG_LIVE)
post0 = o1 + m1["post"]
# The recorder pauses between the results appearing and the walkthrough; the page is still then, so cut straight on.
p3s = o1 + m1["checked"] - 0.25  # start on the camera move; the scroll before it is a still frame
p3 = framed(R1, p3s, o1 + m1["end"], o1 + m1["end"] - p3s, bg=FBG_LIVE)
L1, L2 = dur(p1), dur(p2)
c_at = L1 + L2 + (o1 + m1["checked"] - p3s)
opt_at = L1 + L2 + (o1 + m1["opt"] - p3s)
add_at = L1 + L2 + (o1 + m1["addall"] - p3s)
scene([p1, p2, p3], [("x1", 0.25), ("x2", L1 + 0.25), ("x3", c_at - 0.1), ("x4", opt_at + 0.1), ("x5", add_at - 0.1)],
      dissolve=True, whoosh=True)
# 4. Fast tour: Travel check and the advisor email, then three more things Qoder runs, then Chinese
T = lambda k: o2 + m2[k]
tour = [framed(R2, T("travel") + 0.45, T("email") + 3.3, 8.4, [(text_png("Travel check", "chip"), chip_y)]),
        framed(R2, T("moneyDone") - 0.5, T("moneyDone") + 3.0, 3.3, [(text_png(f"Money plan · {REC}", "chip"), chip_y)]),
        framed(R2, T("watchDone") - 0.3, T("watchDone") + 3.3, 3.4, [(text_png(f"Watcher · {REC}", "chip"), chip_y)]),
        framed(R2, T("askDone") - 0.7, T("askDone") + 2.9, 3.4, [(text_png(f"Ask Anchor · {REC}", "chip"), chip_y)]),
        framed(R2, T("zh") + 0.25, T("zh") + 2.75, 2.5, [(text_png("The whole app in Chinese", "chip"), chip_y)])]
tl = [dur(p) for p in tour]
scene(tour, [("m1", 0.3), ("m2a", tl[0] + 0.05), ("m2b", tl[0] + tl[1] + tl[2] + 0.05)], dissolve=True, whoosh=True)
# 5. The idea: AI reads, code checks
d = spans("d1")
V = 0.3
if not (REUSE and (SEG / "p-diagram.mp4").exists()):
    diagram.render(SEG / "p-diagram.mp4", dict(t_head=V + 1.0, t_n1=V + 0.1, t_n2=V + 1.25, t_n3=V + 1.95, t_n4=V + 2.6,
                                           t_rules=V + d[1][0], length=V + N["d1"] + 0.9))
scene([full(SEG / "p-diagram.mp4")], [("d1", V)], dissolve=True, whoosh=True)
# 6. How Qoder built it
sp = spans("s14")
assert len(sp) >= 6, f"s14 needs 6 spoken parts for the beats, found {len(sp)}"
QO = 0.4
beats = dict(t_build=QO + sp[1][0], t_finals=QO + sp[2][0], t_spec=QO + sp[3][0], t_auto=QO + sp[4][0], t_tests=QO + sp[5][0],
             length=QO + N["s14"] + 1.0)
if not (REUSE and (SEG / "p-qoder.mp4").exists()):
    qoderscene.render(SEG / "p-qoder.mp4", beats, TESTS_TOTAL, TEST_SUITES, DEMO / "build" / "v9" / "qoder")
scene([full(SEG / "p-qoder.mp4")], [("s14", QO)], dissolve=True, whoosh=True)
# 7. Close
_k[0] += 1
closep = SEG / f"s{_k[0]:02d}.mp4"
run(["ffmpeg", "-v", "error", "-y", "-ss", "1.179", "-t", "4.3", "-i", str(DEMO / "build" / "v5" / "close.mp4"), "-vf",
     NORM + ",tpad=stop_mode=clone:stop_duration=1.6", *ENC, str(closep)])
scene([closep], [("c1", 0.4)], dissolve=True)
total = t
gaps = sorted(timeline)
for (a, x), (b, y) in zip(gaps, gaps[1:]):
    assert a + N[x] + 0.25 <= b, f"narration overlap: {x} ends {a + N[x]:.2f}, {y} starts {b:.2f}"
print(f"timeline {total:.2f}s, smallest gap {min(b - a - N[x] for (a, x), (b, _) in zip(gaps, gaps[1:])):.2f}s")
for a, x in gaps:
    print(f"  {a:6.2f} {x}")

gfiles = []
for gi, grp in enumerate(groups):
    lst = SEG / f"list-{gi}.txt"
    lst.write_text("".join(f"file '{p}'\n" for p in grp))
    gf = SEG / f"group-{gi}.mp4"
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-vf", "setsar=1", *ENC, str(gf)])
    gfiles.append(gf)
ins, acc = [], 0.0
for gf in gfiles:
    ins += ["-i", str(gf)]
g = ";".join(f"[{gi}:v]scale=out_range=tv,format=yuv420p,fps=30,settb=1/15360[n{gi}]" for gi in range(len(gfiles)))
for gi in range(1, len(gfiles)):
    acc += dur(gfiles[gi - 1]) - D
    left = "[n0]" if gi == 1 else f"[x{gi - 1}]"
    g += f";{left}[n{gi}]xfade=transition=fade:duration={D}:offset={acc:.3f}[x{gi}]"
run(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", g, "-map", f"[x{len(gfiles) - 1}]", *ENC, str(B / "video.mp4")])
print(f"video {dur(B / 'video.mp4'):.2f}s vs timeline {total:.2f}s")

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
import array, random as _r, wave
sr = 48000
sfx = array.array("f", [0.0]) * int(sr * (total + 1))
def add_tone(at, f0, f1, length, amp, decay, noise=0.0):
    rng = _r.Random(int(at * 1000))
    n0, n = int(at * sr), int(length * sr)
    ph = 0.0
    for k in range(n):
        x = k / n
        ph += 2 * math.pi * (f0 + (f1 - f0) * x) / sr
        env = (1 - math.exp(-k / (0.004 * sr))) * math.exp(-x * decay)
        sfx[n0 + k] += amp * env * ((1 - noise) * math.sin(ph) + noise * (rng.random() * 2 - 1))
import math
for k, at in enumerate(POPS):
    add_tone(at, 1500 + 40 * k, 1400 + 40 * k, 0.07, 0.16, 7)
for at in WHOOSH:  # a soft whoosh into each new section
    add_tone(max(0.0, at - 0.1), 250, 700, 0.6, 0.07, 3.5, noise=0.9)
with wave.open(str(B / "sfx.wav"), "wb") as wf:
    wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr)
    wf.writeframes(array.array("h", (max(-32767, min(32767, int(v * 32767))) for v in sfx)).tobytes())
run(["ffmpeg", "-v", "error", "-y", "-i", str(B / "voice.wav"), "-i", str(B / "pad.wav"), "-i", str(B / "sfx.wav"), "-filter_complex",
     "[0]asplit=2[v1][v2];[1]volume=0.36[p];[p][v1]sidechaincompress=threshold=0.05:ratio=3:attack=30:release=500[duck];"
     "[2]aresample=48000,lowpass=f=6000,volume=0.9[fx];"
     "[duck][v2][fx]amix=inputs=3:normalize=0,loudnorm=I=-16:TP=-1.5", "-ar", "48000", str(B / "audio.wav")])

# Captions: each narration line split into short pieces, timed by length
import re
lines = {k: re.sub(r"\s+", " ", re.sub(r"\[\[[^\]]*\]\]", "", v)).strip()
         for k, v in (l.split("|", 1) for l in (B / "lines.txt").read_text().strip().splitlines())}
caps = []


def speech_spans(lid):
    """Spoken stretches of one narration file, split at pauses of 0.2 s or more."""
    out = subprocess.run(["ffmpeg", "-v", "info", "-i", str(B / f"{lid}.aiff"), "-af", "silencedetect=n=-35dB:d=0.2", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    marks = [float(x) for x in re.findall(r"silence_(?:start|end): ([0-9.]+)", out)]
    edges = [0.0] + marks + [N[lid]]
    spans = [(edges[i], edges[i + 1]) for i in range(0, len(edges) - 1, 2) if edges[i + 1] - edges[i] > 0.15]
    return spans


def pieces_of(sentence, width=70):
    """A sentence as one or two caption lines, split at the comma or colon nearest the middle when there is one."""
    if len(sentence) <= width:
        return [sentence]
    cuts = [m.end() for m in re.finditer(r"[,:] ", sentence)]
    ok = [c for c in cuts if c - 1 <= width + 6 and len(sentence) - c <= width + 6]
    if ok:
        c = min(ok, key=lambda c: abs(c - len(sentence) / 2))
        return [sentence[:c].strip(), sentence[c:].strip()]
    words = [(m.start() + 1, 15 if m.group(1) == "to" else 0) for m in re.finditer(r" (and|to|into|with|so) ", sentence)]  # else before a joining word
    ok = [(c, w) for c, w in words if c <= width + 6 and len(sentence) - c <= width + 6]
    if ok:
        c = min(ok, key=lambda cw: abs(cw[0] - len(sentence) / 2) + cw[1])[0]
        return [sentence[:c].strip(), sentence[c:].strip()]
    n = -(-len(sentence) // width)
    return textwrap.wrap(sentence, -(-len(sentence) // n) + 6)


for start, lid in timeline:
    if lid in ("c1",):
        continue
    sentences = [x for x in re.split(r"(?<=[.?!])\s+", lines[lid]) if x]
    spans = speech_spans(lid)
    gaps = [(spans[k][1], spans[k + 1][0]) for k in range(len(spans) - 1)]  # pauses between spoken stretches
    total_chars = sum(len(x) for x in sentences)
    s0, e_last = spans[0][0], spans[-1][1]
    bounds, acc, used = [s0], 0, set()
    for x in sentences[:-1]:  # each sentence boundary goes to the nearest unused pause
        acc += len(x)
        want = s0 + (e_last - s0) * acc / total_chars
        k = min((k for k in range(len(gaps)) if k not in used and gaps[k][0] > bounds[-1]), key=lambda k: abs(gaps[k][0] - want), default=None)
        if k is None:
            bounds.append(want)
            continue
        used.add(k)
        bounds.append(gaps[k][1])
    bounds.append(e_last)
    for idx, sentence in enumerate(sentences):
        a, b = bounds[idx], bounds[idx + 1]
        chunks = pieces_of(sentence)
        cc = sum(len(c) for c in chunks)
        cur = a
        for c in chunks:
            d = (b - a) * len(c) / cc
            caps.append([start + cur, start + cur + d, c])
            cur += d
caps.sort()
for k in range(len(caps) - 1):  # hold each caption until the next one, at most 0.5 s past its own end
    caps[k][1] = min(caps[k + 1][0], caps[k][1] + 0.5)
caps[-1][1] += 0.5
(B / "captions.txt").write_text("".join(f"{x:7.2f} {y:7.2f}  {c}\n" for x, y, c in caps))
ins, g = ["-i", str(B / "video.mp4"), "-i", str(B / "audio.wav")], "[0:v]null[c0]"
for i, (a, b, c) in enumerate(caps):
    ins += ["-loop", "1", "-i", str(text_png(c, "cap"))]  # looped: a single-frame image input drops out after frame one
    g += f";[c{i}][{i + 2}:v]overlay=x=(W-w)/2:y=H-h-8:shortest=1:enable='gte(t,{a:.3f})*lt(t,{b:.3f})'[c{i + 1}]"
g += f";[c{len(caps)}]fade=t=out:st={total - 1.2:.2f}:d=1.2[vout]"
(SEG / "vf.txt").write_text(g)
out = B / "anchor-demo-v10.mp4"  # copied to web/anchor-demo.mp4 after it passes its checks
run(["ffmpeg", "-v", "error", "-y", *ins, "-/filter_complex", str(SEG / "vf.txt"),
     "-map", "[vout]", "-map", "1:a", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p",
     "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", str(out)])
print(f"done {out.name} {dur(out):.1f}s, {len(caps)} captions, {len(timeline)} lines")
