import { hash } from '../shared/geo';
import type { Region } from '../shared/region';
import { forFeet, RISE, THING } from '../shared/types';
import type { Wall } from './buildings';
import { type Ground, HOUSE, type Mask, WATER } from './geom';
import { type Line, type Props, spot, yawOf } from './streets';

// What stands before the houses: the tables of cafés, lamps on the walls of lanes that have no sidewalk, and parked bikes.

/** Where a shop is on its wall, in metres along it. table: people sit there to eat and drink. */
export interface Door { w: Wall; at: number; wide: number; table: boolean }

/** Points in the plane, to ask quickly what is near. */
export class Near {
  private cells = new Map<number, number[]>();
  private id(x: number, z: number) { return Math.floor(x / 8) * 4096 + Math.floor(z / 8); }
  add(x: number, z: number, r: number) { const k = this.id(x, z), c = this.cells.get(k); if (c) c.push(x, z, r); else this.cells.set(k, [x, z, r]); }
  /** Whether something lies closer than so many metres to the edge of what is there. At most four. */
  hit(x: number, z: number, pad: number): boolean {
    for (const a of [-4, 4]) for (const b of [-4, 4]) { const c = this.cells.get(this.id(x + a, z + b)); if (c) for (let i = 0; i < c.length; i += 3) if (Math.hypot(c[i] - x, c[i + 1] - z) < c[i + 2] + pad) return true; }
    return false;
  }
}

export function outside(lines: Line[], doors: Door[], walls: Wall[], g: Ground, mask: Mask, region: Region, onRoad: (x: number, z: number) => boolean, out: Props, x0: number, z0: number, seed: number) {
  const { terrace, bikes } = region.street, full = new Near(), feet = new Near(), lit = new Near(), lanes = lines.filter((l) => forFeet(l) && !l.dirt && !l.steps);
  for (let i = 0; i < out.posts.length; i += 4) full.add(out.posts[i] - x0, out.posts[i + 1] - z0, out.posts[i + 2]);
  for (let i = 0; i < out.lamps.length; i += 5) lit.add(out.lamps[i] - x0, out.lamps[i + 2] - z0, 0);
  for (const l of lanes) for (let s = 0; s <= l.len; s += 2) { const q = spot(l, s); feet.add(q.x, q.z, 0); }
  const inside = (x: number, z: number) => x > 0 && z > 0 && x < g.size && z < g.size;
  const walk = (x: number, z: number) => { for (const l of [2, 5]) if (onRoad(x + l, z) || onRoad(x - l, z) || onRoad(x, z + l) || onRoad(x, z - l)) return RISE.walk; return RISE.foot; };
  const put = (t: { id: number; r: number; h: number }, x: number, z: number, turn: number, r: number, up: number) => { out.things.push(x + x0, g.height(x, z) + up, z + z0, turn, t.id, r); };
  const block = (x: number, z: number, r: number, h: number) => { out.posts.push(x + x0, z + z0, r, h); full.add(x, z, r); };

  const service = new Near();
  if (doors.some((d) => d.table)) for (const l of lines) if (l.rank === 1) for (let s = 0; s < l.len + 1; s++) {
    const q = spot(l, Math.min(s, l.len)); service.add(q.x, q.z, l.half);
  }
  const blocked = (x: number, z: number) => !inside(x, z) || mask.at(x, z) & (HOUSE | WATER) || onRoad(x, z) || service.hit(x, z, 0.65);
  // Tables. Those along the wall have none but the awning over them, the next rows have parasols. Who walks by still has room.
  for (const { w, at, wide, table } of doors) {
    if (!table) continue;
    const r = (k: number) => hash(Math.round((w.ax + x0) * 10) + k, Math.round((w.az + z0) * 10), Math.round(at * 10)), tx = (w.bx - w.ax) / w.len, tz = (w.bz - w.az) / w.len, p = (t: number, o: number) => ({ x: w.ax + tx * t + w.nx * o, z: w.az + tz * t + w.nz * o });
    if (r(1) > terrace) continue;
    let room = 0; for (let o = 0.6; o < 12; o += 0.4) { const q = p(at, o); if (blocked(q.x, q.z)) break; room = o; }
    if (room < 2.7) continue;
    const half = Math.min(3.6, Math.max(1.9, wide * 0.75)), rows = [0.72, ...(room > 5 ? [2.5] : []), ...(room > 8.5 ? [5.1] : [])], up = walk(p(at, 1).x, p(at, 1).z);
    rows.forEach((o, row) => { for (let t = at - half; t <= at + half; t += row ? 2.5 : 1.9) {
      // The door stays free.
      if (t < 0.7 || t > w.len - 0.7 || (w.entries ? w.entries.some((u) => Math.abs(t - u) < 1.65) : !row && Math.abs(t - at) < 0.7)) continue;
      const q = p(t, o); if (full.hit(q.x, q.z, row ? 0.75 : 0.55) || feet.hit(q.x, q.z, row ? 2.3 : 1.7) || blocked(q.x, q.z)) continue;
      put(row ? THING.cafe : THING.table, q.x, q.z, yawOf(w.nx, w.nz) + (r(5 + Math.round(t * 3)) - 0.5) * 0.25, r(9), up);
      block(q.x, q.z, 0.62, 1);
    } });
  }

  // Lamps on the walls of lanes.
  const C = 16, id = (x: number, z: number) => Math.floor(x / C) * 4096 + Math.floor(z / C), fronts = new Map<number, Wall[]>(), narrow = lines.filter((l) => l.rank > 0 && l.rank < 4 && !l.walk && !l.dirt && l.half < 4);
  if (lanes.length + narrow.length) for (const w of walls) if (w.h > 3.6 && w.len > 1.6) for (let t = 0, last = -1; t <= w.len; t += Math.min(8, w.len / 2)) { const k = id(w.ax + ((w.bx - w.ax) * t) / w.len, w.az + ((w.bz - w.az) * t) / w.len); if (k === last) continue; last = k; const c = fronts.get(k); if (c) c.push(w); else fronts.set(k, [w]); }
  for (const l of [...lanes, ...narrow]) for (let s = 5, n = 0; s < l.len; s += 9, n++) {
    const q = spot(l, s);
    if (!inside(q.x, q.z) || lit.hit(q.x, q.z, 3.99) || lit.hit(q.x + q.dx * 8, q.z + q.dz * 8, 3.9) || lit.hit(q.x - q.dx * 8, q.z - q.dz * 8, 3.9)) continue;
    let best: Wall | null = null, far = 9, at = 0; const want = n % 2 ? 1 : -1;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const w of fronts.get(id(q.x + i * C, q.z + j * C)) ?? []) {
      const d = (q.x - w.ax) * w.nx + (q.z - w.az) * w.nz, t = ((q.x - w.ax) * (w.bx - w.ax) + (q.z - w.az) * (w.bz - w.az)) / w.len, across = w.nx * -q.dz + w.nz * q.dx;
      // Lamps take turns on both sides if there are walls on both.
      const cost = d + (across * want < 0 ? 0 : 2.5); if (d > 0.4 && t > 0.3 && t < w.len - 0.3 && Math.abs(across) > 0.7 && cost < far) { far = cost; best = w; at = t; }
    }
    if (best) {
      const x = best.ax + ((best.bx - best.ax) * at) / best.len, z = best.az + ((best.bz - best.az) * at) / best.len;
      out.lamps.push(x + best.nx * 0.02 + x0, best.board ? Math.min(best.board + 0.7, best.y + best.h - 0.5) : best.y + Math.min(3.9, best.h - 0.5), z + best.nz * 0.02 + z0, yawOf(best.nx, best.nz), 1);
      lit.add(q.x, q.z, 0);
    } else if (!l.rank) {
      // On a square: a post at the edge of the way. There are none in parks, where no house is near.
      const o = want * (l.half + 0.3), e = spot(l, s, o); let town = false;
      for (let a = 0; a < 6.2 && !town; a += 0.785) town = (mask.at(q.x + Math.cos(a) * 24, q.z + Math.sin(a) * 24) & HOUSE) !== 0;
      if (!town || !inside(e.x, e.z) || onRoad(e.x, e.z) || mask.at(e.x, e.z) & (HOUSE | WATER) || full.hit(e.x, e.z, 0.5)) continue;
      out.lamps.push(e.x + x0, g.height(e.x, e.z), e.z + z0, yawOf(e.dz * want, -e.dx * want), 0); block(e.x, e.z, 0.17, 9); lit.add(q.x, q.z, 0);
    }
  }

  // Bikes: along the kerb where there is nothing else, in some countries in every street.
  if (bikes > 0) lines.forEach((l, n) => {
    const foot = forFeet(l) && !l.dirt && !l.steps;
    if (!foot && (l.rank < 2 || l.rank > 4 || l.walk < 1.4 || l.verge)) return;
    for (const side of [-1, 1]) for (let s = 4 + 3 * hash(seed + n, side); s < l.len - 3; s += 4.2) {
      const r = hash(seed + n * 7 + side, Math.round(s * 10), 61), off = side * (foot ? l.half - 0.1 : l.half + 0.42), q = spot(l, s, off);
      if (r > bikes * 0.62 || !inside(q.x, q.z) || l.cross.some((c) => Math.abs(c.s - s) < c.half + 5)) continue;
      const wall = spot(l, s, side * (l.half + (foot ? 6 : l.walk + 3))), ends = [-1.55, -0.5, 0.5, 1.55].map((e) => ({ x: q.x + q.dx * e, z: q.z + q.dz * e }));
      // Where nobody lives nobody leaves a bike.
      if (!(mask.at(wall.x, wall.z) & (HOUSE | WATER)) && r > bikes * 0.2) continue;
      if (ends.some((e) => mask.at(e.x, e.z) & (HOUSE | WATER) || onRoad(e.x, e.z) || full.hit(e.x, e.z, 0.32))) continue;
      put(THING.bikes, q.x, q.z, yawOf(q.dx, q.dz) + (r * 97 % 1 < 0.5 ? 0 : Math.PI), (r * 911) % 1, foot ? RISE.foot : RISE.walk);
      for (const e of [-1.1, 0, 1.1]) block(q.x + q.dx * e, q.z + q.dz * e, 0.3, 1);
    }
  });
}
