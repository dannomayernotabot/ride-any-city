import type { VectorTile } from '@mapbox/vector-tile';
import { mercX, mercY, mix, smooth, TILES } from '../shared/geo';
import type { Elevation, MapTiles } from './sources';

export const EXT = 4096;
export const RAIL = 8;

/** One piece of street, path or rail. Points are x, y pairs in map units, counted from tile 0/0 so that tiles fit together. */
export interface Way {
  p: number[]; y?: number[];
  rank: number; half: number; oneway: number; bridge: boolean; dirt: boolean; tram: boolean; steps: boolean;
}

/** Class of road: rank, half width in metres when two-way, half width when one-way. */
const KINDS: Record<string, [number, number, number]> = {
  motorway: [7, 11, 6.6], trunk: [6, 9, 6.4], primary: [5, 7, 5.6], secondary: [4, 6.3, 5.2], tertiary: [3, 5.2, 4.4],
  minor: [2, 4.1, 3.5], busway: [2, 3.6, 2.6], service: [1, 2.3, 2.1], track: [1, 1.6, 1.6], path: [0, 1.2, 1.2],
  rail: [RAIL, 1.5, 1.5], transit: [RAIL, 1.5, 1.5],
};

export function waysOf(tile: VectorTile, tx: number, ty: number, bridges: boolean): Way[] {
  const layer = tile.layers.transportation, out: Way[] = [];
  if (!layer) return out;
  const k = EXT / layer.extent;
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i), q = f.properties, sub = String(q.subclass ?? '');
    const kind = KINDS[String(q.class)];
    if (f.type !== 2 || !kind || q.brunnel === 'tunnel' || (q.brunnel === 'bridge') !== bridges) continue;
    if (sub === 'corridor' || sub === 'platform' || sub === 'subway' || sub === 'funicular') continue;
    const one = Number(q.oneway ?? 0), ramp = Number(q.ramp ?? 0) === 1;
    const half = q.class === 'path' ? (sub === 'pedestrian' ? 2.8 : sub === 'steps' ? 1.4 : 1.2) : ramp ? 3 : kind[one ? 2 : 1];
    for (const ring of f.loadGeometry()) {
      const p: number[] = [];
      for (const a of ring) {
        const x = a.x * k, y = a.y * k, n = p.length;
        if (!n || p[n - 2] !== x || p[n - 1] !== y) p.push(x, y);
      }
      if (p.length < 4) continue;
      if (one < 0) for (let a = 0, b = p.length - 2; a < b; a += 2, b -= 2) {
        [p[a], p[b]] = [p[b], p[a]];
        [p[a + 1], p[b + 1]] = [p[b + 1], p[a + 1]];
      }
      const way: Way = { p, rank: kind[0], half, oneway: one ? 1 : 0, bridge: bridges, dirt: q.class === 'track' || (q.class === 'path' && q.surface === 'unpaved'), tram: sub === 'tram', steps: sub === 'steps' };
      if (!bridges) { out.push(way); continue; }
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

export interface Span { a: number; b: number; len: number; s: number }

/**
 * The map says that something is a bridge but not how high it is. All bridge pieces that touch make one net:
 * where it ends it lies on the ground, in between it runs straight from end to end, and it keeps clear of what is below.
 */
export class BridgeNet {
  private xy: number[] = [];
  private grid = new Map<string, number[]>();
  private byWay: Span[][] = [];
  private h: number[] = [];
  private away: number[] = [];

  constructor(readonly ways: Way[], private unit: number, ground: (x: number, y: number) => number, open: (x: number, y: number) => boolean, above: (x: number, y: number) => number = () => 6) {
    const cum = ways.map((w) => lengths(w.p));
    const at: { s: number; node: number }[][] = ways.map((w, i) => [
      { s: 0, node: this.node(w.p[0], w.p[1]) },
      { s: cum[i][cum[i].length - 1], node: this.node(w.p[w.p.length - 2], w.p[w.p.length - 1]) },
    ]);
    // A ramp often ends in the middle of a longer piece.
    const boxes = ways.map((w) => box(w.p));
    for (let n = 0; n < this.xy.length / 2; n++) {
      const x = this.xy[n * 2], y = this.xy[n * 2 + 1];
      ways.forEach((w, i) => {
        const b = boxes[i];
        if (x < b[0] - 3 || x > b[2] + 3 || y < b[1] - 3 || y > b[3] + 3 || at[i].some((q) => q.node === n)) return;
        for (let k = 0; k + 3 < w.p.length; k += 2) {
          const dx = w.p[k + 2] - w.p[k], dy = w.p[k + 3] - w.p[k + 1], l = dx * dx + dy * dy || 1;
          const t = ((x - w.p[k]) * dx + (y - w.p[k + 1]) * dy) / l;
          if (t < 0 || t > 1 || Math.hypot(w.p[k] + dx * t - x, w.p[k + 1] + dy * t - y) > 2.5) continue;
          at[i].push({ s: cum[i][k / 2] + t * Math.sqrt(l), node: n });
          return;
        }
      });
    }
    const n = this.xy.length / 2, links: { to: number; len: number }[][] = Array.from({ length: n }, () => []);
    at.forEach((list, way) => {
      list.sort((a, b) => a.s - b.s);
      this.byWay[way] = [];
      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1], b = list[i], len = Math.max(0.5, (b.s - a.s) * unit);
        const span = { a: a.node, b: b.node, len, s: a.s };
        this.byWay[way].push(span);
        links[a.node].push({ to: b.node, len });
        links[b.node].push({ to: a.node, len });
      }
    });
    const land = Array.from({ length: n }, (_, i) => ground(this.xy[i * 2], this.xy[i * 2 + 1]));
    const fixed = links.map((l, i) => l.length < 2 && !open(this.xy[i * 2], this.xy[i * 2 + 1]));
    this.h = land.slice();
    const caps = land.map((_, i) => above(this.xy[i * 2], this.xy[i * 2 + 1]));
    this.away = fixed.map((f) => (f ? 0 : 1e6));
    for (let go = 0, moved = true; moved && go < 200; go++) {
      moved = false;
      links.forEach((l, i) => { for (const { to, len } of l) if (this.away[to] + len < this.away[i] - 0.01) { this.away[i] = this.away[to] + len; moved = true; } });
    }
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
  }

  private node(x: number, y: number): number {
    const gx = Math.round(x / 4), gy = Math.round(y / 4);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++)
      for (const n of this.grid.get(`${gx + i},${gy + j}`) ?? []) if (Math.hypot(this.xy[n * 2] - x, this.xy[n * 2 + 1] - y) < JOIN) return n;
    const id = this.xy.length / 2;
    this.xy.push(x, y);
    const key = `${gx},${gy}`, cell = this.grid.get(key);
    if (cell) cell.push(id); else this.grid.set(key, [id]);
    return id;
  }

  /** How far it is along the bridge to where it ends on land, in metres. */
  toLand(way: number, s: number): number {
    const list = this.byWay[way];
    let q = list[0];
    for (const o of list) if (o.s <= s) q = o;
    const d = Math.min(q.len, Math.max(0, (s - q.s) * this.unit));
    return Math.min(this.away[q.a] + d, this.away[q.b] + q.len - d);
  }
  /** Height of a way at distance s (map units) along it, over ground of height g. */
  height(way: number, s: number, g: number, most = 6): number {
    const list = this.byWay[way];
    let q = list[0];
    for (const o of list) if (o.s <= s) q = o;
    const d = Math.min(q.len, Math.max(0, (s - q.s) * this.unit));
    const line = this.h[q.a] + (this.h[q.b] - this.h[q.a]) * (d / q.len);
    return Math.max(line, g + lift(Math.min(this.away[q.a] + d, this.away[q.b] + q.len - d), most));
  }
}
/**
 * Some bridges float. The map does not say so, and all their decks lie equally low over the water instead of running from shore to shore.
 * To add one, give both ends of the floating part: latitude, longitude, latitude, longitude.
 */
const AFLOAT = [
  [47.6405, -122.275, 47.6405, -122.2438], // SR 520, Seattle
  [47.59, -122.2835, 47.5897, -122.2565], // I-90, Seattle
];
/** Bridges that hang from their towers: where the towers stand, and how high the deck is if the city around does not let one guess. */
const HIGH = [
  [40.707269, -73.998335, 40.704104, -73.994353, 41], // Brooklyn Bridge
  [40.70945, -73.99175, 40.70555, -73.98935, 41], // Manhattan Bridge
  [37.82565, -122.47915, 37.81405, -122.47775, 6], // Golden Gate Bridge
  [42.314459, -83.075675, 42.309887, -83.072719, 47], // Ambassador Bridge
];
export function deckOver(x: number, y: number, unit: number): number {
  const size = EXT * TILES;
  let most = 6;
  for (const [la, lo, lb, lp, h] of HIGH) {
    const ax = mercX(lo) * size, ay = mercY(la) * size, dx = mercX(lp) * size - ax, dy = mercY(lb) * size - ay, l = Math.hypot(dx, dy);
    const along = ((x - ax) * dx + (y - ay) * dy) / l, side = Math.abs((x - ax) * dy - (y - ay) * dx) / l, past = Math.max(0, -along, along - l) * unit;
    if (side * unit < 60) most = Math.max(most, h - past * 0.055);
  }
  return most;
}
/** Between the towers of such a bridge nothing stands in the water. */
export function hangs(x: number, y: number, unit: number): boolean {
  const size = EXT * TILES;
  return HIGH.some(([la, lo, lb, lp]) => {
    const ax = mercX(lo) * size, ay = mercY(la) * size, dx = mercX(lp) * size - ax, dy = mercY(lb) * size - ay, l = Math.hypot(dx, dy), along = ((x - ax) * dx + (y - ay) * dy) / l;
    return along > 0 && along < l && (Math.abs((x - ax) * dy - (y - ay) * dx) / l) * unit < 60;
  });
}
/** How much of a floating bridge there is at a point: 1 on the water, 0 from 350 metres beyond its ends. */
export function afloat(x: number, y: number, unit: number): number {
  const size = EXT * TILES;
  let most = 0;
  for (const [la, lo, lb, lp] of AFLOAT) {
    const ax = mercX(lo) * size, ay = mercY(la) * size, dx = mercX(lp) * size - ax, dy = mercY(lb) * size - ay, l = Math.hypot(dx, dy);
    const along = ((x - ax) * dx + (y - ay) * dy) / l, side = Math.abs((x - ax) * dy - (y - ay) * dx) / l, past = Math.max(0, -along, along - l) * unit;
    if (side * unit < 160) most = Math.max(most, 1 - smooth(0, 350, past));
  }
  return most;
}
const lift = (away: number, most = 6) => Math.min(most, away * (most > 6 ? 0.075 : 0.045));
const box = (p: number[]) => {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0], p[i]); b[1] = Math.min(b[1], p[i + 1]); b[2] = Math.max(b[2], p[i]); b[3] = Math.max(b[3], p[i + 1]); }
  return b;
};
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

/** The bridges of one tile with their heights. Long bridges are followed into the tiles around until they reach land. */
export async function bridgesOf(tx: number, ty: number, unit: number, tiles: MapTiles, elev: Elevation, ground: (x: number, y: number) => number, land = ground): Promise<Way[]> {
  const own = await tiles.get(14, tx, ty), mine = own ? waysOf(own, tx, ty, true) : [];
  if (!mine.length) return [];
  const seen = new Set<string>([`${tx}/${ty}`]);
  // A piece may hang together with the rest only through a tile that comes later, so all of them are kept.
  const all = [...mine];
  let ways = all;
  // Follows whatever hangs together with the bridges of this tile, so that the tiles on both sides of an edge see the same bridge.
  for (let go = 0; go < 14; go++) {
    const next = new Set<string>();
    for (const w of ways) for (const i of [0, w.p.length - 2]) for (const o of touching(w.p[i], w.p[i + 1])) if (!seen.has(o)) next.add(o);
    if (!next.size || seen.size > 24) break;
    const more = await Promise.all([...next].map(async (o) => {
      seen.add(o);
      const [x, y] = o.split('/').map(Number), t = await tiles.get(14, x, y).catch(() => null);
      return t ? waysOf(t, x, y, true) : [];
    }));
    all.push(...more.flat());
    ways = connected(all, mine.length);
  }
  // Always in the same order, so that every tile works out exactly the same heights.
  ways.sort((a, b) => { for (let i = 0; i < Math.min(a.p.length, b.p.length); i++) if (a.p[i] !== b.p[i]) return a.p[i] - b.p[i]; return a.p.length - b.p.length || a.rank - b.rank; });
  const size = EXT * TILES;
  await Promise.all(ways.flatMap((w) => [0, w.p.length - 2].map((i) => elev.need(w.p[i] / size, w.p[i + 1] / size, w.p[i] / size, w.p[i + 1] / size))));
  const net = new BridgeNet(ways, unit, (x, y) => elev.at(x / size, y / size, 1.6), (x, y) => touching(x, y).some((o) => !seen.has(o)), (x, y) => deckOver(x, y, unit));
  const places = mine.map((w) => ways.indexOf(w));
  mine.forEach((w, n) => {
    const i = places[n];
    w.p = finer(w.p, 10 / unit);
    w.y = lengths(w.p).map((s, k) => {
      const x = w.p[k * 2], y = w.p[k * 2 + 1], g = ground(x, y);
      // Where it ends, it ends exactly on the street as it was built, not on the height that was measured there.
      const y0 = net.height(i, s, g, deckOver(x, y, unit)), end = 1 - smooth(0, 32, net.toLand(i, s));
      return mix(end ? mix(y0, Math.max(land(x, y), y0 - 4), end) : y0, g + 6, afloat(x, y, unit));
    });
  });
  return mine;
}
/** All tiles that a point lies in or on the edge of. */
export function touching(x: number, y: number): string[] {
  const out = new Set<string>();
  for (const a of [-1, 1]) for (const b of [-1, 1]) out.add(`${Math.floor((x + a) / EXT)}/${Math.floor((y + b) / EXT)}`);
  return [...out];
}
/** The ways that hang together with the first few, directly or through others. The first few stay in front. */
export function connected(ways: Way[], first: number): Way[] {
  const boxes = ways.map((w) => box(w.p)), taken = ways.map((_, i) => i < first), todo = ways.slice(0, first).map((_, i) => i);
  const touches = (x: number, y: number, i: number) => {
    const b = boxes[i], p = ways[i].p;
    if (x < b[0] - JOIN || x > b[2] + JOIN || y < b[1] - JOIN || y > b[3] + JOIN) return false;
    for (let k = 0; k + 3 < p.length; k += 2) {
      const dx = p[k + 2] - p[k], dy = p[k + 3] - p[k + 1], t = Math.min(1, Math.max(0, ((x - p[k]) * dx + (y - p[k + 1]) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(p[k] + dx * t - x, p[k + 1] + dy * t - y) < JOIN) return true;
    }
    return false;
  };
  const ends = (i: number) => { const p = ways[i].p; return [[p[0], p[1]], [p[p.length - 2], p[p.length - 1]]]; };
  while (todo.length) {
    const i = todo.pop()!;
    ways.forEach((_, j) => { if (!taken[j] && (ends(i).some(([x, y]) => touches(x, y, j)) || ends(j).some(([x, y]) => touches(x, y, i)))) { taken[j] = true; todo.push(j); } });
  }
  return ways.filter((_, i) => taken[i]);
}
