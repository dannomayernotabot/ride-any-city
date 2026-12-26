import { expect, it } from 'vitest';
import { Streets } from '../src/scene/streets';
import { Traffic } from '../src/scene/traffic';

it('lets the car already crossing clear the queue, but only once the rider and walker move', () => {
  const streets = new Streets({ origin: {}, region: { cc: 'us', street: { taxis: [] } }, land: () => 0, floor: () => ({ y: 0 }) } as never);
  const eye = { at: { x: 0, z: 0 }, in: () => true }, fleet = { ready: true, moving: [] }, wake = { front() {}, back() {} };
  const traffic = new Traffic(streets, { signalsNear() {} } as never, fleet as never, eye as never, 2, {} as never, {} as never, {} as never, wake as never, 0);
  const [north, west] = traffic['all'];
  for (const c of [north, west]) {
    const dx = c === west ? -1 : 0, dz = c === north ? -1 : 0, yaw = Math.atan2(dx, -dz);
    const on = { road: { pts: [0, 0, 0, 200 * dx, 0, 200 * dz], half: 4 }, len: 200, s: [0, 200] };
    const x = c === west ? 1 : 0, z = c === north ? c.front + west.wide / 2 + 0.3 : 0;
    Object.assign(c, { on, x, z, yaw, s: c.base - x - z, rx: x - c.base * dx, rz: z - c.base * dz, parts: [x, z, yaw, c.front], want: 10 });
  }
  const rider = { x: -west.front, y: 0, z: 0, yaw: 0, v: 0 };
  for (let i = 0; i < 55 * 30; i++) {
    if (i === 45 * 30) rider.z = 30;
    traffic.update(1 / 30, rider, (visit) => { if (i >= 45 * 30 && i < 47 * 30) visit(-west.front, 0); });
    if (i === 47 * 30 - 1) expect(west.x).toBe(1);
    if (west.x + west.front > -north.wide / 2) expect(north.z).toBeGreaterThan(north.front + west.wide / 2);
  }
  expect(west.x).toBeLessThan(-8);
  expect(north.z).toBeLessThan(-8);
});

it('lets only the driver with room edge out of a circle of waiting cars', () => {
  const streets = new Streets({ origin: {}, region: { cc: 'us', street: { taxis: [] } } } as never);
  const traffic = new Traffic(streets, {} as never, {} as never, {} as never, 3, {} as never, {} as never, {} as never, {} as never, 0);
  const [tail, back, front] = traffic['all'];
  const on = { road: { pts: [0, 0, 0, 0, 0, -100], half: 4 }, len: 100, s: [0, 100] };
  for (const [c, z, waiting] of [[tail, -8, back], [back, -28, front], [front, -34, back]] as const) {
    Object.assign(c, { on, z, s: c.base - z, rz: z + c.base, parts: [0, z, 0, c.front], stuck: 3, waiting });
  }
  // The tail has plenty of room but isn't part of the circle.
  traffic['untangle']();
  expect(tail.first).toBeUndefined();
  expect(back.first).toBeUndefined();
  expect(front.first?.room).toBeGreaterThan(10);
});
