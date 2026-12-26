import { Body, BONES } from './poses';

// What people wear on their heads and carry about. It is fitted to each of them once, and lies in the same shape as the body:
// the graphics card folds away what somebody does not have. So a crowd with hats and bags is still one draw for each person.

/** Each thing has a number, from 3 on in the zones of a body (see tools/people.mjs), and a bit that says who has it. What many have comes first: a drawing stops after the last thing that anybody has. */
export const KIT = ['collar', 'hood', 'pack', 'beanie', 'cup', 'phone', 'purse', 'cap', 'scarf', 'helmet', 'umbrella', 'guitar', 'apron'] as const;
// Visitors can use the last spot of the everyday kit for their own things.
export const WINTER_KIT = [...KIT, 'goggles', 'skis', 'board'] as const;
export type Item = (typeof KIT)[number];
export const bit = (k: (typeof WINTER_KIT)[number]) => 1 << WINTER_KIT.indexOf(k);
/** Where a thing gets its colour from: the hat's, the bag's or the jacket's, or one of a few that never change. The shader in people.ts has the same list. */
const HAT = 0, BAG = 1, TOP = 2, DARK = 3, PAPER = 4, KRAFT = 5, STEEL = 6, WOOD = 7, SCREEN = 8;

type V = [number, number, number];
export interface Shape { pos: ArrayLike<number>; nor: ArrayLike<number>; joint: ArrayLike<number>; weight: ArrayLike<number>; wear: ArrayLike<number>; index: ArrayLike<number> }
/** Points of the things: each hangs on one bone. ink: which colour, and how bright. */
export interface Extra { pos: number[]; nor: number[]; joint: number[]; ink: number[]; zone: number[]; index: number[] }

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Collects surfaces. A sheet is a net of points, rows by columns; its normals come from the net itself. */
export class Sewing {
  readonly out: Extra = { pos: [], nor: [], joint: [], ink: [], zone: [], index: [] };
  zone = 0; joint = 0;
  net(rows: V[][], ink: number, shade: number | ((j: number, i: number) => number) = 1, round = true, flip = false) {
    const o = this.out, base = o.pos.length / 3, n = rows[0].length, m = rows.length;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const a = rows[j][round ? (i + n - 1) % n : Math.max(0, i - 1)], b = rows[j][round ? (i + 1) % n : Math.min(n - 1, i + 1)], c = rows[Math.max(0, j - 1)][i], d = rows[Math.min(m - 1, j + 1)][i]; let v = unit(cross(sub(b, a), sub(d, c)));
      // At a point where a whole row meets, the way out is the way up.
      if (Math.hypot(...sub(b, a)) < 1e-5 || Math.hypot(...sub(d, c)) < 1e-5) v = unit(sub(rows[j][i], rows[j ? 0 : m - 1][(i + (n >> 1)) % n])); else if (flip) v = [-v[0], -v[1], -v[2]];
      o.pos.push(...rows[j][i]); o.nor.push(...v); o.joint.push(this.joint); o.ink.push(ink, typeof shade === 'number' ? shade : shade(j, i)); o.zone.push(this.zone);
    }
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < (round ? n : n - 1); i++) { const a = base + j * n + i, b = base + j * n + ((i + 1) % n), c = a + n, d = b + n; if (flip) o.index.push(a, c, b, b, c, d); else o.index.push(a, b, c, b, d, c); }
  }
  /** A tube along points, wide and high as told. */
  tube(path: V[], r: number | ((i: number) => number), ink: number, n = 6, flat = 1, up: V = [0, 1, 0]) {
    this.net(path.map((p, i) => { const t = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)])), s = unit(cross(t, up)), u = cross(s, t), q = typeof r === 'number' ? r : r(i); return Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2; return add(add(p, s, Math.cos(a) * q), u, Math.sin(a) * q * flat); }); }), ink, 1, true, true);
  }
  /** Something with round corners: where its middle is, half its size, along three directions. hard: 0 is an egg, near 1 a box. */
  lump(at: V, half: V, ink: number, hard = 0.6, n = 10, m = 6, x: V = [1, 0, 0], y: V = [0, 1, 0], shade: number | ((j: number, i: number) => number) = 1) {
    const e = 1 - hard, z = cross(x, y), pow = (v: number) => Math.sign(v) * Math.abs(v) ** e;
    this.net(Array.from({ length: m + 1 }, (_, j) => { const b = (j / m - 0.5) * Math.PI, cy = pow(Math.cos(b)); return Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * Math.PI * 2; return add(add(add(at, x, half[0] * cy * pow(Math.cos(a))), y, half[1] * pow(Math.sin(b))), z, half[2] * cy * pow(Math.sin(a))); }); }), ink, shade, true, true);
  }
  /** A round body around an axis: how far along it and how wide. */
  lathe(at: V, axis: V, line: [number, number][], ink: number | ((i: number) => number), n = 10) {
    const a = unit(axis), s = unit(cross(a, Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), u = cross(a, s), ring = (y: number, r: number): V[] => Array.from({ length: n }, (_, k) => { const t = (k / n) * Math.PI * 2; return add(add(add(at, a, y), s, Math.cos(t) * r), u, Math.sin(t) * r); });
    for (let i = 1; i < line.length; i++) this.net([ring(...line[i - 1]), ring(...line[i])], typeof ink === 'number' ? ink : ink(i), 1, true, true);
  }
}

/** Where the head is and how far it reaches, hair and all, in every direction. */
export interface Skull { x: number; z: number; top: number; brim: number; reach: (angle: number, y: number) => number; /** Too much hair for a hat. */ wild: boolean }
export function skullOf(s: Shape, joints: ArrayLike<number>): Skull {
  const p: V[] = []; let top = 0; const A = 24;
  for (let i = 0; i < s.wear.length; i++) if ((s.wear[i] >> 2) & 3 && s.wear[i] < 48) { p.push([s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]]); top = Math.max(top, s.pos[i * 3 + 1]); }
  const neck = BONES.indexOf('Head') * 3, mid = p.filter((q) => Math.abs(q[1] - (top - 0.09)) < 0.035), span = (k: number) => [Math.min(...mid.map((q) => q[k])), Math.max(...mid.map((q) => q[k]))], [x0, x1] = span(0), [z0, z1] = span(2), x = (x0 + x1) / 2, z = Math.min((z0 + z1) / 2, joints[neck + 2] + 0.02);
  const cache = new Map<number, number[]>(), ring = (y: number) => {
    const k = Math.round(y * 100); let r = cache.get(k); if (r) return r; r = new Array<number>(A).fill(0);
    for (const q of p) if (Math.abs(q[1] - y) < 0.028) { const dx = q[0] - x, dz = q[2] - z, a = (Math.atan2(dx, -dz) / (Math.PI * 2)) * A, d = Math.hypot(dx, dz); for (const i of [Math.floor(a), Math.ceil(a)]) { const j = (i + A) % A; r[j] = Math.max(r[j], d); } }
    // Holes are filled from both sides, and no ear or lock sticks out alone.
    for (let i = 0; i < A; i++) if (!r[i]) r[i] = Math.max(r[(i + 1) % A], r[(i + A - 1) % A], 0.05);
    r = r.map((v, i) => (r![(i + A - 1) % A] + 2 * v + r![(i + 1) % A]) / 4); cache.set(k, r); return r;
  };
  return { x, z, top, brim: top - 0.098, wild: x1 - x0 > 0.215, reach: (a, y) => { const r = ring(y), f = ((a / (Math.PI * 2) + 1) % 1) * A, i = Math.floor(f); return r[i % A] * (1 - (f - i)) + r[(i + 1) % A] * (f - i); } };
}

/** Everything somebody could have. fine: with all details, or only what one can see across the street. */
export function kit(s: Shape, joints: ArrayLike<number>, fine: boolean, only?: readonly string[], snow?: (w: Sewing, head: Skull, b: Body, fine: boolean) => void): Extra {
  const w = new Sewing(), b = new Body(joints), k = skullOf(s, joints), j = (n: string): V => { const i = BONES.indexOf(n) * 3; return [joints[i], joints[i + 1], joints[i + 2]]; }, size = j('L_Thigh')[1] / 0.93;
  const start = (item: Item, on: string) => { w.zone = KIT.indexOf(item) + 3; w.joint = BONES.indexOf(on); return !only || only.includes(item); };
  /** A cap around the head: heights from the rim up, and how far it stands off. */
  const n = fine ? 20 : 8, shell = (rows: [y: number, off: number, shrink: number][], from = 0, to = 1, tilt = 0): V[][] => rows.map(([y, off, shrink]) => Array.from({ length: n + (to - from < 1 ? 1 : 0) }, (_, i) => { const a = (from + ((to - from) * i) / n) * Math.PI * 2, r = (k.reach(a, Math.min(y, k.top - 0.03)) + off) * shrink; return [k.x + Math.sin(a) * r, y - Math.cos(a) * -tilt, k.z - Math.cos(a) * r] as V; }));
  const crown = (off: number, more: number, rows: number): [number, number, number][] => Array.from({ length: rows }, (_, i) => { const t = (i + 1) / rows, high = k.top + more - k.brim - 0.03; return [k.brim + 0.03 + high * Math.sin(t * Math.PI * 0.5), off, t === 1 ? 0.001 : Math.cos(t * Math.PI * 0.5) ** 0.62]; });
  if (start('beanie', 'Head')) {
    const cuff = shell([[k.brim - 0.004, 0.004, 1], [k.brim - 0.008, 0.013, 1], [k.brim + 0.004, 0.018, 1], [k.brim + 0.034, 0.018, 1], [k.brim + 0.046, 0.011, 1]], 0, 1, 0.012); if (fine) w.net(cuff, HAT, 0.88);
    w.net(shell([[k.brim + (fine ? 0.03 : 0), 0.009, 1], ...crown(0.009, 0.022, fine ? 7 : 3)], 0, 1, 0.012), HAT);
  }
  if (start('cap', 'Head')) {
    // Fit an oval at the hairline. A ponytail hangs behind it, and a hood hides the back of the head.
    const reach = (a: number) => k.reach(a, k.brim + 0.012), side = (reach(Math.PI / 2) + reach(-Math.PI / 2)) / 2, front = reach(0), rear = reach(Math.PI);
    const tied = rear > 1.45 * side, back = tied ? 1.24 * side : rear, mid = k.z + (back - front) / 2;
    const pad = fine ? 0.0055 : 0.0075, wide = side + pad, deep = (front + back) / 2 + pad;
    const brow = k.top - (front < side ? 0.039 : Math.min(0.073, (k.top - j('Head')[1]) / 3)), peak = k.top + 0.014, span = fine ? 3 : 2;
    // Keep the columns close together at the seams so the shading stays narrow.
    const angles = fine ? [0, 8, 30, 52, 60, 68, 90, 112, 120, 128, 159, 168, 180, 192, 201, 232, 240, 248, 270, 292, 300, 308, 330, 352] : [0, 26, 50, 98, 136, 180, 224, 262, 310, 334];
    const profile = fine ? [[0, 1], [0.035, 1], [0.38, 0.982], [0.67, 0.85], [0.87, 0.587], [0.965, 0.31], [1, 0.04]] : [[0, 1], [0.52, 0.952], [0.86, 0.64], [1, 0.001]];
    const panels = angles.map((a) => {
      const rad = a * Math.PI / 180, c = Math.cos(rad), x = Math.sin(rad), rim = brow - (c > 0 ? 0.019 * x * x : 0.019 + 0.009 * c);
      const fill = a <= 90 || a >= 270 ? 0 : tied ? -0.02 * x * x * c : Math.max(0, reach(rad) + pad - Math.hypot(wide * x, deep * c + (front - back) / 2)) + (fine ? 0 : 0.003);
      // Lift the hem between the two back panels for the hair to come out.
      const arch = fine && c < -0.95 ? (a === 180 ? 0.034 : 0.031) : 0;
      return { x: (wide + fill) * x, z: (deep + fill) * c, rim, arch };
    });
    // Ease the crown forward as it rises so the front panels stay fuller.
    const rows = profile.map(([t, r]) => panels.map(({ x, z, rim, arch }): V =>
      [k.x + r * x, rim + (peak - rim) * t + arch * Math.max(0, 1 - 2 * t), mid - r * z - 0.012 * (1 - r) - 0.008 * t * (1 - t)]));
    w.net(rows, HAT, (j, i) => (j ? 1 : 0.62) * (fine && i % 4 === 0 ? 0.73 : 1), true, true);
    if (fine) {
      w.lathe([k.x, peak, mid - 0.012], [0, 1, 0], [[-0.001, 0.0085], [0.003, 0.006], [0.004, 0]], HAT, 6);
      w.net([0, 0.01].map((h) => panels.slice(10, 15).map(({ x, rim, z }): V => [k.x + x, rim + h, mid - z])), HAT, 0.82, false, true);
    }

    // Share the rim so the curved bill meets the crown all the way across.
    const root = [...rows[0].slice(-span), ...rows[0].slice(0, span + 1)], edge = root[span][2];
    const bill = [root, ...(fine ? [[0.49, 1], [0.84, 0.93], [1, 0.67]] : [[1, 0.97]]).map(([t, width]) => root.map(([x, , z]): V => {
      const u = (x - k.x) / (root[span * 2][0] - k.x), d = 0.07 * t - (fine ? 0.012 : 0.026) * u * u * t + (edge - z) * (1 - t);
      return [k.x + (x - k.x) * width, brow - 0.18 * d - 0.02 * (u * width) ** 2, edge - d];
    }))];
    const under = bill.map((row) => row.map((p) => add(p, [0, -0.003, 0])));
    w.net(bill, HAT, 0.94, false); w.net(under, HAT, 0.52, false, true);
    const border = (q: V[][]) => [...q.slice(0, -1).map((r) => r[0]), ...q[q.length - 1], ...q.slice(0, -1).reverse().map((r) => r[span * 2])];
    w.net([border(bill), border(under)], HAT, 0.79, false);
  }
  if (start('hood', 'Head')) {
    // Open at the face, a little pointed behind.
    const low = j('Neck')[1] - 0.02, rows: [number, number, number][] = [0, 0.25, 0.5, 0.72, 0.88, 1].map((t) => { const y = low + (k.top + 0.018 - low) * t; return [y, t < 0.3 ? 0.03 : 0.022, t < 0.8 ? 1 : t < 1 ? 0.82 : 0.12]; }), open = 0.15, net = shell(rows, open, 1 - open);
    for (const r of net) for (const [i, p] of r.entries()) { const back = Math.sin((i / (r.length - 1)) * Math.PI); p[2] += 0.02 * back; if (p[1] > k.top - 0.02) p[2] -= 0.035 * (1 - back); }
    w.net(net, TOP, 0.94, false); if (fine) { w.net(net.map((r) => r.map((p) => [k.x + (p[0] - k.x) * 0.95, p[1], k.z + (p[2] - k.z) * 0.95] as V)), TOP, 0.4, false, true); w.tube([...net.map((r) => r[0]), ...net.map((r) => r[r.length - 1]).reverse()], 0.007, TOP, 5); }
  }
  if (start('helmet', 'Head')) {
    // Ribs run from the brow to the back of the head, and between them are holes for the air. It is long, and higher over the temples.
    const across = fine ? [-1, -0.74, -0.66, -0.48, -0.4, -0.17, -0.09, 0.09, 0.17, 0.4, 0.48, 0.66, 0.74, 1] : [-1, -0.6, 0, 0.6, 1], steps = fine ? 22 : 5, hole = (i: number, t: number) => (fine && (i % 4 === 2 || i % 4 === 3) && i > 1 && i < 12 && t > 0.14 && t < 0.86 && Math.abs(t - 0.4) > 0.05 && Math.abs(t - 0.66) > 0.04 ? 1 : 0);
    const y0 = k.brim + 0.004, wide = Math.max(k.reach(Math.PI / 2, y0), k.reach(-Math.PI / 2, y0)) + 0.02, to = k.reach(0, y0) + 0.026, back = Math.min(0.125, k.reach(Math.PI, y0) + 0.03), high = k.top + 0.027 - y0;
    w.net(across.map((u, i) => Array.from({ length: steps + 1 }, (_, v): V => { const t = v / steps, q = t * Math.PI, f = u * 1.36, c = Math.cos(f), sunk = 1 - 0.09 * hole(i, t) + (fine && !hole(i, t) && Math.abs(u) < 0.7 ? 0.02 * Math.sin(q) : 0), front = Math.cos(q); return [k.x + wide * Math.sin(f) * sunk, y0 + (Math.sin(q) ** 0.8 * high * c ** 0.85 + 0.012 * (1 - c)) * sunk - 0.032 * Math.max(0, -front) * c, k.z + 0.004 - front * (front > 0 ? to : back) * c ** 0.75 * sunk]; })), HAT, (j, i) => (hole(j, i / steps) ? 0.06 : 1), false);
    if (fine) for (const e of [-1, 1]) w.tube([[k.x + e * (k.reach((e * Math.PI) / 2, k.brim) + 0.008), k.brim, k.z], [k.x + e * 0.07, k.brim - 0.09, k.z - 0.02], [k.x, k.brim - 0.128, k.z - 0.045]], 0.0055, DARK, 4);
  }
  // The neck: the hood that lies on the back, and a scarf.
  const neck = j('Neck'), chest = (y: number, z: number, x = 0, wide = 0.03) => { let far = 0; for (let i = 0; i < s.wear.length; i++) if (!((s.wear[i] >> 2) & 3) && Math.abs(s.pos[i * 3 + 1] - y) < 0.03 && Math.abs(s.pos[i * 3] - x) < wide) far = z > 0 ? Math.max(far, s.pos[i * 3 + 2]) : Math.min(far, s.pos[i * 3 + 2]); return far; };
  if (start('collar', 'Spine2')) {
    const back = chest(neck[1] - 0.03, 1);
    w.tube(Array.from({ length: fine ? 11 : 6 }, (_, i) => { const t = i / (fine ? 10 : 5), a = (0.16 + 0.68 * t) * Math.PI * 2; return [neck[0] + Math.sin(a) * 0.092, neck[1] - 0.012 - 0.03 * Math.cos(a) ** 2 * (Math.cos(a) > 0 ? 1 : 0.2) - 0.028 * Math.sin(t * Math.PI), Math.max(neck[2] - Math.cos(a) * 0.082, -0.09) + 0.01 + Math.max(0, back - neck[2] - 0.05) * Math.sin(t * Math.PI) * 0.6] as V; }), (i) => 0.016 + 0.034 * Math.sin((i / (fine ? 10 : 5)) * Math.PI) ** 0.8, TOP, fine ? 8 : 5, 0.72);
  }
  if (start('scarf', 'Neck')) for (const [y, r, t] of fine ? [[0.0, 0.086, 0.031], [0.042, 0.077, 0.026]] : [[0.02, 0.083, 0.035]]) w.tube(Array.from({ length: fine ? 15 : 9 }, (_, i) => { const a = ((i / (fine ? 14 : 8)) * 1.06 + 0.47) * Math.PI * 2; return [neck[0] + Math.sin(a) * r, neck[1] + y + 0.012 * Math.sin(a * 2 + y * 60) - 0.018 * Math.cos(a), neck[2] - 0.012 - Math.cos(a) * r * 0.98] as V; }), t, HAT, fine ? 7 : 4);
  // The body without the arms: how far it reaches at a height, in a direction seen from the spine (0 is the front), and how high the shoulders are.
  const limb = new Set(BONES.map((n, i) => (/Arm|Forearm|Hand|Finger|Head/.test(n) ? i : -1)));
  const reach = (y: number, a: number) => { let far = 0; for (let i = 0; i < s.wear.length; i++) { if ((s.wear[i] >> 2) & 3 || limb.has(s.joint[i * 4]) || Math.abs(s.pos[i * 3 + 1] - y) > 0.03) continue; const x = Math.abs(s.pos[i * 3]), z = s.pos[i * 3 + 2] - neck[2]; if (Math.abs(Math.atan2(x, -z) - a) < 0.2) far = Math.max(far, Math.hypot(x, z)); } return far || 0.16; };
  const girth = (e: number, y: number, a: number, off: number): V => { const r = reach(y, a) + off; return [e * Math.sin(a) * r, y, neck[2] - Math.cos(a) * r]; };
  const shoulder = (x: number) => { let high = 0; for (let i = 0; i < s.wear.length; i++) if (!((s.wear[i] >> 2) & 3) && Math.abs(Math.abs(s.pos[i * 3]) - x) < 0.018 && s.pos[i * 3 + 1] > neck[1] - 0.16 && s.pos[i * 3 + 1] < neck[1] + 0.05) high = Math.max(high, s.pos[i * 3 + 1]); return high || neck[1] - 0.03; };
  if (start('pack', 'Spine2')) {
    const y = j('Spine2')[1] - 0.02 * size, z = chest(y, 1) + 0.012, h = 0.215 * size;
    w.lump([0, y - 0.03, z + 0.075], [0.145 * size, h, 0.078], BAG, 0.62, fine ? 14 : 6, fine ? 8 : 3, [1, 0, 0], [0, 1, 0], (r) => (r < 2 ? 0.8 : 1));
    if (fine) {
      w.lump([0, y - 0.11, z + 0.152], [0.105 * size, 0.1 * size, 0.03], BAG, 0.6, 10, 5, [1, 0, 0], [0, 1, 0], 0.86); w.tube([[-0.03, y + h - 0.035, z + 0.05], [-0.02, y + h - 0.002, z + 0.05], [0.02, y + h - 0.002, z + 0.05], [0.03, y + h - 0.035, z + 0.05]], 0.007, DARK, 5);
      // The straps lie on the chest and go under the arms to the back.
      const x = 0.105 * size, over = shoulder(x), mid = j('L_UpperArm')[2];
      for (const e of [-1, 1]) {
        const at = (dy: number): V => [e * x, over - dy, Math.min(chest(over - dy, -1, e * x, 0.036), chest(over - dy - 0.02, -1, e * x, 0.036)) - 0.011];
        w.tube([[e * x * 0.8, y + h * 0.55, z + 0.02], [e * x * 0.95, over - 0.02, chest(over - 0.06, 1, e * x) * 0.8 + 0.008], [e * x, over + 0.012, mid + 0.01], [e * x, over - 0.012, chest(over - 0.05, -1, e * x) * 0.8 - 0.004], at(0.08), at(0.14), at(0.2), at(0.235),
          ...[0.8, 1.1, 1.45, 1.8, 2.15].map((a, i) => girth(e, over - 0.268 - 0.02 * i, a, 0.011)), [e * 0.1 * size, over - 0.36, z + 0.01]], (i) => (i < 8 ? 0.02 : 0.013), BAG, 5, 0.32, [0, 0.4, -1]);
      }
    }
  }
  if (start('purse', 'Pelvis')) {
    const hip = j('L_Thigh'), y = hip[1] + 0.02, x = -(Math.abs(hip[0]) + 0.135 * size), z = 0.02;
    w.lump([x, y, z], [0.045, 0.11, 0.14], BAG, 0.55, fine ? 12 : 6, fine ? 6 : 3);
    // The strap goes up between the arm and the body and lies over the shoulder.
    if (fine) { const u = 0.118 * size, over = shoulder(u), mid = j('L_UpperArm')[2]; w.tube([-1, 1].flatMap((e) => { const side = [[x, y + 0.09, z + e * 0.09], [x + 0.025, y + 0.19, z + e * 0.075], girth(-1, over - 0.24, e < 0 ? 1.25 : 1.9, 0.009), girth(-1, over - 0.14, e < 0 ? 0.95 : 2.2, 0.009), [-u, over - 0.05, chest(over - 0.05, e, -u, 0.02) + e * 0.007]] as V[]; return e < 0 ? [...side, [-u, over + 0.007, mid] as V] : side.reverse(); }), 0.011, BAG, 4, 0.4, [1, 0, 0]); }
  }
  // In the right hand, as the scan holds it: the fingers' way, the thumb's side and the palm.
  const h = b.rest().hand(1), grip = (f: number, p: number, t = 0): V => add(add(add(h.at, h.fingers, f), h.palm, p), h.thumb, t);
  if (start('cup', 'R_Hand')) { const at = grip(0.088, 0.05, -0.045); w.lathe(at, h.thumb, fine ? [[0, 0.001], [0, 0.027], [0.028, 0.03], [0.028, 0.0325], [0.075, 0.0365], [0.075, 0.0345], [0.098, 0.0365], [0.098, 0.039], [0.106, 0.039], [0.112, 0.034], [0.112, 0.001]] : [[0, 0.028], [0.11, 0.037], [0.11, 0.001]], (i) => (fine && i > 2 && i < 6 ? KRAFT : fine && i > 6 ? DARK : PAPER), fine ? 14 : 6); }
  if (start('phone', 'R_Hand')) { const up = unit(add(h.fingers, h.thumb, 0.55)), side = unit(cross(h.palm, up)), at = add(grip(0.095, 0.03, 0.004), up, 0.012); w.lump(at, [0.036, 0.074, 0.0045], DARK, 0.86, 12, 4, side, up); w.net([-1, 1].map((v) => [-1, 1].map((u) => add(add(add(at, side, u * 0.033), up, v * 0.07), h.palm, 0.0052))), SCREEN, 1, false, false); w.net([-1, 1].map((v) => [-1, 1].map((u) => add(add(add(at, side, u * 0.033), up, v * 0.07), h.palm, 0.0052))), SCREEN, 1, false, true); }
  if (start('umbrella', 'R_Hand')) {
    const at = grip(0.082, 0.03), a = h.thumb, r = 0.56, top = 0.86, s1 = unit(cross(a, h.fingers)), s2 = cross(a, s1), m = fine ? 24 : 8;
    w.lathe(add(at, a, -0.12), a, [[0, 0.013], [0.12, 0.013], [0.12, 0.005], [top + 0.14, 0.005]], (i) => (i < 2 ? WOOD : STEEL), 6);
    const cloth = Array.from({ length: fine ? 6 : 3 }, (_, i) => { const t = i / (fine ? 5 : 2); return Array.from({ length: m }, (_, q) => { const g = (q / m) * Math.PI * 2, rib = Math.abs(((q / m) * 8) % 1 - 0.5) * 2, d = r * Math.sin(t * 1.18) * (1 - 0.05 * (1 - rib) * t), y = top + 0.24 * (Math.cos(t * 1.18) - 1) - 0.012 * (1 - rib) * t; return add(add(add(at, a, y), s1, Math.cos(g) * d), s2, Math.sin(g) * d); }); });
    w.net(cloth, BAG, 1, true, false); w.net(cloth.map((q) => q.map((v) => add(v, a, -0.006))), BAG, 0.55, true, true);
  }
  if (start('guitar', 'Spine2')) {
    const at: V = [0.02, j('Spine2')[1] - 0.2 * size, chest(j('Spine2')[1] - 0.18 * size, -1) - 0.062], x = unit([-0.94, 0.34, 0]), y = unit([0.34, 0.94, 0]);
    for (const [d, a, c] of [[-0.12, 0.19, 0.17], [0.1, 0.145, 0.13]]) w.lump(add(at, x, d), [a, c, 0.048], WOOD, 0.35, fine ? 18 : 8, fine ? 5 : 3, x, y);
    if (fine) { w.lathe(add(add(at, x, 0.05), [0, 0, -1], 0.047), [0, 0, -1], [[0, 0.04], [0.002, 0.04], [0.002, 0.001]], DARK, 14); w.lump(add(at, x, -0.14), [0.012, 0.05, 0.056], DARK, 0.8, 6, 3, x, y); }
    w.lump(add(add(at, x, 0.47), [0, 0, -1], 0.03), [0.26, 0.026, 0.013], DARK, 0.8, 6, 3, x, y); if (fine) w.lump(add(add(at, x, 0.78), [0, 0, -1], 0.022), [0.075, 0.035, 0.01], WOOD, 0.75, 8, 3, x, y);
  }
  // For those who sell: a skirt that hangs from the hips, and a bib with straps over the shoulders.
  const waist = j('Pelvis')[1] + 0.13 * size, belly = neck[2] - Math.min(...[0, 0.06, 0.12, 0.18].map((d) => chest(waist - d, -1, 0, 0.14))), row = (y: number, wide: number, off: number): V[] => Array.from({ length: fine ? 13 : 7 }, (_, i) => { const a = (i / (fine ? 6 : 3) - 1) * wide; return [Math.sin(a) * (0.205 * size + off), y, neck[2] - Math.cos(a) * (belly + off)]; });
  if (start('apron', 'Pelvis')) w.net([0, 0.2, 0.5, 1].map((t) => row(waist - t * 0.47 * size, 1.35 - 0.1 * t, 0.026 + 0.035 * t)), BAG, (_, i) => 0.92 + 0.08 * Math.cos(i * 2.1), false, true);
  if (start('apron', 'Spine1')) {
    const at = (y: number, x: number): V => [x, y, Math.min(...[-0.04, 0, 0.04].map((d) => chest(y + d, -1, x, 0.05))) - 0.026], high = waist + 0.27 * size;
    w.net([0, 0.3, 0.65, 1].map((t) => Array.from({ length: fine ? 7 : 4 }, (_, i) => at(waist - 0.02 + t * (high - waist), (i / (fine ? 3 : 1.5) - 1) * (0.17 - 0.05 * t) * size))), BAG, 1, false);
    if (fine) for (const e of [-1, 1]) w.tube([at(high, e * 0.11 * size), at(high + 0.08, e * 0.105 * size), [e * 0.085 * size, neck[1] + 0.002, neck[2] - 0.03], [e * 0.05, neck[1] - 0.005, chest(neck[1] - 0.05, 1) + 0.01]], 0.011, BAG, 5, 0.4);
  }
  snow?.(w, k, b, fine);
  return w.out;
}
