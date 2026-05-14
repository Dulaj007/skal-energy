"""Shapes and skins of the whole fruits.

Everything is computed on the unit sphere and not on a flat picture, so pores and
scales keep their size at the poles. For every fruit this writes a colour, a normal map
(both equirectangular) and <fruit>.npz with the vertices that models.py turns into a mesh.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

from noise import TAU, fbm, mix, rgb, smooth

GOLDEN = np.pi * (3 - np.sqrt(5))


def sphere(width, height, closed=False):
    """Directions of an equirectangular picture; row 0 is the top (stem) of the fruit."""
    if closed:
        u, v = np.linspace(0, 1, width + 1), np.linspace(0, 1, height + 1)
    else:
        u, v = (np.arange(width) + 0.5) / width, (np.arange(height) + 0.5) / height
    u, v = np.meshgrid(u, v)
    a, p = u * TAU, v * np.pi
    return np.stack([np.sin(p) * np.cos(a), np.cos(p), -np.sin(p) * np.sin(a)], -1), a, p


def dots(count, seed, jitter=0.55):
    """Points spread evenly over the sphere, a little out of order."""
    i = np.arange(count) + 0.5
    y = 1 - 2 * i / count
    a = i * GOLDEN
    s = np.sqrt(1 - y * y)
    pts = np.stack([s * np.cos(a), y, s * np.sin(a)], -1)
    pts += np.random.default_rng(seed).normal(size=pts.shape) * jitter / np.sqrt(count)
    return pts / np.linalg.norm(pts, axis=1, keepdims=True)


def near(points, d, k=2):
    dist, i = cKDTree(points).query(d.reshape(-1, 3), k=k)
    return dist.reshape(d.shape[:2] + (k,)), i.reshape(d.shape[:2] + (k,))


# Every fruit is a function: directions -> radius of the mesh, fine relief, colour.


def pored(d, p, seed, count, size, depth, colors, blush, fleck=0.0):
    pts = dots(count, seed)
    dist, i = near(pts, d)
    s = np.random.default_rng(seed).uniform(0.7, 1.25, count)[i[..., 0]] * size
    pit = np.exp(-((dist[..., 0] / s) ** 2))
    wave = fbm(d * 7, 4, seed)
    patch = smooth(-0.25, 0.4, fbm(d * 1.6 + 5, 5, seed + 1) + blush)
    color = mix(colors[0], colors[1], patch)
    color = mix(color, colors[2], pit * 0.5)
    if fleck:
        on = np.random.default_rng(seed + 2).random(count)[i[..., 0]] > 0.72
        color = mix(color, colors[3], np.exp(-((dist[..., 0] / (s * 1.3)) ** 2)) * on * fleck)
    return -depth * pit + depth * 0.7 * wave, color


def button(d, a, p, color, relief, radius, tone, points=5):
    """The dry star where the stem was."""
    star = radius * (0.72 + 0.28 * np.abs(np.cos(points / 2 * a)) ** 0.7)
    on = smooth(star * 1.12, star * 0.9, p)
    mark = np.exp(-(((p - star * 1.05) / (radius * 0.22)) ** 2))
    core = smooth(radius * 0.36, radius * 0.22, p)
    rough = fbm(d * 60, 3, 77)
    color = mix(color, mix(tone, rgb("#c9b57c"), core * 0.8 + 0.25 * rough), on)
    relief = relief * (1 - on) + on * (0.012 + 0.01 * rough - 0.014 * core) - 0.012 * mark
    return color, relief


def blood_orange(d, a, p):
    radius = 1 - 0.055 * np.cos(p) ** 2 - 0.05 * np.exp(-((p / 0.2) ** 2)) - 0.02 * np.exp(-(((np.pi - p) / 0.12) ** 2))
    radius = radius + 0.012 * fbm(d * 1.4, 3, 4) + 0.007 * np.cos(a * 9) * np.exp(-(((p - 0.24) / 0.16) ** 2))
    relief, color = pored(d, p, 3, 5200, 0.0155, 0.0075, [rgb("#f5721c"), rgb("#c62d10"), rgb("#8f2406")], 0.02)
    color = mix(color, rgb("#ffa24a"), smooth(0.35, 0.05, p) * 0.4)
    color, relief = button(d, a, p, color, relief, 0.085, rgb("#6d7a34"))
    return radius, relief, color


def lime(d, a, p):
    q = np.pi - p
    radius = 1 / np.sqrt((np.sin(p) / 0.86) ** 2 + (np.cos(p) / 1.0) ** 2)
    radius = radius + 0.1 * np.exp(-((q / 0.2) ** 2)) - 0.03 * np.exp(-(((q - 0.42) / 0.16) ** 2)) + 0.03 * np.exp(-((p / 0.2) ** 2))
    radius = radius + 0.014 * fbm(d * 1.7, 3, 14) + 0.006 * np.cos(a * 8 + 2 * fbm(d, 2, 3)) * np.sin(p)
    relief, color = pored(d, p, 13, 7000, 0.0115, 0.0055, [rgb("#3c8a1c"), rgb("#79b92f"), rgb("#245f10"), rgb("#cbe67a")], -0.02, 0.4)
    color = mix(color, rgb("#a6c94a"), smooth(0.45, 0.05, q) * 0.6)
    color, relief = button(d, a, p, color, relief, 0.075, rgb("#8c9a4c"))
    return radius, relief, color


def passion_fruit(d, a, p):
    radius = 1 + 0.05 * np.cos(p) ** 2 + 0.018 * fbm(d * 1.6, 3, 24) - 0.03 * np.exp(-((p / 0.16) ** 2))
    warp = d + 0.035 * np.stack([fbm(d * 5 + k, 3, 30 + k) for k in (0, 7, 13)], -1)
    dist, _ = near(dots(260, 25, 1.5), warp)
    fold = smooth(0, 0.05, dist[..., 1] - dist[..., 0])
    dent = fbm(d * 4, 4, 26)
    relief = 0.0045 * np.sqrt(fold) + 0.022 * dent + 0.001 * fbm(d * 40, 3, 27)
    color = mix(rgb("#3f0f38"), rgb("#7a2a63"), smooth(-0.35, 0.5, fbm(d * 2.2, 5, 28)))
    color = mix(color, rgb("#2a0826"), (1 - fold) * 0.22 + 0.3 * smooth(0.0, -0.4, dent))
    pts = dots(1500, 29, 1.4)
    dist, i = near(pts, d)
    on = np.random.default_rng(9).random(1500)[i[..., 0]] > 0.45
    color = mix(color, rgb("#c98db0"), np.exp(-((dist[..., 0] / 0.0085) ** 2)) * on * 0.8)
    color, relief = button(d, a, p, color, relief, 0.1, rgb("#8b7a42"))
    return radius, relief, color


def blueberry(d, a, p):
    star = np.abs(np.cos(2.5 * a)) ** 0.75
    rim = 0.33 + 0.05 * star
    lip = np.exp(-(((p - rim) / 0.055) ** 2))
    radius = 1 - 0.09 * np.cos(p) ** 2 + (0.06 + 0.1 * star) * lip
    hole = smooth(rim - 0.01, rim - 0.13, p)
    radius = radius - 0.17 * hole - 0.05 * np.exp(-(((np.pi - p) / 0.14) ** 2))
    relief = 0.002 * fbm(d * 26, 3, 41) + 0.006 * fbm(d * 3, 3, 42)
    dust = smooth(-0.4, 0.45, fbm(d * 2.3, 5, 43) + 0.25 * fbm(d * 14, 3, 44))
    color = mix(rgb("#1d2870"), rgb("#7f95dc"), dust * 0.78)
    color = mix(color, rgb("#3c2f6e"), lip * 0.6)
    color = mix(color, mix(rgb("#141437"), rgb("#4a3a5e"), smooth(0.12, 0.0, p)), hole)
    scar = np.exp(-(((np.pi - p) / 0.09) ** 2))
    return radius, relief, mix(color, rgb("#a9925f"), scar)


def pineapple(d, a, p):
    # The mesh is made in stretch(): this is the skin over a body that is taller than wide.
    count = 170
    i = np.arange(count) + 0.5
    y = 1 - 2 * i / count
    ang = i * GOLDEN
    pts = np.stack([1.0 * np.cos(ang), 1.75 * y, 1.0 * np.sin(ang)], -1)
    yy = d[..., 1]
    s = np.maximum(np.sqrt(1 - yy**2), 1e-6)
    q = np.stack([d[..., 0] / s, 1.75 * yy, d[..., 2] / s], -1)
    dist, idx = near(pts, q)
    own = pts[idx[..., 0]]
    gap = dist[..., 1] - dist[..., 0]
    edge = smooth(0, 0.075, gap)
    across = -(q[..., 0] * own[..., 2] - q[..., 2] * own[..., 0])
    up = q[..., 1] - own[..., 1]
    r = np.hypot(across, up)
    fine = fbm(d * 26, 4, 52)
    crease = np.sin(np.arctan2(up, across) * 18 + 3 * fine) * smooth(0.04, 0.12, r) * edge
    t = (up + 0.055) / 0.135
    bract = smooth(0, 0.14, t) * smooth(1.0, 0.72, t) * smooth(1, 0.7, np.abs(across) / (0.008 + 0.06 * np.clip(1 - t, 0, 1) ** 0.8))
    end = smooth(0.0, 0.3, p) * smooth(0, 0.3, np.pi - p)
    radius = 0.90 + (0.062 * np.sqrt(edge) - 0.016 * np.exp(-((r / 0.045) ** 2))) * end
    relief = 0.0045 * crease + 0.026 * bract * (0.4 + t * 0.7) + 0.004 * fine
    tone = np.random.default_rng(53).uniform(-1, 1, count)[idx[..., 0]]
    ripe = smooth(-0.9, 0.9, -yy + 0.5 * tone + 0.6 * fine)
    color = mix(rgb("#96a02c"), rgb("#efab1c"), ripe)
    color = mix(color, rgb("#a85a14"), np.exp(-((r / 0.075) ** 2)) * 0.75)
    color = mix(rgb("#4c310c"), color, smooth(0.0, 0.85, edge))
    color = mix(color, mix(rgb("#f0d9a0"), rgb("#9a6a34"), smooth(0.2, 0.9, t)), bract * 0.9)
    return radius, relief, color


def dragon_fruit(d, a, p):
    radius = 0.92 + 0.02 * fbm(d * 1.5, 3, 61) + 0.012 * np.cos(a * 6 + p * 2) * np.sin(p)
    fine = fbm(d * 8, 5, 62)
    relief = 0.011 * fine + 0.006 * fbm(d * [16, 4, 16], 4, 64)
    color = mix(rgb("#c90d57"), rgb("#ff5597"), smooth(-0.45, 0.5, fbm(d * 1.8, 4, 63) + 0.5 * fine))
    return radius, relief, mix(color, rgb("#ffb0c9"), smooth(0.35, 0.65, fine) * 0.35)


# name: function, size of the texture, vertices around and along, stretch along the stem
FRUITS = {
    "blood-orange": (blood_orange, 2048, (72, 48), 1.0),
    "lime": (lime, 2048, (64, 48), 1.16),
    "passion-fruit": (passion_fruit, 1024, (64, 44), 1.02),
    "blueberry": (blueberry, 1024, (50, 40), 0.9),
    "pineapple": (pineapple, 2048, (150, 110), 1.42),
    "dragon-fruit": (dragon_fruit, 1024, (64, 48), 1.28),
}


def main(out, only):
    out.mkdir(parents=True, exist_ok=True)
    for name, (fruit, width, (nu, nv), stretch) in FRUITS.items():
        if only and name not in only:
            continue
        height = width // 2
        d, a, p = sphere(width, height)
        _, relief, color = fruit(d, a, p)
        # The relief gets steeper towards the poles because the pixels get narrower there.
        step_u = TAU / width * np.maximum(np.sin(p), 0.02)
        step_v = np.pi / height * stretch**0.5
        nx = -(np.roll(relief, -1, 1) - np.roll(relief, 1, 1)) / (2 * step_u)
        ny = np.gradient(relief, axis=0) / step_v
        calm = smooth(0.0, 0.05, np.minimum(p, np.pi - p))
        n = np.stack([nx * calm, ny * calm, np.ones_like(nx)], -1)
        n = n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5
        for kind, data in (("color", color), ("normal", n)):
            Image.fromarray((np.clip(data, 0, 1) * 255 + 0.5).astype(np.uint8)).save(out / f"{name}-whole-{kind}.png")
        d, a, p = sphere(nu, nv, closed=True)
        radius, _, _ = fruit(d, a, p)
        radius[:, -1] = radius[:, 0]
        radius[0], radius[-1] = radius[0].mean(), radius[-1].mean()
        np.savez(out / f"{name}.npz", points=d * radius[..., None] * [1, stretch, 1])
        print(name, "done")


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "out/wholes"), sys.argv[2:])
