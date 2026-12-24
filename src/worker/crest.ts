import { BLOCK, HOUSE, ROAD, SHINGLE, Surf } from './geom';
import { inRing } from './rings';
import { type Spot, Trim } from './trim';

// The old fronts of the Low Countries and of the Hanseatic towns do not end at the roof. They rise above it in steps, in a bell, or in a narrow neck with a beam to hoist things in.

const STEP = 0, BELL = 1, NECK = 2, SPOUT = 3;
/** x, z: the middle of the front. deep: how far the roof behind it reaches. high: how far the front rises above the walls, rise: the roof. */
export interface Crest { x: number; z: number; nx: number; nz: number; half: number; deep: number; kind: number; high: number; rise: number }

/** Looks for the narrow end of a deep house that faces a street and has a neighbour wall to wall. Others keep a straight ledge. */
export function crestOf(r: number[], turn: number, seed: number, steps: number, at: (x: number, z: number) => number): Crest | null {
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const dx = (r[i] - r[j]) * turn, dz = (r[i + 1] - r[j + 1]) * turn, len = Math.hypot(dx, dz);
    if (len < 3.4 || len > 8.8) continue;
    const tx = dx / len, tz = dz / len, nx = tz, nz = -tx, x = (r[i] + r[j]) / 2, z = (r[i + 1] + r[j + 1]) / 2, half = len / 2;
    let street = false;
    for (let d = 1.5; d < 15 && !street; d += 1.5) { const m = at(x + nx * d, z + nz * d); if (m & ROAD) street = true; else if (m & (HOUSE | BLOCK)) break; }
    if (!street || ![-1, 1].some((s) => at(x + tx * s * (half + 1.7) - nx * 3, z + tz * s * (half + 1.7) - nz * 3) & HOUSE)) continue;
    let deep = 0;
    while (deep < 14 && [-0.42, 0.42].every((s) => inRing(r, x + tx * len * s - nx * (deep + 1), z + tz * len * s - nz * (deep + 1)))) deep++;
    if (deep < Math.max(5, len)) continue;
    const q = (seed * 139) % 1, k = (q - steps) / (1 - steps), kind = q < steps ? STEP : k < 0.36 ? BELL : k < 0.7 ? NECK : SPOUT, rise = Math.min(4.4, half * (1.02 + ((seed * 71) % 1) * 0.25));
    return { x, z, nx, nz, half, deep, kind, rise: kind === BELL || kind === NECK ? rise * 0.82 : rise, high: kind === STEP ? rise * 1.14 : kind === SPOUT ? rise + 0.9 : Math.max(3, half * (kind === BELL ? 1.4 : 1.55)) };
  }
  return null;
}

/** Half the width of the front at each height, from the top of the walls upwards. Both as shares, but for the steps. */
const CURVE: Record<number, [number, number][]> = {
  [BELL]: [[1, 0], [0.97, 0.05], [0.8, 0.15], [0.65, 0.27], [0.55, 0.42], [0.5, 0.58], [0.47, 0.72], [0.4, 0.84], [0.28, 0.93], [0.13, 0.985], [0, 1]],
  [NECK]: [[1, 0], [0.95, 0.03], [0.78, 0.1], [0.65, 0.19], [0.56, 0.31], [0.5, 0.45], [0.46, 0.52]],
};

/** Builds the front above the walls and the roof behind it. y: where the walls end. bays, fh, floors: the grid of the wall below, which goes on. */
export function crest(c: Crest, y: number, bays: number, fh: number, floors: number, b: { rgb: number; skin: number; seed: number; roof: number }, stone: number, hoist: boolean, wall: Surf, roof: Surf, trim: Trim) {
  const { half: W, high: H, rise: R, nx, nz } = c, tx = -nz, tz = nx, at = (t: number, o: number): [number, number] => [c.x + tx * t + nx * o, c.z + tz * t + nz * o], P = (t: number, h: number, o: number): [number, number, number] => { const [x, z] = at(t, o); return [x, y + h, z]; };
  const four = (t: number[], h: number[], u: (t: number) => number, v: (h: number) => number, bay: number, tall: number, top: number, off = 0) => {
    const p = t.map((e, i) => { const [x, z] = at(e, off); return wall.vert(x, y + h[i], z, nx, 0, nz, u(e), v(h[i]), b.rgb, b.skin); });
    for (let i = 0; i < 4; i++) wall.more(bay, tall, b.seed, top);
    wall.quad(p[1], p[0], p[3], p[2]);
  };
  const w = Math.min(0.8, W * 0.32), up = Math.min(H * 0.46, 2.4), bay = (2 * W) / bays, neck = Math.max(0.85, W * 0.44), quad = (t0: number, t1: number, h0: number, t2: number, t3: number, h1: number) => four([t0, t1, t2, t3], [h0, h0, h1, h1], (t) => (t + W) / bay, (h) => floors + h / fh, bay, fh, floors);
  // Leaves out the window, which is a bay of its own.
  const slab = (a: number, h0: number, e: number, h1: number) => {
    if (h1 - h0 < 0.005) return;
    if (h0 < up && h1 > up + 0.005) { const m = a + ((e - a) * (up - h0)) / (h1 - h0); slab(a, h0, m, up); slab(m, up, e, h1); return; }
    if (h1 <= up + 0.005) for (const s of [-1, 1]) quad(s > 0 ? w : -a, s > 0 ? a : -w, h0, s > 0 ? e : -w, s > 0 ? w : -e, h1); else quad(-a, a, h0, e, -e, h1);
  };
  four([-w, w, w, -w], [0, 0, up, up], (t) => (t + w) / (2 * w), (h) => 1 + h / up, 2 * w, up, 3);
  const q: Spot = { x: c.x, z: c.z, tx, tz, nx, nz };
  // The top of the wall, as thick as the wall is; and a band of stone along the edge of the front.
  const edge = (line: [number, number][], band: number) => {
    for (let i = 0; i + 1 < line.length; i++) for (const s of [-1, 1]) {
      const [a, h0] = line[i], [e, h1] = line[i + 1], l = Math.hypot(e - a, h1 - h0) || 1, ox = ((h1 - h0) / l) * s, oy = (a - e) / l;
      trim.face(P(a * s, h0, 0.07), P(e * s, h1, 0.07), P(e * s, h1, -0.3), P(a * s, h0, -0.3), [tx * ox, oy, tz * ox], stone);
      if (band) trim.face(P(a * s, h0, 0.07), P(e * s, h1, 0.07), P(Math.max(0, e - band) * s, h1 - band * 0.6, 0.07), P(Math.max(0, a - band) * s, Math.max(0, h0 - band * 0.6), 0.07), [nx, 0, nz], stone);
    }
  };
  if (c.kind === STEP) {
    const n = Math.max(4, Math.min(6, Math.round(W / 0.6))), tall = H / n;
    for (let i = 0; i < n; i++) {
      const a = W - ((W - 0.5) * i) / (n - 1), next = i + 1 < n ? W - ((W - 0.5) * (i + 1)) / (n - 1) : 0;
      slab(a, i * tall, a, (i + 1) * tall);
      for (const s of [-1, 1]) { const o = next ? next - 0.05 : -0.001; trim.box(q, s > 0 ? o : -a - 0.05, s > 0 ? a + 0.05 : -o, y + (i + 1) * tall, y + (i + 1) * tall + 0.11, -0.3, 0.08, stone); trim.face(P(a * s, i * tall, 0), P(a * s, (i + 1) * tall, 0), P(a * s, (i + 1) * tall, -0.28), P(a * s, i * tall, -0.28), [tx * s, 0, tz * s], b.rgb); }
    }
  } else if (c.kind === SPOUT) {
    const e = 0.42, knee = H * 0.84;
    slab(W, 0, e, knee); slab(e, knee, e, H); edge([[W, 0], [e, knee], [e, H]], 0); trim.box(q, -e - 0.1, e + 0.1, y + H, y + H + 0.14, -0.32, 0.12, stone);
  } else {
    const line = CURVE[c.kind].map(([a, h]) => [c.kind === NECK ? neck + ((a - 0.46) / 0.54) * (W - neck) : a * W, h * H] as [number, number]);
    if (c.kind === BELL) { for (let i = 0; i + 1 < line.length; i++) slab(line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]); edge(line, 0.2); trim.box(q, -0.3, 0.3, y + H - 0.1, y + H + 0.22, -0.2, 0.12, stone); }
    else { // scrolls of stone lean against the neck, and a small gable of stone closes it
      const knee = H * 0.8; slab(neck, 0, neck, knee); edge(line, 0);
      for (let i = 0; i + 1 < line.length; i++) for (const s of [-1, 1]) trim.face(P(neck * s, line[i][1], 0.03), P(line[i][0] * s, line[i][1], 0.03), P(line[i + 1][0] * s, line[i + 1][1], 0.03), P(neck * s, line[i + 1][1], 0.03), [nx, 0, nz], stone);
      edge([[neck, line[line.length - 1][1]], [neck, knee]], 0.13); trim.box(q, -neck - 0.14, neck + 0.14, y + knee, y + knee + 0.16, -0.3, 0.2, stone);
      const cap: [number, number][] = (b.seed * 31) % 1 < 0.5 ? [[neck + 0.06, knee + 0.16], [0, H]] : [[neck, knee + 0.16], [neck * 0.86, H * 0.93], [neck * 0.5, H * 0.985], [0, H]];
      edge(cap, 0); for (let i = 0; i + 1 < cap.length; i++) trim.face(P(-cap[i][0], cap[i][1], 0.06), P(cap[i][0], cap[i][1], 0.06), P(cap[i + 1][0], cap[i + 1][1], 0.06), P(-cap[i + 1][0], cap[i + 1][1], 0.06), [nx, 0, nz], stone);
    }
  }
  if (hoist) { const h = y + Math.min(up + 0.32, H * 0.74); trim.box(q, -0.07, 0.07, h, h + 0.17, 0, 0.95, 0x2b2622); trim.bar([q.x + nx * 0.82, h, q.z + nz * 0.82], [q.x + nx * 0.82, h - 0.24, q.z + nz * 0.82], 0.022, 0x1c1c1c); }
  // The roof. Behind a neck or a bell it slopes back to the front as well, so that they stand out against the sky.
  const free = c.kind === BELL || c.kind === NECK ? Math.min(W * 0.9, c.deep * 0.4) : 0, k = Math.hypot(R, W), o0 = -0.06, o1 = -c.deep, tile = (t: number, h: number, o: number, n: [number, number, number], u: number, v: number) => roof.vert(...P(t, h, o), ...n, u, v, b.roof, SHINGLE);
  for (const s of [-1, 1]) {
    const n: [number, number, number] = [(tx * s * R) / k, W / k, (tz * s * R) / k], v = [tile(W * s, 0, o0, n, 0, 0), tile(W * s, 0, o1, n, c.deep, 0), tile(0, R, o1, n, c.deep, k), tile(0, R, o0 - free, n, free, k)];
    if (s < 0) roof.quad(v[0], v[1], v[2], v[3]); else roof.quad(v[1], v[0], v[3], v[2]);
  }
  if (free) { const l = Math.hypot(R, free), n: [number, number, number] = [(nx * R) / l, free / l, (nz * R) / l]; roof.tri(tile(W, 0, o0, n, 2 * W, 0), tile(-W, 0, o0, n, 0, 0), tile(0, R, o0 - free, n, W, l)); }
  const [ax, az] = at(-W, o1), [bx, bz] = at(W, o1), [mx, mz] = at(0, o1), t = [wall.vert(ax, y, az, -nx, 0, -nz, 0, floors, b.rgb, b.skin), wall.vert(bx, y, bz, -nx, 0, -nz, bays, floors, b.rgb, b.skin), wall.vert(mx, y + R, mz, -nx, 0, -nz, bays / 2, floors + R / fh, b.rgb, b.skin)];
  for (let i = 0; i < 3; i++) wall.more(bay, fh, b.seed, floors);
  wall.tri(t[0], t[1], t[2]);
}
