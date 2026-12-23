import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { decodePng } from './png';

const HEIGHTS = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';

async function get(url: string): Promise<ArrayBuffer | null> {
  for (let go = 0; ; go++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.arrayBuffer();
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
  constructor(private url: string) {}

  get(z: number, x: number, y: number): Promise<VectorTile | null> {
    const key = `${z}/${x}/${y}`, have = this.kept.get(key);
    if (have) return have;
    const url = this.url.replace('{z}', `${z}`).replace('{x}', `${wrap(x, 2 ** z)}`).replace('{y}', `${y}`);
    const tile = get(url).then((b) => (b && b.byteLength ? new VectorTile(new PbfReader(new Uint8Array(b))) : null));
    tile.catch(() => this.kept.delete(key));
    this.kept.set(key, tile);
    if (this.kept.size > 60) this.kept.delete(this.kept.keys().next().value!);
    return tile;
  }
}

/** Heights from the open terrain tiles: metres = red * 256 + green + blue / 256 - 32768. */
export class Elevation {
  private kept = new Map<string, Float32Array | null>();
  private coming = new Map<string, Promise<void>>();
  constructor(readonly z: number, private floor: number) {}

  /** Loads what a box needs, in Mercator units (0..1). */
  async need(x0: number, y0: number, x1: number, y1: number) {
    const n = 2 ** this.z, pad = 4 / 256, all: Promise<void>[] = [];
    for (let y = Math.floor(y0 * n - pad); y <= Math.floor(y1 * n + pad); y++)
      for (let x = Math.floor(x0 * n - pad); x <= Math.floor(x1 * n + pad); x++) all.push(this.load(x, y));
    await Promise.all(all);
  }

  private load(x: number, y: number): Promise<void> {
    const key = `${x}/${y}`, n = 2 ** this.z;
    const old = this.kept.get(key);
    if (old !== undefined) { this.kept.delete(key); this.kept.set(key, old); return Promise.resolve(); } // now the last one to go
    const have = this.coming.get(key);
    if (have) return have;
    const p = (async () => {
      const b = y < 0 || y >= n ? null : await get(`${HEIGHTS}/${this.z}/${wrap(x, n)}/${y}.png`);
      if (!b) { this.kept.set(key, null); return; }
      const { w, h, ch, px } = await decodePng(b), out = new Float32Array(w * h);
      for (let i = 0; i < out.length; i++) out[i] = Math.max(this.floor, px[i * ch] * 256 + px[i * ch + 1] + px[i * ch + 2] / 256 - 32768);
      this.kept.set(key, out);
      // A long ride must not fill the memory. What a tile needs right now was asked for last, so it stays.
      if (this.kept.size > 150) this.kept.delete(this.kept.keys().next().value!);
    })().finally(() => this.coming.delete(key));
    this.coming.set(key, p);
    return p;
  }

  px(ix: number, iy: number): number {
    const t = this.kept.get(`${ix >> 8}/${iy >> 8}`);
    return t ? t[(iy & 255) * 256 + (ix & 255)] : Math.max(0, this.floor);
  }

  /** A soft reading: the data has steps and, in dense cities, traces of the buildings. */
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

  /** The lowest reading around a spot, for water beside steep banks. */
  low(X: number, Y: number): number {
    const s = 2 ** this.z * 256, ix = Math.floor(X * s), iy = Math.floor(Y * s);
    let m = Infinity;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) m = Math.min(m, this.px(ix + i, iy + j));
    return m;
  }
}
