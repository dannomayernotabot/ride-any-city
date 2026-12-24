import * as THREE from 'three';
import { alive, sewn } from './animals';
import { Many } from './many';
import type { Sewing } from './wear';

// Bikes and kick scooters, for those who ride them and for hire at the kerb. They look to -z. The pedals and the bar are where src/scene/poses.ts puts feet and hands.

type V = [number, number, number];
const FRAME = 0, BLACK = 1, METAL = 2, SECOND = 3, LAMP = 4, REAR = 5, INKS = [0xffffff, 0x131415, 0x9a9fa2, 0xd8dad6, 0xfff2d8, 0xc01810];
/** Limbs: 0 the frame, 1 the rear wheel, 2 the front wheel, 3 the crank, 4 fork and bar, 5 and 6 the pedals, left and right. */
const ROLL = (rear: V, front: V, r: number, crank: V, axis: number) => /* glsl */ `
  float a = -go.x / ${r.toFixed(3)}, k = -go.y * 6.28319;
  if (limb > .5 && limb < 1.5) turn_(p, n, vec3(${rear.join(', ')}), a); else if (limb > 1.5 && limb < 2.5) turn_(p, n, vec3(${front.join(', ')}), a);
  else if (limb > 2.5 && limb < 3.5) turn_(p, n, vec3(${crank.join(', ')}), k); else if (limb > 4.5) { float w = k + (limb > 5.5 ? 3.14159 : 0.); p.y += ${'.165'} * (cos(w) - (limb > 5.5 ? -1. : 1.)); p.z += ${'.165'} * sin(w); }
  if ((limb > 1.5 && limb < 2.5) || (limb > 3.5 && limb < 4.5)) { float s = sin(go.z), c = cos(go.z), z = p.z - ${axis.toFixed(3)}; p.xz = vec2(p.x * c - z * s, p.x * s + z * c + ${axis.toFixed(3)}); }`;
const ring = (w: Sewing, at: V, r: number, t: number, ink: number, n: number, m: number) => { const rows: V[][] = Array.from({ length: m + 1 }, (_, j) => { const b = (j / m) * Math.PI * 2; return Array.from({ length: n }, (_, i): V => { const a = (i / n) * Math.PI * 2, q = r + Math.cos(b) * t; return [at[0] + Math.sin(b) * t, at[1] + Math.cos(a) * q, at[2] + Math.sin(a) * q]; }); }); w.net(rows, ink); };

const R = 0.342, BACK: V = [0, R, 0.5], FORE: V = [0, R, -0.58], CRANK: V = [0, 0.29, 0.09];
/** town: with mudguards, a basket and a low step, as bikes for hire have it. */
const bike = (town: boolean, fine: boolean) => (w: Sewing) => {
  const n = fine ? 7 : 3, bar = (a: V, b: V, r: number, ink: number) => w.tube([a, b], r, ink, n);
  for (const [k, at] of [[1, BACK], [2, FORE]] as const) {
    w.joint = k; if (fine) { ring(w, at, R - 0.016, town ? 0.024 : 0.017, BLACK, 28, 6); ring(w, at, R - 0.042, 0.011, METAL, 26, 4); w.lathe([-0.045, at[1], at[2]], [1, 0, 0], [[0, 0.001], [0, 0.02], [0.03, 0.026], [0.06, 0.026], [0.09, 0.02], [0.09, 0.001]], METAL, 8); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI, c = Math.cos(a) * (R - 0.04), s = Math.sin(a) * (R - 0.04); w.tube([[0.012, at[1] + c, at[2] + s], [-0.012, at[1] - c, at[2] - s]], 0.0013, METAL, 3); } }
    else w.net([R, R - 0.045].map((r) => Array.from({ length: 12 }, (_, i): V => { const a = (i / 12) * Math.PI * 2; return [0, at[1] + Math.cos(a) * r, at[2] + Math.sin(a) * r]; })), BLACK);
  }
  w.joint = 0; const seat: V = [0, 0.8, 0.235], head: V = [0, 0.84, -0.36], low: V = [0, 0.68, -0.41], thick = town ? 1.7 : 1;
  bar(CRANK, seat, 0.016 * (town ? 1.3 : 1), FRAME); bar(CRANK, low, 0.019 * thick, FRAME); if (!town) bar(seat, head, 0.015, FRAME); else bar([0, 0.5, 0.155], [0, 0.72, -0.4], 0.02, FRAME); bar(low, head, 0.02 * (town ? 1.3 : 1), FRAME);
  for (const e of [-1, 1]) { bar([e * 0.055, BACK[1], BACK[2]], [e * 0.03, CRANK[1], CRANK[2]], 0.0095, FRAME); bar([e * 0.055, BACK[1], BACK[2]], [e * 0.015, town ? 0.6 : 0.76, 0.215], 0.008, FRAME); }
  bar(seat, [0, 0.9, 0.262], 0.0135, METAL);
  w.lump([0, 0.925, 0.29], [0.075, 0.025, 0.07], BLACK, 0.2, fine ? 10 : 5, fine ? 5 : 2); w.lump([0, 0.925, 0.2], [0.026, 0.02, 0.12], BLACK, 0.2, fine ? 8 : 4, fine ? 5 : 2);
  if (fine) { w.lathe([0.035, CRANK[1], CRANK[2]], [1, 0, 0], [[0, 0.001], [0, 0.085], [0.006, 0.085], [0.006, 0.001]], METAL, 18); for (const y of [1, -1]) w.tube([[0.04, CRANK[1] + y * 0.084, CRANK[2]], [0.04, BACK[1] + y * 0.032, BACK[2]]], 0.0045, BLACK, 3); }
  if (town) { // Mudguards, a battery in the tube, lamps.
    for (const [at, k, a0, a1] of [[BACK, 0, -1.2, 1.3], [FORE, 4, -0.9, 1.1]] as const) { w.joint = k; w.net([-0.032, 0, 0.032].map((x) => Array.from({ length: fine ? 12 : 5 }, (_, i): V => { const a = a0 + ((a1 - a0) * i) / (fine ? 11 : 4), r = R + 0.035 - Math.abs(x) * 0.5; return [x, at[1] + Math.cos(a) * r, at[2] + Math.sin(a) * r]; })), SECOND, 1, false); }
    w.joint = 0; if (fine) w.lump([0, 0.62, 0.5 + R + 0.0], [0.035, 0.03, 0.012], REAR, 0.6, 8, 4);
  }
  w.joint = 3; for (const e of [-1, 1]) w.tube([[e * 0.06, CRANK[1], CRANK[2]], [e * 0.068, CRANK[1] - e * 0.165, CRANK[2]]], fine ? 0.0095 : 0.012, METAL, n);
  w.joint = 5; w.lump([-0.115, CRANK[1] + 0.165, CRANK[2]], [0.048, 0.011, 0.04], BLACK, 0.8, 6, 3); w.joint = 6; w.lump([0.115, CRANK[1] - 0.165, CRANK[2]], [0.048, 0.011, 0.04], BLACK, 0.8, 6, 3);
  w.joint = 4; for (const e of [-1, 1]) { bar([e * 0.055, FORE[1], FORE[2]], [e * 0.042, 0.66, -0.43], 0.011, town ? SECOND : FRAME); }
  bar([-0.042, 0.665, -0.43], [0.042, 0.665, -0.43], 0.016, FRAME); bar(head, [0, 1.0, -0.4], 0.014, METAL);
  w.tube(fine ? [[-0.33, 1.005, -0.19], [-0.24, 1.01, -0.24], [-0.12, 1.01, -0.36], [0, 1.0, -0.4], [0.12, 1.01, -0.36], [0.24, 1.01, -0.24], [0.33, 1.005, -0.19]] : [[-0.33, 1.005, -0.19], [0, 1.0, -0.4], [0.33, 1.005, -0.19]], 0.0125, METAL, n);
  if (fine) for (const e of [-1, 1]) { w.tube([[e * 0.34, 1.004, -0.183], [e * 0.245, 1.01, -0.236]], 0.018, BLACK, 7); w.tube([[e * 0.23, 1.0, -0.26], [e * 0.29, 0.985, -0.265]], 0.006, BLACK, 4); }
  if (town) { w.lump([0, 0.9, -0.62], [0.19, 0.12, 0.13], BLACK, 0.75, fine ? 12 : 6, fine ? 5 : 2); if (fine) w.lump([0, 0.76, -0.62 - 0.12], [0.03, 0.03, 0.02], LAMP, 0.4, 8, 4); } else if (fine) w.lump([0, 1.02, -0.44], [0.018, 0.018, 0.03], LAMP, 0.4, 8, 4);
};
const SW: V = [0, 0.125, 0.46], SF: V = [0, 0.125, -0.52];
const scooter = (fine: boolean) => (w: Sewing) => {
  const n = fine ? 8 : 4;
  for (const [k, at] of [[1, SW], [2, SF]] as const) { w.joint = k; w.lathe([-0.03, at[1], at[2]], [1, 0, 0], fine ? [[0, 0.001], [0, 0.075], [0, 0.09], [0.008, 0.122], [0.052, 0.122], [0.06, 0.09], [0.06, 0.001]] : [[0, 0.001], [0, 0.122], [0.06, 0.122], [0.06, 0.001]], (i) => (i < 2 || i === 6 ? METAL : BLACK), fine ? 18 : 8); }
  w.joint = 0; w.lump([0, 0.125, 0.02], [0.085, 0.034, 0.36], BLACK, 0.85, fine ? 14 : 6, fine ? 5 : 2); w.lump([0, 0.162, 0.03], [0.07, 0.005, 0.31], METAL, 0.85, 8, 2, [1, 0, 0], [0, 1, 0], 0.3); w.tube([[0, 0.15, -0.3], [0, 0.26, -0.42]], 0.034, FRAME, n);
  w.net([-0.045, 0, 0.045].map((x) => Array.from({ length: fine ? 9 : 4 }, (_, i): V => { const a = -0.9 + (2 * i) / (fine ? 8 : 3), r = 0.155 - Math.abs(x) * 0.3; return [x, SW[1] + Math.cos(a) * r, SW[2] + Math.sin(a) * r]; })), FRAME, 1, false); if (fine) w.lump([0, 0.25, 0.575], [0.03, 0.018, 0.01], REAR, 0.5, 8, 4);
  w.joint = 4; w.tube([[0, 0.3, -0.455], [0, 1.1, -0.385]], fine ? 0.027 : 0.03, FRAME, n); w.lump([0, 0.27, -0.49], [0.05, 0.05, 0.09], FRAME, 0.6, n, 4); w.tube([[-0.25, 1.1, -0.37], [0, 1.11, -0.385], [0.25, 1.1, -0.37]], 0.014, BLACK, n);
  if (fine) { for (const e of [-1, 1]) w.tube([[e * 0.26, 1.1, -0.368], [e * 0.15, 1.106, -0.375]], 0.018, BLACK, 7); w.lump([0, 1.135, -0.385], [0.04, 0.02, 0.05], BLACK, 0.6, 8, 4); w.lump([0, 0.98, -0.425], [0.026, 0.026, 0.02], LAMP, 0.4, 8, 4); }
};

/** Kinds of two wheels: a bike of one's own, a bike for hire, a scooter for hire. */
export const TWO = { bike: 0, hire: 1, scooter: 2 };
/** All bikes and scooters that are near. Those farther off are drawn with a tenth of the triangles. */
export class Wheels {
  readonly group = new THREE.Group(); private rows: [Many, Many][];
  constructor(near = 24, far = 160) {
    const look = alive(ROLL(BACK, FORE, R, CRANK, -0.42), 'bike', 0.45), small = alive(ROLL(SW, SF, 0.122, CRANK, -0.42), 'scooter', 0.45);
    this.rows = [[bike(false, true), bike(false, false), look], [bike(true, true), bike(true, false), look], [scooter(true), scooter(false), small]].map((row) => { const [a, b, m] = row as [(w: Sewing) => void, (w: Sewing) => void, THREE.MeshStandardMaterial], many = (g: (w: Sewing) => void, max: number, dark: boolean) => { const q = new Many(sewn(g, INKS), m, max, dark, true, 'go', true); q.mesh.receiveShadow = true; if (dark) q.mesh.customDepthMaterial = m.userData.shade; this.group.add(q.mesh); return q; }; return [many(a, near, true), many(b, far, false)]; });
    for (const r of this.rows) for (const m of r) m.done();
  }
  begin() { for (const r of this.rows) for (const m of r) m.n = 0; }
  /** rolled: metres. crank: where the pedals are, from 0 to 1. */
  put(kind: number, colour: THREE.Color, x: number, y: number, z: number, yaw: number, away: number, pitch = 0, bank = 0, rolled = 0, crank = 0.25, steer = 0, who: object | null = null) {
    const [near, far] = this.rows[kind], m = away < 24 && !near.full ? near : far; if (m.full) return;
    const i = m.add(x, y, z, yaw, pitch, 1, bank); m.tint(i, colour); m.own!.setXYZ(i, rolled, crank, steer); m.follow(i, who, yaw);
  }
  done() { for (const r of this.rows) for (const m of r) m.done(); }
  /** One of them as a plain shape, for what stands still. */
  static plain(kind: number): THREE.BufferGeometry { const g = sewn(kind === TWO.scooter ? scooter(false) : bike(kind === TWO.hire, false), INKS); g.deleteAttribute('limb'); return g; }
  close() { this.group.removeFromParent(); for (const r of this.rows) for (const m of r) { m.mesh.geometry.dispose(); m.mesh.dispose(); } }
}
