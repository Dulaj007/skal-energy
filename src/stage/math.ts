export const TAU = Math.PI * 2;

export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 before a, 1 after b, a straight line between them. */
export const ramp = (a: number, b: number, x: number) => clamp((x - a) / (b - a));

/** Like ramp, but starts and ends softly. */
export function smooth(a: number, b: number, x: number) {
  const t = ramp(a, b, x);
  return t * t * (3 - 2 * t);
}

/** Overshoots a little before it comes to rest. */
export function settle(t: number, bounce = 1.4) {
  const x = clamp(t) - 1;
  return 1 + (bounce + 1) * x * x * x + bounce * x * x;
}

/** Moves a towards b, independent of the frame rate. */
export const damp = (a: number, b: number, speed: number, dt: number) => mix(a, b, 1 - Math.exp(-speed * dt));

/** Random numbers that are the same on every visit. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return (low = 0, high = 1) => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return low + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (high - low);
  };
}
