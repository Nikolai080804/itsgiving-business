/**
 * Runs in the page. Draws every scene at a few moments onto a still photo and lays the results out as
 * contact sheets, each picture at the 400 px a participant sees in a gallery.
 */
import type { Anchors, Box } from '../../src/shared/protocol.ts';
import type { ActiveScene, DrawnEffect, EffectScene, FilmScene, MemeScene, Scene } from '../../src/engine/draw/types.ts';
import type { CaptionBox, Layout } from '../../src/core/types.ts';
import { createRenderer } from '../../src/engine/draw/renderer.ts';

interface Person {
  photo: string;
  mask?: string;
  face: Box;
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

const effect = (id: DrawnEffect, params: Record<string, string | number> = {}): EffectScene => ({ type: 'effect', effect: id, params, memory: {} });

async function tiles(set: string): Promise<Tile[]> {
  const meme = async (file: string, layout: Layout, caption: string, captionBoxes: CaptionBox[] = []): Promise<MemeScene> => ({
    type: 'meme',
    layout,
    frames: [await load(`/memes/${file}`)],
    delays: [0],
    caption,
    captionBoxes,
  });
  const line = (text: string, name: string, film: string): FilmScene => ({ type: 'film', text, name, film });
  const gekko = line('Greed, for lack of a better word, is good.', 'Gordon Gekko', 'Wall Street, 1987');
  const parker = line("A million dollars isn't cool. You know what's cool? A billion dollars.", 'Sean Parker', 'The Social Network, 2010');
  const cost = effect('meeting-cost', { people: 9, hourly: 85, currency: 'EUR', startedAt: 47 * 60_000 });

  const stonksBox = [{ x: 0.57, y: 0.565, w: 0.357, h: 0.149 }];
  const main: Tile[] = [
    { name: 'bean', scene: await meme('mr-bean-thumbs-up.jpg', 'side', 'Did not read. Approved.'), at: 900 },
    { name: 'stonks', scene: await meme('stonks.png', 'side', 'ADDED AI TO THE PITCH DECK', stonksBox), at: 900, seat: LEFT },
    { name: 'michael', scene: await meme('michael-scott-finger-guns.jpg', 'side', 'Nailed it'), at: 900 },
    { name: 'applause', scene: await meme('wolf-applause.jpg', 'side', 'One slide. Respect.'), at: 900, seat: RIGHT },
    { name: 'laugh', scene: await meme('django-laugh.jpg', 'side', '"Quick call"'), at: 900 },
    { name: 'cost', scene: cost, at: 900, seat: LEFT },
    { name: 'film 300 ms', scene: gekko, at: 300 },
    { name: 'film', scene: gekko, at: 2200 },
    { name: 'film, long', scene: parker, at: 2600, seat: LEFT },
    { name: 'film, close', scene: gekko, at: 2200, seat: CLOSE },
    { name: 'rainbow 500 ms', scene: effect('rainbow'), at: 560 },
    { name: 'rainbow', scene: effect('rainbow'), at: 2200 },
    { name: 'rainbow, side', scene: effect('rainbow'), at: 2200, seat: RIGHT },
    { name: 'party 160 ms', scene: effect('party'), at: 160 },
    { name: 'party 900 ms', scene: effect('party'), at: 900 },
    { name: 'party', scene: effect('party'), at: 2540 },
    { name: 'party, side', scene: effect('party'), at: 3300, seat: LEFT },
    { name: 'party, far', scene: effect('party'), at: 3000, seat: FAR },
  ];
  if (set === 'main') return main;
  // Every pose of the dance, on the beat and half way to the next one.
  if (set === 'dance') return Array.from({ length: 16 }, (_, i) => ({ name: `dance ${i}`, scene: effect('party'), at: 700 + i * 390, seat: FAR }));
  if (set === 'large') return ['film', 'film, long', 'rainbow', 'party 900 ms', 'party', 'laugh'].flatMap((name) => main.find((t) => t.name === name) ?? []);

  // Other shapes of picture, the mirrored preview, no mask, close up.
  const tall: [number, number] = [720, 1280];
  const old: [number, number] = [960, 720];
  const high: Seat = { h: 0.22, x: 0.5, y: 0.35 };
  return [
    { name: '4:3 film', scene: parker, at: 2000, size: old },
    { name: '4:3 rainbow', scene: effect('rainbow'), at: 2000, size: old },
    { name: '4:3 party', scene: effect('party'), at: 2000, size: old },
    { name: '4:3 side', scene: await meme('monkey-puppet.jpg', 'side', 'When they ask who broke the build'), at: 900, size: old },
    { name: '9:16 film', scene: parker, at: 2000, size: tall, seat: high },
    { name: '9:16 rainbow', scene: effect('rainbow'), at: 2000, size: tall, seat: high },
    { name: '9:16 party', scene: effect('party'), at: 2000, size: tall, seat: high },
    { name: '9:16 cost', scene: cost, at: 900, size: tall, seat: high },
    { name: 'mirror film', scene: gekko, at: 2000, seat: LEFT, mirrored: true },
    { name: 'mirror rainbow', scene: effect('rainbow'), at: 2000, seat: LEFT, mirrored: true },
    { name: 'mirror party', scene: effect('party'), at: 2000, seat: LEFT, mirrored: true },
    { name: 'mirror side', scene: main[0]?.scene ?? cost, at: 900, seat: LEFT, mirrored: true },
    { name: 'rainbow, no mask', scene: effect('rainbow'), at: 2000, noMask: true },
    { name: 'party, no mask', scene: effect('party'), at: 2000, noMask: true },
    { name: 'close, rainbow', scene: effect('rainbow'), at: 2000, seat: CLOSE },
    { name: 'close, party', scene: effect('party'), at: 2000, seat: CLOSE },
  ];
}

declare global {
  interface Window {
    storyboard: (options: { set: string; time: boolean }) => Promise<{ sheet: string; times: Record<string, number>; errors: string[] }>;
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
      const moments = [0, tile.at * 0.5];
      const end = tile.at + (tile.remaining ?? 3000);
      let out: ImageBitmap | null = null;
      for (const t of [...moments, tile.at]) {
        const active: ActiveScene[] = [{ scene, elapsed: t, remaining: end - t, seed }];
        renderer.setMask(tile.noMask || !renderer.needsPerson(active) ? null : shot.mask, 256, Math.round((256 * h) / w), t);
        const anchors = { ...shot.anchors, ts: t };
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
          const anchors = { ...shot.anchors, ts: t };
          if (renderer.needsPerson(active)) renderer.setMask(shot.mask, 256, 144, t);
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
  return { sheet: sheet.toDataURL('image/png'), times, errors };
};
