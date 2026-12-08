"""The browser-window frame every app shot sits in (demo video v10): navy backdrop, soft shadow, a quiet title bar with
the live URL, and a rounded mask for the page. The page is placed at a fixed integer position, so nothing ever wobbles."""
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from coldopen import REG, background

W, H = 1920, 1200
PW, PH = 1664, 1040          # page area (2560x1600 recordings scaled by 0.65)
X, BAR = 128, 44             # window left edge, title bar height
Y = 18                       # window top edge
PY = Y + BAR                 # page top edge
R = 16                       # window corner radius


def build(out_dir):
    bg = background(W, H)
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([X, Y + 10, X + PW, PY + PH + 14], radius=R, fill=(0, 0, 0, 150))
    bg.alpha_composite(sh.filter(ImageFilter.GaussianBlur(26)))
    win = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(win)
    d.rounded_rectangle([X, Y, X + PW - 1, PY + PH - 1], radius=R, fill=(232, 235, 241, 255))
    d.rectangle([X, PY - 1, X + PW - 1, PY], fill=(212, 216, 224, 255))
    for i, col in enumerate(((236, 106, 94), (244, 190, 80), (98, 196, 98))):
        cx = X + 26 + 22 * i
        d.ellipse([cx - 7, Y + BAR / 2 - 7, cx + 7, Y + BAR / 2 + 7], fill=col + (255,))
    url = "gin-cs.github.io/anchor-f1"
    f = ImageFont.truetype(REG, 19)
    l, t, r, b = f.getbbox(url)
    uw = 520
    ux = X + (PW - uw) / 2
    d.rounded_rectangle([ux, Y + 8, ux + uw, Y + BAR - 8], radius=8, fill=(250, 251, 253, 255))
    d.text((ux + (uw - (r - l)) / 2 - l, Y + BAR / 2 - (b + t) / 2), url, font=f, fill=(92, 100, 118, 255))
    bg.alpha_composite(win)
    bg.convert("RGB").save(out_dir / "frame-bg.png")
    mask = Image.new("L", (PW, PH), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, -R, PW - 1, PH - 1], radius=R, fill=255)
    mask.save(out_dir / "frame-mask.png")
    return out_dir / "frame-bg.png", out_dir / "frame-mask.png"


if __name__ == "__main__":
    from pathlib import Path
    print(build(Path(__file__).resolve().parent / "build" / "v10"))
