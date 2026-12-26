import * as THREE from 'three';
import { clamp, smooth } from '../shared/geo';
import { bicycle, BIKE, type Bike } from './bicycle';
import type { World } from '../world';
import type { Skis } from '../ski';
import { Skier } from './skier';
import { cloth } from './cloth';
import { GRIP, type Jetpack } from './jetpack';
import { type Piece, sheet, small, unpack } from './pack';
import { world } from './materials';
import { readable } from './readable';

// You, from behind. The person is a scan (tools/rider.mjs) with a skeleton that is bent here, once a frame, to fit the bicycle: hips on the
// saddle, hands on the grips, feet on the pedals or on the street, and the rest follows from that.

const FILES = import.meta.glob<string>('../assets/folk/{rider.bin,m006.webp}', { eager: true, query: '?url', import: 'default' });
interface Sheet { picture: string; count: number; bones: { name: string; parent: number; p: [number, number, number] }[]; pos: Piece; nor: Piece; uv: Piece; joint: Piece; weight: Piece; part: Piece; loose: Piece; index: Piece }

/** How the ride goes right now. All angles in radians, all shares from 0 to 1. */
export interface Ride {
  /** The foot that goes to the ground, on the side of the kerb: 1 for the right one. */ side: 1 | -1;
  /** Metres a second. */ v: number; /** Turned handlebars, to the right above zero. */ bars: number; /** Where in the turn of the pedals: 0 with the right one on top. */ phase: number;
  /** Out of the saddle. */ stand: number; /** Folded up small against the wind. */ tuck: number; /** One foot on the street. */ foot: number; brake: number; push: number;
  /** How far the bicycle leans, right above zero, and how much of a bend it is, from -1 to 1. */ lean: number; bend: number;
  /** Where the eyes go. */ lookYaw: number; lookPitch: number;
  /** Give in arms and legs: below zero squeezed together, above zero stretched. */ give: number;
  /** How far the street has gone by since the foot was set down. */ slip: number; /** The foot in the air, on its way to a new spot. */ lift: number; /** Up and down at the hips from rough ground. */ shake: number;
  time: number;
  /** While waiting. weight: from the saddle, -1, onto the leg on the street, 1. hand: how far the hand on that side has left the grip. wipe: where in wiping the face, 0 for not at all. */ wait?: { weight: number; hand: number; wipe: number };
}

/** Hanging in the air under a jetpack, or standing with it on. */
export interface Aloft {
  v: number; thrust: number; tilt: number; turn: number; high: number; wet: boolean; lookYaw: number; lookPitch: number; time: number;
  /** What pulls at arms and legs, seen from the body, in metres a second squared: weight, wind, and the push of the pack the other way round. */ pull: THREE.Vector3;
  /** Feet on the ground, from 0 to 1. */ stand: number; /** Feet reaching for the ground. */ ready: number; /** How far the knees give, in metres. */ crouch: number;
  /** Running out a landing: where in the step, and how much of a run it is. */ run: number; pace: number; /** How the ground lies. */ ground: THREE.Quaternion;
}
/** Without a bicycle: where the hips are, how far the back bends forward and to the side, how far the shoulders are pulled up. leg: how far thigh and shin point back, the leg outwards and the toes down. */
interface Free { counter?: number; bank?: number; curl?: (side: 1 | -1, finger: number) => number; hips: THREE.Vector3; bow: number; side: number; shrug: number; stand: number; leg: (side: 1 | -1) => { to: THREE.Vector3 } & (
  { thigh: number; shin: number; out: number; toes: number; flat: number; knee?: never; boot?: never } |
  { boot: THREE.Quaternion; knee: number; toes?: never }) }
/** A thing on a spring. */
interface Swing { x: number; v: number }
const swing = (): Swing => ({ x: 0, v: 0 });
/** fast: how quickly it swings, in radians a second. calm: 1 comes to rest at once, less swings past. */
const pulled = (s: Swing, to: number, dt: number, fast: number, calm: number) => { for (let left = Math.min(dt, 0.1); left > 1e-7; left -= 0.012) { const h = Math.min(left, 0.012); s.v += ((to - s.x) * fast * fast - 2 * calm * fast * s.v) * h; s.x += s.v * h; } return s.x; };

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const about = (a: THREE.Vector3, r: number, out = new THREE.Quaternion()) => out.setFromAxisAngle(a, r);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const m1 = new THREE.Matrix4(), n1 = new THREE.Vector3(), n2 = new THREE.Vector3(), n3 = new THREE.Vector3();
/** The turn that brings the x axis onto u, and y as near to n as it can be. */
function basis(u: THREE.Vector3, n: THREE.Vector3, out = new THREE.Quaternion()) { n1.copy(u).normalize(); n3.crossVectors(n1, n).normalize(); n2.crossVectors(n3, n1); return out.setFromRotationMatrix(m1.makeBasis(n1, n2, n3)); }

/** An arm or a leg at rest: its two bones, and the axis of the hinge between them. */
interface Limb { a: number; half0: number; b: number; half1: number; c: number; la: number; lb: number; rest0: THREE.Quaternion; rest1: THREE.Quaternion; axis: THREE.Vector3; from: number }
interface Hand { side: 1 | -1; arm: Limb; twist: number; fingers: number[][]; rest: THREE.Quaternion; curl: THREE.Vector3; way: THREE.Vector3; palm: THREE.Vector3 }
interface Leg { side: 1 | -1; limb: Limb; toe: number; ball: THREE.Vector3; out: number }

class Figure {
  readonly mesh: THREE.SkinnedMesh;
  readonly wind = { value: 0 };
  private rest: THREE.Vector3[]; private at: THREE.Vector3[]; private turn: THREE.Quaternion[]; private parent: number[]; private id: Map<string, number>; private joints: THREE.Bone[];
  private hands: Hand[]; private legs: Leg[];

  constructor(head: Sheet, view: <T>(k: new (b: ArrayBuffer, at: number, n: number) => T, p: Piece) => T, map: THREE.Texture) {
    const g = new THREE.BufferGeometry(), attr = (name: string, a: THREE.TypedArray, n: number, norm = false) => g.setAttribute(name, new THREE.BufferAttribute(a, n, norm));
    attr('position', Float32Array.from(view(Int16Array, head.pos), (x) => x / 8192), 3); attr('normal', Float32Array.from(view(Int8Array, head.nor), (x) => x / 127), 3); attr('uv', view(Uint16Array, head.uv), 2, true);
    attr('skinIndex', view(Uint8Array, head.joint), 4); attr('skinWeight', Float32Array.from(view(Uint8Array, head.weight), (x) => x / 255), 4); attr('part', Float32Array.from(view(Uint8Array, head.part)), 1); attr('loose', view(Uint8Array, head.loose), 1, true);
    g.setIndex(new THREE.BufferAttribute(view(Uint16Array, head.index), 1));
    this.rest = head.bones.map((b) => new THREE.Vector3(...b.p)); this.at = this.rest.map((p) => p.clone()); this.turn = head.bones.map(() => new THREE.Quaternion()); this.parent = head.bones.map((b) => b.parent); this.id = new Map(head.bones.map((b, i) => [b.name, i]));
    // Every matrix says where a bone has gone from its place at rest, so nothing has to be taken back first.
    this.joints = head.bones.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
    this.mesh = new THREE.SkinnedMesh(g, cloth(map, this.wind)); this.mesh.bindMode = THREE.DetachedBindMode; this.mesh.bind(new THREE.Skeleton(this.joints, head.bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;

    const p = (n: string) => this.rest[this.id.get(n)!], i = (n: string) => this.id.get(n)!;
    const limb = (from: string, half0: string, a: string, half1: string, b: string, c: string, axis: THREE.Vector3 | null): Limb => { const u = p(b).clone().sub(p(a)), f = p(c).clone().sub(p(b)), n = axis ?? u.clone().cross(f).normalize(); return { from: i(from), half0: i(half0), a: i(a), half1: i(half1), b: i(b), c: i(c), la: u.length(), lb: f.length(), rest0: basis(u, n).invert(), rest1: basis(f, n).invert(), axis: f.clone().normalize() }; };
    this.hands = ([1, -1] as const).map((side) => {
      const s = side > 0 ? 'R_' : 'L_', way = p(`${s}Finger2`).clone().sub(p(`${s}Hand`)).normalize(), over = p(`${s}Finger1`).clone().sub(p(`${s}Finger4`)).normalize(), palm = way.clone().cross(over).multiplyScalar(-side).normalize();
      return { side, arm: limb(`${s}Clavicle`, `${s}Shoulder`, `${s}UpperArm`, `${s}Elbow`, `${s}Forearm`, `${s}Hand`, null), twist: i(`${s}Twist`), fingers: [0, 1, 2, 3, 4].map((f) => ['', '1', '2'].map((k) => i(`${s}Finger${f}${k}`))), rest: basis(way, palm).invert(), curl: way.clone().cross(palm).normalize(), way, palm };
    });
    this.legs = ([1, -1] as const).map((side) => {
      const s = side > 0 ? 'R_' : 'L_', out = 0.13 * side, toe = p(`${s}Toe0`);
      return { side, limb: limb('Pelvis', `${s}Hip`, `${s}Thigh`, `${s}Knee`, `${s}Calf`, `${s}Foot`, X.clone().applyQuaternion(about(Y, -out * 0.7))), toe: i(`${s}Toe0`), ball: new THREE.Vector3(toe.x, 0, toe.z + 0.012), out: Math.atan2(toe.x - p(`${s}Foot`).x, -(toe.z - p(`${s}Foot`).z)) };
    });
  }

  /** A point that was at p while the person stood at rest, now that the upper back has moved. */
  point(p: THREE.Vector3) { return p.sub(this.rest[3]).applyQuaternion(this.turn[3]).add(this.at[3]); }
  way(d: THREE.Vector3) { return d.applyQuaternion(this.turn[3]); }
  get head() { return this.joints[5].matrixWorld; }
  get back() { return this.joints[3].matrixWorld; }
  get hips() { return this.rest[0]; }
  foot(side: 1 | -1) { return this.legs[side > 0 ? 0 : 1].ball.clone(); }
  shin(side: 1 | -1) {
    const { b, c } = this.legs[side > 0 ? 0 : 1].limb;
    return n3.subVectors(this.at[b], this.at[c]).normalize();
  }
  private boots = new Map<THREE.BufferAttribute, THREE.BufferAttribute>();
  private whole: THREE.BufferAttribute | null = null; private bare: THREE.BufferAttribute | null = null;
  /** With or without the small backpack. */
  bag(on: boolean, skiing = false) {
    const g = this.mesh.geometry;
    if (!this.whole) {
      this.whole = g.index!;
      const part = g.attributes.part, i = this.whole.array, keep: number[] = [];
      for (let t = 0; t < i.length; t += 3) if (part.getX(i[t]) < 7.5 || part.getX(i[t]) > 12.5) keep.push(i[t], i[t + 1], i[t + 2]);
      this.bare = new THREE.BufferAttribute(new Uint16Array(keep), 1);
    }
    let want = on ? this.whole : this.bare!;
    if (skiing) {
      // Leave the shoes inside the shells out of the draw, even in a deep tuck.
      if (!this.boots.has(want)) {
        const i = want.array, y = (t: number) => g.attributes.position.getY(i[t]), keep: number[] = [];
        for (let t = 0; t < i.length; t += 3) if (Math.max(y(t), y(t + 1), y(t + 2)) > .18) keep.push(i[t], i[t + 1], i[t + 2]);
        this.boots.set(want, new THREE.BufferAttribute(new Uint16Array(keep), 1));
      }
      want = this.boots.get(want)!;
    }
    if (g.index !== want) g.setIndex(want);
  }

  private held: { turn: THREE.Quaternion[]; hips: THREE.Vector3 } | null = null;
  /** Remembers how the body is held right now, to go on from there. */
  hold() { this.held = { turn: this.turn.map((q) => q.clone()), hips: this.at[0].clone() }; }
  /** Mixes the posture from before into the one now. k: from 0, all of it, to 1. way: how the body was turned and moved then, seen from now. */
  ease(k: number, way: THREE.Matrix4) {
    if (!this.held) return;
    if (k >= 1) { this.held = null; return; }
    const q = new THREE.Quaternion().setFromRotationMatrix(way), t = new THREE.Quaternion();
    this.at[0].lerpVectors(n2.copy(this.held.hips).applyMatrix4(way), this.at[0], k);
    this.held.turn.forEach((was, i) => { t.copy(q).multiply(was).slerp(this.turn[i], k); if (i) this.place(i, t); else this.turn[0].copy(t); });
  }
  /** Moves the skin after the bones. */
  settle() { for (let i = 0; i < this.joints.length; i++) { const m = this.joints[i].matrixWorld; m.makeRotationFromQuaternion(this.turn[i]); n1.copy(this.rest[i]).applyQuaternion(this.turn[i]); m.setPosition(this.at[i].x - n1.x, this.at[i].y - n1.y, this.at[i].z - n1.z); } }

  private set(name: string, q: THREE.Quaternion) { this.place(this.id.get(name)!, q); }
  /** Turns a bone and puts it at the end of its parent. */
  private place(i: number, q: THREE.Quaternion) { this.turn[i].copy(q); const p = this.parent[i]; if (p >= 0) this.at[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.turn[p]).add(this.at[p]); }

  /** Bends a limb so that its end comes to `to`, with the joint in the middle on the side of `pole`. */
  private reach(l: Limb, to: THREE.Vector3, pole: THREE.Vector3) {
    this.place(l.a, this.turn[l.from]);
    const a = this.at[l.a], d = to.clone().sub(a), far = clamp(d.length(), Math.abs(l.la - l.lb) + 0.02, (l.la + l.lb) * 0.9985); d.normalize();
    const along = (l.la * l.la - l.lb * l.lb + far * far) / (2 * far), up = Math.sqrt(Math.max(0, l.la * l.la - along * along)), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), mid = a.clone().addScaledVector(d, along).addScaledVector(side, up), end = a.clone().addScaledVector(d, far);
    const u = mid.clone().sub(a), f = end.clone().sub(mid), n = side.cross(d).normalize(); // the hinge
    return { u, f, n, mid, end };
  }

  /** The hand that lets go of the bicycle: it hangs beside the leg, or wipes the face, from the forehead down the cheek, and shakes off the drops. Changes where the wrist is, how the hand is turned and where the elbow points. Returns how much of a wipe it is. */
  private release(h: Hand, gone: number, s: Ride, wrist: THREE.Vector3, hand: THREE.Quaternion, pole: THREE.Vector3): number {
    const e = h.side, l = h.arm, w = s.wait!.wipe, face = this.id.get('Head')!, look = this.turn[face];
    this.place(l.a, this.turn[l.from]);
    const swing = Math.sin(s.time * 1.1) * 0.012, hang = this.at[l.a].clone().add(new THREE.Vector3(e * 0.075, -0.53, -0.075 + swing)), fall = basis(new THREE.Vector3(-e * 0.05, -1, -0.2), new THREE.Vector3(-e, 0, 0.25)).multiply(h.rest);
    let wipe = 0;
    if (w) {
      const down = smooth(0.26, 0.5, w), shake = smooth(0.5, 0.62, w); wipe = smooth(0, 0.26, w) * (1 - smooth(0.62, 1, w));
      // On the face: the fingers lie flat across it. The points are those of the head at rest.
      const fore = new THREE.Vector3(-e * 0.86, mix(0.42, 0.62, down), 0.1).applyQuaternion(look).normalize(), palm = new THREE.Vector3(-e * 0.12, 0, 1).applyQuaternion(look), on = new THREE.Vector3(e * mix(-0.015, 0.05, down), mix(1.675, 1.6, down), mix(-0.128, -0.118, down)).sub(this.rest[face]).applyQuaternion(look).add(this.at[face]);
      on.addScaledVector(fore, -0.125).addScaledVector(palm, -0.022);
      const flick = this.at[l.a].clone().add(new THREE.Vector3(e * 0.2, -0.34, -0.3)), over = basis(fore, palm).multiply(h.rest).slerp(basis(new THREE.Vector3(e * 0.35, -0.75, -0.55), new THREE.Vector3(-e * 0.6, -0.5, 0.4)).multiply(h.rest), shake);
      on.lerp(flick, shake); hang.lerp(on, wipe); hang.z -= Math.sin(wipe * Math.PI) * 0.1; fall.slerp(over, wipe);
    }
    const arc = Math.sin(gone * Math.PI); wrist.lerp(hang, gone); wrist.x += e * arc * 0.05; wrist.y += arc * 0.03; hand.slerp(fall, gone);
    pole.lerp(new THREE.Vector3(e * 0.35, -0.25, 0.9), gone).lerp(new THREE.Vector3(e * 0.8, -0.75, 0.12), wipe * gone);
    return wipe;
  }

  pose(s: Ride, sway: THREE.Quaternion, grip: (side: 1 | -1) => { at: THREE.Vector3; along: THREE.Vector3 }, sole: (side: 1 | -1) => THREE.Vector3, ground: THREE.Quaternion, free?: Free, locked?: { eased: number; way: THREE.Matrix4 }) {
    const { stand, tuck } = s, foot = smooth(0, 1, s.foot), slow = 1 - smooth(1.5, 6, Math.abs(s.v)), beat = Math.sin(s.phase), breath = Math.sin(s.time * (1.6 + s.push * 1.4)) * (0.006 + s.push * 0.01);
    // How far the back leans forward.
    const bow = free ? free.bow + breath * 0.5 : (mix(0.7, 0.5, slow) + tuck * 0.46) * (1 - stand) * (1 - foot) + stand * (0.72 + tuck * 0.12) + foot * 0.3 * (1 - stand) + s.brake * -0.07 * (1 - foot) - s.give * 1.5 + breath * 0.5;
    const hips = new THREE.Vector3(0, 1.004 + s.shake * 0.25, 0.292 + tuck * 0.012 + s.brake * 0.025), up = new THREE.Vector3(0.034 * beat, 1.1 + s.give * 0.9 + 0.012 * Math.abs(beat), 0.1), load = s.wait ? s.wait.weight * (1 - stand) * foot : 0, down = new THREE.Vector3((-0.055 + 0.04 * load + Math.sin(s.time * 0.63) * 0.005) * s.side, 0.94 - 0.014 * Math.abs(load), 0.045 + 0.02 * Math.min(0, load) * -1);
    hips.x += 0.006 * beat * s.push; hips.y += Math.min(0, s.give) * 0.1; hips.applyQuaternion(sway).lerp(up, stand).lerp(down, foot * (1 - stand));
    if (free) hips.copy(free.hips);
    const rock = (0.035 * s.push * (1 - stand) + 0.06 * stand) * beat - load * 0.075 * s.side, into = s.bend * 0.1 * (1 - foot) + s.lookYaw * 0.28 * foot * (1 - stand);
    const spine = (share: number, turn: number, roll: number) => {
      // Tip the pelvis with the skis, counter-rotate the shoulders towards the fall line.
      if (free?.counter) turn -= free.counter * smooth(.5, 1.2, share);
      if (free?.bank) roll += free.bank * (1 - smooth(.66, 1, share));
      return about(Y, -turn).multiply(about(Z, roll + (free?.side ?? 0) * share)).multiply(about(X, -bow * share));
    };
    this.at[0].copy(hips); this.turn[0].copy(spine(0.66, into * 0.3 - 0.03 * beat * s.push, -rock));
    /** Where the foot on the street stands, and how. */
    const street = (g: Leg) => ({ flat: ground.clone().multiply(about(Y, -g.side * 0.16)).multiply(about(Y, g.out - g.side * 0.07)), spot: new THREE.Vector3(g.side * 0.22, Math.sin(Math.min(1, foot) * Math.PI) * 0.09 + s.lift, -0.09 + s.slip).applyQuaternion(ground) });
    if (foot > 0 && !free) {
      // A leg is only so long. The hips come down until the sole lies flat on the street, or the heel would hang in the air.
      const g = this.legs[s.side > 0 ? 0 : 1], l = g.limb, { flat, spot } = street(g), ankle = this.rest[l.c].clone().sub(g.ball).applyQuaternion(flat).add(spot), hip = this.rest[l.a].clone().sub(this.rest[0]).applyQuaternion(this.turn[0]).add(this.at[0]);
      const tall = Math.sqrt(Math.max(0, ((l.la + l.lb) * 0.99) ** 2 - (hip.x - ankle.x) ** 2 - (hip.z - ankle.z) ** 2)); this.at[0].y -= Math.max(0, hip.y - ankle.y - tall) * foot * (1 - stand);
    }
    this.set('Spine', spine(0.86, into * 0.6, -rock * 0.4)); this.set('Spine1', spine(1.06, into * 0.9 + 0.02 * beat * s.push, rock * 0.25)); this.set('Spine2', spine(1.2, into * 1.2 + 0.03 * beat * s.push, rock * 0.5 + s.lean * 0.06));
    // The head stays nearly upright in a bend and looks to where it leads.
    const head = about(Y, -s.lookYaw).multiply(about(Z, s.lean * 0.5)).multiply(about(X, s.lookPitch - 0.1 - tuck * 0.1)); this.set('Neck', this.turn[3].clone().slerp(head, 0.52)); this.set('Head', head);

    const loose = (h: Hand) => (s.wait && !free && h.side === s.side ? smooth(0, 1, s.wait.hand) : 0);
    for (const h of this.hands) {
      const l = h.arm, g = grip(h.side), shrug = about(Y, h.side * (0.16 + tuck * 0.1 + (1 - foot) * 0.04)).multiply(about(Z, h.side * (0.05 + tuck * 0.05 + (free ? free.shrug : 0))));
      this.place(l.from, this.turn[3].clone().multiply(shrug));
      // The hand lies over the grip, its palm down and a little back, the fingers across.
      const pitch = free?.curl ? 0.17 : 0.42 + tuck * 0.1;
      const over = g.along.clone().multiplyScalar(-1), fore = new THREE.Vector3(0, -Math.sin(pitch), -Math.cos(pitch)); fore.addScaledVector(over, -fore.dot(over)).normalize();
      const palm = fore.clone().cross(over).multiplyScalar(-h.side).normalize(), hand = basis(fore, palm).multiply(h.rest), gone = loose(h), wrist = g.at.clone().addScaledVector(fore, -0.078).addScaledVector(palm, -0.0335);
      const pole = new THREE.Vector3(h.side * mix(0.62, 0.42, tuck), -0.72, 0.4), wipes = gone > 0 ? this.release(h, gone, s, wrist, hand, pole) : 0, r = this.reach(l, wrist, pole);
      // At the limit of the arm's reach the pole follows the hand.
      if (free?.counter !== undefined) g.at.add(r.end).sub(wrist);
      const upper = basis(r.u, r.n).multiply(l.rest0), lower = basis(r.f, r.n).multiply(l.rest1);
      this.place(l.half0, this.turn[l.from].clone().slerp(upper, 0.5)); this.place(l.a, upper); this.place(l.half1, upper.clone().slerp(lower, 0.5)); this.place(l.b, lower);
      // The part of the hand's turn that goes around the forearm is taken along by the sleeve.
      const rel = lower.clone().invert().multiply(hand), k = rel.x * l.axis.x + rel.y * l.axis.y + rel.z * l.axis.z, spin = 2 * Math.atan2(k, rel.w), round = Math.atan2(Math.sin(spin), Math.cos(spin));
      this.place(h.twist, lower.clone().multiply(about(l.axis, round * (free?.counter !== undefined ? .52 : .85)))); this.place(l.c, hand);
      const pull = s.brake * (1 - foot * 0.4);
      h.fingers.forEach((f, n) => {
        if (free?.curl) {
          const q = hand.clone(), angle = free.curl(h.side, n);
          for (const b of f) this.place(b, q.multiply(about(h.curl, angle)));
          return;
        }
        if (!n) { // the thumb goes around the other way
          const u = 1 - gone * 0.65, q = hand.clone().multiply(about(h.way, h.side * 0.75 * u)).multiply(about(h.curl, 0.1)); this.place(f[0], q); q.multiply(about(h.curl, 0.35 * u)).multiply(about(h.palm, h.side * 0.35 * u)); this.place(f[1], q); q.multiply(about(h.palm, h.side * 0.45 * u)); this.place(f[2], q); return;
        }
        const lever = n < 3 ? pull : 0, q = hand.clone(), bend = [mix(1.05, 0.55, lever), mix(1.25, 0.95, lever), mix(0.75, 0.8, lever)].map((v, k) => mix(v, mix([0.3, 0.42, 0.26][k], 0.1, wipes), gone));
        f.forEach((b, k) => { q.multiply(about(h.curl, bend[k] + (n - 2.5) * 0.03)); this.place(b, q); });
      });
    }

    // In bindings, blend the torso first. Then solve the knees for the actual boot positions.
    if (locked) {
      this.ease(locked.eased, locked.way);
      // The saddle can leave the hips too high to reach both bindings as the rider steps down.
      if (locked.eased < 1) {
        let drop = 0;
        for (const { side, limb: l } of this.legs) {
          const hip = this.at[l.a], ankle = free!.leg(side).to;
          const height = Math.sqrt(Math.max(0, ((l.la + l.lb) * .9985) ** 2 - (hip.x - ankle.x) ** 2 - (hip.z - ankle.z) ** 2));
          drop = Math.max(drop, hip.y - ankle.y - height);
        }
        if (drop) for (const p of this.at) p.y -= drop;
      }
    }
    for (const g of this.legs) {
      const l = g.limb, a = s.phase + (g.side > 0 ? 0 : Math.PI), mine = g.side === s.side ? foot : 0;
      // The heel is lowest when the leg pushes, highest on the way up.
      const f = free?.leg(g.side), tip = (0.2 - 0.17 * Math.sin(a - 0.25) * (0.4 + 0.6 * s.push) + stand * 0.12) * (1 - foot) + 0.05 * foot, turned = about(Y, g.out - g.side * 0.07);
      let sit = sway.clone().multiply(about(X, f && !f.boot ? -f.toes : -tip)).multiply(turned), to = f ? f.to : sole(g.side);
      if (mine > 0) {
        const { flat, spot } = street(g);
        sit = sit.slerp(flat, smooth(0.15, 0.85, mine)); to = to.clone().lerp(spot, smooth(0, 1, mine));
      }
      const ankle = this.rest[l.c].clone().sub(g.ball);
      if (f?.boot) {
        sit = f.boot.clone().multiply(turned);
        ankle.copy(to);
      } else if (f) {
        // In the air thigh and shin hang as they are pulled; on the ground the foot stays where it stands and the knee follows.
        const hang = (a: number) => new THREE.Vector3(Math.sin(f.out * g.side) * Math.cos(a), -Math.cos(a) * Math.cos(f.out), Math.sin(a)), hip = this.rest[l.a].clone().sub(this.rest[0]).applyQuaternion(this.turn[0]).add(this.at[0]);
        const free_ = hip.addScaledVector(hang(f.thigh), l.la).addScaledVector(hang(f.shin), l.lb), flat = ground.clone().multiply(about(X, -f.flat)).multiply(about(Y, -g.side * 0.1)).multiply(turned);
        sit = sit.slerp(flat, free!.stand); ankle.applyQuaternion(flat).add(to).lerp(free_, 1 - free!.stand);
      } else ankle.applyQuaternion(sit).add(to);
      const pole = new THREE.Vector3(f?.knee ?? g.side * (0.1 + 0.1 * mine) + s.bend * 0.12 * (g.side * s.bend > 0 ? 1 : 0) * (1 - s.push), 0.25, -1), r = this.reach(l, ankle, pole);
      const n = r.n.clone().negate(), upper = basis(r.u, n).multiply(l.rest0), lower = basis(r.f, n).multiply(l.rest1);
      this.place(l.half0, this.turn[l.from].clone().slerp(upper, 0.5)); this.place(l.a, upper); this.place(l.half1, upper.clone().slerp(lower, 0.5)); this.place(l.b, lower); this.place(l.c, sit); this.place(g.toe, sit.clone().multiply(about(X, 0.05)));
    }
  }
}

/** The bicycle and whoever sits on it. The group stands on the street, between the wheels. */
export class Cyclist {
  readonly group = new THREE.Group();
  private sway = new THREE.Quaternion(); private ground = new THREE.Quaternion(); private steer = new THREE.Quaternion(); private roll = 0;
  constructor(readonly bike: Bike, readonly figure: Figure) { this.group.add(bike.group, figure.mesh); }

  /** roll: how the group leans, so that the foot finds the ground. rolled: metres since the start. */
  pose(s: Ride, roll: number, rolled: number) {
    const b = this.bike; b.group.matrixAutoUpdate = true;
    const beat = Math.sin(s.phase), tilt = beat * 0.115 * s.stand * s.push; this.roll = roll;
    about(Z, tilt, this.sway); about(Z, -this.roll, this.ground); about(BIKE.axis, -s.bars, this.steer);
    b.group.quaternion.copy(this.sway); b.front.quaternion.copy(this.steer);
    b.cranks.rotation.x = -s.phase; b.chain.value = (s.phase * BIKE.ring) % 0.0508; b.brake.value = s.brake;
    b.wheels.forEach((w) => { w.rotation.x = -(rolled / BIKE.wheel) % (Math.PI * 2); });
    // Draw the transparent spokes at rest so both sides are ready when the wheels spin.
    b.blur.value = b.haze.opacity = smooth(2.5, 7, Math.abs(s.v)); b.haze.visible = !rolled || b.blur.value > 0.01; for (const w of b.wheels) (w.userData.spokes as THREE.Object3D).visible = b.blur.value < 0.92;
    const [cy, cz] = BIKE.crank, pedal = (side: 1 | -1) => { const a = s.phase + (side > 0 ? 0 : Math.PI); return new THREE.Vector3(BIKE.pedal * side, cy + Math.cos(a) * BIKE.arm, cz - Math.sin(a) * BIKE.arm); };
    b.pedals.forEach((p, i) => { const side = i ? -1 : 1, a = s.phase + (side > 0 ? 0 : Math.PI); p.position.copy(pedal(side)); p.rotation.set(-(0.2 - 0.17 * Math.sin(a - 0.25) * (0.4 + 0.6 * s.push) + s.stand * 0.12) * (1 - s.foot) - 0.05 * s.foot, 0, 0); if (side < 0) p.scale.x = -1; });
    this.figure.pose(s, this.sway, (side) => {
      const at = new THREE.Vector3(BIKE.grip.x * side, BIKE.grip.y, BIKE.grip.z).sub(BIKE.steer).applyQuaternion(this.steer).add(BIKE.steer).applyQuaternion(this.sway);
      return { at, along: new THREE.Vector3(BIKE.along.x * side, BIKE.along.y, BIKE.along.z).applyQuaternion(this.steer).applyQuaternion(this.sway) };
    }, (side) => { const p = pedal(side), i = side > 0 ? 0 : 1; return p.add(new THREE.Vector3(0, BIKE.sole, 0).applyAxisAngle(X, b.pedals[i].rotation.x)).applyQuaternion(this.sway); }, this.ground);
    this.figure.wind.value = clamp(Math.abs(s.v) / 16, 0, 1.3);
    this.figure.ease(this.eased, this.way); this.figure.settle(); this.wear();
  }
  /** On the way from one posture to the next: how far, from 0 to 1, and where the old one stood as seen from the new. */ eased = 1; readonly way = new THREE.Matrix4();

  private skier?: Skier; private skiing = false;
  ski(s: Skis, v: number, time: number, look: number, body: THREE.Matrix4) {
    const { ride, grip, free } = this.skier!.pose(s, v, time, look, body, this.eased, this.way);
    const f = this.figure;
    f.pose(ride, this.sway.identity(), grip, side => f.foot(side), this.ground.identity(), free, this);
    f.wind.value = clamp(v / 16, 0, 1.4);
    f.settle(); this.wear();
    this.skier!.fit(f.head, e => f.shin(e));
  }

  pack: Jetpack | null = null; private strapping: Promise<void> | null = null; private on = false; private open = 0; private shown = 1;
  private legs = ([1, -1] as const).map((side) => ({ side, thigh: swing(), shin: swing(), out: swing() })); private arms = [swing(), swing()]; private lift = swing(); private spine = swing(); private lean = swing();
  /** Fetches the jetpack. ready: gets the graphics card to prepare a part. Only after that it is there, so that no picture has to wait for it. */
  strap(ready: (o: THREE.Object3D) => Promise<void>): Promise<void> {
    return (this.strapping ??= import('./jetpack').then(async (m) => {
      const p = await m.jetpack(rest);
      p.group.matrixAutoUpdate = false; p.group.visible = false; this.group.add(p.group); await ready(p.group); await ready(p.dust);
      // Shrunk to nothing it is in two pictures, first the large part, then the rest. That brings its shapes to the graphics card, or the take-off would have to wait for them.
      const [body, ...rest_] = p.group.children, picture = () => new Promise((ok) => { requestAnimationFrame(ok); setTimeout(ok, 250); }); // in a hidden tab there are none
      p.group.matrix.makeScale(0, 0, 0); for (const o of rest_) o.visible = false;
      p.group.visible = body.visible = true; await picture(); await picture(); for (const o of rest_) o.visible = true; await picture(); await picture();
      p.group.visible = false; this.pack = p;
    }).catch((e) => { this.strapping = null; throw e; }));
  }
  /** Off the bicycle and into the straps, or back. The pack unfolds from the rucksack, and the bicycle fades away. at once: for a rider who appears somewhere else. */
  change(aloft: boolean, now = false, skiing = false) {
    if (skiing && this.skiing && !now) this.skier!.hold();
    this.skier?.snow.clear();
    this.skiing = skiing;
    if (skiing && !this.skier) { this.skier = new Skier(); this.group.add(this.skier.group); }
    this.on = aloft; this.figure.hold();
    for (const l of [...this.legs.flatMap((l) => [l.thigh, l.shin, l.out]), ...this.arms, this.lift, this.spine, this.lean]) l.x = l.v = 0;
    if (now) { this.open = aloft ? 1 : 0; this.shown = aloft ? 0 : 1; }
    // Skis, boots and goggles all belong to the same pose. Never draw a second outfit over it.
    if (skiing) this.shown = 0;
    this.dress();
  }
  /** Goes on with the change. */
  turn(dt: number, duration = 0.4) {
    this.open = clamp(this.open + (this.on ? dt / 0.5 : -dt / 0.38), 0, 1);
    if (!this.skiing) this.shown = clamp(this.shown + (this.on ? -dt / 0.75 : dt / Math.min(duration, 0.4)), 0, 1);
    this.dress();
  }
  /** Sets the light on the figure. body: where it is in the world. Returns how strongly the rear light shines. */
  light(body: THREE.Matrix4, flood = 0) { const rear = this.on ? 0 : this.bike.show.value; readable(body, rear, flood); return rear * world.night.value; }
  /** Whether the bicycle that was left behind can still be seen. */ get left() { return this.on && this.shown > 0; }
  private dress() {
    const b = this.bike, p = this.pack; b.show.value = smooth(0, 0.85, this.shown); b.group.visible = this.shown > 0;
    if (this.skier) this.skier.group.visible = this.skiing;
    if (!p) this.open = 0;
    this.figure.bag(this.open < 0.3, this.skiing); if (p) { p.group.visible = this.open > 0.02; p.dust.visible = this.on; }
  }
  /** Puts the pack on the back, as far as it is unfolded: first it grows out to the sides, then down. */
  private wear() {
    if (!this.pack || !this.open) return;
    const k = this.open, out = mix(0.42, 1, smooth(0.1, 0.8, k) + Math.sin(smooth(0.5, 1, k) * Math.PI) * 0.05), down = mix(0.62, 1, smooth(0.35, 1, k)), deep = mix(0.45, 1, smooth(0, 0.6, k)), y = 1.32, z = 0.12;
    this.pack.group.matrix.makeTranslation(0, y + this.lift.x, z).multiply(m1.makeScale(out, down, deep)).multiply(m1.makeTranslation(0, -y, -z)).premultiply(this.figure.back);
  }
  aloft(dt: number, s: Aloft, hill: World | undefined, body: THREE.Matrix4) {
    const f = this.figure, k = 1 - s.stand, p = s.pull;
    // The legs hang where they are pulled to. The thighs have muscles and don't go all the way, the shins swing after them, and a leg that weighs more is straighter.
    const heavy = clamp(p.length() / 9.81, 0, 2.4), fore = Math.atan2(p.z, Math.max(3.5, 5 - p.y)), aside = Math.atan2(p.x, Math.max(3.5, 5 - p.y)), bend = mix(1.2, 0.16, smooth(0.1, 1.95, heavy)) + Math.max(0, -fore) * 0.75, t = s.time;
    this.legs.forEach((l, i) => {
      const idle = Math.sin(t * 1.23 + i * 2.2) * 0.035 + Math.sin(t * 0.71 + i) * 0.03, most = i ? 1 : 0;
      const thigh = mix(clamp(fore * (fore < 0 ? 0.42 : 0.55), -0.6, 0.36) - bend * mix(0.56, 0.24, most) + idle, i ? -0.1 : -0.36, s.ready), shin = mix(clamp(fore * (fore < 0 ? 0.42 : 0.8), -0.5, 0.75) + bend * mix(0.24, 0.66, most) + idle * 1.7, i ? 0.34 : 0.05, s.ready);
      pulled(l.thigh, thigh, dt, 7.2 - most * 0.5, 0.42); pulled(l.shin, shin, dt, 5.6 + most * 0.4, 0.33); pulled(l.out, mix(aside * l.side * 0.7 + mix(0.12, 0.05, most) + idle * 0.5, 0.07, s.ready), dt, 5.8, 0.4);
      // A knee does not bend forward.
      if (l.shin.x < l.thigh.x + 0.05) { l.shin.x = l.thigh.x + 0.05; l.shin.v = Math.max(l.shin.v, l.thigh.v); }
    });
    // The pack pulls the shoulders up and the body follows. The hands push the grips down to climb and draw them back to brake; in a bend one goes down and one up.
    pulled(this.lift, clamp((heavy - 1) * 0.012, -0.008, 0.014) * k, dt, 11, 0.5); pulled(this.spine, clamp(-fore, -0.5, 0.7) * 0.3 * k, dt, 6, 0.5); pulled(this.lean, aside * 0.3 * k, dt, 6, 0.5);
    this.arms.forEach((a, i) => { const side = i ? -1 : 1; pulled(a, clamp((1 - heavy) * 0.12 + clamp(-fore, -0.4, 0.8) * 0.17 - side * s.turn * 0.11, -0.24, 0.24) * k + Math.sin(t * 1.9 + i) * 0.008, dt, 9, 0.6); this.pack?.hold(side, a.x); });
    const r: Ride = { side: 1, v: s.v, bars: 0, phase: 0, stand: 0, tuck: 0, foot: 0, brake: 0, push: 0, lean: 0, bend: 0, lookYaw: s.lookYaw, lookPitch: s.lookPitch, give: 0, slip: 0, lift: 0, shake: 0, time: s.time };
    const free: Free = {
      hips: f.hips.clone().add(new THREE.Vector3(0, -0.012 * s.stand - s.crouch - Math.abs(Math.sin(s.run)) * 0.03 * s.pace * s.stand, s.crouch * 0.45)), bow: 0.05 * s.stand + s.crouch * 1.9 + this.spine.x + s.pace * s.stand * 0.12, side: this.lean.x, shrug: clamp(this.lift.x * 5, -0.03, 0.08), stand: s.stand,
      leg: (side) => {
        // Standing, one foot a little ahead. Running out a landing, each foot stays on its spot and is then carried forward.
        const l = this.legs[side > 0 ? 0 : 1], a = (s.run + (side > 0 ? 0 : Math.PI)) % (Math.PI * 2), down = a < Math.PI, step = down ? -0.32 + (0.64 * a) / Math.PI : 0.32 * Math.cos(a - Math.PI);
        const to = new THREE.Vector3(side * (0.115 - 0.03 * s.pace), down ? 0 : Math.sin(a - Math.PI) * 0.17 * s.pace, mix(side > 0 ? -0.1 : 0.11, step, s.pace)).applyQuaternion(s.ground);
        return { thigh: l.thigh.x, shin: l.shin.x, out: l.out.x, toes: l.shin.x + mix(0.52, -0.12, s.ready), to, flat: down ? 0 : Math.sin(a - Math.PI) * 0.5 * s.pace };
      },
    };
    if (hill) free.leg = this.skier!.fly(s, this.eased, this.way, hill, body);
    this.figure.pose(r, this.sway.identity(), (side) => ({ at: f.point(GRIP.held(side, this.arms[side > 0 ? 0 : 1].x).add(n2.set(0, this.lift.x, 0))), along: f.way(GRIP.along(side).applyAxisAngle(X, this.arms[side > 0 ? 0 : 1].x)) }), (side) => f.foot(side), s.ground, free, hill ? this : undefined);
    f.wind.value = clamp(Math.abs(s.v) / 16 + s.thrust * 0.25, 0, 1.4);
    if (!hill) f.ease(this.eased, this.way);
    f.settle(); this.wear();
    if (this.skiing) this.skier!.fit(f.head, e => f.shin(e));
    this.pack?.update(dt, { thrust: s.thrust, tilt: s.tilt, side: s.turn, height: s.high, wet: s.wet });
  }
}

const rest = () => new Promise<void>((ok) => setTimeout(ok, 0));
// The same scan can sit at an instrument. Share the picture and rest pose,
// but give each person their own joints and skin.
let scan: ReturnType<typeof loadScan> | null = null;
async function loadScan() {
  const [bones, map] = await Promise.all([unpack<Sheet>(FILES['../assets/folk/rider.bin']), sheet(FILES['../assets/folk/m006.webp'], small() ? [768, 512] : undefined)]);
  return { ...bones, map };
}
export async function pedestrian() {
  const { head, view, map } = await (scan ??= loadScan().catch((e) => { scan = null; throw e; }));
  return { figure: new Figure(head, view, map), map };
}
let made: Promise<Cyclist> | null = null;
/** Fetches the person and builds the bicycle, bit by bit. The same pair rides through every city. */
export function cyclist(): Promise<Cyclist> {
  return (made ??= (async () => {
    const [bike, person] = await Promise.all([bicycle(rest), pedestrian()]);
    return new Cyclist(bike, person.figure);
  })().catch((e) => { made = null; throw e; }));
}
