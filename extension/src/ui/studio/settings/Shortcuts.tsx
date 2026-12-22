import { useEffect, useState } from 'preact/hooks';
import { Button } from '../../components/controls.tsx';
import { Section } from '../page.tsx';

const NAMES: Record<string, string> = {
  'toggle-all': 'Turn everything on or off',
  'toggle-voice': 'Turn speech on or off',
  'random-meme': 'Show a random meme',
  clear: 'Clear the screen',
};

export function Shortcuts() {
  const [commands, setCommands] = useState<chrome.commands.Command[]>([]);
  useEffect(() => {
    const read = () => void chrome.commands.getAll().then(setCommands);
    read();
    // Back from Chrome's own page, where they are changed.
    addEventListener('focus', read);
    return () => removeEventListener('focus', read);
  }, []);
  return (
    <Section title="Shortcuts" hint="They work while a call is in front.">
      <ul class="shortcuts">
        {commands
          .filter((c) => c.name && c.name in NAMES)
          .map((c) => (
            <li key={c.name}>
              {NAMES[c.name!]}
              {c.shortcut ? <kbd class="os-kbd">{c.shortcut}</kbd> : <span class="os-notiz">Not set</span>}
            </li>
          ))}
      </ul>
      <div>
        <Button icon="external" onClick={() => void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })}>
          Change shortcuts
        </Button>
      </div>
    </Section>
  );
}
