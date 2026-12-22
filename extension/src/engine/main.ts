// Adapted from Overreact (MIT, Taradepan R and the Overreact contributors), extension/engine.js.
/**
 * The hidden frame in the meeting page. Runs on the extension's origin, so the page can neither look
 * inside nor restrict it. Checks who is talking and passes everything on to the engine.
 */
import { createEngine } from './create.ts';
import { asBridgeMessage, asHookMessage, fromSite } from './guard.ts';
import type { EngineMessage, RuntimeMessage } from '../shared/protocol.ts';

/** From the manifest, so that a test build which also runs on a local page stays in step. */
const SITES = (chrome.runtime.getManifest().web_accessible_resources as { matches: string[] }[] | undefined)?.[0]?.matches ?? [];
/** Frames without a camera answer the popup a little later, so that the one in the call is heard first. */
const IDLE_ANSWER_MS = 120;

let pageOrigin: string | null = null;
let bridge: MessagePort | null = null;

const { engine } = createEngine((message: EngineMessage, transfer: Transferable[]) => {
  if (pageOrigin) parent.postMessage(message, pageOrigin, transfer);
});

/** The first port wins: it comes from our own content script as soon as this frame has loaded. */
function connectBridge(port: MessagePort): void {
  if (bridge) return port.close();
  bridge = port;
  port.onmessage = (event) => {
    const message = asBridgeMessage(event.data);
    if (message) engine.receiveVoice(message);
  };
  engine.connectVoice((command) => port.postMessage(command));
}

addEventListener('message', (event) => {
  if (event.source !== parent || !fromSite(event.origin, SITES)) return;
  if ((event.data as { igb?: unknown } | null)?.igb === 'bridge') {
    if (event.ports[0]) connectBridge(event.ports[0]);
    return;
  }
  const message = asHookMessage(event.data);
  if (!message) return;
  pageOrigin = event.origin;
  engine.receive(message);
});

/** Messages reach the engines of all open calls. What shows something is meant for the tab in front. */
const inFront = () => document.visibilityState === 'visible' && engine.live;

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, respond) => {
  switch (message?.m) {
    case 'status?':
      if (engine.live) respond(engine.status());
      else setTimeout(() => respond(engine.status()), IDLE_ANSWER_MS);
      return true;
    case 'fire':
      if (inFront()) engine.fire(message.reactionId);
      break;
    case 'fire-quote':
      if (inFront()) engine.fireQuote(message.personId, message.quoteId);
      break;
    case 'random':
      if (inFront()) engine.random();
      break;
    case 'clear':
      engine.clear();
      break;
    case 'install-language':
      engine.installLanguage();
      break;
    case 'library-changed':
      void engine.refresh('library');
      break;
  }
  return undefined;
});
