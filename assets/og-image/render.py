#!/usr/bin/env python3
"""Render the git-year-city GitHub social preview (1280x640 PNG).

Editable source for assets/og-image.png. Re-run after changing copy or colours:
    python3 assets/og-image/render.py
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H = 1280, 640
OUT = Path(__file__).resolve().parent.parent / "og-image.png"
ROOT = Path(__file__).resolve().parents[2]
MONO = "/System/Library/Fonts/SFNSMono.ttf"
SANS = "/System/Library/Fonts/SFNS.ttf"
SERIF = "/System/Library/Fonts/NewYork.ttf"
COND = "/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf"
DIN = "/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf"
EMOJI = "/System/Library/Fonts/Apple Color Emoji.ttc"


def font(size, weight="Regular", path=MONO):
    f = ImageFont.truetype(path, size)
    if weight:
        try:
            f.set_variation_by_name(weight)
        except Exception:
            pass
    return f


def tint(c):
    c = c.lstrip("#")
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


def tw(d, s, f):
    return d.textlength(s, font=f)


def rr(d, box, r, fill=None, outline=None, width=1):
    d.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=width)


def wrap(d, text, f, maxw):
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if tw(d, trial, f) <= maxw or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def paste_rgba(img, path, box, mode="fit", radius=0):
    im = Image.open(path).convert("RGBA")
    bx1, by1, bx2, by2 = box
    bw, bh = bx2 - bx1, by2 - by1
    if mode == "stretch":
        im = im.resize((bw, bh), Image.LANCZOS)
    else:
        s = min(bw / im.width, bh / im.height)
        im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
        bx1 += (bw - im.width) // 2
        by1 += (bh - im.height) // 2
    if radius:
        mask = Image.new("L", im.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width - 1, im.height - 1), radius=radius, fill=255)
        im.putalpha(mask)
    img.paste(im, (int(bx1), int(by1)), im)
    return (int(bx1), int(by1), int(bx1 + im.width), int(by1 + im.height))


def save(img):
    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, "PNG", optimize=True)
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes, {W}x{H})")


_TMP = ImageDraw.Draw(Image.new("RGB", (1, 1)))


def fit_font(text, maxw, size, weight="Heavy", path=MONO):
    while size > 12:
        f = font(size, weight, path)
        if _TMP.textlength(text, font=f) <= maxw:
            return f
        size -= 2
    return font(size, weight, path)


def shade(c, factor):
    r, g, b = tint(c)
    return tuple(max(0, min(255, round(v * factor))) for v in (r, g, b))


def tracked(d, xy, text, f, fill, spacing=2):
    x, y = xy
    for ch in text:
        d.text((x, y), ch, font=f, fill=fill)
        x += d.textlength(ch, font=f) + spacing
    return x


def bez(p0, p1, p2, n=28):
    pts = []
    for i in range(n + 1):
        t = i / n
        pts.append((
            (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
            (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1],
        ))
    return pts


def dashed(d, pts, fill, width=2, dash=10, gap=7):
    dist = 0.0
    on = True
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        seg = math.hypot(x2 - x1, y2 - y1)
        if seg == 0:
            continue
        ux, uy = (x2 - x1) / seg, (y2 - y1) / seg
        pos = 0.0
        while pos < seg:
            step = min((dash if on else gap) - dist, seg - pos)
            if on:
                d.line((x1 + ux * pos, y1 + uy * pos, x1 + ux * (pos + step), y1 + uy * (pos + step)), fill=fill, width=width)
            pos += step
            dist += step
            if dist >= (dash if on else gap):
                dist = 0.0
                on = not on
def main():
    INK, MUTED, LAMP = "#f3f7f2", "#8ba0c4", "#ffc56e"
    DISTRICTS = ["#eba58a", "#5a88bd", "#4b90cd", "#ffb58d", "#4fa65c", "#f1845c", "#76587c", "#d99a2b"]
    img = Image.new("RGB", (W, H), "#0a1226")
    d = ImageDraw.Draw(img)
    top, bot = tint("#070f20"), tint("#13223f")
    for y in range(H):
        t = y / H
        d.line((0, y, W, y), fill=tuple(round(a + (b - a) * t) for a, b in zip(top, bot)))
    for sx, sy, r in ((742, 76, 2), (836, 128, 1), (1024, 64, 2), (1120, 110, 2), (1198, 300, 1),
                      (690, 330, 1), (1214, 180, 1), (976, 96, 1), (880, 46, 1), (1140, 500, 1)):
        d.ellipse((sx - r, sy - r, sx + r, sy + r), fill="#5e769f")

    # ---------------- isometric city ----------------
    ox, oy, a, b, hgt = 924, 228, 40, 24, 15

    def P(i, j, z=0.0):
        return (ox + (i - j) * a, oy + (i + j) * b - z * hgt)

    lo, hi = -0.7, 7.4
    ground = [P(lo, lo), P(hi, lo), P(hi, hi), P(lo, hi)]
    d.polygon(ground, fill="#0b1730")
    d.line(ground + [ground[0]], fill="#1f335f", width=2)
    for k in range(0, 8):
        d.line((P(k, -0.2), P(k, 7.2)), fill="#182a4d", width=3 if k == 3 else 2)
        d.line((P(-0.2, k), P(7.2, k)), fill="#182a4d", width=3 if k == 3 else 2)

    # small parks in skipped cells
    for i, j in ((0, 2), (4, 0), (5, 5), (2, 5)):
        cx, cy, k = i + 0.5, j + 0.5, 0.34
        d.polygon([P(cx - k, cy - k), P(cx + k, cy - k), P(cx + k, cy + k), P(cx - k, cy + k)], fill="#1d4a3a")

    # street-lamp glow layer
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    lamp_pts = [P(k, j, 0) for k in (1, 3, 5, 7) for j in (1, 3, 5, 7)]
    for gx, gy in lamp_pts:
        gd.ellipse((gx - 20, gy - 12, gx + 20, gy + 12), fill=(255, 197, 110, 105))
    glow = glow.filter(ImageFilter.GaussianBlur(8))
    img = Image.alpha_composite(img.convert("RGBA"), glow).convert("RGB")
    d = ImageDraw.Draw(img)
    for gx, gy in lamp_pts:
        d.ellipse((gx - 2.5, gy - 2.5, gx + 2.5, gy + 2.5), fill="#ffe2a8")

    cells = []
    for i in range(7):
        for j in range(7):
            if (i, j) in ((0, 2), (4, 0), (5, 5), (2, 5)):
                continue
            floors = ((i * 7 + j * 13 + i * j * 3 + 5) % 5) + 2
            if (i, j) == (3, 3):
                floors = 8
            if (i, j) in ((1, 5), (5, 1)):
                floors = 7
            cells.append((i, j, floors))
    cells.sort(key=lambda c: c[0] + c[1])

    for i, j, floors in cells:
        cx, cy, k = i + 0.5, j + 0.5, 0.31
        base = DISTRICTS[(i * 3 + j * 5 + (i * j) % 3) % len(DISTRICTS)]
        A, B, C, D = (cx - k, cy - k), (cx + k, cy - k), (cx + k, cy + k), (cx - k, cy + k)
        zt = floors
        top_f = [P(*A, zt), P(*B, zt), P(*C, zt), P(*D, zt)]
        left_f = [P(*D, zt), P(*C, zt), P(*C, 0), P(*D, 0)]
        right_f = [P(*B, zt), P(*C, zt), P(*C, 0), P(*B, 0)]
        d.polygon(left_f, fill=shade(base, 0.66))
        d.polygon(right_f, fill=shade(base, 0.48))
        d.polygon(top_f, fill=shade(base, 1.14))
        d.line(top_f + [top_f[0]], fill=shade(base, 1.32), width=1)

        # lit windows on both visible faces
        for f in range(1, floors):
            zc = f - 0.5
            for idx, t in enumerate((0.24, 0.5, 0.76)):
                if (i * 3 + j * 5 + f * 7 + idx) % 3 != 0:
                    continue
                i0 = cx - k + 2 * k * t
                d.polygon([P(i0 - 0.04, cy + k, zc - 0.19), P(i0 + 0.04, cy + k, zc - 0.19),
                           P(i0 + 0.04, cy + k, zc + 0.17), P(i0 - 0.04, cy + k, zc + 0.17)], fill="#ffd98a")
                j0 = cy - k + 2 * k * t
                if (i * 5 + j * 3 + f * 5 + idx) % 4 == 0:
                    d.polygon([P(cx + k, j0 - 0.04, zc - 0.19), P(cx + k, j0 + 0.04, zc - 0.19),
                               P(cx + k, j0 + 0.04, zc + 0.17), P(cx + k, j0 - 0.04, zc + 0.17)], fill="#ffcf7a")

    # ---------------- left column ----------------
    tracked(d, (68, 46), "COMMIT HISTORY  \u2192  WALKABLE 3D CITY", font(18, "Semibold"), "#8ba0c4", 2.2)
    d.text((62, 74), "Git Year", font=font(88, "Heavy"), fill=INK)
    d.text((62, 168), "City", font=font(88, "Heavy"), fill=LAMP)
    serif = font(32, "Medium", SERIF)
    d.text((68, 284), "Turn a year of commits", font=serif, fill="#dbe5f5")
    d.text((68, 326), "into a city you can walk.", font=serif, fill="#dbe5f5")

    # legend rows with floor-stack icons
    for idx, (label, sub) in enumerate((
        ("1 repository = 1 building", "each repo gets its own tower"),
        ("1 day with a commit = +1 floor", "height is your shipping rhythm"),
    )):
        ly = 404 + idx * 54
        for s in range(3 + idx):
            col = DISTRICTS[(s + idx * 2) % len(DISTRICTS)]
            x0 = 66 + s * 4
            y0 = ly + 28 - s * 7
            d.rounded_rectangle((x0, y0, x0 + 26, y0 + 6), radius=2, fill=shade(col, 0.85))
            d.line((x0, y0 + 3, x0 + 26, y0 + 3), fill=shade(col, 1.25), width=1)
        d.text((118, ly), label, font=font(21, "Semibold", SANS), fill="#e6edf9")
        d.text((118, ly + 27), sub, font=font(17), fill="#7a8fb3")

    d.text((68, 510), "reads local clones only", font=font(17), fill="#7a8fb3")
    d.text((68, 534), "builds to one offline HTML file", font=font(17), fill="#7a8fb3")
    d.text((68, 592), "github.com/toshon-jennings/git-year-city", font=font(18), fill="#5f7598")
    save(img)


if __name__ == "__main__":
    main()
