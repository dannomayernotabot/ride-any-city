import { expect, it } from 'vitest';
import { regionFor } from '../src/shared/region';
import { readBook } from '../src/worker/book';
import { BRICK, buildHouses, readHouses } from '../src/worker/buildings';
import { box, type Raw } from '../src/worker/facts';
import { Ground, Mask, Surf } from '../src/worker/geom';
import { readBank, readGround, readHeights, roofKey } from '../src/worker/heights';
import { pads } from '../src/worker/hillside';
import { unpack } from '../src/worker/survey';
// @ts-expect-error a tool without types
import { Pack } from '../tools/seattle/pack.mjs';
// @ts-expect-error a tool without types
import { measure } from '../tools/heights.mjs';

const outline = (w: number, h = 0): Raw => {
  const r = [20, 20, 20 + w, 20, 20 + w, 40, 20, 40];
  return { rings: [r], ...box(r), hi: h, lo: 0, floors: 2, hidden: false, given: '', shape: '', mat: '', tile: '', use: 'office', faith: '' };
};

it('matches a roof from another starting latitude, leaves recorded heights and changed outlines alone, and honours the book', async () => {
  const pack = new Pack(), large = outline(20);
  large.rings = large.rings.map(r => r.map(x => x * 2));
  pack.list('roof.key').push(roofKey(large, 200));
  pack.list('roof.h').push(97);
  pack.list('roof.base').push(0);
  pack.list('roof.rise').push(-1);
  const sheet = await unpack(new Uint8Array(pack.done()).buffer), region = regionFor(42.33, -83.05, 'us');
  const read = (b: Raw, book = false) => {
    if (book) readBook([b], [{ at: [0, 0], height: 13 }], 8191.7, 8191.7, 100);
    readHeights([b], 100, sheet);
    return readHouses([b], 100, region, 1, () => false, true)[0];
  };
  expect(read(outline(20))).toMatchObject({ h: 9.7, book: { floors: 2 } });
  expect(read(outline(20, 17)).h).toBe(17);
  expect(read(outline(22)).h).toBeCloseTo(7.8);
  expect(read(outline(20), true).h).toBe(13);
  expect(read({ ...outline(20, 73), lo: 3 }, true)).toMatchObject({ min: 3, h: 13 });
  expect(read({ ...outline(20, 73), lo: 15 }, true).h).toBe(73);
});

it('fits a flat roof to the actual foundation unless the book or a newer map takes precedence', async () => {
  const pack = new Pack(), raw = [outline(20, 18), outline(20, 19), outline(20, 18)];
  pack.list('roof.key').push(roofKey(raw[0], 100));
  pack.list('roof.h').push(75);
  pack.list('roof.base').push(5080);
  pack.list('roof.rise').push(0);
  readBook([raw[2]], [{ at: [0, 0], floors: 4 }], 8191.7, 8191.7, 100);
  readHeights(raw, 100, await unpack(new Uint8Array(pack.done()).buffer));
  const region = regionFor(42.33, -83.05, 'us'), list = readHouses(raw, 100, region, 1, () => false, true);
  buildHouses(list, new Ground(1, 100, new Float32Array([10, 0, 10, 0])), new Mask(100), new Surf(true), new Surf(), region, true);
  expect(list[0].ref + list[0].h).toBeCloseTo(15.5);
  expect(list.slice(1).map(o => o.h)).toEqual([19, 18]);
});

it('keeps the top row over a shop under its surveyed roof', () => {
  const region = regionFor(47.61, -122.34, 'us');
  const shop = { ...outline(20, 18), deck: { base: 0, h: 6.4, floors: 2, recorded: true } };
  const list = readHouses([shop], 100, region, 1, () => false, true);
  list[0].style = BRICK;
  list[0].shop = true;
  buildHouses(list, new Ground(1, 100, new Float32Array(4)), new Mask(100), new Surf(true), new Surf(), region, true);
  expect(list[0].h).toBeCloseTo(6.4);
});

it('seats a mapped start floor on its measured podium, even on a slope', () => {
  const region = regionFor(42.33, -83.05, 'us');
  const base = { ...outline(40), group: 'a', floors: 7, measured: 21.6 };
  const top = { ...outline(20), group: 'a', first: 7, lo: 7 * 3.3, floors: 8, measured: 25.2 };
  const list = readHouses([{ ...top, group: 'b' }, { ...top, first: 0 }, top, base], 100, region, 1, () => false, true);
  expect(list.map(h => h.min)).toEqual([7 * 3.3, 7 * 3.3, 21.6, 0]);
  buildHouses(list, new Ground(1, 100, new Float32Array([10, 0, 10, 0])), new Mask(100), new Surf(true), new Surf(), region, true);
  expect(list[2].ref + list[2].min).toBe(list[3].ref + list[3].h);
});

it('fits surveyed ground only inside a matching grid and keeps the seam with the next tile', async () => {
  const pack = new Pack();
  pack.list('ground.cells').push(3);
  pack.list('ground.i').push(1, 5, 7, 8, 14);
  pack.list('ground.cm').push(3100, 4215, 3000, 3000, 3000);
  const sheet = await unpack(new Uint8Array(pack.done()).buffer);
  for (const n of [3, 4]) {
    const g = new Ground(n, 60, new Float32Array((n + 1) ** 2).fill(40));
    const expected = g.h.slice();
    if (n === 3) expected[5] = 42.15;
    readGround(g, sheet);
    expect(g.h).toEqual(expected);
  }
});

it('raises a surveyed lane inside a triangle without lifting the street or the tile edge', async () => {
  const g = new Ground(2, 32, new Float32Array(9).fill(40)), pack = new Pack();
  pack.list('bank.cells').push(8);
  pack.list('bank.i').push(9, 10, 11);
  pack.list('bank.cm').push(4500, 4230, 3900);
  const sheet = await unpack(new Uint8Array(pack.done()).buffer);
  readBank(g, sheet);
  expect(g.height(0, 4)).toBe(40);
  expect(g.height(4, 4)).toBeCloseTo(42.3);
  expect(g.height(8, 4)).toBe(40);
  const cut = new Ground(2, 32, g.h);
  cut.refine(4, new Map([[10, 38]]), true);
  readBank(cut, sheet);
  expect(cut.height(4, 4)).toBe(38);
});

it('fits a ridge and eaves to the same sloping footing, only over the surveyed map estimate', async () => {
  const home: Raw = { ...outline(10, 5.432), use: 'house', shape: 'gabled' }, pack = new Pack();
  pack.list('roof.key').push(roofKey(home, 100));
  pack.list('roof.h').push(96);
  pack.list('roof.rise').push(34);
  pack.list('roof.base').push(0);
  const updated = { ...home, hi: 8 }, listed = { ...home };
  readBook([listed], [{ at: [0, 0], height: 12 }], 8191.75, 8191.7, 100);
  readHeights([home, updated, listed], 100, await unpack(new Uint8Array(pack.done()).buffer));
  expect(updated.profile).toBeUndefined();
  expect(listed.profile).toBeUndefined();
  const region = regionFor(40.48, -106.83, 'us'), houses = readHouses([home], 100, region, 5, () => false, true);
  const roof = new Surf(), ground = new Ground(1, 100, new Float32Array([30, 10, 30, 10]));
  const { faces } = buildHouses(houses, ground, new Mask(100), new Surf(true), roof, region, true);
  expect(houses[0].ref).toBeCloseTo(25.2);
  expect(faces[5]).toBeCloseTo(25.2 + 6.2);
  expect(roof.mesh()!.pos.some((v, i) => i % 3 === 1 && Math.abs(v - 25.2 - 9.6) < .001)).toBe(true);
});

it('finds a bank between two low corners and grades it only for a surveyed roof', () => {
  const region = regionFor(40.48, -106.83, 'us');
  for (const measured of [false, true]) {
    const raw = { ...outline(20, 5), floors: 1, shape: 'flat', profile: measured ? { h: 5, rise: 0 } : undefined };
    const list = readHouses([raw], 100, region, 1, () => false, true);
    const ground = new Ground(10, 100, new Float32Array(121));
    ground.h[2 * 11 + 3] = 6;
    pads(list, ground, () => false);
    const { faces } = buildHouses(list, ground, new Mask(100), new Surf(true), new Surf(), region, true);
    expect(list[0].ref).toBe(0);
    expect(faces[5] - .25 - ground.height(30, 20)).toBeGreaterThanOrEqual(2.4);
    if (measured) expect(faces[5] - .25).toBeCloseTo(5);
    else expect(ground.height(30, 20)).toBe(6);
  }
});

it('steps a long block without losing floor area or lifting the downhill floor', () => {
  const region = regionFor(40.48, -106.83, 'us');
  const list = readHouses([{ ...outline(60, 4), floors: 1 }], 100, region, 1, () => false, true);
  const ground = new Ground(1, 100, new Float32Array([0, 15, 0, 15]));
  buildHouses(list, ground, new Mask(100), new Surf(true), new Surf(), region, true);
  expect(list).toHaveLength(2);
  expect(list[0].area + list[1].area).toBeCloseTo(1200);
  expect(Math.min(list[0].ref, list[1].ref)).toBeCloseTo(4.5);
  expect(Math.abs(list[0].ref - list[1].ref)).toBeGreaterThan(2);
});

it('keeps the surveyed tower’s own storeys and the parent’s brick', () => {
  const whole = { ...outline(40), hidden: true, group: 'a', floors: 6 };
  const tower = { ...outline(20), group: 'a', floors: 9, measured: 40.8 };
  readBook([whole, tower], [{ at: [0, 0], wall: 'brick', floors: 6 }], 8191.7, 8191.7, 100);
  const [house] = readHouses([whole, tower], 100, regionFor(42.33, -83.05, 'us'), 1, () => false, true);
  expect(house).toMatchObject({ h: 40.8, book: { floors: 9, wall: 'brick' } });
  expect(whole.book?.front?.floors).toBe(6);
});

it('measures a podium around its tower and skips a bare site or two distinct roofs', () => {
  const width = 80, ground = new Uint16Array(width ** 2).fill(1200), roof = new Uint16Array(width ** 2);
  const b = outline(20), tower = outline(10), get = (above: Raw[]) => measure({ width, height: width, ground, roof }, b, above, 0, 0);
  expect(get([])).toBeUndefined();
  for (let j = 20; j < 40; j++) for (let i = 20; i < 40; i++) {
    ground[i + j * width] = 0;
    roof[i + j * width] = i < 30 ? 2000 : 1280;
  }
  roof[35 + 35 * width] = 2700;
  expect(get([])).toBeUndefined();
  expect(get([tower])).toEqual({ h: 80, base: 0, rise: -1 });
});

it('measures both slopes of a house beside a shop and rejects a one-sided slope', async () => {
  const home = { ...outline(10, 3), use: 'house' as const }, shop = outline(20, 18);
  const grid = { width: 60, height: 60, ground: new Uint16Array(3600).fill(5080), roof: new Uint16Array(3600) };
  const plan = { x: 25, z: 30, ux: 0, uz: 1, w: 5 };
  const get = (o: Raw, surface: (x: number) => number) => {
    for (let j = 20; j < 40; j++) for (let i = 20; i < 40; i++) {
      grid.ground[j * 60 + i] = 0;
      grid.roof[j * 60 + i] = 5080 + surface(i + .5 - 25);
    }
    return measure(grid, o, [], 0, 0, true, o === home && plan);
  };
  expect(get(home, x => 90 - 6 * x)).toBeUndefined();
  const pack = new Pack();
  for (const o of [home, shop]) {
    const fit = get(o, x => o === home ? 90 - 6 * Math.abs(x) : 75);
    pack.list('roof.key').push(roofKey(o, 100));
    for (const k of ['h', 'base', 'rise']) pack.list('roof.' + k).push(fit[k]);
  }
  readHeights([home, shop], 100, await unpack(new Uint8Array(pack.done()).buffer));
  expect(home).toMatchObject({ profile: { h: 9, rise: 3, base: 8 } });
  expect(shop.deck).toMatchObject({ h: 7.5, base: 8 });
  // Crossing the height threshold for steps must not move the front door.
  const region = { ...regionFor(47.61, -122.34, 'us'), stoops: 1 }, houses = readHouses([home], 100, region, 1, () => false, true);
  houses[0].style = BRICK;
  const { faces } = buildHouses(houses, new Ground(1, 100, new Float32Array(4).fill(7)), new Mask(100), new Surf(true), new Surf(), region, true);
  expect(houses[0].ref).toBe(7);
  expect(faces[5]).toBeCloseTo(14);
  expect(houses[0].h).toBeCloseTo(10);
});
