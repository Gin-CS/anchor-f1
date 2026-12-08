"""Builds web/anchor-demo.mp4: the two-minute cut (1920x1200) from the v5 recordings, live Qoder runs, Qoder screenshots
and the v8 Siri narration (demo/build/v8/lines.txt, voiced with `say -r 235`). Structure: animated cold open, what Anchor
is (with a promise of the live catch), Mei, then three problem-to-answer beats, the live Qoder run, a fast tour, how
Qoder built it, close. No claim or clip is used twice.

Run: uv run --with pillow python3 demo/compose-v9.py
"""
import re
import subprocess
import textwrap
from pathlib import Path

DEMO = Path(__file__).resolve().parent
R = DEMO / "build" / "v5"  # recordings
B = DEMO / "build" / "v9"  # narration and output pieces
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
    font = ImageFont.truetype(BOLD if is_chip else FONT, round((26 if is_chip else 31) * K))
    pad_x, pad_y = (round(24 * K), round(13 * K)) if is_chip else (round(26 * K), round(15 * K))
    l, t_, r, b = font.getbbox(text)
    w, h = r - l + 2 * pad_x, b - t_ + 2 * pad_y
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    fill = {"chip": (31, 75, 165, 235), "red": (176, 48, 58, 235), "green": (22, 122, 84, 235)}.get(kind, (0, 0, 0, 165))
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
D = 0.4  # dissolve length
LIVE = "● Live on Qoder · MiniMax-M4"
_k = [0]


def push_in(path, amount):
    """A slow, sub-pixel push-in on a finished piece (Pillow LANCZOS box crop, so it never steps by whole pixels)."""
    out = path.with_name(path.stem + "-push.mp4")
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(path), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", str(out)], stdin=subprocess.PIPE)
    n = round(dur(path) * FPS)
    for f in range(n):
        raw = dec.stdout.read(W * H * 3)
        if len(raw) < W * H * 3:
            break
        z = 1 + amount * f / max(1, n - 1)
        bw, bh = W / z, H / z
        x0, y0 = (W - bw) / 2, (H - bh) / 2
        enc.stdin.write(Image.frombytes("RGB", (W, H), raw).resize((W, H), Image.LANCZOS, box=(x0, y0, x0 + bw, y0 + bh)).tobytes())
    enc.stdin.close()
    dec.wait()
    if enc.wait():
        raise SystemExit("push-in encode failed")
    return out


def piece(src, s0, s1, out_len, chips=(), fade=True, push=0.0, hold=0.0):
    """Source seconds s0..s1 played in out_len seconds (speed = source / output); hold freezes the last frame."""
    _k[0] += 1
    speed = (s1 - s0) / (out_len - hold)
    chain = f"setpts=(PTS-STARTPTS)/{speed:.5f}," + (f"tpad=stop_mode=clone:stop_duration={hold:.3f}," if hold else "") + NORM
    out = encode(["-ss", f"{s0:.3f}", "-t", f"{s1 - s0:.3f}", "-i", str(src)], chain, list(chips), SEG / f"p{_k[0]:02d}.mp4", out_len, fade)
    return push_in(out, push) if push else out


WHOOSH = []


def scene(parts, lines, dissolve=False, whoosh=False):
    """parts: [(src, s0, s1, out_len[, chips[, fade]])] or [(ready path,)]; lines: [(line id, seconds into the scene)].
    dissolve: cross-fade from the previous scene (the scene starts D seconds earlier, over the previous one's tail)."""
    global t
    if dissolve:
        t -= D
        groups.append([])
    if whoosh:
        WHOOSH.append(t)
    paths = [p[0] if len(p) == 1 else piece(*p) for p in parts]
    length = sum(dur(p) for p in paths)
    groups[-1].extend(paths)
    for lid, at in lines:
        timeline.append((t + at, lid))
        assert at + N[lid] <= length + 0.05, (lid, at, N[lid], length)
    t += length


story, A, Bp, C = R / "story.mp4", R / "part-a.mp4", R / "part-b.mp4", R / "part-c.mp4"
D1, D2, D3 = R / "part-d1.mp4", R / "part-d2.mp4", R / "part-d3.mp4"
_log = Path("/tmp/anchor-predeploy.log").read_text()
TESTS_TOTAL = int(re.search(r"ℹ pass (\d+)", _log).group(1))
assert re.search(r"ℹ fail 0", _log), "the last test run had failures"
TEST_SUITES = []
for f in sorted((DEMO.parent / "tests").glob("*.test.mjs")):
    r = subprocess.run(["node", "--test", str(f)], cwd=DEMO.parent, capture_output=True, text=True)
    assert r.returncode == 0, f"{f.name} failed"
    TEST_SUITES.append((f.name, int(re.search(r"ℹ pass (\d+)", r.stdout).group(1))))
assert sum(c for _, c in TEST_SUITES) == TESTS_TOTAL, (TEST_SUITES, TESTS_TOTAL)
TEST_SUITES.sort(key=lambda x: -x[1])
TEST_SUITES = [f"{n:<26}{c} tests" for n, c in TEST_SUITES]
chip_y = round(56 * K)
text = {k: v for k, v in (l.split("|", 1) for l in (B / "lines.txt").read_text().strip().splitlines())}

# 0. Cold open: the title, then 15 deadlines burst in, sort into 5 systems, and 1 immigration card turns red
import coldopen, jobscene
POPS, T_SORT, T_MISS = coldopen.render(SEG / "p-coldopen.mp4", R / "poster.png", 0.9, W, H, FPS)
scene([(SEG / "p-coldopen.mp4",)], [("h01", 0.9)])
# 1. What Anchor is, and a promise (an open loop) paid off by the live run later
teaser = text_png("Coming up · live on Qoder · MiniMax-M4", "chip")
scene([(C, 0.3, 4.0, 3.6), (C, 4.0, 8.0, 3.85, [(teaser, chip_y)])], [("p01", 0.15)], dissolve=True)
# 2. Mei
scene([(story, 1.6, 8.2, 5.9, (), True, 0.05)], [("s01", 0.35)], dissolve=True)
# 3. Problem 1: the 10-day address rule, then Anchor's answer on Today
scene([(story, 8.2, 13.25, 7.38, [(text_png("Problem 1 of 3 · The address rule", "red"), chip_y)], True, 0.04, 2.33)], [("b1a", 0.2)],
      dissolve=True, whoosh=True)  # the countdown stops at 4 days, as in the app
handled = text_png("Handled by Anchor", "green")
scene([(A, 3.56, 12.2, 8.64, [(handled, chip_y)])], [("b1b", 0.2)], dissolve=True)  # 1.0x: no repeated frames
# 4. Problem 2: the trip home, then Travel check and the DSO email
p2 = text_png("Problem 2 of 3 · The trip home", "red")
scene([(story, 15.8, 19.4, 2.9, [(p2, chip_y)]), (story, 23.3, 26.3, 2.44)], [("b2a", 0.2)], dissolve=True, whoosh=True)
scene([(A, 27.0, 30.0, 2.0, [(handled, chip_y)]), (A, 32.0, 36.8, 3.4), (A, 37.0, 40.6, 2.54)], [("b2b", 0.2)], dissolve=True)
scene([(A, 42.4, 46.4, 3.8, (), True, 0.06)], [("s08", 0.2)])
# 5. Problem 3: the job offer (an animated scene), then the live Qoder run that catches it
jobscene.render(SEG / "p-job.mp4", 0.3, W, H, FPS)
scene([(SEG / "p-job.mp4", 0.0, 8.3, 8.3, [(text_png("Problem 3 of 3 · The job offer", "red"), chip_y)])], [("b3a", 0.3)], dissolve=True, whoosh=True)
wchip = text_png(f"{LIVE} · {round(77.729 - 3.6)}-second run, sped up", "chip")
lchip = text_png(LIVE, "chip")
scene([(D1, 2.2, 5.8, 3.6, [(lchip, chip_y)]), (D1, 5.8, 79.0, 1.6, [(wchip, chip_y)], False),
       (D1, 82.8, 86.3, 3.5)], [("b3b", 0.2)], dissolve=True, whoosh=True)
# 6. More of what runs on Qoder, then a fast tour of the rest
scene([(D2, 35.6, 40.07, 4.47, [(lchip, chip_y)], True, 0.04)], [("s10", 0.2)], dissolve=True, whoosh=True)
scene([(D3, 24.4, 28.4, 4.0, [(lchip, chip_y)], True, 0.05)], [("s11", 0.15)])
scene([(Bp, 7.6, 10.6, 2.92)], [("s12", 0.1)])
scene([(C, 8.3, 10.1, 1.8, [(text_png("Calendar", "chip"), chip_y)]), (Bp, 24.7, 26.4, 1.7, [(text_png("What-if", "chip"), chip_y)]),
       (Bp, 14.4, 16.4, 2.0, [(text_png("The whole app in Chinese", "chip"), chip_y)])], [("s13", 0.1)])
# 7. How Qoder built it: the real Qoder sidebar, a real spec, the automation, the real test summary
import qoderscene
_out = subprocess.run(["ffmpeg", "-v", "info", "-i", str(B / "s14.aiff"), "-af", "silencedetect=n=-35dB:d=0.2", "-f", "null", "-"],
                      capture_output=True, text=True).stderr
_m = [float(x) for x in re.findall(r"silence_(?:start|end): ([0-9.]+)", _out)]
_e = [0.0] + _m + [N["s14"]]
sp = [(_e[i], _e[i + 1]) for i in range(0, len(_e) - 1, 2) if _e[i + 1] - _e[i] > 0.15]
assert len(sp) >= 6, f"s14 needs 6 spoken parts for the beats, found {len(sp)}"
QO = 0.4  # narration starts this far into the scene
beats = dict(t_build=QO + sp[1][0], t_finals=QO + sp[2][0], t_spec=QO + sp[3][0], t_auto=QO + sp[4][0], t_tests=QO + sp[5][0],
             length=QO + N["s14"] + 1.1)
qoderscene.render(SEG / "p-qoder.mp4", beats, TESTS_TOTAL, TEST_SUITES, B / "qoder")
scene([(SEG / "p-qoder.mp4",)], [("s14", QO)], dissolve=True, whoosh=True)
# 8. Close: why it matters, then the link
scene([(story, 26.4, 31.4, 4.62, (), True, 0.04)], [("c01", 0.2)], dissolve=True)
scene([(R / "close.mp4", 1.179, 5.479, 4.3)], [("c02", 0.3)])
total = t
gaps = sorted(timeline)
for (a, x), (b, y) in zip(gaps, gaps[1:]):
    assert a + N[x] + 0.25 <= b, f"narration overlap: {x} ends {a + N[x]:.2f}, {y} starts {b:.2f}"
print(f"timeline {total:.2f}s, smallest gap {min(b - a - N[x] for (a, x), (b, _) in zip(gaps, gaps[1:])):.2f}s")

# Video: concatenate the pieces
gfiles = []
for gi, grp in enumerate(groups):
    lst = SEG / f"list-{gi}.txt"
    lst.write_text("".join(f"file '{p}'\n" for p in grp))
    gf = SEG / f"group-{gi}.mp4"
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-vf", "setsar=1", *ENC, str(gf)])  # re-encode: pieces differ in encoder settings
    gfiles.append(gf)
ins, g, acc = [], "", 0.0
for gi, gf in enumerate(gfiles):
    ins += ["-i", str(gf)]
# One pixel format, colour range and timebase for every group: mixed full/limited range breaks xfade
g = ";".join(f"[{gi}:v]scale=out_range=tv,format=yuv420p,fps=30,settb=1/15360[n{gi}]" for gi in range(len(gfiles)))
for gi in range(1, len(gfiles)):
    acc += dur(gfiles[gi - 1]) - D
    left = "[n0]" if gi == 1 else f"[x{gi - 1}]"
    g += f";{left}[n{gi}]xfade=transition=fadeblack:duration={D}:offset={acc:.3f}[x{gi}]"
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
add_tone(T_SORT - 0.05, 300, 900, 0.75, 0.035, 3, noise=0.85)
add_tone(T_MISS, 110, 48, 0.9, 0.2, 4)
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
    if lid in ("h01", "c01"):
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
    g += f";[c{i}][{i + 2}:v]overlay=x=(W-w)/2:y=H-h-{round(44 * K)}:shortest=1:enable='between(t,{a:.2f},{b:.2f})'[c{i + 1}]"
g += f";[c{len(caps)}]fade=t=out:st={total - 1.2:.2f}:d=1.2[vout]"
(SEG / "vf.txt").write_text(g)
out = B / "anchor-demo-2min.mp4"  # copied to web/anchor-demo.mp4 after it passes its checks
run(["ffmpeg", "-v", "error", "-y", *ins, "-/filter_complex", str(SEG / "vf.txt"),
     "-map", "[vout]", "-map", "1:a", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p",
     "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", str(out)])
print(f"done {out.name} {dur(out):.1f}s, {len(caps)} captions, {len(timeline)} lines")
