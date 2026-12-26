import { expect, it, vi } from 'vitest';
import { originAt } from '../src/shared/geo';
import { regionFor, skiTown } from '../src/shared/region';
import { runsNear } from '../src/shared/ski';
import { Pistes } from '../src/worker/pistes';
import { Mask, WOOD } from '../src/worker/geom';
// @ts-expect-error a tool without types
import { pass } from '../tools/pistes.mjs';

it('bends ski lines in travel order, keeping their widths and shared ends', () => {
  const via = [[8,0,0,2], [3,0,0,1], [10,0,1,2]];
  expect(pass([0,0,100, 100,0,200], via)).toEqual([0,0,100, 30,10,130, 80,20,180, 110,20,200]);
  expect(pass([100,0,80, 100,120,80], via)).toEqual([110,20,80, 100,120,80]);
  expect(pass([0,3,100, 100,3,100], via)).toEqual([0,3,100, 100,3,100]);
  expect(pass([0,0,100, 100,0,200], [[3,0,0,1,4.5], [10,0,0,0,6]])).toEqual([0,0,100, 30,10,45, 100,0,60]);
});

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

it('keeps individual trees in a glade but no stands or trunks across the run', () => {
  const at: [number, number] = [40, -106], ring = [0,0, 1000,0, 1000,1000, 0,1000, 0,0];
  const hill = new Pistes({ at, hills: [{ name: 'Hill', ring }], runs: [
    { name: 'Trees', kind: 'run', zone: 0, grade: 4, area: true, gladed: true, line: [0,0,0, 1000,0,0, 1000,1000,0, 0,1000,0, 0,0,0] },
    { name: 'Cut', kind: 'run', zone: 0, grade: 4, area: false, line: [500,0,160, 500,1000,160] },
  ] }, originAt(...at));
  const mask = new Mask(100, 100);
  mask.a.fill(WOOD);
  hill.trails(0,0,100,mask,true);
  expect(mask.at(50,50)).toBe(0);
  expect(mask.at(20,50)).toBe(WOOD);
  expect(hill.room(20,50)).toBe(0);
  expect(hill.room(112,50)).toBeCloseTo(12);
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

it('keeps a gliding line at a fork and only helps near an edge', () => {
  const at: [number, number] = [40, -106];
  const run = (name: string, line: number[]) => ({ name, kind: 'run' as const, zone: 0, area: false, grade: 3, line });
  const hill = new Pistes({ at, hills: [{ name: 'Hill', ring: [0,0, 2000,0, 2000,2000] }], runs: [
    run('Main', [500,0,160, 500,1800,160]), run('Fork', [500,0,160, 740,1800,160]),
  ] }, originAt(...at));
  const main = hill.runs[0];
  expect(hill.at(62, 90, 0, 1)?.name).toBe('Fork');
  expect(hill.at(62, 90, 0, 1, 'Main')).toBe(main);
  expect(hill.guide(main, 62, 90, 0, 1, 15)).toBeGreaterThan(0);
  expect(hill.guide(main, 62, 90, 0, -1, 15)).toBeLessThan(0);
  expect(hill.guide(main, 50, 90, 0, 1, 15)).toBe(0);
  expect(hill.guide(main, 62, 90, 1, 0, 15)).toBe(0);
});

it('keeps trying the ski survey for a stationary rider until it arrives or the ride ends', async () => {
  const here = originAt(40.45, -106.77), hill = new Pistes({ at: [40.45, -106.77], hills: [], runs: [] }, here);
  const load = vi.spyOn(await import('../src/worker/pistes'), 'load').mockRejectedValue(Error('offline'));
  const advance = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); await vi.dynamicImportSettled(); };
  vi.useFakeTimers();
  try {
    const runs = runsNear(here, 1, () => true);
    for (const ms of [0, 700, 1400, 2799]) await advance(ms);
    expect(load).toHaveBeenCalledTimes(3);
    load.mockResolvedValueOnce(hill);
    await advance(1);
    expect(await runs).toBe(hill);
    let riding = true;
    const next = runsNear(originAt(40.45, -106.77), 1, () => riding);
    await advance(0);
    riding = false;
    await advance(700);
    expect(await next).toBeUndefined();
    expect(load).toHaveBeenCalledTimes(5);
  } finally { vi.useRealTimers(); load.mockRestore(); }
});
