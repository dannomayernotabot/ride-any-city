import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { box, dye, flood, made, type P2, type P3 } from '../../../src/landmarks/kit';
import { carried, send } from '../../../src/scene/many';
import { clamp, hash, mix, originAt, smooth, toLatLon, toLocal } from '../../../src/shared/geo';
import type { World } from '../../../src/world';
import { small as portable } from '../../../src/scene/pack';
import { liftLines } from '../../../src/scene/skiwear';

// Both hills use the winter survey. x and z are east and south of the hill's pin, in metres.
// At stations the chairs share their clock and their passengers' colours with lifts.ts.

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
      [1.16, .184, .136, .002, .7], [1.095, .199, .149, .004, .48], [1.062, .186, .133, .004, .33], [1.027, .2, .147, .006, .22],
      [.96, .205, .159, .006, .06], [.909, .211, .164, .004, 0], [.865, .202, .15, .004, 0], [.87, .17, .122, .008, 0],
    ], B.pelvis, B.chest, (r, s) => r === 12 ? C.seam : r === 11 ? C.side : r < 4 ? C.yoke : s === 2 || s === 3 || s === 7 || s === 8 ? C.side : C.jacket, 2);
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
      tube(o, x, 7, [[1.512, .034, .038, 0, 0], [1.488, .064, .066, 0, 0], [1.44, .08, .082, 0, 0], [1.34, .073, .077, 0, 0],
        [1.205, .067, .072, .002, .16], [1.15, .069, .079, .008, .5], [1.11, .059, .062, .002, .8], [1.068, .065, .069, .002, 1],
        [.935, .05, .053, -.002, 1], [.9, .055, .058, -.003, 1], [.85, .047, .062, -.008, 1], [.79, .045, .062, -.014, 1], [.752, .024, .036, -.018, 1]],
        arm, arm + 1, (r, k) => r > 7 ? C.glove : r < 3 ? C.yoke : k === outer(7) ? C.side : C.jacket);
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
    // Leave the shine on helmets and hardware. Small creases follow the cloth as it bends.
    const fabric = Uint8Array.from(one.tone, c => +(c <= C.seam || c === C.buff || c === C.glove)), mask = new Uint8Array(n * many);
    for (let k = 0; k < many; k++) mask.set(fabric, k * n);
    g.setAttribute('fabric', new THREE.BufferAttribute(mask, 1));
    paint.onBeforeCompile = (s, r) => {
      make.call(paint, s, r);
      s.vertexShader = 'attribute float fabric; varying float vFabric;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFabric = fabric;');
      s.fragmentShader = 'varying float vFabric;\n' + s.fragmentShader.replace('mirrored(reflect(-V, N), 3., 1.)', 'vec3(0.)')
        .replace('diffuseColor.rgb = tone;', `
          if (vFabric > .5) {
            sRough = .88; sMetal = 0.;
            float fold = vnoise(vec2(vAt.x + .7 * vAt.z, vAt.y) * vec2(11., 39.));
            tone *= 1. + .22 * (fold - .5) * (1. - smoothstep(6., 18., dist));
          }
          diffuseColor.rgb = tone;`);
    };
    paint.customProgramCacheKey = () => 'made for bones';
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

type Kind = 'ski' | 'board' | 'wedge';
/** What somebody wears. */
interface Dress { jacket: THREE.Color; yoke: THREE.Color; trousers: THREE.Color; helmet: THREE.Color; gear: THREE.Color; boots: THREE.Color; size: number; child: boolean; kind: Kind; /** 1: the left foot in front, -1: the right one. */ side: number }
/** What the body does right now. */
interface Pose { lean: number; /** How the lean changes: which way the next turn goes. */ next: number; speed: number; /** Turned from the skis towards the valley. */ chest: number; push: number; cross: number; /** How steep the snow is ahead. */ steep: number; time: number; seed: number;
  /** The plain mountain chairs have a higher bar. */ highBar?: boolean;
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
  for (const i of [0, 3]) {
    const e = i ? 1 : -1, x = e * stance, ahead = e * Math.sign(tilt) * .07 * hard;
    // The inner ski runs a little ahead, and both lie on their inner edges. On the chair they hang below the knees.
    const roll = edge - e * wedge * .16, ux = Math.sin(roll) * (1 - sit), uy = Math.cos(roll), uz = -.13 * sit, dx = -e * Math.sin(w), dy = -.13 * sit + dx * q.cross, dz = -Math.cos(w), ox = mix(x, e * .13, sit), oy = mix(x * q.cross + .004 + .042 * Math.abs(Math.sin(roll + ground)) / Math.cos(ground), seat - .52, sit), oz = mix(-ahead, -.5, sit);
    lay(i ? B.skiR : B.skiL, ox, oy, oz, dx, dy, dz, ux, uy, uz, L.child ? .94 : 1);
    put(ANKLE + i, ox + ux * .15, oy + uy * .15, oz + uz * .15);
    lay(i ? B.footR : B.footL, J[ANKLE + i], J[ANKLE + i + 1], J[ANKLE + i + 2], dx, dy, dz, ux, uy, uz);
  }
  // The legs lean, the chest stays upright and looks down the valley.
  const a = q.chest, c = Math.cos(a), s = Math.sin(a), side = tilt * .36 + idle, bow = mix(mix(mix(.34 + .42 * flex, .1, still) - wedge * .06 + q.push * (.18 + .22 * Math.sin(q.time * 3.9 + q.seed)), -.05, sit), -.1, hold);
  const cs = Math.cos(side), ss = Math.sin(side), cb = Math.cos(bow), sb = Math.sin(bow), sx = c * cs, sy = -ss, sz = s * cs, ux = c * ss, uy = cs, uz = s * ss, tx = ux * cb + s * sb, ty = uy * cb, tz = uz * cb - c * sb;
  const hx = J[HIP], hy = J[HIP + 1], hz = J[HIP + 2], beat = Math.sin(q.time * 3.9 + q.seed);
  for (const i of [0, 3]) {
    const e = i ? 1 : -1, plant = (1 - Math.min(1, Math.abs(q.lean) / .3)) * smooth(.1, .8, q.next * e) * fast;
    const out = mix(mix(.42 + .05 * hard, .33, Math.max(still, q.push)), .2, tight), front = mix(.4 + .1 * plant, .3, still) + q.push * (.12 + .28 * beat), high = mix(.17 - .06 * plant, .2, still) + q.push * .16 * beat + (wedge ? .03 : 0);
    put(HAND + i, hx + sx * out * e + s * front, hy + sy * out * e * .6 + high, hz + sz * out * e - c * front);
    lean(HAND + i, e * .15, seat + (q.highBar ? .55 / L.size : .32), q.highBar ? -.34 / L.size : -.33, sit); lean(HAND + i, e * .06, 1.2, -.2, hold);
    // Poles trail behind and outwards; standing, they are planted beside the boots.
    let px = mix(e * (.3 + .1 * hard) + s * -.75, e * .06, still), py = mix(-.56 - .1 * plant, -1, still), pz = mix(.86 - 1.05 * plant - q.push * .3, .02, still);
    const l = Math.hypot(px, py, pz), long = 1.14, x = J[HAND + i], y = J[HAND + i + 1], z = J[HAND + i + 2]; px /= l; py /= l; pz /= l;
    // The tip rests on the snow, never in it.
    const deep = Math.min(0, ((x + px * long) * q.cross + .03 - y) / (long - .1)); if (py < deep) { const w = Math.sqrt((1 - deep * deep) / (1 - py * py + 1e-6)); px *= w; pz *= w; py = deep; }
    // Those who sit on the lift hold none, so they go with the seat.
    lay(i ? B.poleR : B.poleL, x, y, z, -px * pz, -py * pz, 1 - pz * pz, -px, -py, -pz, away);
  }
  const watch = still * (.7 * Math.sin(q.time * .31 + q.seed * 5) * smooth(.2, .6, Math.abs(Math.sin(q.time * .13 + q.seed))) * (1 - tight) + tight * 1.15 * (1 - sit));
  body(L, tx, ty, tz, sx, sy, sz, 1, 0, a * 1.15 + watch, .06 + .1 * (1 - still), 0, .1 + 2.4 * sit, -1, sit);
  bone(B.board, hx, hy, hz, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0);
}

/** Seated uphill of the heel edge, boots still strapped in, looking down the run. */
function sitting(L: Dress, q: Pose) {
  const tilt = q.cross, y = .093, look = .4 * Math.sin(q.seed + q.time * .52);
  lay(B.board, 0, y, 0, -1, -tilt, 0, -tilt, .68, .73);
  put(HIP, 0, .145, .72);
  for (const i of [0, 3]) {
    const e = i ? 1 : -1, x = e * .27, h = y + x * tilt + .09;
    put(ANKLE + i, x, h, .096);
    lay(i ? B.footR : B.footL, x, h, .096, .14 * e, .73, -.68, -tilt, .68, .73);
    put(HAND + i, e * .31, .48 + tilt * x, .32 + e * .05);
  }
  body(L, 0, .96, -.28, 1, 0, 0, 1, 0, look, .17, 0, 1, -.3, 1);
  for (const b of [B.skiL, B.skiR, B.poleL, B.poleR]) bone(b, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0);
}

function boarder(L: Dress, q: Pose) {
  // The board goes ahead, the body stands across it and looks over the shoulder in front.
  const g = L.side, { sit } = q, seat = SEAT / L.size, still = 1 - smooth(.25, 1.6, q.speed), hard = Math.min(1, Math.abs(q.lean) / .55), tilt = q.lean * (1 - still), toes = tilt * g, flex = mix(.35 + .5 * hard, .1, still) + .02 * Math.sin(q.time * 13 + q.seed) * (1 - still), h = .99 - .36 * flex;
  const ground = Math.atan(q.cross), edge = tilt * 1.1 - ground * (1 - Math.min(1, Math.abs(tilt) * 3)), ux = Math.sin(edge) * (1 - sit), uy = Math.cos(edge), t = 1.05 * sit, dx = -Math.sin(t), dz = -Math.cos(t), oy = mix(.004 + .122 * Math.abs(Math.sin(edge + ground)) / Math.cos(ground), seat - .51, sit), oz = -.48 * sit;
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

/** Puts figure k of a team into its pose, where stand() has set it up. */
function figure(T: Team, k: number, L: Dress, q: Pose, rest: boolean) {
  E = T.next; O = k * BONES * 16;
  (L.kind !== 'board' ? skier : rest ? sitting : boarder)(L, q);
}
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
}

// ---- The survey that also cuts the trees and draws the run on the map.

type Land = (x: number, z: number) => number | null;
// The main descents draw a much steadier stream than the side trails.
const BUSY = new Set(['Heavenly Daze', 'Stampede', 'Storm Peak South', 'Storm Peak North', 'Face', 'See Me', 'Vogue', 'Sitz', 'All Out']);
type Run = NonNullable<World['pistes']>['runs'][number];
const pocket = portable(), LIMIT = pocket ? 23 : 136, RANGE = pocket ? 320 : 940;
const N = 7, STEP = .2, YAW = 2, LEAN = 3, CHEST = 4, SPEED = 5, PUSH = 6;
const S = new Float64Array(11), SIT = 7, HOLD = 8, TIGHT = 9, ABOVE = 10;
const POSE: Pose = { lean: 0, next: 0, speed: 0, chest: 0, push: 0, cross: 0, steep: 0, time: 0, seed: 0, sit: 0, hold: 0, tight: 0 };

/** Glades have a boundary but no centre line. Take the longest chord through the middle along the fall line. */
function glade(r: Run, x: number, z: number, land: Land) {
  const { p } = r, cx = (r.left + r.right) / 2 - x, cz = (r.top + r.bottom) / 2 - z;
  const dx = (land(cx - 35, cz) ?? 0) - (land(cx + 35, cz) ?? 0), dz = (land(cx, cz - 35) ?? 0) - (land(cx, cz + 35) ?? 0);
  const d = Math.hypot(dx, dz), u = d ? dx / d : 0, v = d ? dz / d : 1, hits: number[] = [];
  for (let i = 2; i < p.length; i += 2) {
    const a = p[i - 2] - x - cx, b = p[i - 1] - z - cz, e = p[i] - x - cx, f = p[i + 1] - z - cz;
    const l = b * u - a * v, m = f * u - e * v;
    if (l > 0 !== m > 0) hits.push(mix(a * u + b * v, e * u + f * v, l / (l - m)));
  }
  hits.sort((a, b) => a - b);
  let lo = 0, hi = 0;
  for (let i = 1; i < hits.length; i += 2) if (hits[i] - hits[i - 1] > hi - lo) { lo = hits[i - 1]; hi = hits[i]; }
  return [lo, hi].map((t): P3 => [cx + t * u, cz + t * v, 8]);
}

/** Distance down a run, not point number. A trail can have vertices 20 cm apart at a fork, 200 m apart below it. */
class Trail {
  pts: P3[]; at: number[] = [0]; long: number; pace: number; gap: number; busy: boolean;
  constructor(readonly run: Run, readonly id: number, X: number, Z: number, land: Land) {
    const p = this.pts = run.area ? glade(run, X, Z, land) : run.widths.map((r, i): P3 => [run.p[i * 2] - X, run.p[i * 2 + 1] - Z, r]);
    const hi = land(p[0][0], p[0][1]), lo = land(p.at(-1)![0], p.at(-1)![1]);
    if (hi !== null && lo !== null && hi + 1 < lo) p.reverse();
    for (let i = 1; i < p.length; i++) this.at.push(this.at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    this.long = this.at.at(-1)!;
    const grade = run.grade || 3;
    this.pace = grade <= 2 ? 5.2 : grade === 3 ? 8 : 12;
    this.busy = BUSY.has(run.name) && this.long > 120;
    this.gap = (this.busy ? 23 : grade <= 2 ? 32 : grade === 3 ? 47 : 72) * (pocket ? 1.65 : 1);
  }
  sample(d: number, out: P3) {
    let a = 0, b = this.at.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (this.at[m] < d) a = m; else b = m; }
    const k = clamp((d - this.at[a]) / (this.at[b] - this.at[a] || 1), 0, 1);
    for (let j = 0; j < 3; j++) out[j] = mix(this.pts[a][j], this.pts[b][j], k);
  }
}

interface Trip { line: Trail; seed: number; lane: number; pace: number; stop: number; school: boolean; queue?: Queue; pair: boolean }
/** Lay out the turns in metres. Slow and wide on green, quick changes of edge on black.
 * Round the corners of the survey over several ski lengths before adding the turn. */
function* carve(t: Trip, land: Land): Generator<undefined, number[]> {
  const { line, seed, pace, stop, school } = t, a: P3 = [0, 0, 0], b: P3 = [0, 0, 0], m: P3 = [0, 0, 0], path: number[] = [];
  const easy = line.pace < 6, hard = line.pace > 9, radius = school ? 4.3 : easy ? 6.3 : hard ? 1.9 : 4.5;
  const wave = (hard ? 30 : 42) * (.9 + .22 * seed), side = t.lane > 0 ? 1 : -1;
  // Regroup along the sides, not on top of the same point at the foot.
  const finish = line.busy && !t.queue ? line.long - 4 - 36 * seed : line.long;
  let s = 0, v = pace, brake = stop, slip = 0, hold = 0, grade = 1;
  for (let i = 0; i < 5000; i++) {
    if (i % 96 === 95) yield;
    line.sample(s - 8, a); line.sample(s, m); line.sample(s + 8, b);
    const dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz) || 1;
    if (!(i % 12)) {
      const y = land(a[0], a[1]), h = land(b[0], b[1]);
      if (y !== null && h !== null) grade = clamp(.75 + (y - h) / d, .5, 1.16);
    }
    const turn = s * 6.28 / wave + seed * 6.28 + .42 * Math.sin(s * .075 + seed * 20);
    const width = Math.max(0, Math.min(m[2], .5 * (a[2] + b[2])) - 2.4);
    const fan = smooth(0, 18, s) * smooth(0, 16, line.long - s);
    const swing = Math.min(width * .46, radius) * Math.sin(turn) * (.84 + .16 * Math.sin(.046 * s));
    const aside = Math.max(smooth(42, 3, stop - s) * (1 - smooth(1, 29, s - stop)), finish < line.long ? smooth(36, 2, finish - s) : 0);
    const u = mix(t.lane * width * .55 + swing, side * .83 * width, aside) * (.52 + .48 * fan);
    const x = (a[0] + 4 * m[0] + b[0]) / 6 - u * dz / d, z = (a[1] + 4 * m[1] + b[1]) / 6 + u * dx / d;
    const to = Math.min(brake > s ? brake : Infinity, finish + (t.queue ? 1 : 0)) - s;
    // Push over the brow before picking up speed on a steep trail.
    const leave = hard && line.busy ? 3.2 + 10 * smooth(0, 95, s) : Infinity;
    const want = Math.min(leave, pace * grade * (1 - .12 * Math.abs(Math.sin(turn))), Math.sqrt(5 * Math.max(0, to)));
    v += clamp(want - v, -.62, .41);
    if (hold) { v = 0; hold--; }
    const stopping = hold || (to < 5 && (!t.queue || brake < line.long));
    slip += ((stopping ? side * 1.34 : 0) - slip) * .3;
    path.push(x, z, Math.atan2(dx, -dz), slip, 0, v, 0);
    if (s >= finish) break;
    if (hold) continue;
    s += Math.max(.04, v * STEP);
    if (s >= brake) { s = brake; brake = Infinity; hold = Math.floor((6 + 11 * seed) / STEP); v = 0; }
    s = Math.min(s, finish);
  }
  if (t.queue) {
    // The survey stops in open snow. Round the corner towards Christie and
    // approach its lanes from behind. Parties regroup to the side of the ropes.
    const q = t.queue, party = school || t.pair, i = path.length - N, x = path[i], z = path[i+1], yaw = path[i+YAW];
    const [u, v] = party ? behind(q, DEEP + 4 + seed * 10, -7 + t.lane * 5) : behind(q, DEEP);
    const len = Math.hypot(u-x, v-z), n = Math.ceil(len / ((2.35 + .6 * seed) * STEP));
    const turn = Math.min(len * .65, 17 + t.lane * 5), ax = x + turn * Math.sin(yaw), az = z - turn * Math.cos(yaw);
    const tail = party ? 0 : n * STEP * CREEP / 3, bx = u - tail * Math.sin(q.yaw), bz = v + tail * Math.cos(q.yaw);
    for (let j = 1; j <= n; j++) {
      const f = j/n, a = 1-f, bend = (p: number, b: number, c: number, d: number) => a*a*a*p + 3*a*a*f*b + 3*a*f*f*c + f*f*f*d;
      path.push(bend(x, ax, bx, u), bend(z, az, bz, v), yaw + turned(q.yaw - yaw) * f, 0, 0, 0, party ? 0 : .55);
    }
  }
  // Heading comes from the actual trace. Hold it through a stop. Don't interpolate a full turn at north.
  let go = path[YAW], lean = 0;
  for (let i = 0; i < path.length; i += N) {
    const j = Math.max(0, i - N), k = Math.min(path.length - N, i + N);
    const dx = path[k] - path[j], dz = path[k + 1] - path[j + 1], dist = Math.hypot(dx, dz);
    const rate = dist > .01 ? turned(Math.atan2(dx, -dz) - go) : 0;
    go += rate;
    const speed = path[i + SPEED] = dist / ((k - j) / N * STEP);
    lean += (clamp(Math.atan(rate * speed / (STEP * 9.81)), -.65, .65) - lean) * .64;
    const yaw = go + path[i + LEAN];
    path[i + CHEST] = clamp(turned(path[i + YAW] - yaw) * .65, -.8, .8);
    path[i + YAW] = yaw; path[i + LEAN] = lean;
  }
  return path;
}

/** How fast one glides into the queue. */
const CREEP = 1.9;

// ---- The lifts: the same numbers as in src/landmarks/lifts.ts, so that both know who sits where and when.

const SPACING = { six: 39, three: 24, poma: 24, plain: 50 }, FILLS: Record<number, number[]> = { 6: [0b111111, 0b110011, 0b011110], 3: [0b111, 0b101, 0b110] };
/** Somebody on the way up. sx: how far to the side of the middle of the chair. */
interface Guest { kind: 'ski' | 'board'; jacket: number; size: number; sx: number; yaw: number }
interface Passenger { lift: Lift; chair: number; seat: number; guest: Guest; boarded?: boolean }
class Lift {
  cars?: THREE.InstancedMesh;
  readonly at: P2; readonly way: P2; readonly yaw: number; readonly long: number; readonly seats: number; readonly half: number; private count: number; private lap: number; private rate = 3.4;
  /** Where on the way passengers appear and are gone again, and how far they are behind the grip. */ readonly first: number; readonly last: number; readonly lag: number;
  constructor(readonly id: number, world: World, X: number, Z: number, a: P2, b: P2, readonly what: 'six' | 'three' | 'poma' | 'plain', readonly middle?: P2) {
    const from = originAt(...a), [ex, ez] = toLocal(from, ...b);
    const [x, z] = toLocal(world.origin, ...toLatLon(from, ex / 2, ez / 2));
    this.at = [x - X - ex / 2, z - Z - ez / 2]; this.long = Math.hypot(ex, ez); this.way = [ex / this.long, ez / this.long]; this.yaw = Math.atan2(ex, -ez);
    this.seats = what === 'six' ? 6 : what === 'poma' ? 1 : 3; this.half = what === 'poma' ? 1.2 : 2.55; this.count = Math.ceil(this.long / SPACING[what]) * 2; this.lap = 2 * (this.long + Math.PI * this.half);
    if (middle) {
      const base = Math.hypot(...toLocal(from, ...middle));
      const beat = (base + Math.PI * this.half) / Math.ceil(base / 39) / 3.4;
      this.count = Math.round(this.lap / 3.4 / beat);
      this.rate = this.lap / this.count / beat;
    }
    this.first = what === 'poma' ? 4 : .5; this.last = this.long - (what === 'six' ? 4 : what === 'three' ? 12 : what === 'plain' ? 1.5 : 7); this.lag = what === 'poma' ? 1.5 : 0;
  }
  /** Chair m, counted in the order in which they come: how far it is on its way up at this moment. */
  gone(m: number, time: number) { const n = Math.ceil(m / this.count); return (n * this.count - m) / this.count * this.lap + time * this.rate + (this.middle ? 21.5 : 0) - n * this.lap; }
  /** When it has come so far. */
  when(m: number, far: number) { return (m / this.count * this.lap + far - (this.middle ? 21.5 : 0)) / this.rate; }
  /** The first one that comes to this place after that time. */
  next(time: number, far: number) { return Math.floor((time * this.rate + (this.middle ? 21.5 : 0) - far) / this.lap * this.count) + 1; }
  /** Which seats are taken, one bit each. */
  full(m: number) { const n = Math.ceil(m / this.count), who = hash(n * this.count - m, n, 5); return who >= .67 ? 0 : this.what === 'poma' ? 1 : FILLS[this.seats][Math.floor(who / .67 * 3)]; }
  guest(m: number, i: number): Guest {
    const n = Math.ceil(m / this.count), j = n * this.count - m, k = this.what === 'poma' ? j : j * 7 + i, h = (q: number) => hash(k, n, q);
    return { kind: this.what === 'six' && !this.middle && h(1) > .74 ? 'board' : 'ski', jacket: Math.floor(h(3) * 11), size: this.what === 'poma' ? .94 + .1 * h(2) : (this.what === 'three' ? .84 : .93) + .11 * h(2), sx: this.what === 'poma' ? 0 : (i + .5 - this.seats / 2) * .52 + (h(8) - .5) * .05, yaw: this.what === 'poma' ? 0 : (h(9) - .5) * .16 };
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

// ---- Everybody. The chair's clock and the one on the slope use the same seconds.

interface One {
  id: number; look: Dress; worn: number; seed: number; night: boolean; phase: number;
  rest?: P3; ride?: Passenger;
  from?: Lift; to?: Queue; off?: [number, number, Guest]; on?: [number, number, Guest]; keys: number[];
  since: number; come: number; path?: Float32Array; work?: Generator<undefined, number[]>;
  after?: One; nth: number; far?: Float32Array; pair?: boolean;
  now: Float64Array; x: number; z: number; d: number; aside: Float64Array; was: Float64Array; seen: number;
  ground: Float64Array; team?: Team; slot: number; dressed: number; blend: number;
}
function somebody(id: number, look: Dress, more: Partial<One>): One {
  return { id, look, worn: 0, night: true, seed: id * 1.7, phase: 0, nth: 0, since: NaN, come: 0, keys: [],
    now: new Float64Array(11), x: 0, z: 0, d: 0, aside: new Float64Array(2), was: new Float64Array(4), seen: -9,
    ground: new Float64Array(3).fill(NaN), slot: -1, dressed: -1, blend: 0, ...more };
}

/** The last metres into the lanes and the first ones after getting off. */
function approach(l: Lift, q: Queue, top: boolean, id: number) {
  const path: number[] = [], side = hash(id, 40) < .5 ? -1 : 1;
  if (top) {
    let [x, z] = l.spot(l.half, l.last - l.lag), yaw = l.yaw;
    const straight = l.long - l.last + l.lag + 3, radius = 4 + 4 * hash(id, 4);
    for (let i = 0; i < 64; i++) {
      const s = i * 3.4 * STEP, angle = clamp((s - straight) / radius, 0, 2.36);
      const turn = angle > 0 && angle < 2.36 ? side * .25 : 0;
      yaw = l.yaw + side * angle;
      const v = 3.4 * smooth(64, 53, i);
      path.push(x, z, yaw, turn, -.5 * turn, v, 0);
      x += Math.sin(yaw) * v * STEP; z -= Math.cos(yaw) * v * STEP;
    }
  } else {
    for (let i = 0; i <= 25; i++) path.push(...behind(q, DEEP + CREEP * STEP * (25 - i)), q.yaw, 0, 0, CREEP, .65);
  }
  return new Float32Array(path);
}

interface Choice { key: number; d: number; phase: number; line?: Trail; q?: Queue; top?: boolean; ride?: Passenger; rest?: P3 }

/** Choose nearby stretches of map lines, favouring the nearest party on each run. */
class Runs {
  private lines = new Map<Run, Trail>();
  queues: Queue[] = [];
  posts: P2[] = [];
  constructor(private world: World, private X: number, private Z: number, private town: boolean, pylons: Record<string, number[]>) {
    for (const { name, kind, points } of liftLines) {
      const poma = kind === 'platter', barrows = name.startsWith('Barrows'), six = name.startsWith('Christie');
      if (town !== (poma || barrows)) continue;
      for (let i = 1; i < points.length; i++) {
        const l = new Lift(this.queues.length, world, X, Z, points[i - 1], points[i], poma ? 'poma' : barrows ? 'three' : six ? 'six' : 'plain', i > 1 ? points[0] : undefined);
        if (Math.abs(l.at[0]) > 5000 || Math.abs(l.at[1]) > 5000) continue;
        const n = Math.ceil(l.long / (poma ? 48 : 84));
        for (const v of pylons[name + ' ' + (i - 1)] ?? Array.from({ length: n - 1 }, (_, j) => (j + 1) * l.long / n))
          this.posts.push(l.spot(0, v));
        if (kind === 'gondola') continue;
        this.queues.push(poma ? queue(l, [1.2, -2.2], 258, { gap: 2.1, wide: 0, go: 5.2, walk: 2.8, line: 1.3 })
          : barrows ? queue(l, [2.55, -5.5], 265, { gap: 2.3, wide: .85, go: 5.7, walk: 3.2, line: -.35 })
          : queue(l, [2.55, -5.6], six ? 35 : l.yaw / RAD, { gap: 2.3, wide: .8, go: 8, walk: 4.2, line: -.35 }));
      }
    }
    for (const p of world.pistes!.forks) this.posts.push([p.x - X, p.z - Z]);
  }
  close(x: number, z: number, land: Land, old: Map<number, One>, models: THREE.Object3D[], time: number) {
    const { world, X, Z } = this, pistes = world.pistes!, options: Choice[] = [], at: P3 = [0, 0, 0];
    const distance = (a: number, b: number) => Math.hypot(a - x, b - z);
    const near = pistes.within(X + x - RANGE, Z + z - RANGE, RANGE * 2, RANGE * 2);
    for (const r of this.lines.keys()) if (!near.includes(r)) this.lines.delete(r);
    for (const r of near) {
      if (r.kind !== 'run' || (this.town ? r.left > X + 1500 : r.left < X - 4000)) continue;
      let line = this.lines.get(r);
      if (!line) {
        line = new Trail(r, pistes.runs.indexOf(r), X, Z, land);
        if (line.long < 4) continue;
        this.lines.set(r, line);
      }
      const n = Math.max(1, Math.round(line.long / line.gap));
      let first: Choice | undefined;
      // The next wave sets off while the first is still down the hill. Only
      // new arrivals use the estimate. Keep each skier on their actual line.
      const wave = line.busy ? time * .76 * line.pace / line.long : 0;
      for (let j = 0; j < (line.busy ? 2*n : n); j++) {
        const key = 10000 + line.id * 1000 + j * 8, was = old.get(key), phase = ((j + .2 + .6 * hash(key, 7)) / n + wave) % 2;
        if (phase >= 1 && (!was || !Number.isFinite(was.since))) continue;
        line.sample(line.long * phase, at);
        const d = was?.path && Number.isFinite(was.since) ? distance(was.now[0], was.now[1]) : distance(at[0], at[1]);
        if (d >= RANGE) continue;
        const party = { key, d: d * (was ? .82 : 1), phase, line };
        options.push(party);
        if (!first || first.d > party.d) first = party;
      }
      if (first) first.d *= .6;
      if (!line.busy) continue;
      // At the lip, then in little groups along alternating edges. Leave the
      // middle clear for turns and the foot clear for the lift lanes.
      const next: P3 = [0, 0, 0];
      for (let j = 0; j * 92 + 52 < line.long; j++) {
        const key = 500000 + line.id * 100 + j * 2, s = j * 92 + 23 + hash(key, 6) * (j ? 36 : 9);
        line.sample(s, at); line.sample(s + 6, next);
        const yaw = Math.atan2(next[0] - at[0], at[1] - next[1]), side = (j + line.id) % 2 ? 1 : -1;
        const w = side * Math.max(0, at[2] - 4 - hash(key, 2) * 3), u = Math.sin(yaw), v = Math.cos(yaw);
        const count = !j || hash(key, 3) < .55 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const a = at[0] + w*v + 2.8*k*u, b = at[1] + w*u - 2.8*k*v, d = distance(a, b);
          if (d < RANGE) options.push({ key: key + k, d, phase: 0, rest: [a, b, yaw] });
        }
      }
    }
    for (const [i, q] of this.queues.entries()) {
      // On a small phone the station may be here before the tile at the middle of the cable.
      // Match the lower end of the actual lift before sending anybody to either station.
      const l = q.lift, [a, b] = l.at, reach = pocket ? 110 : 260;
      const along = clamp((x-a) * l.way[0] + (z-b) * l.way[1], 0, l.long);
      if (distance(...l.spot(0, along)) > reach + 10) continue;
      const model = models.find(o => o.visible && o.userData.cable && o.userData.ends &&
        Math.hypot(o.position.x + o.userData.ends[0] - X - a, o.position.z + o.userData.ends[1] - Z - b) < 1);
      if (!model) continue;
      if (l.what === 'plain') {
        l.cars = model.children.find(o => o instanceof THREE.InstancedMesh);
        if (!l.cars) continue;
      }
      for (const top of [true, false]) {
        if (!top && l.middle) continue;
        const d = distance(...(top ? l.spot(0, l.long) : q.front));
        if (d > reach) continue;
        const count = top ? 4 : l.seats + 4;
        for (let j = 0; j < count; j++) options.push({ key: i * 50 + (top ? 20 : 0) + j, d: d + j * 3, phase: (j + .4) / count, q, top });
      }
      // Only the plain mountain chairs lack their own passengers. Reserve the seats
      // before the chair reaches the line, including a full refresh interval of travel.
      if (l.what !== 'plain') continue;
      const range = pocket ? 75 : 210, end = l.next(time, Math.max(l.first, along - range) - 6);
      for (let m = l.next(time, Math.min(l.last, along + range)); m < end; m++) {
        const d = distance(...l.spot(l.half, l.gone(m, time))), fill = l.full(m);
        if (d > range + 6) continue;
        for (let seat = 0; seat < l.seats; seat++) if (fill >> seat & 1)
          options.push({ key: 1000000 + (m * 128 + i) * 8 + seat, phase: 0, d, ride: { lift: l, chair: m, seat, guest: l.guest(m, seat) } });
      }
    }
    return options.sort((a, b) => a.d - b.d);
  }
  start({ key, phase, q, line, top, ride, rest }: Choice, land: Land, left: number) {
    const h = (k: number) => hash(key, k), outfit = (i: number, kind: Kind, child = false) => dress(i, kind, one(JACKETS, i, 17), child);
    // Classes go home at dusk, leaving room for more adults on the easy runs.
    const night = line && line.pace < 6 ? key % 3 !== 1 : key % 3 === 0;
    if (rest) {
      const board = !(key % 2) && h(5) < .68;
      if (!board) rest[2] += (h(4) > .5 ? 1 : -1) * 1.35;
      return [somebody(key, outfit(key, board ? 'board' : 'ski'), { rest, night })];
    }
    if (ride) {
      const g = ride.guest;
      return [somebody(key, dress(key, g.kind, JACKETS[g.jacket], false, g.size), { ride, night: false })];
    }
    if (q) return [somebody(key, outfit(key, 'ski'), { phase, night, path: approach(q.lift, q, !!top, key), from: top ? q.lift : undefined, to: top ? undefined : q })];
    const trail = line!, easy = trail.pace < 6, school = left >= 5 && easy && trail.long > 170 && (h(2) < .045 || (trail.run.name === 'Stampede' && key % 1000 === 48));
    const pair = !school && left >= 2 && trail.long > 75 && h(3) < .19;
    const look = school ? dress(key, 'ski', JACKETS[11]) : outfit(key, h(4) < .27 ? 'board' : 'ski');
    look.side = h(8) < .65 ? 1 : -1;
    const end = trail.pts.at(-1)!;
    const queue = this.queues.find(q => q.lift.what === 'six' && !q.lift.middle && Math.hypot(q.front[0]-end[0], q.front[1]-end[1]) < 62);
    const trip = { line: trail, seed: h(10), lane: h(9) * 2 - 1, pace: school ? 3.35 : trail.pace * (.65 + .48 * h(6)),
      stop: !school && trail.long > 145 && h(13) < .26 ? trail.long * (.32 + .36 * h(12)) : Infinity, school, pair, queue };
    const lead = somebody(key, look, { phase, night: night && !school, work: carve(trip, land), pair, far: school || pair ? new Float32Array(0) : undefined, to: school || pair ? undefined : queue });
    const party = [lead];
    for (let j = 1; j <= (school ? 4 : pair ? 1 : 0); j++) {
      const id = key + j;
      party.push(somebody(id, outfit(id, school ? 'wedge' : h(14) > .3 ? 'ski' : 'board', school), { after: lead, nth: j, night: night && !school }));
    }
    return party;
  }
}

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
/** Each metre travelled leaves two narrow grooves, or one broad one. Keep a rolling strip of
 * impressions in one draw. The two ends use the actual snow planes under the boots. */
class Tracks {
  private clock = { value: 0 };
  private last = new WeakMap<One, Float64Array>();
  private next = 0;
  private max = pocket ? 460 : 1800;
  readonly mesh: THREE.InstancedMesh;
  constructor() {
    const m = new THREE.ShaderMaterial({
      uniforms: { clock: this.clock }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8,
      // Shade the snow already there, including the lamplight. Tracks never shine in the dark.
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `
        uniform float clock;
        varying vec3 cut;
        void main() {
          float age = clock - instanceMatrix[3].x;
          cut = vec3(position.x, instanceMatrix[3].y, (1. - smoothstep(3., 15., age)) * instanceMatrix[3].z);
          vec3 a = instanceMatrix[0].xyz + position.x * instanceMatrix[1].xyz;
          vec3 b = vec3(instanceMatrix[0].w, instanceMatrix[1].w, instanceMatrix[2].w) + position.x * instanceMatrix[2].xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(mix(a,b,uv.y),1.);
        }`,
      fragmentShader: `
        varying vec3 cut;
        void main() {
          float x = abs(abs(cut.x) - cut.y), wide = cut.y > 0. ? .04 : .11;
          float grain = max(.009, fwidth(cut.x));
          float rut = 1. - smoothstep(wide - grain, wide + grain, x);
          float lip = 1. - smoothstep(.006, .023 + grain, abs(x - wide - .019));
          vec3 shade = vec3(-.29,-.26,-.21) * rut + vec3(.13) * lip;
          gl_FragColor = vec4(1. + shade * cut.z * (1. - smoothstep(.05,.22,grain)), 1.);
        }`,
    });
    m.forceSinglePass = true;
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1), m, this.max);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  mark(p: One, time: number) {
    const [x,z,yaw,lean] = p.now, [y, east, south] = p.ground;
    let last = this.last.get(p);
    if (!last) this.last.set(p, last = new Float64Array(8).fill(-100));
    const d = Math.hypot(x-last[0], z-last[2]);
    if (d < (p.d < 25 ? .37 : .76)) return;
    const u = Math.cos(yaw), v = Math.sin(yaw), h = east*u + south*v;
    if (d < 3 && time - last[6] < .65) {
      const mesh = this.mesh, i = this.next, a = mesh.instanceMatrix.array, j = 16*i;
      a[j] = last[0]; a[j+1] = last[1]; a[j+2] = last[2]; a[j+3] = x;
      a[j+4] = last[3]; a[j+5] = last[4]; a[j+6] = last[5]; a[j+7] = y + .012;
      a[j+8] = u; a[j+9] = h; a[j+10] = v; a[j+11] = z;
      last[7] = Math.min(1, last[7] + .23);
      a[j+12] = time; a[j+13] = p.look.kind === 'board' ? 0 : .13*p.look.size; a[j+14] = (.41 + .65*Math.abs(lean)) * last[7];
      mesh.count = Math.max(mesh.count, i+1);
      mesh.instanceMatrix.addUpdateRange(j, 16); mesh.instanceMatrix.needsUpdate = true;
      this.next = (i+1) % this.max;
    } else last[7] = 0;
    last.set([x, y + .012, z, u, h, v, time]);
  }
  tick(t: number) { this.clock.value = t; }
}

class Crowd {
  private tracks = new Tracks();
  readonly group = new THREE.Group(); private on = true; people: One[] = []; readonly fine: Team; readonly mid: Team; readonly dots = new Dots(LIMIT); readonly spray = new Spray(260); private here: One[] = [];
  private runs?: Runs; private world?: World;
  private resting = { x: 0, z: 0, bodies: [] as number[] };
  private land: Land | null = null; private local: Land = () => null;
  private rider = new THREE.Vector2(); private velocity = new THREE.Vector2(); private last = 0; private centre = new THREE.Vector2(Infinity, Infinity);
  private refresh = 0; private time = 0; private frame = 0; private posts = new Blocks(); private masts = new WeakSet<THREE.Object3D>();
  private taken = new Map<number, number>(); private floors = new Map<string, number>(); todo: One[] = [];
  private eye = new THREE.Vector3(0, 1.7, 0); private lens = new THREE.Matrix4(); private filmed = false; /** Points of the picture for somebody of one metre, one metre away: as last drawn, and calmed. */ private drawn = 0; private points = 900; /** The lamps on the slopes, and how much brighter they make the snow. */ private lamps: [THREE.Object3D, THREE.Color][] = [];
  constructor(private town: boolean, private root: THREE.Object3D, private pylons: Record<string, number[]>) {
    this.fine = new Team(true, pocket ? 4 : 11); this.mid = new Team(false, pocket ? 8 : 31); this.group.add(this.fine.mesh, this.mid.mesh, this.dots.mesh, this.spray.mesh, this.tracks.mesh);
    this.fine.mesh.onBeforeRender = (r, _s, camera) => { if (!(camera instanceof THREE.PerspectiveCamera)) return; if (r) this.drawn = Math.max(this.drawn, (r.getRenderTarget()?.height ?? r.domElement.height) * camera.projectionMatrix.elements[5] / 2); const p = this.root.position; this.eye.setFromMatrixPosition(camera.matrixWorld).sub(p); this.lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(new THREE.Matrix4().makeTranslation(p)); this.spray.face(camera); this.filmed = true; };
    root.add(this.group);
    this.group.visible = false;
  }
  fit(land: Land) { this.land = land; const { x, y, z } = this.root.position; this.local = (a, b) => { const h = land(a + x, b + z); return h === null ? null : h - y; }; this.floors.clear(); }

  see(x: number, z: number, world: World) {
    this.on = this.group.visible = !!world.pistes && world.region.snow > 0 && Math.hypot(x,z) < (this.town ? 1550 : 4100);
    if (!this.on) return;
    const { x: X, z: Z } = this.root.position;
    const dt = this.time - this.last;
    if (this.last && dt > 0 && dt < .15) this.velocity.set(x - this.rider.x, z - this.rider.y).multiplyScalar(1 / dt).clampLength(0, 27);
    else this.velocity.set(0, 0);
    this.rider.set(x, z); this.last = this.time;
    if (!this.filmed) this.eye.set(x, (this.local(x,z) ?? 0) + 2, z);
    if (!this.runs) {
      this.world = world;
      world.bystanders.push(this.resting);
      this.runs = new Runs(world, X, Z, this.town, this.pylons);
      for (const [a, b] of this.runs.posts) this.posts.add(a, b, 1.85);
    }
    if (this.time < this.refresh && this.centre.distanceTo(this.rider) < 38) { this.group.visible = !!this.people.length; return; }
    this.refresh = this.time + 1.5; this.centre.copy(this.rider);
    const old = new Map(this.people.map(p => [p.id, p])), keep = new Set<One>();
    const groups = new Map<One, One[]>();
    for (const p of this.people) {
      if (!p.after) groups.set(p, [p]);
      else groups.get(p.after)!.push(p);
    }
    const arrivals: One[] = [];
    for (const choice of this.runs.close(x, z, this.local, old, this.root.parent?.children ?? [], this.time)) {
      const lead = old.get(choice.key);
      if (lead) {
        const party = groups.get(lead)!;
        if (party.length <= LIMIT - keep.size) for (const p of party) keep.add(p);
      } else for (const p of this.runs.start(choice, this.local, LIMIT - keep.size)) {
        keep.add(p);
        if (p.path) arrivals.push(p);
      }
      if (keep.size >= LIMIT) break;
    }
    for (const p of this.people) if (!keep.has(p)) { this.off(p); this.free(p); }
    this.people = Array.from(keep); this.group.visible = !!keep.size;
    // Allocate places from the front of each queue. Everyone already in that lane counts.
    for (const p of arrivals.sort((a, b) => b.phase - a.phase))
      this.begin(p, this.time - p.phase * (lasts(p) + (p.to ? 20 : 0)));
    this.todo = this.people.filter(p => p.work);
  }
  private lay(until: number) {
    do {
      const p = this.todo[0], r = p.work!.next();
      if (!r.done) continue;
      this.todo.shift(); p.work = undefined;
      const a = p.path = new Float32Array(r.value);
      if (p.far) {
        const n = a.length / N, far = p.far = new Float32Array(n);
        for (let i = 1; i < n; i++) far[i] = far[i - 1] + Math.hypot(a[i * N] - a[i * N - N], a[i * N + 1] - a[i * N + 1 - N]);
      }
      // Space the first arrivals by metres. Time alone puts a cluster at every rest.
      let length = 0;
      for (let i = N; i < a.length; i += N) length += Math.hypot(a[i]-a[i-N], a[i+1]-a[i+1-N]);
      let left = length * p.phase, i = 0;
      while (left > 0 && i + N < a.length) { i += N; left -= Math.hypot(a[i]-a[i-N], a[i+1]-a[i+1-N]); }
      this.begin(p, this.time - i / N * STEP);
    } while (this.todo.length && performance.now() < until);
  }

  // ---- who comes, who goes

  /** Whether the camera does not see this place, or is so far away that it makes no difference. */
  private unseen(x: number, y: number, z: number, blind = BLIND) {
    if (Math.hypot(x - this.eye.x, y - this.eye.y, z - this.eye.z) > blind) return true; if (!this.filmed) return false;
    const e = this.lens.elements, w = e[3] * x + e[7] * y + e[11] * z + e[15]; return w < -3 || Math.abs(e[0] * x + e[4] * y + e[8] * z + e[12]) > w * 1.08 + 4 || Math.abs(e[1] * x + e[5] * y + e[9] * z + e[13]) > w * 1.08 + 4;
  }
  private key(l: Lift, m: number, seat: number, top = false) { return ((m * 8 + seat) * 128 + l.id) * 2 + (top ? 1 : 0); }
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
      if (!p.path || p.after) continue;
      if (p.since === p.since) {
        const over = time - p.since - lasts(p);
        if (p.on) {
          if (p.to!.lift.gone(p.on[0], time) > p.to!.lift.first) { this.free(p); p.phase = time + 6 * hash(p.id, Math.round(time)); }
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
  private gone(p: One, over: number) { if (over < 2) return false; const a = p.path!, n = a.length - N, y = p.ground[0] || 0; return this.unseen(a[n], y, a[n + 1]) && (!p.far || this.unseen(a[Math.max(0,n - 60 * N)], y, a[Math.max(0,n - 60 * N) + 1])); }

  // ---- where everybody is

  /** Follow the actual seat, including the cable sag and the sway of the bench.
   * Missing spans are skipped by the lift, so match grips by position, not index. */
  private seated(p: One, time: number) {
    const ride = p.ride!, { lift: l, chair, seat, guest: g } = ride, cars = l.cars, far = l.gone(chair, time);
    // At a watched station only occupied lanes send someone up the hill.
    if (far <= l.first) { ride.boarded = this.taken.has(this.key(l, chair, seat)); return false; }
    if (ride.boarded === false || !cars?.parent?.visible || far > l.last) return false;
    const [x, z] = l.spot(l.half, far), a = cars.instanceMatrix.array, o = cars.parent.position, r = this.root.position;
    for (let k = 0; k < cars.count * 16; k += 16) {
      const u = a[k+12] + o.x - r.x, v = a[k+14] + o.z - r.z;
      if (Math.abs(u-x) + Math.abs(v-z) > 1) continue;
      const y = a[k+13] + o.y - r.y, h = -2.975;
      p.now[0] = u + a[k]*g.sx + a[k+4]*h; p.now[1] = v + a[k+2]*g.sx + a[k+6]*h;
      p.now[YAW] = l.yaw + g.yaw; p.now[SIT] = 1;
      p.ground[0] = y + a[k+1]*g.sx + a[k+5]*h - SEAT; p.ground[1] = p.ground[2] = 0;
      p.d = Math.hypot(x - this.eye.x, y - this.eye.y, z - this.eye.z);
      return !this.unseen(x, y - 3, z);
    }
    return false;
  }

  private floor(l: Lift, top: boolean) { const k = `${l.id}${top}`, had = this.floors.get(k); if (had !== undefined) return had; const h = l.floor(this.local, top); if (h !== null) this.floors.set(k, h); return h; }
  /** Finds where somebody is now. */
  private at(p: One, time: number): boolean {
    if (p.rest) { S.fill(0); S.set(p.rest); return true; }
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
  /** A pair, or a class behind its teacher: a second and a half from one to the next, and closer together where they wait. */
  private school(p: One, lead: One, t: number): boolean {
    const far = lead.far!, end = far.length - 1, all = far[end], first = Math.min(all, 14), start = this.find(far, first) * STEP, k = p.nth, run = (s: number) => { const u = (start + Math.max(0, s)) / STEP; if (u >= end) return all; const i = Math.floor(u); return far[i] + (far[i + 1] - far[i]) * (u - i); };
    // Each one keeps behind the one in front.
    const where = (s: number) => { let w = run(s); for (let i = 1; i <= k; i++) { const a = run(s - i * 1.45), b = w - 1.95, h = clamp(.5 + (b - a) / 1.6, 0, 1); w = mix(b, a, h) - .8 * h * (1 - h); } return Math.max(.01, w); }, s = t - 6, w = where(s);
    if (!read(lead.path!, Math.min(end - 1e-4, this.find(far, w)) * STEP)) return false; if (p.nth && lead.pair) { S[0] += 2.6 * Math.cos(S[YAW]); S[1] += 2.6 * Math.sin(S[YAW]); }
    S[SPEED] = Math.max(0, (w - where(s - .25)) * 4); S[LEAN] *= Math.min(1, S[SPEED] / 2); return true;
  }
  /** At which point of a way so many metres are behind one. */
  private find(far: Float32Array, w: number) { let a = 0, b = far.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (far[m] < w) a = m; else b = m; } return a + clamp((w - far[a]) / Math.max(1e-6, far[b] - far[a]), 0, 1); }

  /** Start the turn before the meeting. The uphill skier gives way. */
  private room(p: One, x: number, z: number, wide: number, vx = 0, vz = 0) {
    const a = p.now, dx = x - a[0], dz = z - a[1], s = Math.sin(a[YAW]), c = Math.cos(a[YAW]);
    const ahead = dx * s - dz * c, side = dx * c + dz * s;
    const v = a[SPEED] - (vx * s - vz * c);
    if (ahead < -wide || ahead > v * .95 + wide || Math.abs(side) > wide + 12) return;
    const r = side + (vx * c + vz * s) * clamp(ahead / Math.max(.1, v), 0, .9);
    if (Math.abs(r) >= wide) return;
    const u = (r > 0 ? -wide : wide) + r, k = smooth(Math.max(.5, v * .95) + wide, wide, ahead) * smooth(-wide, 0, ahead);
    p.x += c * u * k; p.z += s * u * k;
  }
  private clear(p: One, x: number, z: number, wide: number) {
    const { x: X, z: Z } = this.root.position, q = { x: x + X, z: z + Z };
    this.world!.push(q, wide);
    const posts = this.posts.around(x, z, 1);
    for (let k = 0; k < posts.length; k += 3) {
      const dx = q.x - X - posts[k], dz = q.z - Z - posts[k+1], d = Math.hypot(dx,dz);
      if (!d) q.x += posts[k+2];
      else if (d < posts[k+2]) { q.x += dx * (posts[k+2] / d - 1); q.z += dz * (posts[k+2] / d - 1); }
    }
    p.now[0] = q.x - X; p.now[1] = q.z - Z;
  }

  // ---- each picture

  move(time: number, night: number) {
    const dt = clamp(time - this.time, 0, .15), soon = dt * 4;
    this.time = time;
    this.resting.bodies.length = 0;
    if (!this.land || !this.on || !this.people.length) return;
    if (this.todo.length) this.lay(performance.now() + .35);
    const { eye, fine, mid, here } = this, frame = ++this.frame, late = night > .5; this.rounds(time); here.length = 0;
    if (this.drawn) { this.points += (this.drawn - this.points) * .1; this.drawn = 0; }
    if (frame % 30 === 1) this.lamps = (this.root.parent?.children ?? []).flatMap((o): [THREE.Object3D, THREE.Color][] => { const pool = o.userData.lit && o.children.find((m) => m.userData.light === 1); return pool ? [[o, ((pool as THREE.Mesh).material as THREE.MeshBasicMaterial).color]] : []; });
    for (const [o] of this.lamps) if (!this.masts.has(o)) {
      this.masts.add(o);
      for (const [x,z] of o.userData.masts) this.posts.add(x + o.position.x - this.root.position.x, z + o.position.z - this.root.position.z, 1.7);
    }
    for (const p of this.people) {
      if (p.ride) continue;
      if ((!p.night && late) || !this.at(p, time) || (late && !this.lit(S[0], S[1]))) { this.off(p); continue; }
      p.now.set(S);
      if (this.filmed && Math.abs(S[0] - eye.x) + Math.abs(S[1] - eye.z) > 125 && this.unseen(S[0], this.local(S[0], S[1]) ?? eye.y, S[1], 1e9)) {
        this.off(p); continue;
      }
      // Resolve stationary people first so even the first skier down gives way.
      p.x = p.z = 0;
      if (p.rest) here.unshift(p); else here.push(p);
    }
    for (const p of here) {
      if (!this.loose(p, time)) continue;
      const a = p.now, x = a[0], z = a[1];
      this.room(p, this.rider.x, this.rider.y, 2.65, this.velocity.x, this.velocity.y);
      for (const b of here) {
        if (p === b || (p.after ?? p) === (b.after ?? b)) continue;
        const q = b.now;
        if (Math.abs(x - q[0]) > 19 || Math.abs(z - q[1]) > 19) continue;
        this.room(p, q[0], q[1], 2.15, Math.sin(q[YAW])*q[SPEED], -Math.cos(q[YAW])*q[SPEED]);
      }
      // Test the snow ahead for trunks and walls before the boots reach them.
      if (a[SPEED] > 1 && Math.abs(x - eye.x) + Math.abs(z - eye.z) < 130) {
        const { x: X, z: Z } = this.root.position, u = Math.sin(a[YAW]), v = -Math.cos(a[YAW]);
        for (let d = 2; d <= Math.min(10, a[SPEED] + 2); d += 2) {
          const bx = x + d * u, bz = z + d * v, point = { x: X + bx, z: Z + bz };
          if (!this.world!.push(point, 1.75)) continue;
          const dx = X + bx - point.x, dz = Z + bz - point.z, k = 1 / (Math.hypot(dx, dz) || 1);
          this.room(p, bx + k * dx, bz + k * dz, 2.5);
          break;
        }
      }
      const posts = this.posts.around(x, z, 2);
      for (let i = 0; i < posts.length; i += 3) this.room(p, posts[i], posts[i+1], 2.65);
    }
    const rx = this.rider.x + this.velocity.x * dt, rz = this.rider.y + this.velocity.y * dt;
    const ex = eye.x - rx, ez = eye.z - rz, back = ex*ex + ez*ez;
    let n = 0;
    for (const p of here) {
      const e = p.aside, k = p.seen === frame - 1 ? soon : 1, free = this.loose(p, time);
      const m = Math.min(free, 3.4 / (Math.hypot(p.x,p.z) || 1));
      e[0] += (p.x * m - e[0]) * k; e[1] += (p.z * m - e[1]) * k;
      // Approach a deflection from the same side on successive frames, even on a direct hit.
      let a = p.now[0] + e[0], b = p.now[1] + e[1];
      if (free && p.seen === frame - 1) {
        const w = p.was, dx = a - w[0], dz = b - w[2], step = dt * (p.now[SPEED] + 5);
        if (dx*dx + dz*dz > step*step) {
          const t = Math.min(.85, step) / Math.hypot(dx, dz);
          a = w[0] + t * dx; b = w[2] + t * dz;
        }
      }
      this.clear(p, a, b, .35 + free * .75);
      // Resolve the last metre even if the rider crosses from behind.
      if (free) {
        const avoid = (a: number, b: number, gap: number) => {
          const dx = p.now[0]-a, dz = p.now[1]-b;
          if (dx*dx+dz*dz >= gap*gap) return;
          const d = Math.hypot(dx,dz) || .001;
          this.clear(p, a + (dx || .001)*gap/d, b + dz*gap/d, 1);
        };
        for (let j = 0; j < n; j++) avoid(here[j].now[0], here[j].now[1], 1.55);
        // Leave a little space behind the rider too. Somebody overtaking
        // from uphill can otherwise fill the camera on the way past.
        if (back > 1 && back < 49) {
          const t = clamp(((p.now[0]-rx)*ex + (p.now[1]-rz)*ez) / back, 0, 1);
          if (t > 0) avoid(rx + t*ex, rz + t*ez, 1.35);
        }
        avoid(rx, rz, 1.9);
      }
      const x = p.now[0], z = p.now[1], g = p.ground, y = this.local(x, z);
      if (y === null || (late && !this.lit(x, z)) || (p.seen !== frame - 1 && this.world!.indoors(x + this.root.position.x, z + this.root.position.z))) { this.off(p); continue; }
      const d = p.d = Math.hypot(x - eye.x, y - eye.y, z - eye.z); g[0] = y;
      // How steep it is changes slowly, so for most this can wait a few pictures.
      if (g[1] !== g[1] || d < 60 || (frame + p.id) % 5 === 0) { const e = this.local(x + .35, z), s = this.local(x, z + .35); if (e === null || s === null) { this.off(p); continue; } const k = g[1] !== g[1] || d < 35 ? 1 : .4; g[1] = mix(g[1] === g[1] ? g[1] : 0, (e - y) / .35, k); g[2] = mix(g[2] === g[2] ? g[2] : 0, (s - y) / .35, k); }
      if (d < 90 && p.now[SPEED] > 1.6 && !p.now[SIT]) this.tracks.mark(p, time);
      if (this.filmed && d > 25 && this.unseen(x, y, z, 1e9)) { this.off(p); p.seen = frame; p.was[0] = x; p.was[1] = y; p.was[2] = z; p.was[3] = p.now[YAW]; continue; }
      here[n++] = p;
    }
    here.length = n;
    // Passengers need neither ground contact nor collision avoidance.
    for (const p of this.people) if (p.ride) {
      if (!late && this.seated(p, time)) here.push(p); else this.off(p);
    }
    // The nearest are drawn with all details. Whoever already is keeps that a little longer.
    for (const p of here) p.d -= p.team === fine ? 5 : 0; here.sort((a, b) => a.d - b.d);
    here.forEach((p, i) => { const want = i < fine.many && p.d < 70 ? fine : i < fine.many + mid.many - 2 && p.d < 255 ? mid : undefined; if (want !== p.team) this.off(p); });
    here.forEach((p, i) => { if (!p.team) { const want = i < fine.many && p.d < 70 ? fine : i < fine.many + mid.many - 2 && p.d < 255 ? mid : undefined, k = want?.place() ?? -1; if (want && k >= 0) { want.who[k] = p.id; p.team = want; p.slot = k; p.dressed = -1; } } });
    // Give the rider the same resting places to go around, after clearing them against the terrain.
    const { x: X, z: Z } = this.root.position;
    this.resting.x = X + this.rider.x; this.resting.z = Z + this.rider.y;
    for (const p of here) {
      if (p.ride && !p.team) continue;
      S.set(p.now); const x = S[0], z = S[1], y = p.ground[0] + S[ABOVE], yaw = S[YAW], w = p.was, l = p.look, on = p.seen === frame - 1 && Math.abs(x - w[0]) + Math.abs(z - w[2]) < 3;
      if (p.rest && Math.hypot(x-this.rider.x, z-this.rider.y) < 15) this.resting.bodies.push(X+x, Z+z, l.kind === 'board' ? 1 : .65);
      if (on) { D[0] = x - w[0]; D[1] = y - w[1]; D[2] = z - w[2]; D[3] = turned(yaw - w[3]); } else D.fill(0);
      w[0] = x; w[1] = y; w[2] = z; w[3] = yaw; p.seen = frame;
      const s = Math.sin(yaw), c = Math.cos(yaw), flat = 1 - S[SIT], steep = (p.ground[1] * s - p.ground[2] * c) * flat, cross = (p.ground[1] * c + p.ground[2] * s) * flat / Math.sqrt(1 + steep*steep); stand(x, y, z, yaw, steep, l.size);
      if (!p.team) { if (p.dressed !== p.worn) { this.dots.forget(p.id); p.dressed = p.worn; } this.dots.add(p.id, strong[JACKETS.indexOf(l.jacket)] ?? l.jacket, S[LEAN], this.tall(p.d), this.wide(p.d)); continue; }
      const blend = Math.max(S[SIT], S[HOLD]); if (p.dressed !== p.worn || Math.abs(blend - p.blend) > .08 || (blend !== p.blend && (blend === 0 || blend === 1))) { p.team.dress(p.slot, clothes(p.id, l, blend)); p.dressed = p.worn; p.blend = blend; }
      const q = POSE; q.lean = S[LEAN]; q.speed = S[SPEED]; q.chest = S[CHEST]; q.push = S[PUSH]; q.sit = S[SIT]; q.hold = S[HOLD]; q.tight = S[TIGHT]; q.steep = steep; q.cross = cross; q.time = time; q.seed = p.seed; q.next = 0;
      const path = p.path, t = time - p.since, going = path && !p.far && t < lasts(p); if (going && read(path, t + .3)) q.next = clamp((S[LEAN] - q.lean) * 5, -1, 1);
      q.highBar = !!p.ride || p.to?.lift.what === 'plain' || p.from?.what === 'plain';
      figure(p.team, p.slot, l, q, !!p.rest);
      if (p.team === fine && !q.sit) {
        if (l.kind === 'board') this.touch(B.board, 0, .122);
        else { this.touch(B.skiL, -.095, .042); this.touch(B.skiR, .095, .042); }
      }
      if (going && p.d < 120 && q.speed > 3) this.dust(p, path, t, time);
    }
    fine.done(); const m = mid.done(); mid.mesh.visible = m > 0; this.dots.done(); this.spray.done(night); this.tracks.tick(time);
    // film/marks.ts looks after a mesh once it has moved: it only has to be seen to do so.
    for (const o of [fine.mesh, mid.mesh]) { if (!(o.material as THREE.Material).defines?.MOVES) o.position.y = o.position.y ? 0 : 1e-4; flood(o, night, 0xffffff, .15); } (this.dots.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = .03 * night;
  }
  /** A binding can straddle two triangles of snow. Put the lower edge right on the surface,
   * moving the boot with its ski. E and O still point at the figure just posed. */
  private touch(b: B, x: number, width: number) {
    const i = O + b * 16;
    const gap = (u: number) => {
      const h = this.local(E[i + 12] + u * E[i], E[i + 14] + u * E[i + 2]);
      return h === null ? 0 : E[i + 13] + u * E[i + 1] - h;
    };
    const lift = .001 - Math.min(gap(x - width), gap(x + width));
    E[i + 13] += lift;
    if (b !== B.skiR) E[O + B.footL * 16 + 13] += lift;
    if (b !== B.skiL) E[O + B.footR * 16 + 13] += lift;
  }
  private off(p: One) { if (p.team) { p.team.leave(p.slot); p.team = undefined; p.dressed = -1; } }
  // From far away somebody is thinner than one point of the picture, and the game's smoothing over time wipes that away. So a figure
  // grows with the distance, and more where the computer draws fewer points: to about four of them in height and almost two across.
  private tall(d: number) { return Math.max(1 + 1.15 * smooth(230, 700, d), 1 + (clamp(4.4 * d / (1.72 * this.points), 1, 3.2) - 1) * smooth(230, 420, d)); }
  private wide(d: number) { return Math.max(this.tall(d), 1 + (clamp(2.1 * d / (.42 * this.points), 1, 5.5) - 1) * smooth(230, 420, d)); }

  /** Anyone at rest stays put. Pupils follow their teacher's path. */
  private loose(p: One, time: number) { if (p.rest) return 0; if (!p.path) return 1; const t = time - p.since; return (p.off ? smooth(3, 8, t) : 1) * (p.on ? smooth(-1, -5, t - lasts(p)) : 1); }
  /** The light of the slope lamps lies on the solid things only. Snow in the air gets as much of it as the snow below: night-skiing.ts knows how much that is at each place. */
  private lit(x: number, z: number) {
    const p = this.root.position;
    return this.lamps.some(([o]) => o.userData.lit(x + p.x - o.position.x, z + p.z - o.position.z) > .06);
  }
  private shine(x: number, z: number): ArrayLike<number> {
    if (!this.lamps.length) return DARK; SHINE.fill(1); const p = this.root.position;
    for (const [o, c] of this.lamps) { const k = 1.1 * o.userData.lit(x + p.x - o.position.x, z + p.z - o.position.z); SHINE[0] += c.r * k; SHINE[1] += c.g * k; SHINE[2] += c.b * k; } return SHINE;
  }
  /** A low fan of snow flies outwards from the edge of the outer ski, spreads and settles. */
  private dust(p: One, path: Float32Array, t: number, time: number) {
    const many = p.d < 45 ? 22 : 10, [X, , Z] = p.was, [y, east, south] = p.ground;
    for (let k = 0; k < many; k++) {
      const turns = time / LIFE + k / many + p.seed, born = Math.floor(turns), age = turns - born, g = age * LIFE; if (!read(path, t - g)) continue;
      const a = S[LEAN], v = S[SPEED], power = smooth(.1, .46, Math.abs(a)) * smooth(2, 6.8, v); if (power < .05) continue;
      // Starts under the boot at the edge of the outer ski, keeps some of the speed, and falls again.
      // Neighbours in the row go different ways, so that the fan has no holes.
      const h = (k * .7549 + .3 * hash(born * 32 + k, p.id)) % 1, i = (k * .618 + .3 * hash(born * 32 + k, p.id, 3)) % 1, e = -Math.sign(a), s = Math.sin(S[YAW]), c = Math.cos(S[YAW]), side = e * (1.2 + 2.6 * h) * (.55 + .45 * power), ahead = v * (.66 + .2 * i), up = (.35 + 1.6 * i) * power, out = e * .2 + side * g, on = .5 - 1.1 * h + ahead * g;
      const x = S[0] + p.aside[0] + c * out + s * on, z = S[1] + p.aside[1] + s * out - c * on, grains = k % 4 === 3, r = grains ? .13 + .3 * age : .1 + .34 * age ** .8 * (.55 + .45 * power);
      this.spray.add(grains, x, y + (x - X) * east + (z - Z) * south + r * .5 + up * g - 3.2 * g * g * i, z, r, (grains ? 1 : .8) * Math.sqrt(power) * Math.min(1, .4 + age * 9) * (1 - age), c * side + s * ahead * .4, up - 6 * g * i, s * side - c * ahead * .4, h > .5, this.shine(x, z));
    }
  }
}

const HOWELSEN: P2 = [40.483323, -106.838484], WERNER: P2 = [40.455, -106.772];
export function skiers(pylons: Record<string, number[]>) {
  const of = (o: THREE.Object3D) => o.userData.crowd as Crowd;
  const hill = (name: string, [lat, lon]: P2, town: boolean): Landmark => ({
    name, lat, lon, high: true, roaming: true,
    build() { const o = new THREE.Group(); o.userData.crowd = new Crowd(town, o, pylons); return o; },
    fit(o, land) { of(o).fit(land); },
    move(o, time, night) { of(o).move(time, night); },
    visit(o, _time, _night, x, z, world) { of(o).see(x, z, world); return false; },
  });
  return [hill('Skiers on Mount Werner', WERNER, false), hill('Skiers on Howelsen Hill', HOWELSEN, true)];
}
