import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import { Rider } from '../src/rider';

/** A box: its lid and its four sides. */
function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  const quad = (a: number[], b: number[], c: number[], d: number[]) => [...a, ...b, ...c, ...a, ...c, ...d], P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  return [...quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]), ...P.flatMap(([a, b], i) => { const [c, d] = P[(i + 1) % 4]; return quad([a, y0, b], [c, y0, d], [c, y1, d], [a, y1, b]); })];
}

it('rides on a roof, is stopped by its chimney, and falls off its edge onto the street', async ({ onTestFinished }) => {
  vi.stubGlobal('document', { createElement: () => ({}) }); vi.stubGlobal('matchMedia', () => ({ matches: false }));
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const { World } = await import('../src/world');
  // The house is known by its roof alone, as those of the map are. The chimney stands north of the middle.
  const pos = [...box(-6, 8, -6, 6, 8, 6).slice(0, 18), ...box(-0.5, 8, -4, 0.5, 10, -3)], none = { get: () => [] };
  const tile = { data: { x: 0, z: 0, lod: 0, solid: [], posts: [], firm: 0, fixed: 0 }, roofs: { pos, idx: pos.map((_, i) => i).filter((i) => i < pos.length / 3) }, walls: none, posts: none };
  const w = Object.assign(Object.create(World.prototype), { around: () => [tile], still: none, bodies: [], bystanders: [], walkways: [], floors: { rise: () => undefined }, tile: () => tile, models: null, perch: new (await import('../src/perch')).Perch(),
    floor: () => ({ y: 0, rise: 0, deck: false }), land: () => 0, wet: () => false, surface: () => 'road', reach: () => 1, region: {} }) as InstanceType<typeof World>;
  expect(w.gather(0, 0)).toBe(true);
  expect([w.under(0, 0, 20).y, w.under(0, -3.5, 20).y, w.under(0, 0, 5).y, w.perch.sight(0, 9, 0, 0, 9, -5) < 0.7]).toEqual([8, 10, 0, true]);

  const r = new Rider(new PerspectiveCamera()), go = (n: number, turn = 0) => { for (let i = 0; i < n; i++) r.update(1 / 60, { go: 1, brake: 0, turn, sprint: false, hop: false }, w); };
  r.put(0, 2, 0, w, 0, 0, 0, undefined, 8.2);
  expect([r.y, r.roof]).toEqual([8, true]);
  go(120);
  expect(r.z).toBeGreaterThan(-2.4); expect(r.y).toBeCloseTo(8, 1);
  // Beside the chimney it goes over the edge, on through the air, and down.
  r.put(3, 2, 0, w, 0, 0, 0, undefined, 8.2);
  let high = 0; for (let i = 0; i < 300 && r.roof; i++) { go(1); if (r.z < -6.2) high ||= r.y; }
  expect(high).toBeGreaterThan(7.5);
  expect([r.y, r.air, r.roof]).toEqual([0, false, false]);
  expect(r.z).toBeLessThan(-9); expect(r.v).toBeGreaterThan(3);
  // From the street the house is a house: nobody gets onto it.
  r.put(3, 0, 0, w); expect([r.y, r.roof]).toEqual([0, false]);
});
