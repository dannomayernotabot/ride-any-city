import { clamp, hash } from '../shared/geo';
import type { Region } from '../shared/region';
import { forFeet, RISE, THING } from '../shared/types';
import { shopAt, type Sight, type Unit, type Wall } from './buildings';
import { GRASS, type Ground, HOUSE, LAWN, type Mask, PAINT, ROAD, SLABS, type Surf, WATER, within } from './geom';
import type { Near as Lanes } from './kerbs';
import type { Walk } from './lots';
import { Pieces, RAIL } from './ways';
import { type Line, type Props, SLAB_GREY, spot, yawOf, YELLOW } from './streets';

// What stands before the houses: the tables of cafés (benches in the snow), lamps on the walls of lanes that have no sidewalk, and parked bikes.

/** A café entrance and the span of its windows, in metres along the wall. */
export interface Door { w: Wall; u: Unit }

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

/** The same strips of ground keep out both parked cars and meadow grass. */
export class Access {
  readonly strips: Walk[] = [];
  private pieces?: Pieces;
  constructor(private lines: Line[], private g: Ground, private mask: Mask, readonly walk: Surf, private lanes: Lanes, private mark: Surf) {}

  pave(x: number, z: number, u: number, v: number, half: number, link = false) {
    this.strips.push({ p: [x, z, u, v], half });
    const len = Math.hypot(u - x, v - z), dx = (u - x) / len, dz = (v - z) / len, a = -dz * half, b = dx * half;
    const poly = [x + a, z + b, x - a, z - b, u - a, v - b, u + a, v + b];
    this.g.path(this.walk, poly, SLAB_GREY, SLABS, link ? .034 : .036, { x, z, dx, dz });
    // Use the road markings layer at a crossing so the asphalt can't hide it from above.
    if (link) for (const [lane] of this.lanes.at(poly)) {
      const slab = within(poly, lane.poly);
      if (slab.length >= 6) this.g.path(this.mark, slab, SLAB_GREY, SLABS, RISE.road + .006, { x, z, dx, dz });
    }
    this.mask.fill([poly], ROAD);
  }

  private clear(x: number, z: number, u: number, v: number, d = Math.hypot(u - x, v - z)) {
    for (let s = .5; s < d; s += .6) for (const side of [-.7, 0, .7]) {
      const a = x + ((u - x) * s - (v - z) * side) / d, b = z + ((v - z) * s + (u - x) * side) / d;
      if (this.mask.at(a, b) & (HOUSE | WATER)) return false;
    }
    return true;
  }

  /** Closest point on a walk we can actually reach, or on the lane serving a stop. */
  private nearest(x: number, z: number, reach: number, lane = false) {
    this.pieces ??= new Pieces(this.lines, 0, 32);
    const near = this.pieces.along(x - reach, z - reach, x + reach, z + reach);
    let end;
    for (let i = 0; i < near.length; i += 2) {
      const l = this.lines[near[i]], j = near[i + 1];
      if (!!l.rank !== lane || l.tunnel || l.rank === RAIL || l.dirt && lane) continue;
      const a = l.p[j], b = l.p[j + 1], dx = l.p[j + 2] - a, dz = l.p[j + 3] - b;
      const t = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const u = a + dx * t, v = b + dz * t, d = Math.hypot(u - x, v - z);
      if (d >= reach || !dx && !dz) continue;
      if (this.clear(x, z, u, v, d)) {
        const len = Math.hypot(dx, dz);
        end = { u, v, d, dx: dx / len, dz: dz / len, l }; reach = d;
      }
    }
    return end;
  }
  connect(x: number, z: number, reach: number) {
    const end = this.nearest(x, z, reach);
    if (end && end.d > end.l.half) this.pave(x, z, end.u, end.v, .95, true);
  }

  stops(sights: Sight[], paved: (x: number, z: number) => boolean, onRoad: (x: number, z: number) => boolean) {
    const pads = new Near();
    const row: { x: number; z: number; dx: number; dz: number; ahead: boolean; behind: boolean }[] = [];
    for (const { x, z, cls, sub } of sights) {
      if (cls !== 'bus' && sub !== 'bus_stop' && sub !== 'bus_station') continue;
      this.strips.push({ p: [x, z, x, z], half: 2.5 });
      if (!paved(x, z) || pads.hit(x, z, 0)) continue;
      const lane = this.nearest(x, z, 11, true);
      if (!lane || lane.l.rank !== 1) continue;
      const { dx, dz, u, v, d, l } = lane, side = (z - v) * dx < (x - u) * dz ? -1 : 1;
      // A street stop can fall in the mouth of a driveway. A bus can't board across it.
      if (d < l.half && [0, l.p.length - 2].some(i => Math.hypot(l.p[i] - x, l.p[i + 1] - z) < 12 && onRoad(l.p[i], l.p[i + 1]))) continue;
      // A twelve metre boarding edge along the aisle, from the kerb back past the shelter.
      const half = Math.max(1.8, (d - l.half + 1.7) / 2), off = side * (l.half + half);
      const a = u - dz * off, b = v + dx * off;
      this.pave(a - 6 * dx, b - 6 * dz, a + 6 * dx, b + 6 * dz, half);
      const edge = (t: number, w: number) => [u + dx * t - dz * side * (l.half + w), v + dz * t + dx * side * (l.half + w)];
      this.g.drape(this.walk, [...edge(-6, .1), ...edge(6, .1), ...edge(6, .22), ...edge(-6, .22)], YELLOW, PAINT, .042);
      pads.add(x, z, 4);
      // A row of terminal platforms shares a walk to the exits at either end.
      const pad = { x: a, z: b, dx, dz, ahead: false, behind: false };
      for (const p of row) {
        const r = p.x - a, t = p.z - b, gap = Math.hypot(r, t);
        if (gap < 4 || gap > 27 || Math.abs(r * dz - t * dx) > 2 || Math.abs(r * p.dz - t * p.dx) > 2) continue;
        if (!this.clear(a, b, p.x, p.z, gap)) continue;
        if (gap > 12) this.pave(a, b, p.x, p.z, .95, true);
        pad[r * dx + t * dz > 0 ? 'ahead' : 'behind'] = true;
        p[r * p.dx + t * p.dz > 0 ? 'behind' : 'ahead'] = true;
      }
      row.push(pad);
    }
    for (const p of row) if (!p.ahead || !p.behind) this.connect(p.x, p.z, 60);
  }
}

export function outside(lines: Line[], doors: Door[], walls: Wall[], g: Ground, mask: Mask, region: Region, onRoad: (x: number, z: number) => boolean, out: Props, x0: number, z0: number, seed: number, access: Access) {
  const { terrace, bikes } = region.street, full = new Near(), feet = new Near(), lit = new Near(), lanes = lines.filter((l) => forFeet(l) && !l.dirt && !l.steps);
  for (let i = 0; i < out.posts.length; i += 4) full.add(out.posts[i] - x0, out.posts[i + 1] - z0, out.posts[i + 2]);
  for (let i = 0; i < out.lamps.length; i += 5) lit.add(out.lamps[i] - x0, out.lamps[i + 2] - z0, 0);
  for (const l of lanes) for (let s = 0; s <= l.len; s += 2) { const q = spot(l, s); feet.add(q.x, q.z, 0); }
  const inside = (x: number, z: number) => x > 0 && z > 0 && x < g.size && z < g.size;
  const walk = (x: number, z: number) => { for (const l of [2, 5]) if (onRoad(x + l, z) || onRoad(x - l, z) || onRoad(x, z + l) || onRoad(x, z - l)) return RISE.walk; return RISE.foot; };
  const put = (t: { id: number; r: number; h: number }, x: number, z: number, turn: number, r: number, up: number) => { out.things.push(x + x0, g.height(x, z) + up, z + z0, turn, t.id, r); };
  const block = (x: number, z: number, r: number, h: number) => { out.posts.push(x + x0, z + z0, r, h); full.add(x, z, r); };

  const service = new Near();
  if (doors.length) for (const l of lines) if (l.rank === 1) for (let s = 0; s < l.len + 1; s++) {
    const q = spot(l, Math.min(s, l.len)); service.add(q.x, q.z, l.half);
  }
  /** Whether a pavement lies here, also where it goes on to the wall beyond the width of its street. For the benches that stand there in winter. */
  const paved = (x: number, z: number) => (mask.at(x, z) & ROAD) !== 0;
  const blocked = (x: number, z: number) => !inside(x, z) || mask.at(x, z) & (HOUSE | WATER) || onRoad(x, z) || service.hit(x, z, 0.65);
  // Tables. Those along the wall have none but the awning over them, the next rows have parasols. Who walks by still has room.
  for (const { w, u: { door: at, wide, mid } } of doors) {
    const r = (k: number) => hash(Math.round((w.ax + x0) * 10) + k, Math.round((w.az + z0) * 10), Math.round(at * 10)), tx = (w.bx - w.ax) / w.len, tz = (w.bz - w.az) / w.len, p = (t: number, o: number) => ({ x: w.ax + tx * t + w.nx * o, z: w.az + tz * t + w.nz * o });
    if (region.snow) {
      // Nobody eats outside in the snow. The tables are put away, and one door in three has a bench by the wall, its back to the shop and clear of every door.
      // All its feet stand on the pavement or none does, and it does not reach past the corner of the house.
      if (r(1) > 1 / 3) continue;
      const t = [1.95, -1.95, 2.6, -2.6, 3.4, -3.4].map((d) => at + d).find((t) => t > 1.5 && t < w.len - 1.5 && !(w.units ?? []).some((u) => u && Math.abs(t - u.door) < 1.75)
        && [-0.8, 0, 0.8].every((e) => { const q = p(t + e, 0.5), step = p(t + e, 1.9); return !full.hit(q.x, q.z, 0.35) && !feet.hit(q.x, q.z, 1.7) && !blocked(q.x, q.z) && !blocked(step.x, step.z); })
        && [-0.9, 0.9].every((e) => [0.2, 0.8].every((o) => paved(p(t + e, o).x, p(t + e, o).z) === paved(p(t, 0.5).x, p(t, 0.5).z))));
      if (t === undefined) continue;
      const q = p(t, 0.5);
      put(THING.bench, q.x, q.z, yawOf(w.nx, w.nz), r(9), paved(q.x, q.z) ? RISE.walk : walk(q.x, q.z));
      for (const e of [-0.6, 0, 0.6]) { const o = p(t + e, 0.5); block(o.x, o.z, THING.bench.r, THING.bench.h); }
      continue;
    }
    if (r(1) > terrace) continue;
    let room = 0; for (let o = 0.6; o < 12; o += 0.4) { const q = p(at, o); if (blocked(q.x, q.z)) break; room = o; }
    if (room < 2.7) continue;
    const half = Math.min(3.6, wide / 2 - 0.65), rows = [0.72, ...(room > 5 ? [2.5] : []), ...(room > 8.5 ? [5.1] : [])], up = walk(p(at, 1).x, p(at, 1).z);
    let left = mid - wide / 2, right = mid + wide / 2, depth = 0;
    rows.forEach((o, row) => { for (let t = mid - half; t <= mid + half; t += row ? 2.5 : 1.9) {
      // The door stays free.
      if (t < 0.7 || t > w.len - 0.7 || w.units?.some((u) => u && Math.abs(t - u.door) < 1.65)) continue;
      const q = p(t, o); if (full.hit(q.x, q.z, row ? 0.75 : 0.55) || feet.hit(q.x, q.z, row ? 2.3 : 1.7) || blocked(q.x, q.z)) continue;
      put(row ? THING.cafe : THING.table, q.x, q.z, yawOf(w.nx, w.nz) + (r(5 + Math.round(t * 3)) - 0.5) * 0.25, r(9), up);
      block(q.x, q.z, 0.62, 1);
      // Chair backs reach .94 m, parasols 1.2 m. Leave another half metre.
      const pad = row ? 1.75 : 1.5;
      left = Math.min(left, t - pad); right = Math.max(right, t + pad); depth = Math.max(depth, o + pad);
    } });
    if (depth) {
      const a = p(left, depth / 2), b = p(right, depth / 2), door = p(at, depth - .3);
      // The grass map sees ground under buildings too. Mow behind the glass
      // so blades rooted indoors can't lean through the door.
      if (mask.at(door.x, door.z) & LAWN) {
        const edge = (t: number, d: number) => { const q = p(t, d); return [q.x, q.z]; };
        const l = Math.max(0, left - 2), h = Math.min(w.len, right + 2);
        g.drape(access.walk, [...edge(l, -2), ...edge(h, -2), ...edge(h, depth + 1), ...edge(l, depth + 1)], 0x788c54, GRASS, .033);
      }
      access.pave(a.x, a.z, b.x, b.z, depth / 2);
      access.connect(door.x, door.z, 12);
    }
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
      const u = shopAt(best, at);
      out.lamps.push(x + best.nx * 0.02 + x0, u ? Math.min(u.board + 0.7, u.clear - 0.15) : best.y + Math.min(3.9, best.h - 0.5), z + best.nz * 0.02 + z0, yawOf(best.nx, best.nz), 1);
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
