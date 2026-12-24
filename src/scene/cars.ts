import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** What a point of a car belongs to; the shader in materials.ts treats each kind of part in its own way. */
const RUBBER = 0, PAINT = 1, CHROME = 3, CABIN = 4;

/** All lengths in metres, all places along the car from 0 at the front to 1 at the back. */
export interface Shape {
  long: number; wide: number; /** Heights of the bonnet at its front and back, of the window line, the roof and the tail. */ nose: number; cowl: number; belt: number; roof: number; tail: number;
  /** Where the windscreen starts and ends, and where the rear window starts and ends. */ w0: number; w1: number; r0: number; r1: number;
  /** The posts between the side windows, and where the last of these windows ends. */ posts: number[]; last: number;
  wheel: number; axles: [number, number]; /** How much narrower the roof is than the doors. */ lean: number;
  /** Height of the grille, and how far the tail lamps reach up and down the sides. */ grille: number; lamps: number; /** Dark plastic along the bottom. */ sill: number; bed?: boolean;
}
export const SHAPES: Shape[] = [
  // A saloon, a tall family car, a small hatchback, a pickup and a van.
  { long: 4.84, wide: 1.85, nose: 0.76, cowl: 0.98, belt: 1.0, roof: 1.455, tail: 1.06, w0: 0.255, w1: 0.425, r0: 0.665, r1: 0.875, posts: [0.475, 0.665], last: 0.785, wheel: 0.342, axles: [0.19, 0.785], lean: 0.2, grille: 0.2, lamps: 0, sill: 0.25 },
  { long: 4.62, wide: 1.89, nose: 0.92, cowl: 1.1, belt: 1.13, roof: 1.7, tail: 1.14, w0: 0.235, w1: 0.385, r0: 0.875, r1: 0.965, posts: [0.47, 0.69], last: 0.885, wheel: 0.372, axles: [0.19, 0.795], lean: 0.17, grille: 0.27, lamps: 0.1, sill: 0.36 },
  { long: 4.22, wide: 1.79, nose: 0.78, cowl: 1.0, belt: 1.03, roof: 1.48, tail: 1.06, w0: 0.235, w1: 0.405, r0: 0.845, r1: 0.965, posts: [0.49, 0.72], last: 0.86, wheel: 0.325, axles: [0.195, 0.815], lean: 0.18, grille: 0.13, lamps: 0.05, sill: 0.26 },
  { long: 5.6, wide: 1.98, nose: 1.13, cowl: 1.25, belt: 1.27, roof: 1.9, tail: 1.3, w0: 0.265, w1: 0.365, r0: 0.625, r1: 0.655, posts: [0.44, 0.55], last: 0.622, wheel: 0.41, axles: [0.175, 0.79], lean: 0.15, grille: 0.36, lamps: 0.22, sill: 0.36, bed: true },
  { long: 5.35, wide: 2.0, nose: 1.02, cowl: 1.24, belt: 1.28, roof: 2.32, tail: 1.28, w0: 0.115, w1: 0.265, r0: 0.982, r1: 0.996, posts: [], last: 0.355, wheel: 0.36, axles: [0.17, 0.79], lean: 0.1, grille: 0.24, lamps: 0.3, sill: 0.34 },
];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
type P = [number, number, number];

/** The line through some points, with its corners rounded off. */
function bent(q: [number, number][], soft: number) {
  const on = (x: number) => { let i = 1; while (i < q.length - 1 && q[i][0] < x) i++; const [a, b] = [q[i - 1], q[i]]; return mix(a[1], b[1], Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0] || 1)))); };
  return (x: number) => {
    for (let i = 1; i < q.length - 1; i++) {
      const r = Math.min(soft, (q[i][0] - q[i - 1][0]) * 0.48, (q[i + 1][0] - q[i][0]) * 0.48), d = x - q[i][0];
      if (Math.abs(d) < r) { const t = (d + r) / (2 * r), a = on(q[i][0] - r), b = on(q[i][0] + r); return (1 - t) ** 2 * a + 2 * t * (1 - t) * q[i][1] + t * t * b; }
    }
    return on(x);
  };
}

/** A car that points to -z. The fine one stands up to being looked at from the saddle, the other is for the far end of the street. */
export function fineCar(kind: number, coarse = false): THREE.BufferGeometry {
  const S = SHAPES[kind], L = S.long, W = S.wide / 2, z = (t: number) => (t - 0.5) * L;
  const parts: THREE.BufferGeometry[] = [];
  /** cab: where on the cabin each point lies, see cabin below. */
  const add = (g: THREE.BufferGeometry, part: number, colour: number, crease = 0.6, cab?: number[]) => {
    if (cab) g.setAttribute('cab', new THREE.Float32BufferAttribute(cab, 2));
    let o = g.index ? g.toNonIndexed() : g;
    o.deleteAttribute('uv');
    if (crease) { o.deleteAttribute('normal'); o = toCreasedNormals(o, crease); }
    const n = o.attributes.position.count, c = new THREE.Color(colour), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    o.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.setAttribute('part', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
    if (!cab) o.setAttribute('cab', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    parts.push(o);
  };
  /** A skin over a grid of points. */
  const sheet = (rows: P[][], flip = false, marks?: number[][][]): [THREE.BufferGeometry, number[] | undefined] => {
    const pos: number[] = [], cab: number[] = [];
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < rows[i].length; j++) {
      const at = flip ? [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]] : [[i, j], [i + 1, j + 1], [i, j + 1], [i, j], [i + 1, j], [i + 1, j + 1]];
      for (const [a, b] of at) { pos.push(...rows[a][b]); if (marks) cab.push(...marks[a][b]); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return [g, marks ? cab : undefined];
  };

  // The body below the windows: cross sections from the front bumper to the back one.
  const deckAt = (t: number) => (t < S.w0 ? mix(S.nose, S.cowl, ease(-0.03, S.w0 * 1.1, t) ** 0.75) : t < S.r1 ? mix(S.cowl, S.belt, ease(S.w0, S.w0 + 0.2, t)) : mix(S.belt, S.tail, ease(S.r1 - 0.02, S.r1 + 0.05, t)));
  const corner = kind === 3 || kind === 4 ? 0.26 : 0.4, round = (t: number) => { const e = Math.min(t, 1 - t) * L; return e < corner ? Math.sqrt(Math.max(0, 1 - (1 - e / corner) ** 2.5)) : 1; }; // seen from above the corners are round
  const body: P[][] = [], N = coarse ? 20 : 64;
  const side: [number, number][] = coarse ? [[0.93, 0], [0.97, 0.25], [1, 0.72], [0.93, 0.93], [0.6, 1], [0, 1.01]]
    : [[0.88, 0], [0.955, 0.035], [0.975, 0.16], [0.966, 0.38], [0.974, 0.58], [0.996, 0.7], [1, 0.755], [0.99, 0.82], [0.968, 0.885], [0.925, 0.945], [0.86, 0.977], [0.72, 0.994], [0.4, 1.008], [0, 1.013]];
  for (let i = 0; i <= N; i++) {
    const t = i / N, s = mix(t, 0.5 - 0.5 * Math.cos(Math.PI * t), 0.6), e = 1 - round(s), top = deckAt(s) - e * (s < 0.5 ? 0.1 : 0.07), w = W * mix(0.8, 1, 1 - e), low = 0.2 + (S.sill - 0.25) * 0.4 + e * 0.12, h = top - low, row: P[] = [];
    // The wings stand out a little over the wheels.
    const flare = (b: number) => { let f = 0; for (const a of S.axles) f = Math.max(f, Math.exp(-((((s - a) * L) / 0.42) ** 2))); return f * 0.024 * ease(0, 0.15, b) * (1 - ease(0.62, 0.85, b)); };
    for (const [a, b] of side) row.push([-w * a - flare(b), low + h * b, z(s)]);
    for (const [a, b] of side.slice(0, -1).reverse()) row.push([w * a + flare(b), low + h * b, z(s)]);
    body.push(row);
  }
  add(sheet(body)[0], PAINT, 0xffffff, 0.75);
  for (const e of [0, N]) { const r = body[e], m: P[] = r.map(([x]) => [x, r[0][1], r[0][2]]); add(sheet([r, m], e === 0)[0], PAINT, 0xffffff, 0.3); }
  add(new THREE.BoxGeometry(W * 2 - 0.42, 0.5, L * 0.9).translate(0, 0.46, 0), RUBBER, 0x08090a, 0); // dark inside the wheel arches

  // The cabin: one smooth shell over the doors. The shader cuts the windows into it. It needs to know how far up and over a point is
  // (0 at the doors, 1 in the middle of the roof) and how far along the car.
  const top = bent([[S.w0, S.cowl - 0.02], [S.w1, S.roof - 0.045], [mix(S.w1, S.r0, 0.4), S.roof], [S.r0, S.roof - (kind === 0 ? 0.07 : 0.05)], [S.r1, deckAt(S.r1) - 0.02]], 0.055);
  const M = coarse ? 5 : 14, cuts: number[] = [], shell: P[][] = [], marks: number[][][] = [];
  for (const [a, b, n] of [[S.w0, S.w1, coarse ? 3 : 12], [S.w1, S.r0, coarse ? 3 : 12], [S.r0, S.r1, coarse ? 3 : 12]]) for (let i = 0; i < n; i++) cuts.push(mix(a, b, i / n));
  cuts.push(S.r1);
  const e = kind === 4 ? 0.3 : 0.4, wide = W * 0.935;
  const point = (t: number, v: number): P => {
    const a = (v * Math.PI) / 2, px = Math.cos(a) ** e, py = Math.sin(a) ** e, foot = deckAt(t) - 0.03, x = wide * px * (1 - S.lean * py);
    const bow = (1 - (x / wide) ** 2) * (0.12 * (1 - ease(S.w0, S.w1 + 0.08, t)) - (kind === 4 ? 0.02 : 0.07) * ease(S.r0 - 0.05, S.r1, t));
    return [x, foot + Math.max(0, top(t) - foot) * py, z(t) - bow];
  };
  for (const t of cuts) {
    const row: P[] = [], mark: number[][] = [];
    for (let j = 0; j <= M * 2; j++) { const v = 1 - Math.abs(j / M - 1), [x, y, zz] = point(t, v); row.push([j < M ? -x : x, y, zz]); mark.push([v, t]); }
    shell.push(row); marks.push(mark);
  }
  const [skin, cab] = sheet(shell, false, marks);
  add(skin, CABIN, 0xffffff, 0.8, cab);
  if (S.bed) { const a = S.r1 + 0.012, b = 0.975, y = S.tail + 0.02; add(new THREE.BoxGeometry(W * 1.62, 0.03, (b - a) * L).translate(0, y, z((a + b) / 2)), RUBBER, 0x121314, 0); }

  // Mirrors, handles, plates and wipers.
  const R = S.wheel;
  if (!coarse) {
    const blob = (x: number, y: number, zz: number, a: number, b: number, c: number, part: number, colour: number) => add(new THREE.SphereGeometry(1, 14, 10).scale(a, b, c).translate(x, y, zz), part, colour, 0), high = kind > 2 ? 1.5 : 1;
    for (const s of [-1, 1]) {
      const my = S.belt + 0.075 * high, mz = z(S.w0 + 0.075), mx = W + 0.075;
      blob(s * mx, my, mz, 0.1, 0.068 * high, 0.06, PAINT, 0xffffff); blob(s * mx, my, mz + 0.034, 0.086, 0.054 * high, 0.034, CHROME, 0x9aa2a8);
      add(new THREE.BoxGeometry(0.16, 0.03, 0.06).translate(s * (mx - 0.1), my - 0.05 * high, mz), RUBBER, 0x101112, 0);
      for (const p of S.posts.length ? S.posts : [S.last]) add(new THREE.CapsuleGeometry(0.012, 0.14, 3, 8).rotateX(Math.PI / 2).translate(s * (W * 0.992 + 0.006), S.belt - 0.15, z(p) - 0.14), PAINT, 0xd8d8d8, 0);
    }
    add(new THREE.BoxGeometry(0.4, 0.115, 0.012).translate(0, S.lamps > 0.15 ? 0.62 : S.tail - 0.36, z(1) + 0.012), RUBBER, 0xcfd0ca, 0); add(new THREE.BoxGeometry(0.4, 0.115, 0.012).translate(0, 0.44 + (S.sill - 0.25) * 0.6, z(0) - 0.012), RUBBER, 0xcfd0ca, 0);
    for (const x of [-0.42, 0.2]) { const p = point(S.w0 + 0.012, 0.85); add(new THREE.BoxGeometry(0.6, 0.012, 0.02).rotateZ(0.06).translate(x, p[1] + 0.03, p[2] - 0.05), RUBBER, 0x101112, 0); }
    if (kind === 1) for (const s of [-1, 1]) { const a = point(S.w1 + 0.03, 0.62), b = point(S.r0 - 0.02, 0.62); add(new THREE.CapsuleGeometry(0.014, b[2] - a[2], 3, 8).rotateX(Math.PI / 2).translate(s * (a[0] - 0.02), Math.min(a[1], b[1]) + 0.022, (a[2] + b[2]) / 2), RUBBER, 0x191a1c, 0); } // rails on the roof
  }

  // Wheels: a tyre with a round shoulder and a rim with five double spokes.
  const tyre = new THREE.LatheGeometry((coarse ? [[0.62, -0.1], [1, -0.08], [1, 0.08], [0.62, 0.1]] : [[0.66, -0.085], [0.82, -0.108], [0.94, -0.104], [0.99, -0.082], [1, -0.04], [1, 0.04], [0.99, 0.082], [0.94, 0.104], [0.82, 0.108], [0.66, 0.085]]).map(([r, y]) => new THREE.Vector2(r * R, y)), coarse ? 12 : 28);
  for (const s of [-1, 1]) for (const a of S.axles) {
    const put = (g: THREE.BufferGeometry, part: number, colour: number) => add(g.rotateZ(-s * Math.PI / 2).translate(s * (W - 0.105), R, z(a)), part, colour, 0);
    put(tyre.clone(), RUBBER, 0x131414);
    if (coarse) { put(new THREE.CylinderGeometry(R * 0.64, R * 0.64, 0.16, 10), CHROME, 0x808488); continue; }
    put(new THREE.CylinderGeometry(R * 0.64, R * 0.64, 0.03, 20), RUBBER, 0x17191b);
    put(new THREE.TorusGeometry(R * 0.655, 0.012, 6, 28).rotateX(Math.PI / 2).translate(0, 0.088, 0), CHROME, 0xa9aeb2);
    put(new THREE.CylinderGeometry(R * 0.12, R * 0.15, 0.05, 12).translate(0, 0.075, 0), CHROME, 0x9da2a6);
    for (let i = 0; i < 5; i++) for (const o of [-0.13, 0.13]) { const w = (i / 5) * Math.PI * 2 + o; put(new THREE.BoxGeometry(0.03, 0.03, R * 0.56).translate(0, 0.07, R * 0.37).rotateY(w), CHROME, 0xa4a9ad); }
  }
  return mergeGeometries(parts)!;
}

/** How many of a hundred cars are of each shape. Americans drive tall cars and pickups, Europeans and Japanese small ones. */
const STREETS: Record<string, number[]> = { us: [27, 43, 7, 16, 7], ca: [26, 43, 10, 15, 6], au: [22, 40, 18, 14, 6], mx: [36, 27, 22, 9, 6], br: [32, 24, 33, 6, 5], cn: [45, 38, 9, 1, 7], in: [30, 26, 36, 1, 7], jp: [26, 24, 36, 0, 14], '': [23, 31, 34, 1, 11] };
/** Which shape a car has, from a number between 0 and 1 that belongs to it. */
export function shapeOf(cc: string, seed: number): number {
  const s = STREETS[cc] ?? STREETS[''];
  let v = seed * 100, k = 0;
  while (k < s.length - 1 && (v -= s[k]) >= 0) k++;
  return k;
}
/** Most cars are white, black or grey, everywhere. Vans are nearly always white. */
const PAINTS = [0xe4e5e3, 0xe4e5e3, 0xe4e5e3, 0xdcdedd, 0xdedbd2, 0x101113, 0x101113, 0x15171a, 0x121416, 0x4b4f53, 0x4b4f53, 0x5d6165, 0x393c40, 0xa3a7aa, 0xa3a7aa, 0x8b9093, 0x1b2a40, 0x24374f, 0x3f566d, 0x5c1518, 0x7b1a1c, 0x2c3a33, 0x6f6759].map((c) => new THREE.Color(c));
export const paintOf = (kind: number, seed: number) => PAINTS[kind === 4 && (seed * 613) % 1 < 0.7 ? 0 : Math.floor((seed * 997) % PAINTS.length)];
