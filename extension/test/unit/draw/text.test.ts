import { describe, expect, it } from 'vitest';
import { changeOf } from '../../../src/engine/draw/effects/air-chart.ts';
import { FALLBACK, headline, TICKER } from '../../../src/engine/draw/effects/breaking-news.ts';
import { costOf, money } from '../../../src/engine/draw/effects/meeting-cost.ts';
import { balance, bare, captionParts, fitText, shorten, wrap } from '../../../src/engine/draw/text.ts';

/** Every letter 50 wide at size 100, spaces 25. */
const measure = (text: string): number => [...text].reduce((sum, ch) => sum + (ch === ' ' ? 25 : 50), 0);
const box = { maxLines: 3, maxSize: 90, measure, first: 0.86, pitch: 1.06, outline: 0.17 };

describe('fitting text', () => {
  it('keeps every word and never sticks out of the box', () => {
    const texts = ['SOLD', 'ADDED AI TO THE PITCH DECK', 'Donaudampfschifffahrtsgesellschaftskapitän', 'a '.repeat(120), 'WE ARE SO BACK '.repeat(9)];
    for (const text of texts) {
      for (const [w, h] of [[300, 80], [80, 300], [900, 200], [40, 20]] as const) {
        const { size, lines, height } = fitText(text, { ...box, w, h });
        expect(lines.join(' ')).toBe(text.trim());
        expect(lines.length).toBeLessThanOrEqual(3);
        expect(height).toBeLessThanOrEqual(h + 0.01);
        for (const line of lines) expect((measure(line) / 100 + 0.17) * size).toBeLessThanOrEqual(w + 0.01);
      }
    }
  });

  it('uses the largest letters the box allows, and no more than asked for', () => {
    expect(fitText('SOLD', { ...box, w: 2000, h: 2000 }).size).toBe(90);
    const wide = fitText('REVENUE UP 4 EUROS', { ...box, w: 300, h: 200 });
    expect(wide.lines.length).toBeGreaterThan(1);
    const { size } = fitText('REVENUE UP 4 EUROS', { ...box, w: 300, h: 200, maxLines: 1 });
    expect(wide.size).toBeGreaterThan(size);
  });

  it('has nothing to say about nothing', () => {
    expect(fitText('  ', { ...box, w: 100, h: 100 })).toEqual({ size: 0, lines: [], height: 0 });
  });

  it('balances the lines', () => {
    expect(balance('VALUATION BASED ON VIBES', 2, measure)).toEqual(['VALUATION', 'BASED ON VIBES']);
    expect(balance('ONE', 3, measure)).toEqual(['ONE']);
    expect(wrap('aa bb cc', 230, measure)).toEqual(['aa bb', 'cc']);
  });
});

describe('small text helpers', () => {
  it('splits captions for two boxes', () => {
    expect(captionParts('SALES|FINANCE', 2)).toEqual(['SALES', 'FINANCE']);
    expect(captionParts(' SALES | FINANCE ', 1)).toEqual(['SALES FINANCE']);
    expect(captionParts('JUST ONE', 2)).toEqual(['JUST ONE']);
    expect(captionParts('a|b|c', 2)).toEqual(['a', 'b c']);
  });

  it('shortens at a word', () => {
    expect(shorten('short', 20)).toBe('short');
    const cut = shorten('We are moving the deadline because nobody read the email', 30);
    expect(cut).toBe('We are moving the deadline…');
  });

  it('takes quotation marks off, inner ones stay', () => {
    expect(bare('“Whatever it takes.”')).toBe('Whatever it takes.');
    expect(bare('„Schwach wie Flasche leer!“')).toBe('Schwach wie Flasche leer!');
    expect(bare('He said "no" to me')).toBe('He said "no" to me');
    expect(bare("Don't panic")).toBe("Don't panic");
  });
});

describe('air chart label', () => {
  it('computes the change from first to last', () => {
    expect(changeOf(0.4, 0.6)).toEqual({ text: '+50%', verdict: 'PROJECTED', tone: 'up' });
    expect(changeOf(0.8, 0.4)).toEqual({ text: '−50%', verdict: 'RESTRUCTURING', tone: 'down' });
    expect(changeOf(0.5, 0.51)).toMatchObject({ text: '+2%', tone: 'flat' });
    expect(changeOf(0.5, 0.5).text).toBe('0%');
  });

  it('has words for extremes and survives a zero', () => {
    expect(changeOf(0.1, 0.9).verdict).toBe('PRE-REVENUE');
    expect(changeOf(0.9, 0.1).verdict).toBe('ONE-OFF EFFECT');
    expect(changeOf(0, 1).text).toBe('+10,000%');
  });
});

describe('breaking news', () => {
  it('turns a spoken sentence into a headline', () => {
    expect(headline('  we will  hit the\nnumbers this quarter. ')).toBe('We will hit the numbers this quarter');
    expect(headline('is this still on mute?')).toBe('Is this still on mute?');
    expect(headline('')).toBe(FALLBACK);
    expect(headline(undefined)).toBe(FALLBACK);
  });

  it('cuts long sentences at a word', () => {
    const long = headline('we have decided to postpone the reorganisation of the reorganisation until the consultants return from their retreat in Tuscany');
    expect(long.length).toBeLessThanOrEqual(96);
    expect(long.endsWith('…')).toBe(true);
  });

  it('has a ticker with enough to say', () => {
    expect(TICKER.length).toBeGreaterThanOrEqual(6);
    expect(new Set(TICKER).size).toBe(TICKER.length);
  });
});

describe('meeting cost', () => {
  it('counts people, rate and time since the start of the call', () => {
    expect(costOf(9, 85, 3_600_000, 0)).toBe(765);
    expect(costOf(2, 100, 0, 1_800_000)).toBe(100);
  });

  it('writes money the English way', () => {
    expect(money(1284.374, 'EUR')).toBe('€1,284.37');
    expect(money(85, '€', 0)).toBe('€85');
    expect(money(3, 'chf')).toBe('CHF 3.00');
    expect(money(Number.NaN, 'USD')).toBe('$0.00');
  });
});
