import { describe, expect, it } from 'vitest';
import { cropFor, recordingName, recordingType } from '../../../src/ui/studio/stage/crop.ts';

describe('recording format', () => {
  it('leaves a wide camera alone for 16:9', () => {
    expect(cropFor(1280, 720, '16:9')).toEqual({ x: 0, y: 0, width: 1280, height: 720 });
  });

  it('takes the middle for 9:16, in even numbers', () => {
    const crop = cropFor(1280, 720, '9:16');
    expect(crop).toEqual({ x: 438, y: 0, width: 404, height: 720 });
    for (const value of Object.values(cropFor(1919, 1079, '9:16'))) expect(value % 2).toBe(0);
  });

  it('cuts a 4:3 camera at top and bottom', () => {
    expect(cropFor(640, 480, '16:9')).toEqual({ x: 0, y: 60, width: 640, height: 360 });
  });

  it('prefers MP4 and falls back to WebM', () => {
    expect(recordingType(() => true)).toMatch(/^video\/mp4/);
    expect(recordingType((t) => t.startsWith('video/webm'))).toBe('video/webm;codecs=vp9,opus');
    expect(recordingType(() => false)).toBeNull();
  });

  it('names the file by time and shape', () => {
    const at = new Date(2026, 11, 22, 9, 5, 7);
    expect(recordingName('video/mp4;codecs=x', '9:16', at)).toBe('giving-business-2026-12-22-090507-9x16.mp4');
    expect(recordingName('video/webm', '16:9', at)).toBe('giving-business-2026-12-22-090507-16x9.webm');
  });
});
