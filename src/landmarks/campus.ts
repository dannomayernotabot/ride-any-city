import * as THREE from 'three';
import type { Landmark } from './index';
import { bar, box, dye, Facade, flood, group, join, lathe, lights, made, ngon, plate, prism, rect, rod, shine, type P2, type P3, type Parts } from './kit';

const pi = Math.PI, tau = pi * 2, sides = [-1, 1], buff = 0xc9b496, clay = 0x905541, slate = 0x526267, iron = 0x323738;
const row = (n: number, gap: number) => Array.from({ length: n }, (_, i) => gap * (i - (n - 1) / 2));
const cube = box(1, 1, 1).toNonIndexed();
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c = buff) => dye(cube.clone().scale(w, h, d).translate(x, y, z), c);
const beam = (a: P3, b: P3, r: number, c = iron, end = r, n = 5) => dye(bar(a, b, r, end, n), c);
const oval = (x: number, y: number, z: number, w: number, h: number, d: number, c: number) => dye(new THREE.SphereGeometry(1, 9, 6).scale(w, h, d).translate(x, y, z), c);
const face = (p: P2[], z: number, d: number, c: number) => plate(new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y))), d, z, c);
const roof = (w: number, d: number, x: number, y: number, z: number, h: number, c = slate, inset = 0.05) =>
  prism(rect(w, d, x, z), y, y + h, c, rect(Math.max(0.05, w - 2 * inset), 0.08, x, z));
const lit: Landmark['move'] = (o, _, night) => { flood(o, night, 0xffe6bd, 0.43, 45); shine(o, night); };

function steps(p: Parts, x: number, z: number, w: number, n: number) {
  for (let i = 0; i < n; i++) p.push(block(w, 2.15 + i * 0.15, 0.39, x, -0.925 + i * 0.075, z + (i - n + 0.5) * 0.38, 0xa49b90));
}
function doors(p: Parts, x: number, y: number, z: number, w = 2.5) {
  p.push(block(w, 2.9, 0.23, x, y + 1.42, z, 0x382b25));
  for (const s of sides) p.push(block(w * 0.42, 1.54, 0.06, x + s * w / 4, y + 1.86, z - 0.13, 0x223036),
    block(w * 0.42, 0.66, 0.05, x + s * w / 4, y + 0.51, z - 0.13, 0x634437), block(0.05, 0.52, 0.09, x + s * 0.12, y + 1.12, z - 0.2, 0xc29d60));
}

// A pair of circular arcs meeting at the point. The glazing sits behind two orders of moulding.
function lancet(p: Parts, g: Parts, x: number, y: number, z: number, w: number, h: number) {
  const arc = (u: number, v: number, r: number): P2[] => Array.from({ length: 13 }, (_, i) => {
    const a = (i - 6) * pi / 18;
    return [u + Math.sign(a) * r * (2 * Math.cos(pi / 3 - Math.abs(a)) - 1), v + r * 2 * Math.sin(pi / 3 - Math.abs(a))];
  });
  const r = w / 2, v = y + h - 1.732 * r;
  g.push(face([[x - r, y], ...arc(x, v, r), [x + r, y]], z, 0.18, 0x496273));
  for (const [dr, t, d] of [[0, 0.18, 0.38], [0.18, 0.1, 0.56]]) {
    p.push(face([...arc(x, v, r + dr + t), ...arc(x, v, r + dr).reverse()], z - d, d + 0.05, dr ? buff : 0x9d876c));
    for (const s of sides) p.push(block(t, v - y, d + 0.05, x + s * (r + dr + t / 2), (y + v) / 2, z - d / 2 + 0.025, dr ? buff : 0x9d876c));
  }
  for (const dx of row(3, w / 4)) {
    const top = v + (dx ? 0.81 : 0.73) * r;
    p.push(block(0.105, top - y, 0.24, x + dx, (y + top) / 2, z - 0.08));
  }
  for (const s of sides) p.push(beam([x + s * r * 0.47, v + r * 0.79, z - 0.11],
    [x + s * r * 0.27, v + r * 0.9, z - 0.11], 0.083, buff, 0.083, 4));
  for (const s of sides) p.push(face([...arc(x + s * r / 2, v, r / 2), ...arc(x + s * r / 2, v, r / 2 - 0.12).reverse()], z - 0.16, 0.19, buff));
  p.push(dye(new THREE.TorusGeometry(r * 0.32, 0.083, 4, 14).translate(x, v + r * 1.04, z - 0.11), buff),
    block(w + 0.8, 0.26, 0.82, x, y, z - 0.27));
}
const libraryPlan: P2[] = [[-26, -48], [40, -48], [40, -44], [46, -42], [46, -36], [40, -33], [40, 7], [27, 7], [27, 48], [-14, 48], [-14, 13], [-46, -35], [-34, -47]];
function suzzallo() {
  const f = new Facade(), p: Parts = [], b: Parts = [], g: Parts = [], r: Parts = [];
  const annex: P2[] = [[-24, -31], [40, -31], [40, 7], [27, 7], [27, 48], [-14, 48], [-14, 11]];
  f.ring(annex, 0.6, 21, { style: 'loft', colour: 0x835043, floor: 4, bay: 3.5, above: true });
  p.push(prism(annex, -4, 0.65, 0x95897a), prism(annex, 20.9, 21.6, buff));
  const wing: P2[] = [[-46, -35], [-33, -44], [-4, 1], [-4, 7], [-12, 13]];
  f.ring(wing, 1, 22.5, { style: 'brick', colour: clay, bay: 3.3, floor: 4.3, above: true });
  p.push(prism(wing, -4, 1.1, buff), prism(wing, 22.4, 23, buff));
  r.push(roof(58, 16.2, 0, 23, 0, 6, slate, 6).rotateY(-0.98).translate(-24, 0, -16));
  b.push(block(66, 27, 18.7, 7, 13, -38.6, clay));
  r.push(roof(66.5, 19.2, 7, 26.1, -38.6, 7.9, 0x738182, 1.1), block(65, 0.35, 0.48, 7, 34, -38.6, iron));
  p.push(block(66.6, 5, 19.4, 7, -1, -38.6, 0x958b7b));
  for (const y of [1.6, 9.4, 25.1, 26.3]) p.push(block(66.8, 0.48, 19.9, 7, y, -38.6));
  for (const s of sides) {
    const x = 7 + s * 35.3, plan = ngon(4.85, 8, pi / 8, x, -38.5);
    f.ring(plan, 1, 25.6, { style: 'brick', colour: clay, bay: 3.6, floor: 4.7, above: true });
    p.push(prism(plan, -4, 1.1, buff), prism(plan, 25.5, 26.3, buff));
    r.push(prism(plan, 26.3, 31, slate, ngon(0.25, 8, 0, x, -38.5)));
  }
  // Thirteen bays on Red Square. The middle three have doors instead of a low stone apron.
  const bay = 66 / 13;
  for (let i = -6; i <= 6; i++) {
    const x = 7 + i * bay;
    for (const s of sides) {
      p.push(block(0.14, 7.1, 0.57, x + s * 1.6, 14.25, -48.29, 0xb59d7c));
      for (const y of [11, 18.9]) p.push(block(0.42, 0.29, 0.52, x + s * 1.61, y, -48.3));
    }
    lancet(p, g, x, 10.5, -48.06, 3.65, 13.4);
    lancet(p, g, x, 1.45, -48.08, 4.05, 7.25);
    for (const y of [13.3, 16.2, 19.1]) p.push(block(3.76, 0.1, 0.15, x, y, -48.17, iron));
    if (Math.abs(i) <= 1) {
      doors(p, x, 1.2, -48.45, 3.45);
      for (const s of sides) p.push(beam([x + s * 2.48, 8, -49], [x, 10.34, -49], 0.24, buff));
    } else p.push(block(4.55, 1.8, 1, x, 1.84, -48.32));
  }
  // Recessed bronze shields across the heads of the lower windows.
  for (const i of row(13, bay)) {
    const x = 7 + i;
    p.push(face([[x - 0.27, 9.29], [x + 0.27, 9.29], [x + 0.23, 8.9], [x, 8.67], [x - 0.23, 8.9]], -49.08, 0.73, 0x998565));
    for (const s of sides) p.push(block(0.16, 0.24, 0.29, x + 1.01 * s, 5.14, -48.22));
  }
  for (const u of row(14, bay)) {
    const x = u + 7;
    b.push(block(0.94, 27.3, 1.6, x, 12.95, -48.32, 0x784839));
    p.push(block(1.24, 5.5, 2.15, x, 0.25, -48.5), block(0.52, 23, 0.68, x, 14.2, -49.09),
      prism(rect(0.91, 1.1, x, -48.76), 26, 28.9, buff, rect(0.08, 0.08, x, -48.76)));
    for (const y of [3.2, 8, 10.5, 23, 26]) p.push(block(1.04, 0.35, 1.76, x, y, -48.78));
    p.push(beam([x, 8.18, -49.52], [x, 10, -49.52], 0.39, 0xb29f83, 0.24), oval(x, 10.12, -49.54, 0.25, 0.32, 0.25, buff));
  }
  for (const x of row(13, bay)) {
    for (const k of sides) {
      const u = 7 + x + k * 1.02;
      p.push(beam([u, 24.94, -48.69], [u, 26.49, -48.69], 0.135, buff));
      r.push(beam([u, 26.12, -48.2], [u, 34.12, -38.6], 0.052, 0x84908e));
    }
  }
  for (const x of row(12, 5.06)) {
    p.push(block(0.26, 1.2, 0.26, x + 7, 26.8, -48.25), block(0.42, 0.24, 0.42, x + 7, 27.4, -48.25));
    for (const k of [-1, 0, 1]) p.push(block(0.24, 0.72, 0.33, x + 7 + k * 1.22, 25.82, -48.49));
  }
  for (const x of row(7, 4.6)) r.push(block(0.18, 0.42, 37, 6 + x, 21.78, 27, 0x736d66));
  steps(p, 7, -48.4, 16.6, 8);
  return group(f.mesh(), made(b, 'brick'), made(p, 'ashlar'), made(g, 'glass'), made(r, 'slate'));
}

const vents = [rect(4.8, 3.9, -22, -36), rect(2.4, 3.6, -26.4, -33.5), rect(4.4, 3.2, -27.4, -38.2)];
function square() {
  const brick: Parts = [], p: Parts = [], banners: Parts = [];
  // Ground samples from the game every twenty metres, from Kane to Gerberding.
  const levels = [[0.04, 1.05, 1.48, 1.71, 1.92, 1.83], [-0.85, 0.28, 0.76, 1, 1.24, 1.64], [-1.28, -0.16, 0.14, 0.3, 0.59, 1.02],
    [-2.1, -0.51, -0.11, -0.01, 0.26, 0.71], [-3.14, -0.88, -0.23, -0.09, -0.05, 0.03], [-3.81, -1.98, -1.28, -0.68, -0.91, -1.31]];
  function grade(x: number, z: number) {
    const u = (x + 50) / 20, v = (z + 50) / 20, i = Math.min(4, Math.max(0, Math.floor(u))), j = Math.min(4, Math.max(0, Math.floor(v)));
    const along = (k: number) => levels[k][i] * (1 - u + i) + levels[k][i + 1] * (u - i);
    return along(j) * (1 - v + j) + along(j + 1) * (v - j) + 0.19;
  }
  const path = (i: number, j: number): P3 => {
    const x = i * 5 - 50, z = (j / 20) * (82 + 0.055 * x) - 42 + 0.1 * x;
    return [x, grade(x, z), z];
  };
  brick.push(strip(20, i => Array.from({ length: 21 }, (_, j) => path(i, j)), 0x824538));
  for (const s of [0, 20]) for (const cross of [true, false]) brick.push(strip(20, i => {
    const [x, y, z] = cross ? path(i, s) : path(s, i); return [[x, y, z], [x, y - 0.54, z]];
  }, 0x743e31));
  for (let i = 0; i < 3; i++) {
    const h = [42, 37.5, 43.5][i], plan = vents[i];
    brick.push(prism(plan, -2, h, 0x985f45));
    p.push(prism(plan, h, h + 0.13, 0x685c51));
    const x = [-22, -26.4, -27.4][i], z = [-34.025, -31.665, -36.565][i];
    banners.push(block(i ? 1.8 : 2.9, 18, 0.1, x, 15, z, 0x493669));
    for (const y of [6.6, 22.7]) banners.push(block(i ? 1.7 : 2.8, 0.26, 0.12, x, y, z + 0.02, 0xd5ab61));
  }
  // The inverted shaft is torn along the top, with a tiny square of contact at the point.
  const rust = 0x884832, steel: Parts = [], x = 39.8, z = -23.4;
  steel.push(prism(rect(3.2, 3.2, x, z), 0, 2.94, rust, rect(0.09, 0.09, x, z)),
    prism(rect(0.09, 0.09, x, z), 2.93, 3.8, rust, rect(0.94, 0.94, x, z)),
    face([[-0.47, 3.79], [-0.55, 7.62], [-0.36, 7.35], [-0.21, 7.43], [0, 7.14], [0.13, 7.26], [0.26, 7.1], [0.54, 7.49], [0.47, 3.79]], -0.47, 0.94, rust).translate(x, 0, z));
  const lift = grade(x, z);
  for (const part of steel) part.translate(0, lift - 0.1, 0);
  for (const i of row(4, 13)) {
    const u = i - 9, v = 18 + 0.175 * i, h = grade(u, v);
    p.push(block(8.8, 1.4, 5, u, h - 0.44, v, 0x72675c), block(9.35, 0.21, 5.55, u, h + 0.32, v, 0xaa9e8d));
    brick.push(block(8.9, 0.1, 5.1, u, h + 0.42, v, clay));
  }
  for (const cross of [true, false]) for (const k of row(9, 9)) p.push(strip(20, i => {
    const x = cross ? i * 4 - 40 : k, z = cross ? k : i * 3.4 - 34;
    return [[x, grade(x, z) + 0.022, z], [x + (cross ? 0 : 0.13), grade(x, z) + 0.022, z + (cross ? 0.13 : 0)]];
  }, 0x583c2e));
  for (const [u, v] of [[-11, -2], [23, 10], [-29, 17]]) p.push(dye(rod(0.57, 0.57, 0.07, u, grade(u, v) - 0.03, v, 24), 0x584b42));
  const lamps: Parts = [];
  for (const x of [-40, 31]) for (const z of [-22, 24]) {
    lamps.push(dye(rod(0.3, 0.38, 0.86, x, 4.86, z), 0xe1d2af));
    p.push(dye(rod(0.12, 0.085, 7, x, -2, z), iron), dye(rod(0.47, 0.07, 0.44, x, 5.72, z), iron));
  }
  return group(made(brick, 'brick'), made(p, 'concrete'), made(steel, 'copper'), made(banners, 'paint'), lights(lamps, 0xffdb9f));
}

function fountain() {
  const stone: Parts = [], spray: Parts = [], rim = 30.5;
  stone.push(lathe([[31.8, -3], [31.8, 0.28], [31.96, 0.31], [31.96, 0.47], [30.4, 0.47], [30.4, -2]], 0xaca698, 112));
  for (let i = 0; i < 80; i++) stone.push(block(0.04, 0.04, 1.5, 0, 0.462, 31.18, 0x736e64).rotateY(i * tau / 80));
  // Slightly tilted normals give concentric reflections without the lit rooms of architectural glass.
  const water = new THREE.RingGeometry(0.01, rim, 112, 48).rotateX(-pi / 2).translate(0, 0.24, 0);
  const v = water.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i), z = v.getZ(i), r = Math.hypot(x, z);
    v.setY(i, 0.24 + 0.034 * Math.cos(2.54 * r) + 0.022 * Math.sin(1.8 * x + z));
  }
  water.computeVertexNormals();
  const pond = new THREE.Mesh(water, new THREE.MeshStandardMaterial({ color: 0x446b73, roughness: 0.27, metalness: 0.36 }));
  pond.receiveShadow = true;
  const mist: number[] = [];
  for (const r of [3.6, 5.7, 7.66, 8.54, 9.31, 10.1, 11.32]) {
    spray.push(dye(new THREE.TorusGeometry(r, 0.042, 3, 68).rotateX(pi / 2).translate(0, 0.24, 0), 0xcedddc));
  }
  for (const [n, r, h, w] of [[12, 0.28, 26, 1.36], [26, 1.6, 7.4, 6], [36, 3, 3.1, 6.5]]) {
    for (let i = 0; i < n; i++) {
      const a = i * tau / n, height = h * (0.94 + 0.08 * Math.sin(i * 17)), radius = (t: number) => r + w * t;
      const at = (t: number): P3 => [Math.cos(a) * radius(t), 0.23 + 4 * t * (1 - t) * height, Math.sin(a) * radius(t)];
      for (let j = 0; j < 10; j++) spray.push(beam(at(j / 10), at((j + 1) / 10), 0.055 + j * 0.012, j % 2 ? 0xbdd2d3 : 0xe1eeee, 0.085 + j * 0.012, 3));
      for (let j = 0; j < 95; j++) {
        const t = 0.16 + 0.84 * j / 95, [x, y, z] = at(t);
        mist.push(x + t * Math.sin(j * 47 + i) * 2, y + t * Math.cos(j * 12 + i) * 1.6, z + 1.8 * t * Math.cos(j * 23 + i));
      }
    }
  }
  const drops = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(mist, 3)),
    new THREE.PointsMaterial({ color: 0xe6f1ef, size: 0.39, transparent: true, opacity: 0.52, depthWrite: false }));
  const jets = new THREE.Mesh(join(spray), new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xd9f2f6 }));
  jets.material.transparent = true; jets.material.opacity = 0.46; jets.material.depthWrite = false;
  return group(made(stone, 'concrete'), pond, jets, drops);
}

// The long sides of the Quad are on a diagonal, with a break for the cross walk.
const halls = [[-55, 54, 22, 72], [-54.5, -49, 22, 62], [49.5, 45, 22, 71], [50, -43, 21, 67]];
const quadPlan = [...halls.map(([x, z, w, d]) => rect(w, d, x, z)), rect(52, 18, -47, 99)];
function quad() {
  const f = new Facade(), p: Parts = [], b: Parts = [], r: Parts = [], wood: Parts = [];
  for (const [i, [x, z, w, d]] of [...halls, [-47, 99, 52, 18]].entries()) {
    const h = [18, 16, 19, 17, 18][i], plan = rect(w, d, x, z), s = Math.sign(x);
    f.ring(plan, 1, h, { style: 'brick', colour: [clay, 0x965d46, 0x804839, 0x955442, clay][i], floor: 4.3, bay: 3.05, above: true });
    p.push(prism(plan, -6, 1.1, 0x928776), block(w + 0.6, 0.54, d + 0.6, x, h, z), block(w + 0.25, 0.3, d + 0.25, x, 5.2, z));
    if (i === 4) { r.push(roof(w, d, x, h, z, 7, slate, 7)); continue; }
    r.push(roof(d + 0.6, w + 0.6, 0, h, 0, 7.3, slate, 4).rotateY(pi / 2).translate(x, 0, z));
    const side = x - s * w / 2;
    for (const t of row(11, d / 10)) p.push(block(0.85, h + 0.7, 0.47, side, h / 2, z + t), block(1.3, 0.5, 0.84, side, 5.2, z + t));
    for (const t of [-d / 2 + 6, 0, d / 2 - 6]) {
      const u = side - s * 1.3, v = z + t, wide = t ? 10.5 : 12.7, top = h + (t ? 5.4 : 8.1);
      f.ring(rect(5, wide, u, v), 0, h, { style: 'loft', colour: clay, bay: 3.3, floor: 4.2, above: true });
      p.push(block(5, 5, wide, u, -2.45, v, 0x98826a));
      const gable = face([[-wide / 2, h - 0.1], [0, top], [wide / 2, h - 0.1]], -2.5, 10, clay);
      b.push(gable.rotateY(s * pi / 2).translate(u, 0, v));
      for (const k of sides) {
        p.push(beam([u - s * 2.52, h, v + k * wide / 2], [u - s * 2.52, top + 0.1, v], 0.33, buff),
          block(0.72, h + 1, 0.71, u - s * 2.5, h / 2, v + k * wide / 2));
      }
      r.push(roof(wide, 10, 0, h, 2.5, top - h).rotateY(s * pi / 2).translate(u, 0, v));
      p.push(block(0.32, 2.8, 1.6, u - s * 2.55, h + 1.6, v, iron));
      if (!t) {
        const entry: Parts = [];
        doors(entry, 0, 0.59, -2.9, 3.4); steps(entry, 0, -2.9, 5.5, 4);
        entry.push(block(5.1, 1.25, 1, 0, 4, -2.64));
        for (const k of sides) entry.push(block(0.6, 4, 1, k * 2.2, 2, -2.65));
        p.push(join(entry).rotateY(s * pi / 2).translate(u, 0, v));
      }
    }
  }
  for (const s of sides) for (const z of row(6, 29)) {
    const x = s * 9;
    wood.push(dye(rod(0.09, 0.06, 7, x, -3, z, 6), iron), dye(rod(0.29, 0.33, 0.89, x, 4, z, 6), 0xe3d5b2), dye(rod(0.41, 0.06, 0.36, x, 4.89, z, 6), iron));
  }
  return group(f.mesh(), made(p, 'ashlar'), made(r, 'slate'), made(b, 'brick'), made(wood, 'wood'));
}

const dennyPlan: P2[] = [[-23, -16], [-13, -16], [-10, -21], [17, -21], [19, -16], [30, -16], [30, -11], [37, -11], [41, -7], [41, -3], [37, 1], [30, 1], [30, 6], [13, 6], [13, 34], [-5, 34], [-5, 6], [-23, 6], [-23, 1], [-30, 1], [-34, -3], [-34, -7], [-30, -11], [-23, -11]];
function denny() {
  const p: Parts = [], r: Parts = [], f = new Facade(), metal: Parts = [], c = 0xb69f82, copper = 0x52736e;
  for (const [x, z, w, d, h] of [[4, 19, 18, 30, 14], [3.5, -5, 53, 22, 15], [3.5, -13, 25, 10, 18]]) {
    const plan = rect(w, d, x, z);
    f.ring(plan, 1.6, h, { style: 'plaster', colour: c, above: true, bay: 3.2, floor: 4.45 });
    p.push(prism(plan, -4, 1.7, 0x897965), block(w + 0.75, 0.63, d + 0.75, x, h, z), block(w + 0.32, 0.32, d + 0.32, x, 6, z));
    r.push(w > d ? roof(w + 0.9, d + 1, x, h, z, 10, slate, 5) : roof(d + 1, w + 0.9, 0, h, 0, 8, slate, 7).rotateY(pi / 2).translate(x, 0, z));
  }
  for (const s of sides) {
    for (const x of [8, 14, 21]) {
      const u = 3.5 + s * x;
      p.push(block(2.4, 0.29, 0.57, u, 10.42, -16.07), block(2.4, 0.28, 0.53, u, 14.66, -16.1));
    }
    for (const [dx, z, radius, h] of [[31, -5, 6.4, 16], [12, -18, 3.05, 20]]) {
      const x = 3.5 + s * dx, plan = ngon(radius, 16, 0, x, z);
      f.ring(plan, 1.4, h, { style: 'plaster', colour: 0xc5ae90, above: true, bay: 2.7, floor: 4.6 });
      p.push(prism(plan, -4, 1.45, 0x837564));
      for (const y of [1.4, 6, h]) p.push(dye(rod(radius + 0.25, radius + 0.38, 0.48, x, y, z, 24), buff));
      r.push(lathe([[radius + 0.55, h + 0.45], [radius - 0.23, h + 1.1], [radius * 0.42, h + 6.4], [0.14, h + 10.8]], slate, 24).translate(x, 0, z));
      metal.push(dye(rod(0.15, 0.03, 1.86, x, h + 10.7, z), copper));
    }
    for (const t of [17, 23]) {
      const x = 3.5 + s * t;
      p.push(block(4, 3.5, 4, x, 16, -14.2, c), face([[x - 2.4, 17.6], [x, 20.8], [x + 2.4, 17.6]], -16.49, 4, buff),
        block(2.25, 2.45, 0.16, x, 16.43, -16.28, iron), block(0.2, 2.7, 0.23, x, 16.43, -16.39));
      r.push(roof(4.9, 6, x, 17.6, -13.5, 3.4));
    }
    p.push(block(2, 9, 2.4, 3.5 + s * 18.8, 22, -1.6, c), block(2.3, 0.6, 2.7, 3.5 + s * 18.8, 26.3, -1.6));
  }
  for (const s of sides) {
    p.push(beam([3.5, 25.5, -18.93], [3.5 + s * 5.25, 18.96, -18.93], 0.31, buff),
      block(0.42, 13, 0.78, 3.5 + s * 3.72, 12.5, -18.55));
  }
  p.push(dye(new THREE.TorusGeometry(1.28, 0.2, 6, 22).translate(3.5, 21, -18.86), buff), oval(3.5, 21, -18.75, 1.15, 1.15, 0.15, iron));
  steps(p, 3.5, -18.1, 9, 11);
  doors(metal, 3.5, 1.65, -18.2, 4.3);
  p.push(block(8, 15, 1, 3.5, 11.6, -18, c), face([[-1.5, 19], [3.5, 25.4], [8.5, 19]], -18.7, 7, buff));
  for (const s of sides) p.push(dye(rod(0.59, 0.51, 4.7, 3.5 + s * 3, 1, -18.76), buff), block(1.32, 0.6, 1.62, 3.5 + s * 3, 5.65, -18.58));
  for (const x of row(3, 2.14)) for (const y of [8.47, 14.6]) p.push(block(1.46, 3.96, 0.35, 3.5 + x, y, -18.54, iron), block(1.9, 0.26, 0.54, 3.5 + x, y - 2, -18.63));
  p.push(block(8.6, 0.61, 1.7, 3.5, 6, -18.58));
  for (const y of [7.75, 14.1]) p.push(block(6.54, 0.16, 0.34, 3.5, y, -18.78, 0xb09c7b));
  for (const x of row(3, 2.14)) for (const y of [8.47, 14.6]) p.push(block(0.112, 4, 0.29, 3.5 + x, y, -18.77, 0xb09c7b));
  const porch = (r: number): P2[] => row(19, pi / 18).map(a => [3.5 + Math.sin(a) * r, 4.24 + Math.cos(a) * r]);
  p.push(face([...porch(2.52), ...porch(2.19).reverse()], -19.26, 0.84, buff),
    face(porch(2.19), -18.91, 0.42, 0x473931));
  for (const a of row(7, pi / 7)) p.push(beam([3.5, 4.24, -18.98], [3.5 + Math.sin(a) * 2.19, 4.24 + Math.cos(a) * 2.19, -18.98], 0.044, 0xab8963));
  for (const s of sides) {
    const x = 3.5 + s * 3;
    metal.push(block(0.14, 0.15, 0.76, x, 4.3, -19.58, iron), block(0.48, 0.7, 0.48, x, 3.92, -19.87, 0xe6c193),
      prism(rect(0.67, 0.67, x, -19.87), 4.27, 4.61, iron, rect(0.11, 0.11, x, -19.87)));
  }
  // The bell hangs clear of the eight posts under the copper dome.
  const tower = ngon(4.8, 8, pi / 8, 3.5, -7);
  p.push(prism(tower, 21, 27, c), prism(ngon(5.12, 8, pi / 8, 3.5, -7), 26.8, 27.6, buff));
  for (const [x, z] of ngon(4.1, 8, pi / 8, 3.5, -7)) p.push(dye(rod(0.53, 0.46, 4.9, x, 27.5, z), buff));
  metal.push(lathe([[1.52, 28.5], [1, 29], [0.7, 30.5], [0.12, 30.7], [0.12, 32.6]], 0x846037, 18).translate(3.5, 0, -7),
    lathe([[0, 32.2], [5, 32.2], [5, 32.8], [4.3, 33.3], [4, 35], [3.1, 36.5], [1.5, 37.8], [0.74, 38.4], [0.21, 39.2], [0.03, 42]], 0x90573a, 24).translate(3.5, 0, -7));
  return group(f.mesh(), made(p, 'ashlar'), made(r, 'slate'), made(metal, 'copper'));
}

// Sweep a section along a row of frames. Long runs of tiers and girders share the end sections.
function strip(n: number, at: (i: number) => P3[], c: number) {
  const pos: number[] = [];
  let a = at(0);
  for (let i = 1; i <= n; i++) {
    const b = at(i);
    for (let j = 1; j < a.length; j++) pos.push(...a[j - 1], ...b[j - 1], ...a[j], ...b[j - 1], ...b[j], ...a[j]);
    a = b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return dye(g, c);
}
const stadiumPlan: P2[] = [[-109, -36], [-89, -78], [-62, -105], [68, -105], [88, -77], [88, -29], [59, -29], [59, 29], [88, 29], [88, 82], [62, 104], [-67, 104], [-89, 79], [-109, 37]];
function husky() {
  const p: Parts = [], steel: Parts = [], r: Parts = [], field: Parts = [], lamps: Parts = [], f = new Facade(), silver = 0xaaaead, purple = 0x483760;
  field.push(block(124, 0.16, 59, 0, 0.05, 0, 0x46693d));
  for (const x of row(21, 4.572)) field.push(block(0.12, 0.03, 48.8, x, 0.14, 0, 0xece9da));
  for (const s of sides) {
    field.push(block(9.1, 0.06, 48.8, 50.3 * s, 0.14, 0, purple), block(110, 0.07, 0.33, 0, 0.15, s * 24.5, 0xe9e7cf));
    steel.push(beam([s * 56, 0, 0], [s * 55, 3.1, 0], 0.15, 0xdba828), beam([s * 55, 3.1, -2.82], [s * 55, 3.1, 2.82], 0.093, 0xdba828));
    for (const t of sides) steel.push(beam([s * 55, 3, t * 2.82], [s * 55, 12, t * 2.82], 0.09, 0xf6c733));
    // The two decks bow outwards at midfield. The upper tier overhangs the suites.
    const edge = (i: number, d: number, y: number): P3 => [(i - 8) * 10, y, s * (d + 6 * (1 - ((i - 8) / 8) ** 2))];
    for (const [d, y, n, run, rise] of [[25, 1.8, 40, 0.85, 0.395], [49, 25, 44, 0.87, 0.56]]) {
      for (let j = 0; j < n; j++) {
        const z = d + j * run, h = y + j * rise;
        p.push(strip(16, i => [edge(i, z, h - rise - 0.01), edge(i, z, h), edge(i, z + run, h)], j % 9 === 0 ? 0x848689 : j < 17 && y < 3 ? purple : silver));
      }
      p.push(strip(16, i => [edge(i, d, y), edge(i, d, y - 1.5), edge(i, d + n * run, y + n * rise - 2), edge(i, d + n * run, y + n * rise)], 0x606566));
      for (const i of [0, 16]) for (let j = 0; j < n; j++) {
        const z = d + j * run, h = y + j * rise;
        p.push(block(0.46, 2.3, run, 10 * (i - 8), h - 1.13, s * (z + run / 2), 0x8e8a85));
      }
      for (let i = 0; i <= 16; i++) steel.push(beam(edge(i, d, y + 0.3), edge(i, d + n * run, y + n * rise), 0.33, 0xbebdb6));
    }
    const suites = rect(163, 20, 0, s * 66);
    f.ring(suites, 0, 25.4, { style: 'bands', colour: 0x777778, bay: 3.6, floor: 4.9, above: true });
    p.push(prism(suites, -5, 0.24, 0x898888), prism(suites, 25.3, 26.2, silver));
    for (let i = 0; i < 16; i+=2) {
      for (const h of [7, 14, 21]) steel.push(beam(edge(i, 84, h), edge(i + 2, 84, h), 0.34, 0x4f5153));
    }
    const frame = (i: number, z: number, y: number) => edge(i, z, y - 1.7 * Math.abs(i - 8) / 8);
    r.push(strip(16, i => [frame(i, 94, 55.5), frame(i, 94, 57), frame(i, 36, 60), frame(i, 36, 59), frame(i, 94, 55.5)], 0xb4b7b6));
    for (let i = 1; i < 16; i+=2) {
      steel.push(beam(frame(i, 85, 44), frame(i + 1, 85, 28), 0.27, 0x5a5b5b), beam(frame(i + 1, 85, 44), frame(i, 85, 28), 0.27, 0x5a5b5b));
    }
    for (const i of [0, 16]) r.push(strip(8, k => [frame(i, 94 - k * 7.25, 55.5 + k * 0.44), frame(i, 94 - k * 7.25, 57 + k * 0.375)], 0xa5adae));
    for (let j = 1; j < 16; j++) r.push(beam(frame(j, 94, 57.01), frame(j, 36, 60.05), 0.09, 0x777f84));
    for (const d of [41, 58, 73, 88]) {
      steel.push(strip(16, i => [frame(i, d, 55.3 + (94 - d) * 0.06), frame(i, d, 56.3 + (94 - d) * 0.06)], 0x393c40));
    }
    for (let i = 0; i <= 16; i++) {
      const foot = frame(i, 85, -4), knee = frame(i, 85, 46);
      steel.push(beam(foot, knee, 0.82), beam(frame(i, 65, 13), knee, 0.64), beam(knee, frame(i, 94, 56), 0.51),
        beam(knee, frame(i, 36, 59), 0.56), beam(frame(i, 94, 56), frame(i, 36, 59), 0.5));
      for (let j = 0; j < 8; j++) steel.push(beam(frame(i, 85 - j * 6, 46 + j * 1.58), frame(i, 79 - j * 6, 56 + j * 0.37), 0.3));
      if (i) {
        steel.push(beam(frame(i - 1, 85, 3), knee, 0.34), beam(knee, frame(i - 1, 85, 46), 0.48));
        lamps.push(beam(frame(i - 1, 36, 58.8), frame(i, 36, 58.8), 0.34, 0xeee9d4));
      }
    }
  }
  // West end, rounded towards Montlake Boulevard. The lake end stays open.
  for (let j = 0; j < 37; j++) {
    const at = (i: number, t: number, h: number): P3 => [-58 - Math.sin(i * pi / 32) * (7 + t * 0.96), h, Math.cos(i * pi / 32) * (31 + t * 0.8)];
    const y = 2 + j * 0.44;
    p.push(strip(32, i => [at(i, j, y - 0.5), at(i, j, y), at(i, j + 1, y)], j % 7 ? silver : 0x898688));
  }
  f.ring(rect(16, 114, -94, 0), 0, 19, { style: 'glass', colour: 0x5d6875, bay: 3, floor: 5 });
  p.push(block(16, 5, 114, -94, -2, 0, 0x797674), block(17, 1.2, 115, -94, 19, 0, 0xb4afa5));
  for (let i = 0; i < 12; i++) {
    const z = (i - 5.5) * 8;
    steel.push(beam([-104, 6.6, z - 4], [-104, 12, z + 4], 0.19, 0x48464c), beam([-104, 6.6, z + 4], [-104, 12, z - 4], 0.19, 0x48464c));
  }
  for (const z of row(15, 8)) p.push(block(3, 21, 1.35, -103, 9, z, 0xbdb9af));
  steel.push(block(7, 0.57, 98, -105, 6, 0, iron), block(2.1, 12, 28, 73, 17, 0, iron));
  for (const z of sides) steel.push(block(1.5, 15, 1.6, 73, 6, z * 10, iron));
  steel.push(block(0.38, 4.8, 40, -104.62, 18.3, 0, purple));
  const westSign = sign('HUSKY STADIUM', 37, 4.3, -104.85, 18.3, 0).rotateY(pi / 2);
  return group(f.mesh(), made(p, 'concrete'), made(steel, 'paint'), made(r, 'steel'), made(field, 'grass'), lights(lamps, 0xfff0de),
    westSign);
}

// The bridge runs north and south. There are only two houses, on opposite corners.
const houses: P2[] = [[-11.5, -28], [11.5, 28]];
function montlake() {
  const stone: Parts = [], green: Parts = [], roof: Parts = [], glass: Parts = [], lightsOn: Parts = [];
  // Keep the metal deck below both road meshes at the lowest point of the crossing.
  const paint = 0x49574e, deck = 11.06;
  for (const [x, z] of houses) {
    const plan = ngon(2.64, 8, pi / 8, x, z);
    stone.push(prism(plan, -4, deck + 8.4, 0xafa38e));
    for (const y of [4, 9, deck + 0.3, deck + 5.3, deck + 8.6]) stone.push(prism(ngon(2.96, 8, pi / 8, x, z), y - 0.45, y, buff));
    for (let i = 0; i < 8; i++) {
      const a = i * pi / 4;
      for (const [y, h] of [[6.7, 3.4], [deck + 3.1, 3.6], [deck + 6.8, 2.27]]) {
        glass.push(block(1.45, h, 0.12, 0, y, -2.46, 0x39474e).rotateY(a).translate(x, 0, z));
        for (const u of [-0.67, 0, 0.67]) green.push(block(0.09, h, 0.17, u, y, -2.53, paint).rotateY(a).translate(x, 0, z));
      }
      stone.push(block(0.31, 9, 0.51, 0, deck + 4, -2.61).rotateY(a + pi / 8).translate(x, 0, z));
    }
    for (const y of [deck + 0.28, deck + 5.26, deck + 8.65]) stone.push(dye(rod(3.01, 2.9, 0.15, x, y, z, 8), 0xc1b8a4));
    roof.push(dye(rod(0.41, 0.34, 0.85, x, deck + 12.7, z), 0x477669), oval(x, deck + 13.72, z, 0.43, 0.34, 0.43, 0x608677));
    roof.push(lathe([[3.23, deck + 8.55], [2.72, deck + 9], [0.22, deck + 13], [0.08, deck + 14.7]], 0x507b72, 8, pi / 8).translate(x, 0, z));
  }
  for (const s of sides) {
    // A service opening in each abutment under the trunnions.
    const pier = face([[-9.6, -3], [-9.6, deck - 0.9], [9.6, deck - 0.9], [9.6, -3], [6, -3], [6, 1.4], [5.56, 2.6], [4.44, 3.3], [-4.44, 3.3], [-5.56, 2.6], [-6, 1.4], [-6, -3]], 32 * s - 4, 8, 0x90897e);
    stone.push(pier, block(19, 1, 21, 0, deck - 0.55, 39 * s, 0xafa999),
      block(19.65, 0.62, 8.54, 0, deck - 6.69, 32 * s, 0xa9a597));
    for (const k of sides) stone.push(block(3.72, 3.8, 8.27, 7.81 * k, -0.51, 32 * s, 0x435d53),
      block(0.69, deck - 4, 8.58, 8.88 * k, (deck - 2) / 2, 32 * s, 0xb7ad9e));
    green.push(block(5.8, 0.81, 0.12, 0, deck - 1.42, s * 0.26, paint));
    for (const k of [-1, 0, 1]) lightsOn.push(oval(k * 0.46, deck - 1.98, s * 0.29, 0.15, 0.15, 0.15, k === -1 ? 0x9d3321 : iron));
    const x = 9.25 * s, low = (z: number): P3 => [x, deck - 2 - 4.5 * (z / 28) ** 2, z];
    for (let i = -8; i < 8; i++) {
      const z = i * 3.5;
      green.push(beam(low(z), low(z + 3.5), 0.51, paint), beam(low(z), [x, deck - 0.7, z], 0.21, paint),
        beam(low(z), [x, deck - 0.72, z + 3.5], 0.25, paint));
      if (s === 1) green.push(block(18.9, 0.48, 0.4, 0, deck - 0.8, z, paint));
    }
    for (const z of row(19, 3)) green.push(beam([x, deck - 1, z - 1.5], [0, deck - 0.95, z + 1.5], 0.14, paint));
    green.push(block(0.47, 0.95, 56, x, deck - 0.58, 0, paint));
    stone.push(strip(24, i => {
      const z = 4 * (i - 12), h = deck + Math.min(2.5, Math.abs(z) * 0.069);
      return [[x + s * 0.17, deck - 0.53, z], [x + s * 0.17, h, z], [x - s * 0.26, h, z], [x - s * 0.26, deck - 0.53, z]];
    }, 0x8b8b7e));
    for (const y of [0.29, 1.18]) green.push(strip(24, i => {
      const z = 4 * (i - 12), h = deck + y + Math.min(2.5, Math.abs(z) * 0.069);
      return [[x - 0.1, h - 0.09, z], [x - 0.1, h + 0.09, z], [x + 0.1, h + 0.09, z], [x + 0.1, h - 0.09, z], [x - 0.1, h - 0.09, z]];
    }, paint));
    for (const z of row(97, 1)) {
      const h = 1.36 + Math.min(2.5, Math.abs(z) * 0.069);
      green.push(block(0.1, h, 0.1, x, deck + h / 2 - 0.12, z, paint));
    }
    for (const z of [-25, 25]) {
      green.push(block(0.29, 6.6, 0.32, x, deck + 3.2, z, paint), block(0.25, 0.34, 5, x, deck + 6.43, z, paint));
      for (const t of sides) lightsOn.push(oval(x, deck + 6.16, z + t * 2.15, 0.33, 0.39, 0.33, 0xf1e6bd));
    }
  }
  green.push(block(18.5, 0.33, 56, 0, deck - 0.23, 0, 0x4e5350));
  return group(made(stone, 'ashlar'), made(green, 'paint'), made(roof, 'copper'), made(glass, 'glass'), lights(lightsOn, 0xffdea1),
    sign('MONTLAKE BRIDGE', 5.4, 0.75, 0, deck - 1.42, -0.34), sign('MONTLAKE BRIDGE', 5.4, 0.75, 0, deck - 1.42, -0.34).rotateY(pi).translateZ(0.68));
}

function sign(label: string, w: number, h: number, x: number, y: number, z: number) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle='#ede9df'; ctx.textAlign='center'; ctx.font='bold 108px Arial';
  ctx.fillText(label, 512, 102, 998);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, emissive: 0x666156 }));
  mesh.rotation.y = pi; mesh.position.set(x, y, z); return mesh;
}
function burke() {
  const f = new Facade(), wood: Parts = [], p: Parts = [], frame: Parts = [], glass: Parts = [];
  const base = rect(87, 29, 0, -2), top = rect(89, 31, 0, -2.5);
  f.ring(base, 0.2, 5.7, { style: 'glass', colour: 0x62737b, bay: 2.3, floor: 5.5, shop: true });
  p.push(prism(base, -5, 0.3, 0x77736f), prism(top, 5.4, 5.9, iron), prism(top, 17.7, 18.15, iron));
  wood.push(prism(top, 5.85, 17.8, 0x926848));
  for (const s of sides) {
    const z = s * 15.5 - 2.5;
    for (const x of row(89, 1)) {
      const dark = ((x + 44) % 17 < 4 || (x > -9 && x < 7));
      if (dark) {
        glass.push(block(0.99, 11.8, 0.14, x, 11.84, z, 0x425761));
        frame.push(block(0.09, 12, 0.28, x + 0.5, 11.8, z, iron));
      } else {
        wood.push(block(0.94, 11.85, 0.19, x, 11.81, z, [0x966846, 0x90634a, 0x825f48, 0x9b7555][(x + 44) % 4]));
        for (const k of [-0.34, 0, 0.34]) wood.push(block(0.07, 11.8, 0.28, x + k, 11.86, z, 0x795235));
      }
    }
    frame.push(block(89, 0.35, 0.41, 0, 11.3, z, iron), block(89, 0.32, 0.47, 0, 5.86, z, iron));
    for (const x of row(16, 5.6)) frame.push(block(0.3, 6, 0.38, x, 2.55, z - s, iron));
  }
  for (const s of sides) for (const z of row(6, 4.7)) {
    glass.push(block(0.16, 10.65, 2.1, s * 44.5, 11.83, z - 2.5, 0x445961));
    frame.push(block(0.24, 0.28, 2.2, s * 44.5, 11.3, z - 2.5, iron));
  }
  for (const z of [-13, 9]) for (const x of row(5, 13)) {
    frame.push(block(9.1, 0.32, 2.65, x, 18.26, z, 0x454645));
  }
  for (const t of [-1, 1]) {
    const z = t * 15.5 - 2.5;
    for (const x of [-31, 20, 37]) for (const y of row(10, 0.5)) wood.push(block(6.4, 0.47, 0.34, x, 14.7 + y, z, 0x785943));
  }
  for (const x of [-28, 22]) {
    p.push(block(14, 1.5, 2.7, x, -0.22, -20.1, 0x9c9183));
    for (const u of row(9, 1.5)) wood.push(block(1.39, 0.095, 2.75, x + u, 0.55, -20.1, 0x815c43));
  }
  frame.push(block(22, 0.37, 6, -1, 4.42, -19, iron), block(18, 2.8, 0.38, -1, 7.7, -18.17, iron));
  for (const x of [-9, 7]) frame.push(block(0.26, 6, 0.28, x, 1.4, -21, iron));
  for (const x of [-5, 0, 5]) doors(frame, x, 0, -16.68, 3.2);
  return group(f.mesh(), made(p, 'concrete'), made(wood, 'wood'), made(frame, 'paint'), made(glass, 'glass'), sign('BURKE MUSEUM', 15, 2, -1, 7.65, -18.39));
}

function alki() {
  const p: Parts = [], metal: Parts = [], glass: Parts = [], tile: Parts = [], white = 0xdedbd0, red = 0x943e2d;
  p.push(block(8.6, 6.15, 7.3, -1.25, 1.075, 0, white), block(8.82, 2.4, 7.52, -1.25, -0.78, 0, 0x9d9b91));
  tile.push(roof(9.34, 8, -1.25, 4.1, 0, 2.34, red, 2.8), block(4, 0.16, 0.22, -1.25, 6.43, 0, red));
  for (const s of sides) {
    const z = 3.7 * s;
    for (const x of [-4.12, -2, 0.12, 2.07]) {
      glass.push(block(1.12, 1.94, 0.17, x, 2.1, z, 0x5d7481));
      for (const y of [1.12, 2.12, 3.12]) metal.push(block(1.32, 0.09, 0.29, x, y, z, white));
      for (const t of [-0.58, 0, 0.58]) metal.push(block(0.067, 2, 0.26, x + t, 2.1, z, white));
      p.push(block(1.4, 0.16, 0.42, x, 1.02, z, 0xa3a19b));
    }
    p.push(block(9.1, 0.22, 0.32, -1.25, 4.02, s * 3.8, white));
  }
  const x = 3.78, plan = ngon(2.37, 8, pi / 8, x);
  p.push(prism(plan, -2, 7.33, white, ngon(1.94, 8, pi / 8, x)),
    lathe([[1.9, 7.16], [2.23, 7.56], [2.32, 7.56], [2.32, 7.84], [1.35, 7.84], [1.35, 8.5]], white, 8, pi / 8).translate(x, 0, 0));
  glass.push(dye(rod(1.26, 1.26, 1.5, x, 8.43, 0, 12), 0x71858c));
  metal.push(lathe([[1.4, 8.32], [1.4, 8.54], [1.25, 8.54], [1.25, 9.83], [1.58, 9.83], [1.58, 9.99], [0.29, 10.81], [0.29, 11.15], [0, 11.4]], iron, 12).translate(x, 0, 0));
  for (let i = 0; i < 16; i++) {
    const a = i * pi / 8;
    metal.push(block(0.046, 1.04, 0.046, 0, 8.31, 2.08, iron).rotateY(a).translate(x, 0, 0));
    if (!(i % 2)) metal.push(block(0.08, 1.45, 0.08, 0, 9.18, 1.27, iron).rotateY(a).translate(x, 0, 0));
  }
  for (const y of [8.28, 8.81]) metal.push(dye(new THREE.TorusGeometry(2.08, 0.032, 5, 32).rotateX(pi / 2).translate(x, y, 0), iron));
  for (const y of [2.4, 5.5]) glass.push(block(0.69, 1.26, 0.46, x, y, -1.98, 0x3f515c));
  // Red vent caps, rain leaders and a deep hood over the fog-signal room.
  for (const s of sides) {
    p.push(block(0.78, 1.46, 0.87, -3.54, 5.73, 1.3 * s, white));
    tile.push(block(0.98, 0.2, 1.02, -3.54, 6.45, 1.3 * s, red));
    metal.push(dye(rod(0.075, 0.075, 4.2, -5.33, 0, 3.77 * s), 0xaba796),
      beam([-5.55, 2.35, s * 1.18], [-6.42, 3.27, s * 1.18], 0.07, white));
    for (const y of [2.4, 5.5]) p.push(block(0.89, 0.12, 0.52, x, y + s * 0.66, -2.01, white));
  }
  tile.push(block(1.21, 0.16, 2.95, -6.05, 3.32, 0, red));
  const entry: Parts = [];
  doors(entry, 0, 0, -5.57, 2.07); metal.push(join(entry).rotateY(pi / 2));
  for (const s of sides) {
    for (const x of [-5.38, 2.74]) metal.push(block(0.19, 4.03, 0.19, x, 2, s * 3.63, 0xd0cfc1));
    for (const x of [-4.12, -2, 0.12, 2.07]) {
      for (const k of sides) metal.push(block(0.047, 1.98, 0.28, x + 0.28 * k, 2.12, s * 3.69, white));
      metal.push(block(1.45, 0.14, 0.35, x, 3.22, s * 3.72, white));
    }
  }
  for (const y of [8.84, 9.27, 9.68]) metal.push(dye(new THREE.TorusGeometry(1.283, 0.021, 4, 24).rotateX(pi / 2).translate(x, y, 0), iron));
  const lens = lights([oval(0, 9.24, -1.29, 0.48, 0.44, 0.12, 0xffedb9)], 0xfff5cd);
  lens.position.x = x;
  return group(made(p, 'stone'), made(tile, 'tiles'), made(metal, 'paint'), made(glass, 'glass'), lens);
}

function liberty() {
  const plinth: Parts = [], p: Parts = [], bronze = 0x528979, light = 0x739c8b;
  plinth.push(lathe([[3.7, -2], [3.7, 0.08], [0, 0.08]], 0xab7963, 52), block(1.72, 0.19, 1.72, 0, 0.15, 0, 0x918779),
    prism(rect(1.35, 1.35), 0.21, 1.39, 0xb2a89c, rect(1.14, 1.14)), block(1.43, 0.16, 1.43, 0, 1.42, 0, 0xc8bdb0));
  // Radial joints in the pavers and bronze margins to the dedication tablets.
  for (const r of [1.58, 2, 2.46, 2.9, 3.36, 3.68]) plinth.push(dye(new THREE.TorusGeometry(r, 0.013, 4, 64).rotateX(pi / 2).translate(0, 0.081, 0), 0x826954));
  for (let i = 0; i < 36; i++) plinth.push(block(0.012, 0.014, 2.11, 0, 0.082, 2.63, 0x866552).rotateY(i * tau / 36));
  for (let i = 0; i < 4; i++) {
    for (const s of sides) p.push(block(0.02, 0.57, 0.014, s * 0.318, 0.84, -0.67, 0xb29265).rotateY(i * pi / 2),
      block(0.65, 0.02, 0.014, 0, 0.84 + s * 0.28, -0.67, 0xb29265).rotateY(i * pi / 2));
    p.push(block(0.68, 0.61, 0.065, 0, 0.84, -0.633, 0x554a3e).rotateY(i * pi / 2));
    for (const y of row(11, 0.038)) p.push(block(0.48 + 0.046 * Math.sin(y * 91), 0.008, 0.01, 0, 0.84 + y, -0.667, 0x9b8768).rotateY(i * pi / 2));
  }
  p.push(block(0.71, 0.11, 0.66, 0, 1.55, 0, bronze), lathe([[0.324, 1.6], [0.239, 2.09], [0.255, 2.49], [0.201, 2.81], [0.267, 3.01], [0.098, 3.13], [0.084, 3.26]], bronze, 24).scale(1, 1, 0.75),
    oval(0, 3.32, -0.055, 0.139, 0.189, 0.143, light), oval(0, 3.35, 0.046, 0.155, 0.186, 0.155, bronze),
    oval(0, 3.31, -0.183, 0.024, 0.038, 0.038, light));
  for (let j = 0; j < 15; j++) {
    const a = j * tau / 15;
    p.push(beam([0.3 * Math.cos(a), 1.626, 0.224 * Math.sin(a)], [0.227 * Math.cos(a + 0.41), 2.48, 0.16 * Math.sin(a + 0.41)], 0.041, bronze, 0.028));
  }
  for (let i = 0; i < 6; i++) p.push(beam([-0.18, 2.24 + i * 0.097, -0.11], [0.19, 2.64 + i * 0.08, -0.139], 0.036, light, 0.052));
  p.push(beam([0.19, 2.97, 0], [0.36, 3.29, -0.06], 0.162, bronze, 0.095), beam([0.36, 3.26, -0.06], [0.417, 3.69, -0.08], 0.091, light, 0.061),
    oval(0.419, 3.682, -0.075, 0.074, 0.103, 0.081, bronze), beam([-0.22, 2.96, 0], [-0.34, 2.53, -0.064], 0.11, bronze, 0.124),
    beam([-0.34, 2.53, -0.064], [-0.276, 2.7, -0.26], 0.112, bronze, 0.065),
    block(0.26, 0.42, 0.072, 0, 0, 0, 0x436f63).rotateZ(0.27).rotateY(-0.62).translate(-0.25, 2.79, -0.216));
  p.push(lathe([[0.046, 3.53], [0.047, 3.8], [0.117, 3.84], [0.117, 3.91], [0, 3.91]], bronze, 16).translate(0.416, 0, -0.07));
  for (const i of row(7, 0.47)) p.push(beam([0, 3.4, 0], [Math.sin(i) * 0.367, 3.4 + 0.34 * Math.cos(i), 0], 0.044, bronze, 0.003));
  for (const s of sides) p.push(oval(0.052 * s, 3.336, -0.184, 0.025, 0.008, 0.006, 0x344f48),
    beam([0.031 * s, 3.36, -0.188], [0.096 * s, 3.355, -0.158], 0.012, bronze));
  p.push(oval(0, 3.253, -0.178, 0.031, 0.009, 0.008, bronze), dye(rod(0.177, 0.158, 0.041, 0, 3.408, -0.01, 16), light));
  // The curved seat is open towards the water.
  for (const s of sides) {
    const a = s > 0 ? 0.19 : -1.34;
    plinth.push(lathe([[3.51, -1], [3.51, 0.39], [3.45, 0.39], [3.45, 0.53], [4.03, 0.53], [4.03, -1]], 0x978a79, 16, a, 1.15));
    for (const t of [a, a + 1.15]) plinth.push(block(0.05, 1.54, 0.53, 0, -0.24, 3.76, 0x978a79).rotateY(t));
    for (const r of [3.54, 3.72, 3.9]) p.push(lathe([[r - 0.07, 0.53], [r - 0.07, 0.57], [r + 0.07, 0.57], [r + 0.07, 0.53]], 0x755239, 16, a, 1.15));
  }
  for (const k of row(11, 0.38)) {
    p.push(block(0.021, 0.04, 0.029, 0, 3.403, -0.17, 0x2a554e).rotateY(k));
  }
  const flame = lights([lathe([[0.046, 3.9], [0.079, 3.96], [0.058, 4.025], [0.012, 4.11], [0, 4.14]], 0xb9863b, 12).translate(0.416, 0, -0.07)], 0xf6b85a);
  return group(made(plinth, 'stone'), made(p, 'copper'), flame);
}

// Each carriageway is a concrete box, deepest at the two main piers.
function westSeattle() {
  const concrete: Parts = [], road: Parts = [], lamps: Parts = [], rails: Parts = [], c = 0xa69f91;
  // The generated carriageways have different grades. Fit their soffits separately
  // to keep the rideable surfaces and avoid a second, disconnected road in the sky.
  for (const s of sides) {
    const level = (x: number) => s > 0 ? 10.95 - 0.0069 * x : 6.54 - 0.00165 * x;
    const z = s > 0 ? 6.72 : -5.7;
    concrete.push(strip(88, i => {
      const x = (i - 44) * 5, h = level(x), d = 1.68 + (s > 0 ? 3.94 : 2.21) * Math.max(0, 1 - Math.abs(Math.abs(x) - 90) / 90) ** 2;
      return [[x, h, z - 6.25], [x, h - 0.8, z - 6.25], [x, h - 1.5, z - 5.4], [x, h - d, z - 4], [x, h - d, z + 4],
        [x, h - 1.5, z + 5.4], [x, h - 0.8, z + 6.25], [x, h, z + 6.25]];
    }, c));
    road.push(strip(88, i => {
      const x = (i - 44) * 5;
      return [[x, level(x), z - 6.25], [x, level(x), z + 6.25]];
    }, 0x494744));
    const u = z + s * 6.18;
    concrete.push(strip(88, i => {
      const x = (i - 44) * 5, y = level(x);
      return [[x, y - 0.08, u - 0.32], [x, y + 1.12, u - 0.14], [x, y + 1.12, u + 0.14], [x, y - 0.08, u + 0.32]];
    }, 0xbfb9ac));
    for (const x of row(36, 12)) road.push(block(4, 0.035, 0.16, 0, 0, z + s * 2.21, 0xe7e4d9)
      .rotateZ(s > 0 ? -0.0069 : -0.00165).translate(x, level(x) + 0.018, 0));
    for (const x of [-220, 220]) {
      const y = level(x);
      concrete.push(block(0.32, 0.85, 12.48, x, y - 0.42, z, c), block(0.33, 0.88, 8.4, x, y - 1.26, z, c));
    }
    for (const x of [-198, -90, 90, 198]) {
      const top = level(x) - (Math.abs(x) === 90 ? (s > 0 ? 5.38 : 3.68) : 1.58);
      concrete.push(prism(rect(6.3, 8, x, z), -5, top - 1.8, 0x928f89, rect(5.3, 7, x, z)),
        prism(rect(5.32, 7.02, x, z), top - 1.8, top, c, rect(8, 10.5, x, z)), block(9.2, 2.5, 10, x, -1, z, 0x777973));
      for (const k of sides) concrete.push(block(0.5, top + 0.2, 5.9, x + k * 2.77, (top - 3.8) / 2, z, 0x827f79));
    }
    for (const x of [-90, 90]) {
      const y = level(x);
      for (const k of sides) concrete.push(block(2.8, 0.7, 0.35, x, y - 1.57, z + k * 5.35, 0x817e77));
    }
    for (const x of row(12, 38)) {
      const y = level(x);
      rails.push(beam([x, y, z + 6 * s], [x, y + 9.2, z + 6 * s], 0.16, 0x646968, 0.1), beam([x, y + 9.1, z + 6 * s], [x, y + 10.2, z + 3 * s], 0.1, 0x646968));
      lamps.push(block(0.42, 0.16, 1.2, x, y + 10.08, z + 3 * s, 0xeadaaf));
    }
  }
  return group(made(concrete, 'concrete'), made(road, 'stone'), made(rails, 'steel'), lights(lamps, 0xffd696));
}

const pacificPlan: P2[] = [[-71, 19], [-71, -26], [-52, -26], [-52, -21], [-43, -21], [-43, -12], [-40, -12], [-40, -22], [-27, -22], [-27, -12], [-9, -12], [-9, -16], [9, -16], [9, -12], [27, -12], [27, -22], [39, -22], [39, -1], [26, -1], [26, 21], [8, 21], [8, 26], [-8, 26], [-8, 22], [-26, 22], [-26, 24], [-58, 24], [-58, 19]];
// Separate outlines for the low wing and the hospital meet behind the narrow south recess.
const wards: P2[][] = [
  [...pacificPlan.slice(0, 6), [-43, 24], ...pacificPlan.slice(-2)],
  [[-43, -12], ...pacificPlan.slice(6, -2), [-43, 24]],
];
function pacific() {
  const f = new Facade(), b: Parts = [], p: Parts = [], copper: Parts = [], terracotta = 0xb07756;
  f.ring(pacificPlan, 1.2, 8, { style: 'brick', colour: 0x9d5b47, bay: 2.81, floor: 3.6, above: true });
  p.push(prism(pacificPlan, -5, 1.25, 0x948676), prism(pacificPlan, 7.9, 8.3, buff));
  // The hospital rises by floors, first leaving the two end wards behind, then the stair towers.
  for (const [w, d, x, z, y, h] of [[79, 22, 0, -1, 8, 32], [52, 29, 0, 7, 8, 16],
    [31, 24, 0, 14, 16, 32], [13, 21, -33.5, -11.5, 8, 34], [13, 21, 33.5, -11.5, 8, 34], [16, 6, 0, -13, 8, 32],
    [64, 21, 0, -1.5, 32, 40], [53, 19, 0, -4, 40, 48], [25, 18, 0, -4, 48, 52], [16, 19, 0, -4, 52, 63]]) {
    const plan = rect(w, d, x, z);
    f.ring(plan, y, h, { style: 'brick', colour: 0xa35a43, bay: 2.79, floor: 3.92, above: true });
    p.push(block(w + 0.5, 0.63, d + 0.51, x, h, z, 0xc2a98d));

    for (const u of sides) for (const v of sides) b.push(block(0.88, h - y + 1, 0.86, x + u * (w / 2 - 0.37), (h + y + 1) / 2, z + v * (d / 2 - 0.25), terracotta));
  }
  for (const s of sides) {
    for (const x of [7.4, 12, 17.3, 22.9]) b.push(block(0.61, 16, 1.13, s * x, 40, -12.98, terracotta));
    for (const z of [-13.6, 5.6]) for (const x of [2.3, 5, 7.8]) p.push(block(0.7, 14.5, 0.87, s * x, 58.4, z));
    p.push(block(1, 9, 1.8, 4.7 * s, 4.45, -18.15), block(1, 10.3, 1.7, 3.6 * s, 5, -18.45));
    copper.push(block(0.89, 1.3, 1.1, 3.6 * s, 10.5, -18.5, 0x52766d));
  }
  p.push(block(9.3, 3.6, 2, 0, 7.1, -18), block(12, 8.1, 3, 0, 4, -17.45, 0x927d65));
  for (const s of sides) {
    for (const x of [28.1, 32, 36.5]) b.push(block(0.58, 25, 0.51, x * s, 21, -22.12, terracotta));
    for (const y of row(6, 0.48)) p.push(block(0.94, 0.19, 1.3, 5.1 * s, 7.65 + y, -18.54));
    for (const x of [1.25, 3.66, 6.2]) copper.push(block(1.29, 2.67, 0.53, x * s, 61.2, -13.77, 0x405451));
  }
  for (const y of [35.4, 39.92]) p.push(block(64.4, 0.31, 21.37, 0, y, -1.5));
  doors(copper, 0, 0.59, -19.08, 5.9); steps(p, 0, -19.1, 9.5, 4);
  copper.push(block(7.3, 0.51, 3.6, 0, 4.12, -19.8, 0x547068),
    prism(rect(15.9, 18.9, 0, -4), 63.2, 66, 0x4f756a, rect(12.8, 15, 0, -4)), block(8, 2, 10, 0, 66.65, -4, 0x47645d));
  for (const s of sides) {
    for (const x of [2.14, 4.28, 6.42]) p.push(block(0.57, 1.78, 0.51, s * x, 64, -13.31, 0xbd9a79));
    p.push(block(1.2, 2.3, 1.45, s * 7.63, 63.8, -13.03));
    copper.push(block(1.25, 0.38, 1.51, s * 7.63, 65, -13.03, 0x477465));
  }
  for (const s of sides) for (const x of [11.2, 16.7, 22.2]) {
    b.push(block(0.58, 24.16, 0.61, x * s, 20, -12.21, 0xab6649));
    p.push(block(0.88, 0.37, 0.88, x * s, 32.35, -12.21));
  }
  for (const x of [-3, 3]) copper.push(dye(rod(0.1, 0.06, 7, x, 67, -4), iron));
  return group(f.mesh(), made(b, 'brick'), made(p, 'ashlar'), made(copper, 'copper'));
}

const gallery: P2[] = [[-131, 30], [-88, -46], [-36, -47], [-12, -10], [5, -10], [16, 7], [23, 7], [23, 2], [29, 2], [29, 7], [34, 7], [43, -2], [51, -4], [76, -48], [131, -43], [104, 4], [69, 5], [56, 27], [-75, 29]];
function flight() {
  const steel: Parts = [], p: Parts = [], glass: Parts = [], barn: Parts = [], f = new Facade(), frame = 0x9fa7a5, red = 0x992d24;
  const hall: P2[] = [[-131, 30], [-88, -46], [-36, -47], [-12, -10], [-2, 28]];
  const wing: P2[] = [[51, -4], [76, -48], [131, -43], [104, 4], [69, 5], [56, 27], [33, 27], [33, 7]];
  f.ring(wing, 1.1, 15.7, { style: 'bands', colour: 0x888984, bay: 4.6, floor: 5.1, above: true });
  p.push(prism(wing, -3, 1.14, 0x888582), prism(wing, 15.6, 16.4, 0xb1aaa0), prism(hall, -3, 0.86, 0x858480), prism(hall, 23, 24.4, 0xacaaa2));
  f.ring(hall, 0.8, 23.1, { style: 'glass', colour: 0x4f7381, bay: 3.7, floor: 3.38, above: true });
  // The steel grid follows the skew glass walls along East Marginal Way.
  for (let i = 0; i < hall.length; i++) {
    const [x, z] = hall[i], [a, b] = hall[(i + 1) % hall.length], n = Math.ceil(Math.hypot(a - x, b - z) / 3.7);
    for (let j = 0; j < n; j++) {
      const u = x + (a - x) * j / n, v = z + (b - z) * j / n;
      steel.push(block(0.31, 23, 0.31, u, 11.9, v, frame));
      if (j % 4 === 0) steel.push(beam([u, 2, v], [u + (a - x) * 2 / n, 23, v + (b - z) * 2 / n], 0.14, frame));
    }
    for (const y of row(7, 3.38)) steel.push(beam([x, 12 + y, z], [a, 12 + y, b], 0.14, frame, 0.14, 4));
  }
  for (const x of row(6, 8.1)) {
    steel.push(beam([x - 62, 24, -46], [x - 62, 27, -5], 0.49, frame), beam([x - 62, 27, -5], [x - 62, 24, 29], 0.49, frame));
    for (const z of row(11, 5.2)) steel.push(block(0.29, 3.2 - Math.abs(z) * 0.064, 0.31, x - 62, 25 - Math.abs(z) * 0.03, z - 7, frame));
  }
  f.ring(rect(51, 21, 16, 17), 0, 11.5, { style: 'glass', colour: 0x64859a, bay: 2.83, floor: 5.7, above: true });
  p.push(block(51, 3, 21, 16, -1.45, 17, 0x747674), block(52, 1.2, 22, 16, 11.9, 17, 0x979690));
  // The old wooden works, two storeys high, with a monitor along the ridge.
  barn.push(block(20, 1.24, 2.9, 29, 13.61, -29, red), roof(20.6, 3.42, 29, 14.2, -29, 0.67, 0x443e39));
  for (const x of row(9, 2.15)) glass.push(block(1.76, 0.68, 3, x + 29, 13.75, -29, 0x516873));
  f.ring(rect(28, 28, 29, -29), 0.7, 8.2, { style: 'loft', colour: red, bay: 4.1, floor: 3.7, above: true });
  p.push(block(28, 3, 28, 29, -0.75, -29, 0x716a62));
  barn.push(roof(29.2, 29.1, 29, 8.1, -29, 5.8, 0x423b39), block(18, 8.1, 17, 25, 4, -6.5, red), roof(19.3, 18, 25, 8, -6.5, 4.2, 0x453d3a));
  for (const s of sides) {
    barn.push(face([[-14, 8], [14, 8], [0, 13.87]], -0.3, 0.6, red).rotateY(pi / 2).translate(29 + s * 14, 0, -29));
    for (const x of row(8, 4)) barn.push(block(0.24, 8.3, 0.32, x + 29, 4.11, -29 + s * 14, 0x772a21));
  }
  for (const x of row(5, 3.6)) {
    glass.push(block(2.5, 3, 0.45, 25 + x, 5, 2, 0x496574));
    for (const y of [3.45, 5, 6.55]) steel.push(block(2.84, 0.15, 0.52, 25 + x, y, 2, 0xd9d3c2));
  }
  steel.push(block(26, 0.59, 11, 1, 5.4, 1.9, frame), block(26, 3, 0.47, 1, 8.1, 6.22, iron));
  for (const x of [-10, 11]) steel.push(dye(rod(0.35, 0.35, 7.5, x, -2, -2), frame));
  for (const x of [-6, 0, 6]) doors(steel, x, 0, 6.38, 4);
  for (let j = 0; j < 5; j++) {
    const x = 76 + j * 8.2;
    p.push(block(0.65, 16.61, 1.38, x, 8.1, -48 + (x - 76) / 11, 0xb6b1a4));
  }
  for (const x of row(6, 4.2)) steel.push(beam([x + 1, 5.32, 6.5], [x + 1, 5.32, -3.63], 0.16, frame));
  for (const x of row(6, 8.1)) for (let j = 0; j < 12; j++) {
    const a = -43 + 5.7 * j;
    steel.push(beam([x - 62, 24.4, a], [x - 62, 26.9 - 0.066 * Math.abs(a + 1), a + 5.7], 0.12, frame));
  }
  for (const x of row(8, 3.5)) {
    barn.push(block(0.22, 8.23, 0.22, x + 29, 4.1, -43.13, 0xb0977b));
    for (const y of [0.92, 4.4, 8.02]) barn.push(block(3.6, 0.19, 0.26, x + 29, y, -43.12, 0xb0977b));
  }
  // A swept-wing jet on a single inclined pylon.
  const plane: Parts = [], silver = 0xbcc2bf;
  plane.push(lathe([[0, -9], [0.4, -7], [0.92, -4], [1, 2], [0.64, 6], [0.27, 8]], silver, 20).rotateX(pi / 2),
    oval(0, 0.72, -3, 0.63, 0.58, 1.96, 0x29424c), face([[1, 0], [5, 3.7], [6, 3.6], [5.4, 0], [7, -0.3]], -0.12, 0.24, 0x88322a).rotateY(-pi / 2));
  for (const s of sides) plane.push(prism([[0, -2], [s * 7.8, 3.2], [s * 7.6, 4.6], [0, 2.63]], -0.16, 0.16, silver),
    prism([[0, 4.5], [s * 3.7, 7.3], [s * 3.6, 8], [0, 7.1]], 0.05, 0.23, silver),
    dye(rod(0.48, 0.44, 6, 0.96 * s, 0, 0.28, 12), silver).translate(0, -3, 0).rotateX(pi / 2));
  for (const s of sides) plane.push(beam([s * 0.55, 0, 3.8], [s * 1.83, 0.11, 6.4], 0.11, 0x994734),
    beam([s * 7.57, 0, 3.23], [s * 7.57, 0, 4.71], 0.084, 0xb55239));
  steel.push(join(plane).rotateZ(-0.22).rotateX(0.16).rotateY(-0.65).translate(1, 6, -23), beam([0, -2, -21], [1, 6, -23], 0.6, 0x717773, 0.31));
  return group(f.mesh(), made(p, 'concrete'), made(steel, 'paint'), made(glass, 'glass'), made(barn, 'wood'), sign('THE MUSEUM OF FLIGHT', 24, 2.42, 1, 8.06, 5.95));
}

export const CAMPUS: Landmark[] = [
  { name: 'Suzzallo Library', lat: 47.655722, lon: -122.308075, look: 280, clear: 60, body: [libraryPlan], build: suzzallo, move: lit },
  { name: 'Red Square and Broken Obelisk', lat: 47.6559, lon: -122.3095, look: 0, clear: 50, body: [...vents, rect(3.2, 3.2, 39.8, -23.4)], build: square, move: lit },
  { name: 'Drumheller Fountain', lat: 47.653817, lon: -122.307814, look: 335, body: [ngon(31.9, 64)], build: fountain,
    move(o, t, night) {
      o.children[1].rotation.y = t * 0.054;
      const pressure = 0.95 + 0.19 * Math.sin(t * 0.27);
      o.children[2].scale.y = pressure + 0.04 * Math.sin(t * 2);
      o.children[3].scale.y = pressure + 0.045 * Math.sin(t * 2 - 0.2);
      o.children[3].rotation.y = t * 0.45;
      (o.children[2] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.opacity = 0.57 - 0.29 * night;
      flood(o, night, 0xb8e9ff, 0.4);
    } },
  { name: 'The Quad', lat: 47.65725, lon: -122.3072, look: 45, clear: 96, body: quadPlan, build: quad, move: lit },
  { name: 'Denny Hall', lat: 47.658434, lon: -122.308864, look: 136, clear: 23, body: [dennyPlan], build: denny, move: lit },
  { name: 'Husky Stadium', lat: 47.65037, lon: -122.30196, look: 8.6, clear: 89, body: [stadiumPlan], build: husky, move: lit },
  { name: 'Montlake Bridge', lat: 47.647291, lon: -122.30462, look: 0, clear: 37, body: houses.map(([x, z]) => ngon(2.65, 8, pi / 8, x, z)), build: montlake, move: lit },
  { name: 'Burke Museum', lat: 47.660422, lon: -122.311525, look: 271, clear: 25, body: [rect(87, 29, 0, -2)], build: burke, move: lit },
  { name: 'Alki Point Lighthouse', lat: 47.576262, lon: -122.420619, look: 0, clear: 11, body: [rect(8.6, 7.3, -1.25), ngon(2.37, 8, pi / 8, 3.78)], build: alki,
    move(o, t, night) { o.children[4].rotation.y = t * tau / 5; shine(o, night, 6); flood(o, night, 0xffecc9, 0.3); } },
  { name: 'Statue of Liberty at Alki', lat: 47.579361, lon: -122.410639, look: 0, body: [rect(1.72, 1.72)], build: liberty, move: lit },
  { name: 'West Seattle Bridge', lat: 47.571024, lon: -122.35, look: 0, build: westSeattle, move: lit },
  { name: 'Pacific Tower', lat: 47.592853, lon: -122.31601, look: 180, clear: 32, body: wards, build: pacific, move: lit },
  { name: 'Museum of Flight', lat: 47.518429, lon: -122.296686, look: 241.4, clear: 58, body: [gallery, rect(28, 28, 29, -29), rect(18, 17, 25, -6.5)], build: flight, move: lit },
];
