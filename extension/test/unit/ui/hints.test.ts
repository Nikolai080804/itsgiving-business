import { describe, expect, it } from 'vitest';
import type { GestureId } from '../../../src/core/gestures/catalog.ts';
import { DARK, hintFor, HintKeeper, Reasons, type Hint } from '../../../src/ui/studio/stage/hints.ts';
import { frameOf, type PoseSpec } from '../../fixtures/people.ts';

const BRIGHT = 120;
const ask = (wanted: GestureId, spec: PoseSpec, { gesture = null as GestureId | null, share = 0, light = BRIGHT, debug = {}, frame = {} } = {}) =>
  hintFor(wanted, { frame: { ...frameOf(spec), ...frame }, reading: { gesture, debug, fits: [{ id: wanted, share }], row: null, possible: new Set() } }, light);
const FIST: PoseSpec = { hands: [{ side: 'Left', at: [1.2, 0.8], curl: 1, shape: 'Closed_Fist' }] };

describe('hintFor', () => {
  it.each<[string, Hint, string]>([
    ['the right one is held', ask('point', FIST, { gesture: 'point' }), 'hold'],
    ['another one is read', ask('hands_on_head', FIST, { gesture: 'arms_up' }), 'other'],
    ['nobody is there', ask('point', {}, { frame: { face: null, body: null, hands: [] } }), 'nobody'],
    ['a hand is cut off', ask('fist_on_chest', { hands: [{ side: 'Left', at: [0, 5] }] }), 'cut-off'],
    ['one of two hands is found', ask('heart', FIST), 'one-hand'],
    ['the arms hang down', ask('point', {}), 'out'],
    ['no hand is found', ask('point', { body: null }), 'no-hand'],
    ['no hand is found in the dark', ask('point', { body: null }, { light: DARK - 1 }), 'dark'],
    ['it is very close', ask('point', FIST, { share: 0.9 }), 'almost'],
    ['the sign is right and the place is not', ask('fist_on_chest', FIST), 'place'],
    ['the sign is another one', ask('stop_palm', FIST), 'shape'],
    ['the laugh is missing', ask('cheers', FIST, { debug: { jaw: 0.05 } }), 'face'],
  ])('%s', (_, hint, id) => {
    expect(hint.id).toBe(id);
  });

  it('names what it reads instead', () => {
    expect(ask('heart', FIST, { gesture: 'arms_up' }).why).toBe('Read as Arms up');
  });

  it('says what makes the difference between two signs that look alike', () => {
    expect(ask('hands_on_head', FIST, { gesture: 'arms_up' }).text).toBe('Your hands are in the air. Lay them on your hair.');
    expect(ask('arms_up', FIST, { gesture: 'hands_on_head' }).text).toBe('Your hands touch your head. Throw them up in the air.');
    expect(ask('cheers', FIST, { gesture: 'point' }).text).toBe('I need a real glass or bottle in that hand.');
  });
});

const hint = (text: string, id: Hint['id'] = 'shape'): Hint => ({ id, text, why: text });

describe('HintKeeper', () => {
  it('leaves out what lasts one look, and stays long enough to be read', () => {
    const keeper = new HintKeeper();
    keeper.add(hint('a'), 0);
    expect(keeper.shown).toBeNull();
    keeper.add(hint('a'), 400);
    expect(keeper.shown).toBe('a');
    keeper.add(hint('b'), 500);
    keeper.add(hint('b'), 900);
    expect(keeper.shown).toBe('a');
    keeper.add(hint('b'), 1310);
    expect(keeper.shown).toBe('b');
  });
});

describe('Reasons', () => {
  it('names what was seen most', () => {
    const reasons = new Reasons();
    for (let i = 0; i < 20; i++) reasons.add(hint(i % 4 ? 'often' : 'seldom'));
    expect(reasons.best).toBe('often');
  });
  it('would rather name nothing than something that happened once', () => {
    const reasons = new Reasons();
    reasons.add(hint('once'));
    for (let i = 0; i < 50; i++) reasons.add({ id: 'far', text: 'Not yet.', why: null });
    expect(reasons.best).toBeNull();
  });
});
