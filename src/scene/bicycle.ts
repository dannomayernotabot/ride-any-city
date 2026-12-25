import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LEATHER, METAL, PAINTED, patch, RUBBER } from './materials';
import { bar, box } from './models';
import { lights, READABLE } from './readable';
import { WHEELS } from '../manner';

// The bicycle that is seen from behind. x to the right, y up from the street, z to the back, in metres; between the wheels lies the middle.

type V = [number, number, number];
const TYRE = 8, CHAIN = 9, RED = 10, WHITE = 11, SHINE = 12;
/** Where everything is that the rider touches or that turns. */
export const BIKE = {
  ...WHEELS,
  crank: [0.28, 0.095] as [number, number], arm: 0.172, pedal: 0.138, /** Top of a pedal above its axle. */ sole: 0.013,
  saddle: [0.925, 0.29] as [number, number], /** The rear light at the post. */ tail: [0.853, 0.316] as [number, number],
  /** A point on the axis of the handlebars, and which way it goes up. */ steer: new THREE.Vector3(0, 0.3294, -0.5396), axis: new THREE.Vector3(0, 0.94552, 0.32557),
  /** The middle of a grip and the way along it to its end, for the right hand. */ grip: new THREE.Vector3(0.268, 0.967, -0.398), along: new THREE.Vector3(0.983, -0.02, 0.18).normalize(), thick: 0.0168,
  /** Teeth in front and at the back, middle gear: how far one turn of the pedals goes. */ ring: 0.086, cog: 0.036,
};
const { rear: ZR, front: ZF, wheel: R, crank: [CY, CZ] } = BIKE, S = BIKE.steer, U = BIKE.axis;
const axisAt = (y: number, ahead = 0): V => { const t = (y - S.y) / U.y; return [0, y + ahead * 0.32557, S.z + U.z * t - ahead * 0.94552]; };
const SILVER = 0xb9bdc0, STEEL = 0x8d9296, BLACK = 0x121315, GREEN = 0x1b5540, CREAM = 0xd9ccaa, TAN = 0x6f4426;

class Bench {
  private parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, part: number, colour: number, run?: Float32Array) {
    const o = g.index ? g : g, n = o.attributes.position.count, c = new THREE.Color(colour), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    for (const k of Object.keys(o.attributes)) if (k !== 'position' && k !== 'normal') o.deleteAttribute(k);
    if (!o.index) o.setIndex(Array.from({ length: n }, (_, i) => i));
    o.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.setAttribute('part', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1)); o.setAttribute('run', new THREE.BufferAttribute(run ?? new Float32Array(n), 1));
    this.parts.push(o);
    return this;
  }
  done() { return mergeGeometries(this.parts)!; }
}
const v3 = (p: V) => new THREE.Vector3(...p);
const tube = (p: V[], r: number, n = 24, sides = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(v3)), n, r, sides);
const both = (f: (s: 1 | -1) => void) => { f(1); f(-1); };
/** Turns a line of points (how far out, how far along) around the x axis: hubs, rims, tyres. */
const spin = (p: [number, number][], n: number) => new THREE.LatheGeometry(p.map(([r, x]) => new THREE.Vector2(r, x)), n).rotateZ(-Math.PI / 2);
/** A strip that goes around the wheel, for mudguards. Angles start at the front and go up and over to the back. */
function guard(r: number, wide: number, a0: number, a1: number, z: number, lift = 0, under = false): THREE.BufferGeometry {
  const p: number[] = [], idx: number[] = [], n = 52, prof: [number, number][] = lift ? [[-1, 0.0063], [1, 0.0063]] : [[-1, -0.016], [-0.9, -0.004], [-0.5, 0.004], [0, 0.0065], [0.5, 0.004], [0.9, -0.004], [1, -0.016]], m = prof.length;
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n, end = Math.min(1, Math.min(i, n - i) / 2 + 0.55); for (const [x, y] of prof) { const q = r + y + lift; p.push(x * wide * end, R + Math.sin(a) * q, z - Math.cos(a) * q); } }
  for (let i = 0; i < n; i++) for (let j = 0; j + 1 < m; j++) { const a = i * m + j; if (under) idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); else idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** The path of the chain in the plane of the wheels: around every circle, the third one the other way round. */
function chainPath(): [number, number][] {
  const c: [number, number, number, number][] = [[CZ, CY, BIKE.ring, 1], [ZR + 0.012, R - 0.125, 0.02, 1], [ZR + 0.03, R - 0.062, 0.02, -1], [ZR, R, BIKE.cog, 1]], out: [number, number][] = [], n = c.length, legs: { p: [number, number]; q: [number, number] }[] = [];
  for (let i = 0; i < n; i++) { const [x0, y0, r0, s0] = c[i], [x1, y1, r1, s1] = c[(i + 1) % n], dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy), a = r0 * s0, b = r1 * s1, k = (a - b) / d, h = Math.sqrt(1 - k * k), nx = (dx * k + dy * h) / d, ny = (dy * k - dx * h) / d; legs.push({ p: [x0 + nx * a, y0 + ny * a], q: [x1 + nx * b, y1 + ny * b] }); }
  for (let i = 0; i < n; i++) {
    const { p, q } = legs[i], next = legs[(i + 1) % n].p, [x, y, r, s] = c[(i + 1) % n]; for (let k = 0; k < 6; k++) out.push([p[0] + ((q[0] - p[0]) * k) / 6, p[1] + ((q[1] - p[1]) * k) / 6]);
    const a = Math.atan2(q[1] - y, q[0] - x); let b = Math.atan2(next[1] - y, next[0] - x); while (s > 0 && b < a) b += Math.PI * 2; while (s < 0 && b > a) b -= Math.PI * 2;
    const m = Math.max(2, Math.ceil(Math.abs(b - a) / 0.22)); for (let k = 0; k < m; k++) { const e = a + ((b - a) * k) / m; out.push([x + Math.cos(e) * r, y + Math.sin(e) * r]); }
  }
  return out;
}

function frame(): THREE.BufferGeometry {
  const b = new Bench(), green = (p: V, q: V, r0: number, r1 = r0) => b.add(bar(p, q, r0, r1, 16), PAINTED, GREEN), ring = (p: V, q: V, r: number, c = CREAM, m = PAINTED) => b.add(bar(p, q, r, r, 18), m, c);
  const seat = (y: number): V => [0, y, CZ + ((y - CY) * 0.3007) / 0.9537], mixV = (p: V, q: V, t: number): V => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  // Tubes, and sleeves with a cream edge where they meet.
  const top0 = seat(0.738), top1 = axisAt(0.862), low1 = axisAt(0.782), bb: V = [0, CY, CZ];
  green(seat(CY), seat(0.79), 0.0148); green(axisAt(0.742), axisAt(0.902), 0.0185); green(top0, top1, 0.0135); green(bb, low1, 0.0165);
  b.add(bar([-0.036, CY, CZ], [0.036, CY, CZ], 0.0205, 0.0205, 20), PAINTED, GREEN);
  both((s) => {
    green([0.022 * s, CY - 0.002, CZ + 0.02], [0.064 * s, R - 0.004, ZR - 0.012], 0.0105, 0.0072); green([0.012 * s, 0.752, seat(0.752)[2] + 0.004], [0.064 * s, R + 0.006, ZR - 0.004], 0.0078, 0.0062);
    b.add(box(0.006, 0.05, 0.034, 0.066 * s, R - 0.004, ZR), PAINTED, GREEN);
  });
  for (const [p, q, r] of [[top0, top1, 0.0162], [bb, low1, 0.0192]] as [V, V, number][]) { green(mixV(p, q, 0), mixV(p, q, 0.075), r); ring(mixV(p, q, 0.075), mixV(p, q, 0.079), r * 1.01); green(mixV(p, q, 0.92), mixV(p, q, 1), r); ring(mixV(p, q, 0.916), mixV(p, q, 0.92), r * 1.01); }
  green(seat(0.71), seat(0.792), 0.0172); ring(seat(0.792), seat(0.797), 0.0176); ring(seat(0.707), seat(0.71), 0.0174); ring(axisAt(0.744), axisAt(0.752), 0.0212, SILVER, METAL); ring(axisAt(0.894), axisAt(0.904), 0.0212, SILVER, METAL);
  green([-0.03, 0.62, ZR - 0.265], [0.03, 0.62, ZR - 0.265], 0.006);
  // Seat post and a saddle of leather on steel rails.
  b.add(bar(seat(0.78), seat(0.888), 0.0136, 0.0136, 16), METAL, SILVER); b.add(bar(seat(0.796), seat(0.806), 0.019, 0.019, 16), METAL, 0x2b2e31);
  const [SY, SZ] = BIKE.saddle, p: number[] = [], idx: number[] = [], nu = 22, nv = 26;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const t = j / nv, u = (i / nu) * 2 - 1, wide = (0.0185 + 0.057 * THREE.MathUtils.smoothstep(t, 0.42, 0.86)) * Math.min(1, Math.sqrt(Math.max(0, 1 - ((t - 0.5) / 0.5) ** 8)) + 0.04), a = u * 1.5, over = Math.abs(u) > 0.62 ? (Math.abs(u) - 0.62) / 0.38 : 0;
    p.push(Math.sin(a) * wide * (1 - over * 0.05), SY - 0.012 * Math.sin(t * Math.PI) + 0.012 * THREE.MathUtils.smoothstep(t, 0.7, 1) - (1 - Math.cos(a)) * wide * 0.42 - over * (0.03 - 0.012 * Math.sin(t * 3.1)), SZ - 0.165 + t * 0.275);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; idx.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); }
  const hide = new THREE.BufferGeometry(); hide.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); hide.setIndex(idx); hide.computeVertexNormals();
  b.add(hide, LEATHER, TAN);
  both((s) => { b.add(tube([[0.008 * s, SY - 0.03, SZ - 0.15], [0.022 * s, SY - 0.05, SZ - 0.05], [0.022 * s, SY - 0.05, SZ + 0.03], [0.05 * s, SY - 0.022, SZ + 0.095]], 0.0034, 16, 7), METAL, SILVER); for (const k of [0.3, 0.62]) b.add(new THREE.SphereGeometry(0.0045, 8, 5).scale(1, 1, 0.5).translate(0.062 * s * k * 1.6, SY - 0.004 - k * 0.016, SZ + 0.107), METAL, 0xb98a3e); });
  b.add(box(0.05, 0.02, 0.04, 0, SY - 0.047, SZ - 0.005), METAL, 0x2b2e31);
  // Mudguard with its stays, a red lamp at the post and a reflector.
  b.add(guard(R + 0.024, 0.027, -0.1, 3.42, ZR), PAINTED, GREEN); b.add(guard(R + 0.024, 0.004, -0.06, 3.38, ZR, 0.0012), PAINTED, CREAM); b.add(guard(R + 0.0225, 0.0265, -0.1, 3.42, ZR, 0, true), RUBBER, BLACK);
  both((s) => { for (const a of [2.55, 3.2]) b.add(bar([0.066 * s, R, ZR], [0.026 * s, R + Math.sin(a) * (R + 0.018), ZR - Math.cos(a) * (R + 0.018)], 0.0021, 0.0021, 6), METAL, SILVER); });
  b.add(bar([0, 0.853, seat(0.85)[2] + 0.012], [0, 0.853, seat(0.85)[2] + 0.036], 0.0165, 0.0185, 18), RUBBER, BLACK); b.add(bar([0, 0.853, seat(0.85)[2] + 0.036], [0, 0.853, seat(0.85)[2] + 0.041], 0.0165, 0.0145, 18), RED, 0xff2a18);
  b.add(box(0.042, 0.03, 0.007).rotateX(0.35).translate(0, R + Math.sin(2.92) * (R + 0.036), ZR - Math.cos(2.92) * (R + 0.036)), SHINE, 0x9c1712);
  // The back brake, its cable along the top tube, and the cable to the gears.
  both((s) => { b.add(tube([[0.004 * s, 0.632, ZR - 0.245], [0.036 * s, 0.628, ZR - 0.235], [0.04 * s, 0.6, ZR - 0.226], [0.026 * s, 0.582, ZR - 0.222]], 0.0055, 12, 7), METAL, 0x2b2e31); b.add(box(0.009, 0.012, 0.04, 0.0175 * s, 0.582, ZR - 0.215), RUBBER, BLACK); });
  b.add(tube([axisAt(0.852, 0.02), [0.004, 0.835, -0.24], [0.003, 0.783, 0.05], [0.003, 0.735, 0.225], [0.003, 0.69, 0.262], [0.012, 0.645, ZR - 0.25]], 0.0024, 40, 6), RUBBER, BLACK);
  b.add(tube([[0.016, 0.72, -0.31], [0.02, 0.5, -0.12], [0.02, 0.29, 0.07], [0.04, 0.27, 0.16], [0.066, 0.31, 0.45], [0.075, 0.3, 0.56], [0.068, 0.262, ZR + 0.045]], 0.0022, 44, 6), RUBBER, BLACK);
  // The gears: sprockets, and the arm with two small wheels that keeps the chain tight.
  for (let i = 0; i < 7; i++) b.add(spin([[0.012, 0], [0.024 + i * 0.0034, 0], [0.024 + i * 0.0034, 0.0016], [0.012, 0.0016]], 30).translate(0.05 - i * 0.0042, R, ZR), METAL, i % 2 ? 0x9a9ea2 : STEEL);
  b.add(box(0.012, 0.042, 0.022, 0.066, R - 0.035, ZR + 0.022), METAL, 0x34383c); b.add(bar([0.06, R - 0.056, ZR + 0.03], [0.06, R - 0.13, ZR + 0.012], 0.0085, 0.0075, 10).scale(1, 1, 1), METAL, 0x34383c);
  for (const [y, z] of [[R - 0.062, ZR + 0.03], [R - 0.125, ZR + 0.012]] as const) b.add(spin([[0.003, 0], [0.018, 0], [0.018, 0.005], [0.003, 0.005]], 16).translate(0.043, y, z), RUBBER, BLACK);
  // The bottle in its cage.
  const dir = new THREE.Vector3(...low1).sub(v3(bb)).normalize(), side = new THREE.Vector3(0, dir.z, -dir.y).multiplyScalar(dir.z < 0 ? -1 : 1), foot = v3(bb).addScaledVector(dir, 0.17).addScaledVector(side, 0.054), on = (t: number, out = 0): V => foot.clone().addScaledVector(dir, t).addScaledVector(side, out).toArray() as V;
  const flask: [number, number][] = [[0, 0], [0.034, 0.001], [0.0365, 0.006], [0.0365, 0.075], [0.034, 0.08], [0.034, 0.09], [0.0365, 0.095], [0.0365, 0.138], [0.031, 0.152], [0.03, 0.155]];
  const stand = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), bottle = (l: [number, number][]) => new THREE.LatheGeometry(l.map(([r, y]) => new THREE.Vector2(r, y)), 24).applyQuaternion(stand).translate(foot.x, foot.y, foot.z);
  b.add(bottle(flask), PAINTED, 0xcfd6d2); b.add(bottle([[0.0315, 0.152], [0.033, 0.156], [0.032, 0.17], [0.014, 0.176], [0.0125, 0.178], [0.0115, 0.196], [0.007, 0.198], [0, 0.198]]), RUBBER, 0xb0502a);
  both((s) => { b.add(tube([on(-0.004, -0.036), [0.028 * s, on(0.03, -0.02)[1], on(0.03, -0.02)[2]], [0.039 * s, on(0.085, 0.006)[1], on(0.085, 0.006)[2]], [0.02 * s, on(0.1, 0.034)[1], on(0.1, 0.034)[2]], on(0.098, 0.04)], 0.0024, 20, 6), METAL, SILVER); });
  // The chain. How far along a point is goes with it, so that the links can run.
  const path = chainPath(), n = path.length, cp: number[] = [], ci: number[] = [], run: number[] = []; let far = 0;
  for (let i = 0; i <= n; i++) {
    const a = path[(i + n - 1) % n], q = path[i % n], c = path[(i + 1) % n]; let tx = c[0] - a[0], ty = c[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; if (i) far += Math.hypot(q[0] - path[i - 1][0], q[1] - path[i - 1][1]);
    for (const [x, h] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { cp.push(0.0435 + x * 0.0036, q[1] + tx * h * 0.0042, q[0] - ty * h * 0.0042); run.push(far); }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, c = i * 4 + ((k + 1) % 4); ci.push(a, c, a + 4, c, c + 4, a + 4); }
  const chain = new THREE.BufferGeometry(); chain.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); chain.setIndex(ci); chain.computeVertexNormals();
  b.add(chain, CHAIN, 0xffffff, new Float32Array(run));
  return b.done();
}

function steering(): THREE.BufferGeometry {
  const b = new Bench();
  // Fork: a crown and two blades that bend forward at the end.
  b.add(bar(axisAt(0.712), axisAt(0.744), 0.0165, 0.0165, 16), PAINTED, GREEN); b.add(new THREE.CapsuleGeometry(0.0125, 0.082, 5, 14).rotateZ(Math.PI / 2).translate(...axisAt(0.722)), METAL, SILVER);
  both((s) => { const at = (y: number, out: number, x: number): V => { const q = axisAt(y, out); return [x * s, q[1], q[2]]; }; b.add(tube([at(0.722, 0, 0.044), at(0.62, 0, 0.0465), at(0.53, 0.003, 0.0485), at(0.45, 0.014, 0.0505), at(0.385, 0.031, 0.052), [0.052 * s, R + 0.002, ZF]], 0.0098, 30, 10), PAINTED, GREEN); b.add(box(0.006, 0.034, 0.024, 0.054 * s, R, ZF), METAL, SILVER); b.add(bar([0.045 * s, 0.7, axisAt(0.7)[2]], [0.0465 * s, 0.66, axisAt(0.66)[2]], 0.0112, 0.0106, 12), PAINTED, CREAM); });
  // Stem, bar, wound grips with silver ends.
  const top = axisAt(0.944), clamp: V = [0, 0.948, -0.432], [gx, gy, gz] = BIKE.grip.toArray(), al = BIKE.along;
  b.add(bar(axisAt(0.904), axisAt(0.922), 0.0185, 0.0185, 16), METAL, 0x2b2e31); b.add(bar(axisAt(0.922), axisAt(0.953), 0.0195, 0.0195, 18), METAL, SILVER); b.add(bar([0, top[1] - 0.008, top[2]], clamp, 0.0155, 0.0135, 16), METAL, SILVER); b.add(bar([-0.024, clamp[1], clamp[2]], [0.024, clamp[1], clamp[2]], 0.021, 0.021, 18), METAL, SILVER);
  const on = (s: number, t: number, dy = 0, dz = 0): V => [s * (gx + al.x * t), gy + al.y * t + dy, gz + al.z * t + dz];
  b.add(tube([on(-1, 0.068), on(-1, -0.02), on(-1, -0.075), [-0.12, 0.96, -0.428], [-0.05, 0.948, -0.432], [0, 0.948, -0.432], [0.05, 0.948, -0.432], [0.12, 0.96, -0.428], on(1, -0.075), on(1, -0.02), on(1, 0.068)], 0.0118, 70, 14), METAL, SILVER);
  both((s) => {
    for (let i = 0; i < 10; i++) b.add(bar(on(s, -0.066 + i * 0.0132), on(s, -0.0545 + i * 0.0132), BIKE.thick, BIKE.thick * 0.965, 14), LEATHER, i % 2 ? TAN : 0x7a4b2a);
    b.add(bar(on(s, 0.066), on(s, 0.073), 0.0185, 0.016, 14), METAL, SILVER);
    // Brake lever in front of the fingers, and its cable.
    b.add(bar(on(s, -0.088), on(s, -0.074), 0.0165, 0.0165, 14), METAL, 0x2b2e31); b.add(tube([on(s, -0.083, -0.004, -0.014), on(s, -0.06, -0.012, -0.042), on(s, -0.01, -0.019, -0.05), on(s, 0.045, -0.021, -0.046)], 0.0052, 18, 8), METAL, SILVER);
  });
  const lamp = axisAt(0.835, 0.052);
  b.add(tube([on(1, -0.084, 0, -0.012), [0.13, 0.985, -0.5], [0.06, 0.955, -0.52], [0.018, 0.86, -0.47], [0.016, 0.74, axisAt(0.74, 0.05)[2]]], 0.0025, 34, 6), RUBBER, BLACK);
  b.add(tube([on(-1, -0.084, 0, -0.012), [-0.13, 0.985, -0.505], [-0.06, 0.94, -0.52], [-0.012, 0.88, -0.44], axisAt(0.852, 0.022)], 0.0025, 34, 6), RUBBER, BLACK);
  b.add(tube([on(1, -0.1, -0.01, 0), [0.11, 0.93, -0.5], [0.06, 0.87, -0.49], [0.025, 0.79, -0.4], [0.016, 0.72, -0.312]], 0.0023, 34, 6), RUBBER, BLACK);
  // The front brake over the tyre.
  both((s) => { const y = axisAt(0.715, 0.034); b.add(tube([[0.004 * s, y[1] + 0.012, y[2]], [0.037 * s, y[1] + 0.004, y[2]], [0.041 * s, y[1] - 0.03, y[2] - 0.006], [0.026 * s, y[1] - 0.047, y[2] - 0.012]], 0.0055, 12, 7), METAL, 0x2b2e31); b.add(box(0.009, 0.012, 0.04, 0.0175 * s, y[1] - 0.047, y[2] - 0.012), RUBBER, BLACK); });
  // Mudguard, lamp, bell, and the small computer.
  b.add(guard(R + 0.024, 0.027, 0.92, 3.5, ZF), PAINTED, GREEN); b.add(guard(R + 0.024, 0.004, 0.96, 3.46, ZF, 0.0012), PAINTED, CREAM); b.add(guard(R + 0.0225, 0.0265, 0.92, 3.5, ZF, 0, true), RUBBER, BLACK);
  both((s) => b.add(bar([0.054 * s, R, ZF], [0.026 * s, R + Math.sin(3.05) * (R + 0.018), ZF - Math.cos(3.05) * (R + 0.018)], 0.0021, 0.0021, 6), METAL, SILVER));
  b.add(new THREE.LatheGeometry([[0, 0.05], [0.014, 0.048], [0.027, 0.034], [0.0335, 0.008], [0.0345, 0.002], [0.031, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 24).rotateX(Math.PI / 2).translate(lamp[0], lamp[1], lamp[2] - 0.03), METAL, SILVER); b.add(new THREE.CircleGeometry(0.0315, 22).rotateY(Math.PI).translate(lamp[0], lamp[1], lamp[2] - 0.0315), WHITE, 0xfff2d8); b.add(bar(axisAt(0.835, 0.012), lamp, 0.006, 0.006, 8), METAL, SILVER);
  b.add(new THREE.SphereGeometry(0.022, 22, 10, 0, 6.2832, 0, 1.55).scale(1, 0.85, 1).translate(-0.118, 0.984, -0.428), METAL, 0xc58f35); b.add(new THREE.TorusGeometry(0.0216, 0.0015, 7, 24).rotateX(Math.PI / 2).translate(-0.118, 0.985, -0.428), METAL, 0xd8a84a); b.add(bar([-0.118, 0.965, -0.428], [-0.118, 0.985, -0.428], 0.009, 0.009, 12), RUBBER, BLACK);
  b.add(new THREE.CapsuleGeometry(0.0085, 0.036, 4, 10).rotateZ(Math.PI / 2).scale(1.05, 1, 2.6).rotateX(0.55).translate(0, 0.982, -0.428), RUBBER, BLACK);
  return b.done();
}

/** Tyre, rim and hub of one wheel, around its own axle. */
function wheel(back: boolean): THREE.BufferGeometry {
  const b = new Bench(), T = 0.0195, C = R - T, tyre: [number, number][] = [];
  for (let i = 0; i <= 16; i++) { const a = -2.35 + (4.7 * i) / 16; tyre.push([C + Math.cos(a) * T, Math.sin(a) * T]); }
  b.add(spin(tyre, 84), TYRE, 0xffffff);
  b.add(spin([[0.3135, -0.0125], [0.3125, -0.012], [0.297, -0.0105], [0.2925, -0.006], [0.2915, 0], [0.2925, 0.006], [0.297, 0.0105], [0.3125, 0.012], [0.3135, 0.0125]], 72), METAL, SILVER);
  b.add(spin([[0.005, -0.05], [0.0105, -0.048], [0.0105, -0.034], [0.024, -0.033], [0.024, -0.03], [0.0125, -0.028], [0.0115, 0], [0.0125, 0.028], [0.024, 0.03], [0.024, 0.033], [0.0105, 0.034], [0.0105, 0.048], [0.005, 0.05]], 20), METAL, SILVER);
  b.add(bar([-0.062, 0, 0], [0.062, 0, 0], 0.0045, 0.0045, 8), METAL, STEEL); b.add(bar([0, -0.293, 0], [0, -0.262, 0], 0.0028, 0.0024, 7), RUBBER, BLACK);
  // Two reflectors between the spokes.
  for (const a of [0.6, 0.6 + Math.PI]) b.add(box(0.006, 0.055, 0.03, 0, 0.23, 0).rotateX(a), SHINE, back ? 0xb8b8ae : 0xb8b8ae);
  return b.done();
}
function spokes(): THREE.BufferGeometry {
  const b = new Bench();
  for (let i = 0; i < 32; i++) { const s = i % 2 ? 1 : -1, a = (i / 32) * Math.PI * 2, lead = (i >> 1) % 2 ? 0.95 : -0.95; b.add(bar([0.031 * s, Math.cos(a + lead) * 0.022, Math.sin(a + lead) * 0.022], [0.004 * s, Math.cos(a) * 0.2945, Math.sin(a) * 0.2945], 0.0012, 0.0012, 4), METAL, 0xd0d4d7); }
  return b.done();
}
/** Chainwheel and both arms, around the axle of the pedals, with the right one up. */
function cranks(): THREE.BufferGeometry {
  const b = new Bench(), teeth = new THREE.Shape(), n = 42, r = BIKE.ring;
  for (let i = 0; i < n * 4; i++) { const a = (i / (n * 4)) * Math.PI * 2, q = r + [-0.0025, 0.0035, 0.0035, -0.0025][i % 4]; if (i) teeth.lineTo(Math.cos(a) * q, Math.sin(a) * q); else teeth.moveTo(q, 0); }
  teeth.holes.push(new THREE.Path().absarc(0, 0, r - 0.0155, 0, Math.PI * 2, true));
  b.add(new THREE.ExtrudeGeometry(teeth, { depth: 0.0032, bevelEnabled: false, curveSegments: 24 }).rotateY(Math.PI / 2).translate(0.042, 0, 0), METAL, SILVER);
  for (let i = 0; i < 5; i++) b.add(box(0.005, 0.066, 0.0125, 0.0465, 0.041, 0).rotateX((i / 5) * Math.PI * 2 + 0.3), METAL, SILVER);
  b.add(spin([[0, 0.036], [0.017, 0.037], [0.018, 0.05], [0.013, 0.058], [0, 0.059]], 18), METAL, SILVER);
  both((s) => { const g = new THREE.CapsuleGeometry(0.0115, BIKE.arm, 5, 10).scale(0.62, 1, 1.05).translate(0, BIKE.arm / 2, 0); g.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0.1, 0, 0, 0)); if (s < 0) g.rotateX(Math.PI); b.add(g.translate(0.058 * s, 0, 0).applyMatrix4(new THREE.Matrix4()), METAL, SILVER); });
  b.add(bar([-0.062, 0, 0], [-0.036, 0, 0], 0.015, 0.015, 14), METAL, SILVER);
  return b.done();
}
/** A flat pedal around its axle: a cage with studs, and yellow reflectors to the front and to the back. */
function pedal(): THREE.BufferGeometry {
  const b = new Bench();
  b.add(bar([-0.066, 0, 0], [0.05, 0, 0], 0.0062, 0.0055, 10), METAL, STEEL); b.add(new THREE.CapsuleGeometry(0.0115, 0.075, 4, 10).rotateZ(Math.PI / 2), RUBBER, BLACK);
  for (const z of [-0.042, 0.042]) b.add(box(0.096, 0.02, 0.007, 0, 0, z), RUBBER, 0x1b1d1f); for (const x of [-0.045, 0, 0.045]) b.add(box(0.007, 0.018, 0.084, x, 0, 0), RUBBER, 0x1b1d1f);
  for (const z of [-0.0465, 0.0465]) b.add(box(0.05, 0.013, 0.003, 0, 0, z), SHINE, 0xd98a18);
  for (const x of [-0.04, 0.04]) for (const z of [-0.036, 0.036]) for (const y of [-0.0115, 0.0115]) b.add(box(0.004, 0.004, 0.004, x, y, z), METAL, SILVER);
  return b.done();
}

export interface Bike {
  group: THREE.Group; front: THREE.Group; wheels: THREE.Object3D[]; cranks: THREE.Object3D; pedals: THREE.Object3D[]; haze: THREE.Material;
  /** How far the chain has run in metres, and how fast the wheels turn, from 0 to 1. */ chain: { value: number }; blur: { value: number }; /** 1 while the brakes are pulled. */ brake: { value: number }; /** How much of it can be seen, from 0 to 1. */ show: { value: number };
}

/** What the bicycle is made of. Lacquer, steel and rubber as on the handlebars that you see from the saddle. */
function skin(own: Record<string, THREE.IUniform>): THREE.MeshStandardMaterial {
  return patch(new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1.1, alphaToCoverage: true }), 'bicycle', ['attribute float part, run; varying float vPart, vRun; varying vec3 vAt, vOut;', 'vPart = part; vRun = run; vAt = position; vOut = normal;'], ['varying float vPart, vRun; varying vec3 vAt, vOut; uniform float uChain, uBlur, uBrake, uShow;', /* glsl */ `
    float sRough = .5, sMetal = 0., part = floor(vPart + .5), away = length(vViewPosition), lack = 0.; vec3 sGlow = vec3(0.), c = vColor.rgb, w = abs(vOut); vec2 flat_ = w.y > max(w.x, w.z) ? vAt.xz : w.x > w.z ? vAt.zy : vAt.xy, lump = vec2(0.);
    if (part == 6.) { vec2 p = flat_ * 900.; float a = vnoise(p), b = vnoise(p * .31); lump = vec2(vnoise(p + vec2(.4, 0.)) - a, vnoise(p + vec2(0., .4)) - a) * .8 * (1. - smoothstep(1., 3., away)); c *= .72 + .4 * a * b + .28 * vnoise(p * .03); sRough = .46 + .25 * b; }
    else if (part == 3.) { sRough = .22 + .14 * vnoise(vAt.xz * 60. + vAt.y * 31.); sMetal = .95; }
    else if (part == 1.) { sRough = .3; lack = 1.; }
    else if (part == 8.) { // the tread: blocks in the middle, grooves to the sides, and a thin band that shines in a headlight
      float r = length(vAt.yz), a = atan(vAt.y, vAt.z), x = abs(vAt.x), up = smoothstep(.330, .336, r); vec2 q = vec2(a * 108. + (vAt.x > 0. ? .5 : 0.) + x * 60., x * 118.); float still = 1. - uBlur;
      float cut = max(smoothstep(.36, .5, abs(fract(q.x) - .5)), smoothstep(.38, .5, abs(fract(q.y) - .5))) * up * still; c = vec3(.02, .02, .021) * (1. - .55 * cut) * (1. + .5 * vnoise(vec2(a * 40., vAt.x * 300.))); c = mix(c, vec3(.05, .046, .04), .5 * up * vnoise(vec2(a * 9., 3.))); sRough = mix(.86, .5, uWet * .7);
      float band = smoothstep(.3165, .3175, r) * (1. - smoothstep(.3205, .3215, r)); c = mix(c, vec3(.34, .34, .32), band); sRough = mix(sRough, .5, band); sGlow += vec3(.05) * band * uNight;
    }
    else if (part == 9.) { float link = (vRun - uChain) / .0254, k = abs(fract(link) - .5); float gap = (1. - smoothstep(.1, .2, abs(fract(link * 2.) - .5))) * step(.25, k); c = mix(vec3(.3, .3, .31), vec3(.02), max(gap, smoothstep(.0031, .0034, abs(vAt.x - .0435)) * .0)) * (.75 + .25 * step(.25, k)); sMetal = .8 * (1. - gap); sRough = .34; }
    else if (part == 10.) { sGlow = vec3(1., .035, .012) * (.35 + 2.6 * uNight + 5. * uBrake * .4); sRough = .2; }
    else if (part == 11.) { sGlow = vec3(1., .93, .8) * (.25 + 5. * uNight); sRough = .1; }
    else if (part == 12.) { vec2 g = abs(fract(flat_ * 420.) - .5); c *= .75 + .5 * max(g.x, g.y); sRough = .18; sGlow += vColor.rgb * uNight * .22; }
    else { sRough = .68; c *= .9 + .2 * vnoise(flat_ * 1500.) * (1. - smoothstep(1., 3., away)); }
    if (part < 2. || part == 3.) { float mud = (1. - smoothstep(.12, .62, vAt.y)) * .4 * vnoise(flat_ * 26.); c = mix(c, vec3(.1, .092, .08), mud * step(.001, vAt.y)); sRough += mud * .5; }
    sRough = mix(sRough, sRough * .8, uWet); diffuseColor.rgb = c; diffuseColor.a = uShow;`, // while it fades, film/marks.ts leaves out other pixels in each frame
    /* glsl */ `normal = normalize(normal + (viewMatrix * vec4(w.y > max(w.x, w.z) ? vec3(lump.x, 0., lump.y) : w.x > w.z ? vec3(0., lump.y, lump.x) : vec3(lump, 0.), 0.)).xyz);
    if (lack > 0.) { vec3 vw = normalize(vViewPosition), rw = normalize((vec4(reflect(-vw, normal), 0.) * viewMatrix).xyz); sGlow += street_(rw) * mix(.045, .6, pow(1. - max(dot(vw, normal), 0.), 4.)); }`], lights, { ...own, ...READABLE });
}

/** Puts the whole bicycle together. give: called between the parts, so that the picture does not stand still while they are made. */
export async function bicycle(give: () => Promise<void>): Promise<Bike> {
  const chain = { value: 0 }, blur = { value: 0 }, brake = { value: 0 }, show = { value: 1 }, look = skin({ uChain: chain, uBlur: blur, uBrake: brake, uShow: show });
  const mesh = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, look); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; };
  const group = new THREE.Group(), body = mesh(frame()); await give();
  const front = new THREE.Group(), turn = new THREE.Group(), bars = mesh(steering()); front.position.copy(S); turn.position.copy(S).negate(); turn.add(bars); front.add(turn); await give();
  const wires = spokes(), haze = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.45, metalness: 0.3 }), mist = hazy(), wheels = [true, false].map((back) => { const o = new THREE.Group(), s = mesh(wires); s.castShadow = false; o.add(mesh(wheel(back)), s); o.userData.spokes = s; const h = new THREE.Mesh(mist, haze); h.frustumCulled = false; h.receiveShadow = true; h.renderOrder = 8; o.add(h); o.position.set(0, R, back ? ZR : ZF); return o; });
  await give();
  const arms = mesh(cranks()); arms.position.set(0, CY, CZ);
  const plate = pedal(), pedals = [1, -1].map(() => mesh(plate));
  turn.add(wheels[1]); group.add(body, front, wheels[0], arms, ...pedals);
  return { group, front, wheels, cranks: arms, pedals, haze, chain, blur, brake, show };
}
/** Spokes that go round too fast to be seen one by one: a silver haze, denser towards the hub. */
function hazy(): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(0.024, 0.293, 48, 7).rotateY(Math.PI / 2), p = g.attributes.position, c = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) c.set([0.36, 0.37, 0.38, Math.min(0.26, 0.016 / Math.hypot(p.getY(i), p.getZ(i)))], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(c, 4));
  return g;
}
