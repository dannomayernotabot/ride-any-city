import * as THREE from 'three';
import { dye, lights, type P3, shine } from '../kit';
import type { Builder, Now } from '.';
import { GUIDES, IDLE, LAKE, LARGE, leafOf, LOW, roundOf, SALT, SMALL, TOP, type Pair } from './plan';
import { bed, Faces, pipe, rail, yellow } from './works-geometry';
import { walls } from './works-walls';
import { weld } from './weld';
import { foam, water } from './works-water';

const deck = TOP + .03, red = 0xff2115, green = 0x17ff78;
const pairs = [LARGE.west, LARGE.east, SMALL.west, SMALL.east, IDLE];

// The steel skin faces the lake. On the low side the exposed webs carry timber rubbing strips.
function* leaves(root: THREE.Group) {
  const f = new Faces(2000), length = leafOf(LARGE.west, 'a', 0).long;
  const course = (y: number, h: number, col: number) => f.box(length / 2, (y + h) / 2, -.16, length, h - y, .135, col);
  course(bed, .65, 0x484737); course(.65, LAKE - 1.6, 0x5a493c); course(LAKE - 1.6, LAKE, 0x43452f);
  course(LAKE, TOP - .86, 0x7d858a);
  for (const x of [.11, length - .11]) f.box(x, (bed + TOP) / 2, .013, .22, TOP - bed, .58, 0x554941);
  f.box(length / 2, deck - .116, 0, length, .16, 1.29, 0x585653);
  for (let y = -.32; y < TOP - .69; y += .86) {
    const col = y < .6 ? 0x8d855f : y < 3 ? 0x655447 : y < LAKE ? 0x4c4f33 : 0x939795;
    f.box(length / 2, y, .06, length - .39, .128, .4, col);
  }
  const far = f.used; yield;
  for (let j = 1; j < 6; j++) {
    const x = j * length / 6;
    f.box(x, 2.82, .11, .13, 6.82, .35, 0x645c50);
    f.box(x, 6.43, 0, .15, .88, .19, 0x7d858a);
  }
  for (const d of [-1, 1]) {
    const x = length / 2;
    f.beam([x - d * (x - .4), .48, .285], [x + d * (x - .4), TOP - 1.41, .285], .065, .215, 0x8b8879);
    rail(f, [0, deck, d * .625], [length, deck, d * .625]);
  }
  for (const y of [.64, LAKE - .18, LAKE + .64]) {
    f.box(length / 2, y, .37, length - .29, .2, .13, y < LAKE ? 0x72613e : 0x99785c);
    for (let j = 0; j <= 6; j++) {
      const x = .26 + j * (length - .52) / 6;
      f.quad([x - .04, y, .442], [x, y - .04, .442], [x + .04, y, .442], [x, y + .04, .442], 0x342e2a);
    }
  }
  for (let i = 0; i < 43; i++) {
    const x = length * i / 43, u = length * (i + 1) / 43;
    f.quad([x, deck, -.65], [x, deck, .65], [u, deck, .65], [u, deck, -.65], [0x938a78, 0x9f9788, 0xa29a88][i % 3]);
  }
  yield;
  // Derivative normals follow the raked and mirrored leaves on both sides of the lock.
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, flatShading: true, metalness: .16, roughness: .59 });
  const gates = new THREE.InstancedMesh(f.geometry('Gates'), m, pairs.length * 2), matrix = new THREE.Matrix4();
  gates.castShadow = gates.receiveShadow = true; gates.boundingSphere = new THREE.Sphere(new THREE.Vector3(62, 2, -12), 140); gates.name = 'Mitres'; root.add(gates);
  // A mitre post is cut parallel to the lock axis when shut. Across the width of the leaf
  // that cut shortens one rail and lengthens the other, differently at each of the ten pivots.
  const hinges = pairs.flatMap((p, i) => (['a', 'b'] as const).map(side => {
    const { u, v, long, yaw } = leafOf(p, side, 0), sign = side === 'a' ? 1 : -1;
    return { i, p, side, u, v, sign, scale: long / length, rake: -sign / Math.tan(yaw), previous: -1 };
  }));
  const near = f.used;
  return (now: Now, close: boolean) => {
    gates.geometry.setDrawRange(0, close ? near : far);
    let changed = false;
    for (let k = 0; k < hinges.length; k++) {
      const h = hinges[k], state = h.i < 2 ? now.large : now.small, open = h.i === 4 ? 1 : h.i % 2 ? state.east : state.west;
      if (h.previous === open) continue;
      h.previous = open; changed = true;
      const { yaw } = leafOf(h.p, h.side, open), c = Math.cos(yaw), s = Math.sin(yaw);
      matrix.set(c * h.scale, 0, c * h.rake - s * h.sign, h.u, 0, 1, 0, 0, s * h.scale, 0, s * h.rake + c * h.sign, h.v, 0, 0, 0, 1);
      gates.setMatrixAt(k, matrix);
    }
    if (changed) gates.instanceMatrix.needsUpdate = true;
  };
}

// The stencils are strokes on the side of the floating timber, in a two by four grid.
const letters: Record<string, string> = {
  W: '04762', A: '4026 13', T: '02 58', C: '2046', H: '04 26 13', Y: '072 78', O: '02640', U: '0462',
  R: '40231 76', L: '046', I: '02 58 46', N: '4062', E: '2046 13', S: '201364',
  1: '158 46', 2: '023146', 3: '0264 73', 4: '013 26', 5: '201364', 6: '204631', 7: '024', 8: '02640 13',
};
function stencil(f: Faces, text: string, x: number, z: number, sign: number, h: number) {
  const cols = [0, 0, 2, 2, 0, 1, 2, 1, 1], rows = [0, 2, 0, 2, 4, 0, 4, 2, 4];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ' ') continue;
    const cx = x + sign * (i - (text.length - 1) / 2) * h * .8;
    for (const path of letters[text[i]].split(' ')) for (let j = 1; j < path.length; j++) {
      const a = +path[j - 1], b = +path[j], dx = cols[b] - cols[a], dy = rows[b] - rows[a], k = .052 * h / Math.hypot(dx, dy);
      const point = (v: number, d: number): P3 => [cx + sign * ((cols[v] - 1) * h / 4 + dy * k * d), .59 + (2 - rows[v]) * h / 4 + dx * k * d, z];
      f.quad(point(a, 1), point(b, 1), point(b, -1), point(a, -1), 0xf6f2df);
    }
  }
}

function* floats(root: THREE.Group) {
  const f = new Faces(2600);
  for (const sign of [1, -1]) {
    const z = (sign > 0 ? SMALL.v0 : SMALL.v1) + sign * .307;
    for (let i = 0; i < 8; i++) {
      const x = 5 + (i + .5) * 35 / 8;
      f.box(x, .27, z, 4.33, 1.26, .3, 0x23272d);
      f.box(x, .86, z, 4.34, .074, .314, 0x4a4d50);
      f.box(x, .16, z, 4.34, .12, .32, 0x363837);
      f.post(x, z, .9, .988, .057, yellow, 6);
      f.box(x, .99, z, .25, .041, .063, 0xecc24e);
      stencil(f, String(i + 1), x, z + sign * .156, sign, .25);
      if (i % 3 === 0 && i < 7) stencil(f, 'WATCH YOUR LINES', x + 1.17, z + sign * .156, sign, .142);
    }
    yield;
  }
  const mesh = f.mesh('paint', 'Floating walls'); mesh.castShadow = false; root.add(mesh);
  return mesh;
}

// The same small lenses serve the shipping signals, the crossing arms and the pier heads.
// The pale streaks through the mitres are lit by the sky.
function controls(root: THREE.Group, fixed: Faces, fine: Faces) {
  const arm = new Faces(100);
  for (let i = 0; i < 8; i++) arm.box((i + .5) * .225, 0, 0, .225, .113, .07, i % 2 ? 0xf6f4e7 : 0xd33224);
  const part = arm.mesh('paint', 'Barriers'), arms = new THREE.InstancedMesh(part.geometry, part.material, pairs.length * 2);
  const bulbs = lights([dye(new THREE.IcosahedronGeometry(1), 0xffffff)], 0xffffff), lens = bulbs.material as THREE.MeshStandardMaterial;
  lens.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb;');
  };
  const lit = new THREE.InstancedMesh(bulbs.geometry, lens, 32), matrix = new THREE.Matrix4(), colour = new THREE.Color();
  lit.userData.lamp = true; lit.name = 'Signals and leaks'; arms.name = part.name;
  lit.frustumCulled = arms.frustumCulled = false; root.add(arms, lit);
  const signal = (p: Pair, east: boolean): P3 => {
    const x = p.a[0] + (east ? 3.1 : -2.6), z = p.a[1] - (east ? 1.16 : 1.02);
    fine.post(x, z, TOP, TOP + 2.5, .065, pipe);
    fine.box(x, TOP + 2.58, z, .26, .93, .45, 0x292e31);
    fine.box(x, TOP + 1.74, z, .09, .41, .54, 0xeeeadd);
    for (const y of [2.39, 2.78]) fine.box(x, TOP + y + .173, z, .63, .036, .414, 0x25292b);
    return [x, TOP + 2.58, z];
  };
  const heads = pairs.slice(0, 4).map((p, i) => signal(p, !!(i % 2)));
  const ends = pairs.flatMap((p, i) => [p.a, p.b].map(([x, z], side): P3 => {
    const sign = side ? -1 : 1, d = i < 2 ? .66 : i === 4 ? .86 : .49;
    fixed.box(x, (TOP + bed) / 2, z - sign * d / 2, .55, TOP - bed, d + .37, 0x544e43);
    fixed.box(x, TOP - .074, z - sign * (d + .42) / 2, 1.84, .175, d + .97, 0x918a7c);
    const px = x - .916, pz = z - sign * (d + .42);
    fine.post(px, pz, TOP, TOP + 1.23, .078, 0x555554, 6);
    fine.post(px, pz, TOP + 1.11, TOP + 1.2, .095, pipe, 6, .095, true);
    return [px, TOP + .97, pz];
  }));
  let n = 0;
  const lamp = (x: number, y: number, z: number, w: number, h: number, d: number, col: number, drift = 0) => {
    matrix.set(w, drift, 0, x, 0, h, 0, y, 0, 0, d, z, 0, 0, 0, 1);
    lit.setMatrixAt(n, matrix); lit.setColorAt(n++, colour.setHex(col));
  };
  return (now: Now) => {
    n = 0;
    shine(lit, now.night, 1.3); lens.emissiveIntensity += 1.32;
    for (let i = 0; i < pairs.length; i++) {
      const l = i < 2 ? LARGE : SMALL, state = now[l.name], p = pairs[i], east = i % 2, open = east ? state.east : state.west;
      const round = roundOf(l), since = (state.clock + east * round / 2) % round;
      const lifted = Math.min(1, (round - since - 1.25) / 2, (since - 2 * l.swing - l.stay) / 1.7);
      const angle = open || i === 4 ? 0 : Math.max(0, lifted) * 1.52;
      for (let k = i * 2; k < i * 2 + 2; k++) {
        const [x, y, z] = ends[k];
        matrix.makeRotationZ(angle).setPosition(x, y, z); arms.setMatrixAt(k, matrix);
        lamp(x, y + .33, z, .113, .13, .113, angle < 1.5 ? red : 0x641e15);
      }
      if (i === 4) continue;
      const [x, y, z] = heads[i], go = east ? state.goEast : state.goWest;
      lamp(x, y + .2, z, .22, .156, .156, go ? 0x43150e : red);
      lamp(x, y - .19, z, .22, .156, .156, go ? green : 0x102d25);
      const low = east ? state.level : SALT, high = east ? LAKE : state.level, head = high - low;
      if (head > .05 && !open) for (let j = -1; j <= 1; j++) {
        const width = .035 + .011 * Math.sin(17 * now.time + j);
        lamp(p.tip[0] - .515, (low + high) / 2, p.tip[1] + j * .047, width, head * .61, width, 0xbdd9db, .235 + .05 * j);
      }
    }
    for (let i = 0; i < GUIDES.length; i++) {
      const path = GUIDES[i];
      lamp(path[path.length - 2], (i ? LAKE + 1.6 : LOW) + 2.64, path[path.length - 1], .17, .26, .17, 0xffd895);
    }
    arms.instanceMatrix.needsUpdate = lit.instanceMatrix.needsUpdate = lit.instanceColor!.needsUpdate = true;
    lit.count = n;
  };
}

export const works: Builder = function* (site) {
  const object = new THREE.Group(), detail = new THREE.Group(), fixed = new Faces(26000), fine = new Faces(34000);
  object.add(detail);
  yield;
  const levels = water(object); yield;
  const bubbles = foam(detail); yield;
  const gates = yield* leaves(object); yield;
  const pontoons = yield* floats(detail); yield;
  const signals = controls(detail, fixed, fine); yield;
  yield* walls(fixed, fine, site);
  object.add(weld(fixed.mesh('concrete', 'Quays'), 'concrete')); yield;
  detail.add(weld(fine.mesh('paint', 'Quay fittings'), 'fine'));
  return { object, move(now) {
    const close = now.away <= 260;
    levels(now); gates(now, close);
    detail.visible = close;
    if (!close) return;
    pontoons.position.y = now.small.level + .02;
    signals(now); bubbles(now);
  } };
};
