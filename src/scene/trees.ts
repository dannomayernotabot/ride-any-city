import * as THREE from 'three';
import { hash } from '../shared/geo';
import { bar, dye, join, rod } from './models';

/** Kinds of tree: 0 broadleaf, 1 conifer, 2 palm. */
const LEAF = 0, FIR = 1, PALM = 2;

/** The picture on every leaf card: a clump of leaves, a fir branch or a palm frond. Branches grow from left to right. */
export function leafPicture(kind: number): THREE.CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = 512;
  const grey = (i: number) => { const l = 112 + hash(i, 3, kind) * 120; return `rgb(${l},${l},${l})`; };
  if (kind === LEAF) {
    g.scale(2, 2);
    for (let i = 0; i < 560; i++) {
      const a = hash(i, 1) * 6.283, r = hash(i, 2) ** 0.62 * 112;
      g.fillStyle = grey(i);
      g.beginPath();
      g.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 5.4 + hash(i, 5) * 2.8, 3 + hash(i, 6) * 1.6, hash(i, 4) * 6.283, 0, 7);
      g.fill();
    }
  } else {
    const fir = kind === FIR, n = fir ? 64 : 46;
    g.lineCap = 'round';
    g.strokeStyle = '#6b6b6b'; g.lineWidth = fir ? 12 : 9;
    g.beginPath(); g.moveTo(0, 256); g.lineTo(490, 256); g.stroke();
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const t = i / n, x = t * 480, wide = fir ? (1 - t) * 205 + 30 : Math.sin(Math.min(1, t * 1.5 + 0.2) * 2.6) * 235, l = wide * (0.8 + hash(i, s + 5, kind) * 0.3), lean = fir ? 0.72 : 0.62;
      g.strokeStyle = grey(i * 2 + s); g.lineWidth = fir ? 15 : 10;
      g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x + l * lean * 0.4, 256 + s * l * 0.6, x + l * lean, 256 + s * l); g.stroke();
      // Needles along each side branch close the gaps.
      if (fir) for (let k = 2; k < 7; k++) { const q = k / 7, px = x + l * lean * q, py = 256 + s * l * q; g.lineWidth = 6; g.beginPath(); g.moveTo(px, py); g.lineTo(px + 24, py - s * 5); g.moveTo(px, py); g.lineTo(px + 8, py + s * 22); g.stroke(); }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Leaves as cards. At size 1 a broadleaf tree is about seven metres high, palms nine and conifers twelve. */
export function crown(kind: number, near: boolean): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], shade: number[] = [];
  const rnd = (i: number, k: number) => hash(i * 7 + k, kind + 3, near ? 1 : 2);
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  /** A flat card around c, reaching a to the side and b upward. */
  const card = (c: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, out: THREE.Vector3, light: number, light2 = light) => {
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      const p = c.clone().addScaledVector(a, i).addScaledVector(b, j);
      pos.push(p.x, p.y, p.z); nor.push(out.x, out.y, out.z); uv.push((i + 1) / 2, (j + 1) / 2); shade.push(i < 0 ? light : light2);
    }
  };
  if (kind === LEAF) {
    const n = near ? 92 : 13, size = near ? 0.95 : 1.75;
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996, lat = 1 - (2 * (i + 0.5)) / n, k = Math.sqrt(1 - lat * lat), d = 0.7 + rnd(i, 1) * 0.38, bump = 1 + 0.24 * Math.sin(a * 2 + lat * 3);
      const c = V(Math.cos(a) * k * 2.15 * d * bump, 4.9 + lat * 1.95 * d, Math.sin(a) * k * 2.15 * d * bump);
      const turn = new THREE.Euler((rnd(i, 3) - 0.5) * 2.2, rnd(i, 2) * 6.28, 0, 'YXZ');
      card(c, V(size, 0, 0).applyEuler(turn), V(0, size, 0).applyEuler(turn), V(c.x, (c.y - 4.4) * 1.1, c.z).normalize(), 0.6 + (0.4 * (c.y - 3)) / 4);
    }
  } else if (kind === FIR) {
    const n = near ? 120 : 42;
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) ** 0.86, a = i * 2.39996 + rnd(i, 1) * 0.5, y = 1.3 + t * 10.4, L = ((1 - t) * 2.7 + 0.35) * (0.82 + rnd(i, 2) * 0.32), droop = -0.32 + t * 0.55;
      const out = V(Math.cos(a), 0, Math.sin(a)), along = V(out.x, droop, out.z).normalize(), roll = (rnd(i, 3) - 0.5) * 0.9;
      const wide = V(-out.z, roll, out.x).normalize().multiplyScalar(L * (near ? 0.42 : 0.72));
      card(V(0, y, 0).addScaledVector(along, L / 2), along.clone().multiplyScalar(L / 2), wide, V(out.x, 0.6, out.z).normalize(), 0.3 + t * 0.35, 0.72 + t * 0.3);
    }
  } else {
    const n = near ? 20 : 11;
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996, up = 0.75 - ((i + 0.5) / n) * 1.35, out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x).multiplyScalar(near ? 0.62 : 0.8);
      // Each frond is three cards that bend down more and more.
      let p = V(0, 8.45, 0), dir = up;
      for (let k = 0; k < 2; k++) {
        const along = V(out.x, dir, out.z).normalize().multiplyScalar(1.05), c = p.clone().add(along);
        const s = side.clone().multiplyScalar(k ? 0.8 : 1);
        for (const [u0, u1, i0, i1] of [[k / 2, (k + 1) / 2, -1, 1]]) for (const [q, j] of [[i0, -1], [i1, -1], [i1, 1], [i0, -1], [i1, 1], [i0, 1]]) {
          const v = c.clone().addScaledVector(along, q).addScaledVector(s, j);
          pos.push(v.x, v.y, v.z); nor.push(out.x * 0.5, 0.86, out.z * 0.5); uv.push(q < 0 ? u0 : u1, (j + 1) / 2); shade.push(0.75 + k * 0.15);
        }
        p = c.add(along); dir -= 0.85;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
  return g;
}

export function trunk(kind: number, near: boolean): THREE.BufferGeometry {
  const n = near ? 7 : 4, brown = [0x5d5146, 0x4c3a2c, 0x7d6a52][kind];
  if (kind === FIR) return dye(rod(0.2, 0.03, 11.6, 0, 0, 0, n), brown);
  if (kind === PALM) return join([dye(rod(0.2, 0.13, 8.4, 0, 0, 0, n), brown), dye(rod(0.24, 0.12, 0.5, 0, 8, 0, n), 0x8d7a4e)]);
  const parts = [dye(rod(0.17, 0.11, 3.2, 0, 0, 0, n), brown)];
  if (near) for (let i = 0; i < 5; i++) { const a = i * 1.27; parts.push(dye(bar([0, 2.4 + i * 0.16, 0], [Math.cos(a) * 1.25, 4.5 + (i % 3) * 0.4, Math.sin(a) * 1.25], 0.07, 0.025, 5), brown)); }
  else parts.push(dye(rod(0.1, 0.05, 1.8, 0, 3.1, 0, n), brown));
  return join(parts);
}
