import { plain } from './cities';
import { footing, ground, type Spot } from './drop';
import type { Stop } from './places';
import { clamp, toLocal, type Origin } from './shared/geo';
import { FIT, RELIEF, RISE } from './shared/types';
import type { World } from './world';

interface Point { x: number; z: number }
interface Way extends Point { dx: number; dz: number; half: number; curb: number; name: string; length: number; one: boolean; rank: number }
interface Front extends Point { nx: number; nz: number; width: number; fitted?: boolean; door?: boolean; sign?: boolean; hanging?: boolean }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const same = (name: string) => plain(name).replace(/\bcompany\b/g, 'co').replace(/ /g, '');

/** A bicycle on the pavement, with room behind it for the camera. Prefer a gap in the trees and parked cars. */
function obstruction(w: World, p: Point, aim: Point, wall: boolean, high = false) {
  const { x, z } = p, d = distance(p, aim), dx = (aim.x - x) / d, dz = (aim.z - z) / d;
  if (w.rise(x, z) === RISE.road || !footing(w, x, z) || w.wet(x, z) || w.onField(x, z) || w.push({ x, z }, 0.9)) return Infinity;
  if (wall && w.between(x, z, aim.x, aim.z, 0.6)) return Infinity;
  // For a sign above the pavement we see over the planters and under the canopy. A trunk behind us blocks the camera.
  let cost = 0;
  for (let i = -3; i < Math.min(d - 1, 90); i += i < 12 ? 1 : 2) {
    const a = x + dx * i, b = z + dz * i, t = w.tile(a, b);
    if (!t) break;
    const { data: q, relief } = t, k = RELIEF / q.size;
    if (!high && relief?.[(Math.floor((b - q.z) * k) * RELIEF + Math.floor((a - q.x) * k)) * 4 + 1]) cost += i < 6 ? 15 : 4;
    if (i !== 0 && i < 12 && w.push({ x: a, z: b }, high ? 1.25 : 0.8, high ? 1.6 : 0)) cost += i < 0 ? 25 : 9;
    if (i > 0 && w.onField(a, b)) return Infinity;
  }
  return cost;
}

/** The middle of the named street near a crossing. The search pin often marks just one block. */
function street(w: World, ways: Way[], name: string): Spot | null {
  const run = ways.filter((r) => r.name === name);
  if (!run.length) return null;
  let x = 0, z = 0, total = 0;
  for (const r of run) { x += r.x * r.length; z += r.z * r.length; total += r.length; }
  const mid = { x: x / total, z: z / total }, corners = ways.filter((r) => r.name && r.name !== name && r.rank >= 2 && distance(mid, r) < 160);
  let best = Infinity, out: Spot | null = null;
  for (const r of run.sort((a, b) => distance(a, mid) - distance(b, mid))) {
    const far = distance(r, mid);
    if (far > best) break;
    let cross = 60;
    for (const c of corners) if (Math.abs(c.dx * r.dx + c.dz * r.dz) < 0.8) cross = Math.min(cross, distance(c, r));
    if (far + Math.abs(cross - 14) * 2 >= best) continue;
    const dir = !r.one && (mid.x - r.x) * r.dx + (mid.z - r.z) * r.dz < 0 ? -1 : 1;
    for (const side of [1, -1]) {
      const off = side * r.half, p = { x: r.x - r.dz * off, z: r.z + r.dx * off };
      const aim = { x: r.x + dir * r.dx * 32, z: r.z + dir * r.dz * 32, up: 0 };
      const cost = far + Math.abs(cross - 14) * 2 + obstruction(w, p, aim, true);
      if (cost >= best) continue;
      best = cost;
      const yaw = Math.atan2(dir * r.dx, -dir * r.dz);
      out = { ...p, yaw, look: Math.atan2(aim.x - p.x, p.z - aim.z), aim };
    }
  }
  return out;
}

/** Load exactly the neighbourhood we will compare, even when the pin itself is already on screen. */
export function reachOf(origin: Origin, stop: Stop) {
  if (stop.kind === 'Street') return 900;
  const box = stop.site?.bounds;
  if (!box || stop.kind === 'Water' || stop.kind === 'Beach') return 110;
  const [west, north] = toLocal(origin, box[1], box[0]), [east, south] = toLocal(origin, box[3], box[2]);
  return clamp(Math.max(east - west, south - north) / 2 + 90, 110, 420);
}

/** The search already supplies the address and often the outline's bounds. Everything else comes from the same squares as the ride. */
export function approach(w: World, x: number, z: number, stop: Stop): Spot | null {
  const { kind, site } = stop, park = kind === 'Park' || kind === 'Square', road = kind === 'Street';
  if (kind === 'Water' || kind === 'Beach') {
    const at = ground(w, x, z);
    if (!at) return null;
    // The map may already have moved us to the shore. Face the original pin through a gap in the trees.
    const [a, b] = toLocal(w.origin, stop.lat, stop.lon), angle = Math.atan2(a - at.x, at.z - b);
    let best = Infinity, out = at;
    for (let i = 0; i < 16; i++) {
      const yaw = angle + i * Math.PI / 8, dx = Math.sin(yaw), dz = -Math.cos(yaw);
      for (const s of [0, -5, 5, -12, 12, -22, 22]) {
        const p = { x: at.x - s * dz, z: at.z + s * dx }, aim = { x: p.x + dx * 14, z: p.z + dz * 14, up: 0 };
        if (!w.wet(aim.x, aim.z) || w.wet(p.x + 2 * dx, p.z + 2 * dz)) continue;
        const cost = Math.abs(s) + (1 - Math.cos(yaw - angle)) * 12 + obstruction(w, p, aim, true);
        if (cost < best) { best = cost; out = { ...p, yaw, look: yaw, aim }; }
      }
    }
    return out;
  }
  if (kind === 'Neighborhood') return null;
  const pin = { x, z }, name = same(stop.name), address = plain(road ? stop.name : site?.street ?? '');
  const box = site?.bounds, [west, north] = box ? toLocal(w.origin, box[1], box[0]) : [x, z], [east, south] = box ? toLocal(w.origin, box[3], box[2]) : [x, z];
  const size = Math.max(east - west, south - north) / 2, reach = reachOf(w.origin, stop);
  const ways: Way[] = [], fronts: Front[] = [], model = !park && !road && w.indoors(x, z);
  for (const t of [...w.around(x, z, reach)].sort((a, b) => a.data.ty - b.data.ty || a.data.tx - b.data.tx)) {
    const d = t.data;
    for (const r of d.roads) {
      if (r.bridge || r.rank > 5 || (r.rank === 1 && (road || park || size < 50))) continue;
      const a = r.pts;
      for (let i = 0; i + 5 < a.length; i += 3) {
        const p = { x: (a[i] + a[i + 3]) / 2, z: (a[i + 2] + a[i + 5]) / 2 };
        if (distance(pin, p) > reach) continue;
        const u = a[i + 3] - a[i], v = a[i + 5] - a[i + 2], length = Math.hypot(u, v);
        if (length < 0.5) continue;
        const dx = u / length, dz = v / length;
        const half = r.rank ? r.half + clamp(r.walk * 0.65, 1, 2.3) : 0;
        const street = t.names.at(p.x, p.z, dx, dz, r.rank ? 4 : 16);
        ways.push({ ...p, dx, dz, length, half, curb: r.half, one: !!r.oneway, rank: r.rank, name: street && plain(street) });
      }
    }
    if (road || park) continue;
    for (const s of [...d.shops, ...d.emblems]) {
      if (distance(pin, s) > 80) continue;
      const label = same('text' in s ? s.text : s.name);
      if (name !== label && !(label.length > 9 && name.startsWith(label))) continue;
      const hanging = 'shape' in s && /^(hanging|blade|round)$/.test(s.shape);
      const off = hanging ? s.w / 2 + 0.19 : 0;
      fronts.push({ ...s, x: s.x + s.nx * off, z: s.z + s.nz * off, width: s.w, sign: true, hanging });
    }
    if (model) continue;
    // Solid walls include churches and halls. The fittings also tell us which bay has the door.
    const wall = (a: number, b: number, c: number, e: number, fitted = false, bay?: number) => {
      const dx = c - a, dz = e - b, width = Math.hypot(dx, dz);
      if (width < 3) return;
      const at = bay ?? 0.5, p = { x: a + dx * at, z: b + dz * at };
      if (box ? p.x < west - 4 || p.x > east + 4 || p.z < north - 4 || p.z > south + 4 : distance(p, pin) > 32) return;
      fronts.push({ ...p, width, nx: dz / width, nz: -dx / width, fitted, door: bay !== undefined });
    };
    const a = d.solid, f = d.fits;
    for (let i = 0; i < d.firm; i += 4) wall(a[i], a[i + 1], a[i + 2], a[i + 3]);
    if (f) for (let i = 0; i < f.length; i += FIT) {
      // On a steep hill a roof can be below the road. Prefer a wall with windows above ground.
      if (f[i + 7] < (f[i + 4] + f[i + 5]) / 2 + 1.8) continue;
      const door = f[i + 10] < 0 ? undefined : (f[i + 10] + 0.5) / f[i + 9];
      wall(d.x + f[i], d.z + f[i + 1], d.x + f[i + 2], d.z + f[i + 3], true, door);
    }
  }
  if (road) return street(w, ways, address);
  if (park || model || (!fronts.length && address)) fronts.push({ ...pin, width: 24, nx: 0, nz: 0 });
  let best = Infinity, out: Spot | null = null;
  const named = address ? ways.filter((r) => r.name === address && r.rank !== 1) : [];
  const streets = named.length ? named : ways.filter((r) => r.rank !== 1);
  // Start with the sign, or the strongest frontages. Large campuses can have thousands of pieces of wall.
  const value = (f: Front) => distance(pin, f) * (box && size > 30 ? 0.24 : 1.6) - (f.sign ? 65 : (f.door ? 26 : f.fitted ? 19 : 0) + Math.min(50, f.width) * 0.55);
  const signs = fronts.filter((f) => f.sign);
  for (const f of signs.length ? signs : fronts.sort((a, b) => value(a) - value(b)).slice(0, 40)) {
    const small = site?.shop || f.hanging, ideal = f.hanging ? 7.5 : small ? 14 : clamp(f.width * 1.15, 19, 46);
    const base = value(f);
    if (base >= best) continue;
    for (const r of streets) {
      const gap = distance(r, f);
      if (!park && (gap > (small || !box ? 52 : 110 + (model ? size : 0)) || (!r.rank && !r.name && gap > ideal + 15))) continue;
      const roadCost = r.name ? 0 : 18;
      const along = (f.x - r.x) * r.dx + (f.z - r.z) * r.dz, end = r.length / 2;
      const half = f.hanging && r.rank ? r.curb + 0.3 : r.half;
      const steps = f.hanging ? [clamp(along - 7.5, -end, end), clamp(along + 7.5, -end, end)] : [clamp(along, -end, end), 0];
      for (const step of steps) for (const off of half ? [-half, half] : [0, -1.5, 1.5]) {
        const p = { x: r.x + step * r.dx - off * r.dz, z: r.z + step * r.dz + off * r.dx };
        const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz);
        if (d < (f.hanging ? 5 : 7)) continue;
        let score: number;
        if (park) {
          const rim = box ? Math.max(Math.abs(p.x - (west + east) / 2) / Math.max(5, (east - west) / 2), Math.abs(p.z - (north + south) / 2) / Math.max(5, (south - north) / 2)) : d / 35;
          score = Math.abs(rim - 0.9) * 80 + (r.rank ? 12 : 0);
        } else {
          const face = (dx * f.nx + dz * f.nz) / d;
          if ((f.nx || f.nz) && face < (f.hanging ? 0.08 : 0.3)) continue;
          score = base + roadCost + Math.abs(d - ideal) * (f.hanging ? 8 : small ? 1.8 : 0.55) + Math.abs(face - (f.hanging ? 0.28 : 1)) * 38;
        }
        if (score >= best) continue;
        const aim = park ? { x: p.x - dx * Math.min(1, 30 / d), z: p.z - dz * Math.min(1, 30 / d) } : f;
        score += obstruction(w, p, aim, !model || !!f.sign, f.hanging);
        if (score >= best) continue;
        best = score;
        // Set off along the pavement even when looking across the street.
        const look = Math.atan2(-dx, dz), yaw = park ? look : Math.atan2(r.dx, -r.dz) + (along < step ? Math.PI : 0);
        const up = park ? 0 : f.hanging ? 18 : clamp(5 + Math.atan2(w.land(f.x, f.z) - w.land(p.x, p.z) + (small ? 0 : 2), d) * 57, -5, 20);
        out = { ...p, yaw, look, aim: { x: aim.x, z: aim.z, up } };
      }
    }
  }
  // A school can be set far back. Keep the same front, but come up the approach to its entrance.
  if (out?.aim && !park && size >= 50 && distance(out, out.aim) > 52) {
    const { aim, look } = out;
    let near = Infinity;
    for (const r of ways) if (r.rank < 2) for (const off of [-r.half, r.half]) {
      const p = { x: r.x - off * r.dz, z: r.z + off * r.dx }, d = distance(p, aim);
      const yaw = Math.atan2(aim.x - p.x, p.z - aim.z);
      if (d < 17 || d > 44 || Math.cos(yaw - look) < 0.88) continue;
      const cost = Math.abs(d - 24) + obstruction(w, p, aim, true);
      if (cost < near) {
        near = cost;
        out = { ...p, yaw, look: yaw, aim: { ...aim, up: 5 + Math.atan2(w.land(aim.x, aim.z) - w.land(p.x, p.z) + 2, d) * 57 } };
      }
    }
  }
  // A crowded street may have no clear view. Stay on its pavement and look towards the address.
  if (!out && (address || signs.length)) {
    const aim = signs[0] ?? pin;
    for (const r of streets) for (const off of r.half ? [r.half, -r.half] : [0, -1.25, 1.25, -2.5, 2.5]) {
      const p = { x: r.x - off * r.dz, z: r.z + off * r.dx };
      const d = distance(p, aim);
      if (d < 3 || d >= best || obstruction(w, p, aim, false) === Infinity) continue;
      best = d;
      const look = Math.atan2(aim.x - p.x, p.z - aim.z);
      out = { ...p, yaw: look, look, aim: { x: aim.x, z: aim.z, up: 6 } };
    }
  }
  return out ?? (park ? ground(w, x, z) : null);
}
