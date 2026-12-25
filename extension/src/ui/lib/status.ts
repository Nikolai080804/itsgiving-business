/** Plain words for what the engine reports. No browser APIs. */
import type { EngineStatus } from '../../shared/protocol.ts';
import type { Settings } from '../../shared/settings.ts';

const SITES: [RegExp, string][] = [
  [/(^|\.)meet\.google\.com$/, 'Google Meet'],
  [/(^|\.)zoom\.us$/, 'Zoom'],
  [/(^|\.)teams\.(microsoft|live|cloud\.microsoft)(\.com)?$/, 'Teams'],
  [/(^|\.)discord\.com$/, 'Discord'],
  [/(^|\.)whereby\.com$/, 'Whereby'],
  [/(^|\.)meet\.jit\.si$/, 'Jitsi Meet'],
  [/(^|\.)webex\.com$/, 'Webex'],
];

/** Name of the meeting service, null when the host is not one we work in. */
export const siteName = (host: string): string | null => SITES.find(([pattern]) => pattern.test(host))?.[1] ?? null;

export interface Line {
  text: string;
  tone: 'live' | 'quiet' | 'problem';
}

/** Several tabs can answer. The one with a running camera counts. */
export function pickStatus(answers: (EngineStatus | null | undefined)[]): EngineStatus | null {
  const real = answers.filter((a): a is EngineStatus => Boolean(a));
  return real.find((a) => a.video === 'live') ?? real[0] ?? null;
}

interface Situation {
  settings: Pick<Settings, 'enabled' | 'sounds'>;
  status: EngineStatus | null;
  activeSite: string | null;
  connected: boolean;
}

/** One line for everything, so each text fits into the popup's width: 44 characters at most. */
export function statusLine({ settings, status, activeSite, connected }: Situation): Line {
  if (!settings.enabled) return { text: 'Off, your camera goes through unchanged', tone: 'quiet' };
  if (!status) {
    if (activeSite && !connected) return { text: 'Reload this tab once to start', tone: 'problem' };
    // The engine starts with the camera.
    return { text: activeSite ? `Turn on your camera in ${activeSite}` : 'Join a call with your camera on', tone: 'quiet' };
  }
  if (soundsNeedRejoin(settings, status)) return { text: 'Reload the call so others hear sounds', tone: 'problem' };
  const where = siteName(status.host) ?? status.host;
  if (status.video === 'waiting') {
    // The error can be an old, small one, so this does not claim that nothing works.
    if (status.error) return { text: 'Camera on, but no memes? Reload this tab', tone: 'problem' };
    return { text: `Turn on your camera in ${where}`, tone: 'quiet' };
  }
  if (status.detector === 'failed') return { text: 'Gestures did not start, clicks still work', tone: 'problem' };
  if (status.detector === 'loading') return { text: `Live in ${where}, gestures are loading`, tone: 'live' };
  return { text: `Live in ${where}`, tone: 'live' };
}

export interface SpeechNote {
  text: string;
  tone: 'quiet' | 'problem';
}

/** The bridge fetches a missing pack at the next click into the call, because Chrome accepts it only then. */
export function speechNote(settings: Pick<Settings, 'enabled' | 'voice'>, voice: EngineStatus['voice'] | null): SpeechNote | null {
  if (!settings.voice || !settings.enabled) return null;
  switch (voice?.state) {
    case 'needs-language-pack':
      return { text: 'Click once anywhere in the call. Chrome then loads its speech pack for this site.', tone: 'problem' };
    case 'muted':
      return { text: 'Paused while your mic is muted.', tone: 'quiet' };
    case 'no-mute-button':
      return { text: 'Speech works in Google Meet and Teams only. Here we cannot see if you are muted, so we do not listen.', tone: 'problem' };
    case 'installing':
      return { text: 'Downloading the speech pack. This can take a minute.', tone: 'quiet' };
    case 'listening':
      return { text: voice.where === 'device' ? 'Listening on this computer.' : 'Listening through Google.', tone: 'quiet' };
    case 'blocked':
      return { text: `Speech cannot start. ${asSentence(voice.reason)}`, tone: 'problem' };
    case 'unsupported':
      return { text: "Chrome has no speech pack for this language here. In Settings pick English (US) or allow Google's online recogniser.", tone: 'problem' };
    default:
      return { text: 'Starts listening when your camera is on in a call.', tone: 'quiet' };
  }
}

function asSentence(reason: string): string {
  const text = reason.trim() || 'Chrome gave no reason';
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

/** The mic can only be wrapped at the moment the call asks for it. */
export const soundsNeedRejoin = (settings: Pick<Settings, 'enabled' | 'sounds'>, status: EngineStatus | null): boolean =>
  settings.enabled && settings.sounds && status?.video === 'live' && status.mic === 'raw';
