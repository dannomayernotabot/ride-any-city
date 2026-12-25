import * as THREE from 'three';
import { back, DRIFTED, moving } from '../../scene/film/marks';
import { Many } from '../../scene/many';
import { world } from '../../scene/materials';
import { NEARER } from '../../scene/shade';
import { COLOURS } from './types';

// One figure for everybody on the turf: a skin of about 3000 triangles over 14 bones, and a coarse one for farther away. A posture is
// a short list of numbers (see P); bend() turns it into bones, a texture hands them to the graphics card, and the card bends the skin.
// Everybody of one sort is a single draw, whatever they wear. A figure looks to -z, its right hand is at +x, and it stands on y 0.

/** The places of a posture's numbers. Hands and feet say where they are, elbows and knees follow. */
export const P = {
  /** Where the hips are. */ x: 0, y: 1, z: 2, /** The hips: forward, to the right, turned to the right. */ lean: 3, side: 4, turn: 5,
  /** The same for the back above them. */ bow: 6, curl: 7, twist: 8, /** The head: down, to the right. It keeps itself level. */ nod: 9, look: 10,
  /** Where the wrist is, 0: measured from the chest, 1: from the ground. Then the elbow, 0: to the back, 1: to the side, 2: to the front. */ left: 11, right: 16,
  /** Where the ankle is, how far the toes point down, how far the knee points outwards. */ footL: 21, footR: 26,
  /** The whole body falls over its feet: forward, to the right. Then how much higher it lies. */ tip: 31, roll: 32, rise: 33,
  /** 1: the head stays level when the body leans. */ level: 34, size: 35,
} as const;
export type Pose = Float32Array;

/** Joints of somebody who stands straight with hanging arms. */
const BELLY = 1.08, CHEST = 1.24, NECK = 1.56, SHOULDER = [0.21, 1.46], ELBOW = 1.165, WRIST = 0.9, HIP = [0.1, 0.94], KNEE = 0.51, ANKLE = 0.09;
export const BONES = 14, WIDE = BONES * 3;
/** Nine numbers of a turn and three of a place for each bone. */
const M = new Float64Array(BONES * 12), dot3 = (a: number, b: number, c: number) => Math.sqrt(a * a + b * b + c * c) || 1;
/** What turned() and limb() are given: numbers in a list of their own leave no garbage behind. */
const G = new Float64Array(6), T = new Float64Array(3);
const give = (a: number, b: number, c: number) => { G[0] = a; G[1] = b; G[2] = c; };

/** The turn of bone b is that of bone a, turned further as given: to the right, forward, sideways. Its joint is where bone a carries the point (0, y, 0). */
function turned(b: number, a: number, y: number) {
  const yaw = G[0], pitch = G[1], roll = G[2], o = b * 12, q = a * 12, cy = Math.cos(yaw), sy = -Math.sin(yaw), cx = Math.cos(pitch), sx = -Math.sin(pitch), cz = Math.cos(roll), sz = -Math.sin(roll);
  const r0 = cy * cz + sy * sx * sz, r1 = -cy * sz + sy * sx * cz, r2 = sy * cx, r3 = cx * sz, r4 = cx * cz, r5 = -sx, r6 = -sy * cz + cy * sx * sz, r7 = sy * sz + cy * sx * cz, r8 = cy * cx;
  if (a < 0) { M[o] = r0; M[o + 1] = r1; M[o + 2] = r2; M[o + 3] = r3; M[o + 4] = r4; M[o + 5] = r5; M[o + 6] = r6; M[o + 7] = r7; M[o + 8] = r8; return; }
  for (let i = 0; i < 3; i++) {
    const u = M[q + i * 3], v = M[q + i * 3 + 1], w = M[q + i * 3 + 2], at = v * y + M[q + 9 + i];
    M[o + i * 3] = u * r0 + v * r3 + w * r6; M[o + i * 3 + 1] = u * r1 + v * r4 + w * r7; M[o + i * 3 + 2] = u * r2 + v * r5 + w * r8;
    M[o + 9 + i] = at - M[o + i * 3 + 1] * y;
  }
}
/** Where bone b carries a point: T. */
const carry = (b: number, x: number, y: number, z: number) => { const o = b * 12; for (let i = 0; i < 3; i++) T[i] = M[o + i * 3] * x + M[o + i * 3 + 1] * y + M[o + i * 3 + 2] * z + M[o + 9 + i]; };
/** Puts two bones between the joint T and the place given. The joint between them points towards the last three given. back: 1 for an arm, -1 for a leg. s: its side. */
function limb(b: number, back: number, s: number) {
  const sx = T[0], sy = T[1], sz = T[2], tx = G[0], ty = G[1], tz = G[2], px = G[3], py = G[4], pz = G[5], arm = back > 0, x = (arm ? SHOULDER : HIP)[0] * s, y0 = (arm ? SHOULDER : HIP)[1], y1 = arm ? ELBOW : KNEE, y2 = arm ? WRIST : ANKLE;
  const la = y0 - y1, lb = y1 - y2; let nx = tx - sx, ny = ty - sy, nz = tz - sz; const far = dot3(nx, ny, nz), l = Math.min(far, (la + lb) * 0.998); nx /= far; ny /= far; nz /= far;
  const c = Math.max(-1, Math.min(1, (la * la + l * l - lb * lb) / (2 * la * l))), h = la * Math.sqrt(1 - c * c), k = px * nx + py * ny + pz * nz;
  let ex = px - nx * k, ey = py - ny * k, ez = pz - nz * k; const e = dot3(ex, ey, ez); ex /= e; ey /= e; ez /= e;
  const mx = sx + nx * la * c + ex * h, my = sy + ny * la * c + ey * h, mz = sz + nz * la * c + ez * h;
  for (let i = 0; i < 2; i++) {
    const o = (b + i) * 12, len = i ? lb : la, yx = -(i ? sx + nx * l - mx : mx - sx) / len, yy = -(i ? sy + ny * l - my : my - sy) / len, yz = -(i ? sz + nz * l - mz : mz - sz) / len;
    let xx = (yy * ez - yz * ey) * back, xy = (yz * ex - yx * ez) * back, xz = (yx * ey - yy * ex) * back; const d = dot3(xx, xy, xz); xx /= d; xy /= d; xz /= d;
    const zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx, y = i ? y1 : y0, jx = i ? mx : sx, jy = i ? my : sy, jz = i ? mz : sz;
    M[o] = xx; M[o + 1] = yx; M[o + 2] = zx; M[o + 3] = xy; M[o + 4] = yy; M[o + 5] = zy; M[o + 6] = xz; M[o + 7] = yz; M[o + 8] = zz;
    M[o + 9] = jx - xx * x - yx * y; M[o + 10] = jy - xy * x - yy * y; M[o + 11] = jz - xz * x - yz * y;
  }
  T[0] = sx + nx * l; T[1] = sy + ny * l; T[2] = sz + nz * l;
}

/** Works out the bones of a posture and writes them into the texture's numbers. */
export function bend(p: Pose, out: Float32Array, at: number) {
  give(p[P.turn], p[P.lean], p[P.side]); turned(0, -1, 0);
  M[9] = p[P.x] - M[1] * 0.98; M[10] = p[P.y] - M[4] * 0.98; M[11] = p[P.z] - M[7] * 0.98;
  give(p[P.twist] * 0.45, p[P.bow] * 0.5, p[P.curl] * 0.5); turned(1, 0, BELLY); G[0] = p[P.twist] * 0.55; turned(2, 1, CHEST);
  give(p[P.look], p[P.nod] - Math.max(-0.5, Math.min(1.15, (p[P.lean] + p[P.bow]) * p[P.level])), -(p[P.side] + p[P.curl]) * 0.6 * p[P.level]); turned(3, 2, NECK);
  for (let s = -1; s < 2; s += 2) {
    // An arm. The shoulder rises a little with a raised hand.
    let q: number = s < 0 ? P.left : P.right; const g = p[q + 3], up = Math.max(0, p[q + 1] - 1.5) * 0.12, a = p[q + 4] * (Math.PI / 2), u = Math.sin(a) * s, w = Math.cos(a), hx = p[q], hy = p[q + 1], hz = p[q + 2];
    carry(2, hx, hy, hz); give(T[0] + (hx - T[0]) * g, T[1] + (hy - T[1]) * g, T[2] + (hz - T[2]) * g);
    carry(2, SHOULDER[0] * s, SHOULDER[1] + up, 0);
    for (let i = 0; i < 3; i++) G[3 + i] = M[24 + i * 3] * u - M[25 + i * 3] * 0.3 + M[26 + i * 3] * w;
    limb(s < 0 ? 4 : 6, 1, s);
    // A leg. The knee points where the foot does.
    q = s < 0 ? P.footL : P.footR; const out_ = p[q + 4] * s + p[P.turn] * 0.6, kx = Math.sin(out_), kz = -Math.cos(out_);
    carry(0, HIP[0] * s, HIP[1], 0);
    const b = s < 0 ? 8 : 11; give(p[q], p[q + 1], p[q + 2]); G[3] = kx; G[4] = 0.05; G[5] = kz; limb(b, -1, s);
    const fx = T[0], fy = T[1], fz = T[2], f = (b + 2) * 12; give(out_, p[q + 3], 0); turned(b + 2, -1, 0);
    M[f + 9] = fx - M[f] * HIP[0] * s - M[f + 1] * ANKLE; M[f + 10] = fy - M[f + 3] * HIP[0] * s - M[f + 4] * ANKLE; M[f + 11] = fz - M[f + 6] * HIP[0] * s - M[f + 7] * ANKLE;
  }
  // The whole body goes over.
  const c = Math.cos(p[P.tip]), s = Math.sin(p[P.tip]), d = Math.cos(p[P.roll]), e = Math.sin(p[P.roll]), still = p[P.tip] === 0 && p[P.roll] === 0;
  for (let b = 0; b < BONES; b++) for (let r = 0; r < 3; r++) {
    const o = b * 12, t = at + (b * 3 + r) * 4;
    for (let k = 0; k < 4; k++) {
      const i = k < 3 ? o + k : o + 9, n = k < 3 ? 3 : 1, x = M[i], y = M[i + n], z = M[i + n * 2];
      if (still) out[t + k] = r === 0 ? x : r === 1 ? y : z;
      else { const v = y * c + z * s, w = z * c - y * s; out[t + k] = r === 0 ? x * d + v * e : r === 1 ? v * d - x * e : w; }
    }
    if (r === 1) out[t + 3] += p[P.rise];
  }
}
/** Where a point of the figure at rest, held by a bone, is now, measured from where the figure stands. */
export function held(data: Float32Array, at: number, bone: number, x: number, y: number, z: number, to: { x: number; y: number; z: number }) {
  const o = at + bone * 12; to.x = data[o] * x + data[o + 1] * y + data[o + 2] * z + data[o + 3]; to.y = data[o + 4] * x + data[o + 5] * y + data[o + 6] * z + data[o + 7]; to.z = data[o + 8] * x + data[o + 9] * y + data[o + 10] * z + data[o + 11];
}

// ---- The skin ----

/** What each piece is made of. From CAP on not everybody has it. */
const SKIN = 0, SHIRT = 1, HEM = 2, PANTS = 3, SOCK = 4, LOW = 5, SHOE = 6, HAND = 7, SHELL = 8, MASK = 9, SLEEVE = 10, FORE = 11, DARK = 12, HAIR = 13, CUP = 14, CAP = 16, SET = 17, POM = 18, TAIL = 19, LENS = 20, CARD = 21;
/** For Who.has. */
export const HAS = { cap: 1, headset: 2, pom: 4, tail: 8, lens: 16, card: 32, /** An official's cap in white. */ white: 64 } as const;
/** One ring around a limb: its middle, how far it goes to the side, to the front and to the back, the bone that holds it, a second one with its share, how much light gets there, how much it grows with a heavy man. fine: left out in the coarse shape. */
type Ring = [x: number, y: number, z: number, wide: number, front: number, back: number, bone: number, other?: number, share?: number, light?: number, fat?: number, fine?: 0 | 1];

class Clay {
  pos: number[] = []; index: number[] = []; bone: number[] = []; skin: number[] = [];
  private fine: boolean;
  /** level: 0 is for close by, 1 for further away, 2 for those who are only a few points high. */ constructor(private level: number) { this.fine = !level; }
  private sides([a, b]: [number, number]) { return this.fine ? a : this.level > 1 ? Math.max(3, Math.ceil(b * 0.55)) : b; }
  private point(x: number, y: number, z: number, r: Ring, zone: number) { this.pos.push(x, y, z); this.bone.push(r[6], r[7] ?? 0, r[8] ?? 0); this.skin.push(zone, r[9] ?? 1, r[10] ?? 0); return this.pos.length / 3 - 1; }
  /** Turns the triangles since then outwards. */
  private out(from: number, inside = false) {
    let v = 0; const p = this.pos, q = this.index;
    for (let i = from; i < q.length; i += 3) { const [a, b, c] = [q[i] * 3, q[i + 1] * 3, q[i + 2] * 3]; v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); }
    if (v < 0 !== inside) for (let i = from; i < q.length; i += 3) [q[i], q[i + 1]] = [q[i + 1], q[i]];
  }
  /** A skin over rings. upright: the rings stand (front is up), as for a shoe. box: 1 is round, below that squarer. ends: which of them are closed. */
  loft(zone: number, sides: [number, number], rings: Ring[], { upright = false, box = 1, ends = 3 } = {}) {
    const n = this.sides(sides), some = this.fine ? rings : rings.filter((r) => !r[11]), list = this.level > 1 && some.length > 4 ? some.filter((_, i) => i % 2 === 0 || i === some.length - 1) : some, from = this.index.length, first = this.pos.length / 3;
    for (const r of list) for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2, c = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** box, s = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** box;
      if (upright) this.point(r[0] + r[3] * c, r[1] + (s > 0 ? r[4] : r[5]) * s, r[2], r, zone); else this.point(r[0] + r[3] * c, r[1], r[2] + (s < 0 ? r[4] : r[5]) * s, r, zone);
    }
    for (let j = 0; j + 1 < list.length; j++) for (let i = 0; i < n; i++) { const a = first + j * n + i, b = first + j * n + ((i + 1) % n); this.index.push(a, b, a + n, b, b + n, a + n); }
    for (const [bit, j] of [[1, 0], [2, list.length - 1]]) if (ends & bit) { const r = list[j], m = this.point(r[0], r[1], r[2], r, zone), o = first + j * n; for (let i = 0; i < n; i++) { const a = o + i, b = o + ((i + 1) % n); if (j) this.index.push(a, b, m); else this.index.push(b, a, m); } }
    // The body lies around the axis, limbs do not: measure from their own middle.
    const cx = list[0][0], cz = list[0][2]; for (let i = first * 3; i < this.pos.length; i += 3) { this.pos[i] -= cx; this.pos[i + 1] -= list[0][1]; this.pos[i + 2] -= cz; }
    this.out(from); for (let i = first * 3; i < this.pos.length; i += 3) { this.pos[i] += cx; this.pos[i + 1] += list[0][1]; this.pos[i + 2] += cz; }
  }
  /** Part of an egg around the head, open towards the face: rows of [degrees up, half the width of the opening in degrees]. */
  shell(zone: number, y: number, z: number, r: [number, number, number], cols: [number, number], rows: [number, number][], light = 1, inside = false) {
    const n = this.sides(cols), from = this.index.length, first = this.pos.length / 3, ring = [0, 0, 0, 0, 0, 0, 3, 0, 0, light] as unknown as Ring, rad = Math.PI / 180;
    for (const [up, open] of rows) for (let i = 0; i <= n; i++) {
      const a = (open + (360 - 2 * open) * (i / n)) * rad, k = Math.cos(up * rad) ** (up < 0 ? 0.5 : 1);
      this.point(r[0] * Math.sin(a) * k, y + r[1] * Math.sin(up * rad), z - r[2] * Math.cos(a) * k, ring, zone);
    }
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) { const a = first + j * (n + 1) + i; this.index.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
    for (let i = first * 3 + 1; i < this.pos.length; i += 3) this.pos[i] -= y; this.out(from, inside); for (let i = first * 3 + 1; i < this.pos.length; i += 3) this.pos[i] += y;
  }
  /** A bent rod through points. */
  rod(zone: number, points: [number, number, number][], r: number, bone = 3) {
    if (this.level > 1 && r < 0.02) return;
    const n = this.fine ? 5 : 3, first = this.pos.length / 3, ring = [0, 0, 0, 0, 0, 0, bone] as unknown as Ring, v = points.map((p) => new THREE.Vector3(...p)), way = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3();
    v.forEach((p, j) => { way.subVectors(v[Math.min(j + 1, v.length - 1)], v[Math.max(0, j - 1)]).normalize(); u.set(0.13, 0.1, 1).cross(way).normalize(); w.crossVectors(way, u); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; this.point(p.x + u.x * c + w.x * s, p.y + u.y * c + w.y * s, p.z + u.z * c + w.z * s, ring, zone); } });
    for (let j = 0; j + 1 < v.length; j++) for (let i = 0; i < n; i++) { const a = first + j * n + i, b = first + j * n + ((i + 1) % n); this.index.push(a, a + n, b, b, a + n, b + n); }
  }
  /** A bunch of shiny strips that stand out from a point to all sides and hang a little. */
  tuft(zone: number, x: number, y: number, z: number, r: number, n: number, wide: number, bone: number) {
    for (let i = 0; i < n; i++) {
      const h = 1 - (2 * i + 1) / n, a = i * 2.39996, w = Math.sqrt(1 - h * h), u = [w * Math.cos(a), h, w * Math.sin(a)], b = a * 1.7 + i, s = [Math.cos(b) - u[0] * (u[0] * Math.cos(b) + u[2] * Math.sin(b)), -u[1] * (u[0] * Math.cos(b) + u[2] * Math.sin(b)), Math.sin(b) - u[2] * (u[0] * Math.cos(b) + u[2] * Math.sin(b))], l = r * (0.82 + 0.36 * ((i * 0.618) % 1)), ring = [0, 0, 0, 0, 0, 0, bone, 0, 0, 0.62 + 0.5 * ((i * 0.381) % 1)] as unknown as Ring;
      for (const side of [1, -1]) { const p = [[-0.4, 0.12], [0.4, 0.12], [1, 0.75], [0.7, 1], [-0.7, 1], [-1, 0.75]].map(([k, d]) => this.point(x + u[0] * l * d + s[0] * wide * k * side, y + u[1] * l * d - 0.05 * d * d + s[1] * wide * k * side, z + u[2] * l * d + s[2] * wide * k * side, ring, zone)); this.index.push(p[0], p[1], p[2], p[0], p[2], p[5], p[5], p[2], p[3], p[5], p[3], p[4]); }
    }
  }
  finish() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('bone', new THREE.Float32BufferAttribute(this.bone, 3)); g.setAttribute('skin', new THREE.Float32BufferAttribute(this.skin, 3));
    g.setIndex(this.index); g.computeVertexNormals(); return g;
  }
}

/** The figure. padded: a player with helmet, mask and pads; otherwise somebody in a jacket, with a cap, a headset or whatever else they have. */
export function figure(level: number, padded: boolean): THREE.BufferGeometry {
  const c = new Clay(level), fine = !level;
  if (padded) c.loft(SHIRT, [22, 10], [[0, 1.59, 0.005, 0.08, 0.07, 0.085, 2, 0, 0, 0.45], [0, 1.575, 0.005, 0.12, 0.09, 0.105, 2, 0, 0, 0.8, 0, 1], [0, 1.542, 0.005, 0.215, 0.122, 0.145, 2], [0, 1.485, 0, 0.252, 0.154, 0.172, 2], [0, 1.39, 0, 0.226, 0.168, 0.165, 2, 0, 0, 1, 0.3], [0, 1.3, 0, 0.196, 0.155, 0.142, 2, 1, 0.3, 0.95, 0.7, 1], [0, 1.2, 0, 0.172, 0.14, 0.122, 1, 2, 0.35, 0.9, 1.1], [0, 1.1, 0, 0.166, 0.132, 0.12, 1, 0, 0.5, 0.85, 1.4, 1], [0, 1.03, 0, 0.17, 0.13, 0.13, 0, 1, 0.25, 0.7, 1.2]], { box: 0.86, ends: 0 });
  else c.loft(SHIRT, [18, 8], [[0, 1.6, 0.012, 0.062, 0.058, 0.066, 2, 3, 0.4, 0.55], [0, 1.565, 0.01, 0.085, 0.066, 0.085, 2, 0, 0, 0.8, 0, 1], [0, 1.53, 0.005, 0.15, 0.085, 0.1, 2], [0, 1.47, 0, 0.187, 0.112, 0.122, 2], [0, 1.38, 0, 0.187, 0.13, 0.124, 2, 0, 0, 1, 0.5], [0, 1.28, 0, 0.178, 0.13, 0.117, 2, 1, 0.4, 0.97, 0.9, 1], [0, 1.18, 0, 0.17, 0.128, 0.113, 1, 2, 0.3, 0.95, 1.3], [0, 1.08, 0, 0.17, 0.128, 0.12, 1, 0, 0.5, 0.95, 1.5, 1], [0, 0.98, 0, 0.185, 0.135, 0.168, 0, 0, 0, 0.95, 1.2], [0, 0.915, 0, 0.192, 0.134, 0.178, 0, 0, 0, 0.8, 1.1], [0, 0.915, 0, 0.16, 0.1, 0.12, 0, 0, 0, 0.35]], { box: 0.88, ends: 0 });
  const t = padded ? 0 : -0.012;
  c.loft(PANTS, [18, 8], [[0, padded ? 1.05 : 0.97, 0, 0.176 + t * 2, padded ? 0.136 : 0.11, padded ? 0.134 : 0.12, 0, 1, padded ? 0.4 : 0, 0.75, 1.3], [0, 0.965, 0.002, 0.186 + t * 2, 0.13, 0.16, 0, 0, 0, 0.95, 1.1], [0, 0.9, 0.004, 0.182 + t, 0.118, 0.166, 0, 0, 0, 0.85, 0.8], [0, 0.845, 0.01, 0.13, 0.088, 0.125, 0, 0, 0, 0.5]], { box: 0.9, ends: 2 });
  c.loft(SKIN, [10, 6], [[0, 1.66, 0.008, 0.06, 0.056, 0.064, 3, 0, 0, 0.5], [0, 1.6, 0.01, 0.062, 0.056, 0.066, 3, 2, 0.5, 0.5], [0, 1.54, 0.01, 0.078, 0.06, 0.078, 2, 0, 0, 0.5]], { ends: 0 });
  c.loft(SKIN, [14, 7], [[0, 1.598, -0.05, 0.03, 0.04, 0.03, 3, 0, 0, 0.8], [0, 1.618, -0.036, 0.047, 0.06, 0.045, 3, 0, 0, 0.85, 0, 1], [0, 1.65, -0.02, 0.06, 0.077, 0.066, 3, 0, 0, 0.95], [0, 1.69, -0.012, 0.068, 0.084, 0.085, 3, 0, 0, 1, 0, 1], [0, 1.735, -0.008, 0.073, 0.085, 0.093, 3], [0, 1.79, -0.006, 0.07, 0.083, 0.09, 3], [0, 1.83, -0.002, 0.052, 0.062, 0.07, 3, 0, 0, 1, 0, 1], [0, 1.852, 0, 0.022, 0.026, 0.03, 3]], { box: 0.93 });
  if (fine) c.loft(SKIN, [6, 4], [[0, 1.732, -0.088, 0.008, 0.008, 0.01, 3], [0, 1.7, -0.092, 0.013, 0.02, 0.01, 3], [0, 1.683, -0.09, 0.017, 0.022, 0.01, 3, 0, 0, 0.8], [0, 1.675, -0.085, 0.012, 0.01, 0.01, 3, 0, 0, 0.6]]);
  if (padded) {
    const at = [0.118, 0.13, 0.146] as [number, number, number], rows: [number, number][] = fine ? [[90, 0], [72, 0], [54, 0], [38, 0], [26, 0], [21, 0], [19, 55], [5, 59], [-10, 57], [-24, 48], [-38, 40], [-53, 39]] : [[90, 0], [58, 0], [22, 0], [19, 57], [-15, 55], [-50, 40]];
    c.shell(SHELL, 1.742, 0.006, at, [26, 9], rows); if (level < 2) c.shell(DARK, 1.742, 0.006, [0.108, 0.12, 0.134], [12, 6], [[80, 0], [24, 0], [19, 55], [-10, 57], [-24, 48], [-51, 39]], 0.5, true);
    const bar = (h: number, bulge: number, to: number, n: number): [number, number, number][] => Array.from({ length: n + 1 }, (_, i) => { const k = (i / n) * 2 - 1, a = k * to * (Math.PI / 180); return [0.119 * Math.sin(a), h - 0.012 * (1 - k * k), 0.006 - 0.146 * Math.cos(a) - bulge * (1 - k ** 4)]; });
    const r = fine ? 0.0052 : 0.0085, n = fine ? 10 : 4;
    if (level > 1) c.rod(MASK, bar(1.69, 0.045, 58, 3), 0.045);
    c.rod(MASK, bar(1.782, 0.012, 58, n), r); c.rod(MASK, bar(1.7, 0.05, 60, n), r); c.rod(MASK, bar(1.625, 0.05, 50, n), r);
    if (fine) { c.rod(MASK, bar(1.662, 0.052, 57, n), r); for (const s of [-1, 1]) for (const a of [15, 40]) { const u = (a * s * Math.PI) / 180, w = 1 - (a / 58) ** 4; c.rod(MASK, [[1.776, 0.012], [1.735, 0.04], [1.69, 0.05], [1.655, 0.052], [1.612, 0.05]].map(([y, b]): [number, number, number] => [0.119 * Math.sin(u), y, 0.006 - 0.146 * Math.cos(u) - b * w]), r); } }
    c.loft(CUP, [8, 5], [[0, 1.585, -0.09, 0.016, 0.012, 0.012, 3], [0, 1.6, -0.093, 0.032, 0.026, 0.02, 3], [0, 1.622, -0.09, 0.034, 0.03, 0.02, 3]]); if (fine) for (const s of [-1, 1]) for (const y of [1.655, 1.7]) c.rod(CUP, [[0.03 * s, 1.605, -0.1], [0.066 * s, (1.605 + y) / 2, -0.095], [0.092 * s, y, -0.075]], 0.0045);
  } else {
    c.shell(HAIR, 1.75, 0.006, [0.0865, 0.118, 0.111], [18, 8], fine ? [[90, 0], [72, 0], [54, 0], [40, 14], [31, 40], [20, 60], [8, 73], [-8, 82], [-24, 97], [-40, 116], [-46, 122]] : [[90, 0], [44, 0], [30, 48], [-10, 82], [-42, 112]]);
    if (fine) for (const s of [-1, 1]) c.loft(SKIN, [6, 4], [[0.074 * s, 1.75, 0.005, 0.006, 0.012, 0.014, 3], [0.081 * s, 1.73, 0.008, 0.01, 0.016, 0.018, 3], [0.074 * s, 1.692, 0, 0.007, 0.01, 0.01, 3]]);
    c.shell(CAP, 1.765, 0.004, [0.09, 0.105, 0.112], [16, 7], [[90, 0], [58, 0], [30, 0], [6, 0]]);
    c.loft(CAP, [10, 6], [[0, 1.782, -0.085, 0.078, 0.01, 0.006, 3], [0, 1.778, -0.135, 0.07, 0.008, 0.005, 3], [0, 1.766, -0.172, 0.045, 0.005, 0.004, 3], [0, 1.76, -0.184, 0.02, 0.002, 0.002, 3]], { upright: true });
    c.rod(SET, Array.from({ length: 9 }, (_, i): [number, number, number] => { const a = (i / 8) * Math.PI; return [0.098 * Math.cos(a), 1.735 + 0.142 * Math.sin(a), 0.01]; }), 0.007);
    for (const s of [-1, 1]) c.loft(SET, [8, 5], [[0.092 * s, 1.77, 0.01, 0.014, 0.02, 0.02, 3], [0.097 * s, 1.735, 0.01, 0.02, 0.034, 0.034, 3], [0.092 * s, 1.7, 0.01, 0.014, 0.02, 0.02, 3]]);
    c.rod(SET, [[-0.1, 1.72, -0.01], [-0.09, 1.675, -0.07], [-0.045, 1.655, -0.112]], 0.004);
    c.loft(TAIL, [14, 6], [[0, 1.862, 0.03, 0.045, 0.05, 0.045, 3], [0, 1.83, 0.035, 0.078, 0.075, 0.075, 3, 0, 0, 1, 0, 1], [0, 1.77, 0.045, 0.096, 0.066, 0.083, 3], [0, 1.69, 0.052, 0.104, 0.056, 0.076, 3], [0, 1.6, 0.07, 0.108, 0.046, 0.06, 3, 0, 0, 1, 0, 1], [0, 1.52, 0.098, 0.104, 0.03, 0.044, 3, 2, 0.5], [0, 1.42, 0.118, 0.084, 0.02, 0.032, 2, 3, 0.2], [0, 1.33, 0.12, 0.04, 0.012, 0.016, 2]]);
    c.loft(LENS, [8, 5], [[0, 1.73, -0.1, 0.075, 0.05, 0.05, 3], [0, 1.73, -0.17, 0.075, 0.05, 0.05, 3], [0, 1.73, -0.175, 0.045, 0.045, 0.045, 3], [0, 1.73, -0.34, 0.045, 0.045, 0.045, 3], [0, 1.73, -0.345, 0.062, 0.062, 0.062, 3], [0, 1.73, -0.5, 0.068, 0.068, 0.068, 3]], { upright: true });
    c.loft(CARD, [4, 4], [[-0.2, 0.98, -0.05, 0.012, 0.17, 0.17, 5], [-0.2, 0.76, -0.05, 0.012, 0.17, 0.17, 5]]);
  }
  for (const s of [-1, 1]) {
    const up = s < 0 ? 4 : 6, fo = up + 1, th = s < 0 ? 8 : 11, sh = th + 1, ft = th + 2, x = SHOULDER[0] * s, h = HIP[0] * s;
    if (padded) {
      c.loft(SHIRT, [14, 7], [[0.19 * s, 1.56, 0.005, 0.05, 0.05, 0.06, 2, 0, 0, 1], [0.208 * s, 1.546, 0.005, 0.088, 0.09, 0.105, 2, up, 0.1, 1, 0, 1], [0.224 * s, 1.505, 0.003, 0.101, 0.122, 0.135, 2, up, 0.25], [0.228 * s, 1.45, 0, 0.102, 0.124, 0.13, 2, up, 0.45], [0.225 * s, 1.39, 0, 0.093, 0.104, 0.106, up, 2, 0.3, 0.95, 0.3], [0.216 * s, 1.33, 0, 0.076, 0.084, 0.082, up, 0, 0, 0.9, 0.4]], { ends: 1 });
      c.loft(HEM, [14, 7], [[0.216 * s, 1.334, 0, 0.0775, 0.0855, 0.0835, up, 0, 0, 1, 0.4], [0.215 * s, 1.3, 0, 0.076, 0.083, 0.081, up, 0, 0, 1, 0.4], [0.213 * s, 1.302, 0, 0.05, 0.05, 0.05, up, 0, 0, 0.3]], { ends: 0 });
    }
    const k = padded ? 1 : 1.12, a = padded ? 0 : 1;
    c.loft(SLEEVE, [12, 6], [...(a ? [[0.165 * s, 1.545, 0.003, 0.05, 0.05, 0.06, 2, up, 0.3], [0.19 * s, 1.515, 0, 0.068, 0.07, 0.076, 2, up, 0.5]] as Ring[] : []), [x, 1.4, 0, 0.062 * k, 0.068 * k, 0.066 * k, up, 2, 0.2, a ? 1 : 0.5, 0.4], [x, 1.29, 0, 0.056 * k, 0.066 * k, 0.06 * k, up, 0, 0, a ? 1 : 0.85, 0.4], [x, 1.215, 0, 0.049 * k, 0.055 * k, 0.053 * k, up, 0, 0, 1, 0.3, 1], [x, 1.165, 0, 0.046 * k, 0.05 * k, 0.051 * k, up, fo, 0.5, 1, 0.2]], { ends: a });
    c.loft(FORE, [12, 6], [[x, 1.166, 0, 0.0462 * k, 0.0502 * k, 0.0512 * k, up, fo, 0.5, 1, 0.2], [x, 1.12, 0, 0.0465 * k, 0.054 * k, 0.049 * k, fo, up, 0.15, 1, 0.3, 1], [x, 1.06, 0, 0.045 * k, 0.052 * k, 0.045 * k, fo, 0, 0, 1, 0.3], [x, 0.97, 0, 0.034 * k, 0.041 * k, 0.037 * k, fo], [x, a ? 0.895 : 0.92, 0, (a ? 0.032 : 0.028) * k, 0.036 * k, 0.034 * k, fo]], { ends: 0 });
    c.loft(HAND, [10, 5], [[x, 0.935, 0, 0.032, 0.039, 0.037, fo], [x, 0.9, 0, 0.026, 0.037, 0.035, fo, 0, 0, 1, 0, 1], [x - 0.004 * s, 0.862, -0.002, 0.021, 0.046, 0.041, fo], [x - 0.007 * s, 0.815, -0.004, 0.019, 0.046, 0.041, fo, 0, 0, 1, 0, 1], [x - 0.013 * s, 0.77, -0.005, 0.017, 0.042, 0.036, fo], [x - 0.022 * s, 0.728, -0.005, 0.013, 0.03, 0.025, fo]], { ends: 2, box: 0.85 });
    if (fine) c.loft(HAND, [6, 4], [[x - 0.004 * s, 0.873, -0.03, 0.015, 0.016, 0.016, fo], [x - 0.012 * s, 0.838, -0.06, 0.014, 0.015, 0.015, fo], [x - 0.02 * s, 0.802, -0.071, 0.011, 0.012, 0.012, fo]]);
    if (!padded && level < 2) c.tuft(POM, x, 0.82, -0.01, 0.2, fine ? 104 : 32, fine ? 0.019 : 0.036, fo); else if (!padded) c.loft(POM, [12, 6], [[x, 0.96, 0, 0.05, 0.05, 0.05, fo], [x, 0.92, 0, 0.13, 0.13, 0.13, fo], [x, 0.83, 0, 0.17, 0.17, 0.17, fo], [x, 0.74, 0, 0.13, 0.13, 0.13, fo], [x, 0.7, 0, 0.05, 0.05, 0.05, fo]]);
    const w = padded ? 1 : 0.86;
    c.loft(PANTS, [14, 7], [[h * 0.96, 0.94, 0.004, 0.082 * w, 0.098 * w, 0.12 * w, 0, th, 0.4, 0.8, 0.6], [h, 0.87, 0.002, 0.096 * w, 0.11 * w, 0.12 * w, th, 0, 0.3, 0.8, 1], [h, 0.77, 0, 0.096 * w, 0.114 * w, 0.106 * w, th, 0, 0, 0.9, 1], [h, 0.66, 0, 0.085 * w, 0.102 * w, 0.092 * w, th, 0, 0, 1, 0.8, 1], [h, 0.565, 0, 0.072 * w, 0.088 * w, 0.076 * w, th, sh, 0.15, 1, 0.5], [h, 0.512, 0, 0.068 * w, 0.085 * w, 0.07 * w, th, sh, 0.5, 1, 0.4], [h, 0.455, 0, 0.064 * w, 0.073 * w, 0.069 * w, sh, th, 0.12, 1, 0.3], [h, 0.415, 0, 0.06 * w, 0.064 * w, 0.068 * w, sh, 0, 0, 0.9, 0.3], ...(padded ? [[h, 0.418, 0, 0.045, 0.045, 0.045, sh, 0, 0, 0.4]] as Ring[] : [])], { ends: 0 });
    if (padded) {
      c.loft(SOCK, [12, 6], [[h, 0.43, 0, 0.053, 0.054, 0.061, sh, 0, 0, 0.7, 0.3], [h, 0.36, 0.002, 0.058, 0.053, 0.077, sh, 0, 0, 0.95, 0.3], [h, 0.27, 0.002, 0.05, 0.048, 0.068, sh, 0, 0, 1, 0.2]], { ends: 0 });
      c.loft(LOW, [12, 6], [[h, 0.27, 0.002, 0.0505, 0.0485, 0.0685, sh, 0, 0, 1, 0.2], [h, 0.185, 0, 0.04, 0.042, 0.05, sh, 0, 0, 1, 0, 1], [h, 0.125, 0, 0.038, 0.043, 0.047, sh, ft, 0.3], [h, 0.08, 0, 0.038, 0.045, 0.05, ft, 0, 0, 0.7]], { ends: 0 });
    } else c.loft(SOCK, [12, 6], [[h, 0.418, 0, 0.0517, 0.0552, 0.0587, sh], [h, 0.34, 0, 0.054, 0.053, 0.068, sh, 0, 0, 1, 0, 1], [h, 0.22, 0, 0.053, 0.056, 0.064, sh], [h, 0.1, 0, 0.054, 0.064, 0.064, sh, ft, 0.4, 0.8], [h, 0.1, 0, 0.03, 0.03, 0.03, ft, 0, 0, 0.3]], { ends: 0 });
    c.loft(SHOE, [12, 6], [[h, 0.05, 0.088, 0.02, 0.03, 0.022, ft], [h, 0.048, 0.07, 0.036, 0.062, 0.043, ft], [h, 0.047, 0.025, 0.041, 0.078, 0.047, ft, 0, 0, 1, 0, 1], [h, 0.046, -0.035, 0.044, 0.062, 0.046, ft], [h, 0.042, -0.095, 0.05, 0.04, 0.042, ft, 0, 0, 1, 0, 1], [h, 0.038, -0.155, 0.047, 0.03, 0.036, ft], [h, 0.034, -0.195, 0.031, 0.022, 0.026, ft], [h, 0.034, -0.206, 0.012, 0.01, 0.012, ft]], { upright: true, box: 0.8 });
  }
  return c.finish();
}

// ---- What they wear ----

export type Kit = 'home' | 'away' | 'judge' | 'coach' | 'guest' | 'press' | 'guard' | 'dancer';
export const KITS: Kit[] = ['home', 'away', 'judge', 'coach', 'guest', 'press', 'guard', 'dancer'];
/** Of nobody's own colour: it takes that of the skin. */
const BARE = -1, { navy, green, grey, white, home, away } = COLOURS, black = 0x111214;
/** Colour and roughness of shirt, hem, trousers, sock, lower sock, shoe, hand, helmet, mask, upper arm, forearm, inside, and from the sixteenth on cap, headset, tassels, and so on. */
const WEAR: Record<Kit, Partial<Record<number, [number, number]>>> = {
  home: { [SHIRT]: [home.shirt, 0.72], [HEM]: [home.trim, 0.7], [PANTS]: [home.legs, 0.5], [SOCK]: [home.legs, 0.9], [LOW]: [green, 0.9], [SHOE]: [0xe9ebe6, 0.4], [HAND]: [green, 0.6], [SHELL]: [home.helmet, 0.2], [MASK]: [0x39424d, 0.35], [SLEEVE]: [BARE, 0.55], [FORE]: [BARE, 0.55] },
  away: { [SHIRT]: [away.shirt, 0.75], [HEM]: [away.trim, 0.7], [PANTS]: [away.legs, 0.5], [SOCK]: [away.legs, 0.9], [LOW]: [white, 0.9], [SHOE]: [0x17171a, 0.4], [HAND]: [0xdedbd4, 0.6], [SHELL]: [away.helmet, 0.2], [MASK]: [0xb9bcc0, 0.35], [SLEEVE]: [BARE, 0.55], [FORE]: [BARE, 0.55] },
  judge: { [SHIRT]: [white, 0.8], [HEM]: [white, 0.8], [PANTS]: [black, 0.8], [SOCK]: [black, 0.8], [LOW]: [black, 0.8], [SHOE]: [black, 0.35], [HAND]: [BARE, 0.55], [SLEEVE]: [white, 0.8], [FORE]: [white, 0.8], [CAP]: [black, 0.8] },
  coach: { [SHIRT]: [navy, 0.7], [PANTS]: [0x33363b, 0.85], [SOCK]: [0x33363b, 0.85], [SHOE]: [0xd9dbd8, 0.5], [HAND]: [BARE, 0.55], [SLEEVE]: [navy, 0.7], [FORE]: [navy, 0.7], [CAP]: [green, 0.8] },
  guest: { [SHIRT]: [away.trim, 0.7], [PANTS]: [0x1f2024, 0.85], [SOCK]: [0x1f2024, 0.85], [SHOE]: [0xd9dbd8, 0.5], [HAND]: [BARE, 0.55], [SLEEVE]: [away.trim, 0.7], [FORE]: [away.trim, 0.7], [CAP]: [white, 0.8] },
  press: { [SHIRT]: [0xb9e34a, 0.7], [PANTS]: [0x3a4250, 0.85], [SOCK]: [0x3a4250, 0.85], [SHOE]: [0x2a2a2c, 0.5], [HAND]: [BARE, 0.55], [SLEEVE]: [0x2b2e33, 0.8], [FORE]: [0x2b2e33, 0.8], [CAP]: [0x23262b, 0.8] },
  guard: { [SHIRT]: [0xf2c21a, 0.6], [PANTS]: [0x1b1d22, 0.85], [SOCK]: [0x1b1d22, 0.85], [SHOE]: [black, 0.5], [HAND]: [BARE, 0.55], [SLEEVE]: [0xf2c21a, 0.6], [FORE]: [0xf2c21a, 0.6], [CAP]: [black, 0.8] },
  dancer: { [SHIRT]: [navy, 0.5], [PANTS]: [BARE, 0.5], [SOCK]: [white, 0.4], [SHOE]: [white, 0.4], [HAND]: [BARE, 0.55], [SLEEVE]: [navy, 0.5], [FORE]: [navy, 0.5], [CAP]: [navy, 0.8] },
};
const SHARED: Record<number, [number, number]> = { [SKIN]: [BARE, 0.55], [DARK]: [0x0c0d10, 0.9], [HAIR]: [BARE, 0.75], [CUP]: [0xe4e4de, 0.5], [SET]: [0x14161a, 0.45], [POM]: [grey, 0.35], [TAIL]: [BARE, 0.6], [LENS]: [0x16171a, 0.35], [CARD]: [0xe8e6da, 0.7] };
const TONES = [0xe3b496, 0xc99373, 0xa87050, 0x7d4e33, 0x5b3724, 0x422718];
export function wardrobe(): THREE.DataTexture {
  const data = new Float32Array(32 * 16 * 4), c = new THREE.Color(), put = (x: number, y: number, hex: number, rough: number) => { if (hex < 0) c.setRGB(-1, 0, 0); else c.setHex(hex); data.set([c.r, c.g, c.b, rough], (y * 32 + x) * 4); };
  KITS.forEach((k, y) => { for (const [x, [hex, rough]] of Object.entries({ ...SHARED, ...WEAR[k] } as Record<string, [number, number]>)) put(Number(x), y, hex, rough); });
  TONES.forEach((hex, x) => put(x, 15, hex, 0.55)); [0x5a3a20, 0x3a2516, 0x20160f, 0x15100d, 0x120e0c, 0x100d0c].forEach((hex, x) => put(x, 14, hex, 0.75));
  const t = new THREE.DataTexture(data, 32, 16, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t;
}
/** Ten square digits, drawn here so that no font has to be there. red: the digit, green: with its edge. */
export function digits(): THREE.CanvasTexture {
  const w = 64, h = 96, c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = w * 10; c.height = h; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, h);
  const L = 17, R = 47, T_ = 16, B = 80, m = 48, k = 8, lines: number[][][] = [
    [[L, T_ + k, L + k, T_, R - k, T_, R, T_ + k, R, B - k, R - k, B, L + k, B, L, B - k, L, T_ + k, L + k, T_]], [[24, 24, 34, T_, 34, B], [22, B, 46, B]], [[L, 32, L, T_ + k, L + k, T_, R - k, T_, R, T_ + k, R, 40, L, 72, L, B, 51, B]],
    [[L, 30, L, T_ + k, L + k, T_, R - k, T_, R, T_ + k, R, m - k, R - k, m, 28, m], [R - k, m, R, m + k, R, B - k, R - k, B, L + k, B, L, B - k, L, 66]], [[40, B, 40, T_, 36, T_, 14, 62, 52, 62]], [[R, T_, L, T_, L, 42, R - k, 42, R, 42 + k, R, B - k, R - k, B, L + k, B, L, B - k, L, 68]],
    [[R, 30, R, T_ + k, R - k, T_, L + k, T_, L, T_ + k, L, B - k, L + k, B, R - k, B, R, B - k, R, 44 + k, R - k, 44, L, 44]], [[13, T_, R, T_, R, 26, 28, B]], [[L, T_ + k, L + k, T_, R - k, T_, R, T_ + k, R, m - k, R - k, m, L + k, m, L, m - k, L, T_ + k, L + k, T_], [L + k, m, L, m + k, L, B - k, L + k, B, R - k, B, R, B - k, R, m + k, R - k, m]],
    [[R, 52, L + k, 52, L, 52 - k, L, T_ + k, L + k, T_, R - k, T_, R, T_ + k, R, B - k, R - k, B, L + k, B, L, B - k, L, 66]],
  ];
  g.lineJoin = 'miter'; g.globalCompositeOperation = 'lighter';
  for (const [wide, colour] of [[21, '#0f0'], [12, '#f00']] as [number, string][]) lines.forEach((all, d) => { g.save(); g.beginPath(); g.rect(d * w + 1, 0, w - 2, h); g.clip(); g.beginPath(); for (const l of all) for (let i = 0; i < l.length; i += 2) if (i) g.lineTo(d * w + l[i], l[i + 1]); else g.moveTo(d * w + l[i], l[i + 1]); g.lineWidth = wide; g.strokeStyle = colour; g.stroke(); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

const BEND = /* glsl */ `
attribute vec3 bone, skin, me; uniform sampler2D uPose, uThen;
mat4 bone_(sampler2D t, float b, int y) { int k = int(b + .5) * 3; return transpose(mat4(texelFetch(t, ivec2(k, y), 0), texelFetch(t, ivec2(k + 1, y), 0), texelFetch(t, ivec2(k + 2, y), 0), vec4(0., 0., 0., 1.))); }
mat4 bent_(sampler2D t) { int y = int(me.x + .5); mat4 m = bone_(t, bone.x, y); if (bone.z > .01) m = m * (1. - bone.z) + bone_(t, bone.y, y) * bone.z; return m; }
/** What not everybody has shrinks to nothing. */
vec3 bind_() { int k = int(me.z); if (skin.x > 15.5 && ((k >> (3 + int(skin.x + .5) - 16)) & 1) == 0) return vec3(0.); vec3 p = position + normal * skin.z * (fract(me.z) - .3) * .075; int z = int(skin.x + .5);
  // Hair stays below a cap.
  if (z == 13 && (k >> 3 & 1) == 1) p = mix(vec3(0., 1.752, .004), p, .9);
  if (int(me.y) / 128 == 7) {
    float s = sign(p.x);
    if (z == 1) { p.x *= 1. - .2 * exp(-pow((p.y - 1.13) / .085, 2.)); p.z *= 1. - .1 * exp(-pow((p.y - 1.13) / .085, 2.)); if (p.y < 1.) { p.xz *= 1. + (1. - p.y) * 3.4; p.y = 1. - (1. - p.y) * 2.5; } }
    else if (z == 10 || z == 11) p.xz = vec2(s * .2, 0.) + (p.xz - vec2(s * .21, 0.)) * .8;
    else if (z == 3 && p.y > .84 && abs(position.x) < .19 && bone.x < .5) p.xz *= .86;
    else if (z == 3) p.xz = vec2(s * .1, 0.) + (p.xz - vec2(s * .1, 0.)) * .92;
    else if (z == 4) p.xz = vec2(s * .1, 0.) + (p.xz - vec2(s * .1, 0.)) * (.8 + .16 * exp(-pow((p.y - .33) / .07, 2.)) + .1 * smoothstep(.36, .42, p.y));
  }
  return p; }
`;
function material(uniforms: Record<string, THREE.IUniform>): THREE.MeshStandardMaterial {
  const m = moving(new THREE.MeshStandardMaterial({ roughness: 0.8, envMapIntensity: 0.8 }));
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, back);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BEND} attribute vec4 drift; uniform sampler2D uWear; varying vec3 vInk, vBind; flat varying vec4 vWho; varying vec2 vLook;`)
      .replace('#include <beginnormal_vertex>', 'mat4 pose = bent_(uPose); vec3 objectNormal = mat3(pose) * normal;')
      .replace('#include <begin_vertex>', /* glsl */ `
        vec4 bind = vec4(bind_(), 1.); vec3 transformed = (pose * bind).xyz; int kit_ = int(me.y) / 128, tone_ = int(me.z) & 7;
        vec4 ink = texelFetch(uWear, ivec2(int(skin.x + .5), kit_), 0); if (ink.r < 0.) ink.rgb = texelFetch(uWear, ivec2(tone_, skin.x > 12.5 ? 14 : 15), 0).rgb;
        // Some players wear long sleeves under the shirt.
        if (kit_ < 2 && skin.x > 9.5 && skin.x < 11.5 && ((int(me.z) >> 3) & 1) == 1) ink = vec4(texelFetch(uWear, ivec2(3, kit_), 0).rgb, .6);
        if (kit_ == 2 && skin.x > 15.5 && skin.x < 16.5 && ((int(me.z) >> 9) & 1) == 1) ink.rgb = vec3(.85);
        vInk = ink.rgb; vLook = vec2(ink.a, skin.y); vBind = position; vWho = vec4(skin.x, float(kit_), float(int(me.y) % 128), float(int(me.z) >> 3));
        ${DRIFTED} moved_ += mat3(instanceMatrix) * (transformed - (bent_(uThen) * bind).xyz);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vInk, vBind; flat varying vec4 vWho; varying vec2 vLook; uniform sampler2D uDigits; uniform float uNight;
        float n_(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
        float noise_(vec2 p) { vec2 f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(n_(p), n_(p + vec2(1., 0.)), f.x), mix(n_(p + vec2(0., 1.)), n_(p + 1.), f.x), f.y); }
        /** A number of one or two digits in a field that goes from 0 to 1. */
        vec2 number_(vec2 p, float n) { vec2 u = dFdx(p) * vec2(.2, 1.), v = dFdy(p) * vec2(.2, 1.); if (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) return vec2(0.); float d; if (n < 9.5) { p.x = p.x * 2. - .5; d = n; if (p.x < 0. || p.x > 1.) return vec2(0.); } else { p.x *= 2.; d = p.x < 1. ? floor(n / 10.) : mod(n, 10.); p.x = fract(p.x); } return textureGrad(uDigits, vec2((d + p.x) / 10., p.y), u, v).rg; }`)
      .replace('#include <map_fragment>', /* glsl */ `
        float zone = floor(vWho.x + .5), kit = vWho.y, num = vWho.z, rough = vLook.x, away = length(vViewPosition), near_ = clamp(1.5 - away / 12., 0., 1.), rise = 0.; vec3 c = vInk, b = vBind; bool plays = kit < 1.5;
        vec3 trim = kit < .5 ? vec3(.141, .515, .0212) : vec3(.202, .0070, .0144), pale = kit < .5 ? vec3(.88) : vec3(.376, .413, .429);
        float fold = noise_(vec2(b.x * 13. + b.z * 9., b.y * 6. + num)) + .5 * noise_(vec2(b.x * 31. - b.z * 27., b.y * 17. + num * 3.));
        if (zone == 1. && plays) {
          rise = .013 * fold; c *= .74 + .36 * fold;
          // The number: large on the back, a little smaller on the chest, small on the shoulders.
          bool rear = b.z > 0.; vec2 q = rear ? vec2(b.x / .32 + .5, (b.y - 1.145) / .29) : vec2(-b.x / .28 + .5, (b.y - 1.17) / .235);
          if (b.y > 1.5 && abs(b.x) > .13) q = vec2(((b.x > 0. ? -b.z : b.z) + .065) / .13, ((abs(b.x) - .165) / .1)), q.y = 1. - q.y;
          vec2 d = number_(q, num); vec3 ink = kit < .5 ? vec3(.88) : trim; c = mix(mix(c, kit < .5 ? trim : pale * .8, smoothstep(.4, .6, d.g)), ink, smoothstep(.4, .6, d.r));
          // Swept lines over the shoulder: three feathers.
          float a = abs(b.x) - .235, f = b.y - 1.44 + b.z * .55; if (a > 0. && b.y < 1.5 && b.y > 1.36) { float w = abs(fract(f / .034) - .5); c = mix(c, trim, smoothstep(.30, .24, w) * step(abs(f), .051)); }
        } else if (zone == 1.) {
          rise = .007 * fold; c *= (.82 + .24 * fold) * (1. - .3 * step(b.y, .945) * step(kit, 6.5));
          if (kit == 2.) c = mix(vec3(.88), vec3(.012), step(.5, fract(b.x / .062 + .25))); // the stripes of an official
          else if (kit == 7.) { // green over the chest and as a hem, with a white line
            vec3 lime = vec3(.141, .515, .0212); float v = b.y - 1.36 - abs(b.x) * .55; c = mix(c, lime, step(0., v)); c = mix(c, vec3(.85), step(abs(v), .008)); c = mix(c, lime, step(b.y, .945)); c = mix(c, vec3(.85), step(abs(b.y - .95), .004)); if (b.y < 1.) c *= .8 + .3 * sin(atan(b.x, b.z) * 22.); }
          else if (kit == 5.) { c *= step(.012, abs(b.x)) * .6 + .4; c = mix(c, vec3(.7), step(abs(b.y - 1.2), .025)); }
          else if (kit == 6.) c = mix(c, vec3(.75), step(abs(b.y - 1.15), .025));
          else { c = mix(c, kit == 3. ? vec3(.141, .515, .0212) : vec3(.8), kit < 5. ? step(1.475, b.y) * step(b.y, 1.49) : 0.); if (kit < 5. && b.z < 0.) c *= .55 + .45 * smoothstep(.002, .006, abs(b.x)); }
        } else if (zone == 10. || zone == 11.) { if (kit == 2.) c = mix(vec3(.88), vec3(.012), step(.5, fract(b.y / .062))); if (!plays) rise = .005 * fold; }
        else if (zone == 3.) {
          rise = .004 * fold * (plays ? .7 : 1.4); c *= .9 + .14 * fold;
          if (plays && b.y > 1.012) { c = vec3(.014); rise = 0.; rough = .85; } // the belt
          float out_ = b.y > 1.012 && plays ? -1. : abs(b.x) - (b.y > .93 ? .13 : .135); // a stripe down the side
          if (out_ > 0. && (plays || kit == 2.)) c = mix(c, kit < .5 ? trim : vec3(.85), step(abs(b.z), kit == 2. ? .02 : .022));
          if (plays) { float dirt = smoothstep(.55, .95, noise_(b.xy * 21. + num * 7.) * smoothstep(.72, .5, b.y) + .35 * step(b.z, 0.)) * fract(num * .37); c = mix(c, vec3(.06, .075, .02), dirt * .75); rough += dirt * .3; }
        } else if (zone == 8.) {
          // The shell: flakes in the paint, a band down the middle, and swept feathers on the sides that belong to nobody else.
          vec3 p = b - vec3(0., 1.742, .006); float w = abs(p.x); c = mix(c, kit < .5 ? vec3(.36, .39, .40) : vec3(.85), smoothstep(.024, .021, w)); c = mix(c, trim * (kit < .5 ? 1. : .4), smoothstep(.012, .009, w));
          if (w > .05) for (int i = 0; i < 3; i++) { float k = float(i), u = (p.z + .055 - k * .012) / (.135 - k * .03), v = p.y - .042 + k * .032 - u * u * .035; float in_ = step(0., u) * step(u, 1.) * smoothstep(.0125, .0105, abs(v) / max(.25, sqrt(u) * (1.35 - u * .55))); c = mix(c, kit < .5 ? (i == 1 ? trim : vec3(.36, .39, .40)) : vec3(.85), in_); }
          c *= smoothstep(.007, .010, length(p.zy - vec2(.012, -.035)) + step(w, .06)) * .9 + .1;
        } else if (zone == 6.) { c = mix(c, plays ? trim : c, step(b.y, .03)); if (plays && b.y > .05) c = mix(c, trim, smoothstep(.012, .009, abs(b.z + .02 + (b.y - .07) * .8))); }
        else if (zone == 7.) { rise = .003 * smoothstep(.2, .5, abs(fract((b.z + .005) / .021) - .5)) * step(b.y, .82) * near_; if (plays) c *= .8 + .2 * step(.89, b.y); }
        else if (zone == 18.) { float f = noise_(b.xy * 90. + b.zx * 60.); float s = fract(vLook.y * 37.); c = s < .5 ? vec3(.141, .515, .0212) : s < .8 ? vec3(.62, .66, .68) : vec3(.03, .07, .16); c *= .55 + .7 * f; rough = .3; }
        else if (zone == 13. || zone == 19.) { if (kit == 7. && num > .5) c = num < 1.5 ? vec3(.36, .21, .085) : num < 2.5 ? vec3(.16, .05, .018) : vec3(.06, .032, .016); rise = .002 * noise_(vec2(atan(b.x, b.z) * 40., b.y * 9.)); c *= .7 + .6 * noise_(vec2(atan(b.x, b.z) * 40., b.y * 9.)); }
        else if (zone == 20.) c = mix(c, vec3(.75), step(b.z, -.35) * step(-.485, b.z));
        else if (zone == 0. && b.y > 1.59 && b.z < -.03) {
          // A face: eyes under brows, a mouth, and black under the eyes of those who play.
          vec2 e = vec2(abs(b.x) - .031, b.y - 1.733); float white_ = 1. - smoothstep(.8, 1.1, length(e / vec2(.0135, .0062))), iris = 1. - smoothstep(.0045, .0062, length(e));
          c *= 1. - .3 * exp(-dot(e / vec2(.022, .015), e / vec2(.022, .015))); c = mix(c, vec3(.62), white_ * near_); c = mix(c, vec3(.012), iris * near_);
          c = mix(c, vInk * .22, smoothstep(.0045, .0025, abs(e.y - .0165 + abs(e.x) * .12)) * step(abs(e.x), .018)); c = mix(c, c * vec3(.62, .36, .34), smoothstep(.006, .003, abs(b.y - 1.655)) * step(abs(b.x), .023));
          if (plays) c = mix(c, vec3(.012), step(abs(e.x), .014) * step(abs(e.y + .021), .0045)); else if (kit < 6.5 && mod(num, 4.) < .5) { float j = smoothstep(1.7, 1.66, b.y + .25 * abs(b.x) - .04 * step(.05, abs(b.x))) * smoothstep(.002, .012, abs(b.y - 1.655) + .4 * max(0., abs(b.x) - .02)); c = mix(c, c * .42, j * (.75 + .25 * noise_(b.xy * 400.))); }
          else if (kit == 7.) c = mix(c, vec3(.34, .035, .045), smoothstep(.007, .004, abs(b.y - 1.655)) * step(abs(b.x), .021));
        }
        // Dark blue stays dark blue under the lamps.
        if (kit == 0. && (zone == 1. || zone == 3. || zone == 4. || zone == 8.)) c = mix(c, c * mix(vec3(.62, .66, .5), vec3(1.), smoothstep(.05, .2, c.g)), uNight);
        c *= vLook.y; diffuseColor.rgb = max(c, 0.);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n if (rough > .45) { material.specularColor *= .45; material.specularColorBlended *= .45; }')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        if (away < 22.) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); normal = normalize(abs(det) * normal - sign(det) * (1. - away / 22.) * (dFdx(rise) * r1 + dFdy(rise) * r2)); }`)
      // At night the lamps of the stadium shine from above, see field.ts, and from both sides.
      .replace('#include <emissivemap_fragment>', /* glsl */ `vec3 up_ = (vec4(normal, 0.) * viewMatrix).xyz, see_ = normalize(vViewPosition); totalEmissiveRadiance += diffuseColor.rgb * uNight * (.24 + .1 * max(up_.y, 0.) + .2 * abs(up_.x));
        // Those who play stand out from the stands: a cool edge from the open sky above the bowl, and both rows of lamps in the helmets.
        float edge_ = pow(1. - clamp(dot(normal, see_), 0., 1.), 3.) * (.35 + .65 * clamp(up_.y + .5, 0., 1.)), team_ = plays ? 1. : .45; totalEmissiveRadiance += (vec3(.10, .13, .17) * edge_ * mix(1., .55, uNight) + diffuseColor.rgb * (.10 + .08 * max(up_.y, 0.)) * (1. - uNight)) * team_;
        if (zone == 8.) { vec3 r_ = (vec4(reflect(-see_, normal), 0.) * viewMatrix).xyz; float g_ = pow(clamp(abs(r_.x) * .72 + r_.y * .69, 0., 1.), 90.) * step(0., r_.y); totalEmissiveRadiance += vec3(.95, 1., 1.05) * g_ * mix(.5, .9, uNight); }`);
  };
  m.customProgramCacheKey = () => 'gameday-figure';
  return m;
}
/** Lets a plain material shine at night like all that stands in the light of the lamps. */
export function lamplit<M extends THREE.MeshStandardMaterial>(m: M): M {
  const make = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { make.call(m, s, r); s.uniforms.uNight = world.night; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uNight * (.24 + .1 * max((vec4(normal, 0.) * viewMatrix).y, 0.));'); };
  m.customProgramCacheKey = () => `${key} lamplit`; return m;
}
/** For shadows, which must move along. */
function shade(uniforms: Record<string, THREE.IUniform>): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BEND}`).replace('#include <begin_vertex>', 'vec3 transformed = (bent_(uPose) * vec4(bind_() - normal * .014, 1.)).xyz;'); };
  m.customProgramCacheKey = () => 'gameday-shade';
  return m;
}

/** Who somebody is. number: on the shirt. tone: 0 to 5. bulk: 0 to 0.99, around 0.3 for a normal man. has: see HAS; for players 1 means long sleeves. */
export interface Who { kit: Kit; number: number; tone: number; bulk: number; size: number; has: number }
/** Draws them all: seven draws and the shadows. Each row of the texture is a posture, and several may share one. */
export class Squad {
  readonly group = new THREE.Group();
  private sets: Many[]; private dark: Many; private feet: THREE.InstancedMesh; private tables: THREE.DataTexture[]; private turn = 0; private pose: THREE.IUniform; private then: THREE.IUniform; private spots = 0;
  /** The bones of this frame. */ data: Float32Array;
  /** What each camera has just seen: the others need not be drawn. */ private views = new Map<THREE.Camera, { planes: THREE.Plane[]; at: number }>(); private frame = 0; /** Those of them that still count. */ private looks: THREE.Plane[][] = [];
  constructor(rows: number, most: number, private small: boolean, shapes: THREE.BufferGeometry[], private wear: THREE.Texture, private digits: THREE.Texture) {
    this.tables = [0, 1].map(() => { const t = new THREE.DataTexture(new Float32Array(WIDE * rows * 4), WIDE, rows, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }); this.data = this.tables[0].image.data as Float32Array;
    this.pose = { value: this.tables[0] }; this.then = { value: this.tables[1] };
    const uniforms = { uPose: this.pose, uThen: this.then, uWear: { value: this.wear }, uDigits: { value: this.digits }, uNight: world.night }, look = material(uniforms), close = small ? 14 : 44, box = new THREE.Frustum(), m4 = new THREE.Matrix4();
    this.sets = shapes.map((g, i) => new Many(g, look, [close, small ? 40 : 90, most][i % 3], false, false, 'me', true));
    this.dark = new Many(shapes[2].clone(), new THREE.MeshBasicMaterial(), 90, true, false, 'me'); this.dark.mesh.receiveShadow = false; this.dark.mesh.customDepthMaterial = shade(uniforms); this.dark.mesh.layers.set(NEARER);
    // A soft dark patch under each of them.
    const patch = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -60, uniforms: { uNight: world.night }, vertexShader: /* glsl */ `varying vec2 q, far_; uniform float uNight;
      void main() { vec3 at = (instanceMatrix * vec4(position, 1.)).xyz, c = instanceMatrix[3].xyz, a = instanceMatrix[0].xyz, b = instanceMatrix[2].xyz; if (uNight > .02) at = c + vec3(position.x, 0., position.z) * 5.6;
        far_ = at.xz - c.xz; q = 2. * vec2(dot(far_, a.xz) / dot(a, a), dot(far_, b.xz) / dot(b, b)); gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.); }`,
      // Under the lamps of both roofs everybody has four long faint shadows.
      fragmentShader: /* glsl */ `varying vec2 q, far_; uniform float uNight;
      float long_(vec2 d) { float l = dot(far_, d), w = abs(dot(far_, vec2(-d.y, d.x))), r = .13 + .05 * l; return smoothstep(0., .3, l) * (1. - smoothstep(.5, 2.6, l)) * (1. - smoothstep(r * .5, r * 1.5, w)); }
      void main() { float a = 1. - smoothstep(.1, 1., length(q)), s = 0.; if (uNight > .02) { s = long_(vec2(.86, .51)); s = 1. - (1. - s * .3) * (1. - .3 * long_(vec2(-.86, .51))) * (1. - .3 * long_(vec2(.86, -.51))) * (1. - .3 * long_(vec2(-.86, -.51))); } gl_FragColor = vec4(0., 0., 0., 1. - (1. - a * a * .62) * (1. - s * uNight)); }` });
    this.feet = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), patch, most); this.feet.frustumCulled = false; this.feet.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.feet.renderOrder = 1;
    this.feet.onBeforeRender = (_r, _s, camera) => { if (!(camera instanceof THREE.PerspectiveCamera)) return; box.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.group.matrixWorld)); this.views.set(camera, { planes: box.planes.slice(0, 4).map((p) => p.clone()), at: this.frame }); };
    this.group.add(...this.sets.map((s) => s.mesh), this.dark.mesh, this.feet);
  }
  /** Whether any camera has them in its picture. It may have turned a little since. */
  private seen(x: number, z: number, away: number) {
    for (let i = 0; i < this.looks.length; i++) { const p = this.looks[i]; let k = 0; while (k < 4 && p[k].normal.x * x + p[k].normal.y + p[k].normal.z * z + p[k].constant > -1.8 - 0.08 * away) k++; if (k > 3) return true; }
    return !this.looks.length;
  }
  /** Begins a new frame: what was now is then. */
  begin() { this.frame++; this.looks.length = 0; for (const [c, v] of this.views) if (this.frame - v.at > 12) this.views.delete(c); else this.looks.push(v.planes); this.turn ^= 1; this.pose.value = this.tables[this.turn]; this.then.value = this.tables[this.turn ^ 1]; this.data = this.tables[this.turn].image.data as Float32Array; for (const s of this.sets) s.n = 0; this.dark.n = 0; this.spots = 0; }
  bend(row: number, p: Pose) { bend(p, this.data, row * WIDE * 4); }
  private one(s: Many, who: Who, row: number, x: number, y: number, z: number, yaw: number) { const i = s.add(x, y, z, yaw, 0, who.size); s.own!.setXYZ(i, row, who.number + 128 * KITS.indexOf(who.kit), who.tone + 8 * who.has + who.bulk); return i; }
  put(who: Who, row: number, x: number, y: number, z: number, yaw: number, away: number, lies = 0) {
    const padded = who.kit === 'home' || who.kit === 'away', { small } = this;
    if (away < (small ? 20 : padded ? 62 : 34) && !this.dark.full) this.one(this.dark, who, row, x, y, z, yaw);
    if (!this.seen(x, z, away)) return;
    let k = (padded ? 0 : 3) + (away < (small ? 8 : 17) ? 0 : away < (small ? 24 : 46) ? 1 : 2); while (this.sets[k].full && k % 3 < 2) k++; const m = this.sets[k]; if (m.full) return; m.follow(this.one(m, who, row, x, y, z, yaw), who, yaw);
    if (away < 90) { const a = this.feet.instanceMatrix.array as Float32Array, o = this.spots++ * 16, l = 0.95 + 0.9 * lies, s = Math.sin(yaw), c = Math.cos(yaw); a.fill(0, o, o + 16); a[o] = c * 0.95; a[o + 2] = s * 0.95; a[o + 5] = 1; a[o + 8] = -s * l; a[o + 10] = c * l; a[o + 12] = x + s * 0.85 * lies; a[o + 13] = y + 0.012; a[o + 14] = z - c * 0.85 * lies; a[o + 15] = 1; }
  }
  done() { for (const s of [...this.sets, this.dark]) s.done(); this.tables[this.turn].needsUpdate = true; this.feet.count = this.spots; this.feet.instanceMatrix.needsUpdate = true; }
  close() { for (const t of [...this.tables, this.wear, this.digits]) t.dispose(); }
}
/** The six shapes, one with each step. */
export function* shapes(): Generator<void, THREE.BufferGeometry[]> { const all: THREE.BufferGeometry[] = []; for (const padded of [true, false]) for (const level of [0, 1, 2]) { all.push(figure(level, padded)); yield; } return all; }
