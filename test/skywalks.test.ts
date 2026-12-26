import { expect, it } from 'vitest';
import { regionFor } from '../src/shared/region';
import { buildHouses, GLASS, readHouses } from '../src/worker/buildings';
import { fromOverture, fromStreets } from '../src/worker/facts';
import { Ground, Mask, Surf } from '../src/worker/geom';
import { EXT, type Way } from '../src/worker/ways';

// A skew span with a junction inside it. The street is split into two features there.
const rings = [[30, 12, 36, 14, 26, 38, 20, 38], [24, 2, 45, 2, 45, 17, 24, 10], [10, 38, 40, 38, 40, 55, 10, 55]];
const layer = (span: object, outlines = rings) => ({
  extent: EXT, length: outlines.length, feature: (i: number) => ({
    type: 3, properties: i ? { height: 16 } : span,
    loadGeometry: () => [outlines[i].filter((_, j) => !(j % 2)).map((x, j) => ({ x, y: outlines[i][j * 2 + 1] }))],
  }),
});
const facts = (q: object) => fromOverture({ layers: { building: layer(q) } } as never, EXT);
const streets = (q: object) => fromStreets(layer(q) as never, EXT);
const region = regionFor(40, -80, 'us');
const roads = [[0, 25, 27, 25], [27, 25, 60, 25]].map(p => ({ p, rank: 3, half: 4 } as Way));
const read = (raw: ReturnType<typeof facts>, ways = roads) => readHouses(raw, EXT, region, 7, () => false, true, [], undefined, ways);

it('keeps one storey above the road with either map, respecting a measured bottom', () => {
  for (const raw of [facts({ level: 1, height: 12.6 }), streets({ render_height: 5 })]) {
    const [span, a, b] = read(raw);
    expect([span.style, span.min, span.h, a.min, b.min]).toEqual([GLASS, 5, 8.9, 0, 0]);
  }
  const [measured] = read(streets({ render_min_height: 6, render_height: 10 }), [{ ...roads[0], p: [60, 25, 0, 25] }]);
  expect([measured.min, measured.h]).toEqual([6, 10]);
  const [span] = read(facts({ class: 'bridge', min_height: 7, height: 11 }));
  const wall = new Surf(true), roof = new Surf();
  const { solid, faces } = buildHouses([span], new Ground(1, EXT, new Float32Array(4)), new Mask(EXT), wall, roof, region, true);
  expect(solid).toEqual([]);
  expect(faces.slice(4, 8)).toEqual([7, 11, 4, 7]);
  for (const s of [wall, roof]) expect(new Set(s.pos.done().filter((_, i) => i % 3 === 1))).toEqual(new Set([7, 11]));
});

it('joins a hidden base only when the taller part matches it, even with split end faces', () => {
  const strip = [33, 13, 36, 14, 26, 38, 23, 38, 20, 38, 30, 12];
  const base = [10, 38, 40, 38, 40, 42, 40, 55, 10, 55, 10, 42];
  for (const x of [10, 12]) {
    const top = [x, 42, 40, 42, 40, 55, 10, 55];
    const raw = fromStreets(layer({ render_height: 5 }, [strip, rings[1], base, top]) as never, EXT);
    raw[1].hi = 16; raw[2].hi = 10; raw[2].hidden = true; raw[3].hi = 30;
    const [span] = read(raw);
    expect(span.min).toBe(x === 10 ? 5 : 0);
    expect(raw[2].hidden).toBe(x !== 10);
  }
});

it('rejects a crossing when either unmeasured end wall falls short of the floor', () => {
  const strip = [21, 20, 25, 20, 25, 36, 21, 36], a = [20, 15, 26, 15, 26, 20, 20, 20], b = [20, 36, 26, 36, 26, 41, 20, 41];
  for (const tall of [0, 1, 2]) {
    const raw = fromStreets(layer({ render_height: 5 }, [strip, a, b]) as never, EXT);
    if (tall) raw[tall].hi = 12;
    const houses = read(raw, [{ ...roads[0], p: [0, 28, 50, 28], rank: 2, half: 4.1 }]);
    expect(houses[tall === 1 ? 2 : 1].h).toBeLessThan(5);
    expect(houses[0].min).toBe(0);
  }
});

it('requires two attachments and an uninterrupted surface street, and leaves shops alone', () => {
  const span = () => facts({ level: 1 });
  expect(read(span().slice(0, 2))[0].min).toBe(0);
  expect(read(span(), roads.slice(0, 1))[0].min).toBe(0);
  expect(read(span(), roads.map(w => ({ ...w, tunnel: true })))[0].min).toBe(0);
  expect(read(facts({ level: 1, num_floors: 4 }))[0].min).toBe(0);
  expect(read(facts({ level: 1, class: 'retail' }))[0].min).toBe(0);
});
