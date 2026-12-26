import { clamp, mercX, mercY, TILES } from '../shared/geo';
import { waresOf } from '../shared/locals';
import { RISE, type Emblem, type Named } from '../shared/types';
import { clearsWalk, signBand, type House, type Unit, type Wall } from './buildings';
import { box, type Raw } from './facts';
import { cut, type Ground } from './geom';
import { areaOf, inRing } from './rings';

type Finish = { wall?: 'brick' | 'painted brick' | 'stone' | 'terracotta' | 'concrete' | 'stucco' | 'glass' | 'metal' | 'wood' | 'shingle' | 'panels'; color?: string };
export interface Front extends Finish {
  trim?: string; floors?: number; height?: number; year?: number; ground?: Finish;
  /** Parts that start above the street, such as a glazed span between wings. */ raised?: Finish;
  windows?: 'punched' | 'piers' | 'ribbon' | 'arched' | 'loft' | 'bay' | 'curtain' | 'none';
  top?: 'cornice' | 'parapet' | 'gable' | 'flat' | 'mansard';
}
type Sign = Partial<Omit<Emblem, 'x' | 'y' | 'z' | 'nx' | 'nz'>> & { shape: Emblem['shape']; up?: number; street?: string };
export interface Entry extends Front { at: [number, number]; name?: string; signs?: Sign[]; row?: number }
export interface Page {
  outline: Raw; built: House[]; front?: Front; high: number;
  signs: { x: number; z: number; name?: string; sign: Sign; across?: boolean }[];
}

const inside = (o: Raw, x: number, z: number) => inRing(o.rings[0], x, z) && !o.rings.some((r, i) => i && inRing(r, x, z));
/** Distance to a segment, including its ends. */
export function gap(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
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

/** Separate adjoining buildings mapped as one. Only surveyed rows have a bearing
 * along the street and a pin in the middle of each frontage. Never cut a wing
 * off a building with parts, a courtyard, or a cut that would cross it twice. */
function divide(raw: Raw[], list: Entry[], tx: number, ty: number, size: number) {
  const rows = new Map<Raw, { dx: number; dz: number; pins: number[] }>();
  for (const { at, name, row } of list) {
    if (row === undefined || !name) continue;
    const x = (mercX(at[1]) * TILES - tx) * size, z = (mercY(at[0]) * TILES - ty) * size, o = find(raw, x, z);
    if (!o || o.hidden || o.lo || o.rings.length !== 1 || !inside(o, x, z) || (o.group && raw.some(p => p !== o && p.group === o.group))) continue;
    const a = row * Math.PI / 180, dx = Math.sin(a), dz = -Math.cos(a);
    if (!rows.has(o)) rows.set(o, { dx, dz, pins: [] });
    const r = rows.get(o)!;
    if (r.dx === dx && r.dz === dz) r.pins.push(x * dx + z * dz);
  }
  for (const [o, { dx, dz, pins }] of rows) {
    if (pins.length < 2) continue;
    pins.sort((a, b) => a - b);
    const pieces: number[][] = [];
    let rest = o.rings[0];
    for (let i = 1; i < pins.length; i++) {
      if (pins[i] - pins[i - 1] < 3) break;
      const mid = (pins[i - 1] + pins[i]) / 2;
      const left = cut(rest, -dx, -dz, mid), right = cut(rest, dx, dz, -mid);
      if (left.length + right.length > rest.length + 8 || Math.abs(areaOf(left)) < 6 || Math.abs(areaOf(right)) < 6) break;
      pieces.push(left); rest = right;
    }
    if (pieces.length === pins.length - 1) raw.splice(raw.indexOf(o), 1, ...[...pieces, rest].map(r => ({ ...o, ...box(r), group: undefined, rings: [r] })));
  }
}

/** A wall description and several shops at different points can all belong to one building. */
export function readBook(raw: Raw[], list: Entry[], tx: number, ty: number, size: number) {
  const pages: Page[] = [];
  if (list.some(e => e.row !== undefined)) divide(raw, list, tx, ty, size);
  for (const { at, name, signs, row, ...front } of list) {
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

const short: Record<string, string> = { avenue: 'ave', street: 'st', boulevard: 'blvd', road: 'rd', place: 'pl', way: 'wy', west: 'w', east: 'e', north: 'n', south: 's', northeast: 'ne', northwest: 'nw', southeast: 'se', southwest: 'sw', first: '1st', second: '2nd', third: '3rd', fourth: '4th', fifth: '5th' };
const streetOf = (s: string) => s.toLowerCase().replace(/\./g, '').trim().split(/\s+/).map((w) => short[w] ?? w).join(' ');
const shopOf = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/theatre/g, 'theater').replace(/^the /, '').replace(/&/g, 'and').replace(/[^\p{L}\p{N}]/gu, '');
interface Shop { name: string; x: number; z: number; shop?: boolean; wares?: number; unit?: { wall: Wall; index: number } }

/** Match the shop before hanging anything. The theatre and the café next door may share a name and a building. */
function shopAt(o: Raw, pois: Shop[], x: number, z: number, name = '', text = '') {
  if (!pois.length) return;
  const full = shopOf(name), label = shopOf(text);
  let best: Shop | undefined, least = Infinity;
  for (const p of pois) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d > 45 || (d > 18 && !inside(o, p.x, p.z))) continue;
    const key = shopOf(p.name);
    if (!key) continue;
    const alias = (s: string) => (s.length > 4 && key.includes(s)) || (key.length > 4 && s.includes(key));
    const cost = key === full ? d : key === label ? d + 50 : alias(full) || alias(label) ? d + 100 : Infinity;
    if (cost < least) { least = cost; best = p; }
  }
  return best;
}

// Width, height and clearance when a photograph gives no scale. A zero width follows the lettering.
const sizes: Record<Emblem['shape'], [number, number, number]> = {
  blade: [1.1, 4.5, 3.9], hanging: [1.4, 0.9, 2.7], marquee: [6.4, 1.2, 3.1], band: [0, 0.72, 3],
  letters: [0, 0.75, 3.6], awning: [0, 0.65, 2.6], painted: [0, 1.3, 4], roof: [0, 1.6, 0],
  round: [1.2, 1.2, 2.85], window: [1.7, 0.65, 1.3], pole: [2.6, 1.8, 4], figure: [1.2, 1.8, 3.2],
};

/** Find the outward side that runs along the named street, even at a corner or a setback. */
function facing(page: Page, streets: Named[], x: number, z: number, s: Sign, wide: number, height: number, g: Ground, taken: Emblem[]) {
  const roof = s.shape === 'roof', up = s.up ?? sizes[s.shape][2];
  const street = streetOf(s.street ?? ''), near = streets.filter(({ pts: p }) => {
    for (let i = 2; i < p.length; i += 2) if (gap(x, z, p[i - 2], p[i - 1], p[i], p[i + 1]) < 100) return true;
    return false;
  }), named = street ? near.filter((r) => streetOf(r.name) === street) : [], roads = named.length ? named : near;
  const row = roof ? page.signs.filter((q) => q.sign.shape === 'roof' && q.sign.street === s.street) : [];
  let best: { x: number; y: number; z: number; nx: number; nz: number; w: number } | undefined, least = Infinity;
  const wall = (r: number[], top: number, penalty: number) => {
    const turn = Math.sign(areaOf(r));
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const ax = r[j], az = r[j + 1], dx = r[i] - ax, dz = r[i + 1] - az, len = Math.hypot(dx, dz);
      if (len < 0.15) continue;
      const nx = turn * dz / len, nz = -turn * dx / len, end = Math.min(len / 2, wide / 2 + 0.15);
      const span = len / (row.length || 1), w = s.w ?? Math.min(wide, Math.max(1, span - 0.25));
      let t = row.length > 1 ? (row.findIndex((q) => q.sign === s) + 0.5) * span : clamp(((x - ax) * dx + (z - az) * dz) / len, end, len - end), lift = 0;
      // Two boards of the same shop often face the same street.
      for (const q of taken) {
        if (q.nx * nx + q.nz * nz < 0.98) continue;
        const u = q.x - ax, v = q.z - az, mid = (u * dx + v * dz) / len, space = (w + q.w) / 2 + 0.2;
        if (Math.abs(u * nx + v * nz) > 0.2 || Math.abs(t - mid) >= space) continue;
        const y = roof && top ? top : g.height(ax + dx * t / len, az + dz * t / len) + RISE.walk + up;
        if (q.y + q.h <= y || q.y >= y + height) continue;
        if (mid + space <= len - end) t = mid + space; else if (mid - space >= end) t = mid - space;
        else if (s.up === undefined && !roof) lift = Math.max(lift, q.y + q.h - y + 0.12);
      }
      const a = ax + dx * t / len, b = az + dz * t / len;
      let far = 150;
      for (const { pts: p } of roads) for (let k = 2; k < p.length; k += 2) {
        const u = p[k - 2] - a, v = p[k - 1] - b, ex = p[k] - p[k - 2], ez = p[k + 1] - p[k - 1], l = Math.hypot(ex, ez);
        if (!l) continue;
        const f = clamp(-(u * ex + v * ez) / (l * l), 0, 1), h = u + f * ex, m = v + f * ez, d = Math.hypot(h, m);
        if (h * nx + m * nz > 0) far = Math.min(far, d + 30 * (1 - (h * nx + m * nz) / d) + 30 * Math.abs(nx * ex + nz * ez) / l);
      }
      const cost = far + penalty + Math.hypot(a - x, b - z) * (named.length ? 0.32 : 0.8) + Math.max(0, wide - len) * 3;
      if (cost >= least) continue;
      least = cost;
      const ground = g.height(a, b) + RISE.walk;
      best = { x: a, z: b, nx, nz, w, y: roof ? top || ground + (page.high || s.up || (page.front?.floors ?? 1) * 3.5) : ground + up + lift };
    }
  };
  for (const b of page.built) wall(b.rings[0], b.ref + b.h, roof ? Math.abs(b.h - (s.up ?? page.high)) : up < b.min || up >= b.h ? 80 : 0);
  // A hand-built landmark stands in place of the map's building. Its outline still locates the shop.
  if (!best) wall(page.outline.rings[0], 0, 0);
  return best;
}

const onBoard = (shape: Emblem['shape']) => shape === 'band' || shape === 'letters' || shape === 'marquee' || shape === 'awning';
/** Prefer the street from the book. At a corner only the return may have glass. */
function fit(e: Emblem, page: Page, shop: Shop | undefined, g: Ground, taken: Emblem[]) {
  const flat = onBoard(e.shape), pane = e.shape === 'window', retail = pane || (flat && (shop?.shop ?? page.built.some((b) => b.shop)));
  if (!flat && !pane && e.shape !== 'blade' && e.shape !== 'hanging' && e.shape !== 'round') return true;
  let best: Wall | undefined, unit = 0, spot = 0, least = Infinity;
  for (const b of page.built) for (const w of b.fronts ?? []) {
    const turn = w.nx * e.nx + w.nz * e.nz < 0.95;
    if (retail ? !w.units : turn) continue;
    for (let i = 0; i < (w.units?.length ?? 1); i++) {
      const u = w.units?.[i];
      if ((w.units && !u) || (flat && u && signBand(u).h < 0.25)) continue;
      // A shop with no free display pane need not rule out the one next door.
      const mid = u?.mid ?? w.len / 2, width = w.len / w.bays, count = pane && u ? Math.round(u.wide / width) : 1;
      for (let j = 0; j < count; j++) {
        const t = mid + (j - (count - 1) / 2) * width, x = w.ax - w.nz * t, z = w.az + w.nx * t, d = Math.hypot(x - e.x, z - e.z);
        if (d > (retail ? 30 : 18) || d > least) continue;
        if (pane && u && (Math.abs(t - u.door) < 0.1 || taken.some((q) => q.shape === 'window' && Math.hypot(x - q.x, z - q.z) < 0.1))) continue;
        const cost = d + (turn ? 20 : 0) + (!u ? 45 : flat && u.used ? 8 : 0);
        // Where two building parts share an edge, respect the lower of their two boards.
        if (cost < least || (cost === least && u && u.board < (best?.units?.[unit]?.board ?? Infinity))) { best = w; unit = i; least = cost; spot = t; }
      }
    }
  }
  if (!best) return !retail;
  const bay = best.units?.[unit];
  if (shop && bay && !bay.used && (flat || !shop.unit)) shop.unit = { wall: best, index: unit };
  if (!flat) {
    if (!bay) return !pane;
    const width = best.len / best.bays, start = bay.mid - bay.wide / 2;
    let t = spot;
    if (pane) {
      e.w = Math.min(e.w, width * 0.85); e.h = Math.min(e.h, bay.h * 0.4); e.y = bay.floor + bay.h * 0.425 - e.h / 2;
    } else {
      // Brackets sit on the upright between bays.
      const at = (e.z - best.az) * best.nx - (e.x - best.ax) * best.nz;
      t = clamp(Math.round(at / width) * width, start, start + bay.wide);
      e.y = Math.max(bay.board - 0.1, bay.high + 2.35, e.y);
    }
    e.x = best.ax - best.nz * t; e.z = best.az + best.nx * t; e.nx = best.nx; e.nz = best.nz;
    return true;
  }
  // A museum or a public hall has its own lettering but no shop. Keep the name below the floor line.
  const { y: centre, h } = bay ? signBand(bay) : { y: best.ref + best.fh * 0.94, h: best.fh * 0.1 };
  e.h = Math.min(e.h, h); e.y = centre - e.h / 2;
  if (!bay && (e.shape === 'marquee' || e.shape === 'awning')) e.shape = 'band';
  // Two names can share a short board. Make room sideways instead of stacking them up the wall.
  const mid = bay?.mid ?? best.len / 2, wide = bay?.wide ?? best.len;
  const along = (q: Emblem) => (q.z - best.az) * best.nx - (q.x - best.ax) * best.nz;
  const row = taken.filter((q) => onBoard(q.shape) && Math.abs(q.y + q.h / 2 - centre) < 0.01 && Math.abs(along(q) - mid) < wide / 2 && Math.abs((q.x - best.ax) * best.nx + (q.z - best.az) * best.nz) < 0.05);
  if (!bay && !row.length) return true;
  e.nx = best.nx; e.nz = best.nz;
  row.push(e); row.sort((a, b) => along(a) - along(b));
  for (const [i, q] of row.entries()) {
    const t = mid + ((i + 0.5) / row.length - 0.5) * wide;
    q.x = best.ax - best.nz * t; q.z = best.az + best.nx * t; q.w = Math.min(q.w, wide / row.length - 0.3);
    if (q.shape === 'marquee' || q.shape === 'awning') {
      const out = q.shape === 'marquee' ? Math.min(3.6, q.w * 0.46) : Math.min(2.2, q.h * 1.15, q.w * 0.5);
      const canopy = q.shape === 'marquee';
      if (!bay || bay.cloth || (canopy && Math.abs(t - bay.door) + 0.65 > q.w / 2) || !clearsWalk(best, t, q.w + 0.1, out + 0.05, q.y - 0.08, g, canopy ? 2.5 : 2.2)) q.shape = 'band';
    }
  }
  if (bay) bay.used = true;
  return true;
}

/** Painted letters have no door of their own. A sign can also span two pieces
 * of the same front, or face a second street around the corner. */
function behind(page: Page, e: Emblem, trade: number, windows: Map<Unit, number>) {
  for (const b of page.built) for (const w of b.fronts ?? []) {
    if (!w.units || w.nx * e.nx + w.nz * e.nz < 0.95) continue;
    const dx = e.x - w.ax, dz = e.z - w.az, along = dz * w.nx - dx * w.nz;
    if (Math.abs(dx * w.nx + dz * w.nz) > 1.3) continue;
    const span = e.shape === 'painted' || e.shape === 'roof' ? e.w / 2 + 0.25 : 0.05;
    for (const u of w.units) if (u && Math.abs(along - u.mid) <= u.wide / 2 + span && !windows.has(u)) windows.set(u, trade);
  }
}

export function emblemsOf<T extends Shop>(pages: Page[], streets: Named[], pois: T[], g: Ground, x0: number, z0: number, trades: Shop[] = []) {
  const emblems: Emblem[] = [], signed = new Set<T>(), windows = new Map<Unit, number>();
  for (const page of pages) {
    const taken: Emblem[] = [];
    for (const { x, z, sign, name, across } of page.signs) {
      const shop = shopAt(page.outline, pois, x, z, name, sign.text), { shape, text = '', board = '#252525', ink = '#ffffff', light = 'none', thing } = sign;
      const [width, height] = sizes[shape], h = sign.h ?? height, w = sign.w ?? (width || clamp(text.length * h * 0.52, 2, shape === 'roof' ? 12 : 6));
      if (shop) {
        // The map sometimes lists a single business twice, for example as a café and as a bar.
        const key = shopOf(shop.name);
        for (const p of pois) if (Math.hypot(p.x - shop.x, p.z - shop.z) < 18 && shopOf(p.name) === key) signed.add(p);
      }
      // The board goes with the shop. Don't also hang it on the empty outline in the address tile.
      const outside = x < 0 || z < 0 || x >= g.size || z >= g.size;
      if (onBoard(shape) && (outside || across)) {
        if ((outside && across) || !page.built.some((b) => b.shops?.some((s) => s.listed && s.x === x && s.z === z))) continue;
      } else if (outside) continue;
      const spot = facing(page, streets, shop?.x ?? x, shop?.z ?? z, sign, w, h, g, taken);
      if (!spot) continue;
      const emblem = { ...spot, shape, text, h, board, ink, light, thing };
      if (!fit(emblem, page, shop, g, taken)) continue;
      taken.push(emblem);
      const tenant = shop ?? shopAt(page.outline, trades, x, z, name, text);
      // Old lettering on a roof or a wall can outlive the business below.
      if (!tenant && (shape === 'painted' || shape === 'roof')) continue;
      const trade = tenant?.wares || waresOf('', '', name) || waresOf('', '', text);
      if (trade) behind(page, emblem, trade, windows);
      // A single shop in an otherwise blank shell can have glass around the corner too.
      if (trade && onBoard(shape) && page.front?.windows === 'none' && page.signs.length === 1 &&
          !pois.some(p => p.shop && !signed.has(p) && inside(page.outline, p.x, p.z))) {
        for (const b of page.built) for (const w of b.fronts ?? []) for (const u of w.units ?? []) if (u) windows.set(u, trade);
      }
    }
    for (const e of taken) { e.x += x0; e.z += z0; emblems.push(e); }
  }
  return { emblems, signed, windows };
}
