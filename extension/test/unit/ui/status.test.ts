import { describe, expect, it } from 'vitest';
import type { EngineStatus } from '../../../src/shared/protocol.ts';
import { pickStatus, siteName, soundsNeedRejoin, speechNote, statusLine } from '../../../src/ui/lib/status.ts';

const status = (change: Partial<EngineStatus> = {}): EngineStatus => ({
  title: 'Weekly',
  host: 'meet.google.com',
  video: 'live',
  mic: 'raw',
  detector: 'ready',
  voice: { state: 'off' },
  gesture: null,
  lastShown: null,
  lastHeard: '',
  detectMs: 20,
  error: null,
  ...change,
});
const line = (s: EngineStatus | null, activeSite: string | null = null, connected = true) => statusLine({ enabled: true, status: s, activeSite, connected });

describe('status line', () => {
  it('names the place while live', () => {
    expect(line(status())).toEqual({ text: 'Live in Google Meet', tone: 'live' });
    expect(line(status({ host: 'us05web.zoom.us' })).text).toBe('Live in Zoom');
  });

  it('says what to do next when nothing runs', () => {
    expect(line(null).text).toBe('Open a call and turn on your camera.');
    expect(line(null, 'Google Meet').text).toBe('Turn on your camera in Google Meet.');
    expect(line(null, 'Google Meet', false).text).toBe('Reload this tab once, then it works in Google Meet.');
    expect(line(status({ video: 'waiting' })).text).toBe('Turn on your camera in Google Meet. If it is on, wait a moment.');
  });

  it('says so when the engine has a problem before the first picture', () => {
    expect(line(status({ video: 'waiting', error: 'no WebGL' }))).toEqual({ text: 'Something went wrong. If your camera is on, reload this tab.', tone: 'problem' });
    expect(line(status({ error: 'one sound is missing' })).tone).toBe('live');
  });

  it('reports failed detection, but not over the master switch', () => {
    expect(line(status({ detector: 'failed' }))).toMatchObject({ tone: 'problem' });
    expect(statusLine({ enabled: false, status: status({ detector: 'failed' }), activeSite: null, connected: true }).tone).toBe('quiet');
  });

  it('prefers the tab with a running camera', () => {
    const waiting = status({ video: 'waiting' });
    const live = status({ title: 'Live one' });
    expect(pickStatus([undefined, waiting, live])).toBe(live);
    expect(pickStatus([null, waiting])).toBe(waiting);
    expect(pickStatus([])).toBeNull();
  });
});

describe('meeting services', () => {
  it.each([
    ['meet.google.com', 'Google Meet'],
    ['teams.cloud.microsoft', 'Teams'],
    ['teams.live.com', 'Teams'],
    ['acme.whereby.com', 'Whereby'],
  ])('%s', (host, name) => expect(siteName(host)).toBe(name));

  it('does not fall for lookalikes', () => {
    expect(siteName('notzoom.us')).toBeNull();
    expect(siteName('meet.google.com.example.org')).toBeNull();
  });
});

describe('speech and sound notes', () => {
  const on = { enabled: true, voice: true };

  it('says what to do when the speech pack is missing', () => {
    expect(speechNote(on, { state: 'needs-language-pack' })?.text).toMatch(/^Click once anywhere in the call/);
    expect(speechNote(on, { state: 'listening', where: 'device' })?.text).toBe('Listening on this computer.');
    expect(speechNote(on, { state: 'listening', where: 'cloud' })?.text).toBe('Listening through Google.');
    expect(speechNote({ ...on, voice: false }, { state: 'needs-language-pack' })).toBeNull();
  });

  it('says where speech works when the mute button cannot be read', () => {
    expect(speechNote(on, { state: 'no-mute-button' })).toMatchObject({ tone: 'problem', text: expect.stringMatching(/^Speech works in Google Meet and Teams only\./) });
  });

  it('passes on why speech is blocked', () => {
    expect(speechNote(on, { state: 'blocked', reason: 'Allow the microphone for this site' })).toEqual({
      text: 'Speech cannot start. Allow the microphone for this site.',
      tone: 'problem',
    });
  });

  it('asks to rejoin only when the running call has a plain mic', () => {
    const sounds = { enabled: true, sounds: true };
    expect(soundsNeedRejoin(sounds, status())).toBe(true);
    expect(soundsNeedRejoin(sounds, status({ mic: 'mixed' }))).toBe(false);
    expect(soundsNeedRejoin(sounds, status({ mic: 'none' }))).toBe(false);
    expect(soundsNeedRejoin(sounds, null)).toBe(false);
    expect(soundsNeedRejoin({ ...sounds, sounds: false }, status())).toBe(false);
  });
});
