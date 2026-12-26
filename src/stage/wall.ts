import { type Color, Group, Mesh, PlaneGeometry, type Vector3 } from "three";
import type { FlavourId } from "@/content";
import type { Assets } from "./assets";
import { piece } from "./can";
import { letterMaterial, wallMaterial, wallUniforms } from "./materials";
import { clamp, settle } from "./math";

export type WordId = FlavourId | "skal";
export const WALL_Z = -1.5;

/** Height of the capitals in font sizes. */
const CAPITAL = 0.7;

/** Where a word stands. */
export interface Place {
  /** Width of the window at the depth of the wall. */
  width: number;
  /** Middle of the word. */
  y: number;
  /** Turned like the word on the can, along one edge of the window: -1 left, 1 right. 0 is level. */
  edge: number;
  /** Longest word an upright one may be. */
  room: number;
  /** Where the can hangs in front of a level word. The letters make way for it. Without a number they stay together. */
  split?: number;
}

/** The wall and the words that push out of it. */
export class Wall {
  readonly group = new Group();
  readonly uniforms = wallUniforms();
  readonly letterUniforms = { ...this.uniforms, uFrom: wallUniforms().uFrom, uTo: wallUniforms().uTo };
  private words = new Map<WordId, Group>();
  private material = letterMaterial(this.letterUniforms);

  constructor(private assets: Assets) {
    const wall = new Mesh(new PlaneGeometry(60, 40), wallMaterial(this.uniforms));
    wall.position.z = WALL_Z;
    wall.receiveShadow = true;
    this.group.add(wall);
  }

  paint(from: { wall: Color; letters: Color }, to: { wall: Color; letters: Color }, flood: number) {
    this.uniforms.uFrom.value.copy(from.wall);
    this.uniforms.uTo.value.copy(to.wall);
    this.letterUniforms.uFrom.value.copy(from.letters);
    this.letterUniforms.uTo.value.copy(to.letters);
    this.uniforms.uFlood.value = flood;
  }

  word(id: WordId) {
    let group = this.words.get(id);
    if (!group) {
      group = new Group();
      for (let i = 0; this.assets.models.has(`word.${id}.${i}`); i++) group.add(piece(this.assets, `word.${id}.${i}`, this.material));
      group.position.z = WALL_Z;
      group.visible = false;
      this.words.set(id, group);
      this.group.add(group);
    }
    return group;
  }

  /** Left and right edge of every letter, in font sizes from the middle of the word. */
  private boxes(id: WordId) {
    const group = this.word(id);
    let boxes = group.userData.boxes as { low: number; high: number }[] | undefined;
    if (!boxes) {
      boxes = group.children.map((child) => {
        const mesh = child as Mesh;
        mesh.geometry.computeBoundingBox();
        const { min, max } = mesh.geometry.boundingBox!;
        child.userData.x = child.position.x;
        child.userData.z = child.position.z;
        return { low: min.x * mesh.scale.x + mesh.position.x, high: max.x * mesh.scale.x + mesh.position.x };
      });
      group.userData.boxes = boxes;
    }
    return boxes;
  }

  /**
   * out: 0 the word is hidden in the wall, 1 it stands out. The letters move one after
   * the other.
   */
  show(id: WordId, out: number, { width, y, edge, room, split }: Place) {
    const group = this.word(id);
    group.visible = out > 0.001;
    if (!group.visible) return;
    const upright = edge !== 0;
    const boxes = this.boxes(id);
    const low = boxes[0].low;
    const word = boxes[boxes.length - 1].high - low;
    const gap = split === undefined ? 0 : 1.12;
    const size = upright ? Math.min(room / word, width * 0.24) : Math.min(width * 0.92, 10) / (word + gap);
    // The can stands between the two letters where the opening is closest to it.
    let after = boxes.length;
    let best = Infinity;
    for (let k = 1; k < boxes.length && split !== undefined; k++) {
      const middle = ((boxes[k - 1].high + boxes[k].low) / 2 - low + gap / 2 - (word + gap) / 2) * size;
      if (Math.abs(middle - split) < best) {
        best = Math.abs(middle - split);
        after = k;
      }
    }
    group.scale.setScalar(size);
    group.rotation.z = upright ? Math.PI / 2 : 0;
    group.position.set(edge * (width * 0.46 - (size * CAPITAL) / 2), y, WALL_Z);
    const count = group.children.length;
    group.children.forEach((letter, i) => {
      const own = clamp(out * (1 + count * 0.09) - i * 0.09);
      letter.position.z = letter.userData.z - 0.2 + 0.27 * settle(own, 1.1);
      letter.position.x = letter.userData.x - (low + word / 2) - (i < after ? gap / 2 : -gap / 2);
      letter.visible = own > 0.01;
    });
  }

  /** Middle of a letter in the scene. */
  letterAt(id: WordId, index: number, above: number, out: Vector3) {
    const group = this.word(id);
    const box = this.boxes(id)[index];
    const letter = group.children[index];
    out.set((box.low + box.high) / 2 + letter.position.x - letter.userData.x, above, 0.16);
    return group.localToWorld(out);
  }
}
