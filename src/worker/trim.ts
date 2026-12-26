import { hash } from '../shared/geo';
import { BIT, BITS_ACROSS, RISE } from '../shared/types';
import { IRON, PLAIN, SHINGLE, type Surf } from './geom';

// What stands out from the walls: steps, railings, hoods over doors, cornices, awnings, fire escapes, chimneys and tanks.

type V = [number, number, number];
/** A place on a wall: a point on the ground plan, the way along the wall and the way out of it. */
export interface Spot { x: number; z: number; tx: number; tz: number; nx: number; nz: number }

export function flight(rise: number) {
  return treads(Math.max(1, Math.round(rise / .175)));
}
function treads(n: number) {
  const top = n > 2 ? .75 : .42;
  return { n, top, reach: top + (n - 1) * .28 };
}

type Walk = (x: number, z: number) => number;
/** On a bank a height estimate can alternate between a long and a short
 * flight. Find a step count that actually lands on the walk. */
export function stepGround(q: Spot, y: number, ground: number, walk: Walk, limit: number) {
  const foot = (d: number) => walk(q.x + q.nx * d, q.z + q.nz * d);
  if (Math.abs(foot(flight(y - ground).reach) - ground) <= .09) return ground;
  for (let i = 1, n = flight(limit).n; i <= n; i++) {
    const h = foot(treads(i).reach);
    if (y - h > .1 && flight(y - h).n === i) return h;
  }
  return -Infinity;
}

export class Trim {
  /** out takes the faces, bits the boxes and bars, nine numbers each: both ends, half the width, half the height, colour. */
  constructor(private out: Surf, private bits: number[], private walk?: Walk) {}
  /** A flat four-sided face that looks towards n. */
  face(a: V, b: V, c: V, d: V, n: V, rgb: number, kind = PLAIN, u = 0) {
    const s = this.out, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const flip = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0, w = Math.hypot(ux, uz), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const v = (p: V, x: number, y: number) => s.vert(p[0], p[1], p[2], n[0], n[1], n[2], x, y, rgb, kind);
    const i = v(a, u, 0), j = v(b, u + w, 0), k = v(c, u + w, h), l = v(d, u, h);
    if (flip) s.quad(i, l, k, j); else s.quad(i, j, k, l);
  }
  /** A box on a wall: from t0 to t1 along it, y0 to y1 up, o0 to o1 out of it. */
  box(q: Spot, t0: number, t1: number, y0: number, y1: number, o0: number, o1: number, rgb: number) {
    const o = (o0 + o1) / 2, y = (y0 + y1) / 2, x = q.x + q.nx * o, z = q.z + q.nz * o;
    this.bits.push(x + q.tx * t0, y, z + q.tz * t0, x + q.tx * t1, y, z + q.tz * t1, Math.abs(o1 - o0) / 2, Math.abs(y1 - y0) / 2, rgb);
  }
  /** A thin square bar between two points. */
  bar(a: V, b: V, r: number, rgb: number) { this.bits.push(...a, ...b, r, r, rgb); }

  /** Shops and public halls have no garden path to set the landing height. */
  streetSteps(q: Spot, y: number, ground: number, wide: number, rgb: number) {
    // Where the walk meets the door from the side, a flight straight ahead would disappear into the bank.
    const walk = this.walk;
    if (walk && wide < 2 && y - ground > .45) {
      const w = wide / 2, at = (t: number, d: number) => walk(q.x + q.tx*t + q.nx*d, q.z + q.tz*t + q.nz*d);
      for (const s of [-1, 1]) {
        if (Math.abs(at(s*w, .42) - y) > .14 || Math.abs(at(s*w, 1.1) - y) > .16) continue;
        const low = Math.min(at(-s*w, 0), at(-s*w, 1.2), at(0, 1.2));
        this.box(q, -w, w, low - .35, y - .004, 0, 1.2, rgb);
        // Wrap the rail around the drop, leaving the uphill side open.
        const iron = 0x17191b, end = -s * (w - .05);
        this.box(q, end - .024, end + .024, y + .95, y + 1, 0, 1.17, iron);
        this.box(q, -w + .03, w - .03, y + .95, y + 1, 1.13, 1.17, iron);
        for (let i = 0; i <= 8; i++) this.box(q, end - .017, end + .017, y - .01, y + .96, .02 + i*.14, .05 + i*.14, iron);
        const count = Math.ceil((wide - .1) / .14);
        for (let i = 1; i <= count; i++) {
          const t = end * (1 - 2*i/count);
          this.box(q, t - .017, t + .017, y - .01, y + .96, 1.13, 1.17, iron);
        }
        return;
      }
    }
    const foot = walk ? stepGround(q, y, ground, walk, 2.4) : ground;
    this.stoop(q, y, foot === -Infinity ? ground : foot, wide, rgb);
  }
  /** Steps from the street up to a door, with iron railings when there are more than two. Returns how far they reach. */
  stoop(q: Spot, y: number, ground: number, wide: number, rgb: number): number {
    const { n, top, reach } = flight(y - ground), h = (y - ground) / n, w = wide / 2, iron = 0x17191b;
    // The middle of the tread meets the path. Sink both cheeks into the bank.
    let base = ground - .4;
    if (this.walk) for (const d of [0, reach]) for (const t of [-w, 0, w])
      base = Math.min(base, this.walk(q.x + q.tx * t + q.nx * d, q.z + q.tz * t + q.nz * d) - RISE.walk - .15);
    for (let i = 0; i < n; i++) this.box(q, -w, w, base, y - i * h - 0.004, i ? top + (i - 1) * 0.28 : 0, top + i * 0.28, rgb);
    const p = (t: number, yy: number, o: number): V => [q.x + q.tx * t + q.nx * o, yy, q.z + q.tz * t + q.nz * o];
    if (n > 2) for (const s of [-1, 1]) {
      const t = s * (w - 0.05), foot = p(t, ground + 0.95, reach + 0.02), head = p(t, y + 0.95, top - 0.05), wall = p(t, y + 0.95, 0.03);
      if (this.walk && this.walk(foot[0], foot[2]) > ground + .6) continue;
      this.bar(foot, head, 0.022, iron); this.bar(head, wall, 0.022, iron); this.bar(p(t, ground - 0.1, reach + 0.02), [foot[0], foot[1] + 0.12, foot[2]], 0.032, iron);
      for (let i = 0; i < n; i++) for (const e of [0.07, 0.21]) { const o = top + (i - 1) * 0.28 + e; if (o > reach) continue; const f = Math.min(1, Math.max(0, (o - top + 0.05) / (reach + 0.07 - top))); this.bar(p(t, y - (i || 1) * h * (i ? 1 : 0), o), p(t, y + 0.95 - (y - ground) * f, o), 0.008, iron); }
    }
    return reach;
  }
  /** A frame around a door and a little roof over it. */
  hood(q: Spot, y: number, high: number, wide: number, rgb: number, grand: boolean) {
    const w = wide / 2;
    for (const s of [-1, 1]) this.box(q, s > 0 ? w : -w - 0.17, s > 0 ? w + 0.17 : -w, y, y + high, 0, 0.09, rgb);
    this.box(q, -w - 0.2, w + 0.2, y + high, y + high + 0.2, 0, 0.12, rgb);
    this.box(q, -w - 0.27, w + 0.27, y + high + 0.2, y + high + 0.29, 0, grand ? 0.34 : 0.2, rgb);
    if (grand) for (const s of [-1, 1]) this.box(q, s * (w + 0.085) - 0.06, s * (w + 0.085) + 0.06, y + high - 0.12, y + high + 0.2, 0.09, 0.27, rgb);
  }
  /** The ledge along the top of a front, on brackets. more0 and more1 lengthen it at a corner, so that two of them meet. */
  cornice(q: Spot, len: number, top: number, rgb: number, more0: number, more1: number, out: number, brackets: boolean) {
    const k = out / 0.4, line: [number, number][] = [[0, -0.66], [0.07, -0.62], [0.07, -0.36], [0.15, -0.32], [0.33, -0.17], [0.4, -0.15], [0.4, 0.01], [0, 0.05]];
    const p = (t: number, [o, y]: [number, number]): V => { const e = o * k, a = t ? len + (more1 ? e : 0) : more0 ? -e : 0; return [q.x + q.tx * a + q.nx * e, top + y * k, q.z + q.tz * a + q.nz * e]; };
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]], dy = b[1] - a[1], dO = b[0] - a[0], l = Math.hypot(dy, dO), n: V = [(q.nx * dy) / l, -dO / l, (q.nz * dy) / l];
      this.face(p(0, a), p(1, a), p(1, b), p(0, b), n, rgb);
    }
    for (const [t, more] of [[0, more0], [1, more1]]) if (!more) for (const [i, j] of [[1, 2], [4, 6]]) this.face(p(t, [0, line[i][1]]), p(t, line[i]), p(t, line[j]), p(t, [0, line[j][1]]), [q.tx * (t ? 1 : -1), 0, q.tz * (t ? 1 : -1)], rgb);
    if (brackets) { const n = Math.max(2, Math.round(len / 1.3)); for (let i = 0; i <= n; i++) { const t = 0.2 + ((len - 0.4) * i) / n; this.box({ ...q, x: q.x + q.tx * t, z: q.z + q.tz * t }, -0.07, 0.07, top - 0.52 * k, top - 0.17 * k, 0.05, 0.3 * k, rgb); } }
  }
  /** A striped awning over a shop window. */
  awning(q: Spot, wide: number, y: number, rgb: number, plain: boolean, drop: number, hem: number, out = 1.15) {
    const n = plain ? 1 : Math.max(3, Math.round(wide / 0.34)) | 1, w = wide / n, l = Math.hypot(out, drop), p = (t: number, yy: number, o: number): V => [q.x + q.tx * t + q.nx * o, yy, q.z + q.tz * t + q.nz * o];
    for (let i = 0; i < n; i++) {
      const a = -wide / 2 + i * w, b = a + w, c = plain || i % 2 ? rgb : 0xe9e4d6, up: V = [(q.nx * drop) / l, out / l, (q.nz * drop) / l];
      this.face(p(a, y, 0.03), p(b, y, 0.03), p(b, y - drop, out), p(a, y - drop, out), up, c);
      this.face(p(a, y - 0.02, 0.03), p(b, y - 0.02, 0.03), p(b, y - drop - 0.02, out), p(a, y - drop - 0.02, out), [-up[0], -up[1], -up[2]], c);
      this.face(p(a, y - drop, out), p(b, y - drop, out), p(b, y - drop - hem, out), p(a, y - drop - hem, out), [q.nx, 0, q.nz], c);
    }
    for (const s of [-1, 1]) this.bar(p((s * wide) / 2, y - drop, 0.02), p((s * wide) / 2, y - drop, out), 0.014, 0x2a2d30);
  }
  /** A balcony with a wrought-iron railing, which the shader cuts out of three flat faces. */
  balcony(q: Spot, wide: number, y: number, out: number, stone: number) {
    const w = wide / 2, h = 0.98, p = (t: number, yy: number, o: number): V => [q.x + q.tx * t + q.nx * o, yy, q.z + q.tz * t + q.nz * o], o = out - 0.05, black = 0x1b1d1f;
    this.box(q, -w, w, y - 0.16, y, 0, out, stone);
    if (wide > 4) for (let t = -w + 0.5; t < w; t += Math.max(1.4, (wide - 1) / Math.round((wide - 1) / 2.6))) this.box(q, t - 0.09, t + 0.09, y - 0.42, y - 0.16, 0, out * 0.6, stone);
    this.face(p(-w, y, o), p(w, y, o), p(w, y + h, o), p(-w, y + h, o), [q.nx, 0, q.nz], black, IRON);
    for (const s of [-1, 1]) this.face(p(s * w, y, 0), p(s * w, y, o), p(s * w, y + h, o), p(s * w, y + h, 0), [q.tx * s, 0, q.tz * s], black, IRON);
  }
  /** A railing along a quay or a terrace, between two points at its foot. */
  railing(a: V, b: V, rgb: number) {
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, h = 1.02;
    this.face(a, b, [b[0], b[1] + h, b[2]], [a[0], a[1] + h, a[2]], [dz / l, 0, -dx / l], rgb, IRON);
    this.bar(a, [a[0], a[1] + h + 0.04, a[2]], 0.035, rgb);
    this.bar([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.03, rgb);
  }
  /** Iron balconies with ladders between them, as on old New York tenements. */
  escape(q: Spot, wide: number, base: number, fh: number, floors: number) {
    const iron = 0x1c1f21, w = wide / 2, out = 0.95, p = (t: number, y: number, o: number): V => [q.x + q.tx * t + q.nx * o, y, q.z + q.tz * t + q.nz * o];
    for (let f = 1; f < floors; f++) {
      const y = base + f * fh + 0.12;
      this.box(q, -w, w, y - 0.05, y, 0.02, out, iron);
      for (const e of [0.5, 0.95]) { this.bar(p(-w, y + e, out), p(w, y + e, out), 0.016, iron); for (const s of [-1, 1]) this.bar(p(s * w, y + e, 0), p(s * w, y + e, out), 0.016, iron); }
      const n = Math.round(wide / 0.32);
      for (let i = 0; i <= n; i++) this.bar(p(-w + (wide * i) / n, y, out), p(-w + (wide * i) / n, y + 0.95, out), 0.009, iron);
      if (f + 1 < floors) { const s = f % 2 ? 1 : -1, a = p(-s * w * 0.65, y, 0.55), b = p(s * w * 0.55, y + fh, 0.55); for (const o of [-0.22, 0.22]) this.bar([a[0] + q.nx * o, a[1], a[2] + q.nz * o], [b[0] + q.nx * o, b[1], b[2] + q.nz * o], 0.02, iron); for (let i = 1; i < 11; i++) { const c = p(-s * w * 0.65 + (s * w * 1.2 * i) / 11, y + (fh * i) / 11, 0); this.bar([c[0] + q.nx * 0.33, c[1], c[2] + q.nz * 0.33], [c[0] + q.nx * 0.77, c[1], c[2] + q.nz * 0.77], 0.014, iron); } }
    }
  }
  /** A wooden water tank on legs. */
  tank(x: number, z: number, y: number, seed: number) {
    const n = 14, r = 1.5 + hash(Math.floor(seed * 1e6), 3) * 0.5, legs = 2.6, h = 3.1, wood = [0x6b5138, 0x5c4a38, 0x7a6248][Math.floor(seed * 91) % 3], q: Spot = { x, z, tx: 1, tz: 0, nx: 0, nz: 1 };
    const at = (i: number, k: number, yy: number): V => { const a = (i / n) * Math.PI * 2; return [x + Math.cos(a) * r * k, yy, z + Math.sin(a) * r * k]; };
    for (const a of [-1, 1]) for (const b of [-1, 1]) this.bar([x + a * r * 0.66, y, z + b * r * 0.66], [x + a * r * 0.66, y + legs, z + b * r * 0.66], 0.09, 0x3a3532);
    for (const a of [-1, 1]) { this.bar([x - r * 0.66, y + 0.3, z + a * r * 0.66], [x + r * 0.66, y + legs, z + a * r * 0.66], 0.045, 0x3a3532); this.bar([x + a * r * 0.66, y + 0.3, z - r * 0.66], [x + a * r * 0.66, y + legs, z + r * 0.66], 0.045, 0x3a3532); }
    this.box(q, -r, r, y + legs, y + legs + 0.18, -r, r, 0x4a4038);
    for (let i = 0; i < n; i++) {
      const m = ((i + 0.5) / n) * Math.PI * 2, o: V = [Math.cos(m), 0, Math.sin(m)], b = y + legs + 0.18, dark = i % 2 ? wood : wood - 0x060504;
      this.face(at(i, 1, b), at(i + 1, 1, b), at(i + 1, 0.94, b + h), at(i, 0.94, b + h), o, dark);
      for (const e of [0.12, 0.42, 0.76]) this.face(at(i, 1.012 - e * 0.05, b + h * e), at(i + 1, 1.012 - e * 0.05, b + h * e), at(i + 1, 1.012 - e * 0.05, b + h * e + 0.05), at(i, 1.012 - e * 0.05, b + h * e + 0.05), o, 0x2c2a28);
      const s = this.out, c = [at(i, 1.08, b + h - 0.05), at(i + 1, 1.08, b + h - 0.05)], N: V = [o[0] * 0.5, 0.86, o[2] * 0.5], v = [s.vert(...c[0], ...N, 0, 0, 0x55504a, SHINGLE), s.vert(...c[1], ...N, 1, 0, 0x55504a, SHINGLE), s.vert(x, b + h + 1.05, z, 0, 1, 0, 0.5, 1.6, 0x55504a, SHINGLE)];
      s.tri(v[0], v[2], v[1]);
    }
  }
}

/** Sorts the boxes of a tile into blocks, those with thin bars after all others. */
export function sortBits(bits: number[], size: number): { bits: Float32Array; bitStarts: Uint32Array } {
  const n = BITS_ACROSS * BITS_ACROSS, count = bits.length / BIT, bitStarts = new Uint32Array(n * 2 + 1), slot = new Uint16Array(count), out = new Float32Array(bits.length);
  const at = (v: number) => Math.min(BITS_ACROSS - 1, Math.max(0, Math.floor((v / size) * BITS_ACROSS)));
  for (let i = 0; i < count; i++) {
    const o = i * BIT, thin = Math.max(bits[o + 6], bits[o + 7]) < 0.035 ? 1 : 0;
    slot[i] = thin * n + at((bits[o] + bits[o + 3]) / 2) * BITS_ACROSS + at((bits[o + 2] + bits[o + 5]) / 2);
    bitStarts[slot[i] + 1]++;
  }
  for (let i = 0; i < n * 2; i++) bitStarts[i + 1] += bitStarts[i];
  const next = bitStarts.slice();
  for (let i = 0; i < count; i++) { const to = next[slot[i]]++ * BIT; for (let k = 0; k < BIT; k++) out[to + k] = bits[i * BIT + k]; }
  return { bits: out, bitStarts };
}
