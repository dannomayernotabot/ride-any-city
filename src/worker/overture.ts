import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { middle, pull, type Pull } from './pull';

// What the street map does not say about a building: how high it is where nobody has written it down in OpenStreetMap, what it is used for,
// what it is made of and what shape its roof has. Overture Maps publishes that for the whole world as one very large file (PMTiles),
// of which a browser reads only the few pieces it needs. https://docs.overturemaps.org

const HOST = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/';
/** The newest release when this was written. As long as it is there nobody has to look for a newer one, which saves a round trip at every start. */
const KNOWN = 'tiles/2026-12-16.0/';

export interface Entry { id: number; run: number; long: number; at: number }
/** A list of tiles, or of further lists (run 0), as PMTiles 3 writes them. */
export function directory(b: Uint8Array): Entry[] {
  let p = 0;
  const next = () => { let r = 0, m = 1, c: number; do { c = b[p++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r; };
  const n = next(), out: Entry[] = [];
  for (let i = 0, id = 0; i < n; i++) out.push({ id: (id += next()), run: 0, long: 0, at: 0 });
  for (const e of out) e.run = next();
  for (const e of out) e.long = next();
  for (let i = 0; i < n; i++) { const o = next(); out[i].at = o ? o - 1 : out[i - 1].at + out[i - 1].long; }
  return out;
}
/** The number of a tile: along a Hilbert curve, zoom by zoom. */
export function tileId(z: number, x: number, y: number): number {
  let id = (4 ** z - 1) / 3;
  for (let s = 2 ** (z - 1); s >= 1; s /= 2) {
    const rx = x & s ? 1 : 0, ry = y & s ? 1 : 0;
    id += s * s * ((3 * rx) ^ ry);
    if (!ry) { if (rx) { x = s - 1 - (x & (s - 1)); y = s - 1 - (y & (s - 1)); } [x, y] = [y, x]; }
  }
  return id;
}
/** The last entry that does not begin after the tile. */
export function find(list: Entry[], id: number): Entry | null {
  let lo = 0, hi = list.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (list[m].id <= id) lo = m + 1; else hi = m - 1; }
  const e = list[hi];
  return e && (!e.run || id < e.id + e.run) ? e : null;
}
const inflate = async (b: ArrayBuffer) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

interface File { url: string; root: Entry[]; leaves: number; data: number }

/** One theme of Overture's map. Answers null for what it cannot get: then the street map has to do. */
export class Overture {
  private file: Promise<File> | null = null;
  private lists = new Map<number, Promise<Entry[]>>();
  private kept = new Map<string, Promise<VectorTile | null>>();
  /** How often in a row it did not answer, and until when nobody asks it again. */
  private missed = 0; private quiet = 0;
  constructor(private theme: string, private patience = 9000, private pull_: Pull = pull) {}
  /** Looks up where things are, before anything is needed. */
  async warm() { await this.open().catch(() => { this.file = null; }); }

  private async part(url: string, from: number, long: number, at?: [number, number]): Promise<ArrayBuffer> {
    for (let go = 0; ; go++) {
      try {
        const r = await this.pull_({ url, from, long, ms: this.patience, at });
        if (!r.body) throw new Error(`${r.status} for ${url}`);
        return r.body;
      } catch (e) { if (go) throw e; }
    }
  }
  private open(): Promise<File> {
    return (this.file ??= (async () => {
      const head = async (release: string) => { const url = `${HOST}${release}${this.theme}.pmtiles`; return { url, b: await this.part(url, 0, 16384) }; };
      // A release goes away after two months. Then the newest one has to be looked up.
      const { url, b } = await head(KNOWN).catch(async () => {
        const r = await this.pull_({ url: `${HOST}?list-type=2&prefix=tiles/&delimiter=/`, ms: this.patience });
        if (!r.body) throw new Error(`releases ${r.status}`);
        const all = [...new TextDecoder().decode(r.body).matchAll(/<Prefix>(tiles\/\d[^<]+)<\/Prefix>/g)].map((m) => m[1]).sort();
        if (!all.length) throw new Error('no release');
        return head(all[all.length - 1]);
      });
      const v = new DataView(b), at = (o: number) => Number(v.getBigUint64(o, true));
      if (v.getUint32(0) !== 0x504d5469 || v.getUint8(7) !== 3 || v.getUint8(97) !== 2 || v.getUint8(98) !== 2) throw new Error('not the PMTiles we know');
      return { url, root: directory(await inflate(b.slice(at(8), at(8) + at(16)))), leaves: at(40), data: at(56) };
    })());
  }
  private async load(z: number, x: number, y: number): Promise<VectorTile | null> {
    const f = await this.open(), id = tileId(z, x, y), at = middle(z, x, y);
    let list = f.root;
    for (let deep = 0; deep < 4; deep++) {
      const e = find(list, id);
      if (!e) return null;
      if (e.run) return new VectorTile(new PbfReader(await inflate(await this.part(f.url, f.data + e.at, e.long, at))));
      let next = this.lists.get(e.at);
      if (!next) {
        this.lists.set(e.at, (next = this.part(f.url, f.leaves + e.at, e.long, at).then(inflate).then(directory)));
        next.catch(() => this.lists.delete(e.at));
        if (this.lists.size > 12) this.lists.delete(this.lists.keys().next().value!);
      }
      list = await next;
    }
    return null;
  }
  /** Null: nothing there, or not to be had. */
  async get(z: number, x: number, y: number): Promise<VectorTile | null> {
    if (y < 0 || y >= 2 ** z || Date.now() < this.quiet) return null;
    const n = 2 ** z, key = `${z}/${x}/${y}`, have = this.kept.get(key);
    if (have) return have;
    const tile = this.load(z, ((x % n) + n) % n, y).then((t) => { this.missed = 0; return t; }, (e) => {
      // One lost answer says little. After three in a row nobody should wait for it again and again, at least for a minute.
      this.kept.delete(key);
      this.file = null;
      if (++this.missed > 2) { this.missed = 0; this.quiet = Date.now() + 60000; }
      console.info('Overture Maps did not answer, this part goes without it.', e instanceof Error ? e.message : e);
      return null;
    });
    this.kept.set(key, tile);
    if (this.kept.size > 24) this.kept.delete(this.kept.keys().next().value!);
    return tile;
  }
}
