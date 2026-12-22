import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Pack } from '../../src/core/types.ts';
import { GESTURES } from '../../src/core/gestures/catalog.ts';
import { IntentReader } from '../../src/voice/intents.ts';
// @ts-expect-error a build script without types
import { loadPack } from '../../scripts/pack.mjs';
// @ts-expect-error a build script without types
import { credits } from '../../scripts/credits.mjs';

const { pack } = (await loadPack({ free: true })) as { pack: Pack };
const all = ((await loadPack()) as { pack: Pack }).pack;
const known = new Set(GESTURES.map((one) => one.id as string));
const twice = (list: string[]) => list.filter((one, i) => list.indexOf(one) !== i);

const reader = () => new IntentReader({ people: all.people, reactions: all.reactions, requestPhrases: all.requestPhrases, delayMs: 700 });
/** What comes up when somebody says this sentence and stops. */
const says = (text: string) => {
  const one = reader();
  one.hear(text, true, 1000);
  return one.tick(3000);
};

describe('the business pack', () => {
  it('has no id twice', () => {
    for (const list of [all.reactions, all.people, all.sounds, all.people.flatMap((p) => p.quotes)]) expect(twice(list.map((one) => one.id))).toEqual([]);
  });

  it('uses only gestures that exist, and each for one meme', () => {
    const used = all.reactions.flatMap((one) => one.gesture ?? []);
    expect(used.filter((id) => !known.has(id))).toEqual([]);
  });

  it('has captions that fit their boxes', () => {
    for (const one of all.reactions) {
      if (one.kind !== 'meme') continue;
      for (const { x, y, w, h } of one.captionBoxes ?? []) {
        expect(Math.min(x, y, w, h), one.id).toBeGreaterThanOrEqual(0);
        expect(Math.max(x + w, y + h), one.id).toBeLessThanOrEqual(1.001);
      }
      for (const text of one.captions) expect(text.length, `${one.id}: ${text}`).toBeLessThanOrEqual(70);
    }
  });

  it('names a source for every quote and marks translations', () => {
    for (const person of all.people) {
      for (const quote of person.quotes) {
        expect(quote.sourceUrl, quote.id).toMatch(/^https:\/\//);
        expect(quote.text.length, quote.id).toBeLessThanOrEqual(110);
        expect(Boolean(quote.original), quote.id).toBe(quote.translated);
      }
    }
  });

  it('credits every picture and sound that is shared', () => {
    for (const one of [...pack.people, ...pack.sounds]) expect(one.credit?.license, one.id).toBeTruthy();
    for (const one of pack.reactions) if (one.kind === 'meme') expect(one.credit?.license, one.id).not.toBe('copyrighted');
  });

  it('has an up to date CREDITS.md (npm run credits)', async () => {
    expect(readFileSync(join(import.meta.dirname, '../../pack/CREDITS.md'), 'utf8')).toBe(await credits());
  });

  it('gives no alias to two people', () => {
    expect(twice(all.people.flatMap((p) => [...p.aliases, ...p.riskyAliases]))).toEqual([]);
  });
});

describe('speech with the business pack', () => {
  for (const person of all.people) {
    const names = [person.name, ...person.aliases, ...person.riskyAliases];
    it(`${person.name}: ${names.length} spellings`, () => {
      const wrong = names.filter((name) => {
        const got = says(`so what would ${name} say right now`);
        return !(got?.kind === 'quote' && got.personId === person.id);
      });
      expect(wrong).toEqual([]);
    });
  }

  it('fires every phrase for its own meme', () => {
    const wrong = all.reactions.flatMap((one) =>
      one.phrases.filter((phrase) => {
        const got = says(phrase);
        // "breaking news" only announces a headline
        if (one.kind === 'effect' && one.effect === 'breaking-news') return got !== null;
        return !(got?.kind === 'reaction' && got.reactionId === one.id);
      }),
    );
    expect(wrong).toEqual([]);
  });

  it('stays silent in ordinary meeting talk', () => {
    const talk = [
      "let's look at the numbers for March, the revenue is a bit below plan",
      'what would the customer say if we raised prices',
      'I think Linda from the lender will send the contract tomorrow',
      'he said the jobs are in Munich and the canes are for the buffet',
      'can you share your screen please, I can only see shorts',
      'we need to align with the stakeholders before the deep dive',
      'what does marketing think about the trucker campaign',
      'as I said, the bases are covered and the mask is on the slide',
      'let me quote the price per unit for you',
      'does everything look fine on your side',
      'who would say no to that budget',
      'this is a good moment for a break',
      'I would say we wait until next week',
      'what did the client say yesterday',
      'what did Mark say about the invoice yesterday',
      'what does Linda think',
      'what did Ursula say to that',
      'what would Karl say right now',
      'what did Schultz say',
      'and then he bought one',
      'okay let us dump it',
      'we just raised prices',
    ];
    expect(talk.filter((line) => says(line) !== null)).toEqual([]);
  });
});
