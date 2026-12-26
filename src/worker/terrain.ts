import type { VectorTile } from '@mapbox/vector-tile';
import { clamp, mix, smooth, TILES } from '../shared/geo';
import { BASIN, LAKE, RIVER } from '../shared/region';
import { areaOf, polygons } from './rings';
import { gridHeight, Ground, LAWN, Mask, PLAIN, ROAD, STONE, Surf, WATER, WOOD, YARD } from './geom';
import type { Elevation, Patch } from './sources';
import type { Trim } from './trim';
import { EXT, Pieces, RAIL, waysOf, type Way } from './ways';

// The shape of the ground. Measured heights are too coarse for a street: they tilt the pavements and let the quays slide into the water.
// So a street is laid the way it is built, level from one side to the other and even along its length, and water lies flat below its walls.

export interface Lake { rings: number[][]; sea: boolean; /** Rivers, canals and ponds: not clear. */ muddy: boolean; /** A basin or a fountain. */ small: boolean }
/** g: the land, which goes on level above the water beside a quay. level: how high the water stands at each corner, or not a number. */
export interface Terrain { g: Ground; level: Float32Array | null; /** 1 where the shore is built, 0 where it slopes. */ built: Uint8Array; /** Squares with water in them. */ wet: Set<number>; /** The colour of the water at a corner, from that of the sea and that of the sea over sand, and how sheltered it is: 0 at sea, 2 on a lake, 4 in a basin. */ hue: (i: number, j: number, sea: [number, number]) => [number, number] }

/**
 * Coarse maps of the tile and a strip around it, with the distance to what was drawn. Every tile has to work out the same heights along its edges as
 * its neighbour. So the squares of these maps lie in the same places for both, and distances are counted in whole numbers.
 */
class Far {
  readonly n: number; private d: Int32Array; private pad: number;
  /** cell: metres between two corners of the ground, each split into `per` squares. rim: corners beyond the edge of the tile. */
  constructor(cells: number, cell: number, private per: number, private rim: number, start = 1e6) { this.n = (cells + rim * 2) * per; this.c = cell / per; this.pad = rim * cell; this.d = new Int32Array(this.n * this.n).fill(start); }
  private c: number;
  private spot(v: number) { return (v + this.pad) / this.c; }
  fill(rings: number[][], value = 0) {
    const { n, c } = this, xs: number[] = [];
    let z0 = Infinity, z1 = -Infinity;
    for (const r of rings) for (let i = 1; i < r.length; i += 2) { z0 = Math.min(z0, r[i]); z1 = Math.max(z1, r[i]); }
    for (let j = Math.max(0, Math.floor(this.spot(z0))); j <= Math.min(n - 1, Math.floor(this.spot(z1))); j++) {
      const z = (j + 0.5) * c - this.pad;
      xs.length = 0;
      for (const r of rings) for (let i = 0, p = r.length - 2; i < r.length; p = i, i += 2) if (r[i + 1] > z !== r[p + 1] > z) xs.push(this.spot(r[i] + ((z - r[i + 1]) / (r[p + 1] - r[i + 1])) * (r[p] - r[i])));
      xs.sort((a, b) => a - b);
      for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.round(xs[q])); i < Math.min(n, Math.round(xs[q + 1])); i++) this.d[j * n + i] = value;
    }
  }
  line(p: number[], half: number) {
    const k = Math.floor(half / this.c), lim = this.n + k;
    for (let i = 2; i < p.length; i += 2) {
      const ax = this.spot(p[i - 2]), az = this.spot(p[i - 1]), dx = this.spot(p[i]) - ax, dz = this.spot(p[i + 1]) - az, steps = Math.ceil(Math.hypot(dx, dz)) || 1;
      if (Math.max(ax, ax + dx) < -k || Math.max(az, az + dz) < -k || Math.min(ax, ax + dx) > lim || Math.min(az, az + dz) > lim) continue;
      for (let s = 0; s <= steps; s++) {
        const u = Math.floor(ax + (dx * s) / steps), v = Math.floor(az + (dz * s) / steps);
        for (let b = -k; b <= k; b++) for (let a = -k; a <= k; a++) if (u + a >= 0 && v + b >= 0 && u + a < this.n && v + b < this.n) this.d[(v + b) * this.n + u + a] = 0;
      }
    }
  }
  /** Turns marks into distances: 5 for a step to the side, 7 for one across. */
  spread() {
    const { n, d } = this;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const o = j * n + i;
      let v = d[o];
      if (!v) continue;
      if (i) v = Math.min(v, d[o - 1] + 5);
      if (j) { v = Math.min(v, d[o - n] + 5); if (i) v = Math.min(v, d[o - n - 1] + 7); if (i < n - 1) v = Math.min(v, d[o - n + 1] + 7); }
      d[o] = v;
    }
    for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
      const o = j * n + i;
      let v = d[o];
      if (v <= 5) continue;
      if (i < n - 1) v = Math.min(v, d[o + 1] + 5);
      if (j < n - 1) { v = Math.min(v, d[o + n] + 5); if (i) v = Math.min(v, d[o + n - 1] + 7); if (i < n - 1) v = Math.min(v, d[o + n + 1] + 7); }
      d[o] = v;
    }
  }
  /** Metres from corner i, j of the ground. */
  at(i: number, j: number) { return (this.d[(j + this.rim) * this.per * this.n + (i + this.rim) * this.per] * this.c) / 5; }
}

/** What the ground needs to know about one tile of the map, in units of the map. */
interface Parts { ways: { p: number[]; half: number; rail: boolean }[]; town: number[][][]; jetties: number[][]; water: Lake[]; sand: number[][][] }
const parts = new WeakMap<VectorTile, Parts>();
function partsOf(tile: VectorTile, metre: number): Parts {
  const have = parts.get(tile);
  if (have) return have;
  const out: Parts = { ways: [], town: [], jetties: [], water: [], sand: [] };
  for (const r of waysOf(tile, 0, 0, false)) if (r.rank > 0 && !r.tram && !r.steps) out.ways.push({ p: r.p, half: HALF[r.rank], rail: r.rank === RAIL });
  const roads = tile.layers.transportation, water = tile.layers.water, cover = tile.layers.landcover;
  if (roads) for (let i = 0; i < roads.length; i++) {
    const f = roads.feature(i), q = f.properties, s = EXT / roads.extent;
    if (q.brunnel === 'tunnel') continue;
    if (f.type === 3 && (q.class === 'pier' || q.class === 'path')) out.town.push(...polygons(f.loadGeometry(), s));
    else if (f.type === 2 && q.class === 'pier') for (const l of f.loadGeometry()) out.jetties.push(l.flatMap((a) => [a.x * s, a.y * s]));
  }
  if (water) for (let i = 0; i < water.length; i++) { const f = water.feature(i), q = f.properties; if (f.type === 3 && isWater(q)) for (const rings of polygons(f.loadGeometry(), EXT / water.extent)) out.water.push(lakeOf(q, rings, metre)); }
  if (cover) for (let i = 0; i < cover.length; i++) { const f = cover.feature(i); if (f.type === 3 && f.properties.class === 'sand') out.sand.push(...polygons(f.loadGeometry(), EXT / cover.extent)); }
  parts.set(tile, out);
  return out;
}
export const isWater = (q: Record<string, unknown>) => q.brunnel !== 'tunnel' && q.class !== 'swimming_pool';
/** metre: how long one unit of the rings is. */
export const lakeOf = (q: Record<string, unknown>, rings: number[][], metre: number): Lake => ({ rings, sea: q.class === 'ocean', muddy: q.class === 'river' || q.class === 'pond' || q.class === 'canal', small: q.class !== 'ocean' && q.class !== 'river' && Math.abs(areaOf(rings[0])) * metre * metre < 700 });

const HALF = [0, 2.3, 4.1, 5.2, 6.3, 7, 9, 11, 1.5];

/** around: the tile itself and the eight beside it, row by row. */
export function terrainOf(around: (VectorTile | null)[], tx: number, ty: number, size: number, n: number, elev: Elevation, floor: number): Terrain {
  const k = size / EXT, cell = size / n, M = Math.ceil(41 / cell) + 1, RIM = M + 6 + Math.ceil(80 / cell), pad = RIM * cell, w = n + 1 + M * 2, more = (M + 6) / n, patch: Patch = elev.patch((tx - more) / TILES, (ty - more) / TILES, (tx + 1 + more) / TILES, (ty + 1 + more) / TILES);
  const X = (i: number) => (tx + (i - M) / n) / TILES, Y = (j: number) => (ty + (j - M) / n) / TILES;
  const ways: Parts['ways'] = [], water: Lake[] = [], sand: number[][][] = [], town: number[][][] = [], jetties: number[][] = [];
  around.forEach((t, q) => {
    if (!t) return;
    const dx = ((q % 3) - 1) * EXT, dz = (Math.floor(q / 3) - 1) * EXT, a = partsOf(t, k);
    // Only what comes near enough to matter, moved to where it lies as seen from this tile.
    const move = (p: number[]) => p.map((v, i) => (v + (i % 2 ? dz : dx)) * k);
    const close = (p: number[]) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } return (x1 + dx) * k > -pad && (z1 + dz) * k > -pad && (x0 + dx) * k < size + pad && (z0 + dz) * k < size + pad; };
    for (const r of a.ways) if (close(r.p)) ways.push({ ...r, p: move(r.p) });
    for (const o of a.water) if (close(o.rings[0])) water.push({ ...o, rings: o.rings.map(move) });
    for (const o of a.sand) if (close(o[0])) sand.push(o.map(move));
    for (const o of a.town) if (close(o[0])) town.push(o.map(move));
    for (const o of a.jetties) if (close(o)) jetties.push(move(o));
  });
  const h = new Float32Array((n + 1) ** 2), built = new Uint8Array(h.length), level = water.length ? new Float32Array(h.length).fill(NaN) : null;

  // Where water is near, how far it reaches, and whether people have built along it.
  let toWater: Far | null = null, toLand: Far | null = null, toTown: Far | null = null, toSand: Far | null = null, toBasin: Far | null = null, toSea: Far | null = null;
  if (water.length) {
    const per = Math.max(2, Math.round(cell / 3.4)), make = (start?: number) => new Far(n, cell, per, RIM, start);
    toWater = make(); toLand = make(0); toTown = make(); toSand = make(); toBasin = make(); toSea = make();
    for (const o of water) { toWater.fill(o.rings); toLand.fill(o.rings, 1e6); if (o.small) toBasin.fill(o.rings); if (o.sea) toSea.fill(o.rings); }
    for (const r of ways) if (!r.rail) toTown.line(r.p, r.half);
    for (const r of town) toTown.fill(r);
    for (const r of jetties) toTown.line(r, 2);
    for (const r of sand) toSand.fill(r);
    toWater.spread(); toLand.spread(); toTown.spread();
    // A distance grid with no marks is already complete.
    if (sand.length) toSand.spread();
    if (water.some((o) => o.small)) toBasin.spread();
    if (water.some((o) => o.sea)) toSea.spread();
  }

  // How high the water stands. Close to the shore the data mixes land and water, so the level comes from where the water is open.
  const L = M + 6, v = n + 1 + L * 2, first = new Float32Array(toWater ? v * v : 0).fill(NaN), deep = new Float32Array(first.length), second = first.slice(), third = first.slice();
  const town_ = (i: number, j: number) => toTown!.at(i, j) < 46 && toSand!.at(i, j) > 34, basin_ = (i: number, j: number, d: number) => toBasin!.at(i, j) < d + 6, open_ = (i: number, j: number, d: number) => floor === 0 && toSea!.at(i, j) < d + 6;
  const spread = (from: Float32Array, to: Float32Array, R: number, weights?: Float64Array) => {
    for (let j = R; j < v - R; j++) for (let i = R; i < v - R; i++) {
      const o = j * v + i;
      if (from[o] !== from[o]) continue;
      let sum = 0, all = 0;
      for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const q = o + b * v + a; if (from[q] !== from[q]) continue; const g = (weights ? weights[q] : 1) / (1 + a * a + b * b); sum += from[q] * g; all += g; }
      to[o] = all ? sum / all : from[o];
    }
  };
  if (toWater) {
    for (let j = 0; j < v; j++) for (let i = 0; i < v; i++) { const o = j * v + i, d = toWater.at(i - L, j - L); if (d > 48) continue; first[o] = open_(i - L, j - L, d) ? 0 : patch.low(X(i - 6), Y(j - 6)); deep[o] = Math.min(40, toLand!.at(i - L, j - L)); }
    // A lake lies level. Where the data shows a hill in open water, it had a hole there that somebody filled up from the mountains around. Then the whole lake gets the height of its lowest parts.
    const hill = (o: number) => deep[o] >= 40 && Math.max(Math.abs(first[o + 1] - first[o - 1]), Math.abs(first[o + v] - first[o - v])) > cell * 0.12;
    let odd = 0;
    for (let j = 1; j < v - 1; j++) for (let i = 1; i < v - 1; i++) if (hill(j * v + i)) odd++;
    if (odd > 8) {
      const lakes = new Far(n, cell, Math.max(2, Math.round(cell / 3.4)), RIM), todo = new Uint8Array(v * v);
      for (const o of water) if (!o.sea && !o.muddy && !o.small) lakes.fill(o.rings);
      for (let j = 1; j < v - 1; j++) for (let i = 1; i < v - 1; i++) { const o = j * v + i; if (first[o] === first[o] && lakes.at(i - L, j - L) === 0) todo[o] = 1; }
      for (let o = 0; o < todo.length; o++) if (todo[o]) {
        const all = [o]; todo[o] = 0;
        for (let k = 0; k < all.length; k++) for (const q of [all[k] - 1, all[k] + 1, all[k] - v, all[k] + v]) if (todo[q]) { todo[q] = 0; all.push(q); }
        const bad = all.filter(hill).length;
        if (bad < 9 || bad < all.length * 0.1) continue;
        const low = all.map((q) => first[q]).sort((a, b) => a - b)[Math.floor(all.length * 0.05)];
        for (const q of all) first[q] = low;
      }
    }
    // Up to 81 neighbouring readings use the same weight.
    const weights = new Float64Array(deep.length);
    for (let i = 0; i < deep.length; i++) weights[i] = deep[i] ** 3 + 1e-6;
    spread(first, second, 4, weights);
    for (let j = 4; j < v - 4; j++) for (let i = 4; i < v - 4; i++) {
      const o = j * v + i, d = toWater.at(i - L, j - L);
      if (d > 48) continue;
      // A quay stands at least a metre above the water; where the data shows less, it did not see a canal so narrow.
      const basin = basin_(i - L, j - L, d);
      if (!basin && (!town_(i - L, j - L) || open_(i - L, j - L, d))) continue;
      const by = patch.shore(X(i - 6), Y(j - 6), second[o]);
      second[o] = basin ? by - 0.3 : Math.min(second[o], by - 1.1);
    }
    spread(second, third, 2);
  }

  // Two readings of the ground: one with its small shapes, one that is as even as a street.
  const fine = new Float32Array(w * w), even = new Float32Array(w * w), tall = new Float32Array(w * w).fill(NaN);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const o = j * w + i, X_ = X(i), Y_ = Y(j), d = toWater ? toWater.at(i - M, j - M) : 1e6;
    if (d > 48) { fine[o] = patch.at(X_, Y_); even[o] = patch.at(X_, Y_, 2.1); continue; }
    const basin = basin_(i - M, j - M, d), open = open_(i - M, j - M, d), town = town_(i - M, j - M), l = open ? 0 : third[(j + 6) * v + i + 6], by = patch.shore(X_, Y_, l);
    const top = Math.max(by, l + (basin ? 0.3 : open ? 1.4 : town ? 1.1 : 0.3)), q = smooth(26, 46, d);
    fine[o] = q ? mix(top, patch.at(X_, Y_), q) : top;
    even[o] = q ? mix(Math.max(top, patch.shore(X_, Y_, l, 2.1)), patch.at(X_, Y_, 2.1), q) : Math.max(top, patch.shore(X_, Y_, l, 2.1));
    tall[o] = l;
    if (i >= M && j >= M && i <= n + M && j <= n + M) {
      const c = (j - M) * (n + 1) + i - M;
      if (d < cell * 2.2) level![c] = l;
      built[c] = town || basin ? 1 : 0;
    }
  }

  // Along every street the ground takes the height of its middle line.
  const sum = new Float32Array(w * w), all = new Float32Array(w * w), most = new Float32Array(w * w);
  const read = (x: number, z: number) => { const u = clamp(x / cell + M, 0, w - 1.001), v = clamp(z / cell + M, 0, w - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * w + i; return (even[o] * (1 - a) + even[o + 1] * a) * (1 - b) + (even[o + w] * (1 - a) + even[o + w + 1] * a) * b; };
  for (const { p, half } of ways) {
    const flat = half + 11, out = flat + 17;
    for (let q = 2; q < p.length; q += 2) {
      const ax = p[q - 2], az = p[q - 1], dx = p[q] - ax, dz = p[q + 1] - az, l = dx * dx + dz * dz || 1;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, ax + dx) - out) / cell + M)), i1 = Math.min(w - 1, Math.floor((Math.max(ax, ax + dx) + out) / cell + M)), j0 = Math.max(0, Math.ceil((Math.min(az, az + dz) - out) / cell + M)), j1 = Math.min(w - 1, Math.floor((Math.max(az, az + dz) + out) / cell + M));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = (i - M) * cell, z = (j - M) * cell, t = clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1), d = Math.hypot(ax + dx * t - x, az + dz * t - z);
        if (d >= out) continue;
        // At the very edge nothing is left of a street but a rounding error, and dividing two of those by each other gives no number.
        const v = 1 - smooth(flat, out, d); if (v < 1e-6) continue;
        const o = j * w + i, g = v * v * v / (6 + d);
        sum[o] += g * read(ax + dx * t, az + dz * t); all[o] += g; most[o] = Math.max(most[o], v);
      }
    }
  }
  for (let j = -M; j <= n + M; j++) for (let i = -M; i <= n + M; i++) {
    const o = (j + M) * w + i + M, c = j * (n + 1) + i;
    let v = all[o] > 0 ? mix(fine[o], sum[o] / all[o], most[o]) : fine[o];
    if (i < 0 || j < 0 || i > n || j > n) { fine[o] = v; continue; }
    const l = tall[o];
    if (l === l) {
      const d = toWater!.at(i, j);
      // A quay stays as high as it is up to the water, which is cut out of the land. A natural shore comes down to it gently.
      v = Math.max(v, l + 0.3);
      if (!built[c]) v = d ? Math.min(v, l + 0.1 + d * Math.max(0.1, (v - l) / 24)) : l + 0.07;
    }
    fine[o] = h[c] = v;
  }
  // Where a river runs into the sea or a lake, one colour turns into the other over some fifty metres.
  const kinds = [water.some((o) => o.sea), water.some((o) => o.muddy), water.some((o) => !o.sea && !o.muddy)], several = kinds.filter(Boolean).length > 1;
  const [toMud, toLake] = [1, 2].map((q) => { if (!several || !kinds[q]) return null; const f = new Far(n, cell, Math.max(2, Math.round(cell / 3.4)), RIM); for (const o of water) if (q === 1 ? o.muddy : !o.sea && !o.muddy) f.fill(o.rings); f.spread(); return f; });
  const hue: Terrain['hue'] = (i, j, [deep, sand]) => {
    const part = (q: number, f: Far | null) => (several ? (f ? 1 / (12 + f.at(i, j)) ** 2 : 0) : kinds[q] ? 1 : 0), s = part(0, toSea), m = part(1, toMud), l = part(2, toLake), all = s + m + l || 1;
    const pale = built[j * (n + 1) + i] && toBasin!.at(i, j) < 6 ? 1 : 0, shallow = 0.85 * (1 - smooth(8, 75, toSand!.at(i, j))) + 0.15 * (1 - smooth(8, 75, toLand!.at(i, j))), of = (c: number) => Math.round(pale ? (BASIN >> c) & 255 : (s * mix((deep >> c) & 255, (sand >> c) & 255, shallow) + m * ((RIVER >> c) & 255) + l * ((LAKE >> c) & 255)) / all) << c;
    return [of(16) | of(8) | of(0), pale ? 4 : s / all > 0.5 ? 0 : 2];
  };
  // A house belongs to its centre tile. Keep the roads and heights
  // just outside it so a wall on the other side gets the right grade.
  const g = new Ground(n, size, h);
  g.beyond = (x, z) => gridHeight(fine, w - 1, x / cell + M, z / cell + M);
  return { g, level, built, wet: new Set(), hue };
}

/**
 * The outlines of the water on a fine grid: which of its points are wet, and where on a side between two of them the shore runs.
 * With the shore halfway along every such side a straight beach would look like a saw.
 */
class Outline {
  private readonly w: number; private readonly in_: Uint8Array; private readonly cuts = new Map<number, number>();
  constructor(water: Lake[], n: number, s: number) {
    const w = this.w = n + 1, rows: number[][] = [];
    this.in_ = new Uint8Array(w * w);
    // Corners of the map often lie exactly on a line of the grid. A millimetre beside it there is no doubt on which side they are, for the neighbouring tile neither.
    const E = 0.001 / s;
    for (const { rings } of water) {
      for (const r of rings) for (let i = 0, p = r.length - 2; i < r.length; p = i, i += 2) {
        const ax = r[p] / s - E, az = r[p + 1] / s - E, bx = r[i] / s - E, bz = r[i + 1] / s - E;
        for (let j = Math.max(0, Math.ceil(Math.min(az, bz))), end = Math.min(n, Math.ceil(Math.max(az, bz)) - 1); j <= end; j++) {
          const x = ax + ((j - az) / (bz - az)) * (bx - ax), k = Math.floor(x);
          (rows[j] ??= []).push(x);
          if (k >= 0 && k < n) this.cuts.set((j * w + k) * 2, x - k);
        }
        for (let i = Math.max(0, Math.ceil(Math.min(ax, bx))), end = Math.min(n, Math.ceil(Math.max(ax, bx)) - 1); i <= end; i++) {
          const z = az + ((i - ax) / (bx - ax)) * (bz - az), k = Math.floor(z);
          if (k >= 0 && k < n) this.cuts.set((k * w + i) * 2 + 1, z - k);
        }
      }
      rows.forEach((xs, j) => {
        xs.sort((a, b) => a - b);
        for (let q = 0; q + 1 < xs.length; q += 2) this.in_.fill(1, j * w + clamp(Math.ceil(xs[q]), 0, w), j * w + clamp(Math.ceil(xs[q + 1]), 0, w));
      });
      rows.length = 0;
    }
  }
  wet(i: number, j: number) { return this.in_[j * this.w + i]; }
  /** How far along the side from point i, j to the next one on the right, or below, the shore is: from 0 to 1. */
  across(i: number, j: number) { return this.at((j * this.w + i) * 2); }
  down(i: number, j: number) { return this.at((j * this.w + i) * 2 + 1); }
  private at(k: number) { return clamp(this.cuts.get(k) ?? 0.5, 0.01, 0.99); }
}

/** Cuts the water out of the squares of land that it runs through, and leaves out those that are nothing but water. */
export function cutShore(t: Terrain, mask: Mask, water: Lake[] = []) {
  const { g } = t, { n, cell } = g, K = 8, s = cell / K, exact = water.length ? new Outline(water, n * K, s) : null;
  // The same nine samples across a square serve every row, and down it every column.
  // Keep the rounding on both sides of a shared edge, even at the limit of the tile.
  const at = new Int32Array(n * (K + 1)), on = new Uint8Array((K + 1) ** 2);
  for (let i = 0, k = 0; i < n; i++) for (let a = 0; a <= K; a++) at[k++] = Math.floor(clamp(i * cell + a * s, 0.01, g.size - 0.01) * mask.k);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x0 = i * cell, z0 = j * cell;
    let some = 0;
    for (let b = 0, k = 0; b <= K; b++) {
      const row = at[j * (K + 1) + b] * mask.n;
      for (let a = 0; a <= K; a++) {
        const wet = exact ? exact.wet(i * K + a, j * K + b) : mask.a[row + at[i * (K + 1) + a]] & WATER;
        on[k++] = wet ? 0 : 1;
        if (wet) some++;
      }
    }
    if (!some) continue;
    t.wet.add(j * n + i);
    if (some === on.length) { g.dry.set(j * n + i, []); continue; }
    const parts: number[][] = [];
    for (let b = 0; b < K; b++) {
      let run = -1;
      const z = z0 + b * s, end = (a: number) => { if (run >= 0) parts.push([x0 + run * s, z, x0 + a * s, z, x0 + a * s, z + s, x0 + run * s, z + s]); run = -1; };
      for (let a = 0; a < K; a++) {
        const c = [on[b * (K + 1) + a], on[b * (K + 1) + a + 1], on[(b + 1) * (K + 1) + a + 1], on[(b + 1) * (K + 1) + a]], x = x0 + a * s;
        if (c.every(Boolean)) { if (run < 0) run = a; continue; }
        end(a);
        if (!c.some(Boolean)) continue;
        const corner = [[x, z], [x + s, z], [x + s, z + s], [x, z + s]], p: number[] = [], u = i * K + a, v = j * K + b;
        for (let q = 0; q < 4; q++) {
          const r = (q + 1) % 4;
          if (c[q]) p.push(...corner[q]);
          if (c[q] === c[r]) continue;
          // The outline crosses the top, the right, the bottom and the left side in turn.
          const far = !exact ? 0.5 : q % 2 ? exact.down(q === 1 ? u + 1 : u, v) : exact.across(u, q ? v + 1 : v), f = q < 2 ? far : 1 - far;
          p.push(mix(corner[q][0], corner[r][0], f), mix(corner[q][1], corner[r][1], f));
        }
        parts.push(p);
      }
      end(K);
    }
    g.dry.set(j * n + i, parts);
  }
}

/** Nothing grows on a cliff: takes away woods and lawns where the land is steeper than about 48 degrees. */
export function clearCliffs(g: Ground, mask: Mask) {
  const { n, cell, h } = g, w = n + 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = j * w + i;
    if (Math.hypot(h[o + 1] - h[o] + h[o + w + 1] - h[o + w], h[o + w] - h[o] + h[o + w + 1] - h[o + 1]) > 2.2 * cell) mask.fill([[i * cell, j * cell, (i + 1) * cell, j * cell, (i + 1) * cell, (j + 1) * cell, i * cell, (j + 1) * cell]], WOOD | LAWN | YARD, true);
  }
}

/** The water: flat squares wherever some of it is in sight. What lies above them hides the rest. */
export function waterOf(t: Terrain, sea: [number, number], ice?: Mask): Surf {
  const out = new Surf(), { g, level } = t, { n, cell } = g, w = n + 1, ids = new Map<number, number>();
  if (!level) return out;
  const corner = (i: number, j: number, near: number) => { const o = j * w + i, have = ids.get(o); if (have !== undefined) return have; const y = level[o] === level[o] ? level[o] : near, [rgb, calm] = t.hue(i, j, sea), id = out.vert(i * cell, y, j * cell, 0, 1, 0, ice && !(ice.at(i * cell, j * cell) & WATER) ? 1 : 0, 1000, rgb, calm); ids.set(o, id); return id; };
  for (const c of t.wet) {
    const i = c % n, j = Math.floor(c / n), all = [j * w + i, j * w + i + 1, (j + 1) * w + i, (j + 1) * w + i + 1].map((o) => level[o]).filter((v) => v === v), near = all.length ? Math.min(...all) : 0;
    const a = corner(i, j, near), b = corner(i + 1, j, near), d = corner(i, j + 1, near), e = corner(i + 1, j + 1, near);
    out.tri(a, d, b); out.tri(b, d, e);
  }
  return out;
}
/** A strip along every shore, on which the water washes up and drains off. It is drawn like the water around it, only with foam. */
export function washes(t: Terrain, water: Lake[], mask: Mask, sea: [number, number], out: Surf) {
  const { g } = t, S = g.size, W = 6, wet = (x: number, z: number) => (mask.at(x, z) & WATER) !== 0;
  if (!t.level) return;
  for (const { rings, small } of water) if (!small) for (const r of rings) {
    const n = r.length / 2, way: ([number, number] | null)[] = [];
    // For each side the way out onto the water, if it is a shore at all and not the edge of a square.
    for (let i = 0; i < n; i++) {
      const o = i * 2, q = ((i + 1) % n) * 2, dx = r[q] - r[o], dz = r[q + 1] - r[o + 1], l = Math.hypot(dx, dz), mx = (r[o] + r[q]) / 2, mz = (r[o + 1] + r[q + 1]) / 2, ux = dz / l, uz = -dx / l;
      const a = l > 0.01 && mx >= 0 && mz >= 0 && mx < S && mz < S && wet(mx + ux * 1.4, mz + uz * 1.4), b = l > 0.01 && mx >= 0 && mz >= 0 && mx < S && mz < S && wet(mx - ux * 1.4, mz - uz * 1.4);
      way.push(a === b ? null : a ? [ux, uz] : [-ux, -uz]);
    }
    let along = 0, last: [number, number] | null = null;
    for (let i = 0; i < n; i++) {
      const w = way[i], q = (i + 1) % n, x0 = r[i * 2], z0 = r[i * 2 + 1], x1 = r[q * 2], z1 = r[q * 2 + 1], l = Math.hypot(x1 - x0, z1 - z0);
      if (!w) { last = null; along += l; continue; }
      const p = way[(i + n - 1) % n], next = way[q];
      // At a corner both strips end on the line halfway between them.
      const at = (x: number, z: number, o: [number, number] | null): [number, number] => { let a = w[0], b = w[1]; if (o) { a += o[0]; b += o[1]; const k = Math.max(0.5, (a * w[0] + b * w[1]) || 0.5); a /= k; b /= k; } const [rgb, calm] = t.hue(clamp(Math.round(x / g.cell), 0, g.n), clamp(Math.round(z / g.cell), 0, g.n), sea), y = levelAt(t, x, z) + 0.03, u = x === x0 && z === z0 ? along : along + l; return [out.vert(x - a * 0.4, y, z - b * 0.4, 0, 1, 0, u, -0.4, rgb, calm), out.vert(x + a * W, y, z + b * W, 0, 1, 0, u, W, rgb, calm)]; };
      const a = last ?? at(x0, z0, p), b = at(x1, z1, next), turn = (x1 - x0) * w[1] - (z1 - z0) * w[0] > 0;
      if (turn) out.quad(a[1], b[1], b[0], a[0]); else out.quad(a[0], b[0], b[1], a[1]);
      last = b; along += l;
    }
  }
}
/** How high the water stands at a point on it or beside it. */
export const levelAt = (t: Terrain, x: number, z: number) => {
  const { n, cell } = t.g, i = clamp(Math.round(x / cell), 0, n), j = clamp(Math.round(z / cell), 0, n);
  let sum = 0, all = 0;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (i + a < 0 || j + b < 0 || i + a > n || j + b > n) continue; const v = t.level![(j + b) * (n + 1) + i + a]; if (v === v) { const q = 1 / (0.2 + Math.hypot((i + a) * cell - x, (j + b) * cell - z)); sum += v * q; all += q; } }
  return all ? sum / all : t.g.height(x, z) - 1.2;
};
const isBuilt = (t: Terrain, x: number, z: number) => { const { n, cell } = t.g; return t.built[clamp(Math.round(z / cell), 0, n) * (n + 1) + clamp(Math.round(x / cell), 0, n)] === 1; };

/** Walls along the water where there is a town, with a rim of stone and, beside streets, a railing. */
export function quays(t: Terrain, water: Lake[], mask: Mask, walls: Surf, trim: Trim, near: boolean, old: boolean, banks: number[], over: (x: number, z: number, pad: number) => number, lines: Pick<Way, 'p' | 'rank'>[]) {
  const { g } = t, S = g.size, stone = old ? 0x9c9384 : 0x97948c, rim = old ? 0xb5ab99 : 0xaaa79f, wet = (x: number, z: number) => (mask.at(x, z) & WATER) !== 0;
  if (!t.level) return;
  // Index the streets and paths only if there is a high quay that might need a railing.
  let pieces: Pieces | undefined;
  const byStreet = (x: number, z: number) => {
    const reach = 14, c = (pieces ??= new Pieces(lines, reach, 64)).at(x, z);
    for (let j = 0; j < c.length; j += 2) {
      const l = lines[c[j]];
      if (l.rank === RAIL) continue;
      const p = l.p, i = c[j + 1], ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az;
      const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
      if (Math.hypot(ax + ex * t - x, az + ez * t - z) < reach) return true;
    }
    return false;
  };
  for (const { rings, small } of water) for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], len = Math.hypot(dx, dz);
    if (len < 0.4) continue;
    const parts = Math.max(1, Math.ceil(len / 7)), ux = dx / len, uz = dz / len;
    for (let q = 0; q < parts; q++) {
      const ax = r[j] + (dx * q) / parts, az = r[j + 1] + (dz * q) / parts, bx = r[j] + (dx * (q + 1)) / parts, bz = r[j + 1] + (dz * (q + 1)) / parts, mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (mx < 0 || mz < 0 || mx >= S || mz >= S || !isBuilt(t, mx, mz)) continue;
      // One side has to be water and the other must not: the edge of a tile or of the next piece of water is no shore.
      const l = wet(mx - uz * 1.3, mz + ux * 1.3), o = wet(mx + uz * 1.3, mz - ux * 1.3);
      if (l === o) continue;
      const s = l ? 1 : -1, nx = -uz * s, nz = ux * s, ya = g.height(clamp(ax, 0, S), clamp(az, 0, S)), yb = g.height(clamp(bx, 0, S), clamp(bz, 0, S)), foot = Math.min(levelAt(t, ax, az), levelAt(t, bx, bz)) - 0.8, piece = len / parts;
      const face = (y0: number, y1: number, y2: number, rgb: number) => {
        const v = [walls.vert(ax, y0, az, nx, 0, nz, 0, 0, rgb, STONE), walls.vert(bx, y0, bz, nx, 0, nz, piece, 0, rgb, STONE), walls.vert(bx, y2, bz, nx, 0, nz, piece, y2 - y0, rgb, STONE), walls.vert(ax, y1, az, nx, 0, nz, 0, y1 - y0, rgb, STONE)];
        if (s > 0) walls.quad(v[0], v[1], v[2], v[3]); else walls.quad(v[1], v[0], v[3], v[2]);
      };
      const line = foot + 1.15;
      if (Math.min(ya, yb) > line + 0.3) { face(foot, line, line, 0x4f544a); face(line, ya, yb, stone); } else face(foot, ya, yb, stone);
      // The rim lies over the edge of the land, which is cut only roughly.
      const at = (x: number, z: number, y: number, out: number): [number, number, number] => [x + nx * out, y, z + nz * out], high = small ? 0.32 : 0.14, more = 0.12;
      const p0 = [ax - ux * more, az - uz * more], p1 = [bx + ux * more, bz + uz * more];
      trim.face(at(p0[0], p0[1], ya + high, 0.12), at(p1[0], p1[1], yb + high, 0.12), at(p1[0], p1[1], yb + high, -1), at(p0[0], p0[1], ya + high, -1), [0, 1, 0], rim, PLAIN);
      trim.face(at(p0[0], p0[1], ya - 0.2, 0.12), at(p1[0], p1[1], yb - 0.2, 0.12), at(p1[0], p1[1], yb + high, 0.12), at(p0[0], p0[1], ya + high, 0.12), [nx, 0, nz], rim, PLAIN);
      if (near) trim.face(at(p0[0], p0[1], ya - 0.1, -1), at(p1[0], p1[1], yb - 0.1, -1), at(p1[0], p1[1], yb + high, -1), at(p0[0], p0[1], ya + high, -1), [-nx, 0, -nz], rim, PLAIN);
      // Stop the front wheel at the rim, before the coarse water grid can catch it.
      if (near && !(mask.at(mx + nx * 2.5, mz + nz * 2.5) & ROAD) && !(mask.at(mx, mz) & ROAD) && over(mx, mz, 5) === Infinity) {
        banks.push(ax - nx * 0.6, az - nz * 0.6, bx - nx * 0.6, bz - nz * 0.6);
        if (!small && Math.min(ya, yb) - foot > 2.1 && byStreet(mx - nx * 6, mz - nz * 6)) trim.railing(at(ax, az, ya + high, -0.45), at(bx, bz, yb + high, -0.45), 0x2c3134);
      }
    }
  }
}

/** The sides of a pier and the posts it stands on. */
export function pierSides(t: Terrain, rings: number[][], trim: Trim, mask: Mask) {
  const { g } = t, S = g.size;
  for (const r of rings) {
    const s = Math.sign(areaOf(r)) * (r === rings[0] ? 1 : -1) || 1;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], len = Math.hypot(dx, dz), n = Math.ceil(len / 6);
      if (len < 0.5) continue;
      const nx = (dz / len) * s, nz = (-dx / len) * s;
      for (let q = 0; q < n; q++) {
        const ax = r[j] + (dx * q) / n, az = r[j + 1] + (dz * q) / n, bx = r[j] + (dx * (q + 1)) / n, bz = r[j + 1] + (dz * (q + 1)) / n, mx = (ax + bx) / 2 + nx * 1.2, mz = (az + bz) / 2 + nz * 1.2;
        if (mx < 0 || mz < 0 || mx >= S || mz >= S || !(mask.at(mx, mz) & WATER)) continue;
        const ya = g.height(ax, az) + 0.06, yb = g.height(bx, bz) + 0.06;
        trim.face([ax, ya - 0.75, az], [bx, yb - 0.75, bz], [bx, yb, bz], [ax, ya, az], [nx, 0, nz], 0x6f6255, PLAIN);
        trim.bar([ax - nx * 0.4, ya - 0.3, az - nz * 0.4], [ax - nx * 0.4, levelAt(t, ax, az) - 1, az - nz * 0.4], 0.19, 0x54483c);
      }
    }
  }
}
