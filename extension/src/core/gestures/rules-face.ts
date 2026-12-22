/** Expressions. Sigmas above the user's own resting face plus a raw floor, as in its_giving_v2.py. */
import { dist } from '../geometry.ts';
import { all, any, atLeast, atMost, holds } from './fit.ts';
import type { Head } from './head.ts';
import type { Expression, Scene } from './measure.ts';

/** A hand at the face bends what the face model reports. */
const faceFree = (s: Scene): number => all(...s.hands.map((h) => atLeast(dist(h.palmF, { x: 0, y: 0.3 }), 0.85, 0.3)));
const withFace = (s: Scene, rule: (face: Expression) => number): number => (s.face ? all(rule(s.face), faceFree(s)) : -1);

export const jawDrop = (s: Scene): number => withFace(s, (f) => all(
  atLeast(f.zJaw, 6, 3), atLeast(f.jaw, 0.42, 0.2),
  // Laughing and yawning open the mouth too.
  any(atMost(f.smile, 0.4, 0.3), atLeast(f.jaw, 0.75, 0.2)), atMost(f.blink, 0.45, 0.2), atMost(f.squint, 0.4, 0.2),
));

export const squint = (s: Scene, head: Head): number => withFace(s, (f) => {
  // Without a calibration the bar is higher: many faces rest at 0.3 to 0.6 on this channel.
  const [turned, straight] = s.generic ? [0.6, 0.7] : [0.3, 0.45];
  return all(
    any(
      all(atLeast(Math.abs(head.turn), 0.12, 0.08), atLeast(f.zSquint, 4, 3), atLeast(f.squint, turned, 0.2)),
      all(atLeast(f.zSquint, 6, 3), atLeast(f.squint, straight, 0.2), atLeast(f.brow, 0.3, 0.2)),
    ),
    atMost(f.smile, 0.25, 0.2), atMost(f.lookDown, 0.4, 0.2), atMost(f.blink, 0.6, 0.2), atMost(f.jaw, 0.25, 0.2), holds(!f.talking),
  );
});

export const sideEye = (s: Scene, head: Head): number => withFace(s, (f) => all(
  atLeast(Math.abs(f.gaze), 0.78, 0.2),
  // Reading a second screen turns the head along with the eyes. Turned the other way, the eyes just
  // stay on the camera.
  atMost(Math.abs(head.turn), 0.08, 0.06),
  atMost(f.lookDown, 0.4, 0.2), atMost(f.jaw, 0.25, 0.15), atMost(f.smile, 0.6, 0.3), holds(!f.talking),
));

export const disgust = (s: Scene): number => withFace(s, (f) => all(
  any(
    all(atLeast(f.zSneer, 4.5, 2.5), atLeast(f.sneer, 0.06, 0.05)),
    all(atLeast(f.zDisgust, 14, 6), atLeast(f.sneer, 0.03, 0.03)),
  ),
  atMost(f.smile, 0.35, 0.25), holds(!f.talking),
));

export const fakeSmile = (s: Scene): number => withFace(s, (f) => all(
  atLeast(f.smile, 0.62, 0.2), atLeast(f.zSmile, 8, 4),
  // Real smiles reach the eyes and keep moving.
  atMost(f.squint, 0.25, 0.12), atMost(f.jaw, 0.12, 0.1), atMost(f.restless, 0.12, 0.1), holds(!f.talking),
));

export const asleep = (s: Scene, head: Head): number => withFace(s, (f) => all(
  atLeast(f.blink, 0.6, 0.2), holds(f.lidsShut), atMost(f.jaw, 0.4, 0.3), atMost(f.smile, 0.5, 0.3),
  // Reading notes on the table looks like closed eyes, but the head is bent down.
  atMost(head.nod, 0.1, 0.06),
));
