import type { BingoState } from '../shared/protocol.ts';
import { normalize, stem } from './normalize.ts';

const CELLS = 9;
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

const stems = (text: string): string[] => normalize(text).split(' ').filter(Boolean).map(stem);

function shuffled<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

function distinct(words: string[]): string[] {
  const seen = new Map<string, string>();
  for (const w of words) {
    const key = stems(w).join(' ');
    if (key && !seen.has(key)) seen.set(key, w);
  }
  return [...seen.values()];
}

/** Buzzword bingo, 3x3. Feed it final results only: a repeated interim would tick a fresh card after reset(). */
export class Bingo {
  private readonly pool: string[];
  private words: string[] = [];
  private hit: boolean[] = [];
  private line: number[] | null = null;
  /** Cells, longest buzzword first, so "deep dive" does not also tick "dive". */
  private order: { cell: number; stems: string[] }[] = [];

  constructor(words: string[], private readonly random: () => number = Math.random) {
    this.pool = distinct(words);
    this.reset();
  }

  hear(text: string): { changed: boolean; completed: boolean } {
    if (this.line) return { changed: false, completed: false };
    const said: (string | null)[] = stems(text);
    let changed = false;
    for (const { cell, stems: wanted } of this.order) {
      for (let i = 0; i + wanted.length <= said.length; i++) {
        if (!wanted.every((w, k) => said[i + k] === w)) continue;
        said.fill(null, i, i + wanted.length);
        changed ||= !this.hit[cell];
        this.hit[cell] = true;
      }
    }
    this.line = LINES.find((line) => line.every((cell) => this.hit[cell])) ?? null;
    return { changed, completed: this.line !== null };
  }

  state(): BingoState {
    return { words: [...this.words], hit: [...this.hit], line: this.line && [...this.line] };
  }

  reset(): void {
    const old = new Set(this.words);
    const fresh = shuffled(this.pool.filter((w) => !old.has(w)), this.random);
    const used = shuffled(this.pool.filter((w) => old.has(w)), this.random);
    this.words = [...fresh, ...used].slice(0, CELLS);
    while (this.words.length < CELLS) this.words.push('');
    this.hit = Array(CELLS).fill(false);
    this.line = null;
    this.order = this.words
      .map((w, cell) => ({ cell, stems: stems(w) }))
      .filter((c) => c.stems.length > 0)
      .sort((a, b) => b.stems.length - a.stems.length);
  }
}
