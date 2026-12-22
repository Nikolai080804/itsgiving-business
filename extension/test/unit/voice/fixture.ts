import type { Character, MemeReaction, Quote } from '../../../src/core/types.ts';

export function quote(id: string, fits: string[] = []): Quote {
  return { id, text: `Text of ${id}`, sourceUrl: 'https://example.org', fits };
}

export function character(id: string, name: string, aliases: string[], riskyAliases: string[] = [], quotes = [quote(`${id}-1`)]): Character {
  return { id, name, film: 'Test film', year: '1999', aliases, riskyAliases, quotes, enabled: true };
}

/**
 * Test names, not the shipped pack: they are hard for a recogniser and close to ordinary words.
 * Deliberately few aliases: the tests must hit the fuzzy matcher, not a list of misspellings.
 */
export const CHARACTERS: Character[] = [
  character('lindner', 'Christian Lindner', ['christian lindner', 'lindner']),
  character('merkel', 'Angela Merkel', ['angela merkel', 'merkel']),
  character('draghi', 'Mario Draghi', ['mario draghi', 'draghi']),
  character('lagarde', 'Christine Lagarde', ['christine lagarde', 'lagarde']),
  character('scholz', 'Olaf Scholz', ['olaf scholz', 'scholz']),
  character('habeck', 'Robert Habeck', ['robert habeck', 'habeck']),
  character('merz', 'Friedrich Merz', ['friedrich merz', 'merz']),
  character('trapattoni', 'Giovanni Trapattoni', ['giovanni trapattoni', 'trapattoni']),
  character('beckenbauer', 'Franz Beckenbauer', ['franz beckenbauer', 'beckenbauer']),
  character('schmidt', 'Helmut Schmidt', ['helmut schmidt', 'schmidt']),
  character('lagerfeld', 'Karl Lagerfeld', ['karl lagerfeld', 'lagerfeld']),
  character('buffett', 'Warren Buffett', ['warren buffett', 'buffett']),
  character('jobs', 'Steve Jobs', ['steve jobs'], ['jobs']),
  character('keynes', 'John Maynard Keynes', ['john maynard keynes', 'maynard keynes', 'keynes'], ['canes']),
  character('schumpeter', 'Joseph Schumpeter', ['joseph schumpeter', 'schumpeter']),
  character('oezdemir', 'Cem Özdemir', ['cem özdemir', 'özdemir']),
];

export function meme(id: string, phrases: string[], enabled = true): MemeReaction {
  return {
    kind: 'meme',
    id,
    title: id,
    gesture: null,
    phrases,
    sound: null,
    layout: 'side',
    durationMs: 3000,
    enabled,
    origin: 'pack',
    media: { store: 'pack', key: `${id}.webp` },
    captions: [],
  };
}
