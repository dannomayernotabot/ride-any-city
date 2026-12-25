import type { Movers } from './rider';
import type { Start } from './shared/start';
import type { World } from './world';

export interface Landing extends Start { y: number; roof: boolean }

/** Room for the rider and both wheels. On a roof one stays on foot with the pack on. */
export function spot(w: World, x: number, z: number, yaw: number, feet: number, roofs: boolean, movers?: Movers): Landing | null {
  const t = w.tile(x, z);
  if (!t || t.data.lod) return null;
  if (w.wet(x, z) && !t.decks.get(x, z).length && !w.walkways.length) return null;
  const f = w.floor(x, z, feet), top = w.top(x, z), roof = top > f.y + 1.5, y = roof ? top : f.y;
  if (roof) {
    if (!roofs || top > feet + 0.3 || (t.roofs && (!t.tops || t.topped))) return null;
    // Enough level roof all round, well back from an edge or a chimney.
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      if (Math.abs(w.top(x + Math.sin(a) * 1.3, z + Math.cos(a) * 1.3) - y) > 0.12) return null;
    }
  } else {
    if (top > y + 0.08) return null;
    // The water map has cells a few metres across. Stay clear of the last one.
    if (!f.deck && (w.wet(x, z) || w.wet(x - 3, z) || w.wet(x + 3, z) || w.wet(x, z - 3) || w.wet(x, z + 3))) return null;
  }
  // Allow for the ridge a snowplough leaves beside a kerb.
  const ends = w.region.snow && !roof ? [0, 0.9, -0.9, 1.6, -1.6] : [0, 0.9, -0.9];
  for (const d of ends) {
    const a = x + Math.sin(yaw) * d, b = z - Math.cos(yaw) * d, p = { x: a, z: b }, radius = d ? 0.5 : 0.8;
    if (w.tile(a, b)?.data.lod !== 0 || w.push(p, radius, roof || f.deck ? y - w.land(a, b) : 0, roof ? y + 0.3 : -Infinity) || movers?.push(p, radius, y)) return null;
    if (!d || roof) continue;
    const q = w.floor(a, b, y);
    if (q.deck !== f.deck || q.rise !== f.rise || Math.abs(q.y - y) > 0.28 || w.top(a, b) > q.y + 0.1 || (!q.deck && w.wet(a, b))) return null;
  }
  return !roof && w.indoors(x, z) ? null : { x, z, yaw, y, roof };
}

/** Try straight down first, then widening circles. Far out over water, narrow the last stretch back to shore. */
export function landing(w: World, from: Start, feet: number, roofs: boolean, movers?: Movers): Landing | null {
  const { x, z, yaw } = from;
  for (let r = 0; r < 3000; r += Math.max(0.8, r * 0.14)) {
    const n = r ? Math.min(64, Math.ceil(r * 7)) : 1;
    for (let i = 0; i < n; i++) {
      const a = yaw + i * 2 * Math.PI / n, dx = Math.sin(a), dz = -Math.cos(a);
      const tryAt = (d: number) => spot(w, x + dx * d, z + dz * d, yaw, feet, roofs && d < 50, movers);
      const hit = tryAt(r);
      if (!hit) continue;
      if (r > 12) for (let d = r / 1.14; d < r - 1; d += 1) {
        const near = tryAt(d);
        if (near) return near;
      }
      return hit;
    }
  }
  return null;
}
