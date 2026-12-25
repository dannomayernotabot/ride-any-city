import type { Board } from './types';

// What stands beside and above freeways and is drawn as a board: see worker/freeway.ts, which sets it down, and scene/signs.ts, which draws it.

/** How a board looks. A ROW is one line of a green sign; add 1 if it is the first, 2 if it is the last, 4 if a white line runs below it. */
export const LOOK = { row: 5, /** Shields of an interstate, a highway of the country and one of the state. */ inter: 13, us: 14, state: 15, /** Letters of small lamps. */ lamps: 16, /** Slanting stripes. */ stripes: 17, plain: 18, /** Shines at night. */ glass: 19, /** A white post that shines at its top in the light of a car. */ post: 20, /** A tall lamp: x, y, z is its foot, n the way its arm reaches, h how high it hangs. */ pole: 21, /** The same on a bridge. */ aloft: 22 };
/** A board of a freeway: how it looks, the colour of it and of what is written on it. */
export interface Mark extends Board { look: number; rgb: number; ink: number }
/** How high the lamps of a freeway hang above the road, and how far they reach out over it. */
export const POLE = { up: 12.2, out: 2.6 };
/** Arrows for the signs, as letters. */
export const DOWN = '\u2193', RIGHT = '\u2197', LEFT = '\u2196', /** Room for a shield. */ SHIELD = '\u25a1';
/** How wide a text on a sign is, in metres. */
export const broad = (t: string) => [...t].reduce((a, c) => a + (c === SHIELD ? 1.15 : c === DOWN || c === LEFT || c === RIGHT ? 0.7 : "ilI.,' ".includes(c) ? 0.18 : 'mwMW'.includes(c) ? 0.48 : 0.355), 0);
