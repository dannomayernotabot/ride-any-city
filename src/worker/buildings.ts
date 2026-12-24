import earcut from 'earcut';
import type { VectorTileLayer } from '@mapbox/vector-tile';
import { hash, clamp } from '../shared/geo';
import type { Region } from '../shared/region';
import { RISE } from '../shared/types';
import { GRAVEL, Ground, HOUSE, Mask, ROAD, SHINGLE, Surf, YARD } from './geom';
import { bulb, columns, dome, door as portal, type Grand, grandOf, nave, pagoda, type Plan, point, type Site, steeple, stoneOf, sweep, timber } from './grand';
import { type Spot, Trim } from './trim';
import { EXT } from './ways';

/** Kinds of front, drawn by the shader in scene/materials.ts. */
export const HOME = 0, BRICK = 1, PLASTER = 2, GLASS = 3, BANDS = 4, SHED = 5, HALL = 6, BLANK = 7;

export interface House {
  rings: number[][]; h: number; min: number; area: number; seed: number;
  style: number; rgb: number; roof: number; shop: boolean; ghost: boolean; ref: number;
  /** A church, a palace and so on. whole: the map has no parts for it, only the outline. */
  grand?: Grand; whole?: boolean;
  /** What closes the top of a part that nothing else stands on. */ cap?: Cap;
}
export interface Wall { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; len: number; y: number; h: number; street: boolean; used: number[] }

export function areaOf(r: number[]): number {
  let a = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1];
  return a / 2;
}
export function inRing(r: number[], x: number, z: number): boolean {
  let hit = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
    if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) hit = !hit;
  return hit;
}

/** Outer rings with their holes, in metres from the corner of the tile. */
export function polygons(geo: { x: number; y: number }[][], k: number): number[][][] {
  const out: number[][][] = [];
  let sign = 0;
  for (const g of geo) {
    const r: number[] = [];
    for (const p of g) if (!r.length || r[r.length - 2] !== p.x * k || r[r.length - 1] !== p.y * k) r.push(p.x * k, p.y * k);
    if (r.length > 4 && r[0] === r[r.length - 2] && r[1] === r[r.length - 1]) r.length -= 2;
    const a = areaOf(r);
    if (r.length < 6 || Math.abs(a) < 0.5) continue;
    sign ||= Math.sign(a);
    if (Math.sign(a) === sign || !out.length) out.push([r]); else out[out.length - 1].push(r);
  }
  return out;
}

export function readHouses(layer: VectorTileLayer | undefined, size: number, region: Region, seed: number, keepOut: (x: number, z: number) => boolean, near: boolean, sights: Sight[] = []): House[] {
  const out: House[] = [];
  if (!layer) return out;
  const k = size / layer.extent, edge = (62 / EXT) * size, raw: Raw[] = [];
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i), q = f.properties;
    if (f.type !== 3) continue;
    const hi = Number(q.render_height ?? 5), lo = Number(q.render_min_height ?? 0), given = String(q.colour ?? '');
    if (lo && hi <= lo) continue;
    // One entry of the map holds hundreds of houses that happen to have the same height and colour.
    for (const rings of polygons(f.loadGeometry(), k)) {
      const r = rings[0];
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let a = 0; a < r.length; a += 2) { x0 = Math.min(x0, r[a]); x1 = Math.max(x1, r[a]); z0 = Math.min(z0, r[a + 1]); z1 = Math.max(z1, r[a + 1]); }
      raw.push({ rings, x0, x1, z0, z1, lo, hi, given, hidden: !!q.hide_3d });
    }
  }
  settle(raw);
  const kinds = near ? name(raw, sights, region) : new Map<Raw, { kind: Grand; whole: boolean }>();
  for (const o of raw) {
      const { rings, x0, x1, z0, z1, given, lo: min, hi: tall } = o;
      if (o.hidden) continue;
      // A house on the edge is in both tiles; the one that holds its middle draws it. Large ones are cut off instead, and both draw their part.
      const torn = x0 <= -edge || z0 <= -edge || x1 >= size + edge || z1 >= size + edge, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if (!torn && (mx < 0 || mz < 0 || mx >= size || mz >= size)) continue;
      if (keepOut(mx, mz)) continue;
      const use = torn ? rings.map((o) => trim(o, size)).filter((o) => o.length > 5) : rings;
      if (!use.length) continue;
      const area = Math.abs(areaOf(use[0])), s = hash(seed, Math.round(mx * 8), Math.round(mz * 8)), r2 = hash(seed + 9, Math.round(mx * 8), Math.round(mz * 8));
      if (area < 6) continue;
      // Five metres is what the map says when it does not know.
      let h = tall === 5 && !min ? guess(area, s) : tall;
      if (h - min < 1) h = min + 2.5;
      if (!near && h < 14 && area < 1500) continue;
      let style = styleOf(h, area, s, region);
      if (style !== HOME && style !== SHED) style = given === '#5a81a0' ? (h > 20 ? GLASS : BANDS) : given === '#bd8161' && h < 90 ? BRICK : style;
      const grand = kinds.get(o);
      if (grand) style = grand.kind === 'temple' ? BLANK : HALL;
      const own = MATERIALS.has(given) ? -1 : (NAMED[given] ?? (/^#[0-9a-f]{6}$/i.test(given) ? parseInt(given.slice(1), 16) : -1));
      out.push({
        rings: use, h, min, area, seed: s, style, shop: false, ghost: false, ref: 0,
        rgb: own > 0x181818 && grand?.kind !== 'temple' ? calm(own) : grand ? stoneOf(grand.kind, r2, region) : colourOf(style, r2, region), grand: grand?.kind, whole: grand?.whole, cap: grand && !grand.whole ? capOf(o, raw, grand.kind) : undefined,
        roof: region.roofs[Math.floor(r2 * 97) % region.roofs.length],
      });
  }
  return out;
}
interface Raw { rings: number[][]; x0: number; x1: number; z0: number; z1: number; lo: number; hi: number; given: string; hidden: boolean }
export interface Sight { x: number; z: number; cls: string; sub: string; /** Everything low this close belongs to it. */ all?: number }
const holds = (o: Raw, x: number, z: number) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && inRing(o.rings[0], x, z);

/** The map often leaves out the lower floors of a tower. Parts that would hang in the air are brought down to the ground. */
export function settle(raw: Raw[]) {
  for (const b of raw) {
    if (b.lo <= 2.4 || b.hidden) continue;
    const r = b.rings[0], n = r.length / 2, cx = r.reduce((a, v, i) => a + (i % 2 ? 0 : v), 0) / n, cz = r.reduce((a, v, i) => a + (i % 2 ? v : 0), 0) / n, below = raw.filter((o) => o !== b && o.lo < b.lo - 0.5 && o.hi >= b.lo - 1.5 && o.x1 > b.x0 && o.x0 < b.x1 && o.z1 > b.z0 && o.z0 < b.z1);
    let held = 0, outline = 0;
    for (let i = 0; i < r.length; i += 2) {
      const x = r[i] + (cx - r[i]) * 0.1, z = r[i + 1] + (cz - r[i + 1]) * 0.1, on = below.filter((o) => holds(o, x, z));
      if (on.some((o) => !o.hidden)) held++; else if (on.length) outline++;
    }
    // Without anything below, a low long part is a bridge between two houses; a tall one is a tower.
    if (held < n * 0.3 && (outline > n * 0.5 || (b.hi - b.lo > 20 && Math.abs(areaOf(r)) > 300))) b.lo = 0;
  }
}
type Cap = 'dome' | 'spire' | 'ridge' | 'sweep';
/** The map tells how high a part is but not that it is a dome or a spire. Its ground plan gives that away. */
function capOf(o: Raw, raw: Raw[], kind: Grand): Cap | undefined {
  const r = o.rings[0], n = r.length / 2, area = Math.abs(areaOf(r)), p = o.rings.length === 1 ? tight(r, area) : null, x = (o.x0 + o.x1) / 2, z = (o.z0 + o.z1) / 2;
  if (!p || raw.some((q) => q !== o && !q.hidden && q.hi > o.hi + 0.5 && holds(q, x, z))) return undefined;
  if (kind === 'temple') return p.fill > 0.7 && p.w < 22 && area > 40 ? 'sweep' : undefined;
  if (n >= 8 && p.w / p.l > 0.85 && p.fill > 0.7 && p.fill < 0.87 && area > 6) return 'dome';
  if (kind !== 'church') return undefined;
  if (p.fill > 0.8 && p.w / p.l > 0.75 && area < 110) return 'spire';
  return p.fill > 0.82 && p.l / p.w > 1.5 && p.w > 3 && p.w < 13 ? 'ridge' : undefined;
}
/** Finds the churches, palaces and so on among the houses. */
function name(raw: Raw[], sights: Sight[], region: Region) {
  const out = new Map<Raw, { kind: Grand; whole: boolean }>();
  for (const s of sights) {
    const g = grandOf(s.cls, s.sub, region);
    if (!g) continue;
    if (s.all) for (const o of raw) { const a = Math.abs(areaOf(o.rings[0])) - o.rings.slice(1).reduce((n, r) => n + Math.abs(areaOf(r)), 0); if (!o.hidden && !o.lo && o.hi < 60 && a > 18 && a < 9000 && Math.hypot((o.x0 + o.x1) / 2 - s.x, (o.z0 + o.z1) / 2 - s.z) < s.all) out.set(o, { kind: g.kind, whole: true }); }
    const fits = raw.filter((o) => o.lo < 2.4 && holds(o, s.x, s.z)).map((o) => ({ o, area: Math.abs(areaOf(o.rings[0])) })).filter(({ o, area }) => area > g.from && area < g.to && (o.hidden || o.hi < g.high)).sort((a, b) => +b.o.hidden - +a.o.hidden || a.area - b.area)[0]?.o;
    if (!fits) continue;
    if (!fits.hidden) out.set(fits, { kind: g.kind, whole: true });
    else for (const o of raw) if (!o.hidden && o.x0 > fits.x0 - 1 && o.x1 < fits.x1 + 1 && o.z0 > fits.z0 - 1 && o.z1 < fits.z1 + 1) { const r = o.rings[0]; if (holds(fits, (o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2) || holds(fits, (r[0] + r[2] + r[4]) / 3, (r[1] + r[3] + r[5]) / 3)) out.set(o, { kind: g.kind, whole: false }); }
  }
  return out;
}
/** Colours that only stand for glass, brick, wood and so on: those get their own shades here. */
const MATERIALS = new Set(['#5a81a0', '#bd8161', '#85552e', '#eeeeee', '#b7b1a6', '#b4a995', '#b1ada8', '#cec8bf']);
const NAMED: Record<string, number> = {
  white: 0xeeeae0, gray: 0x8c8c8a, grey: 0x8c8c8a, lightgray: 0xc4c4c0, lightgrey: 0xc4c4c0, darkgray: 0x6a6a6a, silver: 0xb4b8bb, black: 0x2c2d30, tan: 0xcdb391, beige: 0xe4dcc2, brown: 0x7a4f35,
  red: 0x9c3a2e, maroon: 0x6d2a2a, orange: 0xc98048, yellow: 0xdfc06a, green: 0x55785a, teal: 0x3f7f7c, blue: 0x4a6a8f, lightblue: 0x9cb9cc, pink: 0xd9a5a0,
};
/** The map has pure red and bright orange. Nobody paints a house like that, and the sun makes it glow. */
export function calm(rgb: number): number {
  const c = [rgb >> 16, (rgb >> 8) & 255, rgb & 255], most = Math.max(...c), s = most ? (most - Math.min(...c)) / most : 0;
  if (s < 0.45) return rgb;
  const k = (0.45 + (s - 0.45) * 0.28) / s, top = Math.min(most, 150 + (most - 150) * 0.22);
  return c.reduce((a, v) => a * 256 + Math.round(((most - (most - v) * k) / most) * Math.min(most, top)), 0);
}
const guess = (area: number, r: number) =>
  area < 40 ? 2.8 + r * 0.8 : area < 130 ? 4.5 + r * 3 : area < 420 ? 6 + r * 8 : area < 2200 ? 8 + r * 11 : 8 + r * 5;

function styleOf(h: number, area: number, r: number, region: Region): number {
  if (h <= 11.5 && area < 340) return h > 6.5 && area < 260 && r < region.rows ? BRICK : HOME;
  if (h > 75) return r < 0.62 ? GLASS : r < 0.86 ? BANDS : PLASTER;
  if (h > 30) return r < 0.28 ? GLASS : r < 0.56 ? BANDS : r < 0.56 + region.brick * 0.4 ? BRICK : PLASTER;
  if (h < 14 && area > 2600) return r < 0.6 ? SHED : BANDS;
  return r < region.brick ? BRICK : r > 0.9 ? BANDS : PLASTER;
}
const BRICKS = [0x8d4a38, 0x9c5843, 0x7d4636, 0xa46a50, 0x85503f, 0xb08a6c, 0x6e4438];
const GLASSES = [0x5d7485, 0x4b6070, 0x6b8791, 0x3f505e, 0x7b8f99, 0x54707a, 0x8a969b];
function colourOf(style: number, r: number, region: Region): number {
  const list = style === BRICK ? BRICKS : style === GLASS ? GLASSES : region.walls;
  return list[Math.floor(r * list.length) % list.length];
}
/** Cuts a ring off at the edges of the tile. */
function trim(r: number[], size: number): number[] {
  for (const [a, b, c] of [[1, 0, 0], [-1, 0, size], [0, 1, 0], [0, -1, size]]) {
    const out: number[] = [];
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const d = a * r[i] + b * r[i + 1] + c, e = a * r[j] + b * r[j + 1] + c;
      if (d >= 0 !== e >= 0) { const t = e / (e - d); out.push(r[j] + (r[i] - r[j]) * t, r[j + 1] + (r[i + 1] - r[j + 1]) * t); }
      if (d >= 0) out.push(r[i], r[i + 1]);
    }
    r = out;
    if (r.length < 6) return [];
  }
  return r;
}

const FLOOR = [2.9, 3.3, 3.2, 3.9, 3.8, 5.5, 7.2, 3.2];
const BAY = [3.1, 2.35, 2.9, 1.6, 6, 6, 4.2, 3];

export function buildHouses(list: House[], g: Ground, mask: Mask, wall: Surf, roof: Surf, region: Region, near: boolean, onRoad: (x: number, z: number) => boolean = () => false): { solid: number[]; walls: Wall[]; bits: number[] } {
  const solid: number[] = [], walls: Wall[] = [], bits: number[] = [], size = g.size, trim = new Trim(roof, bits);
  for (const b of list) {
    let sum = 0, n = 0, low = Infinity, high = -Infinity;
    for (let i = 0; i < b.rings[0].length; i += 2) { const y = g.height(b.rings[0][i], b.rings[0][i + 1]); sum += y; n++; low = Math.min(low, y); high = Math.max(high, y); }
    // Brick row houses stand on a high ground floor with steps up to the door.
    const row = near && b.style === BRICK && !b.shop && !b.ghost && !b.min && b.area < 420 && b.h > 7 && b.h < 24 && (b.seed * 31) % 1 < 0.72;
    const ref = (b.ref = low + Math.min(high - low, 2.5) * 0.6 + (row ? 0.75 : 0)), base = ref + b.min;
    const plan = near && b.grand && ((b.whole && !b.min) || b.cap) ? gable(b, 1e3, 0) : null, church = plan && b.grand === 'church' && (b.whole ? plan.fill > 0.8 && plan.w < 13 : b.cap === 'ridge');
    const hall = plan && b.grand === 'temple' && plan.fill > 0.6 && plan.w < 30, tall = hall && b.h > 17 && b.h > plan.w * 3.4;
    const pitched = church ? plan : near && b.style === HOME && b.min === 0 && b.area > 35 && b.seed < region.gable ? gable(b) : null;
    const flat = b.style !== HOME && b.h > 6 ? 0.8 : 0.25;
    const rise = church ? Math.min(clamp(plan.w * 1.05, 2.5, 11), (b.h - b.min) * 0.5) : pitched ? clamp(pitched.w * 0.62, 1, 3.4) : 0, top = hall ? ref + (tall ? Math.min(5, b.h * 0.12) : Math.max(2.7, b.h * 0.45)) : church ? ref + (b.whole ? Math.max(4.5, b.h - rise * 0.6) : b.h - rise) : plan && (b.cap === 'dome' || b.cap === 'spire') ? ref + Math.max(b.min + 0.4, b.h - plan.w * (b.cap === 'dome' ? 1.05 : 3.4)) : ref + (pitched ? Math.max(2.5, b.h - rise * 0.55) : b.h);
    const floors = Math.max(1, Math.round((top - ref) / FLOOR[b.style])), fh = (top - ref) / floors;
    const always = b.style === GLASS || b.style === BANDS, parts: Part[] = [];
    b.rings.forEach((r, ri) => {
      const turn = Math.sign(areaOf(r)) === (ri ? -1 : 1) ? 1 : -1, first = parts.length;
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const [ax, az, bx, bz] = turn > 0 ? [r[j], r[j + 1], r[i], r[i + 1]] : [r[i], r[i + 1], r[j], r[j + 1]];
        const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        if (len < 0.15) continue;
        if ((ax < 0.01 && bx < 0.01) || (az < 0.01 && bz < 0.01) || (ax > size - 0.01 && bx > size - 0.01) || (az > size - 0.01 && bz > size - 0.01)) continue;
        const nx = dz / len, nz = -dx / len, mx = (ax + bx) / 2, mz = (az + bz) / 2, ga = g.height(ax, az), gb = g.height(bx, bz);
        const hidden = near && (!b.grand || b.whole) && (mask.at(mx + nx * 1.7, mz + nz * 1.7) & HOUSE) !== 0 && b.h < 40;
        let street = false;
        if (near) for (let d = 1.5; d < 15 && !street; d += 1.5) { const m = mask.at(mx + nx * d, mz + nz * d); if (m & ROAD) street = true; else if (d > 2 && m & HOUSE) break; }
        const style = hidden || (!always && len < 1.7) ? BLANK : b.style;
        parts.push({ ax, az, bx, bz, nx, nz, len, ga, gb, street, style, bays: Math.max(1, Math.round(len / BAY[b.style])), outer: !ri, prev: parts.length - 1, next: parts.length + 1 });
      }
      // In the order in which the ring was drawn: its first and its last side meet.
      if (parts.length > first) { parts[first].prev = parts.length - 1; parts[parts.length - 1].next = first; }
      if (turn < 0) for (let k = first; k < parts.length; k++) [parts[k].prev, parts[k].next] = [parts[k].next, parts[k].prev];
    });
    const door = near && !b.ghost && !b.min && (b.style === HOME || b.style === BRICK || b.style === PLASTER) ? doorOf(b, parts, g, ref, onRoad) : null;
    const main = near && b.grand && !b.min ? parts.filter((p) => p.outer && p.street && p.style !== BLANK).sort((p, q) => q.len - p.len)[0] : null;
    for (const p of parts) {
      const { ax, az, bx, bz, nx, nz, len, ga, gb, street, style, bays } = p, y0 = b.min ? base : ga - 0.7, y1 = b.min ? base : gb - 0.7;
      const rgb = b.rgb, shop = b.shop && street && style !== BLANK ? 1 : 0;
      const v = [
        wall.vert(bx, y1, bz, nx, 0, nz, bays, (y1 - ref) / fh, rgb, style),
        wall.vert(ax, y0, az, nx, 0, nz, 0, (y0 - ref) / fh, rgb, style),
        wall.vert(ax, top, az, nx, 0, nz, 0, floors, rgb, style),
        wall.vert(bx, top, bz, nx, 0, nz, bays, floors, rgb, style),
      ];
      // The bay with the door travels in the same number as the floors.
      for (let q = 0; q < 4; q++) wall.more(len / bays, fh, b.seed + shop, floors + 256 * (door?.part === p ? door.bay + 1 : 0));
      wall.quad(v[0], v[1], v[2], v[3]);
      if (near && b.min < 2.4 && !b.ghost) {
        solid.push(ax, az, bx, bz);
        if (len > 2.4) walls.push({ ax, az, bx, bz, nx, nz, len, y: (ga + gb) / 2, h: top - (ga + gb) / 2, street, used: [] });
      }
      if (near && b.grand && p.outer && !b.min && len > 2.6) {
        const q: Spot = { x: ax, z: az, tx: (bx - ax) / len, tz: (bz - az) / len, nx, nz }, ground = Math.min(ga, gb), free = !(mask.at((ax + bx) / 2 + nx * 1.7, (az + bz) / 2 + nz * 1.7) & HOUSE);
        if (b.grand === 'temple') { if (free) timber(trim, q, len, ground, ref, top, b.seed); }
        else if (b.grand === 'civic' && style === HALL && b.h > 6) columns(trim, roof, q, len, bays, ground, ref, top, b.rgb, p === main);
        else if (p === main && len > 3) portal(trim, { ...q, x: (ax + bx) / 2, z: (az + bz) / 2 }, ref, (ga + gb) / 2 + (onRoad((ax + bx) / 2 + nx * 5, (az + bz) / 2 + nz * 5) ? RISE.walk : 0), Math.min(2.4, len * 0.4), lighter(b.rgb));
      }
      if (near && street && p.outer && style !== BLANK) dress(trim, b, p, parts, region, ref, top, fh, floors, !!shop, !!pitched, door?.part === p ? door.bay : -1);
    }
    if (door) {
      const { part: p, bay, ground } = door, w = p.len / p.bays, t = (bay + 0.5) * w, q: Spot = { x: p.ax + ((p.bx - p.ax) * t) / p.len, z: p.az + ((p.bz - p.az) * t) / p.len, tx: (p.bx - p.ax) / p.len, tz: (p.bz - p.az) / p.len, nx: p.nx, nz: p.nz };
      const home = b.style === HOME, wide = home ? Math.min(0.72, 1.1 / w) * w : 0.4 * w, high = fh * (home ? 0.72 : 0.74), stone = home ? 0xa39e94 : [0x7d5a47, 0xa79f92, 0x8c867c][Math.floor(b.seed * 57) % 3];
      let reach = 0;
      if (ref - ground > 0.1) reach = trim.stoop(q, ref, ground, wide + 0.5, stone);
      if (!home || region.porch < 0.5 || (b.seed * 67) % 1 > region.porch) trim.hood(q, ref, high, wide + (home ? 0.2 : 0.24), home ? 0xe4e1d8 : stone, (b.seed * 43) % 1 < 0.6);
      else { // a small porch
        const out = Math.max(1.3, reach), white = 0xe6e3da, y = ref + high + 0.25;
        trim.box(q, -1.35, 1.35, y, y + 0.16, 0, out + 0.15, white); trim.box(q, -1.25, 1.25, y + 0.16, y + 0.28, 0, out, b.roof);
        for (const s of [-1, 1]) trim.box(q, s * 1.2 - 0.06, s * 1.2 + 0.06, ground - 0.3, y, out - 0.06, out + 0.06, white);
      }
      for (let o = 0.2; o < reach; o += 0.4) for (const s of [-1, 1]) solid.push(q.x + q.tx * s * wide * 0.6 + q.nx * o, q.z + q.tz * s * wide * 0.6 + q.nz * o, q.x + q.tx * s * wide * 0.6 + q.nx * reach, q.z + q.tz * s * wide * 0.6 + q.nz * reach);
      if (reach) solid.push(q.x - q.tx * wide * 0.6 + q.nx * reach, q.z - q.tz * wide * 0.6 + q.nz * reach, q.x + q.tx * wide * 0.6 + q.nx * reach, q.z + q.tz * wide * 0.6 + q.nz * reach);
    }
    if (pitched) { pitch(pitched, top, rise, b, roof, wall); if (!church && (b.seed * 29) % 1 < 0.55) chimney(pitched, top, rise, b, wall, trim); }
    if (!pitched || pitched.fill < 0.93) lid(b.rings, top - (pitched ? 0.02 : flat), b.style === HOME ? b.roof : b.h > 60 ? 0x77787a : shade(b.seed), roof);
    if (plan) {
      const s: Site = { p: plan, ref, top, h: b.h, rgb: b.rgb, roof: b.roof, seed: b.seed, region, style: HALL, tall: FLOOR[HALL], inside: (x, z) => inRing(b.rings[0], x, z) && !b.rings.slice(1).some((o) => inRing(o, x, z)), road: (x, z) => (mask.at(x, z) & ROAD) !== 0 };
      if (b.cap === 'dome') bulb(roof, plan, top, ref + b.h, b.seed, b.rgb); else if (b.cap === 'spire') point(roof, plan, top, ref + b.h, b.seed, b.roof);
      else if (b.cap === 'ridge') { /* the roof is on already */ }
      else if (b.grand === 'church') { if (!pitched && plan.w < 40) { const m = nave(s); if (m) pitch(m, top - flat, clamp(m.w * 1.1, 2, 9), b, roof, wall); } steeple(s, wall, roof); }
      else if (b.grand === 'mosque') dome(s, roof);
      else if (hall) { if (tall) pagoda(s, wall, roof); else sweep(s, roof); }
    }
    if (near && b.area > 380 && b.h > 11 && b.style !== SHED && !b.grand) boxes(b, top - flat, wall, roof);
    if (near && region.tanks && (b.style === BRICK || b.style === PLASTER) && b.h > 17 && b.h < 90 && b.area > 160 && (b.seed * 83) % 1 < 0.5) {
      const r = b.rings[0], x = r.reduce((a, v, i) => a + (i % 2 ? 0 : v), 0) / (r.length / 2), z = r.reduce((a, v, i) => a + (i % 2 ? v : 0), 0) / (r.length / 2);
      if (inRing(r, x, z) && !b.rings.slice(1).some((o) => inRing(o, x, z))) trim.tank(x, z, top - flat, b.seed);
    }
  }
  return { solid, walls, bits };
}
interface Part { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; len: number; ga: number; gb: number; street: boolean; style: number; bays: number; outer: boolean; prev: number; next: number }

/** Where the front door is: on the longest side that faces a street, in the bay where the fewest steps lead up to it. */
function doorOf(b: House, parts: Part[], g: Ground, ref: number, onRoad: (x: number, z: number) => boolean): { part: Part; bay: number; ground: number } | null {
  if (b.shop) return null;
  const front = parts.filter((p) => p.street && p.outer && p.style !== BLANK).sort((p, q) => q.len - p.len)[0];
  if (!front) return null;
  let best: { part: Part; bay: number; ground: number } | null = null, least = 1e9;
  for (let bay = 0; bay < front.bays; bay++) {
    const t = (bay + 0.5) / front.bays, x = front.ax + (front.bx - front.ax) * t, z = front.az + (front.bz - front.az) * t, ground = g.height(x + front.nx * 0.5, z + front.nz * 0.5) + (onRoad(x + front.nx * 5, z + front.nz * 5) ? RISE.walk : 0), up = ref - ground, reach = up > 0.45 ? 0.6 + (up / 0.175) * 0.28 : 0.5;
    if (up > 2.1 || up < -0.4 || onRoad(x + front.nx * (reach + 0.5), z + front.nz * (reach + 0.5))) continue;
    const far = Math.abs(up - 0.4) + Math.abs(bay - (b.seed * 7 % 1 < 0.5 ? 0 : front.bays - 1)) * 0.04;
    if (far < least) { least = far; best = { part: front, bay, ground }; }
  }
  return best;
}

const LEDGES = [0x8f867a, 0x5d4334, 0x2f3b38, 0xb5ada0, 0x3a3634];
const CLOTHS = [0x1f4a38, 0x2a3a5e, 0x8a2a22, 0x33363a, 0xa9702a, 0x1f5f66, 0x6d1f33];
/** Cornices, awnings and fire escapes on a side that faces the street. */
function dress(trim: Trim, b: House, p: Part, parts: Part[], region: Region, ref: number, top: number, fh: number, floors: number, shop: boolean, pitched: boolean, door: number) {
  const tx = (p.bx - p.ax) / p.len, tz = (p.bz - p.az) / p.len, q: Spot = { x: p.ax, z: p.az, tx, tz, nx: p.nx, nz: p.nz }, on = (t: number): Spot => ({ ...q, x: q.x + tx * t, z: q.z + tz * t }), pick = (k: number) => (b.seed * k) % 1;
  if ((b.style === BRICK || b.style === PLASTER) && !pitched && b.h > 5.5 && b.h < 60 && p.len > 2.5) {
    // Around a corner the ledge of the next side joins on.
    const meets = (o: Part | undefined, s: number) => (o && o.street && o.style !== BLANK && o.outer && (tx * o.nx + tz * o.nz) * s > 0.3 ? 1 : 0), out = 0.3 + pick(47) * 0.2;
    trim.cornice(q, p.len, top, b.style === BRICK ? LEDGES[Math.floor(pick(37) * LEDGES.length)] : lighter(b.rgb), meets(parts[p.prev], -1), meets(parts[p.next], 1), out, b.style === BRICK && pick(41) < 0.7);
  }
  const bay = p.len / p.bays;
  if ((b.style === PLASTER || b.style === BRICK) && b.h > 8 && b.h < 45 && p.len > 3 && p.len < 60 && pick(79) < region.balconies) {
    const stone = lighter(b.rgb);
    // In Paris they run along the whole front, on the second and the fifth floor. Elsewhere each window has its own.
    if (region.cc === 'fr') { for (const f of [2, 5]) if (f < floors) trim.balcony(on(p.len / 2), p.len - 0.5, ref + f * fh + fh * 0.13, 0.72, stone); }
    else for (let f = 1; f < Math.min(floors, 6); f++) for (let c = 0; c < p.bays; c++) if (hash(Math.floor(b.seed * 1e6) + f % 2, c) < 0.4) trim.balcony(on((c + 0.5) * bay), bay * 0.78, ref + f * fh + fh * 0.13, 0.85, stone);
  }
  if (shop && p.len > 3 && pick(59) < 0.75) for (let c = 0; c < p.bays; c += 3) {
    const n = Math.min(3, p.bays - c), wide = n * bay - 0.35, mid = (c + n / 2) * bay, y = ref + fh * 0.96, ground = Math.max(p.ga, p.gb);
    if (wide > 1.6 && y - ground > 2.7 && hash(Math.floor(b.seed * 1e6), c) < 0.62) trim.awning(on(mid), wide, y, CLOTHS[Math.floor(hash(Math.floor(b.seed * 1e6), c + 7) * CLOTHS.length)], hash(Math.floor(b.seed * 1e6), c + 3) < 0.5);
  }
  if (region.tanks && b.style === BRICK && b.h > 12 && b.h < 26 && p.bays >= 3 && pick(71) < 0.42) {
    const c = door === 0 ? p.bays - 1 : Math.floor(p.bays / 2);
    trim.escape(on(c * bay), Math.min(bay * 1.9, p.len - 0.6), ref, fh, floors);
  }
}
const lighter = (rgb: number) => { const c = (k: number) => Math.min(238, Math.round(((rgb >> k) & 255) * 0.72 + 70)) << k; return c(16) | c(8) | c(0); };
const shade = (r: number) => [0x8c8a86, 0x6f6e6d, 0xa3a09a, 0x7c7873, 0xb5b2ab][Math.floor(r * 5)];

function lid(rings: number[][], y: number, rgb: number, roof: Surf) {
  const flat = rings.flat(), holes: number[] = [];
  for (let i = 1, at = rings[0].length / 2; i < rings.length; i++) { holes.push(at); at += rings[i].length / 2; }
  const first = roof.count;
  for (let i = 0; i < flat.length; i += 2) roof.vert(flat[i], y, flat[i + 1], 0, 1, 0, flat[i], flat[i + 1], rgb, GRAVEL);
  const t = earcut(flat, holes);
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [t[i] * 2, t[i + 1] * 2, t[i + 2] * 2];
    const up = (flat[b + 1] - flat[a + 1]) * (flat[c] - flat[a]) - (flat[b] - flat[a]) * (flat[c + 1] - flat[a + 1]) > 0;
    roof.tri(first + t[i], first + t[up ? i + 1 : i + 2], first + t[up ? i + 2 : i + 1]);
  }
}

type Pitch = Plan;
/** The tightest box around a small house, if it fills it well enough for a simple roof. */
const gable = (b: House, most = 9, least = 0.74): Pitch | null => { const p = tight(b.rings[0], b.area); return p && p.fill > least && p.w < most ? p : null; };
function tight(r: number[], area: number): Pitch | null {
  let best: Pitch | null = null, small = Infinity;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const len = Math.hypot(r[i] - r[j], r[i + 1] - r[j + 1]);
    if (len < 2) continue;
    const ux = (r[i] - r[j]) / len, uz = (r[i + 1] - r[j + 1]) / len;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let k = 0; k < r.length; k += 2) {
      const a = r[k] * ux + r[k + 1] * uz, c = r[k + 1] * ux - r[k] * uz;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, c); b1 = Math.max(b1, c);
    }
    const box = (a1 - a0) * (b1 - b0);
    if (box >= small) continue;
    small = box;
    const a = (a0 + a1) / 2, c = (b0 + b1) / 2, x = a * ux - c * uz, z = a * uz + c * ux, l = (a1 - a0) / 2, w = (b1 - b0) / 2;
    best = l >= w ? { x, z, ux, uz, l, w, fill: area / box } : { x, z, ux: -uz, uz: ux, l: w, w: l, fill: area / box };
  }
  return best;
}
function pitch(p: Pitch, y: number, rise: number, b: House, roof: Surf, wall: Surf) {
  const over = 0.4, L = p.l + over, slope = rise / p.w, W = p.w + over, low = y - over * slope;
  const at = (a: number, c: number): [number, number] => [p.x + p.ux * a - p.uz * c, p.z + p.uz * a + p.ux * c];
  const k = Math.hypot(slope, 1);
  for (const s of [-1, 1]) {
    const nx = (-p.uz * s * slope) / k, nz = (p.ux * s * slope) / k, ny = 1 / k;
    const [ax, az] = at(-L, W * s), [bx, bz] = at(L, W * s), [cx, cz] = at(L, 0), [dx, dz] = at(-L, 0);
    const v = [
      roof.vert(ax, low, az, nx, ny, nz, -L, 0, b.roof, SHINGLE), roof.vert(bx, low, bz, nx, ny, nz, L, 0, b.roof, SHINGLE),
      roof.vert(cx, y + rise, cz, nx, ny, nz, L, W * k, b.roof, SHINGLE), roof.vert(dx, y + rise, dz, nx, ny, nz, -L, W * k, b.roof, SHINGLE),
    ];
    if (s > 0) roof.quad(v[0], v[1], v[2], v[3]); else roof.quad(v[1], v[0], v[3], v[2]);
    const edge = new Trim(roof, []), white = 0xdedad0, T = 0.2, [ox_, oz_] = [-p.uz * s, p.ux * s];
    edge.face([ax, low, az], [bx, low, bz], [bx, low - T, bz], [ax, low - T, az], [ox_, 0, oz_], white);
    for (const [e, x0, z0, x1, z1] of [[-1, ax, az, dx, dz], [1, bx, bz, cx, cz]]) edge.face([x0, low, z0], [x1, y + rise, z1], [x1, y + rise - T, z1], [x0, low - T, z0], [p.ux * e, 0, p.uz * e], white);
    edge.face([ax, low - 0.02, az], [bx, low - 0.02, bz], [cx, y + rise - 0.02, cz], [dx, y + rise - 0.02, dz], [-nx, -ny, -nz], 0xb9b4a8);
    const [ex, ez] = at(p.l * s, -p.w), [fx, fz] = at(p.l * s, p.w), [gx, gz] = at(p.l * s, 0), ox = p.ux * s, oz = p.uz * s;
    const t = [wall.vert(ex, y, ez, ox, 0, oz, 0, 0, b.rgb, BLANK), wall.vert(fx, y, fz, ox, 0, oz, 1, 0, b.rgb, BLANK), wall.vert(gx, y + rise, gz, ox, 0, oz, 0.5, 1, b.rgb, BLANK)];
    for (let i = 0; i < 3; i++) wall.more(p.w * 2, rise, b.seed, 1);
    if (s > 0) wall.tri(t[1], t[0], t[2]); else wall.tri(t[0], t[1], t[2]);
  }
}

/** A brick chimney beside the ridge. */
function chimney(p: Pitch, y: number, rise: number, b: House, wall: Surf, trim: Trim) {
  const a = p.l * (b.seed < 0.5 ? 0.55 : -0.5), c = p.w * 0.25, w = 0.38, d = 0.3, h = y + rise + 0.75, at = (i: number, j: number): [number, number] => [p.x + p.ux * (a + i) - p.uz * (c + j), p.z + p.uz * (a + i) + p.ux * (c + j)], q = [at(-w, -d), at(w, -d), at(w, d), at(-w, d)];
  q.forEach(([bx, bz], i) => {
    const [ax, az] = q[(i + 3) % 4], l = Math.hypot(bx - ax, bz - az), nx = (bz - az) / l, nz = -(bx - ax) / l;
    const v = [wall.vert(bx, y, bz, nx, 0, nz, 1, 0, 0x8d4a38, BLANK), wall.vert(ax, y, az, nx, 0, nz, 0, 0, 0x8d4a38, BLANK), wall.vert(ax, h, az, nx, 0, nz, 0, 1, 0x8d4a38, BLANK), wall.vert(bx, h, bz, nx, 0, nz, 1, 1, 0x8d4a38, BLANK)];
    for (let m = 0; m < 4; m++) wall.more(l, h - y, b.seed, 1);
    wall.quad(v[0], v[1], v[2], v[3]);
  });
  trim.box({ x: p.x + p.ux * a - p.uz * c, z: p.z + p.uz * a + p.ux * c, tx: p.ux, tz: p.uz, nx: -p.uz, nz: p.ux }, -w - 0.06, w + 0.06, h, h + 0.12, -d - 0.06, d + 0.06, 0xa29d94);
}

/** Lift housings and machines on larger roofs. */
function boxes(b: House, y: number, wall: Surf, roof: Surf) {
  const r = b.rings[0];
  let x = 0, z = 0;
  for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; }
  x /= r.length / 2; z /= r.length / 2;
  const a = Math.atan2(r[3] - r[1], r[2] - r[0]), c = Math.cos(a), s = Math.sin(a), n = 1 + Math.floor(b.seed * 3), reach = Math.sqrt(b.area) * 0.28;
  for (let k = 0; k < n; k++) {
    const q = (m: number) => hash(Math.floor(b.seed * 1e6), k, m), ox = (q(1) - 0.5) * 2 * reach, oz = (q(2) - 0.5) * 2 * reach;
    const w = 1.6 + q(3) * reach * 0.3, d = 1.6 + q(4) * reach * 0.3, h = 2 + q(5) * 2.4;
    const p = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([i, j]) => [x + (ox + i) * c - (oz + j) * s, z + (ox + i) * s + (oz + j) * c]);
    if (!p.every(([i, j]) => inRing(r, i, j) && !b.rings.slice(1).some((o) => inRing(o, i, j)))) continue;
    p.forEach(([bx, bz], i) => {
      const [ax, az] = p[(i + 3) % 4], l = Math.hypot(bx - ax, bz - az), nx = (bz - az) / l, nz = -(bx - ax) / l;
      const v = [wall.vert(bx, y, bz, nx, 0, nz, 1, 0, 0x9a9995, BLANK), wall.vert(ax, y, az, nx, 0, nz, 0, 0, 0x9a9995, BLANK), wall.vert(ax, y + h, az, nx, 0, nz, 0, 1, 0x9a9995, BLANK), wall.vert(bx, y + h, bz, nx, 0, nz, 1, 1, 0x9a9995, BLANK)];
      for (let m = 0; m < 4; m++) wall.more(l, h, b.seed, 1);
      wall.quad(v[0], v[1], v[2], v[3]);
    });
    lid([p.flat()], y + h, 0x85847f, roof);
  }
}

/** Small houses have a bit of green around them. */
export function yards(list: House[], mask: Mask) {
  for (const b of list) if (b.style === HOME && b.area > 45) {
    const r = b.rings[0];
    let x = 0, z = 0;
    for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; }
    mask.disc(x / (r.length / 2), z / (r.length / 2), 13, YARD);
  }
}
