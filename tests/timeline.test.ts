import { describe, expect, it } from "vitest";
import { momentAt, type Span } from "@/stage/timeline";

const VIEW = 1000;
/** Three chapters, each pinned for one window height. */
const spans: Span[] = [0, 2000, 4000].map((top) => ({ top, height: 2000 }));

describe("the scroll position as time", () => {
  it("stands still while a chapter is pinned", () => {
    expect(momentAt(spans, 0, VIEW).cursor).toBe(0);
    expect(momentAt(spans, 1000, VIEW).cursor).toBe(0);
    expect(momentAt(spans, 2000, VIEW).cursor).toBe(1);
    expect(momentAt(spans, 3000, VIEW).cursor).toBe(1);
  });

  it("moves to the next chapter while its section comes up", () => {
    expect(momentAt(spans, 1400, VIEW).cursor).toBeCloseTo(0.4);
    expect(momentAt(spans, 3900, VIEW).cursor).toBeCloseTo(1.9);
  });

  it("knows how far the reader is inside a chapter", () => {
    expect(momentAt(spans, 2500, VIEW).within).toEqual([1, 0.5, 0]);
  });

  it("never runs backwards and never leaves the film", () => {
    let last = -1;
    for (let scroll = -300; scroll < 9000; scroll += 37) {
      const { cursor, within } = momentAt(spans, scroll, VIEW);
      expect(cursor).toBeGreaterThanOrEqual(last);
      expect(cursor).toBeLessThanOrEqual(spans.length - 1);
      for (const t of within) expect(t >= 0 && t <= 1).toBe(true);
      last = cursor;
    }
  });

  it("copes with chapters that are not taller than the window", () => {
    const flat = [{ top: 0, height: 1000 }, { top: 1000, height: 1000 }];
    expect(momentAt(flat, 0, VIEW)).toEqual({ cursor: 0, within: [1, 0] });
    expect(momentAt(flat, 1000, VIEW)).toEqual({ cursor: 1, within: [1, 1] });
  });

  it("writes into the same object when it gets one", () => {
    const out = { cursor: 5, within: [] };
    expect(momentAt(spans, 0, VIEW, out)).toBe(out);
    expect(out.cursor).toBe(0);
  });
});
