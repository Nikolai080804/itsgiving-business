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
    out[i * 4 + 3] = smooth(0.4, 0.8, v) * 255;
  }
}

/** How far back shapes can be asked for. */
const REMEMBER_MS = 700;

interface Past {
  at: number;
  mask: OffscreenCanvas;
  tinted: Map<string, OffscreenCanvas>;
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
  /** Oldest first. Kept only while somebody draws shapes. */
  #past: Past[] = [];
  #shapesDrawn = false;

  get ready(): boolean {
    return this.#has;
  }

  setMask(data: Float32Array | null, width: number, height: number, now = 0): void {
    this.#cutFrom = null;
    this.#has = !!data && width > 0 && height > 0 && data.length >= width * height;
    if (!data || !this.#has) {
      this.#memory = new Float32Array(0);
      this.#past = [];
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
    if (this.#shapesDrawn) this.#remember(this.#mask, now);
    this.#shapesDrawn = false;
  }

  #remember(mask: OffscreenCanvas, now: number): void {
    this.#past = this.#past.filter((one) => one.at < now && now - one.at <= REMEMBER_MS);
    const copy = new OffscreenCanvas(mask.width, mask.height);
    copy.getContext('2d')?.drawImage(mask, 0, 0);
    this.#past.push({ at: now, mask: copy, tinted: new Map() });
  }

  /** The person as a flat shape in one colour, as they were `agoMs` ago. `place` moves the picture-sized shape. */
  drawShape(
    ctx: OffscreenCanvasRenderingContext2D,
    { w, h }: { w: number; h: number },
    mirrored: boolean,
    colour: string,
    agoMs: number,
    place: (ctx: OffscreenCanvasRenderingContext2D) => void,
  ): boolean {
    this.#shapesDrawn = true;
    const newest = this.#past.at(-1);
    if (!newest) return false;
    const past = this.#past.findLast((one) => newest.at - one.at >= agoMs) ?? this.#past[0]!;
    let shape = past.tinted.get(colour);
    if (!shape) {
      shape = new OffscreenCanvas(past.mask.width, past.mask.height);
      const g = shape.getContext('2d');
      if (!g) return false;
      g.drawImage(past.mask, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = colour;
      g.fillRect(0, 0, shape.width, shape.height);
      past.tinted.set(colour, shape);
    }
    ctx.save();
    place(ctx);
    if (mirrored) ctx.transform(-1, 0, 0, 1, w, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(shape, 0, 0, w, h);
    ctx.restore();
    return true;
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
      g.imageSmoothingQuality = 'low';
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
