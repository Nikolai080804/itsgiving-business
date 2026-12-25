/** The normal build has no speech. Settings from an earlier version can still say voice: true. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BridgeCommand, BridgeMessage } from '../../src/shared/protocol.ts';
import type { Reaction } from '../../src/core/types.ts';
import { DEFAULT_SETTINGS } from '../../src/shared/settings.ts';

vi.mock('../../src/shared/features.ts', async (original) => {
  const real = await original<typeof import('../../src/shared/features.ts')>();
  return { ...real, SPEECH: false };
});

const { offered } = await import('../../src/shared/features.ts');
const { Listening } = await import('../../src/bridge/listening.ts');
const { Ears } = await import('../../src/engine/ears.ts');
const { EMPTY_PACK } = await import('../../src/engine/source.ts');
const { mergeLibrary } = await import('../../src/core/merge.ts');
const { loadSettings, saveSettings } = await import('../../src/shared/store.ts');
const { cue, howToFire, matches } = await import('../../src/ui/lib/describe.ts');

const open = { deviceId: 'mic', open: true, button: 'open' as const, processing: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } };

describe('while speech is on hold', () => {
  let stored: Record<string, unknown>;
  beforeEach(() => {
    stored = { settings: { voice: true, sounds: true, volume: 0.3 } };
    vi.stubGlobal('chrome', { storage: { local: { get: async (key: string) => ({ [key]: stored[key] }), set: async (more: object) => void Object.assign(stored, more) } } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('never starts a recogniser, not even when it is told to listen', async () => {
    const parts = { make: vi.fn(), packMissing: vi.fn(async () => true), install: vi.fn(async () => true), capture: vi.fn() };
    const said: BridgeMessage[] = [];
    const page = new EventTarget();
    const listening = new Listening((message) => said.push(message), page, parts);
    listening.setMic(open);
    listening.listen({ b: 'listen', lang: 'en-US', engine: 'device', hints: [] });
    listening.setMic({ ...open, deviceId: 'other' });
    page.dispatchEvent(new Event('mousedown'));
    await new Promise((done) => setTimeout(done, 5));
    for (const part of Object.values(parts)) expect(part).not.toHaveBeenCalled();
    expect(listening.wanted).toBe(false);
    expect(said).toEqual([{ b: 'voice-status', status: { state: 'off' } }]);
  });

  it('reads stored settings that say voice: true as off', async () => {
    expect(await loadSettings()).toMatchObject({ voice: false, sounds: true, volume: 0.3 });
  });

  it('keeps what is stored for the day speech comes back', async () => {
    expect(await saveSettings({ volume: 0.5 })).toMatchObject({ voice: false, volume: 0.5 });
    expect(stored.settings).toMatchObject({ voice: true, volume: 0.5 });
  });

  it('has an engine that asks nobody to listen and acts on nothing that was heard', () => {
    const settings = { ...DEFAULT_SETTINGS, voice: true };
    const ears = new Ears(settings);
    const sent: BridgeCommand[] = [];
    ears.configure(settings, mergeLibrary(EMPTY_PACK, {}, [], [], []), EMPTY_PACK);
    ears.connect((command) => sent.push(command));
    ears.setLive(true);
    ears.hear({ b: 'heard', text: 'movie quote', final: true }, 0);
    expect(sent).toEqual([{ b: 'quiet' }]);
    expect([ears.lastHeard, ears.tick(5000)]).toEqual(['', null]);
  });

  it('mentions no phrases when it says how a meme is fired', () => {
    const meme = { gesture: null, phrases: ['to the moon'] };
    expect([cue(meme), howToFire(meme), howToFire({ ...meme, gesture: 'thumb_up' })]).toEqual(['By click', 'By click', 'Thumb up']);
    const full = { ...meme, id: 'm', kind: 'effect', title: 'Stonks', effect: 'party', sound: null, layout: 'full', durationMs: 1, enabled: true, origin: 'pack' } as Reaction;
    expect(matches(full, 'moon')).toBe(false);
  });
});

it('leaves the movie quote out of the pack a normal build offers', () => {
  const reactions = [{ id: 'quote', kind: 'effect', effect: 'film' }, { id: 'party', kind: 'effect', effect: 'party' }] as Reaction[];
  const ids = (speech: boolean) => offered({ ...EMPTY_PACK, reactions }, speech).reactions.map((one) => one.id);
  expect([ids(false), ids(true)]).toEqual([['party'], ['quote', 'party']]);
});
