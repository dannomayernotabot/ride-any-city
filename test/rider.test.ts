import { PerspectiveCamera } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { Rider } from '../src/rider';
import { WHEELS } from '../src/manner';
import { WET } from '../src/shared/types';
import type { World } from '../src/world';

afterEach(() => { vi.unstubAllGlobals(); });

it('rests tangent to a steep path in both directions', () => {
  const r: Rider = Object.create(Rider.prototype), stand = { y: 0, pitch: 0 };
  const world = { floor: (x: number) => ({ y: 10 + x * 0.3 }), wet: () => false } as unknown as World;
  for (const sign of [-1, 1]) {
    r['touch'](world, { x: 0, y: 10, z: 0, yaw: sign * Math.PI / 2 }, stand);
    expect(stand.y).toBeCloseTo(10, 5);
    expect(stand.pitch).toBeCloseTo(sign * Math.atan(0.3), 5);
  }
});

it('rests on the corner of a kerb before the front axle reaches it', () => {
  const r: Rider = Object.create(Rider.prototype), stand = { y: 0, pitch: 0 };
  const edge = 0.16 - WHEELS.front, step = 0.152, R = WHEELS.wheel;
  const world = { floor: (x: number) => ({ y: x >= edge ? step : 0 }), wet: () => false } as unknown as World;
  r['touch'](world, { x: 0, y: 0, z: 0, yaw: Math.PI / 2 }, stand);
  const c = Math.cos(stand.pitch), h = Math.sin(stand.pitch);
  expect(stand.y - WHEELS.rear * h + R * c).toBeCloseTo(R, 3);
  expect(Math.hypot(edge + WHEELS.front * c + R * h, stand.y - WHEELS.front * h + R * c - step)).toBeCloseTo(R, 3);
});

// Run with --silent=false to see the times. The parked car has the same three lines as in build.ts.
it('gets four metres from the point of impact', async () => {
  vi.stubGlobal('document', { createElement: () => ({}) });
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

// The water starts four metres before the tile seam. A paved street crosses the beach.
async function beach(sand = true) {
  vi.stubGlobal('document', { createElement: () => ({}) });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const { World } = await import('../src/world');
  const size = WET * 4, west = new Uint8Array(WET * WET).fill(sand ? 2 : 0), east = new Uint8Array(WET * WET).fill(1);
  for (let j = 1; j <= WET; j++) west[j * WET - 1] = 1;
  const road = { rank: 2, half: 3, walk: 2, pts: [-200, 0, -50, -200, 0, 50] };
  const w: World = Object.assign(Object.create(World.prototype), {
    tile: (x: number) => ({ data: { x: x < 0 ? -size : 0, z: -size / 2, size, wet: x < 0 ? west : east } }),
    region: {}, floors: { find: () => undefined }, around: () => [{ lanes: { get: () => [0] }, laneSegs: [{ road, i: 0 }] }],
    floor: () => ({ y: .18, rise: 0, deck: false }), land: () => .18, bed: () => 0, reach: () => 1, push: () => 0,
  });
  const r = new Rider(new PerspectiveCamera());
  const ride = (n: number, go = 1, turn = 0, brake = 0, sprint = false, hop = false) => {
    for (let i = 0; i < n; i++) r.update(1 / 60, { go, turn, brake, sprint, hop: hop && !i }, w);
  };
  return { w, r, ride };
}

it('keeps the paving and slows on bare sand', async () => {
  const { w, r, ride } = await beach();
  expect([-200, -196, -190].map(x => w.surface(x, 0))).toEqual(['road', 'walk', 'sand']);
  r.put(-150, 0, 0, w); r.v = 13;
  ride(1); expect(r.v).toBeGreaterThan(12);
  ride(720); expect(r.v * 2.237).toBeGreaterThan(10); expect(r.v * 2.237).toBeLessThan(11);
  ride(720, 1, 0, 0, true); expect(r.v * 2.237).toBeGreaterThan(17); expect(r.v * 2.237).toBeLessThan(18);
});

it('measures depth across the seam, also off a shingle beach', async () => {
  const { w } = await beach();
  w.region.pebbles = true;
  expect(w.surface(-6, 0)).toBe('open');
  expect(w.ford(-6, 0)).toBeUndefined();
  for (const x of [-3.9, -.001, .001, 4.9]) expect(w.ford(x, 0)).toBeCloseTo((x + 4) / 18, 5);
  expect(w.ford(6, 0)).toBeUndefined();
});

it('rolls in, stops quietly, and can hop, turn or back out from rest', async () => {
  const { w, r, ride } = await beach();
  r.put(-17, 0, Math.PI / 2, w);
  ride(320); expect(r.y).toBeLessThan(0); expect(r.air).toBe(false);
  ride(1100); expect(r.x).toBeCloseTo(5, 2); expect([r.v, r.bump, r.knock]).toEqual([0, 0, 0]);
  ride(70, 1, 0, 0, false, true); expect(r.y).toBeCloseTo(-.5, 2);
  ride(120, 0, 1); ride(600); expect(r.surface).toBe('sand');
  r.put(4.99, 0, Math.PI / 2, w); ride(720, 0, 0, 1); expect(r.surface).toBe('sand');
});

it('stops at a quay without sand and cannot wade through a pier', async () => {
  const { w, r, ride } = await beach(false);
  expect(w.ford(-3.9, 0)).toBeUndefined();
  r.put(-12, 0, Math.PI / 2, w); ride(300);
  expect(r.x).toBeLessThan(-4); expect(r.v).toBe(0);
  const pier = await beach();
  pier.w.floor = (x, z, y) => x > 0 && y > 2 ? { y: 3, deck: true, rise: 0 } : w.floor(x, z, y);
  pier.r.put(-3, 0, Math.PI / 2, pier.w); pier.ride(240);
  expect(pier.r.x).toBeCloseTo(0, 2); expect(pier.r.v).toBe(0);
});
