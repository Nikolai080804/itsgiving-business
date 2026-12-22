import { expect, test } from 'vitest';
import { toHeadline } from '../../../src/voice/headline.ts';

test('starts with a capital, keeps the wording, ends without punctuation', () => {
  expect(toHeadline('we are pivoting to AI.')).toBe('We are pivoting to AI');
  expect(toHeadline(', the budget is gone!')).toBe('The budget is gone');
});

test('removes fillers but keeps real words that look alike', () => {
  expect(toHeadline('um we are, uh, you know, out of money')).toBe('We are, out of money');
  expect(toHeadline('the hummer is sold')).toBe('The hummer is sold');
});

test('stays within 70 characters and cuts between words', () => {
  const h = toHeadline('the quarterly numbers are in and they are so good that nobody in this room can believe them at all');
  expect(h.length).toBeLessThanOrEqual(70);
  expect(h).toBe('The quarterly numbers are in and they are so good that nobody');
});

test('takes only the first sentence', () => {
  expect(toHeadline('We are pivoting to AI. Next point is the budget.')).toBe('We are pivoting to AI');
  expect(toHeadline('Revenue is up 1.5 percent.')).toBe('Revenue is up 1.5 percent');
});

test('one endless word is cut hard', () => {
  expect(toHeadline('a'.repeat(100))).toHaveLength(70);
});

test('nothing said gives an empty headline', () => {
  expect(toHeadline(' um ... ')).toBe('');
});
