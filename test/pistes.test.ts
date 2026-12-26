import { expect, it } from 'vitest';
import { originAt } from '../src/shared/geo';
import { regionFor, skiTown } from '../src/shared/region';
import { runsNear } from '../src/shared/ski';
import { Pistes } from '../src/worker/pistes';

it('keeps both ends of a street crossing a ski area, even with no vertex inside', () => {
  const at: [number, number] = [40, -106];
  const hill = new Pistes({ at, hills: [{ name: 'Hill', ring: [0,0, 100,0, 100,100, 0,100] }], runs: [] }, originAt(...at));
  expect(hill.outside([0,0, 20,0], -5, 5, 1)).toEqual([[0,0, 5,0], [15,0, 20,0]]);
  expect(hill.outside([0,0, 4,0, 6,0, 10,0], -5, 5, 2)).toEqual([[0,0, 2.5,0], [7.5,0, 10,0]]);
});

it('loads ski data only in winter near a surveyed mountain', () => {
  expect(skiTown(40.45, -106.77)).toBe('steamboat-springs');
  expect(runsNear(originAt(40.45, -106.77), 0)).toBeUndefined();
  for (const [lat, lon] of [[47.61, -122.33], [42.33, -83.05]]) {
    expect(skiTown(lat, lon)).toBeUndefined();
    expect(regionFor(lat, lon).snow).toBe(0);
  }
});
