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
