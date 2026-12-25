import { BackSide, Color, DoubleSide, FrontSide, type IUniform, MeshPhysicalMaterial, MeshStandardMaterial, ObjectSpaceNormalMap, ShaderChunk, ShaderMaterial, type Side, type Texture, Vector2, Vector3 } from "three";
import type { FlavourTextures, SharedTextures } from "./assets";

/** Height of the printed wall in skin tiles; one tile is a quarter of the way around. */
export const SKIN_ROWS = 3.072;

/** Values that many materials share. The stage changes them once per frame. */
export const shared = {
  time: { value: 0 },
  /** Direction towards the light behind the fruits, in view space. */
  back: { value: new Vector3(0, 0, -1) },
  glow: { value: new Color("#ff7a3c") },
  glowPower: { value: 1 },
  /** What metal reflects. */
  studio: null as Texture | null,
};

const FRAME = /* glsl */ `
mat3 skalFrame(vec3 eye, vec3 n, vec2 uv) {
  vec3 q0 = dFdx(eye), q1 = dFdy(eye);
  vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, n), b = cross(n, q0);
  vec3 t = a * s0.x + b * s1.x, w = a * s0.y + b * s1.y;
  float d = max(dot(t, t), dot(w, w));
  float k = d == 0.0 ? 0.0 : inversesqrt(d);
  return mat3(t * k, w * k, n);
}
vec3 skalNormal(sampler2D map, vec2 uv, float depth) {
  vec3 n = texture2D(map, uv).xyz * 2.0 - 1.0;
  // Pictures count from the top, so their green axis is upside down here.
  return vec3(n.x * depth, -n.y * depth, max(n.z, 0.05));
}
`;

type Uniforms = Record<string, IUniform>;

function extend(material: MeshStandardMaterial, uniforms: Uniforms, header: string, blocks: Record<string, string>, vertex: Record<string, string> = {}, vertexHeader = "") {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", `${header}\nvoid main() {`);
    for (const [chunk, code] of Object.entries(blocks)) shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
    shader.vertexShader = shader.vertexShader.replace("void main() {", `${vertexHeader}\nvoid main() {`);
    for (const [chunk, code] of Object.entries(vertex)) shader.vertexShader = shader.vertexShader.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
  };
  const key = header + Object.values(blocks).join() + Object.values(vertex).join();
  material.customProgramCacheKey = () => key;
}

// ------------------------------------------------------------------ the printed can

export interface LabelMaterial extends MeshPhysicalMaterial {
  wear(textures: FlavourTextures): void;
}

/** Aluminium with an embossed, printed skin, bare letters and water drops on the varnish. */
export function labelMaterial(dew: Texture, wet = 1, side: Side = FrontSide): LabelMaterial {
  const uniforms: Uniforms = {
    uSkin: { value: null },
    uSkinNormal: { value: null },
    uPrint: { value: null },
    uDew: { value: dew },
    uWet: { value: wet },
  };
  const material = new MeshPhysicalMaterial({ metalness: 1, roughness: 0.4, clearcoat: 0.85, clearcoatRoughness: 0.06, side, envMap: shared.studio, envMapIntensity: 0.8 }) as LabelMaterial;
  material.defines = { ...material.defines, USE_UV: "" };
  extend(
    material,
    uniforms,
    `${FRAME}
    uniform sampler2D uSkin, uSkinNormal, uPrint, uDew;
    uniform float uWet;`,
    {
      map_fragment: `
        vec2 skinUv = vUv * vec2(4.0, ${SKIN_ROWS});
        vec4 print = texture2D(uPrint, vUv);
        float bare = smoothstep(0.35, 0.65, print.r);
        float ink = smoothstep(0.3, 0.7, print.g);
        vec4 drop = texture2D(uDew, vUv * vec2(5.0, 3.84));
        vec2 dropTilt = (drop.xy * 2.0 - 1.0) * vec2(1.0, -1.0);
        float wet = drop.a * uWet;
        // A drop is a small lens: it shows the skin next to it.
        vec3 skin = texture2D(uSkin, skinUv - dropTilt * wet * 0.055).rgb;
        skin *= mix(1.0, 0.72 + 0.4 * smoothstep(0.35, -0.5, dropTilt.y), wet);
        diffuseColor.rgb = mix(skin, vec3(0.93, 0.93, 0.92), bare);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.94, 0.84), ink);`,
      roughnessmap_fragment: `
        roughnessFactor = mix(0.46, 0.2, bare);
        roughnessFactor = mix(roughnessFactor, 0.6, ink);`,
      metalnessmap_fragment: `
        metalnessFactor = mix(0.42, 1.0, bare) * (1.0 - ink * 0.9);`,
      normal_fragment_maps: `
        vec3 relief = skalNormal(uSkinNormal, skinUv, 1.0 - bare * 0.97 - ink * 0.75);
        vec2 e = vec2(1.6 / 2048.0, 1.6 / 1572.0);
        relief.x -= (texture2D(uPrint, vUv + vec2(e.x, 0.0)).r - texture2D(uPrint, vUv - vec2(e.x, 0.0)).r) * 0.75;
        relief.y -= (texture2D(uPrint, vUv + vec2(0.0, e.y)).r - texture2D(uPrint, vUv - vec2(0.0, e.y)).r) * 0.75;
        mat3 frame = skalFrame(-vViewPosition, normal, skinUv);
        #ifdef DOUBLE_SIDED
          relief.xy *= faceDirection;
        #endif
        normal = normalize(frame * relief);`,
      clearcoat_normal_fragment_maps: `
        clearcoatNormal = normalize(mix(normalize(mix(clearcoatNormal, normal, 0.4)), normalize(frame * vec3(dropTilt * 1.5, 1.0)), wet));`,
      lights_fragment_end: `
        // The bare letters mirror the whole studio, the printed skin only a part of it.
        reflectedLight.indirectSpecular *= mix(0.42, 1.0, bare);
        clearcoatSpecularIndirect *= mix(0.34, 0.8, max(bare, wet));`,
    },
  );
  material.wear = ({ skin, skinNormal, print }) => {
    uniforms.uSkin.value = skin;
    uniforms.uSkinNormal.value = skinNormal;
    uniforms.uPrint.value = print;
  };
  return material;
}

/** Bare metal of the lid, the base and the tab. */
export function metalMaterial(normalMap: Texture | null = null) {
  const material = new MeshStandardMaterial({ color: "#e4e5e6", metalness: 1, roughness: 0.24, envMap: shared.studio, envMapIntensity: 0.9 });
  if (normalMap) {
    material.normalMap = normalMap;
    material.normalMapType = ObjectSpaceNormalMap;
    material.envMapIntensity = 0.62;
    // The lid lies flat, so its directions are known: x is right, z is towards the drinker.
    // The pressure in a can bends it a little. Without that the metal would mirror a
    // single spot of the room and look like paper.
    material.onBeforeCompile = (shader) => {
      const chunk = ShaderChunk.normal_fragment_maps.replace(
        "normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;",
        "vec3 relief = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;\n\tvec2 bend = ( vNormalMapUv - 0.5 ) * 0.5;\n\tnormal = vec3( relief.x + bend.x, relief.z, bend.y - relief.y );",
      );
      shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_maps>", chunk);
    };
  }
  return material;
}

/** Drops in the air: clear in the middle, bright at the rim, with one small highlight. */
export function sprayMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTint: { value: new Color("#ffb27a") } },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView, vEye;
      void main() {
        vec4 at = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vEye = normalize(-at.xyz);
        vNormalView = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vNormalView, vEye;
      uniform vec3 uTint;
      void main() {
        vec3 n = normalize(vNormalView);
        float rim = pow(1.0 - max(dot(n, vEye), 0.0), 2.2);
        float spark = smoothstep(0.93, 0.985, dot(n, normalize(vec3(-0.5, 0.62, 0.6))));
        float below = smoothstep(0.1, -0.7, n.y) * 0.35;
        gl_FragColor = vec4(mix(uTint, vec3(1.25), rim) + spark * 2.2, clamp(0.14 + rim * 0.75 + spark + below, 0.0, 1.0));
      }`,
  });
}

/** Inside of the peel: thin polished metal that mirrors the room while it curls. */
export function foilMaterial() {
  return new MeshStandardMaterial({ color: "#fff3e6", metalness: 1, roughness: 0.3, side: BackSide, envMap: shared.studio, envMapIntensity: 1.15 });
}

// ------------------------------------------------------------------ fruits

const GLOW_HEADER = /* glsl */ `
uniform vec3 uBack, uGlow;
uniform float uGlowPower;`;

/** Wet flesh. Light from behind shines through where the picture is not opaque. */
export function faceMaterial({ face, faceNormal }: FlavourTextures, depth = 0.8, rich = 1.5) {
  const material = new MeshPhysicalMaterial({
    map: face,
    normalMap: faceNormal,
    normalScale: new Vector2(depth, -depth),
    roughness: 0.42,
    clearcoat: 0.75,
    clearcoatRoughness: 0.12,
  });
  extend(material, { uBack: shared.back, uGlow: shared.glow, uGlowPower: shared.glowPower, uRich: { value: rich } }, `${GLOW_HEADER} uniform float uRich;`, {
    map_fragment: "diffuseColor.rgb = pow(diffuseColor.rgb, vec3(uRich));",
    emissivemap_fragment: `
      float behind = max(dot(-normalize(nonPerturbedNormal), uBack), 0.0);
      float thin = sampledDiffuseColor.a;
      totalEmissiveRadiance += pow(sampledDiffuseColor.rgb, vec3(1.35)) * uGlow * thin * (0.03 + 0.9 * behind) * uGlowPower;`,
  });
  return material;
}

/** Skin of a whole or half fruit. */
export function wholeMaterial({ whole, wholeNormal }: FlavourTextures, roughness = 0.42, depth = 1) {
  return new MeshPhysicalMaterial({
    map: whole,
    normalMap: wholeNormal,
    normalScale: new Vector2(depth, -depth),
    roughness,
    clearcoat: 0.35,
    clearcoatRoughness: 0.32,
  });
}

/** The skin tile of the can on the edge of a slice. */
export function rindMaterial({ skin, skinNormal }: FlavourTextures, roughness = 0.45) {
  return new MeshPhysicalMaterial({ map: skin, normalMap: skinNormal, normalScale: new Vector2(0.8, -0.8), roughness, clearcoat: 0.3, clearcoatRoughness: 0.3 });
}

export function leafMaterial({ leaves, leavesNormal }: SharedTextures) {
  const material = new MeshPhysicalMaterial({
    map: leaves,
    normalMap: leavesNormal,
    normalScale: new Vector2(1, -1),
    roughness: 0.5,
    side: DoubleSide,
    clearcoat: 0.25,
    clearcoatRoughness: 0.35,
  });
  extend(material, { uBack: shared.back, uGlow: shared.glow, uGlowPower: shared.glowPower }, GLOW_HEADER, {
    emissivemap_fragment: `
      float behind = abs(dot(normalize(nonPerturbedNormal), uBack));
      totalEmissiveRadiance += sampledDiffuseColor.rgb * (0.04 + 0.3 * behind) * uGlowPower;`,
  });
  return material;
}

// ------------------------------------------------------------------ the wall

/** Two colours and the edge between them, which runs over the wall when the flavour changes. */
export function wallUniforms() {
  return {
    uFrom: { value: new Color() },
    uTo: { value: new Color() },
    uFromSkin: { value: null as Texture | null },
    uToSkin: { value: null as Texture | null },
    uFromDepth: { value: 0 },
    uToDepth: { value: 0 },
    uFlood: { value: 0 },
    uCentre: { value: new Vector2() },
    uSkinSize: { value: 0.42 },
    uTime: shared.time,
  };
}
export type WallUniforms = ReturnType<typeof wallUniforms>;

const FLOOD = /* glsl */ `
varying vec3 vPlace;
uniform vec3 uFrom, uTo;
uniform float uFlood, uTime;
uniform vec2 uCentre;
// 0: old colour, 1: new colour. The edge is a wet, wavy circle that grows from the can.
float flood(vec2 p) {
  vec2 d = p - uCentre;
  float a = atan(d.y, d.x);
  float r = length(d);
  float wave = sin(a * 5.0 + uTime * 0.5) * 0.35 + sin(a * 9.0 - uTime * 0.8 + 1.7) * 0.18 + sin(a * 17.0 + r * 2.0) * 0.07;
  return r * (1.0 - 0.09 * wave) - uFlood * 9.0;
}`;
const FLOOD_VERTEX = { project_vertex: "vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;" };

export function wallMaterial(uniforms: WallUniforms) {
  const material = new MeshStandardMaterial({ roughness: 0.82 });
  extend(
    material,
    uniforms,
    `${FRAME}${FLOOD}
    uniform sampler2D uFromSkin, uToSkin;
    uniform float uFromDepth, uToDepth, uSkinSize;`,
    {
      map_fragment: `
        float edge = flood(vPlace.xy);
        float fresh = smoothstep(0.012, -0.012, edge);
        diffuseColor.rgb = mix(uFrom, uTo, fresh);`,
      normal_fragment_maps: `
        vec2 wallUv = vec2(vPlace.x, -vPlace.y) * uSkinSize;
        vec3 grain = mix(skalNormal(uFromSkin, wallUv, uFromDepth), skalNormal(uToSkin, wallUv, uToDepth), fresh);
        // The new colour has a thickness: its edge catches the light.
        vec2 away = normalize(vPlace.xy - uCentre + 1e-4);
        grain += vec3(away.x, -away.y, 0.0) * 1.1 * smoothstep(0.075, 0.0, abs(edge + 0.04)) * step(0.001, uFlood);
        normal = normalize(skalFrame(-vViewPosition, normal, wallUv) * normalize(grain));`,
    },
    FLOOD_VERTEX,
    "varying vec3 vPlace;",
  );
  return material;
}

export function letterMaterial(uniforms: WallUniforms) {
  const material = new MeshStandardMaterial({ roughness: 0.6 });
  extend(material, uniforms, FLOOD, { map_fragment: "diffuseColor.rgb = mix(uFrom, uTo, smoothstep(0.012, -0.012, flood(vPlace.xy)));" }, FLOOD_VERTEX, "varying vec3 vPlace;");
  return material;
}
