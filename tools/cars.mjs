// Turns vehicles from the Gazebo Fuel library into what the game loads: src/assets/cars/cars.bin and one picture for each.
// Get Hatchback, Prius Hybrid, Pickup, SUV, Bus, Ambulance, Fire truck and TruckBox (all by OpenRobotics) from https://app.gazebosim.org/fuel,
// unpack each into a folder of its own (Fire_truck for Fire truck), then: node tools/cars.mjs <folder>. Needs ffmpeg and cwebp.
import { mkdirSync, readFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import { covered, packer, picture, save, spread } from './pack.mjs';

const from = process.argv[2], to = 'src/assets/cars', S = 1024, W = 1280;
mkdirSync(to, { recursive: true });
const { put, write } = packer(); await MeshoptSimplifier.ready;
const small = 'Hatchback/materials/textures/wheels3.png', big = 'SUV/materials/textures/wheels_01.png';

/**
 * What to make of each. long: metres. flip: its nose points the other way. round: how finely the body is rounded.
 * rim: which wheel picture, which quarter of it, how much of that is rim. glass: boxes in the picture (left, top, right, bottom) with the least and most light that glass has in them.
 * coat: where there is paint that may have any colour, if the picture itself does not say. hide: badges, painted over with what is at the given distance from them.
 */
const CARS = [
  { id: 'hatchback', mesh: 'Hatchback/meshes/hatchback.obj', body: 'Hatchback/materials/textures/hatchback.png', long: 4.05, round: 3, rim: [small, 1, 1, 0.74], glass: [[230, 115, 385, 750, 0.36, 1], [330, 535, 523, 815, 0, 1], [755, 695, 930, 830, 0, 1]] },
  { id: 'saloon', mesh: 'Prius_Hybrid/meshes/Hybrid.obj', body: 'Prius_Hybrid/materials/textures/Hybrid.png', long: 4.62, round: 3, rim: [small, 0, 0, 0.76], glass: [[205, 105, 305, 730, 0.36, 1], [270, 80, 445, 222, 0.3, 1], [280, 515, 445, 775, 0.3, 1], [668, 836, 900, 890, 0, 0.35]] },
  { id: 'pickup', mesh: 'Pickup/meshes/pickup.dae', body: 'Pickup/materials/textures/pickup_diffuse.jpg', long: 5.75, flip: true, round: 2, rim: [big, 1, 0, 0.64], glass: [[284, 18, 598, 113, 0, 0.3], [405, 519, 592, 707, 0, 0.3], [608, 519, 697, 628, 0, 0.3], [846, 519, 927, 680, 0, 0.3]], coat: [[0, 0, 1024, 292], [196, 519, 928, 712], [92, 826, 292, 962]], hide: [[256, 872, 291, 900, -40]] },
  { id: 'offroad', mesh: 'SUV/meshes/suv.obj', body: 'SUV/materials/textures/suv.png', long: 4.9, flip: true, round: 2, rim: [big, 1, 1, 0.62], glass: [[18, 905, 218, 1006, 0, 0.3], [245, 905, 402, 1006, 0, 0.3], [434, 905, 618, 1006, 0, 0.3], [576, 251, 684, 470, 0, 0.3], [652, 112, 822, 209, 0, 0.3], [430, 251, 563, 368, 0, 0.3]], hide: [[574, 812, 624, 842, -60], [808, 852, 858, 872, -56]] },
  { id: 'truck', mesh: 'TruckBox/meshes/truck.obj', body: 'TruckBox/meshes/TruckBox_Diffuse.png', long: 6.3, flip: true, round: 1, rim: [big, 0, 0, 0.6], glass: [[505, 0, 1024, 312, 0.45, 1], [842, 312, 1024, 412, 0.45, 1]], coat: [[0, 0, 400, 512]] },
  { id: 'bus', mesh: 'Bus/meshes/bus.obj', body: 'Bus/materials/textures/bus.png', long: 12.2, round: 2, rim: [big, 0, 0, 0.6], glass: [[0, 356, 450, 476, 0.24, 1], [450, 356, 545, 640, 0.24, 1], [515, 318, 714, 524, 0, 1], [160, 716, 728, 842, 0.24, 1], [8, 672, 124, 812, 0.2, 0.72, 'any']] },
  { id: 'ambulance', mesh: 'Ambulance/meshes/ambulance.obj', body: 'Ambulance/materials/textures/ambulance.png', long: 7, round: 2, rim: [big, 0, 0, 0.6], lift: true, glass: [[684, 757, 848, 864, 0, 1], [272, 110, 452, 286, 0, 1], [643, 175, 722, 260, 0, 0.3]], coat: [] },
  { id: 'fire', mesh: 'Fire_truck/meshes/fire_truck.obj', body: 'Fire_truck/materials/textures/fire_truck.png', long: 10.4, flip: true, round: 1, rim: [big, 0, 0, 0.6], glass: [[736, 496, 975, 570, 0, 0.22], [556, 822, 695, 896, 0, 0.3]], coat: [], hide: [[12 + 540, 985, 580, 1006, -34]] },
];

const nums = (s) => s.trim().split(/\s+/).map(Number);
/** The same body with a few large triangles, for the far end of the street. Each keeps the picture of the triangles it stands for. */
function coarse(tris, most) {
  const seen = new Map(), P = [], I = [], own = []; for (const { c } of tris) for (const v of c) { const k = v.p.map((x) => x.toFixed(3)).join(); let at = seen.get(k); if (at === undefined) { at = P.length / 3; seen.set(k, at); P.push(...v.p); own.push([]); } own[at].push(v); I.push(at); }
  const index = MeshoptSimplifier.simplifySloppy(new Uint32Array(I), new Float32Array(P), 3, null, most * 3, 1)[0], out = [], mid = (q) => [0, 1, 2].map((k) => (q[0].p[k] + q[1].p[k] + q[2].p[k]) / 3), mids = tris.map((t) => mid(t.c));
  for (let i = 0; i < index.length; i += 3) {
    const p = [0, 1, 2].map((k) => P.slice(index[i + k] * 3, index[i + k] * 3 + 3)), u = p[1].map((x, k) => x - p[0][k]), v = p[2].map((x, k) => x - p[0][k]), n = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]), m = p[0].map((x, k) => (x + p[1][k] + p[2][k]) / 3);
    if (!n.every(Number.isFinite)) continue;
    let best = 1e9, like = tris[0]; mids.forEach((q, k) => { const t = tris[k], d = (q[0] - m[0]) ** 2 + (q[1] - m[1]) ** 2 + (q[2] - m[2]) ** 2 + 0.6 * (1 - dot(unit([0, 1, 2].map((a) => t.c[0].n[a] + t.c[1].n[a] + t.c[2].n[a])), n)); if (d < best) { best = d; like = t; } });
    const t = [0, 1].map((k) => (like.c[0].t[k] + like.c[1].t[k] + like.c[2].t[k]) / 3); out.push({ name: like.name, c: p.map((q) => ({ p: q, n, t, part: like.c[0].part, hub: [0, 0] })) });
  }
  return out;
}
/** Triangles with their three corners (place, direction, picture) and the name of what they belong to. */
function readObj(f) {
  const v = [], n = [], t = [], tris = []; let name = '';
  for (const l of readFileSync(f, 'utf8').split('\n')) {
    const p = l.trim().split(/\s+/);
    if (p[0] === 'v') v.push(p.slice(1, 4).map(Number)); else if (p[0] === 'vn') n.push(p.slice(1, 4).map(Number)); else if (p[0] === 'vt') t.push([+p[1], 1 - p[2]]);
    else if (p[0] === 'o' || p[0] === 'g') name = p.slice(1).join(' '); else if (p[0] === 'f') { const c = p.slice(1).map((q) => { const [a, b, d] = q.split('/').map((x, k) => (x ? (+x < 0 ? [v, t, n][k].length + +x : x - 1) : -1)); return { p: v[a], t: t[b] ?? [0, 0], n: n[d] ?? [0, 0, 1] }; }); for (let i = 2; i < c.length; i++) tris.push({ name, c: [c[0], c[i - 1], c[i]] }); }
  }
  return tris;
}
function readDae(f) {
  const x = readFileSync(f, 'utf8'), src = new Map(), tris = [];
  for (const [, id, body] of x.matchAll(/<source id="([^"]+)"[^>]*>([\s\S]*?)<\/source>/g)) { const a = body.match(/<float_array[^>]*>([\s\S]*?)<\/float_array>/), st = body.match(/stride="(\d+)"/); if (a) src.set(id, { a: nums(a[1]), s: +(st?.[1] ?? 3) }); }
  for (const [, id, s] of x.matchAll(/<vertices id="([^"]+)">\s*<input semantic="POSITION" source="#([^"]+)"/g)) src.set(id, src.get(s));
  for (const [, mat, body] of x.matchAll(/<triangles material="([^"]+)"[^>]*>([\s\S]*?)<\/triangles>/g)) {
    const inputs = [...body.matchAll(/<input ([^>]*)>/g)].map(([, q]) => ({ k: q.match(/semantic="(\w+)"/)[1], o: +q.match(/offset="(\d+)"/)[1], s: src.get(q.match(/source="#([^"]+)"/)[1]), set: q.match(/set="(\d+)"/)?.[1] })), wide = Math.max(...inputs.map((i) => i.o)) + 1, p = nums(body.match(/<p>([\s\S]*?)<\/p>/)[1]);
    const get = (at, k) => { const i = inputs.find((q) => q.k === k), j = p[at * wide + i.o] * i.s.s; return i.s.a.slice(j, j + i.s.s); };
    for (let i = 0; i < p.length / wide; i += 3) tris.push({ name: mat, c: [0, 1, 2].map((k) => { const t = get(i + k, 'TEXCOORD'); return { p: get(i + k, 'VERTEX'), n: get(i + k, 'NORMAL'), t: [t[0], 1 - t[1]] }; }) });
  }
  return tris;
}
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
const key = (p) => p.map((x) => Math.round(x * 2000)).join();

/** Rounds a body of flat triangles: each becomes a curved patch that follows the directions at its corners, cut into n by n. */
function rounded(tris, n) {
  if (n < 2) return tris;
  const edge = new Map(), put_ = (a, b, q) => { const k = key(a) + '|' + key(b), e = edge.get(k); if (e) { e.p = add(e.p, q); e.n++; } else edge.set(k, { p: q, n: 1 }); };
  const third = (A, B) => { const w = dot(add(B.p, A.p, -1), A.n) * 0.85; return add([0, 1, 2].map((i) => (2 * A.p[i] + B.p[i]) / 3), A.n, -w / 3); };
  for (const { c } of tris) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { put_(c[a].p, c[b].p, third(c[a], c[b])); put_(c[b].p, c[a].p, third(c[b], c[a])); }
  const mid = (A, B) => { const e = edge.get(key(A.p) + '|' + key(B.p)); return e.p.map((x) => x / e.n); };
  return tris.flatMap(({ name, c }) => {
    const [A, B, C] = c, b = { a2b: mid(A, B), ab2: mid(B, A), b2c: mid(B, C), bc2: mid(C, B), c2a: mid(C, A), ca2: mid(A, C) }, E = Object.values(b).reduce((s, q) => add(s, q), [0, 0, 0]).map((x) => x / 6), V = [0, 1, 2].map((i) => (A.p[i] + B.p[i] + C.p[i]) / 3), M = E.map((x, i) => x + (x - V[i]) / 2);
    const at = (i, j) => { const u = i / n, v = j / n, w = 1 - u - v; return { p: [0, 1, 2].map((k) => A.p[k] * w ** 3 + B.p[k] * u ** 3 + C.p[k] * v ** 3 + 3 * (b.a2b[k] * w * w * u + b.ab2[k] * w * u * u + b.ca2[k] * w * w * v + b.b2c[k] * u * u * v + b.c2a[k] * w * v * v + b.bc2[k] * u * v * v) + 6 * M[k] * w * u * v), n: unit([0, 1, 2].map((k) => A.n[k] * w + B.n[k] * u + C.n[k] * v)), t: [0, 1].map((k) => A.t[k] * w + B.t[k] * u + C.t[k] * v) }; };
    const out = [];
    for (let i = 0; i < n; i++) for (let j = 0; i + j < n; j++) { out.push({ name, c: [at(i, j), at(i + 1, j), at(i, j + 1)] }); if (i + j < n - 1) out.push({ name, c: [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] }); }
    return out;
  });
}

const BODY = 0, GLASS = 1, RUBBER = 2, RIM = 3, PLATE = 4, DARK = 5;
/** A wheel of its own: a tyre with a round shoulder and a dished rim that carries the picture. */
function wheel(q, side, segs, rimShare) {
  const { y, z, r, x, wide } = q, out = [], far = segs === 6, f = far ? 1 : 0.655, ring = (rad, off, part, nr, nx) => ({ rad, off, part, nr, nx });
  if (far) rimShare = 0.98;
  // From the middle of the rim outwards and over the tread: how far out, how deep (from the outer face, in metres), which way it looks.
  const lip = ring(f, 0.008, RIM, -0.5, 1), rim = [ring(0, 0.03, RIM, 0, 1)], tyre = [{ ...lip, part: RUBBER, nr: 0 }];
  if (segs > 9) {
    rim.push(ring(0.5, 0.045, RIM, 0.12, 1));
    tyre.push(ring(0.83, -0.004, RUBBER, 0.23, 1), ring(0.966, 0.016, RUBBER, 1, 0.75));
  }
  rim.push(lip);
  if (!far) tyre.push(ring(1, 0.05, RUBBER, 1, 0.05));
  tyre.push(ring(1, wide - 0.04, RUBBER, 1, -0.12));
  if (segs > 9) tyre.push(ring(0.89, wide, RUBBER, 0.22, -1));
  // The back of the wheel faces the other way. Close it even in the distance.
  const back = [{ ...tyre.at(-1), nr: 0, nx: -1 }, ring(0, wide - 0.012, RUBBER, 0, -1)];
  const strips = [rim, tyre, back];
  for (const strip of strips) for (let k = 0; k + 1 < strip.length; k++) for (let i = 0; i < segs; i++) {
    const at = (g, j) => { const a = (j / segs) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return { p: [side * (x - g.off), y + s * g.rad * r, z + c * g.rad * r], n: unit([side * g.nx, s * g.nr, c * g.nr]), t: strip === back ? [g.rad, 0] : [(S + 128 + side * c * (g.rad / f) * rimShare * 126) / W, (128 - s * (g.rad / f) * rimShare * 126) / S], part: g.part, hub: [y, z] }; };
    const [a, b, c, d] = [at(strip[k], i), at(strip[k + 1], i), at(strip[k + 1], i + 1), at(strip[k], i + 1)], put2 = (l) => out.push({ c: side > 0 ? l : [l[0], l[2], l[1]] });
    if (strip[k + 1].rad) put2([a, c, b]); if (strip[k].rad) put2([a, d, c]);
  }
  return out;
}

// Round the opening itself, including the duplicate vertices where the paint meets the liner.
// Clearance above and beside each tyre. The boxy SUV has square flares.
function fenders(id, tris, wheels) {
  const gaps = { hatchback: [[.032, .047], [.061, .055]], saloon: [[.05, .077], [.044, .055]], pickup: [[.096, .069], [.09, .066]] }[id];
  if (!gaps) return;
  const lining = new Set(), vertices = new Set();
  for (const { c } of tris) for (const v of c) { vertices.add(v); if (v.part === DARK) lining.add(key(v.p)); }
  for (const v of vertices) {
    const [x, y, z] = v.p;
    if (!lining.has(key(v.p))) continue;
    const w = wheels.find((q) => x * q.side > 0 && Math.abs(z - q.z) < 1.5 * q.r);
    if (!w || y <= w.y) continue;
    const [top, side] = gaps[+(w.z > 0)], a = y - w.y, b = z - w.z;
    const scale = 1 / Math.hypot(a / (w.r + top), b / (w.r + side));
    const k = 1 + (scale - 1) * Math.min(1, a / .12);
    v.p = [x, w.y + a * k, w.z + b * k];
  }
}

// Height, distance from centre and slope at the front and back, measured across both bumper meshes.
const BUMPERS = {
  hatchback: [[.475, 2.033, .09], [.715, 1.978, -.17]], saloon: [[.46, 2.32, .1], [.77, 2.242, -.4]],
  pickup: [[.575, 2.871, .18], [.82, 2.808, 0]], offroad: [[.735, 2.461, .22], [.889, 2.461, 0]],
  truck: [[.56, 3.154, 0], [.81, 3.115, 0]], bus: [[.74, 5.883, 0], [.74, 6.127, 0]],
  ambulance: [[.735, 3.513, 0], [.75, 3.199, 0]], fire: [[.54, 5.204, 0], [.71, 4.779, 0]],
};
function mounts(id) {
  const out = [], quad = (a, b, c, d) => out.push({ c: [a, b, c] }, { c: [a, c, d] });
  BUMPERS[id].forEach(([y, depth, slope], i) => {
    const end = i * 2 - 1, face = unit([0, -slope, end]), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    // The two offsets in hub let the plate and bracket change size together from one country to the next.
    const at = (j, n = face, back = 0) => {
      const [x, v] = corners[j], h = v * .07625 / Math.hypot(1, slope), z = end * h * slope;
      return { p: [x * .1525 * end, y + h, end * (depth - back) + z], n, t: [(x + 1) / 2, (v + 1) / 2], part: n === face ? PLATE : 6, hub: [h, z] };
    };
    quad(at(0), at(1), at(2), at(3));
    // Dark returns reach into the bumper even where it curves away from the corners.
    [[0, -1, 0], [end, 0, 0], [0, 1, 0], [-end, 0, 0]].forEach((n, j) => {
      const k = (j + 1) % 4;
      quad(at(j, n), at(j, n, .06), at(k, n, .06), at(k, n));
    });
  });
  return out;
}

const fleet = [];
for (const car of CARS) {
  const raw = (car.mesh.endsWith('dae') ? readDae : readObj)(`${from}/${car.mesh}`).filter((t) => !/interior|steer/i.test(t.name));
  // Metres, on the ground, its nose to -z.
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const { c } of raw) for (const { p } of c) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
  const size = hi.map((x, i) => x - lo[i]), along = size[0] > size[1] ? 0 : 1, k = car.long / size[along], s = car.flip ? -1 : 1, mid = lo.map((x, i) => (x + hi[i]) / 2);
  const turn = (v) => (along ? [-s * v[0], v[2], s * v[1]] : [s * v[1], v[2], s * v[0]]);
  for (const t of raw) for (const c of t.c) { c.p = turn(c.p.map((x, i) => (x - (i === 2 ? lo[2] : mid[i])) * k)); c.n = unit(turn(c.n)); }
  // All in one piece? Then a wheel is whatever hangs together, stands on the ground and is about as high as it is long.
  if (!raw.some((t) => /wheel/i.test(t.name))) {
    const top = new Map(), find = (q) => { while (top.get(q) !== q) q = top.get(q); return q; }, id = (v) => v.p.map((x) => x.toFixed(3)).join();
    for (const { c } of raw) { const q = c.map(id); for (const x of q) if (!top.has(x)) top.set(x, x); const r = find(q[0]); top.set(find(q[1]), r); top.set(find(q[2]), r); }
    const lumps = new Map(); for (const t of raw) { const r = find(id(t.c[0])); lumps.set(r, [...(lumps.get(r) ?? []), t]); }
    for (const l of lumps.values()) { const P = l.flatMap((t) => t.c.map((v) => v.p)), span = (i) => Math.max(...P.map((q) => q[i])) - Math.min(...P.map((q) => q[i])); if (Math.min(...P.map((q) => q[1])) < 0.06 && span(1) > 0.4 && span(1) < 1.2 && Math.abs(span(2) / span(1) - 1) < 0.15) for (const t of l) t.name = 'wheel'; }
  }
  const shape = raw.filter((t) => !/wheel/i.test(t.name) || /truck_/i.test(t.name)), old = raw.filter((t) => !shape.includes(t));

  // Where are the wheels? One for each heap of triangles on each side.
  const heaps = [];
  for (const { c } of old) { const m = [0, 1, 2].map((i) => (c[0].p[i] + c[1].p[i] + c[2].p[i]) / 3), side = Math.sign(m[0]); let h = heaps.find((q) => q.side === side && c.some((v) => Math.abs(v.p[2] - q.z) < 0.62 * q.r + 0.25)); if (!h) heaps.push((h = { side, z: m[2], r: 0.35, p: [] })); h.p.push(...c.map((v) => v.p)); h.z = (Math.min(...h.p.map((p) => p[2])) + Math.max(...h.p.map((p) => p[2]))) / 2; }
  const wheels = heaps.filter((h) => h.p.length > 60).map((h) => { const X = h.p.map((p) => Math.abs(p[0])), Y = h.p.map((p) => p[1]), r = (Math.max(...Y) - Math.min(...Y)) / 2; return { side: h.side, y: Math.min(...Y) + r, z: h.z, r, x: Math.max(...X), wide: Math.min(0.34, Math.max(...X) - Math.min(...X)) }; });

  // The picture. Alpha says what a point is: 0 glass, half anything that keeps its colour, 1 paint.
  const pic = picture(`${from}/${car.body}`, S), all = new Uint8Array(W * S * 4), cover = new Uint8Array(W * S);
  const inside = (b, x, y) => x >= b[0] && y >= b[1] && x < b[2] && y < b[3];
  for (const [x0, y0, x1, y1, far] of car.hide ?? []) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) pic.copyWithin((y * S + x) * 4, (y * S + x + far) * 4, (y * S + x + far) * 4 + 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4; let [r, g, b, a] = pic.subarray(i, i + 4); const L = (0.3 * r + 0.59 * g + 0.11 * b) / 255, grey = Math.max(r, g, b) - Math.min(r, g, b) < 26;
    const pane = car.glass.some((q) => inside(q, x, y) && L >= q[4] && L <= q[5] && (q[6] || a < 128 || car.coat));
    const paint = car.coat ? car.coat.some((q) => inside(q, x, y)) && grey : a > 127;
    if (car.lift && grey && !pane) [r, g, b] = [r, g, b].map((v) => Math.min(238, v < 60 ? v : v * 1.62));
    all.set([r, g, b, pane ? 0 : paint ? 255 : 128], (y * W + x) * 4);
  }
  // Paint reaches a little over its edge, and every window has a dark seal around it: without them there are pale lines around both.
  const is = (k) => { const a = all[k * 4 + 3]; return a > 200 ? 2 : a < 40 ? 0 : 1; }, kinds = new Uint8Array(W * S).map((_, k) => is(k));
  // The outlines of the windows are drawn in steps. Rounding them off: a point belongs to what most of the points around it belong to.
  const soft = (from, r) => { const run = (a, step) => { const o = new Float32Array(W * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0, n = 0; for (let d = -r; d <= r; d++) { const u = step === 1 ? x + d : y + d; if (u < 0 || u >= S) continue; const f = r + 1 - Math.abs(d); v += a[y * W + x + d * step] * f; n += f; } o[y * W + x] = v / n; } return o; }; return run(run(from, 1), W); };
  const glassy = soft(Float32Array.from(kinds, (v) => +(v === 0)), 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * W + x; if (glassy[k] > 0.5) kinds[k] = 0; else if (kinds[k] === 0) { kinds[k] = 1; all.set([13, 13, 14, 128], k * 4); } }
  const beside = (k, what, r) => { const x = k % W, y = (k - x) / W; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (x + i >= 0 && x + i < S && y + j >= 0 && y + j < S && kinds[k + j * W + i] === what) return true; return false; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = y * W + x, [r, g, b] = all.subarray(k * 4, k * 4 + 3), grey = Math.max(r, g, b) - Math.min(r, g, b) < 30;
    if (kinds[k] === 1 && grey && beside(k, 2, 3)) all[k * 4 + 3] = 255;
    if (kinds[k] === 0) { const rim = beside(k, 2, 4) || beside(k, 1, 2); all.set(rim ? [13, 13, 14, 128] : [20, 22, 24, 0], k * 4); }
  }
  // And the edge itself goes from one to the other over a few points.
  const edge = Array.from({ length: 4 }, (_, i) => soft(Float32Array.from({ length: W * S }, (_, k) => all[k * 4 + i]), 2));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * W + x; if (glassy[k] > 0.02 && glassy[k] < 0.999 || (kinds[k] !== 0 && beside(k, 0, 6))) all.set(edge.map((e) => Math.round(e[k])), k * 4); }
  // The rim, without the maker's sign in its middle.
  const [file, qx, qy, share] = car.rim, rims = picture(`${from}/${file}`, 512);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const d = Math.hypot(x - 127.5, y - 127.5), i = ((y + qy * 256) * 512 + x + qx * 256) * 4, cap = car.rim[0] === big && qx === 0 ? 0 : 15, c = d < cap ? [0, 1, 2].map(() => 122 - d * 1.5 + (127 - y) * 0.9 - (d > cap - 2 ? 60 : 0)) : rims.subarray(i, i + 3); all.set([...c, 128], (y * W + S + x) * 4); cover[y * W + S + x] = 1; }

  const T = [], ids = []; for (const { c } of shape) for (const v of c) { v.t = [(v.t[0] - Math.floor(v.t[0] - 1e-6)) * S / W, v.t[1] - Math.floor(v.t[1] - 1e-6)]; ids.push(T.length / 2); T.push(...v.t); }
  const pane = new Float32Array(shape.length), many = new Float32Array(shape.length);
  covered(ids, T, W, S, (k, i) => { cover[k] = 1; many[i / 3]++; if (all[k * 4 + 3] < 40) pane[i / 3]++; });
  spread(all, cover, W, S, 12, (a, b) => (a % W < S) === (b % W < S));
  save(all, W, S, `${to}/${car.id}`, 82, 100);

  // The room behind the windows.
  const cab = [1e9, -1e9, 1e9, -1e9, 0]; shape.forEach((t, i) => { if ((/window/i.test(t.name) || pane[i] > many[i] * 0.6) && t.c.every(({ p }) => p[1] > size[2] * k * 0.42)) for (const { p } of t.c) { cab[0] = Math.min(cab[0], p[1]); cab[1] = Math.max(cab[1], p[1]); cab[2] = Math.min(cab[2], p[2]); cab[3] = Math.max(cab[3], p[2]); cab[4] = Math.max(cab[4], Math.abs(p[0])); } });

  if (cab[0] > 1e8) cab.splice(0, 5, 1.4, 2.2, -car.long / 2, -car.long / 2 + 1.6, 0.9);

  const plates = mounts(car.id), round = rounded(shape, car.round);
  // Whatever looks at a wheel from close by is the lining of its arch, and dark.
  const arch = (t) => wheels.some((w) => t.c.every(({ p, n }) => { const y = w.y - p[1], z = w.z - p[2], d = Math.hypot(y, z); return Math.sign(p[0]) === w.side && d < w.r * 1.5 && (n[1] * y + n[2] * z) / d > 0.25; }));
  const mark = (t) => { const dark = arch(t); for (const v of t.c) { v.part = /window/i.test(t.name) ? GLASS : dark ? DARK : BODY; v.hub = [0, 0]; } return t; };
  round.forEach(mark);
  fenders(car.id, round, wheels);
  const lods = [[...round, ...wheels.flatMap((w) => wheel(w, w.side, 28, share)), ...plates], [...shape.map(mark), ...wheels.flatMap((w) => wheel(w, w.side, 9, share)), ...plates], [...coarse(shape.map(mark), 170), ...wheels.flatMap((w) => wheel(w, w.side, 6, share))]].map((tris) => {
    const seen = new Map(), P = [], N = [], U = [], K = [], Hub = [], I = [];
    for (const { c } of tris) for (const v of c) {
      const id = [...v.p.map((x) => Math.round(x * 2000)), ...v.n.map((x) => Math.round(x * 40)), Math.round(v.t[0] * 5000), Math.round(v.t[1] * 5000), v.part].join();
      let at = seen.get(id);
      if (at === undefined) { at = P.length / 3; seen.set(id, at); P.push(...v.p.map((x) => Math.round(x * 4000))); N.push(...v.n.map((x) => Math.round(x * 127))); U.push(...v.t.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 65535))); K.push(v.part); Hub.push(...v.hub.map((x) => Math.round(x * 4000))); }
      I.push(at);
    }
    return { pos: put(new Int16Array(P)), nor: put(new Int8Array(N)), uv: put(new Uint16Array(U)), part: put(new Uint8Array(K)), hub: put(new Int16Array(Hub)), index: put(new Uint16Array(I)), tris: I.length / 3 };
  });
  const box = shape.flatMap((t) => t.c.map((v) => v.p)), width = Math.max(...box.map((p) => Math.abs(p[0]))) * 2, tall = Math.max(...box.map((p) => p[1]));
  fleet.push({ id: car.id, long: car.long, wide: +width.toFixed(2), high: +tall.toFixed(2), cabin: cab.map((x) => +x.toFixed(3)), lods });
  console.log(car.id, `${car.long} x ${width.toFixed(2)} x ${tall.toFixed(2)} m`, 'triangles', lods.map((l) => l.tris).join('/'), 'wheels', wheels.map((w) => `${w.side > 0 ? 'R' : 'L'}${w.z.toFixed(2)} r${w.r.toFixed(2)}`).join(' '), 'cabin', fleet.at(-1).cabin.join(), 'plates', plates.length / 10);
}
write(`${to}/cars.bin`, { cars: fleet });
