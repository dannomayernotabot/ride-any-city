import type { VectorTile } from '@mapbox/vector-tile';
import { TILES } from '../shared/geo';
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

export interface Span { a: number; b: number; len: number; way: number; s: number }

/**
 * The map says that something is a bridge but not how high it is. All bridge pieces that touch make one net:
 * where it ends it lies on the ground, in between it runs straight from end to end, and it keeps clear of what is below.
 */
export class BridgeNet {
  private xy: number[] = [];
  private grid = new Map<string, number[]>();
  private spans: Span[] = [];
  private byWay: Span[][] = [];
  private h: number[] = [];
  private away: number[] = [];

  constructor(readonly ways: Way[], private unit: number, ground: (x: number, y: number) => number, open: (x: number, y: number) => boolean) {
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
        const span = { a: a.node, b: b.node, len, way, s: a.s };
        this.spans.push(span);
        this.byWay[way].push(span);
        links[a.node].push({ to: b.node, len });
        links[b.node].push({ to: a.node, len });
      }
    });
    const land = Array.from({ length: n }, (_, i) => ground(this.xy[i * 2], this.xy[i * 2 + 1]));
    const fixed = links.map((l, i) => l.length < 2 && !open(this.xy[i * 2], this.xy[i * 2 + 1]));
    this.h = land.slice();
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
        const v = Math.max(sum / all, land[i] + lift(this.away[i]));
        most = Math.max(most, Math.abs(v - this.h[i]));
        this.h[i] = v;
      });
      if (most < 0.01) break;
    }
  }

  private node(x: number, y: number): number {
    const gx = Math.round(x / 4), gy = Math.round(y / 4);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++)
      for (const n of this.grid.get(`${gx + i},${gy + j}`) ?? []) if (Math.hypot(this.xy[n * 2] - x, this.xy[n * 2 + 1] - y) < 3) return n;
    const id = this.xy.length / 2;
    this.xy.push(x, y);
    const key = `${gx},${gy}`, cell = this.grid.get(key);
    if (cell) cell.push(id); else this.grid.set(key, [id]);
    return id;
  }

  /** Height of a way at distance s (map units) along it, over ground of height g. */
  height(way: number, s: number, g: number): number {
    const list = this.byWay[way];
    let q = list[0];
    for (const o of list) if (o.s <= s) q = o;
    const d = Math.min(q.len, Math.max(0, (s - q.s) * this.unit));
    const line = this.h[q.a] + (this.h[q.b] - this.h[q.a]) * (d / q.len);
    return Math.max(line, g + lift(Math.min(this.away[q.a] + d, this.away[q.b] + q.len - d)));
  }
}
const lift = (away: number) => Math.min(6, away * 0.045);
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
export async function bridgesOf(tx: number, ty: number, unit: number, tiles: MapTiles, elev: Elevation, ground: (x: number, y: number) => number): Promise<Way[]> {
  const own = await tiles.get(14, tx, ty), mine = own ? waysOf(own, tx, ty, true) : [];
  if (!mine.length) return [];
  const seen = new Set<string>([`${tx}/${ty}`]), ways = [...mine];
  const add = async (x: number, y: number) => {
    seen.add(`${x}/${y}`);
    const t = await tiles.get(14, x, y).catch(() => null);
    if (t) ways.push(...waysOf(t, x, y, true));
  };
  const near: Promise<void>[] = [];
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) near.push(add(tx + i, ty + j));
  await Promise.all(near);
  for (let go = 0; go < 10; go++) {
    const next = new Set<string>();
    for (const w of ways) for (const i of [0, w.p.length - 2]) {
      const o = beyond(w.p[i], w.p[i + 1]);
      if (o && !seen.has(o)) next.add(o);
    }
    if (!next.size || seen.size > 24) break;
    await Promise.all([...next].map((k) => add(Number(k.split('/')[0]), Number(k.split('/')[1]))));
  }
  const size = EXT * TILES;
  await Promise.all(ways.flatMap((w) => [0, w.p.length - 2].map((i) => elev.need(w.p[i] / size, w.p[i + 1] / size, w.p[i] / size, w.p[i + 1] / size))));
  const net = new BridgeNet(ways, unit, (x, y) => elev.at(x / size, y / size), (x, y) => { const o = beyond(x, y); return !!o && !seen.has(o); });
  mine.forEach((w, i) => {
    w.p = finer(w.p, 10 / unit);
    w.y = lengths(w.p).map((s, k) => net.height(i, s, ground(w.p[k * 2], w.p[k * 2 + 1])));
  });
  return mine;
}
/** The tile on the other side, for a point that lies on the edge of its tile. */
function beyond(x: number, y: number): string | null {
  const tx = Math.floor(x / EXT), ty = Math.floor(y / EXT), a = x - tx * EXT, b = y - ty * EXT;
  // A point on an edge belongs to either side, so both are looked at.
  if (a < 1) return `${tx - 1}/${ty}`;
  if (a > EXT - 1) return `${tx + 1}/${ty}`;
  if (b < 1) return `${tx}/${ty - 1}`;
  if (b > EXT - 1) return `${tx}/${ty + 1}`;
  return null;
}
