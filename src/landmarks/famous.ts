import * as THREE from 'three';
import { bar, box, dye, join, rod } from '../scene/models';
import type { Landmark } from './index';
import { solid } from './seattle';

// Sights that everybody knows by their outline. Sizes are the real ones, in metres.

type P3 = [number, number, number];
type Line = [number, number][];
type Parts = THREE.BufferGeometry[];
/** Reads a value off a line of (height, value) points. */
const along = (l: Line, y: number) => { let i = 1; while (i < l.length - 1 && l[i][0] < y) i++; const [a, b] = [l[i - 1], l[i]], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * t; };

/** A tower of iron on four legs: each leg is a cage of its own until they meet. */
function cage(parts: Parts, levels: number[], half: Line, leg: Line, thick: Line, colour: (y: number) => number) {
  for (let k = 0; k + 1 < levels.length; k++) {
    const y0 = levels[k], y1 = levels[k + 1], one = along(leg, y0) >= along(half, y0) * 0.98, c = colour((y0 + y1) / 2), r = along(thick, y0);
    for (const [sx, sz] of one ? [[1, 1]] : [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const p = (y: number, i: number, j: number): P3 => { const o = along(half, y), l = one ? o * 2 : along(leg, y); return [sx * (o - i * l), y, sz * (o - j * l)]; }, ring = [[0, 0], [1, 0], [1, 1], [0, 1]];
      ring.forEach(([i, j], n) => {
        const [u, v] = ring[(n + 1) % 4];
        parts.push(dye(bar(p(y0, i, j), p(y1, i, j), r, r * 0.95, 5), c), dye(bar(p(y0, i, j), p(y1, u, v), r * 0.42, r * 0.42, 4), c), dye(bar(p(y0, u, v), p(y1, i, j), r * 0.42, r * 0.42, 4), c), dye(bar(p(y1, i, j), p(y1, u, v), r * 0.55, r * 0.55, 4), c));
      });
    }
  }
}
/** A floor with a hole in the middle. */
const deck = (half: number, wide: number, y: number, high: number, colour: number): Parts => [-1, 1].flatMap((s) => [dye(box(half * 2, high, wide, 0, y + high / 2, s * (half - wide / 2)), colour), dye(box(wide, high, half * 2, s * (half - wide / 2), y + high / 2, 0), colour)]);
/** Warm light at night. */
export const lit = (o: THREE.Object3D, night: number, colour: number, power: number) => { const m = (o.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial; m.emissive.set(colour); m.emissiveIntensity = night > 0.5 ? power : 0; };
export const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...o); return g; };

function eiffel() {
  const c = 0x7a644c, p: Parts = [], half: Line = [[0, 62.4], [57, 35], [115, 19.5], [150, 13], [195, 8.6], [276, 5]], leg: Line = [[0, 25], [57, 16], [115, 11], [165, 11.5], [180, 30]];
  cage(p, [0, 12, 24, 35, 46, 57, 69, 81, 93, 104, 115, 128, 141, 154, 167, 180, 193, 206, 219, 232, 245, 258, 272], half, leg, [[0, 1.15], [115, 0.62], [276, 0.26]], () => c);
  p.push(...deck(36.5, 13, 56, 5.2, 0x6b5743), ...deck(38, 2, 61, 1.1, c), ...deck(21, 9, 114.5, 4.2, 0x6b5743), ...deck(22, 1.6, 118.6, 1, c));
  for (const s of [0, 1, 2, 3]) { // the great arches between the feet
    const a = (s * Math.PI) / 2, at = (t: number, k: number): P3 => { const x = Math.cos(t) * (38 - k), y = 9 + Math.sin(t) * (43 - k), o = along(half, y) + 0.4; return [x * Math.cos(a) - o * Math.sin(a), y, x * Math.sin(a) + o * Math.cos(a)]; };
    for (let i = 0; i < 26; i++) { const t = (i / 26) * Math.PI, u = ((i + 1) / 26) * Math.PI; p.push(dye(bar(at(t, 0), at(u, 0), 0.6, 0.6, 5), c), dye(bar(at(t, 3.4), at(u, 3.4), 0.5, 0.5, 5), c), dye(bar(at(t, 0), at(u, 3.4), 0.28, 0.28, 4), c), dye(bar(at(t, 3.4), at(u, 0), 0.28, 0.28, 4), c)); }
    for (const [x, z] of [[1, 1], [-1, 1]]) if (s < 2) p.push(dye(box(27, 4, 27, (s ? -1 : 1) * x * 50, 2, (s ? -1 : 1) * z * 50), 0xb8ac96));
  }
  p.push(dye(box(15, 6, 15, 0, 275, 0), 0x6b5743), dye(box(17, 0.8, 17, 0, 278.4, 0), c), dye(box(9, 7, 9, 0, 282, 0), c), dye(new THREE.SphereGeometry(4.2, 16, 8, 0, 7, 0, 1.6).translate(0, 285.4, 0), c), dye(rod(1.5, 0.5, 40, 0, 289, 0, 8), 0x8b8378));
  return group(solid(p, 0.62, 0.25));
}

function tokyoTower() {
  const red = 0xe0461f, white = 0xf0ede6, p: Parts = [], half: Line = [[0, 40], [40, 25.5], [80, 16.8], [120, 11.6], [150, 9], [224, 5.2], [255, 3]], band = (y: number) => (y < 112 ? red : Math.floor((y - 112) / 36) % 2 ? red : white);
  cage(p, [0, 10, 20, 31, 42, 54, 66, 78, 90, 101, 112, 124, 136, 148, 160, 172, 184, 196, 208, 220, 232, 244, 256], half, [[0, 9], [80, 6.5], [112, 13], [124, 40]], [[0, 1], [120, 0.55], [256, 0.28]], band);
  p.push(dye(box(25, 10.5, 25, 0, 145 + 5, 0), white), dye(box(25.3, 2.4, 25.3, 0, 148.4, 0), 0x2a3338), dye(box(25.3, 2.4, 25.3, 0, 153, 0), 0x2a3338), dye(box(27, 0.7, 27, 0, 155.6, 0), white));
  p.push(dye(rod(6.2, 7.6, 2, 0, 221, 0, 20), white), dye(rod(7.6, 7.6, 3, 0, 223, 0, 20), 0x2a3338), dye(rod(7.6, 6.4, 1.6, 0, 226, 0, 20), white), dye(rod(1.7, 1.3, 40, 0, 254, 0, 8), white), dye(rod(1.2, 0.3, 40, 0, 293, 0, 8), red));
  p.push(dye(box(52, 17, 52, 0, 8.5, 0), 0xc9c3b6), dye(box(52.4, 2, 52.4, 0, 6, 0), 0x39434a), dye(box(52.4, 2, 52.4, 0, 12, 0), 0x39434a));
  return group(solid(p, 0.5, 0.1));
}

/** Four-sided roofs and spires. */
const spire = (w0: number, w1: number, h: number, y: number, colour: number) => dye(new THREE.CylinderGeometry(w1 * 0.7071, w0 * 0.7071, h, 4, 1).rotateY(Math.PI / 4).translate(0, y + h / 2, 0), colour);

function bigBen() {
  const stone = 0xc2a878, dark = 0x3a4247, gold = 0xc89a3a, p: Parts = [];
  p.push(dye(box(12, 50, 12, 0, 25, 0), stone), dye(box(13.2, 3, 13.2, 0, 1.5, 0), 0xa8936c));
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) p.push(dye(rod(1.05, 1, 64, x * 6.1, 0, z * 6.1, 8), stone), dye(rod(1, 0.05, 4.5, x * 6.1, 64, z * 6.1, 8), stone));
  for (const a of [0, 1, 2, 3]) {
    const put = (g: THREE.BufferGeometry, colour: number) => p.push(dye(g.rotateY((a * Math.PI) / 2), colour));
    for (let i = -2; i <= 2; i++) { put(box(0.55, 46, 0.5, i * 1.95, 25, 6.15), stone); if (i < 2) for (let y = 8; y < 46; y += 6.4) put(box(0.72, 4.3, 0.25, (i + 0.5) * 1.95, y + 1.6, 6.02), 0x4a463c); }
    for (let y = 4.5; y < 50; y += 6.4) put(box(11, 0.55, 0.45, 0, y, 6.15), stone);
    for (let i = -2; i <= 2; i++) put(box(1.15, 5, 0.3, i * 2.2, 64.4, 6.15), 0x2c2a26);
    put(box(12.2, 0.5, 0.5, 0, 50.2, 6.6), gold); put(box(12.2, 0.5, 0.5, 0, 59.6, 6.6), gold);
  }
  p.push(dye(box(13, 11, 13, 0, 55, 0), stone), dye(box(12, 7, 12, 0, 64, 0), stone), dye(box(13.4, 0.9, 13.4, 0, 67.8, 0), stone));
  p.push(spire(13, 6.4, 11.5, 68.2, dark), dye(box(5.6, 5.4, 5.6, 0, 82.2, 0), gold), dye(box(4.4, 4.2, 5.7, 0, 82.2, 0), 0x2c2a26), dye(box(5.7, 4.2, 4.4, 0, 82.2, 0), 0x2c2a26), spire(6.6, 0.3, 11, 84.8, dark), dye(rod(0.12, 0.05, 3.5, 0, 95, 0, 5), gold));
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = 512; g.translate(256, 256);
  g.fillStyle = '#1c2430'; g.beginPath(); g.arc(0, 0, 256, 0, 7); g.fill(); g.fillStyle = '#f3eedd'; g.beginPath(); g.arc(0, 0, 236, 0, 7); g.fill();
  g.strokeStyle = '#26303d'; g.lineWidth = 5; for (const r of [212, 160]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, big = i % 5 === 0; g.lineWidth = big ? 13 : 3; g.beginPath(); g.moveTo(Math.cos(a) * (big ? 166 : 214), Math.sin(a) * (big ? 166 : 214)); g.lineTo(Math.cos(a) * (big ? 208 : 230), Math.sin(a) * (big ? 208 : 230)); g.stroke(); }
  g.lineCap = 'round'; for (const [a, l, w] of [[-0.62, 112, 17], [0.95, 188, 10]]) { g.lineWidth = w; g.beginPath(); g.moveTo(-Math.cos(a) * 24, -Math.sin(a) * 24); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); g.stroke(); }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const face = new THREE.Mesh(join([0, 1, 2, 3].map((a) => new THREE.CircleGeometry(4, 40).translate(0, 55, 6.64).rotateY((a * Math.PI) / 2))), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffe2a8, emissiveIntensity: 0, roughness: 0.4 }));
  return group(solid(p, 0.85, 0), face);
}

/** A block with an arched opening, seen from the front. */
export function arched(wide: number, high: number, deep: number, hole: number, spring: number, z: number, colour: number) {
  const s = new THREE.Shape(), w = wide / 2, h = hole / 2;
  s.moveTo(-w, 0); s.lineTo(-h, 0); s.lineTo(-h, spring); s.absarc(0, spring, h, Math.PI, 0, true); s.lineTo(h, 0); s.lineTo(w, 0); s.lineTo(w, high); s.lineTo(-w, high); s.closePath();
  return dye(new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, z - deep / 2), colour);
}

function arcDeTriomphe() {
  const stone = 0xd8c9a8, shade = 0xc9b993, p: Parts = [];
  for (const s of [-1, 1]) p.push(arched(44.8, 38, 7, 14.6, 22, s * 7.7, stone), arched(22.2, 38, 15.1, 8.4, 14.5, s * 14.85, shade).rotateY(Math.PI / 2));
  p.push(dye(box(15, 9, 9, 0, 33.8, 0), shade), dye(box(46.6, 1.5, 24, 0, 38.4, 0), stone), dye(box(44.8, 7.6, 22.2, 0, 42.6, 0), stone), dye(box(46.4, 1.3, 23.8, 0, 46.8, 0), stone), dye(box(42, 2.6, 19.5, 0, 48.6, 0), shade), dye(box(45.6, 0.8, 23, 0, 29.6, 0), stone));
  // Groups of figures on the four pillars, wreaths and shields above.
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    p.push(dye(box(7.6, 2.4, 1.5, x * 14.9, 5.6, z * 11.6), stone)); for (let i = 0; i < 9; i++) p.push(dye(new THREE.SphereGeometry(1, 8, 6).scale(0.95 + (i % 3) * 0.2, 1.5 + ((i * 5) % 4) * 0.3, 0.75).translate(x * 14.9 + ((i % 3) - 1) * 2.1, 8.4 + Math.floor(i / 3) * 3.1, z * 11.9), shade));
    p.push(dye(box(9, 4.4, 0.4, x * 14.9, 24.4, z * 11.2), shade));
  }
  for (let i = 0; i < 15; i++) for (const z of [-1, 1]) p.push(dye(new THREE.CylinderGeometry(1, 1, 0.5, 14).rotateX(Math.PI / 2).translate((i - 7) * 2.95, 42.7, z * 11.2), shade));
  return group(solid(p, 0.9, 0));
}

function towerBridge() {
  const stone = 0xc4bca8, slate = 0x4a5560, blue = 0x86b4cf, white = 0xe6e9ea, p: Parts = [];
  for (const s of [-1, 1]) {
    const z = s * 41;
    p.push(arched(19.6, 47, 10.4, 10, 15, z, stone), dye(box(27, 8.6, 30, 0, 0, z), 0x9d9684));
    for (const x of [-1, 1]) for (const e of [-1, 1]) p.push(dye(rod(1.75, 1.65, 52, x * 9.6, 0, z + e * 5, 10), stone), dye(rod(1.8, 0.05, 9, x * 9.6, 52, z + e * 5, 10), slate));
    for (const y of [24, 32, 40, 46.6]) p.push(dye(box(20.6, 0.7, 11.4, 0, y, z), 0xb0a792));
    for (const e of [-1, 1]) for (const y of [26, 34, 41.5]) for (let i = -2; i <= 2; i++) p.push(dye(box(1.5, 3.8, 0.3, i * 3, y + 2, z + e * 5.25), 0x3b4248));
    p.push(dye(new THREE.CylinderGeometry(0.4, 1, 15, 4, 1).rotateY(Math.PI / 4).scale(11.4, 1, 6.4).translate(0, 54.5, z), slate), dye(rod(0.25, 0.05, 6, 0, 62, z, 5), 0xc8a24a));
    // Chains from the towers down to the gates at both ends.
    for (const x of [-9, 9]) {
      const q = (t: number, k: number): P3 => [x, 41 - 30 * Math.sin(Math.min(1, t) * Math.PI * 0.5) + (t > 0.78 ? (t - 0.78) * 42 : 0) - k, z + s * (5 + t * 76)];
      for (let i = 0; i < 20; i++) { const a = i / 20, b = (i + 1) / 20, g = 3.4 * Math.sin(a * Math.PI) + 0.8, h = 3.4 * Math.sin(b * Math.PI) + 0.8; p.push(dye(bar(q(a, 0), q(b, 0), 0.38, 0.38, 5), blue), dye(bar(q(a, g), q(b, h), 0.38, 0.38, 5), blue), dye(bar(q(a, 0), q(b, h), 0.17, 0.17, 4), white), dye(bar(q(a, g), [x, 9, q(a, 0)[2]], 0.12, 0.12, 4), white)); }
      p.push(dye(box(4, 24, 5, x * 1.12, 12, z + s * 81), stone), dye(new THREE.CylinderGeometry(0.1, 2.9, 5, 4).rotateY(Math.PI / 4).translate(x * 1.12, 26.5, z + s * 81), slate));
    }
    p.push(dye(box(17, 4, 4, 0, 20, z + s * 81), stone));
  }
  for (const x of [-5.6, 5.6]) { // the walkways high above the river
    p.push(dye(box(3.4, 0.6, 72, x, 40, 0), blue), dye(box(3.6, 0.6, 72, x, 44.8, 0), blue));
    for (const e of [-1.7, 1.7]) for (let i = 0; i < 18; i++) { const a = -36 + i * 4; p.push(dye(bar([x + e, 40.2, a], [x + e, 44.7, a + 4], 0.16, 0.16, 4), white), dye(bar([x + e, 44.7, a], [x + e, 40.2, a + 4], 0.16, 0.16, 4), white)); }
  }
  return group(solid(p, 0.75, 0.02));
}

const ORANGE = 0xc23b26;
function gateTower() {
  const p: Parts = [], steps: [number, number, number, number][] = [[0, 74, 9.6, 16], [74, 122, 8.2, 13.4], [122, 161, 7, 11.2], [161, 194, 5.8, 9.6], [194, 227, 4.8, 8.2]];
  for (const x of [-1, 1]) for (const [a, b, w, d] of steps) { p.push(dye(box(w, b - a, d, x * 13.7, (a + b) / 2, 0), ORANGE)); for (const e of [-0.3, 0, 0.3]) for (const f of [-1, 1]) p.push(dye(box(w * 0.12, b - a, 0.6, x * 13.7 + e * w, (a + b) / 2, (f * d) / 2 + f * 0.2), ORANGE)); }
  for (const [y, h] of [[118, 11], [157, 10], [190, 9], [220, 8]]) p.push(dye(box(20, h, 5, 0, y, 0), ORANGE), dye(box(17, h * 0.55, 5.5, 0, y, 0), 0xa93220));
  for (const [a, b] of [[14, 38], [38, 62]]) p.push(dye(bar([-9.5, a, 0], [9.5, b, 0], 1.3, 1.3, 6), ORANGE), dye(bar([9.5, a, 0], [-9.5, b, 0], 1.3, 1.3, 6), ORANGE), dye(box(19, 2.4, 3, 0, b, 0), ORANGE));
  p.push(dye(box(56, 13, 34, 0, 0, 0), 0xa9a498));
  return group(solid(p, 0.55, 0.05));
}
/** Main cables, hangers and the trusses beside the road. M: half the span, S: half of all of it. */
export function cables(M: number, S: number, low: number, top: number, road: number, half: number, step: number, thick: number, ORANGE: number) {
  const p: Parts = [], at = (z: number) => { const a = Math.abs(z); return a < M ? low + (top - low) * (a / M) ** 2 : top + ((road + 3 - top) * (a - M)) / (S - M) - 34 * Math.sin(((a - M) / (S - M)) * Math.PI) * 0.35; };
  for (const x of [-half, half]) {
    for (let z = -S; z < S; z += step) {
      const e = Math.min(S, z + step), y = at(z);
      p.push(dye(bar([x, y, z], [x, at(e), e], thick, thick, 6), ORANGE));
      if (Math.abs(Math.abs(z) - M) > 9) p.push(dye(bar([x, y, z], [x, road, z], 0.09, 0.09, 4), ORANGE));
      p.push(dye(bar([x, road - 7.6, z], [x, road, (z + e) / 2], 0.3, 0.3, 4), ORANGE), dye(bar([x, road, (z + e) / 2], [x, road - 7.6, e], 0.3, 0.3, 4), ORANGE), dye(bar([x, road - 7.6, z], [x, road, z], 0.26, 0.26, 4), ORANGE));
    }
    p.push(dye(box(0.9, 1, S * 2, x, road, 0), ORANGE), dye(box(0.9, 1, S * 2, x, road - 7.6, 0), ORANGE));
  }
  return group(solid(p, 0.55, 0.05));
}

export const FAMOUS: Landmark[] = [
  { name: 'Eiffel Tower', high: true, lat: 48.858262, lon: 2.294495, clear: 85, look: 44, build: eiffel, move: (o, _, night) => lit(o, night, 0xffa23c, 0.75) },
  { name: 'Arc de Triomphe', lat: 48.873778, lon: 2.295037, clear: 32, look: 115, build: arcDeTriomphe, move: (o, _, night) => lit(o, night, 0xffb763, 0.16) },
  { name: 'Big Ben', lat: 51.500701, lon: -0.124573, clear: 9, look: 6, build: bigBen, move: (o, _, night) => { lit(o, night, 0xffc470, 0.13); ((o.children[1] as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = night > 0.2 ? 0.9 : 0; } },
  { name: 'Tower Bridge', lat: 51.505515, lon: -0.075366, clear: 62, look: 23, build: towerBridge, move: (o, _, night) => lit(o, night, 0x9fc4ff, 0.1) },
  { name: 'Tokyo Tower', high: true, lat: 35.658589, lon: 139.745447, clear: 48, look: 34, build: tokyoTower, move: (o, _, night) => lit(o, night, 0xff7a2c, 0.6) },
  { name: 'Golden Gate Bridge, south tower', high: true, lat: 37.814014, lon: -122.477805, clear: 40, look: 354.5, build: gateTower },
  { name: 'Golden Gate Bridge, north tower', high: true, lat: 37.825496, lon: -122.479312, clear: 40, look: 354.5, build: gateTower },
  { name: 'Golden Gate Bridge', high: true, lat: 37.819755, lon: -122.478558, look: 354.5, build: () => cables(640, 983, 79, 226, 68, 13.7, 15.24, 0.55, ORANGE) },
];
