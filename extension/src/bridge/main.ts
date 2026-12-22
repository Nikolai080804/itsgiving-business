/**
 * Isolated content script. Puts the engine frame into the page once a camera or mic is asked for,
 * tells the hook whether the mic may be wrapped, and runs speech recognition: the site already has
 * the mic permission, so no second prompt appears.
 */
import { ENGINE_FRAME_ID, type BridgeCommand, type BridgeMessage, type MicPolicyMessage, type RuntimeMessage } from '../shared/protocol.ts';
import { loadSettings, onStoreChange } from '../shared/store.ts';
import { Listening } from './listening.ts';

declare const __E2E__: boolean;

const extensionOrigin = new URL(chrome.runtime.getURL('')).origin;
let listening: Listening | null = null;

async function announceMicPolicy(): Promise<void> {
  const { enabled, sounds } = await loadSettings();
  const message: MicPolicyMessage = { igb: 'mic-policy', wrap: enabled && sounds };
  window.postMessage(message, location.origin);
}

function insertEngine(): void {
  if (document.getElementById(ENGINE_FRAME_ID)) return;
  const frame = document.createElement('iframe');
  frame.id = ENGINE_FRAME_ID;
  frame.src = chrome.runtime.getURL('engine.html');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText =
    'position:fixed;left:-10px;top:-10px;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
  frame.addEventListener('load', () => connect(frame));
  document.documentElement.append(frame);
}

function connect(frame: HTMLIFrameElement): void {
  const { port1, port2 } = new MessageChannel();
  const send = (message: BridgeMessage) => port1.postMessage(message);
  listening?.quiet();
  const ears = (listening = new Listening(send, window));
  port1.onmessage = ({ data }: MessageEvent<BridgeCommand>) => {
    if (data.b === 'listen') ears.listen(data);
    else ears.quiet();
  };
  frame.contentWindow?.postMessage({ igb: 'bridge' }, extensionOrigin, [port2]);
  send({ b: 'page', host: location.hostname, title: document.title });
  // The test browser has no speech engine, so tests say what was heard.
  if (__E2E__) {
    window.addEventListener('message', ({ data }) => {
      if (data?.igb === 'e2e-heard') send({ b: 'heard', text: data.text, final: data.final });
    });
  }
}

window.addEventListener('message', (event) => {
  if (event.source !== window || (event.data as { igb?: string } | null)?.igb !== 'need-engine') return;
  // After an update of the extension this old script has lost its connection. The page must be reloaded.
  if (chrome.runtime?.id) insertEngine();
});
window.addEventListener('pagehide', () => listening?.quiet());

/** Tells the popup that this tab is connected. No answer means the tab is older than the extension. */
chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, answer) => {
  if (message.m === 'here?' && window === window.top) answer(true);
});

void announceMicPolicy();
onStoreChange((key) => {
  if (key === 'settings') void announceMicPolicy();
});
