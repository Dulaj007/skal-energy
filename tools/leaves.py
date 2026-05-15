"""Leaf atlas (four strips, tip at the top) and the relief of the can's lid."""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from noise import fbm, mix, normal_map, rgb, smooth

W, H = 512, 1024
LID = 1024
LID_MM = 42.0  # the lid picture shows a square with this side


def strip():
    s, t = np.meshgrid((np.arange(W) + 0.5) / W * 2 - 1, 1 - (np.arange(H) + 0.5) / H)
    return s, t


def grain(s, t, fs, ft, seed, octaves=4):
    return fbm(np.stack([s * fs + 9, t * ft + 9, np.full_like(s, seed + 0.3)], -1), octaves, seed)


def veined(s, t, pairs, dark, light, vein, tip):
    """A leaf with a midrib and side veins that run towards the tip."""
    curve = t - 0.16 * np.abs(s) ** 0.8 + 0.01 * grain(s, t, 3, 8, 2)
    wave = np.abs(np.mod(curve * pairs, 1) - 0.5) * 2
    side = smooth(0.86, 1.0, wave) * smooth(1.02, 0.5, np.abs(s))
    mid = np.exp(-((s / 0.045) ** 2))
    net = np.abs(grain(s, t, 9, 22, 5, 3))
    color = mix(dark, light, smooth(-0.4, 0.5, grain(s, t, 2, 4, 3)) * 0.6 + 0.35 * (1 - wave) * 0.6)
    color = mix(color, vein, np.clip(side * 0.55 + mid * 0.9 + smooth(0.06, 0.0, net) * 0.16, 0, 1))
    color = mix(color, tip, smooth(0.9, 1.0, t) * 0.4)
    height = 0.05 * (1 - wave) ** 0.7 * (1 - mid) - 0.03 * mid + 0.012 * net - 0.012 * side
    return color, height


def citrus(s, t):
    return veined(s, t, 11, rgb("#1f5a1d"), rgb("#4d9231"), rgb("#a9c96a"), rgb("#8a8a3a"))


def berry(s, t):
    color, height = veined(s, t, 8, rgb("#2d6b33"), rgb("#6da24d"), rgb("#c3d99a"), rgb("#a04a3a"))
    return mix(color, rgb("#a8433c"), smooth(0.75, 1.05, np.abs(s) + 0.3 * grain(s, t, 3, 5, 9)) * 0.55), height


def crown(s, t):
    lines = np.sin(s * 34 + 1.5 * grain(s, t, 2, 3, 11)) * 0.5 + 0.5
    color = mix(rgb("#2f5f36"), rgb("#7fa05a"), smooth(-0.5, 0.6, grain(s, t, 3, 3, 12)) * 0.6 + lines * 0.3)
    color = mix(rgb("#d9dfa6"), color, smooth(0.0, 0.3, t))
    dust = smooth(0.45, 0.9, np.abs(s)) * 0.35
    color = mix(color, rgb("#b9c9a4"), dust)
    color = mix(color, rgb("#a8743a"), smooth(0.9, 1.0, t + 0.04 * grain(s, t, 4, 6, 13)))
    return color, 0.012 * lines


def scale(s, t):
    lines = np.abs(np.sin(s * 9 + 0.8 * grain(s, t, 2, 3, 21)))
    n = grain(s, t, 3, 3, 22)
    color = mix(rgb("#d3125c"), rgb("#ff5d9b"), smooth(-0.4, 0.6, n) * 0.6 + 0.25 * lines)
    green = smooth(0.38, 0.9, t + 0.22 * np.abs(s) + 0.14 * n)
    color = mix(color, rgb("#d9cf6a"), green * 0.75)
    color = mix(color, rgb("#6fae3a"), smooth(0.55, 1.0, t + 0.2 * np.abs(s) + 0.1 * n) * 0.95)
    return color, 0.018 * lines + 0.02 * n


def lid(font_file):
    """Height in mm of the flat part of the lid; the mouth points down in the picture."""
    a = ((np.arange(LID) + 0.5) / LID - 0.5) * LID_MM
    x, y = np.meshgrid(a, -a)
    r = np.hypot(x, y)

    def oval(cx, cy, rx, ry, n=2.4):
        return ((np.abs(x - cx) / rx) ** n + (np.abs(y - cy) / ry) ** n) ** (1 / n)

    height = np.zeros_like(x)
    height -= 0.55 * smooth(1.05, 0.97, oval(0, 1.5, 12.2, 17.6, 2.7))
    bead = oval(0, -9.2, 9.6, 7.6)
    height += 0.3 * np.exp(-(((bead - 1.07) * 7.5 / 0.7) ** 2))
    height -= 0.35 * np.exp(-(((bead - 0.985) * 8 / 0.22) ** 2))
    height += 0.35 * np.exp(-(((r - 18.9) / 0.5) ** 2))
    art = Image.new("L", (LID, LID))
    draw = ImageDraw.Draw(art)
    font = ImageFont.truetype(font_file, 34)
    k = LID / LID_MM
    for word, start in (("LYFT", 166), ("SKÅL", 14)):
        size = [draw.textlength(c, font) for c in word]
        radius, at = 15.6 * k, np.radians(start) + (sum(size) / 2 + 5 * (len(word) - 1)) / (15.6 * k)
        for c, w in zip(word, size, strict=True):
            mid = at - w / 2 / radius
            tile = Image.new("L", (90, 90))
            ImageDraw.Draw(tile).text((45, 45), c, 255, font, anchor="mm")
            tile = tile.rotate(np.degrees(mid) - 90, Image.BICUBIC)
            art.paste(255, (int(LID / 2 + radius * np.cos(mid) - 45), int(LID / 2 - radius * np.sin(mid) - 45)), tile)
            at -= (w + 10) / radius
    letters = np.asarray(art) / 255
    soft = sum(np.roll(letters, (i, j), (0, 1)) for i in (-1, 0, 1) for j in (-1, 0, 1)) / 9
    height += 0.22 * soft
    turn = np.arctan2(y, x)
    height += 0.004 * fbm(np.stack([r * 9, turn * 1.5, 0 * r + 0.3], -1), 3, 3)
    return height


def main(out, font_file):
    out.mkdir(parents=True, exist_ok=True)
    s, t = strip()
    parts = [f(s, t) for f in (citrus, berry, crown, scale)]
    color = np.concatenate([p[0] for p in parts], 1)
    normal = np.concatenate([normal_map(p[1], 2 / W, 4 / H, False, False, 1.0) for p in parts], 1)
    height = lid(font_file)
    step = LID_MM / LID
    for name, data in (("leaves-color", color), ("leaves-normal", normal), ("lid-normal", normal_map(height, step, step, False, False))):
        Image.fromarray((np.clip(data, 0, 1) * 255 + 0.5).astype(np.uint8)).save(out / f"{name}.png")


if __name__ == "__main__":
    main(Path(sys.argv[1]), sys.argv[2])
