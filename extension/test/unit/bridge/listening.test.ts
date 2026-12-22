import { beforeEach, describe, expect, it } from 'vitest';
import { Listening, type Mic } from '../../../src/bridge/listening.ts';
import type { BridgeCommand, BridgeMessage, VoiceStatus } from '../../../src/shared/protocol.ts';
import type { RecognizerOptions } from '../../../src/voice/recognizer.ts';

const LISTEN: Extract<BridgeCommand, { b: 'listen' }> = { b: 'listen', lang: 'en-US', engine: 'device', hints: [] };
const processing = { echoCancellation: true, noiseSuppression: false, autoGainControl: true };
const OPEN: Mic = { deviceId: 'headset', open: true, button: 'open', processing };
const MUTED: Mic = { ...OPEN, button: 'muted' };
const settle = () => new Promise((resolve) => setTimeout(resolve));

class FakeTrack extends EventTarget {
  stopped = false;
  constructor(readonly from: string) {
    super();
  }
  stop(): void {
    this.stopped = true;
  }
}

let sent: BridgeMessage[];
let page: EventTarget;
let hasPack: boolean;
let installs: string[];
let asked: number;
let answer: boolean;
let refuse: boolean;
let tracks: FakeTrack[];
let made: { stopped: boolean; options: RecognizerOptions }[];
let listening: Listening;

const states = () => sent.flatMap((m) => (m.b === 'voice-status' ? [m.status.state] : []));
const click = async () => {
  page.dispatchEvent(new Event('mousedown'));
  page.dispatchEvent(new Event('pointerup'));
  await settle();
};
const open = () => tracks.filter((one) => !one.stopped).map((one) => one.from);

beforeEach(() => {
  sent = [];
  made = [];
  installs = [];
  asked = 0;
  tracks = [];
  hasPack = true;
  answer = true;
  refuse = false;
  page = new EventTarget();
  listening = new Listening((message) => sent.push(message), page, {
    make: (options) => {
      const one = { stopped: false, options };
      made.push(one);
      const status = (): VoiceStatus => (hasPack ? { state: 'listening', where: 'device' } : { state: 'needs-language-pack' });
      return { start: () => options.onStatus(status()), stop: () => void (one.stopped = true) };
    },
    packMissing: async () => {
      asked += 1;
      return !hasPack;
    },
    install: async (lang) => {
      installs.push(lang);
      hasPack = answer;
      return answer;
    },
    capture: async (deviceId, wishes) => {
      expect(wishes).toEqual(processing);
      if (refuse) throw new DOMException('no', 'NotAllowedError');
      const track = new FakeTrack(deviceId);
      tracks.push(track);
      return track as unknown as MediaStreamTrack;
    },
  });
});

describe('the microphone of the call', () => {
  it('opens no mic while the call has none', async () => {
    listening.listen(LISTEN);
    await settle();
    expect(tracks).toEqual([]);
    expect(states()).toEqual(['muted']);
  });

  it('listens to the mic the call uses', async () => {
    listening.setMic(OPEN);
    listening.listen(LISTEN);
    await settle();
    expect(states()).toEqual(['listening']);
    expect(made[0]!.options.track).toBe(tracks[0]);
    listening.setMic({ ...OPEN, deviceId: 'laptop' });
    await settle();
    expect(open()).toEqual(['laptop']);
    expect(made[0]!.stopped).toBe(true);
  });

  it('closes the mic when the user mutes, and says so once', async () => {
    listening.setMic(OPEN);
    listening.listen(LISTEN);
    await settle();
    for (let i = 0; i < 3; i++) listening.setMic(MUTED);
    expect(open()).toEqual([]);
    expect(made[0]!.stopped).toBe(true);
    made[0]!.options.onText('said while muted', true);
    expect(sent.some((m) => m.b === 'heard')).toBe(false);
    listening.setMic(OPEN);
    await settle();
    expect(states()).toEqual(['listening', 'muted', 'listening']);
  });

  it.each<[string, Partial<Mic>, string]>([
    ['its track is off', { open: false }, 'muted'],
    ['its button says muted', { button: 'muted' }, 'muted'],
    ['the call has let go of it', { deviceId: null }, 'muted'],
    ['nobody can tell whether the user is muted', { button: null }, 'no-mute-button'],
  ])('is left alone when %s', async (_, change, state) => {
    listening.setMic({ ...OPEN, ...change });
    listening.listen(LISTEN);
    await settle();
    expect(tracks).toEqual([]);
    expect(states()).toEqual([state]);
  });

  it('is closed when the mute button disappears', async () => {
    listening.setMic(OPEN);
    listening.listen(LISTEN);
    await settle();
    listening.setMic({ ...OPEN, button: null });
    expect(open()).toEqual([]);
    expect(states()).toEqual(['listening', 'no-mute-button']);
  });

  it('does not keep a mic that arrives after muting', async () => {
    listening.setMic(OPEN);
    listening.listen(LISTEN);
    listening.setMic(MUTED);
    await settle();
    expect(open()).toEqual([]);
    expect(made).toEqual([]);
  });

  it('opens the mic again when it was unplugged and the call goes on', async () => {
    listening.setMic(OPEN);
    listening.listen(LISTEN);
    await settle();
    tracks[0]!.dispatchEvent(new Event('ended'));
    await settle();
    expect(tracks).toHaveLength(2);
  });

  it('names the reason when the site may not use the mic', async () => {
    refuse = true;
    listening.setMic(OPEN);
    listening.listen(LISTEN);
    await settle();
    expect(states()).toEqual(['blocked']);
  });
});

describe('getting the language pack', () => {
  beforeEach(async () => {
    hasPack = false;
    listening.setMic(OPEN);
  });

  it('fetches a missing pack at the next click and then listens', async () => {
    listening.listen(LISTEN);
    await settle();
    expect(states()).toEqual(['needs-language-pack']);
    await click();
    expect(installs).toEqual(['en-US']);
    expect(states()).toEqual(['needs-language-pack', 'installing', 'listening']);
    await click();
    expect(installs).toHaveLength(1);
  });

  it('gives up after three clicks that led nowhere', async () => {
    answer = false;
    listening.listen(LISTEN);
    await settle();
    for (let i = 0; i < 5; i++) await click();
    expect(installs).toHaveLength(3);
    expect(sent.at(-1)).toMatchObject({ status: { state: 'blocked', reason: expect.stringContaining('speech pack') } });
    answer = true;
    listening.quiet();
    listening.listen(LISTEN);
    await settle();
    await click();
    expect(states().at(-1)).toBe('listening');
  });

  it('is offered while the user is muted, and listens only once they are not', async () => {
    listening.setMic(MUTED);
    listening.listen(LISTEN);
    await settle();
    expect(states()).toEqual(['muted', 'needs-language-pack']);
    listening.setMic(MUTED);
    await click();
    expect(states()).toEqual(['muted', 'needs-language-pack', 'installing', 'muted']);
    expect(tracks).toEqual([]);
    listening.setMic(OPEN);
    await settle();
    expect(states().at(-1)).toBe('listening');
  });

  it('is not offered where we never listen, nor for the online recogniser', async () => {
    listening.setMic({ ...OPEN, button: null });
    listening.listen(LISTEN);
    await settle();
    await click();
    expect(states()).toEqual(['no-mute-button']);
    listening.setMic(MUTED);
    listening.listen({ ...LISTEN, engine: 'cloud' });
    await settle();
    expect(asked).toBe(1);
    await click();
    expect(installs).toEqual([]);
  });

  it('leaves clicks alone once speech is off', async () => {
    listening.listen(LISTEN);
    await settle();
    listening.quiet();
    await click();
    expect(installs).toEqual([]);
    expect(states().at(-1)).toBe('off');
  });

  it('does not start again when speech was switched off during the download', async () => {
    listening.listen(LISTEN);
    await settle();
    page.dispatchEvent(new Event('mousedown'));
    listening.quiet();
    await settle();
    expect(states().at(-1)).toBe('off');
    expect(made).toHaveLength(1);
  });
});

it('passes on what was heard, but nothing from a recogniser that was replaced', async () => {
  listening.setMic(OPEN);
  listening.listen(LISTEN);
  await settle();
  listening.listen({ ...LISTEN, hints: ['Lindner'] });
  await settle();
  made[0]!.options.onText('old', true);
  made[1]!.options.onText('hello', true);
  expect(sent.filter((m) => m.b === 'heard')).toEqual([{ b: 'heard', text: 'hello', final: true }]);
});
