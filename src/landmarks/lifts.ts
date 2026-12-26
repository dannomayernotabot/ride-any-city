import * as THREE from 'three';
import { pylons } from '../../cities/steamboat-springs/places/pylons';
import { stand as relight } from '../scene/around';
import { carried, place } from '../scene/many';
import { world } from '../scene/materials';
import { Act, type Dress, unlike } from '../scene/people';
import { KID, type Doing } from '../scene/poses';
import { bit } from '../scene/wear';
import type { World } from '../world';
import type { Landmark } from './index';
import { ask } from '../shared/ask';
import { hash, originAt, toLocal, toLatLon, type Origin } from '../shared/geo';
import { bar, box, dye, group, join, lathe, made, prism, rect, rod, type Parts, type P2, type P3 } from './kit';

// OpenStreetMap via OpenFreeMap z14. Use the stations, including the turn on Christie,
// for the alignment. Winter towers follow the survey where known. Heights follow the local terrain.
// Six seats on Christie Peak without footrests, three on Barrows, blue ten-seat cabins on Wild Blue and
// blue eight-seat ones on the Steamboat Gondola are published facts. Shapes and measures are estimates.
// The skiers of cities/steamboat-springs/places/slope-skiers.ts count on where the full chairs of Christie, Barrows
// and the Poma are: whoever changes their speed, spacing or filling has to change it there too.
interface Lift { name: string; points: P2[]; kind: 'gondola' | 'chair_lift' | 'platter'; /** Station with a separate building on the map. */ mappedHut?: number }
const iron = 0x283641, red = 0xa42e2a, zinc = 0x8b959b, concrete = 0x99968e, shellGrey = 0xc3c9cb, dark = 0x1d2429, white = 0xe9f0fa;
const block = (colour: number, ...p: Parameters<typeof box>) => dye(box(...p), colour);
/** How high the cable runs over the ground in a station, and half the way between the two cables. */
const CABLE = 4.1, HALF = 2.55;

/** A tube without ends: arms, legs and thin steel. */
function limb(a: P3, b: P3, r0: number, r1: number, colour: number, n = 4) {
  const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), l = d.length();
  return dye(new THREE.CylinderGeometry(r1, r0, l, n, 1, true).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(p.x, p.y, p.z), colour);
}
/** An arm or a leg in two parts. At the joint each goes on for a little, so that nobody looks through between them. */
function bent(a: P3, b: P3, c: P3, [r0, r1, r2]: P3, upper: number, lower: number): Parts {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), r = new THREE.Vector3(...c), u = q.clone().sub(p).normalize(), w = r.sub(q).normalize(), on = r1 * Math.tan(Math.min(1.2, u.angleTo(w)) / 2) + .012;
  return [limb(a, q.clone().addScaledVector(u, on).toArray(), r0, r1, upper), limb(q.addScaledVector(w, -on).toArray(), c, r1, r2, lower)];
}
/** A smooth skin over rows of points. Its outside is where, seen from there, the points run to the left and the rows go up. */
function skin(rows: P3[][], colour: number, closed = false) {
  const n = rows[0].length, at: number[] = [], g = new THREE.BufferGeometry();
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < (closed ? n : n - 1); j++) { const a = i * n + j, b = i * n + (j + 1) % n; at.push(a, a + n, b, b, a + n, b + n); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3)); g.setIndex(at); g.computeVertexNormals();
  return dye(g, colour);
}
/** The same for something that lies: it looks up, or down. */
function sheet(rows: P3[][], colour: number, up = true) {
  const g = skin(rows, colour), n = g.attributes.normal; let y = 0; for (let i = 0; i < n.count; i++) y += n.getY(i);
  return y > 0 === up ? g : skin([...rows].reverse(), colour);
}
/** Lighter and darker from place to place, as lamps and shadows make it. */
function shaded(g: THREE.BufferGeometry, k: (x: number, y: number, z: number) => number) {
  const p = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < p.count; i++) { const m = k(p.getX(i), p.getY(i), p.getZ(i)); c.setXYZ(i, c.getX(i) * m, c.getY(i) * m, c.getZ(i) * m); }
  return g;
}
/** Snow lies on whatever faces up. Things under a roof turn their faces to the side instead. */
function dry(g: THREE.BufferGeometry) {
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) if (n.getY(i) > .3) { const x = n.getX(i), z = n.getZ(i), l = Math.hypot(x, z); n.setXYZ(i, l > .01 ? x / l * .95 : 0, .3, l > .01 ? z / l * .95 : .95); }
  return g;
}
/** What shines at night: how much brighter than by day, and in which colour. A lamp faces down, so that neither sun nor snow falls on it. own: what is dark there stays darker. */
function lit(g: THREE.BufferGeometry, power: number, hue: number, lamp = true, own = false) {
  const n = g.attributes.normal; if (lamp) for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, -1, 0);
  g.userData.lit = [power, hue, own]; return g;
}
/** Whatever is lower than that goes down by so much more, into the hill. */
function sunk(g: THREE.BufferGeometry, limit: number, by: number) {
  const p = g.attributes.position; if (by > 0) for (let i = 0; i < p.count; i++) if (p.getY(i) < limit) p.setY(i, p.getY(i) - by);
  return g;
}
/** Shapes that several stations share are made once. */
const kept = new Map<string, THREE.BufferGeometry>();
const once = (key: string, parts: () => Parts) => { let g = kept.get(key); if (!g) kept.set(key, (g = join(parts()))); return g; };

// ---- What hangs on the cable. The origin is the grip, the way goes towards -z, and +x is the outer side.

const JACKETS = [0xe0431c, 0xf2b01e, 0x12a3b4, 0x2458cc, 0x86c22c, 0xcf2a6c, 0xf4f1ea, 0xf0741a, 0x6d42b5, 0x3b4450, 0x1f9d63].map((c) => new THREE.Color(c));

/** A chair for so many, with a pad for each and the bar closed. */
function chair(seats: number) {
  const wide = seats * .52, w = wide / 2 + .06, k = seats > 3 ? .62 : .9, p: Parts = [
    block(iron, .3, .2, .62), limb([0, 0, .02], [0, -1.36, .24], .055, .055, zinc, 6), limb([-w * k, -1.36, .24], [w * k, -1.36, .24], .05, .05, zinc, 6),
    ...[-.17, .2].map((z) => limb([-w, -3.15, z], [w, -3.15, z], .035, .035, zinc)), limb([-w, -2.46, .4], [w, -2.46, .4], .035, .035, zinc),
    // The bar lies across the laps. No footrest: skis have to clear the mid-station.
    limb([-w, -2.71, -.36], [w, -2.71, -.36], .028, .028, 0xb9c0c4),
  ];
  for (const s of [-1, 1]) p.push(limb([s * w * k, -1.36, .24], [s * w, -2.3, .42], .045, .045, zinc, 5), limb([s * w, -2.3, .42], [s * w, -3.15, .22], .045, .045, zinc, 5), limb([s * w, -3.15, .22], [s * w, -3.15, -.27], .04, .04, zinc),
    limb([s * w, -2.45, .38], [s * w, -2.71, -.36], .026, .026, 0xb9c0c4));
  for (let i = 0; i < seats; i++) { const x = (i + .5) * .52 - wide / 2; p.push(block(0x2b333a, .48, .09, .5, x, -3.07, 0), dye(box(.48, .5, .07).rotateX(.13).translate(x, -2.74, .31), 0x27455c)); }
  return join(p);
}
/** The chair of the lifts high on the mountain, and the plate of the Poma. */
function plain(platter: boolean) {
  const p: Parts = [block(iron, .44, .14, .35), dye(rod(.061, .061, 1.7, 0, -1.7, 0, 5), iron)];
  if (platter) return join([block(iron, .2, .12, .34), limb([0, 0, 0], [0, -1.74, 0], .022, .018, zinc, 5), dye(rod(.17, .15, .05, 0, -1.76, 0, 10), red)]);
  p.push(block(iron, 3.1, .15, .7, 0, -3.05, 0), block(0x294b64, 3.1, .67, .12, 0, -2.7, .31), block(iron, 3.15, .1, .1, 0, -2.42, -.34),
    ...[-1, 1].map((s) => dye(bar([0, -1.4, 0], [1.5 * s, -3, 0], .047, .047, 4), iron)));
  return join(p);
}
/** Eight or ten people ride in one of these. The corners are round, glass goes all around, skis stand in the holders on the doors. */
function cabin(colour: number) {
  const plan: P2[] = [], a = .92, b = 1.1, r = .46;
  for (const [x, z, t] of [[a - r, b - r, 0], [r - a, b - r, 1], [r - a, r - b, 2], [a - r, r - b, 3]]) for (const u of [0, .5, 1]) { const w = (t + u) * Math.PI / 2; plan.push([x + Math.cos(w) * r, z + Math.sin(w) * r]); }
  const row = (y: number, k: number): P3[] => plan.map(([x, z]) => [x * k, y, z * k]), flat = (y: number, k: number, c: number, up = true) => { const q = row(y, k), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.slice(2).flatMap((e, i) => [q[0], ...(up ? [e, q[i + 1]] : [q[i + 1], e])].flat()), 3)); g.computeVertexNormals(); return dye(g, c); };
  const roof = 0xd4dade, body: Parts = [
    skin([row(-3.56, .8), row(-3.42, .94), row(-2.98, 1), row(-2.66, 1)], colour, true), flat(-3.56, .8, dark, false),
    skin([row(-1.62, .945), row(-1.47, .92), row(-1.32, .78)], colour, true), flat(-1.32, .8, roof),
    // Seen from inside: the wall behind the seats and the floor.
    dry(skin([row(-2.66, .985), row(-3.4, .93)], 0x3b444a, true)), dry(flat(-3.4, .93, 0x23292d)),
    block(iron, .3, .2, .7), limb([0, 0, 0], [0, -1.02, 0], .06, .06, zinc, 5), limb([0, -1.02, -.62], [0, -1.02, .62], .05, .05, zinc),
    ...[-1, 1].map((s) => limb([0, -1.02, s * .6], [0, -1.33, s * .6], .05, .05, zinc)),
    ...[1, 4, 7, 10].map((i) => { const [x, z] = plan[i]; return limb([x, -2.68, z], [x * .945, -1.6, z * .945], .055, .055, colour, 3); }),
    ...[-.5, .5].map((z) => limb([a + .004, -3.3, z], [a * .945 + .006, -1.6, z], .024, .024, dark, 3)),
    block(iron, .17, .1, 1.0, a + .09, -3.12, 0), limb([a + .1, -2.42, -.5], [a + .1, -2.42, .5], .04, .04, iron, 3),
  ];
  const skis = [[-.36, 0xd23c2c], [-.16, 0x2a2e33], [.06, 0xe9e6dc], [.33, 0x1c98a8]].map(([z, c]) => slat(z > .3 ? .25 : .09, z > .3 ? 1.5 : 1.72, c, z > .3, z < .3).rotateY(Math.PI / 2).rotateZ(.05).translate(a + .13, -3.16, z));
  // The panes lean in towards the top, so that is where the sky lies in them. Below they show the dark of the cabin.
  const glass = skin([row(-2.66, .992), row(-2.36, .989), row(-2.02, .975), row(-1.62, .938)], 0xffffff, true), p = glass.attributes.position, c = glass.attributes.color, low = new THREE.Color(0x15222b), sky = new THREE.Color(0x7d9fb6), one = new THREE.Color();
  for (let i = 0; i < p.count; i++) one.copy(low).lerp(sky, Math.min(1, Math.max(0, (p.getY(i) + 2.5) / .88)) ** 1.6).toArray(c.array, i * 3);
  return { solid: join(body), skis: join(skis), glass };
}
/** Two on a bench, as dark as people are behind tinted glass. They look towards -z. White takes some of the colour that each two are given. */
function pair() {
  const p: Parts = [];
  for (const [x, tall] of [[-.4, .03], [.24, -.05]]) {
    const z = .6; p.push(limb([x, -3.02, z], [x, -2.52 + tall, z - .01], .2, .215, 0x737373, 6), limb([x, -2.52 + tall, z - .01], [x, -2.36 + tall, z - .03], .215, .07, 0x737373, 6), limb([x, -2.4 + tall, z - .03], [x, -2.24 + tall, z - .05], .065, .06, 0x241c18, 5));
    p.push(dye(new THREE.SphereGeometry(.135, 6, 4).scale(.95, 1.1, 1.05).translate(x, -2.17 + tall, z - .06), 0x15181b), limb([x - .1, -2.98, z - .1], [x - .11, -2.96, z - .5], .1, .085, 0x15181b), limb([x + .1, -2.98, z - .1], [x + .11, -2.96, z - .5], .1, .085, 0x15181b));
  }
  return join(p.map(dry));
}
/** Somebody on skis or a board: about 150 triangles. White takes the colour that each one is given. Seated, the origin is the seat; standing, it is the snow. */
function rider(board: boolean, stands = false) {
  const jacket = 0xffffff, trousers = board ? 0x6b5f4c : 0x1f242b, boots = board ? 0x2b2725 : 0x3a3f45, hat = board ? 0x4a5059 : 0x14171b, gear = 0xc4c4c4, y = stands ? .86 : 0;
  // On the Poma one leans back a little against the plate, with the pole in front.
  const hip = stands ? .02 : .06, back = stands ? .17 : .1, p: Parts = [];
  p.push(limb([0, y, hip], [0, y + .5, back], .19, .215, jacket, 6), limb([0, y + .5, back], [0, y + .6, back + (back - hip) * .2], .215, .07, jacket, 6));
  const top = y + .72, face = back - .04, head = dye(new THREE.SphereGeometry(.142, 6, 4).scale(.94, 1.08, 1.05).translate(0, top, face), hat), c = head.attributes.color, q = head.attributes.position, buff = new THREE.Color(0x3a332f);
  for (let i = 0; i < c.count; i += 3) if (q.getY(i) + q.getY(i + 1) + q.getY(i + 2) < 3 * (y + .67)) for (let k = 0; k < 3; k++) buff.toArray(c.array, (i + k) * 3);
  // Goggles: a bright band across the face.
  p.push(head, dye(new THREE.CylinderGeometry(.15, .157, .085, 4, 1, true, Math.PI - 1.1, 2.2).translate(0, top + .005, face - .004), 0xf2f2f2));
  for (const s of [-1, 1]) {
    if (stands) p.push(...bent([s * .2, y + .48, back], [s * .25, y + .22, .06], [s * .05, y + .34, -.18], [.075, .06, .05], jacket, jacket), ...bent([s * .1, y + .02, hip], [s * .12, .46, -.14], [s * .12, .04, 0], [.105, .087, .09], trousers, boots));
    else p.push(...bent([s * .2, .5, .1], [s * .25, .24, -.05], [s * .15, .34, -.33], [.075, .06, .05], jacket, jacket), ...bent([s * .1, .1, .06], [s * .12, .09, -.42], [s * (board ? .16 : .12), -.42, board ? -.44 : -.5], [.105, .082, .09], trousers, boots));
    if (!board) p.push(stands ? dye(box(.085, .03, 1.68, s * .12, .02, -.12), gear) : dye(box(.085, .03, 1.62).rotateX(-.13).rotateY(s * -.04).translate(s * .13, -.5, -.6), gear));
  }
  if (board) p.push(dye(box(.27, .03, 1.48).rotateX(-.05).rotateY(1.05).translate(.02, -.49, -.48), gear));
  return join(p);
}
/** The turning wheel at the end of the line. */
function wheel(r: number) {
  const p: Parts = [lathe([[r - .2, -.13], [r + .02, -.13], [r - .05, 0], [r + .02, .13], [r - .2, .13], [r - .2, -.13]], 0xd3b04a, 36), dye(rod(.42, .42, .5, 0, -.25, 0, 12), iron)];
  for (let i = 0; i < 8; i++) p.push(dye(box(r - .5, .17, .12, r / 2 + .1, 0, 0).rotateY(i * Math.PI / 4), i ? 0xe4e6e4 : 0xc2502a));
  return join(p);
}

// ---- Stations. x to the side, y over the ground, the line leaves towards -z and people come from +z. The wheel turns about the origin.

const BACK = 6.4, FRONT = -17, LEVEL = 17.2, /** How high the floor of a gondola lies over the ground. */ FLOOR = .58, /** Where the ramp ends in front of it. */ RAMP = 12;
/** Where the shell is drawn across, and how far it has drawn in there. */
const RIBS: [number, number][] = [90, 62, 32, 0].map((d): [number, number] => { const a = d * Math.PI / 180; return [BACK - 2.2 + 2.2 * Math.sin(a), 1 - Math.cos(a)]; });
RIBS.push(...[...RIBS].reverse().map(([z, k]): [number, number] => [FRONT + BACK - z, k]));
const drawn = ([x, y]: P2, k: number): P2 => [x * (1 - .2 * k), 3.72 + (y - 3.72) * (1 - .17 * k)];
const shell = (line: P2[], colour: number) => skin(RIBS.map(([z, k]) => line.map((p): P3 => { const [x, y] = drawn(p, k); return [x, y, z]; })), colour);
const other = (line: P2[]) => [...line].reverse().map(([x, y]): P2 => [-x, y]);
const LIP: P2[] = [[4.54, 3.74], [4.61, 3.86], [4.64, 4.18]], BAND: P2[] = [[4.61, 4.18], [4.48, 5.3]], EAVE: P2[] = [[4.5, 5.3], [4.37, 5.8], [3.98, 6.22], [3.2, 6.52], [1.9, 6.72]], ROOF = [...EAVE, [0, 6.78] as P2, ...other(EAVE)];

/** The outside of a station: a long low shell with round edges, open at both ends. */
function cover(stripe: number) {
  const p: Parts = [shell(ROOF, shellGrey), shell(LIP, stripe), shell(other(LIP), stripe)];
  // What closes the ends above the way in.
  for (const [z, s] of [[BACK, 1], [FRONT, -1]]) {
    const edge = [...BAND, ...ROOF, ...other(BAND)].map((q) => drawn(q, 1)).filter(([, y]) => y > 4.9), out = new THREE.Shape([[-3.6, 4.9] as P2, [3.6, 4.9] as P2, ...edge].map(([x, y]) => new THREE.Vector2(x, y)));
    p.push(dye(new THREE.ExtrudeGeometry(out, { depth: .1, bevelEnabled: false }).translate(0, 0, z - (s > 0 ? .1 : 0)), 0x5d686e));
  }
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) p.push(dye(box(.07, 1.16, .09).rotateZ(s * .115).translate(s * 4.56, 4.74, -14.5 + i * 2.04), 0x59656c));
  return p;
}
/** The glass, pane by pane between the bars: no two look quite the same, and the lamps hang close to the upper edge. */
function band(): Parts {
  const p: Parts = [], bars = Array.from({ length: 10 }, (_, i): [number, number] => [3.86 - i * 2.04, 0]), all = [[...RIBS.slice(0, 4), bars[0]], ...bars.slice(1).map((b, i) => [bars[i], b]), [bars[9], ...RIBS.slice(4)]];
  for (const s of [-1, 1]) all.forEach((ribs, k) => {
    const line = [0, .5, 1].map((t): P2 => [4.61 - .13 * t, 4.18 + 1.12 * t]), side = s > 0 ? line : other(line), g = skin(ribs.map(([z, d]) => side.map((q): P3 => { const [x, y] = drawn(q, d); return [x, y, z]; })), 0x5f7f8f), own = .84 + .3 * hash(k, s, 7);
    p.push(shaded(g, (_x, y) => own * (.6 + .5 * Math.min(1, Math.max(0, y - 4.18) / 1.1))));
  });
  return p;
}

/** Lamps hang in four rows under the ceiling. */
const ROWS = [-3.8, -1.35, 1.35, 3.8], tubes = () => ROWS.flatMap((x) => Array.from({ length: 6 }, (_, i) => block(0xffedcc, .14, .05, 1.5, x, 4.88, -14.2 + i * 3)));
/** The ceiling, brighter along the lamps. */
function ceiling(): Parts {
  const along = [...RIBS.slice(0, 4), ...Array.from({ length: 11 }, (_, i): [number, number] => [4.2 - (i + 1) * 19 / 12, 0]), ...RIBS.slice(4)];
  return [shaded(sheet(along.map(([z, k]) => [-1, -.93, -.85, -.76, -.58, -.4, -.3, -.2, 0, .2, .3, .4, .58, .76, .85, .93, 1].map((c): P3 => [c * 4.45 * (1 - .2 * k), 4.92, z])), 0xb9bfc0, false),
      (x, _y, z) => .24 + .76 * Math.max(...ROWS.map((r) => Math.exp(-((x - r) ** 2) / .5))) * Math.min(1, Math.max(.15, (5.6 - z) / 4), Math.max(.15, (z + 16.4) / 3)))];
}
/** Rails with tyres that push the cabins along. */
function rails(): Parts {
  const p: Parts = [block(0x6d777c, 1.5, .5, 18.6, 0, 4.66, -6.6)];
  for (const s of [-1, 1]) {
    p.push(block(0x737d82, .2, .14, 16.6, s * HALF, 4.86, -8.3));
    for (let i = 0; i < 24; i++) p.push(dye(new THREE.CylinderGeometry(.2, .2, .11, 8).rotateZ(Math.PI / 2).translate(s * HALF, 4.52, -16.2 + i * .68), dark));
  }
  for (let i = 0; i < 10; i++) { const a = (i + .5) / 10 * Math.PI, c = Math.cos(a), s = Math.sin(a); p.push(dye(new THREE.CylinderGeometry(.2, .2, .11, 8).rotateZ(Math.PI / 2).rotateY(-a).translate(c * HALF, 4.52, s * HALF), dark), dye(box(.86, .14, .2).rotateY(-a + Math.PI / 2).translate(c * HALF, 4.86, s * HALF), 0x737d82)); }
  return p;
}
const LEGS = [-4.8, -13.2];
/** The legs that carry it all. Chairs are met on the snow. */
const legs = (): Parts => LEGS.flatMap((z) => [prism(rect(1.35, 1.9, 0, z), -3.4, 3.3, concrete, rect(1.1, 1.5, 0, z)), prism(rect(1.1, 1.5, 0, z), 3.3, 4.42, concrete, rect(2.3, 2.1, 0, z))]);
/** The outline of the concrete under the floor, a hand behind its edge. */
const FOOT: P2[] = [[-5.6, -15.45], [5.6, -15.45], [5.6, 4.45], [4.6, 4.45], [4.6, 5.1], [3.3, 6.55], [-3.3, 6.55], [-4.6, 5.1], [-4.6, 4.45], [-5.6, 4.45]];
/** For cabins: the floor to get in from, with a trench for the cabins. */
function floor(): Parts {
  const turn = (r: number, to = Math.PI) => Array.from({ length: 11 }, (_, i): P2 => [Math.cos(i / 10 * to) * r, Math.sin(i / 10 * to) * r]), p: Parts = [
    prism(FOOT, -3.4, .2, 0x7d7b75), dry(prism(rect(8.9, 19.6, 0, -5.8), 0, .36, 0x6a6863)), dry(prism([[-1.42, -15.6], [1.42, -15.6], ...turn(1.42)], .1, FLOOR, 0x77756f)),
    dry(prism([...turn(3.74), [-4.72, 0], [-4.72, 5.2], [-3.4, 6.7], [3.4, 6.7], [4.72, 5.2], [4.72, 0]], .1, FLOOR, 0x77756f)),
  ];
  for (let i = 0; i < 10; i++) { const a = (i + .5) / 10 * Math.PI; p.push(dye(box(1.2, .02, .09).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * 3.8, .59, Math.sin(a) * 3.8), 0xe3b23a)); }
  for (const s of [-1, 1]) {
    // Dry by the doors, snow where the roof ends. Nobody falls off: there is a railing along the edge.
    p.push(dry(prism(rect(1.0, 15.6, s * 4.22, -7.8), .1, FLOOR, 0x77756f)), prism(rect(1.05, 20.2, s * 5.24, -5.5), .05, .56, concrete), block(0xe3b23a, .09, .02, 15.6, s * 3.78, .59, -7.8));
    for (let i = 0; i < 9; i++) p.push(limb([s * 5.62, .5, -15.4 + i * 2.45], [s * 5.62, 1.62, -15.4 + i * 2.45], .035, .035, zinc));
    for (const y of [1.08, 1.6]) p.push(limb([s * 5.62, y, -15.4], [s * 5.62, y, 4.2], .028, .028, zinc), limb([s * 5.62, y, -15.4], [s * 4.1, y, -15.4], .028, .028, zinc));
    p.push(limb([s * 4.1, .5, -15.4], [s * 4.1, 1.62, -15.4], .035, .035, zinc));
  }
  return p;
}
/** Snow lies against the concrete, all around but where one walks up and where the cabins leave. */
function bank(deep: (u: number, v: number) => number): Parts {
  const side: [P2, P2][] = [[[2.5, 6.5], [2.5, 7.7]], [[3.3, 6.5], [3.8, 7.6]], [[4.6, 5.1], [5.6, 6.1]], [[5.6, 4.4], [6.9, 4.9]], ...[1, -3, -7, -11].map((v): [P2, P2] => [[5.6, v], [6.9, v]]), [[5.6, -15.4], [6.9, -15.9]], [[5, -15.4], [5.3, -16.7]], [[1.6, -15.4], [1.6, -16.7]]];
  return [-1, 1].map((s) => sheet([side.map(([[u, v]]): P3 => [s * u, .34, v]), side.map(([, [u, v]]): P3 => [s * u, deep(s * u, v) - .04, v])], white));
}
/** The open end of a chair lift that never lets go of its cable: one mast, a frame over the wheel and the drive. */
function mast() {
  const p: Parts = [prism(rect(1.6, 1.9, 0, -.2), -3, .5, concrete), prism(rect(.75, .95, 0, -.2), .5, 4.4, iron, rect(.6, .75)), block(0x55636b, .5, .42, 5.6, 0, 4.72, -.6), block(0x2f6286, 1.6, 1.05, 2.5, 0, 5.4, .2), block(0xc9ced0, 1.75, .1, 2.7, 0, 5.97, .2)];
  for (const s of [-1, 1]) p.push(limb([0, 4.6, -3], [s * HALF, 4.35, -3], .09, .09, iron), block(0x5f6567, .2, .3, 1.7, s * HALF, 4.32, -3));
  return p;
}
/** Short enclosure over the return wheel. Leave both chair lanes open under the drive. */
function terminal(express: boolean) {
  const rim = (w: number, d: number): P2[] => [[-w, -d], [w, -d], [w, d-1.3], [w-.45, d-.45], [w-1.3, d], [1.3-w, d], [.45-w, d-.45], [-w, d-1.3]];
  // The inside end of the bar sweeps a radius of just .975 m. Set the post
  // back between the straight lanes, with the ladder inside the turn.
  const parts = [prism(rect(2.3, 3), -3, .65, concrete), prism(rect(1.2, 1.4, 0, -.5), .65, 3.5, iron, rect(1.4, 1.6, 0, -.5)),
    prism(rim(3.8, 6.3), 3.4, 3.8, express ? red : 0xc99749, rim(4, 6.5)), prism(rim(4, 6.5), 3.8, 5.1, express ? 0x314854 : 0x264b42)];
  if (express) parts.push(prism(rim(4.1, 6.6), 5.1, 5.45, shellGrey, rim(3.7, 6.2)), prism(rim(3.7, 6.2), 5.45, 5.85, shellGrey, rim(2.3, 4.8)));
  else parts.push(prism(rim(4.25, 6.75), 5.1, 5.34, zinc, rim(4.18, 6.68)));
  for (const s of [-1, 1]) {
    for (let j = 0; j < 6; j++) parts.push(block(0x587481, .06, .91, 1.75, s*4, 4.45, j*1.9-5.4));
    parts.push(block(dark, .6, .2, 11, s*HALF, 3.35, -.6), block(zinc, .12, .12, 11, s*HALF, 3.22, -.6),
      block(dark, 1.1, 1.18, .12, s*HALF, 3.95, -6.5), block(zinc, .055, 2.8, .08, s*.29, 2, .5));
    for (const y of [1, 3]) parts.push(block(zinc, .055, .05, .34, s*.29, y, .33));
  }
  for (let j = 0; j < 9; j++) parts.push(block(zinc, .6, .045, .045, 0, .82+j*.3, .5));
  return parts;
}
/** A hut for the lift crew, and its windows. */
const HUT = 2.2;
function hut(x: number, z: number, colour: number, shed = false): [Parts, Parts] {
  const gable = new THREE.Shape([[-1.1, 2.3], [1.1, 2.3], shed ? [1.1, 2.74] : [0, 3.1]].map(([a, b]) => new THREE.Vector2(a, b)));
  const roof = shed ? [dye(box(2.95, .14, 2.9).rotateZ(Math.atan(.2)).translate(x, 2.57, z), 0x3c4347)]
    : [-1, 1].map((s) => dye(box(1.65, .1, 2.9).rotateZ(s * -.63).translate(x + s * .62, 2.72, z), 0x3c4347));
  return [[prism(rect(HUT, HUT, x, z), -2, 2.3, colour), dye(new THREE.ExtrudeGeometry(gable, { depth: HUT, bevelEnabled: false }).translate(x, 0, z - 1.1), colour), ...roof,
    ...[-1, 1].flatMap((s) => [block(0xd9dcd8, .07, .95, 2.3, x + s * .86, 1.62, z), block(0xd9dcd8, 2.3, .95, .07, x, 1.62, z + s * .81), block(0xd9dcd8, 2.3, .06, 2.3, x, 1.62 + s * .45, z)])],
  [block(0x1b2a33, 1.7, .85, 2.26, x, 1.62, z), block(0x1b2a33, 2.26, .85, 1.6, x, 1.62, z)]];
}
/** The name in real letters, as wide as it was painted: each run of dots in the picture of the text becomes one flat piece. They look towards +z. */
const names = new Map<string, THREE.BufferGeometry>();
function letters(name: string) {
  const had = names.get(name); if (had) return had;
  const W = 512, H = 64, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.font = `bold ${H * .64}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, W / 2, H * .53, W * .94);
  const d = g.getImageData(0, 0, W, H).data, at: number[] = [], up: number[] = [], put = (a: number, b: number, t: number, e: number) => { for (const [x, y] of [[a, e], [b, e], [b, t], [a, e], [b, t], [a, t]]) { at.push((x / W - .5) * 6.1, (.5 - y / H) * .76, 0); up.push(0, 0, 1); } };
  let open = new Map<number, number>();
  for (let y = 0; y <= H; y++) {
    const now = new Map<number, number>();
    if (y < H) for (let x = 0, a = -1; x <= W; x++) { const on = x < W && d[(y * W + x) * 4 + 3] > 127; if (on && a < 0) a = x; if (!on && a >= 0) { const k = a * W + x; now.set(k, open.get(k) ?? y); open.delete(k); a = -1; } }
    for (const [k, t] of open) put(Math.floor(k / W), k % W || W, t, y);
    open = now;
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(up, 3));
  names.set(name, dye(out, 0xfff2cb)); return out;
}

// ---- Around the stations: who waits there, the lanes they wait in, lamps. All in the frame of the station.

/** foot: where one gets into a gondola, top: where one gets out, six and three: where so many sit down, turn: the middle of Christie, plate: the foot of the Poma, perch: the top of Barrows. */
type Yard = 'foot' | 'top' | 'six' | 'turn' | 'three' | 'plate' | 'perch';
/** Somebody who waits or works there. turn: which way they look, in degrees to the right of the line. floor: they stand on the floor of the station, not on the snow. */
interface Guest { u: number; v: number; turn: number; does: Doing[]; gear?: 'skis' | 'board' | 'worn'; floor?: boolean; crew?: boolean; child?: boolean; /** Also in summer. */ always?: boolean }
/** Where a line of people ends, and the way it looks. wide: half its width. Those who come down the hill in slope-skiers.ts wait in the first one, everybody else in the second. */
interface Lane { to: P2; turn: number; wide: number; from: number; long: number }
const LANES: Partial<Record<Yard, [Lane, Lane]>> = {
  six: [{ to: [2.55, 5.6], turn: -40, wide: 2.8, from: 1.2, long: 12 }, { to: [-2, 7], turn: 40, wide: 1.75, from: .2, long: 9.4 }],
  three: [{ to: [2.55, 5.5], turn: 39.6, wide: 1.6, from: 1.2, long: 10.5 }, { to: [4.7, 7.4], turn: -40, wide: 1.2, from: .2, long: 7.2 }],
};
/** So far behind the front of a line, and so far to the right of its middle. */
const behind = ({ to, turn }: Lane, d: number, r: number): P2 => { const s = Math.sin(turn * Math.PI / 180), c = Math.cos(turn * Math.PI / 180); return [to[0] - s * d + c * r, to[1] + c * d + s * r]; };
const CREW = new THREE.Color(0xc4471d), guests = new Map<string, Guest[]>();
/** seed: another number, and it is another crowd. */
function guestsOf(yard: Yard, seed: number): Guest[] {
  const had = guests.get(yard + seed); if (had) return had;
  const all: Guest[] = [], h = (i: number, k: number) => hash(i, k, 61 + seed), crew = (u: number, v: number, turn: number, floor = false, always = false) => all.push({ u, v, turn, does: ['folded', 'hip', 'standL'], floor, crew: true, always });
  if (yard === 'foot') {
    // Six lanes, and those who talk have turned to each other.
    (seed ? [1, 3, 4, 2, 3, 2] : [3, 4, 2, 4, 3, 1]).forEach((n, l) => { for (let k = 0; k < n; k++) { const i = l * 7 + k, talks = k % 2 ? h(i - 1, 5) < .45 : h(i, 5) < .45 && k + 1 < n; all.push({ u: (l - 2.5) * 1.45 + .4 * (h(i, 1) - .5), v: 14.35 + .6 * h(l, 2) + k * 1.4 + .25 * h(i, 3), turn: talks && !(k % 2) ? 150 + 40 * h(i, 4) : 34 * (h(i, 4) - .5), does: ['brolly'], gear: h(i, 6) < .27 ? 'board' : 'skis', child: h(i, 8) > .9, always: h(i, 9) < .35 }); } });
    for (const [u, v, turn, gear] of [[4.55, -2.6, -72, 'skis'], [4.7, -4.1, -100, 'board'], [4.5, -7.2, -84, 'skis'], [-.9, 6.1, 20, 'skis'], [1.1, 5.4, 40, 'skis']] as [number, number, number, 'skis' | 'board'][]) all.push({ u, v, turn, does: ['brolly'], gear, floor: true, always: v < -5 });
    crew(4.35, .9, -120, true, true); crew(-4.5, -9.4, 80, true, true); crew(4.9, 12.7, 200);
  } else if (yard === 'top') {
    for (const [u, v, turn, gear] of [[-4.5, -1.6, 160, 'skis'], [-2.2, 5.9, 190, 'skis'], [1.6, 5.7, 170, 'board']] as [number, number, number, 'skis' | 'board'][]) all.push({ u, v, turn, does: ['brolly'], gear, floor: true, always: v > 5.8 });
    crew(4.5, -3.2, -90, true, true);
  } else if (yard === 'perch') crew(4.35, -.6, -85); else if (yard === 'plate') {
    all.push({ u: 2.9, v: 4.3, turn: -34, does: ['standL', 'standR'], gear: 'worn' }, { u: 4.1, v: 6.2, turn: -36, does: ['standR', 'talk'], gear: 'worn', child: true }); crew(-2.1, 1.3, 70);
  } else {
    const line = LANES[yard]?.[1], many = yard === 'six' ? 3 : 2;
    if (line) for (let k = 0; k < (many + 1 | 1) + 1; k++) for (let l = 0; l < many; l++) { const i = k * many + l; if (k && h(i, 11) < .16) continue; const [u, v] = behind(line, .95 + k * 2.05 + .5 * h(i, 12), (l - (many - 1) / 2) * 1.02 + .15 * (h(i, 13) - .5)); if (k * 2.05 + 1 < line.long) all.push({ u, v, turn: line.turn + 14 * (h(i, 14) - .5), does: h(i, 15) < .3 ? ['talk', 'standR'] : ['standL', 'standR', 'clasp'], gear: 'worn', child: yard === 'three' && h(i, 16) < .45 }); }
    // One by the place where they sit down, one across from there.
    if (yard === 'turn') crew(-5.7, -4.2, 90); else { crew(.35, yard === 'six' ? -1.9 : -2.3, 80); crew(yard === 'six' ? 5.4 : 4.3, yard === 'six' ? -2.3 : 1.9, -70); }
  }
  guests.set(yard + seed, all); return all;
}
const GEAR = [0xd23c2c, 0x2a2e33, 0xe9e6dc, 0x1c98a8, 0xe8b21e, 0x2f56b8, 0x7ac143, 0xe56a1c];
/** A ski or a board that stands upright on its end: pointed or round, with the binding in the middle. It is as wide as x, and one looks at it along z. */
const slat = (wide: number, high: number, colour: number, board = false, bare = false) => once(`slat ${wide} ${high} ${colour} ${bare}`, () => {
  const a = wide / 2, t = board ? .16 : .13, low: P2[] = board ? [[a, t], [a * .55, 0], [-a * .55, 0], [-a, t]] : [[a, 0], [-a, 0]];
  return [prism([...low, [-a, high - t], [-a * .5, high - t * .3], [0, high], [a * .5, high - t * .3], [a, high - t]], -.012, .012, colour).rotateX(-Math.PI / 2), ...(bare ? [] : board ? [.32, .68] : [.44]).map((k) => block(0x23272c, wide * .82, board ? .17 : .27, .075, 0, high * k, .045))];
}).clone();
/** What a guest has with them: skis or a board held upright, or skis on the feet and poles in the snow. They look towards -z. */
function gear(g: Guest, i: number): Parts {
  const c = GEAR[Math.floor(hash(i, 21) * GEAR.length)], k = g.child ? KID : 1;
  if (g.gear === 'board') return [slat(.27 * k, 1.5 * k, c, true).rotateX(.05).rotateY(.5 + Math.PI * (i & 1)).translate(.19 * k, 0, -.33 * k)];
  if (g.gear === 'skis') return [...[0, 1].map((s) => slat(.08, 1.72 * k, c).rotateY(s * Math.PI).rotateZ(s ? .016 : -.016).rotateX(.04).translate(.17 * k, 0, (-.27 - s * .05) * k)), limb([.3, 0, -.4 * k], [.22 * k, 1.2 * k, -.28 * k], .012, .014, dark, 3)];
  return [-1, 1].flatMap((s) => [dye(box(.085, .03, 1.62 * k, s * .11 * k, .03, -.13), c), dye(box(.08, .02, .2).rotateX(.4).translate(s * .11 * k, .065, -.13 - .89 * k), c), block(0x34383d, .11, .13, .32, s * .11 * k, .09, -.02), limb([s * .4 * k, 0, -.3], [s * .27 * k, .98 * k, -.06], .012, .014, dark, 3)]);
}
const RACKS: Partial<Record<Yard, [number, number, number][]>> = { foot: [[7.7, 13.6, 0], [7.7, 17.4, 0]], six: [[8.9, -1.1, 90]] };
/** Lamps on poles, with their height, and the hut of the crew. */
const POLES: Partial<Record<Yard, P3[]>> = { foot: [[-5.9, 18.2, 5.2], [5.9, 18.2, 5.2]], six: [[-9.4, 9.6, 5.2], [6.9, 1.2, 5.2]], three: [[7.6, 5.2, 4.6]], plate: [[-2.6, 3.4, 4.6]] }, HUTS: Partial<Record<Yard, [number, number, number]>> = { six: [8.7, -5, 0x3b5568], turn: [8.7, -5, 0x3b5568], three: [5.8, 1.4, 0x2f5a45], perch: [5.8, 1.4, 0x2f5a45] };
/** What burns there at night, for the map of the night's lights: where, how high, how strong, how far it reaches, and whether it shines on the sign. */
function lampsOf(yard: Yard): [number, number, number, number, number, boolean?][] {
  const all: ReturnType<typeof lampsOf> = (POLES[yard] ?? []).map(([u, v, y]) => [u, y - .1, v, 62, 17]), h = HUTS[yard];
  if (yard === 'foot' || yard === 'top' || yard === 'six' || yard === 'turn') { for (const v of [2.5, -3.5, -9.5, -15]) for (const u of [-3.4, 3.4]) all.push([u, 4.6, v, 15, 11]); if (yard === 'foot' || yard === 'six') all.push([0, 6.2, 9.6, 26, 9, true]); }
  if (h) all.push([h[0], 2.7, h[1] + 1.5, 12, 7]); if (yard === 'three') all.push([0, 4.3, 1.4, 34, 13]);
  return all;
}

/** Everything that stands on the snow around a station. deep: how high the snow lies there. */
function yardParts(yard: Yard, seed: number, stripe: number, deck: boolean, deep: (u: number, v: number) => number): { still: Parts; glow: Parts; winter: Parts } {
  const still: Parts = [], glow: Parts = [], winter: Parts = [], down = (parts: Parts, u: number, v: number, turn = 0, y = deep(u, v)) => parts.map((g) => g.rotateY(-turn * Math.PI / 180).translate(u, y, v));
  for (const [u, v, y] of POLES[yard] ?? []) {
    const s = u > 0 ? -1 : 1; still.push(...down([dye(rod(.085, .055, y + .4, 0, -.4, 0, 6), iron), limb([0, y - .12, 0], [s * .62, y, 0], .035, .03, iron), block(iron, .5, .07, .26, s * .78, y + .02, 0)], u, v));
    glow.push(...down([lit(block(0xd8d4c6, .4, .04, .2, s * .78, y - .035, 0), 60, 0xffd9a0)], u, v));
  }
  const h = HUTS[yard];
  if (h) { const [walls, panes] = hut(0, 0, h[2]), lamp = [block(iron, .1, .1, .3, 0, 2.66, 1.2), lit(block(0xd8d4c6, .24, .05, .16, 0, 2.6, 1.3), 50, 0xffd9a0)]; still.push(...down([...walls, lamp[0]], h[0], h[1])); glow.push(...down([...panes.map((g) => lit(g, 6, 0xffb765, false)), lamp[1]], h[0], h[1])); }
  // Fences along the lines of a chair lift: posts and two ropes.
  for (const line of LANES[yard] ?? []) for (const s of [-1, 1]) {
    const n = Math.round((line.long - line.from) / 2.1), post = (k: number) => behind(line, line.from + (line.long - line.from) * k / n, s * line.wide);
    for (let k = 0; k <= n; k++) { const [u, v] = post(k), y = deep(u, v); still.push(limb([u, y - .3, v], [u, y + 1.06, v], .035, .035, stripe, 5)); if (k < n) { const [a, b] = post(k + 1), z = deep(a, b); for (const r of [.55, 1]) still.push(limb([u, y + r, v], [a, z + r, b], .02, .02, 0xd9812e, 3)); } }
  }
  for (const [u, v, turn] of RACKS[yard] ?? []) {
    const bars = [-1.25, 1.25].flatMap((x) => [limb([x, -.3, .32], [x, 1.02, 0], .035, .035, zinc), limb([x, -.3, -.32], [x, 1.02, 0], .035, .035, zinc)]);
    still.push(...down([...bars, limb([-1.3, .98, 0], [1.3, .98, 0], .04, .04, zinc), limb([-1.3, .3, .2], [1.3, .3, .2], .03, .03, zinc)], u, v, turn));
    winter.push(...down(Array.from({ length: 8 }, (_, i) => i).filter((i) => hash(i, u * 10 | 0, 3) > .2).flatMap((i) => [-.047, .047].map((e) => slat(.085, 1.62 + .16 * hash(i, 5), GEAR[(i * 3 + Math.abs(Math.round(v))) & 7]).rotateX(-.2).rotateY(Math.PI).translate(-1.1 + i * .31 + e, 0, -.33))), u, v, turn));
  }
  guestsOf(yard, seed).forEach((g, i) => { 
    if (!g.gear) return; const raised = g.floor && deck, parts = gear(g, i + seed * 31);
    if (g.gear !== 'worn') { winter.push(...down(parts, g.u, g.v, g.turn, raised ? FLOOR : deep(g.u, g.v))); return; }
    const k = g.child ? KID : 1, a = g.turn * Math.PI / 180, end = (d: number) => deep(g.u + Math.sin(a) * d, g.v - Math.cos(a) * d), tip = end(.95 * k), back = end(-.7 * k);
    winter.push(...down(parts.map((q) => q.rotateX(Math.atan2(tip - back, 1.65 * k))), g.u, g.v, g.turn, Math.max(deep(g.u, g.v), (tip * .7 + back * .95) / 1.65) + .03));
  });
  return { still, glow, winter };
}

/** So many of one thing that move. */
function fleet(g: THREE.BufferGeometry, most: number, see = false) {
  const look = carried(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: see, roughness: see ? .3 : .62 })), o = new THREE.InstancedMesh(g, look, most);
  o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.count = 0; o.castShadow = true;
  g.setAttribute('drift', new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage));
  if (!see) { o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3).fill(1), 3); look.userData.frosted = true; } // in use: nobody lets snow lie on them
  return o;
}
const sent = (o: THREE.InstancedMesh, n: number) => { o.count = n; o.instanceMatrix.needsUpdate = (o.geometry.attributes.drift as THREE.InstancedBufferAttribute).needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; };
const drift = (m: THREE.InstancedMesh) => (m.geometry.attributes.drift as THREE.InstancedBufferAttribute).array as Float32Array;

/** What the sign says. Which section it is only matters to the map. */
const title = (l: Lift) => l.name.toUpperCase().replace(/ I+$/, '');
/** The colour along the lower edge of a hall: that of the cabins, as far as it is known. */
const stripeOf = (l: Lift) => (l.kind !== 'gondola' ? 0x3a4b57 : l.name.includes('Blue') ? 0x1240b8 : l.name.startsWith('Steamboat') ? 0x1b5a94 : 0x5d686e);
/** On a slope the skis lie on the snow, but the body stays closer to upright. at: where the second column begins. */
function upright(m: Float32Array, at: number) { const l = Math.hypot(m[at], m[at + 1], m[at + 2]), y = m[at + 1] + 1.6 * l, k = l / Math.hypot(m[at], y, m[at + 2]); m[at] *= k; m[at + 1] = y * k; m[at + 2] *= k; }
/** Who sits where on a chair: three ways to fill it. */
const FILLS: Record<number, number[]> = { 6: [0b111111, 0b110011, 0b011110], 3: [0b111, 0b101, 0b110] };
/** The five lifts that one meets from close by. */
const near = (l: Lift) => /^(Steamboat Gondola|Wild Blue Gondola I|Christie.*|Barrows.*|.*Poma.*)$/.test(l.name);
const yardOf = (l: Lift, part: number, last: boolean): Yard | undefined => !near(l) ? undefined : l.kind === 'platter' ? (last ? undefined : 'plate') : l.kind === 'gondola' ? (!last ? 'foot' : l.name.includes('Blue') ? undefined : 'top') : l.name.startsWith('Barrows') ? (last ? 'perch' : 'three') : last ? 'turn' : part ? undefined : 'six';
const seedOf = (l: Lift) => (l.name.includes('Blue') ? 1 : 0);

/** The glass of all halls, in one mesh. Each hall has its place in it and writes there where it stands. */
function panes(most: number) {
  // The game lights some panes of large glass fronts and leaves others dark, by where they are. Here a whole band shines: drawn that small, all of it is in one and the same pane.
  const one = once('band', band), p = one.attributes.position.array, n = one.attributes.normal.array, c = one.attributes.color.array, size = p.length, small = 8000, middle = [12000, 2000, 12000], halls = new Map<string, number>(), g = new THREE.BufferGeometry();
  const at = new THREE.BufferAttribute(new Float32Array(size * most), 3), out = new THREE.BufferAttribute(new Float32Array(size * most), 3), tint = new THREE.BufferAttribute(new Float32Array(size * most), 3);
  g.setAttribute('position', at); g.setAttribute('normal', out); g.setAttribute('color', tint); g.setDrawRange(0, 0);
  return {
    set(key: string, yaw: number, x: number, y: number, z: number) {
      const k = halls.get(key) ?? halls.size, o = k * size, cos = Math.cos(yaw), sin = Math.sin(yaw); if (k >= most) return; halls.set(key, k);
      for (let i = 0; i < size; i += 3) {
        at.array[o + i] = (p[i] * cos + p[i + 2] * sin + x + middle[0]) / small; at.array[o + i + 1] = (p[i + 1] + y + middle[1]) / small; at.array[o + i + 2] = (p[i + 2] * cos - p[i] * sin + z + middle[2]) / small;
        out.array[o + i] = n[i] * cos + n[i + 2] * sin; out.array[o + i + 1] = n[i + 1]; out.array[o + i + 2] = n[i + 2] * cos - n[i] * sin;
      }
      tint.array.set(c, o); at.needsUpdate = out.needsUpdate = tint.needsUpdate = true; g.setDrawRange(0, halls.size * size / 3);
    },
    mesh() { const m = made([one.clone()], 'glass'); m.geometry.dispose(); m.geometry = g; m.frustumCulled = false; m.scale.setScalar(small); return m; },
    /** Puts the mesh right within an object that stands there. */
    fit(m: THREE.Object3D, o: THREE.Vector3) { m.position.set(-middle[0] - o.x, -middle[1] - o.y, -middle[2] - o.z); },
  };
}
/** What the lifts tell the people at their stations and the wheels: how high a station stands, where the cable turns, and how fast. */
interface Known { decks: Map<string, () => number>; hubs: Map<string, { x: number; y: number; z: number; yaw: number; spin: number }>; panes: ReturnType<typeof panes> }
const keyOf = (l: Lift, part: number, last: boolean) => `${l.name} ${part} ${last}`;

function lift(section: Lift, part: number, joint: boolean, known: Known, towers?: number[]): Landmark {
  const start = section.points[part], end = section.points[part + 1], origin = originAt(...start), [ex, ez] = toLocal(origin, ...end), length = Math.hypot(ex, ez);
  const dx = ex / length, dz = ez / length, yaw = Math.atan2(-dx, -dz);
  const gondola = section.kind === 'gondola', poma = section.kind === 'platter', blue = section.name.includes('Blue'), seats = section.name.startsWith('Christie') ? 6 : section.name.startsWith('Barrows') ? 3 : 0, roofed = gondola || seats === 6, close = near(section);
  const half = poma ? 1.2 : HALF, arc = Math.PI * half, lap = 2 * (length + arc);
  const simple = section.kind === 'chair_lift' && !seats;
  const booth = (last: boolean): P2 | undefined => section.mappedHut === part + Number(last) ? undefined : [last ? 7.5 : -7.5, 1.5];
  // On Christie the chairs hang 39 m apart, the others are estimates. Its upper section keeps time with the lower one: at the middle
  // station, where the wheels of both stand close together, their chairs pass by each other at a distance of 11 m.
  const lower = part ? 2 * (toLocal(origin, ...section.points[0]).reduce((a, b) => Math.hypot(a, b)) + arc) : 0, beat = lower / (2 * Math.ceil((lower / 2 - arc) / 39)) / 3.4;
  const n = Math.ceil(length / (gondola ? 87 : seats === 6 ? 39 : poma || seats ? 24 : 50)), count = part ? Math.round(lap / 3.4 / beat) : n * 2, speed = gondola ? 5 : part ? lap / count / beat : 3.4, shift = part ? 21.5 : 0;
  // Keep the cable, its passengers and the solid feet on the same spans.
  const evenly = Math.ceil(length / (poma ? 48 : 84)), stride = length / evenly, at = towers ? [0, ...towers, length] : Array.from({ length: evenly + 1 }, (_, i) => i * stride), tall: number[] = at.map(() => (poma ? 3.5 : gondola ? 15 : 11));
  if (seats === 3) {
    if (!towers) { at.splice(evenly, 0, length - 30); tall.splice(evenly, 0, 7.5); }
    else tall[at.length - 2] = 7.5;
  }
  // Under a roof the cable runs level, and at the top of Barrows from where one gets off.
  const spans = at.length - 1, hall = roofed ? LEVEL : simple ? 6.6 : 0, level = [hall, seats === 3 ? 15 : hall];
  const [lat, lon] = toLatLon(origin, ex / 2, ez / 2), cos = Math.cos(yaw), sin = Math.sin(yaw);
  /** From the frame of a station to that of the lift. */
  const from = (last: boolean, u: number, v: number): P2 => { const s = last ? -1 : 1; return [(last ? ex : -ex) / 2 + s * (cos * u + sin * v), (last ? ez : -ez) / 2 + s * (cos * v - sin * u)]; };
  const xz = (s: number, off = 0): P2 => [dx * (s - length / 2) - dz * off, dz * (s - length / 2) + dx * off];
  // What nobody rides through: the floor of a gondola, or else legs, masts, huts and towers.
  const solid: P2[][] = [], spots: P3[] = [];
  for (const last of [false, true]) {
    const put = (ring: P2[]) => solid.push(ring.map(([u, v]) => from(last, u, v))), h = HUTS[yardOf(section, part, last) ?? 'top'];
    if (gondola) put([[-5.8, -15.9], [5.8, -15.9], [5.8, 5.2], [3.4, 6.7], [-3.4, 6.7], [-5.8, 5.2]]); else if (roofed) for (const z of LEGS) put(rect(1.35, 1.9, 0, z)); else if (seats) put(rect(1.6, 1.9, 0, -.2)); else if (!poma) put(rect(2.3, 3));
    if (h) put(rect(HUT, HUT, h[0], h[1]));
    if (simple) {
      // A roof in the building survey is often the terminal itself. Reserve the
      // turnaround, its cabin and the narrow cable approach, not the whole hillside.
      spots.push([...from(last, 0, 0), 11.5], [...from(last, 0, -11), 10], [...from(last, 0, -19), 6]);
      const p = booth(last);
      if (p) put(rect(HUT, HUT, ...p));
    }
    // The ramp too, but for its last hand's breadth, and the gates before it. A bicycle fits between them.
    if (gondola && !last && !joint) { put(rect(4.9, 4.7, 0, 8.85)); for (let l = 0; l < 6; l++) put(rect(.2, .8, (l - 3) * 1.45 + .3, 13.2)); }
  }
  at.forEach((s, i) => { if (poma || (i && i < spans)) { const [x, z] = xz(s), r = poma ? .18 : .5; solid.push(rect(2 * r, 2 * r, x, z)); } });
  return {
    name: section.name, lat, lon, body: solid, spots,
    build() {
      let shown = Infinity, dressed = Infinity, still = Infinity, cars: THREE.InstancedMesh;
      if (gondola) {
        const c = cabin(blue ? 0x1240b8 : section.name.startsWith('Steamboat') ? 0x1b5a94 : red), g = join([c.solid, c.glass, c.skis]), k = g.attributes.color, a = new Float32Array(k.count * 4), clear = c.solid.attributes.position.count, p = g.attributes.position;
        shown = clear + c.glass.attributes.position.count; dressed = k.count;
        for (let i = 0; i < k.count; i++) a.set([k.getX(i), k.getY(i), k.getZ(i), i >= clear && i < shown ? .84 - .2 * Math.min(1, Math.max(0, (p.getY(i) + 2.66) / 1.04)) : 1], i * 4);
        g.setAttribute('color', new THREE.BufferAttribute(a, 4)); cars = fleet(g, count, true);
      } else cars = fleet(seats ? chair(seats) : plain(poma), count);
      const o = group(cars), y = new Float32Array(spans + 1).fill(NaN), base = new Float32Array(spans + 1), ends = [-ex / 2, -ez / 2, ex / 2, ez / 2];
      // Skiers and boarders, or for the gondola those who sit in the cabins two by two.
      const riders = gondola ? (close ? [pair()] : []) : seats === 6 ? (part ? [rider(false)] : [rider(false), rider(true)]) : seats ? [rider(false)] : poma ? [rider(false, true)] : [], people = riders.map((g) => fleet(g, gondola ? count * 2 : (count / 2 + 1) * (seats || 1)));
      for (const m of people) o.add(m);
      // Between the towers the cable sags.
      const cable = (i: number, t: number) => {
        const l = at[i + 1] - at[i], a = i ? 0 : level[0] / l, b = i === spans - 1 ? 1 - level[1] / l : 1; if (t <= a) return y[i]; if (t >= b) return y[i + 1];
        t = (t - a) / (b - a); return y[i] + (y[i + 1] - y[i]) * t - 4 * t * (1 - t) * l * (b - a) * .012;
      };
      /** The snow under the line: under the skis on the Poma, else the higher one of the two sides. */
      const step = close ? 4 : 12, snow = new Float32Array(Math.ceil(length / step) + 2).fill(NaN);
      const show = (key: string, parts: Parts) => {
        const m = o.userData[key] as THREE.Mesh | undefined;
        if (m) { m.geometry.dispose(); m.geometry = join(parts); return m; }
        const q = made(parts, 'paint'); o.add((o.userData[key] = q)); return q;
      };
      /** The lamps in the 'cable' mesh: from which point on, how they look by day, and what is added at night. */
      let lamps: { from: number; day: Float32Array; more: Float32Array } | null = null, burns = -1;
      o.userData.ends = ends;
      o.userData.fit = (land: (x: number, z: number) => number | null) => {
        const next = new Float32Array(spans + 1).fill(NaN); let changed = false;
        for (let i = 0; i <= spans; i++) {
          const [x, z] = xz(at[i]), h = land(o.position.x + x, o.position.z + z);
          if (h === null) continue;
          next[i] = (base[i] = h - o.position.y) + (!poma && (!i || i === spans) ? CABLE - (joint && !i ? .05 : 0) : tall[i]);
          // The deck of a gondola lies on the highest snow under it, so that none comes up between the floors. Where two lines meet both ask at the same places.
          if (gondola && (!i || i === spans)) {
            const spots = Array.from({ length: 16 }, (_, k): P2 => { const a = k * Math.PI / 8, far = k % 2 ? 8.5 : 4.5; return [x + Math.cos(a) * far, z + Math.sin(a) * far]; });
            if (!i && !joint) for (const u of [-4.4, 0, 4.4]) for (const v of [-10, -15]) spots.push(from(false, u, v));
            next[i] += Math.min(.8, Math.max(0, ...spots.map(([a, b]) => (land(o.position.x + a, o.position.z + b) ?? h) - h)));
          }
          // Where the hill lies askew under the hall of a chair lift, the higher side counts.
          if (seats === 6 && (!i || i === spans)) { const most = Math.max(0, ...[2.5, 0, -4, -8, -12, -16].flatMap((v) => [-half, half].map((u) => { const [a, b] = from(!!i, u, v); return (land(o.position.x + a, o.position.z + b) ?? h) - h; }))); if (most > .2) next[i] += Math.min(1.2, most); }
        }
        for (let i = 0; i < snow.length; i++) {
          let h = NaN; for (const side of poma ? [half] : [-half, half]) { const [x, z] = xz(Math.min(length, i * step), side), q = land(o.position.x + x, o.position.z + z); if (q !== null && !(h > q - o.position.y)) h = q - o.position.y; }
          snow[i] = h;
        }
        // The crest before the last wheel of Barrows is higher than the ground under the wheel. The line comes in just above it, and behind it the snow falls away.
        if (seats === 3) for (let s = length - 20; s < length - 11; s += 1.5) { const [x, z] = xz(s, half), h = land(o.position.x + x, o.position.z + z); if (h !== null && next[spans] < h - o.position.y + 3.75) next[spans] = h - o.position.y + 3.75; }
        // Where the hill bulges between two towers, both grow until everything that hangs on the cable is well clear of the snow. Only close to where people get on and off it comes down to them.
        const need = poma ? 2.8 : gondola ? 6.8 : 6.3;
        for (let round = 0, i = 0; round < 3; round++, i = 0) for (let k = 0; k * step < length; k++) {
          const s = k * step; while (i < spans - 1 && s >= at[i + 1]) i++;
          const l = at[i + 1] - at[i], a = i ? 0 : level[0], b = i === spans - 1 ? l - level[1] : l, d = s - at[i]; if (d <= a || d >= b) continue;
          const t = (d - a) / (b - a), first = !i && !poma, final = i === spans - 1 && !poma, low = snow[k] + Math.min(need, first ? 3.7 + (d - a) * .1 : 99, final ? 3.7 + (b - d) * .1 : 99) - (next[i] + (next[i + 1] - next[i]) * t - 4 * t * (1 - t) * (b - a) * .012);
          if (!(low > 0)) continue;
          if (first) next[1] += Math.min(12, low / Math.max(.2, t)); else if (final) next[i] += Math.min(12, low / Math.max(.2, 1 - t)); else { const q = low / (t * t + (1 - t) * (1 - t)); next[i] += q * (1 - t); next[i + 1] += q * t; }
        }
        for (let i = 0; i <= spans; i++) if (Number.isFinite(next[i]) && !(Math.abs(y[i] - next[i]) < .05)) { changed = true; y[i] = next[i]; }
        if (!changed) return;
        const parts: Parts = [], glow: Parts = [], winter: Parts = [], inside: Parts = [], stripe = stripeOf(section);
        for (let i = 0; i <= spans; i++) {
          if (!Number.isFinite(y[i])) continue;
          const [x, z] = xz(at[i]), h = y[i], last = i === spans;
          if ((!last && i) || poma) {
            const drop = h - base[i] + (poma ? 1.1 : 1.3);
            parts.push(dye(rod(poma ? .15 : .52, poma ? .12 : .32, drop, x, h - drop, z, 7), iron), block(iron, half * 2 + .65, .34, .52).rotateY(yaw).translate(x, h - .2, z));
            for (const s of [-1, 1]) parts.push(block(0x5f6567, .48, .31, 2.5).rotateY(yaw).translate(x - dz * s * half, h, z + dx * s * half));
            if (poma && (last || !i)) parts.push(wheel(half).translate(x, h + .12, z));
          }
          const yard = last || !i ? yardOf(section, part, last) : undefined, foot = h - CABLE;
          const set = (to: Parts, more: Parts) => { for (const g of more) to.push(g.rotateY(yaw + (last ? Math.PI : 0)).translate(x, foot, z)); };
          /** How high the snow lies beside a station, over its own ground. */
          const deep = (u: number, v: number) => { const [a, b] = from(last, u, v), g = land(o.position.x + a, o.position.z + b); return g === null ? 0 : g - o.position.y - foot; };
          if ((last || !i) && !poma) {
            if (roofed) {
              // Legs and concrete go on down until they stand in the hill.
              const corners: P2[] = gondola ? FOOT : LEGS.flatMap((v): P2[] => rect(1.35, 1.9, 0, v)), most = Math.max(0, -2.9 - Math.min(...corners.map(([u, v]) => deep(u, v))));
              set(parts, [once(`cover ${stripe}`, () => cover(stripe)).clone(), sunk(once('legs', legs).clone(), -3, most)]); known.panes.set(keyOf(section, part, last), yaw + (last ? Math.PI : 0), o.position.x + x, o.position.y + foot, o.position.z + z);
              if (gondola) { set(parts, [sunk(once('floor', floor).clone(), -3, most)]); set(winter, bank(deep)); set(inside, [once('inside', () => [...ceiling(), ...rails(), ...tubes()]).clone()]); }
              else { set(parts, [once('rails', rails).clone()]); set(glow, [lit(once('ceiling', ceiling).clone(), 15, 0xffd09a, true, true), ...tubes().map((g) => lit(g, 30, 0xffc98a))]); }
            } else if (seats) set(parts, [sunk(once('mast', mast).clone(), .6, Math.max(0, h - base[i] - CABLE))]);
            else {
              const name = letters(title(section)), p = booth(last), express = section.name.endsWith(' Express');
              set(parts, [once(`terminal ${express}`, () => terminal(express)).clone(), name.clone().scale(.83, 1, 1).translate(0, 4.45, 6.51),
                name.clone().scale(.62, 1, 1).rotateY(Math.PI).translate(0, 4.45, -6.51)]);
              if (p) {
                const [u, v] = p, ground = deep(u, v);
                set(parts, [once(`booth ${express}`, () => hut(0, 0, express ? iron : 0x784b36, express)[0]).clone().translate(u, ground, v)]);
                set(glow, [lit(once('booth glass', () => hut(0, 0, iron)[1]).clone().translate(u, ground, v), 5, 0xffb765, false)]);
              }
            }
            if (roofed || seats) known.hubs.set(keyOf(section, part, last), { x: o.position.x + x, y: o.position.y + h, z: o.position.z + z, yaw, spin: speed / half });
            // The name over the way in.
            if (roofed && !i && !joint && !part) set(gondola ? inside : parts, [block(iron, 6.3, .86, .1, 0, 5.42, BACK + .05), letters(title(section)).clone().translate(0, 5.42, BACK + .115)]);
            if (yard === 'three') set(parts, [block(0x2f5a45, 2.7, .5, .08, 0, 3.55, .72), limb([-.3, 3.55, .6], [-.3, 3.55, .2], .04, .04, iron), limb([.3, 3.55, .6], [.3, 3.55, .2], .04, .04, iron), letters(title(section)).clone().scale(.42, .42, 1).translate(0, 3.55, .775)]);
            // From the square a ramp, gates and lanes to queue in. They follow the ground.
            if (gondola && !i && !joint) {
              const low = deep(0, RAMP) - .06, ramp: Parts = [], k = 2.4;
              ramp.push(sheet([[[k, FLOOR - .005, 6.6], [-k, FLOOR - .005, 6.6]], [[k, low, RAMP], [-k, low, RAMP]]], 0x8b8881), ...[-k, k].map((u) => skin(u > 0 ? [[[u, -2, RAMP], [u, -2, 6.6]], [[u, low, RAMP], [u, FLOOR, 6.6]]] : [[[u, -2, 6.6], [u, -2, RAMP]], [[u, FLOOR, 6.6], [u, low, RAMP]]], concrete)));
              for (const u of [-k, k]) { ramp.push(limb([u, FLOOR + .98, 6.7], [u, low + 1, RAMP], .03, .03, zinc)); for (let k = 0; k < 4; k++) { const g = FLOOR + (low - FLOOR) * k / 3, v = 6.7 + k * 1.75; ramp.push(limb([u, g, v], [u, g + 1, v], .03, .03, zinc)); } }
              set(parts, ramp);
              const lanes: Parts = [];
              for (let l = 0; l < 7; l++) {
                const u = (l - 3) * 1.45, v0 = 14.4 + (l % 2) * 1.1, post = (v: number) => deep(u, v);
                for (let k = 0; k < 4; k++) { const v = v0 + k * 2, g = post(v); lanes.push(limb([u, g - .3, v], [u, g + .98, v], .035, .035, dark, 5)); if (k < 3) for (const r of [.45, .92]) lanes.push(limb([u, g + r, v], [u, post(v + 2) + r, v + 2], .022, .022, stripe, 3)); }
                if (l < 6) { const g = deep(u + .72, 13.2); lanes.push(block(shellGrey, .2, 1.25, .8, u + .3, g + .42, 13.2), block(stripe, .22, .2, .82, u + .3, g + .95, 13.2)); }
              }
              set(parts, lanes);
            }
          }
          if (yard) { const w = yardParts(yard, seedOf(section), stripe, gondola, deep); set(parts, w.still); set(glow, w.glow); set(winter, w.winter); known.decks.set(keyOf(section, part, last), () => o.position.y + y[i] - CABLE); }
          if (last || !Number.isFinite(y[i + 1])) continue;
          const l = at[i + 1] - at[i], a = i ? 0 : level[0] / l, b = i === spans - 1 ? 1 - level[1] / l : 1, cuts = [...(a ? [0] : []), ...[0, .25, .5, .75, 1].map((t) => a + (b - a) * t), ...(b < 1 ? [1] : [])];
          for (const side of [-half, half]) for (let j = 0; j + 1 < cuts.length; j++) {
            const [p, q] = xz(at[i] + cuts[j] * l, side), [c, d] = xz(at[i] + cuts[j + 1] * l, side);
            parts.push(dye(bar([p, cable(i, cuts[j]), q], [c, cable(i, cuts[j + 1]), d], .055, .055, 3), 0x24282b));
          }
        }
        // One mesh for all of it: first what is always there, then the lamps, then what belongs to the winter.
        const more = glow.flatMap((g) => { const [k, hue, own] = g.userData.lit as [number, number, boolean], c = new THREE.Color(hue).multiplyScalar(k), a = g.attributes.color.array; return Array.from(a, (v, i) => (own ? v : 1) * [c.r, c.g, c.b][i % 3]); }), before = parts.reduce((s, g) => s + g.attributes.position.count, 0);
        const m = show('cable', [...parts, ...glow, ...winter]), c = m.geometry.attributes.color.array; lamps = more.length ? { from: before, day: new Float32Array(c.slice(before * 3, before * 3 + more.length)), more: new Float32Array(more) } : null; burns = -1; still = before + more.length / 3;
        if (inside.length) show('inside', inside);
      };
      const now = { x: 0, y: 0, z: 0, turn: 0, up: 0 }, was = { ...now };
      /** Where somebody is who has come so far on the way up, around the wheel, down and around the other one. */
      const find = (s: number, p: typeof now) => {
        s = ((s % lap) + lap) % lap; let d = s, side = half, ahead = 0; p.turn = 0; p.up = s < length ? s : -1;
        if (s >= 2 * length + arc) { const a = (s - 2 * length - arc) / half; d = 0; side = -half * Math.cos(a); ahead = -half * Math.sin(a); p.turn = Math.PI + a; }
        else if (s >= length + arc) { d = 2 * length + arc - s; side = -half; p.turn = Math.PI; }
        else if (s >= length) { const a = (s - length) / half; d = length; side = half * Math.cos(a); ahead = half * Math.sin(a); p.turn = a; }
        let i = Math.min(spans - 1, Math.floor(d / stride));
        while (i && d < at[i]) i--;
        while (i + 1 < spans && d >= at[i + 1]) i++;
        const along = d - length / 2 + ahead; p.x = dx * along - dz * side; p.z = dz * along + dx * side; p.y = cable(i, (d - at[i]) / (at[i + 1] - at[i]));
        return Number.isFinite(p.y);
      };
      const ground = (s: number) => { const i = Math.max(0, Math.min(snow.length - 2, Math.floor(s / step))), t = s / step - i; return snow[i] + (snow[i + 1] - snow[i]) * t; };
      // The shared place() turns the other way around than rotateY, with which the stations stand: hence the minus signs.
      o.userData.ride = (time: number, night: number) => {
        const winter = world.snow.value > .5, step = (time - world.was.value) * speed, m = cars.instanceMatrix.array as Float32Array, way = drift(cars), full = people.map(() => 0);
        const fixed = o.userData.cable as THREE.Mesh | undefined; fixed?.geometry.setDrawRange(0, winter ? Infinity : still);
        if (lamps && fixed && Math.abs(burns - night) > .01) {
          // The mesh gets a trace of light, far too little for paint and concrete. Only the lamps are so bright that one sees it.
          burns = night; const a = fixed.geometry.attributes.color as THREE.BufferAttribute, { from, day, more } = lamps; for (let i = 0; i < day.length; i++) a.array[from * 3 + i] = day[i] + more[i] * night; a.needsUpdate = true; (fixed.userData.flood.value as THREE.Vector4).set(.05 * night, .05 * night, .05 * night, 1e6);
        }
        (o.userData.inside as THREE.Mesh | undefined)?.userData.flood.value.set(1.0 * night, .74 * night, .46 * night, 1e6);
        let k = 0;
        if (gondola) cars.geometry.setDrawRange(0, winter ? dressed : shown);
        for (let j = 0; j < count; j++) {
          const s = j / count * lap + time * speed + shift;
          if (!find(s, now)) continue;
          // The way it came since the last picture. Its own turn runs the other way around than that of the mark.
          if (find(s - step, was)) way.set([now.x - was.x, now.y - was.y, now.z - was.z, -Math.atan2(Math.sin(now.turn - was.turn), Math.cos(now.turn - was.turn))], k * 4); else way.fill(0, k * 4, k * 4 + 4);
          const trip = Math.floor(s / lap), calm = Math.min(1, Math.hypot(now.x - ends[0], now.z - ends[1]) / 30, Math.hypot(now.x - ends[2], now.z - ends[3]) / 30) * (gondola ? .4 : 1), who = now.up >= 0 && winter ? hash(j, trip, 5) : 1;
          let pitch = .022 * calm * Math.sin(time * 1.35 + j * 2.1), tall = 1;
          if (poma && who < .67 && now.up > 4 && now.up < length - 7) {
            // The plate pulls from behind: the skier stands on the snow a little after the grip, the pole leans and grows longer.
            const s1 = now.up - 1.5, g = ground(s1), rise = (ground(s1 + 1.2) - ground(s1 - 1.2)) / 2.4;
            if (Number.isFinite(g) && Number.isFinite(rise)) {
              const p = people[0], q = full[0]++, down = now.y - g - .78, long = Math.hypot(down, 1.6);
              pitch = -Math.asin(1.6 / long); tall = long / 1.76;
              place(p.instanceMatrix.array as Float32Array, q, now.x - dx * 1.5, g + .02, now.z - dz * 1.5, -yaw, Math.atan(rise), .94 + .1 * hash(j, trip, 2)); upright(p.instanceMatrix.array as Float32Array, q * 16 + 4);
              drift(p).set(way.subarray(k * 4, k * 4 + 4), q * 4); JACKETS[Math.floor(hash(j, trip, 3) * JACKETS.length)].toArray(p.instanceColor!.array, q * 3);
            }
          }
          place(m, k, now.x, now.y, now.z, -yaw - now.turn, pitch, 1, .03 * calm * Math.sin(time * 1.05 + j * 1.7), tall);
          if (gondola && close) {
            // Most cabins go up with two or four people, some with nobody. A few ride down. In summer it is quieter.
            const up = now.up > 1 && now.up < length - 1, r = hash(j, trip, up ? 4 : 6), pairs = up ? (r < (winter ? .18 : .55) ? 0 : r < .62 ? 1 : 2) : now.up < 0 && r > .8 ? 1 : 0, p = people[0], a = p.instanceMatrix.array as Float32Array, e = k * 16;
            for (let i = 0; i < pairs; i++) {
              const q = full[0]++, turn = (i + (r > .4 && r < .62 ? 1 : 0)) % 2 ? -1 : 1; for (let c = 0; c < 16; c++) a[q * 16 + c] = m[e + c] * (c < 3 || (c > 7 && c < 11) ? turn : 1);
              drift(p).set(way.subarray(k * 4, k * 4 + 4), q * 4); const c = JACKETS[Math.floor(hash(j * 2 + i, trip, 3) * JACKETS.length)]; p.instanceColor!.array.set([c.r * .8 + .03, c.g * .8 + .03, c.b * .8 + .03], q * 3);
            }
          }
          if (seats && who < .67 && now.up > .5 && now.up < length - (seats === 3 ? 12 : 4)) {
            const fill = FILLS[seats][Math.floor(who / .67 * 3)], e = k * 16;
            for (let i = 0; i < seats; i++) {
              if (!(fill >> i & 1)) continue;
              const kind = people.length > 1 && hash(j * 7 + i, trip, 1) > .74 ? 1 : 0, p = people[kind], q = full[kind]++, sx = (i + .5 - seats / 2) * .52 + (hash(j * 7 + i, trip, 8) - .5) * .05, sy = -3.02;
              place(p.instanceMatrix.array as Float32Array, q, m[e + 12] + m[e] * sx + m[e + 4] * sy, m[e + 13] + m[e + 1] * sx + m[e + 5] * sy, m[e + 14] + m[e + 2] * sx + m[e + 6] * sy, (hash(j * 7 + i, trip, 9) - .5) * .16 - yaw, pitch, (seats === 3 ? .84 : .93) + .11 * hash(j * 7 + i, trip, 2));
              drift(p).set(way.subarray(k * 4, k * 4 + 4), q * 4); JACKETS[Math.floor(hash(j * 7 + i, trip, 3) * JACKETS.length)].toArray(p.instanceColor!.array, q * 3);
            }
          }
          k++;
        }
        sent(cars, k); if (k) cars.computeBoundingSphere();
        people.forEach((p, i) => { sent(p, full[i]); if (cars.boundingSphere) (p.boundingSphere ??= new THREE.Sphere()).copy(cars.boundingSphere); });
      };
      return o;
    },
    fit(o, land) { o.userData.fit(land); },
    move(o, t, night) { o.userData.ride(t, night); },
  };
}

/** All the wheels under the roofs and on the masts turn in one mesh, of which only those nearby are drawn. The glass of the halls is another. */
function wheels(lat: number, lon: number, known: Known, most: number): Landmark {
  return {
    name: 'Lift wheels', lat, lon, build() { const m = fleet(wheel(HALF), most); m.receiveShadow = true; m.frustumCulled = false; const glass = known.panes.mesh(); return Object.assign(group(m, glass), { userData: { m, glass, x: 0, z: 0 } }); },
    fit(o) { known.panes.fit(o.userData.glass, o.position); },
    visit(o, _t, _n, x, z) { o.userData.x = x; o.userData.z = z; return false; },
    move(o, time, night) {
      o.userData.glass.userData.flood.value.set(5.2 * night, 2.6 * night, 1.25 * night, 1e6);
      const m = o.userData.m as THREE.InstancedMesh, step = time - world.was.value; let q = 0;
      for (const h of known.hubs.values()) { const x = h.x - o.position.x, z = h.z - o.position.z; if (Math.hypot(x - o.userData.x, z - o.userData.z) > 700) continue; place(m.instanceMatrix.array as Float32Array, q, x, h.y - o.position.y, z, -h.yaw - time * h.spin % (Math.PI * 2)); drift(m).set([0, 0, 0, -step * h.spin], q++ * 4); }
      sent(m, q); m.visible = q > 0;
    },
  };
}

/** The place around a station: no houses and trees in it, people who wait, and lamps that light it at night. There is nothing to see of it but them. */
function yard(name: string, [lat, lon]: P2, look: number, spots: [number, number, number][], kind?: Yard, seed = 0, deck: () => number | undefined = () => undefined): Landmark {
  const turn = look * Math.PI / 180, c = Math.cos(turn), s = Math.sin(turn);
  interface State { world: World | null; told: Map<string, unknown>; wait: number }
  return {
    name, lat, lon, look, spots, build() { const o = new THREE.Group(); o.userData.bare = true; return o; },
    ...(kind && { visit(o: THREE.Object3D, _time: number, _night: number, far: number, away: number, world: World) {
      const w = (o.userData.yard ??= { world: null, told: new Map(), wait: 0 }) as State, h = deck(); if (h === undefined || Math.hypot(far, away) > 1500) return false;
      const { x, z } = o.position, out = (u: number, v: number): P2 => [x + u * c - v * s, z + u * s + v * c];
      if (w.world !== world) { w.world = world; w.told.clear(); w.wait = 0; invite(world, x, z, out, look, h, kind, seed); }
      // The lamps go into the map of night lights, so that they fall on floors, legs, snow and people. A square of the map that is built anew has to hear of them again.
      if (w.wait-- > 0) return false; w.wait = 20;
      const news = new Map<NonNullable<ReturnType<World['tile']>>, number[]>();
      for (const [u, up, v, power, reach, sign] of lampsOf(kind)) {
        const [a, b] = out(u, v), tile = world.tile(a, b); if (!tile?.relief || w.told.get(tile.data.key) === tile.data) continue;
        const roof = Math.abs(u) < 4.6 && v < 7 && v > -17.5, all = news.get(tile) ?? []; news.set(tile, all);
        all.push(a, (roof || sign ? h : world.land(a, b)) + up, b, power, reach, ...(sign ? [s, -c] : [0, 0]), 1, .72, .42);
      }
      for (const [tile, all] of news) { const d = tile.data; d.floods = new Float32Array([...(d.floods ?? []), ...all]); d.relief = tile.relief!; relight(d); w.told.set(d.key, d); }
      return false;
    } }),
  };
}
/** Those who wait and work at a station stand there from now on. The crowd of the game draws them, their skis stand in the mesh of the lift. */
function invite(world: World, x: number, z: number, out: (u: number, v: number) => P2, look: number, deck: number, kind: Yard, seed: number) {
  const snow = !!world.region.snow, bodies: number[] = [], lately: Dress[] = []; let time = 0;
  for (const [u, v] of POLES[kind] ?? []) bodies.push(...out(u, v), .12); for (const [u, v, t] of RACKS[kind] ?? []) for (const e of [-.9, 0, .9]) bodies.push(...out(u + e * Math.cos(t * Math.PI / 180), v + e * Math.sin(t * Math.PI / 180)), .35);
  for (const line of LANES[kind] ?? []) for (const e of [-1, 1]) for (let d = line.from; d <= line.long; d += .55) bodies.push(...out(...behind(line, d, e * line.wide)), .1);
  const fixed = bodies.length, folk = guestsOf(kind, seed).map((g, i) => { const [a, b] = out(g.u, g.v), raised = g.floor && (kind === 'foot' || kind === 'top'); return { ...g, i, x: a, z: b, y: raised ? deck + FLOOR : world.land(a, b) + (g.gear === 'worn' ? .07 : .02), roof: raised, dress: undefined as Dress | undefined, act: new Act(hash(i, 5, seed)), eyes: 0 }; }).filter((g) => snow || g.always);
  world.bystanders.push({ x, z, bodies, show: (dt, { crowd, chill }, me) => {
    time += dt; bodies.length = fixed; if (!crowd.cast.length) return;
    for (const g of folk) {
      const { i } = g, away = Math.hypot(g.x - me.x, g.z - me.z); if (away > 150) continue;
      if (!g.dress) {
        const d = (g.dress = unlike(lately, crowd.cast, chill, !snow ? [] : hash(i, 31, seed) < (g.crew ? .3 : .68) ? ['helmet'] : ['beanie'], g.child)); d.kit &= ~(bit('pack') | bit('purse') | bit('collar') | bit('scarf')); lately.unshift(d);
        if (g.child) { d.size = KID; d.head = .26; }
        // Bright shells on the slope. The crew all wear the same.
        if (snow || g.crew) { (g.crew ? CREW : JACKETS[Math.floor(hash(i, 33, seed) * JACKETS.length)]).toArray(d.ink, 0); d.ink[3] = hash(i, 34, seed) < .3 ? 3 : 5; if (snow) d.ink[7] = 2 + d.ink[7] % 2; }
      }
      const doing = g.does[Math.floor(time / (9 + 6 * hash(i, 6)) + i * .4) % g.does.length]; g.act.to(!g.crew && !snow && doing === 'brolly' ? (i % 2 ? 'standL' : 'hip') : doing, hash(i, 9)); g.act.step(dt, 0);
      // They look at whoever rides by, or else ahead and at each other.
      const yaw = (look + g.turn) * Math.PI / 180, to = Math.atan2(me.x - g.x, g.z - me.z), t = Math.atan2(Math.sin(yaw - to), Math.cos(yaw - to)), want = away < 9 && Math.abs(t) < 1.3 && hash(i, 7) < .7 ? t * .8 : .45 * Math.sin(time * .23 + i * 5);
      g.eyes += Math.max(-2.2 * dt, Math.min(2.2 * dt, want - g.eyes)); if (away < 8) bodies.push(g.x, g.z, .24);
      crowd.put(g.dress, g.act, g.x, g.y, g.z, yaw, away, g.eyes, 0, 0, 0, undefined, g.roof ? .35 : 0);
    }
  } });
}

interface Mountain { lines: Lift[]; woods: P2[][][] }
let mountain: Promise<Mountain> | undefined;
function survey() {
  return mountain ??= ask<Mountain>(import.meta.env.BASE_URL + 'steamboat/lifts.json', r => r.json()).catch(e => { mountain = undefined; throw e; });
}

// The small-scale landcover used for the horizon loses narrow trails. Keep the
// clearings between the actual forest edges down to about six metres across.
export async function forest(origin: Origin) {
  const { woods } = await survey();
  if (!woods.length) return;
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 768;
  const g = c.getContext('2d')!, [x,z] = toLocal(origin,40.45,-106.77);
  g.translate(512,384);
  g.scale(1/7,1/7);
  g.fillStyle = '#fff';
  for (const rings of woods) {
    g.beginPath();
    for (const r of rings) { r.forEach(([u,v],i) => i ? g.lineTo(u,v) : g.moveTo(u,v)); g.closePath(); }
    g.fill('evenodd');
  }
  const map = new THREE.CanvasTexture(c);
  map.flipY = false;
  return { map, area: new THREE.Vector4(x,z,c.width*7,c.height*7) };
}

/** From where to where, in metres from the foot, the map has trees or houses in the way of a line. The rest was checked in the game and is free. */
const CUTS: Record<string, [number, number][]> = { 'Steamboat Gondola 0': [[0, 63], [704, 736], [2465, 2529]], 'Wild Blue Gondola I 0': [[0, 63], [600, 1357]], 'Christie Peak Express 0': [[0, 468]], 'Christie Peak Express 1': [[0, 899]], 'Barrows Chair Lift 0': [[0, 420]], 'Schnackenberg Poma Lift 0': [[0, 386]] };
/** A house of the map beside the foot of Christie, into which the chairs went. */
const HOUSES: Record<string, [number, number, number][]> = { 'Christie Peak Express 0': [[8, -26, 9]] };

export async function lifts(summer = false) {
  const { lines } = await survey(), tops = lines.filter((l) => l.kind === 'gondola').map((l) => String(l.points[l.points.length - 1])), benches = new Map<string, Landmark>(), known: Known = { decks: new Map(), hubs: new Map(), panes: panes(24) }, yards: Landmark[] = [], all: Landmark[] = [];
  // The hill climbs up to 17 % where most halls stand. Like the real ones they get a level bench cut into it. Two stand on flat ground already.
  // Along the edge the engine levels 20 m more than it is told, so that no corner of the grid sticks out of the floor: the numbers for the floor are what is left.
  // No house of the map stays in the place of a hall.
  const even = [-106.788418, -106.812472];
  for (const l of lines) if (l.kind === 'gondola' || l.name.startsWith('Christie')) l.points.forEach((p, i) => {
    const turn = benches.has(String(p)) || (i > 0 && i + 1 < l.points.length), here = originAt(...p), [x, z] = toLocal(here, ...l.points[i ? i - 1 : 1]), d = Math.hypot(x, z), [lat, lon] = turn ? p : toLatLon(here, x / d * 5.5, z / d * 5.5);
    benches.set(String(p), { name: `${l.name} · ground`, lat, lon, look: turn ? 0 : Math.atan2(x, -z) * 180 / Math.PI, build: () => new THREE.Group(),
      ...(even.includes(p[1]) ? { clear: 13 } : { stadium: { outline: turn ? rect(24, 24) : rect(11.6, 24), floor: turn ? [-2, -2] : [-6, -1] } }) });
  });
  for (const l of lines) l.points.slice(1).forEach((end, part) => {
    const start = l.points[part], [x, z] = toLocal(originAt(...start), ...end), look = Math.atan2(x, -z) * 180 / Math.PI, long = Math.hypot(x, z), key = `${l.name} ${part}`;
    all.push(lift(l, part, tops.includes(String(start)), known, summer ? undefined : pylons[key]));
    if (!near(l)) return;
    // The strip under the line, and more room around the stations.
    const spots: [number, number, number][] = [...(HOUSES[key] ?? [])]; for (const [a, b] of CUTS[key] ?? []) for (let s = a; s <= b; s += 8) spots.push([0, -s, 7.8]);
    if (l.kind !== 'gondola' && !l.name.startsWith('Christie')) spots.push([0, 0, 12], [0, -long, 12]);
    for (const last of [false, true]) { const kind = yardOf(l, part, last); if (kind || !last) yards.push(yard(`${l.name} · ${last ? 'top' : part ? 'middle' : 'foot'}`, last ? end : start, look + (last ? 180 : 0), last ? [] : spots, kind, seedOf(l), () => known.decks.get(keyOf(l, part, last))?.())); }
  });
  // The large shapes are made while the city loads. When a tile arrives, a hall is no more than a copy.
  for (const l of lines) if (l.kind === 'gondola' || l.name.startsWith('Christie')) { const c = stripeOf(l); once(`cover ${c}`, () => cover(c)); letters(title(l)); }
  once('legs', legs); once('floor', floor); once('band', band); once('rails', rails); once('ceiling', ceiling); once('inside', () => [...ceiling(), ...rails(), ...tubes()]);
  const hall = lines.find((l) => l.name === 'Steamboat Gondola')?.points[0];
  return { lifts: [...all, ...benches.values(), ...yards, ...(hall ? [wheels(...hall, known, 40)] : [])] };
}
