// Adapted from Overreact (MIT, Taradepan R and the Overreact contributors), extension/engine.js.
//
// MediaPipe tries to upload usage figures to Google about once a minute. Every request that is not
// for the extension's own files is refused here, before it starts. The manifest's policy
// (connect-src 'self') is the second lock. Import this file before MediaPipe.

interface Surroundings {
  location: { href: string; origin: string };
  fetch: typeof fetch;
  XMLHttpRequest?: { prototype: XMLHttpRequest };
  navigator?: { sendBeacon?: Navigator['sendBeacon'] };
  console: Pick<Console, 'warn' | 'error'>;
}

/** How many requests to other sites were refused. */
export const refused = { count: 0 };

const LOCAL = new Set(['blob:', 'data:']);

/** Start-up notes MediaPipe writes as warnings and errors. Chrome lists each one on the extension's error page. */
const NOTES =
  /OpenGL error checking is disabled|Using NORM_RECT without IMAGE_DIMENSIONS|Created TensorFlow Lite XNNPACK delegate/;

export function installQuiet(scope: Surroundings): void {
  const allowed = (input: string | URL): boolean => {
    try {
      const url = new URL(input, scope.location.href);
      return url.origin === scope.location.origin || LOCAL.has(url.protocol);
    } catch {
      return false;
    }
  };
  const refuse = (): TypeError => {
    refused.count++;
    return new TypeError('This extension does not connect to other sites.');
  };

  const nativeFetch = scope.fetch;
  scope.fetch = (input, init) =>
    allowed(typeof input === 'string' || input instanceof URL ? input : input.url)
      ? nativeFetch.call(scope as unknown as typeof globalThis, input, init)
      : Promise.reject(refuse());

  const xhr = scope.XMLHttpRequest?.prototype;
  if (xhr) {
    const open = xhr.open as (...args: unknown[]) => void;
    xhr.open = function (this: XMLHttpRequest, ...args: unknown[]) {
      if (!allowed(args[1] as string | URL)) throw refuse();
      open.apply(this, args);
    } as XMLHttpRequest['open'];
  }

  const { navigator } = scope;
  const beacon = navigator?.sendBeacon;
  if (navigator && beacon) {
    navigator.sendBeacon = (url, data) => {
      if (allowed(url)) return beacon.call(navigator as Navigator, url, data);
      refuse();
      return false;
    };
  }

  for (const level of ['warn', 'error'] as const) {
    const write = scope.console[level].bind(scope.console);
    scope.console[level] = (...args: unknown[]) => {
      if (typeof args[0] !== 'string' || !NOTES.test(args[0])) write(...args);
    };
  }
}

// Only on the extension's own pages. Unit tests call installQuiet themselves.
if (globalThis.location?.protocol === 'chrome-extension:') installQuiet(globalThis);
