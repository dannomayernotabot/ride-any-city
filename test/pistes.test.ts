import { expect, it } from 'vitest';
import { originAt } from '../src/shared/geo';
import { regionFor, skiTown } from '../src/shared/region';
import { runsNear } from '../src/shared/ski';
import { Pistes } from '../src/worker/pistes';

it('signs a branch at a shared vertex, without signing a merge or a parallel run', () => {
  const at: [number, number] = [40, -106];
  const run = (name: string, line: number[]) => ({ name, kind: 'run' as const, zone: 0, area: false, grade: 3, line });
  const hill = new Pistes({ at, hills: [{ name: 'Hill', ring: [0,0, 2000,0, 2000,2000] }], runs: [
    run('Main', [0,0,150, 0,500,150, 0,1000,150, 0,1500,150]),
    run('Branch', [0,500,150, 350,850,150]),
    run('Merge', [-350,650,150, 0,1000,150]),
    run('Parallel', [90,1000,150, 90,1600,150]),
  ] }, originAt(...at));
  expect(hill.forks).toHaveLength(1);
  expect(hill.forks[0].boards.map(b => b.name)).toEqual(['Branch', 'Main']);
});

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
