import { expect, it } from 'vitest';
import { clearBelow } from '../src/worker/spans';
import { unpack } from '../src/worker/survey';
// @ts-expect-error a tool without types
import { Pack } from '../tools/seattle/pack.mjs';
// @ts-expect-error a tool without types
import { SIZE } from '../tools/seattle/shape.mjs';

it('reads back what tools/seattle packs', async () => {
  const p = new Pack(), rings = [[[10, 20], [900.5, 20], [900.5, 1600]], [[3, 4], [1, 2], [-7.5, 1655]]], spots = [{ x: 1200, z: 700, h: 0 }, { x: 5, z: 12, h: 300 }, { x: 800, z: 13, h: -1 }];
  p.shapes('ring', rings); p.spots('tree', spots, { h: (o: { h: number }) => o.h }, 8);
  const s = await unpack(new Uint8Array(p.done()).buffer);
  s.shapes('ring', SIZE).forEach((r, i) => r.forEach((v, k) => expect(Math.abs(v - rings[i][k >> 1][k % 2])).toBeLessThan(0.03)));
  // Sorted by place, and each keeps its own number.
  const at = s.spots('tree', SIZE, 8), h = s.list('tree.h');
  expect([...h]).toEqual([300, -1, 0]);
  [5, 12, 800, 13, 1200, 700].forEach((v, i) => expect(Math.abs(at[i] - v)).toBeLessThan(0.11));
  expect(s.list('nothing').length).toBe(0);
});

it('keeps what is known of a tree with it when others make way for a bridge', () => {
  const props = { trees: [0, 0, 0, 1, 0, 0, 50, 0, 0, 1, 0, 0, 90, 0, 0, 1, 0, 0], forms: [1, 8, 3, 0.3, 2, 9, 4, 0.4, 3, 10, 5, 0.5], lamps: [], signals: [], posts: [0, 0, 0.2, 9, 50, 0, 0.2, 9, 90, 0, 0.2, 9] };
  clearBelow((x) => (x === 50 ? 6 : Infinity), props, 0, 0);
  expect(props.trees.filter((_, i) => i % 6 === 0)).toEqual([0, 90]);
  expect(props.forms).toEqual([1, 8, 3, 0.3, 3, 10, 5, 0.5]);
  expect(props.posts).toEqual([0, 0, 0.2, 9, 90, 0, 0.2, 9]);
});
