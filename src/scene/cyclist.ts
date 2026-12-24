import * as THREE from 'three';
import { clamp, smooth } from '../shared/geo';
import { bicycle, BIKE, type Bike } from './bicycle';
import { cloth } from './cloth';
import { GRIP, type Jetpack } from './jetpack';
import { world } from './materials';
import { type Piece, sheet, unpack } from './pack';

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
}

/** Hanging in the air under a jetpack, or standing with it on. */
export interface Aloft { v: number; thrust: number; tilt: number; turn: number; high: number; wet: boolean; /** Feet on the ground, from 0 to 1. */ stand: number; lookYaw: number; lookPitch: number; time: number }
/** Where the hips are, how far the back bends and how far the toes point down when there is no bicycle. */
interface Free { hips: THREE.Vector3; bow: number; toes: (side: 1 | -1) => number }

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
  get back() { return this.joints[3].matrixWorld; }
  get hips() { return this.rest[0]; }
  foot(side: 1 | -1) { return this.legs[side > 0 ? 0 : 1].ball.clone(); }
  private whole: THREE.BufferAttribute | null = null; private bare: THREE.BufferAttribute | null = null;
  /** With or without the small backpack. */
  bag(on: boolean) {
    const g = this.mesh.geometry;
    if (!this.whole) {
      this.whole = g.index!;
      const part = g.attributes.part, i = this.whole.array, keep: number[] = [];
      for (let t = 0; t < i.length; t += 3) if (part.getX(i[t]) < 7.5 || part.getX(i[t]) > 12.5) keep.push(i[t], i[t + 1], i[t + 2]);
      this.bare = new THREE.BufferAttribute(new Uint16Array(keep), 1);
    }
    const want = on ? this.whole : this.bare;
    if (g.index !== want) g.setIndex(want);
  }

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

  pose(s: Ride, sway: THREE.Quaternion, grip: (side: 1 | -1) => { at: THREE.Vector3; along: THREE.Vector3 }, sole: (side: 1 | -1) => THREE.Vector3, ground: THREE.Quaternion, free?: Free) {
    const { stand, tuck } = s, foot = smooth(0, 1, s.foot), slow = 1 - smooth(1.5, 6, Math.abs(s.v)), beat = Math.sin(s.phase), breath = Math.sin(s.time * (1.6 + s.push * 1.4)) * (0.006 + s.push * 0.01);
    // How far the back leans forward.
    const bow = free ? free.bow + breath * 0.5 : (mix(0.7, 0.5, slow) + tuck * 0.46) * (1 - stand) * (1 - foot) + stand * (0.72 + tuck * 0.12) + foot * 0.3 * (1 - stand) + s.brake * -0.07 * (1 - foot) - s.give * 1.5 + breath * 0.5;
    const hips = new THREE.Vector3(0, 1.004 + s.shake * 0.25, 0.292 + tuck * 0.012 + s.brake * 0.025), up = new THREE.Vector3(0.034 * beat, 1.1 + s.give * 0.9 + 0.012 * Math.abs(beat), 0.1), down = new THREE.Vector3(-0.055 * s.side, 0.94, 0.045);
    hips.x += 0.006 * beat * s.push; hips.y += Math.min(0, s.give) * 0.1; hips.applyQuaternion(sway).lerp(up, stand).lerp(down, foot * (1 - stand));
    if (free) hips.copy(free.hips);
    const rock = (0.035 * s.push * (1 - stand) + 0.06 * stand) * beat, into = s.bend * 0.1 * (1 - foot);
    const spine = (share: number, turn: number, roll: number) => about(Y, -turn).multiply(about(Z, roll)).multiply(about(X, -bow * share));
    this.at[0].copy(hips); this.turn[0].copy(spine(0.66, into * 0.3 - 0.03 * beat * s.push, -rock));
    this.set('Spine', spine(0.86, into * 0.6, -rock * 0.4)); this.set('Spine1', spine(1.06, into * 0.9 + 0.02 * beat * s.push, rock * 0.25)); this.set('Spine2', spine(1.2, into * 1.2 + 0.03 * beat * s.push, rock * 0.5 + s.lean * 0.06));
    // The head stays nearly upright in a bend and looks to where it leads.
    const head = about(Y, -s.lookYaw).multiply(about(Z, s.lean * 0.5)).multiply(about(X, s.lookPitch - 0.1 - tuck * 0.1)); this.set('Neck', this.turn[3].clone().slerp(head, 0.52)); this.set('Head', head);

    for (const h of this.hands) {
      const l = h.arm, g = grip(h.side), shrug = about(Y, h.side * (0.16 + tuck * 0.1 + (1 - foot) * 0.04)).multiply(about(Z, h.side * (0.05 + tuck * 0.05)));
      this.place(l.from, this.turn[3].clone().multiply(shrug));
      // The hand lies over the grip, its palm down and a little back, the fingers across.
      const over = g.along.clone().multiplyScalar(-1), fore = new THREE.Vector3(0, -Math.sin(0.42 + tuck * 0.1), -Math.cos(0.42 + tuck * 0.1)); fore.addScaledVector(over, -fore.dot(over)).normalize();
      const palm = fore.clone().cross(over).multiplyScalar(-h.side).normalize(), hand = basis(fore, palm).multiply(h.rest), wrist = g.at.clone().addScaledVector(fore, -0.078).addScaledVector(palm, -0.0335);
      const pole = new THREE.Vector3(h.side * mix(0.62, 0.42, tuck), -0.72, 0.4), r = this.reach(l, wrist, pole);
      const upper = basis(r.u, r.n).multiply(l.rest0), lower = basis(r.f, r.n).multiply(l.rest1);
      this.place(l.half0, this.turn[l.from].clone().slerp(upper, 0.5)); this.place(l.a, upper); this.place(l.half1, upper.clone().slerp(lower, 0.5)); this.place(l.b, lower);
      // The part of the hand's turn that goes around the forearm is taken along by the sleeve.
      const rel = lower.clone().invert().multiply(hand), k = rel.x * l.axis.x + rel.y * l.axis.y + rel.z * l.axis.z, spin = 2 * Math.atan2(k, rel.w), round = Math.atan2(Math.sin(spin), Math.cos(spin));
      this.place(h.twist, lower.clone().multiply(about(l.axis, round * 0.85))); this.place(l.c, hand);
      const pull = s.brake * (1 - foot * 0.4);
      h.fingers.forEach((f, n) => {
        if (!n) { // the thumb goes around the other way
          const q = hand.clone().multiply(about(h.way, h.side * 0.75)).multiply(about(h.curl, 0.1)); this.place(f[0], q); q.multiply(about(h.curl, 0.35)).multiply(about(h.palm, h.side * 0.35)); this.place(f[1], q); q.multiply(about(h.palm, h.side * 0.45)); this.place(f[2], q); return;
        }
        const lever = n < 3 ? pull : 0, q = hand.clone(), bend = [mix(1.05, 0.55, lever), mix(1.25, 0.95, lever), mix(0.75, 0.8, lever)];
        f.forEach((b, k) => { q.multiply(about(h.curl, bend[k] + (n - 2.5) * 0.03)); this.place(b, q); });
      });
    }

    for (const g of this.legs) {
      const l = g.limb, a = s.phase + (g.side > 0 ? 0 : Math.PI), mine = g.side === s.side ? foot : 0;
      // The heel is lowest when the leg pushes, highest on the way up.
      const tip = free ? free.toes(g.side) : (0.2 - 0.17 * Math.sin(a - 0.25) * (0.4 + 0.6 * s.push) + stand * 0.12) * (1 - foot) + 0.05 * foot, turned = about(Y, g.out - g.side * 0.07);
      let sit = sway.clone().multiply(about(X, -tip)).multiply(turned), to = sole(g.side);
      if (mine > 0) {
        const flat = ground.clone().multiply(about(Y, -g.side * 0.16)).multiply(turned), lift = Math.sin(Math.min(1, mine) * Math.PI) * 0.09 + s.lift, spot = new THREE.Vector3(g.side * 0.25, lift, -0.09 + s.slip).applyQuaternion(ground);
        sit = sit.slerp(flat, smooth(0.15, 0.85, mine)); to = to.clone().lerp(spot, smooth(0, 1, mine));
      }
      const ankle = this.rest[l.c].clone().sub(g.ball).applyQuaternion(sit).add(to), pole = new THREE.Vector3(g.side * (0.1 + 0.1 * mine) + s.bend * 0.12 * (g.side * s.bend > 0 ? 1 : 0) * (1 - s.push), 0.25, -1), r = this.reach(l, ankle, pole);
      const n = r.n.clone().negate(), upper = basis(r.u, n).multiply(l.rest0), lower = basis(r.f, n).multiply(l.rest1);
      this.place(l.half0, this.turn[l.from].clone().slerp(upper, 0.5)); this.place(l.a, upper); this.place(l.half1, upper.clone().slerp(lower, 0.5)); this.place(l.b, lower); this.place(l.c, sit); this.place(g.toe, sit.clone().multiply(about(X, 0.05)));
    }
    for (let i = 0; i < this.joints.length; i++) { const m = this.joints[i].matrixWorld; m.makeRotationFromQuaternion(this.turn[i]); n1.copy(this.rest[i]).applyQuaternion(this.turn[i]); m.setPosition(this.at[i].x - n1.x, this.at[i].y - n1.y, this.at[i].z - n1.z); }
  }
}

/** The bicycle and whoever sits on it. The group stands on the street, between the wheels. */
export class Cyclist {
  readonly group = new THREE.Group();
  private sway = new THREE.Quaternion(); private ground = new THREE.Quaternion(); private steer = new THREE.Quaternion(); private roll = 0;
  /** What the front lamp throws on the street at night. It is not part of the group: when the group is hidden, all materials would have to be made anew for one light less. */
  readonly beam = new THREE.SpotLight(0xffe6bd, 90, 34, 0.4, 0.8, 1.5);
  constructor(readonly bike: Bike, readonly figure: Figure) { this.group.add(bike.group, figure.mesh); this.beam.visible = false; }

  /** roll: how the group leans, so that the foot finds the ground. rolled: metres since the start. */
  pose(s: Ride, roll: number, rolled: number) {
    const b = this.bike, beat = Math.sin(s.phase), tilt = beat * 0.115 * s.stand * s.push; this.roll = roll;
    about(Z, tilt, this.sway); about(Z, -this.roll, this.ground); about(BIKE.axis, -s.bars, this.steer);
    b.group.quaternion.copy(this.sway); b.front.quaternion.copy(this.steer);
    this.beam.visible = world.night.value > 0.8; this.beam.intensity = 90;
    if (this.beam.visible) for (const [o, y, z] of [[this.beam, 0.852, -0.475], [this.beam.target, 0.06, -7.5]] as const) o.position.set(0, y, z).sub(BIKE.steer).applyQuaternion(this.steer).add(BIKE.steer).applyQuaternion(this.sway).applyMatrix4(this.group.matrix);
    b.cranks.rotation.x = -s.phase; b.chain.value = (s.phase * BIKE.ring) % 0.0508; b.brake.value = s.brake;
    b.wheels.forEach((w) => { w.rotation.x = -(rolled / BIKE.wheel) % (Math.PI * 2); });
    b.blur.value = b.haze.opacity = smooth(2.5, 7, Math.abs(s.v)); b.haze.visible = b.blur.value > 0.01; for (const w of b.wheels) (w.userData.spokes as THREE.Object3D).visible = b.blur.value < 0.92;
    const [cy, cz] = BIKE.crank, pedal = (side: 1 | -1) => { const a = s.phase + (side > 0 ? 0 : Math.PI); return new THREE.Vector3(BIKE.pedal * side, cy + Math.cos(a) * BIKE.arm, cz - Math.sin(a) * BIKE.arm); };
    b.pedals.forEach((p, i) => { const side = i ? -1 : 1, a = s.phase + (side > 0 ? 0 : Math.PI); p.position.copy(pedal(side)); p.rotation.set(-(0.2 - 0.17 * Math.sin(a - 0.25) * (0.4 + 0.6 * s.push) + s.stand * 0.12) * (1 - s.foot) - 0.05 * s.foot, 0, 0); if (side < 0) p.scale.x = -1; });
    this.figure.pose(s, this.sway, (side) => {
      const at = new THREE.Vector3(BIKE.grip.x * side, BIKE.grip.y, BIKE.grip.z).sub(BIKE.steer).applyQuaternion(this.steer).add(BIKE.steer).applyQuaternion(this.sway);
      return { at, along: new THREE.Vector3(BIKE.along.x * side, BIKE.along.y, BIKE.along.z).applyQuaternion(this.steer).applyQuaternion(this.sway) };
    }, (side) => { const p = pedal(side), i = side > 0 ? 0 : 1; return p.add(new THREE.Vector3(0, BIKE.sole, 0).applyAxisAngle(X, b.pedals[i].rotation.x)).applyQuaternion(this.sway); }, this.ground);
    this.figure.wind.value = clamp(Math.abs(s.v) / 16, 0, 1.3);
  }

  pack: Jetpack | null = null; private strapping: Promise<void> | null = null; private swing = 0; private swingV = 0; private was = 0;
  /** Fetches the jetpack. */
  strap(): Promise<void> {
    return (this.strapping ??= import('./jetpack').then(async (m) => {
      const p = await m.jetpack(rest);
      p.group.matrixAutoUpdate = false; p.group.visible = false; this.group.add(p.group); this.pack = p;
    }).catch((e) => { this.strapping = null; throw e; }));
  }
  /** Off the bicycle and into the straps, or back. */
  change(aloft: boolean) {
    this.bike.group.visible = !aloft; this.figure.bag(!aloft);
    if (this.pack) { this.pack.group.visible = aloft; this.pack.dust.visible = aloft; }
  }
  aloft(dt: number, s: Aloft) {
    this.beam.visible = world.night.value > 0.8; this.beam.intensity = 0; // the lamp stays with the bicycle
    // The legs hang and swing after whatever the body does.
    const want = clamp(s.v * 0.012, -0.15, 0.55), k = 1 - s.stand;
    this.swingV += ((want - this.swing) * 26 - this.swingV * 5.5) * dt + (s.v - this.was) * -0.035; this.was = s.v; this.swing = clamp(this.swing + this.swingV * dt, -0.35, 0.75);
    const f = this.figure, idle = Math.sin(s.time * 1.7) * 0.025, back = this.swing, r: Ride = { side: 1, v: s.v, bars: 0, phase: 0, stand: 0, tuck: 0, foot: 0, brake: 0, push: 0, lean: 0, bend: 0, lookYaw: s.lookYaw, lookPitch: s.lookPitch, give: 0, slip: 0, lift: 0, shake: 0, time: s.time };
    const free: Free = { hips: f.hips.clone().add(new THREE.Vector3(0, -0.012 * s.stand, 0)), bow: 0.05 * s.stand - k * (0.02 + back * 0.12), toes: (side) => k * (0.72 + back * 0.3 + side * 0.06) };
    this.figure.pose(r, this.sway.identity(), (side) => ({ at: f.point(GRIP.at(side)), along: f.way(GRIP.along(side)) }), (side) => {
      const p = f.foot(side), own = side > 0 ? 0.05 : 0.15;
      p.x += side * 0.012 * s.stand - side * 0.02 * k + s.turn * 0.05 * k; p.y += k * (own + back * 0.16 + idle * side); p.z += k * (0.1 + own * 0.9 + back * 0.5 + idle * 0.6) + s.stand * side * 0.045;
      return p;
    }, this.ground.identity(), free);
    f.wind.value = clamp(Math.abs(s.v) / 16 + s.thrust * 0.25, 0, 1.4);
    if (this.pack) { this.pack.group.matrix.copy(f.back); this.pack.update(dt, { thrust: s.thrust, tilt: s.tilt, side: s.turn, height: s.high, wet: s.wet }); }
  }
}

const rest = () => new Promise<void>((ok) => setTimeout(ok, 0));
let made: Promise<Cyclist> | null = null;
/** Fetches the person and builds the bicycle, bit by bit. The same pair rides through every city. */
export function cyclist(): Promise<Cyclist> {
  return (made ??= (async () => {
    const file = unpack<Sheet>(FILES['../assets/folk/rider.bin']), picture = sheet(FILES['../assets/folk/m006.webp']), bike = await bicycle(rest), { head, view } = await file;
    await rest();
    return new Cyclist(bike, new Figure(head, view, await picture));
  })().catch((e) => { made = null; throw e; }));
}
