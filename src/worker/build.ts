import { localOf, type Local, WARES, waresOf, worship } from '../shared/locals';
import { parkedLines } from '../shared/cars';
import type { Aerial, Photo } from './aerial';
import earcut from 'earcut';
import type { VectorTile } from '@mapbox/vector-tile';
import { hash, lonOf, mix, smooth, tileCorner, tileSize, TILES, toLocal, type Origin, tint } from '../shared/geo';
import { runsNear } from '../shared/ski';
import { inSteamboat, type Region } from '../shared/region';
import { sizeOf } from '../shared/street';
import { BOOK, BUSY, forFeet, LANES, LATE, RISE, SURVEY, WET, type Board, type Hang, type Stadium, type Frontage, type Known, type Late, type Named, type Road, type Setup, type Shop, type TileData } from '../shared/types';
import { emblemsOf, gap, readBook } from './book';
import { Bustle, hangMore, hangPlates, screens } from './boards';
import { type Door, Near, outside } from './outside';
import { wire } from './wires';
import { sortBits, Trim } from './trim';
import { buildHouses, houseStreets, clearsWalk, HOME, PIERS, readHouses, SHED, storageRows, shopAt, signBand, type Unit, type Sight, trade, yards, type House, type Wall } from './buildings';
import { shoreline, strand } from './shore';
import { bushes, patches, vacant, type Strew } from './yards';
import { pads } from './hillside';
import { gradeBanks, retainBanks } from './embankments';
import { banks } from './banks';
import { disc } from './kerbs';
import { blocks } from './blocks';
import { type Flights, stairs } from './stairs';
import { sink, Terraces } from './terraces';
import { parkLamps } from './park';
import { ARCS, BLOCK, DRIVE, FIELD, GRASS, HOUSE, LAND, LAWN, MEADOW, MULCH, PAINT, PLAIN, ROAD, ROCK, SAND, SLABS, STAND, STRAND, WASHED, WATER, WOOD, YARD, Ground, Mask, Surf } from './geom';
import { openStands, stands } from './stands';
import { paint, pitches, type Plot, type Sport } from './pitches';
import { level, reserved } from './grounds';
import { areaOf, inRing, polygons } from './rings';
import type { Floor } from '../shared/floor';
import { floorsIn, layBed, layFloor } from './floor';
import { mapTags, type Elevation, type MapTiles } from './sources';
import { along, BRICKS, LANTERN, LIGHTS, NARROW, NINTH, STOPS, TRUNKS } from '../../cities/steamboat-springs/lincoln';
import { type Exit, furnishFreeways, type Mouth, type Route } from './freeway';
import { baysOf, mixParking } from './lots';
import { reliefOf } from './relief';
import { approachFill, BRICK, clearCorners, courtsOf, fitWidth, levelJunctions, onlyGrass, findCrossings, furnish, halfAt, lineOf, mainStreet, Names, namePosts, paveStreets, plant, settle, SLAB_GREY, spot, trunkLanes, trunkOf, underRail, type Line, roadbed, roadways, WHITE } from './streets';
import { readBank, readGround, readHeights } from './heights';
import { fromOverture, fromStreets } from './facts';
import { approaches, gardens, inWood, undergrowth } from './gardens';
import { within } from './pull';
import { sections } from './sections';
import { roadsNear } from './lanes';
import { Highways, laid } from './highways';
import { between, guard } from './roadwork';
import type { Overture } from './overture';
import { aged, C, HARD, OPEN_GRASS, OTHER, RESIDENTIAL, soilOf, SQUARE, townAt, WILD } from './soil';
import { kerryView } from './grove';
import { type Bare, grow, later } from './late';
import { placement } from './placement';
import { gridFor, habitsNear, serviceDrives, type Survey } from './survey';
import { canopy, FIELDS, TREES, woodFloor, woodsOf } from './woods';
import { clearCliffs, cutShore, isWater, type Lake, lakeOf, levelAt, pierSides, quays, terrainOf, washes, waterOf } from './terrain';
import { planBridges, type Span } from './levels';
import { underpasses } from './underpasses';
import { buildSpans, clearBelow, deckLanes, endAtBanks } from './spans';
import { afloat, clipLine, EXT, finer, Pieces, RAIL, type Way, waysOf } from './ways';

export interface Site { stadiums?: Stadium[]; floors?: Floor[]; frontages?: Frontage[]; origin: Origin; region: Region; tiles: MapTiles; elev: Elevation; clear: [number, number, number][]; rails: number[][]; plain?: Setup['plain']; known: Known[]; facts: Overture; /** What covers the land. */ land: Overture; aerial: Aerial; /** What a city has measured itself. */ survey: Survey; /** Nothing lies lower than this. */ low: Promise<number> }
export const CELLS = 128;

const GREEN: Record<string, number> = { cemetery: 0x7f9460, stadium: 0x8a9a72, pitch: 0x7fa05a, playground: 0xb59a72, zoo: 0x839a63, track: 0xa8694f };
const MEADOWS = new Set(['meadow', 'grassland', 'heath', 'scrub', 'tundra', 'fell']);
const PAVED = new Set(['commercial', 'retail', 'industrial', 'railway', 'bus_station', 'garages', 'dam', 'quarry']);
/** The rank of the great roads between towns. */
const TRUNK = 6;

/** Everything there is to see in one square of the map, ready for the graphics card. lod 0 is up close, 1 is the ring around it, 2 is only the towers, seen from far away. */
export async function buildTile(site: Site, tx: number, ty: number, lod: number, first = false, /** Gets what plants the trees later, if they did not come in time. */ late?: (job: () => Promise<Late>) => void, patient = false): Promise<TileData> {
  const grid = gridFor(tx, ty);
  if (grid.x === site.origin.x && grid.y === site.origin.y) return square(site, tx, ty, lod, first, late, patient);
  const frame = placement(site, grid, tx, ty);
  return frame.tile(await square(frame.here, tx, ty, lod, first, late && (job => late(async () => frame.late(await job()))), patient));
}

async function square(site: Site, tx: number, ty: number, lod: number, first: boolean, late: ((job: () => Promise<Late>) => void) | undefined, patient: boolean): Promise<TileData> {
  const { origin, region } = site, near = lod === 0, seed = Math.floor(hash(tx, ty) * 1e9);
  const size = tileSize(origin), [x0, z0] = tileCorner(origin, tx, ty), n = CELLS, k = size / EXT;
  // Ordinary map inputs share one deadline. A genuine empty answer is complete.
  const until = performance.now() + (first ? 1800 : patient ? 12000 : 4500);
  let missing = 0;
  async function soon<T>(bit: number, p: Promise<T>, deadline = until) {
    const got = await within(p.then((value) => ({ value }), () => null), deadline - performance.now());
    if (!got) missing |= bit;
    return got?.value ?? null;
  }
  const facts = lod < 2 ? soon(1, site.facts.get(14, tx, ty)) : null;
  // The resort forest polygons have the runs cut out of them. Leave those
  // openings clear even when a ski trail looks green in a summer aerial.
  const ski = inSteamboat(origin.lat, origin.lon) && lonOf((tx + .5) / TILES) > -106.8;
  const above = near && !ski ? soon(2, site.aerial.get(tx, ty, size)) : null;
  const woods = () => soon(4, Promise.all([TREES, FIELDS].map((kinds) => woodsOf(site.land, tx, ty, size, kinds))));
  const coverMap = ski ? null : near ? above!.then((p) => p ? null : woods()) : lod === 1 ? woods() : null;
  const runs = lod < 2 && runsNear(origin, region.snow);
  const survey = runs && soon(SURVEY, runs.then(p => { if (!p) throw Error('Missing ski survey'); return p; }));
  const center = site.tiles.get(14, tx, ty);
  const around = lod < 2 ? Array.from({ length: 9 }, (_, q) => q === 4 ? center : soon(8 | (16 << q), site.tiles.get(14, tx + q % 3 - 1, ty + Math.floor(q / 3) - 1))) : [];
  const laned = lod < 2 ? center.then((t) => roadsNear(t, tx, ty, size)).catch(() => null) : null;
  // Where every tree has been surveyed none is made up, not even while the list of them is still on its way.
  const listing = lod < 2 ? soon(LATE, site.survey.has('trees', tx, ty)) : null, grown = lod < 2 ? soon(LATE, site.survey.get('trees', tx, ty)) : null;
  const kit = site.plain?.length ? await import('./local') : null, streetsHere = near && kit?.localStreets(origin, x0, z0, size, site.plain!);
  const local = streetsHere ? soon(SURVEY, streetsHere, performance.now() + 8000) : null;
  const streetsFile = near ? soon(SURVEY, site.survey.get('streets', tx, ty)) : null;
  const roofs = lod < 2 ? soon(BOOK, site.survey.get('heights', tx, ty)) : null;
  const own = near && region.cc === 'us' && habitsNear(tx, ty), habits = own && soon(BOOK, own);
  const pages = site.survey.get('book', tx, ty), book = lod < 2 ? soon(BOOK, pages) : pages.catch(() => null);
  const [tile, area, heights] = await Promise.all([center, Promise.all(around), site.elev.need(tx / TILES, ty / TILES, (tx + 1) / TILES, (ty + 1) / TILES, 22, lod === 2, until)]);
  const rails = site.rails.map((p) => p.map((v, i) => i % 2 ? ty * EXT + (v - z0) / k : tx * EXT + (v - x0) / k));
  const piste = survey ? await survey ?? undefined : undefined;
  const offHill = piste && ((w: Way) => {
    const i = Math.floor(w.p.length/4)*2;
    return w.rank > 1 || !piste.hill(x0 + (w.p[i]-tx*EXT)*k, z0 + (w.p[i+1]-ty*EXT)*k);
  });
  const frontage = lod < 2 && !!serviceDrives(tx, ty);
  const plan = lod < 2 ? await planBridges(tx, ty, k, site.tiles, site.elev, area, rails, () => { missing |= 8; }, region.alpine, offHill, frontage) : null;
  if (!heights) missing |= 16384;
  // Mountain streets use the lane count to grade the junction. Give it the
  // street survey deadline, since a late change can move the rider's floor.
  const freeways = laned && await within(laned, first && !region.alpine ? 0 : until - performance.now());
  if (laned && !freeways) missing |= LANES;
  const mask = new Mask(size), layers: VectorTile['layers'] = tile?.layers ?? {};
  const stadiums = (site.stadiums ?? []).filter(m => Math.abs(m.x - x0 - size / 2) < size / 2 + 220 && Math.abs(m.z - z0 - size / 2) < size / 2 + 220);
  const footprints = stadiums.map(m => [m.outline.map((v, i) => v - (i % 2 ? z0 : x0))]), inside = reserved(footprints);
  // Ground kept free for landmarks.
  const away = site.clear.filter(([x, z, r]) => x + r > x0 && x - r < x0 + size && z + r > z0 && z - r < z0 + size);
  const kept = (x: number, z: number, rings: number[][]) => {
    if (!inside(x, z) && !away.some(([a, b, r]) => Math.hypot(x + x0 - a, z + z0 - b) < r)) return false;
    // Trees and gardens must still respect the footprint of the house the model replaces.
    if (near) mask.fill(rings, HOUSE | BLOCK);
    return true;
  };

  if (lod === 2) {
    const m = 32, h = new Float32Array((m + 1) ** 2).map((_, i) => site.elev.at((tx + (i % (m + 1)) / m) / TILES, (ty + Math.floor(i / (m + 1)) / m) / TILES)), wall = new Surf(true), roof = new Surf(), none = new Float32Array();
    // Distant towers use whatever was ready when the map arrived.
    const raw = fromStreets(layers.building, size), entries = await Promise.race([book, null]);
    if (entries) readBook(raw, entries, tx, ty, size);
    buildHouses(readHouses(raw, size, region, seed, kept, false).filter((b) => b.h >= 32), new Ground(m, size, h), mask, wall, roof, region, false);
    return { key: `${tx}/${ty}`, tx, ty, lod, x: x0, z: z0, size, cells: m, heights: h, meshes: { wall: wall.mesh(), roof: roof.mesh() }, trees: none, yard: none, cars: none, lamps: none, signals: none, things: none, strewn: none, posts: none, poles: none, wires: none, busy: new Uint8Array(BUSY * BUSY), hangs: [], boards: [], bits: none, bitStarts: new Uint32Array(), paving: 0, courts: none, solid: none, firm: 0, fixed: 0, wet: new Uint8Array(), roads: [], shops: [], emblems: [], corners: [], streets: [], areas: [], locals: [] };
  }

  // Water first: the ground is flattened under it.
  const water: Lake[] = [];
  each(layers, 'water', (q, geo, s) => {
    if (isWater(q)) for (const rings of polygons(geo, size / s)) { water.push(lakeOf(q, rings, 1)); mask.fill(rings, WATER); }
  });
  const locks = tx === 2621 && (ty === 5717 || ty === 5718) ? (await import('./locks')).locksAt(tx, ty, size) : null;
  locks?.flood(mask);
  const ground = terrainOf(area, tx, ty, size, n, site.elev, site.elev.floor), g = ground.g;
  const scanned = await roofs;
  if (scanned && heights) readGround(g, scanned);
  plan?.raise(g); locks?.shape(ground);
  for (const t of region.terraces ?? []) { const [x, z] = toLocal(origin, t.lat, t.lon); if (x > x0 && z > z0 && x < x0 + size && z < z0 + size) sink(t, g, x - x0, z - z0); }
  const cut = ty === 5719 && (tx === 2625 || tx === 2626) ? await import('./cut') : null;
  const undug = cut?.digCut(ground, origin, x0, z0);
  if (undug) g.resetSlopes();
  if (water.length) cutShore(ground, mask, locks ? [] : water);
  // Some landmarks pave their ground themselves. Nothing that the map would lay there gets through.
  const floors = near ? floorsIn(site.floors ?? [], x0, z0, size) : [];
  for (const f of floors) layBed(f, g);
  const paving = floors.flatMap(f => f.own);
  if (paving.length) g.keep(paving);
  const floods: number[] = [], green = new Surf(), slopes: ReturnType<typeof level>[] = [];
  for (const m of stadiums) {
    const x = m.x - x0, z = m.z - z0, y = site.elev.at((tx + x / size) / TILES, (ty + z / size) / TILES);
    slopes.push(level(g, m, x, z, y)); g.resetSlopes();
    // The map for blades of grass sees the ground layers only, not the model above them.
    const [l, w] = m.floor, a = m.look * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    if (!region.snow) g.drape(green, [[-l, -w], [l, -w], [l, w], [-l, w]].flatMap(([u, v]) => [x + u * c - v * s, z + u * s + v * c]), 0x456149, PLAIN, .04);
    if (m.purple && x >= 0 && z >= 0 && x < size && z < size) {
      for (const u of [-72, -36, 0, 36, 72]) for (const v of [-90, 90]) floods.push(m.x + u * c - v * s, y + 19, m.z + u * s + v * c, 920, 49, 0, 0, .48, .045, 1);
    }
  }

  // A shop with a level floor on a sloping lot: the ground meets it within a few metres. And what its lamps light up.
  const free: [number, number, number][] = [];
  for (const { level: m, lights, free: own } of site.frontages ?? []) {
    if (m && Math.abs(m.x - x0 - size / 2) < size / 2 + 80 && Math.abs(m.z - z0 - size / 2) < size / 2 + 80) {
      const x = m.x - x0, z = m.z - z0;
      level(g, m, x, z, site.elev.at((tx + x / size) / TILES, (ty + z / size) / TILES), g.cell / 2, 9); g.resetSlopes();
    }
    for (const [x, y, z, ...light] of lights ?? []) if (x >= x0 && z >= z0 && x < x0 + size && z < z0 + size) floods.push(x, y + g.height(x - x0, z - z0), z, ...light);
    for (const [x, z, r] of own ?? []) if (x + r >= x0 && z + r >= z0 && x - r < x0 + size && z - r < z0 + size) free.push([x - x0, z - z0, r]);
  }
  // A long shopfront can reserve hundreds of spots. Index each circle by its bounding box.
  const spots = free.length && new Pieces(free.map(([x, z, r]) => ({ p: [x - r, z - r, x + r, z + r] })), 0, 64);
  const keptOpen = (x: number, z: number) => {
    if (!spots) return false;
    const c = spots.at(x, z);
    for (let i = 0; i < c.length; i += 2) {
      const [a, b, r] = free[c[i]];
      if ((x - a) ** 2 + (z - b) ** 2 < r * r) return true;
    }
    return false;
  };

  // What covers the ground.
  const base = tint(0x82905c, 0xb7a480, region.dry), lawn = tint(0x6f8a4b, 0x9a9a62, region.dry), meadow = tint(0x86894f, 0xa89a62, region.dry), wood = tint(0x57703f, 0x84854f, region.dry);
  const uncut: number[] = [], use = new Surf(), wet = waterOf(ground, region.sea, region.snow ? mask : undefined);
  const spread = (out: Surf, rings: number[][], rgb: number, kind: number, lift: number, ashore = true, ground = g) => {
    const flat = rings.flat(), holes: number[] = [];
    for (let i = 1, at = rings[0].length / 2; i < rings.length; i++) { holes.push(at); at += rings[i].length / 2; }
    if (near && kind === MEADOW) { const xs = rings[0].filter((_, i) => i % 2 === 0), zs = rings[0].filter((_, i) => i % 2); uncut.push(Math.min(...xs) + x0, Math.min(...zs) + z0, Math.max(...xs) + x0, Math.max(...zs) + z0); }
    const t = earcut(flat, holes);
    for (let i = 0; i < t.length; i += 3) ground.drape(out, [0, 1, 2].flatMap((c) => [flat[t[i + c] * 2], flat[t[i + c] * 2 + 1]]), rgb, kind, lift, undefined, ashore);
  };
  let blanket: Surf | null = null;
  const map = near ? new Map2(size, region.alpine ? TRUNK - 1 : TRUNK) : null, fields: number[][][] = footprints.slice();
  /** What helps to guess where the bare ground is paved, for where no photo shows it. */
  const soil = new Mask(size, 512), retail: number[][][] = [];
  /** Lawns and squares. They can be drawn only once all are known, because a small one may lie in the middle of a large one. */
  const sheets: Sheet[] = [], plotsOfSport: Plot[] = [], sports: Sport[] = [];
  const parks: number[][][] = [], campus: number[][][] = [], dark: number[][][] = [];
  const grounds: NonNullable<TileData['grounds']> = [];
  // The name point may lie beyond the clipped outline in this square.
  // Match the map feature itself, even when one park sits inside another.
  const outlines = new Map<number, number[][][]>();
  function park(rings: number[][], id: number | undefined, name: unknown) {
    parks.push(rings);
    if (name) grounds.push({ name: String(name), rings });
    else if (id !== undefined) {
      if (!outlines.has(id)) outlines.set(id, []);
      outlines.get(id)!.push(rings);
    }
  }
  if (near) each(layers, 'park', (q, geo, s) => {
    if (q.name) for (const rings of polygons(geo, size / s)) grounds.push({ name: String(q.name), rings });
  });
  if (near) for (const { unlit } of site.frontages ?? []) if (unlit) dark.push([unlit.flatMap(([x, z]) => [x - x0, z - z0])]);
  each(layers, 'landuse', (q, geo, s, _type, id) => {
    const c = String(q.class), paved = PAVED.has(c);
    if (own && c === 'residential') for (const rings of polygons(geo, size / s)) soil.fill(rings, RESIDENTIAL);
    if (near && (c === 'university' || c === 'college' || c === 'school')) campus.push(...polygons(geo, size / s));
    if (near && (c === 'park' || c === 'garden')) for (const rings of polygons(geo, size / s)) park(rings, id, q.name);
    if (!paved && !(c in GREEN)) return;
    for (const rings of polygons(geo, size / s)) {
      if (c === 'retail') retail.push(rings);
      if (paved) soil.fill(rings, HARD);
      else {
        if (near && (c === 'cemetery' || c === 'playground')) dark.push(rings);
        const play = c === 'pitch' || c === 'stadium' || c === 'track';
        if (!play || !region.snow) sheets.push({ rings, rgb: tint(GREEN[c], 0xa79d78, region.dry * .6), kind: play ? c === 'track' ? PLAIN : FIELD : c !== 'playground' ? GRASS : region.yellow ? MULCH : SAND, park: false });
        if (play) {
          fields.push([rings[0]]); soil.fill(rings, OTHER);
          plotsOfSport.push({ ring: rings[0], kind: c, tag: String(q.sport ?? q.subclass ?? '') });
        } else mask.fill(rings, LAWN);
        map?.area(rings, '#c3d3a4');
      }
    }
  });
  const [seen, fallow] = await coverMap ?? [], listed = await listing !== false, known = await grown;
  let forms: number[] = [];
  for (const rings of fallow ?? []) soil.fill(rings, WILD);
  if (!listed) for (const rings of seen ?? []) mask.fill(rings, WOOD);
  const sands: number[][] = [], beach = new Mask(size, 1024), shared: number[][][] = [], wild: { rings: number[][]; every: number }[] = [];
  const strandRgb = region.pebbles ? 0xb3a68c : 0xd9c69a, strandKind = region.pebbles ? STRAND : SAND;
  each(layers, 'landcover', (q, geo, s, _type, id) => {
    const c = String(q.class);
    if (c === 'sand') for (const rings of polygons(geo, size / s)) { sands.push(rings[0]); beach.fill(rings, 1); }
    const sub = String(q.subclass), tall = MEADOWS.has(sub), beds = sub === 'flowerbed' || sub === 'shrubbery';
    if (near && (beds || sub === 'scrub' || sub === 'heath' || sub === 'allotments')) for (const rings of polygons(geo, size / s)) if (sub === 'allotments') shared.push(rings); else wild.push({ rings, every: beds ? 1.6 : sub === 'scrub' ? 9 : 40 });
    const [rgb, kind, bit] = c === 'wood' ? [wood, GRASS, WOOD] : c === 'sand' ? [strandRgb, strandKind, 0] : c === 'rock' ? [0x8f8a82, ROCK, 0] : c === 'ice' ? [0xeef3f6, PLAIN, 0] : c === 'farmland' ? [tint(0x94995c, 0xb8a06a, region.dry), GRASS, 0] : sub === 'allotments' || beds ? [0x5a4a38, MULCH, 0] : tall ? [meadow, MEADOW, LAWN] : [lawn, GRASS, LAWN];
    for (const rings of polygons(geo, size / s)) {
      if (own && sub === 'grass' && Math.abs(areaOf(rings[0])) > 5000) soil.fill(rings, OPEN_GRASS);
      if (near && (sub === 'park' || sub === 'garden')) park(rings, id, q.name);
      if (near && (c === 'wood' || c === 'sand' || sub === 'cemetery')) dark.push(rings);
      if (c !== 'wood' || !near) sheets.push({ rings, rgb, kind, park: q.subclass === 'park', beach: c === 'sand' }); if (bit) mask.fill(rings, bit === WOOD && listed ? LAWN : bit); else soil.fill(rings, OTHER); if (c !== 'rock') map?.area(rings, c === 'wood' ? '#a9c08a' : c === 'sand' ? '#eadfba' : '#c3d3a4');
    }
  });
  // No trees where people play, even if the lawn or the park around goes on under the field.
  for (const rings of fields) mask.fill(rings, LAWN | WOOD, true);
  clearCliffs(g, mask);
  for (const w of water) map?.area(w.rings, '#8fb6c6');

  // Houses go on the mask before the streets, so that streets can keep clear of them.
  const trades: { x: number; z: number; name: string; wares: number }[] = [];
  const sights: Sight[] = site.known.map(([x, z, cls, sub, all]) => ({ x: x - x0, z: z - z0, cls, sub, all }));
  if (near || plotsOfSport.length) each(layers, 'poi', (q, geo, s, _type, id) => {
    const cls = String(q.class), sub = String(q.subclass ?? '');
    if (q.name && id !== undefined && (cls === 'park' || sub === 'park'))
      for (const rings of outlines.get(id) ?? []) grounds.push({ name: String(q.name), rings });
    for (const r of geo) for (const p of r) {
      const x = p.x * size / s, z = p.y * size / s;
      if (near) sights.push({ x, z, cls, sub });
      // Bike shops and yoga studios have their own map classes. Keep the trade
      // for existing signs without adding new shops or doors to the street.
      if (near && q.name && (cls === 'bicycle' || cls === 'yoga')) trades.push({ x, z, name: String(q.name), wares: waresOf(cls, sub) });
      if (cls === 'pitch' || cls === 'stadium' || cls === 'track') sports.push({ x, z, kind: cls, tag: String(q.sport ?? sub) });
    }
  });
  const more = await facts, raw = more ? fromOverture(more, size) : fromStreets(layers.building, size);
  const games = pitches(plotsOfSport, sports, region.cc === 'us', inside, raw);
  const entries = await book ?? (missing & BOOK ? await site.survey.local(tx, ty) : null);
  const fronts = entries && readBook(raw, entries, tx, ty, size);
  if (scanned && more) readHeights(raw, size, scanned);
  // Outside surveyed districts, small unclassified buildings in a retail
  // strip often form a shop row. Prefer measured roofs and named fronts.
  if (retail.length && !scanned && !entries?.some(e => e.name)) {
    const shops = reserved(retail, true);
    for (const o of raw) if (!o.use && !o.lo && !o.profile && !o.hidden && !o.measured && shops((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2)) {
      const area = Math.abs(areaOf(o.rings[0]));
      if (area < 100 || area > 800) continue;
      o.use = 'shop';
      if (!o.hi && !o.floors && area > 180) o.floors = 2;
    }
  }
  const bowls = openStands(games, raw, g);
  const tunnels: Way[] = [], rawWays = tile ? waysOf(tile, tx, ty, false, region.alpine ? k : 0, false, tunnels) : [];
  if (plan?.tracks) {
    for (let i = rawWays.length - 1; i >= 0; i--) if (rawWays[i].rank === RAIL) rawWays.splice(i, 1);
    rawWays.push(...plan.tracks);
  }
  if (plan?.tunnels) rawWays.push(...plan.tunnels);
  const ways = piste ? rawWays.flatMap(w => w.rank > 1 ? [w] : piste.outside(w.p, x0, z0, k).map(p => ({ ...w, p }))) : rawWays;
  const custom = habits ? await habits ?? undefined : undefined;
  const historic = custom?.historicHomes?.map(r => r.flatMap(([lat, lon]) => {
    const [x, z] = toLocal(origin, lat, lon);
    return [x - x0, z - z0];
  }));
  if (near) storageRows(raw, (x, z) => !!(soil.at(x, z) & HARD));
  const houses = readHouses(raw, size, region, seed, kept, near, sights, (x, z) => site.elev.tops((tx + x / size) / TILES, (ty + z / size) / TILES), ways, historic);
  const photo = await above;
  if (photo) for (const b of houses) { const c = photo.colour(b.rings[0], (x, z) => inRing(b.rings[0], x, z)); if (c !== null) b.roof = lit(c); }
  const risen = near ? (region.terraces ?? []).flatMap((t) => { const [x, z] = toLocal(origin, t.lat, t.lon); return x > x0 && z > z0 && x < x0 + size && z < z0 + size ? [new Terraces(t, x - x0, z - z0)] : []; }) : [];
  // Seen from the air, land that was built looks like a house.
  if (risen.length) for (let i = houses.length - 1; i >= 0; i--) { const r = houses[i].rings[0], n = r.length / 2; let on = 0; for (let k = 0; k < n; k++) if (risen.some((t) => t.top(r[k * 2], r[k * 2 + 1]) > -Infinity)) on++; if (on > n * 0.5) houses.splice(i, 1); }
  for (const b of houses) if (b.min < 2.4) mask.fill(b.rings, b.style === HOME ? HOUSE : HOUSE | BLOCK);

  const walk = new Surf(), curb = new Surf(), road = new Surf(), mark = new Surf();
  const roof = new Surf(), bits: number[] = [], trim = new Trim(roof, bits), piers: number[][][] = [];
  const plazas: number[][][] = [];
  const plaza = (poly: number[][], pier: boolean) => { if (pier) { const float = afloat(poly[0][0] / k + tx * EXT, poly[0][1] / k + ty * EXT, k) > 0.9; spread(walk, poly, float ? 0xa3a399 : 0x8b7a66, float ? STAND : PLAIN, 0.05, false); if (!float) piers.push(poly); } else { sheets.push({ rings: poly, rgb: SLAB_GREY, kind: SLABS, park: false }); soil.fill(poly, SQUARE); if (listed) plazas.push(poly); else mask.fill(poly, WOOD, true); } mask.fill(poly, ROAD); };
  each(layers, 'transportation', (q, geo, s, type) => {
    if (type !== 3 || q.brunnel === 'tunnel' || (q.class !== 'pier' && q.class !== 'path') || (q.subclass === 'platform' && Number(q.layer ?? 0) > 0)) return;
    for (const rings of polygons(geo, size / s)) if (!locks?.has(rings[0])) { plaza(rings, q.class === 'pier'); map?.area(rings, '#e3ded2'); }
  });
  const quay = cut?.quayside(tx, ty, size); if (quay) plaza([quay], false);
  const deck = new Surf(), roads: Road[] = [], sides: number[] = [];
  const { cuts, clear: openings } = underpasses(tunnels, ways, k, g, soil, mask, deck, sides, roads, x0, z0, region.yellow);
  if (cuts.length) g.keep([...paving, ...cuts]);
  for (const b of houses) if (b.use === 'stand') fields.push([b.rings[0]]);
  // The planting rules (including late surveys) all respect a building footprint.
  for (const rings of fields) mask.fill(rings, HOUSE | BLOCK);
  const trails = piste?.trails(x0, z0, size, mask, near), pitch = reserved(cuts.length ? fields.concat(openings) : fields);
  const playing = trails ? (x: number, z: number) => pitch(x,z) || (trails.open(x,z) && piste!.hill(x0+x,z0+z)) : pitch;
  const closed = free.length ? (x: number, z: number) => keptOpen(x, z) || playing(x, z) : playing;
  locks?.mow(mask);
  const drawn: Line[] = (locks?.paths(ways, k) ?? cut?.endStairs(ways, tx, ty, k) ?? ways).map((w) => lineOf(w, k)).filter((l) => l.rank || !risen.some((t) => t.has((s) => spot(l, l.len * s))));
  // Freeways get their lanes and shoulders before anything asks how wide they are. Houses and streets beside them keep their room.
  const highways = !region.alpine && [...drawn, ...(plan?.ways ?? [])].some((w) => w.rank > 5 && w.rank < RAIL) ? new Highways(area, tx, ty, k, size, freeways) : null, small = highways && roadbed(drawn.filter((l) => l.rank < 6), size);
  if (highways) highways.free = (x, z) => !(mask.at(x, z) & HOUSE) && !small!(x, z, 0, 1);
  const lincoln = () => {
    const [x, z] = toLocal(origin, NINTH.lat, NINTH.lon), at = (a: number, c = 0): [number, number] => { const [u, v] = along(a, c); return [x + u - x0, z + v - z0]; };
    return { narrow: NARROW.map(([a, c]) => at(a, c)), lights: LIGHTS.map((a) => at(a)), stops: STOPS.map(([a, c]) => at(a, c)), trunks: TRUNKS.flatMap((row, i) => row.map((a) => at(a, i ? 10.5 : -10.5))), bricks: { from: at(BRICKS.from), to: at(BRICKS.to), by: at((BRICKS.from + BRICKS.to) / 2, BRICKS.side * 12) } };
  };
  // A town in the mountains lies along its highway, and that is its main street: with pavements, shops and people, and without walls against the noise.
  let lines = region.alpine ? drawn.flatMap(l => {
    if (l.rank !== TRUNK) return [l];
    const parts = mainStreet({ ...l, rank: TRUNK - 1 }, drawn, mask, lincoln());
    return near && freeways?.length ? parts.flatMap(p => trunkLanes(p, freeways, region.left)) : parts;
  }) : highways ? drawn.flatMap((l) => (l.rank > 5 && l.rank < RAIL ? highways.ground(l) : [l])) : drawn;
  const crossSections = await streetsFile;
  if (crossSections) lines = sections(lines, crossSections, size, region.left);
  let occupied = roadbed(lines, size);
  const widths = local ? new Map(lines.map(l => [l, l.half])) : undefined;
  highways?.level(g, plan?.cut);
  // Below a bridge is the water, not the land that the quays stand on.
  const wetAt = (x: number, z: number) => (mask.at(Math.min(size - 0.01, Math.max(0, x)), Math.min(size - 0.01, Math.max(0, z))) & WATER) !== 0, below = (x: number, z: number) => (wetAt(x, z) ? levelAt(ground, x, z) : g.height(x, z));
  // Keep the ends of the bridge up on the bank, even where the walks were dug out below them.
  const bed = undug ? (x: number, z: number) => wetAt(x, z) ? levelAt(ground, x, z) : undug(x, z) ?? g.height(x, z) : below;
  const approach = frontage || plan?.cut ? approachFill(lines, size, occupied) : undefined;
  // A bridge approach can reach well past the road, under the stands and onto a playing field.
  if (approach && slopes.length) {
    const { fill } = approach;
    approach.fill = (x, z, pad) => slopes.reduce((v, slope) => Math.min(v, slope(x, z, pad)), fill(x, z, pad));
  }
  const spanned = plan?.finish((x, y) => bed((x - tx * EXT) * k, (y - ty * EXT) * k), (x, y) => {
    const a = (x - tx * EXT) * k, b = (y - ty * EXT) * k;
    return Math.max(undug?.(a, b) ?? g.height(a, b), below(a, b));
  }, (x, y) => wetAt((x - tx * EXT) * k, (y - ty * EXT) * k), approach)?.filter((b) => b.rank || !risen.some((t) => t.has((s) => { const i = Math.round((b.p.length / 2 - 1) * s) * 2; return { x: (b.p[i] - tx * EXT) * k, z: (b.p[i + 1] - ty * EXT) * k }; }))) ?? [];
  let bridges: Span[] = highways?.decks(spanned) ?? spanned;
  if (!highways && freeways?.length) deckLanes(bridges, freeways, tx, ty, k);
  if (locks) bridges = locks.bridges(bridges, k);
  if (cut) bridges = cut.levelBridge(bridges, tx, ty, k, below);
  if (endAtBanks(lines, bridges, tx, ty, k)) occupied = roadbed(lines, size);
  if (highways) highways.lower(bridges, g, (x, z, under) => !highways.free(x, z) || (!under && occupied(x, z)));
  if (near && !listed) blanket = woodFloor(g, mask, region.alpine ? 2 : 4);
  for (const l of lines) fitWidth(l, mask);
  if (near && ['us', 'ca', 'au', 'nz'].includes(region.cc)) onlyGrass(lines, mask);
  kit?.noWalk(lines, site.plain!.map(([a, b, c, d]) => [a - x0, b - z0, c - x0, d - z0]));
  // Paths in the parks of North America are of asphalt.
  if (near && (region.cc === 'us' || region.cc === 'ca')) for (const l of lines) if (!l.rank && !l.dirt && !l.steps && l.len > 120) {
    let on = 0, n = 0;
    for (let s = 5; s < l.len; s += 12, n++) { const q = spot(l, s); if (mask.at(q.x, q.z) & (LAWN | WOOD)) on++; }
    if (on > n * 0.75) { l.tar = true; l.half = Math.max(l.half, 1.35); }
  }
  const bricks = (region.bricked ?? []).map(([a, b, r, rank]) => { const [x, z] = toLocal(origin, a, b); return [x - x0, z - z0, r, rank]; }), bricked = (x: number, z: number, rank = 0) => bricks.some(([a, b, r, most]) => rank <= most && Math.hypot(a - x, b - z) < r);
  if (near) settle(lines, region, seed, bricked);
  // Nobody has laid a pavement where the shoulder of a freeway is.
  if (near && highways) {
    const fast = roadbed(lines.filter((l) => l.lay), size);
    for (const l of lines) if (!l.lay && l.rank && l.rank !== RAIL && l.walk) {
      let on = 0, n = 0;
      for (let s = 4; s < l.len; s += 8, n++) if ([-1, 1].some((e) => { const q = spot(l, s, e * (l.half + l.walk * 0.6)); return fast(q.x, q.z); })) on++;
      if (on > 2 && on > n * 0.2) l.walk = l.verge = 0;
    }
  }
  // Keep the map samples used to calibrate the aerial and thin the woods across the whole square.
  const measured = local && await local, mapped = lines;
  if (measured?.length) lines = kit!.align(lines, measured);
  if ((near && clearCorners(lines, houses)) || measured?.length) occupied = roadbed(lines, size, widths);
  // A square in a park lies on its lawn, and the flower beds of a square lie on the square. What a photo shows of a park is better than one large lawn.
  const squares = sheets.filter((s) => s.kind === SLABS).map((s) => ({ ring: s.rings[0], a: Math.abs(areaOf(s.rings[0])) })), old = aged(lines, size), cellOf = (v: number) => Math.min(C - 1, Math.max(0, Math.floor((v / size) * C)));
  // The odd short lane between streets of stone is one too.
  if (near) for (const l of lines) if (l.rank < 3 && !l.dirt && !l.steps && l.clear < Infinity && !l.stone) { const q = spot(l, l.len / 2); l.stone = old[cellOf(q.z) * C + cellOf(q.x)] > 0; }
  const trodden = near ? lines.filter((l) => !l.rank && l.dirt).flatMap((l) => Array.from({ length: Math.ceil(l.len / 15) }, (_, i) => spot(l, i * 15))) : [];
  if (locks) for (const s of sheets) if (s.kind === MEADOW && locks.mown(s.rings[0])) { s.kind = GRASS; s.rgb = lawn; }
  const walksAt = highways ? roadbed(lines.filter((l) => !l.rank).map((l) => ({ ...l, rank: 1 })), size) : null;
  if (near) pads(houses, g, occupied);
  const hills = gradeBanks(g, occupied, walksAt);
  // A lawn on a beach and a beach in a park lie on the larger one. At the same height the two would show through each other in patches.
  const sandy = (kind: number) => kind === SAND || kind === STRAND, shores = sands.length ? sheets.filter((s) => sandy(s.kind) || s.kind === GRASS || s.kind === MEADOW).map((s) => ({ sheet: s, sand: sandy(s.kind), ring: s.rings[0], a: Math.abs(areaOf(s.rings[0])) })) : [];
  const onSand = (kind: number, r: number[], a: number) => (sandy(kind) || kind === GRASS || kind === MEADOW) && shores.some((q) => q.sand !== sandy(kind) && q.a > a && r.some((_, i) => i % 2 === 0 && inRing(q.ring, r[i], r[i + 1])));
  // The finer banks get their own ground. Lawns laid on it still stop at a landmark's paving.
  if (hills !== g && paving.length) hills.keep(paving);
  const raised = scanned && heights ? readBank(g, scanned) : undefined;
  for (const { rings, rgb, kind, park } of sheets) {
    // The continuous snow cover already paints the lawns and sand.
    if ((park && photo) || (region.snow && (kind === GRASS || kind === MEADOW || kind === SAND || kind === STRAND))) continue;
    const [r] = rings, a = Math.abs(areaOf(r));
    // Nobody mows a large piece of grass that people only cross on trodden paths.
    if (near && kind === GRASS && a > 25000 && !locks?.mown(r) && trodden.filter((q) => inRing(r, q.x, q.z)).length > 5) { wild.push({ rings, every: 260 }); spread(green, rings, meadow, MEADOW, 0.02, true, hills); continue; }
    if (kind !== SLABS) spread(green, rings, rgb, kind, squares.some((q) => q.a > a && inRing(q.ring, r[0], r[1])) ? 0.032 : onSand(kind, r, a) ? 0.028 : 0.02, true, hills);
    else if (bricks.length && bricked(r[0], r[1])) spread(green, rings, BRICK, ARCS, 0.026);
    else if (region.setts && old[cellOf(r[1]) * C + cellOf(r[0])]) spread(green, rings, region.setts[3], ARCS, 0.026);
    else spread(green, rings, rgb, kind, 0.026);
  }
  if (near && site.rails.length) underRail(lines, site.rails, x0, z0, size);
  findCrossings(lines);
  if (region.alpine) levelJunctions(lines, g);
  // One circle after the other, the wider the farther apart: on a street the edge between two of them is off by 7 cm at most.
  // Beside a freeway a strip stays clear.
  for (const l of mapped) if (l.lay) for (let s = 0, r = 0; s <= l.len; s += Math.min(5, Math.sqrt(r * 0.56))) { const q = spot(l, s); r = halfAt(l, s) + (l.ramp ? 1 : 2); mask.disc(q.x, q.z, r, ROAD); }
  else if (l.rank !== RAIL || !l.tram) { const r = l.half + l.walk * 0.8, n = Math.ceil(l.len / Math.max(1.2, Math.sqrt(r * 0.56))); for (let i = 0; i <= n; i++) { const q = spot(l, (l.len * i) / Math.max(1, n)); mask.disc(q.x, q.z, r, ROAD); } }
  const sand = sands.length && !region.snow ? new Mask(size, WET) : null;
  const lips: [number, number, number][][] = [];
  if (sand) strand(ground, water, mask, (x, z) => beach.at(x, z) !== 0, (p, far) => {
    // How far it is from the water, as a plane through the three corners.
    const [ax, az, bx, bz, cx, cz] = p, d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az), u = far[1] - far[0], v = far[2] - far[0];
    if (Math.abs(d) < 0.01) return;
    sand.fill([p], 2);
    const gx = (u * (cz - az) - v * (bz - az)) / d, gz = (v * (bx - ax) - u * (cx - ax)) / d;
    hills.drape(green, p, strandRgb, region.pebbles ? STRAND : WASHED, 0.03, (x, z) => [far[0] + gx * (x - ax) + gz * (z - az), 0], true);
  }, (row) => lips.push(row));
  // Smaller patches win. Only a lawn on top of a beach cuts through the strip.
  if (sand) for (const { sheet, sand: soft, ring, a } of shores.sort((a, b) => b.a - a.a)) {
    if (sheet.beach) sand.fill(sheet.rings, 2);
    else if (!soft && !(sheet.park && photo) && onSand(sheet.kind, ring, a)) sand.fill(sheet.rings, 2, true);
  }
  for (const t of risen) t.mark(mask);
  for (const b of bridges) if ((region.alpine || b.footbridge) && !b.rank && !b.bank && b.y) {
    const last = b.y.length - 1, x = (i: number) => (b.p[2 * i] - tx * EXT) * k, z = (i: number) => (b.p[2 * i + 1] - ty * EXT) * k;
    // A short footbridge runs from bank to bank. The riverbed is not
    // the profile of its deck, even when the DEM smooths both banks.
    const inside = (i: number) => x(i) >= 0 && x(i) <= size && z(i) >= 0 && z(i) <= size;
    const path = b.footbridge;
    b.footbridge = false;
    if (last && inside(0) && inside(last) && b.y.every((_, i) => wetAt(x(i), z(i)) || Math.abs(b.y![i] - g.height(x(i), z(i))) < 2)) {
      const a = g.height(x(0), z(0)), c = g.height(x(last), z(last)), length = Math.hypot(x(last) - x(0), z(last) - z(0));
      if (length <= 0 || length >= 120) continue;
      if (path && length > 6 && length < 80 && !occupied(x(0), z(0)) && !occupied(x(last), z(last)) && b.y.every((_, i) => Math.abs((x(i) - x(0)) * (z(last) - z(0)) - (z(i) - z(0)) * (x(last) - x(0))) < length)) {
        // The wheels and the planks use the same grade. The deck surface is
        // 8 cm above its datum. Meet the path before crowning the span.
        const dx = (x(last) - x(0)) / length, dz = (z(last) - z(0)) / length;
        b.footbridge = true;
        for (let i = 0; i <= last; i++) {
          if (!i || i === last) { b.y[i] = (i ? c : a) + RISE.foot - .08; continue; }
          const t = Math.min(1, Math.hypot(x(i) - x(0), z(i) - z(0)) / length);
          let high = mix(a, c, t) + 1.2 * t * (1 - t);
          for (const off of [0, b.half, -b.half]) high = Math.max(high, g.height(x(i) - off * dz, z(i) + off * dx) + .1);
          b.y[i] = high;
        }
      } else if (region.alpine) for (let i = 0; i <= last; i++) {
        const t = Math.min(1, Math.hypot(x(i) - x(0), z(i) - z(0)) / length);
        b.y[i] = Math.max(g.height(x(i), z(i)), mix(a, c, t) + .8 * t * (1 - t));
      }
    }
  }
  const areas: TileData['areas'] = [];
  let bigCity = false;
  each(layers, 'place', (q, geo, s, type) => {
    if (q.class === 'city' && Number(q.rank ?? 99) <= 4) bigCity = true;
    if (!q.name || !['city', 'suburb', 'quarter', 'neighbourhood', 'town', 'village', 'hamlet'].includes(String(q.class))) return;
    if (type === 3) {
      for (const rings of polygons(geo, size / s)) grounds.push({ name: String(q.name), rings });
      return;
    }
    for (const r of geo) for (const p of r) areas.push({ name: String(q.name), x: (p.x * size) / s + x0, z: (p.y * size) / s + z0, city: q.class === 'city' });
  });
  grounds.sort((a, b) => Math.abs(areaOf(a.rings[0])) - Math.abs(areaOf(b.rings[0])));
  const spans = buildSpans(bridges, { tx, ty, k, bigCity, ground: g, below, mask, lines, occupied, region, near, houses, walk, deck, roof, mark });
  if (walksAt) {
    for (const l of lines) if (l.lay) {
      between(l, (x, z) => g.height(x, z) + RISE.road, deck, near, spans.solid);
      if (near) guard(l, g, mask, (x, z) => occupied(x, z, 0.5, 1) || walksAt(x, z, 1, 1) || spans.over(x, z, 0.5) < g.height(x, z) + 1.5, deck, spans.solid);
    }
  }
  if (near) washes(ground, water, mask, region.sea, wet);
  const rims: number[] = [];
  // Keep the lip of the quay under low road decks without moving the land or water.
  const shore = spans.landings.length ? new Ground(n, size, g.h) : g;
  // The railing follows a riverside trail down under the bridge.
  if (shore !== g && g.lowered) { shore.fine = g.fine; shore.split = g.split; }
  if (shore !== g) shore.fill = (x, z, y) => (g.fill?.(x, z, y) ?? 0) - (spans.landings.some((p) => Math.hypot(x - p.x, z - p.z) < p.half + 7) ? 0.5 : 0);
  quays({ ...ground, g: shore }, water, mask, deck, trim, near, region.old, rims, spans.over, lines);
  for (const p of piers) pierSides(ground, p, trim, mask);

  // Names and shops.
  const addresses: { name: string; p: number[] }[] = [];
  const streets: Named[] = [], pois: Poi[] = [], locals: TileData['locals'] = [];
  // The name of a highway in a tunnel is on the map as if the tunnel lay in the open. So it only counts where a highway was built.
  const high = new Set<number>(), cell = (x: number, z: number) => Math.floor(x / 16) * 8192 + Math.floor(z / 16);
  const built = (x: number, z: number) => { for (const i of [-16, 0, 16]) for (const j of [-16, 0, 16]) high.add(cell(x + i, z + j)); };
  for (const l of lines) if (l.rank > 5 && l.rank !== RAIL) for (let s = 0; s <= l.len; s += 8) { const q = spot(l, s); built(q.x, q.z); }
  for (const b of bridges) if (b.rank > 5 && b.rank !== RAIL) for (let i = 0; i < b.p.length; i += 2) built((b.p[i] - tx * EXT) * k, (b.p[i + 1] - ty * EXT) * k);
  each(layers, 'transportation_name', (q, geo, s, type) => {
    if (type !== 2 || !q.name || q.class === 'rail' || q.class === 'ferry' || q.subclass === 'platform' || q.subclass === 'corridor') return;
    // Shops on upper floors and platforms of stations come as names with a semicolon.
    if (q.class === 'path' && String(q.name).includes(';')) return;
    const name = String(q.name).split(';')[0];
    // A pedestrian street can meet a road even though it carries no traffic.
    const street = q.subclass === 'pedestrian' || ['minor', 'tertiary', 'secondary', 'primary', 'trunk', 'busway'].includes(String(q.class));
    const road = q.class === 'service' ? 'service' : street ? 'street' : undefined;
    for (const r of geo) if (r.length > 1) {
      const pts = r.flatMap((p) => [(p.x * size) / s, (p.y * size) / s]);
      if (near && region.cc === 'us' && ['minor', 'tertiary', 'secondary', 'primary'].includes(String(q.class)) && !/\balley\b/i.test(name)) addresses.push({ name, p: pts });
      if (piste && ['path','track','service','aerialway'].includes(String(q.class))) {
        for (const p of piste.outside(pts, x0, z0, 1)) streets.push({ name, pts: new Float32Array(p), road });
        continue;
      }
      if (q.class !== 'motorway' && (q.class !== 'trunk' || region.alpine)) { streets.push({ name, pts: new Float32Array(pts), road }); continue; }
      let run: number[] = [];
      const end = () => { if (run.length > 2) streets.push({ name, pts: new Float32Array(run) }); run = []; };
      const f = finer(pts, 12);
      for (let i = 0; i < f.length; i += 2) if (high.has(cell(f[i], f[i + 1]))) run.push(f[i], f[i + 1]); else end();
      end();
    }
  });
  eachLocal(layers, size, (x, z, name, what, cls, sub) => {
      locals.push({ name, x: x + x0, z: z + z0, ...what });
      if (what.shop || ['Stage', 'Library', 'Museum', 'Landmark'].includes(what.kind)) pois.push({ x, z, name, kind: what.kind || cls, shop: what.shop, wares: waresOf(cls, sub, name) });
  }, (x, z) => houses.some(b => !b.min && !b.cover && inRing(b.rings[0], x, z) && !b.rings.slice(1).some(r => inRing(r, x, z))));
  const groundPhoto = photo && photoGround(photo, size, mask, soil, mapped, sights, layers);
  const cover = groundPhoto ? groundPhoto.cover : near ? soilOf(mask, soil, region.europe, old) : undefined, across = cover ? Math.sqrt(cover.length / 2) : 0;
  if (cover) { locks?.turf(cover); cut?.bareWalls(cover, mask, tx, ty, size); }
  const coverAt = (x: number, z: number) => (cover && x > 0 && z > 0 && x < size && z < size ? cover[(Math.floor((z / size) * across) * across + Math.floor((x / size) * across)) * 2] : 0);
  const paved = photo ? (x: number, z: number) => coverAt(x, z) > 150 : null;
  const bustle = new Bustle(size, pois), under = (x: number, z: number) => spans.over(x, z, 2) < Infinity;
  const atHouse = markHouses(houses, lines, pois, size);
  // Rank is local. Even a tiny chapel can be first in a quiet street.
  for (const l of locals) if (worship(l.kind)) {
    const x = l.x - x0, z = l.z - z0;
    l.grand = atHouse(x, z, 0).some(b => b.grand && inRing(b.rings[0], x, z) &&
      (b.area >= 2200 || b.h >= 24 || (b.area >= 1100 && b.h >= ((l.rank ?? Infinity) <= 3 ? 10 : 15))));
  }
  if (near) for (const b of tradesIn(houses, pois, locals.map((l) => ({ ...l, x: l.x - x0, z: l.z - z0 })), paved, mask, region)) mask.fill(b.rings, BLOCK);

  const taken = near ? roadways(lines) : null, courts = taken ? lines.map((l) => courtsOf(l, mask, taken, coverAt)) : [], yard: number[] = [];
  // Keep the guessed pavement and its riding height out of a measured yard.
  for (const m of measured ?? []) if (m.yard) {
    const [a, b, u, v] = m.yard;
    courts.forEach((list, i) => courts[i] = list.filter((q) => {
      const p = spot(lines[i], (q.from + q.to) / 2, q.side * q.far), x = p.x - m.x, z = p.z - m.z;
      const along = x * m.c + z * m.s, across = z * m.c - x * m.s;
      return along < a || along > u || across < b || across > v;
    }));
  }
  for (const [i, l] of lines.entries()) for (const c of courts[i] ?? []) for (let s = c.from; s < c.to; s += 12) {
    const e = Math.min(c.to, s + 12), o = c.side * (l.half + l.walk), a = spot(l, s, o), b = spot(l, e, o), d = spot(l, s, c.side * c.far), f = spot(l, e, c.side * c.far);
    mask.fill([[a.x, a.z, b.x, b.z, f.x, f.z, d.x, d.z]], ROAD);
    yard.push((a.x + d.x) / 2 + x0, (a.z + d.z) / 2 + z0, (b.x + f.x) / 2 + x0, (b.z + f.z) / 2 + z0, (c.far - l.half - l.walk) / 2);
  }
  const { onRoad: pavedRoad, plan: streetsPlan, paths: footways, lanes, verges, cleared, parking } = paveStreets(lines, g, { walk, curb, road, mark, lawn }, region, near, taken, courts, near && !photo ? (x, z) => (soil.at(x, z) & SQUARE) !== 0 || (coverAt(x, z) > 150 && !(mask.at(x, z) & (LAWN | WOOD)) && !(soil.at(x, z) & OTHER)) : null, mask);
  for (const f of floors) layFloor(f, g, (x, z) => (x >= 0 && z >= 0 && x < size && z < size ? g.height(x, z) : site.elev.at((tx + x / size) / TILES, (ty + z / size) / TILES)), { walk, curb, road, mark });
  const onRoad = (x: number, z: number) => pavedRoad(x, z) || (Math.min(x, z, size - x, size - z) < 11 && occupied(x, z));
  const pavement = (x: number, z: number) => {
    if (streetsPlan?.walks.holds(x, z)) return verges.holds(x, z) ? 'grass' as const : true;
    return pavedRoad(x, z) || footways.holds(x, z) || lanes.holds(x, z);
  };
  const wall = new Surf(true);
  const flues: number[] | undefined = near && region.snow ? [] : undefined, fits: number[] = [];
  const walkAt = (x: number, z: number) => {
    // A doorstep can be across the tile edge or on the cut side of a raised street.
    if (g.beyond && (x < 0 || z < 0 || x > size || z > size)) return g.beyond(x, z) + RISE.foot;
    if (pavedRoad(x, z)) return g.height(x, z) + RISE.road;
    if (streetsPlan?.walks.holds(x, z)) return g.height(x, z) + RISE.walk;
    return hills.height(x, z) + RISE.foot;
  };
  // End a driveway at the service lane on the bank, before the drop to the street below.
  const access = raised ? (x: number, z: number) => onRoad(x, z) || (!!raised[Math.floor(z / g.cell) * n + Math.floor(x / g.cell)] && lanes.holds(x, z)) : onRoad;
  const shopFronts = near ? site.frontages?.flatMap(({ wall }) => wall && Math.max(wall[0], wall[2]) >= x0 - 10 && Math.min(wall[0], wall[2]) < x0 + size + 10 &&
    Math.max(wall[1], wall[3]) >= z0 - 10 && Math.min(wall[1], wall[3]) < z0 + size + 10 ? [wall.map((v, i) => v - (i % 2 ? z0 : x0))] : []) : undefined;
  const reservedFront = shopFronts?.length ? (x: number, z: number, half: number) => shopFronts.some(([a, b, c, d]) => gap(x, z, a, b, c, d) < half) : undefined;
  const { solid, walls, drives, aprons, faces, entrances } = buildHouses(houses, g, mask, wall, roof, region, near, access, bits, flues, fits, walkAt, pavement, near && region.cc === 'us' ? houseStreets(addresses, lines) : undefined, reservedFront);
  // Leave room for the far corner of a pickup and a 1.5 m walk along the doors.
  if (shopFronts) entrances.push(...shopFronts);
  const pathsIn = entrances.length ? beside(entrances, 4.75) : undefined;
  const noBay = pathsIn || spots ? (x: number, z: number) => keptOpen(x, z) || !!pathsIn?.(x, z) : undefined;
  if (near) for (const d of [...drives, ...aprons]) mask.fill([d], DRIVE);
  const bookSigns = near && fronts ? emblemsOf(fronts, streets, pois, g, x0, z0, trades) : null;
  const names = new Names(streets), { shops, hangs, doors } = near ? hangSigns(pois, walls, wall, g, lines, x0, z0, trim, region, mask, bustle, under, bookSigns?.signed) : { shops: [], hangs: [], doors: [] };
  if (bookSigns) fillWindows(bookSigns.signed, bookSigns.windows, wall);
  const paths = near ? roadways(lines, true) : null;
  const props = paths ? furnish(lines, g, mask, names, region, x0, z0, seed, walk, occupied, paths, photo, (x, z, grass) => keptOpen(x, z) || onRoad(x, z) || (grass && !!paved?.(x, z)), listed) : { trees: [], cars: [], lamps: [], signals: [], things: [], posts: [], corners: [] };
  const shares = custom?.parked;
  for (const { name, lat, lon, reach } of custom?.areas ?? []) {
    const [x, z] = toLocal(origin, lat, lon);
    if (x > x0 - reach && x < x0 + size + reach && z > z0 - reach && z < z0 + size + reach) areas.push({ name, x, z, reach });
  }
  // Keep curb spaces separate from marked bays until all the clearances are known.
  const streetCars = props.cars;
  props.cars = [];
  if (near && region.street.plate.on === 'wall') hangPlates(props.corners, walls, x0, z0, sizeOf);
  const automatic = measured?.some((m) => m.poles) ? lines.filter((l) => !l.measured?.poles) : lines;
  const { poles, wires } = paths ? wire(automatic, g, mask, names, region, walls, props.posts, occupied, paths, under, x0, z0, seed) : { poles: [], wires: [] };
  if (measured) for (const m of measured) kit!.power(m, g, x0, z0, (x, z) => site.elev.at((tx + x / size) / TILES, (ty + z / size) / TILES), props, poles, wires);
  for (let i = 0; i < poles.length; i += 5) props.posts.push(poles[i], poles[i + 2], 0.17, 9);
  if (near) outside(lines, doors, walls, g, mask, region, free.length ? (x, z) => keptOpen(x, z) || onRoad(x, z) : onRoad, props, x0, z0, seed);
  // Reserve the spots that must stay clear even when the survey comes late.
  const avoid = near && listed ? new Near() : undefined;
  const growsNot = free.length ? (x: number, z: number) => keptOpen(x, z) || !!paved?.(x, z) : paved;
  let plots: number[] = [], fences: number[] = [], planted = 0, flights: Flights = { ways: [], solid: [] };
  const hung: number[] = [], strew: Strew = (x, z, turn, big, kind, own, sink = 0) => { if (x >= 0 && z >= 0 && x < size && z < size) hung.push(x + x0, g.height(x, z) - 0.02 - sink, z + z0, turn, 0, big, kind, own); };
  if (near) {
    // Nothing grows on drives.
    for (const d of [...drives, ...aprons]) mask.fill([d], ROAD);
    const steps: Line[] = [];
    approaches(houses, g, mask, walk, steps, verges, cleared?.keep);
    const held = banks(lines, houses, g, mask, region, seed, curb, green, bits, lawn, strew);
    ({ out: plots, solid: fences } = gardens(houses, g, mask, region, x0, z0, green, paved, held.over));
    flights = stairs(lines, steps, g, under, curb, bits);
    fences.push(...held.solid, ...flights.solid);
    for (const [a, b, r, turn] of region.blocks ?? []) { const [x, z] = toLocal(origin, a, b); if (x > x0 - r && z > z0 - r && x < x0 + size + r && z < z0 + size + r) fences.push(...blocks([x - x0, z - z0, r, turn], g, mask, seed, curb, green, bits, strew)); }
    for (const t of risen) { t.build(g, seed, lawn, meadow, { green, walk, stone: deck }, bits); fences.push(...t.solid); for (const [a, b, c, d] of t.tall) uncut.push(a + x0, b + z0, c + x0, d + z0); }
    yards(houses, mask);
    if (custom?.vacant && !region.snow) {
      for (const rings of [...parks, ...campus, ...dark, ...shared]) soil.fill(rings, OTHER);
      vacant(lines, g, mask, soil, seed, green, x0, z0, props, listed, plots, fences, uncut, (x, z) => closed(x, z) || coverAt(x, z) > 150 || held.over(x, z) > .1);
    }
    planted = plots.length;
    // For hand-built landmarks the aerial also shows the roof. Do not
    // mistake that patch of dark pixels for a clump of trees.
    if (region.alpine) for (const [x,z,r] of away) mask.disc(x-x0,z-z0,r,HOUSE);
    // The same mask protects the soil under guessed trees.
    if (!listed) for (const [x, z, r] of free) mask.disc(x, z, r + 0.75 / mask.k, HOUSE);
    const from = props.trees.length;
    if (!listed) plant(g, mask, region, props.trees, x0, z0, seed, photo, paved, use, fences);
    if (!listed) for (let i = from; i < props.trees.length; i += 6) props.posts.push(props.trees[i], props.trees[i + 2], trunkOf(props.trees[i + 4], props.trees[i + 3]), 9);
    undergrowth(props.trees, from, g, mask, region, x0, z0, seed, photo && !listed ? (x, z) => photo.wooded(x, z, 9) > 0.55 : inWood(mask), growsNot, plots);
    if (!listed && measured?.length) kit!.plantLocal(measured, g, mask, props, forms, x0, z0);
  }
  const over: typeof spans.over = risen.length ? (x, z, pad) => Math.min(spans.over(x, z, pad), ...risen.map((t) => t.over(x, z, pad))) : spans.over;
  if (bridges.length || risen.length) clearBelow(over, { ...props, forms }, x0, z0);
  for (let i = 0; i < spans.wires.length; i += 7) wires.push(...spans.wires.slice(i, i + 7).map((v, j) => v + [x0, 0, z0, x0, 0, z0, 0][j]));
  for (let i = 0; i < spans.lamps.length; i += 5) props.lamps.push(spans.lamps[i] + x0, spans.lamps[i + 1], spans.lamps[i + 2] + z0, spans.lamps[i + 3], spans.lamps[i + 4]);
  for (let i = 0; i < spans.posts.length; i += 4) props.posts.push(spans.posts[i] + x0, spans.posts[i + 1] + z0, spans.posts[i + 2], spans.posts[i + 3]);

  cut?.lightCut(tx, ty, g, x0, z0, floods, props.posts);
  const posts = new Near(), signsAt = props.posts.length;
  for (let i = 0; i < props.posts.length; i += 4) posts.add(props.posts[i] - x0, props.posts[i + 1] - z0, props.posts[i + 2]);
  if (streetsPlan && taken) namePosts(props, streetsPlan, g, mask, region, x0, z0, taken, posts, under);
  if (avoid) for (let i = signsAt; i < props.posts.length; i += 4) avoid.add(props.posts[i] - x0, props.posts[i + 1] - z0, 1.35);

  // Car parks.
  if (measured) for (const m of measured) kit!.park(m, g, x0, z0, use, props);
  if (paved || parking) {
    // Reserve the crossing where a shared footway connects two stretches of trail.
    const ends = new Set<string>();
    for (const { bikes, p } of ways) if (bikes === 'path') for (const i of [0, p.length - 2]) ends.add(`${p[i]},${p[i + 1]}`);
    const walks = ways.filter(({ bikes, p }) => bikes === 'footway' && [0, p.length - 2].every(i => ends.has(`${p[i]},${p[i + 1]}`)));
    const shared = walks.length ? roadbed(walks.map(w => lineOf({ ...w, rank: 1 }, k)), size) : null;
    const open = (x: number, z: number) => (paved ? paved(x, z) : parking!.holds(x, z) && !footways.holds(x, z)) && !occupied(x, z, 0.4) && !(mask.at(x, z) & (HOUSE | WATER | WOOD | LAWN)) && !posts.hit(x, z, 0.8) && !shared?.(x, z, 0.3, 1);
    const { bays, marks } = baysOf(lines, open, taken!, seed, noBay);
    if (cleared) for (const b of bays) cleared.keep(disc(b.x, b.z, 3.2, 8));
    for (const [ax, az, bx, bz] of marks) { const l = Math.hypot(bx - ax, bz - az), px = (-(bz - az) / l) * 0.05, pz = ((bx - ax) / l) * 0.05; g.drape(use, [ax + px, az + pz, ax - px, az - pz, bx - px, bz - pz, bx + px, bz + pz], WHITE, PAINT, 0.018); }
    const from = props.cars.length;
    for (const b of bays) if (b.car >= 0) {
      if (avoid) for (const d of [-1, 1]) avoid.add(b.x + b.dx * d, b.z + b.dz * d, 1.35);
      const [y, pitch, lean] = g.stand(b.x, b.z, Math.sin(b.yaw), -Math.cos(b.yaw));
      props.cars.push(b.x + x0, y + 0.01, b.z + z0, b.yaw, pitch, b.car, lean);
    }
    if (region.cc === 'us') mixParking(props.cars, shares, from);
  }

  for (const [i, d] of drives.entries()) g.drape(walk, d, [0xa9a69d, 0x9d9a92, 0x5f6062][i % 7 ? 0 : 1], PLAIN, 0.03);

  for (const a of aprons) g.path(curb, a, 0xa39f96, PLAIN, RISE.walk + 0.026, undefined, true);

  const lying: number[] = [];
  if (near) {
    for (const p of shared) patches(p, g, mask, seed, (x, z) => inRing(p[0], x, z), use, trim, strew);
    for (const w of wild) bushes(w.rings, g, mask, seed, (x, z) => inRing(w.rings[0], x, z) && !w.rings.slice(1).some((o) => inRing(o, x, z)), w.every, strew);
    shoreline(ground, water, mask, region, seed, x0, z0, lying, (x, z) => sands.some((q) => inRing(q, x, z)), (x, z) => (mask.at(x, z) & (LAWN | ROAD | BLOCK | YARD)) !== 0 || (soil.at(x, z) & HARD) !== 0, sands.length > 0);
  }
  // Highways.
  let boards: Board[] = [];
  if (near && !region.old && !region.europe) {
    const exits: Exit[] = [], routes: Route[] = [], mouths: Mouth[] = [];
    each(layers, 'transportation_name', (q, geo, s, type) => {
      if (q.class !== 'motorway' && q.class !== 'trunk' || !q.ref) return;
      const no = /\d+/.exec(String(q.ref))?.[0];
      if (type === 1) { for (const r of geo) for (const p of r) exits.push({ x: (p.x * size) / s, z: (p.y * size) / s, ref: String(q.ref) }); return; }
      if (no && /^us-/.test(String(q.network))) for (const r of geo) routes.push({ name: `${q.network === 'us-interstate' ? 'I-' : q.network === 'us-highway' ? 'US ' : 'SR '}${no}`, no: +no, pts: r.flatMap((p) => [(p.x * size) / s, (p.y * size) / s]) });
    });
    // A tunnel begins where a road under the open sky ends.
    const ends = new Set<string>(), key = (x: number, z: number) => `${Math.round(x)}:${Math.round(z)}`, open = [...lines.filter((l) => l.rank > 5 && l.rank !== RAIL).map((l) => l.p), ...bridges.filter((b) => b.rank > 5 && b.rank !== RAIL).map((b) => b.p.map((v, i) => (v - (i % 2 ? ty : tx) * EXT) * k))];
    for (const p of open) { const n = p.length; for (const i of [0, n - 2]) for (const a of [-1, 0, 1]) for (const c of [-1, 0, 1]) ends.add(key(p[i] + a, p[i + 1] + c)); }
    each(layers, 'transportation', (q, geo, s, type) => {
      if (type !== 2 || q.brunnel !== 'tunnel' || q.class !== 'motorway' && q.class !== 'trunk') return;
      for (const r of geo) for (const [a, b] of [[r[0], r[1]], [r[r.length - 1], r[r.length - 2]]]) {
        const x = (a.x * size) / s, z = (a.y * size) / s, dx = ((b.x - a.x) * size) / s, dz = ((b.y - a.y) * size) / s, l = Math.hypot(dx, dz) || 1;
        if (ends.has(key(x, z))) mouths.push({ x, z, dx: dx / l, dz: dz / l, half: Number(q.ramp ?? 0) ? 3.4 : q.oneway ? 6.8 : 10 });
      }
    });
    const f = furnishFreeways({ lines, bridges, rims: spans.rims, spans, exits, routes, mouths, names, g, mask, tx, ty, k, x0, z0, size, seed, deck, roof, use, props, freeways });
    boards = f.boards; solid.push(...f.solid);
  }

  for (const v of hung) plots.push(v);
  if (near) {
    kerryView(tx, ty, g, x0, z0, props.trees, forms, props.posts, plots);
    locks?.clear(x0, z0, props.trees, forms, props.posts, plots);
    locks?.plant(plots, g, x0, z0);
  }
  for (const t of risen) { t.lift(props.trees, 6, x0, z0); t.lift(plots, 8, x0, z0); t.lift(props.lamps, 5, x0, z0); }
  // Street furniture can be set down from either side of a street. Check its final place.
  if (fields.length || trails || cuts.length || noBay) {
    const clear = (list: number[], n: number, z = 2, shut = closed) => {
      let to = 0;
      for (let i = 0; i < list.length; i += n) if (!shut(list[i] - x0, list[i + z] - z0)) {
        if (i !== to) list.copyWithin(to, i, i + n);
        to += n;
      }
      list.length = to;
    };
    const blocked = noBay ? (x: number, z: number) => playing(x, z) || noBay(x, z) : closed;
    clear(streetCars, 7, 2, blocked); clear(props.cars, 7, 2, blocked); clear(props.lamps, 5); clear(props.things, 6); clear(props.posts, 4, 1);
    clear(props.signals, 5, 2, playing); clear(plots, 8, 2, playing); clear(poles, 5, 2, playing);
  }
  if (trails) clearBelow((x, z) => trails.open(x, z) ? -Infinity : Infinity, { ...props, forms }, x0, z0);
  // Seats, lamps and goals share the field texture but stand above the snow.
  const ink = bowls.length ? new Surf() : undefined;
  if (ink) stands(bowls, g, roof, ink, solid, floods, x0, z0);
  // The city draws the lanterns of its main street. Here is the light they throw.
  if (near && region.alpine) for (let i = 0, p = props.posts; i < p.length; i += 4) if (p[i + 3] === LANTERN.low || p[i + 3] === LANTERN.tall) {
    const tall = p[i + 3] === LANTERN.tall;
    floods.push(p[i], g.height(p[i] - x0, p[i + 1] - z0) + p[i + 3] - 0.4, p[i + 1], tall ? 140 : 54, tall ? 26 : 18, 0, 0, 1, 0.7, 0.4);
  }
  if (near) locks?.light(floods, g, x0, z0);
  retainBanks(g, occupied, spans, green, lawn);
  solid.push(...spans.solid, ...sides);
  for (const v of rims) solid.push(v);
  const firm = solid.length;
  for (const v of fences) solid.push(v);
  const fixed = solid.length;
  // Keep entrances clear before adding the collision lines for the parked cars.
  for (const { x, z, width, noParking: radius, name } of site.frontages ?? []) {
    const reach = Math.max(radius, name ? width : width / 2);
    if (x + reach < x0 || x - reach > x0 + size || z + reach < z0 || z - reach > z0 + size) continue;
    for (const signs of [shops, hangs]) for (let i = signs.length - 1; i >= 0; i--) {
      if (Math.hypot(signs[i].x - x, signs[i].z - z) < width / 2) signs.splice(i, 1);
    }
    if (name) {
      // The label of the model stands for the one the map would give it.
      const plain = (s: string) => s.replaceAll('’', "'"), own = plain(name.text);
      for (let i = locals.length - 1; i >= 0; i--) { const l = locals[i]; if (l.shop && Math.hypot(l.x - x, l.z - z) < width && plain(l.name).startsWith(own)) locals.splice(i, 1); }
      if (x >= x0 && x < x0 + size && z >= z0 && z < z0 + size) locals.push({ name: name.text, x, z, kind: '', shop: false, up: name.up });
    }
    if (radius > 0) for (const cars of [streetCars, props.cars]) for (let i = cars.length - 7; i >= 0; i -= 7) if (Math.hypot(cars[i] - x, cars[i + 2] - z) < radius) cars.splice(i, 7);
  }
  if (region.cc === 'us' && streetCars.length) mixParking(streetCars, shares);
  const kerb = region.cc === 'us' ? streetCars.length : 0;
  if (streetCars.length) props.cars = streetCars.concat(props.cars);
  if (cleared) {
    const { keep } = cleared;
    for (const p of [...drives, ...aprons]) keep(p);
    for (const s of squares) keep(s.ring);
    for (const p of sights) {
      if (p.cls === 'bus' || p.sub === 'bus_stop' || p.sub === 'bus_station') keep(disc(p.x, p.z, 10, 12));
      else if (p.cls === 'parking' || p.sub === 'parking_space') keep(disc(p.x, p.z, 4, 8));
    }
    for (let i = 0; i < props.cars.length; i += 7) keep(disc(props.cars[i] - x0, props.cars[i + 2] - z0, 3.5, 8));
  }
  const drifts = cleared && streetsPlan ? (await import('./snowbanks')).plough(streetsPlan, cleared.areas, g, mask, curb, region.snow, under) : undefined;
  for (let i = 0; i < props.cars.length; i += 7) parkedLines(region.cc, props.cars, i, solid, solid.length, x0, z0);

  if (near) parkLamps(lines, props, x0, z0, region.left, { parks, campus, dark, risen, away, g, mask, posts, solid, occupied, under, playing: closed, avoid });
  else if (!listed) blanket = canopy(g, mask, region, tx, ty);

  for (const l of lines) if (l.rank !== RAIL && !l.steps) {
    for (const p of clipLine(l.p, 0, 0, size, size)) { const pts = lifted(p, g, x0, z0); roads.push({ pts, rank: l.rank, half: l.half, walk: l.walk, verge: l.verge, oneway: l.oneway, bridge: false, stone: l.stone, dirt: l.dirt, pass: l.pass, ...l.section?.divided && { count: l.section.lanes }, ...l.bike && { bike: l.bike }, lanes: l.lay && laid(l.p, l.lay, pts, x0, z0), ...l.gravel && { gravel: l.gravel } }); }
  }
  // An open drive may run out onto a paved alley. Keep its asphalt under the snow.
  for (const m of measured ?? []) for (const [kind, width, line, tip] of m.ways) if (tip && kind === 'drive' && line.length === 4) {
    const [x, z] = m.at(line[0], line[1]), [u, v] = m.at(line[2], line[3]), dx = u - x, dz = v - z, len = Math.hypot(dx, dz);
    for (const r of roads) if (r.rank === 1 && !r.dirt) {
      const p = r.pts;
      for (let i = 0; i + 5 < p.length; i += 3) {
        const a = (p[i] + p[i + 3]) / 2 - x0 - x, b = (p[i + 2] + p[i + 5]) / 2 - z0 - z;
        if (Math.abs(a * dz - b * dx) < len * width / 2 && Math.abs((a * dx + b * dz) / len - len / 2) < len / 2 + r.half) (r.drive ??= []).push(i);
      }
    }
  }
  for (const b of bridges) if (b.rank !== RAIL) {
    const pts = new Float32Array((b.p.length / 2) * 3);
    for (let i = 0; i < b.p.length / 2; i++) {
      const j = b.count && b.reversed ? pts.length - 3 - i * 3 : i * 3;
      pts[j] = (b.p[i * 2] - tx * EXT) * k + x0; pts[j + 1] = b.y![i]; pts[j + 2] = (b.p[i * 2 + 1] - ty * EXT) * k + z0;
    }
    roads.push({ ...b.count && { count: b.count }, ...b.frontage && { frontage: true }, pts, rank: b.rank, half: b.half, walk: 0, verge: 0, oneway: b.oneway, bridge: true, lanes: b.lay && laid(b.p.map((v, i) => (v - (i % 2 ? ty : tx) * EXT) * k), b.lay, pts, x0, z0) });
  }
  for (const { pts, half, raised, frontage } of spans.joints) roads.push({ ...frontage && { frontage }, ...raised && { raised }, pts: new Float32Array(pts.map((v, i) => v + (i % 3 === 0 ? x0 : i % 3 === 2 ? z0 : 0))), rank: 0, half, walk: 0, verge: 0, oneway: 0, bridge: true });
  for (const { pts, half } of flights.ways) roads.push({ pts: new Float32Array(pts.map((v, i) => v + (i % 3 === 0 ? x0 : i % 3 === 2 ? z0 : 0))), rank: 0, half, walk: 0, verge: 0, oneway: 0, bridge: true, steps: true });
  if (map) {
    if (trails) piste!.draw(map.g, x0, z0, 768/size, 768, 768);
    for (const b of houses) if (b.min < 2.4) map.area(b.rings, '#d5cfc3');
    for (const pass of [0, 1]) for (const r of roads) map.street(r, x0, z0, pass);
  }
  for (const { pts, half, raised } of risen.flatMap((t) => t.ways)) roads.push({ raised, pts: new Float32Array(pts.map((v, i) => v + (i % 3 === 0 ? x0 : i % 3 === 2 ? z0 : 0))), rank: 0, half, walk: 0, verge: 0, oneway: 0, bridge: true });

  const wetGrid = sand?.a ?? new Uint8Array(WET * WET);
  for (let j = 0; j < WET; j++) for (let i = 0; i < WET; i++) {
    const m = mask.a[(j * 4 + 2) * Mask.N + i * 4 + 2];
    if (m & (WATER | ROAD | HOUSE)) wetGrid[j * WET + i] = m & WATER && !(m & ROAD) ? 1 : 0;
  }
  const f32 = (a: number[]) => new Float32Array(a);
  const world = (a: number[]) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 2) { o[i] = a[i] + x0; o[i + 1] = a[i + 1] + z0; } return o; };
  for (const s of streets) s.pts = world([...s.pts]);
  // Even the shade of surveyed trees would change paths, parking and lamps. Finish the square first.
  // Bare highway cuts look paved from above. Don't build terraces on
  // steep faces without buildings or mapped hard ground.
  const roadside = photo && new Pieces(drawn.filter(l => l.rank === TRUNK && !l.oneway && !l.ramp), 50, G);
  const pavingAt = near ? (x: number, z: number, ny: number) => {
    if (ny < .95 && roadside?.at(x, z).length && !(soil.at(x, z) & (HARD | SQUARE)) && !groundPhoto?.built(x, z)) return 0;
    return coverAt(Math.min(size - 1, Math.max(1, x)), Math.min(size - 1, Math.max(1, z))) / 255;
  } : townAt(mask, soil, region.europe);
  const pending = !known && (missing & LATE) && late;
  if (known || pending) {
    const bare: Bare = { tx, ty, lod, locks, cut, x0, z0, size, seed, region, mask, g: hills, open: fields.concat(plazas), houses, planted, onRoad, playing: closed, paved: growsNot, fronts: shopFronts, avoid, over: bridges.length || risen.length ? over : null, lift: risen.length ? (list, n) => { for (const t of risen) t.lift(list, n, x0, z0); } : undefined };
    // A tree beside a storage row needs a patch of open soil in the asphalt.
    const rows = houses.filter(b => b.storage);
    if (rows.length) {
      const aisle = beside(rows.map(b => b.rings[0].concat(b.rings[0].slice(0, 2))), 7);
      bare.aisle = (x, z) => aisle(x, z) && coverAt(x, z) > 150;
    }
    if (measured?.some(m => m.grove)) bare.local = (out, forms) => kit!.plantLocal(measured, g, mask, out, forms, x0, z0);
    if (known) {
      const add = grow(known, bare, walk);
      blanket = add.woods; props.trees = add.trees; forms = add.forms;
      for (const v of add.posts) props.posts.push(v);
      for (const v of add.yard) plots.push(v);
    } else if (pending) pending(later(site.survey, bare));
  }
  const surface = land(hills, base, pavingAt).mesh(size), finish = pending && photo ? cover?.slice() : cover;
  if (trails && finish) trails.paint(finish);
  // Keep these together so the wheels can follow the very same slope.
  for (const row of lips) {
    const [a, b, c, d] = row.map(([x, y, z]) => green.vert(x, y, z, 0, 1, 0, 0, 0, strandRgb, region.pebbles ? STRAND : WASHED)), [p, q, , r] = row;
    if ((q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]) > 0) green.quad(a, b, c, d); else green.quad(d, c, b, a);
  }
  // Keep the ground and paving for the late job when sending the buffers to the rider.
  const ride = g.fine ?? g, bank = hills !== g ? hills.fine?.h : undefined;
  return {
    faces: near ? f32(faces) : undefined, lips: lips.length / 2 || undefined,
    key: `${tx}/${ty}`, tx, ty, lod, x: x0, z: z0, size, cells: ride.n, heights: pending ? ride.h.slice() : ride.h, banks: pending ? bank?.slice() : bank, cover: finish, paving: (photo ? 0 : region.europe ? 2 : 1) + (trails && finish ? 3 : 0), relief: reliefOf(houses, mask, props.trees, x0, z0, size, forms),
    meshes: {
      land: surface, use: use.mesh(size), green: green.mesh(size), woods: blanket?.mesh(size), water: wet.mesh(size), walk: walk.mesh(size), curb: curb.mesh(size),
      fields: region.snow ? ink?.mesh() : paint(g, games, ink), road: road.mesh(size), mark: mark.mesh(size), deck: deck.mesh(size), roof: roof.mesh(size), wall: wall.mesh(size),
    },
    fields, floods: f32(floods), trees: f32(props.trees), forms: forms.length ? f32(forms) : undefined, yard: f32(plots), kerb, cars: f32(props.cars), lamps: f32(props.lamps), glows: f32(glowsOf(walls, x0, z0)), signals: f32(props.signals), things: f32(props.things), strewn: f32(lying), posts: f32(props.posts), corners: props.corners,
    fits: f32(fits), paths: g.pathData(), drifts, tall: uncut.length ? f32(uncut) : undefined, flues: flues?.length ? f32(flues) : undefined, ...sortBits(bits, size), solid: world(solid), firm, fixed, wet: wetGrid, level: ground.level ?? undefined, roads, courts: f32(yard), shops, hangs, boards, emblems: bookSigns?.emblems ?? [], streets, areas, grounds, locals, busy: bustle.bytes(), poles: f32(poles), wires: f32(wires), map: map?.done(), missing,
  };
}

/** A light every six metres along the windows of each shop. */
function glowsOf(walls: Wall[], x0: number, z0: number): number[] {
  const out: number[] = [];
  for (const w of walls) if (w.units && w.street) for (let n = Math.max(1, Math.round(w.len / 6)), i = 0; i < n; i++) { const t = (i + 0.5) / n, u = shopAt(w, t * w.len); if (u) out.push(w.ax + (w.bx - w.ax) * t + x0 + w.nx * 0.3, u.floor + 1.9, w.az + (w.bz - w.az) * t + z0 + w.nz * 0.3, w.nx, w.nz); }
  return out;
}

interface Sheet { rings: number[][]; rgb: number; kind: number; /** The outline of a whole park. */ park: boolean; beach?: boolean }
type Geo = { x: number; y: number }[][];
/** The places with a name that people know their town by. */
function eachLocal(layers: VectorTile['layers'], size: number, fn: (x: number, z: number, name: string, what: NonNullable<ReturnType<typeof localOf>>, cls: string, sub: string) => void, inside?: (x: number, z: number) => boolean) {
  each(layers, 'poi', (q, geo, s) => {
    if (!q.name) return;
    const cls = String(q.class), sub = String(q.subclass), rental = cls === 'bicycle_rental' || sub === 'bicycle_rental';
    for (const r of geo) for (const p of r) if (p.x >= 0 && p.y >= 0 && p.x < s && p.y < s) {
      const x = p.x * size / s, z = p.y * size / s, what = localOf(cls, sub, rental && inside?.(x, z));
      if (what && worship(what.kind)) what.rank = Number(q.rank);
      if (what) fn(x, z, String(q.name), what, cls, sub);
    }
  });
}
/** Fetches what a square will be built from. Whatever fails here is asked for again when it is needed. */
export function fetchFor(site: Site, tx: number, ty: number, wide: boolean) {
  const still = (p: Promise<unknown>) => void p.catch(() => undefined);
  still(site.tiles.get(14, tx, ty));
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) still(site.tiles.get(14, tx + i, ty + j));
  if (wide) return; // where the ride begins in this town is not known yet
  still(site.elev.need(tx / TILES, ty / TILES, (tx + 1) / TILES, (ty + 1) / TILES));
  still(site.facts.get(14, tx, ty));
  still(site.survey.get('trees', tx, ty));
  still(site.survey.get('book', tx, ty));
  still(site.survey.get('heights', tx, ty));
  if (site.aerial.on) still(site.aerial.warm(tx, ty)); else still(woodsOf(site.land, tx, ty, tileSize(site.origin)));
}
/** The same for all squares around one, without building anything: to find the middle of a town before its houses stand. */
export async function localsAround(site: Site, tx: number, ty: number, reach: number): Promise<Local[]> {
  const size = tileSize(site.origin), out: Local[] = [], jobs: Promise<void>[] = [];
  for (let r = 0; r <= reach; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r) jobs.push(site.tiles.get(14, tx + i, ty + j).then((t) => {
    const [x0, z0] = tileCorner(site.origin, tx + i, ty + j);
    if (t) eachLocal(t.layers, size, (x, z, name, what) => out.push({ name, x: x + x0, z: z + z0, ...what }));
  }, () => undefined));
  await within(Promise.all(jobs), 950);
  return out;
}
function each(layers: VectorTile['layers'], name: string, fn: (q: Record<string, unknown>, geo: Geo, extent: number, type: number, id: number | undefined) => void) {
  const l = layers[name];
  if (l) for (let i = 0; i < l.length; i++) { const f = l.feature(i); fn(mapTags(f.properties), f.loadGeometry(), l.extent, f.type, f.id); }
}
/** Keep only the nearby pieces of long shop fronts or storage rows in the search. */
function beside(lines: number[][], pad: number) {
  const pieces = new Pieces(lines.map(p => ({ p })), pad, 32);
  return (x: number, z: number) => {
    const near = pieces.at(x, z);
    for (let i = 0; i < near.length; i += 2) {
      const p = lines[near[i]], j = near[i + 1];
      if (gap(x, z, p[j], p[j + 1], p[j + 2], p[j + 3]) < pad) return true;
    }
    return false;
  };
}
const G = 28;
/** Estimate the ground beside the streets from the photo and the surrounding buildings. */
export function photoGround(photo: Photo, size: number, mask: Mask, soil: Mask, mapped: Line[], sights: Sight[], layers: VectorTile['layers']) {
  const middle: { x: number; z: number; r: number; thin: boolean; air?: boolean }[] = [];
  for (const l of mapped) {
    // The photo shows a path a little beside where the map has it, and there would be two.
    const thin = l.rank === 0;
    if (!thin && (l.rank <= 1 || l.rank === RAIL || l.dirt)) continue;
    const count = thin ? Math.ceil(l.len / 1.6) : Math.floor(l.len / 1.6), r = l.half + (thin ? 2.8 : Math.max(2.5, l.walk + 0.8));
    for (let i = 0; i < count; i++) { const { x, z } = spot(l, i * 1.6); middle.push({ x, z, r, thin }); }
  }
  // Between which kind of houses is it? Counted on a coarse grid.
  const side = Math.ceil(size / G), kinds = new Uint8Array(side * side * 2);
  // The map often gives only a point or a row of aisles for a parking lot.
  // Count open land separately so one shed doesn't pave an entire field.
  const open = new Uint8Array(side * side), lots = new Mask(side * G, side);
  const TRADE = 1, RAILS = 2, LOT = 4, ACCESS = 8;
  for (let j = 0; j < side * 4; j++) for (let i = 0; i < side * 4; i++) {
    const x = ((i + 0.5) * G) / 4, z = ((j + 0.5) * G) / 4, m = mask.at(x, z), o = (j >> 2) * side + (i >> 2);
    if (m & BLOCK) kinds[o * 2]++; else if (m & HOUSE) kinds[o * 2 + 1]++;
    if (!(m & (HOUSE | ROAD | WATER | LAWN | WOOD))) open[o]++;
    if (soil.at(x, z) & (HARD | SQUARE)) lots.a[o] = TRADE;
  }
  // An isolated service road can be a mountain track. Only an aisle
  // indicates parking. Freight yards can reach well beyond the tracks.
  for (const p of sights) if (p.cls === 'parking' || p.sub === 'parking_space') lots.disc(p.x, p.z, G * 1.5, LOT);
  for (const l of mapped) {
    const bit = l.rank === RAIL && !l.tram ? RAILS : l.rank === 1 && !l.dirt ? l.service === 'parking_aisle' ? LOT : ACCESS : 0;
    if (!bit) continue;
    const p = finer(l.p, G / 2);
    for (let i = 0; i < p.length; i += 2) lots.disc(p[i], p[i + 1], bit === LOT ? G : G * 1.5, bit);
  }
  each(layers, 'aeroway', (q, geo, s, type) => {
    if (type === 3 && q.class === 'apron') for (const rings of polygons(geo, size / s)) lots.fill(rings, LOT);
    if (type === 2 && (q.class === 'runway' || q.class === 'taxiway')) for (const r of geo) {
      const p = finer(r.flatMap(p => [p.x * size / s, p.y * size / s]), 2);
      for (let i = 0; i < p.length; i += 2) middle.push({ x: p[i], z: p[i + 1], r: q.class === 'runway' ? 15 : 7.5, thin: true, air: true });
    }
  });
  const town = (x: number, z: number) => {
    let a = 0.6, b = 0.6, bare = 0, all = 0, blocks = 0, used = 0, yard = false;
    const u = Math.floor(x / G), v = Math.floor(z / G);
    // Look one cell farther for open country than for nearby buildings.
    for (let j = v - 3; j <= v + 3; j++) for (let i = u - 3; i <= u + 3; i++) if (i >= 0 && j >= 0 && i < side && j < side) {
      const o = j * side + i, d = Math.max(Math.abs(i - u), Math.abs(j - v));
      if (d <= 2) { a += kinds[o * 2]; b += 1.6 * kinds[o * 2 + 1]; }
      bare += open[o]; all += 16;
      blocks += kinds[o * 2];
      used |= (lots.a[o] & ~ACCESS) | kinds[o * 2] | kinds[o * 2 + 1];
      if (lots.a[o] & RAILS || (d <= 1 && lots.a[o] & TRADE)) yard = true;
    }
    // Where nothing is built, a river or a wood can take up half the view.
    // An access road among warehouses is evidence of a truck lot.
    const here = lots.at(x, z);
    if (!yard && !(here & LOT) && !(here & ACCESS && blocks >= all * .02) && bare > (used ? .8 : .4) * all) return -1;
    return a / (a + b);
  };
  const built = (x: number, z: number) => {
    const i = (Math.floor(z / G) * side + Math.floor(x / G)) * 2;
    return kinds[i] || kinds[i + 1];
  };
  return { cover: photo.cover(middle, (x, z) => (mask.at(x, z) & HOUSE) !== 0, town), built };
}

function lifted(p: number[], g: Ground, x0: number, z0: number): Float32Array {
  const out: number[] = [];
  for (let i = 0; i < p.length; i += 2) {
    const steps = i ? Math.max(1, Math.ceil(Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) / 12)) : 1;
    for (let s = 1; s <= steps; s++) {
      const t = i ? s / steps : 1, x = i ? mix(p[i - 2], p[i], t) : p[0], z = i ? mix(p[i - 1], p[i + 1], t) : p[1];
      out.push(x + x0, g.height(x, z), z + z0);
    }
  }
  return new Float32Array(out);
}
/** The bare ground. The first pattern number says how surely it is paved. Up close a finer picture says that better: see soilOf and coverIn. */
function land(g: Ground, rgb: number, town: (x: number, z: number, ny: number) => number): Surf {
  const s = new Surf(), n = g.n, w = n + 1;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = i * g.cell, z = j * g.cell, [nx, ny, nz] = g.normal(x, z);
    s.vert(x, g.h[j * w + i], z, nx, ny, nz, town(x, z, ny), 0, rgb, LAND);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = j * w + i, cell = j * n + i;
    let parts = g.dry.get(cell);
    if (!parts && g.split?.[cell]) {
      const c = g.cell, x = i * c, z = j * c;
      parts = [[x, z, x, z + c, x + c, z + c, x + c, z]];
    }
    if (!parts) { s.tri(o, o + w, o + 1); s.tri(o + 1, o + w, o + w + 1); continue; }
    // Beside water only what is dry, with the same pattern as the square would have had.
    const from = s.count, paved = s.uv.a[o * 2];
    for (const p of parts) g.drape(s, p, rgb, LAND, 0);
    for (let v = from; v < s.count; v++) { s.uv.a[v * 2] = paved; s.uv.a[v * 2 + 1] = 0; }
  }
  return s;
}

/** A colour from a photo as the roof has it in the shade: what a photo from the air shows lies in full sun and in haze. */
const lit = (c: number) => { const v = [c >> 16, (c >> 8) & 255, c & 255], m = (v[0] + v[1] + v[2]) / 3; return v.reduce((a, q) => a * 256 + Math.round(Math.min(168, Math.max(30, (m + (q - m) * 1.05) * 0.7 + 4))), 0); };

/** Finds houses with shops in them, and houses that a street runs through (you can ride through those). */
function markHouses(houses: House[], lines: Line[], pois: Poi[], size: number) {
  const C = 64, cells = new Map<number, House[]>(), id = (x: number, z: number) => Math.floor(x / C) * 4096 + Math.floor(z / C);
  const box = new Map<House, number[]>();
  for (const b of houses) {
    const r = b.rings[0], q = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < r.length; i += 2) { q[0] = Math.min(q[0], r[i]); q[1] = Math.min(q[1], r[i + 1]); q[2] = Math.max(q[2], r[i]); q[3] = Math.max(q[3], r[i + 1]); }
    box.set(b, q);
    for (let x = Math.floor(q[0] / C); x <= Math.floor(q[2] / C); x++) for (let z = Math.floor(q[1] / C); z <= Math.floor(q[3] / C); z++) {
      const key = x * 4096 + z, c = cells.get(key);
      if (c) c.push(b); else cells.set(key, [b]);
    }
  }
  const at = (x: number, z: number, pad: number) => (cells.get(id(x, z)) ?? []).filter((b) => { const q = box.get(b)!; return x > q[0] - pad && z > q[1] - pad && x < q[2] + pad && z < q[3] + pad; });
  // On the map a shop often lies a little beside its house. Every house around it gets windows, the signs come later.
  for (const p of pois) if (p.shop) for (const b of at(p.x, p.z, 1)) if ((b.style < SHED ? b.style > HOME : b.style >= PIERS) && !b.min && !b.grand && !b.school && !b.storage && !b.cover && b.use !== 'stand' && b.use !== 'parking' && (b.use !== 'small' || b.h > 6)) b.shop = true;
  // An address can be just outside its outline. Keep it in that building even if the next one has more room.
  for (const p of pois) if (p.shop || p.kind === 'Stage') {
    let best: House | undefined, far = 4;
    for (const b of at(p.x, p.z, far)) {
      if (b.min || b.cover) continue;
      const r = b.rings[0];
      if (inRing(r, p.x, p.z) && !b.rings.some((hole, i) => i && inRing(hole, p.x, p.z))) { best = b; break; }
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const d = gap(p.x, p.z, r[j], r[j + 1], r[i], r[i + 1]);
        if (d < far) { best = b; far = d; }
      }
    }
    if (!best || best.grand || best.school || best.storage || best.use === 'stand' || best.use === 'parking' || (best.use === 'small' && best.h <= 6)) continue;
    best.shop = true; p.house = best; (best.shops ??= []).push({ x: p.x, z: p.z });
  }
  for (const l of lines) if (l.rank > 1 && l.rank !== RAIL) for (let s = 0; s < l.len; s += 3) {
    const q = spot(l, s);
    if (q.x < 0 || q.z < 0 || q.x > size || q.z > size) continue;
    for (const b of at(q.x, q.z, 0)) if (!b.ghost && inRing(b.rings[0], q.x, q.z)) b.ghost = true;
  }
  // The map does not know every shop. Where it knows some along a street there are more of them, but none in a quiet street around the corner.
  const known = new Map<number, number>(), E = 24, many = new Map<House, number>(), all = pois.filter((p) => p.shop), few = all.length < 60;
  const beside = new Map<number, [Line, number, number, number][]>(), open = lines.filter((l) => l.rank < 7 && (l.rank > 1 || forFeet(l)));
  for (const l of open) for (let s = 0; s <= l.len; s += 6) { const q = spot(l, s), key = Math.floor(q.x / E) * 4096 + Math.floor(q.z / E), c = beside.get(key); if (c) c.push([l, s, q.x, q.z]); else beside.set(key, [[l, s, q.x, q.z]]); }
  const no = new Map(open.map((l, i) => [l, i * 4096])), part = (l: Line, s: number) => no.get(l)! + Math.floor(s / 30);
  for (const p of all) {
    let best = 34, on = -1;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [l, s, x, z] of beside.get((Math.floor(p.x / E) + i) * 4096 + Math.floor(p.z / E) + j) ?? []) { const d = Math.hypot(x - p.x, z - p.z) - l.half; if (d < best) { best = d; on = part(l, s); } }
    if (on >= 0) known.set(on, (known.get(on) ?? 0) + 1);
  }
  for (const l of open) for (let s = 3; s < l.len; s += 6) {
    const k = part(l, s), n = few ? (l.rank > 3 ? 3 : l.rank === 3 || !l.rank ? 2 : 0.5) : [-1, 0, 1].reduce((a, i) => a + (known.get(k + i) ?? 0), 0);
    if (n) for (const side of [-1, 1]) for (const e of [1.5, 5]) { const q = spot(l, s, side * (l.half + l.walk + e)); for (const b of at(q.x, q.z, 0)) if (n > (many.get(b) ?? 0)) many.set(b, n); }
  }
  for (const b of houses) if (b.style && !b.grand && !b.cover && (b.use === 'shop' || (b.use !== 'works' && b.use !== 'parking' && b.use !== 'stand' && b.use !== 'public' && b.use !== 'house' && b.seed * 7.7 % 1 < (b.h > 11 ? 0.42 : 0.25) * smooth(0.6, 4.5, many.get(b) ?? 0)))) b.shop = true;
  // Keep public buildings clear. A named landmark may also be a block of shops.
  for (const p of pois) if (!p.shop && p.kind !== 'Stage') for (const b of at(p.x, p.z, 0)) if ((!b.shops || b.use === 'public') && inRing(b.rings[0], p.x, p.z)) b.shop = false;
  // An address that is in no house hangs its sign on the nearest one with shop windows.
  for (const p of pois) if ((p.shop || p.kind === 'Stage') && !p.house?.shop) {
    let best: House | undefined, far = 26;
    for (const key of new Set([-far, far].flatMap((i) => [-far, far].map((j) => id(p.x + i, p.z + j))))) for (const b of cells.get(key) ?? []) if (b.shop && !b.min && !b.grand) {
      const r = b.rings[0];
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const d = gap(p.x, p.z, r[j], r[j + 1], r[i], r[i + 1]); if (d < far) { best = b; far = d; } }
    }
    if (best) { p.house = best; p.beside = true; (best.shops ??= []).push({ x: p.x, z: p.z }); }
  }
  return at;
}

/** On the map a small shop looks like a small house. This finds those that are no homes: with a shop or a surgery in them, or between other shops with asphalt all around where a home would have a lawn. */
export function tradesIn(houses: House[], pois: { x: number; z: number; shop: boolean }[], locals: { x: number; z: number; shop: boolean; kind: string }[], paved: ((x: number, z: number) => boolean) | null, mask: Mask, region: Region): House[] {
  const out: House[] = [], shops = pois.filter((p) => p.shop), others = locals.filter((l) => !l.shop && !l.kind);
  for (const b of houses) {
    if (b.style !== HOME || b.book || b.grand || b.cover || b.min > 0 || b.use === 'house' || b.use === 'small' || b.area < 70) continue;
    const r = b.rings[0], x = (r[0] + r[(r.length >> 2) * 2]) / 2, z = (r[1] + r[(r.length >> 2) * 2 + 1]) / 2, full = b.shop || others.some((l) => Math.abs(l.x - x) < 60 && Math.abs(l.z - z) < 60 && inRing(r, l.x, l.z));
    if (!full && !paved) continue;
    let busy = 0; for (const p of shops) if (Math.hypot(p.x - x, p.z - z) < 75) busy++;
    let bare = 0, all = 0;
    if (!full && busy > 1) { const turn = Math.sign(areaOf(r)); for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], l = Math.hypot(dx, dz);
      if (l > 2.5) for (const d of [2.5, 5, 8]) { const u = r[j] + dx / 2 + (dz / l) * d * turn, v = r[j + 1] + dz / 2 - (dx / l) * d * turn; if (mask.at(u, v) & (HOUSE | ROAD)) continue; all++; if (paved!(u, v)) bare++; }
    } }
    // A large old house with one shop in it, away from the others, still looks like a house.
    if (full ? busy > 3 || b.h < 6.2 || b.area > 260 : all > 5 && bare > all * 0.72) { trade(b, region, full ? b.shop : (b.seed * 3.3) % 1 < 0.5); out.push(b); } else if (full) b.use = 'office';
  }
  return out;
}

interface Poi { house?: House; /** It is in no house, this is only the nearest one with shop windows. */ beside?: boolean; unit?: { wall: Wall; index: number }; x: number; z: number; name: string; kind: string; shop: boolean; wares: number }
/** All four vertices of the unit carry the same trade. The first sign wins. */
export function furnishShop(u: Unit, wall: Surf, wares: number) {
  if (!wares || u.wares) return;
  setTrade(u, wall, wares);
}
function setTrade(u: Unit, wall: Surf, wares: number) {
  const a = wall.info!.a, change = wares - (u.wares ?? 0);
  for (let k = 0; k < 4; k++) a[u.at + k * 4 + 2] += change;
  u.wares = wares;
}
/** Two brackets sometimes point at the same door. Keep the signs and outdoor
 * seating in place and use the spare window on the corresponding side. */
function fillWindows(signed: Set<Poi>, windows: Map<Unit, number>, wall: Surf) {
  const tenants = new Map<Unit, Poi>();
  for (const p of signed) if (p.unit && p.wares) {
    const { wall: w, index } = p.unit, u = w.units![index]!, other = tenants.get(u);
    if (!other) { tenants.set(u, p); continue; }
    if (other.wares === p.wares) continue;
    const after = (p.z - other.z) * w.nx > (p.x - other.x) * w.nz;
    for (const step of [-1, 1]) {
      const next = w.units![index + step];
      if (!next || next.used || next.wares || windows.has(next)) continue;
      const move = after === (step > 0) ? p : other;
      setTrade(next, wall, move.wares);
      setTrade(u, wall, move === p ? other.wares : p.wares);
      break;
    }
  }
  // A shop with its own door takes precedence over lettering above it.
  for (const [u, trade] of windows) furnishShop(u, wall, trade);
}
/** The canopy covers the door but stays inside the band of this shop, even on a steep street. */
function marquee(w: Wall, u: Unit, width: number, height: number, bottom: number, g: Ground) {
  if (u.cloth || width < 5 || height < 0.45 || bottom + height > u.clear) return null;
  const room = (u.wide - width - 0.3) / 2, t = Math.max(u.mid - room, Math.min(u.mid + room, u.door));
  if (Math.abs(t - u.door) + 0.65 > width / 2 || !clearsWalk(w, t, width + 0.3, 2.42, bottom, g, 2.5)) return null;
  return { x: w.ax - w.nz * t, z: w.az + w.nx * t, tx: -w.nz, tz: w.nx, nx: w.nx, nz: w.nz };
}
/** Real shops, on the nearest wall that faces a street. */
function hangSigns(pois: Poi[], walls: Wall[], wall: Surf, g: Ground, lines: Line[], x0: number, z0: number, trim: Trim, region: Region, mask: Mask, bustle: Bustle, under: (x: number, z: number) => boolean, signed?: Set<Poi>): { shops: Shop[]; hangs: Hang[]; doors: Door[] } {
  const out: Omit<Shop, 'seed'>[] = [], doors: Door[] = [], inside = new Map<Wall, Poi[]>();
  // A side wall on an alley or a car park is often nearer than the front, but signs hang where the street is.
  const E = 8, busy = new Set<number>(), fronts = new Map<Wall, boolean>();
  for (const l of lines) if (l.rank < RAIL && (l.rank > 1 || forFeet(l))) for (let s = 0; s < l.len; s += 4) { const q = spot(l, s); busy.add(Math.floor(q.x / E) * 4096 + Math.floor(q.z / E)); }
  const front = (w: Wall): boolean => {
    let f = fronts.get(w);
    if (f === undefined) { f = false; for (let d = 3; d < 30 && !f; d += 3) f = busy.has(Math.floor(((w.ax + w.bx) / 2 + w.nx * d) / E) * 4096 + Math.floor(((w.az + w.bz) / 2 + w.nz * d) / E)); fronts.set(w, f); }
    return f;
  };
  // A library, a museum or a practice has no shop window. Its name stands on the wall, between two rows of windows.
  const written = new Map<Wall, number[]>();
  const write = (p: Poi) => {
    const w0 = Math.min(5.5, 1.1 + p.name.length * 0.27), pad = w0 / 2 + 0.2;
    let best: Wall | undefined, at = 0, y = 0, far = p.shop ? 26 : 45;
    for (const w of walls) {
      if (!w.street || w.h < 2.6 || w.len < 2 * pad || w.units?.some(Boolean) || Math.min(w.ax, w.bx) > p.x + far || Math.max(w.ax, w.bx) < p.x - far || Math.min(w.az, w.bz) > p.z + far || Math.max(w.az, w.bz) < p.z - far) continue;
      const t = Math.min(w.len - pad, Math.max(pad, (p.z - w.az) * w.nx - (p.x - w.ax) * w.nz)), x = w.ax - w.nz * t, z = w.az + w.nx * t;
      const d = Math.hypot(x - p.x, z - p.z) + (front(w) ? 0 : 12);
      if (d >= far || written.get(w)?.some((u) => Math.abs(u - t) < pad + 3) || mask.at(x + w.nx * 1.4, z + w.nz * 1.4) & HOUSE) continue;
      const row = w.fh > 5 ? w.y + 3.35 : w.ref + Math.max(1, Math.ceil((w.y + 2.75 - w.ref) / w.fh)) * w.fh, high = Math.min(row, w.y + w.h - 0.35);
      if (high < w.y + 2.1) continue;
      far = d; best = w; at = t; y = high;
    }
    if (!best) return;
    const l = written.get(best);
    if (l) l.push(at); else written.set(best, [at]);
    out.push({ x: best.ax - best.nz * at + best.nx * 0.12 + x0, y, z: best.az + best.nx * at + best.nz * 0.12 + z0, nx: best.nx, nz: best.nz, w: w0, h: Math.min(0.5, best.fh * 0.16), name: p.name, kind: p.kind });
  };
  // Give the signs from the book first choice of a shop, then the theatres.
  const order = (p: Poi) => signed?.has(p) ? 2 : p.kind === 'Stage' ? 1 : 0;
  for (const p of [...pois].sort((a, b) => order(b) - order(a))) {
    const stage = p.kind === 'Stage';
    let best = p.unit?.wall, unit = p.unit?.index ?? 0, far = stage ? 45 : 26;
    if (signed?.has(p) && !best) continue;
    if (!best) for (const w of p.house?.fronts ?? []) {
      if (!w.units) continue;
      const t = (p.z - w.az) * w.nx - (p.x - w.ax) * w.nz, near = Math.max(0, Math.min(Math.floor((w.bays - 1) / 3), Math.floor(t * w.bays / w.len / 3)));
      for (let i = Math.max(0, near - 1); i <= near + 1 && i * 3 < w.bays; i++) {
        const u = w.units[i];
        if (!u || u.used) continue;
        const { door, wide } = u, x = w.ax - w.nz * door, z = w.az + w.nx * door;
        const d = Math.hypot(x - p.x, z - p.z) + (front(w) ? 0 : 12);
        if (d >= far || wide < 1.8 || mask.at(x + w.nx, z + w.nz) & (HOUSE | WATER)) continue;
        if (signBand(u).h < 0.25) continue;
        far = d; best = w; unit = i;
      }
    }
    const u = best?.units?.[unit];
    if (!best || !u) {
      if (!signed?.has(p) && (p.beside || !p.house?.fronts?.some((w) => w.units?.some(Boolean)))) write(p);
      continue;
    }
    const { mid, wide, door } = u;
    u.used = true;
    furnishShop(u, wall, p.wares);
    const tables = p.wares === WARES.table || p.wares === WARES.cafe || p.wares === WARES.bar || p.kind === 'lodging';
    if (tables && !stage && u.wares === p.wares && !(mask.at(best.ax - best.nz * door + best.nx, best.az + best.nx * door + best.nz) & (HOUSE | WATER))) doors.push({ w: best, u });
    if (signed?.has(p)) continue;
    if (front(best)) { const l = inside.get(best); if (l) l.push(p); else inside.set(best, [p]); }
    const width = Math.min(wide - 0.4, stage ? 6.4 : Math.min(5.5, 1.1 + p.name.length * 0.27)), band = signBand(u), h = Math.min(0.66, band.h);
    const cloth = u.cloth, bottom = band.y - h / 2;
    const q = stage ? marquee(best, u, width, h, bottom, g) : null;
    const reach = q ? 2.36 : cloth ? 1.18 : 0.12, x = q?.x ?? best.ax - best.nz * mid, z = q?.z ?? best.az + best.nx * mid;
    if (q) {
      const a = width / 2 + 0.15, y = bottom;
      trim.box(q, -a, a, y, y + h, 0, 2.3, 0x9c2a22);
      for (const v of [y, y + h - 0.09]) {
        trim.box(q, -a, a, v, v + 0.09, 0, 2.36, 0xe2b24a);
        for (let t = -a + 0.1; t < a - 0.08; t += 0.4) trim.box(q, t, t + 0.08, v + 0.01, v + 0.08, 2.36, 2.42, 0xfff0c4);
      }
    }
    out.push({ x: x + best.nx * reach + x0, y: cloth ? u.board : band.y, z: z + best.nz * reach + z0, nx: best.nx, nz: best.nz, w: width, h: cloth ? Math.min(0.5, u.h * 0.115) : q ? h - 0.2 : h, name: p.name, kind: p.kind });
  }
  const names = signed?.size ? pois.filter((p) => !signed.has(p)) : pois;
  const shops = out.map(s => ({ ...s, seed: hash(Math.round(s.x * 10), Math.round(s.z * 10)) }));
  return { shops, doors, hangs: [...hangMore(inside, walls, region, mask, bustle, under, front, names, trim, x0, z0), ...screens(walls, inside, region, mask, bustle, under, front, names, x0, z0)] };
}

/** The little map in the corner of the screen. */
class Map2 {
  private c: OffscreenCanvas;
  readonly g: OffscreenCanvasRenderingContext2D;
  constructor(private size: number, /** The least of the roads drawn in yellow. */ private major: number) {
    this.c = new OffscreenCanvas(768, 768);
    this.g = this.c.getContext('2d')!;
    this.g.fillStyle = '#ece8df';
    this.g.fillRect(0, 0, 768, 768);
    this.g.lineCap = this.g.lineJoin = 'round';
  }
  area(rings: number[][], colour: string) {
    const k = 768 / this.size;
    this.g.beginPath();
    for (const r of rings) { for (let i = 0; i < r.length; i += 2) this.g.lineTo(r[i] * k, r[i + 1] * k); this.g.closePath(); this.g.moveTo(0, 0); }
    this.g.fillStyle = colour;
    this.g.fill('evenodd');
  }
  street(r: Road, x0: number, z0: number, pass: number) {
    if ((r.rank < 2 && pass) || (!r.rank && r.half < 2)) return;
    const k = 768 / this.size;
    this.g.beginPath();
    for (let i = 0; i < r.pts.length; i += 3) this.g.lineTo((r.pts[i] - x0) * k, (r.pts[i + 2] - z0) * k);
    this.g.lineWidth = Math.max(r.rank < 2 ? 1 : 2.4, r.half * 2 * k) + (pass ? 0 : 1.4);
    this.g.strokeStyle = pass ? (r.rank >= this.major ? '#f3c37a' : '#ffffff') : '#c9c2b4';
    this.g.stroke();
  }
  done() { return this.c.transferToImageBitmap(); }
}
