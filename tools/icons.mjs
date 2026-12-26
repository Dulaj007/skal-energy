// Makes the icons for browsers, phones and home screens from src/app/icon.svg.
//   node tools/icons.mjs
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const source = await readFile("src/app/icon.svg", "utf8");
/** Home screens cut their own corners, so these icons are full squares. */
const square = source.replace(/ rx="\d+"/, "");
/** Android may cut a circle out of the middle: everything important stays inside 80 %. */
const background = source.match(/fill="(#\w+)"/)[1];
const png = (svg, size) => sharp(Buffer.from(svg), { density: 72 * Math.max(1, size / 32) }).resize(size, size).png({ compressionLevel: 9 });

/** An .ico file is a short list followed by the PNG files. */
async function ico(sizes) {
  const files = await Promise.all(sizes.map((size) => png(source, size).toBuffer()));
  const head = Buffer.alloc(6 + 16 * files.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(files.length, 4);
  let offset = head.length;
  files.forEach((file, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(sizes[i], at);
    head.writeUInt8(sizes[i], at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(file.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += file.length;
  });
  return Buffer.concat([head, ...files]);
}

await mkdir("public/icons", { recursive: true });
await writeFile("src/app/favicon.ico", await ico([16, 32, 48]));
await png(square, 180).toFile("src/app/apple-icon.png");
await png(source, 192).toFile("public/icons/192.png");
await png(source, 512).toFile("public/icons/512.png");
const inside = await png(square, 410).toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background } })
  .composite([{ input: inside, gravity: "centre" }])
  .png({ compressionLevel: 9 })
  .toFile("public/icons/maskable.png");
