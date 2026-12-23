import { describe, expect, it } from 'vitest';
import { originAt, tileAt, tileCorner, tileSize, toLatLon, toLocal } from '../src/shared/geo';
import { regionFor } from '../src/shared/region';
import { CITIES, readHash, writeHash } from '../src/places';
import { inRing, polygons } from '../src/worker/buildings';
import { cut, Ground, gridHeight, HOUSE, Mask, ROAD, Surf } from '../src/worker/geom';
import { decodePng } from '../src/worker/png';
import { findCrossings, lineOf } from '../src/worker/streets';
import { BridgeNet, clipLine, finer, lengths, type Way } from '../src/worker/ways';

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
});
