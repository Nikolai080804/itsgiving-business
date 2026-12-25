/** Service worker: keyboard shortcuts, first run, on/off badge. */
import { SPEECH } from '../shared/features.ts';
import type { RuntimeMessage } from '../shared/protocol.ts';
import { loadSettings, onStoreChange, saveSettings } from '../shared/store.ts';

/** Nobody listening is normal: no call is open. */
const broadcast = (message: RuntimeMessage) => chrome.runtime.sendMessage(message).catch(() => {});

async function showState(): Promise<void> {
  const { enabled, voice } = await loadSettings();
  // Whoever switches speech on with the keyboard should see that somebody listens now. On hold, voice is always false.
  await chrome.action.setBadgeText({ text: !enabled ? 'off' : voice ? 'mic' : '' });
  await chrome.action.setBadgeBackgroundColor({ color: '#55658c' });
  await chrome.action.setTitle({ title: `Meme Business${!enabled ? ' (off)' : voice ? ' (speech is on)' : ''}` });
}

chrome.commands.onCommand.addListener((command) => {
  void (async () => {
    const settings = await loadSettings();
    if (command === 'toggle-all') await saveSettings({ enabled: !settings.enabled });
    else if (command === 'toggle-voice' && SPEECH) await saveSettings({ voice: !settings.voice });
    else if (command === 'random-meme') await broadcast({ m: 'random' });
    else if (command === 'clear') await broadcast({ m: 'clear' });
  })();
});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  void showState();
  // The resting face of versions up to 0.3.2. Nothing reads it any more.
  void chrome.storage.local.remove('baseline');
  if (reason === 'install') void chrome.tabs.create({ url: chrome.runtime.getURL('studio.html#welcome') });
});
chrome.runtime.onStartup.addListener(() => void showState());
onStoreChange((key) => {
  if (key === 'settings') void showState();
});
