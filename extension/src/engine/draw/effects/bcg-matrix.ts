import type { ActiveScene, EffectScene } from '../types.ts';
import type { Quadrant, Rect } from '../layout.ts';
import { quadrantOf } from '../layout.ts';
import type { Pass } from '../pass.ts';
import { cardLine, cardMeasure, card, shadowPad } from '../paint.ts';
import { C, fade } from '../palette.ts';
import { posed } from '../pass.ts';
import { clamp, LEAVE_MS, outBack, outCubic } from '../motion.ts';
import { sprite, stamp } from '../sprites.ts';

interface Cell {
  name: string;
  /** What the textbook tells you to do with it. */
  advice: string;
  left: boolean;
  top: boolean;
  tint: string;
  ink: string;
}

const CELLS: Record<Quadrant, Cell> = {
  star: { name: 'Star', advice: 'Invest', left: true, top: true, tint: C.blue, ink: C.blueDeep },
  question: { name: 'Question mark', advice: 'Needs another workshop', left: false, top: true, tint: C.nightAmber, ink: C.amber },
  cow: { name: 'Cash cow', advice: 'Milk', left: true, top: false, tint: C.nightGreen, ink: C.green },
  dog: { name: 'Poor dog', advice: 'Divest', left: false, top: false, tint: C.nightBordeaux, ink: C.bordeaux },
};
const ORDER: Quadrant[] = ['star', 'question', 'cow', 'dog'];

interface Memory {
  quadrant?: Quadrant;
  since?: number;
}

/** Darker room, four names, axis names. In the mirror image the whole matrix is turned, the words are not. */
function grid(c: Pass, area: Rect) {
  const { w, h, u, mirrored } = c;
  return sprite(`bcg:${mirrored}`, w, h, 0, (g) => {
    g.fillStyle = fade(C.night, 0.46);
    g.fillRect(0, 0, w, h);
    const size = u * 0.044;
    g.strokeStyle = C.onNight;
    g.lineWidth = Math.max(1.5, u * 0.004);
    const cx = area.x + area.w / 2;
    const cy = area.y + area.h / 2;
    g.strokeRect(area.x, area.y, area.w, area.h);
    g.beginPath();
    g.moveTo(cx, area.y);
    g.lineTo(cx, area.y + area.h);
    g.moveTo(area.x, cy);
    g.lineTo(area.x + area.w, cy);
    g.stroke();

    const measure = (text: string, weight: number): number => (cardMeasure(weight)(text) / 100) * size;
    for (const id of ORDER) {
      const cell = CELLS[id];
      const onLeft = cell.left !== mirrored;
      const pad = u * 0.03;
      const x = onLeft ? area.x + pad : area.x + area.w - pad - measure(cell.name, 600);
      const y = cell.top ? area.y + pad + size * 0.75 : area.y + area.h - pad;
      cardLine(g, cell.name, x, y, size, 600, C.onNight);
    }

    const across = 'Relative market share';
    const base = area.y + area.h + size * 1.12;
    cardLine(g, across, cx - measure(across, 600) / 2, base, size, 600, C.onNight);
    const ends = mirrored ? ['Low', 'High'] : ['High', 'Low'];
    cardLine(g, ends[0] ?? '', area.x, base, size, 500, C.onNight2);
    cardLine(g, ends[1] ?? '', area.x + area.w - measure(ends[1] ?? '', 500), base, size, 500, C.onNight2);

    const up = 'Market growth';
    g.save();
    g.translate(mirrored ? area.x + area.w + size * 1.12 : area.x - size * 0.42, cy);
    g.rotate(-Math.PI / 2);
    cardLine(g, up, -measure(up, 600) / 2, 0, size, 600, C.onNight);
    cardLine(g, 'Low', -area.h / 2, 0, size, 500, C.onNight2);
    cardLine(g, 'High', area.h / 2 - measure('High', 500), 0, size, 500, C.onNight2);
    g.restore();
  });
}

export function bcgMatrix(c: Pass, scene: EffectScene, { elapsed, remaining }: ActiveScene): void {
  const { ctx, w, h, u, face } = c;
  const memory = scene.memory as Memory;
  const strip = u * 0.072;
  const edge = u * 0.03;
  const area: Rect = { x: c.mirrored ? edge : strip, y: edge, w: w - strip - edge, h: h - strip - edge };

  // Only a face that was really seen can be a star.
  if (c.sawFace) {
    const now = quadrantOf((face.x + face.w / 2) / w, (face.y + face.h / 2) / h, memory.quadrant ?? null);
    if (now !== memory.quadrant) {
      memory.quadrant = now;
      memory.since = elapsed;
    }
  }
  const leave = clamp(remaining / LEAVE_MS);
  const come = outCubic(elapsed / 240);
  ctx.globalAlpha = come * leave;
  stamp(ctx, grid(c, area), 0, 0);

  const cell = memory.quadrant && CELLS[memory.quadrant];
  const since = elapsed - (memory.since ?? 0);
  if (cell) {
    const onLeft = cell.left !== c.mirrored;
    ctx.fillStyle = fade(cell.tint, 0.42 * outCubic(since / 180));
    ctx.fillRect(onLeft ? area.x : area.x + area.w / 2, cell.top ? area.y : area.y + area.h / 2, area.w / 2, area.h / 2);
  }
  ctx.globalAlpha = 1;
  c.drawPerson();

  if (!cell) return;
  // In front of the person, at the outer edge of the quadrant, so the verdict can always be read.
  const size = u * 0.1;
  const small = u * 0.05;
  const padX = u * 0.034;
  const width = Math.max((cardMeasure(700)(cell.name) / 100) * size, (cardMeasure(500)(cell.advice) / 100) * small);
  const cw = width + 2 * padX;
  const ch = u * 0.215;
  const label = sprite(`bcg-label:${cell.name}`, cw, ch, shadowPad(u), (g) => {
    card(g, cw, ch, u);
    cardLine(g, cell.name, padX, ch * 0.52, size, 700, cell.ink);
    cardLine(g, cell.advice, padX, ch * 0.84, small, 500, C.navy2);
  });
  const onLeft = cell.left !== c.mirrored;
  const inset = u * 0.022;
  const at: Rect = {
    x: onLeft ? area.x + inset : area.x + area.w - inset - cw,
    y: cell.top ? area.y + inset : area.y + area.h - inset - ch,
    w: cw,
    h: ch,
  };
  const pose = { scale: 0.7 + 0.3 * outBack(since / 220), alpha: clamp(since / 80) * come * leave };
  posed(ctx, at, pose, () => stamp(ctx, label, at.x, at.y));
}
