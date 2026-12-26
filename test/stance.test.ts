import { expect, it } from 'vitest';
import { stand, tyres } from '../src/scene/stance';

const road = (at: (x: number, z: number) => number) => ({
  floor: (x: number, z: number) => ({ y: at(x, z), deck: true, rise: 0 }),
});

it('keeps an off-centre wheelbase on a banked hill when the car turns', () => {
  const w = road((x, z) => 8 + .22 * x - .09 * z);
  const [y, pitch, roll] = stand(w, 0, 0, Math.PI / 2, 8, tyres[3], true)!;
  expect(y).toBeCloseTo(8, 5);
  expect(Math.tan(pitch)).toBeCloseTo(.22, 5);
  expect(Math.tan(roll) / Math.cos(pitch)).toBeCloseTo(-.09, 5);
});

it('lets opposite springs follow a twisted road but leaves a drop clear', () => {
  const step = (h: number) => road((x, z) => x > 0 && z < 0 ? h : 0);
  const [y, pitch, roll, travel] = stand(step(.16), 0, 0, 0, 0, [1, 1, 1], true)!;
  for (const u of [-1, 1]) for (const v of [-1, 1])
    expect(y + u * Math.sin(pitch) + v * Math.sin(roll) * Math.cos(pitch) + u * v * travel).toBeCloseTo(u > 0 && v > 0 ? .16 : 0, 3);
  expect(stand(step(2), 0, 0, 0, 0, tyres[1], true)).toBeNull();
});
