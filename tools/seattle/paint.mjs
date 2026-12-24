// What is painted on the streets: lines, bars, coloured lanes, and the signs that glyphs.mjs has found.
import { area, chain, clamp, closed, INCH, long, Near, off, piece, SIZE, thin } from './shape.mjs';

/** How a line is broken: metres of paint, metres from one piece to the next. The number is what is written into the file. */
const DASH = [[/solid/i, 0], [/10'.*20'|10.*30/i, 1], [/2'.*dash.*4'|2'.*4'/i, 2], [/3'.*9'/i, 3], [/3'.*6'/i, 4]];
const COLOUR = { White: 0, Yellow: 1, Green: 2, Red: 3 };

/** A box around points that lie along a direction: middle, half length, half width. */
function boxOf(pts, dx, dz) {
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of pts) { const u = x * dx + z * dz, v = z * dx - x * dz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const u = (u0 + u1) / 2, v = (v0 + v1) / 2;
  return { x: u * dx - v * dz, z: u * dz + v * dx, l: u1 - u0, w: v1 - v0, yaw: Math.atan2(dz, dx) };
}
/** A closed outline as a bar, if it is a long box. */
function barOf(p) {
  let e = null;
  for (let i = 1; i < p.length; i++) { const q = piece(p[i - 1], p[i]); if (!e || q.l > e.l) e = q; }
  const b = boxOf(p, e.dx, e.dz);
  return Math.abs(area(p)) > b.l * b.w * 0.9 && b.w > 0.04 && b.w < 1.3 && b.l < 60 ? b : null;
}

export function paint(get, lie, out, signs) {
  const { F } = lie, bars = [], areas = [], lines = [], odd = { bars: 0, panels: 0 };
  const within = (p) => p.some(([x, z]) => x > -2 && z > -2 && x < SIZE + 2 && z < SIZE + 2);

  // Bars across the street. A crosswalk is a row of closed boxes; a stop line is three or four lines side by side, one line for each pass of the machine.
  const loose = [];
  const box = (p, c) => { const b = barOf(p); if (b) bars.push({ ...b, c }); else if (Math.abs(area(p)) > 0.03) areas.push({ p: thin(p, 0.02).slice(0, -1), c }); };
  for (const { a, p } of get('paint-5-TransverseMarkings')) {
    const c = COLOUR[a.Color] ?? 0;
    for (const q of chain(p.filter((l) => l.length > 1), 0.03)) { if (!within(q)) continue; if (closed(q, 0.08)) box(q, c); else if (long(q) > 0.25) loose.push({ q, c }); }
  }
  // What came in single lines, each in an entry of its own, may still close to a box.
  const again = chain(loose.map((l) => l.q), 0.03), single = new Near(4), flat = [];
  for (const q of again) { if (closed(q, 0.1)) { box(q, 0); continue; } for (let i = 1; i < q.length; i++) { const e = piece(q[i - 1], q[i]); if (e.l > 0.6) { flat.push(e); single.add(e, 0.8); } } }
  const used = new Set();
  for (const e of flat.sort((a, b) => b.l - a.l)) {
    if (used.has(e)) continue;
    used.add(e);
    const group = [e], x = (e.ax + e.bx) / 2, z = (e.az + e.bz) / 2;
    for (let grown = true; grown; ) {
      grown = false;
      for (const q of single.around(x, z, 1.5)) {
        if (used.has(q) || Math.abs(q.dx * e.dx + q.dz * e.dz) < 0.995) continue;
        const o = off(e, (q.ax + q.bx) / 2, (q.az + q.bz) / 2);
        if (o.over || !group.some((g) => Math.abs(off(g, (q.ax + q.bx) / 2, (q.az + q.bz) / 2).o) < 0.34)) continue;
        used.add(q); group.push(q); grown = true;
      }
    }
    const b = boxOf(group.flatMap((g) => [[g.ax, g.az], [g.bx, g.bz]]), e.dx, e.dz);
    if (b.w > 1.4) { odd.bars++; continue; }
    // One line alone is as wide as the roller.
    if (b.l > 0.8 && b.l < 40) bars.push({ ...b, w: Math.max(b.w, group.length > 1 ? 0.3 : 0.15), c: 0 });
  }

  // Coloured ground: bus lanes red, bicycles green.
  for (const c of ['Green', 'Red', 'White']) {
    const all = get('paint-3-PanelMarkings').filter(({ a }) => (a.Color ?? 'Green') === c).flatMap((o) => o.p).filter((p) => p.length > 1), whole = all.filter((p) => closed(p, 0.05));
    for (const q of [...whole, ...chain(all.filter((p) => !closed(p, 0.05)), 0.04).filter((p) => closed(p, 0.15))]) {
      const n = Math.abs(area(q));
      if (n < 0.06 || n > 4000 || !within(q)) continue;
      areas.push({ p: thin(q, 0.03).slice(0, -1), c: COLOUR[c] });
    }
  }

  // Lines along the street. Of double lines each is drawn, so nothing has to be made up.
  const kinds = new Map();
  for (const { a, p } of get('paint-4-Longitudinal_Markings')) {
    const d = DASH.find(([r]) => r.test(a.Type ?? ''))?.[1] ?? 0, c = COLOUR[a.Color] ?? (/yellow/i.test(a.Type ?? '') ? 1 : 0), w = clamp(parseFloat(a.Width) || 4, 4, 12), k = `${d}/${c}/${w}`;
    const l = kinds.get(k); if (l) l.push(...p); else kinds.set(k, [...p]);
  }
  for (const [k, l] of kinds) {
    const [d, c, w] = k.split('/').map(Number);
    for (const q of chain(l.filter((p) => p.length > 1), 0.04)) {
      if (!within(q)) continue;
      // Some are outlines of what is filled: the bars of a crossing for bicycles, the point of a traffic island.
      if (closed(q, 0.08) && q.length < 8) { const b = barOf(q); if (b) { bars.push({ ...b, c }); continue; } }
      const s = thin(q, 0.035);
      if (long(s) > 0.4) lines.push({ p: s, d, c, w });
    }
  }
  // Only what lies on a roadway. Bridges are built and painted by the game itself.
  const lies = (x, z) => F.at(clamp(x, 0, SIZE), clamp(z, 0, SIZE)) < 0.35, on = lines.filter((l) => l.p.some(([x, z]) => lies(x, z))), ground = areas.filter((o) => lies(o.p.reduce((s, q) => s + q[0], 0) / o.p.length, o.p.reduce((s, q) => s + q[1], 0) / o.p.length));
  // The same bar is often in the list twice.
  const seen = new Set(), own = bars.filter((b) => { if (!lies(b.x, b.z)) return false; const k = `${Math.round(b.x * 5)},${Math.round(b.z * 5)},${Math.round(b.l * 2)}`; if (seen.has(k)) return false; seen.add(k); return true; });

  const turn = (b) => { let y = Math.round((b.yaw * 256) / Math.PI) % 256; if (y < 0) y += 256; return y; };
  out.spots('bar', own, { l: (b) => b.l * 20, w: (b) => clamp(b.w, 0.1, 1.3) * 50, a: turn, c: (b) => b.c });
  out.shapes('line', on.map((l) => l.p));
  out.list('line.k').push(...on.map((l) => l.d * 4 + l.c));
  out.list('line.w').push(...on.map((l) => l.w));
  out.shapes('panel', ground.map((o) => o.p));
  out.list('panel.c').push(...ground.map((o) => o.c));
  // Which way a sign looks must be exact: its letters are fine.
  out.spots('sign', signs.map(([id, x, z, t]) => ({ id, x, z, t })).filter((s) => lies(s.x, s.z)), { id: (s) => s.id, a: (s) => { const y = Math.round((s.t * 512) / Math.PI) % 1024; return y < 0 ? y + 1024 : y; } });
  return { bars: own.length, areas: ground.length, lines: on.length, signs: signs.length, odd, F };
}
