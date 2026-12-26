import { describe, expect, it } from 'vitest';
import { promenade, Streets } from '../src/scene/streets';
import { channel } from '../src/worker/channel';
import { GRANITE, Ground, Mask, Surf, WATER } from '../src/worker/geom';
import { Trim } from '../src/worker/trim';
import { World } from '../src/world';

// Two streets share a rough survey. The waterway and the two walks continue beyond the tile.
function reach({ kind = 'river', half = 4, banks = [-1, -1], length = 270, east = 0, near = true, reverse = false, crossings = false, room = 20, span = 14 } = {}) {
  const size = 240, n = 16, z = 120, way = [[-15, z], [length, z]];
  const ring = [[-18, z - half], [258, z - half], [258, z + half], [-18, z + half], [-18, z - half]];
  const feature = (type: number, properties: Record<string, string | number>, p: number[][]) => ({ type, properties, loadGeometry: () => [p.map(([x, y]) => ({ x, y }))] });
  const layer = (...features: ReturnType<typeof feature>[]) => ({ extent: size, length: features.length, feature: (i: number) => features[i] });
  const tile = { layers: {
    water: layer(feature(3, { class: kind }, ring)),
    waterway: layer(feature(2, { class: 'river' }, reverse ? way.reverse() : way)),
    transportation: layer(...banks.map((l, i) => feature(2, { class: 'path', subclass: 'footway', layer: l }, way.map(([x, y]) => [x, y + (i ? 1 : -1) * (half + 2)]))),
      ...(crossings ? [
        feature(2, { class: 'path', subclass: 'steps' }, [[90, z + half + 1], [90, z + half + 9]]),
        feature(2, { class: 'path', brunnel: 'ford' }, [[150, z - half], [150, z + half]]),
      ] : [])),
  } };
  const h = new Float32Array((n + 1) ** 2).map((_, i) => {
    const x = i % (n + 1) + east * n;
    return 40 - x * .25 + 2 * Math.sin(x * Math.PI / 4);
  });
  const g = new Ground(n, size, h), mask = new Mask(size, 256), level = h.map(y => y - 1);
  mask.fill([ring.flat()], WATER);
  const stream = channel(tile, { g, level, wet: new Set(), built: new Uint8Array(h.length), hue: () => [0, 2] }, mask);
  if (!stream) return;
  const wet = new Surf(), deck = new Surf(), walls: number[] = [];
  const unit = size / 4096;
  const bridge = { p: [42, z - span, 42, z + span].map(v => v / unit), y: [40, 40], layer: 1, half: 5, rank: 3, bridge: true, tram: false, steps: false, dirt: false, oneway: 0 };
  stream.shape((_, v) => Math.abs(v - z) > half + room, crossings ? [bridge] : [], east, 0, unit);
  stream.draw(wet, deck, new Trim(deck, []), walls, () => Infinity, near);
  const ids = Array.from({ length: stream.floors.length / 10 }, (_, i) => i * 10);
  const loaded = { channel: { get: () => ids }, data: { x: 0, z: 0, channel: stream.floors } };
  const world: World = Object.assign(Object.create(World.prototype), { tile: () => loaded, beds: [] });
  const sections = Array.from({ length: wet.count / 4 }, (_, i) => {
    const k = i * 12, a = wet.pos.a;
    return { x: a[k], y: a[k + 1], left: a[k + 2], right: a[k + 5] };
  });
  return { walls, sections, world, deck, g, paths: stream.promenades, end: wet.pos.a[wet.count * 3 - 1], levels: Array.from({ length: wet.count }, (_, i) => wet.pos.a[i * 3 + 1]), floors: stream.floors };
}

describe('a stream between lower walks', () => {
  it('cuts both walks into the street and gives the rider the same ledges', () => {
    const r = reach()!;
    expect(r.walls.length).toBeGreaterThan(0);
    expect(r.levels[0]).toBeCloseTo(35.25);
    const shelf = r.floors.findIndex((v, i) => i % 10 === 0 && v === 0);
    expect(r.floors[shelf + 2]).toBeCloseTo(r.levels[0] + .5);
  });
  it('leaves canals, wide rivers, one-sided and short walks alone', () => {
    expect(reach({ kind: 'canal', banks: [0, 0] })).toBeUndefined();
    expect(reach({ kind: 'canal' })).toBeUndefined();
    expect(reach({ half: 10 })).toBeUndefined();
    expect(reach({ banks: [-1, 0] })).toBeUndefined();
    expect(reach({ length: 26 })).toBeUndefined();
  });
  it('never runs uphill over survey bumps, even when the map line is reversed', () => {
    for (const reverse of [true, false]) {
      const { levels } = reach({ reverse })!;
      expect(levels[0]).toBeGreaterThan(levels.at(-1)!);
      expect(levels.every((h, i) => !i || h <= levels[i - 1])).toBe(true);
    }
  });
  it('meets the next tile at the same edge and level in either detail', () => {
    const left = reach()!;
    for (const near of [true, false]) {
      const right = reach({ east: 1, near })!;
      expect(Math.abs(left.levels.at(-1)! - right.levels[0])).toBeLessThan(.05);
      expect(left.end).toBeCloseTo(right.sections[0].left);
    }
    expect(reach({ near: false })!.sections).toEqual(left.sections);
  });
  it('curves the two banks independently without pinching the river or either walk', () => {
    for (const half of [1.5, 2, 4]) {
      const { sections, paths } = reach({ half })!;
      expect(sections.every(q => q.right - q.left >= 4 - .001)).toBe(true);
      expect(paths).toHaveLength(2);
      for (const a of paths) for (let i = 0; i < a.length; i += 6) expect(Math.abs(a[i + 4] - a[i + 2])).toBeGreaterThanOrEqual(1.999);
      if (half === 4) expect(sections.some(q => Math.abs(q.left + q.right - 240) > 1)).toBe(true);
    }
  });
  it('rides both stone treads above the water and omits them in a pinch', () => {
    const { world, sections } = reach()!, { x, y, right } = sections[0];
    for (const [off, up] of [[-.2, 0], [.22, 1 / 6], [.68, 1 / 3], [1.2, .5]]) {
      expect(world.land(x, right + off) - y).toBeCloseTo(up);
      expect(world.wet(x, right + off)).toBe(off < 0);
    }
    expect(reach({ room: 2.25 })!.world.land(x, right + .2) - y).toBeCloseTo(.5);
  });
  it('runs straight at the bridge, the stairs on their bank and the stepping stones', () => {
    const { sections } = reach({ crossings: true })!;
    for (const q of sections) {
      if (Math.abs(q.x - 42) < 6 || Math.abs(q.x - 150) < 2) expect([q.left, q.right]).toEqual([116, 124]);
      if (q.x >= 90 && q.x < 99) expect(q.right).toBeCloseTo(124);
    }
  });
  it('carries both treads through short bridge abutments without a break at either joint', () => {
    const { sections, world } = reach({ crossings: true, span: 6.5 })!;
    for (const q of sections) if (q.x > 32 && q.x < 52) {
      for (const [off, up] of [[.22, 1 / 6], [.67, 1 / 3]]) {
        expect(world.land(q.x, q.right + off) - q.y).toBeCloseTo(up);
        expect(world.land(q.x, q.left - off) - q.y).toBeCloseTo(up);
      }
    }
  });
  it('brings the top of the planted wall gently up to the bridge', () => {
    const { deck } = reach({ crossings: true })!;
    const p = deck.pos.a, slopes = [];
    for (let i = 0; i < deck.count; i += 4) if (deck.col.a[4 * i + 3] === GRANITE * 16 && p[i * 3] < 65) {
      const k = i * 3;
      slopes.push(Math.abs((p[k + 7] - p[k + 10]) / (p[k + 3] - p[k])));
    }
    expect(slopes.length).toBeGreaterThan(0);
    expect(Math.max(...slopes)).toBeLessThan(.45);
  });
  it('cuts the upright street kerb at the planted bank, not beyond it', () => {
    const { g } = reach()!;
    const cuts = g.keeps({ ax: 60.2, az: 120, bx: 60.2, bz: 140 });
    expect(cuts.some(([a, b]) => a <= .4 && b >= .4)).toBe(true);
    expect(cuts.every(([, b]) => b < .6)).toBe(true);
  });
  it('keeps every stroll on the level pavement under the bridge and past the stairs', () => {
    const { world, paths, sections } = reach({ crossings: true })!, streets = new Streets(world);
    expect(paths).toHaveLength(2);
    for (const a of paths) {
      const p = promenade(a, 0, 0);
      for (let s = .5; s < p.len; s += 1.5) for (const off of [-2, 0, 2]) {
        const q = streets.at(p, s, off), i = sections.findLastIndex(v => v.x <= q.x), l = sections[i], r = sections[i + 1];
        if (r) expect(q.y - l.y - (r.y - l.y) * (q.x - l.x) / (r.x - l.x)).toBeCloseTo(.5);
      }
    }
  });
});
