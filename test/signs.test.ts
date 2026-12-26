import { describe, expect, it } from 'vitest';
import { faces } from '../src/scene/plates';
import { district } from '../src/shared/districts';
import { originAt, toLocal } from '../src/shared/geo';
import { blades, standing, streetOf } from '../src/shared/street';
import type { Corner } from '../src/shared/types';
import { hangPlates } from '../src/worker/boards';
import { awningOf, type Wall } from '../src/worker/buildings';
import { blockAt, letter } from '../src/worker/plates';
import { Names } from '../src/worker/streets';

const corner = (a = 'Market Street', b = 'First Street'): Corner => ({ a, b, ax: 1, az: 0, bx: 0, bz: 1, reach: 10, x: 0, y: 0, z: 0, px: -6, pz: 7, plates: [] });
const row = (...numbers: number[]) => numbers.map((n, i) => ({ x: Math.sign(n) * (12 + 8 * i), z: 7, n: Math.abs(n) }));

describe('block numbers', () => {
  it('requires three addresses and four in five agreeing, with a lower block behind', () => {
    const block = (...ns: number[]) => blockAt(row(...ns), 0, 0, 1, 0);
    expect(block(402, 410, 499, 501, 435, -318, -314, -302)).toEqual({ block: 400, arrow: 'right' });
    expect(block(-421, -418, -406)).toEqual({ block: 400, arrow: 'left' });
    expect(block(402, 410)).toBeUndefined();
    expect(block(402, 410, 513)).toBeUndefined();
    expect(block(402, 410, 414, -407, -409, -411)).toBeUndefined();
    expect(block(402, 410, 414, -301, -209, -203)).toBeUndefined();
  });
  it('does not borrow numbers from the crossing street or the next block', () => {
    const names = new Names([{ name: 'A', pts: Float32Array.of(0, 5, 100, 5) }, { name: 'B', pts: Float32Array.of(20, 0, 20, 100) }], 52);
    expect(names.owner(29, 40, 29)).toBe('B');
    expect(names.owner(60, 20, 29)).toBe('A');
    // The house at the corner may have its door on either street.
    expect(names.owner(32, 20, 29)).toBe('');
    const bad = [[6, 7], [76, 7], [40, 3], [40, 29]].map(([x, z]) => ({ x, z, n: 402 }));
    expect(blockAt([...row(402, 420), ...bad], 0, 0, 1, 0)).toBeUndefined();
  });
});

describe('street plates', () => {
  it('reads the districts south to north, including the second alphabet beyond Z', () => {
    expect([district(51.5152, -0.1419), district(51.5117, -0.1240), district(51.5055, -0.0910), district(51.512, -0.205), district(51.535, -0.103)]).toEqual(['W1', 'WC2', 'SE1', 'W11', 'N1']);
    expect([district(48.8556, 2.3585), district(48.861, 2.336), district(48.8867, 2.3431), district(0, 0)]).toEqual([4, 1, 18, undefined]);
  });
  it('fastens the near ends to the pole and turns the slant and arrow independently', async () => {
    const c = corner(), plate = streetOf(34.05, -118.33, 'us').plate;
    await letter([c], originAt(34.05, -118.33), 'us', new Map(), () => new Map([[c.a, row(310, 322, 335)]]));
    expect(blades(c, c.px, c.pz, () => true)).toBe(true);
    const n = corner('North Highland Avenue');
    await letter([n], originAt(34.1, -118.33), 'us', new Map(), () => new Map([[n.a, row(1710, 1722, 1735)]]));
    expect(n.signs![0].sign).toMatchObject({ name: 'Highland Avenue', block: 1700, suffixDirection: 'N' });
    const [a, b] = faces(c.signs![0]);
    expect(a).toMatchObject({ outer: 'left', arrow: 'right', suffixDirection: 'W' });
    expect(b).toMatchObject({ outer: 'right', arrow: 'left', name: a.name });
    const edges: number[] = [], heights: number[] = [];
    standing(c, plate, () => {}, (n, x, y, z, nx, nz, { w, h }) => {
      edges.push((n === c.a ? c.px - x : z - c.pz) - w / 2);
      heights.push(y + (n === c.a ? -h : h) / 2);
      expect((x - c.px) * nx + (z - c.pz) * nz).toBeCloseTo(0);
    });
    expect(edges).toHaveLength(2);
    for (const gap of edges) expect(gap).toBeCloseTo(0.083);
    expect(heights[0]).toBeGreaterThan(heights[1]);
    expect(blades(c, c.px, c.pz, x => x > -0.5)).toBe(true);
    expect(c.signs![0].sign).toMatchObject({ outer: 'right', arrow: 'right' });
  });
  it('fits a long London name on a short wall above the awning and hanging board', async () => {
    const c = corner('The Old Great North Road to London Bridge');
    const at = await letter([c], originAt(51.5152, -0.1419), 'gb', new Map(), () => new Map());
    const wall: Wall = { ax: 4, az: 6, bx: 5.5, bz: 6, len: 1.5, nx: 0, nz: -1, street: true, bays: 1, ref: 0, fh: 3.5, y: 0, h: 10 };
    hangPlates([c], [wall], 0, 0, at);
    expect(c.plates[0].metal!.w).toBeLessThanOrEqual(wall.len - 0.2);
    expect(c.plates[0].metal!.sign.district).toBe('W1');
    c.plates = [];
    const u = { at: 0, wide: 6, mid: 3, h: 3.5, high: 0, board: 2.92, clear: 4.4, floor: 0, door: 3, cloth: true };
    hangPlates([c], [{ ...wall, bx: 10, len: 6, bays: 3, units: [u] }], 0, 0, at, [{ name: 'Cafe', x: 5, y: 3.35, z: 5.5, nx: 1, nz: 0, w: 0.7, h: 0.5, deep: 0.07, seed: 1 }]);
    const p = c.plates[0];
    expect(p.y - p.metal!.h / 2).toBeGreaterThan(Math.max(awningOf(u).top, 3.6));
    expect(p.y + p.metal!.h / 2).toBeLessThan(u.clear);
  });
  it('keeps both scripts without changing the name on the map', async () => {
    const c = corner('彌敦道 Nathan Road', 'Jordan Road');
    await letter([c], originAt(22.3, 114.17), 'hk', new Map([[c.b, ['Jordan Road', '佐敦道']]]), () => new Map());
    expect(c.signs!.map(s => s.sign)).toEqual([{ name: '彌敦道', name2: 'Nathan Road' }, { name: 'Jordan Road', name2: '佐敦道' }]);
    expect(c.a).toBe('彌敦道 Nathan Road');
  });
  it('uses the corner, not the origin, and leaves an ordinary US corner as it was', async () => {
    const origin = originAt(21.31, -157.86), [x, z] = toLocal(origin, 21.28, -157.83), a = corner(), b = { ...corner(), x, z };
    await letter([a, b], origin, 'us', new Map(), () => new Map());
    expect(b.signs?.[0].style).toBe('waikiki');
    expect(a).toEqual(corner());
    const centres: number[][] = [];
    standing(a, streetOf(origin.lat, origin.lon, 'us').plate, () => {}, (_, x, y, z) => centres.push([x, y, z]));
    expect(centres).toEqual([[-6, 3.2, 7], [-6, 2.85, 7]]);
  });
});
