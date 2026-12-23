// Photographs the running site: fallback pictures for browsers without 3D, the picture for
// link previews and the ones in the README. Needs Chrome and a site that is running.
//   npm run dev
//   node tools/photos.mjs http://localhost:3000 [stills] [og] [docs] [phones] [film]
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import sharp from "sharp";

const [url = "http://localhost:3000", ...wanted] = process.argv.slice(2);
const doing = (name) => !wanted.length || wanted.includes(name);

const browser = await chromium.launch({ channel: "chrome", args: ["--ignore-gpu-blocklist", "--force_high_performance_gpu", ...(process.platform === "win32" ? ["--use-angle=d3d11"] : [])] });

async function open(width, height, bare, options = {}) {
  const page = await browser.newPage({ viewport: { width, height }, ...options });
  await page.goto(`${url}/?film`);
  await page.waitForFunction(() => window.ready, null, { timeout: 60_000 });
  await page.addStyleTag({ content: `nextjs-portal { display: none } ${bare ? "main, .header, .footer, .dots { opacity: 0 !important }" : ""}` });
  // The other five flavours arrive after the first picture.
  await page.waitForTimeout(6000);
  return page;
}

/** Scrolls into a chapter. t: how far through its pinned part, 0 to 1. */
async function go(page, chapter, t) {
  await page.evaluate(
    ([chapter, t]) => {
      const section = document.querySelector(`[data-chapter="${chapter}"]`);
      scrollTo({ top: section.offsetTop + t * (section.offsetHeight - innerHeight), behavior: "instant" });
    },
    [chapter, t],
  );
  await page.waitForTimeout(2200);
  return sharp(await page.screenshot());
}

const FLAVOURS = ["blood-orange", "pineapple", "lime", "blueberry", "passion-fruit", "dragon-fruit"];

if (doing("stills")) {
  await mkdir("src/stills", { recursive: true });
  const page = await open(1680, 1050, true);
  const chapters = [["hero", 0], ["skin", 0.5], ...FLAVOURS.map((id) => [id, 0.5]), ["inside", 0.6], ["open", 1]];
  for (const [chapter, t] of chapters) await (await go(page, chapter, t)).webp({ quality: 78 }).toFile(`src/stills/${chapter}.webp`);
  const row = await go(page, "pack", 0.5);
  const places = await page.evaluate(() => window.stage.places());
  for (const [i, { x, y, width, height }] of places.entries()) {
    const box = { left: Math.round(x - width / 2), top: Math.round(y - height * 0.56), width: Math.round(width), height: Math.round(height * 1.12) };
    await row.clone().extract(box).webp({ quality: 80 }).toFile(`src/stills/can-${FLAVOURS[i]}.webp`);
  }
  await page.close();
}

if (doing("og")) {
  const page = await open(1200, 630, false);
  await page.addStyleTag({ content: ".header, .hero .button { display: none !important }" });
  await (await go(page, "hero", 0)).jpeg({ quality: 84, mozjpeg: true }).toFile("public/og.jpg");
  await page.close();
}

if (doing("docs")) {
  await mkdir("docs", { recursive: true });
  const page = await open(1440, 900, false);
  const pictures = [["hero", 0], ["skin", 0.5], ["lime", 0.5], ["blueberry", 0.5], ["dragon-fruit", 0.5], ["inside", 0.6], ["pack", 0.5], ["open", 1]];
  for (const [chapter, t] of pictures) await (await go(page, chapter, t)).webp({ quality: 82 }).toFile(`docs/${chapter}.webp`);
  await page.close();
}

if (doing("phones")) {
  const [width, height, gap] = [390, 780, 26];
  const page = await open(width, height, false, { deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
  const screens = [];
  for (const [chapter, t] of [["hero", 0], ["pineapple", 0.5], ["inside", 0.8], ["pack", 0.5]]) screens.push(await (await go(page, chapter, t)).resize(width, height).png().toBuffer());
  const corners = Buffer.from(`<svg width="${width}" height="${height}"><rect width="100%" height="100%" rx="34"/></svg>`);
  const cards = await Promise.all(screens.map((screen) => sharp(screen).composite([{ input: corners, blend: "dest-in" }]).png().toBuffer()));
  await sharp({ create: { width: 4 * width + 3 * gap, height, channels: 4, background: "#0000" } })
    .composite(cards.map((input, i) => ({ input, left: i * (width + gap), top: 0 })))
    .webp({ quality: 84 })
    .toFile("docs/phones.webp");
  await page.close();
}

if (doing("film")) {
  const page = await open(1280, 800, false);
  await go(page, "lime", 0.5);
  // The film gets its own clock, so it does not matter how long a photograph takes.
  const frames = [];
  const [seconds, fps] = [9, 18];
  await page.addStyleTag({ content: "* { animation: none !important; transition: none !important }" });
  await page.evaluate(() => cancelAnimationFrame(window.stage.frame));
  for (let i = 0; i < seconds * fps; i++) {
    await page.evaluate(
      ([t, dt]) => {
        const top = (id) => document.querySelector(`[data-chapter="${id}"]`).offsetTop;
        const [from, to] = [top("lime") + innerHeight * 0.7, top("dragon-fruit") + innerHeight * 0.2];
        // Rests for a moment at every flavour.
        const stops = 3;
        const k = Math.min(stops - 1, Math.floor(t * stops));
        const f = Math.min(1, (t * stops - k) / 0.86);
        const y = from + ((to - from) * (k + f * f * (3 - 2 * f))) / stops;
        scrollTo({ top: y, behavior: "instant" });
        window.stage.update(dt);
        window.stage.draw();
      },
      [i / (seconds * fps), 1 / fps],
    );
    frames.push(await sharp(await page.screenshot()).resize(800).png().toBuffer());
  }
  await sharp(frames, { join: { animated: true } }).webp({ quality: 58, effort: 5, delay: frames.map(() => Math.round(1000 / fps)), loop: 0 }).toFile("docs/peel.webp");
  await page.close();
}

await browser.close();
