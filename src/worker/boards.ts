import { hash, smooth } from '../shared/geo';
import type { Region } from '../shared/region';
import { onWall, sizeOf } from '../shared/street';
import { BUSY, type Corner, type Hang, type Shop, SHOP_HEAD, type StreetSign } from '../shared/types';
import { awningOf, shopAt, signBand, type Wall } from './buildings';
import { HOUSE, type Mask } from './geom';
import type { Trim } from './trim';

// Signs that stand out from the walls or hang high on them, the names of the streets on the houses, and screens where most is going on.

type Over = (x: number, z: number) => boolean; type Front = (w: Wall) => boolean;
export interface Named { x: number; z: number; name: string; kind: string; shop: boolean }

/** How many shops and how many theaters and cinemas are close by, on a coarse grid. */
export class Bustle {
  private shops = new Float32Array(BUSY * BUSY); private stages = new Float32Array(BUSY * BUSY);
  constructor(private size: number, pois: Named[]) {
    const c = size / BUSY, R = Math.ceil(170 / c);
    for (const p of pois) {
      const stage = p.kind === 'Stage', a = stage ? this.stages : this.shops, s = stage ? 95 : 60;
      if (stage || p.shop) for (let j = Math.max(0, Math.floor(p.z / c) - R); j <= Math.min(BUSY - 1, Math.floor(p.z / c) + R); j++) for (let i = Math.max(0, Math.floor(p.x / c) - R); i <= Math.min(BUSY - 1, Math.floor(p.x / c) + R); i++) a[j * BUSY + i] += Math.exp(-(((i + 0.5) * c - p.x) ** 2 + ((j + 0.5) * c - p.z) ** 2) / (2 * s * s));
    }
  }
  private at(v: number) { return Math.min(BUSY - 1, Math.max(0, Math.floor((v / this.size) * BUSY))); }
  /** Shops within a minute's walk. A theater counts for seven. */
  many(x: number, z: number): number { const i = this.at(z) * BUSY + this.at(x); return this.shops[i] + 7 * this.stages[i]; }
  /** From 0 to 1: 1 is where a city goes out at night, Times Square or Shibuya. In Asia that is where the most shops are, elsewhere where the theaters are. */
  glitter(x: number, z: number, asia: boolean): number {
    let shops = 0, stages = 0;
    for (const a of [-110, 0, 110]) for (const b of [-110, 0, 110]) { const i = this.at(z + b) * BUSY + this.at(x + a); shops = Math.max(shops, this.shops[i] + 7 * this.stages[i]); stages = Math.max(stages, this.stages[i]); }
    return asia ? smooth(48, 95, shops) : smooth(3.4, 6.5, stages) * smooth(14, 40, shops);
  }
  bytes(): Uint8Array { return Uint8Array.from(this.shops, (v, i) => Math.min(255, (v + 7 * this.stages[i]) * 2)); }
}

const along = (w: Wall, t: number, out: number) => ({ x: w.ax + ((w.bx - w.ax) * t) / w.len + w.nx * out, z: w.az + ((w.bz - w.az) * t) / w.len + w.nz * out });

/** Upright signs, panels for every shop in the house, boards over the road: as is usual in this country, on the fronts that have shops. */
export function hangMore(shops: Map<Wall, Named[]>, walls: Wall[], region: Region, mask: Mask, bustle: Bustle, under: Over, front: Front, pois: Named[], trim: Trim, x0: number, z0: number): Hang[] {
  const out: Hang[] = [], { hung } = region.street, iron = 0x33383b, all = new Map(shops);
  // Where shops stand on every floor a house without one on the map has some all the same: with the names of those around it.
  if (hung.up + hung.stack > 0.3) for (const w of walls) if (w.units && w.h > 7 && w.len > 3.5 && !all.has(w)) {
    const x = (w.ax + w.bx) / 2, z = (w.az + w.bz) / 2;
    if (bustle.many(x, z) < 12 || hash(Math.round((w.ax + x0) * 10), Math.round((w.az + z0) * 10), 3) > 0.7 || !front(w)) continue;
    const near = pois.filter((p) => p.shop && Math.abs(p.x - x) < 45 && Math.abs(p.z - z) < 45); if (near.length) all.set(w, near);
  }
  for (const [w, list] of all) {
    const r = (k: number, i = 0) => hash(Math.round((w.ax + x0) * 10), Math.round((w.az + z0) * 10), k * 97 + i), { ref, fh } = w, top = w.y + w.h, bay = w.len / w.bays, busy = smooth(14, 45, bustle.many((w.ax + w.bx) / 2, (w.az + w.bz) / 2));
    const tx = (w.bx - w.ax) / w.len, tz = (w.bz - w.az) / w.len, name = (i: number) => list[(i + Math.floor(r(1) * list.length)) % list.length].name;
    let nth = 0;
    /** A sign that stands out from the wall, read by those who come along the street. */
    const out_ = (t: number, y: number, gap: number, wide: number, high: number, deep: number, text: string, seed: number, dull = false) => {
      const p = along(w, t, gap + wide / 2);
      if (under(p.x, p.z)) return;
      out.push({ x: p.x + x0, y, z: p.z + z0, nx: tx, nz: tz, w: wide, h: high, deep, name: text, seed, dull });
      const q = { ...along(w, t, 0), tx, tz, nx: w.nx, nz: w.nz };
      for (const s of high > 0.9 ? [-0.36, 0.36] : [gap > 1 ? 0.5 : 0.3]) trim.box(q, -0.025, 0.025, y + s * high - 0.025, y + s * high + 0.025, 0, gap + (gap > 1 ? wide : 0.06), iron);
    };
    // How far is it to the other side of the road?
    let room = 0; for (let d = 4; d < 22 && !room; d += 1.5) { const p = along(w, w.len / 2, d); if (mask.at(p.x, p.z) & HOUSE) room = d; } room ||= 22;
    for (let i = 0, n = Math.max(1, Math.round(w.len / 6.5)); i < n; i++) {
      const t = Math.min(w.len - 0.35, Math.max(0.35, Math.round(((i + 0.15 + 0.7 * r(2, i)) * w.len) / n / bay) * bay)), u = shopAt(w, t);
      if (!u) continue;
      const low = Math.max(u.board + 0.75, u.high + 3.9), high = top - low - 0.5, seed = r(3, i), share = (v: number) => v + (1 - v) * busy * v;
      if (w.h > 7 && r(4, i) < share(hung.stack) && list.length > 2) {
        const wide = 1.05 + 0.3 * r(5, i), h = 0.56 + 0.2 * r(6, i), m = Math.min(Math.floor(high / (h + 0.05)), 2 + Math.floor(r(7, i) * 6), list.length);
        for (let k = 0; k < m; k++) out_(t, low + h / 2 + k * (h + 0.05), 0.22, wide, h, 0.24, name(nth++), r(8, i * 9 + k));
      } else if (high > 2.6 && r(9, i) < share(hung.up)) {
        const wide = 0.72 + 0.45 * r(10, i), h = Math.min(high, wide * 7.8, 2.8 + r(11, i) * (w.h > 16 ? 6.5 : 3.5)), text = name(nth++);
        out_(t, low + h / 2 + r(12, i) * Math.min(3, high - h), 0.2, wide, h, 0.26, text, seed);
      } else if (high > 2 && room > 9 && r(13, i) < share(hung.over)) {
        const flat = r(14, i) < 0.62, wide = Math.min(room * 0.36, flat ? 2.3 + r(15, i) * 2.6 : 1.1 + r(15, i) * 0.5), h = flat ? wide * (0.3 + 0.16 * r(16, i)) : Math.min(high, 3 + r(16, i) * 3.5), gap = flat ? 0.3 + r(17, i) * 0.8 : 0.6 + r(17, i) * Math.min(2, room * 0.12);
        out_(t, low + 0.6 + h / 2 + r(18, i) * Math.max(0, Math.min(6, high - h - 0.6)), gap, wide, h, 0.3, name(nth++), seed);
      } else if (r(19, i) < hung.small && nth < list.length) {
        const text = name(nth++), wide = Math.min(1.05, 0.55 + text.length * 0.02);
        const band = signBand(u);
        if (band.h > 0.25) out_(t, band.y, 0.14, wide, Math.min(band.h, wide * (text.length > 9 ? 0.62 : 0.45)), 0.07, text, seed, true);
      }
      // Boards along the upper floors, between the rows of windows.
      if (r(20, i) < hung.flat) for (let f = 1 + Math.floor(r(21, i) * 1.6); f < 5 && ref + (f + 1) * fh < top; f++) {
        if (r(22, i * 7 + f) > 0.62) continue;
        const text = name(nth++), wide = Math.min(w.len / n - 0.3, 1 + text.length * 0.34, 5.2), mid = ((i + 0.5) * w.len) / n, p = along(w, mid, 0.12);
        if (wide > 1.2 && ref + f * fh > u.board + 0.6) out.push({ x: p.x + x0, y: ref + (f + 0.02) * fh, z: p.z + z0, nx: w.nx, nz: w.nz, w: wide, h: Math.min(0.8, fh * 0.25), deep: 0.18, name: text, seed: r(23, i * 7 + f) });
      }
    }
  }
  return out;
}

/** Screens over the shops where the crowds are, on high fronts with an open space before them. */
export function screens(walls: Wall[], shops: Map<Wall, Named[]>, region: Region, mask: Mask, bustle: Bustle, under: Over, front: Front, pois: Named[], x0: number, z0: number): Hang[] {
  const out: Hang[] = [], { hung, screens: share } = region.street;
  for (const w of walls) {
    if (!w.street || w.h < 11 || w.len < 4.5) continue;
    const mx = (w.ax + w.bx) / 2, mz = (w.az + w.bz) / 2, level = bustle.glitter(mx, mz, hung.up > 0.2), r = (k: number, i = 0) => hash(Math.round((w.ax + x0) * 10), Math.round((w.az + z0) * 10), k * 131 + i);
    if (level <= 0.05 || r(0) > (0.2 + 0.9 * level) * share || !front(w)) continue;
    // A square or a wide avenue, not a side street.
    let shut = false; for (let d = 3; d < 27 && !shut; d += 1.5) shut = (mask.at(mx + w.nx * d, mz + w.nz * d) & HOUSE) !== 0;
    if (shut || under(mx + w.nx * 2, mz + w.nz * 2)) continue;
    const near = shops.get(w) ?? pois.filter((p) => p.shop && Math.hypot(p.x - mx, p.z - mz) < 45), low = w.y + 5.6, top = Math.min(w.y + w.h - 1, low + 7 + level * 24), cols = Math.max(1, Math.round(w.len / 15)), wide = w.len / cols;
    for (let c = 0; c < cols; c++) for (let y = low + r(1, c) * 1.5, k = 0; top - y > 3; k++) {
      const i = c * 16 + k, ww = Math.min(wide - 0.7, wide * (0.72 + 0.28 * r(2, i))), h = Math.min(top - y, Math.max(2.8, ww * (0.35 + r(3, i) * r(3, i) * 1.5)));
      if (r(4, i) < 0.35 + level * 0.6) { const p = along(w, (c + 0.5) * wide, 0.25); out.push({ x: p.x + x0, y: y + h / 2, z: p.z + z0, nx: w.nx, nz: w.nz, w: ww, h, deep: 0.45, name: near.length ? near[Math.floor(r(5, i) * near.length)].name : '', seed: r(6, i), screen: true }); }
      y += h + 0.35 + r(7, i) * 1.2;
    }
  }
  return out;
}

type AtWall = (s: StreetSign, x: number, z: number) => StreetSign;

/** Try the fascia, then the piers between windows. Allow for looking up under the projecting hem. */
function fit(w: Wall, start: boolean, sign: StreetSign, x0: number, z0: number, boards: (Shop | Hang)[], atWall?: AtWall) {
  const bay = w.len / w.bays, row = w.ref + Math.ceil((w.y + 2.5 - w.ref) / w.fh) * w.fh;
  const blocks: { t: number; half: number; bottom: number; top: number }[] = [];
  for (const b of boards) {
    const x = b.x - x0 - w.ax, z = b.z - z0 - w.az, out = x * w.nx + z * w.nz;
    if (out < -0.1 || out > 2.6 || b.y - b.h / 2 > w.y + 5.4) continue;
    const t = (x * (w.bx - w.ax) + z * (w.bz - w.az)) / w.len;
    if (t < -b.w || t > w.len + b.w) continue;
    const deep = 'deep' in b ? b.deep : 0.06, half = (b.w * Math.abs(b.nx * w.nx + b.nz * w.nz) + deep * Math.abs(b.nx * w.nz - b.nz * w.nx)) / 2;
    blocks.push({ t, half: half + 0.15, bottom: b.y - b.h / 2, top: b.y + b.h / 2 + out * 0.25 });
  }
  blocks.sort((a, b) => a.bottom - b.bottom);
  // Rain pipes come down beside the ends of every shop, see scene/fittings.ts. Cross one only where nothing else is left.
  for (const pipes of w.units && w.bays > 3 ? [true, false] : [false]) for (const scale of [1, 0.82, 0.68]) {
    const half = sign.w * scale / 2 + 0.22, edge = Math.min(w.len / 2, half);
    for (const d of [edge, bay, 1.5 * bay, 2 * bay, 3 * bay - half, 3 * bay + half]) {
      if (d < edge || d > w.len - 0.1 || d > 5) continue;
      const t = start ? d : w.len - d, p = along(w, t, 0.035), x = p.x + x0, z = p.z + z0;
      const s = atWall?.(sign, x, z) ?? sign, k = Math.min(scale, (2 * Math.min(t, w.len - t) - 0.2) / s.w);
      if (k < 0.55) continue;
      if (pipes && Math.abs(t - Math.max(1, Math.min(Math.ceil(w.bays / 3) - 1, Math.round(t / bay / 3))) * 3 * bay) < s.w * k / 2 + 0.2) continue;
      const width = s.w * k, h = s.h * k, pier = 2 * Math.abs(t - Math.round(t / bay) * bay) + width < (w.pier ?? 0.44 * bay);
      const u = shopAt(w, t), floor = u?.floor ?? w.y;
      let bottom = floor + 2.5 - h / 2, top = Math.min(floor + 5 + h / 2, w.y + w.h - 0.2);
      if (!u && !pier) { bottom = Math.max(bottom, row - w.fh * 0.1); top = Math.min(top, row + (w.sill ?? 0.12 * w.fh)); }
      for (const unit of w.units ?? []) if (unit && Math.abs(t - unit.mid) < (unit.wide + width) / 2) {
        bottom = Math.max(bottom, unit.floor + Math.max(SHOP_HEAD, unit.h * 0.7) + 0.12);
        if (!pier) top = Math.min(top, unit.clear);
        if (unit.cloth) {
          const a = awningOf(unit);
          if (Math.abs(t - unit.mid) < (a.width + width) / 2 + 0.04) bottom = Math.max(bottom, a.top + 0.06 + Math.max(0, a.out * 0.65 - a.drop));
        }
      }
      for (const b of blocks) if (Math.abs(t - b.t) < b.half + width / 2 && b.bottom < Math.max(floor + 3.9, bottom + h + 0.08)) bottom = Math.max(bottom, b.top + 0.08);
      if (bottom + h <= top) return { x, y: bottom + h / 2, z, metal: k === 1 ? s : { ...s, w: width, h } };
    }
  }
}

/** The names of both streets on the houses at a corner. Each street has its plate on up to two of them, on opposite sides. */
export function hangPlates(corners: Corner[], walls: Wall[], x0: number, z0: number, atWall?: AtWall, boards: (Shop | Hang)[] = []) {
  const taken = [...boards], placed: Corner['plates'] = [], C = 32, cells = new Map<number, Wall[]>();
  for (const w of walls) if (w.street && w.h > 3.4 && w.len > 1.3) for (const [x, z] of [[w.ax, w.az], [w.bx, w.bz]]) { const k = Math.floor(x / C) * 4096 + Math.floor(z / C), c = cells.get(k); if (c) { if (!c.includes(w)) c.push(w); } else cells.set(k, [w]); }
  for (const c of corners) {
    if (c.signs && !onWall(c.signs[0])) continue;
    const x = c.x - x0, z = c.z - z0;
    for (const [name, dx, dz] of [[c.a, c.ax, c.az], [c.b, c.bx, c.bz]] as [string, number, number][]) {
      const metal = c.signs?.[name === c.a ? 0 : 1], s = sizeOf(name, metal);
      const found: { w: Wall; start: boolean; far: number; side: number; way: number }[] = [];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const w of cells.get((Math.floor(x / C) + i) * 4096 + Math.floor(z / C) + j) ?? []) {
        if (Math.abs(w.nx * dx + w.nz * dz) > 0.35 || (!metal && w.len < s.w + 0.2)) continue; // it does not look onto this street
        const [px, pz] = Math.hypot(w.ax - x, w.az - z) < Math.hypot(w.bx - x, w.bz - z) ? [w.ax, w.az] : [w.bx, w.bz], ex = px - x, ez = pz - z, a = ex * dx + ez * dz, o = ez * dx - ex * dz;
        // The end of the wall that is closer to the crossing, and the wall must look towards the street and not away from it.
        if (Math.abs(a) > 26 || Math.abs(o) > 24 || Math.abs(o) < 2 || (ex * w.nx + ez * w.nz) > 0) continue;
        found.push({ w, start: px === w.ax && pz === w.az, far: Math.abs(a) + Math.abs(o) * 0.5, side: Math.sign(o), way: Math.sign(a) });
      }
      found.sort((p, q) => p.far - q.far);
      let first: typeof found[number] | undefined;
      for (const f of found) {
        if (first && (f.side === first.side || f.way === first.way)) continue;
        if (metal) {
          // Two crossings close together share the plates between them.
          const [ex, ez] = f.start ? [f.w.ax + x0, f.w.az + z0] : [f.w.bx + x0, f.w.bz + z0], twin = placed.find((p) => p.name === name && p.nx * f.w.nx + p.nz * f.w.nz > 0.9 && Math.hypot(p.x - ex, p.z - ez) < 8);
          if (twin) { c.plates.push({ ...twin, shared: true }); if (first) break; first = f; continue; }
          const p = fit(f.w, f.start, metal, x0, z0, taken, atWall);
          if (!p) continue;
          const at = { name, ...p, nx: f.w.nx, nz: f.w.nz };
          c.plates.push(at); placed.push(at); taken.push({ ...at, w: p.metal.w, h: p.metal.h, deep: 0.03, seed: 0 });
        } else {
          const t = f.start ? s.w / 2 + 0.35 : f.w.len - (s.w / 2 + 0.35);
          const { ref, fh } = f.w, p = along(f.w, t, 0.035), u = shopAt(f.w, t), y = Math.min(u ? Math.min(u.clear - s.h / 2, u.board + 0.14 * u.h + s.h / 2) : Math.max(f.w.y + 2.7, ref + fh * 0.98), f.w.y + f.w.h - 0.6);
          c.plates.push({ name, x: p.x + x0, y, z: p.z + z0, nx: f.w.nx, nz: f.w.nz });
        }
        if (first) break;
        first = f;
      }
    }
  }
}
