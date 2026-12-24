import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { clamp, smooth } from '../shared/geo';
import { decodePng, decodeWebp } from './png';
import { middle, pull } from './pull';

export const PLANET = 'https://tiles.openfreemap.org/planet';
const HEIGHTS = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium', LASER = 'https://tiles.mapterhorn.com';

async function get(url: string, at?: [number, number]): Promise<ArrayBuffer | null> {
  for (let go = 0; ; go++) {
    try {
      const r = await pull({ url, ms: 12000, at });
      if (r.body) return r.body;
      if (r.status === 404 || r.status === 204 || r.status === 403) return null;
      throw new Error(`${r.status} for ${url}`);
    } catch (e) {
      if (go === 3) throw e;
      await new Promise((ok) => setTimeout(ok, 400 * 2 ** go));
    }
  }
}
const wrap = (x: number, n: number) => ((x % n) + n) % n;

/** Streets, buildings, water and names: OpenStreetMap as vector tiles. */
export class MapTiles {
  private kept = new Map<string, Promise<VectorTile | null>>();
  private url: Promise<string> | null = null;
  /** Every edition of the map has an address of its own. */
  where(): Promise<string> {
    return (this.url ??= get(PLANET).then((b) => { if (!b) throw new Error('no map'); return (JSON.parse(new TextDecoder().decode(b)) as { tiles: string[] }).tiles[0]; }).catch((e) => { this.url = null; throw e; }));
  }

  get(z: number, x: number, y: number): Promise<VectorTile | null> {
    const key = `${z}/${x}/${y}`, have = this.kept.get(key);
    if (have) return have;
    const tile = this.where().then((url) => get(url.replace('{z}', `${z}`).replace('{x}', `${wrap(x, 2 ** z)}`).replace('{y}', `${y}`), middle(z, wrap(x, 2 ** z), y))).then((b) => (b && b.byteLength ? new VectorTile(new PbfReader(new Uint8Array(b))) : null));
    tile.catch(() => this.kept.delete(key));
    this.kept.set(key, tile);
    if (this.kept.size > 60) this.kept.delete(this.kept.keys().next().value!);
    return tile;
  }
}

/** Countries whose open height data has always shown the bare ground. Elsewhere it was measured by radar from space, roofs and all. */
const BARE = new Set('us ca mx gb at no nz au'.split(' '));

/** Heights in metres = red * 256 + green + blue / 256 - 32768, on a grid of 256 points a tile. */
export class Elevation {
  private kept = new Map<string, Float32Array | null>();
  private coming = new Map<string, Promise<void>>();
  /** Tiles with roofs in them, and pieces of 64 by 64 points from which the roofs have been taken out. */
  private rough = new Set<string>(); private clean = new Map<string, Float32Array>();
  /** Metres from one point to the next. */ readonly step: number;
  private reach: number; private broad: number; private pad: number;
  /** Nothing lies lower than this. */ floor = 0; private bottom: Promise<unknown> | null = null;

  /** laser: look first for heights that were measured from the air by laser. Those show the ground between and below the houses. */
  constructor(readonly z: number, floor: number | Promise<number>, scale = 4e7, private cc = 'us', private laser = false) {
    // How deep the ground may lie can still be on its way. Fetching goes on in the meantime.
    if (typeof floor === 'number') this.floor = floor; else this.bottom = floor.then((f) => { this.floor = f; });
    this.step = scale / 2 ** z / 256;
    this.reach = Math.max(1, Math.round(150 / this.step));
    this.broad = Math.max(1, Math.round(110 / this.step));
    this.pad = this.reach + this.broad * 3 + 6;
  }

  /** Loads what a box needs, in Mercator units (0..1). pad: so many points around it as well. */
  async need(x0: number, y0: number, x1: number, y1: number, pad = 22) {
    const n = 2 ** this.z, all = async (pad: number) => {
      const keys: string[] = [], jobs: Promise<void>[] = [];
      for (let y = Math.floor(y0 * n - pad); y <= Math.floor(y1 * n + pad); y++) for (let x = Math.floor(x0 * n - pad); x <= Math.floor(x1 * n + pad); x++) { keys.push(`${x}/${y}`); jobs.push(this.load(x, y)); }
      await Promise.all(jobs);
      return keys;
    };
    const have = await all(pad / 256);
    if (have.some((k) => this.rough.has(k))) await all((this.pad + 86) / 256);
    await this.bottom;
  }

  /** From laser measurements, which are finer than needed here. Null where there are none. */
  private async fine(x: number, y: number): Promise<Float32Array | null> {
    const b = await get(`${LASER}/${this.z}/${x}/${y}.webp`, middle(this.z, x, y));
    if (!b) return null;
    await this.bottom;
    const { w, h, ch, px } = await decodeWebp(b), out = new Float32Array(65536), k = w / 256;
    if (h !== w || k < 1 || k % 1) throw new Error('a height tile of another size');
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      let sum = 0;
      for (let q = 0; q < k; q++) for (let p = 0; p < k; p++) { const o = ((j * k + q) * w + i * k + p) * ch; sum += px[o] * 256 + px[o + 1] + px[o + 2] / 256 - 32768; }
      out[j * 256 + i] = Math.max(this.floor, sum / (k * k));
    }
    return out;
  }

  private load(x: number, y: number): Promise<void> {
    const key = `${x}/${y}`, n = 2 ** this.z;
    const old = this.kept.get(key);
    if (old !== undefined) { this.kept.delete(key); this.kept.set(key, old); return Promise.resolve(); } // now the last one to go
    const have = this.coming.get(key);
    if (have) return have;
    const p = (async () => {
      let out: Float32Array | null = null;
      if (this.laser && y >= 0 && y < n) out = await this.fine(wrap(x, n), y).catch((e) => { this.laser = false; console.info('Going on without laser heights.', e instanceof Error ? e.message : e); return null; });
      if (!out) {
        const b = y < 0 || y >= n ? null : await get(`${HEIGHTS}/${this.z}/${wrap(x, n)}/${y}.png`, middle(this.z, wrap(x, n), y));
        if (!b) { this.kept.set(key, null); return; }
        await this.bottom;
        const { w, h, ch, px } = await decodePng(b);
        out = new Float32Array(w * h);
        for (let i = 0; i < out.length; i++) out[i] = Math.max(this.floor, px[i * ch] * 256 + px[i * ch + 1] + px[i * ch + 2] / 256 - 32768);
        // From far away no roof can be told from the ground.
        if (!BARE.has(this.cc) && this.z > 11) this.rough.add(key);
      }
      this.kept.set(key, out);
      // A long ride must not fill the memory. What a tile needs right now was asked for last, so it stays.
      if (this.kept.size > 150) this.kept.delete(this.kept.keys().next().value!);
    })().finally(() => this.coming.delete(key));
    this.coming.set(key, p);
    return p;
  }

  /** As measured. Not a number where nothing is loaded. */
  private raw(ix: number, iy: number): number {
    const t = this.kept.get(`${ix >> 8}/${iy >> 8}`);
    return t ? t[(iy & 255) * 256 + (ix & 255)] : NaN;
  }

  px(ix: number, iy: number): number {
    const key = `${ix >> 8}/${iy >> 8}`, t = this.kept.get(key);
    if (!t) return Math.max(0, this.floor);
    if (!this.rough.has(key)) return t[(iy & 255) * 256 + (ix & 255)];
    const id = `${ix >> 6}/${iy >> 6}`;
    let c = this.clean.get(id);
    if (!c) {
      const w = 64 + this.pad * 2, a = new Float32Array(w * w), x0 = (ix >> 6) * 64 - this.pad, y0 = (iy >> 6) * 64 - this.pad;
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) a[j * w + i] = this.raw(x0 + i, y0 + j);
      c = withoutRoofs(a, w, this.pad, this.step, this.reach, this.broad);
      this.clean.set(id, c);
      if (this.clean.size > 1200) this.clean.delete(this.clean.keys().next().value!);
    }
    return c[(iy & 63) * 64 + (ix & 63)];
  }

  /** How far that which was measured from space lies above the ground: about how high the houses are, streets and yards counted in. 0 where only the ground was measured. */
  tops(X: number, Y: number): number {
    const s = 2 ** this.z * 256, ix = Math.floor(X * s), iy = Math.floor(Y * s);
    if (!this.rough.has(`${ix >> 8}/${iy >> 8}`)) return 0;
    let sum = 0, all = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const v = this.raw(ix + i, iy + j) - this.px(ix + i, iy + j); if (v === v) { sum += v; all++; } }
    return all ? Math.max(0, sum / all) : 0;
  }

  /** A soft reading: the data has steps in it. */
  at(X: number, Y: number, sigma = 1.15): number {
    const s = 2 ** this.z * 256, x = X * s - 0.5, y = Y * s - 0.5, ix = Math.floor(x), iy = Math.floor(y);
    let sum = 0, all = 0;
    for (let j = -2; j <= 3; j++) for (let i = -2; i <= 3; i++) {
      const dx = ix + i - x, dy = iy + j - y, w = Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
      sum += w * this.px(ix + i, iy + j);
      all += w;
    }
    return sum / all;
  }

  /** Everything in a box and a few points more, to read from it many times. */
  patch(x0: number, y0: number, x1: number, y1: number, pad = 13): Patch {
    const s = 2 ** this.z * 256, ix = Math.floor(x0 * s) - pad, iy = Math.floor(y0 * s) - pad, w = Math.ceil(x1 * s) + pad - ix, h = Math.ceil(y1 * s) + pad - iy, a = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) a[j * w + i] = this.px(ix + i, iy + j);
    return new Patch(a, w, h, ix, iy, s);
  }
}

const row = new Float64Array(80), col = new Float64Array(80);
/** A piece of the height data. */
export class Patch {
  constructor(private a: Float32Array, private w: number, private h: number, private ix: number, private iy: number, private s: number) {}
  private get(i: number, j: number) { return this.a[(j < 0 ? 0 : j >= this.h ? this.h - 1 : j) * this.w + (i < 0 ? 0 : i >= this.w ? this.w - 1 : i)]; }

  at(X: number, Y: number, sigma = 1.15): number {
    const x = X * this.s - 0.5 - this.ix, y = Y * this.s - 0.5 - this.iy, i0 = Math.floor(x), j0 = Math.floor(y), r = Math.ceil(sigma * 2), e = -1 / (2 * sigma * sigma);
    for (let i = 0; i < r * 2; i++) { row[i] = Math.exp((i0 - r + 1 + i - x) ** 2 * e); col[i] = Math.exp((j0 - r + 1 + i - y) ** 2 * e); }
    let sum = 0, all = 0;
    for (let j = 0; j < r * 2; j++) for (let i = 0; i < r * 2; i++) { const w = row[i] * col[j]; sum += w * this.get(i0 - r + 1 + i, j0 - r + 1 + j); all += w; }
    return sum / all;
  }

  /** How high the water stands around a point: the lowest readings nearby. */
  low(X: number, Y: number): number {
    const x = Math.floor(X * this.s) - this.ix, y = Math.floor(Y * this.s) - this.iy;
    let sum = 0;
    for (let b = -2; b <= 2; b += 2) for (let a = -2; a <= 2; a += 2) {
      let m = Infinity;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) m = Math.min(m, this.get(x + a + i, y + b + j));
      sum += m;
    }
    return sum / 9;
  }

  /** How high the land lies at the edge of water that stands at the given level. Readings of the water itself do not count, so out on the water it simply goes on. */
  shore(X: number, Y: number, level: number, sigma = 1.15): number {
    const { a, w: W, h: H } = this, x = X * this.s - 0.5 - this.ix, y = Y * this.s - 0.5 - this.iy, i0 = Math.round(x), j0 = Math.round(y);
    let hi = level;
    for (let j = Math.max(0, j0 - 4); j <= Math.min(H - 1, j0 + 4); j++) for (let i = Math.max(0, i0 - 4), o = j * W + i; i <= Math.min(W - 1, i0 + 4); i++, o++) if (a[o] > hi) hi = a[o];
    const from = level + clamp((hi - level) * 0.4, 0.35, 1.6), top = level + 14;
    let sum = 1e-9 * (level + 2), all = 1e-9;
    const add = (R: number, e: number, share: number) => {
      const i1 = Math.max(0, i0 - R), i2 = Math.min(W - 1, i0 + R);
      for (let i = i1; i <= i2; i++) row[i - i1] = Math.exp((i - x) ** 2 * e);
      for (let j = Math.max(0, j0 - R); j <= Math.min(H - 1, j0 + R); j++) {
        const q = share * Math.exp((j - y) ** 2 * e);
        for (let i = i1, o = j * W + i1; i <= i2; i++, o++) { const v = a[o]; if (v > from) { const g = q * row[i - i1]; sum += g * (v < top ? v : top); all += g; } }
      }
    };
    // Nearest first; what lies further off only counts where there is nothing closer.
    add(Math.ceil(sigma * 2.6), -1 / (2 * sigma * sigma), 1);
    if (all < 3) { add(11, -1 / 18, 2e-3); if (all < 1e-3) add(11, -1 / 60, 2e-6); }
    return sum / all;
  }
}

/** A soft copy of w by w points. Points that are not a number do not count. */
function blur(src: Float32Array, w: number, r: number, times: number): Float32Array {
  let from = src;
  for (let t = 0; t < times * 2; t++) {
    const to = new Float32Array(src.length), one = t % 2 ? w : 1, line = t % 2 ? 1 : w;
    for (let j = 0; j < w; j++) {
      let sum = 0, all = 0;
      for (let i = -r; i < w; i++) {
        const a = i + r, b = i - r - 1;
        if (a < w) { const v = from[j * line + a * one]; if (v === v) { sum += v; all++; } }
        if (b >= 0) { const v = from[j * line + b * one]; if (v === v) { sum -= v; all--; } }
        if (i >= 0) to[j * line + i * one] = all ? sum / all : NaN;
      }
    }
    from = to;
  }
  return from;
}

/**
 * Heights measured from space are those of the roofs: a flat town of tall blocks looks like a hill. Between the houses, on squares, beaches and
 * wide streets, the ground does show. So the ground is taken to rise only gently from the lowest points around, more where the land as a whole is steep.
 * a holds w by w points; the answer is what remains without a border of pad points.
 */
export function withoutRoofs(a: Float32Array, w: number, pad: number, step: number, reach: number, broad: number): Float32Array {
  const n = w - pad * 2, wide = blur(a, w, broad, 2), low = new Float32Array(w * w).fill(NaN), steep = new Float32Array(w * w), near: [number, number][] = [];
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) { const d = Math.hypot(i, j); if (d <= reach + 0.3) near.push([j * w + i, d * step]); }
  const e = Math.max(1, Math.round(60 / step)), edge = reach + e;
  for (let j = edge; j < w - edge; j++) for (let i = edge; i < w - edge; i++) {
    const o = j * w + i, v = a[o], g = Math.hypot(wide[o + e] - wide[o - e], wide[o + e * w] - wide[o - e * w]) / (2 * e * step) || 0, s = 0.028 + 0.5 * Math.min(g, 0.15) + 0.95 * Math.max(0, g - 0.15);
    let best = v;
    if (v > 0.6) for (const [q, d] of near) { const u = a[o + q]; if (u > 0.6 && u + d * s < best) best = u + d * s; }
    low[o] = best;
    steep[o] = g;
  }
  const soft = blur(low, w, Math.max(1, Math.round(26 / step)), 2), out = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = (j + pad) * w + i + pad, v = a[o], q = soft[o];
    // Real mountains keep their shape, and no town has more than about 45 metres of roof on average.
    out[j * n + i] = v !== v ? 0 : v <= 0.6 || q !== q ? v : v - clamp(v - q, 0, 45) * (1 - smooth(0.24, 0.5, steep[o]));
  }
  return out;
}
