<h1 align="center">SKAL</h1>

<p align="center"><b>Energy with the peel on.</b><br>
A landing page for an energy drink in six fruit flavours, told as one long scroll in 3D.</p>

<p align="center">
  <a href="https://dulaj007.github.io/skal-energy/"><b>Open the website</b></a> ·
  <a href="#run-it">Run it</a> ·
  <a href="#how-it-is-built">How it is built</a> ·
  <a href="tools/README.md">How the fruit is made</a>
</p>

![A film of the page: one can after the other peels into the next flavour, six cans stand in a row, and the ring flies off](docs/film.webp)

*Skal* is Swedish for peel. Every can wears the embossed skin of its fruit. Scroll, and the skin comes off in one long spiral with the next flavour waiting below it, while the wall behind takes the colour of the fruit's flesh. Under the last peel there is no can left, only fruit. At the very end the ring flies off and lands above the A: *skål*, cheers.

![The lime skin peels off the can and shows the blueberry skin below it](docs/peel.webp)

> Skal is a concept brand and a design study. There is no drink to buy.

## What you can do on the page

| | |
|---|---|
| ![Close-up of the embossed can with drops of water](docs/skin.webp) | ![A lime can between slices of lime](docs/lime.webp) |
| **Look closely.** The skin of the fruit is pressed into the metal and catches the light, down to the drops of water. | **Peel six flavours.** Blood orange, pineapple, lime, blueberry, passion fruit and dragon fruit. |
| ![Six slices of fruit stacked in the shape of a can](docs/inside.webp) | ![Six cans next to each other with buttons to add them](docs/pack.webp) |
| **See what is inside.** The can becomes a stack of six slices. | **Build a six-pack.** Share it as a link or save it as a picture. It stays in your browser. |

![Four phones: the first screen, pineapple, the stack of slices with its numbers, and the six-pack](docs/phones.webp)

**On a phone** the page has a layout of its own. The can, the fruits and the big names arrange themselves in the space above the text, whatever the size of the screen, and a menu leads to every flavour.

**With a mouse** you hold a slice of the fruit you are looking at. It rolls with your hand, drips when you are fast, squirts when you click, and puts a ring around everything that can be clicked.

![The pointer: a slice of blood orange, juice from a slice of lime, and a ring over a can and over a button](docs/pointer.webp)

There is also sound, made in the browser and switched off until you ask for it.

## Run it

You need Node 22 or newer.

```bash
npm install
npm run dev            # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run build` | Writes the finished static site to `out/` |
| `npm run preview` | Serves `out/` on http://localhost:4000 |
| `npm run lint`, `npm run typecheck` | ESLint and TypeScript |
| `npm test` | Unit tests for the pack, the timeline, the peel and the colours |
| `npm run test:browser` | Uses the built site in your Chrome: keyboard, mouse, sharing, phones upright and sideways, no 3D, no JavaScript |

Two settings, both optional: `BASE_PATH=/skal-energy` when the site lives in a sub-folder, and `SITE_URL=https://example.com` for link previews. Vercel knows both by itself. The site is only files, so any web host will do.

## How it is built

Next.js 16 and React 19 for the page, three.js for the picture, plain CSS. No animation library, no post-processing library, no stock textures or models.

```
src/
  content.ts        texts and colours of the six flavours
  app/              page, styles, fallback pictures
  components/       header, chapters, six-pack builder, pointer
  lib/              six-pack, storage, sounds
  stage/            the 3D picture
    timeline.ts     scroll position -> chapter and progress
    frame.ts        how picture and text share the window
    shots.ts        where can, camera and light are in every chapter
    peel.ts         the spiral cut
    fruits.ts       where fruits fly, and the stack of slices
    materials.ts    printed metal, wet flesh, skins
    light.ts        key light, studio reflections, soft shadows
    post.ts         glow and colour finish
    stage.ts        brings everything together, once per frame
tools/              the code that makes textures, letters, models and icons
```

A few details that may be interesting:

- **One input.** The whole film is a function of the scroll position ([timeline.ts](src/stage/timeline.ts)). It runs backwards as well as forwards, and it rests whenever there is something to read.
- **The peel** ([peel.ts](src/stage/peel.ts)) cuts the wall of the can along a helix. Behind the knife the strip lies on the metal. In front of it the strip is rebuilt for every picture by walking along its length and bending a little with each step, so it can never tear off.
- **Flesh that glows.** The alpha channel of every cut face says how much light it lets through. Slices light up when the lamp is behind them.
- **The light** is a spotlight that shines through a moving caustic pattern, like sun through a full glass. The metal mirrors a small photo studio that is painted in the colour of the current wall.
- **Phones** ([frame.ts](src/stage/frame.ts)). The page measures how much room the text of a chapter leaves, and every pose is calculated from that. The canvas goes on below the address bar, so nothing jumps or stretches when the bar hides.
- **Everybody gets a page.** Without WebGL or JavaScript there are photographs of the same scenes. With reduced motion nothing moves by itself. All texts are ordinary HTML and all controls work with the keyboard.
- **It stays fast.** Flavours load one after the other behind the first picture, shaders are warmed up before they are needed, and slow devices get fewer pixels instead of fewer frames.

## Licence

The code is under the [MIT licence](LICENSE). The typefaces [Anybody](https://github.com/Etcetera-Type-Co/Anybody) and [Familjen Grotesk](https://github.com/Familjen/Familjen-Grotesk) are under the SIL Open Font License; the texts are next to the files in [src/fonts](src/fonts).
