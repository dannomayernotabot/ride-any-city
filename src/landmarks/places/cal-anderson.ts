import * as THREE from 'three';
import { clamp, hash } from '../../shared/geo';
import { place } from '../../scene/many';
import { Act, type Dress, dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS, type Me, type Walkers } from '../../scene/walkers';
import { FLOOR } from '../../scene/turf';
import { waterMaterial } from '../../scene/water';
import { bit } from '../../scene/wear';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { box, dye, flood, group, join, lathe, made, type P2, type P3, type Parts, plate, prism, rect, rod } from '../kit';

// Cal Anderson Park. All numbers are metres east and south of one point on the park's lawn, as OpenStreetMap shows it.
// The stone fountain and the Egyptian Theatre stand in capitol.ts. Here are the two pools below the fountain, the gatehouse of 1901, and the lit playfield.
// The upper pool is plain on purpose: the blocks and curved sills in the real one belong to a work of art of 2005.
const LAT = 47.617, LON = -122.3193, EAST = 1 / 75051, SOUTH = -1 / 111182;
const pi = Math.PI, tau = pi * 2, sides = [-1, 1], iron = 0x16191b, paint = 0x9fb0b2, shade = 0x7d8d90, groove = 0x6d7a7d, coping = 0x747c83, gravel = 0x666f78, seam = 0x4c5157, dark = 0x3c4042;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
/** A block without the sides that nobody sees: 2 its top, 3 its bottom, 4 south, 5 north. */
const facing = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, ...less: number[]) => { const g = box(w, h, d, x, y, z), i = g.index!; g.setIndex(Array.from(i.array as ArrayLike<number>).filter((_, k) => !less.includes(Math.floor(k / 6)))); g.clearGroups(); return dye(g, c); };
/** A pipe without ends. */
const line = (a: P3, b: P3, r: number, c = iron, n = 5) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); return dye(new THREE.CylinderGeometry(r, r, l, n, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l))).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), c); };
const oval = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, n = 8) => dye(new THREE.SphereGeometry(1, n, Math.ceil(n * 0.7)).scale(w, h, d).translate(x, y, z), c);
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (i / (n - 1) - 0.5) * w);
const turned = (g: THREE.BufferGeometry, x: number, z: number, a: number) => g.rotateY(a).translate(x, 0, z);

/** A profile (metres outwards, height) drawn along an outline, whose outside lies to the left. round: the profile has no edges. */
function sweep(p: P2[], profile: P2[], colour: number | ((step: number) => number), closed = true, round = false): THREE.BufferGeometry {
  const n = p.length, pos: number[] = [], nor: number[] = [], rgb: number[] = [], c = new THREE.Color();
  const out = p.map(([x, z], i): P2 => { const [u, v] = p[(i + 1) % n], l = Math.hypot(u - x, v - z) || 1; return [(v - z) / l, (x - u) / l]; });
  const up = profile.slice(1).map(([d, y], k): P2 => { const [e, w] = profile[k], l = Math.hypot(d - e, y - w) || 1; return [(y - w) / l, (e - d) / l]; });
  const soft = (k: number, end: number): P2 => { const o = round ? up[k + (end ? 1 : -1)] : undefined, a = up[k]; if (!o) return a; const l = Math.hypot(a[0] + o[0], a[1] + o[1]) || 1; return [(a[0] + o[0]) / l, (a[1] + o[1]) / l]; };
  const corner = (i: number) => {
    const b = out[i % n], a = !closed && (i === 0) ? b : out[(i + n - 1) % n], q = !closed && i === n - 1 ? a : b, k = a[0] * q[0] + a[1] * q[1], m: P2 = [(a[0] + q[0]) / (1 + k), (a[1] + q[1]) / (1 + k)], l = Math.hypot(...m);
    return { p: p[i % n], m, smooth: k > 0.86 ? [m[0] / l, m[1] / l] as P2 : null };
  };
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = corner(i), b = corner(closed ? (i + 1) % n : i + 1), na = a.smooth ?? out[i], nb = b.smooth ?? out[i];
    for (let k = 0; k + 1 < profile.length; k++) {
      c.set(typeof colour === 'number' ? colour : colour(k));
      const s0 = soft(k, 0), s1 = soft(k, 1), at = (q: typeof a, m: P2, e: number): [P3, P3] => { const [d, y] = profile[k + e], s = e ? s1 : s0; return [[q.p[0] + q.m[0] * d, y, q.p[1] + q.m[1] * d], [m[0] * s[0], s[1], m[1] * s[0]]]; };
      const A = at(a, na, 0), B = at(b, nb, 0), C = at(b, nb, 1), D = at(a, na, 1);
      for (const [q, m] of [A, D, C, A, C, B]) { pos.push(...q); nor.push(...m); rgb.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry(), put = (k: string, v: number[]) => g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
  put('position', pos); put('normal', nor); put('color', rgb);
  return g;
}
/** Splits long sides, so that what lies on the ground can follow it. */
const fine = (p: P2[], most: number, closed = false) => p.flatMap((a, i): P2[] => {
  const b = p[(i + 1) % p.length]; if (!closed && i === p.length - 1) return [a];
  const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / most)); return Array.from({ length: k }, (_, j) => [a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
});
/** A sheet between two lines that run south. */
function sheet(from: number, to: number, west: (z: number) => number, east: (z: number) => number, y: number, colour: number, step = 1.6, cells = 4) {
  const n = Math.ceil((to - from) / step), g = new THREE.PlaneGeometry(1, 1, cells, n).rotateX(-pi / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = from + (p.getZ(i) + 0.5) * (to - from), a = west(z); p.setXYZ(i, a + (east(z) - a) * (p.getX(i) + 0.5), y, z); }
  const o = dye(g, colour), q = o.attributes.position, c = o.attributes.color; for (let i = 0; i < q.count; i++) { const k = 0.9 + 0.2 * hash(Math.round(q.getX(i) * 9), Math.round(q.getZ(i) * 9)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
  return o;
}
const along = (p: P2[]) => (z: number) => { let i = 1; while (i < p.length - 1 && p[i][1] < z) i++; const [a, b] = p[i - 1], [c, d] = p[i]; return a + ((c - a) * (z - b)) / (d - b); };

/** Flat pieces of stone on the ground: four corners each, and how high. */
function tiles(all: { p: P2[]; y: number; c: number }[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], rgb: number[] = [], k = new THREE.Color();
  for (const { p, y, c } of all) { k.set(c); const [a, b, q, d] = p, up = (b[1] - a[1]) * (q[0] - a[0]) - (b[0] - a[0]) * (q[1] - a[1]) > 0; for (const [x, z] of up ? [a, b, q, a, q, d] : [a, q, b, a, d, q]) { pos.push(x, y, z); nor.push(0, 1, 0); rgb.push(k.r, k.g, k.b); } }
  const g = new THREE.BufferGeometry(); for (const [n, v] of [['position', pos], ['normal', nor], ['color', rgb]] as const) g.setAttribute(n, new THREE.Float32BufferAttribute(v, 3)); return g;
}
/** Hairlines between the stones of a coping. They follow its curve. */
function joints(p: P2[], profile: P2[]): Parts {
  const over = profile.slice(1, -1).map(([d, y]): P2 => [d + (d > 0.5 ? 0.005 : -0.005), y + 0.005]);
  return fine(p, 2.6).flatMap(([x, z], i, all) => {
    if (!i || i === all.length - 1) return [];
    const [a, b] = all[i - 1], [c, d] = all[i + 1], m = Math.hypot(x - a, z - b), n = Math.hypot(c - x, d - z), l = Math.hypot(c - a, d - b); if (((x - a) * (c - x) + (z - b) * (d - z)) / (m * n) < 0.85) return [];
    const u = ((c - a) / l) * 0.007, v = ((d - b) / l) * 0.007; return [sweep([[x - u, z - v], [x + u, z + v]], over, seam, false, true)];
  });
}

// ---- What shines at night ----

/** A piece of light: its colour, how strong it is, and whether it is as bright at its edge as in its middle. */
function beam(g: THREE.BufferGeometry, colour: number, power: number, even = false) {
  const o = g.index ? g.toNonIndexed() : g, n = o.attributes.position.count, c = new THREE.Color(colour).multiplyScalar(power), rgb = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
  o.deleteAttribute('normal'); o.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); if (even) (o.attributes.uv.array as Float32Array).fill(0.5); return o;
}
/** Light on the ground, fine enough to follow the land. */
const below = ([x, z]: P2, r: number, colour: number, power: number) => beam(new THREE.RingGeometry(0.01, r, 9, Math.ceil(r / 1.4)).rotateX(-pi / 2).translate(x, 0.075, z), colour, power);
/** A globe that shines, and what falls on the ground around it. */
const globeLight = (p: P2) => [beam(new THREE.SphereGeometry(0.245, 10, 5).translate(p[0], 3.6, p[1]), 0xffe3b4, 1.9, true), below(p, 5.5, 0xffc676, 0.24)];
/** All of it in one piece, added to the picture when it gets dark. */
function shining(parts: Parts) {
  const k = document.createElement('canvas'); k.width = k.height = 64;
  const g = k.getContext('2d')!, f = g.createRadialGradient(32, 32, 1, 32, 32, 32); f.addColorStop(0, '#fff'); f.addColorStop(0.35, '#777'); f.addColorStop(0.7, '#1a1a1a'); f.addColorStop(0.92, '#000'); g.fillStyle = f; g.fillRect(0, 0, 64, 64);
  const all = laid(parts), o = new THREE.Mesh(all, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(k), vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -80 }));
  o.name = 'glow'; o.visible = false; return o;
}
const lit = (o: THREE.Object3D, night: number) => { const g = o.getObjectByName('glow') as THREE.Mesh; g.visible = night > 0.02; (g.material as THREE.MeshBasicMaterial).opacity = night; };

// ---- How the park lies on the land ----

/** The promenades on both sides of the pools, their middle lines. */
const west = along([[-20.2, -115.6], [-24.7, -69.7], [-25.6, -60.8], [-31.6, -8.3]]), east = along([[-8.7, -115.6], [-2.6, -65.7], [5, -7.9]]);
type Ground = (x: number, z: number) => number;
type Land = (x: number, z: number) => number | null;
/** The edges of the upper pool, which the map has cut out of the lawn. */
const poolWest = along([[-15.1, -102.4], [-16.4, -101.9], [-17.8, -100.9], [-18.8, -99.4], [-21.6, -68.5]]), poolEast = along([[-13.5, -102.4], [-11.5, -101.7], [-10.2, -100.5], [-9.5, -99.3], [-6, -68.6]]);
/** The land as the model sees it, read once for every metre. Where the upper pool is, it goes straight from one side to the other. */
function groundOf(o: THREE.Object3D, [ax, az]: P2, land: Land): Ground {
  const read: Ground = (x, z) => (land(o.position.x + x - ax, o.position.z + z - az) ?? o.position.y) - o.position.y, W = 142, H = 336, seen = new Float32Array(W * H).fill(NaN);
  const dry: Ground = (x, z) => {
    if (z < -106 || z > -67) return read(x, z);
    const q = clamp(z, -102.4, -68.6), a = poolWest(q) - 1.2, b = poolEast(q) + 1.2; if (x <= a || x >= b) return read(x, z);
    const u = read(a, z), v = read(b, z), y = u + ((v - u) * (x - a)) / (b - a), t = clamp((z + 70) / 2.4, 0, 1); return t ? y + (read(x, -67.2) - y) * t : y;
  };
  const node = (i: number, j: number) => { i = clamp(i, 0, W - 1); j = clamp(j, 0, H - 1); const k = j * W + i, v = seen[k]; return v === v ? v : (seen[k] = dry(i - 62, j - 152)); };
  return (x, z) => { const u = x + 62, v = z + 152, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, n = node(i, j), s = node(i, j + 1); return (n + (node(i + 1, j) - n) * a) * (1 - b) + (s + (node(i + 1, j + 1) - s) * a) * b; };
}
/** The still water and the floor of the gatehouse lie level, just above the highest ground there. */
const levelOf = (g: Ground) => Math.max(...[-62, -50, -38, -26, -14].flatMap((z) => [g(west(z) + 2, z), g((west(z) + east(z)) / 2, z), g(east(z) - 2, z)])) + 0.06;
/** One geometry: first what lies on the ground, then what stands level. */
function laid(lie: Parts, level: Parts = []) { const all = [...lie, ...level], g = join(all); g.userData.lie = lie.reduce((a, q) => a + q.attributes.position.count, 0); return g; }
/** Lets everything follow the land. Only when the land is new. */
function settle(o: THREE.Object3D, ground: Ground, level: number, probe: P2[]) {
  const now = probe.map(([x, z]) => ground(x, z).toFixed(2)).join(); if (o.userData.now === now) return; o.userData.now = now;
  o.traverse((m) => {
    if (!(m instanceof THREE.Mesh) || m.geometry.userData.lie === undefined) return;
    const g = m.geometry as THREE.BufferGeometry, p = g.attributes.position, y0 = (g.userData.y ??= Float32Array.from({ length: p.count }, (_, i) => p.getY(i))) as Float32Array, lie = g.userData.lie as number;
    for (let i = 0; i < p.count; i++) p.setY(i, y0[i] + (i < lie ? ground(p.getX(i), p.getZ(i)) : level));
    p.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox();
  });
}
/** The parts keep the park's own numbers, the landmark stands at its middle. */
const at = (middle: P2, ...o: THREE.Object3D[]) => { const g = group(...o); g.position.set(-middle[0], 0, -middle[1]); return group(g); };
const spot = ([x, z]: P2) => ({ lat: LAT + z * SOUTH, lon: LON + x * EAST });
const moved = (p: P2[], [x, z]: P2): P2[] => p.map(([a, b]) => [a - x, b - z]);
/** A wall that nobody rides through. */
const barrier = (a: P2, b: P2, half = 0.06): P2[] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (-(b[1] - a[1]) / l) * half, z = ((b[0] - a[0]) / l) * half; return [[a[0] - x, a[1] - z], [b[0] - x, b[1] - z], [b[0] + x, b[1] + z], [a[0] + x, a[1] + z]]; };

// ---- The pools ----

/** From the channel below the cone down the east side, along the south and up again: the outside lies to the left. */
const upper: P2[] = [[-13.5, -105.9], [-13.5, -102.4], [-11.5, -101.7], [-10.2, -100.5], [-9.5, -99.3], [-6, -68.6], [-21.6, -68.5], [-18.8, -99.4], [-17.8, -100.9], [-16.4, -101.9], [-15.1, -102.4], [-15.1, -105.9]];
const lower: P2[] = [[-23.1, -9.2], [-28.4, -9.2], [-22.2, -63.2], [-5.3, -63.2], [1.8, -9.2], [-3.4, -9.2]];
/** Rounded coping, wide enough to sit on. */
const COPING: P2[] = [[1.1, -0.9], [1.1, 0.34], [1.02, 0.42], [0.82, 0.49], [0.5, 0.52], [0.18, 0.49], [-0.04, 0.42], [-0.14, 0.32], [-0.16, -0.3]];
const MIDDLE: P2 = [-13.5, -58], HOUSE: P2 = [-13.25, -6.31];

const LAMPS: P2[] = [[-28.1, -72], [-29.5, -58.2], [-30.6, -46.3], [-31.9, -34.2], [-32.4, -22.3], [-33.8, -4.9], [-25.6, -96.2], [-23.6, -108.1], [-5.6, -108.4], [-3.2, -96.4], [-0.1, -72.3], [1.6, -58.7], [3.2, -46.6], [4.7, -34.4], [5.5, -22.7], [7.1, -5.7],
  [-1, 8.8], [-12.9, 12.9], [-25, 9.3], [-41.2, -11.9], [-39.6, 4.8], [10.3, 3.2], [22.7, 1.6], [35.8, 4.2], [47.3, 12.1], [48.5, -35.3], [40.2, -60.2], [39.8, -71.2], [47.8, -104], [8.9, -123], [20.5, -127.2], [30.4, -134.1], [-32.4, -131.4], [-40.5, -57.3], [-41.8, -72.6], [-40.1, -88], [-41.3, -103.4]];
const PLAZA: P2[] = [[-31.8, 65.9], [-20.4, 66.3], [-9, 65.7], [2.9, 65.5], [14.2, 65.4], [26.3, 65.3], [37.7, 65.2], [48.4, 65]];
/** The benches in pairs, back to back: x and z of the one that looks at the water. */
const BENCHES: P2[] = [[-4.1, -99], [-3.5, -94.3], [-2.3, -86], [-0.9, -74.9], [-0.3, -70.1], [0.9, -61.4], [1.5, -56.7], [2.7, -49.3], [3.3, -44.5], [4.2, -37.2], [4.8, -32.5], [-24.5, -98.4], [-25, -94.5], [-25.9, -86.2], [-26.4, -82.3], [-26.9, -74.1], [-29.3, -53.5], [-29.7, -48], [-30.1, -44.1], [-31, -36.1], [-31.4, -32.2]];
/** Flower beds between the benches, and the low walls of concrete by the fountain. */
const BEDS: P2[] = [[3.1, -53], [4.6, -41], [5.5, -28.4], [0.7, -65.9], [-30, -50.8], [-31.2, -40], [-32.3, -28.5], [-28.2, -78.2]];
const WALLS: P2[][] = [[[-21.3, -129.7], [-20.1, -130.9], [-18.6, -131.9], [-17.2, -132.5], [-15.6, -133], [-14, -133.3], [-12.4, -133.3], [-10.9, -133], [-9.3, -132.6], [-7.8, -131.9], [-6.4, -131], [-5.1, -129.7]], [[-37.1, -114.2], [-37.2, -119.4], [-37.4, -128.4], [-37.6, -138.6]]];
const benchTurn = ([x, z]: P2) => (x > -14 ? pi / 2 : -pi / 2) - (x > -14 ? 0.13 : -0.11) * (z > -68 ? 1 : 0.8);

const post = () => [lathe([[0.2, -0.3], [0.2, 0.12], [0.14, 0.26], [0.13, 0.62], [0.07, 0.84], [0.055, 3.4]], iron, 6), dye(new THREE.SphereGeometry(0.235, 10, 5).translate(0, 3.6, 0), 0xf3f0e4)];
/** Slats on iron feet with curled arms. It looks north. */
function bench() {
  const p: Parts = [], wood = 0x2d2a26;
  for (const [y, z] of [[0.45, -0.2], [0.455, 0], [0.45, 0.19]]) p.push(facing(1.9, 0.035, 0.13, 0, y, z, wood, 3));
  for (const [y, z] of [[0.64, 0.28], [0.86, 0.33]]) p.push(facing(1.9, 0.16, 0.03, 0, y, z, wood, 3));
  for (const x of [-0.88, 0.88]) p.push(facing(0.05, 0.7, 0.05, x, 0.33, -0.22, iron, 3), facing(0.05, 1, 0.05, x, 0.48, 0.32, iron, 3), facing(0.06, 0.04, 0.54, x, 0.68, 0.02, iron, 5));
  return join(p);
}
/** A soft little cushion of leaves. */
function tuft(w: number, h: number, d: number, colour: number, fine = 0) {
  const g = new THREE.IcosahedronGeometry(1, fine), n = g.attributes.normal, q = g.attributes.position;
  for (let i = 0; i < n.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), k = fine ? 0.84 + 0.32 * hash(Math.round(x * 20 + y * 7), Math.round(z * 20 + w * 90)) : 1; n.setXYZ(i, x + (k - 1) * 2, y + 0.3, z); q.setXYZ(i, x * k, y * k, z * k); }
  g.normalizeNormals(); return dye(g.scale(w, h, d), colour);
}
/** A bush: a dark cushion with leaves all over it. */
function bush(x: number, y: number, z: number, w: number, h: number, seed: number, leaves: number[]) {
  const pos: number[] = [], nor: number[] = [], rgb: number[] = [], c = new THREE.Color();
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4 + seed, v = 1 - ((i + 0.5) / 46) * 1.15, q = Math.sqrt(1 - v * v), n: P3 = [Math.cos(a) * q, v, Math.sin(a) * q], k = 0.95 + 0.3 * hash(i, seed), l = 0.08 + 0.06 * hash(seed, i), t = hash(i, seed + 7) * tau, u = Math.cos(t) * l, d = Math.sin(t) * l;
    c.set(leaves[Math.floor(hash(i, seed + 3) * leaves.length)]).multiplyScalar(0.8 + 0.4 * hash(i, seed + 5));
    for (const [e, f] of [[-0.95, -0.4], [0.95, -0.4], [0, 0.75]]) { pos.push(x + n[0] * w * k + (-Math.sin(a) * u * e + n[0] * f * l * 0.5), y + n[1] * h * k + d * e + f * l, z + n[2] * w * k + (Math.cos(a) * u * e + n[2] * f * l * 0.5)); nor.push(n[0], n[1] + 0.4, n[2]); rgb.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry(); for (const [m, v] of [['position', pos], ['normal', nor], ['color', rgb]] as const) g.setAttribute(m, new THREE.Float32BufferAttribute(v, 3));
  g.normalizeNormals(); return join([g, tuft(w * 0.97, h * 0.97, w * 0.97, 0x46572f).translate(x, y, z)]);
}
/** Tells the water how far it is from where it falls. There it foams. */
function foam(g: THREE.BufferGeometry, far: (x: number, z: number) => number) { const p = g.attributes.position, a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { a[i * 2] = p.getX(i) * 3; a[i * 2 + 1] = far(p.getX(i), p.getZ(i)); } g.setAttribute('grid', new THREE.BufferAttribute(a, 2)); return g; }
/** The water of the lakes, as calm as it gets. */
function water(lie: Parts, level: Parts, colour: number, name: string) {
  for (const p of [...lie, ...level]) if (!p.attributes.grid) foam(p, () => 99);
  const g = laid(lie, level), n = g.attributes.position.count, tint = new THREE.BufferAttribute(new Float32Array(n * 4), 4), c = [(colour >> 16) / 255, ((colour >> 8) & 255) / 255, (colour & 255) / 255];
  for (let i = 0; i < n; i++) tint.setXYZW(i, c[0], c[1], c[2], i < g.userData.lie ? 0.17 : 0.2);
  g.setAttribute('tint', tint);
  // The same program as in the lock at Ballard, which also draws where there is no haze.
  const m = waterMaterial(), compile = m.onBeforeCompile;
  m.customProgramCacheKey = () => 'lock water';
  m.onBeforeCompile = (s, r) => { compile.call(m, s, r); s.fragmentShader = '#ifndef USE_FOG\nconst vec3 fogColor = vec3(.34, .43, .51);\n#endif\n' + s.fragmentShader; };
  const o = new THREE.Mesh(g, m); o.name = name; o.receiveShadow = true; o.layers.enable(FLOOR); return o;
}
function duck() {
  return join([oval(0, 0.07, 0, 0.1, 0.085, 0.19, 0x8c8275, 6), oval(0, 0.11, 0.17, 0.045, 0.04, 0.09, 0x2f2b28, 6), oval(0, 0.1, -0.13, 0.065, 0.075, 0.07, 0x5b3a28, 6), oval(0, 0.23, -0.17, 0.048, 0.055, 0.06, 0x24503d, 6), oval(0, 0.22, -0.245, 0.024, 0.012, 0.035, 0xc2a03c, 5)]);
}

const gull = (x: number, y: number, z: number, a: number) => join([oval(0, 0.2, 0, 0.09, 0.09, 0.2, 0xe9e9e5, 7), oval(0, 0.235, 0.09, 0.1, 0.05, 0.22, 0x9ba2a8, 7), oval(0, 0.33, -0.17, 0.055, 0.06, 0.07, 0xf0f0ec, 7), oval(0, 0.32, -0.25, 0.015, 0.018, 0.05, 0xd8a83c, 4), block(0.02, 0.14, 0.02, -0.04, 0.07, 0, 0xcf9a72), block(0.02, 0.14, 0.02, 0.04, 0.07, 0, 0xcf9a72)]).rotateY(a).translate(x, y, z);

/** Where the water steps down, straight across the upper pool. */
const STEPS = [-94.5, -86.5, -77.5];
/** The round place of slabs, as the map shows it, and the fountain in it. */
const ROUND: P2 = [-14.5, -122.6], FOUNTAIN: P2 = [-14.4, -120.3], WIDE = 9.5;
function paving(edgeW: (z: number) => number, edgeE: (z: number) => number) {
  const all: { p: P2[]; y: number; c: number }[] = [], arc = (r: number, a: number): P2 => [ROUND[0] + Math.sin(a) * r, ROUND[1] + Math.cos(a) * r], n = 46;
  for (let j = 0; j < 5; j++) for (let i = 0; i < n; i++) {
    const r = 3.9 + j * 1.12, a = ((i + (j % 2) * 0.5) / n) * tau, q = tau / n, [x, z] = arc(r + 0.56, a + q / 2); if ((r < 6.7 && Math.hypot(x - FOUNTAIN[0], z - FOUNTAIN[1]) < 5.7) || (z > -116.6 && Math.abs(x + 14.4) < 0.9)) continue;
    const quad = (g: number): P2[] => [arc(r + g, a + g / r), arc(r + 1.12 - g, a + g / r), arc(r + 1.12 - g, a + q - g / r), arc(r + g, a + q - g / r)];
    all.push({ p: quad(0), y: 0.05, c: seam }, { p: quad(0.012), y: 0.056, c: [0x878e94, 0x7f868d, 0x8f959a, 0x7a828a][Math.floor(hash(i, j) * 4)] });
  }
  // Rows of old granite setts on both sides of the channel, between the slabs and the pool.
  for (let j = 0, z = -115; z < -100.2; j++, z += 0.24) for (const s of sides) {
    const edge = s < 0 ? edgeW : edgeE, a = -14.4 + s * (z < -105.9 ? 0.85 : 1.95), b = edge(z) + s * 0.02, from = Math.min(a, b), to = Math.max(a, b), k = Math.round((to - from) / 0.36);
    if (Math.hypot(from - ROUND[0], z - ROUND[1]) < WIDE && Math.hypot(to - ROUND[0], z - ROUND[1]) < WIDE) continue;
    if (j % 5 === 0 && z < -101) all.push({ p: [[a, z], [b, z], [edge(z + 1.2), z + 1.2], [a, z + 1.2]], y: 0.048, c: 0x53575a });
    for (let i = 0; i < k; i++) { const u = from + ((i + (j % 2) * 0.5) * (to - from)) / k, h = hash(i + j * 7, s + 5), v = Math.min(to, u + (to - from) / k - 0.03); if (Math.hypot(u - ROUND[0], z - ROUND[1]) < WIDE - 0.1) continue; all.push({ p: [[u, z + 0.03 * h], [v, z + 0.02], [v, z + 0.215], [u, z + 0.22]], y: 0.056 + 0.006 * h, c: [0xa2a8ad, 0x939a9f, 0x838b93, 0x9a9fa1][Math.floor(h * 4)] }); }
  }
  // Gravel closes the corner where the setts end and the curve of the pool begins.
  for (const [out, one, two] of [[-20.9, -18.5, -19.3], [-7.6, -9.8, -9]]) all.push({ p: [[out, -100.9], [one, -100.9], [two, -98.7], [out, -98.7]], y: 0.04, c: gravel });
  return tiles(all);
}
/** A low wall of concrete with a row of small sunk panels below its cap, and a square block at each end. */
function lowWall(line_: P2[], lie: Parts) {
  const f = fine(line_, 2.6), face = 0x848b92, end = join([block(0.86, 1.72, 0.54, 0, 0.1, 0, face), block(0.96, 0.17, 0.68, 0, 1, 0, coping)]);
  lie.push(sweep(f, [[0.22, -0.8], [0.22, 0.86], [0.3, 0.9], [0.3, 1.04], [-0.3, 1.04], [-0.3, 0.9], [-0.22, 0.86], [-0.22, -0.8]], (k) => (k > 0 && k < 6 ? coping : face), false));
  f.slice(1).forEach(([x, z], i) => {
    const [u, v] = f[i], a = -Math.atan2(z - v, x - u), l = Math.hypot(x - u, z - v), n = Math.round(l / 0.4);
    for (const s of sides) for (const e of row(n, l - 0.4)) for (const [h, y, c] of [[0.19, 0.735, 0x5a6167], [0.022, 0.648, 0x9ca3a8]]) lie.push(turned(dye(new THREE.PlaneGeometry(0.3, h).rotateY(s < 0 ? pi : 0).translate(e, y, s * (c === 0x5a6167 ? 0.224 : 0.228)), c), (x + u) / 2, (z + v) / 2, a));
    if (!i) lie.push(turned(end.clone(), u, v, a)); if (i === f.length - 2) lie.push(turned(end.clone(), x, z, a));
  });
}

function pools() {
  const lie: Parts = [], level: Parts = [], steel: Parts = [];
  const tone = (k: number) => (k < 1 ? 0x5f666c : k > 6 ? 0x454a4e : coping), low = COPING.map(([d, y], i): P2 => [d, i ? y - 0.17 : -1.9]);
  lie.push(sweep(fine(upper, 2.6), COPING, tone, false, true), ...joints(upper, COPING));
  level.push(sweep(fine(lower, 6), low, tone, false, true), ...joints(lower, low));
  // Fine gravel on the promenades, a double row of light setts beside the coping, and slabs between the pools and around the fountain.
  const edgeW = (z: number) => (z < -99.4 ? west(z) + 1.9 : z > -65.8 && z < -63.6 ? -21.9 : along([[-18.8, -99.4], [-21.6, -68.5], [-22.2, -63.2], [-28.4, -9.2]])(z)) - 1, edgeE = (z: number) => (z < -99.3 ? east(z) - 1.9 : along([[-9.5, -99.3], [-6, -68.6], [-5.3, -63.2], [1.8, -9.2]])(z)) + 1;
  lie.push(sheet(-122.4, -6, (z) => west(z) - 4, edgeW, 0.046, gravel), sheet(-122.4, -6, edgeE, (z) => east(z) + 4.2, 0.046, gravel), sheet(-67.6, -64, () => -23.6, () => -3.9, 0.055, 0x7f868c, 0.9, 14), paving(edgeW, edgeE));
  const setts: { p: P2[]; y: number; c: number }[] = [];
  for (const [edge, s] of [[edgeW, -1], [edgeE, 1]] as const) for (let z = -99; z < -9.5; z += 0.56) for (const k of [0, 1]) {
    if (z > -68 && z < -63.6) continue;
    const h = hash(Math.round(z * 50), k + s * 3), v = z + k * 0.25, at_ = (d: number, e: number): P2 => [edge(v + e) + s * (0.17 + k * 0.21 + d), v + e];
    setts.push({ p: [at_(-0.09, -0.265), at_(0.09, -0.265), at_(0.09, 0.265), at_(-0.09, 0.265)], y: 0.056, c: [0xa0a6ab, 0x8c9399, 0xaeb3b6][Math.floor(h * 3)] });
  }
  lie.push(tiles(setts));
  // The upper pool: a thin sheet of water that runs over three straight steps of dark stone.
  const ends = [-102.3, ...STEPS, -68.4], sheetOf = ends.slice(1).map((to, i) => {
    const from = ends[i], last = i === STEPS.length, g = sheet(from, to, poolWest, poolEast, 0.165, 0, 1.1, 4), p = g.attributes.position; if (!last) for (let k = 0; k < p.count; k++) p.setY(k, 0.165 + (0.07 * (p.getZ(k) - from)) / (to - from));
    if (!last) lie.push(block(poolEast(to) - poolWest(to), 0.4, 0.15, (poolEast(to) + poolWest(to)) / 2, 0.042, to + 0.06, dark));
    return foam(g, i ? (_, z) => (z - from - 0.13) * 2.6 : (x, z) => Math.hypot(x + 14.3, z + 102) * 0.75);
  });
  sheetOf.push(sheet(-106.2, -102.2, () => -15.1, () => -13.5, 0.29, 0, 1, 1)); lie.push(block(1.5, 0.5, 0.3, -14.3, 0.02, -102.2, 0x5f6260)); // the lip where the channel falls into the pool
  const still = prism([[-22, -63], [-5.4, -63], [1.65, -9.4], [-28.2, -9.4]], -0.05, 0, 0);
  for (const w of WALLS) lowWall(w, lie);
  const [pole, globe] = post();
  for (const [x, z] of LAMPS) steel.push(pole.clone().translate(x, 0, z), globe.clone().translate(x, 0, z));
  const seat = bench();
  for (const b of BENCHES) { const a = benchTurn(b), s = b[0] > -14 ? 1 : -1; steel.push(turned(seat.clone(), b[0], b[1], a), turned(seat.clone(), b[0] + s * 1.12, b[1], a + pi)); }
  for (const [x, z, a] of [[-20.7, 11.1, -0.5], [-18.1, 12.5, -0.35], [-5.6, 11.3, 0.4], [-3.2, 10.3, 0.55], ...sides.flatMap((e) => [7.3, 9.3, 11.3].map((x) => [HOUSE[0] + e * x, 1.62, pi]))]) steel.push(turned(seat.clone(), x, z, a));
  for (const [x, z] of [[-1.8, -78], [-31.8, -60.5], [6, -27], [-34, -14]] as P2[]) steel.push(lathe([[0.27, 0], [0.31, 0.82], [0.24, 0.96], [0, 1]], iron, 10).translate(x, 0, z));
  for (const [x, z] of BEDS) {
    lie.push(block(1.3, 0.12, 2.2, x, 0.03, z, 0x4f453b)); for (const e of sides) lie.push(block(1.35, 0.5, 0.42, x, 0.22, z + e * 1.28, 0x848b92), block(1.42, 0.09, 0.5, x, 0.5, z + e * 1.28, coping));
    for (let i = 0; i < 5; i++) { const k = i + Math.round(z), h = hash(i, k); lie.push(bush(x + (i % 2 ? 0.3 : -0.3), 0.16, z + (i / 4 - 0.5) * 1.6, 0.44 + 0.1 * h, 0.4 + 0.22 * h, k + 200, (k & 1) ? [0x55693c, 0x66794a, 0x7f6fae, 0x9585c2] : [0x4c6334, 0x5f7a3c, 0xd9962c, 0x56703a])); }
  }
  // Blankets on the lawn, and gulls: on the coping, at a step of the pool and on a lamp.
  for (const [x, z, a, c] of [[17, -44, 0.4, 0xb4493e], [23.5, -58, 1.1, 0x3f6d8c], [12, -29, 0.2, 0xc9a24a], [29, -36.5, 0.8, 0x6b8f6a], [14.5, -83, 0.5, 0x9a5b84], [30, -88, 1.3, 0xd0c7b2]]) lie.push(turned(join([block(1.9, 0.025, 1.6, 0, 0.055, 0, c), block(1.9, 0.027, 0.14, 0, 0.056, 0.45, 0xe5dcc6), block(1.9, 0.027, 0.14, 0, 0.056, -0.45, 0xe5dcc6), block(0.38, 0.26, 0.27, 0.6, 0.18, 0.3, 0x355a78), block(0.39, 0.05, 0.28, 0.6, 0.33, 0.3, 0xe9e6dc)]), x, z, a));
  lie.push(gull(-20.1, 0.515, -90.2, 2.1), gull(-12.6, 0.24, -94.44, 0.4), gull(-3.2, 3.83, -96.4, -1.2));

  const stone = made([block(1, 1, 1, 0, 0, 0, 0)], 'stone'); stone.geometry = laid(lie, level); (stone.material as THREE.Material).polygonOffset = true; Object.assign(stone.material, { polygonOffsetFactor: -1, polygonOffsetUnits: -24 }); stone.layers.enable(FLOOR); // so that no blades of grass grow through
  const black = made([block(1, 1, 1, 0, 0, 0, 0)], 'paint'); black.geometry = laid(steel);
  const birds = new THREE.InstancedMesh(duck(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 6); birds.name = 'ducks'; birds.frustumCulled = false; birds.castShadow = true;
  const o = at(MIDDLE, stone, water(sheetOf, [still], 0x3d464b, 'water'), black, shining(LAMPS.flatMap(globeLight)), birds); o.userData.level = 0.25;
  swim(o, 0); return o;
}
/** Ducks cross the still pool, each on its own round. */
function swim(o: THREE.Object3D, t: number) {
  const m = o.getObjectByName('ducks') as THREE.InstancedMesh, y = o.userData.level as number;
  for (let i = 0; i < 6; i++) { const p = i < 4 ? i * 0.09 : 2.4 + i * 0.2, a = t * 0.021 + p, b = t * 0.013 + p * 2.3, x = -13.5 + 6.6 * Math.sin(a), z = -38 + 17 * Math.sin(b); place(m.instanceMatrix.array as Float32Array, i, x + (i % 3) * 0.5, y + 0.012 * Math.sin(t * 1.7 + i), z + (i % 2) * 0.8, Math.atan2(6.6 * 0.021 * Math.cos(a), -17 * 0.013 * Math.cos(b)), 0, 1.15); }
  m.instanceMatrix.needsUpdate = true;
}

// ---- The gatehouse of the reservoir, 1901 ----

const R = 4.87, HALF = 6.1, FRONT = 6.69, BAY = 4.88;
/** Two round ends, a long side at the water and a porch to the south. */
const housePlan: P2[] = [...Array.from({ length: 19 }, (_, i): P2 => { const a = (i / 18) * pi; return [HALF + Math.sin(a) * R, -Math.cos(a) * R]; }), [BAY, R], [BAY, FRONT], [-BAY, FRONT], [-BAY, R], ...Array.from({ length: 19 }, (_, i): P2 => { const a = pi + (i / 18) * pi; return [-HALF + Math.sin(a) * R, -Math.cos(a) * R]; })];
/** The place on the wall that is s metres from the middle of the north side, and how it is turned. */
const onWall = (s: number): [number, number, number] => { const e = Math.sign(s) || 1, l = Math.abs(s); if (l <= HALF) return [s, -R, 0]; const a = (l - HALF) / R; return [e * (HALF + R * Math.sin(a)), -R * Math.cos(a), Math.atan2(-e * Math.sin(a), Math.cos(a))]; };
/** A blind window with a round top between long and short stones. */
function niche() {
  const p: Parts = [], s = new THREE.Shape([[-0.5, 0.95], [0.5, 0.95], [0.5, 2.75]].map(([x, y]) => new THREE.Vector2(x, y))); s.absarc(0, 2.75, 0.5, 0, pi, false);
  p.push(dye(new THREE.ShapeGeometry(s, 7).rotateY(pi).translate(0, 0, -0.03), shade), block(1.72, 0.17, 0.26, 0, 0.87, -0.06, paint));
  for (const e of sides) for (let i = 0; i < 5; i++) p.push(facing(0.24, 0.345, 0.1, e * 0.62, 1.135 + i * 0.3625, 0.012, paint, 3, 4));
  for (let i = 0; i < 11; i++) { const l = i === 5 ? 0.42 : 0.36; p.push(facing(l, 0.183, 0.1, 0.5 + l / 2, 0, i === 5 ? -0.02 : 0.005, paint, 4).rotateZ(((i + 0.5) / 11) * pi).translate(0, 2.75, 0)); }
  return join(p);
}
function gatehouse() {
  const p: Parts = [], N = 12, h = 4.35 / N, wall: P2[] = [[0.36, -2.6], [0.36, 0.02], [0.02, 0.05]], course = (): P2[] => Array.from({ length: N }, (_, i) => [[-0.04, 0.07 + i * h], [0, 0.105 + i * h], [0, 0.045 + (i + 1) * h]] as P2[]).flat();
  const crown: P2[] = [[0.12, 4.42], [0.14, 4.52], [0.03, 4.6], [0, 4.64], [0, 6.02], [0.1, 6.08], [0.12, 6.3], [0.16, 6.52], [0.56, 6.56], [0.62, 6.74], [0.5, 6.79], [0.08, 6.84], [0.06, 7.5], [0.15, 7.54], [0.15, 7.66], [-0.3, 7.66], [-0.3, 7.1]];
  const profile = [...wall, ...course(), ...crown], first = wall.length + N * 3;
  p.push(sweep(housePlan, profile, (k) => (k < 1 ? 0x909d9f : k < wall.length ? 0x76848a : k < first - 1 ? ((k - wall.length) % 3 < 1 ? groove : (k - wall.length) % 3 < 2 ? paint : groove) : k === first + 10 ? 0x4d5640 : k === first + 9 ? 0x7b8375 : k === first + 6 ? shade : paint)));
  p.push(prism(housePlan, 6.9, 7.12, 0x5c5d59));
  const put = (g: THREE.BufferGeometry, s: number, out = 0) => { const [x, z, a] = onWall(s); return turned(out ? g.translate(0, 0, -out) : g, x, z, a); };
  const window_ = niche(), STEP = 3.72, joint = () => dye(new THREE.PlaneGeometry(0.035, h - 0.07).rotateY(pi), groove);
  for (let i = -5; i <= 5; i++) p.push(put(window_.clone(), i * STEP));
  for (let j = 0; j < N; j++) for (let s = -20.4 + (j % 2) * 0.7; s < 20.5; s += 1.4) { const y = 0.05 + (j + 0.5) * h + 0.015, k = Math.abs(s - Math.round(s / STEP) * STEP); if (k < 0.8 && y > 0.8 && y < 3.6) continue; p.push(put(joint().translate(0, y, 0), s, 0.014)); }
  // Brackets below the cornice, and the panels of the parapet.
  for (let s = -21; s <= 21; s += 0.46) p.push(put(facing(0.17, 0.2, 0.4, 0, 6.42, -0.3, paint, 2, 4), s));
  for (let s = -20.3; s < 20.6; s += 1.45) p.push(put(facing(1.02, 0.3, 0.03, 0, 7.2, -0.07, shade, 4), s));
  for (const x of row(20, 9.3)) p.push(facing(0.17, 0.2, 0.4, x, 6.42, FRONT + 0.3, paint, 2, 5)); for (const x of row(7, 8.7)) p.push(block(1.02, 0.3, 0.03, x, 7.2, FRONT + 0.07, shade));
  for (const e of sides) p.push(lathe([[0.4, 6.9], [0.36, 7.9], [0.34, 8.3], [0.48, 8.4], [0.5, 8.55], [0.3, 8.6], [0, 8.6]], shade, 14).translate(e * 9.4, 0, 0.6));

  // Moss and small ferns have settled on the cornice.
  for (let i = 0; i < 20; i++) { const s = (hash(i, 21) - 0.5) * 42, h = 0.05 + 0.09 * hash(i, 22); p.push(put(tuft(0.12 + 0.2 * hash(i, 23), h, 0.13, i % 3 ? 0x55603a : 0x6f6a3c).translate(0, 6.8, 0), s, 0.3)); }
  // The porch: a door under a wide arch, a blind window on each side, and steps on three sides.
  const front = (g: THREE.BufferGeometry, x: number) => turned(g, x, FRONT, pi);
  for (const x of [-3.1, 3.1]) p.push(front(window_.clone(), x));
  for (const y of row(N, 4.35 - h).map((v) => v + 2.225)) if (y < 2.9) for (const e of sides) p.push(front(block(0.56, h - 0.05, 0.16, e * 1.23, y + 0.02, -0.04, paint), 0));
  for (let i = 0; i < 15; i++) { const l = i === 7 ? 0.82 : 0.72, a = ((i + 0.5) / 15) * pi; p.push(front(block(l, 0.27, 0.16, 0.95 + l / 2, 0, i === 7 ? -0.07 : -0.04, paint).rotateZ(a).translate(0, 2.7, 0), 0)); }
  const lunette = new THREE.Shape(); lunette.moveTo(-0.95, 2.3); lunette.lineTo(0.95, 2.3); lunette.lineTo(0.95, 2.7); lunette.absarc(0, 2.7, 0.95, 0, pi, false);
  p.push(front(plate(lunette, 0.1, -0.06, shade, 12), 0)); for (const e of sides) { p.push(front(block(0.92, 2.3, 0.1, e * 0.465, 1.15, -0.03, 0x5e554d), 0)); for (const y of [0.35, 1.2, 1.95]) p.push(front(block(0.07, 0.2, 0.05, e * 0.88, y, -0.1, 0x3b3733), 0)); p.push(front(block(0.05, 0.26, 0.08, e * 0.09, 1.08, -0.11, 0xb9bdbd), 0)); }
  for (let i = 0; i < 9; i++) { const y = -0.155 * i, w = 2.9 + i * 0.57, d = 0.95 + i * 0.29; p.push(block(w, 0.4 + (i === 8 ? 1.5 : 0), d, 0, y - 0.2 - (i === 8 ? 0.75 : 0), FRONT + d / 2, i % 2 ? 0x828d93 : 0x767f86)); }
  for (const x of [-1.25, 1.25]) { p.push(line([x, 0.92, FRONT + 0.25], [x, 0.92, FRONT + 0.95], 0.025), line([x, 0.92, FRONT + 0.95], [x, -0.35, FRONT + 3.3], 0.025)); for (const [z, y] of [[0.3, 0], [0.95, 0], [2.1, -0.62], [3.3, -1.25]]) p.push(line([x, y - 0.05, FRONT + z], [x, y + 0.92, FRONT + z], 0.025)); }
  // Piers with stone balls, and the low wall with its railing.
  for (const e of sides) {
    for (const x of [5.55, 13.4]) { const z = FRONT + 0.5; p.push(prism(rect(0.86, 0.86, e * x, z), -3, -0.35, paint, rect(0.7, 0.7, e * x, z)), prism(rect(0.72, 0.72, e * x, z), -0.35, 0.1, shade, rect(0.6, 0.6, e * x, z)), prism(rect(0.62, 0.62, e * x, z), 0.1, 0.98, paint), block(0.82, 0.14, 0.82, e * x, 1.02, z, paint), prism(rect(0.7, 0.7, e * x, z), 1.09, 1.27, paint, rect(0.2, 0.2, e * x, z)), oval(e * x, 1.36, z, 0.17, 0.17, 0.17, paint, 10)); }
    p.push(block(7.3, 2.6, 0.34, e * 9.5, -1.9, FRONT + 0.5, paint), block(7.3, 0.12, 0.46, e * 9.5, -0.56, FRONT + 0.5, paint)); for (const x of row(4, 5.4)) p.push(block(1.5, 0.34, 0.04, e * 9.5 + x, -0.9, FRONT + 0.68, shade));
    for (const y of [-0.4, 0.42]) p.push(block(7.2, 0.035, 0.035, e * 9.5, y, FRONT + 0.5, iron)); for (const x of row(40, 7)) p.push(dye(new THREE.CylinderGeometry(0.012, 0.012, 1.02, 3, 1, true).translate(e * 9.5 + x, 0.02, FRONT + 0.5), iron));
  }
  // Shrubs between the wall and the house.
  for (const e of sides) for (let i = 0; i < 13; i++) { const h = hash(i, e + 5); p.push(bush(e * (6 + i * 0.58), -0.2 + 0.1 * h, 5.9 + 0.65 * hash(i, e + 8), 0.42 + 0.14 * h, 0.44 + 0.3 * h, i + e * 20 + 40, i % 5 === 2 ? [0x8c6a3a, 0x74703a, 0x9a7440] : [0x56703a, 0x6a7f44, 0x4c6334])); }
  const stone = made(p, 'stone'); stone.position.y = 0.25; return group(stone);
}

// ---- Bobby Morris Playfield ----

const FIELD: P2 = [18, 122], SEAT: P2[] = [[-13.9, 69.3], [-8.55, 69.2]];
const turfWest = along([[-18.4, 71], [-28.7, 76.2], [-28.7, 169.9], [-24, 173.8]]), turfEast = along([[59.6, 71], [63.8, 74.6], [64.4, 161.6], [63.5, 168], [57.7, 173.8]]);
/** Half of the field is painted. The other half is the same, turned around. */
function turf() {
  const k = document.createElement('canvas'); k.width = k.height = 1024;
  const g = k.getContext('2d')!; g.fillStyle = '#2d6b2a'; g.fillRect(0, 0, 1024, 1024);
  g.setTransform(1024 / 94, 0, 0, 1024 / 53, 1024 / 2, 1024); // the origin is the middle of the field, z runs south
  // One even green with a fine grain, faint seams between the rolls, and worn places before the goals.
  const grain = document.createElement('canvas'), q = grain.getContext('2d')!; grain.width = grain.height = 128; for (let i = 0; i < 700; i++) { q.fillStyle = ['#00000014', '#dfffb012', '#00200018'][i % 3]; q.fillRect(hash(i, 1) * 128, hash(i, 2) * 128, 1 + 3 * hash(i, 4), 1 + hash(i, 5)); }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = g.createPattern(grain, 'repeat')!; g.fillRect(0, 0, 1024, 1024); g.restore();
  g.fillStyle = '#ffffff09'; for (let i = 1; i < 12; i++) g.fillRect(-47, -i * 4.57, 94, 0.07);
  for (const [x, z, r] of [[0, -44, 5], [0, -36, 3.5], [-1.5, -26, 3], [0, 0, 4]]) { const w = g.createRadialGradient(x, z, 0.3, x, z, r); w.addColorStop(0, '#d8d49a1c'); w.addColorStop(1, '#d8d49a00'); g.fillStyle = w; g.fillRect(x - r, z - r, r * 2, r * 2); }
  const tan = '#c6964e', stroke = (c: string, w: number) => { g.strokeStyle = c; g.lineWidth = w; }, ring = (x: number, z: number, r: number, a = 0, b = tau) => { g.beginPath(); g.arc(x, z, r, a, b); g.stroke(); }, disc = (x: number, z: number, r: number) => { g.beginPath(); g.arc(x, z, r, 0, tau); g.fill(); }, seg = (...q: number[]) => { g.beginPath(); g.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) g.lineTo(q[i], q[i + 1]); g.stroke(); };
  // The infield in the northwest corner, with home plate before the backstop.
  const hx = -37.2, hz = -42.2, b = 19.8;
  g.fillStyle = tan; disc(hx, hz, 4.3); g.fillRect(hx, hz - 1.1, b, 2.2); g.fillRect(hx - 1.1, hz, 2.2, b); for (const [x, z] of [[b, 0], [b, b], [0, b]]) disc(hx + x, hz + z, 3.1); disc(hx + 8.6, hz + 8.6, 2.2); disc(hx + 12.1, hz + 12.1, 2.6);
  g.fillStyle = '#fff'; for (const [x, z] of [[b, 0], [b, b], [0, b]]) g.fillRect(hx + x - 0.24, hz + z - 0.24, 0.48, 0.48); g.fillRect(hx - 0.22, hz - 0.22, 0.44, 0.44); g.fillRect(hx + 8.4, hz + 8.4, 0.5, 0.25);
  stroke('#f4f3e6', 0.13); seg(hx, hz + 40, hx, hz, hx + 60, hz); g.strokeRect(hx + 0.4, hz - 1.9, 1.7, 1.2); g.strokeRect(hx - 1.9, hz + 0.4, 1.2, 1.7);
  // A youth pitch across this half in yellow, the large one lengthwise in white.
  stroke('#e8bf3c', 0.12); g.strokeRect(-41.5, -47.5, 80, 43); seg(-1.5, -47.5, -1.5, -4.5); ring(-1.5, -26, 7); for (const e of sides) { const x = -1.5 + e * 40; g.strokeRect(Math.min(x, x - e * 11), -26 - 13, 11, 26); g.strokeRect(Math.min(x, x - e * 4.5), -26 - 6, 4.5, 12); }
  stroke('#fffef2', 0.14); seg(-27, 0, -27, -46, 27, -46, 27, 0); seg(-27, 0, 27, 0); ring(0, 0, 9.15, pi, tau); g.strokeRect(-20.1, -46, 40.2, 16.5); g.strokeRect(-9.2, -46, 18.4, 5.5); ring(0, -35, 9.15, 0.65, pi - 0.65); g.fillStyle = '#fffef2'; disc(0, -35, 0.2); disc(0, 0, 0.25); for (const e of sides) ring(e * 27, -46, 1, e < 0 ? 0 : pi / 2, e < 0 ? pi / 2 : pi);
  const map = new THREE.CanvasTexture(k); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const half = (from: number, to: number) => { const n = 14, q = new THREE.PlaneGeometry(1, 1, 24, n).rotateX(-pi / 2), p = q.attributes.position, uv = q.attributes.uv; for (let i = 0; i < p.count; i++) { const z = from + (p.getZ(i) + 0.5) * (to - from), a = turfWest(z), x = a + (turfEast(z) - a) * (p.getX(i) + 0.5), s = z > FIELD[1] || from >= FIELD[1] ? -1 : 1; p.setXYZ(i, x, 0.045, z); uv.setXY(i, 0.5 + (s * (x - FIELD[0])) / 94, -(s * (z - FIELD[1])) / 53); } return q; };
  const all = join([half(71, 122), half(122, 173.8)]); all.userData.lie = all.attributes.position.count; all.computeVertexNormals();
  const o = new THREE.Mesh(all, new THREE.MeshStandardMaterial({ map, roughness: 0.96, envMapIntensity: 0.5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -30 }));
  o.receiveShadow = true; o.name = 'turf'; o.layers.enable(FLOOR); return o;
}
/** Wire mesh: sheets from four corners, with picture coordinates in metres. */
class Wire {
  private pos: number[] = []; private uv: number[] = [];
  quad(a: P3, b: P3, c: P3, d: P3) { const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]); for (const [p, u, v] of [[a, 0, 0], [b, w, 0], [c, w, h], [a, 0, 0], [c, w, h], [d, 0, h]] as [P3, number, number][]) { this.pos.push(...p); this.uv.push(u / 0.6, v / 0.6); } }
  mesh() {
    const k = document.createElement('canvas'); k.width = k.height = 256; const g = k.getContext('2d')!; g.strokeStyle = '#fff'; g.lineWidth = 2.3;
    for (let i = -8; i <= 16; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 256, 256); g.moveTo(i * 32, 0); g.lineTo(i * 32 - 256, 256); g.stroke(); }
    const map = new THREE.CanvasTexture(k); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); q.computeVertexNormals(); q.userData.lie = this.pos.length / 3;
    const o = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ map, color: 0x23272a, roughness: 0.6, transparent: true, side: THREE.DoubleSide, depthWrite: false })); o.name = 'wire'; return o;
  }
}
/** Runs of fence: from, to, how high, and how high the wall below it is. */
const FENCES: [P2, P2, number, number][] = [[[64.9, 77], [64.9, 164.3], 3, 0], [[56.1, 173.1], [-24, 174.4], 3, 0], [[-28.9, 79.7], [-29.2, 104], 3, 0], [[-29.2, 112], [-29.2, 169.5], 1.3, 0], [[-20.1, 70.9], [-4, 70.8], 3, 0], [[8, 70.4], [28, 70.4], 3.2, 0.85], [[33, 70.4], [51, 70.2], 3.2, 0.85]];
const POLES: P2[] = [[-28.6, 90], [-28.6, 127.6], [-28.6, 164.5], [64.4, 88], [64.4, 126.5], [64.4, 157]];
/** Where the two backstops stand and which way they open. */
const STOPS: [number, number, number][] = [[-26.2, 73.6, -pi * 0.75], [62.2, 170.4, pi * 0.25]];
const HUTS: { x: number; z: number; w: number; d: number; cross?: number }[] = [{ x: 35.05, z: 56.7, w: 12.7, d: 8.8, cross: -1.3 }, { x: 9.05, z: 57.1, w: 5.7, d: 8.8 }];

/** Arches of pipe that widen towards the field, with a wall of planks at the back. The open side looks north. */
function backstop(steel: Parts, wire: Wire, x: number, z: number, a: number) {
  const s = Math.sin(a), c = Math.cos(a), to = ([u, y, v]: P3): P3 => [x + u * c + v * s, y, z - u * s + v * c], n = 12, own: Parts = [];
  const arch = [[2.6, 2.9, 0], [3.8, 3.85, -1.3], [5, 4.7, -2.6], [6.2, 5.4, -3.9]], p = (k: number, i: number): P3 => { const [w, h, v] = arch[k], t = pi * (i / n); return [Math.cos(t) * w, Math.sin(t) * h, v + 1.5]; };
  for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) { own.push(line(p(k, i), p(k, i + 1), 0.045, iron, 5)); if (k < 3) wire.quad(to(p(k, i)), to(p(k, i + 1)), to(p(k + 1, i + 1)), to(p(k + 1, i))); }
  for (const i of [2, 4, 6, 8, 10]) own.push(line(p(0, i), p(3, i), 0.035, 0x5a6064));
  for (const u of [-1.3, 0, 1.3]) own.push(line([u, 0, 1.5], [u, 2.9 * Math.sqrt(1 - (u / 2.6) ** 2), 1.5], 0.035));
  for (let i = 0; i < 6; i++) wire.quad(to([-2.6 * Math.cos((i / 6) * pi), 1.2, 1.5]), to([-2.6 * Math.cos(((i + 1) / 6) * pi), 1.2, 1.5]), to([-2.6 * Math.cos(((i + 1) / 6) * pi), Math.max(1.2, 2.9 * Math.sin(((i + 1) / 6) * pi)), 1.5]), to([-2.6 * Math.cos((i / 6) * pi), Math.max(1.2, 2.9 * Math.sin((i / 6) * pi)), 1.5]));
  for (let i = 0; i < 5; i++) own.push(block(5.1 - (i === 4 ? 0.25 : 0), 0.225, 0.07, 0, 0.12 + i * 0.235, 1.44, [0x5d4a3a, 0x6b5746, 0x544335][i % 3]));
  own.push(block(0.4, 0.5, 0.03, 0.85, 0.85, 1.5, 0xe4e4dc));
  steel.push(turned(join(own), x, z, a));
}
/** Goals with their nets. It opens to the north. */
function goal(steel: Parts, wire: Wire, x: number, z: number, a: number, w: number, h: number) {
  const s = Math.sin(a), c = Math.cos(a), to = ([u, y, v]: P3): P3 => [x + u * c + v * s, y, z - u * s + v * c], own: Parts = [], white = 0xeeeeea, k = w / 2, d = h * 0.75, t = h * 0.3;
  for (const e of sides) own.push(line([e * k, 0, 0], [e * k, h, 0], 0.06, white, 8), line([e * k, h, 0], [e * k, h, t], 0.03, white), line([e * k, h, t], [e * k, 0.05, d], 0.03, white), line([e * k, 0.05, 0], [e * k, 0.05, d], 0.03, white));
  own.push(line([-k, h, 0], [k, h, 0], 0.06, white, 8), line([-k, 0.05, d], [k, 0.05, d], 0.03, white)); steel.push(turned(join(own), x, z, a));
  wire.quad(to([-k, h, 0]), to([k, h, 0]), to([k, h, t]), to([-k, h, t])); wire.quad(to([-k, h, t]), to([k, h, t]), to([k, 0, d]), to([-k, 0, d])); for (const e of sides) wire.quad(to([e * k, 0, 0]), to([e * k, 0, d]), to([e * k, h, t]), to([e * k, h, 0]));
}
/** A park house of 2005: board and batten above concrete block, and a green roof of folded metal. The ridge runs east. */
function hut(p: Parts, light: Parts, { x, z, w, d, cross }: typeof HUTS[number]) {
  const own: Parts = [], wall = 0x938f88, trim = 0xafada5, green = 0x3f5c60, eave = 2.75, rise = 2.5, over = 0.85, glass = 0x39464b, l = Math.hypot(d / 2 + over, rise * (1 + over / (d / 2))), tilt = Math.atan2(rise, d / 2);
  const gable = (width: number, high: number, deep: number) => { const s = new THREE.Shape([[-width / 2, 0], [width / 2, 0], [0, high]].map(([a, b]) => new THREE.Vector2(a, b))); return plate(s, deep, -deep / 2, wall); };
  // Light that falls down the wall: the lower half of a round glow.
  const wash = (a: number, b: number, c: number) => { const g = new THREE.PlaneGeometry(2.6, 1.5).translate(a, b - 0.6, c), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, uv.getY(i) * 0.56); return beam(g, 0xffcf8e, 0.26); };
  const doorLamp = (u: number, y: number, s: number, v: number) => {
    own.push(block(0.24, 0.13, 0.13, u, y, s * (v + 0.06), 0xe9e4d6)); light.push(beam(box(0.25, 0.14, 0.14, u, y, s * (v + 0.06)).translate(x, 0, z), 0xffdca4, 1.8, true), below([x + u, z + s * (v + 0.9)], 2.3, 0xffcf8e, 0.3), wash(x + u, y, z + s * (v + 0.09)));
  };
  own.push(block(w, 1.6, d, 0, 0.35, 0, 0x8a8c8a), block(w - 0.06, eave - 1, d - 0.06, 0, 0.95 + (eave - 1) / 2, 0, wall), block(w + 0.08, 0.1, d + 0.08, 0, 1.18, 0, trim));
  for (const e of sides) { own.push(gable(d, rise, 0.2).rotateY(pi / 2).translate(e * (w / 2 - 0.1), eave, 0)); for (const v of row(9, d - 0.3)) own.push(block(0.05, eave - 1.2 + rise * (1 - Math.abs(v) / (d / 2)) - 0.05, 0.07, e * (w / 2 + 0.01), 1.2 + (eave - 1.2 + rise * (1 - Math.abs(v) / (d / 2))) / 2, v, trim)); }
  const slope = (long: number, s: number, dark_ = green) => { const q: Parts = [block(long, 0.1, l, 0, 0, 0, dark_)]; for (const u of row(Math.round(long / 0.46) + 1, long - 0.08)) q.push(facing(0.045, 0.07, l, u, 0.08, 0, 0x50706f, 3)); q.push(block(long + 0.06, 0.2, 0.05, 0, -0.04, s * l / 2, trim)); return join(q).rotateX(s * tilt).translate(0, eave + rise - (Math.sin(tilt) * l) / 2 + 0.07, s * (Math.cos(tilt) * l) / 2); };
  for (const s of sides) { own.push(slope(w + over * 2, s)); for (const u of row(Math.round(w / 1.05), w - 0.4)) own.push(facing(0.06, eave - 1.25, 0.06, u, 1.2 + (eave - 1.25) / 2, s * (d / 2 + 0.01), trim, 2, 3)); }
  own.push(block(w + over * 2, 0.09, 0.3, 0, eave + rise + 0.13, 0, 0x365054)); for (const e of sides) for (const s of sides) own.push(block(0.06, 0.24, l, 0, 0, 0, trim).rotateX(s * tilt).translate(e * (w / 2 + over), eave + rise - (Math.sin(tilt) * l) / 2, s * (Math.cos(tilt) * l) / 2));
  if (cross !== undefined) { // a cross gable on both long sides, with a clerestory window
    const k = 5.7, up = 1.75, a = Math.atan2(up, k / 2), q = Math.hypot(k / 2 + 0.5, up * (1 + 0.5 / (k / 2)));
    for (const s of sides) {
      own.push(block(k, eave + 0.2, 0.8, cross, (eave + 0.2) / 2, s * (d / 2 + 0.3), wall), gable(k, up, 0.8).translate(cross, eave + 0.18, s * (d / 2 + 0.3)), block(2.2, 0.75, 0.06, cross, eave + 0.55, s * (d / 2 + 0.72), glass)); for (const u of row(4, 2.2)) own.push(block(0.07, 0.8, 0.08, cross + u, eave + 0.55, s * (d / 2 + 0.73), trim));
      for (const e of sides) own.push(block(q, 0.1, 3.4, 0, 0, 0, green).rotateZ(-e * a).translate(cross + e * (Math.cos(a) * q) / 2, eave + 0.2 + up - (Math.sin(a) * q) / 2 + 0.06, s * (d / 2 - 0.45)), block(q, 0.22, 0.06, 0, 0, 0, trim).rotateZ(-e * a).translate(cross + e * (Math.cos(a) * q) / 2, eave + 0.2 + up - (Math.sin(a) * q) / 2, s * (d / 2 + 1.26)));
      for (const u of [-1.55, 1.55]) { own.push(block(1.05, 2.15, 0.08, cross + u, 1.08, s * (d / 2 + 0.71), 0x46655c), block(1.2, 0.1, 0.1, cross + u, 2.2, s * (d / 2 + 0.71), trim)); doorLamp(cross + u, 2.42, s, d / 2 + 0.7); }
    }
  } else for (const s of sides) { for (const u of [-1.35, 1.35]) { own.push(block(0.98, 2.1, 0.08, u, 1.05, s * (d / 2 + 0.03), 0x46655c)); doorLamp(u, 2.36, s, d / 2 + 0.03); } }
  for (const e of sides) own.push(block(0.08, 0.8, 1.7, e * (w / 2 + 0.01), 1.9, -1.4, glass), block(0.08, 0.8, 1.7, e * (w / 2 + 0.01), 1.9, 1.4, glass));
  // What the floodlights of the field throw on the walls to the south.
  for (const [u, k, v, h] of [[0, w, d / 2 + 0.06, 2.55], ...(cross === undefined ? [] : [[cross, 5.7, d / 2 + 0.78, 2.85]])]) light.push(beam(new THREE.PlaneGeometry(k, h).translate(x + u, h / 2 + 0.05, z + v), 0xe9eef0, 0.03, true));
  p.push(join(own).translate(x, 0, z));
}

function playfield() {
  const steel: Parts = [], wood: Parts = [], light: Parts = [], wire = new Wire(), zinc = 0x9aa1a4;
  for (const [a, b, high, low] of FENCES) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 2.9), q = (i: number, y: number): P3 => [a[0] + ((b[0] - a[0]) * i) / n, y, a[1] + ((b[1] - a[1]) * i) / n], turn = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let i = 0; i <= n; i++) steel.push(dye(new THREE.CylinderGeometry(0.04, 0.04, high, 5, 1, true).translate(q(i, 0)[0], high / 2, q(i, 0)[2]), iron));
    for (let i = 0; i < n; i++) {
      const [x, , z] = q(i + 0.5, 0); for (const y of high > 2 ? [high - 0.03, low + (high - low) * 0.45] : [high - 0.03]) steel.push(turned(dye(new THREE.CylinderGeometry(0.026, 0.026, l / n, 3, 1, true).rotateZ(pi / 2).translate(0, y, 0), iron), x, z, turn));
      if (low) steel.push(turned(block(l / n + 0.01, low + 0.4, 0.24, 0, low / 2 - 0.2, 0, 0x8b9297), x, z, turn)); wire.quad(q(i, low), q(i + 1, low), q(i + 1, high), q(i, high));
    }
  }
  for (const [x, z, a] of STOPS) backstop(steel, wire, x, z, a);
  goal(steel, wire, 18, 76, 0 + pi, 7.32, 2.44); goal(steel, wire, 18, 168, 0, 7.32, 2.44); for (const [x, z, a] of [[-23.6, 96, pi / 2 + pi], [59.4, 148, pi / 2]]) goal(steel, wire, x, z, a, 5, 2);
  // Six masts of 24 m, each with a row of floodlights.
  for (const [x, z] of POLES) {
    const s = x < 18 ? 1 : -1; steel.push(dye(new THREE.CylinderGeometry(0.11, 0.26, 24.4, 10, 1, true).translate(x, 12.1, z), zinc), dye(rod(0.42, 0.4, 0.5, x, -0.2, z, 10), 0xa5a29a));
    // The heads look at the field and down.
    for (const [y, n] of [[23.9, 5], [22.5, 4]]) {
      steel.push(block(0.1, 0.1, n * 0.72, x, y, z, zinc));
      for (const v of row(n, (n - 1) * 0.72)) { const aim = (g: THREE.BufferGeometry) => g.rotateZ(s * (pi / 2 - 0.62)).rotateY(s * v * -0.08).translate(x + s * 0.2, y - 0.05, z + v); steel.push(aim(dye(new THREE.CylinderGeometry(0.15, 0.31, 0.36, 8, 1, true).translate(0, -0.18, 0), 0x767d81)), aim(dye(new THREE.CircleGeometry(0.3, 8).rotateX(pi / 2).translate(0, -0.366, 0), 0xdfe5e8))); light.push(aim(beam(new THREE.CircleGeometry(0.31, 8).rotateX(pi / 2).translate(0, -0.375, 0), 0xf4f8ff, 3.2, true))); }
      for (const g of [new THREE.PlaneGeometry(n * 1.5, 5.4).rotateY(pi / 2), new THREE.PlaneGeometry(5.4, 5.4), new THREE.PlaneGeometry(5.4, n * 1.5).rotateX(-pi / 2)]) light.push(beam(g.translate(x + s * 0.5, y - 0.25, z), 0xdfeaff, 0.07));
    }
  }
  for (const h of HUTS) hut(wood, light, h);
  // A pergola between the two houses.
  for (const x of row(5, 11.6)) for (const z of [54.4, 59.2]) wood.push(block(0.42, 2.6, 0.42, 20 + x, 1.2, z, 0xa39f94)); for (const z of [54.4, 59.2]) wood.push(block(13, 0.26, 0.16, 20, 2.62, z - 0.2, 0x7a5b41), block(13, 0.26, 0.16, 20, 2.62, z + 0.2, 0x7a5b41)); for (const x of row(20, 12.6)) wood.push(block(0.09, 0.2, 6.6, 20 + x, 2.84, 56.8, 0x86664a));
  // Two small stands and the lamps along the walk.
  for (const [x, z] of SEAT) for (let i = 0; i < 3; i++) { steel.push(block(4, 0.05, 0.28, x, 0.42 + i * 0.3, z + 0.45 - i * 0.55, 0xb9bdbe), block(4, 0.04, 0.26, x, 0.12 + i * 0.3, z + 0.2 - i * 0.55, 0x9ea4a6)); for (const u of [-1.8, 0, 1.8]) steel.push(block(0.05, 0.45 + i * 0.3, 0.05, x + u, 0.2 + i * 0.15, z + 0.45 - i * 0.55, zinc)); }
  const [pole, globe] = post(); for (const p of PLAZA) { steel.push(pole.clone().translate(p[0], 0, p[1]), globe.clone().translate(p[0], 0, p[1])); light.push(...globeLight(p)); }
  for (const [x, z, a] of [[-12.1, 108, pi / 2], [-12.1, 136, pi / 2], [47.5, 110, -pi / 2], [47.5, 134, -pi / 2]]) steel.push(turned(join([block(4.2, 0.05, 0.3, 0, 0.46, 0, 0xb9bdbe), block(4.2, 0.22, 0.04, 0, 0.8, -0.18, 0xb9bdbe), ...[-1.7, 0, 1.7].flatMap((u) => [block(0.05, 0.46, 0.3, u, 0.23, 0, 0x80878a), block(0.04, 0.5, 0.04, u, 0.68, -0.18, 0x80878a)])]), x, z, a));
  // The hoops of the court next door.
  for (const [z, s] of [[76.9, 1], [100.2, -1]]) steel.push(line([-43, 0, z], [-43, 3.2, z], 0.06, zinc, 8), line([-43, 3.2, z], [-43, 3.3, z + s * 1], 0.05, zinc), block(1.8, 1.05, 0.05, -43, 3.45, z + s * 1.05, 0xe6e8e8), block(0.6, 0.45, 0.02, -43, 3.3, z + s * 1.085, 0xb5532f), dye(new THREE.TorusGeometry(0.23, 0.02, 5, 14).rotateX(pi / 2).translate(-43, 3.05, z + s * 1.33), 0xc4552c));
  // The houses are a piece of their own, because the floodlights stand behind them or far away.
  const [body, houses] = [steel, wood].map((p, i) => { const o = made([block(1, 1, 1, 0, 0, 0, 0)], 'paint'); o.geometry = laid(p); o.name = i ? 'houses' : 'steel'; return o; });
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.115, 1).translate(0, 0.115, 0), new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.5 })); ball.name = 'ball'; ball.position.set(FIELD[0], 0.08, FIELD[1]); ball.castShadow = true;
  return at(FIELD, turf(), body, houses, wire.mesh(), ball, shining(light));
}

// ---- Everybody ----

/** Who stays in one place: where, which way they look, what they do, and how high they sit. */
type Stay = [x: number, z: number, yaw: number, ways: Doing[], up?: number];
const WAITS: Doing[][] = [['pockets', 'standL'], ['read', 'standR'], ['drink', 'standL'], ['folded', 'standL'], ['hip', 'standR'], ['snap', 'standL'], ['talk', 'standR']];
/** A ring of friends who talk. */
const ring = (x: number, z: number, n: number, r = 0.62): Stay[] => Array.from({ length: n }, (_, i): Stay => { const a = (i / n) * tau + x; return [x + Math.sin(a) * r, z - Math.cos(a) * r, a + pi, i % 2 ? ['standL', 'talk', 'drink'] : ['talk', 'standR', 'clasp']]; });
const PARK: Stay[] = [
  ...BENCHES.flatMap((b, i): Stay[] => { const s = b[0] > -14 ? 1 : -1, yaw = -benchTurn(b), out: Stay[] = []; if (i % 5 !== 3) out.push([b[0], b[1] - 0.45, yaw, i % 2 ? ['sitText', 'sit'] : ['sitTalk', 'sit']]); if (i % 2 === 0) out.push([b[0], b[1] + 0.45, yaw, i % 3 ? ['sit', 'sitTalk'] : ['sitCup']]); if (i % 3 === 0) out.push([b[0] + s * 1.12, b[1] + 0.3, yaw + pi, ['sitText', 'sit']]); return out; }),
  // On the coping, and a guitar beside the water.
  [-3.65, -57, pi / 2, ['sit', 'sitTalk']], [-3.55, -56.2, pi / 2, ['sitTalk', 'sit']], [-23.7, -57.5, -pi / 2, ['sitCup']], [-2.15, -45.6, pi / 2, ['sitText']], [-2, -51.4, pi / 2, ['busk']], ...[[0.6, -52.6, -1.3], [1, -51.2, -1.7], [0.5, -49.9, -2.1]].map(([x, z, a], i): Stay => [x, z, a, [['clap', 'standL'], ['pockets', 'clap'], ['snap', 'clap']][i] as Doing[]]),
  ...ring(17, -46.2, 3), ...ring(24.6, -55.8, 4, 0.75), ...ring(13.4, -27.2, 2, 0.5), ...ring(31, -38, 3), ...ring(16, -81, 3), ...ring(29.6, -85.8, 2, 0.5), ...ring(9.6, -61.5, 2, 0.5), ...ring(37, -48, 3), ...ring(22, -20, 4, 0.75), ...ring(21, -101, 3), ...ring(-19, -65.9, 2, 0.5), ...ring(-11, 6.4, 3),
  [-10.4, -113.8, -0.8, ['snap', 'standL']], [-19.6, -114.5, 0.8, ['hip', 'standR']],
];
const CROWD: Stay[] = [
  ...SEAT.flatMap(([x, z], k) => row(5, 3.2).flatMap((u, i): Stay[] => [0, 1, 2].filter((j) => (i * 2 + j + k) % 3 !== 1).map((j): Stay => [x + u, z + 0.42 - j * 0.55, pi, (i + j) % 3 ? ['sit', 'sitTalk'] : ['clap', 'sitCup'].slice(1) as Doing[], j * 0.3 - 0.02]))),
  ...row(15, 50).map((v, i): Stay => [-12 - 1 - hash(i, 9) * 1.2, 122 + v + (hash(i, 8) - 0.5) * 1.5, pi / 2 + (hash(i, 7) - 0.5) * 0.7, i % 4 ? WAITS[i % 7] : ['clap', 'hip']]), ...row(13, 46).map((v, i): Stay => [48.6 + hash(i, 5) * 1.3, 122 + v + (hash(i, 4) - 0.5) * 1.5, -pi / 2 + (hash(i, 3) - 0.5) * 0.7, i % 3 ? WAITS[(i + 3) % 7] : ['clap', 'standL']]),
  ...ring(56, 80, 3), ...ring(-20, 118, 3), ...ring(24, 63, 4, 0.75), ...ring(-3, 63.5, 2, 0.5), [58.5, 167.4, -2.4, ['hip', 'folded']], [40.5, 64, 2.6, ['read', 'pockets']],
];
interface One { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number }
/** People of the city who are here for a while. They are drawn with all others, and nobody rides through them. */
function folk(o: THREE.Object3D, middle: P2, stays: Stay[], far: number, lamp: number, more?: (dt: number, walkers: Walkers, me: Me, at_: (x: number, z: number) => P3, near: (x: number, z: number) => void, night: number) => void) {
  return (night: number, world: World) => {
    if (o.userData.world === world) { o.userData.night = night; return; }
    o.userData.world = world; const mine: World['bystanders'][number] = { x: 0, z: 0, bodies: [] }; let all: One[] = [];
    world.bystanders.push(mine);
    mine.show = (dt, walkers, me) => {
      const { crowd, chill } = walkers, mx = me.x - o.position.x + middle[0], mz = me.z - o.position.z + middle[1]; mine.bodies.length = 0; mine.x = me.x; mine.z = me.z;
      if (!crowd.cast.length || Math.hypot(mx - middle[0], mz - middle[1]) > far + 75) return;
      const at_ = (x: number, z: number): P3 => { const u = o.position.x + x - middle[0], v = o.position.z + z - middle[1]; return [u, world.land(u, v), v]; }, near = (x: number, z: number) => { if (Math.hypot(x - mx, z - mz) < 6) { const [u, , v] = at_(x, z); mine.bodies.push(u, v, 0.26); } };
      if (!all.length) stays.forEach((stay, i) => {
        const busk = stay[3][0] === 'busk' && crowd.cast[8], d = busk ? dress(0.31, crowd.cast[8], 8, 0) : unlike(all.slice(-4).map((q) => q.dress).reverse(), crowd.cast, chill); d.kit &= stay[3][0].startsWith('sit') || busk ? ~(bit('pack') | bit('purse')) : ~0; if (busk) d.kit |= bit('guitar');
        const act = new Act(hash(i, 11)); act.to(stay[3][0], hash(i, 12)); all.push({ stay, dress: d, act, next: 3 + 9 * hash(i, 13), look: 0, aim: 0 });
      });
      for (const q of all) {
        const [x, z, yaw, ways, up = 0] = q.stay, away = Math.hypot(x - mx, z - mz); if (away > far) continue;
        q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(ways[Math.floor(Math.random() * ways.length)]); q.aim = (Math.random() - 0.5) * 1.3; } q.look += clamp((q.aim - q.look) * 3, -2, 2) * Math.min(dt, 0.1);
        const [u, y, v] = at_(x, z); near(x, z); crowd.put(q.dress, q.act, u, y + 0.06 + up, v, yaw, away, q.look, HOLDS[q.act.doing] ?? 0, 0, 0, undefined, lamp * ((o.userData.night as number) ?? 0));
      }
      more?.(dt, walkers, me, at_, near, (o.userData.night as number) ?? 0);
    };
  };
}

/** Seven against seven: they keep their places, move with the ball and pass it on. */
interface Player { x: number; z: number; yaw: number; v: number; home: P2; team: number; act: Act; dress: Dress }
function match(o: THREE.Object3D) {
  const HOME: P2[] = [[0, -43], [-14, -27], [12, -29], [-3, -17], [-17, -8], [16, -10], [2, -4]], all: Player[] = []; let ball: P3 = [18, 0, 122], from: P3 = ball, to = 6, t = 0, long = 1, high = 0;
  return (dt: number, walkers: Walkers, me: Me, at_: (x: number, z: number) => P3, near: (x: number, z: number) => void, night: number) => {
    const { crowd } = walkers, young = crowd.cast.flatMap((q, i) => (q.young ? [i] : [])), mx = me.x - o.position.x + FIELD[0], mz = me.z - o.position.z + FIELD[1]; dt = Math.min(dt, 0.1);
    if (!all.length) for (const team of [0, 1]) HOME.forEach(([x, z], i) => {
      const s = team ? -1 : 1, who = young[(i * 3 + team) % young.length] ?? 0, d = dress(hash(i, team + 40), crowd.cast[who], who, 0, true); d.kit &= ~(bit('pack') | bit('purse') | bit('scarf') | bit('beanie'));
      d.ink.set(i ? (team ? [0.03, 0.1, 0.42, 1] : [0.55, 0.02, 0.03, 1]) : [0.75, 0.6, 0.04, 1], 0); d.ink.set([0.015, 0.015, 0.018, 1], 4); all.push({ x: FIELD[0] + s * x, z: FIELD[1] + s * z, yaw: 0, v: 0, home: [FIELD[0] + s * x, FIELD[1] + s * z], team, act: new Act(hash(i, 50)), dress: d });
    });
    t += dt / long; const goer = all[to]; ball = [from[0] + (goer.x - from[0]) * Math.min(1, t), high * 4 * Math.min(1, t) * (1 - Math.min(1, t)), from[2] + (goer.z - from[2]) * Math.min(1, t)];
    if (t > 1.15 + 0.5 * hash(to, Math.round(from[0]))) { // on to somebody else, mostly of the same team, and now and then they lose it
      const lost = Math.random() < 0.24, mates = all.map((q, i) => ({ i, d: Math.hypot(q.x - goer.x, q.z - goer.z), ok: i !== to && (q.team === goer.team) !== lost })).filter((q) => q.ok && q.d > 4 && q.d < 32); from = [goer.x, 0, goer.z]; const next = mates[Math.floor(Math.random() * mates.length)]; if (next) to = next.i; long = Math.max(0.5, (next?.d ?? 8) / 13); high = (next?.d ?? 0) > 19 ? 2.6 : 0.1; t = 0;
    }
    const chase = all.reduce((b, q, i) => (q.team !== goer.team && i % 7 && Math.hypot(q.x - ball[0], q.z - ball[2]) < Math.hypot(all[b].x - ball[0], all[b].z - ball[2]) ? i : b), goer.team ? 1 : 8);
    all.forEach((q, i) => {
      const k = i % 7 ? 0.45 : 0.1; let gx = q.home[0] + (ball[0] - FIELD[0]) * k + 3 * Math.sin(i * 2.1 + performance.now() * 0.00031 * (1 + (i % 3))), gz = q.home[1] + (ball[2] - FIELD[1]) * k + 3 * Math.cos(i * 1.3 + performance.now() * 0.00027);
      if (i === chase) { gx = ball[0] + (q.team ? 0.9 : -0.9); gz = ball[2] + (q.team ? 0.7 : -0.7); }
      const dx = gx - q.x, dz = gz - q.z, d = Math.hypot(dx, dz), want = d < 0.7 ? 0 : clamp(d * 0.75, 0.9, i === chase ? 5.6 : 4.4); q.v += clamp(want - q.v, -7 * dt, 4 * dt);
      const face = q.v > 0.5 ? Math.atan2(dx, -dz) : Math.atan2(ball[0] - q.x, q.z - ball[2]); q.yaw += clamp(Math.atan2(Math.sin(face - q.yaw), Math.cos(face - q.yaw)), -5 * dt, 5 * dt);
      const go = q.v * dt; q.x += Math.sin(q.yaw) * go; q.z -= Math.cos(q.yaw) * go; const runs = q.v > 1.7; q.act.to(runs ? 'run' : q.v > 0.35 ? 'walk' : i % 2 ? 'standL' : 'hip'); q.act.step(dt, go / (runs ? 2.03 : crowd.cast[q.dress.who].stride) / q.dress.size);
      const away = Math.hypot(q.x - mx, q.z - mz), [u, y, v] = at_(q.x, q.z); near(q.x, q.z); if (away < 130) crowd.put(q.dress, q.act, u, y + 0.045, v, q.yaw, away, 0, 0, 0, 0, undefined, night * 0.8);
    });
    const mesh = o.getObjectByName('ball')!, [, y] = at_(ball[0], ball[2]); mesh.position.set(ball[0], y - o.position.y + 0.05 + ball[1], ball[2]); mesh.rotation.x -= dt * 6;
  };
}

const people = new WeakMap<THREE.Object3D, (night: number, world: World) => void>();
const visit = (make: (o: THREE.Object3D) => (night: number, world: World) => void): Landmark['visit'] => (o, _t, night, _x, _z, world) => { let f = people.get(o); if (!f) people.set(o, (f = make(o))); f(night, world); return false; };

export const CAL_ANDERSON: Landmark[] = [
  { name: 'Cal Anderson Park – Reflecting Pool', ...spot(MIDDLE), look: 0, build: pools,
    body: [[[-16.2, -105.7], [-16.2, -103], [-18.6, -101.7], [-19.9, -99.6], [-22.8, -67.4], [-4.8, -67.4], [-8.4, -99.6], [-9.6, -101.6], [-12.4, -103], [-12.4, -105.7]] as P2[], [[-29.6, -8.1], [-23.3, -64.3], [-4.3, -64.3], [3, -8.1]] as P2[], ...LAMPS.map(([x, z]) => rect(0.4, 0.4, x, z)), ...BENCHES.map(([x, z]) => rect(1.5, 1.9, x + (x > -14 ? 0.56 : -0.56), z)), ...BEDS.map(([x, z]) => rect(1.4, 3, x, z)), ...WALLS.flatMap((w) => w.slice(1).map((p, i) => barrier(w[i], p, 0.32)))].map((p) => moved(p, MIDDLE)),
    fit(o, land) { const g = groundOf(o, MIDDLE, land); o.userData.level = levelOf(g); settle(o, g, o.userData.level, [[-30, -110], [-30, -60], [-30, -12], [5, -110], [5, -60], [5, -12], [45, 10], [40, -70]]); },
    move(o, time, night) { lit(o, night); swim(o, time); }, visit: visit((o) => folk(o, MIDDLE, PARK, 105, 0)) },
  { name: 'Cal Anderson Park – Gatehouse', ...spot(HOUSE), look: 0, clear: 8, move(o, _time, night) { flood(o, night, 0xffd49a, 0.03, 3); },
    body: [housePlan, rect(8, 3.6, 0, FRONT + 1.7), rect(8, 0.7, 9.5, FRONT + 0.5), rect(8, 0.7, -9.5, FRONT + 0.5)], build: gatehouse,
    fit(o, land) { o.children[0].position.y = levelOf(groundOf(o, HOUSE, land)); } },
  { name: 'Bobby Morris Playfield', ...spot(FIELD), look: 0, build: playfield, spots: HUTS.map(({ x, z }): [number, number, number] => [x - FIELD[0], z - FIELD[1], 5]),
    body: [...FENCES.map(([a, b]) => barrier(a, b)), ...POLES.map(([x, z]) => rect(0.6, 0.6, x, z)), ...PLAZA.map(([x, z]) => rect(0.4, 0.4, x, z)), ...HUTS.map(({ x, z, w, d }) => rect(w + 0.2, d + (w > 9 ? 1.5 : 0.2), x, z)), ...SEAT.map(([x, z]) => rect(4.1, 1.8, x, z - 0.1)), ...STOPS.flatMap(([x, z, a]) => { const to = (u: number, v: number): P2 => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)]; return [barrier(to(-2.6, 1.5), to(2.6, 1.5)), ...sides.map((e) => barrier(to(e * 2.6, 1.5), to(e * 6.2, -2.4)))]; })].map((p) => moved(p, FIELD)),
    fit(o, land) { settle(o, groundOf(o, FIELD, land), 0, [[-28, 75], [60, 75], [-28, 170], [60, 170], [18, 122], [18, 57]]); },
    move(o, _time, night) { lit(o, night); flood(o.getObjectByName('steel')!, night, 0xf4f2e2, 0.36, 9); flood(o.getObjectByName('houses')!, night, 0xf4e6cc, 0.045, 4); ((o.getObjectByName('turf') as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = night * 0.62; }, visit: visit((o) => folk(o, FIELD, CROWD, 120, 0.6, match(o))) },
];
