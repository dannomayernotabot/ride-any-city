import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { firs, hash, vapour } from '../../../src/landmarks/outdoors';
import { group, type P2, type P3 } from '../../../src/landmarks/kit';

// Fish Creek Falls. The places of the falls, the bridge, the paths and the creek are from OpenStreetMap, the course and the width of the water
// from freely licensed pictures taken at the overlook and at the bridge. The drop is the published 280 feet.
// The falls look to the northwest. Seen from the overlook x runs to the left, z away into the hill, and heights begin at the pool.

type Land = (x: number, z: number) => number | null;
type Ground = (x: number, z: number) => number;
const LOOK = 307;
const clamp = (v: number) => Math.min(1, Math.max(0, v)), soft = (t: number) => t * t * (3 - 2 * t), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ramp = (a: number, b: number, v: number) => soft(clamp((v - a) / (b - a)));
/** Even noise between 0 and 1. */
function grain(x: number, y: number, s: number) {
  const i = Math.floor(x), j = Math.floor(y), a = soft(x - i), b = soft(y - j), p = hash(i, j, s), q = hash(i + 1, j, s), r = hash(i, j + 1, s), t = hash(i + 1, j + 1, s);
  return p + (q - p) * a + (r - p) * b + (p - q - r + t) * a * b;
}
/** Broken plates of rock: how far each stands out and how it leans, the crack around it, and its number. */
const plate_ = { out: 0, crack: 0, id: 0 }, cells = new Map<number, Float32Array>();
function plates(u: number, v: number, s: number) {
  let t = cells.get(s);
  if (!t) cells.set(s, (t = new Float32Array(128 * 128 * 6)));
  const i = Math.floor(u), j = Math.floor(v);
  let a = 9, b = 9, best = 0, du = 0, dv = 0;
  for (let y = j - 1; y <= j + 1; y++) for (let x = i - 1; x <= i + 1; x++) {
    const o = ((y & 127) * 128 + (x & 127)) * 6;
    if (!t[o + 5]) { for (let k = 0; k < 5; k++) t[o + k] = hash(x, y, s + k); t[o + 5] = 1; }
    const p = u - x - t[o], q = v - y - t[o + 1], d = p * p + q * q;
    if (d < a) { b = a; a = d; best = o; du = p; dv = q; } else if (d < b) b = d;
  }
  const id = t[best + 2];
  plate_.id = id; plate_.crack = Math.sqrt(b) - Math.sqrt(a);
  plate_.out = id - 0.5 + du * (t[best + 3] - 0.5) * 1.5 + dv * (t[best + 4] - 0.5) * 1.7;
  return plate_;
}
/** Reads a table at a value of its first column. */
function read(t: number[][], v: number, k: number) {
  let i = 1;
  while (i < t.length - 1 && t[i][0] < v) i++;
  const a = t[i - 1], b = t[i];
  return mix(a[k], b[k], clamp((v - a[0]) / (b[0] - a[0])));
}

/** From the pool to the lip: 280 feet. */
const LIP = 85;
/** The water: height, middle, half its width, how far back. A notch high on the right, a veil that widens, a ledge a little below the middle, then a fan over black blocks that drifts to the right. */
const COURSE = [[-4, -6, 7.8, -47], [-0.8, -5.8, 8.2, -45.6], [0.2, -5.7, 8.3, -44.2], [1.5, -5.4, 8.5, -41], [4, -5, 8.8, -37.8], [10, -3.4, 9.3, -33.6], [17, -1, 9.3, -30], [24, 1.2, 8.8, -27.2], [31, 2.4, 7.9, -24.8], [36, 2.6, 7, -22.6], [38.4, 2.5, 7, -20], [40, 2.3, 7.3, -15], [42, 2.1, 7.5, -12.4], [48, 1.7, 8.2, -10.2], [56, 1.2, 8.3, -7.6], [65, 0.6, 7.2, -4.8], [73, 0.2, 5.3, -2], [79, -1.6, 3.7, 0.4], [82.5, -3.2, 2.7, 2.2], [84.2, -4, 2.4, 3.8], [85, -4.3, 2.3, 6.6]];
/** The tables of depth begin at the point on the map. The fall stands so far in front of it, where the floor of the valley is level and holds the pool. */
const FORWARD = -11;
const LOW = -4, FINE = 8, LINE = new Float32Array(90 * FINE * 4);
for (let i = 0; i < 90 * FINE; i++) for (let k = 1; k < 4; k++) LINE[i * 4 + k] = read(COURSE, LOW + i / FINE, k) + (k === 3 ? FORWARD : 0);
/** Middle (1), half the width (2) and depth (3) of the fall at a height. */
const course = (h: number, k: number) => { const t = Math.max(0, Math.min(89 * FINE - 0.01, (h - LOW) * FINE)), i = Math.floor(t), f = t - i, o = i * 4 + k; return LINE[o] + (LINE[o + 4] - LINE[o]) * f; };
/** The water does not keep to a smooth line: half its width on one side (-1, 1), here wider, there parted by rock. */
const edge = (h: number, side: number) => course(h, 2) * (0.76 + 0.46 * grain(h / 4.6, side * 3, 94) + 0.12 * (grain(h / 1.4, side * 3, 95) - 0.5));
/** The edge of the cliff from right to left: a crag that stands forward, a gully full of firs, the notch, and the long wall on the left. */
const CREST = [[-104, 38], [-90, 47], [-76, 57], [-66, 64], [-57, 70], [-50, 76], [-44, 82], [-36, 84], [-31, 80], [-25, 76], [-20, 80], [-14, 88], [-9.5, 90], [-7.4, 87.5], [-6.6, 85.4], [-2, 85.4], [-1, 87.5], [2, 90], [8, 94], [15, 95], [21, 92.5], [28, 90], [33, 84], [42, 80], [49, 75], [58, 69], [68, 62], [76, 56], [90, 46], [104, 37]];
/** How far forward the wall stands at a height, beside the water. */
const FRONT = [[-12, -39], [0, -37], [10, -34.5], [20, -31.5], [30, -28], [40, -23.5], [50, -18.5], [60, -14], [70, -9.5], [80, -5], [90, -1], [97, 2]];
/** Fish Creek, along the lowest ground beside its line on the map: x, z and half its width. Below the pool, under the bridge and on to the bend beyond it; and above the lip. */
const BELOW = [[-5.6, -62, 3.2], [-5.2, -67, 3.3], [-5.3, -73, 3.6], [-7, -78.5, 3.6], [-9.8, -84, 3.6], [-7, -95.4, 3.8], [-11.5, -108.9, 3.8], [-18.6, -122, 3.8], [-30.3, -131.5, 3.7], [-45, -143, 3.5], [-60, -154.8, 3.3], [-72, -164.6, 3.2], [-80.9, -173.4, 3], [-93, -179.5, 2.9], [-107.8, -182.4, 2.7], [-128.3, -186.8, 2.5], [-139, -196, 2.3], [-150, -206.5, 2.1]];
const ABOVE = [[-4.3, -5.4, 2.3], [-4, 5, 2.4], [-1.5, 18, 2.4], [1.8, 31, 2.4], [6.5, 52, 2.3], [10.6, 72, 2.5], [14.5, 95, 2.3], [17.4, 118, 2.4], [12.6, 147, 2.2], [16, 172, 2.2], [26, 189, 2], [39, 206, 1.8]];
/** The pool at the foot: middle and half sizes. */
const POND = { x: -5.2, z: -59.6, w: 8.8, d: 5.9 }, MOUTH = 4.72;
const rim = (a: number) => 1 + 0.09 * Math.sin(3 * a + 1) + 0.06 * Math.sin(5 * a + 0.4);
/** Paths that stay open. */
const PATHS: P2[][] = [
  [[-21, -117], [-25, -119], [-37, -124], [-59, -131], [-66, -136], [-105, -150], [-115, -155], [-130, -150], [-110, -143], [-112, -134], [-140, -126], [-141, -114], [-103, -107], [-82, -81], [-133, -68], [-114, -10], [-104, 27], [-127, 37], [-153, 24], [-168, 29], [-209, 70]],
  [[-138, -245], [-118, -228], [-97, -216], [-77, -201], [-69, -196], [-56, -178], [-50, -165], [-43, -152], [-34, -145], [-22, -137], [-18, -130], [-16, -127]],
  [[-44, -223], [-33, -226], [-19, -224], [-7, -227], [2, -235], [10, -248]], [[-44, -223], [-37, -217], [-27, -207], [-13, -195], [-9, -188], [-7, -182], [0, -176]], [[-9, -188], [-2, -185], [6, -180], [10, -176]],
];

const rgb = (c: number): P3 => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
const PALE = rgb(0xa39a90), DARK = rgb(0x5a534d), RUST = rgb(0x95643f), WET = rgb(0x2b2b2f), LICHEN = rgb(0x8d8a5c), MOSS = rgb(0x4a5a30), FLOOR = rgb(0x55613a), GRAVEL = rgb(0x6f675c), MEADOW = rgb(0x8c9160);
const between = (a: P3, b: P3, t: number): P3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** All stone and timber: one kind of material, each with its own painted picture. */
const skin = (map: THREE.Texture, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, envMapIntensity: 0.8, ...more });
function canvas(w: number, h: number, wrap: boolean, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = w; c.height = h; g.lineCap = 'round'; g.lineJoin = 'round'; draw(g);
  const t = new THREE.CanvasTexture(c);
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Stands in for a mesh and its picture until they are ready. The game prepares its shaders from the first things it sees, so nothing may be missing. */
const blank = () => canvas(4, 4, true, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4); });
const nothing = () => { const g = new THREE.BufferGeometry(); for (const [name, k] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as [string, number][]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(k * 3), k)); return g; };

// ---- Rock

/** Broken rock without a seam: patches of light and dark, steep joints with a bright edge, short cross cracks, and grain. */
const rockPicture = () => canvas(1024, 1024, true, (g) => {
  g.fillStyle = 'rgb(196,194,191)'; g.fillRect(0, 0, 1024, 1024);
  /** Draws something of a size around a place, and again beyond every edge that it crosses. */
  const round = (x: number, y: number, r: number, f: () => void) => { for (const u of [x - 1024, x, x + 1024]) for (const v of [y - 1024, y, y + 1024]) if (u > -r && u < 1024 + r && v > -r && v < 1024 + r) { g.save(); g.translate(u, v); f(); g.restore(); } };
  // Flakes that lean, each with its own shade.
  for (let i = 0; i < 210; i++) {
    const x = hash(i, 1, 201) * 1024, y = hash(i, 2, 201) * 1024, r = 26 + hash(i, 3, 201) ** 2 * 120, n = 5, k = hash(i, 4, 201);
    round(x, y, r * 1.5, () => { g.rotate(-0.35 + (hash(i, 5, 201) - 0.5) * 0.5); g.beginPath(); for (let q = 0; q < n; q++) { const a = (q / n) * 6.283 + hash(i, q, 202) * 0.9, e = r * (0.6 + hash(i, q, 203) * 0.5); g.lineTo(Math.cos(a) * e * 0.62, Math.sin(a) * e * 1.35); } g.closePath(); g.fillStyle = k < 0.55 ? `rgba(58,54,52,${(0.07 + k * 0.22).toFixed(2)})` : `rgba(255,250,240,${(0.05 + (k - 0.55) * 0.42).toFixed(2)})`; g.fill(); });
  }
  // Joints: a dark line, and beside it the edge that catches the light.
  for (let i = 0; i < 120; i++) {
    const long = i < 46, x = hash(i, 6, 201) * 1024, y = hash(i, 7, 201) * 1024, l = long ? 170 + hash(i, 8, 201) * 250 : 40 + hash(i, 8, 201) * 90, a = (long ? 1.86 : 0.35) + (hash(i, 9, 201) - 0.5) * 0.7, steps = 9, p: P2[] = [];
    for (let q = 0; q <= steps; q++) { const t = q / steps - 0.5; p.push([Math.cos(a) * l * t + (hash(i, q, 204) - 0.5) * l * 0.09, Math.sin(a) * l * t + (hash(i, q, 205) - 0.5) * l * 0.06]); }
    round(x, y, l * 0.6, () => { for (const [dx, c, w] of [[2.4, 'rgba(255,250,240,.36)', 2], [0, 'rgba(36,32,30,.38)', long ? 3 : 1.7]] as [number, string, number][]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (const [u, v] of p) g.lineTo(u + dx, v + dx * 0.4); g.stroke(); } });
  }
  for (let i = 0; i < 3600; i++) { const k = hash(i, 10, 201), w = 1.5 + hash(i, 11, 201) * 5; g.fillStyle = k < 0.55 ? 'rgba(34,31,30,.2)' : 'rgba(255,252,245,.2)'; g.fillRect(hash(i, 12, 201) * 1022, hash(i, 13, 201) * 1020, w, 1.2 + hash(i, 14, 201) * 4); }
});

const COLS: number[] = [];
for (let x = -104; x < 104.01; x += Math.abs(x) < 18 ? 0.8 : Math.abs(x) < 34 ? 1.25 : Math.abs(x) < 52 ? 2 : 4) COLS.push(x);
const FACE = 54, BACK = 11, ROWS = FACE + BACK, DEEP = 184;
/** The rock before it meets the ground: places in heights above the pool, and colours. */
function rock() {
  const n = COLS.length, at = new Float32Array(n * ROWS * 3), tone = new Float32Array(n * ROWS * 3);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < n; i++) {
    const x0 = COLS[i], o = (j * n + i) * 3, wide = Math.abs(x0), flank = ramp(34, 60, wide), top = read(CREST, x0, 1) + ((grain(x0 / 6.5, 2.5, 5) - 0.5) * 4.6 + (grain(x0 / 2.4, 3, 5) - 0.5) * 1.3) * ramp(3.6, 9, Math.abs(x0 + 4.3)), foot = -5 + ramp(8, 62, x0) * 19 + ramp(-10, -40, x0) * 13 + ramp(-40, -80, x0) * 14;
    let x = x0, h = top, z = 0;
    const f = Math.min(1, j / (FACE - 1)) ** 1.12;
    h = mix(foot, top, f);
    const off = Math.abs(x - course(h, 1)) - course(h, 2), dry = ramp(-0.4, 3.1, off + (grain(h / 5, x < 0 ? 1 : 9, 7) - 0.5) * 2.4);
    // The walls: large broken faces, plates on them that lean this way and that, and ledges where the snow stays.
    let wall = read(FRONT, h, 1) + FORWARD - (top - h) * 0.5 * flank - 6 * ramp(14, 44, x) - 14 * ramp(-25, -32, x) * (1 - ramp(-47, -60, x)) + 3 * ramp(-14, -22, x) * (1 - ramp(-26, -31, x));
    wall += (grain(x / 12 + 4, h / 55, 1) - 0.5) * 6 + plates((x + h * 0.12) / 10.5, (h - x * 0.3) / 21, 51).out * 7.5 * ramp(1, 6, off);
    const step = (h + grain(x / 8, h / 30, 3) * 13) / 11.5, up = step - Math.floor(step);
    wall += (Math.floor(step) + ramp(0, 0.17, up) - step) * 5.4 * (1 - 0.6 * flank);
    // Toward the sides the plates grow, so that the wider net can still draw them.
    const big = plates((x + h * 0.24) / 4.1 / (1 + flank * 1.6), (h - x * 0.2) / 7.6, 11), id = big.id, crack = big.crack;
    let rough = big.out * 3.1 - (crack < 0.09 ? -0.8 : 0);
    const small = plates((x + h * 0.15) / 1.7, h / 2.7, 21);
    rough += small.out * 0.75 * (1 - flank);
    rough *= 1 - 0.7 * ramp(top - 8, top - 1, h);
    z = mix(course(h, 3) + rough * 0.42 + 0.6, wall + rough, dry);
    const back = j - FACE + 1;
    // The wooded top runs back until the hill has caught up with it.
    if (back > 0) { const t = back / BACK; z += 1.4 + t ** 1.75 * (DEEP - z); x += (grain(x / 6, t * 9, 31) - 0.5) * 2 * ramp(100, 84, wide); }
    at[o] = x; at[o + 1] = h; at[o + 2] = z;
    const t = grain(x / 7, h / 9, 41), dull = 0.84 + 0.36 * id, streak = ramp(0.62, 0.92, grain(x / 1.2, h / 22, 42) * 0.75 + grain(x / 9, h / 34, 43) * 0.36) * (x < 0 ? 0.8 : 0.5), wet = (1 - ramp(0.4, 4.2, off)) * (back > 0 ? 0 : 1), old = ramp(0.6, 0.85, grain(x / 3.1, h / 3.6, 44)) * 0.45;
    for (let k = 0; k < 3; k++) {
      let c = mix(DARK[k], PALE[k], t) * dull * (0.88 + 0.26 * small.id);
      c = mix(c, RUST[k], streak * 0.55); c = mix(c, LICHEN[k], old * ramp(30, 70, h)); c = mix(c, WET[k], wet * 0.84);
      if (crack < 0.1 && back <= 0) c *= 0.55;
      tone[o + k] = c;
    }
  }
  const ROUND = [-2, 0, 2, 0, 0, 2, -4, 1, 4, 1, -7, 0, 7, 0, 0, 6];
  // Whatever lies deeper than what is around it gets less of the sky: cracks, corners and the cleft of the falls.
  for (let j = 0; j < FACE; j++) for (let i = 0; i < n; i++) {
    let sum = 0, all = 0;
    for (let q = 0; q < 16; q += 2) { const u = i + ROUND[q], v = j + ROUND[q + 1]; if (u < 0 || u >= n || v >= FACE) continue; sum += at[(v * n + u) * 3 + 2]; all++; }
    const o = (j * n + i) * 3, deep = at[o + 2] - sum / (all || 1), k = 1.12 - 0.62 * ramp(-0.6, 3.2, deep) + 0.3 * ramp(-0.4, -2.4, deep);
    for (let e = 0; e < 3; e++) tone[o + e] *= k;
  }
  return { n, at, tone };
}

/** A boulder with flat broken sides. */
function boulder(seed: number, fine: boolean): Float32Array {
  const g = new THREE.IcosahedronGeometry(1, fine ? 1 : 0), p = g.attributes.position.array as Float32Array, cuts: number[] = [], tip = (hash(seed, 9, 54) - 0.5) * 1.5;
  for (let i = 0; i < 6; i++) { const a = hash(seed, i, 51) * 6.283, y = hash(seed, i, 52) * 1.7 - 0.6, r = Math.sqrt(Math.max(0, 1 - y * y)); cuts.push(Math.cos(a) * r, y, Math.sin(a) * r, 0.5 + hash(seed, i, 53) * 0.35); }
  for (let i = 0; i < p.length; i += 3) {
    for (let k = 0; k < cuts.length; k += 4) { const d = p[i] * cuts[k] + p[i + 1] * cuts[k + 1] + p[i + 2] * cuts[k + 2] - cuts[k + 3]; if (d > 0) for (let e = 0; e < 3; e++) p[i + e] -= cuts[k + e] * d; }
    p[i + 1] *= 0.8;
    // Each lies on another side.
    const c = Math.cos(tip), q = Math.sin(tip), y = p[i + 1]; p[i + 1] = y * c - p[i + 2] * q; p[i + 2] = y * q + p[i + 2] * c;
  }
  g.dispose();
  return p;
}

// ---- The creek

interface Bed { x: number; z: number; y: number; w: number; nx: number; nz: number; run: number }
/** A smooth line through the points of a creek: middle, half the width, and across which way. */
function smooth(line: number[][]): Bed[] {
  const out: Bed[] = [];
  let run = 0;
  for (let k = 0; k + 1 < line.length; k++) {
    const a = line[k], b = line[k + 1], e = line[Math.max(0, k - 1)], g = line[Math.min(line.length - 1, k + 2)], n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (Math.hypot(a[0] + 10, a[1] + 90) < 60 ? 2.2 : 3.6)));
    for (let i = 0; i < n || (k + 2 === line.length && i === n); i++) {
      const f = i / n, on = (c: number) => 0.5 * (2 * a[c] + (b[c] - e[c]) * f + (2 * e[c] - 5 * a[c] + 4 * b[c] - g[c]) * f * f + (3 * a[c] - e[c] - 3 * b[c] + g[c]) * f ** 3), x = on(0), z = on(1), last = out.at(-1);
      if (last) run += Math.hypot(x - last.x, z - last.z);
      out.push({ x, z, y: 0, w: on(2) * (0.88 + 0.24 * grain(run / 6, 3, 119)), nx: 0, nz: 0, run });
    }
  }
  out.forEach((p, i) => { const q = out[Math.min(i + 1, out.length - 1)], r = out[Math.max(i - 1, 0)], l = Math.hypot(q.x - r.x, q.z - r.z) || 1; p.nx = -(q.z - r.z) / l; p.nz = (q.x - r.x) / l; });
  return out;
}
const DOWN = smooth(BELOW), UP = smooth(ABOVE), BRIDGE: P2 = [-18.6, -122];
/** Below the bridge the shores stay low. */
const open = (p: { x: number; z: number }) => ramp(4, 11, Math.hypot(p.x - BRIDGE[0], p.z - BRIDGE[1]));
/** At its far ends the creek sinks away under stones and willows: 0 there, 1 everywhere else. */
const lasts = (p: Bed, all: Bed[]) => ramp(2, 17, all[all.length - 1].run - p.run);
interface Water { pool: number; down: Bed[]; up: Bed[] }
/** Heights: the pool lies level on the flattest place of the valley, and from there the water always falls. */
function levels(ground: Ground): Water {
  // Level with the floor of the valley: at the sides the ground itself is the shore, and only toward the creek a low sill holds the water.
  const some: number[] = [];
  for (const k of [0, 0.3, 0.55, 0.8]) for (let a = 0; a < 6.28; a += 0.4) some.push(ground(POND.x + Math.cos(a) * POND.w * k, POND.z + Math.sin(a) * POND.d * k));
  const pool = some.sort((a, b) => a - b)[Math.floor(some.length * 0.62)] + 0.08;
  const over = (p: Bed, w: number) => Math.max(ground(p.x, p.z) + 0.22, Math.min(ground(p.x + p.nx * w, p.z + p.nz * w), ground(p.x - p.nx * w, p.z - p.nz * w)) + 0.12);
  const down = DOWN.map((p) => ({ ...p })), up = UP.map((p) => ({ ...p }));
  let y = -Infinity;
  for (let i = down.length - 1; i >= 0; i--) { const p = down[i]; y = p.y = Math.max(y + 0.03, over(p, p.w * 0.8)); }
  // Out of the pool over a low sill of blocks.
  for (const p of down) { const out = Math.hypot(p.x - POND.x, p.z - POND.z); if (out < 20) p.y = Math.min(pool - 0.02, Math.max(p.y, mix(pool - 0.02, p.y, ramp(5.6, 11, out)))); }
  // Above the lip the ground of the game lies lower than the real one. The creek bed goes back almost level until the hill reaches it.
  for (const p of up) p.y = Math.max(pool + LIP + 0.05 - Math.max(0, p.run - 6) * 0.055, over(p, p.w));
  for (const all of [down, up]) for (const p of all) { const k = lasts(p, all); p.y -= (1 - k) * 1.5; p.w *= 0.45 + 0.55 * k; }
  return { pool, down, up };
}
/** The nearest point of a creek. */
const nearest = (bed: Bed[], x: number, z: number) => { let best = bed[0], d = Infinity; for (const p of bed) { const e = (p.x - x) ** 2 + (p.z - z) ** 2; if (e < d) { d = e; best = p; } } return best; };

interface Stone { x: number; z: number; r: number; /** Height above the pool, or on the ground there. */ h?: number; kind: number; turn: number; /** Lies in the water. */ wet: boolean }
/** Black blocks that part the lower fall: height, place across it, size. */
const BLOCKS = [[33, 0.82, 1.5], [28.5, -0.7, 2.2], [23, 0.2, 1.8], [17.5, 0.8, 3.1], [13, -0.62, 2.7], [7.5, 0.3, 2.1], [4.5, 0.95, 3], [2.6, -0.4, 1.8]];
const STONES: Stone[] = [];
{
  const put = (x: number, z: number, r: number, wet: boolean, h?: number) => STONES.push({ x, z, r, h, wet, kind: Math.floor(hash(STONES.length, 61) * 5), turn: hash(STONES.length, 62) * 6.283 });
  for (const [h, a, r] of BLOCKS) put(course(h, 1) + a * course(h, 2), course(h, 3) - r * 0.32, r, true, h - r * 0.45);
  // The shore of the pool, with a gap where the creek leaves it, and the heaps at the foot of both walls.
  for (let i = 0; i < 34; i++) {
    const a = 2.9 + (i / 33) * 3.7, way = Math.abs(a - MOUTH), k = rim(a) * (way < 0.34 ? 0.98 + hash(i, 63) * 0.5 : 1.06 + hash(i, 63) * 0.24), r = way < 0.34 ? 0.3 + hash(i, 64) ** 1.4 * 1.1 : 0.75 + hash(i, 64) ** 1.6 * 1.6;
    put(POND.x + Math.cos(a) * POND.w * k, POND.z + Math.sin(a) * POND.d * k, r, way < 0.34);
  }
  for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1; put((s > 0 ? 4 : -14.5) + s * hash(i, 65) * 13, -53 + hash(i, 66) * 13, 0.8 + hash(i, 67) ** 1.5 * 2.2, false); }
  for (const [bed, many, seed] of [[DOWN, 100, 0], [UP, 36, 500]] as [Bed[], number, number][]) for (let i = 0; i < many; i++) {
    const e = i + seed, t = ((i + hash(e, 60)) / many) ** (seed ? 1 : 1.25), p = bed[Math.min(bed.length - 1, 4 + Math.floor(t * (bed.length - 4)))], mid = i % 5 === 0 && lasts(p, bed) > 0.5, side = i % 2 ? 1 : -1, w = mid ? (hash(e, 65) - 0.5) * p.w : side * (p.w + 0.1 + hash(e, 66) ** 1.6 * 3);
    if (Math.hypot(p.x - BRIDGE[0], p.z - BRIDGE[1]) < 6.5) continue;
    put(p.x + p.nx * w, p.z + p.nz * w, mid ? 0.4 + hash(e, 67) ** 1.6 * 1.05 : 0.42 + hash(e, 67) ** 2.4 * (seed ? 0.9 : 1.5), mid);
  }
  // At both ends the creek sinks into the ground. Stones lie right where it goes under, close together across it, and a few more beyond.
  for (const bed of [DOWN, UP]) for (let i = 0; i < 12; i++) {
    const end = bed[bed.length - 1].run, run = end - (i < 9 ? 12.6 + (hash(i, 68) - 0.5) * 4.6 : 2 + hash(i, 68) * 8), k = Math.max(1, bed.findIndex((p) => p.run >= run)), a = bed[k - 1], b = bed[k], f = (run - a.run) / (b.run - a.run), e = (i < 9 ? (i + 0.5) / 4.5 - 1 + (hash(i, 69) - 0.5) * 0.2 : (hash(i, 69) - 0.5) * 2) * 1.12 * b.w;
    put(mix(a.x, b.x, f) + b.nx * e, mix(a.z, b.z, f) + b.nz * e, (i < 9 ? 0.66 : 0.4) + hash(i, 70) ** 1.4 * 0.75, false);
  }
}

// ---- Water and ice

/** Left a strip of white, then the grain of ice, which only runs downward, so that it stands still while the picture moves; right the falling strands. */
const strands = (cold: boolean) => canvas(1024, 1024, true, (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 1024);
  for (let x = 64, i = 0; x < 508; i++) { const w = 1 + Math.floor(hash(i, 71) * 5), v = 208 + hash(i, 72) * 47 - (hash(i, 73) < 0.12 ? 40 : 0); g.fillStyle = `rgb(${v - 10},${v - 2},${Math.min(255, v + 6)})`; g.fillRect(x, 0, w, 1024); x += w; }
  g.save(); g.beginPath(); g.rect(64, 0, 444, 1024); g.clip();
  for (let i = 0; i < 900; i++) {
    // Rows of icicles: dark between them, white on them, and all of a row begin at one hem.
    const row = Math.floor(hash(i, 88) * 46), x = 64 + hash(row, 89) * 444 + (hash(i, 90) - 0.5) * 96, y = hash(row, 91) * 1024 + Math.abs(x - 64 - hash(row, 89) * 444) * 0.5 + (hash(i, 92) - 0.5) * 16, l = 24 + hash(i, 93) ** 1.4 * 120, w = 1.6 + hash(i, 94) * 3.6;
    g.fillStyle = i % 3 ? `rgba(255,255,255,${(0.35 + hash(i, 95) * 0.5).toFixed(2)})` : 'rgba(96,142,172,.4)';
    for (const o of y + l > 1024 ? [0, -1024] : [0]) { g.beginPath(); g.moveTo(x - w, y + o); g.quadraticCurveTo(x - w * 0.5, y + o + l * 0.6, x, y + o + l); g.quadraticCurveTo(x + w * 0.5, y + o + l * 0.6, x + w, y + o); g.fill(); }
  }
  g.restore();
  g.save(); g.beginPath(); g.rect(512, 0, 314, 1024); g.clip();
  g.fillStyle = 'rgba(236,244,251,.62)'; g.fillRect(512, 0, 314, 1024);
  for (let i = 0; i < 560; i++) {
    const bunch = Math.floor(hash(i, 74) * 13), x = 512 + ((bunch + 0.5) / 13) * 314 + (hash(i, 75) + hash(i, 76) - 1) * 34, y = hash(i, 77) * 1024, veil = i < 120, l = 60 + hash(i, 78) ** 1.6 * 420, w = 1.2 + hash(i, 79) ** 2 * 6, a = veil ? 0.2 : 0.3 + hash(i, 80) * 0.6, d = (hash(i, 81) - 0.5) * 22;
    g.fillStyle = `rgba(${236 + hash(i, 82) * 19},${244 + hash(i, 83) * 11},252,${a.toFixed(2)})`;
    for (const o of y + l > 1024 ? [0, -1024] : [0]) { g.beginPath(); g.moveTo(x, y + o); g.quadraticCurveTo(x + w * (veil ? 5 : 1), y + o + l * 0.8, x + d + w * 0.5, y + o + l); g.quadraticCurveTo(x + d - w * (veil ? 5 : 1), y + o + l * 0.7, x, y + o); g.fill(); }
  }
  // Clots of foam, so that falling water is no comb of lines.
  for (let i = 0; i < 420; i++) { const y = hash(i, 84) * 1024, r = 2 + hash(i, 85) * 9; g.fillStyle = `rgba(255,255,255,${(0.16 + hash(i, 86) * 0.4).toFixed(2)})`; g.beginPath(); g.ellipse(516 + hash(i, 87) * 306, y, r * 0.6, r * 1.5, 0, 0, 7); g.fill(); }
  g.restore();
  if (cold) {
    // The snowed-over creek as it looks from above: here and there the ice is open, with a rim of glazed ice, and the dark water runs below.
    g.fillStyle = '#fff'; g.fillRect(832, 0, 192, 1024);
    [[46, 170], [262, 84], [384, 226], [648, 104], [786, 176]].forEach(([from, long], k) => {
      const shape = (d: number) => {
        g.beginPath();
        for (const e of [-1, 1]) for (let q = 0; q <= 1; q += 1 / 90) { const f = e < 0 ? q : 1 - q, y = from - d + f * (long + 2 * d), body = Math.max(0, Math.sin(Math.PI * f)) ** 0.5, x = 932 + 26 * Math.sin(y / 58 + k * 2.1) + (grain(y / 24, k, 181) - 0.5) * 30, w = (16 + 22 * hash(k, 182)) * body * (0.55 + 0.9 * grain(y / 19, e + k * 5, 183)) + (grain(y / 4, e * 3 + k * 7, 184) - 0.5) * 9 * body; g.lineTo(x + e * (Math.max(0, w) + d), y); }
        g.closePath();
      };
      for (const [d, tint] of [[8, 'rgba(196,216,232,.6)'], [4, 'rgb(150,176,192)'], [1, 'rgb(74,92,100)']] as [number, string][]) { shape(d); g.fillStyle = tint; g.fill(); }
      g.save(); shape(0); g.fillStyle = 'rgb(38,44,41)'; g.fill(); g.clip();
      for (let i = 0; i < 90; i++) { const id = k * 100 + i, x = 860 + hash(id, 1, 185) * 144, y = from + hash(id, 2, 185) * long, l = 6 + hash(id, 3, 185) * 30, b = (hash(id, 4, 185) - 0.5) * 12; g.strokeStyle = i % 3 ? `rgba(132,156,164,${(0.12 + hash(id, 5, 185) * 0.3).toFixed(2)})` : 'rgba(12,16,17,.5)'; g.lineWidth = 0.8 + hash(id, 6, 185) * 1.8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + b, y + l * 0.5, x + b * 0.3, y + l); g.stroke(); }
      for (let i = 0; i < 46; i++) { const id = k * 100 + i, knot = i % 4; g.fillStyle = `rgba(232,242,247,${(0.25 + hash(id, 1, 186) * 0.6).toFixed(2)})`; g.beginPath(); g.ellipse(900 + hash(knot + k * 9, 187) * 64 + (hash(id, 2, 186) - 0.5) * 30, from + (0.12 + 0.76 * hash(knot + k * 9, 188)) * long + (hash(id, 3, 186) - 0.5) * 12, 0.8 + hash(id, 4, 186) * 2.6, 0.7 + hash(id, 5, 186) * 1.4, 0, 0, 7); g.fill(); }
      g.restore();
    });
    return;
  }
  // Foam of the creek: broken crests across it, one behind the other, and shreds that trail from them.
  g.save(); g.beginPath(); g.rect(838, 0, 186, 1024); g.clip();
  const wrap = (y: number, far: number, f: (y: number) => void) => { for (const o of [-1024, 0, 1024]) if (y + o > -far && y + o < 1024 + far) f(y + o); };
  for (let i = 0; i < 70; i++) wrap(hash(i, 1, 217) * 1024, 260, (y) => { const x = 838 + hash(i, 2, 217) * 186, l = 60 + hash(i, 3, 217) * 160, w = 5 + hash(i, 6, 217) * 13; g.fillStyle = `rgba(214,230,238,${(0.01 + hash(i, 5, 217) * 0.03).toFixed(3)})`; for (const e of [1, 0.6, 0.3]) { g.beginPath(); g.ellipse(x, y + l / 2, (w / 2) * e, (l / 2) * (0.7 + e * 0.3), 0, 0, 7); g.fill(); } });
  for (let i = 0; i < 34; i++) { const cx = 838 + hash(i, 1, 219) * 186, cy = hash(i, 2, 219) * 1024, wide = 12 + hash(i, 3, 219) ** 1.5 * 40, many = 6 + Math.floor(wide * 0.5); for (let q = 0; q < many; q++) {
    const id = i * 60 + q, e = hash(id, 1, 218) * 2 - 1, x = cx + e * wide, r = (1.2 + hash(id, 3, 218) ** 2 * 5.5) * (1 - Math.abs(e) * 0.6), l = 10 + hash(id, 4, 218) * 60 * (1 - Math.abs(e) * 0.7);
    wrap(cy + e * e * wide * 0.5 + (hash(id, 2, 218) - 0.5) * 26, 90, (y) => {
      g.fillStyle = `rgba(250,253,255,${(0.22 + hash(id, 5, 218) * 0.6).toFixed(2)})`; g.beginPath(); g.ellipse(x, y, r * 1.3, r * 0.8, hash(id, 6, 218) * 3, 0, 7); g.fill();
      if (q % 3 === 0) { g.fillStyle = 'rgba(236,244,250,.035)'; for (const f of [1, 0.6, 0.35]) { g.beginPath(); g.ellipse(x, y + (l * f) / 2, 3.4, (l * f) / 2, 0, 0, 7); g.fill(); } }
    });
  } }
  for (let i = 0; i < 1500; i++) { const hole = i % 3; g.globalCompositeOperation = hole ? 'destination-out' : 'source-over'; g.fillStyle = `rgba(255,255,255,${(0.3 + hash(i, 8, 218) * 0.7).toFixed(2)})`; g.beginPath(); g.ellipse(838 + hash(i, 9, 218) * 186, hash(i, 10, 218) * 1024, 0.8 + hash(i, 11, 218) * (hole ? 3 : 1.4), 0.7 + hash(i, 12, 218) * 1.6, 0, 0, 7); g.fill(); }
  g.restore();
});
/** Triangles with a colour and a place in the picture at each point. */
class Sheet {
  pos: number[] = []; col: number[] = []; uv: number[] = []; idx: number[] = [];
  /** From this point on it is falling water: full of air, so that light comes from every side of it alike. */
  white = Infinity;
  constructor(readonly deep: 3 | 4) {}
  get next() { return this.pos.length / 3; }
  add(x: number, y: number, z: number, c: P3, a: number, u: number, v: number) { this.pos.push(x, y, z); this.col.push(c[0], c[1], c[2]); if (this.deep === 4) this.col.push(a); this.uv.push(u, v); return this.pos.length / 3 - 1; }
  /** Joins rows of points that were added one after the other. */
  weave(first: number, wide: number, rows: number) { for (let j = 0; j + 1 < rows; j++) for (let i = 0; i + 1 < wide; i++) { const a = first + j * wide + i, b = a + wide; this.idx.push(a, b, a + 1, a + 1, b, b + 1); } }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, this.deep)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    // Running water shows only one side, the back of its triangles, or one would see the lower side of the sheets through their front. Level water is turned so that this is the upper side.
    if (this.deep === 4) { const p = this.pos, q = this.idx; for (let i = 0; i < q.length; i += 3) { if (q[i] >= this.white) break; const a = q[i] * 3, b = q[i + 1] * 3, c = q[i + 2] * 3; if ((p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]) > 0) { const k = q[i + 1]; q[i + 1] = q[i + 2]; q[i + 2] = k; } } }
    g.setIndex(this.idx); g.computeVertexNormals();
    const n = g.attributes.normal.array;
    if (this.deep === 4) for (let i = 0; i < Math.min(n.length, this.white * 3); i += 3) { n[i + 1] = n[i + 1] < 0 ? -1 : 1; n[i] = n[i + 2] = 0; }
    for (let i = this.white * 3; i < n.length; i += 3) { const k = n[i + 1] * 0.4 - n[i + 2] * 0.92 < 0 ? -1 : 1; n[i] *= 0.2; n[i + 1] = n[i + 1] * 0.06 + 0.32 * k; n[i + 2] = n[i + 2] * 0.06 - 0.86 * k; }
    return g;
  }
}
const SNOW = rgb(0xeef4fb), ICE = rgb(0xe4edf1), BLUE = rgb(0x8dbcd3), DEEP_ = rgb(0x3b7a9e), AMBER = rgb(0xd8cba2), BLACK = rgb(0x1f303a), FOAM: P3 = [0.93, 0.97, 1], TARN = rgb(0x22352f), BROOK = rgb(0x263026);
/** The falls look away from the sun. Ice and falling water let its light through, so they are brighter than anything painted white. */
const lit = (c: P3, k: number): P3 => [c[0] * k, c[1] * k, c[2] * k];
/** Where the ice has a gap, in metres beside the middle, and half its width. Here and there a bridge of ice closes it. */
const gap = (h: number): P2 => [1.5 * Math.sin(h / 8.5) + 0.9 + (grain(h / 1.7, 4, 90) - 0.5) * 0.9, h < 6 || h > 82 ? 0 : 0.66 * ramp(0.36, 0.62, grain(h / 5.5, 2, 91)) * (0.45 + 0.9 * grain(h / 1.3, 6, 89))];
/** The rock behind the ice. The ice hangs over the ledge, in one place farther down than in the next. */
const shelf = (u: number, h: number) => course(h - grain(u / 2.2, 3, 87) ** 1.4 * 9 * ramp(24, 36, h) * ramp(60, 46, h), 3);
const spot = { x: 0, z: 0, thick: 0, inner: 0, lap: 0 };
/** Where the climber is: to the right of the middle, height above the pool. No hem of ice juts out there, so that boots and picks meet it exactly. */
const CLIMB: P2 = [-6.2, 8.2];
/** The front of the ice at a height, so many metres beside the middle of the fall. */
function ice(u: number, h: number) {
  const w = edge(h, u < 0 ? -1 : 1) + 1.7, e = clamp(1 - Math.abs(u / w)), drift = u + (grain(h / 13, 5, 92) - 0.5) * 2.2, cell = drift / 2, i = Math.floor(cell);
  // Pillars side by side, each a little thicker or thinner than the next.
  let d = 9, own = 0, next = 9;
  for (let k = i - 1; k <= i + 1; k++) { const q = Math.abs(cell - k - 0.2 - 0.6 * hash(k, 93)); if (q < d) { next = d; d = q; own = k; } else if (q < next) next = q; }
  const wild = ramp(1.5, 3.4, Math.hypot(course(h, 1) + u - CLIMB[0], (h - CLIMB[1] - 1.2) * 0.75)), round = mix(0.62, Math.sqrt(clamp((next - d) * 1.15)), wild), long = 9 + hash(own, 94) * 9, q = (h - d * d * 11 - (grain(u / 0.7, own, 88) - 0.5) * 2.4) / long + hash(own, 95), f = q - Math.floor(q), low = 1 - clamp(h / LIP);
  // Curtains: each grows thicker toward its lower hem, below which the next one stands farther back.
  const lap = mix(0.3, (1 - f) ** 1.6, wild), lumps = grain(u / 0.9, h / 1.3, 96) * 0.55 * wild + grain(u / 3, h / 4, 97) * 0.9, thin = ramp(LIP + 0.2, LIP - 4, h);
  spot.thick = (ramp(0, 0.3, e) * (0.35 + 1.7 * low + round * (1.05 + 0.8 * mix(0.5, hash(own, 98), wild)) + lap * (0.7 + 1.1 * low) + lumps * (0.5 + low) + 0.7 * ramp(8, 0, h)) - (1 - ramp(0, 0.12, e)) * 1.4) * mix(0.12, 1, thin);
  spot.inner = 1 - round; spot.lap = f; spot.x = course(h, 1) + u; spot.z = shelf(u, h) - spot.thick;
  return spot;
}
const WIDE = 38, HIGH: number[] = [LIP, LIP - 0.12, LIP - 0.35, LIP - 0.8, LIP - 1.6];
for (let j = 0; j < 68; j++) HIGH.push(LIP - 2.6 - (j / 67) * (LIP - 1.2));
/** The finished front of the ice as the climbers meet it: x and z of every point. */
const NET = new Float32Array(WIDE * HIGH.length * 2);
/** How far out the ice reaches at a height and a place across, measured on its own triangles. */
function touch(x: number, h: number) {
  let j = 0;
  while (j < HIGH.length - 2 && HIGH[j + 1] > h) j++;
  const on = (r: number) => { let i = 0; while (i < WIDE - 2 && NET[(r * WIDE + i + 1) * 2] < x) i++; const a = (r * WIDE + i) * 2; return mix(NET[a + 1], NET[a + 3], clamp((x - NET[a]) / (NET[a + 2] - NET[a]))); };
  return mix(on(j), on(j + 1), clamp((HIGH[j] - h) / (HIGH[j] - HIGH[j + 1])));
}
function winterFall(s: Sheet, pool: number) {
  const first = s.next, light = 1.5;
  HIGH.forEach((h, j) => {
    const left = edge(h, -1) + 1.7, right = edge(h, 1) + 1.7, [mid, half] = gap(h);
    for (let i = 0; i < WIDE; i++) {
      const e = (i / (WIDE - 1)) * 2 - 1, u = e * (e < 0 ? left : right) * mix(0.62, 1, ramp(LIP, LIP - 3, h)), p = ice(u, h), hole = half > 0.1 ? 1 - ramp(half * 0.8, half + 0.5, Math.abs(u - mid)) : 0, warm = ramp(0.62, 0.9, grain(u / 2.6, h / 26, 99)) * 0.55;
      let c = between(ICE, BLUE, clamp(p.inner ** 1.3 * 1.2 - 0.2 + (grain(u / 2.4, h / 9, 100) - 0.5) * 0.9)); c = between(c, DEEP_, ramp(0.62, 0.95, p.inner) * 0.75); c = between(c, DEEP_, ramp(0.8, 1, p.lap) * 0.75); c = between(c, SNOW, ramp(0.3, 0.03, p.lap) * 0.55 + ramp(0.62, 0.85, grain(u / 1.1, h / 5, 101)) * 0.3); c = between(c, AMBER, warm); c = between(c, WET, hole * 0.92);
      const z = p.z + hole * (p.thick + 0.1);
      NET[(j * WIDE + i) * 2] = p.x; NET[(j * WIDE + i) * 2 + 1] = z;
      s.add(p.x, pool + h, z, lit(c, light), 1, 0.07 + ((u + 14) / 28) * 0.41, h / 30);
    }
  });
  s.weave(first, WIDE, HIGH.length);
  // The thin dark run of water in the gap.
  const from = s.next;
  for (let j = 0; j < 50; j++) { const h = 81 - (j / 49) * 75, [mid, half] = gap(h); for (const e of [-1, 1]) s.add(course(h, 1) + mid + e * (half * 0.55 + 0.02), pool + h, shelf(mid + e * half * 0.55, h) - 0.15 + (half < 0.1 ? 0.8 : 0), lit(BLACK, light), 1, e < 0 ? 0.62 : 0.72, h / 17); }
  s.weave(from, 2, 50);
  // Icicles below the ledges on both sides, where water seeps out of the rock.
  for (let i = 0; i < 130; i++) {
    const knot = i % 10, h = 16 + hash(knot, 102) * 62 - hash(i, 103) * 2.6, side = knot % 2 ? 1 : -1, w = course(h, 2), x = course(h, 1) + side * (w + 0.6 + hash(knot, 104) * 2.4 + (hash(i, 105) - 0.5) * 3.4), z = course(h, 3) - 1.7 - hash(knot, 106) * 2 - hash(i, 107) * 0.7, l = 1.6 + hash(i, 108) * 4.4, r = 0.13 + hash(i, 109) * 0.24, a = s.next;
    for (let k = 0; k < 3; k++) s.add(x + Math.cos(k * 2.094) * r, pool + h, z + Math.sin(k * 2.094) * r, lit(between(ICE, i % 3 ? BLUE : AMBER, 0.4), light), 1, 0.1 + 0.05 * k, h / 30);
    s.add(x, pool + h - l, z, lit(SNOW, light), 1, 0.3, h / 30);
    for (let k = 0; k < 3; k++) s.idx.push(a + k, a + 3, a + ((k + 1) % 3));
  }
}
/** White water that leaps from the lip, bursts on the ledge and runs down in strands between the blocks. The picture moves everywhere at once; how long it is drawn out decides how fast the water is. */
function summerFall(s: Sheet, pool: number) {
  // The veil leaves the rock and falls freely onto the ledge.
  const LEDGE = 39.2, FREE = 43.4;
  // Behind everything the wet rock shines through a thin film.
  { const first = s.next, W = 9, T = 40; let way = 0; for (let j = 0; j < T; j++) { const h = LIP - (j / (T - 1)) * (LIP + 1); way += j ? Math.hypot(LIP / (T - 1), course(h, 3) - course(h + LIP / (T - 1), 3)) : 0; for (let i = 0; i < W; i++) { const a = (i / (W - 1)) * 2 - 1, u = a * edge(h, a); s.add(course(h, 1) + u, pool + h, course(h, 3) - 0.75, lit(BLUE, 1.1), (1 - Math.abs(a) ** 3) * 0.42, 0.505 + 0.295 * clamp(0.5 + u / 26), -way / 15); } } s.weave(first, W, T); }
  // Water hides nothing behind it, so what lies farther back comes first: the lower fall, then the veil, then the burst.
  // Below it bursts over the blocks: two broken sheets of foam that part above each of them and close again below.
  for (const layer of [0, 1]) {
    const first = s.next, W = 23, T = 44; let way = 0;
    for (let j = 0; j < T; j++) {
      const h = 40.6 - (j / (T - 1)) * 41.4;
      way += j ? Math.hypot(41.4 / (T - 1), course(h, 3) - course(h + 41.4 / (T - 1), 3)) : 0;
      for (let i = 0; i < W; i++) {
        const a = (i / (W - 1)) * 2 - 1, half = course(h, 2), u = a * edge(h, a) * (layer ? 0.94 : 1.12); let clear = (1 - Math.abs(a) ** 5) * ramp(40.6, 39.9, h);
        for (const [bh, ba, br] of BLOCKS) {
          const du = Math.abs(u - ba * half), dh = h - bh;
          clear *= dh > 0 ? ramp(0.4, 0.8, Math.hypot(du, dh * 0.95) / br) : ramp(0.6, 1, Math.hypot(du, dh * 0.95) / br);
          if (dh < 0 && dh > -br * 3) clear *= mix(1, ramp(0.35, 1.05, du / (br * (1 + dh / (br * 3)))), ramp(-br * 3, -br * 1.2, dh));
        }
        // Here and there black rock comes through.
        clear *= 1 - ramp(0.62, 0.78, grain(u / 1.5 + layer * 11, h / 6.5, 120)) * (0.35 + 0.55 * Math.abs(a));
        const thick = grain(u / 1.3 + layer * 5, h / 2.2, 121);
        s.add(course(h, 1) + u, pool + h, course(h, 3) - 0.8 - layer * 0.7 - thick * 1.1, lit(FOAM, 2.7 + 1.4 * thick), clear * (layer ? 0.5 + 0.5 * thick : 1), 0.505 + 0.295 * clamp(0.5 + (layer ? -u : u) / 21), -way / (layer ? 12 : 15) + layer * 0.4);
      }
    }
    s.weave(first, W, T);
  }
  for (const layer of [0, 1, 2]) {
    const first = s.next, W = 13, T = 34; let way = 0, was = LIP, last = course(LIP, 3);
    for (let j = 0; j < T; j++) {
      const f = j / (T - 1), h = LIP - (LIP - LEDGE) * f ** 1.35, thrown = 0.25 + layer * 0.35 + 3 * Math.sin(Math.min(1, f * 1.25) * 1.9) * f ** 0.35 * ramp(0, 0.16, f), z = course(Math.max(h, FREE), 3) - thrown;
      way += Math.hypot(was - h, last - z); was = h; last = z;
      for (let i = 0; i < W; i++) {
        const a = (i / (W - 1)) * 2 - 1, u = a * edge(h, a) * [1.08, 0.88, 0.62][layer], hole = ramp(0.6, 0.86, grain(u / 1.7 + layer * 7, h / 9, 113)) * [0.6, 0.45, 0.25][layer] * ramp(0.05, 0.3, f), lump = grain(u / 2.1 + layer * 9, h / 6, 111) * 1.4 * ramp(0, 0.2, f), dense = 1 - Math.abs(a) ** 2.4;
        s.add(course(h, 1) + u, pool + h, z - lump, lit(between(BLUE, FOAM, clamp(0.7 + dense * 0.6)), 2.8 + 1.3 * dense), dense * (1 - hole) * [0.9, 0.95, 1][layer] * ramp(1, 0.975, f), 0.505 + 0.295 * clamp(0.5 + (layer === 1 ? -u : u) / [26, 21, 30][layer]), -way / [34, 27, 40][layer] + layer * 0.37);
      }
    }
    s.weave(first, W, T);
  }
  // Where it strikes the ledge it bursts: round puffs that fade out toward their edge, large and small, so that no line shows between the two parts of the fall.
  for (let i = 0; i < 46; i++) {
    const e = ((i + 0.5) / 46) * 2 - 1, r = 0.9 + hash(i, 137) ** 1.5 * 2.3, h = 40.1 + (hash(i, 138) - 0.45) * 2.2 + r * 0.3, x = course(39.5, 1) + e * (course(39.5, 2) + 0.4), z = course(FREE, 3) - 3.3 - hash(i, 139) * 2.6, c = s.next, dense = (0.55 + 0.45 * hash(i, 140)) * (1 - Math.abs(e) ** 3 * 0.6), u = 0.53 + 0.24 * hash(i, 148), v = hash(i, 149);
    s.add(x, pool + h, z, lit(FOAM, 3.4), dense, u, v);
    for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.2832, q = r * (0.75 + 0.5 * hash(i * 7 + k, 150)); s.add(x + Math.cos(a) * q * 1.25, pool + h + Math.sin(a) * q, z + 0.3, lit(FOAM, 3), 0, u + Math.cos(a) * 0.02, v + Math.sin(a) * 0.03); }
    for (let k = 0; k < 7; k++) s.idx.push(c, c + 1 + k, c + 1 + ((k + 1) % 7));
  }
}
/** Where the belayer stands: the ice of the pool is even there. */
const STAND: P2 = [-7.2, -60.8];
/** The snowed-over ice of the pool above its level. */
const crust = (x: number, z: number) => 0.2 + (grain(x / 2.1, z / 2.1, 126) - 0.4) * 0.3 * ramp(1.6, 4, Math.hypot(x - STAND[0], z - STAND[1]));
const TURNS = 30;
/** Whether the creek leaves the pool on that side. */
const mouth = (a: number) => ramp(0.62, 0.3, Math.abs(((a + 6.2832) % 6.2832) - MOUTH));
function pond(s: Sheet, pool: number, ground: Ground, winter: boolean) {
  const first = s.next, foot: P2 = [course(0, 1), course(0, 3)];
  const each = (rings: number[], f: (x: number, z: number, r: number, a: number) => void) => { for (const r of rings) for (let i = 0; i <= TURNS; i++) { const a = ((i % TURNS) / TURNS) * 6.2832, e = r * rim(a); f(POND.x + Math.cos(a) * POND.w * e, POND.z + Math.sin(a) * POND.d * e, r, a); } };
  if (winter) {
    const rings = [0, 0.3, 0.55, 0.78, 0.95, 1.07, 1.24];
    each(rings, (x, z, r, a) => {
      const bare = ramp(0.52, 0.74, grain(x / 3.2, z / 3.2, 127)) * ramp(0.95, 0.6, r), shore = ramp(0.8, 1.06, r) * (1 - mouth(a));
      s.add(x, r > 1.2 ? Math.min(pool - 0.3, ground(x, z) - 0.5) : pool + crust(x, z) + shore * (0.28 + 0.3 * grain(a * 4, 1, 128)), z, between(SNOW, between(ICE, BLUE, 0.75), bare), 1, 0.03, 0);
    });
    s.weave(first, TURNS + 1, rings.length);
    return;
  }
  const flat = [0, 0.3, 0.55, 0.78, 0.97, 1.16], spill = (r: number, a: number) => (r > 1 ? 0.6 * mouth(a) : 0);
  // The ground climbs toward the fall. There the water does not end at the level of the pool, it runs down over the gravel, white.
  const rise = (x: number, z: number) => ramp(-5, -3, z - POND.z) * Math.min(0.75, Math.max(0, ground(x, z) + 0.16 - pool));
  each(flat, (x, z, r, a) => {
    const white = Math.max(ramp(0.04, 0.4, rise(x, z)), ramp(6.5, 2, Math.hypot(x - foot[0], z - foot[1]))) * (0.35 + 0.55 * grain(x / 1.4, z / 1.4, 126));
    s.add(x, pool + 0.02 + rise(x, z) - spill(r, a), z, between(between(TARN, BROOK, 0.55), FOAM, white), 0.97, 0.03, 0);
  });
  s.weave(first, TURNS + 1, flat.length);
  const from = s.next;
  each(flat, (x, z, r, a) => { const d = Math.hypot(x - foot[0], z - foot[1]); s.add(x, pool + 0.08 + rise(x, z) - spill(r, a), z, lit(FOAM, 1.4), Math.max(Math.max(ramp(14, 2.5, d), ramp(0.02, 0.3, rise(x, z))) * (r > 1 ? 0.2 : 1), mouth(a) * (r > 0.9 ? 0.9 : 0)) * (0.45 + 0.55 * grain(x / 1.8, z / 1.8, 129)), 0.83 + clamp((x - POND.x + 10) / 20) * 0.16, -d / 9); });
  s.weave(from, TURNS + 1, flat.length);
}
/** Across the creek the picture of its foam lies folded, so that it is fine enough to be seen from near. */
const ACROSS = [-1, -0.62, -0.2, 0.25, 0.65, 1];
/** A creek above or below the falls. */
function stream(s: Sheet, bed: Bed[], winter: boolean) {
  const inside = (p: Bed) => ramp(1.05, 0.8, Math.hypot((p.x - POND.x) / POND.w, (p.z - POND.z) / POND.d)) * 0.3;
  if (winter) {
    // Snow lies on the ice, and the picture shows where it is open. Toward the far end the picture stands still in a place that is closed.
    const across = [-1.3, -0.97, -0.5, 0, 0.5, 0.97, 1.3], first = s.next, end = bed[bed.length - 1].run - 9;
    const top = (p: Bed, a: number) => { const e = Math.abs(a); return p.y - inside(p) + (e > 1.1 ? -0.7 : e > 0.8 ? 0.16 + 0.34 * open(p) : 0.18) + (grain(p.run / 2.1 + a * 3, a * 2, 121) - 0.3) * (e > 0.8 ? 0.3 : 0.14); };
    for (const p of bed) for (const a of across) s.add(p.x + p.nx * a * p.w, top(p, a), p.z + p.nz * a * p.w, SNOW, 1, mix(0.8225, 0.998, clamp(a / 1.94 + 0.5)), (Math.min(p.run, end) - end) / 26);
    s.weave(first, across.length, bed.length);
    return;
  }
  const way = bed[0].z > 0 ? 1 : -1;
  const sheet = (across: number[], lift: number, tint: P3, clear: (a: number, p: Bed) => number, u: (a: number) => number, long: number, aslant = [0, 0, 0, 0, 0, 0]) => {
    const first = s.next;
    for (const p of bed) for (const [i, a] of across.entries()) s.add(p.x + p.nx * a * p.w, p.y - inside(p) + lift + (Math.abs(a) < 1 && tint !== BROOK ? grain(p.run / 1.7, a * 3 + 5, 130) * 0.06 : 0), p.z + p.nz * a * p.w, tint === BROOK ? lit(tint, 0.62 + 0.8 * grain(p.run / 3.4, a * 1.6 + 4, 135)) : tint, clear(a, p) * lasts(p, bed) ** 0.5, u(a), (way * p.run) / long + aslant[i]);
    s.weave(first, across.length, bed.length);
  };
  /** Fast over the steps, quiet in between. */
  const fast = (p: Bed) => { const i = bed.indexOf(p), a = bed[Math.max(0, i - 1)], b = bed[Math.min(bed.length - 1, i + 1)]; return 0.25 + 0.75 * Math.max(ramp(0.42, 0.66, grain(p.run / 5, 2, 125)), ramp(0.07, 0.2, Math.abs(a.y - b.y) / (b.run - a.run))); };
  sheet([-1.12, -0.6, 0, 0.6, 1.12], 0.06, BROOK, () => 0.95, () => 0.03, 20);
  sheet(ACROSS, 0.075, lit(FOAM, 1.15), (a, p) => (1 - a ** 4) * Math.min(1, fast(p) * ramp(0.12, 0.5, grain(p.run / 1.8, a * 3 + 2, 132)) + 0.5 * ramp(0.55, 0.8, grain(p.run / 1.9, a * 2.4 + 9, 131))), (a) => [0.83, 0.905, 0.985, 0.9, 0.835, 0.88][ACROSS.indexOf(a)], 8.5, [0.05, 0.02, 0, 0.03, 0.07, 0.1]);
}

// ---- Trees

/** Four trees as they look from some way off, lying on their sides: the fir of the game drawn twice from its own boughs, an aspen and a dead trunk. In winter snow lies on them in soft clumps. Each lane: from, to, how wide the tree is for its height. Below them lie single boughs. */
const LANES = [[0, 0.32, 0.5], [0.32, 0.57, 0.4], [0.57, 0.73, 0.36], [0.73, 0.8, 0.17]], BOUGHS = 5, TWIG = 0.2;
const treePicture = (shape: THREE.BufferGeometry, boughs: HTMLCanvasElement, snow: boolean) => canvas(1024, 1024, false, (g) => {
  const N = 256, up = (y: number) => 6 + (y / 12.9) * 1012;
  // Boughs in the shade of others, and boughs in the light, each twice: with more snow on them or with less.
  const shades = Array.from({ length: 8 }, (_, i) => {
    const c = document.createElement('canvas'), k = c.getContext('2d')!, a = [0.7, 0.46, 0.22, 0][i % 4], much = i > 3 ? 0.92 : 0.2;
    c.width = c.height = N; k.drawImage(boughs, 0, 0, N, N);
    k.globalCompositeOperation = 'source-atop'; k.fillStyle = `rgba(16,22,18,${a})`; k.fillRect(0, 0, N, N);
    k.globalCompositeOperation = 'multiply'; k.fillStyle = snow ? 'rgb(98,124,118)' : 'rgb(134,162,92)'; k.fillRect(0, 0, N, N);
    k.globalCompositeOperation = 'destination-in'; k.drawImage(boughs, 0, 0, N, N);
    if (snow) { k.globalCompositeOperation = 'source-atop'; for (let q = 0; q < 26; q++) { const x = 40 + hash(q, i, 212) * 216, y = 128 + (hash(q, i, 213) - 0.5) * 220 * (0.35 + x / 300), r = 14 + hash(q, i, 214) * 30, f = k.createRadialGradient(x, y, 0, x, y, r), w = Math.round(226 - a * 120); f.addColorStop(0, `rgba(${w - 24},${w - 8},${w + 8},${(0.95 * much).toFixed(2)})`); f.addColorStop(0.55, `rgba(${w - 26},${w - 10},${w + 6},${(0.7 * much).toFixed(2)})`); f.addColorStop(1, `rgba(${w - 26},${w - 10},${w + 6},0)`); k.fillStyle = f; k.fillRect(x - r, y - r, 2 * r, 2 * r); } }
    return c;
  });
  const { position, uv, shade } = shape.attributes, P = position.array, T = uv.array, L = shade.array;
  for (const lane of [0, 1]) {
    const mid = ((LANES[lane][0] + LANES[lane][1]) / 2) * 1024, wide = ((LANES[lane][1] - LANES[lane][0]) / 2) * 1024 - 5, a = 0.4 + lane * 2.1, c = Math.cos(a), s = Math.sin(a), all: { d: number; q: number[]; light: number; plain: number[] | null; pick: number }[] = [];
    for (let i = 0; i < P.length / 18; i++) {
      // Every bough is a flat card, so one turned and stretched picture of it is exact.
      const at = (k: number) => { const o = (i * 6 + k) * 3; return [up(P[o + 1]), mid + ((P[o] * c + P[o + 2] * s) / 3) * wide, P[o + 2] * c - P[o] * s]; }, p = at(0), q = at(1), r = at(5), t = at(2), e = i * 12;
      all.push({ d: p[2] + q[2] + r[2] + t[2], q: [p[0], p[1], q[0] - p[0], q[1] - p[1], r[0] - p[0], r[1] - p[1]], light: L[i * 6] * 0.4 + L[i * 6 + 1] * 0.6, plain: Math.abs(T[e] - T[e + 4]) < 0.2 ? [...p.slice(0, 2), ...q.slice(0, 2), ...t.slice(0, 2), ...r.slice(0, 2)] : null, pick: i });
    }
    all.sort((x, y) => x.d - y.d);
    const far = all[all.length - 1].d;
    g.save(); g.beginPath(); g.rect(0, LANES[lane][0] * 1024 + 2, 1024, (LANES[lane][1] - LANES[lane][0]) * 1024 - 4); g.clip();
    for (const { d, q, light, plain, pick } of all) {
      if (plain) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = snow ? 'rgb(30,40,42)' : 'rgb(36,46,28)'; g.beginPath(); for (const k of [0, 2, 6, 4]) g.lineTo(plain[k], plain[k + 1]); g.fill(); continue; }
      g.setTransform(q[2] / N, q[3] / N, -q[4] / N, -q[5] / N, q[0] + q[4], q[1] + q[5]);
      g.drawImage(shades[Math.max(0, Math.min(3, Math.floor(light * 2.6 + (d / far) * 1.3 + 0.4))) + (hash(pick, lane, 215) < 0.55 ? 4 : 0)], 0, 0);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.restore(); g.fillStyle = 'rgb(74,60,50)'; g.fillRect(0, mid - 5, 84, 10);
  }
  for (let i = 0; i < BOUGHS; i++) g.drawImage(shades[[3, 7, 6, 3, 7][i]], i * TWIG * 1024 + 2, 0.8 * 1024 + 2, TWIG * 1024 - 4, TWIG * 1024 - 4);
  // Aspen and dead trunk: a stem that thins out, and boughs that fork once.
  for (const lane of [2, 3]) {
    const mid = ((LANES[lane][0] + LANES[lane][1]) / 2) * 1024, half = ((LANES[lane][1] - LANES[lane][0]) / 2) * 1024 - 8, dead = lane === 3, low = dead ? 0.22 : 0.34;
    const colour = (k: number) => dead ? `rgb(${Math.round(120 - k * 40)},${Math.round(108 - k * 38)},${Math.round(100 - k * 36)})` : `rgb(${Math.round(196 - k * 74)},${Math.round(192 - k * 76)},${Math.round(178 - k * 78)})`;
    g.save(); g.beginPath(); g.rect(0, LANES[lane][0] * 1024 + 3, 1024, (LANES[lane][1] - LANES[lane][0]) * 1024 - 6); g.clip();
    /** Half the width of the crown at a height. */
    const crown = (t: number) => half * (dead ? (1 - t) * 1.1 + 0.12 : Math.sin(Math.min(1, ((t - low) / (1 - low)) * 1.1 + 0.15) * 3) * 0.95 + 0.06);
    g.fillStyle = colour(0); g.beginPath(); g.moveTo(0, mid - 9); g.quadraticCurveTo(620, mid - 5, 1016, mid - 1); g.lineTo(1016, mid + 1); g.quadraticCurveTo(620, mid + 5, 0, mid + 9); g.fill();
    if (!dead) for (let i = 0; i < 34; i++) { g.fillStyle = 'rgba(40,36,32,.75)'; g.fillRect(12 + hash(i, 1, 210) * 700, mid - 8 + hash(i, 2, 210) * 10, 3 + hash(i, 3, 210) * 5, 5); }
    for (let i = 0; i < 58; i++) {
      const t = low + (1 - low) * (i / 58), side = i % 2 ? 1 : -1, l = Math.min(half, crown(t) * (0.6 + hash(i, 4, 210) * 0.45)), x = t * 1010, ex = x + l * (dead ? -0.28 : 0.72), ey = mid + side * l;
      g.strokeStyle = colour(0.3 + hash(i, 5, 210) * 0.6); g.lineWidth = dead ? 3.4 : 4 - t * 1.6; g.beginPath(); g.moveTo(x, mid); g.quadraticCurveTo(x + (ex - x) * 0.3, mid + side * l * 0.6, ex, ey); g.stroke();
      g.lineWidth = 2; for (const e of [0.45, 0.62, 0.8]) { g.beginPath(); g.moveTo(mix(x, ex, e * 0.8), mid + side * l * e); g.lineTo(mix(x, ex, e) + l * (dead ? -0.1 : 0.34), mid + side * Math.min(half, l * (e + 0.12)) + (hash(i, e * 10, 211) - 0.5) * 14); g.stroke(); }
    }
    if (!dead && !snow) for (let i = 0; i < 1500; i++) { const t = low + 0.02 + (0.96 - low) * hash(i, 6, 210), bunch = grain(t * 14, (hash(i, 7, 210) * 2 - 1) * 2.4 + 9, 216); if (bunch < 0.36) continue; const k = 0.62 + hash(i, 8, 210) * 0.38; g.fillStyle = `rgb(${Math.round(128 * k)},${Math.round(156 * k)},${Math.round(62 * k)})`; g.beginPath(); g.ellipse(t * 1010, mid + (hash(i, 7, 210) * 2 - 1) * Math.max(6, crown(t) - 6), 7, 5, i, 0, 7); g.fill(); }
    g.restore();
  }
  g.globalCompositeOperation = 'destination-over'; g.fillStyle = snow ? 'rgba(96,112,110,.05)' : 'rgba(74,92,48,.05)'; g.fillRect(0, 0, 1024, 1024);
});
/** Trees stand for something round: light goes by the direction written at each point, whichever side of a card one sees. */
const rounded = (m: THREE.MeshLambertMaterial) => {
    m.defines = { ...m.defines, SHEET: '' };
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <alphatest_fragment>', 'diffuseColor.a *= 1. + .6 * smoothstep(60., 500., length(vViewPosition));\n#include <alphatest_fragment>'); };
  return m;
};
const away = (x: number, z: number, p: P2, q: P2) => { const u = q[0] - p[0], v = q[1] - p[1], t = clamp(((x - p[0]) * u + (z - p[1]) * v) / (u * u + v * v)); return Math.hypot(x - p[0] - u * t, z - p[1] - v * t); };
const VIEW: P2 = [0, -174];
/** Whether a tree may stand there: not in the water, on a path or in front of the view. */
function free(x: number, z: number, wide: number) {
  if (Math.hypot((x - POND.x) / (POND.w + 2 + wide), (z - POND.z) / (POND.d + 2 + wide)) < 1) return false;
  // From the overlook and from the bridge the falls stay in sight.
  if (z < -41 && z > VIEW[1] - 6 && Math.abs(x + 1.5 * ramp(-174, -61, z)) < 6.5 + wide * 0.4 + ((z - VIEW[1]) / 140) * 10.5) return false;
  if (Math.hypot(x - 1, z - VIEW[1]) < 15 || away(x, z, [-17, -121], [-4, -56]) < 5.5 + wide || Math.hypot(x - BRIDGE[0], z - BRIDGE[1]) < 11 + wide) return false;
  if (z > -56 && z < -3 && Math.abs(x - 0.5) < 11 + wide * 0.6) return false;
  const bed = z > -7 ? ABOVE : BELOW, clear = (z > -7 ? 3.2 : 4.6) + wide;
  for (let i = 1; i < bed.length; i++) if (away(x, z, [bed[i - 1][0], bed[i - 1][1]], [bed[i][0], bed[i][1]]) < clear) return false;
  return PATHS.every((p) => p.every((q, i) => !i || away(x, z, p[i - 1], q) > 1.6 + wide));
}
/** Places a rider looks from: the trees nearest to them are the good ones. */
const EYES: P2[] = [[0, -174], [-18, -122], [-14, -112], [-24, -132], [-8, -72], [-37, -124], [-8, -186], [-48, -160], [-27, -207]], GOOD = 44;
interface Tree { x: number; z: number; y: number; near: number; seed: number; /** Holds on to the wall, so it is small. */ steep: boolean }

// ---- Climbers

/** Two people on the ice, made of one rounded shape: one climbs, the other holds the rope. */
const LIMBS = 52;
function climbers() {
  const o = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.5, 1, 1, 5), new THREE.MeshLambertMaterial(), LIMBS), m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), q = new THREE.Quaternion(), mid = new THREE.Vector3(), size = new THREE.Vector3(), c = new THREE.Color();
  o.material.userData.frosted = true;
  let n = 0;
  const limb = (a: P3, b: P3, r: number, colour: number, flat = 1) => {
    d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = d.length(); q.setFromUnitVectors(up, d.normalize());
    m.compose(mid.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, size.set(r * 2, (l + r * 1.2) / 2, r * 2 * flat)); o.setMatrixAt(n, m); o.setColorAt(n++, c.setHex(colour));
  };
  const lean = (p: P3, u: P3): P3 => [p[0] + u[0], p[1] + u[1], p[2] + u[2]];
  /** at: between the feet. hands and feet: where they are, from there. */
  const person = (at: P3, hips: P3, neck: P3, hands: P3[], feet: P3[], jacket: number, trousers: number, helmet: number, axes: number[] | null) => {
    const H = lean(at, hips), N = lean(at, neck);
    limb(H, lean(N, [0, -0.16, 0]), 0.17, jacket, 0.8); limb(lean(H, [0, -0.02, 0]), lean(H, [0, 0.08, 0]), 0.175, 0x23272d);
    limb(lean(N, [0, 0.1, 0.02]), lean(N, [0, 0.17, 0.02]), 0.105, 0xc99a7c); limb(lean(N, [0, 0.19, 0]), lean(N, [0, 0.24, 0]), 0.135, helmet);
    for (const s of [0, 1]) {
      const e = s ? 1 : -1, hand = lean(at, hands[s]), foot = lean(at, feet[s]), arm = lean(N, [e * 0.19, -0.12, 0]), leg = lean(H, [e * 0.1, -0.05, 0]);
      const elbow: P3 = [(arm[0] + hand[0]) / 2 + e * 0.1, (arm[1] + hand[1]) / 2 - 0.07, (arm[2] + hand[2]) / 2 - 0.12], knee: P3 = [(leg[0] + foot[0]) / 2 + e * 0.07, (leg[1] + foot[1]) / 2 + 0.05, (leg[2] + foot[2]) / 2 + (axes ? 0.1 : 0.04)];
      limb(arm, elbow, 0.062, jacket); limb(elbow, hand, 0.055, jacket); limb(leg, knee, 0.085, trousers); limb(knee, foot, 0.066, trousers); limb(foot, lean(foot, [0, -0.01, 0.17]), 0.06, 0x20242a);
      if (axes) { const tip: P3 = [hand[0], hand[1] + 0.34, at[2] + axes[s]], head: P3 = [hand[0], hand[1] + 0.39, tip[2] - 0.2]; limb(lean(hand, [0, -0.1, -0.03]), head, 0.017, 0x3aa0c8); limb(head, tip, 0.015, 0xb9c1c6); }
    }
    return H;
  };
  // Boots, picks and rope are measured on the triangles of the ice itself. The belayer stands with his soles 3 cm deep in the snow of the pool.
  const [X, H] = CLIMB, stand: P3 = [STAND[0], 0.2 - 0.03, STAND[1]];
  o.userData.pose = (time: number) => {
    n = 0;
    // Now and then an arm reaches up, the pick goes in, and a foot follows.
    const t = (time % 14) / 14, beat = (a: number) => ramp(a, a + 0.05, t) * (1 - ramp(a + 0.5, a + 0.56, t)), left = beat(0.12), right = beat(0.24), rise = beat(0.3) * 0.22, base: P3 = [X, H, touch(X, H)], face = (h: number, u: number, off: number): P3 => [u, h, touch(X + u, H + h) - base[2] - off];
    const tool = (h: number, u: number, swing: number) => face(h + 0.34, u, 0)[2] + 0.05 - 0.25 * Math.sin(swing * Math.PI);
    const back = Math.min(face(1.0, 0, 0)[2], face(0.6, 0, 0)[2], face(1.6, 0, 0)[2]);
    const hips = person(base, [0, 0.92 + rise, back - 0.42], [0.02, 1.47 + rise, back - 0.36], [face(1.62 + left * 0.3, -0.27, 0.2 + 0.25 * Math.sin(left * Math.PI)), face(1.75 + right * 0.28, 0.27, 0.2 + 0.25 * Math.sin(right * Math.PI))], [face(0.08 + rise, -0.24, 0.17), face(0.2 + beat(0.36) * 0.2, 0.23, 0.17)], 0xd2452a, 0x26323e, 0xf0b32c, [tool(1.62 + left * 0.3, -0.27, left), tool(1.75 + right * 0.28, 0.27, right)]);
    const give = Math.sin(time * 0.9) * 0.05 * ramp(0.4, 0.8, Math.sin(time * 0.23));
    const waist = person(stand, [0, 0.9, 0], [0, 1.46, -0.05], [[-0.14, 1.16 + give, 0.3], [0.16, 1.02 - give, 0.24]], [[-0.17, 0.06, 0.05], [0.19, 0.06, -0.08]], 0x2f79b8, 0x3b3a38, 0xe7e9ea, null);
    // The rope runs from the belt below to a screw in the ice above, and back down to the climber.
    const top = H + 3.4, sx = X + 0.8, hold = lean(waist, [0, 0.12, 0.26]), screw: P3 = [sx, top, touch(sx, top) - 0.1], many = 13;
    let p = hold;
    for (let i = 1; i <= many; i++) { const f = i / many, x = mix(hold[0], sx, f), y = mix(hold[1], top, f), e: P3 = [x, y, Math.min(mix(hold[2], screw[2], f), touch(x, y) - 0.08)]; limb(p, e, 0.022, 0xf2682a); p = e; }
    limb(screw, lean(hips, [0, 0.1, -0.05]), 0.022, 0xf2682a);
    o.count = n; o.instanceMatrix.needsUpdate = true;
  };
  o.castShadow = true;
  return o;
}

// ---- The falls

/** The ground on the square where models are looked at: a valley as it is there, so that the edges have something to run into. */
const VALE = [[-215, -40], [-120, -32], [-80, -27.8], [-55, -24.2], [-40, -21.6], [-30, -18.6], [-20, -14.6], [-10, -7.7], [0, 0], [20, 16], [40, 27], [80, 39], [120, 45], [160, 50], [210, 56]];
const guess: Ground = (x, z) => { const v = Math.max(0, Math.abs(x + 3) - 7); return read(VALE, z, 1) + Math.min(26, v * 0.42) * mix(1, 0.3, ramp(10, 80, z)); };

interface Works { todo: (() => void)[]; start(g: Ground, snow: boolean): void; alone(): void; ground: Ground | null; seen: string; snow: boolean | null; water: Water; picture: THREE.Texture | null; people: THREE.InstancedMesh; mist: THREE.Points }
function falls(): THREE.Object3D {
  const n = COLS.length, shapes = [0, 1, 2, 3, 4].map((k) => [boulder(k + 1, false), boulder(k + 7, true)]), quads = (n - 1) * (ROWS - 1), SHORE = (DOWN.length + UP.length - 2) * 2 + TURNS;
  const pieces = STONES.map((b) => shapes[b.kind][b.r > 1.7 ? 1 : 0]), tris = quads * 2 + pieces.reduce((a, p) => a + p.length / 9, 0) + SHORE * 4, geo = new THREE.BufferGeometry();
  const P = new Float32Array(tris * 9), N = new Float32Array(tris * 9), K = new Float32Array(tris * 9), U = new Float32Array(tris * 6);
  for (const [name, a, k] of [['position', P, 3], ['normal', N, 3], ['color', K, 3], ['uv', U, 2]] as [string, Float32Array, number][]) geo.setAttribute(name, new THREE.BufferAttribute(a, k));
  P.set([-104, -30, -62, 104, 96, DEEP]); // its size is known before it is laid out
  let at = P, tone = P;
  const now = new Float32Array(n * ROWS * 3), flat = new Float32Array(quads * 6), round = new Float32Array(n * ROWS * 3);
  const stone = new THREE.Mesh(geo, skin(blank(), { envMapIntensity: 0.4 })), water = new THREE.Mesh(nothing(), new THREE.MeshLambertMaterial({ map: blank(), vertexColors: true, side: THREE.DoubleSide }));
  const { tree, trunk } = firs(1), boughs = (tree.material as THREE.MeshLambertMaterial).map!.image as HTMLCanvasElement, wood = new THREE.Mesh(nothing(), rounded(new THREE.MeshLambertMaterial({ map: blank(), vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide }))), people = climbers(), mist = vapour(44);
  // Of the game's fir only its shape and the picture of its boughs are needed.
  tree.dispose(); trunk.dispose(); stone.visible = water.visible = wood.visible = false;
  for (const m of [stone, water, wood]) m.userData.ownMap = true;
  water.material.userData.frosted = wood.material.userData.frosted = true;
  stone.castShadow = stone.receiveShadow = water.receiveShadow = wood.castShadow = true;
  const o = group(stone, water, wood, people, mist);
  let ground: Ground = guess, bed: Water = { pool: 0, down: DOWN, up: UP }, snow = true;
  /** What is already done, and for which season the trees are painted. */
  const have = { shape: false, stone: false, water: null as boolean | null, trees: null as boolean | null }, change = (m: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial, map: THREE.Texture) => { m.map?.dispose(); m.map = map; };

  /** The surface a tree or a stone stands on: the rock, or the hill where it is higher. */
  const top: Ground = (x, z) => {
    const low = ground(x, z);
    if (z > DEEP || z < -74 || Math.abs(x) > 102) return low;
    let i = 0;
    while (i < n - 2 && COLS[i + 1] < x) i++;
    const f = clamp((x - COLS[i]) / (COLS[i + 1] - COLS[i]));
    for (let j = ROWS - 1; j > 0; j--) { const a = (j * n + i) * 3, b = a - n * 3, za = mix(now[a + 2], now[a + 5], f), zb = mix(now[b + 2], now[b + 5], f); if (zb <= z && za >= z) return Math.max(low, mix(mix(now[b + 1], now[b + 4], f), mix(now[a + 1], now[a + 4], f), (z - zb) / (za - zb || 1))); }
    return low;
  };
  /** The rock: whatever is near its edge goes at least three metres into the hill. */
  const rocks = () => {
    bed = works.water = levels(ground);
    const { pool, up } = bed, level = (z: number) => { let i = 1; while (i < up.length - 1 && up[i].z < z) i++; const a = up[i - 1], b = up[i], f = clamp((z - a.z) / (b.z - a.z || 1)); return [mix(a.x, b.x, f), mix(a.y, b.y, f), mix(a.w, b.w, f)]; };
    for (let i = 0; i < n * ROWS; i++) {
      const o3 = i * 3, j = Math.floor(i / n), k = i % n, x = at[o3], z = at[o3 + 2], under = ground(x, z), wide = Math.abs(COLS[k]);
      let h = pool + at[o3 + 1];
      if (j >= FACE) {
        // Behind the edge the wood goes on, a little above the creek, and comes down to the hill on both sides and at the back.
        const [cx, y, w] = level(z), front = at[((FACE - 1) * n + k) * 3 + 2], d = Math.abs(x - cx), rest = y + 1.6 + grain(x / 11, z / 11, 32) * 4.5 + ramp(6, 40, d) * 2.5, high = mix(h, rest, ramp(1, 54, z - front));
        h = under + Math.max(-0.4, high - under) * ramp(104, 56, wide) * ramp(DEEP - 4, 118, z);
        h = mix(y - 0.55, h, ramp(w + 0.2, w + 4.5, d)) - 4 * ramp(DEEP - 14, DEEP, z);
        h += (grain(x / 7, z / 9, 33) - 0.5) * 11 * ramp(38, 58, wide) * ramp(100, 88, wide) * ramp(0, 9, z - front) * ramp(120, 90, z);
      }
      if (j === 0) h = Math.min(h, under - 4);
      now[o3 + 1] = mix(Math.min(h, under - 3.6), h, ramp(104, 96, wide));
    }
    let f = 0, w = 0, q = 0, v = 0;
    round.fill(0);
    const face = (a: number, b: number, c: number, k: number) => {
      const ux = now[b] - now[a], uy = now[b + 1] - now[a + 1], uz = now[b + 2] - now[a + 2], vx = now[c] - now[a], vy = now[c + 1] - now[a + 1], vz = now[c + 2] - now[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
      flat[k] = x / l; flat[k + 1] = y / l; flat[k + 2] = z / l;
      round[a] += x; round[a + 1] += y; round[a + 2] += z; round[b] += x; round[b + 1] += y; round[b + 2] += z; round[c] += x; round[c + 1] += y; round[c + 2] += z;
    };
    for (let j = 0; j + 1 < ROWS; j++) for (let i = 0; i + 1 < n; i++, f += 6) { const a = (j * n + i) * 3, b = a + 3, c = a + n * 3, d = c + 3; if ((i + j) % 2) { face(a, d, b, f); face(a, c, d, f + 3); } else { face(a, c, b, f); face(b, c, d, f + 3); } }
    for (let i = 0; i < round.length; i += 3) { const l = Math.hypot(round[i], round[i + 1], round[i + 2]) || 1; round[i] /= l; round[i + 1] /= l; round[i + 2] /= l; }
    const put = (a: number, k: number) => {
      const nx = flat[k] * 0.5 + round[a] * 0.5, ny = flat[k + 1] * 0.5 + round[a + 1] * 0.5, nz = flat[k + 2] * 0.5 + round[a + 2] * 0.5, l = Math.hypot(nx, ny, nz) || 1, wood_ = a >= FACE * n * 3, h_ = at[a + 1], green = ny < 0.5 * l || (!wood_ && Math.abs(now[a] - course(h_, 1)) < course(h_, 2) + 2.6) ? 0 : wood_ ? ramp(0.5, 0.8, ny / l) * 0.95 : ramp(0.55, 0.9, ny / l) * 0.75, moss = wood_ ? FLOOR : MOSS;
      P[w] = now[a]; P[w + 1] = now[a + 1]; P[w + 2] = now[a + 2];
      for (let e = 0; e < 3; e++) K[w + e] = tone[a + e] + (moss[e] - tone[a + e]) * green;
      N[w] = nx / l; N[w + 1] = ny / l; N[w + 2] = nz / l;
      // The picture lies on each triangle from the side it looks to, so that it is nowhere drawn out.
      const ax = Math.abs(flat[k]), ay = Math.abs(flat[k + 1]), az = Math.abs(flat[k + 2]);
      U[v] = (ax > az && ax > ay ? now[a + 2] : now[a]) / 14; U[v + 1] = (ay > ax && ay > az ? now[a + 2] : now[a + 1]) / 14; w += 3; v += 2;
    };
    for (let j = 0; j + 1 < ROWS; j++) for (let i = 0; i + 1 < n; i++, q += 6) { const a = (j * n + i) * 3, b = a + 3, c = a + n * 3, d = c + 3; if ((i + j) % 2) { put(a, q); put(d, q); put(b, q); put(a, q + 3); } else { put(a, q); put(c, q); put(b, q); put(b, q + 3); } put(c, q + 3); put(d, q + 3); }
    // Loose triangles: boulders and the shores.
    const three = (a: P3, b: P3, c: P3, k: P3, ka = k, kb = k, kc = k) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      const l = Math.hypot(x, y, z) || 1, lies = Math.abs(y) > 0.7 * l; x /= l; y /= l; z /= l;
      for (const [p, tint] of [[a, ka], [b, kb], [c, kc]]) { for (let e = 0; e < 3; e++) { P[w + e] = p[e]; K[w + e] = tint[e]; } N[w] = x; N[w + 1] = y; N[w + 2] = z; U[v] = (lies ? p[0] : p[0] * Math.abs(z) + p[2] * Math.abs(x)) / 6; U[v + 1] = (lies ? p[2] : p[1]) / 6; w += 3; v += 2; }
    };
    STONES.forEach((b, i) => {
      const p = pieces[i], c = Math.cos(b.turn), s = Math.sin(b.turn), high = b.z > 5, by = nearest(high ? bed.up : bed.down, b.x, b.z), near = Math.hypot(b.x - by.x, b.z - by.z);
      const y = b.h !== undefined ? pool + b.h : b.wet ? by.y - b.r * 0.1 : Math.max(high ? top(b.x, b.z) : ground(b.x, b.z), near < by.w + 1.2 ? by.y - 0.15 : -Infinity);
      const broad = b.r * (1 + hash(i, 141) * 0.4), t = 0.72 + hash(i, 142) * 0.45, k = lit(between(b.wet ? WET : between(DARK, PALE, hash(i, 143)), RUST, hash(i, 144) * 0.2), t), a: P3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], hid = i < BLOCKS.length && snow ? 1.3 : 0;
      for (let e0 = 0; e0 < p.length; e0 += 9) {
        for (let e = 0; e < 3; e++) { const x = p[e0 + e * 3] * broad, r = p[e0 + e * 3 + 2] * b.r; a[e] = [b.x + x * c - r * s, y + (p[e0 + e * 3 + 1] + 0.12) * b.r, b.z + hid + x * s + r * c]; }
        three(a[0], a[1], a[2], k);
      }
    });
    // Low broken shores of gravel. They come out of the water, rise by a hand or two and go back into the ground.
    const strip = (a: P3[], b: P3[], turn: boolean, i: number) => { const k = lit(between(GRAVEL, MOSS, ramp(0.25, 0.75, hash(i, 6, 146)) * 0.85), 0.72 + hash(i, 5, 146) * 0.5); for (const e of [0, 1]) { const in_ = e ? k : lit(k, 0.6), out = e ? MEADOW : k; if (turn) { three(a[e], a[e + 1], b[e], k, in_, out, in_); three(b[e], a[e + 1], b[e + 1], k, in_, out, out); } else { three(a[e], b[e], a[e + 1], k, in_, in_, out); three(b[e], b[e + 1], a[e + 1], k, in_, out, out); } } };
    for (const all of [bed.down, bed.up]) for (const side of [-1, 1]) {
      const low = all === bed.up ? top : ground;
      const line = (p: Bed): P3[] => { const r = grain(p.run / 1.3, side, 145), on = lasts(p, all), e = (d: number): P2 => [p.x + p.nx * d * side, p.z + p.nz * d * side], [ax, az] = e(p.w * 0.94), [bx, bz] = e(p.w + 0.35 + r * 0.9), [cx, cz] = e(p.w + 1 + r ** 1.5 * 4 + 2.6 * clamp(p.y - low(bx, bz))); return [[ax, p.y - 0.6, az], [bx, p.y + (0.04 + r * 0.24 * open(p)) * on - (1 - on), bz], [cx, low(cx, cz) - 0.6, cz]]; };
      const lines = all.map(line);
      for (let i = 0; i + 1 < all.length; i++) strip(lines[i], lines[i + 1], side > 0, i + (side + 1) * 200);
    }
    for (let i = 0; i < TURNS; i++) {
      const line = (k: number): P3[] => { const a = ((k % TURNS) / TURNS) * 6.2832, r = hash(k % TURNS, 3, 147), out = Math.max(mouth(a), ramp(1.15, 0.8, Math.abs(a - 1.571))), e = (d: number): P2 => [POND.x + Math.cos(a) * (POND.w * rim(a) + d), POND.z + Math.sin(a) * (POND.d * rim(a) + d)], [ax, az] = e(-0.3), [bx, bz] = e(0.5 + r * 0.7), [cx, cz] = e(1.6 + r * 3 + 2 * clamp(pool - ground(bx, bz))); return [[ax, pool - 0.7, az], [bx, mix(pool + 0.06 + r * 0.42, pool - 0.6, out), bz], [cx, ground(cx, cz) - 0.9, cz]]; };
      strip(line(i), line(i + 1), false, i + 900);
    }
    for (const name of ['position', 'normal', 'color', 'uv']) geo.attributes[name].needsUpdate = true;
    geo.computeBoundingSphere(); geo.computeBoundingBox(); stone.visible = true;
  };
  const waters = () => {
    const s = new Sheet(snow ? 3 : 4), m = water.material, { pool } = bed;
    pond(s, pool, ground, snow); stream(s, bed.down, snow); stream(s, bed.up, snow);
    if (snow) winterFall(s, pool); else { s.white = s.next; summerFall(s, pool); }
    m.transparent = !snow; m.depthWrite = snow; m.side = snow ? THREE.DoubleSide : THREE.BackSide; m.needsUpdate = true;
    const next = s.done();
    // Snow dusts whatever looks up. The dark open water stays dark.
    if (snow) { const c = next.attributes.color.array, up = next.attributes.normal.array; for (let i = 0; i < c.length; i += 3) if (c[i + 2] > 0.3) { const k = ramp(0.42, 0.74, Math.abs(up[i + 1])) * 0.92, on = c[i + 2] > 1.02 ? 1.5 : 1; for (let e = 0; e < 3; e++) c[i + e] = mix(c[i + e], SNOW[e] * on, k); } }
    water.geometry.dispose(); water.geometry = next; water.visible = true; water.castShadow = snow;
    // Spray: a little steam over the open water in winter, clouds at the ledge and at the foot in summer.
    const drops = mist.geometry.attributes.position;
    for (let i = 0; i < 44; i++) { const h = i % 3 ? 0.5 : 37, x = course(h, 1) + (hash(i, 161) - 0.5) * 2.1 * course(h, 2), z = course(h, 3) - 2 - hash(i, 162) * (h > 9 ? 3 : 7); for (let k = 0; k < 12; k++) drops.setXYZ(i * 12 + k, x, pool + h, z); }
    drops.needsUpdate = true; mist.geometry.setDrawRange(0, snow ? 48 : 528);
    people.position.y = pool;
    if (snow) { people.userData.pose(0); people.boundingSphere = null; people.computeBoundingSphere(); if (people.instanceColor) people.instanceColor.needsUpdate = true; }
  };
  const painted = () => { change(wood.material, treePicture(tree.geometry, boughs, snow)); have.trees = snow; wood.visible = true; };
  /** The wood: closed from the creek to the ridge, thinner farther out. The good firs stand where riders look from. */
  const forest = () => {
    const all: Tree[] = [], CELL = 6.2;
    for (let a = -35; a <= 31; a++) for (let b = -35; b <= 33; b++) {
      const id = (a + 60) * 131 + b + 60, x = (a + 0.5 + (hash(id, 151) - 0.5) * 0.9) * CELL, z = (b + 0.5 + (hash(id, 152) - 0.5) * 0.9) * CELL, wide = Math.abs(x), r = Math.hypot(x, z + 55);
      const thick = z > 78 ? 0.9 * ramp(118, 84, wide) : z > -178 && wide < 108 ? 0.96 : 0.62 * ramp(225, 120, r), glade = Math.max(z > -8 && wide < 74 ? 0.8 : 0, 0.4 + 0.6 * ramp(0.2, 0.42, grain(x / 22, z / 22, 159)));
      if (hash(id, 153) > thick * glade || !free(x, z, 1.6)) continue;
      const y = top(x, z);
      let near = Infinity;
      for (const [ex, ez] of EYES) near = Math.min(near, Math.hypot(x - ex, z - ez));
      all.push({ x, z, y, near, seed: id, steep: y > ground(x, z) + 2 && z < -5 });
    }
    // More on the ledges of both walls, and on the edge itself.
    for (let i = 0; i < 440; i++) {
      const rim_ = i >= 380, far = (i % 2 ? 1 : -1) * (rim_ ? 5 + hash(i, 154) * 22 : 12 + hash(i, 154) ** 0.8 * 84) - (rim_ ? 4 : 0), k = COLS.findIndex((v) => v >= far), j = rim_ ? FACE + Math.floor(hash(i, 155) * 2) : i % 3 ? 8 + Math.floor(hash(i, 155) * (FACE - 9)) : FACE - 1 + Math.floor(hash(i, 155) * 3), p = (j * n + k) * 3, x = now[p], y = now[p + 1], z = now[p + 2], h = y - bed.pool;
      if (Math.abs(x - course(h, 1)) < course(h, 2) + (j < FACE - 1 ? 7 + hash(i, 156) * 14 : 3.4) || y < ground(x, z) + 0.5) continue;
      all.push({ x, z, y, near: 999, seed: i + 9000, steep: j < FACE - 1 });
    }
    all.sort((a, b) => a.near - b.near);
    const tall = (t: Tree) => (t.steep ? 7 : 11) + hash(t.seed, 157) ** 1.3 * (t.steep ? 9 : 11);
    // All in one mesh. Upright pictures: three for each tree near a path, two for those farther away. The firs a rider comes close to also have boughs that stand out all around.
    const STAND_OUT = 30, how = (t: Tree) => (t.near < 58 ? 3 : 2), cards = all.reduce((k, t, i) => k + how(t) + (i < GOOD ? STAND_OUT : 0), 0), pos = new Float32Array(cards * 12), nor = new Float32Array(cards * 12), uv = new Float32Array(cards * 8), col = new Float32Array(cards * 12), idx = new Uint32Array(cards * 6);
    let c = 0, e = 0;
    const point = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, light: number, warm: number) => { const o3 = c * 3; pos[o3] = x; pos[o3 + 1] = y; pos[o3 + 2] = z; nor[o3] = nx; nor[o3 + 1] = ny; nor[o3 + 2] = nz; uv[c * 2] = u; uv[c * 2 + 1] = 1 - v; col[o3] = light * warm; col[o3 + 1] = light; col[o3 + 2] = light * (2 - warm); c++; };
    const card = () => { for (const q of [0, 1, 2, 1, 3, 2]) idx[e++] = c + q; };
    for (let i = 0; i < all.length; i++) {
      const t = all[i], close = i < GOOD, pick = hash(t.seed, 158), wet = nearest(t.z > -7 ? bed.up : bed.down, t.x, t.z), by = Math.hypot(t.x - wet.x, t.z - wet.z), lane = close ? (pick < 0.6 ? 0 : 1) : pick < (by < 26 ? 0.17 : 0.05) ? 2 : pick > 0.94 ? 3 : pick < 0.6 ? 0 : 1, [v0, v1, ratio] = LANES[lane], many = how(t);
      const h = tall(t) * (lane === 2 ? 0.8 : 1), half = (h * ratio * (1 + hash(t.seed, 160) * 0.3)) / 2, turn = hash(t.seed, 163) * 3.14, glow = 0.8 + hash(t.seed, 164) * 0.4, warm = 0.94 + hash(t.seed, 165) * 0.14;
      const slim = close ? 0.8 : 1;
      for (let k = 0; k < many; k++) {
        const a = turn + (k * Math.PI) / many, x = Math.cos(a), z = Math.sin(a), flip = k % 2 ? -1 : 1;
        card();
        for (let q = 0; q < 4; q++) { const s = q % 2 ? 1 : -1, high = q > 1 ? 1 : 0; point(t.x + x * s * half * slim, t.y - 0.5 + high * h, t.z + z * s * half * slim, x * s * 0.6, 0.75, z * s * 0.6, high * 0.995, s * flip > 0 ? v1 - 0.003 : v0 + 0.003, glow * (high ? 1.12 : close ? 0.6 : 0.8), warm); }
      }
      if (close) for (let k = 0; k < STAND_OUT; k++) {
        // Like shingles: each hangs over the one below it.
        const f = ((k + 0.5) / STAND_OUT) ** 0.9, a = turn + k * 2.39996 + hash(k, t.seed, 166), x = Math.cos(a), z = Math.sin(a), l = half * ((1 - f) ** 0.85 * 1.02 + 0.09) * (0.82 + hash(k, t.seed, 167) * 0.32), down = 0.72 - f * 0.3 + hash(k, t.seed, 168) * 0.2, y = t.y + h * (0.05 + f * 0.9) + l * 0.34, w = l * 0.52 + 0.12, roll = (hash(k, t.seed, 169) - 0.5) * 0.35, u = Math.floor(hash(k, t.seed, 170) * BOUGHS) * TWIG;
        card();
        for (let q = 0; q < 4; q++) { const s = q % 2 ? 1 : -1, out = q > 1 ? 1 : 0, r = l * (0.14 + out * Math.cos(down) * 0.95); point(t.x + x * r - z * s * w, y - out * l * Math.sin(down) * 0.95 + s * roll * w, t.z + z * r + x * s * w, x * 0.5, 0.8, z * 0.5, u + 0.004 + out * (TWIG - 0.008), s > 0 ? 0.997 : 0.803, glow * (out ? 1.1 + f * 0.1 : 0.55 + f * 0.2), warm); }
      }
    }
    const g = new THREE.BufferGeometry();
    for (const [name, a, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]] as [string, Float32Array, number][]) g.setAttribute(name, new THREE.BufferAttribute(a, k));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); wood.geometry.dispose(); wood.geometry = g;
  };
  const works: Works = {
    todo: [], ground: null, seen: '', snow: null, water: bed, picture: null, people, mist,
    /** Lays everything on the ground, one part with each picture, so that no picture waits for all of it. */
    start(g, cold) {
      ground = g; snow = cold;
      const first: [boolean, () => void][] = [
        [have.shape, () => { ({ at, tone } = rock()); now.set(at); have.shape = true; }],
        [have.stone, () => { change(stone.material, rockPicture()); have.stone = true; }],
        [have.water === cold, () => { change(water.material, works.picture = strands(cold)); have.water = cold; }],
      ];
      works.todo = [...first.filter(([done]) => !done).map(([, f]) => f), rocks, waters, ...(have.trees === cold ? [] : [painted]), forest];
    },
    // On the empty square nobody calls fit(): the first move lays it out in a valley like the real one.
    alone() { works.start(guess, true); for (const f of works.todo.splice(0)) f(); },
  };
  o.userData = works;
  return o;
}

// ---- Timber and stone

/** Left broken stone, right the grain of old timber, which runs upward, and at the edge plain white. */
const buildersPicture = () => canvas(512, 512, true, (g) => {
  g.fillStyle = 'rgb(200,197,192)'; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 90; i++) { const x = hash(i, 1, 220) * 256, y = hash(i, 2, 220) * 512, r = 10 + hash(i, 3, 220) * 44; g.fillStyle = hash(i, 4, 220) < 0.5 ? 'rgba(60,56,52,.13)' : 'rgba(255,250,240,.16)'; for (const o of [-512, 0, 512]) { g.beginPath(); for (let q = 0; q < 6; q++) { const a = q * 1.047 + hash(i, q, 221); g.lineTo(x + Math.cos(a) * r, y + o + Math.sin(a) * r * 0.7); } g.fill(); } }
  for (let i = 0; i < 1400; i++) { g.fillStyle = hash(i, 5, 220) < 0.5 ? 'rgba(30,28,27,.22)' : 'rgba(255,252,245,.22)'; g.fillRect(hash(i, 6, 220) * 254, hash(i, 7, 220) * 510, 1 + hash(i, 8, 220) * 3, 1 + hash(i, 9, 220) * 2); }
  g.fillStyle = 'rgb(206,200,194)'; g.fillRect(256, 0, 240, 512);
  g.save(); g.beginPath(); g.rect(256, 0, 240, 512); g.clip();
  for (let i = 0; i < 210; i++) {
    const x = 256 + hash(i, 1, 222) * 240, w = 0.6 + hash(i, 2, 222) ** 2 * 3, dark = hash(i, 3, 222) < 0.66, b = 1 + hash(i, 4, 222) * 4;
    g.strokeStyle = dark ? `rgba(44,34,28,${(0.12 + hash(i, 5, 222) * 0.4).toFixed(2)})` : 'rgba(255,248,238,.26)'; g.lineWidth = w; g.beginPath();
    for (let y = 0; y <= 512; y += 32) g.lineTo(x + Math.sin((y / 512) * 6.2832 + i) * b, y);
    g.stroke();
  }
  // Checks where the timber has dried, and a few knots.
  for (let i = 0; i < 16; i++) { const x = 262 + hash(i, 6, 222) * 226, y = 30 + hash(i, 7, 222) * 360; g.strokeStyle = 'rgba(24,18,15,.7)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 2, y + 40, x - 1, y + 50 + hash(i, 8, 222) * 60); g.stroke(); if (i < 7) { g.fillStyle = 'rgba(40,28,22,.6)'; g.beginPath(); g.ellipse(x - 14, y, 4, 7, 0, 0, 7); g.fill(); } }
  g.restore();
  g.fillStyle = '#fff'; g.fillRect(496, 0, 16, 512);
});
const up_ = new THREE.Vector3(0, 1, 0);
/** Collects blocks of stone and beams of timber for one mesh. */
class Builder {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private uv: number[] = []; private many = 0;
  /** A block around c. a, b and l are half its sides; the grain of timber runs along l. */
  block(kind: 'stone' | 'wood', colour: number, c: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, l: THREE.Vector3) {
    const id = this.many++, wood = kind === 'wood', u0 = wood ? 0.51 + hash(id, 231) * 0.18 : 0.01 + hash(id, 231) * 0.2, v0 = hash(id, 232), t = 0.9 + hash(id, 233) * 0.2, [r, g, h] = lit(rgb(colour), t);
    for (const [n, p, q] of [[a, b, l], [b, a, l], [l, a, b]]) for (const s of [-1, 1]) {
      const w = Math.min(0.26, p.length() * (wood ? 0.8 : 0.5)), long = q.length() * (wood ? 1.3 : 0.9), m = n.clone().normalize().multiplyScalar(s), out = p.clone().cross(q).dot(m) > 0;
      for (const [e, f] of out ? [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] : [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]]) {
        this.pos.push(c.x + n.x * s + p.x * e + q.x * f, c.y + n.y * s + p.y * e + q.y * f, c.z + n.z * s + p.z * e + q.z * f);
        this.nor.push(m.x, m.y, m.z); this.col.push(r, g, h); this.uv.push(u0 + (w * (e + 1)) / 2, v0 + (long * (f + 1)) / 2);
      }
    }
    return this;
  }
  /** An upright box, turned about the vertical. The grain runs along its longest side. */
  box(kind: 'stone' | 'wood', colour: number, w: number, h: number, d: number, x: number, y: number, z: number, yaw = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw), W = new THREE.Vector3((c * w) / 2, 0, (-s * w) / 2), H = new THREE.Vector3(0, h / 2, 0), D = new THREE.Vector3((s * d) / 2, 0, (c * d) / 2), at = new THREE.Vector3(x, y, z);
    return w >= h && w >= d ? this.block(kind, colour, at, H, D, W) : h >= d ? this.block(kind, colour, at, W, D, H) : this.block(kind, colour, at, W, H, D);
  }
  /** A square beam from a to b. */
  beam(colour: number, a: P3, b: P3, thick: number, deep = thick) {
    const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), l = q.clone().sub(p).multiplyScalar(0.5), side = l.clone().cross(Math.abs(l.y) > l.length() * 0.98 ? new THREE.Vector3(1, 0, 0) : up_).normalize();
    return this.block('wood', colour, p.add(q).multiplyScalar(0.5), side.clone().multiplyScalar(thick / 2), side.cross(l).normalize().multiplyScalar(deep / 2), l);
  }
  /** A triangle that lies level, or stands up when it is painted plain. */
  face(colour: number, points: P3[], n: P3, plain: boolean) { const c = rgb(colour), [p, q, r] = points.map((v) => new THREE.Vector3(...v)), out = q.sub(p).cross(r.sub(p)).dot(new THREE.Vector3(...n)) > 0; for (const p of out ? points : [points[0], points[2], points[1]]) { this.pos.push(...p); this.nor.push(...n); this.col.push(...c); this.uv.push(...(plain ? [0.985, 0.5] : [0.01 + ((p[0] + 6) / 12) * 0.47, p[2] / 9])); } }
  mesh() {
    const g = new THREE.BufferGeometry();
    for (const [name, a, k] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.col, 3], ['uv', this.uv, 2]] as [string, number[], number][]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, k));
    const o = new THREE.Mesh(g, skin(buildersPicture()));
    o.userData.ownMap = o.castShadow = o.receiveShadow = true;
    return o;
  }
}
const FIELD = [0x8b8379, 0x776f66, 0x9a9187, 0x837669, 0x6c665f];

// ---- The bridge

/** A footbridge of brown timber, about ten metres long, held by a frame like a large A on either side. x runs across the creek to the south.
 *  The ground of the game has no room for the creek below the path, so the deck lies a little higher and a ramp leads up to it from both banks. */
const SPAN = 5.15, SLOPE = 5, RED = 0x7a4030, BROWN = 0x553c30;
/** The way across: the ground before the ramp, the two ends of the deck, the ground behind the other ramp. */
type Way = [number, number, number, number];
const over = (w: Way, x: number) => Math.abs(x) <= SPAN ? mix(w[1], w[2], (x / SPAN + 1) / 2) + 0.16 * (1 - (x / SPAN) ** 2) : x < 0 ? mix(w[1], w[0], clamp((-x - SPAN) / SLOPE)) : mix(w[2], w[3], clamp((x - SPAN) / SLOPE));
function bridge(): THREE.Object3D {
  const p = new Builder(), wood = (c: number, w: number, h: number, d: number, x: number, y: number, z: number) => p.box('wood', c, w, h, d, x, y, z);
  // The deck, closed from below, so that no light falls through the joints.
  for (let i = 0; i < 37; i++) wood(i % 3 ? 0xa5866c : 0x917560, 0.272, 0.07, 2.1, -SPAN + 0.1 + (i * (2 * SPAN - 0.2)) / 36, 0.02, 0);
  for (let i = 0; i < 6; i++) wood(0x3a2c25, SPAN / 3 + 0.01, 0.05, 2.12, -SPAN + ((i + 0.5) * SPAN) / 3, -0.05, 0);
  for (const s of [-1, 1]) {
    const z = s * 1.17;
    for (const e of [-1, 0, 1]) {
      const l = (2 * SPAN + 0.2) / 3;
      wood(BROWN, l, 0.36, 0.2, e * l, -0.2, z);
      for (const y of [0.42, 0.78, 1.12]) wood(BROWN, l, y > 1 ? 0.09 : 0.13, y > 1 ? 0.17 : 0.06, e * l, y, z);
    }
    for (let i = 0; i <= 6; i++) wood(BROWN, 0.12, 1.2, 0.12, -SPAN + 0.05 + (i * (2 * SPAN - 0.1)) / 6, 0.5, z + s * 0.07);
    // One large pair of square timbers from the ends of the deck, one slanting prop to the beam that sticks out below, and an iron rod.
    for (const e of [-1, 1]) p.beam(RED, [e * 4.8, -0.14, z + s * 0.2], [e * 0.04, 2.6, z + s * 0.2], 0.2, 0.27);
    p.beam(RED, [0, 2.42, z + s * 0.3], [0, -0.42, z + s * 1.12], 0.19, 0.19);
    p.beam(0x3a3430, [0, -0.3, z + s * 0.1], [0, 2.45, z + s * 0.14], 0.035);
  }
  wood(RED, 0.27, 0.27, 4.9, 0, -0.5, 0);
  for (const s of [-1, 1]) {
    p.box('stone', 0x0a0c0e, 5, 5.3, 0.36, 0, -3.1, s * 1.39);
    for (const e of [-1, 0, 1]) wood(BROWN, (2 * SPAN + 0.2) / 3, 0.38, 0.11, (e * (2 * SPAN + 0.2)) / 3, 0.18, s * 1.09);
  }
  // Abutments of stone, deep enough for any slope, and the ramps behind them, held by flat stones.
  for (const e of [-1, 1]) {
    // The game itself lays a low bridge with an iron railing here. The stones from both banks and the dark opening for the creek between them stand around it, far enough out: the map is rounded to steps of 0.45 m, so that bridge can lie 0.3 m to the side.
    for (const t of [-1, 1]) for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) p.box('stone', FIELD[Math.floor(hash(i + j * 3, t, 171 + e) * 5)], 1.03 + hash(i, j, 172) * 0.12, 0.56, 0.36 + hash(i, j + t, 175) * 0.16, e * (2.93 + i * 1.03 - (j % 2) * 0.2), -0.62 - j * 0.52, t * 1.46, (hash(i, j + t, 173) - 0.5) * 0.09);
    for (let i = 0; i < 4; i++) p.box('stone', 0x8d8272, SLOPE / 4 + 0.01, 1.3, 2.62, e * (SPAN + 0.1 + ((i + 0.5) * SLOPE) / 4), -0.65, 0);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) for (const j of [0, 1, 2]) p.box('stone', FIELD[Math.floor(hash(i, s + j * 5, 174 + e) * 5)], 0.83 + hash(i, j, 175) * 0.14, j > 1 ? 0.8 : 0.5, 0.42 + hash(i, s + 3, 176) * 0.24, e * (SPAN + 0.62 + i * 0.8 + (j % 2) * 0.3), j > 1 ? -1.28 : -0.23 - j * 0.46, s * (1.3 + j * 0.06), (hash(i, j + s, 177) - 0.5) * 0.3);
  }
  const mesh = p.mesh(), g = mesh.geometry, at = g.attributes.position, was = (at.array as Float32Array).slice(), o = group(mesh);
  // Everything follows the line of the deck, each piece at its own place along it.
  o.userData.lay = (w: Way, y: number) => { for (let i = 0; i < at.count; i++) at.setY(i, was[i * 3 + 1] + over(w, was[i * 3]) - y); at.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox(); };
  o.userData.lay([0, 0.95, 0.95, 0], 0);
  return o;
}

// ---- The overlook

/** Strokes of the letters on the board, on a grid of two by four. */
const LETTERS: Record<string, P2[][]> = {
  F: [[[0, 0], [0, 4], [2, 4]], [[0, 2.1], [1.6, 2.1]]], I: [[[0, 0], [0, 4]]], S: [[[0, 0.5], [0.5, 0], [1.5, 0], [2, 0.6], [2, 1.4], [1.5, 2], [0.5, 2.1], [0, 2.7], [0, 3.4], [0.5, 4], [1.5, 4], [2, 3.5]]], H: [[[0, 0], [0, 4]], [[2, 0], [2, 4]], [[0, 2.1], [2, 2.1]]],
  C: [[[2, 0.7], [1.5, 0], [0.5, 0], [0, 0.7], [0, 3.3], [0.5, 4], [1.5, 4], [2, 3.3]]], R: [[[0, 0], [0, 4], [1.4, 4], [2, 3.5], [2, 2.6], [1.4, 2], [0, 2]], [[1.1, 2], [2, 0]]], E: [[[2, 0], [0, 0], [0, 4], [2, 4]], [[0, 2.1], [1.6, 2.1]]], K: [[[0, 0], [0, 4]], [[2, 4], [0, 1.7]], [[0.7, 2.3], [2, 0]]], A: [[[0, 0], [1, 4], [2, 0]], [[0.4, 1.3], [1.6, 1.3]]], L: [[[0, 4], [0, 0], [2, 0]]],
};
/** Words as flat strokes that look toward +z. */
function lettering(words: string, size: number, x0: number, y0: number): P2[][] {
  const out: P2[][] = [], k = size / 4, w = 0.27 * k, step = (c: string) => (c === ' ' ? 1.7 : c === 'I' ? 0.95 : 2.95) * k;
  let x = x0 - [...words].reduce((a, c) => a + step(c), -0.95 * k) / 2;
  for (const c of words) {
    for (const line of LETTERS[c] ?? []) for (let i = 1; i < line.length; i++) {
      const [a, b] = line[i - 1], [u, v] = line[i], l = Math.hypot(u - a, v - b), dx = ((u - a) / l) * w, dy = ((v - b) / l) * w, ax = x + a * k - dx * 0.8, ay = y0 + b * k - dy * 0.8, bx = x + u * k + dx * 0.8, by = y0 + v * k + dy * 0.8, q: P2[] = [[ax + dy, ay - dx], [bx + dy, by - dx], [bx - dy, by + dx], [ax - dy, ay + dx]];
      out.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]);
    }
    x += step(c);
  }
  return out;
}
/** The terrace lies along the slope and looks down to the south, as the map says. The path comes in on the right, from the west. The falls are to the left of the middle.
 *  No free picture shows its railing: the wall of field stones and the two rails are an estimate. */
const RAMP = 9.2, RIM: P2[] = [[4.9, -1.5], [3.7, -2.15], [-3.3, -2.15], [-4.9, -0.7], [-4.9, 1.5]], INNER: P2[] = [[-4.55, 1.5], [-4.55, -0.55], [-3.15, -1.8], [3.6, -1.8], [4.75, -1.2]];
function overlook(): THREE.Object3D {
  const p = new Builder();
  for (let i = 0; i + 1 < RIM.length; i++) {
    const [ax, az] = RIM[i], [bx, bz] = RIM[i + 1], l = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(-(bz - az), bx - ax), put = (kind: 'stone' | 'wood', c: number, w: number, h: number, d: number, t: number, y: number, off = 0, more = 0) => p.box(kind, c, w, h, d, mix(ax, bx, t) + Math.sin(yaw) * off, y, mix(az, bz, t) + Math.cos(yaw) * off, yaw + more);
    // Field stones of many sizes, laid without open joints: behind them runs a dark core.
    put('stone', 0x4b4641, l + 0.24, 3.4, 0.34, 0.5, -1.25);
    [[0.37, 0.24], [0.13, 0.25], [-0.17, 0.36], [-0.62, 0.54], [-1.2, 0.62], [-1.85, 0.68], [-2.5, 0.62]].forEach(([y, h], r) => {
      for (let x = -0.12, k = 0; x < l + 0.1; k++) { const w = Math.min(l + 0.16 - x, (r < 2 ? 0.28 : 0.55) + hash(i * 40 + k, r, 181) * (r < 2 ? 0.45 : 0.75)); if (w > 0.08) put('stone', FIELD[Math.floor(hash(i * 40 + k, r, 182) * 5)], w * 0.985, h * (0.95 + hash(k, r, 184) * 0.08), 0.45 + hash(k, r + i, 185) * 0.11, (x + w / 2) / l, y, 0, (hash(k, r, 183) - 0.5) * 0.05); x += w; }
    });
    // Flat stones cover it.
    for (let x = -0.16, k = 0; x < l + 0.12; k++) { const w = Math.min(l + 0.16 - x, 0.7 + hash(i, k, 186) * 0.5); if (w > 0.1) put('stone', FIELD[Math.floor(hash(i, k, 187) * 5)], w * 0.99, 0.09, 0.62 + hash(i, k, 188) * 0.05, (x + w / 2) / l, 0.525); x += w; }
    for (const t of l > 4.5 ? [0, 0.33, 0.67] : [0]) p.box('wood', BROWN, 0.19, 0.8, 0.19, mix(ax, bx, t), 0.96, mix(az, bz, t), yaw);
    for (const y of [0.84, 1.2]) put('wood', y > 1 ? 0x80583f : 0x6e4c38, l + 0.1, 0.12, y > 1 ? 0.22 : 0.08, 0.5, y);
  }
  p.box('wood', BROWN, 0.19, 0.8, 0.19, RIM[4][0], 0.96, RIM[4][1]);
  // The floor lies on its filling. On the side of the hill it runs into the ground.
  const floor: P2[] = [...RIM, [-4.9, 2.6], [5.6, 2.6], [5.6, -1.5]];
  for (let i = 0; i < floor.length; i++) { const a = floor[i], b = floor[(i + 1) % floor.length]; p.face(0xa8a298, [[0, 0, 0], [b[0], 0, b[1]], [a[0], 0, a[1]]], [0, 1, 0], false); }
  p.box('stone', 0x8f877c, 10.4, 0.9, 0.3, 0.35, -0.46, 2.45); 
  // Where the path comes in the floor runs down to the ground between two rows of stones. fit() bends it.
  const LONG = (RAMP - 5.6) / 5;
  for (let i = 0; i < 5; i++) {
    const x = 5.6 + i * LONG;
    for (let k = 0; k < 3; k++) { const z = -1.4 + k * 1.33, q: P3[] = [[x, 0, z], [x + LONG, 0, z], [x + LONG, 0, z + 1.34], [x, 0, z + 1.34]]; p.face(0xa8a298, [q[0], q[1], q[2]], [0, 1, 0], false); p.face(0xa8a298, [q[0], q[2], q[3]], [0, 1, 0], false); }
    for (const r of [0, 1]) p.box('stone', FIELD[Math.floor(hash(i, r, 189) * 5)], LONG * 0.99, 0.62, 0.4 + hash(i, r, 190) * 0.12, x + LONG / 2, -0.27 - r * 0.6, -1.5);
  }
  // The board is fixed above the slanting piece of the railing on the left. There it is read from the terrace and leaves the view of the falls open.
  const yaw = 0.736, c = Math.cos(yaw), s = Math.sin(yaw), at = (x: number, y: number, z: number): P3 => [-4.08 + x * c + z * s, y, -1.403 - x * s + z * c];
  for (const x of [-0.8, 0.8]) p.box('wood', BROWN, 0.12, 1.4, 0.12, ...at(x, 1.15, -0.02), yaw);
  p.box('wood', 0x5f3f2e, 2.1, 0.46, 0.07, ...at(0, 1.58, 0.02), yaw); p.box('wood', 0x80583f, 2.22, 0.06, 0.12, ...at(0, 1.84, 0.02), yaw);
  for (const t of lettering('FISH CREEK FALLS', 0.19, 0, 1.485)) p.face(0xf2e6c4, t.map(([x, y]) => at(x, y, 0.062)), [s, 0, c], true);
  const mesh = p.mesh(), g = mesh.geometry, at_ = g.attributes.position, was = (at_.array as Float32Array).slice(), o = group(mesh);
  /** Bends the way up: down(x, z) is the ground there, seen from the floor. */
  o.userData.lay = (down: Ground) => { for (let i = 0; i < at_.count; i++) { const x = was[i * 3]; if (x > 5.61) at_.setY(i, was[i * 3 + 1] + (down(x, was[i * 3 + 2]) + 0.04) * ramp(5.4, RAMP, x)); } at_.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox(); };
  return o;
}

/** Beyond this the small things are not drawn. */
const near = (o: THREE.Object3D, x: number, z: number) => { o.visible = x * x + z * z < 700 * 700; return o.visible; };
/** From the axes of a model that looks to a bearing to metres in the world, and back. */
const turned = (o: THREE.Object3D, look: number) => { const a = (look * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return (x: number, z: number): P2 => [o.position.x + x * c - z * s, o.position.z + x * s + z * c]; };
const turnedBack = (o: THREE.Object3D, look: number) => { const a = (look * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), { x: ox, z: oz } = o.position; return (x: number, z: number): P2 => [(x - ox) * c + (z - oz) * s, (z - oz) * c - (x - ox) * s]; };
/** The large boulders on dry ground, as outlines nobody rides through. */
const LUMPS = STONES.filter((b) => !b.wet && b.r > 1.15 && b.z < -20).map((b) => Array.from({ length: 6 }, (_, i): P2 => { const a = i * 1.0472; return [b.x + Math.cos(a) * b.r * 0.95, b.z + Math.sin(a) * b.r * 0.95]; }));
/** Where rock or ice stand more than 0.7 m above the ground, measured on the finished model. */
const ROCK: P2[] = [[-96, -32], [-78, -43], [-60, -52], [-52, -61], [-46, -65], [-36, -59], [-30, -53], [-24, -43], [-18, -44], [-12, -56], [0, -56.5], [6, -48], [12, -44], [18, -41], [30, -47], [42, -52], [54, -59], [61, -61], [72, -52], [84, -46], [96, -38], [96, 76], [84, 108], [66, 152], [36, 164], [24, 182], [0, 161], [-36, 138], [-54, 116], [-78, 110], [-96, 84]];

export default [
  {
    name: 'Fish Creek Falls', lat: 40.481454, lon: -106.77144, look: LOOK, body: [ROCK, ...LUMPS], build: falls,
    fit(o, land) {
      const u = o.userData as Works, y = o.position.y, at = turned(o, LOOK), low: Land = (x, z) => { const h = land(...at(x, z)); return h === null ? null : h - y; }, probe: (number | null)[] = [];
      for (let z = -210; z <= 210; z += 42) for (let x = -170; x <= 130; x += 50) probe.push(low(x, z));
      const mark = probe.map((v) => v?.toFixed(2)).join();
      u.ground = (x, z) => low(x, z) ?? guess(x, z);
      if (mark !== u.seen) { u.seen = mark; if (u.snow !== null) u.start(u.ground, u.snow); }
    },
    visit(o, _time, night, x, z, world) {
      const u = o.userData as Works, snow = !!world.region.snow, close = x * x + z * z < 700 * 700;
      if (u.ground && u.snow !== snow) { u.start(u.ground, u.snow = snow); }
      u.todo.shift()?.();
      u.people.visible = snow && close && night < 0.5; u.mist.visible = close;
      if (close && !o.userData.floor) {
        // One rides on the snow over the ice, and in summer wades through shallow water.
        o.userData.floor = true;
        const back = turnedBack(o, LOOK);
        world.walkways.push((a, b, ground, height) => {
          const [s, t] = back(a, b);
          if (t > -52 || t < -210 || s > 8 || s < -140 || away(s, t, [-16.2, -126.6], [-20.9, -117.3]) < 1.5) return undefined;
          const y0 = o.position.y, deep = u.snow ? 0 : 0.4, k = Math.hypot((s - POND.x) / POND.w, (t - POND.z) / POND.d) / rim(Math.atan2((t - POND.z) / POND.d, (s - POND.x) / POND.w));
          let y = k < 1.04 ? y0 + u.water.pool + crust(s, t) - deep : -Infinity;
          if (y === -Infinity) { const p = nearest(u.water.down, s, t); if (Math.hypot(p.x - s, p.z - t) < p.w * 0.98) y = y0 + p.y + 0.18 - deep; }
          return y > ground && height > y - 1.6 ? y : undefined;
        });
      }
      return false;
    },
    move(o, time) {
      const u = o.userData as Works;
      if (!u.ground && u.snow === null) { u.snow = true; u.alone(); }
      // Only in summer: in winter the ice is in the same picture.
      if (u.picture && u.snow === false) u.picture.offset.y = (time * 0.62) % 1;
      if (u.people.visible && u.snow) u.people.userData.pose(time);
    },
  },
  {
    name: 'Fish Creek Falls footbridge', lat: 40.4819795, lon: -106.772723, look: 61, build: bridge,
    // The railings. The way between them is open.
    body: [-1, 1].map((e): P2[] => [[-SPAN, e * 1.14], [SPAN, e * 1.14], [SPAN, e * 1.3], [-SPAN, e * 1.3]]),
    fit(o, land) {
      const e = turned(o, 61), [a, p, q, b] = [-SPAN - SLOPE, -SPAN, SPAN, SPAN + SLOPE].map((x) => land(...e(x, 0)));
      if (a === null || p === null || q === null || b === null) return;
      // Nearly level, as built: the lower end is lifted half the way.
      const high = Math.max(p, q), way: Way = [a + 0.05, mix(p, high, 0.5) + 0.95, mix(q, high, 0.5) + 0.95, b + 0.05];
      o.userData.way = way; o.userData.lay(way, o.position.y);
    },
    visit(o, _t, _n, x, z, world) {
      const u = o.userData;
      if (near(o, x, z) && u.way && !u.floor) {
        u.floor = true;
        const back = turnedBack(o, 61);
        world.walkways.push((a, b, _ground, height) => { const [s, w] = back(a, b), y = over(u.way, s) + 0.06; return Math.abs(s) < SPAN + SLOPE && Math.abs(w) < 1.15 && height > y - 1.5 ? y : undefined; });
      }
      return false;
    },
  },
  {
    name: 'Fish Creek Falls overlook', lat: 40.4823984, lon: -106.7730852, look: 163, build: overlook,
    body: [[...RIM, ...INNER]],
    fit(o, land) {
      // As high as the hill behind it, so that only the front stands on its wall.
      const e = turned(o, 163), all = [land(...e(0, 1.3)), land(...e(-3.6, 1)), land(...e(4.6, 0.9))].filter((v) => v !== null);
      if (all.length !== 3) return;
      const high = o.userData.high = Math.max(...all) + 0.05;
      o.children[0].position.y = high - o.position.y;
      o.userData.lay((x: number, z: number) => (land(...e(x, z)) ?? high) - high);
    },
    visit(o, _t, _n, x, z, world) {
      const u = o.userData;
      if (near(o, x, z) && u.high !== undefined && !u.floor) {
        u.floor = true;
        const back = turnedBack(o, 163);
        world.walkways.push((a, b, ground, height) => { const [s, w] = back(a, b), y = mix(u.high, ground + 0.04, ramp(5.4, RAMP, s)); return s > -4.9 && s < RAMP && w > -2.1 && w < 2.6 && height > y - 1.6 ? Math.max(ground, y) : undefined; });
      }
      return false;
    },
  },
] satisfies Landmark[];
