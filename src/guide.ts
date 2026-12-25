import { distance } from './shared/geo';

// What is worth seeing around a point, for any city: the best-known places that Wikipedia has an article and a position for.

export type Kind = 'Museum' | 'Park' | 'Tower' | 'Bridge' | 'Market' | 'Church' | 'Temple' | 'Mosque' | 'Palace' | 'Castle' | 'Stage' | 'Stadium' | 'Beach' | 'Water' | 'Square' | 'Street' | 'Monument' | 'Library' | 'Neighborhood' | 'Viewpoint' | 'Zoo' | 'Landmark' | 'Address';
/** How a kind is written in the list. */
export const say = (k: Kind): string => (k === 'Stage' ? 'Music & theater' : k === 'Water' ? 'Waterfront' : k);
/** The little picture that goes with each kind. */
export const ICONS: Record<Kind, string> = {
  Museum: 'museum', Park: 'park', Tower: 'tower', Bridge: 'bridge', Market: 'market', Church: 'church', Temple: 'temple', Mosque: 'mosque', Palace: 'castle', Castle: 'castle', Stage: 'stage', Stadium: 'stadium',
  Beach: 'water', Water: 'water', Square: 'square', Street: 'street', Monument: 'monument', Library: 'library', Neighborhood: 'homes', Viewpoint: 'hill', Zoo: 'zoo', Landmark: 'star', Address: 'pin',
};
export interface Sight { name: string; lat: number; lon: number; kind: Kind }

/** The first match says what it is. The words come from the one-line description that every article has. */
const KINDS: [RegExp, Kind][] = [
  [/\b(neighbou?rhood|quarter|district|suburb|barrio) (of|in|within)\b|^area of\b|^(neighbou?rhood|historic district|entertainment district)\b/i, 'Neighborhood'],
  [/\b(museum|art gallery|gallery|aquarium|planetarium)\b/i, 'Museum'],
  [/\b(zoo|zoological)\b/i, 'Zoo'],
  [/\b(mosque)\b/i, 'Mosque'],
  [/\b(temple|shrine|pagoda|stupa|synagogue|gurdwara)\b/i, 'Temple'],
  [/\b(church|cathedral|basilica|chapel|abbey|minster|monastery|convent)\b/i, 'Church'],
  [/\b(castle|fortress|fort|citadel|fortification)\b/i, 'Castle'],
  [/\b(palace|royal residence|ch[aâ]teau)\b/i, 'Palace'],
  [/\bancient (roman|greek|egyptian|site|theat|amphitheat|forum)/i, 'Landmark'],
  [/\b(stadium|arena|ballpark|base ?ball park|velodrome|racecourse|race track|racetrack|sports venue|cricket ground)\b/i, 'Stadium'],
  [/\b(opera house|theat(re|er)|concert hall|performing arts|music venue|amphitheat(re|er))\b/i, 'Stage'],
  [/\b(market|bazaar|souq|souk)\b/i, 'Market'],
  [/\b(bridge|viaduct)\b/i, 'Bridge'],
  [/\b(library)\b/i, 'Library'],
  [/\b(beach)\b/i, 'Beach'],
  [/\b(ferris wheel|observation wheel|amusement park|theme park|roller coaster)\b/i, 'Landmark'],
  [/\b(viewpoint|overlook|hill|mountain)\b/i, 'Viewpoint'],
  [/\b(park|gardens?|green space|botanical|cemetery|promenade|esplanade)\b/i, 'Park'],
  [/\b(tower|skyscraper|high-rise|lighthouse|minaret)\b/i, 'Tower'],
  [/\b(monument|memorial|statue|sculpture|fountain|arch|gate|obelisk|mausoleum|tomb|public art|column)\b/i, 'Monument'],
  [/\b(square|plaza|piazza|town square|intersection|crossing|roundabout)\b/i, 'Square'],
  [/\b(street|avenue|boulevard|alley|promenade|thoroughfare|stairs|steps|staircase)\b/i, 'Street'],
  [/\b(lake|canal|harbou?r|marina|waterfront|pier|wharf|quay|island|bay)\b/i, 'Water'],
  [/\b(landmark|tourist attraction|heritage|historic (building|site|house)|archaeological|ruins?|city hall|town hall|parliament|capitol|courthouse|casino|cable car|funicular|observatory)\b/i, 'Landmark'],
];
/** Articles that have a position but are nothing to ride to. */
const DULL = /^former\b|\(?\b(1[89]|20)\d\d ?[–-] ?(1[89]|20)\d\d\b|\b(patriarchate|(religious|monastic|male|female) (religious )?(order|institute|congregation)|jurisdiction|prelature|(lower|upper) house|fresco(es)?|conservatory of|performing arts conservatory|private|residence of|diocese|company|corporation|bank|airline|university|college|school|institute|academy|hospital|newspaper|broadcaster|(tv|television|radio) (station|channel)|football club|team|railway station|train station|metro station|subway station|station (in|on|of)|light rail|rapid transit|airport|heliport|motorway|highway|freeway|interstate|tunnel|prison|jail|attack|bombing|shooting|fire (in|of|at)|crash|disaster|riot|massacre|murder|protest|festival|event|conference|summit|olympic games|election|battle|siege|earthquake|hotel|restaurant|nightclub|shopping (mall|cent(er|re))|department store|proposed|demolished|destroyed|planned|defunct|cancelled|under construction|headquarters|embassy|consulate|agency|organi[sz]ation|government|ministry|council|court|county|municipality|capital|state|province|country|metropolitan|river|watershed|ancient city|colony|settlement in|city in|town in|village in|apartment|residential (building|skyscraper|tower)|office)\b/i;
/** These words make up for a dull one: "former prison, now a museum". */
const YET = /\b(museum|tourist attraction|landmark|market|temple|cathedral|palace|castle|park|monument|observation)\b/i;

export const kindOf = (about: string): Kind | null => {
  const kind = KINDS.find(([r]) => r.test(about))?.[1] ?? null;
  return kind && (kind === 'Neighborhood' ? !/\b(former|proposed|administrative|electoral|congressional|school|metropolitan|business|special)\b/i.test(about) : !DULL.test(about) || YET.test(about)) ? kind : null;
};

interface Page { title: string; index: number; description?: string; coordinates?: { lat: number; lon: number }[] }
/** From well known to less known: no two that stand together, and not five churches in a row. */
export function choose(pages: Page[], city: string, most = 12): Sight[] {
  const out: Sight[] = [], count = new Map<Kind, number>();
  // An amusement park at the edge of town is often looked up, but it is not what a city is known for.
  const rank = (p: Page) => p.index + (/\b(amusement|theme) park\b/i.test(p.description ?? '') ? 12 : 0);
  for (const p of [...pages].sort((a, b) => rank(a) - rank(b))) {
    const c = p.coordinates?.[0], kind = kindOf(p.description ?? '');
    if (!c || !kind || p.title.toLowerCase() === city.toLowerCase() || /^(list|history|timeline|architecture|transport|\d{4}) /i.test(p.title)) continue;
    const name = p.title.replace(/ \([^)]*\)$/, '').replace(/, [^,]+$/, ''), n = count.get(kind) ?? 0;
    if (n >= (kind === 'Stadium' ? 1 : kind === 'Neighborhood' ? 2 : 3) || out.some((o) => o.name === name || distance(o, c) < 130)) continue;
    count.set(kind, n + 1);
    out.push({ name, lat: c.lat, lon: c.lon, kind });
    if (out.length === most) break;
  }
  return out;
}

export async function sightsNear(lat: number, lon: number, city: string, signal?: AbortSignal): Promise<Sight[]> {
  const q = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', origin: '*',
    generator: 'search', gsrsearch: `nearcoord:9km,${lat.toFixed(3)},${lon.toFixed(3)}`, gsrlimit: '250', gsrqiprofile: 'popular_inclinks_pv',
    prop: 'coordinates|description', colimit: 'max',
  });
  const r = await fetch(`https://en.wikipedia.org/w/api.php?${q}`, { signal });
  if (!r.ok) throw new Error(`guide ${r.status}`);
  return choose(((await r.json()) as { query?: { pages: Page[] } }).query?.pages ?? [], city);
}

/**
 * One list from what Wikipedia knows and what is on the street map. A big city has enough famous sights close by.
 * A small town has hardly any, so there its own park, theater and main street come first, and whatever is known farther out last.
 */
export function blend(known: Sight[], own: Sight[], at: { lat: number; lon: number }, most = 12): Sight[] {
  const close = known.filter((s) => distance(s, at) < 2500);
  if (close.length >= 7) return known;
  const out: Sight[] = [], plain = (s: string) => s.toLowerCase().replace(/^the /, '');
  for (const s of [...own.slice(0, 1), ...close, ...own.slice(1), ...known]) if (!out.some((o) => plain(o.name) === plain(s.name) || (o.kind === s.kind && distance(o, s) < 70))) out.push(s);
  return out.slice(0, most);
}
