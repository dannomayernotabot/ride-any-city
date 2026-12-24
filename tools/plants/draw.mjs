// Draws scanned plants flat onto cards: colour, how solid each point is, which way it faces, and how many leaves lie behind each other there.
import { spawnSync } from 'node:child_process';
import { closeSync, openSync, readFileSync, readSync } from 'node:fs';

const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
export const srgb = (c) => Math.round(255 * Math.min(1, Math.max(0, c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)));
/** A picture as four bytes per point, in the size that is asked for. */
export function picture(path, size = 2048, high = size) {
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', path, '-vf', `scale=${size}:${high}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 28 });
  if (r.status) throw new Error(`${path}: ${r.stderr}`);
  return { w: size, h: high, d: r.stdout };
}
/** What covers a scan: colour, slope and, as a picture of its own, where it is solid. */
export function skin(colour, normal, alpha, size = 2048) { return { c: picture(colour, size), n: normal && picture(normal, size), a: alpha && picture(alpha, size) }; }

/** The meshes of a glTF file, as far as `want(material, mesh)` asks for them. Big files are read in pieces. */
export function scan(folder, name, want = () => true) {
  const g = JSON.parse(readFileSync(`${folder}/${name}/${name}.gltf`, 'utf8')), f = openSync(`${folder}/${name}/${name}.bin`, 'r'), out = [];
  const get = (i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType];
    if (!T) throw new Error(`${name}: unknown numbers`);
    const wide = n * T.BYTES_PER_ELEMENT, b = new Uint8Array(a.count * wide);
    if ((v.byteStride ?? wide) !== wide) throw new Error(`${name}: unknown layout`);
    readSync(f, b, 0, b.length, (v.byteOffset ?? 0) + (a.byteOffset ?? 0));
    return new T(b.buffer, 0, a.count * n);
  };
  g.meshes.forEach((m, k) => {
    for (const p of m.primitives) {
      const mat = g.materials[p.material].name;
      if (want(mat, k)) out.push({ mat, mesh: k, pos: get(p.attributes.POSITION), nor: get(p.attributes.NORMAL), uv: get(p.attributes.TEXCOORD_0), idx: get(p.indices) });
    }
  });
  closeSync(f);
  return out;
}
/** Which piece each corner belongs to: corners that triangles connect are one piece. */
export function pieces({ pos, idx }) {
  const up = Int32Array.from({ length: pos.length / 3 }, (_, i) => i), top = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  // Scans split corners where the picture has a seam. Such twins lie in the same spot.
  const twin = new Map();
  for (let i = 0; i < up.length; i++) {
    const k = `${Math.round(pos[i * 3] * 5e3)},${Math.round(pos[i * 3 + 1] * 5e3)},${Math.round(pos[i * 3 + 2] * 5e3)}`, t = twin.get(k);
    if (t === undefined) twin.set(k, i); else up[top(i)] = top(t);
  }
  for (let t = 0; t < idx.length; t += 3) { const a = top(idx[t]); up[top(idx[t + 1])] = a; up[top(idx[t + 2])] = a; }
  return up.map((_, i) => top(i));
}

const S = 4;
export class Card {
  /** w, h: points of the finished card. It shows the rectangle from (x0, y0) to (x1, y1), y upward. */
  constructor(w, h, [x0, y0, x1, y1]) {
    Object.assign(this, { w, h, x0, y0, kx: (w * S) / (x1 - x0), ky: (h * S) / (y1 - y0), W: w * S, H: h * S });
    const n = this.W * this.H;
    this.z = new Float32Array(n).fill(-1e9); this.c = new Float32Array(n * 3); this.n = new Float32Array(n * 3); this.deep = new Uint8Array(n); this.wood = new Uint8Array(n);
  }
  /**
   * Draws triangles. at(i) gives a corner as [x, y, towards the eye], turn(x, y, z) turns a direction the same way.
   * rgb: factors for the colour. wood: it is no leaf. only(i): whether the triangle that begins with this corner is wanted.
   */
  put({ uv, nor, idx }, { c, n, a }, at, turn, { rgb = [1, 1, 1], wood = false, only } = {}) {
    const { W, H, z: Z } = this, P = new Float64Array(9);
    for (let t = 0; t < idx.length; t += 3) {
      if (only && !only(idx[t])) continue;
      for (let k = 0; k < 3; k++) { const p = at(idx[t + k]); P[k * 3] = (p[0] - this.x0) * this.kx; P[k * 3 + 1] = H - (p[1] - this.y0) * this.ky; P[k * 3 + 2] = p[2]; }
      const x0 = Math.max(0, Math.ceil(Math.min(P[0], P[3], P[6]) - 0.5)), x1 = Math.min(W - 1, Math.floor(Math.max(P[0], P[3], P[6]) - 0.5));
      const y0 = Math.max(0, Math.ceil(Math.min(P[1], P[4], P[7]) - 0.5)), y1 = Math.min(H - 1, Math.floor(Math.max(P[1], P[4], P[7]) - 0.5));
      const area = (P[3] - P[0]) * (P[7] - P[1]) - (P[6] - P[0]) * (P[4] - P[1]);
      if (x0 > x1 || y0 > y1 || Math.abs(area) < 1e-9) continue;
      const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2];
      const f = turn(nor[i0 * 3] + nor[i1 * 3] + nor[i2 * 3], nor[i0 * 3 + 1] + nor[i1 * 3 + 1] + nor[i2 * 3 + 1], nor[i0 * 3 + 2] + nor[i1 * 3 + 2] + nor[i2 * 3 + 2]), fl = Math.hypot(...f) || 1, s = f[2] < 0 ? -1 / fl : 1 / fl, N = [f[0] * s, f[1] * s, f[2] * s];
      // The two directions of the picture on this triangle, for the slopes in the scan.
      const du1 = uv[i1 * 2] - uv[i0 * 2], dv1 = uv[i1 * 2 + 1] - uv[i0 * 2 + 1], du2 = uv[i2 * 2] - uv[i0 * 2], dv2 = uv[i2 * 2 + 1] - uv[i0 * 2 + 1], dt = du1 * dv2 - du2 * dv1 || 1e-12;
      const e1 = [(P[3] - P[0]) / this.kx, -(P[4] - P[1]) / this.ky, P[5] - P[2]], e2 = [(P[6] - P[0]) / this.kx, -(P[7] - P[1]) / this.ky, P[8] - P[2]];
      const T = [0, 1, 2].map((k) => (e1[k] * dv2 - e2[k] * dv1) / dt), B = [0, 1, 2].map((k) => (e1[k] * du2 - e2[k] * du1) / dt), Tl = Math.hypot(...T) || 1, Bl = Math.hypot(...B) || 1;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5, b1 = ((px - P[0]) * (P[7] - P[1]) - (P[6] - P[0]) * (py - P[1])) / area, b2 = ((P[3] - P[0]) * (py - P[1]) - (px - P[0]) * (P[4] - P[1])) / area, b0 = 1 - b1 - b2;
        if (b0 < 0 || b1 < 0 || b2 < 0) continue;
        const u = uv[i0 * 2] * b0 + uv[i1 * 2] * b1 + uv[i2 * 2] * b2, v = uv[i0 * 2 + 1] * b0 + uv[i1 * 2 + 1] * b1 + uv[i2 * 2 + 1] * b2;
        const q = ((Math.floor((v - Math.floor(v)) * c.h) % c.h) * c.w + (Math.floor((u - Math.floor(u)) * c.w) % c.w)) * 4;
        if (a && a.d[q] < 110) continue;
        const o = y * W + x, d = P[2] * b0 + P[5] * b1 + P[8] * b2;
        if (this.deep[o] < 255) this.deep[o]++;
        if (d <= Z[o]) continue;
        Z[o] = d; this.wood[o] = +wood;
        for (let k = 0; k < 3; k++) this.c[o * 3 + k] = LIN[c.d[q + k]] * rgb[k];
        const nx = n ? n.d[q] / 127.5 - 1 : 0, ny = n ? n.d[q + 1] / 127.5 - 1 : 0;
        for (let k = 0; k < 3; k++) this.n[o * 3 + k] = N[k] + (T[k] / Tl) * nx - (B[k] / Bl) * ny;
      }
    }
  }
  /** The finished card. c: colour as light, not in steps of a screen. a: solid from 0 to 1. n: slopes. thin: 1 where the sun shines through one leaf, less where many lie behind each other, 0 on wood. */
  done() {
    const { w, h, W } = this, n = w * h, out = { w, h, c: new Float32Array(n * 3), a: new Float32Array(n), n: new Float32Array(n * 2), thin: new Float32Array(n) };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = y * w + x, c = [0, 0, 0], v = [0, 0, 0];
      let m = 0, deep = 0, wood = 0;
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const q = (y * S + j) * W + x * S + i;
        if (this.z[q] < -1e8) continue;
        m++; deep += this.deep[q]; wood += this.wood[q];
        for (let k = 0; k < 3; k++) { c[k] += this.c[q * 3 + k]; v[k] += this.n[q * 3 + k]; }
      }
      out.a[o] = m / S / S;
      if (!m) continue;
      const l = Math.hypot(...v) || 1;
      for (let k = 0; k < 3; k++) out.c[o * 3 + k] = c[k] / m;
      out.n[o * 2] = v[0] / l; out.n[o * 2 + 1] = v[1] / l; out.thin[o] = (1 - wood / m) * Math.max(0.2, 1 / (deep / m) ** 0.7);
    }
    return out;
  }
}
/** Colour grows out over the edges, so that no dark rim appears where the card is drawn small. */
export function bleed(p, rounds = 24) {
  const { w, h } = p, known = Uint8Array.from(p.a, (v) => +(v > 0.12));
  for (let r = 0; r < rounds; r++) {
    const add = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = y * w + x, s = [0, 0, 0, 0, 0, 0];
      if (known[o]) continue;
      let m = 0;
      for (let Y = Math.max(0, y - 1); Y <= Math.min(h - 1, y + 1); Y++) for (let X = Math.max(0, x - 1); X <= Math.min(w - 1, x + 1); X++) {
        const q = Y * w + X;
        if (!known[q]) continue;
        m++; for (let k = 0; k < 3; k++) s[k] += p.c[q * 3 + k];
        s[3] += p.n[q * 2]; s[4] += p.n[q * 2 + 1]; s[5] += p.thin[q];
      }
      if (m) add.push([o, s.map((v) => v / m)]);
    }
    if (!add.length) break;
    for (const [o, s] of add) { known[o] = 1; for (let k = 0; k < 3; k++) p.c[o * 3 + k] = s[k]; p.n[o * 2] = s[3]; p.n[o * 2 + 1] = s[4]; p.thin[o] = s[5]; }
  }
  return p;
}
/** Several cards on one large sheet, and that as two files: colour with what is solid, and slopes with what light shines through. */
export class Sheet {
  constructor(w, h) {
    Object.assign(this, { w, h, c: Buffer.alloc(w * h * 4), n: Buffer.alloc(w * h * 4) });
    for (let i = 0; i < w * h; i++) { this.n[i * 4] = this.n[i * 4 + 1] = 128; this.n[i * 4 + 3] = 255; }
  }
  lay(p, x0, y0) {
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const o = y * p.w + x, q = ((y0 + y) * this.w + x0 + x) * 4;
      for (let k = 0; k < 3; k++) this.c[q + k] = srgb(p.c[o * 3 + k]);
      this.c[q + 3] = Math.round(p.a[o] * 255);
      this.n[q] = Math.round(127.5 + 127 * p.n[o * 2]); this.n[q + 1] = Math.round(127.5 + 127 * p.n[o * 2 + 1]); this.n[q + 2] = Math.round(255 * p.thin[o]);
    }
  }
  save(path) { for (const k of ['c', 'n']) png(`${path}-${k}.png`, this.w, this.h, this[k]); }
}
export function png(path, w, h, d) {
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', path], { input: d });
  if (r.status) throw new Error(String(r.stderr));
}
/** For looking at: the card on grey. */
export function show(path, p) {
  const d = Buffer.alloc(p.w * p.h * 4);
  for (let i = 0; i < p.w * p.h; i++) { for (let k = 0; k < 3; k++) d[i * 4 + k] = srgb(p.c[i * 3 + k] * p.a[i] + 0.35 * (1 - p.a[i])); d[i * 4 + 3] = 255; }
  png(path, p.w, p.h, d);
}
