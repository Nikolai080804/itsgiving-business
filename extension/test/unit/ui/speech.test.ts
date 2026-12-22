import { describe, expect, it } from 'vitest';
import type { EffectReaction, Person } from '../../../src/core/types.ts';
import { newMeme } from '../../../src/ui/studio/memes/draft.ts';
import { intentOf, outcome } from '../../../src/ui/studio/stage/speech.ts';

const person: Person = {
  id: 'peter-drucker',
  name: 'Peter Drucker',
  role: 'Management thinker',
  portrait: { store: 'pack', key: 'peter-drucker.jpg' },
  credit: { author: 'a', license: 'b' },
  aliases: ['peter drucker', 'drucker'],
  riskyAliases: [],
  enabled: true,
  quotes: [{ id: 'q1', text: '[quote]', translated: false, year: '1967', occasion: '[occasion]', sourceUrl: 'https://example.org', fits: [] }],
};
const banner: EffectReaction = {
  id: 'breaking-news',
  kind: 'effect',
  effect: 'breaking-news',
  title: 'Breaking news',
  gesture: null,
  phrases: ['breaking news'],
  sound: null,
  layout: 'lower',
  durationMs: 5000,
  enabled: true,
  origin: 'pack',
};
const library = {
  people: [person],
  reactions: [{ ...newMeme('stonks', 'Stonks'), phrases: ['to the moon'] }, banner],
  pack: { requestPhrases: ['what would x say'] },
};
const says = (sentence: string) => outcome(intentOf(sentence, library, 700), library);

describe('speech test', () => {
  it('names what the sentence would show', () => {
    expect(says('What would Peter Drucker say right now?')).toBe('Shows a quote by Peter Drucker.');
    expect(says('This one goes to the moon')).toBe('Shows "Stonks".');
    expect(says('Breaking news the deck is done')).toMatch(/^Shows the breaking news banner with ".+"\.$/);
  });

  it('explains when nothing would happen', () => {
    expect(says('Peter Drucker wrote many books')).toMatch(/^Nothing happens\./);
  });
});
