/** A person in a pose, drawn from landmarks in the lines of the technical view. */
import { useMemo } from 'preact/hooks';
import type { GestureId } from '../../../core/gestures/catalog.ts';
import { closeUp, figureOf, frameFor } from './figure.ts';
import { POSE_DATA } from './pose-data.ts';

interface Props {
  gesture: GestureId;
  /** Turned round like the preview, so that it can be copied like a mirror. */
  mirror: boolean;
  /** Only the hands, for small pictures. */
  small?: boolean;
}

export function PoseDrawing({ gesture, mirror, small = false }: Props) {
  const data = POSE_DATA[gesture];
  const figure = useMemo(() => figureOf(data), [data]);
  const box = small ? closeUp(data) : frameFor(data);
  // A stroke of the same width on paper, whatever the part that is shown.
  const thin = box.w * (small ? 0.028 : 0.008);
  return (
    <svg class="pose" data-small={small} viewBox={`${mirror ? -box.x - box.w : box.x} ${box.y} ${box.w} ${box.h}`} style={{ '--thin': thin }} aria-hidden="true">
      <g transform={mirror ? 'scale(-1 1)' : undefined}>
        <path class="pose-body" d={figure.chest} />
        <Head mouth={data.mouth} eyes={data.eyes ?? 0} />
        {figure.arms.map((arm) => (
          <path key={arm} class="pose-arm" d={arm} />
        ))}
        {!small && figure.arms.map((arm) => <path key={arm} class="pose-bone" d={arm} />)}
        {figure.extras.map((extra) => (
          <path key={extra} class="pose-extra" d={extra} />
        ))}
        {figure.hands.map((hand) => (
          <g key={hand.side} data-side={hand.side}>
            <path class="pose-flesh-edge" d={hand.bones} />
            <path class="pose-palm" d={hand.palm} />
            <path class="pose-flesh" d={hand.bones} />
            <path class="pose-bones" d={hand.bones} />
            {!small && hand.tips.map(([x, y]) => <circle key={`${x} ${y}`} class="pose-tip" cx={x} cy={y} r=".045" />)}
          </g>
        ))}
      </g>
    </svg>
  );
}

/** Eyes are drawn a little larger than life when they are the sign. */
function Head({ mouth, eyes }: { mouth?: 'open' | 'laugh'; eyes: number }) {
  const [wide, high] = eyes ? [0.15, 0.13] : [0.1, 0.09];
  return (
    <g>
      <path class="pose-head" d="M0-.42C.33-.42 .5-.2 .5 .1 .5 .5 .24 .8 0 .8S-.5 .5-.5 .1C-.5-.2-.33-.42 0-.42Z" />
      {[-0.22, 0.22].map((x) => (
        <g key={x}>
          <path class="pose-line" d={`M${x - wide} 0Q${x} ${-high} ${x + wide} 0Q${x} ${high} ${x - wide} 0Z`} />
          <circle class="pose-pupil" cx={x + 0.075 * eyes} cy="0" r={high / 2} />
          <path class="pose-line" d={`M${x - wide} ${-0.05 - high}Q${x} ${-0.09 - high} ${x + wide} ${-0.05 - high}`} />
        </g>
      ))}
      <path class="pose-line" d="M0 .1L-.04 .27L.03 .28" />
      {mouth === 'open' && <ellipse class="pose-mouth" cx="0" cy=".55" rx=".12" ry=".17" />}
      {mouth === 'laugh' && <path class="pose-mouth" d="M-.21 .43Q0 .49 .21 .43Q.15 .67 0 .67T-.21 .43Z" />}
      {!mouth && <path class="pose-line" d="M-.13 .49Q0 .52 .13 .49" />}
    </g>
  );
}
