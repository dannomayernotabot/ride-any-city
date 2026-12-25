// The lanes of the freeways, trunk roads and ramps in and around Seattle, from OpenStreetMap (ODbL), packed into public/seattle/lanes.bin:
//   node tools/seattle/freeways.mjs <roads.json>
// If there is no such file yet, it is asked for once and kept there. How to read what comes out: src/worker/lanes.ts.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Pack } from './pack.mjs';

const OUT = fileURLToPath(new URL('../../public/seattle/lanes.bin', import.meta.url));
/** South, west, north, east: Seattle, Mercer Island and both ends of all bridges. */
const TOWN = [47.475, -122.445, 47.75, -122.18];
/** Points are counted from the corner of this square of the map at zoom 14: 2048 to a square, 80 cm each. */
const TILES = 16384, EXT = 2048, CORNER = [2618, 5710], UNIT = (40075016.686 * Math.cos((47.61 * Math.PI) / 180)) / TILES / EXT;
/** Metres: a lane, and a wall between two carriageways. */
const LANE = 3.6, WALL = 0.6;

async function fetched(file) {
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')).elements;
  const query = `[out:json][timeout:120][bbox:${TOWN}];way["highway"~"^(motorway|trunk)(_link)?$"]->.w;.w out tags geom;node(w.w)["highway"="motorway_junction"];out;`;
  const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'user-agent': 'open-source-city-game/1.0' } });
  if (!r.ok) throw new Error(`OpenStreetMap answered ${r.status}`);
  fs.writeFileSync(file, await r.text());
  return fetched(file);
}

const place = ({ lat, lon }) => { const r = (lat * Math.PI) / 180; return [(((lon + 180) / 360) * TILES - CORNER[0]) * EXT, (((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * TILES - CORNER[1]) * EXT]; };
const list = (v) => (v ?? '').split(';').map((s) => s.trim()).filter((s) => s && s !== 'none');

/** One letter for each of n lanes, from left to right as they are driven. way: '', ':forward' or ':backward'. src/worker/lanes.ts says what they mean. */
function letters(t, n, way) {
  // What holds only at certain hours holds here at all of them.
  const each = (key) => { const v = (t[key + way] ?? t[`${key}${way}:conditional`])?.replace(/ @ \([^)]*\)/g, '').split('|'); return v && v.length <= n ? v : []; };
  const hov = each('hov:lanes'), bus = each('bus:lanes'), turn = each('turn:lanes');
  // For a whole ramp the word stands once. On a street it only says that buses pass there too.
  const all = (key, some) => !some.length && /^designated/.test(t[key] ?? t[`${key}:conditional`] ?? '') && (n === 1 || t.motor_vehicle === 'no' || t.access === 'no');
  return Array.from({ length: n }, (_, i) => {
    if (all('hov', hov) || hov[i] === 'designated') return 'p';
    if (all('bus', bus) || bus[i] === 'designated') return 'b';
    const d = list(turn[i] ?? (n === 1 ? t.turn : '')), left = d.some((v) => /left|reverse/.test(v)), right = d.some((v) => /right/.test(v));
    if (d.some((v) => v.startsWith('merge'))) return 'm';
    return d.includes('through') || (left && right) ? (left || right ? 'o' : '.') : left ? 'l' : right ? 'r' : '.';
  }).join('');
}

function read(elements) {
  const exits = new Map(), key = (p) => `${p.lat} ${p.lon}`, roads = [], before = new Map();
  for (const e of elements) if (e.type === 'node' && e.tags.ref) exits.set(key(e), e.tags.ref);
  const ways = elements.filter((e) => e.type === 'way' && (!e.tags.tunnel || e.tags.tunnel === 'no'));
  for (const w of ways) before.set(key(w.geometry.at(-1)), w.tags);
  for (const { tags: t, geometry: g } of ways) {
    if (!g.some((p) => p.lat > TOWN[0] && p.lat < TOWN[2] && p.lon > TOWN[1] && p.lon < TOWN[3])) continue;
    const ramp = t.highway.endsWith('_link'), motorway = t.highway.startsWith('motorway'), flips = t.oneway === 'reversible', one = flips || t.oneway === 'yes', n = +t.lanes || 0;
    let lanes = '', back = 0;
    if (n && one) { lanes = letters(t, n, flips ? ':forward' : ''); if (flips && /^\.*$/.test(lanes)) lanes = [...letters(t, n, ':backward')].reverse().join(''); }
    else if (n) {
      const both = +(t['lanes:both_ways'] ?? 0), on = +(t['lanes:forward'] ?? (t['lanes:backward'] ? n - both - t['lanes:backward'] : Math.ceil((n - both) / 2)));
      back = n - both - on;
      lanes = [...letters(t, back, ':backward')].reverse().join('') + 'c'.repeat(both) + letters(t, on, ':forward');
    }
    // What the sign says. A ramp without words of its own takes them from the lane that leads into it.
    const own = (k) => list(t[`destination${k}`] ?? t[`destination${k}:forward`]), says = before.get(key(g[0])), lane = (k) => { const v = ramp ? says?.[`destination${k}:lanes`]?.split('|') : null; return v ? list(v[/left/.test(says['turn:lanes']?.split('|')[0]) ? 0 : v.length - 1]) : []; };
    let to = [...own(''), ...own(':street')], refs = own(':ref');
    if (!to.length && !refs.length) { to = [...lane(''), ...lane(':street')]; refs = lane(':ref'); }
    // Now and then a street stands where the number of a highway should.
    to.push(...refs.filter((r) => !/\d$|^\w+[ -]\d+ \w+$/.test(r)));
    refs = refs.filter((r) => !to.includes(r)).map((r) => r.replace(/^I[ -]/, 'I-').toUpperCase());
    roads.push({ p: g.map(place), lanes, back, ramp, motorway, flips, layer: +(t.layer ?? (t.bridge ? 1 : 0)), bridge: !!t.bridge && t.bridge !== 'no', concrete: /^concrete/.test(t.surface ?? ''), mph: parseInt(t.maxspeed) || 0, bare: { no: 3, left: 2, right: 1 }[t.shoulder] ?? 0, sign: [t['junction:ref'] ?? (ramp ? exits.get(key(g[0])) : '') ?? '', [...new Set(to)].slice(0, 3).join(';'), [...new Set(refs)].slice(0, 2).join(';')].join('|') });
  }
  return roads;
}

/** The room between a road and the next one beside it, for its shoulders, in steps of 60 cm: 0 where there is enough. thin: how much narrower its lanes have to be, in steps of 10 cm. */
function room(roads) {
  const cells = new Map(), C = 40, ends = roads.map((r) => new Set(r.p.map(String)));
  roads.forEach((r, i) => { for (const [x, z] of finer(r.p, 12)) { const id = `${Math.floor(x / C)} ${Math.floor(z / C)}`; (cells.get(id) ?? cells.set(id, new Set()).get(id)).add(i); } });
  roads.forEach((r, i) => {
    // On the left, on the right, and beside other carriageways alone.
    const found = [[], [], []], p = finer(r.p, 12), wide = (o) => (o.lanes.length || 1) * (LANE / 2);
    for (let k = 1; k < p.length; k++) {
      const [ax, az] = p[k - 1], [bx, bz] = p[k], l = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / l, dz = (bz - az) / l, x = (ax + bx) / 2, z = (az + bz) / 2, least = [99, 99, 99], near = new Set();
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const j of cells.get(`${Math.floor(x / C) + u} ${Math.floor(z / C) + v}`) ?? []) near.add(j);
      for (const j of near) {
        const o = roads[j];
        // Above or below there is room enough, and where one road leaves another they have to touch.
        if (j === i || o.layer !== r.layer || [...ends[j]].some((e) => ends[i].has(e))) continue;
        for (let q = 1; q < o.p.length; q++) {
          const [cx, cz] = o.p[q - 1], ex = o.p[q][0] - cx, ez = o.p[q][1] - cz, m = Math.hypot(ex, ez) || 1, t = ((x - cx) * ex + (z - cz) * ez) / (m * m);
          if (t < 0 || t > 1 || Math.abs(ex * dx + ez * dz) < 0.94 * m) continue;
          const off = (cx + ex * t - x) * -dz + (cz + ez * t - z) * dx, free = (Math.abs(off) * UNIT - wide(r) - wide(o) - WALL) / 2;
          for (const side of [off < 0 ? 0 : 1, ...(r.ramp || o.ramp ? [] : [2])]) least[side] = Math.min(least[side], free);
        }
      }
      least.forEach((v, s) => found[s].push(v));
    }
    // A narrow place at one end does not make all of it narrow.
    const [left, right, free] = found.map((f) => f.sort((a, b) => a - b)[Math.floor(f.length * 0.15)]);
    r.room = [left, right].map((v) => (v > 3 ? 0 : Math.max(1, Math.round(v / 0.6))));
    r.thin = Math.min(6, Math.max(0, Math.round(((0.6 - free) * 20) / (r.lanes.length || 1))));
  });
}
function finer(p, step) {
  const out = [p[0]];
  for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step)); for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]); }
  return out;
}

/** Joins what goes on unchanged, and leaves out points that hardly bend the line. */
function join(roads) {
  const says = (r) => [r.kind, r.sign, r.room, r.thin].join('\n'), from = new Map(), out = [], used = new Set();
  for (const r of roads) { const k = `${r.p[0]}\n${says(r)}`; (from.get(k) ?? from.set(k, []).get(k)).push(r); }
  const next = (r) => from.get(`${r.p.at(-1)}\n${says(r)}`)?.find((o) => !used.has(o)), last = new Set(roads.map((r) => `${r.p.at(-1)}\n${says(r)}`));
  // First those that nothing leads into, then whatever goes round in a circle.
  for (const turn of [0, 1]) for (const r of roads) {
    if (used.has(r) || (!turn && last.has(`${r.p[0]}\n${says(r)}`))) continue;
    used.add(r);
    const p = [...r.p];
    for (let o = next(r); o; o = next(o)) { used.add(o); p.push(...o.p.slice(1)); }
    out.push({ ...r, p: slim(p.map((q) => q.map(Math.round)), 0.8 / UNIT) });
  }
  return out;
}
function slim(p, off) {
  if (p.length < 3) return p;
  const [ax, az] = p[0], [bx, bz] = p.at(-1), l = Math.hypot(bx - ax, bz - az) || 1;
  let most = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) { const t = Math.min(1, Math.max(0, ((p[i][0] - ax) * (bx - ax) + (p[i][1] - az) * (bz - az)) / (l * l))), d = Math.hypot(ax + (bx - ax) * t - p[i][0], az + (bz - az) * t - p[i][1]); if (d > most) { most = d; at = i; } }
  return most <= off ? [p[0], p.at(-1)] : [...slim(p.slice(0, at + 1), off).slice(0, -1), ...slim(p.slice(at), off)];
}

const file = process.argv[2];
if (!file) { console.log('node tools/seattle/freeways.mjs <roads.json>'); process.exit(1); }
const roads = read(await fetched(file));
room(roads);
for (const r of roads) r.kind = [r.lanes, r.back, r.ramp * 1 + r.bridge * 2 + r.flips * 4 + r.concrete * 8 + r.motorway * 16, r.layer, r.bare, r.mph].join(',');
const joined = join(roads).sort((a, b) => Math.floor(a.p[0][1] / 2000) - Math.floor(b.p[0][1] / 2000) || a.p[0][0] - b.p[0][0]);
const kinds = [...new Set(joined.map((r) => r.kind))].sort(), signs = [...new Set(joined.map((r) => r.sign))].sort(), pack = new Pack();
let sx = 0, sz = 0;
for (const r of joined) {
  pack.list('n').push(r.p.length); pack.list('kind').push(kinds.indexOf(r.kind)); pack.list('sign').push(signs.indexOf(r.sign)); pack.list('left').push(r.room[0]); pack.list('right').push(r.room[1]); pack.list('thin').push(r.thin);
  let [x, z] = [sx, sz];
  r.p.forEach(([u, v], i) => { pack.list('x').push(u - x); pack.list('z').push(v - z); x = u; z = v; if (!i) { sx = u; sz = v; } });
}
pack.list('text').push(...Buffer.from(JSON.stringify([kinds, signs])));
const b = pack.done();
fs.writeFileSync(OUT, b);
console.log(`${roads.length} roads, ${joined.length} joined, ${joined.reduce((a, r) => a + r.p.length, 0)} points, ${kinds.length} kinds, ${signs.length} signs, ${(b.length / 1024).toFixed(1)} kB`, pack.sizes);
