import { PAINT } from '../worker/geom';

// The ground of a place that a landmark paves all by itself. The worker cuts everything else of the map out there and lays this instead,
// and the rider, the walkers and the models ask the same shapes how high they stand. So nothing can lie on top of it, and nothing can disagree.

/** Which way a pattern runs: from (x, z) along (dx, dz). With r it runs around that point in an arc, r metres from it, clockwise if r is above 0, beginning in the direction (dx, dz).
 *  u: how far the pattern has come at its start. edge: rows that lie along an arc instead of across it, counted from there outwards (1) or inwards (-1). */
export interface Way { x: number; z: number; dx: number; dz: number; r?: number; u?: number; edge?: 1 | -1 }
/** One convex piece. What comes first in the list stays whole, and whatever follows is cut around it. */
export interface Slab {
  p: number[]; rgb: number; kind: number; f: Way;
  /** How far it lies above the hills, the same everywhere or at each corner. */ up: number | number[];
  /** Where it leaves the hills: how much at each corner, from 0 to 1, and for which height above the middle of the place. */ share?: number[]; level?: number[];
  /** A model has its own floor there. This one is only drawn so far below it, for the moments when the model is not to be seen. */ under?: number;
  /** Nobody leaves a car here. */ clear?: boolean;
}
/** The upright side of a kerb. The roadway lies to the right of the way from the first point to the last. */
export interface Kerb { p: number[]; /** Its upper edge at each point. */ up: number[]; rgb: number }
/** A street along a steep slope, level from side to side. The measured hills have a corner only every dozen metres, and where one of them already lies down the slope they pull the lower kerb with them. */
export interface Bed {
  /** Its middle. */ f: Way; /** How many metres along it, and how high it lies there above the middle of the place. */ at: number[]; up: number[];
  /** Between which distances from the middle the corners of the hills themselves take its height. */ wide: [number, number];
  /** Where the hills lack something to its height it is filled up: from where to where along the middle and beside it. */ fill: [number, number, number, number][];
}
export interface Floor { x: number; z: number; /** All of it, in convex pieces. */ own: number[][]; slabs: Slab[]; kerbs: Kerb[]; bed?: Bed }

/** Puts a floor drawn around its own middle into the city, turned by so many degrees. */
export function placed(f: Floor, x: number, z: number, look: number): Floor {
  const a = look * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), at = (p: number[]) => p.map((v, i) => (i % 2 ? z + p[i - 1] * s + v * c : x + v * c - p[i + 1] * s));
  const way = (w: Way): Way => { const [i, j] = at([w.x, w.z]); return { ...w, x: i, z: j, dx: w.dx * c - w.dz * s, dz: w.dx * s + w.dz * c }; };
  return { x, z, own: f.own.map(at), slabs: f.slabs.map((q) => ({ ...q, p: at(q.p), f: way(q.f) })), kerbs: f.kerbs.map((k) => ({ ...k, p: at(k.p) })), bed: f.bed && { ...f.bed, f: way(f.bed.f) } };
}

/** Where a point lies in a pattern: along the way and across it. */
export function pattern({ x, z, dx, dz, r, u = 0, edge }: Way) {
  if (!r) return (a: number, b: number): [number, number] => [(a - x) * dx + (b - z) * dz + u, (b - z) * dx - (a - x) * dz];
  const far = Math.abs(r);
  return (a: number, b: number): [number, number] => {
    const i = a - x, j = b - z, along = Math.atan2(dx * j - dz * i, dx * i + dz * j) * r + u, out = Math.hypot(i, j) - far;
    return edge ? [out * edge, along] : [along, out];
  };
}

/** How high a bed lies at so many metres along its middle. */
export function bedAt({ at, up }: Bed, s: number) { let i = 1; while (i < at.length - 1 && s > at[i]) i++; return up[i - 1] + (up[i] - up[i - 1]) * Math.min(1, Math.max(0, (s - at[i - 1]) / (at[i] - at[i - 1]))); }
/** What has to be added to the hills in a place where they are y high. It ends gently, within ten metres. base: the height of the middle of the place. */
export function filling(bed: Bed) {
  const { x, z, dx, dz } = bed.f, end = bed.at[bed.at.length - 1], far = Math.max(end, ...bed.fill.flat().map(Math.abs)) + 1;
  return (a: number, b: number, y: number, base: () => number) => {
    const i = a - x, j = b - z; if (i > far || i < -far || j > far || j < -far) return 0;
    const s = i * dx + j * dz, w = j * dx - i * dz;
    for (const [s0, s1, w0, w1] of bed.fill) if (s > s0 && s < s1 && w > w0 && w < w1) return Math.max(0, base() + bedAt(bed, s) - y) * Math.min(1, s / 10, (end - s) / 10);
    return 0;
  };
}

type Plane = [number, number, number];
const on = (q: Plane, x: number, z: number) => q[0] * x + q[1] * z + q[2];
/** The plane through a value at each corner. */
function plane(p: number[], v: number | number[]): Plane {
  if (typeof v === 'number') return [0, 0, v];
  // Of all corners the one farthest from the line through the first two.
  const ax = p[2] - p[0], az = p[3] - p[1]; let k = 2, best = 0;
  for (let i = 2; i < v.length; i++) { const d = Math.abs(ax * (p[i * 2 + 1] - p[1]) - az * (p[i * 2] - p[0])); if (d > best) { best = d; k = i; } }
  const bx = p[k * 2] - p[0], bz = p[k * 2 + 1] - p[1], d = ax * bz - az * bx || 1, a = v[1] - v[0], b = v[k] - v[0], u = (a * bz - b * az) / d, w = (b * ax - a * bx) / d;
  return [u, w, v[0] - u * p[0] - w * p[1]];
}
/** How high a piece lies above the hills there. y: the height of the hills, base: that of the middle of the place. Pieces that share an edge agree all along it, also where the hills bend between two corners. */
export function lift(q: Slab) {
  const up = plane(q.p, q.up), share = q.share && plane(q.p, q.share), level = q.level && plane(q.p, q.level);
  return (x: number, z: number, y: number, base: number) => { const h = on(up, x, z); return share && level ? h + Math.min(1, Math.max(0, on(share, x, z))) * (base + on(level, x, z) - y - h) : h; };
}

const CELL = 4, key = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
interface Laid { q: Slab; /** The step that a wheel feels there: the hill under a hall is none. */ up: (x: number, z: number) => number; lift: ReturnType<typeof lift>; base: () => number }
/** Finds the piece under a point. */
export class Floors {
  private cells = new Map<number, Laid[]>();
  /** land: the height of the bare hills. */
  constructor(list: Floor[], private land: (x: number, z: number) => number) {
    for (const f of list) for (const q of f.slabs) if (q.kind !== PAINT) {
      const x = q.p.filter((_, i) => !(i % 2)), z = q.p.filter((_, i) => i % 2), up = plane(q.p, q.up), one: Laid = { q, up: (a, b) => on(up, a, b), lift: lift(q), base: () => land(f.x, f.z) };
      for (let i = Math.floor(Math.min(...x) / CELL); i <= Math.floor(Math.max(...x) / CELL); i++) for (let j = Math.floor(Math.min(...z) / CELL); j <= Math.floor(Math.max(...z) / CELL); j++) {
        const k = i * 65536 + j, l = this.cells.get(k);
        if (l) l.push(one); else this.cells.set(k, [one]);
      }
    }
  }
  find(x: number, z: number): Laid | undefined { return this.cells.size ? this.cells.get(key(x, z))?.find(({ q: { p } }) => holds(p, x, z)) : undefined; }
  /** How high one stands above the hills there, or nothing where the map has the word. */
  rise(x: number, z: number): number | undefined { const s = this.find(x, z); return s?.lift(x, z, this.land(x, z), s.base()); }
}
/** Whether a point lies in a convex piece, whichever way its corners run. */
export function holds(p: number[], x: number, z: number) {
  let side = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const d = (p[i] - p[j]) * (z - p[j + 1]) - (p[i + 1] - p[j + 1]) * (x - p[j]); if (d * side < -1e-9) return false; if (Math.abs(d) > 1e-9) side = d; }
  return true;
}
