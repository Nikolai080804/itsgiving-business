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

export function statusLine(o: { enabled: boolean; status: EngineStatus | null; activeSite: string | null }): Line {
  if (!o.enabled) return { text: 'Switched off. Your camera goes through as it is.', tone: 'quiet' };
  const { status } = o;
  if (!status) {
    // The engine starts with the camera. Whether the tab is older than the extension cannot be told from here.
    if (o.activeSite) return { text: 'Turn on your camera. If it is on, reload the call tab to start.', tone: 'quiet' };
    return { text: 'Open a call and turn on your camera.', tone: 'quiet' };
  }
  const where = siteName(status.host) ?? status.host;
  if (status.video === 'waiting') return { text: `Turn on your camera in ${where}.`, tone: 'quiet' };
  if (status.detector === 'failed') return { text: 'Gesture detection could not start. Memes work by click.', tone: 'problem' };
  if (status.detector === 'loading') return { text: `Live in ${where}. Gestures start in a moment.`, tone: 'live' };
  return { text: `Live in ${where}`, tone: 'live' };
}

export interface SpeechNote {
  text: string;
  tone: 'quiet' | 'problem';
  action?: 'download';
}

/** `asked`: the user has pressed the download button. Chrome only accepts it shortly after a click into the call. */
export function speechNote(settings: Pick<Settings, 'enabled' | 'voice'>, voice: EngineStatus['voice'] | null, asked = false): SpeechNote | null {
  if (!settings.voice || !settings.enabled) return null;
  switch (voice?.state) {
    case 'needs-language-pack':
      if (asked) return { text: 'The download has not started. Click into the call once, then try again.', tone: 'problem', action: 'download' };
      return { text: 'Chrome needs a speech pack once. After that, speech runs on this computer.', tone: 'quiet', action: 'download' };
    case 'installing':
      return { text: 'Downloading the speech pack. This can take a minute.', tone: 'quiet' };
    case 'listening':
      return { text: voice.where === 'device' ? 'Listening on this computer.' : 'Listening through Google.', tone: 'quiet' };
    case 'blocked':
      return { text: `Speech is blocked: ${asSentence(voice.reason)}`, tone: 'problem' };
    case 'unsupported':
      return { text: 'This version of Chrome cannot recognise speech. Update Chrome.', tone: 'problem' };
    default:
      return { text: 'Starts listening when your camera is on in a call.', tone: 'quiet' };
  }
}

function asSentence(reason: string): string {
  const text = reason.trim() || 'no reason given';
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

/** The mic can only be wrapped at the moment the call asks for it. */
export const soundsNeedRejoin = (settings: Pick<Settings, 'enabled' | 'sounds'>, status: EngineStatus | null): boolean =>
  settings.enabled && settings.sounds && status?.video === 'live' && status.mic === 'raw';
