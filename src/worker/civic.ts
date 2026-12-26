import { clamp } from '../shared/geo';
import type { Part } from './buildings';
import type { Raw } from './facts';
import { HOUSE, type Mask, WATER } from './geom';
import type { Spot, Trim } from './trim';
import type { Way } from './ways';

interface Approach { x: number; z: number; dx: number; dz: number; len: number; way: Way }

/** Nearby pieces in metres. A drive can run the whole length of a school
 * without a single vertex in front of the door. */
export function approaches(o: Raw, ways: Way[], k: number) {
  const out: Approach[] = [];
  for (const way of ways) {
    if (way.layer || way.bridge || way.tunnel || way.ramp || way.rank > 5 || way.dirt) continue;
    const p = way.p;
    for (let i = 2; i < p.length; i += 2) {
      const x = p[i - 2] * k, z = p[i - 1] * k, u = p[i] * k, v = p[i + 1] * k;
      if (Math.min(x, u) > o.x1 + 45 || Math.max(x, u) < o.x0 - 45 ||
          Math.min(z, v) > o.z1 + 45 || Math.max(z, v) < o.z0 - 45) continue;
      const len = Math.hypot(u - x, v - z);
      if (len) out.push({ x, z, dx: (u - x) / len, dz: (v - z) / len, len, way });
    }
  }
  return out;
}

function spot(p: Part, t: number): Spot {
  const { ax, az, nx, nz } = p;
  return { x: ax - nz * t, z: az + nx * t, tx: -nz, tz: nx, nx, nz };
}

function open(q: Spot, mask: Mask, depth: number, half: number) {
  for (let d = 1.3; d <= depth; d++) for (const t of [-half, 0, half])
    if (mask.at(q.x + q.nx * d + q.tx * t, q.z + q.nz * d + q.tz * t) & (HOUSE | WATER)) return false;
  return true;
}

/** A walk ending on the wall, then a drop-off drive, then the street.
 * A path running along a different wing must not pull the door around a corner. */
function approach(q: Spot, paths: Approach[], mask: Mask) {
  let best = 0, reach = 0, loop = 0, curb = 0, path = false;
  for (const { x, z, dx, dz, len, way } of paths) {
    const along = clamp((q.x - x) * dx + (q.z - z) * dz, 0, len);
    const u = x + dx * along - q.x, v = z + dz * along - q.z;
    const d = Math.hypot(u, v), out = u * q.nx + v * q.nz;
    if (d > 45 || out < -.6 || out < .7 * d - 1.6) continue;
    const cross = Math.abs(dx * q.nx + dz * q.nz);
    const walk = !way.rank && d < 4 && cross > .55;
    const drive = way.rank === 1 && way.service !== 'parking_aisle';
    // A long driveway ending at a court points across it at the lobby.
    const court = drive && len > 10 && cross > .91 && d < 26 && Math.abs(u * q.nz - v * q.nx) < 2.6 && (along === 0 || along === len);
    const score = (walk ? 260 : court ? 220 : drive ? 155 : !way.rank ? 95 : way.rank > 1 ? 80 : 55)
      + (drive && way.oneway ? 10 : 0) - 2 * d - 3 * (d - out);
    if (!way.rank && d < 5 && open(q, mask, out, .5)) path = true;
    if ((score <= best && (!drive || score <= loop)) || !open(q, mask, out - way.half, .5)) continue;
    if (drive && score > loop) { loop = score; curb = out - way.half; }
    if (score > best) { best = score; reach = out - way.half; }
  }
  return { score: best, reach, loop: loop && path ? loop + 20 : loop, curb };
}

type Walk = (x: number, z: number) => number;
export interface Entry { part: Part; bay: number; ground: number; reach: number }
export function publicDoor(parts: Part[], paths: Approach[], mask: Mask, top: number, walk: Walk, campus: boolean) {
  let best: Entry | null = null, drop: Entry | null = null, high = -Infinity, drive = 115;
  for (const p of parts) {
    if (!p.outer || p.len < 2.4) continue;
    for (let bay = 0; bay < p.bays; bay++) {
      const t = (bay + .5) * p.len / p.bays, q = spot(p, t);
      if (!open(q, mask, 3, .95)) continue;
      let ground = walk(q.x, q.z);
      for (const s of [-1, 1]) for (const d of [.1, 1.2])
        ground = Math.max(ground, walk(q.x + s * q.tx + d * q.nx, q.z + s * q.tz + d * q.nz));
      if (top - ground < 2.5) continue;
      const { score, reach, loop, curb } = approach(q, paths, mask);
      const room = Math.min(8, t, p.len - t) * 2 + (p.street ? 6 : 0) - Math.abs(.5 - t / p.len);
      if (score + room > high) { high = score + room; best = { part: p, bay, ground: ground + .035, reach }; }
      if (campus && loop + room > drive) { drive = loop + room; drop = { part: p, bay, ground: ground + .035, reach: curb }; }
    }
  }
  if (best) best.part.street = true;
  // Large schools can have separate doors for walkers and the bus loop.
  if (best && drop && best.part !== drop.part && high > 235) {
    const at = ({ part, bay }: Entry) => spot(part, (bay + .5) * part.len / part.bays);
    const a = at(best), b = at(drop);
    if (Math.hypot(a.x - b.x, a.z - b.z) > 20) {
      drop.part.street = true;
      drop.part.drop = { bay: drop.bay, ground: drop.ground, reach: drop.reach };
    }
  }
  return best;
}

export function canopy(trim: Trim, p: Part, bay: number, y: number, top: number, walk: Walk, mask: Mask, road: (x: number, z: number) => boolean) {
  const t = (bay + .5) * p.len / p.bays, q = spot(p, t);
  const half = Math.min(4.4, t - .08, p.len - t - .08), step = Math.min(half, 2.1);
  const head = Math.min(top - .4, y + 3.18), out = half > 2.4 && open(q, mask, 3.3, half) ? 3.15 : 1.2;
  const edge = { ...q, x: q.x + q.nx * 1.2, z: q.z + q.nz * 1.2 };
  const foot = walk(edge.x + q.nx * .42, edge.z + q.nz * .42);
  trim.box(q, -step, step, Math.min(foot, y) - .45, y, -.02, 1.2, 0xb6afa1);
  if (foot < y - .1) trim.streetSteps(edge, y, foot, 2 * step, 0xb6afa1);
  if (head > y + 2.3) {
    trim.box(q, -half, half, head, head + .31, -.08, out, 0x35565b);
    trim.box(q, -half, half, head + .31, head + .4, -.08, out + .07, 0xd3c5ae);
    for (const sign of [-1, 1]) {
      const u = sign * (half - .36), j = sign * 1.22;
      if (half > 1.45) trim.box(q, j - .09, j + .09, y - .15, head, 0, .22, 0xc8bba3);
      if (out < 2) continue;
      const x = q.x + q.tx * u + q.nx * 2.5, z = q.z + q.tz * u + q.nz * 2.5;
      if (road(x, z)) continue;
      const base = walk(x, z);
      trim.box(q, u - .15, u + .15, base - .32, head, 2.35, 2.65, 0xd3c5ae);
      trim.box(q, u - .2, u + .2, base - .32, base + .55, 2.3, 2.7, 0x616260);
      trim.box(q, u - .31, u + .31, head - .16, head, 2.2, 2.8, 0x35565b);
    }
  }
  return q;
}
