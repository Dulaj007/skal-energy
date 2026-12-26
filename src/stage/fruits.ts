import { BufferAttribute, BufferGeometry, CircleGeometry, Euler, Group, InstancedMesh, type Material, Matrix4, Mesh, type Object3D, Quaternion, Vector3 } from "three";
import type { FlavourId } from "@/content";
import type { Assets, FlavourTextures } from "./assets";
import { piece } from "./can";
import { faceMaterial, rindMaterial, wholeMaterial } from "./materials";
import { clamp, mix, seeded, smooth, TAU } from "./math";

/** What a group of fruits needs to know about the moment. */
export interface Cue {
  /** 0 not here yet, 1 arrived. */
  enter: number;
  /** 0 still here, 1 gone. */
  leave: number;
  /** Progress through the pinned part of the chapter. */
  t: number;
  time: number;
  /** Position of the can. */
  can: Vector3;
  /** 1 in a wide window, less in a narrow one: brings the fruits closer to the can. */
  wide: number;
  /** 1 when the can stands on the right, -1 on the left: the fruits stand the other way round. */
  side: number;
  /** Pushes everything away from the can, for the close-up of its skin. */
  apart: number;
  /** When the text stands below the picture, the fruits share the free space above it with the can. */
  close?: {
    /** Width of the space, for the distance from the can. */
    spread: number;
    /** Size of the can. */
    size: number;
    /** Height at which the text begins. */
    floor: number;
  };
}

interface Item {
  object: Object3D;
  home: Vector3;
  turn: Euler;
  /** Rotation per second. */
  spin: Vector3;
  from: Vector3;
  to: Vector3;
  delay: number;
  phase: number;
  size: number;
}

/** How much darker than its picture the flesh is: the light on it is strong. */
const RICH: Record<FlavourId, number> = { "blood-orange": 2, pineapple: 1.6, lime: 1.5, blueberry: 1.4, "passion-fruit": 1.6, "dragon-fruit": 1.1 };

/** Materials of one flavour, made once. */
class Kit {
  readonly face: Material;
  readonly rind: Material;
  readonly whole: Material;
  constructor(readonly id: FlavourId, textures: FlavourTextures, private assets: Assets, private leaf: Material) {
    const matte = id === "blueberry" ? 0.62 : id === "dragon-fruit" ? 0.36 : 0.4;
    this.face = faceMaterial(textures, id === "pineapple" ? 0.55 : 0.8, RICH[id]);
    this.rind = rindMaterial(textures);
    this.whole = wholeMaterial(textures, matte);
  }

  wholeFruit() {
    const group = new Group();
    group.add(piece(this.assets, `${this.id}.whole`, this.whole));
    if (this.id === "pineapple") group.add(piece(this.assets, "pineapple.crown", this.leaf));
    if (this.id === "dragon-fruit") group.add(piece(this.assets, "dragon-fruit.scales", this.leaf));
    return group;
  }

  half() {
    const group = new Group();
    group.add(piece(this.assets, `${this.id}.half`, this.whole), piece(this.assets, `${this.id}.face`, this.face));
    if (this.id === "dragon-fruit") {
      group.add(piece(this.assets, "dragon-fruit.halfscales", this.leaf));
      // It hangs right in front of the wall and has no room for a round back.
      const flat = new Group();
      group.scale.z = 0.42;
      flat.add(group);
      return flat;
    }
    return group;
  }

  /** A slice with radius 1 that lies flat. */
  slice(thickness: number) {
    const group = new Group();
    if (this.id === "pineapple" && thickness < 0.5) {
      const rind = piece(this.assets, "pineapple.slice", this.rind);
      const face = piece(this.assets, "pineapple.sliceface", this.face);
      group.add(rind, face);
      return group;
    }
    const side = new Mesh(edgeGeometry(thickness), this.rind);
    const faces = new Mesh(facesGeometry(thickness), this.face);
    side.castShadow = side.receiveShadow = faces.castShadow = faces.receiveShadow = true;
    group.add(side, faces);
    return group;
  }
}

const edges = new Map<number, BufferGeometry>();
function edgeGeometry(thickness: number) {
  let geometry = edges.get(thickness);
  if (geometry) return geometry;
  const around = 96;
  const bevel = Math.min(0.035, thickness * 0.2);
  const half = thickness / 2;
  const profile = [
    [1 - bevel, half, 0.35, 0.94],
    [1 - bevel * 0.3, half - bevel * 0.3, 0.7, 0.7],
    [1, half - bevel, 1, 0.1],
    [1, -half + bevel, 1, -0.1],
    [1 - bevel * 0.3, -half + bevel * 0.3, 0.7, -0.7],
    [1 - bevel, -half, 0.35, -0.94],
  ];
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  profile.forEach(([r, y, nr, ny], row) => {
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * TAU;
      const c = Math.cos(a);
      const s = -Math.sin(a);
      position.push(c * r, y, s * r);
      normal.push(c * nr, ny, s * nr);
      uv.push((i / around) * 4, (half - y) / (TAU / 4) + 0.1);
      if (row && i) {
        const b = row * (around + 1) + i;
        const t = b - around - 1;
        index.push(t - 1, b - 1, t, t, b - 1, b);
      }
    }
  });
  geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  geometry.setIndex(index);
  edges.set(thickness, geometry);
  return geometry;
}

const faces = new Map<number, BufferGeometry>();
function facesGeometry(thickness: number) {
  let geometry = faces.get(thickness);
  if (geometry) return geometry;
  const bevel = Math.min(0.035, thickness * 0.2);
  const disc = new CircleGeometry(1 - bevel, 96);
  const count = disc.attributes.position.count;
  const position = new Float32Array(count * 6);
  const normal = new Float32Array(count * 6);
  const uv = new Float32Array(count * 4);
  const index: number[] = [];
  for (const [side, up] of [[0, 1], [1, -1]] as const) {
    for (let i = 0; i < count; i++) {
      const x = disc.attributes.position.getX(i);
      const y = disc.attributes.position.getY(i);
      const k = side * count + i;
      position.set([x, (up * thickness) / 2, -y * up], k * 3);
      normal.set([0, up, 0], k * 3);
      uv.set([0.5 + x / 2, 0.5 - y / 2], k * 2);
    }
    for (const i of disc.index!.array) index.push(side * count + i);
  }
  geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("normal", new BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
  geometry.setIndex(index);
  faces.set(thickness, geometry);
  return geometry;
}

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const quaternion = new Quaternion();
const idle = new Euler();

/** The fruits of one chapter: a list of things with a place, and whatever moves differently. */
export class FruitSet {
  readonly group = new Group();
  private items: Item[] = [];
  private extra: ((cue: Cue) => void)[] = [];

  constructor(readonly id: FlavourId) {
    this.group.visible = false;
  }

  add(thing: Object3D, size: number, home: Vector3, turn: [number, number, number], options: Partial<Pick<Item, "spin" | "from" | "to" | "delay" | "phase">> = {}) {
    // Models carry their own scale, so they move inside a group.
    const object = new Group().add(thing);
    const item: Item = {
      object,
      size,
      home,
      turn: new Euler(...turn),
      spin: options.spin ?? v(0, 0, 0),
      from: options.from ?? v(home.x * 0.9, home.y * 0.5 - 3.4, 0.6),
      to: options.to ?? v(home.x * 0.7, home.y * 0.6 + 3.6, 0.8),
      delay: options.delay ?? this.items.length * 0.05,
      phase: options.phase ?? this.items.length * 1.7,
    };
    this.items.push(item);
    this.group.add(object);
    return item;
  }

  also(update: (cue: Cue) => void) {
    this.extra.push(update);
  }

  update(cue: Cue) {
    this.group.visible = cue.enter > 0.001 && cue.leave < 0.999;
    if (!this.group.visible) return;
    const narrow = 1 - cue.wide;
    const { close } = cue;
    const spread = (close ? close.spread : mix(1, 0.5, narrow)) * (1 + cue.apart);
    const rise = (close ? close.size * 0.84 : mix(1, 0.8, narrow)) * (1 + cue.apart);
    const grown = close ? close.size * 0.8 : mix(0.62, 1, cue.wide);
    const lift = close ? 0.06 : narrow * 0.12;
    for (const { object, home, turn, spin, from, to, delay, phase, size } of this.items) {
      const inn = 1 - (1 - clamp((cue.enter - delay * 0.6) / (1 - delay * 0.6 || 1))) ** 3;
      const out = clamp((cue.leave - delay * 0.4) / (1 - delay * 0.4 || 1)) ** 2;
      const bob = Math.sin(cue.time * 0.7 + phase) * 0.045;
      const place = Math.max(cue.can.y + home.y * rise + lift, close ? close.floor + size * grown * 0.8 : -Infinity);
      object.position.set(
        cue.can.x + (home.x * spread + from.x * (1 - inn) + to.x * out) * cue.side,
        place + bob + from.y * (1 - inn) + to.y * out + (cue.t - 0.5) * home.z * 0.16,
        home.z + from.z * (1 - inn) + to.z * out,
      );
      idle.set(
        turn.x + spin.x * cue.time + Math.sin(cue.time * 0.5 + phase) * 0.06 + (1 - inn) * 1.6,
        turn.y + spin.y * cue.time + out * 1.4 + (cue.t - 0.5) * 0.35,
        turn.z + spin.z * cue.time + Math.cos(cue.time * 0.43 + phase) * 0.06 - (1 - inn) * 0.9,
      );
      object.quaternion.setFromEuler(idle);
      object.scale.setScalar(size * grown);
    }
    for (const update of this.extra) update(cue);
  }
}

/** Turns a slice that lies flat towards the viewer. */
const FACING = Math.PI / 2;

export async function fruitSet(id: FlavourId, assets: Assets, leaf: Material, many: number): Promise<FruitSet> {
  const kit = new Kit(id, await assets.flavour(id), assets, leaf);
  const set = new FruitSet(id);
  const citrusLeaf = () => piece(assets, "leaf.citrus", leaf);
  const random = seeded(FLAVOUR_SEED[id]);

  // Places are given for a can on the right: the text stands at the lower left.
  if (id === "blood-orange") {
    set.add(kit.half(), 0.66, v(1.72, -1.16, 0.85), [1.02, -0.25, 0.35], { from: v(2.4, -2.4, 0.8) });
    set.add(kit.wholeFruit(), 0.56, v(2.0, -0.3, -0.72), [0.35, 0.2, -0.45], { spin: v(0, 0.1, 0) });
    set.add(citrusLeaf(), 0.5, v(1.72, 0.16, -0.55), [0.3, 0.4, 0.95]);
    set.add(kit.wholeFruit(), 0.27, v(-0.72, -1.5, 0.5), [-0.4, 0.2, 0.5], { spin: v(0, -0.12, 0.02) });
    ring(set, () => kit.slice(0.13), 7, 0.3, 1.14);
  }

  if (id === "pineapple") {
    const crown = new Group().add(piece(assets, "can.crown", leaf));
    set.also(({ enter, leave, time }) => {
      // The can grows the leaves of its fruit. The stage puts the crown on the lid.
      crown.scale.setScalar(Math.max(0.001, smooth(0.45, 1, enter) * (1 - smooth(0, 0.35, leave))) * (1 + 0.012 * Math.sin(time * 1.3)));
    });
    set.group.userData.crown = crown;
    set.add(kit.wholeFruit(), 0.76, v(1.56, -0.74, -0.35), [0.16, 0.6, -0.2], { spin: v(0, 0.06, 0), from: v(2.6, -3.2, 0) });
    set.add(kit.slice(0.24), 0.56, v(-1.24, -0.5, 0.35), [FACING - 0.35, 0.35, 0.2], { from: v(-2.2, -2.6, 0.8) });
    set.add(kit.slice(0.24), 0.4, v(0.98, -1.42, 0.95), [FACING - 0.6, -0.5, 0.4], { spin: v(0, 0, 0.1) });
    set.add(kit.slice(0.24), 0.27, v(-1.02, 0.36, -0.3), [FACING + 0.5, 0.4, 0.9], { spin: v(0.1, 0, 0.1) });
  }

  if (id === "lime") {
    // Slices that roll behind the can like wheels.
    for (let i = 0; i < 4; i++) {
      const slice = kit.slice(0.16);
      const wheel = new Group().add(slice);
      set.add(wheel, [0.96, 0.7, 0.5, 0.3][i], v([0.72, -0.86, 1.7, -1.62][i], [-0.12, -0.72, -1.12, 0.1][i], [-0.8, -0.35, 0.4, -0.2][i]), [0, 0, 0]);
      set.also(({ t, time }) => slice.quaternion.setFromEuler(idle.set(FACING - 0.16 + i * 0.05, (i % 2 ? 1 : -1) * (time * 0.16 + t * 2.4), 0, "XZY")));
    }
    set.add(kit.half(), 0.48, v(1.92, 0.5, 0.2), [1.1, 0.2, -0.45]);
    set.add(kit.wholeFruit(), 0.42, v(0.86, -1.5, 0.8), [1.2, 0.3, 0.6], { spin: v(-0.06, 0.1, 0) });
    set.add(kit.wholeFruit(), 0.3, v(-1.2, 0.62, -0.3), [0.3, 0.2, 1.15], { spin: v(0.05, 0.12, 0) });
    set.add(citrusLeaf(), 0.62, v(2.06, 0.98, -0.05), [0.5, -0.5, -0.4]);
    set.add(citrusLeaf(), 0.4, v(-1.34, 0.86, -0.2), [0.2, 0.3, 0.9]);
  }

  if (id === "blueberry") {
    set.add(kit.wholeFruit(), 0.5, v(1.42, -1.0, 0.9), [0.95, 0.2, -0.35], { spin: v(0.05, 0.08, 0) });
    set.add(kit.wholeFruit(), 0.36, v(-1.16, -0.2, 0.6), [0.7, 0.1, 0.5], { spin: v(-0.04, 0.09, 0) });
    set.add(piece(assets, "leaf.berry", leaf), 0.62, v(1.3, 0.62, 0.1), [0.4, 0.3, -1.1]);
    set.add(piece(assets, "leaf.berry", leaf), 0.46, v(-0.98, -1.2, 0.4), [0.7, -0.4, 1.0]);
    swarm(set, assets, kit.whole, many, random);
  }

  if (id === "passion-fruit") {
    set.add(kit.half(), 0.8, v(-1.1, -0.1, -0.45), [1.2, 0, 0.42], { from: v(-1.8, 2.6, 0), to: v(-3, 0.6, 0) });
    set.add(kit.half(), 0.72, v(1.34, -0.84, 0.5), [0.98, 0, -0.38], { from: v(2.6, -2, 0), to: v(3, -0.6, 0) });
    set.add(kit.wholeFruit(), 0.5, v(1.66, 0.52, -0.5), [0.5, 0.3, -0.5], { spin: v(0, 0.12, 0) });
    set.add(kit.half(), 0.3, v(-1.0, -1.32, 0.7), [0.75, 0.3, 0.6]);
    set.add(kit.wholeFruit(), 0.24, v(-1.86, 0.5, 0.1), [0.2, 0.3, 0.7], { spin: v(0.05, -0.12, 0) });
  }

  if (id === "dragon-fruit") {
    set.add(kit.half(), 1.3, v(0.1, -0.16, -0.92), [0, 0, -0.32], { from: v(0, -4.4, -0.2), to: v(0, 4.4, 0), delay: 0 });
    set.add(kit.wholeFruit(), 0.62, v(1.78, -0.82, 0.5), [0.35, 0.5, -0.55], { spin: v(0, 0.08, 0), from: v(2.6, -2.2, 0.6) });
    set.add(kit.slice(0.17), 0.44, v(-1.24, -0.92, 0.55), [FACING - 0.45, 0.3, 0.1], { spin: v(0, 0.12, 0) });
    set.add(kit.slice(0.17), 0.34, v(1.72, 0.56, 0.1), [FACING - 0.25, -0.5, 0.3], { spin: v(0, -0.14, 0) });
    set.add(kit.slice(0.17), 0.22, v(-1.62, 0.12, 0.3), [FACING - 0.2, 0.6, 0.1], { spin: v(0, 0.16, 0) });
  }
  return set;
}

const FLAVOUR_SEED: Record<FlavourId, number> = { "blood-orange": 1, pineapple: 2, lime: 3, blueberry: 4, "passion-fruit": 5, "dragon-fruit": 6 };

/** Slices that circle the can like the ring of a planet. */
function ring(set: FruitSet, make: () => Group, count: number, size: number, radius: number) {
  const slices = Array.from({ length: count }, make);
  slices.forEach((slice) => set.group.add(slice));
  const tilt = new Quaternion().setFromEuler(new Euler(0.4, 0, 0.1));
  const spin = new Quaternion();
  set.also(({ enter, leave, t, time, can, wide, side, apart, close }) => {
    const open = 1 - (1 - enter) ** 3;
    const r = radius * (close ? close.size * 1.08 : mix(0.8, 1, wide)) * mix(2.6, 1, open) * mix(1, 3.4, leave * leave) * (1 + apart * 2.4);
    slices.forEach((slice, i) => {
      const a = (i / count) * TAU + time * 0.16 + t * 1.5 + (1 - open) * 2.5 + leave * 1.5;
      slice.position.set(Math.cos(a) * r, Math.sin(a * 3 + time) * 0.05, Math.sin(a) * r).applyQuaternion(tilt);
      slice.position.add(can);
      if (!close) slice.position.x += 0.2 * wide * side;
      slice.position.y -= close ? close.size * 0.36 : mix(0.3, 0.42, wide);
      spin.setFromEuler(idle.set(0.5 + 0.35 * Math.sin(a * 2 + i), -a + time * 0.25, 0.4 * Math.cos(a + i * 2)));
      slice.quaternion.copy(tilt).multiply(spin);
      slice.scale.setScalar(size * (close ? close.size * 0.94 : mix(0.75, 1, wide)) * open);
    });
  });
}

/** Blueberries by the hundred. They rain slowly and leave room for the can. */
function swarm(set: FruitSet, assets: Assets, material: Material, count: number, random: (low?: number, high?: number) => number) {
  const { geometry, matrix } = assets.model("blueberry.small");
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const berries = Array.from({ length: count }, () => {
    const angle = random(0, TAU);
    const distance = 0.86 + random() ** 0.8 * 2.5;
    return { angle, distance, y: random(-2.7, 2.7), fall: random(0.05, 0.14), size: random(0.075, 0.165), turn: v(random(-1, 1), random(-1, 1), random(-1, 1)).normalize(), speed: random(-0.5, 0.5), late: random(0, 0.45) };
  });
  const placed = new Matrix4();
  const at = v(0, 0, 0);
  const scale = v(1, 1, 1);
  set.group.add(mesh);
  set.also(({ enter, leave, t, time, can, wide, side, close }) => {
    berries.forEach((berry, i) => {
      const here = smooth(berry.late, berry.late + 0.55, enter);
      const gone = smooth(berry.late * 0.6, berry.late * 0.6 + 0.6, leave);
      const a = berry.angle + time * 0.035 + t * 0.7;
      const y = ((((berry.y - time * berry.fall - t * 1.6) % 5.4) + 5.4) % 5.4) - 2.7;
      const r = berry.distance * mix(0.75, 1, wide) * (1 + 0.1 * Math.sin(y * 2 + berry.angle));
      let x = Math.cos(a) * r * 1.12;
      // The rain bends around the text, which stands at the bottom of the other side.
      if (x * side < 0) x *= mix(mix(0.62, 0.3, wide), 1, smooth(-0.1, 1.15, y));
      let z = Math.sin(a) * r * 0.55 + 0.05;
      // Nothing touches the can, and nothing hides its front.
      const near = Math.hypot(x, z);
      if (near < 0.82) {
        x *= 0.82 / near;
        z *= 0.82 / near;
      }
      if (z > 0) x = Math.sign(x) * Math.max(Math.abs(x), 0.72 + z * 0.1);
      at.set(can.x + x, y + (1 - here) * 5.5 - gone * 5.5, z);
      quaternion.setFromAxisAngle(berry.turn, berry.angle * 3 + time * berry.speed);
      // When the text has no side of its own, the berries end above it.
      const seen = close ? smooth(close.floor + 0.05, close.floor + 0.4, at.y) : mix(smooth(-0.75, -0.35, at.y), 1, wide);
      scale.setScalar(berry.size * seen + 1e-4);
      mesh.setMatrixAt(i, placed.compose(at, quaternion, scale).multiply(matrix));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
}

/** Six thick slices that together have the shape of the can. */
export class Stack {
  readonly group = new Group();
  private pucks: Group[] = [];
  static readonly HEIGHT = 2.5;

  async load(ids: readonly FlavourId[], assets: Assets, leaf: Material) {
    const thickness = Stack.HEIGHT / ids.length / 0.53;
    for (const id of ids) {
      const puck = new Kit(id, await assets.flavour(id), assets, leaf).slice(thickness);
      puck.scale.setScalar(0.527);
      this.pucks.push(puck);
      this.group.add(puck);
    }
  }

  /** gap: space between the slices. Returns how far lid and base move away from the middle. */
  spread(gap: number, time: number) {
    const count = this.pucks.length;
    const step = Stack.HEIGHT / count + gap;
    this.pucks.forEach((puck, i) => {
      const k = (count - 1) / 2 - i;
      puck.position.set(0, k * step, 0);
      const loose = Math.min(1, gap * 4);
      puck.rotation.set(Math.sin(time * 0.5 + i) * 0.05 * loose, i * 0.7 + time * 0.12 * (i % 2 ? 1 : -1) * loose + gap * 1.5, Math.cos(time * 0.4 + i * 2) * 0.05 * loose);
    });
    return (gap * count) / 2;
  }
}
