import type { EffectId } from '../../../core/types.ts';
import type { ActiveScene, EffectScene } from '../types.ts';
import type { Pass } from '../pass.ts';
import { airChart } from './air-chart.ts';
import { bcgMatrix } from './bcg-matrix.ts';
import { breakingNews } from './breaking-news.ts';
import { imOut } from './im-out.ts';
import { meetingCost } from './meeting-cost.ts';
import { moneyRain } from './money-rain.ts';

export type EffectDrawer = (c: Pass, scene: EffectScene, active: ActiveScene) => void;

export const EFFECTS: Record<EffectId, EffectDrawer> = {
  'money-rain': moneyRain,
  'air-chart': airChart,
  'breaking-news': breakingNews,
  'bcg-matrix': bcgMatrix,
  'meeting-cost': meetingCost,
  'im-out': imOut,
};

/** Effects with something behind the person. */
export const WITH_PERSON: ReadonlySet<EffectId> = new Set<EffectId>(['money-rain', 'air-chart', 'bcg-matrix']);
