// Adapted from Overreact (MIT, Taradepan R and the Overreact contributors), extension/engine.js.
/**
 * The hidden frame in the meeting page. Runs on the extension's origin, so the page can neither look
 * inside nor restrict it. Checks who is talking and passes everything on to the engine.
 *
 * Any script on a meeting site could put up a second frame like this and ask it for the user's own memes
 * and phrases. So nothing is loaded and nobody is answered until our own content script has shown a key
 * that it also sent through chrome.runtime, where pages can neither listen nor speak.
 */
import type { BridgeCommand, BridgeKeyMessage, EngineMessage, FireAnswer, RuntimeMessage } from '../shared/protocol.ts';
import { createEngine } from './create.ts';
import type { Engine } from './engine.ts';
import { asBridgeMessage, asHookMessage, fromSite } from './guard.ts';

/** From the manifest, so that a test build which also runs on a local page stays in step. */
const SITES = (chrome.runtime.getManifest().web_accessible_resources as { matches: string[] }[] | undefined)?.[0]?.matches ?? [];
/** Frames without a camera answer the popup a little later, so that the one in the call is heard first. */
const IDLE_ANSWER_MS = 120;
/** Keys of other tabs arrive here too, and a page can send ports without end. */
const MAX_KEPT = 20;

const own = chrome.runtime.getURL('').replace(/\/$/, '');
const keys = new Set<string>();
const ports = new Map<string, MessagePort>();
let engine: Engine | null = null;
let pageOrigin: string | null = null;

/** Key and port arrive in any order. The first port with a known key wins. */
function connectBridge(key: string): void {
  const port = ports.get(key);
  if (engine || !port || !keys.has(key)) return;
  ports.delete(key);
  const { engine: running } = createEngine((message: EngineMessage, transfer: Transferable[]) => {
    if (pageOrigin) parent.postMessage(message, pageOrigin, transfer);
  });
  engine = running;
  port.onmessage = (event) => {
    const message = asBridgeMessage(event.data);
    if (message?.b === 'there?') port.postMessage({ b: 'here' } satisfies BridgeCommand);
    else if (message) running.receiveVoice(message);
  };
  running.connectVoice((command) => port.postMessage(command));
  for (const other of ports.values()) other.close();
  ports.clear();
}

function takePort(key: unknown, port: MessagePort | undefined): void {
  if (!port) return;
  if (engine || typeof key !== 'string' || ports.size >= MAX_KEPT) return port.close();
  ports.set(key, port);
  connectBridge(key);
}

function takeKey({ key }: BridgeKeyMessage): void {
  if (engine) return;
  if (keys.size >= MAX_KEPT) keys.delete(keys.values().next().value!);
  keys.add(key);
  connectBridge(key);
}

addEventListener('message', (event) => {
  if (event.source !== parent || !fromSite(event.origin, SITES)) return;
  const data = event.data as { igb?: unknown; key?: unknown } | null;
  if (data?.igb === 'bridge') return takePort(data.key, event.ports[0]);
  const message = engine && asHookMessage(event.data);
  if (!message) return; // the hook says hello again until it gets an answer
  pageOrigin = event.origin;
  engine!.receive(message);
});

/** Messages reach the engines of all open calls. What shows something is meant for the tab in front. */
const inFront = () => document.visibilityState === 'visible' && engine!.live;

chrome.runtime.onMessage.addListener((message: RuntimeMessage | BridgeKeyMessage, sender, respond) => {
  if (message?.m === 'bridge-key') return takeKey(message);
  // Content scripts live inside the meeting page. Only popup, studio and shortcuts may ask and command.
  if (!engine || sender.origin !== own) return undefined;
  const running = engine;
  const later = (answer: () => unknown) => {
    setTimeout(() => respond(answer()), IDLE_ANSWER_MS);
    return true;
  };
  const show = (work: () => void) => {
    if (!inFront()) return later((): FireAnswer => ({ shown: false }));
    work();
    respond({ shown: true } satisfies FireAnswer);
    return undefined;
  };
  switch (message?.m) {
    case 'status?':
      if (!running.live) return later(() => running.status());
      respond(running.status());
      return undefined;
    case 'fire':
      return show(() => running.fire(message.reactionId));
    case 'fire-quote':
      return show(() => running.fireQuote(message.characterId, message.quoteId));
    case 'random':
      return show(() => running.random());
    case 'sound':
      // Needs the mic, not the camera.
      if (document.visibilityState !== 'visible' || !running.playSound(message.soundId)) return later((): FireAnswer => ({ shown: false }));
      respond({ shown: true } satisfies FireAnswer);
      return undefined;
    case 'clear':
      running.clear();
      break;
    case 'library-changed':
      void running.refresh('library');
      break;
  }
  return undefined;
});
