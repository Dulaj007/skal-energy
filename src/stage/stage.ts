import { Color, Group, InstancedMesh, type Material, Matrix4, Mesh, NoToneMapping, type Object3D, PCFShadowMap, PerspectiveCamera, Quaternion, Scene, SphereGeometry, TorusGeometry, Vector2, Vector3, WebGLRenderer } from "three";
import { FLAVOUR_IDS, FLAVOURS, type FlavourId, type World } from "@/content";
import { Assets } from "./assets";
import { Can, CAN_MIDDLE, canMetal, Peel } from "./can";
import { type Frame, FOV, shelf, tallAt, type View } from "./frame";
import { type Cue, FruitSet, fruitSet, Stack } from "./fruits";
import { Light, softenShadows } from "./light";
import { leafMaterial, shared, sprayMaterial } from "./materials";
import { clamp, damp, mix, ramp, seeded, settle, smooth, TAU } from "./math";
import { Post } from "./post";
import { FAR, FIRST_FLAVOUR, INSIDE, mixPose, OPEN, PACK, type Pose, SHOTS, STACK_GAP, stackOpen } from "./shots";
import { sideOf } from "./sides";
import { momentAt, type Moment, type Span } from "./timeline";
import { Wall } from "./wall";

export interface StageOptions {
  canvas: HTMLCanvasElement;
  /** No movement by itself for people who asked their system for less motion. */
  calm: boolean;
  onProgress?: (done: number) => void;
  /** Called with the chapter the picture belongs to. */
  onChapter?: (index: number) => void;
  /** Called for every picture. */
  onFrame?: (moment: Moment) => void;
}

interface Paint {
  wall: Color;
  letters: Color;
  glow: Color;
}

/** Height of the camera in front of the row of cans. */
const ROW_EYE = 0;
/** Distance of the camera from that row. */
const ROW_FAR = 8.6;
const WHITE = new Color("#ffffff");
const paints = new Map<World, Paint>();
function paint(world: World): Paint {
  let p = paints.get(world);
  if (!p) paints.set(world, (p = { wall: new Color(world.wall), letters: new Color(world.letters), glow: new Color(world.glow) }));
  return p;
}

/** The whole picture behind the page. It has one input, the scroll position, and one clock. */
export class Stage {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
  private assets: Assets;
  private light: Light;
  private post: Post;
  private wall!: Wall;
  private can!: Can;
  private peel!: Peel;
  private stack = new Stack();
  private row: Can[] = [];
  private ring!: Mesh;
  private spray!: InstancedMesh;
  private leaf!: Material;
  private sets = new Map<number, FruitSet>();
  private spans: Span[] = [];
  private moment: Moment = { cursor: 0, within: [] };
  private pose: Pose = SHOTS[0].pose(0, { wide: 1, aspect: 1.6 });
  private wide = 1;
  private window: Frame = { width: 1, height: 1, full: 1, free: [], below: 0, low: false };
  private ratio = 1;
  private frame = 0;
  private last = 0;
  private time = 0;
  private scroll = 0;
  private speed = 0;
  private born = -1;
  private chapter = -1;
  private slow = 0;
  private quick = 0;
  private pointer = new Vector2();
  private look = new Vector2();
  private lifted = -1;
  private lift = FLAVOUR_IDS.map(() => 0);
  private alive = true;
  private quality: "high" | "low";
  private glow = new Color();
  private roomColor = new Color();

  constructor(private options: StageOptions) {
    softenShadows();
    const renderer = new WebGLRenderer({ canvas: options.canvas, antialias: false, powerPreference: "high-performance", alpha: false, stencil: false });
    this.renderer = renderer;
    const small = Math.min(window.innerWidth, window.innerHeight) < 600;
    this.quality = small || (navigator.hardwareConcurrency ?? 8) < 6 ? "low" : "high";
    renderer.toneMapping = NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    this.assets = new Assets(renderer, small);
    this.light = new Light(renderer, this.quality === "high" ? 2048 : 1024);
    this.post = new Post(renderer, this.quality === "high" ? 4 : 2);
    this.scene.add(this.light.group);
    // Fruits and wall get little light from the studio, metal takes all of it.
    this.scene.environment = this.light.environment;
    this.scene.environmentIntensity = 0.3;
    shared.studio = this.light.environment;
    this.ratio = Math.min(window.devicePixelRatio, this.quality === "high" ? 2 : 1.75);
  }

  /** Loads what the first screen needs, shows it, and gets the rest afterwards. */
  async start() {
    const { assets } = this;
    await assets.start(FLAVOUR_IDS[0], (done) => this.options.onProgress?.(done));
    if (!this.alive) return;
    this.leaf = leafMaterial(assets.shared);
    this.wall = new Wall(assets);
    const metal = canMetal(assets);
    this.can = new Can(assets, metal);
    this.peel = new Peel(assets);
    this.scene.add(this.wall.group, this.can.group, this.peel.group, this.stack.group);
    this.stack.group.visible = false;
    this.ring = new Mesh(new TorusGeometry(1, 0.36, 24, 64), metal.plain);
    this.ring.castShadow = true;
    this.ring.visible = false;
    this.scene.add(this.ring);
    this.makeSpray();
    await this.can.wear(FLAVOUR_IDS[0]);
    await this.addSet(0);
    if (!this.alive) return;
    this.update(0);
    await this.warm(this.can.group, this.peel.group, this.ring, this.spray, ...[...this.sets.values()].map((set) => set.group));
    if (!this.alive) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
    void this.rest(metal);
  }

  private async rest(metal: ReturnType<typeof canMetal>) {
    for (let i = 1; i < FLAVOUR_IDS.length && this.alive; i++) {
      await this.addSet(i);
      await this.warm(this.sets.get(i)?.group);
    }
    if (!this.alive) return;
    await this.stack.load(FLAVOUR_IDS, this.assets, this.leaf);
    await this.warm(this.stack.group);
    for (const id of FLAVOUR_IDS) {
      if (!this.alive) return;
      const can = new Can(this.assets, metal);
      await can.wear(id);
      can.group.visible = false;
      this.scene.add(can.group);
      this.row.push(can);
      await this.warm(can.group);
    }
  }

  /**
   * Compiles the shaders of new things and draws them once out of sight. Otherwise the
   * browser does that work in the moment they first appear, in the middle of a transition.
   */
  private async warm(...things: (Object3D | undefined)[]) {
    if (!this.alive) return;
    await this.post.compile(this.scene, this.camera);
    if (!this.alive) return;
    const undo: (() => void)[] = [];
    for (const thing of things) {
      thing?.traverse((part) => {
        const { visible, frustumCulled } = part;
        undo.push(() => Object.assign(part, { visible, frustumCulled }));
        part.visible = true;
        part.frustumCulled = false;
      });
    }
    this.post.rehearse(this.scene, this.camera);
    undo.forEach((back) => back());
  }

  private async addSet(index: number) {
    const set = await fruitSet(FLAVOUR_IDS[index], this.assets, this.leaf, this.quality === "high" ? 190 : 100);
    if (!this.alive) return;
    this.sets.set(index, set);
    const crown = set.group.userData.crown as Group | undefined;
    if (crown) {
      crown.position.set(0, 2.6 - CAN_MIDDLE, 0);
      crown.scale.setScalar(0.001);
      this.can.group.add(crown);
    }
    this.scene.add(set.group);
  }

  private makeSpray() {
    this.spray = new InstancedMesh(new SphereGeometry(1, 12, 10), sprayMaterial(), 150);
    this.spray.frustumCulled = false;
    this.spray.visible = false;
    this.scene.add(this.spray);
  }

  /** Tells the stage where the chapters of the page are. */
  measure(spans: Span[]) {
    this.spans = spans;
  }

  resize(frame: Frame = this.window) {
    this.window = frame;
    const { width, height, full } = frame;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(width, full, false);
    this.post.setSize(Math.round(width * this.ratio), Math.round(full * this.ratio));
    this.camera.aspect = width / height;
    // Everything is arranged in the part above the address bar. Below it the picture goes on.
    if (full > height) this.camera.setViewOffset(width, height, 0, 0, width, full);
    else this.camera.clearViewOffset();
    this.wide = smooth(0.55, 1.45, this.camera.aspect);
  }

  /** The window as chapter i sees it. */
  private view(i: number): View {
    return { wide: this.wide, aspect: this.camera.aspect, free: this.window.free[i], low: this.window.low };
  }

  point(x: number, y: number) {
    this.pointer.set((x / this.window.width) * 2 - 1, 1 - (y / this.window.height) * 2);
  }

  /** Lifts a can out of the row. */
  highlight(index: number) {
    this.lifted = index;
  }

  /** Where the cans of the row are on the screen, for the buttons on top of them. */
  places(): { x: number; y: number; width: number; height: number }[] {
    const { width, height, below } = this.window;
    const free = this.window.free[PACK];
    if (free) return shelf({ width, height, free, below });
    const pixels = height / tallAt(ROW_FAR);
    const stepX = Math.min(1.24, (tallAt(ROW_FAR) * this.camera.aspect * 0.94) / FLAVOUR_IDS.length);
    return FLAVOUR_IDS.map((_, i) => ({
      x: width / 2 + (i - (FLAVOUR_IDS.length - 1) / 2) * stepX * pixels,
      y: height / 2 - 0.12 * pixels,
      width: stepX * pixels,
      height: 2.72 * Math.min(0.78, stepX * 0.66) * pixels,
    }));
  }

  /** A picture of the row with the flavours of a pack in it, without the page on top. */
  async photo(pack: readonly FlavourId[]): Promise<Blob | null> {
    if (this.row.length < pack.length || !pack.length) return null;
    await Promise.all(pack.map((id, i) => this.row[i].wear(id)));
    this.lifted = -1;
    this.update(0);
    this.draw();
    // The picture has to be read in the same moment in which it was drawn.
    const file = new Promise<Blob | null>((resolve) => this.options.canvas.toBlob(resolve, "image/png"));
    await Promise.all(FLAVOUR_IDS.map((id, i) => this.row[i]?.wear(id)));
    return file;
  }

  private visible(z = 0) {
    const height = tallAt(this.pose.cz - z);
    return { height, width: height * this.camera.aspect };
  }

  private tick = (now: number) => {
    if (!this.alive) return;
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (document.hidden) return;
    this.watch(dt);
    this.update(dt);
    this.draw();
  };

  /** Draws fewer pixels when a computer cannot keep up, and more again when it can. */
  private watch(dt: number) {
    if (this.time < 3) return;
    this.slow = dt > 1 / 42 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    this.quick = dt < 1 / 56 ? this.quick + 1 : 0;
    const most = Math.min(window.devicePixelRatio, this.quality === "high" ? 2 : 1.75);
    if (this.slow > 24 && this.ratio > 0.7) this.ratio = Math.max(0.7, this.ratio * 0.84);
    else if (this.quick > 900 && this.ratio < most) this.ratio = Math.min(most, this.ratio * 1.1);
    else return;
    this.slow = this.quick = 0;
    this.resize();
  }

  private update(dt: number) {
    const { calm } = this.options;
    if (!calm) this.time += dt;
    else this.time = 4;
    shared.time.value = this.time;
    const target = window.scrollY;
    const before = this.scroll;
    // Far jumps (a click in the menu) must not play the whole film in between.
    this.scroll = calm || Math.abs(target - before) > this.window.height * 6 ? target : damp(before, target, 9, dt);
    this.speed = damp(this.speed, dt > 0 ? (this.scroll - before) / this.window.height / dt : 0, 5, dt);
    momentAt(this.spans, this.scroll, this.window.height, this.moment);
    if (this.born < 0) this.born = this.time;
    const birth = calm ? 1 : clamp((this.time - this.born) / 2.1);

    const { cursor, within } = this.moment;
    const from = Math.min(Math.floor(cursor), SHOTS.length - 1);
    const to = Math.min(from + 1, SHOTS.length - 1);
    const g = cursor - from;
    const a = SHOTS[from];
    const b = SHOTS[to];
    const eased = smooth(0, 1, g);
    const pose = mixPose(a.pose(within[from] ?? 0, this.view(from)), b.pose(within[to] ?? 0, this.view(to)), eased, this.pose);

    const chapter = Math.round(cursor);
    if (chapter !== this.chapter) {
      this.chapter = chapter;
      this.options.onChapter?.(chapter);
    }

    // The pointer moves the camera a little, which shows that the scene has depth.
    const reach = calm ? 0 : 1;
    this.look.x = damp(this.look.x, this.pointer.x * reach, 3, dt);
    this.look.y = damp(this.look.y, this.pointer.y * reach, 3, dt);
    const depth = Math.min(1, pose.cz / 8);
    this.camera.position.set(pose.cx + this.look.x * 0.28 * depth, pose.cy + this.look.y * 0.18 * depth, pose.cz);
    this.camera.lookAt(pose.tx, pose.ty, pose.tz);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    this.options.onFrame?.(this.moment);
    this.updateWall(a, b, g, birth);
    this.updateCan(from, to, g, pose, birth);
    this.updateFruits(cursor, within, pose, birth);
    this.updateRow(cursor);
    this.updateEnd(cursor, within[OPEN] ?? 0, pose);
    this.light.update();
  }

  private updateWall(a: (typeof SHOTS)[number], b: (typeof SHOTS)[number], g: number, birth: number) {
    const { wall, light } = this;
    const flood = a.world === b.world ? 0 : ramp(0.1, 0.86, g) ** 1.5;
    const pa = paint(a.world);
    const pb = paint(b.world);
    wall.paint(pa, pb, flood);
    wall.uniforms.uCentre.value.set(this.pose.x * 1.1, this.pose.y);
    const skinA = this.can.flavour && this.sets.has(FLAVOUR_IDS.indexOf(a.flavour)) ? a.flavour : FLAVOUR_IDS[0];
    const skinB = this.sets.has(FLAVOUR_IDS.indexOf(b.flavour)) ? b.flavour : skinA;
    void this.assets.flavour(skinA).then((t) => (wall.uniforms.uFromSkin.value = t.skinNormal));
    void this.assets.flavour(skinB).then((t) => (wall.uniforms.uToSkin.value = t.skinNormal));
    wall.uniforms.uFromDepth.value = a.relief;
    wall.uniforms.uToDepth.value = b.relief;

    const seen = clamp(flood * 1.4);
    this.roomColor.lerpColors(pa.wall, pb.wall, seen);
    const room = mix(a.room, b.room, g);
    light.reflect(this.roomColor, room);
    light.fill.color.copy(this.roomColor).lerp(WHITE, 0.22);
    light.fill.intensity = 1.05 * room;
    this.glow.lerpColors(pa.glow, pb.glow, seen);
    shared.glow.value.copy(this.glow);
    shared.glowPower.value = mix(a.glow, b.glow, smooth(0.2, 0.9, g)) * birth;
    shared.back.value.copy(light.backward).transformDirection(this.camera.matrixWorldInverse);
    light.key.position.x = this.pose.lx;
    light.key.intensity = 330 * mix(a.key, b.key, g) * (0.15 + 0.85 * birth);
    light.rim.color.copy(this.glow);
    light.edge.color.copy(this.glow);
    light.rim.intensity = 2.6 * mix(a.glow, b.glow, g) ** 0.5;
    light.edge.intensity = 1.5 * mix(a.glow, b.glow, g) ** 0.5;
    light.tint(this.glow, 0.8);
    this.scene.environmentRotation.y = Math.sin(this.time * 0.12) * 0.22;

    const { width, height } = this.visible(-1.4);
    // Where the can covers the wall, seen from the camera.
    const { x, cx, cz } = this.pose;
    const split = cx + ((x - cx) * (cz + 1.4)) / cz;
    const words = new Map<string, number>();
    if (a.word) words.set(a.word, a.word === b.word ? 1 : 1 - smooth(0.02, 0.5, g));
    if (b.word && b !== a) words.set(b.word, a.word === b.word ? 1 : smooth(0.48, 1, g));
    for (const id of ["skal", ...FLAVOUR_IDS] as const) {
      const brand = id === "skal";
      const out = (words.get(id) ?? 0) * (brand ? smooth(0.1, 0.9, birth) : 1);
      const flavour = brand ? 0 : FLAVOUR_IDS.indexOf(id);
      const end = brand && this.moment.cursor > PACK;
      const free = this.window.free[brand ? (end ? OPEN : 0) : flavour + FIRST_FLAVOUR];
      const level = { width, edge: 0, room: 0 };
      // Below the menu of a low window there has to be room for the ring.
      if (!free) wall.show(id, out, { ...level, y: height * (end && this.window.low ? 0.09 : brand ? 0.17 : 0.21), split });
      else if (end) {
        // As wide as the window, with room for the ring above it. It comes when the camera is back from the lid.
        const size = (width * 0.92) / 5.2;
        wall.show(id, out * smooth(0.4, 0.66, this.moment.within[OPEN] ?? 0), { ...level, y: (0.5 - free.top) * height - size * 0.96 });
      } else if (this.camera.aspect > 1) wall.show(id, out, { ...level, y: height * 0.21, split });
      else {
        // Upright next to the can, on the side it leaves free.
        const room = (free.bottom - free.top) * height;
        wall.show(id, out, { ...level, edge: -sideOf(flavour), room: room * 0.96, y: (0.5 - (free.top + free.bottom) / 2) * height });
      }
    }
  }

  private updateCan(from: number, to: number, g: number, pose: Pose, birth: number) {
    const { can, peel } = this;
    const { calm } = this.options;
    const drop = 1 - settle(ramp(0, 0.85, birth), 1.1);
    const float = calm ? 0 : Math.sin(this.time * 0.8) * 0.035;
    const wave = calm ? 0 : Math.sin(this.time * 0.5) * 0.02;
    can.group.position.set(pose.x, pose.y + float + drop * 4.2, pose.z);
    can.group.scale.setScalar(pose.scale);

    const now = SHOTS[from].flavour;
    const next = SHOTS[to].flavour;
    const changes = now !== next || (from === INSIDE - 1 && to === INSIDE);
    const toStack = to === INSIDE && from !== INSIDE;
    let spin = pose.ry - drop * 3;
    const p = ramp(0.12, 0.8, g);
    const peeling = changes && from >= FIRST_FLAVOUR && to <= INSIDE && g > 0.1 && g < 0.999;
    peel.group.visible = peeling;
    if (peeling) {
      const sway = calm ? 0 : clamp(-this.speed * 0.5 + Math.sin(this.time * 1.7) * 0.25, -1.2, 1.2);
      const turn = peel.shape(p, sway) - TAU;
      const fall = ramp(0.78, 1, g);
      const blend = smooth(0.0, 0.12, g);
      const home = smooth(0.8, 1, g);
      const whole = Math.round(turn / TAU) * TAU;
      spin = mix(mix(pose.ry, turn, blend), whole + pose.ry, home);
      peel.group.position.set(pose.x + fall * 0.5, can.group.position.y - fall * fall * 6.5, pose.z + fall * 0.4);
      // Every movement of the can has to be in here, too, or the metal pokes through the skin.
      peel.group.rotation.set(pose.rx * (1 - fall), fall > 0 ? turn - fall * 1.2 : spin, pose.rz + wave + fall * 0.5, "ZXY");
      peel.group.scale.setScalar(pose.scale);
      peel.group.children.forEach((child) => (child.position.y = -CAN_MIDDLE));
      void this.assets.flavour(now).then((t) => peel.label.wear(t));
    } else if (changes && from >= FIRST_FLAVOUR && to <= INSIDE && g < 0.5) {
      spin = mix(pose.ry, peel.shape(0, 0) - TAU, smooth(0, 0.12, g));
    }
    const skin = peeling && !toStack ? next : changes && g >= 0.999 && !toStack ? next : now;
    if (can.flavour !== skin) void can.wear(skin);
    can.group.rotation.set(pose.rx, spin, pose.rz + wave, "ZXY");

    // Below the last peel there is no can, only fruit.
    const cursor = this.moment.cursor;
    const bare = (toStack && peeling) || (cursor >= INSIDE - 0.001 && cursor < PACK);
    can.body.visible = !bare;
    can.group.visible = cursor < PACK - 0.02 || cursor > PACK + 0.02;
    this.stack.group.visible = bare && this.row.length > 0;
    const within = this.moment.within[INSIDE] ?? 0;
    const gap = bare ? STACK_GAP * stackOpen(within) * (1 - smooth(PACK - 1, PACK - 0.6, cursor)) + 0.02 * smooth(0.9, 1, g) * (toStack ? 1 : 0) : 0;
    const away = this.stack.group.visible ? this.stack.spread(gap, calm ? 0 : this.time) : 0;
    can.lid.position.y = -CAN_MIDDLE + away;
    can.base.position.y = (can.base.userData.y ??= can.base.position.y) - away;
    this.stack.group.position.copy(can.group.position);
    this.stack.group.rotation.copy(can.group.rotation);
    this.stack.group.scale.copy(can.group.scale);
    this.stack.group.translateY(-0.045 * pose.scale);
  }

  private updateFruits(cursor: number, within: number[], pose: Pose, birth: number) {
    const at = new Vector3(pose.x, pose.y, pose.z);
    const tall = tallAt(FAR);
    const half = (tall * this.camera.aspect) / 2;
    this.sets.forEach((set, i) => {
      const own = i + FIRST_FLAVOUR;
      const cue: Cue = { enter: smooth(own - 0.72, own, cursor), leave: smooth(own + 0.02, own + 0.7, cursor), t: within[own] ?? 0, time: this.time, can: at, wide: this.wide, side: sideOf(i), apart: 0 };
      // The fruits of the first flavour are also the ones around the can on the first screen.
      const free = this.window.free[i === 0 && cursor < 1 ? 0 : own];
      if (free) cue.close = { spread: Math.min(half * 0.4, pose.scale * 1.15), size: pose.scale, floor: (0.5 - free.bottom) * tall };
      if (i === 0) {
        // The first fruits are already there when the page opens.
        cue.enter = smooth(0.25, 1, birth);
        cue.t = cursor * 0.35 + cue.t * 0.3;
        cue.apart = smooth(0.1, 0.9, cursor) * (1 - smooth(1.1, 1.9, cursor));
      }
      set.update(cue);
      const crown = set.group.userData.crown as Group | undefined;
      if (crown) crown.visible = set.group.visible;
    });
  }

  private updateRow(cursor: number) {
    if (!this.row.length) return;
    const enter = cursor - (PACK - 1);
    const leave = cursor - PACK;
    const visible = enter > 0.15 && leave < (this.window.free[PACK] ? 0.75 : 0.95);
    const places = this.places();
    const { width, height } = this.window;
    const pixels = height / tallAt(ROW_FAR);
    // Where names and counters stand close to the cans, both have to come and go with the page.
    const page = this.window.free[PACK] ? tallAt(ROW_FAR) * (clamp(leave) * (1 + clamp(leave)) - clamp(1 - enter)) : null;
    this.row.forEach((can, i) => {
      can.group.visible = visible;
      if (!visible) return;
      const x = (places[i].x - width / 2) / pixels;
      const y = ROW_EYE + (height / 2 - places[i].y) / pixels;
      const scale = places[i].height / pixels / 2.72;
      const inn = 1 - (1 - ramp(0.3 + i * 0.05, 0.75 + i * 0.05, enter)) ** 3;
      const out = ramp(0.05 + i * 0.05, 0.6 + i * 0.05, leave) ** 2;
      this.lift[i] = damp(this.lift[i], this.lifted === i ? 1 : 0, 10, 1 / 60);
      const up = this.lift[i];
      const float = this.options.calm ? 0 : Math.sin(this.time * 0.9 + i * 1.1) * 0.02;
      const way = page === null ? (1 - inn) * -5 + out * 5 : page - (1 - inn) * 1.4;
      can.group.position.set(x, y + way + float + up * 0.12, up * 0.5);
      can.group.scale.setScalar(scale);
      can.group.rotation.set(0.1 + up * 0.1, (1 - inn) * 4 + out * 3 + up * 0.35 + (this.options.calm ? 0 : Math.sin(this.time * 0.4 + i) * 0.1), -0.04 - up * 0.05, "ZXY");
    });
  }

  private updateEnd(cursor: number, t: number, pose: Pose) {
    const here = cursor > PACK + 0.4;
    this.can.open(here ? smooth(0.04, 0.3, t) : 0);
    this.ring.visible = here && t > 0.3;
    if (this.ring.visible) {
      // The ring leaves the can and lands above the A.
      const word = this.wall.word("skal");
      const size = word.scale.x;
      const home = this.wall.letterAt("skal", 2, this.window.free[OPEN] ? 0.65 : 0.74, new Vector3());
      const start = new Vector3(0, 1.3, -0.24).applyEuler(this.can.group.rotation).multiplyScalar(pose.scale).add(this.can.group.position);
      const f = smooth(0.34, 0.86, t);
      this.ring.position.lerpVectors(start, home, f);
      this.ring.position.y += Math.sin(f * Math.PI) * 0.5;
      this.ring.position.z += Math.sin(f * Math.PI) * 1.6;
      this.ring.scale.setScalar(mix(0.12, size * 0.185, f) * smooth(0.3, 0.36, t));
      this.ring.rotation.set((1 - f) * -1.2 + f * TAU, (1 - f) * 2.4, 0);
    }
    const burst = ramp(0.14, 0.62, t);
    this.spray.visible = here && burst > 0 && burst < 1;
    if (this.spray.visible) {
      const random = seeded(12);
      const matrix = new Matrix4();
      const at = new Vector3();
      const way = new Vector3();
      const size = new Vector3();
      const turn = new Quaternion();
      const above = new Vector3(0, 1, 0);
      const origin = new Vector3(0, 1.27, 0.2).applyEuler(this.can.group.rotation).multiplyScalar(pose.scale).add(this.can.group.position);
      for (let i = 0; i < this.spray.count; i++) {
        const late = random(0, 0.4) ** 1.4;
        const life = clamp((burst - late) / 0.6);
        const angle = random(0, TAU);
        const out = random(0.05, 0.85);
        const up = random(0.9, 2.7);
        way.set(Math.cos(angle) * out, up - 5.2 * life, Math.sin(angle) * out + 0.4);
        at.set(Math.cos(angle) * out * life, up * life - 2.6 * life * life, Math.sin(angle) * out * life + 0.4 * life).add(origin);
        // Mostly mist, a few real drops. Fast ones are stretched along their way.
        const drop = (0.0035 + 0.016 * random() ** 4) * Math.sin(Math.PI * Math.min(1, life * 1.02)) + 1e-5;
        const long = 1 + Math.min(1.4, way.length() * 0.42);
        matrix.compose(at, turn.setFromUnitVectors(above, way.normalize()), size.set(drop, drop * long, drop));
        this.spray.setMatrixAt(i, matrix);
      }
      this.spray.instanceMatrix.needsUpdate = true;
    }
  }

  private draw() {
    this.post.render(this.scene, this.camera, this.options.calm ? 0 : this.time);
  }

  dispose() {
    this.alive = false;
    cancelAnimationFrame(this.frame);
    this.light.dispose();
    this.post.dispose();
    this.renderer.dispose();
  }

  /** For tests and pictures: jumps to a state without waiting. */
  settle() {
    this.scroll = window.scrollY;
    this.born = this.time - 10;
  }
}

export const inkOf = (index: number) => SHOTS[index].world.ink;
export const flavourOf = (index: number): FlavourId | null => (index >= FIRST_FLAVOUR && index < INSIDE ? FLAVOUR_IDS[index - FIRST_FLAVOUR] : null);
export { FLAVOURS };
