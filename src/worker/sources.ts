import { VectorTile, type VectorTileFeature } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { clamp, mix, smooth } from '../shared/geo';
import { localOf } from '../shared/locals';
import { decodePng, decodeWebp } from './png';
import { middle, pull, unreadable, within } from './pull';
import { areaOf, polygons } from './rings';

export const PLANET = 'https://tiles.openfreemap.org/planet';
const HEIGHTS = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium', LASER = 'https://tiles.mapterhorn.com';

/** Keep the feature, but don't use an ownership note or access warning as its name. */
const ownership = /^\s*(?:owned\s+by|property\s+of)\b/i;
const warning = /^\s*do\s+not\b/i;
const restricted = /^\s*private(?:\s+(?:property|beach|road|drive(?:way)?|access|parking|land|residence|trail))?\s*(?:$|[.!,:–—-])/i;
export function mapTags(q: VectorTileFeature['properties']): VectorTileFeature['properties'] {
  const name = q.name;
  if (typeof name !== 'string') return q;
  const prefix = ownership.exec(name);
  if (!prefix && !warning.test(name) && !restricted.test(name)) return q;
  // A shop can trade under a warning or an unfinished phrase. Never print an owner.
  if (prefix && /[\p{L}\p{N}]/u.test(name.slice(prefix[0].length))) return { ...q, name: '' };
  return localOf(String(q.class), String(q.subclass))?.shop ? q : { ...q, name: '' };
}

export function template(b: ArrayBuffer | null): string {
  if (!b) throw new Error('No map');
  const path = JSON.parse(new TextDecoder().decode(b)).tiles?.[0];
  if (typeof path !== 'string' || !['{z}', '{x}', '{y}'].every((v) => path.includes(v))) throw new Error('Bad map catalog');
  const url = new URL(path, PLANET);
  if (!/^https?:$/.test(url.protocol)) throw new Error('Bad map address');
  return url.href.replace(/%7B([xyz])%7D/gi, '{$1}');
}

async function get(url: string, at?: [number, number], ms = 20000, extra = false): Promise<ArrayBuffer | null> {
  const r = await pull({ url, ms, at, extra });
  if (r.body) return r.body;
  if (r.status === 404 || r.status === 204) return null;
  throw new Error(`${r.status} for ${url}`);
}
/** Whether all of these came, and came in time. What is late goes on coming, for whoever asks next. */
async function inTime(jobs: Promise<unknown>[], until: number): Promise<boolean> {
  const all = Promise.allSettled(jobs).then((r) => r.every((v) => v.status === 'fulfilled'));
  return until === Infinity ? all : (await within(all, until - performance.now())) ?? false;
}
const wrap = (x: number, n: number) => ((x % n) + n) % n;

/** Streets, buildings, water and names: OpenStreetMap as vector tiles. */
export class MapTiles {
  private kept = new Map<string, Promise<VectorTile | null>>();
  private url: Promise<string> | null = null;
  /** most: so many are kept. extra: the streets go first. */
  constructor(private most = 60, private extra = false) {}
  /** Every edition of the map has an address of its own. */
  where(): Promise<string> {
    const catalog = () => get(PLANET, undefined, 3000).then(template);
    return (this.url ??= catalog().catch(catalog).catch((e) => { this.url = null; throw e; }));
  }

  get(z: number, x: number, y: number): Promise<VectorTile | null> {
    const key = `${z}/${x}/${y}`, have = this.kept.get(key);
    if (have) { this.kept.delete(key); this.kept.set(key, have); return have; } // now the last one to go
    const tile = this.where().then(async (path) => {
      const u = wrap(x, 2 ** z), url = path.replace('{z}', `${z}`).replace('{x}', `${u}`).replace('{y}', `${y}`);
      const b = await get(url, middle(z, u, y), 20000, this.extra);
      if (!b?.byteLength) return null;
      const cut = z === 14 && u === 2625 && y === 5719 ? await import('./cut') : null;
      try {
        const tile = new VectorTile(new PbfReader(new Uint8Array(b)));
        return cut ? cut.longer(tile, z, u, y) : tile;
      }
      catch (e) { unreadable(url); throw e; }
    });
    tile.catch(() => this.kept.delete(key));
    this.kept.set(key, tile);
    if (this.kept.size > this.most) this.kept.delete(this.kept.keys().next().value!);
    return tile;
  }
}

/** Countries whose open height data is said to show the bare ground. Elsewhere it was measured by radar from space, roofs and all. */
const BARE = new Set('us ca mx gb at no nz au'.split(' '));

/** Heights in metres = red * 256 + green + blue / 256 - 32768, on a grid of 256 points a tile. */
export class Elevation {
  private kept = new Map<string, Float32Array | null>();
  /** Tiles that were missing when somebody read from them. */ private gaps = new Set<string>(); private tries = 0;
  private coming = new Map<string, Promise<void>>();
  /** Tiles with roofs in them, and pieces of 64 by 64 points from which the roofs have been taken out. */
  private rough = new Set<string>(); private clean = new Map<string, Float32Array>();
  /** What the map says about houses, by tiles of the map, and the pieces that were cleaned before all of it was known. */
  private houses = new Map<string, Built | null>(); private early = new Set<string>();
  /** Metres from one point to the next. */ readonly step: number;
  private reach: number; private broad: number; private pad: number;
  /** Nothing lies lower than this. */ floor = 0; private bottom: Promise<unknown> | null = null;

  /**
   * laser: look first for heights that were measured from the air by laser. Those show the ground between and below the houses.
   * map: tells where houses stand, so that no hill is taken for a roof.
   */
  constructor(readonly z: number, floor: number | Promise<number>, scale = 4e7, private cc = 'us', private laser = false, private map: MapTiles | null = null) {
    // How deep the ground may lie can still be on its way. Fetching goes on in the meantime.
    if (typeof floor === 'number') this.floor = floor; else this.bottom = floor.then((f) => { this.floor = f; });
    this.step = scale / 2 ** z / 256;
    this.broad = Math.max(1, Math.round(110 / this.step));
    // As far as 450 m, but with a border of no more than 64 points: beyond that a square of the map needs nine tiles of heights instead of four.
    this.reach = Math.max(1, Math.round(150 / this.step), Math.min(Math.round(450 / this.step), 58 - this.broad * 3));
    this.pad = this.reach + this.broad * 3 + 6;
  }

  /** Loads what a box needs, in Mercator units (0..1). pad: so many points around it as well. alone: do without the houses of the neighbours, which nobody has asked for yet. */
  async need(x0: number, y0: number, x1: number, y1: number, pad = 22, alone = false, until = Infinity) {
    const n = 2 ** this.z, have: string[] = [], jobs: Promise<void>[] = [];
    pad /= 256;
    for (let y = Math.floor(y0 * n - pad); y <= Math.floor(y1 * n + pad); y++) for (let x = Math.floor(x0 * n - pad); x <= Math.floor(x1 * n + pad); x++) { have.push(`${x}/${y}`); jobs.push(this.load(x, y)); }
    let complete = await inTime(jobs, until);
    // Without any reading there is no ground to build on, so the first one is waited for like the map itself.
    if (!complete && !have.some((k) => this.kept.get(k))) await Promise.any(jobs).catch(() => undefined);
    if (have.some((k) => this.rough.has(k)) && !await this.around(x0, y0, x1, y1, alone, until)) complete = false;
    await this.bottom;
    // Where this worker never got a single one, the service is down. Then flat streets are better than none.
    if (!complete && !have.some((k) => this.kept.get(k)) && (this.kept.size || until === Infinity || ++this.tries < 3)) throw new Error('No heights available yet');
    return complete;
  }
  /** Loads what it takes to clean a box: the roofs are taken out piece by piece, and each piece has to know the ground and the houses a little beyond its edge. */
  private async around(x0: number, y0: number, x1: number, y1: number, alone: boolean, until: number) {
    const P = 2 ** this.z * 4, jobs: Promise<void>[] = [], sheets: Promise<void>[] = [], late = Math.max(until, performance.now() + 1800);
    const first = (v: number, d: number, side: number) => Math.floor((Math.floor(v * P - 22 / 64) * 64 - d) / side), last = (v: number, d: number, side: number) => Math.floor((Math.floor(v * P + 22 / 64) * 64 + 63 + d) / side);
    for (let y = first(y0, this.pad, 256); y <= last(y1, this.pad, 256); y++) for (let x = first(x0, this.pad, 256); x <= last(x1, this.pad, 256); x++) sheets.push(this.load(x, y));
    const cx = Math.floor((x0 + x1) * P / 4), cy = Math.floor((y0 + y1) * P / 4);
    let complete = true;
    if (this.map && alone) jobs.push(this.learn(cx, cy));
    else if (this.map) for (let y = first(y0, NEAR, SIDE); y <= last(y1, NEAR, SIDE); y++) for (let x = first(x0, NEAR, SIDE); x <= last(x1, NEAR, SIDE); x++) {
      const job = this.learn(x, y);
      if (until === Infinity || (x === cx && y === cy)) jobs.push(job);
      else jobs.push(within(job, until - performance.now()).then((v) => { if (v === null) complete = false; }));
    }
    const [a, b] = await Promise.all([inTime(sheets, late), inTime(jobs, Infinity)]);
    return a && b && complete;
  }
  private async learn(x: number, y: number): Promise<void> {
    const key = `${x}/${y}`;
    if (this.houses.has(key)) return;
    const t = await this.map!.get(this.z + 1, x, y);
    if (this.houses.has(key)) return;
    this.houses.set(key, t && builtOf(t, this.step));
    if (this.houses.size > 160) this.houses.delete(this.houses.keys().next().value!);
    for (const id of this.early) this.clean.delete(id);
    this.early.clear();
  }

  /** From laser measurements, which are finer than needed here. Null where there are none. */
  private async fine(x: number, y: number): Promise<Float32Array | null> {
    const b = await get(`${LASER}/${this.z}/${x}/${y}.webp`, middle(this.z, x, y), 1600);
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
      if (!out && y >= 0 && y < n) {
        const url = `${HEIGHTS}/${this.z}/${wrap(x, n)}/${y}.png`, b = await get(url, middle(this.z, wrap(x, n), y), 6000);
        if (b) {
          const png = await decodePng(b).catch((e) => { unreadable(url); throw e; });
          if (png.w !== 256 || png.h !== 256) { unreadable(url); throw new Error('Wrong height image size'); }
          await this.bottom;
          const { ch, px } = png;
          out = new Float32Array(65536);
          for (let i = 0; i < out.length; i++) out[i] = Math.max(this.floor, px[i * ch] * 256 + px[i * ch + 1] + px[i * ch + 2] / 256 - 32768);
          // From far away no roof can be told from the ground.
          if (!BARE.has(this.cc) && this.z > 11) this.rough.add(key);
        }
      }
      if (out && this.map && bumpy(out, 256, this.step)) this.rough.add(key);
      // The clean pieces on either side were made without these readings.
      if (this.gaps.delete(key)) this.clean.clear();
      this.kept.set(key, out);
      // A long ride must not fill the memory. What a tile needs right now was asked for last, so it stays.
      if (this.kept.size > 150) this.kept.delete(this.kept.keys().next().value!);
    })().finally(() => this.coming.delete(key));
    this.coming.set(key, p);
    return p;
  }

  /** As measured. Not a number where nothing is loaded. */
  private raw(ix: number, iy: number): number {
    const key = `${ix >> 8}/${iy >> 8}`, t = this.kept.get(key);
    if (t === undefined) this.gaps.add(key);
    return t ? t[(iy & 255) * 256 + (ix & 255)] : NaN;
  }

  px(ix: number, iy: number): number {
    const key = `${ix >> 8}/${iy >> 8}`, t = this.kept.get(key);
    if (t === undefined) {
      this.gaps.add(key);
      // Extend the edges of the neighbouring sheets, giving the closest edge the most weight.
      const x = ix & ~255, y = iy & ~255;
      let sum = 0, weight = 0;
      for (const a of [ix, x - 1, x + 256]) for (const b of [iy, y - 1, y + 256]) {
        if (!this.kept.get(`${a >> 8}/${b >> 8}`)) continue;
        const w = 1 / ((a - ix) ** 2 + (b - iy) ** 2);
        sum += this.px(a, b) * w; weight += w;
      }
      if (weight) return sum / weight;
    }
    if (!t) return Math.max(0, this.floor);
    if (!this.rough.has(key)) return t[(iy & 255) * 256 + (ix & 255)];
    const id = `${ix >> 6}/${iy >> 6}`;
    let c = this.clean.get(id);
    if (!c) {
      const w = 64 + this.pad * 2, a = new Float32Array(w * w), x0 = (ix >> 6) * 64 - this.pad, y0 = (iy >> 6) * 64 - this.pad;
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) a[j * w + i] = this.raw(x0 + i, y0 + j);
      c = withoutRoofs(a, w, this.pad, this.step, this.reach, this.broad, this.map ? this.built(x0, y0, w, id) : null);
      if (this.map) this.lift(c, x0 + this.pad, y0 + this.pad);
      this.clean.set(id, c);
      if (this.clean.size > 1200) this.clean.delete(this.clean.keys().next().value!);
    }
    return c[(iy & 63) * 64 + (ix & 63)];
  }

  /** Seen from space a steep rock loses its top: Sugarloaf Mountain is a quarter too low. The map knows how high it is, so the ground around a peak is raised to that. */
  private lift(c: Float32Array, x0: number, y0: number) {
    for (let ty = Math.floor((y0 - NEAR) / SIDE); ty <= Math.floor((y0 + 63 + NEAR) / SIDE); ty++) for (let tx = Math.floor((x0 - NEAR) / SIDE); tx <= Math.floor((x0 + 63 + NEAR) / SIDE); tx++) for (const [px, py, high] of this.houses.get(`${tx}/${ty}`)?.peaks ?? []) {
      const x = tx * SIDE + px, y = ty * SIDE + py, near = Math.round(120 / this.step), far = Math.round(300 / this.step), here = this.raw(x, y);
      let top = here, foot = here;
      for (let b = -near; b <= near; b++) for (let a = -near; a <= near; a++) top = Math.max(top, this.raw(x + a, y + b));
      for (let a = 0; a < 6.2; a += 0.785) foot = Math.min(foot, this.raw(x + Math.round(Math.cos(a) * far), y + Math.round(Math.sin(a) * far)));
      const more = high - here, R = Math.min(NEAR - 1, (60 + more * 1.6) / this.step);
      // Not where something higher stands beside it, and not where somebody wrote down feet instead of metres.
      if (!(high > top + 3) || !(more < (top - foot) * 1.1)) continue;
      for (let j = Math.max(0, Math.ceil(y - R - y0)); j <= Math.min(63, y + R - y0); j++) for (let i = Math.max(0, Math.ceil(x - R - x0)); i <= Math.min(63, x + R - x0); i++) {
        const o = j * 64 + i, d = ((x0 + i - x) ** 2 + (y0 + j - y) ** 2) / (R * R);
        if (d < 1) c[o] = Math.max(c[o], Math.min(high, this.raw(x0 + i, y0 + j) + more * (1 - d) ** 2));
      }
    }
  }

  /** Houses and streets around one piece of the height data. */
  private built(x0: number, y0: number, w: number, id: string): Town {
    const share = new Float32Array(w * w), roof = new Float32Array(w * w), street = new Float32Array(w * w);
    for (let ty = Math.floor(y0 / SIDE); ty <= Math.floor((y0 + w - 1) / SIDE); ty++) for (let tx = Math.floor(x0 / SIDE); tx <= Math.floor((x0 + w - 1) / SIDE); tx++) {
      const t = this.houses.get(`${tx}/${ty}`), ox = tx * SIDE - x0, oy = ty * SIDE - y0;
      if (t === undefined && ox + SIDE > this.pad - NEAR && oy + SIDE > this.pad - NEAR && ox < w - this.pad + NEAR && oy < w - this.pad + NEAR) this.early.add(id);
      if (t) for (let j = Math.max(0, -oy); j < Math.min(SIDE, w - oy); j++) for (let i = Math.max(0, -ox); i < Math.min(SIDE, w - ox); i++) { const o = (j + oy) * w + i + ox, q = j * SIDE + i; share[o] = t.share[q]; roof[o] = t.roof[q]; street[o] = t.street[q]; }
    }
    return townOf(share, roof, street, w, this.step);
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

/** On level land, heights of the bare ground are smooth. Roofs and radar are not. */
function bumpy(h: Float32Array, w: number, step: number): boolean {
  const e = Math.max(1, Math.round(60 / step)), r = Math.max(1, Math.round(110 / step)), near = blur(h, w, e, 1), wide = blur(h, w, r, 2);
  let count = 0, high = 0;
  for (let j = r + e; j < w - r - e; j += 2) for (let i = r + e; i < w - r - e; i++) {
    const o = j * w + i, d = Math.abs(h[o] - near[o]);
    if (h[o] > 0.6 && d > 0.02 && Math.hypot(wide[o + e] - wide[o - e], wide[o + e * w] - wide[o - e * w]) < 0.06 * e * step) {
      count++;
      if (d > 0.66) high++;
    }
  }
  // The upper median exceeds 66 cm exactly when at least half the samples do.
  return count >= 800 && high * 2 >= count;
}

/** Points of the height data along one side of a map tile, and how many of them beyond a piece have a say in it. */
const SIDE = 128, NEAR = 26;
/** For each point: the share of the ground under roofs, that share times their height, and the metres of street. */
interface Built { share: Float32Array; roof: Float32Array; street: Float32Array; /** Mountain tops: where they are and how high. */ peaks: [number, number, number][] }
/** The height of a building about which nothing is known. */
const guess = (area: number) => (area < 60 ? 4 : area < 160 ? 7 : area < 400 ? 12 : 18);
function builtOf(tile: VectorTile, step: number): Built {
  const n = SIDE * SIDE, out: Built = { share: new Float32Array(n), roof: new Float32Array(n), street: new Float32Array(n), peaks: [] }, houses = tile.layers.building, roads = tile.layers.transportation, peaks = tile.layers.mountain_peak;
  if (houses) for (let i = 0; i < houses.length; i++) {
    const f = houses.feature(i), q = f.properties, high = Number(q.render_height ?? 5);
    if (f.type !== 3 || Number(q.render_min_height ?? 0) > 0) continue;
    for (const [r, ...holes] of polygons(f.loadGeometry(), SIDE / houses.extent)) {
      // Spread evenly over the box around it: a house is hardly larger than the distance of two points.
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let a = 0; a < r.length; a += 2) { x0 = Math.min(x0, r[a]); x1 = Math.max(x1, r[a]); y0 = Math.min(y0, r[a + 1]); y1 = Math.max(y1, r[a + 1]); }
      const area = holes.reduce((a, h) => a - Math.abs(areaOf(h)), Math.abs(areaOf(r))), full = Math.max(0, area) / ((x1 - x0) * (y1 - y0)), h = high === 5 ? guess(area * step * step) : high;
      for (let y = Math.max(0, Math.floor(y0)); y < Math.min(SIDE, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(SIDE, x1); x++) {
        const part = full * (Math.min(x1, x + 1) - Math.max(x0, x)) * (Math.min(y1, y + 1) - Math.max(y0, y)), o = y * SIDE + x;
        // An outline and the parts of its building are both on the map.
        out.share[o] = Math.min(1, out.share[o] + part); out.roof[o] += part * h;
      }
    }
  }
  if (peaks) for (let i = 0; i < peaks.length; i++) {
    const f = peaks.feature(i), high = Number(f.properties.ele), p = f.loadGeometry()[0][0], k = SIDE / peaks.extent;
    if (high > 20 && p.x >= 0 && p.y >= 0 && p.x < peaks.extent && p.y < peaks.extent) out.peaks.push([Math.floor(p.x * k), Math.floor(p.y * k), high]);
  }
  if (roads) for (let i = 0; i < roads.length; i++) {
    const f = roads.feature(i), q = f.properties, k = SIDE / roads.extent;
    if (f.type !== 2 || q.brunnel || !STREETS.has(String(q.class))) continue;
    for (const l of f.loadGeometry()) for (let a = 1; a < l.length; a++) {
      const x = l[a - 1].x * k, y = l[a - 1].y * k, dx = l[a].x * k - x, dy = l[a].y * k - y, long = Math.hypot(dx, dy), n = Math.ceil(long * 2);
      for (let s = 0; s < n; s++) { const u = Math.floor(x + (dx * (s + 0.5)) / n), v = Math.floor(y + (dy * (s + 0.5)) / n); if (u >= 0 && v >= 0 && u < SIDE && v < SIDE) out.street[v * SIDE + u] += (long * step) / n; }
    }
  }
  return out;
}
const STREETS = new Set('minor tertiary secondary primary trunk busway'.split(' '));

/** town: 1 in town, 0 where hardly a house stands. dense: 1 where there are few gaps between the houses. roof: how high the roofs lie on average, with the streets and yards between them. */
interface Town { town: Float32Array; dense: Float32Array; roof: Float32Array }
function townOf(share: Float32Array, roof: Float32Array, street: Float32Array, w: number, step: number): Town {
  const far = clamp(Math.round(200 / step), 1, NEAR), wide = blur(share, w, far, 1), lines = blur(street, w, far, 1), town = new Float32Array(w * w), dense = wide.map((v) => smooth(0.25, 0.4, v)), near = blur(blur(roof, w, Math.max(1, Math.round(35 / step)), 1), w, Math.max(1, Math.round(60 / step)), 1);
  for (let o = 0; o < town.length; o++) {
    // Where nobody has drawn the houses, a net of streets shows that they are there.
    const net = smooth(0.007, 0.013, lines[o] / (step * step));
    town[o] = Math.max(smooth(0.03, 0.12, wide[o]), net); near[o] = Math.max(near[o], net * 6);
  }
  return { town, dense, roof: near };
}

/** How high the ground can be at most if it climbs from the points around by no more than slope, over the given number of steps. */
function under(a: Float32Array, w: number, step: number, slope: Float32Array, rounds: number): Float32Array {
  let from = a.slice(), to = a.slice();
  for (let r = 0; r < rounds; r++) {
    for (let j = 1; j < w - 1; j++) for (let i = 1, o = j * w + 1; i < w - 1; i++, o++) {
      const s = slope[o] * step, t = s * 1.414, side = Math.min(from[o - 1], from[o + 1], from[o - w], from[o + w]) + s, across = Math.min(from[o - w - 1], from[o - w + 1], from[o + w - 1], from[o + w + 1]) + t;
      to[o] = Math.min(from[o], side, across);
    }
    [from, to] = [to, from];
  }
  return from;
}

/**
 * Heights measured from space are those of the roofs: a flat town of tall blocks looks like a hill. Between the houses, on squares, beaches and
 * wide streets, the ground does show. So the ground is taken to rise only gently from the lowest points around, more where the land as a whole is steep.
 * But no more is taken off than the houses there can be high, and nothing where none stand: a round hilltop looks just like a roof.
 * a holds w by w points; the answer is what remains without a border of pad points.
 */
export function withoutRoofs(a: Float32Array, w: number, pad: number, step: number, reach: number, broad: number, built: Town | null = null): Float32Array {
  const n = w - pad * 2, wide = blur(a, w, broad, 2), slope = new Float32Array(w * w), steep = new Float32Array(w * w), e = Math.max(1, Math.round(60 / step)), sea = a.map((v) => (v > 0.6 ? v : Infinity));
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const o = j * w + i, g = j < e || i < e || j >= w - e || i >= w - e ? 0 : Math.hypot(wide[o + e] - wide[o - e], wide[o + e * w] - wide[o - e * w]) / (2 * e * step) || 0;
    steep[o] = g;
    slope[o] = 0.01 + 0.7 * clamp(g - 0.02, 0, 0.13) + 0.95 * Math.max(0, g - 0.15);
  }
  const low = under(sea, w, step, slope, reach).map((v) => (v === Infinity ? NaN : v)), soft = blur(low, w, Math.max(1, Math.round(16 / step)), 2), out = new Float32Array(n * n), sharp = built && under(sea, w, step, steep.map((g) => 0.14 + g), 5);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = (j + pad) * w + i + pad, v = a[o], q = soft[o], g = steep[o];
    // Real mountains keep their shape, and no town has more than about 45 metres of roof on average. From afar, where the houses are not known, only level land loses any.
    const most = built ? Math.min(60, built.roof[o] * mix(2 + 1.5 * built.dense[o], 1, smooth(0.04, 0.14, g)) + 1) * built.town[o] : 45 * (1 - smooth(0.03, 0.12, g));
    const rest = v !== v ? 0 : v <= 0.6 || q !== q ? v : v - clamp(v - q, 0, most) * (1 - smooth(0.24, 0.5, g));
    // A lone tower of unknown height leaves a stump that no street could climb.
    out[j * n + i] = built && rest > sharp![o] ? mix(rest, sharp![o], built.town[o]) : rest;
  }
  return out;
}
