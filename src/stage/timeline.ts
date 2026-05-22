import { clamp } from "./math";

/** Position of one chapter of the page, in pixels from the top of the document. */
export interface Span {
  top: number;
  height: number;
}

export interface Moment {
  /** Chapter on screen: 2.4 means 40 % of the way from chapter 2 to chapter 3. */
  cursor: number;
  /** For every chapter: how far the reader is through its pinned part, 0 to 1. */
  within: number[];
}

/**
 * Translates the scroll position into the time of the film.
 *
 * A chapter arrives while its section comes up from the bottom edge of the window, and
 * stands still while the section is pinned. So the picture is always at rest when there
 * is something to read.
 */
export function momentAt(spans: Span[], scroll: number, viewport: number, out: Moment = { cursor: 0, within: [] }): Moment {
  out.cursor = 0;
  spans.forEach(({ top, height }, i) => {
    if (i > 0) out.cursor += clamp((scroll - (top - viewport)) / viewport);
    const pinned = height - viewport;
    out.within[i] = pinned > 1 ? clamp((scroll - top) / pinned) : scroll >= top ? 1 : 0;
  });
  return out;
}
