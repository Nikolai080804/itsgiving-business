import { describe, expect, it } from 'vitest';
import type { Reading } from '../../../src/core/gestures/classify.ts';
import type { RawFrame } from '../../../src/core/types.ts';
import { nearest } from '../../../src/ui/studio/stage/technical/nearest.ts';
import { cutOff, FADE_OUT_MS, Trace } from '../../../src/ui/studio/stage/technical/trace.ts';
import { frameOf, type PoseSpec } from '../../fixtures/people.ts';

const nothing: Reading = { gesture: null, debug: {}, fits: [] };
const see = (trace: Trace, spec: PoseSpec, now: number, change: Partial<RawFrame> = {}) => trace.look({ frame: { ...frameOf(spec), ...change }, reading: nothing }, now);
const open = (x: number, side: 'Left' | 'Right' = 'Left'): PoseSpec => ({ hands: [{ side, at: [x, 0.6] }] });
const wrist = (trace: Trace, now: number) => trace.at(now).hands[0]!.at[0]!;

describe('Trace', () => {
  it('glides to where a hand was seen, and never past it', () => {
    const trace = new Trace();
    see(trace, open(1), 0);
    const from = wrist(trace, 90);
    see(trace, open(1.4), 100);
    const way = [100, 115, 130, 150, 200, 900].map((now) => wrist(trace, now));
    const to = frameOf(open(1.4)).hands[0]!.pts[0]!.x / frameOf({}).w;
    expect(way[0]).toBeCloseTo(from, 5);
    expect(way).toEqual([...way].sort((a, b) => a - b));
    expect(way[1]).toBeGreaterThan(from);
    expect(way[4]).toBeCloseTo(to, 5);
    expect(way[5]).toBeCloseTo(to, 5);
  });

  it('leaves a lost hand where it was and fades it out in 200 ms', () => {
    const trace = new Trace();
    see(trace, open(1), 0);
    const last = wrist(trace, 100);
    see(trace, {}, 120);
    const [fading] = trace.at(120 + FADE_OUT_MS / 2).hands;
    expect(fading!.alpha).toBeCloseTo(0.5, 5);
    expect(fading!.at[0]).toBeCloseTo(last, 5);
    expect(trace.at(120 + FADE_OUT_MS).hands).toEqual([]);
  });

  it('shows nothing any more when the detector stands still', () => {
    const trace = new Trace();
    see(trace, open(1), 0);
    trace.at(1300);
    expect(trace.at(1600)).toMatchObject({ hands: [], face: null, ruler: null, body: null });
  });

  it('keeps left and right when the model changes its mind for one look', () => {
    const trace = new Trace();
    for (let i = 0; i < 4; i++) see(trace, open(1, 'Left'), i * 70);
    see(trace, open(1, 'Right'), 280);
    expect(trace.at(300).hands.map((hand) => hand.side)).toEqual(['Left']);
  });

  it('follows hands by place, whatever their order', () => {
    const trace = new Trace();
    const both = frameOf({ hands: [{ side: 'Left', at: [1.2, 0.6] }, { side: 'Right', at: [-1.2, 0.6] }] }).hands;
    see(trace, {}, 0, { hands: both });
    see(trace, {}, 70, { hands: both.toReversed() });
    const { hands } = trace.at(200);
    expect(hands.map((hand) => hand.side)).toEqual(['Left', 'Right']);
    expect(hands[0]!.at[0]).toBeGreaterThan(hands[1]!.at[0]!);
  });

  it('counts the looks per second', () => {
    const trace = new Trace();
    for (let i = 0; i <= 20; i++) see(trace, {}, i * 100);
    expect(trace.at(2000).looksPerSecond).toBeCloseTo(10, 5);
  });
});

describe('cutOff', () => {
  const hand = (x: number, y: number) => [{ x, y }, { x: x + 100, y: y + 120 }];
  it.each([
    ['inside', hand(200, 200), null],
    ['below', hand(200, 640), 'bottom'],
    ['above', hand(200, -20), 'top'],
    ['at the left', hand(2, 200), 'side'],
    ['at the right', hand(1200, 200), 'side'],
  ])('%s', (_, pts, edge) => {
    expect(cutOff(pts, 1280, 720)).toBe(edge);
  });
});

describe('nearest', () => {
  const fits = (shares: Record<string, number>) => Object.entries(shares).map(([id, share]) => ({ id, share })) as Reading['fits'];
  it('starts with the closest ones', () => {
    expect(nearest([], fits({ point: 0.2, heart: 0.9, clap: 0.5 }), 2)).toEqual(['heart', 'clap']);
  });
  it('changes a row only when another gesture is clearly closer', () => {
    expect(nearest(['heart', 'clap'], fits({ point: 0.55, heart: 0.9, clap: 0.5 }), 2)).toEqual(['heart', 'clap']);
    expect(nearest(['heart', 'clap'], fits({ point: 0.8, heart: 0.9, clap: 0.5 }), 2)).toEqual(['heart', 'point']);
  });
});
