import type { VectorTile } from '@mapbox/vector-tile';
import { clamp, mix, smooth, TILES } from '../shared/geo';
import { RISE } from '../shared/types';
import type { Ground } from './geom';
import { inRing } from './rings';
import { fromStreets } from './facts';
import { within } from './pull';
import type { Elevation, MapTiles } from './sources';
import { spot } from './streets';
import { BridgeNet, clipLine, connected, deckOver, EXT, finer, floats, lengths, Pieces, RAIL, steep, touches, touching, waysOf, type Way } from './ways';

// What passes over what. The map gives each bridge a level, but no height. From where lines cross follows how high every deck has to be,
// where the ground has to rise toward a bridge, and where stairs lead up. All of it is worked out from the map and the bare height data alone,
// so that the tiles on both sides of an edge come to the same result.

/** One tile's ways in the units of the whole map, cut off at its edges. */
interface Sheet { bridges: Way[]; ground: Way[]; tracks?: Way[]; /** Platforms above the street. */ stands: number[][] }
const usual = new WeakMap<VectorTile, Sheet>(), alpine = new WeakMap<VectorTile, Sheet>();
function sheetOf(t: VectorTile, tx: number, ty: number, unit: number, paths: boolean): Sheet {
  const sheets = paths ? alpine : usual;
  let s = sheets.get(t);
  if (s) return s;
  const ground: Way[] = [], stands: number[][] = [], layer = t.layers.transportation;
  for (const w of waysOf(t, tx, ty, false, unit)) for (const p of clipLine(w.p, 0, 0, EXT, EXT)) { for (let i = 0; i < p.length; i += 2) { p[i] += tx * EXT; p[i + 1] += ty * EXT; } ground.push({ ...w, p }); }
  if (layer) for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i), q = f.properties, k = EXT / layer.extent;
    if (f.type === 3 && q.subclass === 'platform' && Number(q.layer ?? 0) > 0) stands.push(f.loadGeometry()[0].flatMap((a) => [a.x * k + tx * EXT, a.y * k + ty * EXT]));
  }
  const bridges = waysOf(t, tx, ty, true);
  // Underground concourses and building passages have no street deck above them.
  // Outside the mountains add only short tunnels confirmed by a crossing.
  const tunnels = ground.filter(w => w.tunnel && (w.rank || !paths));
  let tracks: Way[] | undefined;
  if (tunnels.length) {
    const streets = tunnels.filter(w => w.rank);
    if (streets.length && railSpans(ground, bridges, streets, unit)) tracks = ground.filter(w => w.rank === RAIL);
    const decks = bridges.filter(w => w.rank && !w.tram);
    const over = crossings(decks, [], tunnels, new Pieces(tunnels), unit, 0, () => true);
    const through = new Set(over.filter(c => c.low.rank ? decks[c.up].rank === RAIL : decks[c.up].rank < RAIL && !c.low.onFoot).map(c => c.low));
    for (const w of tunnels) if (!through.has(w)) ground.splice(ground.indexOf(w), 1);
  }
  // A path can end on a pier or be cut at a tile edge. Only reshape
  // a short span when there are actual paths to meet at both ends.
  for (const w of bridges) if (w.footbridge) w.footbridge = ends(w).every(i =>
    ground.some(o => !o.rank && !o.steps && ends(o).some(j => w.p[i] === o.p[j] && w.p[i + 1] === o.p[j + 1])));
  sheets.set(t, (s = { bridges, ground, tracks, stands }));
  return s;
}

/** Sometimes only the road is tagged as a tunnel. Give just the part of
 * each track above it a deck. The remaining rails lead up to it as usual. */
function railSpans(ground: Way[], bridges: Way[], streets: Way[], unit: number) {
  const rails = ground.filter(w => w.rank === RAIL && !w.tram && !w.metro);
  const cross = crossings(rails, [], streets, new Pieces(streets), unit, 0, () => true);
  for (const i of new Set(cross.map(c => c.up))) {
    const w = rails[i], p = w.p, s = lengths(p), end = s.at(-1)!;
    const part = (a: number, b: number) => {
      const u = spot({ p, s }, a), v = spot({ p, s }, b);
      return { ...w, p: [u.x, u.z, ...p.filter((_, k) => s[k >> 1] > a && s[k >> 1] < b), v.x, v.z] };
    };
    ground.splice(ground.indexOf(w), 1);
    let start = 0, stop = 0;
    // Include both sidewalks and merge the spans of a divided street.
    for (const c of cross.filter(c => c.up === i).sort((a, b) => a.from - b.from)) {
      const pad = (4 + c.low.half * .25) / unit, a = Math.max(0, c.from - pad), b = Math.min(end, c.to + pad);
      if (a > stop + 4) {
        if (stop) bridges.push({ ...part(start, stop), bridge: true, layer: 1 });
        ground.push(part(stop, a)); start = a;
      }
      stop = Math.max(stop, b);
    }
    if (end - stop < 4) stop = end;
    bridges.push({ ...part(start, stop), bridge: true, layer: 1 });
    if (stop < end) ground.push(part(stop, end));
  }
  return cross.length;
}

/** How high the top of a deck has to be above whatever passes below it. */
const room = (up: Way, low: Way) => (low.rank === RAIL ? 5.7 : low.rank > 1 ? 5.3 : low.rank ? 4.3 : 3.4) + (up.metro ? 0.9 : up.rank ? 0 : -0.35);

/** Two lines that cross. at: metres along the upper one and which way it is; from, to: map units along it where the lower one begins and ends. */
interface Cross { up: number; from: number; to: number; x: number; y: number; low: Way; /** Its number, if it is a bridge as well, and how far along it. */ deck: number; s: number; /** Both run the same way, one above the other. */ along: boolean }

/** A gentle rise of the ground toward the end of a bridge. */
interface Knoll { x: number; y: number; high: number; flat: number; reach: number; /** Pieces of the roads below, which stay where they are: both ends and half the width. */ low: number[] }

/** An approach carries existing streets. Only the bridge itself adds a route for traffic. */
export interface Span extends Way { count?: number; reversed?: boolean; passage?: boolean; crossing?: { g: Ground }; approaches?: Span[]; transverse?: boolean; skywalk?: boolean; shed?: boolean }
interface Roadbed { road(x: number, y: number, pad: number, least: number): boolean; fill(x: number, z: number, pad: number): number }
export interface Plan { ways: Way[]; tunnels?: Way[]; tracks?: Way[]; cut?: (x: number, z: number, y: number) => number; /** Lifts the ground toward the ends of bridges. */ raise(g: Ground): void; /** Gives every way its heights, once the ground is finished. */ finish(below: (x: number, y: number) => number, land: (x: number, y: number) => number, wet: (x: number, y: number) => boolean, road?: Roadbed): Span[] }
/** How high a footbridge over a street usually is. */
const ABOVE = 5;
const NONE: Plan = { ways: [], raise() {}, finish: () => [] };

/** The bridges of one tile with their heights. Long bridges are followed into the tiles around until they reach land. */
export async function planBridges(tx: number, ty: number, unit: number, tiles: MapTiles, elev: Elevation, area: (VectorTile | null)[], rails: number[][], missing: () => void, pathsBelow = false, keepWay?: (w: Way) => boolean, frontage = false): Promise<Plan> {
  const all: { t: Sheet; own: boolean }[] = [], seen = new Set<string>(), lost = new Set<string>(), size = EXT * TILES, reach = 450 / unit, until = performance.now() + 1800;
  // A late neighbour can shorten the run, but must never cost us the decks on our own sheet. Nor do they come down to the ground at its edge.
  area.forEach((t, q) => { const x = tx + (q % 3) - 1, y = ty + Math.floor(q / 3) - 1; if (t) { seen.add(`${x}/${y}`); all[q] = { t: sheetOf(t, x, y, unit, pathsBelow), own: q === 4 }; } });
  async function optional<T>(p: Promise<T>, end = until) {
    const got = await within(p.then((value) => ({ value }), () => null), end - performance.now());
    if (!got) missing();
    return got?.value;
  }
  const here = all.filter(Boolean), mine = new Set(here.find((s) => s.own)?.t.bridges ?? []);
  const close = (w: Way, pad: number) => { const b = box(w.p); return b[2] > tx * EXT - pad && b[0] < (tx + 1) * EXT + pad && b[3] > ty * EXT - pad && b[1] < (ty + 1) * EXT + pad; };
  // On the tighter bends the map and the model can differ by a street's width.
  const keep = (w: Way) => (!keepWay || keepWay(w)) && (w.metro !== 'monorail' || !rails.some((r) => w.p.every((x, i) => i % 2 || spotAny(r, x, w.p[i + 1]) * unit < 20)));
  const bridges = here.flatMap((s) => s.t.bridges.filter(keep)), seeds = bridges.filter((w) => close(w, reach));
  if (!seeds.length) return NONE;
  // A piece may hang together with the rest only through a tile that comes later, so all of them are kept.
  const found = [...seeds, ...bridges.filter((w) => !seeds.includes(w))];
  let ways = connected(found, seeds.length);
  // Follows whatever hangs together with these bridges, so that the tiles on both sides of an edge see the same ones. An elevated railway runs through half a city; its height depends only on what is near.
  for (let go = 0; go < 14; go++) {
    const next = new Set<string>();
    for (const w of ways) if (!w.metro) for (const i of [0, w.p.length - 2]) for (const o of touching(w.p[i], w.p[i + 1])) if (!seen.has(o)) next.add(o);
    if (!next.size || seen.size > 30) break;
    found.push(...(await Promise.all([...next].map(async (o) => { seen.add(o); const [x, y] = o.split('/').map(Number), t = await optional(tiles.get(14, x, y)); if (t === undefined) lost.add(o); return t ? sheetOf(t, x, y, unit, pathsBelow).bridges.filter(keep) : []; }))).flat());
    ways = connected(found, seeds.length);
  }
  // Always in the same order, so that every tile works out exactly the same heights.
  ways.sort((a, b) => { for (let i = 0; i < Math.min(a.p.length, b.p.length); i++) if (a.p[i] !== b.p[i]) return a.p[i] - b.p[i]; return a.p.length - b.p.length || a.rank - b.rank; });
  const ground = here.flatMap((s) => keepWay ? s.t.ground.filter(keepWay) : s.t.ground), stands = here.flatMap((s) => s.t.stands), tell = 520 / unit;
  const heights = await optional(Promise.all([elev.need((tx * EXT - tell) / size, (ty * EXT - tell) / size, ((tx + 1) * EXT + tell) / size, ((ty + 1) * EXT + tell) / size), ...ways.flatMap((w) => [0, w.p.length - 2].map((i) => elev.need(w.p[i] / size, w.p[i + 1] / size, w.p[i] / size, w.p[i + 1] / size)))]), performance.now() + 1800);
  if (heights?.includes(false)) missing();
  const raw = (x: number, y: number) => elev.at(x / size, y / size, 1.6), open = (x: number, y: number) => touching(x, y).some((o) => !seen.has(o) || lost.has(o));

  // Everything with wheels first.
  // A signed underpass needs headroom just like a street. Tell the
  // bridge planner before it sizes the approaches and lifts the banks.
  const paths = ways.filter((w) => !w.rank), walks = ground.filter((w) => !w.rank && !w.tunnel), streets = ground.filter((w) => w.rank || w.tunnel), below = new Pieces(streets), drop = new Set<Way>();
  const above = (x: number, y: number) => deckOver(x, y, unit), cross = (list: Way[], on: Way[], under = true) => crossings(list, on, under ? streets : [], under ? below : new Pieces([]), unit, reach, close);
  let decks = ways.filter((w) => w.rank);
  const begins = (x: number, y: number, dirs: [number, number][]) => {
    const c = below.at(x, y);
    for (let n = 0; n < c.length; n += 2) {
      const { rank, p } = streets[c[n]], z = p.length;
      if (rank > 1 && rank !== RAIL) for (const [e, i] of [[0, 2], [z - 2, z - 4]]) {
        const dx = p[i] - p[e], dy = p[i + 1] - p[e + 1], l = Math.hypot(dx, dy) || 1;
        if (Math.hypot(p[e] - x, p[e + 1] - y) < 4 && dirs.every(([a, b]) => (a * dx + b * dy) / l / (Math.hypot(a, b) || 1) < -0.3)) return true;
      }
    }
    return false;
  };
  const feet = afoot(paths, walks, streets, stands, decks, unit, below, cross);
  for (const w of feet.drop) drop.add(w);
  // A sidewalk passing close to a skywalk isn't a landing. Use the outlines
  // from the same map as the paths, including a tower drawn in separate parts.
  // Check that both ends cross a wall within a metre. Never detach stairs.
  let buildings: ReturnType<typeof fromStreets> | undefined;
  const wall = (x: number, y: number, dx: number, dy: number) => {
    buildings ??= fromStreets(area[4]?.layers.building, EXT).filter(b => b.hi >= 6 && !b.lo);
    x -= tx * EXT; y -= ty * EXT;
    return buildings.some(b => x + dx >= b.x0 && x + dx <= b.x1 && y + dy >= b.z0 && y + dy <= b.z1 &&
      inRing(b.rings[0], x + dx, y + dy) && !inRing(b.rings[0], x - dx, y - dy));
  };
  const skywalks = new Set<Way>();
  for (const w of feet.single) if (mine.has(w)) {
    const [x, y, u, v] = w.p, len = Math.hypot(u - x, v - y) * unit;
    if (len < 6 || len > 90 || (feet.hang.has(`${x},${y}`) && feet.hang.has(`${u},${v}`))) continue;
    const dx = (u - x) / len, dy = (v - y) / len;
    if (wall(x, y, -dx, -dy) && wall(u, v, dx, dy)) { skywalks.add(w); feet.hang.add(`${x},${y}`); feet.hang.add(`${u},${v}`); }
  }
  let x = cross(decks, decks);
  const fine = (x: number, y: number) => elev.at(x / size, y / size, .5);
  const { pads, cuts } = landings(tx, ty, unit, decks, streets, below, x, raw, fine, frontage);
  const distance = (x: number, z: number) => {
    let d = Infinity;
    for (const c of cuts) d = Math.min(d, (x - c.x) ** 2 + (z - c.z) ** 2);
    return Math.sqrt(d);
  };
  const overStreet = new Set(x.filter(c => c.deck < 0 && c.low.rank > 1 && c.low.rank < RAIL && decks[c.up].rank === RAIL && !decks[c.up].tram).map(c => decks[c.up]));
  const trackAt = (x: number, y: number) => {
    const near = below.at(x, y);
    for (let k = 0; k < near.length; k += 2) {
      const w = streets[near[k]];
      if (w.rank === RAIL && ends(w).some(i => Math.hypot(w.p[i] - x, w.p[i + 1] - y) < 4)) return true;
    }
    return false;
  };
  const sheds = new Set<Way>();
  const continues = (x: number, y: number, end?: Way) => {
    if (open(x, y)) return true;
    // A siding can stop on the bridge, or join a longer track between its
    // ends. Neither is a landing that pulls the span down through the road.
    if (end?.rank === RAIL && !end.metro && !end.tram && overStreet.has(end) && !trackAt(x, y)) return true;
    // A siding ending at a depot wall enters on an upper floor.
    if (!end?.metro || (end.layer ?? 0) < 2 || !mine.has(end)) return false;
    const p = end.p, j = p[0] === x && p[1] === y ? 2 : p.length - 4;
    const dx = x - p[j], dy = y - p[j + 1], len = Math.hypot(dx, dy) * unit;
    if (!len || !wall(x, y, dx / len, dy / len)) return false;
    sheds.add(end);
    return true;
  };
  let net = new BridgeNet(decks, unit, raw, continues, above, begins);
  // Of two decks above each other the lower one may be too short to dive below the other. Then only the upper one is there.
  const both = new Map<Way, [number, number]>();
  for (const c of x) if (c.along && c.deck >= 0) { const n = both.get(c.low) ?? [0, 0], w = decks[c.up]; n[0]++; if (net.toLand(c.up, c.from) * (w.rank > 5 ? 0.065 : 0.09) > 4) n[1]++; both.set(c.low, n); }
  for (const [w, [n, good]] of both) if (n * STEP * unit > Math.min(40, lengths(w.p).at(-1)! * unit * 0.5) && good < n / 2) drop.add(w);
  const heightOf = (n: BridgeNet, i: number, s: number, px: number, py: number) => n.height(i, s, raw(px, py), n.ways[i].bank ? 0 : above(px, py));
  /** Whether rails go on in a tunnel, so that they can't come in any higher than its mouth. */
  const bored = (w: Way) => net.ends().some((e) => e.way === w && !trackAt(e.x, e.y));
  const pinAll = (n: BridgeNet, list: Cross[], from: BridgeNet) => {
    // A deck that is lifted may lift the next one above it.
    const had = list.map(() => -Infinity), clear = list.map((c) => {
      const need = room(n.ways[c.up], c.low);
      if (drop.has(c.low) || drop.has(n.ways[c.up])) return 0;
      // A street that begins where the bridge ends does not pass below it. And where a ramp leaves another deck, it can't be high above it yet.
      if (c.deck < 0) return !c.low.tunnel && !overStreet.has(n.ways[c.up]) && n.toLand(c.up, (c.from + c.to) / 2) < c.low.half ? 0 : need;
      const far = from === n ? n.apart(c.up, c.from, c.deck, c.s, 130) * 0.045 : Infinity;
      return far < 2.5 ? 0 : Math.min(need, far);
    });
    for (let go = 0, moved = true; go < 5 && moved; go++) {
      moved = false;
      list.forEach((c, i) => {
        if (!clear[i]) return;
        const bed = cuts.length && c.low.rank === 7 && distance((c.x - tx * EXT) * unit, (c.y - ty * EXT) * unit) < 35 ? fine : raw;
        const y = (c.deck < 0 ? bed(c.x, c.y) + (c.low.bridge ? ABOVE : 0) : heightOf(from, c.deck, c.s, c.x, c.y)) + clear[i];
        if (y < had[i] + 0.1) return;
        had[i] = y; moved = true;
        const hard = !c.along && !(n.ways[c.up].rank === RAIL && !c.low.tunnel && n.toLand(c.up, (c.from + c.to) / 2) < 60 && bored(n.ways[c.up])) && (c.deck >= 0 || c.low.rank > 1 || !!c.low.tunnel);
        n.pin(c.up, c.from, y, hard); n.pin(c.up, c.to, y, hard);
      });
      if (moved) n.settle();
      if (from !== n) break;
    }
  };
  // Footbridges below an elevated road count as well.
  const high = [...feet.up].filter((w) => w.bridge && !drop.has(w)), beneath = cross(decks, high, false).filter((c) => !c.along).map((c) => ({ ...c, deck: -1 }));
  pinAll(net, x, net); pinAll(net, beneath, net);
  // A deck can't rise from the very kerb of the street that it crosses, and rails can't climb like a road. So the way up begins before the bridge, between walls.
  const approachesByWay = new Map<Way, Way>();
  const banks = net.ends().filter((e) => e.rise > 0.5 && !e.way.tram).flatMap((e) => bankOf(e, streets, below, unit, approachesByWay));
  if (banks.length) {
    decks = [...decks, ...banks];
    net = new BridgeNet(decks, unit, raw, continues, above, begins); x = cross(decks, decks).filter((c) => !decks[c.up].bank && !c.low.bank);
    pinAll(net, x, net); pinAll(net, beneath, net);
  }
  const knolls: Knoll[] = [];
  for (const e of net.ends()) if (e.rise > 0.35 && e.way.rank !== RAIL) {
    // The street and its turning lanes meet on the same bank. A separate
    // mound for each short span puts a hill beyond the service drive.
    if (cuts.length && e.way.rank <= 5 && pads.some(a => Math.hypot((e.x - tx * EXT) * unit - a.x, (e.y - ty * EXT) * unit - a.y) < 45)) continue;
    const low = x.filter((c) => c.deck < 0 && !c.along && Math.hypot(c.x - e.x, c.y - e.y) * unit < 130).flatMap((c) => cutOut(c.low.p, c.x, c.y, 34 / unit).flatMap((p) => { const o: number[] = []; for (let i = 0; i + 3 < p.length; i += 2) o.push(p[i], p[i + 1], p[i + 2], p[i + 3], c.low.half); return o; }));
    knolls.push({ x: e.x, y: e.y, high: e.rise, flat: e.way.half + 2, reach: (e.rise * 1.25) / (e.way.rank > 5 ? 0.065 : 0.085), low });
  }
  const bump = (px: number, py: number) => knolls.reduce((m, k) => Math.max(m, lift(k, px, py, unit)), 0);
  if (knolls.length) net.settle(bump);

  // Then everybody on foot. A footbridge that crosses a street is reached by stairs, or by a lift that the map does not show.
  const soil = (px: number, py: number) => raw(px, py) + bump(px, py), on = new Pieces(decks);
  const deckAt = (px: number, py: number) => { const c = on.at(px, py); for (let n = 0; n < c.length; n += 2) { const w = decks[c[n]], q = spotOn(w.p, c[n + 1], px, py); if (!drop.has(w) && q.d * unit < w.half + 1) return heightOf(net, c[n], q.s, px, py); } return null; };
  const walk = new BridgeNet(feet.ways, unit, (px, py) => (feet.tops.has(`${px},${py}`) ? deckAt(px, py) : null) ?? soil(px, py), (px, py) => open(px, py) || feet.hang.has(`${px},${py}`), (px, py) => (feet.lifted.has(`${px},${py}`) ? 0 : above(px, py)));
  pinAll(walk, feet.over.filter((c) => c.deck < 0), walk);
  pinAll(walk, feet.over.filter((c) => c.deck >= 0), net);

  const flat = (n: BridgeNet, i: number) => n.ways[i].bank || (n === walk && feet.up.has(n.ways[i])), own = (w: Way) => !drop.has(w) && (mine.has(w) || (w.bank || !w.bridge ? close(w, -1) : false));
  const list: { w: Way; net: BridgeNet; i: number }[] = [];
  for (const n of [net, walk]) n.ways.forEach((w, i) => { if (own(w)) list.push({ w, net: n, i }); });
  let grid: Ground | undefined;
  const sheet = here.find(s => s.own)?.t;
  const local = (w: Way) => ({ ...w, p: w.p.map((v, i) => v - (i % 2 ? ty : tx) * EXT) });
  return {
    ways: list.map((l) => l.w),
    // Let the freeway grader smooth the bottom along its own lanes.
    cut: cuts.length ? (x, z, h) => {
      const d = distance(x, z);
      if (d > 150) return h;
      const y = fine(tx * EXT + x / unit, ty * EXT + z / unit);
      return h - clamp(h - y, 0, 4) * (1 - smooth(35, 150, d));
    } : undefined,
    tunnels: sheet?.ground.filter(w => w.tunnel && (w.rank || !pathsBelow)).map(local),
    tracks: sheet?.tracks?.map(local),
    raise(g) {
      grid = g;
      const n = g.n, at = (i: number) => (i * g.cell) / unit;
      const some = knolls.filter((k) => k.x + (k.reach + k.flat) / unit > tx * EXT && k.x - (k.reach + k.flat) / unit < (tx + 1) * EXT && k.y + (k.reach + k.flat) / unit > ty * EXT && k.y - (k.reach + k.flat) / unit < (ty + 1) * EXT);
      if (some.length) for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) g.h[j * (n + 1) + i] += some.reduce((m, k) => Math.max(m, lift(k, tx * EXT + at(i), ty * EXT + at(j), unit)), 0);
      // Grading the street can fill a short tunnel on the trail underneath.
      // Bring the bank back down towards the measured trail, fading out on either side.
      if (pathsBelow) for (const c of x) if (c.low.tunnel && !c.along && !drop.has(decks[c.up])) {
        const a = (c.x - tx * EXT) * unit / g.cell, b = (c.y - ty * EXT) * unit / g.cell;
        const h = raw(c.x, c.y);
        if (a < 1 || b < 1 || a > n - 1 || b > n - 1 || g.height(a * g.cell, b * g.cell) < h + 1) continue;
        for (let j = Math.max(1, Math.ceil(b - 3)); j <= b + 3 && j < n; j++) for (let i = Math.max(1, Math.ceil(a - 3)); i <= a + 3 && i < n; i++) {
          const o = j * (n + 1) + i;
          g.h[o] -= clamp(g.h[o] - h, 0, 6) * (1 - smooth(1, 3, Math.hypot(a - i, b - j)));
        }
      }
    },
    finish(bed, land, wet, road) {
      // A pier or a tongue of land in the water does not lift the deck above it. Close to the edge of the tile nobody knows what lies beyond, so there it is left alone.
      const calm = (x: number, y: number, g: number) => {
        const r = 14 / unit;
        if (x - r < tx * EXT || y - r < ty * EXT || x + r > (tx + 1) * EXT || y + r > (ty + 1) * EXT) return g;
        const around = [0, 1, 2, 3, 4, 5, 6, 7].map((a) => bed(x + Math.cos((a * Math.PI) / 4) * r, y + Math.sin((a * Math.PI) / 4) * r)).sort((a, b) => a - b);
        return Math.min(g, around[4]);
      };
      // The tile next door has to come to the same height, and neither knows how the other one shapes its ground. So toward the edge and beyond it only what was measured counts.
      const lies = (x: number, y: number) => { const t = smooth(0, 40, Math.min(x - tx * EXT, (tx + 1) * EXT - x, y - ty * EXT, (ty + 1) * EXT - y) * unit); return t > 0 ? mix(soil(x, y), bed(x, y), t) : soil(x, y); };
      const flush = (x: number, y: number) => mix(soil(x, y), land(x, y), smooth(0, 40, Math.min(x - tx * EXT, (tx + 1) * EXT - x, y - ty * EXT, (ty + 1) * EXT - y) * unit));

      const out: Span[] = list.map(({ w, net: n, i }) => {
        const p = finer(w.p, (w.rank ? 10 : 5) / unit), s = lengths(p), last = s.length - 1;
        let slope = steep(w) * unit;
        const bare = s.map((_, k) => lies(p[k * 2], p[k * 2 + 1])), away = s.map((v) => n.toLand(i, v));
        // From the floats to the shore rails are as steep as they get.
        if (w.rank === RAIL && s.some((_, k) => floats(p[k * 2], p[k * 2 + 1], unit)[0])) slope *= 1.6;
        const y = s.map((v, k) => {
          const px = p[k * 2], py = p[k * 2 + 1], end = 1 - smooth(0, w.rank ? 32 : 9, away[k]), g = mix(end < 1 ? calm(px, py, bare[k]) : 0, soil(px, py), end), top = land(px, py);
          // Where it ends, it ends exactly on the street as it was built, not on the height that was measured there.
          const float = floats(px, py, unit), y0 = mix(n.height(i, v, w.bank ? soil(px, py) : g, flat(n, i) ? 0 : above(px, py)), g + float[1], float[0] * (1 - end)), off = end ? clamp(top - soil(px, py), -5, 5) * end : 0;
          return w.bank ? Math.max(top - 0.3, y0 + off) : y0 + off;
        });
        // How high it is above the land is only a guess. So where a hillside would lift a freeway faster than it can climb, it lies nearer to the hill, as long as there is room for what passes below.
        if (w.rank > 5 && w.rank < RAIL && !w.bank) {
          const need = s.map((v, k) => Math.max(n.height(i, v, -1e3), bare[k] + 0.5, away[k] > 9 ? flush(p[k * 2], p[k * 2 + 1]) + 0.3 : -Infinity));
          for (let k = 1; k < last; k++) y[k] = Math.min(y[k], Math.max(need[k], y[k - 1] + (s[k] - s[k - 1]) * slope));
          for (let k = last - 1; k > 0; k--) y[k] = Math.min(y[k], Math.max(need[k], y[k + 1] + (s[k + 1] - s[k]) * slope));
        }
        // Boats pass below a bridge over a canal, so it bulges as far as its ramps let it.
        if (!w.bank) s.forEach((_, k) => { if (away[k] > 2 && away[k] < 80 && wet(p[k * 2], p[k * 2 + 1])) y[k] = Math.max(y[k], Math.min(bare[k] + (w.rank ? 2.5 : 2.2), y[k] + away[k] * (w.rank ? 0.075 : 0.09))); });
        // Nothing sticks out of a deck, and what lifts it does so gently. The ends stay as they are, because the next piece begins there.
        for (let k = 1; k < last; k++) if (away[k] > 9) y[k] = Math.max(y[k], bare[k] + 0.5);
        if (w.rank) {
          for (let k = 1; k < last; k++) y[k] = Math.max(y[k], y[k - 1] - (s[k] - s[k - 1]) * slope);
          for (let k = last - 1; k > 0; k--) y[k] = Math.max(y[k], y[k + 1] - (s[k + 1] - s[k]) * slope);
          for (let go = 0; go < (w.rank > 5 && w.rank < RAIL ? 6 : 2); go++) { const was = y.slice(); for (let k = 1; k < last; k++) y[k] = (was[k - 1] + was[k] * 2 + was[k + 1]) / 4; }
        }
        // High up and straight on, a few points are enough.
        const keep = [0], l = 1 / unit;
        for (let k = 1; k < last; k++) {
          const a = keep[keep.length - 1], b = k + 1, dx = p[b * 2] - p[a * 2], dy = p[b * 2 + 1] - p[a * 2 + 1], d = Math.hypot(dx, dy) || 1;
          let need = d > 44 * l;
          for (let m = a + 1; m <= k && !need; m++) need = y[m] - bare[m] < 4.5 || Math.abs((p[m * 2] - p[a * 2]) * dy - (p[m * 2 + 1] - p[a * 2 + 1]) * dx) / d > 0.06 * l || Math.abs(mix(y[a], y[b], (s[m] - s[a]) / (s[b] - s[a])) - y[m]) > 0.05;
          if (need) keep.push(k);
        }
        if (last) keep.push(last);
        return { ...w, skywalk: skywalks.has(w), shed: sheds.has(w), p: keep.flatMap((k) => [p[k * 2], p[k * 2 + 1]]), y: keep.map((k) => y[k]) };
      });
      if (grid && !grid.fill) {
        if (road) serviceDrives(grid, tx, ty, unit, pads, streets, feet.pavement, below, road, out, close);
        if (high.length >= 2) approaches(grid, tx, ty, unit, list, out, streets, walks, below, x, raw, land);
        if (road && frontage) sideStreets(grid, tx, ty, unit, list, out, streets, below, x, land);
      }
      if (grid) {
        // A lower layer may already be in a cutting. Check the finished
        // decks without lifting the street network above it a second time.
        // A footway on a lower storey need not be a trail through the bank.
        const low = ground.filter(w => !w.rank && !w.steps && (w.tunnel || (!w.onFoot && (w.layer ?? 0) < 0)));
        // A freeway beside an abutment can be closer than one height sample.
        if (!grid.fine) for (const c of x) {
          const w = decks[c.up];
          if (c.deck < 0 && !c.along && c.low.rank === 7 && w.rank >= 2 && w.rank <= 5 && !low.includes(c.low)) low.push(c.low);
        }
        if (low.length || out.some(w => w.footbridge)) passages(grid, tx, ty, unit, low, out);
      }
      return out;
    },
  };
}

/** The survey can measure the top of the bridge instead of the path under it.
 * Cut a shallow trough across the full road width, including the sidewalks.
 * Use the finished deck heights: the end of the span may be much lower than its middle. */
function passages(g: Ground, tx: number, ty: number, unit: number, paths: Way[], spans: Span[]) {
  const roads = spans.filter(w => w.rank && w.rank < RAIL && !w.lay && !w.crossing);
  const factor = 4, n = factor * g.n, step = g.size / n, cuts = new Map<number, number>();
  for (const { up, x, y, low } of crossings(roads, [], paths, new Pieces(paths), unit, 0, () => true)) {
    const w = roads[up];
    let i = 0;
    while (i + 4 < w.p.length && spotOn(w.p, i, x, y).d > .01) i += 2;
    const a = spotOn(w.p, i, x, y), len = Math.hypot(w.p[i + 2] - w.p[i], w.p[i + 3] - w.p[i + 1]);
    const t = ((x - w.p[i]) * a.dx + (y - w.p[i + 1]) * a.dy) / len;
    const top = mix(w.y![i / 2], w.y![i / 2 + 1], t);
    const u = (x - tx * EXT) * unit, v = (y - ty * EXT) * unit;
    const gap = top - g.height(u, v);
    if (gap > 4.2) continue;
    if (low.rank) {
      if (w.rank < 2 || w.rank > 5 || w.ramp || !w.layer || gap < 0.6) continue;
      // Only cut where the highway fits below a low end of the span.
      const edge = Math.min(...ends(w).map(k => Math.hypot(w.p[k] - x, w.p[k + 1] - y) * unit)) - low.half;
      if (edge <= 0 || edge > g.cell || Math.min(u, v, g.size - u, g.size - v) < w.half + 34) continue;
    } else w.passage = true;
    if (g.fine) continue;
    let j = 0;
    while (j + 4 < low.p.length && spotOn(low.p, j, x, y).d > .01) j += 2;
    const b = spotOn(low.p, j, x, y);
    const reach = w.half + 34, flat = low.rank ? low.half - 1 : low.half + step, clear = low.rank ? 4.7 : 3.25;
    for (let r = Math.max(1, Math.ceil((v - reach) / step)); r < n && r * step < v + reach; r++) for (let q = Math.max(1, Math.ceil((u - reach) / step)); q < n && q * step < u + reach; q++) {
      const dx = q * step - u, dz = r * step - v, side = Math.abs(dx * b.dy - dz * b.dx);
      const past = Math.max(0, Math.abs(dx * a.dy - dz * a.dx) - w.half - 3);
      const fade = (1 - smooth(flat, flat + (low.rank ? 2 : 3), side)) * (1 - smooth(8, low.rank ? 31 : 24, past));
      if (!fade) continue;
      const h = g.height(q * step, r * step), limit = top - clear + past * 0.08, k = r * (n + 1) + q;
      if (h > limit) cuts.set(k, Math.min(cuts.get(k) ?? h, mix(h, limit, fade)));
    }
  }
  // A small stream is often narrower than a height sample. Remove a
  // false summit under a short straight trail bridge, keeping both banks.
  if (!g.fine) for (const w of spans) if (w.footbridge) {
    const p = w.p, x = (p[0] - tx * EXT) * unit, z = (p[1] - ty * EXT) * unit;
    const dx = (p.at(-2)! - p[0]) * unit, dz = (p.at(-1)! - p[1]) * unit, len = Math.hypot(dx, dz);
    if (len < 10 || len > 22) continue;
    const a = g.height(x, z), b = g.height(x + dx, z + dz), u = x + dx / 2, v = z + dz / 2;
    if (g.height(u, v) < Math.max(a, b) + .25 || Math.abs(a - b) > 1) continue;
    for (let r = Math.max(1, Math.ceil((v - 10) / step)); r < n && r * step < v + 10; r++) for (let q = Math.max(1, Math.ceil((u - 10) / step)); q < n && q * step < u + 10; q++) {
      const X = q * step - u, Z = r * step - v, along = Math.abs(X * dx + Z * dz) / len, side = Math.abs(X * dz - Z * dx) / len;
      // Ease back into the bank at the rail. A full-width trench can
      // undermine the neighbouring waterfront and its retaining wall.
      if (along >= len * .31 || side >= w.half + step * 1.5) continue;
      const i = r * (n + 1) + q, h = g.height(q * step, r * step);
      const bed = mix(Math.min(a, b) - 1 + along * .17, h, smooth(w.half, w.half + step * 1.5, side));
      if (bed < h) cuts.set(i, Math.min(cuts.get(i) ?? h, bed));
    }
  }
  if (cuts.size) g.refine(factor, cuts, true);
}

const LANDING = 175;

/** A short street bridge with local drives along the sides of a freeway.
 * Follow the crossing beyond both abutments, including a gap between decks. */
function landings(tx: number, ty: number, unit: number, decks: Way[], streets: Way[], below: Pieces, cross: Cross[], raw: (x: number, y: number) => number, fine: typeof raw, frontage: boolean) {
  const pads: { x: number; y: number; u: number; v: number; high: number; side: number }[] = [], cuts: { x: number; z: number }[] = [];
  const size = EXT * unit;
  const over = new Set(cross.filter(c => c.deck < 0 && c.low.rank === 7 && !c.low.ramp).map(c => c.up));
  for (const [i, w] of decks.entries()) {
    if (!over.has(i) || w.rank < 2 || w.rank > 5 || w.ramp || w.bank || w.layer !== 1) continue;
    const [ax, ay] = w.p, bx = w.p.at(-2)!, by = w.p.at(-1)!, l = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / l, dy = (by - ay) / l, len = l * unit;
    if (len < 15 || len > 180) continue;
    const under = cross.filter((c) => c.up === i);
    if (under.some(c => c.deck >= 0 || c.low.rank !== 7)) continue;
    const need = Math.max(...under.map(c => raw(c.x, c.y) + room(w, c.low)));
    let high = need + .9;
    if (!frontage) {
      // When the ordinary clearance already fits between the banks, leave
      // the street alone. Otherwise check for a cut blurred by averaging.
      const d = 40 / unit, left = fine(ax - dx * d, ay - dy * d), right = fine(bx + dx * d, by + dy * d);
      if (Math.min(left, right) >= need || Math.abs(left - right) > 2) continue;
      const bottom = Math.max(...under.map(c => fine(c.x, c.y)));
      if (Math.min(left, right) < bottom + 3) continue;
      high = Math.max((left + right) / 2, bottom + room(w, under[0].low) + .15);
    }
    const [a, b] = [-1, 1].map((sign) => {
      const x = sign < 0 ? ax : bx, y = sign < 0 ? ay : by, reach = sign * 75 / unit;
      const near = below.along(x, y, x + dx * reach, y + dy * reach);
      let best;
      for (let j = 0; j < near.length; j += 2) {
        const o = streets[near[j]], k = near[j + 1];
        if (o.rank < 2 || o.rank > 5 || !o.oneway || !paved(o) || o.layer) continue;
        const a = o.p[k] - x, b = o.p[k + 1] - y, u = o.p[k + 2] - o.p[k], v = o.p[k + 3] - o.p[k + 1], run = Math.hypot(u, v), det = dx * v - dy * u;
        if (!run || Math.abs(det) < run * 0.7) continue;
        const d = sign * (a * v - b * u) / det * unit, t = (a * dy - b * dx) / det;
        if (d < -1 || d > 75 || t < -0.03 || t > 1.03 || (best && d >= best.d)) continue;
        best = { x: x + sign * d * dx / unit, y: y + sign * d * dy / unit, u: u / run, v: v / run, sign, d };
      }
      // A drive may end at the junction, or serve only one side of a cutting.
      // Without a mapped cross street, keep the landing square to the span.
      return best ?? { x, y, u: -dy, v: dx, sign, d: undefined };
    });
    if ((frontage && a.d === undefined && b.d === undefined) || Math.abs(a.u * b.u + a.v * b.v) < 0.8) continue;
    // At a ramp we need both banks mapped to tell the approach from the merge.
    if ((a.d === undefined || b.d === undefined) && under.some((c) => c.low.ramp)) continue;
    if (!frontage) for (const c of under) cuts.push({ x: (c.x - tx * EXT) * unit, z: (c.y - ty * EXT) * unit });
    for (const e of [a, b]) {
      const x = (e.x - tx * EXT) * unit, y = (e.y - ty * EXT) * unit;
      if (Math.min(x, y, size - x, size - y) >= -LANDING) pads.push({ x, y, u: e.u, v: e.v, high, side: Math.sign((dx * e.v - dy * e.u) * e.sign) });
    }
  }
  return { pads, cuts };
}

function serviceDrives(g: Ground, tx: number, ty: number, unit: number, pads: ReturnType<typeof landings>['pads'], streets: Way[], pavement: ReturnType<typeof afoot>['pavement'], below: Pieces, { road, fill }: Roadbed, out: Span[], close: (w: Way, pad: number) => boolean) {
  if (!pads.length) return;
  const factor = 3, reach = LANDING;
  g.junctions = pads;
  // Two adjacent bridges can share one junction.
  const heights = pads.map((a) => Math.max(...pads.map((b) => Math.hypot(b.x - a.x, b.y - a.y) < 70 ? b.high : -Infinity)));
  pads.forEach((a, i) => a.high = heights[i]);
  // Work in metres from the tile corner. Both tiles see the same bridge and its two
  // junctions. Carry the height over the carriageways, then taper into the neighbourhood.
  const n = g.n * factor, cell = g.cell / factor, tops = new Map<number, number>();
  const level = (e: typeof pads[number], x: number, z: number, base: number) => {
    const along = Math.abs(x * e.u + z * e.v), across = Math.abs(z * e.u - x * e.v);
    const h = e.high - Math.max(0, along - 45, across - 52) * 0.047;
    return mix(h, base, smooth(125, reach, Math.hypot(x, z)));
  };
  const grade = (x: number, z: number, base: number) => {
    let h = -Infinity;
    for (const e of pads) {
      const dx = x - e.x, dz = z - e.y;
      if (dx * dx + dz * dz < reach * reach) h = Math.max(h, level(e, dx, dz, base));
    }
    return h;
  };
  // A lane or ramp under the crossing keeps every grid corner that can support it.
  const range = (v: number) => [Math.max(0, Math.ceil((v - reach) / cell)), Math.min(n, Math.floor((v + reach) / cell))];
  // Neighbouring landings overlap. The same grid corner only needs one street search.
  const streetsAt = new Uint8Array((n + 1) ** 2);
  for (const e of pads) {
    const [i0, i1] = range(e.x), [j0, j1] = range(e.y);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i * cell, z = j * cell, o = j * (n + 1) + i;
      // Keep the middle of the cutting low, including the islands between lanes.
      const inside = ((z - e.y) * e.u - (x - e.x) * e.v) * e.side;
      if (inside > 16) {
        if (!streetsAt[o]) streetsAt[o] = road(x, z, cell, 2) ? 1 : 2;
        if (streetsAt[o] === 2) continue;
      }
      const was = g.bare(x, z), h = level(e, x - e.x, z - e.y, was);
      const previous = tops.get(o) ?? was;
      if (h <= previous) continue;
      const y = mix(was, h, fill(x, z, cell * Math.SQRT2));
      if (y > previous) tops.set(o, y);
    }
  }
  const crossing = { g }, arms: Span[] = [];
  let owner: Span | undefined;
  const local = (p: number[], i: number) => [(p[i] - tx * EXT) * unit, (p[i + 1] - ty * EXT) * unit];
  for (const w of out) {
    if (w.rank > 5 || w.steps || w.layer !== 1) continue;
    const y = w.y!.map((h, i) => {
      const [x, z] = local(w.p, i * 2), high = grade(x, z, h);
      // A turning lane shares the landing with the walk beside it. A higher
      // span may be clearing another lane beyond this junction.
      if (w.oneway && w.rank && h < high + .35 && pads.some(e => e.high === high)) return high;
      return Math.max(h, high);
    });
    if (!y.some((h, i) => h !== w.y![i])) continue;
    w.frontage = true;
    // The ground beside a service drive falls away into the cut. Bridge
    // the last gap to its kerb, square to the deck even if the path bends.
    if (!w.rank && !w.bank && paved(w)) for (const i of ends(w)) {
      const h = y[i / 2], j = i ? i - 2 : 2;
      if (h === w.y![i / 2]) continue;
      const a = w.p[i], b = w.p[i + 1], u = a - w.p[j], v = b - w.p[j + 1], len = Math.hypot(u, v);
      if (!len) continue;
      const dx = u / len, dz = v / len, [x, z] = local(w.p, i);
      if (!pavement(a, b, dx, dz)) continue;
      let s = 0;
      while (s < 2 * cell && !road(x + s * dx, z + s * dz, 0, 2)) s += .5;
      if (!s || s >= 2 * cell || road(x + s * dx, z + s * dz, 0, 6)) continue;
      arms.push({ ...w, bank: true, transverse: true, crossing, p: [a, b, a + s * dx / unit, b + s * dz / unit], y: [h, h] });
    }
    w.y = y;
    if (w.rank) owner = w;
  }
  if (tops.size) g.refine(factor, tops);
  if (!owner) return;
  out.push(...pavements(out, unit));
  // Only where a street and the cutting share a triangle does it take a separate bank
  // to keep both wheel tracks at street height. It carries no extra traffic route.
  const roads = new Set<Way>();
  for (const e of pads) {
    const x = tx * EXT + e.x / unit, z = ty * EXT + e.y / unit, r = reach / unit;
    const near = below.along(x - r, z - r, x + r, z + r);
    for (let i = 0; i < near.length; i += 2) {
      const w = streets[near[i]];
      if (w.rank > 1 && w.rank < 6 && !w.layer && !w.dirt && !w.tunnel && close(w, -1)) roads.add(w);
    }
  }
  for (const w of roads) {
    const p = finer(w.p, 5 / unit), y: number[] = [];
    const limit = Math.min(11, Math.hypot(p.at(-2)! - p[0], p.at(-1)! - p[1]) * unit / 2);
    const corners = ends(w).map((e) => {
      const [x, z] = local(w.p, e), h = g.bare(x, z);
      return { x, z, h: Math.max(h, grade(x, z, h)) };
    });
    let from = -1, extra = false;
    for (let j = 0; j < p.length; j += 2) {
      const [x, z] = local(p, j), k = j ? j - 2 : 2, i = j / 2;
      const dx = p[k] - p[j], dz = p[k + 1] - p[j + 1], f = w.half / (Math.hypot(dx, dz) || 1);
      const ground = g.bare(x, z), high = grade(x, z, ground);
      // Carry a junction across the width of the incoming road.
      let h = Math.max(ground, high);
      if (h > ground + 0.02) for (const e of corners) {
        const d = Math.hypot(e.x - x, e.z - z);
        if (d < limit) h = Math.max(ground, mix(e.h, high, smooth(5, 11, d)));
      }
      y.push(h);
      const need = high > ground + 0.018 || (high > ground - 1.5 && [-1, 1].some((s) => y[i] > g.bare(x - s * f * dz, z + s * f * dx) + w.half * 0.06));
      // Leave a full grid cell beyond a steep edge, including on the inside of a bend.
      if (need && from < 0) from = Math.max(0, i - (h > ground + 0.4 ? 2 : 1));
      const keep = need || extra;
      extra = need && h > ground + 0.4;
      if (from < 0 || (keep && j + 2 < p.length)) continue;
      arms.push({ ...w, p: p.slice(from * 2, j + 2), y: y.slice(from, i + 1), bridge: true, bank: true, transverse: true, frontage: true, crossing });
      from = -1;
    }
  }
  if (arms.length) { owner.approaches = arms; owner.crossing = crossing; }
}

/** At a divided freeway both spans can have parallel footbridges drawn
 * well beyond the kerbs. Carry their pavement across the shared bank too. */
function pavements(spans: Span[], unit: number) {
  const walks = spans.filter(w => !w.rank && w.layer === 1 && paved(w) && !w.bank), strips: Span[] = [];
  if (walks.length < 4) return strips;
  for (const bank of spans) {
    if (!bank.frontage || !bank.bank || bank.rank < 2 || bank.rank > 5 || bank.oneway) continue;
    const [x, z] = bank.p, dx = bank.p.at(-2)! - x, dz = bank.p.at(-1)! - z, len = Math.hypot(dx, dz);
    if (!len) continue;
    const side = (a: number, b: number) => ((b - z) * dx - (a - x) * dz) * unit / len;
    const range = (w: Span) => ends(w).map(i => ({ at: ((w.p[i] - x) * dx + (w.p[i+1] - z) * dz) * unit / len, h: w.y![i/2] })).sort((a, b) => a.at - b.at);
    const roads = ends(bank).map(i => spans.find(w => !w.bank && w.layer === bank.layer && w.rank === bank.rank && !w.oneway && w.half === bank.half &&
      ends(w).some(j => bank.p[i] === w.p[j] && bank.p[i+1] === w.p[j+1])));
    const decks = [roads[0], bank, roads[1]].filter((w): w is Span => !!w);
    if (decks.length !== 3 || roads[0] === roads[1] || decks.some(w => w.p.some((v, i, p) => !(i%2) && Math.abs(side(v, p[i+1])) > 1))) continue;
    const pair: Span[] = [];
    for (const sign of [-1, 1]) {
      const gap = (w: Span, i: number) => sign * side(w.p[i], w.p[i+1]) - bank.half - w.half;
      const paths = [decks[0], decks[2]].flatMap(w => {
        const road = range(w);
        const matches = walks.filter(o => range(o).every(({ at, h }, i) => Math.abs(at - road[i].at) < 12 && Math.abs(h - road[i].h) < 1) &&
          o.p.every((_, i) => i%2 || (gap(o, i) > 3 && gap(o, i) < 8)));
        return matches.length === 1 ? matches : [];
      });
      if (paths.length !== 2 || paths[0] === paths[1]) break;
      const gaps = paths.flatMap(w => ends(w).map(i => gap(w, i))), width = Math.max(...gaps);
      if (width - Math.min(...gaps) > 1.5) break;
      const off = sign * (bank.half + width / 2) / (unit * len);
      for (const deck of decks) pair.push({ ...paths[0], frontage: true, half: width / 2,
        p: deck.p.map((v, i) => v + (i%2 ? dx : -dz) * off), y: deck.y!.slice() });
    }
    if (pair.length === 6) strips.push(...pair);
  }
  return strips;
}

/** Sometimes a bridge is split precisely where a side street ends on it. The
 * two halves already meet. Carry the side street up to their shared end. */
function sideStreets(g: Ground, tx: number, ty: number, unit: number, list: { w: Way; i: number }[], out: Span[], streets: Way[], below: Pieces, cross: Cross[], land: (x: number, y: number) => number) {
  for (const [j, { w, i }] of list.entries()) {
    if (w.rank < 2 || w.rank > 5 || w.oneway || w.bank || w.layer !== 1 || out[j].crossing || !cross.some((c) => c.up === i && c.low.rank === 7 && c.deck < 0)) continue;
    for (const e of ends(out[j])) {
      const { p, y } = out[j], x = p[e], z = p[e + 1], h = y![e / 2], q = e ? e - 2 : 2;
      if (Math.min(x - tx * EXT, (tx + 1) * EXT - x, z - ty * EXT, (ty + 1) * EXT - z) * unit < 100 || h < land(x, z) + 1.5) continue;
      const dx = p[q] - x, dz = p[q + 1] - z, d = Math.hypot(dx, dz);
      const along = (a: number, b: number) => ((a - x) * dx + (b - z) * dz) / (d * Math.hypot(a - x, b - z));
      const other = out.find((v) => v !== out[j] && !v.crossing && !v.bank && !v.oneway && v.rank === w.rank && v.layer === w.layer && ends(v).some((k) => v.p[k] === x && v.p[k + 1] === z && along(v.p[k ? k - 2 : 2], v.p[k ? k - 1 : 3]) < -0.9 && Math.abs(v.y![k / 2] - h) < 0.05));
      if (!other) continue;
      const near = below.at(x, z);
      for (let k = 0; k < near.length; k += 2) {
        const o = streets[near[k]];
        if (o.rank < 2 || o.rank >= w.rank || o.layer || !paved(o)) continue;
        const end = ends(o).find((m) => o.p[m] === x && o.p[m + 1] === z);
        if (end === undefined) continue;
        const t = end ? end - 2 : 2;
        if (Math.abs(along(o.p[t], o.p[t + 1])) > 0.6) continue;
        const arm = approach(o, end, new Set(), (a, b) => Math.hypot(a - x, b - z) * unit, unit, [12, 36, 60, 90]);
        if (!arm) continue;
        const far = land(arm.p.at(-2)!, arm.p.at(-1)!);
        if (Math.abs(h - far) > 6) continue;
        const crossing = { g };
        // Leave a flat landing the full width of the side street.
        for (const v of [out[j], other]) {
          v.crossing = crossing; v.frontage = true;
          const k = v.p[0] === x && v.p[1] === z ? 0 : v.p.length - 2, next = k ? k - 2 : 2;
          const dx = v.p[next] - x, dz = v.p[next + 1] - z, f = (arm.half + 1) / (unit * Math.hypot(dx, dz));
          if (f < 1) {
            v.p.splice(k || 2, 0, x + dx * f, z + dz * f);
            v.y!.splice(k / 2 || 1, 0, h);
          }
        }
        out[j].approaches = [{ ...arm, crossing, transverse: true, y: [0, 0, 24, 48, 78].map((s) => mix(h, far, s / 78)) }];
        break;
      }
      if (out[j].crossing) break;
    }
  }
}

const TOE = 8;
const ends = (w: Way) => [0, w.p.length - 2];
const paved = (w: Way) => !w.steps && !w.dirt && !w.trail && !w.tunnel && !w.ramp;

/** Follow a street out from either end. Stop if it turns off or runs out before the bank
 * can meet the ground. A junction can split the street across two map lines. */
function approach(o: Way, k: number, roads: Set<Way>, at: (x: number, y: number) => number, unit: number, stations?: number[]) {
  const p = [o.p[k], o.p[k + 1]], step = k ? -2 : 2;
  let a = k, line = o.p;
  for (const d of stations ?? [13, 32, 42, 72]) {
    for (;;) {
      const x = line[a], y = line[a + 1], s = at(x, y);
      if (a + step < 0 || a + step >= line.length) {
        if (line !== o.p || stations) return;
        const next = [...roads].find((v) => {
          const m = k ? v.p.length - 2 : 0;
          return v !== o && paved(v) && v.rank === o.rank && v.oneway === o.oneway && !v.layer && Math.hypot(v.p[m] - x, v.p[m + 1] - y) < 2;
        });
        if (!next) return;
        line = next.p; a = k ? line.length - 2 : 0;
      }
      a += step;
      const u = line[a], v = line[a + 1], t = at(u, v);
      if (t <= s || t - s < 0.94 * Math.hypot(u - x, v - y) * unit) return;
      if (t < d) continue;
      p.push(mix(x, u, (d - s) / (t - s)), mix(y, v, (d - s) / (t - s)));
      a -= step;
      break;
    }
  }
  return { ...o, p, bank: true, bridge: true };
}

/** A short overpass flanked by two walks over the same cutting. The map can give us just
 * one straight line for each, in either direction. Require a street across the approach
 * and both walks to continue beside the road on land. Leave tile boundaries alone. */
function approaches(g: Ground, tx: number, ty: number, unit: number, list: { w: Way; i: number }[], out: Span[], streets: Way[], walks: Way[], below: Pieces, cross: Cross[], raw: (x: number, y: number) => number, land: (x: number, y: number) => number) {
  const inside = (x: number, y: number) => Math.min(x - tx * EXT, (tx + 1) * EXT - x, y - ty * EXT, (ty + 1) * EXT - y) * unit > 85;
  for (const [i, { w, i: deck }] of list.entries()) {
    if (out[i].frontage || w.rank < 2 || w.rank > 5 || w.bank || w.ramp || w.oneway || w.layer !== 1 || w.p.length !== 4) continue;
    const [ax, ay, bx, by] = w.p, len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len, L = len * unit;
    if (L < 40 || L > 150 || !inside(ax, ay) || !inside(bx, by)) continue;
    const under = cross.filter((c) => c.up === deck);
    if (under.length < 2 || under.some((c) => c.deck >= 0 || c.low.rank < 6 || c.low.rank === RAIL)) continue;
    const along = (x: number, y: number) => ((x - ax) * ux + (y - ay) * uy) * unit;
    const side = (x: number, y: number) => ((y - ay) * ux - (x - ax) * uy) * unit;
    if (list.some(({ w: o }) => o.bank && ends(o).some((k) => Math.min(Math.hypot(o.p[k] - ax, o.p[k + 1] - ay), Math.hypot(o.p[k] - bx, o.p[k + 1] - by)) < 4))) continue;
    const group = [i];
    for (const sign of [-1, 1]) {
      const matches = list.flatMap(({ w: o }, j) => !o.rank && o.bridge && o.layer === w.layer && paved(o) && o.p.length === 4 && ends(o).every((k) => {
        const x = o.p[k], y = o.p[k + 1], s = along(x, y), d = sign * side(x, y);
        return d >= w.half && d < w.half + o.half + 5 && Math.min(Math.abs(s), Math.abs(s - L)) < 4;
      }) && Math.abs(along(o.p[0], o.p[1]) - along(o.p[2], o.p[3])) > L - 8 ? [j] : []);
      if (matches.length === 1) group.push(matches[0]);
    }
    // Leave a sound landing alone. A steep end on an unmarked walk would turn into stairs.
    if (group.length !== 3 || !group.slice(1).some((j) => {
      const { p, y } = out[j];
      return y!.some((v, k) => k && Math.abs(v - y![k - 1]) > 0.28 * unit * Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]));
    })) continue;
    // Reach the clearance height at the first crossing. Stop descending before
    // the near kerb of the side street, even on the outside walk.
    const grade = 0.05;
    const high = Math.max(...under.map((c) => Math.max(raw(c.x, c.y), land(c.x, c.y)) + room(w, c.low)), ...group.flatMap((j) => out[j].y!));
    const abutments = [-1, 1].map((sign) => {
      const x = sign < 0 ? ax : bx, y = sign < 0 ? ay : by;
      const s = (a: number, b: number) => sign * (along(a, b) - (sign < 0 ? 0 : L)), cut = Math.min(...under.map((c) => -s(c.x, c.y)));
      const near = below.along(x - 110 / unit, y - 110 / unit, x + 110 / unit, y + 110 / unit), roads = new Set<Way>(), low: number[][] = [];
      for (let k = 0; k < near.length; k += 2) {
        const o = streets[near[k]], j = near[k + 1];
        if (o.rank >= 6) low.push(o.p.slice(j, j + 4)); else roads.add(o);
      }
      const turns: Span[] = [];
      for (const o of roads) if (o.rank > 1 && o.rank < 6 && !o.layer && paved(o)) for (const k of ends(o)) {
        const a = o.p[k], b = o.p[k + 1], d = s(a, b);
        if (d < 5 || d > 18 || Math.abs(side(a, b)) > 1) continue;
        const arm = approach(o, k, roads, (x, y) => Math.abs(side(x, y)), unit);
        if (arm) turns.push(arm);
      }
      const toe = Math.min(TOE, ...turns.map(({ p, half }) => Math.min(s(p[0], p[1]), s(p[2], p[3])) - half - 0.6));
      const far = Math.max(27, ...turns.map(({ p, half }) => s(p[0], p[1]) + half + 14));
      const arms = group.map((j) => {
        const p = list[j].w.p, m = s(p[0], p[1]) > s(p[2], p[3]) ? 0 : 2;
        if (j !== i && walks.some((o) => o.steps && ends(o).some((k) => Math.hypot(o.p[k] - p[m], o.p[k + 1] - p[m + 1]) < 4))) return;
        for (const o of j === i ? roads : walks) if (!o.layer && paved(o) && o.rank === list[j].w.rank) for (const k of ends(o)) {
          if (Math.hypot(o.p[k] - p[m], o.p[k + 1] - p[m + 1]) < 3) return approach(o, k, roads, s, unit, [toe, far - 12, far]);
        }
      });
      return { x, y, s, cut, toe, h: high - grade * (toe + cut), arms, turns, low };
    });
    if (!abutments.some((e) => e.turns.length === 2) || abutments.some((e) => e.arms.includes(undefined) || e.toe < 2 || e.cut < 4 || e.cut > 16 || e.turns.length > 2)) continue;
    const crossing = { g }, banks: Span[] = [];
    const top = (x: number, y: number) => Math.min(high, ...abutments.map(({ s, cut }) => high - grade * (cut + s(x, y))));
    for (const [index, j] of group.entries()) {
      const o = out[j];
      o.crossing = crossing;
      // Break the slope at the same station across all three lines, even on the reversed walk.
      const [x, y, u, v] = list[j].w.p, a = along(x, y), b = along(u, v);
      const stations = [0, abutments[0].cut, L - abutments[1].cut, L].sort((s, t) => (s - t) * (b - a));
      o.p = finer(stations.flatMap((s) => [mix(x, u, (s - a) / (b - a)), mix(y, v, (s - a) / (b - a))]), (o.rank ? 10 : 5) / unit);
      for (const [e, end] of abutments.entries()) {
        const arm = end.arms[index]!, k = (e === 0) === (a < b) ? 0 : o.p.length - 2;
        arm.p[0] = o.p[k]; arm.p[1] = o.p[k + 1];
      }
      o.y = lengths(o.p).map((_, k) => top(o.p[2 * k], o.p[2 * k + 1]) + (j === i ? 0 : 0.14));
    }
    for (const { x, y, s, h, cut, arms, turns, low } of abutments) {
      // The embankment can descend faster than the deck. Keep it clear of the
      // junction so that wheels on the deck do not bank with the ground below.
      const base = high - 0.085 * (TOE + cut);
      // Never lift a grid corner shared with the freeway.
      const { cell, n } = g, u = (x - tx * EXT) * unit / cell, v = (y - ty * EXT) * unit / cell, r = 80 / cell;
      for (let a = Math.ceil(u - r); a <= u + r; a++) for (let b = Math.ceil(v - r); b <= v + r; b++) {
        const px = tx * EXT + a * cell / unit, py = ty * EXT + b * cell / unit, d = s(px, py), t = Math.abs(side(px, py));
        if (d < -6 || d > 50 || t > 70 || low.some((p) => spotOn(p, 0, px, py).d * unit < cell * Math.SQRT2 + 2)) continue;
        const q = b * (n + 1) + a;
        if (Math.abs(g.h[q] - base) > 5) continue;
        g.h[q] = mix(g.h[q], base - 1.35 * smooth(13, 35, t), (1 - smooth(25, 50, d)) * (1 - smooth(22, 70, t)));
      }
      for (const o of [...arms, ...turns]) if (o) {
        // The deck surface is 8 cm above its profile. Seat the walk on the footpath.
        const p = o.p, end = land(p.at(-2)!, p.at(-1)!) + (o.rank ? 0 : RISE.foot - 0.08);
        // Keep the full junction level, tapering to the original street at the far end.
        const transverse = turns.includes(o), shoulder = Math.max(h - 1.45, Math.min(h, end));
        const y = transverse ? [h, h, shoulder, shoulder, end] : [top(p[0], p[1]) + (o.rank ? 0 : 0.14), h, h, end];
        banks.push({ ...o, crossing, transverse, y });
      }
    }
    g.resetSlopes();
    out[i].approaches = banks;
  }
}

const box = (p: number[]) => {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0], p[i]); b[1] = Math.min(b[1], p[i + 1]); b[2] = Math.max(b[2], p[i]); b[3] = Math.max(b[3], p[i + 1]); }
  return b;
};
/** The nearest point on the piece of a line that begins at k. */
function spotOn(p: number[], k: number, x: number, y: number) {
  const dx = p[k + 2] - p[k], dy = p[k + 3] - p[k + 1], l = Math.hypot(dx, dy) || 1, t = clamp(((x - p[k]) * dx + (y - p[k + 1]) * dy) / (l * l), 0, 1);
  let s = t * l;
  for (let i = 2; i <= k; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  return { d: Math.hypot(p[k] + dx * t - x, p[k + 1] + dy * t - y), s, dx: dx / l, dy: dy / l };
}
/** The parts of a line within r of a point. */
const cutOut = (p: number[], x: number, y: number, r: number) => clipLine(p, x - r, y - r, x + r, y + r);
/** How much a knoll raises the ground at a point, in metres. */
function lift(k: Knoll, x: number, y: number, unit: number): number {
  const d = Math.hypot(x - k.x, y - k.y) * unit;
  if (d > k.reach + k.flat) return 0;
  let v = k.high * (1 - smooth(k.flat, k.flat + k.reach, d));
  for (let i = 0; i < k.low.length && v; i += 5) {
    const ax = k.low[i], ay = k.low[i + 1], bx = k.low[i + 2], by = k.low[i + 3], half = k.low[i + 4], dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    v *= smooth(half + 1, half + 13, Math.hypot(ax + dx * t - x, ay + dy * t - y) * unit);
  }
  return v;
}

/** How far apart the places are at which two decks above each other are compared, in map units. */
const STEP = 40;
/** Finds where the given bridges pass over streets on the ground and over other bridges of a lower level. */
function crossings(ways: Way[], decks: Way[], streets: Way[], below: Pieces, unit: number, reach: number, close: (w: Way, pad: number) => boolean): Cross[] {
  const out: Cross[] = [], over = new Pieces(decks, 30);
  ways.forEach((w, up) => {
    if (!close(w, reach) || w.bank) return;
    const level = w.layer ?? 1, s = lengths(w.p);
    for (let k = 0; k + 3 < w.p.length; k += 2) {
      const ax = w.p[k], ay = w.p[k + 1], ux = w.p[k + 2] - ax, uy = w.p[k + 3] - ay, l = Math.hypot(ux, uy);
      if (!l) continue;
      for (const [list, near] of [[streets, below.along(ax, ay, ax + ux, ay + uy)], [decks, over.along(ax, ay, ax + ux, ay + uy)]] as const) for (let c = 0; c < near.length; c += 2) {
        const low = list[near[c]], q = low.p, m = near[c + 1], deck = list === decks ? near[c] : -1;
        if (low === w || (low.layer ?? 0) >= level || low.tram) continue;
        const vx = q[m + 2] - q[m], vy = q[m + 3] - q[m + 1], v = Math.hypot(vx, vy) || 1, det = ux * vy - uy * vx, sin = Math.abs(det) / (l * v);
        if (sin > 0.17) {
          const wx = q[m] - ax, wy = q[m + 1] - ay, t = (wx * vy - wy * vx) / det, r = (wx * uy - wy * ux) / det;
          if (t < 0 || t > 1 || r < 0 || r > 1) continue;
          const half = (low.half * 0.8) / sin / unit, at = s[k / 2] + t * l;
          let e = r * v;
          if (deck >= 0) for (let i = 2; i <= m; i += 2) e += Math.hypot(q[i] - q[i - 2], q[i + 1] - q[i - 1]);
          out.push({ up, from: Math.max(0, at - half), to: Math.min(s[s.length - 1], at + half), x: ax + ux * t, y: ay + uy * t, low, deck, s: e, along: false });
          // What lies side by side on the same floats does not climb above each other on the way ashore either.
        } else if (deck >= 0 && !floats(ax, ay, unit)[0]) for (let d = STEP / 2; d < l; d += STEP) {
          const x = ax + (ux * d) / l, y = ay + (uy * d) / l, e = spotOn(q, m, x, y);
          if (e.d * unit < Math.max(3, (w.half + low.half) * 0.45)) out.push({ up, from: s[k / 2] + d, to: s[k / 2] + d, x, y, low, deck, s: e.s, along: true });
        }
      }
    }
  });
  return out;
}

/** The rails before a bridge, as far as they have to climb, or the last bit of the street. Both stop before a street that crosses them on the ground. */
function bankOf(e: { x: number; y: number; rise: number; way: Way }, streets: Way[], below: Pieces, unit: number, banks: Map<Way, Way>): Way[] {
  const out: Way[] = [], rail = e.way.rank === RAIL, b = e.way.p, z = b.length, dir = Math.hypot(b[0] - e.x, b[1] - e.y) < 4 ? Math.atan2(b[1] - b[3], b[0] - b[2]) : Math.atan2(b[z - 1] - b[z - 3], b[z - 2] - b[z - 4]);
  let x = e.x, y = e.y, left = (rail ? Math.min(220, e.rise / 0.035) : e.way.rank > 5 ? clamp(e.rise / steep({ ...e.way, bank: true }), 30, 140) : 30) / unit, from: Way | null = null;
  for (let go = 0; go < 4 && left > 8; go++) {
    const c = below.at(x, y), here = new Set<Way>();
    let next: Way | null = null, p: number[] = [];
    for (let n = 0; n < c.length; n += 2) {
      const w: Way = streets[c[n]], q = w.p, l = q.length;
      if (w === from || here.has(w) || (w.rank === RAIL) !== rail || spotOn(q, c[n + 1], x, y).d > 4) continue;
      here.add(w);
      const first = Math.hypot(q[0] - x, q[1] - y) < 4;
      if (next || (!first && Math.hypot(q[l - 2] - x, q[l - 1] - y) >= 4)) continue;
      const r = first ? q : q.map((_, i) => q[l - 2 - i + (i % 2) * 2]);
      // It goes on the way the bridge does.
      if (go || Math.cos(Math.atan2(r[3] - r[1], r[2] - r[0]) - dir) > 0.8) { next = w; p = r; }
    }
    // Where other streets meet at the end of the bridge, all of them have to rise together with the ground.
    if (!next || (!rail && [...here].some((w) => w !== next && w.rank > 1))) break;
    const run = [p[0], p[1]];
    let stop = false;
    for (let i = 2; i < p.length && !stop && left > 0; i += 2) {
      const ax = p[i - 2], ay = p[i - 1], ux = p[i] - ax, uy = p[i + 1] - ay, l = Math.hypot(ux, uy);
      let t = Math.min(1, left / l);
      stop = t < 1;
      const near = below.along(ax, ay, p[i], p[i + 1]);
      for (let n = 0; n < near.length; n += 2) {
        const o = streets[near[n]], m = near[n + 1];
        if (o === next || o === from || (rail && o.rank === RAIL)) continue;
        const vx = o.p[m + 2] - o.p[m], vy = o.p[m + 3] - o.p[m + 1], det = ux * vy - uy * vx, wx = o.p[m] - ax, wy = o.p[m + 1] - ay, a = (wx * vy - wy * vx) / det, c = (wx * uy - wy * ux) / det, tip = 6 / Math.hypot(vx, vy);
        if (Math.abs(det) > 1e-6 && c >= -tip && c <= 1 + tip && a > 0) { const end = a - (o.half + 2) / unit / l; if (end < t) { t = Math.max(0, end); stop = true; } }
      }
      left -= t * l;
      if (t * l > 1) run.push(ax + ux * t, ay + uy * t);
    }
    if (run.length > 2 && (rail || lengths(run).at(-1)! * unit > 9)) {
      // Between two bridges the approaches can meet on the same short street.
      // Give it one grade all the way across, without two overlapping ends.
      const other = banks.get(next);
      if (other && (other.p[0] !== run[0] || other.p[1] !== run[1]) &&
        lengths(other.p).at(-1)! + lengths(run).at(-1)! >= lengths(p).at(-1)!) other.p = next.p;
      else {
        const bank = { ...next, p: run, reversed: p !== next.p, half: rail ? next.half : e.way.half, bridge: true, bank: true, layer: 1 };
        if (!rail && next.rank > 1 && next.rank < 6) banks.set(next, bank);
        out.push(bank);
      }
    }
    if (stop) break;
    x = p[p.length - 2]; y = p[p.length - 1]; from = next;
  }
  return out;
}

/** Sorts out the paths on bridges: which cross something, where their stairs reach the ground, and which only lead to platforms that nobody can ride to. */
function afoot(paths: Way[], walks: Way[], streets: Way[], stands: number[][], decks: Way[], unit: number, below: Pieces, cross: (list: Way[], on: Way[]) => Cross[]) {
  const key = (x: number, y: number) => `${x},${y}`, hang = new Set<string>(), tops = new Set<string>(), lifted = new Set<string>(), drop = new Set<Way>(), on = new Pieces(walks), under = new Pieces(decks), onto = new Pieces(paths);
  const ends = (w: Way) => [[w.p[0], w.p[1]], [w.p[w.p.length - 2], w.p[w.p.length - 1]]];
  const meets = (list: Way[], pieces: Pieces, x: number, y: number, far: number, ok: (w: Way) => boolean) => { const c = pieces.at(x, y); for (let n = 0; n < c.length; n += 2) if (ok(list[c[n]]) && spotOn(list[c[n]].p, c[n + 1], x, y).d < far) return list[c[n]]; return null; };
  const rings = stands.map((r) => ({ r, b: box(r) })), rim = 2.5 / unit;
  const stand = (x: number, y: number) => rings.some(({ r, b }) => x > b[0] - rim && x < b[2] + rim && y > b[1] - rim && y < b[3] + rim && (inRing(r, x, y) || r.some((v, i) => i % 2 === 0 && Math.hypot(v - x, r[i + 1] - y) < rim)));
  // Stairs that belong to a bridge without being one themselves.
  const stairs = walks.filter((w) => w.steps && (w.layer ?? 0) >= 0 && ends(w).some(([x, y]) => meets(paths, onto, x, y, 4, (o) => ends(o).some(([a, b]) => Math.hypot(a - x, b - y) < 4)))).map((w) => ({ ...w, bridge: false, layer: 1 }));
  const all = [...paths, ...stairs], next = touches(all), group = all.map(() => -1), over = cross(all, decks), high = new Set(over.map((c) => c.up));
  let groups = 0;
  all.forEach((_, i) => { if (group[i] >= 0) return; const todo = [i]; group[i] = groups; while (todo.length) for (const j of next[todo.pop()!]) if (group[j] < 0) { group[j] = groups; todo.push(j); } groups++; });
  const up = new Set([...high].map((i) => group[i])), least = new Map<number, number>();
  all.forEach((w, i) => least.set(group[i], Math.min(least.get(group[i]) ?? 99, w.layer ?? 1)));
  const lost = new Set<number>();
  all.forEach((w, i) => { if ((least.get(group[i]) ?? 1) > 1 && ends(w).some(([x, y]) => stand(x, y))) lost.add(group[i]); });
  all.forEach((w, i) => {
    if (lost.has(group[i]) || (w.layer ?? 1) < 0 || (!w.bridge && !up.has(group[i]))) { drop.add(w); return; }
    if (!up.has(group[i])) return;
    for (const [e, [x, y]] of ends(w).entries()) {
      lifted.add(key(x, y));
      if ([...next[i]].some((j) => spotAny(all[j].p, x, y) < 4)) continue;
      const level = w.layer ?? 1, [ox, oy] = ends(w)[1 - e];
      if (stand(x, y) || (w.steps && [...next[i]].some((j) => !all[j].steps && (all[j].layer ?? 1) < level && spotAny(all[j].p, ox, oy) < 4))) { if (w.steps) drop.add(w); else hang.add(key(x, y)); }
      else if (meets(decks, under, x, y, 6 / unit, (o) => !o.metro)) tops.add(key(x, y));
      else if (!w.steps && !meets(walks, on, x, y, 4, (o) => (o.layer ?? 0) < 1 && !o.steps) && !meets(streets, below, x, y, 4, (o) => (o.layer ?? 0) < 1)) hang.add(key(x, y));
    }
  });
  const ways = all.filter((w) => !drop.has(w)), index = new Map(ways.map((w, i) => [w, i]));
  const single = all.filter((w, i) => high.has(i) && !next[i].size && !w.steps && w.p.length === 4 && !drop.has(w));
  const pavement = (x: number, y: number, dx: number, dy: number) => meets(walks, on, x, y, 1, w => !w.layer && paved(w) && ends(w).some(([a, b], i) => {
    const k = i ? w.p.length - 4 : 2, u = w.p[k] - a, v = w.p[k + 1] - b;
    return a === x && b === y && dx * u + dy * v > .8 * Math.hypot(u, v);
  }));
  return { ways, hang, tops, lifted, drop, single, pavement, up: new Set(all.filter((_, i) => up.has(group[i]))), over: over.filter((c) => index.has(all[c.up])).map((c) => ({ ...c, up: index.get(all[c.up])! })) };
}
function spotAny(p: number[], x: number, y: number): number {
  let d = Infinity;
  for (let k = 0; k + 3 < p.length; k += 2) d = Math.min(d, spotOn(p, k, x, y).d);
  return d;
}
