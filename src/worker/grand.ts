import { clamp } from '../shared/geo';
import type { Region } from '../shared/region';
import { PLAIN, SHINGLE, type Surf } from './geom';
import type { Spot, Trim } from './trim';

// Buildings that stand out in any town: churches, mosques, temples, town halls, palaces.
// The map says where they are; their towers, domes and roofs are made up here to fit the ground plan.

export type Grand = 'church' | 'mosque' | 'temple' | 'civic';
type V = [number, number, number];
/** The box around a ground plan: middle, direction of the long side, half its length and half its width. */
export interface Plan { x: number; z: number; ux: number; uz: number; l: number; w: number; fill: number }

const EAST = new Set('jp kr cn tw hk mo sg my th vn mm kh la'.split(' '));
/** What a place on the map stands for, or null when any house will do. */
export function grandOf(cls: string, sub: string, region: Region): { kind: Grand; from: number; to: number; high: number } | null {
  const east = EAST.has(region.cc);
  if (cls === 'place_of_worship') {
    if (sub === 'christian') return { kind: 'church', from: 200, to: 9000, high: 60 };
    if (sub === 'muslim') return { kind: 'mosque', from: 130, to: 12000, high: 60 };
    if (east && ['buddhist', 'shinto', 'taoist', 'confucian', 'chinese_folk'].includes(sub)) return { kind: 'temple', from: 35, to: 4000, high: 45 };
    return { kind: 'civic', from: 200, to: 9000, high: 45 };
  }
  if (cls === 'castle' && sub !== 'ruins') return { kind: east ? 'temple' : 'civic', from: 120, to: 60000, high: 60 };
  if (sub === 'townhall' || sub === 'courthouse') return { kind: 'civic', from: 250, to: 30000, high: 45 };
  // In old towns these are mostly houses with columns; elsewhere they look like anything at all.
  if (region.europe && ['museum', 'theatre', 'library'].includes(sub)) return { kind: 'civic', from: 700, to: 40000, high: 40 };
  // The great museums of the older American cities were built as temples of stone. The small ones there can be anything.
  if (region.piers >= 0.55 && sub === 'museum') return { kind: 'civic', from: 5000, to: 60000, high: 40 };
  return null;
}
const STONES = [0xd6c8ab, 0xcbbd9f, 0xdcd2bb, 0xc4b79c, 0xb9b0a0];
export function stoneOf(kind: Grand, r: number, region: Region): number {
  if (kind === 'temple') return 0xeae4d6;
  if (kind === 'mosque') return [0xe9e2d0, 0xd9cba8, 0xefeae0][Math.floor(r * 3) % 3];
  if (kind === 'church' && r < region.brick * 0.7) return [0x8d4a38, 0x9c5843, 0x7d4636][Math.floor(r * 29) % 3];
  return STONES[Math.floor(r * 61) % STONES.length];
}

/** A flat face through three or four points that looks towards the hint. */
function plane(s: Surf, p: V[], towards: V, rgb: number, kind: number) {
  const [a, b, c] = p, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1, flip = nx * towards[0] + ny * towards[1] + nz * towards[2] < 0 ? -1 : 1, w = Math.hypot(ux, uy, uz) || 1;
  nx *= flip / l; ny *= flip / l; nz *= flip / l;
  const v = p.map((q) => { const dx = q[0] - a[0], dy = q[1] - a[1], dz = q[2] - a[2], u = (dx * ux + dy * uy + dz * uz) / w; return s.vert(q[0], q[1], q[2], nx, ny, nz, u, Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - u * u)), rgb, kind); });
  for (let i = 1; i + 1 < v.length; i++) if (flip > 0) s.tri(v[0], v[i], v[i + 1]); else s.tri(v[0], v[i + 1], v[i]);
}
/** Four walls around a square, with windows if the style has them. */
function shaft(wall: Surf, q: [number, number][], y0: number, y1: number, ref: number, rgb: number, seed: number, style: number, tall: number) {
  const floors = Math.max(1, Math.round((y1 - ref) / tall)), fh = (y1 - ref) / floors;
  q.forEach(([bx, bz], i) => {
    const [ax, az] = q[(i + q.length - 1) % q.length], l = Math.hypot(bx - ax, bz - az), nx = (bz - az) / l, nz = -(bx - ax) / l, a = (y0 - ref) / fh;
    const v = [wall.vert(bx, y0, bz, nx, 0, nz, 1, a, rgb, style), wall.vert(ax, y0, az, nx, 0, nz, 0, a, rgb, style), wall.vert(ax, y1, az, nx, 0, nz, 0, floors, rgb, style), wall.vert(bx, y1, bz, nx, 0, nz, 1, floors, rgb, style)];
    for (let k = 0; k < 4; k++) wall.more(l, fh, seed, floors);
    wall.quad(v[0], v[1], v[2], v[3]);
  });
}
/** A body of revolution: points of (radius, height) from the bottom up. */
function turned(s: Surf, x: number, z: number, line: [number, number][], n: number, rgb: number) {
  const first = s.count;
  line.forEach(([r, y], i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1;
    for (let k = 0; k <= n; k++) { const t = (k / n) * Math.PI * 2, c = Math.cos(t), d = Math.sin(t); s.vert(x + c * r, y, z + d * r, (c * dy) / l, -dr / l, (d * dy) / l, t * line[0][0], y, rgb, PLAIN); }
  });
  for (let i = 0; i + 1 < line.length; i++) for (let k = 0; k < n; k++) { const a = first + i * (n + 1) + k, b = a + n + 1; s.quad(a, b, b + 1, a + 1); }
}
const on = (p: Plan, a: number, c: number): [number, number] => [p.x + p.ux * a - p.uz * c, p.z + p.uz * a + p.ux * c];
const corners = (p: Plan, a: number, c: number, r: number, s = r): [number, number][] => [on(p, a - r, c - s), on(p, a + r, c - s), on(p, a + r, c + s), on(p, a - r, c + s)];

export interface Site { p: Plan; ref: number; top: number; h: number; rgb: number; roof: number; seed: number; region: Region; style: number; tall: number; inside(x: number, z: number): boolean; road(x: number, z: number): boolean }

/** Where a church narrower than its ground plan has its ridge. */
export function nave(s: Site): Plan | null {
  const { p } = s, w = p.w * 0.5;
  for (let l = p.l; l > w * 1.1; l -= 1) if ([[-l, 0], [l, 0], [-l, w], [l, w], [-l, -w], [l, -w]].every(([a, c]) => s.inside(...on(p, a * 0.98, c * 0.98)))) return { ...p, l, w };
  return null;
}
/** The tower at the end that looks on a street, or to the west as is the custom. */
export function steeple(s: Site, wall: Surf, roof: Surf) {
  const { p } = s, r = clamp(p.w * 0.42, 1.7, 4.4), sees = (e: number) => { for (let d = 2; d < 26; d += 2) if (s.road(...on(p, e * (p.l + d), 0))) return 1 / d; return 0; };
  const west = p.ux < 0 ? 1 : -1, end = sees(west) >= sees(-west) * 0.7 ? west : -west;
  let at = p.l - r + 0.3;
  while (at > 0 && !s.inside(...on(p, end * (at - 0.5), 0))) at -= 1;
  if (at <= 0) return;
  const high = Math.min(s.ref + 62, s.ref + Math.max(s.h * 1.7, s.h + 8)), q = corners(p, end * at, 0, r), [x, z] = on(p, end * at, 0);
  shaft(wall, q, s.ref - 1.2, high, s.ref, s.rgb, s.seed, s.style, s.tall);
  const flat = s.region.europe && !['gb', 'ie', 'nl', 'de', 'dk', 'se', 'no', 'fi', 'at', 'ch', 'pl', 'cz', 'be'].includes(s.region.cc), over = corners(p, end * at, 0, r + 0.35), tip = high + r * (flat ? 1.1 : 3.6);
  over.forEach((b, i) => { const a = over[(i + 3) % 4], out: V = [(a[0] + b[0]) / 2 - x, 0.4, (a[1] + b[1]) / 2 - z]; plane(roof, [[a[0], high, a[1]], [b[0], high, b[1]], [x, tip, z]], out, flat ? s.roof : s.seed < 0.35 ? 0x5f8f7c : 0x4c5258, SHINGLE); });
  plane(roof, over.map(([a, b]): V => [a, high, b]), [0, -1, 0], 0x8a8478, PLAIN);
}
const LEADS = [0x7f9aa0, 0xb9b6ab, 0x8c989b, 0x6d9484];
/** A dome between two heights. */
export function bulb(roof: Surf, p: Plan, low: number, high: number, seed: number, stone: number) {
  const r = p.w, h = high - low, rgb = LEADS[Math.floor(seed * 4)];
  turned(roof, p.x, p.z, [[r * 1.05, low - 0.5], [r * 1.05, low], [r * 0.98, low + 0.05]], 28, stone);
  turned(roof, p.x, p.z, Array.from({ length: 10 }, (_, i): [number, number] => { const t = (i / 9) * Math.PI * 0.5; return [Math.max(0.02, r * 0.99 * Math.cos(t)), low + h * Math.sin(t)]; }), 28, rgb);
  if (r > 2.5) turned(roof, p.x, p.z, [[0.14, high - 0.1], [0.3, high + 0.5], [0.05, high + 1.1], [0.03, high + 2.4]], 8, 0xc9a13f);
}
/** A pointed roof on a tower. */
export function point(roof: Surf, p: Plan, low: number, high: number, seed: number, rgb: number) {
  const q = corners(p, 0, 0, p.l + 0.15, p.w + 0.15);
  q.forEach((b, i) => { const a = q[(i + 3) % 4]; plane(roof, [[a[0], low, a[1]], [b[0], low, b[1]], [p.x, high, p.z]], [(a[0] + b[0]) / 2 - p.x, 0.4, (a[1] + b[1]) / 2 - p.z], seed < 0.4 ? 0x5f8f7c : seed < 0.7 ? 0x4c5258 : rgb, SHINGLE); });
}
/** A dome in the middle and a minaret at one corner. */
export function dome(s: Site, roof: Surf) {
  const { p } = s, r = clamp(p.w * 0.6, 2.4, 13), y = s.top, rgb = LEADS[Math.floor(s.seed * 4)];
  if (s.inside(p.x, p.z)) {
    const line: [number, number][] = [[r * 1.04, y - 0.4], [r * 1.04, y + r * 0.34], [r * 1.12, y + r * 0.36], [r * 1.12, y + r * 0.42], [r, y + r * 0.44]];
    turned(roof, p.x, p.z, line, 24, s.rgb);
    turned(roof, p.x, p.z, Array.from({ length: 9 }, (_, i): [number, number] => { const t = (i / 8) * Math.PI * 0.5; return [Math.max(0.02, r * Math.cos(t)), y + r * (0.42 + 0.96 * Math.sin(t))]; }), 24, rgb);
    turned(roof, p.x, p.z, [[0.12, y + r * 1.37], [0.3, y + r * 1.45], [0.06, y + r * 1.56], [0.03, y + r * 1.78]], 8, 0xc9a13f);
  }
  const m = clamp(p.w * 0.12, 0.9, 1.7), high = s.ref + clamp(s.h * 2.5, 20, 58);
  for (const [i, j] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const [x, z] = on(p, i * (p.l - m), j * (p.w - m));
    if (!s.inside(x, z)) continue;
    turned(roof, x, z, [[m, s.ref - 1], [m, high * 0.72 + s.ref * 0.28], [m * 1.7, high * 0.75 + s.ref * 0.25], [m * 1.7, high * 0.79 + s.ref * 0.21], [m * 0.8, high * 0.79 + s.ref * 0.21], [m * 0.8, high]], 12, s.rgb);
    turned(roof, x, z, [[m * 1.05, high], [m * 0.6, high + m * 2], [0.03, high + m * 4.6]], 12, rgb);
    break;
  }
}
/** A wide curved roof that hangs far over the walls, its corners turned up. */
export function sweep(s: Site, roof: Surf) {
  const { p } = s, out = clamp(p.w * 0.28, 0.9, 2.6), L = p.l + out, W = p.w + out, rise = clamp(Math.min(p.w * 0.95, s.ref + s.h - s.top + 1), 1.2, 17), y = s.top - 0.25, R = Math.max(p.l - p.w * 0.6, p.w * 0.25), up = clamp(out * 0.3, 0.25, 0.7), rgb = [0x474c50, 0x3e4a47, 0x54504a][Math.floor(s.seed * 3)];
  const at = (a: number, c: number, h: number): V => { const [x, z] = on(p, a, c); return [x, y + h, z]; }, ma = R + (L - R) * 0.5, mc = W * 0.5, mh = rise * 0.34;
  for (const e of [-1, 1]) {
    const long: V = [-p.uz * e, 1, p.ux * e], short: V = [p.ux * e, 1, p.uz * e];
    for (const f of [-1, 1]) {
      plane(roof, [at(0, e * W, 0), at(f * L, e * W, up), at(f * ma, e * mc, mh)], long, rgb, SHINGLE); plane(roof, [at(0, e * W, 0), at(f * ma, e * mc, mh), at(0, e * mc, mh)], long, rgb, SHINGLE);
      plane(roof, [at(0, e * mc, mh), at(f * ma, e * mc, mh), at(f * R, 0, rise), at(0, 0, rise)], long, rgb, SHINGLE);
      plane(roof, [at(e * L, 0, 0), at(e * L, f * W, up), at(e * ma, f * mc, mh)], short, rgb, SHINGLE); plane(roof, [at(e * L, 0, 0), at(e * ma, f * mc, mh), at(e * ma, 0, mh)], short, rgb, SHINGLE);
      plane(roof, [at(e * ma, 0, mh), at(e * ma, f * mc, mh), at(e * R, 0, rise)], short, rgb, SHINGLE);
      plane(roof, [at(0, 0, 0), at(f * L, 0, 0), at(f * L, e * W, up), at(0, e * W, 0)], [0, -1, 0], 0x6a4a36, PLAIN);
    }
  }
}
/** A tower of five roofs, each a little smaller than the one below. */
export function pagoda(s: Site, wall: Surf, roof: Surf) {
  const n = 5, end = s.ref + s.h * 0.8, tall = (end - s.top) / n, red = 0x8f3a2a;
  let y = s.top;
  sweep({ ...s, h: s.top - s.ref + 1.6 }, roof);
  for (let i = 0; i < n; i++) {
    const r = Math.min(s.p.w, s.p.l) * (0.62 - i * 0.055), p = { ...s.p, l: r, w: r }, top = y + tall;
    shaft(wall, corners(p, 0, 0, r), y - 0.5, top, s.ref, i % 2 ? 0xe6dfd0 : red, s.seed, 7, 3.2);
    sweep({ ...s, p, ref: y, top, h: tall + (i === n - 1 ? tall * 0.7 : tall * 0.32) }, roof);
    y = top;
  }
  turned(roof, s.p.x, s.p.z, [[0.32, y], [0.26, s.ref + s.h * 0.95], [0.55, s.ref + s.h * 0.96], [0.04, s.ref + s.h]], 8, 0x8a6a30);
}
/** Posts and beams of a wooden hall. */
export function timber(trim: Trim, q: Spot, len: number, ground: number, ref: number, top: number, seed: number) {
  const wood = seed < 0.55 ? 0x8f3324 : 0x4b3427, n = Math.max(1, Math.round(len / 2.6));
  for (let i = 0; i <= n; i++) { const t = (len * i) / n; trim.box(q, t - 0.17, t + 0.17, ground - 0.4, top, 0, 0.16, wood); }
  trim.box(q, 0, len, top - 0.62, top - 0.28, 0, 0.2, wood); trim.box(q, 0, len, ref + 0.5, ref + 0.7, 0, 0.12, wood);
  if (n > 2) { const m = Math.floor(n / 2), a = (len * m) / n; trim.box(q, a + 0.17, a + len / n - 0.17, ref, Math.min(ref + 2.5, top - 0.7), 0, 0.07, 0x2f241c); }
}
/** Pilasters, a plinth, a deep ledge, and a gable over the entrance on the main side. */
export function columns(trim: Trim, roof: Surf, q: Spot, len: number, bays: number, ground: number, ref: number, top: number, rgb: number, main: boolean) {
  const light = (rgb & 0xfefefe) === rgb ? rgb : rgb & 0xfefefe, w = len / bays, at = (t: number): Spot => ({ ...q, x: q.x + q.tx * t, z: q.z + q.tz * t });
  trim.box(q, 0, len, ground - 0.6, ref + 0.85, 0, 0.24, light);
  for (let i = 0; i <= bays; i++) { const t = clamp(i * w, 0.32, len - 0.32); trim.box(q, t - 0.3, t + 0.3, ref + 0.85, top - 1.2, 0, 0.26, light); trim.box(q, t - 0.4, t + 0.4, top - 1.5, top - 1.15, 0, 0.36, light); }
  trim.cornice(q, len, top, light, 0, 0, 0.6, false);
  if (!main) return;
  door(trim, at(len / 2), ref, ground, Math.min(2.6, w * 0.6), light);
  if (bays < 5) return;
  const half = Math.min(w * 1.5, 11), high = half * 0.36, p = (t: number, y: number, o: number): V => [q.x + q.tx * (len / 2 + t) + q.nx * o, y, q.z + q.tz * (len / 2 + t) + q.nz * o];
  plane(roof, [p(-half, top, 0.4), p(half, top, 0.4), p(0, top + high, 0.4)], [q.nx, 0, q.nz], rgb, PLAIN); plane(roof, [p(-half, top, -1.6), p(half, top, -1.6), p(0, top + high, -1.6)], [-q.nx, 0, -q.nz], rgb, PLAIN);
  for (const s of [-1, 1]) plane(roof, [p(s * (half + 0.5), top, 0.8), p(s * (half + 0.5), top, -1.8), p(0, top + high + 0.16, -1.8), p(0, top + high + 0.16, 0.8)], [q.tx * s, 2, q.tz * s], light, PLAIN), trim.bar(p(s * (half + 0.4), top + 0.02, 0.6), p(0, top + high + 0.1, 0.6), 0.2, light);
}
/** A tall double door in a stone frame, with steps up to it. */
export function door(trim: Trim, q: Spot, ref: number, ground: number, wide: number, rgb: number) {
  if (ref - ground > 0.12 && ref - ground < 2.2) trim.streetSteps(q, ref, ground, wide + 1.6, rgb);
  const high = wide * 1.75;
  for (const s of [-1, 1]) { trim.box(q, s > 0 ? 0.02 : -wide / 2, s > 0 ? wide / 2 : -0.02, ref, ref + high, 0, 0.1, 0x4a3020); for (const y of [0.12, 0.56]) trim.box(q, s * wide * 0.25 - wide * 0.17, s * wide * 0.25 + wide * 0.17, ref + high * y, ref + high * (y + 0.32), 0.1, 0.13, 0x5a3b28); }
  trim.hood(q, ref, high, wide, rgb, true);
}
