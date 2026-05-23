import { describe, expect, it } from "vitest";
import { createStrip, KNIFE, type Ring, shapeStrip, stripIndex, TURNS, turnOf, wallAt } from "@/stage/peel";
import rings from "@/stage/wall.json";

const wall = rings as Ring[];
const top = wall[0].y;
const bottom = wall[wall.length - 1].y;

/** All corners of the strip at a moment of the peel. */
function corners(progress: number, sway = 0) {
  const strip = shapeStrip(createStrip(), wall, progress, sway);
  return Array.from({ length: strip.position.length / 3 }, (_, i) => ({
    x: strip.position[i * 3],
    y: strip.position[i * 3 + 1],
    z: strip.position[i * 3 + 2],
    normal: Math.hypot(strip.normal[i * 3], strip.normal[i * 3 + 1], strip.normal[i * 3 + 2]),
    v: strip.uv[i * 2 + 1],
  }));
}

describe("the wall of the can", () => {
  it("is read between its rings", () => {
    const [a, b] = wall;
    const middle = wallAt(wall, (a.v + b.v) / 2);
    expect(middle.y).toBeCloseTo((a.y + b.y) / 2);
    expect(wallAt(wall, 0).y).toBeCloseTo(top);
    expect(wallAt(wall, 1).y).toBeCloseTo(bottom);
  });
});

describe("the peel", () => {
  it("lies on the can before the knife starts", () => {
    for (const { x, y, z, v } of corners(0)) {
      const { r, y: height } = wallAt(wall, v);
      expect(Math.hypot(x, z)).toBeCloseTo(r + 0.004, 2);
      expect(y).toBeCloseTo(height, 2);
    }
  });

  it("covers the whole picture once", () => {
    const vs = corners(0).map(({ v }) => v);
    expect(Math.min(...vs)).toBe(0);
    expect(Math.max(...vs)).toBe(1);
  });

  it("stays in one piece while it comes off", () => {
    for (const progress of [0.1, 0.35, 0.6, 0.85, 1]) {
      const strip = shapeStrip(createStrip(), wall, progress, 0.6);
      const row = strip.across + 1;
      const middle = strip.across / 2;
      for (let i = 1; i < strip.along; i++) {
        const a = ((i - 1) * row + middle) * 3;
        const b = (i * row + middle) * 3;
        const step = Math.hypot(...[0, 1, 2].map((k) => strip.position[a + k] - strip.position[b + k]));
        expect(step).toBeLessThan(0.12);
      }
    }
  });

  it("always has usable numbers and normals", () => {
    for (let progress = 0; progress <= 1; progress += 0.05) {
      for (const { x, y, z, normal } of corners(progress, -1.2)) {
        expect(Number.isFinite(x + y + z)).toBe(true);
        expect(normal).toBeCloseTo(1, 2);
      }
    }
  });

  it("hangs away from the can at the end", () => {
    const far = corners(1).filter(({ x, z }) => Math.hypot(x, z) > 0.6);
    expect(far.length).toBeGreaterThan(corners(1).length / 2);
  });

  it("has two triangles for every field and no corner that does not exist", () => {
    const strip = createStrip(4);
    const index = stripIndex(strip);
    expect(index).toHaveLength((strip.along - 1) * 4 * 6);
    expect(Math.max(...index)).toBe(strip.position.length / 3 - 1);
  });
});

describe("the turn of the can", () => {
  it("keeps the knife in front of the same spot", () => {
    for (const progress of [0, 0.3, 0.77, 1]) {
      const front = -0.5 + (TURNS + 1) * progress;
      const knife = turnOf(progress) + front * Math.PI * 2 - Math.PI;
      expect(knife).toBeCloseTo(KNIFE);
    }
  });
});
