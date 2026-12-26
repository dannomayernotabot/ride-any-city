import { expect, it } from 'vitest';
import { pitches, type Plot } from '../src/worker/pitches';

const play = (ring: number[], sport?: string, us = false, kind = 'pitch') => {
  const plot: Plot = { ring, kind, tag: '' };
  const x = ring.reduce((a, v, i) => a + (i % 2 ? 0 : v), 0) / (ring.length / 2), z = ring.reduce((a, v, i) => a + (i % 2 ? v : 0), 0) / (ring.length / 2);
  return pitches([plot], sport ? [{ x, z, kind, tag: sport }] : [], us, () => false, []).map((p) => p.game);
};
// Home is at 0, 0 and the fence runs in an arc from one foul pole to the other.
const fan = [0, 0, ...Array.from({ length: 9 }, (_, i) => [Math.cos(i * Math.PI / 16) * 100, Math.sin(i * Math.PI / 16) * 100]).flat()];
// A school yard with a building in one corner.
const yard = [0, 0, 84, 0, 84, 40, 60, 40, 60, 64, 0, 64];

it('lays out a diamond where the map says baseball or softball', () => {
  for (const sport of ['baseball', 'softball', 'baseball;soccer']) for (const us of [true, false]) expect(play(fan, sport, us)).toEqual(['baseball']);
  expect(play(yard, 'baseball')).toEqual(['baseball']);
});

it('does not take a yard or a cut corner for a ball field', () => {
  for (const ring of [yard, fan]) for (const sport of [undefined, 'pitch', 'multi']) for (const us of [true, false]) expect(play(ring, sport, us)).toEqual([]);
});

it('does not fill a racecourse with the one diamond inside it', () => {
  expect(play([0, 0, 600, 0, 600, 160, 0, 160], 'baseball', true)).toEqual([]);
});

it('still tells a football ground by its size', () => {
  expect(play([0, 0, 105, 0, 105, 68, 0, 68])).toEqual(['soccer']);
});
