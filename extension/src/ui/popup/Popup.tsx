import { useCallback, useEffect, useState } from 'preact/hooks';
import { Switch } from '../components/controls.tsx';
import { lookAtCall, tell, type CallView } from '../lib/messages.ts';
import { useSettings } from '../lib/settings.ts';
import { Board } from './Board.tsx';
import { StatusBar } from './StatusBar.tsx';
import { Switches } from './Switches.tsx';

const ASK_EVERY_MS = 300;
const NOTE_MS = 4000;

/** Asks again as soon as the last answer is in, so a slow tab is not flooded. Null until the first answer. */
function useCall(): CallView | null {
  const [view, setView] = useState<CallView | null>(null);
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

/** What the last click did, for a few seconds. */
function useNote(): [string | null, (text: string) => void] {
  const [note, setNote] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(timer);
  }, [note]);
  return [note?.text ?? null, useCallback((text: string) => setNote({ text }), [])];
}

/** The button also says which keys do the same without opening this window. */
function ClearButton({ disabled }: { disabled: boolean }) {
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => {
    void chrome.commands.getAll().then((all) => setKey(all.find((c) => c.name === 'clear')?.shortcut || null));
  }, []);
  return (
    <button type="button" class="link link--quiet" disabled={disabled} onClick={() => void tell({ m: 'clear' })}>
      Clear screen
      {key && <kbd class="os-kbd">{key}</kbd>}
    </button>
  );
}

export function Popup() {
  const [settings, change] = useSettings();
  const call = useCall();
  const [note, say] = useNote();
  if (!settings) return <main class="popup" aria-busy="true" />;
  const live = settings.enabled && call?.status?.video === 'live';
  return (
    <main class="popup" data-off={!settings.enabled}>
      <header>
        <h1 class="os-wortmarke">Meme Business</h1>
        <Switch label="Extension on" checked={settings.enabled} onChange={(enabled) => change({ enabled })} />
      </header>
      <StatusBar settings={settings} call={call} />
      <Switches settings={settings} change={change} status={call?.status ?? null} say={say} />
      <Board live={live} note={note} say={say} />
      <footer>
        <button type="button" class="link" onClick={() => void chrome.runtime.openOptionsPage().then(() => window.close())}>
          Open studio
        </button>
        <ClearButton disabled={!live} />
      </footer>
    </main>
  );
}
