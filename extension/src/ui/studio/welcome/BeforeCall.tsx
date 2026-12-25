/** Three things that are easier to know before a call than in one. */
import { useEffect, useState } from 'preact/hooks';
import type { PageProps } from '../page.tsx';
import { SwitchRow } from '../../components/controls.tsx';
import { Icon } from '../../components/Icon.tsx';

const LOOK_EVERY_MS = 1000;

/** Whether our icon is in the toolbar. Chrome tells it only when asked. */
function usePinned(): boolean {
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const look = () => void chrome.action.getUserSettings().then((all) => setPinned(all.isOnToolbar === true));
    look();
    const timer = setInterval(look, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, []);
  return pinned;
}

export function BeforeCall({ settings, change }: Pick<PageProps, 'settings' | 'change'>) {
  const pinned = usePinned();
  return (
    <ul class="before-call">
      <li>
        <SwitchRow title="Sounds" hint="An air horn for two thumbs up, applause when you clap. Everyone in the call hears them." checked={settings.sounds} onChange={(sounds) => change({ sounds })} />
      </li>
      <li>
        <div>
          <h2>Pin the icon</h2>
          <p class="os-notiz">Click the puzzle piece in the toolbar, then the pin next to Meme Business. The icon shows all memes, to pick one by hand.</p>
        </div>
        <span role="status">
          {pinned && (
            <span class="pinned">
              <Icon name="check" size={18} />
              Pinned
            </span>
          )}
        </span>
      </li>
      <li>
        <div>
          <h2>Join in Chrome</h2>
          <p class="os-notiz">It works in calls in a browser tab, such as Google Meet, not in the Zoom or Teams app. Is a call already open? Reload its tab once.</p>
        </div>
      </li>
    </ul>
  );
}
