// Turns the output of the Python and Blender scripts into the files the website loads.
//
//   node tools/pack.mjs <work folder>
//
// Pictures become WebP, the GLB is quantised and compressed with meshopt.
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

const work = process.argv[2] ?? "tools/out";
const out = "public";
const flavours = ["blood-orange", "pineapple", "lime", "blueberry", "passion-fruit", "dragon-fruit"];
let total = 0;

async function picture(from, to, size, quality) {
  const target = path.join(out, "textures", to);
  await mkdir(path.dirname(target), { recursive: true });
  let image = sharp(path.join(work, from));
  if (size) image = image.resize(size, null, { kernel: "lanczos3" });
  const file = await image.webp({ quality, effort: 6, smartSubsample: true, alphaQuality: 70 }).toFile(target);
  total += file.size;
}

const wide = { "blood-orange": 2048, lime: 2048, pineapple: 2048 };
for (const f of flavours) {
  const whole = wide[f] ?? 1024;
  await Promise.all([
    picture(`skins/${f}-color.png`, `${f}/skin.webp`, 1024, 80),
    picture(`skins/${f}-normal.png`, `${f}/skin-normal.webp`, 1024, 84),
    picture(`print/${f}-print.png`, `${f}/print.webp`, 2048, 80),
    picture(`faces/${f}-face-color.png`, `${f}/face.webp`, 1024, 82),
    picture(`faces/${f}-face-normal.png`, `${f}/face-normal.webp`, 1024, 82),
    picture(`wholes/${f}-whole-color.png`, `${f}/whole.webp`, whole, 78),
    picture(`wholes/${f}-whole-normal.png`, `${f}/whole-normal.webp`, whole, 80),
  ]);
}
await picture("faces/leaves-color.png", "leaves.webp", 1024, 80);
await picture("faces/leaves-normal.png", "leaves-normal.webp", 1024, 80);
await picture("faces/lid-normal.png", "lid-normal.webp", 1024, 88);
await picture("faces/dew.png", "dew.webp", 1024, 90);
console.log(`textures: ${(total / 1024).toFixed(0)} KB`);

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const doc = await io.readBinary(new Uint8Array(await readFile(path.join(work, "scene.glb"))));
await doc.transform(weld(), dedup(), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: "high", quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 10 }));
const glb = await io.writeBinary(doc);
await mkdir(path.join(out, "models"), { recursive: true });
await writeFile(path.join(out, "models", "scene.glb"), glb);
console.log(`models: ${(glb.length / 1024).toFixed(0)} KB, ${doc.getRoot().listMeshes().length} meshes`);
await copyFile(path.join(work, "wall.json"), "src/stage/wall.json");
