import type { EffectReaction, MemeReaction, Person, Quote } from '../../../src/core/types.ts';

export function quote(id: string, fits: string[] = []): Quote {
  return { id, text: `Text of ${id}`, translated: true, year: '2017', occasion: 'Interview', sourceUrl: 'https://example.org', fits };
}

export function person(id: string, name: string, aliases: string[], riskyAliases: string[] = [], quotes = [quote(`${id}-1`)]): Person {
  return {
    id,
    name,
    role: 'Test role',
    portrait: { store: 'pack', key: `${id}.png` },
    credit: { author: 'Test', license: 'CC0' },
    aliases,
    riskyAliases,
    quotes,
    enabled: true,
  };
}

/** Deliberately few aliases: the tests must hit the fuzzy matcher, not a list of misspellings. */
export const PEOPLE: Person[] = [
  person('lindner', 'Christian Lindner', ['christian lindner', 'lindner']),
  person('merkel', 'Angela Merkel', ['angela merkel', 'merkel']),
  person('draghi', 'Mario Draghi', ['mario draghi', 'draghi']),
  person('lagarde', 'Christine Lagarde', ['christine lagarde', 'lagarde']),
  person('scholz', 'Olaf Scholz', ['olaf scholz', 'scholz']),
  person('habeck', 'Robert Habeck', ['robert habeck', 'habeck']),
  person('merz', 'Friedrich Merz', ['friedrich merz', 'merz']),
  person('trapattoni', 'Giovanni Trapattoni', ['giovanni trapattoni', 'trapattoni']),
  person('beckenbauer', 'Franz Beckenbauer', ['franz beckenbauer', 'beckenbauer']),
  person('schmidt', 'Helmut Schmidt', ['helmut schmidt', 'schmidt']),
  person('lagerfeld', 'Karl Lagerfeld', ['karl lagerfeld', 'lagerfeld']),
  person('buffett', 'Warren Buffett', ['warren buffett', 'buffett']),
  person('jobs', 'Steve Jobs', ['steve jobs'], ['jobs']),
  person('keynes', 'John Maynard Keynes', ['john maynard keynes', 'maynard keynes', 'keynes'], ['canes']),
  person('schumpeter', 'Joseph Schumpeter', ['joseph schumpeter', 'schumpeter']),
  person('oezdemir', 'Cem Özdemir', ['cem özdemir', 'özdemir']),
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

export function breakingNews(phrases = ['breaking news'], enabled = true): EffectReaction {
  return {
    kind: 'effect',
    effect: 'breaking-news',
    id: 'breaking-news',
    title: 'Breaking news',
    gesture: null,
    phrases,
    sound: null,
    layout: 'lower',
    durationMs: 6000,
    enabled,
    origin: 'pack',
  };
}
