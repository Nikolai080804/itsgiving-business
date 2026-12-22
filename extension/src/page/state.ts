/** Counters and the last error of the page hook. Exposed to the page only in test builds. */
export const state = {
  engine: 'waiting' as 'waiting' | 'ready',
  frames: 0,
  composed: 0,
  timeouts: 0,
  liveCameras: 0,
  active: null as string | null,
  mic: 'none' as 'none' | 'raw' | 'mixed',
  soundsPlayed: 0,
  /** Video tracks the page made itself, and how many of them carried the camera. */
  pageTracks: 0,
  cameraPageTracks: 0,
  lastError: null as string | null,
};

export function fail(error: unknown): void {
  state.lastError = String(error).slice(0, 200);
}
