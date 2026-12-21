#!/usr/bin/env python3
"""Compose the two non-screenshot video plates (1728x700 = the video's screen box):
   shots/s8-tests.png — the verification summary (39 unit tests + 60 browser checks)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
SHOTS = ROOT / "shots"
FONT_DIR = Path("/usr/local/lib/python3.12/site-packages/matplotlib/mpl-data/fonts/ttf")
W, H = 1728, 700
INK = (14, 21, 34)
PANEL = (20, 30, 48)
PAPER = (243, 238, 227)
MUTED = (140, 152, 172)
ACCENT = (246, 200, 76)
GREEN = (126, 217, 160)
LINE = (52, 66, 90)


def mono(size, bold=False):
    return ImageFont.truetype(str(FONT_DIR / ("DejaVuSansMono-Bold.ttf" if bold else "DejaVuSansMono.ttf")), size)


def sans(size, bold=False):
    return ImageFont.truetype(str(FONT_DIR / ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")), size)


def panel(d, box, title):
    x0, y0, x1, y1 = box
    d.rounded_rectangle(box, radius=18, fill=PANEL, outline=LINE, width=2)
    d.rounded_rectangle((x0, y0, x0 + 12, y0 + 14), radius=4, fill=ACCENT)
    d.text((x0 + 22, y0 - 2), title, font=mono(19, True), fill=ACCENT)


def make_tests_plate():
    img = Image.new("RGB", (W, H), INK)
    d = ImageDraw.Draw(img)

    # header inside the plate
    d.text((48, 30), "VERIFIED LOCALLY AND AGAINST THE LIVE URL", font=mono(18, True), fill=ACCENT)
    d.text((48, 58), "$ npm test   &&   $ python3 e2e/e2e.py https://weekfit-168.pages.dev/", font=mono(26, True), fill=PAPER)

    # left panel: npm test
    lx0, ly0, lx1, ly1 = 44, 118, 856, 616
    panel(d, (lx0, ly0, lx1, ly1), "1 · unit tests — node --test")
    rows = [
        ("time", "clock + day-pattern parsing", "6"),
        ("solver", "1,500 combos → 454 plans · pins · infeasible", "11"),
        ("score", "anchors · weights · backups · ranking", "10"),
        ("ics", "weekly VEVENTs · escaping · 75-octet folding", "5"),
        ("share", "#s= round trip + sanitizer", "3"),
        ("model", "pasted sections · add-course validation", "4"),
    ]
    y = ly0 + 48
    for name, desc, n in rows:
        d.text((lx0 + 24, y), "✔", font=mono(21, True), fill=GREEN)
        d.text((lx0 + 52, y), name.ljust(8), font=mono(20, True), fill=PAPER)
        d.text((lx0 + 168, y + 2), desc, font=mono(17), fill=MUTED)
        d.text((lx1 - 56, y), n.rjust(3), font=mono(20, True), fill=PAPER)
        y += 50
    d.line((lx0 + 24, ly1 - 92, lx1 - 24, ly1 - 92), fill=LINE, width=2)
    d.text((lx0 + 24, ly1 - 72), "tests 39   ·   pass 39   ·   fail 0", font=mono(25, True), fill=GREEN)

    # right panel: e2e
    rx0, ry0, rx1, ry1 = 880, 118, 1684, 616
    panel(d, (rx0, ry0, rx1, ry1), "2 · end-to-end — Playwright, live URL")
    passes = [
        "sample term solves to 454 plans",
        "weights: winner becomes a 2-day week, fit 100",
        "pinning ECON L01 leaves 102 plans",
        "+ Friday free → infeasible: Unlock +231 · Drop +133",
        "one tap on Unlock applies the fix → 231 plans",
        "export downloads weekfit-spring-2027.ics (10 VEVENTs)",
        "share link reopens the same edited term",
        "phone layout: no overflow · zero console errors",
    ]
    y = ry0 + 46
    for p in passes:
        d.text((rx0 + 24, y), "PASS", font=mono(17, True), fill=GREEN)
        d.text((rx0 + 88, y), p, font=mono(17), fill=PAPER)
        y += 42
    d.line((rx0 + 24, ry1 - 92, rx1 - 24, ry1 - 92), fill=LINE, width=2)
    d.text((rx0 + 24, ry1 - 72), "checks 60   ·   pass 60   ·   fail 0", font=mono(25, True), fill=GREEN)

    # bottom strip: links
    d.text((48, 640), "LIVE  https://weekfit-168.pages.dev", font=mono(22, True), fill=INK)
    d.rounded_rectangle((36, 632, 606, 680), radius=12, fill=ACCENT)
    d.text((48, 640), "LIVE  https://weekfit-168.pages.dev", font=mono(22, True), fill=INK)
    d.rounded_rectangle((622, 632, 1186, 680), radius=12, fill=PAPER)
    d.text((634, 640), "CODE  github.com/Hoya1203/weekfit", font=mono(22, True), fill=INK)
    d.rounded_rectangle((1202, 632, 1404, 680), radius=12, fill=PANEL, outline=LINE, width=2)
    d.text((1214, 640), "JS · MIT · no build", font=mono(22, True), fill=PAPER)

    out = SHOTS / "s8-tests.png"
    img.save(out)
    print("wrote", out)


if __name__ == "__main__":
    make_tests_plate()
