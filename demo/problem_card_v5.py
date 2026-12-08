"""The problem scene of the demo video: five systems an F-1 student juggles, revealed as the narration names them.

render() draws every frame with Pillow and pipes it to ffmpeg, so nothing moves by whole pixels (fades only).
"""
import subprocess

from PIL import Image, ImageDraw, ImageFont

BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
REG = "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"
BG, CARD, LINE, TXT, DIM, RED = (11, 16, 32), (20, 27, 48), (44, 54, 84), (240, 243, 250), (165, 175, 200), (240, 110, 110)
COLS = [
    ("Immigration", (96, 150, 255), ["I-20 travel signature", "10-day address rule", "OPT filing window"], "immigration"),
    ("Taxes", (120, 200, 160), ["Form 8843", "Form 1040-NR", "Every April"], "taxes"),
    ("Scholarships", (230, 180, 90), ["Essays", "Award deadlines", "No federal aid"], "scholarships"),
    ("Loans", (200, 140, 230), ["Monthly payments", "Autopay status", "Cosigner"], "loans"),
    ("Jobs", (90, 200, 220), ["CPT before day one", "OPT after graduation", "20 hours a week"], "jobs"),
]
FADE = 0.4


def _layer(w, h):
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def _centered(d, w, y, s, font, fill):
    l, t, r, b = font.getbbox(s)
    d.text(((w - (r - l)) / 2 - l, y), s, font=font, fill=fill)


def render(out, length, start, voice_len, text, W=1920, H=1200, FPS=30, push=0.035, dy=0):
    """dy moves the whole card up (negative) to leave room for captions."""
    OW, OH = W, H
    W, H = round(W * 1.1), round(H * 1.1)
    k = W / 1440
    low = text.lower()

    def when(word, after=0):
        i = low.find(word, after)
        return start + voice_len * (i / len(low)) if i >= 0 else start

    title, d = _layer(W, H)
    _centered(d, W, (150 + dy) * k, "One student. Five systems that never talk to each other.", ImageFont.truetype(BOLD, round(44 * k)), TXT)
    layers = [(title, 0.15)]

    cw, gap, top, ch = 262 * k, 14 * k, (290 + dy) * k, 268 * k
    x0 = (W - (5 * cw + 4 * gap)) / 2
    hf, bf = ImageFont.truetype(BOLD, round(28 * k)), ImageFont.truetype(REG, round(20 * k))
    first = low.find("immigration")
    for i, (name, color, rows, word) in enumerate(COLS):
        col, d = _layer(W, H)
        x = x0 + i * (cw + gap)
        d.rounded_rectangle([x, top, x + cw, top + ch], radius=round(16 * k), fill=CARD, outline=LINE, width=2)
        d.rounded_rectangle([x, top, x + cw, top + 8 * k], radius=round(4 * k), fill=color)
        d.text((x + 24 * k, top + 36 * k), name, font=hf, fill=TXT)
        for j, r in enumerate(rows):
            cy = top + 118 * k + j * 52 * k
            d.ellipse([x + 26 * k, cy - 4 * k, x + 34 * k, cy + 4 * k], fill=color)
            d.text((x + 46 * k, top + 102 * k + j * 52 * k), r, font=bf, fill=DIM)
        layers.append((col, when(word, max(first, 0))))

    todo, d = _layer(W, H)
    _centered(d, W, (742 + dy) * k, "A to-do app doesn't know these rules. Anchor does.", ImageFont.truetype(REG, round(30 * k)), TXT)
    layers.append((todo, when("a to-do app")))
    warn, d = _layer(W, H)
    _centered(d, W, (680 + dy) * k, "Miss one immigration date, and she can lose her status.", ImageFont.truetype(BOLD, round(36 * k)), RED)
    layers.append((warn, when("one missed")))

    proc = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{OW}x{OH}", "-r", str(FPS), "-i", "-",
         "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-r", str(FPS), str(out)],
        stdin=subprocess.PIPE,
    )
    base = Image.new("RGBA", (W, H), BG + (255,))
    settled = base.copy()
    done = set()
    for f in range(int(round(length * FPS))):
        t = f / FPS
        img = settled.copy()
        for n, (layer, t0) in enumerate(layers):
            a = (t - t0) / FADE
            if n in done or a <= 0:
                continue
            if a >= 1:
                settled.alpha_composite(layer)
                img.alpha_composite(layer)
                done.add(n)
            else:
                part = layer.copy()
                part.putalpha(layer.getchannel("A").point(lambda v, a=a: int(v * a * a * (3 - 2 * a))))
                img.alpha_composite(part)
        z = 1 + push * t / length
        bw, bh = W / 1.0 / z, H / 1.0 / z
        x0, y0 = (W - bw) / 2, (H - bh) / 2
        frame = img.convert("RGB").resize((OW, OH), Image.LANCZOS, box=(x0, y0, x0 + bw, y0 + bh))
        proc.stdin.write(frame.tobytes())
    proc.stdin.close()
    if proc.wait():
        raise SystemExit("problem card encode failed")
    return out
