// Adapted from Overreact (MIT, Taradepan R and the Overreact contributors), src/origin.js.
//
// What the engine accepts from outside. Meeting pages are strangers: only the sites in the manifest
// may talk to the frame, and only in the exact shapes of the protocol.
import type { BridgeMessage, HookMessage, MicMode, VoiceStatus } from '../shared/protocol.ts';

const MIC_MODES: readonly MicMode[] = ['mixed', 'raw', 'none'];
const VOICE_STATES: readonly VoiceStatus['state'][] = [
  'off',
  'listening',
  'needs-language-pack',
  'installing',
  'blocked',
  'unsupported',
];
const MAX_TEXT = 2000;

/** Whether an origin is one of the sites in the manifest's match patterns, such as "https://*.zoom.us/*". The port is not compared. */
export function fromSite(origin: string, patterns: readonly string[]): boolean {
  let from: URL;
  try {
    from = new URL(origin);
  } catch {
    return false; // an opaque origin ("null") is no site at all
  }
  return patterns.some((pattern) => {
    const [, scheme, host] = /^(https?):\/\/([^/:]+)(?::\*)?\/\*$/.exec(pattern) ?? [];
    if (!host || `${scheme}:` !== from.protocol) return false;
    return host.startsWith('*.')
      ? from.hostname === host.slice(2) || from.hostname.endsWith(host.slice(1))
      : from.hostname === host;
  });
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** The message when it has the shape the hook sends, null for anything else. */
export function asHookMessage(data: unknown): HookMessage | null {
  if (!isRecord(data)) return null;
  switch (data.igb) {
    case 'hello':
    case 'stop':
      return { igb: data.igb };
    case 'mic':
      return MIC_MODES.includes(data.mode as MicMode) ? { igb: 'mic', mode: data.mode as MicMode } : null;
    case 'frame':
      if (typeof data.id !== 'number' || !(data.bitmap instanceof ImageBitmap)) return null;
      return {
        igb: 'frame',
        id: data.id,
        bitmap: data.bitmap,
        compose: data.compose === true,
        gestures: data.gestures === true,
        selfView: data.selfView === true,
        // The page wrote this text: keep it short.
        pageError: typeof data.pageError === 'string' ? data.pageError.slice(0, 200) : null,
      };
    default:
      return null;
  }
}

/** The message when it has the shape the bridge sends, null for anything else. */
export function asBridgeMessage(data: unknown): BridgeMessage | null {
  if (!isRecord(data)) return null;
  switch (data.b) {
    case 'heard':
      return typeof data.text === 'string'
        ? { b: 'heard', text: data.text.slice(0, MAX_TEXT), final: data.final === true }
        : null;
    case 'voice-status':
      return isRecord(data.status) && VOICE_STATES.includes(data.status.state as VoiceStatus['state'])
        ? { b: 'voice-status', status: data.status as VoiceStatus }
        : null;
    case 'page':
      return typeof data.host === 'string' && typeof data.title === 'string'
        ? { b: 'page', host: data.host.slice(0, 200), title: data.title.slice(0, 200) }
        : null;
    default:
      return null;
  }
}
