"""The cut faces of the six fruits, seen from straight above.

Each face fills the square: radius 1 touches its edge. Writes <fruit>-face-color.png
and <fruit>-face-normal.png. The alpha channel of the colour says how much light the
flesh lets through, which the website uses for the glow of slices lit from behind.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

from noise import TAU, fbm, mix, normal_map, rgb, scatter, smooth

SIZE = 1024


def plane():
    a = (np.arange(SIZE) + 0.5) / SIZE * 2 - 1
    x, y = np.meshgrid(a, -a)
    return x, y


def flat_noise(x, y, freq, octaves=4, seed=0):
    return fbm(np.stack([x * freq + 40, y * freq + 40, np.full_like(x, seed + 0.4)], -1), octaves, seed)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def cells(points, p, k=2):
    d, i = cKDTree(points).query(p.reshape(-1, 2), k=k)
    return d.reshape(p.shape[:2] + (k,)), i.reshape(p.shape[:2] + (k,))


def citrus(x, y, seed, segments, skin, pith, flesh, deep, light, blood=0.0, rind=0.055):
    rng = np.random.default_rng(seed)
    wx, wy = x + 0.02 * flat_noise(x, y, 3, 3, seed), y + 0.02 * flat_noise(x, y, 3, 3, seed + 9)
    r, a = np.hypot(wx, wy), np.mod(np.arctan2(wy, wx), TAU)
    cuts = (np.arange(segments) + rng.uniform(-0.16, 0.16, segments)) * TAU / segments
    diff = np.mod(a[..., None] - cuts + np.pi, TAU) - np.pi
    order = np.argsort(np.abs(diff), axis=-1)
    first = np.take_along_axis(diff, order[..., :1], -1)[..., 0]
    left = np.where(diff >= 0, diff, 99).min(-1)
    segment = np.argmin(np.where(diff >= 0, diff, 99), -1)
    wall = r * np.abs(np.sin(np.clip(np.abs(first), 0, np.pi / 2)))
    outer = 0.862 + 0.012 * np.sin(left * segments * 0.5) + rng.uniform(-0.012, 0.012, segments)[segment]
    inner = 0.075 + rng.uniform(0, 0.035, segments)[segment]
    inside = smin(smin(wall - 0.011, outer - r, 0.075), r - inner, 0.05)
    body = smooth(0, 0.014, inside)

    # Juice sacs: long cells that point to the middle and get narrower on the way.
    count = 1500
    pts = scatter(count, seed + 1, (1.0, 1.0), 12) * [3.2, TAU]
    lr = -np.log(np.maximum(r, 0.03))
    bend = 0.055 * flat_noise(x, y, 5, 3, seed + 3)
    p = np.stack([lr / 0.2, (a + bend) / 0.052], -1)
    grid = np.concatenate([pts + [0, s] for s in (-TAU, 0, TAU)]) / [0.2, 0.052]
    d, i = cells(grid, p)
    own = i[..., 0] % count
    gap = d[..., 1] - d[..., 0]
    sac = smooth(0, 0.42, gap)
    tone = rng.uniform(-1, 1, count)[own]
    color = mix(flesh, light, smooth(0.2, 1.0, tone) * 0.6)
    color = mix(color, deep, smooth(0.0, 1.0, -tone) * 0.45)
    if blood:
        stain = smooth(0.25, 0.75, 0.5 + 0.9 * flat_noise(x, y, 2.6, 4, seed + 5) + 0.35 * (r - 0.5) + 0.16 * tone + rng.uniform(-0.22, 0.22, segments)[segment])
        color = mix(color, deep, stain * blood)
        color = mix(color, rgb("#5c0718"), smooth(0.55, 1, stain) * blood * 0.75)
    streak = np.exp(-(((d[..., 0] - 0.25) / 0.2) ** 2)) * sac
    color = mix(color, light, streak * 0.24)
    color = mix(mix(light, pith, 0.45), color, 0.42 + 0.58 * sac)
    color = mix(color, pith, smooth(0.035, 0.0, inside) * 0.45)
    fibre = flat_noise(x, y, 26, 3, seed + 6)
    white = mix(pith, mix(pith, flesh, 0.35), smooth(-0.3, 0.6, fibre) * 0.4)
    color = mix(white, color, body)
    edge = 1 - rind + 0.006 * flat_noise(x, y, 14, 2, seed + 7)
    rr = np.hypot(x, y)
    peel = smooth(edge - 0.012, edge + 0.01, rr)
    color = mix(color, mix(skin, rgb("#ffffff"), smooth(1.0, edge, rr) * 0.18), peel)
    height = 0.03 * np.sqrt(sac) * body - 0.012 * (1 - body) * smooth(0.95, 0.8, r) + 0.004 * fibre * (1 - body)
    glow = body * (0.62 + 0.38 * sac) + (1 - body) * 0.32 * smooth(1.0, 0.85, r)
    return color, height, glow * (1 - peel * 0.8), 0.9


def blood_orange(x, y):
    return citrus(x, y, 3, 11, rgb("#ec5a14"), rgb("#ffe3c0"), rgb("#e8371a"), rgb("#a3101d"), rgb("#ff8a3a"), blood=0.95)


def lime(x, y):
    return citrus(x, y, 7, 10, rgb("#3f8a1c"), rgb("#f2f8cf"), rgb("#b9db56"), rgb("#8abf33"), rgb("#e4f49a"), rind=0.05)


def pineapple(x, y):
    r, a = np.hypot(x, y), np.mod(np.arctan2(y, x), TAU)
    lobes = 13
    outline = 0.955 + 0.035 * np.abs(np.cos(a * lobes / 2)) ** 0.6 + 0.01 * flat_noise(x, y, 6, 2, 1)
    pts = scatter(1900, 5, rounds=10) * [3.2, TAU]
    lr = -np.log(np.maximum(r, 0.03))
    wob = 0.05 * flat_noise(x, y, 4, 4, 6)
    p = np.stack([lr / 0.42, (a + wob) / 0.034], -1)
    grid = np.concatenate([pts + [0, s] for s in (-TAU, 0, TAU)]) / [0.42, 0.034]
    d, i = cells(grid, p)
    gap = smooth(0, 0.6, d[..., 1] - d[..., 0])
    tone = np.random.default_rng(6).uniform(-1, 1, 1900)[i[..., 0] % 1900]
    soft = flat_noise(x, y, 4, 5, 8)
    color = mix(rgb("#f9c62f"), rgb("#ffe27a"), smooth(-0.6, 1, tone + 1.4 * soft))
    color = mix(rgb("#fff0ae"), color, 0.35 + 0.65 * gap)
    # Two rings of little chambers where the flowers sat.
    dark = np.zeros_like(r)
    for ring, (radius, n, size) in enumerate(((0.72, 13, 0.042), (0.86, 13, 0.034))):
        ang = (np.arange(n) + ring / 2) * TAU / n + 0.05 * np.random.default_rng(ring).normal(size=n)
        for t in ang:
            dx, dy = x - radius * np.cos(t), y - radius * np.sin(t)
            along, across = dx * np.cos(t) + dy * np.sin(t), -dx * np.sin(t) + dy * np.cos(t)
            q = np.sqrt((along / (size * 1.7)) ** 2 + (across / (size * 0.62)) ** 2) + 0.12 * soft
            dark = np.maximum(dark, smooth(1.15, 0.5, q) * (0.6 if ring else 0.85))
    color = mix(color, rgb("#c97f12"), dark * 0.75)
    core = smooth(0.235, 0.19, r + 0.012 * soft)
    ring = np.exp(-(((r - 0.215) / 0.012) ** 2))
    fibre, _ = cells(scatter(700, 9, rounds=10) * 0.5 - 0.25, np.stack([x, y], -1))
    color = mix(color, mix(rgb("#ffeeb0"), rgb("#f3d673"), smooth(0.004, 0.0, fibre[..., 0])), core * 0.85)
    color = mix(color, rgb("#e0a21f"), ring * 0.45)
    peel = smooth(outline - 0.075, outline - 0.045, r)
    color = mix(color, mix(rgb("#f5dc83"), rgb("#8a6a16"), smooth(outline - 0.055, outline - 0.01, r)), peel)
    height = 0.012 * gap * (1 - core) - 0.05 * dark + 0.006 * core * smooth(0.012, 0.0, fibre[..., 0]) + 0.012 * soft - 0.01 * ring
    return color, height, (0.8 - 0.5 * dark) * (1 - peel * 0.8), 0.8


def blueberry(x, y):
    r, a = np.hypot(x, y), np.mod(np.arctan2(y, x), TAU)
    soft = flat_noise(x, y, 3.2, 5, 2)
    fine = flat_noise(x, y, 17, 4, 3)
    flesh = mix(rgb("#dfe6c0"), rgb("#bccb9a"), smooth(-0.4, 0.6, soft + 0.4 * fine))
    # Colour runs out of the skin into the flesh when a berry is cut.
    bleed = smooth(0.42, 1.0, r + 0.2 * soft + 0.07 * fine + 0.05 * np.sin(a * 5 + 3 * soft))
    color = mix(flesh, rgb("#a63a86"), bleed**1.6 * 0.95)
    color = mix(color, rgb("#4b1a72"), smooth(0.78, 0.97, r + 0.06 * soft))
    # Five chambers around the middle, with small brown seeds along them.
    petal = np.abs(np.cos(2.5 * a + 0.4 * soft))
    chamber = np.exp(-(((r - 0.30 - 0.13 * petal) / 0.05) ** 2))
    color = mix(color, rgb("#8d5c9a"), chamber * 0.42)
    veins = np.exp(-((np.sin(a * 5 + soft) / 0.12) ** 2)) * smooth(0.12, 0.3, r) * smooth(0.8, 0.5, r)
    color = mix(color, rgb("#f1f2dc"), veins * 0.3)
    rng = np.random.default_rng(4)
    height = 0.02 * soft + 0.008 * fine - 0.02 * chamber
    for k in range(46):
        t = rng.uniform(0, TAU)
        radius = 0.27 + 0.16 * abs(np.cos(2.5 * t)) + rng.normal() * 0.035
        cx, cy, turn = radius * np.cos(t), radius * np.sin(t), rng.uniform(0, 3.14)
        dx, dy = x - cx, y - cy
        q = np.hypot((dx * np.cos(turn) + dy * np.sin(turn)) / rng.uniform(0.02, 0.028), (dy * np.cos(turn) - dx * np.sin(turn)) / 0.014)
        seed = smooth(1.1, 0.8, q)
        color = mix(color, mix(rgb("#c98a48"), rgb("#7a4520"), smooth(0.2, 1, q)), seed)
        height = height + 0.018 * np.sqrt(np.clip(1 - q**2, 0, 1))
    peel = smooth(0.962, 0.985, r)
    return mix(color, rgb("#2b2f86"), peel), height, (0.85 - 0.35 * bleed) * (1 - peel), 0.75


def passion_fruit(x, y):
    r, a = np.hypot(x, y), np.mod(np.arctan2(y, x), TAU)
    soft = flat_noise(x, y, 4, 4, 2)
    fine = flat_noise(x, y, 22, 3, 3)
    hollow = 0.775 + 0.02 * soft + 0.012 * np.sin(a * 3 + 1)
    white = mix(rgb("#fbe9e4"), rgb("#f3c9cf"), smooth(-0.3, 0.6, fine) * 0.5 + 0.4 * smooth(0.8, 0.96, r))
    count = 74
    pts = scatter(count, 6, rounds=30) * 1.72 - 0.86
    wx, wy = x + 0.03 * soft, y + 0.03 * flat_noise(x, y, 4, 3, 8)
    d, i = cells(pts, np.stack([wx, wy], -1), 3)
    gap = d[..., 1] - d[..., 0]
    sac = smooth(0, 0.085, gap)
    dome = np.sqrt(np.clip(1 - (d[..., 0] / 0.125) ** 2, 0, 1))
    rng = np.random.default_rng(7)
    tone = rng.uniform(-1, 1, count)[i[..., 0]]
    color = mix(rgb("#f79a06"), rgb("#ffc62b"), smooth(-0.8, 1, tone + soft))
    color = mix(color, rgb("#ffe27a"), smooth(0.2, 0.75, dome) * 0.35)
    color = mix(rgb("#c65a02"), color, 0.2 + 0.8 * sac)
    turn = rng.uniform(0, 3.14, count)[i[..., 0]]
    off = rng.uniform(-0.018, 0.018, (count, 2))[i[..., 0]]
    dx, dy = wx - pts[i[..., 0], 0] - off[..., 0], wy - pts[i[..., 0], 1] - off[..., 1]
    q = np.hypot((dx * np.cos(turn) + dy * np.sin(turn)) / 0.058, (dy * np.cos(turn) - dx * np.sin(turn)) / 0.036)
    seed = smooth(1.12, 0.86, q)
    halo = smooth(1.9, 1.0, q)
    color = mix(color, rgb("#8f4a05"), halo * 0.55)
    color = mix(color, mix(rgb("#3a2a1c"), rgb("#0f0b0a"), smooth(0.0, 0.9, q)), seed * 0.95)
    pulp = smooth(hollow + 0.008, hollow - 0.012, r)
    shade = np.exp(-(((r - hollow) / 0.03) ** 2))
    color = mix(white, color, pulp)
    color = mix(color, rgb("#d9786a"), shade * 0.45)
    peel = smooth(0.945, 0.965, r + 0.006 * soft)
    color = mix(color, rgb("#4a1440"), peel)
    height = np.where(pulp > 0.5, 0.075 * dome * sac - 0.05, 0) * 0.9 + 0.004 * fine * (1 - pulp)
    glow = pulp * (0.95 * (1 - seed) * (0.5 + 0.5 * sac)) + (1 - pulp) * 0.3
    return color, height, glow * (1 - peel), 0.75


def dragon_fruit(x, y):
    r = np.hypot(x, y)
    soft = flat_noise(x, y, 3, 5, 2)
    fine = flat_noise(x, y, 20, 4, 3)
    color = mix(rgb("#fdfbf8"), rgb("#e9e4e2"), smooth(-0.2, 0.6, soft + 0.35 * fine) * 0.75)
    color = mix(color, rgb("#ffb3d2"), smooth(0.80, 0.93, r + 0.02 * soft) * 0.8)
    pts = scatter(1150, 5, rounds=5) * 2 - 1
    rng = np.random.default_rng(6)
    keep = np.hypot(*pts.T) < rng.uniform(0.80, 0.885, len(pts))
    pts = pts[keep & (rng.random(len(pts)) > 0.12)]
    d, i = cells(pts, np.stack([x, y], -1))
    own = i[..., 0]
    turn = rng.uniform(0, TAU, len(pts))[own]
    size = rng.uniform(0.0115, 0.0165, len(pts))[own]
    depth = rng.random(len(pts))[own]
    dx, dy = x - pts[own, 0], y - pts[own, 1]
    along, across = dx * np.cos(turn) + dy * np.sin(turn), dy * np.cos(turn) - dx * np.sin(turn)
    # Teardrops: one end of a seed is pointed.
    q = np.hypot(along / (size * 1.35), across / (size * np.clip(0.95 - 0.35 * along / size, 0.4, 1.3)))
    seed = smooth(1.15, 0.85, q)
    color = mix(color, rgb("#a59ea0"), smooth(2.3, 1.0, q) * 0.55)
    color = mix(color, mix(rgb("#15100f"), rgb("#6d6564"), smooth(0.6, 1.0, depth) * 0.8), seed)
    peel = smooth(0.915, 0.94, r + 0.008 * soft)
    color = mix(color, mix(rgb("#ff5fa2"), rgb("#d81463"), smooth(0.94, 0.99, r)), peel)
    height = 0.012 * soft + 0.006 * fine + 0.012 * np.sqrt(np.clip(1 - q**2, 0, 1)) - 0.008 * np.exp(-(((q - 1.3) / 0.3) ** 2))
    return color, height, (0.75 - 0.6 * seed) * (1 - 0.6 * peel), 0.6


FACES = {
    "blood-orange": blood_orange,
    "pineapple": pineapple,
    "lime": lime,
    "blueberry": blueberry,
    "passion-fruit": passion_fruit,
    "dragon-fruit": dragon_fruit,
}


def main(out, only):
    out.mkdir(parents=True, exist_ok=True)
    x, y = plane()
    for name, face in FACES.items():
        if only and name not in only:
            continue
        color, height, glow, strength = face(x, y)
        normal = normal_map(height, 2 / SIZE, 2 / SIZE, False, False, strength)
        rgba = np.concatenate([color, glow[..., None]], -1)
        Image.fromarray((np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8)).save(out / f"{name}-face-color.png")
        Image.fromarray((normal * 255 + 0.5).astype(np.uint8)).save(out / f"{name}-face-normal.png")
        if name == "passion-fruit":
            np.save(out / "passion-fruit-height.npy", height[::8, ::8])
        print(name, "done")


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "out/faces"), sys.argv[2:])
