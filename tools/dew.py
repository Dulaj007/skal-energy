"""Water drops on a cold can: a tile with normals (RGB) and where there is water (alpha)."""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

from noise import normal_map, tile_noise, tile_points

SIZE = 1024


def main(out):
    x, y = tile_points(SIZE)
    rng = np.random.default_rng(5)
    height = np.zeros((SIZE, SIZE))
    wobble = tile_noise(x, y, 18, 3, 6)
    # Big drops first; a drop that would touch an earlier one is left out.
    placed = []
    for low, high, tries in ((0.026, 0.042, 46), (0.013, 0.024, 170), (0.006, 0.012, 620), (0.003, 0.006, 700)):
        for _ in range(tries):
            cx, cy, r = rng.random(), rng.random(), rng.uniform(low, high)
            if any((min(abs(cx - a), 1 - abs(cx - a))) ** 2 + (min(abs(cy - b), 1 - abs(cy - b))) ** 2 < (r + q) ** 2 * 1.1 for a, b, q in placed):
                continue
            placed.append((cx, cy, r))
    for cx, cy, r in placed:
        n = int(np.ceil(r * SIZE * 1.6)) + 1
        ix, iy = int(cx * SIZE), int(cy * SIZE)
        rows, cols = np.mod(np.arange(iy - n, iy + n + 1), SIZE), np.mod(np.arange(ix - n, ix + n + 1), SIZE)
        dx = (np.arange(ix - n, ix + n + 1) + 0.5) / SIZE - cx
        dy = (np.arange(iy - n, iy + n + 1) + 0.5) / SIZE - cy
        dx, dy = np.meshgrid(dx, dy)
        # Drops hang: the lower side is fuller.
        q = np.hypot(dx, dy / (1.16 if r > 0.01 else 1.03)) / r * (1 + 0.35 * wobble[np.ix_(rows, cols)] * (r > 0.01))
        dome = np.sqrt(np.clip(1 - q**2, 0, 1)) * r * 0.62
        height[np.ix_(rows, cols)] = np.maximum(height[np.ix_(rows, cols)], dome)
    normal = normal_map(height, 1 / SIZE, 1 / SIZE, strength=0.9)
    alpha = np.clip(height / 0.0012, 0, 1)
    rgba = np.concatenate([normal, alpha[..., None]], -1)
    Image.fromarray((rgba * 255 + 0.5).astype(np.uint8)).save(out / "dew.png")
    print(len(placed), "drops")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
