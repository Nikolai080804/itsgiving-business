// Parts adapted from Overreact (MIT, Taradepan R and contributors)

import { clamp, smooth } from './motion.ts';

type Picture = ImageBitmap | OffscreenCanvas;

/**
 * Confidence to opacity. A bit of the last mask is mixed in against flicker at the edges; the steep
 * middle keeps a moved arm from leaving a ghost. `memory` is updated in place.
 */
export function maskToAlpha(data: Float32Array, memory: Float32Array, out: Uint8ClampedArray, fresh = 0.7): void {
  for (let i = 0; i < data.length; i++) {
    const v = clamp(data[i] ?? 0) * fresh + (memory[i] ?? 0) * (1 - fresh);
    memory[i] = v;
    out[i * 4 + 3] = smooth(0.32, 0.72, v) * 255;
  }
}

/** Cuts the person out of the current frame, only when somebody asks for it. */
export class PersonLayer {
  #mask: OffscreenCanvas | null = null;
  #raw: OffscreenCanvas | null = null;
  #image: ImageData | null = null;
  #memory = new Float32Array(0);
  #cut: OffscreenCanvas | null = null;
  #cutFrom: Picture | null = null;
  #has = false;

  get ready(): boolean {
    return this.#has;
  }

  setMask(data: Float32Array | null, width: number, height: number): void {
    this.#cutFrom = null;
    this.#has = !!data && width > 0 && height > 0 && data.length >= width * height;
    if (!data || !this.#has) {
      this.#memory = new Float32Array(0);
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
  }

  /** A new camera picture: the old cut-out is no longer valid. */
  newFrame(): void {
    this.#cutFrom = null;
  }

  /** `mirrored` turns the cut-out of the unmirrored frame round. */
  draw(ctx: OffscreenCanvasRenderingContext2D, frame: Picture, mirrored: boolean): void {
    const { width: w, height: h } = frame;
    if (!this.#has || !this.#mask) return;
    if (this.#cutFrom !== frame || !this.#cut) {
      if (!this.#cut || this.#cut.width !== w || this.#cut.height !== h) this.#cut = new OffscreenCanvas(w, h);
      const g = this.#cut.getContext('2d');
      if (!g) return;
      g.globalCompositeOperation = 'copy';
      g.imageSmoothingQuality = 'high';
      g.drawImage(this.#mask, 0, 0, w, h);
      g.globalCompositeOperation = 'source-in';
      g.drawImage(frame, 0, 0);
      this.#cutFrom = frame;
    }
    ctx.save();
    ctx.setTransform(mirrored ? -1 : 1, 0, 0, 1, mirrored ? w : 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.#cut, 0, 0);
    ctx.restore();
  }
}
