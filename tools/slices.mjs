// Makes the slices that visitors with a mouse hold instead of the arrow: one row with the
// six fruits, from the same pictures that the 3D slices wear.
//   node tools/slices.mjs
import sharp from "sharp";

const SIZE = 144;
const R = SIZE / 2;
const INNER = R - 11;

/** Rind, the white under it, and how much of the slice the picture covers. */
const FRUITS = {
  "blood-orange": { rind: "#f25c12", pith: "#ffe0b5", flesh: 0.99 },
  pineapple: { rind: "#7a4a0d", pith: "#ffd34a", flesh: 1.04 },
  lime: { rind: "#2f7d17", pith: "#f0fbd0", flesh: 0.99 },
  blueberry: { rind: "#2a3a9c", pith: "#8c93dc", flesh: 1.02 },
  // Hundreds of small seeds are only noise at the size of a pointer. These two are drawn.
  "passion-fruit": { rind: "#5a1a4e", pith: "#fff0d2", pulp: "#f7a413", seeds: 15, seed: [5, 3.6], reach: 0.72 },
  "dragon-fruit": { rind: "#e0186c", pith: "#fff6fa", pulp: "#ffffff", seeds: 34, seed: [2.7, 2], reach: 0.84 },
};

const circle = (r, fill) => `<circle cx="${R}" cy="${R}" r="${r}" fill="${fill}"/>`;
const svg = (content, size = SIZE) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${content}</svg>`);

/** Seeds in the order of a sunflower, so that they never touch. */
function pulp({ pulp, seeds, seed: [long, wide], reach }) {
  const dots = Array.from({ length: seeds }, (_, i) => {
    const angle = i * 2.39996;
    const r = Math.sqrt((i + 0.6) / seeds) * INNER * reach * 0.92;
    const x = R + Math.cos(angle) * r;
    const y = R + Math.sin(angle) * r;
    return `<ellipse cx="${x}" cy="${y}" rx="${long}" ry="${wide}" fill="#1b0e17" transform="rotate(${(angle * 180) / Math.PI} ${x} ${y})"/>`;
  });
  return circle(INNER * reach, pulp) + dots.join("");
}

const slices = await Promise.all(
  Object.entries(FRUITS).map(async ([id, fruit]) => {
    const body = sharp(svg(circle(R - 1, fruit.rind) + circle(INNER, fruit.pith) + (fruit.seeds ? pulp(fruit) : ""))).png();
    if (fruit.seeds) return body.toBuffer();
    const size = Math.round(INNER * 2 * fruit.flesh);
    // The pictures are see-through where light shines through the fruit.
    const face = await sharp(`public/textures/${id}/face.webp`)
      .resize(size, size)
      .modulate({ saturation: 1.35 })
      .composite([{ input: svg(`<circle cx="${size / 2}" cy="${size / 2}" r="${Math.min(size / 2, INNER - 1)}"/>`, size), blend: "dest-in" }])
      .png()
      .toBuffer();
    return body.composite([{ input: face, gravity: "centre" }, { input: face, gravity: "centre" }]).toBuffer();
  }),
);

const { size } = await sharp({ create: { width: SIZE * slices.length, height: SIZE, channels: 4, background: "#0000" } })
  .composite(slices.map((input, i) => ({ input, left: i * SIZE, top: 0 })))
  .webp({ quality: 82, alphaQuality: 90 })
  .toFile("src/stills/slices.webp");
console.log(`src/stills/slices.webp ${Math.round(size / 1024)} KB`);
