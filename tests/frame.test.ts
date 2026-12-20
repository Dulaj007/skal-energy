import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CAN, fit, LOW, shelf, STACKED, tallAt, type View } from "@/stage/frame";
import { FIRST_FLAVOUR, INSIDE, OPEN, SHOTS, STACK_GAP, stackOpen, wordHeight } from "@/stage/shots";

/** Width, height, and where the picture ends and the text begins, in pixels. */
const PHONES = [
  [320, 568, 68, 300],
  [360, 560, 68, 280],
  [390, 664, 68, 385],
  [390, 844, 68, 570],
  [430, 932, 68, 640],
  [820, 1180, 72, 860],
  [884, 1104, 72, 800],
  [800, 600, 72, 330],
];
const views: View[] = PHONES.map(([width, height, top, bottom]) => ({ wide: 0, aspect: width / height, free: { top: top / height, bottom: bottom / height } }));

/** Upper and lower edge of something in the scene, as shares of the window. */
const edges = (y: number, height: number, distance: number) => ({ top: 0.5 - (y + height / 2) / tallAt(distance), bottom: 0.5 - (y - height / 2) / tallAt(distance) });

describe("the picture above the text", () => {
  it("keeps the whole can between header and text on every phone", () => {
    for (const view of views) {
      for (const index of [0, ...SHOTS.keys()].filter((i) => i === 0 || (i >= FIRST_FLAVOUR && i < INSIDE)))
        for (const t of [0, 0.5, 1]) {
          const { x, y, scale, cz } = SHOTS[index].pose(t, view);
          const { top, bottom } = edges(y, CAN.height * scale, cz);
          expect(top).toBeGreaterThanOrEqual(view.free!.top);
          expect(bottom).toBeLessThanOrEqual(view.free!.bottom);
          expect(Math.abs(x) + (CAN.width * scale) / 2).toBeLessThan((tallAt(cz) * view.aspect) / 2);
        }
    }
  });

  it("leaves room for leaves on the lid", () => {
    const [view] = views;
    const plain = fit(view, 9);
    const leaves = fit(view, 9, { above: 0.5 });
    expect(leaves.scale).toBeLessThan(plain.scale);
    expect(leaves.y).toBeLessThan(plain.y);
  });

  it("keeps the stack of slices in its half while it opens", () => {
    for (const view of views)
      for (const t of [0, 0.2, 0.4, 0.6, 1]) {
        const { x, y, scale, rz, cz } = SHOTS[INSIDE].pose(t, view);
        const long = CAN.height + 6 * STACK_GAP * stackOpen(t);
        const { top, bottom } = edges(y, long * scale, cz);
        expect(top).toBeGreaterThanOrEqual(view.free!.top);
        expect(bottom).toBeLessThanOrEqual(view.free!.bottom);
        const half = ((CAN.width + long * Math.abs(rz)) * scale) / 2;
        const width = tallAt(cz) * view.aspect;
        expect(x - half).toBeGreaterThan(-width / 2);
        // The numbers begin at 53 % of the width.
        expect(x + half).toBeLessThan(width * 0.03);
      }
  });

  it("puts the last can below the word", () => {
    for (const view of views) {
      const { y, scale, cz } = SHOTS[OPEN].pose(1, view);
      const { top, bottom } = edges(y, CAN.height * scale, cz);
      expect(top).toBeGreaterThanOrEqual(view.free!.top + wordHeight(view.aspect));
      expect(bottom).toBeLessThanOrEqual(view.free!.bottom);
    }
  });
});

describe("the six-pack on small screens", () => {
  const below = 58;

  it("has two lines on a phone and one in a wide window", () => {
    const lines = (width: number, height: number) => new Set(shelf({ width, height, free: { top: 0.2, bottom: 0.8 }, below }).map(({ y }) => y)).size;
    expect(lines(390, 664)).toBe(2);
    expect(lines(800, 600)).toBe(1);
  });

  it("never lets cans, names and counters touch each other", () => {
    for (const [width, height] of PHONES) {
      const free = { top: 120 / height, bottom: (height - 110) / height };
      const places = shelf({ width, height, free, below });
      for (const [i, a] of places.entries()) {
        expect(a.y - a.height / 2).toBeGreaterThanOrEqual(120);
        expect(a.y + a.height / 2 + below).toBeLessThanOrEqual(height - 110);
        expect(a.x - a.width / 2).toBeGreaterThan(0);
        expect(a.x + a.width / 2).toBeLessThan(width);
        for (const b of places.slice(i + 1)) expect(Math.abs(a.x - b.x) >= a.width - 0.01 || Math.abs(a.y - b.y) >= a.height + below).toBe(true);
      }
    }
  });
});

it("uses the same windows in the styles and in the picture", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  for (const query of [STACKED, LOW]) expect(css).toContain(`@media ${query} {`);
});
