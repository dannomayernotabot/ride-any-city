import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import { Rider } from '../src/rider';
import { Skis } from '../src/ski';

it('ignores a brief crossing, changes after four metres or a second and starts on skis after landing', () => {
  const skis = new Skis();
  expect(skis.change(true, 0.3, 3)).toBe(false);
  skis.change(false, 0.1, 1);
  expect(skis.change(true, 0.3, 3)).toBe(false);
  expect(skis.change(true, 0.1, 1)).toBe(true);
  expect(skis.on).toBe(true);
  expect(skis.change(false, 0.9, 0)).toBe(false);
  expect(skis.change(false, 0.1, 0)).toBe(true);
  expect(skis.on).toBe(false);
  expect(new Skis(true).on).toBe(true);
});

it('stops the tips at walking speed and can pivot with the boots against the trunk', async ({ onTestFinished }) => {
  vi.stubGlobal('document', { createElement: () => ({}) });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const { World } = await import('../src/world');
  const tile = { data: { posts: [0, 0, .46, 9] }, walls: { get: () => [] }, posts: { get: () => [0] } };
  const w = Object.assign(Object.create(World.prototype), { tile: () => tile, around: () => [tile], still: { get: () => [] },
    bystanders: [], floor: () => ({ y: 0 }), land: () => 0, wet: () => false }) as InstanceType<typeof World>;
  const r = new Rider(new PerspectiveCamera());
  const step = (n: number, turn = 0) => {
    for (let i = 0; i < n; i++) r.skis.update(1/60, { go: turn ? 0 : 1, turn, brake: 0, hop: false, sprint: false }, r, w);
  };
  r.skis.on = true; r.z = 2;
  step(120);
  expect(r.z).toBeGreaterThan(1.5);
  expect(r.v).toBeCloseTo(0);
  r.z = .85;
  step(69, 1);
  expect(r.x).toBeCloseTo(0);
  expect(r.z).toBeCloseTo(.85);
  step(120);
  expect(Math.hypot(r.x, r.z)).toBeGreaterThan(3);
});
