import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bit, sculpt } from './clay';
import { gear, LEATHER, METAL, PAINTED, RUBBER, WEAVE } from './materials';
import { bar, box, rod } from './models';

type V = [number, number, number];

/** Handlebars, hands, wheel: all that you see of yourself. Measured from the steering axis, in metres. */
export function cockpit(): THREE.Mesh {
  // Even while riding outside, making both gloves at once would stop the ride for several frames.
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), gear()), work = shape();
  mesh.visible = false; mesh.receiveShadow = true;
  const more = () => {
    const until = performance.now() + 2;
    do {
      const next = work.next();
      if (next.done) { mesh.geometry = next.value; mesh.visible = true; return; }
    } while (performance.now() < until);
    setTimeout(more, 0);
  };
  more();
  return mesh;
}

function* shape(): Generator<void, THREE.BufferGeometry> {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, part: number, colour: number) => {
    const o = g.index ? g.toNonIndexed() : g, n = o.attributes.position.count, c = new THREE.Color(colour), col = new Float32Array(n * 3), p = new Float32Array(n).fill(part);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    o.deleteAttribute('uv');
    o.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.setAttribute('part', new THREE.BufferAttribute(p, 1));
    parts.push(o);
  };
  const tube = (p: V[], r: number, n = 40, sides = 12) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))), n, r, sides);
  const silver = 0xc3c7ca, black = 0x141517, green = 0x174a37, tan = 0x6b4426, coat = 0xcb8722; // the jacket of the rider in cloth.ts

  // A swept bar, the stem that holds it, the head of the frame.
  add(tube([[-0.345, 0.012, 0.14], [-0.21, 0.013, 0.086], [-0.1, -0.002, 0.014], [-0.03, -0.008, 0], [0.03, -0.008, 0], [0.1, -0.002, 0.014], [0.21, 0.013, 0.086], [0.345, 0.012, 0.14]], 0.0118, 60, 16), METAL, silver);
  add(rod(0.021, 0.021, 0.056, 0, 0, 0, 22).rotateZ(Math.PI / 2).translate(0.028, -0.008, 0), METAL, 0x24272a);
  add(bar([0, -0.012, 0.004], [0, -0.03, 0.045], 0.019, 0.022, 18), METAL, 0x24272a); add(bar([0, 0.0, 0.052], [0, -0.075, 0.04], 0.022, 0.022, 22), METAL, 0x24272a);
  add(bar([0, -0.075, 0.04], [0, -0.215, 0.018], 0.027, 0.029, 24), PAINTED, green); add(bar([0, -0.085, 0.0385], [0, -0.093, 0.037], 0.031, 0.031, 24), METAL, silver); add(bar([0, -0.205, 0.0195], [0, -0.215, 0.018], 0.033, 0.033, 24), METAL, silver);
  add(bar([0, -0.17, 0.05], [0, -0.5, 0.42], 0.03, 0.032, 20), PAINTED, green);
  for (const s of [-1, 1]) add(tube([[0.02 * s, -0.22, 0.015], [0.052 * s, -0.27, 0.0], [0.056 * s, -0.5, -0.09], [0.054 * s, -0.86, -0.26]], 0.0125, 24, 10), PAINTED, green);
  // A little computer in a rounded shell.
  add(yield* sculpt([bit([-0.032, 0.05, -0.018], [0.032, 0.05, -0.018], 0.0125), bit([-0.032, 0.033, 0.0], [0.032, 0.033, 0.0], 0.0125), bit([-0.032, 0.016, 0.018], [0.032, 0.016, 0.018], 0.0125), bit([-0.012, 0.012, 0.0], [0.012, 0.012, 0.0], 0.014)], 0.0042, 0.012), RUBBER, black);

  for (const s of [-1, 1]) {
    const on = (t: number, dy = 0, dz = 0): V => [s * (0.215 + t * 0.13), 0.0128 + dy, 0.088 + t * 0.052 + dz]; // along the grip
    for (let i = 0; i < 9; i++) add(bar(on(0.12 + i * 0.1), on(0.2 + i * 0.1), 0.0172, 0.0166, 18), LEATHER, i % 2 ? tan : 0x74492a); // wound leather tape
    add(bar(on(1.02), on(1.07), 0.019, 0.017, 18), METAL, silver); add(bar(on(0.1), on(0.14), 0.0185, 0.0185, 18), METAL, silver);
    // Brake lever, its clamp, and the cable that bends over to the frame.
    add(yield* sculpt([bit([0.198 * s, 0.012, 0.08], [0.2 * s, 0.004, 0.052], 0.0135, 0.011), bit([0.2 * s, 0.004, 0.052], [0.222 * s, 0.0, 0.044], 0.011, 0.008)], 0.004, 0.012), METAL, 0x2b2e31);
    add(tube([[0.214 * s, 0.0, 0.043], [0.26 * s, -0.004, 0.046], [0.315 * s, -0.012, 0.074], [0.343 * s, -0.014, 0.096]], 0.0052, 22, 9), METAL, silver);
    add(tube([[0.19 * s, 0.006, 0.05], [0.15 * s, 0.042, -0.028], [0.085 * s, 0.02, -0.085], [0.03 * s, -0.1, -0.05], [0.022 * s, -0.24, 0.0]], 0.0028, 30, 7), RUBBER, black);
    if (s > 0) add(bar([0.182, 0.0125, 0.0735], [0.166, 0.0115, 0.0655], 0.0195, 0.018, 20), RUBBER, 0x1c1e20);

    // The hand. Four fingers go over the grip and curl around it, the thumb goes below, the back of the hand leads to the wrist.
    const palm: THREE.BufferGeometry[] = [], bits = [], cx = (t: number) => on(t)[0], cz = (t: number) => on(t)[2];
    for (let i = 0; i < 4; i++) {
      const t = 0.3 + i * 0.165, r = [0.0107, 0.0114, 0.0111, 0.0099][i], x = cx(t), z = cz(t), y = 0.0128, w = 0.0285, k: V = [x + 0.001 * s, y + 0.029, z + 0.02];
      const around = (a: number): V => [x, y + Math.sin(a) * w, z - Math.cos(a) * w];
      bits.push(bit(k, around(1.05), r * 1.16, r * 1.08), bit(around(1.05), around(0.1), r * 1.08, r), bit(around(0.1), around(-0.95), r, r * 0.95), bit(around(-0.95), around(-1.75), r * 0.95, r * 0.86));
      bits.push(bit([k[0] + 0.004 * s, k[1] + 0.001, k[2] + 0.004], [k[0] + 0.006 * s, k[1] - 0.008, k[2] + 0.05], r * 1.2, r * 1.45)); // the bones in the back of the hand
    }
    const wrist: V = [cx(0.62) + 0.008 * s, 0.018, cz(0.62) + 0.108], heel: V = [cx(0.6), 0.024, cz(0.6) + 0.05];
    bits.push(bit(heel, wrist, 0.026, 0.0255), bit([cx(0.36), 0.026, cz(0.36) + 0.042], [cx(0.5), 0.02, cz(0.5) + 0.085], 0.019, 0.021), bit([cx(0.84), 0.022, cz(0.84) + 0.04], [cx(0.72), 0.018, cz(0.72) + 0.09], 0.018, 0.021));
    bits.push(bit([cx(0.34), 0.014, cz(0.34) + 0.052], [cx(0.17), -0.002, cz(0.17) + 0.03], 0.0155, 0.0125), bit([cx(0.17), -0.002, cz(0.17) + 0.03], [cx(0.16), -0.014, cz(0.16) - 0.004], 0.0125, 0.0105)); // thumb
    palm.push(yield* sculpt(bits, 0.0036, 0.0105, (x, y, z) => Math.sin((z * 210 + x * 60) + Math.sin(x * 160) * 1.4) * 0.00035 + Math.sin(y * 300 + x * 120) * 0.00025));
    for (const g of palm) add(g, LEATHER, 0x2d2118);
    // Knitted cuff, then the sleeve of a rain jacket with folds at the wrist.
    const e: V = [wrist[0] + 0.12 * s, -0.2, wrist[2] + 0.36], m = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    add(yield* sculpt([bit(m(wrist, e, -0.05), m(wrist, e, 0.1), 0.0275, 0.031)], 0.0042, 0.01, (x, _, z) => Math.sin((z + x * 0.35 * s) * 900) * 0.0008), WEAVE, 0xa86d1b);
    const wrinkle = (x: number, y: number, z: number) => { const t = (z - wrist[2]) / 0.36; return (Math.sin(z * 165 + Math.sin(x * 70 + y * 40) * 1.7) * 0.0022 + Math.sin(z * 71 - x * 90) * 0.002) * Math.exp(-t * 2.2); };
    add(yield* sculpt([bit(m(wrist, e, 0.075), m(wrist, e, 0.11), 0.0355, 0.0375), bit(m(wrist, e, 0.11), m(wrist, e, 0.5), 0.0375, 0.05), bit(m(wrist, e, 0.5), m(wrist, e, 1.15), 0.05, 0.072)], 0.0062, 0.012, wrinkle), WEAVE, coat);
  }

  yield;
  // A brass bell, a lamp, the mudguard with its stripe, the wheel.
  add(new THREE.SphereGeometry(0.025, 26, 12, 0, 6.2832, 0, 1.55).scale(1, 0.82, 1).translate(-0.132, 0.03, 0.03), METAL, 0xc58f35); add(new THREE.TorusGeometry(0.0247, 0.0016, 8, 30).rotateX(Math.PI / 2).translate(-0.132, 0.031, 0.03), METAL, 0xd8a84a); add(rod(0.0035, 0.0045, 0.008, -0.132, 0.0495, 0.03, 12), METAL, 0xd8a84a); add(rod(0.011, 0.011, 0.02, -0.132, 0.012, 0.03, 14), RUBBER, black); add(bar([-0.112, 0.024, 0.046], [-0.098, 0.027, 0.058], 0.0028, 0.0038, 8), METAL, silver);
  add(new THREE.LatheGeometry([[0, 0.045], [0.014, 0.044], [0.028, 0.03], [0.033, 0.006], [0.034, 0], [0.03, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 26).rotateX(Math.PI / 2).translate(0, -0.13, -0.05), METAL, silver);
  const wx = 0, wy = -0.92, wz = -0.28, arc = (r: number, w: number, a0: number, a1: number, lift: number) => {
    const p: number[] = [], n = 44, m = 8;
    const at = (i: number, j: number): V => { const a = a0 + ((a1 - a0) * i) / n, u = (j / m) * 2 - 1, q = r - lift * u * u; return [wx + u * w, wy + Math.sin(a) * q, wz - Math.cos(a) * q]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; p.push(...a, ...d, ...b, ...b, ...d, ...c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
  };
  add(arc(0.385, 0.033, 0.62, 2.5, 0.014), PAINTED, green); add(arc(0.3862, 0.004, 0.62, 2.5, 0), PAINTED, 0xcdb87f);
  add(new THREE.TorusGeometry(0.338, 0.02, 12, 70).rotateY(Math.PI / 2).translate(wx, wy, wz), RUBBER, 0x17181a);
  for (let i = 0; i < 70; i++) { const a = (i / 70) * 6.2832; add(box(0.02 + 0.012 * (i % 2), 0.006, 0.012).translate(0, 0.357, 0).rotateX(a).translate(wx, wy, wz), RUBBER, 0x101112); }
  add(new THREE.TorusGeometry(0.312, 0.008, 8, 60).rotateY(Math.PI / 2).translate(wx, wy, wz), METAL, silver);
  yield;
  return mergeGeometries(parts)!;
}
