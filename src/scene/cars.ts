import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** What a point of a car belongs to; the shader in materials.ts treats each kind of part in its own way. */
const RUBBER = 0, PAINT = 1, GLASS = 2, CHROME = 3, LAMP = 4, REAR = 5;

interface Shape {
  long: number; wide: number; /** Heights of the bonnet at its front and back, of the window line, the roof and the tail. */ nose: number; cowl: number; belt: number; roof: number; tail: number;
  /** Where along the car (from the front, 0 to 1) the windscreen starts and ends, and the rear window. */ w0: number; w1: number; r0: number; r1: number;
  wheel: number; axles: [number, number];
}
const SHAPES: Shape[] = [
  { long: 4.65, wide: 1.82, nose: 0.68, cowl: 0.93, belt: 0.96, roof: 1.44, tail: 1.0, w0: 0.285, w1: 0.455, r0: 0.69, r1: 0.86, wheel: 0.335, axles: [0.19, 0.795] },
  { long: 4.6, wide: 1.88, nose: 0.86, cowl: 1.06, belt: 1.08, roof: 1.68, tail: 1.12, w0: 0.25, w1: 0.4, r0: 0.9, r1: 0.972, wheel: 0.37, axles: [0.185, 0.8] },
  { long: 4.1, wide: 1.78, nose: 0.76, cowl: 0.99, belt: 1.02, roof: 1.5, tail: 1.05, w0: 0.24, w1: 0.41, r0: 0.86, r1: 0.965, wheel: 0.325, axles: [0.18, 0.82] },
];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A car that stands up to being looked at from the saddle. It points to -z. */
export function fineCar(kind: number): THREE.BufferGeometry {
  const S = SHAPES[kind], L = S.long, W = S.wide / 2, z = (t: number) => (t - 0.5) * L, arch: [number, number, number] = [z(S.axles[0]), z(S.axles[1]), S.wheel + 0.055];
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, part: number, colour: number, crease = 0.6) => {
    let o = g.index ? g.toNonIndexed() : g;
    o.deleteAttribute('uv');
    if (crease) { o.deleteAttribute('normal'); o = toCreasedNormals(o, crease); }
    const n = o.attributes.position.count, c = new THREE.Color(colour), col = new Float32Array(n * 3), p = new Float32Array(n).fill(part), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c.toArray(col, i * 3); if (part === PAINT) a.set(arch, i * 3); }
    o.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.setAttribute('part', new THREE.BufferAttribute(p, 1)); o.setAttribute('arch', new THREE.BufferAttribute(a, 3));
    parts.push(o);
  };
  /** A skin over a grid of points. */
  const sheet = (rows: [number, number, number][][], flip = false) => {
    const pos: number[] = [];
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < rows[i].length; j++) {
      const [a, b, c, d] = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]];
      if (flip) pos.push(...a, ...b, ...c, ...a, ...c, ...d); else pos.push(...a, ...c, ...b, ...a, ...d, ...c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  };

  // The body below the windows: cross sections from the front bumper to the back one.
  const deckAt = (t: number) => (t < S.w0 ? mix(S.nose, S.cowl, ease(0.02, S.w0, t) ** 0.8) : t < S.r1 ? mix(S.cowl, S.belt, ease(S.w0, S.w0 + 0.2, t)) : mix(S.belt, S.tail, ease(S.r1, 1, t)));
  const round = (t: number) => { const e = Math.min(t, 1 - t) * L; return e < 0.42 ? Math.sqrt(Math.max(0, 1 - (1 - e / 0.42) ** 2.6)) : 1; }; // seen from above the corners are round
  const body: [number, number, number][][] = [], N = 54;
  for (let i = 0; i <= N; i++) {
    const t = i / N, q = 0.5 - 0.5 * Math.cos(Math.PI * t), s = mix(t, q, 0.55), top = deckAt(s) - (1 - round(s)) * 0.13, w = W * mix(0.8, 1, round(s)), low = 0.2 + (1 - round(s)) * 0.14, h = top - low, row: [number, number, number][] = [];
    const side: [number, number][] = [[0.9, 0], [0.965, 0.06], [0.985, 0.25], [1, 0.52], [0.99, 0.72], [0.972, 0.84], [0.94, 0.925], [0.88, 0.968], [0.76, 0.99], [0.45, 1.012], [0, 1.02]];
    for (const [a, b] of side) row.push([-w * a, low + h * b, z(s)]);
    for (const [a, b] of side.slice(0, -1).reverse()) row.push([w * a, low + h * b, z(s)]);
    body.push(row);
  }
  add(sheet(body), PAINT, 0xffffff, 0.7);
  for (const e of [0, N]) { const r = body[e], m: [number, number, number][] = r.map(([x]) => [x, r[0][1], r[0][2]]); add(sheet([r, m], e === 0), PAINT, 0xffffff, 0.3); }
  add(new THREE.BoxGeometry(W * 2 - 0.42, 0.5, L * 0.9).translate(0, 0.42, 0), RUBBER, 0x08090a, 0); // dark inside the wheel arches

  // The cabin: glass between painted pillars, and the roof.
  const inset = W * 0.94, narrow = W * 0.735, roofAt = (t: number) => S.roof - 0.055 * ((t - (S.w1 + S.r0) / 2) / ((S.r0 - S.w1) / 2)) ** 2 * (kind === 1 ? 0.6 : 1);
  const foot = (t: number): [number, number, number] => [inset, deckAt(t) - 0.015, z(t)], head = (t: number): [number, number, number] => [narrow, roofAt(t), z(t)];
  const lerp3 = (a: number[], b: number[], t: number): [number, number, number] => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  /** The side of the cabin at u along it (0 windscreen, 1 rear window) and v up it. */
  const flank = (u: number, v: number): [number, number, number] => { const p = lerp3(foot(mix(S.w0, S.r1, u)), head(mix(S.w1, S.r0, u)), v); p[0] += Math.sin(v * Math.PI) * 0.028; return p; };
  const strip = (u0: number, u1: number, v0: number, v1: number, part: number, colour: number, out = 0) => {
    const n = Math.max(1, Math.ceil((u1 - u0) * 10));
    for (const s of [1, -1]) {
      const rows: [number, number, number][][] = [];
      for (let i = 0; i <= n; i++) rows.push([0, 0.33, 0.67, 1].map((k) => { const p = flank(mix(u0, u1, i / n), mix(v0, v1, k)); return [(p[0] + out) * s, p[1], p[2]]; }));
      add(sheet(rows, s > 0), part, colour, 0.5);
    }
  };
  const posts = kind === 1 ? [0, 0.07, 0.36, 0.4, 0.68, 0.72, 0.94, 1] : [0, 0.08, 0.45, 0.49, 0.86, 1];
  strip(0, 1, 0, 0.07, PAINT, 0xffffff); strip(0, 1, 0.93, 1, PAINT, 0xffffff);
  for (let i = 0; i + 1 < posts.length; i++) {
    const glass = i % 2 === 1, end = i === 0 || i === posts.length - 2;
    strip(posts[i], posts[i + 1], 0.07, 0.93, glass ? GLASS : end ? PAINT : RUBBER, glass ? 0x0a0d0f : end ? 0xffffff : 0x0c0d0e);
  }
  strip(0.05, 0.95, 0.045, 0.085, CHROME, 0x8f9498, 0.006);
  for (const [a, b, back] of [[S.w0, S.w1, false], [S.r1, S.r0, true]] as const) {
    const rows: [number, number, number][][] = [];
    for (let i = 0; i <= 6; i++) { const f = foot(a), h = head(b), k = i / 6, e = lerp3(f, h, k); rows.push([-1, -0.8, -0.4, 0, 0.4, 0.8, 1].map((x) => [e[0] * x, e[1] + 0.012 * (1 - x * x), e[2] + (back ? 1 : -1) * 0.07 * (1 - x * x) * (1 - 0.35 * k)])); }
    add(sheet(rows, back), GLASS, 0x0a0d0f, 0.8);
    if (!back) for (const x of [-0.42, 0.2]) { const p = lerp3(foot(a), head(b), 0.08); add(new THREE.BoxGeometry(0.62, 0.012, 0.02).rotateZ(0.1).translate(x, p[1] + 0.03, p[2] - 0.09), RUBBER, 0x101112, 0); }
  }
  const lid: [number, number, number][][] = [];
  for (let i = 0; i <= 10; i++) { const t = mix(S.w1, S.r0, i / 10), h = head(t), end = i === 0 ? -0.06 : i === 10 ? 0.06 : 0; lid.push([-1, -0.92, -0.7, -0.35, 0, 0.35, 0.7, 0.92, 1].map((x) => [h[0] * x, h[1] + 0.052 * (1 - Math.abs(x) ** 3), h[2] + end * (1 - x * x)])); }
  add(sheet(lid), PAINT, 0xffffff, 0.8);

  // Lamps, grille, bumpers, plates, mirrors and handles.
  const fz = z(0), bz = z(1), blob = (x: number, y: number, zz: number, a: number, b: number, c: number, part: number, colour: number) => add(new THREE.SphereGeometry(1, 14, 10).scale(a, b, c).translate(x, y, zz), part, colour, 0);
  for (const s of [-1, 1]) {
    blob(s * W * 0.7, S.nose - 0.075, fz + 0.12, 0.23, 0.062, 0.14, GLASS, 0x15181a);
    blob(s * W * 0.72, S.nose - 0.075, fz + 0.085, 0.13, 0.042, 0.125, LAMP, 0xfff3d8);
    blob(s * W * 0.73, S.tail - 0.14, bz - 0.09, 0.22, kind === 1 ? 0.13 : 0.07, 0.115, REAR, 0x8f0d0d);
    const m = flank(0.13, 0.08); blob(s * (m[0] + 0.12), m[1] + 0.06, m[2], 0.1, 0.068, 0.055, PAINT, 0xffffff); blob(s * (m[0] + 0.12), m[1] + 0.06, m[2] + 0.03, 0.084, 0.054, 0.034, CHROME, 0x9aa2a8);
    for (const u of [0.42, 0.72]) add(new THREE.CapsuleGeometry(0.013, 0.13, 3, 8).rotateX(Math.PI / 2).translate(s * (W + 0.004), S.belt - 0.13, z(mix(S.w0, S.r1, u))), CHROME, 0x9a9ea2, 0);
  }
  add(new THREE.BoxGeometry(W * 0.82, 0.12, 0.1).translate(0, S.nose - 0.14, fz + 0.03), RUBBER, 0x0b0c0d, 0);
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(W * 0.8, 0.008, 0.02).translate(0, S.nose - 0.18 + i * 0.04, fz - 0.025), CHROME, 0x8b9094, 0);
  add(new THREE.BoxGeometry(W * 1.35, 0.11, 0.09).translate(0, 0.33, fz + 0.045), RUBBER, 0x111213, 0); add(new THREE.BoxGeometry(W * 1.35, 0.12, 0.09).translate(0, 0.35, bz - 0.045), RUBBER, 0x111213, 0);
  add(new THREE.BoxGeometry(0.42, 0.115, 0.012).translate(0, S.tail - 0.33, bz + 0.012), RUBBER, 0xd9dad4, 0); add(new THREE.BoxGeometry(0.42, 0.115, 0.012).translate(0, 0.46, fz - 0.012), RUBBER, 0xd9dad4, 0);

  // Wheels: a tyre with a round shoulder and a rim with five double spokes.
  const R = S.wheel, tyre = new THREE.LatheGeometry([[0.62, -0.085], [0.8, -0.108], [0.94, -0.104], [0.99, -0.082], [1, -0.04], [1, 0.04], [0.99, 0.082], [0.94, 0.104], [0.8, 0.108], [0.62, 0.085]].map(([r, y]) => new THREE.Vector2(r * R, y)), 26);
  for (const s of [-1, 1]) for (const a of S.axles) {
    const put = (g: THREE.BufferGeometry, part: number, colour: number) => add(g.rotateZ(-s * Math.PI / 2).translate(s * (W - 0.115), R, z(a)), part, colour, 0);
    put(tyre.clone(), RUBBER, 0x131414);
    put(new THREE.CylinderGeometry(R * 0.6, R * 0.6, 0.03, 20), RUBBER, 0x1b1d1f);
    put(new THREE.TorusGeometry(R * 0.62, 0.012, 6, 26).rotateX(Math.PI / 2).translate(0, 0.088, 0), CHROME, 0xa9aeb2);
    put(new THREE.CylinderGeometry(R * 0.13, R * 0.16, 0.05, 12).translate(0, 0.075, 0), CHROME, 0x9da2a6);
    for (let i = 0; i < 5; i++) for (const o of [-0.13, 0.13]) { const w = (i / 5) * Math.PI * 2 + o; put(new THREE.BoxGeometry(0.026, 0.03, R * 0.52).translate(0, 0.07, R * 0.36).rotateY(w), CHROME, 0xa4a9ad); }
  }
  return mergeGeometries(parts)!;
}
