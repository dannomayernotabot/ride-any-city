import type { VectorTile } from '@mapbox/vector-tile';
import { expect, test } from 'vitest';
import { Highways } from '../src/worker/highways';
import { halfAt, type Line, lineOf, spot } from '../src/worker/streets';
import { EXT, waysOf } from '../src/worker/ways';

const SIZE = 1640, k = SIZE / EXT;
/** A square of the map with roads given in metres. */
function mapOf(roads: { p: number[]; ramp?: boolean; bridge?: boolean }[]): VectorTile {
  const feature = (i: number) => ({ type: 2, properties: { class: 'motorway', oneway: 1, ramp: roads[i].ramp ? 1 : 0, ...(roads[i].bridge && { brunnel: 'bridge' }) }, loadGeometry: () => [Array.from({ length: roads[i].p.length / 2 }, (_, n) => ({ x: Math.round(roads[i].p[n * 2] / k), y: Math.round(roads[i].p[n * 2 + 1] / k) }))] });
  return { layers: { transportation: { length: roads.length, extent: EXT, feature } } } as unknown as VectorTile;
}
/** North on the right, south on the left, and a ramp that leaves the way north to the right. */
const tile = mapOf([{ p: [820, 1600, 820, 40] }, { p: [802, 40, 802, 1600] }, { p: [820, 1000, 826, 940, 850, 800, 900, 600], ramp: true }]);
const area = Array.from({ length: 9 }, (_, i) => (i === 4 ? tile : null)), highways = new Highways(area, 0, 0, k, SIZE, null);
const lines = waysOf(tile, 0, 0, false).map((w) => lineOf(w, k)).flatMap((l) => highways.ground(l)), ramps = lines.filter((l) => l.lay!.ramp), roads = lines.filter((l) => !l.lay!.ramp);
/** From where to where the paving, or only the lanes, reach along a line across all roads at z. */
const across = (list: Line[], z: number, lanes = false) => list.flatMap((l) => {
  for (let s = 0; s <= l.len; s += 0.5) { const q = spot(l, s); if (Math.abs(q.z - z) < 0.3) { let i = 1; while (i < l.s.length - 1 && l.s[i] < s) i++; const half = halfAt(l, s), [a, b] = lanes ? [l.lay!.a[i], l.lay!.b[i]] : [-half, half], e = Math.sign(-q.dz); return [[q.x + Math.min(a * e, b * e), q.x + Math.max(a * e, b * e)]]; } }
  return [];
}).sort((a, b) => a[0] - b[0]);

test('two carriageways share one barrier and do not lie on each other', () => {
  expect(roads.reduce((n, l) => n + l.lay!.bars.reduce((sum, [, a, b]) => sum + b - a, 0), 0)).toBeGreaterThan(1300);
  for (const z of [200, 700, 1300]) { const [south, north] = across(roads, z); expect(north[0] - south[1]).toBeGreaterThan(-0.1); expect(north[0] - south[1]).toBeLessThan(0.3); }
});

test('a ramp begins beside the outer lane and no gap opens before the two part', () => {
  for (const z of [985, 960, 930, 915]) { const north = across(roads, z, true).at(-1)!, [ramp] = across(ramps, z, true); expect(ramp[0]).toBeGreaterThan(north[1] - 0.4); expect(across(ramps, z)[0][0]).toBeLessThan(across(roads, z).at(-1)![1] + 0.1); }
});

test('two decks side by side meet without a step, and one that lies on the map twice is there once', () => {
  const decks = mapOf([{ p: [820, 1600, 820, 40], bridge: true }, { p: [806, 40, 806, 1600], bridge: true }, { p: [820, 1000, 820, 700], bridge: true }]);
  const ways = waysOf(decks, 0, 0, true).map((w) => ({ ...w, y: Array.from({ length: w.p.length / 2 }, () => (w.p[0] * k > 813 ? 12 : 11)) }));
  const built = new Highways(Array.from({ length: 9 }, (_, i) => (i === 4 ? decks : null)), 0, 0, k, SIZE, null).decks(ways);
  // Heights away from both ends. Where a deck is even it has few points, so the ones that are left stand for all between them.
  const high = [true, false].map((north) => built.filter((w) => w.p[0] * k > 813 === north).flatMap((w) => w.y!.filter((_, i) => Math.abs(w.p[i * 2 + 1] * k - 820) < 780)));
  expect(built.length).toBe(2);
  expect(Math.abs(Math.max(...high[0], ...high[1]) - Math.min(...high[0], ...high[1]))).toBeLessThan(0.1);
});
