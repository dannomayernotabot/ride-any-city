import type { VectorTile } from '@mapbox/vector-tile';
import { expect, it } from 'vitest';
import { TILES } from '../src/shared/geo';
import { regionFor } from '../src/shared/region';
import { gradeBanks } from '../src/worker/embankments';
import { Ground, Mask, Surf } from '../src/worker/geom';
import { planBridges } from '../src/worker/levels';
import type { Elevation, MapTiles } from '../src/worker/sources';
import { buildSpans } from '../src/worker/spans';
import { EXT } from '../src/worker/ways';

it('carries both sidewalks over the cutting even when one runs backwards', async () => {
  const ways: { p: number[]; kind: string; bridge: boolean }[] = [];
  const add = (kind: string, p: number[], bridge = false) => ways.push({ kind, p, bridge });
  for (const y of [500, 510, 490, 525]) {
    const kind = y === 500 ? 'tertiary' : 'path';
    add(kind, [400, y, 500, y]);
    add(kind, y === 490 ? [600, y, 500, y] : [500, y, 600, y], true);
    add(kind, [600, y, 700, y]);
  }
  for (const x of [512, 535, 565, 588]) add('motorway', [x, 350, x, 650]);
  add('tertiary', [492, 500, 492, 610]);
  add('tertiary', [492, 390, 492, 500]);
  add('minor', [608, 390, 608, 500]);
  const feature = (i: number) => {
    const { kind, bridge, p } = ways[i];
    return { type: 2, properties: { class: kind, oneway: +(kind === 'motorway'), ...(bridge && { brunnel: 'bridge', layer: 1 }) }, loadGeometry: () => [[{ x: p[0] * 2, y: p[1] * 2 }, { x: p[2] * 2, y: p[3] * 2 }]] };
  };
  const tile = { layers: { transportation: { extent: EXT, length: ways.length, feature } } } as unknown as VectorTile;
  const elev = { need: async () => true, at: () => 0 } as unknown as Elevation;
  const plan = await planBridges(0, 0, 0.5, {} as MapTiles, elev, Array.from({ length: 9 }, (_, n) => n === 4 ? tile : null), [], () => {});
  const g = new Ground(128, EXT / 2, new Float32Array(129 ** 2)), land = (x: number, y: number) => g.height(x / 2, y / 2);
  plan.raise(g);
  g.h.fill(0); // Levelling the freeway reaches past its kerbs on the coarse ground grid.
  const spans = plan.finish(land, land, () => false);
  const road = spans.find((w) => w.rank === 3)!;
  const walk = spans.find((w) => w.p[1] === 980)!, other = spans.find((w) => w.p[1] === 1050)!;
  expect(road.approaches?.filter((w) => !w.rank)).toHaveLength(4);
  // All three approaches must be flat by the near kerb, even on the reversed walk.
  for (const w of road.approaches!) if (!w.transverse) {
    const turn = road.approaches!.find((a) => a.transverse && Math.abs(a.p[0] - w.p[0]) < 20)!;
    expect(Math.abs(w.p[2] - turn.p[0]) / 2).toBeGreaterThan(turn.half);
    expect(w.y![1]).toBeCloseTo(turn.y![0]);
    expect(w.y![2]).toBeCloseTo(turn.y![0]);
  }
  expect(walk.y![0]).toBeCloseTo(road.y!.at(-1)! + 0.14);
  expect(walk.y!.at(-1)).toBeCloseTo(road.y![0] + 0.14);
  for (const w of spans) if (w !== other) {
    for (let i = 2; i < w.p.length; i += 2) {
      const run = Math.hypot(w.p[i] - w.p[i - 2], w.p[i + 1] - w.p[i - 1]) / 2;
      expect(Math.abs(w.y![i / 2] - w.y![i / 2 - 1])).toBeLessThan(run * 0.09);
    }
  }
  expect(other.crossing).toBeUndefined();
  expect(g.height(512, 500)).toBe(0);
  const { joints } = buildSpans(spans, { tx: 0, ty: 0, k: 0.5, ground: g, below: () => 0, mask: new Mask(g.size), lines: [], occupied: () => false,
    region: regionFor(0, 0), near: false, deck: new Surf(), roof: new Surf(), mark: new Surf() });
  // Starting on a service drive is different from riding up to it from the ground.
  expect(joints.filter((j) => j.raised)).toHaveLength(road.approaches!.length);
  expect(joints.some((j) => j.raised && j.pts[0] === 492 && j.pts[2] === 500)).toBe(true);
  expect(joints.some((j) => j.raised && j.pts[0] > 500 && j.pts[0] < 600)).toBe(false);
});

it('keeps a level street above a measured freeway cut without building a hill on either side', async () => {
  const ways = [[400, 500, 500, 500], [500, 500, 560, 500], [560, 500, 660, 500], [530, 300, 530, 700],
    [400, 488, 508, 488], [552, 488, 508, 488], [552, 488, 660, 482], [400, 480, 508, 480]];
  const feature = (i: number) => {
    const [x, y, u, v] = ways[i];
    return { type: 2, properties: { class: i === 3 ? 'motorway' : i > 3 ? 'path' : 'secondary', ...((i === 1 || i === 5) && { brunnel: 'bridge', layer: 1 }) },
      loadGeometry: () => [[{ x, y }, { x: u, y: v }]] };
  };
  const tile = { layers: { transportation: { extent: EXT, length: ways.length, feature } } } as unknown as VectorTile;
  // The coarse reading averages the banks into the cut.
  const at = (x: number, _: number, sigma: number) => sigma > 1 ? 3 : Math.abs(x * EXT * TILES - 530) < 30 ? 0 : 6;
  const elev = { need: async () => true, at } as unknown as Elevation;
  const plan = await planBridges(0, 0, 1, {} as MapTiles, elev, Array.from({ length: 9 }, (_, i) => i === 4 ? tile : null), [], () => {});
  const g = new Ground(128, EXT, new Float32Array(129 ** 2).fill(3)), land = (x: number, z: number) => g.height(x, z);
  plan.raise(g);
  expect(plan.cut?.(530, 500, 3)).toBe(0);
  const spans = plan.finish(land, land, () => false, {
    road: (x, _z, _pad, least) => least === 2 && Math.abs(x - 530) >= 30, fill: x => +(Math.abs(x - 530) > 26),
  });
  for (const x of [470, 490, 570, 590]) expect(land(x, 500)).toBeCloseTo(6);
  expect(land(530, 500)).toBe(3);
  // Keep the reversed sidewalk connected at both ends without lifting the unrelated path.
  const walks = spans.flatMap(w => w.approaches ?? []).filter(w => !w.rank).sort((a, b) => a.p[0] - b.p[0]);
  expect(walks.map(w => w.p)).toEqual([[508, 488, 500, 488], [552, 488, 560, 488]]);
  for (const w of walks) expect(w.y).toEqual([6, 6]);
});

it('paves both sides of a shared grid edge at the height the rider feels', () => {
  const g = new Ground(2, 12, new Float32Array(9));
  g.refine(3, new Map([[7 + 3, 4]])); // x = 6, z = 2 on the finer grid
  g.h.fill(1); g.resetSlopes();
  expect(g.height(6, 2)).toBe(4);
  expect(g.height(6, 6)).toBe(1);
  for (const x of [0, 6]) {
    const s = new Surf();
    g.drape(s, [x, 0, x, 6, x + 6, 6, x + 6, 0], 0, 0, 0);
    expect(s.pos.a.some((v, i) => i % 3 === 1 && v === 4)).toBe(true);
  }
});

it('keeps a raised tile edge out of the next row of ground squares', () => {
  const g = new Ground(2, 12, new Float32Array(9));
  g.refine(3, new Map([[7 + 6, 4]]));
  expect(g.height(12, 2)).toBe(4);
  expect([...g.split!]).toEqual([0, 1, 0, 0]);
});

it('leaves headroom for a trail just inside the end of a road bridge', async () => {
  for (const tags of [{ brunnel: 'tunnel' }, { layer: -1 }, { layer: -1, subclass: 'footway' }, { brunnel: 'tunnel', subclass: 'footway', bicycle: 'yes' }]) {
    const paths = [[400, 500, 500, 500], [500, 500, 600, 500], [600, 500, 700, 500], [597, 490, 597, 510]];
    const feature = (i: number) => {
      const p = paths[i], properties = i === 3 ? { class: 'path', ...tags } : { class: 'secondary', ...(i === 1 && { brunnel: 'bridge' }) };
      return { type: 2, properties, loadGeometry: () => [[{ x: p[0] * 2, y: p[1] * 2 }, { x: p[2] * 2, y: p[3] * 2 }]] };
    };
    const tile = { layers: { transportation: { extent: EXT, length: 4, feature } } } as unknown as VectorTile;
    const elev = { need: async () => true, at: () => 0 } as unknown as Elevation;
    const plan = await planBridges(0, 0, 0.5, {} as MapTiles, elev, Array.from({ length: 9 }, (_, n) => n === 4 ? tile : null), [], () => {});
    const g = new Ground(128, EXT / 2, new Float32Array(129 ** 2)), land = (x: number, y: number) => g.height(x / 2, y / 2);
    plan.raise(g);
    const road = plan.finish(land, land, () => false).find(w => w.rank === 4 && !w.bank)!;
    if (tags.brunnel) expect(plan.tunnels).toHaveLength(1);
    if (tags.subclass === 'footway' && !tags.bicycle) {
      expect(g.fine).toBeUndefined();
      continue;
    }
    expect(gradeBanks(g, () => false, null)).toBe(g);
    for (const x of [596, 597, 598]) for (const z of [494, 500, 506]) expect(road.y!.at(-1)! - g.height(x, z)).toBeGreaterThan(2.4);
  }
});

it('carries both mapped and inferred spans over a short street tunnel', async () => {
  const ways = [
    ['tertiary', [300, 500, 480, 500]], ['tertiary', [480, 500, 520, 500], 'tunnel'],
    ['tertiary', [520, 500, 700, 500]], ['rail', [490, 250, 490, 488]],
    ['rail', [490, 488, 490, 512], 'bridge'], ['rail', [490, 512, 490, 750]],
    ['rail', [510, 250, 510, 750]], ['rail', [600, 250, 600, 750]],
    ['transit', [500, 250, 500, 750], undefined, 'tram'],
  ] as const;
  const feature = (i: number) => {
    const [kind, p, brunnel, subclass] = ways[i];
    return { type: 2, properties: { class: kind, subclass, brunnel, layer: brunnel === 'bridge' ? 1 : undefined },
      loadGeometry: () => [[{ x: p[0] * 2, y: p[1] * 2 }, { x: p[2] * 2, y: p[3] * 2 }]] };
  };
  const tile = { layers: { transportation: { extent: EXT, length: ways.length, feature } } } as unknown as VectorTile;
  const elev = { need: async () => true, at: () => 0 } as unknown as Elevation;
  const plan = await planBridges(0, 0, .5, {} as MapTiles, elev, Array.from({ length: 9 }, (_, i) => i === 4 ? tile : null), [], () => {});
  expect(plan.tunnels).toHaveLength(1);
  const spans = plan.finish(() => 0, () => 0, () => false).filter(w => !w.bank);
  expect(spans).toHaveLength(2);
  for (const w of spans) expect(Math.min(...w.y!)).toBeGreaterThan(4);
  expect(plan.tracks?.filter(w => w.p[1] < 1000 && w.p[3] > 1000).map(w => w.p[0])).toEqual([1200, 1000]);
});
