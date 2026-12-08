"""The demo video's cold open: deadline cards burst in, sort into five systems, and one immigration card turns red.

Every frame is drawn with Pillow. Sprites are placed with affine transforms at sub-pixel positions, so slow motion never
steps by whole pixels. render() pipes raw frames to ffmpeg and returns the moments a card pops (for the tick sounds).
"""
import math
import random
import subprocess

from PIL import Image, ImageDraw, ImageFont

BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
REG = "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"
BG = (11, 16, 32)
CARD, EDGE, TXT, DIM = (22, 30, 54), (52, 64, 98), (240, 243, 250), (165, 175, 200)
RED, AMBER, NEUTRAL, TEAL = (240, 100, 100), (232, 178, 80), (92, 106, 140), (64, 214, 186)
SYSTEMS = [
    ("Immigration", (96, 150, 255)),
    ("Taxes", (120, 200, 160)),
    ("Scholarships", (230, 180, 90)),
    ("Loans", (200, 140, 230)),
    ("Jobs", (90, 200, 220)),
]
# (system, title, detail, when, urgency) - Mei's real demo deadlines as of Tue, Dec 8, 2026
CARDS = [
    (0, "Report your new address", "SEVIS · 10-day rule", "4 days", "red"),
    (0, "I-20 travel signature", "Needed before Dec 19", "Today", "red"),
    (0, "F-1 visa stamp", "Expired Nov 30", "Expired", "red"),
    (0, "Book a visa appointment", "AIT Taipei", "4 days", "red"),
    (0, "OPT filing window", "Opens Feb 13", "67 days", "far"),
    (1, "Form 8843", "Every F-1 student", "Apr 15", "far"),
    (1, "Form 1040-NR", "If you had U.S. wages", "Apr 15", "far"),
    (2, "Golden Bear essay", "$5,000 scholarship", "3 days", "red"),
    (2, "Asia Pacific Leaders Fund", "$2,500 scholarship", "Jan 15", "far"),
    (2, "Women in Data Science", "$1,200 travel grant", "Feb 1", "far"),
    (3, "Private loan payment", "$412 · autopay off", "7 days", "soon"),
    (3, "Spring tuition", "$7,650 installment", "Jan 2", "soon"),
    (4, "Sign the offer letter", "Northwind Analytics", "10 days", "soon"),
    (4, "CPT or OPT?", "Job starts after graduation", "Check", "soon"),
    (4, "On-campus work", "20 hours a week, max", "Weekly", "far"),
]
TARGET = 0  # the card that turns red at the end
CW, CH = 560, 108


def ease_out_cubic(x):
    x = min(max(x, 0.0), 1.0)
    return 1 - (1 - x) ** 3


def ease_in_out(x):
    x = min(max(x, 0.0), 1.0)
    return 4 * x ** 3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2


def ease_out_back(x, k=1.9):
    x = min(max(x, 0.0), 1.0)
    return 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2


def lerp(a, b, x):
    return a + (b - a) * x


def place(frame, spr, cx, cy, s=1.0, rot=0.0, alpha=1.0):
    """Draw spr centered at (cx, cy), scaled by s and rotated rot degrees, at sub-pixel precision."""
    if alpha <= 0.003 or s <= 0.01:
        return
    w, h = spr.size
    th = math.radians(rot)
    c, si = math.cos(th), math.sin(th)
    hw = s * (abs(w * c) + abs(h * si)) / 2
    hh = s * (abs(w * si) + abs(h * c)) / 2
    x0, y0 = math.floor(cx - hw) - 2, math.floor(cy - hh) - 2
    x1, y1 = math.ceil(cx + hw) + 2, math.ceil(cy + hh) + 2
    a, b, d, e = c / s, si / s, -si / s, c / s
    coeffs = (a, b, a * (x0 - cx) + b * (y0 - cy) + w / 2, d, e, d * (x0 - cx) + e * (y0 - cy) + h / 2)
    local = spr.transform((x1 - x0, y1 - y0), Image.AFFINE, coeffs, resample=Image.BICUBIC)
    if alpha < 0.999:
        local.putalpha(local.getchannel("A").point(lambda v: int(v * alpha)))
    frame.alpha_composite(local, (x0, y0))


def card_sprite(system, title, detail, when, urgency):
    color = SYSTEMS[system][1]
    img = Image.new("RGBA", (CW, CH), CARD + (0,))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([1, 1, CW - 2, CH - 2], radius=18, fill=CARD + (255,), outline=EDGE + (255,), width=2)
    d.rounded_rectangle([20, 28, 28, CH - 28], radius=4, fill=color + (255,))
    d.text((46, 20), title, font=ImageFont.truetype(BOLD, 28), fill=TXT + (255,))
    d.text((46, 62), detail, font=ImageFont.truetype(REG, 22), fill=DIM + (255,))
    pf = ImageFont.truetype(BOLD, 22)
    l, t, r, bb = pf.getbbox(when)
    pw, ph = r - l + 28, 38
    px, py = CW - 22 - pw, (CH - ph) // 2
    pc = {"red": RED, "soon": AMBER, "far": NEUTRAL}[urgency]
    d.rounded_rectangle([px, py, px + pw, py + ph], radius=19, fill=tuple(int(v * 0.28 + 22 * 0.72) for v in pc) + (255,))
    d.text((px + 14 - l, py + (ph - (bb - t)) / 2 - t), when, font=pf, fill=pc + (255,))
    return img


def headline_sprite(number, label, color, sub=None):
    nf, lf, sf = ImageFont.truetype(BOLD, 150), ImageFont.truetype(BOLD, 60), ImageFont.truetype(REG, 38)
    nb, lb = nf.getbbox(number), lf.getbbox(label)
    nw, lw = nb[2] - nb[0], lb[2] - lb[0]
    gap = 28
    w = max(nw + gap + lw, sf.getbbox(sub)[2] if sub else 0) + 40
    h = 230 if sub else 175
    img = Image.new("RGBA", (w, h), BG + (0,))
    d = ImageDraw.Draw(img)
    x = (w - (nw + gap + lw)) / 2
    d.text((x - nb[0], 8 - nb[1]), number, font=nf, fill=color + (255,))
    d.text((x + nw + gap - lb[0], 8 + (nb[3] - nb[1]) - (lb[3] - lb[1]) - 12 - lb[1]), label, font=lf, fill=TXT + (255,))
    if sub:
        sb = sf.getbbox(sub)
        d.text(((w - (sb[2] - sb[0])) / 2 - sb[0], 178 - sb[1]), sub, font=sf, fill=DIM + (255,))
    return img


def header_sprite(name, color):
    f = ImageFont.truetype(BOLD, 30)
    b = f.getbbox(name)
    w = b[2] - b[0] + 20
    img = Image.new("RGBA", (max(w, 120), 56), BG + (0,))
    d = ImageDraw.Draw(img)
    d.text(((img.width - (b[2] - b[0])) / 2 - b[0], 4 - b[1]), name, font=f, fill=color + (255,))
    d.rounded_rectangle([(img.width - 64) / 2, 46, (img.width + 64) / 2, 51], radius=2, fill=color + (255,))
    return img


def background(W, H):
    """Dark navy with two soft glows, drawn small and scaled up so it is perfectly smooth."""
    sw, sh = 192, 120
    small = Image.new("RGB", (sw, sh))
    px = small.load()
    glows = [((0.22, 0.18), 0.55, (24, 52, 92)), ((0.85, 0.9), 0.6, (40, 30, 86))]
    for y in range(sh):
        for x in range(sw):
            r, g, b = BG
            for (gx, gy), rad, col in glows:
                dist = math.hypot(x / sw - gx, (y / sh - gy) * sh / sw)
                k = max(0.0, 1 - dist / rad) ** 2 * 0.55
                r, g, b = r + (col[0] - BG[0]) * k, g + (col[1] - BG[1]) * k, b + (col[2] - BG[2]) * k
            px[x, y] = (int(r), int(g), int(b))
    return small.resize((W, H), Image.BICUBIC).convert("RGBA")


def render(out, poster, voice_at, W=1920, H=1200, FPS=30, length=8.4):
    """voice_at: when the narration starts. Beats follow its pauses: 'Fifteen deadlines.' 0-1.03 s,
    'Five systems...' from 1.43 s, 'Miss one immigration date...' from 3.57 s (measured from h01.aiff)."""
    v = voice_at
    t_sort, t_miss = v + 1.43, v + 3.57
    rng = random.Random(7)
    sprites = [card_sprite(*c) for c in CARDS]
    order = [0, 7, 10, 1, 12, 5, 2, 8, 13, 11, 3, 6, 14, 9, 4]  # pop order mixes the systems
    slots = [(x + rng.uniform(-55, 55), y + rng.uniform(-22, 22), rng.uniform(-5, 5))
             for y in (395, 560, 725, 890, 1055) for x in (400, 960, 1520)]
    rng.shuffle(slots)
    pop = {}
    for k, i in enumerate(order):
        pop[i] = 0.5 + (t_sort - 0.25 - 0.5) * (k / (len(order) - 1)) ** 0.72
    col_x = [W / 2 + (j - 2) * 384 for j in range(5)]
    sc = 0.62
    col_pos, count = {}, [0] * 5
    for i, c in enumerate(CARDS):
        j = c[0]
        col_pos[i] = (col_x[j], 545 + count[j] * (CH * sc + 14))
        count[j] += 1
    headers = [header_sprite(n, col) for n, col in SYSTEMS]
    heads = {n: headline_sprite(str(n), "deadline" if n == 1 else "deadlines", TEAL) for n in range(1, 16)}
    h_sys = headline_sprite("5", "systems that never talk", TEAL)
    h_miss = headline_sprite("1", "missed immigration date", RED, "can cost her F-1 status.")
    ring = Image.new("RGBA", (CW + 36, CH + 36), RED + (0,))
    ImageDraw.Draw(ring).rounded_rectangle([3, 3, CW + 32, CH + 32], radius=28, outline=RED + (255,), width=5)
    bg = background(W, H)
    glow = Image.new("RGBA", (W // 8, H // 8), (0, 0, 0, 0))
    gp = glow.load()
    for y in range(glow.height):
        for x in range(glow.width):
            dist = math.hypot((x - glow.width / 2) / (glow.width * 0.42), (y - 720 / 8) / (glow.height * 0.42))
            gp[x, y] = (200, 40, 50, int(90 * max(0.0, 1 - dist) ** 2))
    glow = glow.resize((W, H), Image.BICUBIC)
    post = Image.open(poster).convert("RGBA")

    proc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
                             "-i", "-", "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", str(out)],
                            stdin=subprocess.PIPE)
    for f in range(int(round(length * FPS))):
        t = f / FPS
        fr = bg.copy()
        # Headline: the deadline counter, then 5 systems, then 1 missed date. Each change slides up and fades.
        popped = sum(1 for i in pop if t >= pop[i])
        states = []
        if popped:
            states.append((pop[order[0]], heads[max(1, popped)]))
        states += [(t_sort, h_sys), (t_miss, h_miss)]
        live = [(t0, s) for t0, s in states if t >= t0]
        if live:
            t0, cur = live[-1]
            enter = ease_out_cubic((t - t0 - (0.12 if len(live) > 1 else 0)) / 0.42)
            bump = 0.0
            if t0 == pop[order[0]] and t < t_sort:  # each new count gives the number a small kick
                last = max(pop[i] for i in pop if pop[i] <= t)
                bump = 0.07 * (1 - ease_out_cubic((t - last) / 0.22))
            place(fr, cur, W / 2, 175 + 40 * (1 - enter) + (cur.height - 175) / 2, 1.0 + bump, 0, enter)
            if len(live) > 1 and t - t0 < 0.25:
                prev = live[-2][1]
                y = ease_out_cubic((t - t0) / 0.25)
                place(fr, prev, W / 2, 175 - 70 * y + (prev.height - 175) / 2, 1.0, 0, 1 - y)
        if t >= t_miss:
            g = ease_out_cubic((t - t_miss) / 0.8) * (0.75 + 0.25 * math.cos((t - t_miss) * 2 * math.pi / 1.1))
            place(fr, glow, W / 2, H / 2, 1.0, 0, g)
        # Column headers appear as the cards sort
        for j, hs in enumerate(headers):
            x = ease_out_cubic((t - t_sort - 0.3 - 0.05 * j) / 0.45)
            fade_out = 1 - ease_out_cubic((t - t_miss) / 0.5) * 0.8
            place(fr, hs, col_x[j], 485 + 18 * (1 - x), 1.0, 0, x * fade_out)
        # Cards: pop in, drift, sort into columns, then all but one dim
        for i, spr in enumerate(sprites):
            if t < pop[i]:
                continue
            p = (t - pop[i]) / 0.42
            sx, sy, sr = slots[order.index(i)]
            ax, ay, a_s, a_r = sx, sy + 46 * (1 - ease_out_cubic(p)) - 7 * (t - pop[i]), 0.8 * lerp(0.55, 1.0, ease_out_back(p)), sr
            alpha = ease_out_cubic(p / 0.5)
            stagger = 0.022 * (CARDS[i][0] * 3 + i % 3)
            m = ease_in_out((t - t_sort - stagger) / 0.75)
            cx, cy = col_pos[i]
            if m > 0:
                drift_y = sy - 7 * (t_sort + stagger - pop[i])
                ax, ay, a_s, a_r = lerp(sx, cx, m), lerp(drift_y, cy, m), lerp(0.8, sc, m), lerp(sr, 0, m)
            if t >= t_miss:
                q = ease_out_cubic((t - t_miss) / 0.65)
                if i == TARGET:
                    pass
                else:
                    alpha *= 1 - 0.8 * q
            if i != TARGET:
                place(fr, spr, ax, ay, a_s, a_r, alpha)
        # The target card last, so it sits on top; a red ring pulses once it has arrived
        if t >= pop[TARGET]:
            p = (t - pop[TARGET]) / 0.42
            sx, sy, sr = slots[order.index(TARGET)]
            ax, ay, a_s, a_r = sx, sy + 46 * (1 - ease_out_cubic(p)) - 7 * (t - pop[TARGET]), 0.8 * lerp(0.55, 1.0, ease_out_back(p)), sr
            m = ease_in_out((t - t_sort) / 0.75)
            cx, cy = col_pos[TARGET]
            if m > 0:
                ax, ay, a_s, a_r = lerp(sx, cx, m), lerp(sy - 7 * (t_sort - pop[TARGET]), cy, m), lerp(0.8, sc, m), lerp(sr, 0, m)
            if t >= t_miss:
                q = ease_out_cubic((t - t_miss) / 0.65)
                ax, ay, a_s = lerp(cx, W / 2, q), lerp(cy, 720, q), lerp(sc, 1.55, q)
                if t > t_miss + 0.5:
                    ph = (t - t_miss - 0.5) * 2 * math.pi / 1.1
                    place(fr, ring, ax, ay, a_s * (1.0 + 0.035 * (1 - math.cos(ph))), 0, 0.55 + 0.35 * math.cos(ph))
            place(fr, sprites[TARGET], ax, ay, a_s, a_r, ease_out_cubic(p / 0.5))
        # Title card first (so the first frame is never empty), then it lifts away as the cards burst in
        if t < 0.95:
            x = ease_in_out((t - 0.4) / 0.55)
            place(fr, post, W / 2, H / 2, 1 + 0.08 * x, 0, 1 - x)
        out_fr = fr.convert("RGB")
        if t >= t_miss:  # slow push toward the red card
            z = 1 + 0.05 * ease_in_out((t - t_miss) / (length - t_miss))
            bw, bh = W / z, H / z
            x0, y0 = (W - bw) / 2, (720 - bh * 720 / H)
            out_fr = out_fr.resize((W, H), Image.LANCZOS, box=(x0, y0, x0 + bw, y0 + bh))
        proc.stdin.write(out_fr.tobytes())
    proc.stdin.close()
    if proc.wait():
        raise SystemExit("cold open encode failed")
    return sorted(pop.values()), t_sort, t_miss
