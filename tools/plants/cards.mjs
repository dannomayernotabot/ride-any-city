// Makes the pictures that the leaves of all plants are cut from, out of scans by Poly Haven and ambientCG (both CC0).
//
//   node tools/plants/cards.mjs <folder of the scans> <folder for the png files>
//
// The scans folder holds models/<name>/ (glTF, 2k, with the alpha pictures) and leaves/<LeafSet>/ (1K-JPG). Everything grows from left to right.
// The colours are stored without their mean, so that a tree can be any green, yellow or red.
import { bleed, Card, scan, Sheet, show, skin } from './draw.mjs';

const [from, to, ...only] = process.argv.slice(2), M = `${from}/models`, L = `${from}/leaves`;
let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, span = (a, b) => a + (b - a) * rnd();
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, plus = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const same = [(i, p) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], (x, y, z) => [x, y, z]];
const draw = (card, mesh, look, more) => card.put(mesh, look, (i) => same[0](i, mesh.pos), same[1], more);

/** Takes the mean out of the colour of leaves. What is left is brighter or darker and a little warmer or colder than the whole. Wood keeps its colour. */
function plain(p) {
  const s = [0, 0, 0], light = (r, g, b) => r * 0.25 + g * 0.65 + b * 0.1; let n = 0;
  for (let i = 0; i < p.a.length; i++) if (p.thin[i] > 0.1) { n += p.a[i]; for (let k = 0; k < 3; k++) s[k] += p.c[i * 3 + k] * p.a[i]; }
  const mean = s.map((v) => v / n), all = light(...mean);
  for (let i = 0; i < p.a.length; i++) {
    if (p.thin[i] <= 0.1) continue;
    const c = [0, 1, 2].map((k) => p.c[i * 3 + k]), l = light(...c);
    for (let k = 0; k < 3; k++) p.c[i * 3 + k] = Math.min(1, (l / all) * 0.3 * Math.min(1.35, Math.max(0.7, (c[k] / (l + 1e-4)) / (mean[k] / all))));
  }
  return p;
}

// ---- Sprays of single scanned leaves ----

/** Finds the leaves on a picture of many: where each one is, and where its stalk begins. The stalks point down. box: the part of the picture to look at. */
function cells(a, box = [0, 0, 1, 1]) {
  const N = 256, z = a.w / N, on = new Uint8Array(N * N), list = [];
  for (let j = Math.ceil(box[1] * N); j < box[3] * N; j++) for (let i = Math.ceil(box[0] * N); i < box[2] * N; i++) { let s = 0; for (let q = 0; q < z * z; q++) s += a.d[((j * z + Math.floor(q / z)) * a.w + i * z + (q % z)) * 4]; on[j * N + i] = s > z * z * 60 ? 1 : 0; }
  for (let o = 0; o < N * N; o++) if (on[o] === 1) {
    const todo = [o], all = []; on[o] = 2;
    while (todo.length) { const q = todo.pop(); all.push(q); for (const d of [-1, 1, -N, N, -N - 1, N + 1, N - 1, 1 - N]) if (on[q + d] === 1) { on[q + d] = 2; todo.push(q + d); } }
    if (all.length < 120) continue;
    const xs = all.map((q) => q % N), ys = all.map((q) => Math.floor(q / N)), y1 = Math.max(...ys), foot = all.filter((q) => Math.floor(q / N) > y1 - 3).map((q) => q % N);
    list.push({ u0: (Math.min(...xs) - 1) / N, u1: (Math.max(...xs) + 2) / N, v0: (Math.min(...ys) - 1) / N, v1: (y1 + 1) / N, foot: foot.reduce((a, b) => a + b, 0) / foot.length / N + 0.5 / N });
  }
  return list;
}
/** How much greener than red a part of a picture is, where it is solid. */
function green({ c, a }, r) {
  let g = 0, d = 0;
  for (let j = Math.floor(r.v0 * a.h); j < r.v1 * a.h; j += 3) for (let i = Math.floor(r.u0 * a.w); i < r.u1 * a.w; i += 3) { const o = (j * a.w + i) * 4; if (a.d[o] > 128) { g += c.d[o + 1]; d += c.d[o]; } }
  return g / (d || 1);
}
function leavesOf(name) {
  const look = skin(`${L}/${name}/${name}_1K-JPG_Color.jpg`, `${L}/${name}/${name}_1K-JPG_NormalGL.jpg`, `${L}/${name}/${name}_1K-JPG_Opacity.jpg`, 1024);
  // Only leaves that are still green, unless none are.
  const all = cells(look.a), fresh = all.filter((r) => green(look, r) > 1.04);
  return { look, list: fresh.length > 1 ? fresh : all };
}
/** A leaf as a bent sheet that grows from p along d, its upper side towards n. */
function leaf(r, p, d, n, long, bend, fold) {
  const m = { pos: [], nor: [], uv: [], idx: [] }, side = unit(cross(d, n)), up = unit(cross(side, d)), wide = (long * (r.u1 - r.u0)) / (r.v1 - r.v0), f = (r.foot - r.u0) / (r.u1 - r.u0), R = 5, C = 4;
  for (let j = 0; j <= R; j++) for (let i = 0; i <= C; i++) {
    const t = j / R, s = i / C - f, dip = -bend * t * t * long - Math.abs(s) * fold * wide, slope = -2 * bend * t;
    m.pos.push(...plus(plus(plus(p, d, t * long), side, s * wide), up, dip));
    m.nor.push(...unit(plus(plus(up, d, -slope), side, Math.sign(s) * fold)));
    m.uv.push(r.u0 + (i / C) * (r.u1 - r.u0), r.v1 - t * (r.v1 - r.v0));
    if (i < C && j < R) { const a = j * (C + 1) + i, b = a + C + 1; m.idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  return m;
}
/** A round twig along some points. shade: place on the colour ramp. */
function twig(points, r0, r1, shade) {
  const m = { pos: [], nor: [], uv: [], idx: [] }, C = 4;
  points.forEach((p, i) => {
    const d = unit(plus(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)], -1)), side = unit(cross(d, [0, 0, 1])), up = cross(side, d), r = r0 + ((r1 - r0) * i) / (points.length - 1);
    for (let k = 0; k <= C; k++) { const a = (k / C) * Math.PI, n = plus(side.map((v) => v * Math.cos(a)), up, Math.sin(a)); m.pos.push(...plus(p, n, r)); m.nor.push(...n); m.uv.push(shade, 0.5); if (k < C && i + 1 < points.length) { const q = i * (C + 1) + k, b = q + C + 1; m.idx.push(q, b, q + 1, q + 1, b, b + 1); } }
  });
  return m;
}
/** Colours for what is not on a scan: from dark bark over grey bark to dark, middle and young green. */
const ramp = (() => { const stops = [[52, 42, 34], [104, 88, 70], [38, 58, 26], [72, 98, 42], [128, 148, 66]], d = Buffer.alloc(256 * 4 * 4); for (let i = 0; i < 1024; i++) { const t = ((i % 256) / 255) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(t)); for (let c = 0; c < 3; c++) d[i * 4 + c] = stops[k][c] + (stops[k + 1][c] - stops[k][c]) * (t - k); d[i * 4 + 3] = 255; } return { c: { w: 256, h: 4, d } }; })();
const BARK = 0.12;

/** A twig that forks, with leaves on all of its ends. pairs: two leaves at each spot, as maples have them. whorl: leaves in stars at the ends, as rhododendrons have them. */
function spray(set, w, h, { wide, long, step, pairs = false, whorl = 0, sides = 6, bend = 0.12, fold = 0.18, tilt = 0.55, at = 1 }) {
  seed = at * 7919;
  const high = (wide * h) / w, c = new Card(w, h, [0, -high / 2, wide, high / 2]), leafs = [];
  const add = (p, a, k = 1) => { const q = rnd(), n = unit([span(-tilt, tilt), span(-tilt, tilt), 1]), d = unit([Math.cos(a), Math.sin(a), span(-0.35, 0.25)]); leafs.push({ up: q, m: leaf(set.list[Math.floor(rnd() * set.list.length)], plus(p, [0, 0, (q - 0.5) * wide * 0.12]), d, n, long * k * span(0.72, 1.12), bend * span(0.2, 1.6), fold * span(0.3, 1.4)) }); };
  const grow = (p, a, l, r, order) => {
    const n = Math.max(3, Math.round(l / (wide * 0.07))), pts = [p]; let b = a;
    for (let i = 1; i <= n; i++) { b += span(-0.13, 0.13); pts.push(plus(pts[i - 1], [Math.cos(b), Math.sin(b), span(-0.12, 0.12)], l / n)); }
    draw(c, twig(pts, r, r * 0.4, BARK + rnd() * 0.12), ramp, { wood: true });
    const point = (t) => { const q = Math.min(n - 1, Math.floor(t * n)); return plus(pts[q], plus(pts[q + 1], pts[q], -1), t * n - q); };
    if (order === 0) for (let i = 0; i < sides; i++) { const t = 0.12 + (i / sides) * 0.76, s = i % 2 ? 1 : -1; grow(point(t), a + s * span(0.6, 1.05), Math.min(high * 0.47, l * (0.52 - t * 0.24)) * span(0.75, 1.1), r * 0.6, 1); }
    if (whorl) { for (let i = 0; i < whorl; i++) add(pts[n], (i / whorl) * 6.283 + span(-0.2, 0.2), 1); return; }
    for (let s = order ? step * 0.7 : l * 0.25, k = 0; s < l; s += step * span(0.8, 1.2), k++) for (const e of pairs ? [-1, 1] : [k % 2 ? 1 : -1]) if (rnd() > 0.08) add(point(s / l), b + e * span(0.55, 1.25));
    add(pts[n], b, 1.05);
  };
  grow([0, 0, 0], 0, wide * 0.84, wide * 0.007, 0);
  // In no order, so that leaves lie over and under twigs.
  for (const { up, m } of leafs) draw(c, m, set.look, { rgb: Array(3).fill(0.5 + up * 0.8) });
  return c.done();
}
/** The twigs on the picture of a scanned fir. Beside them lies its bark. */
function twigsOf(name, tex) {
  const look = skin(`${M}/${name}/textures/${name}_${tex}_diff_2k.jpg`, `${M}/${name}/textures/${name}_${tex}_nor_gl_2k.jpg`, `${M}/${name}/textures/${name}_${tex}_alpha_2k.png`);
  return { look, list: cells(look.a, [0.2, 0, 1, 0.84]).filter((r) => r.v1 - r.v0 > 0.1 && green(look, r) > 1.02) }; // the others are bare wood
}
/**
 * A bough of a fir from its twigs. outline(t): how far its side branches reach at each part of its length. long: of one twig. hang: seen from the side, everything hangs from it.
 */
function bough(set, w, h, { wide, long, step, every, outline, hang = 0, at = 1 }) {
  seed = at * 7919;
  const high = (wide * h) / w, top = hang ? high * 0.24 : high / 2, c = new Card(w, h, [0, top - high, wide, top]), all = [];
  const add = (p, a, k) => { const q = rnd(); all.push({ up: q, m: leaf(set.list[Math.floor(rnd() * set.list.length)], plus(p, [0, 0, (q - 0.5) * wide * 0.07]), unit([Math.cos(a), Math.sin(a), span(-0.3, 0.3)]), unit([span(-0.5, 0.5), span(-0.5, 0.5), 1]), long * k * span(0.75, 1.2), 0.1, 0.05) }); };
  const grow = (p, a, l, r, order) => {
    const n = Math.max(3, Math.round(l / (wide * 0.05))), pts = [p]; let b = a;
    for (let i = 1; i <= n; i++) { b += span(-0.07, 0.07) - (hang ? 0.12 * hang * Math.cos(b) : 0) * (order ? 1 : 0.14); pts.push(plus(pts[i - 1], [Math.cos(b), Math.sin(b), span(-0.08, 0.08)], l / n)); }
    draw(c, twig(pts, r, r * 0.35, BARK * (order ? 1.3 : 0.9)), ramp, { wood: true });
    const point = (t) => { const q = Math.min(n - 1, Math.floor(t * n)); return plus(pts[q], plus(pts[q + 1], pts[q], -1), t * n - q); };
    if (!order) for (let s = every * 0.6, k = 0; s < l * 0.97; s += every * span(0.75, 1.25), k++) {
      const t = s / l, e = k % 2 ? 1 : -1, reach = outline(t) * high * 0.5 * span(0.75, 1.12);
      if (reach > long * 0.5) grow(point(t), hang ? (rnd() < 0.16 ? span(0.5, 1) : -span(0.8, 1.7)) : b * 0 + a + e * span(0.8, 1.05), hang ? reach * 1.3 : reach / 0.82, r * 0.42, 1); else add(point(t), a + e * span(0.6, 0.9), 0.8);
    }
    for (let s = step * (order ? 0.5 : 2), k = 0; s < l; s += step * span(0.8, 1.2), k++) add(point(s / l), b * 0.5 + a * 0.5 + (k % 2 ? 1 : -1) * span(0.45, 0.85), order ? 1 - (s / l) * 0.3 : 0.8);
    add(pts[n], b, 1); add(pts[n - 1], b + span(-0.2, 0.2), 1);
  };
  grow([0, 0, 0], hang ? 0.08 : 0, wide * 0.93, wide * 0.0055, 0);
  for (const { up, m } of all) draw(c, m, set.look, { rgb: Array(3).fill(0.4 + up * 0.95) }); // what lies below gets less light
  return c.done();
}
/** A flat frond of red cedar: scales so small that only their lines can be seen, feathered three times over. drop: how much its parts hang. */
function cedar(w, h, wide, drop, at) {
  seed = at * 7919;
  const high = (wide * h) / w, top = drop ? high * 0.16 : high / 2, c = new Card(w, h, [0, top - high, wide, top]);
  const grow = (p, a, l, order, shade) => {
    const n = Math.max(2, Math.round(l / (wide * 0.03))), pts = [p]; let b = a;
    for (let i = 1; i <= n; i++) { b += span(-0.06, 0.06) - (drop ? 0.05 * Math.cos(b) * (order === 1 ? 2.2 : 0.4) : 0); pts.push(plus(pts[i - 1], [Math.cos(b), Math.sin(b), span(-0.08, 0.08)], l / n)); }
    const fine = wide * 0.0013;
    draw(c, twig(pts, order ? fine : fine * 2.6, order ? fine * 0.65 : fine, order ? shade : BARK + 0.1), ramp, { wood: !order });
    if (order > 2) return;
    const step = [0.017, 0.0095, 0.006][order] * wide, long = [high * (drop ? 0.62 : 0.5), wide * 0.075, wide * 0.017][order];
    for (let s = step * (order ? 0.6 : 1.5), k = 0; s < l * 0.985; s += step * span(0.8, 1.2), k++) {
      const t = s / l, q = Math.min(n - 1, Math.floor(t * n)), e = k % 2 ? 1 : -1, swell = order ? 1 - t * 0.75 : Math.min(1, 0.45 + t * 3) * (1 - t ** 2.2 * 0.85);
      grow(plus(plus(pts[q], plus(pts[q + 1], pts[q], -1), t * n - q), [0, 0, span(-0.01, 0.01) * wide]), (drop && order === 0 ? -1.0 - span(0, 0.5) + (e > 0 ? 0.35 : -0.25) : b + e * span(0.62, 0.86)), long * swell * span(0.75, 1.15), order + 1, 0.52 + 0.36 * t + span(-0.1, 0.1));
    }
  };
  grow([0, 0, 0], drop ? 0.12 : 0, wide * 0.97, 0, 0.5);
  return c.done();
}
/** A part of a scan's own picture, turned so that it grows from left to right. */
function part(look, [u0, v0, u1, v1], w, h) {
  const m = { pos: [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], nor: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], uv: [u0, v1, u0, v0, u1, v1, u1, v0], idx: [0, 1, 2, 1, 3, 2] }, c = new Card(w, h, [0, 0, 1, 1]);
  draw(c, m, look);
  return c.done();
}
/** A whole small plant from the side. */
function whole(name, mesh, w, h, box) {
  const look = skin(`${M}/${name}/textures/${name}_diff_2k.jpg`, `${M}/${name}/textures/${name}_nor_gl_2k.jpg`, `${M}/${name}/textures/${name}_alpha_2k.png`), [m] = scan(M, name, (_, k) => k === mesh), c = new Card(w, h, box);
  draw(c, m, look);
  return c.done();
}

const sheet = new Sheet(2048, 2048), t0 = Date.now();
const lay = (name, x, y, make) => { if (only.length && !only.some((o) => name.startsWith(o))) return; const p = bleed(plain(make())); sheet.lay(p, x, y); show(`${to}/${name}.png`, p); console.log(name, Date.now() - t0, 'ms'); };
const lazy = (f) => { let v; return () => (v ??= f()); };
const needles = lazy(() => { const s = twigsOf('fir_tree_01', 'twig'); console.log('twigs', s.list.map((r) => `${r.u0.toFixed(2)},${r.v0.toFixed(2)}-${r.u1.toFixed(2)},${r.v1.toFixed(2)} ${green(s.look, r).toFixed(2)}`).join(' | ')); return s; }), lance = (t) => Math.min(1, 0.35 + t * 3.2) * (1 - t) ** 0.7 * 1.15;
const maple = lazy(() => leavesOf('LeafSet010')), oval = lazy(() => leavesOf('LeafSet024')), glossy = lazy(() => leavesOf('LeafSet022'));
const fern = lazy(() => skin(`${M}/fern_02/textures/fern_02_diff_2k.jpg`, `${M}/fern_02/textures/fern_02_nor_gl_2k.jpg`, `${M}/fern_02/textures/fern_02_alpha_2k.png`));

lay('fir-a', 0, 0, () => bough(needles(), 1024, 512, { wide: 2.6, long: 0.3, step: 0.055, every: 0.12, outline: (t) => lance(t) * (0.8 + 0.2 * Math.sin(t * 23)), at: 11 }));
lay('fir-b', 0, 512, () => bough(needles(), 1024, 512, { wide: 2.6, long: 0.3, step: 0.055, every: 0.14, outline: (t) => lance(t) * (0.72 + 0.28 * Math.sin(t * 17)), at: 12 }));
lay('fir-side', 0, 1024, () => bough(needles(), 1024, 384, { wide: 2.6, long: 0.3, step: 0.08, every: 0.11, outline: (t) => 0.55 + 0.4 * Math.sin(t * 9 + 1) * (1 - t), hang: 1, at: 13 }));
lay('cedar', 0, 1408, () => cedar(1024, 320, 2, 1, 3));
lay('hemlock', 0, 1728, () => bough(needles(), 1024, 320, { wide: 2, long: 0.17, step: 0.034, every: 0.085, outline: lance, at: 14 }));
lay('big-a', 1024, 0, () => spray(maple(), 512, 512, { wide: 1.5, long: 0.36, step: 0.17, pairs: true, sides: 5, at: 1 }));
lay('big-b', 1536, 0, () => spray(maple(), 512, 512, { wide: 1.5, long: 0.34, step: 0.16, pairs: true, sides: 6, at: 2 }));
lay('lobed-a', 1024, 512, () => spray(maple(), 512, 512, { wide: 1.1, long: 0.155, step: 0.085, pairs: true, sides: 8, at: 3 }));
lay('lobed-b', 1536, 512, () => spray(maple(), 512, 512, { wide: 1.1, long: 0.15, step: 0.08, pairs: true, sides: 9, at: 4 }));
lay('oval-a', 1024, 1024, () => spray(oval(), 512, 512, { wide: 0.9, long: 0.098, step: 0.042, sides: 9, at: 5 }));
lay('oval-b', 1536, 1024, () => spray(oval(), 512, 512, { wide: 0.9, long: 0.094, step: 0.04, sides: 10, at: 6 }));
lay('glossy', 1024, 1536, () => spray(glossy(), 512, 512, { wide: 0.8, long: 0.17, step: 0.06, whorl: 9, sides: 9, bend: 0.2, fold: 0.1, at: 7 }));
lay('frond-a', 1536, 1536, () => part(fern(), [0.075, 0.1, 0.25, 0.96], 512, 128));
lay('frond-b', 1536, 1664, () => part(fern(), [0.3, 0.02, 0.46, 0.77], 512, 128));
lay('fern', 1536, 1792, () => whole('fern_02', 0, 512, 256, [-0.52, -0.02, 0.48, 0.48]));
sheet.save(`${to}/cards`);
console.log('all', Date.now() - t0, 'ms');
