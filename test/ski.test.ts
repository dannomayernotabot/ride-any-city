import { expect, it } from 'vitest';
import { Skis } from '../src/ski';

it('ignores a brief crossing, changes after four metres or a second and starts on skis after landing', () => {
  const skis = new Skis();
  expect(skis.change(true, 0.3, 3)).toBe(false);
  skis.change(false, 0.1, 1);
  expect(skis.change(true, 0.3, 3)).toBe(false);
  expect(skis.change(true, 0.1, 1)).toBe(true);
  expect(skis.on).toBe(true);
  expect(skis.change(false, 0.9, 0)).toBe(false);
  expect(skis.change(false, 0.1, 0)).toBe(true);
  expect(skis.on).toBe(false);
  expect(new Skis(true).on).toBe(true);
});
