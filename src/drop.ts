import { clamp } from './shared/geo';
import type { Start } from './shared/start';
import { RELIEF, RISE } from './shared/types';
import type { World } from './world';

// Choose the ground and bearing first. Once both are known, landing.ts makes room for the bike.

export interface Spot extends Start { look: number; /** Where the front is, which can be a long way from the pin. */ aim?: { x: number; z: number; up: number }; /** On a bridge or a pier one starts from above, or one would land below it. */ feet?: number }

/** Whether a point is inside a house. The grid of heights is a few metres coarse, so beside a wall it matters on which side of it the point lies. */
function inside(w: World, x: number, z: number): boolean {
  if (w.indoors(x, z)) return true;
  const t = w.tile(x, z), g = t?.relief;
  // Over some streets there is a house, and below it one can stand.
  if (!t || !g || w.rise(x, z) === RISE.road) return false;
  const { data: d, walls } = t, c = d.size / RELIEF, u = (x - d.x) / c - 0.5, v = (z - d.z) / c - 0.5, s = d.solid;
  const cells = [0, 1, 2, 3].map((q) => {
    const i = clamp(Math.floor(u) + (q & 1), 0, RELIEF - 1), j = clamp(Math.floor(v) + (q >> 1), 0, RELIEF - 1);
    return { built: g[(j * RELIEF + i) * 4] > 0, x: d.x + (i + 0.5) * c, z: d.z + (j + 0.5) * c, far: (i - u) ** 2 + (j - v) ** 2 };
  }).sort((a, b) => a.far - b.far), first = cells[0].built;
  if (cells.every((q) => q.built === first)) return first;
  const side = (ax: number, az: number, bx: number, bz: number, px: number, pz: number) => (bx - ax) * (pz - az) > (bz - az) * (px - ax);
  const between = (q: { x: number; z: number }) => walls.get(x, z).filter((i) => i < d.firm && side(q.x, q.z, x, z, s[i], s[i + 1]) !== side(q.x, q.z, x, z, s[i + 2], s[i + 3]) && side(s[i], s[i + 1], s[i + 2], s[i + 3], q.x, q.z) !== side(s[i], s[i + 1], s[i + 2], s[i + 3], x, z)).length;
  // A cell without a wall in between tells for sure. Else each wall changes from inside to outside.
  return cells.find((q) => !between(q))?.built ?? (between(cells[0]) % 2 ? !first : first);
}

/** The floor at a point, false where nobody can stand, null where the city is not built yet. */
export function footing(w: World, x: number, z: number) {
  if (w.tile(x, z)?.data.lod !== 0) return null;
  // The map shows a bridge on top of what lies below it. The floors of the models have their own idea of above.
  const above = w.onPier(x, z) || w.walkway(x, z, -Infinity, Infinity) === undefined, f = w.floor(x, z, above ? Infinity : w.land(x, z) + 0.3);
  return f.deck || (!w.wet(x, z) && !inside(w, x, z)) ? { over: f.deck ? f.y - w.land(x, z) : 0, feet: f.deck && above ? Infinity : undefined } : false;
}

/** From the very edge of a bridge or a pier to the inner side of its railing. */
function inward(w: World, p: { x: number; z: number }, over: number) {
  let dx = 0, dz = 0;
  for (let i = 0; i < 8; i++) {
    const a = Math.sin((i / 4) * Math.PI), b = -Math.cos((i / 4) * Math.PI), f = footing(w, p.x + a * 0.9, p.z + b * 0.9);
    if (!f || f.over < over - 1) { dx -= a; dz -= b; }
  }
  const l = Math.hypot(dx, dz), q = { x: p.x + (dx / l) * 0.9, z: p.z + (dz / l) * 0.9 };
  if (l > 0.5 && footing(w, q.x, q.z)) Object.assign(p, q);
}

/** How many metres are free of houses in a direction, up to a dozen. */
function room(w: World, { x, z }: { x: number; z: number }, yaw: number): number {
  for (let r = 1.5; r <= 12; r += 1.5) { const a = x + Math.sin(yaw) * r, b = z - Math.cos(yaw) * r; if (!w.wet(a, b) && inside(w, a, b)) return r - 1.5; }
  return 12;
}

/** The point itself, or the nearest open ground beside a house and on the shore. Null when closer ground might lie where the city is not built yet. */
export function ground(w: World, x: number, z: number, street = false): Spot | null {
  const sea = footing(w, x, z) === false && w.wet(x, z);
  let first: Spot | null = null, end = 3000;
  for (let r = 0, step = 0; r < end; r += step = Math.max(1, r * 0.03)) {
    let unknown = false;
    const n = r ? Math.ceil(2 * Math.PI * Math.min(r, 33)) : 1;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * Math.PI, dx = Math.sin(a), dz = -Math.cos(a);
      const at = (far: number) => {
        const p = { x: x + dx * far, z: z + dz * far }, q = { ...p }, f = footing(w, p.x, p.z);
        if (f === null) unknown = true;
        if (!f) return null;
        const on = street && f.feet && !w.onPier(p.x, p.z) ? w.crossing(p.x, p.z) : null;
        if (on && (on.x !== p.x || on.z !== p.z)) return on;
        const over = on ? on.level - w.land(p.x, p.z) : f.over;
        if (far) w.push(q, 0.5, over, -Infinity, true);
        const there = footing(w, q.x, q.z);
        if (!there || Math.hypot(q.x - p.x, q.z - p.z) >= 1.5) return null;
        if (over > 0.5) inward(w, q, over);
        if (on) return { ...on, ...q };
        return { ...q, feet: there.feet };
      };
      let p = at(r);
      if (!p) continue;
      for (let back = r - step + 0.5; back < r && step > 1; back += 0.5) { const q = at(back); if (q) { p = q; break; } }
      // Not on the very edge of the water.
      if (sea) for (let on = 1; on <= 3; on++) { const q = at(Math.hypot(p.x - x, p.z - z) + 1); if (!q) break; p = q; }
      const yaw = 'yaw' in p ? p.yaw : facing(w, p, sea ? Math.atan2(x - p.x, p.z - z) : undefined), spot = { ...p, yaw, look: yaw };
      // Out of a house nobody comes into a gap between two walls when there is open ground a few steps farther.
      if (!r || sea || (room(w, p, yaw) > 8 && room(w, p, yaw + Math.PI) > 5)) return spot;
      if (!first) { first = spot; end = r + 15; }
    }
    if (unknown) break;
  }
  return first;
}

/** Along the street or path beside one, towards the water, a wider view or its longer part, but not into a wall. Where there is none, out to the water or where the view is widest. */
function facing(w: World, p: { x: number; z: number }, water?: number): number {
  const { x, z } = p;
  let best = 12, along = NaN, single = false;
  for (const t of w.around(x, z, 20)) for (const { pts: s, half, oneway } of t.data.roads) {
    let gone = 0, before = -1, way = 0;
    for (let i = 0; i + 5 < s.length; i += 3) {
      const dx = s[i + 3] - s[i], dz = s[i + 5] - s[i + 2], l = Math.hypot(dx, dz), k = clamp(((x - s[i]) * dx + (z - s[i + 2]) * dz) / (l * l || 1), 0, 1);
      const d = Math.hypot(s[i] + dx * k - x, s[i + 2] + dz * k - z) - half;
      if (l > 0.5 && d < best) { best = d; before = gone + l * k; way = Math.atan2(dx, -dz); }
      gone += l;
    }
    if (before >= 0) { along = before > (gone - before) * (oneway ? 6 : 1) ? way + Math.PI : way; single = !!oneway; }
  }
  const eye = w.land(x, z) + 1.6;
  const view = (a: number) => {
    // The camera needs a little room as well, behind the rider.
    let sum = Math.min(room(w, p, a), 8) / 4 + Math.min(room(w, p, a + Math.PI), 4) / 4;
    for (const r of [8, 20, 45, 90, 180, 350]) {
      const u = x + Math.sin(a) * r, v = z - Math.cos(a) * r;
      if (w.tile(u, v)) sum += clamp((eye - w.top(u, v)) / r, -0.5, 0.3) + (r > 20 && w.wet(u, v) ? 0.3 : 0);
    }
    return sum;
  };
  if (!Number.isNaN(along)) {
    const [one, other] = [along, along + Math.PI].filter((yaw) => room(w, p, yaw) > 8);
    if (one !== undefined) return other !== undefined && !single && view(other) > view(one) + 0.5 ? other : one;
  }
  if (water !== undefined) return water;
  let most = -Infinity, open = 0;
  for (let i = 0; i < 16; i++) { const a = (i / 8) * Math.PI, much = view(a); if (much > most) { most = much; open = a; } }
  return open;
}

/** Far out on the water the city has no squares. There the map itself says where the nearest shore is, to a few metres. */
export async function ashore(w: World, x: number, z: number): Promise<[number, number]> {
  const at = (i: number, r: number): [number, number] => [x + Math.sin((i * Math.PI) / 16) * r, z - Math.cos((i * Math.PI) / 16) * r];
  for (let r = 40, last = 0; r < 30000; last = r, r *= 1.25) {
    // The coarse squares are here already, because the map was painted from them.
    const shore = (await Promise.all(Array.from({ length: 32 }, async (_, i) => (await w.mapPlace(...at(i, r), 0.03)).wet ? -1 : i))).filter((i) => i >= 0);
    if (!shore.length) continue;
    const near = async (i: number, wet: number, dry: number, fine: number, k?: number) => {
      while (dry - wet > fine) { const mid = (wet + dry) / 2; if ((await w.mapPlace(...at(i, mid), k)).wet) wet = mid; else dry = mid; }
      return { i, dry };
    };
    const { i, dry } = (await Promise.all(shore.map((i) => near(i, last, r, 20, 0.03)))).sort((a, b) => a.dry - b.dry)[0];
    // The coarse shore can be some way off the real one.
    return at(i, (await near(i, Math.max(0, dry - 150), dry + 60, 3)).dry);
  }
  return [x, z];
}
