import { expect, it } from 'vitest';
import { Regatta } from '../src/landmarks/regatta/race';
import { BOW_Z, LONG } from '../src/landmarks/regatta/stroke';

it('keeps the eights in clear water through the finish, return and next start', () => {
  let resets = 0, returns = 0;
  for (let seed = 0; seed < 12; seed++) for (const eye of [{ x: 0, z: 0 }, { x: 3000, z: 0 }, { x: 760, z: 3 }]) {
    const r = new Regatta(seed), boats = [...r.shells, r.launch];
    const prev = boats.map(b => ({ x: b.x, z: b.z, u: 0, dx: 0, dz: 0, half: b === r.launch ? 3 : LONG / 2 }));
    expect(r.shells[r.leader].x + BOW_Z).toBeCloseTo(300, 5);
    let lead = r.leader, changes = 0, middle = 0, ready = false, again = false;
    for (let step = 0; step < 9000; step++) {
      r.update(0.1, eye);
      if (r.stage === 'race' && boats[r.leader].x !== Math.min(boats[0].x, boats[1].x, boats[2].x)) throw Error('wrong leader');
      for (let i = 0; i < boats.length; i++) {
        const b = boats[i], p = prev[i];
        if (!b.away && !(Math.hypot(b.x - p.x, b.z - p.z) <= 1)) throw Error('jump ' + JSON.stringify({ step, i, b, p }));
        if (b.away && Math.min(Math.hypot(eye.x - p.x, eye.z - p.z), Math.hypot(eye.x - 760, eye.z)) < 380) throw Error('visible reset');
        if (b.v > 7.001 || b.v < -0.001) throw Error('speed ' + JSON.stringify({ step, seed, i, b }));
        if (i < 5) {
          const s = r.shells[i];
          if (step && s.easy < 1 && (s.u - p.u + 1) % 1 > 0.2) throw Error('stroke ' + JSON.stringify({ step, seed, i, s, p }));
          p.u = s.u;
        }
        p.x = b.x; p.z = b.z; p.dx = Math.sin(b.yaw); p.dz = -Math.cos(b.yaw);
        for (let side = -1; side <= 1; side += 2) {
          const x = b.x + side * p.half * p.dx, z = b.z + side * p.half * p.dz;
          if (!(x >= -850 && x <= 1500 && (x < -340 ? z >= -100 && z <= 130 : x > 300 ? z >= -20 && z <= 60 : Math.abs(z) <= 23))) throw Error('ashore ' + JSON.stringify({ x, z }));
        }
      }
      // Project both ends of each keel onto every other keel within reach.
      for (const p of prev) for (const q of prev) {
        const x = p.x - q.x, z = p.z - q.z;
        if (p === q || x * x + z * z > 625) continue;
        for (let side = -1; side <= 1; side += 2) {
          const a = x + side * p.half * p.dx, b = z + side * p.half * p.dz;
          const d = Math.max(-q.half, Math.min(q.half, a * q.dx + b * q.dz));
          if (Math.hypot(a - d * q.dx, b - d * q.dz) < 7) throw Error('too close ' + JSON.stringify({ step, p, q }));
        }
      }
      if (!ready && r.stage === 'race' && lead !== r.leader) {
        changes++; lead = r.leader; const x = boats[lead].x + BOW_Z;
        if (x < 260 && x > -100) middle++;
      }
      if (!ready && r.stage === 'ready') { ready = true; if (r.launch.away) resets++; else returns++; }
      if (ready && r.stage === 'race' && boats[r.leader].x + BOW_Z <= 300) { again = true; break; }
    }
    expect(again && changes >= 2 && middle >= 1).toBe(true);
  }
  expect([resets, returns]).toEqual([24, 12]);
  const late = new Regatta(1), steady = new Regatta(1), eye = { x: 0, z: 0 };
  late.update(5, eye);
  for (let k = 0; k < 20; k++) steady.update(0.1, eye);
  expect(late.shells).toEqual(steady.shells);
});
