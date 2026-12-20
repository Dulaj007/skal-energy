import { CHEERS, FLAVOUR_IDS, FLAVOURS, type FlavourId, NIGHT, PITH, type World } from "@/content";
import { CAN, fit, type View } from "./frame";
import { mix, smooth } from "./math";
import { sideOf } from "./sides";
import type { WordId } from "./wall";

/** Where the can and the camera are. Everything is a plain number, so two poses can be mixed. */
export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Rotation of the can: forwards, around itself, sideways. */
  rx: number;
  ry: number;
  rz: number;
  scale: number;
  /** Camera and the point it looks at. */
  cx: number;
  cy: number;
  cz: number;
  tx: number;
  ty: number;
  tz: number;
  /** Side of the key light. */
  lx: number;
}

export interface Shot {
  id: string;
  world: World;
  /** Skin of the can, and the flavour whose texture the wall takes on. */
  flavour: FlavourId;
  word: WordId | null;
  /** Relief of the wall. */
  relief: number;
  /** Brightness of the key light, of the reflections and of the light behind. */
  key: number;
  room: number;
  glow: number;
  pose: (t: number, view: View) => Pose;
}

const base: Pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, scale: 1, cx: 0, cy: 0, cz: 8.6, tx: 0, ty: 0, tz: 0, lx: -4.6 };

/** How far the can stands from the middle when the text is below it, as a share of the width. */
const ASIDE = 0.11;

/** Distance of the camera in windows where the text stands below the picture. */
export const FAR = 9.2;

function flavourShot(id: FlavourId, index: number): Shot {
  const side = sideOf(index);
  /** The leaves on the pineapple need room, too. */
  const above = id === "pineapple" ? 0.5 : 0;
  return {
    id,
    world: FLAVOURS[id].world,
    flavour: id,
    word: id,
    relief: id === "dragon-fruit" || id === "pineapple" ? 0.16 : id === "blueberry" ? 0.1 : 0.3,
    key: 1,
    room: 1,
    glow: 1,
    pose: (t, view) => {
      const { wide, free, low } = view;
      if (free) {
        const { y, scale, width } = fit(view, FAR, { above });
        return { ...base, x: side * ASIDE * width, y, rx: 0.12, ry: side * -0.12 + (t - 0.5) * 0.5, rz: side * -0.07, scale, lx: side * -4.6, cy: 0.12 - t * 0.1, cz: FAR };
      }
      return {
        ...base,
        x: side * (0.92 * wide + (low ? 0.5 : 0)),
        y: mix(0.52, -0.06, wide),
        rx: 0.12,
        ry: side * -0.16 + (t - 0.5) * 0.5,
        rz: side * -0.1,
        scale: mix(0.76, 1, wide) * (low ? 0.94 : 1),
        // The light comes from the side of the text, so shadows fall away from it.
        lx: side * -4.6,
        cx: side * -0.35 * wide,
        cy: 0.25 - t * 0.2,
        cz: mix(9.2, 8.2, wide),
        tx: 0,
        ty: 0.02,
      };
    },
  };
}

/** Space between two slices of the stack when it is open, and how far it is open. */
export const STACK_GAP = 0.3;
export const stackOpen = (t: number) => smooth(0.05, 0.75, t);

/** Share of the window that the brand takes at the end when it stands above the can. The can hides a little of it. */
export const wordHeight = (aspect: number) => 0.19 * aspect;

export const SHOTS: Shot[] = [
  {
    id: "hero",
    world: FLAVOURS["blood-orange"].world,
    flavour: "blood-orange",
    word: "skal",
    relief: 0.3,
    key: 1,
    room: 1,
    glow: 1,
    pose: (t, view) => {
      const { wide, free, low } = view;
      if (free) {
        const { y, scale, width } = fit(view, FAR, { fill: 0.92, most: 0.46 });
        return { ...base, x: ASIDE * width, y, rx: 0.2, ry: 0.05 + t * 0.3, rz: 0.13, scale, cy: 0.1, cz: FAR };
      }
      return { ...base, x: low ? 0.55 : 0, y: mix(0.3, 0.02, wide), rx: 0.2, ry: 0.05 + t * 0.3, rz: 0.13, scale: mix(0.92, 1.06, wide), cy: 0.2, cz: mix(9.2, 8.2, wide) };
    },
  },
  {
    id: "skin",
    world: FLAVOURS["blood-orange"].world,
    flavour: "blood-orange",
    word: null,
    relief: 0.3,
    key: 1.1,
    room: 1,
    glow: 0.8,
    pose: (t, view) => {
      const { wide, free } = view;
      if (free) {
        // So close that the can goes on behind the text. The lid stays below the header.
        const distance = 5.6;
        const { y, height, width } = fit(view, distance);
        const scale = Math.min(1.06, (width * 0.74) / CAN.width);
        return { ...base, x: 0.04 * width, y: y + height / 2 - (CAN.height / 2) * scale - 0.16 * (1 - t), rx: 0.1, ry: -0.5 + t * 1.1, rz: 0.1, scale, cy: 0.05, cz: distance };
      }
      return {
        ...base,
        x: 0.62 * wide,
        y: mix(0.36, -0.15, wide) - t * mix(0.2, 0.42, wide),
        rx: 0.1,
        ry: -0.5 + t * 1.35,
        rz: 0.16,
        cz: mix(5.6, 3.5, wide),
        cy: 0.05,
        ty: 0,
      };
    },
  },
  ...FLAVOUR_IDS.map(flavourShot),
  {
    id: "inside",
    world: NIGHT,
    flavour: "dragon-fruit",
    word: null,
    relief: 0.12,
    key: 0.55,
    room: 0.6,
    glow: 2.4,
    pose: (t, view) => {
      const { wide, free, low } = view;
      if (free) {
        // The numbers stand on the right. The stack grows, so it gets smaller and stays inside the free space.
        const { y, height, width } = fit(view, FAR);
        const long = CAN.height + STACK_GAP * 6 * stackOpen(t);
        const lean = 0.14;
        return { ...base, x: -0.24 * width, y, rx: mix(0.3, 0.4, smooth(0, 0.6, t)), ry: t * 0.6, rz: -lean, scale: Math.min((height * 0.9) / long, (width * 0.39) / (CAN.width + long * lean)), cy: 0.2, cz: FAR };
      }
      // Between the text and the numbers there is only a narrow gap.
      if (low) return { ...base, x: 0.16, y: -0.12, rx: 0.4, ry: t * 0.6, rz: -0.18, scale: 0.68, cy: 0.3, cz: 8.4 };
      return {
        ...base,
        x: 0.12 * wide,
        y: mix(0.72, 0.02, wide),
        rx: mix(0.36, 0.52, smooth(0, 0.6, t)),
        ry: t * 0.6,
        rz: -0.36,
        scale: mix(0.5, 0.84, wide),
        cy: 0.3,
        cz: mix(9.4, 8.4, wide),
      };
    },
  },
  {
    id: "pack",
    world: PITH,
    flavour: "blood-orange",
    word: null,
    relief: 0.22,
    key: 1,
    room: 0.9,
    glow: 0.8,
    pose: () => ({ ...base, y: 5.4 }),
  },
  {
    id: "open",
    world: CHEERS,
    flavour: "blood-orange",
    word: "skal",
    relief: 0.3,
    key: 1.05,
    room: 1,
    glow: 1,
    pose: (t, view) => {
      const { wide, free, low } = view;
      // First a look at the lid from above, then back to the front.
      const near = 1 - smooth(0.36, 0.72, t);
      if (free) {
        // The word stands above the can and is as wide as the window.
        const word = wordHeight(view.aspect);
        const { y, scale } = fit({ ...view, free: { top: free.top + word, bottom: free.bottom } }, FAR, { most: 0.42 });
        return {
          ...base,
          y: mix(y, -0.55, near),
          rx: mix(0.1, 0.62, near),
          ry: mix(0, -0.3 + t * 0.7, near),
          rz: mix(-0.06, 0.1, near),
          scale: mix(scale, 1, near),
          cy: mix(0.12, 1.9, near),
          cz: mix(FAR, 4.8, near),
          ty: mix(0, 0.12, near),
        };
      }
      return {
        ...base,
        x: 0.12 * (1 - wide) * (1 - near) + (low ? mix(0.2, 0.45, near) : 0),
        y: mix(mix(0.2, -0.32, wide), mix(-0.55, -0.9, wide), near),
        rx: mix(0.1, 0.62, near),
        ry: mix(0, -0.3 + t * 0.7, near),
        rz: mix(-0.06, 0.1, near),
        scale: mix(mix(0.8, 0.92, wide), 1, near),
        cy: mix(0.12, 1.9, near),
        cz: mix(mix(9.2, 8.2, wide), mix(4.4, 3.6, wide), near),
        ty: mix(0, 0.12, near),
      };
    },
  },
];

export const FIRST_FLAVOUR = 2;
export const INSIDE = SHOTS.findIndex((shot) => shot.id === "inside");
export const PACK = INSIDE + 1;
export const OPEN = PACK + 1;

const keys = Object.keys(base) as (keyof Pose)[];

export function mixPose(a: Pose, b: Pose, t: number, out: Pose): Pose {
  for (const key of keys) out[key] = mix(a[key], b[key], t);
  return out;
}
