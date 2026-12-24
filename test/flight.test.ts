import { expect, it } from 'vitest';
import { Flight } from '../src/flight';
import type { World } from '../src/world';

it('flies home to the street and lands facing along it', () => {
  const flat = { land: () => 0, bed: () => 0, wet: () => false, top: () => 0, floor: () => ({ y: 0, deck: false, rise: 0 }), tile: () => ({}), push: () => 0 } as unknown as World;
  const r = { x: 0, y: 120, z: 0, yaw: 0, look: { yaw: 0, pitch: 0 } }, f = new Flight();
  f.begin(r, 0, 0); f.home = { x: 60, z: 200, yaw: 1 };
  let t = 0;
  while (t < 20 && !f.update(1 / 60, { go: 0, brake: 0, turn: 0, sprint: false, hop: false }, r, flat, false)) t += 1 / 60;
  expect(t).toBeLessThan(20);
  expect(Math.hypot(r.x - 60, r.z - 200)).toBeLessThan(1);
  expect(Math.abs(r.yaw - 1)).toBeLessThan(0.1);
});
