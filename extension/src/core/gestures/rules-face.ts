/** Expressions. */
import { dist } from '../geometry.ts';
import { all, any, atLeast, atMost, holds } from './fit.ts';
import type { Head } from './head.ts';
import type { Expression, Scene } from './measure.ts';

/** A hand at the face bends what the face model reports. */
const faceFree = (s: Scene): number => all(...s.hands.map((h) => atLeast(dist(h.palmF, { x: 0, y: 0.3 }), 0.85, 0.3)));
const withFace = (s: Scene, rule: (face: Expression) => number): number => (s.face ? all(rule(s.face), faceFree(s)) : -1);

export const jawDrop = (s: Scene): number => withFace(s, (f) => all(
  atLeast(f.jaw, 0.42, 0.2),
  // Laughing and yawning open the mouth too.
  any(atMost(f.smile, 0.4, 0.3), atLeast(f.jaw, 0.75, 0.2)), atMost(f.blink, 0.45, 0.2), atMost(f.squint, 0.4, 0.2),
));

/** The head stays with the second screen, and only the eyes come back to the camera. That is the opposite of a side eye. */
export const eyesComeBack = (gaze: number, head: Head): boolean => Math.abs(head.facing) > 0.11 && Math.sign(head.facing) !== Math.sign(gaze);

export const sideEye = (s: Scene, head: Head): number => withFace(s, (f) => all(
  // People who talk stay below 0.35 nearly all the time. A real look to the side reaches 0.8 to 1.
  atLeast(Math.abs(f.gaze), 0.58, 0.2),
  // Reading a second screen turns the head along with the eyes. Turned the other way, the eyes just
  // stay on the camera. Eyes that go all the way take the head along a little.
  atMost(Math.abs(head.turn), 0.11 + 0.3 * Math.max(0, Math.abs(f.gaze) - 0.82), 0.06),
  atMost(f.lookDown, 0.4, 0.2), atMost(f.jaw, 0.25, 0.15), atMost(f.smile, 0.6, 0.3), holds(!f.talking), holds(!eyesComeBack(f.gaze, head)),
));
