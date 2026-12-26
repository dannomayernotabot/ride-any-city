import { describe, expect, it } from 'vitest';
import { latOf, lonOf, TILES } from '../src/shared/geo';
import { WARES } from '../src/shared/locals';
import { emblemsOf, readBook } from '../src/worker/book';
import { regionFor } from '../src/shared/region';
import { BANDS, BRICK, buildHouses, DECKS, GLASS, HOME, houseStreets, MODERN, PLASTER, readHouses, SHED, storageRows } from '../src/worker/buildings';
import { fromOverture, neighbours, type Raw, useOf } from '../src/worker/facts';
import { grandOf } from '../src/worker/grand';
import { directory, find, tileId } from '../src/worker/overture';
import { pitches } from '../src/worker/pitches';
import { attic, inset } from '../src/worker/roofs';
import { Ground, Mask, ROAD, Surf } from '../src/worker/geom';
import { areaOf } from '../src/worker/rings';
import { Trim } from '../src/worker/trim';

const box = (x: number, z: number, w: number, d = w) => [x, z, x + w, z, x + w, z + d, x, z + d];
const raw = (x: number, z: number, w: number, more: Partial<Raw> = {}): Raw => ({ rings: [box(x, z, w)], x0: x, x1: x + w, z0: z, z1: z + w, lo: 0, hi: 0, floors: 0, given: '', hidden: false, use: '', mat: '', shape: '', tile: '', faith: '', ...more });

describe('the file with all buildings', () => {
  it('numbers tiles along the curve that PMTiles uses', () => {
    // From the specification.
    expect([tileId(0, 0, 0), tileId(1, 0, 0), tileId(1, 0, 1), tileId(1, 1, 1), tileId(1, 1, 0), tileId(2, 0, 0)]).toEqual([0, 1, 2, 3, 4, 5]);
    const all = new Set<number>();
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) all.add(tileId(4, x, y));
    expect(all.size).toBe(256);
    expect([Math.min(...all), Math.max(...all)]).toEqual([85, 340]);
  });
  it('reads a list of tiles and finds a tile in it', () => {
    // Two entries: tile 5 (one tile, 300 bytes at 0) and tile 9 (three tiles in a row, 20 bytes right after it).
    const list = directory(new Uint8Array([2, 5, 4, 1, 3, 0xac, 2, 20, 1, 0]));
    expect(list).toEqual([{ id: 5, run: 1, long: 300, at: 0 }, { id: 9, run: 3, long: 20, at: 300 }]);
    expect(find(list, 5)?.long).toBe(300);
    expect(find(list, 11)?.long).toBe(20);
    expect(find(list, 6)).toBeNull();
    expect(find(list, 12)).toBeNull();
    expect(find(list, 1)).toBeNull();
  });
});

describe('what a building is', () => {
  const layer = (list: object[]) => ({ extent: 4096, length: list.length, feature: (i: number) => ({ type: 3, properties: list[i], loadGeometry: () => [[[100, 100], [200, 100], [200, 200], [100, 200], [100, 100]].map(([x, y]) => ({ x, y }))] }) });
  it('needs three parallel rows on hard ground and never converts a house', () => {
    const rows = [20, 35, 50, 65].map(z => raw(10, z, 55, { z1: z + 8, rings: [box(10, z, 55, 8)] }));
    rows[3].use = 'house';
    storageRows(rows, (_, z) => z > 30);
    expect(rows.some(o => o.storage)).toBe(false);
    storageRows(rows, () => true);
    expect(rows.map(o => o.use)).toEqual(['works', 'works', 'works', 'house']);
  });
  it('knows its use from its class, and otherwise from the wider kind', () => {
    expect([useOf('parking', ''), useOf('', 'residential'), useOf('library', 'education'), useOf('', '')]).toEqual(['parking', 'flats', 'public', '']);
  });
  it('hides the outline of a building that has parts, and what lies under ground', () => {
    const out = fromOverture({ layers: { building: layer([{ id: 'a', class: 'office', height: 90 }, { id: 'b', height: 5, is_underground: true }]), building_part: layer([{ building_id: 'a', height: 90, min_height: 20 }, { building_id: 'a', num_floors: 6 }]) } } as never, 4096);
    expect(out.map((o) => [o.hidden, o.use, o.lo, o.hi, o.floors])).toEqual([[true, 'office', 0, 90, 0], [false, 'office', 20, 90, 0], [false, 'office', 0, 0, 6]]);
  });
  it('keeps the hotel front on an unlabelled wing but respects a different class on the wing', () => {
    const front = (part?: string) => {
      const building = layer([{ id: 'a', class: 'hotel', height: 13 }]);
      const building_part = part === undefined ? undefined : layer([{ building_id: 'a', class: part, height: 13 }]);
      const raw = fromOverture({ layers: { building, building_part } } as never, 1800);
      return readHouses(raw, 1800, regionFor(40.46, -106.8, 'us'), 7, () => false, true)[0];
    };
    expect(front('').skin).toBe(front().skin);
    expect(front('').lodge).toBe(true);
    expect(front('office').lodge).toBeFalsy();
  });
  it('faces the addressed street on a corner, then the closest street, never the service lane', () => {
    const front = houseStreets([{ name: 'Oak Street', p: [0, 30, 100, 30] }, { name: 'Elm Street', p: [70, 0, 70, 100] }], [{ rank: 1, p: [0, 62, 100, 62] }]);
    const rings = [box(50, 50, 10)];
    expect(front({ rings, street: 'OAK STREET' })).toMatchObject({ z: -1 });
    expect(front({ rings })).toMatchObject({ x: 1 });
    expect(front({ rings: [box(130, 90, 10)] })).toMatchObject({ x: -1 });
    expect(houseStreets([], [{ rank: 1, p: [0, 62, 100, 62] }])({ rings })).toBeUndefined();
  });
  it('reaches the uphill street from the floor above a daylight basement', () => {
    const region = regionFor(47.63, -122.36, 'us'), g = new Ground(1, 100, new Float32Array(4));
    g.fill = x => Math.max(0, Math.min(3.5, (54 - x) / 4));
    const [house] = readHouses([raw(40, 40, 14, { use: 'house', hi: 6.6, shape: 'flat' })], 100, region, 7, () => false, true);
    const face = houseStreets([{ name: 'Oak', p: [27, 0, 27, 100] }], [{ rank: 1, p: [59, 0, 59, 100] }]);
    const fits: number[] = [];
    buildHouses([house], g, new Mask(100), new Surf(true), new Surf(), region, true, x => x < 31, [], undefined, fits, undefined, x => x < 34, face);
    expect(house.front?.nx).toBe(-1);
    expect(house.front?.path?.d).toBeGreaterThan(0);
    const i = fits.findIndex((v, i) => i % 13 === 10 && v >= 0);
    expect(fits[i - 4]).toBeCloseTo(house.ref + 3.3);
  });
  it('starts the path at a supported step when a full flight would end in midair', () => {
    const region = { ...regionFor(47.63, -122.36, 'us'), porch: 0 }, g = new Ground(1, 100, new Float32Array(4));
    g.fill = x => (x - 40) / 2;
    const [house] = readHouses([raw(40, 40, 9, { use: 'house', hi: 6.6, shape: 'flat' })], 100, region, 7, () => false, true);
    const face = houseStreets([{ name: 'Oak', p: [27, 0, 27, 100] }], []), fits: number[] = [];
    buildHouses([house], g, new Mask(100), new Surf(true), new Surf(), region, true, x => x < 31, [], undefined, fits, (x, z) => g.height(x, z) + .035, x => x < 34, face);
    const f = house.front!, i = fits.findIndex((v, i) => i % 13 === 10 && v >= 0);
    expect(f.path?.d).toBeGreaterThan(0);
    expect(f.out).toBeGreaterThan(0);
    expect(fits[i - 4] - g.height(f.x + f.nx * f.out, f.z + f.nz * f.out)).toBeLessThan(.5);
  });
  it('puts the mapped trade behind a painted sign even when its name suggests something else', () => {
    const size = 1024, g = new Ground(1, size, new Float32Array(4)), mask = new Mask(size);
    const list = [raw(100, 100, 14, { hi: 8, use: 'shop' })], name = 'Market Bistro';
    const at: [number, number] = [latOf(103 / size / TILES), lonOf(107 / size / TILES)];
    const pages = readBook(list, [{ at, name, signs: [{ shape: 'painted', text: 'MARKET', w: 7 }] }], 0, 0, size);
    const houses = readHouses(list, size, regionFor(40.46, -106.8, 'us'), 7, () => false, true);
    mask.fill([box(90, 90, 34, 9)], ROAD);
    buildHouses(houses, g, mask, new Surf(true), new Surf(), regionFor(40.46, -106.8, 'us'), true);
    const shop = { x: 107, z: 103, name, shop: true, wares: WARES.cafe };
    const street = [{ name: '', pts: new Float32Array([60, 94, 160, 94]) }];
    const signs = emblemsOf(pages, street, [shop], g, 0, 0);
    expect([...signs.windows.values()]).toEqual([WARES.cafe, WARES.cafe]);
    // The map can supply a trade even when the point didn't get its own sign.
    const bike = emblemsOf(pages, street, [], g, 0, 0, [{ x: 107, z: 103, name, wares: WARES.bicycle }]);
    expect([...bike.windows.values()]).toEqual([WARES.bicycle, WARES.bicycle]);
    expect(emblemsOf(pages, street, [], g, 0, 0).windows.size).toBe(0);
  });
  it('hangs one board when the shop and its address belong to different tiles', () => {
    const size = 1649, region = regionFor(47.61, -122.34, 'us'), g = new Ground(1, size, new Float32Array(4));
    const at: [number, number] = [latOf((5721 + 504 / size) / TILES), lonOf((2625 - 2 / size) / TILES)];
    const counts = [2624, 2625].map(tx => {
      const x = (2625 - tx) * size - 4, list = [raw(x, 500, 18, { hi: 12, use: 'shop' })];
      const pages = readBook(list, [{ at, signs: [{ shape: 'band', text: 'Books' }] }], tx, 5721, size);
      const houses = readHouses(list, size, region, 7, () => false, true), mask = new Mask(size);
      mask.fill([box(x - 10, 490, 38, 9)], ROAD);
      buildHouses(houses, g, mask, new Surf(true), new Surf(), region, true);
      return emblemsOf(pages, [{ name: '', pts: new Float32Array([x - 50, 494, x + 68, 494]) }], [], g, 0, 0).emblems.length;
    });
    expect(counts).toEqual([0, 1]);
  });
  it('divides a surveyed row at the party wall and keeps an ordinary shared building whole', () => {
    const at = (x: number): [number, number] => [latOf(10 / 1024 / TILES), lonOf(x / 1024 / TILES)];
    for (const row of [undefined, 90]) {
      const list = [raw(0, 0, 20, { group: 'one' })];
      readBook(list, [{ at: at(15), row, name: 'Bakery', wall: 'wood', height: 5 }, { at: at(5), row, name: 'Hotel', wall: 'brick', height: 9 }], 0, 0, 1024);
      expect(list.map(o => o.book?.front?.wall)).toEqual(row ? ['brick', 'wood'] : ['brick']);
      expect(list.reduce((a, o) => a + areaOf(o.rings[0]), 0)).toBeCloseTo(400);
      if (row) {
        expect(list[0].x1).toBeCloseTo(10);
        expect(list[1].x0).toBeCloseTo(10);
        expect(readHouses(list, 1024, regionFor(40, -106, 'us'), 7, () => false, true).map(h => h.h)).toEqual([9, 5]);
      }
    }
  });
  it('shares a front across parts but not across a courtyard or a gap over six metres', () => {
    const outline = raw(0, 0, 60, { hidden: true, rings: [box(0, 0, 60), box(20, 20, 20)] }), left = raw(0, 0, 18), right = raw(42, 0, 18), shed = raw(25, 25, 10), next = raw(100, 0, 10);
    const at = (x: number, z: number): [number, number] => [latOf(z / 1024 / TILES), lonOf(x / 1024 / TILES)];
    readBook([left, right, shed, next, outline], [{ at: at(10, 10), wall: 'brick' }, { at: at(29, 29), wall: 'wood' }, { at: at(94, 5), wall: 'glass' }, { at: at(117, 5), wall: 'metal' }], 0, 0, 1024);
    expect([left, right, shed, next].map((b) => b.book?.front?.wall)).toEqual(['brick', 'brick', 'wood', 'glass']);
  });
  it('makes unknown houses about as high as those around them', () => {
    const tall = [0, 1, 2, 3, 4, 5].map((i) => raw(i * 20, 0, 15, { hi: 36 })), lost = raw(40, 25, 15), far = raw(900, 900, 15);
    const { likely, usual } = neighbours([...tall, lost, far], () => 0);
    expect(likely(lost, 225, 0.5)).toBeGreaterThan(30);
    expect(likely(lost, 225, 0.5)).toBeLessThan(42);
    expect(likely(far, 225, 0.5)).toBe(0);
    expect(usual(lost)).toBe(36);
    // Where only the roofs were measured from space, those tell.
    expect(neighbours([far], () => 18).likely(far, 225, 0.5)).toBeGreaterThan(24);
    // A cottage as high as the trees over it, and a tower that somebody has counted the floors of.
    const low = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => raw(i * 20, 0, 12, { hi: 6 })), under = raw(40, 25, 12, { hi: 35 }), tower = raw(60, 25, 12, { hi: 35, floors: 11 });
    neighbours([...low, under, tower], () => 0);
    expect([under.hi, tower.hi]).toEqual([0, 35]);
  });
  it('draws a car park as one, and no cottages between towers', () => {
    const region = regionFor(42.3314, -83.0458, 'us'), towers = [0, 1, 2, 3, 4, 5].map((i) => raw(300 + i * 60, 300, 40, { hi: 70, use: 'office' }));
    const list = readHouses([...towers, raw(320, 360, 40, { hi: 14, use: 'parking' }), raw(420, 360, 14, { hi: 5 }), raw(1200, 1200, 10, { hi: 6, use: 'house' }), raw(1000, 1000, 70, { hi: 8, use: 'works' })], 1800, region, 7, () => false, true);
    expect(list).toHaveLength(10);
    expect(list[6].style).toBe(DECKS);
    expect(list[7].style).not.toBe(HOME);
    expect(list[8].style).toBe(HOME);
    expect([SHED, 10, 4]).toContain(list[9].style);
  });
  it('puts windows in masonry on prewar towers unless the book records another finish', () => {
    const region = regionFor(42.33, -83.05, 'us');
    const tower = (year?: number, wall?: 'glass', mat = '') => {
      const o = raw(300, 300, 40, { hi: 100, use: 'office', given: '#5a81a0', mat });
      if (year) o.book = { outline: o, built: [], high: 100, signs: [], front: { year, wall } };
      return readHouses([o], 1800, region, 7, () => false, true)[0].style;
    };
    expect([tower(), tower(1945), tower(1920), tower(1920, undefined, 'brick'), tower(1920, 'glass')])
      .toEqual([GLASS, GLASS, PLASTER, BRICK, GLASS]);
  });
  it('keeps older flats, surveyed brick and offices out of the ski lodge pattern', () => {
    const region = regionFor(40.46, -106.8, 'us');
    const lodge = (year?: number, more: Partial<Raw> = {}) => {
      const o = raw(300, 300, 28, { use: 'flats', hi: 13, ...more });
      if (year) o.book = { outline: o, built: [], high: 13, signs: [], front: { year } };
      return !!readHouses([o], 1800, region, 7, () => false, true)[0].lodge;
    };
    expect([lodge(), lodge(1964), lodge(1965), lodge(1980, { mat: 'brick' }), lodge(1990, { use: 'office' }), lodge(1990, { use: 'office', hotel: true })])
      .toEqual([true, false, true, false, false, true]);
  });
  it('puts few new fronts between the old houses of Amsterdam, and more in Rotterdam', () => {
    const block = [...Array(400)].map((_, i) => raw(100 + (i % 20) * 60, 100 + Math.floor(i / 20) * 60, 25, { hi: 17, use: i % 2 ? 'office' : 'flats' }));
    const late = (lat: number, lon: number) => readHouses(block, 1800, regionFor(lat, lon, 'nl'), 7, () => false, true).filter((o) => [GLASS, BANDS, MODERN].includes(o.style)).length / 400;
    expect(late(52.37, 4.89)).toBeLessThan(0.1);
    expect(late(51.92, 4.48)).toBeGreaterThan(0.3);
  });
  it('recognises an unclassified jail but leaves the house across the courtyard alone', () => {
    const town = regionFor(40.49, -106.84, 'us'), wing = raw(100, 100, 40, { hi: 8,
      rings: [[100,100,140,100,140,140,130,140,130,125,120,125,120,140,110,140,110,125,100,125], box(105,105,10)] });
    const houses = readHouses([wing, raw(150, 100, 10, { use: 'house' })], 1800, town, 7, () => false, true,
      [{ x: 110, z: 110, cls: 'school', sub: '' }, { x: 130, z: 110, cls: 'prison', sub: '' }]);
    expect(houses[0]).toMatchObject({ civic: 'public', use: 'public' });
    expect(houses[0].lodge).toBeFalsy();
    expect(houses[1].civic).toBeUndefined();
  });
  it('keeps a connected walk ahead of the drop-off, and both ahead of a parking aisle', () => {
    const region = regionFor(47.61, -122.33, 'us'), size = 4096;
    const paths = [
      { p: [98, 90, 98, 130], rank: 1, service: 'parking_aisle' },
      { p: [90, 135, 130, 135], rank: 1, service: 'driveway' },
      { p: [120, 109, 132, 109], rank: 0 },
    ] as import('../src/worker/ways').Way[];
    const door = (n: number) => {
      const houses = readHouses([raw(100, 100, 20, { civic: 'school' })], size, region, 7, () => false, true, [], undefined, paths.slice(0, n));
      return buildHouses(houses, new Ground(8, size, new Float32Array(81)), new Mask(size), new Surf(true), new Surf(), region, true).entrances[0];
    };
    expect(door(3)[0]).toBe(120);
    expect(door(2)[1]).toBe(120);
    expect(door(1)[0]).toBe(100);
  });
  it('reserves engine lanes all the way to the curb and leaves room for the office', () => {
    const region = regionFor(42.33, -83.05, 'us'), size = 4096;
    const ways = [
      { p: [90, 139, 135, 139], rank: 1, half: 2.3, service: 'parking_aisle' },
      { p: [102.5, 120, 102.5, 138], rank: 0, half: .8 },
    ] as import('../src/worker/ways').Way[];
    const houses = readHouses([raw(100, 100, 20, { civic: 'fire', hi: 3.5 })], size, region, 7, () => false, true, [], undefined, ways);
    const { drives, entrances } = buildHouses(houses, new Ground(8, size, new Float32Array(81)), new Mask(size), new Surf(true), new Surf(), region, true);
    expect(drives).toHaveLength(3);
    expect(entrances.filter(([, z, , end]) => z === 120 && end > 136)).toHaveLength(3);
    expect(entrances).toContainEqual([102.5, 120, 102.5, 123]);
  });
  it('only infers an outdoor field where the centre is open', () => {
    const ring = box(0, 0, 180, 150), field = box(32, 47, 116, 56);
    const arena = { ring, kind: 'stadium', tag: '' }, roof = raw(0, 0, 180, { rings: [ring], hidden: true });
    const games = (buildings: Raw[], plots = [arena]) => pitches(plots, [], true, () => false, buildings);
    expect(games([roof])).toHaveLength(0);
    expect(games([])[0].game).toBe('american_football');
    expect(games([{ ...roof, rings: [ring, field] }])[0].game).toBe('american_football');
    expect(games([roof], [arena, { ring: field, kind: 'pitch', tag: 'american_football' }])[0].ring).toBe(field);
  });
  it('knows the stands of a stadium, and the great museums of older American cities', () => {
    expect([useOf('grandstand', ''), useOf('stadium', 'entertainment')]).toEqual(['stand', 'stand']);
    const detroit = regionFor(42.33, -83.05, 'us'), kind = (region = detroit) => grandOf('museum', 'museum', region)?.kind;
    expect(kind()).toBe('civic');
    expect(kind(regionFor(47.61, -122.33, 'us'))).toBeUndefined();
    expect(kind(regionFor(48.86, 2.34, 'fr'))).toBe('civic');
    expect(readHouses([raw(300, 300, 90, { hi: 25, use: 'stand' })], 1800, detroit, 7, () => false, true)[0].style).toBe(BANDS);
    // A market hall counts as a shed on the map.
    expect(readHouses([raw(300, 300, 70, { hi: 10, use: 'small' }), raw(600, 300, 5, { use: 'small' })], 1800, detroit, 7, () => false, true).map((o) => o.style === HOME)).toEqual([false, true]);
  });
  it('gives cities their own character', () => {
    expect(regionFor(48.86, 2.34, 'fr').attic).toBeGreaterThan(0.8);
    expect(regionFor(42.33, -83.05, 'us').piers).toBeGreaterThan(regionFor(47.61, -122.33, 'us').piers);
    expect(regionFor(33.45, -112.05, 'us').homes[0]).toBeLessThan(0.2);
  });
});

describe('steep roofs', () => {
  it('moves the sides of a house inward, whichever way round it was drawn', () => {
    const r = box(0, 0, 12, 10), back = [r[6], r[7], r[4], r[5], r[2], r[3], r[0], r[1]];
    for (const q of [r, back]) expect(Math.abs(areaOf(inset(q, false, () => 1)!.ring))).toBeCloseTo(80, 5);
    // A courtyard grows instead.
    expect(Math.abs(areaOf(inset(r, true, () => 1)!.ring))).toBeCloseTo(168, 5);
    expect(inset(box(0, 0, 12, 1.5), false, () => 1)).toBeNull();
  });
  it('leaves the walls between two houses upright', () => {
    const party: number[] = [], roof = new Surf(), top = attic([box(0, 0, 12, 10)], 15, 3, 0x777777, 0xffffff, 3, roof, new Trim(roof, []), (_x, _z, nx) => Math.abs(nx) < 0.5, () => true, (...p) => party.push(p[4]));
    expect(party.map(Math.abs)).toEqual([1, 1]);
    const xs = top![0].filter((_, i) => i % 2 === 0);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([0, 12]);
    expect(roof.count).toBeGreaterThan(20);
  });
});
