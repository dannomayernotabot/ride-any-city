import type { VectorTile } from '@mapbox/vector-tile';
import { expect, test } from 'vitest';
import { baysOf } from '../src/worker/lots';
import { lineOf, roadways } from '../src/worker/streets';
import { EXT, waysOf } from '../src/worker/ways';

test('a return drive at steps, a parking aisle and a loop without a service tag', () => {
  // The steps touch just the outer corner of a bay, beyond the inset paving samples.
  const paths = [[22.7, 8.85, 22.7, 12], [37, -16, 37, 16], [45, 8.7, 66, 8.7]];
  function park(service?: string, walks = paths) {
    const features = [[0, 30, 0, 0, 84, 0, 84, 30], ...walks].map((p, i) => ({
      type: 2, properties: i ? { class: 'path', subclass: i === 1 ? 'steps' : 'footway' } : { class: 'service', service },
      loadGeometry: () => [Array.from({ length: p.length / 2 }, (_, k) => ({ x: p[2 * k], y: p[2 * k + 1] }))],
    }));
    const tile = { layers: { transportation: { extent: EXT, length: features.length, feature: (i: number) => features[i] } } } as unknown as VectorTile;
    const lines = waysOf(tile, 0, 0, false).map((w) => lineOf(w, 1));
    return baysOf(lines, () => true, roadways(lines), 7);
  }
  expect(park('driveway')).toEqual({ bays: [], marks: [] });
  const plain = park(undefined, []);
  expect(park('parking_aisle')).toEqual(plain);
  // Steps nearby, but the only crossing is a sidewalk across the two mouths.
  expect(park('driveway', [paths[0], [-16, 24, 100, 24]])).toEqual(plain);
  const { bays, marks } = park();
  expect(bays.some((b) => b.z > 0 && Math.abs(b.x - 22.7) < 2)).toBe(false);
  expect(bays.some((b) => b.z > 0 && b.x > 43 && b.x < 68)).toBe(false);
  expect(bays.some((b) => b.z < 0 && b.x > 45 && b.x < 66)).toBe(true);
  expect(bays.every((b) => Math.abs(b.x - 37) >= 1.35 + 1.2)).toBe(true);
  expect(marks.every(([x]) => Math.abs(x - 37) >= 1.2)).toBe(true);
});
