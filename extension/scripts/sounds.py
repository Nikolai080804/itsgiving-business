"""Makes the two sounds that are our own: rainbow chime, ta-da. The music of the party is cut by party-sound.py.

    python3 scripts/sounds.py        needs numpy and ffmpeg, writes pack/sounds/*.mp3
"""
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

RATE = 48_000
OUT = Path(__file__).resolve().parent.parent / "pack" / "sounds"
rng = np.random.default_rng(4)


def t(seconds):
    return np.arange(int(seconds * RATE)) / RATE


def note(semitones_from_a4):
    return 440 * 2 ** (semitones_from_a4 / 12)


def saw(freq, time, voices=3, detune=0.004):
    out = np.zeros_like(time)
    for k in range(voices):
        f = freq * (1 + detune * (k - (voices - 1) / 2))
        # A band-limited saw: harmonics up to 9 kHz.
        for h in range(1, max(2, int(9000 / f))):
            out += np.sin(2 * np.pi * f * h * time + k) / h
    return out / voices


def lowpass(x, cutoff):
    """One pole, forward only."""
    a = np.exp(-2 * np.pi * cutoff / RATE)
    y = np.empty_like(x)
    last = 0.0
    for i, v in enumerate(x):
        last = (1 - a) * v + a * last
        y[i] = last
    return y


def add(track, sound, at, gain=1.0):
    start = int(at * RATE)
    part = sound[: max(0, len(track) - start)]
    track[start : start + len(part)] += part * gain


def rainbow():
    track = np.zeros(int(3.2 * RATE))
    scale = [0, 2, 4, 7, 9]
    for i in range(20):
        semitone = -9 + 12 * (i // 5) + scale[i % 5]
        time = t(1.6)
        f = note(semitone)
        tone = (np.sin(2 * np.pi * f * time) + 0.35 * np.sin(2 * np.pi * 2 * f * time) + 0.12 * np.sin(2 * np.pi * 3.01 * f * time)) * np.exp(-time * 3.4)
        add(track, tone * np.minimum(1, time * 400), i * 0.042, 0.28)
    for i in range(26):
        time = t(0.5)
        f = note(27 + scale[int(rng.integers(5))] + 12 * int(rng.integers(2)))
        add(track, np.sin(2 * np.pi * f * time) * np.exp(-time * 11), 0.8 + rng.random() * 1.7, 0.07)
    time = t(2.3)
    choir = sum(np.sin(2 * np.pi * note(n) * time + 0.4 * np.sin(2 * np.pi * 5 * time)) for n in (3, 7, 10, 15)) / 4
    add(track, choir * np.minimum(1, time * 3) * np.exp(-time * 1.3), 0.75, 0.5)
    return np.tanh(track)


def ta_da():
    track = np.zeros(int(1.7 * RATE))
    for at, length, chord in ((0.0, 0.13, (-5, -1, 2)), (0.17, 1.4, (0, 4, 7, 12))):
        time = t(length)
        brass = sum(saw(note(n), time) for n in chord) / len(chord)
        shape = np.minimum(1, time * 60) * np.exp(-time * (3 if length > 1 else 6))
        add(track, lowpass(brass * shape, 2600), at, 0.8)
    hit = t(1.2)
    noise = rng.standard_normal(len(hit))
    add(track, (noise - lowpass(noise, 5000)) * np.exp(-hit * 4.5), 0.17, 0.12)
    return np.tanh(track)


def save(name, samples):
    samples = samples / np.max(np.abs(samples)) * 0.7
    path = OUT / f"{name}.wav"
    with wave.open(str(path), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes((samples * 32767).astype("<i2").tobytes())
    # As loud as the other sounds of the pack.
    subprocess.run([FFMPEG, "-v", "error", "-y", "-i", path, "-af", "loudnorm=I=-16.5:TP=-2:LRA=7", "-ar", str(RATE), "-ac", "1", "-b:a", "96k", path.with_suffix(".mp3")], check=True)
    path.unlink()
    print(name, round(len(samples) / RATE, 2), "s")


FFMPEG = next((str(p) for p in [Path.home() / ".local/bin/ffmpeg"] if p.exists()), "ffmpeg")
if __name__ == "__main__":
    for name, make in {"rainbow": rainbow, "ta-da": ta_da}.items():
        if len(sys.argv) < 2 or name in sys.argv[1:]:
            save(name, make())
