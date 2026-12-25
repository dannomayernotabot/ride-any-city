import * as THREE from 'three';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { bar, box, dye, flood, group, join, lights, made, ngon, type P2, type P3, type Parts, plate, prism, rect, rod, shine } from '../kit';

// Lake Union Park: the old armory with the museum, the historic ships, the footbridge with the pond, and the wooden boats.
// Outlines are from OpenStreetMap, heights were measured in photographs against them.

const pi = Math.PI, sides = [-1, 1], white = 0xe9e6dc, navy = 0x2b4a73, gold = 0xc9992c, iron = 0x2b3236;
const UP = new THREE.Vector3(0, 1, 0), CUBE = dye(box(1, 1, 1), 0xffffff);
/** A box. Most things here are boxes, so each is a copy of one. */
function block(w: number, h: number, d: number, x: number, y: number, z: number, c: number) {
  const p = CUBE.attributes.position.array.slice(), k = new Float32Array(p.length), t = new THREE.Color(c), g = new THREE.BufferGeometry();
  for (let i = 0; i < p.length; i += 3) { p[i] = p[i] * w + x; p[i + 1] = p[i + 1] * h + y; p[i + 2] = p[i + 2] * d + z; t.toArray(k, i); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(CUBE.attributes.normal.array.slice(), 3)); g.setAttribute('color', new THREE.BufferAttribute(k, 3));
  return g;
}
/** A bar between two points. Thin and square ones stay open at their ends, nobody sees that. */
function beam(a: P3, b: P3, r: number, c: number, t = r, n = 4) {
  if (r > .07 && n > 4) return dye(bar(a, b, r, t, n), c);
  const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), l = d.length();
  return dye(new THREE.CylinderGeometry(t, r, l, n, 1, true).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(l))).translate(...a), c);
}
/** A squared timber between two points, w wide and h high. */
function plank(a: P3, b: P3, w: number, h: number, c: number) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), m = new THREE.Matrix4().lookAt(p, q, UP);
  return block(w, h, p.distanceTo(q), 0, 0, 0, c).applyMatrix4(m.setPosition(p.add(q).multiplyScalar(.5)));
}
const post = (r: number, t: number, h: number, x: number, y: number, z: number, c: number, n = 8) => dye(t < .08 ? new THREE.CylinderGeometry(t, r, h, n, 1, true).translate(x, y + h / 2, z) : rod(r, t, h, x, y, z, n), c);
/** The same colour, a little lighter or darker, as old boards are. */
const tone = (c: number, k: number, by = .3) => new THREE.Color(c).multiplyScalar(1 + by * (((Math.sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1 - .5)).getHex();
/** A flat outline, seen from both sides. */
const flat = (p: P2[], z: number, c: number) => dye(new THREE.ShapeGeometry(new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)))).translate(0, 0, z), c);
const ball = (r: number, x: number, y: number, z: number, c: number, n = 8) => dye(new THREE.SphereGeometry(r, n, Math.ceil(n * .7)).translate(x, y, z), c);
/** An upright sheet that looks towards -z, for thin things of which only the front is seen. */
const sheet = (w: number, h: number, x: number, y: number, z: number, c: number) => dye(new THREE.PlaneGeometry(w, h).rotateY(pi).translate(x, y, z), c);
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1) - .5) * w);
const put = (list: Parts, turn: number, x = 0, y = 0, z = 0) => list.map((g) => g.rotateY(turn).translate(x, y, z));
/** Corners of a rectangle with round corners. */
const soft = (w: number, d: number, r: number, x = 0, z = 0): P2[] => [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].flatMap(([a, b, q]) => [0, .5, 1].map((k): P2 => [x + a * (w / 2 - r) + r * Math.cos((q + k) * pi / 2), z + b * (d / 2 - r) + r * Math.sin((q + k) * pi / 2)]));
/** A smooth surface through rows of points. */
function skin(rows: P3[][], colour: number) {
  const g = new THREE.BufferGeometry(), n = rows[0].length, idx: number[] = [];
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < n; j++) { const a = i * n + j; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3)); g.setIndex(idx); g.computeVertexNormals();
  return dye(g, colour);
}

// Plain letters of straight strokes on a grid of 4 by 6, so that no sign needs a picture.
const GLYPH: Record<string, string> = {
  A: '00 26 40,12 32', B: '00 06 36 45 44 33 42 41 30 00,03 33', C: '45 36 16 05 01 10 30 41', D: '00 06 26 44 42 20 00', E: '46 06 00 40,03 33', F: '46 06 00,03 33', G: '45 36 16 05 01 10 30 41 43 23', H: '00 06,40 46,03 43', I: '20 26', J: '46 41 30 10 01', K: '00 06,46 02,14 40', L: '06 00 40', M: '00 06 23 46 40', N: '00 06 40 46',
  O: '10 01 05 16 36 45 41 30 10', P: '00 06 36 45 44 33 03', R: '00 06 36 45 44 33 03,23 40', S: '45 36 16 05 04 13 33 42 41 30 10 01', T: '20 26,06 46', U: '06 01 10 30 41 46', V: '06 20 46', W: '06 10 24 30 46', Y: '06 23 46,23 20', '&': '40 14 15 26 35 34 02 01 10 20 42', '1': '15 26 20', '0': '10 01 05 16 36 45 41 30 10',
};
interface Type { thick?: number; /** How long the word shall be. Only the gaps grow, the letters stay. */ wide?: number; /** Below 1 the letters are narrow. */ slim?: number; /** Letters with a body: where their back lies from the front. */ deep?: P3 }
/** A word laid on any surface. at: from metres along the word and up to the point in the model. */
function letters(text: string, h: number, colour: number, at: (u: number, v: number, wide: number) => P3, { thick = h * .17, wide = 0, slim = 1, deep }: Type = {}) {
  const k = h / 6, step = (c: string) => (c === ' ' ? 3.4 : c === 'I' || c === '1' ? 1.1 + 1.7 / slim : 4 + 1.7 / slim), sum = ([...text].reduce((a, c) => a + step(c), 0) - 1.7 / slim) * k * slim, gap = wide ? (wide - sum) / (text.length - 1) : 0, pos: number[] = [];
  let x = 0;
  const four = (...q: P3[]) => { for (const i of [0, 1, 2, 0, 2, 3]) pos.push(...q[i]); };
  for (const c of text) {
    const thin = c === 'I' || c === '1';
    if (GLYPH[c]) for (const line of GLYPH[c].split(',')) {
      const p = line.split(' ').map((q): P2 => [x + (+q[0] - (thin ? 1.4 : 0)) * k * slim, +q[1] * k]);
      for (let i = 1; i < p.length; i++) {
        const [a, b] = p[i - 1], [e, d] = p[i], l = Math.hypot(e - a, d - b), n = (e - a) / l * thick / 2, m = (d - b) / l * thick / 2, o = .55;
        const q = [[a - n * o - m, b - m * o + n], [a - n * o + m, b - m * o - n], [e + n * o + m, d + m * o - n], [e + n * o - m, d + m * o + n]].map(([u, v]) => at(u, v, wide || sum));
        four(q[0], q[1], q[2], q[3]);
        if (deep) q.forEach((r, j) => { const s = q[(j + 1) % 4], back = (w: P3): P3 => [w[0] + deep[0], w[1] + deep[1], w[2] + deep[2]]; four(r, back(r), back(s), s); });
      }
    }
    x += step(c) * k * slim + gap;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return dye(g, colour);
}
/** A flag in the wind, flying towards +x from its pole. */
function flag(x: number, y: number, z: number, w: number, h: number): Parts {
  const out: Parts = [], at = (u: number, v: number, o = 0): P3 => [x + u * w * .96, y + v * h - u * u * h * .13, z + .13 * w * Math.sin(u * 5.6 + v * .6) * u ** .6 + o];
  for (let i = 0; i < 7; i++) for (const [v, c] of [[i * 2, 0xb3202c], [i * 2 + 1, 0xf0ede4]]) if (v < 13) out.push(skin([0, .2, .4, .6, .8, 1].map((u) => [at(u, v / 13), at(u, (v + 1) / 13)]), c));
  for (const o of [-.02, .02]) out.push(skin([0, .14, .28, .42].map((u) => [at(u, 6 / 13, o), at(u, 1, o)]), 0x23305e));
  return out;
}

/** Parts that stand on ground of their own height. Each knows its spot, and fit() sets it down there. */
interface Seat { from: number; to: number; x: number; z: number; up: number; wet?: boolean }
interface Piece { x: number; z: number; parts: Parts; /** It swims. All others stand on a dock. */ wet?: boolean }
function seated(list: Piece[], make: (p: Parts) => THREE.Mesh): THREE.Mesh {
  const seats: Seat[] = []; let n = 0;
  for (const s of list) { const from = n; for (const g of s.parts) n += g.attributes.position.count; if (n > from) seats.push({ from, to: n, x: s.x, z: s.z, up: 0, wet: s.wet }); }
  const m = make(list.flatMap((s) => s.parts)); m.userData.seats = seats;
  return m;
}
function shift(m: THREE.Mesh, s: Seat, up: number) {
  if (Math.abs(up - s.up) < .01) return;
  const p = m.geometry.attributes.position;
  for (let i = s.from; i < s.to; i++) p.setY(i, p.getY(i) + up - s.up);
  s.up = up; p.needsUpdate = true;
}
type Land = (x: number, z: number) => number | null;
/** The map knows water only in squares of three metres. So a dock is the highest point around a spot, and the lake the lowest. */
function level(o: THREE.Object3D, land: Land, x: number, z: number, wet?: boolean): number {
  const all = [[0, 0], [1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].map(([a, b]) => land(o.position.x + x + a, o.position.z + z + b) ?? o.position.y);
  return (wet ? Math.min(...all) : Math.max(...all)) - o.position.y;
}
const settle = (o: THREE.Object3D, land: Land) => o.traverse((m) => {
  for (const s of (m.userData.seats ?? []) as Seat[]) shift(m as THREE.Mesh, s, level(o, land, s.x, s.z, s.wet));
  if (m.userData.seats) (m as THREE.Mesh).geometry.boundingSphere = (m as THREE.Mesh).geometry.boundingBox = null;
});

// ---------------------------------------------------------------- The museum. The front looks west, so x runs north and z runs east.

const LONG = 61.2, WIDE = 45.2, GATE = .5;
const shell: P2[] = [[-LONG / 2 + .85, -WIDE / 2 + .85], [GATE - 4.6, -WIDE / 2 + .85], [GATE - 4.6, -19.4], [GATE + 4.6, -19.4], [GATE + 4.6, -WIDE / 2 + .85], [LONG / 2 - .85, -WIDE / 2 + .85], [LONG / 2 - .85, WIDE / 2 - .85], [-LONG / 2 + .85, WIDE / 2 - .85]];
const solid: P2[] = [[-LONG / 2, -WIDE / 2], [GATE - 4.6, -WIDE / 2 - 1], [GATE - 4.6, -19.4], [GATE + 4.6, -19.4], [GATE + 4.6, -WIDE / 2 - 1], [LONG / 2, -WIDE / 2], [LONG / 2, WIDE / 2], [-LONG / 2, WIDE / 2]];
const masts: P2[] = [[-20, -26.6], [-12, -26.6], [-20, -34], [-12, -34], [12.5, -26.6], [12.5, -34], [20, -26.6], [20, -34], [28, -26.6], [28, -34]];
const lampsAt = [-31, -16, -1, 14, 29];
const STAR = new THREE.ShapeGeometry(new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin(i * pi / 5) * (i % 2 ? .055 : .13), Math.cos(i * pi / 5) * (i % 2 ? .055 : .13)))));
const stars = (n: number, w: number, x: number, y: number, z: number, turn = 0, c = gold, size = 1) => row(n, w).map((u) => dye(STAR, c).scale(size, size, 1).rotateY(pi).translate(u, 0, 0).rotateY(turn).translate(x, y, z));

/** Bays with tall piers, a window on each floor and a panel between them. The wall looks towards -z, its face is at z = 0.
 *  At night the lamps stand behind the piers: what they reach is in `wash`, the fronts of the piers stay dark. */
function bays(stone: Parts, wash: Parts, glass: Parts, x0: number, x1: number, n: number, fine: boolean) {
  const step = (x1 - x0) / n, open = step - .98, side = (x: number, s: number) => wash.push(dye(new THREE.PlaneGeometry(.88, 5.6).rotateY(s * pi / 2).translate(x, 3.7, .45), white));
  for (let i = 0; i < n; i++) {
    const x = x0 + step * (i + .5);
    if (i) stone.push(sheet(.98, 5.6, x - step / 2, 3.7, 0, white), block(1.06, .3, .96, x - step / 2, 6.28, .43, white));
    side(x - open / 2, 1); side(x + open / 2, -1);
    glass.push(sheet(open, 4.75, x, 3.9, .77, 0x6f8f8c));
    wash.push(block(open, .86, .34, x, 3.86, .69, white), sheet(open - .3, .46, x, 3.86, .47, 0xf3f0e7), block(open, .34, .4, x, 1.57, .68, white), block(open, .3, .3, x, 6.38, .72, white), dye(new THREE.PlaneGeometry(open, .95).rotateX(pi / 2).translate(x, 6.24, .5), white));
    for (const u of [-open / 2 + .06, 0, open / 2 - .06]) wash.push(fine && !u ? block(.26, 4.8, .12, x, 3.9, .74, white) : sheet(u ? .13 : .26, 4.8, x + u, 3.9, .68, white));
    if (fine) for (const y of [2.35, 2.95, 4.98, 5.6]) wash.push(sheet(open, .06, x, y, .72, white));
  }
}
/** What runs around the whole house: the lines above the piers and the blue band with its rosettes. */
function belt(stone: Parts, w: number, up: number, marks: number[], d = 1.4) {
  const y = 6.5 + up;
  stone.push(block(w, 1.55 + up, d, 0, y + .72 + up / 2 - up, d / 2, white));
  for (const v of [6.62, 6.86]) stone.push(block(w + .14, .09, d, 0, v, d / 2 - .07, 0xf3f0e7));
  stone.push(block(w + .24, .74, d, 0, y + 1.79, d / 2 - .12, navy), block(w + .34, .27 + up * .5, d, 0, y + 2.29 + up * .25, d / 2 - .1, white));
  // The dark lines lie almost flush, so that the plates stand clear before them.
  for (const v of [1.6, 1.78, 1.96]) stone.push(block(w + .27, .06, d, 0, y + v, d / 2 - .135, 0x182f50));
  for (const x of marks) stone.push(block(.46, .5, .14, x, y + 1.78, -.17, 0xf3f0e7), dye(new THREE.CircleGeometry(.17, 8).rotateY(pi).translate(x, y + 1.78, -.247), navy));
}
const footing = (stone: Parts, w: number, h = 1.1, d = 1.2) => stone.push(block(w + .3, h + 1, d, 0, h / 2 - .5, d / 2 - .15, navy), block(w + .16, .24, d, 0, h + .1, d / 2 - .08, 0xf3f0e7));
/** The round ornament beside the door, two metres wide: an anchor between two birds, in a ring with gold bindings. It looks towards -z. */
function medallion(): Parts {
  const cut = (p: P2[], z: number, c: number) => plate(new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y))), .07, z, c), mirror = (p: P2[]) => p.map(([x, y]): P2 => [-x, y]);
  const anchor: P2[] = [[.055, .46], [.055, .3], [.17, .3], [.17, .19], [.055, .19], [.055, -.47], [.17, -.45], [.31, -.37], [.24, -.3], [.51, -.17], [.53, -.46], [.43, -.43], [.28, -.58], [.11, -.66], [.07, -.71]];
  const bird: P2[] = [[.2, .32], [.21, .39], [.27, .46], [.35, .46], [.4, .41], [.48, .35], [.57, .23], [.63, .08], [.68, -.1], [.6, -.11], [.51, -.02], [.49, -.08], [.36, -.08], [.4, .0], [.32, .06], [.26, .15], [.255, .25], [.29, .32], [.25, .33]], wing: P2[] = [[.35, .3], [.42, .33], [.5, .27], [.58, .13], [.645, -.05], [.52, .03], [.41, .11], [.355, .2]];
  const disc = (r: number, z: number, c: number) => beam([0, 0, .06], [0, 0, z], r, c, r, 28), rope: P2[] = [[-.6, -.45], [-.36, -.67], [0, -.77], [.36, -.67], [.6, -.45]], out: Parts = [
    disc(1.06, -.05, 0xf3f0e7), disc(1, -.12, navy), disc(.81, -.14, 0xf7f5ee), cut([...anchor, ...mirror(anchor).reverse()], -.24, navy), cut(bird, -.21, gold), cut(mirror(bird).reverse(), -.21, gold),
    dye(new THREE.TorusGeometry(.09, .035, 5, 12).translate(0, .54, -.2), navy), ...stars(2, .46, 0, .57, -.15, 0, navy, .75)];
  out.push(cut(wing, -.25, 0xe0b548), cut(mirror(wing).reverse(), -.25, 0xe0b548));
  for (let i = 1; i < 5; i++) out.push(beam([...rope[i - 1], -.16], [...rope[i], -.16], .04, gold));
  for (let i = 0; i < 4; i++) for (const s of sides) out.push(block(.09, .34, .05, 0, 0, 0, gold).rotateZ(s * .5).translate(0, .905, -.13).rotateZ(i * pi / 2));
  return out;
}

function museum() {
  const stone: Parts = [], wash: Parts = [], glass: Parts = [], paint: Parts = [], lit: Parts = [];
  // The four walls, each made as if it looked west and then turned into its place.
  for (const [turn, w, n, x, z, fine] of [[0, LONG, 0, 0, -WIDE / 2, true], [pi, LONG, 20, 0, WIDE / 2, false], [pi / 2, WIDE, 13, -LONG / 2, 0, true], [-pi / 2, WIDE, 0, LONG / 2, 0, true]] as [number, number, number, number, number, boolean][]) {
    const s: Parts = [], g: Parts = [], l: Parts = [], a = w / 2 - 1.5, west = !turn, runs: [number, number, number][] = n ? [[-a, a, n]] : west ? [[-a, GATE - 7.25, 8], [GATE + 7.25, a, 8]] : [[-a, -3, 7], [3.4, a, 7]];
    for (const [p, q, k] of runs) bays(s, l, g, p, q, k, fine);
    for (const u of sides) s.push(block(1.5, 5.6, 1.2, u * (a + .75), 3.7, .6, white));
    // The first plate on either side of the gate stands clear of its corner.
    const marks = runs.flatMap(([p, q, k], j) => Array.from({ length: k + 1 }, (_, i) => p + (q - p) * i / k + (west && i === (j ? 0 : k) ? (j ? .8 : -.8) : 0)));
    belt(s, w, 0, marks);
    // The base stops at the doors.
    for (const [p, q] of west ? [[-w / 2, GATE - 4.5], [GATE + 4.5, w / 2]] : [[-w / 2, w / 2]]) { const f: Parts = []; footing(f, q - p - .02); s.push(...put(f, 0, (p + q) / 2)); }
    stone.push(...put(s, turn, x, 0, z)); glass.push(...put(g, turn, x, 0, z)); wash.push(...put(l, turn, x, 0, z));
  }
  stone.push(prism(shell, -1, 6.6, white), block(LONG - 2, .3, WIDE - 2, 0, 8.45, 0, 0x8a8a84));

  // The gate: two pylons with an anchor each, two fluted piers, and a deep porch.
  const g: Parts = [], glow: Parts = [], bands: Parts = [], bright: Parts = [], front = -1.05, badge = medallion();
  for (const s of sides) {
    g.push(block(2.65, 6.6, 3.4, s * 5.92, 3.3, front + 1.7, white), block(1, 6.6, 1.35, s * 1.62, 3.3, front + .72, white), block(1.1, .5, 1.42, s * 1.62, 6.2, front + .7, 0xf3f0e7));
    for (const u of row(5, .95)) g.push(block(.09, 5.2, .1, s * 4.56, 3.6, front + .75 + u, 0xf3f0e7), block(.1, 5.2, .09, s * 1.62 + u * .86, 3.55, front + 1.42, 0xf3f0e7), ...sides.map((t) => block(.09, 5.1, .1, s * 1.62 + t * .52, 3.5, front + .7 + u, 0xf3f0e7)));
    g.push(block(2.8, 1.95, 3.5, s * 5.92, .12, front + 1.62, navy), block(1.1, 1.95, 1.45, s * 1.62, .12, front + .7, navy), block(2.74, .24, 3.5, s * 5.92, 1.2, front + 1.65, 0xf3f0e7));
    bright.push(...badge.map((b) => b.clone().translate(s * 5.92, 4.95, front)));
    // Low walls reach out and carry a lamp each, with stars along the side.
    const X = s * 4.85, lamp = front - 3.9;
    g.push(block(1.9, 1.9, 4.9, X, -.05, front - 2.45, navy), block(1.74, .9, 4.7, X, 1.3, front - 2.4, white), block(1.84, .14, 4.8, X, 1.8, front - 2.42, 0xf3f0e7), block(1.4, .16, 1.9, X, 1.94, lamp + .3, white));
    for (const t of sides) g.push(...stars(8, 3.9, X + t * .885, 1.33, front - 2.6, -t * pi / 2));
    g.push(...stars(3, 1.1, X, 1.33, front - 4.76));
    glow.push(post(.36, .36, 1.35, X, 2.24, lamp, 0xb9cfcb, 14));
    g.push(post(.42, .42, .26, X, 2, lamp, white, 14), post(.42, .42, .3, X, 3.56, lamp, white, 14), post(.34, .34, .12, X, 3.86, lamp, white, 14));
    for (let i = 1; i < 5; i++) bands.push(post(.385, .385, .035, X, 2.22 + i * .27, lamp, iron, 14));
    for (const [d, h] of [[.55, 1.85], [.8, 1.6], [1.05, 1.25], [1.3, .8]]) g.push(block(.34, h, .24, X, 2 + h / 2, lamp + d, white));
  }
  const over: Parts = []; belt(over, 14.6, .55, [-6.2, -3.1, 0, 3.1, 6.2], 3.4); g.push(...put(over, 0, 0, 0, front));
  // The porch lies in the shade, so its walls are a little darker than the piers before it.
  const shade = 0xb9b6ac;
  bright.push(block(9.1, 6.6, .06, 0, 3.3, 3.15, shade), block(9.1, .06, 4, 0, 6.52, 1.3, shade), ...sides.map((s) => block(.05, 6.6, 1.1, s * 4.58, 3.3, 2.6, shade)));
  bright.push(block(9.2, .12, 5.2, 0, .03, front + 2, 0x9b978c), block(1, 2.1, .1, 1.75, 5.1, 3.12, white), block(1, 2.1, .1, -1.75, 5.1, 3.12, white), block(2.7, 3, .1, 0, 1.6, 3.12, 0xf3f0e7));
  glass.push(...put([block(2.3, 2.6, .08, 0, 1.4, 3.04, 0x4c6668), block(.8, 1.9, .08, 1.75, 5.1, 3.05, 0x6f8f8c), block(.8, 1.9, .08, -1.75, 5.1, 3.05, 0x6f8f8c)], 0, GATE, 0, -WIDE / 2));
  g.push(...[-.76, 0, .76].map((u) => block(.07, 2.6, .07, u, 1.4, 2.98, iron)), block(2.4, .1, .08, 0, 2.2, 2.98, iron), ...[3.4, 4].flatMap((y) => stars(3, 3.5, 0, y, 3.06)));
  for (const u of [-3, 0, 3]) glow.push(block(.34, .3, .34, u, 6.45, 1.2, 0xfff0cf));
  for (const [to, list] of [[stone, g], [lit, glow], [paint, bands], [wash, bright]]) to.push(...put(list, 0, GATE, 0, -WIDE / 2));

  // The lake side: a narrow gate and the round room above it.
  const n: Parts = [];
  for (const s of sides) n.push(block(1.4, 9.4, 2, s * 2.1, 3.7, -.6, white), block(1.5, 1.95, 2.1, s * 2.1, .12, -.62, navy));
  n.push(block(3, 2.6, 1.6, 0, 7.6, -.5, white), block(2.9, .5, 1.7, 0, 5.4, -.4, white), block(5.8, .3, 2.1, 0, 8.5, -.62, navy), block(5.9, .3, 2.2, 0, 8.8, -.62, white));
  glass.push(...put([block(2.8, 3.4, .1, 0, 2.4, .6, 0x4c6668)], -pi / 2, LONG / 2, 0, .2));
  stone.push(...put(n, -pi / 2, LONG / 2, 0, .2));
  const room: P2[] = [[20, 5.8], [26.1, 5.8], [29.3, 2.5], [29.4, -5.2], [26.4, -8.2], [20, -8.2]], ledge = room.map(([x, z]): P2 => [20 + (x - 20) * 1.04, -1.2 + (z + 1.2) * 1.05]);
  stone.push(prism(room, 8.4, 11.6, white), prism(ledge, 11.5, 11.85, 0xf3f0e7), prism(room, 11.7, 11.95, 0x85857f), prism(ledge, 9.3, 9.5, 0xf3f0e7));
  for (let i = 1; i < 4; i++) {
    const [ax, az] = room[i], [bx, bz] = room[i + 1], l = Math.hypot(bx - ax, bz - az), k = Math.round(l / 1.15), turn = Math.atan2(-(bz - az), bx - ax);
    for (const u of row(k, l - 1.2)) lit.push(block(.62, .72, .08, u, 10.6, 0, 0x4c5a5c).rotateY(turn).translate((ax + bx) / 2, 0, (az + bz) / 2));
  }

  // The drill hall: gables with a blue fin each, a lit band of glass and the name of the house along both sides.
  const mid = -1.1, half = 15.9, x0 = -21.3, x1 = 20.4, cx = (x0 + x1) / 2, len = x1 - x0, ridge = 17.4;
  const gable = new THREE.Shape([[-half, 8.4], [half, 8.4], [half, 13], [half - 2.6, 13], [half - 2.6, 13.35], [1.9, ridge], [-1.9, ridge], [2.6 - half, 13.35], [2.6 - half, 13], [-half, 13]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const [x, t] of [[x0, 1], [x1, -1]]) {
    const e = [plate(gable, .7, 0, white)];
    for (const s of sides) {
      const line = (a: P2, b: P2) => e.push(beam([s * a[0], a[1], -.02], [s * b[0], b[1], -.02], .08, 0xf7f4ec));
      line([2.6, 16.2], [half - 4, 12.55]); line([half - 4, 12.55], [half - 4, 9.4]); line([2.6, 16.2], [2.6, 9.4]);
      e.push(beam([s * 1.9, ridge + .06, .3], [s * (half - 2.6), 13.41, .3], .24, 0xf3f0e7), block(2.8, .25, .95, s * (half - 1.4), 13.1, .3, 0xf3f0e7));
    }
    wash.push(...put(e, t * pi / 2, x, 0, mid));
    const fin = soft(3.1, 3.7, .75, x - t * .35, mid);
    wash.push(prism(fin, 8.4, 19.5, navy), prism(soft(2.6, 3.2, .6, x - t * .35, mid), 19.4, 19.8, 0x1b3355));
  }
  for (const s of sides) {
    const z = mid + s * half, side = (h: number, d: number, y: number, o: number, c: number, w = len - 2) => wash.push(block(w, h, d, cx, y, z - s * o, c));
    side(1.5, .5, 9.1, .25, white); side(1.25, .4, 11.85, .1, navy); side(.36, .7, 12.62, .15, 0xf3f0e7); side(.14, .5, 11.18, .05, 0xf3f0e7);
    lit.push(block(len - 2, 1.32, .2, cx, 10.5, z - s * .2, 0xc3cfc8));
    for (const x of row(31, len - 2.2)) wash.push(sheet(.12, 1.36, cx + x, 10.5, z + s * .02, white));
    for (const x of [x0 + .8, x1 - .8]) wash.push(block(1.6, 4.7, .9, x, 10.7, z - s * .3, white));
    const run = half - 1.2, rise = ridge - 12.7, a = Math.atan2(rise, run);
    stone.push(block(len - 1, .3, Math.hypot(run, rise), 0, 0, 0, 0x23282c).rotateX(s * a).translate(cx, (ridge + 12.7) / 2 - .1, mid + s * (run / 2 + .4)));
    // Machines and ducts on the lower roof.
    for (const x of [-17, -9.5, -2, 6.5, 13.5]) stone.push(block(4.6, 1, 1.5, x, 9.1, mid + s * (half + 2.6), 0xd6d5cd), block(1.5, 1.35, 1.3, x + 3, 9.2, mid + s * (half + 2.4), 0xaeb1ad));
  }
  stone.push(block(len - 3, .34, 3.9, cx, ridge + .04, mid, 0xb7b6ae), block(4, .7, 1.7, 9, ridge + .5, mid, 0xc9c8c0));
  // The name runs almost from end to end of its band, with wide gaps between the letters.
  lit.push(letters('MUSEUM OF HISTORY & INDUSTRY', .86, 0xf6f3ea, (u, v, w) => [cx + (w / 2 - u) * 1.3, 11.42 + v, mid - half - .13], { wide: 37.5 / 1.3 }));
  'MOHAI'.split('').forEach((c, i) => lit.push(letters(c, 1.2, 0xf6f3ea, (u, v, w) => [x0 - 1.93, 17.1 - i * 1.45 + v, mid + (u - w / 2) * 1.35], { thick: .27 })));
  paint.push(post(.05, .03, 6, x1 + .3, 19.7, mid + .6, 0xd8d8d2), post(.04, .03, 3.4, x0 - .3, 19.7, mid - .8, 0xd8d8d2));
  lit.push(ball(.16, x1 + .3, 25.75, mid + .6, 0xff4a35));

  // The door on the south side.
  for (let i = 0; i < 4; i++) stone.push(block(1.1 - i * .27, .27 * (i + 1), 1.9, -LONG / 2 - .35 - (1.1 - i * .27) / 2, .135 * (i + 1) - .1, -9.7, 0xa7a399));
  paint.push(block(.1, 2.3, 1.1, -LONG / 2 + .62, 2.5, -9.7, 0xe1ded5), ...sides.map((s) => beam([-LONG / 2 - 1.5, .95, -9.7 + s * .95], [-LONG / 2 - .3, 2.05, -9.7 + s * .95], .035, iron)));
  paint.push(letters('BLDG', .3, iron, (u, v, w) => [-LONG / 2 + .9 + (w / 2 - u), 5.9 + v, -WIDE / 2 - .03]), letters('10', .3, iron, (u, v, w) => [-LONG / 2 + .9 + (w / 2 - u), 5.45 + v, -WIDE / 2 - .03]));

  // The square in front: white sails between masts, banners, the flag, the bell, the millstone and the yellow word.
  for (const [i, [x, z]] of masts.entries()) {
    const h = i % 3 === 1 ? 7.6 : 10.4;
    wash.push(post(.13, .085, h + .5, x, -.5, z, 0xf0eee7, 7));
    if (h > 9) wash.push(block(.06, .06, 1.25, x, h - .15, z - .62, 0xf0eee7), skin([0, .5, 1].map((v) => [0, .5, 1].map((u): P3 => [x + .07 * Math.sin(v * 5 + u * 3), h - .2 - v * 2.6, z - .15 - u * 1.05])), i % 2 ? 0x1f2022 : 0xe4c51d), skin([[0, 1].map((u): P3 => [x + .06, h - 2.8, z - .15 - u * 1.05]), [0, 1].map((u): P3 => [x + .02, h - 3.9, z - .15 - u * 1.05])], i % 2 ? 0xe4c51d : 0x1f2022));
  }
  for (const [x, w] of [[-16, 8], [16.2, 7.5], [24, 8]]) wash.push(skin(row(8, 2).map((v) => row(8, 2).map((u): P3 => [x + u * w * .46 * (1 - .17 * (1 - v * v)), 4.7 + u * v * 1.15 - .25 * (1 - u * u) * (1 - v * v), -30.3 + v * 3.4 * (1 - .17 * (1 - u * u))])), 0xf4f1e9),
    ...sides.flatMap((s) => sides.map((t) => beam([x + s * w * .46, 4.7 + s * t * 1.15, -30.3 + t * 3.4], [x + s * w / 2, 4.9 + s * t * 1.5, -30.3 + t * 3.7], .02, 0x9a9d9b, .02, 3))));
  wash.push(post(.1, .045, 15, 10.2, 0, -30.4, 0xe8e6df), ball(.13, 10.2, 15.1, -30.4, gold, 6), ...flag(0, 12.9, 0, 3.1, 1.75).map((f) => f.rotateY(-.7).translate(10.25, 0, -30.4)));
  paint.push(dye(new THREE.LatheGeometry([[.72, 0], [.7, .1], [.56, .32], [.47, .75], [.4, .98], [.2, 1.1], [.12, 1.16], [.12, 1.3], [0, 1.32]].map(([r, y]) => new THREE.Vector2(r, y)), 18).translate(-9.6, .12, -33.1), 0x4c5247), post(.95, .95, .14, -9.6, 0, -33.1, 0x8f8b80, 16));
  stone.push(beam([10.7, .72, -34.1], [10.7, .72, -32.9], .72, 0x8b8a80, .72, 20), block(1.9, .2, 1.8, 10.7, 0, -33.5, 0x98948a));
  // The yellow word stands before its low wall and rises above it.
  stone.push(block(7.6, .95, .5, -26.4, .28, -25.4, 0x9c988d));
  wash.push(letters('INNOVATION', 1.3, 0xf2d21a, (u, v, w) => [-26.4 + w / 2 - u, .17 + v, -25.78], { thick: .2, slim: .68, wide: 7, deep: [0, 0, .12] }));

  // The wharf along the lake: a rail with wires, the big pipe at its foot, lamps, boards and a street clock.
  const edge = LONG / 2 + 10.1, gaps = [-34.4, -20.8, 3.7, 25.5];
  paint.push(beam([edge + .1, .22, -38], [edge + .1, .22, 33.5], .21, 0x6c7476, .21, 8), beam([edge, 1.08, -38], [edge, 1.08, 33.5], .075, 0x6b5a45, .075, 6));
  for (const y of [.5, .8]) paint.push(beam([edge, y, -38], [edge, y, 33.5], .014, 0x8a9294, .014, 3));
  for (const z of row(37, 71.4)) paint.push(block(.09, 1.4, .09, edge, .4, z - 2.25, 0x59625f));
  for (const z of gaps) for (const s of sides) paint.push(post(.16, .16, 2, edge - .1, -.4, z + s * 1.15, 0x202427, 8), post(.17, .02, .24, edge - .1, 1.6, z + s * 1.15, 0xe4e2da, 8));
  for (const z of lampsAt) { paint.push(post(.09, .06, 3.5, edge - .7, -.2, z, 0xe7e5dd, 7), post(.24, .24, .07, edge - .7, 3.52, z, 0x8e9694, 10)); lit.push(ball(.25, edge - .7, 3.45, z, 0xf7ead0, 10)); }
  for (const [z, c] of [[-24, 0x3d7f8c], [.6, 0xe6e2d5], [18, 0x9db0b4]]) for (const s of sides) paint.push(block(.05, 1.35, .95, s * .28, .68, 0, 0x7f8482).rotateZ(s * .2).translate(edge - 1.6, 0, z), block(.02, .78, .74, s * .34, .74, 0, c).rotateZ(s * .2).translate(edge - 1.6, 0, z));
  paint.push(post(.24, .11, 1.1, 34, -.1, -27, 0x1c2a26, 10), post(.09, .07, 2.7, 34, 1, -27, 0x1c2a26), block(1.02, 1.12, 1.02, 34, 4.2, -27, 0x1c2a26), prism(rect(1.2, 1.2, 34, -27), 4.76, 5.1, 0x1c2a26, rect(.2, .2, 34, -27)));
  for (const t of [0, 1, 2, 3]) {
    const a = t * pi / 2, face = [beam([0, 4.2, -.53], [0, 4.2, -.5], .44, 0xf3ecd7, .44, 18)];
    lit.push(...put(face, a, 34, 0, -27));
    paint.push(...put([beam([0, 4.2, -.55], [.02, 4.47, -.55], .025, iron), beam([0, 4.2, -.55], [-.3, 4.33, -.55], .02, iron)], a, 34, 0, -27));
  }
  // Gulls on the posts.
  for (const [z, a] of [[-33.25, .6], [-19.65, 2], [4.85, 4.1], [24.35, 5.2]]) paint.push(...gull().map((p) => p.rotateY(a).translate(edge - .1, 1.84, z)));
  const shining = lights(lit, 0xffdda0), named = (m: THREE.Mesh, name: string) => { m.name = name; return m; }; shining.receiveShadow = true;
  return group(named(made([...stone, ...paint], 'stone'), 'stone'), named(made(wash, 'stone'), 'wash'), named(made(glass, 'glass'), 'glass'), shining);
}
/** The lamps behind the piers and at the foot of the gables. The fronts of the piers get little of them, the panes a little more. */
function evening(o: THREE.Object3D, _: number, night: number) {
  for (const [name, power, reach, colour] of [['stone', .09, 14, 0xffe0b0], ['wash', .74, 8, 0xffcf86], ['glass', 1.7, 9, 0xffb366]] as const) flood(o.getObjectByName(name)!, night, colour, power, reach);
  shine(o, night, .95);
}
const gull = (): Parts => [dye(new THREE.SphereGeometry(1, 6, 4).scale(.11, .1, .21).rotateX(-.2).translate(0, .2, 0), 0xf1efe9), ball(.065, 0, .34, -.16, 0xf1efe9, 6), dye(new THREE.SphereGeometry(1, 6, 4).scale(.115, .05, .19).translate(0, .25, .05), 0x8f979c), beam([0, .33, -.2], [0, .31, -.3], .02, 0xe3a72c, .004, 4), beam([.03, 0, 0], [.03, .14, 0], .01, 0xd98f45, .01, 3), beam([-.03, 0, 0], [-.03, .14, 0], .01, 0xd98f45, .01, 3)];

// ---------------------------------------------------------------- The ships. Each is drawn with its bow towards -z and the water at y = 0.

interface Lines { L: number; B: number; /** Height of the side along the ship, 0 is the bow and 1 the stern. */ sheer(t: number): number; rake: number; tail: number }
const SMALL_BOAT = [0, .03, .1, .22, .4, .6, .8, .92, .97, 1];
const LONG_SHIP = [0, .008, .025, .05, .085, .13, .18, .24, .31, .39, .47, .55, .63, .71, .79, .86, .91, .945, .965, .98, .991, 1];
const cap = (t: number, from: number) => (t > from ? Math.sqrt(Math.max(0, 1 - ((t - from) / (1 - from)) ** 2)) : 1);
function vessel({ L, B, sheer, rake, tail }: Lines, STATIONS = LONG_SHIP) {
  const plan = (t: number) => B / 2 * (t < .46 ? (1 - (1 - t / .46) ** 2.1) ** .78 : 1) * (t > .6 ? 1 - (1 - tail) * ((t - .6) / .4) ** 2 : 1) * cap(t, .93);
  const water = (t: number) => B / 2 * .96 * (t < .5 ? 1 - (1 - t / .5) ** 1.65 : 1) * (t > .6 ? 1 - .72 * ((t - .6) / .4) ** 1.7 : 1) * cap(t, .96);
  const z = (t: number) => (t - .5) * L;
  /** A point of the side: along the ship, up from the water (1 is the edge), which side, and how far outside of it. */
  const at = (t: number, f: number, s: number, out = 0): P3 => {
    const k = Math.min(1, Math.max(0, f)) ** .7, low = Math.min(1, 1 - f);
    return [s * (water(t) * (1 - k) + plan(t) * k + out), f * sheer(t), z(t) + rake * low * Math.max(0, 1 - t * 5) - rake * .9 * low * Math.max(0, t * 5 - 4) + out * Math.max(0, t * 12 - 11)];
  };
  const hull = (bands: [number, number][]) => bands.slice(1).flatMap(([to, c], i) => sides.map((s) => skin([bands[i][0], to].map((f) => STATIONS.map((t) => at(t, f, s))), c)));
  const deck = (y: (t: number) => number, c: number) => skin(STATIONS.map((t) => { const f = y(t) / sheer(t); return [at(t, f, -1), at(t, f, 1)]; }), c);
  /** A rail of timber along the side. */
  const strake = (f: number, h: number, out: number, c: number) => sides.map((s) => skin([[f - h, 0], [f - h, out], [f + h, out], [f + h, 0]].map(([g, o]) => STATIONS.map((t) => at(t, g, s, o))), c));
  /** The outline of a house that follows the side, from one place to another. */
  const ring = (t0: number, t1: number, inset: number): P2[] => { const ts = [t0, ...STATIONS.filter((t) => t > t0 + .01 && t < t1 - .01), t1]; return [...ts.map((t): P2 => [Math.max(.05, plan(t) - inset), z(t)]), ...ts.reverse().map((t): P2 => [-Math.max(.05, plan(t) - inset), z(t)])]; };
  /** A pane on the side of such a house. */
  const pane = (t: number, w: number, y: number, h: number, inset: number, c: number) => sides.map((s) => { const e = w / L / 2; return skin([[y, t - e], [y, t + e], [y + h, t - e], [y + h, t + e]].reduce<P3[][]>((r, [v, u], i) => { (r[i >> 1] ??= []).push([s * (plan(u) - inset + .035), v, z(u)]); return r; }, []), c); });
  /** A pane or a round light in the hull itself. */
  const light = (t: number, w: number, y: number, h: number, c: number) => sides.map((s) => { const e = w / L / 2; return skin([[t - e, t + e].map((u) => at(u, y / sheer(u), s, .04)), [t - e, t + e].map((u) => at(u, (y + h) / sheer(u), s, .04))], c); });
  /** A round light in the hull, as wide as 2 r. */
  const port = (t: number, f: number, r: number, c: number) => sides.map((s) => { const p = (i: number) => at(t + Math.cos((i + .5) * pi / 4) * r / L, f + Math.sin((i + .5) * pi / 4) * r / sheer(t), s, .04); return skin([[0, 1, 2, 3].map(p), [7, 6, 5, 4].map(p)], c); });
  /** A name on both sides. */
  const name = (text: string, h: number, t: number, y: number, c: number) => sides.map((s) => letters(text, h, c, (u, v, w) => { const q = t + s * (w / 2 - u) / L, f = (y + v + (sheer(q) - sheer(t)) * (y / sheer(t))) / sheer(q); return at(q, f, s, .05); }));
  return { plan, z, at, hull, deck, strake, ring, pane, light, port, name, sheer };
}
/** Posts with a top rail and a wire, along a line of points. */
function rail(line: P3[], h: number, c: number, top = c): Parts {
  const out: Parts = [];
  line.forEach((p, i) => {
    out.push(beam(p, [p[0], p[1] + h, p[2]], .028, c, .028, 3));
    if (i) for (const [y, r] of [[h, .04], [h * .52, .016]]) out.push(beam([line[i - 1][0], line[i - 1][1] + y, line[i - 1][2]], [p[0], p[1] + y, p[2]], r, r > .03 ? top : c, r, 3));
  });
  return out;
}
/** Points along the edge of a deck, about two metres apart. */
const along = (v: ReturnType<typeof vessel>, t0: number, t1: number, inset: number, y: number | ((t: number) => number), n: number): P3[] => {
  const up = (t: number) => (typeof y === 'number' ? y : y(t));
  const side = Array.from({ length: n }, (_, i) => t0 + (t1 - t0) * i / (n - 1));
  return [...side.map((t): P3 => [v.plan(t) - inset, up(t), v.z(t)]), ...side.reverse().map((t): P3 => [-(v.plan(t) - inset), up(t), v.z(t)])];
};
const FLAGS = [0xd8322a, 0xf2ede0, 0x2456a6, 0xf0c02c, 0x2c7d4d, 0xf2ede0, 0xe8792b];
/** Signal flags on a line that sags a little. */
function bunting(a: P3, b: P3, n: number, size: number): Parts {
  const at = (k: number): P3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - 1.3 * k * (1 - k), a[2] + (b[2] - a[2]) * k], out: Parts = [];
  for (let i = 0; i < 6; i++) out.push(beam(at(i / 6), at((i + 1) / 6), .012, 0x4b4a45, .012, 3));
  for (let i = 0; i < n; i++) {
    const p = at((i + .6) / n), q = at((i + 1.15) / n), l = i % 3 === 2, w = .16 * Math.sin(i * 2.1), low = (r: P3, d: number): P3 => [r[0] + w * d, r[1] - size * d, r[2]];
    const m: P3 = [(p[0] + q[0]) / 2 + w, (p[1] + q[1]) / 2 - size, (p[2] + q[2]) / 2];
    out.push(skin([[p, q], l ? [m, m] : [low(p, .5), low(q, .5)]], FLAGS[i % 7]));
    if (!l) out.push(skin([[low(p, .5), low(q, .5)], [low(p, 1), low(q, 1)]], FLAGS[(i * 3 + 1) % 7]));
  }
  return out;
}
/** A round-fronted wheelhouse with a band of windows, and its roof. */
function wheelhouse(paint: Parts, lit: Parts, w: number, d: number, y: number, h: number, z: number, wood: number, roof: number) {
  const o: P2[] = [[w / 2, d / 2], [w / 2, -d * .12], [w * .37, -d * .36], [w * .14, -d / 2], [-w * .14, -d / 2], [-w * .37, -d * .36], [-w / 2, -d * .12], [-w / 2, d / 2]].map(([a, b]) => [a, b + z]), big = o.map(([a, b]): P2 => [a * 1.13, z + (b - z) * 1.13]);
  paint.push(prism(o, y, y + h * .5, 0xeeebe2), prism(o, y + h * .86, y + h, 0xeeebe2), prism(big, y + h, y + h + .14, roof));
  o.forEach(([ax, az], i) => {
    const [bx, bz] = o[(i + 1) % o.length], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / .95)), turn = Math.atan2(-(bz - az), bx - ax);
    paint.push(block(.13, h * .4, .13, ax, y + h * .68, az, wood));
    lit.push(block(l, h * .37, .05, 0, y + h * .68, 0, 0x36454b).rotateY(turn).translate((ax + bx) / 2, 0, (az + bz) / 2));
    for (let k = 1; k < n; k++) paint.push(block(.09, h * .38, .1, ax + (bx - ax) * k / n, y + h * .68, az + (bz - az) * k / n, wood));
  });
  paint.push(prism(o.map(([a, b]): P2 => [a * 1.02, z + (b - z) * 1.02]), y + h * .47, y + h * .5, wood));
}
const ringBuoy = (x: number, y: number, z: number) => dye(new THREE.TorusGeometry(.36, .09, 4, 11).rotateY(pi / 2).translate(x, y, z), 0xe0522a);

/** The white steamer Virginia V, dressed with flags. */
function virginia(paint: Parts, lit: Parts) {
  const v = vessel({ L: 37.4, B: 7.3, sheer: (t) => 3.75 + 1.8 * Math.max(0, 1 - t / .33) ** 1.6 + .35 * Math.max(0, t - .6), rake: .5, tail: .72 }), { z } = v, deck = 6.2;
  paint.push(...v.hull([[-.3, 0], [.045, 0x8c2f28], [1, 0xf1efe8]]), ...v.strake(.17, .03, .13, 0x1d2022), ...v.strake(.8, .028, .1, 0x1d2022), ...v.strake(.985, .012, .07, 0x7a4b28), v.deck((t) => Math.min(3.9, v.sheer(t) - .55), 0xa98b62));
  paint.push(prism(v.ring(.29, .965, .13), 3.6, deck, 0xf1efe8), prism(v.ring(.245, .975, -.12), deck - .06, deck + .1, 0xd9d3c4), prism(v.ring(.255, .965, .05), deck + .08, deck + .13, 0x9aa09b));
  for (let i = 0; i < 14; i++) lit.push(...v.pane(.375 + i * .0275, .74, 4.55, 1.1, .13, 0x2d3a3f));
  for (let i = 0; i < 4; i++) lit.push(...v.pane(.79 + i * .036, 1.18, 4.5, 1.15, .13, 0x58686a));
  for (let i = 0; i < 9; i++) lit.push(...v.light(.475 + i * .046, .62, 1.75, .95, 0x2d3a3f));
  for (const t of [.085, .16, .36]) paint.push(...sides.map((s) => { const [x, y, q] = v.at(t, 2.75 / v.sheer(t), s, 0); return beam([x - s * .05, y, q], [x + s * .06, y, q], .2, 0x6b4d2b, .17, 10); }));
  for (const s of sides) paint.push(skin([[.29, .335].map((t): P3 => [s * (v.plan(t) - .09), 3.95, z(t)]), [.29, .335].map((t): P3 => [s * (v.plan(t) - .09), 5.9, z(t)])], 0x33403f));
  paint.push(block(4.2, 1.9, .06, 0, 5, z(.289), 0x33403f), ...v.name('VIRGINIA V', .46, .255, 2.42, 0x23282a));
  paint.push(...rail(along(v, .26, .955, .02, deck + .12, 17), 1.05, 0xdedbd0, 0x7a4b28));
  // Up on the boat deck: wheelhouse, cabin, funnel, masts, a ladder to the foredeck.
  wheelhouse(paint, lit, 3.3, 3.5, deck + .1, 2.55, z(.345), 0x9a5a26, 0x5f6f68);
  paint.push(block(2.7, 2, 4.4, 0, deck + 1.1, z(.455), 0xf1efe8), block(3, .14, 4.8, 0, deck + 2.15, z(.455), 0x5f6f68), block(1.3, 1, 3, 0, deck + .6, z(.6), 0xf1efe8), block(1.5, .1, 3.2, 0, deck + 1.14, z(.6), 0x6b4d2b));
  for (const s of sides) lit.push(...[-1.2, 0, 1.2].map((u) => block(.05, .62, .7, s * 1.37, deck + 1.45, z(.455) + u, 0x2d3a3f)));
  for (const s of sides) { const b = z(.76) + s * .2; paint.push(dye(new THREE.SphereGeometry(1, 10, 6, 0, pi * 2, pi / 2, pi / 2).scale(.75, .7, 2.3).translate(s * 2.2, deck + 1.15, b), 0xf1efe8), dye(new THREE.SphereGeometry(1, 10, 4, 0, pi * 2, 0, pi / 2).scale(.76, .22, 2.32).translate(s * 2.2, deck + 1.15, b), 0x9c9a8f)); }
  paint.push(post(.56, .54, 5.2, 0, deck + .1, z(.5), 0x1c1d1e, 16), post(.6, .6, .16, 0, deck + 4.6, z(.5), 0x2b2c2d, 16), beam([.75, deck + 2, z(.5) + .1], [.75, deck + 4.4, z(.5) + .1], .07, 0xb08d3e), ringBuoy(3.05, deck + .8, z(.42)), ringBuoy(-3.05, deck + .8, z(.42)));
  paint.push(post(.15, .07, 10.4, 0, 3.8, z(.225), 0xa06a35), post(.13, .06, 6.6, 0, deck, z(.72), 0xa06a35), post(.05, .035, 1.9, 0, 5.3, z(.012), 0xa06a35, 5), post(.05, .035, 2.5, 0, deck + .1, z(.965), 0xa06a35, 5), ...flag(0, deck + 1.35, z(.965), 1.9, 1.05).map((f) => f.translate(0, 0, -z(.965)).rotateY(-pi / 2 + .5).translate(0, 0, z(.965))));
  // The stair to the upper deck, between two varnished boards.
  for (let i = 0; i < 7; i++) paint.push(block(.94, .05, .28, 1.55, 4.12 + i * .29, z(.212) + i * .24, 0x8f5a2f));
  for (const s of sides) paint.push(plank([1.55 + s * .5, 3.86, z(.212) - .24], [1.55 + s * .5, 6.24, z(.212) + 1.68], .06, .34, 0x7a4b28), beam([1.55 + s * .5, 4.95, z(.212) - .1], [1.55 + s * .5, 7.1, z(.212) + 1.68], .035, 0x7a4b28), beam([1.55 + s * .5, 3.9, z(.212) - .1], [1.55 + s * .5, 4.95, z(.212) - .1], .035, 0x7a4b28));
  paint.push(beam([0, deck + 2.7, z(.33)], [0, deck + 3.1, z(.33)], .05, iron), beam([0, deck + 3.2, z(.33) - .25], [0, deck + 3.2, z(.33) + .2], .26, 0xd8d6cd, .2, 10));
  const fore: P3 = [0, 14, z(.225)], main: P3 = [0, 12.7, z(.72)];
  paint.push(...bunting([0, 7.1, z(.012)], fore, 8, .72), ...bunting(fore, main, 11, .72), ...bunting(main, [0, deck + 2.5, z(.965)], 7, .72));
  lit.push(ball(.13, 0, 14.25, z(.225), 0xfff0cf, 6), ball(.1, 0, 12.95, z(.72), 0xfff0cf, 6));
}
/** The red lightship Swiftsure with a lantern on each mast. */
function lightship(paint: Parts, lit: Parts) {
  const v = vessel({ L: 39.6, B: 8.6, sheer: (t) => 3.7 + 2.3 * Math.max(0, 1 - t / .52) ** 1.8 + .8 * Math.max(0, t - .55) ** 1.3, rake: 1.5, tail: .8 }), { z } = v, buff = 0xc99a52, red = 0xb2242a;
  paint.push(...v.hull([[-.25, 0], [.05, 0x7b1f22], [.115, 0xece8dd], [.63, red], [1, red]]), ...v.strake(.63, .012, .05, 0x9c1f25), ...v.strake(.99, .02, .09, 0xe7e3d8), v.deck((t) => v.sheer(t) - .85, 0x9d8a69), ...v.name('SWIFTSURE', 1.75, .63, 1.25, 0xf3f0e7));
  for (const t of [.2, .27, .34, .41]) paint.push(...sides.map((s) => { const [x, y, q] = v.at(t, .74, s); return beam([x - s * .04, y, q], [x + s * .05, y, q], .2, 0x2b2422, .17, 9); }));
  for (const s of sides) { const [x, y, q] = v.at(.055, .5, s); paint.push(dye(new THREE.TorusGeometry(.42, .15, 6, 12).rotateY(pi / 2 - s * .5).translate(x + s * .05, y, q), red)); }
  paint.push(beam(v.at(0, .2, 1).map((q, i) => (i === 2 ? q + .4 : q)) as P3, v.at(0, .2, 1).map((q, i) => (i === 2 ? q - .55 : q)) as P3, .42, red, .3, 10));
  wheelhouse(paint, lit, 4.2, 3.4, 5.5, 2.3, z(.23), 0xe5e1d6, 0x8b8f8b);
  paint.push(block(4.4, 2.6, 3.4, 0, 4.4, z(.24), 0xeeebe2), block(4.8, 2.3, 11, 0, 4, z(.53), 0xeeebe2), block(5.2, .16, 11.4, 0, 5.2, z(.53), 0xa7a89f), block(3, 2, 3, 0, 4, z(.86), 0xeeebe2));
  for (const s of sides) lit.push(...row(6, 9).map((u) => block(.05, .55, .55, s * 2.43, 4.3, z(.53) + u, 0x2d3a3f)));
  paint.push(post(.78, .74, 5, 0, 5.2, z(.5), buff, 16), post(.8, .8, 1.7, 0, 10.2, z(.5), 0x1c1d1e, 16), beam([1.1, 5.3, z(.44)], [1.1, 6.4, z(.44)], .2, buff, .2, 8), beam([1.1, 6.5, z(.44) + .2], [1.1, 6.7, z(.44) - .5], .22, buff, .42, 10), beam([-1.1, 5.3, z(.44)], [-1.1, 6.4, z(.44)], .2, buff, .2, 8), beam([-1.1, 6.5, z(.44) + .2], [-1.1, 6.7, z(.44) - .5], .22, buff, .42, 10));
  for (const [t, h] of [[.34, 17.6], [.68, 16.4]]) {
    const m = z(t);
    paint.push(post(.34, .22, h - 3, 0, 3.4, m, buff, 10), post(.08, .03, 6, 0, h, m, 0x8c7a57, 5), post(.35, 1, .5, 0, h - 1.9, m, buff, 10), post(1, 1, .08, 0, h - 1.4, m, buff, 12), beam([-3.1, h - .6, m], [3.1, h - .6, m], .05, buff, .05, 5), post(.3, .62, .4, 0, h - 5, m, buff, 10), dye(new THREE.TorusGeometry(1, .03, 3, 12).rotateX(pi / 2).translate(0, h - .5, m), buff), dye(new THREE.TorusGeometry(1, .03, 3, 12).rotateX(pi / 2).translate(0, h - .95, m), buff));
    lit.push(post(.36, .36, 1, 0, h - 1.35, m, 0xf4e6c0, 10)); paint.push(post(.42, .05, .4, 0, h - .35, m, 0x3a3d3c, 10));
    for (const s of sides) for (const u of [-1.6, 0, 1.6]) paint.push(beam([s * 3.7, v.sheer(t), m + u], [s * .25, h - 2.2, m], .018, 0x4a4840, .018, 3));
  }
  for (const [a, b] of [[[0, 6.1, z(.01)], [0, 15.6, z(.34)]], [[0, 18.4, z(.34)], [0, 17.6, z(.68)]], [[0, 14.6, z(.68)], [0, 4.6, z(.98)]]] as [P3, P3][]) paint.push(beam(a, b, .022, 0x4a4840, .022, 3));
  paint.push(post(.09, .06, 3.2, 0, 5.6, z(.015), buff, 6), ...rail(along(v, .72, .97, .2, 3.6, 5), .95, 0xdedbd0));
}
/** The old tug Arthur Foss. */
function tug(paint: Parts, lit: Parts) {
  const v = vessel({ L: 34.4, B: 7.5, sheer: (t) => 2 + 2.7 * Math.max(0, 1 - t / .5) ** 1.8 + .5 * Math.max(0, t - .6), rake: .3, tail: .9 }), { z } = v, green = 0x1c3a30, cream = 0xefece2;
  paint.push(...v.hull([[-.3, 0], [.07, 0x7c2a22], [.72, green], [1, cream]]), ...v.strake(.72, .035, .14, 0x16231e), ...v.strake(.99, .025, .1, green), v.deck((t) => v.sheer(t) - .75, 0x8f7c5e), ...v.name('ARTHUR FOSS', .36, .135, 2.95, 0x1f2526));
  paint.push(prism(v.ring(.24, .74, 1.15), 1.2, 4.2, cream), prism(v.ring(.22, .78, .75), 4.15, 4.36, green), ...rail(along(v, .3, .76, .85, 4.36, 9), .95, 0x31413b));
  for (let i = 0; i < 9; i++) (i % 3 === 1 ? paint : lit).push(...v.pane(.31 + i * .048, i % 3 === 1 ? .78 : .5, i % 3 === 1 ? 1.75 : 2.75, i % 3 === 1 ? 1.95 : .55, 1.15, i % 3 === 1 ? 0x8c3326 : 0x2d3a3f));
  wheelhouse(paint, lit, 3.9, 3.8, 4.36, 2.5, z(.29), 0x7d3f22, green);
  paint.push(block(2.6, 1.9, 4, 0, 5.3, z(.42), cream), block(3, .13, 4.4, 0, 6.3, z(.42), green), post(.62, .6, 3.2, 0, 4.36, z(.53), cream, 14), post(.63, .63, .9, 0, 7.56, z(.53), green, 14), block(1.8, .8, 3.2, 0, 4.8, z(.64), 0x5c6f66));
  paint.push(post(.15, .07, 9.4, 0, 4, z(.2), 0x3b3a2c, 7), post(.07, .04, 4, 0, 6.3, z(.47), 0xd9d6cb, 5), ...sides.map((s) => beam([0, 11.6, z(.2)], [s * 1.9, 6.95, z(.33)], .02, 0x3e4a57, .02, 3)), beam([0, 9.6, z(.2) - .1], [0, 9.6, z(.2) - .7], .1, 0x35322b, .26, 9));
  lit.push(ball(.13, 0, 10.6, z(.2) - .2, 0xfff0cf, 6), ball(.12, 0, 11.7, z(.2) - .2, 0xfff0cf, 6));
  paint.push(post(.22, .22, 1.5, 0, 1.2, z(.82), green), beam([-.9, 2.3, z(.82)], [.9, 2.3, z(.82)], .16, green), dye(new THREE.TorusGeometry(.6, .16, 6, 14).rotateX(pi / 2).translate(0, 1.55, z(.89)), 0xc0b291), ringBuoy(1.98, 5.4, z(.33)));
  for (let i = 0; i < 6; i++) for (const s of sides) { const [x, y, q] = v.at(.2 + i * .12, .55, s, .1); paint.push(dye(new THREE.TorusGeometry(.36, .15, 4, 8).rotateY(pi / 2).translate(x, y, q), 0x24272a)); }
}
/** The fireboat Duwamish: a fat red funnel, and on each deckhouse a tower with a water cannon. Measured in a side view of the ship. */
function fireboat(paint: Parts, lit: Parts) {
  const step = (t: number) => 1 - THREE.MathUtils.smoothstep(t, .17, .26), v = vessel({ L: 36.8, B: 8.5, sheer: (t) => 2.3 + .25 * Math.max(0, 1 - t / .6) + .75 * step(t) + .95 * Math.max(0, 1 - t / .19), rake: .5, tail: .95 }), { z } = v;
  const red = 0xb51f28, pale = 0xf0eee6, black = 0x1d2123, tan = 0xb89468, dark = 0x1a2024;
  paint.push(...v.hull([[-.3, 0], [.55, 0x212628], [1, pale]]), ...v.strake(.55, .03, .12, 0x15181a), ...v.strake(.99, .015, .07, black), v.deck((t) => Math.min(2.62, v.sheer(t) - .1), 0xa5835e), ...v.name('DUWAMISH', .34, .075, 3.35, black), ...rail(along(v, .255, .965, .16, (t) => v.sheer(t) - .1, 11), 1, black), ...rail(along(v, .04, .15, .2, (t) => v.sheer(t) - .05, 3), .7, black));
  for (const t of [.12, .163, .195, .271, .333, .399, .464, .527, .594, .66, .727, .776, .858, .92]) paint.push(...v.port(t, .77, .2, dark));
  // DUWAMISH and SEATTLE follow the round stern.
  const wide = v.plan(.93);
  for (const [text, y] of [['DUWAMISH', 1.86], ['SEATTLE', 1.4]] as const) paint.push(letters(text, .34, black, (u, f, w) => { const x = u - w / 2, q = v.at(.93 + .07 * Math.sqrt(1 - (x / wide) ** 2), (y + f) / v.sheer(1), 1); return [x, y + f, q[2] + .06]; }));
  // The long white casing with the thick pipes on both sides.
  paint.push(prism(v.ring(.27, .73, 1.25), 2.1, 3.15, pale), prism(v.ring(.265, .735, 1.17), 3.13, 3.21, tan));
  for (const s of sides) {
    paint.push(beam([s * 2.5, 3.62, z(.305)], [s * 2.5, 3.62, z(.7)], .21, red, .21, 8));
    for (const t of [.33, .42, .56, .665]) paint.push(beam([s * 2.5, 3.62, z(t) - .1], [s * 2.5, 3.62, z(t) + .1], .31, 0x9c1a22, .31, 8), block(.14, .4, .3, s * 2.5, 3.36, z(t) + .5, red));
  }
  const oval = (r: number, y: number, h: number, c: number) => paint.push(post(r, r, h, 0, y, 0, c, 20).scale(.86, 1, 1).translate(0, 0, z(.446)));
  oval(1.26, 3.1, 2.15, red); oval(1.265, 5.25, .44, 0xf4f1ea); oval(1.26, 5.69, .32, red); oval(1.32, 6, .2, black);
  // Pilothouse with small windows, the deckhouse behind it, and the one aft with its round lights.
  const front: P2[] = [[1.45, 1.25], [1.45, -.7], [.85, -1.3], [-.85, -1.3], [-1.45, -.7], [-1.45, 1.25]].map(([a, b]): P2 => [a, b + z(.232)]), roof = (p: P2[], m: number): P2[] => p.map(([a, b]) => [a * 1.13, m + (b - m) * 1.13]);
  paint.push(prism(front, 2.5, 5.85, pale), prism(roof(front, z(.232)), 5.83, 5.97, tan), block(2.9, 2.9, 2.2, 0, 3.85, z(.335), pale), block(3.2, .12, 2.5, 0, 5.34, z(.335), tan));
  for (const u of [-.52, 0, .52]) lit.push(block(.42, .62, .06, u, 5.15, z(.232) - 1.3, 0x2d3a3f));
  for (const s of sides) lit.push(block(.06, .66, .6, s * 1.45, 5.15, z(.232) - .3, 0x2d3a3f)), paint.push(beam([s * 1.42, 5.1, z(.232) + .65], [s * 1.47, 5.1, z(.232) + .65], .2, dark, .2, 8), beam([s * 1.42, 4.6, z(.335)], [s * 1.47, 4.6, z(.335)], .2, dark, .2, 8), block(.05, 1.8, .7, s * 1.46, 3.7, z(.335) + .55, 0xdcd8cc));
  const aft = soft(3, 2.5, .5, 0, z(.768));
  paint.push(prism(aft, 2.1, 4.25, pale), prism(roof(aft, z(.768)), 4.24, 4.36, 0xe2dccb));
  for (const [x, y, u] of [[1.53, 3.55, .3], [-1.53, 3.55, .3], [1.53, 2.95, -.4], [-1.53, 2.95, -.4]]) paint.push(beam([x * .98, y, z(.768) + u], [x, y, z(.768) + u], .22, dark, .22, 8));
  for (const u of [-.75, .75]) paint.push(beam([u, 3.45, z(.768) + 1.24], [u, 3.45, z(.768) + 1.28], .22, dark, .22, 8));
  // A cannon on its stand: a stem, a round joint and a long barrel.
  const cannon = (x: number, y: number, q: number, a: number, up: number, k = 1) => paint.push(post(.17 * k, .15 * k, .75 * k, x, y - .1, q, red, 6), ball(.27 * k, x, y + .75 * k, q, red, 5), beam([x, y + .75 * k, q], [x, y + .75 * k + up * k, q + a * 1.75 * k], .14 * k, red, .085 * k, 7), beam([x + .3 * k, y + .75 * k, q - .02], [x + .36 * k, y + .75 * k, q - .02], .3 * k, 0x8d1a20, .3 * k, 8));
  /** A red frame with a deck, a black rail and a cannon on top. */
  const tower = (m: number, y0: number, y1: number, w: number, d: number, a: number, up: number) => {
    const o = ngon(1, 8, pi / 8).map(([x, q]): P2 => [x * w, m + q * d]), c: P2[] = [1, 3, 5, 7].map((i) => o[i]);
    paint.push(prism(o, y1 - .09, y1, 0x8d1a20), post(.2, .2, y1 - y0, 0, y0, m, red, 8));
    c.forEach(([x, q], i) => {
      const [u, r] = c[(i + 1) % 4]; paint.push(beam([x * .92, y0, m + (q - m) * .92], [x * .92, y1, m + (q - m) * .92], .06, red), beam([x * .92, y0, m + (q - m) * .92], [u * .92, y1, m + (r - m) * .92], .045, red), beam([x * .92, y0 + .1, m + (q - m) * .92], [0, y1 - .3, m], .045, red));
    });
    o.forEach(([x, q], i) => { const [u, r] = o[(i + 1) % 8]; paint.push(beam([x, y1, q], [x, y1 + 1, q], .022, black, .022, 3)); for (const h of [.5, 1]) paint.push(beam([x, y1 + h, q], [u, y1 + h, r], .022, black, .022, 3)); });
    cannon(0, y1, m, a, up, 1.15);
  };
  tower(z(.285), 5.4, 7.7, 1.3, 1.3, -1, .45); tower(z(.705), 3.2, 5.7, 1.45, 1.2, 1, 1.5);
  // The mast with the radar, and the slanting crane with its lamp.
  paint.push(post(.07, .05, 5, .35, 5.4, z(.33), black, 5), block(1.7, .09, .16, .35, 9.7, z(.33) - .3, 0xf2f1ec), post(.15, .15, .3, .35, 9.4, z(.33) - .3, 0xf2f1ec, 7));
  const heel: P3 = [.75, 4.5, z(.725)], tip: P3 = [1.1, 8.9, z(.725) + 4.3];
  paint.push(beam(heel, tip, .13, red, .09, 6), post(.15, .13, 3.1, .75, 4.3, z(.715), red, 7), beam([.75, 7.35, z(.715)], tip, .018, black, .018, 3), beam([.75, 7.35, z(.715)], [.95, 6.9, z(.725) + 2.4], .018, black, .018, 3), beam(tip, [1.1, 4.4, z(.8)], .014, black, .014, 3), block(.75, .7, .6, .75, 5.6, z(.733), 0x9c1a22), post(.3, .1, .28, 1.1, 8.45, z(.725) + 4.4, 0x8f9a58, 9));
  for (const [t, a, up] of [[.375, -1, .35], [.52, 1, 1.2], [.64, 1, .8]]) for (const s of sides) cannon(s * 1.95, 3.3, z(t), a, up, .85);
  // On the foredeck a windlass, at the stern the flag.
  paint.push(block(1.3, .7, .9, 0, 2.95, z(.1), black), beam([-1, 3.1, z(.1)], [1, 3.1, z(.1)], .25, black, .25, 8), post(.035, .03, 3.4, 0, 2.2, z(.975), 0xe8e4d8, 5), ball(.09, 0, 5.62, z(.975), gold, 5), ...flag(0, 4.35, 0, 1.7, .95).map((f) => f.rotateY(-pi / 2 - .5).translate(0, 0, z(.975))));
}
/** The white halibut schooner Tordenskjold of 1911 in the next berth, with her wheelhouse aft. */
function schooner(paint: Parts, lit: Parts) {
  const v = vessel({ L: 23, B: 5.7, sheer: (t) => 2.05 + 1.55 * Math.max(0, 1 - t / .34) ** 1.3 + .4 * Math.max(0, t - .6), rake: .55, tail: .8 }), { z } = v, pale = 0xf1efe7, oak = 0xb5792c, dark = 0x2a2f31, spar = 0xe9e4d6;
  paint.push(...v.hull([[-.3, 0], [.14, 0x7d3a2b], [1, pale]]), ...v.strake(.45, .025, .08, dark), ...v.strake(.79, .022, .07, dark), ...v.strake(.985, .018, .07, 0xa3a59f), v.deck((t) => v.sheer(t) - .6, 0xa58a63), prism(v.ring(.07, .2, .16), 2.7, 3.3, pale), prism(v.ring(.065, .205, .1), 3.28, 3.36, 0xa3a59f));
  wheelhouse(paint, lit, 2.9, 3, 1.5, 3.4, z(.7), oak, 0xc3c5bf);
  const w = 2.9, d = 3, o: P2[] = [[w * .37, -d * .36], [w * .14, -d / 2], [-w * .14, -d / 2], [-w * .37, -d * .36]], legs = [0, 1, 2].map((i) => Math.hypot(o[i + 1][0] - o[i][0], o[i + 1][1] - o[i][1]));
  // Her name goes around the front of the wheelhouse, below the windows.
  paint.push(letters('TORDENSKJOLD', .2, dark, (u, f, k) => { let s = u - k / 2 + (legs[0] + legs[1] + legs[2]) / 2, i = 0; while (i < 2 && s > legs[i]) s -= legs[i++]; const r = s / legs[i]; return [o[i][0] + (o[i + 1][0] - o[i][0]) * r, 2.78 + f, z(.7) - .035 + o[i][1] + (o[i + 1][1] - o[i][1]) * r]; }));
  paint.push(block(2.7, 1.3, 3.3, 0, 2.2, z(.85), pale), block(2.9, .1, 3.5, 0, 2.88, z(.85), 0xa3a59f), post(.17, .17, 2.4, .6, 2.8, z(.81), dark, 8), block(2.1, .5, 2.4, 0, 1.75, z(.43), 0x8d9189), block(1.1, .8, .7, 0, 2.15, z(.27), 0x9c2a24));
  for (const s of sides) lit.push(...[-.9, .5].map((u) => block(.05, .5, .55, s * 1.36, 2.35, z(.85) + u, 0x2d3a3f)));
  for (const [t, h] of [[.22, 10.5], [.585, 8.6]]) {
    paint.push(post(.15, .07, h, 0, 1.4, z(t), spar, 7), beam([-.8, h - .4, z(t)], [.8, h - .4, z(t)], .035, spar, .035, 5));
    for (const s of sides) { const x = v.plan(t) - .05, y = v.sheer(t), top = h - .6; for (const u of [-.45, .45]) paint.push(beam([s * x, y, z(t) + u], [0, top, z(t)], .016, dark, .016, 3)); for (let i = 1; i < 6; i++) { const k = i * .13; paint.push(beam([s * x * (1 - k), y + (top - y) * k, z(t) - .45 * (1 - k)], [s * x * (1 - k), y + (top - y) * k, z(t) + .45 * (1 - k)], .02, 0x8a7a5c, .02, 3)); } }
  }
  paint.push(beam([0, 2.9, z(.225)], [0, 3.9, z(.54)], .12, spar, .09, 7), beam([0, 3.2, z(.59)], [.9, 6.6, z(.93)], .08, spar, .06, 6), beam([0, 11.4, z(.22)], [0, 9.6, z(.585)], .016, dark, .016, 3), beam([0, 3.65, z(.005)], [0, 11.2, z(.22)], .018, dark, .018, 3), beam([0, 9.4, z(.585)], [0, 2.9, z(.985)], .018, dark, .018, 3), post(.03, .03, 1.2, .5, 5, z(.72), spar, 4), block(1.3, .07, .12, .5, 6.1, z(.72), 0xf2f1ec), ...[-.7, 0, .7].map((u) => ball(.15, u, 5.15, z(.655), 0xd9d9d2, 5)));
}

/** Where each float of the wharf lies: x, and z from its end to the quay. */
const fingers: [number, number, number][] = [[-28.6, -13.8, 26.5], [-14.6, 3.1, 26.5], [10.6, 12, 26.5], [32.5, 5, 26.5]];
function wharf() {
  const paint: Parts = [], lit: Parts = [], ship = (make: (p: Parts, l: Parts) => void, x: number, z: number, turn: number) => { const p: Parts = [], l: Parts = []; make(p, l); paint.push(...put(p, turn, x, 0, z)); lit.push(...put(l, turn, x, 0, z)); };
  ship(virginia, -20.8, 2.9, pi - .194); ship(tug, -7.6, 2.7, pi - .028); ship(lightship, 5, 3.9, pi - .025); ship(fireboat, 16.8, 2, -.025); ship(schooner, 27.1, 9.6, pi);
  for (const [x, a, b] of fingers) {
    // A float, a bridge of light metal down to it, and black piles with white caps.
    const foot = b - 9.5, w = 1.9, grey = 0xc9cbc7;
    paint.push(block(w, .32, foot - a + 2, x, .42, (a + foot + 2) / 2, 0x9a8a70), block(w + .1, .6, foot - a + 1.9, x, .02, (a + foot + 2) / 2, 0x4a443b));
    for (const z of row(Math.round((foot - a) / 1.4), foot - a)) paint.push(dye(new THREE.PlaneGeometry(w, .05).rotateX(-pi / 2).translate(x, .587, (a + foot + 2) / 2 + z), 0x6d5f4a));
    paint.push(skin([[-.75, .75].map((u): P3 => [x + u, 1.86, b + 1.2]), [-.75, .75].map((u): P3 => [x + u, .66, foot])], 0x8c8f8d));
    for (const s of sides) {
      const at = (k: number, h: number): P3 => [x + s * .8, 1.84 - 1.19 * k + h, b + 1.2 - k * (b + 1.2 - foot)];
      paint.push(beam(at(0, 0), at(1, 0), .06, grey), beam(at(0, 1.05), at(1, 1.05), .055, grey));
      for (let i = 0; i <= 7; i++) { paint.push(beam(at(i / 7, 0), at(i / 7, 1.05), .035, grey, .035, 3)); if (i < 7) paint.push(beam(at(i / 7, i % 2 ? 1.05 : 0), at((i + 1) / 7, i % 2 ? 0 : 1.05), .03, grey, .03, 3)); }
      for (const z of [a + .6, foot - .5]) paint.push(post(.19, .19, 4.2, x + s * 1.25, -1.4, z, 0x1f2325), post(.2, .02, .3, x + s * 1.25, 2.8, z, 0xeae7dd));
    }
    lit.push(ball(.14, x, 1.75, a + .5, 0xffe2b0, 7)); paint.push(post(.05, .05, 1.1, x, .55, a + .5, grey, 5));
  }
  const fleet = group(made(paint, 'paint'), lights(lit, 0xffc77e)); fleet.name = 'fleet';
  return group(fleet);
}
const spot = new THREE.Object3D();
function afloat(o: THREE.Object3D, time: number, night: number) {
  const fleet = o.getObjectByName('fleet')!;
  fleet.position.y = .035 * Math.sin(time * .9); fleet.rotation.z = .0016 * Math.sin(time * .7);
  shine(o, night, 1.9); flood(o, night, 0xffd29a, .09, 7);
}
// ---------------------------------------------------------------- The footbridge over the channel, and the pond for model boats.

const SPAN = 27.4, pond = { x: 51.3, z: 25.7, r: 15.05 };
/** How high the deck of the map lies there, until the world says it. */
const arch = (x: number) => 1.9 * Math.min(1, Math.max(0, 1.35 - Math.abs(x) / 21));
const rise = (x: number) => .28 + 2.35 * (1 - (x / SPAN) ** 2);
function footbridge() {
  const steel: Parts = [], grey = 0x7b858f, n = 16, X = (i: number) => (i / n - .5) * 2 * SPAN;
  for (const s of sides) {
    const at = (i: number, up: boolean): P3 => [X(i), up ? rise(X(i)) : -.42, s * 1.86];
    for (let i = 0; i < n; i++) {
      // Two pieces to a panel, so that the chords can follow the deck.
      const half = (up: boolean): P3 => { const a = at(i, up), b = at(i + 1, up); return [(a[0] + b[0]) / 2, up ? rise((a[0] + b[0]) / 2) : -.42, a[2]]; };
      for (const up of [false, true]) steel.push(beam(at(i, up), half(up), up ? .15 : .17, grey), beam(half(up), at(i + 1, up), up ? .15 : .17, grey));
      steel.push(beam(at(i, i < n / 2), at(i + 1, i >= n / 2), .075, grey));
      if (i) steel.push(beam(at(i, false), at(i, true), .1, grey), block(.16, .2, 3.7, X(i), -.5, 0, 0x646d76));
    }
    for (const x of [-SPAN, SPAN]) steel.push(block(.7, 2, .5, x, -.55, s * 1.86, 0x9c988d));
  }
  // The rim around the pond, wide enough to sit on.
  const rim: Parts = [], ringOf = (r: number, y: number) => Array.from({ length: 49 }, (_, i): P3 => [pond.x + Math.cos(i * pi / 24) * r, y, pond.z + Math.sin(i * pi / 24) * r]);
  rim.push(skin([ringOf(pond.r, -1.6), ringOf(pond.r, .42)], 0xa9a599), skin([ringOf(pond.r, .42), ringOf(pond.r + .62, .42)], 0xcfcabd), skin([ringOf(pond.r + .62, .42), ringOf(pond.r + .62, -.5)], 0xb5b0a4));
  const edge = steel.reduce((a, g) => a + g.attributes.position.count, 0), frame = made([...steel, ...rim], 'paint');
  // Each point keeps its height above the deck, or above the lawn by the pond.
  const p = frame.geometry.attributes.position; frame.userData.above = Float32Array.from({ length: p.count }, (_, i) => p.getY(i)); frame.userData.edge = edge; frame.name = 'frame';
  for (let i = 0; i < edge; i++) p.setY(i, p.getY(i) + arch(p.getX(i)));
  const sails = new THREE.InstancedMesh(sailer(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, side: THREE.DoubleSide }), 7);
  sails.name = 'sails'; sails.castShadow = true; sails.frustumCulled = false;
  FLEET.forEach((b, i) => sails.setColorAt(i, new THREE.Color(b.tint)));
  return group(frame, sails);
}
/** A small sloop under sail, five metres long, bow towards -z. */
function sailer() {
  const v = vessel({ L: 5, B: 1.7, sheer: (t) => .5 + .22 * Math.max(0, 1 - t * 2), rake: .5, tail: .8 }, SMALL_BOAT), cloth = (a: P3, b: P3, c: P3, bulge: number) => skin([0, .25, .5, .75, 1].map((k) => [0, .5, 1].map((u): P3 => { const l = (q: 0 | 1 | 2) => (a[q] + (b[q] - a[q]) * u) * (1 - k) + c[q] * k; return [l(0) + bulge * Math.sin(u * pi) * (1 - k), l(1), l(2)]; })), 0xf4f0e4);
  return join([...v.hull([[-.3, 0], [.12, 0x9a3a2c], [.84, 0xf2efe6], [1, 0x9a5a2c]]), v.deck((t) => v.sheer(t) - .03, 0xb98a55), dye(rod(.05, .03, 6.2, 0, .4, -.5, 6), 0xb57a3c), beam([0, 1.15, -.5], [.5, 1.15, 2.1], .035, 0xb57a3c), cloth([0, 1.25, -.45], [.5, 1.25, 2.05], [0, 6.3, -.45], .28), cloth([0, .75, -2.3], [.35, 1.1, -.65], [0, 5.4, -.5], .22), block(.05, .7, .5, 0, -.1, 2.35, 0x6b3f20)]);
}
/** Five on the pond, two out on the lake: middle and reach of their round, size, pace, start and colour. */
const FLEET = [
  { x: pond.x, z: pond.z, a: 9.5, b: 7.5, k: .27, w: .055, s: 0, tint: 0xffffff }, { x: pond.x - 2, z: pond.z + 2, a: 6, b: 9, k: .22, w: -.07, s: 1.4, tint: 0xffc9a8 }, { x: pond.x + 3, z: pond.z - 2, a: 5, b: 5.5, k: .25, w: .09, s: 3, tint: 0xa8d4ff }, { x: pond.x - 4, z: pond.z - 5, a: 4.2, b: 3.4, k: .2, w: -.1, s: 5, tint: 0xfff0a8 }, { x: pond.x + 5, z: pond.z + 5, a: 3.6, b: 3.8, k: .24, w: .08, s: 2, tint: 0xffb0a8 },
  { x: 34, z: -228, a: 42, b: 17, k: 1.35, w: .031, s: 0, tint: 0xffffff }, { x: 20, z: -202, a: 30, b: 13, k: 1.15, w: -.036, s: 2.2, tint: 0xf3dcc0 },
];
function sail(o: THREE.Object3D, time: number, night: number) {
  const sails = o.getObjectByName('sails') as THREE.InstancedMesh, wet = (o.userData.wet ?? []) as number[];
  FLEET.forEach((b, i) => {
    const a = b.s + time * b.w, dx = -b.a * Math.sin(a) * Math.sign(b.w), dz = b.b * Math.cos(a) * Math.sign(b.w);
    spot.position.set(b.x + b.a * Math.cos(a), (wet[i] ?? -.6) + .03 * b.k * Math.sin(time * 1.7 + i), b.z + b.b * Math.sin(a));
    spot.rotation.set(0, Math.atan2(-dx, -dz), .1 * Math.sin(a + 1) + .03 * Math.sin(time * 1.1 + i * 2), 'YXZ'); spot.scale.setScalar(b.k); spot.updateMatrix(); sails.setMatrixAt(i, spot.matrix);
  });
  sails.instanceMatrix.needsUpdate = true;
  flood(o, night, 0xbfd0ff, .25, 12);
}
/** The trusses follow the deck of the map, which the world only knows once its square is there. */
function follow(o: THREE.Object3D, _t: number, _n: number, _x: number, _z: number, world: World) {
  if (o.userData.version === world.version) return false;
  o.userData.version = world.version;
  const { x, y, z } = o.position, m = o.getObjectByName('frame') as THREE.Mesh, p = m.geometry.attributes.position, above = m.userData.above as Float32Array, edge = m.userData.edge as number, N = 28;
  const deck = Array.from({ length: N + 1 }, (_, i) => world.floor(x + (i / N * 2 - 1) * (SPAN + .6), z, 1e4)), has = deck.filter((d) => d.deck).length > N / 2;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), b = p.getZ(i);
    if (i < edge) { if (!has) continue; const u = (a / (SPAN + .6) + 1) / 2 * N, j = Math.min(N - 1, Math.max(0, Math.floor(u))); p.setY(i, above[i] + deck[j].y + (deck[j + 1].y - deck[j].y) * (u - j) - y); }
    else { const d = Math.hypot(a - pond.x, b - pond.z), k = (pond.r + 3) / d; p.setY(i, above[i] + world.land(x + pond.x + (a - pond.x) * k, z + pond.z + (b - pond.z) * k) - y); }
  }
  p.needsUpdate = true; m.geometry.boundingSphere = m.geometry.boundingBox = null;
  o.userData.wet = FLEET.map((b) => level(o, (u, v) => world.bed(u, v), b.x, b.z, true));
  return false;
}

// ---------------------------------------------------------------- The Center for Wooden Boats on its floats.

const cedar = 0x5b3c28, shake = 0x474239, beamed = 0x4d3526, pine = 0x7f6340;
type Built = [wood: Parts, lit: Parts, paint: Parts];
/** A hipped roof of shakes on its boarded eaves. */
function hip(p: Parts, q: Parts, w: number, d: number, x: number, z: number, y: number, h: number, ridge: number, c = beamed) { p.push(prism(rect(w, d, x, z), y, y + h, shake, rect(.16, ridge, x, z))); q.push(prism(rect(w, d, x, z), y - .16, y + .01, c)); }
/** A gable roof from z0 back to z1, its middle at x = 0, with a board along the slopes of its front. */
function gable(p: Parts, q: Parts, w: number, y: number, up: number, z0: number, z1: number, c = beamed) {
  const h = w / 2; p.push(plate(new THREE.Shape([[-h, y], [0, y + up], [h, y], [h, y - .13], [0, y + up - .15], [-h, y - .13]].map(([a, b]) => new THREE.Vector2(a, b))), z1 - z0, z0, shake));
  for (const s of sides) q.push(plank([s * h, y - .16, z0 - .03], [0, y + up - .16, z0 - .03], .1, .26, c));
}
/** Many flat pieces with four corners in one part, each in its own colour. */
function mosaic(list: [P3, P3, P3, P3, number][]) {
  const pos = new Float32Array(list.length * 18), col = new Float32Array(list.length * 18), t = new THREE.Color(), g = new THREE.BufferGeometry();
  list.forEach(([a, b, c, d, k], i) => { t.set(k); [a, b, c, a, c, d].forEach((q, j) => { pos.set(q, (i * 6 + j) * 3); t.toArray(col, (i * 6 + j) * 3); }); });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
/** Long boards around a house, each a little over the next one below and of its own tone, as cedar weathers. */
function siding(w: number, d: number, x: number, z: number, y0: number, y1: number, c: number) {
  const n = Math.round((y1 - y0) / .2), h = (y1 - y0) / n, low = rect(w + .07, d + .07, x, z), high = rect(w, d, x, z), out: [P3, P3, P3, P3, number][] = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
    const y = y0 + i * h, j = (k + 1) % 4, cut = .25 + .5 * (((Math.sin(i * 7.7 + k * 3.1) * 999) % 1 + 1) % 1), on = (r: P2[], t: number, v: number): P3 => [r[k][0] + (r[j][0] - r[k][0]) * t, v, r[k][1] + (r[j][1] - r[k][1]) * t];
    for (const [a, b] of [[0, cut], [cut, 1]]) out.push([on(low, a, y), on(low, b, y), on(high, b, y + h), on(high, a, y + h), tone(i * 5 % 7 === k ? 0x5f554b : c, i * 9 + k * 3 + a, .7)]);
    out.push([on(low, 0, y - .022), on(low, 1, y - .022), on(low, 1, y), on(low, 0, y), 0x26180f]);
  }
  return mosaic(out);
}
/** Upright boards side by side with dark joints. They look towards -z and stand on y = 0. */
const planks = (w: number, h: number, n: number, c: number, seed = 0): Parts => [block(w, h, .06, 0, h / 2, 0, new THREE.Color(c).multiplyScalar(.35).getHex()), ...row(n, w - w / n).map((u, i) => sheet(w / n - .025, h - .03, u, h / 2, -.04, tone(c, seed + i * 5 + 1, .4)))];
/** Rows of upright shingles, no two alike, over a dark ground. They look towards -z and stand on y = 0. */
function shingles(w: number, h: number, c: number, seed: number) {
  const out: [P3, P3, P3, P3, number][] = [], rows = Math.round(h / .28), up = h / rows, by = (k: number) => ((Math.sin(k * 78.233 + seed) * 43758.5453) % 1 + 1) % 1;
  for (let i = 0; i < rows; i++) for (let x = -w / 2, k = i * 40; x < w / 2 - .06; k++) {
    const d = Math.min(w / 2 - x, .15 + .15 * by(k)), y0 = i * up + .03 * by(k + 7), y1 = (i + 1) * up - .012;
    out.push([[x + d - .014, y0, 0], [x, y0, 0], [x, y1, .012], [x + d - .014, y1, .012], tone(c, k + seed, .55)]); x += d;
  }
  return [mosaic(out)];
}
/** Turns parts that look towards -z so that they look east (1) or west (-1). */
const towards = (s: number, list: Parts, x: number, z: number, y = 0) => put(list, -s * pi / 2, x, y, z);
const lampPost = (paint: Parts, lit: Parts, x: number, z: number, h = 3.4) => { paint.push(post(.07, .055, h, x, 0, z, 0xe7e5dd, 6), post(.21, .21, .06, x, h + .04, z, 0x8e9694, 9)); lit.push(ball(.21, x, h - .02, z, 0xf7ead0, 9)); };
/** Two floors of cedar below a wide roof, with a skirt of shakes between them. */
function boathouse(x: number, z: number): Built {
  const w = 9.7, d = 15.9, p: Parts = [], l: Parts = [], q: Parts = [], board = (s: number, u: number, v: number, a: number, b: number, c: number, o = .05) => block(.09, b, a, x + s * (w / 2 + o), v, z + u, c);
  p.push(prism(rect(w + 2.4, d + 2.4, x, z), 2.72, 3.5, shake, rect(w - 1.5, d - 1.5, x, z)));
  q.push(prism(rect(w + 2.4, d + 2.4, x, z), 2.6, 2.73, beamed), siding(w, d, x, z, -.1, 2.7, cedar), siding(w - 1.5, d - 1.5, x, z, 3.36, 5.76, cedar)); hip(p, q, w + 1.5, d + 1.5, x, z, 5.75, 1.75, d - w + 1.6);
  for (const s of sides) {
    // Doors of upright planks with a cross on each leaf.
    for (const u of [-5, -1.6, 2]) {
      const leaf = [...planks(1.8, 2.15, 7, 0x7d4b28, u)], strip = (a: P2, b: P2, w: number) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) * 2 / w, x = (b[1] - a[1]) / l, y = (a[0] - b[0]) / l; leaf.push(flat([[a[0] - x, a[1] - y], [a[0] + x, a[1] + y], [b[0] + x, b[1] + y], [b[0] - x, b[1] - y]], -.055, 0x5d331b)); };
      for (const t of sides) { for (const k of sides) strip([t * .44 - k * .33, .2], [t * .44 + k * .33, 2], .1); for (const y of [.2, 1.97]) strip([t * .44 - .41, y], [t * .44 + .41, y], .12); }
      q.push(...towards(s, leaf, x + s * (w / 2 + .06), z + u, .08));
    }
    q.push(board(s, 5.6, 1.15, 1, 2.1, 0x7a4322)); l.push(board(s, 5.6, 1.4, .7, 1.2, 0x44565a, .08));
    for (const t of sides) q.push(block(.16, 2.8, .16, x + s * w / 2, 1.3, z + t * d / 2, 0x452b1b), block(.14, 2.4, .14, x + s * (w / 2 - .75), 4.55, z + t * (d / 2 - .75), 0x452b1b));
    // White corner windows upstairs.
    for (const [u, k] of [[-5.6, 1.7], [5.6, 1.7]]) { q.push(block(.22, 1.55, k, x + s * (w / 2 - .7), 4.75, z + u, 0xe6e2d6)); for (const t of sides) l.push(block(.08, 1.25, k / 2 - .16, x + s * (w / 2 - .57), 4.75, z + u + t * k / 4, 0x5e7276)); }
    const e = z + s * (d / 2 - .75);
    q.push(block(3.4, 1.55, .22, x + s * 1.6, 4.75, e, 0xe6e2d6)); for (const t of row(4, 2.5)) l.push(block(.7, 1.25, .08, x + s * 1.6 + t, 4.75, e + s * .13, 0x5e7276));
    q.push(block(1.1, 2.1, .1, x - s * 2.6, 1.15, z + s * (d / 2 + .03), 0x3f5b52), block(2.4, 1.35, .08, x + s * 1.2, 1.55, z + s * (d / 2 + .03), 0xe6e2d6)); l.push(...sides.map((t) => block(1.05, 1.15, .08, x + s * 1.2 + t * .57, 1.55, z + s * (d / 2 + .05), 0x5e7276)), ball(.12, x - s * 1.7, 2.35, z + s * (d / 2 + .3), 0xffdca0, 6));
    // The name of the place on both long sides.
    q.push(block(.07, .62, 7, x + s * (w / 2 - .66), 5.02, z, 0x8f2c24), letters('CENTER FOR WOODEN BOATS', .32, 0xf1e6cc, (u, v, k) => [x + s * (w / 2 - .6), 4.86 + v, z + s * (k / 2 - u)]));
  }
  q.push(block(2.6, .09, .5, x + 1.2, .45, z + d / 2 + .5, pine), block(2.6, .5, .08, x + 1.2, .8, z + d / 2 + .26, pine), ...sides.map((s) => block(.1, .45, .46, x + 1.2 + s * 1.1, .22, z + d / 2 + .5, pine)));
  return [p, l, q];
}
/** The workshop: one floor with a deep porch full of work, a gabled porch at its north end, and a row of windows up in the roof. */
function boatshop(x: number, z: number): Built {
  const w = 10, d = 17.6, N = -5.4, p: Parts = [], l: Parts = [], q: Parts = [], red = 0x643320, mid = (N + 7.1) / 2, long = 7.1 - N;
  hip(p, q, w + 1.2, d + 1.2, x, z, 2.75, 3, d - w - .2);
  // Boards upright below the windows, windows all along.
  const wall = (n: number, wide: number): [Parts, Parts] => [[block(wide, 2.9, .1, 0, 1.35, .05, red), ...row(Math.round(wide / .36), wide - .3).map((u) => sheet(.022, 1.3, u, .55, -.006, 0x351a0c)), block(wide, .1, .1, 0, 1.24, -.03, 0x8d6b48), block(wide, .1, .08, 0, 2.42, -.02, 0x6d452b)],
    row(n, wide - wide / n).flatMap((u) => sides.map((s) => sheet(wide / n * .4, 1.02, u + s * wide / n * .22, 1.83, -.01, 0x5e7276)))];
  for (const s of sides) { const [a, b] = wall(6, long); q.push(...towards(s, a, x + s * 3.4, z + mid)); l.push(...towards(s, b, x + s * 3.4, z + mid)); }
  const [south, panes] = wall(3, 6.8); q.push(...put(south, pi, x, 0, z + 7.1)); l.push(...put(panes, pi, x, 0, z + 7.1));
  for (const s of sides) {
    const X = x + s * (w / 2 - .15);
    for (const u of row(6, d - .5)) q.push(block(.22, 2.7, .22, X, 1.3, z + u, beamed), ...sides.map((t) => plank([X, 1.95, z + u], [X, 2.6, z + u + t * .65], .1, .12, 0x7d5638)));
    q.push(block(.24, .26, d + .4, X, 2.62, z, beamed));
    // The lantern on the ridge.
    q.push(block(.12, .16, 5.4, x + s * 1.35, 4.95, z - 1, beamed)); p.push(block(1.75, .13, 6.2, 0, 0, 0, shake).rotateZ(-s * .5).translate(x + s * .78, 6.33, z - 1));
    l.push(block(.1, .8, 5, x + s * 1.35, 5.4, z - 1, 0x6d8084)); for (const u of row(6, 5)) q.push(block(.16, .9, .1, x + s * 1.35, 5.4, z - 1 + u, beamed));
    q.push(prism([[x - 1.4, z - 1 + s * 2.6], [x + 1.4, z - 1 + s * 2.6], [x + 1.4, z - 1 + s * 2.7], [x - 1.4, z - 1 + s * 2.7]], 4.6, 5.9, 0x5c4a3b), prism(rect(2.8, .1, x, z - 1 + s * 2.65), 5.88, 6.62, 0x5c4a3b, rect(.1, .1, x, z - 1 + s * 2.65)));
  }
  q.push(block(w, .24, .24, x, 2.62, z + d / 2 - .15, beamed), block(.22, 2.7, .22, x, 1.3, z + d / 2 - .15, beamed));
  // The gabled porch: four posts, a truss, boards beside the opening and the name of the shop on the beam.
  const P: Parts = [], Q: Parts = [], L: Parts = [], F = -9.75, cut = 2.25, rise = 2.1;
  gable(P, Q, w + 1, 2.78, rise, F - .25, N + .2, 0x95603d);
  for (const s of sides) {
    const board = tone(red, s + 4), top = 2.7 + rise * (1 - cut / (w / 2 + .5));
    Q.push(flat([[s * cut, 2.62], [s * 5.2, 2.62], [s * cut, top - .06]], F, board), ...row(6, 2.1).map((u) => { const a = cut + .3 + u + 1.05, h = Math.max(.02, (5.3 - a) / (w / 2 + .5) * rise - .1); return sheet(.02, h, s * a, 2.66 + h / 2, F - .02, 0x46230f); }));
    Q.push(block(.2, 2.95, .2, s * cut, 1.35, F, 0x95603d), block(.22, 2.7, .22, s * (w / 2 - .15), 1.3, F, beamed), plank([s * (w / 2 - .15), 1.95, F], [s * (w / 2 - .85), 2.6, F], .1, .12, 0x7d5638), block(3, .16, .18, s * 3.75, 2.62, F, 0x8b857a));
  }
  Q.push(block(cut * 2 + .2, .24, .14, 0, 3.55, F, 0x95603d), block(.14, 1.1, .12, 0, 4.15, F, 0x95603d), flat([[-3.4, 3.6], [0, 4.7], [3.4, 3.6]], F + 2.2, 0x3a251a), block(cut * 2 + .3, .4, .08, 0, 3.05, F - .14, 0xb9bcb8), letters('BOAT SHOP', .24, 0x5d615f, (u, v, k) => [k / 2 - u, 2.93 + v, F - .19]));
  // The wall behind it: a door, windows, and paper on the board.
  Q.push(block(6.8, 3.4, .1, 0, 1.6, N + .05, red), ...row(18, 6.4).map((u) => sheet(.022, 1.3, u, .55, N - .006, 0x46230f)), block(1, 2.15, .06, 1, 1.08, N - .02, 0x4b2817), block(2, .95, .04, -2.3, 1.75, N - .02, 0x55301d));
  for (let i = 0; i < 8; i++) Q.push(sheet(.26, .34, -1.5 - (i % 4) * .46, 1.98 - (i >> 2) * .44, N - .05, [0xf2f0e8, 0xe8ecef, 0xf2f0e8, 0x9fc76a][(i * 3) % 4]));
  L.push(sheet(.7, 1, 1, 1.55, N - .06, 0x5e7276), ...[2.2, 3].map((u) => sheet(.7, 1.05, u - .1, 1.85, N - .02, 0x5e7276)), sheet(.62, 1.05, -.1, 1.85, N - .02, 0x5e7276));
  for (const [to, list] of [[p, P], [q, Q], [l, L]]) to.push(...put(list, 0, x, 0, z));
  // Under the west porch: a bench with tools, hulls below the roof, boards in all colours, trestles, drums and a yellow cupboard.
  const at = x - 3.85, hull = (y: number, u: number, c: number, k = 1) => q.push(dye(new THREE.SphereGeometry(1, 8, 6).scale(.3 * k, .24 * k, 2.2 * k).translate(at - .1, y, z + u), c));
  hull(2.2, .4, 0xf1eee4); hull(2.24, 4.6, 0xd9a81f); hull(.32, 5.2, 0xb5352a, .8);
  q.push(block(.75, .09, 2.3, at, .92, z - 4, pine), block(.6, .8, .1, at, .45, z - 5, 0x6d5a42), block(.6, .8, .1, at, .45, z - 3, 0x6d5a42), block(.7, 2.1, 1, at + .05, 1.05, z - 2.1, 0x8f3a22), block(.5, 1.15, .8, at + .1, 1.6, z + 2.9, 0xe0a823));
  for (const [u, c, h] of [[-4.6, 0xb5352a, .3], [-4.1, 0x5b6468, .24], [-3.5, 0xd8d3c4, .34]]) q.push(block(.34, h, .3, at + .05, .96 + h / 2, z + u, c));
  for (let i = 0; i < 6; i++) q.push(plank([at + .15 - i * .05, 1.22 + i * .08, z - .9 - .1 * (i % 3)], [at + .2 - i * .06, 1.24 + i * .09, z + 2 + .25 * (i % 2)], .2, .06, tone([0xc79a5c, 0xb07a45, 0xd9c39a][i % 3], i)));
  for (const u of [-.9, .1]) for (const s of sides) for (const t of sides) q.push(beam([at - .5 + s * .28, 0, z + u + t * .4], [at - .5, .85, z + u + t * .12], .025, 0x2f6fb5));
  for (const [u, c] of [[3.9, 0x6d7578], [4.6, 0x7b8386], [6.3, 0x5b6468]]) q.push(post(.24, .24, 1.35, at - .45, 0, z + u, c, 9));
  for (let i = 0; i < 5; i++) q.push(beam([x + 4, .2, z - 3 + i * .3], [x + 3.45, 2.6, z - 3.2 + i * .3], .03, 0xc79a5c), block(.05, .6, .16, x + 3.55, 2.2, z - 3.17 + i * .3, i % 2 ? 0x2f6f63 : 0xd9d2bd));
  q.push(dye(new THREE.TorusGeometry(.34, .11, 5, 12).rotateY(pi / 2).translate(x + 4.75, 1.4, z + 5.4), 0x3f8f78), post(.14, .14, 1.9, x + 1.9, 4.6, z + 4.4, 0x3a3d3c));
  return [p, l, q];
}
/** The hut of the livery below its pointed roof, with an oar for a weathervane. Shingles on the hut, grey planks on the store beside it. */
function livery(x: number, z: number): Built {
  const p: Parts = [], l: Parts = [], q: Parts = [], grey = 0x928b7f;
  q.push(block(3.3, 2.5, 3.2, x - 1.5, 1.2, z, 0x2a221a), ...towards(-1, shingles(3.2, 2.45, 0x6b5a47, 1), x - 3.165, z));
  p.push(prism(rect(4.7, 4.5, x - 1.5, z), 2.5, 4.3, shake, rect(.1, .1, x - 1.5, z)));
  q.push(prism(rect(4.7, 4.5, x - 1.5, z), 2.36, 2.51, beamed), block(3.5, .12, 3, x + 1.75, 2.24, z, 0x4d4a42), ...put(planks(2.6, 2.2, 8, grey, 3), -pi / 2, x + 3.38, 0, z));
  q.push(post(.04, .03, 1.1, x - 1.5, 4.2, z, iron, 5), beam([x - 2.3, 5.2, z], [x - .7, 5.2, z], .035, iron), block(.5, .2, .04, x - 2.45, 5.2, z, iron));
  for (const s of sides) {
    const turn = s < 0 ? 0 : pi, at = (list: Parts, u: number, o: number) => q.push(...put(list, turn, u, 0, z + s * o));
    at(planks(3.2, 2.2, 10, grey, 20 + s), x + 1.8, 1.3); at(planks(1.3, 1.95, 5, 0xa98a62, 8 + s), x + 2.1, 1.34); at(planks(1, 2, 4, s < 0 ? 0xa32c26 : 0x8a6a48, s), x - 1.5, 1.63);
    at(shingles(3.3, 2.45, 0x6b5a47, 5 + s), x - 1.5, 1.615); l.push(block(.7, .7, .08, x - .5, 1.6, z + s * 1.6, 0x5e7276));
  }
  q.push(block(2.6, .42, .07, x - 1.5, 2.72, z - 2.25, 0x8f2c24), letters('BOAT RENTAL', .24, 0xf1e6cc, (u, v, w) => [x - 1.5 + w / 2 - u, 2.6 + v, z - 2.3]), dye(new THREE.TorusGeometry(.32, .08, 6, 14).translate(x + 1.05, 1.45, z - 1.42), 0xe0522a));
  l.push(ball(.11, x - .1, 2.25, z - 1.8, 0xffdca0, 6));
  return [p, l, q];
}
/** The open pavilion on the shore, where the way to the boats begins. A small gable marks the way in from the water. */
function pavilion(x: number, z: number): Built {
  const eight = (k: number): P2[] => [[-3.1, -4.2], [3.1, -4.2], [8.2, -1.9], [8.2, 1.9], [3.1, 4.2], [-3.1, 4.2], [-8.2, 1.9], [-8.2, -1.9]].map(([a, b]) => [x + a * k, z + b * k]), p: Parts = [], l: Parts = [], q: Parts = [], P: Parts = [], Q: Parts = [];
  p.push(prism(eight(1.06), 2.75, 4.9, shake, [[-3.1, -.12], [3.1, -.12], [3.8, -.06], [3.8, .06], [3.1, .12], [-3.1, .12], [-3.8, .06], [-3.8, -.06]].map(([a, b]) => [x + a, z + b]))); q.push(prism(eight(1.06), 2.6, 2.77, beamed));
  gable(P, Q, 3.3, 2.82, .95, -4.62, -2.3); Q.push(flat([[-1.4, 2.8], [0, 3.6], [1.4, 2.8]], -4.5, tone(cedar, 2)));
  p.push(...put(P, 0, x, 0, z)); q.push(...put(Q, 0, x, 0, z));
  eight(.95).forEach(([a, b], i) => {
    const [c, e] = eight(.95)[(i + 1) % 8], way = (k: number, y: number): P3 => [a + (c - a) * k, y, b + (e - b) * k];
    q.push(block(.3, 2.9, .3, a, 1.25, b, beamed), plank(way(0, 2.5), way(1, 2.5), .16, .22, beamed), beam(way(0, 1.8), way(.17, 2.45), .07, beamed), beam(way(1, 1.8), way(.83, 2.45), .07, beamed), beam([a, 2.65, b], [x + (a - x) * .4, 4.35, z + (b - z) * .1], .07, beamed));
  });
  for (const s of sides) { q.push(block(2.4, .1, .5, x + s * 4, .45, z + .6, pine), block(2.2, .4, .3, x + s * 4, .2, z + .6, 0x6d5a42)); l.push(ball(.13, x + s * 3, 2.4, z, 0xffdca0, 6)); }
  return [p, l, q];
}
/** The posts of the open gable beside the pavilion. Its long side has a slight turn from the street grid. */
const canopyAt = { x: -6.1, z: 70.1, turn: .197 }, canopyPosts = [-4.3, 0, 4.3].flatMap((a) => [-1.7, 1.7].map((b): P2 => [canopyAt.x + a * Math.cos(canopyAt.turn) + b * Math.sin(canopyAt.turn), canopyAt.z - a * Math.sin(canopyAt.turn) + b * Math.cos(canopyAt.turn)]));
/** An open gable of dark timber on six posts, one of them under each end of the ridge. */
function canopy(x: number, z: number): Built {
  const p: Parts = [], q: Parts = [], dark = 0x57504a;
  gable(p, q, 9.7, 2.75, 1.55, -2.05, 2.05, dark);
  for (const b of [-1.7, 1.7]) {
    q.push(block(.3, 4.3, .3, 0, 2, b, dark), block(8.8, .2, .2, 0, 2.72, b, dark));
    for (const s of sides) q.push(block(.24, 3, .24, s * 4.3, 1.25, b, dark), plank([s * 4.3, 1.9, b], [s * 3.5, 2.65, b], .1, .12, dark), plank([0, 1.9, b], [s * .8, 2.65, b], .1, .12, dark));
  }
  for (const s of sides) q.push(block(.2, .22, 4, s * 4.3, 2.6, 0, dark));
  return [put(p, canopyAt.turn, x, 0, z), [ball(.12, x, 2.5, z, 0xffdca0, 6)], put(q, canopyAt.turn, x, 0, z)];
}
/** One of the two roofs on the float where boats are built and stories told: hipped, with a gable towards the water in the west. The southern one has a store room and carries the name. */
function shelter(x: number, z: number, room: boolean): Built {
  const w = 4.8, d = 7.4, p: Parts = [], q: Parts = [], P: Parts = [], Q: Parts = [], raw = 0x6d4a2f;
  hip(p, q, w + .9, d + .6, x, z, 2.6, 1.15, d - w + .6); gable(P, Q, 3.9, 2.66, .98, -3.15, -.2); Q.push(plank([-1.9, 2.62, -2.9], [1.9, 2.62, -2.9], .14, .18, raw), block(.12, .8, .1, 0, 3.1, -2.95, raw));
  p.push(...towards(-1, P, x, z)); q.push(...towards(-1, Q, x, z));
  for (const s of sides) {
    const X = x + s * (w / 2 - .2);
    for (const u of [-3.4, -1.25, 1.25, 3.4]) q.push(block(.2, 2.55, .2, X, 1.2, z + u, raw), ...sides.map((t) => plank([X, 1.75, z + u], [X, 2.45, z + u + t * .6], .1, .12, raw)));
    q.push(block(.16, .2, d, X, 2.5, z, raw));
  }
  for (const u of [-3.4, 3.4]) q.push(block(w - .4, .18, .16, x, 2.5, z + u, raw));
  const free = room ? [1.9] : [-1.8, 1.8];
  for (const u of free) for (const s of sides) q.push(block(.42, .07, 2.4, x + s * 1.75, .48, z + u, 0x9c2f2a), block(.3, .42, .1, x + s * 1.75, .22, z + u - .9, 0x5d3a28), block(.3, .42, .1, x + s * 1.75, .22, z + u + .9, 0x5d3a28));
  if (room) {
    q.push(...towards(-1, planks(2.5, 2.45, 9, 0x7a5636, 2), x - 1.94, z - 2), ...put(planks(3.9, 2.45, 13, 0x7a5636, 6), 0, x, 0, z - 3.24), ...put(planks(3.9, 2.45, 13, 0x7a5636, 9), pi, x, 0, z - .76), ...towards(1, planks(2.5, 2.45, 9, 0x7a5636, 3), x + 1.94, z - 2), ...towards(-1, planks(1.7, 2.05, 7, 0x8f6a42, 4), x - 2, z - 1.75, .02), block(.05, .8, .5, x - 2.02, 1.6, z - .95, 0xe9ece6), dye(new THREE.TorusGeometry(.3, .08, 5, 12).rotateY(pi / 2).translate(x - 1.8, 1.4, z - .62), 0xe0522a));
    // A boat under its red cover, and the name on the roof.
    q.push(dye(new THREE.SphereGeometry(1, 10, 4, 0, pi * 2, 0, pi / 2).scale(.85, .75, 1.75).translate(x + .3, .55, z + 1.75), 0x9b2230), block(1.5, .5, 3.1, x + .3, .32, z + 1.75, 0xe9e4d6), block(.08, .56, 4.7, x - .1, 4.02, z + .9, 0x4d4124), letters('OUTDOOR CLASSROOM', .3, 0xd9b45a, (u, v, k) => [x - .16, 3.87 + v, z + .9 - k / 2 + u], { wide: 4.3 }));
  } else q.push(...put(skiff(0x3fa58c, 0x3fa58c), 0, x + .2, .72, z), ...sides.flatMap((s) => [block(1.3, .08, .1, x + .2, .68, z + s, pine), ...sides.map((t) => plank([x + .2 + t * .6, 0, z + s], [x + .2 + t * .3, .66, z + s], .07, .07, pine))]));
  return [p, [ball(.11, x, 2.35, z + (room ? 1.6 : 0), 0xffdca0, 6)], q];
}
/** The low white shed for small boats. */
const shed = (x: number, z: number): Built => [[prism(rect(2.8, 5.8, x, z), 1.52, 1.95, shake, rect(.2, 3.4, x, z))], [], [block(2.4, 1.6, 5.4, x, .75, z, 0xe6e4dc), ...sides.map((s) => block(.1, 1.7, .12, x - 1.22, .78, z + s * 2.6, beamed))]];
/** A rowing skiff of four metres, bow towards -z. */
function skiff(inside: number, outside: number): Parts {
  const v = vessel({ L: 4.4, B: 1.5, sheer: (t) => .46 + .3 * Math.max(0, 1 - t * 2.2) + .12 * Math.max(0, t - .7), rake: .35, tail: .75 }, SMALL_BOAT);
  return [...v.hull([[-.2, 0], [.86, outside], [1, 0x9a5f30]]), v.deck(() => .14, inside), ...[-.9, .2, 1.2].map((z) => block(1.25, .04, .26, 0, .36, z, 0xb98a55)), beam([-.45, .42, -1.2], [-.3, .42, 1.6], .025, 0xd2a868, .025, 3), beam([.45, .42, -1.2], [.3, .42, 1.6], .025, 0xd2a868, .025, 3)];
}
/** A gaff sloop of six metres at rest, its sail rolled up below a cover. */
function sloop() {
  const v = vessel({ L: 6.2, B: 2, sheer: (t) => .66 + .36 * Math.max(0, 1 - t * 2) + .16 * Math.max(0, t - .65), rake: .45, tail: .72 }, SMALL_BOAT);
  const p: Parts = [...v.hull([[-.3, 0], [.1, 0x8c3a2e], [.82, 0xf3f0e8], [1, 0x8d4f25]]), v.deck((t) => v.sheer(t) - .04, 0xc7a06a), prism(ngon(.62, 6).map(([x, z]): P2 => [x, z * 1.9 + .75]), .6, .9, 0x8d4f25), prism(ngon(.52, 6).map(([x, z]): P2 => [x, z * 1.9 + .75]), .88, .92, 0x4e3620)];
  p.push(dye(rod(.075, .035, 7.4, 0, .5, -.95, 7), 0xb06f35), beam([0, 1.35, -.95], [0, 1.45, 2.75], .045, 0xb06f35), beam([0, 1.02, -2.9], [0, 1.02, -4], .04, 0xb06f35));
  p.push(skin([0, .3, .6, .9, 1].map((k) => [0, .25, .5, .75, 1].map((u): P3 => [(.06 + .2 * (1 - k * .7)) * Math.cos(u * pi), 1.4 + (.34 - k * .12) * Math.sin(u * pi) + .06, -1 + 3.6 * k])), 0x3b7462), beam([0, 1.5, -.98], [0, 2.9, -.98], .16, 0x3b7462, .05, 6));
  for (const [a, b] of [[[0, 1.02, -3.95], [0, 6.6, -.95]], [[.9, .72, -.6], [0, 6.2, -.95]], [[-.9, .72, -.6], [0, 6.2, -.95]], [[0, .7, 3], [0, 7.6, -.95]]] as [P3, P3][]) p.push(beam(a, b, .011, 0x57534a, .011, 3));
  return p;
}
/** Where the sloops lie: x, z, the way of the bow and a tint. */
const moored: [number, number, number, number][] = [
  [-20.1, -141, 0, 0xffffff], [-20.1, -132, 0, 0xf6dfb8], [-20.1, -122.5, pi, 0xffffff], [-20.1, -112, 0, 0xb9d6c4], [-20.1, -101, 0, 0xffffff], [-20.1, -90, pi, 0xe9b08c], [-20.1, -78, 0, 0xffffff], [-20.1, -67, 0, 0xf6dfb8],
  [9.3, -104, 0, 0xffffff], [9.3, -92, 0, 0xb9d6c4], [1.9, -98, pi, 0xf6dfb8], [9.3, -66, 0, 0xffffff], [9.3, -38, 0, 0xe9b08c], [9.3, -20, pi, 0xffffff], [-11.1, -24, 0, 0xffffff], [-11.1, -34, 0, 0xb9d6c4],
];
const rowed: [number, number, number, number, number][] = [[9, -28.6, .06, 0xb98a55, 0xf1eee4], [9, -48, pi, 0xe7e2d2, 0x7f2b22], [-10.7, -16.6, 0, 0xb98a55, 0xb5702f], [-1.5, 10.9, pi / 2, 0xe7e2d2, 0xf1eee4], [4, 10.9, pi / 2, 0xb98a55, 0x2e5f56], [-22.6, 8, 0, 0xb98a55, 0xf1eee4], [-22.6, 13.4, pi, 0xe7e2d2, 0x9c5b28], [-22.6, 19, 0, 0xb98a55, 0x2c4d78], [11.4, 22, 0, 0xe7e2d2, 0xf1eee4], [11.4, 28, pi, 0xb98a55, 0xb5702f], [3, 24, 0, 0xb98a55, 0xf1eee4], [2.2, -108, 0, 0xe7e2d2, 0x2e5f56], [-2.7, -44.6, 0, 0xb98a55, 0xc7962f], [-2.7, -53.2, 0, 0xb98a55, 0xb8622c]];
function boats() {
  const wood: Piece[] = [], lit: Piece[] = [], paint: Piece[] = [];
  const roofed: [number, number, (x: number, z: number) => Built][] = [[-3.8, -21.9, boathouse], [-15.5, 13.5, boatshop], [-13.4, -53.3, livery], [7.8, 57.3, pavilion], [canopyAt.x, canopyAt.z, canopy], [1.1, -45.5, (x, z) => shelter(x, z, true)], [1.1, -53.7, (x, z) => shelter(x, z, false)], [4.7, -63.5, shed]];
  for (const [x, z, make] of roofed) { const [p, l, q] = make(x, z); wood.push({ x, z, parts: p }); lit.push({ x, z, parts: l }); paint.push({ x, z, parts: q }); }
  // The long float beside the armory, with worn boards and a log of fenders along its edge.
  const f: Parts = [], caps: Parts = [];
  const top: Parts = [block(2.3, .16, 137, -22.7, .56, -78.4, 0x9c8a6c)];
  f.push(block(2.4, .6, 137, -22.7, .14, -78.4, 0x5d5140));
  for (const y of [.02, .24]) for (const s of sides) f.push(plank([-22.7 + s * 1.21, y, -146.9], [-22.7 + s * 1.21, y, -9.9], .03, .035, 0x37302a));
  for (const z of row(9, 128)) for (const s of sides) f.push(post(.17, .17, 3.6, -22.7 + s * 1.35, -1.5, z - 78.4, 0x33302b, 7)), caps.push(post(.18, .02, .24, -22.7 + s * 1.35, 2.1, z - 78.4, 0xe4e1d7, 7));
  for (const z of row(16, 126)) f.push(block(.1, .1, .5, -21.65, .72, z - 74, 0x8d9290));
  wood.push({ x: -20, z: -78, parts: top, wet: true }); paint.push({ x: -20, z: -78, parts: [...f, ...caps], wet: true });
  for (const [x, z] of [[-6.4, -38], [6.6, -13], [6.6, -40], [6.9, -62], [6.9, -98], [-8.9, 3], [-8.9, 25 - 11], [6.4, 15], [-20.4, 23.4 - 1.6], [7.8, 30]]) { const p: Parts = [], l: Parts = []; lampPost(p, l, x, z); paint.push({ x, z, parts: p }); lit.push({ x, z, parts: l }); }
  // Crates with coils of rope. The boards lie a little above the land of the map, so each crate is taller and reaches below them.
  for (const [x, z, c] of [[2.6, -15, 0x8b6a45], [3.4, -33, 0x7d8a86], [5.6, -31, 0xa32c26], [-7.7, -37, 0x8b6a45], [5.2, -55, 0x3f6f8a], [-9.2, -3, 0x8b6a45]]) paint.push({ x, z, parts: [block(.8, .95, .6, x, .175, z, c), dye(new THREE.TorusGeometry(.26, .08, 4, 9).rotateX(pi / 2).translate(x + .1, .73, z), 0xc9b88f)] });
  for (const [x, z, a, inside, outside] of rowed) paint.push({ x, z, parts: put(skiff(inside, outside), a, x, 0, z), wet: true });
  const one = made(sloop(), 'paint'), at = new THREE.InstancedMesh(one.geometry, one.material, moored.length);
  at.name = 'moored'; at.castShadow = at.receiveShadow = true; at.frustumCulled = false;
  moored.forEach((m, i) => at.setColorAt(i, new THREE.Color(m[3])));
  return group(seated(wood, (p) => made(p, 'wood')), seated(paint, (p) => made(p, 'paint')), seated(lit, (p) => lights(p, 0xffca85)), at);
}
function rock(o: THREE.Object3D, time: number, night: number) {
  const at = o.getObjectByName('moored') as THREE.InstancedMesh, wet = (o.userData.wet ?? []) as number[];
  moored.forEach(([x, z, a], i) => {
    spot.position.set(x + .05 * Math.sin(time * .5 + i), (wet[i] ?? 0) + .035 * Math.sin(time * 1.3 + i * 1.9), z); spot.rotation.set(.012 * Math.sin(time * 1.1 + i), a, .035 * Math.sin(time * .95 + i * 2.4), 'YXZ'); spot.scale.setScalar(.92 + .06 * (i * 7 % 4)); spot.updateMatrix(); at.setMatrixAt(i, spot.matrix);
  });
  at.instanceMatrix.needsUpdate = true;
  shine(o, night, 2.2); flood(o, night, 0xffe2c0, .1, 5);
}

export const LAKE_UNION_PARK: Landmark[] = [
  { name: 'Museum of History & Industry', lat: 47.627586, lon: -122.336617, look: 270, clear: 13, spots: [[20.6, -1.2, 4], [24.9, -1.2, 4], [-20.3, -1.4, 4]], build: museum,
    body: [solid, ...sides.flatMap((s) => [rect(2, 5.4, GATE + s * 4.85, -26.2), rect(1.1, 1.4, GATE + s * 1.62, -23)]), rect(2.2, 5.6, LONG / 2 + .5, .2), rect(7.6, .6, -26.4, -25.4), ngon(.95, 8, 0, -9.6, -33.1), rect(1.8, 1.6, 10.7, -33.5), rect(.5, .5, 34, -27), rect(.24, .24, 10.2, -30.4), ...masts.map(([x, z]) => rect(.3, .3, x, z))],
    move: evening },
  { name: 'Historic Ships’ Wharf', lat: 47.6282, lon: -122.33675, look: 0, build: wharf, spots: [[-20.6, 2.5, 9], [-8.1, 2.7, 6], [5.4, 3.9, 6], [16.6, 2, 6], [27.2, 8.7, 6], [36, 9, 5]], move: afloat },
  { name: 'Lake Union Park Bridge', lat: 47.627097, lon: -122.338382, look: 0, build: footbridge, body: [...sides.map((s) => rect(SPAN * 2 - 3, .16, 0, s * 1.98)), ngon(pond.r + .5, 32, 0, pond.x, pond.z)], visit: follow, move: sail },
  { name: 'Center for Wooden Boats', lat: 47.627, lon: -122.33585, look: 0, build: boats, spots: [[-3.8, -21.9, 6], [-15.5, 13.5, 6], [-13.4, -53.4, 5], [7.8, 57.3, 5], [-6.1, 70.1, 3], [2.1, -46.4, 3], [-11.2, -.5, 4], [8.8, 28.9, 4], [8.8, 41.1, 4]],
    body: [...sides.flatMap((s) => [rect(.4, .4, 7.8 + s * 7.8, 55.5), rect(.4, .4, 7.8 + s * 7.8, 59.1)]), ...canopyPosts.map(([x, z]) => rect(.3, .3, x, z)), rect(9.9, 16.1, -3.8, -21.9), rect(6.9, 12.6, -15.5, 14.35), rect(6.8, 3.3, -13.4, -53.3), rect(4, 2.6, 1.1, -47.5), rect(2.4, 5.4, 4.7, -63.5)], move: rock,
    fit(o, land) { settle(o, land); o.userData.wet = moored.map(([x, z]) => level(o, land, x, z, true)); } },
];
