import type { VectorTile } from '@mapbox/vector-tile';
import { mercX, mercY, smooth, TILES } from '../shared/geo';
import type { Lay } from './highways';

export const EXT = 4096;
export const RAIL = 8;

/** One piece of street, path or rail. Points are x, y pairs in map units, counted from tile 0/0 so that tiles fit together. */
export interface Way {
  p: number[]; y?: number[];
  rank: number; half: number; oneway: number; bridge: boolean; dirt: boolean; tram: boolean; steps: boolean;
  /** How a service road is used, where the tile says. */
  service?: 'driveway' | 'parking_aisle';
  pavedAisle?: boolean;
  /** Which of several levels it is on, as the map has it. */ layer?: number;
  /** A paved walk that can have lamps in a park, or one the map says is lit. */ pathLight?: 'paved' | 'lit';
  /** A paved way made for bicycles. */ trail?: boolean;
  /** A bike route can continue across a drive as a shared footway. */ bikes?: 'path' | 'footway';
  /** The kind of transit line running above the street here. */ metro?: string;
  /** Not a bridge itself: the way up to one, between walls. */ bank?: boolean;
  /** A crossing between the two service drives of a freeway. */ frontage?: boolean;
  /** A separate trail bridge, as distinct from a pavement beside a street. */ footbridge?: boolean;
  /** A short path or street under a bridge. */ tunnel?: boolean;
  /** A lower footway with no indication of shared use. */ onFoot?: boolean;
  /** Leads onto a freeway or off it. */ ramp?: boolean;
  /** What lies side by side on a freeway: see highways.ts. */ lay?: Lay;
}

/** Class of road: rank, half width in metres when two-way, half width when one-way. */
const KINDS: Record<string, [number, number, number]> = {
  motorway: [7, 11, 6.6], trunk: [6, 9, 6.4], primary: [5, 7, 5.6], secondary: [4, 6.3, 5.2], tertiary: [3, 5.2, 4.4],
  minor: [2, 4.1, 3.5], busway: [2, 3.6, 2.6], service: [1, 2.3, 2.1], track: [1, 1.6, 1.6], path: [0, 1.2, 1.2],
  rail: [RAIL, 1.5, 1.5], transit: [RAIL, 1.5, 1.5],
};

export function waysOf(tile: VectorTile, tx: number, ty: number, bridges: boolean, metres = 0, /** Only freeways and their ramps. */ high = false, tunnels?: Way[]): Way[] {
  const layer = tile.layers.transportation, out: Way[] = [];
  if (!layer) return out;
  const k = EXT / layer.extent;
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i), q = f.properties, sub = String(q.subclass ?? '');
    const kind = KINDS[String(q.class)];
    const tunnel = q.brunnel === 'tunnel';
    if (high && !(kind?.[0] > 5 && kind[0] < RAIL)) continue;
    if (f.type !== 2 || !kind || (q.brunnel === 'bridge') !== bridges) continue;
    // The plaza builder collects two-way tunnels. The bridge planner also
    // needs each carriageway of a divided street under a railway.
    const street = tunnel && kind[0] >= 2 && kind[0] <= 5 && (tunnels ? q.layer === -1 && !q.oneway : metres && !q.ramp && Number(q.layer ?? -1) === -1);
    if (tunnel && !street && (!metres || q.class !== 'path')) continue;
    // The map also calls it an underground where it runs above the street, as in Chicago or Berlin.
    if (sub === 'corridor' || sub === 'platform' || (sub === 'subway' && !bridges) || sub === 'funicular') continue;
    const one = Number(q.oneway ?? 0), ramp = Number(q.ramp ?? 0) === 1, service = q.service ?? sub;
    const trail = q.class === 'path' && q.surface !== 'unpaved' && (sub === 'cycleway' || (sub === 'path' && q.bicycle === 'designated'));
    const half = trail ? (one ? 1.1 : 1.9) : q.class === 'path' ? (sub === 'pedestrian' ? 2.8 : sub === 'steps' ? 1.4 : 1.2) : ramp ? 3 : kind[one ? 2 : 1];
    for (const ring of f.loadGeometry()) {
      const p: number[] = [];
      for (const a of ring) {
        const x = a.x * k, y = a.y * k, n = p.length;
        if (!n || p[n - 2] !== x || p[n - 1] !== y) p.push(x, y);
      }
      if (p.length < 4) continue;
      // Short river-trail underpasses already have the road or railway
      // above them on a deck. Reserve the ground underneath for the trail.
      if (tunnel && !(street && tunnels)) {
        if (sub === 'steps' || q.indoor === 'yes' || q.indoor === 1 || q.access === 'private') continue;
        let length = 0;
        for (let j = 2; j < p.length; j += 2) length += Math.hypot(p[j] - p[j - 2], p[j + 1] - p[j - 1]);
        if (length * metres > (street ? 120 : 45)) continue;
      }
      if (one < 0) for (let a = 0, b = p.length - 2; a < b; a += 2, b -= 2) {
        [p[a], p[b]] = [p[b], p[a]];
        [p[a + 1], p[b + 1]] = [p[b + 1], p[a + 1]];
      }
      const way: Way = { p, rank: kind[0], half, oneway: one ? 1 : 0, bridge: bridges, dirt: q.class === 'track' || (q.class === 'path' && q.surface === 'unpaved'), tram: sub === 'tram', steps: sub === 'steps', trail, layer: Number(q.layer ?? (street ? -1 : +bridges)), metro: q.class === 'transit' && sub !== 'tram' ? sub || 'transit' : undefined, ramp };
      if (q.class === 'service' && (service === 'driveway' || service === 'parking_aisle')) way.service = service;
      if (way.service === 'parking_aisle' && q.surface === 'paved') way.pavedAisle = true;
      if (!bridges && !tunnel && !way.layer && !way.rank && !way.dirt && !way.steps && (trail || q.bicycle === 'yes' || q.bicycle === 'designated')) {
        if (trail || sub === 'path') way.bikes = 'path';
        else if (sub === 'footway' && (q.foot === 'yes' || q.foot === 'designated')) way.bikes = 'footway';
      }
      if (!bridges && !tunnel && !way.rank && (sub === 'footway' || sub === 'path') && q.indoor !== 'yes' && q.access !== 'private' && Number(q.width ?? half * 2) >= 1.8) {
        const lit = String(q.lit ?? ''), paved = q.surface === 'paved' || q.surface === 'asphalt' || q.surface === 'concrete' || (!q.surface && (sub === 'footway' || trail));
        if (lit === 'yes' || lit === 'true' || lit === '1') way.pathLight = 'lit';
        else if (!lit && paved) way.pathLight = 'paved';
      }
      if (sub === 'footway' && (tunnel || (way.layer ?? 0) < 0) && q.bicycle !== 'yes' && q.bicycle !== 'designated') way.onFoot = true;
      if (!bridges) { if (tunnel) way.tunnel = true; (street && tunnels ? tunnels : out).push(way); continue; }
      // Paving alone can be a promenade on a pier. Look for a raised
      // crossing or explicit shared use before reshaping the banks.
      if (!way.rank && sub === 'path' && !way.dirt && ((q.surface === 'paved' && Number(q.layer) > 0) || q.bicycle === 'yes' || trail)) way.footbridge = true;
      for (const part of clipLine(p, 0, 0, EXT, EXT)) {
        for (let a = 0; a < part.length; a += 2) { part[a] += tx * EXT; part[a + 1] += ty * EXT; }
        out.push({ ...way, p: part });
      }
    }
  }
  return out;
}

export function clipLine(p: number[], x0: number, y0: number, x1: number, y1: number): number[][] {
  const out: number[][] = [];
  let run: number[] = [];
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay;
    let t0 = 0, t1 = 1;
    if (ax < x0 || ax > x1 || ay < y0 || ay > y1 || p[i + 2] < x0 || p[i + 2] > x1 || p[i + 3] < y0 || p[i + 3] > y1)
      for (const [d, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
        if (d === 0) { if (q < 0) t0 = 2; } else if (d < 0) t0 = Math.max(t0, q / d); else t1 = Math.min(t1, q / d);
      }
    if (t0 > t1) { if (run.length > 2) out.push(run); run = []; continue; }
    if (!run.length || t0 > 0) { if (run.length > 2) out.push(run); run = [ax + dx * t0, ay + dy * t0]; }
    if (t1 > t0) run.push(ax + dx * t1, ay + dy * t1);
    if (t1 < 1) { if (run.length > 2) out.push(run); run = []; }
  }
  if (run.length > 2) out.push(run);
  return out;
}

/** Ends this close together, in map units, are the same end: two tiles do not round a point in quite the same way. */
const JOIN = 4;

/** Finds the pieces of lines near a place. Answers with pairs: which line, and where in it the piece begins. */
export class Pieces {
  private cells = new Map<number, number[]>();
  constructor(ways: { p: number[] }[], private pad = JOIN, private cell = 160) {
    ways.forEach(({ p }, i) => { for (let k = 0; k + 3 < p.length; k += 2) this.over(p[k], p[k + 1], p[k + 2], p[k + 3], (id) => { const c = this.cells.get(id); if (c) c.push(i, k); else this.cells.set(id, [i, k]); }); });
  }
  private over(ax: number, ay: number, bx: number, by: number, fn: (id: number) => void) {
    const { cell: C, pad } = this;
    for (let i = Math.floor((Math.min(ax, bx) - pad) / C); i <= Math.floor((Math.max(ax, bx) + pad) / C); i++) for (let j = Math.floor((Math.min(ay, by) - pad) / C); j <= Math.floor((Math.max(ay, by) + pad) / C); j++) fn(i * 2 ** 21 + j);
  }
  at(x: number, y: number): number[] { return this.cells.get(Math.floor(x / this.cell) * 2 ** 21 + Math.floor(y / this.cell)) ?? []; }
  /** Everything near a piece, each only once. */
  along(ax: number, ay: number, bx: number, by: number): number[] {
    const out: number[] = [], seen = new Set<number>();
    this.over(ax, ay, bx, by, (id) => { const c = this.cells.get(id); if (c) for (let n = 0; n < c.length; n += 2) { const key = c[n] * 65536 + c[n + 1]; if (!seen.has(key)) { seen.add(key); out.push(c[n], c[n + 1]); } } });
    return out;
  }
}

/** How fast a deck may climb: gently where it has room, and more steeply between its end and the first thing it crosses. */
const gentle = (w: Way) => (w.rank === RAIL ? 0.02 : w.rank > 5 ? 0.045 : w.rank ? 0.055 : 0.02);
export const steep = (w: Way) => (w.rank === RAIL ? 0.035 : w.rank > 5 ? (w.bank && !w.ramp ? 0.045 : 0.065) : w.rank ? 0.09 : 0.11);

interface Link { to: number; len: number; way: number }
/**
 * The map says that something is a bridge but not how high it is. All bridge pieces that touch make one net:
 * where it ends it lies on the ground, in between it runs straight from end to end, and it keeps clear of what is below.
 */
export class BridgeNet {
  private xy: number[] = [];
  private grid = new Map<number, number[]>();
  private at: { s: number; node: number }[][]; private links: Link[][];
  private h: number[]; private away: number[]; private land: number[]; readonly fixed: boolean[];
  /** Places where a deck has to be so high, because something passes below. */
  private pins: { s: number; y: number; hard: boolean }[][];
  /** How high each point has to be for that, and how high it can be so soon after the end of the bridge. */
  private want: number[] = []; private most: number[] = [];
  /** How far the ground at each end has to rise, and how it slopes up from there. */
  readonly rise: number[]; private climb: number[];

  constructor(readonly ways: Way[], private unit: number, ground: (x: number, y: number) => number, open: (x: number, y: number, end?: Way) => boolean, above: (x: number, y: number) => number = () => 6, /** Whether a street ends at a point from which bridges lead away in these directions, and none goes on beside it. */ begins: (x: number, y: number, ways: [number, number][]) => boolean = () => false) {
    const cum = ways.map((w) => lengths(w.p));
    const at = this.at = ways.map((w, i) => [
      { s: 0, node: this.node(w.p[0], w.p[1]) },
      { s: cum[i][cum[i].length - 1], node: this.node(w.p[w.p.length - 2], w.p[w.p.length - 1]) },
    ]);
    // A ramp often ends in the middle of a longer piece.
    const pieces = new Pieces(ways), n = this.xy.length / 2;
    for (let q = 0; q < n; q++) {
      const x = this.xy[q * 2], y = this.xy[q * 2 + 1], near = pieces.at(x, y);
      for (let c = 0; c < near.length; c += 2) {
        const i = near[c], k = near[c + 1], w = ways[i];
        if (at[i].some((o) => o.node === q)) continue;
        const dx = w.p[k + 2] - w.p[k], dy = w.p[k + 3] - w.p[k + 1], l = dx * dx + dy * dy || 1, t = ((x - w.p[k]) * dx + (y - w.p[k + 1]) * dy) / l;
        if (t < 0 || t > 1 || Math.hypot(w.p[k] + dx * t - x, w.p[k + 1] + dy * t - y) > 2.5) continue;
        at[i].push({ s: cum[i][k / 2] + t * Math.sqrt(l), node: q });
      }
    }
    const links: Link[][] = this.links = Array.from({ length: n }, () => []);
    at.forEach((list, way) => {
      list.sort((a, b) => a.s - b.s);
      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1].node, b = list[i].node, len = Math.max(0.5, (list[i].s - list[i - 1].s) * unit);
        links[a].push({ to: b, len, way });
        links[b].push({ to: a, len, way });
      }
    });
    const land = this.land = Array.from({ length: n }, (_, i) => ground(this.xy[i * 2], this.xy[i * 2 + 1]));
    const fixed = this.fixed = links.map((l, i) => {
      const x = this.xy[i * 2], y = this.xy[i * 2 + 1], dirs: [number, number][] = [];
      if (open(x, y, l.length === 1 ? ways[l[0].way] : undefined)) return false;
      if (l.length < 2) return true;
      // Two bridges can begin at the same end of a street.
      for (const { way } of l) {
        const p = ways[way].p, z = p.length, k = Math.hypot(p[0] - x, p[1] - y) < JOIN ? 2 : Math.hypot(p[z - 2] - x, p[z - 1] - y) < JOIN ? z - 4 : -1;
        if (k < 0) return false;
        dirs.push([p[k] - x, p[k + 1] - y]);
      }
      return begins(x, y, dirs);
    });
    this.h = land.slice();
    const caps = land.map((_, i) => above(this.xy[i * 2], this.xy[i * 2 + 1]));
    this.away = fixed.map((f) => (f ? 0 : 1e6));
    this.flow(this.away, (v, l) => v + l.len, (a, b) => a < b - 0.01);
    for (let go = 0; go < 500; go++) {
      let most = 0;
      links.forEach((l, i) => {
        if (fixed[i] || !l.length) return;
        let sum = 0, all = 0;
        for (const { to, len } of l) { sum += this.h[to] / len; all += 1 / len; }
        const v = Math.max(sum / all, land[i] + lift(this.away[i], caps[i]));
        most = Math.max(most, Math.abs(v - this.h[i]));
        this.h[i] = v;
      });
      if (most < 0.01) break;
    }
    this.pins = ways.map(() => []);
    this.rise = land.map(() => 0);
    this.climb = links.map((l) => (l.length ? steep(ways[l[0].way]) : 0));
    this.settle();
  }

  /** Lets a value run from point to point as long as it is better than what is there. */
  private flow(v: number[], next: (v: number, l: Link, from: number) => number, better: (a: number, b: number) => boolean, taken?: (to: number, from: number, l: Link) => void) {
    let turn = v.map((_, i) => i).filter((i) => Number.isFinite(v[i]) && v[i] < 1e6);
    for (let go = 0; turn.length && go < 400; go++) {
      const then = new Set<number>();
      for (const i of turn) for (const l of this.links[i]) { const q = next(v[i], l, i); if (better(q, v[l.to])) { v[l.to] = q; taken?.(l.to, i, l); then.add(l.to); } }
      turn = [...then];
    }
  }

  private node(x: number, y: number): number {
    const gx = Math.round(x / 4), gy = Math.round(y / 4), key = (i: number, j: number) => i * 2 ** 26 + j;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++)
      for (const n of this.grid.get(key(gx + i, gy + j)) ?? []) if (Math.hypot(this.xy[n * 2] - x, this.xy[n * 2 + 1] - y) < JOIN) return n;
    const id = this.xy.length / 2, cell = this.grid.get(key(gx, gy));
    this.xy.push(x, y);
    if (cell) cell.push(id); else this.grid.set(key(gx, gy), [id]);
    return id;
  }
  /** The two points of the net around a place on a way, and how far it is to each. */
  private span(way: number, s: number): [number, number, number, number] {
    const list = this.at[way];
    let i = 1;
    while (i < list.length - 1 && list[i].s <= s) i++;
    const len = Math.max(0.5, (list[i].s - list[i - 1].s) * this.unit), d = Math.min(len, Math.max(0, (s - list[i - 1].s) * this.unit));
    return [list[i - 1].node, list[i].node, d, len - d];
  }

  /** Something passes below, so here the deck has to be so high. hard: even if the ground at its ends has to rise for that. */
  pin(way: number, s: number, y: number, hard: boolean) { this.pins[way].push({ s, y, hard }); }
  /** Works out what the pins mean for everything around them. lies: how far the ground at an end has been raised in the end. */
  settle(lies?: (x: number, y: number) => number) {
    const { ways, land, fixed, rise, climb } = this, none = () => land.map(() => -Infinity), must = none(), far = land.map(() => 0);
    this.want = none();
    this.pins.forEach((list, i) => { for (const { s, y, hard } of list) {
      const [a, b, da, db] = this.span(i, s);
      for (const [n, d] of [[a, da], [b, db]]) {
        this.want[n] = Math.max(this.want[n], y - gentle(ways[i]) * d);
        const v = y - steep(ways[i]) * d;
        if (hard && v > must[n]) { must[n] = v; far[n] = d; }
      }
    } });
    this.flow(must, (v, l) => v - steep(ways[l.way]) * l.len, (a, b) => a > b + 0.01, (to, from, l) => { far[to] = far[from] + l.len; });
    fixed.forEach((f, i) => {
      if (!f) return;
      const w = ways[this.links[i][0].way], g = steep(w), lack = Math.max(0, must[i] - land[i]);
      // Who walks takes the stairs. Everybody else needs a ramp, and that begins on the ground before the bridge.
      if (!w.rank) { climb[i] = lack < 0.3 ? g : w.steps ? Math.min(1, Math.max(0.35, (lack + g * far[i]) / this.links[i][0].len)) : 0.62; return; }
      rise[i] = lies ? lies(this.xy[i * 2], this.xy[i * 2 + 1]) : Math.min(8, lack);
      climb[i] = Math.min(0.2, g + Math.max(0, lack - rise[i]) / Math.max(8, far[i]));
      if (rise[i] > 0) this.want[i] = Math.max(this.want[i], land[i] + rise[i]);
    });
    this.flow(this.want, (v, l) => v - gentle(ways[l.way]) * l.len, (a, b) => a > b + 0.01);
    const by = climb.slice();
    this.most = land.map((v, i) => (fixed[i] ? v + rise[i] : Infinity));
    this.flow(this.most, (v, l, from) => v + by[from] * l.len, (a, b) => a < b - 0.01, (to, from) => { by[to] = by[from]; });
    this.slope = by;
  }
  private slope: number[] = [];
  /** The ends that lie on the ground, with how far the ground has to rise there and on which way they are. */
  ends(): { x: number; y: number; rise: number; way: Way }[] { return this.fixed.flatMap((f, i) => (f ? [{ x: this.xy[i * 2], y: this.xy[i * 2 + 1], rise: this.rise[i], way: this.ways[this.links[i][0].way] }] : [])); }

  /** How far one has to go from a place on one way to a place on another, in metres, if it is less than far. */
  apart(a: number, s: number, b: number, t: number, far: number): number {
    const [p, q, dp, dq] = this.span(a, s), [u, v, du, dv] = this.span(b, t), d = new Map([[p, dp]]);
    d.set(q, Math.min(dq, d.get(q) ?? Infinity));
    let turn = [...d.keys()];
    while (turn.length) {
      const then: number[] = [];
      for (const i of turn) for (const { to, len } of this.links[i]) { const n = d.get(i)! + len; if (n < far && n < (d.get(to) ?? Infinity) - 0.01) { d.set(to, n); then.push(to); } }
      turn = then;
    }
    const n = Math.min((d.get(u) ?? Infinity) + du, (d.get(v) ?? Infinity) + dv);
    return n < far ? n : Infinity;
  }
  /** How far it is along the bridge to where it ends on land, in metres. */
  toLand(way: number, s: number): number {
    const [a, b, da, db] = this.span(way, s);
    return Math.min(this.away[a] + da, this.away[b] + db);
  }
  /** Height of a way at distance s (map units) along it, over ground of height g. */
  height(way: number, s: number, g: number, most = 6): number {
    const [a, b, da, db] = this.span(way, s), line = this.h[a] + (this.h[b] - this.h[a]) * (da / (da + db)), e = gentle(this.ways[way]);
    let want = Math.max(this.want[a] - e * da, this.want[b] - e * db);
    for (const p of this.pins[way]) want = Math.max(want, p.y - e * Math.abs(p.s - s) * this.unit);
    return Math.max(line, g + lift(Math.min(this.away[a] + da, this.away[b] + db), most), Math.min(want, this.most[a] + this.slope[a] * da, this.most[b] + this.slope[b] * db));
  }
}
/**
 * Some bridges float. The map does not say so, and all their decks lie equally low over the water instead of running from shore to shore.
 * To add one, give both ends of the floating part (latitude, longitude, latitude, longitude) and how high the deck lies above the water. A low one lies on its floats, a high one stands on columns on top of them.
 */
const AFLOAT = [
  [47.6433, -122.275, 47.6384, -122.2438, 7], // SR 520, Seattle
  [47.59, -122.2835, 47.5897, -122.2565, 3.4], // I-90, Seattle
];
/** Bridges that hang from their towers or leap over the water far above it: where the towers or the piers of the middle span stand, how high the deck is if the city around does not let one guess, how far the cables hang from the middle where that is known, up to how far beside it this counts, and how fast it comes down on both sides. */
const HIGH = [
  [40.707269, -73.998335, 40.704104, -73.994353, 41, 12], // Brooklyn Bridge
  [40.70945, -73.99175, 40.70555, -73.98935, 41, 99], // Manhattan Bridge
  [37.82565, -122.47915, 37.81405, -122.47775, 6, 13.7], // Golden Gate Bridge
  [42.314459, -83.075675, 42.309887, -83.072719, 47, 99], // Ambassador Bridge
  [47.57122, -122.3545, 47.57111, -122.3521, 39, 99, 38, 0.085], // West Seattle Bridge, high above the low one beside it
];
export function deckOver(x: number, y: number, unit: number): number {
  const size = EXT * TILES;
  let most = 6;
  for (const [la, lo, lb, lp, h, , wide = 60, fall = 0.055] of HIGH) {
    const ax = mercX(lo) * size, ay = mercY(la) * size, dx = mercX(lp) * size - ax, dy = mercY(lb) * size - ay, l = Math.hypot(dx, dy);
    const along = ((x - ax) * dx + (y - ay) * dy) / l, side = Math.abs((x - ax) * dy - (y - ay) * dx) / l, past = Math.max(0, -along, along - l) * unit;
    if (side * unit < wide) most = Math.max(most, h - past * fall);
  }
  return most;
}
/** How much room there is beside a point up to the cables of such a bridge, in metres. */
export function toCables(x: number, y: number, unit: number): number {
  const size = EXT * TILES;
  let least = 99;
  for (const [la, lo, lb, lp, , half] of HIGH) {
    const ax = mercX(lo) * size, ay = mercY(la) * size, dx = mercX(lp) * size - ax, dy = mercY(lb) * size - ay, l = Math.hypot(dx, dy), along = ((x - ax) * dx + (y - ay) * dy) / l, side = (Math.abs((x - ax) * dy - (y - ay) * dx) / l) * unit;
    if (side < half && along > -l && along < l * 2) least = Math.min(least, half - side);
  }
  return least;
}
/** Between the towers of such a bridge nothing stands in the water. */
export function hangs(x: number, y: number, unit: number): boolean {
  const size = EXT * TILES;
  return HIGH.some(([la, lo, lb, lp, , , wide = 60]) => {
    const ax = mercX(lo) * size, ay = mercY(la) * size, dx = mercX(lp) * size - ax, dy = mercY(lb) * size - ay, l = Math.hypot(dx, dy), along = ((x - ax) * dx + (y - ay) * dy) / l;
    return along > 0 && along < l && (Math.abs((x - ax) * dy - (y - ay) * dx) / l) * unit < wide;
  });
}
/** How much of a floating bridge there is at a point: 1 on the water, 0 from 350 metres beyond its ends. */
export const afloat = (x: number, y: number, unit: number) => floats(x, y, unit)[0];
/** The same, and how high the deck lies above the water there. */
export function floats(x: number, y: number, unit: number): [number, number] {
  const size = EXT * TILES, out: [number, number] = [0, 0];
  for (const [la, lo, lb, lp, deck] of AFLOAT) {
    const ax = mercX(lo) * size, ay = mercY(la) * size, dx = mercX(lp) * size - ax, dy = mercY(lb) * size - ay, l = Math.hypot(dx, dy);
    const along = ((x - ax) * dx + (y - ay) * dy) / l, side = Math.abs((x - ax) * dy - (y - ay) * dx) / l, past = Math.max(0, -along, along - l) * unit, v = 1 - smooth(0, 350, past);
    if (side * unit < 160 && v > out[0]) { out[0] = v; out[1] = deck; }
  }
  return out;
}
const lift = (away: number, most = 6) => Math.min(most, away * (most > 6 ? 0.075 : 0.045));
export function lengths(p: number[]): number[] {
  const s = [0];
  for (let i = 2; i < p.length; i += 2) s.push(s[s.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
  return s;
}
/** Adds points so that no piece is longer than step. */
export function finer(p: number[], step: number): number[] {
  const out = [p[0], p[1]];
  for (let i = 2; i < p.length; i += 2) {
    const dx = p[i] - p[i - 2], dy = p[i + 1] - p[i - 1], n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / step));
    for (let k = 1; k <= n; k++) out.push(p[i - 2] + (dx * k) / n, p[i - 1] + (dy * k) / n);
  }
  return out;
}

/** All tiles that a point lies in or on the edge of. */
export function touching(x: number, y: number): string[] {
  const out = new Set<string>();
  for (const a of [-1, 1]) for (const b of [-1, 1]) out.add(`${Math.floor((x + a) / EXT)}/${Math.floor((y + b) / EXT)}`);
  return [...out];
}
/** For each way those that it touches with one of its ends, or that touch it with one of theirs. */
export function touches(ways: Way[]): Set<number>[] {
  const pieces = new Pieces(ways), out = ways.map(() => new Set<number>());
  ways.forEach(({ p }, i) => { for (const e of [0, p.length - 2]) {
    const x = p[e], y = p[e + 1], near = pieces.at(x, y);
    for (let c = 0; c < near.length; c += 2) {
      const j = near[c], k = near[c + 1], q = ways[j].p, dx = q[k + 2] - q[k], dy = q[k + 3] - q[k + 1], t = Math.min(1, Math.max(0, ((x - q[k]) * dx + (y - q[k + 1]) * dy) / (dx * dx + dy * dy || 1)));
      if (j !== i && Math.hypot(q[k] + dx * t - x, q[k + 1] + dy * t - y) < JOIN) { out[i].add(j); out[j].add(i); }
    }
  } });
  return out;
}
/** The ways that hang together with the first few, directly or through others. The first few stay in front. */
export function connected(ways: Way[], first: number): Way[] {
  const next = touches(ways), taken = ways.map((_, i) => i < first), todo = ways.slice(0, first).map((_, i) => i);
  while (todo.length) for (const j of next[todo.pop()!]) if (!taken[j]) { taken[j] = true; todo.push(j); }
  return ways.filter((_, i) => taken[i]);
}
