"""Makes the two textures of the party's dollar bills from public domain scans.

    python3 scripts/bills.py <Usdollar100front.jpg> <"US $100 series 2006 reverse.jpg">

Both scans are on Wikimedia Commons, see pack/bills.json. The front was scanned much whiter than the
back, so it gets the paper tone of a bill that has been in a few pockets. Needs Pillow.
"""
import sys
from pathlib import Path

from PIL import Image, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "pack" / "bills"
SIZE = (1024, 436)
PAPER = (222, 222, 199)  # of the back


def texture(source, name, trim, paper=None):
    image = Image.open(source).convert("RGB")
    w, h = image.size
    image = image.crop((round(w * trim), round(h * trim * 2), round(w * (1 - trim)), round(h * (1 - trim * 2))))
    image = image.resize(SIZE, Image.LANCZOS)
    if paper:
        # White becomes paper and black becomes ink that has faded a little towards green.
        ink = (22, 30, 25)
        curves = [[round(ink[c] + (paper[c] - ink[c]) * min(1, i / 248)) for i in range(256)] for c in range(3)]
        image = image.point([v for curve in curves for v in curve])
    image = image.filter(ImageFilter.UnsharpMask(0.6, 40, 0))
    image.save(OUT / f"{name}.webp", quality=80, method=6)
    print(name, (OUT / f"{name}.webp").stat().st_size // 1024, "kB")


if __name__ == "__main__":
    texture(sys.argv[1], "front", 0.001, PAPER)
    texture(sys.argv[2], "back", 0.004)
