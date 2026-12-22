import { describe, expect, it } from 'vitest';
import type { MemeReaction } from '../../../src/core/types.ts';
import { isEdited, overrideFor, withOverride } from '../../../src/ui/lib/overrides.ts';

const stonks: MemeReaction = {
  id: 'stonks',
  kind: 'meme',
  title: 'Stonks',
  media: { store: 'pack', key: 'stonks.png' },
  captions: ['REVENUE UP 4 EUROS'],
  gesture: 'thumb_up',
  phrases: ['to the moon'],
  sound: { store: 'pack', key: 'cash-register.mp3' },
  layout: 'side',
  durationMs: 3500,
  enabled: true,
  origin: 'pack',
};

describe('changes to a shipped meme', () => {
  it('stores nothing when nothing changed', () => {
    expect(overrideFor(stonks, structuredClone(stonks))).toBeNull();
    expect(overrideFor(stonks, { ...stonks, sound: { key: 'cash-register.mp3', store: 'pack' } })).toBeNull();
  });

  it('stores only the fields that changed', () => {
    expect(overrideFor(stonks, { ...stonks, gesture: null, durationMs: 5000 })).toEqual({ gesture: null, durationMs: 5000 });
    expect(overrideFor(stonks, { ...stonks, captions: [] })).toEqual({ captions: [] });
    expect(overrideFor(stonks, { ...stonks, sound: null, enabled: false })).toEqual({ sound: null, enabled: false });
  });

  it('forgets a field that is back to the original', () => {
    const changed = overrideFor(stonks, { ...stonks, layout: 'full', enabled: false });
    expect(overrideFor(stonks, { ...stonks, ...changed, layout: 'side' } as MemeReaction)).toEqual({ enabled: false });
  });

  it('calls a meme changed when more than its switch differs', () => {
    const all = { stonks: { enabled: false }, drake: { enabled: true, gesture: null } };
    expect([isEdited(all, 'stonks'), isEdited(all, 'drake'), isEdited(all, 'fine'), isEdited(all, 'toString')]).toEqual([false, true, false, false]);
  });

  it('removes the entry when a meme is back to the original', () => {
    const all = { stonks: { enabled: false }, drake: { gesture: null } };
    expect(withOverride(all, 'stonks', null)).toEqual({ drake: { gesture: null } });
    expect(withOverride(all, 'stonks', { layout: 'full' })).toEqual({ stonks: { layout: 'full' }, drake: { gesture: null } });
    expect(all.stonks).toEqual({ enabled: false });
  });
});
