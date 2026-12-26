import { smooth } from '../shared/geo';
import { BLOCK, HOUSE, LAWN, Mask, ROAD, WATER, WOOD } from './geom';
import { type Line, spot } from './streets';
import { RAIL } from './ways';

// What covers the bare ground where no photo shows it. The map draws lawns, parks and squares only where somebody has bothered to, so the rest has to be
// guessed from what stands around: between houses that stand wall to wall it is paved, however wide the square in the middle is, among single houses it is lawn.

/** Marks on a mask of its own: land used for trade and works, squares, what satellites see as fields or woods, and what is drawn as something else anyway. */
export const HARD = 1, SQUARE = 2, WILD = 4, OTHER = 8, RESIDENTIAL = 16, OPEN_GRASS = 32;
/** Coarse cells along one side of a square of the map, each about a dozen metres wide, and points of the finished picture. */
export const C = 128;
const N = 1024, STEP = N / C;

/** Sums over the cells up to r away, for each cell. */
function around(from: Float32Array, r: number): Float32Array {
  const w = C + 1, all = new Float64Array(w * w), out = new Float32Array(C * C);
  for (let j = 0; j < C; j++) for (let i = 0, run = 0; i < C; i++) { run += from[j * C + i]; all[(j + 1) * w + i + 1] = all[j * w + i + 1] + run; }
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    const a = Math.max(0, i - r), b = Math.min(C, i + r + 1), c = Math.max(0, j - r), d = Math.min(C, j + r + 1);
    out[j * C + i] = all[d * w + b] - all[c * w + b] - all[d * w + a] + all[c * w + a];
  }
  return out;
}

/** Where the ground is bare (0), and what lies there otherwise: a large house (1), a small one (2), something else (3). */
function plan(mask: Mask, soil: Mask): Uint8Array {
  const out = new Uint8Array(N * N), a = mask.a, M = mask.n / N, S = N / soil.n;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const m = a[j * M * mask.n + i * M];
    out[j * N + i] = m & BLOCK ? 1 : m & HOUSE ? 2 : m & (ROAD | WATER | WOOD | LAWN) || soil.a[Math.floor(j / S) * soil.n + Math.floor(i / S)] & OTHER ? 3 : 0;
  }
  return out;
}

/** How much each coarse cell looks like the middle of a town, from 0 to 1. Streets, water and mapped lawns are left out of the count: the widest avenue is as much town as the houses along it. */
function towns(what: Uint8Array, soil: Mask, gardens: boolean): Float32Array {
  const big = new Float32Array(C * C), small = new Float32Array(C * C), bare = new Float32Array(C * C), hard = new Float32Array(C * C), square = new Float32Array(C * C), wild = new Float32Array(C * C), S = N / soil.n;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = Math.floor(j / STEP) * C + Math.floor(i / STEP), w = what[j * N + i];
    if (w === 1) big[o]++; else if (w === 2) small[o]++; else if (!w) bare[o]++;
    if (j % S || i % S) continue;
    const s = soil.a[(j / S) * soil.n + i / S];
    if (s & HARD) hard[o] += S * S;
    if (s & SQUARE) square[o] += S * S;
    if (s & WILD) wild[o] += S * S;
  }
  const near = [big, small, bare].map((f) => around(f, 4)), far = [big, small, bare].map((f) => around(f, 9)), quarter = [big, small, bare].map((f) => around(f, 15)), sq = around(square, 4), wd = around(wild, 2), out = new Float32Array(C * C), full = STEP * STEP;
  // Small houses count only where they stand so close that nothing grows between them. In Europe even narrow plots have a garden.
  const few = gardens ? 0.36 : 0.24;
  const dense = (v: Float32Array[], o: number, more: number) => { const all = v[0][o] + v[1][o] + v[2][o] + full; return Math.max(smooth(0.15 + more, 0.32 + more, v[0][o] / all), smooth(few + more, few + 0.14 + more, (v[0][o] + v[1][o]) / all)); };
  for (let o = 0; o < C * C; o++) out[o] = Math.min(1, Math.max(0, Math.max(dense(near, o, 0), dense(far, o, 0.07), dense(quarter, o, 0.14)) + 0.6 * (hard[o] / full) + 0.5 * Math.min(1, sq[o] / full / 9) - 0.45 * (wd[o] / full / 25)));
  return out;
}

/** Where many of the streets around are of stone (1): there the squares and yards between them are too. */
export function aged(lines: Line[], size: number): Float32Array {
  const all = new Float32Array(C * C), some = new Float32Array(C * C);
  for (const l of lines) if (l.rank < 5 && l.rank !== RAIL && l.clear < Infinity) for (let s = 2; s < l.len; s += 5) {
    const q = spot(l, s), i = Math.floor((q.x / size) * C), j = Math.floor((q.z / size) * C);
    if (i < 0 || j < 0 || i >= C || j >= C) continue;
    all[j * C + i]++;
    if (l.stone) some[j * C + i]++;
  }
  const a = around(all, 5), b = around(some, 5);
  return a.map((v, i) => +(b[i] > 5 && b[i] > v * 0.45));
}

/** For the corners of the ground's own squares, for tiles that are only seen from afar. */
export function townAt(mask: Mask, soil: Mask, gardens: boolean): (x: number, z: number) => number {
  const t = towns(plan(mask, soil), soil, gardens), k = mask.k * (C / mask.n), cell = (v: number) => Math.min(C - 1, Math.max(0, Math.floor(v * k)));
  return (x, z) => t[cell(z) * C + cell(x)];
}

/**
 * The same two numbers for each point as from a photo: how surely it is paved, and here in the second one how old the quarter is.
 * A yard or a strip between streets is all one or all the other. Only wide open land may be paved here and green there.
 */
export function soilOf(mask: Mask, soil: Mask, gardens: boolean, old: Float32Array): Uint8Array<ArrayBuffer> {
  const what = plan(mask, soil), town = towns(what, soil, gardens), out = new Uint8Array(N * N * 2), stack = new Int32Array(N * N), metre = mask.n / mask.k / N;
  const local = (i: number, j: number) => {
    const x = Math.min(C - 1.001, Math.max(0, (i + 0.5) / STEP - 0.5)), y = Math.min(C - 1.001, Math.max(0, (j + 0.5) / STEP - 0.5)), a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, o = b * C + a;
    return (town[o] * (1 - u) + town[o + 1] * u) * (1 - v) + (town[o + C] * (1 - u) + town[o + C + 1] * u) * v;
  };
  // After counting the houses, only zero matters. Mark visited ground in the plan itself.
  for (let from = 0; from < N * N; from++) if (!what[from]) {
    // Everything that hangs together. The stack is never emptied but read from its start, so in the end it lists the whole piece.
    let n = 0, sum = 0, age = 0;
    stack[n++] = from; what[from] = 1;
    for (let k = 0; k < n; k++) {
      const o = stack[k], i = o % N, c = Math.floor(o / N / STEP) * C + Math.floor(i / STEP);
      sum += town[c]; age += old[c];
      if (i && !what[o - 1]) { what[o - 1] = 1; stack[n++] = o - 1; }
      if (i < N - 1 && !what[o + 1]) { what[o + 1] = 1; stack[n++] = o + 1; }
      if (o >= N && !what[o - N]) { what[o - N] = 1; stack[n++] = o - N; }
      if (o < N * (N - 1) && !what[o + N]) { what[o + N] = 1; stack[n++] = o + N; }
    }
    const mean = sum / n, own = smooth(5000, 30000, n * metre * metre), stone = age > n / 2 ? 255 : 0;
    for (let k = 0; k < n; k++) { const o = stack[k], v = own ? mean + (local(o % N, Math.floor(o / N)) - mean) * own : mean > 0.5 ? 1 : 0; out[o * 2] = 1 + 254 * smooth(0.47, 0.53, v); out[o * 2 + 1] = stone; }
  }
  // Under the edge of a house or a street goes on what lies beside it. Otherwise a hairline of the other kind would show along every wall.
  // Every filled point has a nonzero first byte. Copy both bytes together.
  const points = new Uint16Array(out.buffer);
  for (const [step, line] of [[1, N], [N, 1]]) for (let l = 0; l < N; l++) for (const dir of [1, -1]) {
    let last = 0, left = 0, o = l * line + (dir > 0 ? 0 : (N - 1) * step);
    for (let k = 0; k < N; k++, o += dir * step) {
      if (points[o]) { last = points[o]; left = 5; }
      else if (left-- > 0) points[o] = last;
    }
  }
  return out;
}
