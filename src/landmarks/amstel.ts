import * as THREE from 'three';
import type { Landmark } from './index';
import { bar, box, copies, dye, Facade, flood, group, join, lathe, lights, made, ngon, type P2, type P3, type Parts, plate, prism, rect, rod, shine } from './kit';

const pi = Math.PI, both = [-1, 1], brick = 0x9b5141, cream = 0xd3bd98, buff = 0xb79b79, slate = 0x46505a, iron = 0x283339, gilt = 0xe4b650;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c = cream) => dye(box(w, h, d, x, y, z), c);
const beam = (a: P3, b: P3, r: number, c: number, end = r) => dye(bar(a, b, r, end, 6), c);
const row = (n: number, span: number) => Array.from({ length: n }, (_, i) => span * (i / (n - 1) - 0.5));
const shape = (p: P2[]) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
const ball = (r: number, x: number, y: number, z: number, c: number) => dye(new THREE.SphereGeometry(r, 8, 5).translate(x, y, z), c);
const disk = (r: number, x: number, y: number, z: number, c: number) => dye(new THREE.CircleGeometry(r, 32).rotateY(pi).translate(x, y, z), c);
const turn = (n: number) => Array.from({ length: n }, (_, i) => ({ turn: 2 * pi * i / n }));
const hip = (x: number, z: number, w: number, d: number, y: number, top: number, a: number, b: number, c = slate) =>
  prism(rect(w, d, x, z), y, top, c, rect(a, b, x, z));
const arc = (r: number, y: number, n = 12): P2[] => row(n + 1, pi).map(t => [Math.sin(t) * r, y + Math.cos(t) * r]);
function arch(r: number, y: number, t: number, z: number, d: number, c = cream) {
  return plate(shape([...arc(r, y), ...arc(r + t, y).reverse()]), d, z, c);
}
function windowHead(r: number, y: number, sill: number, z: number, c: number) {
  return plate(shape([[-r, sill], ...arc(r, y), [r, sill]]), 0.13, z, c);
}
function finial(x: number, y: number, z: number, h: number) {
  return lathe([[0.09, 0], [0.09, 0.17], [0.045, 0.23], [0.045, 0.4], [0.08, 0.47], [0.05, 0.54], [0.022, 0.56], [0, 1]], gilt, 6).scale(h, h, h).translate(x, y, z);
}

/** Gilt hours on a dark dial. The station's other dial shows which way the wind blows. */
function clock(r: number, compass = false) {
  const p = [disk(1.06, 0, 0, 0, gilt), disk(0.98, 0, 0, -0.02, 0x182d3b), disk(0.73, 0, 0, -0.03, gilt), disk(0.7, 0, 0, -0.04, iron)];
  for (const { turn: a } of turn(compass ? 8 : 12)) {
    for (const x of both) p.push(block(0.025, 0.16, 0.035, x * 0.047, 0.85, -0.05, gilt).rotateZ(a));
    if (compass) p.push(plate(shape([[-0.08, 0], [0, 0.68], [0.09, 0]]), 0.02, -0.07, buff).rotateZ(a));
  }
  if (compass) p.push(block(0.058, 1.63, 0.06, 0, 0, -0.12, gilt).rotateZ(0.52),
    plate(shape([[-0.1, 0.64], [0, 0.93], [0.1, 0.64]]), 0.04, -0.16, gilt).rotateZ(0.52));
  p.push(ball(0.085, 0, 0, -0.14, gilt));
  return join(p).scale(r, r, r);
}

// All faces share a mesh. Turn the hands only when the minute changes.
function hands(r: number, x: number, y: number, z: number, offset: number, count = 4) {
  const lengths = [0.57, 0.88], parts = lengths.map((l, i) => {
    const depth = -0.09 - i * 0.044;
    return join([block(0.048, l + 0.18, 0.036, 0, l / 2 - 0.09, depth, gilt),
      plate(shape([[-0.07, l - 0.13], [0, l], [0.07, l - 0.13], [0, l - 0.22]]), 0.04, depth - 0.03, gilt)]);
  });
  const base = parts.map(g => g.attributes.position), mesh = made(copies(join(parts), turn(count)), 'paint');
  const p = mesh.geometry.attributes.position, n = mesh.geometry.attributes.normal;
  let last = -1;
  mesh.name = 'hands';
  mesh.userData.tick = (time: number) => {
    const minute = (608 + Math.floor(time / 60)) % 720;
    if (minute === last) return;
    last = minute;
    let index = 0;
    for (const { turn: a } of turn(count)) for (let i = 0; i < 2; i++) {
      const q = base[i], angle = minute * 2 * pi / (i ? 60 : 720);
      const transform = new THREE.Matrix4().makeTranslation(x, y, z)
        .multiply(new THREE.Matrix4().makeRotationY(a))
        .multiply(new THREE.Matrix4().makeTranslation(0, 0, -offset))
        .multiply(new THREE.Matrix4().makeRotationZ(angle)).scale(new THREE.Vector3(r, r, r));
      const v = new THREE.Vector3();
      for (let j = 0; j < q.count; j++, index++) {
        v.fromBufferAttribute(q, j).applyMatrix4(transform);
        p.setXYZ(index, v.x, v.y, v.z);
        v.fromBufferAttribute(parts[i].attributes.normal, j).transformDirection(transform);
        n.setXYZ(index, v.x, v.y, v.z);
      }
    }
    p.needsUpdate = n.needsUpdate = true;
    mesh.geometry.computeBoundingSphere();
  };
  mesh.userData.tick(0);
  return mesh;
}

/** Deep round-headed lights, with a fan above the last transom. */
function tracery(r: number, sill: number, spring: number, c: number) {
  const h = spring - sill;
  const frame = [arch(r, spring, 0.29, -0.39, 0.43, c), block(2 * r + 0.92, 0.32, 0.65, 0, sill, -0.19, c)];
  for (const s of both) frame.push(block(0.27, h, 0.4, s * (r + 0.13), sill + h / 2, -0.19, c));
  for (const x of [-r / 2, 0, r / 2]) frame.push(block(0.11, h, 0.22, x, sill + h / 2, -0.22, c));
  for (const y of row(Math.max(3, Math.round(h / 1.5)), h)) frame.push(block(2 * r, 0.095, 0.18, 0, sill + h / 2 + y, -0.23, iron));
  for (const a of row(5, pi * 2 / 3)) frame.push(block(0.09, r, 0.16, 0, r / 2, -0.21, c).rotateZ(a).translate(0, spring, 0));
  return { frame: join(frame), pane: windowHead(r, spring, sill, -0.15, 0x485867) };
}

const pavilion: P2[] = [[-42.6, 42], [-40.1, 31.6], [-31.2, 28.6], [-27.1, 35.2], [-29.1, 36.9], [-27.5, 42.2], [-29.7, 42.6], [-30.6, 46.5], [-42.2, 46.9]];

/** Cuypers' front on the Singelgracht. The two courts have glass roofs either side of the cycle route. */
function rijks() {
  const walls = new Facade(), stone: Parts = [], red: Parts = [], roof: Parts = [], glass: Parts = [], metal: Parts = [], lamps: Parts = [];
  function gallery(x: number, z: number, w: number, d: number, y: number, top: number, tower = false) {
    const p = rect(w, d, x, z);
    stone.push(block(w + 0.4, 3.5, d + 0.4, x, -0.3, z, 0x85776b));
    for (const [low, high, bay] of [[1.4, 7.5, 3.6], [7.5, y - 2, 4.8], [y - 2, y, 1.7]]) {
      walls.ring(p, low, high, { style: low === 7.5 ? 'hall' : 'brick', colour: brick, floor: high - low, bay, above: true });
      stone.push(block(w + 0.35, 0.33, d + 0.35, x, high, z));
    }
    stone.push(block(w + 0.7, 0.38, d + 0.7, x, y + 0.23, z, buff));
    roof.push(hip(x, z, w + 0.8, d + 0.8, y + 0.4, top, tower ? 5 : Math.max(w - d + 4, 0.3), tower ? 6 : Math.max(d - w + 4, 0.3)));
    if (tower) for (const a of both) for (const b of both) {
      const u = x + a * (w / 2 - 0.34), v = z + b * (d / 2 - 0.34);
      red.push(block(1, y, 1, u, y / 2, v, brick));
      for (const h of [2, 6.8, 9, 13, 17, y - 2, y]) stone.push(block(1.2, 0.43, 1.2, u, h, v));
      metal.push(finial(u, y + 0.3, v, 3.8));
    }
  }
  for (const s of both) {
    gallery(s * 35.2, -24.8, 29, 18.5, 20, 27);
    gallery(s * 58.5, -26, 17.8, 20, 23, 36, true);
    gallery(s * 56, s < 0 ? 15.8 : 6, 12.4, s < 0 ? 64 : 45, 19.8, 27);
    gallery(s * 41, 19.8, 40.4, 10.6, 19, 27);
    if (s > 0) gallery(55.9, 26.3, 12.4, 8, 21, 31);
    // Dormers and chimneys break up the long roofs towards Museumplein.
    for (const i of row(6, 33)) {
      const u = s * 41 + i;
      red.push(block(1.91, 2.65, 2.7, u, 20.48, 23.31, brick));
      roof.push(hip(u, 23.35, 2.34, 3.4, 21.71, 23.6, 0.1, 2.54));
      metal.push(block(1.21, 1.58, 0.16, u, 20.68, 24.69, iron));
    }
    for (const v of [-11, 11]) {
      red.push(block(1.92, 5.3, 2.15, s * 56, 27.33, v, brick));
      stone.push(block(2.22, 0.4, 2.47, s * 56, 30, v, buff));
    }
    gallery(s * 15.5, -28.5, 11, 25, 29.8, 34);
    glass.push(hip(s * 30, -0.5, 40.2, 31, 18, 23.8, 33, 0.4, 0x98acb0));
    for (const dx of row(21, 39)) {
      const x = s * 30 + dx;
      for (const b of both) metal.push(beam([x, 18, -0.5 + b * 15.5], [s * 30 + dx * 0.82, 23.9, -0.5 + b * 0.2], 0.095, cream));
    }
    // Tall hipped roofs, with a little ridge between the two gilded points.
    const x = s * 15.5;
    red.push(block(11.1, 5.6, 14.6, x, 32.3, -33.8, brick));
    for (const h of [30, 34.9, 35.5]) stone.push(block(11.75, 0.5, 15.1, x, h, -33.8));
    roof.push(hip(x, -33.8, 12, 15.4, 35.7, 38, 9, 12), hip(x, -33.8, 9, 12, 38, 50, 0.65, 4));
    for (const b of both) {
      metal.push(finial(x, 49.9, -33.8 + b * 1.9, 4.1));
      for (const a of both) {
        const u = x + a * 5, v = -33.8 + b * 6.7;
        stone.push(dye(rod(0.76, 0.76, 11, u, 26, v), buff));
        roof.push(dye(rod(0.92, 0, 5.8, u, 36.8, v), slate));
        metal.push(finial(u, 41.8, v, 1.7));
      }
    }
    // Recessed paired lights and tiled panels on the two stair towers.
    const pair = tracery(1.56, 12, 22.2, buff);
    for (const u of both) {
      stone.push(pair.frame.clone().translate(x + u * 2.75, 0, -41.05));
      glass.push(pair.pane.clone().translate(x + u * 2.75, 0, -41.05));
      red.push(block(1, 28, 0.68, x + u * 5, 14.9, -41.1, brick));
      for (const h of [1.5, 4, 7.5, 11, 16, 20, 24, 27]) stone.push(block(1.13, 0.3, 0.82, x + u * 5, h, -41.14));
    }
    for (const h of [1.5, 7.5, 11, 25.5, 27.5]) stone.push(block(11.4, 0.37, 0.78, x, h, -41.14));
    for (const u of row(5, 8)) {
      metal.push(block(1.93, 2.8, 0.16, x + u, 9.25, -41.17, 0x805036),
        block(1.32, 1.32, 0.15, 0, 0, 0, u ? 0xbb9056 : 0x677b80).rotateZ(pi / 4).translate(x + u, 9.25, -41.3),
        disk(0.49, x + u, 9.25, -41.4, 0x633834));
      glass.push(windowHead(0.72, 33.1, 30.7, -41.23, iron).translate(x + u, 0, 0));
      stone.push(arch(0.72, 33.1, 0.19, -41.38, 0.35).translate(x + u, 0, 0));
    }
    for (const u of [s * 17.5, s * 65]) {
      gallery(u, 27, 6.8, 8, 29, 31);
      roof.push(hip(u, 27, 7.7, 8.9, 29.5, 40, 0.3, 0.6));
      stone.push(block(7.34, 0.55, 8.52, u, 27, 27));
    }
    for (const u of row(5, 24)) {
      const k = s * 35.2 + u;
      stone.push(block(2, 1.8, 3.8, k, 22, -30.5, buff));
      roof.push(hip(k, -30.5, 2.4, 4.4, 22.9, 24.2, 0.1, 3.5));
      metal.push(block(1.3, 1.33, 0.2, k, 22, -32.43, iron));
    }
    for (const dx of row(7, 28)) {
      const u = s * 35.2 + dx;
      red.push(block(0.8, 19, 0.7, u, 10, -34.15, brick));
      for (const h of [1.4, 7.5, 9, 15.2, 18, 20]) stone.push(block(1, 0.33, 0.85, u, h, -34.2));
    }
  }
  for (const h of [1, 4, 7.4, 9.2, 15.8, 16.9]) {
    if (h > 8) stone.push(block(28.8, 0.4, 0.7, 0, h, 40.1));
    else for (const s of both) stone.push(block(4.6, 0.34, 0.66, s * 12, h, 40));
  }
  const rear = tracery(1.08, 10, 14, buff);
  stone.push(...copies(rear.frame, row(9, 24).map(x => ({ turn: pi, x, z: 40.15 }))));
  glass.push(...copies(rear.pane, row(9, 24).map(x => ({ turn: pi, x, z: 40.15 }))));
  for (const s of both) {
    const x = s * 12;
    const tower = tracery(1.28, 1.3, 5.33, buff);
    glass.push(tower.pane.rotateY(pi).translate(x, 0, 40.12));
    stone.push(tower.frame.rotateY(pi).translate(x, 0, 40.12));
    for (const u of row(5, 8)) {
      const v = u + s * 15.5;
      metal.push(windowHead(0.65, 33.1, 30.7, -0.12, iron).rotateY(pi).translate(v, 0, -26.5));
    }
    for (const u of [s * 65, s * 17.5]) {
      metal.push(finial(u, 39.4, 27, 3.6));
      for (const a of both) {
        stone.push(block(0.58, 20.9, 0.65, u + a * 3.15, 18.6, 30.91, buff));
        metal.push(finial(u + a * 3.15, 29, 30.91, 2.35));
      }
    }
  }
  stone.push(prism(pavilion, -2, 7, 0xbdaa95));
  glass.push(prism(pavilion.map(([x, z]) => [x + (x + 35) * 0.017, z + (z - 38) * 0.017]), 3, 4.8, iron));
  // The Passage is three parallel vaults. Keep all three clear at street level.
  // The map marks this as a tunnel and leaves lawn underneath the building.
  stone.push(block(7.92, 0.36, 80.6, 0, -0.03, 0, 0x766c65));
  for (const s of both) {
    stone.push(block(5.96, 0.41, 80.6, s * 6.94, -0.01, 0, 0xa49987),
      block(0.18, 0.34, 80.64, s * 3.83, -0.007, 0, 0xccc1ae));
  }
  const section = new THREE.Shape();
  section.moveTo(-10, -2);
  for (const [x, r] of [[-7.2, 2.34], [0, 3.92], [7.2, 2.34]]) {
    section.lineTo(x - r, -2); section.lineTo(x - r, 4.1); section.absarc(x, 4.1, r, pi, 0, true); section.lineTo(x + r, -2);
    // Extend the brick vaults between the stone ribs, leaving the side aisles open.
    const soffit = shape([...arc(r + 0.09, 4.1, 18), [r + 0.09, 8.4], [-r - 0.09, 8.4]]);
    red.push(plate(soffit, 78.9, -39.45, 0x89533e).translate(x, 0, 0));
    const rib = arch(r - 0.08, 4.1, 0.43, -0.3, 0.6, cream);
    stone.push(...copies(rib, row(11, 79).map(z => ({ x, z }))));
    for (const z of [-40.25, 40.25]) stone.push(arch(r, 4.1, 0.68, z - 0.32, 0.64, buff).translate(x, 0, 0));
  }
  section.lineTo(10, -2); section.lineTo(10, 9); section.lineTo(-10, 9);
  const vault = plate(section, 0.44, -0.22, brick);
  for (const z of row(11, 79)) {
    red.push(Math.abs(z) > 39 ? vault.clone().scale(1, 1, 2.9).translate(0, 0, z) : vault.clone().translate(0, 0, z));
    for (const x of [-9.82, -4.4, 4.4, 9.82]) {
      stone.push(block(0.89, 6.2, 0.92, x, 1.1, z, buff), block(1.14, 0.38, 1.2, x, 4, z), block(1.05, 0.65, 1.1, x, 0.35, z, 0x776c62));
    }
    for (const x of both) {
      const u = 4.4 * x;
      stone.push(block(1.09, 0.29, 1.2, u, 3.6, z), block(1.15, 0.16, 1.19, u, 0.82, z));
      if (Math.abs(z) > 39) {
        stone.push(block(1.03, 6.24, 1.62, u, 1.16, z, buff), block(1.21, 0.4, 1.8, u, 4.1, z));
        metal.push(block(0.46, 1.22, 0.49, u, 2.72, z * 1.023, iron));
        lamps.push(block(0.29, 0.93, 0.54, u, 2.73, z * 1.025, 0xffedce));
      }
    }
    metal.push(block(1.03, 0.24, 0.89, 0, 7.81, z, iron));
    lamps.push(block(0.81, 0.15, 0.71, 0, 7.65, z, 0xffe9bb));
  }
  for (const s of both) {
    // Doors in the glass walls of the atriums.
    for (const z of row(10, 71.1)) {
      for (const t of [-2, 0, 2]) metal.push(block(0.3, 7.9, 0.13, s * 9.86, 3.96, z + t, iron));
      if (Math.abs(z) < 15) {
        metal.push(block(0.94, 0.21, 4.56, s * 9.54, 3.45, z, iron));
        for (const t of both) metal.push(block(0.14, 1.4, 0.08, s * 9.73, 1.23, z + t * 0.22, gilt));
      }
    }
    glass.push(block(0.24, 10, 79.6, s * 10, 3, 0, 0x53636a));
    for (const h of [0.4, 3.4, 6.6]) metal.push(block(0.31, 0.14, 79.5, s * 10, h, 0, iron));
    red.push(block(4.25, 19, 16, s * 12.1, 7.5, 32, brick));
  }
  red.push(block(20.1, 9, 80.3, 0, 12.5, 0, brick), block(20, 7, 69.27, 0, 20.4, -5.515, brick));
  roof.push(hip(0, -5.5, 20.5, 69.5, 23.8, 32, 0.2, 68.9), hip(0, 34.5, 21, 11.5, 17, 19, 17, 1));
  for (const [z, a] of [[-40.19, 0], [29.16, pi]]) {
    const put = (g: THREE.BufferGeometry) => g.rotateY(a).translate(0, 0, z);
    red.push(put(plate(shape([[-10.1, 23.8], [0, 32.5], [10.1, 23.8]]), 0.7, -0.1, brick)));
    for (const s of both) stone.push(put(beam([s * 10.6, 23.7, -0.2], [0, 32.8, -0.2], 0.4, cream)));
    for (const y of [8.9, 10.5, 21.5, 23.9]) stone.push(put(block(20.6, 0.42, 0.54, 0, y, -0.15)));
    for (const x of [-6, -3, 0, 3, 6]) {
      glass.push(put(windowHead(1.28, 19.3, 11.1, -0.27, 0x405463).translate(x, 0, 0)));
      stone.push(put(arch(1.28, 19.3, 0.26, -0.48, 0.45).translate(x, 0, 0)), put(block(0.18, 9, 0.3, x, 15.6, -0.39)));
      for (const y of [13, 15, 17, 19]) metal.push(put(block(2.6, 0.1, 0.18, x, y, -0.36, buff)));
    }
    for (const { turn: t } of turn(12)) metal.push(put(block(0.28, 1.8, 0.12, 0, 0.95, 0, gilt).rotateZ(t).translate(0, 27, -0.32)));
    metal.push(put(disk(0.88, 0, 27, -0.41, 0x315865)), put(disk(0.68, 0, 27, -0.43, gilt)));
    metal.push(put(disk(2.35, 0, 27, -0.21, buff)), put(disk(2, 0, 27, -0.24, 0x724733)), put(finial(0, 32.2, 0, 3.4)));
  }
  return group(walls.mesh(), made(red, 'brick'), made(stone, 'ashlar'), made(roof, 'slate'), made(glass, 'glass'), made(metal, 'paint'), lights(lamps, 0xffdf9c));
}

const vestry: P2[] = [[5.6, -29.6], [17, -29.6], [26.7, -25], [15, 12], [14.6, -19.3], [5.6, -19.3]];

/** Twin transepts and a tower of brick, stone and painted wood on Prinsengracht. */
function wester() {
  const red: Parts = [], trim: Parts = [], roof: Parts = [], glass: Parts = [], metal: Parts = [], walls = new Facade();
  const brown = 0x875342, pale = 0xd6cdbc, white = 0xe1ded0, grey = 0x9b998d;
  red.push(block(30, 17, 49.4, 0, 6.5, 5.3, brown), prism(vestry, -2, 5, brown));
  roof.push(prism(vestry, 5, 5.3, slate), hip(0, 5.3, 30.6, 49.8, 15, 22, 0.1, 49.8));
  walls.ring(rect(13.9, 49.6, 0, 5.3), 16, 24, { style: 'hall', colour: brown, bay: 3.65, floor: 8, above: true });
  roof.push(hip(0, 5.3, 14.5, 50.3, 24, 34, 0.15, 50.3));
  for (const [x, w, top] of [[-10.7, 10.1, 11], [11.2, 11.1, 10]]) {
    walls.ring(rect(w, 10.5, x, -24.2), -2, top, { style: 'brick', floor: 4.5, bay: 3.3, colour: brown });
    roof.push(hip(x, -24.2, w + 0.45, 10.9, top, top + 5.3, w - 6, 1));
  }
  function light(unit: ReturnType<typeof tracery>, x: number, z: number, a: number) {
    trim.push(unit.frame.clone().rotateY(a).translate(x, 0, z));
    glass.push(unit.pane.clone().rotateY(a).translate(x, 0, z));
  }
  const low = tracery(2.12, 3, 11.5, grey), tall = tracery(3.24, 3, 18.5, pale);
  for (const y of [1, 2.8, 14.9]) trim.push(block(30.5, 0.41, 49.95, 0, y, 5.3, grey));
  for (const z of [-6.7, 17.4]) {
    red.push(block(30.2, 9.1, 10.3, 0, 19.45, z, brown));
    roof.push(hip(0, z, 30.6, 10.9, 24, 33, 30.6, 0.1));
  }
  for (const s of both) {
    const a = -s * pi / 2;
    for (const z of [-15.4, 1.4, 9.2, 26.3]) light(low, s * 15, z, a);
    // The south doors sit under the tall lights on Westermarkt.
    if (s < 0) for (const z of [-6.7, 17.4]) {
      const put = (g: THREE.BufferGeometry) => g.rotateY(a).translate(-15, 0, z);
      trim.push(put(block(4.1, 0.42, 1.13, 0, 2.97, -0.35, pale)));
      metal.push(put(block(2.86, 4.8, 0.38, 0, 0.4, -0.15, 0x29403a)));
      for (const b of both) {
        trim.push(put(block(0.44, 4.84, 0.6, b * 1.62, 0.42, -0.21, pale)));
        metal.push(put(block(1.14, 2.25, 0.15, b * 0.69, 1.34, -0.37, 0x395349)), put(ball(0.089, b * 0.22, 1.2, -0.49, gilt)));
      }
    }
    for (const z of [-19.1, -11.6, -1.8, 5.3, 12.5, 22.3, 29.7]) {
      const x = s * 15.28;
      red.push(block(1.18, 16.4, 1.43, x, 6.1, z, brown));
      for (const y of [1, 3, 7.8, 11.5, 14.35]) trim.push(block(1.31, 0.38, 1.68, x, y, z, grey));
      roof.push(hip(x, z, 1.39, 1.73, 14.5, 16, 0.24, 0.36));
    }
    light(low, s * 10.4, 30, pi);
    for (const h of [2.91, 11.4, 14.9, 23.8]) {
      const w = h > 15 ? 14.1 : 30.32;
      trim.push(block(w, 0.38, 0.52, 0, h, s * 24.8 + 5.3, grey));
    }
    // The gable stands proud of the slate. Pale scrolls turn in at each shoulder.
    for (const [x, z, angle, w] of [[s * 15.12, -6.7, a, 5.2], [s * 15.12, 17.4, a, 5.2], [0, s * 24.8 + 5.3, s > 0 ? pi : 0, 7]]) {
      const put = (g: THREE.BufferGeometry) => g.rotateY(angle).translate(x, 0, z);
      red.push(put(plate(shape([[-w, 23.9], [-w, 25], [-2.5, 30], [-2.5, 31.8], [0, 34.4], [2.5, 31.8], [2.5, 30], [w, 25], [w, 23.9]]), 0.55, -0.24, brown)));
      trim.push(put(block(2 * w + 0.7, 0.5, 0.9, 0, 24.1, 0, pale)), put(block(5.8, 0.48, 0.93, 0, 31.4, 0, pale)));
      for (const b of both) {
        trim.push(put(beam([b * w, 24.7, -0.28], [b * 2.2, 30.7, -0.28], 0.31, pale)), put(beam([b * 2.8, 31.55, -0.3], [0, 34.6, -0.3], 0.27, pale)),
          put(ball(0.62, b * (w - 0.25), 25, -0.26, pale)), put(block(0.46, 9, 0.56, b * (w - 0.37), 19.6, 0, grey)));
      }
      trim.push(put(disk(1.44, 0, 27.6, -0.31, pale)), put(disk(1.1, 0, 27.6, -0.36, iron)), put(finial(0, 34, 0, 2.4)));
      if (x) light(tall, x, z, angle);
    }
  }
  red.push(block(13.92, 9.1, 0.55, 0, 19.45, 29.96, brown));
  light(tall, 0, 30.29, pi);
  for (const s of both) trim.push(block(0.85, 16.44, 0.77, s * 6.55, 7.07, 30.16, grey));
  for (const x of [7.65, 11.32, 15]) {
    trim.push(block(2.59, 0.27, 0.61, x, 4, -29.8, pale), block(2.3, 4.86, 0.31, x, 1.46, -29.69, grey));
    if (x === 11.32) {
      metal.push(block(1.87, 4.8, 0.23, x, 1.17, -29.81, 0x293f37), ball(0.09, x + 0.61, 1.24, -29.98, gilt));
    } else {
      glass.push(block(1.81, 2.79, 0.22, x, 2.22, -29.81, iron));
      metal.push(block(0.1, 2.85, 0.11, x, 2.22, -29.95, white), block(1.86, 0.1, 0.11, x, 2.52, -29.95, white));
      trim.push(block(2.47, 0.83, 0.63, x, 0.39, -29.71, pale));
    }
  }
  // The low vestry follows the slanting edge of the churchyard.
  for (const t of row(8, 29)) {
    const a = Math.atan2(37, 11.7), x = 20.85 - t * Math.cos(a), z = -6.5 + t * Math.sin(a);
    const put = (g: THREE.BufferGeometry) => g.rotateY(a + pi).translate(x, 0, z);
    trim.push(put(block(1.8, 2.54, 0.32, 0, 2.37, -0.04, grey)), put(block(2.16, 0.24, 0.51, 0, 1.12, -0.14, pale)));
    glass.push(put(block(1.53, 2.18, 0.15, 0, 2.38, -0.2, iron)));
    metal.push(put(block(0.09, 2.18, 0.13, 0, 2.38, -0.28, white)), put(block(1.55, 0.12, 0.13, 0, 2.77, -0.29, white)));
  }
  const z = -24.65;
  red.push(block(11.3, 42, 11.3, 0, 19, z, brown));
  const surround: Parts = [], face: Parts = [], dials: Parts = [];
  for (const [y, w, h] of [[0.6, 11.46, 1.3], [7, 11.7, 0.43], [14, 11.7, 0.42], [25, 11.8, 0.5], [26, 12.1, 0.55], [38.5, 12, 0.54], [39.5, 12.6, 1.2], [51, 10.5, 1], [52, 11.1, 0.45], [63, 9.7, 1], [64, 10.4, 0.6]]) trim.push(block(w, h, w, 0, y, z, y < 40 ? grey : white));
  trim.push(block(9.3, 11, 9.3, 0, 45.5, z, pale), block(8.1, 11.4, 8.1, 0, 57.6, z, white));
  for (const [y, edge, h, r, gap] of [[15, 5.66, 7, 1, 1.46], [27, 5.66, 9.3, 1.2, 1.55], [41, 4.66, 7.1, 1.3, 1.5], [53, 4.06, 7.8, 2.41, 0]]) {
    for (const x of gap ? [-gap, gap] : [0]) {
      face.push(windowHead(r, y + h - r, y, -edge - 0.08, iron).translate(x, 0, 0));
      surround.push(arch(r, y + h - r, 0.3, -edge - 0.29, 0.36, pale).translate(x, 0, 0));
      for (const u of both) surround.push(block(0.23, h - r, 0.4, x + u * (r + 0.13), y + (h - r) / 2, -edge, pale));
      if (gap) for (const t of row(10, h - r - 0.3)) face.push(block(2 * r, 0.16, 0.21, x, y + (h - r) / 2 + t, -edge - 0.15, slate));
    }
  }
  for (const [w, y, h] of [[5.25, 0, 38.8], [4.12, 40, 11.5], [3.45, 52, 11.5]]) {
    surround.push(block(0.88, h, 0.86, w, y + h / 2, -w, y ? white : grey));
    for (const b of [y + 1.2, y + h - 0.6]) surround.push(block(1.15, 0.64, 1.15, w, b, -w, pale));
  }
  dials.push(clock(2.51).translate(0, 56.9, -4.39));
  const sides = turn(4).map(o => ({ ...o, z }));
  trim.push(...copies(join(surround), sides));
  metal.push(...copies(join([...dials, ...face]), sides));
  // Stone portal, timber leaves and the three crosses above the entrance.
  const front = z - 5.65;
  metal.push(windowHead(1.6, 3.72, -2, front - 0.13, 0x234039));
  trim.push(arch(1.6, 3.72, 0.42, front - 0.53, 0.6, pale), block(5.64, 0.41, 1.22, 0, 6, front - 0.45, pale));
  for (const s of both) {
    trim.push(block(0.64, 7.84, 0.75, s * 2.15, 1.9, front - 0.27, pale),
      beam([s * 3, 6.18, front - 0.71], [0, 7.85, front - 0.71], 0.25, pale));
    for (const y of [0.85, 2.5]) metal.push(block(1.34, 1.44, 0.14, s * 0.78, y, front - 0.18, 0x476052), block(1.16, 1.25, 0.17, s * 0.78, y, front - 0.18, 0x253b34));
    metal.push(ball(0.11, s * 0.27, 1.39, front - 0.35, gilt));
  }
  red.push(plate(shape([[-2.95, 6.07], [0, 7.8], [2.95, 6.07]]), 0.78, front - 0.66, brown));
  trim.push(block(3.25, 0.25, 0.39, 0, 3.66, front - 0.29, pale));
  metal.push(block(2.56, 3.88, 0.39, 0, 10.74, front - 0.19, 0x9e3026), block(1.22, 3.88, 0.18, 0, 10.74, front - 0.38, iron));
  for (const y of row(3, 2.4)) for (const s of both) metal.push(block(0.21, 1.09, 0.14, 0, 0, 0, white).rotateZ(s * pi / 4).translate(0, 10.74 + y, front - 0.49));
  for (const y of [39.9, 51.85, 63.95]) {
    const w = y < 45 ? 12 : y < 60 ? 10.6 : 9.9;
    const rail = [block(w, 0.13, 0.17, 0, y + 1.08, -w / 2, iron)];
    for (const u of row(21, w)) rail.push(block(0.084, 1.24, 0.09, u, y + 0.57, -w / 2, iron));
    metal.push(...copies(join(rail), sides));
  }
  // Octagonal lantern, then the blue cap and the gold bows of the imperial crown.
  for (const [a, b, r, t, c] of [[64, 66, 4.8, 3.4, slate], [66, 72, 3.4, 3.2, iron], [72, 72.7, 3.9, 3.9, white], [72.7, 75, 3.7, 2.45, slate]]) {
    roof.push(prism(ngon(r, 8, pi / 8, 0, z), a, b, c, ngon(t, 8, pi / 8, 0, z)));
  }
  for (const [x, v] of ngon(3.33, 8, pi / 8, 0, z)) trim.push(dye(rod(0.37, 0.31, 6.3, x, 65.9, v), white), ball(0.42, x, 72.94, v, white));
  metal.push(lathe([[2.37, 74.6], [2.85, 75], [2.85, 76], [3.56, 78], [3.34, 79.2], [2.8, 80], [0, 80.9]], 0x225eac, 32).translate(0, 0, z),
    lathe([[2.6, 74.9], [2.98, 75.2], [2.98, 76.5], [3.21, 76.7]], gilt, 32).translate(0, 0, z));
  for (const { turn: a } of turn(8)) {
    metal.push(dye(new THREE.TorusGeometry(3.68, 0.15, 6, 12, pi / 2).scale(1, 1.22, 1).translate(0, 77.5, 0).rotateY(a).translate(0, 0, z), gilt),
      beam([2.88, 76, 0], [3.68, 77.6, 0], 0.22, gilt).rotateY(a).translate(0, 0, z));
  }
  for (const [x, v] of ngon(3.05, 16, 0, 0, z)) metal.push(ball(0.23, x, 75.87, v, white));
  metal.push(ball(0.81, 0, 82.3, z, gilt), block(0.28, 3.9, 0.28, 0, 84.4, z, gilt), block(2.23, 0.28, 0.3, 0, 84.3, z, gilt), ball(0.41, 0, 86.6, z, gilt));
  return group(walls.mesh(), hands(2.51, 0, 56.9, z, 4.39), made(red, 'brick'), made(trim, 'stone'), made(roof, 'slate'), made(glass, 'glass'), made(metal, 'paint'));
}

/** Cuypersgebouw and the three train sheds. The low glass roof at the IJ shelters the buses. */
function centraal() {
  const walls = new Facade(), red: Parts = [], stone: Parts = [], roof: Parts = [], metal: Parts = [], glass: Parts = [], lamps: Parts = [];
  const oxblood = 0x994936, zinc = 0x647372, pale = 0xddc49a;
  function wing(x: number, w: number, front: number, h: number, ridge: number) {
    const d = -28.4 - front, z = front + d / 2, p = rect(w, d, x, z);
    stone.push(block(w + 0.24, 3, d + 0.24, x, -0.55, z, 0x837970));
    walls.ring(p, 0.85, 6, { style: 'hall', colour: oxblood, bay: 3.9, floor: 5, above: true });
    walls.ring(p, 6, h, { style: 'brick', colour: oxblood, bay: 2.73, floor: 4.75, above: true });
    for (const y of [1, 5.9, 6.6, 11.6, h - 1.1, h]) stone.push(block(w + 0.6, 0.32, d + 0.68, x, y, z, y === h ? pale : buff));
    roof.push(hip(x, z, w + 0.8, d + 0.8, h, ridge, Math.max(0.3, w - 9), Math.max(0.35, d - 25)));
  }
  function gable(x: number, z: number, w: number, h: number, rise: number) {
    const u = w / 2;
    red.push(plate(shape([[-u, h - 0.5], [0, h + rise], [u, h - 0.5]]), 1.15, z, oxblood).translate(x, 0, 0));
    for (const s of both) {
      stone.push(beam([x + s * u, h - 0.25, z], [x, h + rise + 0.18, z], 0.24, pale),
        block(0.6, 2.2, 0.71, x + s * (u - 0.22), h, z));
      metal.push(finial(x + s * (u - 0.22), h + 1, z, 1.6));
    }
    stone.push(block(w + 0.6, 0.34, 1.35, x, h, z + 0.19), disk(0.92, x, h + rise * 0.37, z - 0.08, buff));
    metal.push(disk(0.68, x, h + rise * 0.37, z - 0.13, iron), finial(x, h + rise, z, 2.7));
  }
  wing(0, 46, -57.65, 18, 22.45);
  const portal = tracery(2.41, -0.3, 3.75, buff), hall = tracery(2.08, 8.3, 14, cream);
  for (const s of both) {
    wing(s * 47, 48, -55.25, 16.7, 23.3);
    wing(s * 81.2, 20.4, -56.4, 18.7, 24.6);
    gable(s * 81.2, -56.87, 10.3, 18.7, 7.5);
    for (const i of row(13, 47.5)) {
      const x = s * 47 + i;
      red.push(block(0.62, 15.4, 0.6, x, 8.9, -55.4, oxblood));
      for (const h of [1.1, 5.9, 6.6, 11.6, 15.6]) stone.push(block(0.8, 0.32, 0.76, x, h, -55.44, cream));
    }
    for (const i of row(5, 36)) {
      const x = s * 47 + i;
      red.push(block(3.1, 3.65, 5.3, x, 17.7, -52.94, oxblood));
      roof.push(hip(x, -52.9, 3.45, 6, 19.48, 21.6, 0.1, 5));
      gable(x, -55.62, 3.35, 19.3, 2.5);
      glass.push(block(1.62, 1.95, 0.21, x, 18, -55.7, iron));
    }
    // Projecting canopies on the side entrances, with open iron brackets.
    for (const [u, z] of [[s * 63, -55.25], [s * 81.2, -56.4]]) {
      metal.push(block(6.53, 0.24, 2.26, u, 4.49, z - 1.08, iron), block(6.64, 0.12, 2.31, u, 4.68, z - 1.08, zinc));
      for (const b of both) {
        metal.push(beam([u + b * 2.83, 2.69, z], [u + b * 2.83, 4.55, z - 2.04], 0.078, iron));
        lamps.push(block(1.6, 0.15, 0.31, u + b * 1.32, 4.33, z - 1.6, 0xffe6c1));
      }
    }
    // Clock on the east, wind compass on the west.
    const x = s * 19.1;
    red.push(block(7.45, 26.8, 7.3, x, 11.4, -54.95, oxblood));
    for (const y of [0.9, 5.9, 7.3, 12, 17.45, 18.2, 24.3, 24.9]) stone.push(block(7.97, 0.34, 7.88, x, y, -54.95, pale));
    metal.push(clock(2.54, s > 0).translate(x, 21.26, -58.71));
    roof.push(hip(x, -54.95, 8.2, 8, 25, 26.7, 5.9, 5.8), hip(x, -54.95, 5.9, 5.8, 26.7, 33.2, 0.6, 0.6));
    metal.push(finial(x, 33.1, -54.95, 3.5));
    for (const a of both) {
      const u = x + a * 3.34;
      for (const b of both) {
        const z = -54.95 + b * 3.27;
        stone.push(block(0.86, 9.8, 0.89, u, 21.7, z), block(1.18, 0.36, 1.22, u, 26.55, z, pale));
        roof.push(hip(u, z, 1.35, 1.35, 26.7, 29.7, 0.1, 0.1));
        metal.push(finial(u, 29.5, z, 1.52));
      }
      const p = tracery(1.13, 8.2, 15, pale);
      stone.push(p.frame.translate(x + a * 1.55, 0, -58.61));
      glass.push(p.pane.translate(x + a * 1.55, 0, -58.61));
    }
    for (const u of [x, s * 63, s * 81.2]) {
      const z = Math.abs(u) > 70 ? -56.49 : Math.abs(u) > 50 ? -55.33 : -58.72;
      stone.push(portal.frame.clone().translate(u, 0, z));
      glass.push(portal.pane.clone().translate(u, 0, z));
    }
  }
  // Five arched bays, and a steep transverse roof over the great hall.
  red.push(block(31.1, 20, 1.2, 0, 8, -57.41, oxblood));
  red.push(block(19, 21.9, 20, 0, 9.1, -47.84, oxblood));
  roof.push(hip(0, -47.8, 19.7, 20.6, 20, 29.25, 0.18, 12));
  gable(0, -58.25, 19, 20, 9.6);
  // Heraldic shields on the frieze and the crowning gable.
  for (const x of row(11, 27)) {
    const c = Math.abs(x) > 10 ? 0x59787a : Math.round(x / 2.7) % 2 ? 0x853627 : 0x36527c;
    stone.push(block(2.37, 1.69, 0.33, x, 17.8, -58.1, buff));
    metal.push(plate(shape([[-0.62, 0.62], [0.62, 0.62], [0.56, -0.24], [0, -0.75], [-0.56, -0.24]]), 0.12, -58.37, c).translate(x, 17.8, 0),
      block(0.92, 0.16, 0.15, x, 17.91, -58.42, gilt));
  }
  for (const s of both) {
    const u = s * 2.55;
    stone.push(beam([u * 1.54, 20.21, -58.38], [u, 23.6, -58.48], 0.48, buff, 0.66), ball(0.55, u, 24.25, -58.46, pale),
      beam([u, 23.45, -58.43], [s * 1.12, 22.65, -58.61], 0.3, pale), block(1.46, 0.45, 0.89, u * 1.5, 20.53, -58.3, pale));
  }
  metal.push(block(2.22, 2.74, 0.24, 0, 22.55, -58.59, 0x9b3425), block(0.99, 2.76, 0.15, 0, 22.55, -58.77, iron));
  for (const y of [21.74, 22.55, 23.36]) for (const s of both) metal.push(block(0.13, 0.83, 0.12, 0, 0, 0, cream).rotateZ(s * pi / 4).translate(0, y, -58.88));
  for (const y of [6.7, 7.7, 16.8, 18.8]) stone.push(block(19.6, 0.43, 0.84, 0, y, -57.99, cream));
  for (const x of row(5, 24.8)) {
    stone.push(portal.frame.clone().translate(x, 0, -58.06), hall.frame.clone().translate(x, 0, -58.06));
    glass.push(portal.pane.clone().translate(x, 0, -58.06), hall.pane.clone().translate(x, 0, -58.06));
    for (const dx of row(5, 4.6)) metal.push(block(0.11, 3.86, 0.2, x + dx, 1.85, -58.49, iron));
    for (const dx of [-1.74, -0.56, 0.56, 1.74]) metal.push(block(0.08, 1.08, 0.19, x + dx, 1.21, -58.51, gilt));
    lamps.push(block(4.76, 0.14, 0.18, x, 3.54, -58.54, 0xffeab1));
  }
  for (const x of row(6, 31)) {
    metal.push(block(0.35, 1.52, 0.42, x, 2.65, -58.81, iron));
    lamps.push(block(0.29, 1.18, 0.46, x, 2.69, -58.87, 0xffebb7));
    red.push(block(0.74, 18, 1.5, x, 9, -57.91, oxblood));
    for (const h of [1, 3.8, 6.8, 8, 13.8, 17.9]) stone.push(block(1, 0.55, 1.82, x, h, -57.97));
  }
  // The shed ribs are concentric circular arcs in section. Each barrel has its own span.
  walls.ring(rect(270, 100.5, 0, 22.6), -2, 7, { style: 'bands', colour: 0x675d53, bay: 5, floor: 4.5 });
  stone.push(block(271, 0.64, 101, 0, 7, 22.6, 0x766960));
  for (const [z, r, h, length] of [[-6.1, 22.1, 15, 307], [25.9, 9.8, 9, 276], [54, 18.65, 14, 272]]) {
    const curve = (t: number) => arc(r + t, 0, 16).map(([x, y]): P2 => [x, 9.8 + y * h / r]);
    const rib = (t: number, d: number, c: number) => plate(shape([...curve(t), ...curve(t + 0.27).reverse()]), d, -d / 2, c).rotateY(pi / 2).translate(0, 0, z);
    roof.push(rib(0, length, zinc));
    const truss = [rib(0.25, 0.39, iron)];
    for (const a of [-0.48, -0.16, 0.16, 0.48]) {
      const v = z + r * Math.sin(a), y = 9.8 + h * Math.cos(a);
      glass.push(block(length - 0.78, 0.29, 1.91, 0, 0, 0, 0x708489).rotateX(Math.atan(h / r * Math.tan(a))).translate(0, y + 0.29, v));
    }
    for (const b of both) truss.push(block(0.46, 3.6, 0.49, 0, 8.24, z + b * r, iron));
    metal.push(...copies(join(truss), row(21, length).map(x => ({ x }))));
    for (const b of both) {
      metal.push(block(length, 0.65, 0.67, 0, 9.8, z + b * r, iron));
      const x = b * length / 2;
      const extension = length / 2 - 135;
      stone.push(block(extension + 0.3, 0.72, r * 2, x - b * extension / 2, 6.96, z, 0x766960));
      for (const a of both) {
        const v = z + a * (r - 0.63);
        metal.push(block(0.78, 9.1, 0.69, x - b * 0.65, 2.5, v, iron));
        stone.push(block(1.31, 3, 1.23, x - b * 0.65, -0.5, v, buff));
      }
      glass.push(plate(shape([[-r, 7], ...curve(0), [r, 7]]), 0.24, -0.12, 0x58747c).rotateY(pi / 2).translate(x, 0, z));
      for (const t of row(17, pi)) metal.push(beam([x + b * 0.18, 9.8, z], [x + b * 0.18, 9.8 + h * Math.cos(t), z + r * Math.sin(t)], 0.12, iron));
    }
  }
  // The shallow IJsei canopy curves down to the waterfront.
  const level = (v: number) => 9 + 6.5 * (1 - (v / 23.5) ** 2) - v * 0.09;
  const wave = (d: number) => row(15, 47).map((v): P2 => [v, level(v) + d]);
  const canopy = (depth: number, h: number, c: number) => plate(shape([...wave(h), ...wave(h + 0.2).reverse()]), depth, -depth / 2, c).rotateY(-pi / 2).translate(0, 0, 99);
  glass.push(canopy(290, 0, 0x7593a7));
  // Red glazing spells out the city's name to passengers coming off the ferries.
  const letters = [
    '01110 10001 10001 11111 10001 10001 10001',
    '10001 11011 10101 10101 10001 10001 10001',
    '01111 10000 10000 01110 00001 00001 11110',
    '11111 00100 00100 00100 00100 00100 00100',
    '11111 10000 10000 11110 10000 10000 11111',
    '11110 10001 10001 11110 10100 10010 10001',
    '11110 10001 10001 10001 10001 10001 11110',
  ];
  for (const [i, glyph] of [0, 1, 2, 3, 4, 5, 6, 0, 1].entries()) {
    for (const [j, line] of letters[glyph].split(' ').entries()) {
      const v = 4.33 * (j - 3) + 4.5, slope = (level(v + 2.16) - level(v - 2.16)) / 4.32;
      for (const run of line.matchAll(/1+/g)) {
        const w = run[0].length, x = 30 * (i - 4) + 5 * (run.index! + w / 2 - 2.5);
        metal.push(block(5 * w - 0.12, 0.14, 4.26 * Math.hypot(1, slope), 0, 0, 0, 0xb13429)
          .rotateX(-Math.atan(slope)).translate(x, level(v) + 0.29, 99 + v));
      }
    }
  }
  const cross = canopy(0.29, 0.16, iron);
  for (const x of row(25, 289)) {
    metal.push(cross.clone().translate(x, 0, 0));
    for (const s of both) metal.push(block(0.38, 3.42 - s * 1.98, 0.42, x, 8 - s * 0.99, 99 + s * 22, iron));
  }
  stone.push(block(290, 0.75, 47, 0, 6.2, 99, 0x908b83));
  walls.ring(rect(288, 46.7, 0, 99), -2, 6.1, { style: 'glass', bay: 4, colour: 0x62777f, floor: 4.1 });
  const station = group(walls.mesh(), hands(2.54, -19.1, 21.26, -58.71, 0, 1), made(red, 'brick'), made(stone, 'ashlar'), made(roof, 'slate'), made(metal, 'paint'), made(glass, 'glass'), lights(lamps, 0xffe9ba));
  // Centre the clearance circle between the railway sheds and the two outer pavilions.
  station.position.set(-10, 0, -11);
  return group(station);
}

const stationPlan: P2[][] = [rect(182.8, 27.2, 0, -41.8), rect(46, 4.1, 0, -56.9), rect(270, 101.3, 0, 22.2), rect(288, 46.7, 0, 99),
  ...both.flatMap(s => [rect(20.4, 1.4, s * 81.2, -55.85), ...both.flatMap(b => [
    rect(1.31, 1.23, s * 152.85, -6.1 + b * 21.47), rect(1.31, 1.23, s * 137.35, 25.9 + b * 9.17), rect(1.31, 1.23, s * 135.35, 54 + b * 18.02)])])];

/** The former town hall. Seven doors on the Dam, Atlas on the Nieuwezijds Voorburgwal side. */
function palace() {
  const walls = new Facade(), stone: Parts = [], relief: Parts = [], roof: Parts = [], bronze: Parts = [], lamps: Parts = [];
  const warm = 0xada190, sun = 0xc2b8a5, shadow = 0x8c8274, lead = 0x505453, verdigris = 0x50746b;
  const pilaster: Parts = [];
  for (const [a, b] of [[4.7, 13.8], [14.1, 22.6]]) {
    pilaster.push(block(0.78, b - a, 0.53, 0, (a + b) / 2, 0, warm));
    for (const [y, h, w] of [[a, 0.31, 1.15], [a + 0.33, 0.43, 0.98], [b - 0.52, 0.25, 0.91], [b - 0.23, 0.4, 1.06], [b, 0.18, 1.22]])
      pilaster.push(block(w, h, 0.69, 0, y, 0, sun));
  }
  const column = join(pilaster);
  function wing(x: number, z: number, w: number, d: number, bays: number, side: number, corner = false, centre = false) {
    const p = rect(w, d, x, z);
    stone.push(block(w + 0.24, 3.07, d + 0.24, x, -0.55, z, shadow));
    for (const [lo, hi] of [[0.97, 4.6], [4.6, 10.4], [10.4, 13.9], [13.9, 19.4], [19.4, 22.65]]) {
      walls.ring(p, lo, hi, { style: 'plaster', colour: warm, floor: hi - lo, bay: w / bays, above: true });
    }
    for (const [y, h, a, c] of [[1, 0.18, 0.32, sun], [4.45, 0.5, 0.64, sun], [13.6, 0.69, 0.64, warm], [14, 0.23, 0.93, sun],
      [22.7, 0.53, 0.82, sun], [23.55, 1.25, 0.54, warm], [24.2, 0.33, 1.25, sun], [24.5, 0.29, 1.7, shadow]])
      stone.push(block(w + a, h, d + a, x, y, z, c));
    const end = corner ? 1.7 : 0.2;
    roof.push(hip(x, z, w + 0.9, d + 0.9, 24.6, corner ? 31 : 30, corner || w < d ? end : w - 1, corner || w > d ? end : d - 1, lead));
    if (corner) {
      bronze.push(dye(rod(0.45, 0.31, 0.94, x, 30.9, z), verdigris), ball(0.54, x, 32.05, z, gilt), finial(x, 32.46, z, 1.45));
    }
    const along = (n: number, span: number, a: number, u: number, v: number) => {
      for (const t of row(n + 1, span - 0.59)) relief.push(column.clone().translate(t, 0, -0.08).rotateY(a).translate(u, 0, v));
    };
    if (side) along(bays, w, side < 0 ? 0 : pi, x, z + side * d / 2);
    if (corner || (!side && x)) along(corner ? 3 : 9, d, -Math.sign(x) * pi / 2, x + Math.sign(x) * w / 2, z);
    if (side && !corner && !centre) {
      for (const u of row(3, 9.6)) {
        const v = z + 3.84 * side;
        stone.push(block(1.71, 1.98, 2.73, x + u, 25.45, v, shadow));
        bronze.push(block(1.19, 1.35, 0.25, x + u, 25.55, v + side * 1.31, iron));
        roof.push(hip(x + u, v, 2.13, 3.37, 26.27, 27.34, 0.1, 3, lead));
      }
    }
    if (centre) for (const dx of row(7, 22.28)) {
      const u = x + dx;
      const put = (g: THREE.BufferGeometry) => g.rotateY(side < 0 ? 0 : pi).translate(u, 0, z + side * d / 2);
      stone.push(put(windowHead(1.57, 2.58, -1.8, -0.38, shadow)), put(arch(1.23, 2.49, 0.31, -0.53, 0.44, sun)),
        put(block(0.4, 0.61, 0.54, 0, 3.86, -0.43, sun)));
      bronze.push(put(windowHead(1.22, 2.5, -1.7, -0.41, 0x302b25)), put(block(0.09, 3, 0.12, 0, 1.3, -0.45, shadow)));
      for (const b of both) {
        stone.push(put(block(0.33, 4.54, 0.58, b * 1.38, 0.23, -0.23, warm)));
        for (const h of [0.74, 1.97]) bronze.push(put(block(0.83, 0.94, 0.09, b * 0.59, h, -0.45, 0x514135)));
        bronze.push(put(ball(0.086, b * 0.21, 1.15, -0.56, gilt)));
      }
      lamps.push(put(block(1.71, 0.31, 0.08, 0, 2.96, -0.45, 0xb79a72)));
    }
  }
  // Two light wells flank the higher roof of the Citizens' Hall.
  wing(0, 0, 19, 45, 5, 0);
  for (const s of both) {
    wing(s * 33.7, 0, 12, 33.1, 3, 0);
    wing(0, s * 27.7, 26, 10.2, 7, s, false, true);
    for (const t of both) {
      wing(t * 20.5, s * 22.04, 15.1, 11.8, 4, s);
      wing(t * 34.1, s * 22.55, 12.6, 12.45, 3, s, true);
    }
    stone.push(block(10.3, 24, 12, 0, 10, s * 17, warm));
    const put = (g: THREE.BufferGeometry) => g.rotateY(s < 0 ? 0 : pi).translate(0, 0, 32.8 * s);
    stone.push(put(plate(shape([[-13.5, 24.4], [0, 30.42], [13.5, 24.4]]), 1.4, -0.45, shadow)));
    for (const b of both) for (const h of [0, 0.48]) relief.push(put(beam([13.8 * b, 24.45 + h, -0.66], [0, 30.64 + h, -0.66], 0.34, sun)));
    for (const x of row(15, 21.4)) {
      const h = 4.8 - Math.abs(x) * 0.39, c = x ? warm : sun;
      relief.push(put(prism(rect(1.52, 0.65, x, -0.68), 24.55, 24.55 + h * 0.73, c, rect(0.88, 0.47, x + 0.25, -0.69))),
        put(ball(Math.min(0.4, h / 5), x + 0.22, 24.55 + h * 0.78, -0.73, sun)));
      for (const b of both) relief.push(put(beam([x, 24.6 + h * 0.6, -0.95], [x + b * 0.83, 24.6 + h * (0.4 + 0.35 * Math.sin(x + b)), -0.94], 0.18, sun)));
    }
    for (const x of row(40, 26.4)) relief.push(put(block(0.34, 0.52, 0.69, x, 23.98, -0.46, sun)));
    for (const x of [-12.45, 0, 12.45]) {
      const y = x ? 25.1 : 31.05;
      bronze.push(put(dye(rod(0.95, 0.5, 2.4, x, y, 0), verdigris)), put(ball(0.65, x, y + 2.5, 0, verdigris)), put(ball(0.4, x, y + 3.24, 0, verdigris)));
      for (const b of both) bronze.push(put(beam([x, y + 2.6, 0], [x + b * 1.24, y + (s > 0 ? 3.63 : 1.5), -0.22], 0.26, verdigris, 0.15)));
      if (!x && s > 0) bronze.push(put(ball(1.72, 0, y + 4.94, 0, verdigris)));
    }
  }
  // The balcony was added when the town hall became a palace.
  relief.push(block(15.7, 0.56, 2.37, 0, 4.62, -33.93, sun));
  for (const s of both) {
    bronze.push(block(0.16, 0.14, 2.21, s * 7.73, 5.94, -34, iron));
    for (const z of row(7, 1.95)) bronze.push(block(0.07, 1.03, 0.07, s * 7.73, 5.43, z - 34, iron));
  }
  for (const y of [5.03, 5.94]) bronze.push(block(15.6, 0.12, 0.16, 0, y, -35.05, iron));
  for (const x of row(53, 15.5)) bronze.push(block(0.075, 1, 0.08, x, 5.48, -35.05, iron));
  for (const x of row(6, 14.8)) relief.push(beam([x, 3.15, -32.96], [x, 4.56, -34.84], 0.24, warm));
  for (const s of both) for (const x of row(7, 22.28)) {
    const z = s * 32.98;
    for (const h of [10.02, 19.21]) {
      relief.push(block(2.48, 0.24, 0.64, x, h, z, sun));
      for (const b of both) relief.push(beam([x + b * 1.21, h + 0.09, z], [x, h + 0.57, z], 0.14, sun));
    }
  }
  const z = -22;
  bronze.push(lathe([[6, 26], [5.35, 30.4], [6, 30.6], [6, 31.3], [4.7, 31.5], [4.7, 33], [5.7, 33.28], [5.7, 33.8], [0, 33.8]], verdigris, 32).translate(0, 0, z),
    lathe([[0, 39.5], [5.9, 39.5], [5.9, 40.3], [5.4, 40.6], [5.1, 42.2], [4.4, 43.7], [3.1, 45], [1.4, 45.9], [1, 46.6], [0, 46.6]], verdigris, 40).translate(0, 0, z));
  for (const [x, v] of ngon(4.93, 12, pi / 12, 0, z)) {
    bronze.push(beam([x, 40.4, v], [x * 0.92, 43.34, (v - z) * 0.92 + z], 0.097, verdigris),
      beam([x * 0.92, 43.34, (v - z) * 0.92 + z], [0, 46.43, z], 0.096, verdigris));
  }
  for (const [x, v] of ngon(4.93, 12, pi / 12, 0, z)) bronze.push(dye(rod(0.41, 0.32, 6.1, x, 33.63, v), verdigris), block(1, 0.48, 1, x, 39.27, v, verdigris));
  const bell = lathe([[1.36, 34.91], [1.58, 35.21], [1.25, 35.48], [0.89, 37.29], [0.4, 37.5], [0, 37.5]], 0x6b5339, 18).translate(0, 0, z);
  bronze.push(bell, beam([0, 34.78, z], [0, 39.8, z], 0.14, iron));
  for (const { turn: a } of turn(4)) bronze.push(block(2.88, 0.31, 0.58, 0, 37, -4.7, verdigris).rotateY(a).translate(0, 0, z));
  bronze.push(...copies(clock(1.51).translate(0, 37, -5), turn(4).map(a => ({ ...a, z }))),
    beam([0, 46, z], [0, 50.6, z], 0.12, gilt), plate(shape([[-2, 47.2], [2, 47.2], [1.2, 46.6], [-1.45, 46.6]]), 0.35, z - 0.15, gilt));
  for (const x of [-1, 0, 1]) bronze.push(plate(shape([[x, 47.3], [x, x ? 49 : 50], [x + 0.85, 47.3]]), 0.15, z - 0.08, gilt));
  return group(walls.mesh(), hands(1.51, 0, 37, z, 5), made(stone, 'ashlar'), made(relief, 'stone'), made(roof, 'slate'), made(bronze, 'copper'), lights(lamps, 0xffd091));
}

/** The game lays the cycleway across the Amstel. Keep the leaves down so the crossing stays rideable. */
function magere() {
  const timber: Parts = [], dark: Parts = [], steel: Parts = [], bulbs: Parts = [];
  const white = 0xe6e3d6, edge = 0xcacac2, timberBlack = 0x392d28, green = 0x254539;
  const deck = (x: number) => 2.23 - Math.abs(x) * 0.012 - Math.max(0, Math.abs(x) - 27) * 0.036;
  function girder(a: P3, b: P3, h: number, d: number, c = white) {
    const [x, y, z] = a, [u, v, w] = b, l = Math.hypot(u - x, w - z);
    return block(Math.hypot(l, y - v) + 0.035, h, d, 0, 0, 0, c).rotateZ(Math.atan2(v - y, l)).rotateY(Math.atan2(z - w, u - x)).translate((x + u) / 2, (y + v) / 2, (z + w) / 2);
  }
  const lamp = dye(new THREE.OctahedronGeometry(0.083), 0xfff6ca);
  function string(a: P3, b: P3, count: number) {
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      bulbs.push(lamp.clone().translate(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t));
    }
  }
  for (const s of both) {
    const y = deck(6.8);
    for (const [u, v] of [[0, 27], [27, 40.55]]) dark.push(girder([s * u, deck(u) - 0.27, 0], [s * v, deck(v) - 0.27, 0], 0.29, 3.87, 0x735d49));
    for (let i = 0; i < 24; i++) {
      const x = s * (i * 1.68 + 0.84);
      dark.push(block(0.21, 0.25, 4.3, x, deck(x) - 0.43, 0, timberBlack));
    }
    for (const b of both) {
      const z = b * 1.83;
      for (const [u, v] of [[0, 27], [27, 40.55]]) {
        dark.push(girder([s * u, deck(u) - 0.21, b * 1.81], [s * v, deck(v) - 0.21, b * 1.81], 0.69, 0.51, timberBlack));
        for (const h of [0.17, 0.63, 1.06]) {
          timber.push(girder([s * u, deck(u) + h, z], [s * v, deck(v) + h, z], h === 0.17 ? 0.24 : 0.108, 0.27, h === 0.63 ? edge : white));
          if (h !== 0.63) string([s * u, deck(u) + h, z + b * 0.16], [s * v, deck(v) + h, z + b * 0.16], u ? 31 : 61);
        }
      }
      for (let i = 1; i <= 24; i++) {
        const x = s * i * 1.685;
        timber.push(block(0.138, 1.24, 0.159, x, deck(x) + 0.55, z, white));
      }
      // A braced timber bent under each span. Black piles stand out in the river.
      for (let i = 0; i <= 6; i++) {
        const x = s * (6.8 + i * 5.44), h = deck(x), v = b * 2.15, brace = i === 6 ? 0.95 : 1.68;
        dark.push(block(0.4, h + 2.4, 0.4, x, h / 2 - 0.8, v, timberBlack), block(0.38, h + 1.5, 0.38, x, h / 2 - 1.25, b * 0.8, timberBlack),
          girder([x, -0.45, v], [x - brace, h - 0.45, v], 0.26, 0.24, timberBlack), girder([x, -0.45, v], [x + brace, h - 0.45, v], 0.26, 0.24, timberBlack));
        timber.push(block(0.43, 0.21, 0.43, x, h + 0.4, v, white));
        if (b === 1) dark.push(block(0.59, 0.34, 4.96, x, h - 0.58, 0, timberBlack));
      }
      const v = b * 2.24, x = s * 6.8, top = y + 7.28;
      timber.push(block(0.59, 8.12, 0.54, x, y + 3.5, v, white),
        girder([s * 11.7, deck(11.7), v], [x, top - 0.53, v], 0.43, 0.44),
        girder([s * 9.6, y, v], [x, top - 1.52, v], 0.28, 0.33, edge),
        girder([s * 5.3, y - 0.15, v], [x, y + 3.1, v], 0.28, 0.31));
      // The balance arms run out over the road, the chains down to the leaf tips.
      timber.push(girder([s * 0.46, top + 0.14, v], [s * 12.7, top - 0.56, v], 0.53, 0.55),
        girder([s * 4.5, top + 0.26, v], [s * 12.8, top + 0.75, v], 0.32, 0.52));
      dark.push(block(0.86, 0.62, 0.69, x, top - 0.35, v, green));
      steel.push(beam([s * 0.56, top + 0.05, v], [s * 0.15, deck(0), z], 0.052, iron),
        beam([s * 0.56, top + 0.05, v], [s * 2.1, deck(2.1), z], 0.036, iron));
      for (const u of [0.67, 4.6, 6.8, 8.7, 10.6, 12.2]) {
        const t = Math.max(0.64, u * 0.12);
        steel.push(block(0.13, t, 0.64, s * u, top + (u < 4 ? 0.14 : 0), v, iron));
      }
      for (const h of [0.55, 1.16, 5.1, 6.38]) steel.push(block(0.67, 0.18, 0.63, x, y + h, v, green));
      steel.push(dye(rod(0.27, 0.27, 0.76, 0, -0.38, 0, 12).rotateX(pi / 2).translate(x, top - 0.22, v), iron),
        dye(rod(0.15, 0.15, 0.81, 0, -0.405, 0, 12).rotateX(pi / 2).translate(x, top - 0.22, v), 0x998870));
      const out = v + b * 0.28;
      string([x, y, out], [x, top, out], 21);
      string([s * 11.7, y, out], [x, top - 0.53, out], 25);
      string([s * 0.46, top + 0.33, out], [s * 12.7, top - 0.37, out], 36);
      string([s * 4.5, top + 0.4, out], [s * 12.8, top + 0.89, out], 24);
      for (const u of [16.3, 35.8]) {
        const x = s * u, h = deck(x);
        steel.push(dye(rod(0.1, 0.066, 3.23, x, h, z), green), dye(rod(0.32, 0.1, 0.24, x, h + 3.74, z, 6), green));
        bulbs.push(dye(rod(0.2, 0.29, 0.54, x, h + 3.22, z, 6), 0xfff3d4));
      }
    }
    timber.push(block(0.68, 0.58, 5.64, s * 6.8, y + 6.93, 0, white),
      block(1.39, 1.69, 5.21, s * 12.49, y + 7.35, 0, white), block(0.39, 0.4, 5.1, s * 0.7, y + 7.4, 0, white));
    for (const b of both) {
      timber.push(girder([s * 6.8, y + 5, b * 2.18], [s * 6.8, y + 6.93, b * 0.25], 0.28, 0.28, white));
      steel.push(beam([s * 0.7, y + 7.42, b * 2.15], [s * 12.5, y + 7.21, -b * 2.15], 0.047, green));
    }
    for (const [x, h] of [[0.46, 7.42], [6.44, 6.93], [13.23, 7.5]]) string([s * x, y + h, -2.54], [s * x, y + h, 2.54], 16);
  }
  return group(made(timber, 'paint'), made(dark, 'wood'), made(steel, 'steel'), lights(bulbs, 0xffde94));
}

/** A round gun tower below De Keyser's octagon. Both timber bell stages are open. */
function montelbaan() {
  const red: Parts = [], stone: Parts = [], wood: Parts = [], lead: Parts = [], brass: Parts = [], lamps: Parts = [];
  const walls = new Facade(), brown = 0x814638, lime = 0xc3b9a5, white = 0xe1ddd1, green = 0x244238, grey = 0x545963;
  const oct = (r: number) => ngon(r, 8, pi / 8);
  red.push(lathe([[5.52, -2], [5.52, 1], [5.27, 2], [5.16, 10.8], [5.46, 11.3], [0, 11.3]], brown, 48));
  stone.push(lathe([[5.69, -2], [5.69, 0.6], [5.56, 0.82], [5.49, 1.04], [5.4, 1.06]], 0x776d60),
    lathe([[5.13, 10.22], [5.38, 10.29], [5.38, 10.67], [5.63, 11.12], [5.63, 11.4], [4.69, 11.8], [0, 11.8]], lime));
  walls.ring(oct(4.91), 11.48, 17.91, { colour: brown, bay: 3.6, floor: 6.4, style: 'brick', above: true });
  for (const [y, h, r] of [[11.75, 0.33, 5.06], [12.49, 0.19, 5], [16.75, 0.2, 5.03], [17.66, 0.43, 5.24], [18.15, 0.29, 5.44]]) stone.push(prism(oct(r), y, y + h, lime));
  for (const [x, z] of oct(4.84)) red.push(block(0.36, 5.85, 0.36, x, 14.76, z, brown));
  // Deep loop holes between the lower sash windows.
  const sash = [block(1.18, 2.07, 0.27, 0, 0, 0, lime), block(0.96, 1.82, 0.12, 0, 0, -0.13, green),
    block(0.78, 1.62, 0.07, 0, 0, -0.18, 0x354859), block(1.45, 0.2, 0.56, 0, -1, -0.1, lime), block(0.065, 1.69, 0.11, 0, 0, -0.2, white)];
  for (const h of [-0.4, 0, 0.4]) sash.push(block(0.84, 0.06, 0.11, 0, h, -0.2, white));
  const unit = join(sash);
  for (const { turn: a } of turn(8)) {
    const orient = (g: THREE.BufferGeometry) => g.rotateY(a);
    for (const s of both) {
      const shutter = block(0.51, 1.91, 0.16, 0, 0, 0, green).rotateY(-s * 0.17).translate(s * 0.88, 8.3, -5.19);
      wood.push(orient(shutter));
      for (const y of [7.64, 8.94]) wood.push(orient(block(0.45, 0.09, 0.1, s * 0.87, y, -5.27, iron)));
    }
    stone.push(orient(block(2, 0.16, 0.48, 0, 12.96, -4.54, lime)),
      orient(block(1.82, 0.25, 0.43, 0, 16.85, -4.56, lime)));
    if (a) wood.push(unit.clone().translate(0, 3.65, -5.26).rotateY(a));
    wood.push(unit.clone().translate(0, 8.3, -5.21).rotateY(a));
    for (const y of [3.5, 7.66]) {
      const z = y < 5 ? -5.26 : -5.21;
      wood.push(block(0.23, 1.03, 0.13, 0, y, z, 0x291f1c).rotateY(a + pi / 8));
      stone.push(block(0.43, 0.2, 0.22, 0, y + 0.54, z, lime).rotateY(a + pi / 8));
    }
  }
  for (const { turn: a } of turn(32)) stone.push(block(0.41, 0.7, 0.38, 0, 10.27, -5.24, lime).rotateY(a));
  for (const { turn: a } of turn(8)) {
    const frame = block(0.1, 3.85, 0.21, 0, 14.87, -4.6, white);
    wood.push(frame.rotateY(a), block(1.64, 0.12, 0.24, 0, 15.42, -4.61, white).rotateY(a));
  }
  // The landing faces the end of the Oudeschans bridge.
  red.push(block(3.25, 6.82, 1.11, 0, 1.4, -5.14, brown));
  stone.push(block(3.6, 0.28, 1.55, 0, 4.92, -5.21, lime), arch(1.09, 3, 0.29, -5.95, 0.37, lime));
  wood.push(windowHead(1.1, 3, -2, -5.74, green), block(2.16, 0.15, 0.16, 0, 3, -5.81, lime));
  for (const s of both) {
    stone.push(block(0.31, 5.1, 0.35, s * 1.25, 0.5, -5.78, lime), block(0.46, 0.25, 0.54, s * 1.25, 3, -5.8, white));
    for (const y of [0.82, 2.15]) wood.push(block(0.84, 1.17, 0.12, s * 0.5, y, -5.82, 0x39544a), block(0.69, 1.02, 0.11, s * 0.5, y, -5.86, green));
    brass.push(ball(0.074, s * 0.17, 1.16, -5.98, gilt));
    wood.push(beam([s * 1.48, 3.35, -5.63], [s * 1.48, 3.35, -6.16], 0.048, iron), dye(rod(0.24, 0.05, 0.21, s * 1.48, 3.32, -6.16, 6), iron));
    lamps.push(dye(rod(0.11, 0.19, 0.38, s * 1.48, 2.95, -6.16, 6), 0xffedb6));
  }
  for (const a of row(5, pi * 2 / 3)) wood.push(block(0.064, 1.05, 0.08, 0, 0.52, 0, white).rotateZ(a).translate(0, 3, -5.8));
  // Swept lead skirt and clock chamber.
  for (const [y, h, r, t] of [[18.43, 0.69, 5.61, 4.57], [19.12, 1.58, 4.57, 3.64], [20.7, 4.5, 3.64, 3.48], [25.2, 0.85, 3.87, 3.08]]) lead.push(prism(oct(r), y, y + h, grey, oct(t)));
  for (const y of [20.64, 24.97]) wood.push(prism(oct(3.86), y, y + 0.27, white));
  const dial = clock(1.61).translate(0, 22.91, -3.56);
  brass.push(...copies(dial, turn(4)));
  for (const { turn: a } of turn(4)) wood.push(block(2.2, 0.37, 0.49, 0, 22.92, -3.39, grey).rotateY(a));
  for (const { turn: a } of turn(8)) wood.push(block(0.29, 4.28, 0.28, 0, 22.95, -3.58, white).rotateY(a + pi / 8));
  for (const [y, h, r] of [[26, 5.54, 3.04], [33.8, 4.32, 2.01]]) {
    const w = r * 0.138;
    for (const { turn: a } of turn(8)) {
      wood.push(block(r * 0.76, 0.11, 0.12, 0, y + 1.28, -r * 0.85, white).rotateY(a));
      for (const dx of row(5, r * 0.55)) wood.push(block(0.064, 0.97, 0.064, dx, y + 0.82, -r * 0.85, white).rotateY(a));
    }
    wood.push(prism(oct(r + 0.17), y, y + 0.37, white), prism(oct(r + 0.26), y + h - 0.42, y + h, white));
    for (const [x, z] of oct(r - 0.23)) {
      wood.push(dye(rod(w * 0.58, w * 0.49, h, x, y, z, 8), white));
      for (const u of [y + 0.32, y + h - 0.95]) wood.push(block(w * 1.44, 0.69, w * 1.44, x, u + 0.3, z, white));
    }
    const rafter = arch(r * 0.28, y + h - 0.39 * r - 0.34, r * 0.12, -r * 0.92, 0.34, white);
    wood.push(...copies(rafter, turn(8)));
    lead.push(beam([0, y + h - 0.14, -r * 0.92], [0, y + h - 0.14, r * 0.92], 0.2, iron), beam([0, y + h, 0], [0, y + 1, 0], 0.07, iron));
    brass.push(lathe([[1.09, 0.8], [1.19, 0.98], [0.94, 1.22], [0.71, 2.18], [0.55, 2.34], [0, 2.37]], 0x85714b, 18).scale(r / 3, r / 3, r / 3).translate(0, y + 0.17, 0));
  }
  lead.push(lathe([[3.5, 31.5], [3.5, 31.78], [2.89, 32.18], [2.34, 32.85], [2.12, 33.91], [0, 33.91]], grey, 8, pi / 8),
    lathe([[2.44, 38], [2.44, 38.32], [1.72, 38.89], [1.29, 39.54], [1.68, 40.7], [1.55, 41.46], [0.81, 42.45], [0.39, 43.4], [0.18, 45.2], [0, 45.2]], grey, 16));
  brass.push(ball(0.44, 0, 45.36, 0, gilt), beam([0, 45.1, 0], [0, 48, 0], 0.07, gilt),
    plate(shape([[0, 47.72], [1.65, 47.33], [1.03, 47.13], [1.4, 46.75], [0, 46.96]]), 0.09, 0, gilt));
  return group(walls.mesh(), hands(1.61, 0, 22.91, 0, 3.56), made(red, 'brick'), made(stone, 'ashlar'), made(lead, 'slate'), made(wood, 'paint'), made(brass, 'copper'), lights(lamps, 0xffd593));
}

export const AMSTEL: Landmark[] = [
  {
    name: 'Rijksmuseum', lat: 52.36, lon: 4.885246, look: 39.5, clear: 73, build: rijks,
    body: [...both.flatMap(s => [rect(52.2, 59.2, s * 36, -4.6), rect(11, 25, s * 15.5, -28.5), rect(18, 20, s * 58.5, -26),
      rect(6.8, 8, s * 17.5, 27), rect(6.8, 8, s * 65, 27), rect(4.3, 16, s * 12.1, 32), rect(12.4, 8, s * 55.9, 26.3),
      ...row(11, 79).map(z => rect(0.95, 0.95, s * 4.4, z))]), rect(12.4, 25, -56, 36), pavilion],
    move(o, _, n) { flood(o, n, 0xffdbad, 0.64); shine(o, n); },
  },
  {
    name: 'Westerkerk', lat: 52.374521, lon: 4.883896, look: 273, clear: 29.6, build: wester,
    body: [rect(30.5, 49.6, 0, 5.3), rect(11.4, 11.4, 0, -24.65), rect(10.2, 10.4, -10.7, -24.2), rect(11.1, 10.5, 11.2, -24.2), vestry],
    move(o, time, n) { o.getObjectByName('hands')!.userData.tick(time); flood(o, n, 0xffe4c2, 0.6, 82); },
  },
  {
    name: 'Centraal Station', lat: 52.378886, lon: 4.900432, look: 210.8, clear: 136, build: centraal,
    body: stationPlan.map(p => p.map(([x, z]): P2 => [x - 10, z - 11])),
    move(o, time, n) { o.getObjectByName('hands')!.userData.tick(time); flood(o, n, 0xffd4a3, 0.67); shine(o, n, 1.9); },
  },
  {
    name: 'Royal Palace on Dam Square', lat: 52.373145, lon: 4.891335, look: 91.6, clear: 46, build: palace,
    body: [rect(80, 55.8), ...both.flatMap(s => [rect(26, 5, 0, 30.35 * s),
      ...both.map(a => rect(12.6, 12.45, a * 34.1, s * 22.55))])],
    move(o, time, n) { o.getObjectByName('hands')!.userData.tick(time); flood(o, n, 0xffe3bc, 0.69, 46); shine(o, n, 1.5); },
  },
  {
    name: 'Magere Brug', lat: 52.36358, lon: 4.902357, look: 343.04, build: magere,
    move(o, _, n) { flood(o, n, 0xffe3b1, 0.25); shine(o, n, 5); },
  },
  {
    name: 'Montelbaanstoren', lat: 52.372034, lon: 4.905664, look: 306, clear: 7, build: montelbaan,
    body: [ngon(5.59, 24), rect(3.3, 1.2, 0, -5.34)],
    move(o, time, n) { o.getObjectByName('hands')!.userData.tick(time); flood(o, n, 0xffdfb7, 0.73, 47); shine(o, n, 1.9); },
  },
];
