import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { hash } from '../../../src/landmarks/outdoors';
import { made, type Made, type P2, type P3 } from '../../../src/landmarks/kit';
import { carried } from '../../../src/scene/many';
import { Cards, leafPicture, SPRAY, TWIGS } from '../../../src/scene/trees';

// The old ranch barn with the red roof, alone in its field between the town and the ski area.
// Roofs, ridges, eaves, the pointed hood over the hay door, the old fence in the north-west and the trees are measured in the
// laser scan of the USGS (CO_CONMGaps_D24, tile 13TCE4580, 28 September 2025), the colours of the roofs come from the USGS aerial.
// Doors, windows, boards, the corral in front and the rake are an estimate.
// -z looks at the hay gable (bearing 250), +x is the shady side (340), -x the sunny side with the low addition of 1950.

const LOOK = 250, TURN = (LOOK * Math.PI) / 180, C = Math.cos(TURN), S = Math.sin(TURN);
/** From metres east and south of the middle of the barn on OpenStreetMap to the frame of the model. */
const w = (e: number, s: number): P2 => { const a = e - 2.575, b = s + 1.842; return [a * C + b * S, -a * S + b * C]; };
type RGB = [number, number, number];
const paint = new Map<number, RGB>(), rgb = (c: number): RGB => { let v = paint.get(c); if (!v) paint.set(c, (v = new THREE.Color(c).toArray() as RGB)); return v; };
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], dim = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
const SNOW = rgb(0xe9eff6), DARK = rgb(0x120f0d), DAMP = rgb(0x4a4238), IRON = rgb(0x5b3b2b), POLE = rgb(0x857a6b);
const SILVER = [0x949593, 0x82827f, 0xa5a5a2, 0x757572, 0x8c8984, 0x9d9a93].map(rgb), BROWN = [0x5f5145, 0x4e4136, 0x6a5b4d, 0x43382f].map(rgb), HAY = [0x9a8a60, 0x8c7d52, 0xa5956c].map(rgb);
const RED = [0x963f31, 0xa14c3c, 0x8a382b, 0xad6553, 0x7f3227, 0x9b4637].map(rgb), RUST = rgb(0x5c3320), CHALK = rgb(0xb58474);

// ---- Shapes, written straight into one list for each material.

/** What a piece stands on: one of the three buildings, the ground below its foot, or the ground below each of its points. 'spot' is like 'land', but it asks the map itself instead of the grid of two metres. */
type On = 'barn' | 'shed' | 'land' | 'spot' | 'drape' | 'trace';
class Raw {
  p: Float32Array; n: Float32Array; c: Float32Array; t: Float32Array | null; k = 0; feet: { from: number; to: number; on: On; x: number; z: number }[] = [];
  /** size: about how many numbers will come. pictured: every corner also gets a place in the picture of the boards. */
  constructor(size = 6000, pictured = false) { this.p = new Float32Array(size); this.n = new Float32Array(size); this.c = new Float32Array(size); this.t = pictured ? new Float32Array((size / 3) * 2) : null; }
  grow() { for (const q of ['p', 'n', 'c', 't'] as const) { const a = this[q]; if (!a) continue; const b = new Float32Array(a.length * 2); b.set(a); this[q] = b; } }
}
/** The picture shows eight boards side by side, each WIDE metres, LONG metres high. */
const LONG = 5, WIDE = 0.25;
/** The places of the next four corners in it, if they have been chosen by hand, and how many pieces have got a board of their own so far. */
let pic: number[] | null = null, piece = 0;
/** The places of four corners when the grain runs from a to b, or else from b to c. Every piece gets another board, a wide one gets several. */
function grain(a: P3, b: P3, c: P3, ab: boolean): number[] {
  const one = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), two = Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]), over = ab ? two : one, k = ++piece, n = over > 0.12 ? Math.max(1, Math.round(over / WIDE)) : (over / WIDE) * 0.8;
  const u = ((k * 5) % 8 + (n < 1 ? 0.12 : 0)) / 8, U = u + n / 8, v = (k * 0.377) % 1, V = v + (ab ? one : two) / LONG; return ab ? [u, v, u, V, U, V, U, v] : [u, v, U, v, U, V, u, V];
}
/** Three axes and a place: where the next shapes go. */
let M = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], to = new Raw();
function put(a: P3, b: P3, c: RGB, s = 0, h = 0) {
  if (to.k + 3 > to.p.length) to.grow(); const { p, n, c: d, k } = to; if (to.t) { const i = (k / 3) * 2; to.t[i] = s; to.t[i + 1] = h; } const m = M, [x, y, z] = a, [u, v, t] = b;
  p[k] = m[0] * x + m[3] * y + m[6] * z + m[9]; p[k + 1] = m[1] * x + m[4] * y + m[7] * z + m[10]; p[k + 2] = m[2] * x + m[5] * y + m[8] * z + m[11];
  n[k] = m[0] * u + m[3] * v + m[6] * t; n[k + 1] = m[1] * u + m[4] * v + m[7] * t; n[k + 2] = m[2] * u + m[5] * v + m[8] * t; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; to.k = k + 3;
}
/** Draws with the origin moved, turned about the upright axis, then tilted (x) and rolled (z). */
function at(x: number, y: number, z: number, yaw: number, draw: () => void, tilt = 0, roll = 0) {
  const o = M, m = [0, 0, 0, 0, 0, 0, 0, 0, 0, o[9], o[10], o[11]], cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(tilt), sx = Math.sin(tilt), cz = Math.cos(roll), sz = Math.sin(roll);
  const add = (k: number, a: number, b: number, c: number) => { for (let i = 0; i < 3; i++) m[k + i] += o[i] * a + o[3 + i] * b + o[6 + i] * c; };
  add(0, cy * cz + sy * sx * sz, cx * sz, cy * sx * sz - sy * cz); add(3, sy * sx * cz - cy * sz, cx * cz, sy * sz + cy * sx * cz); add(6, sy * cx, -sx, cy * cx); add(9, x, y, z); M = m; draw(); M = o;
}
/** The same for something that finds its own height later. */
function stand(raw: Raw, on: On, x: number, z: number, yaw: number, draw: () => void) { const old = to, from = raw.k / 3; to = raw; at(x, 0, z, yaw, draw); raw.feet.push({ from, to: raw.k / 3, on, x, z }); to = old; }
/** Four corners, counterclockwise from outside, with one colour or one for each corner. On wood the grain runs along the longer side. */
function quad(a: P3, b: P3, c: P3, d: P3, ca: RGB, cb = ca, cc = ca, cd = ca) {
  const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1, n: P3 = [x / l, y / l, z / l];
  if (!to.t) { put(a, n, ca); put(b, n, cb); put(c, n, cc); put(a, n, ca); put(c, n, cc); put(d, n, cd); return; }
  const q = pic ?? grain(a, b, c, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])); pic = null;
  put(a, n, ca, q[0], q[1]); put(b, n, cb, q[2], q[3]); put(c, n, cc, q[4], q[5]); put(a, n, ca, q[0], q[1]); put(c, n, cc, q[4], q[5]); put(d, n, cd, q[6], q[7]);
}
/** Three corners. */
function tri(a: P3, b: P3, c: P3, k: RGB) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1, n: P3 = [x / l, y / l, z / l]; put(a, n, k); put(b, n, k); put(c, n, k); }
/** The lower side of something, with boards from b to c. The winter whitens whatever looks up, so this has to look down. */
const below = (a: P3, b: P3, c: P3, d: P3, k: RGB) => { if ((c[2] - a[2]) * (d[0] - b[0]) - (c[0] - a[0]) * (d[2] - b[2]) > 0) { pic = grain(d, c, b, false); quad(d, c, b, a, k); } else { pic = grain(a, b, c, false); quad(a, b, c, d, k); } };
/** A box around a point. */
function block(c: RGB, wide: number, tall: number, deep: number, x: number, y: number, z: number, under = true) {
  const a = x - wide / 2, b = x + wide / 2, e = y - tall / 2, f = y + tall / 2, g = z - deep / 2, i = z + deep / 2;
  quad([a, f, i], [b, f, i], [b, f, g], [a, f, g], c); quad([a, e, i], [b, e, i], [b, f, i], [a, f, i], c); quad([b, e, g], [a, e, g], [a, f, g], [b, f, g], c); quad([b, e, i], [b, e, g], [b, f, g], [b, f, i], c); quad([a, e, g], [a, e, i], [a, f, i], [a, f, g], c); if (under) quad([a, e, g], [b, e, g], [b, e, i], [a, e, i], c);
}
/** A plank between two points on a wall that looks towards -z. */
const plank = (c: RGB, x0: number, y0: number, x1: number, y1: number, wide: number, thick: number, z: number) => at((x0 + x1) / 2, (y0 + y1) / 2, z, 0, () => block(c, Math.hypot(x1 - x0, y1 - y0), wide, thick, 0, 0, 0), 0, Math.atan2(y1 - y0, x1 - x0));
/** A round bar along a line, with a radius for each point of it. cap: closed at both ends, or only at the far one. A last radius of 0 is a point. */
function tube(path: P3[], r: number | number[], sides: number, c: RGB, cap: boolean | 'end' = false) {
  const n = path.length, rings: P3[][][] = [], w0 = (++piece % 8) / 8, turn = Math.max(0.6, Math.round((6.2832 * (typeof r === 'number' ? r : r[0])) / WIDE)) / 8; let u: P3 = [0, 0, 0], run = (piece * 0.377) % 1;
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)]; let x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    if (!i) u = Math.abs(y) < 0.9 ? [0, 1, 0] : [1, 0, 0]; const d = u[0] * x + u[1] * y + u[2] * z; u = [u[0] - d * x, u[1] - d * y, u[2] - d * z]; const m = Math.hypot(...u); u = [u[0] / m, u[1] / m, u[2] / m];
    const v: P3 = [y * u[2] - z * u[1], z * u[0] - x * u[2], x * u[1] - y * u[0]], q = typeof r === 'number' ? r : r[i], ring: P3[][] = [];
    for (let j = 0; j < sides; j++) { const e = (j / sides) * Math.PI * 2, s = Math.sin(e), k = Math.cos(e), o: P3 = [k * u[0] + s * v[0], k * u[1] + s * v[1], k * u[2] + s * v[2]]; ring.push([[path[i][0] + o[0] * q, path[i][1] + o[1] * q, path[i][2] + o[2] * q], o]); } rings.push(ring);
  }
  for (let i = 1; i < n; i++) {
    const v = run; run += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2]) / LONG;
    for (let j = 0; j < sides; j++) { const k = (j + 1) % sides, [a, e] = rings[i - 1][j], [b, f] = rings[i - 1][k], [d, g] = rings[i][k], [q, h] = rings[i][j], s = w0 + (j / sides) * turn, t = w0 + ((j + 1) / sides) * turn; put(a, e, c, s, v); put(b, f, c, t, v); put(d, g, c, t, run); if (i === n - 1 && typeof r !== 'number' && !r[i]) continue; put(a, e, c, s, v); put(d, g, c, t, run); put(q, h, c, s, run); }
  }
  if (cap) for (const [ring, k] of (cap === 'end' ? [[rings[n - 1], 0]] : [[rings[0], 1], [rings[n - 1], 0]]) as [P3[][], number][]) for (let j = 1; j < sides - 1; j++) tri(ring[0][0], ring[j + k][0], ring[j + 1 - k][0], c);
}
/** A turned body: pairs of radius and height from the bottom up. */
function turned(line: P2[], n: number, c: RGB) {
  for (let i = 1; i < line.length; i++) for (let j = 0; j < n; j++) { const a = (j / n) * 6.2832, b = ((j + 1) / n) * 6.2832, [r, y] = line[i - 1], [q, v] = line[i]; quad([r * Math.cos(b), y, r * Math.sin(b)], [r * Math.cos(a), y, r * Math.sin(a)], [q * Math.cos(a), v, q * Math.sin(a)], [q * Math.cos(b), v, q * Math.sin(b)], c); }
}
/** A skin over rows of points, shaded after its real slope. Its middle looks up. loop: the last row is the first one again. */
function skin(p: P3[][], c: (i: number, j: number) => RGB, loop = false) {
  const n = p.length, m = p[0].length, no: P3[][] = p.map((row, i) => row.map((_, j) => { const a = p[i === n - 1 ? (loop ? 1 : i) : i + 1][j], b = p[i ? i - 1 : loop ? n - 2 : 0][j], d = p[i][Math.min(m - 1, j + 1)], e = p[i][Math.max(0, j - 1)], ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = d[0] - e[0], vy = d[1] - e[1], vz = d[2] - e[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); return l > 1e-9 ? [x / l, y / l, z / l] : [0, 0, 0]; }));
  const flip = no[n >> 1][m >> 1][1] < 0; if (flip) for (const row of no) for (const q of row) { q[0] = -q[0]; q[1] = -q[1]; q[2] = -q[2]; } for (const row of no) for (const q of row) if (!q[0] && !q[1] && !q[2]) q[1] = 1;
  const v = (i: number, j: number) => put(p[i][j], no[i][j], c(i, j));
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) if (flip) { v(i, j); v(i, j + 1); v(i + 1, j + 1); v(i, j); v(i + 1, j + 1); v(i + 1, j); } else { v(i, j); v(i + 1, j + 1); v(i, j + 1); v(i, j); v(i + 1, j); v(i + 1, j + 1); }
}

// ---- The roofs, as measured.

/** The ridge falls twenty centimetres towards the east and hangs a little in the middle. */
const ridge = (z: number) => 8.1 - 0.021 * (z + 5.15) - 0.06 * Math.sin(Math.PI * clamp((z + 5.15) / 10.3));
/** How far the roof has come down x metres from the ridge: a gambrel, then the low addition on the sunny side. */
const drop = (x: number) => x >= 0 ? (x < 2.45 ? 0.59 * x : 1.445 + (x - 2.45) * 1.125) : x > -2.5 ? -0.645 * x : x > -5 ? 1.61 - (x + 2.5) * 1.11 : 4.4 - (x + 5) * 0.2;
const roof = (x: number, z: number) => ridge(z) - drop(x);
/** The hood over the hay door: both upper slopes run out to a point. */
const HOOD = -6.55, GABLE = -5.15, reach = (z: number) => clamp((z - HOOD) / (GABLE - HOOD));
const SHED = { x0: -24.45, x1: -18.05, z0: 5.15, z1: 15.75 }, shedTop = (x: number, z: number) => 3.52 + (x + 18.05) * 0.156 - 0.05 * Math.sin((Math.PI * (z - 5.15)) / 10.6);

// ---- Walls of old boards.

/** A tuft of high summer grass, a metre wide and nearly as high: bent blades, thicker at the foot, and dry stalks with their seeds above them. */
let meadow_: THREE.CanvasTexture | null = null;
function meadow() {
  if (meadow_) return meadow_; const W = 512, H = 384, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!; c.width = W; c.height = H;
  const blade = (x: number, h: number, wide: number, lean: number, ink: string) => { const f = H + 14 - 50 * hash(Math.round(x * 7), 90) - 26 * (Math.abs(x - W / 2) / (W / 2)) ** 2, y = f - h, u = x + lean; g.fillStyle = ink; g.beginPath(); g.moveTo(x, f); g.quadraticCurveTo(x - wide * 1.4, f - h * 0.45, u, y); g.quadraticCurveTo(x + wide * 1.6, f - h * 0.4, x, f); g.fill(); return [u, y]; };
  const green = ['#6f7f3b', '#8a9147', '#7b8a44', '#a39a58', '#5f7134', '#98984f'], straw_ = ['#c9b57c', '#bba268', '#d3c08c'];
  for (let i = 0; i < 46; i++) { const x = 40 + 432 * hash(i, 81), [u, y] = blade(x, (190 + 130 * hash(i, 82)) * (1 - 0.45 * (Math.abs(x - W / 2) / (W / 2)) ** 2), 1.9, (hash(i, 83) - 0.5) * 80, straw_[i % 3]); g.beginPath(); g.ellipse(u, y + 16, 3.4, 20, (hash(i, 84) - 0.5) * 0.5, 0, 7); g.fill(); }
  for (let i = 0; i < 230; i++) { const x = 16 + 480 * hash(i, 85), rim = 1 - 0.72 * (Math.abs(x - W / 2) / (W / 2)) ** 2.2; blade(x, (70 + 230 * hash(i, 86) ** 1.3) * rim, 2.6 + 3 * hash(i, 87), (hash(i, 88) - 0.5) * 90 * rim, green[Math.floor(hash(i, 89) * 6)]); }
  // What is empty gets the colour of the grass, so that no dark rim appears from afar.
  const d = g.getImageData(0, 0, W, H), p = d.data; for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 8) { p[i] = 128; p[i + 1] = 136; p[i + 2] = 72; p[i + 3] = 0; } else p[i + 3] = Math.min(255, p[i + 3] * 1.6); g.putImageData(d, 0, 0);
  const map = (meadow_ = new THREE.CanvasTexture(c)); map.colorSpace = THREE.SRGBColorSpace; map.premultiplyAlpha = false; map.anisotropy = 4; return map;
}
let timber_: THREE.CanvasTexture | null = null;
/** Eight old boards: fibres that wander a little, dark checks, knots, and nails with a tear of rust below. Drawn once. */
function timber() {
  if (timber_) return timber_; const W = 512, H = 1024, h = 128, sheet = (h: number) => { const c = document.createElement('canvas'); c.width = W; c.height = h; return [c, c.getContext('2d')!] as const; }, [c, g] = sheet(H), [low, s] = sheet(h), d = s.createImageData(W, h), px = new Uint32Array(d.data.buffer);
  const F = Float32Array.from({ length: 1024 }, (_, i) => hash(i, 5, 3)), n = (x: number) => { const i = Math.floor(x), f = x - i; return F[i & 1023] * (1 - f) + F[(i + 1) & 1023] * f; };
  // The fibres on a low sheet that is drawn out eight times along the grain.
  for (let y = 0; y < h; y++) for (let b = 0; b < 8; b++) {
    const a = (y / h) * 6.2832, bend = 2.6 * Math.sin(a * (1 + (b % 2)) + b * 1.9) + 1.1 * Math.sin(a * (3 + (b % 3)) + b) + b * 117, slow = 3 * Math.sin(a * 2 + b) + 500;
    for (let x = 0; x < 64; x++) { const q = x + bend, fine = n(q * 0.93), rim = Math.min(x, 63 - x), v = 255 * (0.52 + 0.32 * fine + 0.22 * n(q * 0.21 + 300) + 0.16 * n(q * 0.07 + slow)) * (fine < 0.1 ? 0.66 : 1) * (rim < 1 ? 0.5 : rim < 3 ? 0.84 : 1); px[y * W + b * 64 + x] = 0xff000000 | (Math.min(255, v * 0.955) << 16) | (Math.min(255, v * 0.98) << 8) | Math.min(255, v); }
  }
  s.putImageData(d, 0, 0); g.drawImage(low, 0, 0, W, H);
  for (const [i, b] of [0, 2, 3, 5, 5, 6].entries()) { const x = b * 64 + 15 + 34 * hash(i, 41), y = 30 + 960 * hash(i, 42), r = 1.8 + 3.6 * hash(i, 43) ** 1.5; for (const [k, a] of [[2.4, 0.13], [1.6, 0.24], [1, 0.62]]) { g.fillStyle = `rgba(44,31,23,${a})`; g.beginPath(); g.ellipse(x, y, r * k, r * k * (1.25 + 0.3 * k), 0, 0, 7); g.fill(); } }
  for (let i = 0; i < 26; i++) { let x = (i % 8) * 64 + 8 + 48 * hash(i, 44), y = 1000 * hash(i, 45); g.strokeStyle = `rgba(24,18,14,${0.35 + 0.4 * hash(i, 46)})`; g.lineWidth = 0.8 + hash(i, 47); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (hash(i, k, 48) - 0.5) * 2.4; y += 16 + 34 * hash(i, k, 49); g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 24; i++) for (const e of [13, 50]) { const x = (i % 8) * 64 + e + 4 * hash(i, e, 50), y = 80 + Math.floor(i / 8) * 340 + 40 * hash(i, 51); g.fillStyle = 'rgba(28,19,14,.9)'; g.fillRect(x, y, 2.4, 2.4); g.fillStyle = 'rgba(70,40,24,.2)'; g.fillRect(x, y, 2.2, 16 + 40 * hash(i, e, 52)); }
  const map = (timber_ = new THREE.CanvasTexture(c)); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8; return map;
}

/** Dice for one board. One function for all of them is much quicker than a new one each time. */
let die = 0; const dice = (k: number) => hash(die, k, 7);
interface Hole { s: number; y: number; wide: number; tall: number }
interface Wall { seed: number; board: number; warm: number; holes?: Hole[]; kinks?: number[]; foot?: number }
/** Upright boards from a to b. The outside is on the left hand of someone who walks backwards from a to b: n = (dz, -dx). top: height of the roof s metres from a. */
function boards([ax, az]: P2, [bx, bz]: P2, top: (s: number) => number, o: Wall) {
  const long = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / long, dz = (bz - az) / long, foot = o.foot ?? -0.9, holes = o.holes ?? [], p = (s: number, y: number, out: number): P3 => [ax + dx * s + dz * out, y, az + dz * s - dx * out];
  const cuts = [0, long, ...(o.kinks ?? []), ...holes.flatMap((h) => [h.s - h.wide / 2, h.s + h.wide / 2])].filter((s) => s >= 0 && s <= long).sort((a, b) => a - b); let id = 0;
  for (let q = 1; q < cuts.length; q++) {
    const from = cuts[q - 1], l = cuts[q] - from; if (l < 0.02) continue; const n = Math.max(1, Math.round(l / o.board));
    for (let i = 0; i < n; i++) {
      die = o.seed * 31 + id; const j = id++, r = dice, edge = (e: number) => from + (l * (e + (e > 0 && e < n ? (hash(o.seed * 31 + j + e - i, 1, 7) - 0.5) * 0.4 : 0))) / n, s0 = edge(i), s1 = edge(i + 1), mid = (s0 + s1) / 2, gap = 0.004 + 0.016 * r(2) ** 2, a = 0.012 + 0.022 * r(3), b = a + (r(4) - 0.5) * 0.02;
      const K = Math.floor(r(11) * 8), over = r(12), [U0, U1] = r(13) < 0.5 ? [(K + 0.01) / 8, (K + 0.99) / 8] : [(K + 0.99) / 8, (K + 0.01) / 8], V = (y: number) => y / LONG + over, grey = SILVER[Math.floor(r(6) * 6)], old = r(5) < o.warm ? mix(BROWN[Math.floor(r(6) * 4)], grey, 0.45 - 0.45 * o.warm) : grey, base = dim(old, 0.8 + 0.36 * r(8)), spans: [number, number, number, number][] = []; let low = foot;
      for (const h of [...holes].filter((h) => Math.abs(h.s - mid) < h.wide / 2).sort((u, v) => u.y - v.y)) { if (h.y > low + 0.02) spans.push([low, low, h.y, h.y]); low = h.y + h.tall; }
      spans.push([low, low, top(s0), top(s1)]);
      for (const [y0, , y1, y2] of spans) {
        if (Math.max(y1, y2) - y0 < 0.03) continue; quad(p(s1, y0, -0.012), p(s0, y0, -0.012), p(s0, y1, -0.012), p(s1, y2, -0.012), DARK);
        // Wet and dark at the foot, silver where the sun gets at it, brown where the roof keeps it dry.
        const m0 = Math.min(y1, y2), ys = [y0, clamp(0.42 + 0.3 * r(9), y0, m0), Math.max(y0, m0 - 0.45 - 0.5 * r(10))], tone = (y: number, t: number) => mix(mix(base, DAMP, 0.75 * (1 - soft((y + 0.1) / 0.7))), BROWN[j % 4], 0.62 * soft(1 - (t - y) / 0.75));
        if (ys[2] < ys[1]) ys.length = 2;
        const u0 = s0 + gap, u1 = s1 - gap, step = (y: number, i: number) => i === ys.length ? [y1, y2] : [y, y];
        for (let i = 0; i < ys.length; i++) { const [c0, c1] = step(ys[i], i), [d0, d1] = step(ys[i + 1], i + 1); if (Math.max(d0 - c0, d1 - c1) < 0.01) continue; pic = [U1, V(c1), U0, V(c0), U0, V(d0), U1, V(d1)]; quad(p(u1, c1, b), p(u0, c0, a), p(u0, d0, a), p(u1, d1, b), tone(c1, y2), tone(c0, y1), tone(d0, y1), tone(d1, y2)); }
      }
    }
  }
}
/** Draws on one side of a building as if that side looked towards -z. */
const FRONT = 0, SHADE = -Math.PI / 2, BACK = Math.PI, SUN = Math.PI / 2;
/** The glass of all windows. */
let glazing = new Raw(3000);
/** A small square window with four old panes, seen from outside. x to the left. */
function pane(x: number, y: number, z: number, side: number, deep: number, wide = 0.66, tall = 0.66, trim = SILVER[2]) {
  at(x, y, z, side, () => {
    // No pane lies quite flat, each is dusty in its own way, and two are gone (all their corners lie in one place).
    const wood = to; to = glazing; for (let i = 0; i < 4; i++) { const h = (k: number) => hash(glazing.k, i, k); if (glazing.k === 594 || glazing.k === 1044) { glazing.k += 18; continue; } const X = ((i % 2) - 0.5) * wide * 0.5, Y = i < 2 ? 0 : tall / 2, a = X - wide / 4, b = X + wide / 4, n: P3 = [(h(2) - 0.5) * 0.07, (h(3) - 0.5) * 0.09, -0.996], d = 0.1 + 0.2 * h(4), q = (k: number): RGB => [d * k, d * k * 1.02, d * k * 0.98]; put([b, Y, 0.05], n, q(0.62)); put([a, Y, 0.05], n, q(0.7)); put([a, Y + tall / 2, 0.05], n, q(1.15)); put([b, Y, 0.05], n, q(0.62)); put([a, Y + tall / 2, 0.05], n, q(1.15)); put([b, Y + tall / 2, 0.05], n, q(1)); } to = wood;
    const flat = (c: RGB, x0: number, x1: number, y0: number, y1: number, d: number) => quad([x1, y0, d], [x0, y0, d], [x0, y1, d], [x1, y1, d], c), h = wide / 2, o = -0.03 - deep / 2; flat(trim, -0.016, 0.016, 0, tall, 0.03); flat(trim, -h, h, tall / 2 - 0.016, tall / 2 + 0.016, 0.029);
    for (const e of [-1, 1]) { const c = dim(trim, 0.9 + 0.12 * e), a = e > 0 ? h : -h - 0.09; flat(c, a, a + 0.09, -0.06, tall + 0.06, o); quad([e * h, 0, e > 0 ? 0.06 : o], [e * h, 0, e > 0 ? o : 0.06], [e * h, tall, e > 0 ? o : 0.06], [e * h, tall, e > 0 ? 0.06 : o], dim(c, 0.7)); quad([e * (h + 0.09), 0, e > 0 ? o : 0.02], [e * (h + 0.09), 0, e > 0 ? 0.02 : o], [e * (h + 0.09), tall, e > 0 ? 0.02 : o], [e * (h + 0.09), tall, e > 0 ? o : 0.02], c); } block(trim, wide + 0.26, 0.09, deep + 0.03, 0, tall + 0.05, -0.04); block(dim(trim, 0.85), wide + 0.26, 0.06, deep + 0.08, 0, -0.03, -0.06, false);
  });
}
/** A door of boards with a frame and a brace, hanging in front of the wall. */
function leaf(x: number, y: number, z: number, side: number, wide: number, tall: number, brace: 'x' | 'z', seed: number) {
  at(x, y, z, side, () => {
    const n = Math.round(wide / 0.2), c = SILVER[seed % 6], f = dim(SILVER[2], 1.12);
    for (let i = 0; i < n; i++) { const a = -wide / 2 + (wide * i) / n, b = a + wide / n - 0.008, t = dim(hash(seed, i) < 0.45 ? BROWN[i % 4] : c, 0.62 + 0.3 * hash(seed, i, 3)), o = -0.04 - 0.01 * hash(seed, i, 5); quad([b, 0, o], [a, 0, o], [a, tall, o], [b, tall, o], mix(t, DAMP, 0.5), mix(t, DAMP, 0.5), t, t); }
    quad([wide / 2, 0, -0.02], [-wide / 2, 0, -0.02], [-wide / 2, tall, -0.02], [wide / 2, tall, -0.02], DARK); quad([-wide / 2, 0, 0], [wide / 2, 0, 0], [wide / 2, tall, 0], [-wide / 2, tall, 0], DARK);
    for (const e of [-1, 1]) block(f, 0.15, tall, 0.045, e * (wide / 2 - 0.075), tall / 2, -0.07); for (const v of [0.09, tall - 0.09, ...(brace === 'x' ? [] : [tall / 2])]) block(dim(f, 0.95), wide - 0.3, 0.15, 0.045, 0, v, -0.07);
    const a = wide / 2 - 0.16, b = 0.17, t = tall - 0.17; if (brace === 'x') { plank(f, -a, b, a, t, 0.13, 0.03, -0.075); plank(dim(f, 0.9), -a, t, a, b, 0.13, 0.03, -0.065); } else { plank(f, -a, b, a, tall / 2 - 0.08, 0.12, 0.03, -0.07); plank(f, -a, tall / 2 + 0.08, a, t, 0.12, 0.03, -0.07); }
  });
}

/** Ribbed metal from z0 to z1. p: a point t of the way down, cut: how far down it goes there, out: where its outside looks. */
function sheet(z0: number, z1: number, rows: number[], p: (z: number, t: number) => P3, out: P3, seed: number, tones: RGB[], rust: number, cut: (z: number) => number = () => 1, rib = 0.46) {
  const n = Math.round((z1 - z0) / rib), d = (z1 - z0) / n, lift = [0, 0, 0.034], v = (z: number, t: number, h: number, seam: number): P3 => { const q = p(z, t * cut(z)), k = h + seam; return [q[0] + out[0] * k, q[1] + out[1] * k, q[2] + out[2] * k]; };
  const test = p((z0 + z1) / 2, 0), e = p((z0 + z1) / 2, 1), turnedOver = (e[1] - test[1]) * out[0] - (e[0] - test[0]) * out[1] < 0;
  for (let i = 0; i < n; i++) {
    const strip = Math.floor(i / 2), h = (k: number) => hash(seed * 17 + strip, k, 3), a = dim(tones[Math.floor(h(1) * tones.length)], 0.9 + 0.24 * h(4)), old = rust * (h(2) < 0.3 ? 1.5 : 0.3 + 0.55 * h(3)), pale = rust * 0.75 * soft((h(5) - 0.45) / 0.5), start = 0.35 + 0.45 * h(6), zs = [0, 0.8, 0.9, 1].map((t) => z0 + (i + t) * d), hs = [...lift, 0];
    // The sheets overlap half way down. Rust starts at the laps and at the lower edge, and runs down from them.
    const c = (r: number, k: number) => { const t = rows[r], lap = Math.exp(-(((t - 0.52) / 0.1) ** 2)) * (t >= 0.5 ? 1 : 0.4), low = soft((t - 0.72) / 0.28); return dim(mix(mix(a, CHALK, pale * (1 - 0.6 * low)), RUST, clamp(old * (0.16 + 0.85 * lap + 0.8 * low + (h(7) < 0.35 && t > start ? 0.45 : 0)) * (0.6 + 0.8 * hash(i, r, seed)), 0, 0.94)), (k === 2 ? 1.1 : 0.95) * (r === 2 ? 0.74 : 1)); };
    for (let k = 0; k < 3; k++) for (let r = 1; r < rows.length; r++) {
      const s = r <= 2 ? 0.008 : 0, A = v(zs[k], rows[r - 1], hs[k], s), B = v(zs[k], rows[r], hs[k], s), D = v(zs[k + 1], rows[r], hs[k + 1], s), E = v(zs[k + 1], rows[r - 1], hs[k + 1], s), ca = c(r - 1, k), cb = c(r, k);
      if (turnedOver) quad(A, B, D, E, ca, cb, cb, ca); else quad(E, D, B, A, ca, cb, cb, ca);
    }
  }
}
const ROWS = [0, 0.16, 0.5, 0.56, 1], FEW = [0, 0.5, 1];

// ---- Snow.

const wave = (x: number, z: number, s: number) => 0.5 * Math.sin(x * 1.7 + s) + 0.3 * Math.sin(z * 1.13 + s * 2.1) + 0.2 * Math.sin((x + z) * 2.9 + s * 0.7), round = (d: number, r: number) => { const t = 1 - clamp(d / r); return Math.sqrt(1 - t * t); };
const steps = (a: number, b: number, edge: number[], middle: number) => { const l = b - a, k = Math.min(1, l / 2 / (edge[edge.length - 1] + 0.01)), e = edge.map((d) => d * k), from = a + e[e.length - 1], end = b - e[e.length - 1], n = Math.max(1, Math.round((end - from) / middle)), out = e.map((d) => a + d); for (let i = 1; i < n; i++) out.push(from + ((end - from) * i) / n); for (const d of [...e].reverse()) out.push(b - d); return out; };
/** A layer of snow on a roof, with a round lip that hangs over its edges. span: from where to where it lies at z; more: what lies on top of it. */
function layer(z0: number, z1: number, span: (z: number) => P2, top: (x: number, z: number) => number, thick: number, seed: number, more: (x: number, z: number) => number = () => 0, middle = 0.62) {
  const R = 0.3, EDGE = [0, 0.035, 0.13, 0.3], zs = steps(z0, z1, EDGE, middle), many = Math.max(...zs.map((z) => { const [a, b] = span(z); return b - a; })), across = Math.max(1, Math.round((many - 0.6) / (middle * 1.3)));
  skin(zs.map((z) => {
    const [a, b] = span(z), e = Math.min(z - z0, z1 - z), endT = round(e, R), side = z - z0 < z1 - z ? -1 : 1, l = b - a, xs: number[] = [], k = Math.min(1, l / 0.64); for (const d of EDGE) xs.push(a + d * k); for (let i = 1; i < across; i++) xs.push(a + 0.3 * k + ((l - 0.6 * k) * i) / across); for (const d of [...EDGE].reverse()) xs.push(b - d * k);
    return xs.map((x, j): P3 => { const d = Math.min(x - a, b - x), t = clamp(d / (R * k || 1)), h = (thick * (1 + 0.16 * wave(x, z, seed)) + more(x, z)) * round(d, R * k || 1) * endT * Math.min(1, 0.35 + l * 0.6), out = 0.13 * Math.sin(Math.PI * t) * (j < xs.length / 2 ? -1 : 1) * endT, y = top(x, z); return [x + out, y + h + 0.02, z + side * 0.11 * Math.sin(Math.PI * clamp(e / R))]; });
  }), () => SNOW);
}
/** Snow blown or fallen against the outline of a building: high at the wall, thin outside. It follows the ground. At every corner the heights and widths of both sides meet half way, and the last row is the first one again. */
function banks(ring: P2[], high: (edge: number, s: number) => number, wide: (edge: number, s: number) => number, seed: number) {
  const n = ring.length, F = [0, 0.07, 0.17, 0.32, 0.52, 0.76, 1], rows: P3[][] = [], long = (i: number) => { const a = ring[i % n], b = ring[(i + 1) % n]; return Math.hypot(b[0] - a[0], b[1] - a[1]); }, out = (i: number): P2 => { const a = ring[i % n], b = ring[(i + 1) % n], l = long(i); return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; };
  const inner = ring.map((_, i) => { const [px, pz] = out(i + n - 1), [nx, nz] = out(i); return px * -nz + pz * nx > 0; }), meet = (f: typeof high, i: number) => { const e = (i + n - 1) % n; return (f(e, long(e)) + f(i, 0)) / 2; }, H = ring.map((_, i) => meet(high, i) * (inner[i] ? 1.15 : 1)), G = ring.map((_, i) => meet(wide, i));
  const row = (x0: number, z0: number, ox: number, oz: number, h: number, g: number) => rows.push(F.map((f): P3 => { const x = x0 + ox * f * g, z = z0 + oz * f * g; return [x, h * (1 - soft(f) * 0.55 - f * 0.45) * (1 + 0.3 * wave(x * 0.5, z * 0.5, seed) * (f > 0 && f < 1 ? 1 : 0.4)) - (f === 1 ? 0.12 : 0), z]; }));
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], k = (i + 1) % n, l = long(i), m = Math.max(3, Math.round(l / 1.05)), [px, pz] = out(i + n - 1), [nx, nz] = out(i);
    if (inner[i]) row(...a, px + nx, pz + nz, H[i], 0.35); else for (const t of [0, 0.33, 0.67, 1]) { const x = px + (nx - px) * t, z = pz + (nz - pz) * t, d = Math.hypot(x, z); row(...a, x / d, z / d, H[i], G[i]); }
    for (let j = 1; j < m; j++) { const s = (l * j) / m, u = soft(s / 1.6), v = soft((l - s) / 1.6), mixed = (f: typeof high, at: number[]) => { const q = at[i] + (f(i, s) - at[i]) * u; return at[k] + (q - at[k]) * v; }; row(a[0] + ((b[0] - a[0]) * j) / m, a[1] + ((b[1] - a[1]) * j) / m, nx, nz, mixed(high, H), Math.min(mixed(wide, G), inner[i] ? 0.35 + s : 9, inner[k] ? 0.35 + l - s : 9)); }
  }
  rows.push(rows[0]); skin(rows, () => SNOW, true);
}
/** Against the barn: trodden low before the doors, a long heap on the shady side where the roof throws it down. */
function heaps() {
  const door = (s: number) => 0.02 + 0.57 * soft((Math.abs(s - 9.4) - 1.9) / 1.6) * soft((Math.abs(s - 1.75) - 0.6) / 0.7) * (0.8 + 0.3 * Math.sin(s * 1.2));
  banks(MAIN, (e, s) => [door(s), 1.12 + 0.24 * Math.sin(s * 1.1) + 0.1 * Math.sin(s * 1.9), 0.62 + 0.15 * Math.sin(s), 0.98 + 0.2 * Math.sin(s * 1.7)][e], (e, s) => [1.9, 3.3 + 0.4 * Math.sin(s * 0.9), 2.3, 2.7][e], 11);
}
/** A soft loaf of snow on a sill or a beam. Its foot lies at the origin. */
function loaf(long: number, deep: number, high: number, seed: number) {
  const r = Math.min(0.24, 0.05 / long), k = 0.86 + 0.3 * hash(seed, 3); skin([0, r, 0.36, 0.7, 1 - r, 1].map((t, i) => { const h = high * [0, 0.74, 1, k, 0.74, 0][i], g = deep * [0.55, 0.94, 1, 1, 0.94, 0.55][i]; return [-1, -0.66, 0.66, 1].map((d, j): P3 => [(t - 0.5) * long, h * [0, 0.92, 0.92, 0][j], (d * g) / 2]); }), () => SNOW);
}
/** A round cap of snow with n sides. rough: how uneven it is. */
function dome(rx: number, ry: number, rz: number, n: number, seed: number, rough: number) {
  const v = (j: number, k: number) => { const e = [-0.35, 0.6, 1.5708][j], a = (k / n) * 6.2832, b = 1 + rough * (hash(seed, k % n, 7 + j) - 0.5), m: P3 = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], l = Math.hypot(m[0], m[1] + 0.35, m[2]); put([m[0] * rx * b, m[1] * ry, m[2] * rz * b], [m[0] / l, (m[1] + 0.35) / l, m[2] / l], SNOW); };
  for (let k = 0; k < n; k++) { v(0, k); v(1, k); v(0, k + 1); v(1, k); v(1, k + 1); v(0, k + 1); v(1, k); v(2, k); v(1, k + 1); }
}
/** Icicles of uneven length along a line. */
function icicles(p: (t: number) => P3, long: number, n: number, seed: number) {
  for (let i = 0; i < n; i++) { const t = (i + 0.8 * hash(seed, i)) / n, [x, y, z] = p(t), l = (0.08 + long * hash(seed, i, 2) ** 2.2) * (0.6 + 0.6 * Math.sin(t * 9 + seed) ** 2), r = 0.012 + l * 0.03, c = mix(rgb(0xb7cfdf), rgb(0xe4f0f7), hash(seed, i, 3)); for (let k = 0; k < 4; k++) { const a = k * 1.5708, b = a + 1.5708; tri([x + Math.cos(b) * r, y + 0.05, z + Math.sin(b) * r], [x + 0.012, y - l, z], [x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r], c); } }
}

// ---- The three buildings.

const MAIN: P2[] = [[-9.25, -4.85], [4.75, -4.85], [4.75, 4.85], [-9.25, 4.85]], STALL: P2[] = [[-24.15, 5.4], [-18.35, 5.4], [-18.35, 15.5], [-24.15, 15.5]];
/** A bale of hay, the long side to the front: layers of straw, darker at the foot, and two strings around it. */
function bale(x: number, y: number, z: number, side: number, seed: number) {
  at(x, y, z, side, () => {
    const h = (k: number) => hash(seed, k, 61), c = dim(HAY[seed % 3], 0.3 + 0.08 * h(1)), a = 0.54, b = 0.46, d = 0.27, cuts = [-a, -0.36, -0.2, -0.02, 0.17, 0.33, a]; for (let i = 1; i < cuts.length; i++) { const t = dim(c, 0.62 + 0.75 * h(i + 2)), l = dim(t, 0.6), k = 0.018 * h(i + 9); quad([cuts[i], 0, -d - k], [cuts[i - 1], 0, -d - k], [cuts[i - 1], b, -d + 0.02], [cuts[i], b, -d + 0.02], l, l, t, t); }
    for (const v of [0.13, 0.32]) quad([a, v, -d - 0.022], [-a, v, -d - 0.022], [-a, v + 0.012, -d - 0.022], [a, v + 0.012, -d - 0.022], rgb(0x3c2f1c)); const e = dim(c, 0.7); quad([-a, b, d], [a, b, d], [a, b, -d + 0.02], [-a, b, -d + 0.02], c); quad([-a, 0, -d], [-a, 0, d], [-a, b, d], [-a, b, -d], e); quad([a, 0, d], [a, 0, -d], [a, b, -d], [a, b, d], e);
  });
}
function barn(wood: Raw, metal: Raw) {
  stand(wood, 'barn', 0, 0, 0, () => {
    const under = (x: number, z: number) => roof(x, z) - 0.07, win = (s: number, y: number): Hole => ({ s, y, wide: 0.66, tall: 0.66 });
    boards(MAIN[0], MAIN[1], (s) => under(s - 9.25, -4.85), { seed: 1, board: 0.225, warm: 0.12, kinks: [4.25, 6.75, 9.25, 11.7], holes: [{ s: 9.25, y: -0.9, wide: 2.9, tall: 3.95 }, { s: 9.25, y: 4.72, wide: 1.6, tall: 1.95 }, win(12.55, 1.5), win(5.75, 1.5), { s: 1.75, y: -0.9, wide: 0.95, tall: 2.85 }, win(3.3, 1.25)] });
    boards(MAIN[1], MAIN[2], (s) => under(4.75, s - 4.85), { seed: 2, board: 0.225, warm: 0.3, holes: [win(1.9, 1.5), win(4.9, 1.5), win(7.9, 1.5)] });
    boards(MAIN[2], MAIN[3], (s) => under(4.75 - s, 4.85), { seed: 3, board: 0.29, warm: 0.3, kinks: [2.3, 4.75, 7.25, 9.75], holes: [{ s: 4.75, y: -0.9, wide: 2.3, tall: 3.4 }, win(1.6, 1.5), win(7.9, 1.5), { s: 4.75, y: 5.2, wide: 0.9, tall: 0.9 }] });
    boards(MAIN[3], MAIN[0], (s) => under(-9.25, 4.85 - s), { seed: 4, board: 0.24, warm: 0.62, holes: [1.1, 2.95, 4.85, 6.75, 8.6].map((s) => ({ s, y: 1.18, wide: 0.6, tall: 0.6 })) });
    // Front: the sliding door on its rail, open by an arm's length, the hay door above it, a small door and a window in the addition.
    leaf(0.72, 0.04, -4.89, FRONT, 3, 3.05, 'x', 1); block(BROWN[2], 6.2, 0.2, 0.05, 1.35, 3.24, -4.92);
    for (const x of [-0.41, 0.41]) leaf(x, 4.74, -4.89, FRONT, 0.8, 1.9, 'z', 3); for (const x of [-0.92, 0.92]) block(SILVER[2], 0.14, 2.15, 0.06, x, 5.7, -4.9); block(SILVER[0], 2.05, 0.16, 0.08, 0, 4.64, -4.92); block(SILVER[2], 2.0, 0.15, 0.07, 0, 6.76, -4.9);
    leaf(-7.5, 0.1, -4.89, FRONT, 0.98, 1.92, 'z', 5); for (const [x, y] of [[3.3, 1.5], [-3.5, 1.5], [-5.95, 1.25]]) pane(x, y, -4.85, FRONT, 0.1);
    for (const z of [-2.95, 0.05, 3.05]) pane(4.75, 1.5, z, SHADE, 0.1); for (const z of [3.75, 1.9, 0, -1.9, -3.75]) pane(-9.25, 1.18, z, SUN, 0.09, 0.6, 0.6);
    leaf(0, 0.05, 4.89, BACK, 2.4, 2.5, 'x', 4); pane(3.15, 1.5, 4.85, BACK, 0.1); pane(-3.15, 1.5, 4.85, BACK, 0.1); pane(0, 5.2, 4.85, BACK, 0.1, 0.9, 0.9);
    // Corners, the boards along the edges of the roof, and the ends of the rafters.
    for (const [x, z] of MAIN) { const y = under(x, z); block(SILVER[2], 0.15, y + 0.9, 0.15, x + Math.sign(x + 2) * 0.02, (y - 0.9) / 2, z + Math.sign(z) * 0.02, false); }
    const edge = (z: number, xs: number[], d: number) => { for (let i = 1; i < xs.length; i++) { const a = xs[i - 1], b = xs[i]; plank(mix(SILVER[1], BROWN[0], 0.45), a, roof(a, z) - 0.12, b, roof(b, z) - 0.12, 0.17, 0.035, z + d); } }; edge(4.95, [-9.5, -5, -2.5, 0, 2.45, 5.05], 0.17); edge(-4.95, [-9.5, -5, -2.5], -0.17); edge(-4.95, [2.45, 5.05], -0.17);
    for (const e of [-1, 1]) { const a = e * 2.45; tube([[a * 0.98, roof(a, GABLE) - 0.11, GABLE + 0.09], [0, ridge(HOOD) - 0.11, HOOD + 0.13]], 0.05, 5, SILVER[1]); for (const t of [0.35, 0.68]) tube([[a * t, roof(a * t, GABLE) - 0.1, -4.85], [a * t, roof(a * t, GABLE) - 0.1, GABLE + (HOOD - GABLE) * (1 - t)]], 0.04, 4, BROWN[0]); }
    tube([[0, 7.78, -4.6], [0, 7.8, -6.4]], 0.085, 6, BROWN[1], true); // the beam that carried the hay up
    for (let i = 0; i < 16; i++) { const z = -4.95 + (i * 9.9) / 15; at(4.93, roof(4.93, z) - 0.13, z, 0, () => block(BROWN[i % 4], 0.38, 0.12, 0.05, 0, 0, 0, false), 0, -0.84); at(-9.38, roof(-9.38, z) - 0.12, z, 0, () => block(BROWN[(i + 1) % 4], 0.34, 0.11, 0.05, 0, 0, 0, false), 0, 0.2); }
    // The boards below the metal.
    const X = [-9.5, -5, -2.5, 0, 2.45, 5.08]; for (let i = 1; i < 6; i++) { const a = X[i - 1], b = X[i]; for (let j = 0; j < 4; j++) { const u = GABLE + 0.04 + j * 2.555, v = u + 2.555; below([a, roof(a, u) - 0.05, u], [b, roof(b, u) - 0.05, u], [b, roof(b, v) - 0.05, v], [a, roof(a, v) - 0.05, v], dim(BROWN[(i + j) % 2], 0.8)); } }
    for (const e of [-2.5, 2.45]) below([0, ridge(HOOD) - 0.05, HOOD + 0.03], [e * 0.5, roof(e * 0.5, (HOOD + GABLE) / 2) - 0.05, (HOOD + GABLE) / 2], [e, roof(e, GABLE) - 0.05, GABLE], [0, ridge(GABLE) - 0.05, GABLE], BROWN[1]);
  });
  stand(metal, 'barn', 0, 0, 0, () => {
    block(IRON, 6.1, 0.07, 0.06, 1.35, 3.24, -5.0); for (const x of [-0.3, 1.75]) { block(IRON, 0.07, 0.36, 0.03, x, 3.12, -5.03); at(x, 3.27, -5.05, 0, () => tube([[0, 0, 0.03], [0, 0, -0.03]], 0.062, 8, dim(IRON, 0.8), true)); }
    // Inside, where the door leaves a gap: a floor, and bales up to the beam.
    for (let i = 0; i < 6; i++) bale(-2.4 + (i % 2) * 1.14 + 0.2 * (Math.floor(i / 2) % 2), 0.03 + Math.floor(i / 2) * 0.47, -2.6, FRONT, i);
    // The metal is folded down over the edges of the gables.
    const hem = (line: P2[], e: number) => { for (let i = 1; i < line.length; i++) { const [[x, z], [u, v]] = [line[i - 1], line[i]], q = (x: number, z: number, d: number): P3 => [x, roof(x, z) + d, z - 0.025 * e], c = dim(RED[i % 6], 0.92), l = mix(c, RUST, 0.35); if (e > 0) quad(q(u, v, -0.14), q(x, z, -0.14), q(x, z, 0.035), q(u, v, 0.035), l, l, c, c); else quad(q(x, z, -0.14), q(u, v, -0.14), q(u, v, 0.035), q(x, z, 0.035), l, l, c, c); } };
    hem([[-9.55, GABLE], [-5, GABLE], [-2.5, GABLE], [0, HOOD], [2.45, GABLE], [5.1, GABLE]], 1); hem([[-9.55, 5.15], [-5, 5.15], [-2.5, 5.15], [0, 5.15], [2.45, 5.15], [5.1, 5.15]], -1);
    const slope = (a: number, b: number) => (z: number, t: number): P3 => { const x = a + (b - a) * t; return [x, roof(x, z), z]; }, out = (k: number, e: number): P3 => { const l = Math.hypot(1, k); return [(e * k) / l, 1 / l, 0]; };
    sheet(HOOD, 5.15, FEW, slope(0, 2.52), out(0.59, 1), 11, RED, 0.6, reach); sheet(HOOD, 5.15, FEW, slope(0, -2.57), out(0.645, -1), 12, RED, 0.7, reach);
    sheet(GABLE, 5.15, ROWS, slope(2.45, 5.1), out(1.125, 1), 13, RED, 0.8); sheet(GABLE, 5.15, ROWS, slope(-2.5, -5.04), out(1.11, -1), 14, RED, 0.85); sheet(GABLE, 5.15, ROWS, slope(-5, -9.55), out(0.2, -1), 15, RED, 0.9);
    for (let i = 0; i < 6; i++) { const a = HOOD + i * 1.95, b = a + 1.98; for (const e of [-1, 1]) quad([0, ridge(a) + 0.05, a], [e * 0.2, roof(e * 0.2, a) + 0.045, a], [e * 0.2, roof(e * 0.2, b) + 0.045, b], [0, ridge(b) + 0.05, b], dim(RED[(i + 1) % 6], 0.86)); }
    // The lamp: a bent pipe and an enamel shade.
    tube([[0, 4.42, -4.9], [0, 4.55, -5.15], [0, 4.5, -5.4], [0, 4.3, -5.45]], 0.014, 5, rgb(0x2c2f30)); at(0, 4.08, -5.45, 0, () => { turned([[0.17, 0], [0.13, 0.07], [0.045, 0.13], [0.035, 0.24]], 10, rgb(0x31413b)); turned([[0.01, -0.07], [0.034, -0.03], [0.014, 0.05]], 6, rgb(0xe9dfc4)); });
  });
}
function outbuildings(wood: Raw, metal: Raw) {
  // The low shed in the south-east: one roof that falls away from the barn, open towards it.
  stand(wood, 'shed', 0, 0, 0, () => {
    const { x0, x1, z0, z1 } = SHED, t = (x: number, z: number) => shedTop(x, z) - 0.07; boards(STALL[0], STALL[1], (s) => t(s - 24.15, 5.4), { seed: 6, board: 0.25, warm: 0.3 }); boards(STALL[2], STALL[3], (s) => t(-18.35 - s, 15.5), { seed: 7, board: 0.25, warm: 0.3 }); boards(STALL[3], STALL[0], (s) => t(-24.15, 15.5 - s), { seed: 8, board: 0.27, warm: 0.5 });
    boards(STALL[1], STALL[2], (s) => t(-18.35, 5.4 + s), { seed: 9, board: 0.25, warm: 0.4, foot: 2.55, holes: [] }); boards([-18.35, 12.4], STALL[2], () => 2.6, { seed: 10, board: 0.25, warm: 0.4 }); for (const z of [5.5, 8.9, 12.35, 15.4]) tube([[-18.35, -0.9, z], [-18.33, 3.36, z]], 0.095, 6, POLE); block(BROWN[0], 0.09, 0.2, 10.1, -18.4, 2.58, 10.45);
    below([x0, t(x0, z0), z0], [x1, t(x1, z0), z0], [x1, t(x1, z1), z1], [x0, t(x0, z1), z1], BROWN[1]);
    for (const z of [z0 + 0.02, z1 - 0.02]) plank3(mix(SILVER[1], BROWN[0], 0.4), [x0, shedTop(x0, z) - 0.1, z], [x1, shedTop(x1, z) - 0.1, z], 0.15);
  });
  stand(metal, 'shed', 0, 0, 0, () => { for (let i = 0; i < 5; i++) bale(-23.3, 0.03 + (i > 2 ? 0.47 : 0), 7 + (i % 3) * 1.15 + (i > 2 ? 0.5 : 0), SHADE, i + 9); });
  stand(metal, 'shed', 0, 0, 0, () => sheet(SHED.z0, SHED.z1, ROWS, (z, t) => { const x = SHED.x1 + (SHED.x0 - SHED.x1) * t; return [x, shedTop(x, z), z]; }, [-0.154, 0.988, 0], 21, RED, 0.6, undefined, 0.56));
  // Bare earth under both roofs, as high as the land around it. It is shaded as if it leaned towards the open side, because no sky lies above it.
  const earth = (x0: number, x1: number, z0: number, z1: number, n: P3) => stand(metal, 'drape', 0, 0, 0, () => { const p = (i: number, j: number): P3 => [x0 + ((x1 - x0) * i) / 3, 0.05, z0 + ((z1 - z0) * j) / 3], c = (i: number, j: number) => dim(rgb(0x2a2119), 0.8 + 0.35 * hash(i, j, 5)); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (const [a, b] of [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]]) put(p(a, b), n, c(a, b)); }); earth(-9.2, 4.7, -4.8, 4.8, [0, 0.2, -0.98]); earth(-24.1, -18.2, 5.45, 15.45, [0.98, 0.2, 0]);
}
/** A board on edge between two points in space, thin along z. */
function plank3(c: RGB, a: P3, b: P3, wide: number) { const h = wide / 2, d = 0.02; quad([b[0], b[1] - h, b[2] - d], [a[0], a[1] - h, a[2] - d], [a[0], a[1] + h, a[2] - d], [b[0], b[1] + h, b[2] - d], c); quad([a[0], a[1] - h, a[2] + d], [b[0], b[1] - h, b[2] + d], [b[0], b[1] + h, b[2] + d], [a[0], a[1] + h, a[2] + d], c); }

/** What the winter has laid on the roofs and against the walls. */
function winter(snow: Raw) {
  stand(snow, 'barn', 0, 0, 0, () => {
    // On top it still lies. On the sunny side it has slid off the steep part and torn the edge of what is left; on the shady side one last sheet hangs on at the back.
    const torn = (z: number) => -clamp(1.02 + 0.42 * Math.sin(z * 1.15 + 0.6) + 0.11 * Math.sin(z * 2.7) - 0.5 * soft((z - 1) / 3) + 1.6 * soft((-3.3 - z) / 0.9), 0.3, 2.62);
    // It ends a little short of the edges, so that the red of the metal frames it.
    const shade = (z: number) => 1.42 + 0.3 * Math.sin(z * 1.25 + 2.2) + 0.12 * Math.sin(z * 3.3); layer(HOOD + 0.22, 5.12, (z) => { const h = Math.max(0.1, reach(z) * 2.5 - 0.24); return [Math.max(torn(z), -h), Math.min(shade(z), h)]; }, roof, 0.36, 1, undefined, 0.5);
    layer(3.05, 5.18, (z) => [3.35 + 0.3 * Math.sin(z * 2.3) + 1.35 * soft((4.15 - z) / 1.1), 5.15], roof, 0.22, 2, undefined, 0.45);
    // The slab from above lies broken on the addition.
    layer(-5.22, 5.2, () => [-9.68, -5.02], roof, 0.36, 4, (x, z) => 0.62 * Math.exp(-(((x + 5.75) / 0.85) ** 2)) * (0.62 + 0.38 * Math.sin(z * 2.3 + 1) + 0.16 * Math.sin(z * 3.1)), 0.55);
    icicles((t) => [5.2, roof(5.1, t * 10 - 5) - 0.02, t * 10 - 5], 0.75, 34, 1); icicles((t) => [-9.68, roof(-9.6, t * 10 - 5) + 0.02, t * 10 - 5], 0.85, 40, 2); for (const e of [-1, 1]) icicles((t) => [e * 2.45 * (1 - t), ridge(HOOD) - (1 - t) * 1.5 - 0.06, GABLE + (HOOD - GABLE) * t - 0.02], 0.4, 8, 3 + e);
    for (const [i, [x, y, z, side, l]] of ([[0, 6.83, -4.9, FRONT, 2], [0, 4.72, -4.93, FRONT, 2], [3.3, 1.5, -4.9, FRONT, 0.9], [-3.5, 1.5, -4.9, FRONT, 0.9], [-5.95, 1.25, -4.9, FRONT, 0.9], [4.8, 1.5, -2.95, SHADE, 0.9], [4.8, 1.5, 0.05, SHADE, 0.9], [4.8, 1.5, 3.05, SHADE, 0.9], [3.15, 1.5, 4.9, BACK, 0.9], [-3.15, 1.5, 4.9, BACK, 0.9], [0, 5.2, 4.9, BACK, 1.1]] as [number, number, number, number, number][]).entries()) at(x, y - 0.005, z, side, () => at(0, 0, i > 1 ? -0.04 : 0, 0, () => loaf(l, 0.13, 0.09 + 0.04 * hash(i, 9), i)));
  });
  stand(snow, 'shed', 0, 0, 0, () => { layer(SHED.z0 - 0.06, SHED.z1 + 0.06, () => [SHED.x0 - 0.1, SHED.x1 + 0.08], shedTop, 0.37, 5, undefined, 0.95); icicles((t) => [SHED.x0 - 0.09, shedTop(SHED.x0, 10) + 0.02, 5.3 + t * 10.3], 0.6, 26, 5); });
  stand(snow, 'drape', 0, 0, 0, () => {
    heaps();
    banks(STALL, (e, s) => [0.5, 0.24, 0.55, 0.95 + 0.15 * Math.sin(s * 1.5)][e], (e) => [1.8, 1.5, 1.9, 2.5][e], 12);
    // Lumps of the slab that rolled furthest, half sunk into the heap.
    for (let i = 0; i < 10; i++) { const z = -4.4 + i * 0.95 + hash(i, 1) * 0.7, f = 0.4 + 0.72 * hash(i, 2) ** 0.8, r = 0.13 + 0.26 * hash(i, 3) ** 2; at(4.75 + 3.3 * f, 1.12 * Math.max(0, 1 - soft(f) * 0.55 - f * 0.45) - r * 0.05, z, hash(i, 4) * 3, () => dome(r * 1.4, r * 0.62, r, 8, i, 0.5)); }
    // A low ridge along the rails, so that their feet are buried.
    for (const [i, line] of FENCES.entries()) { const rows: P3[][] = []; for (let k = 1; k < line.length; k++) { const [a, b] = [line[k - 1], line[k]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 1.2)), u = (b[1] - a[1]) / l, v = (a[0] - b[0]) / l; for (let j = 0; j < n + (k === line.length - 1 ? 1 : 0); j++) { const t = j / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, h = 0.3 + 0.16 * wave(x * 0.5, z * 0.5, i), end = (k === 1 && !j) || (k === line.length - 1 && j === n) ? 0 : 1; rows.push([-1.25, -0.6, -0.1, 0.35, 1.0, 1.9].map((d, m): P3 => [x + u * d, end * h * [0, 0.55, 1, 0.8, 0.35, 0][m] - (m === 0 || m === 5 || !end ? 0.1 : 0), z + v * d])); } } skin(rows, () => SNOW); }
  });
}

// ---- Around the barn.

/** Old fences in the north-west as in the scan, then the corral before the barn with its gate, all in metres east and south. */
const FENCES: P2[][] = [[w(-28.7, -18.8), w(-28.2, -14), w(-27.4, -8.6)], [w(-27.2, -6.2), w(-20, -5.3), w(-13.6, -4.8), w(-14.6, 1.6), w(-14.3, 7.2)], [w(-12.4, 11.2), w(-6.8, 16.8), w(2, 20.2), w(15.6, 19.4)]];
/** How far the gate stands open: into the corral, clear of the trodden way. */
const SWING = -1.134;
/** The rails that the birds sit on: from, to, height over the ground. */
const TOP = 1.24;
/** Draws the poles into wood, or the snow that lies on them into snow. */
function fences(wood: Raw | null, snow: Raw | null) {
  const post = (x: number, z: number, i: number, tall = 1.42) => { const a = (hash(i, 1) - 0.5) * 0.16, b = (hash(i, 2) - 0.5) * 0.16, y = tall + 0.16 * hash(i, 3); if (wood) stand(wood, 'drape', 0, 0, 0, () => tube([[x - a * 0.4, -0.65, z - b * 0.4], [x + a, y, z + b]], [0.085, 0.072], 6, dim(POLE, 0.8 + 0.3 * hash(i, 4)), 'end')); if (snow) stand(snow, 'drape', 0, 0, 0, () => at(x + a, y - 0.01, z + b, i, () => dome(0.098, 0.1, 0.098, 7, i, 0.2))); };
  let id = 0;
  for (const [f, line] of FENCES.entries()) for (let k = 1; k < line.length; k++) {
    const [a, b] = [line[k - 1], line[k]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 2.7)), p = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], u = (b[1] - a[1]) / l, v = (a[0] - b[0]) / l; if (k === 1) post(...a, id++);
    for (let j = 0; j < n; j++) {
      const i = id++, [x0, z0] = p((j - 0.04) / n), [x1, z1] = p((j + 1.04) / n), e = p((j + 1) / n); post(...e, i);
      for (const [r, y] of [0.42, 0.84, TOP].entries()) {
        const h = (q: number) => (hash(i, r, q) - 0.5) * 0.09, side = (j + r) % 2 ? 0.075 : 0.055, fallen = r < 2 && hash(i, r, 9) < 0.13, y0 = y + (r === 2 ? h(1) * 0.4 : h(1)), y1 = fallen ? 0.1 : y + (r === 2 ? h(2) * 0.4 : h(2)), sag = 0.03 + 0.03 * hash(i, r, 3), c = dim(mix(POLE, BROWN[(i + r) % 4], 0.4 * hash(i, r, 4)), 0.82 + 0.34 * hash(i, r, 5)), q: P3 = [(x0 + x1) / 2 + u * side, (y0 + y1) / 2 - sag, (z0 + z1) / 2 + v * side];
        if (wood) stand(wood, 'drape', 0, 0, 0, () => tube([[x0 + u * side, y0, z0 + v * side], q, [x1 + u * side, y1, z1 + v * side]], [0.058, 0.052, 0.045], 5, c, true));
        if (snow && (r === 2 || (r === 1 && !fallen && hash(i, 7) < 0.6))) stand(snow, 'drape', 0, 0, 0, () => {
          const A: P3 = [x0 + u * side, y0, z0 + v * side], B: P3 = [x1 + u * side, y1, z1 + v * side], H = 0.06 + 0.06 * hash(i, r, 6), from = 0.04 + 0.2 * hash(i, r, 8), end = 0.96 - 0.25 * hash(i, r, 10), m = (t: number): P3 => { const [s, o, e] = t < 0.5 ? [A, q, t * 2] : [q, B, t * 2 - 1]; return [s[0] + (o[0] - s[0]) * e, s[1] + (o[1] - s[1]) * e + 0.028, s[2] + (o[2] - s[2]) * e]; };
          skin([0, 0.02, 0.07, 0.36, 0.68, 0.93, 0.98, 1].map((t, g) => { const [x, y, z] = m(from + (end - from) * t), h = H * [0, 0.6, 0.95, 0.75 + 0.5 * hash(i, r, 21), 0.75 + 0.5 * hash(i, r, 22), 0.95, 0.6, 0][g], w = 0.056 * [0.4, 0.8, 1, 1.06, 1, 1, 0.8, 0.4][g]; return [-1, -0.62, 0.62, 1].map((d, k): P3 => [x + u * d * w, y + h * [0, 0.9, 0.9, 0][k], z + v * d * w]); }), () => SNOW);
        });
      }
    }
    if (wood && f === 1 && k === line.length - 1) { // the gate, swung open towards the barn
      const [x, z] = b, yaw = SWING; stand(wood, 'drape', 0, 0, 0, () => at(x, 0.02, z, yaw, () => { for (const y of [0.28, 0.58, 0.88, 1.18]) tube([[0.12, y, 0], [3.7, y - 0.1, 0]], 0.036, 5, dim(POLE, 0.9 + 0.15 * Math.sin(y * 9)), true); for (const u of [0.15, 3.62]) tube([[u, 0.14, 0.05], [u, 1.26, 0.05]], 0.042, 5, SILVER[1], true); tube([[0.2, 0.25, -0.05], [3.5, 1.05, -0.05]], 0.032, 5, SILVER[3]); }));
    }
  }
}
/** A dump rake: two spoked wheels, a row of bent teeth, a seat on a spring and the shafts for a horse. */
function rake(raw: Raw) {
  const [x, z] = RAKE; stand(raw, 'land', x, z, 2.1, () => {
    const c = IRON, d = dim(IRON, 0.75), R = 0.68;
    for (const e of [-1.5, 1.5]) at(e, R - 0.06, 0, 0, () => { const p = (a: number, r: number): P3 => [0, Math.cos(a) * r, Math.sin(a) * r]; tube(Array.from({ length: 17 }, (_, i) => p((i / 16) * 6.2832, R)), 0.024, 4, c); for (let i = 0; i < 10; i++) tube([p(i * 0.628, 0.05), p(i * 0.628, R)], 0.009, 3, d); tube([[-0.09, 0, 0], [0.09, 0, 0]], 0.055, 6, d, true); });
    tube([[-1.5, 0.62, 0], [1.5, 0.62, 0]], 0.028, 5, c); block(BROWN[0], 2.7, 0.08, 0.12, 0, 0.72, -0.1); for (let i = 0; i < 20; i++) { const u = -1.3 + i * 0.137; tube([[u, 0.7, 0], [u, 0.93, 0.38], [u, 0.6, 0.86], [u, 0.1, 0.62]], 0.0095, 3, i % 3 ? c : d); }
    tube([[0, 0.7, -0.1], [0, 1.0, 0.1], [0, 1.2, 0.42]], 0.02, 4, c); at(0, 1.22, 0.46, 0, () => turned([[0.03, 0], [0.17, 0.02], [0.2, 0.07]], 9, c), -0.15); for (const e of [-0.45, 0.45]) tube([[e * 1.6, 0.68, -0.1], [e, 0.55, -1.3], [e, 0.1, -2.7]], [0.045, 0.04, 0.032], 5, POLE, true);
  });
}
/** A bare cottonwood: a thick grey trunk, few heavy limbs, a wide crown of twigs. tips: where the leaves grow. */
function cottonwood(h: number, seed: number, tips: P3[]) {
  const bark = [rgb(0x827d74), rgb(0x8d887e), rgb(0x99948a), rgb(0x9b9280)];
  const grow = (p: P3, way: P3, long: number, r: number, level: number, id: number) => {
    const n = [3, 3, 2, 1][level], path: P3[] = [p], rs = [r]; let d = way, q = p;
    for (let i = 1; i <= n; i++) { const b = level ? 0.34 : 0.12; d = [d[0] + (hash(id, i, seed) - 0.5) * b, d[1] + (level ? 0.1 : 0.05), d[2] + (hash(id, i + 9, seed) - 0.5) * b]; const l = Math.hypot(...d); d = [d[0] / l, d[1] / l, d[2] / l]; q = [q[0] + (d[0] * long) / n, q[1] + (d[1] * long) / n, q[2] + (d[2] * long) / n]; path.push(q); rs.push(r * (1 - (0.45 * i) / n)); }
    if (level === 3) rs[rs.length - 1] = 0; tube(path, rs, [7, 4, 3, 3][level], bark[level]); if (level === 2) tips.push(path[1], q); else if (level === 1) tips.push(path[2], q); if (level === 3) { tips.push(q); return; }
    const many = [6, 4, 4][level];
    for (let i = 0; i < many; i++) {
      const t = level ? 0.35 + (0.65 * (i + 1)) / many : 0.42 + (0.58 * (i + 1)) / many, k = Math.min(n - 1, Math.floor(t * n)), f = Math.min(1, t * n - k), a = path[k], b = path[k + 1], turn = i * 2.4 + hash(id, i, 31) * 1.1, tilt = (level ? 0.62 : 0.72) + 0.35 * hash(id, i, 33) - (i === many - 1 ? 0.45 : 0), up = Math.abs(d[1]) > 0.95 ? ([1, 0, 0] as P3) : ([0, 1, 0] as P3);
      const s: P3 = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]], sl = Math.hypot(...s), e: P3 = [s[0] / sl, s[1] / sl, s[2] / sl], g: P3 = [e[1] * d[2] - e[2] * d[1], e[2] * d[0] - e[0] * d[2], e[0] * d[1] - e[1] * d[0]], ca = Math.cos(turn) * Math.sin(tilt), sa = Math.sin(turn) * Math.sin(tilt), c = Math.cos(tilt);
      grow([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], [d[0] * c + e[0] * ca + g[0] * sa, d[1] * c + e[1] * ca + g[1] * sa, d[2] * c + e[2] * ca + g[2] * sa], long * [0.7, 0.6, 0.62][level] * (0.75 + 0.5 * hash(id, i, 35)), rs[Math.min(n, k + 1)] * (level ? 0.6 : 0.62), level + 1, id * 7 + i + 1);
    }
  };
  grow([0, -0.7, 0], [0.04 * Math.sin(seed), 1, 0.05 * Math.cos(seed)], h * 0.5, h * 0.032, 0, seed);
}
/** Bare stems that fan out of one root. */
function shrub(h: number, seed: number, tips: P3[]) { for (let i = 0; i < 12; i++) { const a = i * 2.4 + seed, o = 0.1 + 0.42 * hash(seed, i), l = h * (0.6 + 0.4 * hash(seed, i, 2)), p = (t: number): P3 => [Math.cos(a) * o * l * t ** 1.3, l * t * (1 - o * 0.2) - (t ? 0 : 0.3), Math.sin(a) * o * l * t ** 1.3], c = mix(rgb(0x6d4a38), rgb(0x8d7a62), hash(seed, i, 3)); tube([p(0), p(0.5), p(1)], [0.016, 0.011, 0], 3, c); for (const [t, s] of [[0.5, 0.9], [0.7, -0.8]]) { const q = p(t); tube([q, [q[0] + Math.cos(a + s) * l * 0.16, q[1] + l * 0.24, q[2] + Math.sin(a + s) * l * 0.16]], [0.008, 0], 3, c); } tips.push(p(1), p(0.7)); } }

const RAKE = w(-24.5, 5.5);
/** The path of the park as it lies on OpenStreetMap (way 1285801090). Nothing of ours is trodden into it. */
const PATH: P2[] = [w(-64.3, -22.7), w(-58.3, -17), w(-50.2, -11.4), w(-50.2, -4.1), w(-55.8, 10.6), w(-60, 16.1), w(-59.3, 24.2), w(-55.8, 29.8), w(-43.3, 30.8), w(-34.5, 29.4), w(-25.8, 30.5), w(-10, 42), w(-1.6, 48.3), w(7.8, 44.4), w(30.2, 35.4), w(40, 32.2), w(52.6, 15.8), w(61, 12)];
const toPath = (x: number, z: number) => { let d = 99; for (let i = 1; i < PATH.length; i++) { const [a, b] = PATH[i - 1], [c, e] = PATH[i], t = clamp(((x - a) * (c - a) + (z - b) * (e - b)) / ((c - a) ** 2 + (e - b) ** 2)); d = Math.min(d, Math.hypot(x - a - (c - a) * t, z - b - (e - b) * t)); } return d; };
const TRAIL: P2[] = [w(-37.5, 28.8), w(-31, 25), w(-24, 18.5), w(-18.5, 13), w(-13.4, 9.3), w(-9, 6), w(-5.6, 2.9), [-1.2, -6.6], [-1.12, -4.96]];
const WAYS: [number, P2[]][] = [[0, [w(-50, 3), w(-43, 6), w(-35, 3.5), w(-28.5, 9), w(-22.5, 21), w(-19, 32)]], [1, [w(-40, -13), w(-36, -5), w(-33, 4), w(-30, 15), w(-33, 24)]], [1, [w(18, -6), w(12, -14), w(1, -17), w(-9, -14)]], [2, [w(19, 36), w(28, 27), w(33.5, 12), w(30, -2)]]];
/** Goes along a line in steps of a given length. */
function along(line: P2[], step: number, draw: (x: number, z: number, yaw: number, i: number) => void) {
  let left = 0, i = 0; for (let k = 1; k < line.length; k++) { const [a, b] = [line[k - 1], line[k]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(a[0] - b[0], a[1] - b[1]); for (; left < l; left += step) draw(a[0] + ((b[0] - a[0]) * left) / l, a[1] + ((b[1] - a[1]) * left) / l, yaw, i++); left -= l; }
}
/** The trodden way to the door. In winter a shallow trough in the snow, in summer earth. It begins beside the path of the park and runs out on the sill. */
function trail(raw: Raw, summer: boolean) {
  const rows: P3[][] = [], edge: number[] = [], sunny: number[] = [], all = TRAIL.reduce((s, b, k) => s + (k ? Math.hypot(b[0] - TRAIL[k - 1][0], b[1] - TRAIL[k - 1][1]) : 0), 0), side = [-0.64, -0.44, -0.27, 0, 0.27, 0.44, 0.64]; let gone = 0;
  for (let k = 1; k < TRAIL.length; k++) {
    const [a, b] = [TRAIL[k - 1], TRAIL[k]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 1.1)), last = k === TRAIL.length - 1;
    for (let j = 0; j < n + (last ? 1 : 0); j++) {
      const s = gone + (l * j) / n, f = soft(s / 2.6) * (0.45 + 0.55 * soft((all - s) / 2.2)), x = a[0] + ((b[0] - a[0]) * j) / n, z = a[1] + ((b[1] - a[1]) * j) / n, o = 0.13 * Math.sin(s * 0.7) * f, v = (a[0] - b[0]) / l, u = (b[1] - a[1]) / l;
      edge.push(summer ? f : soft(s / 4)); sunny.push(u * NOON[0] + v * NOON[1]); rows.push(side.map((d): P3 => { const q = d * f * (1 + 0.16 * Math.sin(s * 1.1 + (d < 0 ? 0 : 2.3))) + o; return [x + u * q, summer ? 0.03 * f - 0.005 : 0.02, z + v * q]; }));
    }
    gone += l;
  }
  const c = [0x74704a, 0x86775a, 0x8d7a5c, 0x9b8766, 0x937f60, 0x86775a, 0x74704a].map(rgb);
  // In winter the wall of the trough on the side of the sun lies in its own shade, the other one catches the light.
  if (summer) stand(raw, 'drape', 0, 0, 0, () => skin(rows, (i, j) => mix(c[0], dim(c[j], 0.94 + 0.1 * hash(i, j)), edge[i])));
  else stand(raw, 'trace', 0, 0, 0, () => skin(rows, (i, j) => shade((j % 6 ? [0, 0.1, 0.25, 0.2, 0.25, 0.1][j] + (j === 2 || j === 4 ? 0.13 : 0.04) * sunny[i] * Math.sign(j - 3) + 0.05 * hash(i, j) : 0) * edge[i])));
}
/** How much of the light a dent in the snow leaves: 0 takes nothing away. What is left is bluer, as shade on snow is. */
const shade = (k: number): RGB => [1 - k, 1 - k * 0.86, 1 - k * 0.64], NOON: P2 = [0.8192 * C + 0.5736 * S, -0.8192 * S + 0.5736 * C];
/** One print: a hollow with six corners, darkest in the middle, sharp towards the sun and running out on the other side. */
function print(x: number, y: number, z: number, yaw: number, long: number, wide: number, deep = 1) {
  const c = Math.cos(yaw), s = Math.sin(yaw), n: P3 = [0, 1, 0], pit = shade(0.52 * deep), p = (k: number): [P3, P3, RGB] => { const a = k * 1.0472, u = Math.cos(a) * wide, v = Math.sin(a) * long, X = u * c + v * s, Z = v * c - u * s; return [[x + X, y, z + Z], n, shade(0.3 * deep * clamp((X * NOON[0] + Z * NOON[1]) / Math.hypot(X, Z) + 0.35))]; };
  for (let k = 0; k < 6; k++) { put([x, y, z], n, pit); put(...p(k + 1)); put(...p(k)); }
}
/** Steps on the way to the door, and across the field a fox in one straight line, two hares in their fours, an elk. */
function prints(raw: Raw) {
  along(TRAIL, 0.64, (x, z, yaw, i) => { const e = i % 2 ? 1 : -1, l = hash(i, 5) * 0.12, X = x + Math.cos(yaw) * e * 0.13, Z = z - Math.sin(yaw) * e * 0.13; stand(raw, 'spot', X, Z, 0, () => print(0, 0.022, 0, yaw + e * 0.12 + l, 0.17, 0.07, 0.6 + 0.4 * hash(i, 6))); });
  const one = (x: number, z: number, yaw: number, long: number, wide: number) => { if (toPath(x, z) < 2.3) return; stand(raw, 'spot', x, z, 0, () => print(0, 0.022, 0, yaw, long, wide)); };
  for (const [kind, line] of WAYS) along(line, [0.6, 2.3, 1.1][kind], (x, z, yaw, i) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), put_ = (u: number, v: number, l: number, g: number) => one(x + u * c + v * s, z - u * s + v * c, yaw, l, g);
    if (kind === 1) for (const [u, v, l] of [[-0.1, -0.2, 0.11], [0.1, -0.23, 0.11], [0, 0.16, 0.07]]) put_(u, v, l, l * 0.52); else put_((i % 2 ? 1 : -1) * [0.035, 0, 0.13][kind], 0, kind ? 0.13 : 0.062, kind ? 0.085 : 0.05);
  });
}
/** Last year's stalks that look out of the snow along the walls and the rails. */
function straw(raw: Raw) {
  const tuft = (x: number, z: number, i: number, tall: number) => { for (let k = 0; k < 3; k++) { const a = hash(i, k) * 6.3, l = tall * (0.55 + 0.6 * hash(i, k, 2)), u = Math.cos(a), v = Math.sin(a), b = 0.012, o = 0.12 * hash(i, k, 3), X = x + u * o, Z = z + v * o, t = 0.32 * l * hash(i, k, 4); quad([X - v * b, 0.05, Z + u * b], [X + v * b, 0.05, Z - u * b], [X + u * t + v * b * 0.4, l, Z + v * t - u * b * 0.4], [X + u * t - v * b * 0.4, l, Z + v * t + u * b * 0.4], dim(rgb(0xb49a68), 0.7 + 0.5 * hash(i, k, 5))); } };
  stand(raw, 'drape', 0, 0, 0, () => { FENCES.forEach((line, f) => along(line, 1.6, (x, z, _, i) => tuft(x + (hash(i, f) - 0.5) * 1.6, z + (hash(i, f, 2) - 0.5) * 1.6, i + f * 90, 0.72))); for (let i = 0; i < 46; i++) { const a = hash(i, 71) * 6.3, r = 14 + 32 * hash(i, 72), [x, z] = w(-12 + Math.cos(a) * r, 8 + Math.sin(a) * r * 0.8); if (x < 7 && x > -11 && Math.abs(z) < 7) continue; tuft(x, z, i + 400, 0.6); } });
}

// ---- The birds and the rope.

interface Perch { x: number; y: number; z: number; on: On; dx: number; dz: number }
interface Bird { home: Perch; far: Perch; there: boolean; since: number; fly: boolean; seed: number }
const rail = (f: number, k: number, t: number): Perch => { const a = FENCES[f][k - 1], b = FENCES[f][k], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; return { x: a[0] + (b[0] - a[0]) * t + dz * 0.065, y: TOP + 0.1, z: a[1] + (b[1] - a[1]) * t - dx * 0.065, on: 'drape', dx, dz }; };
class Movers {
  readonly mesh: THREE.InstancedMesh; private rest: Raw; private old: Float32Array; private last = NaN; private birds: Bird[]; private one: number; high = new Map<Perch, number>(); barn = 0;
  constructor() {
    const old = to, r = (this.rest = to = new Raw()), black = rgb(0x15171b), blue = rgb(0x1f3d57), white = rgb(0xeef1f1);
    // A magpie, 48 cm long, half of it tail. Origin between its feet, the beak towards -z. The feet end at y = 0.
    const ball = (x: number, y: number, z: number, a: number, b: number, c: number, tone: (t: number, u: number) => RGB) => { const N = 7, L = 4, v = (i: number, j: number): [P3, P3, RGB] => { const e = -1.5708 + (i / L) * 3.1416, f = (j / N) * 6.2832, n: P3 = [Math.cos(f) * Math.cos(e), Math.sin(f) * Math.cos(e), Math.sin(e)]; return [[x + n[0] * a, y + n[1] * b, z + n[2] * c], n, tone(n[1], n[2])]; }; for (let i = 0; i < L; i++) for (let j = 0; j < N; j++) { const A = v(i, j), B = v(i, j + 1), D = v(i + 1, j + 1), E = v(i + 1, j); for (const q of [A, B, D, A, D, E]) put(...q); } };
    ball(0, 0.135, -0.02, 0.052, 0.055, 0.105, (n, f) => (n < -0.25 && f > -0.6 ? white : black)); ball(0, 0.198, -0.115, 0.034, 0.034, 0.042, () => black); quad([0.01, 0.196, -0.15], [-0.01, 0.196, -0.15], [0, 0.19, -0.198], [0, 0.19, -0.198], black); quad([-0.01, 0.2, -0.15], [0.01, 0.2, -0.15], [0, 0.19, -0.198], [0, 0.19, -0.198], black);
    quad([-0.022, 0.13, 0.07], [0.022, 0.13, 0.07], [0.03, 0.07, 0.31], [-0.03, 0.07, 0.31], black, black, blue, blue); quad([0.022, 0.128, 0.07], [-0.022, 0.128, 0.07], [-0.03, 0.068, 0.31], [0.03, 0.068, 0.31], black, black, blue, blue); for (const e of [-1, 1]) tube([[e * 0.02, 0.1, 0], [e * 0.022, 0, -0.005]], 0.005, 3, black);
    const body = r.k; for (const e of [-1, 1]) { const f = (a: P3, b: P3, c: P3, d: P3, p: RGB, q: RGB) => { if (e < 0) { quad(b, a, d, c, p, p, q, q); quad(a, b, c, d, p, p, q, q); } else { quad(a, b, c, d, p, p, q, q); quad(b, a, d, c, p, p, q, q); } }; f([0, 0, -0.06], [0, 0, 0.08], [0.13, 0, 0.09], [0.13, 0, -0.07], white, blue); f([0.13, 0, -0.07], [0.13, 0, 0.09], [0.27, 0, 0.06], [0.26, 0, -0.03], white, black); }
    this.one = r.k; to = old; this.wings = body;
    const rope = ROPE * 4 * 6 * 3, n = this.one * 3 + rope, g = new THREE.BufferGeometry(), col = new Float32Array(n), hemp = rgb(0xa08a62); for (let b = 0; b < 3; b++) col.set(r.c.subarray(0, this.one), b * this.one); for (let i = this.one * 3; i < n; i += 3) col.set(hemp, i);
    for (const name of ['position', 'normal']) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('drift', new THREE.BufferAttribute(new Float32Array((n / 3) * 4), 4).setUsage(THREE.DynamicDrawUsage)); this.old = new Float32Array(n);
    // One copy, so that it can use the paint of the cabins. Each point brings its own way since the last picture.
    const m = carried(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide })); m.userData.frosted = true; this.mesh = new THREE.InstancedMesh(g, m, 1); this.mesh.setMatrixAt(0, new THREE.Matrix4()); this.mesh.castShadow = true;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(-4, 4, -8), 34); this.mesh.boundingSphere = g.boundingSphere.clone(); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, 3, -6.6), new THREE.Vector3(1, 7.6, -5.8)); this.mesh.boundingBox = g.boundingBox.clone();
    const top = (x: number, z: number): Perch => ({ x, y: roof(x, z) + (z < 5 ? 0.42 : 0.06), z, on: 'barn', dx: 0, dz: 1 }); this.birds = [[rail(1, 4, 0.55), top(0, -2)], [rail(1, 4, 0.16), top(0, 0.4)], [rail(2, 1, 0.4), top(0, 3)]].map(([home, far], i) => ({ home, far, there: false, since: -99, fly: false, seed: i * 3.7 + 1 }));
  }
  private wings: number;
  perches() { return this.birds.flatMap((b) => [b.home, b.far]); }
  /** x, z: where the rider is, in the frame of the model. */
  move(time: number, x: number, z: number) {
    const { position: P, normal: N, drift: D } = this.mesh.geometry.attributes, p = P.array as Float32Array, n = N.array as Float32Array, d = D.array as Float32Array, jump = !(Math.abs(time - this.last) < 0.3); this.last = time;
    this.birds.forEach((b, i) => {
      // there: where it wants to be, fly: that it is on its way. Up when the rider comes close, back when he has been gone for a while.
      const near = Math.hypot(x - b.home.x, z - b.home.z); if (!b.fly && (b.there ? near > 17 && time - b.since > 11 + i * 3 : near < 8 + i)) { b.there = !b.there; b.fly = true; b.since = time; }
      let t = b.fly ? (time - b.since) / (2.6 + i * 0.35) : 0; if (b.fly && !(t >= 0 && t < 1)) { b.fly = false; b.since = time; t = 0; }
      const goal = b.there ? b.far : b.home; this.pose(i, b.fly ? (b.there ? b.home : b.far) : goal, goal, t, time, b, p, n);
    });
    // The rope below the beam of the hood swings a little.
    const L = 3.1, q = this.one * 3, line = Array.from({ length: ROPE + 1 }, (_, i): P3 => { const t = i / ROPE, k = t ** 1.5; return [k * 0.17 * Math.sin(time * 1.25 - t * 0.9), 7.72 + this.barn - L * t, -6.25 + k * 0.12 * Math.cos(time * 0.97 - t)]; }); let k = q;
    for (let i = 0; i < ROPE; i++) for (let j = 0; j < 4; j++) for (const [a, b] of [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]]) { const e = b * 1.5708, r = 0.014 + (a === ROPE ? 0.016 : 0), c = Math.cos(e), s = Math.sin(e); p[k] = line[a][0] + c * r; p[k + 1] = line[a][1]; p[k + 2] = line[a][2] - s * r; n[k] = c; n[k + 1] = 0; n[k + 2] = -s; k += 3; }
    const o = this.old; for (let i = 0, e = 0; i < p.length; i += 3, e += 4) { if (jump) d[e] = d[e + 1] = d[e + 2] = 0; else { const a = p[i] - o[i], c = p[i + 2] - o[i + 2]; d[e] = a * C - c * S; d[e + 1] = p[i + 1] - o[i + 1]; d[e + 2] = a * S + c * C; } o[i] = p[i]; o[i + 1] = p[i + 1]; o[i + 2] = p[i + 2]; }
    for (const a of [P, N, D]) a.needsUpdate = true;
  }
  private pose(i: number, a: Perch, b: Perch, t: number, time: number, bird: Bird, p: Float32Array, n: Float32Array) {
    const ya = a.y + (this.high.get(a) ?? 0), yb = b.y + (this.high.get(b) ?? 0); let x: number, y: number, z: number, yaw: number, pitch = 0, flap: number, span: number;
    if (bird.fly && t > 0) { const s = soft(t), arc = 4 * t * (1 - t); x = a.x + (b.x - a.x) * s; y = ya + (yb - ya) * s + arc * 1.7; z = a.z + (b.z - a.z) * s; yaw = Math.atan2(a.x - b.x, a.z - b.z); pitch = 0.35 * (1 - 2 * t); flap = 0.75 * Math.sin(time * 31 + i) + 0.15; span = 1; } else {
      // On the rail: a hop every few seconds, forwards or back, and a flick of the whole bird in between.
      const c = time / 2.3 + bird.seed, k = Math.floor(c), u = clamp((c - k) * 2.3 / 0.26), at_ = (k: number) => (hash(k, i, 5) - 0.5) * 1.5, s0 = at_(k - 1), s1 = at_(k), s = s0 + (s1 - s0) * u, dir = s1 > s0 ? 1 : -1; x = a.x + a.dx * s; z = a.z + a.dz * s; y = ya + 0.13 * 4 * u * (1 - u); yaw = Math.atan2(-a.dx * dir, -a.dz * dir) + 0.5 * Math.sin(k * 5 + i) * u; pitch = 0.16 + 0.07 * Math.sin(time * 2.1 + i * 2) ** 8; flap = -1.32; span = u < 1 ? 0.45 : 0.3; }
    const r = this.rest, cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), half = (this.one - this.wings) / 2;
    for (let j = 0; j < this.one; j += 3) {
      let X = r.p[j], Y = r.p[j + 1], Z = r.p[j + 2], U = r.n[j], V = r.n[j + 1], W = r.n[j + 2]; if (j >= this.wings) { const e = j < this.wings + half ? -1 : 1, l = X * span, c = Math.cos(flap), s = Math.sin(flap); X = e * (0.045 + l * c); Y = 0.162 + l * s; Z = Z - (1 - span) * 0.02 + (1 - span) * r.p[j] * 0.55; U = -e * s * V; V = c * V; }
      const q = Y * sx + Z * cx; Y = Y * cx - Z * sx; const v = V * sx + W * cx; V = V * cx - W * sx; const o = i * this.one + j; p[o] = x + X * cy + q * sy; p[o + 1] = y + Y; p[o + 2] = z - X * sy + q * cy; n[o] = U * cy + v * sy; n[o + 1] = V; n[o + 2] = -U * sy + v * cy;
    }
  }
}
const ROPE = 8;

// ---- The light at night: what the one bulb adds to the boards, the door and the snow before it.

const BULB: P3 = [0, 4.02, -5.45];
function shine(raw: Raw) {
  const warm = rgb(0xffb45e), light = (p: P3, n: P3) => { const d: P3 = [BULB[0] - p[0], BULB[1] - p[1], BULB[2] - p[2]], l = Math.hypot(...d), c = Math.max(0, (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / l), below = soft((d[1] / l + 0.12) / 0.5); return (2.1 * c * below) / (l * l + 0.35); };
  // On the snow: a copy of the drifts' own points, a finger's breadth higher, and from its lower edge on a flat sheet for the ground. It all fades out before it ends. The drifts come first, then the sheet, then the wall: whatever lies behind another one stays away, so nothing is lit twice.
  const SHEET = 0.1, UP = 0.02;
  const glow = (p: P3, n: P3): RGB => { const k = light(p, n) * 0.5 * (1 - soft((Math.hypot(p[0], p[2] + 5.4) - 3.5) / 4.2)); return [k, k * 0.6, k * 0.2]; }, lit = new Raw(12000), old = to; to = lit; heaps(); to = old;
  stand(raw, 'drape', 0, 0, 0, () => {
    const v = (i: number, j: number): P3 => [-7.7 + i * 1.1, SHEET, -4.9 - j * 0.96]; 
    for (let i = 0; i < lit.k; i += 9) {
      if (Math.hypot(lit.p[i], lit.p[i + 2] + 5.4) > 7.6) continue; type Q = [P3, P3]; const c = [i, i + 3, i + 6].map((j): Q => { const n: P3 = [lit.n[j], lit.n[j + 1], lit.n[j + 2]]; return [[lit.p[j] + n[0] * UP, lit.p[j + 1] + n[1] * UP, lit.p[j + 2] + n[2] * UP], n]; }), cut: Q[] = [];
      c.forEach((a, k) => { const b = c[(k + 1) % 3], u = a[0][1] - SHEET, v = b[0][1] - SHEET; if (u >= 0) cut.push(a); if (u * v < 0) { const f = u / (u - v), m = (k: 0 | 1): P3 => [a[k][0] + (b[k][0] - a[k][0]) * f, a[k][1] + (b[k][1] - a[k][1]) * f, a[k][2] + (b[k][2] - a[k][2]) * f]; cut.push([m(0), m(1)]); } });
      for (let k = 2; k < cut.length; k++) for (const [p, n] of [cut[0], cut[k - 1], cut[k]]) put(p, n, glow(p, n));
    }
    skin(Array.from({ length: 15 }, (_, i) => Array.from({ length: 9 }, (_, j) => v(i, j))), (i, j) => glow(v(i, j), [0, 1, 0]));
  });
  stand(raw, 'barn', 0, 0, 0, () => {
    const X = 17, Y = 11, z = -4.99, v = (i: number, j: number): P3 => [-4.68 + (i * 9.36) / X, 0.03 + (j * 4.35) / Y, z], c = (i: number, j: number): RGB => { const k = light(v(i, j), [0, 0, -1]) * (0.2 + 0.09 * hash(i, 3)); return [warm[0] * k, warm[1] * k * 0.93, warm[2] * k * 0.85]; };
    for (let i = 0; i < X; i++) for (let j = 0; j < Y; j++) quad(v(i + 1, j), v(i, j), v(i, j + 1), v(i + 1, j + 1), c(i + 1, j), c(i, j), c(i, j + 1), c(i + 1, j + 1)); at(...BULB, 0, () => turned([[0.005, -0.075], [0.04, -0.04], [0.034, 0.02], [0.01, 0.06]], 8, [3.2, 1.9, 0.8])); });
}

// ---- All of it together.

type Land = (x: number, z: number) => number | null;
/** How small the glass is drawn, so that the picture of lit rooms that all glass of the game has at night finds no window in it: this barn is dark. */
const TINY = 1 / 400;
/** One material: first what is there only in winter, then what is always there, then what is there only in summer. */
/** The sun shines through what is drawn with this, and a card has no dark side: the mark LEAF of scene/light.ts. */
function leafy(map: THREE.Texture, alphaTest: number) {
  const m = new THREE.MeshLambertMaterial({ map, alphaTest, side: THREE.DoubleSide, vertexColors: true }); m.defines = { LEAF: '' }; m.userData.frosted = true;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vShade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = 1.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShade;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  m.customProgramCacheKey = () => 'barn-leafy'; return m;
}
class Coat {
  cold: Raw; all: Raw; warm: Raw; constructor(size?: number, pictured = false) { this.cold = new Raw(300, pictured); this.all = new Raw(size, pictured); this.warm = new Raw(300, pictured); }
  mesh!: THREE.Mesh; private rest!: Float32Array; private size = 1;
  private shape() {
    const g = new THREE.BufferGeometry(), parts = [this.cold, this.all, this.warm], n = parts.reduce((s, r) => s + r.k, 0), { size } = this;
    for (const [name, q, w] of [['position', 'p', 3], ['normal', 'n', 3], ['color', 'c', 3], ['uv', 't', 2]] as const) { if (!this.all[q]) continue; const d = new Float32Array((n / 3) * w); let k = 0; for (const r of parts) { const l = (r.k / 3) * w; d.set(r[q]!.subarray(0, l), k); k += l; } if (name === 'position') { this.rest = d.slice(); if (size !== 1) for (let i = 0; i < n; i++) d[i] = d[i] * size + 1; } g.setAttribute(name, new THREE.BufferAttribute(d, w)); }
    return g;
  }
  /** bare: snow does not whiten it. */
  finish(make: (g: THREE.BufferGeometry) => THREE.Mesh, bare: boolean, size = 1) {
    this.size = size; this.mesh = make(this.shape()); if (size !== 1) { this.mesh.scale.setScalar(1 / size); this.mesh.position.setScalar(-1 / size); } if (bare) (this.mesh.material as THREE.Material).userData.frosted = true; this.season(true); return this.mesh;
  }
  /** Takes in what has been drawn since. */
  renew() { this.mesh.geometry.dispose(); this.mesh.geometry = this.shape(); this.season(true); }
  settle(base: Record<'barn' | 'shed', number>, ground: (x: number, z: number) => number, exact: (x: number, z: number) => number) {
    const a = this.mesh.geometry.attributes.position, d = a.array as Float32Array, q = this.rest, { size } = this, up = size === 1 ? 0 : 1; let from = 0;
    for (const r of [this.cold, this.all, this.warm]) { for (const f of r.feet) { const over = f.on === 'drape' ? ground : f.on === 'trace' ? exact : null, h = over ? 0 : f.on === 'land' ? ground(f.x, f.z) : f.on === 'spot' ? exact(f.x, f.z) : base[f.on as 'barn']; for (let i = from + f.from * 3; i < from + f.to * 3; i += 3) d[i + 1] = (q[i + 1] + (over ? over(q[i], q[i + 2]) : h)) * size + up; } from += r.k; }
    a.needsUpdate = true; this.mesh.geometry.computeBoundingSphere(); this.mesh.geometry.computeBoundingBox();
  }
  season(snow: boolean) { this.mesh.geometry.setDrawRange(snow ? 0 : this.cold.k / 3, (this.all.k + (snow ? this.cold.k : this.warm.k)) / 3); }
}
class Farm {
  readonly o = new THREE.Group(); private wood = new Coat(120000, true); private metal = new Coat(66000); private snow = new Coat(78000); private glass = new Coat(300); private steps = new Coat(300); private glow: Coat | null = null; private grass: Coat | null = null; private leaves: { mesh: THREE.Mesh; rest: Float32Array; ends: number[] } | null = null; private movers = new Movers(); private tips: { x: number; z: number; tips: P3[]; tree: boolean }[] = [];
  private cold = true; private key = ''; private base = { barn: 0, shed: 0 }; private ground: (x: number, z: number) => number = () => 0; private exact = this.ground; private rider: P2 = [99, 99]; private away = 0;
  constructor() {
    const { wood, metal, snow, glass, steps } = this; piece = 0; glazing = glass.all; barn(wood.all, metal.all); outbuildings(wood.all, metal.all); fences(wood.all, null); rake(metal.all); trail(metal.warm, true); straw(metal.cold);
    for (const [e, s, h, seed] of [[-67.5, 36.8, 11.5, 3], [-61.8, 35.6, 8.6, 5], [-80, 45, 13.8, 8]]) { const [x, z] = w(e, s), tips: P3[] = []; stand(wood.all, 'land', x, z, seed, () => cottonwood(h, seed, tips)); this.tips.push({ x, z, tips, tree: true }); }
    for (const [e, s, h] of [[-16.6, 0.2, 2.3], [-20.9, -20, 2.9], [-9.8, -21.4, 3.2]]) { const [x, z] = w(e, s), tips: P3[] = []; stand(wood.all, 'land', x, z, 0, () => shrub(h, e, tips)); this.tips.push({ x, z, tips, tree: false }); }
    const plain = (what: Made) => (g: THREE.BufferGeometry) => made([g], what), boards_ = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: timber(), color: new THREE.Color().setScalar(1.6), vertexColors: true, side: THREE.DoubleSide, roughness: 0.92, envMapIntensity: 0.8 })); m.castShadow = m.receiveShadow = true; m.userData.ownMap = true; return m; };
    this.o.add(wood.finish(boards_, false), metal.finish(plain('copper'), true), snow.finish(plain('stone'), false), glass.finish(plain('glass'), true, TINY), steps.finish((g) => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })), true), this.movers.mesh);
    // The way and the prints only take light from the snow they lie on, so they fit it in the sun, in the shade and at night.
    steps.mesh.renderOrder = 1;
    // The snow throws no shadow: the roofs and rails below it already do, and a low sun would draw every facet of a drift as a jagged edge on it.
    snow.mesh.castShadow = false;
  }
  private seen = 0;
  /** The snow comes one picture after the walls, so that neither of the two takes long, and in summer not at all. */
  private lay() { const { snow, steps } = this; fences(null, snow.all); winter(snow.all); trail(steps.all, false); prints(steps.all); for (const c of [snow, steps]) { c.renew(); c.settle(this.base, this.ground, this.exact); } }
  /** The light of the bulb, when it gets dark for the first time. */
  private bulb() {
    const glow = (this.glow = new Coat(12000)); shine(glow.all); this.o.add(glow.finish((g) => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, fog: false })), true)); glow.mesh.renderOrder = 2; glow.settle(this.base, this.ground, this.exact); return glow;
  }
  fit(land: Land) {
    const { x, y, z } = this.o.position, real = (u: number, v: number) => land(x + u * C - v * S, z + u * S + v * C); let key = '';
    const level = (p: P2[]) => { let s = 0; for (const q of p) { const h = real(...q); if (h === null) return null; s += h - y; key += h.toFixed(2); } return s / p.length; };
    const b = level(MAIN), s = level(STALL); if (b === null || s === null || level([w(-29, -19), w(-38, 29), w(35, -3), w(8, 48), w(-80, 45), w(-56, 1)]) === null) return; if (key === this.key) return; this.key = key;
    // Heights on a grid of two metres, so that thousands of points don't each ask the map.
    const X0 = -92, Z0 = -112, N = 90, M_ = 78, D = 2, grid = new Float32Array(N * M_).fill(NaN), g = (i: number, j: number) => { const k = clamp(j, 0, M_ - 1) * N + clamp(i, 0, N - 1); if (grid[k] !== grid[k]) grid[k] = (real(X0 + i * D, Z0 + j * D) ?? y) - y; return grid[k]; };
    this.ground = (u, v) => { const a = (u - X0) / D, c = (v - Z0) / D, i = Math.floor(a), j = Math.floor(c), p = a - i, q = c - j; return (g(i, j) * (1 - p) + g(i + 1, j) * p) * (1 - q) + (g(i, j + 1) * (1 - p) + g(i + 1, j + 1) * p) * q; };
    this.exact = (u, v) => (real(u, v) ?? y) - y;
    this.base = { barn: b - 0.06, shed: s - 0.02 }; this.settle();
  }
  private settle() { for (const c of [this.wood, this.metal, this.snow, this.glass, this.steps, this.glow, this.grass]) c?.settle(this.base, this.ground, this.exact); this.hang(); this.movers.barn = this.base.barn; for (const p of this.movers.perches()) this.movers.high.set(p, p.on === 'barn' ? this.base.barn : this.ground(p.x, p.z)); }
  visit(e: number, s: number, snow: boolean) { this.away = Math.hypot(e, s); this.rider = [e * C + s * S, -e * S + s * C]; if (snow === this.cold) return; this.cold = snow; if (!snow && !this.grass) this.green(); for (const c of [this.wood, this.metal]) c.season(snow); this.snow.mesh.visible = this.steps.mesh.visible = snow; if (this.grass) this.grass.mesh.visible = !snow; if (this.leaves) this.leaves.mesh.visible = !snow; }
  /** Puts the leaves of each plant at the height of its foot. */
  private hang() {
    if (!this.leaves) return; const { mesh, rest, ends } = this.leaves, a = mesh.geometry.attributes.position, d = a.array as Float32Array; let i = 0;
    ends.forEach((end, k) => { const h = this.ground(this.tips[k].x, this.tips[k].z); for (; i < end; i++) d[i * 3 + 1] = rest[i * 3 + 1] + h; }); a.needsUpdate = true; mesh.geometry.computeBoundingSphere(); mesh.geometry.computeBoundingBox();
  }
  /** Two crossed sprays on the end of every twig, with the leaf picture of the street trees. */
  private crowns() {
    const cards = new Cards(), tone: number[] = [], ends: number[] = [], v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    for (const [n, t] of this.tips.entries()) {
      const yaw = t.tree ? [3, 5, 8][n] : 0, cy = Math.cos(yaw), sy = Math.sin(yaw), mid = t.tips.reduce((s, p) => s + p[1], 0) / t.tips.length;
      t.tips.forEach(([a, y, b], i) => {
        const x = a * cy + b * sy, z = b * cy - a * sy, k = (t.tree ? 1.75 : 0.62) * (0.75 + 0.5 * hash(i, n, 41)), e = Math.atan2(z, x) + (hash(i, n, 42) - 0.5) * 1.6, way = v(Math.cos(e), 0.25 + 0.7 * hash(i, n, 43), Math.sin(e)).setLength(k);
        const side = v(-Math.sin(e), 0, Math.cos(e)).setLength(k * 0.46), other = way.clone().cross(side).setLength(k * 0.46), from = v(t.x + x, y, t.z + z).addScaledVector(way, -0.42), out = v(x, (y - mid) * 0.9 + 1.2, z).normalize(), q = 0.72 + 0.4 * hash(i, n, 44) + 0.05 * clamp((y - mid) / 3, -2, 2);
        for (const s of [side, other]) { cards.put(from, way, s, out, 1, 1, TWIGS[(i + n) % 3]); for (let j = 0; j < 6; j++) tone.push(q * 0.11, q * 0.2, q * 0.15); }
      });
      ends.push(tone.length / 3);
    }
    const g = cards.done(), mesh = new THREE.Mesh(g, leafy(leafPicture(SPRAY), 0.39));
    g.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3)); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.ownMap = true; this.leaves = { mesh, rest: (g.attributes.position.array as Float32Array).slice(), ends }; return mesh;
  }
  /** Summer: high grass along the walls and the rails, leaves on the cottonwoods. */
  private green() {
    // One card with a tuft, turned a little by chance, lit like the ground it grows on.
    const c = (this.grass = new Coat(24000, true)), tuft = (x: number, z: number, i: number, yaw: number, wide: number, tall: number) => {
      const a = yaw + (hash(i, 1) - 0.5) * 1.1, u = (Math.cos(a) * wide) / 2, v = (-Math.sin(a) * wide) / 2, flip = hash(i, 2) < 0.5 ? 1 : 0, lean = (hash(i, 3) - 0.5) * 0.25 * tall, n: P3 = [-v * 0.4, 0.92, u * 0.4], q = 0.85 + 0.35 * hash(i, 4), top: RGB = [q * 0.38, q * 0.43, q * 0.85], low = dim(top, 0.55), P: [P3, RGB, number, number][] = [[[x - u, -0.05, z - v], low, flip, 0], [[x + u, -0.05, z + v], low, 1 - flip, 0], [[x + u - v * lean, tall, z + v + u * lean], top, 1 - flip, 1], [[x - u - v * lean, tall, z - v + u * lean], top, flip, 1]];
      for (const k of [0, 1, 2, 0, 2, 3]) put(P[k][0], n, P[k][1], P[k][2], P[k][3]);
    };
    stand(c.all, 'drape', 0, 0, 0, () => {
      let i = 0; const around = (ring: P2[], skip: (x: number, z: number) => boolean) => ring.forEach((a, k) => { const b = ring[(k + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = (a[0] - b[0]) / l, yaw = Math.atan2(a[1] - b[1], b[0] - a[0]); for (let s = 0; s < l; s += 0.17) { const o = 0.12 + 0.95 * hash(++i, 3) ** 1.7, x = a[0] + ((b[0] - a[0]) * s) / l + nx * o, z = a[1] + ((b[1] - a[1]) * s) / l + nz * o; if (!skip(x, z)) tuft(x, z, i, yaw, 0.75 + 0.5 * hash(i, 5), clamp(0.78 + 0.45 * wave(x * 0.9, z * 0.9, 4) - o * 0.3, 0.24, 1.15)); } });
      around(MAIN, (x, z) => z < -4.8 && (Math.abs(x + 0.1) < 2.1 || Math.abs(x + 7.5) < 0.9)); around(STALL, (x, z) => x > -18.3 && z < 12.2);
      for (const f of FENCES) along(f, 0.3, (x, z, yaw) => { i++; const X = x + (hash(i, 8) - 0.5) * 1.1, Z = z + (hash(i, 9) - 0.5) * 1.1; tuft(X, Z, i, yaw + 1.57, 0.7 + 0.5 * hash(i, 5), clamp(0.55 + 0.35 * wave(X * 0.8, Z * 0.8, 2), 0.2, 0.95)); });
    });
    this.o.add(c.finish((g) => { const m = new THREE.Mesh(g, leafy(meadow(), 0.36)); m.receiveShadow = m.userData.ownMap = true; return m; }, true), this.crowns()); this.settle();
  }
  move(time: number, night: number) { if (this.cold && this.seen < 2 && this.seen++) this.lay(); if (this.away < 220) this.movers.move(time, ...this.rider); this.movers.mesh.visible = this.away < 260; const dark = night > 0.03; if (!dark && !this.glow) return; const g = (this.glow ?? this.bulb()).mesh; g.visible = dark; if (dark) (g.material as THREE.MeshBasicMaterial).color.setScalar(night); }
}

const thin = (a: P2, b: P2, r = 0.09): P2[] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = ((b[1] - a[1]) / l) * r, v = ((a[0] - b[0]) / l) * r; return [[a[0] + u, a[1] + v], [b[0] + u, b[1] + v], [b[0] - u, b[1] - v], [a[0] - u, a[1] - v]]; };

export default [{
  name: 'Steamboat Barn', lat: 40.4642036, lon: -106.8196936, look: LOOK,
  // The outlines of the map in the place of the two buildings. Then three places where the city would plant a tree that neither the scan nor the aerial shows: through the roof on the shady side, in the field in front, and where the bushes stand in the north-west.
  spots: [[-2.4, -1.3, 4], [-20.5, 10.3, 4], [8.6, 0.6, 5.5], [6.6, -35.1, 7], [26.5, -8.3, 6]],
  body: [MAIN, STALL, ...FENCES.flatMap((f) => f.slice(1).map((b, i) => thin(f[i], b))), thin(FENCES[1][4], [FENCES[1][4][0] + 3.7 * Math.cos(SWING), FENCES[1][4][1] - 3.7 * Math.sin(SWING)]), ([[-1.6, -0.3], [1.6, -0.3], [1.6, 0.9], [-1.6, 0.9]] as P2[]).map(([x, z]): P2 => [RAKE[0] + x * Math.cos(2.1) + z * Math.sin(2.1), RAKE[1] - x * Math.sin(2.1) + z * Math.cos(2.1)])],
  build() { const f = new Farm(); f.o.userData.farm = f; return f.o; },
  fit(o, land) { (o.userData.farm as Farm).fit(land); },
  visit(o, _time, _night, x, z, world) { (o.userData.farm as Farm).visit(x, z, !!world.region.snow); return false; },
  move(o, time, night) { (o.userData.farm as Farm).move(time, night); },
}] satisfies Landmark[];
