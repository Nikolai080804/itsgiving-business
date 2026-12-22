import { useEffect, useState } from 'preact/hooks';
import { Switch } from '../components/controls.tsx';
import { Icon } from '../components/Icon.tsx';
import { lookAtCall, type CallView } from '../lib/messages.ts';
import { useSettings } from '../lib/settings.ts';
import { Board } from './Board.tsx';
import { StatusBar } from './StatusBar.tsx';
import { Switches } from './Switches.tsx';

const ASK_EVERY_MS = 300;

/** Asks again as soon as the last answer is in, so a slow tab is not flooded. */
function useCall(): CallView {
  const [view, setView] = useState<CallView>({ status: null, activeSite: null, connected: true });
  useEffect(() => {
    let timer = 0;
    let gone = false;
    const ask = async () => {
      const next = await lookAtCall().catch(() => null);
      if (gone) return;
      if (next) setView(next);
      timer = window.setTimeout(ask, ASK_EVERY_MS);
    };
    void ask();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, []);
  return view;
}

function Shortcut() {
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => {
    void chrome.commands.getAll().then((all) => setKey(all.find((c) => c.name === 'clear')?.shortcut || null));
  }, []);
  return (
    key && (
      <span class="os-notiz">
        Clear screen <kbd class="os-kbd">{key}</kbd>
      </span>
    )
  );
}

export function Popup() {
  const [settings, change] = useSettings();
  const call = useCall();
  if (!settings) return <main class="popup" aria-busy="true" />;
  return (
    <main class="popup" data-off={!settings.enabled}>
      <header>
        <h1 class="os-wortmarke">This could've been a meme</h1>
        <Switch label="Extension on" checked={settings.enabled} onChange={(enabled) => change({ enabled })} />
      </header>
      <StatusBar enabled={settings.enabled} call={call} />
      <Switches settings={settings} change={change} status={call.status} />
      <Board on={settings.enabled} live={settings.enabled && call.status?.video === 'live'} />
      <footer>
        <button type="button" class="link" onClick={() => void chrome.runtime.openOptionsPage().then(() => window.close())}>
          Open studio
          <Icon name="external" size={16} />
        </button>
        <Shortcut />
      </footer>
    </main>
  );
}
