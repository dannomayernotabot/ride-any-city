import earcut from 'earcut';
import { hash, clamp } from '../shared/geo';
import type { Region } from '../shared/region';
import { FLOWER_ROWS, RISE, SHOP_HEAD, SHOP_HEIGHT } from '../shared/types';
import { DRIVE, GRAVEL, Ground, HOUSE, Mask, ROAD, SHINGLE, Surf, WATER, YARD } from './geom';
import type { Front } from './book';
import { box, civic, neighbours, type Raw, type Use } from './facts';
import { areaOf, inPolygon, inRing } from './rings';
import { bulb, columns, dome, door as portal, type Grand, grandOf, nave, pagoda, type Plan, point, type Site, steeple, stoneOf, sweep, timber } from './grand';
import { crest, crestOf } from './crest';
import { grade, stepWing } from './hillside';
import { attic, hipped, wings } from './roofs';
import { flight, type Spot, stepGround, Trim } from './trim';
import { EXT, Pieces, type Way } from './ways';

/** Kinds of front, drawn by the shader in scene/materials.ts. */
export const HOME = 0, BRICK = 1, PLASTER = 2, GLASS = 3, BANDS = 4, SHED = 5, HALL = 6, BLANK = 7, DECKS = 8, PIERS = 9, LOFT = 10, MODERN = 11;
/** Small houses with shingles, brick or plaster instead of boards. */
const SHINGLED = 12, BRICKED = 13, PLASTERED = 14;

export interface House {
  rings: number[][]; h: number; min: number; area: number; seed: number;
  style: number; rgb: number; roof: number; shop: boolean; ghost: boolean; ref: number;
  street?: string; book?: Front; lodge?: boolean; villa?: boolean; civic?: Raw['civic']; lot?: [number, number]; storage?: boolean;
  datum?: number; stepped?: boolean; measured?: number;
  deck?: Raw['deck'];
  profile?: Raw['profile'];
  podium?: number[];
  shops?: { x: number; z: number; listed?: boolean }[]; fronts?: Wall[]; lettered?: boolean;
  /** A church, a palace and so on. whole: the map has no parts for it, only the outline. */
  grand?: Grand; whole?: boolean;
  use: Use; /** What the shader draws on its walls: a style, and in sixteenths of it the details that differ from country to country (see skinOf). */ skin: number;
  /** A roof or walkway with open ground below. */ cover: boolean; /** The upper floor is a steep roof. */ attic: boolean; /** Its front may rise above the roof in steps or a curve, if it is narrow (see crest.ts). */ crest: boolean; /** Its roof as the map has it, or nothing. */ shape: string;
  /** What closes the top of a part that nothing else stands on. */ cap?: Cap;
  /** From the wall to the foot of the steps. mid is the offset of the opening from the porch centre. */ front?: { x: number; z: number; nx: number; nz: number; wide: number; out: number; mid: number; path?: Path };
}
/** One level shop. Distances run along the wall, clear is the first sill above it. */
export interface Unit { at: number; mid: number; wide: number; floor: number; h: number; high: number; clear: number; board: number; door: number; cloth?: boolean; used?: boolean; wares?: number }
export interface Wall { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; len: number; y: number; h: number; street: boolean; ref: number; fh: number; bays: number; /** A gap where a full shop would not fit. */ units?: (Unit | null)[] }

export const shopAt = (w: Wall, t: number) => w.units?.[Math.floor(t * w.bays / w.len / 3)];

/** Leave room above the recessed door frame and below the upstairs sill. */
export function signBand(u: Unit) {
  const head = u.floor + Math.max(u.h * 0.7, SHOP_HEAD);
  const top = Math.min(u.floor + u.h * 0.94, u.clear - 0.06), h = Math.min(u.h * 0.21, top - Math.max(head + 0.12, u.high + 2.2));
  return { y: top - h / 2, h };
}

const HEADROOM = 2.45;
/** Leave room under the lowest bracket, including at the outer corners. */
function clears(g: Ground, q: Spot, wide: number, out: number, y: number, clearance = HEADROOM) {
  return clearsWalk({ ax: q.x, az: q.z, nx: q.nx, nz: q.nz }, 0, wide, out, y, g, clearance, .6);
}

/** Check the entire footprint, including the uphill corners of the projecting rim. */
export function clearsWalk(w: Pick<Wall, 'ax' | 'az' | 'nx' | 'nz'>, mid: number, width: number, out: number, bottom: number, g: Ground, clearance = 2.2, step = 1) {
  const n = Math.ceil(width / step), m = Math.ceil(out);
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const t = mid + (i / n - 0.5) * width, d = j / m * out;
    if (bottom < g.height(w.ax - w.nz * t + w.nx * d, w.az + w.nx * t + w.nz * d) + RISE.walk + clearance) return false;
  }
  return true;
}

/** Parallel sheds share a service aisle. A single long rectangle, or even
 * a pair, can just as easily be a terrace of houses. */
export function storageRows(raw: Raw[], hard: (x: number, z: number) => boolean) {
  const rows: { o: Raw; p: Plan; beside: number[] }[] = [];
  for (const o of raw) {
    if (o.use || o.hidden || o.lo || o.book || (o.shape && o.shape !== 'flat' && o.shape !== 'gabled') || o.floors > 1 || o.hi > 5.8 || o.measured || o.profile || o.deck ||
        o.rings.length !== 1 || o.rings[0].length > 16 || Math.max(o.x1 - o.x0, o.z1 - o.z0) < 23 ||
        !hard((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2)) continue;
    const r = o.rings[0], p = tight(r, Math.abs(areaOf(r)));
    if (!p || p.fill < .93 || p.w < 2.2 || p.w > 5.6 || p.l < Math.max(14, 4.8 * p.w) || p.l > 60) continue;
    const beside: number[] = [];
    for (let i = 0; i < rows.length; i++) {
      const q = rows[i].p, dx = q.x - p.x, dz = q.z - p.z;
      const gap = Math.abs(dx * p.uz - dz * p.ux) - p.w - q.w;
      if (gap < 3 || gap > 11 || Math.abs(p.ux * q.uz - p.uz * q.ux) > .06 ||
          Math.abs(dx * p.ux + dz * p.uz) + Math.abs(p.l - q.l) > .5 * Math.min(p.l, q.l) ||
          !hard((p.x + q.x) / 2, (p.z + q.z) / 2)) continue;
      beside.push(i); rows[i].beside.push(rows.length);
    }
    rows.push({ o, p, beside });
  }
  for (const { o, beside } of rows) if (beside.length >= 2 || beside.some(i => rows[i].beside.length >= 2)) { o.storage = true; o.use = 'works'; }
}

export function readHouses(raw: Raw[], size: number, region: Region, seed: number, keepOut: (x: number, z: number, rings: number[][]) => boolean, near: boolean, sights: Sight[] = [], tops: (x: number, z: number) => number = () => 0, ways: Way[] = [], historic?: number[][]): House[] {
  // Chance goes by the place on the map, not by metres: those differ a little with the spot where the ride began, and a house must look the same from everywhere.
  const grid = 8192 / size;
  const out: House[] = [], edge = (62 / EXT) * size, { likely, usual, small } = neighbours(raw, tops);
  // A station can be just building=yes. Trust the point inside the building,
  // never the closest house to a school yard or the name of a business.
  for (const p of sights) {
    const kind = civic(p.sub) ?? civic(p.cls);
    if (!kind || kind === 'hall') continue;
    const host = raw.find(o => !o.lo && o.use !== 'cover' && o.use !== 'bridge' && o.use !== 'parking' && o.use !== 'small' &&
      p.x > o.x0 && p.x < o.x1 && p.z > o.z0 && p.z < o.z1 && inPolygon(o.rings, p.x, p.z));
    if (!host) continue;
    host.civic ??= kind;
    if (host.hidden && host.group) for (const o of raw) if (o.group === host.group) o.civic ??= kind;
  }
  // Houses of prayer that the building data knows and the street map does not.
  const known = [...sights, ...raw.filter((o) => o.faith && !o.lo).map((o) => ({ x: (o.x0 + o.x1) / 2, z: (o.z0 + o.z1) / 2, cls: 'place_of_worship', sub: o.faith }))];
  // An unmeasured wall must reach the walkway at the height we give it below.
  const height = (o: Raw, area: number, s: number, steep = false, cover = false) => {
    if (o.hi) return o.hi;
    if (o.measured) return o.measured;
    if (o.storage) return 3.45;
    if (o.floors) return o.floors * (o.use === 'office' ? 3.6 : 3.15) + (steep && o.floors > 2 ? 2.8 : 0.6);
    if (o.lo || cover || o.use === 'small') return o.lo ? o.lo + 3 : cover ? 3.6 : 2.8 + s * 0.6;
    if (o.civic === 'school') return area < 550 || s < .32 ? 4.5 : 8.2;
    return (o.use === 'house' && area < 260 ? 0 : likely(o, area, s)) || guess(area, s);
  };
  if (ways.length) skywalks(raw, ways, size, edge, o => {
    const area = Math.abs(areaOf(o.rings[0])), mx = (o.x0 + o.x1) / 2, mz = (o.z0 + o.z1) / 2;
    return area < 6 ? 0 : height(o, area, hash(seed, Math.round(mx * grid), Math.round(mz * grid)));
  });
  settle(raw);
  const kinds = near ? name(raw, known, region) : new Map<Raw, { kind: Grand; whole: boolean }>();
  for (const o of raw) {
      const { rings, x0, x1, z0, z1, given, lo: min } = o;
      if (o.hidden) continue;
      // A house on the edge is in both tiles; the one that holds its middle draws it. Large ones are cut off instead, and both draw their part.
      const torn = x0 <= -edge || z0 <= -edge || x1 >= size + edge || z1 >= size + edge, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if (keepOut(mx, mz, rings)) continue;
      if (o.civic && o.use !== 'cover' && o.use !== 'bridge') o.use = 'public';
      const page = o.book, book = page?.front;
      const grand = book?.top || book?.windows ? undefined : kinds.get(o), cover = o.use === 'cover' && !grand, plain = !grand && !min && !cover;
      const signs = near && plain && page?.signs.length && !['parking', 'stand', 'small', 'house', 'public'].includes(o.use) ? page.signs : undefined;
      if (!torn && (mx < 0 || mz < 0 || mx >= size || mz >= size)) {
        if (signs) for (const p of signs) if (inRing(rings[0], p.x, p.z)) p.across = true;
        continue;
      }
      const use = torn ? rings.map((o) => trim(o, size)).filter((o) => o.length > 5) : rings;
      if (!use.length) continue;
      const area = Math.abs(areaOf(use[0])), at = Math.round(mx * grid), up = Math.round(mz * grid), s = hash(seed, at, up), r2 = hash(seed + 9, at, up);
      if (area < 6) continue;
      // A steep attic: where the map has one, or where most town houses have one.
      const steep = plain && !o.civic && !o.storage && area > 70 && area < 3000 && (['mansard', 'gambrel'].includes(o.shape) || (!['flat', 'gabled', 'hipped', 'skillion', 'dome', 'pyramidal'].includes(o.shape) && !['works', 'parking', 'small'].includes(o.use) && (s * 53.1) % 1 < region.attic));
      let h = height(o, area, s, steep, cover);
      // A survey matched to this part used its own storey count. The parent
      // count can belong to a different wing, even when this is the only part.
      let floors = book?.floors;
      if ((o.measured || o.profile) && o.floors && plain && (!floors || page?.outline.hidden)) floors = o.floors;
      else if (floors) {
        const high = page!.high, own = o.hi || o.floors * 3.3;
        if (own && own < high) floors = Math.max(1, Math.round(floors * own / high));
        if ((!o.hi && !o.measured) || (h < floors * 2.5 && !min)) h = floors * (o.use === 'house' ? 3.05 : 3.5) + 0.6;
      }
      // A whole building can stand above the street. Never lower a wing to a parent's roof.
      if (book?.height && page?.outline === o && !grand && !cover && book.height > min) h = book.height;
      if (h - min < 1) h = min + (cover ? 0.4 : 2.5);
      if (!near && (o.profile?.h ?? h) < 14 && area < 1500) continue;
      const about = quarterOf(usual(o), small(o), region);
      let style = cover ? BLANK : styleOf(o, h, area, s, region, about);
      // Between tall houses a small one is a shop or a pavilion, not a cottage.
      if (style === HOME && o.use !== 'house' && usual(o) > 13) style = area < 60 ? PLASTER : (s * 7.13) % 1 < region.brick * 0.6 ? BRICK : (s * 11.3) % 1 < 0.5 ? BANDS : PLASTER;
      // Colours by which the street map means glass and brick.
      if (style !== HOME && style !== SHED) style = given === '#5a81a0' ? (h > 20 ? GLASS : BANDS) : given === '#bd8161' && h < 90 ? BRICK : style;
      style = o.use === 'bridge' ? GLASS : grand ? (grand.kind === 'temple' ? BLANK : HALL) : local(style, h, s, region);
      // Keep civic halls out of the cottage and curtain-wall lotteries.
      // A surveyed front or a place of worship still has its own treatment.
      const school = o.civic === 'school' && !grand && !cover && o.use !== 'bridge';
      if (o.civic && !grand && !cover && o.use !== 'bridge')
        style = o.mat === 'brick' || given === '#bd8161' || (!o.mat && r2 < region.brick) ? BRICK : PLASTER;
      const raised = min ? book?.raised : undefined;
      let knownSkin = raised?.wall ? frontOf(raised.wall) : book && frontOf(book.wall, book.windows);
      // Before curtain walls, even the tallest offices had individual windows.
      // A recorded front (including a later refacing) still wins.
      if (knownSkin === undefined && book?.year && book.year < 1945 && h > 14 && !cover && !grand && o.use !== 'bridge' && style !== DECKS)
        knownSkin = o.mat === 'brick' || given === '#bd8161' || style === BRICK ? BRICK : coat(PLASTER, STONE);
      // Newer ski lodges often face the runs. If the use is missing, look for
      // stepped wings away from old shop rows. Keep surveyed fronts and roofs.
      const finish = book?.wall || o.mat, tall = o.profile?.h ?? h;
      const lodge = region.alpine && plain && !o.civic && !o.deck && !o.podium && tall >= 5 && tall < 40 &&
        (o.hotel || o.use === 'flats' || ((!o.use || (o.use === 'house' && area > 760)) && area > 450 && area < 5500 && rings[0].length >= 20 && !about.aged)) &&
        (!book?.year || book.year >= 1965) && !book?.windows && !page?.signs.length && book?.top !== 'parapet' && book?.top !== 'cornice' &&
        (!finish || /^(wood|timber|stucco|plaster)$/.test(finish)) && (!!book?.wall || (given !== '#bd8161' && given !== '#5a81a0'));
      if (lodge) {
        const boards = finish ? finish === 'wood' || finish === 'timber' : s < .61;
        // The surveyed eaves of small wings depend on the house roof fitter.
        if (o.profile?.rise && style === HOME) knownSkin = boards ? HOME : PLASTERED;
        else if (!o.profile?.rise) knownSkin = coat(PLASTER, (boards ? BOARDS : 0) + BARE);
      }
      // Districts fill gaps in dates, materials and heights. Keep surveyed roofs and modern infill.
      const villa = historic && plain && style === HOME && (o.use === 'house' || !o.use) && area >= 145 && area < 760 &&
        h >= 4.8 && h < 13 && !o.profile && !o.deck && !o.podium && !book?.windows && !book?.top && !book?.ground &&
        (!book?.year || book.year < 1945) && historic.some(r => inRing(r, mx, mz));
      if (villa && !o.mat && !book?.wall && (s * 71) % 1 < .73) knownSkin = BRICKED;
      // The wide, divided lights of the brick lofts also suit classrooms.
      if (o.civic && knownSkin !== undefined && knownSkin >= SHINGLED) knownSkin = undefined;
      if (school) knownSkin ??= style === BRICK ? coat(LOFT, CLASSROOM) : coat(PLASTER, SMOOTH + BARE);
      const skin = knownSkin ?? skinOf(style, o.use, o.mat, h, area, s, region, about);
      if (knownSkin !== undefined) style = skin >= SHINGLED ? HOME : Math.floor(skin);
      const own = MATERIALS.has(given) ? -1 : (colour(given) ?? -1);
      const house: House = {
        rings: use, street: o.street, h, min: cover ? Math.max(min, h - 0.45) : min, area, seed: s, style, shop: false, ghost: false, ref: 0,
        rgb: own > 0x181818 && grand?.kind !== 'temple' ? calm(own) : grand ? stoneOf(grand.kind, r2, region) : colourOf(skin, r2, region), use: o.use, skin, cover: cover || o.use === 'bridge', attic: steep && h > 8.4 && h < 34 && (style === BRICK || style === PLASTER), crest: plain && about.aged && (style === BRICK || style === PLASTER) && h > 7 && h < 21 && area < 420 && !['office', 'public', 'works'].includes(o.use) && (s * 103) % 1 < region.crest, shape: o.shape, grand: grand?.kind, whole: grand?.whole, cap: grand && !grand.whole ? capOf(o, raw, grand.kind) : undefined,
        roof: colour(o.tile) ?? region.roofs[Math.floor(r2 * 97) % region.roofs.length],
      };
      if (o.storage && plain) {
        house.storage = true;
        house.style = house.skin = BLANK;
        house.shape = 'flat';
        house.rgb = 0xb9b4a7;
      }
      if (o.civic && o.civic !== 'hall' && (!grand || grand.kind === 'civic') && o.use === 'public') house.civic = o.civic;
      if (school) {
        floors ??= o.floors || undefined;
        // Prefer a door facing the nearest row of parking to one on a back street.
        let best = Math.sqrt(area) + 40;
        if (near && !min) for (const { p, service } of ways) if (service === 'parking_aisle') for (let i = 2; i < p.length; i += 2) {
          const x = (p[i - 2] + p[i]) * size / (2 * EXT), z = (p[i - 1] + p[i + 1]) * size / (2 * EXT), d = Math.hypot(x - mx, z - mz);
          if (d < best) { best = d; house.lot = [x, z]; }
        }
      }
      if (villa && style === HOME) {
        house.villa = true;
        house.shape ||= s * 43 % 1 < .22 ? 'hipped' : 'gabled';
        if (!o.hi && !o.measured && !o.floors && !floors && !book?.height) house.h = 8.4 + r2 * 1.45;
      }
      if (lodge && !o.profile?.rise) { house.lodge = true; house.crest = false; house.attic = o.shape === 'mansard' || o.shape === 'gambrel'; }
      if (o.measured && plain) house.measured = o.measured;
      if (o.profile && plain) house.profile = o.profile;
      if (o.podium) house.podium = o.podium;
      if (plain && o.deck) house.deck = o.deck;
      if (book || floors) house.book = floors === book?.floors ? book : { ...book, floors };
      if (book) {
        const paint = raised?.color ?? book.color;
        if (paint) house.rgb = colour(paint)!;
        if (book.top) {
          house.crest = false;
          house.attic = book.top === 'mansard' && h - min > 5;
          house.shape = book.top === 'gable' ? 'gabled' : house.attic ? 'mansard' : 'flat';
        }
      }
      if (near && page?.signs.length && !min) {
        house.fronts = [];
        house.lettered = page.signs.some(({ sign }) => ['band', 'letters', 'awning', 'marquee'].includes(sign.shape));
        if (signs) for (const p of signs) if (p.sign.shape !== 'roof' && p.sign.shape !== 'pole' && inRing(use[0], p.x, p.z)) {
          house.shop = true; (house.shops ??= []).push({ x: p.x, z: p.z, listed: true });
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
  if (b.villa) { b.villa = false; if (flat) b.shape = 'flat'; }
  if (!flat && !b.shape && b.seed < region.gable) b.shape = 'gabled';
  b.h = Math.max(b.h, flat ? 4.2 : 5.4);
}
export interface Sight { x: number; z: number; cls: string; sub: string; /** Everything low this close belongs to it. */ all?: number }
const holds = (o: Raw, x: number, z: number) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && inRing(o.rings[0], x, z);

/** A street must cut both long sides, with both ends of the building beyond the kerbs.
 * At a junction the map may split that street right under the span. */
function through(r: number[], ways: Way[], near: number[], k: number) {
  const cuts = new Map<string, boolean>();
  for (let n = 0; n < near.length; n += 2) {
    const w = ways[near[n]], p = w.p, i = near[n + 1];
    const x = p[i] * k, z = p[i + 1] * k, dx = p[i + 2] * k - x, dz = p[i + 3] * k - z;
    const side = (j: number) => (r[j] - x) * dz - (r[j + 1] - z) * dx, a = side(0), b = side(2), c = side(4), d = side(6);
    if (a * b <= 0 || c * d <= 0 || a * c >= 0 || Math.min(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d)) < w.half * Math.hypot(dx, dz)) continue;
    // Fractions along the road where it cuts each side. If only one cut is on this
    // segment, the next must start at its inside end and cross the opposite side.
    const cut = (j: number, h: number, cross: number) => ((r[j] - x) * (r[h + 1] - z) - (r[j + 1] - z) * (r[h] - x)) / cross;
    const t = cut(0, 6, a - d), s = cut(2, 4, b - c), left = t >= 0 && t <= 1, right = s >= 0 && s <= 1;
    if (left && right) return true;
    if (!left && !right) continue;
    const j = (left ? s : t) < 0 ? i : i + 2, key = [p[j], p[j + 1], w.rank].join('/');
    if (cuts.has(key) && cuts.get(key) !== left) return true;
    cuts.set(key, left);
  }
  return false;
}

// A path meeting the middle of an end face can split that straight edge in two.
function corners(r: number[]) {
  if (r.length <= 8) return r;
  const q: number[] = [];
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const k = (i + 2) % r.length, dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], u = r[k] - r[i], v = r[k + 1] - r[i + 1];
    if (Math.abs(dx * v - dz * u) > 1e-7 || dx * u + dz * v <= 0) q.push(r[i], r[i + 1]);
    if (q.length > 8) return r;
  }
  return q;
}

/** Both maps can lose the bridge class. Require a narrow strip joining two different
 * buildings across an open street. The short faces can be cut at quite different angles. */
function skywalks(raw: Raw[], ways: Way[], size: number, edge: number, height: (o: Raw) => number) {
  const k = size / EXT;
  let streets: Pieces | undefined;
  const roads = ways.filter(w => w.rank >= 2 && w.rank <= 5 && !w.layer && !w.bridge && !w.tunnel && !w.ramp);
  for (const b of raw) {
    if (!b.span || b.hidden || b.book || b.rings.length !== 1 || (b.lo && b.lo < 2.4)) continue;
    // A clipped outline has no reliable ends.
    if (b.x0 <= .5 - edge || b.z0 <= .5 - edge || b.x1 >= size + edge - .5 || b.z1 >= size + edge - .5) continue;
    const q = corners(b.rings[0]);
    if (q.length !== 8) continue;
    const len = (i: number) => Math.hypot(q[i] - q[(i + 2) % 8], q[i + 1] - q[(i + 3) % 8]);
    const first = len(0) < len(2) ? 0 : 2, width = Math.max(len(first), len(first + 4));
    if (width > 8 || Math.min(len(first), len(first + 4)) < 2) continue;
    const a = len(2 - first), c = len(6 - first);
    if (Math.min(a, c) < width * 2 || Math.max(a, c) > 50) continue;
    // The same clearance as a footbridge over a street in levels.ts.
    const r = q.slice(first).concat(q.slice(0, first)), turn = Math.sign(areaOf(r)), base = b.lo || 5;
    streets ??= new Pieces(roads, 26 / k);
    if (!through(r, roads, streets.at((b.x0 + b.x1) / (2 * k), (b.z0 + b.z1) / (2 * k)), k)) continue;
    // Let the ends into the facing walls by about one map pixel. Rounding the two
    // outlines separately can otherwise leave daylight between the glass and the wall.
    const end = (i: number) => {
      const dx = r[i + 2] - r[i], dz = r[i + 3] - r[i + 1], out = turn * .5 / Math.hypot(dx, dz);
      const x = r[i] + dz * out, z = r[i + 1] - dx * out;
      const meets = (o: Raw, t: number) => holds(o, x + dx * t, z + dz * t) && !o.rings.some((h, j) => j && inRing(h, x + dx * t, z + dz * t));
      const host = raw.find(o => o !== b && !o.lo && o.use !== 'cover' && o.use !== 'small'
        && meets(o, .1) && meets(o, .5) && meets(o, .9) && !holds(o, r[i] + dx / 2 - dz * out, r[i + 1] + dz / 2 + dx * out)
        && height(o) > base + 1);
      r[i] = x; r[i + 1] = z; r[i + 2] = x + dx; r[i + 3] = z + dz;
      return host;
    };
    const one = end(0), two = end(4);
    if (!one || !two || one === two) continue;
    // A single taller tower set back from the street can hide the entire lower building,
    // including the wall the span meets. Keep that measured base when the tower misses it.
    const restore = [one, two].filter(o => o.hidden);
    if (!restore.every(o => {
      if (!o.hi) return false;
      // Without a shared id or a floor count, require every corner of the
      // taller part to be a vertex of the lower outline in the same map.
      const outline = o.rings[0];
      const inset = (p: Raw) => !p.hidden && p.hi > o.hi && p.x0 >= o.x0 && p.x1 <= o.x1 && p.z0 >= o.z0 && p.z1 <= o.z1 &&
        p.rings[0].every((x, i, ring) => i % 2 || outline.some((u, j) => !(j % 2) && u === x && outline[j + 1] === ring[i + 1]));
      const parts = o.group ? raw.filter(p => p !== o && p.group === o.group) : raw.filter(inset);
      if (parts.length !== 1) return false;
      const [top] = parts;
      if (o.group && !o.floors && !inset(top)) return false;
      return top.hi > o.hi && !r.some((x, i) => !(i % 2) && holds(top, x, r[i + 1]));
    })) continue;
    for (const o of restore) o.hidden = false;
    b.use = 'bridge'; b.span = false; b.rings = [r]; Object.assign(b, box(r));
    // A roof reading alone gives no floor count.
    if (!b.lo || !b.hi) b.hi = base + FLOOR[GLASS];
    b.lo = base;
  }
}

/** The map often leaves out the lower floors of a tower. Parts that would hang in the air are brought down to the ground. */
export function settle(raw: Raw[]) {
  for (const b of raw) {
    if (b.lo <= 2.4 || b.hidden || b.use === 'bridge') continue;
    const r = b.rings[0], n = r.length / 2, cx = r.reduce((a, v, i) => a + (i % 2 ? 0 : v), 0) / n, cz = r.reduce((a, v, i) => a + (i % 2 ? v : 0), 0) / n;
    const below = raw.filter(o => o !== b && o.lo < b.lo - .5 && (o.hi >= b.lo - 1.5 || o.measured) && o.x1 > b.x0 && o.x0 < b.x1 && o.z1 > b.z0 && o.z0 < b.z1);
    // A mapped start floor can follow a measured deck of the same building.
    // Keep explicit clearances and open spans. Count only points over solid roof.
    const decks = b.first && b.group && !b.span && b.use !== 'cover' ?
      below.filter(o => o.measured && o.measured <= b.lo && !o.lo && !o.hidden && o.group === b.group && o.floors === b.first).map(o => ({ o, hits: 0 })) : [];
    let held = 0, outline = 0;
    for (let i = 0; i < r.length; i += 2) {
      const x = r[i] + (cx - r[i]) * 0.1, z = r[i + 1] + (cz - r[i + 1]) * 0.1, on = below.filter((o) => o.hi >= b.lo - 1.5 && holds(o, x, z));
      if (on.some((o) => !o.hidden)) held++; else if (on.length) outline++;
      for (const d of decks) if (holds(d.o, x, z) && !d.o.rings.some((hole, j) => j && inRing(hole, x, z))) d.hits++;
    }
    const deck = decks.find(d => d.hits > n / 2)?.o;
    if (deck?.measured) {
      b.lo = deck.measured;
      b.podium = deck.podium = deck.rings[0];
      continue;
    }
    // Without anything below, a low long part is a bridge between two houses; a tall one is a tower.
    const height = b.book?.outline === b && b.book.front?.height || b.hi;
    if (held < n * 0.3 && (outline > n * 0.5 || (height - b.lo > 20 && Math.abs(areaOf(r)) > 300))) b.lo = 0;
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
  /** Tiles that look like brick, on the MODERN fronts of East Asia, which are SLIM too. */ BROWN = 2,
  /** Broad classroom windows in brick walls. */ CLASSROOM = 4,
  /** Centre the upper windows over their boxes, even on the top floor. */ SILLS = 4;
const coat = (style: number, look: number) => style + look / 16;
/** The shader pairs a window pattern with its masonry. Use the closest finish in the recorded colour. */
function frontOf(wall?: Front['wall'], windows?: Front['windows']) {
  if (windows === 'none') return BLANK;
  if (windows === 'arched') return HALL;
  if (windows === 'curtain') return GLASS;
  if (windows === 'ribbon') return BANDS;
  if (windows === 'piers') return PIERS;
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
const TIMBER = [0x905d40, 0x81513a, 0x705042, 0x9c7453, 0x63564e], STUCCO = [0xe5d4b8, 0xc09e79, 0xd4b798, 0xb09980];
const GLASSES = [0x7d98aa, 0x6a8595, 0x8aa3ab, 0x5b7282, 0x9aabb4, 0x6f8c93, 0xa6b0b4, 0x4c5357, 0x86a099], LIMES = [0xcfc3a8, 0xbfb397, 0xd8cdb6, 0xb3a88f, 0xc7b899], POURED = [0xb4b0a6, 0xa5a198, 0xc2beb2], BLOCKS = [0xb06a48, 0xa8603f, 0xb87752, 0x9c5a40];
function colourOf(skin: number, r: number, region: Region): number {
  const style = Math.floor(skin), look = Math.round((skin - style) * 16), brick = style === BRICK || style === BRICKED || style === LOFT || (style === MODERN && look >= BROWN), stone = style === PLASTER && look >> 2 === 2;
  if (style === PLASTER && (look === BARE || look === BOARDS + BARE)) {
    const shades = look === BARE ? STUCCO : TIMBER;
    return shades[Math.floor(r * shades.length)];
  }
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

// Wait for the actual foundation and for shops and materials to be chosen.
// On a steep street it can be several metres below the survey's street level.
function fitDeck(b: House, ref: number, high: number) {
  const d = b.deck!, h = d.h + d.base - ref;
  if (Math.abs(ref - d.base) > 4 || h < 3 || h + ref < high + 2.4 || Math.abs(b.h - h) <= (d.recorded ? 3 : .5)) return;
  const step = FLOOR[b.style];
  let levels = d.floors || Math.max(1, Math.round(h / step)), fh = h / levels, rise = h;
  if (b.shop) {
    // Fit whole rows above the shop. Rounding up must not lift a
    // measured roof. The shop below keeps its own minimum window height.
    const old = ref + b.h - ref;
    fh = old / Math.max(1, Math.round(old / step));
    levels = d.floors || Math.max(1, Math.round(h / fh));
    const room = high - ref + clamp(fh, 3.2, SHOP_HEIGHT) + .25;
    rise = levels === 1 ? Math.max(room, h) : levels * fh;
    if (Math.min(b.h, rise) < room || Math.abs(rise - h) > 2 || (b.use === 'small' && rise <= 6)) return;
    if (Math.abs(rise - h) >= Math.abs(b.h - h) || (levels === 1 && rise > 5)) return;
    if (rise > h) {
      levels = Math.min(levels, Math.floor(h / 2.5));
      rise = h; fh = h / levels;
    }
  }
  if (fh < 2.5 || fh > 5) return;
  b.h = rise;
  return { levels, fh };
}
const BAY = [3.1, 2.35, 2.9, 1.6, 6, 6, 4.2, 3, 8, 2.2, 4.6, 3.3];

type Walk = (x: number, z: number) => number;
type Road = (x: number, z: number) => boolean;
type ReservedFront = (x: number, z: number, half: number) => boolean;
type Paved = (x: number, z: number) => boolean | 'grass';
/** Use the address where the map gives it. A service lane or a walk beside
 * the house can be much closer than the street at the end of the lawn. */
export function houseStreets(named: { name: string; p: number[] }[], lines: { rank: number; p: number[] }[]) {
  const roads = [...named, ...lines.filter(l => l.rank >= 2 && l.rank <= 5)], pieces = new Pieces(roads, 52, 48);
  return (b: Pick<House, 'rings' | 'street'>) => {
    const { x0, x1, z0, z1 } = box(b.rings[0]), x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    const street = b.street?.trim().toLowerCase();
    // Only search the next row of cells for houses set far back from the road.
    return closest(pieces.at(x, z), 52) ?? closest(pieces.along(x, z, x, z), 104);

    function closest(near: number[], reach: number) {
      let best = Infinity, facing;
      for (let i = 0; i < near.length; i += 2) {
        const j = near[i], p = roads[j].p, k = near[i + 1], u = p[k + 2] - p[k], v = p[k + 3] - p[k + 1];
        const t = clamp(((x - p[k]) * u + (z - p[k + 1]) * v) / (u * u + v * v || 1), 0, 1);
        const dx = p[k] + u * t - x, dz = p[k + 1] + v * t - z, d = Math.sqrt(dx * dx + dz * dz);
        if (d < 1 || d > reach) continue;
        const cost = d + (j >= named.length ? reach : street && named[j].name.toLowerCase() === street ? -reach : 0);
        if (cost < best) { best = cost; facing = { x: dx / d, z: dz / d, d }; }
      }
      // Measure from the foremost wall so a deep house doesn't get steps on the sidewalk.
      if (facing) {
        const p = b.rings[0], { d } = facing;
        for (let i = 0; i < p.length; i += 2) facing.d = Math.min(facing.d, d - (p[i] - x) * facing.x - (p[i + 1] - z) * facing.z);
      }
      return facing;
    }
  };
}

export function buildHouses(list: House[], g: Ground, mask: Mask, wall: Surf, roof: Surf, region: Region, near: boolean, onRoad: Road = () => false, bits: number[] = [], flues?: number[], fits?: number[], walk: Walk = (x, z) => g.height(x, z) + RISE.walk, pavement: Paved = onRoad, towards?: ReturnType<typeof houseStreets>, reservedFront?: ReservedFront) {
  const faces: number[] = [], corners: number[] = [], entrances: number[][] = [];
  const drives: number[][] = [], aprons: number[][] = [];
  const solid: number[] = [], walls: Wall[] = [], size = g.size, trim = new Trim(roof, bits, walk);
  for (let index = 0; index < list.length; index++) {
    const b = list[index];
    const foot = b.podium ?? b.rings[0];
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < foot.length; i += 2) { const y = corners[i] = g.height(foot[i], foot[i + 1]); low = Math.min(low, y); high = Math.max(high, y); }
    const corner = high;
    let bottom = low;
    const lived = !b.min && !b.cover && !b.podium && !b.ghost && b.use !== 'small' && b.use !== 'stand' && b.use !== 'parking';
    const fixed = b.profile || b.deck || b.measured || b.book?.height;
    if (lived) for (const r of b.rings) {
      const span = grade(r, g, r !== foot);
      bottom = Math.min(bottom, span.low);
      high = Math.max(high, span.high);
    }
    if (!fixed && bottom < low - 3) low = bottom;
    if (lived && high - low > 4.8 && high - low > b.h - 1 && b.area > 420 && !b.stepped && !fixed && !b.book && !b.grand && !b.shop && !b.attic && !b.crest && b.rings.length === 1) {
      const wing = stepWing(b, g);
      if (wing) { list.push(wing); index--; continue; }
    }
    // Brick row houses stand on a high ground floor with steps up to the door.
    // A street survey must leave that step where it was. A relative
    // profile already accounts for the step in its measured footing.
    const height = b.profile && b.profile.base === undefined ? b.profile.h : b.h;
    const row = near && !b.civic && b.style === BRICK && !b.shop && !b.ghost && !b.min && b.area < 420 && height > 7 && height < 24 && (b.seed * 31) % 1 < region.stoops;
    const home = near && b.style === HOME && !b.min && !b.shop && !b.ghost && !b.cover && !b.grand && b.use !== 'small';
    const face = home ? towards?.(b) : undefined;
    // A few steps up under the porch, where the lawn is deep and level.
    const raised = face && face.d > 12 && corner - low < .4 && !b.profile && !b.deck && !region.snow && (b.villa || (!b.book && region.porch >= .5 && b.seed * 31 % 1 < region.stoops));
    const ref = (b.ref = b.use === 'bridge' ? high : (b.datum ?? low + Math.min(corner - low, 2.5) * 0.6) + (row ? 0.75 : raised ? (b.villa ? .66 : .46) : 0)), base = ref + b.min;
    // Keep the measured peak and both eaves together. Only translate a
    // street survey once, after the actual uphill corner and shops are known.
    if (b.profile) {
      const { base, h, rise } = b.profile, shift = base === undefined ? 0 : base - ref;
      const wall = h + shift - rise, floors = b.book?.floors || Math.max(1, Math.round(wall / clamp(FLOOR[b.style], 3.2, 3.8)));
      if (base !== undefined && (b.shop || Math.abs(shift) > 4 || wall + ref < high + 2.4 || wall < 2.5 * floors || wall > 4.8 * floors))
        b.profile = undefined;
      else {
        b.h = h + shift;
        b.crest = b.attic = false;
        if (!rise) b.shape = 'flat';
        else if (base !== undefined) b.shape = 'gabled';
      }
    }
    const plan = near && b.grand && ((b.whole && !b.min) || b.cap) ? gable(b, 1e3, 0) : null, church = plan && b.grand === 'church' && (b.whole ? plan.fill > 0.8 && plan.w < 13 : b.cap === 'ridge');
    const hall = plan && b.grand === 'temple' && plan.fill > 0.6 && plan.w < 30, tall = hall && b.h > 17 && b.h > plan.w * 3.4;
    // A house with corners has a main roof and one over each wing.
    const homely = near && !b.min && !b.cover && !b.attic && !b.grand && b.style === HOME && b.area > 35, tightest = homely && b.shape !== 'flat' && (b.seed < region.gable || !!b.shape) && b.area < 1100 ? tight(b.rings[0], b.area) : null;
    const set = tightest && b.rings.length === 1 ? wings(b.rings[0], b.area, tightest, b.villa ? face : undefined) : [], steep = b.villa || region.alpine ? .68 + ((b.seed * 23.7) % 1) * .28 : region.cc === 'us' || region.cc === 'ca' ? 0.42 + ((b.seed * 23.7) % 1) * 0.3 : 0.62;
    const shaped = near && b.crest ? crestOf(b.rings[0], Math.sign(areaOf(b.rings[0])) || 1, b.seed, region.steps, (x, z) => mask.at(x, z)) : null;
    const chalet = near && b.lodge && !b.shape && b.rings.length === 1 && !b.profile ? gable(b, 16, .83) : null;
    const surveyed = !b.profile && (b.book?.height || b.measured);
    let pitched = chalet || (near && b.book?.top === 'gable' ? gable(b, 1e3, 0.5) : church ? plan : shaped ? null : set.length && set[0].w < 11 ? set[0] : near && !b.min && !b.cover && b.shape !== 'flat' && !b.attic && ((b.style === HOME && b.area > 35 && (b.seed < region.gable || !!b.shape)) || (['gabled', 'hipped', 'pyramidal', 'half-hipped'].includes(b.shape) && b.h < 24)) ? gable(b, b.shape ? 14 : 9) : null);
    const hip = !!pitched && !church && !chalet && (b.shape ? b.shape !== 'gabled' : (b.seed * 17.9) % 1 < region.hip), loft = b.attic && !shaped ? Math.min(clamp(b.h * 0.2, 2.3, 3.4), surveyed ? Math.max(0, ref + b.h - high - 2.75) : Infinity) : 0;
    let rise = chalet ? Math.min(chalet.w * .48, b.h * .17, 4.2) : church ? Math.min(clamp(plan.w * 1.05, 2.5, 11), (b.h - b.min) * 0.5) : pitched ? b.profile?.rise ?? clamp(pitched.w * (hip ? steep * 0.9 : steep), 1, b.style === HOME && !region.alpine && !b.villa ? 3.7 : 5) : 0;
    if (surveyed && pitched) rise = Math.min(rise, Math.max(0, ref + b.h - high - 2.47));
    // Prefer a measured flat deck when the guessed pitch would bury the eaves.
    if (b.deck && pitched && ref + b.h - rise * .55 < high + 2.47 && b.deck.base + b.deck.h >= high + 2.4) {
      pitched = null; rise = 0;
      b.h = Math.min(b.h, b.deck.base + b.deck.h - ref);
    }
    const fitted = b.deck && !pitched && !shaped && !loft ? fitDeck(b, ref, high) : undefined;
    // A supporting deck has to meet the walls above it, even inside the parapet.
    let flat = b.podium && !b.min ? 0 : b.book?.top === 'flat' || (b.lodge && !b.profile) ? 0.02 : b.book?.top === 'parapet' ? 0.85 : b.style !== HOME && b.h > 6 ? 0.8 : 0.25;
    if (fitted || surveyed || b.deck) {
      const cap = b.deck && !fitted ? b.deck.base + b.deck.h : ref + b.h;
      flat = Math.min(flat, Math.max(0, cap - high - 2.42));
    }
    let top = chalet || (surveyed && pitched) ? ref + b.h - rise : b.profile ? ref + b.h + (pitched ? -rise : flat) : hall ? ref + (tall ? Math.min(5, b.h * 0.12) : Math.max(2.7, b.h * 0.45)) : church ? ref + (b.whole ? Math.max(4.5, b.h - rise * 0.6) : b.h - rise) : plan && (b.cap === 'dome' || b.cap === 'spire') ? ref + Math.max(b.min + 0.4, b.h - plan.w * (b.cap === 'dome' ? 1.05 : 3.4)) : ref + (pitched ? Math.max(2.6, b.h - rise * 0.55) : shaped ? Math.max(5.4, b.h - shaped.high * 0.6) : b.h - loft);
    // Keep the downhill floor and its steps. Add living space above it
    // only where the ground would swallow the last storey at the back.
    if (lived && !b.profile && !fitted && !surveyed) {
      const drop = pitched ? .02 : loft || shaped ? .3 : flat;
      const short = high + 2.45 + drop - top;
      if (short > 0) {
        const add = short + Math.min(.65, short * .4);
        const limit = b.deck ? b.deck.base + b.deck.h - (pitched ? rise : 0) : Infinity;
        const more = Math.max(0, Math.min(add, limit - top));
        top += more; b.h += more;
      }
    }
    // A tall single storey under a measured gable can otherwise get two short rows of windows.
    const typical = b.civic === 'school' ? 4.2 : b.profile ? clamp(FLOOR[b.style], 3.2, 3.8) : FLOOR[b.style];
    const levels = fitted?.levels ?? Math.min(255, b.book?.floors ? Math.max(1, b.book.floors - (loft ? 1 : 0)) : Math.max(1, Math.round((top - ref) / typical))), storey = fitted?.fh ?? (top - ref) / levels;
    const ground = b.min ? undefined : b.book?.ground ?? (b.lodge ? { wall: 'stone' as const, color: '#95816e' } : undefined);
    const baseSkin = b.lodge && ground?.wall === 'stone' ? coat(PLASTER, STONE + BARE) : ground && frontOf(ground.wall), baseRGB = ground?.color ? colour(ground.color) : undefined;
    const always = b.style === GLASS || b.style === BANDS, parts: Part[] = [];
    const spacing = b.civic === 'school' ? 3.6 : b.lodge ? 3.35 + (b.seed * 31 % 1) * .95 : BAY[b.style];
    b.rings.forEach((r, ri) => {
      const turn = Math.sign(areaOf(r)) === (ri ? -1 : 1) ? 1 : -1, first = parts.length;
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const [ax, az, bx, bz] = turn > 0 ? [r[j], r[j + 1], r[i], r[i + 1]] : [r[i], r[i + 1], r[j], r[j + 1]];
        const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        if (len < 0.15) continue;
        if ((ax < 0.01 && bx < 0.01) || (az < 0.01 && bz < 0.01) || (ax > size - 0.01 && bx > size - 0.01) || (az > size - 0.01 && bz > size - 0.01)) continue;
        const nx = dz / len, nz = -dx / len, mx = (ax + bx) / 2, mz = (az + bz) / 2;
        const ga = r === foot ? corners[turn > 0 ? j : i] : g.height(ax, az), gb = r === foot ? corners[turn > 0 ? i : j] : g.height(bx, bz);
        const join = b.stepped && i === 0;
        const hidden = join || near && (!b.grand || b.whole) && (mask.at(mx + nx * 1.7, mz + nz * 1.7) & HOUSE) !== 0 && b.h < 40;
        let street = false;
        if (near && !join) for (let d = 1.5; d < (b.villa ? 60 : 15) && !street; d += 1.5) { const m = mask.at(mx + nx * d, mz + nz * d); if (m & ROAD) street = true; else if (d > 2 && m & HOUSE) break; }
        if (!street && b.lettered && !hidden && b.shops?.some((s) => s.listed && Math.abs((s.x - ax) * nx + (s.z - az) * nz) < 5 && Math.abs((s.z - mz) * nx - (s.x - mx) * nz) < len / 2)) street = true;
        // A low shop can stand in front of the surveyed windows above it.
        const upper = street && ground && levels > 1 && b.book?.windows;
        const style = (hidden && !upper) || (!always && len < 1.7) ? BLANK : b.skin;
        parts.push({ ax, az, bx, bz, nx, nz, len, ga, gb, street, style, bays: Math.max(1, Math.round(len / spacing)), outer: !ri && !join, prev: parts.length - 1, next: parts.length + 1 });
      }
      // In the order in which the ring was drawn: its first and its last side meet.
      if (parts.length > first) { parts[first].prev = parts.length - 1; parts[parts.length - 1].next = first; }
      if (turn < 0) for (let k = first; k < parts.length; k++) [parts[k].prev, parts[k].next] = [parts[k].next, parts[k].prev];
    });
    if (b.use === 'bridge') {
      soffit(b.rings[0], base, trim);
      lid(b.rings, top, 0x85888a, roof);
      // Like a driveway this stays open to traffic but clear of poles.
      // Give lamp heads the same margin as under a road deck in clearBelow.
      if (near && b.min < 7.9) {
        mask.fill(b.rings, DRIVE);
        for (const p of parts) for (let t = 0; t < p.len; t++) mask.disc(p.ax - p.nz * t, p.az + p.nx * t, 1.2, DRIVE);
      }
      for (const p of parts) {
        glazing(p, parts, base, top, wall, near ? trim : undefined);
        if (near) faces.push(p.ax, p.az, p.bx - p.ax, p.bz - p.az, base, top, top - base, base, PANE, Math.floor(p.style), LIT, p.bays);
      }
      continue;
    }
    // Keep surveyed windowless shops solid apart from one main entrance.
    const solidShop = b.style === BLANK && b.book?.windows === 'none' && b.use === 'shop' && !ground;
    const block = !b.use && (b.style === GLASS || b.style === BANDS || b.style >= PIERS || (b.style <= PLASTER && b.area > 420));
    const lobby = b.civic === 'school' || solidShop || (b.style !== HOME && (b.use === 'flats' || b.use === 'office' || b.style === LOFT || block || (b.use === 'small' && b.area > 900 && levels > 1)));
    if (face) for (const p of parts) if (p.outer) {
      if (p.nx * face.x + p.nz * face.z > .7) p.street = true;
      // Formal brick fronts have a complete row of tall windows with stone heads and sills.
      if (b.villa && p.street && Math.floor(p.style) === BRICKED) p.style = b.seed * 31 % 1 < .25 ? coat(BRICK, DARK) : BRICK;
    }
    const lower = near && (!home || !towards || face) && !b.ghost && !b.min && (!b.shop || solidShop) && !b.grand && (lobby || (b.use !== 'small' && b.style <= PLASTER)) ? doorOf(b, parts, g, ref, onRoad, lobby, mask, pavement, walk, face) : null;
    // The street can be a floor above the back yard. Leave the lower floor
    // visible downhill and put the door, lamp and steps on the uphill floor.
    let landing = lower, upstairs = 0;
    if (face) for (let i = 1; !landing && i < levels && high > ref + (i - 1) * storey + .4; i++) {
      landing = doorOf(b, parts, g, ref + i * storey, onRoad, false, mask, pavement, walk, face);
      if (landing) upstairs = i;
    }
    const door = landing, floor = ref + upstairs * storey;
    const entrance = door?.sill ?? (door && !lobby && door.ground > floor + RISE.walk ? door.ground : floor);
    const car = homely && !b.villa && !b.shop && !b.ghost && b.use !== 'small' && b.use !== 'office' && (region.cc === 'us' || region.cc === 'ca' || region.cc === 'au') && b.area > 115 ? garage(b, parts, door, g, ref, Math.min(top, ref + storey * 1.32 - .15), trim, mask, drives, aprons, onRoad, face && region.porch >= .5 ? face : undefined) : false;
    const main = near && b.grand && !b.min ? parts.filter((p) => p.outer && p.street && p.style !== BLANK).sort((p, q) => q.len - p.len)[0] : null;
    for (const p of parts) {
      const { ax, az, bx, bz, nx, nz, len, ga, gb, street, style, bays } = p;
      const foot = ground && (style !== BLANK || b.style === BLANK) ? baseSkin ?? style : style;
      const ordinary = (foot >= BRICK && foot < SHED) || (foot >= PIERS && foot < SHINGLED);
      const convert = b.shops && b.use !== 'house' && (foot < BRICK || foot === SHED || foot >= SHINGLED || (b.lettered && b.book?.windows === 'none'));
      const shop = b.shop && street && len >= 1.2 && p.outer && !b.min && !b.grand && !b.cover && b.use !== 'parking' && (b.use !== 'small' || b.h > 6) && (ordinary || !!convert);
      const here = door?.part === p, fh = storey, floors = here ? levels - upstairs : levels, ref = here ? entrance : b.ref;
      const threshold = here && lobby ? door.ground : Infinity;
      const sill = lived && len > g.cell / 2 ? Math.min(bottom, threshold) : threshold;
      const y0 = b.min ? base : Math.min(ga, sill) - 0.7, y1 = b.min ? base : Math.min(gb, sill) - 0.7;
      const shopsHere = shop ? shops(wall, p, b, top, ref, fh, floors, baseRGB ?? b.rgb, foot, trim, onRoad, walk, mask) : null;
      // In a reflection the whole side shares one plane, even where a hill splits it into strips.
      if (near && !b.ghost && !b.cover && len >= 2.4) faces.push(ax, az, bx - ax, bz - az, ref, top, fh, b.min ? base : Math.min(ga, gb), b.rgb, Math.floor(style) + (shopsHere ? 16 : 0), b.seed, bays);
      // Only a lobby needs a pavement offset. A shop has its own floor.
      if (here && lobby) p.lobby = door.ground - ref;
      const dressed = near && street && p.outer && (foot !== BLANK || b.book?.top);
      const start = dressed && !b.civic && !b.lodge && !b.villa ? projections(b, p, region, floors, here ? door.bay : -1, shop, ref, fh) : -1;
      // Lowering the roof can turn a row with window boxes into the top floor.
      const frontSkin = fitted && street && style === MODERN && floors > 1 && floors <= FLOWER_ROWS + 1 ? coat(MODERN, SILLS) : style;
      if (!shop) for (let upper = ground && floors > 1 ? 1 : 0; upper >= 0; upper--) {
        const split = ground && !upper, high = split ? ref + fh : top, skin = split ? foot : frontSkin, rgb = split ? baseRGB ?? b.rgb : b.rgb;
        const entry = here && (!upper || lobby) ? door.bay : -1, a = upper ? ref + fh : y0, c = upper ? ref + fh : y1;
        if (near && skin !== BLANK && skin !== GLASS && skin !== DECKS && (len > g.cell / 2 || Math.max(ga, gb) + RISE.walk > ref + 0.2)) {
          windows(wall, p, g, walk, upper || b.min ? a : undefined, high, ref, fh, floors, rgb, skin, b.seed, entry);
        } else panel(wall, p, 0, bays, a, c, high, ref, fh, rgb, skin, b.seed, floors, entry + 1);
      }
      let front: Wall | null = null;
      if (near && b.min < 2.4 && !b.ghost) {
        solid.push(ax, az, bx, bz);
        if (len > 2.4 || shopsHere) walls.push((front = { ax, az, bx, bz, nx, nz, len, y: (ga + gb) / 2, h: top - (ga + gb) / 2, street, ref, fh, bays: shopsHere?.bays ?? bays, units: shopsHere?.units }));
        if (front && (b.fronts || (shopsHere && b.shops))) (b.fronts ??= []).push(front);
        // A sign over the corner doesn't account for the other doors along the glass.
        if (b.lettered && shopsHere) entrances.push([ax, az, bx, bz]);
        if (front && shopsHere && !b.lettered && len > 3 && (b.seed * 59) % 1 < 0.75) awnings(front, b.seed, trim, g, reservedFront);
      }
      if (near && b.grand && p.outer && !b.min && len > 2.6) {
        const q: Spot = { x: ax, z: az, tx: (bx - ax) / len, tz: (bz - az) / len, nx, nz }, ground = Math.min(ga, gb), free = !(mask.at((ax + bx) / 2 + nx * 1.7, (az + bz) / 2 + nz * 1.7) & HOUSE);
        if (b.grand === 'temple') { if (free) timber(trim, q, len, ground, ref, top, b.seed); }
        else if (b.grand === 'civic' && style === HALL && b.h > 6) columns(trim, roof, q, len, bays, ground, ref, top, b.rgb, p === main);
        else if (p === main && len > 3) portal(trim, { ...q, x: (ax + bx) / 2, z: (az + bz) / 2 }, ref, (ga + gb) / 2 + (onRoad((ax + bx) / 2 + nx * 5, (az + bz) / 2 + nz * 5) ? RISE.walk : 0), Math.min(2.4, len * 0.4), lighter(b.rgb));
      }
      const rises = shaped && Math.hypot((ax + bx) / 2 - shaped.x, (az + bz) / 2 - shaped.z) < 0.01;
      if (rises) crest(shaped, top, bays, fh, floors, b, b.style === BRICK ? 0xcfc7b4 : lighter(b.rgb), region.cc === 'nl', wall, roof, trim);
      if (fits && near && street && p.outer && style !== BLANK && style !== GLASS && !b.ghost && !b.min && !b.grand && !b.cover && b.use !== 'small') {
        if (!shopsHere) fits.push(ax, az, bx, bz, ga, gb, ref, top, floors, bays, here ? door.bay : -1, here && lobby ? 4 : b.style === HOME ? 2 : 0, b.seed);
        // The lamps and cables above the glass belong to one shop at a time.
        else for (let c = 0; c < shopsHere.bays; c += 3) {
          const u = shopsHere.units[c / 3], n = Math.min(3, shopsHere.bays - c), a = c * len / shopsHere.bays, d = (c + n) * len / shopsHere.bays;
          if (u) fits.push(ax - nz * a, az + nx * a, ax - nz * d, az + nx * d, g.height(ax - nz * a, az + nx * a), g.height(ax - nz * d, az + nx * d), u.floor, top, (top - u.floor) / u.h, n, -1, 1, b.seed);
        }
      }
      if (near && b.storage && p.outer && !b.ghost) {
        const q = { x: ax, z: az, tx: -nz, tz: nx, nx, nz };
        trim.box(q, 0, len, top - .24, top + .03, -.16, .16, 0x514c45);
        if (len > 18) {
          const n = Math.round(len / 3.65), bay = len / n;
          for (let i = 0; i < n; i++) {
            const t = (i + .5) * bay, x = ax - nz * t, z = az + nx * t, y = g.height(x, z);
            if (y + 2.4 < top && !(mask.at(x + nx * 2, z + nz * 2) & HOUSE))
              roller(trim, { ...q, x, z }, bay - .68, y, b.seed < .5 ? 0x475d64 : 0x854d39);
          }
        }
      } else if (near && b.civic === 'school' && p.outer && !b.ghost) {
        if (len > 2 && !pitched) trim.box({ x: ax, z: az, tx: -nz, tz: nx, nx, nz }, 0, len, top - .16, top + .04, -.28, .09, 0x53595a);
        if (here) {
          const t = (door.bay + .5) * len / bays, half = Math.min(4.2, t - .1, len - t - .1);
          const q = { x: ax - nz * t, z: az + nx * t, tx: -nz, tz: nx, nx, nz };
          entrances.push([q.x, q.z, q.x + 2.8 * nx, q.z + 2.8 * nz]);
          const y = Math.min(top - .5, threshold + 3.22, ref + fh - .12);
          if (half > 1.4 && clears(g, q, 2 * half, 2.8, y)) {
            // A drop-off lot can be lower than the sill, especially on a slope.
            const edge = { ...q, x: q.x + nx * 1.1, z: q.z + nz * 1.1 };
            const foot = walk(edge.x + nx * .42, edge.z + nz * .42);
            if (foot < threshold - .04 && !onRoad(edge.x, edge.z) && !(mask.at(edge.x, edge.z) & HOUSE)) {
              trim.box(q, -half, half, foot - .5, threshold - .004, 0, 1.1, 0xb6afa1);
              trim.streetSteps(edge, threshold, foot, 2 * half, 0xb6afa1);
            }
            trim.box(q, -half, half, y, y + .38, -.08, 2.8, 0x35565b);
            trim.box(q, -half, half, y + .38, y + .5, -.08, 2.85, 0xc6bca9);
            for (const side of [-1, 1]) {
              const u = side * (half - .42);
              trim.box(q, u - .18, u + .18, threshold - 1, y, 0, .36, 0xd3c5ae);
            }
          }
        }
      } else if (near && b.lodge && p.outer && style !== BLANK && !b.ghost) balconies(trim, b, p, ref, top, fh, floors, shop, g, roof, wall, !!pitched);
      else if (dressed && home && b.villa) masonry(trim, wall, b, p, here ? door.bay : -1, top, fh, floors, pavement, solid, mask);
      else if (dressed) dress(trim, b, p, parts, region, ref, top, fh, floors, shop, !!pitched || !!rises, here ? door.bay : -1, front, wall, onRoad, start, g, !!fitted);
    }
    if (door && !lobby) {
      const ref = entrance;
      const { part: p, bay, ground } = door, w = p.len / p.bays, t = (bay + 0.5) * w, q: Spot = { x: p.ax + ((p.bx - p.ax) * t) / p.len, z: p.az + ((p.bz - p.az) * t) / p.len, tx: (p.bx - p.ax) / p.len, tz: (p.bz - p.az) / p.len, nx: p.nx, nz: p.nz };
      const home = b.style === HOME, wide = home ? Math.min(0.72, 1.1 / w) * w : 0.4 * w, high = storey * (home ? 0.72 : 0.74), stone = home ? 0xa39e94 : [0x7d5a47, 0xa79f92, 0x8c867c][Math.floor(b.seed * 57) % 3];
      const free = car && car.part === p ? 0 : Math.min(p.len - .3, b.villa ? porchWidth(b) : 9.5);
      const broad = b.villa ? free > 3 : home && region.porch >= .5 && free > 5 && (b.seed * 53) % 1 < region.porch * .55;
      if (!broad || !veranda(trim, b, p, free, t, ref, ref + high + .35, g, pavement, solid, mask, walk)) {
        const reach = stoop(trim, solid, q, ref, ground, wide + .5, stone);
        const path = !face && car && door.path && !door.path.grass && door.path.d > 3 ? pathOf(q.x, q.z, p.nx, p.nz, reach, mask, (a, b) => inRing(car.drive, a, b), door.path) : door.path;
        b.front = { x: q.x, z: q.z, nx: p.nx, nz: p.nz, wide: 1.5, out: reach, mid: 0, path };
        if (home && region.tiled) trim.box(q, -wide / 2 - .3, wide / 2 + .3, ref + high + .12, ref + high + .2, 0, .85, 0x5c5f61);
        else if (!home || region.porch < .5 || (b.seed * 67) % 1 > region.porch || (!reach && path?.side) || !porch(trim, b, q, ref + high + .25, g, pavement, solid))
          trim.hood(q, ref, high, wide + (home ? .2 : .24), home ? 0xe4e1d8 : stone, (b.seed * 43) % 1 < .6);
      } else if (b.villa) trim.hood(q, ref, high, wide + .2, 0xddd2b9, true);
    }
    if (pitched) {
      const roofs = set[0] === pitched ? set : [], timber = b.villa && b.seed * 23 % 1 < .4 ? trim : undefined;
      if (hip) hipped(pitched, top, rise, b.roof, roof); else pitch(pitched, top, rise, b, roof, wall, b.lodge ? 1.05 : .4, homely ? roofs : undefined, 0, timber);
      for (const p of roofs.slice(1)) {
        const up = clamp(p.w * steep * 1.12, 0.5, rise * 0.93);
        pitch(p, top + 0.01, up, b, roof, wall, p.w < 2.2 ? 0.25 : 0.4, roofs, -p.into, timber);
      }
      if (flues && homely && !hip) {
        const p = pitched, side = b.seed < 0.5 ? 1 : -1, y = top - .4 * rise / p.w;
        for (let k = 0; k < 9; k++) {
          const a = p.l * (.6 - b.seed) + (k - 4) * .19, c = side * (p.w + .38);
          const x = p.x + p.ux * a - p.uz * c, z = p.z + p.uz * a + p.ux * c;
          trim.bar([x, y, z], [x, y - .09 - hash(k, b.seed * 9999) * .45, z], .021, 0xb9d6e3);
        }
      }
      const broad = face && !b.profile && door && door.part.bays >= 5;
      if (homely && !hip && rise > 2 && pitched.l > 4.5 && (b.seed * 37) % 1 < (b.villa ? .9 : region.chimneys * (broad ? 1 : .62))) dormers(trim, pitched, top, rise, b, roof, wall, mask, roofs, face);
      if (!church && b.style === HOME && (b.villa || (b.seed * 29) % 1 < region.chimneys)) chimney(pitched, top, rise, b, wall, trim, flues); }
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
    if (near && !b.lodge && b.area > 380 && b.h > 11 && b.style !== SHED && !b.grand && !crown && !b.cover && !b.profile?.rise) boxes(b, top - flat, wall, roof);
    if (near && region.tanks && (b.style === BRICK || b.style === PLASTER) && b.h > 17 && b.h < 90 && b.area > 160 && (b.seed * 83) % 1 < 0.5) {
      const r = b.rings[0], x = r.reduce((a, v, i) => a + (i % 2 ? 0 : v), 0) / (r.length / 2), z = r.reduce((a, v, i) => a + (i % 2 ? v : 0), 0) / (r.length / 2);
      if (inRing(r, x, z) && !b.rings.slice(1).some((o) => inRing(o, x, z))) trim.tank(x, z, top - flat, b.seed);
    }
  }
  return { solid, walls, bits, drives, aprons, faces, entrances };
}
interface Part { garage?: number; rollers?: number; lobby?: number; first?: number[]; ax: number; az: number; bx: number; bz: number; nx: number; nz: number; len: number; ga: number; gb: number; street: boolean; style: number; bays: number; outer: boolean; prev: number; next: number }

/** The short edges come first and third. Follow their skew with the seams under the floor. */
function soffit(r: number[], base: number, trim: Trim) {
  const n = Math.max(1, Math.round(Math.hypot(r[6] - r[0], r[7] - r[1]) / 2));
  const at = (i: number, j: number, t: number): [number, number, number] => [r[i] + (r[j] - r[i]) * t, base, r[i + 1] + (r[j + 1] - r[i + 1]) * t];
  const sheet = (a: number, b: number, rgb: number) => trim.face(at(0, 6, a), at(2, 4, a), at(2, 4, b), at(0, 6, b), [0, -1, 0], rgb, GRAVEL);
  for (let i = 0; i < n; i++) {
    const seam = (i + 1 - .014) / n;
    sheet(i / n, i === n - 1 ? 1 : seam, 0xb7b8b4);
    if (i < n - 1) sheet(seam, (i + 1) / n, 0x4e5152);
  }
}

const PANE = 0x869794, LIT = .24;
/** One lit corridor, with the braces between the floor beam and the head of the glass. */
function glazing(p: Part, parts: Part[], base: number, top: number, wall: Surf, trim?: Trim) {
  const { nx, nz, len } = p, h = top - base;
  // Use the upper half of a glazed bay so room furnishings stay below the sill.
  panel(wall, p, 0, p.bays, base, base, top, base - h, 2 * h, PANE, p.style, LIT, 1);
  if (!trim) return;
  const q = { x: p.ax, z: p.az, tx: -nz, tz: nx, nx, nz }, foot = base + h * .24, head = top - h * .08;
  trim.box(q, -.04, len + .04, base, foot, -.08, .09, 0xb6b6b2);
  trim.box(q, -.04, len + .04, head, top + .04, -.08, .09, 0xc7c8c5);
  if (len <= 8) {
    // A bearing against the wall closes the thin slice of window below the floor.
    // Follow both long sides back from the embedded end to the front of the beam.
    if (base > Math.max(p.ga, p.gb) + 4) {
      const shift = (s: Part) => clamp(.74 * (nx * s.nx + nz * s.nz) / (nx * s.nz - nz * s.nx), -1.5, 1.5);
      const left = shift(parts[p.prev]), right = len + shift(parts[p.next]);
      trim.box(q, left - .08, right + .08, base - .42, base + .08, -.74, 0, 0x929798);
      trim.box(q, left - .12, right + .12, base - .45, base - .38, -.79, 0, 0x525b5c);
    }
    return;
  }
  trim.box(q, 0, len, foot - .07, foot + .05, 0, .13, 0x545e61);
  trim.box(q, 0, len, head - h * .21, head - h * .21 + .06, 0, .055, 0x889499);
  const n = 2 * Math.round(len / 7.5);
  const joint = (i: number): [number, number, number] => [q.x + nx * .025 - nz * len * i / n, i % 2 ? head : foot, q.z + nz * .025 + nx * len * i / n];
  for (let i = 0; i < n; i++) trim.bar(joint(i), joint(i + 1), .075, 0x758388);
}

/** A vertical strip of a wall, measured in bays. Positive numbers above the floor count mark the door, negative ones count rows buried in the hill. */
function panel(wall: Surf, p: Part, a: number, b: number, low: number, end: number, top: number, ref: number, fh: number, rgb: number, skin: number, seed: number, floors: number, doors = 0) {
  const { ax, az, bx, bz, nx, nz, len, bays } = p, x = ax + (bx - ax) * (a / bays), z = az + (bz - az) * (a / bays), u = ax + (bx - ax) * (b / bays), v = az + (bz - az) * (b / bays);
  const i = wall.vert(u, end, v, nx, 0, nz, b, (end - ref) / fh, rgb, skin);
  wall.vert(x, low, z, nx, 0, nz, a, (low - ref) / fh, rgb, skin);
  wall.vert(x, top, z, nx, 0, nz, a, (top - ref) / fh, rgb, skin);
  wall.vert(u, top, v, nx, 0, nz, b, (top - ref) / fh, rgb, skin);
  const width = p.lobby !== undefined && doors > 0 ? -len / bays - 16 * Math.max(0, Math.round((p.lobby + 4) * 64)) : len / bays;
  // 24 exact bits. Above the eight floor bits is a signed door/row count. A buried strip
  // has no ground-floor openings. Otherwise a minus sign selects four door bits and twelve garage bits.
  const rooms = p.garage && doors >= 0 ? -(floors + 256 * doors + 4096 * p.garage) : floors + 256 * (doors & 65535);
  for (let q = 0; q < 4; q++) wall.more(width, fh, seed, rooms);
  wall.quad(i, i + 1, i + 2, i + 3);
  return i * 4;
}

/** Height of the bottom of a complete window, frame included. */
function sill(skin: number, fh: number, seed: number) {
  const style = Math.floor(skin), look = Math.round((skin - style) * 16);
  if (style === HOME || style >= SHINGLED) return 0.32 * fh - 0.11;
  if (style === BRICK) return 0.2 * fh - 0.13;
  if (style === PLASTER && (look & 3) === BARE && look !== SMOOTH + BARE) return (look === STONE + BARE ? .24 : .08) * fh - .09;
  if (style === PLASTER) return (look & 3) === BARE ? 0.3 * fh : ((seed * 3.1) % 1 < 0.5 ? 0.13 : 0.23) * fh - 0.13;
  if (style === MODERN) return (look & 3) ? 0.32 * fh - 0.035 : 0.12 * fh - 0.05;
  if (style === GLASS) return 0;
  if (style === SHED) return 0.62 * fh;
  return (style === BANDS || style === PIERS ? 0.3 : 0.2) * fh;
}

/** Keep adjacent bays together until the hill covers another row of windows. */
function windows(wall: Surf, p: Part, g: Ground, walk: Walk, base: number | undefined, top: number, ref: number, fh: number, floors: number, rgb: number, skin: number, seed: number, door: number) {
  const { ax, az, bx, bz, bays } = p, ledge = ref + sill(skin, fh, seed) - 0.035, dx = (bx - ax) / bays, dz = (bz - az) / bays;
  let start = 0, first = 0, low = p.ga, left = p.ga;
  for (let c = 0; c < bays; c++) {
    const x = ax + dx * c, z = az + dz * c;
    const y = g.height(x + dx / 2, z + dz / 2), right = c + 1 === bays ? p.gb : g.height(x + dx, z + dz);
    // Wide office windows can span a crest between the centre and the edge.
    let high = Math.max(left, y, right);
    if (p.len / bays > 3.6) high = Math.max(high, g.height(x + dx * 0.12, z + dz * 0.12), g.height(x + dx * 0.88, z + dz * 0.88));
    const up = high + RISE.walk - ledge;
    let skip = up > 0 && c !== door ? Math.ceil(up / fh) : 0;
    // Ask which paving reaches the wall only when the height of the kerb makes a difference.
    if (skip && up - (skip - 1) * fh < RISE.walk) {
      const limit = ledge + (skip - 1) * fh;
      if (walk(x, z) <= limit && walk(x + dx / 2, z + dz / 2) <= limit && walk(x + dx, z + dz) <= limit && walk(x + dx * 0.12, z + dz * 0.12) <= limit && walk(x + dx * 0.88, z + dz * 0.88) <= limit) skip--;
    }
    if (c && first !== skip) {
      const bottom = base ?? low - 0.7;
      panel(wall, p, start, c, bottom, bottom, top, ref, fh, rgb, skin, seed, floors, first ? -first : door + 1);
      start = c; low = left;
    }
    first = skip; low = Math.min(low, y, right); left = right;
    // Leave room to walk under a balcony even where its window still fits.
    if (p.street && high + RISE.walk + HEADROOM > ref + fh) (p.first ??= [])[c] = Math.ceil((high + RISE.walk + HEADROOM - ref) / fh);
  }
  const bottom = base ?? low - 0.7;
  panel(wall, p, start, bays, bottom, bottom, top, ref, fh, rgb, skin, seed, floors, first ? -first : door + 1);
}

/** Each shop has one level room, with the entrance in the bay closest to the walk. The windows above still line up across the house. */
function shops(wall: Surf, p: Part, b: House, top: number, ref: number, fh: number, floors: number, rgb: number, skin: number, trim: Trim, onRoad: (x: number, z: number) => boolean, walk: Walk, mask: Mask) {
  const { ax, az, nx, nz, len, bays } = p, units: (Unit | null)[] = [], tx = -nz, tz = nx;
  // A single wide office window can span a whole shop.
  const front = len / bays > 3.6 ? { ...p, bays: bays * 3 } : p, bay = len / front.bays, half = Math.min(0.46 * bay, 0.65);
  const at = (t: number, out = 0) => walk(ax + tx * t + nx * out, az + tz * t + nz * out);
  const ledge = p.style === GLASS ? fh : sill(p.style, fh, b.seed) - 0.04;
  const centres = [0, 0, 0];
  let edge = at(0), start = 0, bottom = top, skip = 0;
  for (let c = 0; c < front.bays; c += 3) {
    const end = Math.min(c + 3, front.bays), a = c * bay, d = end * bay;
    let high = edge, low = edge;
    for (let k = c; k < end; k++) {
      const y = centres[k - c] = at((k + 0.5) * bay);
      edge = at((k + 1) * bay); high = Math.max(high, y, edge); low = Math.min(low, y, edge);
    }
    let door = -1, floor = high, ground = 0, foot = 0, best = Infinity;
    for (let k = c; k < end; k++) {
      const t = (k + 0.5) * bay, x = ax + tx * t, z = az + tz * t, y = at(t, 0.42);
      const left = at(t - half), right = at(t + half);
      const level = Math.max(high - 0.34, left, right, centres[k - c], at(t - half, 0.42), at(t + half, 0.42), y) + 0.01, up = level - y;
      const score = (mask.at(x + nx * 1.4, z + nz * 1.4) & HOUSE ? 20 : 0) + up + Math.abs(level - (high + low) / 2) * 0.2 + Math.abs(t - (a + d) / 2) * 0.01;
      if (score >= best || up > 0.46 || (up > 0.07 && onRoad(x + nx, z + nz))) continue;
      door = k; floor = level; ground = y; foot = Math.min(left, right); best = score;
    }
    // On a steep street, or under low eaves, the floor goes by the door alone. Uphill the pavement hides the foot of the glass.
    if (door < 0 || top - floor < 2.9) {
      best = Infinity;
      for (let k = c; k < end; k++) {
        const t = (k + 0.5) * bay, x = ax + tx * t, z = az + tz * t, y = at(t, 0.42), left = at(t - half), right = at(t + half);
        const level = Math.max(left, right, centres[k - c], at(t - half, 0.42), at(t + half, 0.42), y) + 0.01;
        const score = (mask.at(x + nx * 1.4, z + nz * 1.4) & HOUSE ? 20 : 0) + Math.max(0, 2.9 + level - top) * 10 + high - level + Math.abs(t - (a + d) / 2) * 0.01;
        if (score < best) { door = k; floor = level; ground = y; foot = Math.min(left, right); best = score; }
      }
    }
    // The sill spans the door, but the stone step is wider. Keep its uphill corner clear too.
    if (floor - ground > .045 || floor - foot > .05) {
      const t = (door + .5) * bay, w = half + .11;
      const high = Math.max(at(t - w), at(t + w), at(t - w, .42), at(t + w, .42));
      if (high < floor + .15 && high + 2.95 < top) floor = Math.max(floor, high + .04);
    }
    // Lower the fascia a little when that saves a whole row of upstairs windows.
    const room = Math.min(top - floor, clamp(fh, 3.2, SHOP_HEIGHT)), above = Math.floor((floor + room - ref - ledge) / fh), fit = ref + above * fh + ledge - floor;
    const h = fit >= 3 && fit > room - 0.35 ? fit : room, ceiling = floor + h, t = (door + 0.5) * bay;
    const from = c * bays / front.bays, to = end * bays / front.bays, first = Math.max(0, Math.ceil((ceiling - ref - ledge) / fh - 1e-6));
    // Neighbouring shops that meet the same sill can share the wall above.
    if (ceiling !== bottom || first !== skip) {
      if (bottom < top) panel(wall, p, start, from, bottom, bottom, top, ref, fh, b.rgb, p.style, b.seed, floors, -skip);
      start = from; bottom = ceiling; skip = first;
    }
    for (let k = from; k < to; k++) (p.first ??= [])[k] = Math.ceil((ceiling - ref) / fh - 1e-6);
    if (h < SHOP_HEAD + 0.13) {
      panel(wall, p, from, to, low - 0.65, low - 0.65, ceiling, ref, fh, b.rgb, p.style, b.seed, floors, -floors);
      units.push(null); continue;
    }
    // Shops are one storey. Use the floor count to tell the glass how many bays the room spans.
    // Adding the wares later must never round a seed up into the next trade.
    const i = panel(wall, front, c, end, low - 0.65, low - 0.65, ceiling, floor, h, rgb, skin, 1 + Math.min(b.seed, 0.999999), end - c, door + 1);
    units.push({ at: i, mid: (a + d) / 2, wide: d - a, floor, board: floor + h * 0.835, door: t, high, h, clear: p.style === GLASS ? ceiling : Math.min(top, ref + first * fh + ledge) });
    if (floor - ground > 0.045 || floor - foot > 0.05) {
      const q = { x: ax + tx * t, z: az + tz * t, tx, tz, nx, nz };
      trim.streetSteps(q, floor, ground, 2 * half + 0.22, 0x978d80);
    }
  }
  if (bottom < top) panel(wall, p, start, bays, bottom, bottom, top, ref, fh, b.rgb, p.style, b.seed, floors, -skip);
  return { units, bays: front.bays };
}

interface Path { d: number; side: number; grass: boolean }
/** From the foot of the steps to the actual paving. The road mask alone can stop a metre short. */
function pathOf(x: number, z: number, nx: number, nz: number, out: number, mask: Mask, paved: Paved, direct?: Path): Path | undefined {
  x += nx * out; z += nz * out;
  const start = paved(x, z);
  if (start === true) return { d: 0, side: 0, grass: false };
  let best = direct ? direct.d * Math.sqrt(1 + direct.side ** 2) : 26, path = direct;
  // Prefer a straight path. Try either side if blocked or there is a nearer drive.
  for (const side of [0, -.6, .6, -1, 1, -2, 2]) {
    if (direct ? best < 3 || Math.abs(side) > 1 : path) break;
    const scale = Math.sqrt(1 + side * side);
    let grass = start === 'grass';
    for (let d = .2; d * scale < best; d += .4 / scale) {
      const a = x + (nx - nz * side) * d, b = z + (nz + nx * side) * d, m = mask.at(a, b);
      const hit = paved(a, b);
      if (hit === true) { path = { d: d + .08, side, grass }; best = d * scale; break; }
      if (hit === 'grass') grass = true;
      if (m & WATER || (out + d > .6 && m & HOUSE)) break;
    }
  }
  return path;
}

/** Where the front door is: on the longest side that faces a street, in the bay where the fewest steps lead up to it. */
function doorOf(b: House, parts: Part[], g: Ground, ref: number, onRoad: Road, lobby: boolean, mask: Mask, pavement: Paved, walk: Walk, face?: { x: number; z: number }): { part: Part; bay: number; ground: number; path?: Path; sill?: number } | null {
  const faces = (p: Part) => !face || p.nx * face.x + p.nz * face.z > .7;
  let front: Part | undefined, longest = 0;
  for (const p of parts) {
    if ((!p.street && b.civic !== 'school') || !p.outer || !faces(p) || (p.style === BLANK && b.style !== BLANK) || (lobby && p.len < 1.7)) continue;
    // Prefer the broad street to an alley behind the building.
    let score = p.len;
    if (b.civic === 'school') {
      // A drop-off loop may lie well beyond the usual narrow pavement.
      const x = (p.ax + p.bx) / 2, z = (p.az + p.bz) / 2;
      score = Math.min(p.len, 24);
      if (b.lot && p.len > 5) {
        const dx = b.lot[0] - x, dz = b.lot[1] - z, d = Math.hypot(dx, dz);
        if (d < 50 && dx * p.nx + dz * p.nz > .65 * d && !(mask.at(x + 3 * p.nx, z + 3 * p.nz) & HOUSE)) score += 155 - d * 2;
      }
      for (let d = 3; d <= 45; d += 2) {
        const a = x + p.nx * d, c = z + p.nz * d;
        if (mask.at(a, c) & (HOUSE | WATER)) break;
        if (onRoad(a, c)) { score += 60 - d; break; }
        if (pavement(a, c) === true) score = Math.max(score, 30 - d / 2);
      }
    } else if (lobby) {
      const x = (p.ax + p.bx) / 2, z = (p.az + p.bz) / 2;
      if (!onRoad(x + p.nx * 9, z + p.nz * 9) && !onRoad(x + p.nx * 13, z + p.nz * 13)) score *= .4;
    }
    if (score > longest) { front = p; longest = score; }
  }
  if (!front) return null;
  if (b.civic === 'school') front.street = true;
  let spare: ReturnType<typeof doorOf> = null, worst = 1e9;
  const door = bayOf(front);
  if (door || lobby) return door;
  // A wing may hide the whole front. Try another street face.
  for (const p of parts) if (p !== front && p.street && p.outer && faces(p) && p.style !== BLANK) {
    const other = bayOf(p);
    if (other) return other;
  }
  // No level place with paving in reach: better a door in the grass than none.
  return spare;

  function bayOf(front: Part) {
    let best: { part: Part; bay: number; ground: number; path?: Path } | null = null, least = 1e9;
    // On broad fronts alternate between centred and end entrances.
    const centre = face && front.bays >= 3 && b.seed * 11 % 1 < .62;
    const first = b.seed * 7 % 1 < .5 ? 0 : front.bays - 1;
    for (let i = 0; i < front.bays; i++) {
      const j = centre ? Math.floor((front.bays - 1) / 2) + (i % 2 ? (i + 1) / 2 : -i / 2) : i;
      const bay = !lobby && first ? first - j : j;
      const t = (bay + 0.5) / front.bays, x = front.ax + (front.bx - front.ax) * t, z = front.az + (front.bz - front.az) * t;
      if (lobby) {
        const ground = g.height(x, z) + RISE.walk, cost = Math.abs(t - .5) + Math.max(0, 2.7 + ground - ref - b.h) + (mask.at(x + front.nx * 1.4, z + front.nz * 1.4) & HOUSE ? 10 : 0);
        if (cost < least) { least = cost; best = { part: front, bay, ground }; }
        continue;
      }
      // Stop when the distance alone rules out every remaining bay.
      const penalty = i * .04;
      if (penalty >= least) break;
      const { nx, nz } = front, half = b.style === HOME ? .8 : .2 * front.len / front.bays + .25;
      const clear = landing(g, { x, z, tx: -nz, tz: nx, nx, nz }, ref, pavement, walk, half);
      // Right beside the pavement the steps have to stand on it. That is the last choice, and there must be room to walk past.
      const over = clear === -Infinity, ground = over ? walk(x + nx * .5, z + nz * .5) : clear;
      const up = ref - ground, reach = up > .1 ? flight(up).reach : 0, uneven = over || up > 2.1 || up < -.4, spot = reach + (over ? 1.4 : .5);
      if (onRoad(x + nx * spot, z + nz * spot)) continue;
      // The foot of a long flight can land a whole storey farther down
      // the bank. Keep a flush entrance here as a last resort.
      const sill = uneven ? g.height(x + nx * .5, z + nz * .5) + RISE.foot : ground;
      if (ref - sill > 2.1 || ref - sill < -.4) continue;
      const far = Math.abs(up - .4) + penalty;
      if (far >= least) continue;
      let blocked = false;
      for (let d = .75; d < reach; d += .6) if (mask.at(x + nx * d, z + nz * d) & (HOUSE | WATER)) { blocked = true; break; }
      if (blocked || (face && mask.at(x + nx * spot, z + nz * spot) & (HOUSE | WATER))) continue;
      const path = uneven ? undefined : pathOf(x, z, nx, nz, reach, mask, pavement);
      if (!path) {
        const poor = far + (over ? 4 : uneven ? 2 : 0);
        if (poor + (front === spare?.part ? 0 : 1) < worst) {
          worst = poor;
          spare = { part: front, bay, ground };
          // If the bank falls away faster than the stairs, use a lower
          // entrance and let the garden path take the rest of the drop.
          if (up > 2.1 || up < -.4 || (over && reach && ground > walk(x + nx * reach, z + nz * reach) + .1)) {
            const short = flight(.4).reach;
            const out = up > .4 && pavement(x + nx * short, z + nz * short) !== true ? short : 0;
            spare.ground = walk(x + nx * out, z + nz * out);
            spare.sill = spare.ground + (out ? .4 : 0);
            spare.path = pathOf(x, z, nx, nz, out, mask, pavement);
          }
        }
        continue;
      }
      least = far; best = { part: front, bay, ground, path };
    }
    return best;
  }
}

const DOORS = [0xe6e4dc, 0xe6e4dc, 0xd8d3c6, 0x8d7a66, 0x4b4038, 0x5d6468, 0xb9b2a4];
/** A garage door on the front, away from the front door, and the drive that leads to it. Gives back the side that it is on. */
function garage(b: House, parts: Part[], door: { part: Part; bay: number } | null, g: Ground, ref: number, head: number, trim: Trim, mask: Mask, drives: number[][], aprons: number[][], onRoad: (x: number, z: number) => boolean, face?: { x: number; z: number }): { part: Part; drive: number[] } | false {
  const wide = b.area > 165 ? 4.9 : 2.75, fits = parts.filter((p) => p.outer && p.street && (!face || p.nx * face.x + p.nz * face.z < .5) && p.style !== BLANK && p.bays <= 12 && p.len > (door?.part === p ? wide + 4.5 : wide + 0.7));
  // On a wing of its own if there is one.
  const p = fits.sort((o, q) => +(o === door?.part) - +(q === door?.part) || Math.abs(o.len - wide - 1.6) - Math.abs(q.len - wide - 1.6))[0];
  if (!p) return false;
  const tx = (p.bx - p.ax) / p.len, tz = (p.bz - p.az) / p.len, left = door?.part === p ? (door.bay + 0.5) / p.bays > 0.5 : p.len < wide + 3 ? null : b.seed * 13 % 1 < 0.5, t = left === null ? p.len / 2 : left ? wide / 2 + 0.6 : p.len - wide / 2 - 0.6;
  const x = p.ax + tx * t, z = p.az + tz * t, y = g.height(x + p.nx * 0.6, z + p.nz * 0.6);
  if (Math.abs(y - ref) > 1.3 || y + 2.34 > head) return false;
  const bay = p.len / p.bays;
  if (door?.part === p && Math.abs((door.bay + .5) * bay - t) < wide / 2 + 1.5) return false;
  // How far is it to the street? Nothing may stand in the way.
  let far = 0;
  for (let d = 1; d < 30 && !far; d += 0.5) { const m = mask.at(x + p.nx * d, z + p.nz * d); if (m & HOUSE) return false; if (m & ROAD) far = d; }
  if (!far) return false;
  const q: Spot = { x, z, tx, tz, nx: p.nx, nz: p.nz }, h = 2.2, w = wide / 2, white = 0xe6e3da, rgb = DOORS[Math.floor(((b.seed * 91) % 1) * DOORS.length)];
  // Include the casing and any shutters beside the glass.
  const rim = b.book?.ground || (b.skin % 1) >= .25 ? bay / 2 : b.skin * 16 & SLIM ? .95 : .66;
  for (let c = 0; c < p.bays; c++) if ((door?.part !== p || c !== door.bay) && Math.abs((c + .5) * bay - t) < w + .14 + rim) p.garage = (p.garage ?? 0) | (1 << c);
  trim.box(q, -w, w, y - 0.3, y + h, 0, 0.05, rgb);
  for (let i = 0; i < 4; i++) for (let k = 0, n = Math.round(wide / 1.2); k < n; k++) { const a = -w + (k * wide) / n, e = wide / n; trim.box(q, a + 0.09, a + e - 0.09, y + (i * h) / 4 + 0.07, y + ((i + 1) * h) / 4 - 0.07, 0.05, 0.065, i === 3 && (b.seed * 7) % 1 < 0.5 ? 0x2a3238 : rgb); }
  for (const s of [-1, 1]) trim.box(q, s > 0 ? w : -w - 0.14, s > 0 ? w + 0.14 : -w, y - 0.3, y + h + 0.14, 0, 0.09, white);
  trim.box(q, -w, w, y + h, y + h + 0.14, 0, 0.09, white);
  const e = w + 0.25, a = far + 0.4;
  const drive = [x - tx * e, z - tz * e, x + tx * e, z + tz * e, x + tx * e + p.nx * a, z + tz * e + p.nz * a, x - tx * e + p.nx * a, z - tz * e + p.nz * a];
  // Across the sidewalk and the strip of lawn, down to the kerb.
  let kerb = 0;
  for (let d = far; d < far + 11 && !kerb; d += 0.2) if (onRoad(x + p.nx * d, z + p.nz * d)) kerb = d;
  if (kerb - far > 1) aprons.push([x - tx * e + p.nx * (far + 0.2), z - tz * e + p.nz * (far + 0.2), x + tx * e + p.nx * (far + 0.2), z + tz * e + p.nz * (far + 0.2), x + tx * (e + 0.5) + p.nx * (kerb - 0.1), z + tz * (e + 0.5) + p.nz * (kerb - 0.1), x - tx * (e + 0.5) + p.nx * (kerb - 0.1), z - tz * (e + 0.5) + p.nz * (kerb - 0.1)]);
  for (let d = 0; d < a; d += 4) { const d1 = Math.min(a, d + 4); drives.push([x - tx * e + p.nx * d, z - tz * e + p.nz * d, x + tx * e + p.nx * d, z + tz * e + p.nz * d, x + tx * e + p.nx * d1, z + tz * e + p.nz * d1, x - tx * e + p.nx * d1, z - tz * e + p.nz * d1]); }
  return { part: p, drive };
}
/** Height at the bottom tread. On a slope its distance from the door changes with the step count. */
function landing(g: Ground, q: Spot, y: number, paved: Paved, walk: Walk, half = .8) {
  let ground = g.height(q.x, q.z) + RISE.foot;
  for (let i = 0; i < 3 && y - ground > .1; i++) {
    const d = flight(y - ground).reach, x = q.x + q.nx * d, z = q.z + q.nz * d;
    const h = Math.max(g.height(x, z), g.height(x + q.tx * .7, z + q.tz * .7), g.height(x - q.tx * .7, z - q.tz * .7)) + RISE.foot;
    if (Math.abs(h - ground) < .02) break;
    ground = h;
  }
  if (y - ground > .1) {
    ground = stepGround(q, y, ground, walk, 2.1);
    if (ground === -Infinity) return ground;
    // A footway can cross the flight at an angle and miss the bottom tread altogether.
    const reach = flight(y - ground).reach;
    for (let i = 0, n = Math.ceil(reach / .7); i <= n; i++) for (const t of [-half, 0, half]) {
      const d = reach + .1 - reach * i / n, x = q.x + q.tx * t + q.nx * d, z = q.z + q.tz * t + q.nz * d;
      if (paved(x, z)) return y - walk(x, z) < .16 ? y : -Infinity;
    }
  }
  return ground;
}
function stoop(trim: Trim, solid: number[], q: Spot, y: number, ground: number, wide: number, stone: number) {
  if (y - ground <= .1) return 0;
  const reach = trim.stoop(q, y, ground, wide, stone), w = wide / 2, x = q.x + q.nx * reach, z = q.z + q.nz * reach;
  for (const t of [-w, w]) solid.push(q.x + q.tx * t, q.z + q.tz * t, x + q.tx * t, z + q.tz * t);
  solid.push(x - q.tx * w, z - q.tz * w, x + q.tx * w, z + q.tz * w);
  return reach;
}
/** A small roof on posts. Where even a short one won't fit, use a hood. */
function porch(trim: Trim, b: House, q: Spot, y: number, g: Ground, paved: Paved, solid: number[]) {
  const white = 0xe6e3da;
  for (const out of [1.3, .95]) {
    if (!clears(g, q, 2.7, out, y, 2.12)) continue;
    const taken = (t: number, d: number) => paved(q.x + q.tx * t + q.nx * d, q.z + q.tz * t + q.nz * d);
    if (taken(0, out) || [-1.26, -1.14, 1.14, 1.26].some((t) => taken(t, out + .12) || taken(t, out) || taken(t, out - .06))) continue;
    trim.box(q, -1.35, 1.35, y, y + .16, 0, out + .15, white); trim.box(q, -1.25, 1.25, y + .16, y + .28, 0, out, b.roof);
    for (const t of [-1.2, 1.2]) {
      const x = q.x + q.tx * t + q.nx * out, z = q.z + q.tz * t + q.nz * out;
      trim.box(q, t - .06, t + .06, g.height(x, z) - .15, y, out - .06, out + .06, white);
      solid.push(x - q.tx * .06, z - q.tz * .06, x + q.tx * .06, z + q.tz * .06);
    }
    return true;
  }
  return false;
}
/** A porch along the front. Put the opening in the span closest to the door. */
function veranda(trim: Trim, b: House, p: Part, wide: number, door: number, ref: number, y: number, g: Ground, paved: Paved, solid: number[], mask: Mask, walk: Walk) {
  const tx = -p.nz, tz = p.nx, w = wide / 2, centre = clamp(door, w + .15, p.len - w - .15), x = p.ax + tx * centre, z = p.az + tz * centre;
  const white = b.villa ? 0xddd2b9 : 0xe6e3da, q: Spot = { x, z, tx, tz, nx: p.nx, nz: p.nz };
  const n = b.villa ? Math.max(1, Math.floor(wide / 2.7)) : Math.max(2, Math.round(wide / 2.5));
  const gap = Math.floor((door - centre + w) * n / wide), mid = -w + wide * (gap + .5) / n, ax = x + tx * mid, az = z + tz * mid;
  let path: Path | undefined, out = b.villa ? 2.5 : 2, low = Infinity, deck = ref - .02, ground = 0;
  for (; out >= 1; out -= .5) {
    low = Infinity;
    let high = -Infinity;
    for (let i = 0; i <= n * 5; i++) {
      const t = wide * (i / (n * 5) - .5), a = x + tx * t, c = z + tz * t;
      const h = g.height(a, c), e = g.height(a + p.nx * out, c + p.nz * out), m = g.height(a + p.nx * out / 2, c + p.nz * out / 2);
      if (h > ref + .04 || paved(a, c)) return false;
      low = Math.min(low, h, e, m); high = Math.max(high, h, e, m);
      if (high > ref + .04 || (b.villa && mask.at(a + p.nx * out, c + p.nz * out) & HOUSE) || paved(a + p.nx * (out + .15), c + p.nz * (out + .15)) || paved(a + p.nx * out, c + p.nz * out)) { high = Infinity; break; }
    }
    deck = Math.max(ref - .02, high + .08);
    if (deck > ref + .12 || y - deck < 2.05) continue;
    ground = landing(g, { ...q, x: ax + p.nx * out, z: az + p.nz * out }, deck, paved, walk);
    if (deck - ground > 2.1) continue;
    path = pathOf(ax, az, p.nx, p.nz, out + (deck - ground > .1 ? flight(deck - ground).reach : 0), mask, paved);
    if (path) break;
  }
  if (out < 1) return false;
  trim.box(q, -w, w, low - .25, deck, 0, out, 0x8f877b); trim.box(q, -w - .2, w + .2, y, y + .17, 0, out + .2, white);
  // The roof slopes away from the wall.
  const at = (t: number, h: number, o: number): [number, number, number] => [x + tx * t + p.nx * o, h, z + tz * t + p.nz * o], e = w + 0.25, l = Math.hypot(out + 0.3, 0.75);
  trim.face(at(-e, y + 0.17, out + 0.3), at(e, y + 0.17, out + 0.3), at(e, y + 0.92, 0), at(-e, y + 0.92, 0), [(p.nx * 0.75) / l, (out + 0.3) / l, (p.nz * 0.75) / l], b.roof, SHINGLE);
  for (const s of [-1, 1]) trim.face(at(s * e, y + 0.17, out + 0.3), at(s * e, y + 0.17, 0), at(s * e, y + 0.92, 0), at(s * e, y + 0.92, 0), [tx * s, 0, tz * s], white);
  for (let i = 0; i <= n; i++) {
    const t = b.villa ? (wide - .54) * (i / n - .5) : -w + .09 + ((wide - .18) * i) / n;
    if (!b.villa) trim.box(q, t - .075, t + .075, deck, y, out - .16, out - .01, white);
    else {
      const post = (r: number, a: number, c: number, rgb: number) => trim.box(q, t - r, t + r, a, c, out - .26 - r, out - .26 + r, rgb);
      post(.24, deck, deck + .7, b.rgb); post(.27, deck + .7, deck + .83, white);
      post(.16, deck + .83, y - .15, b.seed * 47 % 1 < .4 ? b.rgb : white); post(.23, y - .15, y, white);
    }
  }
  for (let i = 0; i < n; i++) if (i !== gap) {
    const t0 = -w + (wide * i) / n, t1 = t0 + wide / n;
    if (b.villa) {
      trim.box(q, t0 + .1, t1 - .1, deck, deck + .56, out - .38, out - .14, b.rgb);
      trim.box(q, t0 + .08, t1 - .08, deck + .56, deck + .65, out - .42, out - .1, white);
      continue;
    }
    for (const h of [.12, .85]) trim.box(q, t0, t1, deck + h, deck + h + .06, out - .11, out - .06, white);
    for (let t = t0 + .2; t < t1 - .1; t += .2) trim.bar(at(t, deck + .12, out - .085), at(t, deck + .86, out - .085), .014, white);
  }
  for (const s of [-1, 1]) {
    const a = x + tx * w * s, c = z + tz * w * s, t = mid + s * wide / (2 * n);
    solid.push(a, c, a + p.nx * out, c + p.nz * out, a + p.nx * out, c + p.nz * out, x + tx * t + p.nx * out, z + tz * t + p.nz * out);
  }
  const reach = stoop(trim, solid, { ...q, x: ax + p.nx * out, z: az + p.nz * out }, deck, ground, 1.5, 0x9a9388);
  b.front = { x: ax, z: az, nx: p.nx, nz: p.nz, wide: w + .2, mid, out: out + reach, path };
  return true;
}
/** Allow for the frame or shutters, the fascia under the slope and the overhang of every wing. */
function loftWindow(p: Pitch, x: number, z: number, rise: number, skin: number, roofs: Pitch[]) {
  const slim = skin * 16 & SLIM, rim = skin % 1 >= .25 ? (slim ? 1.8 : 1.1) : slim ? .95 : .66;
  if (rise < 1.85 || p.w < 2.4 || rise * (1 - rim / p.w) < .68 * rise + .11 + .2) return false;
  return clearOfWings(p, roofs, x, z, 0, rim);
}
/** Half extents along and across the ridge. All wings run parallel or at right angles to it. */
function clearOfWings(p: Pitch, roofs: Pitch[], x: number, z: number, along: number, across: number) {
  for (const q of roofs) if (q !== p) {
    const a = x - q.x, c = z - q.z;
    const dot = Math.abs(p.ux * q.ux + p.uz * q.uz), cross = Math.abs(p.ux * q.uz - p.uz * q.ux);
    if (Math.abs(a * q.ux + c * q.uz) <= q.l + .45 + across * cross + along * dot &&
        Math.abs(c * q.ux - a * q.uz) <= q.w + .45 + across * dot + along * cross) return false;
  }
  return true;
}
/** One or two small gables with a window, on the side of the roof that looks to the street. */
function dormers(trim: Trim, p: Pitch, y: number, rise: number, b: House, roof: Surf, wall: Surf, mask: Mask, roofs: Pitch[], face?: { x: number; z: number }) {
  const dot = face && (p.ux * face.z - p.uz * face.x);
  const side = dot && Math.abs(dot) > .7 ? Math.sign(dot) : [1, -1].find((s) => { for (let d = p.w + 2; d < p.w + (b.villa ? 48 : 18); d += 2) if (mask.at(p.x - p.uz * s * d, p.z + p.ux * s * d) & ROAD) return true; return false; });
  if (!side) return;
  const n = p.l > 6.5 ? 2 : 1, nx = -p.uz * side, nz = p.ux * side, w = 0.85, h = 1.25, o = p.w * 0.72, y0 = y + rise * (1 - o / p.w);
  const depth = Math.min(o, ((h + 0.4) / rise) * p.w), mid = o - depth / 2;
  const fits = (a: number) => clearOfWings(p, roofs, p.x + p.ux * a + nx * mid, p.z + p.uz * a + nz * mid, w + .2, depth / 2 + .2);
  for (let i = 0; i < n; i++) {
    let a = n > 1 ? (i ? 0.45 : -0.45) * p.l : 0;
    // Try nearer the middle if a wing would cut into the dormer's eaves.
    if (b.villa && roofs.length > 1 && !fits(a)) {
      if (!a || !fits(a / 2)) continue;
      a /= 2;
    }
    const x = p.x + p.ux * a, z = p.z + p.uz * a;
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
function awnings(w: Wall, seed: number, trim: Trim, g: Ground, reservedFront?: ReservedFront) {
  const key = Math.floor(seed * 1e6);
  for (let c = 0; c < w.bays; c += 3) {
    const u = w.units?.[c / 3];
    if (!u || hash(key, c) >= 0.62) continue;
    const { mid, wide, board, h } = u, band = signBand(u), hem = Math.min(0.56, h * 0.13), drop = Math.min(0.5, h * 0.11 - hem / 2);
    if (wide < 2 || band.y - band.h / 2 > board - hem / 2 || board + hem / 2 + drop > u.clear || !clearsWalk(w, mid, wide, 1.15, board - hem / 2, g)) continue;
    const q = { x: w.ax - w.nz * mid, z: w.az + w.nx * mid, tx: -w.nz, tz: w.nx, nx: w.nx, nz: w.nz };
    // A hand-built shop may cover only part of a long row of bays.
    const width = wide - 0.35;
    if (reservedFront?.(q.x, q.z, width / 2)) continue;
    u.cloth = true;
    trim.awning(q, width, board + hem / 2 + drop, CLOTHS[Math.floor(hash(key, c + 7) * CLOTHS.length)], hash(key, c + 3) < 0.5, drop, hem);
  }
}
/** First projecting bay, then every third one. Reserve the rollers beneath them before splitting the wall. */
function projections(b: House, p: Part, region: Region, floors: number, door: number, shop: boolean, ref: number, fh: number) {
  const look = Math.round((b.skin % 1) * 16);
  // On broad house fronts keep the projecting windows in from the corners.
  if (region.cc === 'us' && b.style === HOME && !b.book && !b.lodge && door >= 0 && floors > 1 && p.bays >= 5 && b.seed * 97 % 1 < .32 && b.seed * 53 % 1 >= region.porch * .55) return 1;
  if (p.len <= 3.4 || !(b.book?.windows ? b.book.windows === 'bay' && floors > 1 : b.h > 6 && b.h < 17 && b.area < 420 && ((b.style === PLASTER && (look & 3) !== BARE) || (b.style === BRICK && look < RAW)) && b.seed * 97 % 1 < region.bays)) return -1;
  const start = door === 0 || (door < 0 && b.seed * 11 % 1 < .5 && p.bays > 1) ? 1 : 0;
  if (!region.old && !shop && !b.ghost && !b.min && p.lobby === undefined && p.bays <= 12 && !p.garage && b.seed * 89 % 1 < region.garages) {
    for (let c = start; c < p.bays; c += 3) if (c !== door) {
      const ground = p.ga + (p.gb - p.ga) * (c + .5) / p.bays;
      if (Math.abs(ground - ref) < 1 && ref + fh - ground > 2.4) p.rollers = (p.rollers ?? 0) | (1 << c);
    }
    p.garage = p.rollers;
  }
  return start;
}
/** Stack decks over the same pairs of windows, including those facing the runs. */
function balconies(trim: Trim, b: House, p: Part, ref: number, top: number, fh: number, floors: number, shop: boolean, g: Ground, roof: Surf, wall: Surf, pitched: boolean) {
  const { ax, az, nx, nz, bays, len } = p, bay = len / bays, wood = b.book?.trim ? colour(b.book.trim)! : 0x54392a;
  const on = (t: number): Spot => ({ x: ax - nz * t, z: az + nx * t, tx: -nz, tz: nx, nx, nz });
  if (!pitched && len > 2.4 && clears(g, on(len / 2), len, 1, top - .32, 2.2)) {
    trim.box(on(0), -.08, len + .08, top - .28, top - .08, -.15, 1.18, wood);
    if (!b.shape && len > 5 && len < 12 && b.rings.length === 1 && !b.profile) {
      const m = on(len / 2), l = 3.2, w = len * .46;
      const x = m.x - nx * l, z = m.z - nz * l;
      if (inRing(b.rings[0], x - nx * l, z - nz * l)) {
        pitch({ x, z, ux: nx, uz: nz, w, l, fill: 1 }, top, w * .5, b, roof, wall, .98);
        // Tie beam and king post under the projecting ridge.
        trim.box(m, -w, w, top - .1, top + .1, 0, .44, wood);
        trim.box(m, -.12, .12, top, top + w * .5 - .06, .16, .4, wood);
        for (const t of [-w * .52, w * .52])
          trim.bar([m.x + nx * .28, top, m.z + nz * .28], [m.x + nx * .28 - nz * t, top + w * .24, m.z + nz * .28 + nx * t], .08, wood);
      }
    }
  }
  if (len < 3.4 || floors < 2) return;
  if (!shop && clears(g, on(len / 2), len, .16, ref + fh - .1))
    trim.box(on(0), -.03, len + .03, ref + fh - .1, ref + fh + .04, -.03, .16, wood);
  // Leave bedroom windows clear even on short wings. Alternate suites and
  // single rooms along a level front, with smaller decks on a slope.
  const pair = bay < 4.3 && Math.abs(p.ga - p.gb) < len * .12;
  const start = bays > 1 && nx + nz < 0 && (b.seed * 29) % 1 < .5 ? 1 : 0;
  for (let i = start, stack = 0; i < bays; stack++) {
    const n = pair && stack % 2 === 0 && i + 1 < bays ? 2 : 1, m = on((i + n / 2) * bay), w = Math.min(5.8, n * bay - .68);
    i += n + 1;
    let bottom = top;
    for (let f = shop ? 2 : 1; f < floors; f++) {
      const y = ref + f * fh + .08;
      if (!clears(g, m, w, 1.32, y - (w > 4 ? .42 : .16), 2.2)) continue;
      bottom = Math.min(bottom, y);
      trim.balcony(m, w, y, 1.32, wood);
      trim.box(m, -w / 2, w / 2, y + .94, y + 1.04, 1.2, 1.34, wood);
    }
    if (bottom === top) continue;
    // Carry the eaves over the wider decks without changing the surveyed roof.
    const hood = n === 2 && !pitched && clears(g, m, w + .48, 1.72, top - .35, 2.2);
    if (hood) trim.box(m, -w / 2 - .24, w / 2 + .24, top - .35, top - .05, 0, 1.72, wood);
    for (const x of [-w / 2, w / 2]) trim.box(m, x - .07, x + .07, bottom - .15, hood ? top - .3 : top - fh + 1.11, 1.2, 1.34, wood);
  }
}

/** Cornices, bay windows, balconies and fire escapes on a side that faces the street. */
function dress(trim: Trim, b: House, p: Part, parts: Part[], region: Region, ref: number, top: number, fh: number, floors: number, shop: boolean, pitched: boolean, door: number, front: Wall | null, wall: Surf, onRoad: (x: number, z: number) => boolean, start: number, g: Ground, fitted: boolean) {
  const tx = (p.bx - p.ax) / p.len, tz = (p.bz - p.az) / p.len, q: Spot = { x: p.ax, z: p.az, tx, tz, nx: p.nx, nz: p.nz }, on = (t: number): Spot => ({ ...q, x: q.x + tx * t, z: q.z + tz * t }), pick = (k: number) => (b.seed * k) % 1;
  const look = Math.round((b.skin % 1) * 16), american = !region.old, raw = b.style === BRICK && look >= RAW, bare = b.style === PLASTER && (look & 3) === BARE;
  const end = b.book?.top, edge = b.book?.trim ? colour(b.book.trim) : undefined;
  if (edge !== undefined && !b.min && floors > 1 && !shop) trim.box(q, 0, p.len, ref + fh - 0.09, ref + fh + 0.1, -0.03, 0.12, edge);
  // Around a corner the ledge of the next side joins on.
  const meets = (o: Part | undefined, s: number) => (o && o.street && o.style !== BLANK && o.outer && (tx * o.nx + tz * o.nz) * s > 0.3 ? 1 : 0), ledge = end ? end === 'cornice' : (b.style === BRICK || b.style === PLASTER || b.style === LOFT || b.style === PIERS) && !raw && !bare && pick(67) < region.cornices;
  if (p.len > 2.5 && (end ? ledge || end === 'parapet' : !pitched && !raw && b.style !== HOME && b.h > 5.5 && b.h < (b.style === PIERS ? 140 : 60))) {
    // The dark ones on brackets are American. Elsewhere a brick house ends in a plain band of stone, and a house of today in hardly anything.
    if (ledge) trim.cornice(q, p.len, top, edge ?? (b.style !== BRICK ? lighter(b.rgb) : american ? LEDGES[Math.floor(pick(37) * LEDGES.length)] : 0xc9c1b0), meets(parts[p.prev], -1), meets(parts[p.next], 1), b.style === BRICK && !american ? 0.18 : 0.3 + pick(47) * 0.2, american && b.style === BRICK && pick(41) < 0.7);
    else if (end === 'parapet' || b.style === BRICK || b.style === PLASTER || b.style === MODERN) trim.box(q, -0.04, p.len + 0.04, top - 0.05, top + 0.07, -0.24, 0.05, edge ?? lighter(b.rgb));
  }
  // A low roof can leave room for a recessed panel but no upper window.
  // Keep the panels level even when the shops step up the hill.
  if (fitted && !ledge && floors === 2 && front?.units && (b.style === PLASTER || b.style === BRICK)) {
    const stone = lighter(b.rgb), y = top - 1.08;
    for (const u of front.units) if (u && u.clear === top && u.wide > 3 && u.floor + u.h < y - .37) {
      const a = u.mid - u.wide / 2 + .35, d = u.mid + u.wide / 2 - .35;
      trim.box(q, a, d, y, y + .12, -.03, .085, stone);
      trim.box(q, a, d, y + .5, y + .62, -.03, .085, stone);
      for (const t of [a, d - .19]) trim.box(q, t, t + .19, y + .12, y + .5, -.03, .085, stone);
    }
  }
  const bay = p.len / p.bays;
  if (start >= 0) for (let c = start; c < p.bays; c += 3) if (c !== door) {
    const m = on((c + 0.5) * bay), wide = Math.min(bay * 0.98, 3);
    if ((p.first?.[c] ?? 0) <= 1 && !onRoad(m.x + p.nx * 1.5, m.z + p.nz * 1.5)) bayWindow(trim, wall, b, m, wide, ref + fh, fh, floors, top - (ledge ? 0.5 : 0.12));
    if (p.rollers && (p.rollers & (1 << c))) roller(trim, m, Math.min(wide, 2.5), p.ga + (p.gb - p.ga) * (c + .5) / p.bays, DOORS[Math.floor(pick(91) * DOORS.length)]);
  }
  // Small houses in Japan and Korea dry their washing on one upstairs.
  if (region.tiled && b.style === HOME && floors > 1 && p.len > 4.4 && pick(97) < 0.6) { const w = Math.min(p.len * 0.3, 1.9), m = on(pick(31) < 0.5 ? w + 0.4 : p.len - w - 0.4); if (!onRoad(m.x + p.nx * 1.4, m.z + p.nz * 1.4) && clears(g, m, w * 2 + .1, 1, ref + fh * 1.02 - .16)) parapet(trim, m, w, ref + fh * 1.02, lighter(b.rgb)); }
  // Where the wall is of tiles or concrete, the shader draws the balconies. Boxes of air conditioners hang on it.
  if (region.tiled && b.style === MODERN && b.h > 5 && p.len < 80) for (let f = 1; f < Math.min(floors, 9); f++) for (let c = 0; c < p.bays; c++) {
    const k = hash(Math.floor(b.seed * 1e6) + f * 7, c + 40); if (k > 0.3 || f < (p.first?.[c] ?? 0)) continue;
    const t = (c + 0.3 + k * 1.3) * bay, y = ref + f * fh + 0.16; trim.box(on(t), -0.4, 0.4, y, y + 0.56, 0.02, 0.34, 0xc9c9c4); trim.box(on(t), -0.33, 0.13, y + 0.06, y + 0.5, 0.34, 0.355, 0x5d6062);
  }
  if (!b.book?.windows && start < 0 && !raw && !(region.tiled && b.style === MODERN) && (b.style === PLASTER || b.style === BRICK || (b.style === MODERN && b.use === 'flats')) && b.h > 8 && b.h < 45 && p.len > 3 && p.len < 60 && pick(79) < Math.max(region.balconies, b.style === MODERN ? 0.45 : 0)) {
    const stone = lighter(b.rgb), solid = bare && pick(73) < 0.7;
    // In Paris they run along the whole front, on the second and the fifth floor. Elsewhere each window has its own.
    if (region.cc === 'fr') { for (const f of [2, 5]) if (f < floors && !p.first?.some((n) => n > f)) { const m = on(p.len / 2), y = ref + f * fh + fh * .13; if (clears(g, m, p.len - .5, .72, y - .42)) trim.balcony(m, p.len - .5, y, .72, stone); } }
    // None right above a shop, where they would hide its sign.
    else for (let f = shop ? 2 : 1; f < Math.min(floors, 6); f++) for (let c = 0; c < p.bays; c++) if (f >= (p.first?.[c] ?? 0) && hash(Math.floor(b.seed * 1e6) + (solid ? 0 : f % 2), c) < 0.4) {
      const m = on((c + 0.5) * bay), y = ref + f * fh + fh * 0.13, w = bay * 0.47;
      if (!clears(g, m, solid ? w * 2 + .1 : bay * .78, solid ? 1 : .85, y - .16)) continue;
      if (solid) parapet(trim, m, w, y, stone); else trim.balcony(m, bay * 0.78, y, 0.85, stone);
    }
  }
  if (edge !== undefined && floors > 1 && front?.units) for (const u of front.units) {
    if (u) trim.box(q, u.mid - u.wide / 2, u.mid + u.wide / 2, u.floor + u.h - 0.09, Math.min(u.clear, u.floor + u.h + 0.1), -0.03, 0.12, edge);
  }
  if (region.tanks && b.style === BRICK && b.h > 12 && b.h < 26 && p.bays >= 3 && pick(71) < 0.42) {
    const c = door === 0 ? p.bays - 1 : Math.floor(p.bays / 2);
    const m = on(c * bay), wide = Math.min(bay * 1.9, p.len - 0.6);
    if (clears(g, m, wide, .95, ref + fh + .07)) trim.escape(m, wide, ref, fh, floors);
  }
}
/** A balcony with a solid front. */
function parapet(trim: Trim, q: Spot, w: number, y: number, rgb: number) {
  trim.box(q, -w, w, y - 0.16, y, 0, 1, rgb); trim.box(q, -w, w, y, y + 0.95, 0.9, 1, rgb); for (const s of [-1, 1]) trim.box(q, s * w - 0.05, s * w + 0.05, y, y + 0.95, 0, 0.9, rgb);
}
const porchWidth = (b: House) => [3.7, 6.5, 9.6][Math.floor(b.seed * 59) % 3];

/** A corner house has two public faces. Give a bay its own footing clear of the porch and walk. */
function masonry(trim: Trim, wall: Surf, b: House, p: Part, door: number, top: number, fh: number, floors: number, paved: Paved, solid: number[], mask: Mask) {
  const { ax: x, az: z, nx, nz, len, bays } = p, q = { x, z, nx, nz, tx: -nz, tz: nx }, stone = 0xd5c7ad;
  trim.box(q, 0, len, top - .33, top - .13, -.04, .18, stone);
  if (floors > 1 && b.seed * 29 % 1 < .65) trim.box(q, 0, len, b.ref + fh - .08, b.ref + fh + .08, -.02, .09, stone);
  if (len < 5) return;
  const bay = len / bays, w = Math.min(porchWidth(b), len - .3) / 2;
  const porch = clamp((door + .5) * bay, w + .15, len - w - .15);
  const last = door >= 0 ? door < bays / 2 : b.seed * 41 % 1 < .5;
  const inset = door < 0 && bays >= 3 ? 1 : 0;
  const c = last ? bays - 1 - inset : inset, t = (c + .5) * bay, wide = Math.min(bay - .25, 3.6);
  if (door >= 0 && Math.abs(t - porch) < w + wide / 2 + .4) return;
  const m = { ...q, x: x - nz * t, z: z + nx * t };
  for (const a of [-wide / 2, 0, wide / 2]) for (const d of [.65, 1.35]) {
    const u = m.x - nz * a + nx * d, v = m.z + nx * a + nz * d;
    if (paved(u, v) || mask.at(u, v) & (ROAD | WATER) || (d > 1 && mask.at(u, v) & HOUSE)) return;
  }
  bayWindow(trim, wall, b, m, wide, b.ref, fh, floors, top - .42, solid);
  mask.disc(m.x + nx * .9, m.z + nz * .9, wide / 2, HOUSE);
}

/** Three sides, normally upstairs only. A full-height bay also meets the ground and stops a rider. */
function bayWindow(trim: Trim, wall: Surf, b: House, q: Spot, wide: number, y0: number, fh: number, floors: number, top: number, solid?: number[]) {
  const out = solid ? 1.22 : .85, w = wide / 2, f = solid || (b.seed * 113) % 1 < 0.6 ? w * 0.6 : w * 0.96;
  const line = [[-w, 0], [-f, out], [f, out], [w, 0]].map(([t, o]) => [q.x + q.tx * t + q.nx * o, q.z + q.tz * t + q.nz * o]);
  const rgb = b.book?.trim ? colour(b.book.trim)! : solid ? 0xd5c7ad : lighter(b.rgb), first = solid ? 0 : 1, skin = solid ? BRICK : b.skin;
  for (let i = 0; i < 3; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / len, tz = (bz - az) / len, s: Spot = { x: ax, z: az, tx, tz, nx: tz, nz: -tx };
    const up = first + (top - y0) / fh;
    const v = [wall.vert(bx, y0, bz, tz, 0, -tx, 1, first, b.rgb, skin), wall.vert(ax, y0, az, tz, 0, -tx, 0, first, b.rgb, skin), wall.vert(ax, top, az, tz, 0, -tx, 0, up, b.rgb, skin), wall.vert(bx, top, bz, tz, 0, -tx, 1, up, b.rgb, skin)];
    for (let k = 0; k < 4; k++) wall.more(len, fh, b.seed, floors);
    wall.quad(v[0], v[1], v[2], v[3]);
    if (solid) {
      solid.push(ax, az, bx, bz);
      trim.box(s, -.04, len + .04, y0 - 1.3, y0, -.15, .055, 0x948477);
      for (let j = 1; j < floors; j++) trim.box(s, -.04, len + .04, y0 + j * fh - .11, y0 + j * fh + .1, -.04, .09, rgb);
    }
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
function pitch(p: Pitch, y: number, rise: number, b: House, roof: Surf, wall: Surf, over = 0.4, roofs?: Pitch[], end = 0, timber?: Trim) {
  const L = p.l + over, slope = rise / p.w;
  const at = (a: number, c: number): [number, number] => [p.x + p.ux * a - p.uz * c, p.z + p.uz * a + p.ux * c];
  const k = Math.hypot(slope, 1);
  for (const s of [-1, 1]) {
    // Adjoining gables on the same wall share a valley. Stop both eaves at the join.
    const valley = b.villa && roofs?.some(q => {
      const x = q.x - p.x, z = q.z - p.z;
      return Math.abs(q.ux * p.ux + q.uz * p.uz) > .99 && Math.abs(s * (z * p.ux - x * p.uz) - p.w - q.w) < .01 &&
        Math.abs(Math.abs(x * p.ux + z * p.uz) - Math.abs(p.l - q.l)) < .01;
    });
    const W = valley ? p.w : p.w + over, low = valley ? y : y - over * slope;
    const nx = (-p.uz * s * slope) / k, nz = (p.ux * s * slope) / k, ny = 1 / k;
    const [ax, az] = at(-L, W * s), [bx, bz] = at(L, W * s), [cx, cz] = at(L, 0), [dx, dz] = at(-L, 0);
    const v = [
      roof.vert(ax, low, az, nx, ny, nz, -L, 0, b.roof, SHINGLE), roof.vert(bx, low, bz, nx, ny, nz, L, 0, b.roof, SHINGLE),
      roof.vert(cx, y + rise, cz, nx, ny, nz, L, W * k, b.roof, SHINGLE), roof.vert(dx, y + rise, dz, nx, ny, nz, -L, W * k, b.roof, SHINGLE),
    ];
    if (s > 0) roof.quad(v[0], v[1], v[2], v[3]); else roof.quad(v[1], v[0], v[3], v[2]);
    const edge = new Trim(roof, []), white = b.lodge ? 0x523b2f : 0xdedad0, T = 0.2, [ox_, oz_] = [-p.uz * s, p.ux * s];
    edge.face([ax, low, az], [bx, low, bz], [bx, low - T, bz], [ax, low - T, az], [ox_, 0, oz_], white);
    for (const [e, x0, z0, x1, z1] of [[-1, ax, az, dx, dz], [1, bx, bz, cx, cz]]) edge.face([x0, low, z0], [x1, y + rise, z1], [x1, y + rise - T, z1], [x0, low - T, z0], [p.ux * e, 0, p.uz * e], white);
    edge.face([ax, low - 0.02, az], [bx, low - 0.02, bz], [cx, y + rise - 0.02, cz], [dx, y + rise - 0.02, dz], [-nx, -ny, -nz], 0xb9b4a8);
    const [ex, ez] = at(p.l * s, -p.w), [fx, fz] = at(p.l * s, p.w), [gx, gz] = at(p.l * s, 0), ox = p.ux * s, oz = p.uz * s;
    // One ordinary house bay. Lower its head from .8 to .68 of the rise to fit below the rake.
    const front = !end || end === s, framed = timber && front && rise > 2 && p.w > 2.4;
    const rgb = framed ? 0xe6d8bc : b.rgb, coat = framed ? PLASTERED : b.skin;
    const skin = roofs && (!roofs.length || roofs[0] === p || end) && front && loftWindow(p, gx, gz, rise, coat, roofs) ? coat : BLANK, offset = skin === BLANK ? 0 : .12;
    if (framed) {
      const q = { x: gx, z: gz, tx: -oz, tz: ox, nx: ox, nz: oz }, oak = 0x584439;
      timber.box(q, -p.w, p.w, y - .12, y + .08, -.02, .1, oak);
      const n = Math.floor((p.w - .55) / 1.14);
      for (let i = -n; i <= n; i++) if (i || skin === BLANK) {
        const t = i * 1.14;
        timber.box(q, t - .08, t + .08, y, y + rise * (1 - Math.abs(t) / p.w) - .05, -.02, .075, oak);
      }
    }
    const t = [wall.vert(ex, y, ez, ox, 0, oz, s > 0 ? 0 : 1, offset, rgb, skin), wall.vert(fx, y, fz, ox, 0, oz, s > 0 ? 1 : 0, offset, rgb, skin), wall.vert(gx, y + rise, gz, ox, 0, oz, .5, 1 + offset, rgb, skin)];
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
