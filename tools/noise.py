"""Small numpy toolbox for the texture generators: noise, cells and normal maps."""

import numpy as np
from scipy.spatial import cKDTree

TAU = 2 * np.pi


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t)
    if np.ndim(a) and np.shape(a)[-1] == 3 and (t.ndim == 0 or t.shape[-1] != 3):
        t = t[..., None]
    return a * (1 - t) + b * t


def rgb(value):
    """A CSS colour as floats, still in sRGB: the generators mix colours by eye."""
    value = value.lstrip("#")
    return np.array([int(value[i : i + 2], 16) / 255 for i in (0, 2, 4)])


def noise3(p, seed=0, period=None):
    """Gradient noise at points p (..., 3), optionally periodic along each axis."""
    rng = np.random.default_rng(seed)
    perm = rng.permutation(256)
    grad = rng.normal(size=(256, 3))
    grad /= np.linalg.norm(grad, axis=1, keepdims=True)
    cell = np.floor(p).astype(np.int64)
    f = p - cell
    w = f * f * f * (f * (f * 6 - 15) + 10)
    out = 0
    for corner in np.ndindex(2, 2, 2):
        c = cell + np.array(corner)
        if period is not None:
            c = np.mod(c, period)
        h = perm[(perm[(perm[c[..., 0] & 255] + c[..., 1]) & 255] + c[..., 2]) & 255]
        d = np.sum(grad[h] * (f - np.array(corner)), axis=-1)
        weight = 1
        for axis in range(3):
            weight = weight * (w[..., axis] if corner[axis] else 1 - w[..., axis])
        out = out + d * weight
    return out


def fbm(p, octaves=4, seed=0, period=None, gain=0.5):
    total, amp = 0, 1.0
    for k in range(octaves):
        total = total + amp * noise3(p * 2**k, seed + k, None if period is None else np.array(period) * 2**k)
        amp *= gain
    return total


def tile_points(size):
    """Pixel centres of a square tile, 0..1."""
    a = (np.arange(size) + 0.5) / size
    x, y = np.meshgrid(a, a)
    return x, y


def tile_noise(x, y, freq, octaves=4, seed=0, gain=0.5):
    p = np.stack([x * freq, y * freq, np.full_like(x, 0.37)], -1)
    return fbm(p, octaves, seed, (freq, freq, 64), gain)


def scatter(count, seed=0, box=(1.0, 1.0), rounds=24):
    """Evenly spread random points on a torus (Lloyd's algorithm on samples)."""
    rng = np.random.default_rng(seed)
    pts = rng.random((count, 2)) * box
    samples = rng.random((count * 60, 2)) * box
    for _ in range(rounds):
        _, owner = cKDTree(pts, boxsize=box).query(samples)
        delta = samples - pts[owner]
        delta -= np.round(delta / box) * box
        for axis in range(2):
            pts[:, axis] += np.bincount(owner, delta[:, axis], count) / np.maximum(np.bincount(owner, minlength=count), 1)
        pts = np.clip(np.mod(pts, box), 0, np.array(box) - 1e-9)
    return pts


def normal_map(height, step_x, step_y, wrap_x=True, wrap_y=True, strength=1.0):
    """Tangent space normals (OpenGL: green points up) of a height field.

    step_x and step_y are the size of one pixel in the unit of the height.
    """

    def slope(axis, step, wrap):
        if wrap:
            return (np.roll(height, -1, axis) - np.roll(height, 1, axis)) / (2 * step)
        return np.gradient(height, axis=axis) / step

    nx = -slope(1, step_x, wrap_x) * strength
    ny = slope(0, step_y, wrap_y) * strength
    n = np.stack([nx, ny, np.ones_like(nx)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5
