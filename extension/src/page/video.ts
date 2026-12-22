// Adapted from Overreact (MIT, Taradepan R and the Overreact contributors), extension/hook.js.
//
// Carries the camera. Frames go through untouched, except while an overlay is shown.
//
// Some sites do not send the track they asked for. Meet reads the camera's frames in a worker,
// applies its own blur and writes to a track it makes itself. A meme drawn before that step would be
// blurred with the background, so this file also sits behind such tracks and draws there instead.
//
// Rule one: never break the camera. Every failure path hands the site the plain picture.
import { EngineLink } from './engine-link.ts';
import { adopt, endForPage, nativeStop, passOnMute, readerFor, type Owner } from './owners.ts';
import { paintSelfView, showSelfView, wantsSelfView } from './self-view.ts';
import { fail, state } from './state.ts';

const DETECT_EVERY_MS = 70; // about 14 looks a second while nothing is shown
const DETECT_WIDTH = 640;
const HELLO_EVERY_MS = 500;
const GIVE_UP_AFTER = 3; // looks unanswered in a row: treat the engine as gone
const ENGINE_OFF_MS = 500; // the engine asks for a pause this long only while everything is switched off
const LOOK_WHEN_OFF_MS = 1000; // often enough to notice that it was switched on
const LONG_WAIT_MS = 600; // twice as long as the link means to wait
const LEAD_MS = 1000; // no frame behind the site's processing for this long: draw on the camera again

// A track the page makes carries the camera when its frames bear the camera frames' timestamps.
// They come back the same or a few microseconds off, and not every frame matches. One match could
// be chance (a shared screen runs on the same clock); several close together are not.
const NEAR_US = 10;
const HITS_NEEDED = 4;
const HITS_WITHIN = 30;
const STAMPS_KEPT = 90;

const Processor = MediaStreamTrackProcessor;
const Generator = MediaStreamTrackGenerator;

/** The stage behind the site's own processing. */
interface Stage {
  at: number;
  latest: VideoFrame | null;
}

export class VideoPipe {
  #link: EngineLink;
  #stamps: number[] = [];
  /** How many cameras the page reads frame by frame. */
  #feeds = 0;
  #lead: Stage | null = null;
  #composing = false;
  /** In a row, since the running overlay began. */
  #missedDraws = 0;

  constructor(link: EngineLink) {
    this.#link = link;
    link.onSelfView = paintSelfView;
  }

  engineReady(): void {
    this.#missedDraws = 0;
  }

  stopOverlay(): void {
    this.#setActive(null);
  }

  /** Returns a track that carries the camera's frames, replaced by engine pictures while something is shown. */
  wrap(camera: MediaStreamTrack): MediaStreamTrack {
    const processor = new Processor({ track: camera, maxBufferSize: 2 });
    const output = new Generator({ kind: 'video' });
    const watch = this.#watcher();
    let feed: { track: MediaStreamTrackGenerator; writer: WritableStreamDefaultWriter<VideoFrame> } | null = null;
    let released = false;

    const transform = new TransformStream<VideoFrame, VideoFrame>({
      transform: async (frame, controller) => {
        state.frames++;
        if (this.#stamps.push(frame.timestamp) > STAMPS_KEPT) this.#stamps.shift();
        let out = frame;
        let forFeed: VideoFrame | null = null;
        try {
          const led = feed && this.#lead && performance.now() - this.#lead.at < LEAD_MS ? this.#lead : null;
          if (this.#composing && !camera.enabled) this.stopOverlay();
          else if (!this.#composing && camera.enabled) watch(frame);
          else if (this.#composing && !led) out = await this.#draw(frame, true);
          if (led) {
            // The site's reader gets the plain camera; this track shows the finished picture, so a preview matches the call.
            if (led.latest) out = new VideoFrame(led.latest, { timestamp: frame.timestamp, duration: frame.duration ?? undefined });
            forFeed = out === frame ? frame.clone() : frame;
          } else if (feed) {
            forFeed = out.clone();
          }
          const spare = forFeed;
          if (spare && feed) feed.writer.write(spare).catch(() => spare.close());
          else spare?.close();
        } catch (error) {
          fail(error);
          this.stopOverlay();
        }
        controller.enqueue(out);
      },
    });

    // The camera is off: the page's own reader must see its frames end, as on the track it asked for.
    const gone = () => {
      released = true;
      state.liveCameras--;
      this.stopOverlay();
      if (!feed) return;
      this.#feeds--;
      feed.writer.close().catch(() => {});
      nativeStop.call(feed.track);
      feed = null;
    };
    const owner: Owner = {
      device: camera,
      holders: new Set(),
      feed: () => {
        if (released) return null;
        if (!feed) {
          const track = new Generator({ kind: 'video' });
          feed = { track, writer: track.writable.getWriter() };
          this.#feeds++;
        }
        return feed.track;
      },
      release: () => {
        if (released) return;
        gone();
        nativeStop.call(camera);
      },
    };

    state.liveCameras++;
    camera.addEventListener('ended', () => {
      if (!released) gone();
      endForPage(owner);
    });
    passOnMute(owner);
    processor.readable
      .pipeThrough(transform)
      .pipeTo(output.writable)
      .catch((error) => {
        if (released) return; // the page stopped the camera, the pipe closing is expected
        // A frozen picture would be worse than none: end the track, so the page shows the camera as off
        // and the user can turn it on again.
        fail(error);
        owner.release();
        endForPage(owner);
      });
    return adopt(output, owner);
  }

  /**
   * Reads the page makes on our tracks get the feed; video tracks the page makes are followed. Also
   * those it makes before it asks for a camera: they may carry it later.
   */
  installTrackFollowing(): void {
    window.MediaStreamTrackProcessor = new Proxy(Processor, {
      construct(target, args: [MediaStreamTrackProcessorInit], newTarget) {
        let init = args[0];
        try {
          const track = init?.track && readerFor(init.track);
          if (track) init = { ...init, track };
        } catch (error) {
          fail(error);
          init = args[0];
        }
        return Reflect.construct(target, [init, ...args.slice(1)], newTarget) as object;
      },
    });
    const follow = (made: MediaStreamTrackGenerator) => this.#follow(made);
    window.MediaStreamTrackGenerator = new Proxy(Generator, {
      construct(target, args, newTarget) {
        const made = Reflect.construct(target, args, newTarget) as MediaStreamTrackGenerator;
        try {
          if (made.kind === 'video') follow(made);
        } catch (error) {
          fail(error);
        }
        return made;
      },
    });
  }

  /** The one place the running overlay changes. */
  #setActive(active: string | null): void {
    if (state.liveCameras === 0) active = null; // an answer that lands after the camera went off starts nothing
    if (Boolean(active) !== this.#composing) {
      showSelfView(Boolean(active));
      this.#missedDraws = 0;
    }
    this.#composing = Boolean(active);
    state.active = active;
  }

  /** While nothing is shown, sends a small copy of a frame to the engine every so often. */
  #watcher(): (frame: VideoFrame) => void {
    let checking = false;
    let nextCheckAt = 0;
    let unanswered = 0;
    return (frame) => {
      if (checking || performance.now() < nextCheckAt) return;
      if (!this.#link.ready) {
        this.#link.send({ igb: 'hello' });
        nextCheckAt = performance.now() + HELLO_EVERY_MS;
        return;
      }
      checking = true;
      const copy = frame.clone();
      const height = Math.round((DETECT_WIDTH * copy.displayHeight) / copy.displayWidth);
      createImageBitmap(copy, { resizeWidth: DETECT_WIDTH, resizeHeight: height })
        .finally(() => copy.close())
        .then((bitmap) => this.#link.ask(bitmap, { compose: false, gestures: true, selfView: false }))
        .then((reply) => {
          const pause = reply?.pauseMs ?? DETECT_EVERY_MS;
          nextCheckAt = performance.now() + (pause >= ENGINE_OFF_MS ? LOOK_WHEN_OFF_MS : pause);
          if (reply?.active) this.#setActive(reply.active);
          // Extension switched off or updated mid-call: stop sending frames until an engine answers a hello.
          unanswered = reply ? 0 : unanswered + 1;
          if (unanswered === GIVE_UP_AFTER) {
            unanswered = 0;
            this.#link.forget();
          }
        })
        .catch(fail)
        .finally(() => {
          checking = false;
        });
    };
  }

  /**
   * Returns the engine's picture for this frame, or the frame itself if there is none.
   * `plain` is false behind the site's own processing: its blur can cut into a hand, so only the
   * plain picture says whether a gesture is still held.
   */
  async #draw(frame: VideoFrame, plain: boolean): Promise<VideoFrame> {
    const bitmap = await createImageBitmap(frame);
    const asked = performance.now();
    const reply = await this.#link.ask(bitmap, { compose: true, gestures: plain, selfView: wantsSelfView() });
    // One late answer costs one plain frame. Two in a row, or no engine, end the overlay. In a hidden tab
    // the browser may let the link stop waiting only once a second: a stop that long counts as two.
    const missed = performance.now() - asked > LONG_WAIT_MS ? 2 : 1;
    this.#missedDraws = reply ? 0 : this.#missedDraws + missed;
    const tooSlow = this.#missedDraws >= 2;
    if (tooSlow) this.#link.send({ igb: 'stop' }); // end it in the engine too, do not stutter through it
    if (reply || tooSlow || !this.#link.ready) this.#setActive(reply?.active ?? null);
    if (!reply?.bitmap) return frame;
    const composed = new VideoFrame(reply.bitmap, { timestamp: frame.timestamp, duration: frame.duration ?? undefined });
    reply.bitmap.close();
    frame.close();
    state.composed++;
    return composed;
  }

  /**
   * A video track the page makes itself. The page keeps its track, but what it writes goes to a hidden
   * track first and passes through here. Frames that turn out to be the camera's get the overlay; any
   * other track's frames (a shared screen, say) go straight on.
   */
  #follow(made: MediaStreamTrackGenerator): void {
    const hidden = new Generator({ kind: 'video' });
    const frames = new Processor({ track: hidden, maxBufferSize: 2 }).readable;
    const stage: Stage = { at: 0, latest: null };
    const forget = () => {
      stage.latest?.close();
      stage.latest = null;
    };
    let carriesCamera = false;
    let hits = 0;
    let misses = 0;
    const transform = new TransformStream<VideoFrame, VideoFrame>({
      transform: async (frame, controller) => {
        let out = frame;
        try {
          if (!carriesCamera) {
            if (this.#stamps.some((stamp) => Math.abs(stamp - frame.timestamp) <= NEAR_US)) {
              if (++hits === HITS_NEEDED) {
                carriesCamera = true;
                state.cameraPageTracks++;
              }
            } else if (++misses === HITS_WITHIN) {
              hits = misses = 0;
            }
          }
          // Only while the page reads the camera through a feed: otherwise the picture already has the overlay.
          if (carriesCamera && this.#feeds) {
            this.#lead = stage;
            stage.at = performance.now();
            if (this.#composing) out = await this.#draw(frame, false);
            forget();
            if (out !== frame) stage.latest = out.clone();
          }
        } catch (error) {
          fail(error);
          this.stopOverlay();
        }
        controller.enqueue(out);
      },
    });
    const real = made.writable;
    Object.defineProperty(made, 'writable', { value: hidden.writable, configurable: true });
    state.pageTracks++;
    void frames
      .pipeThrough(transform)
      .pipeTo(real)
      .catch(() => {})
      .then(() => {
        forget();
        if (this.#lead === stage) this.#lead = null;
        nativeStop.call(hidden);
      });
  }
}
