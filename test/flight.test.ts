import { expect, it } from 'vitest';
import { Flight } from '../src/flight';
import type { World } from '../src/world';

const flat = { land: () => 0, bed: () => 0, wet: () => false, top: () => 0, floor: () => ({ y: 0, deck: false, rise: 0 }), under: () => ({ y: 0, deck: false, rise: 0 }), gather: () => true, perch: { has: () => false, sight: () => 1 }, tile: () => ({ data: { lod: 0 }, decks: { get: () => [] } }), walkways: [], indoors: () => false, push: () => 0, shove: () => 0, region: {} };
const idle = { go: 0, brake: 0, turn: 0, sprint: false, hop: false };

it('comes down to the nearest shore from open water', () => {
  const water = { ...flat, wet: (x: number) => x < 200 } as unknown as World;
  const r = { x: 0, y: 120, z: 0, yaw: 1, look: { yaw: 0, pitch: 0 } }, f = new Flight();
  f.begin(r, 0, 0); f.landed = false; f.come(r);
  let t = 0;
  while (t < 20 && !f.update(1 / 60, idle, r, water, false)) t += 1 / 60;
  expect(t).toBeLessThan(20);
  expect(r.x).toBeGreaterThan(200); expect(r.x).toBeLessThan(215); expect(Math.abs(r.z)).toBeLessThan(40);
  expect(r.y).toBe(0); expect(Math.abs(r.yaw - 1)).toBeLessThan(0.1);
});

it('goes to the edge of a fountain, whose water is part of a model', () => {
  const inside = (x: number) => Math.abs(x) < 20, world = { ...flat, wet: inside, under: (x: number) => inside(x) ? { y: 0.3, deck: true, rise: 0, roof: true } : flat.floor() } as unknown as World;
  const r = { x: 12, y: 40, z: 0, yaw: 0, look: { yaw: 0, pitch: 0 } }, f = new Flight();
  f.begin(r, 0, 0); f.landed = false; f.come(r);
  let done = false;
  for (let i = 0; i < 900 && !done; i++) done = f.update(1 / 60, idle, r, world, false);
  expect(done).toBe(true); expect(r.x).toBeGreaterThan(20); expect(r.x).toBeLessThan(30);
});

it('lands even if W is pressed just above the ground, but flies on when it is pressed high up', () => {
  const press = (below: number) => {
    const r = { x: 0, y: 20, z: 0, yaw: 0, look: { yaw: 0, pitch: 0 } }, f = new Flight();
    f.begin(r, 0, 0); f.landed = false; f.come(r);
    let done = false;
    for (let i = 0; i < 600 && !done; i++) done = f.update(1 / 60, r.y < below ? { ...idle, go: 1 } : idle, r, flat as unknown as World, false);
    return done;
  };
  expect([press(3), press(12)]).toEqual([true, false]);
});

it('waits for the roof, comes straight down onto it, and steps aside for somebody who stands there', () => {
  let known = false;
  const on = (x: number, z: number) => Math.hypot(x, z) < 5, world = { ...flat, gather: () => known, top: (x: number, z: number) => on(x, z) ? 10 : 0, under: (x: number, z: number) => on(x, z) ? { y: 10, deck: true, rise: 0, roof: true } : flat.floor() } as unknown as World;
  const r = { x: 0, y: 60, z: 0, yaw: 0, look: { yaw: 0, pitch: 0 } }, f = new Flight();
  const person = { push: (p: { x: number; z: number }) => Math.max(0, 0.7 - Math.hypot(0.2 - p.x, -p.z)) };
  f.begin(r, 0, 0); f.landed = false; f.come(r);
  for (let i = 0; i < 300; i++) expect(f.update(1 / 30, idle, r, world, false, person)).toBe(false);
  expect(r.y).toBeGreaterThan(25); expect(r.y).toBeLessThan(35);
  known = true;
  let done = false;
  for (let i = 0; i < 300 && !done; i++) done = f.update(1 / 30, idle, r, world, false, person);
  expect(done).toBe(true); expect(r.y).toBe(10);
  expect(person.push(r)).toBe(0); expect(Math.hypot(r.x, r.z)).toBeLessThan(2);
});

const fly = (y: number, i: object, s: number, f = new Flight(), r = { x: 0, y, z: 0, yaw: 0, look: { yaw: 0, pitch: 0 } }) => {
  if (!f.on) { f.begin(r, 0, 0); f.landed = false; }
  for (let k = 0; k < s * 60; k++) { r.y = y; f.vy = 0; f.update(1 / 60, { ...idle, ...i }, r, flat as unknown as World, false); }
  return { f, r, v: f.speed };
};

it('reaches 500 mph with Shift high above the street, only on a computer', () => {
  const mph = (y: number, sprint = true, thumb = false) => Math.round(fly(y, { go: 1, sprint, thumb }, 12).v * 2.237);
  expect([5, 50, 120, 230, 400].map(y => mph(y))).toEqual([61, 93, 273, 500, 500]);
  expect([mph(400, false), mph(400, true, true)]).toEqual([98, 207]);
});

it('flies faster the longer a thumb holds, and less so in a hard turn, between houses and after letting go', () => {
  const hold = { go: 1, thumb: true }, keys = fly(150, { go: 1 }, 9).v, full = fly(150, hold, 9), low = fly(6, hold, 9).v / fly(6, { go: 1 }, 9).v;
  expect(full.v).toBeCloseTo(fly(150, { ...hold, sprint: true }, 9).v, 0); expect(full.v).toBeGreaterThan(keys * 1.9);
  expect(fly(150, hold, 0.9).v).toBeCloseTo(fly(150, { go: 1 }, 0.9).v, 3); // a short push stays one
  expect(low).toBeGreaterThan(1.1); expect(low).toBeLessThan(1.5);
  expect(fly(150, { ...hold, turn: 1 }, 2.5, full.f, full.r).v).toBeLessThan(keys * 1.2);
  fly(150, { thumb: true }, 1, full.f, full.r); expect(full.f.haste).toBeLessThan(0);
});
