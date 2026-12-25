import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHEERS, FLAVOUR_IDS, FLAVOURS, flavours, NIGHT, PITH } from "@/content";
import { SHOTS } from "@/stage/shots";

/** Contrast of two colours as WCAG defines it. */
function contrast(a: string, b: string) {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

describe("the flavours", () => {
  it.each(flavours.map((flavour) => [flavour.english, flavour] as const))("%s can be read", (_, { world, rind, onRind }) => {
    expect(contrast(world.ink, world.wall)).toBeGreaterThan(4.5);
    expect(contrast(onRind, rind)).toBeGreaterThan(4.5);
  });

  it("can be read in the rooms without fruit, too", () => {
    for (const world of [NIGHT, PITH, CHEERS]) expect(contrast(world.ink, world.wall)).toBeGreaterThan(4.5);
  });

  it.each(FLAVOUR_IDS)("%s has all its pictures", (id) => {
    for (const name of ["skin", "skin-normal", "print", "face", "face-normal", "whole", "whole-normal"]) expect(existsSync(`public/textures/${id}/${name}.webp`), name).toBe(true);
    expect(existsSync(`src/stills/${id}.webp`)).toBe(true);
  });

  it("have one chapter each, in the order of the page", () => {
    expect(SHOTS.slice(2, 8).map((shot) => shot.flavour)).toEqual([...FLAVOUR_IDS]);
    expect(Object.keys(FLAVOURS)).toEqual([...FLAVOUR_IDS]);
  });
});
