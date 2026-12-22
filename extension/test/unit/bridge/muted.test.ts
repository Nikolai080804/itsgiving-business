import { describe, expect, it } from 'vitest';
import { micButton } from '../../../src/bridge/muted.ts';

interface FakeButton {
  selector: string;
  textContent: string;
  getAttribute(name: string): string | null;
}
const fake = (selector: string, attributes: Record<string, string>, textContent = ''): FakeButton => ({ selector, textContent, getAttribute: (name) => attributes[name] ?? null });
const meet = (muted: string, label: string, icon = '') => fake('[data-is-muted]', { 'data-is-muted': muted, 'aria-label': label }, icon);
const teams = (state: string) => fake('button[data-inp="microphone-button"]', { 'data-state': state });
const page = (...buttons: FakeButton[]) => ({ querySelectorAll: (selector: string) => buttons.filter((one) => one.selector === selector) }) as unknown as ParentNode;
const camera = meet('true', 'Kamera einschalten', 'videocam_off');

describe('the mute button of the site', () => {
  it.each([
    ['Meet in English', meet('true', 'Turn on microphone (⌘ + d)'), 'muted'],
    ['Meet in German', meet('false', 'Mikrofon ausschalten'), 'open'],
    ['Meet in another script, by its icon', meet('true', 'マイクをオンにする', 'mic_off'), 'muted'],
    ['Teams, muted', teams('mic-off'), 'muted'],
    ['Teams, open', teams('mic-volume-renderer'), 'open'],
  ])('%s', (_, one, says) => expect(micButton(page(camera, one))).toBe(says));

  it('is unknown when there is none, or one we cannot read', () => {
    expect(micButton(page())).toBeNull();
    expect(micButton(page(camera))).toBeNull();
    expect(micButton(page(teams('something-new')))).toBeNull();
    expect(micButton(page(meet('maybe', 'Microphone')))).toBeNull();
    expect(micButton(page(teams('something-new'), teams('mic-volume-renderer')))).toBeNull();
  });

  it('is muted as soon as one of several says so', () => {
    expect(micButton(page(meet('false', 'Microphone'), meet('true', 'Microphone')))).toBe('muted');
  });
});
