// The ground of the streets: where the roadway ends, where people walk, where the grass between them grows.
// Everything comes from one field: how far each spot lies outside (above 0) or inside (below 0) of the roadway. Where the city has drawn the kerb the field follows the
// drawing, elsewhere the width that the city has written down for the street.
import { area, chain, clamp, closed, FOOT, INCH, inside, long, med, Near, off, piece, rings, SIZE, smooth, thin } from './shape.mjs';

/** Knots of the field across a square, windows across a square, and knots beyond its border. */
const ACROSS = 4096, WINDOWS = 16, PAD = 48, STEP = SIZE / ACROSS, W = ACROSS + 2 * PAD + 1;
/** Width of a street in feet, by class, where the city does not say. */
const WIDE = { 0: 25, 1: 44, 2: 40, 3: 36, 4: 36, 5: 40 };

export class Field {
  a = new Float32Array(W * W).fill(9);
  get(i, j) { return this.a[(j + PAD) * W + i + PAD]; }
  at(x, z) {
    const u = clamp(x / STEP + PAD, 0, W - 1.001), v = clamp(z / STEP + PAD, 0, W - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * W + i, f = this.a;
    return (f[o] * (1 - a) + f[o + 1] * a) * (1 - b) + (f[o + W] * (1 - a) + f[o + W + 1] * a) * b;
  }
  /** Which way it grows fastest. */
  slope(x, z) { const e = 0.5, gx = this.at(x + e, z) - this.at(x - e, z), gz = this.at(x, z + e) - this.at(x, z - e), l = Math.hypot(gx, gz); return l > 0.25 ? [gx / l, gz / l] : [0, 0]; }
  /** Calls fn(index, x, z) for every knot in a box. */
  each(x0, z0, x1, z1, fn) {
    const i0 = Math.max(-PAD, Math.floor(x0 / STEP)), i1 = Math.min(ACROSS + PAD, Math.ceil(x1 / STEP)), j0 = Math.max(-PAD, Math.floor(z0 / STEP)), j1 = Math.min(ACROSS + PAD, Math.ceil(z1 / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn((j + PAD) * W + i + PAD, i * STEP, j * STEP);
  }
}

/** A block of a street: its middle line, and how far the kerb is from it on both sides, every two metres. */
class Block {
  constructor(a, p, spans) {
    this.a = a; this.p = p; this.len = long(p); this.rank = +a.ARTCLASS || 0; this.rank = this.rank > 4 ? 4 : this.rank ? 4 - this.rank : 0; // 1 is the largest for the city, 3 for us
    this.half = ((+a.SURFACEWIDTH || WIDE[+a.ARTCLASS || 0]) * FOOT) / 2;
    this.e = []; let s = 0;
    for (let i = 1; i < p.length; i++) { const e = piece(p[i - 1], p[i], { s, me: this }); if (e.l > 1e-3) { this.e.push(e); s += e.l; } }
    this.n = Math.max(2, Math.ceil(this.len / 2) + 1);
    this.w = [new Float32Array(this.n).fill(NaN), new Float32Array(this.n).fill(NaN)];
    // Where the map has a bridge going the same way, the street is up there and not here.
    this.gone = new Uint8Array(this.n);
    for (let k = 0; k < this.n; k++) { const q = this.spot((k / (this.n - 1)) * this.len); for (const b of spans) for (const e of b) if (Math.abs(e.dx * q.dx + e.dz * q.dz) > 0.85) { const o = off(e, q.x, q.z); if (!o.over && o.d < Math.max(7, e.half)) this.gone[k] = 1; } }
  }
  spot(s) { let i = 0; while (i < this.e.length - 1 && this.e[i].s + this.e[i].l < s) i++; const e = this.e[i], t = s - e.s; return { x: e.ax + e.dx * t, z: e.az + e.dz * t, dx: e.dx, dz: e.dz }; }
  /** The distance from its kerb, looking at one straight piece only. */
  quick(n, x, z) {
    const e = this.e[n], wx = x - e.ax, wz = z - e.az, t0 = wx * e.dx + wz * e.dz, o = wz * e.dx - wx * e.dz, t = t0 < 0 ? 0 : t0 > e.l ? e.l : t0, over = Math.abs(t0 - t);
    const k = ((e.s + t) / this.len) * (this.n - 1), i = Math.max(0, Math.min(this.n - 2, Math.floor(k))), w = this.w[o > 0 ? 1 : 0];
    if (this.gone[i] && this.gone[i + 1]) return 99;
    const half = w[i] + (w[i + 1] - w[i]) * (k - i);
    return over ? Math.hypot(o, (t ? n === this.e.length - 1 : n === 0) ? over * 1.5 : over) - half : Math.abs(o) - half;
  }
  /** The distance from its kerb, how far along it is, and how far beyond its end. */
  from(x, z) {
    let best = null, e = null;
    for (const q of this.e) { const o = off(q, x, z); if (!best || o.d < best.d - 1e-9) { best = o; e = q; } }
    const s = e.s + best.t; if (Number.isNaN(this.w[0][0])) return { g: best.d - this.half, s, beyond: best.over, o: best.o };
    const k = clamp((s / this.len) * (this.n - 1), 0, this.n - 1), i = Math.min(this.n - 2, Math.floor(k)), w = this.w[best.o > 0 ? 1 : 0];
    const end = best.over && ((e === this.e[0] && best.t === 0) || (e === this.e.at(-1) && best.t === e.l)), beyond = end ? best.over : 0;
    if (this.gone[i] && this.gone[i + 1]) return { g: 99, s, beyond };
    const half = w[i] + (w[i + 1] - w[i]) * (k - i);
    return { g: end ? Math.hypot(best.o, best.over * 1.5) - half : best.d - half, s, beyond, o: best.o };
  }
}

/** Finds the kerbs beside a block with straight looks to the left and to the right. */
function widths(b, kerbs, beside) {
  const reach = Math.max(b.half + 3.4, b.half * 1.35);
  for (let k = 0; k < b.n; k++) {
    const q = b.spot((k / (b.n - 1)) * b.len), seen = [[], []];
    for (const e of kerbs.around(q.x, q.z, reach)) {
      if (Math.abs(e.dx * q.dx + e.dz * q.dz) < 0.9) continue;
      // Where the look to the side meets the line of the kerb.
      const det = e.dx * q.dx + e.dz * q.dz, wx = e.ax - q.x, wz = e.az - q.z, t = -(wx * q.dx + wz * q.dz) / det;
      if (t < -0.05 || t > e.l + 0.05) continue;
      const o = (wz + e.dz * t) * q.dx - (wx + e.dx * t) * q.dz, m = Math.abs(o);
      if (m > 1.6 && m < reach) seen[o > 0 ? 1 : 0].push(m);
    }
    for (const s of [0, 1]) {
      const fit = seen[s].filter((m) => Math.abs(m - b.half) < 2.5), wide = seen[s].filter((m) => m > b.half * 0.55);
      if (fit.length) b.w[s][k] = Math.max(...fit); else if (wide.length) b.w[s][k] = wide.reduce((x, m) => (Math.abs(m - b.half) < Math.abs(x - b.half) ? m : x));
    }
  }
  const raw = b.w.map((w) => w.slice()), mid = raw.map((w) => { const v = [...w].filter((x) => x === x); return v.length > Math.max(1, b.n * 0.2) ? med(v) : NaN; });
  for (const s of [0, 1]) {
    const w = b.w[s], r = raw[s];
    for (let k = 0; k < b.n; k++) if (r[k] === r[k]) { const v = []; for (let i = Math.max(0, k - 2); i <= Math.min(b.n - 1, k + 2); i++) if (r[i] === r[i]) v.push(r[i]); w[k] = med(v); }
    const else_ = mid[s] === mid[s] ? mid[s] : mid[1 - s] === mid[1 - s] ? clamp(2 * b.half - mid[1 - s], b.half * 0.7, b.half * 1.3) : beside[s] && Math.abs(beside[s] - b.half) > 1.3 ? beside[s] : b.half;
    // Small gaps are filled from both ends, large ones with what is usual for this side.
    for (let k = 0; k < b.n; k++) if (w[k] !== w[k]) {
      let e = k; while (e < b.n && w[e] !== w[e]) e++;
      const l = k ? w[k - 1] : NaN, h = e < b.n ? w[e] : NaN;
      for (let i = k; i < e; i++) { const near = Math.min(l === l ? i - k + 1 : 99, h === h ? e - i : 99), v = l === l && h === h ? l + ((h - l) * (i - k + 1)) / (e - k + 1) : l === l ? l : h; w[i] = v === v && (e - k < 12 || near < 6) ? v : else_; }
      k = e;
    }
  }
}

const GREEN = new Set(['LSCP', 'SWALE', 'GRAVEL', 'UND', '']), BARE = new Set(['UIMPRV', 'NONE', '', 'UND']);

export function ground(get, spans, out) {
  const up = spans.filter((b) => !b.tunnel).map((b) => b.p.slice(1).map((q, i) => piece(b.p[i], q, { half: b.half })));
  const blocks = get('streets').filter(({ a, p }) => p[0]?.length > 1 && long(p[0]) > 1 && !/PLANNED|OUTSVC|UNDER/.test(a.STATUS ?? '') && !/TRL|PATH|PARK/.test(a.PVMTCATEGORY ?? '') && (+a.SURFACEWIDTH > 0 || (a.SURFACETYPE_1 && +a.ARTCLASS))).map(({ a, p }) => new Block(a, p[0], up)).filter((b) => b.gone.some((v) => !v));

  // Lines that may be kerbs: unnamed ones of the drawing, and those of the map of gutters where nothing is drawn.
  const drawn = chain(get('paint-0-VerticalElements').filter(({ a }) => !a.Type && !a.BlockType).flatMap((o) => o.p)), gutter = chain(get('gutters').filter(({ a }) => a.DCH_FEATYPE_TEXT === 'Curb').flatMap((o) => o.p), 0.3);
  const lines = new Near(10);
  for (const p of drawn) if (long(p) > 3) for (let i = 1; i < p.length; i++) lines.add(piece(p[i - 1], p[i]));
  const plain = new Near(10);
  for (const p of gutter) for (let i = 1; i < p.length; i++) plain.add(piece(p[i - 1], p[i]));
  const lanes = new Map();
  for (const { a, p } of get('sidewalks')) if (!BARE.has(a.SURFTYPE ?? '') && p[0]?.length > 1) { const k = +a.SEGKEY, l = lanes.get(k); if (l) l.push([a, p[0]]); else lanes.set(k, [[a, p[0]]]); }
  for (const b of blocks) {
    // How far the kerb must be if the sidewalks are where the city says. This is only right to a metre, but the width written down for a street can be quite wrong.
    const beside = [[], []];
    for (const [a, p] of lanes.get(+b.a.COMPKEY) ?? []) for (let i = 1; i < p.length; i++) { const q = b.from((p[i - 1][0] + p[i][0]) / 2, (p[i - 1][1] + p[i][1]) / 2); if (!q.beyond && q.o) beside[q.o > 0 ? 1 : 0].push(Math.abs(q.o) - ((+a.FILLERWID || 0) + (+a.SW_WIDTH || 72) / 2) * INCH); }
    // The drawing is exact to a hand's breadth, the map of gutters to a metre. So that is only asked where the drawing shows nothing.
    widths(b, { around: (x, z, r) => { const l = lines.around(x, z, r); return l.size ? l : plain.around(x, z, r); } }, beside.map((v) => (v.length && med(v) > 2.2 ? med(v) : 0)));
  }

  // First guess: all streets together, with round corners where they meet.
  const F = new Field();
  for (const b of blocks) for (const [n, e] of b.e.entries()) {
    const r = Math.max(...b.w.map((w) => Math.max(...w))) + 13;
    F.each(Math.min(e.ax, e.bx) - r, Math.min(e.az, e.bz) - r, Math.max(e.ax, e.bx) + r, Math.max(e.az, e.bz) + r, (o, x, z) => {
      if (Math.abs((z - e.az) * e.dx - (x - e.ax) * e.dz) > r) return;
      const t = (x - e.ax) * e.dx + (z - e.az) * e.dz;
      if (t < -r || t > e.l + r) return;
      const g = b.quick(n, x, z);
      if (g < F.a[o]) F.a[o] = g;
    });
  }
  const nodes = new Map();
  for (const b of blocks) for (const [q, s] of [[b.p[0], 0], [b.p.at(-1), 1]]) { const k = `${Math.round(q[0])},${Math.round(q[1])}`, n = nodes.get(k); if (n) n.b.push([b, s]); else nodes.set(k, { x: q[0], z: q[1], b: [[b, s]] }); }
  for (const n of nodes.values()) for (let i = 0; i < n.b.length; i++) for (let j = i + 1; j < n.b.length; j++) {
    const [[a, s], [b, t]] = [n.b[i], n.b[j]], u = a.spot(s ? a.len - 1 : 1), v = b.spot(t ? b.len - 1 : 1), c = (u.dx * v.dx + u.dz * v.dz) * (s === t ? 1 : -1);
    // Two pieces of one street going on, or two lanes that part, have no corner between them.
    if (Math.abs(c) > 0.82) continue;
    const r = (a.rank && b.rank ? 7 : a.rank || b.rank ? 6 : 4.8) * smooth(0.82, 0.5, Math.abs(c)) , R = Math.max(a.half, b.half) * 1.5 + r + 4;
    if (r < 1) continue;
    F.each(n.x - R, n.z - R, n.x + R, n.z + R, (o, x, z) => { if (F.a[o] <= 0 || F.a[o] >= r) return; const g = a.from(x, z).g, h = b.from(x, z).g; if (g > 0 && h > 0 && g < r && h < r) { const f = r - Math.hypot(r - g, r - h); if (f < F.a[o]) F.a[o] = f; } });
  }

  // Which lines are the edge of the roadway, and on which side of them it lies.
  const kerbs = [], isles = [];
  const judge = (p, sure) => {
    let run = [], good = 0, turn = 0, len = 0;
    // Letters beside the kerb are long lines too, but they do not get anywhere.
    const end = () => { if (run.length > 1 && good > 3 && good > len * 0.5) { const xs = run.map((q) => q[0]), zs = run.map((q) => q[1]), wide = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)); if (wide > 4 && wide > len * 0.3) kerbs.push({ p: run, right: turn > 0 ? 1 : -1, sure }); } run = []; good = turn = len = 0; };
    for (let i = 1; i < p.length; i++) {
      const e = piece(p[i - 1], p[i]), n = Math.max(1, Math.ceil(e.l / 1.2));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * e.l, b = ((k + 1) / n) * e.l, x = e.ax + (e.dx * (a + b)) / 2, z = e.az + (e.dz * (a + b)) / 2, v = F.at(x, z);
        if (Math.abs(v) > (sure ? 4.2 : 3)) { end(); continue; }
        const [gx, gz] = F.slope(x, z), c = -gx * e.dz + gz * e.dx;
        if (!run.length) run.push([e.ax + e.dx * a, e.az + e.dz * a]);
        if (k === n - 1) run.push(p[i]); else if (k === 0 || run.length) run.push([e.ax + e.dx * b, e.az + e.dz * b]);
        len += b - a;
        if (Math.abs(v) < 2.8 && Math.abs(c) > 0.55) { good += b - a; turn += Math.sign(c) * (b - a); }
      }
    }
    end();
  };
  for (const p of drawn) {
    if (closed(p)) {
      const a = Math.abs(area(p)), q = thin(p, 0.03), within = p.filter(([x, z]) => F.at(x, z) < -0.35).length / p.length, thick = (2 * a) / long(p);
      // Boxes with four corners are zones of buses and the like. A traffic island has round or pointed ends.
      if (a > 0.6 && a < 4000 && within > 0.75) { if (q.length > 6 && thick > 0.12) isles.push(q.slice(0, -1)); continue; }
    }
    if (long(p) > 3) judge(p, true);
  }
  for (const { a, p } of get('paint-0-VerticalElements')) if (/Median Island|Traffic Circle/.test(`${a.Type} ${a.BlockType}`)) for (const q of chain(p)) if (closed(q, 0.6) && Math.abs(area(q)) > 0.6) isles.push(thin(q, 0.03).slice(0, -1));
  const lay = (list, reach) => {
    for (const { p, right } of list) for (let i = 1; i < p.length; i++) {
      const e = piece(p[i - 1], p[i]);
      if (e.l < 1e-4) continue;
      F.each(Math.min(e.ax, e.bx) - reach, Math.min(e.az, e.bz) - reach, Math.max(e.ax, e.bx) + reach, Math.max(e.az, e.bz) + reach, (o, x, z) => {
        const q = off(e, x, z);
        // Beyond the end of a kerb nobody knows.
        if (q.d > reach || (q.over > 0.8 && (q.t === 0 ? i === 1 : i === p.length - 1))) return;
        if (q.d < near[o] - 1e-5 || (q.d < near[o] + 1e-5 && Math.abs(q.o) > Math.abs(side[o]))) { near[o] = q.d; side[o] = q.o * right; }
      });
    }
  };
  const near = new Float32Array(W * W).fill(99), side = new Float32Array(W * W);
  // Often both the front and the back of a kerbstone are drawn. Only the front counts.
  const twins = new Near(4), single = [];
  kerbs.forEach((k, n) => { for (let i = 1; i < k.p.length; i++) twins.add(piece(k.p[i - 1], k.p[i], { n, right: k.right }), 1); });
  kerbs.forEach((k, n) => {
    let run = [];
    const end = () => { if (run.length > 1) single.push({ ...k, p: run }); run = []; };
    for (let i = 1; i < k.p.length; i++) {
      const e = piece(k.p[i - 1], k.p[i]), parts = Math.max(1, Math.ceil(e.l / 1.5));
      for (let j = 0; j < parts; j++) {
        const at = (t) => [e.ax + e.dx * e.l * t, e.az + e.dz * e.l * t], [x, z] = at((j + 0.5) / parts);
        const behind = twins.at(x, z).some((q) => { if (q.n === n || q.right * (q.dx * e.dx + q.dz * e.dz) * k.right < 0.9) return false; const o = off(q, x, z); return !o.over && o.d < 1 && (o.d < 0.02 ? q.n < n : o.o * q.right > 0); });
        if (behind) end(); else { if (!run.length) run.push(at(j / parts)); run.push(j === parts - 1 ? k.p[i] : at((j + 1) / parts)); }
      }
    }
    end();
  });
  kerbs.length = 0; kerbs.push(...single);
  lay(kerbs, 2.6);
  const firm = near.slice(), first = kerbs.length;
  for (const p of gutter) {
    // Only the parts that the drawing does not have.
    let run = [];
    const end = () => { if (run.length > 1 && long(run) > 3) judge(run, false); run = []; };
    for (let i = 1; i < p.length; i++) { const e = piece(p[i - 1], p[i]), n = Math.max(1, Math.ceil(e.l / 2)); for (let k = i > 1 ? 1 : 0; k <= n; k++) { const x = e.ax + (e.dx * e.l * k) / n, z = e.az + (e.dz * e.l * k) / n, u = Math.round(x / STEP) + PAD, v = Math.round(z / STEP) + PAD; if (u < 0 || v < 0 || u >= W || v >= W || firm[v * W + u] < 2.6) end(); else run.push([x, z]); } }
    end();
  }
  lay(kerbs.slice(first), 2.6);
  for (let o = 0; o < F.a.length; o++) if (near[o] < 2.6) { const d = side[o] < 0 ? -near[o] : near[o]; F.a[o] = d + (F.a[o] - d) * smooth(1.5, 2.6, near[o]); }

  // Only what a street leads to is roadway.
  const on = new Uint8Array(W * W), todo = [];
  for (const b of blocks) for (let k = 0; k < b.n; k++) if (!b.gone[k]) { const q = b.spot((k / (b.n - 1)) * b.len), i = Math.round(q.x / STEP) + PAD, j = Math.round(q.z / STEP) + PAD, o = j * W + i; if (i > 0 && j > 0 && i < W - 1 && j < W - 1 && F.a[o] < 0 && !on[o]) { on[o] = 1; todo.push(o); } }
  while (todo.length) { const o = todo.pop(), i = o % W; for (const q of [i > 0 ? o - 1 : -1, i < W - 1 ? o + 1 : -1, o - W, o + W]) if (q >= 0 && q < on.length && !on[q] && F.a[q] < 0) { on[q] = 1; todo.push(q); } }
  for (let o = 0; o < on.length; o++) if (F.a[o] < 0 && !on[o]) F.a[o] = 0.4;

  // Slivers between two lines that lie side by side are neither road nor pavement: they become what is around them.
  for (let again = 0; again < 2; again++) for (const r of rings((i, j) => F.get(i, j), 0, 0, ACROSS, ACROSS, STEP, 0.05)) {
    const a = area(r), l = long([...r, r[0]]);
    if (Math.abs(a) > 260 || (2 * Math.abs(a)) / l > 1.1) continue;
    const xs = r.map((q) => q[0]), zs = r.map((q) => q[1]);
    F.each(Math.min(...xs) - 1, Math.min(...zs) - 1, Math.max(...xs) + 1, Math.max(...zs) + 1, (o, x, z) => { if (F.a[o] < 0 === a > 0 && inside(r, x, z)) F.a[o] = a > 0 ? 0.3 : -0.3; });
  }

  // Sidewalks. The city's line runs along their middle, but not exactly: it is moved so that the strip between it and the kerb is as wide as the city says.
  const byKey = new Map(), walks = [], unpaved = [];
  for (const b of blocks) byKey.set(+b.a.COMPKEY, b);
  for (const { a, p } of get('sidewalks')) {
    if (!p[0] || p[0].length < 2 || long(p[0]) < 2) continue;
    const none = BARE.has(a.SURFTYPE ?? ''), wide = clamp((+a.SW_WIDTH || 72) * INCH, 0.9, 7), fill = clamp((+a.FILLERWID || 0) * INCH, 0, 14), l = { a, w: wide, fill, p: p[0], e: [], none, curb: a.CURBTYPE ?? '' };
    if (none) { unpaved.push(l); continue; }
    const mid = byKey.get(+a.SEGKEY), c = p[0][p[0].length >> 1], b = mid ?? blocks.reduce((x, y) => { const d = y.from(...c).g; return !x || d < x[1] ? [y, d] : x; }, null)?.[0];
    if (!b) continue;
    // On which side of the line is the street?
    const m = l.p.length >> 1, e0 = piece(l.p[m - 1], l.p[m]), q = b.spot(clamp(b.from((e0.ax + e0.bx) / 2, (e0.az + e0.bz) / 2).s, 0, b.len));
    l.side = off(e0, q.x, q.z).o > 0 ? 1 : -1;
    const found = [];
    for (let i = 1; i < l.p.length; i++) { const e = piece(l.p[i - 1], l.p[i]); for (let t = 1.5; t < e.l; t += 3) for (let d = -3, last = NaN; d < 14; d += 0.4) { const x = e.ax + e.dx * t - e.dz * d * l.side, z = e.az + e.dz * t + e.dx * d * l.side, v = F.at(x, z); if (v < 0) { if (d > -3) found.push(d - 0.4 * (v / (v - last))); break; } last = v; } }
    l.gap = found.length ? med(found) : NaN;
    if (l.gap === l.gap) {
      const shift = l.gap - fill - wide / 2, move = Math.abs(shift) < 2.2 ? shift : 0;
      if (!move && Math.abs(shift) >= 2.2) l.fill = Math.max(0, l.gap - wide / 2);
      const n = l.p.map((v, i) => { const s = piece(l.p[Math.max(0, i - 1)], l.p[i ? i : 1]), t = piece(l.p[Math.min(l.p.length - 2, i)], l.p[Math.min(l.p.length - 1, i + 1)]), nx = -(s.dz + t.dz), nz = s.dx + t.dx, k = (move * l.side * 2) / Math.max(1, nx * nx + nz * nz); return [v[0] + nx * k, v[1] + nz * k]; });
      l.p = n;
    }
    let s = 0;
    for (let i = 1; i < l.p.length; i++) { const e = piece(l.p[i - 1], l.p[i], { s, l_: l }); if (e.l > 1e-3) { l.e.push(e); s += e.l; } }
    l.len = s;
    if (l.e.length) walks.push(l);
  }
  const every = new Near(12), ends = [0, 1];
  for (const l of walks) for (const e of l.e) every.add(e, 1);
  for (const l of walks) l.stop = ends.map((k) => {
    // Where the sidewalk of the next street crosses this one, a paved corner begins.
    const e = k ? l.e.at(-1) : l.e[0], x = k ? e.bx : e.ax, z = k ? e.bz : e.az, dx = k ? e.dx : -e.dx, dz = k ? e.dz : -e.dz;
    let best = null;
    for (const q of every.around(x, z, 12)) {
      if (q.l_ === l || Math.abs(q.dx * dx + q.dz * dz) > 0.75) continue;
      const det = dx * q.dz - dz * q.dx, wx = q.ax - x, wz = q.az - z, s = (wx * q.dz - wz * q.dx) / det, t = (wx * dz - wz * dx) / det;
      if (t < -7 || t > q.l + 7 || s < -9 || s > 9 || (best && best.s < s)) continue;
      best = { s, w: q.l_.w };
    }
    return best;
  });
  const path = new Field(), strip = new Field();
  for (const l of walks) {
    const green = l.fill > 0.5 && GREEN.has(l.a.FILLERTYPE ?? ''), h = l.w / 2, [a, b] = l.stop;
    const lo = a ? a.w / 2 - a.s : -0.3, hi = l.len - (b ? b.w / 2 - b.s : -0.3), far0 = a ? -a.s - 13 : -1.2, far1 = l.len + (b ? b.s + 13 : 1.2), r = Math.max(l.fill, l.gap || 0) + h + 5;
    for (const [n, e] of l.e.entries()) {
      const above = up.flat().filter((q) => Math.abs(q.dx * e.dx + q.dz * e.dz) > 0.9);
      const first_ = n === 0, last_ = n === l.e.length - 1, m0 = first_ ? -far0 + 1 : r, m1 = last_ ? far1 - l.len + 1 : r, R = Math.max(r, m0, m1);
      path.each(Math.min(e.ax, e.bx) - R, Math.min(e.az, e.bz) - R, Math.max(e.ax, e.bx) + R, Math.max(e.az, e.bz) + R, (o, x, z) => {
        const t = (x - e.ax) * e.dx + (z - e.az) * e.dz, q = ((z - e.az) * e.dx - (x - e.ax) * e.dz) * l.side, s = e.s + t;
        // At a bend the pieces overlap by as much as the outer side needs.
        const bend = Math.max(first_ ? -9 : -t - Math.abs(q) * 0.6, last_ ? -9 : t - e.l - Math.abs(q) * 0.6);
        if (q < -h - 2 || q > r || bend > 2 || s < far0 - 2 || s > far1 + 2) return;
        if (above.length && above.some((b) => { const w = off(b, x, z); return !w.over && w.d < b.half + 4; })) return;
        const ext = Math.max(far0 - s, s - far1, bend), f = F.a[o];
        // The way itself, paved ground up to the kerb where no grass grows, and the corners.
        const way = Math.max(Math.abs(q) - h, ext), corner = Math.max(-q - h, a && s < lo ? s - lo : b && s > hi ? hi - s : 9, ext, q - r + 1), all = green ? 9 : Math.max(-q - h, ext, q - Math.max(l.gap || 0, l.fill + h) - 1.6);
        const v = Math.min(way, corner, all);
        if (v < path.a[o]) path.a[o] = v;
        if (green) { const g = Math.max(h - q, lo - s, s - hi, bend, q - (l.gap || l.fill + h) - 3.5, -f); if (g < strip.a[o]) strip.a[o] = g; }
      });
    }
  }
  for (let o = 0; o < F.a.length; o++) {
    if (path.a[o] < 9) path.a[o] = Math.max(path.a[o], 0.08 - F.a[o]);
    // Both begin below the kerbstone, and grass reaches a finger's breadth below the pavement, so that no gap can show.
    if (strip.a[o] < 9) strip.a[o] = Math.max(strip.a[o] - 0.04, 0.08 - F.a[o], -path.a[o] - 0.04);
  }

  // Outlines, window by window.
  const step = ACROSS / WINDOWS, cutUp = (name, f, eps, least) => {
    const list = [], outer = [];
    for (let v = 0; v < WINDOWS; v++) for (let u = 0; u < WINDOWS; u++) {
      const i0 = u * step, j0 = v * step;
      let any = false;
      for (let j = j0; j <= j0 + step && !any; j += 1) for (let i = i0; i <= i0 + step; i += 1) if (f.get(i, j) < 0) { any = true; break; }
      if (!any) continue;
      const all = rings((i, j) => f.get(i, j), i0, j0, i0 + step, j0 + step, STEP, eps), solid = all.filter((r) => area(r) > 0), holes = all.filter((r) => -area(r) > least);
      for (const s of solid) { if (area(s) < 0.15) continue; list.push(s); outer.push(1); for (const h of holes) if (inside(s, h[0][0] + 1e-4, h[0][1] + 1e-4)) { list.push(h); outer.push(0); } }
    }
    out.shapes(name, list);
    out.list(`${name}.o`).push(...outer);
    return list;
  };
  const road = cutUp('road', F, 0.035, 2.5);
  cutUp('walk', path, 0.075, 0.4);
  cutUp('strip', strip, 0.08, 0.4);

  // Streets of concrete and of gravel lie on top, each with its own direction.
  const ways = blocks.map((b) => b), slab = [], slabOuter = [], slabOf = [];
  const beats = (a, b) => (a.rank !== b.rank ? a.rank > b.rank : a.half !== b.half ? a.half > b.half : +a.a.COMPKEY > +b.a.COMPKEY);
  blocks.forEach((b, n) => {
    if (b.a.SURFACETYPE_1 !== 'PCC' && b.a.SURFACETYPE_1 !== 'GRAVEL') return;
    const xs = b.p.map((q) => q[0]), zs = b.p.map((q) => q[1]), R = b.half + 3, over = [0, 1].flatMap((e) => { const q = e ? b.p.at(-1) : b.p[0], node = nodes.get(`${Math.round(q[0])},${Math.round(q[1])}`), u = b.spot(e ? b.len - 1 : 1); return node.b.filter(([o, t]) => { const v = o.spot(t ? o.len - 1 : 1); return o !== b && Math.abs(u.dx * v.dx + u.dz * v.dz) < 0.82 && beats(o, b); }).map(([o]) => o); });
    const win = WINDOWS / SIZE;
    for (let v = Math.max(0, Math.floor((Math.min(...zs) - R) * win)); v <= Math.min(WINDOWS - 1, Math.floor((Math.max(...zs) + R) * win)); v++) for (let u = Math.max(0, Math.floor((Math.min(...xs) - R) * win)); u <= Math.min(WINDOWS - 1, Math.floor((Math.max(...xs) + R) * win)); u++) {
      const i0 = u * step, j0 = v * step, memo = new Float32Array((step + 1) ** 2).fill(NaN);
      const f = (i, j) => { const o = (j - j0) * (step + 1) + i - i0; if (memo[o] === memo[o]) return memo[o]; const x = i * STEP, z = j * STEP, q = b.from(x, z), r = F.get(i, j); let g = r > 2 ? 9 : Math.max(r, q.g - 1.6, q.beyond ? q.beyond : -Math.min(q.s, b.len - q.s) - 0.02); if (g < 1) for (const s of over) { const h = s.from(x, z); if (h.g < 9) g = Math.max(g, -h.g); } return (memo[o] = g); };
      const all = rings(f, i0, j0, i0 + step, j0 + step, STEP, 0.05), solid = all.filter((r) => area(r) > 0), holes = all.filter((r) => -area(r) > 2.5);
      for (const s of solid) { if (area(s) < 0.4) continue; slab.push(s); slabOuter.push(1); slabOf.push(n); for (const h of holes) if (inside(s, h[0][0] + 1e-4, h[0][1] + 1e-4)) { slab.push(h); slabOuter.push(0); slabOf.push(n); } }
    }
  });
  out.shapes('slab', slab); out.list('slab.o').push(...slabOuter); out.list('slab.b').push(...slabOf);

  // Traffic islands. The wide ones are planted.
  const kept = [];
  for (const p of isles) { const c = [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]; if (c[0] < -20 || c[1] < -20 || c[0] > SIZE + 20 || c[1] > SIZE + 20 || kept.some((o) => Math.hypot(o.c[0] - c[0], o.c[1] - c[1]) < 0.6)) continue; kept.push({ c, p, green: (2 * Math.abs(area(p))) / long([...p, p[0]]) > 0.85 }); }
  out.shapes('isle', kept.map((o) => o.p)); out.list('isle.g').push(...kept.map((o) => +o.green));

  // Along the outlines of the roadway runs the kerb. What it is made of is told in runs: how many sides of the outline, and 0 none, 1 concrete, 2 granite, 3 no edge at all, only the border of a window.
  const beside = new Near(12), edge = [], many = out.list('kerb.n'), kinds = out.list('kerb.k'), side_ = SIZE / WINDOWS, line = (v) => { const k = v / side_; return Math.abs(k - Math.round(k)) * side_ < 0.003 ? Math.round(k) : null; };
  for (const l of [...walks, ...unpaved]) for (let i = 1; i < l.p.length; i++) beside.add(piece(l.p[i - 1], l.p[i], { l_: l }), 1);
  for (const r of road) {
    let kind = -1, count = 0;
    const end = () => { if (count) { many.push(count); kinds.push(kind); } count = 0; };
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], e = piece(a, b);
      let now = 3;
      if (!((line(a[0]) !== null && line(a[0]) === line(b[0])) || (line(a[1]) !== null && line(a[1]) === line(b[1])))) {
        const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, o = clamp(Math.round(z / STEP) + PAD, 0, W - 1) * W + clamp(Math.round(x / STEP) + PAD, 0, W - 1);
        let s = null, d = 9;
        for (const q of beside.around(x, z, 9)) if (Math.abs(q.dx * e.dx + q.dz * e.dz) > 0.7) { const t = off(q, x, z); if (t.d < d) { d = t.d; s = q.l_; } }
        now = near[o] < 1.2 ? (s?.curb === 'G' ? 2 : 1) : s ? (/^(NONE|UND|)$/.test(s.curb) ? 0 : s.curb === 'G' ? 2 : 1) : 0;
        edge.push(e);
      }
      if (now !== kind) { end(); kind = now; }
      count++;
    }
    end();
  }

  // Where the kerb goes down for wheelchairs: on the kerb, looking away from the road.
  const rim = new Near(6);
  for (const e of edge) rim.add(e, 0.5);
  const ramps = [];
  for (const { a, p } of get('ramps')) {
    if (!p[0] || a.STYLE === 'MDNACS') continue;
    const [x, z] = p[0][0]; let best = null;
    for (const e of rim.around(x, z, 5)) { const o = off(e, x, z); if (o.d < 4.5 && (!best || o.d < best.d)) best = { d: o.d, x: e.ax + e.dx * o.t, z: e.az + e.dz * o.t }; }
    if (!best) continue;
    const [gx, gz] = F.slope(best.x, best.z);
    if (!gx && !gz) continue;
    if (ramps.some((o) => Math.hypot(o.x - best.x, o.z - best.z) < 1)) continue;
    ramps.push({ x: best.x, z: best.z, yaw: Math.atan2(gx, -gz), w: clamp((+a.RAMP_WIDTH || 48) * INCH, 0.9, 3), c: a.DETWARN_EXISTS === 'Y' ? { YLW: 1, WHT: 2, BLK: 3 }[a.DETWARN_COLOR] ?? 1 : 0 });
  }
  out.spots('ramp', ramps, { yaw: (o) => (o.yaw * 128) / Math.PI, w: (o) => o.w * 20, c: (o) => o.c });

  // The streets themselves: for wheel tracks, for the direction of slabs, and for all that drives.
  out.shapes('way', ways.map((b) => thin(b.p, 0.1)));
  out.list('way.w').push(...ways.map((b) => Math.round(((med(b.w[0]) + med(b.w[1])) / 2) * 20)));
  out.list('way.c').push(...ways.map((b) => b.rank));
  out.list('way.s').push(...ways.map((b) => ({ PCC: 1, GRAVEL: 2, ST: 3 })[b.a.SURFACETYPE_1] ?? 0));
  return { F, path, strip, blocks, walks, isles: kept, kerbs };
}
