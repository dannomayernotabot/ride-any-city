import { clamp } from '../shared/geo';
import type { Road } from '../shared/types';
import type { Car } from './flow';

// The freeways as their cars see them: pieces with lanes, and which lane goes on in which where roads part and join.

/** About so many metres lie between two places at which the way of a lane is known. */
const STEP = 8;
/** Two lanes whose middles are closer than this have no room for two cars. */
const TIGHT = 2.3;

/** How the lanes at the end of one piece go on in the next: for each lane the one it becomes, or -1. */
export interface Link { from: Piece; to: Piece; map: number[] }
/** Another lane that lies on top of this one near a fork or a merge: up to so many metres from there. */
export interface Twin { p: Piece; l: number; upto: number; /** How far from there the two pieces begin. */ mine: number; his: number }

/** A freeway or ramp between two places where something forks, joins or changes, seen the way its cars drive. */
export class Piece {
  /** Every so many metres: where the middle line is, which way it runs, and where the leftmost lane begins, to the right of it. */ x: number[] = []; y: number[] = []; z: number[] = []; dx: number[] = []; dz: number[] = []; first: number[] = [];
  /** How fast a car can go through the bend there. */ bend: number[] = []; /** How high the road really lies, once somebody has looked. */ high: number[] = [];
  len = 0; step = STEP; /** The way out that most take comes first. */ next: Link[] = []; prev: Link[] = [];
  /** For each lane. */ forks: Twin[][]; merges: Twin[][]; /** For a lane that ends here: the one that those in it squeeze into, and how long before the end of the piece it is over. */ into: number[]; over: number[];
  /** From the one farthest behind to the one farthest ahead. */ cars: Car[] = [];
  /** Those of its roads that have just come into the world, or where the rider has just arrived: nobody wonders where the cars there come from. */ fresh: Road[];
  /** Whether it begins or ends at a street in town. If it does neither and yet nothing goes on there, it is the mouth of a tunnel or the edge of the map. */ starts = false; stops = false; /** Nobody comes from here. */ shut = false; /** A bridge above it is too low for lorries. */ low = false;
  /** For each lane, how far from the beginning it leads only to where nobody may go: cars, and lorries. */ ends: number[] = []; tall: number[] = [];
  constructor(readonly n: number, readonly wide: number, readonly kinds: string, readonly mph: number, /** The roads of the map it is made of. */ readonly roads: Road[]) {
    this.fresh = roads; this.forks = Array.from({ length: n }, () => []); this.merges = Array.from({ length: n }, () => []); this.into = Array(n).fill(-1); this.over = Array(n).fill(0);
  }
  finish(l: number, over: number) { if (over <= this.over[l]) return; this.over[l] = over; for (const [a, b] of [[l, this.into[l]], [this.into[l], l]]) for (const t of this.merges[a]) if (t.p === this && t.l === b) t.upto = over + 10; }
  /** How far the middle of a lane is from the line. */
  off(l: number, s: number) { const m = this.first.length - 1, k = clamp(s / this.step, 0, m), i = Math.min(m - 1, Math.floor(k)); return this.first[i] + (this.first[i + 1] - this.first[i]) * (k - i) + (l + 0.5) * this.wide; }
  /** Sets q to a place on the road, or beyond its ends. */
  at(s: number, off: number, q: Spot): Spot {
    const k = s / this.step, i = clamp(Math.floor(k), 0, this.x.length - 2), t = k - i, u = clamp(t, 0, 1), dx = this.dx[i] + (this.dx[i + 1] - this.dx[i]) * u, dz = this.dz[i] + (this.dz[i + 1] - this.dz[i]) * u;
    q.x = this.x[i] + (this.x[i + 1] - this.x[i]) * t - dz * off; q.y = this.y[i] + (this.y[i + 1] - this.y[i]) * u; q.z = this.z[i] + (this.z[i + 1] - this.z[i]) * t + dx * off;
    const l = Math.hypot(dx, dz) || 1; q.dx = dx / l; q.dz = dz / l; return q;
  }
}
export interface Spot { x: number; y: number; z: number; dx: number; dz: number }
export const spot = (): Spot => ({ x: 0, y: 0, z: 0, dx: 0, dz: 1 });
const Q = spot(), W = spot();

/** One line of the map as its cars drive it. */
export interface Raw { road: Road; dir: number; x: number[]; y: number[]; z: number[]; first: number[]; s: number[]; n: number; wide: number; kinds: string; mph: number; /** Its ends as the map has them. */ a: [number, number]; b: [number, number] }
const KEYS = ['x', 'y', 'z', 'first'] as const;

const measure = (x: number[], z: number[]) => { const s = [0]; for (let i = 1; i < x.length; i++) s.push(s[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1])); return s; };
/** A road of the map as one stream, or as two where it goes both ways. left: people drive on the left. */
export function read(road: Road, left = false): Raw[] {
  const l = road.lanes, m = road.pts.length / 3, out: Raw[] = [];
  if (!l || m < 2) return out;
  // Nobody drives along the lane in the middle that is for turning.
  const back = road.oneway ? 0 : l.back, turn = road.oneway ? 0 : l.kinds.split('c').length - 1;
  for (const dir of [1, -1]) {
    const n = dir > 0 ? l.n - back - turn : back, from = (dir > 0) === left ? 0 : left ? l.n - back : dir > 0 ? back + turn : 0, kinds = l.kinds.slice(from, from + n); if (!n) continue;
    const r: Raw = { road, dir, x: [], y: [], z: [], first: [], s: [], n, wide: l.wide, kinds: dir > 0 ? kinds : [...kinds].reverse().join(''), mph: l.mph, a: [l.ends[0], l.ends[1]], b: [l.ends[2], l.ends[3]] };
    for (let j = 0; j < m; j++) { const i = dir > 0 ? j : m - 1 - j; r.x.push(road.pts[i * 3]); r.y.push(road.pts[i * 3 + 1]); r.z.push(road.pts[i * 3 + 2]); r.first.push(dir > 0 ? l.first[i] + from * l.wide : -l.first[i] - (from + n) * l.wide); }
    if (dir < 0) [r.a, r.b] = [r.b, r.a];
    r.s = measure(r.x, r.z); if (r.s[m - 1] > 3) out.push(r);
  }
  return out;
}
/** Which way a line runs at its beginning or end. */
function heading(r: Raw, end: boolean): [number, number] {
  let i = end ? r.x.length - 1 : 1; while (r.s[i] - r.s[i - 1] < 0.3 && (end ? i > 1 : i < r.x.length - 1)) i += end ? -1 : 1;
  const l = r.s[i] - r.s[i - 1] || 1; return [(r.x[i] - r.x[i - 1]) / l, (r.z[i] - r.z[i - 1]) / l];
}
/** The place on a line that is closest to a point: how far away, how far along, which way it runs there and how high it is. */
function closest(r: Raw, x: number, z: number) {
  const q = { d: Infinity, s: 0, dx: 0, dz: 1, y: 0 };
  for (let i = 1; i < r.x.length; i++) {
    const l = r.s[i] - r.s[i - 1] || 1, dx = (r.x[i] - r.x[i - 1]) / l, dz = (r.z[i] - r.z[i - 1]) / l, t = clamp((x - r.x[i - 1]) * dx + (z - r.z[i - 1]) * dz, 0, l), d = Math.hypot(r.x[i - 1] + dx * t - x, r.z[i - 1] + dz * t - z);
    if (d < q.d) { q.d = d; q.s = r.s[i - 1] + t; q.dx = dx; q.dz = dz; q.y = r.y[i - 1] + ((r.y[i] - r.y[i - 1]) * t) / l; }
  }
  return q;
}
/** The part of a line between two places on it. */
function part(r: Raw, s0: number, s1: number, a: [number, number], b: [number, number]): Raw {
  const out: Raw = { ...r, x: [], y: [], z: [], first: [], a, b }, put = (s: number) => { let i = 1; while (i < r.s.length - 1 && r.s[i] < s) i++; const t = (s - r.s[i - 1]) / (r.s[i] - r.s[i - 1] || 1); for (const k of KEYS) out[k].push(r[k][i - 1] + (r[k][i] - r[k][i - 1]) * t); };
  put(s0); r.s.forEach((s, i) => { if (s > s0 + 0.5 && s < s1 - 0.5) for (const k of KEYS) out[k].push(r[k][i]); }); put(s1);
  out.s = measure(out.x, out.z); return out;
}

/** Whether two lines come so close that a longer look is worth it. */
const meet = (a: { x: number[]; z: number[] }, b: { x: number[]; z: number[] }, pad: number) => { const p = box(a), q = box(b); return p[0] < q[1] + pad && q[0] < p[1] + pad && p[2] < q[3] + pad && q[2] < p[3] + pad; };
const known = new WeakMap<object, number[]>(), box = (l: { x: number[]; z: number[] }) => { let b = known.get(l); if (!b) known.set(l, (b = [Math.min(...l.x), Math.max(...l.x), Math.min(...l.z), Math.max(...l.z)])); return b; };

/** Cuts lines where others leave or join them, and strings those together that simply go on. */
export function network(roads: Road[], left = false, streets: Road[] = []): Piece[] {
  let raws = roads.flatMap((r) => read(r, left));
  // Before a bridge its deck lies on top of the road. While it is not clearly higher the road is enough, and else it takes the place of the road.
  for (const r of raws.filter((r) => r.road.bridge)) {
    const m = r.x.length - 1, below = raws.map((o) => {
      if (o.road.bridge || o.n !== r.n || !meet(o, r, 1)) return null;
      const on = [0, m >> 1, m].map((i) => ({ ...closest(o, r.x[i], r.z[i]), up: r.y[i] })); return on[2].s > on[0].s && on.every((q) => q.d < 1.6) ? on : null;
    });
    if (r.s[m] < 45 && below.some((on) => on?.every((q) => q.up - q.y < 1))) raws = raws.filter((o) => o !== r);
    else if (below.some((on) => on)) raws = raws.flatMap((o, i) => { const on = below[i]; if (!on) return [o]; const end = o.s[o.s.length - 1]; return [...(on[0].s > 3 ? [part(o, 0, on[0].s, o.a, r.a)] : []), ...(on[2].s < end - 3 ? [part(o, on[2].s, end, r.b, o.b)] : [])]; });
  }
  // Where a ramp begins or ends beside the middle of a longer line, that line is cut.
  raws = raws.flatMap((r) => {
    const cuts: [number, [number, number]][] = [], end = r.s[r.s.length - 1], x0 = Math.min(...r.x) - 6, x1 = Math.max(...r.x) + 6, z0 = Math.min(...r.z) - 6, z1 = Math.max(...r.z) + 6;
    for (const o of raws) if (o.road !== r.road) for (const last of [false, true]) {
      const [x, z] = last ? o.b : o.a; if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      const [hx, hz] = heading(o, last), q = closest(r, x, z);
      if (q.d < 5.5 && q.s > 5 && q.s < end - 5 && q.dx * hx + q.dz * hz > 0.7 && Math.abs(q.y - o.y[last ? o.y.length - 1 : 0]) < 4 && !cuts.some(([s]) => Math.abs(s - q.s) < 5)) cuts.push([q.s, [x, z]]);
    }
    if (!cuts.length) return [r];
    cuts.sort((p, q) => p[0] - q[0]); const all: [number, [number, number]][] = [[0, r.a], ...cuts, [end, r.b]];
    return all.slice(1).map(([s, e], i) => part(r, all[i][0], s, all[i][1], e));
  });
  // Which line goes on in which.
  const cell = (x: number, z: number) => Math.round(x / 6) * 65536 + Math.round(z / 6), starts = new Map<number, Raw[]>();
  for (const r of raws) { const k = cell(...r.a), l = starts.get(k); if (l) l.push(r); else starts.set(k, [r]); }
  const outs = new Map<Raw, Raw[]>(), ins = new Map<Raw, Raw[]>(raws.map((r) => [r, []]));
  for (const r of raws) {
    const [x, z] = r.b, [hx, hz] = heading(r, true), y = r.y[r.y.length - 1], on: Raw[] = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of starts.get(cell(x + i * 6, z + j * 6)) ?? []) {
      const [ox, oz] = heading(o, false); if (o === r || (o.road === r.road && o.dir !== r.dir)) continue;
      // Where a bridge begins, the road before it may still have the height of the land as it was. Then only those go together that go straight on.
      const away = Math.hypot(o.a[0] - x, o.a[1] - z), dot = ox * hx + oz * hz;
      if (away < 4 && dot > 0.5 && Math.abs(o.y[0] - y) < (away < 1 && dot > 0.95 ? 7 : 3.2)) { on.push(o); ins.get(o)!.push(r); }
    }
    outs.set(r, on);
  }
  // It is their lanes that have to meet. The middle of all that is paved jumps where a shoulder ends.
  const edge = (r: Raw, end: boolean) => { const i = end ? r.x.length - 1 : 0, [dx, dz] = heading(r, end); return [r.x[i] - dz * r.first[i], r.z[i] + dx * r.first[i]]; };
  const goesOn = (r: Raw): Raw | null => { const [o, more] = outs.get(r)!; if (!o || more || ins.get(o)!.length > 1 || o.n !== r.n) return null; const [x, z] = edge(r, true), [u, v] = edge(o, false); return Math.hypot(x - u, z - v) < 0.8 ? o : null; };
  const after = new Set(raws.map(goesOn)), first = new Map<Raw, Piece>(), last = new Map<Raw, Piece>(), pieces: Piece[] = [];
  const string = (r: Raw) => { const all = [r]; for (let o = goesOn(r); o && o !== r && !first.has(o); o = goesOn(o)) all.push(o); const p = sample(all); pieces.push(p); for (const o of all) first.set(o, p); last.set(all[all.length - 1], p); };
  for (const r of raws) if (!after.has(r)) string(r);
  for (const r of raws) if (!first.has(r)) string(r); // a ring
  // Everything that meets in one place is wired together.
  const done = new Set<Piece>(), places: [Piece[], Piece[]][] = [];
  for (const [r, p] of last) {
    if (done.has(p)) continue;
    const to = new Set(outs.get(r)!), from = new Set<Raw>([r]);
    for (let go = 0; go < 2; go++) { for (const o of to) for (const i of ins.get(o)!) from.add(i); for (const i of from) for (const o of outs.get(i)!) to.add(o); }
    const A = [...new Set([...from].map((i) => last.get(i)).filter((q): q is Piece => !!q))], B = [...new Set([...to].map((o) => first.get(o)!))];
    for (const q of A) done.add(q); if (B.length) { wire(A, B); places.push([A, B]); }
  }
  for (const [A, B] of places) { overlap(A, false); overlap(B, true); }
  // Where a ramp crosses another road at the same height, or lies on one that runs against it, the map does not know who goes above. There the ramp stays empty. A ramp that leads there ends before it, as if a street began; if it is too short for that, it stays empty too.
  const crosses = (p: Piece, q: Piece, from: number, to: number) => p.x.some((x, i) => {
    const o = p.off((p.n - 1) / 2, i * p.step), { d, i: k } = nextTo(q, x - p.dz[i] * o, p.z[i] + p.dx[i] * o), dot = q.dx[k] * p.dx[i] + q.dz[k] * p.dz[i], up = q.y[k] - p.y[i]; return up > from && up < to && (dot < -0.8 ? d < 2.4 : dot < 0.93 && d < (q.n * q.wide) / 2 + 2);
  });
  for (const p of pieces) if (p.n < 3) {
    const by = pieces.filter((q) => q !== p && !p.next.some((l) => l.to === q) && !p.prev.some((l) => l.from === q) && meet(p, q, 16));
    p.shut = p.n < 2 && p.len < 420 && by.some((q) => (q.n > 1 || q.len > p.len) && crosses(p, q, -2.4, 2.4)); p.low = by.some((q) => crosses(p, q, 1.5, 4.6));
  }
  for (let go = 0; go < 4; go++) for (const p of pieces) if (p.next.length) { if (!p.shut && p.next.every((l) => l.to.shut)) { if (p.n < 2 && p.len > 120) { for (const l of p.next) l.to.prev = l.to.prev.filter((k) => k !== l); p.next = []; } else p.shut = true; } p.low ||= p.next.length > 0 && p.next.every((l) => l.to.low); }
  // One lane ends in town even if the map misses the street. A wide ramp
  // can fan out at the lights, but needs a shared end at street level.
  for (const p of pieces) {
    p.starts = p.n < 2 && !p.prev.length; p.stops = p.n < 2 && !p.next.length;
    if (p.n < 2 || p.mph >= 45) continue;
    for (const k of [0, p.x.length - 1]) {
      if ((k ? p.next : p.prev).length) continue;
      const x = p.x[k], y = p.y[k], z = p.z[k];
      const town = streets.some(({ pts: a, rank }) => {
        const end = (i: number) => Math.abs(a[i] - x) < 5 && Math.abs(a[i + 1] - y) < 3 && Math.hypot(a[i] - x, a[i + 2] - z) < 5;
        if (p.n > 2) return rank >= 2 && (end(0) || end(a.length - 3));
        for (let i = 3; i < a.length; i += 3) {
          const u = x - a[i - 3], v = z - a[i - 1]; if (Math.abs(u) + Math.abs(v) > 300) continue;
          const dx = a[i] - a[i - 3], dz = a[i + 2] - a[i - 1], t = clamp((u * dx + v * dz) / (dx * dx + dz * dz || 1), 0, 1);
          if (Math.hypot(u - dx * t, v - dz * t) < 22 && Math.abs(a[i - 2] + (a[i + 1] - a[i - 2]) * t - y) < 3) return true;
        }
        return false;
      });
      if (k) p.stops = town; else p.starts = town;
    }
  }
  // Town traffic takes cars, but has no matching freeway lorries or coaches.
  for (const p of pieces) { p.ends = Array(p.n).fill(Infinity); p.tall = Array(p.n).fill(p.stops ? p.len : Infinity); }
  for (let go = 0; go < 8; go++) for (const p of pieces) if (p.next.length) for (let i = 0; i < p.n; i++) for (const k of ['ends', 'tall'] as const)
    p[k][i] = p.len + Math.max(0, ...p.next.map(({ to, map }) => (map[i] < 0 || to.shut || (k === 'tall' && to.low) ? 0 : to[k][map[i]])));
  return pieces;
}
/** The step of a piece that is closest to a place, and how far the place is from the middle of the road there. */
const nextTo = (q: Piece, x: number, z: number) => { let d = 16, i = 0; for (let k = 0; k < q.x.length; k++) { const e = Math.hypot(q.x[k] - x, q.z[k] - z); if (e < d) { d = e; i = k; } } return { d: d < 16 ? Math.abs((z - q.z[i]) * q.dx[i] - (x - q.x[i]) * q.dz[i] - q.off((q.n - 1) / 2, i * q.step)) : Infinity, i }; };
/** One lane, followed away from a fork or merge: the pieces, the lane in each, and how far away each begins. */
type Strand = { p: Piece; l: number; d: number }[];
const WAYS = 24;
/** Finds the lanes that lie on top of each other close to a place where several pieces end, or where they begin (out). */
function overlap(all: Piece[], out: boolean) {
  if (all.length < 2) return;
  // No way comes through the same piece twice, and there are only so many: between tiny pieces in a big junction they would never end.
  const strands = (p: Piece, l: number): Strand[] => {
    const ways: Strand[] = [];
    const go = (p: Piece, l: number, d: number, before: Strand) => {
      if (ways.length >= WAYS) return;
      const way = [...before, { p, l, d }], end = d + p.len;
      const on: [Piece, number][] = end > 240 ? [] : out ? p.next.filter((k) => k.map[l] >= 0).map((k) => [k.to, k.map[l]]) : p.prev.flatMap((k) => k.map.flatMap((m, i): [Piece, number][] => (m === l ? [[k.from, i]] : [])));
      const fresh = on.filter(([q]) => !way.some((w) => w.p === q));
      if (fresh.length) for (const [q, k] of fresh) go(q, k, end, way); else ways.push(way);
    };
    go(p, l, 0, []);
    return ways;
  };
  const at = (s: Strand, t: number, to: Spot) => { let i = 0; while (i < s.length - 1 && t > s[i + 1].d) i++; const { p, l, d } = s[i], e = out ? t - d : p.len - t + d; return p.at(e, p.off(l, e), to); }, long = (s: Strand) => s[s.length - 1].d + s[s.length - 1].p.len;
  const note = (a: Strand, b: Strand, upto: number) => { for (const x of a) if (x.d < upto + 60) for (const y of b) if (y.d < upto + 170 && y.p !== x.p) { const l = (out ? x.p.forks : x.p.merges)[x.l], old = l.find((t) => t.p === y.p && t.l === y.l && t.mine === x.d && t.his === y.d); if (old) old.upto = Math.max(old.upto, upto); else l.push({ p: y.p, l: y.l, upto, mine: x.d, his: y.d }); } };
  all.forEach((p, n) => { for (const q of all.slice(n + 1)) for (let i = 0; i < p.n; i++) for (let j = 0; j < q.n; j++) {
    // Whether both come from the same lane, or go to the same one.
    const one = out ? p.prev.some((k) => q.prev.some((h) => h.from === k.from && k.map.some((m, f) => m === i && h.map[f] === j))) : p.next.some((k) => k.map[i] >= 0 && q.next.some((h) => h.to === k.to && h.map[j] === k.map[i]));
    for (const a of strands(p, i)) for (const b of strands(q, j)) {
      // They may lie beside each other first and only then on each other.
      const end = Math.min(long(a), long(b), 320); let far = 0; for (let s = 0; s <= end && (s < 100 || s - far < 18); s += 6) { at(a, s, Q); at(b, s, W); if (Math.abs((W.x - Q.x) * Q.dz - (W.z - Q.z) * Q.dx) < TIGHT && Math.abs(W.y - Q.y) < 4) far = s; }
      // A lane that ends does so before it lies on another one.
      const dies = out ? null : p.into[i] >= 0 ? p : q.into[j] >= 0 ? q : null; if (dies) { if (far > 6) dies.finish(dies === p ? i : j, Math.min(far + 14, dies.len / 2)); continue; }
      if (far > 6 || one) { const upto = Math.min(end, Math.max(12, far + 8)); note(a, b, upto); note(b, a, upto); }
    }
  } });
}

/** Turns a string of lines into a piece with even steps and round corners. */
function sample(all: Raw[]): Piece {
  const x: number[] = [], y: number[] = [], z: number[] = [], f: number[] = [], r = all[0], e = all[all.length - 1];
  for (const o of all) for (let i = x.length ? 1 : 0; i < o.x.length; i++) { x.push(o.x[i]); y.push(o.y[i]); z.push(o.z[i]); f.push(o.first[i]); }
  const s = measure(x, z), len = s[s.length - 1], m = Math.max(1, Math.round(len / STEP)), known = all.filter((o) => o.mph);
  const p = new Piece(r.n, r.wide, r.kinds, known.length ? known.reduce((a, o) => a + o.mph, 0) / known.length : 0, all.map((o) => o.road)); p.len = len; p.step = len / m;
  let i = 1; const seek = (t: number) => { while (i < s.length - 1 && s[i] < t) i++; while (i > 1 && s[i - 1] > t) i--; return (t - s[i - 1]) / (s[i] - s[i - 1] || 1); };
  for (let k = 0; k <= m; k++) {
    const t = k * p.step, w = Math.min(12, t, len - t); let X = 0, Y = 0, Z = 0, F = 0;
    for (const g of [-1, -0.5, 0, 0.5, 1]) { const u = seek(t + g * w); X += x[i - 1] + (x[i] - x[i - 1]) * u; Y += y[i - 1] + (y[i] - y[i - 1]) * u; Z += z[i - 1] + (z[i] - z[i - 1]) * u; F += f[i - 1] + (f[i] - f[i - 1]) * u; }
    p.x.push(X / 5); p.y.push(Y / 5); p.z.push(Z / 5); p.first.push(F / 5); p.high.push(NaN);
  }
  const a = heading(r, false), b = heading(e, true);
  for (let k = 0; k <= m; k++) {
    let dx = p.x[Math.min(m, k + 1)] - p.x[Math.max(0, k - 1)], dz = p.z[Math.min(m, k + 1)] - p.z[Math.max(0, k - 1)]; if (!k) [dx, dz] = a; if (k === m) [dx, dz] = b;
    const l = Math.hypot(dx, dz) || 1; p.dx.push(dx / l); p.dz.push(dz / l);
  }
  for (let k = 0; k <= m; k++) {
    const u = Math.max(0, k - 3), v = Math.min(m, k + 3), turn = Math.abs(Math.atan2(p.dx[u] * p.dz[v] - p.dz[u] * p.dx[v], p.dx[u] * p.dx[v] + p.dz[u] * p.dz[v]));
    p.bend.push(clamp(Math.sqrt(3 / Math.max(1e-3, turn / Math.max(30, (v - u) * p.step))), 7, 40));
  }
  return p;
}

/** How far to the right of a line a place is. The line goes straight on beyond its ends. */
function beside(p: Piece, x: number, z: number): number {
  let best = Infinity, side = 0; const m = p.x.length - 1;
  for (let i = 0; i < m; i++) {
    const dx = p.x[i + 1] - p.x[i], dz = p.z[i + 1] - p.z[i], l = Math.hypot(dx, dz) || 1, t = clamp(((x - p.x[i]) * dx + (z - p.z[i]) * dz) / (l * l), i ? 0 : -1e3, i < m - 1 ? 1 : 1e3), d = Math.hypot(p.x[i] + dx * t - x, p.z[i] + dz * t - z);
    if (d < best) { best = d; side = ((z - p.z[i]) * dx - (x - p.x[i]) * dz) / l; }
  }
  return side;
}
/** Says for every lane at a fork or merge where it goes on. */
function wire(ins: Piece[], outs: Piece[]) {
  let best = -Infinity, A = ins[0], B = outs[0];
  for (const i of ins) for (const o of outs) { const k = i.x.length - 1, v = Math.min(i.n, o.n) + (i.n + o.n) * 0.1 + 6 * (i.dx[k] * o.dx[0] + i.dz[k] * o.dz[0]); if (v > best) { best = v; A = i; B = o; } }
  // On which side of the main road the others leave and join: the outermost first.
  const apart = (p: Piece, main: Piece, out: boolean) => { p.at(out ? Math.min(90, p.len) : Math.max(0, p.len - 90), 0, Q); return beside(main, Q.x, Q.z); };
  const off = outs.filter((o) => o !== B).map((p) => ({ p, d: apart(p, B, true) })), on = ins.filter((i) => i !== A).map((p) => ({ p, d: apart(p, A, false) }));
  for (const l of [off, on]) l.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const many = (l: { p: Piece; d: number }[], right: boolean) => l.reduce((a, o) => a + (o.d > 0 === right ? o.p.n : 0), 0), lost = Math.max(0, A.n - B.n), more = Math.max(0, B.n - A.n);
  // Lanes that end at the fork leave with those who leave. The others that end or begin do it on the right, but a carpool lane begins on the left.
  const lostLeft = Math.min(lost, many(off, false), /^l*/.exec(A.kinds)![0].length || (many(off, true) ? 0 : lost)), moreRight = Math.min(more, many(on, true)), moreLeft = Math.min(more - moreRight, many(on, false)) || (moreRight || B.kinds[0] !== 'p' || A.kinds[0] === 'p' ? 0 : more);
  // As the road is painted, if that says something else than the count.
  const fit = (from: Piece, to: Piece, by: number) => {
    from.at(from.len, from.off(0, from.len), Q); to.at(0, to.off(0, 0), W); const e = ((W.z - Q.z) * Q.dx - (W.x - Q.x) * Q.dz) / from.wide, b = -Math.round(e);
    return Math.abs(e + by) < 0.65 || b <= -from.n || b >= to.n ? by : b;
  };
  const join = (from: Piece, to: Piece, count: number) => { const by = fit(from, to, count), l: Link = { from, to, map: Array.from({ length: from.n }, (_, i) => (i + by >= 0 && i + by < to.n ? i + by : -1)) }; from.next.push(l); to.prev.push(l); };
  join(A, B, moreLeft - lostLeft);
  let l = 0, r = A.n; for (const { p, d } of off) if (d > 0) { join(A, p, p.n - r); r -= Math.min(p.n, r - 1); } else { join(A, p, -l); l += Math.min(p.n, A.n - 1 - l); }
  // Nobody leaves across a lane that goes straight on.
  const main = A.next.find((k) => k.to === B)!; for (const { p, d } of off) { const { map } = A.next.find((k) => k.to === p)!; map.forEach((m, i) => { if (m >= 0 && main.map.some((s, j) => s >= 0 && (d > 0 ? j > i : j < i))) map[i] = -1; }); }
  l = 0; r = B.n; for (const { p, d } of on) if (d > 0) { join(p, B, Math.max(0, r - p.n)); r -= Math.min(p.n, r - 1); } else { join(p, B, l); l += Math.min(p.n, B.n - 1 - l); }
  // A lane that goes nowhere ends: one after the other they squeeze into the lane beside it.
  for (const p of ins) for (let i = 0; i < p.n; i++) if (p.next.length && p.next.every((k) => k.map[i] < 0)) {
    let j = -1; const { map } = p.next[0]; map.forEach((m, k) => { if (m >= 0 && p.into[k] < 0 && (j < 0 || Math.abs(k - i) < Math.abs(j - i))) j = k; }); if (j < 0) continue;
    p.into[i] = j; map[i] = map[j]; p.merges[i].push({ p, l: j, upto: 10, mine: 0, his: 0 }); p.merges[j].push({ p, l: i, upto: 10, mine: 0, his: 0 });
  }
}
