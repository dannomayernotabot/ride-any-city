import type { Place, Stop } from './places';
import { distance } from './shared/geo';

/** The whole first download for a city. Keep models in landmarks.ts. */
export interface City {
  /** Only the maintainer promotes a city to ready. */
  state: 'soon' | 'ready';
  /** A public name or handle. */
  author: string;
  /** Opposing service drives meet the bridges over sunken freeways at street level. */
  serviceDrives?: boolean;
  /** A street to start on, looking this many degrees clockwise from north. */
  start: Pick<Place, 'name' | 'cc' | 'lat' | 'lon' | 'exact'> & { look: number };
  /** Where to stand and which way to look, in menu order. */
  stops: (Stop & ({ look: number } | { everyday: string }))[];
}

export const slugOf = (name: string) => name.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function readCities(existing: Place[], files: Record<string, { default: City }>) {
  const used = new Set(existing.map((c) => slugOf(c.name))), cities = new Map<string, City>();
  for (const [path, file] of Object.entries(files)) {
    const slug = path.split('/').at(-2)!, city = file.default;
    function fail(why: string): never { throw new Error(`cities/${slug}/city.ts — ${why}`); }
    if (!slug || slug !== slugOf(slug)) fail('Use lower-case letters, digits and single hyphens for the folder name.');
    if (used.has(slug)) fail(`The slug “${slug}” is already in use. Pick a different folder name.`);
    used.add(slug);
    if (!city?.start) fail('Export a default city with a start point. See cities/detroit/city.ts.');
    if (city.state !== 'soon' && city.state !== 'ready') fail('Set state to “soon” for a new city.');
    if (typeof city.author !== 'string' || !city.author.trim()) fail('Give the author a public name or handle.');
    if (!/^[a-z]{2}$/.test(city.start.cc)) fail('Use a two-letter lower-case country code, such as us.');
    if (!Array.isArray(city.stops)) fail('Give stops as a list of places.');
    const names = new Set<string>();
    for (const [i, p] of [city.start, ...city.stops].entries()) {
      const where = i ? `Sight ${i}` : 'Start';
      if (typeof p?.name !== 'string' || !p.name.trim()) fail(`${where} needs a name.`);
      if (!Number.isFinite(p.lat) || Math.abs(p.lat) > 85 || !Number.isFinite(p.lon) || Math.abs(p.lon) > 180)
        fail(`${p.name} needs latitude from −85 to 85 and longitude from −180 to 180.`);
      // An everyday address can point at the shop itself. Find a street facing it on arrival.
      const address = i && city.stops[i - 1].everyday?.trim() && p.look === undefined;
      if (!address && !(p.look !== undefined && Number.isFinite(p.look) && p.look >= 0 && p.look < 360)) fail(`${p.name} needs a bearing from 0 to just under 360 degrees.`);
      if (!i) continue;
      const s = city.stops[i - 1];
      if (!s.kind) fail(`${s.name} needs a kind, such as Landmark.`);
      if (s.up !== undefined && (!Number.isFinite(s.up) || Math.abs(s.up) >= 90)) fail(`${s.name} needs an up angle between −90 and 90 degrees.`);
      if (names.has(s.name)) fail(`${s.name} appears twice in Landmarks.`);
      names.add(s.name);
      const metres = distance(city.start, s);
      if (metres >= 30000) fail(`${s.name} is ${Math.round(metres / 1000)} km away. Keep sights within 30 km of the start.`);
    }
    cities.set(slug, city);
  }
  return cities;
}
