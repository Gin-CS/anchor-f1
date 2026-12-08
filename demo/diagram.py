"""'AI reads, code checks': the idea behind Anchor as one animated diagram for the demo video.

Email -> Qoder MiniMax-M4 (reads) -> rule engine (checks every date) -> plan, then the three date rules the server applies
(server/server.mjs crossCheckDates: dates stated in the email are kept, rule dates are recomputed, unsupported dates are
dropped). Drawn with Pillow; every element moves with sub-pixel easing (coldopen.place).
"""
import subprocess

from PIL import Image, ImageDraw, ImageFont

from coldopen import BOLD, DIM, REG, TXT, background, ease_in_out, ease_out_back, ease_out_cubic, place

TEAL, GOLD, GREEN, RED = (61, 220, 190), (236, 190, 96), (110, 214, 150), (240, 110, 110)
CARD, EDGE = (20, 27, 48), (44, 54, 84)


def text_img(s, font, color, pad=6):
    l, t, r, b = font.getbbox(s)
    img = Image.new("RGBA", (r - l + 2 * pad, b - t + 2 * pad), (0, 0, 0, 0))
    ImageDraw.Draw(img).text((pad - l, pad - t), s, font=font, fill=color + (255,))
    return img


def node(title, sub, accent, w=360, h=190):
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([1, 1, w - 2, h - 2], radius=22, fill=CARD + (255,), outline=accent + (255,), width=3)
    tf, sf = ImageFont.truetype(BOLD, 34), ImageFont.truetype(REG, 25)
    l, t, r, b = tf.getbbox(title)
    d.text(((w - (r - l)) / 2 - l, 44 - t), title, font=tf, fill=TXT + (255,))
    y = 104
    for line in sub:
        l, t, r, b = sf.getbbox(line)
        d.text(((w - (r - l)) / 2 - l, y - t), line, font=sf, fill=DIM + (255,))
        y += 36
    return img


def arrow(length=70):
    img = Image.new("RGBA", (length, 30), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.line([4, 15, length - 14, 15], fill=DIM + (255,), width=4)
    d.polygon([(length - 18, 5), (length - 2, 15), (length - 18, 25)], fill=DIM + (255,))
    return img


def render(out, beats, W=1920, H=1200, FPS=30):
    """beats: t_head, t_n1..t_n4, t_rules, length (seconds into the scene)."""
    b = beats
    bg = background(W, H)
    head = text_img("AI reads. Code checks.", ImageFont.truetype(BOLD, 84), TXT)
    sub = text_img("The model never gets the last word on a legal date.", ImageFont.truetype(REG, 34), DIM)
    nodes = [node("Her email", ["or any text", "she pastes in"], EDGE),
             node("Qoder MiniMax-M4", ["reads it and finds", "every deadline"], TEAL),
             node("Rule engine", ["20 official rules", "check every date"], GOLD),
             node("Her plan", ["dated steps, each", "with its source"], GREEN)]
    gap, ny = 90, 600
    nw = nodes[0].width
    x0 = (W - (4 * nw + 3 * gap)) / 2
    cx = [x0 + nw / 2 + i * (nw + gap) for i in range(4)]
    arr = arrow(gap - 16)
    rf = ImageFont.truetype(REG, 30)
    rules = [("✓", GREEN, "Dates stated in the email: kept"), ("✓", GREEN, "Dates from a rule: recomputed"),
             ("✕", RED, "Anything else: dropped")]
    rule_imgs = []
    for mark, col, txt in rules:
        mi = text_img(mark, ImageFont.truetype(REG, 34), col)
        ti = text_img(txt, rf, (214, 220, 236))
        img = Image.new("RGBA", (mi.width + 10 + ti.width, max(mi.height, ti.height)), (0, 0, 0, 0))
        img.alpha_composite(mi, (0, (img.height - mi.height) // 2))
        img.alpha_composite(ti, (mi.width + 10, (img.height - ti.height) // 2))
        rule_imgs.append(img)
    rw = sum(r.width for r in rule_imgs) + 2 * 70
    rx = (W - rw) / 2
    rcx = []
    for r in rule_imgs:
        rcx.append(rx + r.width / 2)
        rx += r.width + 70
    starts = [b["t_n1"], b["t_n2"], b["t_n3"], b["t_n4"]]
    proc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
                             "-i", "-", "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", str(out)],
                            stdin=subprocess.PIPE)
    for f in range(int(round(b["length"] * FPS))):
        t = f / FPS
        fr = bg.copy()
        ha = ease_out_cubic((t - b["t_head"]) / 0.6)
        place(fr, head, W / 2, 250 + 18 * (1 - ha), 1.0, 0, ha)
        sa = ease_out_cubic((t - b["t_rules"]) / 0.6)
        place(fr, sub, W / 2, 352 + 12 * (1 - sa), 1.0, 0, sa)
        for i, (n, st) in enumerate(zip(nodes, starts)):
            a = ease_out_cubic((t - st) / 0.45)
            if a > 0:
                s = 0.9 + 0.1 * ease_out_back((t - st) / 0.5, 1.6)
                place(fr, n, cx[i], ny + 20 * (1 - a), s, 0, a)
            if i < 3:
                aa = ease_in_out((t - starts[i + 1] + 0.25) / 0.3)
                if aa > 0:
                    place(fr, arr, (cx[i] + cx[i + 1]) / 2, ny, 1.0, 0, aa)
        for i, r in enumerate(rule_imgs):
            ra = ease_out_cubic((t - b["t_rules"] - 0.35 - 0.3 * i) / 0.45)
            if ra > 0:
                place(fr, r, rcx[i], 860 + 12 * (1 - ra), 1.0, 0, ra)
        z = 1 + 0.03 * t / b["length"]  # slow push-in for the whole scene
        out_fr = fr.convert("RGB")
        bw, bh = W / z, H / z
        out_fr = out_fr.resize((W, H), Image.LANCZOS, box=((W - bw) / 2, (H - bh) * 0.45, (W - bw) / 2 + bw, (H - bh) * 0.45 + bh))
        proc.stdin.write(out_fr.tobytes())
    proc.stdin.close()
    if proc.wait():
        raise SystemExit("diagram encode failed")
    return b["length"]
