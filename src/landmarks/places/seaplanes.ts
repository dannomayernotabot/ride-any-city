import * as THREE from 'three';
import { Act, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import { wakes } from '../../scene/water';
import { bit } from '../../scene/wear';
import { hash, mix } from '../../shared/geo';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { bar, box, copies, dye, flood, group, join, lights, made, type P2, type P3, type Parts, prism, rect, rod, shine } from '../kit';

// The seaplane dock on Westlake Avenue North: a turbine plane with a long nose, small ones with a round engine, and one that comes and goes.
// The livery is invented. The water is at y = 0, the shore 3.3 m above it. East is +x, south +z.

const sides = [-1, 1], tau = Math.PI * 2, pi = Math.PI;
const WHITE = 0xf1ede2, TEAL = 0x0d5f70, CORAL = 0xe2552c, GREY = 0xb9bfbf, DARK = 0x23282b, RUBBER = 0x15171a, STEEL = 0x8d9698, PLANK = 0x9a8a72;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
const beam = (a: P3, b: P3, r: number, c: number, n = 5) => dye(bar(a, b, r, r, n), c);
const ball = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, n = 10) => dye(new THREE.SphereGeometry(1, n, Math.ceil(n * .6)).scale(w, h, d).translate(x, y, z), c);
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A skin through rows of points, soft in both directions. ring: the end of each row meets its start. */
function skin(rows: P3[][], paint: (row: number, k: number) => number, ring = false): THREE.BufferGeometry {
  const m = rows[0].length, idx: number[] = [], tint: number[] = [], c = new THREE.Color();
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < (ring ? m : m - 1); j++) {
    const k = (j + 1) % m, a = i * m + j, b = i * m + k, d = a + m, e = b + m;
    idx.push(a, d, b, b, d, e); c.setHex(paint(i, j));
    for (let q = 0; q < 6; q++) tint.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3)); g.setIndex(idx); g.computeVertexNormals();
  const o = g.toNonIndexed(); o.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  return o;
}

/** Stations of a fuselage from nose to tail: z, half the width, bottom, top, and how square it is (2 is an ellipse). */
type Hull = [z: number, w: number, low: number, top: number, square: number][];
/** The values between two stations, without overshooting. */
function between(hull: Hull, z: number): number[] {
  let i = 0; while (i < hull.length - 2 && hull[i + 1][0] < z) i++;
  const a = hull[i], b = hull[i + 1], step = b[0] - a[0], t = Math.min(1, Math.max(0, (z - a[0]) / step));
  const lean = (k: number, q: number) => { const p = hull[q - 1], o = hull[q], n = hull[q + 1]; if (!p || !n) return 0; const u = (o[k] - p[k]) / (o[0] - p[0]), v = (n[k] - o[k]) / (n[0] - o[0]); return u * v > 0 ? (2 * u * v) / (u + v) : 0; };
  return [1, 2, 3, 4].map((k) => { const u = t * t, v = u * t; return (2 * v - 3 * u + 1) * a[k] + (v - 2 * u + t) * step * lean(k, i) + (3 * u - 2 * v) * b[k] + (v - u) * step * lean(k, i + 1); });
}
/** A point on its side: up goes from -1 at the keel to 1 on the roof. */
function onHull(hull: Hull, z: number, up: number, side: number, off = 0, [w, low, top, p] = between(hull, z)): P3 {
  return [side * (w + off) * Math.max(0, 1 - Math.abs(up) ** p) ** (1 / p), (low + top) / 2 + up * ((top - low) / 2 + off), z];
}
/** Where the colours of a side meet at z, from keel to roof: the belly, a thin line, the band, white, and the panel that is dark before the windscreen. The band is as wide as the nose and narrows towards the cabin. */
const LANES = [5, 1, 5, 4, 4], SEGMENTS = 19;
function lanes(hull: Hull, z: number, from: number, to: number): number[] {
  const [, low, top] = between(hull, Math.max(z, to)), [, l, t] = between(hull, z), up = (k: number) => ((low + top) / 2 + k * (top - low) / 2 - (l + t) / 2) / ((t - l) / 2);
  const foot = mix(-.97, up(-.46), smooth(from - .7, to - .5, z)), edge = [-1, foot, foot + .08, Math.min(.64, mix(.64, up(.1), smooth(from, to, z))), .66, 1], out = [-1];
  LANES.forEach((n, k) => { const a = Math.asin(edge[k]), b = Math.asin(edge[k + 1]); for (let i = 1; i <= n; i++) out.push(Math.sin(a + (b - a) * i / n)); });
  return out;
}
/** from, to: where the band narrows. deck: where the windscreen begins. gap: the slit behind a round cowling. */
function fuselage(hull: Hull, from: number, to: number, deck: number, gap = -99): THREE.BufferGeometry {
  const zs = hull.flatMap(([z], i) => i && z < 3.5 && z - hull[i - 1][0] > .19 ? [(hull[i - 1][0] + z) / 2, z] : [z]), at = (j: number) => j > SEGMENTS ? 2 * SEGMENTS - j : j;
  return skin(zs.map((z) => { const here = between(hull, z), up = lanes(hull, z, from, to); return Array.from({ length: 2 * SEGMENTS }, (_, j) => onHull(hull, z, up[at(j)], j > SEGMENTS ? -1 : 1, 0, here)); }), (i, j) => {
    const k = Math.min(at(j), at((j + 1) % (2 * SEGMENTS)));
    return Math.abs(zs[i] - gap) < .01 ? RUBBER : k < 2 ? GREY : k < 5 ? WHITE : k < 6 ? CORAL : k < 11 ? TEAL : k < 15 || zs[i] > deck - .02 ? WHITE : DARK;
  }, true);
}
/** A window with round corners that follows the skin, and the dark seal around it. lean: how far its front edge slants. */
function pane(hull: Hull, z0: number, z1: number, up0: number, up1: number, side: number, glass: Parts, frame: Parts, seal = .035, corner = .55, lean = 0) {
  const h = between(hull, (z0 + z1) / 2), tall = (h[2] - h[1]) / 2, round = (q: number) => Math.sign(q) * Math.abs(q) ** corner;
  const at = (g: number, off: number, rings: number[]) => rings.map((r) => Array.from({ length: 16 }, (_, k): P3 => {
    const a = (k / 16) * tau, u = round(Math.cos(a)), v = round(Math.sin(a));
    return onHull(hull, (z0 + z1) / 2 + u * r * ((z1 - z0) / 2 + g) + lean * v * r * (1 - u) / 2, Math.min(.998, (up0 + up1) / 2 + v * r * ((up1 - up0) / 2 + g / tall)), side, off);
  }));
  frame.push(skin(at(seal, .008, [1, .7]), () => DARK, true)); glass.push(skin(at(0, .016, [1, .55, .02]), () => 0x5f7f88, true));
}

/** The windscreen, from the nose at z0 up to the wing at z1: two bent panes with a dark seal, and a thin post between them. x0 and x1: how wide each is below and above. */
function windscreen(hull: Hull, z0: number, z1: number, x0: number, x1: number, glass: Parts, frame: Parts) {
  const at = (z: number, x: number, off: number): P3 => { const [w, low, top, p] = between(hull, z); return [x, (low + top) / 2 + (1 - (Math.abs(x) / w) ** p) ** (1 / p) * (top - low) / 2 + off * .75, z - off * .65]; };
  for (const s of sides) for (const [g, off, c, to] of [[.028, .012, DARK, frame], [0, .024, 0x5f7f88, glass]] as [number, number, number, Parts][])
    to.push(skin([0, 1, 2, 3, 4].map((i) => [0, 1, 2, 3, 4].map((j) => { const a = i / 4, b = j / 4, z = z0 - g + .15 * b * b, x = .03 - g; return at(z + (z1 + g + .02 * b - z) * a, s * (x + (x0 + (x1 - x0) * a + g - x) * b), off); })), () => c));
  frame.push(strut(at(z0 - .02, 0, .026), at(z1 + .02, 0, .026), .05, .03, WHITE));
}

/** The section of a wing: how far back from the front edge, and how high, for a thickness of 1. */
const SECTION: P2[] = [[0, 0], [.02, .22], [.09, .44], [.25, .6], [.48, .56], [.74, .32], [1, .02], [.74, -.16], [.4, -.27], [.12, -.24], [.03, -.13]];
/** Wings and tails from stations: along the span, front edge, back edge, thickness, height of the middle. even: the same on both sides. */
function wing(stations: P5[], put: (along: number, high: number, z: number) => P3, paint: (along: number, back: number) => number, even = false) {
  const rows = stations.map(([u, z0, z1, thick, h]) => SECTION.map(([c, t]) => put(u, h + (even ? Math.sign(t) * (t > 0 ? t : Math.abs(t) * 2.2) * .8 : t) * thick, z0 + c * (z1 - z0))));
  return skin(rows, (i, j) => paint((stations[i][0] + stations[i + 1][0]) / 2, (SECTION[j][0] + SECTION[(j + 1) % SECTION.length][0]) / 2), true);
}
type P5 = [number, number, number, number, number];
/** Stations of a wing or a tailplane from tip to tip, with round ends. half: the span to one side; r: how much of it is rounded. more: where the colour changes. */
function plan(half: number, r: number, front: (u: number) => number, back: number, thick: number, high: (u: number) => number, more: number[]): P5[] {
  const at = [half, half - r * .07, half - r * .25, half - r * .55, half - r, ...more], one = (u: number): P5 => {
    const k = Math.sqrt(1 - Math.max(0, (Math.abs(u) - half + r) / r) ** 2), z0 = front(Math.abs(u)), wide = back - z0;
    return [u, z0 + wide * .37 * (1 - k), back - wide * .47 * (1 - k), thick * (.15 + .85 * k), high(Math.abs(u))];
  };
  return [...at.map((u) => one(-u)), ...at.reverse().map(one)];
}
/** A strut with the section of a drop: wide along the flight, thin across it. */
function strut(a: P3, b: P3, wide: number, thick: number, c: number) {
  const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), l = d.length();
  return dye(new THREE.CylinderGeometry(1, 1, l, 8, 1, true).scale(thick / 2, 1, wide / 2).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l))).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), c);
}

/** Stations of a float: z, half the beam, keel, chine, deck. */
const FLOAT: P5[] = [[-3.05, .04, .52, .58, .64], [-2.92, .15, .33, .5, .7], [-2.6, .28, .1, .36, .74], [-2.1, .37, -.08, .24, .74], [-1.3, .42, -.22, .13, .71], [0, .42, -.3, .06, .67], [.95, .42, -.31, .04, .65], [1, .42, -.19, .07, .65], [2.2, .37, -.1, .11, .61], [3.5, .25, .02, .19, .55], [4.45, .11, .15, .27, .49], [4.6, .04, .22, .3, .45]];
/** Both floats, with bumpers, cleats, rudders and the bars that hold them together. gauge: from the middle to each float. */
function floats(p: Parts, gauge: number, size: number, shift: number) {
  const at = (z: number) => z * size + shift;
  for (const s of sides) {
    const x = s * gauge, rows = FLOAT.map(([z, b, keel, chine, deck]) => [[0, keel], [1, chine], [.94, deck - .13], [.66, deck], [0, deck + .035], [-.66, deck], [-.94, deck - .13], [-1, chine], [0, keel]].map(([u, y]): P3 => [x + u * b * size, y, at(z)]));
    // Each plank of the hull on its own, so that the edges stay sharp.
    for (let k = 0; k < 8; k++) p.push(skin(rows.map((r) => [r[k], r[k + 1]]), (i) => k === 3 || k === 4 ? (i > 2 && i < 9 ? 0x4c5355 : GREY) : k === 0 || k === 7 ? 0x8f9798 : 0xb7bec0));
    p.push(ball(x, .62, at(-3.03), .11, .11, .09, RUBBER, 8), block(.045, .42, .3, x, .12, at(4.6) + .16, STEEL), beam([x, .5, at(4.45)], [x, .5, at(4.6) + .2], .022, STEEL));
    for (const z of [-2.3, 3.2]) p.push(block(.05, .07, .2, x, .76 - (z > 0 ? .13 : 0), at(z), STEEL));
  }
}
/** Rows of a blade: how far out, how wide, how much it is twisted. */
const BLADE: P3[] = [[.16, .09, .95], [.42, .15, .8], [.72, .2, .62], [.9, .19, .5], [.91, .19, .5], [.98, .13, .45], [1, .05, .44]];
/** A propeller seen from the front, turning about z: blades with bright tips. */
function propeller(n: number, r: number, turn: number, tip: number): THREE.BufferGeometry {
  return join(Array.from({ length: n }, (_, i) => skin(BLADE.map(([u, w, a]) => [[w / 2, 0], [.01, .022], [-w / 2, 0], [.01, -.012]].map(([x, z]): P3 => [x * Math.cos(a) + z * Math.sin(a), u * r, z * Math.cos(a) - x * Math.sin(a)])), (k) => k > 3 ? tip : 0x2a2d30, true).rotateZ(turn + (i / n) * tau)));
}

// ---- The large one: a long turbine nose, a cabin with portholes and a high round tail. 12.8 m long, 17.7 m from tip to tip.
const LONG: Hull = [[-3.5, .25, 1.73, 2.23, 2.1], [-3.15, .4, 1.58, 2.35, 2.2], [-2.6, .52, 1.45, 2.45, 2.4], [-1.95, .64, 1.36, 2.53, 2.7], [-1.42, .73, 1.33, 2.57, 2.9], [-1.24, .75, 1.33, 2.6, 3], [-1.2, .755, 1.33, 2.62, 3], [-.8, .783, 1.32, 3, 3.2], [-.73, .787, 1.32, 3.04, 3.25], [0, .8, 1.32, 3.07, 3.5], [1.5, .8, 1.33, 3.07, 3.5], [2.8, .78, 1.37, 3.04, 3.3], [4.2, .67, 1.54, 3, 2.9], [5.6, .49, 1.81, 2.95, 2.6], [7, .3, 2.1, 2.9, 2.4], [8.2, .14, 2.34, 2.84, 2.2], [8.75, .03, 2.5, 2.74, 2]];
const HUB: P3 = [0, 1.98, -3.72];
interface Skins { paint: THREE.BufferGeometry; glass: THREE.BufferGeometry }
let kept: Skins | undefined;
function large(): Skins {
  if (kept) return { paint: kept.paint.clone(), glass: kept.glass.clone() };
  const p: Parts = [], g: Parts = [];
  p.push(fuselage(LONG, -2.5, -.9, -1.2), dye(new THREE.LatheGeometry([[0, .48], [.07, .44], [.15, .33], [.21, .17], [.245, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 18).rotateX(-pi / 2).translate(0, HUB[1], -3.48), 0xd8dcda));
  // The intake under the nose, the two exhausts, and the line where the cowling opens.
  p.push(ball(0, 1.55, -3.1, .2, .1, .12, RUBBER, 12));
  for (const s of sides) p.push(beam([s * .42, 2.06, -2.95], [s * .68, 2.02, -2.72], .1, 0x4c4742, 10), beam([s * .665, 2.021, -2.735], [s * .69, 2.02, -2.71], .078, RUBBER, 10));
  windscreen(LONG, -1.2, -.72, .6, .54, g, p);
  for (const s of sides) {
    pane(LONG, -1.13, -.87, .32, .7, s, g, p, .025, .3, .1); pane(LONG, -.78, -.2, .3, .74, s, g, p, .03, .4);
    for (const z of [.36, .98, 1.6, 2.22]) pane(LONG, z - .2, z + .2, .26, .68, s, g, p);
    for (const z of [3.05, 3.68]) pane(LONG, z - .17, z + .17, .28, .66, s, g, p);
    // Seams of the doors.
    for (const z of [-.13, 2.76, 3.96]) { const line = [-.6, -.2, .2, .55, .8].map((l) => onHull(LONG, z, l, s, .003)); for (let i = 1; i < line.length; i++) p.push(beam(line[i - 1], line[i], .009, 0x6a7072, 3)); }
  }
  // One wing across the roof, a coral front edge and coral tips.
  const y = (u: number) => 3.08 + u * .034;
  p.push(wing(plan(8.85, .95, () => -.55, 1.43, .3, y, [7.3, 4, .8]), (u, h, z) => [u, h, z], (u, c) => Math.abs(u) > 7.3 || c < .05 ? CORAL : WHITE));
  for (const s of sides) {
    // Gaps and hinges of flaps and ailerons.
    p.push(beam([s * .95, y(.95) + .125, .9], [s * 8.2, y(8.2) + .125, .9], .011, 0x868c8c, 3), beam([s * 4.6, y(4.6) + .11, .9], [s * 4.6, y(4.6) + .02, 1.42], .011, 0x868c8c, 3));
    for (const u of [1.6, 3.2, 4.8, 6.4, 7.9]) p.push(block(.028, .09, .3, s * u, y(u) - .07, 1.12, WHITE));
    p.push(strut([s * .7, 1.5, .5], [s * 4.05, 3.16, .3], .3, .1, WHITE), block(.06, .06, .12, s * 8.84, y(8.84) + .03, .3, s < 0 ? 0xd2241c : 0x159a4c));
    // Legs down to the floats, the steps to the cabin.
    p.push(strut([s * .55, 1.46, -.75], [s * 1.46, .68, -1.15], .3, .13, GREY), strut([s * .62, 1.42, 1.55], [s * 1.46, .64, 1.6], .17, .1, GREY), strut([s * .58, 1.42, -.6], [s * 1.46, .64, 1.45], .13, .07, GREY));
    for (const z of [2.92, 3.5]) p.push(beam([s * .74, 1.6, z], [s * 1.42, .62, z], .024, STEEL));
    for (const t of [.14, .38, .62, .86]) p.push(beam([s * (.74 + .68 * t), 1.6 - .98 * t, 2.92], [s * (.74 + .68 * t), 1.6 - .98 * t, 3.5], .02, STEEL));
  }
  p.push(beam([-.55, 1.42, -.75], [1.46, .68, 1.6], .012, STEEL, 3), beam([.55, 1.42, -.75], [-1.46, .68, 1.6], .012, STEEL, 3));
  for (const z of [-1.15, 1.6]) p.push(strut([-1.46, .56, z], [1.46, .56, z], .12, .08, GREY));
  floats(p, 1.5, 1, 0);
  // The tail: a tall fin that grows out of the back, a small one below, and the tailplane half way up.
  const band = (y: number) => y > 3.35 && y < 3.62 || y > 3.78 && y < 3.88 ? CORAL : y > 4.95 ? WHITE : y > 2.98 ? TEAL : WHITE;
  p.push(wing([[2.55, 5.4, 8.86, .1, 0], [2.92, 5.9, 8.93, .13, 0], [3.1, 6.7, 8.95, .15, 0], [3.35, 7.08, 8.96, .16, 0], [3.62, 7.3, 8.96, .16, 0], [3.78, 7.4, 8.96, .15, 0], [3.88, 7.46, 8.96, .15, 0], [4.5, 7.7, 8.94, .13, 0], [4.95, 7.88, 8.88, .1, 0], [5.15, 8.02, 8.77, .07, 0], [5.27, 8.2, 8.58, .04, 0], [5.3, 8.32, 8.46, .01, 0]], (y, h, z) => [h, y, z], (y) => band(y), true));
  p.push(wing([[2.5, 7, 8.62, .1, 0], [2.2, 7.12, 8.56, .1, 0], [1.92, 7.36, 8.4, .08, 0], [1.77, 7.62, 8.16, .04, 0], [1.73, 7.8, 7.98, .01, 0]], (y, h, z) => [h, y, z], () => WHITE, true));
  p.push(wing(plan(3.24, .55, (u) => 7.42 + u * .05, 8.78, .14, () => 3.7, [.1]), (u, h, z) => [u, h, z], (_, c) => c < .05 ? CORAL : WHITE, true));
  p.push(beam([.075, 2.95, 8.36], [.045, 4.9, 8.36], .012, 0x31474c, 3), beam([-.075, 2.95, 8.36], [-.045, 4.9, 8.36], .012, 0x31474c, 3), strut([0, 3.05, 1.9], [0, 3.5, 2.15], .12, .03, DARK), beam([-6.9, 3.2, -.5], [-6.9, 3.12, -.95], .018, STEEL));
  kept = { paint: join(p), glass: join(g) };
  return large();
}

// ---- The small one, workhorse of the north: a round engine, one big door window, a fat strut. 9.2 m long, 14.6 m from tip to tip.
const SHORT: Hull = [[-2.9, .6, 1.21, 2.41, 2], [-2.8, .65, 1.16, 2.46, 2], [-2.5, .675, 1.135, 2.485, 2], [-2.16, .655, 1.155, 2.465, 2], [-2.14, .615, 1.19, 2.43, 2], [-2.11, .64, 1.17, 2.45, 2.05], [-1.7, .625, 1.16, 2.45, 2.4], [-1.24, .615, 1.155, 2.475, 2.8], [-1.2, .616, 1.155, 2.495, 2.8], [-.79, .628, 1.15, 2.8, 3.1], [-.72, .63, 1.15, 2.835, 3.2], [0, .65, 1.15, 2.86, 3.5], [1.2, .64, 1.17, 2.84, 3.5], [2, .58, 1.28, 2.75, 3.1], [3, .44, 1.5, 2.62, 2.7], [4.2, .28, 1.75, 2.51, 2.4], [5.3, .13, 1.98, 2.42, 2.2], [5.75, .03, 2.12, 2.35, 2]];
function small(): Skins {
  const p: Parts = [], g: Parts = [], y = 1.81;
  const round = (line: P2[], c: number, n = 24) => dye(new THREE.LatheGeometry(line.map(([r, z]) => new THREE.Vector2(r, z)), n).rotateX(-pi / 2).translate(0, y, 0), c);
  p.push(fuselage(SHORT, -2, -.8, -1.2, -2.16));
  // The bright lip of the cowling, and the nine cylinders behind the propeller.
  p.push(round([[.6, 2.9], [.575, 2.965], [.51, 2.95], [.49, 2.88]], CORAL), round([[.49, 2.88], [.5, 2.5], [.1, 2.6]], RUBBER));
  for (let i = 0; i < 9; i++) { const a = (i / 9) * tau, u = Math.sin(a), v = Math.cos(a); p.push(beam([u * .15, y + v * .15, -2.74], [u * .47, y + v * .47, -2.74], .085, 0x6f7371, 7), beam([u * .43, y + v * .43, -2.75], [u * .48, y + v * .48, -2.75], .095, 0x3b3e3f, 7)); }
  p.push(ball(0, y, -2.82, .19, .19, .16, 0x9da3a2, 12), dye(rod(.075, .05, .34).rotateX(-pi / 2).translate(0, y, -2.92), 0xc8cccb), propeller(3, 1.28, -.2, 0xe9c04a).translate(0, y, -3.12), beam([.34, 1.38, -2.34], [.42, 1.1, -1.78], .06, 0x5a4a40, 8), beam([.416, 1.114, -1.81], [.421, 1.096, -1.772], .045, RUBBER, 8));
  windscreen(SHORT, -1.2, -.7, .47, .42, g, p);
  for (const s of sides) {
    pane(SHORT, -1.12, -.87, .34, .72, s, g, p, .025, .3, .1); pane(SHORT, -.79, -.28, .3, .78, s, g, p, .03, .4); pane(SHORT, -.13, .75, .26, .78, s, g, p, .035, .4); pane(SHORT, 1.02, 1.5, .3, .74, s, g, p);
    for (const z of [-.21, .84]) { const line = [-.6, -.2, .2, .55, .8].map((l) => onHull(SHORT, z, l, s, .003)); for (let i = 1; i < line.length; i++) p.push(beam(line[i - 1], line[i], .009, 0x6a7072, 3)); }
  }
  const high = (u: number) => 2.88 + u * .022;
  // White wings with a coral band near the end, so that the two kinds can be told apart from afar.
  p.push(wing(plan(7.32, .75, () => -.5, 1.1, .27, high, [6.1, 5.3, .65]), (u, h, z) => [u, h, z], (u) => Math.abs(u) > 5.3 && Math.abs(u) < 6.1 ? CORAL : WHITE));
  for (const s of sides) {
    p.push(beam([s * .8, high(.8) + .115, .66], [s * 6.7, high(6.7) + .115, .66], .011, 0x868c8c, 3), beam([s * 3.7, high(3.7) + .1, .66], [s * 3.7, high(3.7) + .02, 1.09], .011, 0x868c8c, 3));
    for (const u of [1.4, 2.9, 4.4, 5.9]) p.push(block(.028, .08, .26, s * u, high(u) - .06, .84, WHITE));
    p.push(strut([s * .6, 1.34, .1], [s * 3.65, 2.93, .05], .25, .1, WHITE), block(.05, .05, .1, s * 7.3, high(7.3) + .02, .2, s < 0 ? 0xd2241c : 0x159a4c));
    p.push(strut([s * .46, 1.26, -1.5], [s * 1.36, .68, -2.05], .15, .08, GREY), strut([s * .46, 1.26, -1.4], [s * 1.36, .66, -.1], .11, .06, GREY), strut([s * .5, 1.26, .55], [s * 1.36, .65, .15], .15, .08, GREY));
    for (const z of [.1, .55]) p.push(beam([s * .64, 1.25, z], [s * 1.2, .66, z], .02, STEEL));
    for (const t of [.25, .6]) p.push(beam([s * (.64 + .56 * t), 1.25 - .59 * t, .1], [s * (.64 + .56 * t), 1.25 - .59 * t, .55], .018, STEEL));
    // The little fins at the ends of the tailplane.
    p.push(wing([[2.05, 5.36, 5.6, .01, 0], [2.09, 5.2, 5.74, .04, 0], [2.24, 5.07, 5.85, .06, 0], [2.62, 5.06, 5.86, .06, 0], [2.8, 5.16, 5.78, .04, 0], [2.86, 5.32, 5.64, .01, 0]], (v, h, z) => [s * 2.4 + h, v, z], () => WHITE, true));
  }
  for (const z of [-2.05, .12]) p.push(strut([-1.36, .56, z], [1.36, .56, z], .11, .07, GREY));
  floats(p, 1.4, .9, -1.05);
  p.push(wing([[2.38, 3.3, 5.86, .08, 0], [2.6, 3.9, 5.95, .11, 0], [2.82, 4.45, 6, .12, 0], [3.1, 4.75, 6.02, .12, 0], [3.4, 4.98, 6, .1, 0], [3.62, 5.16, 5.92, .07, 0], [3.74, 5.36, 5.76, .03, 0], [3.77, 5.5, 5.62, .01, 0]], (v, h, z) => [h, v, z], (v) => v > 2.82 && v < 3.1 ? CORAL : v < 2.6 ? WHITE : TEAL, true));
  p.push(wing([-2.4, -.08, .08, 2.4].map((u): P5 => [u, 4.95 + Math.abs(u) * .06, 6.08, .12, 2.42]), (u, h, z) => [u, h, z], () => WHITE, true));
  p.push(beam([.06, 2.62, 5.42], [.035, 3.55, 5.42], .011, 0x31474c, 3), beam([-.06, 2.62, 5.42], [-.035, 3.55, 5.42], .011, 0x31474c, 3), beam([0, 2.86, 1.5], [0, 3.25, 1.7], .02, DARK), beam([0, 3.1, 1.65], [0, 3.68, 5.5], .007, DARK, 3), beam([-5.6, 2.96, -.45], [-5.6, 2.9, -.85], .016, STEEL));
  return { paint: join(p), glass: join(g) };
}

// ---- The dock. Its middle lies on the water, 40 m from the shore.
const DECK = 3.34, PIER = 1.15, AFLOAT = .55;
/** The float along the bank: where it begins, its direction and length. */
const BANK = { x: -26.4, z: 2.9, turn: Math.atan2(.4216, .9068), long: 39.5 };
const alongBank = (s: number, out: number): P2 => [BANK.x + Math.sin(BANK.turn) * s + Math.cos(BANK.turn) * out, BANK.z + Math.cos(BANK.turn) * s - Math.sin(BANK.turn) * out];
const HOUSE = rect(14.4, 19.4, -46.2, -14.8), BARRELS = [-7, 3, 13.4, 24.6, 35.6], GATE = -8.4;
const MOORED: [number, number, number][] = [...[22.5, 36].map((s): [number, number, number] => [...alongBank(s, 3.65), BANK.turn + pi]), [2.4, 4.45, -pi / 2]];

/** Boards side by side, each a little different, with a dark gap between them. across: they lie across the length of x. */
function boards(x0: number, x1: number, z0: number, z1: number, y: number, across = true): THREE.BufferGeometry {
  const pos: number[] = [], tint: number[] = [], c = new THREE.Color(), from = across ? x0 : z0, n = Math.round(((across ? x1 : z1) - from) / .24), step = ((across ? x1 : z1) - from) / n;
  for (let i = 0; i < n; i++) {
    const a = from + i * step + .009, b = a + step - .018, k = Math.sin(i * 12.9) * 43758.5, r = k - Math.floor(k), [xa, xb, za, zb] = across ? [a, b, z0, z1] : [x0, x1, a, b];
    pos.push(xa, y, za, xa, y, zb, xb, y, zb, xa, y, za, xb, y, zb, xb, y, za); c.setHex(PLANK).multiplyScalar(.8 + .36 * r);
    for (let q = 0; q < 6; q++) tint.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  return g;
}
/** Plain capital letters from bars, on a wall that looks to -z. Only those the sign needs. */
const STROKES: Record<string, number[]> = { S: [2, 5, 0, 5, 0, 5, 0, 3, 0, 3, 2, 3, 2, 3, 2, 0, 2, 0, 0, 0], E: [0, 0, 0, 5, 0, 5, 2, 5, 0, 2.6, 1.7, 2.6, 0, 0, 2, 0], A: [0, 0, 1.1, 5, 1.1, 5, 2.2, 0, .4, 1.7, 1.8, 1.7], P: [0, 0, 0, 5, 0, 5, 2, 5, 2, 5, 2, 2.4, 2, 2.4, 0, 2.4], L: [0, 0, 0, 5, 0, 0, 2, 0], N: [0, 0, 0, 5, 0, 5, 2.1, 0, 2.1, 0, 2.1, 5],
  C: [2, 5, 0, 5, 0, 5, 0, 0, 0, 0, 2, 0], R: [0, 0, 0, 5, 0, 5, 2, 5, 2, 5, 2, 2.4, 2, 2.4, 0, 2.4, .8, 2.4, 2.1, 0], W: [0, 5, .5, 0, .5, 0, 1.2, 3, 1.2, 3, 1.9, 0, 1.9, 0, 2.4, 5], O: [0, 0, 0, 5, 0, 5, 2, 5, 2, 5, 2, 0, 2, 0, 0, 0], Y: [0, 5, 1.1, 2.6, 2.2, 5, 1.1, 2.6, 1.1, 2.6, 1.1, 0] };
function lettering(word: string, high: number, c: number): Parts {
  const u = high / 5, wide = word.length * 3.3 * u;
  return [...word].flatMap((l, i) => { const q = STROKES[l], out: Parts = []; for (let k = 0; k < q.length; k += 4) { const at = (j: number): P3 => [wide / 2 - (i * 3.3 + q[k + j]) * u, q[k + j + 1] * u, 0]; const [a, b] = [at(0), at(2)], d = Math.hypot(b[0] - a[0], b[1] - a[1]); out.push(dye(box(d + u * .62, u * .62, .05).rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0), c)); } return out; });
}
/** A rope that hangs a little. */
const rope = (a: P3, b: P3, sag: number): Parts => [0, 1, 2, 3].map((i) => { const at = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; return beam(at(i / 4), at((i + 1) / 4), .018, 0xd9cfae, 4); });
const LEAF = [0x3f6a2c, 0x5c8c3c, 0x2f5527], PALE = 0xf3dfe4, VIOLET = 0x7a4aa8;
/** Loose flowers and leaves around a dark middle of the size r. trail: how far some of it hangs down. */
function flowers(x: number, y: number, z: number, r: number, c: number, trail = 0): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], tint: number[] = [], ink = new THREE.Color(), out = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), seed = Math.round(x * 7 + z * 31), some = (i: number, k: number) => hash(i + seed, k);
  const put = (u: number, v: number, w: number, dark: number) => { pos.push(p.x + a.x * u + b.x * v + out.x * w, p.y + a.y * u + b.y * v + out.y * w, p.z + a.z * u + b.z * v + out.z * w); nor.push(out.x, out.y * .8 + .3, out.z); tint.push(ink.r * dark, ink.g * dark, ink.b * dark); };
  const face = (round: number, high: number, far: number) => { const k = Math.sqrt(1 - high * high); out.set(Math.cos(round) * k, high, Math.sin(round) * k); a.crossVectors(up, out).normalize(); b.crossVectors(out, a); p.set(x + out.x * far, y + out.y * far * .82, z + out.z * far); };
  /** One leaf, bent along its middle, its tip hanging. */
  const leaf = (long: number, i: number) => { ink.setHex(LEAF[i % 3]); const side = some(i, 5) - .5; for (const e of sides) { put(0, 0, 0, .7); put(side * long + e * long * .3, -long * .35, long * .32, 1.1); put(side * long * 2, -long * .95, long * .3, 1); } };
  const bloom = (wide: number, i: number) => { ink.setHex(i % 7 === 3 ? PALE : i % 5 === 1 ? VIOLET : c).multiplyScalar(.75 + .5 * some(i, 6)); const t = some(i, 7) * tau; for (let k = 0; k < 5; k++) for (const [q, w, d] of [[k, wide, 1.1], [k + 1, wide, 1.1], [-1, 0, .45]]) put(Math.cos(t + q * tau / 5) * w, Math.sin(t + q * tau / 5) * w, w * .35, d); };
  for (let i = 0; i < 34; i++) { face(i * 2.4 + some(i, 1), .86 - (trail > .3 ? 1.75 : 1.36) * ((i + .5) / 34), r * (.74 + .22 * some(i, 2))); leaf(r * (.46 + .3 * some(i, 3)), i); }
  for (let i = 0; i < 42; i++) { face(i * 2.4 + 1 + some(i, 8), .97 - 1.3 * ((i + .5) / 42), r * (.86 + .3 * some(i, 9))); bloom(r * (.17 + .09 * some(i, 10)), i); }
  if (trail) for (let i = 0; i < 9; i++) for (let k = 1; k < 6; k++) { const long = trail * (.5 + .5 * some(i, 11)); face(i * tau / 9 + some(i, 12) + k * .05, -.1, r * (.98 + .05 * Math.sin(k + i))); p.y = y - r * .2 - long * k / 5; if ((k + i) % 3) leaf(r * .3, i + k); else bloom(r * .15, i + k); }
  const g = new THREE.BufferGeometry(); for (const [name, list] of [['position', pos], ['normal', nor], ['color', tint]] as [string, number[]][]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  return join([g, ball(x, y - r * .08, z, r * .66, r * .56, r * .66, 0x34522a, 7)]);
}
/** A suitcase: a little narrower above, with two straps and a handle. */
function suitcase(x: number, y: number, z: number, w: number, h: number, d: number, c: number): Parts {
  const top = y + h, grip = (a: number, b: number, u: number, v: number) => beam([x + a, top + b, z], [x + u, top + v, z], .012, DARK, 4);
  return [prism(rect(w, d, x, z), y, top, c, rect(w * .94, d * .9, x, z)), ...[-.28, .28].map((u) => prism(rect(.045, d + .012, x + u * w, z), y, top + .008, 0x2a2623, rect(.045, d * .9 + .012, x + u * w * .94, z))), block(w + .004, .018, d + .004, x, y + h * .72, z, 0x2a2623), grip(-.09, 0, -.06, .06), grip(.09, 0, .06, .06), grip(-.06, .06, .06, .06)];
}
/** Glass whose windows are lit or dark as a whole. The shader lights it in squares of 3 by 3.7 metres. So all of it lies, very small, inside one of them, and the mesh is so much larger. */
function panes(parts: Parts, lit: boolean): THREE.Mesh {
  const m = made(parts, 'glass'), k = .01, [x, y, z] = lit ? [7.5, 5.55, 7.5] : [1.5, 1.85, 1.5];
  m.geometry.scale(k, k, k).translate(x, y, z); m.scale.setScalar(1 / k); m.position.set(-x / k, -y / k, -z / k); m.updateMatrix();
  return m;
}

function dock() {
  const wood: Parts = [], paint: Parts = [], glass: Parts = [], warm: Parts = [], bulbs: Parts = [];
  const pile = (x: number, z: number, top: number, r = .16) => wood.push(dye(rod(r, r * .92, top + 2, x, -2, z, 8), 0x5c4c3d));
  const lamp = (x: number, z: number, y: number, h: number) => { paint.push(dye(rod(.055, .045, h, x, y, z, 6), DARK), dye(rod(.17, .05, .12, x, y + h + .16, z, 8), DARK)); bulbs.push(ball(x, y + h + .06, z, .13, .12, .13, 0xffe2b0, 7)); };
  const rail = (a: P2, b: P2, ya: number, yb = ya) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 1.7)), at = (t: number, up: number): P3 => [a[0] + (b[0] - a[0]) * t, ya + (yb - ya) * t + up, a[1] + (b[1] - a[1]) * t];
    for (let i = 0; i <= n; i++) paint.push(beam(at(i / n, 0), at(i / n, 1.08), .032, 0xdfe2dd, 4));
    for (const up of [.28, .55, .82]) paint.push(beam(at(0, up), at(1, up), .012, STEEL, 3));
    paint.push(beam(at(0, 1.08), at(1, 1.08), .04, 0xdfe2dd));
  };

  // The low float: boards on dark timber, a rail of timber along the edges to tie up to, and old tyres all along the side where the planes lie.
  const tyre = dye(new THREE.TorusGeometry(.29, .105, 4, 8), RUBBER), float = (parts: Parts, tyres: Parts, long: number, wide: number, x: number, lake: number) => {
    parts.push(boards(x, x + long, -wide / 2, wide / 2, AFLOAT), block(long - .04, .5, wide - .04, x + long / 2, AFLOAT - .262, 0, 0x4d4337));
    for (const s of sides) {
      parts.push(block(long, .13, .15, x + long / 2, AFLOAT + .15, s * (wide / 2 - .1), 0x7d6a52));
      for (let i = 0; i <= long / 2.4; i++) parts.push(block(.3, .09, .15, x + .2 + i * (long - .4) / Math.floor(long / 2.4), AFLOAT + .045, s * (wide / 2 - .1), 0x6d5c48));
    }
    for (let i = 0; i < long / 1.5; i++) tyres.push(tyre.clone().translate(x + .75 + i * 1.5, AFLOAT - .27, lake * (wide / 2 + .1)));
  };
  const main: Parts = [], tyres: Parts = []; float(main, tyres, 72, 3.4, -32, 1);
  for (const z of [-1.1, 0, 1.1]) tyres.push(tyre.clone().rotateY(pi / 2).translate(40.1, AFLOAT - .27, z));
  wood.push(...main.map((g) => g.translate(0, 0, .6))); paint.push(...tyres.map((g) => g.translate(0, 0, .6)));
  const bank: Parts = [], more: Parts = []; float(bank, more, BANK.long, 2.2, 0, -1);
  // Its boards run from the main float along the shore; the tyres look to the lake.
  const place = (g: THREE.BufferGeometry) => g.rotateY(BANK.turn - pi / 2).translate(BANK.x, 0, BANK.z);
  wood.push(...bank.map(place)); paint.push(...more.map(place));
  for (const s of [9, 20, 31, 39]) { const [x, z] = alongBank(s, -1.3); pile(x, z, 1.7); paint.push(dye(rod(.2, .02, .16, x, 1.68, z, 8), 0xe8e6de)); }
  for (const x of [-31, -22, -8, 8, 23, 39.4]) { pile(x, -1.28, 1.75); paint.push(dye(rod(.2, .02, .16, x, 1.73, -1.28, 8), 0xe8e6de)); }

  // The pier on piles beside it, a landing at the height of the street, and the ramps between them.
  wood.push(boards(-9, 37, -7, -4, PIER), block(46, .3, .26, 14, PIER - .17, -6.8, 0x5d4f40), block(46, .3, .26, 14, PIER - .17, -4.2, 0x5d4f40), block(46, .16, .2, 14, PIER + .1, -4.12, 0x7d6a52));
  for (let i = 0; i <= 9; i++) for (const z of [-6.7, -4.3]) pile(-8.6 + i * 5.05, z, PIER - .05);
  wood.push(boards(-39.4, -23, -12, -3.5, DECK), block(16.4, .34, 8.4, -31.2, DECK - .19, -7.75, 0x5d4f40), boards(-39.2, -35.2, -24.4, -12, DECK, false), block(4, .34, 12.4, -37.2, DECK - .19, -18.2, 0x5d4f40));
  for (const x of [-34.6, -29, -23.4]) for (const z of [-11.6, -7.7, -3.9]) pile(x, z, DECK - .3, .19);
  for (const z of [-23.8, -19.8, -15.8]) pile(-35.7, z, DECK - .3, .19);
  const ramp = (x0: number, x1: number, z: number, wide: number) => {
    const l = Math.hypot(x1 - x0, DECK - PIER), a = -Math.atan2(DECK - PIER, x1 - x0), at = (u: number, up: number, s: number): P3 => [x0 + (x1 - x0) * u, DECK + (PIER - DECK) * u + up, z + s * wide / 2];
    wood.push(boards(-l / 2, l / 2, -wide / 2, wide / 2, .03).rotateZ(a).translate((x0 + x1) / 2, (DECK + PIER) / 2, z));
    for (const s of sides) {
      for (const up of [-.12, 1.05]) paint.push(beam(at(0, up, s), at(1, up, s), .05, 0xc6cbca));
      for (let i = 0; i < 9; i++) paint.push(beam(at(i / 9, -.12, s), at(i / 9, 1.05, s), .03, 0xc6cbca, 4), beam(at(i / 9, i % 2 ? 1.05 : -.12, s), at((i + 1) / 9, i % 2 ? -.12 : 1.05, s), .026, 0xc6cbca, 4));
      paint.push(beam(at(1, -.12, s), at(1, 1.05, s), .03, 0xc6cbca, 4));
    }
  };
  ramp(-23, -9, -5.5, 2.3);
  wood.push(dye(box(2.2, .06, 3.2).rotateX(Math.atan2(PIER - AFLOAT, 3.1)).translate(17, (PIER + AFLOAT) / 2 + .02, -2.55), 0x8d8a80));
  for (const s of sides) rail([17 + s * 1.05, -4], [17 + s * 1.05, -1], PIER, AFLOAT);
  rail([-39, -24.4], [-35.2, -24.4], DECK); rail([-35.2, -24.4], [-35.2, -12], DECK); rail([-35.2, -12], [-23, -12], DECK); rail([-23, -12], [-23, -6.8], DECK); rail([-23, -4.2], [-23, -3.5], DECK); rail([-23, -3.5], [-39, -3.5], DECK); rail([-9, -6.95], [37, -6.95], PIER); rail([37, -6.95], [37, -4.1], PIER);
  for (let i = 0; i < 6; i++) lamp(-5 + i * 8, -6.8, PIER, 2.7);
  for (let i = 0; i < 8; i++) lamp(-28.5 + i * 9.4, -.85, AFLOAT, .85);
  for (const s of [5, 15, 25.5, 36]) { const [x, z] = alongBank(s, -.85); lamp(x, z, AFLOAT, .85); }
  for (const [x, z] of [[-35.4, -3.7], [-29, -3.7], [-23.2, -11.8], [-35.4, -24.2]]) lamp(x, z, DECK, 2.6);

  // The house of the airline: one storey, pale boards, a flat roof that reaches far out, and large windows to the water.
  const [w, e, n, s] = [-53.4, -39, -24.5, -5.1], floor = DECK + .06, top = floor + 3.75, wall = 0x86a0a4, trim = 0xefebe0;
  wood.push(prism(rect(14.6, 19.6, -46.2, -14.8), 1.6, floor + .1, 0x6d5c48)); paint.push(prism(HOUSE, floor, top, wall));
  for (const x of [w, e]) for (const z of [n, s]) paint.push(block(.26, top - floor, .26, x, (top + floor) / 2, z, trim));
  for (let z = n + .3; z < s; z += .6) for (const x of [w - .02, e + .02]) paint.push(block(.05, top - floor, .055, x, (top + floor) / 2, z, wall));
  for (let x = w + .3; x < e; x += .6) for (const z of [n - .02, s + .02]) paint.push(block(.055, top - floor, .05, x, (top + floor) / 2, z, wall));
  paint.push(block(17.6, .34, 22.2, (w + e) / 2 + .3, top + .16, (n + s) / 2, trim), block(17.1, .06, 21.7, (w + e) / 2 + .3, top + .35, (n + s) / 2, 0x55595a), block(17.68, .1, 22.28, (w + e) / 2 + .3, top + .27, (n + s) / 2, TEAL));
  paint.push(block(4.2, 1.1, 6, -47.5, top + .85, -15, 0xa7adac), block(4.4, .1, 6.2, -47.5, top + 1.42, -15, trim), dye(rod(.05, .03, 6.5, -44.2, top + .3, -20.5, 6), 0xd8dad5), beam([-45, top + 5, -20.5], [-43.4, top + 5, -20.5], .02, 0xd8dad5), beam([-44.8, top + 5.7, -20.5], [-43.6, top + 5.7, -20.5], .02, 0xd8dad5));
  /** A window: glass, a frame, bars, and a blind that hangs down this far. The wall looks along x (to the lake and the street) or along z. */
  const opening = (x: number, z: number, wide: number, y0: number, y1: number, alongZ: boolean, out: number, bars: number, lit = false, blind = 0) => {
    const put = (a: number, h: number, d: number, off: number, y: number, side: number, c: number, to: Parts) => to.push(alongZ ? block(d, h, a, x + out * off, y, z + side, c) : block(a, h, d, x + side, y, z + out * off, c));
    put(wide, y1 - y0, .04, .05, (y0 + y1) / 2, 0, 0x6d8a90, lit ? warm : glass); if (blind) put(wide, blind, .02, .08, y1 - blind / 2, 0, 0xcfc6b2, paint);
    for (const y of [y0 - .05, y1 + .05]) put(wide + .3, .13, .14, .06, y, 0, trim, paint);
    for (let i = 0; i <= bars; i++) put(i % bars ? .06 : .14, y1 - y0, .13, .06, (y0 + y1) / 2, (i / bars - .5) * (wide + (i % bars ? 0 : .13)), trim, paint);
  };
  for (const [i, z] of [-22, -18.3, -14.6, -10.9].entries()) opening(e, z, 3, floor + .75, floor + 3, true, 1, 2, i > 0, [1.1, .35, .35, .5][i]);
  // Backs of chairs in the waiting room, a counter, and notes for the passengers on the glass.
  for (const z of [-19.2, -18.55, -17.9, -17.25, -15.6, -14.95, -14.3, -13.65]) paint.push(block(.003, .27, .52, e + .075, floor + .9, z, 0x2f3a3b));
  paint.push(block(.003, .32, 2.9, e + .075, floor + .92, -10.9, 0x4a3a2a), block(.003, .2, .3, e + .075, floor + 1.18, -10.2, DARK));
  for (const [x, z, y] of [[e, -7.7, 1.62], [e, -11.9, 2.2], [w, -11.45, 1.6]]) for (const [h, d, k, c] of [[.42, .3, .078, 0xf4f0e6], [.09, .3, .085, TEAL]]) paint.push(block(.012, h, d, x + (x > -45 ? k : -k), floor + y + (h < .1 ? .165 : 0), z, c));
  opening(e, -7.2, 1.9, floor + .04, floor + 2.7, true, 1, 2, true); opening(-50, s, 3.4, floor + .75, floor + 3, false, 1, 3, false, .7); opening(-43.5, s, 4.6, floor + .75, floor + 3, false, 1, 3, true, .3); opening(w, -7.6, 1.5, floor + .9, floor + 3, true, -1, 1, true); opening(-46.2, n, 6, floor + 1, floor + 3, false, -1, 4);
  opening(w, -21.4, 2.8, floor + .9, floor + 3, true, -1, 2, false, 1.2); opening(w, -17, 2.8, floor + .9, floor + 3, true, -1, 2, true, .4);
  opening(w, -11, 2, floor + .04, floor + 2.7, true, -1, 2, true); wood.push(block(1.6, .16, 3.4, w - .8, floor - .1, -11, 0x8a877e));
  // A teal awning over both doors, and what the house is for in plain letters over it.
  for (const [x, z, o] of [[w, -11, -1], [e, -7.2, 1]]) paint.push(dye(box(1.7, .07, 3).rotateZ(-o * .3).translate(x + o * .82, floor + 2.98, z), TEAL), block(.05, .22, 3, x + o * 1.62, floor + 2.64, z, TEAL));
  const sign = (x: number, z: number, turn: number) => {
    for (const g of lettering('SEAPLANES', .62, TEAL)) paint.push(g.rotateY(turn).translate(x, top + .72, z));
    // Beside the word a plane as it comes towards you: a wide wing, a round nose, two floats.
    const line = (a: P2, b: P2, r: number) => dye(box(Math.hypot(b[0] - a[0], b[1] - a[1]), r, .05).rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0), CORAL);
    const disc = (u: number, y: number, r: number, h: number, c = CORAL, out = 0) => dye(new THREE.CylinderGeometry(r, r, .05, 16).rotateX(pi / 2).scale(1, h, 1).translate(u, y, -out), c);
    const icon = [line([-1.25, .6], [1.25, .6], .085), line([0, .5], [0, .84], .07), line([-.36, .72], [.36, .72], .05), disc(0, .4, .23, 1), disc(0, .4, .075, 1, 0xf4efe2, .02), line([-.38, -.02], [.38, -.02], .035), ...sides.flatMap((e) => [line([e * .2, .32], [e * .72, .58], .045), line([e * .14, .24], [e * .36, -.02], .05), disc(e * .38, -.07, .12, .75)])];
    for (const q of icon) paint.push(q.translate(3.62, .02, 0).rotateY(turn).translate(x, top + .74, z));
    paint.push(dye(box(9.2, 1.1, .06, .8, top + 1.03, .06).rotateY(turn).translate(x, 0, z), 0xf4efe2));
    for (const u of [-3.2, 4.8]) paint.push(dye(box(.08, 1.3, .08, u, top + .9, .13).rotateY(turn).translate(x, 0, z), DARK));
  };
  sign(w - .55, -14.8, pi / 2); sign(e + 1.05, -14.8, -pi / 2);

  // Small bulbs under the edge of the roof, a bench and tubs by the door to the street.
  for (let i = 0; i < 15; i++) for (const x of [-54.5, -37.3]) bulbs.push(dye(new THREE.IcosahedronGeometry(.075).translate(x, top - .1, -25.4 + i * 1.51), 0xffe2b0));
  for (let i = 0; i < 4; i++) wood.push(block(.12, .05, 2.4, w - .62 + i * .14, floor + .42, -14.2, 0xa2845b), ...(i < 2 ? [block(.5, .42, .07, w - .4, floor + .2, -15.2 + i * 2, DARK), block(.05, .13, 2.4, w - .16, floor + .64 + i * .18, -14.2, 0xa2845b)] : []));
  for (const z of [-9.2, -12.9]) { wood.push(dye(rod(.3, .37, .52, w - .6, floor - .06, z, 10), 0x7a5a3c)); paint.push(flowers(w - .6, floor + .64, z, .4, 0xd23f7c)); }
  // Baskets of flowers along the deck, barrels of them on the pier.
  const pink = [0xd23f7c, 0xe58a2f, 0xc8325a, 0xf0c33c];
  for (const [i, z] of [-22.6, -19.2, -15.8, -12.4].entries()) { paint.push(flowers(-37.7, floor + 2.5, z, .36, pink[i % 4], .42), beam([-37.7, floor + 2.6, z], [-37.7, top, z], .012, DARK, 3)); }
  for (const [i, x] of BARRELS.entries()) { wood.push(dye(rod(.3, .36, .5, x, PIER, -6.3, 10), 0x7a5a3c)); paint.push(flowers(x, PIER + .66, -6.3, .4, pink[(i + 1) % 4], .12)); }
  // Benches, the fuel pump with its hose, bags on a cart, life rings.
  for (const x of [8, 30]) for (let i = 0; i < 4; i++) wood.push(block(1.9, .05, .12, x, PIER + .46, -6.55 + i * .14, 0xa2845b), ...(i < 2 ? [block(1.9, .12, .04, x, PIER + .68 + i * .17, -6.66, 0xa2845b), block(.06, .46, .5, x + (i - .5) * 1.6, PIER + .23, -6.35, DARK)] : []));
  paint.push(block(1.1, 1.5, .6, 11, AFLOAT + .75, -.6, 0xece8dc), block(1.12, .34, .62, 11, AFLOAT + 1.3, -.6, CORAL), block(.5, .3, .02, 11, AFLOAT + .85, -.29, 0x283438), dye(new THREE.TorusGeometry(.27, .05, 6, 14).translate(12, AFLOAT + .72, -.42), 0x1c1e20), dye(new THREE.TorusGeometry(.21, .05, 6, 14).translate(12, AFLOAT + .72, -.38), 0x1c1e20), block(.1, 1, .3, 12, AFLOAT + .5, -.6, CORAL));
  const cart = -6.2, on = PIER + .38;
  paint.push(block(1.7, .08, .85, 26.4, PIER + .34, cart, 0x3c4a4e), beam([27.3, PIER + .36, cart], [27.75, PIER + 1, cart], .025, 0x3c4a4e), beam([27.75, PIER + 1, cart - .22], [27.75, PIER + 1, cart + .22], .025, 0x3c4a4e), ...copies(dye(new THREE.CylinderGeometry(.15, .15, .07, 10).rotateX(pi / 2), RUBBER), [[25.8, -.42], [27, -.42], [25.8, .42], [27, .42]].map(([x, z]) => ({ x, y: PIER + .16, z: cart + z }))));
  paint.push(...suitcase(25.95, on, cart - .12, .62, .44, .3, 0x2f4d74), ...suitcase(26.02, on, cart + .23, .52, .36, .24, 0x8f3f2e), ...suitcase(28.35, PIER, cart + .1, .3, .55, .22, 0x3c5a50));
  // A soft bag beside them: a ball drawn out to a roll.
  const soft = new THREE.SphereGeometry(1, 10, 7).rotateZ(pi / 2), q = soft.attributes.position; for (let i = 0; i < q.count; i++) q.setXYZ(i, Math.sign(q.getX(i)) * Math.abs(q.getX(i)) ** .5 * .36, q.getY(i) * .17, q.getZ(i) * .17); soft.computeVertexNormals();
  paint.push(dye(soft.translate(26.75, on + .16, cart), 0x59643c), ...[-.16, .16].map((u) => dye(new THREE.TorusGeometry(.168, .014, 4, 12).rotateY(pi / 2).translate(26.75 + u, on + .16, cart), 0x2a2623)), beam([26.59, on + .33, cart], [26.65, on + .4, cart], .012, DARK, 4), beam([26.65, on + .4, cart], [26.85, on + .4, cart], .012, DARK, 4), beam([26.85, on + .4, cart], [26.91, on + .33, cart], .012, DARK, 4));
  for (const [x, z, y] of [[-3, -6.86, PIER], [21, -6.86, PIER], [-31, -3.6, DECK]]) { paint.push(dye(new THREE.TorusGeometry(.29, .07, 7, 16).translate(x, y + .78, z + .1), CORAL)); for (let i = 0; i < 4; i++) paint.push(dye(box(.17, .1, .16).translate(0, .29, 0).rotateZ(i * pi / 2 + pi / 4).translate(x, y + .78, z + .1), 0xf4f0e6)); }
  // A tin skiff between pier and float.
  const boat = skin([[0, .05, .5], [.35, .42, .36], [1.1, .66, .3], [2.4, .72, .3], [3.6, .66, .32]].map(([x, b, keel]) => [[-b, .72], [-b * .86, keel], [0, keel - .06], [b * .86, keel], [b, .72]].map(([z, y]): P3 => [x, y - .22, z])), () => 0x9aa5a8);
  paint.push(boat.translate(-1.5, 0, -2.6), block(.04, .42, 1.3, 2.1, .3, -2.6, 0x8b9699), block(.3, .05, 1.28, 0, .36, -2.6, 0xb9a27c), block(.3, .05, 1.28, 1.2, .36, -2.6, 0xb9a27c), block(.34, .46, .3, 2.32, .68, -2.6, 0x2b3134), block(.12, .6, .16, 2.34, .1, -2.6, 0x2b3134));
  // Gulls that have the piles to themselves.
  for (const [x, z, a] of [[8, -1.28, .6], [39.4, -1.28, 2.2], [...alongBank(31, -1.3), 4]]) paint.push(...[ball(0, .2, 0, .1, .09, .2, 0xf2f0ea, 7), ball(0, .24, .05, .105, .05, .21, 0x9aa1a6, 7), ball(0, .34, -.15, .06, .06, .07, 0xf6f4ee, 6), block(.025, .02, .07, 0, .33, -.23, 0xe0a63a)].map((g) => g.rotateY(a).translate(x, 1.83, z)));

  // The large plane lies still. The small ones rock, see below. Ropes hold them.
  const big = large(), to = new THREE.Matrix4().makeRotationY(-pi / 2).setPosition(-14, 0, 4.65);
  paint.push(big.paint.applyMatrix4(to), propeller(3, 1.36, .35, 0xe9c04a).translate(...HUB).applyMatrix4(to)); glass.push(big.glass.applyMatrix4(to));
  for (const [a, b] of [[[-11.7, .72, 3.15], [-9.4, .72, 2.25]], [[-17.2, .62, 3.15], [-19.6, .72, 2.25]], [[5.4, .7, 3.05], [7.6, .72, 2.25]], [[.5, .6, 3.05], [-1.8, .72, 2.25]]] as [P3, P3][]) paint.push(...rope(a, b, .1));
  for (const s0 of [22.5, 36]) for (const d of [-3.2, 2.6]) { const [x, z] = alongBank(s0 + d, 2.2), [u, v] = alongBank(s0 + d * 1.45, 1.02); paint.push(...rope([x, .68, z], [u, .72, v], .08)); }
  // Near the shore the ground of the map is higher than the float, so nobody can ride on there. A rope with a sign says why.
  for (const z of [-.95, 2.15]) paint.push(dye(rod(.045, .045, 1.05, GATE, AFLOAT, z, 6), 0xe4e6e0), ball(GATE, AFLOAT + 1.07, z, .06, .06, .06, CORAL, 6));
  paint.push(...rope([GATE, AFLOAT + .98, -.95], [GATE, AFLOAT + .98, 2.15], .1), block(.03, .5, .92, GATE, AFLOAT + .66, .6, 0xf4f0e6));
  for (const [word, y] of [['CREW', .7], ['ONLY', .47]] as [string, number][]) paint.push(...lettering(word, .16, CORAL).map((g) => g.scale(1, 1, .3).rotateY(-pi / 2).translate(GATE + .02, AFLOAT + y, .6)));
  // The mast for the wind.
  paint.push(dye(rod(.06, .04, 5.4, 36.4, PIER, -6.2, 8), 0xe4e6e0), ball(36.4, PIER + 5.45, -6.2, .07, .07, .07, CORAL, 6));

  const o = group(made(wood, 'wood'), made(paint, 'paint'), panes(glass, false), panes(warm, true), lights(bulbs, 0xffcf92));
  const body = small();
  for (const [g, what] of [[body.paint, 'paint'], [body.glass, 'glass']] as const) {
    const one = what === 'glass' ? panes([g], false) : made([g], what), many = new THREE.InstancedMesh(one.geometry, one.material, MOORED.length);
    many.castShadow = many.receiveShadow = true; many.userData = { flood: one.userData.flood, own: one.matrix }; many.name = 'rocking'; o.add(many);
  }
  const sock = made([0, 1, 2, 3, 4].map((i) => dye(new THREE.CylinderGeometry(.25 - i * .03, .28 - i * .03, .44, 12, 1, true).rotateX(-pi / 2).translate(0, 0, .22 + i * .44), i % 2 ? 0xf3efe4 : CORAL)), 'paint');
  sock.name = 'sock'; sock.position.set(36.4, PIER + 5.3, -6.2); sock.rotation.order = 'YXZ'; o.add(sock);
  o.userData.rocking = o.children.filter((c) => c.name === 'rocking'); o.userData.sock = sock; rock(o, 0);
  return o;
}
const spot = new THREE.Matrix4(), each = new THREE.Matrix4(), turned = new THREE.Euler(0, 0, 0, 'YXZ'), spin = new THREE.Quaternion(), where = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
/** The small planes ride on the little waves, each in its own time. The wind plays with the sock. */
function rock(o: THREE.Object3D, time: number) {
  const { rocking, sock } = o.userData as { rocking: THREE.InstancedMesh[]; sock: THREE.Object3D };
  MOORED.forEach(([x, z, turn], i) => {
    turned.set(.009 * Math.sin(time * .83 + i * 2.1), turn + .006 * Math.sin(time * .31 + i), .013 * Math.sin(time * 1.07 + i * 1.7));
    spot.compose(where.set(x, .025 * Math.sin(time * .94 + i * 2.6), z), spin.setFromEuler(turned), one);
    for (const m of rocking) { m.setMatrixAt(i, each.multiplyMatrices(spot, m.userData.own)); m.instanceMatrix.needsUpdate = true; }
  });
  sock.rotation.set(.3 + .08 * Math.sin(time * 1.9) + .05 * Math.sin(time * 4.3), .72 + .16 * Math.sin(time * .53) + .06 * Math.sin(time * 2.7), 0);
}

// ---- The one that flies. It leaves for the middle of the lake, takes off to
// the north over Gas Works, turns far out over the hills and comes back the same way. It keeps clear of the row of buoys.
/** Metres east and south of where it lies, height above the lake, and speed. */
const WAY: [x: number, z: number, h: number, v: number][] = [
  [0, 0, 0, .5], [12, 0, 0, 1.6], [34, -1, 0, 3], [78, -7, 0, 4.2], [128, -28, 0, 5.2], [166, -74, 0, 5.8], [184, -140, 0, 6], [208, -204, 0, 6.5], [242, -294, 0, 9], [268, -402, 0, 17], [284, -522, 0, 26], [292, -642, .1, 32], [296, -760, 3.5, 36],
  [297, -920, 16, 41], [299, -1170, 42, 46], [302, -1520, 82, 51], [322, -2000, 128, 55], [470, -2640, 170, 58], [800, -3300, 200, 60], [940, -4050, 220, 60], [620, -4760, 225, 60], [-40, -4960, 215, 58], [-420, -4480, 200, 56], [-270, -3780, 180, 52],
  [50, -3060, 142, 47], [235, -2430, 92, 43], [290, -1970, 54, 39], [298, -1600, 22, 36], [299, -1330, 4, 33], [298, -1200, .5, 31], [296, -1060, 0, 25], [294, -920, 0, 18], [290, -770, 0, 14], [280, -590, 0, 13], [262, -420, 0, 12], [230, -280, 0, 10], [200, -170, 0, 8],
  [178, -88, 0, 7], [136, -26, 0, 6], [84, 8, 0, 5], [40, 20.5, 0, 4], [12, 23, 0, 2.8], [-3, 23, 0, 2.2], [-11, 19.6, 0, 2], [-14.4, 11.5, 0, 1.8], [-11, 3.4, 0, 1.5], [-4, .1, 0, 1],
];
/** How long it lies at the dock, and how early the propeller turns again. */
const REST = 48, WARM = 16;
interface Row { t: number; x: number; y: number; z: number; v: number }
function timetable(): Row[] {
  const curve = new THREE.CatmullRomCurve3(WAY.map(([x, z, h]) => new THREE.Vector3(x, h, z)), true, 'centripetal'), per = 12, n = WAY.length * per, p = new THREE.Vector3(), out: Row[] = [];
  for (let i = 0; i <= n; i++) {
    curve.getPoint(i / n, p);
    const a = WAY[Math.floor(i / per) % WAY.length][3], b = WAY[(Math.floor(i / per) + 1) % WAY.length][3], v = a + (b - a) * ((i % per) / per), was = out[i - 1];
    out.push({ t: was ? was.t + Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) / ((v + was.v) / 2) : REST, x: p.x, y: Math.max(0, p.y), z: p.z, v });
  }
  return out;
}
const DROPS = 320;
/** A soft round dot: how solid it is at some points from the middle to the rim. */
function dot(stops: P2[]): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const pen = c.getContext('2d')!, soft = pen.createRadialGradient(16, 16, 0, 16, 16, 16); for (const [at, a] of stops) soft.addColorStop(at, `rgba(255,255,255,${a})`); pen.fillStyle = soft; pen.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}
function flyer() {
  const { paint, glass } = large(), plane = group(made([paint], 'paint'), panes([glass], true)), way = timetable();
  // The blades, and behind them in the same drawing the pale disc that is only there while they turn.
  const blades = propeller(3, 1.36, 0, 0xe9c04a), disc = new THREE.RingGeometry(.2, 1.36, 28, 1).toNonIndexed(), n = blades.attributes.position.count, m = disc.attributes.position.count, tint = new Float32Array((n + m) * 4), c = blades.attributes.color.array;
  for (let i = 0; i < n; i++) tint.set([c[i * 3], c[i * 3 + 1], c[i * 3 + 2], 1], i * 4);
  for (let i = 0; i < m; i++) tint.set([.32, .34, .36, Math.hypot(disc.attributes.position.getX(i), disc.attributes.position.getY(i)) > 1 ? .15 : .06], (n + i) * 4);
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.Float32BufferAttribute([...blades.attributes[k].array, ...disc.attributes[k].array], 3));
  g.setAttribute('color', new THREE.BufferAttribute(tint, 4));
  const prop = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: .5 }));
  prop.position.set(...HUB); plane.add(prop);
  // Red on the left, green on the right, white behind: small lamps with a soft glow.
  const three = new THREE.BufferGeometry(); three.setAttribute('position', new THREE.Float32BufferAttribute([-8.93, 3.41, .3, 8.93, 3.41, .3, 0, 5.36, 8.5], 3)); three.setAttribute('color', new THREE.Float32BufferAttribute([1, 0, 0, 0, .8, .1, .9, .86, .8], 3));
  const lamps = new THREE.Points(three, new THREE.PointsMaterial({ map: dot([[0, 1], [.16, .95], [.3, .3], [1, 0]]), color: 0xd0d0d0, size: 1, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  plane.add(lamps);
  // Drops that the floats throw up. Drawn only while it is fast on the water.
  const drops = new THREE.BufferGeometry(); drops.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3)); drops.setAttribute('color', new THREE.BufferAttribute(new Float32Array(DROPS * 4).fill(1), 4));
  const spray = new THREE.Points(drops, new THREE.PointsMaterial({ map: dot([[0, .8], [.45, .42], [1, 0]]), size: 2.6, vertexColors: true, transparent: true, depthWrite: false })); spray.frustumCulled = spray.visible = false; plane.add(spray);
  const wake = wakes(3), o = group(plane, wake.mesh);
  plane.rotation.order = 'YXZ';
  o.userData = { plane, prop, lamps, spray, wake, way, blades: n, all: n + m, row: 0, angle: 0, then: 0 };
  fly(o, 0, 0);
  return o;
}
interface Flight { plane: THREE.Group; prop: THREE.Mesh; lamps: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>; spray: THREE.Points; wake: ReturnType<typeof wakes>; way: Row[]; blades: number; all: number; angle: number; then: number }
/** Where it is at a moment of its round. */
function row(way: Row[], t: number): Row {
  let a = 0, b = way.length - 1;
  if (t <= way[0].t) return { ...way[0], v: 0 };
  while (b - a > 1) { const m = (a + b) >> 1; if (way[m].t <= t) a = m; else b = m; }
  const p = way[a], q = way[b], k = Math.min(1, (t - p.t) / (q.t - p.t || 1));
  return { t, x: mix(p.x, q.x, k), y: mix(p.y, q.y, k), z: mix(p.z, q.z, k), v: mix(p.v, q.v, k) };
}
const curl = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
function fly(o: THREE.Object3D, time: number, night: number) {
  const f = o.userData as Flight, all = f.way[f.way.length - 1].t, dt = Math.min(.1, Math.max(0, time - f.then)); f.then = time;
  // At the start of a ride it is about to leave.
  const t = (time + REST - 22) % all, now = row(f.way, t), away = t > REST ? 1 : 0;
  const near = (d: number) => row(f.way, Math.min(all, Math.max(REST, t + d))), a = near(-.6), b = near(.6), c = near(1.8), heading = (p: Row, q: Row) => Math.hypot(q.x - p.x, q.z - p.z) > .05 ? Math.atan2(q.x - p.x, -(q.z - p.z)) : pi / 2;
  const yaw = heading(a, b), rate = curl(heading(b, c) - yaw) / 1.2, h = now.y, v = now.v, run = Math.hypot(b.x - a.x, b.z - a.z), air = smooth(.3, 5, h);
  // Nose up while it pushes the water, flatter once it planes, and a little higher again to lift off.
  const nose = .012 + .11 * smooth(6, 13, v) * (1 - .55 * smooth(14, 24, v)) * (1 - air) + air * (Math.atan2(b.y - a.y, Math.max(3, run)) + .05), bank = air * Math.max(-.5, Math.min(.5, Math.atan((v * rate) / 9.81))), sway = (1 - air) * (1 - .7 * smooth(8, 20, v));
  f.plane.position.set(now.x, h + (1 - air) * .24 * smooth(9, 24, v) + sway * .03 * Math.sin(time * 1.02), now.z);
  f.plane.rotation.set(nose + sway * .009 * Math.sin(time * .9), -yaw, -bank + sway * .012 * Math.sin(time * 1.2) + sway * rate * .12);
  // The engine rests while people get on.
  const rev = away ? 1 : Math.max(1 - smooth(1, 7, t), smooth(REST - WARM, REST - WARM + 6, t));
  f.angle = (f.angle + dt * rev * (away && v > 9 ? 61 : 38)) % tau; f.prop.rotation.z = -f.angle; f.prop.geometry.setDrawRange(0, rev > .35 ? f.all : f.blades);
  f.lamps.material.size = .35 + .75 * night;
  // Two floats, two lanes of white water.
  f.wake.clear();
  if (h < .25 && v > 1.4) { const sx = Math.cos(yaw), sz = Math.sin(yaw); for (const s of sides) f.wake.add(now.x + sx * s * 1.5, 0, now.z + sz * s * 1.5, yaw, 6, 1.5, Math.min(v, 17)); f.wake.add(now.x, 0, now.z, yaw, 8, 4, Math.min(v, 14)); }
  f.wake.done();
  const wet = smooth(6.5, 14, v) * (1 - smooth(.15, .7, h));
  if ((f.spray.visible = wet > .02)) {
    const p = f.spray.geometry.attributes.position as THREE.BufferAttribute, k = f.spray.geometry.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < DROPS; i++) {
      const r = Math.sin(i * 78.2) * 43758.5, q = r - Math.floor(r), e = (time * (1.5 + q) + i * .37) % 1, s = i % 2 ? 1 : -1, wide = i % 5 ? 1 : -.45;
      p.setXYZ(i, s * (1.55 + wide * (.45 + e * (1.5 + 2.6 * q))), .05 + (1.7 + 3 * q) * e * (1.15 - e) * (.4 + .6 * wet), .1 + q * 1.8 + e * (4 + 12 * wet)); k.setW(i, wet * .72 * smooth(0, .08, e) * (1 - e));
    }
    p.needsUpdate = k.needsUpdate = true; (f.spray.material as THREE.PointsMaterial).color.setRGB(3, 2.95, 2.8).multiplyScalar(1 - .93 * night);
  }
}

// ---- What one can ride on, and who is there.
/** The height of the boards above the lake at a point of the dock: the landing, its ramp, the pier, the step down to the floats. */
function boardsAt(x: number, z: number): number | undefined {
  if (x > -39.4 && x < -23 && z > -12 && z < -3.5 || x > -39.2 && x < -35.2 && z > -24.4 && z < -11.9) return DECK;
  if (x >= -23 && x <= -9 && Math.abs(z + 5.5) < 1.15) return DECK + .03 + (PIER - DECK) * (x + 23) / 14;
  if (x > -9 && x < 37 && z > -7 && z < -4) return PIER;
  if (Math.abs(x - 17) < 1.1 && z >= -4 && z <= -1.1) return PIER + .03 + (AFLOAT - PIER) * (z + 4) / 2.9;
  if (x > -32 && x < 40 && Math.abs(z - .6) < 1.7) return AFLOAT;
  const u = x - BANK.x, v = z - BANK.z, s = u * Math.sin(BANK.turn) + v * Math.cos(BANK.turn), out = u * Math.cos(BANK.turn) - v * Math.sin(BANK.turn);
  return s > -2 && s < BANK.long && Math.abs(out) < 1.1 ? AFLOAT : undefined;
}
const sunk = new WeakMap<object, unknown>();
/** The map takes the height of the bank for the ground below the lake, and nobody can ride lower than the ground. So under the dock the ground goes down to the water, where no shore is near. */
function deepen(o: THREE.Object3D, world: World) {
  const { x, y, z } = o.position, d = world.tile(x, z)?.data; if (!d?.level || sunk.get(o) === d) return; sunk.set(o, d);
  const step = d.size / d.cells, near = [-1, -.5, 0, .5, 1];
  for (let j = 0; j <= d.cells; j++) for (let i = 0; i <= d.cells; i++) { const u = d.x + i * step, v = d.z + j * step, k = j * (d.cells + 1) + i; if (Math.abs(u - x - 8) < 42 && Math.abs(v - z) < 15 && near.every((a) => near.every((b) => world.wet(u + a * step, v + b * step)))) d.heights[k] = Math.min(d.heights[k], y); }
}
/** Where somebody is, on what, the bearing they look to, and what they do in turn. */
type Stay = [x: number, z: number, on: number, way: number, ways: Doing[]];
const FOLK: Stay[] = [
  // Passengers with their bags at the bench, two who go to the plane, and somebody of the dock beside it.
  [29.6, -6.3, PIER, 180, ['sitText', 'sit']], [30.45, -6.3, PIER, 180, ['sit', 'sitTalk']], [28.7, -5.2, PIER, 150, ['drink', 'standL', 'read']], [27.7, .7, AFLOAT, 100, ['straps', 'standR']], [26.8, 1.3, AFLOAT, 80, ['talk', 'clasp']], [29.9, 1.4, AFLOAT, 285, ['hip', 'talk', 'folded']],
  // Those who came to look, somebody who waits by the door, and a pilot at the small planes.
  [-28.4, -4.05, DECK, 165, ['snap', 'standL']], [-27.5, -4.1, DECK, 195, ['pockets', 'talk']], [-36.1, -9.4, DECK, 80, ['read', 'drink', 'standR']], [...alongBank(18, .2), AFLOAT, 118, ['folded', 'hip', 'standL']],
];
/** People of the city who are here for a while. They are drawn with all others, and nobody rides through them. */
function folk(o: THREE.Object3D, world: World) {
  const mine: World['bystanders'][number] = { x: 0, z: 0, bodies: [] }, all: { dress: Dress; act: Act; next: number; look: number; aim: number }[] = []; world.bystanders.push(mine);
  mine.show = (dt, { crowd, chill }, me) => {
    const { x, y, z } = o.position; mine.bodies.length = 0; mine.x = me.x; mine.z = me.z; if (!crowd.cast.length || !o.visible || Math.hypot(me.x - x, me.z - z) > 170) return;
    if (!all.length) FOLK.forEach(([, , , , ways], i) => { const dress = unlike(all.slice(-4).map((q) => q.dress).reverse(), crowd.cast, chill), act = new Act(hash(i, 11)); if (ways[0].startsWith('sit')) dress.kit &= ~(bit('pack') | bit('purse')); if (ways[0] === 'straps') dress.kit |= bit('pack'); act.to(ways[0], hash(i, 12)); all.push({ dress, act, next: 3 + 9 * hash(i, 13), look: 0, aim: 0 }); });
    FOLK.forEach(([u, v, on, way, ways], i) => {
      const q = all[i], away = Math.hypot(x + u - me.x, z + v - me.z); if (away > 130) return;
      q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(ways[Math.floor(Math.random() * ways.length)]); q.aim = (Math.random() - .5) * 1.2; }
      q.look += Math.max(-2, Math.min(2, (q.aim - q.look) * 3)) * Math.min(dt, .1); if (away < 6) mine.bodies.push(x + u, z + v, .26);
      crowd.put(q.dress, q.act, x + u, y + on, z + v, way * pi / 180, away, q.look, HOLDS[q.act.doing] ?? 0, 0, 0, undefined, .5 * (o.userData.night ?? 0));
    });
  };
}
const met = new WeakMap<object, World>();
/** Tells the world of the boards and the people, once. */
function meet(o: THREE.Object3D, world: World) {
  if (met.get(o) === world) return; met.set(o, world);
  world.walkways.push((x, z, _ground, height) => { const h = boardsAt(x - o.position.x, z - o.position.z); return h === undefined || o.position.y + h > height + 1.3 ? undefined : o.position.y + h; });
  folk(o, world);
}

/** The height of the lake, once the map around it is there. */
const afloat = (o: THREE.Object3D, world: World) => { const { x, z } = o.position; if (world.tile(x, z)?.data.level) o.position.y = world.bed(x, z); };
/** Far away nobody can see them. */
const far = (o: THREE.Object3D, x: number, z: number, reach: number) => { o.visible = Math.hypot(x, z) < reach; return false; };
export const SEAPLANES: Landmark[] = [
  { name: 'Seaplane Dock, Lake Union', lat: 47.62844, lon: -122.3391996, look: 0, spots: [[-46.2, -14.8, 8]], build: dock,
    // The house, on the pier the benches, the barrels and the cart, and on the float the pump and the rope.
    body: [HOUSE, ...[8, 30].map((x) => rect(1.9, .5, x, -6.35)), ...BARRELS.map((x) => rect(.6, .6, x, -6.3)), rect(1.8, .9, 26.4, -6.2), rect(1.6, .6, 11.3, -.6), rect(.2, 3.3, GATE, .6)],
    move: (o, time, night) => { rock(o, time); shine(o, night, 3); flood(o, night, 0xffdcae, .16, 7); },
    visit: (o, _time, night, x, z, world) => { o.userData.night = night; afloat(o, world); meet(o, world); deepen(o, world); return far(o, x, z, 3200); } },
  { name: 'Seaplane of Lake Union', lat: 47.628398, lon: -122.3387597, look: 0, build: flyer, move: (o, time, night) => { fly(o, time, night); flood(o, night, 0xffdcae, .1, 9); },
    visit(o, _time, _night, x, z, world) {
      const { plane } = o.userData as Flight; afloat(o, world);
      return far(o, x - plane.position.x, z - plane.position.z, 5200);
    } },
];
