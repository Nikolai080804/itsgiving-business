import type { Settings } from '../../shared/settings.ts';
import { Progress } from '../components/controls.tsx';
import { gestureOf } from '../lib/describe.ts';
import type { CallView } from '../lib/messages.ts';
import { statusLine } from '../lib/status.ts';

/** One line, always there. A held pose takes it over while it is held. Empty until the call has answered. */
export function StatusBar({ settings, call }: { settings: Settings; call: CallView | null }) {
  const line = call && statusLine({ settings, ...call });
  const held = settings.enabled ? call?.status?.gesture : null;
  const pose = held && gestureOf(held.id)?.label;
  return (
    <section class="status" data-tone={line?.tone} data-pose={Boolean(pose)} aria-label="Status">
      <p aria-live="polite">{line?.text}</p>
      {pose && (
        <div class="status-pose">
          <span>{pose}</span>
          <Progress value={held.progress} label="Pose held" />
        </div>
      )}
    </section>
  );
}
