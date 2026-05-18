"""Makes every texture, font and model of the website from nothing but code.

python tools/build.py --blender <path to blender> [--fonts tools/fonts] [--out tools/out]

Needs the packages in requirements.txt, Blender 5 and the two variable fonts named in the
README of this folder. Afterwards `npm run assets` packs the result for the browser.
"""

import argparse
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).parent


def main():
    options = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    options.add_argument("--blender", default="blender")
    options.add_argument("--fonts", type=Path, default=HERE / "fonts")
    options.add_argument("--out", type=Path, default=HERE / "out")
    given = options.parse_args()
    out = given.out.resolve()
    display, text = (given.fonts.resolve() / name for name in ("Anybody.ttf", "FamiljenGrotesk.ttf"))
    for font in (display, text):
        if not font.exists():
            sys.exit(f"{font} is missing, see tools/README.md")

    def python(script, *arguments):
        return [sys.executable, HERE / script, *arguments]

    steps = [
        python("skins.py", out / "skins"),
        python("faces.py", out / "faces"),
        python("wholes.py", out / "wholes"),
        python("letters.py", display, out / "words"),
        python("leaves.py", out / "faces", out / "words" / "skal.ttf"),
        python("label.py", out / "print", display, text),
        python("dew.py", out / "faces"),
        [given.blender, "-b", "-P", HERE / "models.py", "--", out, out / "scene.glb"],
    ]
    for folder in ("skins", "faces", "wholes", "words", "print"):
        (out / folder).mkdir(parents=True, exist_ok=True)
    for step in steps:
        start = time.time()
        subprocess.run([str(part) for part in step], check=True, stdout=subprocess.DEVNULL)
        name = next(Path(part).name for part in step if str(part).endswith(".py"))
        print(f"{name:12} {time.time() - start:5.1f} s", flush=True)


if __name__ == "__main__":
    main()
