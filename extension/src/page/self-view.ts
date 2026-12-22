// Adapted from Overreact (MIT, Taradepan R and the Overreact contributors), extension/hook.js.
//
// Meeting sites show you your own picture mirrored, which would mirror the text on a meme. While
// something is shown, each mirrored video is covered by a canvas with a second picture the engine
// drew for the mirror image: you stay mirrored and the text reads right. A video the canvas cannot
// be laid exactly over is turned round instead, so there you see what everyone else sees.
//
// A canvas must never outlive its overlay: it would look like a frozen camera.
import { fail } from './state.ts';

const covers = new Map<HTMLVideoElement, HTMLCanvasElement>();
/** Turned videos and the inline transform they had, as [value, priority]. */
const turned = new Map<HTMLVideoElement, [string, string]>();

const COPIED_STYLES = ['object-fit', 'object-position', 'border-radius', 'transform-origin', 'z-index', 'opacity', 'visibility'];

export const wantsSelfView = (): boolean => covers.size > 0;

function isMirrored(element: Element): boolean {
  let flips = 0;
  for (let e: Element | null = element; e; e = e.parentElement) {
    const { transform } = getComputedStyle(e);
    if (transform === 'none') continue;
    const m = new DOMMatrixReadOnly(transform);
    if (m.a * m.d - m.b * m.c < 0) flips++;
  }
  return flips % 2 === 1;
}

function unmirrored(video: HTMLVideoElement): string {
  const own = getComputedStyle(video).transform;
  return own === 'none' ? 'scaleX(-1)' : `${own} scaleX(-1)`;
}

const sameBox = (a: DOMRect, b: DOMRect): boolean =>
  (['left', 'top', 'width', 'height'] as const).every((side) => Math.abs(a[side] - b[side]) <= 1);

/** Lays the canvas over the video as its next sibling. False when it does not end up exactly there. */
function place(video: HTMLVideoElement, canvas: HTMLCanvasElement): boolean {
  const look = getComputedStyle(video);
  const { style } = canvas;
  for (const name of COPIED_STYLES) style.setProperty(name, look.getPropertyValue(name));
  Object.assign(style, {
    position: 'absolute',
    margin: '0',
    pointerEvents: 'none',
    transform: unmirrored(video),
    left: `${video.offsetLeft}px`,
    top: `${video.offsetTop}px`,
    width: `${video.offsetWidth}px`,
    height: `${video.offsetHeight}px`,
  });
  if (!canvas.isConnected) video.after(canvas);
  // The offsets are right when both hang from the same positioned parent. Otherwise move by what is left over.
  const box = video.getBoundingClientRect();
  const now = canvas.getBoundingClientRect();
  style.left = `${video.offsetLeft + box.left - now.left}px`;
  style.top = `${video.offsetTop + box.top - now.top}px`;
  return sameBox(box, canvas.getBoundingClientRect());
}

function turn(video: HTMLVideoElement): void {
  turned.set(video, [video.style.getPropertyValue('transform'), video.style.getPropertyPriority('transform')]);
  video.style.setProperty('transform', unmirrored(video), 'important');
}

function uncover(video: HTMLVideoElement): void {
  covers.get(video)?.remove();
  covers.delete(video);
}

/** The only place covers are made and cleared. */
export function showSelfView(on: boolean): void {
  try {
    for (const [video, was] of turned) video.style.setProperty('transform', ...was);
    turned.clear();
    for (const video of [...covers.keys()]) uncover(video);
    if (!on) return;
    for (const video of document.querySelectorAll('video')) {
      if (!video.srcObject || !isMirrored(video)) continue;
      const canvas = document.createElement('canvas');
      covers.set(video, canvas);
      if (!place(video, canvas)) {
        uncover(video);
        turn(video);
      }
    }
  } catch (error) {
    fail(error);
  }
}

/** bitmap: the engine's picture for the mirrored preview, null when it could not draw one. */
export function paintSelfView(bitmap: ImageBitmap | null): void {
  try {
    for (const [video, canvas] of [...covers]) {
      const fits =
        bitmap &&
        video.isConnected &&
        canvas.isConnected &&
        Math.abs(bitmap.width / bitmap.height - video.videoWidth / video.videoHeight) < 0.01 &&
        (sameBox(video.getBoundingClientRect(), canvas.getBoundingClientRect()) || place(video, canvas));
      if (!fits) {
        uncover(video);
        if (video.isConnected) turn(video);
      } else if (canvas.width !== bitmap.width || canvas.height !== bitmap.height) {
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
      }
    }
    // A canvas takes the picture whole, which costs far less than drawing it. A second self-view gets a copy.
    const show = (canvas: HTMLCanvasElement, picture: ImageBitmap) =>
      canvas.getContext('bitmaprenderer')?.transferFromImageBitmap(picture);
    const [first, ...others] = covers.values();
    if (bitmap && first) {
      for (const canvas of others) createImageBitmap(bitmap).then((copy) => show(canvas, copy)).catch(fail);
      show(first, bitmap);
      return;
    }
  } catch (error) {
    fail(error);
  }
  bitmap?.close();
}
