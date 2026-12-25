"""Cuts one font file per wall word, wide or narrow enough to give every word the same width."""

import json
import sys
from pathlib import Path

import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

WORDS = {
    "skal": "SKAL",
    "blood-orange": "BLODAPELSIN",
    "pineapple": "ANANAS",
    "lime": "LIME",
    "blueberry": "BLÅBÄR",
    "passion-fruit": "PASSIONSFRUKT",
    "dragon-fruit": "DRAKFRUKT",
}
RATIO = 5.6  # width : height of the capitals


def layout(file, word):
    font = hb.Font(hb.Face(hb.Blob.from_file_path(str(file))))
    buffer = hb.Buffer()
    buffer.add_str(word)
    buffer.guess_segment_properties()
    hb.shape(font, buffer, {"kern": True})
    x, places = 0, []
    for position in buffer.glyph_positions:
        places.append(x)
        x += position.x_advance
    return places, x


def main(source, out):
    out.mkdir(parents=True, exist_ok=True)
    plan = {}
    for name, word in WORDS.items():
        low, high = 50.0, 150.0
        for _ in range(9):
            middle = (low + high) / 2
            font = instantiateVariableFont(TTFont(source), {"wdth": middle, "wght": 900})
            file = out / f"{name}.ttf"
            font.save(file)
            places, width = layout(file, word)
            capital = font["OS/2"].sCapHeight or 700
            if width / capital > RATIO:
                high = middle
            else:
                low = middle
        em = font["head"].unitsPerEm
        plan[name] = {"word": word, "at": [p / capital for p in places], "width": width / capital, "size": em / capital}
        print(f"{word}: width axis {middle:.0f}, {width / capital:.2f} capitals wide")
    (out / "plan.json").write_text(json.dumps(plan))


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
