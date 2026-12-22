import { describe, expect, it } from 'vitest';
import { mergeLibrary } from '../../../src/core/merge.ts';
import { Picker, seededRandom } from '../../../src/core/picker.ts';
import { character, effect, meme, pack } from './helpers.ts';

const stonks = meme('stonks', { gesture: 'thumbs_up', sound: { store: 'user', key: 'sound-1' } });
const rain = effect('rain', { gesture: 'thumbs_up' });
const mine = meme('meme-1', { gesture: 'thumbs_up', origin: 'user' });
const shipped = pack({ reactions: [stonks, rain], characters: [character('gordon-gekko', 'Gordon Gekko'), character('yoda', 'Yoda')] });
const ids = (list: { id: string }[] | undefined) => list?.map((item) => item.id);

describe('mergeLibrary', () => {
  it('lets pack and user memes share a gesture', () => {
    expect(ids(mergeLibrary(shipped, {}, [mine], [], []).byGesture.get('thumbs_up'))).toEqual(['stonks', 'rain', 'meme-1']);
  });

  it('leaves the gesture to the user meme once the pack ones are off or moved', () => {
    const { byGesture, reactions } = mergeLibrary(shipped, { stonks: { enabled: false }, rain: { gesture: 'heart' } }, [mine], [], []);
    expect(ids(byGesture.get('thumbs_up'))).toEqual(['meme-1']);
    expect(ids(byGesture.get('heart'))).toEqual(['rain']);
    expect(ids(reactions)).toEqual(['stonks', 'rain', 'meme-1']);
  });

  it('applies overrides without changing the pack', () => {
    const { reactions } = mergeLibrary(shipped, { stonks: { captions: ['new'], phrases: ['to the moon'], gesture: null, sound: null } }, [], [], []);
    expect(reactions[0]).toMatchObject({ captions: ['new'], phrases: ['to the moon'], gesture: null, sound: null });
    expect(stonks.captions).toEqual([]);
  });

  it('keeps a user sound only while the user has it', () => {
    const sound = { id: 'sound-1', title: 'Boo', media: { store: 'user' as const, key: 'sound-1' }, durationMs: 100, origin: 'user' as const };
    expect(mergeLibrary(shipped, {}, [], [sound], []).reactions[0]?.sound).toEqual({ store: 'user', key: 'sound-1' });
    expect(mergeLibrary(shipped, {}, [], [], []).reactions[0]?.sound).toBeNull();
  });

  it('switches muted characters off and leaves the others', () => {
    expect(mergeLibrary(shipped, {}, [], [], ['gordon-gekko']).characters.map((one) => one.enabled)).toEqual([false, true]);
    expect(shipped.characters[0]?.enabled).toBe(true);
  });
});

describe('Picker', () => {
  it('never repeats a caption', () => {
    const picker = new Picker(seededRandom(7));
    const shown = Array.from({ length: 50 }, () => picker.caption('stonks', ['a', 'b', 'c']));
    expect(shown.every((caption, i) => caption !== shown[i - 1])).toBe(true);
    expect(new Set(shown).size).toBe(3);
  });

  it('copes with one caption and with none', () => {
    const picker = new Picker();
    expect([picker.caption('x', ['only']), picker.caption('x', ['only'])]).toEqual(['only', 'only']);
    expect(picker.caption('y', [])).toBe('');
    expect(picker.any([])).toBeNull();
    expect(picker.turn('fist', [])).toBeNull();
  });

  it('takes turns on one gesture, also after one of them is gone', () => {
    const picker = new Picker();
    const next = (list: Parameters<Picker['turn']>[1]) => picker.turn('thumbs_up', list)?.id;
    expect([next([stonks, rain]), next([stonks, rain]), next([stonks, rain])]).toEqual(['stonks', 'rain', 'stonks']);
    expect(next([rain, mine])).toBe('rain');
  });

  it('never quotes the same character twice in a row', () => {
    const picker = new Picker(seededRandom(3));
    const shown = Array.from({ length: 50 }, () => picker.character(shipped.characters)?.id);
    expect(shown.every((id, i) => id !== shown[i - 1])).toBe(true);
    expect(new Set(shown).size).toBe(2);
    expect(picker.character([])).toBeNull();
  });

  it('repeats itself with the same seed', () => {
    const run = () => {
      const random = seededRandom(42);
      return [random(), random(), random()];
    };
    expect(run()).toEqual(run());
    expect(run().every((n) => n >= 0 && n < 1)).toBe(true);
  });
});
