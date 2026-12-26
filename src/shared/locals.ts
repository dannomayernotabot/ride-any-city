import type { Kind } from '../guide';

// The places that people of a town know it by: its park, its theater, the library, the main street with its shops. All of it is on the street map.

export interface Local {
  name: string; x: number; z: number; /** The icon, or nothing for shops, schools, stations and the like. */ kind: Kind | ''; shop: boolean;
  group?: string; rank?: number; grand?: boolean;
}

const SHOPS = new Set('shop grocery clothing_store restaurant fast_food cafe bar beer bakery alcohol_shop art_gallery bank lodging ice_cream hairdresser pharmacy butcher gift books florist'.split(' '));
const KINDS: Record<string, Kind> = {
  park: 'Park', garden: 'Park', nature_reserve: 'Park', cinema: 'Stage', theatre: 'Stage', arts_centre: 'Stage', library: 'Library', museum: 'Museum', aquarium: 'Museum', townhall: 'Landmark', courthouse: 'Landmark', marketplace: 'Market', stadium: 'Stadium', zoo: 'Zoo', castle: 'Castle', viewpoint: 'Viewpoint', attraction: 'Landmark', monument: 'Monument', memorial: 'Monument',
  christian: 'Church', muslim: 'Mosque', jewish: 'Temple', buddhist: 'Temple', hindu: 'Temple', sikh: 'Temple', shinto: 'Temple', marina: 'Water', beach: 'Beach', lighthouse: 'Tower',
};
const PLAIN = new Set('station halt college university school hospital post_office fire_station police ice_rink community_centre'.split(' '));
/** Room numbers in the shop window shader. The point's own trade comes before its wider class. */
export const WARES = { any: 0, table: 1, goods: 2, dress: 3, desk: 4, cafe: 5, bar: 6, books: 7, salon: 8, gallery: 9, market: 10, bicycle: 11 } as const;
const INSIDE = new Map<string, number>();
function sells(kind: number, names: string) { for (const key of names.split(' ')) INSIDE.set(key, kind); }
sells(WARES.table, 'restaurant fast_food deli food_court');
sells(WARES.cafe, 'cafe bakery ice_cream coffee tea confectionery pastry chocolate');
sells(WARES.bar, 'bar pub beer biergarten nightclub');
sells(WARES.books, 'books stationery newsagent');
sells(WARES.salon, 'hairdresser beauty nail_salon barber');
sells(WARES.gallery, 'art_gallery art gallery gift jewelry watches furniture interior_decoration antiques florist');
sells(WARES.dress, 'clothing_store clothes shoes boutique fashion fashion_accessories bag leather fabric cosmetics perfumery second_hand wedding baby_goods');
sells(WARES.desk, 'lodging hotel bank cinema theatre massage yoga tattoo laundry dry_cleaning travel_agency estate_agent insurance optician copyshop car_repair tailor funeral_directors ticket telecommunication mobile_phone locksmith hearing_aids');
sells(WARES.market, 'grocery supermarket greengrocer');
sells(WARES.goods, 'convenience alcohol_shop alcohol wine beverages butcher seafood frozen_food kiosk paint photo camera hifi garden_centre wholesale toys hardware doityourself pharmacy chemist drugstore electronics computer sports outdoor pet variety_store department_store music video_games tobacco cannabis variety general');
sells(WARES.bicycle, 'bicycle bicycle_rental');
/** The same by name, for the many that the map only calls a shop. */
const NAMED: [number, RegExp][] = [
  [WARES.cafe, /\b(coffee|caf[eéè]|espresso|bagels?|tea|donuts?|pastry|bakery|creamery|gelato|chocolates?|juice)(?!\p{L})/iu],
  [WARES.salon, /\b(nails?|salon|hair|barber(shop)?)\b/i],
  [WARES.bar, /\b(bar|pub|tavern|taproom|brewery|brewing)\b/i],
  [WARES.table, /\b(restaurant|diner|taverna|pizza|pizzeria|grill|kitchen|sushi|pho|burgers?|tacos?|taqueria|bistro)\b/i],
  [WARES.books, /\b(books?|bookstore|bookshop|stationery)\b/i],
  [WARES.desk, /\b(spa|clinic|dental|bank|credit union|tattoo|optical|vision|massage|cleaners|laundromat|cinema|law offices?|lawyers?|architects?|architecture|title company|repair|insurance|realty|studio|hotel)\b/i],
  [WARES.dress, /\b(boutique|vintage|consignment|shoes?|leathers?|apparel|clothing|fashion)\b/i],
  [WARES.gallery, /\b(jewel(l?ery|ers?)|gifts?|flowers?|florist|antiques?|furniture|mattress(es)?|interiors|gallery)\b/i],
  [WARES.market, /\b(market|grocery|foods?)\b/i],
  [WARES.goods, /\b(hardware|pharmacy|remedies|trading company|drugs?|toys?|liquor|wines?|music|games?|bikes?|sports?|mart|supply|store)\b/i],
];
export function waresOf(cls: string, sub: string, name = ''): number {
  return INSIDE.get(sub) ?? INSIDE.get(cls) ?? NAMED.find(([, r]) => r.test(name))?.[0] ?? WARES.any;
}
/** What a point on the street map is to somebody who rides by, or null when it says nothing about where one is. */
export function localOf(cls: string, sub: string, inside = false): Omit<Local, 'x' | 'z' | 'name'> | null {
  // A mural or a sculpture is filed under galleries, but nobody hangs a sign over it.
  if (sub === 'artwork') return null;
  // A bike-share dock can be named after a whole intersection. Only a rental
  // counter inside a building or an explicit shop gets a sign.
  if (cls === 'bicycle_rental' || sub === 'bicycle_rental') return inside || cls === 'shop' || sub === 'shop' ? shopOf('bicycle') : null;
  if (SHOPS.has(sub)) return shopOf(sub);
  const kind = KINDS[sub] ?? (cls === sub ? undefined : KINDS[cls]);
  if (kind) return sub === 'memorial' ? { kind, shop: false, group: sub } : { kind, shop: false };
  if (SHOPS.has(cls)) return shopOf(cls);
  const use = PLAIN.has(sub) ? sub : cls;
  return PLAIN.has(use) ? { kind: '', shop: false, group: /^(college|university)$/.test(use) ? 'school' : use === 'halt' ? 'station' : use } : null;
}

export const TITLE = /\b(cathedral|catedral|cathédrale|kathedrale|cattedrale|duomo|dom|münster|minster|abbey|(?:arch)?bas[ií]lica|basilique|basilika|grand mosque|great mosque)\b/i;
export const worship = (kind: string) => kind === 'Church' || kind === 'Temple' || kind === 'Mosque';
export const food = (kind: string) => /^(restaurant|fast_food|cafe|bar|beer|bakery|ice_cream)$/.test(kind);
const shopOf = (kind: string) => food(kind) ? { kind: '' as const, shop: true, group: 'food' } : { kind: '' as const, shop: true };
/** A place worth picking out from farther away, whether it has an icon or not. */
export function destination(l: Local) {
  if (worship(l.kind)) return l.grand || TITLE.test(l.name);
  if (!l.kind) return l.group === 'station' || l.group === 'school' || l.group === 'community_centre';
  return l.group !== 'memorial';
}

/** Give another kind a turn before the third of the same. Keep the rest in case there is room. */
export function varied<T>(list: T[], group: (place: T) => string) {
  const count = new Map<string, number>(), first: T[] = [], rest: T[] = [];
  for (const p of list) {
    const key = group(p), n = count.get(key) ?? 0;
    (n < 2 ? first : rest).push(p);
    count.set(key, n + 1);
  }
  return first.concat(rest);
}

/** The middle of the busiest part of town near a point: where the shops stand close together and the park and the theater are not far. Null where there is nothing like it. Some towns have their name in the middle of the map and their shops at one end, so if need be it looks farther out. */
export function heartOf(all: Local[], x: number, z: number): { x: number; z: number } | null { return busiest(all, x, z, 1200, 3) ?? busiest(all, x, z, 3400, 6); }
function busiest(all: Local[], x: number, z: number, reach: number, least: number): { x: number; z: number } | null {
  const near = all.filter((l) => Math.hypot(l.x - x, l.z - z) < reach + 200), from = near.filter((l) => l.shop && Math.hypot(l.x - x, l.z - z) < reach), step = Math.max(1, Math.ceil(from.length / 400));
  let best = 0, out: { x: number; z: number } | null = null;
  for (let i = 0; i < from.length; i += step) {
    const a = from[i];
    let busy = 0, grand = 0, mx = 0, mz = 0;
    for (const b of near) {
      const d2 = (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
      if (d2 > 260 ** 2) continue;
      if (b.shop) { const w = Math.exp(-d2 / (2 * 85 ** 2)); busy += w; mx += b.x * w; mz += b.z * w; } else if (b.kind && b.kind !== 'Church') grand += Math.exp(-d2 / (2 * 130 ** 2));
    }
    if (busy < least) continue;
    // Beyond some number more shops say nothing, or every mall would win against the old main street.
    const score = (busy / (busy + 9) + Math.min(0.35, grand * 0.12)) * (1 - 0.6 * (Math.hypot(a.x - x, a.z - z) / reach));
    if (score > best) { best = score; out = { x: mx / busy, z: mz / busy }; }
  }
  return out;
}

/** Which of the two ways along a street shows more of the town. */
export function livelier(all: Local[], x: number, z: number, yaw: number): number {
  let sum = 0;
  for (const l of all) {
    const dx = l.x - x, dz = l.z - z, d = Math.hypot(dx, dz);
    if (d < 15 || d > 260) continue;
    const ahead = (dx * Math.sin(yaw) - dz * Math.cos(yaw)) / d;
    if (Math.abs(ahead) > 0.6) sum += (Math.sign(ahead) * (l.shop ? 1 : l.kind ? 3 : 1)) / (1 + d / 120);
  }
  return sum < 0 ? yaw + Math.PI : yaw;
}

const ORDER: Partial<Record<Kind, number>> = { Park: 0, Stage: 0, Museum: 0.05, Market: 0.1, Water: 0.15, Beach: 0.05, Library: 0.25, Landmark: 0.2, Monument: 0.3, Stadium: 0.35 };
export const EVERYDAY = new Map([['station', 'Station'], ['school', 'Education'], ['community_centre', 'Community centre'], ['food', 'Food & drink']]);
/** The best of them for the list of places: near the middle of town, and no more than two of a kind. */
export function bestLocals(all: Local[], x: number, z: number, most = 8, reach = 1800): Local[] {
  const count = new Map<string, number>(), out: Local[] = [];
  const extra = (l: Local) => !l.kind ? l.shop ? 1.2 : 0.6 : destination(l) ? ORDER[l.kind] ?? 0.3 : 3;
  const list = all.filter(l => (l.kind || EVERYDAY.has(l.group ?? '')) && Math.hypot(l.x - x, l.z - z) < reach)
    .map(l => ({ l, s: Math.hypot(l.x - x, l.z - z) / 1000 + extra(l) })).sort((a, b) => a.s - b.s);
  for (const { l } of list) {
    const group = l.kind || l.group!, n = count.get(group) ?? 0;
    if (n >= (worship(group) || !l.kind ? 1 : 2) || out.some(o => o.name === l.name || ((o.kind || o.group) === group && Math.hypot(o.x - l.x, o.z - l.z) < 40))) continue;
    count.set(group, n + 1);
    out.push(l);
    if (out.length === most) break;
  }
  return out;
}
