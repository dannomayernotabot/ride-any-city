import { describe, expect, it } from 'vitest';
import { fits, join, suggest } from '../src/cities';
import { TILES } from '../src/shared/geo';
import { Ground, Mask, Surf, WATER } from '../src/worker/geom';
import { type Elevation, Patch, withoutRoofs } from '../src/worker/sources';
import { strand } from '../src/worker/shore';
import { cutShore, type Lake, levelAt, terrainOf, waterOf } from '../src/worker/terrain';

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
  // A sea whose shore runs across the tile at a slant.
  const k = SIZE / 4096, slant = [[-64, 1500], [4160, 2700], [4160, 4160], [-64, 4160]], shoreAt = (x: number) => 1500 * k + (x + 64 * k) * (1200 / 4224);
  const coast = () => {
    const t = terrainOf(alone(mapTile(null, slant, 'ocean')), TX, TY, SIZE, N, heights((_, Y) => ((Y * TILES - TY) * 4096 > 2700 ? 0 : 3)), 0), m = new Mask(SIZE), sea: Lake = { rings: [slant.flatMap(([x, y]) => [x * k, y * k])], sea: true, muddy: false, small: false };
    m.fill(sea.rings, WATER); cutShore(t, m, [sea]);
    return { t, m, sea };
  };
  it('cuts a slanting shore as a straight line, not as steps', () => {
    const { t } = coast();
    let seen = 0;
    for (const parts of t.g.dry.values()) for (const p of parts) for (let i = 0; i < p.length; i += 2) {
      const off = p[i + 1] - shoreAt(p[i]);
      expect(off).toBeLessThan(0.03);
      if (off > -0.03) seen++;
    }
    expect(seen).toBeGreaterThan(500);
  });
  it('carries the sand of a beach on to the water, and leaves other shores alone', () => {
    const { t, m, sea } = coast(), all: number[][] = [], wide: number[] = [];
    // The beach ends six metres before the water, and there is none in the east.
    strand(t, [sea], m, (x, z) => x < 800 && z < shoreAt(x) - 6, (p, far) => { all.push(p); wide.push(...far); });
    expect(Math.max(...wide)).toBeGreaterThan(6);
    const xs = all.flatMap((p) => [p[0], p[2], p[4]]);
    expect(Math.min(...xs)).toBeLessThan(5);
    expect(Math.max(...xs)).toBeGreaterThan(790);
    expect(Math.max(...xs)).toBeLessThan(810);
    for (const p of all) for (let i = 0; i < 6; i += 2) expect(Math.abs(p[i + 1] - shoreAt(p[i]))).toBeLessThan(9);
  });
});
