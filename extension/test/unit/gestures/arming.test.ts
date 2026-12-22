import { describe, expect, it } from 'vitest';
import { Arming } from '../../../src/core/arming.ts';
import { GESTURES, type GestureId } from '../../../src/core/gestures/catalog.ts';

const holdOf = (id: GestureId) => GESTURES.find((g) => g.id === id)!.holdMs;

/** Runs `seen(ts)` every `step` ms and returns what fired and when. */
function run(arming: Arming, seen: (ts: number) => GestureId | null, from: number, to: number, step = 80) {
  const fired: [GestureId, number][] = [];
  for (let ts = from; ts <= to; ts += step) {
    const now = arming.update(seen(ts), ts).fired;
    if (now) fired.push([now, ts]);
  }
  return fired;
}

describe('Arming', () => {
  it('fires after the hold time, longer when calm, shorter when lively', () => {
    const hold = holdOf('thumb_up');
    for (const [sensitivity, factor] of [['calm', 1.5], ['normal', 1], ['lively', 0.7]] as const) {
      const fired = run(new Arming(sensitivity), () => 'thumb_up', 0, 3000, 10);
      expect(fired).toHaveLength(1);
      expect(fired[0]![1]).toBeGreaterThanOrEqual(hold * factor);
      expect(fired[0]![1]).toBeLessThanOrEqual(hold * factor + 10);
    }
  });

  it('takes the same time at 8 and at 15 frames a second', () => {
    const hold = holdOf('thumb_up');
    for (const step of [66, 125]) {
      const at = run(new Arming('normal'), () => 'thumb_up', 0, 3000, step)[0]![1];
      expect(at).toBeGreaterThanOrEqual(hold);
      expect(at).toBeLessThan(hold + step);
    }
  });

  it('survives a lost frame but not a real break', () => {
    const lost = run(new Arming('normal'), (ts) => (ts === 240 ? null : 'thumb_up'), 0, 1000, 120);
    expect(lost).toHaveLength(1);
    const broken = run(new Arming('normal'), (ts) => (ts % 700 < 320 ? 'thumb_up' : null), 0, 6000, 40);
    expect(broken).toEqual([]);
  });

  it('gets there when the detector sees the pose in two of three pictures', () => {
    const fired = run(new Arming('normal'), (ts) => (ts % 210 < 140 ? 'thumb_up' : null), 0, 1500, 70);
    expect(fired).toHaveLength(1);
    expect(fired[0]![1]).toBeLessThanOrEqual(900);
  });

  it('forgets a pose that was seen too rarely', () => {
    expect(run(new Arming('normal'), (ts) => (ts % 560 < 140 ? 'thumb_up' : null), 0, 6000, 70)).toEqual([]);
  });

  it('does not count the time between two rare glimpses of a pose', () => {
    // Five pictures in a row, after that one of seven.
    expect(run(new Arming('normal'), (ts) => (ts <= 132 || ts % 231 === 0 ? 'thumb_up' : null), 0, 4000, 33)).toEqual([]);
  });

  it('still fires on a slow computer', () => {
    expect(run(new Arming('normal'), () => 'thumb_up', 0, 3000, 350)).toHaveLength(1);
    expect(run(new Arming('normal'), (ts) => (ts % 600 < 400 ? 'thumb_up' : null), 0, 4000, 200)).toHaveLength(1);
  });

  it('fires once per pose, again only after a release', () => {
    const arming = new Arming('normal');
    expect(run(arming, () => 'thumb_up', 0, 8000)).toHaveLength(1);
    // 300 ms without the pose is not a release.
    expect(run(arming, () => null, 8080, 8300)).toEqual([]);
    expect(run(arming, () => 'thumb_up', 8320, 10000)).toEqual([]);
    expect(run(arming, () => null, 10080, 10700)).toEqual([]);
    expect(run(arming, () => 'thumb_up', 10800, 12400)).toHaveLength(1);
  });

  it('waits 1200 ms after any firing before another gesture fires', () => {
    const arming = new Arming('lively');
    const first = run(arming, (ts) => (ts < 500 ? 'thumb_up' : 'victory'), 0, 4000, 50);
    expect(first.map(([id]) => id)).toEqual(['thumb_up', 'victory']);
    expect(first[1]![1] - first[0]![1]).toBeGreaterThanOrEqual(1200);
  });

  it('does not count a frozen picture as holding', () => {
    const arming = new Arming('normal');
    arming.update('thumb_up', 0);
    expect(arming.update('thumb_up', 5000).fired).toBeNull();
    expect(arming.update('thumb_up', 5080).fired).toBeNull();
  });

  it('reports what is held and how far it is', () => {
    const arming = new Arming('normal');
    expect(arming.update(null, 0)).toEqual({ fired: null, held: null, progress: 0 });
    arming.update('side_eye', 100);
    const half = arming.update('side_eye', 300);
    expect(half.held).toBe('side_eye');
    expect(half.progress).toBeCloseTo(200 / holdOf('side_eye'));
    run(arming, () => 'side_eye', 380, 4000);
    expect(arming.update('side_eye', 4080)).toEqual({ fired: null, held: 'side_eye', progress: 1 });
    run(arming, () => null, 4160, 4700);
    expect(arming.update(null, 4800)).toEqual({ fired: null, held: null, progress: 0 });
  });
});
