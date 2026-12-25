import * as THREE from 'three';
import { hash } from '../../shared/geo';
import { Faces } from './works-geometry';
import { bar, box, dye, group, join, lights, made, prism, rect, rod, shine, type P3, type Parts } from '../kit';
import type { Builder, Place } from '.';
import { LANTERNS, MASTS } from './plan';
import { weld } from './weld';

const pi = Math.PI, zinc = 0xacb6b8, iron = 0x354342, green = 0x275445, red = 0xb63522, stone = 0x968f7e, cream = 0xffefcf;
const block = (p: Parts, c: number, x: number, y: number, z: number, w: number, h: number, d: number) => p.push(dye(box(w, h, d, x, y, z), c));
function moveTo(g: THREE.BufferGeometry, x: number, y: number, z: number, turn = 0) {
  const piece = new THREE.BufferGeometry().copy(g);
  if (turn) piece.rotateY(turn);
  return piece.translate(x, y, z);
}

// The halyards run to both ends of the yard below the national flag.
function* mast(p: Parts, fine: Parts, x: number, y: number, z: number) {
  p.push(dye(rod(0.11, 0.046, 15.9, x, y - 0.1, z, 10), zinc), dye(rod(0.21, 0.135, 0.69, x, y, z), iron));
  p.push(dye(new THREE.SphereGeometry(0.092, 8, 5).translate(x, y + 15.82, z), 0xc69741));
  yield;
  block(p, zinc, x, y + 12.36, z, 4.82, 0.064, 0.065);
  for (const s of [-1, 1]) {
    fine.push(dye(bar([x + s * 0.1, y + 0.97, z], [x + s * 2.29, y + 12.38, z], 0.011, 0.011, 4), 0xc4b793));
    p.push(dye(bar([x, y + 11.74, z], [x + s * 0.66, y + 12.36, z], 0.029, 0.023, 5), zinc));
    for (let i = 0; i < 2; i++) {
      const a = x + s * (2.26 - i * 0.164), top = y + 12.18 - i * 0.86;
      const flag = dye(new THREE.PlaneGeometry(0.82, 0.54, 5), (s < 0 ? [0x11664b, 0xf0af26] : [0xc12f2b, 0x265b85])[i]);
      const pos = flag.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        const u = pos.getX(j) + 0.41, v = pos.getY(j) - 0.27;
        pos.setXYZ(j, a + u + s * v * 0.19, top + v - u * 0.24, z + 0.13 * Math.sin(6.2 * u));
      }
      flag.computeVertexNormals(); p.push(flag);
    }
  }
  yield;
  const cloth: Parts = [], width = 3.04, stripe = 1.6 / 13, columns = 20;
  for (let i = 0; i < 13; i++) {
    const start = i < 7 ? 0.4 : 0;
    cloth.push(dye(new THREE.PlaneGeometry(width * (1 - start), stripe, i < 7 ? 12 : columns).translate(width * (1 + start) / 2, -(i + 0.5) * stripe, 0), i % 2 ? 0xfdf9eb : 0xb32134));
  }
  cloth.push(dye(new THREE.PlaneGeometry(width * 0.4, 7 * stripe, 8).translate(width * 0.2, -3.5 * stripe, 0), 0x213965));
  const dot = dye(new THREE.CircleGeometry(0.03, 5), 0xffffff);
  yield;
  for (let i = 0; i < 9; i++) {
    for (let j = 0; j < 6 - i % 2; j++) for (const s of [-1, 1]) {
      cloth.push(dot.clone().translate((j + 0.5 + i % 2 * 0.5) * width / 15, -(i + 1) * 0.7 * stripe, s * 0.007));
    }
    if (i === 4) yield;
  }
  const flag = made(cloth, 'paint'), pos = flag.geometry.attributes.position, norm = flag.geometry.attributes.normal;
  flag.position.set(x + 0.045, y + 15.59, z);
  // Each dot follows the same two folds as the cloth underneath it.
  const rest = pos.array.slice(), col = new Uint8Array(pos.count), blend = new Float32Array(pos.count), wave = new Float32Array(columns + 1);
  for (let i = 0; i < pos.count; i++) {
    const u = Math.max(0, Math.min(columns, pos.getX(i) * columns / width));
    col[i] = Math.min(columns - 1, Math.floor(u)); blend[i] = u - col[i];
  }
  return { flag, fly(time: number) {
    for (let i = 0; i <= columns; i++) wave[i] = i * (0.014 * Math.sin(i * 0.39 - time * 4.8) + 0.004 * Math.sin(i * 0.66 - time * 7.2));
    const sag = 0.127 + 0.043 * Math.sin(time * 2.3);
    for (let i = 0; i < pos.count; i++) {
      const j = col[i], dz = wave[j + 1] - wave[j], k = i * 3;
      pos.setY(i, rest[k + 1] - rest[k] * sag);
      pos.setZ(i, rest[k + 2] + wave[j] + dz * blend[i]);
      norm.setXYZ(i, -dz * columns / width, 0, 1);
    }
    pos.needsUpdate = norm.needsUpdate = true;
  } };
}

// Slatted seats face the water. Legs reach down through the slope of the lawn.
function bench() {
  const p: Parts = [];
  for (const s of [-1, 1]) {
    block(p, iron, s * 0.72, 0.13, 0, 0.092, 0.56, 0.38);
    block(p, iron, s * 0.72, 0.41, 0, 0.09, 0.072, 0.61);
    p.push(dye(box(0.064, 0.54, 0.074).rotateX(-0.18).translate(s * 0.72, 0.66, -0.263), iron));
    block(p, iron, s * 0.72, 0.68, -0.03, 0.076, 0.049, 0.53);
    block(p, iron, s * 0.72, 0.57, 0.18, 0.052, 0.22, 0.052);
  }
  for (let i = 0; i < 4; i++) block(p, i % 2 ? 0xa36d42 : 0x895738, 0, 0.47, -0.17 + i * 0.136, 1.93, 0.063, 0.118);
  for (let i = 0; i < 3; i++) p.push(dye(box(1.93, 0.112, 0.051).rotateX(-0.18).translate(0, 0.611 + i * 0.14, -0.211 - i * 0.026), 0x935e38));
  return join(p);
}

function* fixtures(p: Parts, fine: Parts, lamps: Parts, concrete: Parts, place: Place) {
  const post: Parts = [], lamp: Parts = [], old: Parts = [];
  post.push(dye(rod(0.108, 0.067, 9.53, 0, -0.22), zinc), dye(rod(0.17, 0.128, 0.56), 0x737977));
  for (const s of [-1, 1]) {
    post.push(dye(bar([0, 9.17, 0], [s * 1.07, 10, 0], 0.048, 0.04, 6), zinc));
    block(post, zinc, s * 1.28, 10, 0, 0.55, 0.084, 0.095);
    block(post, 0x637072, s * 1.62, 9.97, 0, 0.57, 0.128, 0.32);
    block(lamp, cream, s * 1.62, 9.894, 0, 0.47, 0.049, 0.25);
    yield;
  }
  const fork = join(post), light = join(lamp);
  for (const [z, row] of MASTS) {
    for (const x of row) {
      const y = place.ground(x, z);
      p.push(moveTo(fork, x, y, z)); lamps.push(moveTo(light, x, y, z));
    }
    yield;
  }
  old.push(dye(rod(0.21, 0.145, 0.81, 0, -0.23), stone), dye(rod(0.137, 0.076, 3.34, 0, 0.57), 0xb2ab94), dye(rod(0.11, 0.18, 0.17, 0, 3.87), iron));
  const standard = join(old), globe = dye(new THREE.SphereGeometry(0.235, 8, 5).translate(0, 4.22, 0), cream);
  for (const [x, z] of LANTERNS) {
    const y = place.ground(x, z);
    concrete.push(moveTo(standard, x, y, z)); lamps.push(moveTo(globe, x, y, z));
  }
  yield;
  const seat = bench();
  for (const [x, z] of [[-54, -39.8], [-8, -39.8], [14, -39.8], [34, -39.8], [90, -39.8], [-51, -53], [-29, -61], [-9, -53], [20, 107], [-12, 113]])
    p.push(moveTo(seat, x, place.ground(x, z), z, z > 0 ? pi : 0));
  yield;

  const locker: Parts = [], latch: Parts = [], amber = 0xf0a420;
  block(locker, zinc, 0, 0.52, 0, 0.101, 1.1, 0.108);
  block(locker, iron, 0, 0.047, 0, 0.27, 0.099, 0.24);
  block(locker, amber, 0, 1.083, 0, 0.727, 0.48, 0.31);
  locker.push(dye(new THREE.CylinderGeometry(0.364, 0.364, 0.31, 12, 1, false, -pi / 2, pi).rotateX(-pi / 2).translate(0, 1.32, 0), amber));
  block(latch, 0xc97e1b, 0, 0.94, 0, 0.738, 0.026, 0.317);
  block(latch, iron, 0.28, 1.19, 0.166, 0.049, 0.073, 0.027);
  latch.push(dye(new THREE.TorusGeometry(0.159, 0.023, 4, 10).translate(0, 1.285, 0.157), 0xffdea0));
  const casework = join(locker), ring = join(latch);
  yield;
  for (const [z, row, turn] of [[-33.03, [-67, -37, -3, 27, 82, 124, 170, 211], pi], [-6.86, [-44, -11, 29, 85, 137, 171], 0], [1.49, [10, 37], pi], [12.28, [8, 34], 0]] as const) {
    for (const x of row) {
      const y = place.ground(x, z);
      p.push(moveTo(casework, x, y, z, turn)); fine.push(moveTo(ring, x, y, z, turn));
    }
    yield;
  }
}

function* amenities(p: Parts, fine: Parts, concrete: Parts, place: Place) {
  const bin: Parts = [], hose: Parts = [];
  bin.push(dye(rod(0.278, 0.32, 0.79), green), dye(rod(0.322, 0.32, 0.178, 0, 0.79), 0x192723), dye(rod(0.35, 0.243, 0.11, 0, 0.96), 0x346753));
  block(bin, green, 0, 0.88, 0, 0.634, 0.18, 0.123);
  block(hose, zinc, 0, 0.41, 0, 0.105, 0.91, 0.107);
  block(hose, red, 0, 0.98, 0, 0.65, 0.76, 0.31);
  block(hose, 0x842e1e, 0, 0.98, 0.155, 0.53, 0.65, 0.018);
  block(hose, 0xd2442a, 0, 0.98, 0.17, 0.5, 0.62, 0.024);
  block(hose, cream, 0, 1.13, 0.19, 0.27, 0.081, 0.021);
  block(hose, zinc, 0.183, 0.97, 0.19, 0.03, 0.14, 0.048);
  const greenBin = join(bin), boxOfHose = join(hose);
  for (const x of [-58, -32.9, 11, 37, 86, 135]) p.push(moveTo(greenBin, x, place.ground(x, -39.81), -39.81));
  for (const [x, z] of [[-49, -34.32], [37, -33.08], [114, -33.08], [-27, -6.91], [68, -6.71], [152, -6.62]]) p.push(moveTo(boxOfHose, x, place.ground(x, z), z, z < -20 ? pi : 0));
  yield;
  const x = 31, z = -39.83, y = place.ground(x, z);
  concrete.push(dye(rod(0.249, 0.17, 0.85, x, y, z), stone), dye(rod(0.166, 0.32, 0.168, x, y + 0.83, z, 12), 0xada89b));
  p.push(dye(rod(0.28, 0.28, 0.019, x, y + 0.99, z, 12), iron));
  fine.push(dye(bar([x - 0.22, y + 1, z], [x - 0.17, y + 1.09, z], 0.036), zinc));
  const parasol: Parts = [], cart: Parts = [];
  parasol.push(dye(rod(0.225, 0.199, 0.14), iron), dye(rod(0.037, 0.03, 2.86), 0xb59c78), dye(rod(1.48, 0.055, 0.49, 0, 2.31, 0, 10), 0xe9dbb7));
  for (let j = 0; j < 10; j++) {
    const a = j * pi / 5;
    parasol.push(dye(box(0.92, 0.14, 0.025, 0, 2.254, 1.408).rotateY(a + pi / 10), j % 2 ? 0xcfc09c : 0xe4d1a7));
  }
  yield;
  block(cart, iron, 0, 0.29, 0, 1.78, 0.13, 0.81);
  block(cart, 0x8c2923, 0, 0.58, 0, 1.66, 0.52, 0.82);
  cart.push(prism(rect(1.79, 0.931), 0.8, 1.16, red, rect(1.61, 0.69)));
  for (const s of [-1, 1]) {
    block(cart, 0x672724, s * 0.49, 0.605, 0, 0.041, 0.46, 0.85);
    for (const t of [-1, 1]) cart.push(dye(bar([s * 0.67, 0.162, t * 0.366], [s * 0.67, 0.162, t * 0.47], 0.16, 0.16, 9), 0x282e2d));
  }
  block(cart, iron, 0.968, 0.652, 0, 0.055, 0.75, 0.052);
  block(cart, iron, 0.968, 1.009, 0, 0.061, 0.052, 0.55);
  block(cart, iron, 0.89, 0.31, 0, 0.23, 0.071, 0.062);
  for (const [u, v] of [[-5, -40.87], [62, -41.38]]) {
    p.push(moveTo(join(parasol), u, place.ground(u, v), v), moveTo(join(cart), u + 1.56, place.ground(u + 1.56, v), v));
  }
  yield;
  const barrier: Parts = [];
  for (const s of [-1, 1]) {
    block(barrier, iron, s * 0.73, 0.038, 0, 0.17, 0.093, 0.48);
    block(barrier, 0xe05b1a, s * 0.73, 0.53, 0, 0.083, 1.02, 0.084);
  }
  block(barrier, 0xf67720, 0, 0.88, 0, 1.91, 0.224, 0.095);
  block(barrier, 0xe85b15, 0, 0.42, 0, 1.59, 0.106, 0.082);
  for (let i = -2; i <= 2; i++) barrier.push(dye(box(0.132, 0.241, 0.102).rotateZ(-0.41).translate(i * 0.35, 0.88, 0), cream));
  const rail = join(barrier);
  for (const [u, v, a] of [[48.34, 17.1, pi / 2], [49.74, 18.65, 0], [212.38, -37.5, pi / 2], [214, -39.02, 0]]) p.push(moveTo(rail, u, place.ground(u, v), v, a));
}

// A section through a lock as a boat rises to the lake.
function* board(p: Parts, fine: Parts, x: number, y: number, z: number) {
  for (const s of [-1, 1]) block(p, green, x + s * 0.928, y + 0.99, z, 0.105, 2.18, 0.125);
  block(p, green, x, y + 1.48, z, 1.89, 1.088, 0.12);
  block(p, 0xe0d9bb, x, y + 1.48, z + 0.066, 1.72, 0.943, 0.037);
  block(p, 0x344b3c, x, y + 2.078, z, 2.17, 0.086, 0.298);
  yield;
  const front = z + 0.09, water = 0x428199;
  for (let i = 0; i < 2; i++) {
    const h = y + 1.088 + i * 0.43, level = h + 0.1 + i * 0.18;
    block(fine, water, x - 0.61, h + 0.05, front, 0.36, 0.1, 0.012);
    block(fine, water, x + 0.61, h + 0.14, front, 0.36, 0.28, 0.012);
    block(fine, 0x60a8b1, x, (level + h) / 2, front, 0.8, level - h, 0.012);
    for (const s of [-1, 1]) block(fine, iron, x + s * 0.41, h + 0.158, front + 0.002, 0.042, 0.32, 0.016);
    block(fine, red, x, level + 0.027, front, 0.32, 0.05, 0.014);
    block(fine, iron, x - 0.023, level + 0.08, front, 0.149, 0.063, 0.015);
  }
}

// The front of each granite seat stands one step above the grass below it.
export function* terraces(place: Place) {
  for (const z of [-49.8, -56.8, -64.5]) for (const [start, end] of [[-64, -21], [-17, 9], [13, 32]]) {
    const n = Math.round((end - start) / 1.5);
    let joint = start;
    for (let i = 1; i <= n; i++) {
      const a = joint + 0.006, seed = Math.round(z * 10) + start;
      joint = i === n ? end : start + i * (end - start) / n + (hash(i, seed) - 0.5) * 0.22;
      const b = joint - 0.004 - 0.012 * hash(i, seed, 1), front = z + 0.225 + 0.034 * (hash(i, seed, 2) - 0.5);
      yield { a, b, z, front, top: place.land((a + b) / 2, front) + 0.42 };
    }
  }
}

function* grounds(place: Place, wall: Parts) {
  const rock = new Faces(3600), granite = [0x9f998d, 0x97938a, 0xa69d90];
  let n = 0;
  for (const { a, b, front, top } of terraces(place)) {
    const back = front - 0.45, colour = granite[Math.floor(hash(n, 33) * granite.length)];
    const low = Math.min(place.land(a, front), place.land(b, front), place.land(a, back), place.land(b, back)) - 0.16;
    // Split faces, weather-darkened at the foot, with a worn lip along the top.
    const corners = rect(b - a, front - back, (a + b) / 2, (front + back) / 2);
    const rim = corners.map(([x, z], i): P3 => [x, top - 0.016 - 0.027 * hash(n, i), z]);
    const cap = corners.map(([x, z], i): P3 => [x + (x < (a + b) / 2 ? 1 : -1) * (0.012 + hash(i, n) * 0.016), top, z + (i < 2 ? 0.018 : -0.026)]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      rock.quad([rim[j][0], low, rim[j][2]], [rim[i][0], low, rim[i][2]], rim[i], rim[j], 0x635f50, colour);
      rock.quad(rim[j], rim[i], cap[i], cap[j], colour);
    }
    rock.quad(cap[0], cap[3], cap[2], cap[1], colour);
    if (++n % 24 === 0) yield;
  }
  wall.push(rock.geometry('Granite seats'));
  // The retaining wall across the canal follows the slope of Commodore Park.
  for (let x = -23; x < 13; x += 4) {
    const g = box(4, 1.05, 0.36, x + 2, -0.05, 109.7), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + place.land(pos.getX(i), 109.7));
    g.computeVertexNormals(); wall.push(dye(g, stone));
  }
  yield;
}

export const garden: Builder = function* (place) {
  const paint: Parts = [], lamps: Parts = [], wall: Parts = [], fine: Parts = [];
  const { flag, fly } = yield* mast(paint, fine, 52, place.ground(52, -43.6), -43.6);
  yield;
  yield* fixtures(paint, fine, lamps, wall, place);
  yield* amenities(paint, fine, wall, place);
  yield* board(paint, fine, -29.5, place.ground(-29.5, -39.86), -39.86);
  yield* grounds(place, wall);
  const detail = weld(made(fine, 'paint'), 'fine'); yield;
  const object = group(detail, flag, weld(made(wall, 'concrete'), 'concrete')); yield;
  object.add(weld(made(paint, 'paint'), 'steel'), weld(lights(lamps, 0xffd49a), 'lamps'));
  return { object, move(now) {
    detail.visible = now.away < 260;
    if (detail.visible) fly(now.time);
    shine(object, now.night);
    if (now.away < 30) place.solid(52, -43.6, 0.17);
  } };
};
