import earcut from 'earcut';
import { hash, clamp } from '../shared/geo';
import type { Region } from '../shared/region';
import { RISE, SHOP_HEAD, SHOP_HEIGHT } from '../shared/types';
import { GRAVEL, Ground, HOUSE, Mask, ROAD, SHINGLE, Surf, YARD } from './geom';
import type { Front } from './book';
import { neighbours, type Raw, type Use } from './facts';
import { areaOf, inRing } from './rings';
import { bulb, columns, dome, door as portal, type Grand, grandOf, nave, pagoda, type Plan, point, type Site, steeple, stoneOf, sweep, timber } from './grand';
import { crest, crestOf } from './crest';
import { attic, hipped, wings } from './roofs';
import { type Spot, Trim } from './trim';
import { EXT } from './ways';

/** Kinds of front, drawn by the shader in scene/materials.ts. */
export const HOME = 0, BRICK = 1, PLASTER = 2, GLASS = 3, BANDS = 4, SHED = 5, HALL = 6, BLANK = 7, DECKS = 8, PIERS = 9, LOFT = 10, MODERN = 11;
/** Small houses with shingles, brick or plaster instead of boards. */
const SHINGLED = 12, BRICKED = 13, PLASTERED = 14;

export interface House {
  rings: number[][]; h: number; min: number; area: number; seed: number;
  style: number; rgb: number; roof: number; shop: boolean; ghost: boolean; ref: number;
  book?: Front;
  shops?: { x: number; z: number; listed?: boolean }[]; fronts?: Wall[]; lettered?: boolean;
  /** A church, a palace and so on. whole: the map has no parts for it, only the outline. */
  grand?: Grand; whole?: boolean;
  use: Use; /** What the shader draws on its walls: a style, and in sixteenths of it the details that differ from country to country (see skinOf). */ skin: number;
  /** A roof on posts. */ cover: boolean; /** The upper floor is a steep roof. */ attic: boolean; /** Its front may rise above the roof in steps or a curve, if it is narrow (see crest.ts). */ crest: boolean; /** Its roof as the map has it, or nothing. */ shape: string;
  /** What closes the top of a part that nothing else stands on. */ cap?: Cap;
  /** The front door, or the middle of the porch before it: how far that reaches to both sides and out, steps included. */ front?: { x: number; z: number; nx: number; nz: number; wide: number; out: number };
}
export interface Wall { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; len: number; y: number; h: number; street: boolean; used: number[]; /** Glass doors, in metres along the wall. */ entries?: number[]; /** Centre of the painted board, or 0 without a shop. */ board: number; ref: number; fh: number; lit: boolean; /** Where the four corners of the wall stand in the list of its measures, and its window bays. */ at: number; bays: number; /** Shops, each three bays wide, whose kind is known. */ known: Set<number>; cloths: number[] }

/** The sign spans the unit. Its door can be in any one of its bays. */
export function shopBay(w: Wall, unit: number) {
  const bay = w.len / w.bays, n = Math.min(3, w.bays - unit * 3), mid = (unit * 3 + n / 2) * bay;
  return { mid, wide: n * bay, door: w.entries?.[unit] ?? -1 };
}

/** Leave room for the frame even where the shader raises the glass uphill. */
export function signBand(w: Wall, door: number, g: Ground) {
  const step = g.height(w.ax - w.nz * door, w.az + w.nx * door) + RISE.walk;
  const head = Math.max(w.ref + w.fh * 0.7, step + SHOP_HEAD);
  const top = w.ref + w.fh * 0.94, h = Math.min(w.fh * 0.21, top - head - 0.12);
  return { y: top - h / 2, h };
}

export function openDoor(w: Wall, door: number, g: Ground) {
  if (!w.board || !w.entries?.includes(door)) return false;
  const walk = g.height(w.ax - w.nz * door + w.nx * 0.5, w.az + w.nx * door + w.nz * 0.5) + RISE.walk;
  return w.ref <= walk + 0.2 && w.ref + w.fh * 0.7 >= walk + 1.9;
}

/** Check the entire footprint, including the uphill corners of the projecting rim. */
export function clearsWalk(w: Wall, mid: number, width: number, out: number, bottom: number, g: Ground) {
  const n = Math.ceil(width), m = Math.ceil(out);
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const t = mid + (i / n - 0.5) * width, d = j / m * out;
    if (bottom < g.height(w.ax - w.nz * t + w.nx * d, w.az + w.nx * t + w.nz * d) + RISE.walk + 2.2) return false;
  }
  return true;
}

export function readHouses(raw: Raw[], size: number, region: Region, seed: number, keepOut: (x: number, z: number, rings: number[][]) => boolean, near: boolean, sights: Sight[] = [], tops: (x: number, z: number) => number = () => 0): House[] {
  // Chance goes by the place on the map, not by metres: those differ a little with the spot where the ride began, and a house must look the same from everywhere.
  const grid = 8192 / size;
  const out: House[] = [], edge = (62 / EXT) * size, { likely, usual, small } = neighbours(raw, tops);
  // Houses of prayer that the building data knows and the street map does not.
  const known = [...sights, ...raw.filter((o) => o.faith && !o.lo).map((o) => ({ x: (o.x0 + o.x1) / 2, z: (o.z0 + o.z1) / 2, cls: 'place_of_worship', sub: o.faith }))];
  settle(raw);
  const kinds = near ? name(raw, known, region) : new Map<Raw, { kind: Grand; whole: boolean }>();
  for (const o of raw) {
      const { rings, x0, x1, z0, z1, given, lo: min } = o;
      if (o.hidden) continue;
      // A house on the edge is in both tiles; the one that holds its middle draws it. Large ones are cut off instead, and both draw their part.
      const torn = x0 <= -edge || z0 <= -edge || x1 >= size + edge || z1 >= size + edge, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if (keepOut(mx, mz, rings)) continue;
      if (!torn && (mx < 0 || mz < 0 || mx >= size || mz >= size)) continue;
      const use = torn ? rings.map((o) => trim(o, size)).filter((o) => o.length > 5) : rings;
      if (!use.length) continue;
      const area = Math.abs(areaOf(use[0])), at = Math.round(mx * grid), up = Math.round(mz * grid), s = hash(seed, at, up), r2 = hash(seed + 9, at, up);
      if (area < 6) continue;
      const page = o.book, book = page?.front;
      const grand = book?.top || book?.windows ? undefined : kinds.get(o), cover = o.use === 'cover' && !grand, plain = !grand && !min && !cover;
      // A steep attic: where the map has one, or where most town houses have one.
      const steep = plain && area > 70 && area < 3000 && (['mansard', 'gambrel'].includes(o.shape) || (!['flat', 'gabled', 'hipped', 'skillion', 'dome', 'pyramidal'].includes(o.shape) && !['works', 'parking', 'small'].includes(o.use) && (s * 53.1) % 1 < region.attic));
      let h = o.hi || (o.floors ? o.floors * (o.use === 'office' ? 3.6 : 3.15) + (steep && o.floors > 2 ? 2.8 : 0.6) : min ? min + 3 : cover ? 3.6 : o.use === 'small' ? 2.8 + s * 0.6 : (o.use === 'house' && area < 260 ? 0 : likely(o, area, s)) || guess(area, s));
      // One count for the whole building. A lower wing ends at the corresponding storey.
      let floors = book?.floors;
      if (floors) {
        const high = page!.high, own = o.hi || o.floors * 3.3;
        if (own && own < high) floors = Math.max(1, Math.round(floors * own / high));
        if (!o.hi || (h < floors * 2.5 && !min)) h = floors * (o.use === 'house' ? 3.05 : 3.5) + 0.6;
      }
      if (h - min < 1) h = min + (cover ? 0.4 : 2.5);
      if (!near && h < 14 && area < 1500) continue;
      const about = quarterOf(usual(o), small(o), region);
      let style = cover ? BLANK : styleOf(o, h, area, s, region, about);
      // Between tall houses a small one is a shop or a pavilion, not a cottage.
      if (style === HOME && o.use !== 'house' && usual(o) > 13) style = area < 60 ? PLASTER : (s * 7.13) % 1 < region.brick * 0.6 ? BRICK : (s * 11.3) % 1 < 0.5 ? BANDS : PLASTER;
      // Colours by which the street map means glass and brick.
      if (style !== HOME && style !== SHED) style = given === '#5a81a0' ? (h > 20 ? GLASS : BANDS) : given === '#bd8161' && h < 90 ? BRICK : style;
      style = grand ? (grand.kind === 'temple' ? BLANK : HALL) : local(style, h, s, region);
      const knownSkin = book && frontOf(book.wall, book.windows);
      const skin = knownSkin ?? skinOf(style, o.use, o.mat, h, area, s, region, about);
      if (knownSkin !== undefined) style = skin >= SHINGLED ? HOME : Math.floor(skin);
      const own = MATERIALS.has(given) ? -1 : (colour(given) ?? -1);
      const house: House = {
        rings: use, h, min: cover ? Math.max(min, h - 0.45) : min, area, seed: s, style, shop: false, ghost: false, ref: 0,
        rgb: own > 0x181818 && grand?.kind !== 'temple' ? calm(own) : grand ? stoneOf(grand.kind, r2, region) : colourOf(skin, r2, region), use: o.use, skin, cover, attic: steep && h > 8.4 && h < 34 && (style === BRICK || style === PLASTER), crest: plain && about.aged && (style === BRICK || style === PLASTER) && h > 7 && h < 21 && area < 420 && !['office', 'public', 'works'].includes(o.use) && (s * 103) % 1 < region.crest, shape: o.shape, grand: grand?.kind, whole: grand?.whole, cap: grand && !grand.whole ? capOf(o, raw, grand.kind) : undefined,
        roof: colour(o.tile) ?? region.roofs[Math.floor(r2 * 97) % region.roofs.length],
      };
      if (book) {
        house.book = floors === book.floors ? book : { ...book, floors };
        if (book.color) house.rgb = colour(book.color)!;
        if (book.top) {
          house.crest = false;
          house.attic = book.top === 'mansard' && h - min > 5;
          house.shape = book.top === 'gable' ? 'gabled' : house.attic ? 'mansard' : 'flat';
        }
      }
      if (near && page?.signs.length && !min) {
        house.fronts = [];
        house.lettered = page.signs.some(({ sign }) => ['band', 'letters', 'awning', 'marquee'].includes(sign.shape));
        if (!grand && !cover && !['parking', 'stand', 'small', 'house', 'public'].includes(o.use)) {
          for (const p of page.signs) if (p.sign.shape !== 'roof' && p.sign.shape !== 'pole' && inRing(use[0], p.x, p.z)) {
            house.shop = true; (house.shops ??= []).push({ x: p.x, z: p.z, listed: true });
          }
        }
      }
      page?.built.push(house);
      out.push(house);
  }
  return out;
}
/** A small building that is no home after all, but a shop, a surgery or a diner. */
export function trade(b: House, region: Region, shop: boolean) {
  b.style = local((b.seed * 7.13) % 1 < Math.max(0.25, region.brick) ? BRICK : PLASTER, b.h, b.seed, region); b.skin = skinOf(b.style, 'shop', '', b.h, b.area, b.seed, region);
  b.rgb = colourOf(b.skin, (b.seed * 31.7) % 1, region); b.shop = shop;
  // In America those have flat roofs. Elsewhere it is a house like all the others, with a shop on the ground floor.
  const flat = ['us', 'ca', 'au'].includes(region.cc);
  if (!flat && !b.shape && b.seed < region.gable) b.shape = 'gabled';
  b.h = Math.max(b.h, flat ? 4.2 : 5.4);
}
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
const colour = (s: string): number | undefined => NAMED[s.toLowerCase()] ?? (/^#[0-9a-f]{6}$/i.test(s) ? parseInt(s.slice(1), 16) : undefined);
/** The map has pure red and bright orange. Nobody paints a house like that, and the sun makes it glow. */
export function calm(rgb: number): number {
  const c = [rgb >> 16, (rgb >> 8) & 255, rgb & 255], most = Math.max(...c), s = most ? (most - Math.min(...c)) / most : 0;
  if (s < 0.45) return rgb;
  const k = (0.45 + (s - 0.45) * 0.28) / s, top = Math.min(most, 150 + (most - 150) * 0.22);
  return c.reduce((a, v) => a * 256 + Math.round(((most - (most - v) * k) / most) * Math.min(most, top)), 0);
}
const guess = (area: number, r: number) =>
  area < 40 ? 2.8 + r * 0.8 : area < 130 ? 4.5 + r * 3 : area < 420 ? 6 + r * 8 : area < 2200 ? 8 + r * 11 : 8 + r * 5;

/** What kind of quarter a building stands in. */
interface Quarter { /** Town houses from before the war, wall to wall. */ aged: boolean; low: boolean; /** Small houses that all but touch. */ close: boolean; /** Huts and houses that their owners built, on plots as small as they come. */ raw: boolean }
function quarterOf(usual: number, small: { covers: number; mean: number }, region: Region): Quarter {
  const close = small.covers > 0.17;
  return { aged: usual > (region.europe ? 10 : 8) && usual < 26 && (region.europe ? region.modern < 0.4 : close && Math.max(region.rows, region.bays) > 0.4), low: usual < 9, close, raw: region.raw && small.covers > 0.2 && small.mean < 92 };
}
/** What the front of a building looks like: from what it is for, what it is made of, its size, and what is common in this city. */
function styleOf(o: Raw, h: number, area: number, r: number, region: Region, about: Quarter): number {
  // In an old quarter few of the ordinary houses are from this century.
  const { use, mat } = o, q = (r * 7.13) % 1, late = about.aged ? 0.2 : 1, glass = region.glass, stone = glass + (1 - glass) * region.piers;
  // Offices, public buildings and large blocks are often of stone where the houses are of brick, and towers even more so.
  const large = use === 'office' || use === 'public' || (area > 900 && h > 13), own = MATERIALS.has(o.given) ? undefined : colour(o.given), brick = own && !ruddy(own) ? 0 : large ? region.brick * (1 - region.stately) : region.brick;
  // Brick lofts only where brick is common: there are none in Paris or Rome.
  const plain = q < (h > 42 ? Math.min(brick, region.tall) : brick) ? BRICK : PLASTER, row = q < brick * 1.2 ? BRICK : PLASTER, lofts = brick > 0.2 ? brick : 0;
  if (use === 'parking' && h > 5.5 && area > 500) return DECKS;
  // A large flat building between tall ones is no factory but a mall or a market.
  if (!use && h < 14 && area > 2600 && !about.low) return r < 0.4 ? GLASS : r < 0.8 ? BANDS : plain;
  if (use === 'works' || (!use && h < 14 && area > 2600)) return area < 9000 && h > 6 && r < region.brick * 0.75 ? LOFT : r < 0.8 ? SHED : BANDS;
  // A market hall is a shed on the map too, but not one of boards.
  if (use === 'small') return area < 450 ? HOME : r < region.brick ? LOFT : SHED;
  if (use === 'stand') return mat === 'brick' ? BRICK : BANDS;
  if (about.raw && h < 16 && area < 260 && !mat) return q < 0.62 ? BRICK : PLASTER;
  // Narrow town houses. In America they stand close together, or it is a suburb.
  if (h > 6.5 && h <= 11.5 && area < 260 && use !== 'shop' && use !== 'office' && (region.europe || about.close)) return r < region.rows ? row : HOME;
  // Large villas are common in the suburbs of America. They are no blocks of flats.
  if (region.cc === 'us' && h <= 9.6 && area < 760 && (!use || use === 'house')) return HOME;
  if (h <= 11.5 && area < 340 && use !== 'shop' && use !== 'office') return HOME;
  if (use === 'house' && h < 13 && area < 800) return r < region.rows && (region.europe || about.close) ? row : HOME;
  if (/glass|metal/.test(mat)) return h > 14 ? GLASS : BANDS;
  if (mat === 'brick') return h > 42 ? PIERS : use === 'office' && q < 0.35 ? LOFT : BRICK;
  if (/stone|marble/.test(mat)) return h > 42 ? PIERS : PLASTER;
  if (/concrete|cement/.test(mat)) return use === 'flats' ? MODERN : BANDS;
  if (use === 'flats') {
    if (h > 32) return r < glass * 0.5 ? GLASS : r < glass * 0.5 + region.modern * 0.6 ? MODERN : q < region.piers * 0.6 ? PIERS : q < 0.75 ? plain : BANDS;
    return r < region.modern * late ? MODERN : plain;
  }
  if (h > 32) return r < glass ? GLASS : r < stone ? PIERS : q < 0.45 ? BANDS : plain;
  if (use === 'office' || use === 'public') return r < glass * 0.25 * late ? GLASS : r < (glass * 0.25 + 0.2) * late ? BANDS : q < lofts * 0.3 ? LOFT : plain;
  if (use === 'shop') return r < 0.2 * late ? BANDS : plain;
  return r < region.modern * 0.5 * late ? MODERN : r > 1 - 0.08 * late ? BANDS : q < lofts * 0.12 ? LOFT : plain;
}
/** Could a wall of this colour be of brick that nobody has painted? */
const ruddy = (rgb: number) => (rgb >> 16) > (rgb & 255) * 1.35 && (rgb >> 16) < 0xd0;
/** In East Asia hardly any front is plastered: the houses there have tiles or bare concrete, wide windows and solid balconies. Only some of the low old ones look like those elsewhere. */
const local = (style: number, h: number, r: number, region: Region) => ((style === PLASTER || style === BRICK) && region.tiled && (h > 13 ? r < 0.96 : (r * 43.7) % 1 < region.tiled) ? MODERN : style);

/** How the details of a front are written down, in sixteenths of its style. The shader reads them as `look`. */
export const SHUT = 1, /** Pale ones. */ PALE = 2, /** No mouldings at all, and plain windows. */ BARE = 3, SMOOTH = 4, STONE = 8, BOARDS = 12, // plaster
  DARK = 1, /** Mixed old bricks. */ MOTTLED = 2, /** Flat arches of brick over the windows. */ ARCHED = 4, /** The same, over a white ground floor. */ STUCCOED = 8, /** Hollow blocks between posts of concrete. */ RAW = 12, // brick
  SLIM = 1, /** Siding of large panels. */ PANELS = 2, // small houses, with shutters from 4 on
  /** Tiles that look like brick, on the MODERN fronts of East Asia, which are SLIM too. */ BROWN = 2;
const coat = (style: number, look: number) => style + look / 16;
/** The shader pairs a window pattern with its masonry. Use the closest finish in the recorded colour. */
function frontOf(wall?: Front['wall'], windows?: Front['windows']) {
  if (windows === 'none') return BLANK;
  if (windows === 'arched') return HALL;
  if (windows === 'curtain') return GLASS;
  if (windows === 'ribbon') return BANDS;
  if (windows === 'loft') return LOFT;
  if (wall === 'brick' || wall === 'painted brick') return BRICK;
  if (wall === 'stone' || wall === 'terracotta') return coat(PLASTER, STONE);
  if (wall === 'stucco') return coat(PLASTER, SMOOTH);
  if (wall === 'wood') return coat(PLASTER, BOARDS);
  if (wall === 'shingle') return SHINGLED;
  if (wall === 'concrete') return coat(PLASTER, SMOOTH + BARE);
  if (wall === 'panels' || (wall === 'metal' && windows === 'punched')) return MODERN;
  if (windows) return coat(PLASTER, SMOOTH);
  if (wall === 'glass') return GLASS;
  if (wall === 'metal') return SHED;
}
/** What the walls are made of, and which details the windows have. */
function skinOf(style: number, use: Use, mat: string, h: number, area: number, seed: number, region: Region, about?: Quarter): number {
  const pick = (k: number) => (seed * k) % 1, american = !region.old, leaves = pick(23.3) < region.shutters[style === HOME || (american && style === BRICK) ? 1 : 0] && use !== 'small' && use !== 'public' && use !== 'office' && area > 45;
  if (style === HOME) {
    const k = pick(13.7), [boards, shingles, brick] = region.homes, kind = mat === 'brick' ? BRICKED : mat === 'wood' ? HOME : k < boards ? HOME : k < boards + shingles ? SHINGLED : k < boards + shingles + brick ? BRICKED : PLASTERED;
    return coat(kind, (american ? 0 : SLIM) + (region.tiled ? PANELS : 0) + (leaves ? (pick(61.7) < region.pale ? 8 : american ? 12 : 4) : 0));
  }
  if (style === MODERN) return coat(MODERN, region.tiled ? SLIM + (pick(7.13) < region.brick ? BROWN : 0) : 0);
  if (style === LOFT) return coat(LOFT, pick(29.9) < 0.3 ? MOTTLED : 0);
  if (style === BRICK) return coat(BRICK, about?.raw ? RAW : american ? (leaves && h < 13 && area < 300 ? DARK : 0) : region.stately > 0.5 && h < 18 && area < 420 && pick(37.3) < 0.4 ? STUCCOED : ARCHED);
  if (style !== PLASTER) return style;
  const large = use === 'office' || use === 'public' || (area > 900 && h > 13);
  if (about?.raw || pick(19.3) < region.bare * (large ? 0.5 : 1)) return coat(PLASTER, SMOOTH + BARE);
  return coat(PLASTER, (leaves && use !== 'shop' && h < 25 && area < 1600 ? (pick(61.7) < region.pale ? PALE : SHUT) : 0) + (pick(17.3) < (large ? Math.max(region.stately, region.stone) : region.stone) ? STONE : region.bays > 0.5 && h < 16 && area < 420 ? BOARDS : SMOOTH));
}
const GLASSES = [0x7d98aa, 0x6a8595, 0x8aa3ab, 0x5b7282, 0x9aabb4, 0x6f8c93, 0xa6b0b4, 0x4c5357, 0x86a099], LIMES = [0xcfc3a8, 0xbfb397, 0xd8cdb6, 0xb3a88f, 0xc7b899], POURED = [0xb4b0a6, 0xa5a198, 0xc2beb2], BLOCKS = [0xb06a48, 0xa8603f, 0xb87752, 0x9c5a40];
function colourOf(skin: number, r: number, region: Region): number {
  const style = Math.floor(skin), look = Math.round((skin - style) * 16), brick = style === BRICK || style === BRICKED || style === LOFT || (style === MODERN && look >= BROWN), stone = style === PLASTER && look >> 2 === 2;
  const list = style === BRICK && look >= RAW ? BLOCKS : brick || (style === PIERS && (r * 31) % 1 < region.tall) ? region.bricks : style === PIERS ? LIMES : style === GLASS ? GLASSES : style === DECKS ? POURED : stone ? (region.stones ?? region.walls) : region.walls;
  const at = r * list.length, i = Math.floor(at) % list.length;
  if (list !== region.walls) return list[i];
  // No two walls have quite the same colour, and none of them glows: paint fades and gathers dust.
  return faded(blend(list[i], list[(i + 1) % list.length], ((at % 1) * 7) % 1 * 0.5), region.bold);
}
const blend = (a: number, b: number, t: number) => [16, 8, 0].reduce((s, k) => s | (Math.round(((a >> k) & 255) * (1 - t) + ((b >> k) & 255) * t) << k), 0);
/** Limits how strong a colour is, and how close to white: even fresh lime wash throws back only four fifths of the light. */
function faded(rgb: number, bold: number): number {
  const c = [rgb >> 16, (rgb >> 8) & 255, rgb & 255], most = Math.max(...c), s = most ? (most - Math.min(...c)) / most : 0, k = s > bold ? (bold + (s - bold) * 0.25) / s : 1, top = Math.min(most, 226);
  return c.reduce((a, v) => a * 256 + Math.round(((most - (most - v) * k) / most) * top), 0);
}
/** Cuts a ring off at the edges of the tile. */
export function trim(r: number[], size: number): number[] {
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

const FLOOR = [2.9, 3.3, 3.2, 3.9, 3.8, 5.5, 7.2, 3.2, 3.1, 3.7, 4.3, 3.1];
const BAY = [3.1, 2.35, 2.9, 1.6, 6, 6, 4.2, 3, 8, 2.2, 4.6, 3.3];

export function buildHouses(list: House[], g: Ground, mask: Mask, wall: Surf, roof: Surf, region: Region, near: boolean, onRoad: (x: number, z: number) => boolean = () => false, bits: number[] = [], flues?: number[], fits?: number[]): { solid: number[]; walls: Wall[]; bits: number[]; drives: number[][]; aprons: number[][] } {
  const drives: number[][] = [], aprons: number[][] = [];
  const solid: number[] = [], walls: Wall[] = [], size = g.size, trim = new Trim(roof, bits);
  for (const b of list) {
    let sum = 0, n = 0, low = Infinity, high = -Infinity;
    for (let i = 0; i < b.rings[0].length; i += 2) { const y = g.height(b.rings[0][i], b.rings[0][i + 1]); sum += y; n++; low = Math.min(low, y); high = Math.max(high, y); }
    // Brick row houses stand on a high ground floor with steps up to the door.
    const row = near && b.style === BRICK && !b.shop && !b.ghost && !b.min && b.area < 420 && b.h > 7 && b.h < 24 && (b.seed * 31) % 1 < region.stoops;
    const ref = (b.ref = low + Math.min(high - low, 2.5) * 0.6 + (row ? 0.75 : 0)), base = ref + b.min;
    const plan = near && b.grand && ((b.whole && !b.min) || b.cap) ? gable(b, 1e3, 0) : null, church = plan && b.grand === 'church' && (b.whole ? plan.fill > 0.8 && plan.w < 13 : b.cap === 'ridge');
    const hall = plan && b.grand === 'temple' && plan.fill > 0.6 && plan.w < 30, tall = hall && b.h > 17 && b.h > plan.w * 3.4;
    // A house with corners has a main roof and one over each wing.
    const homely = near && !b.min && !b.cover && !b.attic && !b.grand && b.style === HOME && b.area > 35, tightest = homely && b.shape !== 'flat' && (b.seed < region.gable || !!b.shape) && b.area < 1100 ? tight(b.rings[0], b.area) : null;
    const set = tightest && b.rings.length === 1 ? wings(b.rings[0], b.area, tightest) : [], steep = region.alpine ? .68 + ((b.seed * 23.7) % 1) * .28 : region.cc === 'us' || region.cc === 'ca' ? 0.42 + ((b.seed * 23.7) % 1) * 0.3 : 0.62;
    const shaped = near && b.crest ? crestOf(b.rings[0], Math.sign(areaOf(b.rings[0])) || 1, b.seed, region.steps, (x, z) => mask.at(x, z)) : null;
    const pitched = near && b.book?.top === 'gable' ? gable(b, 1e3, 0.5) : church ? plan : shaped ? null : set.length && set[0].w < 11 ? set[0] : near && !b.min && !b.cover && b.shape !== 'flat' && !b.attic && ((b.style === HOME && b.area > 35 && (b.seed < region.gable || !!b.shape)) || (['gabled', 'hipped', 'pyramidal', 'half-hipped'].includes(b.shape) && b.h < 24)) ? gable(b, b.shape ? 14 : 9) : null, hip = !!pitched && !church && (b.shape ? b.shape !== 'gabled' : (b.seed * 17.9) % 1 < region.hip), loft = b.attic && !shaped ? clamp(b.h * 0.2, 2.3, 3.4) : 0;
    const flat = b.book?.top === 'flat' ? 0.02 : b.book?.top === 'parapet' ? 0.85 : b.style !== HOME && b.h > 6 ? 0.8 : 0.25;
    const rise = church ? Math.min(clamp(plan.w * 1.05, 2.5, 11), (b.h - b.min) * 0.5) : pitched ? clamp(pitched.w * (hip ? steep * 0.9 : steep), 1, b.style === HOME && !region.alpine ? 3.7 : 5) : 0, top = hall ? ref + (tall ? Math.min(5, b.h * 0.12) : Math.max(2.7, b.h * 0.45)) : church ? ref + (b.whole ? Math.max(4.5, b.h - rise * 0.6) : b.h - rise) : plan && (b.cap === 'dome' || b.cap === 'spire') ? ref + Math.max(b.min + 0.4, b.h - plan.w * (b.cap === 'dome' ? 1.05 : 3.4)) : ref + (pitched ? Math.max(2.6, b.h - rise * 0.55) : shaped ? Math.max(5.4, b.h - shaped.high * 0.6) : b.h - loft);
    const levels = b.book?.floors ? Math.max(1, b.book.floors - (loft ? 1 : 0)) : Math.max(1, Math.round((top - ref) / FLOOR[b.style])), storey = (top - ref) / levels;
    const ground = b.min ? undefined : b.book?.ground, baseSkin = ground && frontOf(ground.wall), baseRGB = ground?.color ? colour(ground.color) : undefined;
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
        if (!street && b.lettered && !hidden && b.shops?.some((s) => s.listed && Math.abs((s.x - ax) * nx + (s.z - az) * nz) < 5 && Math.abs((s.z - mz) * nx - (s.x - mx) * nz) < len / 2)) street = true;
        const style = hidden || (!always && len < 1.7) ? BLANK : b.skin;
        parts.push({ ax, az, bx, bz, nx, nz, len, ga, gb, street, style, bays: Math.max(1, Math.round(len / BAY[b.style])), outer: !ri, prev: parts.length - 1, next: parts.length + 1 });
      }
      // In the order in which the ring was drawn: its first and its last side meet.
      if (parts.length > first) { parts[first].prev = parts.length - 1; parts[parts.length - 1].next = first; }
      if (turn < 0) for (let k = first; k < parts.length; k++) [parts[k].prev, parts[k].next] = [parts[k].next, parts[k].prev];
    });
    // Keep surveyed windowless shops solid apart from one main entrance.
    const solidShop = b.style === BLANK && b.book?.windows === 'none' && b.use === 'shop' && !ground;
    const block = !b.use && (b.style === GLASS || b.style === BANDS || b.style >= PIERS || (b.style <= PLASTER && b.area > 420));
    const lobby = solidShop || (b.style !== HOME && (b.use === 'flats' || b.use === 'office' || b.style === LOFT || block || (b.use === 'small' && b.area > 900 && levels > 1)));
    const door = near && !b.ghost && !b.min && (!b.shop || solidShop) && !b.grand && (lobby || (b.use !== 'small' && b.style <= PLASTER)) ? doorOf(b, parts, g, ref, onRoad, lobby, mask) : null;
    const main = near && b.grand && !b.min ? parts.filter((p) => p.outer && p.street && p.style !== BLANK).sort((p, q) => q.len - p.len)[0] : null;
    for (const p of parts) {
      const { ax, az, bx, bz, nx, nz, len, ga, gb, street, style, bays } = p;
      const foot = ground && (style !== BLANK || b.style === BLANK) ? baseSkin ?? style : style;
      const ordinary = (foot >= BRICK && foot < SHED) || (foot >= PIERS && foot < SHINGLED);
      const convert = b.shops && b.use !== 'house' && (foot < BRICK || foot === SHED || foot >= SHINGLED || (b.lettered && b.book?.windows === 'none'));
      const shop = b.shop && street && len >= 1.2 && p.outer && !b.min && !b.grand && !b.cover && b.use !== 'parking' && b.use !== 'small' && (ordinary || convert) ? 1 : 0;
      const here = door?.part === p, entry = shop ? shopDoors(p, g, mask, b.seed, b.ref, Math.min(storey, SHOP_HEIGHT)) : here && lobby ? { bits: door.bay + 1, a: door.ground, b: door.ground, entries: [(door.bay + .5) * len / bays], drop: Math.max(0, ga + (gb - ga) * (door.bay + .5) / bays - door.ground - .45) } : null;
      // On a hill the far side of a block may be a whole storey higher. Start this face at its shop door.
      let ref = b.ref, floors = levels;
      if (shop && entry && b.shops) {
        const bay = len / bays;
        let at = len / 2, least = Infinity;
        for (const s of b.shops) {
          const t = clamp((s.z - az) * nx - (s.x - ax) * nz, 0, len), d = Math.hypot(ax - nz * t - s.x, az + nx * t - s.z) - (s.listed ? 20 : 0);
          if (d < least) { least = d; at = t; }
        }
        const t = entry.entries[Math.floor(Math.min(bays - 1, at / bay) / 3)];
        ref = Math.min(top - 0.5, g.height(ax - nz * t + nx * 0.5, az + nx * t + nz * 0.5) + RISE.walk - 0.02);
        if (!b.book?.floors) floors = Math.max(1, levels - Math.round((ref - b.ref) / storey));
      }
      // Even in a ten-metre lobby the shader draws a street-height shop.
      const fh = (top - ref) / floors, shopHeight = shop ? Math.min(SHOP_HEIGHT, fh) : fh;
      // In a dip the straight bottom edge can otherwise run across the doorway.
      const skirt = .7 + (entry?.drop ?? 0), y0 = b.min ? base : ga - skirt, y1 = b.min ? base : gb - skirt;
      let front: Wall | null = null;
      // Keep the ground floor last. Its four vertices carry the shop and door numbers.
      for (let upper = ground && floors > 1 ? 1 : 0; upper >= 0; upper--) {
        const split = ground && !upper, high = split ? ref + fh : top, count = split ? 1 : floors;
        const a = upper ? ref + fh : y0, c = upper ? ref + fh : y1, rgb = split ? baseRGB ?? b.rgb : b.rgb, skin = split ? foot : style;
        const i = wall.vert(bx, c, bz, nx, 0, nz, bays, (c - ref) / fh, rgb, skin);
        wall.vert(ax, a, az, nx, 0, nz, 0, (a - ref) / fh, rgb, skin);
        wall.vert(ax, high, az, nx, 0, nz, 0, count, rgb, skin);
        wall.vert(bx, high, bz, nx, 0, nz, bays, count, rgb, skin);
        // A negative width carries the pavement height at each end. The vertex shader separates them.
        const glass = !upper && entry, openings = upper ? 0 : entry ? entry.bits : here ? door.bay + 1 : 0;
        for (let q = 0; q < 4; q++) {
          const width = glass ? -len / bays - 16 * Math.max(0, Math.round(((q === 0 || q === 3 ? glass.b : glass.a) - ref + 4) * 64)) : len / bays;
          wall.more(width, fh, b.seed + (upper ? 0 : shop), floors + 256 * openings);
        }
        wall.quad(i, i + 1, i + 2, i + 3);
      }
      if (near && b.min < 2.4 && !b.ghost) {
        solid.push(ax, az, bx, bz);
        const board = shop ? ref + shopHeight * 0.835 : 0, high = Math.max(ga, gb) + RISE.walk;
        const lit = !!board && ordinary && b.ref + storey * 0.835 > high + 2.2;
        if (len > 2.4) walls.push((front = { ax, az, bx, bz, nx, nz, len, y: (ga + gb) / 2, h: top - (ga + gb) / 2, street, used: [], entries: entry?.entries, at: wall.info!.n - 16, bays, known: new Set(), board, ref, fh: shopHeight, lit, cloths: [] }));
        if (front && (b.fronts || (board && b.shops))) (b.fronts ??= []).push(front);
        if (front && board && !b.lettered && b.ref + storey * 0.96 > high + 2.6 && len > 3 && (b.seed * 59) % 1 < 0.75) awnings(front, b.seed, trim, g);
      }
      if (near && b.grand && p.outer && !b.min && len > 2.6) {
        const q: Spot = { x: ax, z: az, tx: (bx - ax) / len, tz: (bz - az) / len, nx, nz }, ground = Math.min(ga, gb), free = !(mask.at((ax + bx) / 2 + nx * 1.7, (az + bz) / 2 + nz * 1.7) & HOUSE);
        if (b.grand === 'temple') { if (free) timber(trim, q, len, ground, ref, top, b.seed); }
        else if (b.grand === 'civic' && style === HALL && b.h > 6) columns(trim, roof, q, len, bays, ground, ref, top, b.rgb, p === main);
        else if (p === main && len > 3) portal(trim, { ...q, x: (ax + bx) / 2, z: (az + bz) / 2 }, ref, (ga + gb) / 2 + (onRoad((ax + bx) / 2 + nx * 5, (az + bz) / 2 + nz * 5) ? RISE.walk : 0), Math.min(2.4, len * 0.4), lighter(b.rgb));
      }
      const rises = shaped && Math.hypot((ax + bx) / 2 - shaped.x, (az + bz) / 2 - shaped.z) < 0.01;
      if (rises) crest(shaped, top, bays, fh, floors, b, b.style === BRICK ? 0xcfc7b4 : lighter(b.rgb), region.cc === 'nl', wall, roof, trim);
      if (fits && near && street && p.outer && style !== BLANK && style !== GLASS && !b.ghost && !b.min && !b.grand && !b.cover && b.use !== 'small') fits.push(ax, az, bx, bz, ga, gb, ref, top, floors, bays, here ? door.bay : -1, here && lobby ? 4 : shop + (b.style === HOME ? 2 : 0), b.seed);
      if (near && street && p.outer && (foot !== BLANK || b.book?.top)) dress(trim, b, p, parts, region, ref, top, fh, floors, !!shop && b.style !== HOME, !!pitched || !!rises, here ? door.bay : -1, wall, onRoad);
    }
    const car = homely && !b.shop && !b.ghost && b.use !== 'small' && b.use !== 'office' && (region.cc === 'us' || region.cc === 'ca' || region.cc === 'au') && b.area > 115 ? garage(b, parts, door, g, ref, trim, walls, mask, drives, aprons, onRoad) : false;
    if (door && !lobby) {
      const { part: p, bay, ground } = door, w = p.len / p.bays, t = (bay + 0.5) * w, q: Spot = { x: p.ax + ((p.bx - p.ax) * t) / p.len, z: p.az + ((p.bz - p.az) * t) / p.len, tx: (p.bx - p.ax) / p.len, tz: (p.bz - p.az) / p.len, nx: p.nx, nz: p.nz };
      const home = b.style === HOME, wide = home ? Math.min(0.72, 1.1 / w) * w : 0.4 * w, high = storey * (home ? 0.72 : 0.74), stone = home ? 0xa39e94 : [0x7d5a47, 0xa79f92, 0x8c867c][Math.floor(b.seed * 57) % 3];
      let reach = 0;
      if (ref - ground > 0.1) reach = trim.stoop(q, ref, ground, wide + 0.5, stone);
      const free = car && car === p ? 0 : Math.min(p.len - 0.3, 9.5), broad = home && region.porch >= 0.5 && free > 5 && (b.seed * 53) % 1 < region.porch * 0.55;
      b.front = broad ? { x: (p.ax + p.bx) / 2, z: (p.az + p.bz) / 2, nx: p.nx, nz: p.nz, wide: free / 2 + 0.2, out: 2 + (ref - ground) * 1.4 } : { x: q.x, z: q.z, nx: p.nx, nz: p.nz, wide: 1.5, out: Math.max(1.5, reach + 0.2) };
      if (broad) veranda(trim, b, p, free, ref, ref + high + 0.35, g, onRoad);
      else if (home && region.tiled) trim.box(q, -wide / 2 - 0.3, wide / 2 + 0.3, ref + high + 0.12, ref + high + 0.2, 0, 0.85, 0x5c5f61);
      else if (!home || region.porch < 0.5 || (b.seed * 67) % 1 > region.porch) trim.hood(q, ref, high, wide + (home ? 0.2 : 0.24), home ? 0xe4e1d8 : stone, (b.seed * 43) % 1 < 0.6);
      else { // a small porch
        const out = Math.max(1.3, reach), white = 0xe6e3da, y = ref + high + 0.25;
        trim.box(q, -1.35, 1.35, y, y + 0.16, 0, out + 0.15, white); trim.box(q, -1.25, 1.25, y + 0.16, y + 0.28, 0, out, b.roof);
        for (const s of [-1, 1]) trim.box(q, s * 1.2 - 0.06, s * 1.2 + 0.06, ground - 0.3, y, out - 0.06, out + 0.06, white);
      }
      for (let o = 0.2; o < reach; o += 0.4) for (const s of [-1, 1]) solid.push(q.x + q.tx * s * wide * 0.6 + q.nx * o, q.z + q.tz * s * wide * 0.6 + q.nz * o, q.x + q.tx * s * wide * 0.6 + q.nx * reach, q.z + q.tz * s * wide * 0.6 + q.nz * reach);
      if (reach) solid.push(q.x - q.tx * wide * 0.6 + q.nx * reach, q.z - q.tz * wide * 0.6 + q.nz * reach, q.x + q.tx * wide * 0.6 + q.nx * reach, q.z + q.tz * wide * 0.6 + q.nz * reach);
    }
    if (pitched) {
      if (hip) hipped(pitched, top, rise, b.roof, roof); else { pitch(pitched, top, rise, b, roof, wall); if (homely) for (const s of [-1, 1]) loftWindow(trim, pitched, s, top, rise); }
      for (const p of set[0] === pitched ? set.slice(1) : []) {
        const up = clamp(p.w * steep * 1.12, 0.5, rise * 0.93);
        pitch(p, top + 0.01, up, b, roof, wall, p.w < 2.2 ? 0.25 : 0.4);
        if (p.into) loftWindow(trim, p, -p.into, top, up);
      }
      if (flues && homely && !hip) {
        const p = pitched, side = b.seed < 0.5 ? 1 : -1, y = top - .4 * rise / p.w;
        for (let k = 0; k < 9; k++) {
          const a = p.l * (.6 - b.seed) + (k - 4) * .19, c = side * (p.w + .38);
          const x = p.x + p.ux * a - p.uz * c, z = p.z + p.uz * a + p.ux * c;
          trim.bar([x, y, z], [x, y - .09 - hash(k, b.seed * 9999) * .45, z], .021, 0xb9d6e3);
        }
      }
      if (homely && !hip && rise > 2 && pitched.l > 4.5 && (b.seed * 37) % 1 < region.chimneys * 0.62) dormers(trim, pitched, top, rise, b, roof, wall, mask);
      if (!church && b.style === HOME && (b.seed * 29) % 1 < region.chimneys) chimney(pitched, top, rise, b, wall, trim, flues); }
    let crown: number[][] | null = null;
    if (loft && near) {
      const free = (x: number, z: number, nx: number, nz: number) => !(mask.at(x + nx * 1.7, z + nz * 1.7) & HOUSE);
      const front = (x: number, z: number, nx: number, nz: number) => { for (let d = 2; d < 15; d += 2) { const m = mask.at(x + nx * d, z + nz * d); if (m & ROAD) return true; if (m & HOUSE) return false; } return false; };
      crown = attic(b.rings, top, loft, b.roof, b.book?.trim ? colour(b.book.trim)! : lighter(b.rgb), BAY[b.style] * 1.15, roof, trim, free, front, (ax, az, bx, bz, nx, nz) => {
        const v = [wall.vert(bx, top, bz, nx, 0, nz, 1, 0, b.rgb, BLANK), wall.vert(ax, top, az, nx, 0, nz, 0, 0, b.rgb, BLANK), wall.vert(ax, top + loft, az, nx, 0, nz, 0, 1, b.rgb, BLANK), wall.vert(bx, top + loft, bz, nx, 0, nz, 1, 1, b.rgb, BLANK)];
        for (let m = 0; m < 4; m++) wall.more(Math.hypot(bx - ax, bz - az), loft, b.seed, 1);
        wall.quad(v[0], v[1], v[2], v[3]);
      });
    }
    if (crown) { lid(crown, top + loft, b.roof, roof); lid(b.rings, top - 0.05, b.roof, roof); }
    else if (!pitched || pitched.fill < 0.93) lid(b.rings, top - (pitched || b.cover ? 0.02 : loft || shaped ? 0.3 : flat), b.style === HOME || loft || shaped || (b.seed * 61) % 1 < region.attic ? b.roof : b.h > 60 ? 0x77787a : shade(b.seed), roof);
    if (b.cover && near) { // a roof on posts
      const r = b.rings[0], n = r.length / 2, mx = r.reduce((a, v, i) => a + (i % 2 ? 0 : v), 0) / n, mz = r.reduce((a, v, i) => a + (i % 2 ? v : 0), 0) / n;
      for (let i = 0, last = -1; i < n; i++) {
        if (last >= 0 && Math.hypot(r[i * 2] - r[last * 2], r[i * 2 + 1] - r[last * 2 + 1]) < 3) continue;
        const x = r[i * 2] + (mx - r[i * 2]) * 0.08, z = r[i * 2 + 1] + (mz - r[i * 2 + 1]) * 0.08;
        last = i;
        trim.bar([x, g.height(clamp(x, 0, size), clamp(z, 0, size)) - 0.2, z], [x, base + 0.05, z], 0.09, 0x6b6d6e);
      }
    }
    if (plan) {
      const s: Site = { p: plan, ref, top, h: b.h, rgb: b.rgb, roof: b.roof, seed: b.seed, region, style: HALL, tall: FLOOR[HALL], inside: (x, z) => inRing(b.rings[0], x, z) && !b.rings.slice(1).some((o) => inRing(o, x, z)), road: (x, z) => (mask.at(x, z) & ROAD) !== 0 };
      if (b.cap === 'dome') bulb(roof, plan, top, ref + b.h, b.seed, b.rgb); else if (b.cap === 'spire') point(roof, plan, top, ref + b.h, b.seed, b.roof);
      else if (b.cap === 'ridge') { /* the roof is on already */ }
      else if (b.grand === 'church') { if (!pitched && plan.w < 40) { const m = nave(s); if (m) pitch(m, top - flat, clamp(m.w * 1.1, 2, 9), b, roof, wall); } steeple(s, wall, roof); }
      else if (b.grand === 'mosque') dome(s, roof);
      else if (hall) { if (tall) pagoda(s, wall, roof); else sweep(s, roof); }
    }
    if (near && b.area > 380 && b.h > 11 && b.style !== SHED && !b.grand && !crown && !b.cover) boxes(b, top - flat, wall, roof);
    if (near && region.tanks && (b.style === BRICK || b.style === PLASTER) && b.h > 17 && b.h < 90 && b.area > 160 && (b.seed * 83) % 1 < 0.5) {
      const r = b.rings[0], x = r.reduce((a, v, i) => a + (i % 2 ? 0 : v), 0) / (r.length / 2), z = r.reduce((a, v, i) => a + (i % 2 ? v : 0), 0) / (r.length / 2);
      if (inRing(r, x, z) && !b.rings.slice(1).some((o) => inRing(o, x, z))) trim.tank(x, z, top - flat, b.seed);
    }
  }
  return { solid, walls, bits, drives, aprons };
}
interface Part { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; len: number; ga: number; gb: number; street: boolean; style: number; bays: number; outer: boolean; prev: number; next: number }

/** The same groups of three as the awnings and signs, including the short last shop.
 * Two bits per shop fit above the floor count. Beyond eight shops the first bay is always the door. */
function shopDoors(p: Part, g: Ground, mask: Mask, seed: number, ref: number, fh: number) {
  const entries: number[] = [], w = p.len / p.bays, id = Math.floor(seed * 1e6);
  let bits = 0, a = 0, b = 0, drop = 0;
  for (let c = 0; c < p.bays; c += 3) {
    const n = c < 24 ? Math.min(3, p.bays - c) : 1;
    let pick = 0, best = Infinity;
    for (let j = 0; j < n; j++) {
      const t = (c + j + .5) / p.bays, x = p.ax + (p.bx - p.ax) * t, z = p.az + (p.bz - p.az) * t, y = g.height(x, z);
      const cost = n === 1 ? 0 : (mask.at(x + p.nx * 1.4, z + p.nz * 1.4) & HOUSE ? 20 : 0) + Math.max(0, y + 2.35 - ref - fh) + hash(id, c + j, p.bays) * .35;
      if (cost < best) { best = cost; pick = j; b = y + RISE.walk; }
    }
    if (!c) a = b;
    if (c < 24) bits |= pick << (2 * c / 3);
    entries.push((c + pick + .5) * w);
    drop = Math.max(drop, p.ga + (p.gb - p.ga) * (c + pick + .5) / p.bays - b - .45);
  }
  return { bits, entries, a, b, drop };
}

/** Where the front door is: on the longest side that faces a street, in the bay where the fewest steps lead up to it. */
function doorOf(b: House, parts: Part[], g: Ground, ref: number, onRoad: (x: number, z: number) => boolean, lobby: boolean, mask: Mask): { part: Part; bay: number; ground: number } | null {
  let front: Part | undefined, longest = 0;
  for (const p of parts) {
    if (!p.street || !p.outer || (p.style === BLANK && b.style !== BLANK) || (lobby && p.len < 1.7)) continue;
    // Prefer the broad street to an alley behind the building.
    let score = p.len;
    if (lobby) {
      const x = (p.ax + p.bx) / 2, z = (p.az + p.bz) / 2;
      if (!onRoad(x + p.nx * 9, z + p.nz * 9) && !onRoad(x + p.nx * 13, z + p.nz * 13)) score *= .4;
    }
    if (score > longest) { front = p; longest = score; }
  }
  if (!front) return null;
  let best: { part: Part; bay: number; ground: number } | null = null, least = 1e9;
  for (let bay = 0; bay < front.bays; bay++) {
    const t = (bay + 0.5) / front.bays, x = front.ax + (front.bx - front.ax) * t, z = front.az + (front.bz - front.az) * t;
    if (lobby) {
      const ground = g.height(x, z) + RISE.walk, cost = Math.abs(t - .5) + Math.max(0, 2.7 + ground - ref - b.h) + (mask.at(x + front.nx * 1.4, z + front.nz * 1.4) & HOUSE ? 10 : 0);
      if (cost < least) { least = cost; best = { part: front, bay, ground }; }
      continue;
    }
    const ground = g.height(x + front.nx * 0.5, z + front.nz * 0.5) + (onRoad(x + front.nx * 5, z + front.nz * 5) ? RISE.walk : 0), up = ref - ground, reach = up > 0.45 ? 0.6 + (up / 0.175) * 0.28 : 0.5;
    if (up > 2.1 || up < -0.4 || onRoad(x + front.nx * (reach + 0.5), z + front.nz * (reach + 0.5))) continue;
    const far = Math.abs(up - 0.4) + Math.abs(bay - (b.seed * 7 % 1 < 0.5 ? 0 : front.bays - 1)) * 0.04;
    if (far < least) { least = far; best = { part: front, bay, ground }; }
  }
  return best;
}

const DOORS = [0xe6e4dc, 0xe6e4dc, 0xd8d3c6, 0x8d7a66, 0x4b4038, 0x5d6468, 0xb9b2a4];
/** A garage door on the front, away from the front door, and the drive that leads to it. Gives back the side that it is on. */
function garage(b: House, parts: Part[], door: { part: Part; bay: number } | null, g: Ground, ref: number, trim: Trim, walls: Wall[], mask: Mask, drives: number[][], aprons: number[][], onRoad: (x: number, z: number) => boolean): Part | false {
  const wide = b.area > 165 ? 4.9 : 2.75, fits = parts.filter((p) => p.outer && p.street && p.style !== BLANK && p.len > (door?.part === p ? wide + 4.5 : wide + 0.7));
  // On a wing of its own if there is one.
  const p = fits.sort((o, q) => +(o === door?.part) - +(q === door?.part) || Math.abs(o.len - wide - 1.6) - Math.abs(q.len - wide - 1.6))[0];
  if (!p) return false;
  const tx = (p.bx - p.ax) / p.len, tz = (p.bz - p.az) / p.len, left = door?.part === p ? (door.bay + 0.5) / p.bays > 0.5 : p.len < wide + 3 ? null : b.seed * 13 % 1 < 0.5, t = left === null ? p.len / 2 : left ? wide / 2 + 0.6 : p.len - wide / 2 - 0.6;
  const x = p.ax + tx * t, z = p.az + tz * t, y = g.height(x + p.nx * 0.6, z + p.nz * 0.6);
  if (Math.abs(y - ref) > 1.3 || walls.some((w) => w.used.length && Math.hypot((w.ax + w.bx) / 2 - x, (w.az + w.bz) / 2 - z) < 2)) return false;
  // How far is it to the street? Nothing may stand in the way.
  let far = 0;
  for (let d = 1; d < 30 && !far; d += 0.5) { const m = mask.at(x + p.nx * d, z + p.nz * d); if (m & HOUSE) return false; if (m & ROAD) far = d; }
  if (!far) return false;
  const q: Spot = { x, z, tx, tz, nx: p.nx, nz: p.nz }, h = 2.2, w = wide / 2, white = 0xe6e3da, rgb = DOORS[Math.floor(((b.seed * 91) % 1) * DOORS.length)];
  trim.box(q, -w, w, y - 0.3, y + h, 0, 0.05, rgb);
  for (let i = 0; i < 4; i++) for (let k = 0, n = Math.round(wide / 1.2); k < n; k++) { const a = -w + (k * wide) / n, e = wide / n; trim.box(q, a + 0.09, a + e - 0.09, y + (i * h) / 4 + 0.07, y + ((i + 1) * h) / 4 - 0.07, 0.05, 0.065, i === 3 && (b.seed * 7) % 1 < 0.5 ? 0x2a3238 : rgb); }
  for (const s of [-1, 1]) trim.box(q, s > 0 ? w : -w - 0.14, s > 0 ? w + 0.14 : -w, y - 0.3, y + h + 0.14, 0, 0.09, white);
  trim.box(q, -w, w, y + h, y + h + 0.14, 0, 0.09, white);
  const e = w + 0.25, a = far + 0.4;
  // Across the sidewalk and the strip of lawn, down to the kerb.
  let kerb = 0;
  for (let d = far; d < far + 11 && !kerb; d += 0.2) if (onRoad(x + p.nx * d, z + p.nz * d)) kerb = d;
  if (kerb - far > 1) aprons.push([x - tx * e + p.nx * (far + 0.2), z - tz * e + p.nz * (far + 0.2), x + tx * e + p.nx * (far + 0.2), z + tz * e + p.nz * (far + 0.2), x + tx * (e + 0.5) + p.nx * (kerb - 0.1), z + tz * (e + 0.5) + p.nz * (kerb - 0.1), x - tx * (e + 0.5) + p.nx * (kerb - 0.1), z - tz * (e + 0.5) + p.nz * (kerb - 0.1)]);
  for (let d = 0; d < a; d += 4) { const d1 = Math.min(a, d + 4); drives.push([x - tx * e + p.nx * d, z - tz * e + p.nz * d, x + tx * e + p.nx * d, z + tz * e + p.nz * d, x + tx * e + p.nx * d1, z + tz * e + p.nz * d1, x - tx * e + p.nx * d1, z - tz * e + p.nz * d1]); }
  return p;
}
/** A porch along the front, with a deck, posts, a railing and a roof of its own. */
function veranda(trim: Trim, b: House, p: Part, wide: number, ref: number, y: number, g: Ground, onRoad: (x: number, z: number) => boolean) {
  const tx = (p.bx - p.ax) / p.len, tz = (p.bz - p.az) / p.len, x = (p.ax + p.bx) / 2, z = (p.az + p.bz) / 2, out = 2, w = wide / 2, white = 0xe6e3da, q: Spot = { x, z, tx, tz, nx: p.nx, nz: p.nz }, low = Math.min(p.ga, p.gb) - 0.4;
  if (onRoad(x + p.nx * 2.6, z + p.nz * 2.6)) return;
  trim.box(q, -w, w, low, ref - 0.02, 0, out, 0x8f877b); trim.box(q, -w - 0.2, w + 0.2, y, y + 0.17, 0, out + 0.2, white);
  // The roof slopes away from the wall.
  const at = (t: number, h: number, o: number): [number, number, number] => [x + tx * t + p.nx * o, h, z + tz * t + p.nz * o], e = w + 0.25, l = Math.hypot(out + 0.3, 0.75);
  trim.face(at(-e, y + 0.17, out + 0.3), at(e, y + 0.17, out + 0.3), at(e, y + 0.92, 0), at(-e, y + 0.92, 0), [(p.nx * 0.75) / l, (out + 0.3) / l, (p.nz * 0.75) / l], b.roof, SHINGLE);
  for (const s of [-1, 1]) trim.face(at(s * e, y + 0.17, out + 0.3), at(s * e, y + 0.17, 0), at(s * e, y + 0.92, 0), at(s * e, y + 0.92, 0), [tx * s, 0, tz * s], white);
  const n = Math.max(2, Math.round(wide / 2.5));
  for (let i = 0; i <= n; i++) { const t = -w + 0.09 + ((wide - 0.18) * i) / n; trim.box(q, t - 0.075, t + 0.075, ref - 0.02, y, out - 0.16, out - 0.01, white); }
  // An opening in the railing where the steps are.
  const gap = Math.floor(n / 2);
  for (let i = 0; i < n; i++) if (i !== gap) { const t0 = -w + ((wide) * i) / n, t1 = t0 + wide / n; for (const h of [0.12, 0.85]) trim.box(q, t0, t1, ref + h, ref + h + 0.06, out - 0.11, out - 0.06, white); for (let t = t0 + 0.2; t < t1 - 0.1; t += 0.2) trim.bar(at(t, ref + 0.12, out - 0.085), at(t, ref + 0.86, out - 0.085), 0.014, white); }
  const mid = -w + (wide * (gap + 0.5)) / n, sx = x + tx * mid + p.nx * out, sz = z + tz * mid + p.nz * out, ground = g.height(sx + p.nx * 0.4, sz + p.nz * 0.4);
  if (ref - ground > 0.12) trim.stoop({ ...q, x: sx, z: sz }, ref - 0.02, ground, 1.5, 0x9a9388);
}
/** A window or a louvre under the point of a gable. */
function loftWindow(trim: Trim, p: Pitch, s: number, y: number, rise: number) {
  if (rise < 1.5 || p.w < 2.4) return;
  const q: Spot = { x: p.x + p.ux * p.l * s, z: p.z + p.uz * p.l * s, tx: -p.uz, tz: p.ux, nx: p.ux * s, nz: p.uz * s }, w = rise > 2.3 ? 0.42 : 0.28, h = rise > 2.3 ? 0.95 : 0.5, y0 = y + rise * 0.24, white = 0xe6e3da;
  trim.box(q, -w - 0.09, w + 0.09, y0 - 0.09, y0 + h + 0.09, 0, 0.05, white);
  trim.box(q, -w, w, y0, y0 + h, 0.05, 0.056, 0x2b343b);
  trim.box(q, -w, w, y0 + h / 2 - 0.02, y0 + h / 2 + 0.02, 0.05, 0.075, white);
}
/** One or two small gables with a window, on the side of the roof that looks to the street. */
function dormers(trim: Trim, p: Pitch, y: number, rise: number, b: House, roof: Surf, wall: Surf, mask: Mask) {
  const side = [1, -1].find((s) => { for (let d = p.w + 2; d < p.w + 18; d += 2) if (mask.at(p.x - p.uz * s * d, p.z + p.ux * s * d) & ROAD) return true; return false; });
  if (!side) return;
  const n = p.l > 6.5 ? 2 : 1, nx = -p.uz * side, nz = p.ux * side, w = 0.85, h = 1.25, o = p.w * 0.72, y0 = y + rise * (1 - o / p.w);
  for (let i = 0; i < n; i++) {
    const a = n > 1 ? (i ? 0.45 : -0.45) * p.l : 0, x = p.x + p.ux * a, z = p.z + p.uz * a, depth = Math.min(o, ((h + 0.4) / rise) * p.w);
    const q: Spot = { x: x + nx * o, z: z + nz * o, tx: p.ux, tz: p.uz, nx, nz }, at = (t: number, yy: number, back: number): [number, number, number] => [q.x + q.tx * t - nx * back, yy, q.z + q.tz * t - nz * back];
    trim.face(at(-w, y0 - 0.3, 0), at(w, y0 - 0.3, 0), at(w, y0 + h, 0), at(-w, y0 + h, 0), [nx, 0, nz], b.rgb);
    for (const s of [-1, 1]) trim.face(at(s * w, y0 - 0.3, 0), at(s * w, y0 - 0.3, depth), at(s * w, y0 + h, depth), at(s * w, y0 + h, 0), [q.tx * s, 0, q.tz * s], b.rgb);
    trim.box(q, -0.52, 0.52, y0 + 0.08, y0 + 1.14, 0, 0.05, 0xe6e3da); trim.box(q, -0.43, 0.43, y0 + 0.17, y0 + 1.05, 0.05, 0.056, 0x2b343b); trim.box(q, -0.43, 0.43, y0 + 0.59, y0 + 0.63, 0.05, 0.075, 0xe6e3da);
    pitch({ x: q.x - nx * (depth / 2), z: q.z - nz * (depth / 2), ux: nx, uz: nz, l: depth / 2, w, fill: 1 }, y0 + h, 0.62, b, roof, wall, 0.2);
  }
}

const LEDGES = [0x8f867a, 0x5d4334, 0x2f3b38, 0xb5ada0, 0x3a3634];
const CLOTHS = [0x1f4a38, 0x2a3a5e, 0x8a2a22, 0x33363a, 0xa9702a, 0x1f5f66, 0x6d1f33];
/** The valance takes the place of the painted board. Both have the same centre. */
function awnings(w: Wall, seed: number, trim: Trim, g: Ground) {
  const key = Math.floor(seed * 1e6), hem = Math.min(0.56, w.fh * 0.13), drop = Math.min(0.5, w.fh * 0.11 - hem / 2);
  for (let c = 0; c < w.bays; c += 3) {
    if (hash(key, c) >= 0.62) continue;
    const { mid, wide, door } = shopBay(w, c / 3), band = signBand(w, door, g);
    if (wide < 2 || !openDoor(w, door, g) || band.y - band.h / 2 > w.board - hem / 2 || !clearsWalk(w, mid, wide, 1.15, w.board - hem / 2, g)) continue;
    const q = { x: w.ax - w.nz * mid, z: w.az + w.nx * mid, tx: -w.nz, tz: w.nx, nx: w.nx, nz: w.nz };
    w.cloths.push(c / 3);
    trim.awning(q, wide - 0.35, w.board + hem / 2 + drop, CLOTHS[Math.floor(hash(key, c + 7) * CLOTHS.length)], hash(key, c + 3) < 0.5, drop, hem);
  }
}
/** Cornices, bay windows, balconies and fire escapes on a side that faces the street. */
function dress(trim: Trim, b: House, p: Part, parts: Part[], region: Region, ref: number, top: number, fh: number, floors: number, shop: boolean, pitched: boolean, door: number, wall: Surf, onRoad: (x: number, z: number) => boolean) {
  const tx = (p.bx - p.ax) / p.len, tz = (p.bz - p.az) / p.len, q: Spot = { x: p.ax, z: p.az, tx, tz, nx: p.nx, nz: p.nz }, on = (t: number): Spot => ({ ...q, x: q.x + tx * t, z: q.z + tz * t }), pick = (k: number) => (b.seed * k) % 1;
  const look = Math.round((b.skin % 1) * 16), american = !region.old, raw = b.style === BRICK && look >= RAW, bare = b.style === PLASTER && (look & 3) === BARE;
  const end = b.book?.top, edge = b.book?.trim ? colour(b.book.trim) : undefined;
  if (edge !== undefined && !b.min && floors > 1) trim.box(q, 0, p.len, ref + fh - 0.09, ref + fh + 0.1, -0.03, 0.12, edge);
  // Around a corner the ledge of the next side joins on.
  const meets = (o: Part | undefined, s: number) => (o && o.street && o.style !== BLANK && o.outer && (tx * o.nx + tz * o.nz) * s > 0.3 ? 1 : 0), ledge = end ? end === 'cornice' : (b.style === BRICK || b.style === PLASTER || b.style === LOFT || b.style === PIERS) && !raw && !bare && pick(67) < region.cornices;
  if (p.len > 2.5 && (end ? ledge || end === 'parapet' : !pitched && !raw && b.style !== HOME && b.h > 5.5 && b.h < (b.style === PIERS ? 140 : 60))) {
    // The dark ones on brackets are American. Elsewhere a brick house ends in a plain band of stone, and a house of today in hardly anything.
    if (ledge) trim.cornice(q, p.len, top, edge ?? (b.style !== BRICK ? lighter(b.rgb) : american ? LEDGES[Math.floor(pick(37) * LEDGES.length)] : 0xc9c1b0), meets(parts[p.prev], -1), meets(parts[p.next], 1), b.style === BRICK && !american ? 0.18 : 0.3 + pick(47) * 0.2, american && b.style === BRICK && pick(41) < 0.7);
    else if (end === 'parapet' || b.style === BRICK || b.style === PLASTER || b.style === MODERN) trim.box(q, -0.04, p.len + 0.04, top - 0.05, top + 0.07, -0.24, 0.05, edge ?? lighter(b.rgb));
  }
  const bay = p.len / p.bays;
  const bays = b.book?.windows ? b.book.windows === 'bay' && floors > 1 && p.len > 3.4 : b.h > 6 && b.h < 17 && b.area < 420 && (b.style === PLASTER || b.style === BRICK) && !raw && !bare && p.len > 3.4 && pick(97) < region.bays;
  if (bays) for (let c = door === 0 || (door < 0 && pick(11) < 0.5 && p.bays > 1) ? 1 : 0; c < p.bays; c += 3) if (c !== door) {
    const m = on((c + 0.5) * bay), wide = Math.min(bay * 0.98, 3), ground = p.ga + ((p.gb - p.ga) * (c + 0.5)) / p.bays;
    if (!onRoad(m.x + p.nx * 1.5, m.z + p.nz * 1.5)) bayWindow(trim, wall, b, m, wide, ref + fh, fh, floors, top - (ledge ? 0.5 : 0.12));
    if (american && !shop && pick(89) < region.garages && Math.abs(ground - ref) < 1 && ref + fh - ground > 2.4) roller(trim, m, Math.min(wide, 2.5), ground, DOORS[Math.floor(pick(91) * DOORS.length)]);
  }
  // Small houses in Japan and Korea dry their washing on one upstairs.
  if (region.tiled && b.style === HOME && floors > 1 && p.len > 4.4 && pick(97) < 0.6) { const w = Math.min(p.len * 0.3, 1.9), m = on(pick(31) < 0.5 ? w + 0.4 : p.len - w - 0.4); if (!onRoad(m.x + p.nx * 1.4, m.z + p.nz * 1.4)) parapet(trim, m, w, ref + fh * 1.02, lighter(b.rgb)); }
  // Where the wall is of tiles or concrete, the shader draws the balconies. Boxes of air conditioners hang on it.
  if (region.tiled && b.style === MODERN && b.h > 5 && p.len < 80) for (let f = 1; f < Math.min(floors, 9); f++) for (let c = 0; c < p.bays; c++) {
    const k = hash(Math.floor(b.seed * 1e6) + f * 7, c + 40); if (k > 0.3) continue;
    const t = (c + 0.3 + k * 1.3) * bay, y = ref + f * fh + 0.16; trim.box(on(t), -0.4, 0.4, y, y + 0.56, 0.02, 0.34, 0xc9c9c4); trim.box(on(t), -0.33, 0.13, y + 0.06, y + 0.5, 0.34, 0.355, 0x5d6062);
  }
  if (!b.book?.windows && !bays && !raw && !(region.tiled && b.style === MODERN) && (b.style === PLASTER || b.style === BRICK || (b.style === MODERN && b.use === 'flats')) && b.h > 8 && b.h < 45 && p.len > 3 && p.len < 60 && pick(79) < Math.max(region.balconies, b.style === MODERN ? 0.45 : 0)) {
    const stone = lighter(b.rgb), solid = bare && pick(73) < 0.7;
    // In Paris they run along the whole front, on the second and the fifth floor. Elsewhere each window has its own.
    if (region.cc === 'fr') { for (const f of [2, 5]) if (f < floors) trim.balcony(on(p.len / 2), p.len - 0.5, ref + f * fh + fh * 0.13, 0.72, stone); }
    // None right above a shop, where they would hide its sign.
    else for (let f = shop ? 2 : 1; f < Math.min(floors, 6); f++) for (let c = 0; c < p.bays; c++) if (hash(Math.floor(b.seed * 1e6) + (solid ? 0 : f % 2), c) < 0.4) {
      const m = on((c + 0.5) * bay), y = ref + f * fh + fh * 0.13, w = bay * 0.47;
      if (solid) parapet(trim, m, w, y, stone); else trim.balcony(m, bay * 0.78, y, 0.85, stone);
    }
  }
  if (region.tanks && b.style === BRICK && b.h > 12 && b.h < 26 && p.bays >= 3 && pick(71) < 0.42) {
    const c = door === 0 ? p.bays - 1 : Math.floor(p.bays / 2);
    trim.escape(on(c * bay), Math.min(bay * 1.9, p.len - 0.6), ref, fh, floors);
  }
}
/** A balcony with a solid front. */
function parapet(trim: Trim, q: Spot, w: number, y: number, rgb: number) {
  trim.box(q, -w, w, y - 0.16, y, 0, 1, rgb); trim.box(q, -w, w, y, y + 0.95, 0.9, 1, rgb); for (const s of [-1, 1]) trim.box(q, s * w - 0.05, s * w + 0.05, y, y + 0.95, 0, 0.9, rgb);
}
/** A bay window: three sides that stand out from the first floor up to the cornice, with windows like those of the wall. */
function bayWindow(trim: Trim, wall: Surf, b: House, q: Spot, wide: number, y0: number, fh: number, floors: number, top: number) {
  const out = 0.85, w = wide / 2, f = (b.seed * 113) % 1 < 0.6 ? w * 0.6 : w * 0.96, line = [[-w, 0], [-f, out], [f, out], [w, 0]].map(([t, o]) => [q.x + q.tx * t + q.nx * o, q.z + q.tz * t + q.nz * o]), rgb = b.book?.trim ? colour(b.book.trim)! : lighter(b.rgb), up = (y: number) => 1 + (y - y0) / fh;
  for (let i = 0; i < 3; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / len, tz = (bz - az) / len, s: Spot = { x: ax, z: az, tx, tz, nx: tz, nz: -tx };
    const v = [wall.vert(bx, y0, bz, tz, 0, -tx, 1, 1, b.rgb, b.skin), wall.vert(ax, y0, az, tz, 0, -tx, 0, 1, b.rgb, b.skin), wall.vert(ax, top, az, tz, 0, -tx, 0, up(top), b.rgb, b.skin), wall.vert(bx, top, bz, tz, 0, -tx, 1, up(top), b.rgb, b.skin)];
    for (let k = 0; k < 4; k++) wall.more(len, fh, b.seed, floors);
    wall.quad(v[0], v[1], v[2], v[3]);
    trim.box(s, -0.05, len + 0.05, top - 0.02, top + 0.2, -0.05, 0.14, rgb); trim.box(s, -0.03, len + 0.03, y0 - 0.06, y0 + 0.12, -0.05, 0.09, rgb);
  }
  for (const [y, n] of [[y0, -1], [top + 0.1, 1]]) trim.face([line[0][0], y, line[0][1]], [line[1][0], y, line[1][1]], [line[2][0], y, line[2][1]], [line[3][0], y, line[3][1]], [0, n, 0], n < 0 ? rgb : 0x77756f);
}
/** The door of a garage in the ground floor. */
function roller(trim: Trim, q: Spot, wide: number, y: number, rgb: number) {
  const w = wide / 2, h = 2.15, dark = 0x3a3c3d;
  trim.box(q, -w - 0.1, w + 0.1, y - 0.3, y + h + 0.1, 0, 0.06, 0xdad6cb); trim.box(q, -w, w, y - 0.3, y + h, 0.06, 0.08, rgb);
  for (let i = 1; i < 4; i++) trim.box(q, -w, w, y + (i * h) / 4 - 0.015, y + (i * h) / 4 + 0.015, 0.08, 0.085, dark);
}
const lighter = (rgb: number) => { const c = (k: number) => Math.min(238, Math.round(((rgb >> k) & 255) * 0.72 + 70)) << k; return c(16) | c(8) | c(0); };
const shade = (r: number) => [0x7c7a77, 0x646362, 0x8f8c87, 0x6e6b66, 0xa09d97][Math.floor(r * 5)];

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
export function tight(r: number[], area: number): Pitch | null {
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
function pitch(p: Pitch, y: number, rise: number, b: House, roof: Surf, wall: Surf, over = 0.4) {
  const L = p.l + over, slope = rise / p.w, W = p.w + over, low = y - over * slope;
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
function chimney(p: Pitch, y: number, rise: number, b: House, wall: Surf, trim: Trim, flues?: number[]) {
  const a = p.l * (b.seed < 0.5 ? 0.55 : -0.5), c = p.w * 0.25, w = 0.38, d = 0.3, h = y + rise + 0.75, at = (i: number, j: number): [number, number] => [p.x + p.ux * (a + i) - p.uz * (c + j), p.z + p.uz * (a + i) + p.ux * (c + j)], q = [at(-w, -d), at(w, -d), at(w, d), at(-w, d)];
  q.forEach(([bx, bz], i) => {
    const [ax, az] = q[(i + 3) % 4], l = Math.hypot(bx - ax, bz - az), nx = (bz - az) / l, nz = -(bx - ax) / l;
    const v = [wall.vert(bx, y, bz, nx, 0, nz, 1, 0, 0x8d4a38, BLANK), wall.vert(ax, y, az, nx, 0, nz, 0, 0, 0x8d4a38, BLANK), wall.vert(ax, h, az, nx, 0, nz, 0, 1, 0x8d4a38, BLANK), wall.vert(bx, h, bz, nx, 0, nz, 1, 1, 0x8d4a38, BLANK)];
    for (let m = 0; m < 4; m++) wall.more(l, h - y, b.seed, 1);
    wall.quad(v[0], v[1], v[2], v[3]);
  });
  if (flues && b.seed < 0.55) flues.push(at(0, 0)[0], h + 0.12, at(0, 0)[1]);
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
