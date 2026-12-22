import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { VoiceStatus } from '../../../src/shared/protocol.ts';
import { Recognizer, installLanguagePack, type RecognizerOptions, type SpeechRecognitionConstructor } from '../../../src/voice/recognizer.ts';

type Result = [text: string, final: boolean];

/** Behaves like Chrome: start() and abort() answer later, through events. */
class FakeRecognition {
  static made: FakeRecognition[] = [];
  static availability: () => Promise<string> = async () => 'available';
  static asked: unknown[] = [];
  static available(o: unknown): Promise<string> {
    FakeRecognition.asked.push(o);
    return FakeRecognition.availability();
  }
  static installing: () => Promise<boolean> = async () => true;
  static install(o: unknown): Promise<boolean> {
    FakeRecognition.asked.push(o);
    return FakeRecognition.installing();
  }

  lang = '';
  continuous = false;
  interimResults = false;
  processLocally = false;
  phrases: unknown[] = [];
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string; message: string }) => void) | null = null;
  onresult: ((e: { resultIndex: number; results: unknown }) => void) | null = null;
  started = 0;
  aborted = 0;
  stopped = 0;
  results: { isFinal: boolean; length: number; 0: { transcript: string } }[] = [];

  constructor() {
    FakeRecognition.made.push(this);
  }
  track: unknown;
  start(track?: unknown): void {
    this.track = track;
    this.started += 1;
  }
  abort(): void {
    this.aborted += 1;
  }
  stop(): void {
    this.stopped += 1;
  }

  /** Replaces the results from `from` on, like one result event does. */
  say(from: number, ...results: Result[]): void {
    this.results = [...this.results.slice(0, from), ...results.map(([transcript, isFinal]) => ({ isFinal, length: 1, 0: { transcript } }))];
    this.onresult?.({ resultIndex: from, results: this.results });
  }
  fail(error: string): void {
    this.onerror?.({ error, message: '' });
  }
}

class FakePhrase {
  constructor(readonly phrase: string, readonly boost = 1) {}
}

const MIC = { kind: 'audio' } as MediaStreamTrack;
const made = FakeRecognition.made;
const last = () => made.at(-1)!;
let texts: Result[];
let states: VoiceStatus[];

function recognizer(over: Partial<RecognizerOptions> = {}): Recognizer {
  return new Recognizer({
    lang: 'en-US',
    engine: 'cloud',
    track: MIC,
    hints: [],
    onText: (text, final) => texts.push([text, final]),
    onStatus: (s) => states.push(s),
    recognition: FakeRecognition as unknown as SpeechRecognitionConstructor,
    phrase: FakePhrase,
    ...over,
  });
}
/** Lets promises settle without moving the clock. */
const settle = () => vi.advanceTimersByTimeAsync(0);
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  made.length = 0;
  FakeRecognition.asked = [];
  FakeRecognition.availability = async () => 'available';
  FakeRecognition.installing = async () => true;
  texts = [];
  states = [];
});
afterEach(() => {
  vi.useRealTimers();
});

describe('starting', () => {
  test('cloud: listens without asking for local processing', async () => {
    recognizer().start();
    await settle();
    expect(FakeRecognition.asked).toEqual([]);
    expect(last()).toMatchObject({ lang: 'en-US', continuous: true, interimResults: true, processLocally: false, started: 1, track: MIC });
    last().onstart!();
    expect(states).toEqual([{ state: 'listening', where: 'cloud' }]);
  });

  test('device: checks the language pack first and stays on the device', async () => {
    recognizer({ engine: 'device', lang: 'de-DE' }).start();
    expect(made).toHaveLength(0);
    await settle();
    expect(FakeRecognition.asked).toEqual([{ langs: ['de-DE'], processLocally: true }]);
    expect(last()).toMatchObject({ processLocally: true, started: 1 });
    last().onstart!();
    expect(states).toEqual([{ state: 'listening', where: 'device' }]);
  });

  test.each(['downloadable', 'downloading'])('device, pack %s: says so and does not start', async (state) => {
    FakeRecognition.availability = async () => state;
    recognizer({ engine: 'device' }).start();
    await settle();
    expect(made).toHaveLength(0);
    expect(states).toEqual([{ state: 'needs-language-pack' }]);
  });

  test('device: can be started again once the pack is there', async () => {
    FakeRecognition.availability = async () => 'downloadable';
    const r = recognizer({ engine: 'device' });
    r.start();
    await settle();
    FakeRecognition.availability = async () => 'available';
    r.start();
    await settle();
    expect(last().started).toBe(1);
  });

  test('device never falls back to the cloud', async () => {
    const answers: (() => Promise<string>)[] = [async () => 'unavailable', async () => Promise.reject(new Error('no')), () => new Promise(() => {}), () => { throw new TypeError('langs'); }];
    for (const answer of answers) {
      FakeRecognition.availability = answer;
      states = [];
      recognizer({ engine: 'device' }).start();
      await pass(20000);
      expect(states).toEqual([{ state: 'unsupported' }]);
    }
    class Old {}
    states = [];
    recognizer({ engine: 'device', recognition: Old as unknown as SpeechRecognitionConstructor }).start();
    await settle();
    expect(states).toEqual([{ state: 'unsupported' }]);
    expect(made).toHaveLength(0);
  });

  test('a browser that ignores processLocally is unsupported on device', async () => {
    class NoLocal {
      static available = async () => 'available';
      static count = 0;
      start(): void {
        NoLocal.count += 1;
      }
      abort(): void {}
    }
    recognizer({ engine: 'device', recognition: NoLocal as unknown as SpeechRecognitionConstructor }).start();
    await settle();
    expect(NoLocal.count).toBe(0);
    expect(states).toEqual([{ state: 'unsupported' }]);
  });

  test('no speech recognition at all is unsupported', () => {
    recognizer({ recognition: null }).start();
    expect(states).toEqual([{ state: 'unsupported' }]);
  });

  test('a constructor that throws is unsupported', () => {
    class Broken {
      constructor() {
        throw new TypeError('Illegal constructor');
      }
    }
    recognizer({ recognition: Broken as unknown as SpeechRecognitionConstructor }).start();
    expect(states).toEqual([{ state: 'unsupported' }]);
  });

  test('starting twice opens one session', async () => {
    const r = recognizer();
    r.start();
    r.start();
    await settle();
    expect(made).toHaveLength(1);
  });
});

describe('results', () => {
  test('finals once each, the interim as one text', async () => {
    recognizer().start();
    last().say(0, ['what would', false]);
    last().say(0, ['what would', true], [' christian', false], [' lindner', false]);
    last().say(1, [' christian lindner say', true]);
    expect(texts).toEqual([['what would', false], ['what would', true], ['christian lindner', false], ['christian lindner say', true]]);
  });

  test('an unchanged interim is not repeated, a retracted one is reported as empty', async () => {
    recognizer().start();
    last().say(0, ['hm', false]);
    last().say(0, ['hm', false]);
    last().say(0);
    expect(texts).toEqual([['hm', false], ['', false]]);
  });

  test('an interim left over when the session ends becomes final', async () => {
    recognizer().start();
    last().say(0, ['what would merkel say', false]);
    last().onend!();
    expect(texts.at(-1)).toEqual(['what would merkel say', true]);
  });

  test('a listener that throws does not stop recognition', async () => {
    recognizer({ onText: () => { throw new Error('boom'); } }).start();
    expect(() => last().say(0, ['a', true])).not.toThrow();
  });
});

describe('keeping on', () => {
  test('restarts after an end, slower each time when nothing works', async () => {
    recognizer().start();
    for (const wait of [300, 600, 1200, 2400, 4800, 9600, 10000, 10000]) {
      const n = made.length;
      last().onend!();
      await pass(wait - 1);
      expect(made).toHaveLength(n);
      await pass(1);
      expect(made).toHaveLength(n + 1);
    }
  });

  test('30 seconds of listening reset the pause', async () => {
    recognizer().start();
    for (let i = 0; i < 4; i++) {
      last().onend!();
      await pass(10000);
    }
    last().onstart!();
    await pass(30000);
    const n = made.length;
    last().onend!();
    await pass(300);
    expect(made).toHaveLength(n + 1);
  });

  test('quiet minutes do not make it deaf', async () => {
    recognizer().start();
    for (let i = 0; i < 20; i++) {
      last().onstart!();
      await pass(8000);
      last().fail('no-speech');
      last().onend!();
      await pass(300);
      expect(made).toHaveLength(i + 2);
    }
    expect(states).toEqual([{ state: 'listening', where: 'cloud' }]);
  });

  test.each(['no-speech', 'aborted', 'network'])('%s is no reason to give up, even when no end follows', async (error) => {
    recognizer().start();
    last().onstart!();
    last().fail(error);
    await pass(3000);
    expect(made).toHaveLength(2);
    expect(made[0]!.aborted).toBe(1);
    expect(states).toEqual([{ state: 'listening', where: 'cloud' }]);
  });

  test('error and end together restart only once', async () => {
    recognizer().start();
    last().fail('aborted');
    last().onend!();
    await pass(5000);
    expect(made).toHaveLength(2);
  });

  test('a start that throws is tried again', async () => {
    const boom = vi.spyOn(FakeRecognition.prototype, 'start').mockImplementationOnce(() => {
      throw new DOMException('already started', 'InvalidStateError');
    });
    recognizer().start();
    await pass(300);
    expect(made).toHaveLength(2);
    boom.mockRestore();
  });

  test('events of an old session are ignored', async () => {
    recognizer().start();
    const old = last();
    const late = old.onresult!;
    old.onend!();
    await pass(300);
    late({ resultIndex: 0, results: [{ isFinal: true, length: 1, 0: { transcript: 'ghost' } }] });
    old.onend?.();
    await pass(5000);
    expect(texts).toEqual([]);
    expect(made).toHaveLength(2);
  });

  test('a language pack that disappears during the call is reported', async () => {
    recognizer({ engine: 'device' }).start();
    await settle();
    last().onstart!();
    FakeRecognition.availability = async () => 'downloadable';
    last().onend!();
    await pass(300);
    expect(states.at(-1)).toEqual({ state: 'needs-language-pack' });
    expect(made).toHaveLength(1);
  });
});

describe('a sentence Chrome does not finish', () => {
  test('is finished after a pause, and listening goes on at once', async () => {
    recognizer().start();
    last().say(0, ['what would', false]);
    await pass(1400);
    last().say(0, ['what would merkel say', false]);
    await pass(1499);
    expect(last().stopped).toBe(0);
    await pass(1);
    expect(last().stopped).toBe(1);
    last().say(0, ['What would Merkel say?', true]);
    last().onend!();
    await settle();
    expect(made).toHaveLength(2);
    expect(texts.at(-1)).toEqual(['What would Merkel say?', true]);
  });

  test('is taken as it is when the engine does not answer', async () => {
    recognizer().start();
    last().say(0, ['what would merkel say', false]);
    await pass(1500 + 1000);
    expect(texts.at(-1)).toEqual(['what would merkel say', true]);
    expect(made).toHaveLength(2);
  });

  test('a finished sentence or silence needs no such help', async () => {
    recognizer().start();
    last().say(0, ['hello', false]);
    last().say(0, ['hello', true]);
    await pass(60000);
    expect(last().stopped).toBe(0);
    expect(made).toHaveLength(1);
  });
});

describe('giving up', () => {
  test.each(['not-allowed', 'service-not-allowed', 'audio-capture'])('%s stops with a reason', async (error) => {
    recognizer().start();
    last().fail(error);
    last().onend?.();
    await pass(60000);
    expect(made).toHaveLength(1);
    expect(states).toHaveLength(1);
    expect(states[0]).toMatchObject({ state: 'blocked', reason: expect.stringMatching(/^[A-Z].{10,90}\.$/) });
  });

  test('a language the engine does not know is unsupported after a few tries', async () => {
    recognizer().start();
    for (let i = 0; i < 6; i++) {
      last().onerror?.({ error: 'language-not-supported', message: '' });
      await pass(20000);
    }
    expect(made).toHaveLength(5);
    expect(states).toEqual([{ state: 'unsupported' }]);
  });

  test('right after the start of Chrome a language may be missing for a moment', async () => {
    recognizer().start();
    last().fail('language-not-supported');
    await pass(3000);
    last().onstart!();
    expect(states).toEqual([{ state: 'listening', where: 'cloud' }]);
  });
});

describe('hints', () => {
  test('are passed on as phrases', () => {
    recognizer({ hints: ['Christian Lindner'] }).start();
    expect(last().phrases).toMatchObject([{ phrase: 'Christian Lindner' }]);
    expect((last().phrases[0] as FakePhrase).boost).toBeGreaterThan(1);
  });

  test('are left out when the engine refuses them', async () => {
    recognizer({ hints: ['Christian Lindner'] }).start();
    last().fail('phrases-not-supported');
    await pass(3000);
    expect(made).toHaveLength(2);
    expect(last().phrases).toEqual([]);
    last().onend!();
    await pass(1000);
    expect(last().phrases).toEqual([]);
  });

  test('never stop recognition from starting', () => {
    class Picky {
      constructor() {
        throw new SyntaxError('bad boost');
      }
    }
    recognizer({ hints: ['x'], phrase: Picky as unknown as typeof FakePhrase }).start();
    expect(last().started).toBe(1);
    recognizer({ hints: ['x'], phrase: null }).start();
    expect(last().phrases).toEqual([]);
  });
});

describe('stopping', () => {
  test('is final, whatever arrives later', async () => {
    const r = recognizer();
    r.start();
    last().onstart!();
    const { onend, onerror, onresult, onstart } = last();
    r.stop();
    expect(last().aborted).toBe(1);
    onresult!({ resultIndex: 0, results: [{ isFinal: true, length: 1, 0: { transcript: 'late' } }] });
    onstart!();
    onerror!({ error: 'aborted', message: '' });
    onend!();
    await pass(60000);
    expect(made).toHaveLength(1);
    expect(texts).toEqual([]);
    expect(states.at(-1)).toEqual({ state: 'off' });
  });

  test('during the wait for a restart', async () => {
    const r = recognizer();
    r.start();
    last().onend!();
    r.stop();
    await pass(60000);
    expect(made).toHaveLength(1);
  });

  test('during the language pack check', async () => {
    const r = recognizer({ engine: 'device' });
    r.start();
    r.stop();
    await pass(60000);
    expect(made).toHaveLength(0);
    expect(states).toEqual([{ state: 'off' }]);
  });
});

describe('installLanguagePack', () => {
  const install = () => installLanguagePack('en-US', FakeRecognition as unknown as SpeechRecognitionConstructor);

  test('asks for local processing and passes the answer on', async () => {
    expect(await install()).toBe(true);
    expect(FakeRecognition.asked).toEqual([{ langs: ['en-US'], processLocally: true }]);
    FakeRecognition.installing = async () => false;
    expect(await install()).toBe(false);
  });

  test('a refusal or a missing API is false', async () => {
    FakeRecognition.installing = async () => Promise.reject(new DOMException('no click', 'NotAllowedError'));
    expect(await install()).toBe(false);
    expect(await installLanguagePack('en-US', null)).toBe(false);
    expect(await installLanguagePack('en-US', class {} as unknown as SpeechRecognitionConstructor)).toBe(false);
  });

  test('gives up after three minutes', async () => {
    FakeRecognition.installing = () => new Promise(() => {});
    let answer: boolean | null = null;
    void install().then((ok) => (answer = ok));
    await pass(179_000);
    expect(answer).toBeNull();
    await pass(1000);
    expect(answer).toBe(false);
  });
});
