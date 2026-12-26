/** How the picture shares the window with the text. */

export const FOV = 28;

/**
 * Windows in which the text stands below the picture and not beside it: phones and
 * tablets held upright, and small windows. globals.css has the same line.
 */
export const STACKED = "(max-aspect-ratio: 1/1), (max-width: 820px) and (min-height: 521px)";

/** Windows as low as a phone held sideways. The text stands beside the picture and takes a larger part of it. */
export const LOW = "(max-height: 520px) and (min-aspect-ratio: 1/1)";

/** Space between header and text, as shares of the height of the window. 0 is the top. */
export interface Free {
  top: number;
  bottom: number;
}

/** What the page tells the picture about its sizes, in pixels. */
export interface Frame {
  width: number;
  /** Height of one chapter. On a phone this is the window with the address bar in it. */
  height: number;
  /** Height of the canvas. On a phone it goes on below, for the moment the address bar hides. */
  full: number;
  /** The space of every chapter that the picture has for itself. Empty when the text stands beside it. */
  free: Free[];
  /** Room for name and counter below every can of the six-pack. */
  below: number;
  /** A phone held sideways. */
  low: boolean;
}

/** The window as the camera sees it. */
export interface View {
  /** 0 for a phone held upright, 1 for a desktop. */
  wide: number;
  /** Width divided by height. */
  aspect: number;
  free?: Free;
  low?: boolean;
}

/** Outline of a can at scale 1, seen from the front. */
export const CAN = { height: 2.67, width: 1.06 };

/** How much of the scene the window shows from top to bottom at a distance from the camera. */
export const tallAt = (distance: number) => 2 * Math.tan((FOV * Math.PI) / 360) * distance;

export interface Fit {
  /** Middle of the free space. */
  y: number;
  /** The largest can that fits. */
  scale: number;
  /** Size of the free space. */
  width: number;
  height: number;
}

/**
 * The largest can that fits between header and text, whatever the size of the phone.
 * fill: share of the height it may take, most: share of the width, above: what grows out
 * of its lid, in units of the can.
 */
export function fit({ aspect, free }: View, distance: number, { fill = 0.9, most = 0.44, above = 0 } = {}): Fit {
  const { top, bottom } = free ?? { top: 0, bottom: 1 };
  const tall = tallAt(distance);
  const width = tall * aspect;
  const height = Math.max(0.1, bottom - top) * tall;
  const scale = Math.min((height * fill) / (CAN.height + above), (width * most) / CAN.width);
  return { y: (0.5 - (top + bottom) / 2) * tall - (above / 2) * scale, scale, width, height };
}

/** Where the cans of the six-pack stand, in pixels. The first line is the top one. */
export function shelf({ width, height, free, below }: { width: number; height: number; free: Free; below: number }, count = 6) {
  const columns = width / height < 0.84 ? 3 : count;
  const lines = Math.ceil(count / columns);
  const step = (width * 0.94) / columns;
  const line = ((free.bottom - free.top) * height) / lines;
  const can = Math.max(40, Math.min(line - below - 14, (step * 0.8 * CAN.height) / CAN.width));
  return Array.from({ length: count }, (_, i) => ({
    x: width / 2 + ((i % columns) - (columns - 1) / 2) * step,
    y: free.top * height + Math.floor(i / columns) * line + (line - below - can) / 2 + can / 2,
    width: step,
    height: can,
  }));
}
