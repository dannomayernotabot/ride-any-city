import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { bodiesOf, FILES, type Waiting, type Landmark, Landmarks, landmarksNear, modelsOf, planOf } from '../src/landmarks';
import { originAt } from '../src/shared/geo';
import { PLACES } from '../src/landmarks/places';
import type { World } from '../src/world';

const mark = (more: Partial<Landmark>): Landmark => ({ name: 'x', lat: 0, lon: 0, build: () => { throw new Error('not here'); }, ...more });

describe('landmarks', () => {
  it('reconciles one or two letters only inside the same turned building', () => {
    const name = 'North Hall 2', m = mark({ name, alias: 'Nort Hall 2', build: () => new THREE.Group(), look: 90, body: [[[-2,-10],[2,-10],[2,0],[-2,0]]] });
    const marks = new Landmarks([{ mark: m, x: 20000, z: 0 }]);
    const read = (name: string, z = 1, check = true) => marks.spelling({ name, x: 20005, z }, check);
    expect(read('Nort Hall 2', 1, false)).toBe(name);
    expect(read('Northe Hull 2', 1, false)).toBe('Northe Hull 2');
    expect(read('Nort Hall 2')).toBe(name);
    expect(read('Northe Hull 2')).toBe(name);
    expect(read('Nort Hall 2', 3)).toBe('Nort Hall 2');
    expect(read('North Hall 3')).toBe('North Hall 3');
    expect(read('Main Hall 2')).toBe('Main Hall 2');
  });
  it('are solid where the model stands, turned the way it is', () => {
    // The front (towards -z) of something that looks east lies in the east.
    const s = bodiesOf([{ mark: mark({ look: 90, body: [[[-2, -10], [2, -10], [2, 0], [-2, 0]]] }), x: 100, z: 50 }]);
    expect(s).toHaveLength(16);
    expect(s.slice(0, 4).map((v) => +v.toFixed(6))).toEqual([110, 48, 110, 52]);
  });
  it('are only those of the city one rides in', async () => {
    const names = async (lat: number, lon: number) => (await landmarksNear(lat, lon, 20000)).map((m) => m.mark.name);
    expect(await names(47.6093, -122.3394)).toContain('Space Needle');
    const paris = await names(48.8567, 2.3508);
    expect(paris).toContain('Eiffel Tower');
    expect(paris).not.toContain('Big Ben');
    expect(await names(45, -40)).toEqual([]); // Open Atlantic. No city can ever stand here.
  });
  it('tries a missing city again during the same visit, with longer pauses and the same season', async () => {
    const load = vi.fn(async (_summer?: boolean) => ({ A: [mark({ build: () => new THREE.Group() })] }))
      .mockRejectedValueOnce(Error()).mockRejectedValueOnce(Error());
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {}), waiting: Waiting[] = [];
    const world = { origin: originAt(0, 0), rebuilding: () => false, reserve: vi.fn(), start: vi.fn(), tile: () => null } as unknown as World;
    FILES.push({ at: [[0, 0]], load });
    vi.useFakeTimers();
    try {
      const marks = new Landmarks(await landmarksNear(0, 0, 8000, waiting, true), undefined, undefined, waiting);
      new THREE.Group().add(marks.group);
      const ride = async (ms: number) => {
        await vi.advanceTimersByTimeAsync(ms);
        marks.update(0, 0, world, { x: 0, z: 0 });
        await vi.advanceTimersByTimeAsync(0);
      };
      await ride(0);
      expect(load).toHaveBeenCalledTimes(1);
      await ride(1500);
      await ride(1500);
      expect(load).toHaveBeenCalledTimes(2);
      await ride(1500);
      await ride(30000);
      expect(load.mock.calls).toEqual([[true], [true], [true]]);
      expect(marks.find('x')).toBeDefined();
      expect(world.reserve).toHaveBeenCalledTimes(1);
      marks.close();
    } finally { FILES.pop(); vi.useRealTimers(); warn.mockRestore(); }
  });
  it('in places/ are what the short list says that the map gets at the start', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false })); // some files look at the window while they are read
    const files = import.meta.glob<Record<string, unknown>>(['../src/landmarks/places/*.ts', '!**/index.ts']);
    expect(PLACES).toHaveLength(Object.keys(files).length);
    for (const { load, marks } of PLACES) expect(marks, 'run node tools/places.mjs').toEqual(modelsOf(await load()).map(planOf));
  });
  it('in places/ come when the rider is near, the tall ones earlier, and take everything with them when they go', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const walkways: World['walkways'] = [], load = vi.fn(async () => ({ A: [
      mark({ name: 'house', build: () => new THREE.Group(), visit: (o, _t, _n, _x, _z, world) => { if (!o.userData.world) (o.userData.world = world).walkways.push(() => 1); return false; } }),
      mark({ name: 'tower', near: 9000, build: () => new THREE.Group() }),
      mark({ name: 'broken', build: () => { throw new Error('no roof'); } })] })), warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const from = { load, marks: [{ name: 'house', lat: 0, lon: 0 }, { name: 'tower', lat: 0, lon: 0, near: 9000 }, { name: 'broken', lat: 0, lon: 0 }] }, rider = { x: 0, z: 0 };
    const world = { tile: () => true, bed: () => 7, version: 0, walkways, bystanders: [] } as unknown as World;
    const marks = new Landmarks(from.marks.map((m) => ({ mark: m as Landmark, x: 20000, z: 0, from }))), at = (name: string) => marks.find(name) as unknown as { o: THREE.Object3D | null };
    const ride = async (x: number) => { rider.x = x; world.version++; for (let i = 0; i < 12; i++) { marks.update(i, 0, world, rider); await new Promise((ok) => setTimeout(ok, 2)); } };
    await ride(0);
    expect(load).not.toHaveBeenCalled();
    await ride(16500);
    expect([at('house').o, at('tower').o?.visible, at('tower').o?.position.y]).toEqual([null, true, 7]);
    await ride(19000);
    expect([at('house').o?.visible, walkways.length]).toEqual([true, 1]);
    await ride(15500);
    expect([at('house').o, at('tower').o?.visible, walkways.length, load.mock.calls.length]).toEqual([null, true, 0, 1]);
    await ride(0);
    expect(marks.group.children).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    marks.close();
  });
});
