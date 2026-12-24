import { expect, test } from 'vitest';
import { clamp } from '../src/shared/geo';
import { band, Streets } from '../src/scene/streets';
import { Walkers } from '../src/scene/walkers';

// Somebody walks or runs along a sidewalk on which the bike stands, along it or across it.
test('people go around the bike and never through it', () => {
  const { round } = Walkers.prototype as never as { round: (this: unknown, f: unknown, me: unknown, dx: number, dz: number, dt: number) => number }, dt = 1 / 30;
  for (const walk of [2.4, 5]) for (const turn of [0, 0.6, Math.PI / 2]) for (const where of [0.25, 0.5, 0.75]) for (const dir of [1, -1]) for (const want of [1.2, 3.2]) for (const k of [0, 0.5, 1]) {
    const road = { rank: 1, half: 4, verge: 0, walk, pts: [0, 0, 60, 0, 0, -60] } as never, on = { road, len: 120, s: [0, 120] }, [w, e] = band(road);
    const streets = { at: Streets.prototype.at, paved: (_: unknown, x: number) => Math.abs(x) > 4 && Math.abs(x) < 4 + walk }, spot = streets.at(on, 60, 4 + walk * where), yaw = Math.atan2(spot.dx, -spot.dz) + turn, sin = Math.sin(yaw), cos = -Math.cos(yaw);
    const f = { on, s: 60 - 12 * dir, dir, off: w + (e - w) * k, aside: 0, v: want, want, side: 0, stuck: 0, seed: 0.5, x: 0, z: 0 }; let near = 9;
    for (let t = 0; t < 30 && Math.abs(f.s - 60) < 13; t += dt) {
      const q = streets.at(on, f.s, f.off); f.x = q.x; f.z = q.z; const x = f.x - spot.x, z = f.z - spot.z, go = Math.hypot(x, z) < 6.5 ? round.call({ streets }, f, { x: spot.x, z: spot.z, yaw }, q.dx, q.dz, dt) : 1, move = clamp(f.aside, -0.95 * dt, 0.95 * dt), along = clamp(x * sin + z * cos, -0.7, 0.8);
      near = Math.min(near, Math.hypot(x - sin * along, z - cos * along));
      f.aside -= move; f.off += move; f.v = go ? Math.min(Math.max(want * go, f.v - 3.2 * dt), f.v + 2 * dt) : Math.max(0, f.v - 3.2 * dt); f.s += f.v * dt * f.dir;
    }
    const what = `walk ${walk} turn ${turn} where ${where} dir ${dir} want ${want} k ${k}`;
    expect(near, what).toBeGreaterThan(0.5);
    // Where there is room they get past, and otherwise they turn back: nobody stays there for ever.
    expect(Math.abs(f.s - 60), what).toBeGreaterThan(12); if (walk > 4) expect((f.s - 60) * dir, what).toBeGreaterThan(0);
  }
});
