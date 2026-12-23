import * as THREE from 'three';
import { hash } from '../shared/geo';
import { dye, join, rod } from './models';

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

/** Trunks of trees that stand far off, and of firs and palms. */
export function trunk(kind: number, near: boolean): THREE.BufferGeometry {
  const n = near ? 9 : 4, brown = [0x7a6c5d, 0x6a5342, 0x8f7c62][kind];
  const parts = kind === FIR ? [rod(0.2, 0.03, 11.6, 0, 0, 0, n)] : kind === PALM ? [rod(0.2, 0.13, 8.4, 0, 0, 0, n)] : [rod(0.16, 0.09, 3.9, 0, 0, 0, n)];
  return skinned(join(parts.map((g) => dye(g, brown))));
}
/** Wraps bark around upright things: metres around, metres up. */
function skinned(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position, s = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { s[i * 2] = (Math.atan2(p.getX(i), p.getZ(i)) / 6.283) * 1.1; s[i * 2 + 1] = p.getY(i); }
  g.setAttribute('skin', new THREE.BufferAttribute(s, 2));
  return g;
}

export const GROWN = 3;
/**
 * A broadleaf tree grown from the ground up: each branch bends, thins and forks, and the last twigs carry sprays of leaves.
 * One of a few shapes: round, upright, or tall and loose.
 */
export function grow(shape: number): { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  let seed = 0;
  const rnd = () => hash(++seed, 41 + shape * 7), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const [bare, limbs, lean, reach] = [[2.5, 6, 0.95, 2.05], [2.3, 6, 0.55, 2.35], [2.9, 5, 0.75, 2.5]][shape];
  const pos: number[] = [], nor: number[] = [], skin: number[] = [], idx: number[] = [], lp: number[] = [], ln: number[] = [], lu: number[] = [], ls: number[] = [], heart = V(0, bare + reach * 1.35, 0);

  const tube = (path: THREE.Vector3[], r0: number, r1: number, sides: number) => {
    const first = pos.length / 3;
    let up = 0, side = V(1, 0, 0);
    path.forEach((p, i) => {
      const d = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize();
      side = side.sub(d.clone().multiplyScalar(side.dot(d))).normalize();
      const other = d.clone().cross(side), k = i / (path.length - 1), r = r0 + (r1 - r0) * k;
      if (i) up += p.distanceTo(path[i - 1]);
      for (let j = 0; j <= sides; j++) { const a = (j / sides) * Math.PI * 2, n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a)); pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r); nor.push(n.x, n.y, n.z); skin.push((j / sides) * Math.max(0.12, r0 * 6.283), up); }
    });
    for (let i = 0; i + 1 < path.length; i++) for (let j = 0; j < sides; j++) { const a = first + i * (sides + 1) + j, b = a + sides + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  };
  /** A spray of leaves: a slightly folded card that grows from its left edge. */
  const spray = (at: THREE.Vector3, dir: THREE.Vector3, size: number) => {
    const roll = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), wide = dir.clone().cross(roll).normalize().multiplyScalar(size * 0.5), face = wide.clone().cross(dir).normalize(), sag = V(0, -size * 0.12, 0);
    const mid = at.clone().addScaledVector(dir, size * 0.5), c = [at.clone().sub(wide), at.clone().add(wide), mid.clone().sub(wide).addScaledVector(face, size * 0.09), mid.clone().add(wide).addScaledVector(face, size * 0.09), at.clone().addScaledVector(dir, size).sub(wide).add(sag), at.clone().addScaledVector(dir, size).add(wide).add(sag)];
    const uv = [[0, 0], [0, 1], [0.5, 0], [0.5, 1], [1, 0], [1, 1]];
    for (const k of [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]) {
      const p = c[k], out = p.clone().sub(heart), far = Math.min(1, out.length() / (reach * 1.35)); out.y = out.y * 0.8 + 0.5; out.normalize().addScaledVector(face, 0.35 * Math.sign(face.dot(out) || 1)).normalize();
      lp.push(p.x, p.y, p.z); ln.push(out.x, out.y, out.z); lu.push(uv[k][0], uv[k][1]); ls.push(0.34 + 0.5 * far ** 1.5 + 0.2 * Math.max(0, out.y));
    }
  };
  const branch = (from: THREE.Vector3, dir: THREE.Vector3, long: number, r: number, level: number) => {
    const n = level ? 3 : 4, path = [from.clone()], d = dir.clone(), p = from.clone();
    for (let i = 0; i < n; i++) { d.x += (rnd() - 0.5) * 0.36; d.z += (rnd() - 0.5) * 0.36; d.y += (level > 1 ? 0.02 : 0.13) + (rnd() - 0.5) * 0.12; d.normalize(); p.addScaledVector(d, long / n); path.push(p.clone()); }
    tube(path, r, r * (level > 2 ? 0.35 : 0.58), [8, 6, 5, 3][level] ?? 3);
    if (level > 1) for (let i = level > 2 ? 0 : 2; i <= n; i++) for (let two = 0; two < (level > 2 && i ? 2 : 1); two++) { const o = V(rnd() - 0.5, rnd() * 0.5 - 0.15, rnd() - 0.5).normalize(); spray(path[i], d.clone().addScaledVector(o, 0.95).normalize(), 0.52 + rnd() * 0.26); }
    if (level > 2) { spray(p, d, 0.7); return; }
    const kids = [3, 3, 2][level];
    for (let i = 0; i < kids; i++) {
      const t = 0.45 + (0.55 * (i + 0.6)) / kids, k = Math.min(n - 1, Math.floor(t * n)), at = path[k].clone().lerp(path[k + 1], t * n - k), a = rnd() * 6.283, side = V(Math.cos(a), 0.15, Math.sin(a));
      branch(at, d.clone().addScaledVector(side, 0.75 + rnd() * 0.35).normalize(), long * (0.6 + rnd() * 0.18), r * 0.52, level + 1);
    }
  };
  const stem = [V(0, -0.15, 0), V(0, 0.12, 0), V(0.03, bare * 0.5, 0.02), V(-0.02, bare, -0.03), V(0.05, bare + reach * 0.75, 0.04), V(0, bare + reach * 1.35, 0)];
  tube(stem.slice(0, 2), 0.26, 0.17, 10); tube(stem.slice(1), 0.17, 0.05, 10);
  for (let i = 0; i < limbs; i++) { const a = i * 2.4 + rnd() * 0.6, y = bare + (i / limbs) * reach * 0.8, k = 1 - (i / limbs) * 0.42; branch(V(0, y, 0), V(Math.cos(a) * lean, 0.72, Math.sin(a) * lean).normalize(), reach * 0.78 * k, 0.085 * k, 1); }
  branch(V(0.02, bare + reach * 0.95, 0), V(0.05, 1, 0.05), reach * 0.62, 0.06, 1);

  const wood = new THREE.BufferGeometry(), leaves = new THREE.BufferGeometry(), count = pos.length / 3, tone = new THREE.Color(0x7a6c5d), col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) tone.toArray(col, i * 3);
  wood.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wood.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); wood.setAttribute('color', new THREE.BufferAttribute(col, 3)); wood.setAttribute('skin', new THREE.Float32BufferAttribute(skin, 2)); wood.setIndex(idx);
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); leaves.setAttribute('normal', new THREE.Float32BufferAttribute(ln, 3)); leaves.setAttribute('uv', new THREE.Float32BufferAttribute(lu, 2)); leaves.setAttribute('shade', new THREE.Float32BufferAttribute(ls, 1));
  return { wood, leaves };
}

/** One spray: a twig with some twenty leaves, each with a midrib and a colour of its own. */
export function sprayPicture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = 1024;
  g.lineCap = 'round';
  const leaf = (x: number, y: number, a: number, l: number, i: number) => {
    const k = 150 + hash(i, 61) * 85, warm = hash(i, 62) * 34;
    g.save(); g.translate(x, y); g.rotate(a);
    const wide = l * (0.3 + hash(i, 63) * 0.08), side = (s: number, light: number) => { g.fillStyle = `rgb(${(k + warm) * light},${k * light + 6},${(k - warm * 1.4) * light})`; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.2, s * wide * 1.15, l * 0.62, s * wide, l, 0); g.closePath(); g.fill(); };
    side(1, 1); side(-1, 0.84);
    g.strokeStyle = `rgba(255,255,225,.45)`; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.92, 0); g.stroke();
    g.restore();
  };
  g.strokeStyle = '#6d5f4e';
  const twig = (x: number, y: number, a: number, l: number, w: number, id: number) => {
    const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l;
    g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
    const n = Math.round(l / 46);
    for (let i = 1; i <= n; i++) for (const s of [-1, 1]) { const t = i / n, j = id * 40 + i * 2 + (s > 0 ? 1 : 0); leaf(x + (ex - x) * t, y + (ey - y) * t, a + s * (0.75 + hash(j, 64) * 0.5), 88 + hash(j, 65) * 48, j); }
    leaf(ex, ey, a, 120, id * 40 + 39);
  };
  twig(0, 512, 0, 860, 9, 0);
  [[150, -0.72, 390], [250, 0.74, 400], [420, -0.66, 350], [520, 0.7, 330], [680, -0.6, 230], [740, 0.62, 200]].forEach(([x, a, l], i) => twig(x, 512, a, l, 6, i + 1));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
