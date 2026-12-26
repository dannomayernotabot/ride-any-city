import { COLOURS, PARKED, SPACING, paintIndex, parkedSeed } from '../shared/cars';
import { hash } from '../shared/geo';
import { inside } from './geom';
import { type Line, spot, type Spot, type Taken, yawOf } from './streets';
import { Pieces } from './ways';

/** A parking bay is this wide and this deep, in metres. */
const WIDE = 2.7, DEEP = 5.1, GAP = 0.2;
// The back corners are the first to run off the asphalt or into the next aisle.
const depths = [DEEP - 0.3, 0.4, DEEP / 2, 1.5, 3.7], across = [0.3, WIDE - 0.3, WIDE / 2];
export interface Bay { /** The middle of the bay. */ x: number; z: number; /** Which way it points, away from the lane. */ dx: number; dz: number; /** A car stands here, with this number for its kind and colour, or -1. */ car: number; yaw: number }

// A service loop comes back out towards the street. A driveway into a lot can cross the sidewalk too.
function loop(l: Line) {
  if (l.service !== 'driveway' || l.s.length < 4) return false;
  const a = spot(l, 0), b = spot(l, l.len);
  return a.dx * b.dx + a.dz * b.dz < -0.7;
}

// The map may put a point on either line at a crossing. For clipping, keep only
// the bends and ends, with their original distances along the line.
function bends(l: Line) {
  const { p, s } = l;
  if (s.length < 3) return l;
  const keep = [0];
  for (let i = 1; i < s.length - 1; i++) {
    const k = 2 * i, dx = p[k] - p[k - 2], dz = p[k + 1] - p[k - 1], u = p[k + 2] - p[k], v = p[k + 3] - p[k + 1];
    if (Math.abs(dx * v - dz * u) > 1e-7 || dx * u + dz * v <= 0) keep.push(i);
  }
  keep.push(s.length - 1);
  return keep.length === s.length ? l : { ...l, p: keep.flatMap((i) => [p[2 * i], p[2 * i + 1]]), s: keep.map((i) => s[i]) };
}

// The road test ignores the aisle itself, including the next leg of a turn.
// Stop each inside row where the backs of the two rows would meet.
function turns({ p, s, half }: Line) {
  const gaps: [number, number, number][] = [];
  const last = p.length - 2, end = p[0] === p[last] && p[1] === p[last + 1] ? last + 2 : last;
  for (let i = 2; i < end; i += 2) {
    const j = i === last ? 2 : i + 2, dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], u = p[j] - p[i], v = p[j + 1] - p[i + 1];
    const angle = Math.atan2(dx * v - dz * u, dx * u + dz * v);
    if (Math.abs(angle) < Math.PI / 4) continue;
    // On a hairpin the rows can overlap for most of the shorter leg.
    // Its last bay reaches at most one row depth beyond the end.
    const far = half + GAP + DEEP, shorter = Math.min(s[i / 2] - s[i / 2 - 1], s[j / 2] - s[j / 2 - 1]);
    const side = Math.sign(angle), reach = Math.min(shorter + far, far * Math.tan(Math.abs(angle) / 2));
    gaps.push([side, s[i / 2] - reach, s[i / 2] + reach]);
    if (i === last) gaps.push([side, 0, reach]);
  }
  return gaps;
}

export type Walk = { p: number[]; half: number; steps?: boolean };

/** A path can end at the lane, run alongside it or just catch a corner.
 * Test the actual rectangle against both its axes and the path's normal. */
export class Walks {
  private pieces?: Pieces;
  private paths: Walk[] = [];
  constructor(private lines: Line[], private extra: Walk[] = []) {}
  private index() {
    if (!this.pieces) {
      for (const l of this.lines) if (!l.rank) this.paths.push(bends(l));
      this.paths.push(...this.extra);
      this.pieces = new Pieces(this.paths, 10, 16);
    }
    return this.pieces;
  }
  private hit(x: number, z: number, dx: number, dz: number, long: number, wide: number) {
    const near = this.index().at(x, z);
    for (let i = 0; i < near.length; i += 2) {
      const { p, half } = this.paths[near[i]], j = near[i + 1];
      const ax = p[j] - x, az = p[j + 1] - z, bx = p[j + 2] - x, bz = p[j + 3] - z;
      const a = dx * ax + dz * az, b = dx * bx + dz * bz;
      if (Math.min(a, b) > long + half || Math.max(a, b) < -long - half) continue;
      const c = dx * az - dz * ax, d = dx * bz - dz * bx;
      if (Math.min(c, d) > wide + half || Math.max(c, d) < -wide - half) continue;
      if (Math.abs(a * d - b * c) <= long * Math.abs(d - c) + wide * Math.abs(b - a) + half * Math.hypot(b - a, d - c)) return true;
    }
    return false;
  }

  // Reserve the longest pickup including mirrors and bumpers (parkedBox).
  // Its kind can change at the kerb and in a bay it may stand .03 radians askew.
  car(x: number, z: number, yaw: number) {
    return this.hit(x, z, Math.sin(yaw), -Math.cos(yaw), 2.98, 1.23);
  }
  bay(q: Spot) {
    return this.hit(q.x, q.z, -q.dz, q.dx, 3.02, WIDE / 2 + .06);
  }
  stripe(ax: number, az: number, bx: number, bz: number) {
    const len = Math.hypot(bx - ax, bz - az);
    return this.hit((ax + bx) / 2, (az + bz) / 2, (bx - ax) / len, (bz - az) / len, len / 2, .06);
  }

  /** Only a return drive crossing the walk at steps is a drop-off. A sidewalk
   * across its mouths alone leaves room to park around the bends. */
  dropOff(l: Line) {
    if (!loop(l)) return false;
    const off = l.half + GAP, far = off + DEEP;
    let across = false, steps = false;
    for (let i = 2; i < l.s.length - 1; i++) {
      const k = i * 2, x = l.p[k - 2], z = l.p[k - 1], u = l.p[k], v = l.p[k + 1], len = l.s[i] - l.s[i - 1];
      if (!len) continue;
      const dx = (u - x) / len, dz = (v - z) / len, near = this.index().along(x, z, u, v);
      for (let j = 0; j < near.length; j += 2) {
        const path = this.paths[near[j]], p = path.p, a = near[j + 1];
        if (path.steps === undefined) continue; // Only a mapped crossing identifies a drop-off.
        const ax = p[a] - x, az = p[a + 1] - z, bx = p[a + 2] - x, bz = p[a + 3] - z;
        const c = az * dx - ax * dz, d = bz * dx - bx * dz;
        if (Math.min(c, d) <= -far && Math.max(c, d) >= far) {
          const at = ((bx * dx + bz * dz) * c - (ax * dx + az * dz) * d) / (c - d);
          if (at > DEEP && at < len - DEEP) across = true;
        }
        if (path.steps) for (const side of [-1, 1]) {
          const nx = -dz * side, nz = dx * side;
          if (inside({ ax, az, bx, bz }, [nx, nz, -off, -nx, -nz, far, dx, dz, 0, -dx, -dz, len], -path.half - .05)) steps = true;
        }
      }
    }
    return across && steps;
  }
}

/** Parking bays on both sides of the lanes in a car park, where there is open asphalt beside them. The map knows the lanes, the aerial photo the asphalt.
 * Returns the bays and the lines between them, each from the lane outwards. */
export function baysOf(lines: Line[], open: (x: number, z: number) => boolean, taken: Taken, seed: number, reserved?: (x: number, z: number) => boolean, walks = new Walks(lines)): { bays: Bay[]; marks: [number, number, number, number][] } {
  const displaced: Bay[] = [];
  const bays: Bay[] = [], marks: [number, number, number, number][] = [], full = new Set<number>(), cell = (q: Spot) => Math.floor(q.x / 1.6) * 65536 + Math.floor(q.z / 1.6);
  lines.forEach((l, n) => {
    if (l.rank !== 1 || l.dirt || l.len < 12) return;
    const simple = bends(l);
    if (walks.dropOff(simple)) return;
    const corners = turns(simple);
    for (const side of [-1, 1]) {
      const off = (d: number) => side * (l.half + GAP + d), at = (s: number, d: number) => spot(l, s, off(d));
      const free = (s: number) => {
        for (const d of depths) for (const e of across) {
          const q = at(s + e, d);
          if (full.has(cell(q)) || !open(q.x, q.z) || taken(l, s + e, off(d), 0.3, 1, true)) return false;
        }
        return true;
      };
      const row: { s: number; q: Spot }[] = [], busy = 0.25 + 0.6 * hash(seed + n, side + 5);
      const end = () => {
        let first = true;
        // Two or three free spots are a driveway or a corner, not a row to park in.
        if (row.length > 3) for (const [i, { s, q }] of row.entries()) {
          // Reserve the turn against neighbouring aisles too. Keep the bay numbers
          // so trimming the end doesn't shuffle the rest of the cars.
          for (const d of [0.4, 2, 3.4, DEEP - 0.3]) for (const e of [0.4, WIDE / 2, WIDE - 0.4]) full.add(cell(at(s + e, d)));
          if (reserved?.(q.x, q.z) || (corners.length && corners.some(([dir, a, b]) => dir === side && s < b && s + WIDE > a))) { first = true; continue; }
          const dx = -q.dz * side, dz = q.dx * side, r = hash(seed + n * 7 + side, i), nose = hash(seed + n, i * 3 + side) < 0.78 ? 1 : -1;
          const bay = { x: q.x, z: q.z, dx, dz, car: r < busy ? hash(seed + i, n * 5 + side) : -1, yaw: yawOf(dx * nose, dz * nose) + (hash(seed + i * 3, n + side) - 0.5) * 0.06 };
          // Allow for a pickup overhanging the paint, even in a vacant bay.
          if (walks.bay(q)) {
            if (bay.car >= 0) displaced.push(bay);
            first = true; continue;
          }
          bays.push(bay);
          for (const e of first ? [0, WIDE] : [WIDE]) {
            const a = at(s + e, 0), b = at(s + e, DEEP);
            // On a straight aisle the bay test already covers both stripes.
            if (simple.s.length === 2 || !walks.stripe(a.x, a.z, b.x, b.z)) marks.push([a.x, a.z, b.x, b.z]);
          }
          first = false;
        }
        row.length = 0;
      };
      for (let s = 1; s + WIDE < l.len - 1; s += WIDE) {
        if (!free(s)) { end(); continue; }
        const q = at(s + WIDE / 2, DEEP / 2);
        // Neighbours share cells even on a straight row. On a bend their centres come too close.
        if (!row.some((b) => (q.x - b.q.x) ** 2 + (q.z - b.q.z) ** 2 < 2.4 ** 2)) row.push({ s, q });
        else end();
      }
      end();
    }
  });
  // The nearest free space may be one row over, across the next aisle.
  if (displaced.length) {
    const reach = 25, key = (b: Bay) => Math.floor(b.x / reach) * 4096 + Math.floor(b.z / reach), free = new Map<number, Bay[]>();
    for (const b of bays) if (b.car < 0) {
      const k = key(b), row = free.get(k);
      if (row) row.push(b); else free.set(k, [b]);
    }
    for (const car of displaced) {
      const k = key(car);
      let best: Bay | undefined, far = reach ** 2;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of free.get(k + i * 4096 + j) ?? []) if (b.car < 0) {
        const d = (b.x - car.x) ** 2 + (b.z - car.z) ** 2;
        if (d < far) { best = b; far = d; }
      }
      if (best) best.car = car.car;
    }
  }
  return { bays, marks };
}

// Group the whites, blacks and greys as the eye sees them.
const shade = (p: number) => p < 5 ? 0 : p < 9 ? 1 : p < 13 ? 2 : p < 16 ? 3 : p < 19 ? 4 : p < 21 ? 5 : p;

/** Both curbs share one pool. On a packed block leave a space instead
 * of repeating the same car. In marked lots keep every occupied bay. */
export function mixParking(cars: number[], shares = PARKED, lot?: number) {
  const curb = lot === undefined, from = lot ?? 0, reach = curb ? SPACING : 8, cells = new Map<number, number[]>();
  const order: number[] = [];
  for (let i = from; i < cars.length; i += 7) order.push(i);
  // Draw spaces from both curbs. Fill gaps before parking nose to tail.
  if (curb) order.sort((a, b) => cars[a + 5] * 17 % 1 - cars[b + 5] * 17 % 1);
  const count = order.length;
  const hatch = shares[1] + shares[2] < shares[0] ? reach : reach * .7;
  const distance = new Float32Array(5);
  for (let n = 0; n < order.length; n++) {
    const i = order[n];
    const x = cars[i], z = cars[i + 2], seed = cars[i + 5], key = Math.floor(x / reach) * 4096 + Math.floor(z / reach);
    distance.fill(reach * reach);
    let used = 0;
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
      const row = cells.get(key + u * 4096 + v);
      if (!row) continue;
      for (let j = 0; j < row.length; j += 4) {
        const d = (x - row[j]) ** 2 + (z - row[j + 1]) ** 2, k = row[j + 2];
        if (d >= reach * reach) continue;
        distance[k] = Math.min(distance[k], d);
        // Even the two sizes of hatchback look alike side by side.
        if ((k === 1 || k === 2) && d < hatch * hatch) distance[3 - k] = Math.min(distance[3 - k], d);
        used |= 1 << row[j + 3];
      }
    }
    const far = Math.max(distance[0], distance[1], distance[2], distance[3], distance[4]);
    if (curb && far < reach * reach) { cars[i + 5] = -1; continue; }
    if (curb && n < count && distance.some(d => d < 10 * 10)) { order.push(i); continue; }
    let sum = 0, kind = 0;
    for (let k = 0; k < 5; k++) if (distance[k] === far) sum += shares[k];
    let pick = seed * sum;
    for (let k = 0; k < 5; k++) if (distance[k] === far && (pick -= shares[k]) <= 0) { kind = k; break; }
    let paint = paintIndex(seed);
    for (let j = 0; j < COLOURS.length && used & (1 << shade(paint)); j++) paint = (paint + 7) % COLOURS.length;
    cars[i + 5] = parkedSeed(kind, paint, seed);
    let row = cells.get(key);
    if (!row) cells.set(key, row = []);
    row.push(x, z, kind, shade(paint));
  }
  if (!curb) return;
  let end = from;
  for (let i = from; i < cars.length; i += 7) if (cars[i + 5] >= 0) {
    if (i !== end) cars.copyWithin(end, i, i + 7);
    end += 7;
  }
  cars.length = end;
}
