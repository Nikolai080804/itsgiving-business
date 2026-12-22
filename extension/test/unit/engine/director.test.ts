import { describe, expect, it, vi } from 'vitest';
import { Director, quoteDuration } from '../../../src/engine/director.ts';
import type { BingoState } from '../../../src/shared/protocol.ts';
import { showing } from './helpers.ts';

/** Looks at the hands every 70 ms from `from` to `to`, as the engine does. */
function looks(director: Director, gesture: string | null, from: number, to: number): void {
  for (let t = from; t <= to; t += 70) {
    director.hold(gesture, t);
    director.tick(t);
  }
}

describe('a gesture meme', () => {
  it('stays at least 1600 ms when the pose is let go at once', () => {
    const director = new Director();
    const it = showing('stonks');
    director.show(it, 1000);
    looks(director, null, 1070, 2590);
    expect(director.current).toBe(it);
    director.tick(2600);
    expect(director.current).toBeNull();
    expect(it.released).toBe(1);
  });

  it('stays while the pose is held and leaves shortly after it is let go', () => {
    const director = new Director();
    director.show(showing('stonks'), 0);
    looks(director, 'thumbs_up', 0, 4000);
    expect(director.scenes(4000)[0]?.remaining).toBe(Infinity);
    director.hold(null, 4070);
    expect(director.scenes(4070)[0]?.remaining).toBe(250);
    expect(director.activeId(4319)).toBe('stonks');
    expect(director.activeId(4320)).toBeNull();
  });

  it('goes after 6000 ms even when the pose is still held', () => {
    const director = new Director();
    director.show(showing('stonks'), 0);
    looks(director, 'thumbs_up', 0, 5990);
    expect(director.current).not.toBeNull();
    expect(director.scenes(5990)[0]?.remaining).toBe(10);
    director.tick(6000);
    expect(director.current).toBeNull();
  });

  it('survives the pose being lost and found again', () => {
    const director = new Director();
    director.show(showing('stonks'), 0);
    looks(director, 'thumbs_up', 0, 2000);
    director.hold(null, 2070);
    director.hold('thumbs_up', 2140);
    looks(director, 'thumbs_up', 2210, 3500);
    expect(director.current).not.toBeNull();
  });

  it('runs its normal time when the hands cannot be read', () => {
    const director = new Director();
    director.show(showing('stonks', { durationMs: 3500 }), 0);
    for (let t = 0; t < 3500; t += 33) expect(director.activeId(t)).toBe('stonks');
    expect(director.activeId(3500)).toBeNull();
  });

  it('is followed by a pause of 1200 ms', () => {
    const director = new Director();
    director.show(showing('stonks'), 0);
    director.hold(null, 70);
    director.tick(1600);
    expect(director.free(2799)).toBe(false);
    expect(director.free(2800)).toBe(true);
  });
});

describe('other showings', () => {
  it('ignore the hands and run for their duration', () => {
    const director = new Director();
    director.show(showing('chart', { gesture: null, cause: 'speech', durationMs: 8000 }), 0);
    director.hold(null, 10);
    expect(director.scenes(5000)[0]).toMatchObject({ elapsed: 5000, remaining: 3000 });
    expect(director.activeId(7999)).toBe('chart');
    expect(director.activeId(8000)).toBeNull();
  });

  it('replace a gesture meme at once and release it exactly once', () => {
    const director = new Director();
    const first = showing('stonks');
    const second = showing('quote:lindner', { gesture: null, cause: 'speech' });
    director.show(first, 0);
    director.show(second, 500);
    director.tick(9000);
    expect(first.released).toBe(1);
    expect(second.released).toBe(1);
  });

  it('keep one seed for the whole showing and get a new one next time', () => {
    const values = [0.1, 0.9];
    const director = new Director({ random: () => values.shift() ?? 0.5 });
    director.show(showing('a'), 0);
    const seed = director.scenes(10)[0]?.seed;
    expect(director.scenes(900)[0]?.seed).toBe(seed);
    director.show(showing('b'), 1000);
    expect(director.scenes(1010)[0]?.seed).not.toBe(seed);
  });

  it('end with clear, without a second release later', () => {
    const director = new Director();
    const it = showing('stonks');
    director.show(it, 0);
    director.clear(100);
    director.clear(200);
    director.tick(9000);
    expect(it.released).toBe(1);
    expect(director.scenes(200)).toEqual([]);
  });
});

describe('the bingo card', () => {
  const state = (line: number[] | null): BingoState => ({ words: Array(9).fill('x'), hit: Array(9).fill(false), line });

  it('shows for 3.5 s after a tick, next to the main showing', () => {
    const director = new Director();
    director.show(showing('stonks', { gesture: null }), 0);
    director.bingo(state(null), 4, 100);
    expect(director.scenes(200).map((s) => s.scene.type)).toEqual(['meme', 'bingo']);
    expect(director.scenes(3499).map((s) => s.scene.type)).toEqual(['meme', 'bingo']);
    expect(director.activeId(3550)).toBe('bingo');
    expect(director.activeId(3600)).toBeNull();
  });

  it('stays longer with another tick and does not jump back to its entrance', () => {
    const director = new Director();
    director.bingo(state(null), 1, 0);
    director.bingo(state(null), 2, 3000);
    expect(director.scenes(3000)[0]).toMatchObject({ elapsed: 3000, remaining: 3500 });
  });

  it('shows a completed line for 6 s and asks for a new card once', () => {
    const onLineShown = vi.fn();
    const director = new Director({ onLineShown });
    director.bingo(state([0, 1, 2]), 2, 0);
    expect(director.activeId(5999)).toBe('bingo');
    expect(onLineShown).not.toHaveBeenCalled();
    expect(director.activeId(6000)).toBeNull();
    director.tick(7000);
    expect(onLineShown).toHaveBeenCalledTimes(1);
  });
});

it('gives a quote reading time by its length, 8 s at most', () => {
  expect(quoteDuration('x'.repeat(40))).toBe(4300);
  expect(quoteDuration('x'.repeat(400))).toBe(8000);
});
