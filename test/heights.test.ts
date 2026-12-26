import { expect, it } from 'vitest';
import { regionFor } from '../src/shared/region';
import { readBook } from '../src/worker/book';
import { buildHouses, readHouses } from '../src/worker/buildings';
import { box, type Raw } from '../src/worker/facts';
import { Ground, Mask, Surf } from '../src/worker/geom';
import { deckKey, readHeights, roofKey } from '../src/worker/heights';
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
  pack.list('roof.id').push(roofKey(large, 200));
  pack.list('roof.h').push(97);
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
  pack.list('roof.id').push(deckKey(raw[0], 100));
  pack.list('roof.h').push(75);
  pack.list('roof.base').push(80);
  readBook([raw[2]], [{ at: [0, 0], floors: 4 }], 8191.7, 8191.7, 100);
  readHeights(raw, 100, await unpack(new Uint8Array(pack.done()).buffer));
  const region = regionFor(42.33, -83.05, 'us'), list = readHouses(raw, 100, region, 1, () => false, true);
  buildHouses(list, new Ground(1, 100, new Float32Array([10, 0, 10, 0])), new Mask(100), new Surf(true), new Surf(), region, true);
  expect(list[0].ref + list[0].h).toBeCloseTo(15.5);
  expect(list.slice(1).map(o => o.h)).toEqual([19, 18]);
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
  expect(get([tower])).toBe(80);
});
