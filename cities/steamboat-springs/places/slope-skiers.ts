import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { box, dye, flood, made, type P2, type P3 } from '../../../src/landmarks/kit';
import { carried, send } from '../../../src/scene/many';
import { clamp, hash, mix, originAt, smooth, toLocal } from '../../../src/shared/geo';
import type { World } from '../../../src/world';

// People on skis and boards on the two hills of Steamboat: the Face of Howelsen, and the runs beside the Christie Peak lift
// down to the snow beach. The lines of the runs are those of OpenStreetMap (piste:type=downhill). Who skis there, how fast,
// and where somebody stops is made up. Everything is in metres east and south of the middle; a figure looks towards -z.
// Nobody comes out of nothing: they get off a chair of src/landmarks/lifts.ts just when its passenger is taken away there, ski
// down, queue, and sit down when the next passenger appears, in the same jacket. All others come and go only where nobody looks.

const RAD = Math.PI / 180, turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// ---- The figure: one skin over 18 bones. A small team of it has all details, a larger one stands further away.

const enum B { pelvis, chest, head, armL, foreL, armR, foreR, thighL, shinL, footL, skiL, thighR, shinR, footR, skiR, poleL, poleR, board }
const BONES = 18;
/** Where each bone turns, on somebody of 1.75 m who stands upright on the snow. */
const JOINT = new Float64Array([[0, 1.01, 0], [0, 1.13, 0], [0, 1.54, 0], [-.185, 1.44, 0], [-.185, 1.15, 0], [.185, 1.44, 0], [.185, 1.15, 0],
  [-.095, .99, 0], [-.095, .56, 0], [-.095, .15, 0], [-.095, 0, 0], [.095, .99, 0], [.095, .56, 0], [.095, .15, 0], [.095, 0, 0], [-.185, .84, 0], [.185, .84, 0], [0, 0, 0]].flat());
/** What the parts are made of. Each one wears their own colours. */
const enum C { jacket, yoke, side, trousers, seam, helmet, strap, glass, rim, skin, buff, glove, boot, sole, gear, tip, pole, plate }
const CLOTHES = 18;

interface Skin { pos: number[]; nor: number[]; tone: number[]; bone: number[]; share: number[] }
type Paint = (band: number, segment: number) => C;
/** A skin over rings of points. share: how much of each ring hangs on the second bone. ends: 1 closes the first ring, 2 the last. */
function cover(to: Skin, rings: P3[][], share: number[], a: B, b: B, paint: Paint, ends = 3, flat = false, open = false) {
  const n = rings[0].length, m = rings.length, at = rings.flat(), index: number[] = [], tone: C[] = [];
  const tri = (i: number, j: number, k: number, c: C) => { index.push(i, j, k); tone.push(c, c, c); };
  for (let r = 0; r + 1 < m; r++) for (let s = 0; s < (open ? n - 1 : n); s++) { const p = r * n + s, q = r * n + (s + 1) % n, c = paint(r, s); tri(p, q, p + n, c); tri(q, q + n, p + n, c); }
  for (let s = 1; s + 1 < n; s++) { const o = (m - 1) * n; if (ends & 1) tri(0, s + 1, s, paint(0, s)); if (ends & 2) tri(o, o + s, o + s + 1, paint(m - 2, s)); }
  let g: THREE.BufferGeometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at.flat(), 3)); g.setIndex(index);
  if (!flat) g.computeVertexNormals();
  g = g.toNonIndexed(); if (flat) g.computeVertexNormals();
  to.pos.push(...g.attributes.position.array); to.nor.push(...g.attributes.normal.array); to.tone.push(...tone);
  for (const i of index) { const w = share[Math.floor(i / n)]; to.bone.push(a, b); to.share.push(1 - w, w); }
}
/** Around an upright line at x. Each ring: height, half the width, half the depth, how far back, share of the second bone. Segment 0 looks ahead, and they go round by the right. */
const tube = (to: Skin, x: number, n: number, rings: [number, number, number, number, number][], a: B, b: B, paint: Paint, ends = 3) =>
  cover(to, rings.map(([y, w, d, z]) => Array.from({ length: n }, (_, i): P3 => { const t = (i - .5) / n * Math.PI * 2; return [x + w * Math.sin(t), y, z - d * Math.cos(t)]; })), rings.map((r) => r[4]), a, b, paint, ends);
/** A long flat thing: how far back, half the width, how high its lower side lies. */
const plank = (to: Skin, x: number, rows: P3[], thick: number, b: B, top: (row: number) => C) =>
  cover(to, rows.map(([z, w, y]): P3[] => thick ? [[x - w, y + thick, z], [x + w, y + thick, z], [x + w, y, z], [x - w, y, z]] : [[x - w, y + .02, z], [x + w, y + .02, z]]), rows.map(() => 0), b, b, (r, k) => k ? C.sole : top(r), thick ? 3 : 0, true, !thick);
/** The hem of the jacket lies on the thighs, from the vertex on where the jacket begins. */
const hem = (to: Skin, from: number) => { for (let i = from; i < to.share.length / 2; i++) { const x = to.pos[i * 3], y = to.pos[i * 3 + 1]; if (y > .99) continue; to.bone[i * 2 + 1] = x < 0 ? B.thighL : B.thighR; const w = smooth(1, .87, y) * .86; to.share[i * 2] = 1 - w; to.share[i * 2 + 1] = w; } };
const block = (to: Skin, b: B, c: C, w: number, h: number, d: number, x: number, y: number, z: number) => {
  const g = box(w, h, d, x, y, z), n = g.index ? g.toNonIndexed() : g; to.pos.push(...n.attributes.position.array); to.nor.push(...n.attributes.normal.array);
  for (let i = 0; i < n.attributes.position.count; i++) { to.tone.push(c); to.bone.push(b, b); to.share.push(1, 0); }
};

const MADE = new Map<boolean, Skin>();
/** One adult on skis, with a board under both feet as well: whichever is not in use is made as small as a point. */
function person(near: boolean): Skin {
  const had = MADE.get(near); if (had) return had; const o: Skin = { pos: [], nor: [], tone: [], bone: [], share: [] }; MADE.set(near, o);
  if (near) {
    // Jacket with a collar, a yoke over the shoulders and a straight hem over the hips.
    tube(o, 0, 10, [
      [1.602, .064, .07, 0, 1], [1.56, .086, .086, .004, 1], [1.522, .13, .096, .008, 1], [1.478, .176, .112, .01, 1], [1.4, .194, .126, .008, 1], [1.28, .186, .13, .004, 1],
      [1.16, .178, .127, .002, .7], [1.05, .191, .14, .006, .25], [.94, .208, .158, .006, 0], [.84, .212, .164, .006, 0], [.85, .17, .122, .008, 0],
    ], B.pelvis, B.chest, (r, s) => r === 9 ? C.seam : r === 8 ? C.side : r < 4 ? C.yoke : s === 2 || s === 3 || s === 7 || s === 8 ? C.side : C.jacket, 2);
    hem(o, 0);
    // Folded hood sitting on the shoulders. A drawcord seam and the dark lining inside the fold.
    tube(o, 0, 9, [[1.51,.1,.065,.07,1],[1.49,.137,.094,.085,1],[1.445,.152,.09,.098,1],
      [1.43,.148,.094,.097,1],[1.355,.118,.077,.1,1],[1.32,.069,.055,.093,1]],
      B.chest, B.chest, r => r === 0 ? C.buff : r === 2 ? C.side : C.jacket);
    block(o, B.chest, C.strap, .013, .294, .018, 0, 1.32, -.114);
    block(o, B.chest, C.plate, .026, .045, .026, 0, 1.458, -.112);
    // Warm collar, face, helmet, and the strap of the goggles around it.
    tube(o, 0, 10, [[1.5, .056, .062, 0, 0], [1.578, .062, .08, -.006, .6], [1.624, .096, .116, -.004, 1], [1.664, .114, .137, 0, 1], [1.704, .122, .147, .003, 1], [1.755, .122, .145, .006, 1], [1.8, .1, .12, .01, 1], [1.832, .05, .06, .012, 1]],
      B.chest, B.head, (r, s) => { const ahead = s < 2 || s > 8; return r === 0 ? C.buff : r === 1 ? (ahead ? C.buff : C.helmet) : r === 2 ? (ahead ? C.skin : C.helmet) : r === 3 ? C.strap : C.helmet; }, 2);
    cover(o, [[-.122, -.03], [-.104, -.092], [-.05, -.146], [.05, -.146], [.104, -.092], [.122, -.03]].map(([x, z]): P3[] => [[x * 1.02, 1.742, z - .008], [x * 1.05, 1.728, z - .022], [x * 1.03, 1.668, z - .02], [x * .92, 1.65, z - .004]]), [1, 1, 1, 1, 1, 1], B.chest, B.head, (r, k) => k === 1 && r > 0 && r < 4 ? C.glass : C.rim, 0, false, true);
  } else {
    tube(o, 0, 6, [[1.59, .07, .075, 0, 1], [1.51, .145, .1, .008, 1], [1.41, .194, .126, .008, 1], [1.2, .18, .126, .003, .8], [.97, .194, .144, .006, 0], [.84, .212, .164, .006, 0]], B.pelvis, B.chest, (r, s) => r < 2 ? C.yoke : s === 2 || s === 5 ? C.side : C.jacket, 2);
    hem(o, 0);
    tube(o, 0, 6, [[1.5, .062, .066, 0, 0], [1.62, .1, .122, -.004, 1], [1.7, .124, .148, .002, 1], [1.78, .114, .136, .008, 1], [1.832, .046, .056, .012, 1]], B.chest, B.head, (r, s) => r === 0 ? C.buff : r === 1 && (s < 2 || s > 4) ? C.skin : C.helmet, 2);
    cover(o, [[-.112, -.07], [-.05, -.142], [.05, -.142], [.112, -.07]].map(([x, z]): P3[] => [[x, 1.74, z - .016], [x, 1.655, z - .014]]), [1, 1, 1, 1], B.chest, B.head, () => C.glass, 0, false, true);
  }
  for (const s of [-1, 1]) {
    const l = s < 0, x = s * .185, h = s * .095, thigh = l ? B.thighL : B.thighR, foot = l ? B.footL : B.footR, ski = l ? B.skiL : B.skiR, arm = l ? B.armL : B.armR, pole = l ? B.poleL : B.poleR, outer = (n: number) => (s > 0 ? Math.round(n / 4) : n - Math.round(n / 4));
    if (near) {
      // The upper end is half a ball around the joint, so the shoulder stays round however far the arm goes up. The glove is part of the arm.
      tube(o, x, 7, [[1.512, .034, .038, 0, 0], [1.488, .064, .066, 0, 0], [1.44, .08, .082, 0, 0], [1.34, .069, .073, 0, 0], [1.205, .06, .064, .002, .2], [1.1, .059, .061, .002, .8], [.935, .05, .053, -.002, 1], [.9, .055, .058, -.003, 1], [.85, .047, .062, -.008, 1], [.79, .045, .062, -.014, 1], [.752, .024, .036, -.018, 1]],
        arm, arm + 1, (r, k) => r > 5 ? C.glove : r < 3 ? C.yoke : k === outer(7) ? C.side : C.jacket);
      // Trousers wide enough to fall over the boots.
      tube(o, h, 8, [[1.05, .06, .07, .012, 0], [.97, .088, .1, .014, 0], [.8, .09, .1, .01, 0], [.645, .081, .091, 0, .15], [.56, .078, .088, -.004, .5], [.475, .075, .086, -.001, .85], [.33, .075, .088, .01, 1], [.196, .084, .104, .012, 1], [.206, .062, .078, .012, 1]],
        thigh, thigh + 1, (r, k) => r === 7 ? C.sole : r === 5 || k === outer(8) ? C.seam : C.trousers, 0);
      tube(o, h, 7, [[.3, .056, .068, .012, 0], [.19, .062, .08, .01, .6], [.1, .056, .088, 0, 1]], foot - 1, foot, () => C.boot, 0);
      cover(o, ([[.135, .04, .14], [.07, .052, .15], [-.03, .052, .128], [-.115, .05, .092], [-.172, .036, .064]] as P3[]).map(([z, w, y]): P3[] => [[h - w * .6, y, z], [h + w * .6, y, z], [h + w, y * .62, z], [h + w * .9, .034, z], [h - w * .9, .034, z], [h - w, y * .62, z]]), [0, 0, 0, 0, 0], foot, foot, (r, k) => k === 3 ? C.sole : k === 0 && r === 2 ? C.plate : C.boot);
      plank(o, h, [[.75, .046, .014], [.67, .054, 0], [0, .042, 0], [-.6, .057, 0], [-.79, .054, .022], [-.89, .036, .066], [-.93, .013, .096]], .028, ski, (r) => r > 2 || r === 0 ? C.tip : C.gear);
      block(o, ski, C.plate, .068, .036, .075, h, .046, -.2); block(o, ski, C.plate, .068, .05, .085, h, .052, .165);
      tube(o, x, 3, [[.94, .015, .018, 0, 0], [.8, .013, .015, 0, 0]], pole, pole, () => C.sole);
      tube(o, x, 3, [[.8, .009, .009, 0, 0], [-.2, .006, .006, 0, 0]], pole, pole, () => C.pole, 0);
      tube(o, x, 6, [[-.115, .008, .008, 0, 0], [-.135, .042, .042, 0, 0]], pole, pole, () => C.sole, 0);
    } else {
      tube(o, x, 5, [[1.5, .046, .05, 0, 0], [1.44, .08, .082, 0, 0], [1.15, .061, .064, .002, .5], [.915, .051, .054, -.002, 1], [.9, .054, .06, -.004, 1], [.76, .036, .05, -.016, 1]], arm, arm + 1, (r) => r > 2 ? C.glove : r < 1 ? C.yoke : C.jacket);
      tube(o, h, 5, [[1.04, .06, .07, .012, 0], [.93, .09, .102, .014, 0], [.56, .079, .089, -.004, .5], [.19, .084, .102, .012, 1]], thigh, thigh + 1, () => C.trousers, 0);
      cover(o, ([[.13, .045, .19], [-.03, .052, .14], [-.17, .038, .066]] as P3[]).map(([z, w, y]): P3[] => [[h - w, y, z], [h + w, y, z], [h + w, .034, z], [h - w, .034, z]]), [0, 0, 0], foot, foot, () => C.boot);
      plank(o, h, [[.75, .046, .01], [0, .044, 0], [-.7, .056, 0], [-.93, .02, .09]], 0, ski, (r) => r === 1 ? C.gear : C.tip);
      tube(o, x, 3, [[.92, .013, .013, 0, 0], [-.2, .008, .008, 0, 0]], pole, pole, () => C.pole, 0);
    }
  }
  plank(o, 0, near ? [[.78, .06, .066], [.72, .108, .032], [.6, .138, .003], [0, .122, 0], [-.6, .138, .003], [-.72, .108, .032], [-.78, .06, .066]] : [[.77, .08, .05], [.6, .138, 0], [-.6, .138, 0], [-.77, .08, .05]], near ? .022 : 0, B.board, (r) => near && (r === 0 || r === 5) ? C.tip : C.gear);
  return o;
}

/** Several figures in one skin, so that all of them are one draw. */
class Team {
  readonly mesh: THREE.SkinnedMesh; readonly who: Int32Array; /** Where the bones go in the next picture. */ readonly next: Float32Array; private tone: Uint8Array; private each: number; private colour: THREE.BufferAttribute;
  constructor(near: boolean, readonly many: number) {
    const one = person(near), n = this.each = one.pos.length / 3, pos = new Float32Array(n * 3 * many), nor = new Float32Array(n * 3 * many), bone = new Uint16Array(n * 4 * many), share = new Float32Array(n * 4 * many), g = new THREE.BufferGeometry();
    for (let k = 0; k < many; k++) {
      pos.set(one.pos, k * n * 3); nor.set(one.nor, k * n * 3);
      for (let i = 0; i < n; i++) { const o = (k * n + i) * 4; bone[o] = one.bone[i * 2] + k * BONES; bone[o + 1] = one.bone[i * 2 + 1] + k * BONES; share[o] = one.share[i * 2]; share[o + 1] = one.share[i * 2 + 1]; }
    }
    this.tone = Uint8Array.from(one.tone); this.who = new Int32Array(many).fill(-1); this.next = new Float32Array(many * BONES * 16);
    this.colour = new THREE.BufferAttribute(new Float32Array(n * 3 * many), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', this.colour); g.setAttribute('skinIndex', new THREE.BufferAttribute(bone, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(share, 4));
    // The same paint as that of the ski jumpers, for it takes the floodlight of the night.
    const cloth = made([dye(box(1, 1, 1), 0xffffff)], 'paint'), m = this.mesh = new THREE.SkinnedMesh(g, cloth.material); cloth.geometry.dispose();
    // Bones need two pictures of their own, and a card has room for sixteen. Only glass mirrors the street, so this paint does without those two.
    const paint = cloth.material as THREE.Material, make = paint.onBeforeCompile;
    paint.onBeforeCompile = (s, r) => { make.call(paint, s, r); s.fragmentShader = s.fragmentShader.replace('mirrored(reflect(-V, N), 3., 1.)', 'vec3(0.)'); }; paint.customProgramCacheKey = () => 'made for bones';
    m.userData.flood = cloth.userData.flood; (m.material as THREE.Material).userData.frosted = true; // nobody lets the snow lie on their head
    // All bones are written here, in the landmark's own metres. The card gets them when the picture is drawn, because film/marks.ts first looks where they were.
    const s = new THREE.Skeleton(new Array<THREE.Bone>(many * BONES).fill(new THREE.Bone()), new Array<THREE.Matrix4>(many * BONES).fill(new THREE.Matrix4()));
    s.update = () => { s.boneMatrices!.set(this.next); if (s.boneTexture) s.boneTexture.needsUpdate = true; };
    m.bindMode = THREE.DetachedBindMode; m.bind(s, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    m.boundingBox = new THREE.Box3(new THREE.Vector3(-13, 0, -2), new THREE.Vector3(13, 1.9, 2)); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1500); g.setDrawRange(0, 0);
  }
  dress(k: number, wear: Float32Array) {
    const a = this.colour.array as Float32Array, { tone, each } = this; for (let i = 0, o = k * each * 3; i < each; i++, o += 3) { const c = tone[i] * 3; a[o] = wear[c]; a[o + 1] = wear[c + 1]; a[o + 2] = wear[c + 2]; }
    this.colour.addUpdateRange(k * each * 3, each * 3); this.colour.needsUpdate = true;
  }
  leave(k: number) { this.who[k] = -1; this.next.fill(0, k * BONES * 16, (k + 1) * BONES * 16); }
  place() { return this.who.indexOf(-1); }
  /** Draws no more than up to the last one who is there. */
  done() { let n = this.many; while (n && this.who[n - 1] < 0) n--; this.mesh.geometry.setDrawRange(0, n * this.each); return n; }
}

/** From so far on one is two bodies and two legs in two colours: jacket, and everything else dark. */
let dot: THREE.BufferGeometry | undefined;
function small() {
  if (dot) return dot.clone();
  const pos: number[] = [], col: number[] = [], at: number[] = [], c = new THREE.Color(), WHITE = 0xffffff;
  const add = (points: P3[], tint: number, index: number[]) => { const n = pos.length / 3; c.set(tint); for (const p of points) { pos.push(...p); col.push(c.r, c.g, c.b); } at.push(...index.map((i) => i + n)); };
  const round = (rings: [P3, number, number][], n: number, tint: number, turn = 0) => add(rings.flatMap(([[x, y, z], w, d]) => Array.from({ length: n }, (_, i): P3 => { const a = turn + i / n * Math.PI * 2; return [x + Math.cos(a) * w, y, z + Math.sin(a) * d]; })), tint,
    rings.slice(1).flatMap((_, k) => Array.from({ length: n }, (_, i) => { const a = k * n + i, b = k * n + (i + 1) % n; return [a, a + n, b, b, a + n, b + n]; }).flat()));
  round([[[0, .84, .1], .19, .15], [[0, 1.12, -.04], .185, .14], [[0, 1.38, -.13], .2, .13], [[0, 1.5, -.17], .05, .05]], 5, WHITE);
  round([[[0, 1.46, -.19], .08, .09], [[0, 1.62, -.2], .13, .15], [[0, 1.77, -.19], .03, .04]], 5, 0x3a3f46, .8);
  for (const s of [-1, 1]) {
    round([[[s * .14, .03, 0], .08, .1], [[s * .12, .48, -.17], .09, .1], [[s * .1, .9, .06], .12, .13]], 4, 0x23272d);
    round([[[s * .33, .96, -.34], .055, .055], [[s * .2, 1.36, -.12], .08, .08]], 3, WHITE);
    add([[s * .13 - .06, .03, .74], [s * .13 + .06, .03, .74], [s * .13, .09, -.94]], 0x30343a, [0, 1, 2]);
    add([[s * .32, .97, -.34], [s * .35, .95, -.31], [s * .45, .28, .6]], 0x2b2f35, [0, 1, 2]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(at); g.computeVertexNormals(); dot = g; return g.clone();
}
/** Many copies of the figure for a distance. A place keeps its owner from picture to picture, so colours are sent only when somebody comes or goes. */
class Dots {
  readonly mesh: THREE.InstancedMesh; n = 0; private m: Float32Array; private d: Float32Array; private who: Int32Array; private fresh = false; private drift: THREE.InstancedBufferAttribute;
  constructor(max: number) {
    const g = small(), look = carried(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .65, envMapIntensity: .8, emissive: 0xffffff, emissiveIntensity: 0, side: THREE.DoubleSide })); look.userData.frosted = true;
    const m = this.mesh = new THREE.InstancedMesh(g, look, max); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.drift = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('drift', this.drift);
    this.m = m.instanceMatrix.array as Float32Array; this.d = this.drift.array as Float32Array; this.who = new Int32Array(max).fill(-1); m.count = 0; m.frustumCulled = false; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1500); m.boundingBox = new THREE.Box3();
  }
  /** Leans to the side by so much, and stands lower in the turn. k: how much larger than in truth, wide: how much broader. */
  add(id: number, colour: THREE.Color, lean: number, k: number, wide = k) {
    if (this.n >= this.who.length) return; const { m, d } = this, o = this.n * 16, c = Math.cos(lean), s = Math.sin(lean), h = k * (1 - .14 * Math.min(1, Math.abs(lean) * 2)), deep = mix(k, wide, .4);
    for (let i = 0; i < 3; i++) { m[o + i] = (F[i] * c - F[3 + i] * s) * wide; m[o + 4 + i] = (F[i] * s + F[3 + i] * c) * h; m[o + 8 + i] = F[6 + i] * deep; m[o + 12 + i] = F[9 + i]; } m[o + 15] = 1;
    d.set(D, this.n * 4); if (this.who[this.n] !== id) { this.who[this.n] = id; colour.toArray(this.mesh.instanceColor!.array, this.n * 3); this.fresh = true; }
    this.n++;
  }
  /** Somebody has changed their clothes. */
  forget(id: number) { const i = this.who.indexOf(id); if (i >= 0) this.who[i] = -1; }
  done() { this.mesh.count = this.n; if (this.n) { send(this.mesh.instanceMatrix, this.n); send(this.drift, this.n); if (this.fresh) send(this.mesh.instanceColor!, this.n); } this.mesh.visible = this.n > 0; this.fresh = false; this.n = 0; }
}

let flakes: Uint8Array<ArrayBuffer> | undefined;
/** A picture of snow in the air: on the left powder with lumps in it, on the right single grains. */
function powder() {
  if (flakes) return flakes; const N = 64, dot = flakes = new Uint8Array(N * N * 8).fill(255);
  for (const grains of [false, true]) {
    const lumps = Array.from({ length: grains ? 38 : 30 }, (_, q) => { const w = hash(q, 61) * 6.3, s = (grains ? .9 : .66) * Math.sqrt(hash(q, 62)), r = grains ? .03 + .07 * hash(q, 63) ** 3 : .14 + .26 * hash(q, 63) ** 2; return [Math.cos(w) * s, Math.sin(w) * s, 1 / (r * r)]; });
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + .5) / N * 2 - 1, y = (j + .5) / N * 2 - 1; let v = grains ? 0 : .42 * smooth(.95, .1, Math.hypot(x, y)); for (const [a, b, k] of lumps) { const d = 1 - ((x - a) * (x - a) + (y - b) * (y - b)) * k; if (d > 0) v = grains ? Math.max(v, d + .3) : v + .34 * d * d; }
      dot[(j * 2 * N + i + (grains ? N : 0)) * 4 + 3] = 255 * Math.min(1, v) * smooth(1, .55, Math.sqrt(x * x + y * y));
    }
  }
  return dot;
}
const DARK = [1, 1, 1], SHINE = new Float32Array(3);
/** Snow that the edges throw up: small sheets that look at the camera, all in one draw. */
class Spray {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; private n = 0; private pos: Float32Array; private tone: Float32Array; private uv: Float32Array; private a = new THREE.Vector3(1, 0, 0); private b = new THREE.Vector3(0, 1, 0);
  constructor(readonly many: number) {
    const g = new THREE.BufferGeometry(), index: number[] = [], up = new Float32Array(many * 12); this.pos = new Float32Array(many * 12); this.tone = new Float32Array(many * 16).fill(1); this.uv = new Float32Array(many * 8);
    for (let i = 0; i < many; i++) { index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); for (let c = 0; c < 4; c++) up[i * 12 + c * 3 + 1] = 1; }
    const often = (a: Float32Array, n: number) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', often(this.pos, 3)); g.setAttribute('color', often(this.tone, 4)); g.setAttribute('uv', often(this.uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); g.setIndex(index); g.setDrawRange(0, 0);
    const map = new THREE.DataTexture(powder(), 128, 64); map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.needsUpdate = true;
    // Lit like the snow it comes from, and brighter: light goes through it from all sides.
    const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, emissive: 0xe4eeff, transparent: true, depthWrite: false, side: THREE.DoubleSide }); m.userData.frosted = true;
    // light.ts asks which way a surface really faces before it lets the sun on it. These only stand for snow in the air, so what counts is the way up that they are given.
    m.defines = { ...m.defines, SHEET: '' }; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1500); g.boundingBox = new THREE.Box3();
  }
  /** Learns which way the camera looks. It counts from the next picture on. */
  face(c: THREE.Camera) { const e = c.matrixWorld.elements; this.a.set(e[0], e[1], e[2]); this.b.set(e[4], e[5], e[6]); }
  /** dx, dy, dz: the way it flies, along which it is drawn out. shine: how many times brighter lamps make the snow there. */
  add(grains: boolean, x: number, y: number, z: number, r: number, thick: number, dx: number, dy: number, dz: number, turn: boolean, shine: ArrayLike<number> = DARK) {
    if (this.n >= this.many) return; const n = this.n++, o = n * 12, { a, b, pos, tone, uv } = this; let c = a.x * dx + a.y * dy + a.z * dz, s = b.x * dx + b.y * dy + b.z * dz; const l = Math.hypot(c, s), long = r * (1 + .35 * Math.min(l, 3)); c /= l + 1e-6; s /= l + 1e-6;
    for (let i = 0; i < 4; i++) {
      const u = i === 1 || i === 2 ? 1 : -1, v = i > 1 ? 1 : -1, p = u * c * long - v * s * r, q = u * s * long + v * c * r;
      pos[o + i * 3] = x + a.x * p + b.x * q; pos[o + i * 3 + 1] = y + a.y * p + b.y * q; pos[o + i * 3 + 2] = z + a.z * p + b.z * q; for (let k = 0; k < 3; k++) tone[n * 16 + i * 4 + k] = shine[k]; tone[n * 16 + i * 4 + 3] = thick; uv[n * 8 + i * 2] = (grains ? .75 : .25) + u * .24; uv[n * 8 + i * 2 + 1] = .5 + (turn ? -v : v) * .48; // only the picture is turned over: the sheet itself has to face the light
    }
  }
  done(night: number) { const g = this.mesh.geometry; g.setDrawRange(0, this.n * 6); if (this.n) g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.uv.needsUpdate = true; this.mesh.visible = this.n > 0; this.mesh.material.emissiveIntensity = mix(.5, .1, night); this.n = 0; }
}

// ---- Poses. Joints are in the figure's own frame: x to the right, y away from the slope, z backwards.

const J = new Float64Array(39), F = new Float64Array(12), D = new Float64Array(4);
const HIP = 0, HIPS = 3, ANKLE = 9, KNEE = 15, SHOULDER = 21, HAND = 27, ELBOW = 33;
/** The bones that are being written, and the first number of the one who wears them. */
let E: Float32Array = new Float32Array(BONES * 16), O = 0;
const put = (o: number, x: number, y: number, z: number) => { J[o] = x; J[o + 1] = y; J[o + 2] = z; };
/** Goes over to another place by a share. */
const lean = (o: number, x: number, y: number, z: number, t: number) => { J[o] += (x - J[o]) * t; J[o + 1] += (y - J[o + 1]) * t; J[o + 2] += (z - J[o + 2]) * t; };
/** The knee between hip and ankle, or the elbow between shoulder and hand, bent towards a side. */
function bend(a: number, c: number, la: number, lc: number, hx: number, hy: number, hz: number, to: number) {
  let x = J[c] - J[a], y = J[c + 1] - J[a + 1], z = J[c + 2] - J[a + 2];
  const l = Math.hypot(x, y, z) || 1e-6, t = Math.min(la, (la * la - lc * lc + l * l) / (2 * l)), h = Math.sqrt(Math.max(0, la * la - t * t));
  x /= l; y /= l; z /= l;
  const k = hx * x + hy * y + hz * z, u = hx - k * x, v = hy - k * y, w = hz - k * z, q = h / (Math.hypot(u, v, w) || 1);
  put(to, J[a] + x * t + u * q, J[a + 1] + y * t + v * q, J[a + 2] + z * t + w * q);
}
/** Writes a bone: where its joint is and its three axes, all in the frame of the figure. k: its size. */
function bone(b: B, x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, k = 1) {
  const o = O + b * 16, j = b * 3, p = JOINT[j], q = JOINT[j + 1], r = JOINT[j + 2];
  for (let i = 0; i < 3; i++) {
    const u = (F[i] * ax + F[3 + i] * ay + F[6 + i] * az) * k, v = (F[i] * bx + F[3 + i] * by + F[6 + i] * bz) * k, w = (F[i] * cx + F[3 + i] * cy + F[6 + i] * cz) * k;
    E[o + i] = u; E[o + 4 + i] = v; E[o + 8 + i] = w; E[o + 12 + i] = F[9 + i] + F[i] * x + F[3 + i] * y + F[6 + i] * z - u * p - v * q - w * r;
  }
  E[o + 3] = E[o + 7] = E[o + 11] = 0; E[o + 15] = 1;
}
/** Something that lies: its joint, the way its front end points, and which side is up. */
function lay(b: B, x: number, y: number, z: number, dx: number, dy: number, dz: number, ux: number, uy: number, uz: number, k = 1) {
  const l = 1 / (Math.hypot(dx, dy, dz) || 1); dx *= l; dy *= l; dz *= l;
  const t = ux * dx + uy * dy + uz * dz; ux -= t * dx; uy -= t * dy; uz -= t * dz; const q = 1 / (Math.hypot(ux, uy, uz) || 1); ux *= q; uy *= q; uz *= q;
  bone(b, x, y, z, dy * uz - dz * uy, dz * ux - dx * uz, dx * uy - dy * ux, ux, uy, uz, -dx, -dy, -dz, k);
}
/** Two bones from a over m to c, whose front looks towards h. */
function limbs(b: B, a: number, m: number, c: number, hx: number, hy: number, hz: number, k = 1) {
  const wx = J[c] - J[a], wy = J[c + 1] - J[a + 1], wz = J[c + 2] - J[a + 2]; let x = wy * hz - wz * hy, y = wz * hx - wx * hz, z = wx * hy - wy * hx; const l = 1 / (Math.hypot(x, y, z) || 1); x *= l; y *= l; z *= l;
  for (const [n, p, q] of [[b, a, m], [b + 1, m, c]]) {
    let u = J[p] - J[q], v = J[p + 1] - J[q + 1], w = J[p + 2] - J[q + 2]; const r = 1 / (Math.hypot(u, v, w) || 1); u *= r; v *= r; w *= r;
    bone(n, J[p], J[p + 1], J[p + 2], x, y, z, u, v, w, y * w - z * v, z * u - x * w, x * v - y * u, k);
  }
}

type Kind = 'ski' | 'board' | 'wedge' | 'step' | 'carry' | 'tuck-board';
/** What somebody wears. */
interface Dress { jacket: THREE.Color; yoke: THREE.Color; trousers: THREE.Color; helmet: THREE.Color; gear: THREE.Color; boots: THREE.Color; size: number; child: boolean; kind: Kind; /** 1: the left foot in front, -1: the right one. */ side: number }
/** What the body does right now. */
interface Pose { lean: number; /** How the lean changes: which way the next turn goes. */ next: number; speed: number; /** Turned from the skis towards the valley. */ chest: number; push: number; cross: number; /** How steep the snow is ahead. */ steep: number; time: number; seed: number;
  /** 1: sits on a chair, whose seat is SEAT metres above the snow. */ sit: number; /** 1: leans against the plate of the Poma. */ hold: number; /** 1: stands shoulder to shoulder with others and looks out for the chair. */ tight: number }
const SEAT = 1.08;

/** Arms, chest, head, legs: whoever has set hips, feet and hands is drawn here. t: the way up along the back, s: to the right shoulder, r: from the left foot to the right one. */
function body(L: Dress, tx: number, ty: number, tz: number, sx: number, sy: number, sz: number, rx: number, rz: number, face: number, nod: number, kx: number, ky: number, kz: number, sit: number) {
  const hx = J[HIP], hy = J[HIP + 1], hz = J[HIP + 2];
  // The hips stand between legs and chest.
  let ux = hx - (J[ANKLE] + J[ANKLE + 3]) / 2, uy = hy - (J[ANKLE + 1] + J[ANKLE + 4]) / 2, uz = hz - (J[ANKLE + 2] + J[ANKLE + 5]) / 2; const l = .42 * (1 - sit) / (Math.hypot(ux, uy, uz) || 1);
  ux = tx * .58 + ux * l; uy = ty * .58 + uy * l; uz = tz * .58 + uz * l; const n = 1 / Math.hypot(ux, uy, uz); ux *= n; uy *= n; uz *= n;
  let ax = sx * .55 + rx * .45, ay = sy * .55, az = sz * .55 + rz * .45; const k = ax * ux + ay * uy + az * uz; ax -= k * ux; ay -= k * uy; az -= k * uz; const m = 1 / (Math.hypot(ax, ay, az) || 1); ax *= m; ay *= m; az *= m;
  bone(B.pelvis, hx, hy, hz, ax, ay, az, ux, uy, uz, ay * uz - az * uy, az * ux - ax * uz, ax * uy - ay * ux);
  const cx = hx + ux * .12, cy = hy + uy * .12, cz = hz + uz * .12;
  bone(B.chest, cx, cy, cz, sx, sy, sz, tx, ty, tz, sy * tz - sz * ty, sz * tx - sx * tz, sx * ty - sy * tx);
  const c = Math.cos(face), s = Math.sin(face), p = Math.cos(nod), q = Math.sin(nod);
  bone(B.head, cx + tx * .41, cy + ty * .41, cz + tz * .41, c, 0, s, s * q, p, -c * q, -s * p, q, c * p, L.child ? 1.22 : 1.02);
  for (const i of [0, 3]) {
    const e = i ? 1 : -1, ex = sx * e * .75 - kx * .5, ey = -.75, ez = sz * e * .75 + (kz < 0 ? .5 : 0);
    put(HIPS + i, hx + ax * .095 * e - ux * .02, hy + ay * .095 * e - uy * .02, hz + az * .095 * e - uz * .02); put(SHOULDER + i, cx + tx * .31 + sx * .185 * e, cy + ty * .31 + sy * .185 * e, cz + tz * .31 + sz * .185 * e);
    bend(HIPS + i, ANKLE + i, .43, .41, kx + e * .12, ky, kz, KNEE + i); bend(SHOULDER + i, HAND + i, .29, .31, ex, ey, ez, ELBOW + i);
    limbs(i ? B.thighR : B.thighL, HIPS + i, KNEE + i, ANKLE + i, kx + e * .12, ky, kz); limbs(i ? B.armR : B.armL, SHOULDER + i, ELBOW + i, HAND + i, -ex, -ey, -ez, L.child ? 1.08 : 1);
  }
}

function skier(L: Dress, q: Pose) {
  const still = 1 - smooth(.25, 1.6, q.speed), fast = smooth(4, 9, q.speed), wedge = L.kind === 'wedge' ? 1 : 0, w = wedge * (.27 + .05 * Math.sin(q.time * .9 + q.seed)) * (1 - .55 * still), hard = Math.min(1, Math.abs(q.lean) / .55), { sit, hold, tight } = q, away = 1 - Math.max(sit, hold), seat = SEAT / L.size;
  // Up between two turns, down in the turn.
  const flex = mix(.3 + .55 * hard + .1 * fast, .08, Math.max(still, wedge * .5)) + .012 * Math.sin(q.time * 17 + q.seed) * fast, h = 1 - .4 * flex, tilt = q.lean * (1 - still);
  const idle = still * .03 * Math.sin(q.time * .7 + q.seed * 3) * (1 - tight), stance = wedge ? .19 - .05 * still : .125 + .02 * still, ground = Math.atan(q.cross), edge = tilt * 1.06 - ground * (1 - Math.min(1, Math.abs(tilt) * 3));
  put(HIP, Math.sin(tilt) * h + idle, Math.cos(tilt) * h, (.07 + .16 * flex + .03 * still) - still * h * q.steep - q.push * .1 * Math.max(0, Math.sin(q.time * 3.9 + q.seed)));
  lean(HIP, 0, seat + .02, .06, sit); lean(HIP, 0, .9, .05, hold);
  const lift = L.kind === 'step' ? Math.max(0, Math.sin(q.time * 1.7 + q.seed)) : 0;
  for (const i of [0, 3]) {
    const e = i ? 1 : -1, x = e * stance, ahead = e * Math.sign(tilt) * .07 * hard, up = i ? lift * .13 : 0;
    // The inner ski runs a little ahead, and both lie on their inner edges. On the chair they hang below the knees.
    const roll = edge - e * wedge * .16, ux = Math.sin(roll) * (1 - sit), uy = Math.cos(roll), uz = -.13 * sit, dx = -e * Math.sin(w), dy = -.13 * sit, dz = -Math.cos(w), ox = mix(x, e * .13, sit), oy = mix(x * q.cross + .012 + .05 * Math.abs(Math.sin(roll + ground)), seat - .52, sit), oz = mix(-ahead, -.5, sit);
    lay(i ? B.skiR : B.skiL, ox, oy, oz, dx, dy, dz, ux, uy, uz, L.child ? .94 : 1);
    put(ANKLE + i, ox + ux * .15, oy + up + uy * .15, oz + uz * .15 - (i ? lift * .06 : 0));
    lay(i ? B.footR : B.footL, J[ANKLE + i], J[ANKLE + i + 1], J[ANKLE + i + 2], dx, dy + up * 1.6, dz, ux, uy, uz);
  }
  // The legs lean, the chest stays upright and looks down the valley.
  const a = q.chest * (1 - still), c = Math.cos(a), s = Math.sin(a), side = tilt * .36 + idle, bow = mix(mix(mix(.34 + .42 * flex, .1 + (L.kind === 'step' ? .28 : 0), still) - wedge * .06 + q.push * (.18 + .22 * Math.sin(q.time * 3.9 + q.seed)), -.05, sit), -.1, hold);
  const cs = Math.cos(side), ss = Math.sin(side), cb = Math.cos(bow), sb = Math.sin(bow), sx = c * cs, sy = -ss, sz = s * cs, ux = c * ss, uy = cs, uz = s * ss, tx = ux * cb + s * sb, ty = uy * cb, tz = uz * cb - c * sb;
  const hx = J[HIP], hy = J[HIP + 1], hz = J[HIP + 2], beat = Math.sin(q.time * 3.9 + q.seed);
  for (const i of [0, 3]) {
    const e = i ? 1 : -1, plant = (1 - Math.min(1, Math.abs(q.lean) / .3)) * smooth(.1, .8, q.next * e) * fast;
    const out = mix(mix(.42 + .05 * hard, .33, Math.max(still, q.push)), .2, tight), front = mix(.4 + .1 * plant, .3, still) + q.push * (.12 + .28 * beat), high = mix(.17 - .06 * plant, .2, still) + q.push * .16 * beat + (wedge ? .03 : 0);
    put(HAND + i, hx + sx * out * e + s * front, hy + sy * out * e * .6 + high, hz + sz * out * e - c * front);
    lean(HAND + i, e * .15, seat + .32, -.33, sit); lean(HAND + i, e * .06, 1.2, -.2, hold);
    // Poles trail behind and outwards; standing, they are planted beside the boots.
    let px = mix(e * (.3 + .1 * hard) + s * -.75, e * .06, still), py = mix(-.56 - .1 * plant, -1, still), pz = mix(.86 - 1.05 * plant - q.push * .3, .02, still);
    const l = Math.hypot(px, py, pz), long = 1.14, x = J[HAND + i], y = J[HAND + i + 1], z = J[HAND + i + 2]; px /= l; py /= l; pz /= l;
    // The tip rests on the snow, never in it.
    const deep = Math.min(0, ((x + px * long) * q.cross + .03 - y) / (long - .1)); if (py < deep) { const w = Math.sqrt((1 - deep * deep) / (1 - py * py + 1e-6)); px *= w; pz *= w; py = deep; }
    // Those who sit on the lift hold none, so they go with the seat.
    lay(i ? B.poleR : B.poleL, x, y, z, -px * pz, -py * pz, 1 - pz * pz, -px, -py, -pz, away);
  }
  const watch = still * (.7 * Math.sin(q.time * .31 + q.seed * 5) * smooth(.2, .6, Math.abs(Math.sin(q.time * .13 + q.seed))) * (1 - tight) + tight * 1.15 * (1 - sit));
  body(L, tx, ty, tz, sx, sy, sz, 1, 0, a * 1.15 + watch, .06 + (L.kind === 'step' ? .55 : .1 * (1 - still)), 0, .1 + 2.4 * sit, -1, sit);
  bone(B.board, hx, hy, hz, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0);
}

function boarder(L: Dress, q: Pose) {
  // The board goes ahead, the body stands across it and looks over the shoulder in front.
  const g = L.side, { sit } = q, seat = SEAT / L.size, still = 1 - smooth(.25, 1.6, q.speed), hard = Math.min(1, Math.abs(q.lean) / .55), tilt = q.lean * (1 - still), toes = tilt * g, flex = mix(.35 + .5 * hard, .1, still) + .02 * Math.sin(q.time * 13 + q.seed) * (1 - still), h = .99 - .36 * flex;
  const ground = Math.atan(q.cross), edge = tilt * 1.1 - ground * (1 - Math.min(1, Math.abs(tilt) * 3)), ux = Math.sin(edge) * (1 - sit), uy = Math.cos(edge), t = 1.05 * sit, dx = -Math.sin(t), dz = -Math.cos(t), oy = mix(.012 + .13 * Math.abs(Math.sin(edge + ground)), seat - .51, sit), oz = -.48 * sit;
  lay(B.board, 0, oy, oz, dx, 0, dz, ux, uy, 0);
  put(HIP, Math.sin(tilt) * h - g * (.04 + .1 * flex * (toes < 0 ? 1.5 : .6)), Math.cos(tilt) * h, .03 - still * h * q.steep); lean(HIP, 0, seat + .02, .06, sit);
  // Toes point across the board. Right is behind for those who ride with the left foot in front.
  const fx = -dz * uy * g, fy = (dz * ux) * g, fz = dx * uy * g;
  for (const i of [0, 3]) {
    const e = (i ? 1 : -1) * g; put(ANKLE + i, ux * .13 - dx * e * .27, oy + uy * .13, oz - dz * e * .27);
    lay(i ? B.footR : B.footL, J[ANKLE + i], J[ANKLE + i + 1], J[ANKLE + i + 2], fx + dx * .2 * -e * g, fy, fz + dz * .2 * -e * g, ux, uy, 0);
  }
  const a = g * (Math.PI / 2 - .5 - .25 * hard * (toes < 0 ? 1.6 : .3)) * (1 - sit), c = Math.cos(a), s = Math.sin(a), side = still * .03 * Math.sin(q.time * .7 + q.seed), bow = mix(.16 + .34 * flex + toes * .12, -.05, sit), roll = tilt * .4;
  const cb = Math.cos(bow), sb = Math.sin(bow), n = 1 / Math.hypot(c, s), rx = c * Math.cos(roll) * n, ry = -Math.sin(roll) * c * n, rz = s * n;
  // Up along the back: from upright into the turn, then bowed forward over the toes.
  let tx = Math.sin(roll + side) * cb + s * sb, ty = Math.cos(roll) * cb, tz = -c * sb; const k = tx * rx + ty * ry + tz * rz; tx -= k * rx; ty -= k * ry; tz -= k * rz; const m = 1 / Math.hypot(tx, ty, tz); tx *= m; ty *= m; tz *= m;
  const hx = J[HIP], hy = J[HIP + 1], hz = J[HIP + 2];
  for (const i of [0, 3]) {
    const e = i ? 1 : -1, out = mix(mix(.46 + .06 * hard, .27, still), .2, q.tight), front = mix(.16, .1, still), high = mix(.22 + .1 * Math.sin(q.time * 2.1 + q.seed + i) * (1 - still), -.02, still);
    put(HAND + i, hx + rx * out * e + s * front, hy + ry * out * e + high, hz + rz * out * e - c * front); lean(HAND + i, e * .15, seat + .32, -.33, sit);
  }
  body(L, tx, ty, tz, rx, ry, rz, -dx * g * sit, mix(g, 0, sit), a * .22 * (1 - still) + a * .7 * still, .08, g * .9 * (1 - sit), .1 + 2.4 * sit, mix(-.35, -1, sit), sit);
  for (const b of [B.skiL, B.skiR, B.poleL, B.poleR]) bone(b, hx, hy, hz, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0);
}

/** On foot, with the skis over the right shoulder or the board under the arm. */
function walker(L: Dress, q: Pose) {
  const go = smooth(.1, .8, q.speed), p = q.time * 5.2 + q.seed, bob = .018 * Math.abs(Math.cos(p)) * go;
  put(HIP, .012 * Math.sin(p) * go, .9 + bob, .02);
  for (const i of [0, 3]) {
    const e = i ? 1 : -1, a = p + (i ? Math.PI : 0), z = -.27 * Math.cos(a) * go, up = Math.max(0, Math.sin(a)) * .1 * go, toe = up * .5 - Math.max(0, Math.cos(a)) * .05 * go;
    put(ANKLE + i, e * .1, .12 + up, z + .03); lay(i ? B.footR : B.footL, J[ANKLE + i], J[ANKLE + i + 1], J[ANKLE + i + 2], e * .05, -toe * 6, -1, 0, 1, 0);
  }
  const sway = .05 * Math.sin(p) * go, c = Math.cos(sway), s = Math.sin(sway), bow = .1, hx = J[HIP], hy = J[HIP + 1], hz = J[HIP + 2];
  if (L.kind === 'tuck-board') {
    put(HAND + 3, hx + .33, hy - .06, hz - .08); put(HAND, hx - .27, hy + .02, hz - .1 - .16 * Math.cos(p) * go); lay(B.board, hx + .27, hy + .1, hz - .06, .02, .1, -1, 1, .12, 0);
    for (const b of [B.skiL, B.skiR, B.poleL, B.poleR]) bone(b, hx, hy, hz, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0);
  } else {
    put(HAND + 3, hx + .2, hy + .33, hz - .4); put(HAND, hx - .3, hy + .06, hz - .24 - .1 * Math.cos(p) * go);
    // Base to base on the shoulder, tips ahead and down. Both poles in the other hand, like a stick.
    for (const d of [-1, 1]) lay(d > 0 ? B.skiR : B.skiL, hx + .17 + d * .004, hy + .56, hz + .1, -.05, -.24, -1, d, 0, 0);
    for (const d of [-1, 1]) lay(d > 0 ? B.poleR : B.poleL, J[HAND] + d * .015, J[HAND + 1], J[HAND + 2], 0, .16, 1, -d * .02, 1, -.16);
    bone(B.board, hx, hy, hz, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0);
  }
  body(L, s * Math.sin(bow), Math.cos(bow), -c * Math.sin(bow), c, 0, s, 1, 0, .5 * Math.sin(q.time * .23 + q.seed) * smooth(.3, .8, Math.abs(Math.sin(q.time * .11 + q.seed))), .06, 0, .1, -1, 0);
}
/** Puts figure k of a team into its pose, where stand() has set it up. */
function figure(T: Team, k: number, L: Dress, q: Pose) { E = T.next; O = k * BONES * 16; (L.kind === 'board' ? boarder : L.kind === 'carry' || L.kind === 'tuck-board' ? walker : skier)(L, q); }
/** Where a figure stands, the way it looks, and how steep the snow is along that way. */
function stand(x: number, y: number, z: number, yaw: number, steep: number, size: number) {
  const s = Math.sin(yaw), c = Math.cos(yaw), n = size / Math.sqrt(1 + steep * steep);
  F[0] = c * size; F[1] = 0; F[2] = s * size; F[3] = -s * steep * n; F[4] = n; F[5] = c * steep * n; F[6] = -s * n; F[7] = -steep * n; F[8] = c * n; F[9] = x; F[10] = y; F[11] = z;
}

// ---- Clothes.

const paint = (...c: number[]) => c.map((v) => new THREE.Color(v));
/** The first eleven are those that lifts.ts gives to its passengers, in the same order. */
const JACKETS = paint(0xe0431c, 0xf2b01e, 0x12a3b4, 0x2458cc, 0x86c22c, 0xcf2a6c, 0xf4f1ea, 0xf0741a, 0x6d42b5, 0x3b4450, 0x1f9d63, 0xd8281c, 0x1669c9, 0x0f9c8f, 0x15233f, 0x9c1f2e);
const TROUSERS = paint(0x1f242b, 0x23324f, 0x4b5057, 0x111316, 0x6b5f4c, 0x7a2420, 0x2b2f35, 0x1d4f5a), HELMETS = paint(0x14171b, 0x23262a, 0xe9e9e6, 0x3a3f45, 0x9aa1a8, 0xb9281f, 0x2b5fae), GEAR = paint(0xc4c4c4, 0xd42a20, 0x202327, 0xf2c31a, 0x1b74c4, 0x2fa04a, 0xef6a1a, 0x17a5b0), BOOTS = paint(0x3a3f45, 0xd9d6cf, 0x22262b, 0xb9281f);
/** What the passengers of lifts.ts wear below their jackets. */
const SEATED = { ski: paint(0x1f242b, 0x3a3f45, 0x14171b, 0xc4c4c4), board: paint(0x6b5f4c, 0x2b2725, 0x4a5059, 0xc4c4c4) };
const FACES = paint(0xd9a47e, 0xe0b391, 0xb97a55, 0x8a5a3c, 0xcf9670), GLASS = paint(0xe07a22, 0x2a3540, 0x8fb8d8, 0xc7452b), FIXED = { strap: new THREE.Color(0x1c1f24), rim: new THREE.Color(0x15171a), glove: new THREE.Color(0x1a1c20), sole: new THREE.Color(0x121417), pole: new THREE.Color(0x4a5058), plate: new THREE.Color(0x2a2d32) };
const one = <T>(from: T[], a: number, b: number) => from[Math.floor(hash(a, b, 5) * from.length)];
/** From far away a light jacket is lost against the snow. */
const strong = JACKETS.map((c) => { const l = c.r * .3 + c.g * .6 + c.b * .1; return c.clone().multiplyScalar(l > .3 ? .42 : l > .15 ? .7 : 1); });
function dress(i: number, kind: Kind, jacket: THREE.Color, child = false, size = child ? .66 + .04 * hash(i, 6) : .95 + .09 * hash(i, 7)): Dress {
  return { jacket, yoke: hash(i, 9) < .5 ? jacket.clone().multiplyScalar(.38) : one(TROUSERS, i, 12), trousers: one(TROUSERS, i, 1), helmet: one(HELMETS, i, 2), gear: one(GEAR, i, 3), boots: one(BOOTS, i, 4), size, child, kind, side: 1 };
}
const wear = new Float32Array(CLOTHES * 3), shade = new THREE.Color();
/** The colours of all parts. lift: how far these are already those of a passenger. */
function clothes(id: number, L: Dress, lift = 0) {
  const at = L.kind === 'board' ? SEATED.board : SEATED.ski, set = (c: C, v: THREE.Color, k = 1, to?: THREE.Color) => { shade.copy(v); if (to && lift) shade.lerp(to, lift); shade.multiplyScalar(k).toArray(wear, c * 3); };
  set(C.jacket, L.jacket); set(C.yoke, L.yoke, 1, L.jacket); set(C.side, L.jacket, .6); set(C.trousers, L.trousers, 1, at[0]); set(C.seam, L.trousers, .7, at[0]); set(C.helmet, L.helmet, 1, at[2]); set(C.strap, FIXED.strap); set(C.glass, one(GLASS, id, 21)); set(C.rim, FIXED.rim); set(C.skin, one(FACES, id, 22));
  set(C.buff, L.trousers, .8); set(C.glove, FIXED.glove); set(C.boot, L.boots, 1, at[1]); set(C.sole, FIXED.sole); set(C.gear, L.gear, 1, at[3]); set(C.tip, L.gear, .5, at[3]); set(C.pole, FIXED.pole); set(C.plate, FIXED.plate);
  return wear;
}

// ---- What stands in the way: masts, towers, trees and the walls of houses.

/** Points with the room they need, found by squares of twelve metres. */
class Blocks {
  private cells = new Map<number, number[]>(); private some: number[] = [];
  private key = (i: number, j: number) => (i + 512) * 1024 + j + 512;
  add(x: number, z: number, need: number) { const k = this.key(Math.floor(x / 12), Math.floor(z / 12)), c = this.cells.get(k); if (c) c.push(x, z, need); else this.cells.set(k, [x, z, need]); }
  /** All within so many squares, three numbers each. */
  around(x: number, z: number, n: number) { const { some } = this, a = Math.floor(x / 12), b = Math.floor(z / 12); some.length = 0; for (let i = a - n; i <= a + n; i++) for (let j = b - n; j <= b + n; j++) { const c = this.cells.get(this.key(i, j)); if (c) for (const v of c) some.push(v); } return some; }
  /** How much more room than needed a way leaves, at the narrowest place. */
  gap(p: ArrayLike<number>) {
    let near = 9; for (let i = 0; i < p.length; i += N) { const c = this.around(p[i], p[i + 1], 1); for (let k = 0; k < c.length; k += 3) { const d = Math.hypot(p[i] - c[k], p[i + 1] - c[k + 1]) - c[k + 2]; if (d < near && (i > 12 * N || c[k + 2] === WALL)) near = d; } }
    return near;
  }
}
const POST = 1.9, TREE = 1.5, WALL = 2.6, /** Legs and masts of the lifts, from their edge. */ LEG = 1.5, /** Fences of ropes, lamps, racks for skis, people. */ ROPE = 1;

// ---- The way down: laid out once, a point for every fifth of a second.

/** x, z, half the width of the run there, and how fast one goes compared with the open slope. */
type Way = [x: number, z: number, half: number, pace: number][];
const STEP = .2, N = 7;
/** Numbers of each point: x, z, the way of the skis, lean, turn of the chest, speed, push. */
const YAW = 2, LEAN = 3, CHEST = 4, SPEED = 5, PUSH = 6;
interface Trip { way: Way; speed: number; /** Radius of the turns, and seconds for each. */ radius: number; beat: number; lane: number; /** How far down one rests at the side, and for how long. */ rests: [at: number, long: number][]; /** Where one stops at the foot. */ spot?: P2; wait: number; /** From there on to the queue. */ back: P2[]; seed: number;
  /** Comes off a lift: heading, metres straight on, and the radius of the first turn, to the right or (below 0) to the left. */ launch?: [yaw: number, on: number, r: number] }

/** Lays out a way. It stops for breath every now and then, so that no picture has to wait for it. */
function* trip(t: Trip, blocks: Blocks): Generator<undefined, number[]> {
  const out: number[] = [], w = Math.PI / t.beat, way = t.way.map((p): Way[0] => [...p]), long: number[] = [], dir = (i: number) => Math.atan2(way[i + 1][0] - way[i][0], -(way[i + 1][1] - way[i][1]));
  let [x, z] = way[0], go = dir(0), v = .3, tilt = 0, chest = 0, slip = 0, beat = t.seed * 6.28, i = 0, done = 0, age = 0, near: number[] = [], count = 0, swing = 0, shy = 0;
  const point = (rate: number, push = 0, face = 0) => {
    // As steep as speed and turn ask for, like a bicycle.
    tilt += (clamp(Math.atan((v * rate) / 9.8) * 1.12 + slip * .42 * Math.min(1, v / 4), -.68, .68) - tilt) * .55; chest += (face - chest) * .4; out.push(x, z, go + slip, tilt, chest, v, push); age += STEP;
  };
  const step = () => { x += Math.sin(go) * v * STEP; z -= Math.cos(go) * v * STEP; };
  // From one edge to the other takes its time.
  const move = (want: number, tight: number) => { swing += clamp(clamp(turned(want - go) * 2.6, -tight, tight) - swing, -.34, .34); go += swing * STEP; step(); return swing; };
  /** Keeps away from what stands ahead, on the side where one already is. */
  const dodge = () => {
    if (count++ % 3 === 0) near = blocks.around(x, z, 2).slice();
    let a = 0; const s = Math.sin(go), c = -Math.cos(go);
    for (let k = 0; k < near.length; k += 3) { const px = near[k] - x, pz = near[k + 1] - z, u = px * s + pz * c, r = px * -c + pz * s, wide = near[k + 2] + 2.3; if (u > -1 && u < 20 && r < wide && r > -wide) a += (r > 0 ? -1 : 1) * (1 - Math.abs(r) / (wide + .4)) * Math.min(1, (22 - u) / 11) * 1.3; }
    return shy += (clamp(a, -1.5, 1.5) - shy) * .35;
  };
  /** Swings the skis across and stands. */
  const brake = (side: number, rest: number) => {
    while (v > .12) { v = Math.max(.1, v - 3.6 * STEP); slip += (side * 1.32 - slip) * .3; step(); point(0, 0, -slip * .5); }
    v = 0; for (let k = 0; k < rest; k += STEP) point(0);
  };
  if (t.launch) {
    const [yaw, on, r] = t.launch; go = yaw; v = 3.4; let far = 0; point(0);
    for (let k = 0; k < 90; k++) {
      const left = turned(Math.atan2(way[1][0] - x, -(way[1][1] - z)) - go); if (far > on && Math.abs(left) < .25) break;
      v += clamp(4.3 - v, -STEP, 2.2 * STEP); const rate = far < on ? 0 : v / r; go += rate * STEP; step(); far += v * STEP; point(rate);
    }
    way[0][0] = x; way[0][1] = z; swing = v / r;
  }
  for (let k = 0; k + 1 < way.length; k++) long.push(Math.hypot(way[k + 1][0] - way[k][0], way[k + 1][1] - way[k][1]));
  const rests = [...t.rests], late = age;
  for (let k = 0; k < 2400 && i < long.length; k++) {
    if (k % 24 === 23) yield;
    const a = way[i], b = way[i + 1], d = dir(i), s = Math.sin(d), c = -Math.cos(d), along = (x - a[0]) * s + (z - a[1]) * c, f = clamp(along / long[i], 0, 1); if (along > long[i]) { done += long[i++]; continue; }
    const on = i + 1 < long.length ? d + turned(dir(i + 1) - d) * .5 * smooth(long[i] - 26, long[i], along) : d, was = i ? turned(dir(i - 1) - d) * .5 * (1 - smooth(0, 26, along)) : 0, half = mix(a[2], b[2], f), full = t.speed * mix(a[3], b[3], f);
    const wide = Math.min(1.1, v / (t.radius * w)) * smooth(late, late + 4, age) * Math.min(1, (half + 1) / 8) * (.86 + .28 * hash(Math.floor(beat / Math.PI), t.seed * 999)), off = (x - a[0]) * -c + (z - a[1]) * s, mean = off + ((v * wide) / w) * Math.cos(beat) * .8, aside = rests.length > 0 && done + along > rests[0][0] - 45, lane = aside ? (t.lane > 0 ? 1.05 : -1.05) : t.lane;
    if (rests.length && done + along > rests[0][0]) {
      brake(Math.sin(beat) > 0 ? 1 : -1, rests.shift()![1]);
      // Lets the skis run again.
      for (let q = 0; q < 1.6; q += STEP) { v += 1.5 * STEP; slip *= .72; step(); point(0); }
      slip = swing = 0; continue;
    }
    beat += w * STEP * (.9 + .2 * hash(Math.floor(age / 4), t.seed * 777)); v += clamp(full * (1 - .1 * Math.abs(Math.cos(beat))) - v, -2.4 * STEP, 1.9 * STEP);
    const rate = move(on + was + wide * Math.sin(beat) + clamp((lane * half - mean) * .035, -.5, .5) + dodge(), Math.max(.5, v / 7.4)); point(rate, 0, clamp(turned(on + was - go) * .62, -.6, .6));
  }
  // The last metres to a place of one's own on the flat.
  if (t.spot) {
    for (let k = 0; k < 400; k++) {
      const dx = t.spot[0] - x, dz = t.spot[1] - z, d = Math.hypot(dx, dz); if (d < (v * v) / 7.2 + .4) break;
      v += clamp(Math.min(t.speed * .62, Math.sqrt(6.4 * d)) - v, -2.6 * STEP, STEP); const sway = Math.min(.5, d / 60) * Math.sin(beat); beat += w * STEP;
      point(move(Math.atan2(dx, -dz) + sway + dodge() * .6, v / Math.min(5, Math.max(.6, d * .3))));
    }
    brake(hash(t.seed * 555, 3) < .5 ? 1 : -1, t.wait); go += slip; slip = 0;
  }
  yield; stroll(out, [[x, z], ...t.back], go, 2.7, 1, v, tilt); return out;
}
/** From point to point at an even pace: pushing along on skis, or on foot. Skiers come to the last one still gliding. */
function stroll(out: number[], line: P2[], go: number, pace: number, push: number, v = 0, tilt = 0) {
  let [x, z] = line[0], i = 1;
  for (let k = 0; k < 1800 && i < line.length; k++) {
    const dx = line[i][0] - x, dz = line[i][1] - z, d = Math.hypot(dx, dz), last = i === line.length - 1, past = !last && dx * (line[i + 1][0] - line[i][0]) + dz * (line[i + 1][1] - line[i][1]) < 0 && d < 5; if (past || d < (last ? .3 : push ? 2.5 : 1.2)) { i++; continue; }
    const want = turned(Math.atan2(dx, -dz) - go), rate = clamp(want * 1.8, -1.5, 1.5);
    // Whoever has to turn round does that first.
    v += clamp((Math.abs(want) > 1 ? .5 : last && d < 6 ? Math.min(pace, (push ? CREEP : .5) + d * .2) : pace) - v, -2 * STEP, 1.1 * STEP); go += rate * STEP; x += Math.sin(go) * v * STEP; z -= Math.cos(go) * v * STEP;
    tilt += (clamp(v * rate * .1, -.2, .2) * push - tilt) * .5; out.push(x, z, go, tilt, 0, v, push * Math.min(1, v / 1.2) * (v < 3.2 ? 1 : 0));
  }
}
/** How fast one glides into the queue. */
const CREEP = 1.9;

// ---- The lifts: the same numbers as in src/landmarks/lifts.ts, so that both know who sits where and when.

const SPACING = { six: 39, three: 24, poma: 24 }, FILLS: Record<number, number[]> = { 6: [0b111111, 0b110011, 0b011110], 3: [0b111, 0b101, 0b110] };
/** Somebody on the way up. sx: how far to the side of the middle of the chair. */
interface Guest { kind: 'ski' | 'board'; jacket: number; size: number; sx: number; yaw: number }
class Lift {
  readonly at: P2; readonly way: P2; readonly yaw: number; readonly long: number; readonly seats: number; readonly half: number; private count: number; private lap: number; private rate = 3.4;
  /** Where on the way passengers appear and are gone again, and how far they are behind the grip. */ readonly first: number; readonly last: number; readonly lag: number; readonly id: number; private static made = 0;
  constructor(centre: P2, a: P2, b: P2, readonly what: 'six' | 'three' | 'poma') {
    const from = originAt(...a), [ex, ez] = toLocal(from, ...b); this.id = Lift.made++; this.at = toLocal(originAt(...centre), ...a); this.long = Math.hypot(ex, ez); this.way = [ex / this.long, ez / this.long]; this.yaw = Math.atan2(ex, -ez);
    this.seats = what === 'six' ? 6 : what === 'three' ? 3 : 1; this.half = what === 'poma' ? 1.2 : 2.55; this.count = Math.ceil(this.long / SPACING[what]) * 2; this.lap = 2 * (this.long + Math.PI * this.half);
    this.first = what === 'poma' ? 4 : .5; this.last = this.long - (what === 'six' ? 4 : what === 'three' ? 12 : 7); this.lag = what === 'poma' ? 1.5 : 0;
  }
  /** Chair m, counted in the order in which they come: how far it is on its way up at this moment. */
  gone(m: number, time: number) { const n = Math.ceil(m / this.count); return (n * this.count - m) / this.count * this.lap + time * this.rate - n * this.lap; }
  /** When it has come so far. */
  when(m: number, far: number) { return (m / this.count * this.lap + far) / this.rate; }
  /** The first one that comes to this place after that time. */
  next(time: number, far: number) { return Math.floor((time * this.rate - far) / this.lap * this.count) + 1; }
  /** Which seats are taken, one bit each. */
  full(m: number) { const n = Math.ceil(m / this.count), who = hash(n * this.count - m, n, 5); return who >= .67 ? 0 : this.what === 'poma' ? 1 : FILLS[this.seats][Math.floor(who / .67 * 3)]; }
  guest(m: number, i: number): Guest {
    const n = Math.ceil(m / this.count), j = n * this.count - m, k = this.what === 'poma' ? j : j * 7 + i, h = (q: number) => hash(k, n, q);
    return { kind: this.what === 'six' && h(1) > .74 ? 'board' : 'ski', jacket: Math.floor(h(3) * 11), size: this.what === 'poma' ? .94 + .1 * h(2) : (this.what === 'three' ? .84 : .93) + .11 * h(2), sx: this.what === 'poma' ? 0 : (i + .5 - this.seats / 2) * .52 + (h(8) - .5) * .05, yaw: this.what === 'poma' ? 0 : (h(9) - .5) * .16 };
  }
  /** A place beside the lift: to the right of the cable as one goes up, and along it. */
  spot(u: number, v: number): P2 { return [this.at[0] + this.way[0] * v - this.way[1] * u, this.at[1] + this.way[1] * v + this.way[0] * u]; }
  /** Where a passenger is after so many metres, before the first metre on the way around the wheel. */
  seat(far: number, sx: number): P3 { const s = far - this.lag; if (s >= 0) return [...this.spot(this.half + sx, s), this.yaw]; const a = s / this.half; return [...this.spot((this.half + sx) * Math.cos(a), (this.half + sx) * Math.sin(a)), this.yaw - a]; }
  /** Height of the floor on which passengers would stand, at the foot and where they get off. At the top of Barrows the cable follows the crest before the last wheel. */
  floor(land: Land, top: boolean): number | null {
    let h = land(...this.spot(0, top ? this.long : 0)); if (h === null) return h; h += 4.1;
    if (top && this.what === 'three') for (let s = this.long - 20; s < this.long - 11; s += 1.5) h = Math.max(h, (land(...this.spot(this.half, s)) ?? -1e4) + 3.75);
    return h - 3.02 - SEAT;
  }
}
/** Where people wait for a lift. */
interface Queue { lift: Lift; /** The middle of the first row, and the way they look. */ front: P2; yaw: number; /** From row to row, and from lane to lane. */ gap: number; wide: number; /** Seconds before the chair when a row sets off for the line, and how long it takes. */ go: number; walk: number; /** Where the line is, along the cable. */ line: number }
const DEEP = 12;
const queue = (lift: Lift, front: P2, look: number, more: Omit<Queue, 'lift' | 'front' | 'yaw'>): Queue => ({ lift, front: lift.spot(...front), yaw: look * RAD, ...more });
/** So far behind the first row, and so far to the right of its middle. */
const behind = (q: Queue, d: number, r = 0): P2 => [q.front[0] - Math.sin(q.yaw) * d + Math.cos(q.yaw) * r, q.front[1] + Math.cos(q.yaw) * d + Math.sin(q.yaw) * r];

// ---- Everybody.

type Land = (x: number, z: number) => number | null;
/** Somebody with a way of their own, or with a fixed place. */
interface One {
  id: number; look: Dress; /** Counts up when they wear something else. */ worn: number; night: boolean; seed: number;
  /** Lays out the way; each try has another rhythm. */ plan?: (k: number) => Trip; tries: number; best: number[]; room: number; work?: Generator<undefined, number[]>; path?: Float32Array; /** How much of a round is over at the start. */ phase: number;
  /** The lift from which they come, and the queue to which they go. Without them they come and go while nobody looks. */ from?: Lift; to?: Queue;
  /** On foot, round and round. */ loop?: number[]; place?: [x: number, z: number, yaw: number]; /** Behind whom, and as which one. */ after?: One; nth: number; far?: Float32Array;
  /** When this round began, and the chairs it begins and ends with. */ since: number; off?: [m: number, seat: number, g: Guest]; on?: [m: number, seat: number, g: Guest]; /** When they come to the end of the queue. */ come: number; keys: number[];
  /** This picture: numbers of S, how far to step aside, distance. Then what is kept from the last one: how far they have stepped, and so on. */ now: Float64Array; x: number; z: number; d: number; aside: Float64Array; was: Float64Array; seen: number; ground: Float64Array; team?: Team; slot: number; dressed: number; blend: number;
}
const somebody = (id: number, look: Dress, more: Partial<One>): One => ({ id, look, worn: 0, night: id % 3 === 0, seed: id * 1.7, tries: 0, best: [], room: -99, phase: 0, nth: 0, since: NaN, come: 0, keys: [], now: new Float64Array(11), x: 0, z: 0, d: 0, aside: new Float64Array(2), was: new Float64Array(4), seen: -9, ground: new Float64Array(3).fill(NaN), slot: -1, dressed: -1, blend: 0, ...more });
interface Hill { people(): One[]; posts: P2[]; ways: Way[]; /** How many with all details, how many plainer ones. */ near: number; mid: number }

/** What one does right now: the numbers of a point, then: sits, holds the plate, stands in the line, and metres above the snow. */
const S = new Float64Array(11), SIT = 7, HOLD = 8, TIGHT = 9, ABOVE = 10;
/** Reads a way at a time, smoothly between its points. False: before its start or after its end. */
function read(p: ArrayLike<number>, t: number): boolean {
  const n = p.length / N, u = t / STEP, i = Math.floor(u), f = u - i; if (i < 0 || i + 1 >= n) return false;
  const a = Math.max(0, i - 1) * N, b = i * N, c = (i + 1) * N, d = Math.min(n - 1, i + 2) * N;
  for (let k = 0; k < 2; k++) { const q = p[b + k], r = p[c + k], g = (r - p[a + k]) / 2, h = (p[d + k] - q) / 2; S[k] = q + f * (g + f * (3 * (r - q) - 2 * g - h + f * (2 * (q - r) + g + h))); }
  for (let k = 2; k < N; k++) S[k] = p[b + k] + (p[c + k] - p[b + k]) * f;
  S[SIT] = S[HOLD] = S[TIGHT] = S[ABOVE] = 0; return true;
}
const lasts = (p: One) => (p.path!.length / N - 1) * STEP;

/** Beyond these metres nobody notices when somebody comes or goes. */
const BLIND = 330;
/** So many seconds snow stays in the air. */
const LIFE = .5;
class Crowd {
  readonly group = new THREE.Group(); private on = true; people: One[] = []; readonly fine: Team; readonly mid: Team; readonly dots = new Dots(72); readonly spray = new Spray(260); private here: One[] = [];
  private land: Land | null = null; private local: Land = () => null; private blocks = new Blocks(); private tiles = new Map<string, { data: unknown; trees: unknown; points: number[]; sum: number }>(); private known = -1; private others = 0; private ready = false; private beside = new Set<number>(); todo: One[] = []; private frame = 0; private time = 0;
  /** Seats that are spoken for, and when their owner comes to the queue. */ private taken = new Map<number, number>(); private floors = new Map<string, number>();
  private eye = new THREE.Vector3(0, 1.7, 0); private lens = new THREE.Matrix4(); private filmed = false; /** Points of the picture for somebody of one metre, one metre away: as last drawn, and calmed. */ private drawn = 0; private points = 900; /** The lamps on the slopes, and how much brighter they make the snow. */ private lamps: [THREE.Object3D, THREE.Color][] = [];
  constructor(private hill: Hill, private root: THREE.Object3D) {
    this.fine = new Team(true, hill.near); this.mid = new Team(false, hill.mid); this.group.add(this.fine.mesh, this.mid.mesh, this.dots.mesh, this.spray.mesh);
    this.fine.mesh.onBeforeRender = (r, _s, camera) => { if (!(camera instanceof THREE.PerspectiveCamera)) return; if (r) this.drawn = Math.max(this.drawn, (r.getRenderTarget()?.height ?? r.domElement.height) * camera.projectionMatrix.elements[5] / 2); const p = this.root.position; this.eye.setFromMatrixPosition(camera.matrixWorld).sub(p); this.lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(new THREE.Matrix4().makeTranslation(p)); this.spray.face(camera); this.filmed = true; };
    root.add(this.group);
    for (const w of hill.ways) for (let i = 1; i < w.length; i++) { const [a, b, r] = w[i - 1], [c, d, q] = w[i], n = Math.ceil(Math.hypot(c - a, d - b) / 16), far = Math.ceil((Math.max(r, q) + 26) / 24); for (let k = 0; k <= n; k++) { const x = Math.floor(mix(a, c, k / n) / 24), z = Math.floor(mix(b, d, k / n) / 24); for (let u = -far; u <= far; u++) for (let v = -far; v <= far; v++) this.beside.add((x + u + 512) * 1024 + z + v + 512); } }
    this.sheet();
  }
  /** Every pose side by side on flat ground, for the pictures of the model. */
  private sheet() {
    const all: [Kind, Partial<Pose>, boolean?][] = [['ski', { lean: .52, next: 0, speed: 9, chest: -.3 }], ['ski', { lean: -.52, speed: 9, chest: .3 }], ['ski', { lean: .05, next: 1, speed: 8 }], ['board', { lean: .45, speed: 8 }], ['board', { lean: -.45, speed: 8 }], ['wedge', { lean: .1, speed: 2.5 }, true], ['ski', { speed: 0 }], ['step', { speed: 0, seed: 1.9 }], ['ski', { speed: 2.4, push: 1 }], ['carry', { speed: 1.2 }], ['tuck-board', { speed: 1.2 }], ['ski', { sit: 1 }]];
    all.slice(0, this.fine.many).forEach(([kind, q, child], i) => { const l = dress(i + 3, kind, JACKETS[i % 11], child); stand((i - 5.5) * 1.75, 0, (i % 2) * .9, 0, 0, l.size); this.fine.who[i] = i; this.fine.dress(i, clothes(i, l)); figure(this.fine, i, l, { ...REST, time: 3.3, seed: i, ...q }); });
    [[2, 11.6], [0, 13]].forEach(([i, x], k) => { const [kind, q] = all[i], l = dress(i, kind, JACKETS[i + 2]); stand(x, 0, 0, 0, 0, 1); this.mid.who[k] = i; this.mid.dress(k, clothes(i, l)); figure(this.mid, k, l, { ...REST, time: 3.3, seed: i, ...q }); });
    stand(-11.6, 0, 0, 0, 0, 1); this.dots.add(1, strong[3], 0, 1);
    this.fine.done(); this.mid.done(); this.dots.done(); this.puff(0);
  }
  private puff(night: number) { for (let i = 0; i < 12; i++) this.spray.add(i % 4 === 3, -12.2 - i * .13, .08 + .03 * i, .4, .1 + .022 * i, .85 - .06 * i, -1.5, .7, 0, i % 2 > 0); this.spray.done(night); }
  fit(land: Land) { this.land = land; const { x, y, z } = this.root.position; this.local = (a, b) => { const h = land(a + x, b + z); return h === null ? null : h - y; }; this.floors.clear(); }

  /** Trees come from photos and maps, walls from the map, square by square. One square with each picture. */
  see(x: number, z: number, world: World) {
    this.on = world.region.snow > 0 && Math.hypot(x, z) < 1300; this.group.visible = this.on; if (!this.filmed) this.eye.set(x, 2, z); if (!this.on || (world.version === this.known && world.bystanders.length === this.others)) return;
    const X = this.root.position.x, Z = this.root.position.z, near = (u: number, v: number) => this.beside.has((Math.floor(u / 24) + 512) * 1024 + Math.floor(v / 24) + 512);
    /** A wall is a row of points. */
    const wall = (to: number[], a: number, b: number, c: number, d: number, need = WALL) => { if (!near(a, b) && !near(c, d)) return; const n = Math.ceil(Math.hypot(c - a, d - b) / 1.6); for (let k = 0; k <= n; k++) to.push(mix(a, c, k / n), mix(b, d, k / n), need); };
    if (!this.tiles.has('models')) { const s = world['bodies'], points: number[] = []; for (let i = 0; i + 3 < s.length; i += 4) wall(points, s[i] - X, s[i + 1] - Z, s[i + 2] - X, s[i + 3] - Z, Math.hypot(s[i + 2] - s[i], s[i + 3] - s[i + 1]) < 2.3 ? LEG : WALL); this.tiles.set('models', { data: null, trees: null, points, sum: points.length }); return; }
    // What others put around the stations: fences, lamps, racks.
    if (world.bystanders.length !== this.others) { this.others = world.bystanders.length; const points: number[] = []; for (const { bodies: b } of world.bystanders) for (let i = 0; i + 2 < b.length; i += 3) if (near(b[i] - X, b[i + 1] - Z)) points.push(b[i] - X, b[i + 1] - Z, b[i + 2] + ROPE); this.tiles.set('others', { data: null, trees: null, points, sum: 0 }); this.ready = false; this.known = -1; return; }
    for (const [key, { data: d }] of world.tiles) {
      const had = this.tiles.get(key); if (had?.data === d && had.trees === d.trees) continue;
      const points: number[] = [], { solid: s, trees: t } = d; let sum = 0;
      for (let k = 0; k + 5 < t.length; k += 6) { const u = t[k] - X, v = t[k + 2] - Z; if (near(u, v)) points.push(u, v, TREE); }
      for (let k = 0; k < d.fixed; k += 4) wall(points, s[k] - X, s[k + 1] - Z, s[k + 2] - X, s[k + 3] - Z);
      for (let k = 0; k < points.length; k++) sum += points[k] * (k % 7 + 1);
      this.tiles.set(key, { data: d, trees: d.trees, points, sum }); if (Math.abs((had?.sum ?? 0) - sum) > .01) this.ready = false; return;
    }
    for (const key of this.tiles.keys()) if (key !== 'models' && key !== 'others' && !world.tiles.has(key)) this.tiles.delete(key);
    this.known = world.version; if (this.ready) return;
    // Everything near the runs is known now. Whoever has a way that is still free keeps it.
    this.ready = true; const b = this.blocks = new Blocks(); for (const [u, v] of this.hill.posts) b.add(u, v, POST); for (const { points: p } of this.tiles.values()) for (let k = 0; k < p.length; k += 3) b.add(p[k], p[k + 1], p[k + 2]);
    if (!this.people.length) { this.people = this.hill.people(); for (const t of [this.fine, this.mid]) for (let k = 0; k < t.many; k++) t.leave(k); }
    for (const p of this.people) if (p.plan && !this.todo.includes(p)) this.todo.push(p);
  }
  /** Goes on with the ways that are not laid out yet, for a short while. */
  private lay(until: number) {
    do {
      const p = this.todo[0]; if (p.path) { if (this.blocks.gap(p.path) > -.2) { this.todo.shift(); continue; } this.free(p); p.path = undefined; p.tries = 0; p.room = -99; }
      p.work ??= trip(p.plan!(p.tries++), this.blocks); let r = p.work.next(); while (!r.done && performance.now() < until) r = p.work.next(); if (!r.done) return;
      // One rhythm after the other, until the way keeps clear of everything.
      p.work = undefined; const room = this.blocks.gap(r.value); if (room > p.room) { p.room = room; p.best = r.value; } if (p.room < (p.tries < 8 ? .5 : 0) && p.tries < 30) continue;
      this.todo.shift(); if (p.room < -.4) continue; // no way past a wall: they stay at home
      const a = p.path = new Float32Array(p.best); p.best = []; if (p.far) { const n = a.length / N, far = p.far = new Float32Array(n); for (let i = 1; i < n; i++) far[i] = far[i - 1] + Math.hypot(a[i * N] - a[i * N - N], a[i * N + 1] - a[i * N + 1 - N]); }
      // Some already wait for the lift when one arrives.
      this.begin(p, this.time - p.phase * (lasts(p) + (p.to ? 45 : 4)));
    } while (this.todo.length && performance.now() < until);
  }

  // ---- who comes, who goes

  /** Whether the camera does not see this place, or is so far away that it makes no difference. */
  private unseen(x: number, y: number, z: number, blind = BLIND) {
    if (Math.hypot(x - this.eye.x, y - this.eye.y, z - this.eye.z) > blind) return true; if (!this.filmed) return false;
    const e = this.lens.elements, w = e[3] * x + e[7] * y + e[11] * z + e[15]; return w < -3 || Math.abs(e[0] * x + e[4] * y + e[8] * z + e[12]) > w * 1.08 + 4 || Math.abs(e[1] * x + e[5] * y + e[9] * z + e[13]) > w * 1.08 + 4;
  }
  private key(l: Lift, m: number, seat: number, top = false) { return ((m * 8 + seat) * 8 + l.id) * 2 + (top ? 1 : 0); }
  private free(p: One) { for (const k of p.keys) this.taken.delete(k); p.keys.length = 0; p.since = NaN; p.on = p.off = undefined; }
  private wears(p: One, g: Guest) { const old = p.look; p.look = { ...dress(p.id, g.kind, JACKETS[g.jacket], false, g.size), trousers: g.kind === 'board' && old.kind !== 'board' ? one(TROUSERS, p.id + 7, 1) : old.trousers }; p.worn++; }
  /** A round begins at that time. shown: somebody may be watching how it begins. */
  private begin(p: One, time: number, shown = false) {
    this.free(p); let g: Guest | undefined;
    if (p.from) {
      if (shown) { const l = p.from; for (let m = l.next(time, l.last), k = 0; k < 4 && !p.off; k++, m++) for (let i = 0; i < l.seats && !p.off; i++) if (l.full(m) >> i & 1 && !this.taken.has(this.key(l, m, i, true))) p.off = [m, i, l.guest(m, i)]; if (!p.off) return; this.take(p, this.key(l, p.off[0], p.off[1], true), 0); time = l.when(p.off[0], l.last); g = p.off[2]; }
      else p.off = [-1, 0, { kind: 'ski', jacket: 0, size: 1, yaw: 0, sx: (hash(p.id, Math.round(time), 3) - .5) * (p.from.seats - 1) * .52 }];
    }
    p.since = time;
    if (p.to) {
      // The first chair with an empty seat, once they have come to the front of the queue. If it is watched, rather one for somebody in the same jacket.
      const q = p.to, l = q.lift, come = time + lasts(p); let on: One['on'];
      for (let m = l.next(Math.max(come + DEEP / CREEP + q.go + .6, this.time + 1), l.first), k = 0, rows = 0; k < 24 && rows < 2; k++, m++) { let some = false; for (let i = 0; i < l.seats; i++) if (l.full(m) >> i & 1 && !this.taken.has(this.key(l, m, i)) && this.fair(l, m, i, come)) { const v = l.guest(m, i); some = true; if (!on || (g && v.jacket === g.jacket && v.kind === g.kind && (on[2].jacket !== g.jacket || on[2].kind !== g.kind))) on = [m, i, v]; } if (some) { rows++; if (!g) break; } }
      if (!on) { this.free(p); p.phase = time + 3; return; } p.on = on; p.come = come; this.take(p, this.key(l, on[0], on[1]), come); g ??= on[2];
    }
    if (g) this.wears(p, g); else if (p.from) { p.look = dress(p.id + 100 * Math.round(time), hash(p.id, Math.round(time)) < .26 ? 'board' : 'ski', one(JACKETS, p.id, Math.round(time))); p.look.side = hash(p.id, 8) < .7 ? 1 : -1; p.worn++; }
  }
  private take(p: One, key: number, come: number) { this.taken.set(key, come); p.keys.push(key); }
  /** Nobody overtakes in a lane: who comes first also goes first, and never two come at once. */
  private fair(l: Lift, m: number, seat: number, come: number) { for (const o of this.people) if (o.on && o.to!.lift === l && o.on[1] === seat && (o.on[0] < m !== o.come < come || Math.abs(o.come - come) < 1.5)) return false; return true; }
  /** Who has gone up starts again, and who stands at the foot goes when nobody looks. */
  private rounds(time: number) {
    for (const p of this.people) {
      if (!p.path || p.after || p.loop) continue;
      if (p.since === p.since) {
        const over = time - p.since - lasts(p);
        if (p.on) {
          if (p.to!.lift.gone(p.on[0], time) > p.to!.lift.first) { this.free(p); p.phase = time + 6 * hash(p.id, p.on ? 1 : Math.round(time)); }
          // Out of sight they change into what they have to wear on the lift.
          else if (time > p.since + 6 && (p.look.jacket !== JACKETS[p.on[2].jacket] || p.look.kind !== p.on[2].kind)) { if (this.unseen(p.now[0], p.ground[0] || 0, p.now[1], 220)) this.wears(p, p.on[2]); }
          continue;
        }
        if (over < 0 || !this.gone(p, over)) continue; this.free(p); p.phase = time + 5 * hash(p.id, Math.round(time));
      }
      if (time < p.phase && p.phase - time < 60) continue;
      const a = p.path, y = this.local(a[0], a[1]) ?? 0;
      if (p.from) { const seen = !this.unseen(a[0], y, a[1], 260); this.begin(p, time, seen); } else if (this.unseen(a[0], y, a[1])) this.begin(p, time);
    }
  }
  /** Whether nobody sees somebody who has come to the end of their way, nor those behind. */
  private gone(p: One, over: number) { if (over < 2) return false; const a = p.path!, n = a.length - N, y = p.ground[0] || 0; return this.unseen(a[n], y, a[n + 1]) && (!p.far || this.unseen(a[n - 60 * N], y, a[n + 1 - 60 * N])); }

  // ---- where everybody is

  private floor(l: Lift, top: boolean) { const k = `${l.id}${top}`, had = this.floors.get(k); if (had !== undefined) return had; const h = l.floor(this.local, top); if (h !== null) this.floors.set(k, h); return h; }
  /** Finds where somebody is now. */
  private at(p: One, time: number): boolean {
    if (p.place) { S.fill(0); S[0] = p.place[0]; S[1] = p.place[1]; S[2] = p.place[2]; return true; }
    if (p.loop) { const long = (p.loop.length / N - 1) * STEP; return read(p.loop, (time + p.phase * long) % long); }
    const lead = p.after ?? p, path = lead.path; if (!path || lead.since !== lead.since) return false; const t = time - lead.since, end = lasts(lead); if (t < 0) return false;
    if (lead.far) return this.school(p, lead, t);
    if (t >= end) { if (p.on) return this.wait(p, time, lead.since + end); read(path, end - 1e-6); S[SPEED] = 0; return true; }
    read(path, t);
    // Each one steers for their own lane of the queue.
    if (p.on && t > end - 7) { const q = p.to!, u = (p.on[1] - (q.lift.seats - 1) / 2) * q.wide * smooth(end - 7, end - 1, t); S[0] += Math.cos(q.yaw) * u; S[1] += Math.sin(q.yaw) * u; }
    if (p.off && t < 13) {
      // Six get off side by side, and each one finds their own line.
      const l = p.from!, g = p.off[2], u = g.sx * (1 - smooth(2, 13, t)), w = 1 - smooth(0, .6, t); S[0] += Math.cos(S[YAW]) * u; S[1] += Math.sin(S[YAW]) * u; S[YAW] += g.yaw * w; S[l.what === 'poma' ? HOLD : SIT] = w; if (l.what === 'poma') return true;
      const h = this.floor(l, true), y = this.local(S[0], S[1]); if (h !== null && y !== null) S[ABOVE] = Math.max(0, h - y) * (1 - smooth(0, 1.1, t));
    }
    return true;
  }
  /** In the queue, on the way to the line, in the line, and onto the chair. come: when they came to the end of the queue. */
  private wait(p: One, time: number, come: number): boolean {
    const q = p.to!, l = q.lift, [m, seat, g] = p.on!, far = l.gone(m, time); if (far > l.first) return false;
    const leave = l.when(m, l.first) - q.go, lane = (seat - (l.seats - 1) / 2) * q.wide, along = (t: number) => {
      // Those ahead in the same lane, and whether they have gone on.
      let rows = 0; for (let k = m - 1; k > m - 24 && l.when(k, l.first) > come; k--) { const c = this.taken.get(this.key(l, k, seat)); if (c !== undefined && c < come) { const s = l.when(k, l.first) - q.go; rows += 1 - smooth(s + .3, s + 2.4, t); } }
      const a = rows * q.gap, b = DEEP - CREEP * (t - come), h = clamp(.5 + (b - a) / 1.4, 0, 1); return mix(a, b, h) + .7 * h * (1 - h);
    };
    S.fill(0);
    if (time < leave) {
      const d = Math.max(0, along(time)), v = (d - Math.max(0, along(time + .1))) * 10, [x, z] = behind(q, d, lane); S[0] = x; S[1] = z; S[YAW] = q.yaw; S[SPEED] = v; S[PUSH] = smooth(.4, 1, v) * .7; S[TIGHT] = .55 * smooth(7, 5, d); return true;
    }
    // A bow from the row to the place in the line.
    const from = behind(q, Math.max(0, along(leave)), lane), to = l.spot(l.half + g.sx, q.line), [ax, az] = from, bx = to[0] - ax, bz = to[1] - az, long = Math.hypot(bx, bz), t = clamp((time - leave) / q.walk, 0, 1), e = t * t * (3 - 2 * t), f = 1 - e, k = 3 * long / 3, ux = Math.sin(q.yaw) * k, uz = -Math.cos(q.yaw) * k, vx = Math.sin(l.yaw) * k, vz = -Math.cos(l.yaw) * k;
    const dx = 6 * e * f * bx + (1 - 4 * e + 3 * e * e) * ux + (3 * e * e - 2 * e) * vx, dz = 6 * e * f * bz + (1 - 4 * e + 3 * e * e) * uz + (3 * e * e - 2 * e) * vz, v = Math.hypot(dx, dz) * 6 * t * (1 - t) / q.walk;
    S[0] = ax + e * e * (3 - 2 * e) * bx + e * f * f * ux - e * e * f * vx; S[1] = az + e * e * (3 - 2 * e) * bz + e * f * f * uz - e * e * f * vz; S[YAW] = Math.atan2(dx, -dz); S[SPEED] = v; S[PUSH] = smooth(.4, 1, v) * .7; S[TIGHT] = mix(.55, 1, e);
    // The chair comes from behind and takes them along.
    const w = smooth(l.first - (l.what === 'poma' ? 2.4 : 1.8), l.first, far);
    if (w > 0) { const [x, z, yaw] = l.seat(far, g.sx); S[0] = mix(S[0], x, w); S[1] = mix(S[1], z, w); S[YAW] += turned(yaw + g.yaw - S[YAW]) * w; S[l.what === 'poma' ? HOLD : SIT] = w; const h = this.floor(l, false), y = this.local(S[0], S[1]); if (h !== null && y !== null && l.what !== 'poma') S[ABOVE] = Math.max(0, h - y) * w; }
    return true;
  }
  /** A class behind its teacher: a second and a half from one to the next, and closer together where they wait. */
  private school(p: One, lead: One, t: number): boolean {
    const far = lead.far!, end = far.length - 1, all = far[end], first = Math.min(all, 14), start = this.find(far, first) * STEP, k = p.nth, run = (s: number) => { const u = (start + Math.max(0, s)) / STEP; if (u >= end) return all; const i = Math.floor(u); return far[i] + (far[i + 1] - far[i]) * (u - i); };
    // Each one keeps behind the one in front.
    const where = (s: number) => { let w = run(s); for (let i = 1; i <= k; i++) { const a = run(s - i * 1.45), b = w - 1.95, h = clamp(.5 + (b - a) / 1.6, 0, 1); w = mix(b, a, h) - .8 * h * (1 - h); } return Math.max(.01, w); }, s = t - 6, w = where(s);
    if (!read(lead.path!, Math.min(end - 1e-4, this.find(far, w)) * STEP)) return false; S[SPEED] = Math.max(0, (w - where(s - .25)) * 4); S[LEAN] *= Math.min(1, S[SPEED] / 2); return true;
  }
  /** At which point of a way so many metres are behind one. */
  private find(far: Float32Array, w: number) { let a = 0, b = far.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (far[m] < w) a = m; else b = m; } return a + clamp((w - far[a]) / Math.max(1e-6, far[b] - far[a]), 0, 1); }

  // ---- each picture

  move(time: number, night: number) {
    const soon = clamp((time - this.time) * 3.5, 0, 1); this.time = time; if (!this.land) this.puff(night); if (!this.land || !this.on || !this.people.length) return; if (this.todo.length && this.ready) this.lay(performance.now() + .35);
    const { eye, fine, mid, here } = this, frame = ++this.frame, late = night > .5; this.rounds(time); here.length = 0;
    if (this.drawn) { this.points += (this.drawn - this.points) * .1; this.drawn = 0; }
    if (frame % 30 === 1) this.lamps = night < .02 ? [] : (this.root.parent?.children ?? []).flatMap((o): [THREE.Object3D, THREE.Color][] => { const pool = o.userData.lit && o.children.find((m) => m.userData.light === 1); return pool ? [[o, ((pool as THREE.Mesh).material as THREE.MeshBasicMaterial).color]] : []; });
    for (const p of this.people) {
      if ((!p.night && late) || !this.at(p, time)) { this.off(p); continue; }
      p.now.set(S); p.x = p.z = 0; here.push(p);
    }
    // Two who come close make room for each other, but not in the queue.
    for (let i = 1; i < here.length; i++) for (let j = 0; j < i; j++) {
      const a = here[i], b = here[j], dx = a.now[0] - b.now[0], dz = a.now[1] - b.now[1]; if (dx > 2.6 || dx < -2.6 || dz > 2.6 || dz < -2.6 || (a.after ?? a) === (b.after ?? b)) continue;
      const d = Math.hypot(dx, dz), f = d < 2.6 ? (2.6 - d) * .36 / (d + .1) * this.loose(a, time) * this.loose(b, time) : 0; a.x += dx * f; a.z += dz * f; b.x -= dx * f; b.z -= dz * f;
    }
    let n = 0;
    for (const p of here) {
      const e = p.aside, k = p.seen === frame - 1 ? soon : 1; e[0] += (p.x - e[0]) * k; e[1] += (p.z - e[1]) * k;
      const x = p.now[0] += e[0], z = p.now[1] += e[1], g = p.ground, y = this.local(x, z); if (y === null) { this.off(p); continue; }
      const d = p.d = Math.hypot(x - eye.x, y - eye.y, z - eye.z); g[0] = y;
      // How steep it is changes slowly, so for most this can wait a few pictures.
      if (g[1] !== g[1] || d < 60 || (frame + p.id) % 5 === 0) { const e = this.local(x + .8, z), s = this.local(x, z + .8); if (e === null || s === null) { this.off(p); continue; } const k = g[1] !== g[1] ? 1 : .4; g[1] = mix(g[1] === g[1] ? g[1] : 0, (e - y) / .8, k); g[2] = mix(g[2] === g[2] ? g[2] : 0, (s - y) / .8, k); }
      if (this.filmed && d > 25 && this.unseen(x, y, z, 1e9)) { this.off(p); p.seen = frame; p.was[0] = x; p.was[1] = y; p.was[2] = z; p.was[3] = p.now[YAW]; continue; }
      here[n++] = p;
    }
    here.length = n;
    // The nearest are drawn with all details. Whoever already is keeps that a little longer.
    for (const p of here) p.d -= p.team === fine ? 5 : 0; here.sort((a, b) => a.d - b.d);
    here.forEach((p, i) => { const want = i < fine.many && p.d < 70 ? fine : i < fine.many + mid.many - 2 && p.d < 255 ? mid : undefined; if (want !== p.team) this.off(p); });
    here.forEach((p, i) => { if (!p.team) { const want = i < fine.many && p.d < 70 ? fine : i < fine.many + mid.many - 2 && p.d < 255 ? mid : undefined, k = want?.place() ?? -1; if (want && k >= 0) { want.who[k] = p.id; p.team = want; p.slot = k; p.dressed = -1; } } });
    for (const p of here) {
      S.set(p.now); const x = S[0], z = S[1], y = p.ground[0] + S[ABOVE], yaw = S[YAW], w = p.was, l = p.look, on = p.seen === frame - 1 && Math.abs(x - w[0]) + Math.abs(z - w[2]) < 3;
      if (on) { D[0] = x - w[0]; D[1] = y - w[1]; D[2] = z - w[2]; D[3] = turned(yaw - w[3]); } else D.fill(0);
      w[0] = x; w[1] = y; w[2] = z; w[3] = yaw; p.seen = frame;
      const s = Math.sin(yaw), c = Math.cos(yaw), foot = l.kind === 'carry' || l.kind === 'tuck-board', flat = foot ? 0 : 1 - S[SIT], steep = (p.ground[1] * s - p.ground[2] * c) * flat, cross = (p.ground[1] * c + p.ground[2] * s) * flat; stand(x, y, z, yaw, steep, l.size);
      if (!p.team) { if (p.dressed !== p.worn) { this.dots.forget(p.id); p.dressed = p.worn; } this.dots.add(p.id, strong[JACKETS.indexOf(l.jacket)] ?? l.jacket, S[LEAN], this.tall(p.d), this.wide(p.d)); continue; }
      const blend = Math.max(S[SIT], S[HOLD]); if (p.dressed !== p.worn || Math.abs(blend - p.blend) > .08 || (blend !== p.blend && (blend === 0 || blend === 1))) { p.team.dress(p.slot, clothes(p.id, l, blend)); p.dressed = p.worn; p.blend = blend; }
      const q = POSE; q.lean = S[LEAN]; q.speed = S[SPEED]; q.chest = S[CHEST]; q.push = S[PUSH]; q.sit = S[SIT]; q.hold = S[HOLD]; q.tight = S[TIGHT]; q.steep = steep; q.cross = cross; q.time = time; q.seed = p.seed; q.next = 0;
      const path = p.path, t = time - p.since, going = path && !p.far && t < lasts(p); if (going && read(path, t + .3)) q.next = clamp((S[LEAN] - q.lean) * 5, -1, 1);
      figure(p.team, p.slot, l, q); if (going && p.d < 120 && q.speed > 3) this.dust(p, path, t, time);
    }
    fine.done(); const m = mid.done(); mid.mesh.visible = m > 0; this.dots.done(); this.spray.done(night);
    // film/marks.ts looks after a mesh once it has moved: it only has to be seen to do so.
    for (const o of [fine.mesh, mid.mesh]) { if (!(o.material as THREE.Material).defines?.MOVES) o.position.y = o.position.y ? 0 : 1e-4; flood(o, night, 0xffffff, .15); } (this.dots.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = .03 * night;
  }
  private off(p: One) { if (p.team) { p.team.leave(p.slot); p.team = undefined; p.dressed = -1; } }
  // From far away somebody is thinner than one point of the picture, and the game's smoothing over time wipes that away. So a figure
  // grows with the distance, and more where the computer draws fewer points: to about four of them in height and almost two across.
  private tall(d: number) { return Math.max(1 + 1.15 * smooth(230, 700, d), 1 + (clamp(4.4 * d / (1.72 * this.points), 1, 3.2) - 1) * smooth(230, 420, d)); }
  private wide(d: number) { return Math.max(this.tall(d), 1 + (clamp(2.1 * d / (.42 * this.points), 1, 5.5) - 1) * smooth(230, 420, d)); }

  /** How free somebody is to step aside: not at all on the lift or in the queue. */
  private loose(p: One, time: number) { if (!p.path) return 1; const t = time - p.since; return (p.off ? smooth(3, 8, t) : 1) * (p.on ? smooth(-1, -5, t - lasts(p)) : 1); }
  /** The light of the slope lamps lies on the solid things only. Snow in the air gets as much of it as the snow below: night-skiing.ts knows how much that is at each place. */
  private shine(x: number, z: number): ArrayLike<number> {
    if (!this.lamps.length) return DARK; SHINE.fill(1); const p = this.root.position;
    for (const [o, c] of this.lamps) { const k = 1.1 * o.userData.lit(x + p.x - o.position.x, z + p.z - o.position.z); SHINE[0] += c.r * k; SHINE[1] += c.g * k; SHINE[2] += c.b * k; } return SHINE;
  }
  /** A low fan of snow flies outwards from the edge of the outer ski, spreads and settles. */
  private dust(p: One, path: Float32Array, t: number, time: number) {
    const many = p.d < 45 ? 22 : 10, [X, , Z] = p.was, [y, east, south] = p.ground;
    for (let k = 0; k < many; k++) {
      const turns = time / LIFE + k / many + p.seed, born = Math.floor(turns), age = turns - born, g = age * LIFE; if (!read(path, t - g)) continue;
      const a = S[LEAN], v = S[SPEED], power = smooth(.22, .54, Math.abs(a)) * smooth(2.5, 8, v); if (power < .05) continue;
      // Starts under the boot at the edge of the outer ski, keeps some of the speed, and falls again.
      // Neighbours in the row go different ways, so that the fan has no holes.
      const h = (k * .7549 + .3 * hash(born * 32 + k, p.id)) % 1, i = (k * .618 + .3 * hash(born * 32 + k, p.id, 3)) % 1, e = -Math.sign(a), s = Math.sin(S[YAW]), c = Math.cos(S[YAW]), side = e * (1.2 + 2.6 * h) * (.55 + .45 * power), ahead = v * (.66 + .2 * i), up = (.35 + 1.6 * i) * power, out = e * .2 + side * g, on = .5 - 1.1 * h + ahead * g;
      const x = S[0] + c * out + s * on, z = S[1] + s * out - c * on, grains = k % 4 === 3, r = grains ? .13 + .3 * age : .1 + .34 * age ** .8 * (.55 + .45 * power);
      this.spray.add(grains, x, y + (x - X) * east + (z - Z) * south + r * .5 + up * g - 3.2 * g * g * i, z, r, (grains ? 1 : .8) * Math.sqrt(power) * Math.min(1, .4 + age * 9) * (1 - age), c * side + s * ahead * .4, up - 6 * g * i, s * side - c * ahead * .4, h > .5, this.shine(x, z));
    }
  }
}
const REST: Pose = { lean: 0, next: 0, speed: 0, chest: 0, push: 0, cross: 0, steep: 0, time: 0, seed: 0, sit: 0, hold: 0, tight: 0 }, POSE: Pose = { ...REST };

// ---- Christie Peak. The middle is the snow beach. Lift stations as in public/steamboat/lifts.json.

const BEACH: P2 = [40.45735, -106.80375], FOOT: P2 = [40.458095, -106.803144], BEND: P2 = [40.459164, -106.797811];
const LOWER = new Lift(BEACH, FOOT, BEND, 'six'), UPPER = new Lift(BEACH, BEND, [40.455422, -106.788418], 'six'), WILD: P2[] = [[46.3, -117.9], [1335.9, -538.2]];
/** A lift whose towers stand in the runs. */
const towers = (a: P2, b: P2, gap: number): P2[] => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap); return Array.from({ length: n - 1 }, (_, i) => [mix(a[0], b[0], (i + 1) / n), mix(a[1], b[1], (i + 1) / n)]); };
/** The towers of a lift, and the two legs under each of its halls. */
const stands = (l: Lift, gap: number, legs = true): P2[] => [...towers(l.spot(0, 0), l.spot(0, l.long), gap), ...(legs ? [4.8, 13.2, l.long - 4.8, l.long - 13.2].map((v) => l.spot(0, v)) : [])];
const POSTS: P2[] = [
  // Masts of the night lights as in night-skiing.ts, metres from here.
  [1201, -1], [1160, -30], [1132, -82], [1076, -66], [1041, -115], [986, -90], [950, -139], [895, -115], [859, -164], [804, -139], [769, -188], [713, -164], [678, -217], [620, -179], [588, -213], [686, -142], [646, -162], [759, -130], [796, -119], [1141, -10], [1085, -27], [1030, -45], [975, -60], [940, -75], [1184, -81], [552, -165], [493, -183], [452, -142], [396, -119], [349, -97], [301, -75], [253, -52], [203, -35], [151, -26], [100, -17], [407, -168], [340, -148], [289, -134], [239, -120], [190, -104], [140, -89], [91, -73], [405, -204], [349, -192], [294, -182], [239, -169], [188, -176], [132, -171], [72, -176],
  [1346, 206], [1308, 163], [1311, 106], [1262, 76], [1254, 21], [867, -58], [826, -73], [1270, 125], [1218, 95], [1196, 38], [1154, 48], [1099, 31], [1044, 13], [989, -4], [930, -19], [1143, -120], [1160, -174], [1111, -191], [1102, -256], [1042, -258], [1015, -307], [959, -305], [923, -347], [877, -321], [823, -339], [784, -299],
  ...stands(LOWER, 84), ...stands(UPPER, 84), ...towers(WILD[0], WILD[1], 84),
];
const OFF: Way[0] = [...LOWER.spot(LOWER.half, LOWER.last), 1, .5], WAYS: Way[] = [
  // Stampede: around the station, along the lodges and down the broad slope to the beach.
  [OFF, [484, -187, 2, .65], [460, -167, 5, .85], [436, -156, 10, .92], [370, -129, 14, .95], [300, -103, 13, 1], [252, -74, 16, 1], [205, -53, 17, 1], [150, -37, 18, 1], [106, -36, 18, .85]],
  // Lil' Rodeo, right under the chairs.
  [OFF, [484, -187, 2, .65], [460, -167, 5, .85], [436, -156, 9, .92], [377, -148, 11, .95], [334, -134, 13, 1], [240, -103, 16, 1], [151, -74, 18, 1], [108, -58, 14, .85]],
  // Wild Blue Way, under the chairs, along the gondola and around its foot.
  [OFF, [484, -187, 2, .65], [466, -184, 3, .75], [450, -192, 4, .85], [436, -196, 7, .9], [404, -191, 11, .95], [333, -176, 14, 1], [285, -168, 14, 1], [228, -153, 14, 1], [195, -153, 12, 1], [128, -159, 10, .95], [88, -162, 8, .9], [54, -158, 5, .85], [32, -147, 5, .75], [17, -127, 3, .65], [11, -106, 3, .6]],
  // See Me, from high above the village.
  [[1268, -54, 1, .5], [1236, -52, 4, .7], [1191, -40, 7, .8], [1093, -78, 10, 1], [905, -128, 14, 1.05], [760, -164, 9, 1.05], [690, -185, 9, 1], [619, -205, 8, .95], [566, -188, 9, .85], [500, -170, 8, .85], [436, -156, 11, .9], [370, -129, 14, .95], [300, -103, 13, 1], [252, -74, 16, 1], [205, -53, 17, 1], [150, -37, 18, 1], [106, -36, 18, .85]],
];
const SIX = queue(LOWER, [2.55, -5.6], 35, { gap: 2.3, wide: .8, go: 8, walk: 4.2, line: -.35 });
const length = (w: Way) => w.reduce((s, p, k) => (k ? s + Math.hypot(p[0] - w[k - 1][0], p[1] - w[k - 1][1]) : 0), 0);
const christie: Hill = {
  posts: POSTS, ways: WAYS, near: 12, mid: 36,
  people() {
    const all: One[] = [], beach: P2[] = [], west: P2[] = [];
    // Places to stop on the beach. The strip in the middle is left to the ski school.
    for (let k = 0; k < 77; k++) { const x = 66 + (k % 7) * 5.4 + 1.8 * hash(k, 21), z = -65 + Math.floor(k / 7) * 5 + 1.8 * hash(k, 22); if (z < -51 || z > -37 || x < 72) beach.push([x, z]); }
    for (let k = 0; k < 12; k++) west.push([10 + (k % 3) * 5 + 1.5 * hash(k, 23), -92 + Math.floor(k / 3) * 6 + 1.5 * hash(k, 24)]);
    for (let i = 0; i < 48; i++) {
      const r = (k: number) => hash(i, k, 31), w = i % 8 === 3 ? 3 : [0, 1, 2, 0, 1][i % 5], way = WAYS[w], long = length(way), stays = i % 7 < 2, speed = 6 + 5 * r(1) ** 1.2, to = behind(SIX, DEEP), before = behind(SIX, DEEP + 4.5);
      const rests: [number, number][] = r(2) < .4 ? [[long * (.3 + .4 * r(3)), 7 + 16 * r(4)]] : [], home: P2[] = w === 2 ? [[25, -62.5], before, to] : [[62 + 2 * r(14), -60 + 2 * r(5)], [50, -57], [40.5, -58.5], before, to];
      all.push(somebody(i, dress(i, 'ski', JACKETS[i % 11]), { phase: (i * .618) % 1, from: w === 3 ? undefined : LOWER, to: stays ? undefined : SIX, plan: (k) => ({ way, speed, radius: 8 + 6 * r(7), beat: 2.5 + r(8), lane: 2 * ((r(9) + (k > 5 ? k * .29 : 0)) % 1) - 1, rests, spot: w === 2 ? west[i % 12] : beach[(i * 23) % beach.length], wait: stays ? 0 : 2 + 8 * r(10), back: stays ? [] : home, seed: (r(11) + k * .137) % 1, launch: w === 3 ? undefined : [LOWER.yaw, .6, 3.1] }) }));
    }
    // The ski school: the teacher in front, six small children behind.
    const way: Way = [[474, -174, .5, 1], [452, -163, 1, 1], ...WAYS[0].slice(3).map(([x, z, h]): Way[0] => [x, z, h * .2, 1])];
    const lead = somebody(60, { ...dress(60, 'ski', JACKETS[11]), trousers: TROUSERS[0], helmet: HELMETS[5], size: 1 }, { phase: .62, far: new Float32Array(1), night: false, plan: (k) => ({ way, speed: 2.55, radius: 4.6, beat: 5, lane: .2, rests: [], spot: [80, -44], wait: 0, back: [], seed: (.35 + k * .137) % 1 }) });
    all.push(lead); for (let k = 1; k <= 6; k++) all.push(somebody(60 + k, dress(60 + k * 3, 'wedge', JACKETS[[1, 5, 2, 7, 4, 3][k - 1]], true), { after: lead, nth: k, night: false }));
    // On the beach: some get ready, some talk, three walk around with their things.
    const stay = (id: number, kind: Kind, x: number, z: number, yaw: number, child = false) => all.push(somebody(id, dress(id, kind, JACKETS[id % JACKETS.length], child), { place: [x, z, yaw * RAD] }));
    stay(70, 'step', 19, -32.5, 70); stay(71, 'ski', 21.6, -36, 215); stay(72, 'board', 23.8, -30.4, 300); stay(73, 'ski', 15.4, -3, 140); stay(74, 'ski', 17.6, -4.6, 250); stay(75, 'ski', 16.9, -1.2, 330, true); stay(76, 'ski', 27.6, -47, 110); stay(77, 'step', 29.8, -45.2, 285); stay(78, 'ski', 11.4, -40, 20); stay(79, 'board', 12.2, -43.4, 340);
    const walks: [Kind, number, P2[][]][] = [['carry', 1.2, [[[9, 24], [6, 8], [8, -14], [14.5, -27]], [[14.5, -27], [9, -30], [5, -12], [4.5, 12], [9, 24]]]], ['carry', 1.3, [[[31, -52], [18, -52], [8, -36], [6, -22]], [[6, -22], [15, -21], [28, -34], [31, -52]]]], ['tuck-board', 1.25, [[[12, 14], [16, 4], [12.5, -9], [7, -26]], [[7, -26], [8, -47], [22, -41], [15.5, -24], [10.5, -4], [12, 14]]]]];
    walks.forEach(([kind, pace, legs], k) => {
      const loop: number[] = []; for (const line of legs) { const go = Math.atan2(line[1][0] - line[0][0], line[0][1] - line[1][1]); let yaw = loop.length ? loop[loop.length - N + YAW] : go; if (!loop.length) loop.push(line[0][0], line[0][1], go, 0, 0, 0, 0); const at: P2 = [loop[loop.length - N], loop[loop.length - N + 1]]; for (let t = 0; t < 7 + 3 * k; t += STEP) { yaw += turned(go - yaw) * (t > 4 ? .1 : 0); loop.push(at[0], at[1], yaw, 0, 0, 0, 0); } stroll(loop, [at, ...line.slice(1)], yaw, pace, 0); }
      // The end runs into the beginning.
      const n = loop.length - N, turn = turned(loop[YAW] - loop[n + YAW]); for (let i = 1; i <= 10; i++) loop.push(mix(loop[n], loop[0], i / 10), mix(loop[n + 1], loop[1], i / 10), loop[n + YAW] + turn * i / 10, 0, 0, 0, 0);
      all.push(somebody(80 + k, dress(80 + k, kind, JACKETS[[8, 0, 10][k]]), { loop, phase: [.42, .5, .85][k] }));
    });
    return all;
  },
};

// ---- Howelsen Hill. The middle is the foot of the Poma.

const PLATTER: P2 = [40.483323, -106.838484], POMA = new Lift(PLATTER, PLATTER, [40.480259, -106.840619], 'poma'), BARROWS = new Lift(PLATTER, [40.482438, -106.836934], [40.47979, -106.840459], 'three');
const FACE_POSTS: P2[] = [[-21, 20], [-51, 76], [-81, 133], [-111, 189], [-142, 246], [-172, 302], [24, 53], [15, 117], [0, 179], [-40, 237], [-94, 283], [-132, 331], [117, 129], [70, 175], [-114, 83], [-77, 42], [-158, 64], [-114, 15], ...stands(POMA, 48, false), POMA.spot(0, POMA.long), ...stands(BARROWS, 84, false), BARROWS.spot(0, 0), BARROWS.spot(0, BARROWS.long), BARROWS.spot(5.8, -1.4), BARROWS.spot(-5.8, BARROWS.long + 1.4)];
const CREST: Way[0] = [...BARROWS.spot(BARROWS.half, BARROWS.last), 1, .5], FACE: Way = [[-134, 300, 8, .95], [-108, 277, 14, 1], [-72, 236, 21, 1], [-39, 191, 26, 1], [-29, 130, 22, 1], [-24, 88, 11, .9], [-14.5, 60, 4, .8], [-12, 42, 2.5, .7], [-6, 31, 3, .65]], SLOPES: Way[] = [
  // The Face, from the top of the Poma around its last wheel.
  [[...POMA.spot(POMA.half, POMA.last - POMA.lag), 1, .5], [-162, 339, 1.5, .6], [-150, 320, 3, .85], ...FACE],
  // From the Barrows chair across the crest to the Face.
  [CREST, [-140, 384, 2, .65], [-118, 352, 5, .85], [-96, 306, 12, .95], ...FACE.slice(2)],
  // Town View, Wren's Run and East Side, back to the foot of the Barrows chair.
  [CREST, [-140, 404, 3, .7], [-99, 420, 8, .9], [-60, 411, 11, 1], [-28, 398, 10, .95], [-10, 372, 10, .9], [-5, 347, 11, .95], [9, 325, 13, 1], [27, 289, 14, 1], [52, 243, 13, 1], [76, 214, 8, 1], [92, 204, 7, .95], [111, 193, 7, .95], [124, 179, 6, .95], [138, 152, 5, .85], [151, 135, 3, .7], [159.5, 122, 1.5, .55], [158, 108, 1.5, .5]],
];
const PULL = queue(POMA, [1.2, -2.2], 258, { gap: 2.1, wide: 0, go: 5.2, walk: 2.8, line: 1.3 }), THREE_ = queue(BARROWS, [2.55, -5.5], 265, { gap: 2.3, wide: .85, go: 5.7, walk: 3.2, line: -.35 });
const howelsen: Hill = {
  posts: FACE_POSTS, ways: SLOPES, near: 8, mid: 18,
  people() {
    return Array.from({ length: 21 }, (_, i) => {
      const r = (k: number) => hash(i, k, 47), w = [0, 2, 0, 1, 2, 0, 1][i % 7], young = i % 4 === 3, to = w === 0 ? PULL : w === 2 ? THREE_ : undefined, way = SLOPES[w], spot: P2 = [-3 + (i % 4) * 4.4 + 2 * r(1), 11 + ((i * 5) % 6) * 3 + 1.6 * r(2)];
      const back: P2[] = !to ? [] : w ? [[154, 97.5], behind(to, DEEP + 4.5), behind(to, DEEP)] : [[17, 12 + 2 * r(13)], [18.5, 2], behind(to, DEEP + 4.5), behind(to, DEEP)];
      return somebody(i, dress(i + 5, 'ski', JACKETS[i % 11]), {
        phase: (i * .618) % 1, from: w ? BARROWS : POMA, to,
        plan: (k) => ({ way, speed: (young ? 8.5 : 6) + 3 * r(4), radius: 8 + 5.5 * r(5), beat: 2.5 + .9 * r(6), lane: 1.8 * ((r(7) + (k > 5 ? k * .29 : 0)) % 1) - .9, rests: r(8) < .45 ? [[120 + 160 * r(9), 6 + 14 * r(10)]] : [], spot: w === 2 ? undefined : spot, wait: to ? 2 + 7 * r(11) : 0, back, seed: (r(12) + k * .137) % 1, launch: w ? [BARROWS.yaw, 19, -7] : [POMA.yaw, 11, -5.5] }),
      });
    });
  },
};

function hill(name: string, [lat, lon]: P2, h: Hill): Landmark {
  const of = (o: THREE.Object3D) => o.userData.crowd as Crowd;
  return {
    name, lat, lon,
    build() { const o = new THREE.Group(); o.userData.crowd = new Crowd(h, o); return o; },
    fit(o, land) { of(o).fit(land); },
    move(o, time, night) { of(o).move(time, night); },
    visit(o, _time, _night, x, z, world) { of(o).see(x, z, world); return false; },
  };
}

export default [hill('Skiers on Christie Peak', BEACH, christie), hill('Skiers on Howelsen Hill', PLATTER, howelsen)] satisfies Landmark[];
