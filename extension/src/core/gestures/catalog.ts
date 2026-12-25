/**
 * Every gesture the extension knows. The order is the priority: when a frame fits several, the first
 * one wins. Two-hand signs come before one-hand signs, hands at the head before free hands, hands
 * before faces, because a hand in the picture is the more deliberate act and also disturbs the face
 * model. Only gestures that belong to a meme are looked for, so an unused one is never in the way.
 */
const LIST = [
  { id: 'time_out', group: 'hands', holdMs: 350, label: 'Time out', how: 'Make a T with one flat hand on top of the other.' },
  { id: 'heart', group: 'hands', holdMs: 400, label: 'Heart', how: 'Form a heart with both hands, index fingers on top, thumbs below.' },
  { id: 'crossed_arms', group: 'body', holdMs: 500, label: 'Crossed arms', how: 'Raise both forearms and cross them into an X in front of you.' },
  { id: 'prayer', group: 'hands', holdMs: 500, label: 'Praying hands', how: 'Press your palms together in front of your chest, fingers up.' },
  { id: 'clap', group: 'hands', holdMs: 200, label: 'Applause', how: 'Clap in front of your chest and keep going until it appears.' },
  { id: 'hands_on_head', group: 'hands', holdMs: 450, label: 'Hands on head', how: 'Lay both hands on your hair, elbows out wide.' },
  { id: 'two_thumbs_up', group: 'hands', holdMs: 350, label: 'Two thumbs up', how: 'Point both thumbs up.' },
  { id: 'finger_guns', group: 'hands', holdMs: 350, label: 'Finger guns', how: 'Point both index fingers at the camera or to the side, thumbs up.' },
  { id: 'arms_up', group: 'body', holdMs: 400, label: 'Arms up', how: 'Throw both arms in the air, hands off your head.' },
  { id: 'facepalm', group: 'hands', holdMs: 500, label: 'Facepalm', how: 'Put one open hand over your eyes.' },
  { id: 'shrug', group: 'body', holdMs: 600, label: 'Shrug', how: 'Raise your shoulders and hold both open palms out to the sides.' },
  { id: 'fist_on_chest', group: 'hands', holdMs: 600, label: 'Fist on the chest', how: 'Beat one fist on your chest, high enough for the camera to see it.' },
  { id: 'cheers', group: 'hands', holdMs: 400, label: 'Cheers', how: 'Hold a real glass or bottle beside your cheek and laugh with your mouth open.' },
  { id: 'thumb_up', group: 'hands', holdMs: 450, label: 'Thumb up', how: 'Point one thumb up.' },
  { id: 'thumb_down', group: 'hands', holdMs: 450, label: 'Thumb down', how: 'Point one thumb down.' },
  { id: 'point_up', group: 'hands', holdMs: 600, label: 'Point up', how: 'Raise one index finger beside your head.' },
  { id: 'point', group: 'hands', holdMs: 450, label: 'Point', how: 'Point one index finger at the screen or to the side.' },
  { id: 'stop_palm', group: 'hands', holdMs: 600, label: 'Stop', how: 'Hold one flat palm toward the camera.' },
  { id: 'victory', group: 'hands', holdMs: 500, label: 'Victory', how: 'Show a V with index and middle finger.' },
  { id: 'jaw_drop', group: 'face', holdMs: 600, label: 'Jaw drop', how: 'Open your mouth wide and keep it open.' },
  { id: 'side_eye', group: 'face', holdMs: 900, label: 'Side eye', how: 'Keep your head still and look far to one side.' },
] as const;

export type GestureId = (typeof LIST)[number]['id'];

export interface GestureInfo {
  id: GestureId;
  label: string;
  /** Instruction for the user. */
  how: string;
  group: 'hands' | 'face' | 'body';
  /** How long the pose must be held at normal sensitivity. */
  holdMs: number;
}

export const GESTURES: readonly GestureInfo[] = LIST;

/** Gestures of version 1 that have a successor. The others are gone. */
const RENAMED = new Map<string, GestureId>([['hands_up', 'arms_up'], ['fist_pump', 'arms_up'], ['chest_thump', 'fist_on_chest'], ['hands_behind_head', 'hands_on_head']]);

/** A stored gesture as it is called today, null when it no longer exists. */
export function gestureToday(stored: string | null): GestureId | null {
  if (stored === null) return null;
  return RENAMED.get(stored) ?? LIST.find((one) => one.id === stored)?.id ?? null;
}
