/** Parts of the extension that a build can leave out. */
import type { Pack } from '../core/types.ts';

/** Set by scripts/build.mjs and vitest.config.ts. Tools that set nothing get what a normal build has. */
declare const __SPEECH__: boolean | undefined;

/**
 * Speech is on hold: nobody listens and nothing on screen mentions it, whatever the stored settings say.
 * The movie quotes rest with it, because they are asked for by voice. `npm run build -- --speech` brings
 * both back.
 */
export const SPEECH: boolean = typeof __SPEECH__ === 'boolean' ? __SPEECH__ : false;

/** The shipped pack without what rests. The user's own changes to it stay stored. */
export const offered = (pack: Pack, speech = SPEECH): Pack =>
  speech ? pack : { ...pack, reactions: pack.reactions.filter((one) => one.kind !== 'effect' || one.effect !== 'film') };
