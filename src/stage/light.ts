import {
  AdditiveBlending,
  AmbientLight,
  BackSide,
  BoxGeometry,
  Color,
  CubeCamera,
  DirectionalLight,
  Group,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  SpotLight,
  type Texture,
  Vector3,
  type WebGLRenderer,
  WebGLCubeRenderTarget,
  WebGLRenderTarget,
} from "three";
import { shared } from "./materials";
import { mix } from "./math";

/** three.js reads five points of the shadow map. Sixteen make a soft edge instead of a noisy one. */
export function softenShadows() {
  const chunk = ShaderChunk.shadowmap_pars_fragment;
  const start = chunk.indexOf("shadow = (", chunk.indexOf("vec2 radius = shadowRadius * texelSize;"));
  const end = chunk.indexOf(") * 0.2;", start);
  if (start < 0 || end < 0) return;
  const taps = Array.from({ length: 16 }, (_, i) => `texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( ${i}, 16, phi ) * radius, shadowCoord.z ) )`);
  ShaderChunk.shadowmap_pars_fragment = `${chunk.slice(0, start)}shadow = (\n${taps.join(" +\n")}\n) * 0.0625;${chunk.slice(end + 8)}`;
}

/** Light that went through a glass: bright, moving lines on everything it falls on. */
const GOBO = /* glsl */ `
varying vec2 vUv;
uniform float uTime, uStrength;
uniform vec3 uTint;
float lines(vec2 p, float t) {
  vec2 i = p;
  float c = 1.0;
  for (int n = 1; n <= 4; n++) {
    float k = t * (1.0 - 3.5 / float(n + 1));
    i = p + vec2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x));
    c += 1.0 / length(vec2(p.x * 0.005 / sin(i.x + k), p.y * 0.005 / cos(i.y + k)));
  }
  return pow(abs(1.17 - pow(c / 5.0, 1.4)), 8.0);
}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float t = uTime * 0.3 + 23.0;
  vec2 q = p * 5.2 + 0.3 * vec2(sin(p.y * 2.0 + t * 0.4), cos(p.x * 2.2 - t * 0.3)) - 250.0;
  float web = min(lines(q, t), 1.4);
  float cloud = 0.5 + 0.5 * sin(p.x * 2.6 + t * 0.35 + sin(p.y * 2.1 - t * 0.27) * 1.4);
  float light = 0.36 + 0.16 * cloud + 1.15 * web;
  float rim = smoothstep(1.0, 0.62, length(p));
  gl_FragColor = vec4(mix(vec3(0.62), light * mix(vec3(1.0), uTint, 0.15), uStrength) * rim, 1.0);
}`;

const FULL = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

/** Softboxes fade towards their edges. Hard edges would show up as many thin lines in the metal. */
const PANEL_PLACE = "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const PANEL = /* glsl */ `
varying vec2 vUv;
uniform vec3 uColor;
void main() {
  vec2 e = smoothstep(vec2(0.0), vec2(0.42, 0.22), 0.5 - abs(vUv - 0.5));
  gl_FragColor = vec4(uColor * e.x * e.y * 1.35, 1.0);
}`;

/** Key light with moving pattern and shadow, edge lights, and the studio that metal reflects. */
export class Light {
  readonly group = new Group();
  readonly key = new SpotLight("#fff4e6", 260, 0, 0.62, 0.6, 2);
  readonly rim = new DirectionalLight("#ffffff", 1.6);
  readonly edge = new DirectionalLight("#ffffff", 1.1);
  /** Light that comes back from the wall: shadows keep the colour of the room. */
  readonly fill = new AmbientLight("#ffffff", 0.9);
  environment: Texture;
  private gobo: WebGLRenderTarget;
  private goboMaterial: ShaderMaterial;
  private goboScene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private studio = new Scene();
  private room: MeshBasicMaterial;
  private bounce: MeshBasicMaterial;
  private pmrem: PMREMGenerator;
  private cube = new WebGLCubeRenderTarget(256, { type: HalfFloatType, generateMipmaps: false });
  private eye = new CubeCamera(0.1, 60, this.cube);
  private target: WebGLRenderTarget;
  private seen = new Color(-1, -1, -1);
  readonly backward = new Vector3(0.35, 0.5, -0.8).normalize();

  constructor(private renderer: WebGLRenderer, shadowSize: number) {
    this.key.position.set(-4.6, 5.4, 6.4);
    this.key.target.position.set(0, -0.1, -0.6);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(shadowSize, shadowSize);
    this.key.shadow.camera.near = 4;
    this.key.shadow.camera.far = 16;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.012;
    this.key.shadow.radius = shadowSize / 420;
    this.rim.position.set(4.5, 3, -3.4);
    this.edge.position.set(-5, 0.5, -2.6);
    this.group.add(this.key, this.key.target, this.rim, this.edge, this.fill);

    this.goboMaterial = new ShaderMaterial({ uniforms: { uTime: shared.time, uTint: { value: new Color("#fff") }, uStrength: { value: 0.75 } }, vertexShader: FULL, fragmentShader: GOBO, depthTest: false });
    this.gobo = new WebGLRenderTarget(512, 512, { type: HalfFloatType });
    this.goboScene.add(new Mesh(new PlaneGeometry(2, 2), this.goboMaterial));
    this.key.map = this.gobo.texture;

    // The studio: a dark room in the colour of the wall with a few bright panels.
    this.room = new MeshBasicMaterial({ side: BackSide });
    this.bounce = new MeshBasicMaterial();
    this.studio.add(new Mesh(new BoxGeometry(20, 14, 20), this.room));
    const panel = (w: number, h: number, power: number, x: number, y: number, z: number) => {
      const color = new Color(power, power * 0.985, power * 0.955);
      const mesh = new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({ uniforms: { uColor: { value: color } }, vertexShader: PANEL_PLACE, fragmentShader: PANEL, blending: AdditiveBlending, depthWrite: false, transparent: true }));
      mesh.position.set(x, y, z);
      mesh.lookAt(0, 0, 0);
      this.studio.add(mesh);
    };
    panel(3.2, 11, 11, -7.6, 1.5, 4.2);
    panel(0.9, 11, 13, 8.2, 1, 3.0);
    panel(1.5, 9, 5, 5.4, 1, -7.5);
    // Lamps under the ceiling: strips with gaps, so that lids show bright and dark bands.
    panel(1.5, 6, 6, -4.4, 6.6, 2);
    panel(2.6, 6, 5, -0.4, 6.8, 2);
    panel(0.7, 6, 8, 3.4, 6.7, 2);
    panel(2.2, 7, 2.2, 1.6, 1.5, 9.5);
    const wall = new Mesh(new PlaneGeometry(12, 8), this.bounce);
    wall.position.z = -9.5;
    this.studio.add(wall);
    this.pmrem = new PMREMGenerator(renderer);
    this.eye.update(renderer, this.studio);
    this.target = this.pmrem.fromCubemap(this.cube.texture);
    this.environment = this.target.texture;
  }

  /** Colours the room that shows up in the metal. Only works when the colour has changed. */
  reflect(wall: Color, power: number) {
    const now = wall.clone().multiplyScalar(power);
    if (Math.abs(now.r - this.seen.r) + Math.abs(now.g - this.seen.g) + Math.abs(now.b - this.seen.b) < 0.012) return this.environment;
    this.seen.copy(now);
    // Bare metal stays metal: the room colours it, but never completely.
    const grey = (now.r + now.g + now.b) / 3;
    this.room.color.setRGB(mix(now.r, grey, 0.62), mix(now.g, grey, 0.62), mix(now.b, grey, 0.62)).multiplyScalar(0.36);
    this.bounce.color.copy(now).multiplyScalar(1.3);
    this.eye.update(this.renderer, this.studio);
    this.pmrem.fromCubemap(this.cube.texture, this.target as WebGLCubeRenderTarget);
    return this.environment;
  }

  tint(color: Color, strength: number) {
    (this.goboMaterial.uniforms.uTint.value as Color).copy(color);
    this.goboMaterial.uniforms.uStrength.value = strength;
  }

  update() {
    const before = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.gobo);
    this.renderer.render(this.goboScene, this.camera);
    this.renderer.setRenderTarget(before);
  }

  dispose() {
    this.gobo.dispose();
    this.target.dispose();
    this.cube.dispose();
    this.pmrem.dispose();
    this.key.shadow.map?.dispose();
  }
}
