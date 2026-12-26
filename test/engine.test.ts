import { describe, expect, it } from 'vitest';
import { mercX, mercY, originAt, tileAt, tileCorner, tileSize, TILES, toLatLon, toLocal } from '../src/shared/geo';
import { regionFor } from '../src/shared/region';
import { approach } from '../src/approach';
import type { World } from '../src/world';
import { crossing, pickStart } from '../src/shared/start';
import type { Road } from '../src/shared/types';
import { CITIES, readHash, writeHash } from '../src/places';
import { inRing, polygons } from '../src/worker/rings';
import { cut, Ground, gridHeight, HOUSE, Mask, ROAD, Surf, WOOD } from '../src/worker/geom';
import { despike } from '../src/worker/horizon';
import { decodePng } from '../src/worker/png';
import { findCrossings, lineOf, Names, plant, roadways, underRail } from '../src/worker/streets';
import { afloat, BridgeNet, clipLine, connected, deckOver, EXT, finer, hangs, lengths, touching, type Way } from '../src/worker/ways';

const way = (p: number[], more: Partial<Way> = {}): Way => ({ p, rank: 3, half: 4, oneway: 0, bridge: false, dirt: false, tram: false, steps: false, ...more });
const area = (p: number[]) => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return Math.abs(a / 2); };

describe('where things are', () => {
  it('goes from the globe to metres and back', () => {
    for (const { lat, lon } of CITIES) {
      const o = originAt(lat, lon), [x, z] = toLocal(o, lat + 0.01, lon - 0.013), [a, b] = toLatLon(o, x, z);
      expect(a).toBeCloseTo(lat + 0.01, 7);
      expect(b).toBeCloseTo(lon - 0.013, 7);
      expect(z).toBeLessThan(0); // north is -z
      expect(x).toBeLessThan(0); // west is -x
    }
  });
  it('has true metres near the start', () => {
    const o = originAt(47.6, -122.33), [, z] = toLocal(o, 47.609, -122.33);
    expect(-z).toBeGreaterThan(995);
    expect(-z).toBeLessThan(1007);
  });
  it('finds the tile that holds a point', () => {
    const o = originAt(-33.92, 18.42), [tx, ty] = tileAt(o, 700, -350), [x, z] = tileCorner(o, tx, ty), size = tileSize(o);
    expect(700 - x).toBeGreaterThanOrEqual(0);
    expect(700 - x).toBeLessThan(size);
    expect(-350 - z).toBeGreaterThanOrEqual(0);
    expect(-350 - z).toBeLessThan(size);
  });
  it('drives on the left where people do', () => {
    expect(regionFor(51.5, -0.1, 'gb').left).toBe(true);
    expect(regionFor(35.6, 139.7, 'jp').left).toBe(true);
    expect(regionFor(47.6, -122.3, 'us').left).toBe(false);
    expect(regionFor(48.8, 2.3, 'fr').left).toBe(false);
  });
});

describe('links', () => {
  it('reads what it writes', () => {
    const p = { name: 'São Paulo, Centro', lat: -23.55052, lon: -46.63331, cc: 'br', look: 90 };
    expect(readHash(writeHash(p))).toEqual(p);
  });
  it('does without a direction or a name', () => {
    expect(readHash('#1.5,2.5')).toEqual({ name: 'Somewhere', lat: 1.5, lon: 2.5, cc: '', look: undefined });
  });
  it('turns away links that are not places', () => {
    for (const bad of ['', '#', '#hello', '#91,0', '#0,181', '#1', '#%zz']) expect(readHash(bad)).toBeNull();
  });
});

describe('height pictures', () => {
  const png = async (w: number, h: number, rows: number[][]) => {
    const big = (v: number) => [v >>> 24, (v >> 16) & 255, (v >> 8) & 255, v & 255];
    const chunk = (type: string, data: number[]) => [...big(data.length), ...[...type].map((c) => c.charCodeAt(0)), ...data, 0, 0, 0, 0];
    const packed = await new Response(new Blob([Uint8Array.from(rows.flat())]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer();
    return Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, ...chunk('IHDR', [...big(w), ...big(h), 8, 2, 0, 0, 0]), ...chunk('IDAT', [...new Uint8Array(packed)]), ...chunk('IEND', [])]).buffer;
  };
  it('undoes all five row filters', async () => {
    const want = [[10, 20, 30, 40, 50, 60], [11, 22, 33, 44, 55, 66], [9, 8, 7, 200, 210, 220], [1, 2, 3, 4, 5, 6], [250, 0, 5, 3, 255, 128]];
    const rows = want.map((r, y) => [y, ...r.map((v, x) => {
      const a = x >= 3 ? r[x - 3] : 0, u = y ? want[y - 1][x] : 0, c = x >= 3 && y ? want[y - 1][x - 3] : 0, q = a + u - c;
      const best = Math.abs(q - a) <= Math.abs(q - u) && Math.abs(q - a) <= Math.abs(q - c) ? a : Math.abs(q - u) <= Math.abs(q - c) ? u : c;
      return (v - [0, a, u, (a + u) >> 1, best][y]) & 255;
    })]);
    const out = await decodePng(await png(2, 5, rows));
    expect([out.w, out.h, out.ch]).toEqual([2, 5, 3]);
    expect([...out.px]).toEqual(want.flat());
  });
  it('says no to what it cannot read', async () => {
    const b = await png(1, 1, [[0, 1, 2, 3]]);
    new Uint8Array(b)[24] = 16; // 16 bits a channel
    await expect(decodePng(b)).rejects.toThrow('unsupported');
  });
});

describe('ground', () => {
  const n = 8, size = 80, h = new Float32Array((n + 1) ** 2).map((_, i) => Math.sin(i * 1.7) * 6 + (i % (n + 1)) * 1.3), g = new Ground(n, size, h);

  it('meets the grid at its corners', () => {
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) expect(gridHeight(h, n, i, j)).toBeCloseTo(h[j * (n + 1) + i], 5);
  });
  it('lays a road exactly on the hills, without losing any of it', () => {
    const road = [12.3, 5.1, 66.2, 41.7, 61.9, 49.3, 8.8, 13.6], s = new Surf();
    g.drape(s, road, 0, 0, 0.05);
    const m = s.mesh()!;
    let sum = 0;
    for (let i = 0; i < m.idx.length; i += 3) {
      const [a, b, c] = [m.idx[i], m.idx[i + 1], m.idx[i + 2]].map((k) => [m.pos[k * 3], m.pos[k * 3 + 1], m.pos[k * 3 + 2]]);
      const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      expect(up).toBeGreaterThan(-1e-3); // faces the sky
      sum += up / 2;
      // The middle of every triangle lies on the ground too, not only its corners.
      const x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3, z = (a[2] + b[2] + c[2]) / 3;
      expect(y - g.height(x, z)).toBeCloseTo(0.05, 3);
    }
    expect(sum).toBeCloseTo(area(road), 1);
  });
  it('faces the sky whichever way the shape was drawn', () => {
    for (const p of [[10, 10, 30, 10, 30, 30, 10, 30], [10, 30, 30, 30, 30, 10, 10, 10]]) {
      const s = new Surf(); g.drape(s, p, 0, 0, 0);
      const m = s.mesh()!, at = (k: number) => [m.pos[k * 3], m.pos[k * 3 + 2]];
      let sum = 0;
      for (let i = 0; i < m.idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => at(m.idx[i + k])); sum += ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])) / 2; }
      expect(sum).toBeCloseTo(400, 3); // 20 by 20 metres, all of it facing up
    }
  });
  it('cuts shapes in two that add up', () => {
    const p = [0, 0, 10, 2, 8, 9, 1, 7];
    expect(area(cut(p, 1, 0.3, -5)) + area(cut(p, -1, -0.3, 5))).toBeCloseTo(area(p), 6);
  });
  it('remembers what covers each spot', () => {
    const m = new Mask(80);
    m.fill([[10, 10, 40, 10, 40, 40, 10, 40], [20, 20, 30, 20, 30, 30, 20, 30]], HOUSE);
    m.disc(60, 60, 5, ROAD);
    expect([m.at(15, 15), m.at(25, 25), m.at(60, 62), m.at(70, 60), m.at(-1, 5)]).toEqual([HOUSE, 0, ROAD, 0, 0]);
  });
});

describe('buildings', () => {
  const ring = (...p: number[]) => { const o = []; for (let i = 0; i < p.length; i += 2) o.push({ x: p[i], y: p[i + 1] }); return o; };
  it('splits a feature that packs many buildings, and keeps their courtyards', () => {
    const out = polygons([ring(0, 0, 10, 0, 10, 10, 0, 10, 0, 0), ring(3, 3, 3, 6, 6, 6, 6, 3, 3, 3), ring(20, 0, 30, 0, 30, 10, 20, 10, 20, 0)], 2);
    expect(out.map((p) => p.length)).toEqual([2, 1]);
    expect(out[1][0]).toEqual([40, 0, 60, 0, 60, 20, 40, 20]);
  });
  it('knows inside from outside', () => {
    const L = [0, 0, 10, 0, 10, 4, 4, 4, 4, 10, 0, 10];
    expect([inRing(L, 2, 8), inRing(L, 8, 2), inRing(L, 8, 8)]).toEqual([true, true, false]);
  });
});

describe('streets', () => {
  it('names an alley at the junction without a post, but not midblock or under a through street', () => {
    const names = new Names([
      { name: 'Main', road: 'street', pts: new Float32Array([0, 0, 100, 0]) },
      { name: 'Lane', road: 'service', pts: new Float32Array([20, -20, 20, 20]) },
      { name: 'Bridge', road: 'street', pts: new Float32Array([80, -20, 80, 20]) },
    ]);
    expect(names.junction(21, 2, 'Main')).toBe('Lane');
    expect(names.junction(50, 0, 'Main')).toBe('');
    expect(names.junction(80, 0, 'Main')).toBe('');
  });
  it('cuts a street at the edge of a tile', () => {
    expect(clipLine([-5, 5, 15, 5], 0, 0, 10, 10)).toEqual([[0, 5, 10, 5]]);
    expect(clipLine([-5, -5, -1, 20], 0, 0, 10, 10)).toEqual([]);
    expect(clipLine([2, 2, 2, 20, 8, 20, 8, 2], 0, 0, 10, 10)).toEqual([[2, 2, 2, 10], [8, 10, 8, 2]]);
  });
  it('adds points without changing the length', () => {
    const p = [0, 0, 30, 40, 30, 45], q = finer(p, 7);
    expect(lengths(q).at(-1)).toBeCloseTo(55, 6);
    expect(Math.max(...lengths(q).map((v, i, a) => (i ? v - a[i - 1] : 0)))).toBeLessThanOrEqual(7);
  });
  it('finds where two streets cross', () => {
    const a = lineOf(way([0, 50, 100, 50]), 1), b = lineOf(way([40, 0, 40, 100], { half: 6 }), 1);
    findCrossings([a, b]);
    expect(a.cross).toHaveLength(1);
    expect(a.cross[0]).toMatchObject({ half: 6, other: 1 });
    expect(a.cross[0].s).toBeCloseTo(40);
    expect(b.cross[0].s).toBeCloseTo(50);
  });
  it('does not take a bend for a crossing', () => {
    const a = lineOf(way([0, 0, 50, 0]), 1), b = lineOf(way([50, 0, 100, 12]), 1);
    findCrossings([a, b]);
    expect(a.cross).toHaveLength(0);
  });
  it('leaves a way past a row of columns that shifts across the street', () => {
    const l = lineOf(way([0, 50, 100, 50], { oneway: 1, half: 5.2 }), 1);
    underRail([l], [[20, 47, 50, 50, 80, 54]], 0, 0, 100);
    expect(l.pass).toEqual([2, 2]);
  });
  it('knows when the edge of one street lies in the roadway of another', () => {
    // Two carriageways side by side, 9 m from middle to middle, each 8 m wide.
    const a = lineOf(way([0, 50, 100, 50]), 1), b = lineOf(way([0, 59, 100, 59]), 1), taken = roadways([a, b]);
    const south = taken(a, 50, 6) ? 6 : -6;
    expect(taken(a, 50, south)).toBe(true);
    expect(taken(a, 50, -south)).toBe(false);
    expect(taken(a, 50, 0)).toBe(false);
  });
  it('keeps a lamp out of the bend of its own street', () => {
    const a = lineOf(way([0, 50, 50, 50, 50, 100]), 1), held = roadways([a], true);
    expect(held(a, 48, 4.45)).toBe(true);
    expect(held(a, 48, -4.45)).toBe(false);
    expect(held(a, 25, 4.45)).toBe(false);
  });
  it('takes a street that goes on under another number for the same street', () => {
    const a = lineOf(way([0, 50, 50, 50]), 1), b = lineOf(way([50, 50, 100, 50]), 1), taken = roadways([a, b]);
    for (const s of [40, 49, 50]) expect(taken(a, s, 0)).toBe(false);
  });
  it('counts driveways only when asked to', () => {
    const a = lineOf(way([0, 50, 100, 50]), 1), b = lineOf(way([50, 50, 50, 100], { rank: 1, half: 2 }), 1), taken = roadways([a, b]);
    expect(taken(a, 50, 5) || taken(a, 50, -5)).toBe(true);
    expect(taken(a, 50, 5, 0, 2) || taken(a, 50, -5, 0, 2)).toBe(false);
  });
  it('finds the far edge of a wide sidewalk in the next cell', () => {
    const a = lineOf(way([0, 50, 100, 50]), 1), b = lineOf(way([0, 61, 100, 61]), 1);
    b.walk = 6;
    const taken = roadways([a, b]);
    expect(taken(a, 45, 0, 1)).toBe(false);
    expect(taken(a, 45, 0, 1, 1, true)).toBe(true);
  });
});

describe('bridges', () => {
  it('starts and ends on land and stays above the water between', () => {
    const land = (x: number) => (x < 20 || x > 380 ? 12 : 0), net = new BridgeNet([way([0, 0, 200, 0], { bridge: true }), way([200, 0, 400, 0], { bridge: true })], 1, land, () => false);
    expect(net.height(0, 0, 12)).toBeCloseTo(12, 1);
    expect(net.height(1, 200, 12)).toBeCloseTo(12, 1);
    for (let s = 20; s <= 200; s += 10) expect(net.height(0, s, land(s))).toBeGreaterThan(4);
  });
  it('has no step where two pieces meet', () => {
    const net = new BridgeNet([way([0, 0, 150, 0], { bridge: true }), way([150, 0, 260, 60], { bridge: true }), way([150, 0, 240, -80], { bridge: true })], 1, (x) => x * 0.05, () => false);
    const end = net.height(0, 150, 7.5);
    expect(net.height(1, 0, 7.5)).toBeCloseTo(end, 5);
    expect(net.height(2, 0, 7.5)).toBeCloseTo(end, 5);
  });
  it('follows a bridge over every edge of a tile', () => {
    expect(touching(EXT * 5, 100)).toEqual(expect.arrayContaining(['4/0', '5/0']));
    expect(touching(100, EXT * 7)).toEqual(expect.arrayContaining(['0/6', '0/7']));
    expect(touching(EXT * 5 + 900, EXT * 7 + 900)).toEqual(['5/7']);
  });
  it('keeps what hangs together and leaves out the rest', () => {
    const own = way([0, 0, 100, 0]), next = way([100, 0, 200, 0]), ramp = way([150, 0, 150, 90]), other = way([0, 500, 100, 500]);
    expect(connected([own, other, ramp, next], 1)).toEqual([own, ramp, next]);
  });
  it('lets a floating bridge float, and only that one', () => {
    const size = EXT * TILES, at = (lat: number, lon: number) => afloat(mercX(lon) * size, mercY(lat) * size, 0.4);
    expect(at(47.6405, -122.26)).toBe(1);
    expect(at(47.65, -122.26)).toBe(0);
    expect(at(40.706, -73.997)).toBe(0);
  });
  it('knows which decks hang high between two towers', () => {
    const size = EXT * TILES, x = (lon: number) => mercX(lon) * size, y = (lat: number) => mercY(lat) * size, k = 0.4;
    const middle: [number, number] = [x(-73.996344), y(40.7056865)], shore: [number, number] = [x(-74.0021), y(40.71032)], street: [number, number] = [x(-73.99), y(40.72)];
    expect([deckOver(...middle, k), hangs(...middle, k)]).toEqual([41, true]);
    expect(deckOver(...shore, k)).toBeGreaterThan(6);
    expect(deckOver(...shore, k)).toBeLessThan(41);
    expect(hangs(...shore, k)).toBe(false);
    expect([deckOver(...street, k), hangs(...street, k)]).toEqual([6, false]);
  });
  it('climbs to a high deck and comes down again on the other side', () => {
    const net = new BridgeNet([way([0, 0, 1000, 0], { bridge: true }), way([1000, 0, 2000, 0], { bridge: true })], 1, () => 0, () => false, (x) => (x > 700 && x < 1300 ? 41 : 6));
    expect(net.height(0, 0, 0)).toBeCloseTo(0, 1);
    expect(net.height(0, 1000, 0, 41)).toBeCloseTo(41, 1);
    expect(net.height(1, 1000, 0)).toBeCloseTo(0, 1);
  });
});

describe('the start', () => {
  const road = (pts: number[], more: Partial<Road> = {}): Road => ({ pts: new Float32Array(pts), rank: 2, half: 4, walk: 2, verge: 0, oneway: 0, bridge: false, ...more });
  it('follows the chosen street through the same crossing on either level', () => {
    const ways = [road([-10, 6, 0, 10, 8, 0], { bridge: true }), road([0, 1, 10, 0, 1, -10], { rank: 7 })];
    expect([0, Math.PI / 2].map(yaw => crossing(ways, 0, 0, yaw)?.level)).toEqual([1, 7]);
  });
  it('takes a street rather than a nearer footpath, bridge or motorway', () => {
    const street = road([-100, 0, 30, 100, 0, 30]);
    const at = pickStart([road([-100, 0, 1, 100, 0, 1], { rank: 0 }), road([-100, 9, 2, 100, 9, 2], { bridge: true }), road([-100, 0, 3, 100, 0, 3], { rank: 7 }), street], 0, 0, false)!;
    expect(Math.abs(at.z - 30)).toBeLessThan(4);
  });
  it('faces the school from its postal street, even with a nearer street behind it', () => {
    const data = { lod: 0, roads: [-12, 29].map((z) => road([-20, 0, z, 20, 0, z])), solid: [-10, -5, 10, -5, 10, 5, -10, 5], firm: 8, shops: [], emblems: [] };
    const t = { data, names: { at: (_: number, z: number) => z > 0 ? 'Main' : 'Back' } }, no = () => false, zero = () => 0;
    const w = { around: () => [t], tile: () => t, indoors: no, onPier: no, walkway: () => undefined, wet: no, onField: no, floor: () => ({ y: 0 }), land: zero, rise: zero, push: zero, between: zero } as unknown as World;
    const at = approach(w, 0, 0, { name: 'School', lat: 0, lon: 0, kind: 'Address', site: { street: 'Main', shop: false } })!;
    expect(at.z).toBeGreaterThan(20);
    expect(Math.cos(at.look)).toBeCloseTo(1);
  });
  it('takes the footpath where there are no streets', () => expect(pickStart([road([-100, 0, 8, 100, 0, 8], { rank: 0, half: 1.4 })], 0, 0, false)!.z).toBeCloseTo(8));
  it('looks the way that was asked for, on the proper side', () => {
    const r = [road([-100, 0, 0, 100, 0, 0], { half: 6 })];
    const east = pickStart(r, 0, 0, false, Math.PI / 2)!, west = pickStart(r, 0, 0, false, -Math.PI / 2)!, left = pickStart(r, 0, 0, true, Math.PI / 2)!;
    expect(Math.sin(east.yaw)).toBeCloseTo(1); expect(Math.sin(west.yaw)).toBeCloseTo(-1);
    expect(east.z).toBeGreaterThan(1); expect(west.z).toBeLessThan(-1); expect(left.z).toBeLessThan(-1);
  });
  it('says so when there is nothing', () => expect(pickStart([], 0, 0, false)).toBeNull());
});

describe('land and trees', () => {
  it('takes out a false needle but leaves a real mountain', () => {
    const n = 8, flat = new Float32Array(81).fill(-90), real = new Float32Array(81).map((_, i) => 3000 - 500 * Math.hypot((i % 9) - 4, Math.floor(i / 9) - 4));
    flat[40] = 500;
    despike(flat, n); expect(flat[40]).toBe(-90);
    const top = real[40]; despike(real, n); expect(real[40]).toBe(top);
  });
  it('spreads the trees of a large forest over the whole tile', () => {
    const size = 1600, mask = new Mask(size), g = new Ground(2, size, new Float32Array(9)), out: number[] = [];
    mask.fill([[0, 0, size, 0, size, size, 0, size]], WOOD);
    plant(g, mask, regionFor(47.6, -122.3, 'us'), out, 0, 0, 5);
    const z = out.filter((_, i) => i % 6 === 2), half = z.filter((v) => v > size / 2).length;
    expect(z.length).toBeGreaterThan(5000); expect(z.length).toBeLessThan(10000);
    expect(half / z.length).toBeCloseTo(0.5, 1);
  });
});
