import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, flood, made, type Parts, type P3 } from '../../../src/landmarks/kit';
import { surface } from '../../../src/scene/materials';
import { frost } from '../../../src/scene/snow';
import { BOUGH, Cards, DARK, leafPicture, V } from '../../../src/scene/trees';
import { clamp, hash, mix, originAt, smooth, toLocal } from '../../../src/shared/geo';
import type { World } from '../../../src/world';

// Ski jumpers on Howelsen Hill, in winter. Everybody's place follows from the time alone, so a film can be taken twice.
// Local -z points down the landing hill, +z up the in-run. The track is the one of jump() in ../landmarks.ts.

/** For the camera of a film: true draws everybody in their true size, also from far away. */
export const film = { trueSize: false };

const rad = Math.PI / 180, G = 9.81, UPRIGHT = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
type Vec = THREE.Vector3; type Turn = THREE.Quaternion;
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), turn = () => new THREE.Quaternion();

// ---------------------------------------------------------------- the figure

// One adult of 1.78 m, upright, looking towards -z, on skis whose top is at 0. Every bone turns about its joint.
const enum B { pelvis, chest, head, armL, foreL, armR, foreR, thighL, shinL, footL, skiL, thighR, shinR, footR, skiR }
const BONES = 15, THIGH = .43, SHIN = .42, UPPER = .285;
const JOINT: P3[] = [[0, .97, 0], [0, 1.1, .01], [0, 1.53, 0], [-.172, 1.434, 0], [-.172, 1.149, 0], [.172, 1.434, 0], [.172, 1.149, 0],
  [-.09, .95, 0], [-.09, .52, 0], [-.09, .1, 0], [-.09, 0, -.17], [.09, .95, 0], [.09, .52, 0], [.09, .1, 0], [.09, 0, -.17]];
/** How far a ski reaches ahead of the toe and behind it, and how thick it is. */
const TIP = 1.425, TAIL = 1.075, THICK = .022;

interface Dress { suit: number; side: number; bib: number; helmet: number; glass: number; ski: number; base: number; skin: number }
type Paint = (band: number, seg: number) => number;

/** A skin over rings of points. share: how much of each ring hangs on the second bone. ends: which ends are closed, 1 the first, 2 the last. */
function skin(rings: P3[][], share: number[], a: B, b: B, paint: Paint, ends = 3, flat = false) {
  const n = rings[0].length, m = rings.length, at = rings.flat(), index: number[] = [], tone: number[] = [];
  const tri = (i: number, j: number, k: number, c: number) => { index.push(i, j, k); tone.push(c); };
  for (let r = 0; r + 1 < m; r++) for (let s = 0; s < n; s++) { const p = r * n + s, q = r * n + (s + 1) % n, c = paint(r, s); tri(p, q, p + n, c); tri(q, q + n, p + n, c); }
  for (let s = 1; s + 1 < n; s++) { const o = (m - 1) * n; if (ends & 1) tri(0, s + 1, s, paint(0, s)); if (ends & 2) tri(o, o + s, o + s + 1, paint(m - 2, s)); }
  let g = new THREE.BufferGeometry();
  const w = at.map((_, i) => share[Math.floor(i / n)]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(at.flat(), 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(w.flatMap(() => [a, b, 0, 0]), 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w.flatMap((v) => [1 - v, v, 0, 0]), 4));
  g.setIndex(index);
  if (!flat) g.computeVertexNormals();
  g = g.toNonIndexed();
  if (flat) g.computeVertexNormals();
  const colour = new Float32Array(index.length * 3), c = new THREE.Color();
  index.forEach((_, i) => c.setHex(tone[Math.floor(i / 3)]).toArray(colour, i * 3));
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  return g;
}
/** Around an upright line at x. Each ring: height, half the width, half the depth, how far back, share of the second bone. Segment 0 looks ahead, and they go round by the right. */
const tube = (x: number, n: number, rings: [number, number, number, number, number][], a: B, b: B, paint: Paint, ends = 3) =>
  skin(rings.map(([y, w, d, z]) => Array.from({ length: n }, (_, i): P3 => { const t = (i - .5) / n * Math.PI * 2; return [x + w * Math.sin(t), y, z - d * Math.cos(t)]; })), rings.map((r) => r[4]), a, b, paint, ends);

/** All parts of one figure. coach: a cap instead of the helmet, and a flag in place of the skis. */
function person(d: Dress, coach = false): THREE.BufferGeometry[] {
  const dark = 0x1d2127, out = [
    tube(0, 10, [
      [1.505, .058, .062, .004, 1], [1.478, .146, .086, .006, 1], [1.425, .181, .108, .01, 1], [1.32, .172, .121, .008, 1], [1.2, .156, .112, .004, .85],
      [1.112, .15, .107, .004, .55], [1.11, .142, .098, .004, .55], [1.02, .159, .11, .01, .1], [.93, .168, .118, .016, 0], [.85, .09, .08, .01, 0],
    ], B.pelvis, B.chest, (r, s) => s === 3 || s === 2 || s === 8 || s === 7 ? (r < 2 ? d.suit : d.side) : r > 0 && r < 5 ? d.bib : d.suit, 2),
    // Neck, face, goggles and a helmet that covers the ears.
    tube(0, 10, coach
      ? [[1.485, .062, .066, .004, 0], [1.57, .056, .066, 0, .7], [1.63, .083, .102, -.006, 1], [1.7, .094, .116, 0, 1], [1.752, .096, .114, .004, 1], [1.8, .05, .06, .006, 1]]
      : [[1.485, .058, .062, .004, 0], [1.57, .062, .078, -.008, .7], [1.632, .098, .118, -.002, 1], [1.705, .116, .142, .006, 1], [1.765, .1, .124, .014, 1], [1.803, .04, .052, .02, 1]],
    B.chest, B.head, (r, s) => { const near = s < 2 || s > 8; return r === 0 ? d.suit : r === 1 ? (near ? d.skin : coach ? d.skin : d.helmet) : r === 2 ? (near ? d.skin : coach && (s < 4 || s > 6) ? d.skin : d.helmet) : r === 4 && s === 0 && !coach ? d.side : d.helmet; }, 2),
  ];
  if (!coach) out.push(skin([[-.115, .012], [-.082, -.074], [0, -.107], [.082, -.074], [.115, .012]].map(([x, z]): P3[] => [[x * 1.04, 1.712, z - .042], [x * 1.05, 1.675, z - .05], [x * .97, 1.635, z - .036]]), [1, 1, 1, 1, 1], B.chest, B.head, () => d.glass, 0));
  for (const s of [-1, 1]) {
    const l = s < 0, x = s * .172, h = s * .09, foot = l ? B.footL : B.footR, plank = l ? B.skiL : B.skiR, outer = (n: number) => (s > 0 ? Math.round(n / 4) : n - Math.round(n / 4));
    out.push(tube(x, 6, [
      // The upper end is half a ball around the joint, so the shoulder stays round however far the arm goes up.
      [1.494, .024, .026, 0, 0], [1.476, .047, .05, 0, 0], [1.434, .063, .067, 0, 0], [1.37, .059, .063, 0, 0], [1.195, .048, .052, .002, .2], [1.105, .047, .049, .002, .8],
      [.915, .035, .04, -.004, 1], [.8, .025, .045, -.013, 1], [.745, .012, .021, -.02, 1],
    ], l ? B.armL : B.armR, l ? B.foreL : B.foreR, (r, k) => r > 5 ? dark : k === outer(6) && r > 1 ? d.side : d.suit));
    // The suit is cut wide around the legs.
    out.push(tube(h, 7, [
      [1.0, .055, .07, .012, 0], [.92, .09, .104, .012, 0], [.7, .081, .088, .003, 0], [.565, .07, .076, -.004, .22], [.475, .068, .074, -.002, .78], [.33, .07, .078, .012, 1], [.19, .063, .07, .01, 1], [.11, .068, .077, .006, 1],
    ], l ? B.thighL : B.thighR, l ? B.shinL : B.shinR, (_, k) => k === outer(7) ? d.side : d.suit, 0));
    out.push(skin(([[.085, .036, .17], [-.03, .047, .19], [-.13, .046, .09], [-.2, .036, .05]] as P3[]).map(([z, w, y]): P3[] => [[h - w * .55, y, z], [h + w * .55, y, z], [h + w, y * .45, z], [h + w * .85, .002, z], [h - w * .85, .002, z], [h - w, y * .45, z]]), [0, 0, 0, 0], foot, foot, (r, k) => k === 3 || coach ? dark : r > 0 ? d.side : dark));
    if (!coach) out.push(
      // The tip bends up. The base is what one sees from below: black behind the boots, bright ahead of them.
      skin(([[TAIL, .046, 0], [.2, .054, 0], [-.75, .056, 0], [-1.12, .058, .003], [-1.3, .05, .034], [-TIP, .02, .105]] as P3[]).map(([z, w, y]): P3[] => { const t = THICK * (y > .05 ? .4 : 1); return [[h - w, y, z - .17], [h + w, y, z - .17], [h + w, y - t, z - .17], [h - w, y - t, z - .17]]; }), [0, 0, 0, 0, 0, 0], plank, plank, (r, k) => k === 0 ? d.ski : k === 2 ? (r ? d.base : dark) : dark, 3, true));
    else out.push(l
      ? skin([-.1, .82].map((y): P3[] => [[-.011, y, .007], [.011, y, .007], [0, y, -.012]].map(([u, v, w]): P3 => [h + u, v, w - .17])), [0, 0], plank, plank, () => 0x8a6a46, 3, true)
      // The cloth hangs on the stick at one end and lags behind it with the other.
      : skin([0, 1, 2, 3, 4].map((i): P3[] => [[-.09, .81, 0], [-.086, .44 + i * .012, 0], [-.094, .44 + i * .012, 0]].map(([u, v, w]): P3 => [u, v, w - .17 - i * .115])), [1, .8, .55, .25, 0], plank, B.skiL, () => d.base, 3, true));
  }
  return out;
}

// ---------------------------------------------------------------- poses

/** What a pose is made of, in metres of an adult and in degrees. r, a: from the ankles to the hips, how far, and how far ahead of upright. lean: the hips' tilt ahead, back: how much more the chest bends,
 * neck: the head against the chest. wide: half the way between the feet, vee: half the angle between the skis, split: how far the right foot is ahead of the middle, edge: how far the skis lie on their
 * inner edges, heel: how far it has left the ski. arm: up to the front, out: to the side, elbow. roll: the whole body to the right, yaw and eyes: chest and head to the right. */
const KEYS = ['r', 'a', 'lean', 'back', 'neck', 'wide', 'vee', 'split', 'edge', 'heelL', 'heelR', 'armL', 'outL', 'elbowL', 'armR', 'outR', 'elbowR', 'roll', 'yaw', 'eyes'] as const;
type Pose = Record<typeof KEYS[number], number>;
const pose = ({ arm = 0, out = 9, elbow = 9, heel = 0, ...p }: Partial<Pose> & { arm?: number; out?: number; elbow?: number; heel?: number } = {}): Pose =>
  ({ r: .84, a: 0, lean: 3, back: 3, neck: 0, wide: .12, vee: 0, split: 0, edge: 0, heelL: heel, heelR: heel, armL: arm, outL: out, elbowL: elbow, armR: arm, outR: out, elbowR: elbow, roll: 0, yaw: 0, eyes: 0, ...p });
const POSE = {
  stand: pose(),
  sit: pose({ r: .5, a: -27, lean: -10, back: 14, neck: 4, wide: .15, arm: -16, out: 15, elbow: 16 }),
  crouch: pose({ r: .43, a: -23, lean: 74, back: 17, neck: -58, wide: .15, arm: -7, out: 7, elbow: 3 }),
  spring: pose({ r: .83, a: 30, lean: 46, back: 9, neck: -34, wide: .15, heel: 14, arm: -8, out: 9, elbow: 4 }),
  fly: pose({ r: .8, a: 65, lean: 73, back: 5, neck: -44, wide: .35, vee: 16, edge: 24, heel: 32, arm: -13, out: 15, elbow: 6 }),
  reach: pose({ r: .76, a: 12, lean: 22, back: 6, neck: -14, wide: .15, vee: 2, split: .07, heelL: 9, arm: 8, out: 60, elbow: 14 }),
  land: pose({ r: .56, a: -2, lean: 16, back: 9, neck: -12, wide: .11, split: .27, heelL: 34, arm: 10, out: 84, elbow: 9 }),
  hold: pose({ r: .67, a: 0, lean: 9, back: 6, neck: -6, wide: .11, split: .25, heelL: 27, arm: 6, out: 78, elbow: 8 }),
  glide: pose({ r: .73, a: -4, lean: 24, back: 9, neck: -16, wide: .15, arm: 24, out: 27, elbow: 48 }),
  brake: pose({ r: .62, a: -4, lean: 24, back: 6, neck: -12, wide: .17, split: .05, arm: 34, out: 48, elbow: 34, roll: 27 }),
  cheer: pose({ lean: -2, back: -3, neck: -8, wide: .17, armR: 166, outR: 10, elbowR: 16, armL: 8, outL: 18, elbowL: 20 }),
  bend: pose({ r: .6, a: -20, lean: 60, back: 26, neck: -20, wide: .17, arm: 72, out: 2, elbow: 14 }),
  carry: pose({ r: .8, lean: 5, back: 3, neck: -2, wide: .09, armR: 48, outR: -6, elbowR: 88, armL: 0, outL: 9, elbowL: 16 }),
  wait: pose({ wide: .13, armR: 34, outR: 16, elbowR: 52, armL: 3, outL: 10, elbowL: 22 }),
  coach: pose({ wide: .17, arm: 14, out: 12, elbow: 34 }),
};
const now = pose();
const take = (p: Pose) => { for (const k of KEYS) now[k] = p[k]; };
/** Goes over to the next pose. t: how much of the way is done. */
const go = (p: Pose, t: number) => { if (t > 0) for (const k of KEYS) now[k] = mix(now[k], p[k], Math.min(1, t)); };

// ---------------------------------------------------------------- the bones

const q0 = turn(), size = vec(), way = vec(), aside = vec(), knee = vec(), upper = vec(), lower = vec(), mid = vec(), hand = vec(), shoulder = vec(), m0 = new THREE.Matrix4(), right = vec(), up = vec(), back = vec();
const about = (q: Turn, axis: Vec, degrees: number) => q.multiply(q0.setFromAxisAngle(axis, degrees * rad));
/** Heading (clockwise from -z), up or down, and to the right. In radians. */
const facing = (q: Turn, yaw: number, pitch = 0, roll = 0) => q.setFromAxisAngle(Y, -yaw).multiply(q0.setFromAxisAngle(X, pitch)).multiply(q0.setFromAxisAngle(Z, -roll));

/** Where a boot stands on its own, without a ski: its toe. */
interface Boot { at: Vec; turn: Turn }
const boots: [Boot, Boot] = [{ at: vec(), turn: turn() }, { at: vec(), turn: turn() }];
/** Moves what is held, once it is known where the hand and the shoulder are. */
type Hold = (at: Vec[], turns: Turn[], k: number) => void;

/** How much too wide the skis are drawn, see put() of the hill. */
let broad = 1;
/** Several figures in one skin, so that all of them are one draw. */
class Team {
  readonly mesh: THREE.SkinnedMesh; private bones: THREE.Bone[] = [];
  private at = Array.from({ length: BONES }, () => vec()); private turn = Array.from({ length: BONES }, turn);
  constructor(readonly who: { dress: Dress; size: number; coach?: boolean }[]) {
    const parts = who.flatMap(({ dress, coach }, i) => person(dress, coach).map((g) => { const s = g.getAttribute('skinIndex'); for (let k = 0; k < s.count; k++) s.setXY(k, s.getX(k) + i * BONES, s.getY(k) + i * BONES); return g; }));
    const cloth = made(parts, 'paint'), rest: THREE.Matrix4[] = [];
    // Bones need two pictures of their own, and a card has room for sixteen. Only glass mirrors the street, so this paint does without those two.
    const paint = cloth.material as THREE.Material, make = paint.onBeforeCompile;
    paint.onBeforeCompile = (s, r) => { make.call(paint, s, r); s.fragmentShader = s.fragmentShader.replace('mirrored(reflect(-V, N), 3., 1.)', 'vec3(0.)'); }; paint.customProgramCacheKey = () => 'made for bones';
    for (let i = 0; i < who.length * BONES; i++) {
      const b = new THREE.Bone(), [x, y, z] = JOINT[i % BONES]; b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; b.matrixWorld.makeScale(0, 0, 0);
      this.bones.push(b); rest.push(new THREE.Matrix4().makeTranslation(-x, -y, -z));
    }
    this.mesh = new THREE.SkinnedMesh(cloth.geometry, cloth.material);
    this.mesh.userData.flood = cloth.userData.flood;
    // The bones are told in the landmark's own metres, so the landmark can stand anywhere.
    this.mesh.bindMode = THREE.DetachedBindMode; this.mesh.bind(new THREE.Skeleton(this.bones, rest), new THREE.Matrix4());
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    (this.mesh.material as THREE.Material).userData.frosted = true; // nobody lets the snow lie on their head
  }
  hide(i: number) { for (let b = 0; b < BONES; b++) this.bones[i * BONES + b].matrixWorld.makeScale(0, 0, 0); }
  /** Two bones from a to c that bend towards ahead. Works out the second joint and how both are turned. */
  private limb(a: B, c: Vec, ahead: Vec, la: number, lb: number) {
    const from = this.at[a], b = a + 1, l = clamp(way.copy(c).sub(from).length(), Math.abs(la - lb) + .01, (la + lb) * .9995); way.normalize();
    aside.crossVectors(way, ahead).normalize();
    upper.copy(way).applyAxisAngle(aside, Math.acos(clamp((la * la + l * l - lb * lb) / (2 * la * l), -1, 1)));
    this.at[b].copy(from).addScaledVector(upper, la);
    lower.copy(from).addScaledVector(way, l).sub(this.at[b]).normalize();
    right.copy(aside);
    for (const [bone, dir] of [[a, upper], [b, lower]] as const) { up.copy(dir).negate(); back.crossVectors(right, up); this.turn[bone].setFromRotationMatrix(m0.makeBasis(right, up, back)); }
  }
  /** Puts figure i into the pose `now`. at, q: the snow under the feet and how it lies. stands: on its own boots, see above. k: of what size. frame: from the hill it is on to the one that holds the skin. */
  put(i: number, at: Vec, q: Turn, k: number, stands = false, hold?: Hold, frame?: THREE.Matrix4 | null) {
    const T = this.turn, A = this.at, p = now;
    mid.set(0, 0, 0);
    for (const s of [-1, 1]) {
      const l = s < 0, ski = l ? B.skiL : B.skiR, foot = l ? B.footL : B.footR;
      if (stands) { A[ski].copy(boots[l ? 0 : 1].at); T[ski].copy(boots[l ? 0 : 1].turn); }
      else { about(about(T[ski].copy(q), Y, -s * p.vee), Z, s * p.edge); A[ski].set(s * p.wide, THICK, -s * p.split).multiplyScalar(k).applyQuaternion(q).add(at); }
      about(T[foot].copy(T[ski]), X, -(l ? p.heelL : p.heelR));
      A[foot].set(0, .1, .17).multiplyScalar(k).applyQuaternion(T[foot]).add(A[ski]); mid.addScaledVector(A[foot], .5);
    }
    if (stands) mid.set(0, .1 * k, 0).applyQuaternion(q).add(at);
    const a = p.a * rad, roll = p.roll * rad;
    A[B.pelvis].set(p.r * Math.cos(a) * Math.sin(roll), p.r * Math.cos(a) * Math.cos(roll), -p.r * Math.sin(a)).multiplyScalar(k).applyQuaternion(q).add(mid);
    about(about(T[B.pelvis].copy(q), Z, -p.roll), X, -p.lean);
    A[B.chest].set(0, .13, .01).multiplyScalar(k).applyQuaternion(T[B.pelvis]).add(A[B.pelvis]);
    about(about(T[B.chest].copy(T[B.pelvis]), Y, -p.yaw), X, -p.back);
    A[B.head].set(0, .43, -.01).multiplyScalar(k).applyQuaternion(T[B.chest]).add(A[B.chest]);
    about(about(T[B.head].copy(T[B.chest]), Y, -p.eyes), X, -p.neck);
    for (const s of [-1, 1]) {
      const l = s < 0, thigh = l ? B.thighL : B.thighR, foot = l ? B.footL : B.footR, arm = l ? B.armL : B.armR, fore = arm + 1;
      A[thigh].set(s * .09, -.02, 0).multiplyScalar(k).applyQuaternion(T[B.pelvis]).add(A[B.pelvis]);
      // Knees go where the toes point, and a little to the outside. With the legs stretched out ahead they go up.
      const ahead = clamp(-way.copy(A[foot]).sub(A[thigh]).normalize().dot(back.set(0, 0, 1).applyQuaternion(T[foot])), 0, 1);
      this.limb(thigh, A[foot], knee.set(s * .12, .12 + 2.2 * ahead, -1).applyQuaternion(T[foot]), THIGH * k, SHIN * k);
      const raised = smooth(70, 165, Math.max(l ? p.armL : p.armR, l ? p.outL : p.outR)); // the shoulder goes up with the arm
      A[arm].set(s * (.172 - .012 * raised), .334 + .03 * raised, -.01).multiplyScalar(k).applyQuaternion(T[B.chest]).add(A[B.chest]);
      about(about(T[arm].copy(T[B.chest]), X, l ? p.armL : p.armR), Z, s * (l ? p.outL : p.outR));
      A[fore].set(0, -UPPER, 0).multiplyScalar(k).applyQuaternion(T[arm]).add(A[arm]);
      about(T[fore].copy(T[arm]), X, l ? p.elbowL : p.elbowR);
    }
    if (hold) {
      hand.set(0, -.3, -.03).multiplyScalar(k).applyQuaternion(T[B.foreR]).add(A[B.foreR]);
      shoulder.set(-.05, .1, .01).multiplyScalar(k).applyQuaternion(T[B.chest]).add(A[B.armR]);
      hold(A, T, k);
    }
    for (let b = 0; b < BONES; b++) { const m = this.bones[i * BONES + b].matrixWorld.compose(A[b], T[b], size.set(b === B.skiL || b === B.skiR ? k * broad : k, k, k)); if (frame) m.premultiply(frame); }
  }
}

/** The two skis base to base, with the bindings at h0 and turned like hq. share: how far they are on their way there. before: 1 if they were base to base already. */
const h0 = vec(), h1 = vec(), hq = turn(), hr = turn();
let ground: (x: number, z: number) => number = () => -1e9;
function pair(A: Vec[], T: Turn[], k: number, share: number, before: number) {
  for (const s of [0, 1]) {
    // The second one is turned over on the way, so that the bases touch.
    const b = s ? B.skiR : B.skiL, over = (e: number) => q0.setFromAxisAngle(Z, s * Math.PI * e); hr.copy(hq).multiply(over(1));
    h1.set(0, THICK * k, 0).applyQuaternion(hr).add(h0); A[b].lerp(h1, share);
    T[b].multiply(over(-before)).slerp(hq, share).multiply(over(mix(before, 1, share)));
    if (share > 0 && share < 1) for (const f of [-TIP, TAIL]) { h1.set(0, -THICK, f).multiplyScalar(k).applyQuaternion(T[b]).add(A[b]); const low = ground(h1.x, h1.z) + .035 - h1.y; if (low > 0) A[b].y += low; }
  }
}
let held = 0, heading = 0, floor = 0, before = 0;
/** Upright beside the body, tails on the floor, one hand around them. */
const beside: Hold = (A, T, k) => { facing(hq, heading, Math.PI / 2); h0.set(hand.x, floor + TAIL * k + .02, hand.z); pair(A, T, k, held, before); };
/** Over the right shoulder, tips ahead and a little down. */
const shouldered: Hold = (A, T, k) => {
  h1.copy(hand).sub(shoulder).normalize(); facing(hq, Math.atan2(h1.x, -h1.z), Math.asin(clamp(h1.y, -.42, .1)));
  h0.set(0, .02, .02).multiplyScalar(k).applyQuaternion(hq).add(shoulder); pair(A, T, k, held, 0);
};

// ---------------------------------------------------------------- ways on foot

/** A way through a few points with round corners. */
class Trail {
  private p: P3[] = [];
  constructor(at: [number, number][]) {
    const add = (x: number, z: number) => { const q = this.p.at(-1), far = q ? Math.hypot(x - q[0], z - q[1]) : 1; if (far > .01) this.p.push([x, z, q ? q[2] + far : 0]); };
    at.forEach(([x, z], i) => {
      const a = at[i - 1], b = at[i + 1]; if (!a || !b) return add(x, z);
      const u = Math.hypot(x - a[0], z - a[1]), v = Math.hypot(b[0] - x, b[1] - z), r = Math.min(1.5, u * .48, v * .48), ax = x + (a[0] - x) / u * r, az = z + (a[1] - z) / u * r, bx = x + (b[0] - x) / v * r, bz = z + (b[1] - z) / v * r;
      for (let n = 0; n <= 6; n++) { const t = n / 6; add(mix(mix(ax, x, t), mix(x, bx, t), t), mix(mix(az, z, t), mix(z, bz, t), t)); }
    });
  }
  get long() { return this.p.at(-1)![2]; }
  private on(s: number): [number, number] { const { p } = this; let i = 1; while (i < p.length - 1 && p[i][2] < s) i++; const a = p[i - 1], b = p[i], t = (s - a[2]) / (b[2] - a[2]); return [mix(a[0], b[0], t), mix(a[1], b[1], t)]; }
  /** Writes x, the heading and z after so many metres into p1. */
  at = (s: number) => { const [x, z] = this.on(s), [a, b] = this.on(s - .3), [c, d] = this.on(s + .3); p1.set(x, Math.atan2(c - a, b - d), z); };
}

// ---------------------------------------------------------------- one jump, second by second

const RATE = 60;
/** Where the feet are in every sixtieth of a second after letting go: x, y, z, the heading of the way, how far the skis stand across it, and the speed. From the landing on, the snow itself tells y. */
interface Run { rows: Float32Array; many: number; /** Take-off, landing, first braking and standing still, in seconds after letting go. */ off: number; down: number; brake: number; still: number; /** How far it went, along the hill. */ far: number; /** The way off the hill. */ home: Trail }
const ROW = 6, row = new Float32Array(ROW);
function at(r: Run, u: number) {
  const f = clamp(u * RATE, 0, r.many - 1), i = Math.min(r.many - 2, Math.floor(f)), t = f - i;
  for (let c = 0; c < ROW; c++) row[c] = mix(r.rows[i * ROW + c], r.rows[(i + 1) * ROW + c], t);
  return row;
}

interface Hill {
  name: string; lat: number; lon: number; look: number; hs: number; k: number;
  /** Speed at the edge, metres a second. */ fast: number; /** How soon the air carries, in seconds, and how hard they push off, in metres a second. */ open: number; push: number; /** Seconds from one jump to the next. */ every: number; /** The first one begins that much later: the children jump in the pauses of the big hill. */ late: number;
  team: { dress: Dress; size: number; /** How far they jump, as a share of K. */ far: number }[];
  /** Whether this is the big hill: with a coach, and with a landing hill of its own. */ main: boolean;
  /** Where the braking begins and where everybody stands still, metres down the hill. */ calm: number; stop: number;
}
/** Around the small house beside the run-out (it has no name on the map) and behind it, where nobody sees them any more. Six metres and more from its walls, because the skis reach far ahead. */
const HOME: [number, number][] = [[40.483411, -106.838515], [40.483363, -106.838376], [40.483403, -106.838276], [40.483459, -106.838244]];
/** Seconds between the start of a cycle and letting go. The flag falls half a second before. */
const FLAG = 4, OFF = FLAG + .5;
/** When, before the start of their own cycle, they are on the stand, move on to the bar, and sit down. */
const THERE = -42, NEXT = -33, SEAT = -10;
/** How far the floor of the stand reaches ahead of the bar. */
const FRONT = .85;
/** What the wind takes from a body in flight, for each metre a second squared. */
const DRAG = .0055;
/** Where the rail of the HS100 runs beside the take-off, and how much closer it comes with every metre down the hill. */
const NEXT_RAIL = [12, .08] as const;
/** Over so many metres of height the snow of the knoll goes over into the slope. */
const SOFT = .8;
/** Kinds of ground for the shader, see worker/geom.ts. Plain gets snow like a street. The one of kerbs is the only one that stays without it, so it keeps the light that brighten() works out; LAMPLIT makes up for its grey. */
const PLAIN = 112 / 255, BARE = 176 / 255, LAMPLIT = 1.14;
/** How steep the landing hill is where they come down, and over how many metres it runs out into the slope. */
const STEEP = Math.tan(33.5 * rad), EASE = 20;

const p0 = vec(), p1 = vec(), qa = turn(), qb = turn();
/** The big hill holds the meshes for both: one skin, one body of wood, one lot of twigs and one cloud of snow. */
let chief: Show | null = null, guest: Show | null = null;

class Show {
  readonly group = new THREE.Group(); private runs: Run[] = []; private sizes: { round: number; k: number }[];
  // Only the big hill has these.
  readonly team?: Team; readonly puffs?: Puffs; private still: THREE.Mesh[] = []; private snowbank?: THREE.Mesh;
  private wood: Parts = []; private twigs: [number, number, number, number, number][] = [];
  private o?: THREE.Object3D; private frame: THREE.Matrix4 | null = null; private first = 0;
  /** The ground of the game, and the snow that lies there in winter. Both in metres above the foot of the take-off. */
  private bare: (x: number, z: number) => number = () => 0; private seen: number[] = []; private ready = false; private checked = -1; private laid = false; private free = false; private ridden = false;
  // The track, with the same numbers as in jump().
  private half: number; private len: number; private lift = 0; private knots: number[] = [];
  /** The landing hill along its middle, every half metre from the edge to the K point, and how fast the slope below it falls. */
  private ridge: number[] = []; private reach: number; private below = 0; private wax = 0; private lamps: THREE.Object3D | null = null;
  private deck = 0; private barZ: number; private sitZ: number; private come: Trail; private tower = 0;
  private eye = vec(); private zoom = 1.9; private filmed = false;

  constructor(readonly hill: Hill) {
    const { k, hs, team, main } = hill, half = this.half = hs > 50 ? 1.65 : 1.14, len = this.len = .89 * k, door = -half + .75; this.barZ = len - 1.9; this.sitZ = this.barZ - .5; this.reach = Math.round(.853 * k * 2) / 2;
    // From the back room of the start house around its corner and down to the stand.
    this.come = new Trail([[half - .5, len + 2.3], [door, len + 2.4], [door, len + 5.1], [-half - 2.2, len + 5.1], [-half - 2.95, len + 2.2], [-half - 2.95, len - 1.28]]);
    this.sizes = team.map(() => ({ round: NaN, k: 1 }));
    if (!main) { guest = this; this.first = BIG.team.length + 1; return; }
    chief = this;
    this.team = new Team([...team.map(({ dress, size }) => ({ dress, size })), { dress: COACH, size: 1.01, coach: true }, ...YOUNG.team.map(({ dress, size }) => ({ dress, size }))]); this.puffs = new Puffs(190);
    this.group.add(this.team.mesh, this.puffs.mesh);
    this.team.mesh.onBeforeRender = (_r, _s, camera) => { this.filmed = true; this.eye.setFromMatrixPosition(camera.matrixWorld); this.zoom = camera.projectionMatrix.elements[5]; this.puffs!.face(camera, this.group); };
  }

  // ---- the hill
  private curve(z: number) { const { len } = this, h = Math.max(1.3, this.hill.k * .036), t = Math.min(1, z / (len * .6)); return h + z * (.18 + .54 * t) - .54 * Math.min(z, len * .6) * .5 * t; }
  /** The top of the track. It is laid in 18 straight pieces, and beyond the edge it goes on as air. */
  private track(z: number) { const f = clamp(z / this.len * 18, 0, 17.999), i = Math.floor(f); return z < 0 ? this.knots[0] + z * (this.knots[1] - this.knots[0]) * 18 / this.len : mix(this.knots[i], this.knots[i + 1], f - i) + .02; }
  /** Half the width between the rails beside the landing hill. Where the slope of the map takes over again, the ones of jump() go on. */
  private wide(z: number) { const own = this.half + .9 - .034 * z, far = this.half + 1 + Math.min(this.hill.k, -1.12 * z) * .066; return z >= 0 ? this.half + .9 : this.ridge.length ? mix(own, far, smooth(-.62 * this.reach, -this.reach, z)) : far; }
  /** The snow of the landing hill, without the ground below it. */
  private bank(x: number, z: number) {
    const { ridge, reach } = this, u = -z, f = clamp(u, 0, reach) * 2, i = Math.min(ridge.length - 2, Math.floor(f)); let y = mix(ridge[i], ridge[i + 1], f - i);
    if (u < 0) y -= u * .1; // under the edge of the track it lies almost level
    if (u > reach) { const d = u - reach, e = Math.min(d, EASE); y -= STEEP * e - (STEEP - this.below) * e * e / (2 * EASE) + (d - e) * (this.below + .5); }
    const w = this.wide(z), out = Math.abs(x) - w; if (out <= 0) return y;
    // On the right the rail of the next hill comes closer and closer. The bank ends before it.
    const rail = NEXT_RAIL[0] - NEXT_RAIL[1] * Math.max(0, u), steep = x > 0 ? Math.max(1.05, (y + SOFT - this.bare(rail, z)) / Math.max(1, rail - w - .9)) : 1.05;
    return y - steep * (out < 1.8 ? out * out / 3.6 : out - .9);
  }
  /** The snow at any place. */
  private land = (x: number, z: number) => {
    const y = this.bare(x, z); if (!this.ridge.length || z > 16 || z < -this.reach - 28 || Math.abs(x) > 15) return y;
    const over = this.bank(x, z) - y; return over < -SOFT ? y : over > SOFT ? y + over : y + (over + SOFT) ** 2 / (4 * SOFT);
  };

  fit(o: THREE.Object3D, land: (x: number, z: number) => number | null) {
    const c = Math.cos(this.hill.look * rad), s = Math.sin(this.hill.look * rad); this.o = o;
    this.bare = (x, z) => (land(o.position.x + c * x - s * z, o.position.z + s * x + c * z) ?? o.position.y) - o.position.y;
    const seen = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => this.bare((i % 3 - 1) * 6, this.len - i * (this.len - this.hill.stop) / 11));
    if (this.ready && seen.every((v, i) => Math.abs(v - this.seen[i]) < .002)) return;
    this.seen = seen; this.checked = -1;
    if (!this.ready) {
      // jump() builds its track once, so this one keeps its first measure too.
      for (let i = 1; i <= 18; i++) { const z = i * this.len / 18; this.lift = Math.max(this.lift, this.bare(0, z) - this.curve(z) + .65); }
      this.knots = Array.from({ length: 19 }, (_, i) => this.curve(i * this.len / 18) + this.lift);
    }
    if (this.hill.main) this.heap();
    this.runs = this.hill.team.map((w) => this.run(w.far, w.size));
    this.furnish(); this.ready = true; if (this.hill.main || this.free) chief?.gather();
  }

  /** Below the edge of a real jump lies a knoll of earth and snow that follows the flight two to four metres below it, and is steep where they land. The map knows only the slope, so the knoll is laid on here, from the edge to a little beyond the K point. */
  private heap() {
    const { reach } = this, { fast } = this.hill, edge = this.track(0), foot = this.bare(0, -reach) + 2.2; this.ridge = [];
    this.below = clamp((this.bare(0, -reach - 10) - this.bare(0, -reach - 24)) / 14, .1, STEEP - .05);
    // The flight that ends at the K point.
    const line: number[] = [], fly = (carry: number, note: boolean) => { let end = 0, z0 = 0, y0 = edge; this.air(carry, 0, edge, fast, (z, y) => { if (note) for (let u = line.length / 2; u <= -z && u <= reach; u += .5) line.push(mix(y0, y, (u + z0) / (z0 - z))); if (z < -reach) { end = mix(y0, y, (reach + z0) / (z0 - z)); return true; } z0 = z; y0 = y; return false; }); return end; };
    let lo = 0, hi = .03; for (let i = 0; i < 14; i++) { const l = (lo + hi) / 2; if (fly(l, false) < foot) lo = l; else hi = l; }
    line.push(edge); fly(lo, true); while (line.length < reach * 2 + 1) line.push(foot);
    // How far below: as high as the edge of the table, then a little more, then nothing.
    const high = .9 + .021 * this.hill.k, end = Math.max(.06, (line.at(-3)! - line.at(-1)!) - STEEP) * reach;
    this.ridge = line.map((y, i) => { const t = i / 2 / reach, a = 1 - t; return y - (high * (1 + 2 * t) * a * a + .075 * reach * t * a * a + end * t * t * a); });

    const pos: number[] = [], nor: number[] = [], grid: number[] = [], index: number[] = [], sunk: boolean[] = [], ACROSS = [0, .5, 1, .12, .27, .45, .64, .83, 1], wide = 17; let n = 0;
    const fill = (x: number, z: number) => this.land(x, z) - this.bare(x, z);
    for (let z = 13; z > -reach - 25; z -= 2.1, n++) {
      // Each row reaches exactly to where the snow of the knoll runs out, so its foot is a clean line.
      const w = this.wide(z), ends = [-1, 1].map((s) => { let a = w; while (a < 15 && fill(s * a, z) > 0) a += .5; let b = Math.max(w + .3, a); a = b - .5; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (fill(s * m, z) > 0) a = m; else b = m; } return b - w; });
      for (let j = -8; j < 9; j++) {
        const a = Math.abs(j), x = Math.sign(j) * (a < 3 ? w * ACROSS[a] : w + ACROSS[a] * ends[j > 0 ? 1 : 0]), y = this.land(x, z), none = y - this.bare(x, z) < 1e-6, e = .3;
        const v = vec(this.land(x - e, z) - this.land(x + e, z), 2 * e, this.land(x, z - e) - this.land(x, z + e)).normalize(), i = pos.length / 3;
        pos.push(x, y - (none ? .06 : 0), z); nor.push(v.x, v.y, v.z); grid.push(.5, .5); sunk.push(none);
        if (n && j > -8 && !(sunk[i] && sunk[i - 1] && sunk[i - wide] && sunk[i - wide - 1])) index.push(i - 1, i - wide - 1, i, i, i - wide - 1, i - wide);
      }
    }
    const g = new THREE.BufferGeometry(), many = pos.length / 3, tint = new THREE.Float32BufferAttribute(new Float32Array(many * 4), 4);
    for (const [name, v, k] of [['position', pos, 3], ['normal', nor, 3], ['grid', grid, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(v, k));
    g.setAttribute('tint', tint); g.setIndex(index); this.shone = -1;
    if (this.snowbank) { this.snowbank.geometry.dispose(); this.snowbank.geometry = g; return; }
    // The same snow as on the ground around it, from the same shader.
    const m = surface(0); frost(m, 'ground'); m.userData.frosted = true;
    this.snowbank = new THREE.Mesh(g, m); this.snowbank.castShadow = this.snowbank.receiveShadow = true; this.group.add(this.snowbank);
    // Right after the layer of light of night-skiing.ts, which lies on the ground of the map and would shine through wherever this snow is thin.
    this.snowbank.renderOrder = 8.6;
  }
  /** How much of the floodlights of night-skiing.ts falls on a place, from 0 to 1. They work that out bit by bit in the first pictures. */
  private lamplight(x: number, z: number) { const l = this.lamps!, { x: X, z: Z } = this.o!.position, c = Math.cos(this.hill.look * rad), s = Math.sin(this.hill.look * rad); return (l.userData.lit as (x: number, z: number) => number)(X + c * x - s * z - l.position.x, Z + s * x + c * z - l.position.z); }
  /** Colours the knoll. By day it is snow like all around. The floodlights light the ground of the map below it, so by night each corner gets as many times brighter as the ground there, and what leans away from the lamps a little less. */
  private shone = -1;
  private brighten(on: number) {
    if (Math.abs(on - this.shone) < .02 && (on > 0) === (this.shone > 0)) return; this.shone = on;
    const { tint, position, normal } = this.snowbank!.geometry.attributes, power = on && 26 * (this.lamps!.userData.on as number);
    for (let i = 0; i < tint.count; i++) {
      if (!on) { tint.setXYZW(i, .859, .906, .969, PLAIN); continue; }
      const lit = power * this.lamplight(position.getX(i), position.getZ(i)) * (.3 + .81 * normal.getY(i)) * (.95 + .1 * hash(i, 41));
      tint.setXYZW(i, ...([[.72, 1.3], [.8, 1.05], [.93, .74]].map(([white, lamp]) => (LAMPLIT * white * (1 + lamp * lit)) ** (1 / 2.2)) as P3), BARE);
    }
    tint.needsUpdate = true;
  }

  /** What stands there all winter: the bar, the stand beside it, the room behind it, rails, the coach's stand, and where the fir twigs are. */
  private furnish() {
    const p: Parts = this.wood = [], wood = 0x7b5a3e, pale = 0x9b7a55, dark = 0x694334, iron = 0x283641, { half, len, barZ, hill } = this, b0 = this.track(barZ), block = (c: number, ...a: Parameters<typeof box>) => { p.push(dye(box(...a), c)); };
    // A stand of planks on the left of the bar. Behind it the slope comes up to its floor.
    const x0 = -half - 3.6, x1 = -half - .3, z0 = barZ - FRONT, z1 = barZ + 1.35;
    let high = -Infinity; for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [z0, (z0 + z1) / 2, z1]) high = Math.max(high, this.land(x, z));
    this.deck = Math.max(b0 + .1, high + .12);
    for (let i = 0; i < 5; i++) { const w = (x1 - x0) / 5; block(i % 2 ? wood : pale, w - .03, .09, z1 - z0, x0 + (i + .5) * w, this.deck - .045, (z0 + z1) / 2); }
    for (const x of [x0 + .1, x1 - .1]) {
      block(wood, .14, .2, z1 - z0, x, this.deck - .19, (z0 + z1) / 2);
      for (const z of [z0 + .1, z1 - .1]) { const foot = this.land(x, z) - .5; block(wood, .15, this.deck - .1 - foot, .15, x, (this.deck - .1 + foot) / 2, z); }
    }
    for (const z of [z0 + .06, z1 - .06]) block(wood, .09, 1.05, .09, x0 + .05, this.deck + .52, z);
    for (const y of [.55, 1.02]) { block(wood, .06, .1, z1 - z0, x0 + .05, this.deck + y, (z0 + z1) / 2); block(wood, 1.3, .1, .06, x0 + .65, this.deck + y, z0 + .06); }
    block(wood, .09, 1.05, .09, x0 + 1.3, this.deck + .52, z0 + .06);
    for (const n of [0, 1]) { const y = this.deck - .27 * (n + 1); block(n ? wood : pale, 1.5, .08, .4, x0 + 1.05, y - .04, z1 + .2 + n * .4); const u = z1 + .2 + n * .4, foot = Math.min(this.land(x0 + .4, u), this.land(x0 + 1.7, u)) - .3; if (foot < y - .1) block(wood, 1.3, y - .08 - foot, .3, x0 + 1.05, (y - .08 + foot) / 2, u); }
    // The bar lies on both sides of the track and reaches out over the stand.
    block(pale, half * 2 + 2.6, .09, .13, -1.1, b0 + BAR, barZ);
    // The start house is open in front and behind. Two walls make a room of its back, with a door to the slope: there they come from.
    const top = this.track(len) - .02, tall = 2.55, side = half + .66, edge = -half + .15, wall = (a: number, b: number, z: number) => block(dark, b - a, tall, .09, (a + b) / 2, top + .02 + tall / 2, z);
    wall(-side, side, len + 1); wall(edge + 1.2, side, len + 3.7); wall(-side, edge, len + 3.7);
    // Boards close the front of the table.
    const face = this.track(0) - .24, low = this.land(0, 0) - .3, boards = Math.max(1, Math.round((face - low) / .55)); for (let i = 0; i < boards; i++) { const h = (face - low) / boards; block(i % 2 ? dark : wood, half * 2 + .1, h - .02, .1, 0, low + (i + .5) * h, .02); }
    if (hill.main) {
      const [x, z] = COACH_AT, w = 1.7, y = this.tower = Math.max(this.land(0, z) + .15, this.land(x + w / 2, z) + .3);
      for (const i of [-1, 0, 1]) block(i ? wood : pale, w / 3 - .02, .08, w, x + i * w / 3, y - .04, z);
      for (const u of [-1, 1]) for (const v of [-1, 1]) { const a = x + u * (w / 2 - .06), b = z + v * (w / 2 - .06), foot = this.land(a, b) - .5; block(wood, .12, y + 1.05 - foot, .12, a, (y + 1.05 + foot) / 2, b); }
      for (const h of [.55, 1.02]) { block(wood, .06, .1, w, x - w / 2 + .06, y + h, z); for (const v of [-1, 1]) block(wood, w, .1, .06, x, y + h, z + v * (w / 2 - .06)); }
      p.push(dye(bar([x - w / 2 + .06, this.land(x - w / 2, z + w / 2) - .1, z + w / 2], [x + w / 2 - .06, y - .1, z + w / 2], .045, .045, 4), wood));
      // The rails of jump() lie under the knoll. These stand on it, look the same, and end where those come out of the snow.
      for (const s of [-1, 1]) {
        let last: P3 | null = null;
        for (let j = 0, z = -.4; j < 40; j++, z -= 2.6) { const x = s * this.wide(z), buried = this.land(x, z) - this.bare(x, z) > .3, a: P3 = [x, this.land(x, z) + .38, z]; if (last) p.push(dye(bar(last, a, .14, .14, 4), iron)); if (!(j % 3)) block(iron, .14, 1.26, .14, x, a[1] - .35, z); if (!buried) break; last = a; }
      }
    }
    // Fir twigs, as on every hill: without them nobody in the air can tell how far down the snow is.
    this.twigs = []; let far = 0, n = 0; const line = hill.k * 1.1, gap = hill.main ? 4.4 : 3.6;
    for (let z = 0, y = this.land(0, 0); far < line; z -= .3) {
      const h = this.land(0, z - .3); far += Math.hypot(.3, y - h); y = h;
      if (far < line * .36 + n * gap) continue;
      n++;
      for (const side of [-1, 1]) { const x = side * (this.wide(z) - (hill.main ? 1.35 : .8)), u = z + (hash(n, side) - .5) * .8; this.twigs.push([x, this.land(x, u) - .05, u, .52 + .24 * hash(n, 5 + side), hash(n, 9 + side)]); }
    }
  }
  /** Makes one mesh of the wood of both hills, and one of the twigs. */
  private gather() {
    if (!this.ready && !this.wood.length) return;
    for (const m of this.still) { m.removeFromParent(); (m.material as THREE.Material).dispose(); m.geometry.dispose(); }
    const all: Show[] = [this], g = guest; if (g?.free && g.o && this.o) { const m = (o: THREE.Object3D) => new THREE.Matrix4().compose(o.position, o.quaternion, size.set(1, 1, 1)); g.frame = m(this.o).invert().multiply(m(g.o)); all.push(g); }
    const wood = made(all.flatMap((s) => s.frame ? s.wood.map((p) => p.clone().applyMatrix4(s.frame!)) : s.wood), 'wood'); frost(wood.material as THREE.Material);
    const at = all.flatMap((s) => s.twigs.map((t): [Vec, number, number] => { const v = vec(t[0], t[1], t[2]); return [s.frame ? v.applyMatrix4(s.frame) : v, t[3], t[4]]; })), tree = new THREE.InstancedMesh(sprig(), needles(), at.length), m = new THREE.Matrix4();
    // Tops cut from small firs, stuck into the snow a little askew.
    at.forEach(([v, tall, h], i) => { tree.setMatrixAt(i, m.compose(v, qb.setFromAxisAngle(p1.set(Math.sin(h * 40), 0, Math.cos(h * 40)), .2 * h).multiply(q0.setFromAxisAngle(Y, h * 6.3)), size.set(tall, tall, tall))); });
    frost(tree.material as THREE.Material, 'fir'); tree.castShadow = true; tree.userData.ownMap = tree.userData.needles = true;
    this.still = [wood, tree]; for (const q of this.still) (q.material as THREE.Material).userData.frosted = true; this.group.add(...this.still);
  }

  /** Looks around: whether it is winter, whether the track is there, and whether the landing hill is free. */
  see(world: World, x: number, z: number) {
    const { o } = this, here = !!o && world.region.snow > 0 && Math.hypot(x, z) < 3000; if (!here || !this.ready) { this.group.visible = false; return; }
    if (!this.laid) { this.laid = !!o.parent?.children.some((c) => c !== o && c.children.length > 0 && Math.abs(c.position.x - o.position.x) < .3 && Math.abs(c.position.z - o.position.z) < .3); this.checked = -1; }
    if (this.checked !== world.version) { this.checked = world.version; const free = this.laid && !this.blocked(world); if (free !== this.free) { this.free = free; if (!this.hill.main) { this.hill.team.forEach((_, i) => chief?.team!.hide(this.first + i)); this.frame = null; chief?.gather(); } } }
    if (!this.filmed) this.eye.set(o.position.x + x, o.position.y, o.position.z + z);
    this.group.visible = this.free; if (this.hill.main && !this.lamps?.parent) this.lamps = o.parent?.children.find((c) => c.userData.lit) ?? null;
    if (this.hill.main && !this.ridden) {
      // One rides over the knoll and not through it.
      this.ridden = true; const c = Math.cos(this.hill.look * rad), s = Math.sin(this.hill.look * rad);
      world.walkways.push((a, b, ground, height) => {
        const u = a - o.position.x, v = b - o.position.z, x = c * u + s * v, z = c * v - s * u; if (Math.abs(x) > 15 || z > 16 || z < -this.reach - 28 || !this.group.visible) return undefined;
        const y = o.position.y + this.land(x, z); return y > ground + .02 && height > y - 1.6 ? y : undefined;
      });
    }
  }
  /** Nobody jumps where a tree or a house of the map stands in the way. */
  private blocked(world: World) {
    const { x: X, z: Z } = this.o!.position, c = Math.cos(this.hill.look * rad), s = Math.sin(this.hill.look * rad);
    const near = (a: number, b: number, r: number) => {
      const u = a - X, v = b - Z, x = c * u + s * v, z = c * v - s * u; if (z > 3 || z < this.hill.stop - 6 || Math.abs(x) > 25) return false;
      return this.runs.some((run) => { for (let i = Math.floor(run.off * RATE); i < run.many; i += 6) if (Math.hypot(run.rows[i * ROW] - x, run.rows[i * ROW + 2] - z) < 2.3 + r) return true; return false; });
    };
    for (const { data: d } of world.tiles.values()) {
      if (d.lod || X < d.x - 200 || Z < d.z - 200 || X > d.x + d.size + 200 || Z > d.z + d.size + 200) continue;
      for (let i = 0; i < d.posts.length; i += 4) if (near(d.posts[i], d.posts[i + 1], d.posts[i + 2])) return true;
      for (let i = 0; i < d.firm; i += 4) { const [a, b, e, f] = d.solid.subarray(i, i + 4), n = Math.ceil(Math.hypot(e - a, f - b)); for (let j = 0; j <= n; j++) if (near(mix(a, e, j / n), mix(b, f, j / n), 0)) return true; }
    }
    return false;
  }

  // ---- the way of one jump
  /** Through the air from a place on. carry: how much the air lifts this body once it lies in it. each is told every place and says when it is over. */
  private air(carry: number, z: number, y: number, v: number, each: (z: number, y: number, v: number) => boolean) {
    const { open, push } = this.hill, a = Math.atan(this.track(1) - this.track(.02)); let ahead = v * Math.cos(a), up = -v * Math.sin(a);
    for (let t = 0; t < 8; t += 1 / RATE) {
      const w = Math.hypot(ahead, up), l = carry * smooth(.1, open, t), da = (-l * up - DRAG * ahead) * w, du = (l * ahead - DRAG * up) * w - G + (t < .24 ? push / .24 : 0);
      ahead += da / RATE; up += du / RATE; z -= ahead / RATE; y += up / RATE;
      if (each(z, y, w)) return;
    }
  }
  private run(far: number, k: number): Run {
    const { fast, calm, stop, lat, lon } = this.hill, rows: number[] = [], dt = 1 / RATE, put = (x: number, y: number, z: number, yaw: number, across: number, v: number) => rows.push(x, y, z, yaw, across, v);
    // In-run: down the track, with just as much wind and wax as it takes to be right at the edge.
    const ride = (drag: number, note: boolean) => {
      let z = this.sitZ, v = .4, t = 0; const n = note ? 1 : 2;
      for (; z > 0 && t < 20; t += dt / n) {
        if (note) { this.on(z, k); put(0, p0.y, z, 0, 0, v); }
        const m = (this.track(z + .3) - this.track(z - .3)) / .6, c = 1 / Math.hypot(1, m);
        v = Math.max(.3, v + (G * m * c - .03 * G * c - drag * v * v) * dt / n); z -= v * c * dt / n;
      }
      return v;
    };
    let lo = 0, hi = .05; if (!this.wax) { for (let i = 0; i < 14; i++) { const d = (lo + hi) / 2; if (ride(d, false) > fast) lo = d; else hi = d; } this.wax = lo; }
    const v0 = ride(this.wax, true), off = rows.length / ROW / RATE, z0 = rows[rows.length - ROW + 2], y0 = rows[rows.length - ROW + 1];
    // Flight: it begins along the track, so without a kink, and the air carries just as much as it takes for this distance.
    const hop = (carry: number, note: boolean) => {
      let along = 0, h = this.land(0, 0), zz = z0;
      this.air(carry, z0, y0, v0, (z, y, v) => { const next = this.land(0, z); along += Math.hypot(zz - z, z < 0 ? next - h : 0); h = next; zz = z; if (note) put(0, y, z, 0, 0, v); return y <= next; });
      return along;
    };
    lo = 0; hi = .06; for (let i = 0; i < 14; i++) { const a = (lo + hi) / 2; if (hop(a, false) < far * this.hill.k) lo = a; else hi = a; }
    const reached = hop(lo, true), landed = rows.length / ROW / RATE;
    // Run-out: straight on, then a long turn to the right with the skis more and more across.
    let z = rows[rows.length - ROW + 2], x = 0, v = rows[rows.length - 1] * .97, brake = 0, whole = 0, rest = 0, b = 0;
    for (let t = 0; t < 30 && v > .05; t += dt) {
      const slope = (this.land(x, z + .7) - this.land(x, z - .7)) / 1.4, c = 1 / Math.hypot(1, slope);
      if (!brake && z < calm) { brake = rows.length / ROW / RATE; whole = rest = (calm - stop) * 1.07; b = v * v / (2 * rest); }
      const done = brake ? 1 - rest / whole : 0, yaw = 52 * rad * smooth(.1, 1, done), across = 50 * rad * smooth(0, .22, done);
      if (brake) { v = Math.max(0, v - b * dt); rest -= v * dt; } else v += (G * slope * c - .04 * G - .0052 * v * v) * dt;
      x += v * c * Math.sin(yaw) * dt; z -= v * c * Math.cos(yaw) * dt; put(x, this.land(x, z), z, yaw, across, v);
    }
    const many = rows.length / ROW, c = Math.cos(this.hill.look * rad), s = Math.sin(this.hill.look * rad), here = originAt(lat, lon);
    return { rows: Float32Array.from(rows), many, off, down: landed, brake, still: (many - 1) / RATE, far: reached, home: new Trail([[x, z], ...HOME.map((h): [number, number] => { const [e, u] = toLocal(here, h[0], h[1]); return [c * e + s * u, c * u - s * e]; })]) };
  }
  /** What one walks on up there: the snow, two steps, the planks, and the floor of the start house. */
  private boards(x: number, z: number) {
    const e = z - this.barZ - 1.35, h = this.land(x, z) + .01; if (z > this.len - .04 && z < this.len + 3.96 && Math.abs(x) < this.half + .66) return this.track(this.len) + .034;
    return e <= 0 ? this.deck + .004 : e < .8 && x < -this.half ? Math.max(h, this.deck - .27 * Math.ceil(e / .4) + .004) : h;
  }
  /** Lays skis of size k on the track at z. Writes the place into p0 and how they lie into qa. */
  private on(z: number, k: number) {
    const a = z - TIP * .8 * k, b = z + TAIL * .8 * k, ya = this.track(a), m = (this.track(b) - ya) / (b - a); let y = ya + (z - a) * m, more = 0;
    for (let i = -8; i <= 6; i++) { const u = z + i * .17 * k; if (u > -.02) more = Math.max(more, this.track(u) - (y + (u - z) * m)); }
    y += more + .008; p0.set(0, y, z); facing(qa, 0, -Math.atan(m)); return m;
  }
  /** The same on the snow, anywhere and in any direction. */
  private lie(x: number, z: number, yaw: number, k: number) {
    const fx = Math.sin(yaw), fz = -Math.cos(yaw), a = 1.1 * k, w = .3, ya = this.land(x + fx * a, z + fz * a), yb = this.land(x - fx * a, z - fz * a), yr = this.land(x - fz * w, z + fx * w), yl = this.land(x + fz * w, z - fx * w), m = (ya - yb) / (2 * a), n = (yr - yl) / (2 * w);
    let y = (ya + yb) / 2, more = 0;
    for (const i of [-1.07, -.5, 0, .5, 1.1, 1.42]) for (const j of [-.22, .22]) { const f = i * k, r = j * k; more = Math.max(more, this.land(x + fx * f - fz * r, z + fz * f + fx * r) - (y + f * m + r * n)); }
    y += more + .012; p0.set(x, y, z); facing(qa, yaw, Math.atan(m), -Math.atan(n)); return y;
  }

  // ---- everybody, at one moment
  /** Whoever is drawn too large because they are far away gets skis up to twice as wide on top of that. A ski is 11 cm wide: at 150 m that is less than half a point of the picture, and the V would be gone. */
  private put(i: number, at: Vec, q: Turn, k: number, stands = false, hold?: Hold) { broad = 1 + clamp((k / (this.hill.team[i]?.size ?? k) - 1) * 3, 0, 1); chief!.team!.put(this.first + i, at, q, k, stands, hold, this.frame); }
  private hide(i: number) { chief!.team!.hide(this.first + i); }
  private pace(k: number) { return 1.15 * (.35 + .65 * k); }
  /** When somebody of this size sets out for the next jump. */
  private leave(k: number) { return THERE - this.come.long / this.pace(k); }
  play(time: number, night: number) {
    const c = chief; if (!this.ready || !c?.ready || (!this.hill.main && !this.frame)) return;
    const { team, every } = this.hill, round = team.length * every; let spray = false;
    team.forEach((w, i) => { const f = (time - i * every) / round; let t = (f - Math.floor(f)) * round; if (t > round + this.leave(w.size) - 1) t -= round; if (this.jumper(i, t, w.size, this.runs[i], time + i * 7.3, Math.floor(f))) spray = true; });
    if (!spray) c.puffs!.off(this);
    if (!this.hill.main) return;
    // Its place never changes, but the picture has to learn once that this skin moves by itself.
    const m = this.team!.mesh; if (!(m.material as THREE.Material).defines?.MOVES) m.position.y = m.position.y ? 0 : 1e-4;
    this.coach(team.length, ((time % every) + every) % every, this.runs[((Math.floor(time / every) % team.length) + team.length) % team.length]);
    const l = this.lamps, on = l?.parent && l.children.some((m) => m.userData.light === 1 && m.visible) ? l.userData.on as number * this.lamplight(0, -20) : 0; this.brighten(on > .02 ? on : 0);
    this.puffs!.light(night, on); flood(m, night, 0xffffff, .3);
  }
  /** From far away they are drawn larger, so that one still sees somebody fly: from the town whoever is less than three points of the picture is wiped away when the frames are gathered. Everybody gets a size when they let go, and keeps it until they stand: nobody shrinks while one comes closer. */
  private grown(i: number, round: number) {
    const s = this.sizes[i]; if (film.trueSize) return 1;
    if (s.round !== round) { s.round = round; const c = chief!, far = this.group.localToWorld(p1.set(0, this.knots[0], 0)).distanceTo(c.eye) * 1.92 / c.zoom; s.k = 1 + .35 * smooth(40, 110, far) + 2.05 * smooth(300, 620, far); }
    return s.k;
  }

  /** Walks: both boots, one after the other, on whatever the ground is. s: metres so far, x and z: the way at any of them. */
  private walk(s: number, k: number, way: (s: number) => void) {
    const step = .68 * k, n = Math.floor(s / step), f = s / step - n;
    for (const swing of [false, true]) {
      const b = boots[(n + (swing ? 1 : 0)) % 2 ? 1 : 0], e = swing ? mix(n - .5, n + 1.5, smooth(.06, .94, f)) : n + .5, side = ((n + (swing ? 1 : 0)) % 2 ? 1 : -1) * .085 * k;
      way(e * step); const yaw = p1.y, x = p1.x + Math.cos(yaw) * side + Math.sin(yaw) * .1 * k, z = p1.z + Math.sin(yaw) * side - Math.cos(yaw) * .1 * k;
      const fx = Math.sin(yaw) * k, fz = -Math.cos(yaw) * k, open = ground(x, z) - this.land(x, z) < .02, steep = open ? (this.land(x + fx * .1, z + fz * .1) - this.land(x - fx * .2, z - fz * .2)) / (.3 * k) : 0, h = open ? ground(x, z) : Math.max(ground(x, z), ground(x + fx * .05, z + fz * .05), ground(x - fx * .2, z - fz * .2));
      const lift = swing ? Math.sin(Math.PI * f) : 0, tilt = swing ? mix(-24, 16, smooth(.1, .85, f)) * lift : -14 * smooth(.72, 1, f) + 12 * (1 - smooth(0, .16, f));
      b.at.set(x, h + .012 + .1 * k * lift, z); facing(b.turn, yaw, tilt * rad + Math.atan(steep));
      if (tilt > 0) b.at.y += Math.sin(tilt * rad) * .25 * k; // on the heel
    }
    now.r -= .022 * Math.abs(Math.cos(Math.PI * f)); now.armL += 17 * Math.cos(Math.PI * (s / step)); now.yaw += 4 * Math.cos(Math.PI * (s / step)); now.roll += 1.6 * Math.sin(Math.PI * (s / step));
  }
  private planks = (x: number, z: number) => this.boards(x, z);
  /** Both boots side by side. y: the floor, or the snow at each of them. */
  private stands(x: number, z: number, yaw: number, k: number, y?: number, wide = .12) {
    for (const s of [0, 1]) { const r = (s ? wide : -wide) * k, b = boots[s], u = x + Math.cos(yaw) * r, v = z + Math.sin(yaw) * r; const fx = Math.sin(yaw) * .15 * k, fz = -Math.cos(yaw) * .15 * k, a = y ?? this.land(u + fx, v + fz), c = y ?? this.land(u - fx, v - fz); b.at.set(u, y ?? (a + c) / 2 + .016, v); facing(b.turn, yaw, Math.atan((a - c) / (.3 * k))); }
  }

  /** Returns whether snow is flying. */
  private jumper(i: number, t: number, k: number, r: Run, life: number, round: number): boolean {
    const u = t - OFF;
    if (u >= r.still) { this.leaves(i, u - r.still, k, r, life, round); return this.snow(r, u, k); }
    if (u < 0) { this.waits(i, t, k, life); return false; }
    // Down the in-run.
    const [x, y, z, yaw, across, v] = at(r, u), S = (from: number, to: number) => smooth(from, to, u), usual = k;
    k *= mix(1, this.grown(i, round), S(0, 1.5));
    this.seated(z, k); now.back += 12; now.neck -= 10; go(POSE.crouch, S(0, .95));
    if (u < r.down) now.r += .005 * Math.sin(u * 31) * S(1, 3) * (1 - S(r.off - .2, r.off));
    let fly = false;
    if (z > .05) this.on(z, k);
    else if (u < r.down) {
      // In the air. The tails have to clear the edge before the tips may come up.
      fly = true; const t0 = u - r.off, slope = -Math.atan((this.land(0, z + 1) - this.land(0, z - 1)) / 2), first = -Math.atan(this.track(1) - this.track(0)), clear = 1.15 * k / this.hill.fast;
      const tilt = mix(mix(first, mix(12, -9, smooth(.5, r.down - r.off, t0)) * rad, smooth(clear, clear + .55, t0)), slope, S(r.down - .5, r.down - .02));
      p0.set(0, y, z); facing(qa, .012 * Math.sin(u * 2.3 + i), tilt, .02 * Math.sin(u * 3.1 + i * 2));
      const low = this.under(z, tilt, k); if (low > 0) p0.y += low;
    } else { this.lie(x, z, yaw + across, k); }
    go(POSE.spring, S(r.off - .2, r.off + .1)); go(POSE.fly, S(r.off + .1, r.off + .72));
    if (fly) {
      const calm = S(r.off + .5, r.off + 1) * (1 - S(r.down - .6, r.down - .3)), n = i * 1.7;
      now.vee += 1.3 * Math.sin(u * 4.1 + n) * calm; now.armL += 5 * Math.sin(u * 5.3 + n) * calm; now.armR += 5 * Math.sin(u * 4.7 + n * 2) * calm; now.outL += 3 * Math.sin(u * 6.1) * calm; now.outR += 3 * Math.sin(u * 5.7 + 1) * calm; now.edge += 3 * Math.sin(u * 3.7 + n) * calm; now.lean += 1.5 * Math.sin(u * 2.9 + n) * calm;
    }
    go(POSE.reach, S(r.down - .52, r.down - .08)); go(POSE.land, S(r.down - .05, r.down + .2)); go(POSE.hold, S(r.down + .28, r.down + .95)); go(POSE.glide, S(r.down + 1.15, r.down + 1.9));
    go(POSE.brake, S(r.brake - .1, r.brake + .55)); if (u > r.brake) { now.r += .02 * Math.sin(u * 23) * Math.min(1, v / 9); go(POSE.stand, smooth(3.2, 0, v) * .8); now.eyes -= 26 * S(r.brake, r.brake + .6); }
    // The skis stop at the snow at once, the body a moment later: that is what the knees are for.
    if (u > r.down) now.r -= 3.2 * (u - r.down) * Math.exp((r.down - u) / .09);
    this.put(i, p0, qa, k);
    return this.snow(r, u, usual);
  }
  /** How far the skis would be in the snow or in the track here, on their way through the air. */
  private under(z: number, tilt: number, k: number) {
    let low = -1; for (let f = -1.4; f <= 1.1; f += .25) { const at = z + f * k; low = Math.max(low, (at > 0 ? this.track(at) + .018 : this.land(0, at) + .006) - (p0.y - f * k * Math.sin(tilt))); }
    return low;
  }

  /** On the bar. Hips stay on it, wherever the feet are. */
  private seated(z: number, k: number, x = 0) {
    if (x === 0) this.on(z, k);
    const tilt = Math.asin(p1.set(0, 0, -1).applyQuaternion(qa).y);
    p1.set(x, this.track(this.barZ) + BAR + .045 + .1 * k, this.barZ + .02).sub(p0).applyQuaternion(qb.copy(qa).invert()).divideScalar(k);
    // From the ankles to the hips, as seen from the skis.
    const du = p1.y - THICK - .1, df = -p1.z + .17;
    take(POSE.sit); now.r = Math.min(.86, Math.hypot(du, df)); now.a = Math.atan2(df, du) / rad; now.lean = 9 + tilt / rad; now.neck = -2;
  }

  /** On the stand: comes out of the start house, waits, moves up, takes a seat and slides along the bar to the middle. */
  private waits(i: number, t: number, k: number, life: number) {
    const { deck, half, barZ, sitZ, come } = this, xq = -half - 1.45, zq = barZ - .5, x3 = -half - 2.95, z3 = barZ + .62, idle = Math.sin(life * .7), glance = 24 * smooth(.2, .8, Math.sin(life * .41)) - 18 * smooth(.3, .9, Math.sin(life * .29 + 2));
    ground = this.planks; const rest = (x: number, z: number, y: number) => {
      take(POSE.wait); now.roll = 1.6 * idle; now.eyes = glance; now.neck = 5 * Math.sin(life * .53); heading = .12 * Math.sin(life * .19 + i); floor = y; held = 1;
      this.stands(x, z, heading, k, y, .13); p0.set(x, y, z); this.put(i, p0, UPRIGHT, k, true, beside);
    };
    if (t < this.leave(k)) return this.hide(i);
    if (t < THERE) {
      // The skis stay upright in the hand: out of the door, around the corner of the start house, down to the stand.
      const pace = this.pace(k), s = (t - this.leave(k)) * pace, h = (d: number) => { come.at(s + d); return ground(p1.x, p1.z); };
      take(POSE.wait); now.r = .81; this.walk(s, k, come.at); const y = (h(-.35) + 2 * h(0) + h(.35)) / 4; come.at(s); heading = p1.y; floor = Math.max(y, h(-.2), h(0), h(.25), h(.5)) + .05; come.at(s); held = 1; p0.set(p1.x, y, p1.z);
      this.put(i, p0, facing(qb, heading), k, true, beside); return;
    }
    if (t < NEXT) return rest(x3, z3, ground(x3, z3));
    if (t < NEXT + 3.2) {
      const L = 3.2 * .82, way = (s: number) => { // around the end of the bar
        const e = clamp(s / L, 0, 1), q = smooth(.35, .85, e); p1.set(mix(x3 - .1 * Math.sin(Math.PI * e), xq, q), 1.1 * Math.sin(Math.PI * smooth(.2, 1, e)), mix(z3, zq, smooth(0, .7, e))); };
      take(POSE.wait); now.r = .81; const s = (t - NEXT) * .82; this.walk(s, k, way); way(s); heading = p1.y * .6; floor = deck + .05; held = 1; p0.set(p1.x, deck, p1.z); this.put(i, p0, facing(qb, heading), k, true, beside); return;
    }
    if (t < SEAT) return rest(xq, zq, deck);
    // Skis on, down onto the bar, legs up, across the side of the track, legs down.
    const on = smooth(SEAT, SEAT + 1.3, t), sit = smooth(SEAT + 1.7, SEAT + 2.8, t), rise = smooth(SEAT + 3, SEAT + 3.8, t), slide = smooth(SEAT + 3.4, SEAT + 5.7, t), lower = smooth(SEAT + 5.3, SEAT + 6.3, t);
    if (t < SEAT + 6.3) {
      const steep = this.on(sitZ, k), low = p0.y, x = xq * (1 - slide), m = steep * smooth(.02, .26, slide), wide = .15 * k + .06; facing(qa, 0, -Math.atan(m));
      let y = mix(deck + .006, low, smooth(.3, .8, slide)) + .3 * rise * (1 - lower);
      // Over the edge of the stand and over the timber at the side of the track, as high as the skis need it.
      const stand = smooth(-half + .1, -half - .28, x - wide) * rise, rail = smooth(-half - .6, -half - .1, x + wide) * smooth(-half + .9, -half + .1, x - wide);
      let need = 0; for (const f of [-1.42, 1.07]) { const e = f * k, over = Math.max(e, barZ - FRONT - sitZ), h = (d: number) => y + d * m / Math.hypot(1, m); need = Math.max(need, stand * (deck + .03 - h(over)), rail * (this.track(sitZ + e) + .6 - h(e))); }
      y += need; p0.set(x, y, sitZ);
      if (sit > 0) this.seated(sitZ, k, x || 1e-6); const { r, a, lean } = now;
      take(POSE.wait); go(POSE.bend, smooth(SEAT, SEAT + .8, t)); go(POSE.stand, smooth(SEAT + 1.1, SEAT + 1.8, t));
      if (sit > 0) { go(POSE.sit, sit); now.r = mix(POSE.stand.r, r, sit); now.a = mix(0, a, sit); now.lean = mix(12, lean, sit); }
      held = 1 - on; heading = 0; floor = deck; this.put(i, p0, qa, k, false, held > 0 ? beside : undefined); return;
    }
    this.seated(sitZ, k);
    // Ready: a last shake of the shoulders, then eyes on the flag.
    now.eyes = glance * smooth(-1, -3, t); const calm = 1 - smooth(1.6, 3.6, t); now.back += 1.5 * idle * calm + 12 * (1 - calm); now.neck -= 10 * (1 - calm); now.armL += 3 * Math.sin(life * 1.3) * calm; this.put(i, p0, qa, k);
  }

  /** Stands, looks back up, takes the skis on the shoulder, walks around the house beside the run-out and is gone behind it. */
  private leaves(i: number, w: number, k: number, r: Run, life: number, round: number) {
    ground = this.land; const [x, , z, yaw, across] = at(r, 1e9), from = yaw + across, { home } = r, pace = 1.5 * (.35 + .65 * k), walked = w - 5.6, S = (a: number, b: number) => smooth(a, b, w), glad = r.far > .92 * this.hill.k ? 1 : 0; home.at(0); const to = p1.y;
    if (walked * pace > home.long || w + OFF + r.still > this.hill.team.length * this.hill.every + this.leave(k) - 1) return this.hide(i);
    if (w < 3.6) {
      const tall = k * mix(1, this.grown(i, round), 1 - S(.5, 3)); this.lie(x, z, from, tall); take(POSE.brake); go(POSE.stand, .8); go(POSE.stand, S(0, .5)); go(POSE.cheer, S(.5, 1) * (1 - S(1.9, 2.4)) * glad); now.yaw -= 28 * S(.3, .9) * (1 - S(2, 2.6)); now.eyes -= 26 * (1 - S(2, 2.6)); now.armR += 5 * Math.sin(life * 9) * S(.9, 1.1) * (1 - S(1.8, 2)) * glad;
      go(POSE.bend, S(2.6, 3.4)); this.put(i, p0, qa, tall); return;
    }
    if (walked < 0) {
      // Out of the bindings and up with both skis, while turning towards the house.
      const e = S(3.6, 4.9), yawNow = mix(from, to, S(4.1, 5.5)); this.lie(x, z, from, k); take(POSE.bend); go(POSE.carry, S(3.9, 5.1)); held = e; heading = yawNow;
      this.stands(x, z, yawNow, k, undefined, mix(.17, .1, e)); const down = p0.y + .02 * (1 - S(3.6, 4.2)); for (const b of boots) b.at.y = Math.max(b.at.y, down * (1 - S(3.6, 4.2)) + b.at.y * S(3.6, 4.2));
      this.lie(x, z, from, k); const lying = [p0.clone(), qa.clone()] as const; p0.set(x, this.land(x, z) + .01, z);
      this.put(i, p0, facing(qb, yawNow), k, true, (A, T, q) => { for (const s of [0, 1]) { A[s ? B.skiR : B.skiL].set((s ? 1 : -1) * .17, THICK, 0).multiplyScalar(q).applyQuaternion(lying[1]).add(lying[0]); T[s ? B.skiR : B.skiL].copy(lying[1]); } shouldered(A, T, q); }); return;
    }
    const s = walked * pace; take(POSE.carry); this.walk(s, k, home.at); home.at(s); heading = p1.y; p0.set(p1.x, this.land(p1.x, p1.z) + .01, p1.z); held = 1;
    now.eyes = 20 * Math.sin(life * .31); this.put(i, p0, facing(qb, heading), k, true, shouldered);
  }

  /** The flag goes up when the track is free, and falls. Then the eyes follow the flight. */
  private coach(i: number, t: number, r: Run) {
    const [x, z] = COACH_AT, y = this.tower, u = t - OFF, a = at(r, Math.max(0, Math.min(u, r.still))), toward = Math.atan2(a[0] - x, z - a[2]) / rad, S = (b: number, e: number) => smooth(b, e, t);
    // Past the edge everything goes from the hill side to the valley side, by the right.
    const see = u > r.still + 3 ? mix(clamp(toward, 0, 180), 168, S(OFF + r.still + 3, OFF + r.still + 6)) : clamp(toward < 0 ? toward + 360 : toward, 0, 180), body = mix(128, 62, S(OFF + r.off - .3, OFF + r.off + 1.4) * (1 - S(OFF + r.still + 3.4, OFF + r.still + 5.6)));
    take(POSE.coach); const lift = S(1.2, 2) * (1 - S(FLAG, FLAG + .24)), drop = S(FLAG, FLAG + .24) * (1 - S(FLAG + 1.2, FLAG + 2.4)); now.armR = 14 + 150 * lift + 22 * drop; now.elbowR = 34 - 26 * lift - 24 * drop; now.outR = 12 + 8 * lift + 12 * drop; now.lean += 6 * drop;
    const off = see - body; now.yaw = off * .35; now.eyes = off * .6; now.neck = -14 * S(OFF - 2, OFF) * (1 - S(OFF + r.off, OFF + r.off + 1)); now.roll = 1.2 * Math.sin(t * .8);
    this.stands(x, z, body * rad, 1.01, y, .17); p0.set(x, y, z); heading = body * rad;
    const lag = 60 * (S(1.2, 1.9) * (1 - S(1.9, 2.4)) - 1.5 * S(FLAG, FLAG + .12) * (1 - S(FLAG + .2, FLAG + .6)));
    this.put(i, p0, facing(qb, heading), 1.01, true, (A, T, k) => {
      // The stick goes on from the fist. The cloth hangs from it and lags behind the arm.
      const stick = T[B.skiL].copy(T[B.foreR]).multiply(q0.setFromAxisAngle(X, Math.PI)); A[B.skiL].copy(hand); T[B.skiR].copy(stick); about(about(T[B.skiR], X, lag), Y, 14 * Math.sin(t * 5)); A[B.skiR].set(.18 * k, 0, 0).applyQuaternion(T[B.skiR]).add(hand);
    });
  }

  /** Snow that the edges throw: to both sides when they touch down, a little behind the tails, and low and fast out of the turn when they stand across. Small grains, and behind them a few soft puffs that stay back. Returns whether any is in the air. */
  private snow(r: Run, u: number, k: number) {
    if (u < r.down || u > r.still + 1.2) return false;
    const p = chief!.puffs!, touch = 80, glide = 110, last = 520; p.begin(this, this.frame);
    for (let i = 0; i < touch + glide + last; i++) {
      const a = hash(i, 3), b = hash(i, 4), c = hash(i, 5), e = hash(i, 6), soft = i % 4 === 3, first = i < touch, behind = !first && i < touch + glide;
      const born = first ? r.down + .1 * a : behind ? mix(r.down + .1, r.brake + .15, (i - touch + a) / glide) : mix(r.brake + .06, r.still - .1, ((i - touch - glide + a) / last) ** 1.15);
      const life = (first ? .35 + .3 * b : behind ? .28 + .2 * b : .38 + .4 * b) * (soft ? 1.5 : 1), age = u - born; if (age < 0 || age > life) continue;
      const q = at(r, born), v = q[5], yaw = q[3], h = yaw + q[4], ski = i & 1 ? 1 : -1, strong = first || behind ? 1 : Math.min(1, v / 8) * Math.sin(q[4]) / .77, along = (behind ? -1 - .2 * e : 2.3 * (e - .55)) * k;
      // Ahead with the way, to the side, and up. Out of the turn is to the left, because the skis turn to the right.
      const ahead = v * (first ? .22 + .4 * c : behind ? .25 : .42 + .5 * c) * (soft ? .4 : 1), side = first ? ski * (.7 + 3 * b) : behind ? ski * (.2 + .7 * b) : -(.05 + .2 * b) * v, up = (first ? .2 + 1 * c : behind ? .2 + .5 * c : .35 + (.03 + .13 * c) * v) * (soft ? .6 : 1);
      const slow = soft ? 3.2 : 1.1, d = (1 - Math.exp(-slow * age)) / slow, f = age / life, edge = ski * .15 * k;
      const x = q[0] + Math.sin(h) * along + Math.cos(h) * edge + (Math.sin(yaw) * ahead + Math.cos(yaw) * side) * d, z = q[2] - Math.cos(h) * along + Math.sin(h) * edge + (Math.sin(yaw) * side - Math.cos(yaw) * ahead) * d;
      const fan = !first && !behind, big = soft ? (fan ? .3 + .65 * Math.sqrt(f) : .18 + .42 * Math.sqrt(f)) * (.5 + .5 * strong) : (fan ? .24 + .26 * b : .12 + .1 * b) * (1 + f), low = this.land(x, z), y = Math.max(soft ? low + big * .35 : -1e9, q[1] + .03 + up * d - (soft ? .8 : 4.4) * age * age); if (y < low - big * .4) continue;
      p.add(soft ? 0 : fan ? 2 : 1, x, y, z, big * (.7 + .3 * k), (soft ? (fan ? .55 : .3) * (1 - f) ** 1.2 : (1 - f) ** .5) * smooth(0, .07, f) * (.35 + .65 * strong), e * 6.3, soft ? .3 + .4 * b : fan ? (i % 3 ? 1 : .42) : .55 + .45 * smooth(.1, .6, b));
    }
    p.end(); return true;
  }
}
/** How high the middle of the bar lies above the track: on the timbers at its sides. */
const BAR = .61;
/** The coach's stand beside the knoll. */
const COACH_AT = [-5.9, -9] as const;

/** The top of a small fir, one metre high, from the same boughs as the trees of the game. */
function sprig() {
  const c = new Cards();
  for (let i = 0; i < 15; i++) {
    const t = (i + .5) / 15, a = i * 2.39996, l = .46 * (1 - t) ** .75 + .1, out = V(Math.cos(a), 0, Math.sin(a)), up = -.05 + .75 * t;
    c.put(V(0, .1 + .7 * t), V(out.x * l, up * l, out.z * l), V(-out.z, (hash(i, 8) - .5) * .5, out.x).multiplyScalar(l * .42), V(out.x, .8, out.z).normalize(), .3 + .25 * t, .7 + .25 * t);
  }
  for (const i of [0, 1]) c.put(V(0, .6), V(0, .42), V(Math.cos(i * 1.57) * .13, 0, Math.sin(i * 1.57) * .13), V(0, 1), .6, .95);
  c.core(-.12, .7, .025, .012, .25, DARK, 3);
  return c.done();
}
/** What firs() in outdoors.ts paints its boughs with. */
function needles() {
  const m = new THREE.MeshLambertMaterial({ color: 0x738c82, map: leafPicture(BOUGH), alphaTest: .39, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float shade; varying float lit_;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlit_ = shade;');
    s.fragmentShader = 'varying float lit_;\n' + s.fragmentShader;
  };
  return m;
}

/** Flying snow: flat pictures that look at the camera, with grains or a soft puff on them. */
class Puffs {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; private n = 0; private pos: Float32Array; private tone: Float32Array; private uv: Float32Array; private a = vec(1, 0, 0); private b = vec(0, 1, 0); private who: unknown = null; private frame: THREE.Matrix4 | null = null;
  constructor(readonly many: number) {
    const g = new THREE.BufferGeometry(), index: number[] = [], up = new Float32Array(many * 12);
    this.pos = new Float32Array(many * 12); this.tone = new Float32Array(many * 16); this.uv = new Float32Array(many * 8);
    for (let i = 0; i < many; i++) { index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); for (let c = 0; c < 4; c++) { up[i * 12 + c * 3 + 1] = 1; } }
    const often = (a: Float32Array, n: number) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', often(this.pos, 3)); g.setAttribute('color', often(this.tone, 4)); g.setAttribute('uv', often(this.uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); g.setIndex(index);
    // Three pictures side by side: a soft puff with lumps in it, a handful of grains, and a dense throw of small ones.
    const N = 96, dot = new Uint8Array(N * N * 12).fill(255), a = new Float32Array(N * N * 3);
    const stamp = (cell: number, x: number, y: number, r: number, f: (d: number) => number, add: boolean) => {
      const cx = (x + 1) / 2 * N, cy = (y + 1) / 2 * N, R = r / 2 * N, e = R + 1.5;
      for (let j = Math.max(0, Math.floor(cy - e)); j < Math.min(N, cy + e); j++) for (let i = Math.max(0, Math.floor(cx - e)); i < Math.min(N, cx + e); i++) { const o = j * 3 * N + cell * N + i, v = f(Math.hypot(i + .5 - cx, j + .5 - cy) / R); a[o] = add ? a[o] + v : Math.max(a[o], v); }
    };
    for (let q = 0; q < 14; q++) { const w = q * 2.4, s = .62 * Math.sqrt(q / 14); stamp(0, Math.cos(w) * s, Math.sin(w) * s, .2 + .24 * hash(q, 77), (d) => .46 * Math.max(0, 1 - d * d) ** 1.5, true); }
    for (const [cell, many, small, more] of [[1, 24, .035, .09], [2, 120, .02, .06]]) for (let q = 0; q < many; q++) { const w = hash(q, 31 + cell) * 6.3, s = .9 * hash(q, 41 + cell) ** (cell > 1 ? .75 : .5), r = small + more * hash(q, 51 + cell) ** 3; stamp(cell, Math.cos(w) * s, Math.sin(w) * s, r, (d) => clamp(1.4 - d, 0, 1) * smooth(1, .75, s), false); }
    for (let i = 0; i < a.length; i++) dot[i * 4 + 3] = 255 * Math.min(1, a[i]);
    const map = new THREE.DataTexture(dot, 3 * N, N); map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.needsUpdate = true;
    // Lit like the snow it comes from, and a little brighter: light goes through it from all sides.
    const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, emissive: 0xd6e6ff, transparent: true, depthWrite: false, side: THREE.DoubleSide }); m.userData.frosted = true;
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; g.setDrawRange(0, 0);
  }
  private view = new THREE.Matrix4();
  /** Learns which way the camera looks. It counts from the next picture on. */
  face(c: THREE.Camera, o: THREE.Object3D) { const e = this.view.copy(o.matrixWorld).invert().multiply(c.matrixWorld).elements; this.a.set(e[0], e[1], e[2]).normalize(); this.b.set(e[4], e[5], e[6]).normalize(); }
  /** who: whose snow it is. frame: from that hill to the one that holds the mesh. */
  begin(who: unknown, frame: THREE.Matrix4 | null) { this.n = 0; this.who = who; this.frame = frame; }
  /** kind: which of the three pictures. white: 1 in the sun, less in the shade of the others. */
  add(kind: number, x: number, y: number, z: number, r: number, thick: number, turned: number, white: number) {
    if (this.n >= this.many) return;
    const n = this.n++, o = n * 12, c = Math.cos(turned) * r, s = Math.sin(turned) * r, { a, b } = this, m = p1.set(x, y, z); if (this.frame) m.applyMatrix4(this.frame);
    for (let i = 0; i < 4; i++) {
      const u = i === 1 || i === 2 ? 1 : -1, v = i > 1 ? 1 : -1, p = u * c - v * s, q = u * s + v * c;
      this.pos[o + i * 3] = m.x + a.x * p + b.x * q; this.pos[o + i * 3 + 1] = m.y + a.y * p + b.y * q; this.pos[o + i * 3 + 2] = m.z + a.z * p + b.z * q; const at = n * 16 + i * 4; this.tone[at] = white ** 1.5; this.tone[at + 1] = white ** 1.2; this.tone[at + 2] = mix(white, 1, .35); this.tone[at + 3] = thick;
      this.uv[n * 8 + i * 2] = (kind + .5 + u * .48) / 3; this.uv[n * 8 + i * 2 + 1] = .5 + v * .49;
    }
  }
  end() { const g = this.mesh.geometry; g.setDrawRange(0, this.n * 6); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.uv.needsUpdate = true; this.mesh.visible = this.n > 0; }
  off(who: unknown) { if (this.who === who) this.mesh.visible = false; }
  /** lamps: how far the floodlights are on. */
  light(night: number, lamps: number) { this.mesh.material.emissiveIntensity = mix(.16, .04 + 1.1 * lamps, night); }
}

// ---------------------------------------------------------------- who they are

// Strong colours, dark helmets, dark stripes: whatever is white is lost against the snow.
const RED: Dress = { suit: 0xcc0d12, side: 0x1c2130, bib: 0xec3f10, helmet: 0x1c2130, glass: 0xf0a422, ski: 0xe8420e, base: 0xe8420e, skin: 0xd9a47e };
const BLUE: Dress = { suit: 0x0f56c4, side: 0x141c33, bib: 0x1d7ce6, helmet: 0xd3201d, glass: 0x26201a, ski: 0xe04a20, base: 0xf0602c, skin: 0xb97a55 };
const ORANGE: Dress = { suit: 0xee6c0a, side: 0x23303f, bib: 0xd23c10, helmet: 0x23303f, glass: 0x8fc6e8, ski: 0x1c8a50, base: 0x1f9a58, skin: 0xe0b391 };
const PURPLE: Dress = { suit: 0x7a2fa8, side: 0x2a1440, bib: 0xb0359c, helmet: 0x2a1440, glass: 0xe88a3a, ski: 0xc92a70, base: 0xe0307a, skin: 0x8a5a3c };
const GREEN: Dress = { suit: 0x0d7f4f, side: 0x10302a, bib: 0x0b5c74, helmet: 0xc9421a, glass: 0x1a2230, ski: 0x1c78d6, base: 0x1c74e0, skin: 0xd9a47e };
const COACH: Dress = { suit: 0x1d3a4f, side: 0x24485f, bib: 0x1d3a4f, helmet: 0xc6382c, glass: 0, ski: 0, base: 0xff5a14, skin: 0xd9a47e };

// If the tracks in ../landmarks.ts move, only the two places here have to follow. The knoll, the flights and the stands are worked out from the ground and the edge.
const BIG: Hill = {
  name: 'Howelsen ski jumpers', lat: 40.48261, lon: -106.84031, look: 39, hs: 75, k: 68, fast: 21, open: .9, push: 0, every: 28, late: 0, main: true, calm: -90, stop: -123,
  team: [{ dress: RED, size: 1, far: .97 }, { dress: BLUE, size: .98, far: .9 }, { dress: PURPLE, size: .95, far: 1 }, { dress: ORANGE, size: 1.03, far: .87 }, { dress: GREEN, size: .99, far: .94 }],
};
// On the map a hut and trees stand where the HS45 of the game has its landing. As long as that is so, no child jumps there: see blocked().
const YOUNG: Hill = {
  name: 'Howelsen young jumpers', lat: 40.48292, lon: -106.84029, look: 40, hs: 45, k: 41, fast: 16, open: .5, push: 1.2, every: 84, late: 14, main: false, calm: -62, stop: -84,
  team: [{ dress: ORANGE, size: .76, far: .88 }, { dress: BLUE, size: .76, far: .96 }],
};

function jumpers(hill: Hill): Landmark {
  return {
    name: hill.name, lat: hill.lat, lon: hill.lon, look: hill.look,
    build() {
      const o = new THREE.Group(), show = new Show(hill); o.userData.show = show; o.add(show.group); show.group.visible = false;
      return o;
    },
    fit(o, land) { (o.userData.show as Show).fit(o, land); },
    move(o, time, night) { const s = o.userData.show as Show; if (s.group.visible) s.play(time - hill.late, night); },
    // Only in winter, and only for those who can see the hill.
    visit(o, _time, _night, x, z, world) { (o.userData.show as Show).see(world, x, z); return false; },
  };
}

export default [jumpers(BIG), jumpers(YOUNG)] satisfies Landmark[];
