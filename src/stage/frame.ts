/** How the picture shares the window with the text. */

export const FOV = 28;

/**
 * Windows in which the text stands below the picture and not beside it: phones and
 * tablets held upright, and small windows. globals.css has the same line.
 */
export const STACKED = "(max-aspect-ratio: 1/1), (max-width: 820px) and (min-height: 521px)";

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
}

/** How much of the scene the window shows from top to bottom at a distance from the camera. */
export const tallAt = (distance: number) => 2 * Math.tan((FOV * Math.PI) / 360) * distance;
