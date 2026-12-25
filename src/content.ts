/** Everything the page says about the six flavours, and the colours of their worlds. */

export const FLAVOUR_IDS = ["blood-orange", "pineapple", "lime", "blueberry", "passion-fruit", "dragon-fruit"] as const;
export type FlavourId = (typeof FLAVOUR_IDS)[number];

/** The can has the colour of the rind, the room behind it the colour of the flesh. */
export interface World {
  /** Wall behind the can. */
  wall: string;
  /** Letters that push out of the wall. */
  letters: string;
  /** Text and lines of the page on top of this wall. */
  ink: string;
  /** Light from behind, seen through slices and along edges. */
  glow: string;
}

export interface Flavour {
  id: FlavourId;
  swedish: string;
  english: string;
  /** Rind, used for buttons and small marks. */
  rind: string;
  /** Text on top of the rind colour. */
  onRind: string;
  line: string;
  note: string;
  tastes: [string, string, string];
  world: World;
}

export const FLAVOURS: Record<FlavourId, Flavour> = {
  "blood-orange": {
    id: "blood-orange",
    swedish: "Blodapelsin",
    english: "Blood orange",
    rind: "#ff6a1f",
    onRind: "#2b0409",
    line: "Sweet first. Then it bites.",
    note: "Pressed whole, so the oil in the skin goes into the can. That is the part that wakes you up.",
    tastes: ["Red orange", "Orange oil", "A little raspberry"],
    world: { wall: "#8a0f1f", letters: "#a3162a", ink: "#ffe6cf", glow: "#ff7a3c" },
  },
  pineapple: {
    id: "pineapple",
    swedish: "Ananas",
    english: "Pineapple",
    rind: "#7a4a0d",
    onRind: "#fff3c4",
    line: "Loud, yellow, impossible to ignore.",
    note: "Ripe pineapple with the core still in. The peel brings a dry, toasted edge that keeps it from being a dessert.",
    tastes: ["Ripe pineapple", "Toasted peel", "Sea salt"],
    world: { wall: "#ffcb2e", letters: "#ffd659", ink: "#3a2003", glow: "#fff0a8" },
  },
  lime: {
    id: "lime",
    swedish: "Lime",
    english: "Lime",
    rind: "#2f7d17",
    onRind: "#f4ffd9",
    line: "Four letters. All of them sour.",
    note: "The shortest list in the range: lime, lime peel, bubbles. Very cold is the only way to drink it.",
    tastes: ["Lime juice", "Grated zest", "Green leaves"],
    world: { wall: "#c3e45c", letters: "#d2ee79", ink: "#15330a", glow: "#f3ffb0" },
  },
  blueberry: {
    id: "blueberry",
    swedish: "Blåbär",
    english: "Blueberry",
    rind: "#2a3a9c",
    onRind: "#eef1ff",
    line: "A forest floor, carbonated.",
    note: "Nearly all of the taste and all of the blue sit in the skin. We would be fools to peel two hundred of these.",
    tastes: ["Wild blueberry", "Pine", "Black pepper"],
    world: { wall: "#a9bdf5", letters: "#bccdfb", ink: "#121a52", glow: "#e6ecff" },
  },
  "passion-fruit": {
    id: "passion-fruit",
    swedish: "Passionsfrukt",
    english: "Passion fruit",
    rind: "#5a1a4e",
    onRind: "#ffe2a6",
    line: "Wrinkled outside. Fireworks inside.",
    note: "It is ripe when the skin looks ruined. Sharp, floral and a little out of control, like good company.",
    tastes: ["Passion fruit", "Orange blossom", "Crushed seed"],
    world: { wall: "#f59a0c", letters: "#ffab2b", ink: "#360a30", glow: "#ffd66b" },
  },
  "dragon-fruit": {
    id: "dragon-fruit",
    swedish: "Drakfrukt",
    english: "Dragon fruit",
    rind: "#cf1260",
    onRind: "#fff2f6",
    line: "Looks dangerous. Is a cactus.",
    note: "The quiet one behind the loudest skin of all: cool, light, somewhere between kiwi and pear.",
    tastes: ["White dragon fruit", "Pear", "Rose"],
    world: { wall: "#f1e7e8", letters: "#fbf4f4", ink: "#4a0624", glow: "#ffb8d4" },
  },
};

export const flavours = FLAVOUR_IDS.map((id) => FLAVOURS[id]);

/** Rooms that belong to no fruit. */
export const NIGHT: World = { wall: "#1d0c1c", letters: "#2a1429", ink: "#fbe9dc", glow: "#ffb36b" };
export const PITH: World = { wall: "#f4e4cd", letters: "#fbeeda", ink: "#3b1310", glow: "#ffd9a8" };
export const CHEERS: World = { wall: "#ff5a1c", letters: "#ff7a35", ink: "#2b0409", glow: "#ffc27a" };
