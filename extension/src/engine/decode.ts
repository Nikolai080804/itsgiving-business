/** Turns files into what the renderer and the page can use at once: bitmaps and plain samples. */

export interface Decoded {
  frames: ImageBitmap[];
  /** Milliseconds per frame, same length as frames. */
  delays: number[];
}

/** What the media store needs from the browser. Replaced by fakes in unit tests. */
export interface Codec {
  picture(blob: Blob): Promise<Decoded>;
  /** Mono samples at SOUND_RATE. */
  sound(blob: Blob): Promise<Float32Array<ArrayBuffer>>;
  /** Stands in for a file that cannot be read. */
  card(title: string): ImageBitmap;
}

export const SOUND_RATE = 48_000;
const MAX_SOUND_MS = 10_000;
const FADE_MS = 30;
const MAX_SIDE = 1280;
/** Animations are smaller: every frame stays in memory. */
const MAX_ANIMATED_SIDE = 720;
const MAX_FRAMES = 90;
const MAX_ANIMATED_PIXELS = 16_000_000; // 64 MB of RGBA
const MAX_READ_FRAMES = 900;

/** Size that fits into `side` without growing. */
export function fit(width: number, height: number, side: number): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Which of `count` frames of this size stay: at most 90 and within the pixel budget, spread evenly, the first always. */
export function framesToKeep(count: number, width: number, height: number): boolean[] {
  const keep = Math.max(1, Math.min(count, MAX_FRAMES, Math.floor(MAX_ANIMATED_PIXELS / (width * height))));
  return Array.from({ length: count }, (_, i) => i === 0 || Math.floor((i * keep) / count) !== Math.floor(((i - 1) * keep) / count));
}

/** Browsers show frames without a sensible delay for 100 ms. */
export const frameDelay = (microseconds: number | null): number => {
  const ms = (microseconds ?? 0) / 1000;
  return ms < 20 ? 100 : ms;
};

/** The type of an animated file by its first bytes, null for stills. File names and blob types can lie. */
export function animatedType(bytes: Uint8Array): 'image/gif' | 'image/webp' | null {
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (text(0, 4) === 'GIF8') return 'image/gif';
  const isAnimatedWebp = text(0, 4) === 'RIFF' && text(8, 16) === 'WEBPVP8X' && ((bytes[20] ?? 0) & 0x02) !== 0;
  return isAnimatedWebp ? 'image/webp' : null;
}

async function still(blob: Blob): Promise<Decoded> {
  const full = await createImageBitmap(blob);
  const size = fit(full.width, full.height, MAX_SIDE);
  if (size.width === full.width) return { frames: [full], delays: [0] };
  try {
    const small = await createImageBitmap(full, {
      resizeWidth: size.width,
      resizeHeight: size.height,
      resizeQuality: 'high',
    });
    return { frames: [small], delays: [0] };
  } finally {
    full.close();
  }
}

async function animation(data: ArrayBuffer, type: string): Promise<Decoded> {
  const decoder = new ImageDecoder({ data, type });
  const frames: ImageBitmap[] = [];
  const delays: number[] = [];
  try {
    await decoder.tracks.ready;
    await decoder.completed;
    const count = Math.min(decoder.tracks.selectedTrack?.frameCount ?? 1, MAX_READ_FRAMES);
    let keep: boolean[] = [];
    let size = { width: 1, height: 1 };
    for (let i = 0; i < count; i++) {
      const { image } = await decoder.decode({ frameIndex: i });
      try {
        if (i === 0) {
          size = fit(image.displayWidth, image.displayHeight, MAX_ANIMATED_SIDE);
          keep = framesToKeep(count, size.width, size.height);
        }
        const delay = frameDelay(image.duration);
        if (keep[i]) {
          frames.push(
            await createImageBitmap(image, { resizeWidth: size.width, resizeHeight: size.height, resizeQuality: 'high' }),
          );
          delays.push(delay);
        } else {
          delays[delays.length - 1]! += delay; // the frame before stays on screen for longer
        }
      } finally {
        image.close();
      }
    }
    return { frames, delays };
  } catch (error) {
    // A file that breaks off in the middle still shows what came before.
    if (frames.length) return { frames, delays };
    throw error;
  } finally {
    decoder.close();
  }
}

/** Averages the channels, cuts at ten seconds and fades the cut so it does not click. */
export function toMono(channels: Float32Array[], rate: number): Float32Array<ArrayBuffer> {
  const full = channels[0]?.length ?? 0;
  const length = Math.min(full, Math.round((MAX_SOUND_MS / 1000) * rate));
  const out = new Float32Array(length);
  for (const channel of channels) for (let i = 0; i < length; i++) out[i]! += channel[i]! / channels.length;
  if (length < full) {
    const fade = Math.round((FADE_MS / 1000) * rate);
    for (let i = 0; i < fade; i++) out[length - 1 - i]! *= i / fade;
  }
  return out;
}

export const browserCodec: Codec = {
  async picture(blob) {
    const type = animatedType(new Uint8Array(await blob.slice(0, 32).arrayBuffer()));
    return type ? animation(await blob.arrayBuffer(), type) : still(blob);
  },

  async sound(blob) {
    const context = new OfflineAudioContext(1, 1, SOUND_RATE);
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    return toMono(Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)), SOUND_RATE);
  },

  card(title) {
    const canvas = new OffscreenCanvas(640, 360);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#f4f5f7';
    ctx.fillRect(0, 0, 640, 360);
    ctx.fillStyle = '#1b2333';
    ctx.font = '600 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 320, 180, 580);
    return canvas.transferToImageBitmap();
  },
};
