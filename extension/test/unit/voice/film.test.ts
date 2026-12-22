/** Sentences with the shipped film characters and the two spoken effects, against the real pack. */
import { describe, expect, it } from 'vitest';
import type { Pack } from '../../../src/core/types.ts';
import { DEFAULT_SETTINGS } from '../../../src/shared/settings.ts';
import { IntentReader } from '../../../src/voice/intents.ts';
// @ts-expect-error a build script without types
import { loadPack } from '../../../scripts/pack.mjs';

const { pack } = (await loadPack()) as { pack: Pack };

/** What comes up when somebody says this sentence and stops. */
function says(text: string): string | null {
  const reader = new IntentReader({
    characters: pack.characters,
    reactions: pack.reactions,
    requestPhrases: pack.requestPhrases,
    delayMs: DEFAULT_SETTINGS.voiceDelayMs,
  });
  reader.hear(text, true, 1000);
  const got = reader.tick(3000);
  return got && (got.kind === 'quote' ? `quote:${got.characterId}` : `reaction:${got.reactionId}`);
}

describe('asking for a film character', () => {
  it.each([
    ['What would Gordon Gekko say?', 'gordon-gekko'],
    ['So, what would Gekko say about this?', 'gordon-gekko'],
    ['what would gordon gecko say', 'gordon-gekko'],
    ['What would Michael Scott say right now?', 'michael-scott'],
    ['as Yoda once said', 'yoda'],
    ['give me a Darth Vader quote', 'darth-vader'],
    ['what do they say in Wall Street', 'gordon-gekko'],
  ])('%s', (text, id) => {
    expect(says(text)).toBe(`quote:${id}`);
  });
});

describe('spoken effects', () => {
  it.each([
    ['give me a movie quote', 'movie-quote'],
    ['Movie quote!', 'movie-quote'],
    ['buy high, sell low', 'rainbow'],
    ['Buy high and sell low.', 'rainbow'],
  ])('%s', (text, id) => {
    expect(says(text)).toBe(`reaction:${id}`);
  });
});

describe('sentences that show nothing', () => {
  it.each([
    'Gordon Gekko was a fictional banker',
    'we are meeting on Wall Street next week',
    'what would the customer say if we raised prices',
    'what would my boss say',
    "what would Michael O'Leary say",
    'what would you say in the office tomorrow',
    'we should buy high quality parts and sell them at a low margin',
    'the price is high so we sell less',
    'did you see the movie last night',
    'can you send me a quote for the movie rights until Friday',
    'let me quote the price per unit for you',
    'I do yoga before the first call',
  ])('%s', (text) => {
    expect(says(text)).toBeNull();
  });
});
