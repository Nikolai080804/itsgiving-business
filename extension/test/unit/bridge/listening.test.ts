import { beforeEach, describe, expect, it } from 'vitest';
import { Listening } from '../../../src/bridge/listening.ts';
import type { BridgeCommand, BridgeMessage, VoiceStatus } from '../../../src/shared/protocol.ts';
import type { RecognizerOptions } from '../../../src/voice/recognizer.ts';

const LISTEN: Extract<BridgeCommand, { b: 'listen' }> = { b: 'listen', lang: 'en-US', engine: 'device', hints: [] };
const settle = () => new Promise((resolve) => setTimeout(resolve));

let sent: BridgeMessage[];
let page: EventTarget;
let hasPack: boolean;
let installs: string[];
let answer: boolean;
let made: { stopped: boolean; options: RecognizerOptions }[];
let listening: Listening;

const states = () => sent.flatMap((m) => (m.b === 'voice-status' ? [m.status.state] : []));
const click = async () => {
  page.dispatchEvent(new Event('mousedown'));
  page.dispatchEvent(new Event('pointerup'));
  await settle();
};

beforeEach(() => {
  sent = [];
  made = [];
  installs = [];
  hasPack = false;
  answer = true;
  page = new EventTarget();
  listening = new Listening((message) => sent.push(message), page, {
    make: (options) => {
      const one = { stopped: false, options };
      made.push(one);
      const status = (): VoiceStatus => (hasPack ? { state: 'listening', where: 'device' } : { state: 'needs-language-pack' });
      return { start: () => options.onStatus(status()), stop: () => void (one.stopped = true) };
    },
    install: async (lang) => {
      installs.push(lang);
      hasPack = answer;
      return answer;
    },
  });
});

describe('getting the language pack', () => {
  it('starts at once when the pack is there', async () => {
    hasPack = true;
    listening.listen(LISTEN);
    await click();
    expect(states()).toEqual(['listening']);
    expect(installs).toEqual([]);
  });

  it('fetches a missing pack at the next click and then listens', async () => {
    listening.listen(LISTEN);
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
    for (let i = 0; i < 5; i++) await click();
    expect(installs).toHaveLength(3);
    expect(states().at(-1)).toBe('needs-language-pack');
  });

  it('leaves clicks alone once speech is off', async () => {
    listening.listen(LISTEN);
    listening.quiet();
    await click();
    expect(installs).toEqual([]);
    expect(states().at(-1)).toBe('off');
  });

  it('does not start again when speech was switched off during the download', async () => {
    listening.listen(LISTEN);
    page.dispatchEvent(new Event('mousedown'));
    listening.quiet();
    await settle();
    expect(states().at(-1)).toBe('off');
    expect(made).toHaveLength(1);
  });
});

it('passes on what was heard, but nothing from a recogniser that was replaced', () => {
  hasPack = true;
  listening.listen(LISTEN);
  listening.listen(LISTEN);
  made[0]!.options.onStatus({ state: 'unsupported' });
  made[1]!.options.onText('hello', true);
  expect(made[0]!.stopped).toBe(true);
  expect(states()).toEqual(['listening', 'listening']);
  expect(sent.at(-1)).toEqual({ b: 'heard', text: 'hello', final: true });
});
