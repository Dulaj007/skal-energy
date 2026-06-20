import { type BufferGeometry, LoadingManager, type Matrix4, type Mesh, NoColorSpace, RepeatWrapping, SRGBColorSpace, type Texture, TextureLoader, type WebGLRenderer } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { FlavourId } from "@/content";

export interface FlavourTextures {
  skin: Texture;
  skinNormal: Texture;
  print: Texture;
  face: Texture;
  faceNormal: Texture;
  whole: Texture;
  wholeNormal: Texture;
}

export interface SharedTextures {
  leaves: Texture;
  leavesNormal: Texture;
  lidNormal: Texture;
  dew: Texture;
}

export interface Model {
  geometry: BufferGeometry;
  /** The file stores small integers; this brings them back to their real size. */
  matrix: Matrix4;
}

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * A picture with half the width and height. Unpacked on the graphics card it takes a
 * quarter of the memory. The alpha channel holds data, so nothing may be mixed into it.
 */
async function halved(image: HTMLImageElement) {
  try {
    const small = { resizeWidth: image.width / 2, resizeHeight: image.height / 2, resizeQuality: "high" } as const;
    return await createImageBitmap(image, { ...small, premultiplyAlpha: "none", colorSpaceConversion: "none" });
  } catch {
    return image;
  }
}

export class Assets {
  readonly models = new Map<string, Model>();
  shared!: SharedTextures;
  private flavours = new Map<FlavourId, Promise<FlavourTextures>>();
  private loader: TextureLoader;
  private manager = new LoadingManager();
  private anisotropy: number;

  /** small: for phones, which show less detail and have less memory. */
  constructor(private renderer: WebGLRenderer, private small = false) {
    this.loader = new TextureLoader(this.manager);
    this.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }

  /** close: a surface that fills the screen in some chapter and keeps its full size. */
  private async texture(path: string, color: boolean, repeat = false, close = false) {
    const texture: Texture = await this.loader.loadAsync(`${base}/textures/${path}.webp`);
    if (this.small && !close) texture.image = await halved(texture.image as HTMLImageElement);
    texture.colorSpace = color ? SRGBColorSpace : NoColorSpace;
    texture.flipY = false;
    texture.anisotropy = this.anisotropy;
    if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping;
    // Upload now and not in the middle of an animation.
    this.renderer.initTexture(texture);
    return texture;
  }

  /** Models and the textures every flavour needs. Calls progress with 0..1. */
  async start(first: FlavourId, progress: (done: number) => void) {
    this.manager.onProgress = (_, loaded, total) => progress(loaded / total);
    const gltf = new GLTFLoader(this.manager).setMeshoptDecoder(MeshoptDecoder);
    const [scene, leaves, leavesNormal, lidNormal, dew] = await Promise.all([
      gltf.loadAsync(`${base}/models/scene.glb`),
      this.texture("leaves", true),
      this.texture("leaves-normal", false),
      this.texture("lid-normal", false),
      this.texture("dew", false, true),
      this.flavour(first),
    ]);
    this.shared = { leaves, leavesNormal, lidNormal, dew };
    scene.scene.updateMatrixWorld(true);
    scene.scene.traverse((node) => {
      const mesh = node as Mesh;
      // three.js takes the dots out of names and keeps the original here.
      if (mesh.isMesh) this.models.set(mesh.userData.name as string, { geometry: mesh.geometry, matrix: mesh.matrixWorld.clone() });
    });
  }

  flavour(id: FlavourId) {
    let wanted = this.flavours.get(id);
    if (!wanted) {
      wanted = Promise.all([
        this.texture(`${id}/skin`, true, true, true),
        this.texture(`${id}/skin-normal`, false, true, true),
        this.texture(`${id}/print`, false),
        this.texture(`${id}/face`, true),
        this.texture(`${id}/face-normal`, false),
        this.texture(`${id}/whole`, true, true),
        this.texture(`${id}/whole-normal`, false, true),
      ]).then(([skin, skinNormal, print, face, faceNormal, whole, wholeNormal]) => ({ skin, skinNormal, print, face, faceNormal, whole, wholeNormal }));
      this.flavours.set(id, wanted);
    }
    return wanted;
  }

  model(name: string): Model {
    const model = this.models.get(name);
    if (!model) throw new Error(`The file has no model called ${name}`);
    return model;
  }
}
