export interface Place { name: string; lat: number; lon: number; cc: string; /** Compass bearing to look along at the start. */ look?: number }

export const HOME: Place = { name: 'Seattle', lat: 47.60932, lon: -122.33942, cc: 'us', look: 239 };

/** Good corners to start from in some well-mapped cities. */
export const CITIES: Place[] = [
  HOME,
  { name: 'New York', lat: 40.74185, lon: -73.98935, cc: 'us', look: 209 },
  { name: 'San Francisco', lat: 37.79205, lon: -122.41035, cc: 'us', look: 81 },
  { name: 'Paris', lat: 48.8722, lon: 2.3003, cc: 'fr', look: 296 },
  { name: 'Tokyo', lat: 35.65955, lon: 139.70055, cc: 'jp', look: 320 },
  { name: 'London', lat: 51.5136, lon: -0.1365, cc: 'gb', look: 150 },
  { name: 'Amsterdam', lat: 52.3702, lon: 4.8857, cc: 'nl', look: 200 },
  { name: 'Rio de Janeiro', lat: -22.9711, lon: -43.1857, cc: 'br', look: 60 },
  { name: 'Hong Kong', lat: 22.2817, lon: 114.1568, cc: 'hk', look: 100 },
  { name: 'Cape Town', lat: -33.9253, lon: 18.4195, cc: 'za', look: 215 },
];

export interface Stop { name: string; lat: number; lon: number; look: number }
/** Places to jump to inside a city. */
export const STOPS: { lat: number; lon: number; list: Stop[] }[] = [
  {
    lat: 47.61, lon: -122.33, list: [
      { name: 'Pike Place Market', lat: 47.60932, lon: -122.33942, look: 239 },
      { name: 'Space Needle', lat: 47.61865, lon: -122.34795, look: 345 },
      { name: 'Kerry Park', lat: 47.62945, lon: -122.36005, look: 150 },
      { name: 'Pioneer Square', lat: 47.60205, lon: -122.33395, look: 350 },
      { name: 'Capitol Hill', lat: 47.6142, lon: -122.3203, look: 270 },
      { name: 'Gas Works Park', lat: 47.6467, lon: -122.3344, look: 125 },
      { name: 'Fremont', lat: 47.6511, lon: -122.3502, look: 180 },
      { name: 'Alki Beach', lat: 47.5802, lon: -122.4082, look: 70 },
    ],
  },
];
export const stopsNear = (lat: number, lon: number): Stop[] => STOPS.find((s) => Math.hypot(s.lat - lat, s.lon - lon) < 0.15)?.list ?? [];

interface Photon { features: { geometry: { coordinates: [number, number] }; properties: Record<string, string> }[] }

/** Looks a place up by name: a city, a neighbourhood or a street address. */
export async function search(text: string, signal: AbortSignal): Promise<(Place & { detail: string })[]> {
  const point = /^\s*(-?\d+(?:\.\d+)?)[\s,]+(-?\d+(?:\.\d+)?)\s*$/.exec(text);
  if (point && Math.abs(+point[1]) <= 85 && Math.abs(+point[2]) <= 180) return [{ name: 'This point', detail: `${point[1]}, ${point[2]}`, lat: +point[1], lon: +point[2], cc: '' }];
  const r = await fetch(`https://photon.komoot.io/api/?limit=7&lang=en&q=${encodeURIComponent(text)}`, { signal });
  if (!r.ok) throw new Error(`search ${r.status}`);
  const seen = new Set<string>(), out: (Place & { detail: string })[] = [];
  for (const f of ((await r.json()) as Photon).features) {
    const p = f.properties, [lon, lat] = f.geometry.coordinates;
    const name = p.name ?? [p.housenumber, p.street].filter(Boolean).join(' ');
    if (!name || Math.abs(lat) > 80) continue;
    const detail = [p.name && p.street, p.city !== name && p.city, p.state !== name && p.state, p.country !== name && p.country].filter(Boolean).join(', ');
    if (seen.has(name + detail)) continue;
    seen.add(name + detail);
    out.push({ name, detail, lat, lon, cc: (p.countrycode ?? '').toLowerCase() });
  }
  return out;
}

/** The address of the page says where you are: #47.61055,-122.33735,239,us,Seattle */
export function readHash(hash: string): Place | null {
  let text: string;
  try { text = decodeURIComponent(hash.replace(/^#/, '')); } catch { return null; } // a link that was cut off or mangled
  const [lat, lon, look, cc, ...name] = text.split(',');
  const a = parseFloat(lat), b = parseFloat(lon), c = parseFloat(look);
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 85 || Math.abs(b) > 180) return null;
  return { lat: a, lon: b, look: Number.isFinite(c) ? c : undefined, cc: /^[a-z]{2}$/i.test(cc ?? '') ? cc : '', name: name.join(',').slice(0, 60) || 'Somewhere' };
}
export const writeHash = (p: Place) => `#${p.lat.toFixed(5)},${p.lon.toFixed(5)},${p.look === undefined ? '' : Math.round(p.look)},${p.cc},${encodeURIComponent(p.name)}`;
