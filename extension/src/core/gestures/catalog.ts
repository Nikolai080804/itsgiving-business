/**
 * Every gesture the extension knows. The order is the priority: when a frame
 * fits several, the first one wins. Two-hand signs come before one-hand signs,
 * hands at the head before free hands, hands before faces, because a hand in
 * the picture is the more deliberate act and also disturbs the face model.
 */
const LIST = [
  { id: 'time_out', group: 'hands', holdMs: 400, label: 'Time out', how: 'Make a T with one flat hand on top of the other.' },
  { id: 'rhombus', group: 'hands', holdMs: 600, label: 'Merkel rhombus', how: 'Touch your index fingers and thumbs together in front of your chest, fingers pointing down.' },
  { id: 'heart', group: 'hands', holdMs: 400, label: 'Heart', how: 'Form a heart with both hands, index fingers on top, thumbs below.' },
  { id: 'crossed_arms', group: 'body', holdMs: 500, label: 'Crossed arms', how: 'Raise both forearms and cross them into an X in front of you.' },
  { id: 'prayer', group: 'hands', holdMs: 500, label: 'Praying hands', how: 'Press your palms together in front of your chest, fingers up.' },
  { id: 'hands_up', group: 'hands', holdMs: 600, label: 'Hands up', how: 'Raise both open palms wide beside your head.' },
  { id: 'hands_on_head', group: 'hands', holdMs: 500, label: 'Hands on head', how: 'Put both hands on top of your head.' },
  { id: 'hands_behind_head', group: 'body', holdMs: 900, label: 'Hands behind head', how: 'Lean back with both hands behind your head, elbows out.' },
  { id: 'cover_mouth', group: 'hands', holdMs: 600, label: 'Hand over mouth', how: 'Cover your mouth with a flat hand.' },
  { id: 'facepalm', group: 'hands', holdMs: 500, label: 'Facepalm', how: 'Put one open hand over your eyes.' },
  { id: 'phone', group: 'hands', holdMs: 600, label: 'Phone call', how: 'Hold thumb and little finger to your ear like a phone.' },
  { id: 'temple_tap', group: 'hands', holdMs: 500, label: 'Tap the temple', how: 'Tap your temple with one index finger.' },
  { id: 'chin_stroke', group: 'hands', holdMs: 1000, label: 'Stroke the chin', how: 'Hold your chin between thumb and index finger.' },
  { id: 'shush', group: 'hands', holdMs: 500, label: 'Shush', how: 'Put one upright index finger on your lips.' },
  { id: 'nose_pinch', group: 'hands', holdMs: 600, label: 'Pinch the nose', how: 'Pinch your nose with thumb and index finger.' },
  { id: 'finger_guns', group: 'hands', holdMs: 400, label: 'Finger guns', how: 'Point sideways with your index finger, thumb up.' },
  { id: 'money_rub', group: 'hands', holdMs: 200, label: 'Money', how: 'Rub your thumb against your fingertips, fingers pointing up.' },
  { id: 'shrug', group: 'body', holdMs: 600, label: 'Shrug', how: 'Raise your shoulders and hold both open palms out to the sides.' },
  { id: 'thumb_up', group: 'hands', holdMs: 500, label: 'Thumbs up', how: 'Make a fist and point your thumb up.' },
  { id: 'thumb_down', group: 'hands', holdMs: 500, label: 'Thumbs down', how: 'Make a fist and point your thumb down.' },
  { id: 'point_up', group: 'hands', holdMs: 600, label: 'Point up', how: 'Raise one index finger beside your head.' },
  { id: 'stop_palm', group: 'hands', holdMs: 600, label: 'Stop', how: 'Hold one flat palm toward the camera.' },
  { id: 'fist_pump', group: 'hands', holdMs: 500, label: 'Raised fist', how: 'Raise a closed fist beside your head.' },
  { id: 'chest_thump', group: 'body', holdMs: 100, label: 'Beat the chest', how: 'Beat your chest twice with your fist.' },
  { id: 'victory', group: 'hands', holdMs: 500, label: 'Victory', how: 'Show a V with index and middle finger.' },
  { id: 'jaw_drop', group: 'face', holdMs: 600, label: 'Jaw drop', how: 'Open your mouth wide and keep it open.' },
  { id: 'squint', group: 'face', holdMs: 900, label: 'Suspicious look', how: 'Turn your head a little and narrow your eyes.' },
  { id: 'side_eye', group: 'face', holdMs: 1100, label: 'Side eye', how: 'Keep your head still and look far to one side.' },
  { id: 'disgust', group: 'face', holdMs: 500, label: 'Disgust', how: 'Scrunch your nose and pull up your upper lip.' },
  { id: 'fake_smile', group: 'face', holdMs: 1200, label: 'Fake smile', how: 'Freeze in a wide smile without smiling with your eyes.' },
  { id: 'asleep', group: 'face', holdMs: 2500, label: 'Asleep', how: 'Close your eyes for about three seconds.' },
  { id: 'left_frame', group: 'body', holdMs: 1500, label: 'Gone', how: 'Leave the picture for two seconds.' },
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
