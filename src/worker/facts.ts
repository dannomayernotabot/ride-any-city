import type { VectorTile, VectorTileLayer } from '@mapbox/vector-tile';
import type { Page } from './book';
import { clamp } from '../shared/geo';
import { areaOf, polygons } from './rings';

// What is known about each building, from Overture Maps where it can be reached and otherwise from the street map.

export type Use = '' | 'house' | 'flats' | 'office' | 'shop' | 'works' | 'parking' | 'small' | 'cover' | 'stand' | 'public' | 'bridge';
export interface Raw {
  street?: string; rings: number[][]; x0: number; x1: number; z0: number; z1: number; lo: number;
  /** Height in metres, 0 if nobody knows. */ hi: number;
  /** A local survey can fill a gap without changing estimates next door. */ measured?: number;
  /** A flat roof and the street level the survey used, in metres. */ deck?: { h: number; base: number; floors: number; recorded: boolean };
  /** Ridge and drop to the eaves. Without a street level, h already uses the footing. */
  profile?: { h: number; rise: number; base?: number };
  /** First floor when the map gives a level instead of a clearance in metres. */ first?: number;
  /** Shared ground outline of a measured podium and the storeys on it. */ podium?: number[];
  /** Number of storeys, 0 if nobody knows. */ floors: number;
  given: string; hidden: boolean; use: Use; hotel?: boolean; storage?: boolean; mat: string; shape: string; tile: string;
  /** Shared by an outline and all its parts. */ group?: string; book?: Page;
  /** May be a connector. Even a positive level gives no clearance in metres. */ span?: boolean;
  /** Public buildings with classroom or hall windows, even at cottage size. */
  civic?: 'school' | 'fire' | 'public' | 'hall';
  /** Christian, muslim and so on for a house of prayer. */ faith: string;
}

const USES: Record<string, Use> = {
  house: 'house', detached: 'house', semidetached_house: 'house', terrace: 'house', bungalow: 'house', cabin: 'house', farm: 'house', static_caravan: 'house', houseboat: 'house', ger: 'house', dwelling_house: 'house', stilt_house: 'house',
  apartments: 'flats', residential: 'flats', dormitory: 'flats',
  office: 'office', hotel: 'office', commercial: 'office', government: 'office',
  retail: 'shop', kiosk: 'shop', supermarket: 'shop',
  industrial: 'works', warehouse: 'works', factory: 'works', manufacture: 'works', hangar: 'works', depot: 'works', barn: 'works', storage_tank: 'works', silo: 'works', cowshed: 'works', farm_auxiliary: 'works', transportation: 'works',
  parking: 'parking',
  garage: 'small', garages: 'small', shed: 'small', outbuilding: 'small', hut: 'small', toilets: 'small', service: 'small', guardhouse: 'small', allotment_house: 'small', boathouse: 'small', greenhouse: 'small', transformer_tower: 'small',
  grandstand: 'stand', stadium: 'stand',
  roof: 'cover', carport: 'cover', shelter: 'cover', canopy: 'cover',
};
/** What is never large. An outline of more than 500 square metres that claims to be one of these is a mistake in the map. */
const TINY = new Set(['cabin', 'hut', 'toilets', 'guardhouse', 'kiosk', 'static_caravan']);
const KINDS: Record<string, Use> = { residential: 'flats', commercial: 'office', industrial: 'works', outbuilding: 'small', agricultural: 'works', education: 'public', medical: 'public', civic: 'public', religious: 'public', entertainment: 'public', transportation: 'public' };
export function civic(cls: unknown): Raw['civic'] {
  if (cls === 'school' || cls === 'kindergarten') return 'school';
  if (cls === 'fire_station') return 'fire';
  if (cls === 'police' || cls === 'police_station' || cls === 'prison' || cls === 'jail' || cls === 'courthouse' ||
      cls === 'townhall' || cls === 'town_hall' || cls === 'hospital' || cls === 'library') return 'public';
  if (cls === 'clinic' || cls === 'church' || cls === 'chapel') return 'hall';
}
const FAITH: Record<string, string> = { church: 'christian', cathedral: 'christian', chapel: 'christian', monastery: 'christian', presbytery: '', mosque: 'muslim', temple: 'buddhist', shrine: 'shinto', synagogue: 'jewish' };
export const useOf = (cls: string, sub: string): Use => USES[cls] ?? (cls ? 'public' : (KINDS[sub] ?? ''));

export const box = (r: number[]) => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let a = 0; a < r.length; a += 2) { x0 = Math.min(x0, r[a]); x1 = Math.max(x1, r[a]); z0 = Math.min(z0, r[a + 1]); z1 = Math.max(z1, r[a + 1]); }
  return { x0, x1, z0, z1 };
};

/** Buildings from the street map. It knows outlines, some heights and some colours. */
export function fromStreets(layer: VectorTileLayer | undefined, size: number): Raw[] {
  const out: Raw[] = [];
  if (layer) for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i), q = f.properties, high = Number(q.render_height ?? 5), lo = Number(q.render_min_height ?? 0);
    if (f.type !== 3 || (lo && high <= lo)) continue;
    // Five metres is what this map says when it does not know. One entry holds hundreds of houses that happen to have the same height and colour.
    const kind = q.building ?? q.class, hall = civic(q.amenity) ?? civic(kind) ?? civic(q.class), span = kind === 'bridge' || (!kind && (lo > 0 || Number(q.layer) > 0 || (q.layer === undefined && high === 5)));
    for (const rings of polygons(f.loadGeometry(), size / layer.extent)) out.push({ rings, ...box(rings[0]), street: address(q), lo, hi: high === 5 && !lo ? 0 : high, floors: 0, given: String(q.colour ?? ''), hidden: !!q.hide_3d, use: hall ? 'public' : '', civic: hall, mat: '', shape: '', tile: '', faith: '', span });
  }
  return out;
}

const address = (q: Record<string, unknown>) => typeof q['addr:street'] === 'string' ? q['addr:street'] : undefined;
const text = (v: unknown) => (v === undefined || v === null ? '' : String(v)), number = (v: unknown) => { const n = Number(v ?? 0); return Number.isFinite(n) ? n : 0; };
/** Buildings and parts of buildings from Overture. A building that has parts is only an outline around them. */
export function fromOverture(tile: VectorTile, size: number): Raw[] {
  const out: Raw[] = [], whole = tile.layers.building, some = tile.layers.building_part, split = new Set<string>(), parents = new Map<string, { use: Use; civic?: Raw['civic']; hotel: boolean; street?: string }>();
  if (some) for (let i = 0; i < some.length; i++) { const q = some.feature(i).properties; if (!q.is_underground) split.add(text(q.building_id)); }
  for (const layer of [whole, some]) if (layer) for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i), q = f.properties, id = text(layer === whole ? q.id : q.building_id);
    if (f.type !== 3 || q.is_underground === true || q.is_underground === 'true') continue;
    const parent = layer === some ? parents.get(id) : undefined;
    const hall = civic(q.class) ?? parent?.civic;
    const kind = layer === whole ? useOf(text(q.class), text(q.subtype)) : (parent?.use ?? (hall ? 'public' : ''));
    // Hotels share the office use. Keep the distinction when only the outline names the class.
    const hotel = q.class === 'hotel' || (!q.class && !!parent?.hotel);
    if (layer === whole && id && split.has(id)) parents.set(id, { use: kind, civic: hall, hotel, street: address(q) });
    const floors = clamp(Math.round(number(q.num_floors)), 0, 160), min = number(q.min_height), first = min ? 0 : number(q.min_floor), lo = min || first * 3.3, hi = clamp(number(q.height), 0, 830);
    if (lo && (hi || floors * 3.3) && (hi || floors * 3.3) <= lo) continue;
    const span = q.class === 'bridge' || (layer === whole && !kind && !floors && (number(q.level) > 0 || lo > 0));
    for (const rings of polygons(f.loadGeometry(), size / layer.extent)) if (!TINY.has(text(q.class)) || Math.abs(areaOf(rings[0])) < 500) out.push({ rings, ...box(rings[0]), street: address(q) ?? parent?.street, lo, hi, first, floors, given: text(q.facade_color), group: id || undefined, hidden: layer === whole && split.has(id), use: kind, civic: hall, hotel, mat: text(q.facade_material), shape: text(q.roof_shape), tile: text(q.roof_color), faith: FAITH[text(q.class)] ?? '', span });
  }
  return out;
}

/** What stands around a building: its likely height if nobody knows it, how high the houses near it are, and how much of the ground small ones cover: 0.05 to 0.15 in a suburb, 0.25 to 0.4 where they stand wall to wall. */
export interface Around { likely(o: Raw, area: number, chance: number): number; usual(o: Raw): number; small(o: Raw): { covers: number; /** Square metres of one of them. */ mean: number } }
/**
 * Heights for buildings about which nothing is known. First from what stands around: in one street houses are about as high as each other.
 * Then from `tops`, how far roofs measured from space lie above the ground. The answer is 0 where neither helps.
 */
export function neighbours(raw: Raw[], tops: (x: number, z: number) => number): Around {
  const C = 90, cells = new Map<string, number[]>(), plots = new Map<string, [number, number]>();
  for (const o of raw) {
    const h = o.hi || o.floors * 3.2, a = o.lo || o.hidden ? 0 : Math.abs(areaOf(o.rings[0])), k = `${Math.floor((o.x0 + o.x1) / 2 / C)}/${Math.floor((o.z0 + o.z1) / 2 / C)}`, p = plots.get(k) ?? [0, 0];
    if (a) { if (a > 30 && a < 420) { p[0]++; p[1] += a; } plots.set(k, p); }
    if (!h || o.lo || o.hidden || o.use === 'small' || o.use === 'cover' || a < 90) continue;
    const c = cells.get(k);
    if (c) c.push(h); else cells.set(k, [h]);
  }
  const sorted = new Map<string, number[]>();
  const beside = (o: Raw) => {
    const i = Math.floor((o.x0 + o.x1) / 2 / C), j = Math.floor((o.z0 + o.z1) / 2 / C), key = `${i}/${j}`, known = sorted.get(key), near: number[] = [];
    if (known) return known;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) near.push(...(cells.get(`${i + a}/${j + b}`) ?? []));
    sorted.set(key, near.sort((p, q) => p - q));
    return near;
  };
  // Heights measured from the air are sometimes those of the trees over the roof. So a small house about which nothing else is known does not stand out like a tower.
  for (const o of raw) {
    if (o.hi < 13 || o.lo || o.hidden || o.floors || o.shape || (o.use && o.use !== 'house')) continue;
    const near = beside(o), area = Math.abs(areaOf(o.rings[0]));
    if (area < 400 && o.hi > Math.sqrt(area) * 1.1 && near.length > 7 && o.hi > near[near.length >> 1] * 2.2) o.hi = 0;
  }
  const usual = (o: Raw) => { const near = beside(o); return near.length > 3 ? near[near.length >> 1] : tops((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2) * 1.65; };
  const dense = new Map<string, { covers: number; mean: number }>();
  const small = (o: Raw) => {
    const i = Math.floor((o.x0 + o.x1) / 2 / C), j = Math.floor((o.z0 + o.z1) / 2 / C), key = `${i}/${j}`; let d = dense.get(key), full = 0, n = 0, area = 0;
    if (d) return d;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p = plots.get(`${i + a}/${j + b}`); if (p) { full++; n += p[0]; area += p[1]; } }
    dense.set(key, (d = { covers: area / (Math.max(full, 4) * C * C), mean: n ? area / n : 0 }));
    return d;
  };
  return { usual, small, likely: (o, area, chance) => {
    if (area < 90) return 0;
    const near = beside(o);
    // Streets lie between the houses, so on average the roofs reach only about six tenths of their height.
    const seen = tops((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2) * 1.65, spread = 0.8 + chance * 0.4;
    if (near.length > 3) { const m = near[Math.floor(near.length * (0.3 + chance * 0.35))]; return (seen > 7 ? (m + seen) / 2 : m) * (0.9 + chance * 0.2); }
    return seen > 7 ? clamp(seen * spread, 6, area < 200 ? 24 : 60) : 0;
  } };
}
