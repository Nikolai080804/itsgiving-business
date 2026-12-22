import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { EngineMessage, RuntimeMessage } from '../../../src/shared/protocol.ts';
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
vi.mock('../../../src/engine/create.ts', () => ({
  createEngine: (to: typeof send) => {
    send = to;
    return { engine, stop: () => {} };
  },
}));

const page = { postMessage: vi.fn() };
const document = { visibilityState: 'visible' };
let onMessage: (event: object) => void;
let onRuntime: (message: RuntimeMessage, sender: object, respond: (answer: unknown) => void) => unknown;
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

it('takes the first bridge port and no second one', () => {
  const port = { onmessage: null as ((event: object) => void) | null, postMessage: vi.fn(), close: vi.fn() };
  const second = { close: vi.fn() };
  say({ igb: 'bridge' }, { ports: [port] });
  say({ igb: 'bridge' }, { ports: [second] });
  expect(second.close).toHaveBeenCalled();
  expect(engine.connectVoice).toHaveBeenCalledTimes(1);
  port.onmessage?.({ data: { b: 'heard', text: 'hi', final: true } });
  port.onmessage?.({ data: { b: 'heard' } });
  expect(engine.receiveVoice).toHaveBeenCalledTimes(1);
});

it('shows something only in the tab in front with a camera, but clears everywhere', () => {
  const tell = (message: RuntimeMessage) => onRuntime(message, {}, () => {});
  tell({ m: 'random' });
  tell({ m: 'fire', reactionId: 'stonks' });
  tell({ m: 'fire-quote', personId: 'merkel' });
  expect([engine.random, engine.fire, engine.fireQuote].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  document.visibilityState = 'hidden';
  tell({ m: 'random' });
  document.visibilityState = 'visible';
  engine.live = false;
  tell({ m: 'random' });
  expect(engine.random).toHaveBeenCalledTimes(1);
  tell({ m: 'clear' });
  expect(engine.clear).toHaveBeenCalledTimes(1);
  tell({ m: 'library-changed' });
  expect(engine.refresh).toHaveBeenCalledWith('library');
});

it('answers the popup at once from a call and later from an idle tab', () => {
  vi.useFakeTimers();
  const respond = vi.fn();
  expect(onRuntime({ m: 'status?' }, {}, respond)).toBe(true);
  expect(respond).toHaveBeenCalledTimes(1);
  engine.live = false;
  onRuntime({ m: 'status?' }, {}, respond);
  expect(respond).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(200);
  expect(respond).toHaveBeenCalledTimes(2);
  vi.useRealTimers();
});
