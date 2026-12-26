// How people hold themselves. From two things that were recorded, a walk and a way to stand, this makes everything else they do:
// the arms and legs reach for a point and the rest follows. All people have the same bones, so a pose is written once for everybody.
// They look to -z, their right hand is at +x, and the measures are metres of someone whose hips are 0.93 high.

const SIDE = ['Clavicle', 'UpperArm', 'Forearm', 'Hand', ...[0, 1, 2, 3, 4].flatMap((f) => [`Finger${f}`, `Finger${f}1`, `Finger${f}2`]), 'Thigh', 'Calf', 'Foot', 'Toe0'];
/** In the order in which tools/people.mjs packs them. */
export const BONES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['L', 'R'].flatMap((s) => SIDE.map((b) => `${s}_${b}`))];
const N = BONES.length, bone = (name: string) => BONES.indexOf(name);
const ABOVE = BONES.map((b) => {
  if (b === 'Pelvis') return -1; const s = b.slice(0, 2), k = b.slice(2);
  const up: Record<string, string> = { Spine: 'Pelvis', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck' }, of: Record<string, string> = { Clavicle: 'Spine2', UpperArm: s + 'Clavicle', Forearm: s + 'UpperArm', Hand: s + 'Forearm', Thigh: 'Pelvis', Calf: s + 'Thigh', Foot: s + 'Calf', Toe0: s + 'Foot' };
  return bone(up[b] ?? of[k] ?? (k.length === 7 ? s + 'Hand' : s + k.slice(0, 7) + (k[8] ? '1' : k.length === 8 && k[7] === '2' ? '1' : '')));
});
/** Each bone with all that hang on it. */
const BELOW = BONES.map((_, b) => BONES.map((_, i) => i).filter((i) => { for (let k = i; k >= 0; k = ABOVE[k]) if (k === b) return true; return false; }));
export const PELVIS = 0, SPINE = 1, CHEST = 3, NECK = 4, HEAD = 5;
/** The bones of one side: 0 left, 1 right. */
export const LIMB = ['L', 'R'].map((s) => { const b = (k: string) => bone(`${s}_${k}`); return { collar: b('Clavicle'), arm: b('UpperArm'), fore: b('Forearm'), hand: b('Hand'), thigh: b('Thigh'), calf: b('Calf'), foot: b('Foot'), toe: b('Toe0'), fingers: [1, 2, 3, 4].map((f) => [b(`Finger${f}`), b(`Finger${f}1`), b(`Finger${f}2`)]), thumb: [b('Finger0'), b('Finger01'), b('Finger02')] }; });

export type V = [number, number, number];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: V) => Math.hypot(...a);
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a: number, b: number, k: number) => a + (b - a) * k, blend = (a: V, b: V, k: number): V => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)], ease = (k: number) => k * k * (3 - 2 * k);
export const RAD = Math.PI / 180, TURN = Math.PI * 2;

/** The points of a hand: which way the fingers and the thumb's side point, and what the palm looks at. */
export interface Hand { at: V; fingers: V; thumb: V; palm: V }

/** A skeleton that can be bent. q: how each bone is turned since the scan, p: where its joint is now. */
export class Body {
  readonly q = new Float32Array(N * 4); readonly p = new Float32Array(N * 3);
  /** joints: where they were in the scan. */
  constructor(readonly joints: ArrayLike<number>) { this.rest(); }
  rest() { for (let b = 0; b < N; b++) { this.q.set([0, 0, 0, 1], b * 4); for (let k = 0; k < 3; k++) this.p[b * 3 + k] = this.joints[b * 3 + k]; } return this; }
  /** Takes a pose as it was recorded: seven numbers for each bone, how it turns and where it goes. */
  load(move: ArrayLike<number>, frame: number, next = frame, k = 0) {
    const { q, p, joints: J } = this, v = [0, 0, 0, 0, 0, 0, 0];
    for (let b = 0; b < N; b++) {
      const i = (frame * N + b) * 7, j = (next * N + b) * 7; let same = 0;
      for (let c = 0; c < 4; c++) same += move[i + c] * move[j + c];
      for (let c = 0; c < 7; c++) v[c] = move[i + c] * (1 - k) + move[j + c] * (c < 4 && same < 0 ? -k : k);
      const l = Math.hypot(v[0], v[1], v[2], v[3]); q[b * 4] = v[0] / l; q[b * 4 + 1] = v[1] / l; q[b * 4 + 2] = v[2] / l; q[b * 4 + 3] = v[3] / l;
      const r = this.apply(b, [J[b * 3], J[b * 3 + 1], J[b * 3 + 2]]); for (let c = 0; c < 3; c++) p[b * 3 + c] = r[c] + v[4 + c] / 8192;
    }
    return this;
  }
  at(b: number): V { return [this.p[b * 3], this.p[b * 3 + 1], this.p[b * 3 + 2]]; }
  private apply(b: number, v: V): V {
    const q = this.q, o = b * 4, x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3], a = 2 * (y * v[2] - z * v[1]), c = 2 * (z * v[0] - x * v[2]), d = 2 * (x * v[1] - y * v[0]);
    return [v[0] + w * a + y * d - z * c, v[1] + w * c + z * a - x * d, v[2] + w * d + x * c - y * a];
  }
  /** Turns a bone, and all that hangs on it, around its joint. */
  spin(b: number, x: number, y: number, z: number, w: number) {
    const { q, p } = this, ox = p[b * 3], oy = p[b * 3 + 1], oz = p[b * 3 + 2];
    for (const i of BELOW[b]) {
      const o = i * 4, e = i * 3, X = q[o], Y = q[o + 1], Z = q[o + 2], W = q[o + 3];
      q[o] = w * X + x * W + y * Z - z * Y; q[o + 1] = w * Y - x * Z + y * W + z * X; q[o + 2] = w * Z + x * Y - y * X + z * W; q[o + 3] = w * W - x * X - y * Y - z * Z;
      const vx = p[e] - ox, vy = p[e + 1] - oy, vz = p[e + 2] - oz, a = 2 * (y * vz - z * vy), c = 2 * (z * vx - x * vz), d = 2 * (x * vy - y * vx);
      p[e] = ox + vx + w * a + y * d - z * c; p[e + 1] = oy + vy + w * c + z * a - x * d; p[e + 2] = oz + vz + w * d + x * c - y * a;
    }
  }
  /** The same around an axis, in degrees. */
  turn(b: number, axis: V, deg: number) { const [x, y, z] = unit(axis), s = Math.sin((deg * RAD) / 2); this.spin(b, x * s, y * s, z * s, Math.cos((deg * RAD) / 2)); }
  /** Leans forward. */ bow(b: number, deg: number) { this.turn(b, [1, 0, 0], -deg); }
  /** Turns to the left. */ look(b: number, deg: number) { this.turn(b, [0, 1, 0], deg); }
  /** Tips over to the right. */ tip(b: number, deg: number) { this.turn(b, [0, 0, 1], -deg); }
  /** Turns a bone so that the next joint lies in this direction. */
  aim(b: number, next: number, to: V) {
    const a = unit(sub(this.at(next), this.at(b))), c = unit(to), w = 1 + dot(a, c);
    if (w < 1e-4) return this.turn(b, Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : [0, 1, 0], 180);
    const x = cross(a, c), l = Math.hypot(...x, w); this.spin(b, x[0] / l, x[1] / l, x[2] / l, w / l);
  }
  /** Bends an arm or a leg so that its end comes to this point. pole: which way the elbow or the knee goes. */
  reach(a: number, b: number, c: number, to: V, pole: V) {
    const A = this.at(a), l0 = len(sub(this.at(b), A)), l1 = len(sub(this.at(c), this.at(b))), way = sub(to, A), d = Math.min(len(way), (l0 + l1) * 0.999), n = unit(way), k = (l0 * l0 + d * d - l1 * l1) / (2 * d), h = Math.sqrt(Math.max(0, l0 * l0 - k * k));
    const side = unit(sub(pole, n.map((v) => v * dot(pole, n)) as V)), mid = n.map((v, i) => A[i] + v * k + side[i] * h) as V;
    this.aim(a, b, sub(mid, A)); this.aim(b, c, sub(n.map((v, i) => A[i] + v * d) as V, this.at(b)));
  }
  shift(x: number, y: number, z: number) { for (let b = 0; b < N; b++) { this.p[b * 3] += x; this.p[b * 3 + 1] += y; this.p[b * 3 + 2] += z; } }
  hand(side: number): Hand {
    const l = LIMB[side], at = this.at(l.hand), fingers = unit(sub(this.at(l.fingers[1][0]), at)), across = sub(this.at(l.fingers[0][0]), this.at(l.fingers[3][0])), thumb = unit(sub(across, fingers.map((v) => v * dot(across, fingers)) as V));
    return { at, fingers, thumb, palm: side ? cross(thumb, fingers) : cross(fingers, thumb) };
  }
  /** Turns the hand: where the fingers point and what the palm looks at. */
  palm(side: number, fingers: V, palm: V) {
    const h = this.hand(side), F = unit(fingers), P = unit(sub(palm, F.map((v) => v * dot(palm, F)) as V)), T = side ? cross(F, P) : cross(P, F);
    // The turn that takes three directions to three others, as a matrix and then as a quaternion.
    const m = [0, 1, 2].map((i) => [0, 1, 2].map((j) => F[i] * h.fingers[j] + T[i] * h.thumb[j] + P[i] * h.palm[j])), t = m[0][0] + m[1][1] + m[2][2];
    let q: number[];
    if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4]; } else { const i = m[0][0] > m[1][1] && m[0][0] > m[2][2] ? 0 : m[1][1] > m[2][2] ? 1 : 2, j = (i + 1) % 3, k = (i + 2) % 3, s = Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]) * 2; q = [0, 0, 0, (m[k][j] - m[j][k]) / s]; q[i] = s / 4; q[j] = (m[j][i] + m[i][j]) / s; q[k] = (m[k][i] + m[i][k]) / s; }
    const l = Math.hypot(...q); this.spin(LIMB[side].hand, q[0] / l, q[1] / l, q[2] / l, q[3] / l);
  }
  /** Closes the hand: 0 as it is, 1 a fist. */
  curl(side: number, k: number, thumb = k) {
    const h = this.hand(side), axis = cross(h.fingers, h.palm), l = LIMB[side];
    for (const f of l.fingers) f.forEach((b, i) => this.turn(b, axis, k * [62, 78, 50][i]));
    l.thumb.forEach((b, i) => this.turn(b, h.fingers, (side ? -1 : 1) * thumb * [26, 12, 10][i])); l.thumb.slice(1).forEach((b) => this.turn(b, axis, thumb * 24));
  }
  /** An arm that brings the hand somewhere. elbow: which way it points. */
  arm(side: number, to: V, elbow: V, fingers?: V, palm?: V, close = 0) { const l = LIMB[side]; this.reach(l.arm, l.fore, l.hand, to, elbow); if (fingers) this.palm(side, fingers, palm!); if (close) this.curl(side, close); }
  /** A leg whose foot stands on this spot, turned as it was in the scan and then by so many degrees to the outside and with the toes down. */
  leg(side: number, to: V, out = 0, down = 0, knee: V = [side ? 0.12 : -0.12, 0, -1]) {
    const l = LIMB[side]; this.reach(l.thigh, l.calf, l.foot, to, knee);
    const o = l.foot * 4, q = this.q; this.spin(l.foot, -q[o], -q[o + 1], -q[o + 2], q[o + 3]);
    if (down) this.bow(l.foot, down); if (out) this.look(l.foot, side ? -out : out);
  }
}

/** What a person is doing. Each is a round of so many pictures and lasts so many seconds; for walks the way counts instead. */
export interface Clip { n: number; secs: number; make: (b: Body, t: number, m: Moves) => void }
interface Moves { /** Someone who walks, at a moment from 0 to 1. */ walk(t: number): Body; stand(): Body; /** How large this person is. */ k: number; ankle: number; foot: [V, V] }

/** Stands with the weight on one leg and breathes. */
export const lean = (m: Pick<Moves, 'stand' | 'ankle' | 'k'>, t: number, side: number) => {
  const b = m.stand(), { k } = m, s = side ? 1 : -1, wave = Math.sin(t * TURN), sway = Math.sin(t * TURN + 1.3);
  b.shift(s * (0.05 + 0.006 * sway) * k, (-0.018 + 0.001 * wave) * k, 0.006 * sway * k); b.tip(PELVIS, -s * 3.5); b.tip(SPINE, s * 3); b.tip(CHEST, s * 1.8); b.tip(NECK, -s * 1.2);
  b.leg(side, [s * 0.095 * k, m.ankle, 0.02], 9); b.leg(1 - side, [-s * 0.15 * k, m.ankle, -0.07 * k], 20);
  b.bow(CHEST, -0.9 * wave); b.bow(NECK, 0.8 * wave); for (const l of LIMB) b.shift(0, 0, 0), b.tip(l.collar, (l === LIMB[1] ? -1 : 1) * 0.7 * wave);
  return b;
};
export const shoulder = (b: Body, side: number) => b.at(LIMB[side].arm), out = (side: number) => (side ? 1 : -1);
/** A point seen from a shoulder: to the outside, up and to the back. */
const from = (b: Body, side: number, k: number, x: number, y: number, z: number): V => { const s = shoulder(b, side); return [s[0] + out(side) * x * k, s[1] + y * k, s[2] + z * k]; };
/** A hand in the pocket of a jacket. */
const pocket = (b: Body, side: number, k: number) => { const h = b.at(LIMB[side].thigh), o = out(side); b.arm(side, [h[0] + o * 0.075 * k, h[1] + 0.085 * k, h[2] - 0.075 * k], [o * 0.75, 0, 0.75], [-o * 0.5, -0.72, -0.45], [-o * 0.6, 0.2, 0.75], 0.25); };
/** Holds a cup. up: 0 before the chest, 1 at the mouth. */
const cup = (b: Body, side: number, k: number, up = 0) => { const o = out(side), h = b.at(HEAD), low = from(b, side, k, -0.02, -0.29, -0.27); b.arm(side, blend(low, [h[0] + o * 0.075 * k, h[1] + 0.005 * k, h[2] - 0.185 * k], up), [o * (0.5 + 0.6 * up), -1 + 0.4 * up, 0.35], [-o * (0.35 + 0.35 * up), 0.1 + 0.4 * up, -0.95 + 0.3 * up], [-o, 0, 0.1 + 0.6 * up], 0.42); };
/** Looks at a phone. */
const phone = (b: Body, side: number, k: number, bow = 20) => { const o = out(side); b.bow(NECK, bow * 0.45); b.bow(HEAD, bow * 0.75); b.arm(side, from(b, side, k, -0.13, -0.24, -0.29), [o * 0.45, -1, 0.35], [-o * 0.45, 0.5, -0.75], [-o * 0.12, 0.85, 0.5], 0.26); };
const point = (list: [number, V][], t: number): V => { let i = 1; while (i < list.length - 1 && list[i][0] < t) i++; const [a, p] = list[i - 1], [c, q] = list[i]; return blend(p, q, ease(Math.min(1, Math.max(0, (t - a) / (c - a))))); };
/** On a chair or a bench: the hips where the seat is, the feet on the ground. back: how far one leans back. */
const seat = (m: Moves, back = 7, feet = 0.43, wide = 0.12) => {
  const b = m.stand(), { k } = m, h = b.at(LIMB[1].thigh); b.shift(0, 0.545 - h[1], -h[2]); b.bow(PELVIS, -back - 6); b.bow(SPINE, 4); b.bow(CHEST, 5); b.bow(NECK, back * 0.4);
  for (const s of [0, 1]) b.leg(s, [out(s) * wide * k, m.ankle, -feet * k - (s ? 0.03 : 0)], 7, 0, [out(s) * 0.18, 0.6, -1]);
  return b;
};
/** A runner. The feet follow a path that was drawn by hand: down under the hips, off the toes, up behind, the knee to the front. */
const STEPS: [number, V][] = [[0, [0, 0, -0.27]], [0.16, [0, 0, 0.06]], [0.34, [0, 0.07, 0.42]], [0.5, [0, 0.36, 0.52]], [0.68, [0, 0.42, 0.18]], [0.84, [0, 0.27, -0.26]], [0.94, [0, 0.1, -0.36]], [1, [0, 0, -0.27]]];
const run = (m: Moves, t: number) => {
  const b = m.stand(), { k } = m, twist = Math.cos(t * TURN) * 7;
  b.shift(0, (-0.075 + 0.028 * Math.cos((t - 0.42) * 2 * TURN)) * k, 0); b.bow(PELVIS, 5); b.look(PELVIS, twist * 0.7); b.bow(SPINE, 4); b.look(CHEST, -twist * 1.7); b.look(NECK, twist); b.bow(HEAD, -7);
  for (const s of [0, 1]) {
    const f = (t + (s ? 0.5 : 0)) % 1, p = point(STEPS, f), down = f < 0.16 ? -8 + 50 * f : f < 0.5 ? mix(0, 55, (f - 0.16) / 0.34) : f < 0.84 ? mix(55, 5, (f - 0.5) / 0.34) : -8; b.leg(s, [out(s) * 0.075 * k, m.ankle + p[1] * k, p[2] * k], 3, down);
    const a = 0.5 - 0.5 * Math.cos((f + 0.04) * TURN); b.arm(s, blend(from(b, s, k, 0.05, -0.33, 0.13), from(b, s, k, -0.12, -0.2, -0.28), 1 - a), [out(s) * 0.4, -0.35, 1], [-out(s) * 0.3, 0.35 - 0.7 * a, -0.9], [-out(s), -0.1, 0.2], 0.62);
  }
  return b;
};
/** On a bike: the hips over the saddle, a foot on each pedal. The bike is in src/scene/things.ts. */
const PEDAL = { x: 0.1, y: 0.29, z: 0.09, r: 0.165 };
const ride = (m: Moves, t: number, up = 0) => {
  const b = m.stand(), { k } = m, h = b.at(LIMB[1].thigh); b.shift(0, 0.99 * Math.min(1.03, Math.max(0.94, k)) - h[1], 0.25 - h[2]); b.bow(PELVIS, 26 - up * 14); b.bow(SPINE, 9); b.bow(CHEST, 6); b.bow(NECK, -14 + up * 6); b.bow(HEAD, -16 + up * 6); b.tip(PELVIS, Math.sin(t * TURN) * 1.6);
  for (const s of [0, 1]) { const a = (t + (s ? 0.5 : 0)) * TURN, y = PEDAL.y + Math.cos(a) * PEDAL.r, z = PEDAL.z - Math.sin(a) * PEDAL.r; b.leg(s, [out(s) * PEDAL.x, y + m.ankle + 0.02 + 0.03 * Math.max(0, Math.sin(a + 2.2)), z + 0.1], 2, 6 + 13 * Math.max(0, Math.sin(a + 2.2)), [out(s) * 0.08, 0.25, -1]); }
  for (const s of [0, 1]) b.arm(s, [out(s) * 0.275, 1.035 + up * 0.06, -0.2 + up * 0.04], [out(s) * 0.7, -0.9, 0.3], [-out(s) * 0.15, -0.25, -0.95], [0, -0.95, 0.2], 0.72);
  return b;
};
const talk = (b: Body, t: number, k: number, y = 0) => {
  const w = (n: number, o = 0) => Math.sin(t * TURN * n + o), on = 0.5 + 0.5 * w(1), a = from(b, 1, k, -0.02 + 0.06 * w(2, 0.7), -0.27 + y + 0.05 * w(3) + 0.03 * on, -0.3 - 0.04 * w(2)), o = from(b, 0, k, -0.02 + 0.05 * w(2, 2), -0.36 + y + 0.05 * w(3, 1.4), -0.26);
  b.arm(1, a, [0.55, -1, 0.35], [-0.35, 0.25 + 0.15 * w(3), -0.9], [-0.75 + 0.35 * on, 0.75 * on + 0.15, 0.2], 0.16); b.arm(0, o, [-0.55, -1, 0.4], [0.45, 0.12 + 0.1 * w(3, 1), -0.88], [0.8, 0.45, 0.2], 0.2);
  b.look(NECK, 3 * w(2, 0.4)); b.bow(HEAD, 2.5 + 3 * w(4, 1)); b.tip(HEAD, 2.5 * w(1, 2));
};
/** Both hands on something at this height, before the body. */
const hold = (b: Body, k: number, x: number, y: number, z: number, palm: V = [0, -1, 0.1], close = 0.5) => { for (const s of [0, 1]) b.arm(s, [out(s) * x * k, y * k, z * k], [out(s) * 0.6, -1, 0.35], [-out(s) * 0.2, -0.1, -1], [palm[0] * out(s), palm[1], palm[2]], close); };

/** How far apart the two are, and where their hands meet: seen from the grown-up, and from the child, who is smaller by KID. */
export const HAND = 0.62, KID = 0.7;
const given = (b: Body) => b.arm(0, [-0.33, 0.83, -0.05], [-0.45, 0, 1], [-0.4, -0.9, -0.12], [-0.35, 0.15, 0.9], 0.45), taken = (b: Body) => b.arm(1, [(HAND - 0.335) / KID, 0.81 / KID, -0.055 / KID], [0.7, -0.9, 0.35], [0.7, 0.65, -0.2], [0.1, -0.1, -1], 0.4);

/** The way of both hands with a big fish, as seen from the shoulders, and how far the body turns to swing it. */
const THROW: [number, V][] = [[0, [0.02, -0.42, -0.2]], [0.32, [0.2, -0.5, 0.16]], [0.52, [-0.05, 0.05, -0.56]], [0.66, [-0.05, 0.16, -0.5]], [1, [0.02, -0.42, -0.2]]], CATCH: [number, V][] = [[0, [0, -0.36, -0.3]], [0.35, [0, 0.02, -0.5]], [0.52, [0, -0.02, -0.42]], [0.68, [0, -0.3, -0.22]], [1, [0, -0.36, -0.3]]], OFFER: V = [0, -0.2, -0.42];
const swing = (t: number) => t > 0.15 && t < 0.52 ? -26 * Math.sin(((t - 0.15) / 0.37) * TURN * 0.5) : 0;
/** Where the middle between both hands is: to the right, up from the ground, backwards. */
export const grip = (what: 'throw' | 'catch' | 'offer', t: number): V => {
  const [x, y, z] = what === 'offer' ? OFFER : point(what === 'throw' ? THROW : CATCH, t), a = what === 'throw' ? (-swing(t) * Math.PI) / 180 : 0;
  return [x * Math.cos(a) - z * Math.sin(a), 1.44 + y, z * Math.cos(a) + x * Math.sin(a) - 0.06];
};

const EVERYDAY = {
  walk: { n: 24, secs: 0, make: (_, t, m) => void m.walk(t) },
  /** With the hands in the pockets, a cup, a phone, a leash, a pram, an umbrella. */
  stroll: { n: 24, secs: 0, make: (_, t, m) => { const b = m.walk(t); pocket(b, 0, m.k); pocket(b, 1, m.k); b.bow(NECK, 3); } },
  sip: { n: 24, secs: 0, make: (_, t, m) => cup(m.walk(t), 1, m.k) },
  text: { n: 24, secs: 0, make: (_, t, m) => phone(m.walk(t), 1, m.k, 24) },
  leash: { n: 24, secs: 0, make: (_, t, m) => { const b = m.walk(t); b.arm(1, from(b, 1, m.k, 0.03, -0.44, -0.24), [0.4, -0.6, 1], [-0.1, -0.5, -0.9], [-0.9, -0.1, 0], 0.7); } },
  push: { n: 24, secs: 0, make: (_, t, m) => { const b = m.walk(t); b.bow(SPINE, 5); b.bow(NECK, -3); hold(b, m.k, 0.19, 1.02, -0.4, [0, -1, 0.15], 0.7); } },
  shelter: { n: 24, secs: 0, make: (_, t, m) => { const b = m.walk(t); b.arm(1, from(b, 1, m.k, -0.05, -0.19, -0.22), [0.5, -1, 0.3], [-0.55, 0.15, -0.8], [-0.8, 0, 0.5], 0.66); } },
  run: { n: 20, secs: 0, make: (_, t, m) => void run(m, t) },
  standL: { n: 10, secs: 4.2, make: (_, t, m) => void lean(m, t, 0) },
  standR: { n: 10, secs: 4.2, make: (_, t, m) => void lean(m, t, 1) },
  pockets: { n: 10, secs: 4.6, make: (_, t, m) => { const b = lean(m, t, 1); pocket(b, 0, m.k); pocket(b, 1, m.k); } },
folded: { n: 10, secs: 4.4, make: (_, t, m) => { const b = lean(m, t, 0), { k } = m, c = b.at(CHEST), y = shoulder(b, 0)[1] - 0.255 * k, z = c[2] - 0.2 * k; b.arm(0, [0.07 * k, y + 0.02 * k, z - 0.035], [-0.8, -1, 0.05], [0.96, 0.1, 0.22], [0, -0.1, 1], 0.12); b.arm(1, [-0.07 * k, y - 0.02 * k, z - 0.075], [0.8, -1, 0.05], [-0.9, 0.3, 0.3], [0, -0.1, 1], 0.12); } },
  talk: { n: 40, secs: 6.5, make: (_, t, m) => talk(lean(m, (t * 2) % 1, 1), t, m.k) },
  read: { n: 10, secs: 4.8, make: (_, t, m) => { const b = lean(m, t, 0); pocket(b, 0, m.k); phone(b, 1, m.k, 30); } },
  drink: { n: 32, secs: 7, make: (_, t, m) => { const b = lean(m, (t * 2) % 1, 1), up = ease(Math.min(1, Math.max(0, 1.6 - Math.abs(t - 0.5) * 9))); pocket(b, 0, m.k); b.bow(HEAD, -7 * up); cup(b, 1, m.k, up); } },
  brolly: { n: 10, secs: 4.4, make: (_, t, m) => { const b = lean(m, t, 0); pocket(b, 0, m.k); b.arm(1, from(b, 1, m.k, -0.05, -0.19, -0.22), [0.5, -1, 0.3], [-0.55, 0.15, -0.8], [-0.8, 0, 0.5], 0.66); } },
  sit: { n: 10, secs: 4.6, make: (_, t, m) => { const b = seat(m), { k } = m; b.bow(CHEST, -1.1 * Math.sin(t * TURN)); for (const s of [0, 1]) b.arm(s, [out(s) * 0.085 * k, 0.655, -0.27 * k], [out(s), -0.3, 0.5], [-out(s) * 0.55, -0.12, -0.85], [0, -1, 0.05], 0.18); } },
  sitText: { n: 10, secs: 4.4, make: (_, t, m) => { const b = seat(m, 2, 0.36, 0.13), { k } = m; b.bow(SPINE, 8); b.bow(CHEST, 5 - Math.sin(t * TURN)); phone(b, 1, k, 26); b.arm(0, [-0.11 * k, 0.66, -0.25 * k], [-1, -0.3, 0.4], [0.6, -0.1, -0.8], [0, -1, 0], 0.2); } },
  sitCup: { n: 32, secs: 7.5, make: (_, t, m) => { const b = seat(m, 2, 0.4, 0.13), { k } = m, up = ease(Math.min(1, Math.max(0, 1.7 - Math.abs(t - 0.5) * 9))), h = b.at(HEAD); b.bow(SPINE, 3); b.arm(0, [-0.13 * k, 0.775, -0.36 * k], [-1, -0.5, 0.3], [0.85, 0, -0.55], [0, -1, 0], 0.12); b.arm(1, blend([0.13 * k, 0.8, -0.38 * k], [h[0] + 0.075 * k, b.at(HEAD)[1] + 0.005 * k, b.at(HEAD)[2] - 0.185 * k], up), [0.8, -1, 0.2], [-0.5, 0.05 + 0.4 * up, -0.85 + 0.2 * up], [-1, 0, 0.1 + 0.6 * up], 0.42); } },
  curb: { n: 12, secs: 7, make: (_, t, m) => {
    const b = m.stand(), { k } = m, hip = b.at(LIMB[1].thigh), up = ease(Math.max(0, Math.min(1, 1.6 - Math.abs(t - .5) * 7)));
    b.shift(0, .14 + .105*k - hip[1], -hip[2]); b.bow(PELVIS, -5); b.bow(SPINE, 16); b.bow(CHEST, 10 + Math.sin(t * TURN)); b.bow(NECK, -14 - 10*up);
    for (const s of [0, 1]) b.leg(s, [out(s)*.16*k, m.ankle, -(s ? .49 : .54)*k], 9, 0, [out(s)*.16, 1, -.4]);
    const h = b.at(HEAD), rest = (s: number): V => { const [, y, z] = b.at(LIMB[s].calf); return [out(s)*.12*k, y+.115*k, z-.09*k]; };
    b.arm(0, rest(0), [-1,-.6,.6], [.6,-.35,-.8], [0,-1,0], .18);
    b.arm(1, blend(rest(1), [h[0]+.075*k,h[1]+.005*k,h[2]-.185*k], up), [.85,-.8,.4], [-.5,.05+.4*up,-.85+.2*up], [-1,0,.1+.6*up], .42);
  } },
  sitTalk: { n: 40, secs: 6.2, make: (_, t, m) => talk(seat(m, 4, 0.4, 0.13), t, m.k, 0.02) },
  ride: { n: 16, secs: 0, make: (_, t, m) => void ride(m, t) },
  /** A rider who rolls or waits with the pedals level. */ roll: { n: 1, secs: 1, make: (_, _t, m) => void ride(m, 0.25, 0.5) },
  /** Stands over the bike, one foot on the ground and one on the pedal in front. */
  wait: { n: 1, secs: 1, make: (_, _t, m) => { const b = m.stand(), { k } = m, h = b.at(LIMB[1].thigh); b.shift(-0.035, 0.885 * k - h[1], 0.03 - h[2]); b.bow(PELVIS, 16); b.bow(SPINE, 7); b.bow(NECK, -8); b.bow(HEAD, -8); b.leg(0, [-0.2, m.ankle, 0.04], 12); b.leg(1, [PEDAL.x, PEDAL.y + m.ankle + 0.02, PEDAL.z - PEDAL.r + 0.1], 2); for (const s of [0, 1]) b.arm(s, [out(s) * 0.275, 1.045, -0.19], [out(s) * 0.7, -0.9, 0.3], [-out(s) * 0.15, -0.25, -0.95], [0, -0.95, 0.2], 0.72); } },
  /** On a scooter: one foot behind the other, both hands on the bar. */
  scoot: { n: 1, secs: 1, make: (_, _t, m) => { const b = m.stand(), { k } = m; b.shift(0, 0.14, 0.03); b.bow(PELVIS, 3); b.leg(1, [0.05 * k, m.ankle + 0.165, -0.12], 6); b.leg(0, [-0.05 * k, m.ankle + 0.165, 0.2], 24); hold(b, k, 0.2, 1.1, -0.38, [0, -1, 0.1], 0.72); } },
  /** For the market: behind a counter, someone who plays, a throw and a catch. */
  sell: { n: 40, secs: 6, make: (_, t, m) => { const b = lean(m, (t * 2) % 1, 1), { k } = m, g = ease(Math.min(1, Math.max(0, 1.5 - Math.abs(t - 0.35) * 5))); b.bow(SPINE, 5 + 6 * g); b.look(CHEST, 5 * Math.sin(t * TURN)); b.arm(1, blend(from(b, 1, k, -0.04, -0.4, -0.3), from(b, 1, k, -0.1, -0.2, -0.52), g), [0.7, -1, 0.3], [-0.25, 0.1, -1], [-0.5, 0.8 * g - 0.5 * (1 - g), 0], 0.3); b.arm(0, from(b, 0, k, -0.02, -0.42, -0.3), [-0.7, -1, 0.3], [0.4, -0.2, -0.9], [0.2, -1, 0], 0.2); } },
  strum: { n: 24, secs: 1.6, make: (_, t, m) => { const b = lean(m, 0, 0), { k } = m, w = Math.sin(t * 2 * TURN); b.bow(HEAD, 9); b.look(HEAD, 14); b.tip(CHEST, 1.5 * Math.sin(t * TURN)); b.arm(0, from(b, 0, k, 0.27, -0.14, -0.24), [-0.3, -1, 0.1], [0.4, 0.75, -0.25], [0.5, 0.1, 0.85], 0.5); b.arm(1, from(b, 1, k, -0.1, -0.33 + 0.05 * w, -0.2), [1, -0.2, 0.25], [-0.9, -0.35 - 0.2 * w, -0.1], [0, -0.1, 1], 0.3); } },
  throw: { n: 32, secs: 2.2, make: (_, t, m) => { const b = lean(m, 0, 1), { k } = m, p = point(THROW, t), s = swing(t); b.look(SPINE, s * 0.5); b.look(CHEST, s * 0.5); b.look(NECK, -s); for (const e of [0, 1]) b.arm(e, from(b, e, k, e ? p[0] - 0.02 : -p[0] - 0.02, p[1], p[2]), [out(e) * 0.7, -1, 0.4], [-out(e) * 0.2, 0.3, -1], [-out(e) * 0.4, 0.9, -0.1], 0.2); } },
  catch: { n: 32, secs: 2.2, make: (_, t, m) => { const b = lean(m, 0, 0), { k } = m, p = point(CATCH, t); b.bow(HEAD, -6 + 14 * t); for (const e of [0, 1]) b.arm(e, from(b, e, k, p[0] - 0.04, p[1], p[2]), [out(e) * 0.7, -1, 0.4], [-out(e) * 0.3, 0.75 - 0.7 * t, -0.8], [-out(e) * 0.4, 0.4 + 0.5 * t, -0.6 * (1 - t)], 0.15); } },
  /** Shows everybody the fish, and those who saw it fly clap their hands. */
  offer: { n: 8, secs: 1.6, make: (_, t, m) => { const b = lean(m, t, 1), { k } = m; b.bow(CHEST, -5); b.look(CHEST, 7 * Math.sin(t * TURN)); for (const e of [0, 1]) b.arm(e, from(b, e, k, OFFER[0] - 0.02, OFFER[1], OFFER[2]), [out(e) * 0.7, -1, 0.4], [-out(e) * 0.2, 0.3, -1], [-out(e) * 0.4, 0.9, -0.1], 0.2); } },
  clap: { n: 8, secs: 0.46, make: (_, t, m) => { const b = lean(m, 0, 1), { k } = m, w = 0.5 - 0.5 * Math.cos(t * TURN); for (const e of [0, 1]) b.arm(e, [out(e) * (0.025 + 0.12 * w) * k, (1.2 + 0.03 * w) * k, -0.34 * k], [out(e) * 0.9, -1, 0.3], [-out(e) * 0.15, 0.75, -0.65], [-out(e), 0, -0.1], 0.1); } },
  /** For those who wait or look around: a photo, a hand on the hip, hands before the belly, both hands on the straps of a pack. */
  snap: { n: 8, secs: 5, make: (_, t, m) => { const b = lean(m, t, 0), { k } = m, w = Math.sin(t * TURN); b.look(CHEST, 4 * w); b.bow(HEAD, -3); const h = b.at(HEAD); b.arm(1, [h[0] + 0.035 * k, h[1] - 0.055 * k, h[2] - 0.35 * k], [0.7, -1, 0.15], [-0.3, 0.88, -0.35], [-0.2, 0.1, 1], 0.3); b.arm(0, [h[0] - 0.07 * k, h[1] - 0.09 * k, h[2] - 0.33 * k], [-0.7, -1, 0.15], [0.45, 0.8, -0.35], [0.3, 0.1, 1], 0.3); } },
  hip: { n: 8, secs: 4.4, make: (_, t, m) => { const b = lean(m, t, 0), { k } = m, h = b.at(LIMB[1].thigh); b.arm(1, [h[0] + 0.115 * k, h[1] + 0.13 * k, h[2] + 0.02], [1, 0.1, 0.45], [-0.45, -0.45, -0.75], [-0.9, 0.1, 0.3], 0.3); } },
  clasp: { n: 8, secs: 4.8, make: (_, t, m) => { const b = lean(m, t, 1), { k } = m, c = b.at(PELVIS), z = c[2] - 0.185 * k, y = c[1] + 0.055 * k; b.arm(0, [c[0] - 0.075 * k, y, z], [-1, -0.6, 0.5], [0.8, -0.55, -0.2], [0.1, 0.1, 1], 0.3); b.arm(1, [c[0] + 0.07 * k, y + 0.01, z - 0.03], [1, -0.6, 0.5], [-0.8, -0.55, -0.1], [0, 0.1, 1], 0.3); } },
  straps: { n: 8, secs: 4.6, make: (_, t, m) => { const b = lean(m, t, 1); for (const s of [0, 1]) b.arm(s, from(b, s, m.k, -0.055, -0.2, -0.165), [out(s) * 0.5, -1, 0.2], [-out(s) * 0.35, 0.75, 0.25], [-out(s) * 0.35, -0.1, 1], 0.75); } },
  /** A visitor on Broadway copies the guitarist for a friend's camera. */
  rock: { n: 8, secs: 2.6, make: (_, t, m) => {
    const b = m.stand(), { k } = m, sway = Math.sin(t * TURN), beat = Math.cos(t * TURN * 2);
    b.shift((-0.065 + 0.038 * sway) * k, (-0.062 + 0.014 * beat) * k, -0.035 * k);
    b.leg(0, [-0.22 * k, m.ankle, -0.16 * k], 18, 0, [-0.45, 0, -1]); b.leg(1, [0.2 * k, m.ankle, 0.065 * k], 12);
    b.bow(SPINE, -10); b.bow(CHEST, -8 - 3 * beat); b.tip(CHEST, 5 * sway); b.bow(NECK, -15); b.bow(HEAD, -9 + 3 * sway);
    b.arm(1, from(b, 1, k, 0.26, -0.06 + 0.04 * beat, -0.38), [0.65, -1, 0.1], [-0.5, 0.8, -0.3], [-0.3, 0.2, 1], 0.62);
    b.arm(0, from(b, 0, k, 0.26 + 0.06 * sway, 0.46 + 0.04 * beat, 0.09), [-1, 0, 0.7], [-0.15, 1, -0.3], [0.45, 0, -1], 0.18);
  } },
  /** Sits on a crate and plays the guitar. */
  busk: { n: 24, secs: 1.6, make: (_, t, m) => { const b = seat(m, 3, 0.36, 0.15), { k } = m, w = Math.sin(t * 2 * TURN); b.bow(HEAD, 7); b.look(HEAD, 12); b.tip(CHEST, 1.5 * Math.sin(t * TURN)); b.arm(0, from(b, 0, k, 0.27, -0.14, -0.24), [-0.3, -1, 0.1], [0.4, 0.75, -0.25], [0.5, 0.1, 0.85], 0.5); b.arm(1, from(b, 1, k, -0.1, -0.33 + 0.05 * w, -0.2), [1, -0.2, 0.25], [-0.9, -0.35 - 0.2 * w, -0.1], [0, -0.1, 1], 0.3); } },
  /** A grown-up of size 1 and a child of size 0.7 beside the left hand, HAND apart, who stand or walk hand in hand. */
  lead: { n: 6, secs: 4.4, make: (_, t, m) => given(lean(m, t, 1)) }, leadWalk: { n: 12, secs: 0, make: (_, t, m) => given(m.walk(t)) },
  led: { n: 6, secs: 3.4, make: (_, t, m) => taken(lean(m, t, 0)) }, ledWalk: { n: 12, secs: 0, make: (_, t, m) => taken(m.walk(t)) },
} satisfies Record<string, Clip>;
// Short, flat steps. The foot stays level in its shell and the weight moves over the planted boot.
export const STRIDE = 0.88;
function boots(hands: 'skis' | 'board' | 'free' | 'pockets' | 'cup' | 'phone', waiting = false): Clip {
  return { n: waiting ? 6 : 16, secs: waiting ? 4.6 : 0, make: (_, t, m) => {
    const b = m.stand(), sway = Math.sin(t * TURN), swing = Math.cos(t * TURN);
    b.shift(sway * (waiting ? .012 : .032), waiting ? -.022 + .002 * sway : -.046 + .012 * sway ** 2, 0);
    b.bow(SPINE, 4); b.bow(NECK, -3); b.look(CHEST, (waiting ? 3 : 5) * swing);
    for (const s of [0, 1]) {
      const f = (t + s * .5) % 1, up = Math.max(0, -Math.sin(f * TURN)), step = f < .5 ? f - .25 : .25 - .5 * ease(2 * f - 1);
      b.leg(s, [out(s) * .116, m.ankle + .004 + (waiting ? 0 : .074 * up), waiting ? out(s) * .052 : step * STRIDE], 2);
    }
    if (hands === 'pockets') { pocket(b, 0, m.k); pocket(b, 1, m.k); return; }
    b.arm(0, from(b, 0, 1, .06, -.45, -.11 + (waiting ? .018 : .16) * swing), [-.35, -.3, 1], [.15, -1, -.4], [1, 0, .1], .32);
    if (hands === 'board') b.arm(1, [.336, .945 + .008 * sway, -.085], [1.2, 0, .8], [0, -1, 0], [-1, 0, 0], .72);
    else if (hands === 'skis') b.arm(1, from(b, 1, 1, .056, .029, -.325), [.65, -1, .1], [0, 1, 0], [-1, 0, 0], .59);
    else if (hands === 'cup') cup(b, 1, m.k);
    else if (hands === 'phone') phone(b, 1, m.k, 24);
    else b.arm(1, from(b, 1, 1, .06, -.45, -.11 - .16 * swing), [.35, -.3, 1], [-.15, -1, -.4], [-1, 0, .1], .32);
  } };
}
export const CLIPS = { ...EVERYDAY, skis: boots('skis'), board: boots('board'), skisWait: boots('skis', true), boardWait: boots('board', true),
  bootWalk: boots('free'), bootStroll: boots('pockets'), bootSip: boots('cup'), bootText: boots('phone') };
export type Doing = keyof typeof CLIPS;

const FIRST = new Map<Doing, number>();
/** How many columns all poses need: each round once more with its first moment at the end, so that one can slide from the last to the first. */
export const WINTER_COLUMNS = (Object.keys(CLIPS) as Doing[]).reduce((a, k) => { FIRST.set(k, a); return a + CLIPS[k].n + 1; }, 0);
export const COLUMNS = FIRST.get('skis')!;
export const ROWS = N * 3;
/** Which column shows this moment, from 0 to 1, of what someone does. */
export const column = (what: Doing, t: number) => FIRST.get(what)! + 0.5 + (t - Math.floor(t)) * CLIPS[what].n;

/** One person's poses, one column for each: three rows for every bone. put(i, v) gets each number. walk: the recorded walk and, after its frames, the way to stand. */
export function poses(joints: ArrayLike<number>, walk: ArrayLike<number>, frames: number, put: (i: number, v: number) => void, winter = false) {
  return winter ? bake(joints, walk, frames, CLIPS, WINTER_COLUMNS, put, false) : bake(joints, walk, frames, EVERYDAY, COLUMNS, put, false);
}

/** A visitor can add clips to the right of the old ones. After startup yield at every column, even in a long clip. */
export function* bake<K extends string>(joints: ArrayLike<number>, walk: ArrayLike<number>, frames: number, clips: Record<K, Clip>, width: number, put: (i: number, v: number) => void, each = true): Generator<K> {
  let first = 0;
  const body = new Body(joints), L = LIMB[0], k = joints[L.thigh * 3 + 1] / 0.93;
  const m: Moves = { k, ankle: joints[L.foot * 3 + 1], foot: [body.at(L.foot), body.at(LIMB[1].foot)], walk: (t) => { const f = (t % 1) * frames, i = Math.floor(f); return body.load(walk, i, (i + 1) % frames, f - i); }, stand: () => body.load(walk, frames) };
  for (const what of Object.keys(clips) as K[]) {
    const clip = clips[what];
    for (let c = 0; c <= clip.n; c++) {
      clip.make(body, (c % clip.n) / clip.n, m);
      write(body, width, first + c, put);
      if (each || c === clip.n) yield what;
    }
    first += clip.n + 1;
  }
}

export function write(body: Body, width: number, col: number, put: (i: number, v: number) => void) {
  const { q, p, joints: J } = body;
  for (let b = 0; b < N; b++) {
    const o = b * 4, x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3], r = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
    for (let i = 0; i < 3; i++) { const at = ((b * 3 + i) * width + col) * 4; for (let j = 0; j < 3; j++) put(at + j, r[i * 3 + j]); put(at + 3, p[b * 3 + i] - r[i * 3] * J[b * 3] - r[i * 3 + 1] * J[b * 3 + 1] - r[i * 3 + 2] * J[b * 3 + 2]); }
  }
}
