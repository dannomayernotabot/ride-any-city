import * as THREE from 'three';
import { waterMaterial as lake } from '../../scene/water';
import type { Landmark } from '../index';
import { bar, box, dye, flood, group, join, lathe, lights, made, ngon, type P2, type P3, type Parts, plate, prism, rect, rod, shine } from '../kit';

// First Hill: the Sorrento Hotel (1909) around its court, the Frye Art Museum, and St James Cathedral (1907) between them.

const pi = Math.PI, tau = pi * 2, sides = [-1, 1];
const terracotta = 0xcfc3a6, stucco = 0xc9c3b6, red = 0x754239, slate = 0x3a3d40, leaf = 0x4a6a37;
type G = THREE.BufferGeometry;
const CUBE = new THREE.BoxGeometry().toNonIndexed(), CORNERS = CUBE.attributes.position.array, SIDES = CUBE.attributes.normal.array, tone = new THREE.Color();
/** A box in one colour. There are a thousand of them here, so they are written down directly. sunk: it sits on a wall and needs no back. */
function block(w: number, h: number, d: number, x: number, y: number, z: number, c: number, sunk = false): G {
  const n = sunk ? 90 : 108, pos = new Float32Array(n), nor = new Float32Array(n), col = new Float32Array(n), g = new THREE.BufferGeometry(); tone.set(c);
  for (let i = 0; i < n; i += 3) { const k = sunk && i >= 72 ? i + 18 : i; pos[i] = CORNERS[k] * w + x; pos[i + 1] = CORNERS[k + 1] * h + y; pos[i + 2] = CORNERS[k + 2] * d + z; nor[i] = SIDES[k]; nor[i + 1] = SIDES[k + 1]; nor[i + 2] = SIDES[k + 2]; col[i] = tone.r; col[i + 1] = tone.g; col[i + 2] = tone.b; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const slab = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => block(w, h, d, x, y, z, c, true);
const beam = (a: P3, b: P3, r: number, c: number, n = 4, t = r) => dye(bar(a, b, r, t, n), c);
const oval = (x: number, y: number, z: number, a: number, b: number, d: number, c: number, n = 7) => dye(new THREE.SphereGeometry(1, n, Math.ceil(n * 0.55)).scale(a, b, d).translate(x, y, z), c);
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1) - 0.5) * w);
const shape = (p: P2[]) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
const noise = (i: number) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5; return v - Math.floor(v); };

/** Flat four-sided pieces, for walls that are too many to make of boxes. */
function quads(list: P3[][], colour: number): G {
  const pos: number[] = [];
  for (const [a, b, c, d] of list) for (const p of [a, b, c, a, c, d]) pos.push(...p);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return dye(g, colour);
}
const flat = (x0: number, x1: number, y0: number, y1: number, z: number): P3[] => [[x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z]];
/** Half a ring in the wall, over an arch. */
function hoop(r: number, w: number, y: number, z: number, d: number, c: number, rise = 1) {
  const a = new THREE.Shape(); a.absarc(0, 0, r + w, 0, pi, false); a.absarc(0, 0, r, pi, 0, true);
  return plate(a, d, z, c, 7).scale(1, rise, 1).translate(0, y, 0);
}
/** An opening with a round top. */
function arched(w: number, h: number, y: number, z: number, d: number, c: number) {
  const p = shape([[-w / 2, 0], [w / 2, 0], [w / 2, h - w / 2]]); p.absarc(0, h - w / 2, w / 2, 0, pi, false);
  return plate(p, d, z, c, 6).translate(0, y, 0);
}

const STROKES: Record<string, number[][]> = {
  A: [[0, 0, 0.5, 1, 1, 0], [0.2, 0.36, 0.8, 0.36]], E: [[1, 1, 0, 1, 0, 0, 1, 0], [0, 0.52, 0.85, 0.52]], F: [[1, 1, 0, 1, 0, 0], [0, 0.52, 0.85, 0.52]],
  H: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 0.5, 1, 0.5]], L: [[0, 1, 0, 0, 1, 0]], M: [[0, 0, 0, 1, 0.5, 0.3, 1, 1, 1, 0]], N: [[0, 0, 0, 1, 1, 0, 1, 1]],
  O: [[0.3, 0, 0, 0.25, 0, 0.75, 0.3, 1, 0.7, 1, 1, 0.75, 1, 0.25, 0.7, 0, 0.3, 0]], R: [[0, 0, 0, 1, 0.75, 1, 1, 0.85, 1, 0.62, 0.75, 0.47, 0, 0.47], [0.55, 0.47, 1, 0]],
  S: [[1, 0.85, 0.75, 1, 0.25, 1, 0, 0.8, 0.08, 0.6, 0.92, 0.4, 1, 0.2, 0.75, 0, 0.25, 0, 0, 0.15]], T: [[0, 1, 1, 1], [0.5, 1, 0.5, 0]], U: [[0, 1, 0, 0.2, 0.28, 0, 0.72, 0, 1, 0.2, 1, 1]], Y: [[0, 1, 0.5, 0.5, 1, 1], [0.5, 0.5, 0.5, 0]],
};
/** Plain letters of bars, to be read from the front. Each is h high, and stands d out of the wall at z, or lies flat on it. */
function letters(text: string, h: number, x: number, y: number, z: number, c: number, thick = 0.13, d = 0, wide = 0.62, gap = 0.4): Parts {
  const out: Parts = [], step = h * (wide + gap), from = ((text.length - 1) * step + h * wide) / 2;
  [...text].forEach((l, i) => {
    for (const s of STROKES[l] ?? []) for (let k = 0; k + 3 < s.length; k += 2) {
      const ax = from - i * step - s[k] * h * wide, ay = s[k + 1] * h, bx = from - i * step - s[k + 2] * h * wide, by = s[k + 3] * h, t = h * thick;
      const l = Math.hypot(bx - ax, by - ay) + t * 0.8;
      out.push((d ? dye(box(l, t, d), c) : quads([flat(-l / 2, l / 2, -t / 2, t / 2, 0)], c)).rotateZ(Math.atan2(by - ay, bx - ax)).translate(x + (ax + bx) / 2, y + (ay + by) / 2, z));
    }
  });
  return out;
}

// ---- things that grow
// Leaves and grasses are painted on one sheet. A bush is a body that wears the painted leaves, with cards of sprigs standing out of it, so that no edge is smooth. Grass is cards alone.

let painted: THREE.CanvasTexture | undefined;
/** On the left one square metre of clipped leaves, on the right sprigs (above) and blades of grass (below) with nothing behind them. */
function plants() {
  if (painted) return painted;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const ctx = c.getContext('2d')!, cell = (x: number, y: number, w: number, h: number, paint: () => void) => { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); paint(); ctx.restore(); };
  const blade = (x: number, y: number, l: number, w: number, a: number, light: number, bend = 0) => {
    const u = Math.cos(a), v = Math.sin(a), tx = x + u * l - v * bend, ty = y + v * l + u * bend, mx = x + u * l * 0.5, my = y + v * l * 0.5;
    ctx.fillStyle = `rgb(${light * 0.86},${light},${light * 0.68})`; ctx.beginPath(); ctx.moveTo(x + v * w * 0.6, y - u * w * 0.6); ctx.quadraticCurveTo(mx + v * w, my - u * w, tx, ty); ctx.quadraticCurveTo(mx - v * w, my + u * w, x - v * w * 0.6, y + u * w * 0.6); ctx.fill();
  };
  cell(0, 0, 512, 512, () => {
    ctx.fillStyle = 'rgb(52,62,36)'; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1500; i++) blade(noise(i) * 540 - 14, noise(i + 0.5) * 540 - 14, 15 + 11 * noise(i + 0.2), 5 + 3 * noise(i + 0.7), noise(i + 0.9) * tau, 74 + 125 * (i / 1500) * (0.55 + 0.6 * noise(i + 0.4)));
  });
  cell(512, 0, 512, 256, () => {
    for (let i = 0; i < 620; i++) { const t = noise(i), high = 190 * (0.3 + 0.7 * Math.sqrt(Math.sin(t * pi))) * noise(i + 0.5) ** 1.4; blade(520 + t * 496, 256 - high * (1 - i / 1400), 17 + 12 * noise(i + 0.2), 5.5 + 3 * noise(i + 0.7), -pi / 2 + (noise(i + 0.9) - 0.5) * 2.6, 84 + 120 * (i / 620) * (0.55 + 0.6 * noise(i + 0.4))); }
  });
  cell(512, 256, 512, 256, () => {
    for (let i = 0; i < 90; i++) blade(520 + noise(i + 0.2) * 496, 514, 40 + 60 * noise(i + 0.7), 5, -pi / 2 + (noise(i) - 0.5) * 0.6, 70 + 40 * noise(i + 0.4));
    for (let i = 0; i < 170; i++) { const lean = (noise(i + 0.9) - 0.5) * 0.7; blade(556 + noise(i) * 424, 514, 110 + 130 * noise(i + 0.3) * (1 - Math.abs(lean)), 3 + 2.4 * noise(i + 0.6), -pi / 2 + lean, 92 + 140 * (i / 170) * (0.6 + 0.5 * noise(i + 0.4)), lean * 70 + 24 * (noise(i + 0.1) - 0.5)); }
  });
  painted = new THREE.CanvasTexture(c); painted.colorSpace = THREE.SRGBColorSpace; painted.anisotropy = 8;
  return painted;
}
/** A corner: place, the way it takes the light from, its place on the sheet, how bright. */
type Corner = [P3, P3, number, number, number];
/** A place in the square of leaves, both from 0 to 1. */
const leafy = (u: number, v: number): P2 => [0.004 + 0.492 * u, 0.006 + 0.988 * v];
function sheaf(colour: number) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], c = new THREE.Color(colour).multiplyScalar(2.2);
  const put = (...l: Corner[]) => { for (const [p, n, u, v, k] of l) { pos.push(...p); nor.push(...n); uv.push(u, v); col.push(c.r * k, c.g * k, c.b * k); } };
  return {
    /** A piece of a body, seen from outside only. */
    piece(...l: Corner[]) {
      for (let i = 1; i + 1 < l.length; i++) {
        const [a, b, d] = [l[0], l[i], l[i + 1]], [p, q, r] = [a[0], b[0], d[0]], u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
        const out = (u[1] * v[2] - u[2] * v[1]) * a[1][0] + (u[2] * v[0] - u[0] * v[2]) * a[1][1] + (u[0] * v[1] - u[1] * v[0]) * a[1][2]; if (out > 0) put(a, b, d); else put(a, d, b);
      }
    },
    /** A card, seen from both sides: the middle of its foot, half its width, its height. low and high: how bright it is there. */
    card(grass: boolean, [x, y, z]: P3, s: P3, h: P3, n: P3, low: number, high: number, flip: boolean) {
      const v = grass ? 0.004 : 0.506, u0 = flip ? 0.996 : 0.504, u1 = flip ? 0.504 : 0.996, a: Corner = [[x - s[0], y - s[1], z - s[2]], n, u0, v, low], b: Corner = [[x + s[0], y + s[1], z + s[2]], n, u1, v, low], top = v + 0.49;
      const d: Corner = [[x + s[0] + h[0], y + s[1] + h[1], z + s[2] + h[2]], n, u1, top, high], e: Corner = [[x - s[0] + h[0], y - s[1] + h[1], z - s[2] + h[2]], n, u0, top, high];
      put(a, b, d, a, d, e, a, d, b, a, e, d);
    },
    done() {
      const g = new THREE.BufferGeometry(); for (const [name, list, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]] as [string, number[], number][]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
      return g;
    },
  };
}
/** A round clipped bush. */
function bush(x: number, y: number, z: number, a: number, h: number, b: number, c = leaf): G {
  const s = sheaf(c), seed = Math.abs(x * 31 + z * 17 + y), ball = new THREE.IcosahedronGeometry(1, 1).attributes.position, mean = (a + h + b) / 3, size = Math.min(0.6, Math.max(0.22, mean * 0.6));
  const at = (u: number, v: number, w: number, k: number): P3 => { const r = k * (1 + 0.04 * Math.sin(u * 5 + seed) * Math.cos(w * 4 + v * 3)); return [x + u * a * r, y + v * h * r, z + w * b * r]; };
  for (let i = 0; i < ball.count; i += 3) {
    const u = noise(i + seed) * (1 - size), v = noise(i + seed + 0.5) * (1 - size);
    s.piece(...[0, 1, 2].map((j): Corner => { const [p, q, r] = [ball.getX(i + j), ball.getY(i + j), ball.getZ(i + j)]; return [at(p, q, r, 0.93), [p / a, q / h + 0.25, r / b], ...leafy(u + (j % 2) * size, v + (j > 1 ? size : 0)), 0.62 + 0.38 * q]; }));
  }
  const n = mean > 0.6 ? 34 : 22;
  for (let i = 0; i < n; i++) {
    const q = 1 - (1.65 * (i + 0.5)) / n, k = Math.sqrt(1 - q * q), t = i * 2.4 + seed, d: P3 = [Math.cos(t) * k, q, Math.sin(t) * k], e = noise(i + seed) * tau, l = 0.07 + mean * 0.14, w = 0.12 + mean * 0.3;
    const side: P3 = [(-Math.sin(t) * Math.cos(e) - Math.cos(t) * q * Math.sin(e)) * w, k * Math.sin(e) * w, (Math.cos(t) * Math.cos(e) - Math.sin(t) * q * Math.sin(e)) * w];
    s.card(false, at(...d, 0.88), side, [d[0] * l, d[1] * l + 0.02, d[2] * l], [d[0], d[1] + 0.3, d[2]], 0.6 + 0.35 * q, 0.75 + 0.4 * q, i % 2 > 0);
  }
  return s.done();
}
/** A slender tree clipped to a cone, or with a belly to a column. */
function cone(x: number, y: number, z: number, r: number, h: number, c = 0x35502b, belly = 0): G {
  const s = sheaf(c), seed = Math.abs(x * 13 + z * 29), rings = [0, 0.12, 0.32, 0.56, 0.8, 1], thick = (e: number) => Math.max(0.01, r * (1 - e + belly * Math.sin(e * pi)));
  const at = (e: number, i: number): Corner => { const t = (i / 9) * tau, k = thick(e) * 0.92; return [[x + Math.cos(t) * k, y + e * h * 0.97, z + Math.sin(t) * k], [Math.cos(t), 0.35, Math.sin(t)], 0, 0, 0.65 + 0.35 * e]; }, on = ([p, n, , , k]: Corner, u: number, v: number): Corner => [p, n, ...leafy(u, v), k];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) { const u = noise(i * 3 + j) * 0.7, tall = Math.min(1, (rings[j + 1] - rings[j]) * h); s.piece(on(at(rings[j], i), u, 0), on(at(rings[j], i + 1), u + 0.3, 0), on(at(rings[j + 1], i + 1), u + 0.3, tall), on(at(rings[j + 1], i), u, tall)); }
  const n = Math.round(10 + h * 5);
  for (let i = 0; i < n; i++) { const e = 0.98 * (1 - Math.sqrt((i + 0.4) / n)), t = i * 2.4 + seed, u = Math.cos(t), v = Math.sin(t), k = thick(e) * 0.8, w = 0.05 + thick(e) * 0.5, l = Math.min(0.3, thick(e) * 0.5 + 0.03); s.card(false, [x + u * k, y + e * h, z + v * k], [-v * w, 0, u * w], [u * l * 0.55, l * 1.3, v * l * 0.55], [u, 0.4, v], 0.65 + 0.3 * e, 0.8 + 0.35 * e, i % 2 > 0); }
  return s.done();
}
/** A clipped hedge along a line, w thick and h high. The foot may rise by lift towards the end. */
function hedge(ax: number, az: number, bx: number, bz: number, y: number, w: number, h: number, c = leaf, lift = 0): G {
  const s = sheaf(c), long = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / long, dz = (bz - az) / long, n = Math.max(1, Math.round(long / 0.5)), seed = Math.abs(ax * 7 + bz * 3), step = Math.min(1, long / n), shelf = Math.min(1, h * 0.9);
  // The outline across: place, direction, light. Then what of the painted square each strip takes.
  const rim: [P2, P2, number][] = [[[-1, 0], [-1, 0.1], 0.55], [[-0.97, 0.88], [-0.9, 0.5], 0.85], [[-0.62, 1], [-0.3, 1], 1], [[0.62, 1], [0.3, 1], 1], [[0.97, 0.88], [0.9, 0.5], 0.85], [[1, 0], [1, 0.1], 0.55]], strips: P2[] = [[0, shelf], [0.1, 0.35], [0.2, Math.min(1, 0.2 + w * 0.6)], [0.35, 0.1], [shelf, 0]];
  const spot = (u: number, e: number, v: number): P3 => [ax + dx * u - dz * e * w * 0.5, y + v * h + (lift * u) / long, az + dz * u + dx * e * w * 0.5], way = ([e, v]: P2): P3 => [-dz * e, v, dx * e];
  const at = (i: number, k: number, u: number, v: number): Corner => { const [[e, up], d, light] = rim[k], a = noise(i * 7 + k + seed) - 0.5; return [spot((i / n) * long, e * (1 + 0.07 * a), up * (1 + 0.05 * a)), way(d), ...leafy(u, v), light]; };
  for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) { const u = noise(i + k * 9 + seed) * (1 - step), [v0, v1] = strips[k]; s.piece(at(i, k, u, v0), at(i + 1, k, u + step, v0), at(i + 1, k + 1, u + step, v1), at(i, k + 1, u, v1)); }
  for (const i of [0, n]) { const d = i ? 1 : -1; s.piece(...rim.map(([[e, v], , light], k): Corner => [at(i, k, 0, 0)[0], [dx * d, 0.1, dz * d], ...leafy((e + 1) * 0.5 * Math.min(1, w), v * shelf), light])); }
  const l = Math.min(0.16, h * 0.35), half = Math.min(0.36, long / 2);
  for (let i = 0; i < n * 3; i++) {
    const u = Math.min(long - half * 0.8, Math.max(half * 0.8, ((i + noise(i + seed)) / (n * 3)) * long)), e = [-0.86, 0.1, 0.86][i % 3], t = (noise(i + seed + 0.5) - 0.5) * (e < 0.2 && e > 0 ? 3 : 0.5), a = Math.cos(t) * half, b = Math.sin(t) * half, o = e * l * 0.5;
    s.card(false, spot(u, e, Math.abs(e) > 0.5 ? 0.88 : 0.95), [dx * a - dz * b, 0, dz * a + dx * b], [-dz * o, l * (0.8 + 0.5 * noise(i)), dx * o], way([e * 0.6, 1]), 0.85, 1.12, i % 2 > 0);
  }
  return s.done();
}
/** Tall soft grass along a line, in a low bed of green. The foot may rise by lift towards the end. */
function grass(ax: number, az: number, bx: number, bz: number, y: number, w: number, h: number, c: number, lift = 0): G {
  const s = sheaf(c), long = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / long, dz = (bz - az) / long, n = Math.max(3, Math.round(long * 6)), seed = Math.abs(ax * 3 + az * 7 + bz);
  const beds = Math.ceil(long), bed = (i: number, k: number, u: number, v: number): Corner => { const o = (k - 1) * w * 0.55, t = (i / beds) * long; return [[ax + dx * t - dz * o, y + (lift * t) / long + (k === 1 ? 0.26 * h : 0), az + dz * t + dx * o], [-dz * (k - 1), 1, dx * (k - 1)], ...leafy(u, v), 0.6]; };
  for (let i = 0; i < beds; i++) for (const k of [0, 1]) { const u = (i % 2) * 0.5; s.piece(bed(i, k, u, k * 0.5), bed(i + 1, k, u + 0.5, k * 0.5), bed(i + 1, k + 1, u + 0.5, k * 0.5 + 0.4), bed(i, k + 1, u, k * 0.5 + 0.4)); }
  for (let i = 0; i < n; i++) {
    const half = Math.min(long * 0.5, 0.42 + 0.2 * noise(i + seed)), u = Math.min(long - half * 0.8, Math.max(half * 0.8, ((i + noise(i * 3 + seed)) / n) * long)), e = [-0.3, 0.06, 0.34][i % 3] * w, t = (noise(i + seed + 0.5) - 0.5) * 1.5, a = Math.cos(t) * half, b = Math.sin(t) * half, tall = h * (0.78 + 0.34 * noise(i * 5 + seed)), o = e * 0.35;
    s.card(true, [ax + dx * u - dz * e, y + (lift * u) / long, az + dz * u + dx * e], [dx * a - dz * b, 0, dz * a + dx * b], [-dz * o, tall, dx * o], [-dz * e * 0.3, 1, dx * e * 0.3], 0.55, 1.6, i % 2 > 0);
  }
  return s.done();
}
/** While a place is built, what grows lies among the other dull things. It is told by its places on the painted sheet and becomes a mesh of its own. */
function dullAndGreen(parts: Parts) {
  const map = plants(), skin = new THREE.MeshLambertMaterial({ map, alphaTest: 0.4, vertexColors: true, emissiveMap: map, emissive: 0x7c8a4c, emissiveIntensity: 0 }), green = new THREE.Mesh(join(parts.filter((g) => g.attributes.uv)), skin);
  skin.defines = { ...skin.defines, SHEET: '' }; // light goes by the direction a card is given, so none turns black because it faces away from the sun
  green.castShadow = green.receiveShadow = true; green.name = 'green';
  return [made(parts.filter((g) => !g.attributes.uv), 'copper'), green];
}
/** At night the lamps around leave a little light on the leaves. */
const tend = (o: THREE.Object3D, night: number) => { ((o.getObjectByName('green') as THREE.Mesh).material as THREE.MeshLambertMaterial).emissiveIntensity = night * 0.09; };
/** Paints what looks down in another colour: the undersides of arches lie in the dark. */
function below(g: G, c: number): G {
  const n = g.attributes.normal, col = g.attributes.color; tone.set(c);
  for (let i = 0; i < n.count; i++) if (n.getY(i) < -0.25) col.setXYZ(i, tone.r, tone.g, tone.b);
  return g;
}
/** Each face in its own tone. */
function shaded(g: G, c: number, seed: number, spread: number): G {
  const out = dye(g, c), col = out.attributes.color.array as Float32Array;
  for (let i = 0; i < col.length; i += 9) { const k = 1 - spread / 2 + spread * noise(i + seed); for (let j = i; j < i + 9; j++) col[j] *= k; }
  return out;
}
/** A windmill palm: a shaggy stem and a round crown of stiff fans. */
function palm(x: number, y: number, z: number, h: number): Parts {
  const out: Parts = [dye(rod(0.15, 0.12, 0.5, x, y, z, 7), 0x4c4034), dye(rod(0.12, 0.19, h - 0.5, x, y + 0.5, z, 7), 0x57493a)], tris: number[] = [], seed = x * 5 + z;
  for (let i = 0; i < 23; i++) {
    const a = i * 2.4 + seed, up = 0.95 - (i / 23) * 1.55, out_ = new THREE.Vector3(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up)), side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), face = out_.clone().cross(side);
    const foot = new THREE.Vector3(x, y + h - 0.1, z), stalk = 0.62 + 0.2 * noise(i + seed), hub = foot.clone().addScaledVector(out_, stalk);
    const tri = (...p: THREE.Vector3[]) => { for (const v of p) tris.push(v.x, v.y, v.z); };
    tri(foot.clone().addScaledVector(side, 0.02), foot.clone().addScaledVector(side, -0.02), hub);
    for (let k = 0; k < 7; k++) {
      const at = (t: number, r: number, drop: number) => hub.clone().addScaledVector(out_, Math.cos(t) * r).addScaledVector(side, Math.sin(t) * r).addScaledVector(face, -drop).add(new THREE.Vector3(0, -drop * 0.8, 0));
      const t = (k / 6 - 0.5) * 3.8, r = 0.62 + 0.1 * noise(k + i * 9);
      tri(hub, at(t - 0.2, r * 0.62, 0.02), at(t, r, 0.17)); tri(hub, at(t, r, 0.17), at(t + 0.2, r * 0.62, 0.02));
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3)); g.computeVertexNormals();
  out.push(shaded(g, 0x648845, seed, 0.45));
  return out;
}

/** Calm water: the game's own, as in the locks, with no shore near it. */
function pool(parts: Parts) {
  const g = join(parts), col = g.getAttribute('color'), tint = new THREE.BufferAttribute(new Float32Array(col.count * 4), 4);
  for (let i = 0; i < col.count; i++) tint.setXYZW(i, col.getX(i) ** 0.455, col.getY(i) ** 0.455, col.getZ(i) ** 0.455, 0.25);
  g.setAttribute('tint', tint); g.setAttribute('grid', new THREE.BufferAttribute(new Float32Array(col.count * 2).fill(99), 2));
  const m = lake(), compile = m.onBeforeCompile;
  m.customProgramCacheKey = () => 'lock water';
  m.onBeforeCompile = (shader, renderer) => {
    compile.call(m, shader, renderer);
    shader.fragmentShader = '#ifndef USE_FOG\nconst vec3 fogColor = vec3(.34, .43, .51);\n#endif\n' + shader.fragmentShader;
  };
  return new THREE.Mesh(g, m);
}

// ---- the Sorrento Hotel
// Two wings along Madison Street and Terry Avenue meet behind a court that opens to the crossing. The model looks out of the court, so the wings run
// at 45 degrees. They are made in the frame of the streets and turned as a whole, so that the courses of brick lie true.
// In a wing, t runs out from the middle and q towards the court. s: 1 along Madison, -1 along Terry.

const COURT = 2.6, FLOOR = 3.25, SILL = 5.15, LOGGIA = 18, BELT = 21.3, ATTIC = 24.1;
/** The ends of the wings: middle and width. They close the corners on both sides. */
const END = -10.655, WIDE = 13.5;
type Face = 'court' | 'end' | 'back' | 'in';
type Put = (to: Parts, ...g: Parts) => void;

function sorrento() {
  const brick: Parts = [], stone: Parts = [], dull: Parts = [], glass: Parts = [], lamps: Parts = [], faced: Parts = [];
  const spin = { court: [0, -pi / 2], end: [-pi / 2, 0], back: [pi, pi / 2], in: [pi / 2, pi] } as const;
  /** A wall somewhere: put() sets parts on it, dots() lays the pattern of the bricks over pieces of it. */
  const stand = (m: THREE.Matrix4): { put: Put; dots: (l: P3[][]) => void } => ({
    put: (to, ...g) => { for (const p of g) to.push(p.applyMatrix4(m)); },
    dots: (l) => {
      const g = quads(l, 0xffffff), p = g.attributes.position, uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / 0.7; uv[i * 2 + 1] = p.getY(i) / 0.6; }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); faced.push(g.translate(0, 0, -0.012).applyMatrix4(m));
    },
  });
  const at = (s: number, face: Face, t: number, q: number) => stand(new THREE.Matrix4().makeRotationY(spin[face][s > 0 ? 0 : 1]).setPosition(s > 0 ? t : q, 0, s > 0 ? -q : -t));
  /** The parts in the middle and all that stands in the court lie across the streets' frame. */
  const mid: Put = (to, ...g) => { for (const p of g) to.push(p.rotateY(-pi / 4)); };
  let count = 0;
  /** What fills an opening: a dark frame, two sashes, and here and there a curtain that is lit at night. */
  const sash = (put: Put, x: number, y: number, w: number, h: number, z: number, blind = false) => {
    const half = h * 0.5, i = count++;
    put(dull, quads([flat(x - w / 2, x + w / 2, y, y + h, z)], 0x333c3a));
    if (blind) { put(dull, quads(row(9, h - 0.3).map((v) => [[x - w / 2 + 0.07, y + h / 2 + v - 0.07, z - 0.09], [x + w / 2 - 0.07, y + h / 2 + v - 0.07, z - 0.09], [x + w / 2 - 0.07, y + h / 2 + v + 0.07, z - 0.02], [x - w / 2 + 0.07, y + h / 2 + v + 0.07, z - 0.02]] as P3[]), 0x4a4f4c)); return; }
    put(glass, quads([flat(x - w / 2 + 0.075, x + w / 2 - 0.075, y + 0.09, y + half - 0.03, z - 0.02), flat(x - w / 2 + 0.075, x + w / 2 - 0.075, y + half + 0.03, y + h - 0.075, z - 0.05)], 0x8ba0a8));
    if (noise(i) < 0.42) {
      const l = noise(i + 0.3) < 0.4 ? [flat(x - w / 2 + 0.09, x + w / 2 - 0.09, y + h * 0.62, y + h - 0.09, z - 0.06)] : [flat(x - w / 2 + 0.09, x - w * 0.2, y + 0.1, y + h - 0.09, z - 0.06), flat(x + w * 0.2, x + w / 2 - 0.09, y + 0.1, y + h - 0.09, z - 0.06)];
      put(lamps, quads(l, 0xcfc6b2));
    }
  };
  /** A wall of brick with true openings. xs: middles of the windows, rows: sill and height. */
  const wall = (a: ReturnType<typeof at>, w: number, y0: number, y1: number, xs: number[], rows: P2[], o: { ww?: number; dots?: boolean; blind?: number; sills?: 'one' | 'each' | 'plain' | 'none'; c?: number } = {}) => {
    const { ww = 1.06, dots = true, blind = -1, sills = 'each' } = o, deep = 0.2, face: P3[][] = [], rest: P3[][] = [];
    let from = -w / 2;
    for (const x of xs) {
      face.push(flat(from, x - ww / 2, y0, y1, 0)); from = x + ww / 2;
      let y = y0;
      for (const [v, h] of rows) {
        face.push(flat(x - ww / 2, x + ww / 2, y, v, 0)); y = v + h;
        const l = x - ww / 2, r = x + ww / 2;
        rest.push([[l, v, 0], [l, y, 0], [l, y, deep], [l, v, deep]], [[r, v, 0], [r, y, 0], [r, y, deep], [r, v, deep]], [[l, y, 0], [r, y, 0], [r, y, deep], [l, y, deep]], [[l, v, 0], [r, v, 0], [r, v, deep], [l, v, deep]]);
        sash(a.put, x, v, ww, h, deep, xs.indexOf(x) === blind);
      }
      face.push(flat(x - ww / 2, x + ww / 2, y, y1, 0));
    }
    face.push(flat(from, w / 2, y0, y1, 0));
    a.put(brick, quads([...face, ...rest], o.c ?? red));
    if (dots) a.dots(face);
    for (const [v] of rows) {
      if (sills === 'one') {
        a.put(stone, slab(xs.at(-1)! - xs[0] + ww + 0.36, 0.17, 0.3, (xs[0] + xs.at(-1)!) / 2, v - 0.085, -0.05, terracotta));
        for (const x of [xs[0] - ww / 2, ...xs.slice(1).map((x, i) => (x + xs[i]) / 2), xs.at(-1)! + ww / 2]) a.put(stone, slab(0.17, 0.2, 0.2, x - 0.13, v - 0.27, -0.03, terracotta), slab(0.17, 0.2, 0.2, x + 0.13, v - 0.27, -0.03, terracotta));
      } else if (sills === 'plain') a.put(stone, quads(xs.flatMap((x): P3[][] => { const l = x - ww / 2 - 0.15, k = x + ww / 2 + 0.15; return [flat(l, k, v - 0.16, v, -0.12), [[l, v, -0.12], [k, v, -0.12], [k, v, 0.1], [l, v, 0.1]]]; }), terracotta));
      else if (sills === 'each') for (const x of xs) a.put(stone, slab(ww + 0.3, 0.16, 0.27, x, v - 0.08, -0.05, terracotta));
    }
  };
  /** Tall windows with round tops in the plaster of the ground floor. */
  const arcade = (put: Put, xs: number[], y: number) => { for (const x of xs) put(stone, hoop(0.62, 0.15, y + 1.73, -0.09, 0.12, 0xd9d3c5).translate(x, 0, 0), slab(1.6, 0.15, 0.24, x, y - 0.03, -0.06, 0xd6d0c2)), put(glass, arched(1.24, 2.35, y, -0.03, 0.05, 0x7d9198).translate(x, 0, 0)), put(dull, slab(0.06, 2.3, 0.05, x, y + 1.15, -0.05, 0x3b4543), slab(1.24, 0.06, 0.05, x, y + 1.72, -0.05, 0x3b4543)); };
  const floors = Array.from({ length: 4 }, (_, i): P2 => [SILL + i * FLOOR, 1.86]);
  /** A scroll that carries something, with a drop below it. */
  const console_ = (x: number, y: number, z: number, h = 1.75, w = 0.34): Parts => {
    const curl = shape([[0.13, 0], [-0.3, 0], [-0.44, -0.12], [-0.46, -0.32], [-0.34, -0.48], [-0.19, -0.56], [-0.26, -0.8], [-0.24, -0.98], [-0.12, -1.12], [-0.1, -h], [0.13, -h]]);
    return [plate(curl, w, -w / 2, terracotta).rotateY(-pi / 2).translate(x, y, z), slab(w * 1.25, 0.12, 0.5, x, y - 0.02, z - 0.16, 0xdad0b6), slab(w * 0.6, 0.24, 0.2, x, y - h - 0.1, z + 0.02, 0xc2b596)];
  };
  /** The round windows with their wreaths. */
  const wreath = (y: number): Parts => {
    const ring = new THREE.TorusGeometry(0.62, 0.17, 5, 16).scale(1, 1.18, 0.9), out = [dye(ring.translate(0, y, -0.1), terracotta), dye(new THREE.TorusGeometry(0.42, 0.06, 4, 14).scale(1, 1.15, 1).translate(0, y, -0.12), 0xe0d8c4)];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * tau; out.push(oval(Math.cos(a) * 0.76, y + Math.sin(a) * 0.9, -0.14, 0.15, 0.17, 0.12, i % 2 ? 0xc2b596 : terracotta, 5)); }
    out.push(slab(1.5, 0.15, 0.42, 0, y + 1.08, -0.16, terracotta), plate(shape([[-0.75, 0], [0.75, 0], [0, 0.42]]), 0.34, -0.33, terracotta).translate(0, y + 1.15, 0), oval(0, y + 1.6, -0.15, 0.2, 0.26, 0.15, terracotta, 5), oval(0, y - 1.18, -0.12, 0.24, 0.26, 0.14, terracotta, 5), slab(0.16, 0.52, 0.16, 0, y - 1.5, -0.08, terracotta));
    for (const s of sides) out.push(oval(s * 0.88, y, -0.12, 0.16, 0.22, 0.13, terracotta, 6), slab(0.05, 0.9, 0.05, 0, y, -0.06, 0xe0d8c4));
    return out;
  };
  /** The shallow arch of brick that closes a recess at the top. */
  const vault = (w: number, spring: number, crown: number, top: number, deep: number) => {
    const p = shape([[-w / 2, top], [-w / 2, spring]]), r = ((w / 2) ** 2 + (crown - spring) ** 2) / (2 * (crown - spring)), a = Math.asin(w / 2 / r);
    for (let i = 1; i <= 14; i++) { const b = -a + (2 * a * i) / 14; p.lineTo(Math.sin(b) * r, crown - r + Math.cos(b) * r); }
    p.lineTo(w / 2, top);
    return below(plate(p, deep, 0, red), 0x3a2f2a);
  };
  const belt = (put: Put, w: number, x = 0) => put(stone, slab(w, 0.42, 0.34, x, BELT + 0.2, -0.1, terracotta), slab(w, 0.14, 0.5, x, BELT + 0.47, -0.16, terracotta));
  /** The upper cornice, with pairs of brackets. */
  const cornice = (put: Put, w: number, y: number, z: number, n: number) => {
    put(stone, slab(w, 0.62, 0.3, 0, y - 0.3, z - 0.05, terracotta), slab(w + 0.5, 0.2, 1.05, 0, y + 0.1, z - 0.42, terracotta), slab(w + 0.7, 0.1, 1.2, 0, y + 0.25, z - 0.46, 0x9d9584));
    for (const x of row(n, w - 0.9)) for (const s of sides) put(stone, slab(0.16, 0.26, 0.72, x + s * 0.17, y - 0.12, z - 0.4, 0xbfb394));
  };

  const base = (a: ReturnType<typeof at>, w: number, foot = -8) => a.put(stone, quads([flat(-w / 2, w / 2, foot, 4.1, 0)], stucco), slab(w + 0.08, 0.3, 0.2, 0, 4.25, -0.03, 0xd6d0c2), slab(w + 0.04, 0.42, 0.1, 0, 0.21, -0.02, 0xaaa497));
  for (const s of sides) {
    const terry = s < 0;
    // Below the brick all is plaster. On Madison the street falls away and the wall goes on down.
    const inner = at(s, 'court', 4.75, -0.75), recess = at(s, 'court', 9.4, -2.35), outer = at(s, 'court', 14.85, -0.75), end = at(s, 'end', 19.05, END), back = at(s, 'back', 1.8, -17.4);
    for (const [a, w] of [[inner, 3.3], [recess, 6], [outer, 4.9], [end, WIDE], [back, 34.5]] as const) if (!terry || a !== end) base(a, w);
    wall(inner, 3.3, 4.1, BELT, [0], floors, { ww: 0.92 }); wall(outer, 4.9, 4.1, BELT, [0], floors, { ww: 0.95 });
    wall(recess, 6, 4.1, BELT, row(4, 4.44), [...floors, [LOGGIA, 1.8]], { sills: 'one' });
    for (const [a, w] of [[inner, 3.3], [outer, 4.9]] as const) { a.put(stone, ...wreath(LOGGIA + 0.95)); a.put(glass, dye(new THREE.CircleGeometry(0.44, 16).scale(1, 1.15, 1).rotateY(pi).translate(0, LOGGIA + 0.95, -0.05), 0x7fa3bd)); belt(a.put, w); }
    arcade(recess.put, [-1.95, 0, 1.95], 0.95); arcade(outer.put, [0], 0.95);
    // The loggia in the recess: consoles between the windows, and the wide arch in front of them.
    outer.put(brick, vault(6, 19.35, 20.65, BELT, 1.6).translate(s * -5.45, 0, 0)); belt(outer.put, 6, s * -5.45);
    outer.dots([flat(s * -5.45 - 3, s * -5.45 + 3, 20.7, BELT, 0)]);
    for (const x of row(5, 5.92)) recess.put(stone, ...console_(x, 19.75, -0.16, 1.7));
    for (const x of row(4, 4.44)) recess.put(brick, hoop(0.56, 0.2, 19.62, -0.12, 0.14, 0x5e2a26, 0.62).translate(x, 0, 0));
    for (const e of [-3.16, 3.16]) outer.put(stone, ...console_(s * -5.45 + e, 20.1, -0.08, 2, 0.42));
    // Side walls where the front steps back.
    for (const [face, t, q, w] of [['in', 12.4, -1.55, 1.6], ['end', 6.4, -1.55, 1.6], ['end', 17.3, -2.33, 3.16]] as const) { const a = at(s, face, t, q); base(a, w); wall(a, w, 4.1, BELT, [], []); }
    const notch = at(s, 'court', 18.18, -3.91), high = terry ? ATTIC : BELT; base(notch, 1.76); wall(notch, 1.76, 4.1, high, [], []);
    belt(at(s, 'end', 17.3, -2.33).put, 3.2); if (!terry) belt(notch.put, 1.8);
    // The end of the wing: pairs of windows, a shaft with louvres, and the great carved frame on the floor below the top.
    const pairs = [-4.75, -2.85, 0, 2.85, 4.75];
    wall(end, WIDE, 4.1, high, pairs, [...floors, [LOGGIA, 1.8], ...(terry ? [[22.2, 1.3] as P2] : [])], { blind: 2, sills: 'none' });
    for (const [v] of floors) end.put(stone, slab(3.3, 0.17, 0.28, -3.8, v - 0.08, -0.05, terracotta), slab(3.3, 0.17, 0.28, 3.8, v - 0.08, -0.05, terracotta), slab(1.3, 0.17, 0.28, 0, v - 0.08, -0.05, terracotta));
    end.put(stone, slab(11.9, 0.3, 0.5, 0, LOGGIA - 0.15, -0.16, terracotta), slab(11.6, 0.5, 0.34, 0, 20.1, -0.12, terracotta));
    for (const x of [-5.7, -3.8, -1.45, -0.95, 0.95, 1.45, 3.8, 5.7]) end.put(stone, ...console_(x, 19.95, -0.24, 2.05, 0.36));
    const crown: P2[] = [[-6.35, 0], [-4.6, 0.12], [-3, 0.5], [-1.5, 1.08], [0, 1.42], [1.5, 1.08], [3, 0.5], [4.6, 0.12], [6.35, 0]];
    end.put(stone, plate(shape([[-5.9, 0], ...crown.map(([x, y]): P2 => [x * 0.93, y + 0.1]), [5.9, 0]]), 0.3, -0.3, terracotta).translate(0, 20.3, 0));
    for (let i = 0; i + 1 < crown.length; i++) {
      const [ax, ay] = crown[i], [bx, by] = crown[i + 1], a = Math.atan2(by - ay, bx - ax), l = Math.hypot(bx - ax, by - ay) + 0.05, x = (ax + bx) / 2, y = (ay + by) / 2 + 20.4;
      end.put(stone, dye(box(l, 0.2, 0.95).rotateZ(a).translate(x, y + 0.36, -0.45), terracotta), dye(box(l, 0.24, 0.5).rotateZ(a).translate(x, y + 0.13, -0.26), 0xbfb394), dye(box(l, 0.09, 1.12).rotateZ(a).translate(x, y + 0.5, -0.5), 0x9d9584));
      for (const u of row(5, l - 0.35)) end.put(stone, slab(0.15, 0.17, 0.3, x + Math.cos(a) * u, y + 0.2 + Math.sin(a) * u, -0.65, terracotta));
    }
    end.put(stone, oval(0, 20.95, -0.42, 0.42, 0.52, 0.22, 0xc4b797), oval(-0.55, 20.75, -0.38, 0.3, 0.24, 0.16, terracotta, 6), oval(0.55, 20.75, -0.38, 0.3, 0.24, 0.16, terracotta, 6));
    // The long walls towards the neighbours.
    wall(back, 34.5, 4.1, BELT, row(9, 28), [...floors, [LOGGIA, 1.7]], { sills: 'plain' }); back.put(stone, slab(34.6, 0.4, 0.4, 0, BELT + 0.1, -0.08, terracotta));
    // Towers on the corners of the court, two on each wing.
    for (const [t, q] of [[4.75, -2.4], [14.9, -2.85]] as const) {
      const w = t < 10 ? 3.3 : 3.9;
      for (const f of ['court', 'end', 'back', 'in'] as const) {
        const [dt, dq] = f === 'court' ? [0, w / 2] : f === 'back' ? [0, -w / 2] : f === 'end' ? [w / 2, 0] : [-w / 2, 0], { put, dots } = at(s, f, t + dt, q + dq);
        const y = BELT + 0.55, h = 26 - y, blank = f === 'court' && t > 10;
        put(stone, quads([flat(-w / 2, w / 2, y - 0.6, 26, 0)], terracotta), slab(w + 0.24, 0.28, 0.2, 0, y + 0.05, -0.05, terracotta), slab(w + 0.3, 0.34, 0.22, 0, 25.85, -0.06, terracotta));
        for (const e of sides) put(stone, slab(0.62, h, 0.22, e * (w / 2 - 0.24), y + h / 2, -0.07, terracotta), slab(0.4, 0.16, 0.12, e * (w / 2 - 0.3), 25.1, -0.2, 0xbfb394), oval(e * (w / 2 - 0.32), BELT + 0.02, -0.16, 0.34, 0.3, 0.3, 0xc4b797, 6));
        if (f === 'back') continue;
        put(stone, hoop(0.62, 0.17, y + 2.45, -0.14, 0.14, 0xdcd2ba));
        for (const e of sides) put(stone, slab(0.17, 2.2, 0.14, e * 0.705, y + 1.35, -0.07, 0xdcd2ba));
        if (blank) { put(brick, arched(1.24, 2.95, y + 0.16, -0.04, 0.06, red)); dots([flat(-0.5, 0.5, y + 0.3, y + 2.7, -0.04)]); }
        else { put(stone, arched(1.24, 2.95, y + 0.16, -0.03, 0.05, 0xb9b1a0)); sash(put, 0, y + 0.2, 1.05, 1.75, -0.04); }
        for (const x of row(4, w - 0.5)) put(dull, plate(shape([[0, 0], [0, -0.75], [0.16, -0.72], [0.85, -0.1], [0.85, 0]]), 0.15, -0.07, 0x3b3a36).rotateY(pi / 2).translate(x, 26, 0));
      }
      const c: P2 = s > 0 ? [t, -q] : [q, -t], e = w + 2.3;
      dull.push(prism(rect(e, e, ...c), 25.99, 26.07, 0x3d3c39), prism(rect(e + 0.06, e + 0.06, ...c), 26.3, 27.55, slate, rect(0.3, 0.3, ...c)));
      stone.push(prism(rect(e + 0.1, e + 0.1, ...c), 26.07, 26.3, 0xb4ab98));
    }
    // The low top floor between them, a step back, and what lies flat behind.
    const top = at(s, 'court', 9.7, -2), roof = (t0: number, t1: number, q0: number, q1: number, y: number, c: number) => dull.push(prism(s > 0 ? [[t0, -q0], [t1, -q0], [t1, -q1], [t0, -q1]] : [[q0, -t0], [q0, -t1], [q1, -t1], [q1, -t0]], y - 0.2, y, c));
    wall(top, 6.6, BELT + 0.4, ATTIC, row(4, 4.2), [[22.35, 1.05]], { sills: 'none' }); cornice(top.put, 6.7, ATTIC + 0.1, 0, 4);
    roof(6, 13.2, -1.6, -8, ATTIC + 0.36, 0x55565a); roof(-15.4, 17.3, -0.85, -17.3, BELT - 0.1, 0x5b5a58); roof(17.3, 19, -4, -17.3, BELT - 0.1, 0x5b5a58);
    at(s, 'back', 9.6, -8).put(brick, quads([flat(-3.6, 3.6, BELT - 0.2, ATTIC + 0.3, 0)], red));
    if (terry) {
      cornice(end.put, 13.4, ATTIC + 0.1, 0, 6); cornice(notch.put, 1.9, ATTIC + 0.1, 0, 1); roof(13, 19.05, -3.9, -17.3, ATTIC + 0.36, 0x55565a);
      at(s, 'in', 13, -10.7).put(brick, quads([flat(-6.7, 6.7, BELT - 0.2, ATTIC + 0.3, 0)], red)); at(s, 'back', 16, -17.35).put(brick, quads([flat(-3.05, 3.05, BELT, ATTIC + 0.3, 0)], red));
    } else {
      end.put(stone, slab(13.4, 0.5, 0.36, 0, BELT + 0.2, 0.05, terracotta));
      dull.push(prism(rect(3, 4, 13, 11), BELT - 0.1, BELT + 1.9, 0x6b4a42), prism(rect(1.6, 1.6, 4, 13), BELT - 0.1, BELT + 1.4, 0x77736b));
    }
    dull.push(prism(rect(2.4, 1.8, -9, 8 + s * 4), BELT - 0.1, BELT + 1.5, 0x8a877f));
  }
  // The street falls: basement doors below the arched windows of the Madison end.
  const madison = at(1, 'end', 19.05, END);
  arcade(madison.put, [-4.75, -2.85, 0, 2.85, 4.75], 0.9);
  madison.put(stone, slab(13.4, 0.22, 0.24, 0, -0.35, -0.06, 0xbab4a6));
  for (const x of [-3.9, 1.2, 4.4]) madison.put(dull, slab(1.05, 2.1, 0.08, x, -3.2, -0.03, 0x3a4644));

  madison.put(dull, quads([[[2, -1.85, 0], [0.4, -1.85, 0], [0.4, -2.45, -1.1], [2, -2.45, -1.1]], [[2, -2.45, -1.1], [0.4, -2.45, -1.1], [0.4, -2.7, -1.1], [2, -2.7, -1.1]]], 0x15523f));

  // The corner towards the neighbours is cut off between the long walls.
  const cut = stand(new THREE.Matrix4().makeRotationY(pi * 0.75).setPosition(-16.42, 0, 16.42));
  base(cut, 2.83); wall(cut, 2.83, 4.1, BELT, [], []); cut.put(stone, slab(3, 0.4, 0.4, 0, BELT + 0.1, -0.08, terracotta));
  dull.push(prism([[-17.4, 15.4], [-15.4, 17.4], [-15.3, 15.3]], BELT - 0.3, BELT - 0.1, 0x5b5a58));

  // The middle: a tall recess of five sides under one arch, and the sign on the roof.
  for (const s of sides) {
    const to = new THREE.Matrix4().makeRotationY(s * pi / 4).setPosition(s * 2.03, 0, 0.09).premultiply(new THREE.Matrix4().makeRotationY(-pi / 4));
    const face = stand(to);
    wall(face, 1.95, 4.1, BELT, [0], [...floors, [LOGGIA - 0.4, 1.8]], { ww: 0.92 });
    face.put(stone, quads([flat(-0.98, 0.98, -0.2, 4.1, 0)], stucco), slab(1.95, 0.3, 0.2, 0, 4.25, -0.03, 0xd6d0c2));
    mid(brick, quads([[[s * 2.72, 0, -1.7], [s * 2.72, BELT, -1.7], [s * 2.72, BELT, -0.6], [s * 2.72, 0, -0.6]]], red));
    mid(stone, ...console_(s * 2.72, 20, -1.72, 2, 0.42));
  }
  const across = new THREE.Matrix4().makeRotationY(-pi / 4), heart = stand(across.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.78)));
  wall(heart, 2.7, 4.1, BELT, [-0.68, 0.68], [...floors, [LOGGIA - 0.4, 1.8]], { ww: 0.88, sills: 'one' });
  stand(across.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -1.68))).dots([flat(-2.72, 2.72, 20.85, BELT, 0)]);
  mid(brick, vault(5.44, 19.5, 20.75, BELT, 2.6).translate(0, 0, -1.68)); mid(stone, slab(5.6, 0.42, 0.34, 0, BELT + 0.2, -1.78, terracotta), slab(5.6, 0.14, 0.5, 0, BELT + 0.47, -1.84, terracotta));
  // Between the inner towers: a balustrade, a low wall a step back, and the slate roof with the small arch that carries the sign.
  const EAVE = BELT + 1.5;
  mid(dull, prism([[-4.6, -0.75], [4.6, -0.75], [3.6, 6], [-3.6, 6]], EAVE, BELT + 4.55, slate, [[-0.75, 1.5], [0.75, 1.5], [0.5, 3], [-0.5, 3]]), arched(2.24, 1.42, EAVE + 0.1, -0.98, 0.3, 0x23292d));
  mid(stone, block(5.4, 1.1, 0.3, 0, BELT + 0.9, -0.6, 0xb9b1a0), block(5.5, 0.2, 0.62, 0, EAVE + 0.02, -0.75, terracotta), block(2.9, 0.16, 0.3, 0, EAVE + 0.18, -1, terracotta), hoop(1.08, 0.14, EAVE + 0.32, -1.16, 0.4, 0xdcd2ba), hoop(1.2, 0.2, EAVE + 0.32, -1.06, 0.4, terracotta), oval(0, EAVE + 1.78, -1, 0.17, 0.3, 0.16, terracotta, 7), plate(shape([[-0.12, 0], [0.12, 0], [0, 0.34]]), 0.16, -1.08, terracotta).translate(0, EAVE + 1.98, 0));
  mid(stone, block(5.5, 0.12, 0.26, 0, BELT + 1.14, -1.78, terracotta), ...row(3, 4.9).map((x) => block(0.3, 0.6, 0.3, x, BELT + 0.8, -1.78, terracotta)), ...sides.flatMap((s) => row(8, 1.85).map((x) => block(0.1, 0.56, 0.1, s * 1.22 + x, BELT + 0.8, -1.78, 0xdcd2ba))));
  mid(lamps, ...letters('SORRENTO', 0.2, 0, EAVE + 0.72, -1, 0xe6dcba, 0.15), ...letters('HOTEL', 0.2, 0, EAVE + 0.42, -1, 0xe6dcba, 0.15));
  mid(dull, dye(rod(0.07, 0.04, 6, 0, BELT + 4.4, 2, 6), 0xcfcfc8));

  // The way in: an arch with doors, and the green canopy in front of it.
  mid(stone, prism([[-2.72, -1.7], [2.72, -1.7], [2.72, 0.8], [-2.72, 0.8]], 3.9, 4.4, stucco), block(5.44, 1.05, 0.3, 0, 3.83, -1.7, stucco), hoop(1.5, 0.3, 2.15, -1.86, 0.3, 0xdad4c6, 0.7), oval(0, 4.35, -1.85, 0.55, 0.62, 0.24, terracotta));
  for (const s of sides) mid(stone, block(1.2, 4, 0.3, s * 2.1, 2, -1.68, stucco), oval(s * 2.45, 5.3, -1.8, 0.2, 0.42, 0.2, terracotta), oval(s * 2.45, 5.8, -1.85, 0.15, 0.18, 0.16, terracotta, 6));
  // The name over the door, on both sides of a crest.
  mid(stone, block(5.44, 0.5, 0.3, 0, 4.62, -1.7, stucco), block(5.6, 0.12, 0.44, 0, 4.92, -1.7, 0xd6d0c2), ...[-0.2, 0.2].map((x) => oval(x, 4.75, -1.9, 0.26, 0.3, 0.14, terracotta, 6)));
  mid(dull, ...letters('THE', 0.24, 1.5, 4.5, -1.862, 0x2b2e2e, 0.15), ...letters('SORRENTO', 0.24, -1.62, 4.5, -1.862, 0x2b2e2e, 0.15));
  mid(dull, block(5, 4.2, 0.1, 0, 2.1, 0.78, 0x2a1b14)); mid(lamps, quads([flat(-1.3, -0.05, 2.65, 3.15, 0.62), flat(0.05, 1.3, 2.65, 3.15, 0.62), flat(-1.3, -0.72, 0.4, 2.5, 0.62), flat(-0.62, -0.05, 0.4, 2.5, 0.62), flat(0.05, 0.62, 0.4, 2.5, 0.62), flat(0.72, 1.3, 0.4, 2.5, 0.62)], 0xb08a55));
  const green = 0x15523f, w = 3.35, arc = Array.from({ length: 13 }, (_, i): P2 => { const u = (i / 12 - 0.5) * 2; return [u * w, 3.45 + 1.15 * Math.sqrt(1 - (u * 0.94) ** 2) - 0.39]; });
  mid(dull, plate(shape([[-w, 3], ...arc, [w, 3]]), 0.05, -8.25, green), quads(arc.slice(1).map(([x, y], i): P3[] => [[arc[i][0], arc[i][1], -8.25], [x, y, -8.25], [x, y, -1.75], [arc[i][0], arc[i][1], -1.75]]), green), quads(sides.map((s): P3[] => [[s * w, 3, -8.25], [s * w, 3.45, -8.25], [s * w, 3.45, -1.75], [s * w, 3, -1.75]]), green));
  for (const s of sides) for (const z of [-8.1, -4.6]) mid(dull, dye(rod(0.07, 0.07, 3.1, s * (w - 0.1), 0, z, 6), 0x1d2624));
  mid(stone, ...letters('SORRENTO HOTEL', 0.36, 0, 3.4, -8.28, 0xd8bf7a, 0.15, 0, 0.66, 0.3), dye(box(0.34, 0.34, 0.03).rotateZ(pi / 4).translate(0, 4.05, -8.28), 0xd8bf7a));
  for (const z of [-3, -5, -7]) for (const s of sides) mid(lamps, dye(rod(0.1, 0.12, 0.05, s * 1.7, 3.35, z, 8), 0xfff0cc));
  // Four flags of plain colours hang from short slanting poles over the canopy, gathered at the top and wide at the foot.
  [0x94323a, 0x3a6f4c, 0x2c4468, 0xb98a3c].forEach((c, i) => {
    const x = (i - 1.5) * 1.35, cloth = new THREE.PlaneGeometry(1, 1, 9, 3), p = cloth.attributes.position;
    for (let k = 0; k < p.count; k++) { const u = p.getX(k), v = 0.5 - p.getY(k); p.setXYZ(k, x + u * (0.62 + 0.1 * v) + 0.03 * Math.sin(v * 5 + i), 6.3 + 0.22 * u - v * (1.2 + 0.24 * u + 0.05 * Math.sin(u * 9 + i)), -2.9 - 0.34 * u + (0.03 + 0.07 * v) * Math.sin(u * 17 + i * 2 + v)); }
    cloth.computeVertexNormals(); mid(dull, beam([x, 5, -1.8], [x + 0.2, 6.6, -3.15], 0.025, 0xc9c3b0), dye(cloth, c));
  });

  yard(mid, stone, dull, lamps, glass);
  terrace(at(-1, 'end', 19.05, END).put, stone, dull, glass, lamps, brick);

  const pattern = bond(), fleck = new THREE.Mesh(join(faced), new THREE.MeshStandardMaterial({ map: pattern, emissiveMap: pattern, emissive: 0xffcf96, emissiveIntensity: 0, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  fleck.receiveShadow = true; fleck.name = 'near';

  const turned = group(made(brick, 'brick'), made(stone, 'stone'), ...dullAndGreen(dull), made(glass, 'glass'), lights(lamps, 0xffb565), fleck, spray());
  turned.rotation.y = pi / 4; turned.position.y = COURT;
  return group(turned);
}

/** The brick of the hotel: long red stones, and every other one shows its small end, glazed pale. The ends stand in upright rows, which is what one sees from across the street.
 *  It is laid thinly over the plain brick, whose own pattern is too wild for this house. Two rows and eight courses, 70 by 60 centimetres. */
function bond() {
  const c = document.createElement('canvas'), w = 128, h = 16; c.width = 256; c.height = 128;
  const ctx = c.getContext('2d')!, put = (x: number, y: number, l: number, colour: string) => { ctx.fillStyle = colour; for (const o of [-256, 0, 256]) ctx.fillRect(x + o + 1.5, y + 1.5, l - 3, h - 3); };
  ctx.fillStyle = 'rgba(98,68,62,.86)'; ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 8; i++) for (let k = 0; k < 2; k++) {
    const v = noise(i * 5 + k * 3.7), tone_ = (a: number) => `rgba(${128 + a * 22},${70 + a * 15},${60 + a * 13},.88)`;
    put(k * w + 21, i * h, 86, tone_(v)); put(k * w - 21, i * h, 42, i % 2 === k ? (v < 0.2 ? 'rgba(150,148,142,.95)' : 'rgba(212,206,194,.97)') : tone_(0.3 + v * 0.5));
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  return map;
}

const FOUNT: P2 = [0, -13.2];
/** The court: paving, the fountain, walls with railings to the two streets, palms. In the frame of the model. */
function yard(mid: Put, stone: Parts, dull: Parts, lamps: Parts, glass: Parts) {
  mid(stone, prism(FLOORING, -5, 0, 0x62625f), dye(new THREE.RingGeometry(2.6, 4.6, 40).rotateX(-pi / 2).translate(FOUNT[0], 0.015, FOUNT[1]), 0x54524f), dye(new THREE.RingGeometry(4.6, 4.8, 40).rotateX(-pi / 2).translate(FOUNT[0], 0.018, FOUNT[1]), 0x86827a));
  // The drive down to Terry Avenue.
  const [a, b] = GATE, in_ = (p: P2): P2 => [p[0] + 4.5 * INWARD[0], p[1] + 4.5 * INWARD[1]], out = (p: P2): P2 => [p[0] - 1.2 * INWARD[0], p[1] - 1.2 * INWARD[1]], [ia, ib, oa, ob] = [in_(a), in_(b), out(a), out(b)];
  mid(stone, quads([[[ia[0], 0, ia[1]], [ib[0], 0, ib[1]], [b[0], STREET[1], b[1]], [a[0], STREET[0], a[1]]], [[a[0], STREET[0], a[1]], [b[0], STREET[1], b[1]], [ob[0], STREET[1] - 0.2, ob[1]], [oa[0], STREET[0] - 0.2, oa[1]]]], 0x64635f));
  // Two wide steps at the crossing, edged in yellow.
  for (let i = 0; i < 2; i++) mid(stone, prism([[-1.7, -24.7], [2.2, -24.7], [2.2, -25.1 - i * 0.42], [0.25, -25.45 - i * 0.42], [-1.7, -25.1 - i * 0.42]], -3, -0.13 - i * 0.13, 0xa7a196));
  mid(stone, ...[0, 1].map((i) => quads([[[2.2, 0, -24.78], [0.25, 0, -24.98], [0.25, 0, -24.9], [2.2, 0, -24.7]], [[-1.7, 0, -24.78], [0.25, 0, -24.98], [0.25, 0, -24.9], [-1.7, 0, -24.7]]], 0xd2ab35).translate(0, 0.02 - i * 0.13, -i * 0.42)));
  // Walls and railings.
  for (const [p, q] of FENCES) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), t = -Math.atan2(q[1] - p[1], q[0] - p[0]), x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, side = Math.sign((FOUNT[0] - x) * Math.sin(t) + (FOUNT[1] - z) * Math.cos(t)), lay = (to: Parts, ...g: Parts) => mid(to, ...g.map((k) => k.rotateY(t).translate(x, 0, z)));
    lay(stone, block(l, 8, 0.4, 0, -3.72, 0, stucco), block(l + 0.1, 0.14, 0.56, 0, 0.3, 0, 0xd6d0c2), block(l, 0.12, 0.48, 0, -0.95, 0, 0xbab4a6));
    for (const y of [0.5, 1.28]) lay(dull, block(l, 0.045, 0.045, 0, y, 0, 0x181d1d));
    lay(dull, quads(row(Math.round(l / 0.17), l - 0.1).flatMap((u) => [flat(u - 0.012, u + 0.012, 0.37, 1.42, 0), [[u, 0.37, -0.012], [u, 0.37, 0.012], [u, 1.42, 0.012], [u, 1.42, -0.012]] as P3[]]), 0x181d1d));
    for (const u of row(Math.round(l / 2.6) + 1, l - 0.2)) lay(dull, block(0.09, 1.3, 0.09, u, 1, 0, 0x181d1d), dye(new THREE.OctahedronGeometry(0.11).translate(u, 1.74, 0), 0xb8923f));
    const f = side * 0.75, d: P2 = [Math.sin(t) * f, Math.cos(t) * f];
    mid(dull, hedge(p[0] + d[0], p[1] + d[1], q[0] + d[0], q[1] + d[1], 0, 0.8, 1.35, 0x46683a));
  }
  // Piers with urns at the steps and at the drive.
  for (const [x, z] of [[2.55, -24.75], [-2.05, -24.95], [-8.95, -18.1]]) mid(stone, block(0.85, 7, 0.85, x, -2.75, z, stucco), block(1.02, 0.16, 1.02, x, 0.82, z, 0xd6d0c2));
  for (const [x, z] of [[2.0, -26.3], [-2.2, -26.4]]) mid(dull, dye(rod(0.26, 0.4, 0.85, x, -0.35, z, 10), 0x363b3f), dye(new THREE.TorusGeometry(0.42, 0.06, 5, 12).rotateX(pi / 2).translate(x, 0.5, z), 0x363b3f), bush(x, 0.95, z, 0.46, 0.46, 0.46, 0x4a7034), bush(x, 1.72, z, 0.36, 0.38, 0.36, 0x507839), dye(rod(0.05, 0.05, 2, x, 0.5, z, 5), 0x4c4034), bush(x, 2.36, z, 0.26, 0.3, 0.26, 0x567f3d));
  mid(dull, lathe([[0.17, 0], [0.17, 0.14], [0.09, 0.2], [0.075, 0.62], [0.12, 0.66], [0.08, 0.72], [0.1, 0.86], [0, 0.96]], 0x1d2122, 8).translate(0.25, 0, -24.25));
  for (const [u, v] of [[-0.5, -0.28], [0.5, -0.28], [-0.5, 0.28], [0.5, 0.28]]) mid(dull, dye(rod(0.022, 0.022, 1.45, 2.35 + v, 0.28, -3.4 + u, 5), 0xc79a45), oval(2.35 + v, 0.1, -3.4 + u, 0.09, 0.1, 0.09, 0x1d2122, 5));
  for (const u of [-3.9, -2.9]) mid(dull, dye(new THREE.TorusGeometry(0.28, 0.022, 4, 7, pi).translate(2.35, 1.73, u), 0xc79a45));
  mid(dull, block(0.62, 0.07, 1.15, 2.35, 0.25, -3.4, 0x7b2a2e), beam([2.35, 2.01, -3.9], [2.35, 2.01, -2.9], 0.022, 0xc79a45), block(0.4, 0.5, 0.62, 2.35, 0.54, -3.58, 0x5a3b26), block(0.34, 0.34, 0.4, 2.35, 0.96, -3.6, 0x2c4a5a), block(0.3, 0.62, 0.26, 2.35, 0.6, -3.05, 0x33373a));
  // The fountain: a wide basin and two bowls.
  const [fx, fz] = FOUNT, white = 0xdedacd;
  mid(stone, lathe([[2.05, 0], [2.05, 0.14], [1.93, 0.18], [1.93, 0.44], [2.06, 0.5], [2.06, 0.6], [1.7, 0.6], [1.7, 0.08], [0, 0.08]], 0xc9c2b2, 28).translate(fx, 0, fz),
    lathe([[0.42, 0.08], [0.42, 0.5], [0.24, 0.62], [0.17, 0.95], [0.26, 1.12], [0.62, 1.24], [0.8, 1.38], [0.84, 1.42], [0.76, 1.42], [0.5, 1.34], [0.12, 1.34], [0.16, 1.5], [0.24, 1.75], [0.13, 2.02], [0.2, 2.1], [0.42, 2.2], [0.45, 2.24], [0.1, 2.2], [0.09, 2.34], [0.15, 2.45], [0.13, 2.58], [0, 2.64]], white, 16).translate(fx, 0, fz));
  const disc = (r: number, y: number) => dye(new THREE.CircleGeometry(r, 24).rotateX(-pi / 2).translate(fx, y, fz), 0x5d8f92);
  mid(glass, disc(1.72, 0.46), disc(0.77, 1.4), disc(0.38, 2.225));
  for (let i = 0; i < 8; i++) { const t = (i / 8) * tau; mid(stone, oval(fx + Math.cos(t) * 0.84, 1.38, fz + Math.sin(t) * 0.84, 0.13, 0.05, 0.13, white, 6)); }
  for (let i = 0; i < 4; i++) { const t = (i + 0.5) * pi / 2, x = fx + Math.cos(t) * 2.7, z = fz + Math.sin(t) * 2.7; mid(stone, dye(rod(0.3, 0.38, 0.42, x, 0, z, 8), 0xd1cabb)); mid(dull, bush(x, 0.72, z, 0.42, 0.4, 0.42, 0x456c35)); mid(lamps, dye(rod(0.05, 0.05, 0.05, fx + Math.cos(t + 0.8) * 1.4, 0.47, fz + Math.sin(t + 0.8) * 1.4, 6), 0xfff0cc)); }
  // Palms and shrubs along the walls.
  for (const [x, z, h] of [[11.6, -13.6, 5.2], [8.3, -16.4, 4.3], [5.4, -19.4, 4.9], [-4.6, -20.4, 4.6]]) mid(dull, ...palm(x, 0, z, h));
  for (const s of sides) {
    mid(dull, hedge(s * 3.4, -3.3, s * 5, -4.9, 0, 0.8, 0.6), bush(s * 6.6, 0.8, -4.7, 1.2, 1.15, 1.05, leaf), bush(s * 8.4, 0.7, -6.4, 1, 1, 0.95, 0x51713b), bush(s * 11, 0.55, -10.7, 0.8, 0.8, 0.75, 0x4b6d3c));
    for (const [x, z] of [[4.2, -3.5], [8.5, -9]]) mid(dull, cone(s * x, 0, z, 0.5, 3.1));
    // Lanterns beside the door.
    mid(dull, block(0.2, 0.09, 0.2, s * 1.95, 2.95, -2.02, 0x1d2624), block(0.05, 0.05, 0.3, s * 1.95, 3.02, -1.95, 0x1d2624)); mid(lamps, block(0.17, 0.34, 0.17, s * 1.95, 2.72, -2.02, 0xffe3ae));
  }
  // Strings of bulbs from the walls to the piers.
  for (const [x0, y0, z0, x1, y1, z1] of [[6.4, 6.4, -4.2, 2.55, 3.4, -24.7], [-6.4, 6.4, -4.2, -2.05, 3.4, -24.9], [11.8, 6.6, -10.9, 2.55, 3.4, -24.7], [-11.8, 6.6, -10.9, -8.95, 3.6, -18.1], [-2.6, 6.8, -1.9, -8.95, 3.6, -18.1]]) {
    const n = 16, p = (i: number): P3 => { const k = i / n; return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - 5.2 * k * (1 - k), z0 + (z1 - z0) * k]; };
    for (let i = 0; i < n; i++) { const [ax, ay, az] = p(i), [bx, by, bz] = p(i + 1), [x, y, z] = p(i + 0.5); mid(dull, quads([[[ax, ay - 0.012, az], [bx, by - 0.012, bz], [bx, by + 0.012, bz], [ax, ay + 0.012, az]]], 0x1c1f1f)); mid(dull, block(0.03, 0.06, 0.03, x, y - 0.05, z, 0x1c1f1f)); mid(lamps, dye(new THREE.IcosahedronGeometry(0.042).scale(1, 1.15, 1).translate(x, y - 0.115, z), 0xfff0cc)); }
  }
  for (const [x, z, h] of [[2.55, -24.75, 3.45], [-2.05, -24.95, 3.45], [-8.95, -18.1, 3.65]]) mid(dull, dye(rod(0.05, 0.04, h - 0.9, x, 0.9, z, 6), 0x1c1f1f));
}
/** The falling water: thin strands around both bowls. It turns in small jumps, which is enough to make it live. */
function spray() {
  const p: Parts = [];
  for (const [r, from, to, n] of [[0.84, 1.38, 0.46, 34], [0.45, 2.22, 1.4, 20]]) for (let i = 0; i < n; i++) {
    const a = (i / n) * tau + noise(i) * 0.1, w = 0.012 + 0.03 * noise(i + r), out = 0.1 + 0.05 * noise(i * 3), x = Math.cos(a), z = Math.sin(a), at = (k: number, e: number): P3 => { const R = r + out * Math.sqrt(k); return [x * R - z * e, from + (to - from) * k, z * R + x * e]; };
    p.push(quads([0, 0.35, 0.7].map((k): P3[] => [at(k, -w), at(k, w), at(k + 0.3, w * 0.8), at(k + 0.3, -w * 0.8)]), 0xffffff));
  }
  const g = join(p), q = new THREE.Vector3(FOUNT[0], 0, FOUNT[1]).applyAxisAngle(new THREE.Vector3(0, 1, 0), -pi / 4);
  const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xdfeaec, transparent: true, opacity: 0.5, depthWrite: false }));
  o.position.copy(q); o.name = 'jets';
  return o;
}

/** The ground floor on Terry Avenue: pale brick around arches, an iron balcony with its stair, lanterns, palms on the pavement. */
function terrace(put: Put, stone: Parts, dull: Parts, glass: Parts, lamps: Parts, brick: Parts) {
  put(stone, quads([flat(-WIDE / 2, WIDE / 2, -8, -0.2, 0)], stucco)); put(brick, quads([flat(-WIDE / 2, WIDE / 2, -0.2, 4.1, 0)], 0xcdbfa6));
  put(stone, block(13.4, 0.75, 0.24, 0, -0.55, -0.06, 0xc6c1b5), block(13.42, 0.34, 0.24, 0, 4.2, -0.04, 0xd6d0c2));
  for (const x of [-4.9, -2.75, 0.1, 2.95, 5.05]) {
    const door = x === 0.1, y = door ? -0.7 : 0.05, h = door ? 3.55 : 2.75;
    put(glass, arched(1.24, h, y, -0.03, 0.05, 0x71868c).translate(x, 0, 0)); put(dull, block(0.07, h - 0.6, 0.05, x, y + h / 2 - 0.3, -0.06, 0x43221c), block(1.24, 0.08, 0.05, x, y + h - 0.66, -0.06, 0x43221c));
    if (!door) put(lamps, quads([flat(x - 0.58, x - 0.28, y + 0.1, y + 2.05, -0.045), flat(x + 0.28, x + 0.58, y + 0.1, y + 2.05, -0.045)], 0xcbbfa6));
    // Dark brick in and out along the sides, and all around the arch.
    const bricks: P3[][] = [];
    for (let i = 0; i < Math.floor((h - 0.62) / 0.2); i++) for (const s of sides) { const l = i % 2 ? 0.2 : 0.34, u = x + s * 0.62, v = u + s * l; bricks.push(flat(Math.min(u, v), Math.max(u, v), y + 0.01 + i * 0.2, y + 0.19 + i * 0.2, -0.06)); }
    for (let i = 0; i < 12; i++) { const p = (a: number, k: number): P3 => [x + Math.cos(a) * k, y + h - 0.62 + Math.sin(a) * k, -0.06], a = (i / 12) * pi + 0.02, b = ((i + 1) / 12) * pi - 0.02; bricks.push([p(a, 0.62), p(b, 0.62), p(b, 0.94), p(a, 0.94)]); }
    put(brick, quads(bricks, 0x5b2f28));
    if (!door) { put(dull, block(1.2, 0.26, 0.3, x, y - 0.14, -0.2, 0x3a3f3e), hedge(x - 0.6, -0.22, x + 0.6, -0.22, y, 0.34, 0.2, 0x54733b), cone(x, y, -0.2, 0.22, 0.95, 0x3b5a30)); }
  }
  // The balcony.
  put(dull, block(12.6, 0.1, 1.15, 0, 4.45, -0.62, 0x252a2a), block(12.6, 0.05, 0.05, 0, 5.5, -1.17, 0x1a1e1e), block(12.6, 0.04, 0.04, 0, 4.68, -1.17, 0x1a1e1e), quads(row(74, 12.5).map((x) => flat(x - 0.012, x + 0.012, 4.5, 5.5, -1.17)), 0x1a1e1e));
  for (const x of [-6, -3.8, -1.4, 1.6, 4, 6]) put(dull, beam([x, 4.4, -1.1], [x, 3.7, -0.02], 0.035, 0x1a1e1e), block(0.06, 1.1, 0.06, x, 5, -1.17, 0x1a1e1e));
  for (const s of sides) put(dull, quads(row(8, 1.05).map((z): P3[] => [[s * 6.3, 4.5, -0.6 + z - 0.012], [s * 6.3, 4.5, -0.6 + z + 0.012], [s * 6.3, 5.5, -0.6 + z + 0.012], [s * 6.3, 5.5, -0.6 + z - 0.012]]), 0x1a1e1e));
  // The arched hood over the door, and lanterns on either side.
  put(dull, ...[0.15, 0.7, 1.25].map((z) => hoop(0.86, 0.04, 2.35, -z, 0.04, 0x1a1e1e)), ...row(5, 2.2).map((a) => beam([0.1 + Math.sin(a) * 0.88, 2.35 + Math.cos(a) * 0.88, -0.05], [0.1 + Math.sin(a) * 0.88, 2.35 + Math.cos(a) * 0.88, -1.25], 0.018, 0x1a1e1e)));
  for (const x of [-1.32, 1.52]) { put(dull, block(0.06, 0.06, 0.4, x, 2.25, -0.2, 0x1a1e1e), dye(new THREE.ConeGeometry(0.24, 0.26, 6).translate(x, 3.02, -0.4), 0x1a1e1e), block(0.26, 0.07, 0.26, x, 2.24, -0.4, 0x1a1e1e)); put(lamps, dye(rod(0.12, 0.17, 0.58, x, 2.29, -0.4, 6), 0xffdf9e)); }
  for (const x of [-0.95, 1.15]) put(dull, dye(rod(0.2, 0.3, 0.5, x, -0.75, -0.6, 8), 0x2c3133), bush(x, 0.05, -0.6, 0.36, 0.42, 0.36, 0x4d7034));
  // The stair down to the drive.
  for (let i = 0; i < 12; i++) put(dull, block(0.3, 0.05, 1, 6.5 + i * 0.27, 4.3 - i * 0.36, -0.6, 0x252a2a));
  for (const z of [-0.12, -1.1]) put(dull, beam([6.35, 4.35, z], [9.6, 0.02, z], 0.06, 0x1a1e1e), beam([6.35, 5.4, z], [9.6, 1.05, z], 0.03, 0x1a1e1e), quads(row(16, 3).map((u): P3[] => { const y = 4.35 - ((u + 1.5) / 3.25) * 4.33; return flat(7.9 + u - 0.012, 7.9 + u + 0.012, y, y + 1.05, z); }), 0x1a1e1e));
  for (const x of [3.6, -4.4]) put(dull, ...palm(x, -0.7, -3.1, 3.9));
}

// The court in the frame of the model, heights from its floor. Both streets lie a little lower.
const FLOORING: P2[] = [[-5.21, -15.18], [-9.61, -9.38], [-9, -7], [-3, 0.9], [3, 0.9], [10.4, -7], [13, -11.5], [15.2, -9.6], [16.3, -10.8], [2.2, -24.8], [-1.7, -25], [-8.8, -17.9]];
const GATE: [P2, P2] = [[-8.8, -17.9], [-13.2, -12.1]], INWARD: P2 = [0.797, 0.604], STREET: P2 = [2.17 - COURT, 1.97 - COURT];
const FENCES: [P2, P2][] = [[[2.7, -24.4], [16.45, -10.75]], [[-2.2, -24.7], [-8.8, -18.2]]];
/** The height of the court under a wheel, or nothing outside it. */
function footing(x: number, z: number): number | undefined {
  const [a] = GATE, d = (x - a[0]) * INWARD[0] + (z - a[1]) * INWARD[1], k = Math.hypot(x - a[0], z - a[1]) / 7.28;
  if (d > -1.2 && d < 4.5 && z < -8 && x < 0) { const y = STREET[0] + (STREET[1] - STREET[0]) * Math.min(1, k), along = (x - a[0]) * -INWARD[1] + (z - a[1]) * INWARD[0]; if (along > 0 && along < 7.6) return COURT + (d < 0 ? y + d / 6 : y * (1 - d / 4.5)); }
  if (z < -24.7 && z > -25.95 && x > -1.9 && x < 2.4) return COURT - 0.3 * Math.min(1, (-24.7 - z) / 1.2);
  let odd = false;
  FLOORING.forEach(([u, v], i) => { const [p, q] = FLOORING[(i + 1) % FLOORING.length]; if (v > z !== q > z && x < ((p - u) * (z - v)) / (q - v) + u) odd = !odd; });
  return odd ? COURT : undefined;
}

const hotelWalls: P2[] = [[-2.72, -1.6], [-2.72, -0.6], [-1.35, 0.75], [1.35, 0.75], [2.72, -0.6], [2.72, -1.6], [5.05, -4], [6.2, -2.85], [10.45, -7.1], [9.3, -8.25], [12.75, -11.7], [15, -9.45], [16.25, -10.7], [25.75, -1.2], [1.5, 23.7], [-1.5, 23.7], [-25.75, -1.2], [-16.25, -10.7], [-15, -9.45], [-12.75, -11.7], [-9.3, -8.25], [-10.45, -7.1], [-6.2, -2.85], [-5.05, -4]];
const strip = ([p, q]: [P2, P2], w = 0.3): P2[] => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = ((q[1] - p[1]) / l) * w, v = (-(q[0] - p[0]) / l) * w; return [[p[0] + u, p[1] + v], [q[0] + u, q[1] + v], [q[0] - u, q[1] - v], [p[0] - u, p[1] - v]]; };

// ---- the Frye Art Museum
// Front to Terry Avenue, the portal at the corner of Cherry Street on the left. y is 0 at the middle, the pavement of Terry lies at -0.65.

const HALL = 0.4, ROOF = 5.3, DRUM: P2 = [-22.7, -12], BAY = 4.6, FIRST = -29.2;
const concrete = 0x9a9a95, plaster = 0x54565a, iron = 0x1f2325;
function frye() {
  const cast: Parts = [], dull: Parts = [], glass: Parts = [], lamps: Parts = [], water: Parts = [];
  const mass = (ring: P2[], y0: number, y1: number, c: number) => { cast.push(prism(ring, y0, y1, c)); dull.push(prism(ring.map(([x, z]): P2 => [x, z]), y1, y1 + 0.02, 0x66686a)); };
  /** A cap of bent metal along the top of a wall. */
  const cap = (ring: P2[], y: number, h = 0.22, out = 0.07) => ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    dull.push(dye(box(l + out * 2, h, 0.34).rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2), 0x6f7376));
  });
  const joints = (ax: number, az: number, bx: number, bz: number, ys: number[], xs: number, y0: number, y1: number, c = 0x3a3c3f) => {
    const l = Math.hypot(bx - ax, bz - az), a = -Math.atan2(bz - az, bx - ax), put = (g: G) => dull.push(g.rotateY(a).translate((ax + bx) / 2, 0, (az + bz) / 2));
    for (const y of ys) put(quads([flat(-l / 2, l / 2, y - 0.015, y + 0.015, -0.012), flat(-l / 2, l / 2, y - 0.015, y + 0.015, 0.012)], c));
    if (xs) put(quads(row(Math.max(2, Math.round(l / xs)) + 1, l).slice(1, -1).flatMap((x) => [flat(x - 0.015, x + 0.015, y0, y1, -0.012), flat(x - 0.015, x + 0.015, y0, y1, 0.012)]), c));
  };

  // The arcade along Terry: one thin roof on portals of concrete, with the walk running through them.
  const end = FIRST + BAY * 14;
  dull.push(prism([[FIRST - 0.15, -19.85], [end, -19.85], [end, -14.7], [FIRST - 0.15, -14.7]], ROOF - 0.12, ROOF + 0.14, 0x8b8f91));
  cast.push(block(end - FIRST, 0.14, 4.9, (end + FIRST) / 2, ROOF - 0.2, -17.3, 0xa9a8a2));
  for (let i = 1; i <= 14; i++) {
    const x = FIRST + BAY * i, open = i > 3 && i < 10;
    cast.push(prism(rect(0.34, 1.5, x, -18.85), -2, ROOF - 0.2, concrete), prism(rect(0.34, 0.75, x, -15.25), -2, ROOF - 0.2, concrete), prism(rect(0.34, 2.6, x, -16.8), 4.05, ROOF - 0.2, concrete), quads([[[x - 0.18, -1, -19.605], [x + 0.18, -1, -19.605], [x + 0.18, ROOF - 0.2, -19.605], [x - 0.18, ROOF - 0.2, -19.605]]], 0xc9c8c1));
    if (i % 2 || !open) cast.push(prism(rect(0.3, 0.42, x - 0.72, -19.39), -2, ROOF - 0.2, 0xb4b3ac));
    if (open) lamps.push(dye(rod(0.09, 0.09, 0.04, x - BAY / 2, ROOF - 0.31, -17.2, 8), 0xfff2d8));
  }
  for (let i = 0; i < 14; i++) {
    const a = FIRST + BAY * i + (i ? 0.17 : 1.6), b = FIRST + BAY * (i + 1) - 0.87, w = b - a, x = (a + b) / 2;
    if (i > 3 && i < 9) {
      // The open part: a walk behind bamboo, a rail, and beyond it the water.
      cast.push(block(BAY, 1.6, 2.4, FIRST + BAY * (i + 0.5), HALL - 0.8, -16.6, 0x8d8c86));
      for (const y of [0.3, 0.52, 0.74, 0.96]) dull.push(block(BAY - 0.4, 0.035, 0.035, FIRST + BAY * (i + 0.5), HALL + y, -17.85, iron), block(BAY, 0.03, 0.03, FIRST + BAY * (i + 0.5), HALL + y, -15.42, iron));
      for (const u of [-1.4, 0, 1.4]) dull.push(block(0.05, 1.05, 0.05, x + u, HALL + 0.5, -17.85, iron), block(0.05, 1.05, 0.05, x + u, HALL + 0.5, -15.42, iron));
      dull.push(grass(a - 0.15, -18.95, b + 0.85, -18.95, -0.85, 1.1, 1.3, 0x86a24f));
    } else {
      // Rooms behind tall glass on a low wall.
      cast.push(block(BAY, 2.6, 0.3, FIRST + BAY * (i + 0.5), HALL - 0.65, -19.15, 0xa5a49d));
      glass.push(quads([flat(a, b, HALL + 0.65, ROOF - 0.2, -19.1)], i > 8 ? 0x2f5753 : 0x3c5a5c));
      for (const u of [a, x, b]) dull.push(block(0.09, ROOF - HALL - 0.85, 0.14, u, (ROOF + HALL + 0.45) / 2, -19.16, iron));
      for (const y of [3.35, 3.85, 4.35, 4.8]) dull.push(block(w, 0.06, 0.2, x, y, -19.2, iron));
      dull.push(block(w, 0.1, 0.16, x, HALL + 0.7, -19.17, iron));
      for (const u of [-0.95, 0.95]) lamps.push(dye(rod(0.09, 0.13, 0.2, x + u, 2.9, -18.96, 5), 0xffdfa6), block(0.02, 0.9, 0.02, x + u, 3.5, -18.98, 0x3a3a36));
      if (i > 9) lamps.push(quads([flat(a + 0.1, b - 0.1, HALL + 0.8, HALL + 0.98, -19.125)], 0xb9b7a4));
      dull.push(grass(a - 0.2, -20.15, b + 0.9, -20.15, -0.85, 0.8, 0.85, 0x6c8a40));
    }
  }

  // The court behind the arcade: still water in front of a pale wall.
  const [pa, pb] = [-17.6, FIRST + BAY * 9 - 0.3], pw = pb - pa, px = (pa + pb) / 2;
  cast.push(block(pw, 2, 6.6, px, HALL - 1.35, -11.7, 0x4b4d4e), block(pw, 0.24, 0.3, px, HALL - 0.02, -14.75, 0xb2b1aa));
  water.push(dye(new THREE.PlaneGeometry(pw, 5.9).rotateX(-pi / 2).translate(px, HALL - 0.1, -11.7), 0x3a4a48));
  cast.push(prism([[-10, -8.6], [17, -8.6], [17, 17.1], [-10, 17.1]], -1.5, 4.7, 0x9d9b97), prism([[13, -14.8], [17, -14.8], [17, -8.6], [13, -8.6]], -1.5, 4.7, 0x979590)); cap([[-10, -8.6], [17, -8.6], [17, 17.1], [-10, 17.1]], 4.78, 0.3);
  joints(-10, -8.6, 13, -8.6, [2.7], 2.3, HALL, 4.6, 0x8a8984);
  for (const x of [-6, -1.4, 3.2, 7.8]) { glass.push(quads([flat(x - 0.35, x + 0.35, HALL, 3.4, -8.62)], 0x2c4343)); dull.push(block(0.85, 0.1, 0.1, x, 3.42, -8.66, iron)); }

  // The drum: tall slabs of tan concrete, slits of glass, and a lantern of glass blocks.
  const [dx, dz] = DRUM, R = 4.45, high = 12.3, n = 30;
  cast.push(prism(ngon(R, n, 0, dx, dz), -2, high, 0xa99c84));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * tau, b = a + tau / n / 2, x = dx + Math.cos(a) * R, z = dz + Math.sin(a) * R, run = 2 + 5 * noise(i * 7), k = R * Math.cos(pi / n);
    dull.push(quads([flat(-0.03, 0.03, -1, high, -0.015)], 0x77684e).rotateY(-pi / 2 - a).translate(x, 0, z));
    // Rain has drawn long marks on the slabs.
    cast.push(quads([[[-0.42, high, -0.012], [0.42, high, -0.012], [0.3, high - run, -0.012], [-0.34, high - run * 0.8, -0.012]], [[-0.3, 0, -0.012], [0.2, 0, -0.012], [0.1, 1 + run * 0.6, -0.012], [-0.2, 1 + run * 0.5, -0.012]]], i % 3 ? 0x9f8f73 : 0xb1a48c).rotateY(-pi / 2 - b).translate(dx + Math.cos(b) * k, 0, dz + Math.sin(b) * k));
  }
  dull.push(lathe([[R - 0.3, high], [R + 0.09, high], [R + 0.09, high + 0.2], [R - 0.3, high + 0.2]], 0x7c8285, 40).translate(dx, 0, dz), lathe([[R - 0.6, high + 2.05], [R - 0.12, high + 2.05], [R - 0.12, high + 2.24], [R - 0.7, high + 2.3], [0, high + 2.75]], 0x868c8f, 40).translate(dx, 0, dz), dye(rod(0.02, 0.02, 1, dx, high + 2.7, dz, 4), iron));
  lamps.push(lathe([[R - 0.27, high + 0.2], [R - 0.27, high + 2.06]], 0x788b95, 80).translate(dx, 0, dz));
  const grid: P3[][] = [], ring = (a: number): P2 => [dx + Math.cos(a) * (R - 0.24), dz + Math.sin(a) * (R - 0.24)];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * tau, b = ((i + 1) / 40) * tau, [ax, az] = ring(a), [bx, bz] = ring(b);
    for (let k = 1; k < 9; k++) { const y = high + 0.2 + k * 0.206; grid.push([[ax, y - 0.013, az], [bx, y - 0.013, bz], [bx, y + 0.013, bz], [ax, y + 0.013, az]]); }
    for (let k = 0; k < 3; k++) { const f = k / 3, g = f + 0.04, at = (t: number): P2 => [ax + (bx - ax) * t, az + (bz - az) * t], [ux, uz] = at(f), [vx, vz] = at(g); grid.push([[ux, high + 0.2, uz], [vx, high + 0.2, vz], [vx, high + 2.05, vz], [ux, high + 2.05, uz]]); }
  }
  dull.push(quads(grid, 0x3f4a51));
  for (const a of [Math.atan2(-0.39, -0.92), Math.atan2(-0.72, 0.69), 1.2]) {
    const put = (to: Parts, g: G) => to.push(g.rotateY(-pi / 2 - a).translate(dx + Math.cos(a) * R, 0, dz + Math.sin(a) * R));
    put(dull, block(0.62, high - 1.4, 0.16, 0, (high - 0.6) / 2 + 0.2, 0, iron)); put(glass, quads([flat(-0.22, 0.22, 0.7, high - 0.75, -0.1)], 0x3f5a62)); put(dull, quads([3.2, 5.7, 8.2].map((y) => flat(-0.25, 0.25, y, y + 0.09, -0.12)), iron));
  }

  // The portal at the corner of Cherry.
  const face = FIRST - 0.1, front: P2[] = [[-19.6, -2], [-19.6, 5.2], [-14.9, 5.2], [-14.9, -2]], slab = shape(front.map(([z, y]): P2 => [z, y]));
  const hole = new THREE.Path([[-18.1, HALL - 1.4], [-15.8, HALL - 1.4], [-15.8, 4.15], [-18.1, 4.15]].map(([z, y]) => new THREE.Vector2(z, y))); slab.holes.push(hole);
  // A shape lies in x and y. Turn it so that its x runs along the street.
  cast.push(plate(slab, 0.62, 0, 0xa6a6a1).rotateY(-pi / 2).translate(face + 0.62, 0, 0));
  cast.push(prism([[face + 0.6, -19.6], [face + 1.55, -19.6], [face + 1.55, -18.05], [face + 0.6, -18.05]], -2, 5.2, 0xa6a6a1), prism([[face + 0.6, -15.85], [face + 2.6, -15.85], [face + 2.6, -14.9], [face + 0.6, -14.9]], -2, 5.2, 0xa6a6a1), block(2.6, 0.3, 4.6, face + 1.3, 5.02, -17.25, 0xa6a6a1));
  dull.push(block(0.95, 0.16, 5, face + 0.42, 5.3, -17.25, 0x4b4f52), block(0.7, 0.14, 4.5, face + 0.42, 5.44, -17.25, 0x5a5f62));
  for (let i = 0; i < 6; i++) cast.push(block(0.36, 2.4, 2.2, face - 0.28 + i * 0.3, HALL - 1.2 - (5 - i) * 0.17, -16.95, i % 2 ? 0x8f8b80 : 0x9b978c));
  cast.push(block(2, 1.6, 2.2, face + 2.4, HALL - 0.8, -16.95, 0x9b978c), block(0.2, 4.4, 2.6, face + 3.1, 2.4, -16.95, 0x8a8a86));
  dull.push(block(0.14, 3.15, 1.75, face + 2.95, HALL + 1.58, -16.95, 0x2c211c)); lamps.push(quads([[-17.73, -17, 0.12, 2.4], [-16.9, -16.17, 0.12, 2.4], [-17.73, -16.17, 2.52, 3.05]].map(([a, b, l, h]): P3[] => [[face + 2.86, HALL + l, a], [face + 2.86, HALL + l, b], [face + 2.86, HALL + h, b], [face + 2.86, HALL + h, a]]), 0x3a5550));
  for (const s of sides) dull.push(block(0.05, 0.9, 0.04, face + 2.8, HALL + 1.2, -16.95 + s * 0.14, 0xb9b4a6));
  lamps.push(oval(face + 1.7, 3.45, -16.95, 0.1, 0.1, 0.1, 0xfff0d0), block(0.02, 0.55, 0.02, face + 1.7, 3.8, -16.95, 0x55524a));
  for (const s of sides) {
    const z = -16.95 + s * 1.02;
    dull.push(beam([face - 0.55, HALL + 0.05, z], [face + 1.35, HALL + 0.95, z], 0.03, iron), beam([face - 0.55, HALL + 0.05, z], [face - 0.95, HALL + 0.02, z], 0.03, iron), beam([face - 0.4, -0.7, z], [face - 0.4, HALL + 0.1, z], 0.03, iron), beam([face + 1.35, HALL, z], [face + 1.35, HALL + 1.05, z], 0.045, iron));
  }
  const cherry = (g: Parts) => g.map((p) => p.rotateY(pi / 2));
  // Turned so that they face Cherry Street: along z, read from the left.
  dull.push(...cherry(letters('FRYE', 0.33, 17.05, 4.5, face - 0.05, 0x3c3f41, 0.11, 0.07, 0.62, 0.62)));

  // At the foot of the drum: a second sheet of water behind a low wall with the name.
  cast.push(block(0.35, 2.4, 4.6, face + 0.35, -0.9, -12.5, concrete), block(7, 2, 4.4, face + 3.9, -1.05, -12.5, 0x4b4d4e)); dull.push(block(0.42, 0.05, 4.7, face + 0.35, 0.3, -12.5, 0x34383a));
  water.push(dye(new THREE.PlaneGeometry(6.4, 4.3).rotateX(-pi / 2).translate(face + 3.7, 0.315, -12.6), 0x3a4a48));
  dull.push(...cherry(letters('FRYE ART MUSEUM', 0.2, 12.5, -0.1, face + 0.15, 0x33373a, 0.16, 0, 0.66, 0.42)));

  // The offices over Cherry: a blank dark wall, a band of windows, and a roof of metal that reaches far out.
  const u0 = -28.5, u1 = -10, v0 = -10.6, v1 = 16.5;
  const box4 = (o: number, y0: number, y1: number, c: number, o1 = o) => prism([[u0 - o, v0 - o], [u1, v0 - o], [u1, v1 + o * 0.4], [u0 - o, v1 + o * 0.4]], y0, y1, c, [[u0 - o1, v0 - o1], [u1, v0 - o1], [u1, v1 + o1 * 0.4], [u0 - o1, v1 + o1 * 0.4]]);
  cast.push(box4(0, -2, 5.5, 0x45484c), block(0.04, 5.6, 2, u1 + 0.02, 2.7, v0 + 1, 0x8f877b), block(8.6, 5.6, 0.04, u1 - 4.26, 2.7, v0 - 0.02, 0x8f877b)); dull.push(box4(0.12, 5.5, 6.55, 0x7d8183), box4(0.2, 6.5, 6.6, 0x5b5f62));
  glass.push(prism([[u0 + 0.3, v0 + 0.3], [u1 - 0.1, v0 + 0.3], [u1 - 0.1, v1 - 0.2], [u0 + 0.3, v1 - 0.2]], 6.6, 7.8, 0x3d565e));
  for (let i = 0; i <= 12; i++) { const z = v0 + 0.15 + (i / 12) * (v1 - v0 - 0.3), big = i % 3 === 0; dull.push(block(big ? 0.4 : 0.08, 1.3, big ? 0.5 : 0.08, u0 + 0.24, 7.2, z, big ? 0x6a6e71 : iron)); if (i < 12) dull.push(block(0.07, 0.06, 2.2, u0 + 0.27, 7.42, z + 1.1, iron)); }
  for (const x of row(8, u1 - u0 - 0.6)) dull.push(block(0.12, 1.3, 0.12, (u0 + u1) / 2 + x, 7.2, v0 + 0.25, iron));
  // The roof reaches out with a dark slope below and tall panels around its edge.
  dull.push(box4(0, 7.75, 8.15, 0x3a3d40, 1.6), box4(1.65, 8.12, 9.3, 0x8d9193), box4(1.72, 9.28, 9.4, 0x9fa4a6));
  joints(u0 - 1.65, v1 + 0.6, u0 - 1.65, v0 - 1.65, [], 1.45, 8.14, 9.28, 0x5f6466); joints(u0 - 1.65, v0 - 1.65, u1, v0 - 1.65, [], 1.45, 8.14, 9.28, 0x5f6466); joints(u0 - 0.12, v1, u0 - 0.12, v0 - 0.12, [], 1.45, 5.52, 6.5, 0x5a5e60);
  for (const z of row(5, v1 - v0 - 1)) dull.push(beam([u0 + 0.1, 7.2, (v0 + v1) / 2 + z], [u0 - 1.3, 8.05, (v0 + v1) / 2 + z], 0.05, 0x2a2d2f));
  joints(u0, v1, u0, v0, [2.2], 6.8, -1, 5.45, 0x33363a);
  dull.push(block(0.05, 2.2, 1.1, u0 - 0.02, 1.05, 2.4, 0x35383b));
  for (const z of [-9.8, 1.6, 9]) dull.push(beam([u0, 5.4, z], [u0 - 1.5, 5.55, z], 0.07, 0x3b2b26));

  // Towards Boren and Columbia: boxes of plaster and metal of several heights.
  const back: [P2[], number, number][] = [
    [[[-27.3, 19.1], [-10, 19.1], [-10, 32.8], [-27.3, 32.8]], 7.4, 0x67696a], [[[-28, 16.4], [-10, 16.4], [-10, 19.2], [-28, 19.2]], 6.6, plaster],
    [[[-26, 32.8], [-1.8, 32.8], [-1.8, 48.6], [-26, 48.6]], 7.9, 0x707272], [[[-13.8, 46.6], [-7.7, 46.6], [-7.7, 57], [-13.8, 57]], 9, 0x5d6063], [[[-7.7, 43.4], [0.3, 43.4], [0.3, 53.8], [-7.7, 53.8]], 7.2, 0x676a6c],
    [[[-10, 17], [-1.8, 17], [-1.8, 33], [-10, 33]], 6.2, plaster], [[[17, -14.8], [35.2, -14.8], [35.2, 0.8], [17, 0.8]], 6.3, 0x756c62]];
  for (const [r, y, c] of back) { mass(r, -2, y, c); cap(r, y + 0.05); }
  joints(-26, 48.6, -26, 32.8, [2.9, 5.4], 5.2, 1, 7.8); joints(-13.8, 48.6, -26, 48.6, [2.9, 5.4], 4, 1, 7.8); joints(-13.8, 57, -13.8, 48.6, [], 0.55, 1.6, 8.9, 0x474a4d); joints(-7.7, 57, -13.8, 57, [3.35], 0, 0, 0); joints(-27.3, 32.8, -27.3, 19.1, [2.4, 4.9], 4.5, 0.4, 7.3); joints(0.3, 53.8, 0.3, 43.4, [3], 3.4, 1, 7.1);
  // The metal of the block on Boren has narrow upright seams.
  for (const [ax, az, bx, bz, a] of [[-13.8, 48.7, -13.8, 57, -pi / 2], [-13.8, 57, -7.7, 57, 0]]) for (const e of row(Math.round((a ? 8.3 : 6.1) / 0.42) + 1, 1)) dull.push(block(a ? 0.05 : 0.035, a || Math.abs(e) > 0.44 ? 7.5 : 0.55, a ? 0.035 : 0.05, ax + (bx - ax) * (e + 0.5), a || Math.abs(e) > 0.44 ? 5.25 : 8.75, az + (bz - az) * (e + 0.5), 0x565a5d));
  // A pale sheet over the name, with a drawing of our own in thin grey lines: a jug with a branch in an oval, and leaves blown beside it.
  dull.push(block(5.3, 5, 0.12, -10.75, 6.1, 57.1, 0xd9d9d6));
  const lines: P3[][] = [], draw = (x: number, y: number, p: P2[], w = 0.018) => { for (let i = 0; i + 1 < p.length; i++) { const [ax, ay] = p[i], [bx, by] = p[i + 1], l = Math.hypot(bx - ax, by - ay) || 1, u = (-(by - ay) / l) * w, v = ((bx - ax) / l) * w; lines.push([[x + ax - u, y + ay - v, 57.175], [x + bx - u, y + by - v, 57.175], [x + bx + u, y + by + v, 57.175], [x + ax + u, y + ay + v, 57.175]]); } };
  const curve = (n: number, f: (t: number) => P2) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), sprig = (x: number, y: number, a: number, l: number, n: number) => {
    const stem = (t: number): P2 => [Math.cos(a + t * 0.7) * l * t, Math.sin(a + t * 0.7) * l * t]; draw(x, y, curve(7, stem), 0.012);
    for (let i = 1; i <= n; i++) for (const s of sides) { const [px, py] = stem(i / n), b = a + i / n + s * 0.75, k = 0.16 + 0.24 * (1 - i / n); draw(x + px, y + py, curve(6, (t) => [Math.cos(b) * k * Math.sin(t * pi) + Math.sin(b) * k * 0.28 * Math.sin(t * tau), Math.sin(b) * k * Math.sin(t * pi) - Math.cos(b) * k * 0.28 * Math.sin(t * tau)]), 0.009); }
  };
  for (const k of [1, 0.93]) draw(-9.35, 6.05, curve(36, (t) => [Math.cos(t * tau) * 1.05 * k, Math.sin(t * tau) * 2.05 * k]), 0.02);
  for (const s of sides) draw(-9.35, 4.6, [[0, 0], [0.24, 0.02], [0.4, 0.3], [0.38, 0.62], [0.16, 0.86], [0.14, 1.08], [0.24, 1.18]].map(([x, y]): P2 => [x * s, y]));
  sprig(-9.35, 5.7, 1.1, 1.9, 7); sprig(-9.4, 5.7, 1.75, 1.5, 6); sprig(-12.9, 4.1, 0.75, 3.3, 11); sprig(-12.6, 4, 0.35, 2.2, 8); sprig(-13, 4.6, 1.15, 3, 10);
  for (let i = 0; i < 9; i++) draw(-13, 4.1, curve(8, (t) => [0.2 + t * 2.4, i * 0.42 + Math.sin(t * 2.2 + i * 0.35) * 0.5]), 0.007);
  dull.push(quads(lines, 0x70757a));
  dull.push(...letters('FRYE ART MUSEUM', 0.36, 0, 2.8, -0.1, 0x1f2325, 0.12, 0, 0.6, 0.35).map((g) => g.rotateY(pi).translate(-10.75, 0, 57.04)));
  dull.push(grass(-27, 50.6, -14.6, 50.6, 1.85, 1.5, 1, 0x8f8f52, -0.3), hedge(-27.2, 58, -15, 58, 1.7, 2.2, 0.5, 0x49683c), ...[-24, -20.5, -17].map((x) => bush(x, 2.6, 51.8, 1.2, 1.1, 1, x < -21 ? 0x55683a : 0x42623a)));

  // The block at the corner of Columbia, with a slot of glass and a lantern of windows on top.
  const c0 = end + 0.9, c1 = 44.5, stoneware = 0x7d7367;
  // Two volumes with a deep joint between them: the blind one at the corner, and one a little lower with its windows behind the wall.
  const J0 = -12.4, J1 = -11.9, low = 7.3, skin = c1 - 0.18, wall = (z0: number, z1: number, y0: number, y1: number) => block(0.18, y1 - y0, z1 - z0, c1 - 0.09, (y0 + y1) / 2, (z0 + z1) / 2, stoneware), panes: [number, number, number, number, number][] = [[-11.3, -2.5, 5.75, 7.1, 4], [-10.9, -1.6, 2.95, 3.7, 6]];
  cast.push(prism([[c0, -19.6], [c1, -19.6], [c1, J0], [c0, J0]], 0.35, 7.6, stoneware), prism([[c0, J1], [skin, J1], [skin, 0.8], [c0, 0.8]], 0.35, low, stoneware), prism([[c0 - 0.05, -19.65], [c1 + 0.05, -19.65], [c1 + 0.05, 0.85], [c0 - 0.05, 0.85]], -2, 0.35, concrete),
    wall(J1, 0.8, 0.35, 2.95), wall(J1, 0.8, 3.7, 5.75), wall(J1, 0.8, 7.1, low), wall(J1, -10.9, 2.95, 3.7), wall(-1.6, 0.8, 2.95, 3.7), wall(J1, -11.3, 5.75, 7.1), wall(-2.5, 0.8, 5.75, 7.1));
  dull.push(block(c1 - c0 - 1.2, 6.9, J1 - J0 + 0.1, (c0 + c1) / 2 - 0.6, 3.6, (J0 + J1) / 2, 0x1d1f21)); cap([[c0, -19.6], [c1, -19.6], [c1, J0], [c0, J0]], 7.65); cap([[c0, J1], [c1, J1], [c1, 0.8], [c0, 0.8]], low + 0.05);
  for (const [z0, z1, y0, y1, n] of panes) {
    glass.push(block(0.04, y1 - y0, z1 - z0, skin + 0.01, (y0 + y1) / 2, (z0 + z1) / 2, 0x3a4a50));
    for (const z of row(n + 1, z1 - z0 - 0.08)) dull.push(block(0.09, y1 - y0, 0.09, skin + 0.06, (y0 + y1) / 2, (z0 + z1) / 2 + z, iron));
    for (const y of y1 - y0 > 1 ? [y0 + 0.05, (y0 + y1) / 2, y1 - 0.05] : [y0 + 0.05, y1 - 0.05]) dull.push(block(0.1, 0.09, z1 - z0, skin + 0.06, y, (z0 + z1) / 2, iron));
  }
  glass.push(block(0.9, 9, 0.12, end + 0.45, 3, -18.9, 0x4d7076), prism([[end - 0.7, -18.6], [c1 - 4.6, -18.6], [c1 - 4.6, -8], [end - 0.7, -8]], 7.4, 9.2, 0x4d7076)); dull.push(prism([[end - 1.5, -19.5], [c1 - 3.7, -19.5], [c1 - 3.7, -7.2], [end - 1.5, -7.2]], 9.2, 9.62, 0x7c8285));
  for (const x of row(4, c1 - end - 3.9)) for (const z of [-18.66, -7.94]) dull.push(block(0.14, 1.8, 0.14, (end - 0.7 + c1 - 4.6) / 2 + x, 8.3, z, iron));
  for (const z of row(5, 10.5)) dull.push(block(0.14, 1.8, 0.14, c1 - 4.55, 8.3, -13.3 + z, iron)); dull.push(block(0.1, 0.09, 10.6, c1 - 4.53, 8.55, -13.3, iron), block(c1 - end - 3.9, 0.09, 0.1, (end - 0.7 + c1 - 4.6) / 2, 8.55, -18.67, iron));
  for (const y of [1.6, 3.4, 5.2, 7]) dull.push(block(0.9, 0.07, 0.16, end + 0.45, y, -18.95, iron));
  joints(c0, -19.6, c1, -19.6, [2.5, 5.4], 3, 0.35, 7.6, 0x504b44); joints(c1, -19.6, c1, J0, [2.5, 5.4], 0, 0.35, 7.6, 0x504b44); joints(c1, J1, c1, 0.8, [2.4], 0, 0.35, low, 0x504b44);
  dull.push(block(1.15, 2.3, 0.08, c1 - 0.9, 0.35, -19.63, 0x7a7368), block(1.27, 0.06, 0.1, c1 - 0.9, 1.52, -19.63, 0x4a463f));
  dull.push(grass(c0 + 0.2, -20.2, c1 - 1.6, -20.2, -0.9, 0.9, 0.8, 0x557340), grass(c1 + 0.7, -19, c1 + 0.7, 0, -1.1, 0.9, 0.8, 0x557340));
  // Borders of grass along Cherry, which climbs, and two racks for bicycles at the corner.
  dull.push(grass(-30, -19.8, -30, -18.2, -0.85, 0.8, 0.75, 0x708c45), grass(-30.1, -15.6, -30.1, -9.8, -0.85, 0.9, 0.75, 0x66843f, 0.1), grass(-29.3, -9.4, -29.3, 16.4, -0.5, 1, 0.8, 0x59783c, 0.95));
  for (const z of [-12.4, -11.2]) dull.push(...sides.map((e) => beam([-32.6, -0.9, z + e * 0.32], [-32.6, 0.08, z + e * 0.32], 0.028, iron, 6)), dye(new THREE.TorusGeometry(0.32, 0.028, 5, 8, pi).rotateY(pi / 2).translate(-32.6, 0.08, z), iron));
  return group(made(cast, 'concrete'), ...dullAndGreen(dull), made(glass, 'glass'), lights(lamps, 0xffdca8), pool(water));
}
const fryeWalls: P2[] = [[-29.3, -19.6], [44.5, -19.6], [44.5, 0.8], [17, 0.8], [17, 17.1], [-1.8, 17.1], [-1.8, 43.3], [0.3, 43.3], [0.3, 53.8], [-7.7, 53.8], [-7.7, 57], [-13.8, 57], [-13.8, 48.6], [-26, 48.6], [-26, 32.8], [-27.3, 32.8], [-27.3, 19.2], [-28.5, 16.5], [-28.5, -10.6], [-29.1, -10.6]];

// ---- St James Cathedral
// Front to Ninth Avenue, which lies five metres below the doors. y is 0 at the middle of the church, the floor at 1.1.

const DOOR = 1.1, AXIS = 1.28, TERRACE = -0.9, FACE = -33.1, buff = 0xbda589, pale = 0xc6ae91, lime = 0xe2ddd2, granite = 0xaeaca6, verdigris = 0x7cb3a0, bronze = 0x2b1f19, tile = 0x743526;
/** A wall with upright openings, round or flat at the top. */
function pierced(w: number, y0: number, y1: number, xs: number[], ww: number, foot: number, top: number, round: boolean) {
  const s = shape([[-w / 2, y0], [w / 2, y0], [w / 2, y1], [-w / 2, y1]]);
  for (const x of xs) { const p = new THREE.Path([[x - ww / 2, foot], [x + ww / 2, foot], [x + ww / 2, top]].map(([a, b]) => new THREE.Vector2(a, b))); if (round) p.absarc(x, top, ww / 2, 0, pi, false); else p.lineTo(x - ww / 2, top); s.holes.push(p); }
  return s;
}

function cathedral() {
  const brick: Parts = [], stone: Parts = [], dull: Parts = [], lamps: Parts = [], tiles: Parts = [];
  for (const [x, z] of TOWERS) {
    const H = 3.95, bays = [-1.75, 0, 1.75];
    stone.push(prism(rect(8.5, 8.5, x, z), -8, -0.3, granite), prism(rect(8.3, 8.3, x, z), -0.3, 1, lime), prism(rect(8.1, 8.1, x, z), 1, 1.35, lime));
    brick.push(prism(rect(7.34, 7.34, x, z), 1.3, 38, 0xb39b7f));
    for (let i = 0; i < 4; i++) {
      const at = (to: Parts, ...g: Parts) => { for (const p of g) to.push(p.rotateY((i * pi) / 2).translate(x, 0, z)); };
      // The shaft: three tall blind arches on every side, with a few slits in the middle one.
      at(brick, plate(pierced(7.89, 1.3, 33.4, bays, 1.02, 2.5, 30.2, true), 0.28, -H, buff, 5), ...bays.map((u) => hoop(0.51, 0.24, 30.2, -H - 0.06, 0.1, 0xcab498).translate(u, 0, 0)));
      at(stone, ...bays.map((u) => slab(1.02, 0.42, 0.1, u, 9.4, -H + 0.24, lime)), ...[-0.875, 0.875].map((u) => slab(0.73, 0.3, 0.16, u, 30.05, -H - 0.02, lime)), ...sides.map((s) => slab(1.72, 0.3, 0.16, s * 3.13, 30.05, -H - 0.02, lime)));
      for (const [y, h] of [[3.2, 1.7], [7.6, 1.6], [27.5, 1.9]]) { at(dull, quads([flat(-0.27, 0.27, y, y + h, -H + 0.24)], 0x12181b)); at(stone, slab(0.8, 0.14, 0.24, 0, y - 0.07, -H + 0.2, lime), slab(0.1, h, 0.1, -0.32, y + h / 2, -H + 0.22, lime), slab(0.1, h, 0.1, 0.32, y + h / 2, -H + 0.22, lime)); }
      // Two bands, a stage of brick with panels, and the wide white cornice.
      at(stone, slab(8.35, 0.32, 0.4, 0, 33.5, -H - 0.05, lime), slab(8.6, 0.26, 0.6, 0, 33.78, -H - 0.1, lime), ...sides.map((s) => slab(1.2, 0.22, 0.2, s * 3.2, 34, -H + 0.05, lime)));
      at(brick, plate(pierced(7.5, 33.9, 38, [-1.72, 0, 1.72], 1.12, 34.3, 37.1, false), 0.2, -3.78, buff, 1));
      at(dull, quads([flat(-0.24, 0.24, 34.7, 36.7, -3.56)], 0x12181b)); at(stone, slab(0.74, 0.12, 0.2, 0, 34.64, -3.62, lime), ...sides.map((s) => slab(0.1, 2, 0.1, s * 0.29, 35.7, -3.58, lime)));
      for (const [u, w] of [[-3.15, 1.3], [-0.86, 0.6], [0.86, 0.6], [3.15, 1.3]]) at(stone, slab(w + 0.1, 0.2, 0.24, u, 37.2, -3.84, lime), slab(w, 0.62, 0.18, u, 37.55, -3.82, lime), ...row(w > 1 ? 4 : 2, w * 0.66).map((v) => slab(0.09, 0.5, 0.06, u + v, 37.55, -3.92, 0xf1ede4)));
      at(stone, slab(7.9, 0.42, 0.3, 0, 38.05, -3.86, lime), slab(8.5, 0.3, 0.7, 0, 38.38, -3.95, lime), slab(9.3, 0.26, 1, 0, 38.66, -4.15, lime), slab(9.5, 0.2, 1.1, 0, 38.88, -4.2, 0xeeeae0));
      // The lantern: an arch with green louvres on each main side, a pediment of plain lines over it, and scrolls and piers on the corners.
      at(stone, plate(pierced(3.3, 39, 44.1, [0], 1.3, 40.1, 42.1, true), 0.35, -2.95, lime, 6), ...sides.flatMap((s) => [slab(0.42, 4.1, 0.16, s * 1.05, 41.75, -3, 0xf1ede4), slab(0.56, 0.26, 0.24, s * 1.05, 43.6, -3.02, lime)]), hoop(0.65, 0.17, 42.1, -3.04, 0.12, 0xf1ede4), slab(0.3, 0.5, 0.24, 0, 42.95, -3.04, 0xf1ede4), slab(3.4, 0.2, 0.3, 0, 40, -3, lime), ...row(5, 1.1).map((u) => slab(0.1, 0.55, 0.1, u, 39.55, -3.3, 0xf1ede4)), slab(1.5, 0.12, 0.2, 0, 39.88, -3.3, lime));
      at(dull, arched(1.3, 2.65, 40.1, -2.72, 0.05, 0x24483c), quads(row(9, 2.3).map((v): P3[] => [[0.62, 41.35 + v - 0.11, -2.88], [-0.62, 41.35 + v - 0.11, -2.88], [-0.62, 41.35 + v + 0.08, -2.74], [0.62, 41.35 + v + 0.08, -2.74]]), 0x3f7a66));
      const turn = (g: G) => g.rotateY(pi / 4);
      at(stone, ...[slab(1.95, 5.1, 0.4, 0, 41.55, -3, lime), plate(shape([[0, 0], [1.5, 0], [1.45, 0.75], [1, 1], [0.82, 1.6], [0.72, 2.3], [0.3, 2.75], [0, 2.8]]), 0.62, -0.31, 0xf1ede4).rotateY(pi / 2).translate(0, 39, -3.1),
        block(1.15, 0.85, 1.15, 0, 39.4, -4.75, lime), block(0.85, 0.75, 0.85, 0, 40.15, -4.75, 0xf1ede4), block(1, 0.14, 1, 0, 40.55, -4.75, lime), dye(rod(0.42, 0.2, 0.5, 0, 40.6, -4.75, 8), lime), oval(0, 41.25, -4.75, 0.26, 0.3, 0.26, 0xf1ede4, 7)].map(turn));
      at(stone, oval(1.6, 45.05, -3.25, 0.22, 0.32, 0.22, lime, 6), oval(-1.6, 45.05, -3.25, 0.22, 0.32, 0.22, lime, 6));
      at(dull, block(0.5, 0.62, 0.6, 0, 45.5, -2.62, verdigris), block(0.28, 0.36, 0.06, 0, 45.52, -2.93, 0x24483c));
      at(dull, block(0.3, 0.72, 0.06, 0, 47.95, -0.62, 0x24483c));
    }
    const eight = (k: number): P2[] => ([[1.6, 2.95], [2.95, 1.6], [2.95, -1.6], [1.6, -2.95], [-1.6, -2.95], [-2.95, -1.6], [-2.95, 1.6], [-1.6, 2.95]] as P2[]).map(([a, b]) => [x + a * k, z + b * k]);
    stone.push(prism(rect(8.4, 8.4, x, z), 38.6, 38.95, 0xcfcac0), prism(eight(1.05), 44, 44.3, lime), prism(eight(1.12), 44.3, 44.52, 0xf1ede4), prism(eight(1.2), 44.52, 44.8, lime));
    dull.push(lathe([[3, 44.8], [2.95, 45.25], [2.7, 45.95], [2.2, 46.6], [1.5, 47.1], [0.85, 47.35], [0.8, 47.5], [0.6, 47.5], [0.6, 48.4], [0.86, 48.45], [0.82, 48.6], [0.6, 48.75], [0.42, 49.1], [0.2, 49.5], [0.12, 49.6], [0.14, 49.75], [0, 50.6]], verdigris, 20).translate(x, 0, z));
    for (let i = 0; i < 8; i++) dull.push(lathe([[3.02, 44.8], [2.98, 45.25], [2.73, 45.95], [2.23, 46.6], [1.53, 47.1]], 0x8fc2ae, 1, (i * pi) / 4 + pi / 8 - 0.025, 0.05).translate(x, 0, z));
  }

  // The front between the towers. mid() places things from its middle line, both() on either side of it.
  const mid = (to: Parts, ...g: Parts) => { for (const p of g) to.push(p.translate(AXIS, 0, 0)); }, both = (to: Parts, make: (s: number) => Parts) => { for (const s of sides) mid(to, ...make(s)); };
  const F = FACE + 0.15, wall = shape([[-10.5, -3], [10.5, -3], [10.5, 13.5], [-10.5, 13.5]]), gap = new THREE.Path([[-3.6, DOOR], [3.6, DOOR], [3.6, 9.4]].map(([a, b]) => new THREE.Vector2(a, b))); gap.absarc(0, 9.4, 3.6, 0, pi, false); wall.holes.push(gap);
  mid(brick, plate(wall, 1.6, F, pale, 14), block(20.6, 5, 5, 0, 15.6, F + 2.6, buff));
  // A deep arch of stone, its feet on mouldings, with round bosses and a keystone.
  mid(stone, hoop(3.55, 0.45, 9.4, F - 0.16, 1.7, lime), hoop(3.95, 0.5, 9.4, F - 0.34, 0.5, 0xeeeae0), hoop(4.4, 0.22, 9.4, F - 0.46, 0.6, lime), slab(0.8, 1.5, 0.75, 0, 13.35, F - 0.45, 0xeeeae0), oval(0, 13.3, F - 0.85, 0.3, 0.42, 0.2, lime, 7), ...[0.5, 0.95, 1.35, 1.79, 2.19, 2.64].map((a) => dye(new THREE.TorusGeometry(0.17, 0.05, 4, 10).translate(Math.cos(a) * 4.2, 9.4 + Math.sin(a) * 4.2, F - 0.36), lime)));
  both(stone, (s) => [slab(1.35, 0.22, 1, s * 4.1, 9.35, F - 0.1, lime), slab(1.2, 0.5, 0.8, s * 4.1, 9, F - 0.05, 0xeeeae0), slab(1.3, 0.16, 0.95, s * 4.1, 8.68, F - 0.1, lime)]);
  // In the arch: the wide window in three lights, panels of brick, and one great pair of bronze doors between white piers and narrower leaves.
  const B = F + 1.5, light = shape([[-3, 7.5], [3, 7.5], [3, 9.4]]); light.absarc(0, 9.4, 3, 0, pi, false);
  mid(stone, hoop(3, 0.7, 9.4, B - 0.12, 0.2, lime)); both(stone, (s) => [slab(0.65, 1.95, 0.2, s * 3.3, 8.42, B - 0.02, lime), slab(0.34, 4.6, 0.3, s * 1.08, 9.75, B - 0.15, 0xeeeae0)]);
  mid(lamps, plate(light, 0.05, B - 0.05, 0x141b24, 14));
  mid(dull, ...row(9, 5.4).map((u) => { const h = 1.9 + Math.sqrt(9 - u * u); return slab(0.045, h, 0.06, u, 7.5 + h / 2, B - 0.08, 0x8f7440); }), ...[8.2, 8.9, 9.6, 10.3, 11, 11.7].map((y) => slab(2 * Math.sqrt(Math.max(0, 9 - Math.max(0, y - 9.4) ** 2)), 0.045, 0.06, 0, y, B - 0.08, 0x8f7440)));
  mid(dull, dye(new THREE.TorusGeometry(0.8, 0.04, 4, 20).translate(0, 10.4, B - 0.1), 0xb08f4e), ...[0, 1, 2, 3].map((i) => dye(box(1.5, 0.05, 0.05).rotateZ((i * pi) / 4).translate(0, 10.4, B - 0.1), 0xb08f4e)));
  mid(brick, slab(7.2, 1.1, 0.2, 0, 6.9, B, pale)); mid(stone, slab(7.2, 0.2, 0.5, 0, 7.42, B - 0.15, lime), slab(7.2, 0.18, 0.36, 0, 6.3, B - 0.1, lime), slab(7.2, 0.62, 0.3, 0, 5.95, B - 0.06, 0xeeeae0), ...[-2.35, 0, 2.35].flatMap((u) => [slab(1.95, 0.06, 0.06, u, 7.15, B - 0.12, 0xa8937a), slab(1.95, 0.06, 0.06, u, 6.6, B - 0.12, 0xa8937a)]));
  for (const [u, w] of [[-3.38, 0.44], [-1.42, 0.4], [1.42, 0.4], [3.38, 0.44]]) mid(stone, slab(w, 4.55, 0.5, u, DOOR + 2.27, B - 0.2, 0xeeeae0), slab(w + 0.04, 0.45, 0.56, u, DOOR + 0.22, B - 0.22, granite), slab(w + 0.12, 0.42, 0.62, u, DOOR + 4.3, B - 0.26, lime));
  mid(dull, slab(6.6, 4.5, 0.1, 0, DOOR + 2.25, B, 0x2a1e18), slab(2.36, 0.12, 0.2, 0, DOOR + 3.2, B - 0.12, bronze), hoop(1, 0.12, DOOR + 3.3, B - 0.16, 0.12, bronze), ...[0.45, 0.9, 1.35, 1.79, 2.24, 2.69].map((a) => dye(box(0.8, 0.05, 0.06).rotateZ(a).translate(Math.cos(a) * 0.55, DOOR + 3.3 + Math.sin(a) * 0.55, B - 0.1), 0x4f6b58)));
  both(dull, (s) => [slab(1.14, 3.1, 0.1, s * 0.585, DOOR + 1.56, B - 0.08, bronze), ...[0.85, 2.3].flatMap((y) => [slab(0.86, 0.05, 0.05, s * 0.585, DOOR + y - 0.55, B - 0.14, 0x5a4334), slab(0.86, 0.05, 0.05, s * 0.585, DOOR + y + 0.55, B - 0.14, 0x5a4334), slab(0.05, 1.1, 0.05, s * 0.19, DOOR + y, B - 0.14, 0x5a4334), slab(0.05, 1.1, 0.05, s * 0.98, DOOR + y, B - 0.14, 0x5a4334)]),
    slab(1.5, 4.35, 0.1, s * 2.4, DOOR + 2.2, B - 0.06, 0x33251d), slab(1.5, 0.05, 0.05, s * 2.4, DOOR + 2.75, B - 0.12, 0x261b16), slab(0.06, 0.5, 0.12, s * 1.85, DOOR + 1.15, B - 0.18, 0x1c1512)]);
  // Piers of brick carry small temples with an empty niche, an urn in it, and the cornice steps out over them.
  both(brick, (s) => [slab(3.1, 16.4, 0.6, s * 6.15, 5.3, F - 0.2, pale)]);
  const P = F - 0.5;
  both(stone, (s) => {
    const u = s * 6.15; return [slab(2.5, 0.3, 0.8, u, 8.35, P - 0.3, lime), slab(2.2, 0.2, 0.6, u, 8.1, P - 0.2, 0xeeeae0), slab(2.1, 0.45, 0.3, u, 8.72, P - 0.12, lime), slab(2, 3.2, 0.12, u, 10.4, P - 0.03, 0xeeeae0), hoop(0.45, 0.14, 10.95, P - 0.16, 0.1, lime).translate(u, 0, 0), ...sides.map((e) => dye(rod(0.15, 0.125, 2.75, u + e * 0.8, 8.95, P - 0.36, 9), lime)), ...sides.flatMap((e) => [slab(0.42, 0.22, 0.42, u + e * 0.8, 11.8, P - 0.33, 0xf1ede4), slab(0.4, 0.16, 0.4, u + e * 0.8, 9, P - 0.33, lime)]),
      slab(2.3, 0.4, 0.65, u, 12.1, P - 0.25, lime), plate(shape([[-1.3, 0], [1.3, 0], [0, 0.72]]), 0.72, P - 0.62, 0xeeeae0).translate(u, 12.3, 0), oval(u, 7.5, P - 0.12, 0.5, 0.5, 0.22, 0xeeeae0, 8), oval(u, 7.5, P - 0.3, 0.24, 0.28, 0.12, lime, 6), ...urn(u, 9, P - 0.2, 0.5)];
  });
  both(dull, (s) => [arched(0.9, 2.45, 8.95, P - 0.1, 0.02, 0x8e8778).translate(s * 6.15, 0, 0)]);
  both(brick, (s) => [slab(2.7, 5.4, 0.1, s * 9.1, 10.6, F - 0.02, pale), ...[8.45, 9.75].map((u) => arched(0.52, 3.9, 8.2, F - 0.09, 0.03, 0x9f886d).translate(s * u, 0, 0))]);
  both(lamps, (s) => [arched(0.52, 3.9, 8.2, F - 0.1, 0.03, 0x151c22).translate(s * 9.1, 0, 0)]);
  both(stone, (s) => [slab(2.6, 0.32, 0.4, s * 9.1, 8.02, F - 0.1, lime), ...[8.45, 9.1, 9.75].map((u) => hoop(0.26, 0.1, 11.84, F - 0.14, 0.08, 0xeeeae0).translate(s * u, 0, 0)), slab(1.95, 0.5, 0.36, s * 9.1, 4.95, F - 0.1, lime), ...sides.map((e) => slab(0.26, 3.7, 0.26, s * 9.1 + e * 0.85, DOOR + 1.85, F - 0.08, 0xeeeae0)), slab(2.6, 0.5, 0.3, s * 9.1, 0.85, F - 0.08, granite)]);
  both(dull, (s) => [slab(1.44, 3.6, 0.1, s * 9.1, DOOR + 1.8, F - 0.04, 0x1f1814), ...[-0.36, 0, 0.36].map((e) => slab(0.05, 0.9, 0.05, s * 9.1 + e, DOOR + 2.9, F - 0.1, 0x6d5a45))]);
  const runs: [number, number, number][] = [[0, 9.2, 0], [6.15, 3.3, -0.55], [-6.15, 3.3, -0.55], [9.15, 2.7, 0], [-9.15, 2.7, 0]];
  for (const [u, w, z] of runs) {
    mid(stone, slab(w, 0.36, 0.4, u, 13.3, F - 0.12 + z, lime), slab(w, 0.8, 0.3, u, 13.88, F - 0.02 + z, 0xdcd5c6), slab(w + 0.3, 0.2, 0.62, u, 14.36, F - 0.2 + z, lime), slab(w + 0.7, 0.3, 1.25, u, 14.98, F - 0.45 + z, lime), slab(w + 0.9, 0.2, 1.45, u, 15.22, F - 0.52 + z, 0xf1ede4), ...row(Math.round(w / 0.5), w - 0.1).map((v) => slab(0.22, 0.34, 0.55, u + v, 14.66, F - 0.42 + z, 0xeeeae0)));
    mid(stone, ...row(Math.max(2, Math.round(w / 0.62)), w - 0.6).map((v, i) => oval(u + v, 13.88, F - 0.17 + z, 0.24, i % 2 ? 0.2 : 0.27, 0.07, 0xeae5d9, 5)));
  }
  // Over the cornice: white blocks on the piers, a low gable that leans on a niche, and the cross.
  both(stone, (s) => [slab(3.1, 1.5, 1.6, s * 6.15, 16.05, F, lime), slab(3.5, 0.24, 2, s * 6.15, 16.9, F, 0xf1ede4), slab(3.2, 0.16, 1.8, s * 6.15, 17.08, F, lime), slab(2.7, 0.9, 1, s * 9.15, 15.75, F + 0.3, lime), slab(2.8, 0.2, 1.3, s * 9.15, 16.3, F + 0.2, 0xf1ede4)]);
  const rake: P2[] = [[4.6, 15.95], [3.3, 16.45], [2.1, 17], [1.3, 17.5]];
  mid(brick, plate(shape([[-4.6, 15.3], [4.6, 15.3], ...rake, ...[...rake].reverse().map(([x, y]): P2 => [-x, y])]), 1, F, pale));
  both(stone, (s) => rake.slice(1).map(([x, y], i) => { const [a, b] = rake[i], l = Math.hypot(x - a, y - b); return dye(box(l + 0.1, 0.32, 1.5).rotateZ(Math.atan2(y - b, s * (x - a))).translate((s * (a + x)) / 2, (b + y) / 2 + 0.1, F + 0.2), lime); }));
  mid(stone, block(2.9, 0.5, 1.4, 0, 15.6, F - 0.1, lime), block(2.1, 3.6, 0.9, 0, 17.5, F + 0.15, 0xeeeae0), slab(2.9, 0.3, 1.3, 0, 19.4, F, lime), plate(shape([[-1.65, 0], [1.65, 0], [0, 0.85]]), 1.3, F - 0.65, 0xf1ede4).translate(0, 19.55, 0), hoop(0.42, 0.13, 18.2, F - 0.4, 0.12, lime), ...urn(0, 16.1, F - 0.42, 0.44));
  mid(dull, arched(0.84, 2.5, 16.1, F - 0.32, 0.02, 0x8e8778));
  both(stone, (s) => [0.68, 1.02].map((u) => slab(0.2, 3.2, 0.22, s * u, 17.7, F - 0.38, lime)).concat([slab(0.75, 0.24, 0.4, s * 0.85, 19.15, F - 0.35, lime), slab(0.75, 0.3, 0.4, s * 0.85, 16, F - 0.35, lime), dye(new THREE.TorusGeometry(0.3, 0.13, 5, 10).translate(s * 1.3, 17.95, F + 0.1), lime)]));
  mid(dull, oval(0, 20.65, F, 0.28, 0.28, 0.28, 0x9a6d45, 8), block(0.26, 2.7, 0.24, 0, 22, F, 0xb08862), block(1.35, 0.26, 0.24, 0, 22.4, F, 0xb08862));

  // The church behind: aisles, a high nave under red tiles, two round arms, and the choir with its round end.
  const long = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, c = buff) => block(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, c), rim = (x0: number, x1: number, z0: number, z1: number, y: number, h: number, out: number, c = lime) => long(x0 - out, x1 + out, z0 - out, z1 + out, y, y + h, c);
  const gable = (x0: number, x1: number, z0: number, z1: number, y: number, top: number, c: number) => prism([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y, top, c, [[(x0 + x1) / 2 - 0.05, z0], [(x0 + x1) / 2 + 0.05, z0], [(x0 + x1) / 2 + 0.05, z1], [(x0 + x1) / 2 - 0.05, z1]]);
  brick.push(long(-10, 13.2, -25.2, -7, -6, 10.2), long(-6.4, 9.6, -28, -5, 9, 13.8), long(-7.4, 10.8, -6.6, 10.6, 5, 19.4), long(-5.7, 9.9, 10, 30.4, -3, 16.8), long(-16.6, -5.7, 9.2, 30.4, -4, 6.5), long(9.9, 17.7, 9.6, 30.3, -4, 6.5), long(-22.6, -16.6, 9.3, 23.4, -4, 6.2), long(-7.9, -5.6, 15.4, 17.8, 5, 20.4, pale), long(-13.4, 16.5, -10, -5, -6, 12.6));
  stone.push(long(-10.1, 13.3, -25.2, -7, -6, 0.6, granite), rim(-10, 13.2, -25.1, -7, 9.5, 0.35, 0.25), rim(-10, 13.2, -25.1, -7, 10.1, 0.25, 0.12), rim(-6.4, 9.6, -28, -5, 13.5, 0.4, 0.3), rim(-5.7, 9.9, 10, 30.4, 14.3, 0.35, 0.12), rim(-5.7, 9.9, 10, 30.4, 16.6, 0.3, 0.3), rim(-16.6, -5.7, 9.2, 30.4, 5.2, 0.35, 0.2), rim(-16.6, -5.7, 9.2, 30.4, 6.4, 0.25, 0.12), rim(9.9, 17.7, 9.6, 30.3, 5.2, 0.35, 0.2), rim(9.9, 17.7, 9.6, 30.3, 6.4, 0.25, 0.12), rim(-13.4, 16.5, -10, -5, 12.5, 0.35, 0.2), rim(-7.9, -5.6, 15.4, 17.8, 20.2, 0.3, 0.12));
  tiles.push(gable(-6.9, 10.1, -31.5, -5, 13.9, 18.9, tile), gable(-6.1, 10.3, 9, 28.5, 16.9, 20.8, tile), gable(-23, -16.2, 9.1, 23.2, 6.1, 8, tile));
  brick.push(gable(-22.6, -16.6, 23.2, 23.45, 6.1, 8.4, buff));
  dull.push(prism(rect(17.6, 16.6, 1.7, 2), 19.4, 21.2, 0x5d625f, rect(8, 7.4, 1.7, 2)), prism(ngon(3.2, 16, 0, 1.7, 2), 21.2, 21.7, 0x9fb0ae));
  // The curved gables over the arms.
  const crest: P2[] = [[-8.6, 19.2], [-8.4, 20.1], [-6.6, 20.2], [-5.6, 20.7], [-4.7, 21.7], [-3.4, 22], [-1.6, 22.9], [0, 23.2]], crown = [...crest, ...crest.slice(0, -1).reverse().map(([a, b]): P2 => [-a, b])];
  for (const [x, z] of [[-7.6, 2], [10.6, 2]]) {
    brick.push(plate(shape([[-8.6, 12], ...crown, [8.6, 12]]), 0.6, -0.3, buff).rotateY(pi / 2).translate(x, 0, z)); dull.push(block(0.7, 1.7, 0.9, x, 20.4, z, 0x26302f));
    stone.push(...crown.slice(1).map(([a, b], i) => { const [p, q] = crown[i]; return dye(box(Math.hypot(a - p, b - q) + 0.12, 0.24, 0.95).rotateZ(Math.atan2(b - q, a - p)).translate((a + p) / 2, (b + q) / 2 + 0.05, 0).rotateY(pi / 2).translate(x, 0, z), lime); }));
  }
  /** Round-topped windows with white sills and heads, set along a wall that faces the angle a. */
  const lit = (x: number, z: number, a: number, w: number, y: number, h: number) => {
    const at = (g: G) => g.rotateY(-pi / 2 - a).translate(x, 0, z);
    lamps.push(at(arched(w, h, y, -0.06, 0.05, 0x141c23))); stone.push(at(hoop(w / 2, 0.2, y + h - w / 2, -0.12, 0.14, 0xcfbb9f)), at(slab(w + 0.5, 0.2, 0.3, 0, y - 0.1, -0.08, lime)), at(slab(0.3, 0.45, 0.24, 0, y + h + 0.1, -0.12, lime)));
    dull.push(at(slab(0.06, h - 0.1, 0.06, 0, y + h / 2 - 0.05, -0.08, 0x5b5a4c)), ...row(3, h * 0.55).map((v) => at(slab(w, 0.05, 0.06, 0, y + h * 0.42 + v, -0.08, 0x5b5a4c))));
  };
  for (const s of sides) for (const z of [-22.2, -17.6, -13]) { lit(s < 0 ? -10 : 13.2, z, s < 0 ? pi : 0, 1.6, 3.4, 4.2); lit(s < 0 ? -6.4 : 9.6, z, s < 0 ? pi : 0, 1.3, 10.9, 2.2); }
  for (const s of sides) for (const z of [-24.6, -19.9, -15.3, -10.7]) brick.push(block(0.3, 9, 0.8, s < 0 ? -10.1 : 13.3, 5, z, pale));
  for (const s of sides) for (const z of [13.5, 21, 26]) lit(s < 0 ? -5.7 : 9.9, z, s < 0 ? pi : 0, 1.5, 9, 3.2);
  for (const [x, z] of [[-16.6, 26], [-16.6, 28.2], [17.7, 13], [17.7, 16], [17.7, 19], [17.7, 26]]) { dull.push(block(0.1, 2.3, 1.3, x, 3.2, z, 0x12181b)); stone.push(block(0.24, 0.3, 1.8, x, 4.5, z, lime), block(0.3, 0.5, 0.3, x, 4.55, z, lime), block(0.24, 0.18, 1.7, x, 1.95, z, lime)); }
  // Great scrolls sit on the shoulders of the choir and beside the curved gables.
  const scroll = (x: number, y: number, z: number, k: number, a: number) => { for (const [r, u, v] of [[0.62, 0, 0.6], [0.34, 0.15, 1.55]]) for (const g of [new THREE.TorusGeometry(r * k, 0.17 * k, 4, 9), new THREE.CylinderGeometry(r * k, r * k, 0.5 * k, 9).rotateX(pi / 2), new THREE.SphereGeometry(r * 0.45 * k, 5, 4).scale(1, 1, 1.9)]) stone.push(dye(g.translate(u * k, v * k, 0).rotateY(a).translate(x, y, z), lime)); };
  for (const s of sides) { const x = s < 0 ? -5.5 : 9.7; scroll(x, 16.9, 30.1, 1, s < 0 ? pi : 0); scroll(x, 16.9, 11, 1, s < 0 ? pi : 0); for (const z of [-5.6, 9.6]) scroll(s < 0 ? -8.2 : 11.2, 15.8, z, 1.1, s < 0 ? pi : 0); }
  lit(-19.6, 23.46, pi / 2, 1.9, 2.4, 4);
  // Round walls. The arms have brick piers under a wide cornice with teeth, the choir a band of medallions and a high parapet with green copper on it.
  const round = (cx: number, cz: number, r: number, from: number, to: number, n: number, y: [number, number, number, number], windows: number[], tall: P2, choir = false) => {
    const arc = (k: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [cx + Math.cos(a) * (r + k), cz + Math.sin(a) * (r + k)]; });
    const ringed = (k: number, y0: number, y1: number, c: number) => prism([...arc(k), [cx, cz]], y0, y1, c);
    const on = (a: number, g: G, k = 0) => g.rotateY(-pi / 2 - a).translate(cx + Math.cos(a) * (r + k), 0, cz + Math.sin(a) * (r + k)), spread = (count: number, make: (a: number) => void) => { for (let i = 0; i < count; i++) make(from + ((to - from) * (i + 0.5)) / count); };
    brick.push(ringed(0, -5, y[3], buff)); stone.push(ringed(0.12, -5, 1.1, granite), ringed(0.1, y[0], y[0] + 0.24, lime));
    if (choir) {
      stone.push(ringed(0.14, y[1], y[1] + 0.14, lime), ringed(0.06, y[1] + 0.14, y[1] + 0.62, 0xd0cabd), ringed(0.2, y[1] + 0.62, y[2], lime)); dull.push(ringed(0.16, y[3], y[3] + 0.16, verdigris));
      spread(26, (a) => stone.push(on(a, oval(0, y[1] + 0.38, -0.08, 0.2, 0.18, 0.06, 0xeeeae0, 5))));
      spread(12, (a) => { brick.push(on(a, slab(0.34, y[3] - y[2], 0.16, 0, (y[2] + y[3]) / 2, 0, pale), 0.03)); dull.push(on(a, block(0.5, 0.4, 0.5, 0, y[3] + 0.3, 0.1, 0x8fc2ae))); });
      for (const a of windows) stone.push(on(a, slab(0.7, 0.9, 0.4, 0, y[1] - 0.45, -0.08, lime)), on(a, oval(0, y[1] - 0.6, -0.3, 0.24, 0.3, 0.12, 0xeeeae0, 6)));
    } else {
      stone.push(ringed(0.12, y[1] - 1.5, y[1] - 1.3, lime), ringed(0.2, y[1] - 0.12, y[1] + 0.2, 0xeeeae0), ringed(0.62, y[1] + 0.42, y[2] - 0.25, lime), ringed(0.8, y[2] - 0.25, y[2], 0xeeeae0), ringed(0.14, y[3], y[3] + 0.26, lime));
      spread(44, (a) => stone.push(on(a, slab(0.26, 0.24, 0.4, 0, y[1] + 0.3, -0.12, lime))));
      spread(9, (a) => stone.push(on(a, slab(0.7, y[3] - y[2] + 0.4, 0.3, 0, (y[2] + y[3]) / 2 + 0.2, 0, lime))));
    }
    for (const a of windows) lit(cx + Math.cos(a) * (r * Math.cos((to - from) / n / 2)), cz + Math.sin(a) * (r * Math.cos((to - from) / n / 2)), a, 1.75, ...tall);
    if (!choir) spread(windows.length + 1, (a) => { brick.push(on(a, slab(1.15, y[1] - 0.9, 0.3, 0, (y[1] + 1.1) / 2, 0, pale))); stone.push(on(a, slab(1.35, 0.26, 0.46, 0, y[1] - 1.35, 0, 0xeeeae0)), on(a, slab(1.25, 0.24, 0.4, 0, y[1] - 1.7, 0, lime)), on(a, slab(1.35, 0.3, 0.5, 0, y[1] - 0.1, 0, lime))); });
  };
  round(-10.9, 1.9, 7.8, pi * 0.56, pi * 1.44, 18, [6.4, 12.9, 14, 15.6], [pi * 0.78, pi, pi * 1.22], [7.3, 4.4]);
  round(14.2, 1.8, 8.2, -pi * 0.44, pi * 0.44, 18, [6.4, 12.9, 14, 15.6], [-pi * 0.22, 0, pi * 0.22], [7.3, 4.4]);
  round(2.1, 21.9, 11.4, pi / 2 - 0.735, pi / 2 + 0.735, 10, [12.4, 14.3, 14.9, 17.4], [pi / 2 - 0.44, pi / 2, pi / 2 + 0.44], [5.8, 6.6], true);
  const end = Array.from({ length: 11 }, (_, i): P2 => { const a = pi / 2 - 0.735 + (1.47 * i) / 10; return [2.1 + Math.cos(a) * 11.2, 21.9 + Math.sin(a) * 11.2]; });
  dull.push(prism([...end, [2.1, 27]], 17.6, 20.9, verdigris, [...end.map((): P2 => [2.1, 28.4]), [2.1, 28]]));

  forecourt(mid, both, stone, dull, lamps);
  const glow = lights(lamps, 0xffb870); glow.name = 'panes'; (glow.material as THREE.MeshStandardMaterial).roughness = 0.9; // or the low sun would stand in the great window
  return group(made(brick, 'brick'), made(stone, 'stone'), ...dullAndGreen(dull), made(tiles, 'tiles'), glow);
}
const TOWERS: P2[] = [[-13.05, -29.1], [15.62, -29.1]];
/** A plain urn, h high in all. */
const urn = (x: number, y: number, z: number, h: number): Parts => [lathe([[0.3, 0], [0.3, 0.12], [0.12, 0.3], [0.1, 0.6], [0.42, 1.2], [0.5, 1.8], [0.4, 2], [0.24, 2.1], [0.3, 2.3], [0.1, 2.6], [0, 2.7]].map(([a, b]): P2 => [a * h * 0.72, b * h * 1.3]), 0xf1ede4, 9).translate(x, y, z)];

/** From the doors two flights lead down to a terrace, held by a wall that bulges towards the street. Stairs run down on both sides of it, along the feet of the towers. */
function forecourt(mid: Put, both: (to: Parts, make: (s: number) => Parts) => void, stone: Parts, dull: Parts, lamps: Parts) {
  const grey = 0x7f7b73, Z = -33.3, step = (n: number, y: number, z: number, w: number, rise: number, tread: number, c: number) => Array.from({ length: n }, (_, i) => block(w + i * 0.1, 3, tread + 0.02, 0, y - i * rise - 1.5, z - (i + 0.5) * tread, i % 2 ? c : c - 0x060606));
  mid(stone, block(8.6, 5, 1.7, 0, DOOR - 2.5, FACE + 1, granite), ...step(5, DOOR, Z + 0.2, 8.6, 0.165, 0.34, granite), block(12, 4, 1.4, 0, 0.275 - 2, Z - 2.2, grey), ...step(7, 0.275 - 0.168, Z - 2.9, 12, 0.168, 0.34, 0xa19e96));
  // The bulging wall with its coping.
  const bow = (r: number): P2[] => Array.from({ length: 17 }, (_, i) => { const a = -pi / 2 + (i / 8 - 1) * 0.91; return [Math.cos(a) * r, -30.4 + Math.sin(a) * r]; }), hull: P2[] = [...bow(10.9), [8.7, -33], [-8.7, -33]];
  mid(stone, prism(hull, -8, TERRACE, grey));
  const lip = (r0: number, r1: number, y0: number, y1: number, c: number) => prism([...bow(r1), ...bow(r0).reverse()], y0, y1, c);
  mid(stone, lip(10.55, 10.9, TERRACE - 0.1, 0, 0x8b877f), lip(10.45, 11, 0, 0.16, 0x67645d), lip(10.8, 10.98, TERRACE - 0.4, TERRACE - 0.15, 0x6f6c65));
  // The stairs, their sloping walls and the piers with lamps.
  both(stone, (s) => {
    const out: Parts = [];
    for (let i = 0; i < 14; i++) out.push(block(0.36, 4, 2.7, s * (8.85 + i * 0.34), TERRACE - i * 0.165 - 2, -35.05, i % 2 ? 0xa19e96 : 0x9a978f));
    out.push(block(3, 5, 4.2, s * 15.05, -3.2 - 2.5, -35.4, grey), block(6.1, 5, 1.1, s * 7.3, DOOR - 2.5, -33.75, granite)); // the second one leads along the wall to the side doors
    for (let i = 0; i < 17; i++) out.push(block(2.4, 3, 0.36, s * 15.05, -3.36 - i * 0.165 - 1.5, -37.65 - i * 0.34, i % 2 ? 0xa19e96 : 0x9a978f));
    const slope = plate(shape([[8.7, -8], [13.7, -8], [13.7, -2.3], [13.3, -2.3], [8.7, 0]]), 0.32, -36.75, 0x8b877f), cap = dye(box(5.15, 0.14, 0.46).rotateZ(-0.464).translate(11, -1.05, -36.6), 0x7d7a73);
    if (s < 0) { slope.rotateY(pi).translate(0, 0, -73.18); cap.rotateY(pi).translate(0, 0, -73.2); }
    out.push(slope, cap);
    for (const u of [13.72, 16.4]) out.push(plate(shape([[36.6, -8], [43.4, -8], [43.4, -5.1], [37.6, -2.3], [36.6, -2.3]]), 0.3, -0.15, 0x8b877f).rotateY(pi / 2).translate(s * u, 0, 0));
    out.push(block(0.3, 5.7, 3.7, s * 16.4, -5.15, -34.9, 0xa3a098));
    for (const [u, z, y] of PIERS) out.push(block(0.8, 7, 0.8, s * u, y - 3.5, z, 0xa3a098), block(0.98, 0.18, 0.98, s * u, y + 0.06, z, 0x7d7a73));
    // A low wall holds the planting along the pavement.
    out.push(block(13.5, 4, 0.35, s * 6.75, -5.95, -43.7, grey), block(13.5, 0.14, 0.5, s * 6.75, -3.95, -43.7, 0x8b877f));
    return out;
  });
  mid(dull, prism([[-13.5, -43.6], [13.5, -43.6], [13.5, -36.8], [8, -36.8], [0, -41], [-8, -36.8], [-13.5, -36.8]], -5, -4.05, 0x453a2c));
  both(dull, (s) => {
    const out: Parts = [];
    for (const [u, z, y] of PIERS) out.push(dye(rod(0.1, 0.06, 1.5, s * u, y + 0.1, z, 7), 0x26302c), dye(rod(0.24, 0.05, 0.22, s * u, y + 2.12, z, 6), 0x26302c), dye(rod(0.05, 0.17, 0.12, s * u, y + 1.56, z, 6), 0x26302c));
    for (const u of [1.5, 5.6]) for (const [a, b] of [[[DOOR + 0.9, Z + 0.1], [0.275 + 0.9, Z - 1.6]], [[0.2 + 0.9, Z - 2.9], [TERRACE + 0.9, Z - 5.3]]]) if (u < 4.3 || b[0] < 0.5) out.push(beam([s * u, a[0], a[1]], [s * u, b[0], b[1]], 0.028, 0x1c2120, 5), beam([s * u, a[0] - 0.95, a[1]], [s * u, a[0], a[1]], 0.028, 0x1c2120, 5), beam([s * u, b[0] - 0.95, b[1]], [s * u, b[0], b[1]], 0.028, 0x1c2120, 5));
    out.push(beam([s * 15.05, -2.45, -37.6], [s * 15.05, -5.1, -43.1], 0.028, 0x1c2120, 5), ...[0, 1, 2, 3].map((i) => beam([s * 15.05, -2.47 - i * 0.876, -37.65 - i * 1.8], [s * 15.05, -3.5 - i * 0.876, -37.65 - i * 1.8], 0.024, 0x1c2120, 5)));
    out.push(beam([s * 6.6, DOOR + 0.95, -34.2], [s * 10.25, DOOR + 0.95, -34.2], 0.028, 0x1c2120, 5), beam([s * 6.6, DOOR + 0.5, -34.2], [s * 10.25, DOOR + 0.5, -34.2], 0.02, 0x1c2120, 4), ...[6.6, 7.8, 9, 10.25].map((u) => beam([s * u, DOOR, -34.2], [s * u, DOOR + 0.95, -34.2], 0.026, 0x1c2120, 5)));
    // Slim cypresses beside the bulge, clipped shrubs in front of it and at the towers.
    for (const [u, z, h] of [[8.6, -38.3, 5.6], [10.6, -38, 6], [11.4, -38.5, 5.2]]) out.push(cone(s * u, -4.1, z, 0.55, h, 0x2f4a2b, 0.62));
    for (let i = 0; i < 7; i++) { const u = 1.1 + i * 1.72, k = 0.5 + 0.22 * noise(i + s); out.push(bush(s * u, -4.05 + k * 0.62, -42.75 + 0.3 * noise(i * 3 + s), k * 1.05, k * 0.85, k * 0.95, i % 3 ? 0x3f5b2d : 0x506834)); }
    return out;
  });
  both(lamps, (s) => PIERS.map(([u, z, y]) => dye(rod(0.14, 0.2, 0.44, s * u, y + 1.68, z, 6), 0xf2e6c8)));
}
const PIERS: [number, number, number][] = [[8.7, -36.6, 0.75], [13.72, -37, -2], [13.72, -43.3, -3.7], [16.4, -43.3, -3.7]];

const church: P2[] = [[-17.3, -33.4], [-10, -33.4], [-10, -36.8], [-7.4, -36.8], [-4.5, -39.3], [1.3, -41.4], [7.1, -39.3], [10, -36.8], [12.3, -36.8], [12.3, -33.4], [19.8, -33.4], [19.8, -24.9], [13.4, -24.9], [13.4, -10], [16.6, -10], [16.6, -6], [20, -4], [21.8, -1.3], [22.5, 1.8], [21.8, 5], [20, 7.6], [17.8, 9.6], [17.8, 30.4], [9.9, 30.4], [6.9, 32.3], [2.3, 33.4], [-2.4, 32.6], [-5.8, 30.5], [-16.7, 30.5], [-16.7, 23.5], [-22.7, 23.5], [-22.7, 9.2], [-15.4, 9.2], [-18, 5.4], [-18.7, 2.2], [-18, -1], [-16.2, -3.8], [-13.5, -5.6], [-13.5, -10], [-10.2, -10], [-10.2, -24.9], [-17.3, -24.9]];
const CATHEDRAL: Landmark = { name: 'St James Cathedral', near: 3000, lat: 47.607671, lon: -122.325848, look: 239, clear: 34, build: cathedral,
  body: [church, ...sides.map((s) => strip([[AXIS, -43.7], [AXIS + s * 13.4, -43.7]], 0.25)), ...sides.flatMap((s) => [13.72, 16.4].map((u) => strip([[AXIS + s * u, -36.6], [AXIS + s * u, -43.7]], 0.25)))],
  move(o, _time, night) { flood(o, night, 0xffd9a6, 0.26, 24); tend(o, night); ((o.getObjectByName('panes') as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = night * 0.62; } };

export const FIRST_HILL: Landmark[] = [
  CATHEDRAL,
  { name: 'Sorrento Hotel', lat: 47.6089657, lon: -122.3267969, look: 103.5, clear: 11, build: sorrento,
    body: [hotelWalls, ngon(2.05, 12, 0, ...FOUNT), ...FENCES.map((f) => strip(f)), rect(0.9, 0.9, 2.55, -24.75), rect(0.9, 0.9, -2.05, -24.95), rect(0.9, 0.9, -8.95, -18.1), ngon(0.4, 6, 0, 2, -26.3), ngon(0.4, 6, 0, -2.2, -26.4), ...sides.flatMap((s) => [rect(0.2, 0.2, s * 3.25, -8.1), rect(0.2, 0.2, s * 3.25, -4.6)])],
    move(o, time, night) {
      flood(o, night, 0xffcf96, 0.2, 9); shine(o, night, 0.75); tend(o, night); ((o.getObjectByName('near') as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = night * 0.085;
      o.getObjectByName('jets')!.rotation.y = Math.floor(time * 9) * 2.4;
    },
    visit(o, _time, _night, east, south, world) {
      const p = o.position, a = (103.5 * pi) / 180, c = Math.cos(a), s = Math.sin(a);
      if (o.userData.world !== world) {
        o.userData.world = world;
        world.walkways.push((u, v) => { const x = u - p.x, z = v - p.z; if (Math.abs(x) > 32 || Math.abs(z) > 32) return undefined; const h = footing(x * c + z * s, z * c - x * s); return h === undefined ? undefined : p.y + h; });
        world.version++; // no car of the map may stay parked in the court
      }
      o.traverse((m) => { if (m.name === 'near' || m.name === 'jets') m.visible = Math.hypot(east, south) < 170; });
      return false;
    } },
  { name: 'Frye Art Museum', lat: 47.607173, lon: -122.32424, look: 238, clear: 25, build: frye, body: [fryeWalls],
    move(o, _time, night) { shine(o, night, 0.95); flood(o, night, 0xffdcae, 0.12, 6); tend(o, night); } },
];
