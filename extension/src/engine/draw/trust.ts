/**
 * Is this outline of the person good enough to cut along it?
 *
 * In a dark room the model often finds the face and loses the black pullover. An effect that cuts the
 * person out then shows a head without a body. So the outline has to look like somebody sitting at a
 * desk: head and what is under it in one piece, sure of itself, and not jumping about.
 */
import type { Box } from '../../shared/protocol.ts';
import { clamp } from './motion.ts';

const COLUMNS = 32;
const ROWS = 18;
const CELLS = COLUMNS * ROWS;

/** Mean confidence per cell of a coarse grid over the picture. */
export type Grid = Float32Array;

export function gridOf(data: Float32Array, width: number, height: number): Grid {
  const grid = new Float32Array(CELLS);
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const [x0, x1] = [Math.floor((column * width) / COLUMNS), Math.ceil(((column + 1) * width) / COLUMNS)];
      const [y0, y1] = [Math.floor((row * height) / ROWS), Math.ceil(((row + 1) * height) / ROWS)];
      let sum = 0;
      let count = 0;
      // Every other pixel is plenty for a mean.
      for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2, count++) sum += data[y * width + x] ?? 0;
      grid[row * COLUMNS + column] = count ? sum / count : 0;
    }
  }
  return grid;
}

function meanIn(grid: Grid, x0: number, x1: number, y0: number, y1: number): number {
  let sum = 0;
  let count = 0;
  for (let row = Math.floor(clamp(y0) * ROWS); row < Math.min(ROWS, Math.ceil(y1 * ROWS)); row++) {
    for (let column = Math.floor(clamp(x0) * COLUMNS); column < Math.min(COLUMNS, Math.ceil(x1 * COLUMNS)); column++) {
      sum += grid[row * COLUMNS + column] ?? 0;
      count++;
    }
  }
  return count ? sum / count : 1; // outside of the picture there is nothing to be wrong about
}

/** Cells that hang together with the one at `start`. */
function bodyFrom(grid: Grid, start: number): number {
  if ((grid[start] ?? 0) < 0.5) return 0;
  const seen = new Uint8Array(CELLS);
  const open = [start];
  seen[start] = 1;
  let size = 0;
  while (open.length) {
    const cell = open.pop()!;
    size++;
    const column = cell % COLUMNS;
    for (const next of [column > 0 ? cell - 1 : -1, column < COLUMNS - 1 ? cell + 1 : -1, cell - COLUMNS, cell + COLUMNS]) {
      if (next < 0 || next >= CELLS || seen[next] || grid[next]! < 0.5) continue;
      seen[next] = 1;
      open.push(next);
    }
  }
  return size;
}

export interface Verdict {
  good: boolean;
  /** Each 0 to 1. For the storyboard and the tests. */
  face: number;
  below: number;
  whole: number;
  unsure: number;
  moved: number;
}

const BAD: Verdict = { good: false, face: 0, below: 0, whole: 0, unsure: 1, moved: 1 };

export function judge(grid: Grid, before: Grid | null, face: Box | null): Verdict {
  if (!face) return BAD;
  const middle = face.x + face.w / 2;
  const chin = face.y + face.h;
  const start = Math.floor(clamp(face.y + face.h / 2, 0, 0.999) * ROWS) * COLUMNS + Math.floor(clamp(middle, 0, 0.999) * COLUMNS);
  let on = 0;
  let between = 0;
  let moved = 0;
  for (let i = 0; i < CELLS; i++) {
    const v = grid[i]!;
    if (v >= 0.5) on++;
    if (v > 0.2 && v < 0.8) between++;
    if (before && v >= 0.5 !== before[i]! >= 0.5) moved++;
  }
  const verdict = {
    face: meanIn(grid, face.x + face.w * 0.15, face.x + face.w * 0.85, face.y + face.h * 0.2, face.y + face.h * 0.9),
    // The chest: a good face wide, from under the chin to the lower edge.
    below: Math.min(
      meanIn(grid, middle - face.w * 0.75, middle + face.w * 0.75, chin + face.h * 0.12, chin + face.h * 0.6),
      meanIn(grid, middle - face.w * 1.1, middle + face.w * 1.1, chin + face.h * 0.45, 1),
    ),
    whole: on ? bodyFrom(grid, start) / on : 0,
    unsure: on ? between / on : 1,
    moved: before ? moved / Math.max(1, on) : 1,
  };
  const good =
    verdict.face > 0.85 && verdict.below > 0.82 && verdict.whole > 0.94 && verdict.unsure < 0.42 && verdict.moved < 0.2 && on < CELLS * 0.85;
  return { good, ...verdict };
}

/** So many good ones in a row before the outline is used. One bad one ends it. */
const PROOF = 4;

/** Watches the outlines one after the other. */
export class Trust {
  #before: Grid | null = null;
  #row = 0;
  last: Verdict = BAD;

  get earned(): boolean {
    return this.#row >= PROOF;
  }

  see(data: Float32Array, width: number, height: number, face: Box | null): void {
    const grid = gridOf(data, width, height);
    this.last = judge(grid, this.#before, face);
    this.#before = grid;
    this.#row = this.last.good ? this.#row + 1 : 0;
  }

  forget(): void {
    this.#before = null;
    this.#row = 0;
    this.last = BAD;
  }
}
