import { describe, expect, it } from 'vitest';
import { cue, howToFire, matches, percent, seconds } from '../../../src/ui/lib/describe.ts';
import { newMeme } from '../../../src/ui/studio/memes/draft.ts';

const meme = { ...newMeme('m', 'Stonks'), gesture: 'thumb_up', phrases: ['to the moon', 'stonks'], captions: ['REVENUE UP 4 EUROS'] };

describe('how a meme is fired, in words', () => {
  it('names gesture and first phrase', () => {
    expect(howToFire(meme)).toBe('Thumb up or say "to the moon"');
    expect(howToFire({ ...meme, phrases: [] })).toBe('Thumb up');
    expect(cue(meme)).toBe('Thumb up');
    expect(cue({ gesture: null, phrases: ['buy high sell low'] })).toBe('"buy high sell low"');
    expect(cue({ gesture: null, phrases: [] })).toBe('Click only');
    expect(howToFire({ ...meme, gesture: null })).toBe('Say "to the moon"');
    expect(howToFire({ gesture: 'gone_from_a_later_version', phrases: [] })).toBe('Only by click or at random');
  });
});

describe('search', () => {
  it('looks at title, gesture, phrases and captions, every word must be there', () => {
    for (const search of ['', 'ston', 'thumb up', 'MOON', 'euros revenue']) expect(matches(meme, search), search).toBe(true);
    expect(matches(meme, 'moon landing')).toBe(false);
  });
});

it('writes numbers the short way', () => {
  expect([seconds(3500), seconds(4000), percent(0.6)]).toEqual(['3.5 s', '4 s', '60 %']);
});
