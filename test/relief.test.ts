import { expect, it } from 'vitest';
import { RELIEF } from '../src/shared/types';
import type { House } from '../src/worker/buildings';
import { Mask } from '../src/worker/geom';
import { reliefOf } from '../src/worker/relief';

it('writes down how high houses and trees are, and leaves courtyards open', () => {
  const size = RELIEF * 4, at = (a: Uint8Array, x: number, z: number, k: number) => a[(Math.floor(z / 4) * RELIEF + Math.floor(x / 4)) * 4 + k];
  const box = (a: number, b: number) => [a, a, b, a, b, b, a, b], house = (rings: number[][], h: number) => ({ rings, h, rgb: 0xff0000, style: 0 }) as unknown as House;
  // A low block around a courtyard, with a tower on one corner that is listed first.
  const r = reliefOf([house([box(100, 140)], 120), house([box(100, 300), box(180, 220)], 20)], new Mask(size), [5400, 7, 5400, 1, 1, 0], 5000, 5000, size);
  const high = (x: number, z: number) => (at(r, x, z, 0) / 255) ** 2 * 480;
  expect(high(120, 120)).toBeCloseTo(120, -1);
  expect(high(160, 160)).toBeCloseTo(20, -0.3);
  expect(high(200, 200)).toBe(0);
  expect(high(320, 200)).toBe(0);
  expect(at(r, 160, 160, 2) >> 3).toBe(31); // red walls
  expect(at(r, 400, 400, 1) / 4).toBe(12);
  expect(at(r, 440, 400, 1)).toBe(0);
});
