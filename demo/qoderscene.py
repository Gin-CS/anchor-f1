"""'How Qoder built it' section of the demo video, drawn with Pillow from real Qoder captures and real repo files.

Beats (seconds into the scene, from the narration's pauses): sidebar of every Anchor task (the build tasks light up),
then the four finalist tasks that ran in parallel, then the plan-first spec, then the morning automation, then the
real test summary. Every element moves with sub-pixel easing (coldopen.place), so nothing steps by whole pixels.
"""
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from coldopen import BOLD, REG, TXT, DIM, background, ease_in_out, ease_out_back, ease_out_cubic, place

TEAL = (61, 220, 190)
MONO = "/System/Library/Fonts/Menlo.ttc"
# Row centres in sidebar.png (397x844 crop of the Qoder window at Retina scale)
ROWS = {"watch": 84, "anchor": 211, "polish": 272, "ask": 330, "travel": 391, "docs": 451, "print": 512,
        "palette": 570, "arch": 631, "review": 689, "server": 750, "extract": 811}


def text_img(s, font, color, pad=6):
    l, t, r, b = font.getbbox(s)
    img = Image.new("RGBA", (r - l + 2 * pad, b - t + 2 * pad), (0, 0, 0, 0))
    ImageDraw.Draw(img).text((pad - l, pad - t), s, font=font, fill=color + (255,))
    return img


def panel(w, h, fill=(20, 27, 48), edge=(44, 54, 84), radius=22):
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle([1, 1, w - 2, h - 2], radius=radius, fill=fill + (255,), outline=edge + (255,), width=2)
    return img


def glow_box(w, h, color, width=4, radius=12):
    img = Image.new("RGBA", (w + 40, h + 40), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([20, 20, 20 + w, 20 + h], radius=radius, outline=color + (255,), width=width)
    blur = img.filter(ImageFilter.GaussianBlur(8))
    blur.alpha_composite(img)
    return blur


def spec_card(spec_path, lines=16, width=1500):
    src = Path(spec_path).read_text().splitlines()
    body = [l for l in src if l.strip() and not l.lstrip().startswith("|")][:lines]
    mono = ImageFont.truetype(MONO, 27)
    head = ImageFont.truetype(BOLD, 30)
    lh = 38
    h = 110 + lh * len(body) + 30
    card = panel(width, h, fill=(14, 19, 36))
    d = ImageDraw.Draw(card)
    d.text((36, 30), ".qoder/specs/" + Path(spec_path).name, font=head, fill=TEAL + (255,))
    d.text((36 + head.getlength(".qoder/specs/" + Path(spec_path).name) + 24, 36), "written by the agent before any code",
           font=ImageFont.truetype(REG, 24), fill=DIM + (255,))
    d.line([36, 88, width - 36, 88], fill=(44, 54, 84, 255), width=2)
    for i, l in enumerate(body):
        txt = l if len(l) <= 86 else l[:83] + "..."
        color = TXT if l.startswith("#") else (200, 208, 228)
        d.text((36, 110 + i * lh), txt, font=mono, fill=color + (255,))
    return card


def tests_card(total, suites, width=1300):
    big = ImageFont.truetype(BOLD, 96)
    mid = ImageFont.truetype(REG, 34)
    small = ImageFont.truetype(MONO, 30)
    shown = suites[:8]
    h = 300 + 48 * len(shown)
    card = panel(width, h, fill=(14, 19, 36))
    d = ImageDraw.Draw(card)
    d.text((50, 40), f"{total} tests passed", font=big, fill=TEAL + (255,))
    d.text((54, 160), "0 failed  ·  npm test  ·  node --test", font=mid, fill=DIM + (255,))
    d.line([50, 228, width - 50, 228], fill=(44, 54, 84, 255), width=2)
    return card, shown, small


def render(out, beats, total_tests, suites, assets, W=1920, H=1200, FPS=30):
    """beats: dict with t_build, t_finals, t_spec, t_auto, t_tests, length (seconds)."""
    b = beats
    length = b["length"]
    bg = background(W, H)
    side = Image.open(assets / "sidebar.png").convert("RGBA")
    crop_top = 180  # start at the "Anchor" workspace row
    side = side.crop((0, crop_top, side.width, side.height))
    k = 1.3
    side = side.resize((round(side.width * k), round(side.height * k)), Image.LANCZOS)
    side_card = panel(side.width + 40, side.height + 40, fill=(246, 246, 248), edge=(210, 212, 220))
    side_card.alpha_composite(side, (20, 20))
    sx, sy = 540, 530  # centre of the sidebar card (clear of the captions)
    h_build = text_img("10 Qoder agent tasks built Anchor", ImageFont.truetype(BOLD, 52), TXT)
    sub_build = text_img("rules engine · extraction engine · server · tests", ImageFont.truetype(REG, 32), DIM)
    h_fin = text_img("Finals: 4 agents in parallel", ImageFont.truetype(BOLD, 52), TEAL)
    sub_fin = text_img("My Documents · Travel check · Ask Anchor · polish", ImageFont.truetype(REG, 32), DIM)
    row_h = round(58 * k)
    build_glow = glow_box(side.width - 10, round((ROWS["extract"] - ROWS["review"]) * k) + row_h, TEAL)
    fin_glow = glow_box(side.width - 10, round((ROWS["docs"] - ROWS["polish"]) * k) + row_h, TEAL)

    def row_y(name):
        return sy - side_card.height / 2 + 20 + (ROWS[name] - crop_top) * k

    spec = spec_card(assets / "travel-check.md")
    auto = Image.open(assets / "c4.png").convert("RGBA")
    auto = auto.resize((1500, round(auto.height * 1500 / auto.width)), Image.LANCZOS)
    auto_card = panel(auto.width + 40, auto.height + 40, fill=(250, 250, 252), edge=(210, 212, 220))
    auto_card.alpha_composite(auto, (20, 20))
    auto_h = text_img("Qoder Automation · Anchor Morning Watch · 9:00 daily", ImageFont.truetype(BOLD, 40), TXT)
    tcard, shown, small = tests_card(total_tests, suites)
    suite_imgs = [text_img("✓  " + s, small, (150, 225, 190)) for s in shown]

    proc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
                             "-i", "-", "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", str(out)],
                            stdin=subprocess.PIPE)
    X = 0.45  # cross-fade between beats
    for f in range(int(round(length * FPS))):
        t = f / FPS
        fr = bg.copy()
        # Beat 1-2: the sidebar
        side_out = 1 - ease_in_out((t - b["t_spec"]) / X)
        if side_out > 0:
            a = ease_out_cubic(t / 0.5) * side_out
            place(fr, side_card, sx, sy + 30 * (1 - ease_out_cubic(t / 0.6)), 1.0, 0, a)
            if t < b["t_finals"]:
                ga = ease_out_cubic((t - b["t_build"]) / 0.4) * (1 - ease_in_out((t - b["t_finals"] + 0.2) / 0.3))
                if ga > 0:
                    gy = (row_y("review") + row_y("extract")) / 2
                    place(fr, build_glow, sx, gy, 1.0, 0, ga * side_out)
                ha = ease_out_cubic((t - 0.2) / 0.5) * (1 - ease_in_out((t - b["t_finals"] + 0.25) / 0.3))
                place(fr, h_build, 1300, 520 - 14 * (1 - ha), 1.0, 0, ha * side_out)
                place(fr, sub_build, 1300, 600, 1.0, 0, ha * side_out)
            else:
                ga = ease_out_back((t - b["t_finals"]) / 0.45, 1.3)
                gy = (row_y("polish") + row_y("docs")) / 2
                place(fr, fin_glow, sx, gy, max(0.01, min(1.0, 0.85 + 0.15 * ga)), 0, min(1.0, (t - b["t_finals"]) / 0.25) * side_out)
                ha = ease_out_cubic((t - b["t_finals"]) / 0.5)
                place(fr, h_fin, 1300, 520 - 14 * (1 - ha), 1.0, 0, ha * side_out)
                place(fr, sub_fin, 1300, 600, 1.0, 0, ha * side_out)
        # Beat 3: the spec
        sa = ease_in_out((t - b["t_spec"]) / X) * (1 - ease_in_out((t - b["t_auto"]) / X))
        if sa > 0:
            place(fr, spec, W / 2, H / 2 - 40 + 24 * (1 - ease_out_cubic((t - b["t_spec"]) / 0.6)), 1.0 + 0.02 * max(0, t - b["t_spec"]) / 3, 0, sa)
        # Beat 4: the automation
        aa = ease_in_out((t - b["t_auto"]) / X) * (1 - ease_in_out((t - b["t_tests"]) / X))
        if aa > 0:
            place(fr, auto_h, W / 2, 150, 1.0, 0, aa)
            place(fr, auto_card, W / 2, 620 + 24 * (1 - ease_out_cubic((t - b["t_auto"]) / 0.6)), 1.0 + 0.02 * max(0, t - b["t_auto"]) / 3, 0, aa)
        # Beat 5: the tests
        ta = ease_in_out((t - b["t_tests"]) / X)
        if ta > 0:
            cy = H / 2 - 50
            place(fr, tcard, W / 2, cy + 24 * (1 - ease_out_cubic((t - b["t_tests"]) / 0.6)), 1.0, 0, ta)
            top = cy - tcard.height / 2 + 258
            for i, s in enumerate(suite_imgs):
                sa_ = ease_out_cubic((t - b["t_tests"] - 0.35 - 0.12 * i) / 0.35)
                if sa_ > 0:
                    place(fr, s, W / 2 - tcard.width / 2 + 54 + s.width / 2, top + 48 * i + 8 * (1 - sa_), 1.0, 0, sa_ * ta)
        # slow push-in over the whole scene, so no beat ever sits still
        z = 1 + 0.04 * t / length
        bw, bh = W / z, H / z
        out_fr = fr.convert("RGB").resize((W, H), Image.LANCZOS, box=((W - bw) / 2, (H - bh) / 2, (W + bw) / 2, (H + bh) / 2))
        proc.stdin.write(out_fr.tobytes())
    proc.stdin.close()
    if proc.wait():
        raise SystemExit("qoder scene encode failed")
    return length
