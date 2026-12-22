/** Finished pieces (cards, outlined text, notes), painted once and reused. Bounded, oldest out first. */

export interface Sprite {
  image: ImageBitmap;
  /** Size of the content without the padding for shadow and outline. */
  w: number;
  h: number;
  pad: number;
}

export type Paint = (g: OffscreenCanvasRenderingContext2D) => void;

const MAX_PIXELS = 14_000_000;
/** The newest ones always stay, so nothing in use in this frame is thrown out. */
const ALWAYS_KEEP = 24;

const store = new Map<string, Sprite>();
let pixels = 0;

const ids = new WeakMap<object, number>();
let nextId = 1;

/** Stable number for a bitmap, for use in keys. */
export function idOf(image: object): number {
  let id = ids.get(image);
  if (!id) ids.set(image, (id = nextId++));
  return id;
}

function drop(key: string, sprite: Sprite): void {
  store.delete(key);
  pixels -= sprite.image.width * sprite.image.height;
  sprite.image.close();
}

/** `paint` draws at 0,0 to w,h and may use `pad` pixels around it. */
export function sprite(key: string, w: number, h: number, pad: number, paint: Paint): Sprite {
  const full = `${key}@${Math.ceil(w)}x${Math.ceil(h)}`;
  const known = store.get(full);
  if (known) {
    store.delete(full);
    store.set(full, known);
    return known;
  }
  const canvas = new OffscreenCanvas(Math.max(1, Math.ceil(w + 2 * pad)), Math.max(1, Math.ceil(h + 2 * pad)));
  const g = canvas.getContext('2d');
  if (!g) throw new Error('no 2d context');
  g.imageSmoothingQuality = 'high';
  g.translate(pad, pad);
  paint(g);
  const made: Sprite = { image: canvas.transferToImageBitmap(), w, h, pad };
  store.set(full, made);
  pixels += made.image.width * made.image.height;
  for (const [oldKey, old] of store) {
    if (pixels <= MAX_PIXELS || store.size <= ALWAYS_KEEP) break;
    drop(oldKey, old);
  }
  return made;
}

export function clearSprites(): void {
  for (const [key, old] of [...store]) drop(key, old);
}

/**
 * Draws a sprite so that its content fills the box. At its own size it lands on whole pixels, which
 * keeps small letters crisp. Plain bilinear scaling: sprites are painted close to the size they are
 * shown at, and the better filters cost several milliseconds per card without a graphics card.
 */
export function stamp(ctx: OffscreenCanvasRenderingContext2D, s: Sprite, x: number, y: number, w = s.w, h = s.h): void {
  const kx = w / s.w;
  const ky = h / s.h;
  ctx.imageSmoothingQuality = 'low';
  if (Math.abs(kx - 1) < 0.002 && Math.abs(ky - 1) < 0.002) {
    ctx.drawImage(s.image, Math.round(x - s.pad), Math.round(y - s.pad));
    return;
  }
  ctx.drawImage(s.image, x - s.pad * kx, y - s.pad * ky, s.image.width * kx, s.image.height * ky);
}
