import type { Road } from './types';

export interface Start { x: number; z: number; yaw: number }

/** Distance to the right in the direction of travel. Keep clear of parked cars and columns. */
export function ridingOffset(r: Road, left: boolean, back: boolean) {
  if (r.pass) {
    const keepLeft = back && !r.oneway ? !left : left;
    return r.pass[keepLeft ? 0 : 1] * (back ? -1 : 1);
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
