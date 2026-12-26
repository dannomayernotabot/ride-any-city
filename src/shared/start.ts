import type { Road } from './types';

export interface Start { x: number; z: number; yaw: number; /** The selected street at a crossing, before kerbs and snow. */ level?: number }

/** A pin on a span can also be on the road below. Follow the bearing, then
 * the nearest centre line. A raised approach covers its own ground line. */
export function crossing(roads: Road[], x: number, z: number, heading?: number, named?: (dx: number, dz: number) => boolean) {
  let best = Infinity, at: (Start & { level: number }) | null = null, span = false;
  for (const r of roads) {
    const p = r.pts;
    for (let i = 0; i + 5 < p.length; i += 3) {
      if (Math.min(p[i], p[i + 3]) > x + r.half || Math.max(p[i], p[i + 3]) < x - r.half ||
          Math.min(p[i + 2], p[i + 5]) > z + r.half || Math.max(p[i + 2], p[i + 5]) < z - r.half) continue;
      const dx = p[i + 3] - p[i], dz = p[i + 5] - p[i + 2], l = dx * dx + dz * dz;
      if (!l) continue;
      const k = Math.min(1, Math.max(0, ((x - p[i]) * dx + (z - p[i + 2]) * dz) / l));
      const d = Math.hypot(p[i] + k * dx - x, p[i + 2] + k * dz - z);
      if (d > halfOf(r, i, k)) continue;
      if (r.bridge) span = true;
      const yaw = Math.atan2(dx, -dz), turn = heading === undefined ? 0 : yaw - heading;
      const score = d + 12 * Math.abs(Math.sin(turn)) - (r.bridge ? 0.1 : 0);
      if (score >= best || (named && !named(dx / Math.sqrt(l), dz / Math.sqrt(l)))) continue;
      best = score;
      at = { x, z, yaw: Math.cos(turn) < 0 ? yaw + Math.PI : yaw, level: p[i + 1] + k * (p[i + 4] - p[i + 1]) };
    }
  }
  return span ? at : null;
}

/** Half the width between bend i / 3 and the next: a freeway is not everywhere as wide. */
export const halfOf = ({ half, lanes }: Road, i: number, t: number) => (lanes ? lanes.half[i / 3] + (lanes.half[i / 3 + 1] - lanes.half[i / 3]) * t : half);

/** Distance to the right in the direction of travel. Keep clear of parked cars and columns. */
export function ridingOffset(r: Road, left: boolean, back: boolean) {
  if (r.pass) {
    const keepLeft = back && !r.oneway ? !left : left;
    const side = keepLeft ? 0 : 1;
    return (r.bike?.[side] || r.pass[side]) * (back ? -1 : 1);
  }
  return r.oneway ? 0 : Math.max(0, Math.min(r.half * 0.42, r.half - 3.6)) * (left ? -1 : 1);
}

/** Metres that a kind of road may be farther away and still be the better place to start. Motorways are never one. */
const LESS_GOOD = [130, 60, 14, 0, 0, 0];

/**
 * A good place to start: on a proper street close to the wanted point, looking the wanted way if there is one
 * and otherwise toward the longer part of the street. Footpaths only count where there are no streets, as in Venice.
 */
export function pickStart(roads: Iterable<Road>, x: number, z: number, left: boolean, heading?: number, clear?: (x: number, z: number) => boolean): Start | null {
  let best = Infinity, out: Start | null = null;
  for (const r of roads) {
    if (r.rank >= LESS_GOOD.length || r.bridge) continue;
    const p = r.pts;
    let whole = 0, gone = 0;
    for (let i = 3; i < p.length; i += 3) whole += Math.hypot(p[i] - p[i - 3], p[i + 2] - p[i - 1]);
    for (let i = 0; i + 5 < p.length; i += 3) {
      const dx = p[i + 3] - p[i], dz = p[i + 5] - p[i + 2], l = Math.hypot(dx, dz);
      if (l < 1) { gone += l; continue; }
      const k = Math.min(0.9, Math.max(0.1, ((x - p[i]) * dx + (z - p[i + 2]) * dz) / (l * l))), px = p[i] + dx * k, pz = p[i + 2] + dz * k, before = gone + l * k;
      gone += l;
      const forward = Math.atan2(dx, -dz);
      let yaw = forward, turn = 0;
      if (heading !== undefined) {
        turn = Math.abs(Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading)));
        if (turn > Math.PI / 2) { yaw += Math.PI; turn = Math.PI - turn; }
      } else if (before > (whole - before) * (r.oneway ? 6 : 1)) yaw += Math.PI;
      const d = Math.hypot(px - x, pz - z) + LESS_GOOD[r.rank] + turn * 22 + (turn > 0.7 ? 90 : 0) + (r.rank && r.half < 2.4 ? 20 : 0) + (whole < 25 ? 30 : 0);
      if (d >= best) continue;
      const off = ridingOffset(r, left, yaw !== forward), a = px + Math.cos(yaw) * off, b = pz + Math.sin(yaw) * off;
      if (clear && !clear(a, b)) continue;
      best = d;
      out = { x: a, z: b, yaw };
    }
  }
  return out;
}
