import { HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, type WebGLRenderer, WebGLRenderTarget, type Camera } from "three";

const VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

const DOWN = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; uniform float uCut;
vec3 pick(vec2 o) { return texture2D(tMap, vUv + o * uTexel).rgb; }
void main() {
  vec3 c = pick(vec2(0.0)) * 0.25;
  c += (pick(vec2(-1.0, -1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0, 1.0))) * 0.125;
  c += (pick(vec2(-2.0, 0.0)) + pick(vec2(2.0, 0.0)) + pick(vec2(0.0, -2.0)) + pick(vec2(0.0, 2.0))) * 0.0625;
  if (uCut > 0.0) {
    float l = max(c.r, max(c.g, c.b));
    c *= min(smoothstep(uCut, uCut + 1.0, l), 6.0 / max(l, 1e-3));
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const UP = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap, tBelow; uniform vec2 uTexel;
void main() {
  vec3 c = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture2D(tBelow, vUv + vec2(x, y) * uTexel).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) / 16.0;
  gl_FragColor = vec4(texture2D(tMap, vUv).rgb + c, 1.0);
}`;

const FINISH = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap, tBloom; uniform float uTime, uBloom, uShade;
// The neutral curve of the Khronos group, but it starts later and bleaches less: the
// walls are as saturated as print, and orange must not turn into salmon.
vec3 tone(vec3 c) {
  const float start = 0.9;
  // Takes away the thin white veil that reflections put on everything.
  float low = min(c.r, min(c.g, c.b));
  c -= low < 0.08 ? low - 6.25 * low * low : 0.04;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < start) return c;
  float d = 1.0 - start;
  float next = 1.0 - d * d / (peak + d - start);
  c *= next / peak;
  float g = 1.0 - 1.0 / (0.055 * (peak - next) + 1.0);
  return mix(c, vec3(next), g);
}
void main() {
  vec3 c = texture2D(tMap, vUv).rgb + texture2D(tBloom, vUv).rgb * uBloom;
  vec2 q = vUv - 0.5;
  c *= 1.0 - uShade * smoothstep(0.25, 0.95, length(q * vec2(1.05, 1.0)) * 1.25);
  c = tone(c);
  c = sRGBTransferOETF(vec4(c, 1.0)).rgb;
  // Fine grain hides banding on the large plain walls.
  float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (n - 0.5) * 0.022, 1.0);
}`;

/** Draws the scene into a floating point picture, adds glow around bright spots and finishes the colours. */
export class Post {
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad = new Mesh(new PlaneGeometry(2, 2));
  private main: WebGLRenderTarget;
  private downs: WebGLRenderTarget[] = [];
  private ups: WebGLRenderTarget[] = [];
  private down = new ShaderMaterial({ uniforms: { tMap: { value: null }, uTexel: { value: new Vector2() }, uCut: { value: 0 } }, vertexShader: VERTEX, fragmentShader: DOWN, depthTest: false });
  private up = new ShaderMaterial({ uniforms: { tMap: { value: null }, tBelow: { value: null }, uTexel: { value: new Vector2() } }, vertexShader: VERTEX, fragmentShader: UP, depthTest: false });
  readonly finish = new ShaderMaterial({
    uniforms: { tMap: { value: null }, tBloom: { value: null }, uTime: { value: 0 }, uBloom: { value: 0.075 }, uShade: { value: 0.2 } },
    vertexShader: VERTEX,
    fragmentShader: FINISH,
    depthTest: false,
    toneMapped: false,
  });

  constructor(private renderer: WebGLRenderer, samples: number, levels = 5) {
    this.main = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples });
    for (let i = 0; i < levels; i++) {
      this.downs.push(new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter }));
      if (i < levels - 1) this.ups.push(new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter }));
    }
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  setSize(width: number, height: number) {
    this.main.setSize(width, height);
    this.downs.forEach((t, i) => t.setSize(Math.max(2, width >> (i + 1)), Math.max(2, height >> (i + 1))));
    this.ups.forEach((t, i) => t.setSize(Math.max(2, width >> (i + 1)), Math.max(2, height >> (i + 1))));
  }

  private draw(material: ShaderMaterial, target: WebGLRenderTarget | null) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  /** Prepares shaders for the picture they are drawn into. For the canvas they would be different ones. */
  compile(scene: Scene, camera: Camera) {
    this.renderer.setRenderTarget(this.main);
    const ready = this.renderer.compileAsync(scene, camera);
    this.renderer.setRenderTarget(null);
    return ready;
  }

  /** Draws the scene once without showing it, so that shapes and shadows are on the graphics card. */
  rehearse(scene: Scene, camera: Camera) {
    this.renderer.setRenderTarget(this.main);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
  }

  render(scene: Scene, camera: Camera, time: number) {
    const { renderer, down, up, finish, downs, ups } = this;
    renderer.setRenderTarget(this.main);
    renderer.render(scene, camera);
    let source = this.main;
    downs.forEach((target, i) => {
      down.uniforms.tMap.value = source.texture;
      down.uniforms.uTexel.value.set(1 / source.width, 1 / source.height);
      down.uniforms.uCut.value = i === 0 ? 1.05 : 0;
      this.draw(down, target);
      source = target;
    });
    for (let i = ups.length - 1; i >= 0; i--) {
      up.uniforms.tMap.value = downs[i].texture;
      up.uniforms.tBelow.value = source.texture;
      up.uniforms.uTexel.value.set(1 / source.width, 1 / source.height);
      this.draw(up, ups[i]);
      source = ups[i];
    }
    finish.uniforms.tMap.value = this.main.texture;
    finish.uniforms.tBloom.value = source.texture;
    finish.uniforms.uTime.value = time;
    this.draw(finish, null);
  }

  dispose() {
    for (const t of [this.main, ...this.downs, ...this.ups]) t.dispose();
    for (const m of [this.down, this.up, this.finish]) m.dispose();
    this.quad.geometry.dispose();
  }
}
