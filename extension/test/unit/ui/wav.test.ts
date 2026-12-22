import { describe, expect, it } from 'vitest';
import { cut, encodeWav, firstSelection, mixDown, moveHandle, peaks } from '../../../src/ui/studio/sounds/wav.ts';

describe('cutting', () => {
  const rate = 1000;
  const flat = new Float32Array(3000).fill(0.5);

  it('keeps the chosen part and fades its ends', () => {
    const part = cut(flat, rate, 1, 2.5);
    expect(part.length).toBe(1500);
    expect(part[0]).toBe(0);
    expect(part.at(-1)).toBe(0);
    expect(part[700]).toBe(0.5);
    expect(flat[1000]).toBe(0.5);
  });

  it('stays inside the sound', () => {
    expect(cut(flat, rate, -1, 99).length).toBe(3000);
    expect(cut(flat, rate, 5, 6).length).toBe(0);
  });

  it('mixes both channels to one', () => {
    expect([...mixDown([new Float32Array([1, 0]), new Float32Array([0, 0.5])])]).toEqual([0.5, 0.25]);
  });
});

describe('WAV file', () => {
  it('has a header that fits its samples', () => {
    const view = new DataView(encodeWav(new Float32Array([0, 1, -1, 2]), 44_100));
    const word = (at: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => view.getUint8(at + i)));
    expect([word(0), word(8), word(12), word(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect(view.byteLength).toBe(52);
    expect(view.getUint32(4, true)).toBe(44);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(44_100);
    expect(view.getUint32(28, true)).toBe(88_200);
    expect(view.getUint32(40, true)).toBe(8);
    expect([44, 46, 48, 50].map((at) => view.getInt16(at, true))).toEqual([0, 32_767, -32_768, 32_767]);
  });
});

describe('selection handles', () => {
  it('starts with the first ten seconds at most', () => {
    expect(firstSelection(42)).toEqual({ start: 0, end: 10 });
    expect(firstSelection(3)).toEqual({ start: 0, end: 3 });
  });

  it('pulls the other handle along when the part would get too long', () => {
    expect(moveHandle({ start: 0, end: 10 }, 'end', 15, 42)).toEqual({ start: 5, end: 15 });
    expect(moveHandle({ start: 20, end: 30 }, 'start', 12, 42)).toEqual({ start: 12, end: 22 });
  });

  it('keeps the handles in order and inside the sound', () => {
    const crossed = moveHandle({ start: 2, end: 4 }, 'start', 9, 42);
    expect(crossed.start).toBe(9);
    expect(crossed.end).toBeCloseTo(9.1);
    expect(moveHandle({ start: 2, end: 4 }, 'end', 99, 42)).toEqual({ start: 32, end: 42 });
    expect(moveHandle({ start: 2, end: 4 }, 'start', -3, 42)).toEqual({ start: 0, end: 4 });
  });
});

describe('waveform', () => {
  it('shows the loudest value per bar', () => {
    expect(peaks(new Float32Array([0.1, -0.5, 0.25, 0]), 2)).toEqual([0.5, 0.25]);
    expect(peaks(new Float32Array(0), 3)).toEqual([0, 0, 0]);
  });
});
