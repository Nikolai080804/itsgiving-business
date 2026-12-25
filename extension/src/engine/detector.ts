// Adapted from Overreact (MIT, Taradepan R and the Overreact contributors), src/tracker.js.
/**
 * MediaPipe Tasks Vision: face with expressions, hands with shapes, body, and a person mask, all on
 * this computer. Runtime and models come with the extension, never from a CDN.
 */
import './quiet.ts'; // must stay first
import {
  FaceLandmarker,
  FilesetResolver,
  GestureRecognizer,
  ImageSegmenter,
  PoseLandmarker,
  type NormalizedLandmark,
  type WasmFileset,
} from '@mediapipe/tasks-vision';
import { isGhost, isTwin } from '../core/ghosts.ts';
import type { HandShape, Pt, RawBody, RawFace, RawFrame, RawHand } from '../core/types.ts';
import { Pace, type Detector, type Parts } from './pace.ts';

type Delegate = 'GPU' | 'CPU';
const WARM_UP = { width: 640, height: 360 };
/** Twice what the person model looks at. */
const PERSON_WIDTH = 512;
/** At most this often the hand model is made to forget what it follows. */
const FORGET_EVERY_MS = 800;
/** One hand found twice for this long will not sort itself out. */
const TWINS_LAST_MS = 400;

export class MediaPipeDetector implements Detector {
  #url: (path: string) => string;
  #shrunk: OffscreenCanvas | null = null;
  #face: FaceLandmarker | null = null;
  #hands: GestureRecognizer | null = null;
  #body: PoseLandmarker | null = null;
  #person: ImageSegmenter | null = null;
  #loading: Promise<void> | null = null;
  #lastTs = 0;
  #pace = new Pace();
  #lastBody: RawBody | null = null;
  #blank = new OffscreenCanvas(WARM_UP.width, WARM_UP.height);
  #forgotAt = -Infinity;
  #twinsSince: number | null = null;
  state: Detector['state'] = 'idle';

  /** url: address of a file in the extension, for models/ and wasm/. */
  constructor(url: (path: string) => string) {
    this.#url = url;
  }

  get averageMs(): number {
    return this.#pace.averageMs;
  }

  /** Loads once. After a failure the next call tries again. */
  load(): Promise<void> {
    this.#loading ??= this.#load().catch((error: unknown) => {
      this.#drop();
      this.state = 'failed';
      this.#loading = null;
      throw error;
    });
    return this.#loading;
  }

  look(source: ImageBitmap | OffscreenCanvas, now: number, parts: Parts): RawFrame {
    const { width, height } = source;
    const ts = this.#timestamp(now);
    const started = performance.now();
    const face = parts.face && this.#face ? readFace(this.#face, source, ts) : null;
    const found = parts.hands && this.#hands ? readHands(this.#hands, source, ts) : [];
    const hands = found.filter((hand) => !isGhost(hand, face));
    if (hands.length < found.length || this.#twinsStay(hands, face, now)) this.#forgetHands(now);
    const restMs = performance.now() - started;
    let bodyMs: number | null = null;
    if (!parts.body) this.#lastBody = null;
    else if (this.#body && this.#pace.bodyIsDue(hands.length > 0, now)) {
      const bodyStarted = performance.now();
      this.#lastBody = readBody(this.#body, source, ts);
      bodyMs = performance.now() - bodyStarted;
    }
    if (parts.face && parts.hands) this.#pace.add(restMs, bodyMs);
    return { ts, w: width, h: height, face, hands, body: this.#lastBody };
  }

  /** Both places are taken by one hand, so the other one is never looked for. */
  #twinsStay(hands: RawHand[], face: RawFace | null, now: number): boolean {
    const [a, b] = hands;
    this.#twinsSince = a && b && isTwin(a, b, face) ? (this.#twinsSince ?? now) : null;
    return this.#twinsSince !== null && now - this.#twinsSince >= TWINS_LAST_MS;
  }

  /** The model follows two hands at most and would keep the one it made up. In an empty picture it loses both. */
  #forgetHands(now: number): void {
    if (now - this.#forgotAt < FORGET_EVERY_MS) return;
    this.#forgotAt = now;
    this.#hands?.recognizeForVideo(this.#blank, this.#timestamp(now));
  }

  /** Calls use() with the confidence per pixel, 1 = person. The data is valid only during the call. */
  person(
    source: ImageBitmap | OffscreenCanvas,
    now: number,
    use: (mask: Float32Array, width: number, height: number) => void,
  ): boolean {
    if (!this.#person) return false;
    let used = false;
    this.#person.segmentForVideo(this.#small(source), this.#timestamp(now), (result) => {
      const mask = result.confidenceMasks?.[0];
      if (!mask) return;
      use(mask.getAsFloat32Array(), mask.width, mask.height);
      used = true;
    });
    return used;
  }

  /** The mask comes back as large as the picture, and every pixel of it costs time. The model itself sees even less. */
  #small(source: ImageBitmap | OffscreenCanvas): ImageBitmap | OffscreenCanvas {
    if (source.width <= PERSON_WIDTH) return source;
    const [w, h] = [PERSON_WIDTH, Math.round((source.height * PERSON_WIDTH) / source.width)];
    const small = this.#shrunk?.width === w && this.#shrunk.height === h ? this.#shrunk : new OffscreenCanvas(w, h);
    this.#shrunk = small;
    small.getContext('2d')?.drawImage(source, 0, 0, w, h);
    return small;
  }

  close(): void {
    this.#drop();
    this.#loading = null;
    this.state = 'idle';
  }

  async #load(): Promise<void> {
    this.state = 'loading';
    const files = await FilesetResolver.forVisionTasks(this.#url('wasm'));
    // One after the other: the loader script leaves its factory in a global, and this keeps the memory peak low.
    this.#face = await this.#create('face_landmarker.task', (o) =>
      FaceLandmarker.createFromOptions(files, { ...o, numFaces: 1, outputFaceBlendshapes: true }),
    );
    this.#hands = await this.#create('gesture_recognizer.task', (o) =>
      GestureRecognizer.createFromOptions(files, { ...o, numHands: 2 }),
    );
    this.#body = await this.#create('pose_landmarker_lite.task', (o) =>
      PoseLandmarker.createFromOptions(files, { ...o, numPoses: 1 }),
    );
    // The first look compiles the GPU programs. Do it now, so that the first meme does not stall.
    const blank = this.#blank;
    blank.getContext('2d')?.fillRect(0, 0, WARM_UP.width, WARM_UP.height);
    this.look(blank, performance.now(), { face: true, hands: true, body: true });
    this.#pace = new Pace();
    this.#lastBody = null;
    this.state = 'ready';
    void this.#loadPerson(files, blank);
  }

  /** The mask is an extra: memes work without it, so it comes last and may fail. */
  async #loadPerson(files: WasmFileset, blank: OffscreenCanvas): Promise<void> {
    try {
      const made = await this.#create('selfie_segmenter.tflite', (o) =>
        ImageSegmenter.createFromOptions(files, { ...o, outputConfidenceMasks: true, outputCategoryMask: false }),
      );
      if (this.state !== 'ready') return made.close();
      this.#person = made;
      this.person(blank, performance.now(), () => {});
    } catch (error) {
      this.#person = null;
      console.warn('The person mask is not available.', error);
    }
  }

  /** On the graphics card, or on the processor when that does not work. */
  async #create<T>(
    model: string,
    make: (options: { baseOptions: { modelAssetPath: string; delegate: Delegate }; runningMode: 'VIDEO' }) => Promise<T>,
  ): Promise<T> {
    const options = (delegate: Delegate) => ({
      baseOptions: { modelAssetPath: this.#url(`models/${model}`), delegate },
      runningMode: 'VIDEO' as const,
    });
    try {
      return await make(options('GPU'));
    } catch {
      return make(options('CPU'));
    }
  }

  /** MediaPipe refuses a timestamp that is not larger than the one before. */
  #timestamp(now: number): number {
    this.#lastTs = Math.max(this.#lastTs + 1, Math.round(now));
    return this.#lastTs;
  }

  #drop(): void {
    for (const task of [this.#face, this.#hands, this.#body, this.#person]) {
      try {
        task?.close();
      } catch {
        // a task whose GPU context is lost cannot be closed properly
      }
    }
    this.#face = this.#hands = this.#body = this.#person = null;
    this.#lastBody = null;
  }
}

const toPixels = (points: NormalizedLandmark[], source: { width: number; height: number }): Pt[] =>
  points.map(({ x, y }) => ({ x: x * source.width, y: y * source.height }));

function readFace(task: FaceLandmarker, source: ImageBitmap | OffscreenCanvas, ts: number): RawFace | null {
  const { faceLandmarks, faceBlendshapes } = task.detectForVideo(source, ts);
  const points = faceLandmarks[0];
  if (!points) return null;
  const shapes = Object.fromEntries((faceBlendshapes[0]?.categories ?? []).map((c) => [c.categoryName, c.score]));
  return { pts: toPixels(points, source), shapes };
}

function readHands(task: GestureRecognizer, source: ImageBitmap | OffscreenCanvas, ts: number): RawHand[] {
  const { landmarks, worldLandmarks, handedness, gestures } = task.recognizeForVideo(source, ts);
  return landmarks.map((points, i) => {
    const shape = gestures[i]?.[0];
    return {
      pts: toPixels(points, source),
      space: (worldLandmarks[i] ?? []).map(({ x, y, z }) => ({ x: x * 100, y: y * 100, z: z * 100 })),
      // The picture is not mirrored, so MediaPipe's side is the person's own.
      side: handedness[i]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right',
      shape: (shape?.categoryName || 'None') as HandShape,
      shapeScore: shape?.score ?? 0,
    };
  });
}

function readBody(task: PoseLandmarker, source: ImageBitmap | OffscreenCanvas, ts: number): RawBody | null {
  const result = task.detectForVideo(source, ts);
  const points = result.landmarks[0];
  if (!points) return null;
  return { pts: toPixels(points, source), visibility: points.map((point) => point.visibility) };
}
