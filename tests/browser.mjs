// Uses the finished site in a real Chrome, the way a visitor does.
//   npm run build && npm run test:browser
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const base = process.env.BASE_PATH ?? "";
const port = 4173;
const site = `http://localhost:${port}${base}/`;
const software = Boolean(process.env.CI);

let server;
let browser;

before(async () => {
  server = spawn(process.execPath, [fileURLToPath(new URL("../scripts/serve.mjs", import.meta.url))], { env: { ...process.env, PORT: String(port) }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("exit", () => reject(new Error("The preview server did not start")));
  });
  // The machines of the pipeline have no graphics card.
  browser = await chromium.launch({ channel: "chrome", args: software ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : ["--ignore-gpu-blocklist"] });
});

after(async () => {
  await browser?.close();
  server?.kill();
});

/** Opens the site and collects everything that goes wrong on the way. */
async function visit({ path = "", from = browser, ...options } = {}) {
  const context = await from.newContext({ viewport: { width: 900, height: 600 }, permissions: ["clipboard-read", "clipboard-write"], ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  const problems = [];
  const files = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("response", (response) => {
    files.push(new URL(response.url()).pathname);
    if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
  });
  await page.goto(site + path);
  const stage = (state) => page.waitForFunction((state) => document.documentElement.dataset.stage === state, state, { timeout: 120_000 });
  return { page, problems, files, stage, close: () => context.close() };
}

const count = (page) => page.locator(".header .count").innerText();
const isStill = (file) => /\/media\/(hero|skin|lime|inside|open|can-lime)\./.test(file);

describe("the site", { timeout: 600_000 }, () => {
  let link = "";

  it("shows the 3D picture and lets people build a pack", async () => {
    const { page, problems, files, stage, close } = await visit();
    await stage("on");
    assert.equal(await count(page), "0/6");
    assert.equal(files.some(isStill), false, "still pictures are only for browsers without 3D");

    // With the keyboard, from a chapter further down.
    await page.locator("#lime button").focus();
    await page.keyboard.press("Enter");
    assert.equal(await count(page), "1/6");

    await page.locator('.header nav a[href="#pack"]').click();
    await page.waitForFunction(() => Math.abs(document.querySelector("#pack").getBoundingClientRect().top) < 4);
    await page.getByRole("button", { name: "Add one Pineapple" }).click();
    await page.getByRole("button", { name: "Add Dragon fruit" }).click();
    assert.equal(await count(page), "3/6");
    await page.getByRole("button", { name: "Take out one Lime" }).click();
    assert.equal(await count(page), "2/6");
    await page.getByRole("button", { name: "Surprise me" }).click();
    assert.equal(await count(page), "6/6");
    assert.equal(await page.getByRole("button", { name: "Add one Blueberry" }).isDisabled(), true);

    await page.getByRole("button", { name: "Share my pack" }).click();
    await page.getByText("Link copied").waitFor();
    link = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(link, /\?pack=ad[oalbpd]{4}#pack$/);

    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save a picture" }).click({ timeout: 60_000 });
    const picture = await download;
    assert.equal(picture.suggestedFilename(), "my-skal-six-pack.png");
    assert.ok((await stat(await picture.path())).size > 40_000, "the picture is not empty");

    await page.reload();
    assert.equal(await count(page), "6/6", "the pack is still there after a reload");
    assert.deepEqual(problems, []);
    await close();
  });

  it("opens a shared pack", async () => {
    const { page, problems, close } = await visit({ path: new URL(link).search + "#pack" });
    await page.waitForFunction(() => document.querySelector(".header .count").textContent === "6/6");
    assert.deepEqual(problems, []);
    await close();
  });

  it("answers questions at the end of the page", async () => {
    const { page, close } = await visit();
    const question = page.getByText("Can I buy it?");
    await question.click();
    assert.equal(await page.getByText("Skal is a concept brand and this website is a design study").isVisible(), true);
    await close();
  });

  const phone = (width, height) => ({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });

  /** Pairs of things that cover each other although both should be readable. */
  const collisions = (page, selectors) =>
    page.evaluate((selectors) => {
      const boxes = selectors.flatMap((selector) => [...document.querySelectorAll(selector)].map((element) => ({ selector, element, box: element.getBoundingClientRect() }))).filter(({ box }) => box.width > 1);
      const found = [];
      boxes.forEach((a, i) => {
        if (a.box.left < -1 || a.box.right > innerWidth + 1) found.push(`${a.selector} sticks out`);
        for (const b of boxes.slice(i + 1)) if (a.box.left < b.box.right - 1 && b.box.left < a.box.right - 1 && a.box.top < b.box.bottom - 1 && b.box.top < a.box.bottom - 1) found.push(`${a.selector} and ${b.selector}`);
      });
      return found;
    }, selectors);

  /** Goes to a chapter and waits until its text has arrived. */
  const jump = async (page, id) => {
    await page.evaluate((id) => scrollTo({ top: document.getElementById(id).getBoundingClientRect().top + scrollY, behavior: "instant" }), id);
    // Without a graphics card a single picture can take seconds, and texts move with the pictures.
    await page.waitForFunction((id) => {
      const section = document.getElementById(id);
      return Number(section.style.getPropertyValue("--seen")) > 0.99 && !section.getAnimations({ subtree: true }).length;
    }, id);
  };

  it("works on a phone and for people who want less motion", async () => {
    const { page, problems, stage, close } = await visit(phone(390, 780));
    await stage("on");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "nothing sticks out to the side");
    await page.locator("#pack").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Add one Blueberry" }).tap();
    assert.equal(await count(page), "1/6");
    assert.deepEqual(problems, []);
    await close();
  });

  it("has a menu where the header is too small for all places", async () => {
    const { page, problems, stage, close } = await visit(phone(390, 664));
    await stage("on");
    await page.getByRole("button", { name: "Menu" }).tap();
    const menu = page.getByRole("dialog", { name: "Menu" });
    assert.equal(await menu.getByRole("link").count(), 9);
    await page.keyboard.press("Escape");
    assert.equal(await menu.isVisible(), false);
    await page.getByRole("button", { name: "Menu" }).tap();
    await menu.getByRole("link", { name: "Passion fruit" }).tap();
    assert.equal(await menu.isVisible(), false);
    await page.waitForFunction(() => Math.abs(document.querySelector("#passion-fruit").getBoundingClientRect().top) < 2);
    assert.deepEqual(problems, []);
    await close();
  });

  for (const [name, width, height] of [["small phone", 320, 568], ["phone", 390, 664], ["phone held sideways", 667, 340]])
    it(`keeps everything apart on a ${name}`, async () => {
      const { page, problems, stage, close } = await visit(phone(width, height));
      await stage("on");
      await jump(page, "pack");
      const parts = [".pack h2", ".pack .shelf-can", ".pack .shelf-name", ".pack .stepper", ".pack .slots", ".pack .state", ".pack .tray .button"];
      assert.deepEqual(await collisions(page, parts), []);
      await page.getByRole("button", { name: "Surprise me" }).tap();
      await page.getByRole("button", { name: "Save a picture" }).waitFor();
      assert.deepEqual(await collisions(page, parts), [], "with a full pack");
      await jump(page, "inside");
      assert.deepEqual(await collisions(page, ["#inside h2", "#inside .panel p", "#inside .facts > div", ".header-logo"]), []);
      assert.deepEqual(problems, []);
      await close();
    });

  it("turns the front of the can to people who arrive through a link", async () => {
    const { page, stage, close } = await visit({ path: "?film", viewport: { width: 1300, height: 1200 }, reducedMotion: "reduce" });
    await stage("on");
    await page.waitForFunction(() => window.stage);
    // A glide ends a hair above the chapter, which is where the can used to look away. One pixel of 1200 is as close.
    await page.evaluate(() => scrollTo({ top: document.getElementById("lime").getBoundingClientRect().top + scrollY - 1, behavior: "instant" }));
    await page.waitForFunction(() => window.stage.moment.cursor > 3.999);
    const turned = await page.evaluate(() => (window.stage.can.group.rotation.y * 180) / Math.PI);
    assert.ok(Math.abs(turned - 360 * Math.round(turned / 360)) < 30, `turned by ${turned} degrees`);
    await close();
  });

  it("shows photographs where 3D is not available", async () => {
    const plain = await chromium.launch({ channel: "chrome", args: ["--disable-3d-apis"] });
    try {
      const { page, files, stage, close } = await visit({ from: plain });
      await stage("off");
      await page.waitForFunction(() => getComputedStyle(document.querySelector(".hero .pin")).backgroundImage.includes("url("));
      await page.locator("#lime").scrollIntoViewIfNeeded();
      await page.locator("#lime button").click();
      await page.getByRole("button", { name: "Add Pineapple" }).click();
      assert.equal(await count(page), "2/6");
      assert.ok(files.some(isStill));
      await close();
    } finally {
      await plain.close();
    }
  });

  it("gives people with a mouse a slice of fruit instead of the arrow", async () => {
    // Without the 3D picture, because software that draws it is so slow that the arrow stays.
    const plain = await chromium.launch({ channel: "chrome", args: ["--disable-3d-apis"] });
    try {
      const { page, problems, stage } = await visit({ from: plain, viewport: { width: 1200, height: 760 } });
      await stage("off");
      const held = () => page.evaluate(() => document.documentElement.hasAttribute("data-pointer"));
      const fruit = () => page.evaluate(() => Number(document.querySelector(".pointer").style.getPropertyValue("--fruit")));
      assert.equal(await held(), false, "the arrow stays until the mouse moves");
      await page.mouse.move(500, 200);
      await page.mouse.move(520, 220);
      assert.equal(await held(), true);
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("h1")).cursor), "none");
      const { x, y } = await page.evaluate(() => document.querySelector(".pointer-hand").getBoundingClientRect());
      assert.deepEqual([x, y], [520, 220], "the middle of the slice is where people click");
      assert.equal(await fruit(), 0);

      await page.locator("#lime button").hover();
      assert.equal(await page.locator(".pointer[data-over]").count(), 1, "a ring shows what can be clicked");
      await page.locator(".shelf-place").nth(3).hover();
      assert.equal(await fruit(), 3, "it is the fruit of the can under it");
      assert.deepEqual(problems, []);

      const touch = await visit({ from: plain, ...phone(390, 780) });
      await touch.stage("off");
      await touch.page.touchscreen.tap(200, 300);
      assert.equal(await touch.page.evaluate(() => document.documentElement.hasAttribute("data-pointer")), false);
    } finally {
      await plain.close();
    }
  });

  it("has an icon for every browser and home screen", async () => {
    const { page, problems, close } = await visit({ javaScriptEnabled: false });
    const links = await page.locator('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]').evaluateAll((all) => all.map(({ rel, href }) => ({ rel, href })));
    assert.deepEqual(links.map(({ rel }) => rel).sort(), ["apple-touch-icon", "icon", "icon", "manifest"]);
    for (const { href } of links) assert.equal((await fetch(href)).status, 200, href);

    const { href } = links.find(({ rel }) => rel === "manifest");
    const manifest = await (await fetch(href)).json();
    assert.equal((await fetch(new URL(manifest.start_url, href))).status, 200);
    for (const { src, sizes } of manifest.icons) {
      const file = Buffer.from(await (await fetch(new URL(src, href))).arrayBuffer());
      // Width and height stand at the start of every PNG file.
      assert.equal(`${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`, sizes, src);
    }
    assert.deepEqual(problems, []);
    await close();
  });

  it("can be read without JavaScript", async () => {
    const { page, files, close } = await visit({ javaScriptEnabled: false });
    for (const name of ["Energy with the peel on", "Blood orange", "Dragon fruit", "Under the last peel there is only fruit"]) assert.equal(await page.getByRole("heading", { name }).isVisible(), true, name);
    assert.equal(await page.locator("button:visible:not(.shelf-can)").count(), 0, "buttons without a function are hidden");
    assert.ok(files.some(isStill));
    await close();
  });

  it("has a page for wrong addresses", async () => {
    const { page, close } = await visit({ path: "nothing-here" });
    await page.getByRole("heading", { name: "Somebody peeled this page off" }).waitFor();
    await page.getByRole("link", { name: "Back to the cans" }).click();
    await page.getByRole("heading", { name: "Energy with the peel on" }).waitFor();
    await close();
  });
});
