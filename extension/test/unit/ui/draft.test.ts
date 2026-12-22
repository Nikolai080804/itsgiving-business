import { describe, expect, it } from 'vitest';
import { applyDraft, draftOf, isChanged, linesOf, newMeme, problemWith, riskyPhrases } from '../../../src/ui/studio/memes/draft.ts';

const meme = { ...newMeme('meme-1', 'Stonks'), captions: ['UP', 'DOWN'], phrases: ['to the moon'] };

describe('editing a meme', () => {
  it('comes back unchanged when nothing was typed', () => {
    const draft = draftOf(meme);
    expect(isChanged(meme, draft)).toBe(false);
    expect(applyDraft(meme, draft)).toEqual(meme);
  });

  it('cleans up lists: spaces, empty lines, doubles', () => {
    expect(linesOf('  one   two \n\none two\nthree', 80)).toEqual(['one two', 'three']);
    expect(linesOf('x\n'.repeat(3) + Array.from({ length: 20 }, (_, i) => i).join('\n'), 80)).toHaveLength(12);
  });

  it('writes phrases in lower case and leaves captions as typed', () => {
    const saved = applyDraft(meme, { ...draftOf(meme), phrases: 'To The Moon\nBuy Now', captions: 'Buy Now' });
    expect(saved.phrases).toEqual(['to the moon', 'buy now']);
    expect(saved.captions).toEqual(['Buy Now']);
  });

  it('notices a change', () => {
    expect(isChanged(meme, { ...draftOf(meme), layout: 'full' })).toBe(true);
    expect(isChanged(meme, { ...draftOf(meme), sound: { store: 'pack', key: 'a.mp3' } })).toBe(true);
  });

  it('needs a name, and points at phrases that are one word', () => {
    expect(problemWith({ ...draftOf(meme), title: '  ' })).toBe('Give it a name.');
    expect(problemWith(draftOf(meme))).toBeNull();
    expect(riskyPhrases({ ...draftOf(meme), phrases: 'okay\nthat is okay' })).toEqual(['okay']);
  });
});
