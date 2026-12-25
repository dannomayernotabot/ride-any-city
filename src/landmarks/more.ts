import * as THREE from 'three';
import { bar, box, dye, join, rod } from '../scene/models';
import { arched, cables, group, lit } from './famous';
import type { Landmark } from './index';
import { solid } from './seattle';

type P3 = [number, number, number];
type Parts = THREE.BufferGeometry[];
const lathe = (p: [number, number][], colour: number, n = 40) => dye(new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), n), colour);

/** 135 metres high, 32 cabins, held from one side by two leaning legs. */
function eye() {
  const white = 0xeef1f2, R = 60, H = 67.5, parts: Parts = [], turn = new THREE.Group(), legs: Parts = [], cabins: Parts = [];
  const at = (a: number, r: number, z: number): P3 => [Math.cos(a) * r, Math.sin(a) * r, z];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2, b = ((i + 1) / 64) * Math.PI * 2;
    for (const [r, z] of [[R, -3.2], [R, 3.2], [R - 4.6, 0]]) parts.push(dye(bar(at(a, r, z), at(b, r, z), 0.42, 0.42, 5), white));
    for (const z of [-3.2, 3.2]) parts.push(dye(bar(at(a, R, z), at(b, R - 4.6, 0), 0.17, 0.17, 4), white), dye(bar(at(a, 1.6, z * 1.6), at(a, R - 4.6, 0), 0.07, 0.07, 4), 0xc9ced1));
    parts.push(dye(bar(at(a, R, -3.2), at(a, R, 3.2), 0.17, 0.17, 4), white));
  }
  turn.add(solid(parts, 0.4, 0.1));
  turn.name = 'turn'; turn.position.y = H;
  cabins.push(dye(new THREE.CapsuleGeometry(2, 4, 5, 14).rotateX(Math.PI / 2), 0x5c7480), dye(new THREE.TorusGeometry(2.12, 0.16, 6, 20).translate(0, 0, 1.4), white), dye(new THREE.TorusGeometry(2.12, 0.16, 6, 20).translate(0, 0, -1.4), white), dye(box(2.6, 0.5, 6.4, 0, -1.9, 0), white));
  const cabin = new THREE.InstancedMesh(join(cabins), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.35 }), 32);
  cabin.name = 'cabins'; cabin.frustumCulled = false;
  for (const s of [-1, 1]) legs.push(dye(bar([0, H, 6], [s * 24, 0, 30], 1.5, 2, 10), white), dye(bar([0, H, 6], [s * 6, 0, 58], 0.14, 0.14, 4), white));
  legs.push(dye(new THREE.CylinderGeometry(1.7, 1.7, 15, 16).rotateX(Math.PI / 2).translate(0, H, 1), white), dye(box(80, 1.4, 11, 0, 3.2, 0), 0xaeb4b6), dye(box(64, 3, 7, 0, 1.5, 0), 0x6f7a80));
  return group(turn, cabin, solid(legs, 0.45, 0.1));
}

/** Eight slabs of glass that lean together and do not quite meet. */
function shard() {
  const p: Parts = [], lines: Parts = [], tops = [306, 290, 300, 282, 304, 288, 296, 280];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2, b = a + (Math.PI / 4) * 0.985, r = (y: number) => 34 * (1 - y / 322), q = (t: number, y: number): P3 => [Math.cos(t) * r(y), y, Math.sin(t) * r(y)], h = tops[i];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...q(a, 0), ...q(b, 0), ...q(b, h), ...q(a, h)], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 2, 1, 0, 3, 2]); g.computeVertexNormals();
    p.push(dye(g, 0x8fa9b8));
    for (let y = 4; y < h; y += 3.9) lines.push(dye(bar(q(a, y), q(b, y), 0.13, 0.13, 3), 0xdfe6ea));
    lines.push(dye(bar(q(a, 0), q(a, h), 0.28, 0.2, 4), 0xe6ecef), dye(bar(q(b, 0), q(b, h), 0.28, 0.2, 4), 0xe6ecef));
  }
  p.push(dye(rod(13, 3, 262, 0, 0, 0, 8), 0x3c4a54));
  return group(solid(p, 0.12, 0.72), solid(lines, 0.5, 0.2));
}

/** Christ the Redeemer: 30 metres of soapstone on a pedestal of eight. */
function redeemer() {
  const c = 0xdedbd0, p: Parts = [dye(box(7.5, 8, 7.5, 0, 4, 0), 0x55524d), dye(box(8.6, 0.8, 8.6, 0, 8.2, 0), 0x6a665f)], y = 8.6;
  const robe: [number, number][] = [[3.1, 0], [2.9, 5], [2.7, 11], [2.75, 16], [3, 20], [2.8, 22.5], [1.5, 24.3], [0.9, 25]];
  p.push(lathe(robe, c, 28).scale(1, 1, 0.72).translate(0, y, 0));
  for (let i = -3; i <= 3; i++) p.push(dye(bar([i * 0.75, y, -2.15 + Math.abs(i) * 0.24], [i * 0.62, y + 19, -1.95 + Math.abs(i) * 0.24], 0.32, 0.18, 6), c));
  for (const s of [-1, 1]) {
    p.push(dye(bar([s * 1.8, y + 22.2, 0], [s * 11.6, y + 21.6, 0], 1.25, 0.85, 10), c), dye(box(8.4, 3.1, 0.9, s * 6.6, y + 20.1, 0.1), c), dye(new THREE.SphereGeometry(1, 10, 8).scale(1.5, 0.5, 0.8).translate(s * 12.9, y + 21.6, -0.2), c));
  }
  p.push(dye(new THREE.SphereGeometry(1.75, 18, 14).scale(0.82, 1.12, 0.95).translate(0, y + 27.1, -0.25), c), dye(new THREE.SphereGeometry(1.9, 16, 12).scale(0.92, 1.1, 0.8).translate(0, y + 26.9, 0.45), 0xcfccc0), dye(rod(0.8, 0.8, 2, 0, y + 24.2, 0, 10), c));
  return group(solid(p, 0.85, 0));
}

/** The Statue of Liberty, 93 metres with her pedestal. She looks along -z. */
function liberty() {
  const green = 0x7fb39f, stone = 0xc3b393, p: Parts = [], y = 47, star = new THREE.Shape();
  for (let i = 0; i <= 22; i++) { const a = (i / 22) * Math.PI * 2, r = i % 2 ? 33 : 45; if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r); else star.moveTo(r, 0); }
  p.push(dye(new THREE.ExtrudeGeometry(star, { depth: 11, bevelEnabled: false }).rotateX(-Math.PI / 2), 0xa89a80));
  const block = (w0: number, w1: number, a: number, b: number, c: number) => dye(new THREE.CylinderGeometry(w1 * 0.7071, w0 * 0.7071, b - a, 4).rotateY(Math.PI / 4).translate(0, (a + b) / 2, 0), c);
  p.push(block(28, 26, 11, 17, stone), block(21, 18, 17, 24, stone), block(17, 13.4, 24, 43, stone), block(16, 16, 43, 45, stone), block(14, 14, 45, y, stone));
  for (const a of [0, 1, 2, 3]) for (let i = -1; i <= 1; i++) p.push(dye(box(1.6, 8, 0.8, i * 3, 34, -7.4).rotateY((a * Math.PI) / 2), 0x5e574a));
  p.push(lathe([[5.4, 0], [5.1, 6], [4.6, 14], [4.4, 21], [4.7, 26], [4.3, 29.5], [2.6, 32], [1.4, 33]], green, 30).scale(1, 1, 0.82).translate(0, y, 0));
  for (let i = 0; i < 15; i++) { const a = (i / 15) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a) * 0.82; p.push(dye(bar([c * 5.2, y, s * 5.2], [c * 4.2 + 0.7, y + 24, s * 4.2], 0.55, 0.3, 6), i % 2 ? green : 0x74a896)); }
  p.push(dye(new THREE.SphereGeometry(2.2, 18, 14).scale(0.85, 1.15, 0.95).translate(0, y + 35.4, -0.3), green), dye(rod(1.2, 1.1, 3, 0, y + 31.8, 0, 10), green), dye(new THREE.TorusGeometry(2.2, 0.4, 8, 24).rotateX(Math.PI / 2 - 0.25).translate(0, y + 37, 0), green));
  for (let i = 0; i < 7; i++) { const a = ((i + 0.5) / 7) * Math.PI; p.push(dye(bar([Math.cos(a) * 2.1, y + 37.2 + Math.sin(a) * 0.6, -0.5], [Math.cos(a) * 5, y + 37.6 + Math.sin(a) * 4, -0.9], 0.24, 0.05, 5), green)); }
  // The right arm with the torch, and the tablet in the left.
  p.push(dye(bar([3.4, y + 29.5, 0], [5.4, y + 36, -0.4], 1.7, 1.2, 10), green), dye(bar([5.4, y + 36, -0.4], [5.2, y + 41.5, -0.8], 1.1, 0.75, 10), green), dye(rod(0.45, 0.9, 2.6, 5.2, y + 41.5, -0.8, 10), green), dye(rod(1.7, 1.7, 0.4, 5.2, y + 44, -0.8, 14), green), dye(new THREE.SphereGeometry(1, 12, 10).scale(0.8, 1.35, 0.8).translate(5.2, y + 45.6, -0.8), 0xe0b040));
  p.push(dye(bar([-3.6, y + 29, 0], [-5.2, y + 23.6, -1.4], 1.5, 1.1, 10), green), dye(bar([-5.2, y + 23.6, -1.4], [-3, y + 23, -4], 1.1, 0.8, 10), green), dye(box(2.6, 7.2, 0.7, 0, 0, 0).rotateZ(0.2).rotateY(0.5).translate(-4.6, y + 25.8, -3.6), 0x74a896));
  return group(solid(p, 0.75, 0.05));
}

/** An oval of arches in four rows, of which the outer ring still stands on one side only. */
function colosseum() {
  const stone = 0xcfb98f, dark = 0xb39c74, p: Parts = [], N = 80;
  const at = (i: number, k: number): [number, number, number] => { const a = (i / N) * Math.PI * 2, A = 94 - k, B = 78 - k; return [Math.cos(a) * A, Math.sin(a) * B, Math.atan2(Math.cos(a) * B, -Math.sin(a) * A)]; };
  const put = (g: THREE.BufferGeometry, [x, z, r]: [number, number, number], y: number, c: number) => p.push(dye(g.rotateY(-r).translate(x, y, z), c));
  for (let i = 0; i < N; i++) {
    const high = i / N > 0.51 && i / N < 0.93, k = high ? 0 : 12, rows = high ? 3 : 2, wide = high ? 6.9 : 6; // -z is the side that still has its full height
    const mid = at(i + 0.5, k), pier = at(i, k);
    for (let f = 0; f < rows; f++) {
      const y = f * 11.6;
      put(box(2.3, 11.6, 3.4, 0, 5.8, 0), pier, y, stone); put(new THREE.CylinderGeometry(0.5, 0.55, 9.6, 8).translate(0, 5.2, 1.8), pier, y, 0xdac7a0); put(new THREE.CylinderGeometry(0.5, 0.55, 9.6, 8).translate(0, 5.2, -1.8), pier, y, 0xdac7a0);
      const s = new THREE.Shape(), w = wide / 2, r = 2.15; // the wall above each arch
      s.moveTo(-w, 4.8); s.lineTo(-r, 4.8); s.absarc(0, 6.4, r, Math.PI, 0, true); s.lineTo(r, 4.8); s.lineTo(w, 4.8); s.lineTo(w, 11.6); s.lineTo(-w, 11.6); s.closePath();
      put(new THREE.ExtrudeGeometry(s, { depth: 2.6, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -1.3), mid, y, stone);
      put(box(wide + 0.6, 0.9, 4.2, 0, 11.2, 0), mid, y, dark);
    }
    if (high) { put(box(wide + 0.4, 13, 2.4, 0, 6.5, 0), mid, 34.8, stone); put(box(wide + 0.6, 1, 3.8, 0, 13.2, 0), mid, 34.8, dark); if (i % 2) put(box(1.4, 1.9, 2.6, 0, 6.5, 0), mid, 34.8, 0x5e5240); }
  }
  // The tiers inside, broken off towards the middle, and the arena.
  const bowl = (l: [number, number][], c: number) => p.push(dye(new THREE.LatheGeometry(l.map(([r, y]) => new THREE.Vector2(r, y)), 80).scale(1, 1, 0.8), c));
  bowl([[43, 0.2], [43, 3.6], [52, 7], [52, 9.5], [63, 15], [63, 18], [75, 23], [79, 23], [79, 0]], dark); bowl([[0.1, 0.5], [43, 0.5]], 0xc8b48c);
  return group(solid(p, 0.95, 0));
}

/** The shells of the Sydney Opera House on their terrace. The harbour is at -z. */
function opera() {
  const p: Parts = [], glass: Parts = [], tile = 0xf2efe6;
  /** One shell: a pointed vault that rises towards its open mouth and leans out over it. */
  const shell = (x: number, z: number, turn: number, W: number, H: number, L: number, ahead: number) => {
    const N = 12, M = 14, pos: number[] = [], uv: number[] = [], idx: number[] = [], pane: number[] = [0, 0, 0];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
      const s = i / N, t = (j / M) * 2 - 1, w = W * Math.pow(Math.sin((0.12 + 0.88 * s) * Math.PI * 0.5), 0.8), h = H * Math.sin((0.06 + 0.94 * s) * Math.PI * 0.5), y = h * (1 - Math.pow(Math.abs(t), 1.75));
      pos.push((w / 2) * Math.sign(t) * Math.pow(Math.abs(t), 0.82), y, -s * L * 0.62 - (y / H) * L * 0.5 * s); uv.push(s, t);
      if (i === N) pane.push(pos[pos.length - 3] * 0.96, y * 0.95, pos[pos.length - 1] + L * 0.09);
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const make = (v: number[], u: number[], ix: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); return g.rotateY(ahead < 0 ? Math.PI : 0).translate(0, 11, z).rotateY(turn).translate(x, 0, 0); };
    p.push(dye(make(pos, uv, idx), tile));
    pane[2] = -L * 0.5; const fan: number[] = []; for (let j = 1; j <= M; j++) fan.push(0, j, j + 1);
    glass.push(dye(make(pane, new Array((pane.length / 3) * 2).fill(0), fan), 0x4b3f33));
  };
  for (const [x, turn, k] of [[-25, 0.19, 1], [26, -0.19, 0.86]] as const) {
    shell(x, 2, turn, 44 * k, 54 * k, 46 * k, 1); shell(x, -26 * k, turn, 36 * k, 40 * k, 38 * k, 1); shell(x, -50 * k, turn, 27 * k, 27 * k, 30 * k, 1); shell(x, 8, turn, 34 * k, 30 * k, 34 * k, -1);
  }
  shell(-46, 62, 0.35, 17, 17, 18, 1); shell(-46, 64, 0.35, 15, 13, 16, -1);
  const stone = 0xc79f86;
  p.push(dye(box(112, 11, 150, 0, 5.5, -10), stone), dye(box(113, 0.8, 151, 0, 11, -10), 0xd9b8a0), dye(box(112, 3.4, 12, 0, 4, -88), stone));
  for (let i = 0; i < 18; i++) p.push(dye(box(86, 0.62, 1.4, 6, 10.4 - i * 0.6, 65.6 + i * 1.3), 0xd3ae97), dye(box(86, 10.4 - i * 0.6, 1.3, 6, (10.4 - i * 0.6) / 2 - 0.3, 65.6 + i * 1.3), stone));
  return group(solid(p, 0.38, 0.02), solid(glass, 0.15, 0.5));
}

/** 634 metres: a lattice that is a triangle at the foot and a circle higher up. */
function skytree() {
  const white = 0xdfe6ea, p: Parts = [], n = 18, line: [number, number][] = [[0, 34], [60, 27], [140, 21.5], [240, 16.5], [345, 13], [440, 9.5], [497, 6]];
  const r = (y: number) => { let i = 1; while (i < line.length - 1 && line[i][0] < y) i++; const [a, b] = [line[i - 1], line[i]]; return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]); };
  const at = (k: number, y: number): P3 => { const a = (k / n) * Math.PI * 2, tri = Math.max(0, 1 - y / 300) * 0.16, q = r(y) * (1 + tri * Math.cos(a * 3)); return [Math.cos(a) * q, y, Math.sin(a) * q]; };
  for (let y = 0; y < 490; y += 14) for (let k = 0; k < n; k++) {
    const t = Math.min(497, y + 14), w = 0.75 - y / 1100;
    p.push(dye(bar(at(k, y), at(k + 0.5, t), w, w, 5), white), dye(bar(at(k + 1, y), at(k + 0.5, t), w, w, 5), white), dye(bar(at(k - 0.5, t), at(k + 0.5, t), w * 0.6, w * 0.6, 4), white));
    if (!k) p.push(dye(rod(4.2, 4.2, 14, 0, y, 0, 10), 0xaebac2));
  }
  p.push(lathe([[13, 336], [17, 342], [23, 350], [23.6, 353], [23.6, 357], [20, 360], [10, 361]], white), lathe([[23.7, 351], [23.7, 356]], 0x33434d), lathe([[9, 440], [14, 446], [16.5, 450], [16.5, 455], [13, 458], [6, 459]], white), lathe([[16.6, 450.5], [16.6, 454]], 0x33434d));
  p.push(lathe([[4, 490], [4, 530], [3.2, 531], [3.2, 570], [2.2, 571], [2.2, 612], [0.9, 613], [0.5, 634]], 0xc9d2d8, 16));
  return group(solid(p, 0.45, 0.15));
}
/** The glass pyramid in the court of the Louvre. */
function pyramid() {
  const p: Parts = [], lines: Parts = [], R = 17.7, H = 21.6, n = 14;
  p.push(dye(new THREE.CylinderGeometry(0.01, R * Math.SQRT2, H, 4, 1).rotateY(Math.PI / 4).translate(0, H / 2, 0), 0xa9bcc4));
  for (const a of [0, 1, 2, 3]) {
    const q = (u: number, v: number): P3 => { const x = R * (u - v * u) * 1.004, z = R * (1 - v) * 1.004, c = Math.cos((a * Math.PI) / 2), s = Math.sin((a * Math.PI) / 2); return [x * c + z * s, v * H + 0.02, z * c - x * s]; };
    for (let i = -n; i <= n; i += 2) { const u = i / n; lines.push(dye(bar(q(u, 0), diag(q, u, 1), 0.07, 0.07, 3), 0xe9eef0), dye(bar(q(u, 0), diag(q, u, -1), 0.07, 0.07, 3), 0xe9eef0)); }
    lines.push(dye(bar(q(1, 0), q(1, 0.999), 0.16, 0.1, 4), 0xe9eef0));
  }
  return group(solid(p, 0.08, 0.55), solid(lines, 0.4, 0.3));
}
/** From a point on the foot of a face, along its slanting bars, to the edge of the face. */
const diag = (q: (u: number, v: number) => P3, u: number, way: 1 | -1): P3 => { const v = (1 - u * way) / 2; return q(way, v); };
/** A four-sided stone needle on a block. */
const needle = (h: number, w: number, foot: number, colour: number) => () => {
  const four = (w0: number, w1: number, y: number, t: number, c: number) => dye(new THREE.CylinderGeometry(w1 * 0.7071, w0 * 0.7071, t, 4).rotateY(Math.PI / 4).translate(0, y + t / 2, 0), c), tip = w * 0.7;
  return group(solid([...(foot ? [four(w * 2.4, w * 2.2, 0, foot * 0.35, 0x9c958a), four(w * 1.7, w * 1.6, foot * 0.35, foot * 0.65, 0xb0a89b)] : []), four(w, tip, foot, h - tip, colour), four(tip, 0.02, foot + h - tip, tip, foot ? 0xc9a13f : colour)], 0.8, 0));
};
/** Nelson on his column. */
function nelson() {
  const c = 0xb9b2a4, p: Parts = [dye(box(14, 2.2, 14, 0, 1.1, 0), c), dye(box(5.6, 9, 5.6, 0, 6, 0), c), dye(rod(1.9, 1.55, 31, 0, 10.5, 0, 20), c), dye(box(4.2, 2.4, 4.2, 0, 42.6, 0), 0x6a6250), dye(rod(1, 0.9, 1.6, 0, 43.8, 0, 12), c), dye(rod(0.7, 0.55, 3.4, 0, 45.4, 0, 10), c), dye(new THREE.SphereGeometry(0.42, 10, 8).translate(0, 49.3, 0), c), dye(box(1.5, 0.3, 0.6, 0, 49.8, 0), c)];
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) p.push(dye(box(2.2, 1.6, 5.4, x * 8.5, 3, z * 8.5), 0x3d3a34), dye(new THREE.SphereGeometry(1.1, 10, 8).translate(x * 8.5, 4.6, z * 8.5 + z * 2.2), 0x3d3a34), dye(box(3.2, 2.2, 6.6, x * 8.5, 1.1, z * 8.5), c));
  return group(solid(p, 0.85, 0));
}

/** One of the two granite towers of the Brooklyn Bridge, with its pair of pointed arches. */
function brooklyn() {
  const stone = 0xa08e76, light = 0xb3a288, p: Parts = [], s = new THREE.Shape(), W = 21.5;
  s.moveTo(-W, 0); s.lineTo(W, 0); s.lineTo(W, 50); s.lineTo(-W, 50); s.closePath();
  for (const x of [-9.3, 9.3]) { const h = new THREE.Path(); h.moveTo(x - 5.1, 3); h.lineTo(x - 5.1, 24); h.quadraticCurveTo(x - 4.6, 32, x, 37); h.quadraticCurveTo(x + 4.6, 32, x + 5.1, 24); h.lineTo(x + 5.1, 3); h.closePath(); s.holes.push(h); }
  p.push(dye(new THREE.ExtrudeGeometry(s, { depth: 12, bevelEnabled: false, curveSegments: 10 }).translate(0, 33, -6), stone), dye(box(46, 37, 17, 0, 18, 0), stone), dye(box(52, 9, 26, 0, 2, 0), 0x8d7d68));
  for (const x of [-W, 0, W]) for (const z of [-6.6, 6.6]) p.push(dye(box(3.6, 48, 1.6, x * 0.93, 57, z), light));
  p.push(dye(box(45, 1.4, 14.5, 0, 74, 0), light), dye(box(46.5, 2, 16, 0, 83, 0), light), dye(box(44, 1.2, 13.4, 0, 84.5, 0), stone));
  return group(solid(p, 0.92, 0));
}
/** A white four-sided pyramid of 260 metres with two wings. */
function transamerica() {
  const c = 0xe4e0d5, p: Parts = [], w = (y: number) => 53 * (1 - y / 262), four = (a: number, b: number, k: number, grow = 0) => dye(new THREE.CylinderGeometry((w(b) + grow) * 0.7071, (w(a) + grow) * 0.7071, b - a, 4).rotateY(Math.PI / 4).translate(0, (a + b) / 2, 0), k);
  p.push(four(9, 212, c), four(212, 260, 0xc3c9cc));
  for (let y = 11; y < 208; y += 4.1) p.push(four(y, y + 1.75, 0x2f3b45, 0.12));
  for (let i = -6; i <= 6; i++) for (const s of [-1, 1]) p.push(dye(bar([i * 4.1, 0, s * 26], [(i + 0.5) * 4.1, 9.5, s * 25], 0.5, 0.5, 5), c), dye(bar([(i + 1) * 4.1, 0, s * 26], [(i + 0.5) * 4.1, 9.5, s * 25], 0.5, 0.5, 5), c), dye(bar([s * 26, 0, i * 4.1], [s * 25, 9.5, (i + 0.5) * 4.1], 0.5, 0.5, 5), c));
  for (const s of [-1, 1]) p.push(dye(box(7, 96, 9, s * 11.5, 156, 0), c));
  p.push(dye(box(40, 9, 40, 0, 4.5, 0), 0x37424a));
  return group(solid(p, 0.6, 0.05));
}
const washington = () => {
  const c = 0xe2dccd, p: Parts = [arched(19, 17.2, 5.6, 9.1, 9.8, 0, c), dye(box(20, 0.9, 6.8, 0, 17.6, 0), c), dye(box(18.6, 4.4, 5.8, 0, 20.2, 0), c), dye(box(19.8, 0.8, 6.8, 0, 22.7, 0), c)];
  for (const x of [-1, 1]) for (const z of [-1, 1]) p.push(dye(box(2.6, 1.2, 1.2, x * 7, 3.4, z * 3.2), c), dye(rod(0.62, 0.5, 4.8, x * 7, 4, z * 3.3, 10), 0xd3ccbb), dye(new THREE.SphereGeometry(0.45, 10, 8).translate(x * 7, 9.2, z * 3.3), 0xd3ccbb), dye(box(4, 0.5, 6.6, x * 7.2, 10.2, 0), c));
  return group(solid(p, 0.85, 0));
};
/** White church on the hill of Montmartre: one tall dome among four small ones, and a bell tower behind them. */
function sacreCoeur() {
  const c = 0xe8e3d7, shade = 0xd3ccbd, dark = 0x3b4048, p: Parts = [];
  const dome = (x: number, z: number, r: number, from: number, drum: number, top: number, n: number) => {
    const high = (top - drum) * 0.8, q: [number, number][] = [[r, from], [r, drum], [r * 1.13, drum], [r * 1.13, drum + r * 0.14], [r, drum + r * 0.14]];
    for (let i = 1; i <= 12; i++) { const a = (i / 12) * 1.44; q.push([r * Math.cos(a) ** 0.78, drum + r * 0.14 + high * Math.sin(a)]); }
    const y = q[q.length - 1][1];
    q.push([r * 0.2, y], [r * 0.2, y + (top - y) * 0.45], [r * 0.27, y + (top - y) * 0.45], [0.05, top]);
    p.push(lathe(q, c, 28).translate(x, 0, z), lathe([[r * 1.09, from], [r * 1.09, from + r * 0.16], [r, from + r * 0.16]], shade, 28).translate(x, 0, z));
    const h = (drum - from) * 0.62, w = ((r * Math.PI * 2) / n) * 0.42;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      p.push(dye(box(w, h, 0.5, 0, from + (drum - from) * 0.5, r - 0.12).rotateY(a), dark), dye(new THREE.CylinderGeometry(w / 2, w / 2, 0.5, 10).rotateX(Math.PI / 2).translate(0, from + (drum - from) * 0.5 + h / 2, r - 0.12).rotateY(a), dark), dye(rod(w * 0.24, w * 0.24, h * 1.25, 0, from + (drum - from) * 0.16, r + 0.3, 6).rotateY(a + Math.PI / n), c));
    }
  };
  p.push(dye(box(37, 24, 50, 0, 6, 2), c), dye(box(47, 18, 22, 0, 6, 3), c), dye(box(39, 1.2, 52, 0, 17.6, 2), shade), dye(box(27, 9, 27, 0, 22, 0), c), dye(box(28.4, 1, 28.4, 0, 26.6, 0), shade));
  p.push(lathe([[13, -4], [13, 17], [13.6, 17], [13.6, 18], [3, 25], [0.1, 25.4]], c, 28).translate(0, 0, 27));
  // The porch with its three arches, a gable above, and two riders of green bronze.
  for (const x of [-7.4, 0, 7.4]) p.push(arched(7.4, 13, 5, 4.6, 6.4, -26.5, c).translate(x, 0, 0), dye(box(4.6, 9.4, 0.4, x, 4.7, -24.2), dark));
  p.push(dye(box(23.6, 1, 6, 0, 13.4, -26.5), shade), dye(box(22, 6, 5, 0, -3, -26.5), c), dye(box(15, 9, 4, 0, 18, -23.4), c), dye(new THREE.CylinderGeometry(0.1, 10.6, 5, 4).rotateY(Math.PI / 4).scale(1, 1, 0.27).translate(0, 25, -23.4), c), dye(box(3, 5.4, 0.5, 0, 18.4, -25.3), dark));
  for (const x of [-1, 1]) p.push(dye(box(1.1, 1.7, 3, x * 8.4, 16.4, -27), 0x5f8a78), dye(rod(0.45, 0.3, 2, x * 8.4, 17, -27, 7), 0x5f8a78), dye(new THREE.SphereGeometry(0.35, 8, 6).translate(x * 8.4, 19.3, -27), 0x5f8a78));
  for (const x of [-1, 1]) for (const z of [-12, -5, 2, 9, 16, 23]) p.push(dye(box(0.4, 8, 2.4, x * (Math.abs(z - 3) < 11 ? 23.5 : 18.5), 9, z), dark));
  dome(0, 0, 9.3, 26, 47, 83, 16);
  for (const x of [-1, 1]) for (const z of [-1, 1]) dome(x * 13.6, z * 13.6, 4.9, 18, 31, 49, 8);
  const z = 38;
  p.push(dye(box(9.4, 58, 9.4, 0, 25, z), c), dye(box(10.4, 1, 10.4, 0, 54, z), shade), dye(box(8.6, 15, 8.6, 0, 62, z), c), dye(box(10, 1, 10, 0, 69.8, z), shade));
  for (const a of [0, 1, 2, 3]) for (const x of [-2, 2]) p.push(dye(box(2, 10.5, 0.4, x, 61.5, 4.25).rotateY((a * Math.PI) / 2).translate(0, 0, z), dark));
  p.push(lathe([[4.3, 70], [4.1, 73], [3.2, 78], [1.6, 82], [0.9, 83], [0.9, 86], [1.2, 86], [0.05, 91]], c, 20).translate(0, 0, z));
  return group(solid(p, 0.85, 0));
}
/** The tallest wooden mill of the Netherlands. */
function mill() {
  const p: Parts = [], turn = new THREE.Group(), sails: Parts = [];
  p.push(lathe([[7.4, 0], [6.9, 8]], 0x8d5f4a, 8), lathe([[8.8, 8], [8.8, 8.3], [6, 8.3]], 0x5b4a3a, 8), lathe([[5.7, 8.3], [4.6, 13], [3.7, 18], [3.3, 21.5]], 0x5a5040, 8), lathe([[3.5, 21.5], [3.4, 23], [2.4, 25], [0.1, 26]], 0x4a4438, 12));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, b = ((i + 1) / 16) * Math.PI * 2; p.push(dye(bar([Math.cos(a) * 8.6, 8.3, Math.sin(a) * 8.6], [Math.cos(a) * 8.6, 9.4, Math.sin(a) * 8.6], 0.06, 0.06, 4), 0xe8e4d8), dye(bar([Math.cos(a) * 8.6, 9.4, Math.sin(a) * 8.6], [Math.cos(b) * 8.6, 9.4, Math.sin(b) * 8.6], 0.05, 0.05, 4), 0xe8e4d8)); }
  for (let y = 0; y < 2; y++) for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 8; p.push(dye(box(1.1, 1.7, 0.3, 0, 0, 0).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * 6.9, 2.8 + y * 3, Math.sin(a) * 6.9), 0xe8e4d8)); }
  p.push(dye(new THREE.CylinderGeometry(0.35, 0.45, 4, 10).rotateX(Math.PI / 2).translate(0, 22.6, -4), 0x4a3a2c));
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), at = (u: number, v: number): P3 => [c * u - s * v, s * u + c * v, 0];
    sails.push(dye(bar(at(0, 0), at(13, 0), 0.2, 0.12, 6), 0x6b3a2c), dye(bar(at(2.4, 1.9), at(12.8, 1.9), 0.05, 0.05, 4), 0xd8d2c2));
    for (let u = 2.4; u < 13; u += 0.86) sails.push(dye(bar(at(u, -0.4), at(u, 1.9), 0.045, 0.045, 4), 0xd8d2c2));
  }
  turn.add(solid(sails)); turn.name = 'turn'; turn.position.set(0, 22.6, -6);
  return group(solid(p, 0.9, 0), turn);
}

const m = new THREE.Matrix4();
export const MORE: Landmark[] = [
  {
    name: 'London Eye', lat: 51.503324, lon: -0.119535, clear: 66, look: 277, build: eye,
    move(o, t) {
      const turn = o.getObjectByName('turn')!, cabins = o.getObjectByName('cabins') as THREE.InstancedMesh, a = t * 0.012;
      turn.rotation.z = a;
      for (let i = 0; i < 32; i++) { const q = a + (i / 32) * Math.PI * 2; cabins.setMatrixAt(i, m.makeTranslation(Math.cos(q) * 63.4, 67.5 + Math.sin(q) * 63.4, 0)); }
      cabins.instanceMatrix.needsUpdate = true;
    },
  },
  { name: 'The Shard', high: true, lat: 51.504463, lon: -0.086492, clear: 34, build: shard },
  { name: 'Christ the Redeemer', high: true, lat: -22.951938, lon: -43.210522, clear: 9, look: 80, build: redeemer, move: (o, _, night) => lit(o, night, 0xffffff, 0.45) },
  { name: 'Statue of Liberty', lat: 40.689252, lon: -74.044531, clear: 30, look: 147, build: liberty, move: (o, _, night) => lit(o, night, 0xd8ffe8, 0.14) },
  { name: 'Colosseum', lat: 41.890211, lon: 12.492329, clear: 62, look: 24, build: colosseum, move: (o, _, night) => lit(o, night, 0xffb060, 0.16) },
  { name: 'Brooklyn Bridge, Manhattan tower', lat: 40.707269, lon: -73.998335, clear: 12, look: 136.3, build: brooklyn },
  { name: 'Brooklyn Bridge, Brooklyn tower', lat: 40.704104, lon: -73.994353, clear: 12, look: 136.3, build: brooklyn },
  { name: 'Brooklyn Bridge', lat: 40.705687, lon: -73.996344, look: 136.3, build: () => cables(243, 520, 46, 82, 41, 12, 9, 0.3, 0x9a9284) },
  { name: 'Washington Square Arch', lat: 40.731235, lon: -73.997103, clear: 9, look: 33, build: washington },
  { name: 'Transamerica Pyramid', high: true, lat: 37.795166, lon: -122.402785, clear: 30, look: 351, build: transamerica },
  { name: 'Sacré-Cœur', lat: 48.886674, lon: 2.343032, clear: 44, look: 176, build: sacreCoeur },
  { name: 'De Gooyer', lat: 52.366737, lon: 4.92638, clear: 10, look: 250, build: mill, move: (o, t) => { o.getObjectByName('turn')!.rotation.z = -t * 0.55; } },
  { name: 'Tokyo Skytree', high: true, lat: 35.710046, lon: 139.810711, clear: 12, build: skytree, move: (o, _, night) => lit(o, night, 0x9fb8ff, 0.35) },
  { name: 'Louvre Pyramid', lat: 48.861056, lon: 2.335845, clear: 14, look: 26, build: pyramid, move: (o, _, night) => lit(o, night, 0xffd08a, 0.5) },
  { name: 'Luxor Obelisk', lat: 48.865463, lon: 2.321125, clear: 6, look: 26, build: needle(23, 2.4, 9, 0xc9a98c) },
  { name: 'Washington Monument', high: true, lat: 38.889484, lon: -77.035279, clear: 12, build: needle(169, 16.8, 0, 0xe4e0d6) },
  { name: 'Nelson’s Column', lat: 51.50773, lon: -0.12795, clear: 9, build: nelson },
  { name: 'Sydney Opera House', lat: -33.85688, lon: 151.21527, clear: 88, look: 13, build: opera },
];
