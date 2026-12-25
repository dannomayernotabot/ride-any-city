// Open photos and building outlines for tools/city.mjs. Everything fetched here is only looked at or measured.
import { appendFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const pause = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
const agent = { 'User-Agent': 'open-map-research/1.0' };
/** One request at a time. Whoever is asked to wait, waits. */
async function get(url, options) {
  for (let go = 0; ; go++) {
    const r = await fetch(url, { headers: agent, signal: AbortSignal.timeout(60000), ...options });
    if (r.ok) return r;
    if (go === 4 || ![429, 503].includes(r.status)) throw new Error(`${new URL(url).host} answered ${r.status}`);
    const wait = Math.min(120, Number(r.headers.get('retry-after')) || 15);
    console.log(`  ${new URL(url).host} is busy. Waiting ${wait} s.`);
    await pause(wait);
  }
}

const plain = (html = '') => html.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&[#\w]+;/g, ' ').replace(/\s+/g, ' ').replace(/^ ?No machine-readable author provided\. (.+?) assumed.*/, '$1').trim().slice(0, 80);
const free = /^(cc0|pd|public domain|cc[ -]by([ -]sa)?([ -]\d|$)|no restrictions)/i;
async function commons(query) {
  const url = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: 2,
    prop: 'imageinfo', iiprop: 'url|extmetadata|size|mime', iiextmetadatafilter: 'Artist|LicenseShortName', iiurlwidth: 960, ...query });
  const { query: found } = await (await get(url)).json();
  await pause(2);
  return found?.pages ?? [];
}

/** Up to four free photos of every sight, with their credits, and in the United States a public domain aerial photo. */
export async function photos(dir, slugOf, { start, stops }) {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'credits.md'), failed = [], town = slugOf(start.name).split('-');
  if (!existsSync(path)) writeFileSync(path, start.cc === 'us' ? '- U.S. Geological Survey, The National Map, https://basemap.nationalmap.gov, public domain. Aerial photos (…-air.jpg), used to measure.\n' : '');
  for (const s of stops.filter((s) => !s.everyday)) {
    const id = slugOf(s.name) || `sight-${stops.indexOf(s) + 1}`;
    if (readdirSync(dir).some((f) => f.startsWith(id + '-'))) { console.log(`${s.name} — already there`); continue; }
    // The name of the town is in every title and says nothing about the sight.
    const say = (name) => slugOf(name).replaceAll('theatre', 'theater').split('-');
    const all = say(s.name).filter((w) => w.length > 2 && w !== 'the'), own = all.filter((w) => !town.includes(w)), words = own.length ? own : all;
    let kept = 0;
    try {
      const near = await commons({ generator: 'geosearch', ggscoord: `${s.lat}|${s.lon}`, ggsradius: 300, ggslimit: 50, ggsnamespace: 6 });
      const named = await commons({ generator: 'search', gsrsearch: `filetype:bitmap ${s.name} ${start.name}`, gsrnamespace: 6, gsrlimit: 10 });
      const fits = (p) => { const title = say(p.title); return words.filter((w) => title.includes(w)).length; };
      const list = [...new Map([...named, ...near].map((p) => [p.title, p])).values()].sort((a, b) => fits(b) - fits(a));
      for (const { title, imageinfo: [i] = [] } of list) {
        const licence = plain(i?.extmetadata?.LicenseShortName?.value);
        if (kept === 4 || !fits({ title }) && kept > 1) break;
        if (!i?.thumburl || i.width < 800 || !/jpe?g|png|tiff/.test(i.mime) || !free.test(licence) || /\b(map|marker|plaque|logo)\b/i.test(title)) continue;
        writeFileSync(join(dir, `${id}-${++kept}.jpg`), Buffer.from(await (await get(i.thumburl)).arrayBuffer()));
        appendFileSync(path, `${id}-${kept}.jpg\n- ${plain(i.extmetadata.Artist?.value) || 'Unknown author'}, ${i.descriptionurl}, ${licence}. Looked at for ${s.name}, not in the game.\n`);
        await pause(2);
      }
      if (start.cc === 'us') {
        // Centre it on what the rider looks at. 240 m across, north is up.
        const a = (s.look ?? 0) * Math.PI / 180, m = 1 / 111320, k = m / Math.cos(s.lat * Math.PI / 180), lat = s.lat + 60 * Math.cos(a) * m, lon = s.lon + 60 * Math.sin(a) * k;
        const box = [lon - 120 * k, lat - 120 * m, lon + 120 * k, lat + 120 * m].map((v) => v.toFixed(6)).join();
        const r = await get(`https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export?bbox=${box}&bboxSR=4326&imageSR=3857&size=960,960&format=jpg&f=image`);
        writeFileSync(join(dir, `${id}-air.jpg`), Buffer.from(await r.arrayBuffer()));
      }
    } catch (e) { if (!kept) failed.push(s.name); console.error(`  ${e.message}`); }
    console.log(`${s.name} — ${kept} photo${kept === 1 ? '' : 's'}`);
  }
  console.log(`Open the photos in ${dir}. Delete the ones that do not help. The first one left for each sight appears beside your picture.\nThe credits are in ${path}. Copy the lines you used into NOTES.md.`);
  if (failed.length) throw new Error(`Run photos again for ${failed.join(', ')}.`);
}

const MAPS = ['https://overpass-api.de', 'https://overpass.private.coffee', 'https://overpass.kumi.systems'];
async function overpass(query) {
  for (const host of MAPS) {
    try { return (await (await get(`${host}/api/interpreter`, { method: 'POST', headers: agent, body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(45000) })).json()).elements; }
    catch (e) { console.log(`  ${new URL(host).host} did not help (${e.message}).`); }
  }
  throw new Error('None of the three map servers answered. Please try again later.');
}

/** The outer line of a building. A large one can be drawn in several pieces. */
function outlineOf(ways) {
  const same = (a, b) => a.lat === b.lat && a.lon === b.lon, pieces = ways.map((w) => [...w.geometry]), rings = [];
  while (pieces.length) {
    const ring = pieces.shift();
    for (let i; !same(ring[0], ring.at(-1)) && (i = pieces.findIndex((p) => same(p[0], ring.at(-1)) || same(p.at(-1), ring.at(-1)))) >= 0;) {
      const [next] = pieces.splice(i, 1);
      ring.push(...(same(next[0], ring.at(-1)) ? next : next.reverse()).slice(1));
    }
    rings.push(ring.slice(0, -1));
  }
  return rings.sort((a, b) => b.length - a.length);
}
const box = (ring) => [0, 1].flatMap((k) => [Math.min(...ring.map((p) => p[k])), Math.max(...ring.map((p) => p[k]))]);
const middle = (ring) => { const [a, b, c, d] = box(ring); return [(a + b) / 2, (c + d) / 2]; };
const inside = (ring, [x, z]) => ring.reduce((is, [ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length]; return (az > z) !== (bz > z) && x < ax + ((bx - ax) * (z - az)) / (bz - az) ? !is : is; }, false);

const apart = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

/** The other way round from bodiesOf in src/landmarks: from metres east and south to the frame of a model whose front faces `look`. */
const turned = (look, [x, z]) => { const a = look * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [x * c + z * s, z * c - x * s]; };

/** Prints a building from the street map ready to paste into landmarks.ts. Given a name, finds it first. */
export async function outline(what, asked, { originAt, toLocal, toLatLon }) {
  if (/^node\/\d+$/.test(what)) throw new Error('A node is only a point. Find the way or relation of the building around it on openstreetmap.org.');
  const [, kind, id] = what.match(/(way|relation)\/(\d+)/) ?? [];
  if (!id) {
    const list = await (await get('https://nominatim.openstreetmap.org/search?' + new URLSearchParams({ q: what, format: 'jsonv2', limit: 6 }))).json();
    if (!list.length) throw new Error(`The map does not know “${what}”. Add the city, or try another name.`);
    for (const p of list) console.log(`${p.osm_type}/${p.osm_id} · lat: ${(+p.lat).toFixed(6)}, lon: ${(+p.lon).toFixed(6)} · ${p.type} · ${p.display_name}`);
    return console.log('For a building, run outline again with its way or relation and the bearing its front faces.');
  }
  const all = await overpass(`[out:json][timeout:40];${kind === 'way' ? `way(${id})->.x;` : `rel(${id})->.r;.r out geom;way(r.r)->.x;`}(.x;way(around.x:15)[building];way(around.x:15)["building:part"];);out geom;`);
  const it = all.find((e) => e.type === kind && String(e.id) === id), tags = it?.tags ?? {};
  const mine = (it?.members?.filter((m) => /^(outer|outline)?$/.test(m.role)) ?? [it]).filter((e) => e?.geometry);
  if (!mine.length) throw new Error(`The map has no outline for ${kind}/${id}.`);
  const rings = outlineOf(mine), o = originAt(rings[0][0].lat, rings[0][0].lon), local = rings.map((r) => r.map((p) => toLocal(o, p.lat, p.lon)));
  // Which way each wall looks: away from the inside. The longest one of each side gives the exact bearing.
  const walls = [];
  for (const [i, a] of local[0].entries()) {
    const b = local[0][(i + 1) % local[0].length], dx = b[0] - a[0], dz = b[1] - a[1], long = Math.hypot(dx, dz);
    if (long < 1) continue;
    const out = inside(local[0], [(a[0] + b[0]) / 2 + dz / long * 0.2, (a[1] + b[1]) / 2 - dx / long * 0.2]) ? -1 : 1;
    const to = (Math.atan2(dz * out, dx * out) * 180 / Math.PI + 360) % 360, side = walls.find((w) => apart(w.to, to) < 3);
    if (!side) walls.push({ to, long, most: long });
    else { side.long += long; if (long > side.most) Object.assign(side, { to, most: long }); }
  }
  walls.sort((a, b) => b.long - a.long);
  console.log(`${tags.name ?? tags['addr:housename'] ?? `${kind}/${id}`} · ${tags.height ? `${tags.height} m high on the map` : tags['building:levels'] ? `${tags['building:levels']} storeys on the map` : 'no height on the map, so look it up'}`);
  console.log(`Its walls face ${walls.slice(0, 4).map((w) => `${w.to.toFixed(1)}° (${w.long.toFixed(0)} m)`).join(', ')}.`);
  if (asked === undefined) return console.log('Run it again with the bearing its front faces.');
  const wall = walls.find((w) => apart(w.to, asked) < 20), look = wall ? +wall.to.toFixed(1) % 360 : asked;
  const frame = local.map((r) => r.map((p) => turned(look, p))), [u0, u1, v0, v1] = box(frame.flat()), u = (u0 + u1) / 2, v = (v0 + v1) / 2;
  const a = look * Math.PI / 180, [lat, lon] = toLatLon(o, u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a));
  const body = frame.map((r) => r.map(([x, z]) => [+(x - u).toFixed(1), +(z - v).toFixed(1)])), print = (r) => `[${r.map((p) => `[${p.join(', ')}]`).join(', ')}]`;
  const own = new Set([it, ...(it.members ?? [])].map((e) => e.ref ?? e.id)), others = all.filter((e) => e.type === 'way' && !own.has(e.id))
    .map((e) => middle(e.geometry.map((p) => { const [x, z] = turned(look, toLocal(o, p.lat, p.lon)); return [x - u, z - v]; })));
  // The game leaves out a map building when its middle lies in a cleared circle.
  const least = Math.ceil(Math.hypot(...middle(body[0]))) + 3, within = others.filter((p) => body.some((r) => inside(r, p))), most = Math.ceil(Math.max(least, ...within.map((p) => Math.hypot(...p) + 1)));
  const one = !others.some((p) => !within.includes(p) && Math.hypot(...p) <= most), spots = one ? [] : within.filter((p) => Math.hypot(...p) > least);
  console.log(`lat: ${lat.toFixed(6)}, lon: ${lon.toFixed(6)}, look: ${look}, clear: ${one ? most : least}, // ${(u1 - u0).toFixed(1)} m wide, ${(v1 - v0).toFixed(1)} m deep`);
  if (spots.length) console.log(`spots: [${spots.map(([x, z]) => `[${x.toFixed(1)}, ${z.toFixed(1)}, 2]`).join(', ')}], // more roofs on the map that would stick out of your model`);
  console.log(`body: [${body.map(print).join(', ')}],`);
}
