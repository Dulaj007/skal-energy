import { clamp, mix, smooth, TAU } from "./math";

/** One ring of the printed wall: radius, height and position in the picture (0 = top). */
export interface Ring {
  r: number;
  y: number;
  v: number;
}

export interface Strip {
  /** Steps along the strip and across it. */
  along: number;
  across: number;
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
}

/** How often the knife goes around the can. */
export const TURNS = 5;
const STEPS = 72;
/** The free end of the peel leaves the can on this side of it (0 is the front, + is right). */
export const KNIFE = 1.12;

/** Looks up the wall at a position in the picture. */
export function wallAt(rings: Ring[], v: number, out: Ring = { r: 0, y: 0, v: 0 }): Ring {
  let low = 0;
  let high = rings.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (rings[middle].v <= v) low = middle;
    else high = middle;
  }
  const a = rings[low];
  const b = rings[high];
  const t = clamp((v - a.v) / (b.v - a.v || 1));
  out.r = mix(a.r, b.r, t);
  out.y = mix(a.y, b.y, t);
  out.v = v;
  return out;
}

export function createStrip(across = 10): Strip {
  const along = STEPS * (TURNS + 1) + 1;
  const count = along * (across + 1);
  return { along, across, position: new Float32Array(count * 3), normal: new Float32Array(count * 3), uv: new Float32Array(count * 2) };
}

export function stripIndex({ along, across }: Strip) {
  const index = new Uint32Array((along - 1) * across * 6);
  let k = 0;
  for (let i = 0; i < along - 1; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j;
      const b = a + across + 1;
      index.set([a, a + 1, b, b, a + 1, b + 1], k);
      k += 6;
    }
  }
  return index;
}

const ring: Ring = { r: 0, y: 0, v: 0 };

/**
 * Writes the shape of the peel into the strip.
 *
 * The wall is cut along a helix into one long strip. Behind the knife the strip still
 * lies on the can. In front of it the strip has left the can: it straightens, bends the
 * other way and hangs down as a loose coil. That part is found by walking along the strip
 * and adding up small steps, so it always stays attached to the point where it is cut.
 *
 * All coordinates are those of the can. The can itself turns by turnOf(progress), which
 * keeps the knife in one place for the viewer.
 */
export function shapeStrip(strip: Strip, rings: Ring[], progress: number, sway = 0, lift = 0.004) {
  const { along, across, position, normal, uv } = strip;
  const pitch = 1 / TURNS;
  const front = mix(-0.5, TURNS + 0.5, progress);
  const step = 1 / STEPS;
  const top = rings[0];
  const bottom = rings[rings.length - 1];
  const tall = (top.y - bottom.y) / TURNS;

  // Where the knife is, seen from the can.
  const angle = front * TAU;
  const at = wallAt(rings, clamp(front * pitch), ring);
  const radius = at.r + lift;
  const px = -Math.sin(angle) * radius;
  const pz = -Math.cos(angle) * radius;
  // Middle of the strip; its first and last half turn are only a wedge, but the walk goes on.
  const py = top.y - front * tall + (at.y - (top.y - clamp(front, 0, TURNS) * tall));
  const straight = 1 / 0.53;

  const firstFree = Math.floor((front + 0.5) / step);
  let x = px;
  let y = py;
  let z = pz;
  // Going back along the strip means going against the direction of the cut.
  let heading = Math.atan2(Math.sin(angle), -Math.cos(angle));
  let walked = 0;

  const put = (i: number, j: number, vx: number, vy: number, vz: number, nx: number, ny: number, nz: number, s: number, v: number) => {
    const k = i * (across + 1) + j;
    position[k * 3] = vx;
    position[k * 3 + 1] = vy;
    position[k * 3 + 2] = vz;
    normal[k * 3] = nx;
    normal[k * 3 + 1] = ny;
    normal[k * 3 + 2] = nz;
    uv[k * 2] = s;
    uv[k * 2 + 1] = v;
  };

  for (let i = 0; i < along; i++) {
    const s = -0.5 + i * step;
    if (s < front) continue;
    const a = s * TAU;
    const sin = Math.sin(a);
    const cos = Math.cos(a);
    for (let j = 0; j <= across; j++) {
      const v = clamp((s - 0.5 + j / across) * pitch);
      const w = wallAt(rings, v, ring);
      const next = wallAt(rings, clamp(v + 0.01), { r: 0, y: 0, v: 0 });
      const slope = Math.atan2(next.r - w.r, w.y - next.y || 1e-6);
      const out = w.r + lift;
      put(i, j, -sin * out, w.y, -cos * out, -sin * Math.cos(slope), Math.sin(slope), -cos * Math.cos(slope), s, v);
    }
  }

  let previous = front;
  for (let i = Math.min(firstFree, along - 1); i >= 0; i--) {
    const s = -0.5 + i * step;
    const ds = Math.max(0, previous - s) * TAU * 0.53;
    previous = s;
    walked += ds;
    const loose = smooth(0, 0.75, walked);
    const curl = 1 / (0.36 + 0.05 * Math.sin(walked * 0.7) + 0.02 * walked);
    const bend = mix(straight, -curl, loose);
    heading += bend * ds;
    const fall = mix(Math.atan(tall / (TAU * 0.53)), -0.27 - 0.012 * walked, smooth(0, 1.1, walked));
    const flat = Math.cos(fall);
    const tx = Math.cos(heading) * flat;
    const ty = Math.sin(fall);
    const tz = Math.sin(heading) * flat;
    x += tx * ds;
    y += ty * ds;
    z += tz * ds;
    // Outside of the strip: away from the can at the knife.
    let nx = -Math.sin(heading);
    let nz = Math.cos(heading);
    // Upright edge of the strip, tilted with its fall.
    const bx = -tx * ty;
    const by = 1 - ty * ty;
    const bz = -tz * ty;
    const bl = Math.hypot(bx, by, bz);
    const swing = sway * walked * walked * 0.012;
    const wide = tall * 0.5;
    for (let j = 0; j <= across; j++) {
      const raw = (s - 0.5 + j / across) * pitch;
      const v = clamp(raw);
      const off = (0.5 - j / across) * 2 * wide + (raw - v) * (top.y - bottom.y);
      // A peel is never quite flat across.
      const cup = loose * 0.05 * (1 - Math.abs(0.5 - j / across) * 2);
      put(i, j, x + (bx / bl) * off - nx * cup + swing, y + (by / bl) * off, z + (bz / bl) * off - nz * cup, nx, 0, nz, s, v);
    }
    nx = nz = 0;
  }
  return strip;
}

/** Rotation of the can that keeps the knife at KNIFE while the peel comes off. */
export function turnOf(progress: number) {
  const front = mix(-0.5, TURNS + 0.5, progress);
  return KNIFE + Math.PI - front * TAU;
}
