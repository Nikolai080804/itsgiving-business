/** Which landmarks belong together, in MediaPipe's numbering. For the technical view and the pose drawings. */

/** Thumb, the four fingers, and the knuckles across the palm. */
export const HAND_BONES: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [0, 17, 18, 19, 20],
  [5, 9, 13, 17],
];
export const FINGERTIPS: readonly number[] = [4, 8, 12, 16, 20];

/** Shoulder, elbow, wrist. The person's left arm first. */
export const ARMS: readonly (readonly [number, number, number])[] = [
  [11, 13, 15],
  [12, 14, 16],
];

/** The lines a face is recognised by. The model reports 478 points, these are drawn a little stronger. */
export const FACE_LINES: readonly (readonly number[])[] = [
  // outline, from the top of the forehead round by the person's left
  [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10],
  [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466, 263],
  [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 33],
  [300, 293, 334, 296, 336],
  [70, 63, 105, 66, 107],
  [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185, 61],
];

/** What the rules measure with: outer corners of the eyes and the chin (see core/gestures/head.ts). */
export const EYE_CORNERS: readonly [number, number] = [33, 263];
export const CHIN = 152;
