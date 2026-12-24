import { clamp, mercX, mercY, TILES } from '../shared/geo';
import type { Emblem } from '../shared/types';
import type { House } from './buildings';
import type { Raw } from './facts';
import { areaOf, inRing } from './rings';

type Finish = { wall?: 'brick' | 'painted brick' | 'stone' | 'terracotta' | 'concrete' | 'stucco' | 'glass' | 'metal' | 'wood' | 'shingle' | 'panels'; color?: string };
export interface Front extends Finish {
  trim?: string; floors?: number; ground?: Finish;
  windows?: 'punched' | 'ribbon' | 'arched' | 'loft' | 'bay' | 'curtain' | 'none';
  top?: 'cornice' | 'parapet' | 'gable' | 'flat' | 'mansard';
}
type Sign = Partial<Omit<Emblem, 'x' | 'y' | 'z' | 'nx' | 'nz'>> & { shape: Emblem['shape']; up?: number; street?: string };
export interface Entry extends Front { at: [number, number]; name?: string; signs?: Sign[] }
export interface Page {
  outline: Raw; built: House[]; front?: Front; high: number;
  signs: { x: number; z: number; name?: string; sign: Sign }[];
}

const inside = (o: Raw, x: number, z: number) => inRing(o.rings[0], x, z) && !o.rings.some((r, i) => i && inRing(r, x, z));
/** Distance to a segment, including its ends. */
function gap(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}
function find(raw: Raw[], x: number, z: number) {
  let best: Raw | undefined, least = 6;
  for (const o of raw) {
    if (x < o.x0 - 6 || x > o.x1 + 6 || z < o.z0 - 6 || z > o.z1 + 6) continue;
    let d = Infinity;
    if (inside(o, x, z)) d = 0;
    else for (const r of o.rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) d = Math.min(d, gap(x, z, r[j], r[j + 1], r[i], r[i + 1]));
    if (d > least) continue;
    // Prefer the whole outline over a part, and a shop over a canopy above it.
    if (best && d === least && (best.hidden !== o.hidden ? best.hidden : best.lo !== o.lo ? best.lo < o.lo : Math.abs(areaOf(best.rings[0])) <= Math.abs(areaOf(o.rings[0])))) continue;
    best = o; least = d;
  }
  return best;
}

/** The street map has no building IDs. A part sits inside the outline that the map says to hide. */
function partOf(o: Raw, whole: Raw) {
  if (o === whole) return true;
  if (whole.group) return whole.group === o.group;
  if (!whole.hidden || o.hidden || o.x0 < whole.x0 - 1 || o.x1 > whole.x1 + 1 || o.z0 < whole.z0 - 1 || o.z1 > whole.z1 + 1) return false;
  const r = o.rings[0], x = (o.x0 + o.x1) / 2, z = (o.z0 + o.z1) / 2;
  if (inside(whole, x, z)) return true;
  for (let i = 0; i < r.length; i += 2) if (inside(whole, 0.98 * r[i] + 0.02 * x, 0.98 * r[i + 1] + 0.02 * z)) return true;
  return false;
}

/** A wall description and several shops at different points can all belong to one building. */
export function readBook(raw: Raw[], list: Entry[], tx: number, ty: number, size: number) {
  const pages: Page[] = [];
  for (const { at, name, signs, ...front } of list) {
    const x = (mercX(at[1]) * TILES - tx) * size, z = (mercY(at[0]) * TILES - ty) * size, o = find(raw, x, z);
    if (!o) continue;
    let page = o.book;
    if (!page) {
      const outline = o.group ? raw.find((b) => b.hidden && b.group === o.group) ?? o : o;
      page = { outline, built: [], high: 0, signs: [] };
      pages.push(page);
      for (const part of raw) if (partOf(part, outline)) {
        part.book = page;
        if (!part.hidden) page.high = Math.max(page.high, part.hi || part.floors * 3.3);
      }
    }
    if (Object.keys(front).length) page.front = { ...page.front, ...front };
    if (signs) for (const sign of signs) page.signs.push({ x, z, name, sign });
  }
  return pages;
}
