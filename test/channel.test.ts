import { describe, expect, it } from 'vitest';
import { channel } from '../src/worker/channel';
import { Ground, Mask, Surf, WATER } from '../src/worker/geom';
import { Trim } from '../src/worker/trim';

// Two streets share a rough survey. The waterway and the two walks continue beyond the tile.
function reach({ kind = 'river', half = 4, banks = [-1, -1], length = 270, east = 0, near = true, reverse = false } = {}) {
  const size = 240, n = 16, z = 120, way = [[-15, z], [length, z]];
  const ring = [[-18, z - half], [258, z - half], [258, z + half], [-18, z + half], [-18, z - half]];
  const feature = (type: number, properties: Record<string, string | number>, p: number[][]) => ({ type, properties, loadGeometry: () => [p.map(([x, y]) => ({ x, y }))] });
  const layer = (...features: ReturnType<typeof feature>[]) => ({ extent: size, length: features.length, feature: (i: number) => features[i] });
  const tile = { layers: {
    water: layer(feature(3, { class: kind }, ring)),
    waterway: layer(feature(2, { class: 'river' }, reverse ? way.reverse() : way)),
    transportation: layer(...banks.map((l, i) => feature(2, { class: 'path', subclass: 'footway', layer: l }, way.map(([x, y]) => [x, y + (i ? 1 : -1) * (half + 2)])))),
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
  stream.shape(() => false, [], 0, 0, size / 4096);
  stream.draw(wet, deck, new Trim(deck, []), walls, () => Infinity, near);
  return { walls, levels: Array.from({ length: wet.count }, (_, i) => wet.pos.a[i * 3 + 1]), floors: stream.floors };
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
  it('meets the next tile at the same level in either detail', () => {
    const left = reach()!.levels.at(-1)!;
    for (const near of [true, false]) expect(Math.abs(left - reach({ east: 1, near })!.levels[0])).toBeLessThan(.05);
  });
});
