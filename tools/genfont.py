#!/usr/bin/env python3
"""Rasterise system fonts into bitmap glyph tables for main.ts.

Fresh code for ops-news-image-01. Draws each glyph on a canvas with
Pillow anchor "la" at (PAD, PAD): the baseline is PAD + ascent, so the
stored yoff (ink top relative to the baseline) is bbox_top - (PAD+ascent).
main.ts draws a glyph by placing its ink rows at (x + xoff, baseline + yoff).
Only glyphs whose ink differs from the .notdef box are kept; anything else
is left out (main.ts falls back to '?').
"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

PAD = 10
CHARSET = (
    "".join(chr(c) for c in range(32, 127))
    + "\u2014\u2013\u2018\u2019\u201c\u201d\u2026\u00e9\u00f1\u00ed\u00f6\u00fc\u00e0"
)

FONTS = {
    "mast":  ("/usr/share/fonts/truetype/noto/NotoSerif-Bold.ttf", 62),
    "head":  ("/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf", 27),
    "head2": ("/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf", 21),
    "body":  ("/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf", 16),
    "body14": ("/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf", 14),
    "small": ("/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf", 12),
    "kick":  ("/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf", 13),
}

def rasterize(path, size):
    font = ImageFont.truetype(path, size)
    ascent, descent = font.getmetrics()
    # .notdef reference: glyph for U+FFFF-ish; use chr(0) box via getmask of missing char
    def ink(ch):
        img = Image.new("L", (size * 3, size * 3), 0)
        d = ImageDraw.Draw(img)
        d.text((PAD, PAD), ch, font=font, fill=255, anchor="la")
        return img.getbbox()
    notdef_box = ink("\u0378")  # unassigned codepoint -> .notdef
    glyphs = {}
    for ch in CHARSET:
        box = ink(ch)
        if box is None:
            # blank glyph (e.g. space): no ink, but it still advances
            glyphs[ch] = {"w": int(round(font.getlength(ch))), "h": 0, "xoff": 0, "yoff": 0, "rows": []}
            continue
        if notdef_box is not None and box == notdef_box:
            # same box as .notdef: verify pixel-identical before dropping
            img = Image.new("L", (size * 3, size * 3), 0)
            ImageDraw.Draw(img).text((PAD, PAD), ch, font=font, fill=255, anchor="la")
            img2 = Image.new("L", (size * 3, size * 3), 0)
            ImageDraw.Draw(img2).text((PAD, PAD), "\u0378", font=font, fill=255, anchor="la")
            if list(img.getdata()) == list(img2.getdata()):
                continue  # tofu: skip, main.ts falls back
        x0, y0, x1, y1 = box
        img = Image.new("L", (size * 3, size * 3), 0)
        ImageDraw.Draw(img).text((PAD, PAD), ch, font=font, fill=255, anchor="la")
        rows = []
        for y in range(y0, y1):
            rows.append("".join("#" if img.getpixel((x, y)) > 127 else "."
                                for x in range(x0, x1)))
        glyphs[ch] = {
            "w": int(round(font.getlength(ch))),
            "h": y1 - y0,
            "xoff": x0 - PAD,
            "yoff": y0 - (PAD + ascent),
            "rows": rows,
        }
    return {"ascent": ascent, "descent": descent, "size": size, "glyphs": glyphs}

def main():
    out = {}
    for name, (path, size) in FONTS.items():
        if not os.path.exists(path):
            print(f"MISSING FONT {path}", file=sys.stderr)
            sys.exit(1)
        out[name] = rasterize(path, size)
        print(f"{name}: {len(out[name]['glyphs'])} glyphs, ascent {out[name]['ascent']}")
    with open(os.path.join(os.path.dirname(__file__), "fonts.json"), "w") as f:
        json.dump(out, f)
    print("wrote tools/fonts.json")

if __name__ == "__main__":
    main()
