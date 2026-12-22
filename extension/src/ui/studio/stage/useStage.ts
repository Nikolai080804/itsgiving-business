/** Camera plus engine for as long as a page needs them. The camera goes off with the page. */
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { RawFace } from '../../../core/types.ts';
import type { EngineStatus } from '../../../shared/protocol.ts';
import { StageAudio } from './audio.ts';
import type { Format } from './crop.ts';
import { cutCamera } from './cut.ts';
import { LocalEngine, type Numbers } from './local-engine.ts';

const LOOK_EVERY_MS = 100;
/** A tall cut keeps a third of the width, so it starts from a larger picture. */
const CAMERA: Record<Format, MediaTrackConstraints> = {
  '16:9': { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
  '9:16': { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
};

export type CameraState = 'off' | 'starting' | 'on' | 'blocked' | 'missing' | 'busy' | 'failed';

export const CAMERA_PROBLEMS: Partial<Record<CameraState, string>> = {
  blocked: 'Chrome may not use your camera here. Click the camera icon in the address bar and allow it.',
  missing: 'No camera found. Plug one in and try again.',
  busy: 'Another program is using the camera. Close it and try again.',
  failed: 'The camera did not start. Try again.',
};

function stateFor(error: unknown): CameraState {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'blocked';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing';
  return name === 'NotReadableError' || name === 'AbortError' ? 'busy' : 'failed';
}

interface Running {
  engine: LocalEngine;
  video: MediaStreamTrack;
  device: MediaStreamTrack;
}

export interface Stage {
  camera: CameraState;
  /** The finished picture, null while the camera is off. */
  video: MediaStreamTrack | null;
  engine: LocalEngine | null;
  audio: StageAudio;
  status: EngineStatus | null;
  numbers: Numbers;
  start: () => Promise<void>;
  stop: () => void;
  /** Gets every face the detector sees. One listener at a time. */
  watchFace: (listener: ((face: RawFace | null) => void) | null) => void;
}

export function useStage(format: Format = '16:9'): Stage {
  const [camera, setCamera] = useState<CameraState>('off');
  const [running, setRunning] = useState<Running | null>(null);
  const [status, setStatus] = useState<EngineStatus | null>(null);
  const [numbers, setNumbers] = useState<Numbers>({});
  const audio = useRef<StageAudio>();
  audio.current ??= new StageAudio();
  const faceListener = useRef<((face: RawFace | null) => void) | null>(null);
  const latest = useRef<Numbers>({});
  const now = useRef<Running | null>(null);
  /** Goes up with every start and stop, so a camera that opens too late is closed again. */
  const round = useRef(0);
  const wanted = useRef(format);
  wanted.current = format;

  const stop = useCallback(() => {
    round.current++;
    now.current?.engine.close();
    now.current?.device.stop();
    now.current = null;
    setRunning(null);
    setStatus(null);
    setCamera('off');
  }, []);

  const start = useCallback(async () => {
    if (now.current) return;
    const mine = ++round.current;
    setCamera('starting');
    audio.current!.start();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: CAMERA[wanted.current] });
      const device = stream.getVideoTracks()[0]!;
      if (mine !== round.current) return device.stop();
      const engine = new LocalEngine({
        onSound: (sound) => audio.current!.play(sound),
        onSilence: () => audio.current!.silence(),
        onLook: (face, seen) => {
          latest.current = seen;
          faceListener.current?.(face);
        },
      });
      const video = engine.run(cutCamera(device, () => wanted.current));
      device.addEventListener('ended', stop);
      now.current = { engine, video, device };
      setRunning(now.current);
      setCamera('on');
    } catch (error) {
      if (mine === round.current) setCamera(stateFor(error));
    }
  }, [stop]);

  useEffect(() => {
    // A camera that cannot do it keeps its size.
    running?.device.applyConstraints(CAMERA[format]).catch(() => {});
  }, [running, format]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setStatus(running.engine.status());
      setNumbers(latest.current);
    }, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => {
    addEventListener('pagehide', stop);
    return () => {
      removeEventListener('pagehide', stop);
      stop();
      audio.current?.close();
    };
  }, [stop]);

  const watchFace = useCallback((listener: ((face: RawFace | null) => void) | null) => {
    faceListener.current = listener;
  }, []);

  return {
    camera,
    video: running?.video ?? null,
    engine: running?.engine ?? null,
    audio: audio.current,
    status,
    numbers,
    start,
    stop,
    watchFace,
  };
}
