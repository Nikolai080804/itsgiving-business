/**
 * Isolated content script. Puts the engine frame into the page once a camera or mic is asked for,
 * tells the hook whether the mic may be wrapped, and runs speech recognition on the call's mic.
 */
import {
  ENGINE_FRAME_ID,
  type BridgeCommand,
  type BridgeKeyMessage,
  type BridgeMessage,
  type CallMicMessage,
  type MicPolicyMessage,
  type RuntimeMessage,
} from '../shared/protocol.ts';
import { loadSettings, onStoreChange } from '../shared/store.ts';
import { Listening, type Mic } from './listening.ts';
import { micButton } from './muted.ts';
import { Pulse } from './pulse.ts';

declare const __E2E__: boolean;

const extensionOrigin = new URL(chrome.runtime.getURL('')).origin;
/** How often the site's own mute button is looked at while speech is on. */
const BUTTON_MS = 400;
/** Some sites clear away frames they do not know, and a frame can crash. */
const PULSE_MS = 1000;
const REPLACE_TIMES = 5;

let listening: Listening | null = null;
/** As the tracks say. */
let track: Omit<Mic, 'button'> = { deviceId: null, open: false, processing: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } };
let engine: { frame: HTMLIFrameElement; pulse: Pulse } | null = null;
let replaced = 0;

/** False after an update or removal of the extension: this old script has lost its connection, the page must be reloaded. */
const connected = () => Boolean(chrome.runtime?.id);
const passOnMic = () => listening?.setMic({ ...track, button: micButton(document) });

async function readSettings(): Promise<void> {
  const { enabled, sounds, voice } = await loadSettings();
  const message: MicPolicyMessage = { igb: 'mic-policy', wrap: enabled && sounds };
  window.postMessage(message, location.origin);
  // The engine says so too, but switching off must also work when it is gone.
  if (!enabled || !voice) listening?.quiet();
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
  frame.addEventListener('load', () => void connect(frame));
  document.documentElement.append(frame);
}

/** Nobody could tell the recogniser to stop any more, so it stops first. */
function replaceEngine(lost: HTMLIFrameElement): void {
  engine = null;
  listening?.quiet();
  lost.remove();
  if (!connected() || replaced >= REPLACE_TIMES) return;
  replaced += 1;
  insertEngine();
}

async function connect(frame: HTMLIFrameElement): Promise<void> {
  const { port1, port2 } = new MessageChannel();
  const send = (message: BridgeMessage) => port1.postMessage(message);
  listening?.quiet();
  const ears = (listening = new Listening(send, window));
  const pulse = new Pulse(frame, () => send({ b: 'there?' }));
  engine = { frame, pulse };
  port1.onmessage = ({ data }: MessageEvent<BridgeCommand>) => {
    pulse.answered();
    if (data.b === 'here' || listening !== ears) return;
    if (data.b === 'quiet') return ears.quiet();
    passOnMic();
    ears.listen(data);
  };

  const key: BridgeKeyMessage = { m: 'bridge-key', key: crypto.randomUUID() };
  await chrome.runtime.sendMessage(key).catch(() => {});
  frame.contentWindow?.postMessage({ igb: 'bridge', key: key.key }, extensionOrigin, [port2]);
  send({ b: 'page', host: location.hostname, title: document.title });
  // The test browser has no speech engine, so tests say what was heard.
  if (__E2E__) {
    window.addEventListener('message', ({ data }) => {
      if (data?.igb === 'e2e-heard') send({ b: 'heard', text: data.text, final: data.final });
    });
  }
}

window.addEventListener('message', ({ source, data }: MessageEvent<{ igb?: string } | null>) => {
  if (source !== window) return;
  if (data?.igb === 'need-engine' && connected()) insertEngine();
  if (data?.igb === 'call-mic') {
    const { deviceId, open, processing } = data as Partial<CallMicMessage>;
    track = {
      deviceId: typeof deviceId === 'string' && deviceId ? deviceId : null,
      open: open === true,
      processing: {
        echoCancellation: processing?.echoCancellation === true,
        noiseSuppression: processing?.noiseSuppression === true,
        autoGainControl: processing?.autoGainControl === true,
      },
    };
    passOnMic();
  }
});
setInterval(() => {
  if (!listening?.wanted) return;
  if (connected()) passOnMic();
  else listening.quiet();
}, BUTTON_MS);
setInterval(() => {
  if (engine?.pulse.beat() === 'lost') replaceEngine(engine.frame);
}, PULSE_MS);
window.addEventListener('pagehide', () => listening?.quiet());

/** Tells the popup that this tab is connected. No answer means the tab is older than the extension. */
chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, answer) => {
  if (message.m === 'here?' && window === window.top) answer(true);
});

void readSettings();
onStoreChange((key) => {
  if (key === 'settings') void readSettings();
});
