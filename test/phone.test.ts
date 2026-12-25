import * as THREE from 'three';
import { expect, it } from 'vitest';
import { after } from '../src/machine';
import { slim } from '../src/scene/lean';
import { Thumb } from '../src/thumb';

const hand = () => {
  const told = { twice: 0, looked: 0, steered: false };
  return { told, thumb: new Thumb({ twice: () => { told.twice++; }, look: (dx) => { told.looked += dx; }, rests: (_, steering) => { told.steered ||= steering; } }) };
};
const tap = (t: Thumb, at: number, x = 200, y = 500, long = 0.07) => { t.down(1, x, y, at); t.up(1, at + long); };

it('changes to the jetpack for two short taps in the same place, and for nothing else', () => {
  const cases: [string, (t: Thumb) => void, number][] = [
    ['two taps', (t) => { tap(t, 0); tap(t, 0.2, 212, 508); }, 1],
    ['too slow', (t) => { tap(t, 0); tap(t, 0.5); }, 0],
    ['too far apart', (t) => { tap(t, 0); tap(t, 0.2, 320); }, 0],
    ['two strokes of the pedal', (t) => { tap(t, 0, 200, 500, 0.3); tap(t, 0.4, 200, 500, 0.3); }, 0],
    ['a tap, then holding', (t) => { tap(t, 0); tap(t, 0.2, 200, 500, 0.6); }, 0],
    ['two flicks', (t) => { for (const s of [0, 0.2]) { t.down(1, 200, 500, s); t.move(1, 240, 500); t.up(1, s + 0.07); } }, 0],
    ['four taps', (t) => { for (const s of [0, 0.2, 0.4, 0.6]) tap(t, s); }, 2],
    ['a finger that the browser took', (t) => { tap(t, 0); t.down(1, 200, 500, 0.2); t.up(1, 0.25, true); }, 0],
  ];
  for (const [what, act, times] of cases) { const { told, thumb } = hand(); act(thumb); expect(told.twice, what).toBe(times); }
});

it('learns to steer only from holding and turning together', () => {
  const { told, thumb } = hand();
  thumb.down(1, 200, 500, 0);
  thumb.move(1, 240, 500); thumb.read(0.15, 4, 400); // a flick
  thumb.move(1, 200, 500); thumb.read(0.8, 4, 400); // straight ahead
  thumb.move(1, 170, 570); thumb.read(1, 4, 400); // braking
  expect(told.steered).toBe(false);
  thumb.move(1, 170, 500); thumb.read(1.2, 4, 400);
  expect(told.steered).toBe(true);
});

it('pedals, steers and brakes from where the thumb came down', () => {
  const { told, thumb } = hand();
  thumb.down(1, 200, 500, 0);
  expect(thumb.read(0.1, 0, 400).go).toBe(0); // it could still be a tap
  expect(thumb.read(0.3, 0, 400)).toEqual({ go: 1, brake: 0, turn: 0 });
  thumb.move(1, 206, 500); expect(thumb.read(0.4, 0, 400).turn).toBe(0);
  thumb.move(1, 235, 500); const slow = thumb.read(0.5, 0, 400).turn, fast = thumb.read(0.5, 12, 400).turn;
  expect(slow).toBeGreaterThan(fast); expect(fast).toBeGreaterThan(0);
  // Way over to the right, and a little back is already less.
  thumb.move(1, 390, 500); expect(thumb.read(0.6, 0, 400).turn).toBe(1);
  thumb.move(1, 340, 500); expect(thumb.read(0.7, 0, 400).turn).toBeLessThan(0.6);
  thumb.up(1, 1); thumb.down(1, 200, 500, 2); thumb.move(1, 190, 560);
  expect(thumb.read(2.3, 5, 400)).toMatchObject({ go: 0 }); expect(thumb.read(2.3, 5, 400).brake).toBeGreaterThan(0.3);
  // A second finger only looks, and the first one goes on.
  thumb.down(2, 50, 100, 3); thumb.move(2, 90, 100); expect(told.looked).toBe(40); thumb.up(2, 3.05); expect(thumb.read(3.1, 5, 400).brake).toBeGreaterThan(0.3);
  thumb.up(1, 4); expect(thumb.read(4.1, 5, 400)).toEqual({ go: 0, brake: 0, turn: 0 }); expect(told.twice).toBe(0);
});

it('starts lighter after a death, and only then, and gets more after a good ride', () => {
  expect(after(null, false).step).toBe(3); // nobody knows this phone yet
  const well = { stage: 'riding', at: 90, away: true, well: true };
  expect(after({ step: 3, ...well }, false).step).toBe(2); expect(after({ step: 2, ...well }, false).step).toBe(1);
  expect(after({ step: 1, ...well }, false).step).toBe(1); // the first one of all only for those who ask for it
  expect(after({ step: 0, stage: 'the hills', at: 9 }, false)).toMatchObject({ step: 1, stage: '', died: { stage: 'the hills', at: 9, step: 0 } });
  // Where it died it goes again after two good rides, and never after a second death.
  let n = after({ step: 1, stage: 'the hills', at: 9 }, false);
  n = after({ ...n, ...well }, false); expect(n.step).toBe(2);
  n = after({ ...n, ...well }, false); expect(n.step).toBe(1);
  n = after({ ...n, stage: 'flying in', at: 12 }, false); expect(n.step).toBe(2);
  for (let i = 0; i < 4; i++) n = after({ ...n, ...well }, false);
  expect(n.step).toBe(2);
  // With nothing left to leave out it counts, until a start goes well.
  n = after({ step: 3, stage: 'the hills', at: 9 }, false); expect(n.ends).toBe(1);
  n = after({ ...n, stage: 'the hills', at: 9 }, false); expect(n.ends).toBe(2);
  expect(after({ ...n, ...well }, false).ends).toBeUndefined();
  expect(after({ step: 3, stage: 'riding', at: 60 }, false).step).toBe(3); // there is nothing lighter
  expect(after({ step: 1, stage: '', at: 4 }, false).step).toBe(1); // it said that it could not go on
  expect(after({ step: 1, stage: 'riding', at: 60, away: true }, false).step).toBe(1);
  expect(after({ step: 0, stage: 'the hills', at: 6, away: true }, true).step).toBe(0);
  const slow = after({ step: 0, stage: 'the hills', at: 50, away: true }, true); // had enough of waiting, but nothing died
  expect(slow.step).toBe(1); expect(slow.died).toBeUndefined();
});

it('gives the arrays of a model back, but not those of a flag that waves', () => {
  const of = (m: THREE.Mesh) => m.geometry.attributes.normal as THREE.BufferAttribute;
  const made = () => new THREE.Mesh(new THREE.PlaneGeometry(2, 1, 4, 2)), wave = (m: THREE.Mesh) => { m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals(); };
  const sent = (m: THREE.Mesh) => of(m).onUploadCallback(), size = 15 * 3;
  const wall = made(), flag = made(), clock = made();
  for (const m of [wall, flag, clock]) slim(m);
  wave(flag);
  for (const m of [wall, flag, clock]) sent(m);
  expect(of(wall).array.length).toBe(0); expect(of(flag).array.length).toBe(size);
  // The hands of a clock move much later. The card must never get fewer numbers than it has room for.
  const had = of(clock).version;
  wave(clock); expect(of(clock).version).toBe(had); expect(of(clock).array.length).toBe(size);
  wave(clock); expect(of(clock).version).toBe(had + 1); expect(of(clock).getZ(0)).toBeCloseTo(1);
});
