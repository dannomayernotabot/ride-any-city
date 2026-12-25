import { blend, Body, CHEST, cross, dot, HEAD, lean, LIMB, mix, out, RAD, sub, TURN, unit, type V, write } from './poses';

// How somebody waves. Only greeters need it, so it comes with them. The last step up is the first of a loop, and the way down retraces the arc.
export const LIFT = 10, SWING = 8;
export const WAVES = {
  hail: { side: 1, shoulder: 100, swing: 25, wrist: 6, hz: 1.6, rounds: 6 },
  greet: { side: 0, shoulder: 5, swing: 9, wrist: 11, hz: 2.2, rounds: 6 },
};
export type Wave = keyof typeof WAVES;
export function wave(b: Body, stand: ArrayLike<number>, what: Wave, step: number) {
  const { side, shoulder, swing, wrist } = WAVES[what], l = LIMB[side], s = out(side), big = what === 'hail';
  const up = Math.min(1, step / LIFT), t = TURN * Math.max(0, step - LIFT) / SWING, beat = Math.sin(t), k = b.joints[LIMB[0].thigh * 3 + 1] / 0.93;
  lean({ k, ankle: b.joints[LIMB[0].foot * 3 + 1], stand: () => b.load(stand, 0) }, 0, 1);
  if (!up) return;
  const v = unit(sub(b.at(l.hand), b.at(l.fore)));
  b.tip(CHEST, s * up * (-2.8 + 0.9 * beat)); b.tip(HEAD, s * up * (4 - 1.6 * beat)); b.bow(HEAD, -up * (2 + 0.6 * Math.sin(t - 0.5)));
  b.tip(l.collar, -s * up * (big ? 9 : 3));
  // Let the elbow lead out, then fold the forearm forward and up. Roll the upper arm so the crook turns up with it.
  b.tip(l.arm, -s * up * (shoulder + (big ? 3 : 1) * beat));
  b.bow(l.arm, -up * (big ? 12 : 22));
  b.turn(l.arm, sub(b.at(l.fore), b.at(l.arm)), s * up * (big ? 69 : 20));
  const pitch = mix(Math.atan2(-v[2], -v[1]), (big ? 169 : 156) * RAD, up);
  const roll = s * (swing * beat + (big ? -3 : 4)) * RAD * up, sin = Math.sin(pitch), cos = Math.cos(pitch);
  const angle = Math.asin(v[0]) * (1 - up) + roll, r = Math.cos(angle), forward: V = [Math.sin(angle), -cos * r, -sin * r];
  b.aim(l.fore, l.hand, forward);
  const h = b.hand(side), fingers = unit(forward), palm: V = [-s * Math.cos(up * Math.PI / 2), -sin * up, cos * up];
  // Share the turn between wrist and forearm. The last flick trails the elbow.
  const twist = Math.atan2(dot(cross(h.palm, palm), fingers), dot(h.palm, palm)) / RAD;
  b.turn(l.fore, fingers, twist * 0.72 * up);
  b.palm(side, blend(h.fingers, fingers, up), blend(h.palm, palm, up));
  b.bow(l.hand, -up * (big ? 5 : 16));
  b.tip(l.hand, s * up * wrist * Math.sin(t - 0.45));
  b.curl(side, -0.12 * up, -0.18 * up);
}
export function wavePoses(joints: Float32Array, stand: Int16Array, what: Wave, width: number, put: (i: number, v: number) => void) {
  const b = new Body(joints);
  for (let i = 0; i <= LIFT + SWING; i++) { wave(b, stand, what, i); write(b, width, i, put); }
}
