# How the fruit is made

Everything you see on the website comes out of the scripts in this folder. There is no photograph, no scan and no model from a library in it. The finished files are part of the repository, so you only need this if you want to change them.

```bash
python -m pip install -r tools/requirements.txt
python tools/build.py --blender /path/to/blender     # about six minutes
npm run assets -- tools/out                          # packs the result into public/
```

You also need [Blender 5](https://www.blender.org/download/) and two variable fonts in `tools/fonts/`, both from Google Fonts: [Anybody](https://fonts.google.com/specimen/Anybody) as `Anybody.ttf` and [Familjen Grotesk](https://fonts.google.com/specimen/Familjen+Grotesk) as `FamiljenGrotesk.ttf`.

| Script | What it makes |
|---|---|
| `skins.py` | The six skins that are pressed into the cans, as tiles in real millimetres |
| `faces.py` | The cut faces: segments, juice sacs, seeds, and how much light each part lets through |
| `wholes.py` | Skins and shapes of whole fruits, computed on a sphere so nothing is squeezed at the poles |
| `leaves.py` | Leaves, and the rings and embossed words of the lid |
| `label.py` | What is printed on the cans |
| `dew.py` | Drops of water on cold metal |
| `letters.py` | One cut of the variable font per wall word, so that LIME and PASSIONSFRUKT fill the same width |
| `models.py` | Cans, fruits, leaves and letters as meshes, in Blender |
| `noise.py` | Shared helpers: noise, cells and normal maps |
| `pack.mjs` | Turns all of it into WebP and one compressed GLB |

`slices.mjs` packs the six cut faces into one small picture for the mouse pointer. `icons.mjs` makes the icons for browser tabs and home screens. Both only need Node:

```bash
node tools/slices.mjs
node tools/icons.mjs
```

`photos.mjs` takes the pictures of the running site: the ones in the main README, the preview for shared links, and the photographs that visitors without 3D get to see. Run it again after you change how something looks:

```bash
npm run dev
node tools/photos.mjs http://localhost:3000
```
