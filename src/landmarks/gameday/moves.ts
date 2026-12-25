import { P, type Pose } from './figure';

// How everybody on the turf moves. A posture says where hips, hands and feet are (see P in figure.ts); moves are postures one after
// the other, and walking and running are worked out, so that no foot slides over the grass.

const { sin, cos, PI, min, max } = Math;
export const ease = (a: number, b: number, v: number) => { const k = min(1, max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Side by side, away from the body: hand: x, y, z of the wrist, 0 from the chest or 1 from the ground, elbow. foot: x, z, how high, toes down, knee outwards. */
type Hand = [x: number, y: number, z: number, from?: number, elbow?: number]; type Foot = [x: number, z: number, up?: number, toes?: number, out?: number];
interface Said { x?: number; y?: number; z?: number; lean?: number; side?: number; turn?: number; bow?: number; curl?: number; twist?: number; nod?: number; look?: number; tip?: number; roll?: number; rise?: number; level?: number; l?: Hand; r?: Hand; both?: Hand; lf?: Foot; rf?: Foot; feet?: Foot }
const hand = (p: Pose, at: number, [x, y, z, from = 0, elbow = 0.35]: Hand) => { p[at] = x; p[at + 1] = y; p[at + 2] = z; p[at + 3] = from; p[at + 4] = elbow; };
const foot = (p: Pose, at: number, x: number, z: number, up = 0, toes = 0, out = 0.12) => { p[at] = x; p[at + 1] = up + 0.09 * cos(toes) + (toes > 0 ? 0.15 : -0.07) * sin(toes); p[at + 2] = z; p[at + 3] = toes; p[at + 4] = out; };
/** A posture from what is special about it. Everything else stands at ease. */
export function pose(o: Said = {}, p: Pose = new Float32Array(P.size)): Pose {
  p.fill(0); p[P.y] = 0.965; p[P.level] = 0.85;
  for (const k of ['x', 'y', 'z', 'lean', 'side', 'turn', 'bow', 'curl', 'twist', 'nod', 'look', 'tip', 'roll', 'rise', 'level'] as const) if (o[k] !== undefined) p[P[k]] = o[k];
  const b = o.both ?? [0.26, 0.94, -0.05], f = o.feet ?? [0.13, 0], [lx, ...lr] = b, [fx, ...fr] = f;
  hand(p, P.left, o.l ?? [-lx, ...lr] as Hand); hand(p, P.right, o.r ?? [lx, ...lr] as Hand); foot(p, P.footL, ...(o.lf ?? [-fx, ...fr] as Foot)); foot(p, P.footR, ...(o.rf ?? [fx, ...fr] as Foot)); return p;
}
export const blend = (p: Pose, a: Pose, b: Pose, k: number) => { for (let i = 0; i < p.length; i++) p[i] = a[i] + (b[i] - a[i]) * k; };
type Clip = [at: number, p: Pose][];
/** Goes through postures, softly from one to the next. */
export function clip(p: Pose, c: Clip, t: number) {
  let i = 0; while (i < c.length - 2 && t > c[i + 1][0]) i++;
  blend(p, c[i][1], c[i + 1][1], ease(c[i][0], c[i + 1][0], t));
}
/** Only the arms of another posture. */
export const arms = (p: Pose, a: Pose, k = 1, from: number = P.left, to: number = P.footL) => { for (let i = from; i < to; i++) p[i] += (a[i] - p[i]) * k; };

/** How far one goes with a left and a right step: backwards they are shorter. f: how fast forward. */
export const stride = (v: number, f = v) => min(4.5, 0.8 + 0.48 * v) * (v ? 1 - 0.4 * max(0, -f / v) : 1);
/** Walking and running in any direction. phase: 0 when the left foot lands, 0.5 when the right one does. f: how fast forward, r: to the right, in metres a second. */
export function gait(p: Pose, phase: number, f: number, r: number, crouch = 0) {
  const v = Math.hypot(f, r), ux = v ? r / v : 0, uz = v ? -f / v : -1, on = ease(0.05, 0.7, v), run = ease(1.9, 3.6, v), fast = ease(3, 8.4, v), ahead = max(0, -uz), duty = 0.63 - 0.24 * run - 0.15 * fast, way = min(1.02, stride(v, f) * duty) * on, wide = 0.12 - 0.045 * fast + 0.1 * crouch + 0.05 * Math.abs(ux);
  p.fill(0); p[P.level] = 0.85;
  for (const s of [-1, 1]) {
    const ph = (phase + (s > 0 ? 0.5 : 0)) % 1; let d: number, up = 0, toes: number; const push = (0.3 + 0.6 * run) * ahead;
    if (ph < duty) { const k = ph / duty; d = way * (0.5 - k); toes = push * ease(0.55, 1, k) - 0.22 * (1 - run) * ahead * (1 - ease(0, 0.22, k)); }
    else { const k = (ph - duty) / (1 - duty), e = k * k * (3 - 2 * k); d = way * (e - 0.5); up = sin(PI * k ** 0.72) * (0.07 + (0.1 * run + 0.4 * fast) * (0.25 + 0.75 * ahead)); toes = mix(push, -0.22 * (1 - run) * ahead, e) + 0.7 * fast * ahead * sin(PI * k) * (1 - k); }
    d -= 0.13 * fast; foot(p, s < 0 ? P.footL : P.footR, s * wide + ux * d, uz * d, up * on, toes * on, 0.08 + 0.25 * crouch);
  }
  const beat = 2 * PI * phase, swing = cos(beat) * on, bob = cos(2 * (beat - PI * duty)) * on;
  p[P.y] = 0.955 - 0.065 * run - 0.13 * crouch - mix(-0.014, 0.034, run) * bob; p[P.x] = -0.022 * (1 - run) * on * cos(beat - PI * duty);
  p[P.lean] = (0.03 + 0.1 * run + 0.13 * fast) * -uz * on + 0.28 * crouch; p[P.bow] = 0.03 + 0.05 * run * ahead + 0.22 * crouch; p[P.turn] = (0.08 + 0.12 * run) * swing * ahead; p[P.twist] = -2.1 * p[P.turn]; p[P.side] = 0.05 * ux * run;
  for (const s of [-1, 1]) {
    const c = (0.5 + 0.5 * s * swing), at = s < 0 ? P.left : P.right, w = min(1, run + crouch * 0.6);
    p[at] = s * mix(0.255, mix(0.29, 0.11, c), w); p[at + 1] = mix(0.945 + 0.03 * c, mix(1.06, 1.35, c), w); p[at + 2] = mix(0.08 - 0.28 * c, mix(0.15, -0.36, c), w); p[at + 4] = mix(0.2, 0.45, w);
  }
}
/** Breathing and shifting one's weight, for whoever stands. */
export function idle(p: Pose, t: number, much = 1) {
  const a = sin(t * 0.55) * much; p[P.x] += 0.025 * a; p[P.side] += 0.03 * a; p[P.curl] -= 0.045 * a; p[P.bow] += 0.012 * sin(t * 1.7); p[P.look] += 0.35 * sin(t * 0.31) * sin(t * 0.83) * much; p[P.nod] += 0.05 * sin(t * 0.47) * much;
}

export const STAND = pose(), HIPS = pose({ both: [0.215, 1.05, 0.02, 0, 0.95], feet: [0.17, 0, 0, 0, 0.2] }), CROSSED = pose({ l: [0.1, 1.2, -0.215, 0, 0.55], r: [-0.12, 1.245, -0.2, 0, 0.55], feet: [0.16, 0, 0, 0, 0.2] });
export const KNEES = pose({ y: 0.88, z: 0.12, lean: 0.62, bow: 0.42, both: [0.185, 0.62, -0.17, 1, 0.75], feet: [0.19, 0, 0, 0, 0.18] });
// Before the snap.
export const THREE_ = pose({ y: 0.63, z: 0.17, lean: 1.16, bow: 0.34, r: [0.12, 0.17, -0.47, 1, 0.3], l: [-0.22, 0.5, -0.1, 1, 0.9], lf: [-0.27, -0.12, 0, 0.12, 0.3], rf: [0.27, 0.24, 0, 0.75, 0.25] });
export const FOUR = pose({ y: 0.64, z: 0.2, lean: 1.3, bow: 0.26, both: [0.17, 0.17, -0.48, 1, 0.3], lf: [-0.22, -0.1, 0, 0.35, 0.2], rf: [0.22, 0.34, 0, 0.9, 0.15] });
export const SNAPPER = pose({ y: 0.7, z: 0.2, lean: 1.12, bow: 0.36, both: [0.075, 0.26, -0.5, 1, 0.5], feet: [0.32, 0.12, 0, 0.1, 0.3] });
export const READY = pose({ y: 0.83, z: 0.09, lean: 0.52, bow: 0.3, both: [0.24, 0.74, -0.34, 1, 0.7], feet: [0.27, 0.02, 0, 0.12, 0.28] }), BACKED = pose({ y: 0.89, z: 0.05, lean: 0.36, bow: 0.2, both: [0.24, 1.05, -0.24, 0, 0.6], lf: [-0.17, -0.14], rf: [0.17, 0.18, 0, 0.3] });
export const WIDEOUT = pose({ y: 0.87, lean: 0.36, bow: 0.16, l: [-0.25, 1.06, -0.26, 0, 0.4], r: [0.27, 0.98, 0.02, 0, 0.35], lf: [-0.09, -0.32, 0, 0, 0.05], rf: [0.1, 0.36, 0, 0.85, 0.05] });
export const GUN = pose({ y: 0.9, lean: 0.16, bow: 0.12, both: [0.095, 1.16, -0.36, 0, 0.45], lf: [-0.21, -0.1], rf: [0.2, 0.12, 0, 0.2] }), UNDER = pose({ y: 0.82, z: 0.12, lean: 0.42, bow: 0.2, both: [0.05, 0.72, -0.4, 1, 0.6], feet: [0.22, 0, 0, 0, 0.3] });
export const BEHIND = pose({ y: 0.85, z: 0.06, lean: 0.45, bow: 0.28, both: [0.2, 0.64, -0.2, 1, 0.7], feet: [0.2, 0.02, 0, 0.1, 0.2] });
// With the ball, with the hands, against somebody.
export const TUCK = pose({ r: [0.09, 1.19, -0.215, 0, 0.35] }), HOLD = pose({ both: [0.085, 1.3, -0.25, 0, 0.75] }), GIVE = pose({ r: [0.32, 1.0, -0.4, 0, 0.3], l: [-0.2, 1.1, -0.2, 0, 0.4] }), TAKE = pose({ l: [-0.02, 1.3, -0.24, 0, 1.25], r: [0.06, 1.05, -0.24, 0, 0.45] });
export const PUSH = pose({ both: [0.15, 1.36, -0.5, 0, 0.8] }), WRAP = pose({ both: [0.2, 1.3, -0.52, 0, 0.9] }), UP = pose({ both: [0.21, 2.02, -0.1, 0, 1.3] }), SWIM = pose({ r: [0.12, 1.85, -0.34, 0, 1.2], l: [-0.25, 1.1, -0.35, 0, 0.6] });
const COCK = pose({ y: 0.9, z: 0.08, lean: -0.04, turn: 0.6, twist: 0.75, r: [0.34, 1.6, 0.14, 0, 0.9], l: [-0.2, 1.42, -0.42, 0, 0.9], lf: [-0.13, -0.3, 0.02, -0.1], rf: [0.15, 0.3, 0, 0.15, 0.7] });
export const THROW: Clip = [[0, pose({ y: 0.92, turn: 0.45, twist: 0.45, both: [0.09, 1.33, -0.25, 0, 0.75], lf: [-0.13, -0.16], rf: [0.15, 0.22, 0, 0.1, 0.6] })], [0.24, COCK], [0.36, pose({ y: 0.91, z: -0.06, lean: 0.14, bow: 0.08, turn: 0.1, twist: -0.1, r: [0.27, 1.95, -0.22, 0, 1], l: [-0.24, 1.15, -0.24, 0, 0.6], lf: [-0.13, -0.4], rf: [0.14, 0.28, 0, 0.6, 0.3] })],
  [0.56, pose({ y: 0.89, z: -0.14, lean: 0.32, bow: 0.3, turn: -0.2, twist: -0.55, curl: -0.1, r: [-0.1, 1.0, -0.4, 0, 0.8], l: [-0.26, 1.02, 0.02, 0, 0.5], lf: [-0.13, -0.4], rf: [0.12, 0.2, 0.06, 0.9] })], [1, pose({ y: 0.94, bow: 0.1, both: [0.24, 1.02, -0.16] })]];
/** When the ball leaves the hand. */
export const RELEASE = 0.35;
// On the ground and up again.
export const PRONE = pose({ y: 1, tip: 1.5, rise: 0.16, nod: -0.25, both: [0.27, 1.72, -0.1, 0, 1], lf: [-0.16, 0.0, 0, 1.25], rf: [0.13, -0.02, 0.12, 1.2, 0.5] }), HUG = pose({ y: 1, tip: 1.48, rise: 0.17, bow: 0.12, twist: 0.2, r: [0.05, 1.2, -0.2, 0, 0.4], l: [0, 1.3, -0.22, 0, 0.5], lf: [-0.13, 0.0, 0.18, 1.1, 0.5], rf: [0.13, 0.05, 0, 1.2] });
export const SUPINE = pose({ y: 0.98, tip: -1.5, rise: 0.17, bow: 0.12, nod: 0.3, both: [0.42, 1.12, 0.04, 0, 0.8], lf: [-0.17, -0.02, 0.36, 0.1, 0.15], rf: [0.16, 0.0, 0.02, 0.4] }), LATERAL = pose({ y: 1, tip: 0.35, roll: 1.45, rise: 0.23, bow: 0.25, r: [0.05, 1.2, -0.2, 0, 0.4], l: [-0.05, 1.3, -0.24, 0, 0.6], lf: [-0.1, -0.1, 0.2, 0.7], rf: [0.1, 0.05, 0.05, 1] });
const TRIP = pose({ y: 0.82, tip: 0.62, rise: 0.02, bow: 0.22, r: [0.08, 1.2, -0.21, 0, 0.35], l: [-0.28, 1.35, -0.42, 0, 0.6], lf: [-0.13, 0.3, 0.12, 1], rf: [0.12, 0.05, 0.02, 0.8] }), FOURS = pose({ y: 0.5, z: 0.3, lean: 1.3, bow: 0.05, both: [0.2, 0.2, -0.3, 1, 0.2], lf: [-0.14, 0.72, 0, 1.3], rf: [0.14, 0.66, 0, 1.3] });
export const KNEEL = pose({ y: 0.53, lean: 0.3, bow: 0.2, l: [-0.14, 0.56, -0.26, 1, 0.5], r: [0.24, 0.6, -0.1, 1, 0.5], lf: [-0.14, -0.28], rf: [0.13, 0.4, 0, 1.25] }), SAT = pose({ y: 0.17, z: 0.35, lean: -0.25, bow: 0.4, both: [0.3, 0.2, 0.55, 1, 0.3], lf: [-0.15, -0.28, 0, 0, 0.25], rf: [0.15, -0.38, 0, -0.1, 0.2] });
export const FALL: Clip = [[0, TRIP], [0.22, TRIP], [0.52, HUG]], DIVE: Clip = [[0, pose({ y: 0.8, tip: 0.55, bow: 0.1, both: [0.19, 1.42, -0.5, 0, 0.9], lf: [-0.13, 0.15, 0.05, 0.9], rf: [0.13, 0.3, 0.1, 1.1] })], [0.18, pose({ y: 0.88, tip: 0.95, rise: 0.08, both: [0.19, 1.48, -0.46, 0, 0.9], lf: [-0.13, 0.1, 0.1, 1.1], rf: [0.13, 0.2, 0.15, 1.2] })], [0.5, PRONE]];
export const BACKWARDS: Clip = [[0, pose({ y: 0.84, tip: -0.4, bow: 0.35, both: [0.12, 1.25, -0.24, 0, 0.5], lf: [-0.14, -0.2, 0.1, -0.2], rf: [0.14, -0.1, 0.02] })], [0.42, SUPINE], [0.6, SUPINE]], ASIDE: Clip = [[0, pose({ y: 0.85, tip: 0.3, roll: 0.5, bow: 0.2, r: [0.08, 1.2, -0.21, 0, 0.35], l: [-0.3, 1.3, -0.3, 0, 0.8], lf: [-0.1, 0.2, 0.15, 0.8], rf: [0.1, 0, 0, 0.5] })], [0.46, LATERAL], [0.7, LATERAL]];
export const RISE: Clip = [[0, HUG], [0.45, FOURS], [1.0, KNEEL], [1.65, STAND]], RISE_BACK: Clip = [[0, SUPINE], [0.5, SAT], [1.1, KNEEL], [1.75, STAND]], LOW = 1.75;
// Kicks: the left foot stands, the right one swings.
export const KICK: Clip = [[0, pose({ y: 0.88, lean: -0.06, twist: -0.3, l: [-0.42, 1.4, -0.1, 0, 0.8], r: [0.4, 1.1, 0.2, 0, 0.7], lf: [-0.14, -0.14], rf: [0.14, 0.55, 0.42, 1.2] })], [0.13, pose({ y: 0.88, lean: 0.05, bow: 0.25, l: [-0.45, 1.3, 0.1, 0, 0.9], r: [0.35, 1.05, -0.05, 0, 0.7], lf: [-0.14, 0], rf: [0.1, -0.22, 0.03, 0.7] })], [0.34, pose({ y: 0.95, lean: -0.2, bow: 0.3, turn: -0.35, l: [-0.4, 1.2, 0.15, 0, 0.8], r: [0.3, 1.2, -0.3, 0, 0.7], lf: [-0.14, 0.1, 0.03, 0.5], rf: [-0.02, -0.72, 0.72, 0.6] })], [0.75, pose({ y: 0.92, lf: [-0.12, 0.1], rf: [0.12, -0.3] })]];
export const PUNT: Clip = [[0, pose({ y: 0.9, both: [0.1, 1.1, -0.45, 0, 0.5], lf: [-0.13, -0.25], rf: [0.12, 0.4, 0.25, 1.1] })], [0.16, pose({ y: 0.92, lean: -0.05, bow: 0.15, l: [-0.45, 1.35, -0.1, 0, 0.9], r: [0.3, 1.0, -0.35, 0, 0.5], lf: [-0.13, 0], rf: [0.08, -0.45, 0.28, 0.9] })], [0.4, pose({ y: 0.97, lean: -0.28, bow: 0.35, l: [-0.5, 1.4, 0.05, 0, 0.9], r: [0.35, 1.05, 0.1, 0, 0.6], lf: [-0.13, 0.12, 0.04, 0.7], rf: [0, -0.62, 1.15, 0.9] })], [0.85, pose({ y: 0.92, lf: [-0.12, 0.1], rf: [0.12, -0.25] })]];
export const HOLDER = pose({ y: 0.42, lean: 0.55, bow: 0.4, turn: 0, r: [0.12, 0.42, -0.42, 1, 0.6], l: [-0.06, 0.24, -0.4, 1, 0.5], lf: [-0.17, -0.12, 0, 0, 0.3], rf: [0.14, 0.42, 0, 1.25] });
// Joy and sorrow.
const JOY = [pose({ both: [0.3, 2, -0.08, 0, 1.1], bow: -0.12, nod: -0.25 }), pose({ y: 0.86, both: [0.26, 1.5, -0.34, 0, 0.8], feet: [0.18, 0, 0, 0, 0.2] })], AIR = pose({ y: 1, rise: 0.42, r: [0.24, 2.05, -0.14, 0, 1], l: [-0.35, 1.5, -0.2, 0, 0.8], bow: -0.1, nod: -0.2, lf: [-0.12, 0.3, 0.12, 1], rf: [0.12, 0.2, 0.3, 1] });
export const SLAM: Clip = [[0, pose({ y: 0.93, bow: -0.15, r: [0.3, 1.98, 0.05, 0, 0.9], l: [-0.32, 1.3, -0.25, 0, 0.7], feet: [0.2, 0] })], [0.3, pose({ y: 0.93, bow: -0.18, r: [0.3, 2.0, 0.12, 0, 0.9], l: [-0.32, 1.35, -0.25, 0, 0.7], feet: [0.2, 0] })], [0.45, pose({ y: 0.82, lean: 0.4, bow: 0.5, r: [0.15, 0.85, -0.42, 0, 0.6], l: [-0.35, 1.1, 0.1, 0, 0.6], feet: [0.2, 0, 0, 0, 0.2] })], [0.9, JOY[0]]];
/** Jumps, waves both arms or shakes the hips. what: 0 to 3. */
export function rejoice(p: Pose, t: number, what: number) {
  if (what === 0) { const k = (t * 1.35) % 1; if (k < 0.55) blend(p, JOY[1], AIR, sin((k / 0.55) * PI)); else blend(p, JOY[1], JOY[0], 0.25); }
  else if (what === 1) { blend(p, JOY[0], JOY[1], 0.5 + 0.5 * sin(t * 9)); p[P.y] -= 0.05; }
  else if (what === 2) { const b = t * 7.5; pose({ y: 0.88, bow: 0.12, feet: [0.2, 0, 0, 0, 0.35] }, p); p[P.x] = 0.06 * sin(b); p[P.side] = 0.16 * sin(b); p[P.curl] = -0.28 * sin(b); p[P.twist] = 0.3 * sin(b / 2); for (const s of [-1, 1]) { const at = s < 0 ? P.left : P.right, k = 0.5 + 0.5 * s * sin(b); p[at] = 0.24 * s; p[at + 1] = 1.2 + 0.4 * k; p[at + 2] = -0.34; p[at + 4] = 0.8; } }
  else { blend(p, HIPS, JOY[0], ease(-0.3, 0.6, sin(t * 2.2))); p[P.y] += 0.03 * sin(t * 12); }
}
/** Two who shake hands, one with his arm up and one with it down. */
export const SHAKE = [pose({ r: [0, 1.22, -0.43, 0, 0.35], bow: 0.05 }), pose({ r: [0, 1.1, -0.43, 0, 0.35], bow: 0.08 })];
/** Pulls a rope down, one hand after the other. */
export const PULL = [pose({ l: [-0.05, 2.0, -0.3, 0, 0.7], r: [0.06, 1.25, -0.3, 0, 0.5], nod: -0.6 }), pose({ y: 0.9, bow: 0.1, l: [-0.05, 1.25, -0.3, 0, 0.5], r: [0.06, 2.0, -0.3, 0, 0.7], nod: -0.6 })];
export const POINT = pose({ r: [0.2, 1.47, -0.56, 0, 0.7], bow: 0.05 }), CLAP = [pose({ both: [0.05, 1.36, -0.36, 0, 0.8] }), pose({ both: [0.21, 1.34, -0.32, 0, 0.8] })];
// Officials.
export const SCORE = pose({ both: [0.2, 2.03, -0.02, 0, 1] }), WHISTLE = pose({ r: [0.05, 1.6, -0.19, 0, 0.7], l: [-0.24, 0.95, -0.04] }), SPOT = pose({ y: 0.55, z: 0.12, lean: 0.95, bow: 0.4, both: [0.09, 0.27, -0.42, 1, 0.6], lf: [-0.17, -0.12, 0, 0.1, 0.4], rf: [0.17, 0.25, 0, 0.8, 0.4] }), STOP = [pose({ both: [0.33, 1.95, -0.06, 0, 1.1] }), pose({ l: [0.08, 1.92, -0.14, 0, 1.1], r: [-0.08, 1.95, -0.12, 0, 1.1] })], NONE = [pose({ both: [0.42, 1.2, -0.3, 0, 0.6] }), pose({ l: [0.12, 1.16, -0.38, 0, 0.6], r: [-0.12, 1.2, -0.36, 0, 0.6] })];
export const WAVING = [pose({ r: [0.36, 1.98, -0.05, 0, 1] }), pose({ r: [0.08, 2.0, -0.08, 0, 1] })], CATCH = pose({ y: 0.92, both: [0.11, 1.42, -0.42, 0, 0.7], nod: -0.35, feet: [0.16, 0] });
// At the edge of the field.
export const SIT = pose({ y: 0.71, lean: 0.22, bow: 0.3, both: [0.16, 0.74, -0.36, 1, 0.6], feet: [0.17, -0.42, 0, 0, 0.12] }), LOLL = pose({ y: 0.71, lean: -0.16, bow: 0.1, both: [0.24, 0.8, -0.16, 1, 0.6], feet: [0.2, -0.5, 0, 0, 0.2] }), SHOOT = pose({ y: 0.53, lean: 0.12, bow: 0.12, level: 1, l: [-0.03, 1.55, -0.33, 0, 0.4], r: [0.09, 1.55, -0.2, 0, 0.6], lf: [-0.14, -0.28], rf: [0.13, 0.4, 0, 1.25] }), READS = pose({ l: [-0.16, 1.2, -0.3, 0, 0.3], r: [0.16, 1.28, -0.28, 0, 0.6], nod: 0.35 }), CALL = pose({ y: 0.94, bow: 0.12, l: [-0.09, 1.58, -0.2, 0, 0.9], r: [0.09, 1.58, -0.2, 0, 0.9] }), GRIP = pose({ r: [0.13, 1.22, -0.34, 0, 0.5], l: [-0.24, 0.95, -0.04] }), FILM = pose({ y: 0.93, lean: 0.1, bow: 0.1, l: [-0.2, 1.3, -0.3, 0, 0.6], r: [0.2, 1.3, -0.3, 0, 0.6], lf: [-0.17, -0.15], rf: [0.17, 0.15] });
/** Six figures of a dance with tassels, one for each beat. */
const DANCE = [pose({ both: [0.42, 1.92, -0.05, 0, 1], feet: [0.2, 0] }), pose({ y: 0.9, both: [0.2, 1.05, 0.02, 0, 0.95], feet: [0.22, 0, 0, 0, 0.3] }), pose({ r: [0.62, 1.7, -0.05, 0, 0.8], l: [-0.55, 1.1, -0.05, 0, 0.6], side: 0.1, curl: 0.15, feet: [0.22, 0] }), pose({ l: [-0.62, 1.7, -0.05, 0, 0.8], r: [0.55, 1.1, -0.05, 0, 0.6], side: -0.1, curl: -0.15, feet: [0.22, 0] }), pose({ y: 0.96, lean: -0.08, both: [0.45, 1.62, -0.05, 0, 0.8], lf: [-0.1, 0], rf: [0.1, -0.52, 0.62, 0.7] }), pose({ y: 0.88, both: [0.1, 1.38, -0.42, 0, 0.8], feet: [0.2, 0, 0, 0, 0.3] })];
export function dance(p: Pose, t: number) { const b = t * 2.1, i = Math.floor(b), of = (n: number) => DANCE[[0, 1, 2, 3, 0, 1, 4, 5][n % 8]]; blend(p, of(i), of(i + 1), ease(0.35, 0.9, b - i)); p[P.y] -= 0.035 * (0.5 + 0.5 * cos(b * 2 * PI)); }
