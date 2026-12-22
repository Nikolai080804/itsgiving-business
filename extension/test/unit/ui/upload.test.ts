import { describe, expect, it } from 'vitest';
import { checkImage, checkSound, sniffAudio, sniffImage, titleFromName } from '../../../src/ui/studio/upload.ts';

const bytes = (...parts: (string | number[])[]): Uint8Array =>
  Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));
const box = (...brands: string[]) => bytes([0, 0, 0, 8 + 4 * (brands.length + 1)], 'ftyp', brands[0]!, [0, 0, 0, 0], ...brands.slice(1));

const PNG = bytes([0x89], 'PNG', [0x0d, 0x0a, 0x1a, 0x0a]);
const MB = 1024 * 1024;

describe('picture types', () => {
  it('knows the five we take by their first bytes', () => {
    expect(sniffImage(PNG)).toBe('image/png');
    expect(sniffImage(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffImage(bytes('GIF89a'))).toBe('image/gif');
    expect(sniffImage(bytes('RIFF', [1, 2, 3, 4], 'WEBP'))).toBe('image/webp');
    expect(sniffImage(box('avif', 'mif1', 'miaf'))).toBe('image/avif');
  });

  it('finds AVIF when the main brand is the general one', () => {
    expect(sniffImage(box('mif1', 'avif'))).toBe('image/avif');
  });

  it('tells HEIC photos what to do, whatever their name says', () => {
    expect(sniffImage(box('heic', 'mif1', 'heic'))).toBe('image/heic');
    const check = checkImage(2 * MB, box('heic', 'mif1'));
    expect(check).toEqual({ ok: false, message: 'This is a HEIC photo. Export it as JPG first.' });
  });

  it('refuses other files, empty files and files over the limit', () => {
    expect(checkImage(100, bytes('%PDF-1.7'))).toMatchObject({ ok: false });
    expect(checkImage(100, bytes('<svg xmlns='))).toMatchObject({ ok: false });
    expect(checkImage(0, bytes())).toEqual({ ok: false, message: 'This file is empty.' });
    expect(checkImage(15 * MB, PNG)).toEqual({ ok: true, type: 'image/png' });
    expect(checkImage(60 * MB, PNG)).toEqual({ ok: false, message: 'This file has 60 MB. The limit is 15 MB.' });
  });
});

describe('GIF size', () => {
  const gif = (w: number, h: number) => bytes('GIF89a', [w & 255, w >> 8, h & 255, h >> 8]);

  it('refuses GIFs that would be drawn far too large', () => {
    expect(checkImage(MB, gif(3200, 1800))).toEqual({ ok: true, type: 'image/gif' });
    expect(checkImage(MB, gif(600, 4000))).toEqual({ ok: false, message: 'This GIF has 600 x 4000 px. The limit is 3200 px per side.' });
  });
});

describe('sound types', () => {
  it('knows the four we take', () => {
    expect(sniffAudio(bytes('ID3', [4, 0]))).toBe('audio/mpeg');
    expect(sniffAudio(bytes([0xff, 0xfb, 0x90, 0]))).toBe('audio/mpeg');
    expect(sniffAudio(bytes('RIFF', [0, 0, 0, 0], 'WAVE'))).toBe('audio/wav');
    expect(sniffAudio(bytes('OggS'))).toBe('audio/ogg');
    expect(sniffAudio(box('M4A ', 'mp42'))).toBe('audio/mp4');
  });

  it('does not take a JPG or an AAC stream for an MP3', () => {
    expect(sniffAudio(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
    expect(sniffAudio(bytes([0xff, 0xf1, 0x50, 0x80]))).toBeNull();
  });

  it('has its own limit', () => {
    expect(checkSound(11 * MB, bytes('ID3'))).toEqual({ ok: false, message: 'This file has 11 MB. The limit is 10 MB.' });
    expect(checkSound(10 * MB, bytes('ID3'))).toEqual({ ok: true, type: 'audio/mpeg' });
  });
});

describe('title from the file name', () => {
  it.each([
    ['stonks_guy-FINAL (2).png', 'Stonks guy FINAL'],
    ['this-is-fine.jpg', 'This is fine'],
    ['C:\\memes\\Über_Nacht reich.webp', 'Über Nacht reich'],
    ['money%20printer copy 3.gif', 'Money printer'],
    ['v2.final.png', 'V2.final'],
  ])('%s', (name, title) => expect(titleFromName(name, 'New meme')).toBe(title));

  it.each(['IMG_4031.PNG', 'Screenshot 2026-12-01 at 14.03.22.png', 'Bildschirmfoto 2026-12-01 um 14.03.22.png', 'download (1).jpg', 'image.png', '1734.gif', '.png'])(
    'uses the fallback for %s',
    (name) => expect(titleFromName(name, 'New meme')).toBe('New meme'),
  );

  it('ends long names at a word', () => {
    const title = titleFromName(`${'word '.repeat(30)}.png`, 'New meme');
    expect(title.length).toBeLessThanOrEqual(60);
    expect(title).toMatch(/word$/);
  });
});
