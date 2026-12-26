import type { VectorTile } from '@mapbox/vector-tile';
import { clamp, mix, smooth } from '../shared/geo';
import type { Laid } from '../shared/types';
import type { Ground } from './geom';
import { type Highway, type Lanes, lanesAt, type Stretch } from './lanes';
import type { Line } from './streets';
import { clipLine, EXT, lengths, Pieces, type Way, waysOf } from './ways';

// The body of a freeway. The map has a thin line for each carriageway. Here it gets its lanes and shoulders: lanes that begin and end little by little,
// ramps that part from the outer lane instead of from the middle of the road, and carriageways that share the room between them.
// All of it is worked out on the roads as a whole, across the edges of the squares, so that two neighbours come to the same answer.

/** What lies side by side on one piece of a freeway. The lists have one number for each of its points, in metres to the right of its middle line. */
export interface Lay {
  n: number; wide: number; kinds: string; /** So many lanes on the left run against the line. */ back: number; mph: number; concrete: boolean; ramp: boolean;
  /** Where the leftmost lane begins, and from where to where there are lanes: less than all of them where one is just beginning or ending. */ first: number[]; a: number[]; b: number[];
  /** Half the width of all that is paved. */ half: number[]; /** The way to the right. */ nx: number[]; nz: number[];
  /** Lines at the edges of the lanes that are not the usual ones: the side, from where to where, and what is there instead. */ edges: Edge[];
  /** Barriers between two carriageways: the side, from where to where. The other carriageway has none of its own. */ bars: [number, number, number][];
  /** Where nothing has to keep a car on the road, because another road or a barrier is there. */ shut: [number, number, number][];
  /** The paved wedge between a road and its ramp: how far along, the side, and how wide it is. */ gore: [number, number, number][];
  /** How far along the whole road it begins. */ from: number; /** Both ends as the map has them. */ ends: number[];
}
/** 0 no line, 1 white, 2 dotted. */
type Edge = [side: number, from: number, till: number, kind: number];

/** A value along a road: metres, value, metres, value. */
type Track = number[];
function at(t: Track, s: number): number {
  const n = t.length;
  if (!n) return 0;
  if (s <= t[0]) return t[1];
  for (let i = 2; i < n; i += 2) if (s <= t[i]) return mix(t[i - 1], t[i + 1], (s - t[i - 2]) / (t[i] - t[i - 2] || 1));
  return t[n - 1];
}
/** Leaves out what lies on the way between its neighbours anyway. */
function plainer(t: Track, by: number): Track {
  const out = t.slice(0, 2);
  for (let i = 2, from = 0; i + 2 < t.length; i += 2) {
    const line = [t[from], t[from + 1], t[i + 2], t[i + 3]];
    let far = false;
    for (let j = from + 2; j <= i && !far; j += 2) far = Math.abs(at(line, t[j]) - t[j + 1]) > by;
    if (far) { out.push(t[i], t[i + 1]); from = i; }
  }
  return t.length > 2 ? [...out, ...t.slice(-2)] : out;
}

/** A stretch of a road with the same lanes. c: how far the middle of the lanes lies to the right of the map's line; tl, tr: how much of the outer lanes is not there yet or no more. */
interface Run extends Lanes { ramp: boolean; rank: number; one: boolean; c: Track; tl: Track; tr: Track }
/** One road ends or begins on another one. */
interface Join { path: Path; /** 0 where it begins, 1 where it ends. */ end: number; /** -1 if the map has the other one the other way round, which only happens with lanes that change direction. */ turn: number; host: Path; at: number; side: number; /** How long the two lie beside each other. */ long: number; /** Metres along the ramp, and the same place on the other road. */ along: Track }
/** The road of the map from one fork to where it ends, through all its pieces. */
class Path {
  p: number[] = []; s: number[] = []; runs: Run[] = []; joins: Join[] = [];
  /** The usual shoulders of its pieces. */ base: { till: number; l: number; r: number; high: boolean; layer: number }[] = [];
  /** How far it is moved from where the map has it. */ mx: Track = []; mz: Track = [];
  /** Shoulders, and what the wedge at a ramp adds to them. */ side: [Track, Track] = [[], []]; more: [Track, Track] = [[], []]; /** What of its lanes still lies on those of the road that it leaves. */ less: [Track, Track] = [[], []];
  edges: Edge[] = []; bars: [number, number, number][] = []; shut: [number, number, number][] = []; gore: [number, number, number][] = [];
  /** How high its decks lie. */ y: Track[] = []; /** How many of its ends lie on other roads. */ tied = 0;
  get len() { return this.s[this.s.length - 1]; }
  run(s: number): Run { return this.runs.find((r) => s < r.till) ?? this.runs[this.runs.length - 1]; }
  on(s: number) { return this.base.find((b) => s < b.till) ?? this.base[this.base.length - 1]; }
  /** A point of the map's line, or beyond its ends. */
  raw(s: number) {
    let i = 1;
    while (i < this.s.length - 1 && this.s[i] < s) i++;
    const o = i * 2 - 2, l = this.s[i] - this.s[i - 1] || 1, dx = (this.p[o + 2] - this.p[o]) / l, dz = (this.p[o + 3] - this.p[o + 1]) / l, t = s - this.s[i - 1];
    return { x: this.p[o] + dx * t, z: this.p[o + 1] + dz * t, dx, dz };
  }
  /** Where it really runs, and which way. */
  place(s: number) {
    const q = (v: number) => { const r = this.raw(v); return { x: r.x + at(this.mx, v), z: r.z + at(this.mz, v) }; }, m = q(s), a = q(s - 0.8), b = q(s + 0.8), l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { ...m, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l };
  }
  /** The place on the map's line that is closest to a point, not farther than reach from where one expects it, and how far to the right of it the point is. */
  onto(x: number, z: number, hint = 0, reach = Infinity) {
    let best = Infinity, s = 0, off = 0;
    for (let i = 1; i < this.s.length; i++) {
      if (this.s[i] < hint - reach || this.s[i - 1] > hint + reach) continue;
      const o = i * 2 - 2, l = this.s[i] - this.s[i - 1] || 1, dx = (this.p[o + 2] - this.p[o]) / l, dz = (this.p[o + 3] - this.p[o + 1]) / l, u = x - this.p[o], v = z - this.p[o + 1], t = clamp(u * dx + v * dz, 0, l), d = Math.hypot(u - dx * t, v - dz * t);
      if (d < best) { best = d; s = this.s[i - 1] + t; off = v * dx - u * dz; }
    }
    return { s, off, d: best };
  }
  /** How far the lanes reach to one side of the line. */
  lanes(s: number, side: number, r = this.run(s)) { return side * at(r.c, s) + (r.n * r.wide) / 2 - at(side > 0 ? r.tr : r.tl, s); }
}

/** The map has corners where a road bends, and rounds each point to almost half a metre. On a wide road with many lines that shows, so it becomes a smooth curve that stays close to those points. */
function smoothed(path: Path): Path {
  const n = Math.max(1, Math.round(path.len / 6)), raw = Array.from({ length: n + 1 }, (_, i) => path.raw((path.len * i) / n)), x = raw.map((q) => q.x), z = raw.map((q) => q.z), keep = [0];
  for (let go = 0; go < 6; go++) for (const v of [x, z]) { const was = v.slice(); for (let i = 1; i < n; i++) v[i] = (was[i - 1] + 2 * was[i] + was[i + 1]) / 4; }
  for (let i = 1; i < n; i++) { const a = x[i] - raw[i].x, b = z[i] - raw[i].z, w = Math.min(1, 0.7 / (Math.hypot(a, b) || 1)); x[i] = raw[i].x + a * w; z[i] = raw[i].z + b * w; }
  // As few points as will do.
  for (let i = 1; i < n; i++) {
    const a = keep[keep.length - 1], dx = x[i + 1] - x[a], dz = z[i + 1] - z[a], l = Math.hypot(dx, dz) || 1;
    for (let k = a + 1; k <= i; k++) if (Math.abs((x[k] - x[a]) * dz - (z[k] - z[a]) * dx) / l > 0.05) { keep.push(i); break; }
  }
  if (n) keep.push(n);
  const old = path.p, marks = [...path.runs, ...path.base].map((r) => ({ r, q: path.raw(r.till), s: r.till / path.len }));
  path.p = keep.flatMap((i) => [x[i], z[i]]); path.s = lengths(path.p);
  if (path.len < 1) { path.p = old; path.s = lengths(old); return path; }
  for (const { r, q, s } of marks) r.till = path.onto(q.x, q.z, s * path.len, 30).s;
  path.runs.forEach((r, i) => { r.from = path.runs[i - 1]?.till ?? 0; });
  path.runs[path.runs.length - 1].till = path.base[path.base.length - 1].till = path.len;
  return path;
}

/** The same for whoever rides or drives there: values for points on the line p, which is what lay belongs to, counted from x0, z0. */
export function laid(p: number[], lay: Lay, pts: Float32Array, x0: number, z0: number): Laid {
  const n = pts.length / 3, first = new Float32Array(n), half = new Float32Array(n), last = p.length - 2;
  for (let k = 0, from = 2; k < n; k++) {
    let best = Infinity, x = pts[k * 3] - x0, z = pts[k * 3 + 2] - z0;
    for (let i = from; i <= last && best > 1e-4; i += 2) {
      const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], t = clamp(((x - p[i - 2]) * dx + (z - p[i - 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(p[i - 2] + dx * t - x, p[i - 1] + dz * t - z), j = i / 2;
      if (d < best) { best = d; from = i; first[k] = mix(lay.first[j - 1], lay.first[j], t); half[k] = mix(lay.half[j - 1], lay.half[j], t); }
    }
  }
  // Where the square ends, the road goes on in the next one from the same point.
  const end = (k: number, i: number, e: number) => (Math.hypot(pts[k] - x0 - p[i], pts[k + 2] - z0 - p[i + 1]) < 0.1 ? [lay.ends[e] + x0, lay.ends[e + 1] + z0] : [pts[k], pts[k + 2]]);
  return { n: lay.n, wide: lay.wide, kinds: lay.kinds, back: lay.back, mph: lay.mph, first, half, ends: [...end(0, 0, 0), ...end(pts.length - 3, last, 2)] };
}

/** Metres: how long a road takes to move over by a metre, how long to shift and to narrow by a lane, how wide two carriageways may be apart to share all that lies between them, and how wide to share a barrier. */
const EASE = 18, SHIFT = 60, SHARE = 9.6, WALL = 15, ROOM = 260, SAME = 2.4;

export class Highways {
  private paths: Path[] = []; private near: Pieces;
  /** Whether nothing stands in the way of a shoulder at a point of the square. */ free: (x: number, z: number) => boolean = () => true;
  /** area: the nine squares around this one, row by row. roads: what is known about the lanes. */
  constructor(area: (VectorTile | null)[], private tx: number, private ty: number, private k: number, private size: number, roads: Highway[] | null) {
    this.join(this.pieces(area), roads);
    this.near = new Pieces(this.paths, 30, 48);
    for (const p of this.paths) this.fewer(p);
    for (const p of this.paths) for (const end of [0, 1]) this.meet(p, end);
    for (const p of this.paths) this.ease(p);
    for (const j of this.joins()) this.part(j);
    for (const p of this.paths) this.shoulders(p);
    for (const p of this.paths) this.share(p);
  }

  /** Those on the large roads first: a ramp follows where they go, and what leaves the ramp follows the ramp. */
  private joins() { return this.paths.flatMap((p) => p.joins).sort((a, b) => +a.host.run(a.at).ramp - +b.host.run(b.at).ramp); }
  /** All freeways near this square, each in the square of the map that it lies in, in metres from the corner of ours. */
  private pieces(area: (VectorTile | null)[]): Stretch[] {
    const out: Stretch[] = [], { tx, ty, k } = this, pad = ROOM / k;
    area.forEach((tile, q) => {
      if (!tile) return;
      const i = (q % 3) - 1, j = Math.floor(q / 3) - 1, X = i * EXT, Z = j * EXT;
      for (const high of [false, true]) for (const w of waysOf(tile, tx + i, ty + j, high, 0, true)) {
        const p = w.p.map((v, n) => v + (high ? (n % 2 ? -ty : -tx) * EXT : n % 2 ? Z : X));
        for (const part of clipLine(p, Math.max(X, -pad), Math.max(Z, -pad), Math.min(X + EXT, EXT + pad), Math.min(Z + EXT, EXT + pad))) {
          const m = part.map((v) => v * k), n = m.length, dx = m[n - 2] - m[0], dz = m[n - 1] - m[1];
          // Those with traffic both ways all point north, or else east, so that their pieces fit together.
          if (!w.oneway && (dz > 0 || (!dz && dx < 0))) for (let a = 0, b = n - 2; a < b; a += 2, b -= 2) { [m[a], m[b]] = [m[b], m[a]]; [m[a + 1], m[b + 1]] = [m[b + 1], m[a + 1]]; }
          out.push({ p: m, rank: w.rank, ramp: !!w.ramp, oneway: w.oneway, bridge: high, layer: w.layer });
        }
      }
    });
    // The map has some pieces twice, as a road and as a bridge or as two bridges. One is enough: the bridge, or the longer one.
    const grid = new Pieces(out, 2, 48), long = out.map((w) => lengths(w.p).at(-1)!);
    const lies = (x: number, z: number, i: number) => {
      const c = grid.at(x, z), a = out[i], own = new Set<number>();
      for (let n = 0; n < c.length; n += 2) {
        const j = c[n], b = out[j], o = c[n + 1], dx = b.p[o + 2] - b.p[o], dz = b.p[o + 3] - b.p[o + 1], t = clamp(((x - b.p[o]) * dx + (z - b.p[o + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        if (j !== i && a.rank === b.rank && a.ramp === b.ramp && a.oneway === b.oneway && (a.bridge === b.bridge ? long[j] > long[i] + 0.1 || (long[j] > long[i] - 0.1 && j < i) : b.bridge) && Math.hypot(b.p[o] + dx * t - x, b.p[o + 1] + dz * t - z) < 0.7) own.add(j);
      }
      return own;
    };
    return out.filter(({ p }, i) => {
      let on = lies(p[0], p[1], i);
      for (let k = 2; k < p.length && on.size; k += 2) for (const t of [0.5, 1]) { const next = lies(mix(p[k - 2], p[k], t), mix(p[k - 1], p[k + 1], t), i); on = new Set([...on].filter((j) => next.has(j))); }
      return !on.size;
    });
  }

  /** Puts the pieces of each road one behind the other. Where three meet, those go together that look most alike, and the third begins or ends there. */
  private join(pieces: Stretch[], roads: Highway[] | null) {
    const long = pieces.map((w) => lengths(w.p)), len = long.map((s) => s[s.length - 1]);
    const facts = pieces.map((w, i) => { const out: Lanes[] = []; for (let s = 0; s < len[i] - 0.05; s = Math.max(s + 0.1, out[out.length - 1].till)) out.push(lanesAt(roads, w, s + 0.05)); return out; });
    const one = pieces.map((w, i) => !!w.oneway || facts[i][0]?.flips), grid = new Pieces(pieces, 3, 48);
    const end = (i: number, last: boolean) => { const { p } = pieces[i], n = p.length, a = last ? n - 2 : 0; let b = a; do b += last ? -2 : 2; while (b > 0 && b < n - 2 && Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1]) < 8); const l = (Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1]) || 1) * (last ? -1 : 1); return { i, x: p[a], z: p[a + 1], dx: (p[b] - p[a]) / l, dz: (p[b + 1] - p[a + 1]) / l }; };
    /** Whether a large road runs through a point. */
    const through = (x: number, z: number) => { const c = grid.at(x, z); for (let n = 0; n < c.length; n += 2) { const { p, ramp } = pieces[c[n]], a = c[n + 1], dx = p[a + 2] - p[a], dz = p[a + 3] - p[a + 1], t = clamp(((x - p[a]) * dx + (z - p[a + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (!ramp && Math.hypot(p[a] + dx * t - x, p[a + 1] + dz * t - z) < 2) return true; } return false; };
    const heads = pieces.map((_, i) => end(i, false)), pairs: [number, number, number][] = [];
    pieces.forEach((w, i) => {
      if (!facts[i].length) return;
      const a = end(i, true);
      for (const b of heads) {
        const v = pieces[b.i], dot = a.dx * b.dx + a.dz * b.dz;
        if (b.i === i || !facts[b.i].length || dot < 0.7 || Math.hypot(a.x - b.x, a.z - b.z) > SAME || one[i] !== one[b.i] || (w.ramp && v.ramp && through(a.x, a.z))) continue;
        pairs.push([dot + +(w.ramp === v.ramp) + 0.3 * +(w.rank === v.rank) + 0.05 * Math.min(facts[i][facts[i].length - 1].n, facts[b.i][0].n), i, b.i]);
      }
    });
    const next: number[] = [], prev: number[] = [];
    for (const [, a, b] of pairs.sort((p, q) => q[0] - p[0])) if (next[a] === undefined && prev[b] === undefined) { next[a] = b; prev[b] = a; }
    const seen = new Set<number>();
    for (const start of [...pieces.keys()].sort((a, b) => +(prev[a] !== undefined) - +(prev[b] !== undefined))) {
      if (seen.has(start) || !facts[start].length) continue;
      const path = new Path();
      for (let i: number | undefined = start; i !== undefined && !seen.has(i); i = next[i]) {
        seen.add(i);
        const { p, rank, ramp, layer = 0, bridge } = pieces[i];
        path.p.push(...(path.p.length ? p.slice(2) : p));
        path.s = lengths(path.p);
        const off = path.len - len[i];
        for (const f of facts[i]) {
          const till = Math.max(0.1, off + f.till), was = path.runs[path.runs.length - 1], b = path.base[path.base.length - 1];
          if (b && b.l === f.left && b.r === f.right && b.high === bridge && b.layer === layer) b.till = till; else path.base.push({ till, l: f.left, r: f.right, high: bridge, layer });
          if (was && was.n === f.n && was.kinds === f.kinds && was.back === f.back && was.ramp === ramp && was.rank === rank && Math.abs(was.wide - f.wide) < 0.05 && was.concrete === f.concrete) was.till = till;
          else path.runs.push({ ...f, from: was?.till ?? 0, till, ramp, rank, one: one[i], c: [], tl: [], tr: [] });
        }
      }
      // Two metres of another road are a slip of the map.
      for (let i = 0; i < path.runs.length && path.runs.length > 1; i++) { const r = path.runs[i], a = path.runs[i - 1], b = path.runs[i + 1]; if (r.till - r.from > 24 || (r.n === a?.n && r.n === b?.n)) continue; if (a) a.till = r.till; else b.from = r.from; path.runs.splice(i--, 1); }
      this.paths.push(smoothed(path));
    }
  }

  /** The other roads beside a place on one: which, where on it, how far to the right, and how alike their directions are. */
  private beside(p: Path, s: number, dot = 0.96) {
    const q = p.place(s), c = this.near.at(q.x, q.z), seen = new Map<Path, number>();
    for (let n = 0; n < c.length; n += 2) { const o = this.paths[c[n]]; if (o !== p && !seen.has(o)) seen.set(o, o.s[c[n + 1] / 2]); }
    return [...seen].flatMap(([o, hint]) => {
      const t = o.onto(q.x, q.z, hint, 60), r = o.place(t.s), x = r.x - q.x, z = r.z - q.z, d = r.dx * q.dx + r.dz * q.dz;
      return Math.abs(d) < dot || Math.abs(x * q.dx + z * q.dz) > 2 ? [] : [{ o, s: t.s, off: z * q.dx - x * q.dz, dot: d }];
    });
  }
  /** Where nobody knows how many lanes there are, there are no more than fit beside the next carriageway. */
  private fewer(p: Path) {
    for (const r of p.runs) if (!r.known && !r.ramp && r.one) {
      const d = [0.3, 0.5, 0.7].map((v) => Math.min(99, ...this.beside(p, mix(r.from, r.till, v)).filter((b) => b.dot < 0 && Math.abs(b.off) > 5).map((b) => Math.abs(b.off)))).sort((a, b) => a - b)[1], n = clamp(Math.floor((d - 1.6) / r.wide), 1, r.n);
      if (n < r.n) { r.n = n; r.kinds = '.'.repeat(n); }
    }
  }
  /** Looks whether a road begins or ends on another one. */
  private meet(p: Path, end: number) {
    const s = end ? p.len : 0, q = p.raw(s), c = this.near.at(q.x, q.z), own = p.run(s), weight = (r: Run) => (r.ramp ? 0 : 10) + r.n;
    let best = SAME + 0.1, host: Path | null = null, where = 0, turn = 1;
    for (const o of new Set(c.filter((_, i) => i % 2 === 0).map((i) => this.paths[i]))) {
      if (o === p) continue;
      const t = o.onto(q.x, q.z), r = o.raw(t.s), run = o.run(t.s), mid = t.s > 3 && t.s < o.len - 3, same = r.dx * q.dx + r.dz * q.dz;
      // Opposite carriageways meet at a single map point. Their inner
      // stripes and shoulders start only once the lanes have parted.
      if (own.one && run.one && !own.ramp && !run.ramp && same < -0.5 && t.d < SAME && (end ? t.s : o.len - t.s) < SAME) {
        const span = Math.min(24, p.len / 2, o.len / 2);
        let side = 0, d = 0;
        while (d < span) {
          d = Math.min(span, d + 1);
          const a = p.raw(end ? s - d : d), b = o.raw(end ? d : o.len - d);
          const gap = (b.z - a.z) * a.dx - (b.x - a.x) * a.dz;
          side = Math.sign(gap);
          if (Math.abs(gap) > (own.n * own.wide + run.n * run.wide) / 2 + 0.2) break;
        }
        if (side) {
          const a = end ? s - d : 0, b = end ? s : d;
          p.edges.push([side, a, b, 0]); p.shut.push([side, a, b]);
        }
      }
      // Of two that only begin at the same point the larger one stays.
      if (t.d > SAME || (run.flips || own.flips ? Math.abs(same) : same) < 0.5 || !run.one || !own.one || (!mid && (weight(run) < weight(own) || (weight(run) === weight(own) && this.paths.indexOf(o) > this.paths.indexOf(p))))) continue;
      const d = t.d - (run.ramp ? 0 : 1) - (mid ? 1 : 0);
      if (d < best) { best = d; host = o; where = t.s; turn = Math.sign(same); }
    }
    if (!host) return;
    let off = 0;
    for (let t = 10; t < Math.min(130, p.len) && Math.abs(off) < 6; t += 10) { const m = p.raw(end ? p.len - t : t), o = host.onto(m.x, m.z, where, t + 40); if (Math.abs(o.off) > Math.abs(off) && o.d < 60) off = o.off; }
    p.tied++;
    host.joins.push({ path: p, end, turn, host, at: where, side: off < 0 ? -1 : 1, long: 0, along: [] });
  }

  /** Where the number of lanes changes, those on one side go straight on. The lines of the map jump there by half a lane, so both roads move over toward each other. */
  private ease(p: Path) {
    for (const [i, r] of p.runs.entries()) { const b = p.runs[i + 1], j = b && p.joins.find((j) => Math.abs(j.at - r.till) < 25); if (j && j.at > r.from + 12 && j.at < b.till - 12) r.till = b.from = j.at; }
    const edge = p.runs.map(() => [0, 0, 0, 0, 0, 0]);
    for (let i = 0; i + 1 < p.runs.length; i++) {
      const a = p.runs[i], b = p.runs[i + 1], less = a.n * a.wide - b.n * b.wide, more = less > 0 ? a : b;
      if (Math.abs(less) < 0.3) continue;
      const j = p.joins.find((j) => Math.abs(j.at - a.till) < 25), side = j ? j.side : !more.one ? 0 : /^[lm]/.test(more.kinds) && !/[rm]$/.test(more.kinds) ? -1 : 1, d = (side * less) / 4, taken = j && (j.end === 0) === (j.turn > 0) === less > 0;
      edge[i][1] = d; edge[i + 1][0] = -d;
      if (taken) continue;
      const w = less > 0 ? edge[i] : edge[i + 1], o = less > 0 ? 1 : 0;
      if (side <= 0) w[2 + o] = Math.abs(less) / (side ? 1 : 2);
      if (side >= 0) w[4 + o] = Math.abs(less) / (side ? 1 : 2);
    }
    p.runs.forEach((r, i) => {
      const long = r.till - r.from, e = Math.min(SHIFT, long / 2), t = (a: number, b: number): Track => (a || b ? [r.from, a, r.from + e, 0, ...(long > 2 * e + 1 ? [r.till - e, 0] : []), r.till, b] : []);
      const [a, b, c, d, f, g] = edge[i];
      r.c = t(a, b); r.tl = t(c, d); r.tr = t(f, g);
    });
  }

  /** The lines of the map part in the middle of the road. The ramp itself begins as its outer lane, or beside it, and stays there until its line leads farther away. */
  private part(j: Join) {
    const { path: p, end, turn, host, at: from, side } = j, dir = end ? -1 : 1, on = dir * turn, inside = -side * turn, s0 = end ? p.len : 0, own = p.run(s0 + dir * 0.1), W = (own.n * own.wide) / 2, near = host.run(from - on * 0.6), far = host.run(from + on * 0.6);
    const beyond = host.lanes(from, side, far) + W, begin = Math.min(beyond, host.lanes(from, side, near) - W), long = clamp((beyond - begin) * EASE, 1, 70), cap = Math.min(ROOM - 20, p.len * (p.tied > 1 ? 0.5 : 0.9));
    const X: Track[] = [], Z: Track[] = [], more: Track[] = [], less: Track[] = [], along: Track[] = [], wedge: [number, number, number][] = [];
    let split = -1, open = -1, hint = from, t = 0;
    const base = end ? p.on(p.len) : p.on(0), inner = inside < 0 ? base.l : base.r;
    for (; t < cap; t += 8) {
      const s = s0 + dir * t, q = p.raw(s), o = host.onto(q.x, q.z, hint, 40), h = host.raw(o.s), past = t > 4 && (o.s < 0.2 || o.s > host.len - 0.2), u = side * ((q.z - h.z) * h.dx - (q.x - h.x) * h.dz);
      if (past || (h.dx * q.dx + h.dz * q.dz) * turn < 0.5) break;
      hint = o.s;
      const lane = host.lanes(o.s, side, (o.s - from) * on <= 0.6 ? far : undefined), e = lane + W - (beyond - begin) * (1 - Math.min(1, t / long)), v = (u + e + Math.sqrt((u - e) ** 2 + 0.5)) / 2, d = (v - u) * (1 - smooth(cap * 0.7, cap, t)), gap = u + d - W - lane;
      if (d < 0.05 && gap > 6) break;
      // Whatever the other road has been moved by goes for this one too, as long as they are close.
      const w = 1 - smooth(4, 14, gap);
      X.push([s, -h.dz * side * d + w * at(host.mx, o.s)]); Z.push([s, h.dx * side * d + w * at(host.mz, o.s)]); along.push([s, o.s]);
      if (split < 0) less.push([s, clamp(-gap, 0, 2 * W)]);
      if (split < 0 && gap > 0.35) split = t;
      const wide = gap - (side > 0 ? host.on(o.s).r : host.on(o.s).l) + 0.1;
      if (open < 0) { more.push([s, clamp(wide - inner, 0, 4)]); if (wide - inner > 4) open = t; }
      if (gap > 0.8 && gap < 6.5 && open < 0) wedge.push([s, inside, gap]);
    }
    const put = (list: Track[], z = true): Track => { const l = list.length ? [...list, ...(z ? [[s0 + dir * t, 0]] : [])] : []; return (end ? l.reverse() : l).flat(); };
    if (split < 0) split = t; if (open < 0) open = t;
    if (more.length) more.push([s0 + dir * (open + 14), 0]);
    const add = (a: Track, b: Track) => (end ? [...a.filter((_, i) => a[i - (i % 2)] < (b[0] ?? Infinity)), ...b] : b.length ? [...b, ...a] : a);
    p.mx = add(p.mx, put(X)); p.mz = add(p.mz, put(Z));
    const m = inside < 0 ? 0 : 1; p.more[m] = add(p.more[m], put(more, false)); p.less[m] = add(p.less[m], put(less, false));
    p.gore.push(...wedge);
    j.long = open; j.along = put(along, false);
    // Between the two there is one line of dots until they part, and then each has a white one.
    const cut = (a: number, b: number): [number, number] => (a < b ? [a, b] : [b, a]), [a, b] = cut(s0, s0 + dir * split), [c, e] = cut(s0 + dir * split, s0 + dir * (open + 14)), [f, g] = cut(from, at(j.along, s0 + dir * split));
    p.edges.push([inside, a, b, 0], [inside, c, e, 1]);
    if (g - f > 6) host.edges.push([side, f, g, 2]);
    const [h, i] = cut(s0, s0 + dir * (open + 8)), [k, l] = cut(from - on * 2, at(j.along, s0 + dir * open) + on * 8);
    p.shut.push([inside, h, i]); host.shut.push([side, k, l]);
  }

  /** The usual shoulders, narrower where a bridge begins that has narrower ones. */
  private shoulders(p: Path) {
    p.base.forEach((b, i) => {
      const from = p.base[i - 1]?.till ?? 0, e = Math.min(16, (b.till - from) / 2.01), was = p.base[i - 1] ?? b, next = p.base[i + 1] ?? b;
      for (const [m, k] of (['l', 'r'] as const).entries()) p.side[m].push(from + (i ? 0.01 : 0), Math.min(was[k], b[k]), from + e, b[k], b.till - e, b[k], b.till, Math.min(b[k], next[k]));
    });
  }
  /** Two carriageways beside each other share what lies between them, with one barrier in its middle, or on one side of it if it is wide. */
  private share(p: Path) {
    const step = 12, sides: [Track, Track] = [[], []], bar: [number, number][][] = [[], []], solid: { from: number; till: number; along: boolean }[][] = [[], []], cut = [0, 0], limit = (v: number, size: number) => v > -70 && v < size + 70;
    for (let s = Math.min(6, p.len / 2); s < p.len; s += step) {
      const q = p.place(s), r = p.run(s);
      if (!limit(q.x, this.size) || !limit(q.z, this.size)) continue;
      const room = [Infinity, Infinity], wall = [false, false], along = [false, false], away = [0, 0], ramp = [Infinity, Infinity], deck = p.on(s).high;
      for (const b of this.beside(p, s)) {
        const side = b.off < 0 ? -1 : 1, m = side > 0 ? 1 : 0, o = b.o.run(b.s), gap = Math.abs(b.off) - p.lanes(s, side, r) - b.o.lanes(b.s, b.dot > 0 ? -side : side), other = b.dot < 0 || r.flips !== o.flips;
        // One above the other, or two that are just parting.
        if (gap < -4 || (gap < 0.6 && p.on(s).layer !== b.o.on(b.s).layer)) continue;
        const parts = (h: Path, v: number, g: Path, w: number) => h.joins.some((j) => j.path === g && Math.abs(j.at - v) < j.long + 60 && (j.end ? g.len - w : w) < j.long + 60);
        if ((b.dot > 0 && gap < 0.6) || parts(p, s, b.o, b.s) || parts(b.o, b.s, p, s)) { if (p.on(s).layer === b.o.on(b.s).layer) ramp[m] = Math.min(ramp[m], Math.abs(b.off)); continue; }
        if (gap / 2 < room[m]) { room[m] = gap / 2; away[m] = Math.abs(b.off); along[m] = b.dot > 0; wall[m] = gap < (!other ? 5 : deck ? SHARE : WALL) && (other || gap > 1.3); }
      }
      for (const m of [0, 1]) {
        const usual = at(p.side[m], s);
        // A ramp that lies between the two shares the room itself.
        if (ramp[m] < away[m]) { wall[m] = false; room[m] = Infinity; }
        sides[m].push(s, wall[m] && room[m] * 2 < SHARE ? Math.max(0.3, room[m] + 0.02) : Math.min(usual, Math.max(0.3, room[m])));
        // Where the map has the two so close that their lanes touch, a barrier would stand in a lane. Otherwise it goes on for a while where the other one is out of reach.
        if (wall[m] ? room[m] < -0.2 : ramp[m] < Infinity) cut[m] = s;
        if (!wall[m]) continue;
        const b = bar[m][bar[m].length - 1], l = solid[m][solid[m].length - 1];
        if (b && s - b[1] < 30) b[1] = s; else bar[m].push([s, s]);
        if (room[m] < -0.2) continue;
        if (l && l.along === along[m] && s - l.till < 100 && cut[m] <= l.till) l.till = s; else solid[m].push({ from: s, till: s, along: along[m] });
      }
    }
    for (const m of [0, 1]) {
      const side = m ? 1 : -1, t = sides[m];
      // Both are drawn by hand and sway a little: a barrier between them takes the middle over some 50 m.
      sides[m] = t.map((v, i) => {
        const [a, b] = (i % 2 && bar[m].find((r) => t[i - 1] >= r[0] && t[i - 1] <= r[1])) || [0, -1];
        let sum = 0, n = 0;
        for (let j = i - 4; j <= i + 4; j += 2) if (t[j - 1] >= a && t[j - 1] <= b) { sum += t[j]; n++; }
        return n ? Math.min(v * 1.4, sum / n) : v;
      });
      // Between two places that both have their usual width the ends of bridges still count.
      if (sides[m].length) { const usual = p.side[m], own: Track = []; for (let i = 0; i < sides[m].length; i += 2) own.push(sides[m][i], sides[m][i + 1] - at(usual, sides[m][i])); const diff = plainer(own, 0.12); p.side[m] = [...new Set([...usual, ...diff].filter((_, i) => i % 2 === 0))].sort((a, b) => a - b).flatMap((s) => [s, Math.max(0.3, at(usual, s) + at(diff, s))]); }
      const reach = (a: number, b: number): [number, number, number] => [side, Math.max(0, a - step / 2), Math.min(p.len, b + step / 2)];
      for (const [a, b] of bar[m]) if (b - a > 20) p.shut.push(reach(a, b));
      for (const { from, till, along } of solid[m]) if (till - from > 20) {
        const q = p.place(from), e = p.place(till);
        // One of the two has it: of two that run against each other the one that goes more or less north, else the one on the left.
        if (along ? side > 0 : 0.92 * (q.z - e.z) + 0.38 * (e.x - q.x) > 0) p.bars.push(reach(from, till));
      }
    }
  }

  /** Which road runs along a line, and from where to where. */
  private find(p: number[], ramp: boolean, high: boolean): { path: Path; from: number; till: number } | null {
    const s = lengths(p), len = s[s.length - 1], every: { x: number; z: number }[] = [];
    for (let k = 1; k < 8; k++) { let i = 1; const v = (len * k) / 8; while (i < s.length - 1 && s[i] < v) i++; const t = (v - s[i - 1]) / (s[i] - s[i - 1] || 1); every.push({ x: mix(p[i * 2 - 2], p[i * 2], t), z: mix(p[i * 2 - 1], p[i * 2 + 1], t) }); }
    // Our square knows its own part best. Some lines run only in the strip around it.
    const own = every.filter(({ x, z }) => Math.min(x, z) > -1 && Math.max(x, z) < this.size + 1), spots = own.length ? own : every;
    const c = this.near.at(spots[0].x, spots[0].z);
    let best = 1.2, out: Path | null = null;
    for (const o of new Set(c.filter((_, i) => i % 2 === 0).map((i) => this.paths[i]))) {
      let sum = 0;
      for (const q of spots) { const t = o.onto(q.x, q.z), r = o.run(t.s), b = o.on(t.s); sum += t.d + (r.ramp === ramp && b.high === high ? 0 : 3); if (sum / spots.length > best) break; }
      if (sum / spots.length < best) { best = sum / spots.length; out = o; }
    }
    if (!out) return null;
    // From a place that is surely on it to both ends.
    const m = spots[spots.length >> 1], mid = out.onto(m.x, m.z).s, a = out.onto(p[0], p[1], mid, len).s, b = out.onto(p[p.length - 2], p[p.length - 1], mid, len).s;
    return Math.abs(b - a) < 0.3 ? null : { path: out, from: a, till: b };
  }
  /** Cuts a road into pieces that have the same lanes from one end to the other. own: points that have to stay. */
  private cut(path: Path, from: number, till: number, own: number[], ground: boolean): { p: number[]; at: number[]; lay: Lay; run: Run }[] {
    const knots = (t: Track) => t.filter((_, i) => i % 2 === 0), marks = [...own, ...knots(path.mx), ...[...path.side, ...path.more, ...path.less].flatMap(knots)];
    return path.runs.flatMap((r) => {
      const a = Math.max(from, r.from), b = Math.min(till, r.till), w = r.n * r.wide;
      if (b - a < 0.05) return [];
      const inside = [...marks, ...knots(r.c), ...knots(r.tl), ...knots(r.tr)].filter((s) => s > a + 1.5 && s < b - 1.5).sort((x, y) => x - y), ss = [a];
      for (const s of inside) if (s - ss[ss.length - 1] > 1.5) ss.push(s);
      ss.push(b);
      // The next square does not know our houses, so where the road goes over to it nothing is taken away.
      const rim = (s: number) => { const { x, z } = path.place(s); return Math.min(x, z, this.size - x, this.size - z); };
      if (ground) for (let i = 1; i < ss.length; i++) if (rim(ss[i - 1]) > 0 !== rim(ss[i]) > 0) {
        let [p, q] = [ss[i - 1], ss[i]];
        for (let go = 0; go < 16; go++) { const m = (p + q) / 2; if (rim(m) > 0 === rim(p) > 0) p = m; else q = m; }
        if (p - ss[i - 1] > 0.5 && ss[i] - p > 0.5) ss.splice(i++, 0, p);
      }
      const lay: Lay = { n: r.n, wide: r.wide, kinds: r.kinds, back: r.back, mph: r.mph, concrete: r.concrete, ramp: r.ramp, first: [], a: [], b: [], half: [], nx: [], nz: [], edges: [], bars: [], shut: [], gore: [], from: a, ends: [a, b].flatMap((s) => { const q = path.raw(s); return [q.x, q.z]; }) }, p: number[] = [];
      const places = ss.map((s) => path.place(s)), wide = ss.map((s) => [at(path.side[0], s) + at(path.more[0], s), at(path.side[1], s) + at(path.more[1], s)]);
      // A house or a street beside it takes room from the shoulder.
      if (ground) for (let i = 1; i < ss.length; i++) for (const m of [0, 1]) for (let t = 0; t <= 1; t += Math.min(0.5, 5 / (ss[i] - ss[i - 1]))) {
        const s = mix(ss[i - 1], ss[i], t), q = path.place(s), side = m ? 1 : -1, edge = path.lanes(s, side, r);
        if (Math.min(q.x, q.z, this.size - q.x, this.size - q.z) < 0) continue;
        for (let o = 0.4; o <= Math.min(5, Math.max(wide[i - 1][m], wide[i][m])) + 0.3; o += 0.4) if (!this.free(q.x - q.dz * side * (edge + o), q.z + q.dx * side * (edge + o))) { for (const e of [i - 1, i]) if (rim(ss[e]) > 0.6) wide[e][m] = Math.min(wide[e][m], Math.max(0.3, o - 0.7)); break; }
      }
      ss.forEach((s, i) => {
        const { x, z, dx, dz } = places[i], c = at(r.c, s), a0 = Math.min(c + w / 2, c - w / 2 + Math.max(at(r.tl, s), at(path.less[0], s))), b0 = Math.max(a0, c + w / 2 - Math.max(at(r.tr, s), at(path.less[1], s))), L = a0 - wide[i][0], R = b0 + wide[i][1], m = (L + R) / 2;
        p.push(x - dz * m, z + dx * m);
        lay.nx.push(-dz); lay.nz.push(dx); lay.half.push((R - L) / 2); lay.first.push(c - w / 2 - m); lay.a.push(a0 - m); lay.b.push(b0 - m);
      });
      const s = lengths(p), to = (v: number) => { let i = 1; while (i < ss.length - 1 && ss[i] < v) i++; return mix(s[i - 1], s[i], clamp((v - ss[i - 1]) / (ss[i] - ss[i - 1]), 0, 1)); };
      const some = <T extends [number, number, number, ...number[]]>(list: T[]) => list.filter((e) => e[2] > a + 0.1 && e[1] < b - 0.1).map((e) => { const o = e.slice() as T; o[1] = to(e[1]); o[2] = to(e[2]); return o; });
      lay.edges = some(path.edges); lay.bars = some(path.bars); lay.shut = some(path.shut);
      lay.gore = path.gore.filter(([v]) => v > a && v < b).map(([v, side, gap]) => [to(v), side, gap]);
      return [{ p, at: ss, lay, run: r }];
    });
  }

  /** A line on the ground, with its lanes. */
  ground(l: Line): Line[] {
    const f = this.find(l.p, !!l.ramp, false);
    // Where only a bridge is left of the two that the map has, there is nothing on the ground.
    if (!f) return this.find(l.p, !!l.ramp, true) ? [] : [l];
    const a = Math.min(f.from, f.till), b = Math.max(f.from, f.till), { len } = f.path, [first, last] = [f.path.raw(0), f.path.raw(len)];
    // On a large roundabout the line may run across the place where the ring begins and ends.
    const over = Math.hypot(first.x - last.x, first.z - last.z) < 1 && Math.abs(len - (b - a) - l.len) < Math.abs(b - a - l.len), parts = over ? [[b, len], [0, a]] : [[a, b]];
    return parts.flatMap(([a, b]) => this.cut(f.path, a, b, f.path.s, true)).map(({ p, lay, run }) => { const s = lengths(p); return { ...l, p, s, len: s[s.length - 1], half: Math.max(...lay.half), oneway: +run.one, cross: [], lay }; });
  }
  /** A freeway climbs evenly and is level from side to side, also on a hillside where the other half lies higher or lower: so the land under it takes the height of its own middle line, without the small ups and downs. The land at the edge of the square stays as it is, because the next square knows nothing of ours. */
  level(g: Ground, cut?: (x: number, z: number, y: number) => number) {
    const { n, cell, size, h } = g, W = 40, STEP = 6, flat = cell * 1.3, sum = new Float32Array(h.length), all = new Float32Array(h.length), most = new Float32Array(h.length), even = [0, 1, 2].map(() => new Float32Array(h.length)), joins = this.joins();
    for (const p of this.paths) {
      // Beside the road that it leaves or joins a ramp lies as high as that one.
      const ends = [0, 1].map((e) => joins.find((j) => j.path === p && j.end === e)?.long ?? -1), spots: { x: number; z: number; dx: number; dz: number; s: number; y: number; half: number }[] = [];
      for (let s = 0; s <= p.len; s += STEP) {
        const q = p.place(s);
        if (q.x > 0 && q.z > 0 && q.x < size && q.z < size && !p.on(s).high && s > ends[0] && s < p.len - ends[1]) {
          const h = g.height(q.x, q.z), y = cut && !p.run(s).ramp && p.run(s).rank === 7 ? cut(q.x, q.z, h) : h;
          spots.push({ ...q, s, y, half: Math.max(p.lanes(s, 1), p.lanes(s, -1)) + 2 });
        }
      }
      const near = new Map<number, [number, number, number, number]>();
      for (const [i, q] of spots.entries()) {
        // A straight line through all heights near it, the nearer ones counting more.
        let w = 0, a = 0, b = 0, c = 0, d = 0;
        for (let k = Math.max(0, i - 7); k < Math.min(spots.length, i + 8); k++) { const o = spots[k], u = o.s - q.s, v = 1 - Math.abs(u) / W; if (v > 0) { w += v; a += v * u; b += v * u * u; c += v * o.y; d += v * u * o.y; } }
        const det = w * b - a * a;
        if (det < 1) continue;
        const y = (b * c - a * d) / det, up = (w * d - a * c) / det, loose = smooth(0, 25, Math.min(ends[0] < 0 ? q.s : W, ends[1] < 0 ? p.len - q.s : W)), far = q.half + flat + 16, span = (v: number) => [Math.max(1, Math.ceil((v - far) / cell)), Math.min(n - 1, Math.floor((v + far) / cell))], [i0, i1] = span(q.x), [j0, j1] = span(q.z);
        for (let m = j0; m <= j1; m++) for (let k = i0; k <= i1; k++) {
          const o = m * (n + 1) + k, x = k * cell - q.x, z = m * cell - q.z, r = Math.hypot(x, z);
          if (r < (near.get(o)?.[0] ?? far)) near.set(o, [r, y + up * clamp(x * q.dx + z * q.dz, -STEP, STEP), loose * (1 - smooth(q.half + flat, far, r)), 1 + Math.max(0, r - q.half)]);
        }
      }
      for (const [o, [r, y, v, past]] of near) {
        const t = (v / past) ** 3, u = (v / Math.max(1, r)) * (1 - smooth(cell * 0.6, cell * 1.4, past - 1));
        sum[o] += t * y; all[o] += t; most[o] = Math.max(most[o], v);
        even[0][o] += u; even[1][o] += u * y; even[2][o] += u * y * y;
      }
    }
    for (let o = 0; o < h.length; o++) if (all[o] > 0) {
      const x = (o % (n + 1)) * cell, z = Math.floor(o / (n + 1)) * cell, v = Math.min(1, most[o]) * smooth(4, 34, Math.min(x, z, size - x, size - z));
      if (v > 0.98 || this.free(x, z)) {
        // Two roads close beside each other but not equally high: the points of the ground are too far apart for a step between them, but a straight slope from middle to middle they can show.
        const [w, a, b] = even.map((e) => e[o]), y = sum[o] / all[o], apart = w > 0 ? Math.sqrt(Math.max(0, b / w - (a / w) ** 2)) : 0;
        h[o] = mix(h[o], apart > 0 ? mix(y, a / w, smooth(0.3, 1, apart)) : y, v);
      }
    }
    g.resetSlopes();
  }
  /** A deck is level from side to side. Land that would stick out of it comes down, and so does what is nearer than one point of the ground to the next. keep: where it may not. */
  lower(ways: Way[], g: Ground, keep: (x: number, z: number, under: boolean) => boolean) {
    const { tx, ty, k } = this, { n, cell, h } = g, most = new Map<number, [number, boolean]>();
    for (const w of ways) if (w.lay) {
      const p = w.p.map((v, i) => (v - (i % 2 ? ty : tx) * EXT) * k), s = lengths(p), { half } = w.lay, last = s.length - 1;
      for (let i = 1; i <= last; i++) {
        const ax = p[i * 2 - 2], az = p[i * 2 - 1], l = s[i] - s[i - 1], dx = (p[i * 2] - ax) / l, dz = (p[i * 2 + 1] - az) / l, r = Math.max(half[i - 1], half[i]) + cell * 2;
        if (l < 0.01) continue;
        // The points on the edge of the square belong to the next one as well.
        const span = (a: number, b: number) => [Math.max(1, Math.ceil((Math.min(a, b) - r) / cell)), Math.min(n - 1, Math.floor((Math.max(a, b) + r) / cell))], [i0, i1] = span(ax, p[i * 2]), [j0, j1] = span(az, p[i * 2 + 1]);
        for (let b = j0; b <= j1; b++) for (let a = i0; a <= i1; a++) {
          const u = (a * cell - ax) * dx + (b * cell - az) * dz, t = clamp(u, 0, l), past = Math.abs(u - t), side = Math.abs((a * cell - ax) * dz - (b * cell - az) * dx) - mix(half[i - 1], half[i], t / l), v = s[i - 1] + t;
          if (side > cell * 2 || past > ((u < 0 && i === 1) || (u > l && i === last) ? cell * 1.2 : 0)) continue;
          const y = mix(w.y![i - 1], w.y![i], t / l) - Math.min(0.15, 0.02 * Math.min(v, s[last] - v)) + 0.06 * past + 0.3 * Math.max(0, side - cell), o = b * (n + 1) + a, was = most.get(o);
          if (!was || y < was[0]) most.set(o, [y, side <= 0]);
        }
      }
    }
    for (const [o, [y, under]] of most) if (h[o] > y && h[o] < y + 3 && (h[o] < y + 0.3 || !keep((o % (n + 1)) * cell, Math.floor(o / (n + 1)) * cell, under))) h[o] = y;
    g.resetSlopes();
  }
  /** Bridges and the banks before them, with their lanes. A ramp lies as high as the road beside it until the two have parted. */
  decks(ways: Way[]): Way[] {
    const { tx, ty, k } = this, twice = new Set<Way>(), had: { path: Path; bank: boolean; a: number; b: number }[] = [], found = ways.map((w) => {
      const f = w.rank > 5 && w.rank < 8 && w.y ? this.find(w.p.map((v, i) => (v - (i % 2 ? ty : tx) * EXT) * k), !!w.ramp, !w.bank) : null;
      if (!f) return null;
      // Heights by the length of the whole road.
      const s = lengths(w.p), u = s.map((v) => mix(f.from, f.till, v / s[s.length - 1]));
      return { ...f, w, track: (f.from < f.till ? [...u.keys()] : [...u.keys()].reverse()).flatMap((i) => [u[i], w.y![i]]) };
    });
    // Where two of them lie on the same piece of a road, the longer one is enough.
    for (const f of found.filter((f) => !!f).sort((f, g) => Math.abs(g.till - g.from) - Math.abs(f.till - f.from))) {
      const a = Math.min(f.from, f.till), b = Math.max(f.from, f.till), bank = !!f.w.bank;
      if (had.some((o) => o.path === f.path && o.bank === bank && Math.min(b, o.b) - Math.max(a, o.a) > (b - a) * 0.9)) twice.add(f.w); else { had.push({ path: f.path, bank, a, b }); f.path.y.push(f.track); }
    }
    const swap = (p: Path, t: number, y: Track) => { const f = found.find((f) => f?.track === p.y[t]); p.y[t] = y; if (f) f.track = y; };
    // Not at the edge of the square: how the two lie beside each other, the next one may see otherwise.
    const inner = (p: Path, s: number) => { const { x, z } = p.place(s); return smooth(0, 40, Math.min(x, z, this.size - x, this.size - z)); };
    const high = (p: Path, s: number) => { const t = p.y.find((t) => s >= t[0] - 0.5 && s <= t[t.length - 2] + 0.5); return t ? at(t, s) : null; };
    for (const j of this.joins()) {
      const { path: p, end, host, long, along } = j, s0 = end ? p.len : 0, dir = end ? -1 : 1;
      if (!along.length) continue;
      // How far the ramp stays a bridge. The squares on both sides of an edge have to find the same, so its pieces do not count, only the map.
      let stop = 0;
      while (stop < 400 && stop < p.len && p.on(s0 + dir * (stop + 1)).high) stop += 4;
      const flat = Math.min(long, stop * 0.6), slope = Math.min(flat + 60, stop), marks = along.filter((_, i) => i % 2 === 0);
      p.y.forEach((track, t) => {
        const a = track[0], b = track[track.length - 2];
        if ((dir > 0 ? a - s0 : s0 - b) > slope) return;
        const s = [...new Set([...track.filter((_, i) => i % 2 === 0), ...marks.filter((v) => v > a && v < b)])].sort((v, w) => v - w);
        swap(p, t, s.flatMap((v) => { const own = at(track, v), w = (1 - smooth(flat, slope, (v - s0) * dir)) * inner(p, v), y = w > 0 ? high(host, at(along, v)) : null; return [v, y === null ? own : mix(own, y, w)]; }));
      });
    }
    // Two decks side by side whose paving touches have no step between them: both come to meet halfway, unless one of them clearly passes above the other.
    const edge = (p: Path, s: number, side: number) => p.lanes(s, side) + at(p.side[side > 0 ? 1 : 0], s) + at(p.more[side > 0 ? 1 : 0], s), STEP = 8;
    const apart = (p: Path, s: number, y: number) => {
      let sum = 0, most = 0;
      for (const { o, s: t, off, dot } of p.on(s).high ? this.beside(p, s) : []) {
        const side = off < 0 ? -1 : 1, h = o.on(t).high ? high(o, t) : null, d = h === null ? 0 : (h - y) / 2;
        sum += d * (1 - smooth(2.4, 4, Math.abs(off) - edge(p, s, side) - edge(o, t, dot > 0 ? -side : side))) * (1 - smooth(0.7, 1.4, Math.abs(d))); most = Math.max(most, Math.abs(d));
      }
      return clamp(sum, -most, most);
    };
    for (let go = 0; go < 3; go++) {
      const all = this.paths.flatMap((p) => p.y.map((track, t) => {
        const a = track[0], b = track[track.length - 2], n = Math.ceil((b - a) / STEP), v = Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
        // Little by little, also where the other one begins or ends.
        let move = v.map((s) => apart(p, s, at(track, s)));
        if (!move.some((m) => Math.abs(m) > 0.02)) return { p, t, y: track };
        for (let k = 0; k < 6; k++) move = move.map((m, i) => (move[Math.max(0, i - 1)] + 2 * m + move[Math.min(n, i + 1)]) / 4);
        const by = v.flatMap((s, i) => [s, move[i] * inner(p, s) * smooth(0, 24, Math.min(...[-24, -16, -8, 0, 8, 16, 24].map((d) => (p.on(clamp(s + d, 0, p.len)).high ? 24 : Math.abs(d)))))]), knots = track.filter((_, i) => i % 2 === 0);
        return { p, t, y: plainer([...new Set([...knots, ...v])].sort((s, u) => s - u).flatMap((s) => [s, at(track, s) + at(by, s)]), 0.03) };
      }));
      for (const { p, t, y } of all) swap(p, t, y);
    }
    // And where one of them ends the next one begins as high.
    for (const p of this.paths) for (const [t, a] of p.y.entries()) for (const [u, b] of p.y.entries()) {
      const s = b[0], d = b[1] - a[a.length - 1];
      if (t === u || Math.abs(s - a[a.length - 2]) > 1 || Math.abs(d) < 0.02 || Math.abs(d) > 0.8) continue;
      const by = (d / 2) * inner(p, s), near = (y: Track, end: number, dir: number) => [...new Set([...y.filter((_, i) => i % 2 === 0), ...(Math.abs(y[y.length - 2] - y[0]) > 17 ? [end + dir * 16] : [])])].sort((v, w) => v - w).flatMap((v) => [v, at(y, v) - dir * by * (1 - Math.min(1, Math.abs(v - end) / 16))]);
      swap(p, t, near(p.y[t], a[a.length - 2], -1)); swap(p, u, near(p.y[u], s, 1));
    }
    return ways.flatMap((w, i) => {
      const f = found[i];
      if (twice.has(w)) return [];
      if (!f) return [w];
      const knots = f.track.filter((_, i) => i % 2 === 0);
      return this.cut(f.path, knots[0], knots[knots.length - 1], [...f.path.s, ...knots], !!w.bank).map(({ p, at: ss, lay, run }) => ({ ...w, p: p.map((v, i) => v / k + (i % 2 ? ty : tx) * EXT), y: ss.map((s) => at(f.track, s)), half: Math.max(...lay.half), oneway: +run.one, lay }));
    });
  }
}
