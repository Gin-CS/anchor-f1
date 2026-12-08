"""Draws demo/build/v4/problem.png: the five systems an F-1 student juggles (the problem scene of the demo video)."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent / "build" / "v4" / "problem.png"
W, H = 1440, 900
BG, CARD, LINE, TXT, DIM, RED = (11, 16, 32), (20, 27, 48), (44, 54, 84), (240, 243, 250), (160, 170, 195), (240, 110, 110)
BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
REG = "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)


def ctext(y, s, font, fill):
    l, t, r, b = font.getbbox(s)
    d.text(((W - (r - l)) / 2 - l, y), s, font=font, fill=fill)


ctext(150, "One student. Five systems that never talk to each other.", ImageFont.truetype(BOLD, 44), TXT)
cols = [
    ("Immigration", (96, 150, 255), ["I-20 travel signature", "10-day address rule", "OPT filing window"]),
    ("Taxes", (120, 200, 160), ["Form 8843", "Form 1040-NR", "Every April"]),
    ("Scholarships", (230, 180, 90), ["Essays", "Award deadlines", "No federal aid"]),
    ("Loans", (200, 140, 230), ["Monthly payments", "Autopay status", "Cosigner"]),
    ("Jobs", (90, 200, 220), ["CPT before day one", "OPT after graduation", "20 hours a week"]),
]
cw, gap, top = 262, 14, 290
x0 = (W - (5 * cw + 4 * gap)) // 2
hf, bf = ImageFont.truetype(BOLD, 28), ImageFont.truetype(REG, 20)
for i, (name, color, rows) in enumerate(cols):
    x = x0 + i * (cw + gap)
    d.rounded_rectangle([x, top, x + cw, top + 268], radius=16, fill=CARD, outline=LINE, width=2)
    d.rounded_rectangle([x, top, x + cw, top + 8], radius=4, fill=color)
    d.text((x + 24, top + 36), name, font=hf, fill=TXT)
    for j, r in enumerate(rows):
        d.ellipse([x + 26, top + 114 + j * 52, x + 34, top + 122 + j * 52], fill=color)
        d.text((x + 46, top + 102 + j * 52), r, font=bf, fill=DIM)
ctext(680, "Miss one immigration date, and she can lose her status.", ImageFont.truetype(BOLD, 36), RED)
ctext(742, "A to-do app doesn't know these rules. Anchor does.", ImageFont.truetype(REG, 30), TXT)
img.save(OUT)
print("card ok", OUT)
