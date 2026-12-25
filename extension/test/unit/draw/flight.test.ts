import { describe, expect, it } from 'vitest';
import { fly, seenAt, startFlight, type Bill, type Flight, type Room } from '../../../src/engine/draw/bills/flight.ts';

const TOTAL = 8350;
/** Somebody in the middle of a 16:9 picture that is six bills wide. */
const room = (): Room => ({ w: 6, h: 3.375, distance: 4.8, face: { x: 0, y: 0.25, rx: 0.57, ry: 0.72 } });

function flownTo(ms: number, seed = 5, deep = false, step = ms): Flight {
  const flight = startFlight(room(), seed, TOTAL);
  flight.deep = deep;
  for (let t = step; t < ms; t += step) fly(flight, t);
  fly(flight, ms);
  return flight;
}

const inPicture = ({ p }: Bill, { w, h, distance }: Room): boolean => {
  const s = seenAt({ w, h, distance } as Room, p[2]);
  return Math.abs(p[0] * s) < w / 2 && Math.abs(p[1] * s) < h / 2;
};
const onFace = (b: Bill, r: Room): boolean => {
  const s = seenAt(r, b.p[2]);
  return b.p[2] > -0.05 * r.distance && Math.hypot((b.p[0] * s - r.face.x) / r.face.rx, (b.p[1] * s - r.face.y) / r.face.ry) < 0.8;
};

describe('the flight of the bills', () => {
  it('is the same for the same moment, however many pictures there were on the way', () => {
    const slow = flownTo(2000, 9, false, 100);
    expect(slow.bills).toEqual(flownTo(2000, 9, false, 16).bills);
    expect(slow.bills).not.toEqual(flownTo(2000, 10, false, 100).bills);
  });

  it.each([1, 5, 9, 42])('starts at once, stays full and is over before the music ends (seed %i)', (seed) => {
    const count = (ms: number): number => {
      const flight = flownTo(ms, seed);
      return flight.bills.filter((b) => inPicture(b, flight.room)).length;
    };
    expect(count(400)).toBeGreaterThan(5);
    for (const ms of [1000, 2500, 4000, 5500]) expect(count(ms), `${ms} ms`).toBeGreaterThan(8);
    expect(count(TOTAL - 100)).toBeLessThanOrEqual(1);
  });

  it('keeps its numbers sane', () => {
    const flight = startFlight(room(), 3, TOTAL);
    for (let t = 0; t <= TOTAL; t += 33) {
      fly(flight, t);
      expect(flight.bills.length).toBeLessThanOrEqual(110);
      for (const { p, q, w, bend } of flight.bills) {
        expect([...p, ...q, ...w, bend].every(Number.isFinite)).toBe(true);
        expect(Math.hypot(...q)).toBeCloseTo(1, 5);
        expect(p[2]).toBeLessThan(flight.room.distance * 0.85); // never into the lens
      }
    }
  });

  it.each([1, 5, 9, 42])('lets no bill stay on the face (seed %i)', (seed) => {
    const flight = startFlight(room(), seed, TOTAL);
    const since = new Map<Bill, number>();
    let longest = 0;
    for (let t = 0; t <= TOTAL; t += 33) {
      fly(flight, t);
      for (const b of flight.bills) {
        if (!onFace(b, flight.room)) since.delete(b);
        else longest = Math.max(longest, t - (since.get(b) ?? since.set(b, t).get(b)!));
      }
    }
    expect(longest).toBeLessThan(400);
  });

  it('puts bills behind the person only while their outline is known', () => {
    expect(flownTo(3000, 5, false).bills.filter((b) => b.depth === 'behind')).toEqual([]);
    expect(flownTo(3000, 5, true).bills.filter((b) => b.depth === 'behind').length).toBeGreaterThan(3);
  });
});
