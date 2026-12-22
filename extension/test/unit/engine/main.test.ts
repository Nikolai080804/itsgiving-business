import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { BridgeKeyMessage, EngineMessage, RuntimeMessage } from '../../../src/shared/protocol.ts';
import { FakeBitmap } from './helpers.ts';

const engine = {
  live: true,
  receive: vi.fn(),
  receiveVoice: vi.fn(),
  connectVoice: vi.fn(),
  status: vi.fn(() => ({ title: 'x' })),
  fire: vi.fn(),
  fireQuote: vi.fn(),
  random: vi.fn(),
  clear: vi.fn(),
  installLanguage: vi.fn(),
  refresh: vi.fn(async () => {}),
};
let send: (message: EngineMessage, transfer: Transferable[]) => void;
const created = vi.fn();
vi.mock('../../../src/engine/create.ts', () => ({
  createEngine: (to: typeof send) => {
    created();
    send = to;
    return { engine, stop: () => {} };
  },
}));

const page = { postMessage: vi.fn() };
const document = { visibilityState: 'visible' };
let onMessage: (event: object) => void;
let onRuntime: (message: RuntimeMessage | BridgeKeyMessage, sender: object, respond: (answer: unknown) => void) => unknown;
const OWN = 'chrome-extension://abc';
const popup = { origin: OWN };
const newPort = () => ({ onmessage: null as ((event: object) => void) | null, postMessage: vi.fn(), close: vi.fn() });
const MEET = 'https://meet.google.com';
const say = (data: unknown, o: { origin?: string; source?: unknown; ports?: unknown[] } = {}) =>
  onMessage({ data, origin: o.origin ?? MEET, source: 'source' in o ? o.source : page, ports: o.ports ?? [] });

beforeAll(async () => {
  vi.stubGlobal('ImageBitmap', FakeBitmap);
  vi.stubGlobal('parent', page);
  vi.stubGlobal('document', document);
  vi.stubGlobal('addEventListener', (_type: string, listener: typeof onMessage) => (onMessage = listener));
  vi.stubGlobal('chrome', {
    runtime: {
      getURL: (path: string) => `${OWN}/${path}`,
      getManifest: () => ({ web_accessible_resources: [{ matches: ['https://meet.google.com/*'] }] }),
      onMessage: { addListener: (listener: typeof onRuntime) => (onRuntime = listener) },
    },
  });
  await import('../../../src/engine/main.ts');
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  vi.clearAllMocks();
  engine.live = true;
  document.visibilityState = 'visible';
});

// These run in order: a frame connects once and for good.
it('does nothing for a page that has no key', () => {
  const thief = newPort();
  const nameless = newPort();
  say({ igb: 'bridge', key: 'guessed' }, { ports: [thief] });
  say({ igb: 'bridge' }, { ports: [nameless] });
  say({ igb: 'hello' });
  onRuntime({ m: 'status?' }, popup, () => {});
  expect(created).not.toHaveBeenCalled();
  expect(nameless.close).toHaveBeenCalled();
});

it('starts with the first port whose key our content script has sent, and takes no other', () => {
  const port = newPort();
  const second = newPort();
  onRuntime({ m: 'bridge-key', key: 'of another tab' }, {}, () => {});
  onRuntime({ m: 'bridge-key', key: 'real' }, {}, () => {});
  expect(created).not.toHaveBeenCalled();
  say({ igb: 'bridge', key: 'real' }, { ports: [port], origin: 'https://evil.example' });
  expect(created).not.toHaveBeenCalled();
  say({ igb: 'bridge', key: 'real' }, { ports: [port] });
  expect(created).toHaveBeenCalledTimes(1);
  say({ igb: 'bridge', key: 'of another tab' }, { ports: [second] });
  expect(second.close).toHaveBeenCalled();
  expect(engine.connectVoice).toHaveBeenCalledTimes(1);
  port.onmessage?.({ data: { b: 'heard', text: 'hi', final: true } });
  port.onmessage?.({ data: { b: 'heard' } });
  expect(engine.receiveVoice).toHaveBeenCalledTimes(1);
});

it('ignores strangers, other windows and odd shapes', () => {
  say({ igb: 'hello' }, { origin: 'https://evil.example' });
  say({ igb: 'hello' }, { origin: 'null' });
  say({ igb: 'hello' }, { source: {} });
  say({ igb: 'frame', id: 1, bitmap: 'none' });
  say({ igb: 'bridge' }, { origin: 'https://evil.example', ports: [{}] });
  say('hello');
  expect(engine.receive).not.toHaveBeenCalled();
  expect(engine.connectVoice).not.toHaveBeenCalled();
});

it('answers only the origin that spoke to it', () => {
  send({ igb: 'silence' }, []);
  expect(page.postMessage).not.toHaveBeenCalled();
  say({ igb: 'hello' });
  expect(engine.receive).toHaveBeenCalledWith({ igb: 'hello' });
  const picture = new FakeBitmap() as unknown as ImageBitmap;
  send({ igb: 'result', id: 1, active: 'a', bitmap: picture }, [picture]);
  expect(page.postMessage).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), MEET, [picture]);
});

it('shows something only in the tab in front with a camera, but clears everywhere', () => {
  vi.useFakeTimers();
  const answers: unknown[] = [];
  const tell = (message: RuntimeMessage) => onRuntime(message, popup, (answer) => answers.push(answer));
  tell({ m: 'random' });
  tell({ m: 'fire', reactionId: 'stonks' });
  tell({ m: 'fire-quote', characterId: 'gordon-gekko', quoteId: 'lunch' });
  expect([engine.random, engine.fire, engine.fireQuote].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  expect(engine.fireQuote).toHaveBeenCalledWith('gordon-gekko', 'lunch');
  document.visibilityState = 'hidden';
  tell({ m: 'random' });
  document.visibilityState = 'visible';
  engine.live = false;
  tell({ m: 'random' });
  expect(engine.random).toHaveBeenCalledTimes(1);
  expect(answers).toEqual([{ shown: true }, { shown: true }, { shown: true }]);
  vi.advanceTimersByTime(200); // the tab in front may answer first
  expect(answers.slice(3)).toEqual([{ shown: false }, { shown: false }]);
  vi.useRealTimers();
  tell({ m: 'clear' });
  expect(engine.clear).toHaveBeenCalledTimes(1);
  tell({ m: 'library-changed' });
  expect(engine.refresh).toHaveBeenCalledWith('library');
});

it('answers the popup at once from a call and later from an idle tab', () => {
  vi.useFakeTimers();
  const respond = vi.fn();
  onRuntime({ m: 'status?' }, popup, respond);
  expect(respond).toHaveBeenCalledTimes(1);
  engine.live = false;
  expect(onRuntime({ m: 'status?' }, popup, respond)).toBe(true);
  expect(respond).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(200);
  expect(respond).toHaveBeenCalledTimes(2);
  vi.useRealTimers();
});

it('takes no orders from inside a meeting page', () => {
  const respond = vi.fn();
  for (const m of ['status?', 'random', 'clear'] as const) onRuntime({ m }, { origin: MEET }, respond);
  expect(respond).not.toHaveBeenCalled();
  expect(engine.random).not.toHaveBeenCalled();
  expect(engine.clear).not.toHaveBeenCalled();
});
