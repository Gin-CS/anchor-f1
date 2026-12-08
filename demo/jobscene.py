"""Problem 3 of the demo video: the internship offer that asks for CPT, though the job starts after graduation.

Drawn with Pillow in the cold open's style (coldopen.place gives sub-pixel motion). Beats follow the narration b3a:
'Third problem.' 0-0.53 s, 'An internship offer arrives, and HR asks for her CPT paperwork.' 0.98-4.22 s,
'But the job starts after she graduates, and CPT can't cover that.' 4.64-7.38 s.
"""
import subprocess

from PIL import Image, ImageDraw, ImageFont

from coldopen import AMBER, BG, BOLD, CARD, DIM, EDGE, REG, RED, TXT, background, ease_in_out, ease_out_back, ease_out_cubic, lerp, place

BLUE = (96, 150, 255)


def layer(w, h):
    img = Image.new("RGBA", (w, h), BG + (0,))
    return img, ImageDraw.Draw(img)


def text_layer(s, font, color):
    l, t, r, b = font.getbbox(s)
    img, d = layer(r - l + 8, b - t + 8)
    d.text((4 - l, 4 - t), s, font=font, fill=color + (255,))
    return img


def render(out, voice_at, W=1920, H=1200, FPS=30, length=8.3, beats=None):
    v = voice_at
    t_card, t_cpt, t_line, t_bad = v + 0.15, v + 2.7, v + 4.7, v + 6.2
    if beats:  # explicit times for a different narration
        t_card, t_cpt, t_line, t_bad = beats["t_card"], beats["t_cpt"], beats["t_line"], beats["t_bad"]
    bg = background(W, H)
    # The email card
    cw, chh = 1180, 360
    card, d = layer(cw, chh)
    d.rounded_rectangle([1, 1, cw - 2, chh - 2], radius=22, fill=CARD + (255,), outline=EDGE + (255,), width=2)
    d.text((40, 30), "From: Northwind Analytics, People team", font=ImageFont.truetype(REG, 24), fill=DIM + (255,))
    d.text((40, 70), "Your Summer 2027 internship offer", font=ImageFont.truetype(BOLD, 36), fill=TXT + (255,))
    d.line([40, 130, cw - 40, 130], fill=EDGE + (255,), width=2)
    body = ImageFont.truetype(REG, 30)
    lines = [
        "Congratulations, Mei! Data Science Intern, Seattle, $48/hour.",
        "Your start date is May 26, 2027.",
        "Our HR team will need your work authorization",
        "documents (CPT) before your first day.",
    ]
    line_imgs = [text_layer(s, body, TXT) for s in lines]
    # where "(CPT)" sits on the last line, for the highlight
    pre = "documents "
    cpt_x0 = body.getlength(pre)
    cpt_w = body.getlength("(CPT)")
    hl, hd = layer(int(cpt_w) + 24, 54)
    hd.rounded_rectangle([0, 0, hl.width - 1, 53], radius=12, fill=(240, 100, 100, 70), outline=RED + (255,), width=3)
    # The timeline under the card
    tl_y, tl_x0, tl_x1 = 800, 420, 1500
    grad_x, start_x = 800, 1180
    dot_w = text_layer("Graduation", ImageFont.truetype(BOLD, 28), TXT)
    dot_wd = text_layer("May 14, 2027", ImageFont.truetype(REG, 24), DIM)
    dot_s = text_layer("Internship starts", ImageFont.truetype(BOLD, 28), AMBER)
    dot_sd = text_layer("May 26, 2027", ImageFont.truetype(REG, 24), DIM)
    bad = text_layer("×  CPT only covers work before your program ends", ImageFont.truetype(BOLD, 34), RED)

    def dot(color, r=13):
        img, dd = layer(2 * r + 4, 2 * r + 4)
        dd.ellipse([2, 2, 2 * r + 2, 2 * r + 2], fill=color + (255,))
        return img

    d_white, d_amber = dot(TXT), dot(AMBER)
    seg, sd = layer(int(start_x - grad_x), 10)
    sd.rounded_rectangle([0, 0, seg.width - 1, 9], radius=5, fill=RED + (255,))

    proc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
                             "-i", "-", "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", str(out)],
                            stdin=subprocess.PIPE)
    cx, cy = W / 2, 470
    for f in range(int(round(length * FPS))):
        t = f / FPS
        fr = bg.copy()
        a = ease_out_cubic((t - t_card) / 0.6)
        y_off = 50 * (1 - a)
        # card lifts up a little once the timeline arrives, to make room
        lift = -60 * ease_in_out((t - t_line + 0.2) / 0.6)
        place(fr, card, cx, cy + y_off + lift, 1.0, 0, a)
        x_left = cx - cw / 2 + 40
        for k, li in enumerate(line_imgs):
            la = ease_out_cubic((t - t_card - 0.35 - 0.28 * k) / 0.45)
            ly = cy - chh / 2 + 165 + k * 44 + y_off + lift
            place(fr, li, x_left + li.width / 2 - 4, ly + 12 * (1 - la), 1.0, 0, la * a)
        # the "(CPT)" highlight grows from its center
        h = ease_out_back((t - t_cpt) / 0.45, 1.4)
        if t >= t_cpt:
            hx = x_left + cpt_x0 + cpt_w / 2
            hy = cy - chh / 2 + 165 + 3 * 44 + lift + y_off
            place(fr, hl, hx, hy, max(0.01, h), 0, min(1.0, (t - t_cpt) / 0.2))
        # timeline: the line draws, the two dates pop in, the gap turns red
        if t >= t_line:
            p = ease_in_out((t - t_line) / 0.7)
            line_len = (tl_x1 - tl_x0) * p
            ln, ld = layer(int(tl_x1 - tl_x0) + 4, 8)
            ld.rounded_rectangle([0, 0, max(2, int(line_len)), 7], radius=4, fill=EDGE + (255,))
            place(fr, ln, (tl_x0 + tl_x1) / 2 + 2, tl_y, 1.0, 0, 1.0)
            for x, dimg, top, sub, at in ((grad_x, d_white, dot_w, dot_wd, t_line + 0.35), (start_x, d_amber, dot_s, dot_sd, t_line + 0.75)):
                q = ease_out_back((t - at) / 0.4, 2.0)
                if t >= at:
                    qa = min(1.0, (t - at) / 0.2)
                    place(fr, dimg, x, tl_y, max(0.01, q), 0, qa)
                    place(fr, top, x, tl_y - 52 + 10 * (1 - qa), 1.0, 0, qa)
                    place(fr, sub, x, tl_y + 46 - 10 * (1 - qa), 1.0, 0, qa)
        if t >= t_bad:
            r = ease_out_cubic((t - t_bad) / 0.45)
            place(fr, seg, grad_x + (start_x - grad_x) * r / 2, tl_y, 1.0, 0, 1.0) if r > 0 else None
            place(fr, bad, W / 2, tl_y + 120 + 16 * (1 - r), 1.0, 0, r)
        # slow push-in for the whole scene
        z = 1 + 0.035 * t / length
        out_fr = fr.convert("RGB")
        bw, bh = W / z, H / z
        out_fr = out_fr.resize((W, H), Image.LANCZOS, box=((W - bw) / 2, (H - bh) * 0.55, (W - bw) / 2 + bw, (H - bh) * 0.55 + bh))
        proc.stdin.write(out_fr.tobytes())
    proc.stdin.close()
    if proc.wait():
        raise SystemExit("job scene encode failed")
    return length
