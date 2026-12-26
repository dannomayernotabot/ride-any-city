import { clamp } from '../shared/geo';
import type { Road, TileData } from '../shared/types';
import { BUSY, forFeet } from '../shared/types';
import type { World } from '../world';

export interface Path { gone?: boolean; road: Road; len: number; /** How far along each bend lies. */ s: number[]; bank?: Float32Array }
/** Keep both limits of a lower walk. Offsetting the centre line by its own normal
 * would cut across the steps on a bend or through the foot of a staircase. */
export function promenade(a: Float32Array, x: number, z: number): Path {
  const pts = new Float32Array(a.length / 2), bank = new Float32Array(a.length / 6 * 4), s = [0];
  for (let i = 0, k = 0, b = 0; i < a.length; i += 6, k += 3, b += 4) {
    const dx = a[i] - a[i + 3], dz = a[i + 2] - a[i + 4], w = Math.hypot(dx, dz);
    pts[k] = x + a[i] - dx / 2; pts[k + 1] = a[i + 1]; pts[k + 2] = z + a[i + 2] - dz / 2;
    bank[b] = dx / w; bank[b + 1] = dz / w; bank[b + 2] = w / 2; bank[b + 3] = a[i + 5];
    if (k) s.push(s.at(-1)! + Math.hypot(pts[k] - pts[k - 3], pts[k + 2] - pts[k - 1]));
  }
  return { road: { pts, rank: 0, half: 1, walk: 0, verge: 0, oneway: 0, bridge: false }, bank, s, len: s.at(-1)! };
}
export const yawTo = (dx: number, dz: number) => Math.atan2(dx, -dz);
export const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** How far somebody turns in a moment who wants to look from a to b, and how far their feet go for it. */
export const pivot = (a: number, b: number, dt: number, keen = 5): [number, number] => { const by = clamp(turnTo(a, b) * Math.min(1, dt * keen), -2.6 * dt, 2.6 * dt); return [by, Math.abs(by) > 0.4 * dt ? Math.abs(by) * 0.24 : 0]; };
/** Where people walk, measured from the middle of the street: on the sidewalk, or all over a street that has no cars. */
export const band = (r: Road): [number, number] => (r.rank ? [r.half + r.verge + 0.4, r.half + r.walk - 0.35] : [0.4 - r.half, r.half - 0.4]);
export const sideOf = (r: Road, off: number) => (r.rank ? Math.sign(off) || 1 : 1);

/** The streets around the rider as those see them who move along them. */
export class Streets {
  /** Those near enough for cars, and for people. */ close: Path[] = []; walks: Path[] = []; banks: Path[] = [];
  private routes = new Map<TileData, { paths: Path[]; ends: Map<number, [Path, number][]> }>(); private seen = -1; private wait = 0;
  constructor(readonly world: World) {}
  /** Learns what has been loaded. Gives back what became of each path, or null if nothing has changed. */
  learn(): ((p: Path) => Path | null) | null {
    if (this.seen === this.world.version) return null;
    this.seen = this.world.version;
    let changed = false;
    const kept = new Map<Path, Path>();
    for (const { data } of this.world.tiles.values()) if (!data.lod && !this.routes.has(data)) { this.routes.set(data, this.measure(data)); changed = true; }
    for (const [tile, { paths }] of this.routes) {
      const now = this.world.tiles.get(tile.key)?.data;
      if (now === tile) continue;
      const next = now && this.routes.get(now);
      for (const p of paths) {
        p.gone = true;
        // Rebuilding the houses needn't empty an unchanged crossing. Match from
        // the first bend, allowing the new survey to correct the ground height.
        if (!next) continue;
        const a = p.road, v = a.pts;
        for (const [q, end] of next.ends.get(this.cell(v[0], v[2])) ?? []) {
          const b = q.road;
          if (!end && !!p.bank === !!q.bank && a.rank === b.rank && a.oneway === b.oneway && a.half === b.half && a.walk === b.walk && a.verge === b.verge &&
            v.length === b.pts.length && v.every((x, i) => i % 3 === 1 || x === b.pts[i])) { kept.set(p, q); break; }
        }
      }
      this.routes.delete(tile); changed = true;
    }
    if (!changed) return null;
    this.wait = 0;
    return (p) => p.gone ? kept.get(p) ?? null : p;
  }
  /** Measure the streets and index their ends just once for each square. */
  private measure(tile: TileData) {
    const paths = tile.promenades?.map(a => promenade(a, tile.x, tile.z)).filter(p => p.len >= 4) ?? [], ends = new Map<number, [Path, number][]>();
    for (const road of tile.roads) {
      if (road.rank < 2 && !forFeet(road)) continue;
      const s = [0], p = road.pts;
      for (let i = 3; i < p.length; i += 3) s.push(s[s.length - 1] + Math.hypot(p[i] - p[i - 3], p[i + 2] - p[i - 1]));
      const path = { road, s, len: s[s.length - 1] };
      if (path.len < 4) continue;
      paths.push(path);
    }
    for (const path of paths) {
      const p = path.road.pts;
      for (const e of [0, 1]) { const i = e ? p.length - 3 : 0, k = this.cell(p[i], p[i + 2]), l = ends.get(k); if (l) l.push([path, e]); else ends.set(k, [[path, e]]); }
    }
    return { paths, ends };
  }
  /** Once a second: which streets are near. Says whether it has looked. */
  around(dt: number, x: number, z: number): boolean {
    if ((this.wait -= dt) > 0) return false;
    this.wait = 1;
    const near = (p: Path, r: number) => { const a = p.road.pts; for (let i = 0; i < a.length; i += 3) if ((a[i] - x) ** 2 + (a[i + 2] - z) ** 2 < r * r) return true; return false; };
    this.close = []; this.banks = [];
    for (const { paths } of this.routes.values()) for (const p of paths) if (near(p, 260)) (p.bank ? this.banks : this.close).push(p);
    this.walks = this.close.filter((p) => !((p.road.rank && p.road.walk < 0.9) || p.road.bridge) && near(p, 130));
    return true;
  }
  private cell = (x: number, z: number) => Math.round(x / 6) * 65536 + Math.round(z / 6);
  at(p: Path, s: number, off: number, steps = false): { x: number; y: number; z: number; dx: number; dz: number } {
    let i = 1;
    if (p.bank) {
      let end = p.s.length - 1;
      while (i < end) { const mid = (i + end) >> 1; if (p.s[mid] < s) i = mid + 1; else end = mid; }
    }
    while (i < p.s.length - 1 && p.s[i] < s) i++;
    const a = p.road.pts, o = i * 3 - 3, l = p.s[i] - p.s[i - 1] || 1, t = clamp((s - p.s[i - 1]) / l, -0.5, 1.5), dx = (a[o + 3] - a[o]) / l, dz = (a[o + 5] - a[o + 2]) / l;
    if (p.bank) {
      const b = p.bank, k = (i - 1) * 4, left = b[k + 2], right = b[k + 6];
      const u = steps ? left + off : clamp(off, .44 - left, left - .44), v = steps ? right + off : clamp(off, .44 - right, right - .44);
      const x = a[o] + dx * t * l + b[k] * u * (1 - t) + b[k + 4] * v * t;
      const z = a[o + 2] + dz * t * l + b[k + 1] * u * (1 - t) + b[k + 5] * v * t;
      return { x, y: this.world.land(x, z), z, dx, dz };
    }
    return { x: a[o] + dx * t * l - dz * off, y: a[o + 1] + (a[o + 4] - a[o + 1]) * t, z: a[o + 2] + dz * t * l + dx * off, dx, dz };
  }
  /** What goes on from the end of a street, with the way one would drive it and how sharp the turn is, to the left below 0. */
  next(p: Path, dir: number): { p: Path; dir: number; turn: number }[] {
    const e = dir > 0 ? p.road.pts.length - 3 : 0, x = p.road.pts[e], z = p.road.pts[e + 2], here = this.at(p, dir > 0 ? p.len : 0, 0), out: { p: Path; dir: number; turn: number }[] = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const { ends } of this.routes.values()) for (const [q, end] of ends.get(this.cell(x + i * 6, z + j * 6)) ?? []) {
      if (q === p || !!q.bank !== !!p.bank) continue;
      const o = end ? q.road.pts.length - 3 : 0; if (Math.hypot(q.road.pts[o] - x, q.road.pts[o + 2] - z) > (p.bank ? .25 : 5)) continue;
      const a = this.at(q, end ? q.len : 0, 0), k = end ? -1 : 1; out.push({ p: q, dir: k, turn: turnTo(yawTo(here.dx * dir, here.dz * dir), yawTo(a.dx * k, a.dz * k)) });
    }
    return out;
  }
  /** How many shops are close by. */
  bustle(x: number, z: number): number {
    const d = this.world.tile(x, z)?.data, at = (v: number) => clamp(Math.floor((v / d!.size) * BUSY), 0, BUSY - 1);
    return d ? d.busy[at(z - d.z) * BUSY + at(x - d.x)] / 2 : 0;
  }
  paved(r: Road, x: number, z: number) { return this.world.onWalk(r, x, z); }
  ground(x: number, z: number) { return this.world.land(x, z) + this.world.rise(x, z); }
}
