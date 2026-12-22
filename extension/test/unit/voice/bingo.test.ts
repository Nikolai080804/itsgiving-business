import { describe, expect, test } from 'vitest';
import { Bingo } from '../../../src/voice/bingo.ts';

const WORDS = ['synergy', 'leverage', 'low hanging fruit', 'deep dive', 'alignment', 'bandwidth', 'circle back', 'KPI', 'stakeholder'];
/** Always 0 keeps draws repeatable. */
const zero = () => 0;

function at(b: Bingo, i: number): string {
  return b.state().words[i]!;
}

test('a card has nine different words, none ticked', () => {
  const s = new Bingo([...WORDS, 'synergies', 'pivot'], zero).state();
  expect(s.words).toHaveLength(9);
  expect(new Set(s.words).size).toBe(9);
  expect(s.words.filter((w) => w.startsWith('synerg')).length).toBeLessThanOrEqual(1);
  expect(s.hit).toEqual(Array(9).fill(false));
  expect(s.line).toBeNull();
});

test('the random source decides the card', () => {
  const many = Array.from({ length: 30 }, (_, i) => `word${i}`);
  let seed = 7;
  const lcg = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  expect(new Bingo(many, lcg).state().words).not.toEqual(new Bingo(many, zero).state().words);
  expect(new Bingo(many, () => 0.9999999).state().words).toHaveLength(9);
});

describe('ticking', () => {
  test.each([
    ['we are leveraging this', 'leverage'],
    ['that is Low-Hanging Fruit!', 'low hanging fruit'],
    ['low hanging fruits everywhere', 'low hanging fruit'],
    ['circling back to you', 'circle back'],
    ['all stakeholders agree', 'stakeholder'],
    ['our KPIs', 'KPI'],
  ])('%s ticks %s', (said, word) => {
    const b = new Bingo(WORDS, zero);
    expect(b.hear(said)).toEqual({ changed: true, completed: false });
    const s = b.state();
    expect(s.words.filter((_, i) => s.hit[i])).toEqual([word]);
  });

  test('parts and longer words do not count', () => {
    const b = new Bingo(WORDS, zero);
    expect(b.hear('fruit hanging low, misalignments, circle the back').changed).toBe(false);
  });

  test('a word already ticked changes nothing', () => {
    const b = new Bingo(WORDS, zero);
    b.hear('synergy');
    expect(b.hear('synergy synergy').changed).toBe(false);
  });

  test('one occurrence ticks only the longest match', () => {
    const b = new Bingo(['deep dive', 'dive', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'], zero);
    b.hear('a deep dive');
    const s = b.state();
    expect(s.words.filter((_, i) => s.hit[i])).toEqual(['deep dive']);
    b.hear('let us dive in');
    expect(b.state().hit.filter(Boolean)).toHaveLength(2);
  });
});

describe('lines', () => {
  test.each([[[0, 1, 2]], [[6, 7, 8]], [[0, 3, 6]], [[2, 5, 8]], [[0, 4, 8]], [[2, 4, 6]]])('cells %j complete a line', (cells) => {
    const b = new Bingo(WORDS, zero);
    const [x, y, z] = cells as [number, number, number];
    b.hear(at(b, x));
    expect(b.hear(at(b, y)).completed).toBe(false);
    expect(b.hear(at(b, z))).toEqual({ changed: true, completed: true });
    expect(b.state().line).toEqual(cells);
  });

  test('a finished card stays as it is until reset', () => {
    const b = new Bingo(WORDS, zero);
    b.hear([0, 1, 2].map((i) => at(b, i)).join(' and '));
    expect(b.hear(at(b, 5))).toEqual({ changed: false, completed: false });
  });
});

describe('reset', () => {
  test('new card with different words where possible', () => {
    const b = new Bingo(Array.from({ length: 18 }, (_, i) => `word${i}`), zero);
    const before = b.state().words;
    b.hear(before[0]!);
    b.reset();
    const s = b.state();
    expect(s.words.filter((w) => before.includes(w))).toEqual([]);
    expect(s.hit.some(Boolean)).toBe(false);
    expect(s.line).toBeNull();
  });

  test('refills from the old card when there are not enough words', () => {
    const b = new Bingo(WORDS, zero);
    b.reset();
    expect(new Set(b.state().words).size).toBe(9);
  });
});

test('fewer than nine words leave blank cells that never complete a line', () => {
  const b = new Bingo(['synergy', 'pivot'], zero);
  expect(b.state().words.filter((w) => w === '')).toHaveLength(7);
  expect(b.hear('synergy pivot')).toEqual({ changed: true, completed: false });
});

test('state is a copy', () => {
  const b = new Bingo(WORDS, zero);
  b.state().hit[0] = true;
  expect(b.state().hit[0]).toBe(false);
});
