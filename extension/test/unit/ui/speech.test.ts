import { describe, expect, it } from 'vitest';
import type { Character, EffectReaction } from '../../../src/core/types.ts';
import { newMeme } from '../../../src/ui/studio/memes/draft.ts';
import { intentOf, outcome } from '../../../src/ui/studio/stage/speech.ts';

const character: Character = {
  id: 'gordon-gekko',
  name: 'Gordon Gekko',
  film: 'Wall Street',
  year: '1987',
  aliases: ['gordon gekko', 'gekko'],
  riskyAliases: [],
  enabled: true,
  quotes: [{ id: 'q1', text: '[quote]', sourceUrl: 'https://example.org', fits: [] }],
};
const rainbow: EffectReaction = {
  id: 'rainbow',
  kind: 'effect',
  effect: 'rainbow',
  title: 'Rainbow',
  gesture: null,
  phrases: ['buy high sell low'],
  sound: null,
  layout: 'full',
  durationMs: 5000,
  enabled: true,
  origin: 'pack',
};
const library = {
  characters: [character],
  reactions: [{ ...newMeme('stonks', 'Stonks'), phrases: ['to the moon'] }, rainbow],
  pack: { requestPhrases: ['what would x say'] },
};
const says = (sentence: string) => outcome(intentOf(sentence, library, 700), library);

describe('speech test', () => {
  it('names what the sentence would show', () => {
    expect(says('What would Gordon Gekko say right now?')).toBe('Shows a quote by Gordon Gekko.');
    expect(says('This one goes to the moon')).toBe('Shows "Stonks".');
    expect(says('Buy high, sell low')).toBe('Shows "Rainbow".');
  });

  it('explains when nothing would happen', () => {
    expect(says('Gordon Gekko wears braces')).toMatch(/^Nothing happens\./);
  });
});
