/**
 * Runs in the meeting page itself (MAIN world) before its own scripts. Wraps getUserMedia so camera
 * and, if wanted, mic pass through here. Draws nothing and makes no network requests.
 */
import type { MicPolicyMessage } from '../shared/protocol.ts';
import { SoundMixer } from './audio.ts';
import { CallMic } from './call-mic.ts';
import { EngineLink } from './engine-link.ts';
import { installOwnership } from './owners.ts';
import { fail, state } from './state.ts';
import { VideoPipe } from './video.ts';

declare const __E2E__: boolean;

const POLICY_WAIT_MS = 400;

/** Screen capture through the old getUserMedia constraints must stay untouched. */
function isScreenCapture(constraints: MediaStreamConstraints | undefined): boolean {
  const video = constraints?.video as { mandatory?: { chromeMediaSource?: string } } | boolean | undefined;
  return typeof video === 'object' && Boolean(video.mandatory?.chromeMediaSource);
}

function install(): void {
  const proto = window.MediaDevices?.prototype;
  if (!proto?.getUserMedia || !window.MediaStreamTrackProcessor || !window.MediaStreamTrackGenerator) return;

  let wrapMic: boolean | null = null;
  let policyKnown: () => void = () => {};
  const policy = new Promise<void>((resolve) => {
    policyKnown = resolve;
  });
  addEventListener('message', (event) => {
    const message = event.data as MicPolicyMessage | undefined;
    if (event.source !== window || message?.igb !== 'mic-policy') return;
    wrapMic = message.wrap === true;
    policyKnown();
  });

  installOwnership();
  const link = new EngineLink();
  const pipe = new VideoPipe(link);
  pipe.installTrackFollowing();
  const mixer = new SoundMixer();
  const callMic = new CallMic();
  link.onReady = () => {
    pipe.engineReady();
    link.send({ igb: 'mic', mode: state.mic });
  };
  link.onSound = (sound) => mixer.play(sound);
  link.onSilence = () => mixer.silence();

  /** The same stream, or one in which our tracks stand in for the camera and the mic. */
  async function standIn(stream: MediaStream): Promise<MediaStream> {
    const tracks = stream.getTracks();
    const out: MediaStreamTrack[] = [];
    if (tracks.length) window.postMessage({ igb: 'need-engine' }, location.origin);
    for (const track of tracks) {
      let result = track;
      try {
        if (track.kind === 'video') {
          link.send({ igb: 'hello' });
          result = pipe.wrap(track);
        } else {
          if (wrapMic === null) await Promise.race([policy, new Promise((r) => setTimeout(r, POLICY_WAIT_MS))]);
          const mixed = wrapMic ? await mixer.wrap(track).catch(fail) : null;
          if (mixed) result = mixed;
          else if (state.mic === 'none') state.mic = 'raw';
          link.send({ igb: 'mic', mode: state.mic });
          callMic.follow(track, result);
        }
      } catch (error) {
        fail(error);
        result = track;
      }
      out.push(result);
    }
    return out.every((track, i) => track === tracks[i]) ? stream : new MediaStream(out);
  }

  const native = proto.getUserMedia;
  proto.getUserMedia = async function getUserMedia(this: MediaDevices, constraints?: MediaStreamConstraints) {
    if (isScreenCapture(constraints)) return native.call(this, constraints);
    return standIn(await native.call(this, constraints));
  };

  // Works while the meeting page has focus, even when the browser-wide shortcut is taken.
  addEventListener(
    'keydown',
    (event) => {
      if (event.altKey && event.shiftKey && event.code === 'KeyX') {
        link.send({ igb: 'stop' });
        mixer.silence();
      }
    },
    true,
  );

  if (__E2E__) Object.assign(window, { __igb: state });
}

try {
  install();
} catch (error) {
  fail(error);
}
