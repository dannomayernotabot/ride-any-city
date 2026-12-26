import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import { Rider } from '../src/rider';
import { opening } from '../src/landing';
import { WHEELS } from '../src/manner';
import type { World } from '../src/world';

it('chooses the same clear aisle before the parked cars are drawn, leaving room behind the bike', async ({ onTestFinished }) => {
  vi.stubGlobal('document', { createElement: () => ({}) });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const { World } = await import('../src/world');
  // Two cars end to end. The pin is in the gap, with the camera inside the second car.
  const cars = new Float32Array([0, 0, -4, 0, 0, 0, 0, 0, 0, 4, 0, 0, 0, 0]);
  const tile = { data: { lod: 0, cars, firm: 0, fixed: 0 }, walls: { get: () => [4, 16] }, posts: { get: () => [] } };
  const w: World = Object.assign(Object.create(World.prototype), { region: { cc: 'us' }, around: () => [tile], tile: () => tile, canPark: () => true,
    still: { get: () => [] }, bystanders: [], floor: () => ({ y: 0, deck: false }), land: () => 0, wet: () => false,
    onPier: () => false, walkway: () => undefined, indoors: () => false, between: () => 0, parked: false });
  const pin = { x: 0, z: 0, yaw: 0, look: 0 }, q = opening(w, pin), inCar = opening(w, { ...pin, z: 4 });
  w.parked = true;
  expect(opening(w, pin)).toEqual(q);
  expect(opening(w, { ...pin, z: 4 })).toEqual(inCar);
  for (const p of [q, inCar]) {
    expect(p.look).toBe(0);
    expect(Math.abs(p.x)).toBeGreaterThan(1.3);
    expect(Math.abs(p.x)).toBeLessThan(2);
    expect(w.push({ ...p, bike: p }, .42)).toBe(0);
    expect(w.reach(p.x, p.z, p.x - .36, p.z + 3, .27)).toBe(1);
  }
  expect(opening(w, q)).toEqual(q);
});

it('rests tangent to a steep path in both directions', () => {
  const r: Rider = Object.create(Rider.prototype), stand = { y: 0, pitch: 0 };
  const world = { floor: (x: number) => ({ y: 10 + x * 0.3 }) } as unknown as World;
  for (const sign of [-1, 1]) {
    r['touch'](world, { x: 0, y: 10, z: 0, yaw: sign * Math.PI / 2 }, stand);
    expect(stand.y).toBeCloseTo(10, 5);
    expect(stand.pitch).toBeCloseTo(sign * Math.atan(0.3), 5);
  }
});

it('rests on the corner of a kerb before the front axle reaches it', () => {
  const r: Rider = Object.create(Rider.prototype), stand = { y: 0, pitch: 0 };
  const edge = 0.16 - WHEELS.front, step = 0.152, R = WHEELS.wheel;
  const world = { floor: (x: number) => ({ y: x >= edge ? step : 0 }) } as unknown as World;
  r['touch'](world, { x: 0, y: 0, z: 0, yaw: Math.PI / 2 }, stand);
  const c = Math.cos(stand.pitch), h = Math.sin(stand.pitch);
  expect(stand.y - WHEELS.rear * h + R * c).toBeCloseTo(R, 3);
  expect(Math.hypot(edge + WHEELS.front * c + R * h, stand.y - WHEELS.front * h + R * c - step)).toBeCloseTo(R, 3);
});

// Run with --silent=false to see the times. The parked car has the same three lines as in build.ts.
it('gets four metres from the point of impact', async ({ onTestFinished }) => {
  vi.stubGlobal('document', { createElement: () => ({}) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const { World } = await import('../src/world');
  const wall = [-30, 0, 30, 0], corner = [...wall, 0, 0, 0, 30], car = [-0.5, 0, 0.5].flatMap(x => [x, 0, x, -3.7]);
  const dt = 1 / 60;
  function hit(lines: number[], degrees: number) {
    const r = new Rider(new PerspectiveCamera());
    const walls = Array.from({ length: lines.length / 4 }, (_, i) => i * 4);
    const tile = { data: { solid: lines, fixed: lines.length, posts: [0, 0, 0.1, 2] },
      walls: { get: () => walls }, posts: { get: () => lines.length ? [] : [0] } };
    const w: World = Object.assign(Object.create(World.prototype), { around: () => [tile], still: { get: () => [] }, bystanders: [],
      floor: () => ({ y: 0, rise: 0, deck: false }), land: () => 0, wet: () => false, surface: () => 'road', reach: () => 1 });
    const step = (go: number, turn: number, brake: number) => r.update(dt, { go, turn, brake, sprint: false, hop: false }, w);
    r.z = 3; r.x = lines === corner ? -3 : 0;
    r.yaw = degrees * Math.PI / 180; r.v = 6;
    for (let n = 0; !r.bump && n < 120; n++) step(1, 0, 0);
    expect(r.bump).toBeGreaterThan(0);
    return { r, step };
  }
  function ride(lines: number[], degrees: number, turn: number, back = false) {
    const { r, step } = hit(lines, degrees), { x, z } = r;
    for (let n = 1; n <= 600; n++) {
      step(back ? 0 : 1, turn, back ? 1 : 0);
      if (Math.hypot(r.x - x, r.z - z) >= 4) return +(n * dt).toFixed(3);
    }
    return Infinity;
  }
  const times = { head: ride(wall, 0, 1), wall30: ride(wall, 30, 0), wall60: ride(wall, 60, 0),
    corner: ride(corner, 45, 1), car: ride(car, 0, 1), post: ride([], 0, 1), back: ride(wall, 0, 0, true) };
  console.log('Seconds to ride 4 m', times);
  // A car that brushes past somebody who stands there may push, but not turn them.
  const calm = new Rider(new PerspectiveCamera()), open = Object.assign(Object.create(World.prototype), { around: () => [], still: { get: () => [] }, bystanders: [],
    floor: () => ({ y: 0, rise: 0, deck: false }), land: () => 0, wet: () => false, surface: () => 'road', reach: () => 1 }) as World;
  calm.yaw = 0.5;
  for (let n = 0; n < 60; n++) calm.update(dt, { go: 0, turn: 0, brake: 0, sprint: false, hop: false }, open, { push: (p) => { p.x -= 0.002; return 0.002; } } as Parameters<Rider['update']>[3]);
  expect(calm.x).toBeLessThan(-0.05);
  expect(calm.yaw).toBeCloseTo(0.5, 2);
  const { r, step } = hit(wall, 0), z = r.z;
  for (let n = 0; n < 60; n++) step(1, 0, 0);
  expect(r.z).toBeCloseTo(z, 6);
  expect(r.v).toBeCloseTo(0, 6);
  expect(Math.max(...Object.values(times))).toBeLessThanOrEqual(1.5);
});
