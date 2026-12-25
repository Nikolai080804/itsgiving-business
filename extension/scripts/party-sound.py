"""Cuts the music of the party: four bars of a disco track with one air horn at the start.

    python3 scripts/party-sound.py <"Aurea Carmina.mp3" from incompetech.com>

"Aurea Carmina" by Kevin MacLeod, 115 beats a minute, CC BY 4.0. The original is not in this repository.
Bars 12 to 15 are one phrase with strings and brass over a kick on every beat; the band stops at its end.
The light runs at the same speed, see BEAT_MS in src/engine/draw/effects/party.ts.
Needs numpy and ffmpeg.
"""
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

RATE = 48_000
SOUNDS = Path(__file__).resolve().parent.parent / "pack" / "sounds"
FFMPEG = next((str(p) for p in [Path.home() / ".local/bin/ffmpeg"] if p.exists()), "ffmpeg")

BEAT = 60 / 115
FIRST_KICK = 0.2865  # measured on the bars where the kick plays alone
START_BAR, BARS = 12, 4
LEAD_IN = 0.012  # keeps the attack of the first kick
FADE_OUT = 0.35
LOUDNESS = -15.6
HORN_GAIN = 0.62
HORN_LENGTH = 0.95
DUCK = 0.5  # the band under the horn


def read(path):
    raw = subprocess.run([FFMPEG, "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(raw, "<f4").astype(float)


def loudness(path):
    """Integrated loudness in LUFS."""
    log = subprocess.run([FFMPEG, "-hide_banner", "-i", str(path), "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", log)[-1])


def level(x):
    return np.sqrt(np.mean(x**2))


def ramp(n, start, end):
    return start + (end - start) * (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n)))


def main(source):
    song = read(source)
    start = FIRST_KICK + START_BAR * 4 * BEAT - LEAD_IN
    length = BARS * 4 * BEAT
    band = song[int(start * RATE) : int((start + length) * RATE)].copy()
    band /= level(band)
    band[: int(0.004 * RATE)] *= np.linspace(0, 1, int(0.004 * RATE))
    band[-int(FADE_OUT * RATE) :] *= ramp(int(FADE_OUT * RATE), 1, 0)

    horn = read(SOUNDS / "air-horn.mp3")
    horn = horn[np.argmax(np.abs(horn) > 0.05) :][: int(HORN_LENGTH * RATE)]
    horn /= level(horn)
    horn[-int(0.3 * RATE) :] *= ramp(int(0.3 * RATE), 1, 0)

    # The band steps back while the horn sounds and is all there from the third beat on.
    under = np.ones(len(band))
    held, back = int(0.7 * RATE), int(0.35 * RATE)
    under[:held] = DUCK
    under[held : held + back] = ramp(back, DUCK, 1)
    mix = band * under
    mix[: len(horn)] += horn * HORN_GAIN
    mix *= 0.7 / np.max(np.abs(mix))

    path = SOUNDS / "disco.wav"
    with wave.open(str(path), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes((mix * 32767).astype("<i2").tobytes())
    # As loud as the other sounds of the pack. One constant gain, so that the beat keeps its punch, and a limiter for the few peaks.
    gain = LOUDNESS - loudness(path)
    subprocess.run([FFMPEG, "-v", "error", "-y", "-i", str(path), "-af", f"volume={gain:.2f}dB,alimiter=limit=0.79:attack=2:release=60:level=false", "-ar", str(RATE), "-ac", "1", "-b:a", "128k", str(path.with_suffix(".mp3"))], check=True)
    path.unlink()
    print("disco", round(len(mix) / RATE * 1000), "ms")


if __name__ == "__main__":
    main(sys.argv[1])
