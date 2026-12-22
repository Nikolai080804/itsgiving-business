#!/usr/bin/env python3
"""
The original program with our memes, for the desktop apps of Zoom and Teams.

A Chrome extension cannot reach those apps. The original can: it publishes a virtual camera
through OBS. This file starts it unchanged and only swaps the pictures, so every update of
its_giving_v2.py arrives here as well.

    python desktop/run_business.py --calibrate     once, seven seconds
    python desktop/run_business.py                 then pick "OBS Virtual Camera" in Zoom or Teams

All options of the original work here too. Gestures and speech of the extension do not.
"""
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import its_giving_v2 as original  # noqa: E402  (needs the path above)

# Her pose -> our meme. A pose without a picture here keeps hers.
MEMES = {
    "time_out": "this-is-fine",
    "heart": "merkel-rhombus",
    "cover_nose": "michael-scott-no",
    "crashing_out": "panik",
    "dance": "lumbergh",
    "nose_closed": "not-stonks",
    "flirty": "math-lady",
    "hand_up": "stonks",
    "tongue_out": "take-my-money",
    "open_mouth": "surprised-pikachu",
    "disgusted": "picard-facepalm",
    "talking_to_wall": "confused-travolta",
    "suspicious": "futurama-fry",
    "spin": "homer-bushes",
}
FOLDERS = [os.path.join(ROOT, "local", "memes"), os.path.join(ROOT, "extension", "pack", "media")]
EXTENSIONS = (".gif", ".png", ".jpg", ".jpeg")

find_original_asset = original.find_asset_file


def find_asset_file(pose):
    name = MEMES.get(pose)
    for folder in FOLDERS:
        for extension in EXTENSIONS:
            path = os.path.join(folder, f"{name}{extension}")
            if name and os.path.exists(path):
                return path
    return find_original_asset(pose)


def main():
    original.find_asset_file = find_asset_file
    # Her calibration.json is part of the repository. Ours stays out of it.
    os.makedirs(os.path.join(ROOT, "local"), exist_ok=True)
    original.CALIB_FILE = os.path.join("local", "calibration.json")
    original.main()


if __name__ == "__main__":
    main()
