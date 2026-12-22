// Meet's button test follows meet-gesture-reactions (MIT, geekofycoder), content/meet.js, the one for
// Teams follows meeting-soundboard (MIT, nschechter), extension/platforms.js.
//
// Meet keeps one copy of the microphone open while you are muted, to tell you "are you talking?", and
// Teams leaves the track open as well. So only the site's own button says whether you are muted.

export type MicButton = 'open' | 'muted';

/** "Microphone", "Mikrofon", "micro", "micrófono". Other scripts are covered by the icon. */
const MIC_LABEL = /mi[ck]/i;
/** Meet draws its icons with a font: the name of the icon is the text of the button. */
const MIC_ICON = /\bmic(_off|_none)?\b/;

function meet(page: ParentNode): (MicButton | null)[] {
  return [...page.querySelectorAll('[data-is-muted]')]
    .filter((one) => {
      const label = `${one.getAttribute('aria-label') ?? ''} ${one.getAttribute('data-tooltip') ?? ''}`;
      return MIC_LABEL.test(label) || MIC_ICON.test(one.textContent ?? '');
    })
    .map((one) => ({ true: 'muted', false: 'open' } as const)[one.getAttribute('data-is-muted') ?? ''] ?? null);
}

function teams(page: ParentNode): (MicButton | null)[] {
  return [...page.querySelectorAll('button[data-inp="microphone-button"]')].map(
    (one) => ({ 'mic-off': 'muted', 'mic-volume-renderer': 'open' } as const)[one.getAttribute('data-state') ?? ''] ?? null,
  );
}

/** What the site's own microphone buttons say. Null when there is none we can read: then nobody knows. */
export function micButton(page: ParentNode): MicButton | null {
  const says = [...meet(page), ...teams(page)];
  if (says.includes('muted')) return 'muted';
  return says.length > 0 && !says.includes(null) ? 'open' : null;
}
