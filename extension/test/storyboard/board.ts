/**
 * Runs in the page. Draws every scene at a few moments onto a still photo and lays the results out as
 * contact sheets, each picture at the 400 px a participant sees in a gallery.
 */
import type { Anchors, Box } from '../../src/shared/protocol.ts';
import type { ActiveScene, BingoScene, EffectScene, MemeScene, QuoteScene, Scene } from '../../src/engine/draw/types.ts';
import type { CaptionBox, EffectId, Layout } from '../../src/core/types.ts';
import { createRenderer } from '../../src/engine/draw/renderer.ts';
import { TICKER } from '../../src/engine/draw/effects/breaking-news.ts';

interface Person {
  photo: string;
  mask?: string;
  face: Box;
  palms: { x: number; y: number }[];
}

/** Where the face sits in the frame: height and centre, 0..1. */
interface Seat {
  h: number;
  x: number;
  y: number;
}

interface Tile {
  name: string;
  scene: Scene;
  at: number;
  remaining?: number;
  seat?: Seat;
  size?: [number, number];
  mirrored?: boolean;
  seed?: number;
  /** Fingertip over time. */
  finger?: (t: number) => { x: number; y: number };
  noMask?: boolean;
}

const NORMAL: Seat = { h: 0.34, x: 0.5, y: 0.4 };
const LEFT: Seat = { h: 0.3, x: 0.3, y: 0.36 };
const RIGHT: Seat = { h: 0.32, x: 0.7, y: 0.4 };
const CLOSE: Seat = { h: 0.52, x: 0.42, y: 0.5 };
const FAR: Seat = { h: 0.22, x: 0.5, y: 0.3 };

const load = async (url: string): Promise<ImageBitmap> => createImageBitmap(await (await fetch(url)).blob());

function canvas(w: number, h: number): [OffscreenCanvas, OffscreenCanvasRenderingContext2D] {
  const c = new OffscreenCanvas(w, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('no context');
  g.imageSmoothingQuality = 'high';
  return [c, g];
}

class Studio {
  constructor(
    readonly person: Person,
    readonly photo: ImageBitmap,
    readonly mask: ImageBitmap | null,
  ) {}

  shot(seat: Seat, w: number, h: number): { frame: ImageBitmap; mask: Float32Array | null; anchors: Anchors } {
    const { photo, person } = this;
    const { face } = person;
    const scale = (seat.h * h) / (face.h * photo.height);
    const pw = photo.width * scale;
    const ph = photo.height * scale;
    const x = seat.x * w - (face.x + face.w / 2) * pw;
    const y = seat.y * h - (face.y + face.h / 2) * ph;
    const [c, g] = canvas(w, h);
    g.filter = 'blur(24px)';
    g.drawImage(photo, 0, 0, photo.width, photo.height * 0.4, -40, -40, w + 80, h + 80);
    g.filter = 'none';
    g.drawImage(photo, x, y, pw, ph);
    const at = (p: { x: number; y: number }): { x: number; y: number } => ({ x: (x + p.x * pw) / w, y: (y + p.y * ph) / h });
    const corner = at(face);
    const anchors: Anchors = {
      ts: 0,
      face: { ...corner, w: (face.w * pw) / w, h: (face.h * ph) / h },
      index: null,
      palms: person.palms.map(at).filter((p) => p.y < 1),
    };
    let mask: Float32Array | null = null;
    if (this.mask) {
      const mw = 256;
      const mh = Math.round((256 * h) / w);
      const [, m] = canvas(mw, mh);
      m.fillRect(0, 0, mw, mh);
      m.drawImage(this.mask, (x / w) * mw, (y / h) * mh, (pw / w) * mw, (ph / h) * mh);
      const { data } = m.getImageData(0, 0, mw, mh);
      mask = Float32Array.from({ length: mw * mh }, (_, i) => (data[i * 4] ?? 0) / 255);
    }
    return { frame: c.transferToImageBitmap(), mask, anchors };
  }
}

const effect = (id: EffectId, params: Record<string, string | number> = {}): EffectScene => ({ type: 'effect', effect: id, params, memory: {} });

const WORDS = ['synergy', 'low-hanging fruit', 'circle back', 'deep dive', 'alignment', 'leverage', 'take this offline', 'bandwidth', 'move the needle'];
const bingo = (hits: number[], latest: number, line: number[] | null): BingoScene => ({
  type: 'bingo',
  state: { words: WORDS, hit: WORDS.map((_, i) => hits.includes(i)), line },
  latest,
});

const rising = (t: number): { x: number; y: number } => ({ x: 0.74, y: 0.62 - (t / 4000) * 0.3 + Math.sin(t / 260) * 0.09 });
const falling = (t: number): { x: number; y: number } => ({ x: 0.26, y: 0.28 + (t / 3400) * 0.42 + Math.sin(t / 300) * 0.06 });

async function tiles(set: string): Promise<Tile[]> {
  const meme = async (file: string, layout: Layout, caption: string, captionBoxes: CaptionBox[] = []): Promise<MemeScene> => ({
    type: 'meme',
    layout,
    frames: [await load(`/memes/${file}`)],
    delays: [0],
    caption,
    captionBoxes,
  });
  const quote = async (portrait: string, text: string, name: string, source: string): Promise<QuoteScene> => ({
    type: 'quote',
    portrait: await load(`/portraits/${portrait}.jpg`),
    text,
    name,
    source,
  });
  const draghi = await quote(
    'mario-draghi',
    'Within our mandate, the ECB is ready to do whatever it takes to preserve the euro. And believe me, it will be enough.',
    'Mario Draghi',
    'London, 26 July 2012',
  );
  const buffett = await quote('warren-buffett', 'Price is what you pay; value is what you get.', 'Warren Buffett', 'Berkshire letter, 2008');
  const news = effect('breaking-news', { headline: 'we will hit the Q4 numbers if everybody works over Christmas.' });
  const cost = effect('meeting-cost', { people: 9, hourly: 85, currency: 'EUR', startedAt: 47 * 60_000 });

  const stonksBox = [{ x: 0.57, y: 0.565, w: 0.357, h: 0.149 }];
  const drakeBoxes = [
    { x: 0.51, y: 0.02, w: 0.47, h: 0.46 },
    { x: 0.51, y: 0.52, w: 0.47, h: 0.46 },
  ];
  const main: Tile[] = [
    { name: 'side, small box', scene: await meme('stonks.png', 'side', 'ADDED AI TO THE PITCH DECK', stonksBox), at: 900, seat: LEFT },
    { name: 'side', scene: await meme('wolf-rookie-numbers.jpg', 'side', 'Those are rookie numbers'), at: 900 },
    { name: 'face', scene: await meme('surprised-pikachu.jpg', 'face', 'The client read the contract'), at: 900 },
    { name: 'side, tall', scene: await meme('hide-the-pain-harold.jpg', 'side', 'Per my last email'), at: 90, seat: RIGHT },
    { name: 'full, two boxes', scene: await meme('drake.jpg', 'full', 'Reading the memo|Asking for the memo in a meeting', drakeBoxes), at: 900 },
    { name: 'lower', scene: await meme('this-is-fine.jpg', 'lower', 'Runway: until Tuesday'), at: 900, seat: FAR },
    { name: 'full', scene: await meme('gatsby-toast.jpg', 'full', 'To the intern who built the model'), at: 900 },
    { name: 'side, wide', scene: await meme('spongebob-head-out.jpg', 'side', "It's 5 pm|Ight, imma head out"), at: 900 },
    { name: 'quote 480 ms', scene: draghi, at: 480 },
    { name: 'quote', scene: draghi, at: 2000 },
    { name: 'quote, short', scene: buffett, at: 2000, seat: RIGHT },
    { name: 'quote, close', scene: draghi, at: 2000, seat: CLOSE },
    { name: 'money 380 ms', scene: effect('money-rain'), at: 380, seat: FAR },
    { name: 'money 1900 ms', scene: effect('money-rain'), at: 1900 },
    { name: 'chart, drawing', scene: effect('air-chart'), at: 2300, finger: rising },
    { name: 'chart, result', scene: effect('air-chart'), at: 4600, remaining: 900, finger: falling },
    { name: 'news 230 ms', scene: news, at: 230 },
    { name: 'news', scene: news, at: 3000 },
    { name: 'bcg, star', scene: effect('bcg-matrix'), at: 900, seat: LEFT },
    { name: 'bcg, dog', scene: effect('bcg-matrix'), at: 900, seat: { h: 0.3, x: 0.72, y: 0.58 } },
    { name: 'cost', scene: cost, at: 900, seat: LEFT },
    { name: "I'm out 285 ms", scene: effect('im-out'), at: 285 },
    { name: "I'm out", scene: effect('im-out'), at: 1200 },
    { name: 'bingo, tick', scene: bingo([0, 4, 5], 4, null), at: 370 },
    { name: 'bingo, line', scene: bingo([0, 4, 5, 8], 8, [0, 4, 8]), at: 1700 },
  ];
  if (set === 'main') return main;
  if (set === 'large') return ['side, small box', 'quote', 'money 1900 ms', 'news', 'bingo, tick', "I'm out", 'chart, result', 'cost'].flatMap((name) => main.find((t) => t.name === name) ?? []);

  // Other shapes of picture, the mirrored preview, no mask, no face.
  const tall: [number, number] = [720, 1280];
  const old: [number, number] = [960, 720];
  return [
    { name: '4:3 quote', scene: draghi, at: 2000, size: old },
    { name: '4:3 side', scene: await meme('monkey-puppet.jpg', 'side', 'When they ask who broke the build'), at: 900, size: old },
    { name: '4:3 bcg', scene: effect('bcg-matrix'), at: 900, size: old, seat: { h: 0.3, x: 0.72, y: 0.36 } },
    { name: '4:3 news', scene: news, at: 2000, size: old },
    { name: '9:16 quote', scene: draghi, at: 2000, size: tall, seat: { h: 0.22, x: 0.5, y: 0.35 } },
    { name: '9:16 side', scene: await meme('stonks.png', 'side', 'STONKS', stonksBox), at: 900, size: tall, seat: { h: 0.22, x: 0.5, y: 0.35 } },
    { name: '9:16 cost', scene: cost, at: 900, size: tall, seat: { h: 0.22, x: 0.5, y: 0.35 } },
    { name: '9:16 bingo', scene: bingo([0, 4], 4, null), at: 900, size: tall, seat: { h: 0.22, x: 0.5, y: 0.35 } },
    { name: 'mirror side', scene: main[0]?.scene ?? cost, at: 900, seat: LEFT, mirrored: true },
    { name: 'mirror bcg', scene: effect('bcg-matrix'), at: 900, seat: LEFT, mirrored: true },
    { name: 'mirror chart', scene: effect('air-chart'), at: 4600, remaining: 900, finger: rising, mirrored: true },
    { name: 'mirror money', scene: effect('money-rain'), at: 700, seat: FAR, mirrored: true },
    { name: 'money, no mask', scene: effect('money-rain'), at: 1500, noMask: true },
    { name: 'close, side', scene: main[1]?.scene ?? cost, at: 900, seat: CLOSE },
    { name: 'close, cost', scene: cost, at: 900, seat: CLOSE },
    { name: 'close, I am out', scene: effect('im-out'), at: 900, seat: CLOSE },
    { name: 'chart, up', scene: effect('air-chart'), at: 4600, remaining: 900, finger: rising },
    { name: 'face, wide', scene: await meme('picard-facepalm.jpg', 'face', 'Reply all'), at: 900, seat: LEFT },
    { name: 'side, long text', scene: await meme('roll-safe.jpg', 'side', "Can't miss the deadline if nobody ever agreed on a deadline"), at: 900, seat: RIGHT },
    { name: 'bingo growing', scene: bingo([0, 4, 5, 8], 8, [0, 4, 8]), at: 800 },
  ];
}


declare global {
  interface Window {
    storyboard: (options: { set: string; time: boolean }) => Promise<{ sheet: string; times: Record<string, number>; errors: string[]; ticker: number }>;
  }
}

window.storyboard = async ({ set, time }) => {
  // 'large' is for looking at details, the others show what people in the call get to see.
  const W = set === 'large' ? 800 : 400;
  const COLUMNS = set === 'large' ? 2 : 4;
  const person = (await (await fetch('/person/person.json')).json()) as Person;
  const studio = new Studio(person, await load(`/person/${person.photo}`), person.mask ? await load(`/person/${person.mask}`) : null);
  const errors: string[] = [];
  const renderer = createRenderer({ resolveUrl: (path) => `/public/${path}`, onError: (e) => errors.push(String(e)) });
  await renderer.init();

  const list = await tiles(set);
  const rows: Tile[][] = [];
  for (let i = 0; i < list.length; i += COLUMNS) rows.push(list.slice(i, i + COLUMNS));
  // Tiles of one width; tall pictures are shown at the height of a normal tile and a half.
  const heights = rows.map((row) => Math.max(...row.map(({ size: [w, h] = [1280, 720] }) => (h > w ? 400 : (W * h) / w))));
  const sheet = document.createElement('canvas');
  sheet.width = W * COLUMNS;
  sheet.height = heights.reduce((sum, h) => sum + h + 4, 0);
  const g = sheet.getContext('2d');
  if (!g) throw new Error('no context');
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, sheet.width, sheet.height);

  let y = 0;
  rows.forEach((row, r) => {
    row.forEach((tile, i) => {
      const [w, h] = tile.size ?? [1280, 720];
      const shot = studio.shot(tile.seat ?? NORMAL, w, h);
      const seed = tile.seed ?? r * 10 + i + 1;
      // Every tile is a showing of its own.
      const scene: Scene = tile.scene.type === 'effect' ? { ...tile.scene, memory: {} } : tile.scene;
      const moments = tile.finger ? Array.from({ length: Math.ceil(tile.at / 80) }, (_, k) => k * 80) : [0, tile.at * 0.5];
      const end = tile.at + (tile.remaining ?? 3000);
      let out: ImageBitmap | null = null;
      for (const t of [...moments, tile.at]) {
        const active: ActiveScene[] = [{ scene, elapsed: t, remaining: end - t, seed }];
        renderer.setMask(tile.noMask || !renderer.needsPerson(active) ? null : shot.mask, 256, Math.round((256 * h) / w));
        const anchors = { ...shot.anchors, ts: t, index: tile.finger ? tile.finger(t) : null };
        out?.close();
        out = renderer.compose(shot.frame, active, anchors);
        if (!tile.mirrored) continue;
        out.close();
        out = renderer.composeMirrored(shot.frame, active, anchors);
      }
      if (out) {
        const height = h > w ? 400 : (W * h) / w;
        const width = (height * w) / h;
        g.drawImage(out, i * W + (W - width) / 2, y, width - 4, height);
        out.close();
      }
      shot.frame.close();
    });
    y += (heights[r] ?? 0) + 4;
  });

  const times: Record<string, number> = {};
  if (time) {
    const shot = studio.shot(NORMAL, 1280, 720);
    const [, probe] = canvas(1, 1);
    const measured: Record<string, Scene | null> = {};
    measured['plain frame'] = null;
    for (const tile of list) measured[tile.name] = tile.scene.type === 'effect' ? { ...tile.scene, memory: {} } : tile.scene;
    for (const [name, scene] of Object.entries(measured)) {
      const run = (from: number, count: number): number => {
        const start = performance.now();
        for (let k = 0; k < count; k++) {
          const t = from + k * 33;
          const active: ActiveScene[] = scene ? [{ scene, elapsed: t, remaining: 9000 - t, seed: 500 }] : [];
          const anchors = { ...shot.anchors, ts: t, index: { x: 0.7, y: 0.5 + Math.sin(t / 300) * 0.2 } };
          if (renderer.needsPerson(active)) renderer.setMask(shot.mask, 256, 144);
          const out = renderer.compose(shot.frame, active, anchors);
          probe.drawImage(out, 0, 0, 1, 1);
          out.close();
        }
        // Reading a pixel waits until everything is really drawn.
        probe.getImageData(0, 0, 1, 1);
        return (performance.now() - start) / count;
      };
      run(0, 4);
      times[name] = Math.round(run(140, 24) * 100) / 100;
    }
  }
  return { sheet: sheet.toDataURL('image/png'), times, errors, ticker: TICKER.length };
};
