"""The embossed skins of the six cans.

Every skin is a square tile that covers a quarter of the can's circumference. Lengths
are in millimetres, so the relief has the same depth as a real embossing.
Writes <flavour>-color.png and <flavour>-normal.png.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

from noise import mix, normal_map, rgb, scatter, smooth, tile_noise, tile_points

SIDE = 41.63  # mm, a quarter of the circumference of a 53 mm can
SIZE = 1024


def near(points, x, y, k=1, box=SIDE):
    d, i = cKDTree(points, boxsize=box).query(np.stack([x, y], -1).reshape(-1, 2), k=k)
    shape = x.shape + ((k,) if k > 1 else ())
    return d.reshape(shape), i.reshape(shape)


def around(x, y, points, index):
    """Offset from a point to the pixel, the short way around the tile."""
    dx, dy = x - points[index, 0], y - points[index, 1]
    return dx - np.round(dx / SIDE) * SIDE, dy - np.round(dy / SIDE) * SIDE


def blood_orange(x, y):
    pores = scatter(900, 1) * SIDE
    rng = np.random.default_rng(2)
    d, i = near(pores, x, y, 2)
    size = rng.uniform(0.3, 0.52, 900)[i[..., 0]]
    pit = np.exp(-((d[..., 0] / size) ** 2))
    wave = tile_noise(x / SIDE, y / SIDE, 5, 4, 3)
    height = -0.19 * pit + 0.16 * wave + 0.02 * tile_noise(x / SIDE, y / SIDE, 48, 2, 4)
    blush = smooth(-0.12, 0.42, tile_noise(x / SIDE, y / SIDE, 3, 4, 5))
    color = mix(rgb("#f4661a"), rgb("#cf2f12"), blush * 0.8)
    color = mix(color, rgb("#ff9440"), smooth(0.35, 0.95, 1 - pit) * smooth(0.5, 1.1, d[..., 0]) * 0.35)
    return height, mix(color, rgb("#a92508"), pit * 0.55)


def lime(x, y):
    pores = scatter(1700, 11) * SIDE
    d, i = near(pores, x, y)
    size = np.random.default_rng(12).uniform(0.2, 0.36, 1700)[i]
    pit = np.exp(-((d / size) ** 2))
    ridge = tile_noise(x / SIDE, y / SIDE * 0.999, 6, 3, 13)
    height = -0.11 * pit + 0.22 * ridge
    patch = smooth(-0.3, 0.4, tile_noise(x / SIDE, y / SIDE, 4, 5, 14))
    color = mix(rgb("#3f8f1f"), rgb("#6db52a"), patch)
    fleck = smooth(0.55, 0.8, np.random.default_rng(15).random(1700)[i]) * np.exp(-((d / 0.42) ** 2))
    return height, mix(mix(color, rgb("#2c6f14"), pit * 0.5), rgb("#b5dd62"), fleck * 0.55)


def pineapple(x, y):
    cols, rows = 4, 4
    pts = np.array([[(c + (r % 2) / 2) / cols, r / rows] for r in range(rows) for c in range(cols)]) * SIDE
    warp = 0.55 * tile_noise(x / SIDE, y / SIDE, 6, 3, 21)
    xx, yy = np.mod(x + warp, SIDE), np.mod(y + 0.55 * tile_noise(x / SIDE, y / SIDE, 6, 3, 22), SIDE)
    # Diamonds: the distance to a centre measured with |x| + |y|.
    best = np.full(x.shape, 9.0)
    second = np.full(x.shape, 9.0)
    bx = np.zeros_like(x)
    by = np.zeros_like(x)
    who = np.zeros(x.shape, int)
    w, h = SIDE / cols, SIDE / rows
    for k, (px, py) in enumerate(pts):
        dx = xx - px
        dy = yy - py
        dx -= np.round(dx / SIDE) * SIDE
        dy -= np.round(dy / SIDE) * SIDE
        d = (np.abs(dx) / (w / 2) + np.abs(dy) / h) * 1.0
        d = np.sqrt((np.abs(dx) / (w / 2)) ** 2.4 + (np.abs(dy) / (h * 0.86)) ** 2.4) * 0.35 + d * 0.65
        closer = d < best
        second = np.where(closer, best, np.minimum(second, d))
        bx, by = np.where(closer, dx, bx), np.where(closer, dy, by)
        who = np.where(closer, k, who)
        best = np.where(closer, d, best)
    edge = smooth(0, 0.34, second - best)
    angle = np.arctan2(by, bx)
    radius = np.hypot(bx, by * 0.9)
    fine = tile_noise(x / SIDE, y / SIDE, 40, 3, 23)
    crease = np.sin(angle * 22 + 3 * fine) * smooth(1.2, 3.5, radius) * edge
    # The dry, pointed bract in the middle of every eye (up is -y in the image).
    along = (by + 2.6) / 4.6
    bract = smooth(0.0, 0.16, along) * smooth(1.0, 0.7, along) * smooth(1.0, 0.72, np.abs(bx) / (0.25 + 2.1 * np.clip(along, 0, 1) ** 0.8))
    height = 1.15 * np.sqrt(edge) - 0.3 * np.exp(-((radius / 2.4) ** 2)) + 0.05 * crease + 0.55 * bract * (1.1 - along * 0.7) + 0.05 * fine
    tone = np.random.default_rng(24).uniform(-1, 1, len(pts))[who]
    color = mix(rgb("#e8a817"), rgb("#c9cb3a"), smooth(-0.9, 1.6, tone + 1.5 * fine))
    color = mix(rgb("#7a4a0d"), color, smooth(0.02, 0.75, edge))
    color = mix(color, rgb("#ffd04a"), smooth(1.8, 3.4, radius) * edge * 0.4)
    color = mix(color, rgb("#9a5a1c"), np.exp(-((radius / 2.7) ** 2)) * 0.7)
    return height, mix(color, mix(rgb("#8f5a22"), rgb("#f0cf8c"), smooth(0.9, 0.1, along)), bract * 0.9)


def blueberry(x, y):
    count = 26
    pts = scatter(count, 31, rounds=60) * SIDE
    rng = np.random.default_rng(32)
    size = rng.uniform(4.6, 5.7, count)
    top = np.full(x.shape, -9.0)
    who = np.zeros(x.shape, int)
    for k in range(count):
        dx, dy = around(x, y, pts, np.full(x.shape, k))
        lift = rng.uniform(-0.5, 0.5)
        d = np.sqrt(np.maximum(size[k] ** 2 - dx**2 - dy**2, 0)) - size[k] + 0.9 * lift
        d = np.where(dx**2 + dy**2 < size[k] ** 2, d, -9)
        closer = d > top
        top, who = np.where(closer, d, top), np.where(closer, k, who)
    floor = -3.4
    hit = top > floor
    height = np.where(hit, top, floor) * 0.52
    dx, dy = around(x, y, pts, who)
    # Crown: a star with five points, looking in a different direction on every berry.
    off = rng.uniform(-0.42, 0.42, (count, 2)) * size[:, None]
    cx, cy = dx - off[who, 0], dy - off[who, 1]
    turn = rng.uniform(0, 6.28, count)[who]
    r = np.hypot(cx, cy)
    star = 1.35 + 0.62 * np.abs(np.cos(2.5 * (np.arctan2(cy, cx) + turn))) ** 0.7
    rim = np.exp(-(((r - star) / 0.3) ** 2))
    hole = smooth(star, star - 0.45, r)
    height = height + np.where(hit, 0.34 * rim - 0.42 * hole, 0)
    bloom = smooth(-0.35, 0.45, tile_noise(x / SIDE, y / SIDE, 7, 5, 33) + 0.08 * rng.uniform(-3, 3, count)[who])
    color = mix(rgb("#26358c"), rgb("#6c84d6"), bloom * 0.8)
    color = mix(color, rgb("#141b57"), smooth(-1.4, -3.2, top))
    color = mix(color, rgb("#101542"), np.where(hit, hole * 0.85, 0))
    return height, mix(color, rgb("#8fa3e6"), np.where(hit, rim * 0.35, 0))


def passion_fruit(x, y):
    u, v = x / SIDE, y / SIDE
    wx = np.mod(x + 1.6 * tile_noise(u, v, 5, 3, 41), SIDE)
    wy = np.mod(y + 1.6 * tile_noise(u, v, 5, 3, 42), SIDE)
    pts = scatter(95, 43, rounds=6) * SIDE
    d, _ = near(pts, wx, wy, 2)
    gap = d[..., 1] - d[..., 0]
    small, _ = near(scatter(420, 44, rounds=5) * SIDE, wx, wy, 2)
    fold = smooth(0, 1.5, gap)
    crumple = smooth(0, 0.8, small[..., 1] - small[..., 0])
    height = 0.62 * np.sqrt(fold) + 0.16 * crumple + 0.3 * tile_noise(u, v, 6, 4, 45)
    dust = smooth(-0.1, 0.5, tile_noise(u, v, 5, 5, 46))
    color = mix(rgb("#571a4c"), rgb("#8a2f70"), dust * 0.75 + 0.2 * crumple)
    color = mix(rgb("#2a0a28"), color, 0.25 + 0.75 * fold)
    spots, i = near(scatter(260, 47) * SIDE, x, y)
    speck = np.exp(-((spots / 0.26) ** 2)) * (np.random.default_rng(48).random(260)[i] > 0.4)
    return height - 0.05 * speck, mix(color, rgb("#d08bb4"), speck * 0.6)


def dragon_fruit(x, y):
    cols, rows = 3, 4
    w, h = SIDE / cols, SIDE / rows
    top = np.full(x.shape, -9.0)
    best = np.zeros(x.shape)
    side = np.zeros(x.shape)
    rng = np.random.default_rng(51)
    fine = tile_noise(x / SIDE, y / SIDE, 9, 4, 52)
    # Like tiles on a roof, but growing upwards: lower scales lie over higher ones.
    for r in range(rows):
        for c in range(cols):
            px, py = (c + (r % 2) / 2) * w + rng.uniform(-0.5, 0.5), (r + 1) * h + rng.uniform(-0.6, 0.6)
            bend = rng.uniform(-0.9, 0.9)
            for turn in (-1, 0, 1, 2):
                dy = py + (turn - 0) * SIDE - y
                t = dy / (h * 2.05)
                dx = x - px - bend * np.clip(t, 0, 1) ** 2 * 1.8
                dx -= np.round(dx / SIDE) * SIDE
                q01 = np.clip(t, 0, 1)
                half = w * 0.64 * (1 - q01**1.45) ** 0.8 * smooth(-0.35, 0.3, t) + 0.02
                inside = (t > 0) & (t < 1) & (np.abs(dx) < half)
                q = np.clip(np.abs(dx) / half, 0, 1)
                veins = np.abs(np.sin((dx / half) * 7.5)) ** 0.5 * (1 - q) * 0.07
                z = 1.9 * q01**1.1 + 0.75 * (1 - q**2.6) * smooth(0, 0.3, t) - 0.3 * np.exp(-((dx / 0.5) ** 2)) * (1 - q01) + veins
                z = np.where(inside, z, -9)
                closer = z > top
                top = np.where(closer, z, top)
                best = np.where(closer, t, best)
                side = np.where(closer, q, side)
    height = np.maximum(top, 0) * 0.8 + 0.08 * fine
    color = mix(rgb("#d8125f"), rgb("#f7418a"), smooth(-0.4, 0.5, fine) * 0.6 + 0.4 * (1 - side))
    color = mix(color, rgb("#9c0a4a"), smooth(0.42, 0.0, best) * 0.75)
    color = mix(color, rgb("#ff8dbb"), smooth(0.8, 1.0, side) * smooth(0.2, 0.5, best) * 0.35)
    tip = smooth(0.42, 0.95, best + 0.12 * fine + 0.12 * (side - 0.5))
    color = mix(color, rgb("#b9d14a"), tip * 0.85)
    return height, mix(color, rgb("#4f9a33"), smooth(0.8, 1.0, best) * 0.7)


SKINS = {
    "blood-orange": blood_orange,
    "pineapple": pineapple,
    "lime": lime,
    "blueberry": blueberry,
    "passion-fruit": passion_fruit,
    "dragon-fruit": dragon_fruit,
}


def main(out, only):
    out.mkdir(parents=True, exist_ok=True)
    x, y = tile_points(SIZE)
    for name, skin in SKINS.items():
        if only and name not in only:
            continue
        height, color = skin(x * SIDE, y * SIDE)
        step = SIDE / SIZE
        normal = normal_map(height, step, step)
        for kind, data in (("color", color), ("normal", normal)):
            Image.fromarray((np.clip(data, 0, 1) * 255 + 0.5).astype(np.uint8)).save(out / f"{name}-{kind}.png")
        print(f"{name}: relief {np.ptp(height):.2f} mm")


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "out/skins"), sys.argv[2:])
