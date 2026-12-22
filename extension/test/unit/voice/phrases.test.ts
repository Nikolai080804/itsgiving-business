import { describe, expect, test } from 'vitest';
import { normalize } from '../../../src/voice/normalize.ts';
import { compilePhrase, compileRequest, findPhrase, findRequests } from '../../../src/voice/phrases.ts';

const words = (s: string) => normalize(s).split(' ').filter(Boolean);
const slots = (phrase: string, said: string) => findRequests(words(said), compileRequest(phrase)).map((h) => h.slot);
const hears = (phrase: string, said: string) => findPhrase(words(said), compilePhrase(phrase)) !== null;

describe('request phrases', () => {
  test.each([
    ['what would x say', 'what would christian lindner say'],
    ['what would x say', 'so, what would Christian Lindner say right now?'],
    ['what would x say', 'what does christian lindner say'],
    ['what would x say', 'what will christian lindner say'],
    ['what would x say', "what'd christian lindner say"],
    ['what would x say', 'what wood christian lindner say'],
    ['what would x say', 'what would christian lindner have said'],
    ['what would x say', 'um what would uh christian lindner you know say'],
    ['what would x say', 'what the hell would christian lindner say'],
    ['what would x say', 'I wonder what christian lindner would say'],
    ['how would x put it', 'how would christian lindner put it'],
    ['how would x put it', 'how would christian lindner put this'],
    ['in the words of x', 'in the words of christian lindner'],
    ['in the words of x', 'in the word of christian lindner'],
    ['in the words of x', 'in words of christian lindner'],
    ['as x once said', 'as christian lindner once said'],
    ['As X once said', 'as christian lindner ones said'],
  ])('%s: %s', (phrase, said) => {
    const found = slots(phrase, said);
    expect(found.length).toBeGreaterThan(0);
    expect(found.at(-1)).toMatch(/christian lindner/);
  });

  test('the slot holds only the name when the sentence is clean', () => {
    expect(slots('what would x say', 'so what would christian lindner say right now')).toEqual(['christian lindner']);
  });

  test.each([
    ['what would x say', 'christian lindner said something about that'],
    ['what would x say', 'would christian lindner say that'],
    ['what would x say', 'what did christian lindner say yesterday'],
    ['what would x say', 'what would say'],
    ['what would x say', 'what would christian lindner'],
    ['what would x say', 'what would we do if the whole thing falls apart and then christian lindner says no'],
    ['in the words of x', 'in other words christian lindner'],
    ['in the words of x', 'I remember the words of christian lindner'],
    ['how would x put it', 'I like how christian lindner put it'],
    ['as x once said', 'as christian lindner said yesterday'],
    ['as x once said', 'christian lindner once said'],
  ])('%s does not hear: %s', (phrase, said) => {
    expect(slots(phrase, said)).toEqual([]);
  });

  test('finds every request in order', () => {
    expect(slots('what would x say', 'what would merkel say or what would scholz say')).toEqual(['merkel', 'scholz']);
  });

  test('a phrase without a placeholder or without words around it is ignored', () => {
    expect(compileRequest('what would he say')).toEqual([]);
    expect(compileRequest('x')).toEqual([]);
  });
});

describe('meme phrases', () => {
  test.each([
    ['breaking news', 'ok breaking news everybody'],
    ['stonks', 'Stonks!'],
    ["it's giving", 'it’s giving quarterly report'],
    ['this could have been an email', "this could've been an e-mail"],
    ['this could have been an email', 'this meeting could have been an email'],
    ['this could have been an email', 'that could have been an email'],
    ['this could have been an email', 'this could have been a email'],
    ['this could have been an email', 'this could of been an email'],
    ['move the needle', 'does it move the needles'],
    ['give me five minutes', 'give me 5 minutes'],
  ])('%s: %s', (phrase, said) => {
    expect(hears(phrase, said)).toBe(true);
  });

  test.each([
    ['breaking news', 'breaking new ground'],
    ['breaking news', 'the news is breaking'],
    ['stonks', 'stocks'],
    ['pivot', 'pivotal'],
    ['this is fine', 'the budget is fine'],
    ['this is fine', 'this is not fine'],
    ['this is fine', 'this is mine'],
    ["it's giving", 'it is living'],
    ['this could have been an email', 'this could have been an accident'],
    ['give me five minutes', 'give me four minutes'],
    ['circle back', 'circle'],
  ])('%s does not hear: %s', (phrase, said) => {
    expect(hears(phrase, said)).toBe(false);
  });

  test('reports the last place it was said', () => {
    expect(findPhrase(words('pivot then we pivot again'), compilePhrase('pivot'))).toEqual({ start: 3, end: 4 });
  });

  test('an empty phrase never matches', () => {
    expect(hears('', 'anything')).toBe(false);
    expect(hears('...', 'anything')).toBe(false);
  });
});
