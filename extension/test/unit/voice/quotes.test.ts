import { expect, test } from 'vitest';
import { pickQuote } from '../../../src/voice/quotes.ts';
import { character, quote } from './fixture.ts';

const p = character('x', 'X', [], [], [quote('a', ['budget', 'tax cuts']), quote('b', ['delay', 'waiting']), quote('c', ['digital'])]);

test('topic words in the context decide, also inflected', () => {
  expect(pickQuote(p, 'the project is delayed again', []).id).toBe('b');
  expect(pickQuote(p, 'we talk about budgets, what would x say', []).id).toBe('a');
});

test('more matching topics win', () => {
  const q = character('y', 'Y', [], [], [quote('one', ['money']), quote('two', ['money', 'time'])]);
  expect(pickQuote(q, 'time is money', []).id).toBe('two');
});

test('a topic of several words needs all of them', () => {
  expect(pickQuote(p, 'he cuts the digital cake', []).id).toBe('c');
  expect(pickQuote(p, 'a cut in digital taxes', ['b']).id).toBe('a');
});

test('never the same quote twice in a row, even when it fits best', () => {
  expect(pickQuote(p, 'budget', ['a']).id).not.toBe('a');
});

test('quotes of other characters in between do not lift that rule', () => {
  expect(pickQuote(p, 'budget', ['a', 'other-1']).id).not.toBe('a');
});

test('without a topic the least recently used comes next, unused first', () => {
  expect(pickQuote(p, '', []).id).toBe('a');
  expect(pickQuote(p, '', ['a']).id).toBe('b');
  expect(pickQuote(p, '', ['a', 'b', 'c']).id).toBe('a');
  expect(pickQuote(p, '', ['b', 'c', 'a']).id).toBe('b');
});

test('a single quote may repeat', () => {
  const only = character('z', 'Z', [], [], [quote('solo')]);
  expect(pickQuote(only, '', ['solo']).id).toBe('solo');
});

test('a character without quotes is a caller mistake', () => {
  expect(() => pickQuote(character('n', 'N', [], [], []), '', [])).toThrow(/no quotes/);
});
