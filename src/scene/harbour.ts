import * as THREE from 'three';
import { clamp, hash, mix, smooth, toLocal } from '../shared/geo';
import { box, bar, dye, prism, rod, type P2, type Parts } from '../landmarks/kit';
import type { World } from '../world';
import { back, DRIFT, DRIFTED, moving } from './film/marks';
import { patch, world as light } from './materials';
import { Many } from './many';
import { wakes } from './water';

// What lives on the water of a harbour town: ships, cranes, yachts, a seaplane, gulls. Everything of one kind is one drawing, coarse from afar.

type Spot = [lat: number, lon: number];
export interface Harbour {
  /** Container cranes and ships that lie at the quay: near the edge of the water, and the bearing in which the water is. */ cranes: [...Spot, bearing: number][]; docked: [...Spot, bearing: number, kind: Hull][];
  /** Ships at anchor. The wind turns them all the same way. */ anchored: [...Spot, kind: Hull][];
  /** Where people sail: the middle, how far it goes, and how many. */ sailing: [...Spot, reach: number, count: number][];
  /** Landing stages: where the first begins, the bearing it runs, how long, how many lie side by side to its right, and how far apart; then how large the boats are. */ marinas: [...Spot, bearing: number, long: number, count: number, gap: number, size: number][];
  /** Boats on their rounds: speed in m/s, kind, and the way. */ rounds: { v: number; kind: Hull; way: Spot[] }[];
  buoys: [...Spot, colour: number][];
  /** A seaplane that comes and goes: seconds, place, height above the water. */ flight: [t: number, ...Spot, h: number][]; /** The others wait here. */ planes: [...Spot, bearing: number][];
}
type Hull = 'container' | 'bulk' | 'tug' | 'trawler' | 'launch';

// ---- Models. The bow points to -z, the water is at 0. part: 1 is a lamp, 2 a window that is lit at night.
const WHITE = 0xf0eee8, STEEL = 0x3a4046, GLASS = 0x26323a;
const lit = (g: THREE.BufferGeometry, part: number) => { g.setAttribute('part', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(part), 1)); return g; };
function merged(parts: Parts): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], part: number[] = [];
  for (const p of parts) {
    const g = p.index ? p.toNonIndexed() : p;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    pos.push(...g.getAttribute('position').array); nor.push(...g.getAttribute('normal').array); col.push(...g.getAttribute('color').array);
    part.push(...(g.getAttribute('part')?.array ?? new Float32Array(g.getAttribute('position').count)));
  }
  const g = new THREE.BufferGeometry();
  for (const [name, a, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['part', part, 1]] as [string, number[], number][]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  return g;
}
/** The outline of a hull. full: how blunt it is, from a yacht at 0 to a barge at 1. */
const outline = (long: number, wide: number, full: number, stern = 0.8): P2[] => {
  const l = long / 2, w = wide / 2, right: P2[] = [[0, -l], [w * mix(0.3, 0.75, full), -l + long * mix(0.12, 0.05, full)], [w * mix(0.72, 0.98, full), -l + long * mix(0.28, 0.13, full)], [w, -l + long * mix(0.5, 0.25, full)], [w, l * 0.6], [w * stern, l]];
  return [...right, ...right.slice(1).reverse().map(([x, z]): P2 => [-x, z])];
};
const grow = (p: P2[], x: number, z = x): P2[] => p.map(([a, b]) => [a * x, b * z]);
function ship(kind: Hull): THREE.BufferGeometry {
  const p: Parts = [];
  if (kind === 'container' || kind === 'bulk') {
    const c = kind === 'container', L = c ? 285 : 215, W = c ? 40 : 32, H = c ? 15 : 10, o = outline(L, W, 0.62, 0.85), hull = c ? 0x1d3a5c : 0x5a2622;
    p.push(dye(prism(grow(o, 0.93, 0.975), -1, 1.6, 0x7d2c22, grow(o, 0.95, 0.98)), 0x7d2c22), dye(prism(grow(o, 0.95, 0.98), 1.6, H, hull, o), hull), dye(prism(outline(L * 0.12, W * 0.8, 0.5).map(([x, z]): P2 => [x, z - L * 0.435]), H, H + 3, hull), hull));
    const aft = c ? L * 0.24 : L * 0.4, tall = c ? 34 : 19;
    p.push(dye(box(W * 0.86, tall, 13, 0, H + tall / 2, aft), WHITE), dye(box(W * 1.02, 3, 9, 0, H + tall + 1, aft - 1), WHITE), lit(dye(box(W * 0.98, 1.4, 0.3, 0, H + tall + 1.4, aft - 5.6), GLASS), 2), dye(box(7, 9, 8, 0, H + tall * 0.75, aft + 11), c ? 0x21405f : 0x8a3b22), dye(rod(0.4, 0.25, 11, 0, H + tall + 2, aft), WHITE), lit(dye(box(0.9, 0.9, 0.9, 0, H + tall + 13, aft), 0xfff0c8), 1));
    for (let y = 3; y < tall - 2; y += 3.4) p.push(lit(dye(box(W * 0.74, 1.1, 0.2, 0, H + y, aft - 6.6), GLASS), 2));
    if (c) {
      const PAINTS = [0x7f3226, 0x2b4d6e, 0x8a8c88, 0x39604a, 0xa8622b, 0x5b2f35, 0x9a9486, 0x27404f];
      // Boxes stacked up in bays, on each side of the bridge, each stack as high as chance wants it.
      for (let z = -L * 0.385, b = 0; z < L * 0.45; z += 14.2, b++) {
        if (Math.abs(z - aft - 3) < 15) continue;
        const across = b === 0 ? 5 : b === 1 ? 7 : 8, most = b < 2 ? 4 : 6;
        for (let k = 0; k < across; k++) {
          const w = (W * 0.96) / 8, x = (k - (across - 1) / 2) * w, h = Math.max(1, most - Math.floor(hash(b, k, 3) * 3)), edge = k === 0 || k === across - 1;
          // Only at the sides does one see the single boxes.
          if (edge) for (let i = 0; i < h; i++) p.push(dye(box(w * 0.98, 2.5, 12.6, x, H + 1.4 + i * 2.6 + 1.3, z), PAINTS[Math.floor(hash(b, k, i + 9) * 8)]));
          else p.push(dye(box(w * 0.98, h * 2.6, 12.6, x, H + 1.4 + h * 1.3, z), PAINTS[Math.floor(hash(b, k, 21) * 8)]));
        }
      }
    } else for (let i = 0; i < 5; i++) {
      const z = -L * 0.34 + i * 32;
      p.push(dye(box(W * 0.6, 2.2, 22, 0, H + 1.1, z), 0x7a4a36));
      if (i < 4) p.push(dye(rod(1.3, 1.1, 14, 0, H, z + 16, 6), 0xc9b98f), dye(bar([0, H + 13, z + 16], [0, H + 7, z - 8], 0.7, 0.4, 4), 0xc9b98f));
    }
  } else if (kind === 'launch') {
    const o = outline(26, 7.4, 0.1);
    p.push(dye(prism(grow(o, 0.86, 0.95), -0.5, 2.2, 0x1f3f63, o), 0x1f3f63), dye(prism(grow(outline(17, 6.4, 0.4), 1), 2.2, 4.6, WHITE), WHITE), lit(dye(box(6.5, 1, 13, 0, 3.6, 0.6), GLASS), 2), dye(box(4.4, 2.1, 4.4, 0, 5.6, -2.6), WHITE), lit(dye(box(4.5, 0.8, 4.5, 0, 6, -2.6), GLASS), 2), dye(rod(0.08, 0.05, 4, 0, 6.6, -2), WHITE), lit(dye(box(0.3, 0.3, 0.3, 0, 10.6, -2), 0xfff0c8), 1));
  } else {
    const t = kind === 'tug', L = t ? 28 : 24, W = t ? 10 : 7, o = outline(L, W, t ? 0.7 : 0.35, 0.86), hull = t ? 0x20262b : 0x27506b;
    p.push(dye(prism(grow(o, 0.88, 0.95), -0.6, 2, hull, o), hull), dye(prism(o, 2, 2.35, t ? 0x14171a : WHITE), t ? 0x14171a : WHITE), dye(box(W * 0.56, 3, L * 0.3, 0, 3.8, -L * 0.1), t ? 0xc8a56a : WHITE), dye(box(W * 0.44, 2.4, L * 0.15, 0, 6.4, -L * 0.13), WHITE), lit(dye(box(W * 0.46, 0.9, L * 0.155, 0, 6.8, -L * 0.13), GLASS), 2));
    p.push(dye(rod(0.14, 0.09, t ? 8 : 10, 0, 7.4, -L * 0.1, 5), WHITE), lit(dye(box(0.35, 0.35, 0.35, 0, t ? 15.4 : 17.4, -L * 0.1), 0xfff0c8), 1));
    if (t) p.push(dye(rod(0.6, 0.55, 3.4, 1.6, 5.2, 1.6, 7), 0x2a2d30), dye(rod(0.6, 0.55, 3.4, -1.6, 5.2, 1.6, 7), 0x2a2d30));
    else p.push(dye(bar([-0.3, 3, 2], [-6, 12, 3], 0.09, 0.06, 4), 0xb9bcbb), dye(bar([0.3, 3, 2], [6, 12, 3], 0.09, 0.06, 4), 0xb9bcbb), dye(box(4, 1, 5, 0, 2.8, 7), 0x3f6f62));
  }
  return merged(p);
}
/** A yacht of ten metres. sails: 1 let out to the right, -1 to the left, 0 rolled up along the boom, as in port. far: seen from so far that only the mast and a shape remain. */
function yacht(sails: number, far = false): THREE.BufferGeometry {
  const o = outline(10, 3.1, 0.05, 0.72), p: Parts = [dye(prism(grow(o, 0.6, 0.86), -0.1, 1.05, WHITE, o), WHITE)];
  const mast = far ? dye(box(0.16, 13, 0.16, 0, 7.4, -0.9), 0xcfd2d2) : dye(rod(0.085, 0.06, 13, 0, 1, -0.9, 5), 0xcfd2d2);
  p.push(mast);
  if (!far) p.push(dye(prism(outline(4.6, 1.9, 0.3).map(([x, z]): P2 => [x, z - 0.6]), 1.05, 1.6, 0xe4e2da), 0xe4e2da), lit(dye(box(1.94, 0.2, 2.6, 0, 1.36, -0.3), GLASS), 2), dye(bar([0, 2.3, -0.85], [0, 2.25, 3.7], 0.07, 0.07, 4), 0xcfd2d2), dye(box(1.7, 0.03, 0.05, 0, 8, -0.9), 0xcfd2d2), dye(bar([0, 13.9, -0.9], [0, 1.2, -4.8], 0.018, 0.018, 3), 0x9aa0a2), dye(bar([0, 13.9, -0.9], [0, 1.2, 4.8], 0.018, 0.018, 3), 0x9aa0a2));
  if (!sails) { if (!far) p.push(dye(bar([0, 2.52, -0.7], [0, 2.4, 3.5], 0.2, 0.13, 6), 0x24456b)); return merged(p); }
  // Two bellied sails.
  const sail = (tack: P3, head: P3, clew: P3, belly: number) => {
    const pos: number[] = [], n = 5, at = (u: number, v: number) => tack.map((a, i) => { const low = mix(a, clew[i], u); return mix(low, head[i], v) + (i === 0 ? belly * Math.sin(Math.PI * u) * (1 - v) * (0.6 + v) : 0); });
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = at(i / n, j / n), b = at((i + 1) / n, j / n), c = at((i + 1) / n, (j + 1) / n), d = at(i / n, (j + 1) / n); pos.push(...a, ...b, ...c, ...a, ...c, ...d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return dye(g, 0xf4f1e8);
  };
  p.push(sail([0, 2.4, -0.8], [0, 13.6, -0.85], [1.7 * sails, 2.4, 3.2], 0.7 * sails), sail([0, 1.4, -4.7], [0, 12.4, -1.1], [1.1 * sails, 1.9, 0.1], 0.55 * sails));
  return merged(p);
}
type P3 = [number, number, number];
function cruiser(): THREE.BufferGeometry {
  const o = outline(11, 3.8, 0.15, 0.92);
  return merged([dye(prism(grow(o, 0.8, 0.92), -0.2, 1.5, WHITE, o), WHITE), dye(prism(outline(6, 3, 0.4), 1.5, 2.9, 0xe9e7e0, grow(outline(6, 3, 0.4), 0.9, 0.86)), 0xe9e7e0), lit(dye(box(2.96, 0.55, 4.2, 0, 2.3, 0.3), GLASS), 2), dye(box(2.2, 0.12, 2.6, 0, 3.9, 0.7), WHITE), dye(box(0.08, 1, 0.08, 1, 3.4, 1.7), 0xcfd2d2), dye(box(0.08, 1, 0.08, -1, 3.4, 1.7), 0xcfd2d2)]);
}
/** A crane that lifts boxes off ships, its boom out over the water at -z. up: the boom folded up, as it is when no ship is there. */
function gantry(up: boolean): THREE.BufferGeometry {
  const c = 0xc9572c, p: Parts = [], add = (g: THREE.BufferGeometry, k = c) => p.push(dye(g, k));
  for (const x of [-9, 9]) {
    for (const z of [-3, 27]) { add(box(1.5, 48, 1.7, x, 24, z)); add(box(3, 1.6, 7, x, 0.8, z), STEEL); }
    add(box(1.3, 1.8, 30, x, 15, 12)); add(box(1.3, 1.8, 30, x, 47, 12)); add(bar([x, 15.5, 27], [x, 46, -3], 0.55, 0.55, 4));
    add(bar([x * 0.4, 48, -3], [x * 0.25, 73, 3], 0.6, 0.45, 4)); add(bar([x * 0.4, 48, 27], [x * 0.25, 73, 3], 0.4, 0.4, 4));
  }
  for (const z of [-3, 27]) { add(box(18, 1.6, 1.4, 0, 47, z)); add(box(18, 1.8, 1.4, 0, 15, z)); }
  for (const x of [-3, 3]) {
    add(box(0.8, 2.4, 50, x, 49.5, 20));
    if (up) add(bar([x, 49.5, -5], [x, 106, -21], 0.9, 0.7, 4)); else add(box(0.8, 2.4, 58, x, 49.5, -34));
    add(up ? bar([x * 0.7, 73, 3], [x, 92, -17], 0.22, 0.22, 3) : bar([x * 0.7, 73, 3], [x, 50.6, -56], 0.22, 0.22, 3)); add(bar([x * 0.7, 73, 3], [x, 50.6, up ? 42 : -26], 0.22, 0.22, 3));
  }
  add(box(8, 5.5, 13, 0, 53, 32), 0xe6e2d6); if (!up) { add(box(3, 2.6, 3.4, 2, 45.6, -20), 0xe6e2d6); add(box(2.6, 0.5, 12, 0, 30, -26), STEEL); }
  for (const z of up ? [10, 30] : [-55, -20, 10]) p.push(lit(dye(box(1.4, 0.6, 1.4, 3.4, 47.8, z), 0xffe2b0), 1));
  p.push(lit(dye(box(0.7, 0.7, 0.7, 0, up ? 107 : 74, up ? -21 : 3), 0xff3a20), 1));
  return merged(p);
}
/** A high-winged seaplane on two floats. */
function seaplane(): THREE.BufferGeometry {
  const p: Parts = [], y = 2.4, body = (z0: number, w0: number, h0: number, z1: number, w1: number, h1: number, c: number, lift0 = 0, lift1 = 0) => {
    const ring = (w: number, h: number): P2[] => [[-w, -h * 0.5], [-w * 0.6, -h], [w * 0.6, -h], [w, -h * 0.5], [w, h * 0.55], [w * 0.55, h], [-w * 0.55, h], [-w, h * 0.55]];
    p.push(dye(prism(ring(w0, h0), z0, z1, c, ring(w1, h1)).rotateX(Math.PI / 2).translate(0, y + (lift0 + lift1) / 2, 0), c));
  };
  body(-6.1, 0.35, 0.4, -5.6, 0.62, 0.62, 0xd9a62e); body(-5.6, 0.62, 0.62, -3.4, 0.78, 0.85, 0xf2efe6); body(-3.4, 0.78, 0.85, 1.6, 0.8, 0.95, 0xf2efe6); body(1.6, 0.8, 0.95, 6.4, 0.16, 0.42, 0xd9a62e, 0, 0.2);
  p.push(lit(dye(box(1.63, 0.5, 5.6, 0, y + 0.42, -0.6), GLASS), 2), dye(box(1.3, 0.55, 0.2, 0, y + 0.95, -3.45).rotateX(-0.2), GLASS));
  p.push(dye(box(17.6, 0.22, 1.9, 0, y + 1.2, -1.6), 0xf2efe6), dye(box(3, 0.24, 1.94, 7.4, y + 1.2, -1.6), 0xd9a62e), dye(box(3, 0.24, 1.94, -7.4, y + 1.2, -1.6), 0xd9a62e), dye(box(6.2, 0.14, 1.2, 0, y + 0.7, 5.9), 0xf2efe6), dye(prism([[4.6, 0], [6.6, 0], [6.7, 2.6], [5.9, 2.6]], -0.09, 0.09, 0xd9a62e).applyMatrix4(new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, y + 0.3, 1, 0, 0, 0, 0, 0, 0, 1)), 0xd9a62e));
  for (const s of [-1, 1]) {
    p.push(dye(prism(outline(9, 0.95, 0.2, 0.35), -0.32, 0.42, 0xe9e6dc).translate(s * 1.5, 0, -1), 0xe9e6dc));
    for (const z of [-3, 0.6]) p.push(dye(bar([s * 1.5, 0.4, z], [s * 0.6, y - 0.6, z + 0.3], 0.06, 0.06, 4), 0xb9bcbb));
    p.push(dye(bar([s * 0.8, y - 0.4, -1.6], [s * 4.4, y + 1.12, -1.6], 0.07, 0.05, 4), 0xf2efe6));
  }
  p.push(lit(dye(box(0.16, 0.16, 0.16, 8.95, y + 1.2, -1.8), 0x30ff70), 1), lit(dye(box(0.16, 0.16, 0.16, -8.95, y + 1.2, -1.8), 0xff3020), 1));
  return merged(p);
}
function buoy(): THREE.BufferGeometry { return merged([dye(rod(1.1, 1.1, 0.9, 0, -0.3, 0, 9), 0xffffff), dye(rod(0.5, 0.16, 2.6, 0, 0.6, 0, 6), 0xffffff), lit(dye(box(0.3, 0.35, 0.3, 0, 3.3, 0), 0xffffff), 1)]); }
/** A bird with its wings spread, one metre across. part here says how far out along the wing a point is, for the beat. */
function bird(back: number, tip: number, head: number, tail: number): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], part: number[] = [], c = new THREE.Color();
  const tri = (k: number, ...v: P3[]) => { c.setHex(k); for (const q of v) { pos.push(...q); col.push(c.r, c.g, c.b); part.push(Math.abs(q[0])); } };
  for (const s of [-1, 1]) {
    const a: P3 = [s * 0.03, 0.02, -0.09], b: P3 = [s * 0.03, 0.015, 0.07], m: P3 = [s * 0.24, 0.05, -0.13], n: P3 = [s * 0.23, 0.045, 0.02], e: P3 = [s * 0.5, 0.02, -0.02], f: P3 = [s * 0.41, 0.035, -0.08], h: P3 = [s * 0.38, 0.03, 0.01];
    tri(back, a, m, b); tri(back, m, n, b); tri(back, m, f, n); tri(back, f, h, n); tri(tip, f, e, h);
    tri(head, [0, 0.035, -0.22], [s * 0.035, 0, -0.13], [0, 0.045, -0.1]); tri(head, [0, 0.045, -0.1], [s * 0.035, 0, -0.13], [s * 0.04, 0.0, 0.06]); tri(head, [0, 0.045, -0.1], [s * 0.04, 0, 0.06], [0, 0.03, 0.1]);
    tri(head, [0, 0.035, -0.22], [0, -0.03, -0.1], [s * 0.035, 0, -0.13]); tri(head, [0, -0.03, -0.1], [0, -0.025, 0.08], [s * 0.04, 0, 0.0]);
    tri(tail, [0, 0.02, 0.08], [s * 0.055, 0.01, 0.21], [0, 0.01, 0.2]);
  }
  tri(0xd9a03a, [0, 0.02, -0.26], [0.012, 0.005, -0.205], [-0.012, 0.005, -0.205]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); g.computeVertexNormals();
  return g;
}

const PAINT = { vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.7 };
/** goes: for what moves by itself. */
const painted = (goes = false) => patch(goes ? moving(new THREE.MeshStandardMaterial(PAINT)) : new THREE.MeshStandardMaterial(PAINT), 'harbour' + goes, [`attribute float part; varying float vPart; ${goes ? DRIFT : ''}`, `vPart = part; ${goes ? DRIFTED : ''}`], ['varying float vPart;', /* glsl */ `
  float sRough = .55, sMetal = 0.; vec3 sGlow = vec3(0.), c = vColor.rgb; if (vPart > 1.5) { sRough = .12; sGlow = vec3(1., .72, .4) * .55 * uNight; } else if (vPart > .5) sGlow = c * 5. * uNight; diffuseColor.rgb = c;`, ''], undefined, goes ? back : {});
const feathers = () => patch(moving(new THREE.MeshStandardMaterial({ ...PAINT, envMapIntensity: 0.6 })), 'bird', [`attribute float part; attribute vec3 go; uniform float uTime; ${DRIFT}`, `float beat = sin(uTime * go.y + go.x - part * 2.4) * go.z + .16; transformed.y += part * beat - part * part * beat * .5; ${DRIFTED}`], ['', 'float sRough = .8, sMetal = 0.; vec3 sGlow = vec3(0.); diffuseColor.rgb = vColor.rgb;', ''], undefined, back);

interface Boat { x: number; z: number; yaw: number; far: boolean; tint: number }
interface Round { kind: Hull; v: number; p: number[]; long: number; s: number }
/** Where the wind comes from, as a direction to go. */
const WIND = (225 * Math.PI) / 180;

export class Shipping {
  readonly group = new THREE.Group();
  private hulls = new Map<Hull, Many>(); private many: Record<'open' | 'folded' | 'port' | 'starboard' | 'moored' | 'mast' | 'motor' | 'plane' | 'buoy' | 'dock' | 'gull' | 'eagle', Many>;
  private wake = wakes(40); private skin = painted(); private hull = painted(true); private down = feathers(); /** Where everything that moves was in the last picture. */ private was = new Map<string, [number, number, number, number]>();
  private fixed: { kind: Hull | 'open' | 'folded'; x: number; z: number; yaw: number }[] = []; private boats: Boat[] = []; private docks: [number, number, number, number][] = [];
  private waiting: (() => boolean)[] = []; private rounds: Round[] = []; private sails: { x: number; z: number; reach: number; seed: number }[] = []; private time = 0; private seen = 1; private shore = 0; private near = 0;
  private levels = new Map<string, number>();

  constructor(private w: World, plan: Harbour) {
    const o = w.origin, at = (a: number, b: number) => toLocal(o, a, b), many = (g: THREE.BufferGeometry, n: number, tint = false, goes = false) => { const m = new Many(g, goes ? this.hull : this.skin, n, false, tint, undefined, goes); this.group.add(m.mesh); return m; };
    for (const k of ['container', 'bulk', 'tug', 'trawler', 'launch'] as Hull[]) this.hulls.set(k, many(ship(k), 14, false, true));
    const wing = (g: THREE.BufferGeometry, n: number) => { const m = new Many(g, this.down, n, false, false, 'go', true); this.group.add(m.mesh); return m; };
    this.many = { open: many(gantry(false), 30), folded: many(gantry(true), 30), port: many(yacht(-1), 40, false, true), starboard: many(yacht(1), 40, false, true), moored: many(yacht(0), 160), mast: many(yacht(0, true), 700), motor: many(cruiser(), 260, true), plane: many(seaplane(), 6, false, true), buoy: many(buoy(), 24, true), dock: many(merged([dye(box(1, 0.5, 1, 0, 0.25, 0), 0x8d8779)]), 80), gull: wing(bird(0x9aa1a6, 0x1d1f21, 0xf4f3ee, 0xf4f3ee), 40), eagle: wing(bird(0x2b1d13, 0x1a120d, 0xf4f1e6, 0xf4f1e6), 1) };
    this.group.add(this.wake.mesh);

    // Nothing is put down before the ground there is known, because only that says where the water really begins.
    const quay = (lat: number, lon: number, bearing: number, off: number, put: (x: number, z: number, yaw: number) => void) => this.waiting.push(() => {
      const [x, z] = at(lat, lon), a = (bearing * Math.PI) / 180, dx = Math.sin(a), dz = -Math.cos(a);
      if (!this.known(x, z)) return false;
      let edge = NaN;
      for (let s = -260; s < 300; s += 3) if (w.wet(x + dx * s, z + dz * s) && w.wet(x + dx * (s + 25), z + dz * (s + 25)) && !w.wet(x + dx * (s - 6), z + dz * (s - 6)) && !(Math.abs(s) > Math.abs(edge))) edge = s;
      if (edge === edge) put(x + dx * (edge + off), z + dz * (edge + off), a);
      return true;
    });
    const busy = plan.docked.map(([a, b]) => at(a, b));
    for (const [lat, lon, b] of plan.cranes) quay(lat, lon, b, -7, (x, z, yaw) => this.fixed.push({ kind: busy.some(([u, v]) => Math.hypot(u - x, v - z) < 170) ? 'open' : 'folded', x, z, yaw }));
    for (const [lat, lon, b, kind] of plan.docked) quay(lat, lon, b, kind === 'container' ? 23 : 18, (x, z, yaw) => this.fixed.push({ kind, x, z, yaw: yaw + Math.PI / 2 }));
    plan.anchored.forEach(([lat, lon, kind], i) => { const [x, z] = at(lat, lon); this.fixed.push({ kind, x, z, yaw: WIND + (hash(i, 5) - 0.5) * 0.4 }); });
    for (const [lat, lon, bearing, long, count, gap, size] of plan.marinas) this.waiting.push(() => {
      const [x0, z0] = at(lat, lon), a = (bearing * Math.PI) / 180, dx = Math.sin(a), dz = -Math.cos(a);
      // Only once the houses there are known as well: some stand on piers.
      if (![[x0, z0], [x0 + dx * long - dz * gap * count, z0 + dz * long + dx * gap * count]].every(([x, z]) => w.tile(x, z)?.data.lod === 0)) return false;
      for (let k = 0; k < count; k++) {
        const x = x0 - dz * gap * k, z = z0 + dx * gap * k;
        let from = NaN, to = 0;
        for (let s = 4; s < long; s += 4.4) {
          if (!w.wet(x + dx * s, z + dz * s) || w.reach(x + dx * (s - 4), z + dz * (s - 4), x + dx * s, z + dz * s, 1.5) < 1) { if (from === from) break; continue; }
          if (from !== from) from = s;
          to = s;
          for (const side of [-1, 1]) {
            const r = hash(k, Math.round(s), side + 2), L = size * (0.8 + 0.45 * r), bx = x + dx * s - dz * side * (L / 2 + 2), bz = z + dz * s + dx * side * (L / 2 + 2);
            if (r > 0.86 || w.reach(x + dx * s, z + dz * s, bx - dz * side * L * 0.6, bz + dx * side * L * 0.6, 1.5) < 1 || ![0, 1].every((q) => w.wet(bx - dz * side * L * q * 0.6, bz + dx * side * L * q * 0.6))) continue;
            this.boats.push({ x: bx, z: bz, yaw: a + (side * Math.PI) / 2 + (hash(k, s, 7) > 0.3 ? 0 : Math.PI), far: false, tint: hash(k, s, side + 11) < 0.62 ? L / 10 : -L / 11 });
          }
        }
        if (from === from) this.docks.push([x + (dx * (from + to)) / 2, z + (dz * (from + to)) / 2, to - from + 5, a]);
      }
      return true;
    });
    for (const [lat, lon, reach, count] of plan.sailing) for (let i = 0; i < count; i++) { const [x, z] = at(lat, lon), a = i * 2.4, r = reach * Math.sqrt((i + 0.5) / count); this.sails.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, reach: 120 + 260 * hash(i, 3), seed: hash(i, Math.round(x), 1) }); }
    for (const r of plan.rounds) {
      // The way as many short pieces, softly bent, there and back again.
      const q = r.way.map(([a, b]) => at(a, b)), path = new THREE.CatmullRomCurve3(q.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal'), n = q.length * 24, p = path.getSpacedPoints(n).flatMap((v) => [v.x, v.z]);
      this.rounds.push({ kind: r.kind, v: r.v, p, long: path.getLength(), s: 0 });
    }
    this.flight = plan.flight.map(([t, a, b, h]) => [t, ...at(a, b), h]);
    this.parked = plan.planes.map(([a, b, c]) => [...at(a, b), (c * Math.PI) / 180]);
    this.marks = plan.buoys.map(([a, b, c]) => [...at(a, b), c]);
  }
  private flight: number[][]; private parked: number[][]; private marks: number[][];
  private known(x: number, z: number) { return !!this.w.tile(x, z); }
  /** How high the water stands. Asked once for each patch, because it does not move. */
  private level(x: number, z: number): number {
    const k = `${Math.round(x / 300)}/${Math.round(z / 300)}`, had = this.levels.get(k);
    if (had !== undefined) return had;
    if (!this.known(x, z) || !this.w.wet(x, z)) return this.lake(x, z);
    const y = this.w.bed(x, z); this.levels.set(k, y); return y;
  }
  /** Whatever is known about the water closest by, as long as nothing better is. */
  private lake(x: number, z: number) { let y = 0, d = 1500; for (const [k, v] of this.levels) { const [i, j] = k.split('/').map(Number), e = Math.hypot(i * 300 - x, j * 300 - z); if (e < d) { d = e; y = v; } } return y; }

  /** Says how far a copy has come since the last picture. who: the same name for the same thing in every picture; without one it lies still. */
  private went(m: Many, i: number, yaw = 0, who = '') {
    const a = m.mesh.instanceMatrix.array, o = i * 16 + 12, had = this.was.get(who), x = a[o], y = a[o + 1], z = a[o + 2];
    if (had && Math.hypot(x - had[0], z - had[2]) < 20) m.drift!.setXYZW(i, x - had[0], y - had[1], z - had[2], Math.atan2(Math.sin(yaw - had[3]), Math.cos(yaw - had[3]))); else m.drift!.setXYZW(i, 0, 0, 0, 0);
    if (who) this.was.set(who, [x, y, z, yaw]);
  }

  update(dt: number, me: { x: number; y: number; z: number; yaw: number }) {
    this.time += dt;
    const t = this.time, m = this.many, c = new THREE.Color();
    if (this.waiting.length && (this.seen += dt) > 0.15) {
      // One in each go, so that no frame takes long.
      this.seen = 0;
      const done = this.waiting.findIndex((f) => f());
      if (done >= 0) { this.waiting.splice(done, 1); this.near = 0; }
    }
    const swell = (x: number, z: number, k: number) => Math.sin(t * 0.9 + x * 0.05 + z * 0.031) * k;
    // What lies still is sorted anew only now and then, by how far away it is.
    if ((this.near -= dt) < 0) {
      this.near = 1.2;
      for (const k of ['open', 'folded', 'moored', 'mast', 'motor', 'dock', 'buoy'] as const) m[k].n = 0;
      for (const f of this.fixed) if (f.kind === 'open' || f.kind === 'folded') m[f.kind].add(f.x, this.w.land(f.x - Math.sin(f.yaw) * 12, f.z + Math.cos(f.yaw) * 12), f.z, f.yaw);
      for (const b of this.boats) {
        const d = Math.hypot(b.x - me.x, b.z - me.z), y = this.level(b.x, b.z), size = Math.abs(b.tint);
        if (d > 3800) continue;
        if (b.tint < 0) { if (!m.motor.full && d < 2200) m.motor.tint(m.motor.add(b.x, y, b.z, b.yaw, 0, size), c.setHex([0xffffff, 0xffffff, 0xd8dde2, 0x9fb2c4][Math.floor(size * 997) % 4])); } else { const k = d < 320 && !m.moored.full ? m.moored : m.mast; if (!k.full) k.add(b.x, y, b.z, b.yaw, 0, size); }
      }
      const s = new THREE.Matrix4(), turn = new THREE.Matrix4();
      for (const [x, z, long, a] of this.docks) if (!m.dock.full) { s.makeScale(2.6, 1, long).premultiply(turn.makeRotationY(-a)).setPosition(x, this.level(x, z), z).toArray(m.dock.mesh.instanceMatrix.array, m.dock.n++ * 16); }
      for (const [x, z, k] of this.marks) m.buoy.tint(m.buoy.add(x, this.level(x, z), z, x), c.setHex(k));
      for (const k of ['open', 'folded', 'moored', 'mast', 'motor', 'dock', 'buoy'] as const) m[k].done();
      let wet = 9e9; for (let r = 25; r < 420 && wet > r; r *= 1.5) for (let k = 0; k < 10; k++) if (this.w.wet(me.x + Math.cos(k * 0.628) * r, me.z + Math.sin(k * 0.628) * r)) { wet = r; break; }
      this.shore = wet;
    }
    for (const h of this.hulls.values()) h.n = 0;
    this.wake.clear();
    for (const f of this.fixed) if (f.kind !== 'open' && f.kind !== 'folded') { const h = this.hulls.get(f.kind)!; if (!h.full) this.went(h, h.add(f.x, this.level(f.x, f.z), f.z, f.yaw)); }
    for (const [who, r] of this.rounds.entries()) {
      r.s = (r.s + r.v * dt) % r.long;
      const n = r.p.length / 2 - 1, u = (r.s / r.long) * n, i = Math.floor(u), a = u - i, x = mix(r.p[i * 2], r.p[i * 2 + 2], a), z = mix(r.p[i * 2 + 1], r.p[i * 2 + 3], a), j = (i + 1) % n;
      const yaw = Math.atan2(mix(r.p[i * 2 + 2] - r.p[i * 2], r.p[j * 2 + 2] - r.p[j * 2], a), -mix(r.p[i * 2 + 3] - r.p[i * 2 + 1], r.p[j * 2 + 3] - r.p[j * 2 + 1], a)), y = this.level(x, z);
      const h = this.hulls.get(r.kind)!;
      if (!h.full) this.went(h, h.add(x, y + swell(x, z, 0.08), z, yaw, 0.012 + swell(x, z, 0.008)), yaw, `round ${who}`);
      this.wake.add(x, y, z, yaw, r.kind === 'launch' ? 24 : 26, r.kind === 'launch' ? 7 : 9, r.v);
    }
    for (const h of this.hulls.values()) h.done();
    m.port.n = m.starboard.n = 0;
    for (const [who, s] of this.sails.entries()) {
      if (Math.hypot(s.x - me.x, s.z - me.z) > 6500) continue;
      // To and fro across the wind, with a wide turn at each end.
      const a = t * (3.1 / s.reach) * (s.seed > 0.5 ? 1 : -1) + s.seed * 6.28, along = Math.sin(a) * s.reach, off = Math.sin(a * 2) * s.reach * 0.16, vx = Math.cos(a) * s.reach, vz = Math.cos(a * 2) * 2 * s.reach * 0.16, way = WIND + Math.PI / 2, wx = Math.sin(way), wz = -Math.cos(way);
      const x = s.x + wx * along - wz * off, z = s.z + wz * along + wx * off, dir = s.seed > 0.5 ? 1 : -1, yaw = Math.atan2((wx * vx - wz * vz) * dir, -(wz * vx + wx * vz) * dir);
      if (this.known(x, z) && !this.w.wet(x, z)) continue;
      // The sails stand on the side away from the wind, and the boat leans that way.
      const lee = Math.sin(yaw - WIND) > 0 ? 1 : -1, k = lee > 0 ? m.starboard : m.port;
      if (!k.full) this.went(k, k.add(x, this.level(x, z) + swell(x, z, 0.12), z, yaw, swell(z, x, 0.02), 0.9 + 0.5 * s.seed, -lee * 0.2), yaw, `sail ${who}`);
    }
    m.port.done(); m.starboard.done();
    this.fly(t, m.plane);
    this.birds(t, dt, me);
    this.wake.done();
  }

  private fly(t: number, m: Many) {
    m.n = 0;
    for (const [x, z, yaw] of this.parked) this.went(m, m.add(x, this.level(x, z), z, yaw, 0.03));
    const f = this.flight, all = f[f.length - 1]?.[0];
    if (all) {
      const at = (s: number) => {
        s = clamp(s, 0, all - 0.01);
        let i = 0; while (i < f.length - 2 && f[i + 1][0] <= s) i++;
        const a = f[Math.max(0, i - 1)], b = f[i], c = f[i + 1], d = f[Math.min(f.length - 1, i + 2)], T = c[0] - b[0], u = (s - b[0]) / T;
        // Through every point at a speed that fits the ones before and after it.
        return [1, 2, 3].map((k) => { const p = ((c[k] - a[k]) / (c[0] - a[0])) * T, q = d === c ? 0 : ((d[k] - b[k]) / (d[0] - b[0])) * T, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * p + (3 * u2 - 2 * u3) * c[k] + (u3 - u2) * q; });
      };
      const s = t % all, [x, z, h] = at(s), [x1, z1, h1] = at(s + 0.4), [x2, z2] = at(s + 1.6), go = Math.hypot(x1 - x, z1 - z) / 0.4, y = this.level(x, z);
      if (go > 0.3) this.last = Math.atan2(x1 - x, -(z1 - z));
      const next = Math.hypot(x2 - x1, z2 - z1) > 0.4 ? Math.atan2(x2 - x1, -(z2 - z1)) : this.last, bank = Math.atan2(Math.sin(next - this.last), Math.cos(next - this.last)) * smooth(4, 25, h) * go * 0.05, up = Math.max(0, h);
      this.went(m, m.add(x, y + up, z, this.last, Math.atan2(h1 - h, Math.max(4, go * 0.4)) + 0.04 + 0.07 * smooth(6, 22, go) * (1 - smooth(0, 60, h)), 1, clamp(bank, -0.6, 0.6)), this.last, 'plane');
      if (up < 0.6 && go > 1.5) this.wake.add(x, y, z, this.last, 9, 4, go);
    }
    m.done();
  }
  private last = 0;

  private birds(t: number, dt: number, me: { x: number; y: number; z: number; yaw: number }) {
    const g = this.many.gull, e = this.many.eagle, much = clamp(1.25 - this.shore / 340, 0, 1);
    this.home.x += (me.x - this.home.x) * Math.min(1, dt * (Math.hypot(me.x - this.home.x, me.z - this.home.z) > 400 ? 99 : 0.12)); this.home.z += (me.z - this.home.z) * Math.min(1, dt * (Math.hypot(me.x - this.home.x, me.z - this.home.z) > 400 ? 99 : 0.12));
    g.n = 0;
    const many = Math.round(26 * much * (1 - 0.8 * light.night.value));
    for (let i = 0; i < many; i++) {
      const s = hash(i, 71), q = hash(i, 72), r = 9 + 26 * q, w = (7.5 / r) * (s > 0.5 ? 1 : -1), a = t * w + i * 2.1, cx = this.home.x + Math.cos(i * 2.4) * (18 + 95 * s) + Math.sin(t * 0.05 + i) * 20, cz = this.home.z + Math.sin(i * 2.4) * (18 + 95 * s) + Math.cos(t * 0.043 + i * 2) * 20;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * 0.8, y = Math.max(this.w.land(x, z), me.y - 6) + 7 + 24 * hash(i, 73) + Math.sin(t * 0.4 + i) * 2.5, yaw = Math.atan2(-Math.sin(a) * w, -Math.cos(a) * w * 0.8);
      // A few beats, then a long glide.
      const beat = smooth(0.35, 0.6, Math.sin(t * 0.55 + i * 1.7)) * 0.75;
      const at = g.add(x, y, z, yaw, 0, 1.35, w > 0 ? -0.35 : 0.35);
      g.own!.setXYZ(at, i * 1.3, 17, beat); this.went(g, at, yaw, `gull ${i}`);
    }
    g.done();
    // Once in a while an eagle comes over, high up, and hardly moves a wing.
    e.n = 0;
    const s = (t % 210) - 25;
    if (s > 0 && s < 70 && this.shore < 420 && light.night.value < 0.5) {
      if (s < dt * 1.5 || !this.pass) this.pass = [me.x + Math.sin(me.yaw) * 60, me.z - Math.cos(me.yaw) * 60, me.yaw + 1.9, me.y + 34];
      const [px, pz, way, h] = this.pass, k = (s - 26) * 11, bend = Math.sin(s * 0.12) * 45, x = px + Math.sin(way) * k + Math.cos(way) * bend, z = pz - Math.cos(way) * k + Math.sin(way) * bend, yaw = way + Math.atan2(Math.cos(s * 0.12) * 5.4, 11);
      this.went(e, e.add(x, h + Math.sin(s * 0.3) * 3, z, yaw, 0, 2.1, Math.sin(s * 0.12) * 0.3), yaw, 'eagle');
      e.own!.setXYZ(0, 0, 9, 0.5 * smooth(0.86, 0.97, Math.sin(s * 0.45)));
    } else this.pass = null;
    e.done();
  }
  private home = { x: 0, z: 0 }; private pass: number[] | null = null;

  close() { this.group.removeFromParent(); this.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); } }); this.skin.dispose(); this.hull.dispose(); this.down.dispose(); (this.wake.mesh.material as THREE.Material).dispose(); }
}
