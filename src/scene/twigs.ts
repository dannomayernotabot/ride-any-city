import * as THREE from 'three';
import { grove } from '../shared/species';
import { hash } from '../shared/geo';
import type { World } from '../world';
import { Many } from './many';
import { bark } from './materials';
import { frost } from './snow';

// Trees without leaves. Each kind is grown once, branch by branch. Close by one sees its wood and, at the ends, small cards with fine shoots.
// Farther away the same tree is a trunk with six limbs and a picture of its own twigs on a few crossed cards. Between MEET[0] and MEET[1] metres
// from the eye one fades into the other, so nothing jumps.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1);
/** One branch: its middle line and how thick it is along it. level: 0 trunk, 1 limb, 2 bough, 3 the thinnest that is still wood. */
interface Branch { p: THREE.Vector3[]; r: number[]; level: number }
/** A fine shoot: where it leaves the wood, which way it goes and how far. */
interface Shoot { at: THREE.Vector3; way: THREE.Vector3 }
interface Tree { all: Branch[]; shoots: Shoot[]; /** What is left of the trunk from afar: x, y, z and how thick. */ trunk: THREE.Vector4[] }

export const COTTONWOOD = 0, GARDEN = 1, ASPEN = 2, YOUNG = 3, WILLOW = 4;
/** For each kind the colour of its wood at the foot and high up. From afar the second one counts. */
const WOOD = [[[0.2, 0.175, 0.145], [0.37, 0.34, 0.29]], [[0.19, 0.16, 0.135], [0.27, 0.23, 0.19]], [[0.42, 0.41, 0.36], [0.8, 0.79, 0.71]], [[0.21, 0.185, 0.155], [0.32, 0.285, 0.235]], [[0.27, 0.19, 0.12], [0.46, 0.31, 0.16]]];
/** Where the picture of each crown is, from the left, from the top, how wide and how high, and last the one seen from above. */
const SIZE = 512, PLACE = [[0, 0, 256, 256], [256, 0, 256, 256], [0, 256, 128, 256], [128, 256, 128, 256], [256, 256, 256, 160], [256, 416, 96, 96]];
/** How high wood has its upper colour. */
const topOf = (kind: number) => (kind === ASPEN ? 1.1 : 4);
const PLAIN = 509.5 / SIZE;

/** Grows one tree. A size of 1 stands for seven metres on the map, as with all others. The heavy side of the crown is towards x. */
function grow(kind: number): Tree {
  let seed = 0;
  const rnd = () => hash(++seed, 131 + kind * 9), some = (a: number, b: number) => a + (b - a) * rnd(), all: Branch[] = [], shoots: Shoot[] = [];
  /** wild: how crooked, lift: how much it turns up to the light. Every branch gets thin towards its end, so that none looks sawn off. */
  const branch = (from: THREE.Vector3, way: THREE.Vector3, long: number, r: number, level: number, wild: number, lift: number, end = 0.22, n = level ? 3 : 5): Branch => {
    const d = way.clone().normalize(), p = [from.clone()], w = [r];
    for (let i = 1; i <= n; i++) { d.x += (rnd() - 0.5) * wild; d.z += (rnd() - 0.5) * wild; d.y += lift + (rnd() - 0.5) * wild * 0.4; d.normalize(); p.push(p[i - 1].clone().addScaledVector(d, long / n)); w.push(r * (1 - (1 - end) * (i / n) ** 1.25)); }
    const b = { p, r: w, level }; all.push(b); return b;
  };
  const on = (b: Branch, t: number) => { const n = b.p.length - 1, k = Math.min(n - 1, Math.floor(t * n)), f = t * n - k; return { at: b.p[k].clone().lerp(b.p[k + 1], f), way: b.p[k + 1].clone().sub(b.p[k]).normalize(), r: b.r[k] + (b.r[k + 1] - b.r[k]) * f }; };
  /** Side branches of b between two parts of its length, turned on by the golden angle, wide apart from it. */
  const fork = (b: Branch, many: number, from: number, to: number, wide: number, long: number, level: number, wild: number, lift: number) => {
    const out: Branch[] = [], side = rnd() * 6.283;
    for (let i = 0; i < many; i++) { const t = from + ((to - from) * (i + 0.25 + rnd() * 0.5)) / many, q = on(b, t), a = side + i * 2.4, u = q.way.clone().cross(Math.abs(q.way.y) > 0.9 ? V(1) : UP).normalize(), v = q.way.clone().cross(u); out.push(branch(q.at, q.way.clone().addScaledVector(u, Math.cos(a) * wide).addScaledVector(v, Math.sin(a) * wide), long * (1.15 - 0.45 * t) * some(0.8, 1.2), Math.max(0.011, q.r * 0.62), level, wild, lift, 0.12)); }
    return out;
  };
  const twigs = (b: Branch, many: number, from: number, long: number, wide = 0.6, lift = 0.25) => {
    for (let i = 0; i < many; i++) { const q = on(b, from + ((0.98 - from) * (i + rnd())) / many); shoots.push({ at: q.at, way: q.way.addScaledVector(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), wide).addScaledVector(UP, lift).normalize().multiplyScalar(long * some(0.75, 1.25)) }); }
    const q = on(b, 0.97); shoots.push({ at: q.at, way: q.way.addScaledVector(UP, lift * 0.6).normalize().multiplyScalar(long * some(0.95, 1.3)) });
  };
  const point = (p: THREE.Vector3, r: number) => new THREE.Vector4(p.x, p.y, p.z, r);
  let trunk: THREE.Vector4[];
  if (kind === COTTONWOOD) {
    // An old one by the river: a short stout trunk that parts into a few heavy arms, each with a crown of its own and gaps in between.
    const stem = branch(V(0, -0.2), V(0.06, 1, 0.03), 2.1, 0.2, 0, 0.12, 0, 0.8, 4), arms: Branch[] = [];
    for (const [t, a, lean, long, r] of [[0.99, 0.3, 0.62, 4.9, 0.125], [0.97, 2.5, 0.36, 5.3, 0.135], [0.86, 4.3, 0.85, 3.9, 0.1], [0.74, 1.4, 1.05, 3.5, 0.085], [0.93, 5.5, 0.95, 4.3, 0.095]]) arms.push(branch(on(stem, t).at, V(Math.cos(a) * lean, 0.8, Math.sin(a) * lean), long, r, 1, 0.42, 0.1, 0.07, 5));
    for (const b of arms) for (const c of fork(b, 4, 0.32, 0.98, 0.85, 1.75, 2, 0.5, 0.12)) { twigs(c, 1, 0.5, 0.72); for (const e of fork(c, 2, 0.4, 0.95, 0.8, 0.95, 3, 0.5, 0.12)) twigs(e, 2, 0.35, 0.8); }
    trunk = [point(stem.p[0], 0.23), point(stem.p[4], stem.r[4]), point(arms[1].p[5], 0)]; all.splice(all.indexOf(arms[1]), 1); all.push(arms[1]);
  } else if (kind === GARDEN) {
    // Crab apples, maples and ashes in front of the houses: low, round and dense.
    const stem = branch(V(0, -0.2), V(0, 1, 0.02), 3.6, 0.145, 0, 0.12, 0, 0.36);
    for (let i = 0; i < 7; i++) { const a = i * 2.4 + rnd() * 0.5, q = on(stem, 0.4 + i * 0.09), b = branch(q.at, V(Math.cos(a), 0.95 + i * 0.12, Math.sin(a)), 2.75 - i * 0.12, 0.072 - i * 0.004, 1, 0.34, 0.12, 0.1); for (const c of fork(b, 3, 0.3, 0.95, 0.75, 1.35, 2, 0.4, 0.1)) { twigs(c, 2, 0.35, 0.62); for (const e of fork(c, 2, 0.35, 0.92, 0.75, 0.75, 3, 0.4, 0.08)) twigs(e, 2, 0.2, 0.6); } }
    trunk = [point(stem.p[0], 0.17), point(stem.p[3], stem.r[3]), point(stem.p[5].clone().addScaledVector(UP, 1.6), 0)];
  } else if (kind === ASPEN) {
    // Three slim white stems from one root. They keep their first boughs only above the middle.
    const stems: Branch[] = [];
    for (const [x, z, lx, lz, long, r] of [[0, 0, 0.02, 0.02, 7.1, 0.098], [0.42, 0.2, 0.09, 0.05, 6.2, 0.08], [-0.3, 0.36, -0.07, 0.07, 5.5, 0.07]]) {
      const s = branch(V(x, -0.2, z), V(lx, 1, lz), long, r, 0, 0.07, 0.01, 0.13, 6); stems.push(s);
      for (let i = 0; i < 9; i++) { const t = 0.46 + i * 0.058 + rnd() * 0.02, q = on(s, t), a = i * 2.4 + x * 5; const b = branch(q.at, V(Math.cos(a), 0.62 + i * 0.09, Math.sin(a)), (1.35 - i * 0.085) * some(0.8, 1.15), q.r * 0.42, 2, 0.3, 0.12); twigs(b, 2, 0.35, 0.5, 0.55); if (i < 7) for (const e of fork(b, 1, 0.4, 0.7, 0.8, 0.62, 3, 0.4, 0.12)) twigs(e, 1, 0.3, 0.46); }
      twigs(s, 2, 0.93, 0.5, 0.4);
    }
    trunk = [point(stems[0].p[0], 0.105), point(stems[0].p[3], stems[0].r[3]), point(stems[0].p[6], 0)];
  } else if (kind === YOUNG) {
    // Ashes and young cottonwoods along the streets, that still have one stem up to the top.
    const stem = branch(V(0, -0.2), V(0.01, 1), 6.5, 0.125, 0, 0.09, 0, 0.12, 6);
    for (let i = 0; i < 12; i++) { const a = i * 2.4 + rnd() * 0.4, q = on(stem, 0.31 + i * 0.053), b = branch(q.at, V(Math.cos(a), 1.05 + i * 0.05, Math.sin(a)), 2.5 - i * 0.135, Math.max(0.02, q.r * 0.5), 1, 0.26, 0.1, 0.2); twigs(b, 1, 0.75, 0.55); for (const c of fork(b, 3, 0.28, 0.9, 0.62, 1.05, 3, 0.35, 0.1)) twigs(c, 2, 0.25, 0.6); }
    trunk = [point(stem.p[0], 0.15), point(stem.p[3], stem.r[3]), point(stem.p[6], 0)];
  } else {
    // A thicket of many stems from the ground, wider than high, with long straight rods.
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4, out = i ? 0.25 + 0.75 * Math.sqrt(i / 9) : 0.05, s = branch(V(Math.cos(a) * out * 0.75, -0.15, Math.sin(a) * out * 0.75), V(Math.cos(a) * out * 0.8, 1, Math.sin(a) * out * 0.8), 3.1 - out * 0.4 + rnd() * 0.5, 0.046 - out * 0.014, 1, 0.3, 0.03, 0.2, 4);
      twigs(s, 2, 0.12, 0.85, 0.75); for (const c of fork(s, 5, 0.18, 0.94, 0.62, 1.25, 3, 0.26, 0.1)) twigs(c, 2, 0.2, 0.85, 0.42, 0.4);
    }
    const s = all[0]; trunk = [point(s.p[0], 0.05), point(s.p[2], s.r[2]), point(s.p[4], 0)];
  }
  return { all, shoots, trunk };
}

/** The wood close by, with bark around it. The skin of aspens is marked by a high number, see the shader below. */
function woodOf(tree: Tree, kind: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], skin: number[] = [], col: number[] = [], idx: number[] = [], [low, high] = WOOD[kind];
  for (const { p: path, r, level } of tree.all) {
    const first = pos.length / 3, sides = [9, 7, 5, 3][level], girth = Math.max(0.12, r[0] * 6.283) * 1.6; let up = level * 3.7, side = V(1);
    path.forEach((p, i) => {
      const d = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize(); side = side.sub(d.clone().multiplyScalar(side.dot(d))).normalize();
      const other = d.clone().cross(side), t = THREE.MathUtils.smoothstep(p.y, 0.2, topOf(kind)), foot = !level && !i ? 1.35 : 1; if (i) up += p.distanceTo(path[i - 1]);
      for (let j = 0; j <= sides; j++) { const a = (j / sides) * Math.PI * 2, n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a)); pos.push(p.x + n.x * r[i] * foot, p.y + n.y * r[i], p.z + n.z * r[i] * foot); nor.push(n.x, n.y, n.z); skin.push((j / sides) * girth + (kind === ASPEN ? (level ? 80 : 60) : 0), up * 0.6); for (let k = 0; k < 3; k++) col.push(low[k] + (high[k] - low[k]) * t); }
    });
    for (let i = 0; i + 1 < path.length; i++) for (let j = 0; j < sides; j++) { const a = first + i * (sides + 1) + j, b = a + sides + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, a, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['skin', skin, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  g.setIndex(idx); return g;
}

type P2 = [number, number];
const rgb = (k: number[], l = 1, a = 1) => `rgba(${k.map((v) => Math.min(255, Math.round(v * l))).join()},${a})`;
const RODS = [150, 134, 114], SNOW = [226, 233, 243];
/** Draws lines of one kind all at once: that is quick, and where they cross they get no denser. */
const strokes = (g: CanvasRenderingContext2D, lines: P2[][], wide: number, colour: string) => { g.strokeStyle = colour; g.lineWidth = wide; g.beginPath(); for (const q of lines) { g.moveTo(...q[0]); for (const e of q.slice(1)) g.lineTo(...e); } g.stroke(); };
/** A shoot with smaller ones on both sides, that all bend a little up. Adds its lines to three heaps, so that they can have three tones. */
function sprig(to: P2[][][], rnd: () => number, x: number, y: number, a: number, long: number, many: number, bend: number, less = 0.5) {
  const q: P2[] = [[x, y]], n = 6, step = many ? n / many : 99; let next = step * 0.4;
  for (let i = 0; i < n; i++) {
    a += (rnd() - 0.5) * 0.24 + Math.sin(-1.57 - a) * bend; const u = x + (Math.cos(a) * long) / n, v = y + (Math.sin(a) * long) / n;
    for (; next < i + 1; next += step) { const f = next - i, s = Math.round(next / step) % 2 ? 1 : -1; sprig(to, rnd, x + (u - x) * f, y + (v - y) * f, a + s * (0.34 + rnd() * 0.36), long * less * (1 - (next / n) * 0.55) * (0.6 + rnd() * 0.8), Math.floor(many * 0.3), bend, 0.42); }
    x = u; y = v; q.push([x, y]);
  }
  to[Math.floor(rnd() * 3)].push(q);
}
/** A canvas as a texture. Where there is nothing it still has the colour of twigs, else they would turn black from afar. */
function textureOf(g: CanvasRenderingContext2D, size: number): THREE.Texture {
  const d = g.getImageData(0, 0, size, size).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { for (let j = 0; j < 3; j++) d[i + j] = RODS[j]; }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), size, size); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; t.userData.size = size;
  return t;
}
const board = (size: number) => { const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!; c.width = c.height = size; g.lineCap = g.lineJoin = 'round'; return g; };

/** Four shoots, each in a quarter, that grow from left to right. */
function shootPicture(): THREE.Texture {
  const g = board(SIZE), H = SIZE / 2; let n = 0; const rnd = () => hash(++n, 77);
  for (let k = 0; k < 4; k++) {
    g.save(); g.translate((k % 2) * H, Math.floor(k / 2) * H); g.beginPath(); g.rect(1, 3, H - 4, H - 6); g.clip();
    const heaps: P2[][][] = [[], [], []]; sprig(heaps, rnd, 0, H / 2, (rnd() - 0.5) * 0.2, H * 0.93, 8 + k, 0, 0.64);
    heaps.forEach((l, i) => { strokes(g, l, 1.05, rgb(RODS, [0.8, 0.98, 1.2][i], 0.95)); });
    // The stalk itself is a little thicker at its foot.
    const main = heaps.flat().sort((a, b) => Math.abs(b[6][0] - b[0][0]) - Math.abs(a[6][0] - a[0][0]))[0]; for (let i = 0; i < 6; i++) strokes(g, [[main[i], main[i + 1]]], 2.3 - i * 0.25, rgb(RODS, 0.72));
    g.restore();
  }
  return textureOf(g, SIZE);
}

/** How far the twigs of a tree reach to the side, down and up. */
const roomOf = (t: Tree) => { const all = [...t.shoots.map((s) => s.at.clone().addScaledVector(s.way, 0.9)), ...t.all.filter((b) => b.level > 1).flatMap((b) => b.p)]; return { wide: Math.max(...all.map((p) => Math.hypot(p.x, p.z))) + 0.15, low: Math.max(-0.05, Math.min(...all.map((p) => p.y)) - 0.15), high: Math.max(...all.map((p) => p.y)) + 0.15 }; };
type Room = ReturnType<typeof roomOf>;

/** Each kind of crown as it looks from the side, and one from above. */
function crownPicture(trees: Tree[], rooms: Room[], whole = false): THREE.Texture {
  const g = board(SIZE); let n = 0; const rnd = () => hash(++n, 57);
  for (const [k, [left, top, W, H]] of PLACE.entries()) {
    const up = k < trees.length, tree = trees[up ? k : GARDEN], { wide, low: base, high } = rooms[up ? k : GARDEN], low = whole ? 0 : base, sx = (W / 2 - 3) / wide, sy = up ? (H - 4) / (high - low) : sx;
    const at = (p: THREE.Vector3): P2 => (up ? [W / 2 + p.x * sx, 2 + (high - p.y) * sy] : [W / 2 + p.x * sx, H / 2 + p.z * sx]);
    // The three cards of a tree show the same picture, so each has only what grows more along it than across.
    const seen = (p: THREE.Vector3, i: number) => whole || !up || Math.abs(p.x) > Math.abs(p.z) * 0.55 || hash(i, 58) < 0.35;
    g.save(); g.translate(left, top); g.beginPath(); g.rect(1, 1, W - 2, H - 2); g.clip();
    const heaps: P2[][][] = [[], [], []];
    tree.shoots.forEach(({ at: p, way }, i) => { const e = p.clone().add(way); if (!seen(e, i)) return; const [x, y] = at(p), [u, v] = at(e), long = Math.hypot(u - x, v - y); if (long > 3) sprig(heaps, rnd, x, y, Math.atan2(v - y, u - x), long * 1.05, k === WILLOW ? 4 : 6, 0.05); });
    heaps.forEach((l, i) => strokes(g, l, 0.62, rgb(RODS, [0.86, 1.02, 1.2][i], 0.74)));
    for (const [i, b] of tree.all.entries()) if ((whole || b.level > 1) && seen(b.p[b.p.length - 1], i + 400)) {
      const q = b.p.map(at);
      for (let j = 0; j + 1 < q.length; j++) { const w = Math.max(0.75, (b.r[j] + b.r[j + 1]) * sx * 0.8), [[ax, ay], [bx, by]] = [q[j], q[j + 1]], flat = Math.abs(bx - ax) / (Math.hypot(bx - ax, by - ay) + 0.01); strokes(g, [[q[j], q[j + 1]]], w, rgb(RODS, b.level > 2 ? 0.86 : 0.74, 0.95)); if (up && flat > 0.4 && b.level < 3) strokes(g, [[[ax, ay - w * 0.5], [bx, by - w * 0.5]]], Math.max(0.9, w * 0.6), rgb(SNOW, 1, 0.9)); }
      // Snow stays longest where a branch forks.
      const [[ax, ay], [bx, by]] = q, f = 3.5 / Math.max(3.5, Math.hypot(bx - ax, by - ay)); if (up && (b.level === 2 || rnd() < 0.4)) strokes(g, [[[ax, ay - 0.7], [ax + (bx - ax) * f, ay + (by - ay) * f - 0.7]]], 1.5, rgb(SNOW, 1, 0.85));
    }
    g.restore();
  }
  g.fillStyle = '#fff'; g.fillRect(SIZE - 6, SIZE - 6, 6, 6);
  return textureOf(g, SIZE);
}

const tones = (...l: number[][]) => l.map(([r, g, b]) => new THREE.Color().setRGB(r, g, b));
/** What the colour of the twigs is multiplied with, for each kind. */
const TONES = [tones([1.04, 0.98, 0.88], [1.14, 1.04, 0.86], [0.95, 0.92, 0.88], [1.1, 0.96, 0.8]), tones([0.94, 0.82, 0.74], [1.02, 0.9, 0.78], [0.86, 0.79, 0.75], [1.0, 0.76, 0.66]), tones([0.98, 0.95, 0.9], [1.08, 1.02, 0.92], [0.9, 0.9, 0.88]), tones([0.98, 0.9, 0.8], [1.06, 0.98, 0.82], [0.9, 0.86, 0.82]), tones([1.5, 0.98, 0.5], [1.46, 1.1, 0.54], [1.46, 0.82, 0.46], [1.24, 0.96, 0.66], [1.36, 0.7, 0.46])];

/** Metres from the eye between which a tree close by turns into one far away, and how far from the rider trees must have their real wood for that: he goes on up to twelve metres before they are picked anew. */
const MEET = [38, 48], REAL = 62;
const LIMBS = 6, /** For each kind: three points of the trunk, two of each limb, the room of the crown, its place in the picture, the colour of the wood at the foot and high up. */ ROW = 3 + LIMBS * 2 + 4;
const glsl = (n: number) => n.toFixed(4), FADE = `smoothstep(${glsl(MEET[1])}, ${glsl(MEET[0])}, distance(cameraPosition, instanceMatrix[3].xyz))`;
type Look = (s: THREE.WebGLProgramParametersWithUniforms) => void;
/** Changes the shader of a material after everybody else has. */
function shaped(m: THREE.Material, name: string, look: Look) {
  const old = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => `${key}/${name}`; m.onBeforeCompile = function (s, r) { old.call(this, s, r); look(s); };
}
/** Snow throws back a good deal of light from below, more than the usual maps know. */
const GLOW = 1.4;
/** Leaves let yellow light through, twigs do not: this takes it back. */
const DULL = 'outgoingLight *= vec3(.78, .87, 1.32);\n#include <opaque_fragment>';

/** All trees without leaves. near: the lists for the wood close by, one for each kind. leaves: makes the usual material for leaves with a picture under a number of its own. */
export class Twigs {
  readonly frames = PLACE.map(([x, y, w, h]) => new THREE.Vector4(x + 1, y + h - 1, w - 2, 2 - h).divideScalar(SIZE));
  readonly profile: THREE.Texture;
  readonly far: Many; private shoots: Many; readonly all: Many[]; private banks = new Map<number, boolean>();
  /** So many of the far ones, the nearest, can throw a shadow into the map of the street. */ street = 0; readonly rooms: Room[];

  constructor(private near: Many[], leaves: (number: number, picture: () => THREE.Texture) => THREE.Material, afar: number) {
    const trees = near.map((_, k) => grow(k)), rooms = this.rooms = trees.map(roomOf);
    this.profile = profile ??= crownPicture(trees, rooms, true);
    this.far = this.crowns(trees, rooms, leaves(5, () => crownPicture(trees, rooms)), afar);
    this.shoots = this.sprigs(trees, rooms, leaves(6, shootPicture));
    this.all = [this.far, this.shoots];
    const wood = bark();
    shaped(wood, 'bare', (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvNear = ${FADE};`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace('#include <alphamap_fragment>', `if (vNear <= sift_()) discard;
        if (vSkin.x > 50.) { // aspens are smooth and pale, with black eyes where boughs have fallen off and fine lines across
          diffuseColor.rgb = vColor.rgb * mix(vec3(1.), k.rel, .16); float trunk_ = 1. - step(75., vSkin.x);
          vec2 q_ = vec2(vSkin.x * 2.6, vSkin.y * 3.1), c_ = floor(q_), o_ = fract(q_) - .5 - .5 * (vec2(h21(c_ + 3.), h21(c_ + 9.)) - .5); float eye_ = 1. - smoothstep(.55, 1., length(o_ / vec2(.3, .1 + .07 * h21(c_ + 5.))) + .5 * vnoise(vSkin * 34.));
          eye_ = max(eye_ * step(.42, h21(c_)), .55 * smoothstep(.72, .9, vnoise(vec2(vSkin.x * 5., vSkin.y * 46.)))); diffuseColor.rgb *= 1. - .84 * eye_ * trunk_;
        }\n#include <alphamap_fragment>`).replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * RECIPROCAL_PI * lxLightOn(litAround, litTurn) * ${glsl(GLOW - 1)};\n#include <opaque_fragment>`);
    });
    frost(wood, 'bark');
    near.forEach((m, k) => { m.mesh.geometry.dispose(); m.mesh.geometry = woodOf(trees[k], k); m.mesh.material = wood; });
  }

  /** From afar. */
  private crowns(trees: Tree[], rooms: Room[], m: THREE.Material, afar: number): Many {
    const points: THREE.Vector4[] = [], pos: number[] = [], nor: number[] = [], uv: number[] = [], shade: number[] = [], bone: number[] = [];
    trees.forEach((t, k) => {
      const { wide, low, high } = rooms[k], [x, y, w, h] = PLACE[k], limbs = t.all.filter((b) => b.level < 3 && b !== t.all[0]).sort((a, b) => b.r[0] * b.p[0].distanceTo(b.p[b.p.length - 1]) - a.r[0] * a.p[0].distanceTo(a.p[a.p.length - 1]));
      const heads = k === COTTONWOOD ? limbs.filter((b) => b !== t.all[t.all.length - 1]) : limbs;
      points.push(...t.trunk); for (const b of heads.slice(0, LIMBS)) points.push(new THREE.Vector4(b.p[0].x, b.p[0].y, b.p[0].z, b.r[0]), new THREE.Vector4(...b.p[b.p.length - 1].toArray(), 0));
      points.push(new THREE.Vector4(wide, low, high, 0), new THREE.Vector4(x + 1, y + 1, w - 2, h - 2).divideScalar(SIZE), new THREE.Vector4(...WOOD[k][0], topOf(k)), new THREE.Vector4(...WOOD[k][1], 0));
    });
    const point = (p: number[], n: number[], u: number, v: number, light: number, which: number) => { pos.push(...p); nor.push(...n); uv.push(u, v); shade.push(light); bone.push(which); };
    // Wood: the normal says to which side a corner goes, and all else is in uPoints. A limb ends in a point.
    const wood = (a: number, b: number, pointed: boolean) => { for (let j = 0; j < 3; j++) { const corner = (i: number, s: number) => { const w = ((j + s) * Math.PI * 2) / 3; point([0, 3, 0], [Math.cos(w), 0, Math.sin(w)], PLAIN, PLAIN, 0.62, i); }; corner(a, 0); corner(b, 0); corner(a, 1); if (!pointed) { corner(a, 1); corner(b, 0); corner(b, 1); } } };
    wood(0, 1, false); wood(1, 2, true); for (let i = 0; i < LIMBS; i++) wood(3 + i * 2, 4 + i * 2, true);
    // The light falls on a card as on a round crown. None of its normals points up, or it would be snowed in as a whole.
    const card = (c: number[][], uvs: number[][], light: number[], face: number, which: number) => { for (const j of [0, 2, 3, 0, 3, 1]) { const n = V(c[j][0], 0, c[j][2]).normalize().multiplyScalar(0.8).add(V(Math.cos(face) * 0.42, 0.12, Math.sin(face) * 0.42)).normalize(); point(c[j], n.toArray(), uvs[j][0], uvs[j][1], light[j >> 1], which); } };
    for (let k = 0; k < 3; k++) { const a = [0, 1.047, -1.047][k], x = Math.cos(a), z = Math.sin(a); card([[-x, 0, -z], [x, 0, z], [-x, 1, -z], [x, 1, z]], [[0, 1], [1, 1], [0, 0], [1, 0]], [0.5, 0.74], a + 1.571 + k * 3.1416, -1); }
    for (const [y, r, a] of [[0.34, 0.95, 0.3], [0.68, 0.7, 1.4]]) card([[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, t]) => [(s * Math.cos(a) - t * Math.sin(a)) * r, y, (s * Math.sin(a) + t * Math.cos(a)) * r]), [[0, 1], [1, 1], [0, 0], [1, 0]], [0.62, 0.62], a, -2);
    const g = new THREE.BufferGeometry(), shadow = new THREE.MeshDepthMaterial({ map: (m as THREE.MeshLambertMaterial).map, side: THREE.DoubleSide }), [ax, ay, aw, ah] = PLACE[PLACE.length - 1].map((n) => glsl(n / SIZE));
    for (const [name, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['shade', shade, 1], ['bone', bone, 1]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    m.alphaTest = 0; // so that the sieve in film/marks.ts lets through as much as there is between the twigs
    // pick: which kind, and whether its real wood stands there too. vFar: how much of it is to be seen, 1 for wood, snow on the wood or how dense a card is.
    const body: (seen: string) => Look = (seen) => (s) => {
      s.uniforms.uPoints = { value: points };
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float bone; attribute vec3 pick; varying vec3 vFar; uniform vec4 uPoints[${points.length}];`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n{ int k_ = int(pick.x + .5) * ${ROW}, i_ = int(bone + .5); ${seen}
          if (bone > -.5) { vec4 b_ = uPoints[k_ + i_]; transformed = b_.xyz + normal * b_.w; vec3 way_ = i_ < 3 ? vec3(0., 1., 0.) : normalize(uPoints[k_ + (((i_ - 3) / 2) * 2 + 4)].xyz - uPoints[k_ + (((i_ - 3) / 2) * 2 + 3)].xyz); vFar.yz = vec2(1., smoothstep(.12, .4, -dot(way_, normal))); }
          else { vec4 b_ = uPoints[k_ + ${ROW - 4}], c_ = bone < -1.5 ? vec4(${ax}, ${ay}, ${aw}, ${ah}) : uPoints[k_ + ${ROW - 3}]; transformed = vec3(position.x * b_.x, mix(b_.y, b_.z, position.y), position.z * b_.x); vMapUv = c_.xy + uv * c_.zw; vFar.yz = vec2(0., bone < -1.5 ? .6 : 1.); }
          if (vFar.x < .004) transformed = vec3(0.); }`);
    };
    shaped(m, 'bare', body(`vFar.x = 1. - pick.y * ${FADE};`));
    shaped(m, 'far', (s) => {
      s.vertexShader = s.vertexShader.replace(/vShade = shade;[^\n]*/, 'vShade = shade; float high_ = transformed.y * .5; vec3 moved_ = wind(instanceMatrix[3].xyz, uTime) * high_; transformed += moved_; moved_ = mat3(instanceMatrix) * (moved_ - wind(instanceMatrix[3].xyz, uWas) * high_);').replace('#include <project_vertex>', `if (bone > -.5) { int k_ = int(pick.x + .5) * ${ROW}; vec4 l_ = uPoints[k_ + ${ROW - 2}]; vColor.rgb = mix(l_.rgb, uPoints[k_ + ${ROW - 1}].rgb, smoothstep(.2, l_.w, transformed.y)) * pick.z; }\n#include <project_vertex>`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFar;').replace('#include <alphamap_fragment>', `{ float away_ = length(vViewPosition); if (vFar.x < 1. && 1. - vFar.x > sift_()) discard;
        diffuseColor.a *= smoothstep(${glsl(afar * 0.95)}, ${glsl(afar * 0.72)}, away_);
        if (vFar.y > .5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.71, .8, .94), vFar.z * .4);
        else { // from above one looks through the thin side of the crown
          float down_ = abs((vec4(vViewPosition, 0.) * viewMatrix).y) / away_; diffuseColor.a *= (.84 - .3 * smoothstep(.12, .7, down_)) * smoothstep(.08 / vFar.z, .4 / vFar.z, abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), vViewPosition)) / away_) * vFar.z; } }\n#include <alphamap_fragment>`)
        .replace('#include <opaque_fragment>', `if (vFar.y > .5) { // wood lets no light through, so it gets the same as the one close by
          vec3 sun_ = vec3(0.);
          #if NUM_DIR_LIGHTS > 0
            sun_ = directionalLights[0].color * max(dot(normalize(vNormal), directionalLights[0].direction), 0.); if (sun_.r > .01) sun_ *= lxShadow(litAt, litTurn);
          #endif
          outgoingLight = diffuseColor.rgb * RECIPROCAL_PI * (lxLightOn(litAround, litTurn) * ${glsl(GLOW)} + lxLamps(litAt, litFlat, litTurn) + sun_);
        } else ${DULL}`);
    });
    shaped(shadow, 'bare', body('vFar.x = bone > -.5 ? 1. - pick.y : 1.;'));
    // About half of a crown lets the sun through.
    shaped(shadow, 'far', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'if (diffuseColor.a < .16 + .9 * fract(52.98 * fract(dot(floor(vMapUv * 512.), vec2(.0671, .00584))))) discard;'); });
    const many = new Many(g, m, 5000, true, true, 'pick'), { mesh } = many;
    mesh.customDepthMaterial = shadow; g.addEventListener('dispose', () => shadow.dispose());
    // Close by the real branches have shadows of their own.
    let shown = 0;
    mesh.onBeforeShadow = (_r, _o, _c, s) => { shown = mesh.count; const half = (s as THREE.OrthographicCamera).right; mesh.count = half < 20 ? 0 : half < 100 ? this.street : many.n; };
    mesh.onAfterShadow = () => { mesh.count = shown; };
    return many;
  }

  /** The fine shoots close by. All kinds share one list of cards: where each one is stands in a small table, a row for each kind. */
  private sprigs(trees: Tree[], rooms: Room[], m: THREE.Material): Many {
    const most = Math.max(...trees.map((t) => t.shoots.length)), table = new Float32Array(most * 3 * trees.length * 4), pos: number[] = [], nor: number[] = [], uv: number[] = [], shade: number[] = [];
    trees.forEach((t, k) => t.shoots.forEach(({ at, way }, i) => {
      const o = (k * most + i) * 12, long = way.length(), a = hash(i, 91, k) * 6.283, u = way.clone().cross(Math.abs(way.y) > long * 0.95 ? V(1) : UP).normalize(), side = u.multiplyScalar(Math.cos(a)).addScaledVector(way.clone().normalize().cross(u), Math.sin(a)).normalize().multiplyScalar(long * 0.95), { low, high } = rooms[k], h = (at.y + way.y - low) / (high - low);
      table.set([at.x, at.y, at.z, Math.floor(hash(i, 92, k) * 4), way.x * 1.1, way.y * 1.1, way.z * 1.1, 0.5 + 0.26 * h, side.x, side.y, side.z, 0], o);
    }));
    for (let i = 0; i < most; i++) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { pos.push(x, y, i); nor.push(0, 0, 1); uv.push(x, y); shade.push(0.6); }
    const g = new THREE.BufferGeometry(), data = new THREE.DataTexture(table, most * 3, trees.length, THREE.RGBAFormat, THREE.FloatType); data.needsUpdate = true;
    for (const [name, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['shade', shade, 1]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    g.addEventListener('dispose', () => data.dispose()); m.alphaTest = 0;
    shaped(m, 'bare', (s) => {
      s.uniforms.uShoots = { value: data };
      // They sway at their tips and stay where they grow from the wood.
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 pick; varying float vNear; uniform highp sampler2D uShoots;').replace(/vShade = shade;[^\n]*/, 'vec3 moved_ = wind(instanceMatrix[3].xyz, uTime) * position.x; transformed += moved_; moved_ = mat3(instanceMatrix) * (moved_ - wind(instanceMatrix[3].xyz, uWas) * position.x);')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n{ ivec2 i_ = ivec2(int(position.z + .5) * 3, int(pick.x + .5)); vec4 a_ = texelFetch(uShoots, i_, 0), b_ = texelFetch(uShoots, i_ + ivec2(1, 0), 0), c_ = texelFetch(uShoots, i_ + ivec2(2, 0), 0); vNear = ${FADE};
          transformed = vNear < .004 ? vec3(0.) : a_.xyz + b_.xyz * position.x + c_.xyz * (position.y - .5); vShade = b_.w; vMapUv = (vec2(mod(a_.w, 2.), floor(a_.w * .5)) + .004 + .992 * uv) * .5;
          vec2 o_ = a_.xz + b_.xz; o_ /= max(length(o_), .05); vNormal = normalize(normalMatrix * mat3(instanceMatrix) * vec3(o_.x, .3, o_.y)); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace('#include <alphamap_fragment>', 'if (vNear <= sift_()) discard; { vec2 px_ = fwidth(vMapUv) * 512.; diffuseColor.a *= 1. + .2 * clamp(log2(max(px_.x, px_.y)), 0., 3.); }\n#include <alphamap_fragment>').replace('#include <opaque_fragment>', DULL);
    });
    return new Many(g, m, 400, false, true, 'pick');
  }

  /** Whether there is water within thirty paces of a tree. Remembered, because blocks of trees are copied again and again while they grow. */
  private bank(world: World, x: number, z: number): boolean {
    const key = Math.round(x * 4) * 1e6 + Math.round(z * 4); let b = this.banks.get(key);
    if (b === undefined) { b = false; for (let k = 0; k < 16 && !b; k++) { const r = k % 2 ? 12 : 27, w = k * 0.3927; b = world.wet(x + Math.cos(w) * r, z + Math.sin(w) * r); } this.banks.set(key, b); }
    return b;
  }
  /** One tree of the map. turn: also tells one tree from another, d: how far from the rider, high: whether he flies high above. By the river stand willows and cottonwoods, between the houses aspens in groves and garden trees. */
  grow(world: World, turn: number, d: number, x: number, y: number, z: number, size: number, tall: number, high: boolean, gx: number, gz: number) {
    const dice = (turn * 53) % 1;
    this.put(this.bank(world, x, z) ? (dice < 0.52 ? WILLOW : COTTONWOOD) : dice < 0.12 ? COTTONWOOD : grove(gx, gz, 5) + dice * 0.3 < 0.66 ? ASPEN : dice < 0.7 ? GARDEN : YOUNG, turn, d, x, y, z, size, tall, high);
  }
  put(kind: number, turn: number, d: number, x: number, y: number, z: number, size: number, tall: number, high: boolean) {
    const { far, shoots } = this, tone = TONES[kind][Math.floor(((turn * 71) % 1) * TONES[kind].length)], light = 0.86 + ((turn * 37) % 1) * 0.28, wood = this.near[kind], real = !high && d < REAL && !wood.full && !shoots.full;
    if (real) { const id = shoots.add(x, y, z, turn, 0, size, 0, tall); shoots.tint(id, tone, light); shoots.own!.setXYZ(id, kind, 0, 0); wood.tint(wood.add(x, y, z, turn, 0, size, 0, tall), WHITE, light); }
    if (far.full) return;
    if (!far.n) this.street = 0;
    const id = far.add(x, y, z, turn, 0, size, 0, tall); if (d < 125) this.street = far.n; far.tint(id, tone, light); far.own!.setXYZ(id, kind, real ? 1 : 0, light);
  }
}
let profile: THREE.Texture | undefined;
const WHITE = new THREE.Color(1, 1, 1);
