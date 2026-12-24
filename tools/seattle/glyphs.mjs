// The painted signs on the streets: arrows, bicycles, words. In the city's drawing each is a copy of a few dozen patterns, but most copies have lost their name and are only
// many short lines. So the patterns are found by their looks: a sign that lies exactly on a known one is the same, any other becomes a new pattern.
import fs from 'node:fs';
import { Pack } from './pack.mjs';
import { area, chain, closed, inside, long, SIZE, thin } from './shape.mjs';

const CELL = 0.025;
/** Points along all lines, each standing for the same length. */
function dots(P, step = 0.05) { const out = []; for (const p of P) for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], dx = p[i][0] - ax, dz = p[i][1] - az, n = Math.max(1, Math.round(Math.hypot(dx, dz) / step)); for (let k = 0; k < n; k++) out.push([ax + (dx * (k + 0.5)) / n, az + (dz * (k + 0.5)) / n]); } return out; }
/** Turned so that its longest way runs along u, with its middle at 0. */
function upright(P) {
  const d = dots(P), n = d.length;
  let x = 0, z = 0, xx = 0, zz = 0, xz = 0;
  for (const q of d) { x += q[0] / n; z += q[1] / n; }
  for (const q of d) { xx += (q[0] - x) ** 2; zz += (q[1] - z) ** 2; xz += (q[0] - x) * (q[1] - z); }
  const turn = Math.atan2(2 * xz, xx - zz) / 2, spread = Math.hypot(xx - zz, 2 * xz) / (xx + zz);
  return { x, z, turn, round: spread < 0.12, d: d.map((q) => [q[0] - x, q[1] - z]), size: Math.sqrt((xx + zz) / n) };
}
/** Turned by t, then moved by u and v. */
const shift = (d, [u, v, t]) => { const c = Math.cos(t), s = Math.sin(t); return d.map(([x, z]) => [x * c + z * s + u, -x * s + z * c + v]); };
const spin = (d, a) => { const c = Math.cos(a), s = Math.sin(a); return d.map(([x, z]) => [x * c + z * s, -x * s + z * c]); };

class Pattern {
  n = 0;
  constructor(P, u) {
    this.size = u.size; this.turn = u.turn;
    const c = Math.cos(u.turn), s = Math.sin(u.turn);
    this.P = P.map((p) => p.map(([x, z]) => [(x - u.x) * c + (z - u.z) * s, -(x - u.x) * s + (z - u.z) * c]));
    const d = dots(this.P, 0.02), R = Math.max(...d.map((q) => Math.max(Math.abs(q[0]), Math.abs(q[1])))) + 0.15, w = (this.w = Math.ceil((2 * R) / CELL)); this.R = R;
    // How far each spot around it is from its lines.
    const f = (this.f = new Float32Array(w * w).fill(0.15)), r = 6;
    for (const [x, z] of d) { const i = Math.floor((x + R) / CELL), j = Math.floor((z + R) / CELL); for (let b = Math.max(0, j - r); b <= Math.min(w - 1, j + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(w - 1, i + r); a++) { const q = Math.hypot((a + 0.5) * CELL - R - x, (b + 0.5) * CELL - R - z), o = b * w + a; if (q < f[o]) f[o] = q; } }
  }
  /** How far on average the points lie from the lines of this pattern. */
  miss(d, stop) { const { w, R, f } = this; let m = 0; const most = stop * d.length; for (const [x, z] of d) { const i = Math.floor((x + R) / CELL), j = Math.floor((z + R) / CELL); m += i < 0 || j < 0 || i >= w || j >= w ? 0.15 : f[j * w + i]; if (m > most) return 9; } return m / d.length; }
}
/** The filled shapes of a pattern: closed outlines, holes after what they are in. The box that some words stand in is left out. */
function shapes(P, bridge = false) {
  // The survey rounds to about a centimetre, so ends that belong together do not quite meet. The width of the gap that closes most is the right one.
  const whole = P.filter((p) => closed(p, 0.03)), open = P.filter((p) => !closed(p, 0.03)), full = (p) => closed(p, 0.06) && Math.abs(area(p)) > 0.004;
  if (bridge) {
    // Ends that are left over are tied to the nearest other end.
    const l = chain(open, 0.02), whole_ = l.filter((p) => closed(p, 0.06)), rest = l.filter((p) => !closed(p, 0.06) && long(p) > 0.12);
    while (rest.length) {
      const p = rest.shift();
      for (;;) {
        const [x, z] = p.at(-1), home = Math.hypot(x - p[0][0], z - p[0][1]);
        let near = 0.3, at = -1, back = false;
        rest.forEach((q, i) => { for (const e of [0, 1]) { const [u, v] = e ? q.at(-1) : q[0], d = Math.hypot(u - x, v - z); if (d < near) { near = d; at = i; back = !!e; } } });
        if (at < 0 || (home < near && p.length > 3)) break;
        const [q] = rest.splice(at, 1);
        p.push(...(back ? [...q].reverse() : q));
      }
      if (p.length > 3) whole_.push([...p, p[0]]);
    }
    open.length = 0; whole.push(...whole_);
  }
  const tries = [0.012, 0.02, 0.03, 0.045].map((e) => chain(open, e).filter(full)), sum = (l) => l.reduce((s, p) => s + long(p), 0);
  let r = [...whole.filter(full), ...tries.reduce((a, b) => (sum(b) > sum(a) * 1.02 ? b : a))].map((p) => thin(p, 0.006).slice(0, -1)).filter((p) => p.length > 2);
  r.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  r = r.filter((p, i) => !r.slice(0, i).some((q) => q.length === p.length && Math.abs(area(q) - area(p)) < 0.01 && Math.hypot(q[0][0] - p[0][0], q[0][1] - p[0][1]) < 0.03));
  if (r.length > 2 && r[0].length < 6 && r.slice(1).every((p) => inside(r[0], ...p[0]))) r.shift();
  const deep = r.map((p) => r.filter((q) => q !== p && Math.abs(area(q)) > Math.abs(area(p)) && inside(q, p[0][0] + 1e-5, p[0][1] + 1e-5)).length), out = [];
  r.forEach((p, i) => { if (deep[i] % 2) return; out.push([p, 1]); r.forEach((q, j) => { if (deep[j] === deep[i] + 1 && inside(p, q[0][0] + 1e-5, q[0][1] + 1e-5)) out.push([q, 0]); }); });
  return out;
}

/** Sorts out all signs of the city. Leaves for each square a list of signs, and one file with the patterns for the game. */
export async function glyphs(dir, to) {
  const done = `${dir}/signs.json`;
  if (fs.existsSync(done) && fs.existsSync(`${to}s-glyphs.bin`)) return;
  const all = [];
  for (const k of fs.readdirSync(dir)) {
    const f = `${dir}/${k}/paint-6-Legend_and_Symbols`;
    if (!/^\d+-\d+$/.test(k) || !fs.existsSync(f)) continue;
    const [tx, ty] = k.split('-').map(Number);
    for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
      const P = JSON.parse(l)[1].filter((p) => p.length > 1), u = P.length ? upright(P) : null;
      if (!u || u.x < 0 || u.z < 0 || u.x >= SIZE || u.z >= SIZE || u.size < 0.15 || u.size > 12) continue;
      all.push({ k, tx, ty, P, u, neat: P.filter((p) => closed(p, 0.03)).length / P.length });
    }
  }
  // The neatest copies come first, they make the best patterns.
  all.sort((a, b) => b.neat - a.neat);
  const known = [], signs = {};
  let odd = 0;
  for (const s of all) {
    const { u } = s, turns = u.round ? Array.from({ length: 90 }, (_, i) => (i * Math.PI) / 45) : [u.turn, u.turn + Math.PI];
    let best = null;
    for (const p of known) {
      if (Math.abs(p.size - u.size) > 0.05 + u.size * 0.02) continue;
      const thinned = u.d.length > 300 ? u.d.filter((_, i) => i % Math.ceil(u.d.length / 300) === 0) : u.d;
      for (const t of turns) { const m = p.miss(spin(thinned, t), best ? best.m : u.round ? 0.06 : 0.035); if (m < (best?.m ?? 9)) best = { m, t, p }; }
    }
    if (best) {
      for (const h of [0.02, 0.01, 0.005]) for (const t of [best.t - h, best.t + h]) { const m = best.p.miss(spin(u.d, t), best.m); if (m < best.m) { best.m = m; best.t = t; } }
      if (best.m > 0.026) best = null;
    }
    if (!best) { const p = new Pattern(s.P, u); p.id = known.length; p.shapes = shapes(p.P); known.push(p); best = { p, t: u.turn }; }
    best.p.n++;
    (signs[s.k] ??= []).push([best.p.id, u.x, u.z, best.t]);
  }
  // In some old copies whole lines are missing, so that nothing closes. They get the shape of the neat pattern that they lie on.
  const part = (p) => p.shapes.reduce((a, [r]) => a + long([...r, r[0]]), 0) / p.P.reduce((a, q) => a + long(q), 0);
  for (const p of known) p.good = part(p) > 0.85;
  for (const p of known) if (!p.good) {
    const d = dots(p.P, 0.08);
    let best = null;
    for (const q of known) if (q.good && q.size > p.size * 0.9 && q.size < p.size * 1.3) for (const t of [0, Math.PI]) for (const u of [-0.3, 0, 0.3]) for (const v of [-0.2, 0, 0.2]) {
      let at = [u, v, t], m = q.miss(shift(d, at), 9);
      for (let h = 0.16; h > 0.003; h /= 2) for (let go = true; go; ) { go = false; for (const k of [0, 1, 2]) for (const e of [-h, h]) { const a = [...at]; a[k] += k === 2 ? e / 2 : e; const n = q.miss(shift(d, a), 9); if (n < m - 1e-5) { m = n; at = a; go = true; } } }
      if (!best || m < best.m) best = { m, at, q };
    }
    // Among many letters every line lies near some other. So most of the neat pattern must be there in the old copy as well.
    const back = (b) => { const [u, v, t] = b.at, c = Math.cos(t), i = Math.sin(t), d = dots(b.q.P, 0.08), n = d.filter(([x, z]) => p.miss([[(x - u) * c - (z - v) * i, (x - u) * i + (z - v) * c]], 9) < 0.05).length; return n / d.length; };
    if (best && best.m < 0.012 && back(best) > 0.9) { const [u, v, t] = best.at, c = Math.cos(t), i = Math.sin(t); p.shapes = best.q.shapes.map(([r, o]) => [r.map(([x, z]) => [(x - u) * c - (z - v) * i, (x - u) * i + (z - v) * c]), o]); }
    else p.shapes = shapes(p.P, true);
  }
  // Patterns without a clear outline are of no use.
  const use = known.filter((p) => p.shapes.length).sort((a, b) => b.n - a.n), id = new Map(use.map((p, i) => [p.id, i]));
  for (const k of Object.keys(signs)) { const n = signs[k].length; signs[k] = signs[k].filter((s) => id.has(s[0])).map(([p, x, z, t]) => [id.get(p), x, z, t]); odd += n - signs[k].length; }
  // For the patterns a step is 5 mm, not 2.5 cm.
  const out = new Pack(), fine = 0.0251 / 0.005;
  out.shapes('glyph', use.flatMap((p) => p.shapes.map(([r]) => r.map(([x, z]) => [x * fine, z * fine]))));
  out.list('glyph.o').push(...use.flatMap((p) => p.shapes.map((r) => r[1])));
  out.list('glyph.c').push(...use.map((p) => p.shapes.length));
  fs.writeFileSync(`${to}s-glyphs.bin`, out.done());
  fs.writeFileSync(done, JSON.stringify(signs));
  fs.writeFileSync(`${dir}/patterns.json`, JSON.stringify(use.map((p) => ({ n: p.n, shapes: p.shapes, long: p.P.reduce((s, q) => s + long(q), 0) }))));
  console.log(`${all.length} painted signs, ${use.length} patterns, ${odd} signs without a clear outline`);
}
