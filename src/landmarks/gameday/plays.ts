import type { Kind } from './types';

// The playbook. All places are in yards around the ball: u to the right of those who attack, v towards the goal they want to reach.

export type UV = [u: number, v: number];
/** The eleven of the attack: center, guards, tackles, quarterback, running back, tight end, two receivers outside and one inside. */
export const C = 0, LG = 1, RG = 2, LT = 3, RT = 4, QB = 5, RB = 6, TE = 7, X = 8, Z = 9, H = 10;
/** The eleven of the defense: ends, tackles, linebackers, the back over the slot, two corners, two safeties. */
export const DL = 0, DT1 = 1, DT2 = 2, DR = 3, LB1 = 4, LB2 = 5, NB = 6, CX = 7, CZ = 8, FS = 9, SS = 10;

const LINE: UV[] = [[0, -0.72], [-1.5, -1.2], [1.5, -1.2], [-3.05, -1.35], [3.05, -1.35]];
/** Where the attack lines up. gun: the quarterback stands back. trips: three to one side. eye: he takes the ball from the center's hands, two backs behind him. */
export const FORMS: Record<'gun' | 'trips' | 'eye', UV[]> = {
  gun: [...LINE, [0, -5], [-1.9, -5.3], [4.6, -1.35], [-17.5, -1], [17, -1.6], [-9.5, -1.7]],
  trips: [...LINE, [0, -5], [1.9, -5.3], [6.4, -1.6], [-17, -1], [17.5, -1], [11.5, -1.7]],
  eye: [...LINE, [0, -1.55], [0, -7.2], [4.6, -1.35], [-16, -1], [15.5, -1.6], [0, -4.4]],
};
/** Who covers whom: corners and the man over the slot stand opposite their receivers, the others hold the middle. */
export function against(o: UV[], deep: boolean): UV[] {
  const n = o[H], side = Math.sign(n[0]) || -1, near = Math.abs(n[0]) < 2, up = deep ? 7.5 : 5;
  return [[-4.3, 1.3], [-1.15, 1.25], [1.5, 1.25], [5.1, 1.3], [-2.7, 4.6], [2.4, 4.4], near ? [-5.6, 4.2] : [n[0] - side * 0.6, up - 0.5], [o[X][0] + 0.7, up], [o[Z][0] - 0.7, up + 0.6], [near ? -3 : -4.5, deep ? 17 : 12.5], [5.5, deep ? 14 : 9.5]];
}
export interface Play {
  name: string; kind: Kind; form: keyof typeof FORMS;
  /** Runs: the way of the back up to the line and through it, and when he gets the ball. */ path?: UV[]; give?: number; /** Who runs ahead of him, and where. */ lead?: [who: number, ...way: UV[]][];
  /** Passes: the ways of the receivers, measured from where they stand, who gets it, when, and whether a handoff is faked. */ routes?: Partial<Record<number, UV[]>>; to?: number; at?: number; fake?: boolean; /** The line lets the rush through and runs ahead. */ screen?: boolean;
  /** Yards that are won if it works: from, to. */ gain: UV;
}
export const PLAYS: Play[] = [
  { name: 'dive', kind: 'run', form: 'gun', path: [[-0.5, -4.6], [0.9, -1], [1.1, 1.5], [0.2, 5]], give: 0.95, gain: [1, 8] },
  { name: 'stretch', kind: 'run', form: 'gun', path: [[0.2, -4.6], [4.8, -2.6], [7.4, 0.6], [8.6, 5]], give: 1, gain: [2, 13] },
  { name: 'power', kind: 'run', form: 'eye', path: [[1.2, -4.4], [3.6, -1.2], [4.0, 1.6], [5.4, 6]], give: 1.05, lead: [[H, [3.2, -1.6], [4, 1.8], [4.8, 7]], [LG, [1.6, -2.3], [4.6, 0.4], [6, 6]]], gain: [2, 11] },
  { name: 'toss', kind: 'run', form: 'eye', path: [[-4.5, -6.8], [-9, -3.4], [-11, 0.6], [-12, 6]], give: 0.75, lead: [[H, [-7, -3.6], [-11, 0], [-12.5, 6]], [LT, [-7, -1.6], [-10, 2.5], [-11, 8]]], gain: [1, 15] },
  { name: 'draw', kind: 'run', form: 'trips', path: [[1.2, -5.4], [0.6, -4.2], [-0.7, -0.6], [-1.6, 5]], give: 1.55, gain: [2, 12] },
  { name: 'sneak', kind: 'run', form: 'eye', path: [[0.4, 0.4], [0.5, 1.6]], give: 0.2, gain: [1, 2] },
  { name: 'slant', kind: 'pass', form: 'gun', routes: { [X]: [[0.2, 3.2], [8, 8.4]], [H]: [[0, 2], [-6, 5]], [Z]: [[0, 16]], [TE]: [[0, 6], [3, 9]], [RB]: [[-5, 3], [-9, 5]] }, to: X, at: 1.5, gain: [7, 14] },
  { name: 'curl', kind: 'pass', form: 'trips', routes: { [X]: [[0, 9], [0.4, 12], [1, 10.4]], [H]: [[0, 6], [5, 6.4]], [Z]: [[0, 9], [0, 12], [-0.6, 10.3]], [TE]: [[-1, 7], [-5, 14]] }, to: Z, at: 2.2, gain: [10, 13] },
  { name: 'out', kind: 'pass', form: 'gun', routes: { [H]: [[0, 7], [-1, 9], [-9, 9.6]], [X]: [[0, 22]], [Z]: [[0, 10], [-7, 17]], [TE]: [[0, 4], [5, 4.5]] }, to: H, at: 1.95, gain: [8, 11] },
  { name: 'go', kind: 'pass', form: 'trips', routes: { [Z]: [[1, 8], [1.6, 44]], [X]: [[0, 13], [7, 30]], [H]: [[0, 11], [-9, 13]], [TE]: [[0, 4], [-9, 5]] }, to: Z, at: 2.6, gain: [28, 42] },
  { name: 'post', kind: 'pass', form: 'gun', routes: { [X]: [[0, 12], [11, 32]], [Z]: [[0, 13], [-2, 11]], [H]: [[0, 5], [-7, 6]], [TE]: [[0, 9], [10, 11]] }, to: X, at: 2.5, gain: [20, 30] },
  { name: 'cross', kind: 'pass', form: 'eye', fake: true, routes: { [TE]: [[0, 4], [-6, 10], [-19, 13]], [Z]: [[0, 13], [-8, 26]], [X]: [[0, 18]], [H]: [[4, 2], [8, 6]] }, to: TE, at: 2.6, gain: [12, 22] },
  { name: 'screen', kind: 'pass', form: 'gun', screen: true, routes: { [RB]: [[-3.4, -0.4], [-6.6, 0.4]], [X]: [[0, 9]], [H]: [[0, 9]], [Z]: [[0, 18]], [TE]: [[0, 9]] }, to: RB, at: 1.75, gain: [2, 17] },
  { name: 'fade', kind: 'pass', form: 'trips', routes: { [X]: [[-1.4, 5], [-2.6, 13]], [H]: [[0, 5], [-6, 6]], [TE]: [[0, 7], [-8, 8]], [Z]: [[0, 6], [-5, 6.5]] }, to: X, at: 1.5, gain: [8, 13] },
];

/** Kicks: where the eleven of the attack and those against them stand. For a kick at the goal the quarterback holds the ball and the kicker takes the place of Z, for a punt that of QB. */
export const GOAL_KICK: { off: UV[]; def: UV[] } = {
  off: [[0, -0.72], [-1.25, -1.15], [1.25, -1.15], [-2.45, -1.2], [2.45, -1.2], [0.75, -7.15], [4.9, -2.1], [3.65, -1.25], [-3.65, -1.25], [-1.9, -10.1], [-4.9, -2.1]],
  def: [[-5.4, 1.2], [-1.9, 1.2], [1.9, 1.2], [5.4, 1.2], [-3.1, 1.2], [3.1, 1.2], [-0.7, 1.2], [-6.8, 1.2], [6.8, 1.2], [0, 9], [1, 3.6]],
};
export const PUNTING: { off: UV[]; def: UV[] } = {
  off: [[0, -0.72], [-1.7, -1.25], [1.7, -1.25], [-3.4, -1.45], [3.4, -1.45], [0, -14.5], [1.6, -6.5], [5, -1.8], [-18, -0.9], [18, -0.9], [-5, -1.8]],
  def: [[-4.4, 1.25], [-1.2, 1.25], [1.3, 1.25], [4.4, 1.25], [-2.8, 1.3], [2.8, 1.3], [-7, 6], [-17.4, 1.6], [17.4, 1.6], [1, 43], [6, 8]],
};
/** Since 2024 nobody but the kicker moves before the ball comes down: his ten wait at the other team's forty, their blockers five and ten yards behind that. The kicker takes the place of QB. */
export const KICKOFF: { off: UV[]; def: UV[] } = {
  off: [[-2.2, 24.6], [-6.6, 24.6], [2.2, 24.6], [-11, 24.6], [11, 24.6], [-1.8, -8], [15.4, 24.6], [6.6, 24.6], [-20, 24.6], [20, 24.6], [-15.4, 24.6]],
  def: [[-7.5, 30.3], [-2.5, 30.3], [2.5, 30.3], [7.5, 30.3], [-12.5, 30.3], [12.5, 30.3], [-17.5, 30.3], [-5, 35], [5, 35], [6, 60], [-6, 61.5]],
};

const pick = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];
/** What the attack calls. togo: to a first down, left: to the goal. */
export function call(down: number, togo: number, left: number, last: string): Play | 'punt' | 'goal' {
  if (down === 4 && !(togo <= 1 && left < 45 && left > 2)) return left < 38 ? 'goal' : 'punt';
  if ((down >= 3 && togo <= 1) || left < 1.5) return PLAYS.find((p) => p.name === 'sneak')!;
  const long = togo > 7 && down > 1, fits = PLAYS.filter((p) => p.name !== last && p.name !== 'sneak' && (left > 13 ? p.name !== 'fade' : p.kind === 'run' || ['slant', 'fade', 'screen'].includes(p.name)) && (!['go', 'post'].includes(p.name) || left > 24) && (!long || p.kind === 'pass' || p.name === 'draw'));
  return pick(fits.filter((p) => (p.kind === 'run') === (Math.random() < (left < 6 ? 0.6 : 0.42)))) ?? pick(fits);
}
