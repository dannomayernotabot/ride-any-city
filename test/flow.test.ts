import { expect, it } from 'vitest';
import { type Car, Flow, type Scene } from '../src/scene/flow';
import type { Road } from '../src/shared/types';

/** A road straight north, seen with x to the right, whose lanes begin so far to the right of x = 0. */
const road = (from: number, to: number, kinds: string, first: number, x = 0): Road => {
  const pts = new Float32Array([x, 0, -from, 0, 0, -to]), half = new Float32Array([9, 9]);
  return { pts, rank: 7, half: 9, walk: 0, verge: 0, oneway: 1, bridge: false, lanes: { n: kinds.length, wide: 3.6, kinds, mph: 60, first: new Float32Array([first, first]), half, ends: [x, -from, 0, -to] } } as unknown as Road;
};

it('stops short of the handlebars even on the first step up a ramp', () => {
  const flow = new Flow(() => {});
  flow.learn([road(0, 600, '.', -1.8)]);
  // Only the front of the bicycle is in the way.
  const scene: Scene = { x: -1.85, y: 0, z: -303, yaw: Math.PI / 2, v: 0, left: false, reach: 250, most: 0, busy: 1, others: [], seen: () => true, flow: () => 25, leave: () => false };
  const car = flow.enter(0, 0, -300, 0, -1, 20)!;
  for (let i = 0; i < 30; i++) flow.step(1 / 30, scene, () => 0);
  expect(car.v).toBe(0);
  expect(car.z - car.long / 2 - scene.z).toBeGreaterThan(.35);
  scene.x = -3;
  flow.step(1 / 30, scene, () => 0);
  expect(car.v).toBeGreaterThan(0);
});

it('lets cars from a ramp in, and nobody drives through anybody or stands still', () => {
  let seed = 3; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const flow = new Flow((c) => { c.seed = random(); if (c.seed < 0.1) { c.long = 19; c.wide = 2.55; c.heavy = true; } }, random), last = new Map<Car, number>();
  // Three lanes, a ramp that comes in from the right, 300 metres with a lane more, and three again.
  flow.learn([road(0, 600, '...', -5.4), road(300, 600, '.', 5.4, 30), road(600, 900, '...m', -5.4), road(900, 1500, '...', -5.4)]);
  const scene: Scene = { x: 40, y: 0, z: -750, yaw: 0, v: 0, left: false, reach: 700, most: 300, busy: 1, others: [], seen: (_x, _y, z) => z < -330, flow: () => 40, leave: () => true };
  let joined = 0, speed = 0, n = 0;
  for (let t = 0; t < 180 * 30; t++) {
    flow.step(1 / 30, scene, () => 0); if (t < 600) continue;
    for (const p of flow.pieces) for (const c of p.cars) {
      expect(Math.abs(c.shift)).toBeLessThan(4.2); speed += c.v; n++; if (p.n < 2) last.set(c, t); else if (last.delete(c)) joined++;
      for (const o of p.cars) if (o !== c && o.s >= c.s && o.s - c.s < (o.long + c.long) / 2 - 0.1) expect(Math.abs(p.off(o.lane, o.s) + o.shift - p.off(c.lane, c.s) - c.shift)).toBeGreaterThan((o.wide + c.wide) / 2 - 0.1);
    }
  }
  expect(joined).toBeGreaterThan(10); expect(speed / n).toBeGreaterThan(18);
});
