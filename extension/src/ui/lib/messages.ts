/** Talks to the engines in the open tabs. */
import type { EngineStatus, RuntimeMessage } from '../../shared/protocol.ts';
import { pickStatus, siteName } from './status.ts';

/** Nobody listening is normal: no call is open. */
export async function tell<T = unknown>(message: RuntimeMessage): Promise<T | null> {
  try {
    return ((await chrome.runtime.sendMessage(message)) as T | undefined) ?? null;
  } catch {
    return null;
  }
}

async function tellTab<T>(tabId: number, message: RuntimeMessage): Promise<T | null> {
  try {
    return ((await chrome.tabs.sendMessage(tabId, message)) as T | undefined) ?? null;
  } catch {
    return null;
  }
}

export interface CallView {
  status: EngineStatus | null;
  /** Meeting service in the tab in front, null when it is something else. */
  activeSite: string | null;
  /** The tab in front was loaded after the extension, so a camera there comes through us. */
  connected: boolean;
}

/** Only the first answer to a broadcast arrives, so the tab in front is asked by itself as well. */
export async function lookAtCall(): Promise<CallView> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const [front, any, here] = await Promise.all([
    tab?.id === undefined ? null : tellTab<EngineStatus>(tab.id, { m: 'status?' }),
    tell<EngineStatus>({ m: 'status?' }),
    tab?.id === undefined ? null : tellTab<boolean>(tab.id, { m: 'here?' }),
  ]);
  // Readable because a click on our button grants a look at this tab.
  const host = tab?.url ? new URL(tab.url).hostname : '';
  return { status: pickStatus([front, any]), activeSite: siteName(host), connected: here === true };
}
