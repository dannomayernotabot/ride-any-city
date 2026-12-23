import earcut from 'earcut';
import type { VectorTileLayer } from '@mapbox/vector-tile';
import { hash, clamp } from '../shared/geo';
import type { Region } from '../shared/region';
import { GRAVEL, Ground, HOUSE, Mask, ROAD, SHINGLE, Surf, YARD } from './geom';
import { EXT } from './ways';

/** Kinds of front, drawn by the shader in scene/materials.ts. */
export const HOME = 0, BRICK = 1, PLASTER = 2, GLASS = 3, BANDS = 4, SHED = 5, BLANK = 7;

export interface House {
  rings: number[][]; h: number; min: number; area: number; seed: number;
  style: number; rgb: number; roof: number; shop: boolean; ghost: boolean; ref: number;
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

export function readHouses(layer: VectorTileLayer | undefined, size: number, region: Region, seed: number, keepOut: (x: number, z: number) => boolean, near: boolean): House[] {
  const out: House[] = [];
  if (!layer) return out;
  const k = size / layer.extent, edge = (62 / EXT) * size;
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i), q = f.properties;
    if (f.type !== 3 || q.hide_3d) continue;
    const tall = Number(q.render_height ?? 5), min = Number(q.render_min_height ?? 0), given = String(q.colour ?? '');
    // One entry of the map holds hundreds of houses that happen to have the same height and colour.
    for (const rings of polygons(f.loadGeometry(), k)) {
      const r = rings[0];
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let a = 0; a < r.length; a += 2) { x0 = Math.min(x0, r[a]); x1 = Math.max(x1, r[a]); z0 = Math.min(z0, r[a + 1]); z1 = Math.max(z1, r[a + 1]); }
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
      const own = MATERIALS.has(given) ? -1 : (NAMED[given] ?? (/^#[0-9a-f]{6}$/i.test(given) ? parseInt(given.slice(1), 16) : -1));
      out.push({
        rings: use, h, min, area, seed: s, style, shop: false, ghost: false, ref: 0,
        rgb: own > 0x181818 ? own : colourOf(style, r2, region),
        roof: region.roofs[Math.floor(r2 * 97) % region.roofs.length],
      });
    }
  }
  return out;
}
/** Colours that only stand for glass, brick, wood and so on: those get their own shades here. */
const MATERIALS = new Set(['#5a81a0', '#bd8161', '#85552e', '#eeeeee', '#b7b1a6', '#b4a995', '#b1ada8', '#cec8bf']);
const NAMED: Record<string, number> = {
  white: 0xeeeae0, gray: 0x8c8c8a, grey: 0x8c8c8a, lightgray: 0xc4c4c0, lightgrey: 0xc4c4c0, darkgray: 0x6a6a6a, silver: 0xb4b8bb, black: 0x2c2d30, tan: 0xcdb391, beige: 0xe4dcc2, brown: 0x7a4f35,
  red: 0x9c3a2e, maroon: 0x6d2a2a, orange: 0xc98048, yellow: 0xdfc06a, green: 0x55785a, teal: 0x3f7f7c, blue: 0x4a6a8f, lightblue: 0x9cb9cc, pink: 0xd9a5a0,
};
const guess = (area: number, r: number) =>
  area < 40 ? 2.8 + r * 0.8 : area < 130 ? 4.5 + r * 3 : area < 420 ? 6 + r * 8 : area < 2200 ? 8 + r * 11 : 8 + r * 5;

function styleOf(h: number, area: number, r: number, region: Region): number {
  if (h <= 11.5 && area < 340) return HOME;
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

const FLOOR = [2.9, 3.3, 3.2, 3.9, 3.8, 5.5, 3.2, 3.2];
const BAY = [3.1, 2.7, 3, 1.6, 6, 6, 3, 3];

export function buildHouses(list: House[], g: Ground, mask: Mask, wall: Surf, roof: Surf, region: Region, near: boolean): { solid: number[]; walls: Wall[] } {
  const solid: number[] = [], walls: Wall[] = [], size = g.size;
  for (const b of list) {
    let sum = 0, n = 0, low = Infinity, high = -Infinity;
    for (let i = 0; i < b.rings[0].length; i += 2) { const y = g.height(b.rings[0][i], b.rings[0][i + 1]); sum += y; n++; low = Math.min(low, y); high = Math.max(high, y); }
    const ref = (b.ref = low + Math.min(high - low, 2.5) * 0.6), base = ref + b.min;
    const pitched = near && b.style === HOME && b.min === 0 && b.area > 35 && b.seed < region.gable ? gable(b) : null;
    const flat = b.style !== HOME && b.h > 6 ? 0.8 : 0.25;
    const rise = pitched ? clamp(pitched.w * 0.62, 1, 3.4) : 0, top = ref + (pitched ? Math.max(2.5, b.h - rise * 0.55) : b.h);
    const floors = Math.max(1, Math.round((top - ref) / FLOOR[b.style])), fh = (top - ref) / floors;
    b.rings.forEach((r, ri) => {
      const turn = Math.sign(areaOf(r)) === (ri ? -1 : 1) ? 1 : -1;
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const [ax, az, bx, bz] = turn > 0 ? [r[j], r[j + 1], r[i], r[i + 1]] : [r[i], r[i + 1], r[j], r[j + 1]];
        const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        if (len < 0.15) continue;
        if ((ax < 0.01 && bx < 0.01) || (az < 0.01 && bz < 0.01) || (ax > size - 0.01 && bx > size - 0.01) || (az > size - 0.01 && bz > size - 0.01)) continue;
        const nx = dz / len, nz = -dx / len, mx = (ax + bx) / 2, mz = (az + bz) / 2;
        const ga = g.height(ax, az), gb = g.height(bx, bz);
        const hidden = near && (mask.at(mx + nx * 1.7, mz + nz * 1.7) & HOUSE) !== 0 && b.h < 40;
        let street = false;
        if (near) for (let d = 1.5; d < 15 && !street; d += 1.5) { const m = mask.at(mx + nx * d, mz + nz * d); if (m & ROAD) street = true; else if (d > 2 && m & HOUSE) break; }
        const always = b.style === GLASS || b.style === BANDS, bay = BAY[b.style];
        const style = hidden || (!always && len < 1.7) ? BLANK : b.style;
        const bays = Math.max(1, Math.round(len / bay)), y0 = b.min ? base : ga - 0.7, y1 = b.min ? base : gb - 0.7;
        const rgb = b.rgb, shop = b.shop && street && style !== BLANK ? 1 : 0;
        const v = [
          wall.vert(bx, y1, bz, nx, 0, nz, bays, (y1 - ref) / fh, rgb, style),
          wall.vert(ax, y0, az, nx, 0, nz, 0, (y0 - ref) / fh, rgb, style),
          wall.vert(ax, top, az, nx, 0, nz, 0, floors, rgb, style),
          wall.vert(bx, top, bz, nx, 0, nz, bays, floors, rgb, style),
        ];
        for (let q = 0; q < 4; q++) wall.more(len / bays, fh, b.seed + shop, floors);
        wall.quad(v[0], v[1], v[2], v[3]);
        if (near && b.min < 2.4 && !b.ghost) {
          solid.push(ax, az, bx, bz);
          if (len > 2.4) walls.push({ ax, az, bx, bz, nx, nz, len, y: (ga + gb) / 2, h: top - (ga + gb) / 2, street, used: [] });
        }
      }
    });
    if (pitched) pitch(pitched, top, rise, b, roof, wall);
    if (!pitched || pitched.fill < 0.93) lid(b.rings, top - (pitched ? 0.02 : flat), b.style === HOME ? b.roof : b.h > 60 ? 0x77787a : shade(b.seed), roof);
    if (near && b.area > 380 && b.h > 11 && b.style !== SHED) boxes(b, top - flat, wall, roof);
  }
  return { solid, walls };
}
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

interface Pitch { x: number; z: number; ux: number; uz: number; l: number; w: number; fill: number }
/** The tightest box around a small house, if it fills it well enough for a simple roof. */
function gable(b: House): Pitch | null {
  const r = b.rings[0];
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
    best = l >= w ? { x, z, ux, uz, l, w, fill: b.area / box } : { x, z, ux: -uz, uz: ux, l: w, w: l, fill: b.area / box };
  }
  return best && best.fill > 0.74 && best.w < 9 ? best : null;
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
    const [ex, ez] = at(p.l * s, -p.w), [fx, fz] = at(p.l * s, p.w), [gx, gz] = at(p.l * s, 0), ox = p.ux * s, oz = p.uz * s;
    const t = [wall.vert(ex, y, ez, ox, 0, oz, 0, 0, b.rgb, BLANK), wall.vert(fx, y, fz, ox, 0, oz, 1, 0, b.rgb, BLANK), wall.vert(gx, y + rise, gz, ox, 0, oz, 0.5, 1, b.rgb, BLANK)];
    for (let i = 0; i < 3; i++) wall.more(p.w * 2, rise, b.seed, 1);
    if (s > 0) wall.tri(t[1], t[0], t[2]); else wall.tri(t[0], t[1], t[2]);
  }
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
