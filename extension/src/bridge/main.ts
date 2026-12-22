/**
 * Isolated content script. Puts the engine frame into the page once a camera or mic is asked for,
 * tells the hook whether the mic may be wrapped, and runs speech recognition: the site already has
 * the mic permission, so no second prompt appears.
 */
import { ENGINE_FRAME_ID, type BridgeCommand, type BridgeMessage, type MicPolicyMessage } from '../shared/protocol.ts';
import { loadSettings, onStoreChange } from '../shared/store.ts';
import { installLanguagePack, Recognizer } from '../voice/recognizer.ts';

const extensionOrigin = new URL(chrome.runtime.getURL('')).origin;
let recognizer: Recognizer | null = null;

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
  port1.onmessage = (event: MessageEvent<BridgeCommand>) => obey(event.data, send);
  frame.contentWindow?.postMessage({ igb: 'bridge' }, extensionOrigin, [port2]);
  send({ b: 'page', host: location.hostname, title: document.title });
}

function obey(command: BridgeCommand, send: (message: BridgeMessage) => void): void {
  switch (command.b) {
    case 'listen':
      recognizer?.stop();
      recognizer = new Recognizer({
        lang: command.lang,
        engine: command.engine,
        hints: command.hints,
        onText: (text, final) => send({ b: 'heard', text, final }),
        onStatus: (status) => send({ b: 'voice-status', status }),
      });
      recognizer.start();
      break;
    case 'quiet':
      recognizer?.stop();
      recognizer = null;
      send({ b: 'voice-status', status: { state: 'off' } });
      break;
    case 'install-language':
      send({ b: 'voice-status', status: { state: 'installing' } });
      void installLanguagePack(command.lang).then((ok) =>
        send({ b: 'voice-status', status: ok ? { state: 'off' } : { state: 'needs-language-pack' } }),
      );
      break;
  }
}

window.addEventListener('message', (event) => {
  if (event.source !== window || (event.data as { igb?: string } | null)?.igb !== 'need-engine') return;
  // After an update of the extension this old script has lost its connection. The page must be reloaded.
  if (chrome.runtime?.id) insertEngine();
});
window.addEventListener('pagehide', () => recognizer?.stop());

void announceMicPolicy();
onStoreChange((key) => {
  if (key === 'settings') void announceMicPolicy();
});
