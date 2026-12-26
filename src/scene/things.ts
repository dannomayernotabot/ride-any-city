import * as THREE from 'three';
import { hash } from '../shared/geo';
import { THING } from '../shared/types';
import { bar as bar_, box, dye, join, rod as rod_ } from './models';
import type { World } from '../world';
import { stand } from './stance';
import { TWO, Wheels } from './wheels';

// What stands on the pavements. White parts take the colour of the one object, the rest keep their own.

/** While this is on, everything is built with as few triangles as one can get away with across the street. */
let plain = false;
const rod = (r0: number, r1: number, h: number, x = 0, y = 0, z = 0, n = 8) => rod_(r0, r1, h, x, y, z, plain ? Math.min(6, n) : n), bar = (a: [number, number, number], b: [number, number, number], r0: number, r1 = r0, n = 10) => bar_(a, b, r0, r1, plain ? 3 : n);
const lathe = (p: [number, number][], n = 20) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), plain ? 8 : n);
const TUBE = (p: number[][], r: number, n = 24, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(q[0], q[1], q[2])), closed), plain ? 5 : n, r, plain ? 3 : 7, closed);

function hydrant() {
  const parts = [dye(lathe([[0, 0], [0.15, 0], [0.15, 0.04], [0.105, 0.055], [0.1, 0.5], [0.135, 0.515], [0.135, 0.55], [0.118, 0.56], [0.11, 0.63], [0.075, 0.7], [0.03, 0.725], [0.03, 0.77], [0, 0.775]]), 0xffffff)];
  for (const s of [-1, 1]) parts.push(dye(rod(0.05, 0.05, 0.1, 0, 0, 0, 12).rotateZ((s * Math.PI) / 2).translate(-s * 0.08, 0.41, 0), 0xffffff), dye(rod(0.062, 0.055, 0.05, 0, 0, 0, 8).rotateZ((s * Math.PI) / 2).translate(-s * 0.165, 0.41, 0), 0xb9bcbb));
  parts.push(dye(rod(0.068, 0.068, 0.1, 0, 0, 0, 14).rotateX(-Math.PI / 2).translate(0, 0.37, -0.08), 0xffffff), dye(rod(0.082, 0.074, 0.05, 0, 0, 0, 8).rotateX(-Math.PI / 2).translate(0, 0.37, -0.165), 0xb9bcbb));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; parts.push(dye(rod(0.012, 0.012, 0.03, Math.cos(a) * 0.128, 0.04, Math.sin(a) * 0.128, 6), 0x8a8d8c)); }
  return join(parts);
}
function bin() {
  const parts = [dye(lathe([[0.2, 0.06], [0.235, 0.09], [0.255, 0.84], [0.275, 0.85], [0.275, 0.9], [0.2, 0.93], [0.17, 0.9], [0.17, 0.7], [0, 0.7]], 22), 0x24282a), dye(rod(0.19, 0.19, 0.06, 0, 0, 0, 14), 0x17191a)];
  if (!plain) for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; parts.push(dye(box(0.03, 0.74, 0.014, 0, 0.47, -0.262).rotateY(a), 0x30363a)); }
  return join(parts);
}
function bench() {
  const wood = 0x8a6239, parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) parts.push(dye(box(1.75, 0.035, 0.095, 0, 0.45 - Math.abs(i - 1.2) * 0.004, -0.2 + i * 0.112), i % 2 ? wood : 0x7d5832));
  for (let i = 0; i < 3; i++) parts.push(dye(box(1.75, 0.095, 0.032, 0, 0.56 + i * 0.115, 0.225 + i * 0.03).rotateX(0), i % 2 ? wood : 0x80592f));
  for (const x of [-0.72, 0, 0.72]) {
    parts.push(dye(TUBE([[x, 0, -0.22], [x, 0.2, -0.17], [x, 0.42, -0.2]], 0.02), 0x1f2325), dye(TUBE([[x, 0, 0.27], [x, 0.22, 0.17], [x, 0.44, 0.18], [x, 0.84, 0.3]], 0.02), 0x1f2325), dye(box(0.035, 0.03, 0.42, x, 0.42, -0.01), 0x1f2325));
    if (x) parts.push(dye(TUBE([[x, 0.43, -0.2], [x, 0.63, -0.18], [x, 0.66, -0.05], [x, 0.63, 0.2]], 0.017), 0x1f2325));
  }
  return join(parts);
}
function planter() {
  const r = 0.36, parts = [dye(lathe([[0.26, 0], [0.3, 0.02], [0.35, 0.4], [0.4, 0.42], [0.4, 0.5], [0.35, 0.5], [0.34, 0.43], [0, 0.43]], 24), 0xffffff)];
  parts.push(dye(new THREE.CircleGeometry(r - 0.02, 16).rotateX(-Math.PI / 2).translate(0, 0.45, 0), 0x3a2b1f));
  return join(parts);
}
/** A bike that somebody has locked to a hoop. It points to -x. */
function parked(z: number, colour: number, lean: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [], R = 0.335, a = -0.52, b = 0.52;
  for (const x of [a, b]) {
    parts.push(dye(new THREE.TorusGeometry(R, 0.018, 7, 30).translate(x, R, 0), 0x151617), dye(new THREE.TorusGeometry(R - 0.022, 0.008, 5, 28).translate(x, R, 0), 0xa9adb0), dye(rod(0.02, 0.02, 0.08, 0, 0, 0, 8).translate(0, -0.04, 0).rotateX(Math.PI / 2).translate(x, R, 0), 0x8d9194));
    for (let i = 0; i < 9; i++) { const t = (i / 9) * Math.PI; parts.push(dye(bar([x - Math.cos(t) * R * 0.94, R - Math.sin(t) * R * 0.94, 0.012], [x + Math.cos(t) * R * 0.94, R + Math.sin(t) * R * 0.94, -0.012], 0.0016, 0.0016, 3), 0xb4b8ba)); }
  }
  const crank: [number, number, number] = [0.09, 0.29, 0], seat: [number, number, number] = [0.23, 0.8, 0], head: [number, number, number] = [-0.32, 0.78, 0], low: [number, number, number] = [-0.36, 0.66, 0];
  for (const [p, q, r] of [[crank, seat, 0.017], [seat, head, 0.015], [crank, low, 0.019], [head, low, 0.02]] as const) parts.push(dye(bar(p, q, r), colour));
  for (const s of [-0.045, 0.045]) parts.push(dye(bar([b, R, s], [seat[0], 0.76, s * 0.3], 0.008), colour), dye(bar([b, R, s], [crank[0], crank[1], s * 0.5], 0.009), colour), dye(bar([a, R, s], [low[0], low[1], s * 0.6], 0.011), colour));
  parts.push(dye(bar(seat, [0.27, 0.93, 0], 0.013), 0xa0a4a7), dye(new THREE.SphereGeometry(0.1, 12, 8).scale(1.25, 0.32, 0.72).translate(0.28, 0.95, 0), 0x1b1c1d), dye(bar(head, [-0.31, 0.93, 0], 0.014), 0xa0a4a7), dye(TUBE([[-0.24, 0.96, -0.29], [-0.34, 0.95, -0.12], [-0.35, 0.94, 0], [-0.34, 0.95, 0.12], [-0.24, 0.96, 0.29]], 0.012), 0x9da1a4));
  parts.push(dye(new THREE.TorusGeometry(0.085, 0.006, 5, 20).translate(crank[0], crank[1], 0.05), 0x3b3e40), dye(bar([crank[0], crank[1], 0.06], [crank[0] + 0.11, crank[1] - 0.12, 0.07], 0.008), 0x8d9194), dye(box(0.08, 0.02, 0.09, crank[0] + 0.11, crank[1] - 0.12, 0.12), 0x222425));
  return parts.map((g) => g.rotateX(lean).translate(0, 0, z));
}
function rack() {
  const parts: THREE.BufferGeometry[] = [], turn = (g: THREE.BufferGeometry[]) => g.map((p) => p.rotateY(Math.PI / 2));
  for (const x of [-0.75, 0, 0.75]) parts.push(dye(TUBE([[x, 0, -0.32], [x, 0.6, -0.32], [x, 0.8, -0.2], [x, 0.8, 0.2], [x, 0.6, 0.32], [x, 0, 0.32]], 0.025, 30), 0x8f9698));
  parts.push(...turn(parked(-0.62, 0x2f6d63, 0.05)), ...turn(parked(0.9, 0x8f2f2a, -0.05)));
  return join(parts);
}
function cabinet() {
  return join([dye(box(0.95, 1.12, 0.42, 0, 0.62, 0), 0xffffff), dye(box(1.0, 0.05, 0.47, 0, 1.2, 0), 0xffffff), dye(box(0.98, 0.08, 0.45, 0, 0.04, 0), 0x8f8d87), dye(box(0.012, 0.98, 0.01, 0, 0.63, -0.212), 0x222527), dye(box(0.05, 0.12, 0.02, 0.09, 0.68, -0.217), 0x2b2e30), ...[0, 1, 2, 3, 4].map((i) => dye(box(0.3, 0.012, 0.01, -0.24, 0.94 + i * 0.03, -0.212), 0x2a2e30))]);
}
function bollard() { return join([dye(lathe([[0, 0], [0.09, 0], [0.09, 0.06], [0.058, 0.09], [0.05, 0.72], [0.07, 0.74], [0.07, 0.78], [0.05, 0.8], [0.05, 0.86], [0.035, 0.92], [0, 0.94]], 14), 0x25292b), dye(rod(0.056, 0.056, 0.05, 0, 0.6, 0, 14), 0xd8d6cc)]); }
type V = [number, number, number];
/** Three bikes on their stands, one behind the other along the kerb. They are plainer than those at the rack: in Amsterdam there are hundreds. */
function bikes() {
  const parts: THREE.BufferGeometry[] = [];
  [[-1.12, 0.16, 0xffffff, 0.08], [0.02, -0.1, 0x1d1f21, -0.07], [1.14, 0.08, 0xffffff, 0.1]].forEach(([z, x, colour, lean], k) => {
    const R = 0.335, one: THREE.BufferGeometry[] = [], a = -0.54, b = 0.54, dark = 0x17181a;
    for (const w of [a, b]) {
      one.push(dye(new THREE.TorusGeometry(R, 0.02, 4, 18).translate(w, R, 0), dark));
      for (let i = 0; i < 4; i++) { const t = (i / 4) * Math.PI + 0.3; one.push(dye(bar([w - Math.cos(t) * R, R - Math.sin(t) * R, 0], [w + Math.cos(t) * R, R + Math.sin(t) * R, 0], 0.003, 0.003, 3), 0x9a9ea0)); }
      // Mudguards: town bikes have them.
      one.push(dye(new THREE.TorusGeometry(R + 0.035, 0.02, 3, 9, Math.PI * 0.8).rotateZ(w < 0 ? 0.1 : 0.35).translate(w, R, 0), colour));
    }
    const step = k !== 1, crank: V = [0.06, 0.3, 0], seat: V = [0.24, 0.78, 0], head: V = [-0.36, 0.82, 0];
    for (const [p, q, r] of [[crank, seat, 0.017], [crank, step ? [-0.38, 0.68, 0] : [-0.37, 0.7, 0], 0.02], [step ? [0.14, 0.5, 0] : seat, head, 0.016], [[a, R, 0], head, 0.016], [[b, R, 0], crank, 0.013], [[b, R, 0], seat, 0.011]] as [V, V, number][]) one.push(dye(bar(p, q, r, r, 5), colour));
    one.push(dye(bar(seat, [0.27, 0.93, 0], 0.013, 0.013, 5), 0xa0a4a7), dye(new THREE.SphereGeometry(0.11, 7, 5).scale(1.2, 0.36, 0.8).translate(0.29, 0.95, 0), k === 1 ? 0x6b4326 : dark), dye(bar(head, [-0.33, 1.04, 0], 0.014, 0.014, 5), 0xa0a4a7));
    for (const s of [-1, 1]) one.push(dye(bar([-0.33, 1.05, 0], [-0.24, 1.08, s * 0.24], 0.012, 0.012, 5), 0xa0a4a7), dye(bar([-0.24, 1.08, s * 0.24], [-0.13, 1.06, s * 0.27], 0.017, 0.017, 5), dark), dye(box(0.09, 0.02, 0.08, crank[0] + s * 0.12, crank[1] + s * 0.09, s * 0.11), dark));
    one.push(dye(box(0.36, 0.014, 0.13, 0.55, 0.74, 0), dark), dye(box(0.46, 0.09, 0.03, 0.3, 0.32, 0.05), dark), dye(bar([0.2, 0.28, 0], [0.26, 0, 0.17], 0.01, 0.01, 4), 0x8d9194));
    if (!k) one.push(dye(box(0.27, 0.22, 0.36, -0.56, 0.98, 0), 0x8a6a42), dye(box(0.24, 0.01, 0.33, -0.56, 1.092, 0), 0x3d2f20)); // A crate in front.
    parts.push(...one.map((g) => g.rotateX(lean).rotateY(-Math.PI / 2 + (k - 1) * 0.07).translate(x, 0, z)));
  });
  return join(parts);
}
function table() {
  const parts = [dye(rod(0.022, 0.022, 0.72, 0, 0, 0), 0x2a2d2f), dye(rod(0.2, 0.18, 0.025, 0, 0, 0, 12), 0x2a2d2f), dye(rod(0.31, 0.31, 0.022, 0, 0.72, 0, 18), 0xffffff), dye(rod(0.315, 0.315, 0.012, 0, 0.717, 0, 18), 0x8f8a80)];
  parts.push(dye(rod(0.03, 0.036, 0.07, 0.12, 0.742, 0.06, 8), 0xe9e6de), dye(rod(0.028, 0.034, 0.12, -0.1, 0.742, -0.09, 8), 0xa9b8b4));
  return join([...parts, ...chairs()]);
}
/** Two chairs that face each other over a small table. */
function chairs(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const x = s * 0.68, chair: THREE.BufferGeometry[] = [dye(rod(0.2, 0.2, 0.03, 0, 0.45, 0, 16), 0x9a7a4e), dye(TUBE([[0.17, 0.46, -0.13], [0.23, 0.8, -0.12], [0.24, 0.88, 0], [0.23, 0.8, 0.12], [0.17, 0.46, 0.13]], 0.012), 0x2a2d2f)];
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) chair.push(dye(bar([a * 0.12, 0.45, b * 0.12], [a * 0.19, 0, b * 0.19], 0.01), 0x2a2d2f));
    parts.push(...chair.map((g) => (s < 0 ? g.rotateY(Math.PI) : g).translate(x, 0, 0)));
  }
  return parts;
}
function cafe() {
  const parts = [dye(rod(0.022, 0.022, 0.72, 0, 0, 0), 0x2a2d2f), dye(rod(0.2, 0.18, 0.025, 0, 0, 0, 16), 0x2a2d2f), dye(rod(0.33, 0.33, 0.022, 0, 0.72, 0, 22), 0xb9a582), dye(rod(0.018, 0.018, 1.75, 0, 0.74, 0), 0xe4e0d4)];
  // The parasol: eight panels that hang a little between the ribs.
  const pos: number[] = [], n = 8;
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
    const at = (a: number, k: number): [number, number, number] => { const t = (a / n) * Math.PI * 2, m = Math.abs((a % 1) - 0.5) * 2, r = 1.2 * (0.92 + 0.08 * m) * k; return [Math.cos(t) * r, 2.5 - k * k * 0.42 - (1 - m) * 0.05 * k, Math.sin(t) * r]; };
    const [a, b] = [i + j / 4, i + (j + 1) / 4 - (j === 3 ? 1e-4 : 0)];
    for (const [k0, k1] of [[0, 0.5], [0.5, 1]]) for (const p of [at(a, k0), at(b, k1), at(a, k1), at(a, k0), at(b, k0), at(b, k1)]) pos.push(...p);
    const e = at(a, 1), f = at(b, 1);
    pos.push(...e, ...f, f[0], f[1] - 0.14, f[2], ...e, f[0], f[1] - 0.14, f[2], e[0], e[1] - 0.14, e[2]);
  }
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); top.computeVertexNormals();
  const under = top.clone(), q = under.attributes.position.array as Float32Array;
  for (let i = 0; i < q.length; i += 9) for (let k = 0; k < 3; k++) [q[i + k], q[i + 3 + k]] = [q[i + 3 + k], q[i + k]];
  under.computeVertexNormals();
  parts.push(dye(top, 0xffffff), dye(under, 0xffffff));
  return join([...parts, ...chairs()]);
}

// Front, back and half width at ground level. On the rack the tyres
// touch a little farther out than the feet, .14 m to the right on average.
const FEET = [
  [.1, .1, .1], [.13, .13, .13], [.22, .27, .72], [.18, .18, .18],
  [.52, .52, .76, .14], [.225, .225, .49], [.06, .06, .06],
  [.19, .19, .87], [.19, .19, .87],
];

export function feet(w: World, a: Float32Array, i: number) {
  const x = a[i], y = a[i + 1], z = a[i + 2], yaw = a[i + 3], k = a[i + 4];
  if (k !== THING.bikes.id) return stand(w, x, z, yaw, y, FEET[k])!;
  // The three bikes are a single mesh. From the height between each
  // pair of tyres, fit a plane through the three staggered centres.
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const pair = (u: number, v: number, turn: number) => {
    const at = (d: number) => w.floor(x + s * u + c * v + Math.sin(yaw - turn) * d, z - c * u + s * v - Math.cos(yaw - turn) * d, y).y;
    return (at(-.54) + at(.54)) / 2;
  };
  const front = pair(1.12, .16, -.07), mid = pair(-.02, -.1, 0), rear = pair(-1.14, .08, .07);
  const over = ((front - mid) * 1.12 + (rear - mid) * 1.14) / (.26 * 1.12 + .18 * 1.14);
  const cross = Math.max(-.3, Math.min(.3, over)), along = (front - rear - .08 * cross) / 2.26;
  return [mid + .02 * along + .1 * cross, Math.atan(along), Math.atan(cross)];
}

/** All kinds, in the order of THING. */
export const thingShapes = (): THREE.BufferGeometry[] => (Object.keys(THING) as (keyof typeof THING)[]).map((k) => MAKE[k]());
const MAKE: Record<keyof typeof THING, () => THREE.BufferGeometry> = { hydrant, bin, bench, planter, rack, cabinet, bollard, cafe, table, bikes };

/** A shrub for the planters, from the same sprays of leaves as the trees. */
export function shrub(): THREE.BufferGeometry {
  const lp: number[] = [], ln: number[] = [], lu: number[] = [], ls: number[] = [];
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996, up = 0.15 + hash(i, 91) * 0.85, d = new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - up * up), up, Math.sin(a) * Math.sqrt(1 - up * up)), w = d.clone().cross(new THREE.Vector3(hash(i, 92) - 0.5, hash(i, 93), hash(i, 94) - 0.5)).normalize().multiplyScalar(0.17), o = d.clone().multiplyScalar(0.1 + hash(i, 95) * 0.17).add(new THREE.Vector3(0, 0.5, 0)), e = o.clone().addScaledVector(d, 0.34);
    const c = [o.clone().sub(w), o.clone().add(w), e.clone().sub(w), e.clone().add(w)], uv = [[0, 0], [0, 1], [1, 0], [1, 1]];
    for (const k of [0, 2, 1, 1, 2, 3]) { lp.push(c[k].x, c[k].y, c[k].z); ln.push(d.x, Math.max(0.3, d.y), d.z); lu.push(uv[k][0], uv[k][1]); ls.push(k > 1 ? 1 : 0.35); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(ln, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(lu, 2)); g.setAttribute('shade', new THREE.Float32BufferAttribute(ls, 1));
  return g;
}

/** The same as one sees them from farther off, with a fraction of the triangles. */
export function farShapes(): THREE.BufferGeometry[] { plain = true; try { const all = (Object.keys(THING) as (keyof typeof THING)[]).map((k) => (k === 'rack' || k === 'bikes' ? farBikes()[k] : MAKE[k]())); return all; } finally { plain = false; } }
function farBikes(): { rack: THREE.BufferGeometry; bikes: THREE.BufferGeometry } {
  const one = (x: number, z: number, turn: number, lean: number, colour = 0xffffff) => { const g = Wheels.plain(TWO.bike).toNonIndexed().rotateZ(lean).rotateY(turn).translate(x, 0, z), a = g.attributes.color.array as Float32Array, c = new THREE.Color(colour); for (let i = 0; i < a.length; i += 3) if (a[i] > 0.99 && a[i + 1] > 0.99) c.toArray(a, i); return g; };
  const hoops = [-0.75, 0, 0.75].flatMap((x) => [[[x, 0, -0.32], [x, 0.74, -0.27]], [[x, 0.74, -0.27], [x, 0.8, 0]], [[x, 0.8, 0], [x, 0.74, 0.27]], [[x, 0.74, 0.27], [x, 0, 0.32]]].map(([p, q]) => dye(bar(p as V, q as V, 0.025, 0.025, 4), 0x8f9698)));
  return { rack: join([...hoops, one(-0.62, 0, Math.PI, 0.05, 0x2f6d63), one(0.9, 0, Math.PI, -0.05, 0x8f2f2a)]), bikes: join([one(0.16, -1.12, 0, 0.08), one(-0.1, 0.02, 0.07, -0.07, 0x1d1f21), one(0.08, 1.14, 0.14, 0.1)]) };
}
