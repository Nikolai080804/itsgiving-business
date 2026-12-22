import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asTrack, Device, FakeFrame, FakeProcessor, FakeTrack, settle } from './fakes.ts';
import type { EngineLink } from '../../../src/page/engine-link.ts';
import { installOwnership } from '../../../src/page/owners.ts';
import { state } from '../../../src/page/state.ts';
import { VideoPipe } from '../../../src/page/video.ts';
import type { HookMessage } from '../../../src/shared/protocol.ts';

installOwnership();

let now: number;
/** The engine as the page sees it. */
let engine: { active: string | null; answers: boolean; waitMs: number; pauseMs?: number; asked: boolean[]; got: HookMessage['igb'][] };
let pipe: VideoPipe;
let camera: Device;

function link(): EngineLink {
  return {
    ready: true,
    forget() {},
    send: (message: HookMessage) => {
      engine.got.push(message.igb);
      if (message.igb === 'stop') engine.active = null;
      return true;
    },
    ask: async (_: ImageBitmap, o: { compose: boolean }) => {
      engine.asked.push(o.compose);
      if (!engine.answers && o.compose) {
        now += engine.waitMs;
        return null;
      }
      const { active, pauseMs } = engine;
      return { igb: 'result', id: 1, active, pauseMs, ...(o.compose && active && { bitmap: { picture: active, close() {} } }) };
    },
  } as unknown as EngineLink;
}

/** Collects what a track shows. */
function show(track: MediaStreamTrack): { pictures: string[]; ended: boolean } {
  const shown = { pictures: [] as string[], ended: false };
  void new FakeProcessor({ track: track as unknown as FakeTrack }).readable
    .pipeTo(new WritableStream({ write: (frame) => (shown.pictures.push(frame.picture), frame.close()) }))
    .then(() => (shown.ended = true));
  return shown;
}
async function film(count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    now += 33;
    camera.send(new FakeFrame(now * 1000, 'plain'));
    await settle();
  }
}

beforeEach(() => {
  now = 10_000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  FakeFrame.open.clear();
  Object.assign(state, { liveCameras: 0, pageTracks: 0, cameraPageTracks: 0, active: null, lastError: null });
  engine = { active: null, answers: true, waitMs: 300, asked: [], got: [] };
  pipe = new VideoPipe(link());
  camera = new Device('video', { width: 1280, height: 720 });
});
afterEach(() => void vi.restoreAllMocks());

describe('the camera', () => {
  it('passes through, shows the meme while there is one, and leaves no picture open', async () => {
    const shown = show(pipe.wrap(asTrack(camera)));
    await film(4);
    engine.active = 'meme';
    await film(8);
    engine.active = null;
    await film(4);
    expect(shown.pictures).toHaveLength(16);
    expect(shown.pictures.slice(0, 4)).toEqual(Array(4).fill('plain'));
    expect(shown.pictures).toContain('meme');
    expect(shown.pictures.at(-1)).toBe('plain');
    expect(FakeFrame.open.size).toBe(0);
    expect(state.lastError).toBeNull();
  });

  it('ends for everybody when it is unplugged, and is released when the page stops it', async () => {
    const shown = show(pipe.wrap(asTrack(camera)));
    camera.unplug();
    await settle();
    expect([shown.ended, state.liveCameras]).toEqual([true, 0]);

    camera = new Device('video');
    pipe.wrap(asTrack(camera)).stop();
    await settle();
    expect([camera.readyState, state.liveCameras, state.lastError]).toEqual(['ended', 0, null]);
  });
});

describe('an engine that is too slow', () => {
  const stops = () => engine.got.filter((one) => one === 'stop').length;

  it.each([
    ['two late answers in a row', 300, 2],
    ['one very late answer, as in a hidden tab', 1000, 1],
  ])('is told to stop after %s, for the second meme as for the first', async (_, waitMs, draws) => {
    const shown = show(pipe.wrap(asTrack(camera)));
    Object.assign(engine, { answers: false, waitMs });
    for (const round of [1, 2, 3]) {
      engine.active = 'meme';
      engine.asked = [];
      await film(12);
      expect(engine.asked.filter(Boolean)).toHaveLength(draws);
      expect([stops(), state.active]).toEqual([round, null]);
    }
    expect(shown.pictures).toEqual(Array(36).fill('plain'));
  });

  it('may miss one picture now and then', async () => {
    const shown = show(pipe.wrap(asTrack(camera)));
    engine.active = 'meme';
    await film(5);
    engine.answers = false;
    await film(1);
    engine.answers = true;
    await film(5);
    expect(stops()).toBe(0);
    expect(shown.pictures.at(-1)).toBe('meme');
  });
});

it('looks once a second while everything is switched off', async () => {
  pipe.wrap(asTrack(camera));
  engine.pauseMs = 500;
  await film(92); // about three seconds
  expect(engine.asked.length).toBeLessThanOrEqual(4);
  expect(engine.asked.length).toBeGreaterThanOrEqual(3);
});

describe('a page that handles the camera like Meet', () => {
  const { MediaStreamTrackProcessor: Processor, MediaStreamTrackGenerator: Generator } = window;
  beforeEach(() => pipe.installTrackFollowing());
  afterEach(() => void Object.assign(globalThis, { MediaStreamTrackProcessor: Processor, MediaStreamTrackGenerator: Generator }));

  /** Reads the camera, blurs it, writes to a track of its own. */
  function blur(track: MediaStreamTrack): MediaStreamTrack {
    const made = new MediaStreamTrackGenerator({ kind: 'video' });
    void new MediaStreamTrackProcessor({ track }).readable
      .pipeThrough(
        new TransformStream<VideoFrame, VideoFrame>({
          transform(frame, controller) {
            controller.enqueue(new FakeFrame(frame.timestamp, `blurred ${(frame as unknown as FakeFrame).picture}`) as unknown as VideoFrame);
            frame.close();
          },
        }),
      )
      .pipeTo(made.writable)
      .catch(() => {});
    return made;
  }

  it('gets the meme behind its own effect, and nothing stays open', async () => {
    const shown = show(blur(pipe.wrap(asTrack(camera))));
    await film(8);
    engine.active = 'meme';
    await film(8);
    expect(shown.pictures).toContain('meme');
    expect(shown.pictures).not.toContain('blurred meme');
    engine.active = null;
    await film(4);
    expect(shown.pictures.at(-1)).toBe('blurred plain');
    expect(FakeFrame.open.size).toBe(0);
  });

  it('sees black on a track that is off, although a preview is still on', async () => {
    const track = pipe.wrap(asTrack(camera));
    const preview = show(track.clone());
    const sent = show(blur(track));
    await film(2);
    track.enabled = false;
    await film(2);
    expect(sent.pictures).toEqual(['blurred plain', 'blurred plain', 'blurred black', 'blurred black']);
    expect(preview.pictures).toEqual(Array(4).fill('plain'));
    track.stop();
    await film(2);
    expect([sent.ended, preview.ended]).toEqual([true, false]);
  });

  it('is followed from the start, because a site may make its track before it asks for the camera', () => {
    new MediaStreamTrackGenerator({ kind: 'video' });
    expect(state.pageTracks).toBe(1);
  });
});
