import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, type Material, Mesh, MeshBasicMaterial, Sphere, Vector3 } from "three";
import type { FlavourId } from "@/content";
import type { Assets } from "./assets";
import { type LabelMaterial, labelMaterial, metalMaterial, foilMaterial } from "./materials";
import { createStrip, type Ring, shapeStrip, stripIndex, turnOf } from "./peel";
import rings from "./wall.json";

/** Middle of the can, so that it turns around its centre. */
export const CAN_MIDDLE = 1.337;
export const CAN_RADIUS = 0.53;

export function piece(assets: Assets, name: string, material: Material, shadow = true) {
  const { geometry, matrix } = assets.model(name);
  const mesh = new Mesh(geometry, material);
  matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
  mesh.castShadow = mesh.receiveShadow = shadow;
  return mesh;
}

/** One can: printed wall, lid with tab, base. */
export class Can {
  readonly group = new Group();
  readonly label: LabelMaterial;
  readonly body: Mesh;
  /** Lid, tab and base: they stay when the wall is taken away. */
  readonly lid = new Group();
  readonly base: Mesh;
  readonly tab = new Group();
  private mouth = new Group();
  private inside: Mesh;
  flavour: FlavourId | null = null;

  constructor(private assets: Assets, metal: { plain: Material; lid: Material } = canMetal(assets)) {
    this.label = labelMaterial(assets.shared.dew);
    this.body = piece(assets, "can.body", this.label);
    this.base = piece(assets, "can.base", metal.plain);
    const tab = piece(assets, "can.tab", metal.plain);
    const mouth = piece(assets, "can.mouth", metal.lid, false);
    mouth.receiveShadow = true;
    // The tab turns around its rivet, the mouth around its edge next to the rivet.
    this.tab.position.set(0, 2.618, 0.09);
    tab.position.sub(this.tab.position);
    this.tab.add(tab);
    this.mouth.position.set(0, 2.6, 0.06);
    mouth.position.sub(this.mouth.position);
    this.mouth.add(mouth);
    const { geometry, matrix } = assets.model("can.mouth");
    this.inside = new Mesh(geometry, new MeshBasicMaterial({ color: "#0b0405" }));
    matrix.decompose(this.inside.position, this.inside.quaternion, this.inside.scale);
    this.inside.position.y -= 0.02;
    this.lid.add(piece(assets, "can.rim", metal.plain), piece(assets, "can.panel", metal.lid), this.tab, this.mouth, this.inside);
    this.group.add(this.body, this.base, this.lid);
    for (const child of this.group.children) child.position.y -= CAN_MIDDLE;
  }

  async wear(id: FlavourId) {
    this.flavour = id;
    const textures = await this.assets.flavour(id);
    if (this.flavour === id) this.label.wear(textures);
  }

  /** 0: closed, 1: open with the tab folded back. */
  open(amount: number) {
    const lift = Math.min(1, amount / 0.55);
    const back = Math.max(0, (amount - 0.6) / 0.4);
    this.tab.rotation.x = 1.15 * Math.sin((lift * Math.PI) / 2) * (1 - back * 0.86);
    this.mouth.rotation.x = 1.25 * Math.max(0, (amount - 0.3) / 0.35 > 1 ? 1 : (amount - 0.3) / 0.35);
  }
}

export function canMetal(assets: Assets) {
  return { plain: metalMaterial(), lid: metalMaterial(assets.shared.lidNormal) };
}

/** The printed wall while it comes off in one long strip. */
export class Peel {
  readonly group = new Group();
  readonly label: LabelMaterial;
  private strip = createStrip();
  private geometry = new BufferGeometry();
  private last = -1;

  constructor(assets: Assets) {
    this.label = labelMaterial(assets.shared.dew, 0);
    const { position, normal, uv } = this.strip;
    this.geometry.setAttribute("position", new BufferAttribute(position, 3).setUsage(DynamicDrawUsage));
    this.geometry.setAttribute("normal", new BufferAttribute(normal, 3).setUsage(DynamicDrawUsage));
    this.geometry.setAttribute("uv", new BufferAttribute(uv, 2).setUsage(DynamicDrawUsage));
    this.geometry.setIndex(new BufferAttribute(stripIndex(this.strip), 1));
    this.geometry.boundingSphere = new Sphere(new Vector3(0, 0, 0), 12);
    const outside = new Mesh(this.geometry, this.label);
    const inside = new Mesh(this.geometry, foilMaterial());
    outside.castShadow = outside.receiveShadow = inside.castShadow = inside.receiveShadow = true;
    this.group.add(outside, inside);
    this.group.position.y = -CAN_MIDDLE;
    this.group.visible = false;
  }

  /** progress 0..1; returns the rotation the can needs so that the knife stays in place. */
  shape(progress: number, sway: number) {
    const now = progress + sway * 1e-3;
    if (Math.abs(now - this.last) > 1e-6) {
      this.last = now;
      shapeStrip(this.strip, rings as Ring[], progress, sway);
      for (const name of ["position", "normal", "uv"]) this.geometry.getAttribute(name).needsUpdate = true;
    }
    return turnOf(progress);
  }
}
