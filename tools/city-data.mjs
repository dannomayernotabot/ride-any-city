// City sources stay on the build side. Only the small squares and the routes go to the rider.
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { originAt, tileAt, tileSize } from '../src/shared/geo.ts';
import { heights } from './heights.mjs';
import { streetQuery, streets } from './streets.mjs';
import { pistes } from './pistes.mjs';
import { canopy } from './canopy.mjs';
import { book } from './seattle/book.mjs';
import { freeways } from './seattle/freeways.mjs';
import { indexOfSquares } from './seattle/pack.mjs';
import { inside, mx, my } from './seattle/shape.mjs';

function check(ok, reason) { if (!ok) throw Error(reason); }
// Only these files belong to the data command. A city can also have unrelated art in public/.
export const generated = name => /^((lanes|pistes)\.bin|s-index\.json|s-book-\d+-\d+\.json|s-(streets|trees|heights)-\d+-\d+\.bin)$/.test(name);
export function outputs(slug) {
  const dir = `public/${slug}`;
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter(generated).sort() : [];
}

/** Check what ships without contacting the providers or changing the pictures under review. */
export function checkData(slug, { lanes, streets, book, trees, pistes, heights }) {
  const dir = `public/${slug}/`, files = outputs(slug), fix = `Run npm run city -- data ${slug}.`;
  for (const [prefix, expected] of [['pistes.bin', pistes], ['lanes.bin', lanes], ['s-streets-', streets], ['s-index.json', streets || book || trees || heights], ['s-heights-', heights], ['s-book-', book], ['s-trees-', trees]])
    check(files.some(f => f.startsWith(prefix)) === !!expected, `Missing or stale ${dir}${prefix}. ${fix}`);
  const squares = files.filter(f => f.startsWith('s-') && f !== 's-index.json').map(f => f.slice(2, f.indexOf('.'))).sort();
  for (const name of files) {
    const path = dir + name;
    check(fs.lstatSync(path).isFile(), `Expected a regular file at ${path}.`);
    const bytes = fs.readFileSync(path);
    if (name === 's-index.json') check(JSON.stringify(JSON.parse(bytes)) === JSON.stringify(squares), `Wrong squares in ${path}. ${fix}`);
    else if (name.endsWith('.json')) {
      const list = JSON.parse(bytes);
      check(Array.isArray(list) && list.length && list.every(e => Array.isArray(e?.at) && e.at.length === 2 && e.at.every(Number.isFinite)), `Bad fronts in ${path}. ${fix}`);
    } else if (name === 'pistes.bin') {
      const { runs, hills } = JSON.parse(gunzipSync(bytes, { maxOutputLength: 8 << 20 }));
      check(runs.length && runs.every(r => hills[r.zone] && r.line.length >= 6 && !(r.line.length % 3) && r.line.every(Number.isFinite)), `Bad runs in ${path}. ${fix}`);
    } else {
      const pack = gunzipSync(bytes, { maxOutputLength: 32 << 20 }), start = 4 + pack.readUInt32LE();
      const columns = JSON.parse(pack.subarray(4, start)), key = name === 'lanes.bin' ? 'n' : name.startsWith('s-streets-') ? 'street.n' : name.startsWith('s-heights-') ? 'roof.h' : 'tree.h';
      let count = columns[key]?.[0];
      if (key === 'roof.h') {
        check(['roof.key', 'roof.base', 'roof.rise'].every(k => columns[k]?.[0] === count), `Mismatched height columns in ${path}. ${fix}`);
        for (const grid of ['ground', 'bank']) {
          const cells = columns[grid + '.cells'], points = columns[grid + '.i'], cm = columns[grid + '.cm'];
          if (cells || points || cm) check(cells?.[0] === 1 && points && points[0] === cm?.[0], `Bad ${grid} samples in ${path}. ${fix}`);
          // A hillside can have surveyed ground without a single roof.
          count ??= points?.[0];
        }
      }
      check(count > 0 && Object.values(columns).reduce((sum, [, n]) => sum + n, start) === pack.length, `Bad data in ${path}. ${fix}`);
    }
  }
  return `${files.length} files in ${dir}`;
}

function bounds(a) {
  check(Array.isArray(a) && a.length === 4 && a.every(Number.isFinite) && a[0] < a[2] && a[1] < a[3] && Math.max(Math.abs(a[0]), Math.abs(a[2])) <= 85 && a[1] >= -180 && a[3] <= 180, 'Use [south, west, north, east] in degrees.');
}
export function sources(slug) {
  const file = `cities/${slug}/data.json`, data = JSON.parse(fs.readFileSync(file, 'utf8'));
  bounds(data.area);
  const { area, latitude = (area[0] + area[2]) / 2, lanes, streets, book, trees, pistes, heights } = data;
  check(Number.isFinite(latitude) && latitude >= area[0] && latitude <= area[2], 'Check the packing latitude.');
  check(Object.keys(data).every(k => ['area', 'latitude', 'lanes', 'streets', 'book', 'trees', 'pistes', 'heights'].includes(k)) && (lanes || streets || book || trees || pistes || heights), `Check the layers in ${file}.`);
  for (const source of [lanes, streets, book, pistes]) if (source) {
    if (source === book && source.directory) {
      check(source.directory === `tools/${slug}/book` && source.licence === 'MIT', 'Use a local book of credited observations.');
      continue;
    }
    check(source.url === 'https://overpass-api.de/api/interpreter' && source.licence === 'ODbL-1.0', 'Use OpenStreetMap via Overpass with its ODbL-1.0 licence.');
    check(!source.date || /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(source.date), 'Use a UTC date.');
  }
  if (pistes) {
    const box = pistes.area ?? area;
    const point = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && p[0] >= box[0] && p[0] <= box[2] && p[1] >= box[1] && p[1] <= box[3];
    check(pistes.hills?.length && pistes.hills.every(h => typeof h.name === 'string' && h.boundary?.length >= 3 && h.boundary.every(point)), 'Give each ski area a name and a boundary inside the survey.');
    const woods = pistes.woods;
    if (pistes.via) check(pistes.via.every(p => (p.length === 4 || p.length === 5 && p[4] >= 1 && p[4] <= 30) &&
      p.every(Number.isFinite) && Math.hypot(p[2], p[3]) <= 20), 'Give ski detours in local metres as [x, z, east, south] within 20 m of the line, with an optional half-width of 1 to 30 m.');
    if (woods) check(point(woods.at) && /^[a-z0-9-]+\/[a-z0-9-]+\.json$/.test(woods.file), 'Use forest rings from a public city file.');
  }
  if (streets) bounds(streets.area ?? area);
  if (lanes) {
    bounds(lanes.area ?? area);
    if (lanes.corner) check(Array.isArray(lanes.corner) && lanes.corner.length === 2 && lanes.corner.every(Number.isInteger), 'Use a zoom 14 tile corner.');
    if (lanes.shared) check(Array.isArray(lanes.shared) && lanes.shared.every(Number.isSafeInteger), 'List shared turn lanes by way number.');
  }
  if (book && !book.directory) {
    const tags = book.columns;
    check(tags?.wall && Object.keys(tags).every(k => ['wall', 'color', 'floors', 'year'].includes(k) && typeof tags[k] === 'string' && /^[\w:]+$/.test(tags[k])), 'Check the wall, color, floors and year tags.');
  }
  if (trees && trees !== 'installed') {
    if (trees.aerial) check(trees.aerial.url === 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export' && trees.aerial.licence === 'Public domain', 'Use public domain USGS aerial imagery.');
    check(trees.url === 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/{quadkey}.tif' && trees.licence === 'CC-BY-4.0', 'Use the CHMv2 height grid under CC-BY-4.0.');
  }
  if (heights && heights !== 'installed') {
    check(typeof heights.project === 'string' && /^[a-zA-Z0-9_-]+$/.test(heights.project) && heights.licence === 'Public domain', 'Use a public domain USGS lidar project name.');
    check(Number.isInteger(heights.year) && heights.year >= 1990 && heights.year <= new Date().getUTCFullYear(), 'Give the year of the scan.');
    // Ask for construction dates once, even when only scanning separate districts.
    if (heights.areas) {
      const a = heights.areas;
      check(Array.isArray(a) && a.length && a.length <= 32 && !heights.area, 'Give one height area or a list of up to 32 areas.');
      a.forEach(bounds);
      heights.area = [0, 1, 2, 3].map(i => (i < 2 ? Math.min : Math.max)(...a.map(box => box[i])));
    }
  }
  for (const layer of [book, trees, heights, pistes]) if (layer && layer !== 'installed') {
    layer.area ??= area;
    bounds(layer.area);
    const [s, w, n, e] = layer.area;
    check(s >= area[0] && w >= area[1] && n <= area[2] && e <= area[3], 'Keep the squares inside the survey area.');
  }
  return { area, latitude, lanes, streets, book, trees, pistes, heights };
}

async function ways({ url, date }, area, query, optional = false) {
  const data = `[out:json][timeout:120]${date ? `[date:"${date}"]` : ''}[bbox:${area}];${query}`;
  const response = await fetch(url + '?' + new URLSearchParams({ data }), { headers: { 'user-agent': 'open-source-city-game/1.0' }, signal: AbortSignal.timeout(135000) });
  check(response.ok, `OpenStreetMap answered ${response.status}`);
  const { elements, remark } = await response.json();
  check(!remark && Array.isArray(elements) && (optional || elements.length), remark || 'No matching ways. Check the area and tags.');
  return elements;
}

// Keep only measured finishes, storeys and dates. No addresses, occupants or free text.
async function fronts(source) {
  const { directory, columns, area } = source;
  if (directory) return fs.readdirSync(directory).sort().filter(f => /-(walls|signs)\.json$/.test(f)).map(f => [f, JSON.parse(fs.readFileSync(directory + '/' + f, 'utf8'))]);
  const tagged = key => `way["building"]["${key}"];`;
  const query = columns.year ? `(${tagged(columns.wall)}${tagged(columns.year)}${tagged('year_of_construction')});` : tagged(columns.wall);
  const list = await ways(source, area, query + 'out tags geom;');
  const materials = new Map(Object.entries({ granite: 'stone', marble: 'stone', cement_block: 'concrete', mirror: 'glass' }));
  const rows = [];
  for (const { id, tags, geometry: g, bounds: b } of list) {
    const value = tags[columns.wall], wall = materials.get(value) ?? value;
    const known = ['brick', 'stone', 'concrete', 'glass', 'stucco', 'wood', 'metal'].includes(wall);
    // Skip ranges and multiple dates. Only pre-war dates help choose a finish.
    const date = columns.year && (tags.year_of_construction ?? tags[columns.year]);
    const year = Number(/^(\d{4})(?:-\d{2}(?:-\d{2})?)?$/.exec(date)?.[1]);
    const old = year > 0 && year < 1945;
    if ((!known && !old) || tags['building:part'] || tags.building === 'roof') continue;
    const lat = (b.minlat + b.maxlat) / 2, lon = (b.minlon + b.maxlon) / 2;
    if (lat < area[0] || lon < area[1] || lat > area[2] || lon > area[3] || !inside(g.map(p => [p.lon, p.lat]), lon, lat)) continue;
    const color = tags[columns.color], floors = +tags[columns.floors];
    rows.push({ at: [+lat.toFixed(8), +lon.toFixed(8)], source: `https://www.openstreetmap.org/way/${id}`, sure: 0.8,
      ...(known && { wall }), ...(old && { year }), ...(/^#[a-f0-9]{6}$/i.test(color) && { color }),
      ...(known && Number.isInteger(floors) && floors > 0 && floors < 256 && { floors }) });
  }
  console.log(`${list.length - rows.length} ways skipped for finish, location or outline`);
  return [['OpenStreetMap', rows]];
}

export async function data(slug, vite) {
  const { area, latitude, lanes, streets: roads, trees, pistes: ski, book: pages, heights: laser } = sources(slug), out = `public/${slug}/`;
  const size = tileSize(originAt(latitude, 0));
  const files = pages ? book(await fronts(pages), pages.area, size) : new Map();
  if (pages) check(files.size, 'No usable fronts. Check the source before replacing the book.');
  if (lanes) {
    const box = lanes.area ?? area, corner = lanes.corner ?? tileAt(originAt(box[2], box[1]), 0, 0);
    const roads = await ways(lanes, box, 'way["highway"~"^(motorway|trunk)(_link)?$"]->.w;.w out tags geom;node(w.w)["highway"="motorway_junction"];out;');
    // An aerial can settle an unlabelled third lane. Prefer a later survey
    // with explicit directions over the photograph.
    if (lanes.shared) for (const { type, id, tags } of roads) {
      if (type === 'way' && lanes.shared.includes(id) && tags.lanes === '3' && tags.oneway !== 'yes' &&
          !Object.keys(tags).some(k => /^(lanes:|turn:lanes)/.test(k))) tags['lanes:both_ways'] = '1';
    }
    files.set('lanes.bin', freeways(roads, box, corner, latitude));
  }
  if (roads) streets(await ways(roads, roads.area ?? area, streetQuery(roads.twoLane)), size, files);
  if (ski) {
    const list = process.env.PISTES_JSON ? JSON.parse(fs.readFileSync(process.env.PISTES_JSON)).elements :
      await ways(ski, ski.area ?? area, '(way["piste:type"];way["highway"~"^(service|track)$"];);out tags geom;');
    const forest = ski.woods ? JSON.parse(fs.readFileSync('public/' + ski.woods.file)).woods : [];
    files.set('pistes.bin', pistes(ski, list, forest));
  }
  // Surveys made from local point clouds stay in place when other layers are rebuilt.
  const keep = new Set();
  for (const [kind, layer] of [['trees', trees], ['heights', laser]]) if (layer === 'installed') {
    const have = outputs(slug).filter(f => f.startsWith(`s-${kind}-`));
    check(have.length, `The installed ${kind} survey is missing.`);
    for (const f of have) keep.add(f);
    console.log(`Keeping ${have.length} installed ${kind} squares`);
  }
  if (trees && trees !== 'installed') {
    const city = trees.rides?.thickets && (await vite.ssrLoadModule(`/cities/${slug}/city.ts`)).default;
    await canopy(trees, size, files, ski?.hills, city && [city.start, ...city.stops]);
  }
  if (laser && laser !== 'installed') {
    const source = { url: 'https://overpass-api.de/api/interpreter', date: pages?.date ?? lanes?.date };
    const dated = await ways(source, laser.area, '(way["building"]["start_date"];relation["building"]["start_date"];);out tags center;', true);
    const newer = dated.filter(p => p.center && +p.tags.start_date.match(/\d{4}/)?.[0] >= laser.year).map(({ center: c }) => ({ x: mx(c.lon), z: my(c.lat) }));
    await heights(laser, files, vite, newer);
  }
  // A failed or partial download must never replace the old city.
  fs.mkdirSync(out, { recursive: true });
  for (const [name, body] of files) fs.writeFileSync(out + name, body);
  // Remove obsolete squares when the area shrinks or a source is dropped.
  for (const f of fs.readdirSync(out)) {
    if (files.has(f) || keep.has(f)) continue;
    if (generated(f) && f !== 's-index.json') fs.unlinkSync(out + f);
  }
  if (pages || roads || trees || laser) indexOfSquares(out);
  else fs.rmSync(out + 's-index.json', { force: true });
  console.log(`${out} — ${files.size} files, ${[...files.values()].reduce((sum, b) => sum + Buffer.byteLength(b), 0)} bytes before the index`);
}
