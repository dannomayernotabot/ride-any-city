import { expect, it } from 'vitest';
import { Flight } from '../src/flight';
import type { World } from '../src/world';

const flat = { land: () => 0, bed: () => 0, wet: () => false, top: () => 0, floor: () => ({ y: 0, deck: false, rise: 0 }), tile: () => ({ data: { lod: 0 } }), indoors: () => false, push: () => 0, region: {} } as unknown as World;

it('flies home to the street and lands facing along it', () => {
  const r = { x: 0, y: 120, z: 0, yaw: 0, look: { yaw: 0, pitch: 0 } }, f = new Flight();
  f.begin(r, 0, 0); f.home = { x: 60, z: 200, yaw: 1 };
  let t = 0;
  while (t < 20 && !f.update(1 / 60, { go: 0, brake: 0, turn: 0, sprint: false, hop: false }, r, flat, false)) t += 1 / 60;
  expect(t).toBeLessThan(20);
  expect(Math.hypot(r.x - 60, r.z - 200)).toBeLessThan(1);
  expect(Math.abs(r.yaw - 1)).toBeLessThan(0.1);
});

it('stands on a roof, then comes down clear of someone who stepped into the way', () => {
  const world = Object.assign({}, flat, { top: (x: number, z: number) => Math.hypot(x, z) < 5 ? 10 : 0 });
  const r = { x: 0, y: 30, z: 0, yaw: 0, look: { yaw: 0, pitch: 0 } }, f = new Flight();
  const idle = { go: 0, brake: 0, turn: 0, sprint: false, hop: false };
  f.begin(r, 0, 0); f.landed = false; f.come(r);
  for (let i = 0; i < 300 && f.home; i++) expect(f.update(1 / 30, idle, r, world, false)).toBe(false);
  expect([r.x, r.y, r.z, f.landed, f.home]).toEqual([0, 10, 0, true, null]);
  f.come(r);
  f.update(1 / 30, idle, r, world, false);
  const { x, z } = f.home!;
  const person = { push: (p: { x: number; z: number }) => Math.max(0, 0.7 - Math.hypot(x - p.x, z - p.z)) };
  let done = false;
  for (let i = 0; i < 300 && !done; i++) done = f.update(1 / 30, idle, r, world, false, person);
  expect(done).toBe(true);
  expect(r.y).toBe(0);
  expect(person.push(r)).toBe(0);
});
