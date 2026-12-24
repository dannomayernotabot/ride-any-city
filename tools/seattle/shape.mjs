// Small geometry for the streets of Seattle. Points are [x, z] in metres from the corner of a map square: x to the east, z to the south.

export const N = 16384, mx = (lon) => ((lon + 180) / 360) * N;
export const my = (lat) => { const s = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N; };
/** How many metres a map square is wide in the middle of Seattle. */
export const SIZE = (40075016.68557849 * Math.cos((47.61 * Math.PI) / 180)) / N;
export const FOOT = 0.3048, INCH = 0.0254;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
export const long = (p) => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };
export const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
export const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

/** Straight pieces in boxes, to find those near a spot. A piece is {ax, az, bx, bz, dx, dz, l, ...}. */
export class Near {
  cells = new Map();
  constructor(c = 8) { this.c = c; }
  id(i, j) { return (i + 4096) * 16384 + j + 4096; }
  add(e, pad = 0) {
    const c = this.c;
    for (let i = Math.floor((Math.min(e.ax, e.bx) - pad) / c); i <= Math.floor((Math.max(e.ax, e.bx) + pad) / c); i++) for (let j = Math.floor((Math.min(e.az, e.bz) - pad) / c); j <= Math.floor((Math.max(e.az, e.bz) + pad) / c); j++) {
      const k = this.id(i, j), a = this.cells.get(k);
      if (a) a.push(e); else this.cells.set(k, [e]);
    }
  }
  /** Everything whose padded box covers the spot. */
  at(x, z) { return this.cells.get(this.id(Math.floor(x / this.c), Math.floor(z / this.c))) ?? []; }
  /** Everything within r, each piece once. */
  around(x, z, r) {
    const out = new Set(), c = this.c;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) for (const e of this.cells.get(this.id(i, j)) ?? []) out.add(e);
    return out;
  }
}
export const piece = (a, b, more = {}) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { ax: a[0], az: a[1], bx: b[0], bz: b[1], dx: (b[0] - a[0]) / (l || 1), dz: (b[1] - a[1]) / (l || 1), l, ...more }; };
/** How far along a piece (not beyond its ends) and how far to the right of it a spot lies, and the distance. */
export function off(e, x, z) {
  const wx = x - e.ax, wz = z - e.az, t = wx * e.dx + wz * e.dz, o = wz * e.dx - wx * e.dz, over = t < 0 ? -t : t > e.l ? t - e.l : 0;
  return { t: clamp(t, 0, e.l), o, over, d: over ? Math.hypot(over, o) : Math.abs(o) };
}

/** Joins lines that end where others begin. Where several meet, the straightest way goes on. */
export function chain(lines, eps = 0.06) {
  const L = lines.filter((p) => p.length > 1 && long(p) > 1e-3), ends = new Map(), q = 1 / eps, key = (i, j) => i * 1e7 + j;
  const put = (p, n, e) => { const k = key(Math.round(p[0] * q), Math.round(p[1] * q)), a = ends.get(k); if (a) a.push([n, e]); else ends.set(k, [[n, e]]); };
  L.forEach((p, n) => { put(p[0], n, 0); put(p.at(-1), n, 1); });
  const used = new Uint8Array(L.length), out = [];
  const next = (p, from) => {
    const [x, z] = p.at(-1), a = p.at(-2), l = Math.hypot(x - a[0], z - a[1]) || 1, i = Math.round(x * q), j = Math.round(z * q);
    let best = null, most = -0.35;
    for (let u = i - 1; u <= i + 1; u++) for (let v = j - 1; v <= j + 1; v++) for (const [n, e] of ends.get(key(u, v)) ?? []) {
      if (used[n] || n === from) continue;
      const o = L[n], s = e ? o.at(-1) : o[0], t = e ? o.at(-2) : o[1], m = Math.hypot(t[0] - s[0], t[1] - s[1]) || 1;
      if (Math.hypot(s[0] - x, s[1] - z) > eps * 1.5) continue;
      const c = ((t[0] - s[0]) * (x - a[0]) + (t[1] - s[1]) * (z - a[1])) / l / m;
      if (c > most) { most = c; best = [n, e]; }
    }
    return best;
  };
  const grow = (p) => { for (let k = 0; k < 20000; k++) { const b = next(p); if (!b) return; used[b[0]] = 1; const o = b[1] ? [...L[b[0]]].reverse() : L[b[0]]; for (let i = 1; i < o.length; i++) p.push(o[i]); } };
  for (let n = 0; n < L.length; n++) if (!used[n]) { used[n] = 1; const p = [...L[n]]; grow(p); p.reverse(); grow(p); out.push(p); }
  return out;
}
export const closed = (p, eps = 0.25) => p.length > 3 && Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < eps;

/** Leaves out points that lie less than eps beside the line between their neighbours. keep(i) says which must stay. */
export function thin(p, eps, keep) {
  if (p.length < 3) return p;
  const on = new Uint8Array(p.length), todo = [];
  on[0] = on[p.length - 1] = 1;
  let from = 0;
  for (let i = 1; i < p.length; i++) if (i === p.length - 1 || keep?.(i)) { on[i] = 1; todo.push([from, i]); from = i; }
  while (todo.length) {
    const [a, b] = todo.pop();
    if (b - a < 2) continue;
    const [ax, az] = p[a], dx = p[b][0] - ax, dz = p[b][1] - az, l = dx * dx + dz * dz;
    let far = eps * eps, at = -1;
    for (let i = a + 1; i < b; i++) { const wx = p[i][0] - ax, wz = p[i][1] - az, t = l ? clamp((wx * dx + wz * dz) / l, 0, 1) : 0, d = (wx - dx * t) ** 2 + (wz - dz * t) ** 2; if (d > far) { far = d; at = i; } }
    if (at > 0) { on[at] = 1; todo.push([a, at], [at, b]); }
  }
  return p.filter((_, i) => on[i]);
}
export function thinRing(p, eps, keep) {
  if (p.length < 4) return p;
  // A ring begins at its farthest point, which is surely a corner.
  let k = 0, far = -1;
  for (let i = 0; i < p.length; i++) { const d = (p[i][0] - p[0][0]) ** 2 + (p[i][1] - p[0][1]) ** 2; if (d > far) { far = d; k = i; } }
  const r = [...p.slice(k), ...p.slice(0, k), p[k]], half = r.findIndex((q) => q === p[0]);
  const out = thin(r, eps, (i) => i === half || !!keep?.(r[i]));
  out.pop();
  return out;
}

/**
 * The areas where a field is below zero, as rings with x, z in metres; f(i, j) gives the field at a knot. Only knots i0..i1, j0..j1 are looked at, and what
 * goes on beyond is cut off straight there. Outer rings and holes run in opposite directions.
 */
export function rings(f, i0, j0, i1, j1, step, eps) {
  const w = i1 - i0 + 3, get = (i, j) => (i < i0 || j < j0 || i > i1 || j > j1 ? 1 : f(i, j));
  const next = new Map(), pts = new Map();
  // The point where the line crosses an edge between two knots. Beyond the border it lies on the border itself.
  const edge = (i, j, across) => {
    const id = ((j - j0 + 1) * w + (i - i0 + 1)) * 2 + (across ? 1 : 0);
    if (!pts.has(id)) {
      const a = get(i, j), b = across ? get(i + 1, j) : get(i, j + 1), out = i < i0 || j < j0 || (across ? i + 1 > i1 : j + 1 > j1);
      const t = out ? (i < i0 || j < j0 ? 1 : 0) : clamp(a / (a - b), 0.001, 0.999);
      const x = across ? i + t : i, z = across ? j : j + t;
      pts.set(id, [x * step, z * step]);
    }
    return id;
  };
  for (let j = j0 - 1; j <= j1; j++) for (let i = i0 - 1; i <= i1; i++) {
    const a = get(i, j), b = get(i + 1, j), c = get(i + 1, j + 1), d = get(i, j + 1), m = (a < 0 ? 1 : 0) | (b < 0 ? 2 : 0) | (c < 0 ? 4 : 0) | (d < 0 ? 8 : 0);
    if (!m || m === 15) continue;
    const T = () => edge(i, j, true), R = () => edge(i + 1, j, false), B = () => edge(i, j + 1, true), L = () => edge(i, j, false);
    const go = (p, q) => { const o = next.get(p); if (o === undefined) next.set(p, q); else next.set(p, Array.isArray(o) ? [...o, q] : [o, q]); };
    switch (m) {
      case 1: go(T(), L()); break; case 2: go(R(), T()); break; case 3: go(R(), L()); break; case 4: go(B(), R()); break;
      case 5: if (a + b + c + d < 0) { go(T(), R()); go(B(), L()); } else { go(T(), L()); go(B(), R()); } break;
      case 6: go(B(), T()); break; case 7: go(B(), L()); break; case 8: go(L(), B()); break; case 9: go(T(), B()); break;
      case 10: if (a + b + c + d < 0) { go(L(), T()); go(R(), B()); } else { go(R(), T()); go(L(), B()); } break;
      case 11: go(R(), B()); break; case 12: go(L(), R()); break; case 13: go(T(), R()); break; case 14: go(L(), T()); break;
    }
  }
  const out = [], X0 = i0 * step, Z0 = j0 * step, X1 = i1 * step, Z1 = j1 * step, rim = (p) => p[0] <= X0 || p[1] <= Z0 || p[0] >= X1 || p[1] >= Z1;
  while (next.size) {
    const [from] = next.keys(), ring = [];
    let at = from;
    for (;;) {
      const to = next.get(at);
      if (to === undefined) break;
      let q = to;
      if (Array.isArray(to)) { q = to.pop(); if (to.length === 1) next.set(at, to[0]); } else next.delete(at);
      const p = pts.get(at);
      if (!ring.length || Math.hypot(ring.at(-1)[0] - p[0], ring.at(-1)[1] - p[1]) > 1e-6) ring.push(p);
      at = q;
      if (at === from) break;
    }
    if (ring.length < 3) continue;
    // Where the line meets the border of the window it must stay exactly as it is, or the neighbour would not fit.
    const n = ring.length, hold = new Set(ring.filter((p, i) => { const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n]; return rim(p) && !(rim(a) && rim(b) && Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) < 1e-9); }));
    const r = thinRing(ring, eps, (p) => hold.has(p));
    if (r.length > 2 && Math.abs(area(r)) > 0.02) out.push(r);
  }
  return out;
}
