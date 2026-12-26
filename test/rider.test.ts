import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import { Rider } from '../src/rider';
import type { World } from '../src/world';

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
