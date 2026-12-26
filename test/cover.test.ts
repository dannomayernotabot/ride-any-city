import { describe, expect, it } from 'vitest';
import { parkedBody } from '../src/shared/cars';
import { coverIn, Photo } from '../src/worker/aerial';
import { photoGround, tradesIn } from '../src/worker/build';
import { BRICK, HOME, PLASTER, readHouses } from '../src/worker/buildings';
import { Mask } from '../src/worker/geom';
import { baysOf } from '../src/worker/lots';
import { HARD } from '../src/worker/soil';
import { regionFor } from '../src/shared/region';
import { lineOf, roadways } from '../src/worker/streets';
import type { Way } from '../src/worker/ways';

const way = (p: number[], rank: number, half: number): Way => ({ p, rank, half, oneway: 0, bridge: false, dirt: false, tram: false, steps: false });
/** A photo of n by n points, coloured by a function. */
const picture = (n: number, f: (x: number, y: number) => number[]) => { const a = new Uint8ClampedArray(n * n * 4); for (let k = 0; k < n * n; k++) a.set([...f(k % n, Math.floor(k / n)), 255], k * 4); return a; };
const N = 64, bare = new Uint8Array(N * N), road = { green: 0, warm: 0, red: 0, light: 120 };

describe('the ground in the photo', () => {
  it('tells asphalt from lawn', () => {
    const c = coverIn(picture(N, (x) => (x < 32 ? [120, 120, 120] : [90, 130, 70])), N, bare, road), at = (x: number, y: number) => c[(y * N + x) * 2];
    expect(at(10, 30)).toBeGreaterThan(200);
    expect(at(55, 30)).toBeLessThan(40);
  });
  it('keeps the parking aisle but makes no bays along an isolated service road or asphalt beyond the lot', () => {
    const n = 384, mask = new Mask(n, n), soil = new Mask(n, n);
    const photo = new Photo(picture(n, x => x < 32 ? [90, 130, 70] : [130, 130, 130]), n, n);
    const lane = (x: number) => lineOf(way([x, 32, x, 352], 1, 2.3), 1);
    const lines = [lane(80), lane(288)];
    lines[1].service = 'parking_aisle';
    soil.fill([[264, 32, 320, 32, 320, 352, 264, 352]], HARD);
    const { cover } = photoGround(photo, n, mask, soil, lines, [], {});
    const at = (x: number, z = 192) => (Math.floor(z) * n + Math.floor(x)) * 2;
    expect(cover[at(16) + 1]).toBeLessThan(80);
    expect(cover[at(107) + 1]).toBeGreaterThan(180);
    expect(cover[at(176)]).toBeLessThan(100);
    const { bays } = baysOf(lines, (x, z) => cover[at(x, z)] > 150, roadways(lines), 7);
    expect(bays.length).toBeGreaterThan(0);
    expect(bays.every(b => Math.abs(b.x - 288) < 8)).toBe(true);
  });
  it('keeps the runway without paving the pale ground on either side', () => {
    const photo = new Photo(picture(N, () => [130, 130, 130]), N, N, bare);
    const c = photo.cover([{ x: 32, z: 32, r: 15, thin: true, air: true }], () => false, () => -1);
    const at = (x: number) => c[(32 * N + x) * 2];
    expect(at(32)).toBeGreaterThan(200);
    expect(Math.max(at(12), at(52))).toBeLessThan(100);
  });
  it('says how light the paving is, measured against the roads', () => {
    const c = coverIn(picture(N, (x) => (x < 32 ? [120, 120, 120] : [205, 205, 205])), N, bare, road);
    expect(c[(30 * N + 10) * 2 + 1] / 255).toBeCloseTo(0.5, 1);
    expect(c[(30 * N + 55) * 2 + 1] / 255).toBeGreaterThan(0.8);
  });
  it('is not misled by the colour cast of a photo, because it knows where the roads are', () => {
    // Everything is too green here. The street shows by how much.
    const photo = new Photo(picture(N, (x) => (x < 40 ? [70, 105, 90] : [50, 130, 50])), N, N, new Uint8Array(N * N)), streets = Array.from({ length: 400 }, (_, i) => ({ x: 20, z: i % N, r: 1 }));
    const c = photo.cover(streets, () => false, () => 1);
    expect(c[(30 * N + 8) * 2]).toBeGreaterThan(200);
    expect(c[(30 * N + 56) * 2]).toBeLessThan(80);
  });
  it('takes ground that no photo shows for paved between shops and for lawn between homes', () => {
    const at = (town: number) => new Photo(picture(N, () => [120, 120, 120]), N, N, new Uint8Array(N * N)).cover([], () => true, () => town)[(30 * N + 30) * 2];
    expect(at(1)).toBeGreaterThan(150);
    expect(at(0)).toBeLessThan(60);
  });
  it('takes what lies under a tree for the same as what is around it', () => {
    const crowns = new Uint8Array(N * N); for (let y = 28; y < 34; y++) for (let x = 8; x < 14; x++) crowns[y * N + x] = 1;
    const c = coverIn(picture(N, (x, y) => (crowns[y * N + x] ? [30, 70, 30] : [120, 120, 120])), N, crowns, road);
    expect(c[(31 * N + 11) * 2]).toBeGreaterThan(180);
  });
});

describe('car parks', () => {
  const lane = [lineOf(way([10, 50, 90, 50], 1, 2.5), 1)];
  it('have bays on both sides of a lane, pointing away from it', () => {
    const { bays, marks } = baysOf(lane, () => true, roadways(lane), 7);
    expect(bays.length).toBeGreaterThan(50);
    expect(marks.length).toBe(bays.length + 2);
    for (const b of bays) expect(Math.sign(b.dz)).toBe(Math.sign(b.z - 50));
    expect(Math.min(...bays.map((b) => Math.abs(b.z - 50)))).toBeGreaterThan(4.5);
    expect(bays.some((b) => b.car < 0)).toBe(true);
    expect(bays.some((b) => b.car >= 0)).toBe(true);
  });
  it('leave the full walk open at a T junction without clearing the opposite row', () => {
    const park = (lines: typeof lane) => baysOf(lines, () => true, roadways(lines), 1);
    const across = park(lane).bays.find(b => b.z > 50 && Math.abs(b.x - 47.9) < 1)!;
    expect(parkedBody('us', across.car).body).toBe('pickup');
    const { bays, marks } = park([...lane, lineOf(way([47.9, 50, 47.9, 66], 0, 1.2), 1)]);
    expect(bays.some(b => b.z < 50 && Math.abs(b.x - 47.9) < 1)).toBe(true);
    expect(bays.filter(b => b.z > 50).every(b => Math.abs(b.x - 47.9) > 1.2 + 1.35)).toBe(true);
    expect(marks.every(([x, z]) => z < 50 || Math.abs(x - 47.9) > 1.25)).toBe(true);
  });
  it('keep the inside of a turn clear even where the aisle closes', () => {
    const loop = [lineOf(way([0, 0, 60, 0, 60, 60, 0, 60, 0, 0], 1, 2.3), 1)];
    const { bays } = baysOf(loop, () => true, roadways(loop), 7);
    const inside = bays.filter(b => b.x > 0 && b.x < 60 && b.z > 0 && b.z < 60);
    expect(inside.length).toBeGreaterThan(50);
    expect(inside.every(b => Math.min(b.x, b.z, 60 - b.x, 60 - b.z) >= 5)).toBe(true);
    expect(bays.some(b => b.x < 4 && b.z < 0)).toBe(true);
  });
  it('keep the returning lane of a hairpin clear past the tip', () => {
    const a = Math.PI / 10, dx = Math.cos(a), dz = Math.sin(a);
    const lane = [lineOf({ ...way([0, 0, 60, 0, 60 - 60 * dx, 60 * dz], 1, 2.3), service: 'parking_aisle' }, 1)];
    const { bays, marks } = baysOf(lane, () => true, roadways(lane), 2);
    const clear = (x: number, z: number) => Math.min(Math.abs(z), Math.abs((60 - x) * dz - z * dx));
    expect(bays.every(b => clear(b.x, b.z) >= 5)).toBe(true);
    expect(marks.every(([x, z, u, v]) => Math.min(clear(x, z), clear(u, v)) >= 2.3)).toBe(true);
    expect(bays.some(b => b.x < 10 && b.z > 0 && b.dz > 0)).toBe(true);
  });
  it('have none where there is no asphalt', () => {
    const { bays } = baysOf(lane, (_, z) => z > 50, roadways(lane), 7);
    expect(bays.length).toBeGreaterThan(20);
    expect(bays.every((b) => b.z > 50)).toBe(true);
    expect(baysOf(lane, () => false, roadways(lane), 7).bays).toHaveLength(0);
  });
  it('are not made of a driveway', () => {
    expect(baysOf(lane, (x) => x > 40 && x < 49, roadways(lane), 7).bays).toHaveLength(0);
  });
  it('do not reach onto the pavement of another street', () => {
    const lines = [...lane, lineOf(way([48, 0, 48, 100], 3, 4), 1)]; lines[1].walk = 2.5;
    expect(baysOf(lines, () => true, roadways(lines), 7).bays.every((b) => Math.abs(b.x - 48) > 4 + 2.5 + 1)).toBe(true);
  });
  it('do not reach into another street', () => {
    const lines = [...lane, lineOf(way([10, 60, 90, 60], 3, 4), 1)], { bays } = baysOf(lines, () => true, roadways(lines), 7);
    expect(bays.length).toBeGreaterThan(20);
    expect(bays.every((b) => b.z < 50)).toBe(true);
  });
});

describe('small shops', () => {
  const region = regionFor(42.37, -83.47, 'us'), S = 1800;
  const raw = (x: number, z: number, w: number, hi: number, use = '') => ({ rings: [[x, z, x + w, z, x + w, z + w, x, z + w]], x0: x, x1: x + w, z0: z, z1: z + w, lo: 0, hi, floors: 0, given: '', hidden: false, use, mat: '', shape: '', tile: '', faith: '' }) as Parameters<typeof readHouses>[0][number];
  const read = (...list: ReturnType<typeof raw>[]) => readHouses(list, S, region, 7, () => false, true);
  const shop = (x: number, z: number) => ({ x, z, shop: true, kind: '' }), row = [shop(320, 300), shop(330, 300), shop(340, 300), shop(350, 300)];
  it('are no cottages', () => {
    const houses = read(raw(300, 300, 14, 4.5)); houses[0].shop = true;
    expect(houses[0].style).toBe(HOME);
    expect(tradesIn(houses, row, [], null, new Mask(S), region)).toHaveLength(1);
    expect([BRICK, PLASTER]).toContain(houses[0].style);
    expect(houses[0].shop).toBe(true);
  });
  it('are told from homes by the asphalt around them', () => {
    const at = (paved: boolean) => tradesIn(read(raw(300, 300, 14, 4.5)), row, [], () => paved, new Mask(S), region).length;
    expect(at(true)).toBe(1);
    expect(at(false)).toBe(0);
  });
  it('do not turn homes into shops where there are none', () => {
    expect(tradesIn(read(raw(300, 300, 14, 4.5)), [], [], () => true, new Mask(S), region)).toHaveLength(0);
    expect(tradesIn(read(raw(300, 300, 14, 4.5, 'house')), row, [], () => true, new Mask(S), region)).toHaveLength(0);
  });
  it('may be in an old house, which then has no garage', () => {
    const houses = read(raw(300, 300, 13, 7.5));
    expect(tradesIn(houses, [], [{ x: 306, z: 306, shop: false, kind: '' }], null, new Mask(S), region)).toHaveLength(0);
    expect(houses[0].style).toBe(HOME);
    expect(houses[0].use).toBe('office');
  });
});
