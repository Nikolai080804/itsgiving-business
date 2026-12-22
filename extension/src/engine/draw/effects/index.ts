import type { ActiveScene, DrawnEffect, EffectScene } from '../types.ts';
import type { Pass } from '../pass.ts';
import { meetingCost } from './meeting-cost.ts';
import { party } from './party.ts';
import { rainbow } from './rainbow.ts';

export type EffectDrawer = (c: Pass, scene: EffectScene, active: ActiveScene) => void;

export const EFFECTS: Record<DrawnEffect, EffectDrawer> = {
  'meeting-cost': meetingCost,
  party,
  rainbow,
};

/** Effects with something behind the person. */
export const WITH_PERSON: ReadonlySet<DrawnEffect> = new Set<DrawnEffect>(['party', 'rainbow']);
