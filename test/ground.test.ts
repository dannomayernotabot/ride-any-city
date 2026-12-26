import { describe, expect, it } from 'vitest';
import { fits, join, suggest } from '../src/cities';
import { TILES } from '../src/shared/geo';
import { regionFor } from '../src/shared/region';
import { CHANNEL, COURSES, Ground, GUTTER, Mask, Surf, WATER } from '../src/worker/geom';
import { layPavements, planStreets } from '../src/worker/kerbs';
import { drainage, gather } from '../src/worker/runoff';
import { findCrossings, lineOf, paveStreets } from '../src/worker/streets';
import { type Elevation, Patch, withoutRoofs } from '../src/worker/sources';
import { cutShore, levelAt, terrainOf, waterOf } from '../src/worker/terrain';

describe('suggestions while typing', () => {
  it('has cities ready for a single letter', () => {
    const d = suggest('D').map((c) => c.name);
    expect(d.length).toBeGreaterThan(4);
    expect(d).toContain('Detroit');
    expect(d.every((n) => /^d/i.test(n))).toBe(true);
  });
  it('finds a city by other spellings and without accents', () => {
    expect(suggest('sao pau')[0].name).toBe('São Paulo');
    expect(suggest('detr')[0].name).toBe('Detroit');
    expect(suggest('qqqq')).toEqual([]);
  });
  it('likes a beginning better than a middle', () => {
    expect(fits('new', 'New York')).toBeGreaterThan(fits('york', 'New York'));
    expect(fits('york', 'New York')).toBeGreaterThan(fits('zz', 'New York'));
  });
  it('does not list a place twice', () => {
    const a = suggest('par');
    expect(join(a, a).length).toBe(a.length);
  });
});

describe('heights without roofs', () => {
  // Points 18 m apart: a flat town 4 m above the sea with blocks of 30 m, and gaps between them.
  const step = 18, reach = 24, broad = 6, pad = reach + broad * 3 + 6, n = 40, w = n + pad * 2;
  const run = (f: (i: number, j: number) => number, houses: number | null = null) => { const a = new Float32Array(w * w); for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) a[j * w + i] = f(i, j); const all = (v: number) => new Float32Array(w * w).fill(v); return withoutRoofs(a, w, pad, step, reach, broad, houses === null ? null : { town: all(houses), dense: all(houses), roof: all(houses * 20) }); };
  it('lays a flat town flat', () => {
    const out = run((i, j) => (i % 5 && j % 5 ? 34 : 4));
    expect(Math.max(...out)).toBeLessThan(8);
    expect(Math.min(...out)).toBeGreaterThan(3);
  });
  it('leaves bare land and a mountain as they are', () => {
    expect(run(() => 12).every((v) => Math.abs(v - 12) < 0.01)).toBe(true);
    const hill = (i: number, j: number) => Math.max(5, 400 - Math.hypot(i - w / 2, j - w / 2) * step * 0.9), out = run(hill);
    expect(out[(n / 2) * n + n / 2]).toBeGreaterThan(330);
  });
  it('takes a round hilltop for a roof only where houses stand', () => {
    const hill = (i: number, j: number) => 5 + 60 * Math.exp(-((i - w / 2) ** 2 + (j - w / 2) ** 2) / 40), top = (n / 2) * n + n / 2;
    expect(run(hill, 0)[top]).toBeCloseTo(65, 3);
    expect(run(hill, 1)[top]).toBeLessThan(45);
  });
});

/** Heights from a formula instead of a download. X and Y run from 0 to 1 around the world. */
const heights = (f: (X: number, Y: number) => number) => ({
  patch: (x0: number, y0: number, x1: number, y1: number, pad = 13) => {
    const s = 2 ** 21, ix = Math.floor(x0 * s) - pad, iy = Math.floor(y0 * s) - pad, w = Math.ceil(x1 * s) + pad - ix, h = Math.ceil(y1 * s) + pad - iy, a = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) a[j * w + i] = f((ix + i + 0.5) / s, (iy + j + 0.5) / s);
    return new Patch(a, w, h, ix, iy, s);
  },
}) as unknown as Elevation;
/** A map tile with one street and one piece of water, in the way the vector tile reader hands them out. */
const mapTile = (street: number[][] | null, water: number[][] | null, kind = 'river') => {
  const layer = (type: number, properties: object, p: number[][]) => ({ extent: 4096, length: 1, feature: () => ({ type, properties, loadGeometry: () => [p.map(([x, y]) => ({ x, y }))] }) });
  return { layers: { ...(street && { transportation: layer(2, { class: 'secondary' }, street) }), ...(water && { water: layer(3, { class: kind }, water) }) } } as never;
};
const N = 128, SIZE = 1650, TX = 2600, TY = 5700, NONE = null;
const alone = (t: never) => [NONE, NONE, NONE, NONE, t, NONE, NONE, NONE, NONE];

describe('rain in the gutter', () => {
  it('grows downhill in either direction and does not carry water over a crest', () => {
    const hill = [8, 7, 6, 5, 7, 9, 8], flow = gather(hill, 5);
    expect(flow.map((p) => p.metres)).toEqual([0, 5, 10, 25, 5, 0, 5]);
    expect(gather(hill.reverse(), 5).reverse()).toEqual(flow);
  });
  it('pools at a low point and stops on a flat stretch', () => {
    const flow = gather([3, 2, 1, 2, 2, 2, 1], 4);
    expect(flow[2]).toEqual({ metres: 12, pool: 1 });
    expect(flow[4]).toEqual({ metres: 0, pool: 1 });
    expect(flow[6]).toEqual({ metres: 4, pool: 0 });
  });
  const street = (p: number[]) => ({ ...lineOf({ p, rank: 2, half: 4, oneway: 0, bridge: false, dirt: false, tram: false, steps: false }, 1), walk: 3 });
  function flow(height: (x: number, z: number) => number, ...paths: number[][]) {
    const lines = paths.map(street);
    findCrossings(lines);
    const water = drainage(lines, height);
    return lines.map(l => water.get(l)!.map(({ point: { metres, pool } }) => ({ metres, pool })));
  }
  it('counts one downhill street the same when the map splits and reverses a piece', () => {
    const [whole] = flow(x => -x, [0, 0, 40, 0]);
    const [a, b] = flow(x => -x, [0, 0, 20, 0], [40, 0, 20, 0]);
    expect([...a, ...b.reverse().slice(1)]).toEqual(whole);
    expect(whole.at(-1)?.metres).toBe(40);
  });
  it('does not jump a gap between two unconnected ends', () => {
    const [, lower] = flow(x => -x, [0, 0, 20, 0], [21, 0, 40, 0]);
    expect(lower.at(-1)?.metres).toBe(19);
  });
  it('shares the twelve metres above a T in proportion to the downhill grades', () => {
    const [main, side] = flow((x, z) => -x - 2 * z, [0, 0, 30, 0], [12, 0, 12, 10]);
    expect(main.at(-1)?.metres).toBeCloseTo(18 + 4);
    expect(side.at(-1)?.metres).toBeCloseTo(10 + 8);
  });
  it('adds both uphill streets before carrying their water down the third', () => {
    const [out] = flow((x, z) => -x - z, [20, 0, 40, 0], [0, 0, 20, 0], [20, -15, 20, 0]);
    expect(out[0]).toEqual({ metres: 35, pool: 0 });
    expect(out.at(-1)?.metres).toBe(55);
  });
  it('keeps all three arms in a hollow', () => {
    const [, side] = flow((x, z) => Math.abs(x - 20) + z, [0, 0, 40, 0], [20, 0, 20, 15]);
    expect(side[0]).toEqual({ metres: 55, pool: 1 });
    expect(side.at(-1)?.metres).toBe(0);
  });
  it('counts the water above a block only once when the two ways round meet again', () => {
    const [out] = flow((x, z) => -x - z, [10, 10, 20, 10], [-10, 0, 0, 0], [0, 0, 10, 0, 10, 10], [0, 0, 0, 10, 10, 10]);
    expect(out.at(-1)?.metres).toBe(60);
  });
  it('bridges only the open side of a T, including across a split street', () => {
    const g = new Ground(12, 120, new Float32Array(169).map((_, i) => 20 - i % 13));
    for (const main of [[[10, 60, 110, 60]], [[10, 60, 60, 60], [110, 60, 60, 60]]]) {
      const lines = [...main, [60, 60, 60, 110]].map(street), road = new Surf();
      findCrossings(lines);
      layPavements(planStreets(lines), g, new Surf(), new Surf(), 0, 0, road);
      const across = [];
      for (let i = 0; i < road.count; i++) if (road.col.a[i * 4 + 3] === CHANNEL * 16 && road.pos.a[i * 3] === 60) {
        expect(road.col.a[i * 4 + 2]).toBeGreaterThan(0);
        across.push(road.pos.a[i * 3 + 2]);
      }
      expect(Math.min(...across)).toBeCloseTo(62.6);
      expect(Math.max(...across)).toBeCloseTo(64);
    }
  });
  it('does not join two bends across the road just because a T is nearby', () => {
    const lines = [street([10, 60, 50, 60, 50, 50, 70, 50, 70, 60, 110, 60]), street([60, 50, 60, 10])];
    const g = new Ground(12, 120, new Float32Array(169).map((_, i) => 20 - i % 13)), road = new Surf();
    findCrossings(lines);
    layPavements(planStreets(lines), g, new Surf(), new Surf(), 0, 0, road);
    for (let i = 0; i < road.count; i++) if (road.col.a[i * 4 + 3] === CHANNEL * 16) expect(road.pos.a[i * 3 + 2]).toBeLessThan(50);
  });
  it('leaves out a crossing where the street falls but its gutter rises', () => {
    const lines = [street([10, 60, 110, 60]), street([60, 60, 60, 110])], road = new Surf();
    const g = new Ground(60, 120, new Float32Array(61 * 61).map((_, i) => 20 + (i % 61 - 30) * (i < 31 * 61 ? -.2 : .2)));
    findCrossings(lines);
    layPavements(planStreets(lines), g, new Surf(), new Surf(), 0, 0, road);
    for (let i = 0; i < road.count; i++) expect(road.col.a[i * 4 + 3]).not.toBe(CHANNEL * 16);
  });
  it('gives the same stream to both tiles even when their roads end at different cuts', () => {
    const slope = heights((X) => 80 - (X * TILES - TX) * SIZE * .08);
    const seam = (tx: number, x: number, p: number[]) => {
      const g = terrainOf(alone(mapTile(null, null)), tx, TY, SIZE, N, slope, 0).g, road = new Surf();
      layPavements(planStreets([street(p)]), g, new Surf(), new Surf(), 0, 0, road);
      const out = new Set<number>();
      for (let i = 0; i < road.count; i++) if (road.col.a[i * 4 + 3] === GUTTER * 16 && road.pos.a[i * 3] === x) out.add(road.col.a[i * 4 + 1] * 256 + road.col.a[i * 4 + 2]);
      return [...out];
    };
    const left = seam(TX, SIZE, [SIZE - 200, 50, SIZE + 20, 50]), right = seam(TX + 1, 0, [140, 50, -8, 50]);
    expect(left).toHaveLength(1); expect(left[0]).toBeGreaterThan(0); expect(left[0]).toBeLessThan(256);
    expect(right).toEqual(left);
  });
  it('carries the width and incoming water on the bricks when there is no gutter strip', () => {
    const g = new Ground(8, 80, new Float32Array(81).map((_, i) => 10 - i % 9)), road = new Surf();
    paveStreets([{ ...street([5, 40, 75, 40]), stone: true }], g, { road, curb: new Surf(), walk: new Surf(), mark: new Surf(), lawn: 0 }, regionFor(37.8021, -122.4188, 'us'), true);
    const at = (x: number) => {
      for (let i = 0; i < road.count; i++) if (road.pos.a[i * 3] === x && road.col.a[i * 4 + 3] === COURSES * 16 + 2 && road.col.a[i * 4 + 1] === 32) return road.col.a[i * 4 + 2];
      throw new Error(`No brick street at ${x}`);
    };
    expect(at(60)).toBeGreaterThan(at(20));
  });
});

describe('the ground', () => {
  it('lays a street on a hillside level from side to side', () => {
    // The land climbs by 12 in 100 to the east, and the street runs north.
    const slope = heights((X) => 50 + (X * TILES - TX) * SIZE * 0.12), at = 2048 * (SIZE / 4096);
    const bare = terrainOf(alone(mapTile(null, null)), TX, TY, SIZE, N, slope, 0).g, laid = terrainOf(alone(mapTile([[2048, -64], [2048, 4160]], null)), TX, TY, SIZE, N, slope, 0).g;
    const tilt = (g: Ground) => Math.abs(g.height(at + 7, 800) - g.height(at - 7, 800)) / 14;
    expect(tilt(bare)).toBeGreaterThan(0.11);
    expect(tilt(laid)).toBeLessThan(0.02);
    expect(laid.height(at + 300, 800)).toBeCloseTo(bare.height(at + 300, 800), 1);
  });
  it('gives two neighbours the same heights along their edge', () => {
    const rough = heights((X, Y) => 20 + 9 * Math.sin(X * 9e5) + 7 * Math.cos(Y * 7e5));
    // The water of the right tile comes close to the edge; its street runs on into the left one.
    const left = mapTile([[0, 1000], [4160, 1400]], null), right = mapTile([[-64, 1394], [4096, 1900]], [[60, 2000], [900, 2000], [900, 3000], [60, 3000]]);
    const a = terrainOf([NONE, NONE, NONE, NONE, left, right, NONE, NONE, NONE], TX, TY, SIZE, N, rough, 0).g, b = terrainOf([NONE, NONE, NONE, left, right, NONE, NONE, NONE, NONE], TX + 1, TY, SIZE, N, rough, 0).g;
    for (let j = 0; j <= N; j++) expect(Math.abs(a.h[j * (N + 1) + N] - b.h[j * (N + 1)])).toBeLessThan(1e-3);
  });
  it('keeps a quay above its water and brings a natural shore down to it', () => {
    const river = [[1500, -64], [2500, -64], [2500, 4160], [1500, 4160]], k = SIZE / 4096, land = heights((X) => { const x = (X * TILES - TX) * 4096; return x > 1500 && x < 2500 ? 10 : 13; });
    const make = (street: number[][] | null) => { const t = terrainOf(alone(mapTile(street, river)), TX, TY, SIZE, N, land, 0), m = new Mask(SIZE); m.fill([river.flatMap(([x, y]) => [x * k, y * k])], WATER); cutShore(t, m); return t; };
    const town = make([[1440, -64], [1440, 4160]]), wild = make(null);
    expect(town.g.height(1490 * k, 800) - levelAt(town, 1510 * k, 800)).toBeGreaterThan(1);
    const over = (x: number) => wild.g.height(x * k, 800) - levelAt(wild, 1510 * k, 800);
    expect(over(1470)).toBeGreaterThan(0);
    // Three metres in 24: the last corner of the grid on land is one cell away from the water, the point asked for a little further.
    expect(over(1470)).toBeLessThan(0.1 + (SIZE / N) * 1.1 * (3 / 24));
    expect(over(1380)).toBeGreaterThan(over(1470) + 0.8);
    expect(wild.g.dry.size).toBeGreaterThan(0);
    expect(town.g.dry.size).toBeGreaterThan(0);
    // The water itself is flat.
    const s: Surf = waterOf(town, [0, 0]), ys = [...Array(s.count)].map((_, i) => s.pos.a[i * 3 + 1]);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.6);
  });
});
