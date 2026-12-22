import { describe, expect, it, vi } from 'vitest';
import { MAX_MISSED, Pulse } from '../../../src/bridge/pulse.ts';

function setup() {
  const frame = { isConnected: true };
  const ask = vi.fn();
  return { frame, ask, pulse: new Pulse(frame, ask) };
}
const beats = (pulse: Pulse, count: number) => Array.from({ length: count }, () => pulse.beat());

describe('Pulse', () => {
  it('asks at every beat and is content with a frame that answers', () => {
    const { pulse, ask } = setup();
    for (let i = 0; i < MAX_MISSED * 3; i++) {
      expect(pulse.beat()).toBe('alive');
      pulse.answered();
    }
    expect(ask).toHaveBeenCalledTimes(MAX_MISSED * 3);
  });

  it('notices at the next beat that the site has removed the frame', () => {
    const { pulse, frame } = setup();
    pulse.answered();
    frame.isConnected = false;
    expect(pulse.beat()).toBe('lost');
  });

  it('gives up on a frame that has crashed, but not on one that is only busy', () => {
    const { pulse } = setup();
    pulse.answered();
    expect(beats(pulse, MAX_MISSED)).not.toContain('lost');
    pulse.answered(); // back after loading a model
    expect(beats(pulse, MAX_MISSED)).not.toContain('lost');
    expect(pulse.beat()).toBe('lost');
  });

  it('waits as long as it takes for a frame that is still starting', () => {
    const { pulse } = setup();
    expect(beats(pulse, MAX_MISSED * 5)).not.toContain('lost');
  });
});
