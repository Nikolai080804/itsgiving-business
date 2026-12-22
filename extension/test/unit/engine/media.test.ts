import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MediaRef } from '../../../src/core/types.ts';
import { animatedType, fit, frameDelay, framesToKeep, toMono, type Codec } from '../../../src/engine/decode.ts';
import { MediaStore, type MediaSources } from '../../../src/engine/media.ts';
import { asBitmap, FakeBitmap } from './helpers.ts';

const pack = (key: string): MediaRef => ({ store: 'pack', key });
const user = (key: string): MediaRef => ({ store: 'user', key });
/** 1000 x 1000 pixels are 4 MB. */
const BIG = 1000;

let problems: string[];
let codec: { picture: ReturnType<typeof vi.fn<Codec['picture']>>; sound: ReturnType<typeof vi.fn<Codec['sound']>>; card: Codec['card'] };

function store(change: Partial<MediaSources> = {}): MediaStore {
  return new MediaStore({
    codec,
    url: (path) => `chrome-extension://id/${path}`,
    userFile: async (key) => new Blob([key]),
    onProblem: (message) => problems.push(message),
    fetch: async (url) => new Response(url),
    ...change,
  });
}

beforeEach(() => {
  FakeBitmap.all = [];
  problems = [];
  codec = {
    picture: vi.fn(async (blob: Blob) => ({ frames: [asBitmap(new FakeBitmap(await blob.text(), BIG, BIG))], delays: [0] })),
    sound: vi.fn(async () => new Float32Array([0.1, 0.2])),
    card: (title: string) => asBitmap(new FakeBitmap(`card ${title}`)),
  };
});

describe('MediaStore', () => {
  it('reads pack files from the extension and decodes each only once', async () => {
    const media = store();
    const [a, b] = await Promise.all([media.picture(pack('stonks.png'), 'Stonks'), media.picture(pack('stonks.png'), 'Stonks')]);
    expect(a).toBe(b);
    expect(FakeBitmap.all.map((f) => f.name)).toEqual(['chrome-extension://id/pack/media/stonks.png']);
    expect((await media.picture(pack('merkel.jpg'), 'M', 'portraits')).frames).toHaveLength(1);
    expect(FakeBitmap.all.at(-1)?.name).toBe('chrome-extension://id/pack/portraits/merkel.jpg');
  });

  it('gives a card with the title for a broken file and says why', async () => {
    codec.picture.mockRejectedValue(new Error('bad file'));
    const picture = await store().picture(user('meme-1'), 'My meme');
    expect(picture.broken).toBe(true);
    expect(FakeBitmap.all[0]?.name).toBe('card My meme');
    expect(problems[0]).toContain('bad file');
  });

  it('gives a card for a deleted upload and a key that leaves the pack', async () => {
    const media = store({ userFile: async () => null });
    expect((await media.picture(user('gone'), 'Gone')).broken).toBe(true);
    expect((await media.picture(pack('../manifest.json'), 'Odd')).broken).toBe(true);
  });

  it('gives null for a broken sound', async () => {
    codec.sound.mockRejectedValue(new Error('no'));
    expect(await store().sound(user('s'))).toBeNull();
  });

  it('drops the least recently used picture when full, each bitmap closed once', async () => {
    const media = store({ budgetBytes: 9_000_000 });
    (await media.picture(pack('a'), 'a')).release();
    (await media.picture(pack('b'), 'b')).release();
    (await media.picture(pack('a'), 'a')).release();
    (await media.picture(pack('c'), 'c')).release();
    expect(FakeBitmap.all.map((f) => f.closed)).toEqual([0, 1, 0]);
    media.close();
    expect(FakeBitmap.all.map((f) => f.closed)).toEqual([1, 1, 1]);
  });

  it('never closes a picture that is on screen', async () => {
    const media = store({ budgetBytes: 5_000_000 });
    const shown = await media.picture(pack('a'), 'a');
    (await media.picture(pack('b'), 'b')).release();
    media.forgetUserFiles();
    expect(shown.closed).toBe(false);
    shown.release();
    expect(FakeBitmap.all[0]?.closed).toBe(1);
  });

  it('reads user files again after a change, also when a load was under way', async () => {
    const media = store();
    const early = media.picture(user('m'), 'm');
    media.forgetUserFiles();
    (await early).release();
    expect(FakeBitmap.all[0]?.closed).toBe(1);
    const later = await media.picture(user('m'), 'm');
    expect(later.closed).toBe(false);
    expect(codec.picture).toHaveBeenCalledTimes(2);
    expect(media.bytes).toBe(BIG * BIG * 4);
  });

  it('stops preloading when full instead of pushing out what came first', async () => {
    const media = store({ budgetBytes: 10_000_000 });
    await media.preload(['a', 'b', 'c', 'd', 'e'].map((key) => ({ ref: pack(key), title: key, shelf: 'media' as const })));
    expect(codec.picture).toHaveBeenCalledTimes(3);
    expect(FakeBitmap.all.map((f) => f.closed)).toEqual([0, 0, 1]);
  });
});

describe('decoding rules', () => {
  it('fits pictures without growing them', () => {
    expect(fit(4000, 2000, 1280)).toEqual({ width: 1280, height: 640 });
    expect(fit(300, 200, 1280)).toEqual({ width: 300, height: 200 });
  });

  it('keeps short animations whole and thins long ones evenly', () => {
    expect(framesToKeep(20, 480, 270).every(Boolean)).toBe(true);
    const kept = framesToKeep(300, 480, 270);
    expect(kept.filter(Boolean)).toHaveLength(90);
    expect(kept[0]).toBe(true);
    const at = kept.flatMap((keep, i) => (keep ? [i] : []));
    expect(Math.max(...at.slice(1).map((i, n) => i - at[n]!))).toBeLessThanOrEqual(4);
    expect(framesToKeep(90, 720, 720).filter(Boolean)).toHaveLength(30);
    expect(framesToKeep(1, 5000, 5000)).toEqual([true]);
  });

  it('gives frames without a real delay 100 ms', () => {
    expect([null, 0, 10_000, 40_000].map(frameDelay)).toEqual([100, 100, 100, 40]);
  });

  it('knows animated files by their bytes', () => {
    const bytes = (text: string, at20 = 0) => {
      const out = new Uint8Array(32);
      out.set([...text].map((c) => c.charCodeAt(0)));
      out[20] = at20;
      return out;
    };
    expect(animatedType(bytes('GIF89a'))).toBe('image/gif');
    expect(animatedType(bytes('RIFF\0\0\0\0WEBPVP8X', 0x02))).toBe('image/webp');
    expect(animatedType(bytes('RIFF\0\0\0\0WEBPVP8X', 0x10))).toBeNull();
    expect(animatedType(bytes('\x89PNG'))).toBeNull();
  });

  it('averages channels and cuts at ten seconds with a fade', () => {
    const mono = toMono([new Float32Array([1, 0]), new Float32Array([0, 0.5])], 48_000);
    expect([...mono]).toEqual([0.5, 0.25]);
    const long = toMono([new Float32Array(1100).fill(1)], 100);
    expect(long).toHaveLength(1000);
    expect(long.at(-1)).toBe(0);
    expect(long[500]).toBe(1);
  });
});
