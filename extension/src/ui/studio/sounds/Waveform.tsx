/** The whole sound with a start and an end handle. Handles move by mouse, touch and keyboard. */
import { useMemo, useRef } from 'preact/hooks';
import type { OpenedSound } from './open.ts';
import { moveHandle, peaks, type Selection } from './wav.ts';

const BARS = 120;
const STEP_SECONDS = 0.1;

interface Props {
  sound: OpenedSound;
  part: Selection;
  /** Where playing is inside the part, 0..1. */
  position: number | null;
  onChange: (part: Selection) => void;
}

export function Waveform({ sound, part, position, onChange }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const bars = useMemo(() => {
    const raw = peaks(sound.samples, BARS);
    const loudest = Math.max(...raw, 0.01);
    return raw.map((v) => Math.max(0.03, v / loudest));
  }, [sound]);
  const share = (seconds: number) => `${(seconds / sound.duration) * 100}%`;
  const inside = (bar: number) => {
    const at = ((bar + 0.5) / BARS) * sound.duration;
    return at >= part.start && at <= part.end;
  };

  const timeAt = (clientX: number): number => {
    const rect = box.current!.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * sound.duration;
  };

  const handle = (which: 'start' | 'end') => (
    <div
      class="wave-handle"
      role="slider"
      tabIndex={0}
      aria-label={which === 'start' ? 'Start' : 'End'}
      aria-valuemin={0}
      aria-valuemax={Math.round(sound.duration * 10) / 10}
      aria-valuenow={Math.round(part[which] * 10) / 10}
      aria-valuetext={`${part[which].toFixed(1)} seconds`}
      style={{ left: share(part[which]) }}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) onChange(moveHandle(part, which, timeAt(e.clientX), sound.duration));
      }}
      onKeyDown={(e) => {
        const steps = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key];
        const to = e.key === 'Home' ? 0 : e.key === 'End' ? sound.duration : steps && part[which] + steps * STEP_SECONDS;
        if (to === undefined) return;
        e.preventDefault();
        onChange(moveHandle(part, which, to, sound.duration));
      }}
    />
  );

  return (
    <div class="wave" ref={box}>
      <svg viewBox={`0 0 ${BARS * 4} 100`} preserveAspectRatio="none" aria-hidden="true">
        {bars.map((v, i) => (
          <rect key={i} x={i * 4 + 0.75} width={2.5} y={50 - v * 46} height={v * 92} data-in={inside(i)} />
        ))}
      </svg>
      <div class="wave-part" style={{ left: share(part.start), width: share(part.end - part.start) }}>
        {position !== null && <i style={{ left: `${position * 100}%` }} />}
      </div>
      {handle('start')}
      {handle('end')}
    </div>
  );
}
