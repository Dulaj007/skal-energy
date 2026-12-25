import { describe, expect, it } from "vitest";
import { damp, ramp, seeded, settle, smooth } from "@/stage/math";

describe("helpers for movement", () => {
  it("ramps between two points and stays there", () => {
    expect([0, 2, 3, 4, 9].map((x) => ramp(2, 4, x))).toEqual([0, 0, 0.5, 1, 1]);
    expect([1, 3, 5].map((x) => smooth(2, 4, x))).toEqual([0, 0.5, 1]);
  });

  it("settles exactly where it should", () => {
    expect(settle(0)).toBeCloseTo(0);
    expect(settle(1)).toBe(1);
    expect(Math.max(...Array.from({ length: 50 }, (_, i) => settle(i / 50)))).toBeGreaterThan(1);
  });

  it("moves equally far at 30 and at 120 pictures per second", () => {
    const run = (fps: number) => {
      let x = 0;
      for (let i = 0; i < fps; i++) x = damp(x, 1, 5, 1 / fps);
      return x;
    };
    expect(run(30)).toBeCloseTo(run(120), 6);
  });

  it("repeats the same chance for the same seed", () => {
    const a = seeded(7);
    const b = seeded(7);
    const numbers = Array.from({ length: 200 }, () => a(-2, 3));
    expect(numbers).toEqual(Array.from({ length: 200 }, () => b(-2, 3)));
    expect(numbers.every((x) => x >= -2 && x < 3)).toBe(true);
    expect(new Set(numbers).size).toBeGreaterThan(190);
  });
});
