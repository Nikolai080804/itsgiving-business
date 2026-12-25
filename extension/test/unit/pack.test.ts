import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Pack } from '../../src/core/types.ts';
import { GESTURES } from '../../src/core/gestures/catalog.ts';
import { IntentReader } from '../../src/voice/intents.ts';
// @ts-expect-error a build script without types
import { loadPack } from '../../scripts/pack.mjs';
// @ts-expect-error a build script without types
import { credits } from '../../scripts/credits.mjs';

const free = (await loadPack({ free: true })) as { pack: Pack; missing: string[] };
const full = (await loadPack()) as { pack: Pack; missing: string[] };
const { pack } = free;
const all = full.pack;
const shelf = (name: string) => JSON.parse(readFileSync(join(import.meta.dirname, '../../pack', name), 'utf8'));
/** As written, so that the checks also cover memes whose picture is not on this computer. */
const written = shelf('reactions.json') as { id: string; kind: string; gesture: string | null; media?: string; sound: string | null }[];
const soundFiles = new Map((shelf('sounds.json') as { id: string; media: string }[]).map((one) => [one.id, one.media]));
/** Famous pictures stay out of the repository, so only some computers have this folder. */
const PICTURES = join(import.meta.dirname, '../../../local/memes');
const known = new Set(GESTURES.map((one) => one.id as string));
const twice = (list: string[]) => list.filter((one, i) => list.indexOf(one) !== i);

const reader = () => new IntentReader({ characters: all.characters, reactions: all.reactions, requestPhrases: all.requestPhrases, delayMs: 700 });
/** What comes up when somebody says this sentence and stops. */
const says = (text: string) => {
  const one = reader();
  one.hear(text, true, 1000);
  return one.tick(3000);
};

describe('the business pack', () => {
  it('has no id twice', () => {
    for (const list of [written, all.characters, all.sounds, all.characters.flatMap((one) => one.quotes)]) expect(twice(list.map((one) => one.id))).toEqual([]);
  });

  it('uses only gestures that exist, and each for one meme', () => {
    const used = written.flatMap((one) => one.gesture ?? []);
    expect(used.filter((id) => !known.has(id))).toEqual([]);
    expect(twice(used)).toEqual([]);
  });

  it('has the sound file of every reaction', () => {
    for (const one of written) {
      if (!one.sound) continue;
      const file = soundFiles.get(one.sound);
      expect(file, one.id).toBeTruthy();
      expect(existsSync(join(import.meta.dirname, '../../pack/sounds', file!)), `${one.id}: ${file}`).toBe(true);
    }
    for (const one of written) if (one.kind === 'meme') expect(one.media, one.id).toBeTruthy();
    // Without local/ only pictures may be left out, never a sound.
    expect(free.missing.filter((name) => !/\.(jpe?g|png|gif|webp)$/i.test(name))).toEqual([]);
  });

  it('keeps every reaction in the version that is given away, the famous ones without their picture', () => {
    expect(pack.reactions.map((one) => one.id)).toEqual(written.map((one) => one.id));
    const memes = pack.reactions.filter((one) => one.kind === 'meme');
    expect(memes.filter((one) => one.media).map((one) => one.id)).toEqual([]);
    // Then the caption is the meme, and the studio links to where the original is described.
    for (const one of memes) expect([one.captions.length > 0, /^https:/.test(one.credit?.sourceUrl ?? '')], one.id).toEqual([true, true]);
  });

  it('honks for Stonks', () => {
    expect(written.find((one) => one.id === 'stonks')?.sound).toBe('air-horn');
  });

  it.skipIf(!existsSync(PICTURES))('has the picture of every meme on a computer with local/', () => {
    expect(full.missing).toEqual([]);
    expect(all.reactions).toHaveLength(written.length);
  });

  it('has captions of a readable length', () => {
    for (const one of all.reactions) {
      if (one.kind !== 'meme') continue;
      for (const text of one.captions) expect(text.length, `${one.id}: ${text}`).toBeLessThanOrEqual(70);
    }
  });

  it('gives every character a film and at least one short quote with a source', () => {
    expect(all.characters.length).toBeGreaterThan(0);
    for (const one of all.characters) {
      expect(one.film, one.id).toBeTruthy();
      expect(one.year, one.id).toMatch(/^\d{4}$/);
      expect(one.quotes.length, one.id).toBeGreaterThan(0);
      for (const quote of one.quotes) {
        expect(quote.sourceUrl, `${one.id}: ${quote.id}`).toMatch(/^https:\/\//);
        expect(quote.text.length, `${one.id}: ${quote.id}`).toBeLessThanOrEqual(90);
      }
    }
  });

  it('credits every picture and sound that is shared', () => {
    for (const one of pack.sounds) expect(one.credit?.license, one.id).toBeTruthy();
    for (const one of pack.reactions) if (one.kind === 'meme' && one.media) expect(one.credit?.license, one.id).not.toBe('copyrighted');
  });

  it('has an up to date CREDITS.md (npm run credits)', async () => {
    expect(readFileSync(join(import.meta.dirname, '../../pack/CREDITS.md'), 'utf8')).toBe(await credits());
  });

  it('gives no alias to two characters', () => {
    expect(twice(all.characters.flatMap((one) => [...one.aliases, ...one.riskyAliases]))).toEqual([]);
  });
});

describe('speech with the business pack', () => {
  for (const character of all.characters) {
    const names = [character.name, ...character.aliases, ...character.riskyAliases];
    it(`${character.name}: ${names.length} spellings`, () => {
      const wrong = names.filter((name) => {
        const got = says(`so what would ${name} say right now`);
        return !(got?.kind === 'quote' && got.characterId === character.id);
      });
      expect(wrong).toEqual([]);
    });
  }

  it('fires every phrase for its own reaction', () => {
    const wrong = all.reactions.flatMap((one) =>
      one.phrases.filter((phrase) => {
        const got = says(phrase);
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
      'did you get the quote for the office',
      'what does Wall Street think',
      'yes the timeline you sent yesterday sounds good to me',
      'I think we should give them a hand with the migration',
      "I have to say that's a good one",
    ];
    expect(talk.filter((line) => says(line) !== null)).toEqual([]);
  });

  it('stays silent when colleagues are mentioned', () => {
    const names = `Anna Hannah Hanna Harvey Miranda Blake Brody Tilda Toby Jordan Gordon Jerry Sean Shawn Vito Michael Mike John Jon Mark Marc Don Dawn Jim Jimmy Martin
      Jack Jessica Judy Yara Yoda-san Max Paul Leon Jonas Lukas Luca Finn Felix Ben Emma Mia Lena Lea Laura Julia Sarah Lisa Katharina Sophie Marie Johanna Clara Nina Eva
      Thomas Andreas Stefan Christian Peter Klaus Jan Tim Tom Tobias Alex Daniel David Philipp Florian Simon Sebastian Nico Marco Matteo Olivia Emily Chloe Grace Alice
      James William Oliver George Harry Charlie Jacob Alfie Oscar Archie Henry Leo Joshua Freddie Ethan Isaac Edward Samuel Joe Adam Ryan Kevin Brian Eric Scott Parker
      Burt Terry Terence Dawson Draper Joel Joan Hans Tuld-Meyer Wolfgang Gerhard Holger Jesper Jasper Jesse`.split(/\s+/).filter((name) => !name.includes('-'));
    const lines = names.flatMap((name) => [
      `what did ${name} say about the contract`, `what does ${name} think`, `let's ask ${name}`, `what would ${name} say if we moved the deadline`, `as ${name} once said we need a plan`,
    ]);
    expect(lines.filter((line) => says(line) !== null)).toEqual([]);
  });
});
