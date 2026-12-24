import type { Entry } from './book';
import type { Net } from './net';
import { again, type Answered, pull, type Wanted } from './pull';
import { TILES } from '../shared/geo';

// Seattle has surveyed its streets and trees and gives the survey to everybody. tools/seattle makes one small file of it for each square of the map.
// Where there is no file, or it does not come in time, the square is built as anywhere else in the world.

const STEPS = 65536;
/** Where such files can be: south, west, north, east. */
const TOWN = [47.45, -122.47, 47.76, -122.2];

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
const inTown = (lat: number, lon: number) => lat > TOWN[0] - 0.05 && lat < TOWN[2] + 0.05 && lon > TOWN[1] - 0.05 && lon < TOWN[3] + 0.05;
const url = (name: string) => new URL(`${import.meta.env.BASE_URL}seattle/s-${name}`, self.location.origin).href;
/** The list of files saves asking for squares that have none. */
const INDEX = (): Wanted => ({ url: url('index.json'), ms: 8000 }), listed = (r: Answered) => new Set(r.body ? (JSON.parse(new TextDecoder().decode(r.body)) as string[]) : []);
/** No square waits for its file longer than for anything else, but on a slow line it may still come later. */
const FILE = (name: string, tx: number, ty: number): Wanted => ({ url: url(name + (name.startsWith('book') ? '.json' : '.bin')), ms: 60000, at: [(tx + 0.5) / TILES, (ty + 0.5) / TILES] });
/** Asks for the trees of the first square together with the map, before there is a worker. */
export async function askEarly(net: Net, lat: number, lon: number, tx: number, ty: number) {
  if (!inTown(lat, lon)) return;
  const name = `trees-${tx}-${ty}`;
  if (listed(await net.get(INDEX())).has(name)) await net.get(FILE(name, tx, ty));
}

export class Survey {
  private kept = new Map<string, Promise<Sheet | Entry[] | null>>();
  private there: Promise<Set<string>>;
  readonly near: boolean;
  constructor(lat: number, lon: number) {
    this.near = inTown(lat, lon);
    this.there = this.near ? again(() => pull(INDEX()), 3).then(listed, () => new Set<string>()) : Promise.resolve(new Set());
  }
  /** Whether there is a file, even if it can't be had right now. */
  has(kind: 'streets' | 'trees' | 'book', tx: number, ty: number) { return this.there.then((all) => all.has(`${kind}-${tx}-${ty}`)); }
  /** The survey or the fronts of a square, or null if there is no file. */
  get(kind: 'book', tx: number, ty: number): Promise<Entry[] | null>;
  get(kind: 'streets' | 'trees', tx: number, ty: number): Promise<Sheet | null>;
  get(kind: 'streets' | 'trees' | 'book', tx: number, ty: number): Promise<Sheet | Entry[] | null> {
    const name = `${kind}-${tx}-${ty}`, have = this.kept.get(name);
    if (have) return have;
    const p = this.there.then((all) => (all.has(name) ? pull(FILE(name, tx, ty)) : null)).then(async (r): Promise<Sheet | Entry[] | null> => {
      if (r && !r.body) throw new Error(`${name}: ${r.status}`);
      return !r?.body ? null : kind === 'book' ? JSON.parse(new TextDecoder().decode(r.body)) as Entry[] : unpack(r.body);
    });
    p.catch(() => this.kept.delete(name));
    this.kept.set(name, p);
    if (this.kept.size > 40) this.kept.delete(this.kept.keys().next().value!);
    return p;
  }
}
