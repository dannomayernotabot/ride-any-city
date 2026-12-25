import * as THREE from 'three';
import { hash } from '../shared/geo';
import { PALMS, TREE } from '../shared/types';
import { dye, join, rod } from './models';

/** What is painted on the leaf cards: a clump of leaves, a bough of needles, the frond of a palm, a fan, or twigs with leaves. Whatever grows does so from left to right. */
export const CLUMP = 0, BOUGH = 1, FEATHER = 2, FAN = 3, SPRAY = 4;

type G2 = CanvasRenderingContext2D;
type Rect = [number, number, number, number];
function painted(size: number, draw: (g: G2) => void, sharp = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = size;
  g.lineCap = 'round';
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = sharp; t.userData.size = size;
  return t;
}
const grey = (l: number) => `rgb(${l},${l},${l})`;
const line = (g: G2, x: number, y: number, u: number, v: number) => { g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke(); };

export function leafPicture(which: number): THREE.CanvasTexture {
  if (which === SPRAY) return sprayPicture();
  if (which === CLUMP) return painted(512, (g) => {
    // A few loose bunches rather than one round ball, so that the edge of a crown is ragged and lets the sky through.
    for (let i = 0; i < 2300; i++) {
      const bunch = i % 11, ba = bunch * 2.4, br = bunch ? 62 + hash(bunch, 8) * 92 : 0, a = hash(i, 1) * 6.283, q = hash(i, 2) ** 0.6 * (bunch ? 74 : 110);
      g.fillStyle = grey(112 + hash(i, 3, 0) * 120);
      g.beginPath();
      g.ellipse(256 + Math.cos(ba) * br + Math.cos(a) * q, 256 + Math.sin(ba) * br + Math.sin(a) * q, 6.2 + hash(i, 5) * 3.6, 3 + hash(i, 6) * 1.8, hash(i, 4) * 6.283, 0, 7);
      g.fill();
    }
  });
  if (which === BOUGH) return painted(1024, (g) => {
    // Twigs that fork twice, all with short needles around them and lighter at their young ends. Light falls through in between.
    const twig = (x: number, y: number, a: number, l: number, id: number, order: number) => {
      const ux = Math.cos(a), uy = Math.sin(a);
      g.strokeStyle = '#4b4038'; g.lineWidth = [12, 5, 3][order]; line(g, x, y, x + ux * l, y + uy * l);
      for (let d = 2; d < l; d += 5) for (const w of [-1, 1]) {
        const i = id * 211 + Math.floor(d) * 2 + w, long = (15 + hash(i, 7) * 9) * Math.min(1, (l - d) / 26 + 0.5), b = a + w * (0.6 + hash(i, 8) * 0.5), px = x + ux * d, py = y + uy * d, k = 84 + 78 * (d / l) + hash(i, 3) * 60;
        g.strokeStyle = `rgb(${k},${k + 5},${k - 8})`; g.lineWidth = 4; line(g, px, py, px + Math.cos(b) * long, py + Math.sin(b) * long);
      }
      if (order === 1) for (let d = 46 + hash(id, 9) * 20, e = id % 2 ? 1 : -1; d < l - 30; d += 40 + hash(id + d, 9) * 16, e = -e) twig(x + ux * d, y + uy * d, a + e * (0.62 + hash(id + d, 10) * 0.25), Math.min(130, (l - d) * 0.62), id * 13 + Math.floor(d), 2);
    };
    twig(0, 512, 0, 985, 301, 0);
    for (let i = 0; i < 17; i++) for (const w of [-1, 1]) {
      const t = (i + (w > 0 ? 0.5 : 0) + hash(i, w + 9) * 0.5) / 17.6, l = ((1 - t) ** 0.8 * 0.84 + 0.14) * 440 * (0.55 + hash(i, w + 5) * 0.55);
      twig(20 + t * 920, 512, w * (1 - t * 0.3 + (hash(i, w + 7) - 0.5) * 0.3), l, i * 2 + w + 3, 1);
    }
    g.fillStyle = grey(92); g.fillRect(0, 0, 76, 76);
  });
  if (which === FEATHER) return painted(1024, (g) => {
    g.strokeStyle = '#8a8a72'; g.lineWidth = 15; line(g, 0, 512, 600, 512); g.lineWidth = 8; line(g, 600, 512, 960, 512);
    for (let i = 0; i < 58; i++) for (const w of [-1, 1]) {
      const t = (i + hash(i, w + 3) * 0.7) / 58, x = 24 + t * 910, l = 480 * Math.min(1, 0.35 + t * 3) * (1 - t ** 3.2 * 0.86) * (0.84 + hash(i, w + 5) * 0.2), lean = 0.46 + t * 0.5, k = 100 + hash(i * 2 + w, 3) * 116;
      const ex = x + l * lean, ey = 512 + w * l * 0.94, mx = x + l * lean * 0.42, my = 512 + w * l * 0.56;
      g.fillStyle = grey(k); g.beginPath(); g.moveTo(x - 6, 512); g.quadraticCurveTo(mx - 7, my, ex, ey); g.quadraticCurveTo(mx + 6, my, x + 6, 512); g.fill();
    }
  }, 8);
  return painted(512, (g) => {
    // Blades that are grown together near the stalk and split farther out.
    g.strokeStyle = '#8f8f70'; g.lineWidth = 9; line(g, 0, 256, 185, 256);
    for (let i = 0; i < 31; i++) {
      const a = ((i - 15) / 15) * 2.05, l = 182 + 128 * Math.cos(a / 2) ** 2 * (0.9 + hash(i, 5) * 0.2), w = 0.074, at = (r: number, b: number): [number, number] => [185 + Math.cos(b) * r, 256 + Math.sin(b) * r];
      for (const s of [-1, 1]) { g.fillStyle = grey((s > 0 ? 196 : 132) + hash(i, 6) * 26); g.beginPath(); g.moveTo(185, 256); g.lineTo(...at(l * 0.56, a + s * w)); g.lineTo(...at(l, a)); g.closePath(); g.fill(); }
    }
    g.fillStyle = grey(110); g.fillRect(0, 0, 36, 36);
  });
}

/** Three twigs, each in a quarter of the picture, and in the last quarter leaves without gaps. */
function sprayPicture(): THREE.CanvasTexture {
  return painted(1024, (g) => {
    const leaf = (x: number, y: number, a: number, l: number, i: number, dim = 1) => {
      const k = (142 + hash(i, 61) * 88) * dim, warm = hash(i, 62) * 30, wide = l * (0.29 + hash(i, 63) * 0.09);
      g.save(); g.translate(x, y); g.rotate(a);
      for (const [s, light] of [[1, 1], [-1, 0.82]]) { g.fillStyle = `rgb(${(k + warm) * light},${k * light + 6},${(k - warm * 1.4) * light})`; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.2, s * wide * 1.15, l * 0.62, s * wide, l, 0); g.closePath(); g.fill(); }
      g.strokeStyle = 'rgba(255,255,225,.38)'; g.lineWidth = 1.3; line(g, 0, 0, l * 0.92, 0);
      g.restore();
    };
    for (let q = 0; q < 3; q++) {
      const ox = (q % 2) * 512, oy = Math.floor(q / 2) * 512, id = q * 1000;
      g.save(); g.beginPath(); g.rect(ox + 3, oy + 3, 506, 506); g.clip();
      const twig = (x: number, y: number, a: number, l: number, w: number, k: number) => {
        const b = a + (hash(id + k, 66) - 0.5) * 0.5, ex = x + Math.cos(b) * l, ey = y + Math.sin(b) * l;
        g.strokeStyle = '#6d5f4e'; g.lineWidth = w; line(g, x, y, ex, ey);
        for (let i = 1, n = Math.round(l / 21); i <= n; i++) for (const s of [-1, 1]) {
          const t = (i - 0.3 + hash(id + k * 40 + i, s + 68) * 0.6) / n, j = id + k * 40 + i * 2 + (s > 0 ? 1 : 0);
          if (hash(j, 67) > 0.12) leaf(x + (ex - x) * t, y + (ey - y) * t, b + s * (0.55 + hash(j, 64) * 0.75), 36 + hash(j, 65) * 24, j);
        }
        leaf(ex, ey, b, 50, id + k * 40 + 39);
      };
      twig(ox, oy + 256, 0, 420, 5, 0);
      for (let i = 0; i < 9; i++) { const t = 0.08 + i * 0.095 + hash(id + i, 69) * 0.05, s = (i + q) % 2 ? 1 : -1; twig(ox + t * 440, oy + 256, s * (0.62 + hash(id + i, 70) * 0.45), (236 - i * 15) * (0.62 + hash(id + i, 71) * 0.5), 3, i + 1); }
      g.restore();
    }
    // Leaves that lie one over the other like tiles, dark below and light on top. Only the edge is ragged.
    g.save(); g.beginPath(); g.rect(515, 515, 509, 509); g.clip();
    g.fillStyle = grey(58); g.fillRect(590, 590, 356, 356);
    for (let i = 0; i < 1050; i++) {
      const a = hash(i, 72) * 6.283, r = Math.sqrt(hash(i, 73)) * 222, corner = 1 + (1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) - 1) * 0.6;
      leaf(768 + Math.cos(a) * r * corner, 768 + Math.sin(a) * r * corner, hash(i, 74) * 6.283, 30 + hash(i, 75) * 18, i + 5000, 0.5 + (0.5 * i) / 1050);
    }
    g.restore();
  }, 8);
}
/** Parts of the pictures: from u, from v, to u, to v. The first three are the twigs. */
export const TWIGS: Rect[] = [[0, 0.5, 0.5, 1], [0.5, 0.5, 1, 1], [0, 0, 0.5, 0.5]], DENSE: Rect = [0.5, 0, 1, 0.5], /** Without gaps, among the leaves and beside the bough. */ LEAFY: Rect = [0.62, 0.12, 0.88, 0.38], DARK: Rect = [0.01, 0.94, 0.06, 0.99];
const WHOLE: Rect = [0, 0, 1, 1];

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Collects leaf cards. Light: 0 deep inside a crown, 1 outside in the sun. Below 0 the leaf is dry and brown. */
export class Cards {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private shade: number[] = [];
  point(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, light: number) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); this.shade.push(light); }
  /** A card that grows from p to p + along and reaches wide to both sides. */
  put(p: THREE.Vector3, along: THREE.Vector3, wide: THREE.Vector3, out: THREE.Vector3, light: number, tip = light, [u0, v0, u1, v1]: Rect = WHOLE) {
    const q = p.clone().add(along), c = [p.clone().sub(wide), p.clone().add(wide), q.clone().sub(wide), q.clone().add(wide)];
    for (const k of [0, 2, 3, 0, 3, 1]) this.point(c[k], out, k > 1 ? u1 : u0, k % 2 ? v1 : v0, k > 1 ? tip : light);
  }
  /** A cone or a tube without gaps that keeps the sky out of the middle of a crown. */
  core(y0: number, y1: number, r0: number, r1: number, light: number, at: Rect, sides = 6) {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2, b = ((i + 1) / sides) * Math.PI * 2, n = V(Math.cos((a + b) / 2), 0.4, Math.sin((a + b) / 2)).normalize(), at_ = (w: number, r: number, y: number) => V(Math.cos(w) * r, y, Math.sin(w) * r), c = [at_(a, r0, y0), at_(b, r0, y0), at_(a, r1, y1), at_(b, r1, y1)];
      for (const k of [0, 2, 3, 0, 3, 1]) this.point(c[k], n, k % 2 ? at[2] : at[0], k > 1 ? at[3] : at[1], light);
    }
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    for (const [name, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['shade', this.shade, 1]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    return g;
  }
}

/** Broadleaf trees too far away to see a twig. */
export function clumps(near: boolean): THREE.BufferGeometry {
  const n = near ? 84 : 20, size = near ? 0.86 : 1.42, c = new Cards(), rnd = (i: number, k: number) => hash(i * 7 + k, 3, near ? 1 : 2);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, lat = 1 - (2 * (i + 0.5)) / n, k = Math.sqrt(1 - lat * lat), d = (i % 5 ? 0.78 : 0.42) + rnd(i, 1) * 0.3, bump = 1 + 0.16 * Math.sin(a * 2 + lat * 3);
    const p = V(Math.cos(a) * k * 2.15 * d * bump, 4.9 + lat * 1.95 * d, Math.sin(a) * k * 2.15 * d * bump), turn = new THREE.Euler((rnd(i, 3) - 0.5) * 2.2, rnd(i, 2) * 6.28, 0, 'YXZ'), x = V(size).applyEuler(turn);
    c.put(p.clone().sub(x), x.multiplyScalar(2), V(0, size).applyEuler(turn), V(p.x, (p.y - 4.4) * 1.1 + 0.4, p.z).normalize(), (0.44 + (0.5 * (p.y - 3)) / 4) * (i % 5 ? 1 : 0.55));
  }
  return c.done();
}

/** Where the lowest boughs of a fir grow: near the ground in the open, high up where it stands among others or beside a street. */
const bareOf = (kind: number) => (kind === TREE.tall ? 4.3 : 0.75);
/** How far the boughs of a fir reach at one part of the way up its crown. An old one is widest a third of the way up. */
const reachOf = (kind: number, t: number) => (kind === TREE.tall ? 2.25 * Math.min(1, 0.5 + t * 1.9) * (1 - t) ** 0.72 + 0.2 : 2.7 * (1 - t) ** 0.88 + 0.2);
function needles(kind: number, shape: number, near: boolean): THREE.BufferGeometry {
  const c = new Cards(), low = bareOf(kind), high = 11.9, rnd = (i: number, k: number) => hash(i * 11 + k, kind + 5, shape + (near ? 1 : 7)), n = kind === TREE.tall ? (near ? 96 : 52) : near ? 118 : 62;
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) ** 0.92, a = i * 2.39996 + rnd(i, 1) * 0.8, y = low + t * (high - low) + (rnd(i, 4) - 0.5) * 0.3, L = reachOf(kind, t) * (0.7 + rnd(i, 2) * 0.46), out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x);
    const face = V(out.x, 0.5 + t * 0.4, out.z).normalize(), dark = 0.22 + t * 0.28, light = 0.68 + t * 0.28 + rnd(i, 6) * 0.12;
    if (!near) {
      // From afar the boughs lie over each other like shingles: from every side one looks at them, and never only at their edge.
      const down = 0.95 - t * 0.35, along = V(out.x * Math.cos(down), -Math.sin(down), out.z * Math.cos(down)).multiplyScalar(L * 0.82 + 0.25);
      c.put(out.clone().multiplyScalar(L * 0.34).setY(y + L * 0.36), along, side.clone().multiplyScalar(L * 0.5 + 0.14).setY((rnd(i, 3) - 0.5) * 0.3), face, dark + 0.18, light);
      continue;
    }
    // A bough leaves the trunk a little upward, sinks under its own weight and lifts its tip again.
    const up = -0.1 + t * 0.85, roll = side.clone().setY((rnd(i, 3) - 0.5) * 0.7).normalize().multiplyScalar(L * 0.36), p0 = V(0, y), d0 = out.clone().setY(up).normalize().multiplyScalar(L * 0.52), p1 = p0.clone().add(d0), d1 = out.clone().setY(up - 0.42).normalize().multiplyScalar(L * 0.5), mid = (dark + light) / 2;
    c.put(p0, d0, roll, face, dark, mid, [0, 0, 0.52, 1]);
    c.put(p1, d1, roll, face, mid, light, [0.52, 0, 1, 1]);
    // Twigs that hang from it on both sides give it body.
    for (const s of [-1, 1]) for (const [q, e] of [[0.34, 0.5], [0.8, 0.42]]) {
      const from = q < 0.52 ? p0.clone().addScaledVector(d0, q / 0.52) : p1.clone().addScaledVector(d1, (q - 0.52) / 0.5), k = rnd(i, 7 + s + q * 10), dir = out.clone().multiplyScalar(0.55).addScaledVector(side, s * (0.6 + k * 0.4)).setY(up * 0.5 - 0.42 - k * 0.3).normalize(), l = L * e * (0.8 + k * 0.4);
      c.put(from, dir.clone().multiplyScalar(l), dir.clone().cross(V(0, 1)).normalize().setY((k - 0.5) * 1.5).normalize().multiplyScalar(l * 0.42), face, mid * 0.8, light * 0.92);
    }
  }
  for (let i = 0; i < (near ? 3 : 2); i++) c.put(V(0, high - 1.3), V(0, 1.75), V(Math.cos(i * 1.05) * 0.42, 0, Math.sin(i * 1.05) * 0.42), V(0, 1), 0.6, 0.95);
  if (!near) c.core(low + 0.7, high - 0.7, reachOf(kind, 0.12) * 0.42, 0.05, 0.2, DARK);
  return c.done();
}

/** The head of a feathery palm. Its middle is the top of the trunk. */
function fronds(near: boolean): THREE.BufferGeometry {
  const c = new Cards(), n = near ? 22 : 13, parts = near ? 4 : 2;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + hash(i, 81) * 0.4, t = (i + 0.5) / n, out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x), l = 3.9 * (0.84 + hash(i, 82) * 0.26) * (1 - 0.25 * (1 - t) ** 3);
    let p = V(out.x * 0.08, -0.1 * t, out.z * 0.08), slope = 1.42 - t * 1.45;
    // Each frond bends down more and more, and its leaflets hang from the rib to both sides.
    for (let k = 0; k < parts; k++) {
      const along = V(out.x * Math.cos(slope), Math.sin(slope), out.z * Math.cos(slope)).multiplyScalar(l / parts), up = V(-out.x * Math.sin(slope), Math.cos(slope), -out.z * Math.sin(slope)), u0 = k / parts, u1 = (k + 1) / parts, light = 0.5 + (0.4 * k) / parts;
      if (!near) c.put(p, along, side.clone().multiplyScalar(0.62), up.clone().addScaledVector(out, 0.4).normalize(), light, light + 0.1, [u0, 0, u1, 1]);
      else for (const s of [-1, 1]) {
        const half = side.clone().multiplyScalar(s).addScaledVector(up, -0.62).normalize().multiplyScalar(0.33), face = up.clone().addScaledVector(out, 0.4).addScaledVector(side, s * 0.5).normalize();
        c.put(p.clone().add(half), along, half, face, light, light + 0.1, s > 0 ? [u0, 0.5, u1, 1] : [u0, 0.5, u1, 0]);
      }
      p = p.clone().add(along); slope -= (near ? 0.42 : 0.8) * (0.75 + t * 0.5);
    }
  }
  return c.done();
}
/** The small round head of the fan palms of California. Its old leaves hang below it like a skirt. */
function fans(near: boolean): THREE.BufferGeometry {
  const c = new Cards(), n = near ? 34 : 13, dry = near ? 26 : 9;
  for (let i = 0; i < n + dry; i++) {
    const old = i >= n, t = old ? (i - n + 0.5) / dry : (i + 0.5) / n, a = i * 2.39996 + hash(i, 84) * 0.5, up = old ? -1.15 - hash(i, 85) * 0.3 : 1.35 - t * 1.95, out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x);
    const d = V(out.x * Math.cos(up), Math.sin(up), out.z * Math.cos(up)), l = (old ? 1.15 : 1.72) * (0.86 + hash(i, 86) * 0.24), roll = side.addScaledVector(d.clone().cross(side), (hash(i, 87) - 0.5) * 0.9).normalize().multiplyScalar(l * (near ? 0.52 : 0.62));
    c.put(old ? V(out.x * 0.12, -0.1 - t * 1.15, out.z * 0.12) : V(0, -0.1), d.clone().multiplyScalar(l), roll, V(d.x, d.y * 0.6 + 0.5, d.z).normalize(), old ? -0.4 : 0.35, old ? -0.75 : 0.95);
  }
  c.core(-0.8, 0.5, 0.24, 0.3, -0.5, DARK);
  return c.done();
}
/** The umbrella pine of the Mediterranean. */
function umbrella(near: boolean): THREE.BufferGeometry {
  const c = new Cards(), n = near ? 230 : 46, l = near ? 0.95 : 1.9;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, r = Math.sqrt((i + 0.5) / n), top = i % 4 > 0, R = 3.15 * r * (1 + 0.14 * Math.sin(a * 3) + 0.1 * Math.sin(a * 5 + 1)), y = top ? 7 + 1.25 * Math.sqrt(1 - r * r * 0.96) : 6.7 + 0.35 * (1 - r), out = V(Math.cos(a), 0, Math.sin(a));
    const d = V(out.x * (0.35 + r), top ? 0.95 - r * 0.5 : 0.15, out.z * (0.35 + r)).normalize();
    c.put(V(out.x * R, y, out.z * R), d.clone().multiplyScalar(l), d.clone().cross(V(hash(i, 88) - 0.5, hash(i, 89), hash(i, 90) - 0.5)).normalize().multiplyScalar(l * 0.5), V(out.x * r, top ? 1 : 0.1, out.z * r).normalize(), top ? 0.45 : 0.12, top ? 0.98 : 0.4);
  }
  c.core(7.05, 7.9, 2.9, 1.7, 0.03, DARK, 8);
  return c.done();
}
/** The cypress, a dark flame. */
function flame(near: boolean): THREE.BufferGeometry {
  const c = new Cards(), n = near ? 150 : 34;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, a = i * 2.39996, r = 0.82 * Math.sin(Math.min(1, t * 2.6 + 0.35) * 1.571) * (1 - t ** 2.4) + 0.05, out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x);
    c.put(V(out.x * r * 0.72, 0.35 + t * 9.7, out.z * r * 0.72), V(out.x * 0.24, 1, out.z * 0.24).normalize().multiplyScalar(near ? 1.25 : 2.6), side.setY((hash(i, 91) - 0.5) * 0.4).normalize().multiplyScalar(near ? 0.4 : 0.72), V(out.x, 0.35, out.z).normalize(), 0.3 + hash(i, 92) * 0.2, 0.75 + t * 0.2);
  }
  c.core(0.3, 6, 0.6, 0.6, 0.03, DARK); c.core(6, 10.6, 0.6, 0.04, 0.05, DARK);
  return c.done();
}

const turned = (p: number[][], n: number) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), n);
/** Wraps bark around upright things. around, up: how often its pattern repeats around them and in a metre. mid: where the middle of the trunk is at some height. */
function skinned(g: THREE.BufferGeometry, around = 1.1, up = 1, mid: (y: number) => number = () => 0): THREE.BufferGeometry {
  const p = g.attributes.position, s = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { s[i * 2] = (Math.atan2(p.getX(i) - mid(p.getY(i)), p.getZ(i)) / 6.283) * around; s[i * 2 + 1] = p.getY(i) * up; }
  g.setAttribute('skin', new THREE.BufferAttribute(s, 2));
  return g;
}
/** Trunks that carry their leaves on top. date: the stout palm of Egypt and the Mediterranean, not the grey column of the tropics. */
function trunk(kind: number, near: boolean, date = false): THREE.BufferGeometry {
  const n = near ? 10 : 4, h = PALMS[kind]?.h ?? 0;
  if (kind === TREE.fir || kind === TREE.tall) {
    const parts = [dye(turned([[0.26, -0.2], [0.2, 0.12], [0.175, 0.7], [0.15, 4], ...(near ? [[0.125, 6.4], [0.02, 11.7]] : [[0.12, 6.4]])], n), 0x54483e)], ink = parts[0].attributes.color, at = parts[0].attributes.position;
    // It is dark between the boughs.
    for (let i = 0; i < ink.count; i++) if (at.getY(i) > bareOf(kind) + 2) ink.setXYZ(i, ink.getX(i) * 0.3, ink.getY(i) * 0.33, ink.getZ(i) * 0.3);
    // The stumps of boughs that got no more light.
    if (near && kind === TREE.tall) for (let i = 0; i < 11; i++) parts.push(dye(rod(0.02, 0.006, 0.14 + hash(i, 96) * 0.36, 0, 0, 0, 3).rotateZ(-1.4 - hash(i, 97) * 0.4).translate(0.12, 2.4 + (i / 11) * 2.4, 0).rotateY(i * 2.39996), 0x6e6258));
    return skinned(join(parts), 3, 0.42);
  }
  if (kind === TREE.pine) {
    const parts = [dye(turned([[0.24, -0.2], [0.18, 0.2], [0.15, 3], [0.13, 5.4]], n), 0x7a5a48)];
    for (let i = 0; i < 6; i++) parts.push(dye(rod(0.075, 0.03, 2.9, 0, 0, 0, near ? 6 : 3).rotateZ(-0.75 - (i % 2) * 0.22).rotateY(i * 1.05).translate(0, 5.1 + (i % 3) * 0.2, 0), 0x7a5a48));
    return skinned(join(parts), 2.4, 0.5);
  }
  if (kind === TREE.cypress) return skinned(dye(rod(0.16, 0.12, 1, 0, -0.1, 0, n), 0x6b5b4c));
  if (kind === TREE.fan) return skinned(dye(turned([[0.34, -0.2], [0.24, 0.25], [0.175, 1.4], [0.15, h * 0.5], [0.13, h]], n), 0x9a8a76), 1, 1.6);
  if (kind === TREE.coco) {
    const g = new THREE.CylinderGeometry(0.095, 0.13, h, n, near ? 9 : 3).translate(0, h / 2, 0), p = g.attributes.position, mid = (y: number) => PALMS[kind].lean * Math.max(0, y / h) ** 1.7;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), foot = 1 + 10 * Math.max(0, 0.08 - y / h); p.setXYZ(i, p.getX(i) * foot + mid(y), y, p.getZ(i) * foot); }
    g.computeVertexNormals();
    return skinned(dye(g, 0x988a78), 1, 2, mid);
  }
  if (kind === TREE.palm) return date ? skinned(dye(turned([[0.4, -0.2], [0.33, 0.3], [0.27, 1.5], [0.25, h - 0.8], [0.34, h - 0.2], [0.2, h]], n), 0x7d6750), 2, 1.3)
    : skinned(join([dye(turned([[0.36, -0.2], [0.25, 0.3], [0.19, 1.6], [0.225, 4.6], [0.165, h - 1.5]], n), 0xaaa69b), dye(turned([[0.175, h - 1.5], [0.17, h - 0.7], [0.11, h + 0.1]], n), 0x6f8a45)]), 0.4, 1.5);
  return skinned(dye(rod(0.13, 0.07, 4.4, 0, 0, 0, n), 0x5f5448));
}

/** A broadleaf tree in winter, from afar: with a trunk alone it would be a post in the snow. Limbs and twigs are slim spikes with three sides, as high and wide together as the trees from grow(). */
export function leafless(): THREE.BufferGeometry {
  const spike = (from: THREE.Vector3, to: THREE.Vector3, r: number) => { const d = to.clone().sub(from), l = d.length(); return new THREE.ConeGeometry(r, l, 3, 1, true).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1), d.divideScalar(l))).translate(from.x, from.y, from.z); };
  const parts = [new THREE.CylinderGeometry(0.045, 0.14, 4.6, 4, 1, true).translate(0, 2.2, 0), spike(V(0, 4.4), V(0.12, 6.7, -0.08), 0.045)], n = 11;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), a = i * 2.39996 + hash(i, 101) * 0.6, out = V(Math.cos(a), 0, Math.sin(a)), foot = V(0, 2.2 + t * 2.5), l = 2.7 * (1 - t * 0.4) * (0.85 + hash(i, 102) * 0.3), along = out.clone().multiplyScalar(0.8 - t * 0.3).setY(0.75).normalize().multiplyScalar(l);
    parts.push(spike(foot, foot.clone().add(along), 0.055 - t * 0.02));
    for (let k = 0; k < 4; k++) {
      const at = foot.clone().addScaledVector(along, 0.3 + k * 0.19), turn = a + (k % 2 ? 1 : -1) * (0.6 + hash(i * 4 + k, 103) * 0.7);
      parts.push(spike(at, at.clone().add(V(Math.cos(turn), 0.75 + hash(i * 4 + k, 104) * 0.5, Math.sin(turn)).normalize().multiplyScalar(l * (0.5 - k * 0.06))), 0.022));
    }
  }
  return skinned(dye(join(parts), 0x665b4f));
}

interface Shape { leaves: THREE.BufferGeometry; wood: THREE.BufferGeometry }
/** A kind of tree: its shapes from close by, what is left of it from afar, and which picture is on the leaves of either. */
export interface Species { near: Shape[]; far: Shape; close: number; away: number }
export function speciesOf(kind: number, date = false): Species {
  const wood = (near: boolean) => trunk(kind, near, date), both = (leaves: (near: boolean) => THREE.BufferGeometry, picture: number): Species => ({ near: [{ leaves: leaves(true), wood: wood(true) }], far: { leaves: leaves(false), wood: wood(false) }, close: picture, away: picture });
  if (kind === TREE.fir || kind === TREE.tall) return { ...both((near) => needles(kind, 0, near), BOUGH), near: [0, 1].map((s) => ({ leaves: needles(kind, s, true), wood: wood(true) })) };
  if (kind === TREE.leaf) return { near: Array.from({ length: GROWN }, (_, i) => grow(i)), far: { leaves: clumps(false), wood: wood(false) }, close: SPRAY, away: CLUMP };
  return kind === TREE.fan ? both(fans, FAN) : kind === TREE.pine ? both(umbrella, BOUGH) : kind === TREE.cypress ? both(flame, BOUGH) : both(fronds, FEATHER);
}

const GROWN = 5;
/**
 * A broadleaf tree grown from the ground up: each branch bends, thins and forks, and the last twigs carry sprays of leaves.
 * One of a few shapes: round, upright, tall and loose, broad, or young and slim.
 */
function grow(shape: number): Shape {
  let seed = 0;
  const rnd = () => hash(++seed, 41 + shape * 7);
  const [bare, limbs, lean, reach, girth] = [[2.4, 9, 0.95, 2.05, 1], [2.2, 9, 0.55, 2.4, 0.95], [2.9, 8, 0.72, 2.5, 1.1], [2.5, 9, 1.25, 1.95, 1.2], [2.0, 8, 0.38, 2.0, 0.7]][shape];
  const pos: number[] = [], nor: number[] = [], skin: number[] = [], idx: number[] = [], leaves = new Cards(), heart = V(0, bare + reach * 1.35);

  const tube = (path: THREE.Vector3[], r0: number, r1: number, sides: number) => {
    const first = pos.length / 3;
    let up = 0, side = V(1);
    path.forEach((p, i) => {
      const d = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize();
      side = side.sub(d.clone().multiplyScalar(side.dot(d))).normalize();
      const other = d.clone().cross(side), k = i / (path.length - 1), r = r0 + (r1 - r0) * k;
      if (i) up += p.distanceTo(path[i - 1]);
      for (let j = 0; j <= sides; j++) { const a = (j / sides) * Math.PI * 2, n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a)); pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r); nor.push(n.x, n.y, n.z); skin.push((j / sides) * Math.max(0.12, r0 * 6.283) * 1.6, up * 0.6); }
    });
    for (let i = 0; i + 1 < path.length; i++) for (let j = 0; j < sides; j++) { const a = first + i * (sides + 1) + j, b = a + sides + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  };
  const spray = (at: THREE.Vector3, dir: THREE.Vector3, size: number, dim = 1) => {
    const wide = dir.clone().cross(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)).normalize().multiplyScalar(size * 0.5), face = wide.clone().cross(dir).normalize(), sag = dir.clone().multiplyScalar(size).add(V(0, -size * 0.14));
    const out = at.clone().addScaledVector(dir, size * 0.6).sub(heart), far = Math.min(1, out.length() / (reach * 1.35));
    out.y = out.y * 0.8 + 0.5; out.normalize();
    const light = (0.3 + 0.52 * far ** 1.6 + 0.2 * Math.max(0, out.y)) * dim;
    leaves.put(at, sag, wide, out.clone().addScaledVector(face, 0.4 * Math.sign(face.dot(out) || 1)).normalize(), light * 0.86, light, TWIGS[Math.floor(rnd() * 3)]);
  };
  const branch = (from: THREE.Vector3, dir: THREE.Vector3, long: number, r: number, level: number) => {
    const n = level ? 3 : 4, path = [from.clone()], d = dir.clone(), p = from.clone();
    for (let i = 0; i < n; i++) { d.x += (rnd() - 0.5) * 0.36; d.z += (rnd() - 0.5) * 0.36; d.y += (level > 1 ? 0.02 : 0.13) + (rnd() - 0.5) * 0.12; d.normalize(); p.addScaledVector(d, long / n); path.push(p.clone()); }
    tube(path, r, r * (level > 2 ? 0.35 : 0.58), [8, 6, 5, 3][level] ?? 3);
    // Twigs all along the thin branches, the most toward the end, where the light is.
    if (level > 1) for (let i = 0, all = level > 2 ? 24 : 9; i < all; i++) {
      const t = (level > 2 ? 0.1 : 0.35) + (1 - (level > 2 ? 0.1 : 0.35)) * ((i + rnd()) / all) ** 0.8, k = Math.min(n - 1, Math.floor(t * n)), o = V(rnd() - 0.5, rnd() * 0.6 - 0.2, rnd() - 0.5).normalize();
      spray(path[k].clone().lerp(path[k + 1], t * n - k), d.clone().multiplyScalar(0.8).add(o).normalize(), 0.44 + rnd() * 0.24);
    }
    if (level > 2) { spray(p, d, 0.6); return; }
    const kids = [3, 3, 2][level];
    for (let i = 0; i < kids; i++) {
      const t = 0.45 + (0.55 * (i + 0.6)) / kids, k = Math.min(n - 1, Math.floor(t * n)), at = path[k].clone().lerp(path[k + 1], t * n - k), a = rnd() * 6.283, side = V(Math.cos(a), 0.15, Math.sin(a));
      branch(at, d.clone().addScaledVector(side, 0.75 + rnd() * 0.35).normalize(), long * (0.6 + rnd() * 0.18), r * 0.52, level + 1);
    }
  };
  const stem = [V(0, -0.15), V(0, 0.12), V(0.03, bare * 0.5, 0.02), V(-0.02, bare, -0.03), V(0.05, bare + reach * 0.75, 0.04), V(0, bare + reach * 1.35)];
  tube(stem.slice(0, 2), 0.2 * girth, 0.13 * girth, 10); tube(stem.slice(1), 0.13 * girth, 0.035, 10);
  for (let i = 0; i < limbs; i++) { const a = i * 2.4 + rnd() * 0.6, y = bare + (i / limbs) * reach * 0.8, k = 1 - (i / limbs) * 0.42; branch(V(0, y), V(Math.cos(a) * lean, 0.72, Math.sin(a) * lean).normalize(), reach * 0.78 * k, 0.062 * girth * k, 1); }
  for (const [a, l] of [[0.6, 0.62], [2.7, 0.5], [4.8, 0.55]]) branch(V(0.02, bare + reach * 0.95), V(Math.cos(a) * 0.5, 0.9, Math.sin(a) * 0.5).normalize(), reach * l, 0.04, 2);
  // Leaves in the shade inside the crown: from below you look into green, not through to the sky.
  for (let i = 0; i < 120; i++) { const a = i * 2.39996, y = 1 - (2 * (i + 0.5)) / 120, k = Math.sqrt(1 - y * y) * (0.3 + rnd() * 0.5) * reach * (0.55 + lean * 0.5); spray(V(Math.cos(a) * k, bare + reach * 0.85 + y * reach * 0.62, Math.sin(a) * k), V(rnd() - 0.5, rnd() - 0.4, rnd() - 0.5).normalize(), 0.72, 0.62); }

  const wood = new THREE.BufferGeometry(), count = pos.length / 3, tone = new THREE.Color(0x665b4f), col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) tone.toArray(col, i * 3);
  wood.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wood.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); wood.setAttribute('color', new THREE.BufferAttribute(col, 3)); wood.setAttribute('skin', new THREE.Float32BufferAttribute(skin, 2)); wood.setIndex(idx);
  return { wood, leaves: leaves.done() };
}
