import { beforeAll, describe, expect, it, vi } from 'vitest';
import sites from '../../../src/shared/sites.json' with { type: 'json' };
import { asBridgeMessage, asHookMessage, fromSite } from '../../../src/engine/guard.ts';
import { installQuiet, refused } from '../../../src/engine/quiet.ts';
import { FakeBitmap } from './helpers.ts';

beforeAll(() => vi.stubGlobal('ImageBitmap', FakeBitmap));

describe('fromSite', () => {
  it('knows the meeting sites', () => {
    for (const origin of ['https://meet.google.com', 'https://us02web.zoom.us', 'https://zoom.us', 'https://whereby.com']) {
      expect(fromSite(origin, sites), origin).toBe(true);
    }
    expect(fromSite('http://localhost:4173', ['http://localhost/*'])).toBe(true);
  });

  it('refuses everybody else', () => {
    for (const origin of [
      'http://meet.google.com',
      'https://meet.google.com.evil.example',
      'https://evilzoom.us',
      'https://google.com',
      'null',
      '',
      'chrome-extension://abc',
    ]) {
      expect(fromSite(origin, sites), origin).toBe(false);
    }
  });
});

describe('message shapes', () => {
  it('accepts a frame and fills what is missing with no', () => {
    const bitmap = new FakeBitmap();
    expect(asHookMessage({ igb: 'frame', id: 3, bitmap, pageError: 'x'.repeat(900) })).toEqual({
      igb: 'frame', id: 3, bitmap, compose: false, gestures: false, selfView: false, pageError: 'x'.repeat(200),
    });
  });

  it('refuses frames without a picture, unknown messages and odd values', () => {
    for (const data of [null, 'hello', 7, {}, { igb: 'frame', id: 1 }, { igb: 'frame', id: 1, bitmap: {} }, { igb: 'mic', mode: 'loud' }, { igb: 'bridge' }]) {
      expect(asHookMessage(data)).toBeNull();
    }
    for (const data of [null, { b: 'heard' }, { b: 'voice-status', status: { state: 'on fire' } }, { b: 'page', host: 1, title: '' }]) {
      expect(asBridgeMessage(data)).toBeNull();
    }
  });
});

describe('voice status', () => {
  const status = (one: unknown) => asBridgeMessage({ b: 'voice-status', status: one });
  it('lets through only what the popup can show', () => {
    expect(status({ state: 'muted', html: '<b>' })).toEqual({ b: 'voice-status', status: { state: 'muted' } });
    expect(status({ state: 'listening', where: 'the moon' })).toEqual({ b: 'voice-status', status: { state: 'listening', where: 'device' } });
    expect(status({ state: 'blocked', reason: 'x'.repeat(900) })).toEqual({ b: 'voice-status', status: { state: 'blocked', reason: 'x'.repeat(200) } });
    expect(status({ state: 'blocked', reason: 1 })).toBeNull();
    expect(status({ state: 'constructor' })).toBeNull();
  });
});

describe('quiet', () => {
  const surroundings = () => {
    const fetched = vi.fn(async (_input: unknown) => new Response('ok'));
    const sent = vi.fn((_url: string | URL) => true);
    const opened = vi.fn();
    const warned = vi.fn();
    const scope = {
      location: { href: 'chrome-extension://id/engine.html', origin: 'null' },
      fetch: fetched as unknown as typeof fetch,
      XMLHttpRequest: { prototype: { open: opened } as unknown as XMLHttpRequest },
      navigator: { sendBeacon: sent as Navigator['sendBeacon'] },
      console: { warn: warned, error: vi.fn() },
    };
    // Node does not know the scheme and calls its origin "null"; Chrome gives the real one.
    scope.location = { href: 'https://extension.test/engine.html', origin: 'https://extension.test' };
    installQuiet(scope);
    return { scope, fetched, sent, opened, warned };
  };

  it('refuses requests to other sites before they start and counts them', async () => {
    const { scope, fetched, sent, opened } = surroundings();
    const before = refused.count;
    await expect(scope.fetch('https://odml.pa.googleapis.com/v1/log', { method: 'POST' })).rejects.toThrow(TypeError);
    await expect(scope.fetch(new Request('https://example.org/'))).rejects.toThrow(TypeError);
    expect(scope.navigator.sendBeacon('https://example.org/')).toBe(false);
    expect(() => scope.XMLHttpRequest.prototype.open('GET', 'https://example.org/')).toThrow(TypeError);
    expect(refused.count - before).toBe(4);
    expect(fetched).not.toHaveBeenCalled();
    expect(sent).not.toHaveBeenCalled();
    expect(opened).not.toHaveBeenCalled();
  });

  it('lets the own files, blobs and data addresses through', async () => {
    const { scope, fetched, opened } = surroundings();
    await scope.fetch('models/face_landmarker.task');
    await scope.fetch(new URL('https://extension.test/wasm/vision_wasm_internal.wasm'));
    await scope.fetch('data:text/plain,hi');
    await scope.fetch('blob:https://extension.test/1234');
    scope.XMLHttpRequest.prototype.open('GET', 'pack/pack.json');
    expect(fetched).toHaveBeenCalledTimes(4);
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('drops the three known notes and nothing else', () => {
    const { scope, warned } = surroundings();
    scope.console.warn('W0000 gl_context.cc:1076] OpenGL error checking is disabled');
    scope.console.warn('something real');
    expect(warned.mock.calls).toEqual([['something real']]);
  });
});
