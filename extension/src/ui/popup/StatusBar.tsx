import { Progress } from '../components/controls.tsx';
import { gestureOf } from '../lib/describe.ts';
import type { CallView } from '../lib/messages.ts';
import { statusLine } from '../lib/status.ts';

/** One line, always the same height. A held pose takes the line over while it is held. */
export function StatusBar({ enabled, call }: { enabled: boolean; call: CallView }) {
  const line = statusLine({ enabled, ...call });
  const held = enabled ? call.status?.gesture : null;
  const pose = held && gestureOf(held.id)?.label;
  return (
    <section class="status" data-tone={line.tone} aria-label="Status">
      <p aria-live="polite">{line.text}</p>
      <div class="status-pose" data-on={Boolean(pose)}>
        <span class="os-notiz">{pose ?? 'No pose'}</span>
        <Progress value={held?.progress ?? 0} label="Pose held" />
      </div>
    </section>
  );
}
