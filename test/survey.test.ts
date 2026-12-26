import { expect, it, vi } from 'vitest';
import { originAt } from '../src/shared/geo';
import { regionFor } from '../src/shared/region';
import type { Late } from '../src/shared/types';
import { buildTile, type Site } from '../src/worker/build';
import { clearBelow } from '../src/worker/spans';
import { unpack } from '../src/worker/survey';
// @ts-expect-error a tool without types
import { Pack } from '../tools/seattle/pack.mjs';
// @ts-expect-error a tool without types
import { SIZE } from '../tools/seattle/shape.mjs';

it('reads back what tools/seattle packs', async () => {
  const p = new Pack(), rings = [[[10, 20], [900.5, 20], [900.5, 1600]], [[3, 4], [1, 2], [-7.5, 1655]]], spots = [{ x: 1200, z: 700, h: 0 }, { x: 5, z: 12, h: 300 }, { x: 800, z: 13, h: -1 }];
  p.shapes('ring', rings); p.spots('tree', spots, { h: (o: { h: number }) => o.h }, 8);
  const s = await unpack(new Uint8Array(p.done()).buffer);
  s.shapes('ring', SIZE).forEach((r, i) => r.forEach((v, k) => expect(Math.abs(v - rings[i][k >> 1][k % 2])).toBeLessThan(0.03)));
  // Sorted by place, and each keeps its own number.
  const at = s.spots('tree', SIZE, 8), h = s.list('tree.h');
  expect([...h]).toEqual([300, -1, 0]);
  [5, 12, 800, 13, 1200, 700].forEach((v, i) => expect(Math.abs(at[i] - v)).toBeLessThan(0.11));
  expect(s.list('nothing').length).toBe(0);
});

it('keeps what is known of a tree with it when others make way for a bridge', () => {
  const props = { trees: [0, 0, 0, 1, 0, 0, 50, 0, 0, 1, 0, 0, 90, 0, 0, 1, 0, 0], forms: [1, 8, 3, 0.3, 2, 9, 4, 0.4, 3, 10, 5, 0.5], lamps: [], signals: [], posts: [0, 0, 0.2, 9, 50, 0, 0.2, 9, 90, 0, 0.2, 9] };
  clearBelow((x) => (x === 50 ? 6 : Infinity), props, 0, 0);
  expect(props.trees.filter((_, i) => i % 6 === 0)).toEqual([0, 90]);
  expect(props.forms).toEqual([1, 8, 3, 0.3, 3, 10, 5, 0.5]);
  expect(props.posts).toEqual([0, 0, 0.2, 9, 90, 0, 0.2, 9]);
});

it('keeps the same trees from another start and when the survey comes late', async ({ onTestFinished }) => {
  const origin = originAt(47.61, -122.33), region = regionFor(origin.lat, origin.lon, 'us');
  const layer = (type: number, properties: object, p: number[][]) => ({ extent: SIZE, length: 1, feature: () => ({ type, properties, loadGeometry: () => [p.map(([x, y]) => ({ x, y }))] }) });
  const tile = { layers: {
    building: layer(3, { render_height: 6 }, [[81, 62], [99, 62], [99, 74], [81, 74], [81, 62]]),
    landuse: layer(3, { class: 'park' }, [[20, 20], [160, 20], [160, 80], [20, 80], [20, 20]]),
    transportation: layer(2, { class: 'path', subclass: 'footway' }, [[30, 50], [150, 50]]),
  } };
  const p = new Pack();
  p.spots('tree', [{ x: 42, z: 52.1 }, { x: 95, z: 57 }], { h: () => 32, r: () => 40, s: () => 0, t: () => 12, p: () => 0 }, 8);
  const sheet = await unpack(new Uint8Array(p.done()).buffer), none = { get: async () => null };
  let slow = false, finish!: () => Promise<Late>;
  const survey = { has: async () => true, get: async (kind: string) => { if (kind === 'book' || kind === 'heights') return null; if (slow) throw Error(); return sheet; } };
  const elev = { floor: 0, need: async () => true, patch: () => ({ at: () => 0 }), tops: () => 0 };
  const site = { origin, region, survey, elev, tiles: { get: async () => tile }, facts: none, aerial: none, land: none, clear: [], known: [], rails: [] } as unknown as Site;
  vi.stubGlobal('OffscreenCanvas', class { getContext() { return new Proxy({}, { get: () => () => {} }); } transferToImageBitmap() {} });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const early = await buildTile(site, 2624, 5721, 0);
  const away = await buildTile({ ...site, origin: originAt(47.65, -122.36) }, 2624, 5721, 0);
  expect(early.groves).toHaveLength(4);
  expect(away.groves).toEqual(early.groves);
  for (let i = 0; i < early.trees.length; i += 6) {
    expect((away.trees[i] - away.x) / away.size).toBeCloseTo((early.trees[i] - early.x) / early.size, 6);
    expect((away.trees[i + 2] - away.z) / away.size).toBeCloseTo((early.trees[i + 2] - early.z) / early.size, 6);
    expect(away.trees.slice(i + 3, i + 6)).toEqual(early.trees.slice(i + 3, i + 6));
  }
  slow = true;
  const late = await buildTile(site, 2624, 5721, 0, false, (job) => { finish = job; });
  slow = false;
  const { grown } = await finish();
  expect(early.lamps.length).toBeGreaterThan(0);
  expect(early.trees).toHaveLength(12);
  for (const key of ['lamps', 'solid', 'cars', 'signals', 'things'] as const) expect(late[key]).toEqual(early[key]);
  for (const key of ['trees', 'forms', 'groves'] as const) expect(grown![key]).toEqual(early[key]);
  expect(grown!.relief.every((v, i) => v === early.relief![i])).toBe(true);
  for (const key of ['posts', 'yard'] as const) expect([...late[key], ...grown![key]]).toEqual([...early[key]]);
});
