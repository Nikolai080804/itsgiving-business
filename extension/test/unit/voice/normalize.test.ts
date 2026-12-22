import { describe, expect, test } from 'vitest';
import { normalize, spellings, stem, tokenize } from '../../../src/voice/normalize.ts';

describe('normalize', () => {
  test.each([
    ['  So, What would   Christian Lindner say?! ', 'so what would christian lindner say'],
    ['low-hanging fruit', 'low hanging fruit'],
    ['Café Émile', 'cafe emile'],
    ['Straße', 'strasse'],
    ['R&D', 'r and d'],
    ['an e-mail', 'an email'],
  ])('cleans case, punctuation and accents: %s', (raw, clean) => {
    expect(normalize(raw)).toBe(clean);
  });

  test('all apostrophes give the same words', () => {
    for (const s of ["it's done", 'it’s done', 'itʼs done', 'its done']) expect(normalize(s)).toBe('it is done');
    expect(normalize("this could've been")).toBe('this could have been');
    expect(normalize("what'd Merkel say")).toBe('what would merkel say');
    expect(normalize("we're done, I can't")).toBe('we are done i can not');
  });

  test('possessives lose their s', () => {
    expect(normalize("Lindner's words")).toBe('lindner words');
  });

  test.each([
    ['five minutes', '5 minutes'],
    ['twenty five people', '25 people'],
    ['one hundred percent', '100 percent'],
    ['100%', '100 percent'],
    ['two hundred and fifty', '250'],
    ['1,000 users', '1000 users'],
    ['three thousand', '3000'],
    ['24/7', '24 7'],
    ['twenty four seven', '24 7'],
  ])('numbers as words and digits agree: %s', (raw, clean) => {
    expect(normalize(raw)).toBe(clean);
  });

  test('drops fillers', () => {
    expect(normalize('um what would uh you know Merkel say, ähm')).toBe('what would merkel say');
  });

  test('empty and silent input gives an empty string', () => {
    expect(normalize('')).toBe('');
    expect(normalize(' ... uh ')).toBe('');
  });
});

describe('tokenize', () => {
  test('keeps the raw wording for each word', () => {
    const t = tokenize('We are pivoting to AI, twenty five times');
    expect(t.map((x) => x.word)).toEqual(['we', 'are', 'pivoting', 'to', 'ai', '25', 'times']);
    expect(t.map((x) => x.raw).join(' ')).toBe('We are pivoting to AI, twenty five times');
  });

  test('marks fillers instead of losing them', () => {
    expect(tokenize('you know nothing').map((x) => x.filler)).toEqual([true, true, false]);
  });
});

describe('spellings', () => {
  test('umlauts match with and without the extra e', () => {
    expect(spellings('özdemir')).toEqual(expect.arrayContaining(['ozdemir', 'oezdemir']));
    expect(spellings('oezdemir')).toEqual(expect.arrayContaining(['ozdemir', 'oezdemir']));
  });
});

describe('stem', () => {
  test.each([
    ['leveraging', 'leverage'],
    ['leveraged', 'leverages'],
    ['synergies', 'synergy'],
    ['taxes', 'tax'],
    ['planning', 'plan'],
    ['delays', 'delayed'],
    ['circling', 'circle'],
    ['kpis', 'kpi'],
    ['processes', 'process'],
  ])('%s and %s share a stem', (a, b) => {
    expect(stem(a)).toBe(stem(b));
  });

  test.each([
    ['news', 'new'],
    ['thing', 'th'],
    ['business', 'busines'],
    ['speed', 'spe'],
  ])('%s is not cut down to %s', (a, b) => {
    expect(stem(a)).not.toBe(b);
  });
});
