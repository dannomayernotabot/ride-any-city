import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bar, box } from './models';
import { lights, READABLE } from './readable';
import { METAL, NOISE, PAINTED, patch, RUBBER, WEAVE, world } from './materials';

type Side = 1 | -1;
type V = [number, number, number];
const sides = [-1, 1] as const;
const X = 206, Z = 268, hinge = 1090;
const black = 0x171b20, carbon = 0x2a3339, steel = 0x81898a, silver = 0xc4c6c1, ivory = 0xe1dbcb, orange = 0xe85b18;
const RED = 8, WHITE = 9, HOT = 10, COWL = 11, THROAT = 12, FIBRE = 13;

/** Middle of each grip and the way along it towards the little finger. */
export const GRIP = {
  /** Where a grip is when its arm rest is turned up by so much. */
  held: (side: Side, up: number) => GRIP.at(side).sub(BOLT(side)).applyAxisAngle(AXLE, up).add(BOLT(side)),
  at: (side: Side) => new THREE.Vector3(side * 0.264, 1.074, -0.308),
  along: (side: Side) => new THREE.Vector3(side * 0.06, -1, 0.12).normalize(),
};
const AXLE = new THREE.Vector3(1, 0, 0);
/** The bolt that each arm rest turns on, and with it the grip. */
const BOLT = (side: Side) => new THREE.Vector3(side * 0.306, 1.023, 0.034);

// Millimetres on the bench, metres on the rider.
class Bench {
  private parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, colour: number, part = METAL) {
    const n = g.attributes.position.count, c = new THREE.Color(colour), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
    this.parts.push(g);
  }
  turn(x: number, z: number, p: [number, number][], colour: number, part = METAL, n = 36) {
    this.add(new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), n).translate(x, 0, z), colour, part);
  }
  hose(p: V[], r: number, colour = black, part = RUBBER) {
    this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v))), p.length * 3, r, 7), colour, part);
  }
  done() { return mergeGeometries(this.parts)!.scale(0.001, 0.001, 0.001); }
}

/** Connect successive rows of points, going around and then up. */
function rows(p: number[], width: number, wrap = true, normals?: number[]) {
  const idx: number[] = [];
  for (let k = 0; k + width < p.length / 3; k++) {
    const next = (k + 1) % width ? k + 1 : k + 1 - width;
    if (wrap || next > k) idx.push(k, next, k + width, next, next + width, k + width);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  if (normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  else g.computeVertexNormals();
  return g;
}

/** A stamped cover, radiused in plan with a smaller roll around the edges. */
function panel(w: number, h: number, d: number, r: number, bevel: number, x = 0, y = 0, z = 0) {
  const p: number[] = [], normals: number[] = [], n = 16;
  for (const [inset, level, nz] of [[bevel, -d / 2, -1], [0, bevel - d / 2, 0], [0, d / 2 - bevel, 0], [bevel * .3, d / 2 - bevel * .3, .707], [bevel, d / 2, 1]]) {
    for (let i = 0; i < n; i++) {
      const a = (Math.floor(i / 4) + i % 4 / 3) * Math.PI / 2, u = Math.cos(a), v = Math.sin(a), scale = Math.sqrt(1 - nz * nz);
      p.push(x + (i < 4 || i >= 12 ? 1 : -1) * (w / 2 - r) + (r - inset) * u, y + (i < 8 ? 1 : -1) * (h / 2 - r) + (r - inset) * v, z + level);
      normals.push(u * scale, v * scale, nz);
    }
  }
  const g = rows(p, n, true, normals), idx = Array.from(g.index!.array), last = p.length / 3 - n;
  for (let i = 1; i < n - 1; i++) idx.push(0, i + 1, i, last, last + i, last + i + 1);
  g.setIndex(idx); return g;
}

function frame(b: Bench) {
  // A pair of hollow stays with cast saddles for the engines.
  for (const s of sides) {
    b.add(panel(58, 405, 29, 21, 6, s * 87, 1246, 158), black, WEAVE);
    b.add(panel(34, 439, 36, 15, 5, s * 104, 1250, 181), carbon, FIBRE);
    b.add(bar([s * 124, 1047, 181], [s * 124, 1443, 181], 7), silver);
    for (const y of [1110, 1380]) {
      b.add(panel(164, 52, 29, 14, 5, s * 123, y, 190), steel);
      b.add(box(65, 22, 30, s * 122, y, 191), carbon, FIBRE);
    }
  }
  b.add(panel(296, 67, 38, 24, 6, 0, 1064, 171), carbon, FIBRE);
  // Tank, rubber seal and two covers. A carrying handle folded over the filler.
  b.add(panel(189, 405, 123, 39, 15, 0, 1266, 243), 0x39434a, PAINTED);
  b.add(panel(170, 351, 32, 32, 9, 0, 1284, 301), black, RUBBER);
  b.add(panel(162, 88, 33, 26, 10, 0, 1414, 308), ivory, PAINTED);
  b.add(panel(162, 248, 33, 27, 10, 0, 1242, 308), ivory, PAINTED);
  b.add(panel(118, 32, 13, 14, 4, 0, 1416, 326), carbon);
  b.add(panel(86, 12, 7, 5, 2, 0, 1416, 333), 0xef2516, RED);
  b.add(panel(71, 24, 11, 9, 3, 0, 1142, 325), black);
  b.add(panel(48, 8, 6, 3, 1, 0, 1142, 332), ivory, WHITE);
  b.hose([[-68, 1440, 221], [-62, 1481, 221], [-43, 1491, 221], [43, 1491, 221], [62, 1481, 221], [68, 1440, 221]], 8, black, WEAVE);
  b.turn(0, 260, [[28, 1461], [28, 1471], [24, 1474], [0, 1474]], silver, METAL, 18);
  b.add(box(38, 5, 9, 0, 1475, 260), carbon);
}

function fittings(b: Bench) {
  // A recessed level window and the latch beside it.
  b.add(panel(102, 49, 9, 9, 3, 0, 1198, 324), 0x5d6260);
  b.add(panel(95, 42, 7, 7, 2, 0, 1198, 327), carbon, RUBBER);
  b.add(box(51, 18, 3, -14, 1198, 331), black);
  for (let i = 0; i < 5; i++) b.add(box(7, 12, 2, -34 + i * 10, 1198, 333), i === 4 ? 0x384144 : 0xabc3b8, PAINTED);
  b.add(bar([28, 1198, 329], [28, 1198, 334], 14, 14, 14), steel);
  b.add(box(16, 4, 2).rotateZ(.55).translate(28, 1198, 334), black);
  b.add(panel(264, 35, 39, 12, 4, 0, 1298, 299), carbon, FIBRE);
  // Recessed oil cooler, vanes sloping down to keep out rain.
  b.add(panel(115, 108, 11, 16, 3, 0, 1294, 321), carbon);
  b.add(panel(99, 94, 6, 12, 2, 0, 1294, 325), black, RUBBER);
  for (let i = 0; i < 7; i++) b.add(box(i === 0 || i === 6 ? 83 : 94, 6, 10).rotateX(0.55).translate(0, 1257 + i * 12, 330), 0x48545b);
}

function plumbing(b: Bench) {
  for (const s of sides) {
    b.add(box(54, 28, 13, 99 * s, 1298, 318), steel);
    b.add(box(44, 18, 6, 99 * s, 1298, 325), carbon);
    for (const x of [84, 114]) b.add(bar([s * x, 1298, 327], [s * x, 1298, 331], 5, 5, 6), silver);
    // Recessed screws in the panel and a socket in each head.
    for (const y of [1148, 1337, 1416]) {
      b.add(bar([s * 66, y, 324], [s * 66, y, 326], 5.4, 5.4, 10), carbon);
      b.add(bar([s * 66, y, 325], [s * 66, y, 327], 4, 4, 8), silver);
      b.add(bar([s * 66, y, 327], [s * 66, y, 327.5], 1.9, 1.9, 6), black);
    }
    // Fuel hose and control line. The ferrules follow the tangent of the bend.
    for (let i = 0; i < 2; i++) {
      const x = s * (39 + i * 29), y = 1084 + i * 17, r = 7.5 - i * 3;
      const end = s * (185 - 23 * i), high = 1160 + 15 * i, back = 366 - 10 * i;
      b.add(bar([x, y, 280], [x, y, 325], r + 6, r + 6, 6), silver);
      b.add(bar([x, y, 321], [x, y, 338], r + 2), 0x876140);
      b.add(bar([end, high, 331], [end, high, back], r + 6, r + 6, 6), steel);
      b.add(bar([end, high, back - 7], [end, high, back + 5], r + 3), 0x95795a);
      const path = new THREE.CatmullRomCurve3([new THREE.Vector3(x, y, 335), new THREE.Vector3(x + 14 * s, y + 3, 356),
        new THREE.Vector3(s * (109 + 6 * i), 1108 + 31 * i, 377), new THREE.Vector3(end - 23 * s, high - 8, back + 14), new THREE.Vector3(end, high, back)]);
      b.add(new THREE.TubeGeometry(path, 18, r, 8), i ? 0x793d27 : black, i ? RUBBER : WEAVE);
      for (const t of [.14, .55, .88]) b.add(bar(path.getPoint(t - .024).toArray(), path.getPoint(t + .024).toArray(), r + 1.6), silver);
    }
  }
}

function turbine(b: Bench, s: Side) {
  const x = X * s;
  // Low at the back of the intake. The fairing ends in a scallop over the pipe unions.
  const shell = (profile: [number, number, number?][], colour: number, part = METAL) => {
    const p: number[] = [], n = 48;
    for (const [r, y, sweep = 0] of profile) for (let i = 0; i < n; i++) {
      const a = i * 2 * Math.PI / n, u = Math.sin(a), v = Math.cos(a);
      const lift = y > 1400 ? -v * 21 : 31 * (1 - THREE.MathUtils.smoothstep(Math.abs(u), 0, .68));
      p.push(x + r * u, y + sweep * lift, Z + r * v);
    }
    b.add(rows(p, n), colour, part);
  };
  shell([[76, 1124], [88, 1190], [98, 1360], [104, 1443, 1], [102, 1485, 1], [85, 1484, 1], [84, 1410], [0, 1408]], carbon, FIBRE);
  shell([[103, 1467, 1], [108, 1471, 1], [108, 1493, 1], [105, 1501, 1], [98, 1506, 1], [91, 1504, 1], [86, 1498, 1], [83, 1486, 1], [83, 1430]], silver);
  shell([[103, 1442, 1], [108, 1446, 1], [108, 1467, 1], [104, 1468, 1]], 0x354048);
  shell([[103, 1436, 1], [108, 1436, 1], [108, 1442, 1], [103, 1442, 1]], orange, PAINTED);
  shell([[91, 1202, 1], [95, 1205, 1], [106, 1375, .6], [108, 1435, 1], [102, 1435, 1]], ivory, COWL);
  shell([[87, 1188, 1], [94, 1191, 1], [95, 1202, 1], [91, 1203, 1]], steel);
  // The inlet guard spans the fan, with a short spinner under the boss.
  b.turn(x, Z, [[0, 1477], [12, 1477], [13, 1481], [10, 1486], [0, 1488]], carbon, METAL, 16);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + .55;
    b.add(box(5, 7, 77, 0, 0, 47).rotateY(a).translate(x, 1481, Z), steel);
  }
  b.add(bar([x, 1487, Z], [x, 1490, Z], 6, 6, 6), silver);
  // A bolted access strip on the outboard side.
  const on = (g: THREE.BufferGeometry, a: number) => g.rotateY(a * s).translate(x, 0, Z);
  b.add(on(panel(35, 175, 10, 14, 4).rotateX(.065).translate(0, 1316, 100), 1.33), carbon, PAINTED);
  for (const y of [1246, 1386]) b.add(on(bar([0, y, 98], [0, y, 106 + (y - 1316) * .065], 5, 5, 6), 1.33), silver);
  for (let i = 0; i < 4; i++) b.add(on(box(19, 6, 4).translate(0, 1334 + 11 * i, 105 + .68 * i), 1.33), black, RUBBER);
  // The hot section is held by bands and a fork on the swivel axis.
  b.turn(x, Z, [[0, 1073], [64, 1073], [79, 1112], [81, 1135], [87, 1181], [87, 1192]], 0x474643);
  for (const y of [1124, 1144, 1180]) {
    const r = 81 + (y - 1124) * .115;
    b.turn(x, Z, [[r - 2, y], [r + 3, y + 1], [r + 3, y + 8], [r - 2, y + 9]], y === 1144 ? 0x957e60 : steel);
  }
  for (const a of [-1, 1]) {
    b.add(panel(50, 106, 15, 20, 4).rotateY(a * Math.PI / 2).translate(x + a * 81, 1119, Z), steel);
    b.add(bar([x + a * 72, hinge, Z], [x + a * 93, hinge, Z], 19, 19, 16), carbon);
    b.add(bar([x + a * 93, hinge, Z], [x + a * 97, hinge, Z], 12, 12, 6), silver);
  }
}

function rotor() {
  const b = new Bench();
  b.turn(0, 0, [[22, -25], [23, -4], [20, 8], [11, 24], [4, 28], [0, 28]], steel, METAL, 24);
  // Twist from root to tip. Each blade overlaps the next at the root.
  for (let i = 0; i < 17; i++) {
    const p: number[] = [];
    for (let j = 0; j <= 4; j++) for (let k = 0; k <= 3; k++) {
      const t = j / 4, u = 1 - k / 3, a = i * 2 * Math.PI / 17 + .41 * t * t + (.52 - .19 * t) * u, r = 19 + t * 63;
      p.push(r * Math.sin(a), -12 + u * (25 - 9 * t) + u * (1 - u) * 13, r * Math.cos(a));
    }
    b.add(rows(p, 4, false), 0x9ea8af);
  }
  return b.done();
}

function nozzle() {
  const b = new Bench();
  b.turn(0, 0, [[0, -35], [65, -35], [73, -12], [74, 0], [68, 26], [0, 40]], black);
  b.turn(0, 0, [[49, -116], [52, -111], [67, -54], [68, -32], [64, -24]], carbon, HOT);
  b.turn(0, 0, [[0, -46], [36, -48], [42, -73], [47, -115], [51, -116]], black, THROAT);
  b.turn(0, 0, [[67, -56], [71, -54], [71, -47], [67, -44]], silver);
  // Overlapping leaves on the variable area nozzle.
  for (let i = 0; i < 18; i++) {
    const p: number[] = [];
    for (const [y, r] of [[-118, 50], [-115, 54], [-60, 68], [-55, 67]]) {
      for (let k = 0; k < 4; k++) {
        const a = (i + k * .33) * Math.PI / 9, radius = r - (k === 3 ? 1.8 : 0);
        p.push(Math.sin(a) * radius, y + (k === 0 || k === 3 ? .8 : 0), Math.cos(a) * radius);
      }
    }
    b.add(rows(p, 4, false), i % 2 ? 0xb3afb0 : 0xa8a6a0, HOT);
  }
  return b.done();
}

/** Flat webbing with bound edges. The broad face turns to lie against the ribs. */
function strap(path: V[], width: number, depth: number, belt = false, slope = 0) {
  const points = path.map((q) => new THREE.Vector3(...q)), loop = points[0].equals(points[points.length - 1]);
  if (loop) points.pop();
  const p: number[] = [], line = new THREE.CatmullRomCurve3(points, loop), n = path.length * 2;
  for (let i = 0; i <= n; i++) {
    const c = line.getPoint(i / n), t = line.getTangent(i / n);
    const wide = belt ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, slope * THREE.MathUtils.smoothstep(-c.z, 55, 125));
    const out = t.clone().cross(wide).normalize(); wide.crossVectors(out, t);
    for (const [u, v] of [[1, 0], [.91, 1], [-.91, 1], [-1, 0], [-.91, -1], [.91, -1]]) {
      const a = c.clone().addScaledVector(wide, width * u * .5).addScaledVector(out, depth * v * .5);
      p.push(a.x, a.y, a.z);
    }
  }
  return rows(p, 6);
}

function belt(b: Bench) {
  const edge: V[] = [[0, 1040, -177], [85, 1040, -157], [154, 1040, -121], [183, 1044, -73], [199, 1049, 5], [178, 1052, 91], [110, 1052, 146], [0, 1052, 161]];
  const loop: V[] = [...edge, ...edge.slice(0, -1).reverse().map(([x, y, z]): V => [-x, y, z])];
  b.add(strap(loop, 85, 20, true), carbon, WEAVE);
  b.add(strap(loop.map(([x, y, z]) => [x * 1.055, y, z * 1.064]), 49, 7, true), black, WEAVE);
  for (const s of sides) {
    b.add(box(13, 62, 20, s * 63, 1040, -176), 0x43494a, WEAVE);
  }
  b.add(panel(98, 62, 24, 11, 4).rotateY(Math.PI).translate(0, 1040, -195), steel);
  b.add(panel(80, 45, 11, 8, 3).rotateY(Math.PI).translate(0, 1040, -205), black);
  b.add(bar([0, 1040, -209], [0, 1040, -216], 18, 17, 16), silver);
  b.add(box(30, 9, 5, 0, 1040, -216), 0x992514, PAINTED);
  b.add(strap([[-124, 1340, -138], [-60, 1338, -155], [0, 1337, -158], [60, 1338, -155], [124, 1340, -138]], 23, 6, true), black, WEAVE);
  b.add(box(43, 31, 12, -14, 1337, -162), steel);
  b.add(box(32, 20, 6, -14, 1337, -169), black);
  b.add(box(11, 14, 4, -6, 1337, -173), silver);
}

function harness(b: Bench, s: Side) {
  const path: V[] = [[96, 1410, 165], [114, 1493, 113], [127, 1524, 61], [135, 1531, 0], [136, 1513, -68],
    [128, 1440, -95], [116, 1360, -126], [113, 1250, -142], [126, 1130, -141], [143, 1052, -132]];
  const pad = (offset: number): V[] => path.map(([x, y, z]) => [s * x, y + offset * THREE.MathUtils.smoothstep(y, 1460, 1530), z + offset * THREE.MathUtils.clamp(z / 66, -1, 1)]);
  b.add(strap(pad(0).slice(0, 8), 65, 21, false, s * .35), 0x393f42, WEAVE);
  b.add(strap(pad(11), 40, 7, false, s * .35), black, WEAVE);
  const clasp = (g: THREE.BufferGeometry) => g.rotateX(-.1).rotateY(-s * .34).translate(114 * s, 1272, -151);
  b.add(clasp(box(56, 49, 13)), steel);
  b.add(clasp(box(42, 39, 8, 0, 0, -6)), black, WEAVE);
  b.add(clasp(box(53, 9, 9, 0, 2, -10)), silver);
  b.add(clasp(box(35, 4, 3, 0, 2, -15)), carbon);
  // A pair of keepers for the loose ends.
  for (const y of [1370, 1393]) b.add(box(48, 11, 9).rotateY(-s * .33).translate(s * 120, y, -134 + (y - 1370) * .35), 0x4d5456, WEAVE);
  b.add(box(47, 21, 13).rotateY(-s * .33).translate(s * 123, 1161, -154), 0x404447, WEAVE);
}

/** The part of the outrigger that does not move. */
function bracket(b: Bench, s: Side) {
  b.hose([[s * 125, 1055, 169], [s * 210, 1041, 109], [s * 306, 1022, 35]], 16, carbon, FIBRE);
  b.hose([[s * 137, 1048, 170], [s * 200, 1010, 115], [s * 295, 990, 40]], 4);
}
function controls(b: Bench, s: Side) {
  // A hinged outrigger and the padded rest, higher at the elbow.
  const x = 270 * s;
  b.hose([[s * 306, 1023, 34], [s * 317, 1012, -88], [s * 289, 984, -225], [x, 974, -286], [x, 1009, -301]], 16, carbon, FIBRE);
  b.add(bar([s * 281, 1023, 34], [s * 332, 1023, 34], 27, 27, 16), steel);
  b.add(bar([s * 331, 1023, 34], [s * 336, 1023, 34], 14, 14, 8), black);
  const rest = (g: THREE.BufferGeometry) => g.rotateX(-1.36).rotateY(s * .21).translate(s * 330, 1042, -109);
  b.add(rest(panel(74, 194, 20, 24, 6, 0, 0, -10)), steel);
  b.add(rest(panel(84, 198, 27, 29, 10, 0, 0, 9)), black, RUBBER);
  b.hose([[s * 295, 990, 40], [s * 312, 989, -87], [s * 282, 962, -218], [x, 954, -291], [x, 995, -303]], 4);
  b.add(bar([s * 313, 1011, -90], [s * 313, 1009, -101], 20), steel);
  b.add(box(10, 21, 10, s * 312, 997, -94), black, RUBBER);
  b.add(bar([s * 284, 981, -243], [s * 288, 985, -227], 21), silver);
  const at = GRIP.at(s).multiplyScalar(1000), along = GRIP.along(s), p = (k: number) => at.clone().addScaledVector(along, k).toArray();
  b.add(bar(p(-62), p(75), 17, 18, 16), black, RUBBER);
  b.add(bar(p(63), p(86), 23, 22, 16), steel);
  b.add(bar(p(-74), p(-55), 23, 21, 16), carbon);
  b.add(bar(p(-76), p(-73), 18, 18, 16), steel);
  if (s < 0) {
    b.add(bar([-266, 1148, -306], [-250, 1148, -306], 14, 14, 16), black);
    for (let i = -2; i < 3; i++) b.add(box(15, 2, 2, 0, 14, 0).rotateX(i * .38).translate(-258, 1148, -306), steel);
  } else {
    b.add(bar([249, 1138, -328], [271, 1138, -328], 10, 10, 12), silver);
    b.add(bar([260, 1138, -327], [263, 1084, -349], 6, 9), 0x99341a, PAINTED);
  }
}

// Marks on the paint are in millimetres, unrolled around each engine.
const FINISH = /* glsl */ `
  varying float vPart;
  varying vec3 vAt, vOut;
  uniform float uPower;
  float ink(float d, float aa) { return 1. - smoothstep(-aa, aa, d); }
  float plate(vec2 p, vec2 halfSize, float r) {
    vec2 d = abs(p) - halfSize + r;
    return length(max(d, vec2(0.))) + min(max(d.x, d.y), 0.) - r;
  }
  vec3 warning(vec2 p, float aa) {
    vec3 paper = vec3(.76, .71, .58), dark = vec3(.012, .014, .016);
    float x = abs(p.x + 18.), y = p.y;
    float tri = max(x * .87 + y * .5 - 5., -y - 7.);
    vec3 label = mix(paper, dark, ink(tri, aa));
    label = mix(label, vec3(.96,.45,.024), ink(tri + 1.5, aa));
    label = mix(label, dark, ink(min(max(x - 1., abs(y - 1.) - 2.4), length(vec2(x, y + 3.7)) - 1.1), aa));
    float rule = max(abs(p.x - 8.) - 15., abs(y - 5.) - 1.75);
    vec2 lines = abs(vec2(p.x - 7., mod(y, 3.5) - 1.75));
    return mix(label, dark, ink(min(rule, max(max(lines.x - 14. + step(y,-3.5) * 6., lines.y - .8), abs(y + 3.) - 4.)), aa));
  }
`;

function skin(power: THREE.IUniform) {
  return patch(new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1.1 }), 'jetpack',
    ['attribute float part; varying float vPart; varying vec3 vAt, vOut;', 'vPart = part; vAt = position; vOut = normal;'],
    [FINISH, /* glsl */ `
    float sRough = .66, sMetal = 0., part = floor(vPart + .5), gloss = 0.;
    vec3 sGlow = vec3(0.), c = vColor.rgb, p = vAt * 1000., w = abs(vOut);
    vec2 q = w.y > max(w.x, w.z) ? p.xz : w.x > w.z ? p.zy : p.xy;
    float aa = max(.32, .45 * length(fwidth(p))), closeup = 1. - smoothstep(.5, 3., aa);
    float grain = mix(.5, vnoise(q * vec2(.12, 1.65)), closeup), stain = vnoise(q * .049);
    if (part == 3. || part == 10. || part == 12.) {
      sMetal = .84; sRough = .22 + .17 * grain + .06 * stain;
      c *= .77 + grain * .27 + .15 * stain;
      gloss = .18;
      if (part == 10.) {
        // The oxide runs straw, plum, then blue. Carbon builds up at the lip.
        float a = atan(p.x, p.z), u = -p.y + 6. * vnoise(vec2(27. * a, 1.)) + 3. * grain;
        vec3 tint = mix(vec3(.98,.63,.32), vec3(.48,.26,.39), smoothstep(64., 84., u));
        tint = mix(tint, vec3(.2,.39,.8), smoothstep(82., 97., u));
        float soot = smoothstep(95., 122., u + stain * 5.);
        c *= mix(tint, vec3(.075,.069,.061), soot);
        sRough += .39 * soot; gloss *= 1. - soot;
      }
      if (part == 12.) {
        float a = abs(fract(atan(p.x, p.z + .001) * 2.865) - .5);
        sGlow = vec3(.18,.42,1.) * (.12 + uPower * 1.7) * (.38 + .62 * a) * (1. - smoothstep(68., 120., -p.y));
      }
    } else if (part == 11.) {
      // The joint around the removable cowl, fasteners and cooling slots.
      vec2 axis = vec2(abs(p.x) - ${X}., p.z - ${Z}.);
      float a = atan(axis.x, axis.y), x = a * 100., y = p.y;
      float top = 1435. - 21. * cos(a) - y, foot = y - 1205. - 31. * (1. - smoothstep(0., .68, abs(sin(a))));
      float edge = min(top, foot), seam = min(abs(top - 42.), abs(x - 78. - .075 * (y - 1230.)));
      float side = smoothstep(38., 69., abs(x + 9.));
      c *= (.83 + .1 * stain + .07 * grain) * (.99 - .16 * side) * (.7 + .3 * smoothstep(0., 13., edge));
      c *= 1. - .83 * ink(seam - .85, aa);
      float nick = smoothstep(.53, .83, vnoise(q * .61) * .75 + stain * .25);
      float bare = ink(min(edge, seam) - .45 - 1.93 * nick, aa);
      c = mix(c, vec3(.26,.25,.218), bare); sMetal = bare * .86; sRough = .32 + .1 * stain + .12 * bare; gloss = .09;
      vec2 hole = vec2(mod(x + 29., 58.) - 29., min(abs(top - 33.), abs(foot - 11.)));
      float d = length(hole);
      c = mix(c, vec3(.043), ink(d - 3.8, aa));
      c = mix(c, vec3(.28), ink(d - 2.75, aa));
      c = mix(c, vec3(.018), ink(max(abs(hole.x) - .5, d - 2.), aa));
      vec2 slot = vec2(x - 28. - .31 * (y - 1340.), y - 1339.);
      slot.y -= 10. * clamp(floor(slot.y * .1 + .5), -2., 2.);
      float vent = plate(slot, vec2(24., 3.5), 3.);
      c = mix(c, vec3(.97,.92,.82), ink(vent - 1.4, aa));
      c = mix(c, vec3(.021,.028,.033), ink(vent, aa));
      vec2 tag = vec2(x * sign(p.x), y - 1278.);
      float paper = plate(tag, vec2(29., 11.), 1.5);
      c = mix(c, vec3(.06), ink(paper - 1., aa));
      c = mix(c, warning(tag, aa), ink(paper, aa));
    } else if (part == 1.) {
      sRough = .34 + .08 * stain; gloss = .08;
      float wear = smoothstep(.64, .87, stain * .31 + vnoise(q * .62) * .69) * smoothstep(.16, .42, 1. - abs(w.z - .5) * 2.);
      c = mix(c * (.89 + .15 * stain), vec3(.32,.29,.23), wear * .52);
      if (p.z > 320. && abs(p.x) < 85.) {
        float rim = plate(p.xy - vec2(0.,1294.), vec2(58.,55.), 16.);
        c *= .66 + .34 * smoothstep(0., 7., rim);
        c *= .6 + .4 * smoothstep(0., 14., 81. - abs(p.x));
      }
    } else if (part == 8. || part == 9.) {
      sRough = .17;
      sGlow = c * (1. + 7. * uNight) * (1. + .45 * cos(p.x * 1.35) * closeup);
    } else if (part == 13.) {
      vec2 tow = (q.xx + vec2(-q.y,q.y)) * .42;
      float across = mod(floor(tow.x) + floor(tow.y), 2.);
      float strand = sin(mix(tow.x, tow.y, across) * 6.283);
      c *= .96 + .13 * stain + (.27 * strand + .26 * (across - .5)) * closeup;
      sRough = .36 + .1 * across * closeup; gloss = .09;
    } else if (part == 7.) {
      vec2 weave = sin((q.xx + vec2(-q.y,q.y)) * 2.9);
      c *= .87 + .22 * stain + .24 * weave.x * weave.y * closeup; sRough = .72;
    } else c *= .9 + .2 * grain;
    // Light spilling onto the surrounds of the lenses and back up the metal leaves.
    if (uNight > .05) {
      if (p.z > 300. && abs(p.x) < 89.) {
        vec2 d = vec2(max(0., abs(p.x) - 40.), p.y - 1416.);
        sGlow += vec3(.32,.012,.003) * uNight * exp(-length(d) * .083);
        d = vec2(max(0., abs(p.x) - 24.), p.y - 1142.);
        sGlow += vec3(.18,.19,.21) * uNight * exp(-length(d) * .097);
      }
      if (part == 10.) sGlow += vec3(.025,.063,.149) * uPower * uNight * smoothstep(85., 123., -p.y) * (.5 + grain * .55);
      if (p.z > 170. && p.y < 1200. && p.y > 1020.) {
        sGlow += vec3(.01,.025,.068) * uNight * uPower * (1. - smoothstep(1040., 1180., p.y)) * (.3 + .7 * w.y);
      }
    }
    sRough *= 1. - .25 * uWet; diffuseColor.rgb = c;`, /* glsl */ `
    if (gloss > 0.) {
      vec3 v = normalize(vViewPosition), r = normalize((vec4(reflect(-v, normal), 0.) * viewMatrix).xyz);
      sGlow += street_(r) * gloss * (.12 + .88 * pow(1. - clamp(dot(v, normal), 0., 1.), 3.));
    }`], lights, { uPower: power, ...READABLE });
}

// Soft slices facing the eye, even when looking straight into the jet.
function exhaust(power: THREE.IUniform, time: THREE.IUniform, s: Side) {
  const n = 64, g = new THREE.BufferGeometry(), p: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    for (const x of [-1, 1]) for (const y of [-1, 1]) p.push(x, y, (i + 0.5) / n);
    const a = i * 4; idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { power, time, night: world.night, side: { value: s } },
    vertexShader: /* glsl */ `
      uniform float power, time, side, night;
      varying vec2 q; varying float glow, shock, spread;
      void main() {
        float t = position.z, f = time * 76. + side * 11.;
        q = position.xy;
        float wave = .06 * sin(f - 25. * t) + .08 * sin(f * 1.37 - 34. * t);
        float d = t * (.082 + .49 * power) * (1. + .034 * sin(f));
        float cycle = abs(fract(t * 4.6 + .14 + wave * .19) - .5) * 2.;
        shock = smoothstep(.57, 1., power) * (1. - cycle);
        spread = .49 + .63 * shock;
        float r = (.059 + t * t * .06) * (1. + wave);
        vec4 p = modelViewMatrix * vec4(0., -.115 - d, 0., 1.);
        p.xy += q * r + d * t * .014 * vec2(sin(f - 18. * t), cos(.4 * f - 13. * t));
        gl_Position = projectionMatrix * p;
        glow = (.0007 + .178 * power * power + .013 * night + .02 * power)
          * (1. + wave) * pow(1. - t, 1.8);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 q; varying float glow, shock, spread;
      void main() {
        float r = dot(q,q);
        vec3 c = vec3(.14,.39,1.) * exp(-r * 6.);
        c += vec3(.9,.95,1.) * exp(-r * 18. / (spread * spread)) * (.38 + 1.95 * shock * shock);
        c += vec3(1.,.36,.06) * r * exp(-r * 4.) * .78;
        gl_FragColor = vec4(c, glow * (1. - smoothstep(.4,1.,r)));
      }`,
  });
  const jet = new THREE.Mesh(g, m); jet.frustumCulled = false;
  return jet;
}

function dust(time: THREE.IUniform) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time, amount: { value: 0 }, wet: { value: 0 }, sky: world.low, sun: world.sunColour },
    vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying vec2 p; uniform float time, amount, wet; uniform vec3 sky, sun;
      void main() {
        float r = length(p), t = time * (1.85 + wet * .42);
        vec2 flow = p * 3.7 + vec2(.72, -.42) * t;
        float cloud = vnoise(flow) * .65 + vnoise(p * 11. - vec2(t, .3 * t)) * .35;
        float ring = abs(fract(r * (.77 + wet * .28) - t + cloud * .39) - .5);
        float billow = exp(-ring * ring * (21. + wet * 40.)) * cloud;
        vec3 light = sky + sun * 2.3 + vec3(.052,.062,.084);
        vec3 c = mix(vec3(.5,.45,.39), vec3(.82,.93,1.), wet) * light;
        float fade = smoothstep(.08,.54,r) * (1. - smoothstep(.6,2.95,r));
        gl_FragColor = vec4(c, amount * fade * (.1 * cloud + billow * mix(.4, .83, wet)));
      }`,
  });
  const o = new THREE.Mesh(new THREE.CircleGeometry(3, 36).rotateX(-Math.PI / 2).translate(0, 0.026, 0), m);
  o.visible = o.frustumCulled = false; return o;
}

export class Jetpack {
  readonly group = new THREE.Group();
  private power = { value: 0 };
  private time = { value: 0 };
  private wash = dust(this.time);
  readonly dust: THREE.Object3D = this.wash;
  private outlets: THREE.Mesh[] = [];
  private fans: THREE.Mesh[] = [];
  /** The arm rests with the grips, right one last, as in sides. */ private arms: THREE.Mesh[] = [];

  constructor(body: THREE.BufferGeometry, fan: THREE.BufferGeometry, outlet: THREE.BufferGeometry, arms: THREE.BufferGeometry[]) {
    this.group.frustumCulled = false;
    const look = skin(this.power), mesh = (g: THREE.BufferGeometry) => {
      const m = new THREE.Mesh(g, look); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m;
    };
    mesh(body);
    sides.forEach((s, i) => { const a = mesh(arms[i]); a.position.copy(BOLT(s)); this.arms.push(a); });
    for (const s of sides) {
      const a = mesh(fan), b = mesh(outlet);
      a.scale.x = s;
      a.position.set(s * X / 1000, 1.450, Z / 1000); b.position.set(s * X / 1000, hinge / 1000, Z / 1000);
      b.add(exhaust(this.power, this.time, s)); this.fans.push(a); this.outlets.push(b);
    }
  }

  /** Turns an arm rest on its bolt: above zero the grip goes up. */
  hold(side: Side, up: number) { this.arms[sides.indexOf(side)].rotation.x = up; }
  update(dt: number, s: { thrust: number; tilt: number; side: number; height: number; wet: boolean }) {
    this.power.value = s.thrust; this.time.value += dt;
    for (let i = 0; i < 2; i++) {
      this.fans[i].rotation.y += sides[i] * dt * (9 + 43 * s.thrust);
      this.outlets[i].rotation.x = -s.tilt + sides[i] * s.side * 0.12;
    }
    const u = this.wash.material.uniforms;
    u.amount.value = s.thrust * (1 - THREE.MathUtils.smoothstep(s.height, 0, 6));
    u.wet.value = s.wet ? 1 : 0; this.dust.visible = u.amount.value > 0;
  }
  /** Dust alone, where a bicycle has come down hard. */
  puff(dt: number, amount: number) { const u = this.wash.material.uniforms; this.time.value += dt; u.amount.value = amount; u.wet.value = 0; this.dust.visible = amount > 0; }
}

export async function jetpack(rest: () => Promise<void>): Promise<Jetpack> {
  const b = new Bench(); frame(b); await rest();
  fittings(b); plumbing(b); await rest();
  for (const s of sides) { turbine(b, s); await rest(); harness(b, s); bracket(b, s); await rest(); }
  belt(b); await rest();
  const body = b.done(), arms: THREE.BufferGeometry[] = []; await rest();
  for (const s of sides) { const a = new Bench(), o = BOLT(s); controls(a, s); arms.push(a.done().translate(-o.x, -o.y, -o.z)); }
  await rest();
  const fan = rotor(), outlet = nozzle(); await rest();
  return new Jetpack(body, fan, outlet, arms);
}
