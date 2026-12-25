import type * as THREE from 'three';
import type { Sound } from '../../audio';
import { small } from '../../scene/pack';
import type { Me, Walkers } from '../../scene/walkers';
import type { World } from '../../world';

// All of the game day is in metres around the middle of the field: x to the east, z to the south, y up from the ground under
// the turf. The stadium is not turned, so these are the city's own directions. A yaw of 0 looks north, a quarter turn looks east.

export const YARD = 0.9144;
/** Beats a minute of the drummers, for the ear and for the eye. */
export const TEMPO = 118;
/** goal, end, side: how far the goal lines (z), the end lines (z) and the sidelines (x) are from the middle. turf: how high the
 * painted grass lies; feet and the ball rest on it. hash: x of the inner marks. bench: x of the two rows of benches, z up to 21.5. */
export const FIELD = { goal: 50 * YARD, end: 60 * YARD, side: (80 / 3) * YARD, turf: 0.085, hash: (18.5 / 6) * YARD, bench: 29.2 };
/** The bar between the posts: |z|, height, half the width, and how high the posts reach. A net hangs behind it at |z| 59, up to 14 m. */
export const POSTS = { z: 60 * YARD, bar: 3.13, half: 2.82, top: 13.3 };
/** The only way in: a passage from the north plaza to the turf, between these x. It meets the turf at z -66 and the outer wall at z -128. */
export const TUNNEL = { from: 9, to: 20, turf: -66, wall: -128 };
/** z of a yard line, counted from the northern goal line (0) to the southern one (100). */
export const zOf = (yards: number) => (yards - 50) * YARD;
/** Below 1 on the ground in front of the stands. The front wall is a rounded box, not a rectangle. */
export const edge = (x: number, z: number) => (x / 35) ** 4 + (z / 66) ** 4;

/** Tablets and computers with little memory. They get smaller pictures and fewer people close by. */
export const weak = () => small() || matchMedia('(pointer: coarse)').matches || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4;
/** Seattle is at home. Its bench is in the west (x -29.2), that of the visitors in the east (x 29.2). */
export type Side = 'home' | 'away';
export const COLOURS = {
  navy: 0x0b2341, green: 0x69be28, grey: 0xa5acaf, white: 0xf2f3ef,
  home: { shirt: 0x0b2341, trim: 0x69be28, legs: 0x0b2341, helmet: 0x0b2341 },
  away: { shirt: 0xf2f0ea, trim: 0x7c1420, legs: 0x7c1420, helmet: 0x7c1420 },
};
/** north, south: what stands in the end zones. */
export const NAMES = { home: 'SEAHAWKS', away: 'VISITORS', north: 'SEAHAWKS', south: 'SEATTLE' };

/** huddle: they stand together. set: they line up and wait. play: from the snap to the whistle. dead: they get up and walk back.
 * party: after a touchdown or a field goal. break: a pause, when cheerleaders and a wave have their time. final: the game is over
 * and they shake hands. */
export type Phase = 'huddle' | 'set' | 'play' | 'dead' | 'party' | 'break' | 'final';
export type Kind = 'run' | 'pass' | 'punt' | 'goal' | 'kickoff';
export type What = 'whistle' | 'snap' | 'hit' | 'throw' | 'catch' | 'drop' | 'kick' | 'first' | 'touchdown' | 'fieldgoal' | 'miss' | 'steal' | 'sack' | 'flag' | 'safety' | 'timeout' | 'final';
/** Something that has just happened. good: for whom. After a timeout it is the side that asked for it. */
export interface Event { what: What; good: Side; x: number; z: number }

/** What goes on. Only play.ts writes it, all others read it. */
export interface Game {
  /** Seconds of the show. It stands still while nobody is near. */ t: number;
  phase: Phase; /** Seconds since the phase began. */ since: number; /** What sort of play this one is. */ kind: Kind;
  /** The middle of the ball, whether it flies, and how fast it goes. */ ball: { x: number; y: number; z: number; flies: boolean; vx: number; vy: number; vz: number };
  /** 0 to 1: how loud and wild it is. It rises with a run or a long throw, jumps with a touchdown and falls slowly. */ thrill: number;
  /** -1 to 1: above 0 the home crowd is happy, below 0 the red corner is. */ mood: number;
  /** All that has happened in this frame. Empty in most frames. */ events: Event[];
  home: number; away: number; /** 5 is overtime. */ quarter: number; /** Seconds left in the quarter, and whether they run. */ clock: number; ticks: boolean;
  /** Seconds until they have to play again. */ hurry: number; /** How many timeouts each side has left. */ rests: Record<Side, number>;
  /** Before a new game somebody pulls the flag with the 12 up above the southern board: 0 to 1, below 0 when nobody does. */ raise: number;
  /** Who has the ball, and whether they go south (1) or north (-1). */ has: Side; way: 1 | -1;
  /** Which down, how many yards are missing, the yard line of the ball and that of the first down, both from the northern goal line. */ down: number; togo: number; spot: number; line: number;
  /** A wave that goes around the stands: 0 to 1 for once around, from the east over the south, below 0 if there is none. crowd.ts writes it. */ wave: number;
}

/** The rider, in the metres of the field. */
export interface Rider { x: number; y: number; z: number; yaw: number; v: number; /** Metres from the middle. */ away: number; /** On the ground in front of the stands or in the passage. */ inside: boolean }

/** What each part gets. All objects stay the same for as long as the part lives. */
export interface Site {
  game: Game; me: Rider; sound?: Sound; /** Not there on the test page. */ world?: World;
  /** A phone: about a third of everything. */ small: boolean;
  /** Where the middle of the field lies in the city. */ at: { x: number; y: number; z: number };
  /** The height of the street or pavement at a point outside. Inside it is 0. */ ground(x: number, z: number): number;
  /** Lets nobody ride through a round thing. To be said again in each update; what is far from the rider costs nothing. */ solid(x: number, z: number, r: number): void;
  /** Lends lamps to the city's map of light at night, so that the rider and the people of the city stand in the same light. For each: x, y, z, how strong, how far, 0, 0, and its colour. */ lamps(list: number[]): void;
  /** Lets a part add people to those of the city in each frame, in the metres of the city: see walkers.crowd.put. */ folk(show: (dt: number, walkers: Walkers, me: Me) => void): void;
}
export interface Part {
  /** Hangs in the stadium. Shown once its shaders are ready, so all of its materials must be on a mesh in here from the start. */ object?: THREE.Object3D;
  /** Called in each frame as long as the rider is near, play.ts first. night: 0 to 1. */ update(dt: number, night: number): void;
  /** Frees what is not a geometry, a material or its map in object: other pictures, sounds, timers. */ close?(): void;
}
/** Each yield is a place where the next picture may come in between: at least one every 2 ms. */
export type Make = (site: Site) => Generator<void, Part>;
