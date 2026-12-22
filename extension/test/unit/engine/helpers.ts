import type { EffectReaction, Character, MemeReaction, Pack } from '../../../src/core/types.ts';
import type { Showing } from '../../../src/engine/director.ts';

/** Counts closings: a bitmap that is never closed leaks, one that is closed twice was used after it was gone. */
export class FakeBitmap {
  static all: FakeBitmap[] = [];
  readonly width: number;
  readonly height: number;
  readonly name: string;
  closed = 0;
  transferred = 0;

  constructor(name = 'bitmap', width = 1280, height = 720) {
    this.name = name;
    this.width = width;
    this.height = height;
    FakeBitmap.all.push(this);
  }

  close(): void {
    this.closed++;
  }
}

export const asBitmap = (fake: FakeBitmap): ImageBitmap => fake as unknown as ImageBitmap;
export const fakeBitmap = (name?: string, width?: number, height?: number): ImageBitmap => asBitmap(new FakeBitmap(name, width, height));

export const meme = (id: string, change: Partial<MemeReaction> = {}): MemeReaction => ({
  id,
  kind: 'meme',
  title: `Title of ${id}`,
  gesture: null,
  phrases: [],
  sound: null,
  layout: 'side',
  durationMs: 3500,
  enabled: true,
  origin: 'pack',
  media: { store: 'pack', key: `${id}.png` },
  captions: [],
  ...change,
});

export const effect = (id: string, change: Partial<EffectReaction> = {}): EffectReaction => ({
  id,
  kind: 'effect',
  title: `Title of ${id}`,
  gesture: null,
  phrases: [],
  sound: null,
  layout: 'full',
  durationMs: 8000,
  enabled: true,
  origin: 'pack',
  effect: 'rainbow',
  ...change,
});

export const character = (id: string, name: string, change: Partial<Character> = {}): Character => ({
  id,
  name,
  film: 'Wall Street',
  year: '1987',
  aliases: [],
  riskyAliases: [],
  quotes: [{ id: `${id}-1`, text: 'Lunch is for wimps.', sourceUrl: 'https://example.org', fits: [] }],
  enabled: true,
  ...change,
});

export const pack = (change: Partial<Pack> = {}): Pack => ({
  version: 2,
  reactions: [],
  characters: [],
  sounds: [],
  requestPhrases: ['what would x say'],
  ...change,
});

export function showing(id: string, change: Partial<Showing> = {}): Showing & { released: number } {
  const out = {
    id,
    title: id,
    cause: 'gesture' as const,
    scene: { type: 'meme' as const, layout: 'side' as const, frames: [], delays: [], caption: '', captionRoom: 0.36 },
    durationMs: 3500,
    gesture: 'thumbs_up' as string | null,
    sound: null,
    released: 0,
    release() {
      out.released++;
    },
    ...change,
  };
  return out;
}
