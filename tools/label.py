"""What is printed on the cans: red = bare aluminium, green = cream ink.

The picture is the whole wall of the can unrolled, front in the middle. Lengths in mm.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

AROUND, TALL = 166.5, 127.9
WIDTH, HEIGHT = 2048, 1572
OVER = 2
K = WIDTH / AROUND * OVER

FLAVOURS = {
    "blood-orange": ("Blodapelsin", "Blood orange"),
    "pineapple": ("Ananas", "Pineapple"),
    "lime": ("Lime", "Lime"),
    "blueberry": ("Blåbär", "Blueberry"),
    "passion-fruit": ("Passionsfrukt", "Passion fruit"),
    "dragon-fruit": ("Drakfrukt", "Dragon fruit"),
}


class Label:
    def __init__(self, display, text):
        self.display, self.text = display, text
        self.layers = [Image.new("L", (WIDTH * OVER, HEIGHT * OVER)) for _ in range(2)]
        self.draw = [ImageDraw.Draw(layer) for layer in self.layers]

    def font(self, mm, width=None, weight=700):
        """Font whose capitals are mm high."""
        file = self.display if width else self.text
        font = ImageFont.truetype(file, 1000)
        axes = [weight, width] if width else [weight]
        names = [a["name"] for a in font.get_variation_axes()]
        if width and b"idth" in (names[0] if isinstance(names[0], bytes) else names[0].encode()):
            axes = [width, weight]
        font.set_variation_by_axes(axes)
        box = font.getbbox("H", anchor="ls")
        return font.font_variant(size=mm * K * 1000 / -box[1]), axes

    def write(self, layer, words, x, y, mm, width=None, weight=700, anchor="ls", space=0.0, turn=False):
        font, axes = self.font(mm, width, weight)
        font.set_variation_by_axes(axes)
        length = sum(font.getlength(c) + space * K for c in words) - space * K if space else font.getlength(words)
        start = {"l": 0, "m": -length / 2, "r": -length}[anchor[0]]
        target, draw = (self.layers[layer], self.draw[layer])
        if turn:
            size = int(length + 8 * K), int(mm * K * 2.4)
            target = Image.new("L", size)
            draw, px, py = ImageDraw.Draw(target), 4 * K, size[1] * 0.75
        else:
            px, py = x * K + start, y * K
        if space:
            for c in words:
                draw.text((px, py), c, 255, font, anchor="ls")
                px += font.getlength(c) + space * K
        else:
            draw.text((px, py), words, 255, font, anchor="ls")
        if turn:
            target = target.rotate(90, expand=True)
            self.layers[layer].paste(255, (int(x * K - size[1] * 0.75), int(y * K - length / 2 - 4 * K)), target)
        return length / K

    def ring(self, layer, x, y, radius, width):
        r = radius * K
        self.draw[layer].ellipse([x * K - r, y * K - r, x * K + r, y * K + r], outline=255, width=int(width * K))

    def line(self, layer, x0, y0, x1, y1, width):
        self.draw[layer].line([x0 * K, y0 * K, x1 * K, y1 * K], 255, int(width * K))


def make(display, text, swedish, english):
    label = Label(display, text)
    middle = AROUND / 2
    # Four letters, one on top of the other, as wide as the eye can see around the can.
    top, high, gap = 20.5, 18.6, 2.6
    for k, letter in enumerate("SKAL"):
        base = top + high + k * (high + gap)
        font, axes = label.font(high, 150, 900)
        font.set_variation_by_axes(axes)
        box = font.getbbox(letter, anchor="ls")
        stretch = 37.5 * K / (box[2] - box[0])
        big = Image.new("L", (int(box[2] - box[0]) + 4, int(-box[1] + box[3]) + 4))
        ImageDraw.Draw(big).text((2 - box[0], 2 - box[1]), letter, 255, font, anchor="ls")
        big = big.resize((int(big.width * stretch), big.height), Image.LANCZOS)
        label.layers[0].paste(255, (int(middle * K - big.width / 2), int(base * K + box[1]) - 2), big)
    label.write(1, swedish, middle, 111.4, 3.5, 100, 850, "ms")
    label.write(1, "Energy with the peel on", middle, 9.4 + 5.4, 1.75, None, 600, "ms")
    label.write(1, "250 ml", middle, 116.6, 1.75, None, 600, "ms")

    # The side: what the word means.
    x = middle + 34
    label.write(0, "SKÅL", x + 22.5, TALL / 2, 9.5, 120, 900, "ms", turn=True)
    y = 30
    for row, bold in (("Skal is Swedish for", 0), ("peel, rind, skin.", 0), ("", 0), ("Put a ring over", 0), ("the A and it is", 0), ("skål: cheers.", 1)):
        if row:
            label.write(1, row, x + 27, y, 1.62, None, 700 if bold else 500)
        y += 3.7
    label.ring(0, x + 32.5, 63.5, 5.2, 1.5)

    x = middle - 62
    label.write(1, f"{english} energy drink", x, 30, 1.75, None, 700)
    y = 35.5
    rows = ("Sparkling water, juice and peel", "of the whole fruit, cane sugar,", "citric acid, natural caffeine.", "", "Per can (250 ml):", "caffeine 80 mg, sugar 11 g,", "48 kcal")
    for row in rows:
        if row:
            label.write(1, row, x, y, 1.35, None, 500)
        y += 3.1
    label.line(1, x, 60.5, x + 32, 60.5, 0.25)
    y = 65
    for row in ("High caffeine content. Not", "recommended for children or", "pregnant or breast-feeding", "women (32 mg/100 ml)."):
        label.write(1, row, x, y, 1.35, None, 600)
        y += 3.1
    y += 2.5
    for row in ("A concept brand.", "This drink is not for sale."):
        label.write(1, row, x, y, 1.35, None, 500)
        y += 3.1
    for edge in (5.4, 122.6):
        label.line(0, 0, edge, AROUND, edge, 0.55)
    planes = [np.asarray(layer.resize((WIDTH, HEIGHT), Image.LANCZOS)) for layer in label.layers]
    return Image.fromarray(np.stack([*planes, np.zeros_like(planes[0])], -1))


def main(out, display, text):
    out.mkdir(parents=True, exist_ok=True)
    for name, words in FLAVOURS.items():
        make(display, text, *words).save(out / f"{name}-print.png")


if __name__ == "__main__":
    main(Path(sys.argv[1]), *sys.argv[2:4])
