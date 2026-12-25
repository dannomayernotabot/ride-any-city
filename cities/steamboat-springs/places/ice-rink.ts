import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { hash, vapour } from '../../../src/landmarks/outdoors';
import { lights, made, shine, type Made, type P2, type P3 } from '../../../src/landmarks/kit';
import { stand as relight } from '../../../src/scene/around';
import { carried } from '../../../src/scene/many';
import { Act, unlike, type Dress } from '../../../src/scene/people';
import { KID, type Doing } from '../../../src/scene/poses';
import { HOLDS } from '../../../src/scene/walkers';
import { bit } from '../../../src/scene/wear';
import type { World } from '../../../src/world';

// The skating rink in the middle of Steamboat Square with the low open stage beside it. +x runs along the ice towards the
// ski slope (bearing 118), -z looks to the plaza. The patch on OpenStreetMap measures 38.7 x 14.7 m; the ice is 133 x 58 feet and
// was moved 4 m towards the plaza, because the porch of the food hall comes close to its south-east corner.
// Stage: OpenStreetMap has its outline (14.7 x 11.3 m, long side on a bearing of 93 degrees), and steps, platform and terrace fill it.
// No picture of the finished stage was found, so everything else about it stays an estimate.

const LOOK = 28.1, LONG = 20.25, WIDE = 8.85, ROUND = 7, GATE = 7, TURN = (LOOK * Math.PI) / 180, C = Math.cos(TURN), S = Math.sin(TURN);
const STEEL = 0x33393d, OAK = 0x4a3324, WHITE = 0xe9eff6, CREAM = 0xf3e6cb;
type Out = [x: number, z: number, dx: number, dz: number, bend: number];

/** A closed way round, counterclockwise from above: half its length, half its width, the radius of its corners. */
function lap(a: number, b: number, r: number) {
  const l = 2 * (a - r), w = 2 * (b - r), q = (Math.PI * r) / 2, long = 2 * (l + w + 2 * q);
  /** Where one is after s metres, which way it goes, and how sharply it bends. The outside is on the right. */
  const at = (s: number, o: Out = [0, 0, 0, 0, 0]): Out => {
    s = ((s % long) + long) % long;
    const k = s >= long / 2 ? -1 : 1; if (k < 0) s -= long / 2;
    let x: number, z: number, dx: number, dz: number, bend = 0;
    const arc = (u: number, v: number, from: number) => { const t = from - (s / q) * (Math.PI / 2); x = u + r * Math.cos(t); z = v + r * Math.sin(t); dx = Math.sin(t); dz = -Math.cos(t); bend = 1 / r; };
    if (s < l) { x = r - a + s; z = b; dx = 1; dz = 0; } else if ((s -= l) < q) arc(a - r, b - r, Math.PI / 2); else if ((s -= q) < w) { x = a; z = b - r - s; dx = 0; dz = -1; } else { s -= w; arc(a - r, r - b, 0); }
    o[0] = x! * k; o[1] = z! * k; o[2] = dx! * k; o[3] = dz! * k; o[4] = bend; return o;
  };
  return { long, at };
}
const EDGE = lap(LONG, WIDE, ROUND);
/** A point beside the edge of the ice. off: metres outside. */
const beside = (s: number, off: number): P2 => { const [x, z, dx, dz] = EDGE.at(s); return [x - dz * off, z + dx * off]; };
/** Metres inside the edge. */
const depth = (x: number, z: number) => { const u = Math.max(Math.abs(x) - LONG + ROUND, 0), v = Math.max(Math.abs(z) - WIDE + ROUND, 0); return u && v ? ROUND - Math.hypot(u, v) : Math.min(LONG - Math.abs(x), WIDE - Math.abs(z)); };
// The gate is on the side of the plaza. In metres along the edge:
const HALF = EDGE.long / 2, IN = HALF + LONG - ROUND - GATE - 1.15, OUT = IN + 2.3;
/** Places along the edge from one side of the gate all the way round to the other: close together in the corners. */
const ROUTE = (() => {
  const l = 2 * (LONG - ROUND), q = (Math.PI * ROUND) / 2, w = 2 * (WIDE - ROUND), out = new Set<number>([OUT, IN + EDGE.long]);
  for (const from of [0, HALF, EDGE.long, EDGE.long + HALF]) {
    for (let i = 0; i < 6; i++) out.add(from + (l * i) / 6);
    for (let i = 0; i <= 9; i++) { if (i) out.add(from + l + (q * i) / 9); out.add(from + l + q + w + (q * i) / 9); }
  }
  return [...out].filter((s) => s >= OUT - 1e-6 && s <= IN + EDGE.long + 1e-6).sort((a, b) => a - b);
})();

// ---- Where things are.

/** Fires with their chairs: x, z, how many chairs, where the first one stands. The last two belong to the stage. */
const FIRES: [x: number, z: number, chairs: number, from: number][] = [[-2.6, -15, 4, 0.5], [0.9, -20.4, 4, 1.2], [-14.2, 15.8, 4, 0.2], [-6.6, 14.9, 4, 0.9], [18.7, -13.3, 0, 0], [14.5, -27.6, 0, 0]], AROUND = (f: number) => (f < 4 ? 2.42 : 1.6);
const seat = (f: number, i: number): P3 => { const [x, z, , from] = FIRES[f], a = from + (i / 4) * Math.PI * 2 + 0.18 * (hash(f, i) - 0.5); return [x + Math.cos(a) * 1.72, z + Math.sin(a) * 1.72, Math.atan2(Math.cos(a), Math.sin(a))]; };
/** Someone who stands by a fire and looks into it. */
const beside_ = (f: number, a: number, r = 1.35): P3 => [FIRES[f][0] + Math.cos(a) * r, FIRES[f][1] + Math.sin(a) * r, Math.atan2(Math.cos(a), Math.sin(a))];
/** A place in the frame of something that is turned: u to its right side as seen from behind, v to its back. */
const from_ = (o: { x: number; z: number; yaw: number }, u: number, v: number): P2 => [o.x + u * Math.cos(o.yaw) + v * Math.sin(o.yaw), o.z - u * Math.sin(o.yaw) + v * Math.cos(o.yaw)];
/** The outline of the stage on the map, 11.3 m wide and 14.7 m deep. Of its four sides the western one, 273 degrees, looks to the square: steps and platform there, the terrace behind them. */
const PLOT = { x: 18.4, z: -21.4, yaw: ((LOOK - 273) * Math.PI) / 180 }, [SX, SZ] = from_(PLOT, 0, -2.7), STAGE = { x: SX, z: SZ, yaw: PLOT.yaw }, TRAILER = { x: -10.3, z: -14.2, yaw: -0.36 };
/** The way from the gate past the stage to the promenade. */
const WAY = new THREE.CatmullRomCurve3([[7, -11.2], [6.5, -14], [6.3, -20.5], [9.2, -27.5], [15.5, -32.6], [23.2, -35.4]].map(([x, z]) => new THREE.Vector3(x, 0, z))), STEPS = WAY.getPoints(48), WAYS = 2.25;
/** The square paving south of the ice, up to the food hall: x from, x to, z to. */
const YARD = [-21.4, 22.2, 12.75] as const, RING = 3.1, /** The forecourt of the stage, in the frame of its outline: to both sides, from, to. */ COURT = [8.4, -12.6, -0.9] as const;
/** How far the flags lie above the land. The game draws a square 26 mm and a cleared way 38 mm above it, and on those one walks: so nobody has to lift a foot. */
const TOP = 0.046, /** What lies on something else lies so much higher. */ OVER = 0.003, /** The ice, above the highest ground around it: level with the flags, so that one rolls through the gate. */ ICE = 0.07, /** The lawn above that. */ LAWN = 0.05;
/** The height of the paving there above the land, or 0. */
function laid(x: number, z: number): number {
  const off = -depth(x, z); if (off < 0.34) return 0;
  if (FIRES.some(([u, v], f) => Math.hypot(x - u, z - v) < AROUND(f))) return TOP + OVER; if (off < RING) return TOP;
  if (z > 6) return x > YARD[0] && x < YARD[1] && z < YARD[2] ? TOP - OVER : 0;
  if (z < -11 && STEPS.some((p) => Math.hypot(p.x - x, p.z - z) < WAYS)) return TOP - OVER;
  const in_ = (o: { x: number; z: number; yaw: number }, a: number, b: number, c: number, d: number) => { const p = (x - o.x) * Math.cos(o.yaw) - (z - o.z) * Math.sin(o.yaw), q = (x - o.x) * Math.sin(o.yaw) + (z - o.z) * Math.cos(o.yaw); return p > a && p < b && q > c && q < d; };
  return in_(TRAILER, -2.3, 2.3, -3.2, -0.6) ? TOP - OVER : x > 5.5 && in_(PLOT, -COURT[0], COURT[0], COURT[1], COURT[2]) ? TOP - 2 * OVER : 0;
}

// ---- Shapes, written straight into one list per material.

const paint = new Map<number, number[]>(), rgb = (c: number) => { let v = paint.get(c); if (!v) paint.set(c, (v = new THREE.Color(c).toArray())); return v; };
/** What a piece stands on: the ice, the ground below its foot, the ground below each point, or the stage. */
type On = 'ice' | 'land' | 'drape' | 'stage';
class Raw {
  p = new Float32Array(36000); n = new Float32Array(36000); c = new Float32Array(36000); k = 0;
  feet: { from: number; to: number; on: On; x: number; z: number }[] = [];
  put(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: number[]) {
    const k = this.k, m = M; if (k + 3 > this.p.length) this.grow(); const p = this.p, n = this.n, d = this.c;
    p[k] = m[0] * x + m[3] * y + m[6] * z + m[9]; p[k + 1] = m[1] * x + m[4] * y + m[7] * z + m[10]; p[k + 2] = m[2] * x + m[5] * y + m[8] * z + m[11];
    n[k] = m[0] * nx + m[3] * ny + m[6] * nz; n[k + 1] = m[1] * nx + m[4] * ny + m[7] * nz; n[k + 2] = m[2] * nx + m[5] * ny + m[8] * nz;
    d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; this.k = k + 3;
  }
  private grow() { for (const q of ['p', 'n', 'c'] as const) { const b = new Float32Array(this[q].length * 2); b.set(this[q]); this[q] = b; } }
}
/** Three axes and a place: where the next shapes go. */
let M = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], to = new Raw();
/** Draws with the origin moved, turned about the upright axis, then tilted (x) and rolled (z). */
function at(x: number, y: number, z: number, yaw: number, draw: () => void, tilt = 0, roll = 0) {
  const old = M, m = [0, 0, 0, 0, 0, 0, 0, 0, 0, old[9], old[10], old[11]], cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(tilt), sx = Math.sin(tilt), cz = Math.cos(roll), sz = Math.sin(roll);
  const add = (k: number, a: number, b: number, c: number) => { for (let i = 0; i < 3; i++) m[k + i] += old[i] * a + old[3 + i] * b + old[6 + i] * c; };
  add(0, cy * cz + sy * sx * sz, cx * sz, cy * sx * sz - sy * cz); add(3, sy * sx * cz - cy * sz, cx * cz, sy * sz + cy * sx * cz); add(6, sy * cx, -sx, cy * cx); add(9, x, y, z);
  M = m; draw(); M = old;
}
/** The same for something that finds its own height later. */
function stand(raw: Raw, on: On, x: number, z: number, yaw: number, draw: () => void) {
  const old = to, from = raw.k / 3; to = raw; at(x, on === 'ice' ? ICE : on === 'land' ? laid(x, z) || 0.02 : 0, z, yaw, draw); raw.feet.push({ from, to: raw.k / 3, on, x, z }); to = old;
}
function tri(a: P3, b: P3, c: P3, colour: number) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1, t = rgb(colour);
  x /= l; y /= l; z /= l; to.put(a[0], a[1], a[2], x, y, z, t); to.put(b[0], b[1], b[2], x, y, z, t); to.put(c[0], c[1], c[2], x, y, z, t);
}
/** Four corners, counterclockwise from outside. */
function quad(a: P3, b: P3, c: P3, d: P3, colour: number) {
  const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1, t = rgb(colour); x /= l; y /= l; z /= l;
  to.put(a[0], a[1], a[2], x, y, z, t); to.put(b[0], b[1], b[2], x, y, z, t); to.put(c[0], c[1], c[2], x, y, z, t); to.put(a[0], a[1], a[2], x, y, z, t); to.put(c[0], c[1], c[2], x, y, z, t); to.put(d[0], d[1], d[2], x, y, z, t);
}
/** A box around a point, without its underside. */
function block(colour: number, w: number, h: number, d: number, x: number, y: number, z: number, under = false) {
  const a = x - w / 2, b = x + w / 2, e = y - h / 2, f = y + h / 2, g = z - d / 2, i = z + d / 2;
  quad([a, f, i], [b, f, i], [b, f, g], [a, f, g], colour); quad([a, e, i], [b, e, i], [b, f, i], [a, f, i], colour); quad([b, e, g], [a, e, g], [a, f, g], [b, f, g], colour);
  quad([b, e, i], [b, e, g], [b, f, g], [b, f, i], colour); quad([a, e, g], [a, e, i], [a, f, i], [a, f, g], colour);
  if (under) quad([a, e, g], [b, e, g], [b, e, i], [a, e, i], colour);
}
/** A round bar along a line, with a radius for each point of it. */
function tube(path: P3[], r: number | number[], sides: number, colour: number, cap = false) {
  const t = rgb(colour), n = path.length, rings: number[][] = []; let u: P3 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)]; let x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    if (!i) u = Math.abs(y) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const d = u[0] * x + u[1] * y + u[2] * z; u = [u[0] - d * x, u[1] - d * y, u[2] - d * z]; const m = Math.hypot(...u); u = [u[0] / m, u[1] / m, u[2] / m];
    const w = [y * u[2] - z * u[1], z * u[0] - x * u[2], x * u[1] - y * u[0]], q = typeof r === 'number' ? r : r[i], ring: number[] = [];
    for (let j = 0; j < sides; j++) { const e = (j / sides) * Math.PI * 2, c = Math.cos(e), s = Math.sin(e), p = c * u[0] + s * w[0], o = c * u[1] + s * w[1], k = c * u[2] + s * w[2]; ring.push(path[i][0] + p * q, path[i][1] + o * q, path[i][2] + k * q, p, o, k); }
    rings.push(ring);
  }
  const put = (a: number[], j: number) => to.put(a[j], a[j + 1], a[j + 2], a[j + 3], a[j + 4], a[j + 5], t);
  for (let i = 1; i < n; i++) for (let j = 0; j < sides; j++) { const a = rings[i - 1], b = rings[i], p = j * 6, q = ((j + 1) % sides) * 6; put(a, p); put(a, q); put(b, q); put(a, p); put(b, q); put(b, p); }
  if (cap) for (const [ring, k] of [[rings[0], 1], [rings[n - 1], -1]] as [number[], number][]) for (let j = 1; j < sides - 1; j++) { const v = (i: number): P3 => [ring[i * 6], ring[i * 6 + 1], ring[i * 6 + 2]]; if (k > 0) tri(v(0), v(j + 1), v(j), colour); else tri(v(0), v(j), v(j + 1), colour); }
}
/** A turned body: pairs of radius and height from the bottom up. A colour for each band, if they differ. */
function turned(line: P2[], n: number, colour: number | number[], hard = false) {
  const slope = (i: number) => { const [a, b] = line[i], [c, d] = line[i + 1], l = Math.hypot(c - a, d - b) || 1; return [(d - b) / l, (a - c) / l]; };
  for (let i = 0; i < line.length - 1; i++) {
    const own = slope(i), low = !hard && i ? slope(i - 1) : own, top = !hard && i < line.length - 2 ? slope(i + 1) : own, t = rgb(typeof colour === 'number' ? colour : colour[i]), [r0, y0] = line[i], [r1, y1] = line[i + 1];
    const na = [(own[0] + low[0]) / 2, (own[1] + low[1]) / 2], nb = [(own[0] + top[0]) / 2, (own[1] + top[1]) / 2];
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2, b = ((j + 1) / n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const v = (c: number, s: number, up: boolean) => up ? to.put(r1 * c, y1, r1 * s, nb[0] * c, nb[1], nb[0] * s, t) : to.put(r0 * c, y0, r0 * s, na[0] * c, na[1], na[0] * s, t);
      if (r0 > 1e-4) { v(ca, sa, false); v(cb, sb, true); v(cb, sb, false); } if (r1 > 1e-4) { v(ca, sa, false); v(ca, sa, true); v(cb, sb, true); }
    }
  }
}
/** A boulder: a rough ball, broad below. */
function rock(r: number, tall: number, seed: number, colour: number) {
  const N = 8, L = 5, v = (i: number, j: number): P3 => { const a = ((j % N) / N) * Math.PI * 2, e = -0.5 + (i / L) * 2.07, k = r * (0.8 + 0.42 * hash(seed, i * 9 + (j % N) * (i < L ? 1 : 0), 3)), c = Math.max(0, Math.cos(e)); return [Math.cos(a) * c * k * 1.15, Math.sin(e) * k * tall, Math.sin(a) * c * k * 0.9]; };
  const t = rgb(colour), face = (a: P3, b: P3, c: P3) => { const x = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), y = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), z = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), l = (Math.hypot(x, y, z) || 1) * 1.6; for (const p of [a, b, c]) { const m = Math.hypot(...p) || 1; to.put(p[0], p[1], p[2], x / l + p[0] / m, y / l + p[1] / m, z / l + p[2] / m, t); } };
  for (let i = 0; i < L; i++) for (let j = 0; j < N; j++) { const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1); face(a, b, c); face(a, c, d); }
}
/** Snow that a plough has pushed together: lumps on a lump, with a foot that runs out unevenly. long, wide: half its size. */
function heap(long: number, wide: number, tall: number, seed: number, N = 22, L = 7) {
  const white = rgb(WHITE), old = rgb(0xc3ced9), lumps = Array.from({ length: 8 }, (_, i) => i < 3 ? [(i - 1) * 0.5 + 0.2 * (hash(seed, i, 1) - 0.5), 0.36 * (hash(seed, i, 2) - 0.5), 0.27 + 0.1 * hash(seed, i, 3), 0.16 + 0.3 * hash(seed, i, 4)] : [1.5 * (hash(seed, i, 1) - 0.5), 1.4 * (hash(seed, i, 2) - 0.5), 0.15 + 0.07 * hash(seed, i, 3), 0.05 + 0.08 * hash(seed, i, 4)]);
  const foot = (a: number) => 0.84 + 0.09 * Math.sin(a * 2 + seed) + 0.06 * Math.sin(a * 3 + seed * 2.3) + 0.04 * Math.sin(a * 6 + seed * 5.1);
  const p: P3[] = [], n: P3[] = [], faces: P3[] = [], id = (i: number, j: number) => (i ? 1 + (i - 1) * N + (j % N) : 0);
  for (let i = 0; i <= L; i++) for (let j = 0; j < (i ? N : 1); j++) {
    const a = ((j + (i % 2) / 2) / N) * Math.PI * 2, u = i / L, r = foot(a) * u ** 0.85, x = Math.cos(a) * r, z = Math.sin(a) * r, base = 1 - u ** 2.4; let h = 0.5 * base ** 0.6;
    for (const [c, d, w, k] of lumps) h += k * Math.exp(-((x - c) ** 2 + (z - d) ** 2) / (w * w)) * Math.min(1, base * 2); p.push([x * long, tall * h - (i === L ? 0.06 : 0), z * wide]); n.push([0, 0, 0]);
  }
  for (let i = 0; i < L; i++) for (let j = 0; j < N; j++) { const a = id(i, j), b = id(i, j + 1), c = id(i + 1, j), d = id(i + 1, j + 1); if (i % 2) faces.push([a, d, c], [a, b, d]); else { if (i) faces.push([a, b, c]); faces.push([b, d, c]); } }
  // The light follows the faces that are really there; otherwise some of them stay dark between bright ones where the sun turns away.
  for (const f of faces) { const [a, b, c] = f.map((i) => p[i]), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const i of f) for (let k = 0; k < 3; k++) n[i][k] += w[k]; }
  // The material draws streaks on whatever is steep, and tells it by the length of this normal upwards: long ones keep the whole heap clean.
  for (const f of faces) for (const i of f) { const [x, y, z] = p[i], [a, b, c] = n[i], l = (Math.hypot(a, b, c) || 1) / 8, k = Math.min(1, Math.max(0, y / tall)) ** 0.5; to.put(x, y, z, a / l, b / l, c / l, white.map((v, q) => old[q] + (v - old[q]) * k) as P3); }
}
/** A flag of the paving between two of its edges, 8 mm apart from the next one. It lies on a dark bed without gaps, so nothing of the ground comes through the joints. Where a course bends the edges bring their middle along: there the neighbours, laid half a stone further, have their corners. */
function flag(a: P2[], b: P2[], lift: number, colour: number) {
  const n = a.length, all = [...a, ...b], mx = all.reduce((v, p) => v + p[0], 0) / all.length, mz = all.reduce((v, p) => v + p[1], 0) / all.length; if ((a[n - 1][0] - a[0][0]) * (b[0][1] - a[0][1]) - (a[n - 1][1] - a[0][1]) * (b[0][0] - a[0][0]) > 0) [a, b] = [b, a];
  const top = ([x, z]: P2): P3 => { const k = 1 - 0.0055 / Math.hypot(x - mx, z - mz); return [mx + (x - mx) * k, lift, mz + (z - mz) * k]; }, bed = ([x, z]: P2): P3 => [x, lift - 0.004, z];
  for (let i = 1; i < n; i++) for (const [on, c] of [[top, colour], [bed, 0x6b6359]] as const) quad(on(a[i - 1]), on(a[i]), on(b[i]), on(b[i - 1]), c);
}
/** Where paving ends: its worn edge runs down into the ground. The outside is on the right of the line. */
function brink(line: P2[], lift: number, closed = false) {
  const n = line.length, t = rgb(0x9b9386), out = line.map((_, i) => { const a = line[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  for (let i = closed ? 0 : 1; i < n; i++) { const j = (i + n - 1) % n, put = (k: number, down: boolean) => { const [x, z] = line[k], [u, v] = out[k]; to.put(x + (down ? u * 0.3 : 0), down ? lift - 0.075 : lift - 0.001, z + (down ? v * 0.3 : 0), u * 0.12, 0.99, v * 0.12, t); }; put(j, false); put(j, true); put(i, true); put(j, false); put(i, true); put(i, false); }
}
const STONES = [0x9c948a, 0xa79d90, 0x90897f, 0xaea395, 0x978c7e], stone = (a: number, b: number) => STONES[Math.floor(hash(a, b, 41) * 5)];

// ---- Letters as bars, so that they stay sharp from up close and shine at night.

const GLYPH: Record<string, P2[][]> = {
  I: [[[0.5, 0], [0.5, 1.5]]], C: [[[0.95, 1.22], [0.7, 1.5], [0.28, 1.5], [0, 1.2], [0, 0.3], [0.28, 0], [0.7, 0], [0.95, 0.28]]], E: [[[0.9, 1.5], [0, 1.5], [0, 0], [0.9, 0]], [[0, 0.77], [0.72, 0.77]]],
  R: [[[0, 0], [0, 1.5], [0.65, 1.5], [0.92, 1.28], [0.92, 0.95], [0.65, 0.73], [0, 0.73]], [[0.5, 0.73], [0.95, 0]]], N: [[[0, 0], [0, 1.5], [0.95, 0], [0.95, 1.5]]], K: [[[0, 0], [0, 1.5]], [[0.92, 1.5], [0, 0.6]], [[0.32, 0.9], [0.95, 0]]],
  S: [[[0.93, 1.22], [0.7, 1.5], [0.25, 1.5], [0, 1.25], [0, 1], [0.25, 0.8], [0.7, 0.7], [0.95, 0.5], [0.95, 0.25], [0.7, 0], [0.25, 0], [0, 0.26]]], A: [[[0, 0], [0.48, 1.5], [0.96, 0]], [[0.17, 0.5], [0.79, 0.5]]], T: [[[0, 1.5], [1, 1.5]], [[0.5, 1.5], [0.5, 0]]],
};
/** Plain letters on a wall that looks towards -z. tall: metres. */
function letters(text: string, tall: number, y: number, z: number) {
  const k = tall / 1.5, step = 1.42 * k, w = 0.115 * k, wide = (text.length - 1) * step + k;
  [...text].forEach((ch, i) => { for (const line of GLYPH[ch] ?? []) for (let j = 1; j < line.length; j++) {
    const x0 = wide / 2 - i * step - line[j - 1][0] * k, y0 = y + line[j - 1][1] * k, x1 = wide / 2 - i * step - line[j][0] * k, y1 = y + line[j][1] * k, l = Math.hypot(x1 - x0, y1 - y0);
    at((x0 + x1) / 2, (y0 + y1) / 2, z, 0, () => block(CREAM, l + w * 1.5, w * 2, 0.035, 0, 0, 0), 0, Math.atan2(y1 - y0, x1 - x0));
  } });
}

// ---- What stands around.

/** A chair with broad arms and a back of five laths. It looks towards -z. */
function chair(c: number, d: number) {
  for (let i = 0; i < 5; i++) at(0, 0.445 - i * 0.014, -0.33 + i * 0.118, 0, () => block(i % 2 ? c : d, 0.54, 0.024, 0.108, 0, 0, 0), 0.12);
  for (let i = -2; i <= 2; i++) at(i * 0.112, 0.36, 0.17, 0, () => block(i % 2 ? d : c, 0.1, 0.78 - i * i * 0.045, 0.022, 0, 0.39 - i * i * 0.0225, 0), 0.34);
  for (const s of [-1, 1]) { block(c, 0.13, 0.026, 0.76, s * 0.345, 0.635, 0.0, true); block(d, 0.05, 0.62, 0.09, s * 0.31, 0.31, -0.31); block(d, 0.05, 0.62, 0.07, s * 0.31, 0.31, 0.31); at(s * 0.285, 0.375, 0, 0, () => block(d, 0.03, 0.1, 0.7, 0, 0, 0), 0.12); }
}
function bench() {
  for (let i = 0; i < 3; i++) block(i % 2 ? 0x6d4c34 : 0x7a573c, 1.9, 0.055, 0.135, 0, 0.46, -0.15 + i * 0.15, true);
  for (const s of [-1, 1]) { block(STEEL, 0.06, 0.43, 0.06, s * 0.74, 0.215, -0.15); block(STEEL, 0.06, 0.43, 0.06, s * 0.74, 0.215, 0.15); block(STEEL, 0.06, 0.05, 0.4, s * 0.74, 0.42, 0); }
}
function cafe(seed: number) {
  turned([[0.24, 0], [0.24, 0.02], [0.05, 0.04]], 12, STEEL); tube([[0, 0.03, 0], [0, 0.72, 0]], 0.028, 6, STEEL); turned([[0.02, 0.71], [0.37, 0.715], [0.38, 0.74], [0, 0.742]], 16, 0x7d5a3e, true);
  for (let i = 0; i < 3; i++) at(0.72 * Math.sin(seed + i * 2.09), 0, 0.72 * Math.cos(seed + i * 2.09), 0, () => { // round stools of steel and wood
    turned([[0.16, 0.44], [0.17, 0.455], [0.17, 0.475], [0, 0.48]], 10, 0x7a573c, true); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) tube([[x * 0.1, 0.45, z * 0.1], [x * 0.16, 0, z * 0.16]], 0.011, 4, STEEL);
  });
}
/** A round bowl for a fire, with logs and stones in it. */
function bowl() {
  turned([[0.3, 0], [0.34, 0.03], [0.36, 0.12], [0.6, 0.36], [0.63, 0.46], [0.58, 0.48], [0.52, 0.4], [0.3, 0.34], [0, 0.33]], 20, [0x4b4643, 0x4b4643, 0x5a534e, 0x615953, 0x6b625b, 0x3a3431, 0x241f1d, 0x1c1817], true);
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; tube([[Math.cos(a) * 0.34, 0.37, Math.sin(a) * 0.34], [Math.cos(a + 0.5) * -0.04, 0.55, Math.sin(a + 0.5) * -0.04]], [0.05, 0.038], 5, i % 2 ? 0x2a1c14 : 0x3c281b, true); }
}
/** A slim tree without its leaves: pale bark with dark marks. leaves: where they grow in summer. */
function aspen(h: number, seed: number, leaves: P3[]) {
  const lean = (hash(seed, 1) - 0.5) * 0.5, way = hash(seed, 2) * 6.3, line = Array.from({ length: 6 }, (_, i): P3 => { const t = i / 5; return [Math.cos(way) * lean * t * t + 0.05 * Math.sin(seed + t * 7), t * h - (i ? 0 : 0.5), Math.sin(way) * lean * t * t + 0.05 * Math.cos(seed + t * 6)]; });
  tube(line, [0.075, 0.066, 0.055, 0.042, 0.027, 0.01], 6, 0xd6d1c0);
  const on = (t: number): P3 => { const i = Math.min(4, Math.floor(t * 5)), k = t * 5 - i, a = line[i], b = line[i + 1]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
  for (let i = 0; i < 6; i++) { const p = on(0.12 + i * 0.11), r = 0.079 - i * 0.007; tube([[p[0], p[1], p[2]], [p[0], p[1] + 0.03 + 0.03 * hash(seed, i, 5), p[2]]], r, 6, 0x39342d); }
  for (let i = 0; i < 14; i++) {
    const t = 0.36 + (i / 14) * 0.6, a = i * 2.4 + seed, l = (0.34 + 1.05 * (1 - t)) * (0.8 + 0.4 * hash(seed, i, 7)), p = on(t), end = (k: number, turn: number, up: number): P3 => [p[0] + Math.cos(a + turn) * l * k * 0.72, p[1] + l * k * up, p[2] + Math.sin(a + turn) * l * k * 0.72];
    const mid = end(0.5, 0, 0.55), tip = end(1, 0.12, 0.82); tube([p, mid, tip], [0.02, 0.012, 0.004], 3, 0xb7b09c); leaves.push(tip, mid);
    for (const k of [-0.55, 0.6]) { const q = end(0.92, k, 0.95); tube([mid, q], [0.009, 0.003], 3, 0xa39a86); leaves.push(q); }
  }
}
/** A light square girder between two points: four bars and a zigzag on each side. */
function girder(a: P3, b: P3, w: number, colour: number) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); d.normalize(); const u = Math.abs(d.y) > 0.7 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), v = d.clone().cross(u), n = Math.max(2, Math.round(l / (w * 1.55)));
  const p = (i: number, k: number): P3 => { const e = [[1, 1], [1, -1], [-1, -1], [-1, 1]][k % 4], t = (i / n) * l, h = w / 2; return [a[0] + d.x * t + (u.x * e[0] + v.x * e[1]) * h, a[1] + d.y * t + (u.y * e[0] + v.y * e[1]) * h, a[2] + d.z * t + (u.z * e[0] + v.z * e[1]) * h]; };
  for (let k = 0; k < 4; k++) { tube([p(0, k), p(n, k)], 0.021, 4, colour); for (let i = 0; i < n; i++) tube([p(i, k + (i % 2)), p(i + 1, k + ((i + 1) % 2))], 0.01, 3, colour); }
}

// ---- Skaters: thirteen stiff parts each, moved by hand. Everything about them is in metres for someone 1.72 m tall.

type Way = 'swing' | 'behind' | 'balance' | 'left' | 'right' | 'aid';
interface Look { coat: number; legs: number; hat?: number; bob?: boolean; scarf?: number; skin: number; hair: number; long?: boolean; gloves: number; boots: number; yoke?: number; skirt?: boolean }
interface Man extends Look {
  size: number; way: Way;
  /** Metres inside the edge, speed, how far round at the start, how wide the pushes are, and how far beside the track. */ skate: { in: number; v: number; from: number; push: number; side?: number; stop?: number }; seed: number;
}
interface Folk { man: Man; parts: [bone: number, from: number, to: number][]; from: number; to: number; way: ReturnType<typeof lap> }
const HIPS = 0, CHEST = 1, HEAD = 2, ARM = 3, FORE = 5, THIGH = 7, SHIN = 9, FOOT = 11, AID = 13;
class Crowd {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = []; folk: Folk[] = []; private parts: Folk['parts'] = [];
  /** A soft tube of rings [along, half width, half depth, sideways, forward]. along: up, or for feet to the back. cap: 1 closes its end, 2 its beginning, 3 both. */
  private limb(bone: number, rings: number[][], n: number, colours: number[], cap = 0, lying = false) {
    const from = this.pos.length / 3, slope = rings.map((_, i) => { const a = rings[Math.max(0, i - 1)], b = rings[Math.min(rings.length - 1, i + 1)], d = Math.abs(b[0] - a[0]) || 1; return (a[1] - b[1]) / d * Math.sign(b[0] - a[0] || 1); });
    const ring = (i: number, c: number) => { const [h, a, b, u = 0, v = 0] = rings[i], t = rgb(c), base = this.pos.length / 3; for (let j = 0; j < n; j++) { const e = ((j + 0.5) / n) * Math.PI * 2, x = Math.cos(e), z = Math.sin(e), l = Math.hypot(x, z, slope[i]); if (lying) { this.pos.push(u + x * a, v + z * b, h); this.nor.push(x / l, z / l, slope[i] / l); } else { this.pos.push(u + x * a, h, v + z * b); this.nor.push(x / l, slope[i] / l, z / l); } this.col.push(t[0], t[1], t[2]); } return base; };
    let last = ring(0, colours[0]); const first = last;
    for (let i = 1; i < rings.length; i++) {
      const c = colours[Math.min(i - 1, colours.length - 1)], next = ring(i, c);
      for (let j = 0; j < n; j++) { const k = (j + 1) % n; if ((rings[i][0] > rings[i - 1][0]) !== lying) this.idx.push(last + j, next + j, next + k, last + j, next + k, last + k); else this.idx.push(last + j, next + k, next + j, last + j, last + k, next + k); }
      last = i < rings.length - 1 && colours[Math.min(i, colours.length - 1)] !== c ? ring(i, colours[Math.min(i, colours.length - 1)]) : next;
    }
    const down = rings[0][0] > rings[rings.length - 1][0]; for (const [base, on, turn] of [[last, cap & 1, down !== lying], [first, cap & 2, down === lying]] as const) if (on) for (let j = 1; j < n - 1; j++) if (turn) this.idx.push(base, base + j, base + j + 1); else this.idx.push(base, base + j + 1, base + j);
    this.parts.push([bone, from, this.pos.length / 3]);
  }
  private bit(bone: number, p: P3[], c: number, n: P3) { const [a, b, d] = p, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; if ((u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] < 0) p = [...p].reverse(); const from = this.pos.length / 3, t = rgb(c); for (const q of p) { this.pos.push(...q); this.nor.push(...n); this.col.push(...t); } for (let i = 1; i < p.length - 1; i++) this.idx.push(from, from + i, from + i + 1); this.parts.push([bone, from, from + p.length]); }
  add(m: Man) {
    const from = this.pos.length / 3; this.parts = []; const { coat, legs, skin, hair, gloves, boots } = m, kid = m.size < 0.8, yoke = m.yoke ?? coat;
    this.limb(HIPS, m.skirt ? [[-0.3, 0.215, 0.205, 0, -0.03], [-0.08, 0.182, 0.155, 0, -0.012], [0.1, 0.142, 0.112]] : [[-0.105, 0.183, 0.152, 0, -0.012], [0.1, 0.138, 0.108]], 10, [coat]);
    this.limb(CHEST, [[-0.03, 0.143, 0.112], [0.2, 0.17, 0.13, 0, 0.004], [0.335, 0.163, 0.112, 0, 0.008], [0.415, 0.112, 0.082, 0, 0.006], [0.47, 0.062, 0.062]], 10, [coat, yoke, yoke, coat]);
    // Face, neck, hair.
    this.limb(HEAD, [[0, 0.047, 0.05, 0, 0.01], [0.05, 0.045, 0.054, 0, 0.002], [0.068, 0.05, 0.072, 0, -0.022], [0.118, 0.077, 0.094, 0, -0.006], [0.19, 0.082, 0.1], [0.262, 0.036, 0.046]], 10, [skin, skin, skin, skin, hair], 1);
    // Long hair ends in a soft curl between the shoulders.
    this.limb(HEAD, m.long ? [[-0.115, 0.022, 0.012, 0, 0.082], [-0.075, 0.056, 0.03, 0, 0.082], [0.06, 0.08, 0.054, 0, 0.058], [0.2, 0.088, 0.068, 0, 0.04]] : [[0.05, 0.034, 0.016, 0, 0.062], [0.1, 0.082, 0.056, 0, 0.05], [0.2, 0.088, 0.068, 0, 0.04]], 6, [hair], 2);
    for (const s of [-1, 1]) this.bit(HEAD, [[s * 0.038, 0.148, -0.0873], [s * 0.023, 0.148, -0.0927], [s * 0.023, 0.163, -0.0927], [s * 0.038, 0.163, -0.0873]], 0x2a1f1b, [0, 0, -1]);
    this.bit(HEAD, [[-0.017, 0.092, -0.0925], [0, 0.0895, -0.1], [0.017, 0.092, -0.0925], [0, 0.0955, -0.1005]], 0x8a4a3e, [0, 0, -1]);
    this.bit(HEAD, [[-0.013, 0.112, -0.1], [0.013, 0.112, -0.1], [0, 0.118, -0.126]], skin, [0, -0.7, -0.7]); this.bit(HEAD, [[-0.013, 0.112, -0.1], [0, 0.118, -0.126], [0, 0.15, -0.103]], skin, [-0.8, 0.2, -0.5]); this.bit(HEAD, [[0, 0.118, -0.126], [0.013, 0.112, -0.1], [0, 0.15, -0.103]], skin, [0.8, 0.2, -0.5]);
    if (m.hat !== undefined) { this.limb(HEAD, [[0.176, 0.098, 0.115, 0, 0.004], [0.214, 0.099, 0.116, 0, 0.004], [0.268, 0.076, 0.09, 0, 0.006], [0.3, 0.03, 0.036, 0, 0.008]], 10, [m.bob ? CREAM : m.hat, m.hat], 1); if (m.bob) this.limb(HEAD, [[0.285, 0.018, 0.018, 0, 0.01], [0.32, 0.043, 0.043, 0, 0.01], [0.355, 0.014, 0.014, 0, 0.01]], 4, [CREAM], 1); }
    if (m.scarf !== undefined) this.limb(HEAD, [[-0.045, 0.098, 0.09], [0.035, 0.1, 0.098, 0, -0.004], [0.07, 0.07, 0.078, 0, -0.006]], 6, [m.scarf]);
    for (const [i, s] of [[0, -1], [1, 1]]) {
      this.limb(ARM + i, [[0.07, 0.032, 0.036, -s * 0.03], [0.036, 0.058, 0.06, -s * 0.014], [-0.27, 0.05, 0.052]], 8, [yoke, yoke], 2); this.limb(FORE + i, [[0.032, 0.047, 0.049], [-0.225, 0.042, 0.045]], 7, [coat]);
      this.limb(FORE + i, [[-0.2, 0.033, 0.036], [-0.28, 0.034, 0.05, 0, -0.006], [-0.335, 0.017, 0.028, 0, -0.01]], 4, [gloves], 1);
      this.limb(THIGH + i, [[0.03, 0.078, 0.085], [-0.4, 0.056, 0.062]], 8, [legs]); this.limb(SHIN + i, [[0.035, 0.055, 0.061], [-0.345, 0.051, 0.058]], 8, [legs]);
      this.limb(FOOT + i, [[0.1, 0.051, 0.057], [-0.02, 0.043, 0.054]], 5, [boots]); this.limb(FOOT + i, [[0.078, 0.034, 0.036, 0, -0.03], [-0.07, 0.044, 0.044, 0, -0.027], [-0.2, 0.026, 0.02, 0, -0.053]], 5, [boots], 1, true);
      this.bit(FOOT + i, [[0, -0.135, 0.085], [0, -0.135, -0.175], [0, -0.11, -0.2], [0, -0.065, -0.14], [0, -0.065, 0.07]], 0xc9d2d8, [s, 0, 0]);
    }
    if (m.way === 'aid') { // a frame of tubes on two runners
      const c = 0x2f7fb8, rod = (a: P3, b: P3) => { const d = Math.abs(b[1] - a[1]) > 0.2 ? 1 : 0, w = 0.021; if (d) this.limb(AID, [[a[1], w, w, a[0], a[2]], [b[1], w, w, b[0], b[2]]], 5, [c]); else if (Math.abs(b[2] - a[2]) > 0.2) this.limb(AID, [[a[2], w, w, a[0], a[1]], [b[2], w, w, b[0], b[1]]], 5, [c], 1, true); else for (const e of [0, 1]) this.bit(AID, e ? [[a[0], a[1] - w, a[2]], [b[0], a[1] - w, a[2]], [b[0], a[1] + w, a[2]], [a[0], a[1] + w, a[2]]] : [[a[0], a[1], a[2] - w], [b[0], a[1], a[2] - w], [b[0], a[1], a[2] + w], [a[0], a[1], a[2] + w]], c, e ? [0, 0, -1] : [0, 1, 0]); };
      for (const s of [-0.34, 0.34]) { rod([s, 0.03, -0.12], [s, 0.03, -1.1]); rod([s, 0.03, -0.42], [s, 1.0, -0.5]); rod([s, 0.03, -1.0], [s, 1.0, -0.56]); } rod([-0.34, 1.0, -0.5], [0.34, 1.0, -0.5]); rod([-0.34, 0.55, -0.79], [0.34, 0.55, -0.79]);
    }
    const w = m.skate; if (kid) for (const [b, a, z] of this.parts) if (b === HEAD) for (let i = a * 3; i < z * 3; i++) this.pos[i] *= 1.24;
    this.folk.push({ man: m, parts: this.parts, from, to: this.pos.length / 3, way: lap(LONG - w.in, WIDE - w.in, Math.max(ROUND - w.in, (WIDE - w.in) * 0.95)) });
  }
}
const V = () => new THREE.Vector3(), bones = Array.from({ length: 14 }, () => new THREE.Matrix4()), whole = new THREE.Matrix4(), tmp = new THREE.Matrix4(), [ax, ay, az, hip, knee, foot, aim, pole, pelvis, dirn] = Array.from({ length: 10 }, V), BACK = new THREE.Vector3(0, 0, 1), euler = new THREE.Euler(), spot: Out = [0, 0, 0, 0, 0], ahead: Out = [0, 0, 0, 0, 0], ease = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, fract = (v: number) => v - Math.floor(v);
/** A bone from one joint to the next. */
function span(m: THREE.Matrix4, a: THREE.Vector3, b: THREE.Vector3) { ay.subVectors(a, b).normalize(); az.copy(BACK).addScaledVector(ay, -BACK.dot(ay)); if (az.lengthSq() < 1e-4) az.set(0, 1, 0); az.normalize(); ax.crossVectors(ay, az); m.makeBasis(ax, ay, az).setPosition(a); }
/** Bends a knee or an elbow so that the far end gets to where it should be, or as near as it can. */
function bend(a: THREE.Vector3, end: THREE.Vector3, l0: number, l1: number, towards: THREE.Vector3, mid: THREE.Vector3) {
  dirn.subVectors(end, a); let d = dirn.length(); dirn.divideScalar(d || 1); d = Math.min(d, (l0 + l1) * 0.998); end.copy(a).addScaledVector(dirn, d);
  const u = (l0 * l0 - l1 * l1 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l0 * l0 - u * u)); mid.copy(towards).addScaledVector(dirn, -towards.dot(dirn)).normalize().multiplyScalar(h).add(a).addScaledVector(dirn, u);
}
/** Where all parts of one person are now, in the frame of the rink. */
function pose({ man: m, way }: Folk, t: number, y: number) {
  const s = m.skate, id = m.seed; let sway = 0, pitch = 0.05, roll = 0, twist = 0, up = 0.93, halt = 0, phase = 0, push = 0, x: number, z: number, yaw: number, bank = 0, look = 0.35 * Math.sin(t * 0.31 + id * 2) * Math.sin(t * 0.17 + id);
  {
    let go = t * s.v;
    if (s.stop !== undefined) { // off in two seconds, one round, slower for four, then a rest at the rail
      const v = s.v, slow = way.long / v - 1, all = slow + 4 + 9, u = fract(t / all) * all, e = u - slow; halt = Math.max(ease(2.4, 4.2, e), 1 - ease(0, 1.5, u));
      go = s.stop + (u < 2 ? (v * u * u) / 4 : u < slow ? v * (u - 1) : e < 4 ? v * (slow - 1) + v * e - (v * e * e) / 8 : v * (slow + 1));
    }
    const beat = 1.55 + 0.5 / m.size - 0.12 * s.v; phase = fract(t / beat + id * 0.37); const w = Math.sin(phase * Math.PI * 2);
    way.at(go + s.from * way.long + 0.05 * Math.sin(phase * 4 * Math.PI), spot); way.at(go + s.from * way.long + 1.1, ahead); const turn = (spot[4] + ahead[4]) / 2;
    push = s.push * (1 - halt); sway = 0.075 * w * (1 - halt); const off = (s.side ?? 0) + sway * 1.1 + halt * (s.in - 0.42);
    x = spot[0] - spot[3] * off; z = spot[1] + spot[2] * off; yaw = Math.atan2(-(spot[2] + ahead[2]), -(spot[3] + ahead[3])) - 0.12 * w * push * 2 - halt * 1.35;
    bank = Math.min(0.2, Math.atan(s.v * s.v * turn / 9.8) * 0.8) * (1 - halt); pitch = (0.1 + 0.075 * s.v) * (1 - halt) + 0.16 * halt; roll = -0.07 * w * push * 2; twist = 0.22 * w * push * 2; up = 0.97 - (0.03 + 0.2 * push) * (1 - halt * 0.8); look = look * 0.6 + bank * 0.6;
  }
  const k = m.size, cy = Math.cos(yaw), sy = Math.sin(yaw), cb = Math.cos(bank), sb = Math.sin(bank);
  // Turned, leaning into the bend, and to its size.
  whole.set(cy * cb * k, -cy * sb * k, sy * k, x, sb * k, cb * k, 0, y, -sy * cb * k, sy * sb * k, cy * k, z, 0, 0, 0, 1);
  pelvis.set(sway * 0.5, up, 0.02 + pitch * 0.12);
  bones[HIPS].makeRotationFromEuler(euler.set(-pitch * 0.6, twist * 0.3, roll * 0.5)).setPosition(pelvis);
  bones[CHEST].makeRotationFromEuler(euler.set(-pitch * 1.25, -twist, roll)).setPosition(aim.set(0, 0.075, 0).applyMatrix4(bones[HIPS]));
  bones[HEAD].makeRotationFromEuler(euler.set(-pitch * 0.25 - 0.04, look, 0)).setPosition(aim.set(0, 0.45, 0).applyMatrix4(bones[CHEST]));
  bones[AID].identity();
  const ankle = 0.135, rock_ = Math.sin(phase * Math.PI * 2);
  for (const [i, e] of [[0, -1], [1, 1]]) {
    // Legs. Each foot glides below the body, pushes out to the side and comes back a little above the ice.
    const u = fract(phase + (i ? 0 : 0.5)), out = push * ease(0.4, 0.66, u) * (1 - ease(0.72, 0.98, u)), high = push * 0.32 * Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.68) / 0.3)));
    hip.set(e * 0.088, -0.055, 0).applyMatrix4(bones[HIPS]); const toe = -e * (0.12 + out * 0.9);
    foot.set(e * (0.085 + out) + sway * 0.4, ankle + high, -0.07 - 0.1 * push * Math.cos(u * 6.28) + out * 0.75);
    aim.copy(foot); bend(hip, aim, 0.39, 0.385, pole.set(e * 0.14, 0.1, -1), knee); span(bones[THIGH + i], hip, knee); span(bones[SHIN + i], knee, aim); bones[FOOT + i].makeRotationFromEuler(euler.set(-out * 0.5 - high * 1.2, toe, -e * out * 0.35, 'YXZ')).setPosition(aim);
    // Arms.
    hip.set(e * 0.17, 0.345, 0).applyMatrix4(bones[CHEST]); pole.set(e * 0.5, -0.5, 0.75); const w = m.way, hold = (w === 'left' && !i) || (w === 'right' && !!i);
    if (halt > 0.5) aim.set(e * 0.2, 1.1, -0.38); else if (hold) aim.set(e * 0.42 / k - sway, 0.78, -0.08); else if (w === 'behind') { aim.set(e * 0.035, -0.02, 0.185).applyMatrix4(bones[CHEST]); pole.set(e, -0.1, 0.4); }
    else if (w === 'balance') { aim.set(e * 0.46, 0.2 + 0.07 * e * rock_, -0.1).applyMatrix4(bones[CHEST]); pole.set(0, -1, 0.3); } else if (w === 'aid') aim.set(e * 0.17, 1.02, -0.5);
    else { const g = e * rock_ * push * 1.5; aim.set(e * (0.27 + 0.06 * push), -0.02 + Math.abs(g) * 0.12, -0.13 - g * 0.42).applyMatrix4(bones[CHEST]); }
    bend(hip, aim, 0.255, 0.265, pole, knee); span(bones[ARM + i], hip, knee); span(bones[FORE + i], knee, aim);
  }
  return k;
}

const COATS = [0xb8322c, 0x1f5f8f, 0xd9a02e, 0x3f7d5a, 0x2b3038, 0xd8673a, 0x7a3f74, 0xe2ded2, 0x2f8f9a, 0x91352f], PANTS = [0x23262c, 0x2d3a52, 0x4a4338, 0x1c1f24, 0x5b5f66], HATS = [0xc23b32, 0xe9e2d0, 0x2c5d86, 0xe0a63a, 0x3a3f45, 0x4f8a63], SKIN = [0xe2b08c, 0xc98f68, 0x8a5a3c, 0xefc3a2, 0xb67a52], HAIR = [0x2a1c14, 0x5a3b22, 0x8b6236, 0x15110f, 0x9c5a34];
function man(seed: number, way: Way, size: number, o: Partial<Man> & Pick<Man, 'skate'>): Man {
  const q = (a: number[], k: number) => a[Math.floor(hash(seed, k, 77) * a.length)];
  return { seed, way, size, coat: COATS[seed % 10], legs: q(PANTS, 1), skin: q(SKIN, 2), hair: q(HAIR, 3), gloves: q([0x2a2c30, 0x7d2f2a, 0x33445c, 0xd8d2c4], 4), boots: q([0xe8e6e0, 0x24262a, 0x24262a], 5), hat: HATS[(seed * 5 + 1) % 6], bob: hash(seed, 6) < 0.45, scarf: hash(seed, 7) < 0.55 ? HATS[(seed * 7 + 3) % 6] : undefined, long: hash(seed, 8) < 0.5, yoke: hash(seed, 9) < 0.4 ? [0x2b3038, 0xe2ded2, 0x1f3a55][seed % 3] : undefined, ...o };
}
/** Two boards with a hole for small bags: x, z, where they look. */
const BOARDS: P3[] = [[-5, 1.4, -Math.PI / 2], [4, 1.4, Math.PI / 2]];

const winter = (): Man[] => [
  // Everyone has a track of their own. Those who share one go at the same speed, half a round apart.
  man(1, 'swing', 1.03, { skate: { in: 0.95, v: 2.4, from: 0, push: 0.2, stop: HALF + 8.5 }, coat: 0x2b3038, yoke: 0xb8322c, hat: 0xb8322c }),
  man(2, 'swing', 0.95, { skate: { in: 2, v: 2.7, from: 0.1, push: 0.24 }, coat: 0xb8322c, long: true }), man(3, 'swing', 1.02, { skate: { in: 2, v: 2.7, from: 0.6, push: 0.24 } }),
  man(4, 'behind', 1.05, { skate: { in: 3, v: 4.4, from: 0.3, push: 0.34 }, coat: 0x1f3a55, legs: 0x1c1f24, scarf: undefined, bob: false }), man(5, 'swing', 0.97, { skate: { in: 3, v: 4.4, from: 0.86, push: 0.36 }, coat: 0xd9a02e, skirt: false }),
  man(6, 'right', 0.96, { skate: { in: 4.2, v: 2.1, from: 0.52, push: 0.17, side: -0.42 }, coat: 0xe2ded2, skirt: true, long: true, hat: 0xc23b32, bob: true, scarf: 0xc23b32 }), man(7, 'left', 1.06, { skate: { in: 4.2, v: 2.1, from: 0.52, push: 0.17, side: 0.42 }, seed: 6, coat: 0x3f5a4a, scarf: 0xe0a63a }),
  man(8, 'swing', 0.98, { skate: { in: 4.2, v: 2.1, from: 0.02, push: 0.18 }, skirt: true, coat: 0x7a3f74 }),
  man(9, 'swing', 1.0, { skate: { in: 5.4, v: 3.2, from: 0.2, push: 0.28 }, coat: 0x2f8f9a }), man(10, 'swing', 0.93, { skate: { in: 5.4, v: 3.2, from: 0.7, push: 0.28 }, coat: 0xd8673a, long: true }),
  man(11, 'aid', 0.66, { skate: { in: 6.95, v: 1.5, from: 0.47, push: 0.12, side: -0.3 }, coat: 0xe0a63a, hat: 0x2c5d86, bob: true }), man(12, 'swing', 1.0, { skate: { in: 6.95, v: 1.5, from: 0.462, push: 0.1, side: 0.6 }, coat: 0x4a5a78 }),
  man(13, 'balance', 0.72, { skate: { in: 6.95, v: 1.5, from: 0.97, push: 0.14 }, coat: 0xd2417a, hat: 0xe9e2d0, bob: true }),
];

// ---- Those who do not skate. They are the game's own people, drawn together with everybody else in the city.

/** Somebody who stays: where, what they do one after the other, and who they are. */
interface Guest { at: P3; doing: Doing[]; who?: 'sits' | 'child' | 'works'; /** On the lawn. */ lawn?: boolean; x?: number; y?: number; z?: number; dress?: Dress; act?: Act; look?: number }
const COUNTER = from_(TRAILER, -0.25, -0.3), ASKS = from_(TRAILER, -0.9, -1.85);
const winterGuests = (): Guest[] => [
  { at: seat(0, 1), who: 'sits', doing: ['sitTalk', 'sit'] }, { at: seat(0, 2), who: 'sits', doing: ['sit', 'sitTalk'] }, { at: beside_(0, 0.1), doing: ['pockets', 'drink', 'folded'] },
  { at: beside_(1, 4.75, 1.2), who: 'child', doing: ['standL', 'offer', 'standR'] }, { at: beside_(1, 4.1, 1.3), doing: ['clasp', 'talk', 'pockets'] }, { at: seat(2, 3), who: 'sits', doing: ['sitTalk', 'sit'] }, { at: seat(3, 2), who: 'sits', doing: ['sitText', 'sit'] },
  { at: [...COUNTER, TRAILER.yaw], who: 'works', doing: ['sell', 'talk', 'hip'] }, { at: [...ASKS, TRAILER.yaw + Math.PI + 0.2], doing: ['talk', 'clasp', 'standR'] },
];
const summerGuests = (): Guest[] => [
  ...BOARDS.flatMap(([x, z, yaw], i): Guest[] => [{ at: [x, z + 0.95, yaw], lawn: true, doing: [['offer', 'clap', 'standR'], ['hip', 'offer', 'folded']][i] as Doing[] }, { at: [x, z - 1.35, yaw + 0.3], lawn: true, doing: [['drink', 'talk'], ['pockets', 'clap', 'talk']][i] as Doing[] }]),
  { at: CHAIRS[0], who: 'sits', lawn: true, doing: ['sitTalk', 'sit'] }, { at: CHAIRS[1], who: 'sits', lawn: true, doing: ['sit', 'sitTalk'] }, { at: [-8.8, 1.9, -1.4], who: 'child', lawn: true, doing: ['standL', 'clap', 'standR'] },
];
/** Chairs on the lawn: x, z, where they look. */
const CHAIRS: P3[] = [[-11.5, -2.2, -2], [-10.1, -3.1, -2.7], [9.5, -4, 2.4], [11.2, -2.8, 1.8], [10.4, 4.4, 0.7], [-13.6, 3.6, -1]];

// ---- The rink itself.

/** Rails from one side of the gate round to the other. */
function rails() {
  const line = (off: number, y: number): P3[] => ROUTE.map((s) => { const [x, z] = beside(s, off); return [x, y, z]; });
  for (const [off, y] of [[0.23, 0.36], [0.255, 0.55], [0.265, 0.74], [0.25, 0.93]]) tube(line(off, y), 0.017, 5, 0x596166);
  // The ledge for a cup or two, of oiled wood on a flat steel.
  const [i0, i1, o0, o1] = [line(0.04, 1.12), line(0.04, 1.085), line(0.31, 1.12), line(0.31, 1.085)];
  for (let i = 1; i < ROUTE.length; i++) { const j = i - 1; quad(o0[j], o0[i], i0[i], i0[j], i % 2 ? 0x8a6242 : 0x7f5939); quad(i0[j], i0[i], i1[i], i1[j], 0x5f4129); quad(o1[j], o1[i], o0[i], o0[j], 0x5f4129); quad(i1[j], i1[i], o1[i], o1[j], STEEL); }
  // Flat posts, curved outwards.
  const n = Math.round((IN + EDGE.long - OUT) / 1.9);
  for (let i = 0; i <= n; i++) {
    const s = OUT + 0.06 + ((IN + EDGE.long - OUT - 0.12) * i) / n, [x, z, dx, dz] = EDGE.at(s);
    at(x, 0, z, Math.atan2(-dz, dx), () => { const c: P2[] = [[0.12, 0.1], [0.2, 0.34], [0.235, 0.62], [0.22, 0.9], [0.17, 1.085]]; for (let j = 1; j < 5; j++) for (const e of [-1, 1]) { const [a, b] = c[j - 1], [u, v] = c[j], w = 0.022, d = 0.032; if (e > 0) { quad([-w, b, a + d], [w, b, a + d], [w, v, u + d], [-w, v, u + d], STEEL); quad([w, b, a - d], [-w, b, a - d], [-w, v, u - d], [w, v, u - d], STEEL); } else { quad([w, b, a + d], [w, b, a - d], [w, v, u - d], [w, v, u + d], STEEL); quad([-w, b, a - d], [-w, b, a + d], [-w, v, u + d], [-w, v, u - d], STEEL); } } });
  }
  // Two leaves of the gate, folded back along the rail, and the sign above it.
  for (const e of [-1, 1]) at(GATE + e * 1.17, 0, -WIDE - 0.3, e * 0.55, () => { for (const y of [0.3, 0.52, 0.74, 0.96, 1.1]) tube([[0, y, -0.1], [e * 1.02, y, -0.1]], y > 1 ? 0.024 : 0.015, 5, y > 1 ? STEEL : 0x596166); for (const x of [0.03, 1]) tube([[e * x, 0.12, -0.1], [e * x, 1.1, -0.1]], 0.022, 5, STEEL); });
}
function kerb(raw: Raw, snow: Raw) {
  const all = [...ROUTE, OUT + EDGE.long], line = (off: number, y: number): P3[] => all.map((s) => { const [x, z] = beside(s, off); return [x, y, z]; });
  stand(raw, 'ice', 0, 0, 0, () => { const a = line(0, -0.05), b = line(0, 0.13), c = line(0.03, 0.155), d = line(0.33, 0.155), e = line(0.36, 0.12), f = line(0.36, -5); for (let i = 1; i < all.length; i++) { const j = i - 1, low = i === all.length - 1 ? 0.12 : 0, dip = (p: P3): P3 => [p[0], Math.max(p[1] - low, Math.min(p[1], 0.02)), p[2]], col = i % 3 ? 0xa8a49c : 0xa09c94; for (const [p, q] of [[a, b], [b, c], [c, d], [d, e], [e, f]]) quad(dip(p[j]), dip(q[j]), dip(q[i]), dip(p[i]), col); } });
  // Snow that the machine and the blades leave along the edge.
  stand(snow, 'ice', 0, 0, 0, () => {
    const n = 132, ring = Array.from({ length: n }, (_, i) => { const s = (i / n) * EDGE.long, gate = Math.abs(((s - IN - 1.15 + HALF) % EDGE.long) - HALF) < 1.7 ? 0.25 : 1, w = 0.34 + 0.4 * hash(i, 3) * gate, h = (0.045 + 0.075 * hash(i, 4)) * gate; return [[0.02, h * 0.8], [-0.13, h], [-0.13 - w * 0.45, h * 0.45], [-0.13 - w, 0.004]].map(([o, y]): P3 => { const [x, z] = beside(s, o); return [x, y, z]; }); });
    const lean = [0.55, 0, -0.3, -0.2], white = rgb(WHITE), put = (i: number, j: number) => { const [, , dx, dz] = EDGE.at((i / n) * EDGE.long), l = lean[j], p = ring[i % n][j]; to.put(p[0], p[1], p[2], -dz * l, 0.9, dx * l, white); };
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { put(i, j); put(i + 1, j); put(i + 1, j + 1); put(i, j); put(i + 1, j + 1); put(i, j + 1); }
  });
}
/** Skate marks on eight metres of ice that fit together on all sides. They are drawn when the first picture is made, not while the model is built. */
function marks(): [THREE.CanvasTexture, () => void] {
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d')!; g.fillStyle = '#b9c9d3'; g.fillRect(0, 0, N, N);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return [t, () => {
  const wrap = (x: number, y: number, r: number, draw: (x: number, y: number) => void) => { for (const u of [-N, 0, N]) for (const v of [-N, 0, N]) if (x + u > -r && x + u < N + r && y + v > -r && y + v < N + r) draw(x + u, y + v); };
  for (let i = 0; i < 46; i++) { const r = 60 + 150 * hash(i, 1), dark = i % 2; wrap(hash(i, 2) * N, hash(i, 3) * N, r, (x, y) => { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, dark ? 'rgba(118,146,164,.34)' : 'rgba(236,243,247,.3)'); f.addColorStop(1, dark ? 'rgba(118,146,164,0)' : 'rgba(236,243,247,0)'); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); }); }
  // Long shallow arcs, most of them in pairs, a few tight turns and a stop here and there.
  for (let i = 0; i < 260; i++) {
    const h = (k: number) => hash(i, k, 9), tight = h(1) < 0.12, r = tight ? 30 + 90 * h(2) : 300 + 1500 * h(2) ** 2, long = tight ? 1 + 2 * h(3) : (120 + 420 * h(3)) / r, a = (h(4) < 0.7 ? (h(4) < 0.35 ? 0 : Math.PI) + (h(5) - 0.5) * 0.9 : h(5) * 6.28) - Math.PI / 2, px = h(6) * N, py = h(7) * N;
    g.lineWidth = 1.1 + 3.4 * h(8) ** 3; g.strokeStyle = h(9) < 0.8 ? `rgba(255,255,255,${0.34 + 0.6 * h(10)})` : `rgba(92,120,140,${0.3 + 0.3 * h(10)})`;
    wrap(px, py, r * long + 4, (x, y) => { g.beginPath(); g.arc(x - Math.cos(a) * r, y - Math.sin(a) * r, r, a, a + long); g.stroke(); });
  }
  t.needsUpdate = true; }];
}
/** The light of the bulbs and the fires on the ice at night, as a small picture of the whole rink. It shows the marks of the skates. */
function warmth() {
  const w = 54, h = 24, d = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = ((i + 0.5) / w - 0.5) * 2 * LONG, z = ((j + 0.5) / h - 0.5) * 2 * WIDE, bulbs = 0.05 + 0.6 * Math.exp(-Math.max(0, WIDE - Math.abs(z)) / 1.7) * (1 - ease(15, 20, Math.abs(x)) * 0.6);
    let e = 0; for (const [u, v] of FIRES) e += 1.5 / (1 + ((x - u) ** 2 + (z - v) ** 2) / 6);
    const o = (j * w + i) * 4; d[o] = Math.min(255, (bulbs + e) * 255); d[o + 1] = Math.min(255, (bulbs * 0.5 + e * 0.38) * 255); d[o + 2] = Math.min(255, (bulbs * 0.16 + e * 0.07) * 255); d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.channel = 1; t.needsUpdate = true; return t;
}
function ice() {
  const rings = [0, 0.3, 0.75, 1.5, 2.6, 4, 5.6, 7.4, WIDE], n = 96, pos: number[] = [], uv: number[] = [], uv1: number[] = [], col: number[] = [], idx: number[] = [], rim = new THREE.Color(0xf6f9fb), mid = new THREE.Color(0xa9c4d6), lane = new THREE.Color(0xc4d8e4), c = new THREE.Color();
  rings.forEach((d, k) => { const t = d / WIDE; for (let i = 0; i < n; i++) { const [u, v] = EDGE.at((i / n) * EDGE.long), x = u * (1 - t * (WIDE / LONG)), z = v * (1 - t); pos.push(x, 0, z); uv.push(x / 8, z / 8); uv1.push(x / LONG / 2 + 0.5, z / WIDE / 2 + 0.5); c.copy(mid).lerp(lane, 0.5 + 0.5 * Math.sin(d * 1.9 + 1) + 0.25 * (hash(i, k) - 0.5)).lerp(rim, Math.exp(-d / 0.55)); col.push(c.r, c.g, c.b); if (k) { const a = (k - 1) * n + i, b = (k - 1) * n + ((i + 1) % n); idx.push(a, b, b + n, a, b + n, a + n); } } });
  const g = new THREE.BufferGeometry(), put = (name: string, a: number[], s: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, s)); put('position', pos, 3); put('uv', uv, 2); put('uv1', uv1, 2); put('color', col, 3); put('normal', pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3); g.setIndex(idx);
  const [map, scratch] = marks(), m = new THREE.MeshStandardMaterial({ map, roughnessMap: map, vertexColors: true, roughness: 0.2, metalness: 0, envMapIntensity: 1, lightMap: warmth(), lightMapIntensity: 0 });
  // Like wet streets it shows what stands above it.
  m.defines = { ...m.defines, MIRROR: 'dot(radiance, vec3(.15, .295, .055)), dot(reflectedLight.indirectSpecular, vec3(.128, .25, .047))' }; m.userData.frosted = true; ABOVE(m); const o = new THREE.Mesh(g, m); o.receiveShadow = true; return { o, scratch };
}

/** The posts along one of the long sides, up to where the bulbs hang from them. */
const poles = (e: number) => [-15.6, -9.5, -3.3, 3.3, 9.5, 15.6].map((x): P3 => { let z = WIDE + 1.05; const u = Math.abs(x) - LONG + ROUND; if (u > 0) z = WIDE - ROUND + Math.sqrt((ROUND + 1.05) ** 2 - u * u); return [x, 4.75, e * z]; });
/** Slim posts with bulbs between them above both long sides. */
function strings(raw: Raw, glow: Raw) {
  for (const e of [-1, 1]) {
    const top = poles(e);
    stand(raw, 'ice', 0, 0, 0, () => {
      for (const [x, y, z] of top) { tube([[x, -5, z], [x, 0.6, z], [x, y, z]], [0.055, 0.052, 0.036], 7, STEEL); tube([[x, y - 0.02, z], [x, y + 0.06, z]], [0.05, 0.03], 6, STEEL, true); tube([[x, y - 0.12, z], [x, y - 0.12, z - e * 0.16]], 0.012, 4, STEEL); }
      for (let i = 1; i < top.length; i++) tube(Array.from({ length: 9 }, (_, j) => wire(top[i - 1], top[i], j / 8, e)), 0.009, 3, 0x1c1d1f);
    });
    for (let i = 1; i < top.length; i++) for (let j = 0; j < 11; j++) { const [x, y, z] = wire(top[i - 1], top[i], (j + 0.5) / 11, e); stand(raw, 'ice', x, z, 0, () => tube([[0, y, 0], [0, y - 0.07, 0]], [0.012, 0.02], 4, 0x1c1d1f)); stand(glow, 'ice', x, z, 0, () => turned([[0, y - 0.175], [0.034, y - 0.145], [0.038, y - 0.115], [0.016, y - 0.065]], 7, 0xfff0d2)); }
  }
}
const wire = (a: P3, b: P3, t: number, e: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] - 0.12 - 4 * t * (1 - t) * 0.42, a[2] + (b[2] - a[2]) * t - e * 0.16];

/** Broad flags, cleared of snow: round the ice and up to the food hall, to the promenade, round the fires, before the trailer and the stage. All of it is one level with the square. */
function paving(raw: Raw, cold: Raw) {
  const flags = (u0: number, u1: number, v0: number, v1: number, id: number, lift: number, place: (u: number, v: number) => P2, wanted?: (q: P2[]) => boolean) => { const nu = Math.round((u1 - u0) / 1.15), nv = Math.round((v1 - v0) / 0.85); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const p = (a: number, b: number) => place(u0 + ((u1 - u0) * a) / nu, v0 + ((v1 - v0) * b) / nv), q = [p(i, j), p(i + 1, j), p(i, j + 1), p(i + 1, j + 1)]; if (!wanted || wanted(q)) flag(q.slice(0, 2), q.slice(2), lift, stone(i, j + id)); } };
  stand(cold, 'drape', 0, 0, 0, () => { flags(-2.3, 2.3, -3.2, -0.6, 60, TOP - OVER, (u, v) => from_(TRAILER, u, v)); brink([[2.3, -0.6], [2.3, -3.2], [-2.3, -3.2], [-2.3, -0.6]].map(([u, v]) => from_(TRAILER, u, v)), TOP - OVER); });
  stand(raw, 'drape', 0, 0, 0, () => {
    // Three rows round the ice, and square ones in the corners behind them. What lies on something else lies three millimetres higher.
    for (let k = 0; k < 3; k++) { const n = Math.round(EDGE.long / 1.35), a = 0.34 + k * 0.92; for (let i = 0; i < n; i++) { const s = [0, 0.5, 1].map((e) => ((i + (k % 2) / 2 + e) / n) * EDGE.long), t = s.some((v) => EDGE.at(v)[4] > 0) ? s : [s[0], s[2]]; flag(t.map((v) => beside(v, a)), t.map((v) => beside(v, a + 0.92)), TOP, stone(i, k)); } }
    brink(Array.from({ length: 78 }, (_, i) => beside((i / 78) * EDGE.long, RING)), TOP, true);
    const [x0, x1, z1] = YARD; flags(x0, x1, 3.4, z1, 80, TOP - OVER, (u, v) => [u, v], (q) => q.some(([x, z]) => -depth(x, z) > RING - 0.02)); brink([[x0, 7.4], [x0, z1], [x1, z1], [x1, 6.2]], TOP - OVER);
    const N = 24, at_ = (t: number, o: number): P2 => { const p = WAY.getPoint(t), d = WAY.getTangent(t); return [p.x - d.z * o, p.z + d.x * o]; }, wide = (2 * WAYS) / 5, edge = Array.from({ length: N * 2 + 1 }, (_, i) => Array.from({ length: 6 }, (_, k) => at_(i / N / 2, (k - 2.5) * wide)));
    for (let k = 0; k < 5; k++) for (let i = 0; i <= N; i++) { const a = Math.max(0, i * 2 - (k % 2)), b = Math.min(N * 2, i * 2 + 2 - (k % 2)); if (b > a) flag(edge.slice(a, b + 1).map((e) => e[k]), edge.slice(a, b + 1).map((e) => e[k + 1]), TOP - OVER, stone(i, k + 20)); }
    brink(edge.map((e) => e[5]), TOP - OVER); brink(edge.map((e) => e[0]).reverse(), TOP - OVER);
    // The forecourt of the stage runs under the way.
    { const [w, a, b] = COURT, off = (q: P2[], hidden: (x: number, z: number) => boolean) => !q.every(([x, z]) => hidden(x, z)), /** Under the way, or on its other side. */ beyond = (x: number, z: number) => { let i = 0, near = Infinity; STEPS.forEach((p, k) => { const d = Math.hypot(p.x - x, p.z - z); if (d < near && k < STEPS.length - 1) { near = d; i = k; } }); const p = STEPS[i], n = STEPS[i + 1]; return near < WAYS - 0.05 || (n.x - p.x) * (z - p.z) - (n.z - p.z) * (x - p.x) < 0; }, under = (x: number, z: number) => { const dx = x - PLOT.x, dz = z - PLOT.z; return Math.abs(dx * Math.cos(PLOT.yaw) - dz * Math.sin(PLOT.yaw)) < 5.4 && dx * Math.sin(PLOT.yaw) + dz * Math.cos(PLOT.yaw) > -6.1; };
      flags(-w, w, a, b, 70, TOP - 2 * OVER, (u, v) => from_(PLOT, u, v), (q) => off(q, (x, z) => -depth(x, z) < RING - 0.05) && off(q, beyond) && off(q, under)); brink([[-w, a + 4], [-w, b], [w, b], [w, a + 2.4]].map(([u, v]) => from_(PLOT, u, v)), TOP - 2 * OVER); }
    FIRES.forEach(([x, z], f) => { const rings = f < 4 ? [0.3, 0.98, 1.66, 2.42] : [0.3, 0.98, 1.6], n = f < 4 ? 14 : 10, p = (r: number, j: number): P2 => [x + Math.cos((j / n) * 6.2832 + f) * r, z + Math.sin((j / n) * 6.2832 + f) * r]; for (let k = 1; k < rings.length; k++) for (let i = 0; i < n; i++) flag([p(rings[k - 1], i), p(rings[k - 1], i + 1)], [p(rings[k], i), p(rings[k], i + 1)], TOP + OVER, stone(i, k + f * 7)); brink(Array.from({ length: n }, (_, j) => p(AROUND(f), -j)), TOP + OVER, true); });
  });
}

/** An old horse trailer with a hatch in its side, shelves of skates behind it and a plain sign. */
function trailer(paint_: Raw, snow: Raw, glow: Raw) {
  const { x, z, yaw } = TRAILER, green = 0x3f5d4f, cream = 0xe7dcc2, L = 2.2, W = 0.98;
  stand(paint_, 'land', x, z, yaw, () => {
    // The box: a lower band, a cream upper part, round shoulders. The nose tapers.
    const side: P2[] = [[W, 0.52], [W, 1.16], [W, 2.12], [W * 0.82, 2.36], [0, 2.46]], nose: [number, number][] = [[L, 1], [L + 0.34, 0.93], [L + 0.56, 0.72], [L + 0.64, 0.42]], at_ = (i: number, e: number, u: number, k: number): P3 => { const [w, y] = side[i]; return [u, 0.52 + (y - 0.52) * (0.8 + 0.2 * k), e * w * k]; };
    for (let i = 0; i < 4; i++) {
      const c = i ? cream : green; quad(at_(i, 1, -L, 1), at_(i, 1, L, 1), at_(i + 1, 1, L, 1), at_(i + 1, 1, -L, 1), c); if (i > 1) quad(at_(i, -1, L, 1), at_(i, -1, -L, 1), at_(i + 1, -1, -L, 1), at_(i + 1, -1, L, 1), c);
      quad([-L, side[i][1], -side[i][0]], [-L, side[i][1], side[i][0]], [-L, side[i + 1][1], side[i + 1][0]], [-L, side[i + 1][1], -side[i + 1][0]], c);
      for (let j = 1; j < 4; j++) for (const e of [-1, 1]) { const [a, p] = nose[j - 1], [b, q] = nose[j], f = [at_(i, e, a, p), at_(i, e, b, q), at_(i + 1, e, b, q), at_(i + 1, e, a, p)] as const; if (e > 0) quad(...f, c); else quad(f[3], f[2], f[1], f[0], c); }
      const [a, p] = nose[3]; quad(at_(i, 1, a, p), at_(i, -1, a, p), at_(i + 1, -1, a, p), at_(i + 1, 1, a, p), c);
    }
    // The side with the hatch.
    const f = (a: number, b: number, y0: number, y1: number, c: number, d = -W) => quad([b, y0, d], [a, y0, d], [a, y1, d], [b, y1, d], c); f(-L, L, 0.52, 1.16, green); f(-L, -1.55, 1.16, 2.12, cream); f(0.95, L, 1.16, 2.12, cream); f(-1.55, 0.95, 2.02, 2.12, cream);
    f(-1.55, 0.95, 1.1, 2.1, 0xb8946a, 0.55); for (const e of [-1.55, 0.95]) quad([e, 1.1, -W], [e, 1.1, 0.55], [e, 2.1, 0.55], [e, 2.1, -W], 0x8f7050); quad([-1.55, 1.12, 0.55], [0.95, 1.12, 0.55], [0.95, 1.12, -W], [-1.55, 1.12, -W], 0x7a573c); quad([-1.55, 2.08, -W], [0.95, 2.08, -W], [0.95, 2.08, 0.55], [-1.55, 2.08, 0.55], cream);
    for (const y of [1.36, 1.72]) { block(0x8a6242, 2.44, 0.03, 0.3, -0.3, y, 0.38, true); for (let i = 0; i < 9; i++) { const c = [0xe8e6e0, 0x2a2c30, 0xb8322c, 0x2c5d86][(i + (y > 1.5 ? 2 : 0)) % 4], u = -1.36 + i * 0.265; block(c, 0.09, 0.2, 0.1, u, y + 0.13, 0.4); block(c, 0.085, 0.08, 0.17, u, y + 0.075, 0.31); block(0xc9d2d8, 0.012, 0.03, 0.26, u, y + 0.03, 0.34); } }
    block(0x8a6242, 2.6, 0.045, 0.4, -0.3, 1.17, -W - 0.17, true); for (const u of [-1.4, 0.8]) tube([[u, 1.14, -W - 0.32], [u, 0.88, -W]], 0.014, 4, STEEL);
    at(-0.3, 2.12, -W, 0, () => { block(green, 2.54, 0.04, 0.98, 0, 0, -0.49, true); for (const u of [-1.2, 1.2]) tube([[u, 0, -0.86], [u, -0.5, -0.02]], 0.011, 4, STEEL); }, 0.3);
    // Trim, wheels, the drawbar and its foot, a door with bars at the back.
    for (const y of [0.52, 1.16]) for (const e of [-1, 1]) block(e < 0 && y > 1 ? cream : 0xc9b98f, 2 * L, 0.045, 0.03, 0, y, e * (W + 0.008)); for (const e of [-1, 1]) block(0xc9b98f, 0.03, 1.6, 0.045, -L - 0.01, 1.32, e * 0.42); block(0xc9b98f, 0.03, 0.05, 1.7, -L - 0.01, 1.6, 0);
    for (const e of [-1, 1]) { for (const u of [-0.62, 0.16]) at(u, 0.34, e * 0.86, 0, () => { turned([[0, -0.1], [0.3, -0.1], [0.34, -0.06], [0.34, 0.06], [0.3, 0.1], [0.2, 0.1], [0.17, 0.06], [0, 0.08]], 14, [0x1b1c1e, 0x1b1c1e, 0x1b1c1e, 0x1b1c1e, 0x1b1c1e, 0xd9d3c4, 0xd9d3c4], true); }, e * Math.PI / 2); block(green, 1.62, 0.05, 0.27, -0.23, 0.75, e * 1.02, true); for (const u of [-1.03, 0.57]) block(green, 0.05, 0.22, 0.27, u, 0.65, e * 1.02); tube([[L + 0.2, 0.45, e * 0.62], [L + 1.55, 0.45, 0]], 0.035, 5, STEEL); }
    block(STEEL, 4.3, 0.1, 1.7, 0, 0.48, 0, true); tube([[L + 1.3, 0.8, 0], [L + 1.3, 0.04, 0]], 0.03, 6, STEEL); block(STEEL, 0.2, 0.05, 0.2, L + 1.3, 0.03, 0);
    // The sign on the roof.
    for (const u of [-1.5, 0.9]) block(STEEL, 0.05, 0.95, 0.05, u, 2.79, -0.7); block(0x2c3d38, 2.75, 0.52, 0.06, -0.3, 3.18, -0.75, true);
  });
  stand(glow, 'land', x, z, yaw, () => { at(-0.3, 0, 0, 0, () => letters('SKATES', 0.3, 3.03, -0.795)); at(-0.3, 0, 0, Math.PI, () => letters('SKATES', 0.3, 3.03, 0.705)); for (const u of [-1.1, -0.3, 0.5]) at(u, 2.0, -0.5, 0, () => turned([[0, -0.05], [0.045, 0], [0.02, 0.06]], 7, 0xfff0d2)); });
  stand(snow, 'land', x, z, yaw, () => { const line: P2[] = [[-0.86, 2.34], [-0.62, 2.5], [0, 2.56], [0.62, 2.5], [0.86, 2.34]]; for (let i = 1; i < 5; i++) { const [a, b] = line[i - 1], [c, d] = line[i], k = 0.72; quad([-L, d, c], [L, d, c], [L, b, a], [-L, b, a], WHITE); quad([L, d, c], [L + 0.5, d - 0.16, c * k], [L + 0.5, b - 0.16, a * k], [L, b, a], WHITE); quad([-L, b, a], [-L, b - 0.12, a], [-L, d - 0.12, c], [-L, d, c], WHITE); } });
}

/** A low open platform of broad boards, steps along its front and a light arch of girders with a few lamps. */
function stage(wood: Raw, paint_: Raw, glow: Raw) {
  const { x, z, yaw } = STAGE, w = 11, d = 7, h = 0.9, boards = 24, alu = 0xa9afb3;
  stand(wood, 'stage', x, z, yaw, () => {
    for (let i = 0; i < boards; i++) { const a = -d / 2 + (d * i) / boards, b = a + d / boards, c = [0x8a6a4c, 0x80613f, 0x937355, 0x7a5c41][Math.floor(hash(i, 5) * 4)]; quad([-w / 2, h, b], [w / 2, h, b], [w / 2, h, a], [-w / 2, h, a], c); }
    const p: P2[] = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]; p.forEach(([a, b], i) => { const [u, v] = p[(i + 1) % 4]; for (let j = 0; j < 4; j++) quad([a, h - 0.235 - j * 0.235, b], [u, h - 0.235 - j * 0.235, v], [u, h - 0.02 - j * 0.235, v], [a, h - 0.02 - j * 0.235, b], j % 2 ? 0x5a402c : 0x64482f); const k = 0.994; quad([a * k, -3, b * k], [u * k, -3, v * k], [u * k, h - 0.03, v * k], [a * k, h - 0.03, b * k], 0x2e2620); });
    for (let j = 0; j < 3; j++) { const y = h - (j + 1) * 0.225, v = -d / 2 - 0.19 - j * 0.38; for (const e of [-0.095, 0.095]) block(e < 0 ? 0x94745a : 0x876849, 7.4, 0.05, 0.18, 0, y - 0.025, v + e); block(0x5a402c, 7.3, y + 1, 0.34, 0, (y - 0.06 - 1) / 2, v); }
  });
  stand(paint_, 'stage', x, z, yaw, () => {
    for (const e of [-1, 1]) { girder([e * 4.9, h, 1.6], [e * 4.9, h + 4.05, 1.6], 0.3, alu); block(STEEL, 0.62, 0.04, 0.62, e * 4.9, h + 0.03, 1.6); tube([[e * 4.9, h + 2.7, 1.72], [e * 4.9, h, 3.2]], 0.026, 5, alu); for (const u of [0, 1, 2]) tube([[e * 5.44, h - 0.05, -3.1 + u * 3.05], [e * 5.44, h + 1.02, -3.1 + u * 3.05]], 0.02, 5, STEEL); for (const y of [0.55, 1.02]) tube([[e * 5.44, h + y, -3.1], [e * 5.44, h + y, 3]], 0.017, 5, STEEL); }
    girder([-5.05, h + 4.2, 1.6], [5.05, h + 4.2, 1.6], 0.3, alu);
    for (const u of [-3.6, -1.8, 0, 1.8, 3.6]) at(u, h + 3.86, 1.46, 0, () => { tube([[0, 0, 0], [0, 0.2, 0.06]], 0.016, 4, STEEL); turned([[0.05, -0.17], [0.085, -0.14], [0.095, 0.16]], 9, 0x24282b); }, -2.2);
  });
  stand(glow, 'stage', x, z, yaw, () => { for (const u of [-3.6, -1.8, 0, 1.8, 3.6]) at(u, h + 3.86, 1.46, 0, () => turned([[0.09, 0.12], [0, 0.135]], 9, 0xfff0d2, true), -2.2); });
}
/** The terrace behind the platform: a half-round wall of split stone, filled with earth, with boulders and a few aspens. t: from 0 at one corner of the platform to 1 at the other, off: metres outside. In the frame of the outline. */
function bow(t: number, off: number): P2 {
  const r = 5.4, q = 0.95, all = 2 * q + Math.PI * r, s = t * all;
  if (s < q) return [r + off, 0.85 + s]; if (s > all - q) return [-r - off, 0.85 + all - s]; const a = (s - q) / r; return [Math.cos(a) * (r + off), 0.85 + q + Math.sin(a) * (r + off)];
}
function terrace(rocks: Raw, snow: Raw, soft: Raw, leaves: { at: P2; tips: P3[] }[]) {
  const n = 19;
  stand(rocks, 'stage', PLOT.x, PLOT.z, PLOT.yaw, () => {
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
      const o = (c % 2) * 0.5; if (c % 2 && i === n - 1) continue; const t0 = (i + o) / n, t1 = (i + o + 0.975) / n, y0 = c === 2 ? 0.5 : c * 0.25 - (c ? 0 : 1.5), y1 = c === 2 ? 0.58 : (c + 1) * 0.25 - 0.012, g = c === 2 ? 0.05 : 0.03 * hash(i, c), col = c === 2 ? 0xa59a8b : [0x8d8172, 0x9a8d7c, 0x7f756a, 0xa0917d][Math.floor(hash(i, c, 8) * 4)];
      const v = (t: number, out: number, y: number): P3 => { const [x, z] = bow(t, out * (0.2 + g)); return [x, y, z]; }, box = (a: number, b: number): [P3, P3, P3, P3] => [v(t0, a, y0), v(t0, a, y1), v(t1, b, y1), v(t1, b, y0)];
      quad(v(t0, 1, y1), v(t0, -1, y1), v(t1, -1, y1), v(t1, 1, y1), col); { const [p, q, r, s] = box(1, 1); quad(p, q, r, s, col); } { const [p, q, r, s] = box(-1, -1); quad(s, r, q, p, col); } quad(v(t0, -1, y0), v(t0, -1, y1), v(t0, 1, y1), v(t0, 1, y0), col); quad(v(t1, 1, y0), v(t1, 1, y1), v(t1, -1, y1), v(t1, -1, y0), col);
    }
    for (let i = 0; i < n; i++) { const [a, b] = bow(i / n, -0.15), [c, d] = bow((i + 1) / n, -0.15); tri([0, BED + 0.1, 2.6], [c, BED, d], [a, BED, b], 0x655b4c); } tri([0, BED + 0.1, 2.6], [5.4, BED, 0.8], [-5.4, BED, 0.8], 0x655b4c);
    [[1.9, 2.4, 0.42], [-2.4, 2.2, 0.5], [-0.4, 6, 0.36]].forEach(([u, v, s], i) => at(u, BED + 0.06, v, i * 1.9, () => rock(s, 0.72, i + 20, [0x9d9284, 0x7d776f, 0x8f867b][i])));
    ([[-3.6, 3.3, 4.3], [-1.6, 5.3, 5.1], [0.9, 4.2, 4.5], [2.9, 5.3, 3.9], [4.1, 2.8, 3.5]] as P3[]).forEach(([u, v, h], i) => { const tips: P3[] = []; leaves.push({ at: [u, v], tips }); at(u, BED, v, 0, () => aspen(h, i + 3, tips)); });
  });
  ROCKS.forEach(([u, v, s], i) => stand(rocks, 'land', u, v, i * 1.7, () => rock(s, 0.72, i + 1, [0x8f867b, 0x9d9284, 0x7d776f][i % 3])));
  // What throws the shadow is a little smaller and lies hidden inside, so the border of the shadow does not follow single triangles.
  HEAPS.forEach(([x, z, yaw, long, wide, tall], i) => { stand(soft, 'land', x, z, yaw, () => heap(long, wide, tall, i * 3.7 + 1)); stand(snow, 'land', x, z, yaw, () => at(0, -0.05, 0, 0, () => heap(long * 0.92, wide * 0.92, tall * 0.93, i * 3.7 + 1, 11, 3))); });
}
/** How high the earth in it lies. */
const BED = 0.45;
/** Boulders at its foot and beside the fires of the stage. */
const ROCKS: P3[] = ([[6.35, 2.6, 0.6], [6.5, 3.8, 0.4], [-6.4, 3.4, 0.68], [-6.2, 4.7, 0.44], [3.9, 7.2, 0.5], [-8.9, -4.3, 0.42], [-9.2, -2.9, 0.5]] as P3[]).map(([u, v, s]) => [...from_(PLOT, u, v), s]);
/** Where the plough left the snow, at edges and posts: x, z, turn, half its length and width, height. */
const HEAPS: [number, number, number, number, number, number][] = [[23.6, -10.4, 0.5, 1.5, 1.05, 1], [24.4, 11.6, 1.3, 1.35, 0.95, 0.85], [-23.6, 13.9, 0.2, 1.45, 1, 0.95], [25.6, -17.2, 1.2, 1.25, 0.9, 0.8], [-0.7, -26.7, -0.5, 1.3, 0.9, 0.8]];
/** Everything that burns: tongues of flame from crossed sheets, clear at their edges, with a new shape for each picture. */
function fires() {
  const T = 7, R = 5, col: number[] = [], idx: number[] = [], core = [[1, 0.74, 0.3, 0.75], [1, 0.62, 0.17, 1], [1, 0.42, 0.06, 0.92], [1, 0.24, 0.02, 0.6], [0.8, 0.1, 0.01, 0]], wide = [0.8, 1.25, 0.95, 0.5, 0.08];
  // Below them lies a round glow for each fire, seen only at night.
  const G = 14, REACH = [0.62, 1.25, 2.1, 3.3], SHINE = [0.3, 0.2, 0.085, 0], flat = FIRES.length * G * REACH.length;
  for (let f = 0; f < FIRES.length; f++) for (let r = 0; r < REACH.length; r++) for (let j = 0; j < G; j++) { const a = (f * REACH.length + r) * G + j, b = a - j + ((j + 1) % G); col.push(1, 0.36, 0.075, SHINE[r]); if (r < REACH.length - 1) idx.push(a, b + G, a + G, a, b, b + G); }
  for (let q = 0; q < FIRES.length * T * 2; q++) for (let r = 0; r < R; r++) for (let j = 0; j < 3; j++) { const [x, y, z, w] = core[r], a = flat + (q * R + r) * 3 + j; col.push(x, y * (j === 1 ? 1 : 0.5), z * (j === 1 ? 1 : 0.3), j === 1 ? w : 0); if (r < R - 1 && j < 2) idx.push(a, a + 1, a + 4, a, a + 4, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((col.length / 4) * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
  const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -24 })), base = new Float32Array(FIRES.length).fill(TOP);
  const burn = (time: number, night: number) => {
    const p = g.attributes.position.array as Float32Array; let k = 0;
    FIRES.forEach(([x, z], f) => { const wide = night > 0.05 ? 0.94 + 0.07 * Math.sin(time * 7.3 + f * 2) + 0.05 * Math.sin(time * 12.1 + f * 5) : 0; for (const r of REACH) for (let j = 0; j < G; j++) { const a = (j / G) * Math.PI * 2, q = r > 0.7 || !wide ? r * wide : r; p[k++] = x + Math.cos(a) * q; p[k++] = base[f] + 0.012; p[k++] = z + Math.sin(a) * q; } });
    FIRES.forEach(([x, z], f) => { for (let t = 0; t < T; t++) {
      const a = t * 1.047 + f, c = t ? 0.14 + 0.06 * (t % 2) : 0, h = (t ? 0.42 : 0.74) * (0.72 + 0.28 * Math.sin(time * (7 + t) + t * 2.1 + f) + 0.18 * Math.sin(time * 13.7 + t * 5 + f * 3)), w = t ? 0.12 : 0.17;
      for (let e = 0; e < 2; e++) { const cx = Math.cos(a + e * 1.57 + 0.4), cz = Math.sin(a + e * 1.57 + 0.4); for (let r = 0; r < R; r++) {
        const u = r / (R - 1), lean = c * (1 - u * 0.6), mx = x + Math.cos(a) * lean + Math.sin(time * 5.1 + u * 3.4 + t * 1.9 + f) * 0.09 * u, mz = z + Math.sin(a) * lean + Math.cos(time * 4.3 + u * 3 + t * 2.7 + f) * 0.09 * u;
        for (let j = -1; j < 2; j++) { p[k++] = mx + cx * w * wide[r] * j; p[k++] = base[f] + 0.4 + h * u; p[k++] = mz + cz * w * wide[r] * j; }
      } }
    } });
    g.attributes.position.needsUpdate = true;
  };
  return { o, burn, base };
}

// ---- All of it together.

type Land = (x: number, z: number) => number | null;
/** One material: what is there only in winter comes first, so that summer can start drawing after it. */
class Layer {
  cold = new Raw(); all = new Raw(); mesh!: THREE.Mesh; private rest!: Float32Array;
  finish(make: (g: THREE.BufferGeometry) => THREE.Mesh, cleared: boolean) {
    const g = new THREE.BufferGeometry(), a = this.cold, b = this.all, n = a.k + b.k;
    for (const [name, q] of [['position', 'p'], ['normal', 'n'], ['color', 'c']] as const) { const d = new Float32Array(n); d.set(a[q].subarray(0, a.k)); d.set(b[q].subarray(0, b.k), a.k); g.setAttribute(name, new THREE.BufferAttribute(d, 3)); }
    this.mesh = make(g); if (cleared) (this.mesh.material as THREE.Material).userData.frosted = true;
    this.mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -4), 46); this.rest = (this.mesh.geometry.attributes.position.array as Float32Array).slice(); return this.mesh;
  }
  /** Sets everything on the ground. */
  settle(height: (on: On, x: number, z: number) => number) {
    const p = this.mesh.geometry.attributes.position, d = p.array as Float32Array;
    for (const [raw, from] of [[this.cold, 0], [this.all, this.cold.k / 3]] as [Raw, number][]) for (const f of raw.feet) { const h = f.on === 'drape' ? 0 : height(f.on, f.x, f.z); for (let i = (f.from + from) * 3; i < (f.to + from) * 3; i += 3) d[i + 1] = this.rest[i + 1] + (f.on === 'drape' ? height('land', d[i], d[i + 2]) : h); }
    p.needsUpdate = true;
  }
  season(snow: boolean) { this.mesh.geometry.setDrawRange(snow ? 0 : this.cold.k / 3, Infinity); }
}
const TABLES: P2[] = [[-0.6, 13.8], [2.6, 13], [-19.6, 11.6], [-14.6, -11.9]], BENCHES: P3[] = [[2.4, -11.6, Math.PI], [11.6, -11.2, Math.PI], [23, 2.2, Math.PI / 2], [23, -2.4, Math.PI / 2], [-9.4, 11.6, 0]];
class Rink {
  readonly o = new THREE.Group(); away = 0; private snow: boolean | null = null; private sheet = ice(); private ice = this.sheet.o; private scratch: (() => void) | null = this.sheet.scratch; private fire = fires(); private smoke = vapour(4, 'pool'); private leaves: { at: P2; tips: P3[] }[] = [];
  private flat = new Layer(); private paint = new Layer(); private wood = new Layer(); private stone = new Layer(); private glow = new Layer(); private people!: THREE.InstancedMesh; private crowd!: Crowd; private old!: Float32Array; private last = NaN; private height: ((on: On, x: number, z: number) => number) | null = null; private key = ''; /** Only there in summer. */ private green_: Layer[] = [];
  private world: World | null = null; private told: object | null = null;
  constructor() {
    const { flat, paint: p, wood, stone: rocks, glow } = this;
    kerb(flat.all, flat.cold); paving(flat.all, flat.cold); stand(p.cold, 'ice', 0, 0, 0, rails); strings(p.all, glow.all); trailer(p.cold, rocks.cold, glow.cold); stage(wood.all, p.all, glow.all); terrace(rocks.all, rocks.cold, flat.cold, this.leaves);
    stand(wood.cold, 'ice', GATE, -WIDE - 0.18, 0, () => { block(0x5d4230, 3.1, 0.58, 0.09, 0, 2.95, 0, true); }); stand(p.cold, 'ice', GATE, -WIDE - 0.18, 0, () => { for (const e of [-1.36, 1.36]) { block(STEEL, 0.1, 8.3, 0.1, e, -0.85, 0); } }); stand(glow.cold, 'ice', GATE, -WIDE - 0.18, 0, () => { for (const a of [0, Math.PI]) at(0, 0, 0, a, () => letters('ICE RINK', 0.32, 2.79, -0.06)); });
    FIRES.forEach(([x, z, n], f) => { stand(p.all, 'land', x, z, 0, bowl); for (let i = 0; i < n; i++) stand(p.all, 'land', ...seat(f, i), () => chair(OAK, 0x3f2b1f)); });
    TABLES.forEach(([x, z], i) => stand(p.all, 'land', x, z, i, () => cafe(i))); BENCHES.forEach(([x, z, yaw]) => stand(p.all, 'land', x, z, yaw, bench));
    const plain = (what: Made) => (g: THREE.BufferGeometry) => made([g], what); this.o.add(this.ice, flat.finish((g) => { const o = made([g], 'stone'); Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -1.2, polygonOffsetUnits: -18 }); ROUNDED(o.material); o.layers.enable(GRASS); o.castShadow = false; return o; }, true), p.finish(plain('paint'), true), wood.finish(plain('wood'), false), rocks.finish(plain('stone'), false), glow.finish((g) => lights([g], 0xffae5e), true), this.fire.o, this.smoke);
    this.fire.o.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -4), 46); this.fire.o.renderOrder = 2; const a = this.smoke.geometry.attributes.position; this.smoke.geometry.setDrawRange(12, 12); // three puffs for each fire, of the kind that climbs, and a quarter as thick as over a hot tub
    for (let i = 0; i < a.count; i++) { const [x, z] = FIRES[i % 4]; a.setXYZ(i, x, 1, z); }
    this.cast(winter()); this.ice.position.y = ICE;
  }
  private cast(list: Man[]) {
    const c = (this.crowd = new Crowd()); for (const m of list) c.add(m); const n = c.pos.length / 3, g = new THREE.BufferGeometry(); this.old = new Float32Array(n * 3).fill(NaN);
    for (const name of ['position', 'normal']) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.Float32BufferAttribute(c.col, 3)); g.setAttribute('drift', new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(c.idx);
    // One copy, so that it can use the same paint as the cabins of the gondola. Here each point brings its own way since the last picture.
    const m = carried(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide })); ROUNDED(m); m.userData.frosted = true; const o = (this.people = new THREE.InstancedMesh(g, m, 1)); o.setMatrixAt(0, whole.identity()); o.castShadow = o.receiveShadow = true;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -4), 46); o.boundingSphere = g.boundingSphere.clone(); g.boundingBox = new THREE.Box3(new THREE.Vector3(-21, -1, -22), new THREE.Vector3(21, 2, 18)); o.boundingBox = g.boundingBox.clone(); this.o.add(o);
  }
  private settle(height: (on: On, x: number, z: number) => number) {
    this.height = height; for (const l of [this.flat, this.paint, this.wood, this.stone, this.glow, ...this.green_]) l.settle(height); const y = height('ice', 0, 0); this.ice.position.y = y + ICE;
    FIRES.forEach(([x, z], i) => { this.fire.base[i] = height('land', x, z) + TOP + OVER; }); const a = this.smoke.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, this.fire.base[i % 4] + 0.9); a.needsUpdate = true;
    this.last = NaN;
  }
  fit(land: Land) {
    const { x, y, z } = this.o.position, ground = (u: number, v: number) => land(x + u * C - v * S, z + u * S + v * C); let high = -Infinity, deck = -Infinity, key = '';
    for (let i = 0; i < 48; i++) for (const off of [0.36, -3, -7]) { const h = ground(...beside((i / 48) * EDGE.long, off)); if (h === null) return; high = Math.max(high, h - y); if (!(i % 8)) key += h.toFixed(2); }
    for (const [u, v] of [[-5.5, -6.2], [5.5, -6.2], [5.5, 0.8], [-5.5, 0.8], [0, -2.7], [0, -7.3], [0, 7.2]]) { const h = ground(...from_(PLOT, u, v)); if (h === null) return; deck = Math.max(deck, h - y); key += h.toFixed(2); }
    for (const [u, v] of [[-28, 0], [28, 0], [23, -36], [-16, 19]]) if (ground(u, v) === null) return;
    if (key === this.key) return; this.key = key; this.settle((on, u, v) => on === 'ice' ? high : on === 'stage' ? deck : (ground(u, v) ?? y) - y);
  }
  season(snow: boolean) {
    if (snow === this.snow) return; const first = this.snow === null; this.snow = snow; if (first && snow) return;
    for (const l of [this.flat, this.paint, this.wood, this.stone, this.glow]) l.season(snow); this.ice.visible = this.fire.o.visible = this.smoke.visible = this.people.visible = snow; if (!snow && !this.green_.length) this.green(); for (const l of this.green_) l.mesh.visible = !snow;
    if (this.height) this.settle(this.height);
  }
  /** Summer: a lawn where the ice was, chairs on it, a game with small bags, and leaves on the aspens. */
  private green() {
    const grass = new Raw(), things = new Raw(), n = 64, col = [0x6f8f45, 0x789a4c];
    // Mown in stripes across.
    const half = (x: number) => { const u = Math.max(0, Math.abs(x) - LONG + ROUND); return WIDE - ROUND + Math.sqrt(Math.max(0, ROUND * ROUND - u * u)) - (Math.abs(x) >= LONG ? 0.001 : 0); };
    stand(grass, 'ice', 0, 0, 0, () => { for (let i = 0; i < n; i++) { const a = -LONG + (2 * LONG * i) / n, b = a + (2 * LONG) / n; quad([a, LAWN, half(a)], [b, LAWN, half(b)], [b, LAWN, -half(b)], [a, LAWN, -half(a)], col[(i >> 2) % 2]); } });
    stand(grass, 'stage', PLOT.x, PLOT.z, PLOT.yaw, () => {
      for (let i = 0; i < 19; i++) { const [a, b] = bow(i / 19, -0.19), [c, d] = bow((i + 1) / 19, -0.19); tri([0, BED + 0.13, 2.6], [c, BED + 0.03, d], [a, BED + 0.03, b], 0x6b8a45); } tri([0, BED + 0.13, 2.6], [5.4, BED + 0.03, 0.82], [-5.4, BED + 0.03, 0.82], 0x6b8a45);
      this.leaves.forEach(({ at: [x, z], tips }, t) => at(x, BED, z, 0, () => tips.forEach((p, i) => { for (let k = 0; k < 9; k++) {
        const a = hash(i, k, t) * 6.3, r = 0.3 * Math.sqrt(hash(i, k, t + 9)), s = 0.055 + 0.035 * hash(k, i), u = p[0] + Math.cos(a) * r, v = p[1] + (hash(i, k + 3, t) - 0.5) * 0.44, w = p[2] + Math.sin(a) * r, e = hash(k, i, 5) * 6.3, c = Math.cos(e) * s, d = Math.sin(e) * s, f = s * (hash(i, k, 6) - 0.5);
        quad([u, v - s * 1.25, w], [u + c, v + f, w + d], [u, v + s * 1.25, w], [u - c, v - f, w - d], [0x6d9140, 0x86a84e, 0x5c7f38, 0x7a9d48][(i + k) % 4]);
      } })));
    });
    for (const [x, z, yaw] of CHAIRS) stand(things, 'ice', x, z, yaw, () => at(0, LAWN, 0, 0, () => chair(0x9a7350, 0x8a6442)));
    BOARDS.forEach(([x, z, yaw], i) => stand(things, 'ice', x, z, yaw, () => at(0, LAWN - 0.1, 0, 0, () => { at(0, 0.33, 0.2, 0, () => { block([0x2c5d86, 0xb8412f][i], 0.61, 0.05, 1.22, 0, 0, 0, true); turned([[0.08, 0.027], [0, 0.028]], 12, 0x17181a, true); }, 0.19); for (const e of [-0.27, 0.27]) block(0x8a6442, 0.05, 0.42, 0.05, e, 0.2, 0.72); for (let b = 0; b < 3; b++) block([0xb8412f, 0x2c5d86, 0xe0a63a][b], 0.15, 0.04, 0.15, -0.15 + b * 0.17, 0.41 + b * 0.02, -0.12 + b * 0.16); })));
    const mesh = (raw: Raw, what: Made) => { const l = new Layer(); l.all = raw; this.o.add(l.finish((g) => made([g], what), true)); this.green_.push(l); return l.mesh; }; ABOVE(mesh(grass, 'grass').material); mesh(things, 'paint');
  }
  /** What the rest of the game has to know: how high one rolls and stands here, what is in the way, who is there, and which lamps burn. */
  join(world: World) {
    if (!this.height) return; const { x, y, z } = this.o.position, out = (u: number, v: number): P2 => [x + u * C - v * S, z + u * S + v * C], snow = this.snow !== false;
    // The fires, the bulbs and the lamps go into the map of night lights, so that they fall on everything around: stone, snow, faces. A square of the map that is built anew has to hear of them again.
    const tile = world.tile(x, z);
    if (tile?.relief && tile.data !== this.told) {
      const d = tile.data, all = [...(d.floods ?? [])], lamp = ([u, v]: P2, up: number, power: number, reach: number, hue: P3, face = NaN) => { const [a, b] = out(u, v); all.push(a, world.land(a, b) + up, b, power, reach, ...(face === face ? [Math.sin(TURN - face), -Math.cos(TURN - face)] : [0, 0]), ...hue); };
      if (snow) { for (const [u, v] of FIRES) lamp([u, v], 1.05, 15, 7.5, [1, 0.43, 0.14]); lamp(from_(TRAILER, -0.3, -1.05), 1.95, 9, 7, [1, 0.72, 0.42], TRAILER.yaw); lamp(from_(TRAILER, -0.3, -1.5), 2.2, 9, 5, [1, 0.74, 0.45], TRAILER.yaw + Math.PI); lamp([GATE, -WIDE - 0.5], 2.9, 4, 5, [1, 0.72, 0.42]); }
      for (const e of [-1, 1]) { const p = poles(e); for (let i = 1; i < p.length; i++) for (const t of [0.25, 0.75]) { const [u, up, v] = wire(p[i - 1], p[i], t, e); lamp([u, v], up, snow ? 5 : 2, 9, [1, 0.67, 0.34]); } }
      for (const u of [-3, 0, 3]) lamp(from_(STAGE, u, 1), 4.7, snow ? 60 : 22, 9, [1, 0.8, 0.55]);
      d.floods = new Float32Array(all); d.relief = tile.relief; relight(d); this.told = d;
    }
    if (this.world === world) return; this.world = world;
    world.walkways.push((a, b, _ground, feet) => {
      const p = a - x, q = b - z, u = p * C + q * S, v = q * C - p * S; if (Math.abs(u) > 30 || Math.abs(v) > 40) return undefined;
      const h = depth(u, v) > -0.34 ? y + this.ice.position.y + (snow ? 0 : LAWN) : 0; if (h) return feet > h - 1.3 ? h : undefined; const up = laid(u, v); return up ? world.land(a, b) + up : undefined;
    });
    // Nobody goes through a bowl, a chair or a post.
    const bodies: number[] = [], solid = (u: number, v: number, r: number) => bodies.push(...out(u, v), r);
    FIRES.forEach(([u, v, n], f) => { solid(u, v, 0.6); for (let i = 0; i < n; i++) { const [a, b] = seat(f, i); solid(a, b, 0.36); } }); for (const e of [-1, 1]) for (const [u, , v] of poles(e)) solid(u, v, 0.05); for (const [u, v] of TABLES) solid(u, v, 0.4);
    BENCHES.forEach(([u, v, yaw]) => { for (const k of [-0.65, 0, 0.65]) solid(...from_({ x: u, z: v, yaw }, k, 0), 0.22); }); ROCKS.forEach(([u, v, r]) => solid(u, v, r * 0.85)); if (snow) HEAPS.forEach(([u, v, yaw, long, wide]) => { for (const k of [-0.4, 0.4]) solid(...from_({ x: u, z: v, yaw }, k * long, 0), wide * 0.62); });
    const guests = snow ? winterGuests() : summerGuests(), fixed = bodies.length, lately: Dress[] = [], [mx, mz] = out(0, 0); let time = 0;
    for (const g of guests) { const [u, v] = g.at; [g.x, g.z] = out(u, v); g.y = g.lawn ? y + this.ice.position.y + LAWN : world.land(g.x, g.z) + (g.who === 'works' ? 0.32 : laid(u, v) || 0.03) - (g.who === 'sits' ? 0.01 : 0); }
    world.bystanders.push({ x: mx, z: mz, bodies, show: (dt, { crowd, chill }, me) => {
      time += dt; bodies.length = fixed; if (!crowd.cast.length) return;
      guests.forEach((g, i) => {
        const away = Math.hypot(g.x! - me.x, g.z! - me.z); if (away > 110) return;
        if (!g.dress) {
          // Whoever sits leans on no bag, and a child has a large head.
          const child = g.who === 'child', d = (g.dress = unlike(lately, crowd.cast, chill, g.who === 'works' ? ['apron', ...(snow ? ['scarf'] as const : [])] : !snow ? [] : i % 3 ? ['scarf', 'beanie'] : ['scarf'], child)); if (child) { d.size = KID; d.head = 0.26; } if (g.who) d.kit &= ~(bit('pack') | bit('purse') | bit('collar')); lately.unshift(d); g.act = new Act(hash(i, 5)); g.look = 0;
        }
        const doing = g.doing[Math.floor(time / (8 + 5 * hash(i, 6)) + i * 0.4) % g.doing.length], act = g.act!; act.to(doing, hash(i, 9)); act.step(dt, 0);
        // They look at whoever rides by, or else into the fire and at each other.
        const yaw = TURN - g.at[2], t = Math.atan2(Math.sin(yaw - Math.atan2(me.x - g.x!, g.z! - me.z)), Math.cos(yaw - Math.atan2(me.x - g.x!, g.z! - me.z))), to = away < 9 && Math.abs(t) < 1.3 && hash(i, 7) < 0.7 ? t * 0.8 : 0.5 * Math.sin(time * 0.23 + i * 5) * (doing === 'sitText' ? 0.1 : 1);
        g.look! += Math.max(-2.2 * dt, Math.min(2.2 * dt, to - g.look!)); if (away < 8 && g.who !== 'works') bodies.push(g.x!, g.z!, 0.22);
        crowd.put(g.dress, act, g.x!, g.y!, g.z!, yaw, away, g.look!, doing === 'sitTalk' ? bit('cup') : HOLDS[doing] ?? 0, 0, 0, undefined, g.who === 'works' ? 0.45 : 0);
      });
    } });
  }
  move(time: number, night: number) {
    this.scratch?.(); this.scratch = null; if (this.snow !== false && (this.away < 260 || this.last !== this.last)) { this.skate(time); this.fire.burn(time, night); } shine(this.o, night, 1.9);
    (this.ice.material as THREE.MeshStandardMaterial).lightMapIntensity = 2.2 * night; (this.fire.o.material as THREE.MeshBasicMaterial).color.setScalar(1.25 - 0.7 * night); (this.people.material as THREE.MeshStandardMaterial).color.setRGB(1 + 0.35 * night, 1 + 0.2 * night, 1 + 0.1 * night); this.smoke.visible = this.snow !== false && this.away < 160;
  }
  /** Bends every limb and writes down how far each point has come. */
  private skate(time: number) {
    const g = this.people.geometry, { position: P, normal: N, drift: D } = g.attributes, p = P.array as Float32Array, n = N.array as Float32Array, d = D.array as Float32Array, { pos, nor, folk } = this.crowd, was = this.old, jump = !(Math.abs(time - this.last) < 0.3); this.last = time;
    for (const f of folk) {
      const k = pose(f, time, this.ice.position.y);
      for (const [b, from, to_] of f.parts) {
        const e = tmp.multiplyMatrices(whole, bones[b]).elements;
        for (let i = from * 3, q = from * 4; i < to_ * 3; i += 3, q += 4) {
          const x = pos[i], y = pos[i + 1], z = pos[i + 2], u = nor[i], v = nor[i + 1], w = nor[i + 2]; p[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; p[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          n[i] = (e[0] * u + e[4] * v + e[8] * w) / k; n[i + 1] = (e[1] * u + e[5] * v + e[9] * w) / k; n[i + 2] = (e[2] * u + e[6] * v + e[10] * w) / k;
          if (jump) d[q] = d[q + 1] = d[q + 2] = 0; else { const a = p[i] - was[i], c = p[i + 2] - was[i + 2]; d[q] = a * C - c * S; d[q + 1] = p[i + 1] - was[i + 1]; d[q + 2] = a * S + c * C; }
          was[i] = p[i]; was[i + 1] = p[i + 1]; was[i + 2] = p[i + 2];
        }
      }
    }
    for (const a of [P, N, D] as THREE.BufferAttribute[]) a.needsUpdate = true;
  }
}
/** Sunlight goes by the drawn normals of heaps and people, not by each of their few faces: see SHEET in src/scene/light.ts. */
const ROUNDED = (m: THREE.Material | THREE.Material[]) => { const one = m as THREE.Material; one.defines = { ...one.defines, SHEET: '' }; };
/** The game lays a level sheet under a stadium, and pulls it towards the camera. Ice and lawn lie two or three centimetres above it and are pulled more, or it would come through from afar. */
const ABOVE = (m: THREE.Material | THREE.Material[]) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -3.5, polygonOffsetUnits: -60 });
/** The layer of the camera that draws the map for the blades of grass (FLOOR in src/scene/turf.ts): where the paving lies none grow. */
const GRASS = 5;

const turnedRect = (x: number, z: number, yaw: number, w: number, d: number, v = 0): P2[] => ([[-w / 2, v - d / 2], [w / 2, v - d / 2], [w / 2, v + d / 2], [-w / 2, v + d / 2]] as P2[]).map(([a, b]) => [x + a * Math.cos(yaw) + b * Math.sin(yaw), z - a * Math.sin(yaw) + b * Math.cos(yaw)]);
const ARC = Array.from({ length: 13 }, (_, i) => i / 12), fence = ROUTE.filter((s, i) => i === 0 || i === ROUTE.length - 1 || EDGE.at(s)[4] > 0 || EDGE.at(s + 0.01)[4] > 0);

export default [{
  name: 'Steamboat Square ice rink', lat: 40.45726, lon: -106.804378, look: LOOK,
  // The square is level there. The open height data loses more than two metres along the ice, so the ground is evened out.
  stadium: { outline: fence.map((s) => beside(s, 0.4)), floor: [LONG - 2.5, WIDE - 2.5] },
  // The building of the map in the place of the stage.
  spots: [[18.3, -21.5, 8]],
  body: [[...fence.map((s) => beside(s, 0.34)), ...[...fence].reverse().map((s) => beside(s, 0))], turnedRect(TRAILER.x, TRAILER.z, TRAILER.yaw, 4.9, 2.1),
    // Platform and steps, and the wall of the terrace.
    ([[-5.5, -6.2], [-3.7, -6.2], [-3.7, -7.34], [3.7, -7.34], [3.7, -6.2], [5.5, -6.2], [5.5, 0.8], [-5.5, 0.8]] as P2[]).map(([u, v]) => from_(PLOT, u, v)), [...ARC.map((t) => bow(t, 0.2)), ...[...ARC].reverse().map((t) => bow(t, -0.2))].map(([u, v]) => from_(PLOT, u, v))],
  build() { const r = new Rink(); r.o.userData.rink = r; return r.o; },
  fit(o, land) { (o.userData.rink as Rink).fit(land); },
  visit(o, _time, _night, x, z, world) { const r = o.userData.rink as Rink; r.away = Math.hypot(x, z); r.season(!!world.region.snow); r.join(world); return false; },
  move(o, time, night) { (o.userData.rink as Rink).move(time, night); },
}] satisfies Landmark[];
