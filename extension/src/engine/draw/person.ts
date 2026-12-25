// Parts adapted from Overreact (MIT, Taradepan R and contributors)

import type { Box } from '../../shared/protocol.ts';
import { clamp, smooth } from './motion.ts';
import { Trust, type Verdict } from './trust.ts';

/**
 * Confidence to opacity. A bit of the last mask is mixed in against flicker at the edges; the steep
 * middle keeps a moved arm from leaving a ghost. `memory` is updated in place.
 */
export function maskToAlpha(data: Float32Array, memory: Float32Array, out: Uint8ClampedArray, fresh = 0.7): void {
  for (let i = 0; i < data.length; i++) {
    const v = clamp(data[i] ?? 0) * fresh + (memory[i] ?? 0) * (1 - fresh);
    memory[i] = v;
    out[i * 4 + 3] = smooth(0.4, 0.8, v) * 255;
  }
}

/** Where the person is in the picture, for things that go behind them. */
export class PersonLayer {
  #mask: OffscreenCanvas | null = null;
  #raw: OffscreenCanvas | null = null;
  #image: ImageData | null = null;
  #memory = new Float32Array(0);
  #has = false;
  #trust = new Trust();
  #face: Box | null = null;

  /** Whether the outline may be used. Everything that goes behind the person asks for this. */
  get trusted(): boolean {
    return this.#has && this.#trust.earned;
  }

  /** The softened outline of the last mask, opacity in the alpha channel. */
  get outline(): OffscreenCanvas | null {
    return this.#has ? this.#mask : null;
  }

  /** What the check found last, for the storyboard. */
  get verdict(): Verdict {
    return this.#trust.last;
  }

  setMask(data: Float32Array | null, width: number, height: number): void {
    this.#has = !!data && width > 0 && height > 0 && data.length >= width * height;
    if (!data || !this.#has) {
      this.#memory = new Float32Array(0);
      this.#trust.forget();
      return;
    }
    if (!this.#raw || !this.#mask || this.#raw.width !== width || this.#raw.height !== height) {
      this.#raw = new OffscreenCanvas(width, height);
      this.#mask = new OffscreenCanvas(width, height);
      this.#image = new ImageData(width, height);
    }
    const first = this.#memory.length !== width * height;
    if (first) this.#memory = new Float32Array(width * height);
    const image = this.#image ?? new ImageData(width, height);
    maskToAlpha(data.subarray(0, width * height), this.#memory, image.data, first ? 1 : 0.7);
    this.#raw.getContext('2d')?.putImageData(image, 0, 0);
    // Softened while small: far cheaper than a blur on the full picture.
    const g = this.#mask.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, width, height);
    g.filter = `blur(${Math.max(0.5, width / 320)}px)`;
    g.drawImage(this.#raw, 0, 0);
    g.filter = 'none';
    this.#trust.see(data, width, height, this.#face);
  }

  /** The check needs to know where the face is. The last one stays while a hand hides it. */
  see(face: Box | null): void {
    if (face) this.#face = face;
  }
}
