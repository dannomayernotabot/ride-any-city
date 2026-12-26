import type { Entry } from './book';
import type { Net } from './net';
import { again, type Answered, pull, unreadable, type Wanted } from './pull';
import type { City } from '../city';
import { distance, latOf, lonOf, mercX, mercY, originAt, tileSize, TILES } from '../shared/geo';

const STEPS = 65536;
// Vite keeps only the bounds of installed packs. Choose by the requested square, even on a long ride.
declare const __CITY_DATA__: { slug: string; survey: number[] | null; lanes: number[] | null }[];
const installed = typeof __CITY_DATA__ === 'undefined' ? [] : __CITY_DATA__;
export function coverage(tx: number, ty: number, layer: 'survey' | 'lanes') {
  // A freeway can continue into the next square beyond the last junction in the list.
  let best, least = layer === 'lanes' ? 2 : 1;
  for (const row of installed) {
    const box = row[layer];
    if (!box) continue;
    const d = Math.max(box[0] - tx, box[1] - ty, tx - box[2], ty - box[3]);
    if (d < least) { best = { slug: row.slug, box }; least = d; }
  }
  return best;
}

/** The lists of whole numbers in one file. tools/seattle/pack.mjs says how they are written. */
export class Sheet {
  private at = new Map<string, [number, number, number]>();
  constructor(private b: Uint8Array) {
    const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Record<string, [number, number]>;
    let from = 4 + n;
    for (const [k, [count, bytes]] of Object.entries(head)) { this.at.set(k, [from, count, bytes]); from += bytes; }
  }
  list(name: string): Int32Array {
    const p = this.at.get(name), out = new Int32Array(p ? p[1] : 0);
    if (p) for (let i = 0, a = p[0]; i < out.length; i++) { let v = 0, k = 0, c: number; do { c = this.b[a++]; v |= (c & 127) << k; k += 7; } while (c > 127); out[i] = v & 1 ? -((v + 1) >>> 1) : v >>> 1; }
    return out;
  }
  /** Rings or lines as x, z pairs, in metres from the corner of the square. */
  shapes(name: string, size: number, step = size / STEPS): number[][] {
    const n = this.list(`${name}.n`), xs = this.list(`${name}.x`), zs = this.list(`${name}.z`), out: number[][] = [];
    for (let i = 0, k = 0, sx = 0, sz = 0; i < n.length; i++) {
      const p = new Array<number>(n[i] * 2);
      let x = sx, z = sz;
      for (let j = 0; j < n[i]; j++, k++) { x += xs[k]; z += zs[k]; if (!j) { sx = x; sz = z; } p[j * 2] = x * step; p[j * 2 + 1] = z * step; }
      out.push(p);
    }
    return out;
  }
  /** Where things stand: x, z pairs. */
  spots(name: string, size: number, coarse = 1): Float64Array {
    const xs = this.list(`${name}.x`), zs = this.list(`${name}.z`), out = new Float64Array(xs.length * 2), k = (size * coarse) / STEPS;
    for (let i = 0, x = 0, z = 0; i < xs.length; i++) { x += xs[i]; z += zs[i]; out[i * 2] = x * k; out[i * 2 + 1] = z * k; }
    return out;
  }
}

export const unpack = async (b: ArrayBuffer) => new Sheet(new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
// Let Net resolve the path from the page. On Pages the game is in a subfolder and the worker is in assets/ below it.
const url = (slug: string, name: string) => `${import.meta.env.BASE_URL}${slug}/s-${name}`;
/** The list of files saves asking for squares that have none. */
const INDEX = (slug: string): Wanted => ({ url: url(slug, 'index.json'), ms: 15000 });
function listed(r: Answered) {
  if (!r.body) throw new Error('Survey index: ' + r.status);
  return new Set<string>(JSON.parse(new TextDecoder().decode(r.body)));
}
/** No square waits for its file longer than for anything else, but on a slow line it may still come later. */
const FILE = (slug: string, name: string, tx: number, ty: number): Wanted => ({ url: url(slug, name + (name.startsWith('book') ? '.json' : '.bin')), ms: 60000, at: [(tx + 0.5) / TILES, (ty + 0.5) / TILES] });
/** Asks for the trees of the first square together with the map, before there is a worker. */
export async function askEarly(net: Net, tx: number, ty: number) {
  const slug = coverage(tx, ty, 'survey')?.slug;
  if (!slug) return;
  const name = `trees-${tx}-${ty}`;
  if (listed(await net.get(INDEX(slug))).has(name)) await net.get(FILE(slug, name, tx, ty));
}

// A worker needs only the start, not the menu and its validation.
const cities = import.meta.glob<City>('../../cities/*/city.ts', { eager: true, import: 'default' });
// The first city predates city.ts. Keep its original grid and the ones
// contributors saw from their city starts. Elsewhere use the parent square.
const grids = [originAt(47.60970, -122.34050), ...Object.values(cities).map(({ start }) => originAt(start.lat, start.lon))];
export function gridFor(tx: number, ty: number) {
  const x = (tx + .5) / TILES, y = (ty + .5) / TILES;
  let best, near = 30000;
  for (const o of grids) {
    const d = Math.hypot(o.x - x, o.y - y) * o.scale;
    if (d < near) { best = o; near = d; }
  }
  return best ?? originAt(latOf(((ty >> 4) + .5) * 16 / TILES), lonOf(((tx >> 4) + .5) * 16 / TILES));
}

export function nearby<T>(files: Record<string, () => Promise<T>>, at: { lat: number; lon: number }) {
  return Object.entries(files).flatMap(([path, load]) => {
    const city = cities[path.replace(/(?:places\/)?[^/]+$/, 'city.ts')];
    return city && distance(city.start, at) < 50000 ? [load] : [];
  });
}

/** What sets the ordinary blocks of a city apart. A city without this file gets the usual mix and no empty lots. */
export interface Habits {
  /** Shares of the five parked bodies. */ parked?: number[];
  /** Gaps between homes are old lots, some mown and some overgrown. */ vacant?: boolean;
  /** Districts of detached prewar houses, each a ring of latitude, longitude pairs. */
  historicHomes?: number[][][];
  /** Quarters missing from the map's neighbourhood points, with their reach in metres. */
  areas?: { name: string; lat: number; lon: number; reach: number }[];
}
const habits = import.meta.glob<Habits>('../../cities/*/places/habits.ts', { import: 'habits' });
export function habitsNear(tx: number, ty: number) {
  return nearby(habits, { lat: latOf((ty + .5) / TILES), lon: lonOf((tx + .5) / TILES) })[0]?.();
}

// Small cities keep a single, lazy book alongside city.ts. The same 40 m
// margin as tools/seattle/book.mjs catches houses crossing a tile boundary.
type Local = Entry & { source: string; sure: number; address?: string };
const books = import.meta.glob<Local[]>('../../cities/*/book.json', { import: 'default' });
function localBook(tx: number, ty: number) {
  const lat = latOf((ty + .5) / TILES), lon = lonOf((tx + .5) / TILES), here = nearby(books, { lat, lon });
  if (!here.length) return;
  const pad = 40 / tileSize(originAt(lat, lon));
  return Promise.all(here.map((load) => load())).then((lists) => lists.flat().filter(({ at: [a, b] }) =>
    Math.abs(mercX(b) * TILES - tx - .5) <= .5 + pad && Math.abs(mercY(a) * TILES - ty - .5) <= .5 + pad)
    .map(({ source, sure, address, ...entry }) => entry));
}

export function serviceDrives(tx: number, ty: number) {
  const slug = coverage(tx, ty, 'lanes')?.slug;
  return slug && cities[`../../cities/${slug}/city.ts`]?.serviceDrives;
}

export class Survey {
  private kept = new Map<string, { data: Promise<Sheet | Entry[] | null>; local?: Promise<Entry[]> }>();
  private indexes = new Map<string, Promise<Set<string>>>();
  private async file(name: string, tx: number, ty: number) {
    const slug = coverage(tx, ty, 'survey')?.slug;
    if (!slug) return;
    let index = this.indexes.get(slug);
    if (!index) {
      const file = INDEX(slug);
      index = again(() => pull(file).then(listed).catch(e => { unreadable(file.url); throw e; }), 3);
      this.indexes.set(slug, index);
      index.catch(() => this.indexes.delete(slug));
    }
    if ((await index).has(name)) return FILE(slug, name, tx, ty);
  }
  /** Whether there is a file, even if it can't be had right now. */
  has(kind: 'streets' | 'trees' | 'book', tx: number, ty: number) {
    if (kind === 'book') return this.get('book', tx, ty).then(Boolean);
    return this.file(`${kind}-${tx}-${ty}`, tx, ty).then(Boolean);
  }
  /** Use hand corrections already here when the packed fronts miss the deadline. */
  local(tx: number, ty: number) {
    const pages = this.kept.get(`book-${tx}-${ty}`)?.local;
    return pages ? Promise.race([pages, null]).catch(() => null) : null;
  }
  /** The survey or the fronts of a square, or null if there is no file. */
  get(kind: 'book', tx: number, ty: number): Promise<Entry[] | null>;
  get(kind: 'streets' | 'heights' | 'trees', tx: number, ty: number): Promise<Sheet | null>;
  get(kind: 'streets' | 'heights' | 'trees' | 'book', tx: number, ty: number): Promise<Sheet | Entry[] | null> {
    const name = `${kind}-${tx}-${ty}`, have = this.kept.get(name);
    if (have) return have.data;
    const local = kind === 'book' ? localBook(tx, ty) : undefined;
    // Start both books together. A missing page must not turn into a cached empty one.
    const packed = this.file(name, tx, ty).then(async (file): Promise<Sheet | Entry[] | null> => {
      // Leave the cache to streets, trees and fronts in cities without roof surveys.
      if ((kind === 'heights' || kind === 'streets') && !file) { this.kept.delete(name); return null; }
      if (!file) return null;
      return again(async () => {
        try {
          const r = await pull(file);
          if (!r.body) throw new Error(`${name}: ${r.status}`);
          return kind === 'book' ? JSON.parse(new TextDecoder().decode(r.body)) as Entry[] : await unpack(r.body);
        } catch (e) { unreadable(file.url); throw e; }
      }, 2);
    });
    const p = local ? Promise.all([packed, local]).then(([entries, more]) => {
      const all = Array.isArray(entries) ? [...entries, ...more] : more;
      return all.length ? all : null;
    }) : packed;
    p.catch(() => { if (this.kept.get(name)?.data === p) this.kept.delete(name); });
    this.kept.set(name, { data: p, local });
    if (this.kept.size > 40) this.kept.delete(this.kept.keys().next().value!);
    return p;
  }
}
