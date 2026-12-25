import type { Movers } from './rider';
import type { Start } from './shared/start';
import type { World } from './world';

/** far: a way off, on the nearest shore. */
export interface Landing extends Start { y: number; far?: boolean }

/** In the water or right beside it: the water map has cells a few metres across. */
export const soaked = (w: World, x: number, z: number) => w.wet(x, z) || w.wet(x - 3, z) || w.wet(x + 3, z) || w.wet(x, z - 3) || w.wet(x, z + 3);

/** Nothing to stand on but water, also where a model draws it, as in a fountain. The jetpack stops above the same: see level in flight.ts. */
const afloat = (w: World, x: number, z: number, f: ReturnType<World['under']>) => (!f.deck || (!!f.roof && w.wet(x, z) && f.y < w.bed(x, z) + 0.5)) && soaked(w, x, z);

/** Room for the bicycle on whatever is right below: ground, bridge, roof or stand, level or not. */
export function hold(w: World, x: number, z: number, yaw: number, feet: number, movers?: Movers): Landing | null {
  const f = w.under(x, z, feet), y = f.y;
  if (w.tile(x, z)?.data.lod !== 0 || afloat(w, x, z, f)) return null;
  const s = Math.sin(yaw), c = -Math.cos(yaw);
  // Ahead, behind and to both sides it goes on, without a wall or an edge. In front there is a little more room than the wheel needs in rider.ts, or the ride would begin with a bump.
  for (const [a, b, r] of [[0, 0, 0.45], [0.66, 0, 0.32], [-0.6, 0, 0.3], [0, 0.4, 0], [0, -0.4, 0]]) {
    const p = { x: x + s * a - c * b, z: z + c * a + s * b }, q = w.under(p.x, p.z, y + Math.abs(a) * 0.5);
    if (Math.abs(q.y - y) > 0.65) return null;
    if (r && ((f.roof ? w.shove(p, r, y) : w.push(p, r, f.deck ? y - w.land(p.x, p.z) : 0)) > 0.01 || movers?.push(p, r, y))) return null;
  }
  return { x, z, yaw, y };
}

/** The free place closest to a point: the very spot, or a few steps from it and never behind a wall. Three metres up or down count as much as one along, so that nobody aims at a roof and ends in the street: where there is only steep glass, one lands on that. Null over open water. */
export function aside(w: World, { x, z, yaw }: Start, feet: number, movers?: Movers): Landing | null {
  // Whoever hangs in a wall looks around from beside it.
  const eye = { x, z }; w.shove(eye, 0.45, feet);
  const f = w.under(eye.x, eye.z, feet), y = feet + 0.39; // Just below KNEE in perch.ts: what is higher than that is a wall.
  let best: Landing | null = null, least = f.roof ? 9 : Infinity;
  for (let r = 0; r < Math.min(14, least); r += r < 3 ? 0.25 : 0.8) {
    const n = r ? Math.min(20, Math.ceil(4 + r * 6)) : 1;
    for (let i = 0; i < n; i++) {
      const a = yaw + i * 2 * Math.PI / n, hit = hold(w, x + Math.sin(a) * r, z - Math.cos(a) * r, yaw, feet, movers);
      if (hit && !r) return hit;
      const far = hit ? r + Math.abs(hit.y - f.y) / 3 : Infinity;
      if (hit && far < least && w.perch.sight(eye.x, y, eye.z, hit.x, y, hit.z) === 1) { best = hit; least = far; }
    }
  }
  if (best || afloat(w, eye.x, eye.z, f)) return best;
  // No room anywhere: then at least not in a wall.
  w.shove(eye, 0.45, f.y);
  return { ...eye, yaw, y: w.under(eye.x, eye.z, feet).y };
}

/** Open ground or a pier: not under anything, not right beside a tree or a wall, and not too close to the water. */
function dry(w: World, x: number, z: number, yaw: number, feet: number): Landing | null {
  const t = w.tile(x, z);
  if (!t || t.data.lod || (w.wet(x, z) && !t.decks.get(x, z).length && !w.walkways.length)) return null;
  const f = w.floor(x, z, feet), y = f.y;
  if (w.top(x, z) > y + 0.08 || w.indoors(x, z)) return null;
  if (!f.deck && soaked(w, x, z)) return null;
  for (const d of [0, 0.9, -0.9]) {
    const p = { x: x + Math.sin(yaw) * d, z: z - Math.cos(yaw) * d };
    if (w.tile(p.x, p.z)?.data.lod !== 0 || w.push(p, d ? 0.5 : 2.5, f.deck ? y - w.land(p.x, p.z) : 0) || Math.abs(w.floor(p.x, p.z, y).y - y) > 0.28) return null;
  }
  // The camera wants to see something: no tree close behind.
  return w.push({ x: x - Math.sin(yaw) * 3, z: z + Math.cos(yaw) * 3 }, 2) ? null : { x, z, yaw, y, far: true };
}
/** From open water to the nearest shore, in widening circles. In the first one that meets land, every way there is measured by the metre. */
export function shore(w: World, { x, z, yaw }: Start, feet: number): Landing | null {
  for (let r = 1; r < 3000; r += Math.max(0.8, r * 0.14)) {
    const n = Math.min(64, Math.ceil(r * 7));
    let best: Landing | null = null, far = r + 1;
    for (let i = 0; i < n; i++) {
      const a = yaw + i * 2 * Math.PI / n, tryAt = (d: number) => dry(w, x + Math.sin(a) * d, z - Math.cos(a) * d, yaw, feet), hit = tryAt(r);
      if (!hit) continue;
      best ??= hit;
      for (let d = r / 1.14; d < far; d += 1) { const near = tryAt(d); if (near) { best = near; far = d; } }
    }
    if (best) return best;
  }
  return null;
}
