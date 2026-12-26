import { describe, expect, it } from 'vitest';
import { blend, type Sight } from '../src/guide';
import { readHash, stopsOf, writeHash } from '../src/places';
import { bestLocals, destination, heartOf, livelier, type Local, localOf, WARES } from '../src/shared/locals';
import { regionFor } from '../src/shared/region';
import { furnishShop } from '../src/worker/build';
import { buildHouses, clearsWalk, shopAt, type House, type Wall } from '../src/worker/buildings';
import { Photo } from '../src/worker/aerial';
import { BLOCK, Ground, HOUSE, Mask, ROAD, Surf } from '../src/worker/geom';
import { wings } from '../src/worker/roofs';
import { noWalk } from '../src/worker/local';
import { lineOf, onlyGrass } from '../src/worker/streets';
import type { Way } from '../src/worker/ways';
import { clearWalls, COLOURS, joinCurbs, paintIndex, parkedSeed } from '../src/shared/cars';
import { mixParking } from '../src/worker/lots';
import { KINDS, kindOf, paintOf } from '../src/scene/cars';

const shop = (x: number, z: number): Local => ({ name: `Shop ${x} ${z}`, x, z, kind: '', shop: true });
const place = (name: string, kind: Local['kind'], x: number, z: number): Local => ({ name, x, z, kind, shop: false });

describe('the heart of a town', () => {
  const main = Array.from({ length: 14 }, (_, i) => shop(-300 + i * 22, 20 + (i % 2) * 18)), park = place('Kellogg Park', 'Park', -180, 90);
  it('lies where the shops are, not where the name stands on the map', () => {
    const h = heartOf([...main, park, shop(700, -600), shop(100, 500)], 0, 0)!;
    expect(h.x).toBeGreaterThan(-260); expect(h.x).toBeLessThan(-60);
    expect(Math.abs(h.z - 28)).toBeLessThan(25);
  });
  it('prefers the old main street with its park to a mall farther out', () => {
    const mall = Array.from({ length: 60 }, (_, i) => shop(950 + (i % 10) * 12, 500 + Math.floor(i / 10) * 12));
    expect(heartOf([...main, park, place('Penn Theatre', 'Stage', -120, 40), ...mall], 0, 0)!.x).toBeLessThan(0);
  });
  it('looks farther out when the shops are at one end, and finds none in the woods', () => {
    expect(heartOf(main.map((s) => ({ ...s, z: s.z - 1900 })), 0, 0)!.z).toBeLessThan(-1800);
    expect(heartOf([shop(10, 10), shop(900, 0)], 0, 0)).toBeNull();
  });
  it('faces the way where more is going on', () => {
    const east = Math.PI / 2, yaw = livelier([shop(40, 0), shop(80, 3), shop(120, 0), shop(-60, 0)], 0, 0, -east);
    expect(Math.sin(yaw)).toBeCloseTo(1);
  });
});

describe('places of a small town', () => {
  it('knows what is worth a line, and that a bookshop is no library', () => {
    expect(localOf('library', 'books')).toEqual({ kind: '', shop: true });
    expect(localOf('library', 'library')).toEqual({ kind: 'Library', shop: false });
    expect(localOf('cinema', 'cinema')?.kind).toBe('Stage');
    expect(localOf('grocery', 'marketplace')?.kind).toBe('Market');
    expect(localOf('place_of_worship', 'christian')?.kind).toBe('Church');
    expect(localOf('parking', 'parking')).toBeNull();
    expect(localOf('bicycle_rental', 'bicycle_rental')).toBeNull();
    expect(localOf('bicycle_rental', 'bicycle_rental', true)?.shop).toBe(true);
    expect(localOf('shop', 'bicycle_rental')?.shop).toBe(true);
    expect(localOf('office', 'lawyer')).toBeNull();
  });
  it('lists no more than two of a kind, the near ones first', () => {
    const list = bestLocals([place('Far Park', 'Park', 900, 0), place('A', 'Park', 50, 0), place('B', 'Park', 200, 0), place('Penn Theatre', 'Stage', 80, 0), shop(1, 1), place('First', 'Church', 60, 0), place('Second', 'Church', 70, 0)], 0, 0);
    expect(list.map((l) => l.name)).toEqual(['A', 'Penn Theatre', 'B', 'First']);
  });
  it('keeps the church icon without making every parish a sight', () => {
    const parish = { ...place('Parish', 'Church', 20, 0), rank: 1 }, basilica = place('Basílica Mayor', 'Church', 500, 0);
    const station = { name: 'Central', x: 100, z: 0, ...localOf('railway', 'station')! };
    expect(destination(parish)).toBe(false);
    expect(destination({ ...parish, grand: true })).toBe(true);
    expect(bestLocals([parish, station, basilica], 0, 0)).toEqual([station, basilica]);
  });
  const at = { lat: 42.371, lon: -83.468 }, sight = (name: string, km: number, kind: Sight['kind'] = 'Landmark'): Sight => ({ name, kind, lat: at.lat + km / 111.2, lon: at.lon });
  it('comes before what Wikipedia knows miles away, but not before a big city with many sights', () => {
    const own = [sight('Main Street', 0.1, 'Street'), sight('Kellogg Park', 0.2, 'Park')], arena = sight('USA Hockey Arena', 3.9, 'Stadium');
    expect(blend([arena], own, at).map((s) => s.name)).toEqual(['Main Street', 'Kellogg Park', 'USA Hockey Arena']);
    const many = Array.from({ length: 9 }, (_, i) => sight(`Sight ${i}`, 0.2 * i));
    expect(blend(many, own, at)).toEqual(many);
    expect(blend([sight('The Kellogg Park', 0.2, 'Park')], own, at)).toHaveLength(2);
  });
  it('keeps the list of Seattle for Seattle', () => {
    expect(stopsOf({ name: 'Mercer Island', lat: 47.5707, lon: -122.2221, cc: 'us', town: true })).toEqual([]);
    expect(stopsOf({ name: 'Seattle', lat: 47.6, lon: -122.33, cc: 'us', town: true }).length).toBeGreaterThan(5);
    expect(stopsOf({ name: 'Somewhere', lat: 47.62, lon: -122.35, cc: 'us', look: 10 }).length).toBeGreaterThan(5);
  });
  it('writes a town into the address and reads it again', () => {
    const p = { name: 'Plymouth', lat: 42.3712, lon: -83.4675, cc: 'us', town: true };
    expect(writeHash(p)).toBe('#42.37120,-83.46750,town,us,Plymouth');
    expect(readHash(writeHash(p))).toEqual({ ...p, look: undefined });
  });
});

describe('the photo from above', () => {
  const n = 96, a = new Uint8ClampedArray(n * n * 4);
  // Left: a wood, dark and rough. Middle: a lawn, bright and even. Right: a grey roof.
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4, v = ((x * 7 + y * 13) % 5) * 9, c = x < 32 ? [38 + v, 62 + v, 36 + v] : x < 64 ? [118, 146, 92] : [140, 138, 136]; a.set([...c, 255], o); }
  const p = new Photo(a, n, 96);
  it('tells a wood from a lawn and from a roof', () => {
    expect(p.wooded(15, 48, 5)).toBeGreaterThan(0.9);
    expect(p.wooded(48, 48, 5)).toBeLessThan(0.05);
    expect(p.wooded(80, 48, 5)).toBe(0);
    expect(p.shade(15, 48)).toBeLessThan(p.shade(48, 48));
  });
  it('sees the colour of a roof, but not through trees', () => {
    expect(p.colour([70, 20, 90, 20, 90, 60, 70, 60], () => true)).toBe(0x8c8a88);
    expect(p.colour([5, 20, 25, 20, 25, 60, 5, 60], () => true)).toBeNull();
  });
});

describe('houses with corners', () => {
  it('keeps the front door and garage in their bays across a buried strip', () => {
    const wall = new Surf(true), mask = new Mask(50), g = new Ground(2, 50, new Float32Array([0, 2, 0, 0, 2, 0, 0, 2, 0]));
    mask.fill([[0, 0, 50, 0, 50, 4, 0, 4]], ROAD);
    const b = { rings: [[6, 10, 43, 10, 43, 20, 6, 20]], h: 6, min: 0, style: 0, skin: 0, area: 370, seed: .02, shape: 'flat' } as House;
    buildHouses([b], g, mask, wall, new Surf(), regionFor(47.6, -122.33, 'us'), true, (_, z) => z < 4);
    const strips = [];
    for (let i = 0; i < wall.count; i += 4) if (wall.nor.a[i * 4 + 2] === -127) {
      strips.push([wall.uv.a[i * 2 + 2], wall.uv.a[i * 2], wall.info!.a[i * 4 + 3]]);
    }
    // Two floors, door in bay zero, garage in bays ten and eleven. The hill hides one row.
    const open = -(2 + 256 + 4096 * (3 << 10));
    expect(strips).toEqual([[0, 2, open], [2, 10, 2 + 256 * 65535], [10, 12, open]]);
  });
  const box = (l: number, w: number, x = 0, z = 0) => ({ x, z, ux: 1, uz: 0, l, w, fill: 1 });
  it('puts one roof on a plain house', () => {
    const w = wings([-6, -4, 6, -4, 6, 4, -6, 4], 96, box(6, 4));
    expect(w).toHaveLength(1);
    expect([w[0].l, w[0].w]).toEqual([6, 4]);
  });
  it('keeps a square roof parallel to the street despite rounding in either direction', () => {
    for (const x of [8 - 1e-11, 8 + 1e-11]) {
      const r = [-8, -8, x, -8, x, 8, -8, 8];
      expect(wings(r, 256, box(8, 8), { x: 0, z: 1 })[0].ux).toBe(1);
      expect(wings(r, 256, box(8, 8), { x: 1, z: 0 })[0].uz).toBe(1);
    }
  });
  it('gives a wing a gable to the front that runs into the main roof', () => {
    // A house of 14 by 8 metres with a garage of 6 by 5 in front of its left end.
    const w = wings([-7, -6.5, 7, -6.5, 7, 1.5, -1, 1.5, -1, 6.5, -7, 6.5], 142, box(7, 6.5));
    expect(w).toHaveLength(2);
    expect([w[0].l, w[0].w]).toEqual([7, 4]);
    expect(Math.abs(w[1].uz)).toBe(1); // its ridge stands across the main one
    expect(w[1].w).toBeCloseTo(3);
    expect(w[1].into).not.toBe(0);
    expect(w[1].z - w[1].l).toBeLessThan(1.5); // it reaches into the house
    expect(w[1].z + w[1].l).toBeCloseTo(6.5); // and ends at the front wall
  });
  it('leaves round houses alone', () => {
    const r = Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * 6.283) * 8, Math.sin((i / 24) * 6.283) * 8]).flat();
    expect(wings(r, 199, box(8, 8)).length).toBeLessThan(2);
  });
});

describe('shop windows', () => {
  it('keeps the door and wares on their own strip, including the short last shop', () => {
    const wall = new Surf(true), mask = new Mask(100), g = new Ground(1, 100, new Float32Array([0, 10, 0, 10]));
    mask.fill([[0, 0, 100, 0, 100, 4, 0, 4]], ROAD);
    const b = { rings: [[5, 5, 66, 5, 66, 20, 5, 20]], h: 14, min: 0, style: 1, skin: 1, shop: true, seed: 0.37, shape: 'flat' } as House;
    const { walls } = buildHouses([b], g, mask, wall, new Surf(), regionFor(47.6, -122.33, 'us'), true);
    const w = walls.find((w) => w.len === 61)!;
    expect(w.units).toHaveLength(9);
    const last = shopAt(w, 60)!;
    expect(last.wide).toBeCloseTo(2 * w.len / w.bays);
    expect(last.floor).toBeGreaterThan(w.units![0]!.floor + 4);
    furnishShop(last, wall, WARES.table);
    furnishShop(last, wall, 4);
    const a = wall.info!.a;
    for (let i = last.at; i < last.at + 16; i += 4) {
      expect(a[i + 2]).toBeCloseTo(1.37 + WARES.table);
      expect(a[i + 3] % 256).toBe(2);
      expect(Math.floor(a[i + 3] / 256)).toBe(1 + Math.floor(last.door / a[i]));
    }
    expect(a[w.units![0]!.at + 2]).toBeCloseTo(1.37);
  });
  it('checks the uphill corner of a canopy', () => {
    const w = { ax: 10, az: 0, nx: 0, nz: 1 } as Wall;
    const g = new Ground(1, 10, new Float32Array([0, -1, 2, 1]));
    expect(clearsWalk(w, 8, 4, 2.4, 2.7, g)).toBe(false);
    expect(clearsWalk(w, 8, 4, 2.4, 3, g)).toBe(true);
  });
});

describe('sidewalks in the suburbs', () => {
  it('stay away from a street that is known to have none, however the map cuts it', () => {
    // Two pieces of the street, the street across it, the next one beside it, and the one it goes over into.
    const all = [[0, 101, 90, 98], [90, 98, 210, 100], [100, 60, 100, 140], [0, 120, 200, 120], [205, 100, 390, 100]].map((p) => lineOf(way(p, 2), 1));
    for (const l of all) l.walk = 2;
    noWalk(all, [[0, 100, 200, 100]]);
    expect(all.map((l) => l.walk)).toEqual([0, 0, 2, 2, 2]);
  });
  const way = (p: number[], rank: number): Way => ({ p, rank, half: rank ? 4 : 1.2, oneway: 0, bridge: false, dirt: false, tram: false, steps: false });
  const mask = new Mask(400);
  mask.fill([[100, 80, 112, 80, 112, 90, 100, 90]], HOUSE);
  it('stay where the map shows one, and go where it shows none', () => {
    const lines = [way([10, 100, 390, 100], 2), way([10, 300, 390, 300], 2), way([10, 307, 390, 307], 0), way([10, 200, 390, 200], 3)].map((w) => lineOf(w, 1));
    for (const l of lines) l.walk = 2;
    onlyGrass(lines, mask);
    expect(lines[0].walk).toBe(0);
    // The path runs 7 metres from the middle of the street and 3 from its kerb: a strip of lawn, and behind it the sidewalk.
    expect(lines[1].walk).toBeCloseTo(3.8, 5);
    expect(lines[1].verge).toBeCloseTo(2.2, 5);
    // No path on the map and no house near it: the larger road has none either.
    expect([lines[3].walk, lines[3].verge]).toEqual([0, 0]);
  });
  it('have no lawn at the kerb between shops', () => {
    const lines = [way([10, 100, 390, 100], 3), way([10, 107, 390, 107], 0)].map((w) => lineOf(w, 1)), town = new Mask(400);
    town.fill([[0, 108, 400, 108, 400, 130, 0, 130]], HOUSE | BLOCK);
    lines[0].walk = 4;
    onlyGrass(lines, town);
    expect([lines[0].walk, lines[0].verge]).toEqual([4, 0]);
    const wide = lineOf({ ...way([10, 100, 390, 100], 4), half: 9 }, 1), path = lineOf(way([10, 112, 390, 112], 0), 1), avenue = new Mask(400);
    avenue.fill([[0, 119, 400, 119, 400, 135, 0, 135]], HOUSE | BLOCK);
    wide.walk = 4;
    onlyGrass([wide, path], avenue);
    expect([wide.walk, wide.verge]).toEqual([4, 0]);
  });
});

describe('cars', () => {
  it('keeps each chosen body and paint through the tile transfer', () => {
    for (let k = 0; k < 5; k++) for (const i of COLOURS.keys()) for (const r of [0, 1]) {
      const seed = Math.fround(parkedSeed(k, i, r));
      expect([kindOf('us', seed, true), paintIndex(seed)]).toEqual([k, i]);
    }
  });
  it('shares the available cars between curbs across a grid boundary', () => {
    const row = [0, 1, 2, 3, 4, 5].flatMap(i => [38 + i % 2 * 6, 0, 30 + i * 4, 0, 0, .4, 0]);
    mixParking(row);
    const bodies = row.filter((_, i) => i % 7 === 5).map(s => KINDS[kindOf('us', s, true)].body);
    expect(bodies.length).toBe(4);
    expect(new Set(bodies).size).toBe(4);
  });
  it('keeps curb models distinct across tiles and their collision lines with them', () => {
    const tile = (tx: number, kinds: number[]) => ({
      tx, ty: 0, x: 100 * tx, z: 0, size: 100, kerb: kinds.length * 7, fixed: 4,
      cars: new Float32Array(kinds.flatMap((k, i) => [tx ? 104 : 96, 0, 40 + i * 7, 0, 0, parkedSeed(k, 5, .3), 0])),
      solid: new Float32Array(4 + 12 * kinds.length),
    });
    const left = tile(0, [4]), right = tile(1, [4]);
    joinCurbs(right, (x, y) => x === 0 && y === 0 ? left : undefined);
    const k = kindOf('us', right.cars[5], true);
    expect(k).not.toBe(4);
    expect(right.solid[9] - right.solid[11]).toBeCloseTo(KINDS[k].long);
    const full = tile(0, [0, 1, 3, 4]), next = tile(1, [4, 3]);
    next.kerb = 7; // The second car is in a marked bay.
    next.solid[16] = 104;
    joinCurbs(next, (x, y) => x === 0 && y === 0 ? full : undefined);
    expect([next.kerb, next.cars.length, next.cars[2], next.solid.length, next.solid[4]]).toEqual([0, 7, 47, 16, 104]);
  });
  it('fits the final vehicle to the wall and keeps collision lines with surviving bays', () => {
    const cars = new Float32Array([3, 2, 3].flatMap((k, i) => [0, 0, i * 3, Math.PI / 2, 0, parkedSeed(k, 0, .5), 0]));
    const solid = new Float32Array(40);
    solid.set([2.58, -2, 2.58, 8]);
    solid[16] = 42;
    const d = { cars, solid, fixed: 4, kerb: 7 };
    clearWalls(d, 'us', { get: () => [0] });
    expect([d.kerb, d.cars.length, d.cars[2], d.solid.length, d.solid[4]]).toEqual([0, 7, 3, 16, 42]);
  });
  it('are pickups in America and hardly ever in France', () => {
    const share = (cc: string) => Array.from({ length: 1000 }, (_, i) => kindOf(cc, i / 1000)).filter((k) => KINDS[k].body === 'pickup').length / 1000;
    expect(share('us')).toBeCloseTo(0.17, 1);
    expect(share('fr')).toBeLessThan(0.02);
    expect(share('jp')).toBe(0);
  });
  it('always have a kind and a colour', () => {
    for (let i = 0; i <= 200; i++) { const s = i / 200, k = kindOf('us', s); expect(KINDS[k]).toBeDefined(); expect(paintOf(k, s)).toBeDefined(); }
  });
  it('are no buses or fire engines where they are parked', () => {
    for (const cc of ['us', 'jp', 'fr']) for (let i = 0; i <= 200; i++) expect(['bus', 'fire', 'ambulance', 'truck']).not.toContain(KINDS[kindOf(cc, i / 200, true)].body);
  });
});
