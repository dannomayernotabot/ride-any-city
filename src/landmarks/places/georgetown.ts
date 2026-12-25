import * as THREE from 'three';
import { clamp, hash } from '../../shared/geo';
import { Act, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import { bit } from '../../scene/wear';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { bar, box, dye, flood, group, join, lathe, made, ngon, type P2, type P3, type Parts, plate, prism, rect, rod } from '../kit';

// Georgetown: the hat and the boots of the filling station of 1954, now in Oxbow Park.
// Outlines are from OpenStreetMap, heights from published sizes and open pictures.
const pi = Math.PI, tau = pi * 2, sides = [-1, 1];
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
const beam = (a: P3, b: P3, r: number, c: number, n = 5) => dye(bar(a, b, r, r, n), c);
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1) - 0.5) * w);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** The height of a line through points (at, value) with rounded corners. */
const along = (line: P2[], v: number) => { let i = 1; while (i < line.length - 1 && line[i][0] < v) i++; const [a, p] = line[i - 1], [b, q] = line[i]; return mix(p, q, clamp((v - a) / (b - a), 0, 1)); };
/** From metres east and south of the middle to the frame of a model that looks to a bearing. */
const turned = (look: number) => { const a = (look * pi) / 180, c = Math.cos(a), s = Math.sin(a); return (x: number, z: number): P2 => [x * c + z * s, z * c - x * s]; };

/** A smooth skin over rows of points. Rows that close on themselves share their first and last point. */
function skin(rows: P3[][], uv?: P2[][]) {
  const n = rows[0].length, p: number[] = [], t: number[] = [], ix: number[] = [], shut = rows.every((r) => Math.hypot(r[0][0] - r[n - 1][0], r[0][1] - r[n - 1][1], r[0][2] - r[n - 1][2]) < 1e-6);
  rows.forEach((r, i) => r.forEach((q, j) => {
    p.push(...q); if (uv) t.push(...uv[i][j]);
    if (i && j) { const a = i * n + j; ix.push(a - n - 1, a - 1, a, a - n - 1, a, a - n); }
  }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
  g.setIndex(ix); g.computeVertexNormals();
  if (shut) { const q = g.attributes.normal as THREE.BufferAttribute, a = new THREE.Vector3(), b = new THREE.Vector3(); rows.forEach((_, i) => { a.fromBufferAttribute(q, i * n); b.fromBufferAttribute(q, i * n + n - 1); a.add(b).normalize(); q.setXYZ(i * n, a.x, a.y, a.z); q.setXYZ(i * n + n - 1, a.x, a.y, a.z); }); }
  return g;
}

// ---- The boots ----

/** The toe looks to -z, the leg stands over z = 0. A boot is a pile of rings: long ones for the foot, round ones for the leg. */
const TOP = 6.75, TIP = -3.72;
/** How high the foot is at each place from the toe to the leg. */
const INSTEP: P2[] = [[TIP, 1.2], [-3.3, 1.22], [-2.9, 1.27], [-2.5, 1.37], [-2.15, 1.55], [-1.85, 1.84], [-1.58, 2.2], [-1.4, 2.6], [-1.33, 3]], RISE = INSTEP.map(([z, y]): P2 => [y, z]);
const BACK: P2[] = [[0.6, 1.3], [1.4, 1.2], [2.3, 1.06], [2.9, 1.1], [4, 1.22], [5.4, 1.3], [6.75, 1.4]];
const FRONT: P2[] = [[2.6, -1.4], [3, -1.33], [3.6, -1.2], [4.6, -1.24], [5.8, -1.3], [6.75, -1.36]];
const WIDE: P2[] = [[TIP, 0.62], [-3.45, 0.74], [-2.9, 0.98], [-2.2, 1.2], [-1.5, 1.14], [-0.6, 0.94], [0.4, 0.98], [1.0, 0.86], [1.32, 0.3]];
const LEG: P2[] = [[2, 0.98], [2.8, 0.96], [3.6, 1.0], [4.6, 1.02], [6, 1.1], [6.75, 1.16]];
/** The sole curls up to the toe and rises over the arch to the heel. */
const SOLE: P2[] = [[TIP, 0.94], [-3.2, 0.72], [-2.65, 0.5], [-2.1, 0.36], [-1.6, 0.42], [-0.9, 0.62], [0, 0.84], [1.32, 0.88]];
/** The way up along the front: over the toe, up the instep, up the leg. Pictures are painted along it. */
const CLIMB: P2[] = [[0.4, 0], [1.2, 0.075], [1.27, 0.12], [1.37, 0.17], [1.55, 0.22], [1.84, 0.275], [2.2, 0.335], [2.6, 0.385], [TOP, 1]];
const climb = (y: number) => along(CLIMB, y);
const steps = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => mix(a, b, i / n));
/** The heights of the rings: close together at the edge of the toe and in the folds. One counted twice makes a sharp edge. */
const LEVELS = [0.4, 0.62, 0.84, 1, 1.1, 1.16, 1.2, 1.2, 1.21, 1.225, 1.245, 1.27, 1.31, 1.37, 1.45, 1.55, 1.68, 1.84, 2.02, ...steps(2.2, 4.5, 25), ...steps(4.5, TOP, 7), TOP], ROUND = 21;
/** Old leather that has slipped down: thick uneven rolls (height, width, depth) and the sharp folds between them. */
const ROLLS: [number, number, number][] = [[2.62, 0.34, 0.15], [3.2, 0.26, 0.21], [3.72, 0.3, 0.13], [4.4, 0.42, 0.09], [5.4, 0.5, 0.05]], FOLDS = [2.93, 3.47, 4.02];
/** How far the rolls hang down at the place s around the boot. */
const sag = (s: number, seed: number) => 0.24 * Math.sin(s * 4.4 + seed * 3) + 0.09 * Math.sin(s * 11 + seed * 5);
/** A fold is deep on one side of the boot and fades away on the other. */
const sunk = (s: number, h: number, seed: number) => ease(-0.5, 0.75, Math.sin(s * 4.6 + h * 5 + seed * 4));
function puff(s: number, y: number, seed: number) {
  const t = y + sag(s, seed); let o = 0;
  for (const [h, w, a] of ROLLS) o += a * (0.66 + 0.62 * Math.sin(s * 6 + h * 9 + seed * 2)) * Math.exp(-(((t - h) / w) ** 2));
  for (const h of FOLDS) o -= 0.06 * sunk(s, h, seed) * Math.exp(-(((t - h) / 0.08) ** 2));
  return o * ease(1.95, 2.7, y) + 0.026 * Math.sin(y * 17 + s * 9 + seed) * ease(1.35, 1.7, y) * (1 - ease(2.5, 3, y));
}
/** Where the point s (0 the front, 1 the back) of the ring at height y lies on the right half of a boot. */
function onBoot(s: number, y: number, seed: number): P3 {
  const front = along(y > 2.6 ? FRONT : RISE, y), back = along(BACK, y), k = (1 - Math.cos(pi * s)) / 2, z = mix(front, back, k), high = along(INSTEP, z), low = along(SOLE, z), leg = ease(1.9, 3, y);
  // The toe is a box, the instep a vault.
  const box_ = 1 - ease(-3.1, -1.9, z), dome = z > -1.4 ? 1 : (1 - clamp((y - 0.4) / (high - 0.4), 0, 1) ** (3.2 + 10 * box_)) ** (0.4 - 0.06 * box_);
  const foot = Math.min(along(WIDE, z), z > 0.7 ? 0.98 * Math.sqrt(clamp(1 - ((z - 0.7) / (back - 0.7)) ** 2, 0, 1)) : 9) * dome, round = along(LEG, y) * Math.sqrt(clamp(1 - (2 * k - 1) ** 2, 0, 1)) ** 0.92;
  const swell = puff(s, y, seed), x = s <= 0 ? 0 : mix(foot, round, leg) * (1 + swell), c = mix(-0.2, (front + back) / 2, leg);
  // The top edge dips to a V in front and, less, behind.
  const dip = 1.06 * Math.max(0, 1 - s / 0.27) ** 1.1 + 0.5 * Math.max(0, 1 - (1 - s) / 0.3) ** 1.2 + 0.1 * Math.cos(pi * s), up = y < 4.4 ? y : mix(4.4, TOP - dip, (y - 4.4) / (TOP - 4.4));
  return [x, up + (low - 0.4) * (1 - ease(0.5, 1.9, y)), c + (z - c) * (1 + swell * leg)];
}
/** One boot, its picture in the left (0) or right (1) half of the canvas. The last strip of the canvas holds plain colours. */
function boot(half: number, seed: number) {
  const parts: Parts = [], U = (s: number) => (half * 512 + 8 + s * 496) / 1024, V = (v: number) => (64 + 8 + v * 944) / 1024, plain = (i: number): P2 => [(i * 128 + 64) / 1024, 32 / 1024];
  const S = [0, 0.0001, ...Array.from({ length: ROUND + 1 }, (_, i) => 0.0002 + (i / ROUND) * 0.9998)], ring = (y: number, f: (p: P3, s: number) => P3 = (p) => p): P3[] => { const r = S.map((s) => f(onBoot(s, y, seed), s)); return [...r.map(([x, a, z], i): P3 => [i ? -x : 0, a, z]).reverse(), ...r.slice(1), [r[r.length - 1][0] * 0, r[r.length - 1][1], r[r.length - 1][2]]]; };
  const us = [...S].reverse().concat(S.slice(1), [1]), flat = (rows: P3[][], i: number) => skin(rows, rows.map((r) => r.map(() => plain(i)))), toe = (r: P3[]): P3[] => { const l = r.length, first = r[l - 1]; return [[first[0], first[1], first[2]], ...r.slice(1)]; };
  parts.push(skin(LEVELS.map((y) => toe(ring(y))), LEVELS.map((y) => us.map((s): P2 => [U(s), V(climb(y))]))));
  // The bound edge, the lining, and the dark inside.
  const inner = (d: number, y: number) => toe(ring(TOP, ([x, a, z]) => [x * (1 - d / 1.1), a + y, z * (1 - d / 1.3)]));
  parts.push(flat([inner(-0.035, -0.1), inner(-0.045, 0.02), inner(0.03, 0.06), inner(0.1, 0.01)], half * 2), flat([inner(0.1, 0.01), inner(0.24, -0.5), inner(0.34, -1.3)], half * 2 + 1), flat([inner(0.34, -1.3), inner(1.09, -1.35)], 4));
  // The sole, thicker below the toe, and the stacked heel, set back below.
  const sole = (grow: number, y: (z: number) => number): P3[] => toe(ring(0.4, ([x, , z]) => { const k = z < 0 ? 1 : 1 + (grow * 0.6) / 1.3; return [x * (1 + grow), y(z), z * k - (z < -3 ? grow * 0.5 : 0)]; })), over = (z: number) => along(SOLE, z), under = (z: number) => over(z) - 0.27 - 0.09 * ease(-2.3, -3.6, z);
  parts.push(flat([sole(0.0, (z) => over(z) + 0.03), sole(0.075, over), sole(0.085, (z) => over(z) - 0.07)], 5), flat([sole(0.085, (z) => over(z) - 0.07), sole(0.07, under)], 5), flat([sole(0.07, under), sole(-1, under)], 7));
  const heel = (k: number, y: number, from: number): P3[] => { const o: P3[] = Array.from({ length: 13 }, (_, i): P3 => { const a = (i / 12) * pi; return [Math.cos(a) * 0.98 * k, y, Math.max(0.62, 0.62 + Math.sin(a) * 0.74 * k)]; }); return [[0.98 * k, y, from], ...o, [-0.98 * k, y, from], [0.98 * k, y, from]]; };
  parts.push(flat([heel(1, 0.66, 0.06), heel(0.96, 0.42, 0.12), heel(0.88, 0, 0.24)], 6));
  return parts;
}
const canvas = (size: number) => { const k = document.createElement('canvas'), g = k.getContext('2d')!; k.width = k.height = size; return { k, g }; };
const picture = (k: HTMLCanvasElement) => { const map = new THREE.CanvasTexture(k); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return map; };
/** Leather, flames and stitching: painted fresh, only in the manner of the old ones. And what the lamps in the grass show of it at night. */
function leather() {
  const { k, g } = canvas(1024); g.lineCap = 'butt'; g.lineJoin = 'round';
  let from = 0; const X = (s: number) => from + 8 + s * 496, Y = (y: number) => 1024 - 72 - climb(y) * 944;
  /** A curve through points (how far round, how high). */
  const curve = (pts: P2[], shut = false, start = true) => {
    const q = pts.map(([s, y]): P2 => [X(s), Y(y)]); if (start) g.beginPath(); g.moveTo(...q[0]); const n = q.length;
    for (let i = 0; i < (shut ? n : n - 1); i++) { const a = q[shut ? (i + n - 1) % n : Math.max(0, i - 1)], b = q[i], c = q[(i + 1) % n], d = q[shut ? (i + 2) % n : Math.min(n - 1, i + 2)]; g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); }
    if (shut) g.closePath();
  };
  const line = (pts: P2[], colour: string, w: number, dash?: number[]) => { curve(pts); g.setLineDash(dash ?? []); g.strokeStyle = colour; g.lineWidth = w; g.stroke(); g.setLineDash([]); };
  const area = (pts: P2[], colour: string) => { curve(pts, true); g.fillStyle = colour; g.fill(); };
  /** A tongue of flame: a wide foot, a bend, a sharp tip. */
  const flame = (s: number, y: number, w: number, ds: number, dy: number, bend: number, colour: string) => { const a: P2 = [X(s - w), Y(y)], b: P2 = [X(s + w), Y(y)], t: P2 = [X(s + ds), Y(y + dy)], m: P2 = [X(s + ds * 0.3 + bend), Y(y + dy * 0.55)]; g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(m[0] - X(w * 0.8) + X(0), m[1], ...t); g.quadraticCurveTo(m[0] + X(w * 0.6) - X(0), m[1], ...b); g.closePath(); g.fillStyle = colour; g.fill(); };
  const half = (at: number, colour: string) => { g.restore(); g.save(); from = at; g.beginPath(); g.rect(at, 0, 512, 960); g.clip(); g.fillStyle = colour; g.fillRect(at, 0, 512, 960); };
  /** Shadow in the deep folds, light on the rolls above them, and fine creases over the instep. */
  const folds = (seed: number, dark: string, pale: string, power: number) => {
    for (const h of FOLDS) { for (let i = 0; i < 9; i++) { const s = i / 9, k = sunk(s + 0.055, h, seed), pts = [0, 0.5, 1].map((v): P2 => [s + v / 9, h - sag(s + v / 9, seed)]); if (k > 0.08) { for (const [w, a] of [[58, 0.07], [32, 0.12], [15, 0.2], [6, 0.3]]) line(pts, `rgba(${dark},${a * power * k})`, w * (0.4 + 0.6 * k)); line(pts.map(([s, y]): P2 => [s, y + 0.24]), `rgba(${pale},${0.12 * k})`, 26); } } }
    for (let i = 0; i < 26; i++) { const s = hash(i, seed, 1), y = 1.42 + 1.5 * hash(i, seed, 2), l = 0.08 + 0.16 * hash(i, seed, 3), pts: P2[] = [[s, y], [s + l / 2, y - 0.03 - 0.08 * hash(i, seed, 4)], [s + l, y + 0.02]]; line(pts, `rgba(${dark},${0.16 * power})`, 5); line(pts.map(([a, b]): P2 => [a, b + 0.045]), `rgba(${pale},.1)`, 4); }
  };
  g.save();
  /** A drop: a point below, round above. */
  const petal = (s: number, y: number, turn: number, l: number, w: number, colour: string) => { g.save(); g.translate(X(s), Y(y)); g.rotate(turn); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-w * 0.7, -l * 0.35, -w * 1.3, -l, 0, -l); g.bezierCurveTo(w * 1.3, -l, w * 0.7, -l * 0.35, 0, 0); g.fillStyle = colour; g.fill(); g.restore(); };
  // Hers is pale blue.
  half(0, '#cde0ec'); const sky = '#5b9fc8', deep = '#3a86b6';
  let f = g.createLinearGradient(0, Y(2.5), 0, Y(0.4)); f.addColorStop(0, 'rgba(143,192,220,0)'); f.addColorStop(0.22, 'rgba(138,190,218,.95)'); f.addColorStop(1, 'rgba(118,176,210,1)'); g.fillStyle = f; g.fillRect(0, Y(2.5), 512, 900);
  for (const [s, w, ds, dy, b] of [[0.01, 0.085, 0.02, 1.12, 0.05], [0.13, 0.08, 0.06, 1, 0.05], [0.25, 0.085, -0.07, 1.02, -0.04], [0.38, 0.09, -0.12, 1.12, -0.05], [0.52, 0.09, -0.13, 0.92, -0.05]] as number[][]) { flame(s, 0.3, w * 1.25, ds, dy * 1.1, b, '#e3eff6'); flame(s, 0.25, w, ds * 0.94, dy, b, deep); }
  line([[0, 2.55], [0.2, 2.42], [0.42, 2.5], [0.62, 2.25], [0.78, 1.5], [0.82, 0.5]], '#f4f9fb', 6); line([[0, 2.49], [0.2, 2.36], [0.42, 2.44], [0.6, 2.19], [0.76, 1.47], [0.8, 0.5]], '#3f83ab', 2.5, [9, 7]);
  // Flames climb the front like antlers, and up each side.
  area([[-0.02, 2.66], [0.05, 2.85], [0.075, 3.2], [0.055, 3.5], [0.12, 3.9], [0.05, 4.2], [-0.02, 4.15]], sky); area([[-0.02, 2.9], [0.03, 3.05], [0.025, 3.35], [-0.02, 3.5]], '#cde0ec');
  for (const [s, y, w, ds, dy, b] of [[0.055, 3.75, 0.055, 0.075, 2.35, 0.12], [0.09, 3.7, 0.05, 0.215, 2.2, 0.14], [0.1, 3.55, 0.04, 0.235, 1.0, 0.11]]) { flame(s, y, w * 1.4, ds, dy * 1.05, b, '#eef5f9'); flame(s, y, w, ds, dy, b, sky); }
  for (const [y, d, r, w] of [[2.75, 0.13, 1.25, 0.05], [3.6, 0.16, 1.3, 0.055], [4.5, 0.14, 1.25, 0.05]]) for (const e of sides) flame(0.5 + e * 0.02, y, w, e * d, r, e * 0.13, deep);
  area([[0.5, 2.6], [0.545, 3.2], [0.52, 3.7], [0.55, 4.3], [0.52, 5], [0.5, 6.2], [0.48, 5], [0.45, 4.3], [0.48, 3.7], [0.455, 3.2]], sky);
  for (const [s, y, w, ds, dy, b] of [[1.02, 2.7, 0.09, -0.04, 2.9, -0.05], [0.94, 2.75, 0.06, -0.15, 2, -0.1], [0.89, 2.7, 0.045, -0.14, 1.05, -0.07]]) flame(s, y, w, ds, dy, b, sky);
  line([[0.745, 2.5], [0.76, 4], [0.755, 6.7]], '#a3bfce', 3); line([[0.775, 2.5], [0.79, 4], [0.785, 6.7]], '#8fb0c2', 3, [7, 6]); folds(PAIR[0].seed, '38,74,104', '255,255,255', 1);
  // His is midnight blue, with a white yoke.
  half(512, '#1e2d44'); f = g.createLinearGradient(0, Y(2.7), 0, Y(0.4)); f.addColorStop(0, 'rgba(44,64,98,0)'); f.addColorStop(0.35, 'rgba(46,67,102,.95)'); f.addColorStop(1, 'rgba(28,42,66,1)'); g.fillStyle = f; g.fillRect(512, Y(2.7), 512, 900);
  const cream = '#f1e9dc', night = '#141d28', red = '#d2422b', gold = '#c97a3e', ice = '#7fb6d3';
  const yoke: P2[] = [[-0.03, 7], [1.03, 7], [1.03, 4.4], [0.95, 4.15], [0.86, 4.45], [0.79, 4.4], [0.735, 3.95], [0.7, 3], [0.655, 3.85], [0.6, 4.3], [0.5, 4.5], [0.4, 4.3], [0.345, 3.85], [0.3, 3], [0.265, 3.95], [0.21, 4.4], [0.13, 4.45], [0.05, 4.2], [-0.03, 4.6]];
  curve(yoke, true); g.strokeStyle = night; g.lineWidth = 16; g.stroke(); g.fillStyle = cream; g.fill(); g.fillRect(512, 0, 512, Y(6));
  for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(X(0.085 + i * 0.166), Y(6.22), 27, 32, 0, pi, 0); g.closePath(); g.fillStyle = ice; g.fill(); }
  // Dark scallops. Long red drops hang close below them, side by side, a little shorter each time.
  for (const [s, e] of [[0.06, 1], [0.44, -1], [0.56, 1], [0.94, -1]]) for (let i = 0; i < 4; i++) petal(s + e * 0.05 * i, 4.56 + 0.09 * i, (0.05 + i * 0.1) * e, 132 - i * 13, 17 - i, red);
  for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(X(0.085 + i * 0.166), Y(5.62), 41, 50, 0, pi, 0); g.strokeStyle = night; g.lineWidth = 24; g.stroke(); }
  area([[-0.04, 4.8], [0, 5.25], [0.04, 4.8], [0, 4.2]], cream); area([[-0.022, 4.82], [0, 5.12], [0.022, 4.82], [0, 4.42]], red);
  for (const s of [0.35, 0.65]) { g.beginPath(); g.arc(X(s), Y(4.2), 24, 0, tau); g.fillStyle = night; g.fill(); g.beginPath(); g.arc(X(s), Y(4.2), 11, 0, tau); g.fillStyle = cream; g.fill(); }
  // Rows of stitches.
  for (const o of [0, 0.12]) { line([[0, 3.95 - o], [0.06, 4.08 - o], [0.13, 3.95 - o], [0.2, 3.5 - o], [0.24, 2.85 - o]], gold, 4, [9, 6]); line([[0.7, 2.95 - o], [0.78, 3.6 - o], [0.88, 4.1 - o], [1, 4.2 - o]], gold, 4, [9, 6]); line([[0, 3.72 - o], [0.055, 3.42 - o], [0.035 + o * 0.12, 3.05]], ice, 4, [9, 6]); line([[0.035 + o * 0.12, 3.05], [0.045 + o * 0.12, 2.72], [0.2, 2.48 - o * 0.6], [0.42, 2.46 - o * 0.6], [0.62, 2.28 - o * 0.6], [0.79 + o * 0.12, 1.4], [0.83 + o * 0.12, 0.5]], ice, 4, [9, 6]); }
  line([[0.47, 2.6], [0.455, 3.4], [0.47, 4.6], [0.46, 5.4]], gold, 3.5, [9, 6]); line([[0.53, 2.6], [0.545, 3.4], [0.53, 4.6], [0.54, 5.4]], gold, 3.5, [9, 6]); folds(PAIR[1].seed, '4,8,16', '170,196,226', 1.7);
  g.restore();
  // What years of rain leave behind.
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${i % 2 ? '20,30,40' : '255,255,255'},${0.05 + 0.07 * hash(i, 9)})`; const r = 0.6 + 1.8 * hash(i, 10); g.fillRect(1024 * hash(i, 11), 960 * hash(i, 12), r, r * 2.5); }
  ['#e0c98c', '#a87f42', '#b5673a', '#a5682f', '#17130f', '#66382c', '#4a261f', '#3d231d'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 128, 960, 128, 64); });
  // The lamps stand low in front: bright around the instep, dim at the top and behind.
  const n = canvas(512), up = n.g.createLinearGradient(0, 512, 0, 0); n.g.drawImage(k, 0, 0, 512, 512); n.g.globalCompositeOperation = 'multiply';
  for (const [y, c] of [[0.4, '#8f8f8f'], [1.3, '#fff'], [2.4, '#f2f2f2'], [3.6, '#b4b4b4'], [5, '#767676'], [TOP, '#4a4a4a']] as [number, string][]) up.addColorStop(1 - Y(y) / 1024, c); n.g.fillStyle = up; n.g.fillRect(0, 0, 512, 480); n.g.fillStyle = '#6e6e6e'; n.g.fillRect(0, 480, 512, 32);
  for (const x of [0, 256]) { const round = n.g.createLinearGradient(x, 0, x + 256, 0); for (const [s, c] of [[0, '#fff'], [0.3, '#f0f0f0'], [0.55, '#a8a8a8'], [0.8, '#5c5c5c'], [1, '#444']] as [number, string][]) round.addColorStop(s, c); n.g.fillStyle = round; n.g.fillRect(x, 0, 256, 480); }
  return { map: picture(k), lit: picture(n.k) };
}

// ---- The hat ----

/** One skin from the crown's foot under the brim, round its edge, back over it and up the crown. East is +x here: the two raised sides look east and west. */
function hat(y0: number) {
  const N = 50, crown = (a: number, k: number): P2 => { const r = 1 - 0.19 * k; return [Math.cos(a) * 2.08 * r, Math.sin(a) * 1.9 * r]; };
  const brim = (a: number, f: number, under: boolean): P3 => {
    const c = Math.cos(a), s = Math.sin(a), e = Math.abs(c) ** 1.5, [x0, z0] = crown(a, 0), R = 1 + 0.035 * Math.sin(3 * a + 0.6), x1 = c * 6.35 * R, z1 = s * 5.35 * R, g = f - 0.06 * e * f * f;
    const lift = (2.25 + 0.2 * c) * e * f ** 2.1 - 0.42 * (1 - e) * Math.sin(f * 2.3) * 0.7 + 0.22 * (1 - e) * f ** 3 + 0.035 * Math.sin(5 * a + 7 * f) * f, thick = 0.16 * (1 - 0.3 * f);
    return [mix(x0, x1, g), y0 + lift - (under ? thick : 0), mix(z0, z1, g)];
  };
  const rows: P3[][] = [], at: number[] = [], ring = (v: number, f: (a: number) => P3) => { const r = Array.from({ length: N }, (_, i) => f((i / N) * tau)); rows.push([...r, r[0]]); at.push(v); };
  ring(0.05, (a) => { const [x, z] = crown(a, 0); return [x * 0.05, y0 - 0.14, z * 0.05]; });
  for (let i = 0; i <= 12; i++) ring(0.07 + (i / 12) * 0.39, (a) => brim(a, i / 12, true));
  ring(0.475, (a) => { const [x, y, z] = brim(a, 1, true); return [x * 1.012, y + 0.055, z * 1.012]; });
  for (let i = 12; i >= 0; i--) ring(0.75 - (i / 12) * 0.26, (a) => brim(a, i / 12, false));
  // The crown leans in, is pinched a little on both sides, and its top sinks softly along the middle.
  const pinch = (a: number, h: number) => 1 - 0.09 * ease(0.9, 2.2, h) * Math.exp(-(((Math.abs(Math.atan2(Math.cos(a), -Math.sin(a))) - 0.62) / 0.34) ** 2)), dent = (x: number, z: number) => 0.36 * Math.exp(-((x / 0.7) ** 2)) * (0.6 + 0.4 * ease(1.4, -1.2, z));
  for (const [k, h] of [[0.02, 0.1], [0.12, 0.35], [0.35, 1], [0.6, 1.7], [0.82, 2.25]]) ring(0.77 + h * 0.05, (a) => { const [x, z] = crown(a, k), p = pinch(a, h); return [x * p, y0 + h, z * p]; });
  for (const [r, h] of [[0.995, 2.52], [0.955, 2.66], [0.88, 2.72], [0.7, 2.7], [0.45, 2.68], [0.2, 2.66], [0.02, 2.66]]) ring(1 - r * 0.1, (a) => { const [x, z] = crown(a, 1), p = pinch(a, h); return [x * r * p, y0 + h - dent(x * r, z * r) * (h > 2.6 ? 1 : 0.35), z * r * p]; });
  return skin(rows, rows.map((r, i) => r.map((_, j): P2 => [j / N, at[i]])));
}
/** Metres east and south of the hat's middle. */
const HATLAMPS: P2[] = [[4.8, 6.3], [-5.2, 5.5], [-4, -5.3]];
/** Painted plaster: orange below, bleached to coral above, with patches, dirt and a worn edge. The lowest strip is the glass of the lamps. */
function plaster() {
  const { k, g } = canvas(512), Y = (v: number) => (1 - v) * 512, fall = (v0: number, v1: number, a: string, b: string) => { const f = g.createLinearGradient(0, Y(v0), 0, Y(v1)); f.addColorStop(0, a); f.addColorStop(1, b); g.fillStyle = f; g.fillRect(0, Y(v1), 512, Y(v0) - Y(v1)); };
  fall(0.03, 0.475, '#d4461f', '#f46534'); fall(0.475, 0.76, '#f29280', '#e8705c'); fall(0.76, 1, '#e66b57', '#f49a8a');
  /** Everything is drawn twice, so that nothing ends at the seam. */
  const twice = (x: number, draw: () => void) => { for (const o of [0, x > 256 ? -512 : 512]) { g.save(); g.translate(x + o, 0); draw(); g.restore(); } };
  for (let i = 0; i < 90; i++) { const v = 0.06 + 0.9 * hash(i, 21), r = 14 + 40 * hash(i, 22), up = v > 0.475, c = hash(i, 23) < 0.5 ? (up ? '176,62,44' : '120,28,10') : up ? '255,196,182' : '255,138,84', a = 0.07 + 0.1 * hash(i, 25); twice(512 * hash(i, 24), () => { g.translate(0, Y(v)); g.scale(1, 0.55); const f = g.createRadialGradient(0, 0, 0, 0, 0, r); f.addColorStop(0, `rgba(${c},${a})`); f.addColorStop(0.6, `rgba(${c},${a * 0.8})`); f.addColorStop(1, `rgba(${c},0)`); g.fillStyle = f; g.fillRect(-r, -r, 2 * r, 2 * r); }); }
  // Where the plaster was mended, and rain that ran down from the edge.
  for (let i = 0; i < 9; i++) { const v = i < 5 ? 0.14 + 0.28 * hash(i, 31) : 0.52 + 0.4 * hash(i, 31), w = 12 + 22 * hash(i, 33), h = 6 + 9 * hash(i, 34); twice(512 * hash(i, 32), () => { g.beginPath(); g.ellipse(0, Y(v), w, h, hash(i, 35), 0, tau); g.fillStyle = v > 0.475 ? 'rgba(255,190,174,.2)' : 'rgba(255,122,72,.3)'; g.fill(); g.strokeStyle = 'rgba(90,24,12,.1)'; g.lineWidth = 1; g.stroke(); }); }
  for (let i = 0; i < 150; i++) { const x = 512 * hash(i, 41), under = i % 3 > 0, l = 8 + 44 * hash(i, 42) ** 2; g.fillStyle = `rgba(${under ? '92,26,12' : '120,46,36'},${0.08 + 0.2 * hash(i, 43)})`; g.fillRect(x, Y(0.475) - (under ? -2 : l), 1 + 1.6 * hash(i, 44), l); }
  g.fillStyle = 'rgba(112,52,38,.75)'; g.fillRect(0, Y(0.487), 512, 9); for (let i = 0; i < 130; i++) { g.fillStyle = hash(i, 51) < 0.6 ? 'rgba(66,34,26,.55)' : 'rgba(232,206,190,.6)'; g.fillRect(512 * hash(i, 52), Y(0.492) + 9 * hash(i, 53), 3 + 12 * hash(i, 54), 1.2 + 2.6 * hash(i, 55)); }
  g.fillStyle = '#fff0d2'; g.fillRect(0, Y(0.03), 512, 20);
  // At night each lamp throws a pool on the brim above it. The rest is nearly dark.
  const n = canvas(256); n.g.fillStyle = '#1c1916'; n.g.fillRect(0, 0, 256, 256); n.g.globalCompositeOperation = 'lighter'; for (const [x, z] of HATLAMPS) for (const o of [-256, 0, 256]) { const u = ((Math.atan2(z, x) / tau + 1) % 1) * 256 + o; n.g.save(); n.g.translate(u, 256 * (1 - 0.3)); n.g.scale(1, 0.95); const f = n.g.createRadialGradient(0, 0, 0, 0, 0, 62); f.addColorStop(0, '#94815f'); f.addColorStop(0.45, '#5b4f3d'); f.addColorStop(1, '#000'); n.g.fillStyle = f; n.g.fillRect(-62, -46, 124, 108); n.g.restore(); }
  n.g.globalCompositeOperation = 'multiply'; n.g.drawImage(k, 0, 0, 256, 256); n.g.globalCompositeOperation = 'source-over'; n.g.fillStyle = '#ffd9a0'; n.g.fillRect(0, 256 * 0.97, 256, 10);
  return { map: picture(k), lit: picture(n.k) };
}
/** The ring of posts below the hat, as it stood on the roof of the office. Around its own middle. */
function stand(p: Parts, c: Parts) {
  const green = 0x1f4c3a, y = 3.12, foot = ngon(2.08, 8, pi / 8), head = ngon(1.82, 8, pi / 8);
  head.forEach(([x, z], i) => {
    const [u, v] = foot[i], j = (i + 1) % 8, [a, b] = head[j], [d, e] = foot[j];
    p.push(beam([u, 0.3, v], [x, y - 0.12, z], 0.055, green, 6), beam([x, y - 0.2, z], [a, y - 0.2, b], 0.075, green, 6), beam([mix(u, x, 0.86), y - 0.52, mix(v, z, 0.86)], [mix(d, a, 0.86), y - 0.52, mix(e, b, 0.86)], 0.04, green), beam([x, y - 0.2, z], [x * 1.3, y - 0.24, z * 1.3], 0.05, green));
    if (i % 2) p.push(beam([u, 0.4, v], [mix(d, a, 0.84), y - 0.55, mix(e, b, 0.84)], 0.028, green, 4), beam([d, 0.4, e], [mix(u, x, 0.84), y - 0.55, mix(v, z, 0.84)], 0.028, green, 4));
    c.push(prism(rect(0.44, 0.44, u, v), -0.3, 0.46, 0xc4beb0), prism(rect(0.3, 0.3, u, v), 0.46, 0.5, 0xb3ad9f));
  });
  c.push(prism(ngon(3.9, 32), -0.4, 0.05, 0xb0aba0));
}

// ---- Oxbow Park ----

/** The middle of the park piece, and where things stand from it, in metres east and south. */
const PARK = { lat: 47.545115, lon: -122.32174 }, FACE = 200, here = turned(FACE), HAT = here(-9.4, -2.1), BOOTS = here(9.6, 2.2), PLAY: P2 = [-23, -2.7];
/** Hers stands to the west and looks southwest, his looks south. */
const PAIR = [{ at: [1.3, 0.75] as P2, turn: -0.5, half: 0, k: 0.93, seed: 0.4 }, { at: [-1.36, 0.95] as P2, turn: 0.26, half: 1, k: 1, seed: 2.2 }];
/** A slab that swings around both feet: as far as the oval of either foot reaches, with soft bays between them. */
const plinth = (g: number, n = 48): P2[] => {
  let r = Array.from({ length: n }, (_, i) => { const a = (i / n) * tau; return Math.max(...PAIR.map(({ at: [x, z], turn }) => {
    const c = Math.cos(turn), s = Math.sin(turn), w = 1.62 + g, l = 2.8 + g, u = (Math.cos(a) * c - Math.sin(a) * s) / w, v = (Math.cos(a) * s + Math.sin(a) * c) / l, p = (z * s - x * c) / w, q = (1.2 - x * s - z * c) / l, A = u * u + v * v, B = u * p + v * q;
    return (-B + Math.sqrt(Math.max(0, B * B - A * (p * p + q * q - 1)))) / A;
  })); });
  for (let k = 0; k < n / 5; k++) r = r.map((v, i) => Math.max(v * 0.997, (r[(i + n - 1) % n] + r[(i + 1) % n]) / 2));
  return r.map((v, i): P2 => [Math.cos((i / n) * tau) * v, Math.sin((i / n) * tau) * v]);
};
function oxbow() {
  const p: Parts = [], c: Parts = [], shift = (list: Parts, [x, z]: P2, turn = 0, y = 0) => list.map((g) => g.rotateY(turn).translate(x, y, z)), square = (FACE * pi) / 180;
  const a: Parts = [], b: Parts = []; stand(a, b); p.push(...shift(a, HAT, square)); c.push(...shift(b, HAT, square));
  const painted = (name: string, parts: Parts, { map, lit }: { map: THREE.Texture; lit: THREE.Texture }) => { const m = new THREE.Mesh(merge(parts), new THREE.MeshStandardMaterial({ map, roughness: 1, envMapIntensity: 0.45, side: THREE.DoubleSide, emissive: 0xffe2bd, emissiveMap: lit, emissiveIntensity: 0 })); m.name = name; m.castShadow = m.receiveShadow = true; return m; };
  const shoes = painted('boots', PAIR.flatMap(({ at: [x, z], turn, half, k, seed }) => shift(boot(half, seed).map((g) => g.scale(k, k, k)), [x, z], turn, 0.34)).map((g) => g.translate(BOOTS[0], 0, BOOTS[1])), leather());
  c.push(...shift([prism(plinth(0), -0.4, 0.34, 0xa9a498), prism(ngon(5.6, 40), -0.4, 0.045, 0xb0aba0)], BOOTS));
  // Seats of concrete along the path from Corson Avenue.
  for (const [x, z, w, d] of [[-24.6, 5.4, 4.2, 0.42], [-26.5, 7.4, 0.42, 3.6], [-20.6, 6.6, 0.42, 2.8], [-25.2, 17, 5.6, 0.42], [-22.6, 14.9, 0.42, 3.8], [-28.6, 15.6, 0.42, 2.4]]) { const s = shift([block(w, 0.8, d, 0, 0.06, 0, 0xbdb7a8), block(w + 0.06, 0.07, d + 0.06, 0, 0.48, 0, 0xcac4b6)], here(x + 3, z - 9.4), square); c.push(...s); }
  play(p, c);
  // Lamps in the grass light the hat and the boots. Their boxes go down into the lawn.
  const felt = shift([hat(3.12)], HAT, square);
  for (const [x, z] of [...HATLAMPS.map(([x, z]): P2 => [x - 9.4, z - 2.1]), [2.6, 7.6], [9, 9.6], [15.4, 5.6]]) { const [u, v] = here(x, z), glass = box(0.26, 0.03, 0.26, u, 0.135, v), t = glass.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, 0.5, 0.012); p.push(block(0.34, 0.5, 0.34, u, -0.13, v, 0x2b2f31)); felt.push(glass); }
  return group(made(p, 'paint'), made(c, 'concrete'), shoes, painted('hat', felt, plaster()));
}
/** Bodies with pictures keep their uv. */
function merge(parts: Parts) {
  const out = new THREE.BufferGeometry(), n = { position: 3, normal: 3, uv: 2 } as const, ix: number[] = []; let base = 0;
  for (const g of parts) { for (const i of g.index!.array) ix.push(base + i); base += g.attributes.position.count; }
  for (const [k, size] of Object.entries(n)) { const a = new Float32Array(base * size); let at = 0; for (const g of parts) { a.set(g.attributes[k].array as Float32Array, at); at += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, size)); }
  out.setIndex(ix); return out;
}
/** The climbing frame beside the boots: red posts, orange rails, a steel slide, in a bed of bark. The lawn lies 17 cm lower here. */
function play(p: Parts, c: Parts) {
  const red = 0xa8301f, orange = 0xe8762a, grey = 0x4c4f52, low = -0.17, at = ([x, z]: P2): P2 => [PLAY[0] + x, PLAY[1] + z], put = (g: THREE.BufferGeometry) => p.push(g.translate(PLAY[0], low, PLAY[1]));
  const deck = (x: number, z: number, y: number, s = 1.25) => { put(block(s, 0.09, s, x, y, z, grey)); for (const a of sides) for (const b of sides) put(dye(rod(0.055, 0.055, y + 1.75, x + (a * s) / 2, -0.4, z + (b * s) / 2, 7), red)); };
  deck(0, 0, 1.55); deck(1.25, 0, 1.15); deck(-1.25, 0.2, 1.15);
  const rail = (x0: number, z0: number, x1: number, z1: number, y: number) => { for (const h of [0.12, 0.9]) put(beam([x0, y + h, z0], [x1, y + h, z1], 0.025, orange, 4)); for (let i = 1; i < 7; i++) put(beam([mix(x0, x1, i / 7), y + 0.12, mix(z0, z1, i / 7)], [mix(x0, x1, i / 7), y + 0.9, mix(z0, z1, i / 7)], 0.017, orange, 3)); };
  rail(-0.62, 0.62, 0.62, 0.62, 1.55); rail(-0.62, -0.62, 0.62, -0.62, 1.55); rail(0.62, 0.62, 1.87, 0.62, 1.15); rail(1.87, 0.62, 1.87, -0.62, 1.15); rail(-1.87, 0.82, -0.62, 0.82, 1.15);
  for (let i = 0; i < 9; i++) { const t = i / 9, y = (v: number) => 1.12 - v * 0.95 + 0.12 * Math.sin(v * pi); put(dye(bar([-1.9 - t * 2, y(t), 0.2], [-1.9 - (t + 1 / 9) * 2, y(t + 1 / 9), 0.2], 0.3, 0.3, 4), 0xb9bec2)); }
  for (const z of [-0.12, 0.52]) put(beam([-1.88, 1.35, z], [-3.9, 0.32, z], 0.035, 0xb9bec2, 5));
  for (let i = 0; i < 5; i++) put(beam([1.0, 0.2 + i * 0.24, -0.95 + i * 0.07], [1.6, 0.2 + i * 0.24, -0.95 + i * 0.07], 0.025, orange, 5));
  for (const x of [1.0, 1.6]) put(beam([x, -0.4, -1.1], [x, 2, -0.6], 0.03, red, 5));
  const o = ngon(4.95, 28), q = ngon(4.75, 28); o.forEach((v, i) => { const j = (i + 1) % 28; c.push(prism([at(v), at(o[j]), at(q[j]), at(q[i])], -0.5, -0.03, 0xb7b1a3)); }); c.push(prism(q.map(at), -0.5, -0.1, 0x8a5f3f));
}

// ---- Windows and names shared by the two old works ----

/** A steel sash from the picture: left half dark panes, right half with the lamps on, names below. */
let glazing: THREE.CanvasTexture | undefined;
/** What stands on the boards, the colour of the board and of the letters. Two words apart are two boards. */
const NAMES: [string[], string, string][] = [[['GEORGETOWN STEAM PLANT'], '#e9e4d4', '#2c3a3e'], [['BOILER', 'HOUSE'], '#4a2e27', '#b39a78'], [['MALT HOUSE'], '#4a2e27', '#b39a78'], [['BREW-HOUSE'], '#a88d62', '#dcc593'], [['GENERAL', 'OFFICES'], '#cdbd95', '#4b3a24'], [['STOCK-HOUSE'], '#b0935f', '#e6cf8c'], [['S. B. & M. Co.', ''], '#6f7672', '#a9b0ab']];
/** Beside the last name is the glass of the lamps. */
const LINE = 73, BULB: P2 = [832 / 1024, 1 - (512 + 6.5 * LINE) / 1024];
function boards(g: CanvasRenderingContext2D, k: number, bright: number) {
  g.save(); g.scale(k, k); g.fillStyle = '#05070a'; g.fillRect(0, 512, 1024, 512); g.font = '600 56px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  NAMES.forEach(([words, board, ink], i) => {
    const y = 512 + i * LINE, write = (o: number) => words.forEach((n, j) => g.fillText(n, (words.length > 1 ? 256 + j * 512 : 512) + o, y + 39 + o, words.length > 1 ? 440 : 960));
    // Letters stand out from the board, so they have a shadow.
    g.globalAlpha = bright; g.fillStyle = board; g.fillRect(0, y, 1024, LINE); g.globalAlpha = 1; g.fillStyle = 'rgba(20,14,8,.75)'; write(3); g.globalAlpha = bright; g.fillStyle = ink; write(0);
  });
  g.globalAlpha = 1; g.fillStyle = bright < 1 ? '#ffd296' : '#fff0d2'; g.fillRect(640, 512 + 6 * LINE + 4, 384, LINE - 6); g.restore();
}
function panes() {
  if (glazing) return glazing;
  const k = document.createElement('canvas'), g = k.getContext('2d')!; k.width = k.height = 1024; g.fillStyle = '#20262a'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) {
    const x = i * 64, y = j * 64, h = hash(i, j, 5), l = (i > 7 ? 26 : 21) + 15 * h, f = g.createLinearGradient(x, y, x + 40, y + 64);
    f.addColorStop(0, `hsl(${196 + 20 * h},18%,${l + 11}%)`); f.addColorStop(1, `hsl(202,16%,${l}%)`); g.fillStyle = f; g.fillRect(x + 3, y + 3, 58, 58);
    if (h > 0.93 && i < 8) { g.fillStyle = 'rgba(168,164,150,.75)'; g.fillRect(x + 3, y + 3, 58, 58); }
  }
  boards(g, 1, 1);
  glazing = new THREE.CanvasTexture(k); glazing.colorSpace = THREE.SRGBColorSpace; glazing.anisotropy = 8; return glazing;
}
/** What shines at night: the panes of the right half, and the letters a little. */
let shining: THREE.CanvasTexture | undefined;
function glow() {
  if (shining) return shining;
  const k = document.createElement('canvas'), g = k.getContext('2d')!; k.width = k.height = 512; g.fillStyle = '#05070a'; g.fillRect(0, 0, 512, 512);
  for (let i = 8; i < 16; i++) for (let j = 0; j < 8; j++) { const h = hash(i, j, 5); g.fillStyle = `hsl(${33 + 6 * h},70%,${46 + 24 * h}%)`; g.fillRect(i * 32 + 2, j * 32 + 2, 28, 28); g.fillStyle = `rgba(70,40,14,${0.15 + 0.4 * hash(i, j, 9)})`; g.fillRect(i * 32 + 2, j * 32 + 14, 28, 16); }
  // The lamps shine twice as bright as the windows.
  g.fillStyle = 'rgba(5,7,10,.27)'; g.fillRect(0, 0, 512, 512); boards(g, 0.5, 0.2);
  shining = new THREE.CanvasTexture(k); shining.colorSpace = THREE.SRGBColorSpace; return shining;
}
/** The faces of a box: front, back, left, right, top, down. A corner is a number of three bits: x, y, z. */
const FACES: Record<string, { n: P3; at: number[] }> = { f: { n: [0, 0, -1], at: [1, 0, 2, 1, 2, 3] }, b: { n: [0, 0, 1], at: [4, 5, 7, 4, 7, 6] }, l: { n: [-1, 0, 0], at: [0, 4, 6, 0, 6, 2] }, r: { n: [1, 0, 0], at: [5, 1, 3, 5, 3, 7] }, t: { n: [0, 1, 0], at: [6, 7, 3, 6, 3, 2] }, d: { n: [0, -1, 0], at: [0, 1, 5, 0, 5, 4] } };
/** Leaves out the triangles that look into the wall. */
function facing(g: THREE.BufferGeometry) {
  const n = g.attributes.normal.array, keep: number[] = []; for (let i = 0; i < n.length; i += 9) if (n[i + 2] < 0.9) keep.push(i);
  for (const k of Object.keys(g.attributes)) { const a = g.attributes[k].array as Float32Array, b = new Float32Array(keep.length * 9); keep.forEach((i, j) => b.set(a.subarray(i, i + 9), j * 9)); g.setAttribute(k, new THREE.BufferAttribute(b, 3)); }
  return g;
}
/** Light that falls from a lamp down a wall. */
let cone: THREE.CanvasTexture | undefined;
function fallen() {
  if (cone) return cone;
  const { k, g } = canvas(64), f = g.createRadialGradient(32, 11, 1, 32, 11, 50), top = g.createLinearGradient(0, 0, 0, 13);
  for (const [s, c] of [[0, '#fff'], [0.16, '#b4b4b4'], [0.4, '#575757'], [0.7, '#1b1b1b'], [1, '#000']] as [number, string][]) f.addColorStop(s, c); g.fillStyle = f; g.fillRect(0, 0, 64, 64);
  top.addColorStop(0, '#000'); top.addColorStop(1, '#fff'); g.globalCompositeOperation = 'multiply'; g.fillStyle = top; g.fillRect(0, 0, 64, 13); const side = g.createLinearGradient(0, 0, 64, 0); side.addColorStop(0, '#000'); side.addColorStop(0.4, '#fff'); side.addColorStop(0.6, '#fff'); side.addColorStop(1, '#000'); g.fillStyle = side; g.fillRect(0, 0, 64, 64);
  cone = new THREE.CanvasTexture(k); cone.colorSpace = THREE.SRGBColorSpace; return cone;
}
/** A lamp under a tin shade on a bent arm, hung at the wall. Built once and copied. */
let arm: THREE.BufferGeometry | undefined, ball: THREE.BufferGeometry | undefined;
const fitting = () => (arm ??= join([dye(bar([0, 0, 0], [0, 0.45, -0.55], 0.03, 0.03, 3), 0x3a3d3e), dye(bar([0, 0.45, -0.55], [0, 0.2, -1], 0.03, 0.03, 3), 0x3a3d3e), lathe([[0.34, -0.02], [0.09, 0.2], [0, 0.21]], 0x2c4a43, 8).translate(0, 0, -1)]));
/** Collects the parts of one side of a house. x runs along the wall, -z is out. */
class Works {
  stone: Parts = []; iron: Parts = []; glass: Parts = []; pools: Parts = []; private m = new THREE.Matrix4(); private seed = 0; private bulk = new Map<Parts, { p: number[]; n: number[]; c: number[] }>(); private tints = new Map<number, number[]>();
  /** The wall that all that follows belongs to: its middle, how far it is turned from the front, and how high its foot is. */
  side(x = 0, z = 0, turn = 0, y = 0) { this.m.makeRotationY(turn).setPosition(x, y, z); return this; }
  put(to: Parts, ...g: Parts) { for (const q of g) to.push(q.applyMatrix4(this.m)); return this; }
  /** A box given by its edges. */
  box(to: Parts, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number, seen = 'fblrtd') {
    // Written straight into one long list: thousands of small boxes would be slow as bodies of their own.
    let q = this.bulk.get(to), t = this.tints.get(c); if (!q) this.bulk.set(to, (q = { p: [], n: [], c: [] })); if (!t) this.tints.set(c, (t = new THREE.Color(c).toArray()));
    const e = this.m.elements, X = [x0, x1], Y = [y0, y1], Z = [z0, z1];
    for (const k of seen) {
      const { n: [u, v, w], at } = FACES[k];
      for (const i of at) { const x = X[i & 1], z = Z[i >> 2]; q.p.push(e[0] * x + e[8] * z + e[12], Y[(i >> 1) & 1] + e[13], e[2] * x + e[10] * z + e[14]); q.n.push(e[0] * u + e[8] * w, v, e[2] * u + e[10] * w); q.c.push(t[0], t[1], t[2]); }
    }
    return this;
  }
  /** All parts of a list, the boxes among them. */
  all(to: Parts) { const q = this.bulk.get(to), g = new THREE.BufferGeometry(); if (!q) return to; for (const [k, a] of [['position', q.p], ['normal', q.n], ['color', q.c]] as [string, number[]][]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); return [...to, g]; }
  /** A window of nx by ny panes. */
  sash(x: number, y: number, w: number, h: number, z: number, nx: number, ny: number, lit = 0.45) {
    const s = ++this.seed, i = Math.floor(hash(s, 3) * (9 - nx)) + (hash(s, 4) < lit ? 8 : 0), j = Math.floor(hash(s, 5) * (9 - ny));
    return this.card(x, y, w, h, z, [i / 16, 1 - (j + ny) / 16, (i + nx) / 16, 1 - j / 16]);
  }
  name(n: number, x: number, y: number, w: number, h: number, z: number, from = 0, to = 1) { const v = 0.5 - (n * LINE) / 1024; return this.card(x, y, w, h, z, [from + 0.02, v - 0.067, to - 0.02, v - 0.004]); }
  private card(x: number, y: number, w: number, h: number, z: number, [u0, v0, u1, v1]: number[]) {
    const g = new THREE.PlaneGeometry(w, h).rotateY(pi).translate(x, y + h / 2, z), t = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < 4; i++) t.setXY(i, mix(u0, u1, t.getX(i)), mix(v0, v1, t.getY(i)));
    return this.put(this.glass, g);
  }
  /** A shining ball of glass. */
  bulb(x: number, y: number, z: number, r = 0.1) {
    if (!ball) { ball = new THREE.SphereGeometry(1, 6, 4); const t = ball.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, ...BULB); }
    return this.put(this.glass, ball.clone().scale(r, r, r).translate(x, y, z));
  }
  /** A lamp on the wall at z, and the light it throws down the wall: how wide and how far. */
  lamp(to: Parts, x: number, y: number, z: number, wide = 3.6, far = 5) {
    this.put(to, fitting().clone().translate(x, y, z)).bulb(x, y - 0.02, z - 1);
    const g = new THREE.PlaneGeometry(wide, far).rotateY(pi).translate(x, y + 0.5 - far / 2, z - 0.05); return this.put(this.pools, g);
  }
  /** A wall with openings (middle, sill, width, height, and whether the top is an arch, round or low), its face at z, `deep` metres thick. */
  wall(to: Parts, x0: number, x1: number, y0: number, y1: number, z: number, deep: number, holes: Hole[], c: number) {
    const s = new THREE.Shape(); s.moveTo(x0, y0); s.lineTo(x1, y0); s.lineTo(x1, y1); s.lineTo(x0, y1); s.closePath();
    for (const [x, y, w, h, arch] of holes) { const p = new THREE.Path(), r = w / 2, q = w * 0.13; p.moveTo(x - r, y); p.lineTo(x - r, arch === true ? y + h - r : arch ? y + h - q : y + h); if (arch === true) p.absarc(x, y + h - r, r, pi, 0, true); else if (arch) p.quadraticCurveTo(x, y + h + q, x + r, y + h - q); else p.lineTo(x + r, y + h); p.lineTo(x + r, y); p.closePath(); s.holes.push(p); }
    return this.put(to, facing(plate(s, deep, z, c, holes.some((h) => h[4] === true && h[2] > 1.7) ? 6 : 4)));
  }
  windows() { const map = panes(), m = new THREE.Mesh(merge(this.glass), new THREE.MeshStandardMaterial({ map, roughness: 0.28, envMapIntensity: 1.1, emissive: 0xffffff, emissiveMap: glow(), emissiveIntensity: 0 })); m.name = 'windows'; m.receiveShadow = true; return m; }
  /** The light on the walls, added to the picture when it gets dark. */
  light(colour: number) { const m = new THREE.Mesh(merge(this.pools), new THREE.MeshBasicMaterial({ map: fallen(), color: colour, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 })); m.name = 'light'; m.visible = false; return m; }
}
type Hole = [x: number, y: number, wide: number, high: number, arch?: boolean | 'low'];
const evening = (o: THREE.Object3D, night: number, power = 2.2) => {
  ((o.getObjectByName('windows') as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = night * power;
  const l = o.getObjectByName('light') as THREE.Mesh | undefined; if (l) { l.visible = night > 0.02; (l.material as THREE.MeshBasicMaterial).opacity = night; }
};

// ---- The Georgetown Steam Plant ----

const STEAM = { lat: 47.542823, lon: -122.316298, look: 236.9 };
/** The boiler house with its eight cut chimneys, the higher engine room with the year over the door, and the later hall of tin behind. */
function steamPlant() {
  const w = new Works(), s = w.stone, wall = 0xaaa694, pale = 0xbbb7a6, trim = 0x9e9a88, dark = 0x3a3d3e, door = 0xc9cac4, W = 33.25, D = 11.8, E = 13.4, H = 18, HE = 21.6, R = 0.3;
  // Two bodies, set back by the depth of the panels. Everything in front of them is wall.
  w.side(); w.box(s, -W + R, E, -1.2, H - 0.8, -D + R, D - R, wall).box(s, E - 0.1, W - R, -1.2, HE - 0.9, -D + 0.1, D - R, wall);
  w.box(s, -W + 0.2, E, H - 0.8, H - 0.74, -D + 0.2, D - 0.2, 0x77756d, 't').box(s, E, W - 0.2, HE - 0.9, HE - 0.84, -D + 0.2, D - 0.2, 0x77756d, 't');
  const roll = (x0: number, x1: number, y: number, z: number, r = 0.22) => w.put(s, dye(bar([x0, y, z], [x1, y, z], r, r, 8), pale));
  /** A moulding that turns the corner at (x, z): it runs to x = a along the front and to z = b along the side, and stands out by p below and q above. */
  const turn = (x: number, z: number, a: number, b: number, y0: number, y1: number, p: number, q = p, c = trim) => { const e = x > a ? 1 : -1, line = (o: number): P2[] => [[a, z - o], [x + e * o, z - o], [x + e * o, b], [x - e * 0.2, b], [x - e * 0.2, z + 0.2], [a, z + 0.2]]; w.put(s, prism(line(p), y0, y1, c, line(q))); };
  /** The main cornice of the engine room: a flare below a slab, and two more ledges further down. */
  const cornice = (x: number, z: number, a: number, b: number, low: number) => { turn(x, z, a, b, 17.95, 18.7, 0.06, 0.72); turn(x, z, a, b, 18.7, 19.02, 0.8, 0.84, pale); turn(x, z, a, low, 15.95, 16.35, 0.06, 0.34); turn(x, z, a, low, 16.35, 16.56, 0.42, 0.42, pale); turn(x, z, a, low, 17.2, 17.36, 0.14, 0.14); };
  const knee = (x: number, y: number, z: number) => w.put(s, dye(new THREE.SphereGeometry(0.22, 8, 6).translate(x, y, z), pale));
  /** Two sashes side by side with a post between them. */
  const pair = (x: number, y: number, width: number, h: number, z: number, nx: number, ny: number, lit?: number) => { for (const e of sides) w.sash(x + e * (width / 4 + 0.04), y, width / 2 - 0.16, h, z, nx, ny, lit); w.box(s, x - 0.1, x + 0.1, y, y + h, z - 0.07, z + 0.05, pale); };
  const parapet = (x0: number, x1: number, y: number, z: number) => w.box(s, x0, x1, y - 1.1, y, z, z + 0.3, wall).box(s, x0 - 0.04, x1 + 0.04, y, y + 0.16, z - 0.12, z + 0.36, pale);
  // The long side of the boiler house: eight tall panels, each with a pair of sashes, over small windows of the ash floor.
  const n = 8, span = (E + W) / n, bays = Array.from({ length: n }, (_, i) => -W + span * (i + 0.5));
  w.side(0, 0);
  w.wall(s, -W, E, 4.1, H - 1, -D, R, bays.map((x) => [x, 4.95, 3.35, 9.4]), wall).wall(s, -W - 0.12, E, -1.2, 4.1, -D - 0.12, R, bays.map((x) => [x, 1.25, 2.5, 1.9]), wall);
  roll(-W - 0.12, E, 4.1, -D - 0.12); knee(-W - 0.12, 4.1, -D - 0.12); parapet(-W, E, H, -D);
  // One ledge runs around the whole boiler house, up to the tower.
  turn(-W, -D, E, -3.4, 15.3, 15.7, 0.05, 0.36); turn(-W, -D, E, -3.4, 15.7, 15.9, 0.42, 0.42, pale);
  for (const x of bays) {
    pair(x, 1.25, 2.5, 1.9, -D + 0.14, 2, 3); pair(x, 9.9, 3.2, 2.7, -D + 0.2, 4, 4);
    for (const e of sides) w.box(s, x + e * 0.8 - 0.72, x + e * 0.8 + 0.72, 12.8, 14.2, -D + 0.16, -D + 0.4, pale).box(s, x + e * 0.8 - 0.74, x + e * 0.8 + 0.74, 5.05, 9.6, -D + 0.2, -D + 0.4, wall);
    w.box(s, x - 1.7, x + 1.7, 9.62, 9.86, -D + 0.05, -D + 0.4, pale).box(s, x - 1.4, x + 1.4, 1.02, 1.25, -D - 0.24, -D + 0.1, pale);
  }
  // The entrance front of the engine room.
  const mid = 23.45, T = 3.75, Z = -D - 0.55, F = Z - 0.75, lefts = [16.75, 30.2];
  w.wall(s, E, W + 0.05, 4.3, HE - 1, Z, 0.65, [...lefts.map((x): [number, number, number, number] => [x, 6.6, 2.75, 8.7]), [mid, 4.3, 6, 14.6]], wall).wall(s, E - 0.12, W + 0.17, -1.2, 4.3, Z - 0.12, 0.65, [[lefts[1], 1.4, 2.6, 2], [lefts[0], 1.4, 2.6, 2], [mid, -1.2, 5, 5.5]], wall);
  const XE = W + 0.05; roll(E - 0.1, mid - T, 4.3, Z - 0.12); roll(mid + T, XE + 0.12, 4.3, Z - 0.12); knee(XE + 0.12, 4.3, Z - 0.12); knee(E - 0.1, 4.3, Z - 0.12);
  cornice(E, Z, mid - T, D, -D); cornice(XE, Z, mid + T, D, D); for (const [a, b] of [[E, mid - T], [mid + T, XE]]) parapet(a, b, HE, Z);
  for (const x of lefts) {
    pair(x, 1.4, 2.6, 2, Z + 0.16, 2, 3); pair(x, 6.75, 2.7, 1.3, Z + 0.3, 2, 2); pair(x, 10.45, 2.7, 2.75, Z + 0.3, 2, 4); pair(x, 13.75, 2.7, 1.35, Z + 0.3, 2, 2);
    w.box(s, x - 1.38, x + 1.38, 8.15, 10.35, Z + 0.2, Z + 0.6, wall).box(s, x - 1.38, x + 1.38, 13.25, 13.7, Z + 0.1, Z + 0.6, pale).box(s, x - 1.5, x + 1.5, 6.4, 6.62, Z - 0.1, Z + 0.6, pale);
  }
  /** A tower in the middle of a front: a flared head on small blocks, a tablet with four studs, a lintel on brackets. */
  const crown = (x: number, half: number, z: number, y: number, top: number, wide: number) => {
    w.put(s, prism([[x - half - 0.02, z + 0.6], [x + half + 0.02, z + 0.6], [x + half + 0.02, z - 0.1], [x - half - 0.02, z - 0.1]], top - 1.35, top - 0.35, trim, [[x - half - 0.1, z + 0.6], [x + half + 0.1, z + 0.6], [x + half + 0.1, z - 0.7], [x - half - 0.1, z - 0.7]]));
    const roof = new THREE.Shape([[-half - 0.14, 0], [half + 0.14, 0], [half + 0.14, 0.28], [0, 0.62], [-half - 0.14, 0.28]].map(([a, b]) => new THREE.Vector2(a, b))); w.put(s, plate(roof, 1.9, z - 0.78, pale).translate(x, top - 0.35, 0));
    for (const u of row(9, wide * 2 - 0.4)) w.box(s, x + u - 0.17, x + u + 0.17, top - 1.62, top - 1.28, z - 0.32, z, pale);
    w.wall(s, x - wide, x + wide, y + 1.3, top - 1.85, z - 0.16, 0.16, [[x, y + 1.75, wide * 2 - 1.1, top - y - 4]], pale);
    for (const a of sides) for (const h of [y + 1.85, top - 2.4]) w.put(s, dye(bar([x + a * (wide - 0.3), h, z - 0.32], [x + a * (wide - 0.3), h, z - 0.1], 0.26, 0.26, 12), pale));
    w.box(s, x - wide - 0.25, x + wide + 0.25, y + 0.5, y + 1.05, z - 0.55, z + 0.1, pale); for (const u of row(6, wide * 2)) w.box(s, x + u - 0.16, x + u + 0.16, y + 0.05, y + 0.52, z - 0.4, z, pale);
  };
  // The tall window of the engine room is three posts wide and three tiers high.
  const tall = [[14, 4.1], [9.75, 4], [7.7, 1.8]]; w.wall(s, mid - T, mid + T, -1.2, 24.2, F, 0.95, [[mid, 7.6, 5.15, 10.6], [mid, -1.2, 3.6, 5.8]], wall); w.box(s, mid - T, mid + T, HE - 1, 24.2, F + 0.9, F + 4.2, wall);
  for (const u of [-1.72, 0, 1.72]) for (const [y, h] of tall) w.sash(mid + u, y, 1.45, h, F + 0.5, 2, h > 3 ? 5 : 2, 0.9);
  for (const u of [-0.86, 0.86]) w.box(s, mid + u - 0.14, mid + u + 0.14, 7.6, 18.2, F + 0.22, F + 0.7, pale); for (const y of [9.5, 13.8]) w.box(s, mid - 2.6, mid + 2.6, y, y + 0.24, F + 0.3, F + 0.7, pale); w.box(s, mid - 2.8, mid + 2.8, 7.25, 7.6, F - 0.16, F + 0.7, pale);
  crown(mid, T, F, 18.1, 24.6, 2.25);
  // The year it was built.
  const figure = (x: number, bars: string) => { const a = 0.29, b = 0.9, t = 0.1, y = 21.45, of: Record<string, [number, number, number, number]> = { a: [0, b, a + t, t], g: [0, 0, a + t, t], d: [0, -b, a + t, t], f: [-a, b / 2, t, b / 2], b: [a, b / 2, t, b / 2], e: [-a, -b / 2, t, b / 2], c: [a, -b / 2, t, b / 2], i: [0, 0, t * 1.2, b + t] }; for (const k of bars) { const [u, v, p, q] = of[k]; w.box(s, x - u - p, x - u + p, y + v - q, y + v + q, F - 0.3, F + 0.05, 0x8f8a7b); } };
  ([['i', 1.55], ['agdfbc', 0.6], ['adfbec', -0.55], ['agdfec', -1.65]] as [string, number][]).forEach(([k, u]) => figure(mid + u, k));
  // The doors, folded twice, under a raised moulding.
  const doors = (x: number, y: number, width: number, h: number, z: number, lit = 0.5) => { w.box(w.iron, x - width / 2, x + width / 2, y, y + h, z, z + 0.12, door); for (const e of sides) { w.sash(x + e * width * 0.25, y + h * 0.52, width * 0.32, h * 0.3, z - 0.02, 3, 3, lit); w.box(w.iron, x + e * width * 0.25 - width * 0.19, x + e * width * 0.25 + width * 0.19, y + h * 0.08, y + h * 0.42, z - 0.04, z, 0xb9bab3); } w.box(w.iron, x - 0.03, x + 0.03, y, y + h, z - 0.05, z, 0x8b8c86); };
  doors(mid, 0, 3.6, 4.6, F + 0.35, 1); w.box(s, mid - 2.7, mid + 2.7, 4.75, 5.15, F - 0.22, F + 0.1, pale); for (const e of sides) w.box(s, mid + e * 2.55 - 0.16, mid + e * 2.55 + 0.16, 3.7, 4.76, F - 0.2, F + 0.1, pale); w.box(s, mid - 2.4, mid + 2.4, -1, 0.05, F - 1.4, F + 0.4, 0xa39d8d);
  // The iron stairs from window to window.
  for (const y of [6.2, 9.6]) { const x = lefts[1] - 0.3; w.box(w.iron, x - 1.5, x + 1.5, y, y + 0.08, Z - 1.15, Z, dark); for (const h of [0.55, 1.05]) { w.box(w.iron, x - 1.5, x + 1.5, y + h, y + h + 0.05, Z - 1.15, Z - 1.1, dark); for (const e of sides) w.box(w.iron, x + e * 1.47 - 0.025, x + e * 1.47 + 0.025, y + h, y + h + 0.05, Z - 1.15, Z, dark); } for (const u of row(9, 2.95)) w.box(w.iron, x + u - 0.018, x + u + 0.018, y, y + 1.08, Z - 1.14, Z - 1.1, dark); }
  for (const e of sides) w.put(w.iron, beam([lefts[1] + 0.4, 2.7, Z - 0.75 + e * 0.24], [lefts[1] + 0.4, 6.3, Z - 0.75 + e * 0.24], 0.03, dark, 4), beam([lefts[1] + 0.9, 6.3, Z - 0.6 + e * 0.24], [lefts[1] - 1.1, 9.7, Z - 0.6 + e * 0.24], 0.035, dark, 4)); for (let i = 0; i < 10; i++) w.box(w.iron, lefts[1] + 0.38, lefts[1] + 0.42, 2.9 + i * 0.36, 2.94 + i * 0.36, Z - 1, Z - 0.5, dark).box(w.iron, lefts[1] + 0.8 - i * 0.2, lefts[1] + 0.98 - i * 0.2, 6.5 + i * 0.34, 6.54 + i * 0.34, Z - 0.85, Z - 0.35, dark);

  // The south end, where the coal came in: a tower with a balcony and stairs.
  w.side(-W, 0, pi / 2); const e0 = [-6.2, 6.2];
  w.wall(s, -D, D, 4.1, H - 1, 0, R, [...e0.map((x): [number, number, number, number] => [x, 4.95, 3.35, 9.4]), [0, 4.1, 6, 11.6]], wall).wall(s, -D - 0.12, D + 0.12, -1.2, 4.1, -0.12, R, [[6.1, -1.2, 2.6, 4.2], [-5.4, -1.2, 2.6, 4.2], [0, -1.2, 5, 5.2]], wall);
  for (const e of sides) roll(e * 3.6, e * (D + 0.12), 4.1, -0.12); w.box(s, -D, -3.4, 15.3, 15.7, -0.2, 0, trim).box(s, -D, -3.4, 15.7, 15.9, -0.42, 0, pale);
  parapet(-D, D, H, 0);
  for (const x of e0) { pair(x, 9.9, 3.2, 2.7, 0.2, 4, 4); for (const e of sides) w.box(s, x + e * 0.8 - 0.72, x + e * 0.8 + 0.72, 12.8, 14.2, 0.16, 0.4, pale).box(s, x + e * 0.8 - 0.74, x + e * 0.8 + 0.74, 5.05, 9.6, 0.2, 0.4, wall); w.box(s, x - 1.7, x + 1.7, 9.62, 9.86, 0.05, 0.4, pale); }
  w.wall(s, -3.5, 3.5, -1.2, 20.1, -0.7, 0.95, [[0, 8.1, 5.2, 7.5], [0, 4.25, 3.6, 3.5], [0, -1.2, 3.5, 4.5]], wall).box(s, -3.5, 3.5, H - 1, 20.1, 0.2, 3.4, wall);
  for (const u of [-1.74, 0, 1.74]) { w.sash(u, 8.25, 1.5, 2.65, -0.3, 4, 4, 0.7).box(s, u - 0.75, u + 0.75, 13.25, 15.5, -0.34, 0.2, pale).box(s, u - 0.75, u + 0.75, 11.2, 13, -0.4, 0.2, wall).box(s, u - 0.5, u + 0.5, 11.55, 12.65, -0.46, -0.3, pale); }
  for (const u of [-0.87, 0.87]) w.box(s, u - 0.13, u + 0.13, 8.1, 15.6, -0.5, 0.1, wall);
  w.box(s, -2.7, 2.7, 7.8, 8.12, -0.84, 0, pale); crown(0, 3.5, -0.7, 15.7, 20.5, 2.3); w.box(s, -0.9, 0.9, 17.4, 18.7, -0.86, -0.6, trim);
  doors(0, 4.3, 3.6, 3.4, -0.3); doors(0, 0, 3.5, 3.25, -0.3); for (const x of [6.1, -5.4]) doors(x, 0, 2.6, 2.95, 0.05);
  w.box(w.iron, -2.6, 2.6, 4.1, 4.24, -2, -0.6, 0xd9d8d0); for (const h of [0.55, 1.05]) w.box(w.iron, -2.6, 1.3, 4.24 + h, 4.29 + h, -2, -1.95, dark).box(w.iron, -2.6, -2.56, 4.24 + h, 4.29 + h, -2, -0.7, dark); for (const u of row(11, 3.9)) w.box(w.iron, u - 0.67, u - 0.63, 4.2, 5.3, -2, -1.96, dark);
  // The ground lies a little lower here, so there are steps of concrete below the doors, and the stair goes down to them.
  w.box(s, -7.6, 8, -1.2, -0.02, -0.95, 0, 0xa39d8d).box(s, -7.9, 8.3, -1.2, -0.2, -2.35, 0, 0x99937f);
  for (const z of [-1.95, -1.05]) w.put(w.iron, beam([1.4, 4.2, z], [4.14, -0.24, z], 0.07, 0xd9d8d0, 4), beam([1.4, 5.25, z], [4.14, 0.82, z], 0.03, 0xd9d8d0, 4)); for (let i = 1; i < 15; i++) w.box(w.iron, 1.26 + i * 0.186, 1.54 + i * 0.186, 4.2 - i * 0.3, 4.24 - i * 0.3, -1.95, -1.05, 0xd9d8d0);

  // The side to the airfield: blind panels, cast for a hall that was never built.
  w.side(0, D, pi); w.wall(s, -E, W, 0.6, H - 1, 0, R, bays.flatMap((x): [number, number, number, number][] => [[-x, 1, 4.7, 6.6], [-x, 8.3, 4.7, 7.6]]), wall).box(s, -E, W, -1.2, 0.6, 0, R, wall); parapet(-E, W, H, 0);
  // The other end, with three rows of windows for the switches.
  w.side(W, 0, -pi / 2); const e1 = [-7.4, 0, 7.4]; w.wall(s, -D, D, 4.3, HE - 1, 0, R, e1.map((x): [number, number, number, number] => [x, 6.6, 3.2, 8.7]), wall).wall(s, -D - 0.12, D + 0.12, -1.2, 4.3, -0.12, R, e1.map((x): [number, number, number, number] => [x, 1.4, 2.6, 2]), wall);
  roll(-D - 0.6, D, 4.3, -0.17); parapet(-D, D, HE, 0);
  for (const x of e1) { pair(x, 1.4, 2.6, 2, 0.05, 2, 3); for (const y of [6.75, 9.7, 12.6]) { pair(x, y, 3.1, 2.45, 0.22, 3, 4); w.box(s, x - 1.6, x + 1.6, y - 0.3, y, 0.05, 0.3, pale); } }
  // Where the engine room stands higher than the boilers.
  w.side(E, 0, pi / 2); w.box(s, -D, D, H - 1, HE, 0, 0.3, wall).box(s, -D, D, HE, HE + 0.16, -0.1, 0.36, pale); w.side(0, D, pi); w.box(s, -W, -E, -1.2, HE, 0, 0.3, wall);

  // The hall of sheet metal at the back, with its stepped top.
  const tin = 0xd2d0c6, seam = 0xbab8ae, x0 = 8.8, x1 = 29.4, z1 = 23.4; w.side(); const t = w.iron;
  w.box(t, x0 + 4.4, x1, -1.2, 20.6, D - 0.2, z1, tin).box(t, x0 + 7.6, x1 - 3.4, 20.6, 23.2, D + 1.6, z1 - 0.1, tin).box(t, x0 + 7.4, x1 - 3.2, 23.2, 23.4, D + 1.4, z1 + 0.1, seam).box(t, x0 + 4.3, x1 + 0.1, 20.6, 20.75, D, z1 + 0.1, seam); w.box(t, x0 + 13, x0 + 14.6, 23.4, 24.1, D + 5, D + 7, dark);
  w.put(t, dye(plateOf([[x0, -1.2], [x0 + 4.4, -1.2], [x0 + 4.4, 12.6], [x0, 9.6]], z1 - D, D), tin)); for (let x = x0 + 1.4; x < x1; x += 1.47) w.box(t, x - 0.03, x + 0.03, 0, x < x0 + 4.4 ? 9.6 + ((x - x0) / 4.4) * 3 : 20.6, z1, z1 + 0.04, seam); for (let z = D + 1.4; z < z1; z += 1.47) w.box(t, x1, x1 + 0.04, 0, 20.6, z - 0.03, z + 0.03, seam);
  w.box(t, x0, x1 + 0.03, 6.9, 7, z1, z1 + 0.05, seam).box(t, x0 + 4.4, x1 + 0.03, 13.7, 13.8, z1, z1 + 0.05, seam);
  w.side(0, z1, pi); for (const [x, y] of [[16.4, 8.6], [23, 8.6], [16.4, 2.2]]) { w.box(t, -x - 1.35, -x + 1.35, y - 0.12, y + 3.1, -0.06, 0.02, 0x9b9a92); w.sash(-x, y, 2.4, 2.9, -0.09, 4, 4); } w.box(t, -23.8, -21, 0.42, 3.9, -0.08, 0, 0xa9a89f).box(t, -22.43, -22.37, 0.5, 3.8, -0.1, -0.08, 0x77766e).box(s, -24.1, -20.7, -1.2, 0.44, -1.1, 0, 0xa39d8d); w.sash(-x0 - 1.7, 3.2, 1.1, 1.8, -0.05, 2, 3);
  w.side(); w.put(t, dye(rod(0.42, 0.42, 10.4, x0 + 3.6, 11.4, z1 - 1.6, 12), 0xe2e1da), dye(rod(0.55, 0.55, 1, x0 + 3.6, 21.6, z1 - 1.6, 12), 0xe2e1da));

  // Chimneys cut short so that aeroplanes clear them, and what else is on the roof.
  for (const x of [-27.5, -16.4, -5.3, 5.8]) for (const z of [-6.4, 6.4]) w.put(t, lathe([[0.95, H - 0.9], [0.95, H - 0.2], [0.78, H - 0.1], [0.78, H + 0.9], [1.12, H + 1.75], [1.16, H + 2.1], [1.06, H + 2.1], [0.7, H + 1.1]], 0x35373a, 18).translate(x, 0, z));
  w.box(s, -29, 9.5, H - 0.8, H + 0.35, -1.9, 1.9, 0x8f8b80); for (let i = 0; i < 9; i++) for (const e of sides) w.box(t, -28.4 + i * 4.2, -24.9 + i * 4.2, H - 0.4, H + 0.2, e * 1.95 - 0.02, e * 1.95 + 0.02, 0x53656c); w.put(s, prism([[-29.3, -2.2], [9.8, -2.2], [9.8, 2.2], [-29.3, 2.2]], H + 0.35, H + 0.9, 0x6f706c, [[-29.3, -0.1], [9.8, -0.1], [9.8, 0.1], [-29.3, 0.1]]));
  for (const x of row(24, 45)) w.box(t, x - 9.9 - 0.02, x - 9.9 + 0.02, H, H + 1, -D + 1.6, -D + 1.64, dark); w.box(t, -32.4, 12.6, H + 0.98, H + 1.03, -D + 1.58, -D + 1.64, dark).box(t, -32.4, 12.6, H + 0.5, H + 0.54, -D + 1.58, -D + 1.64, dark);
  for (const [x, z, y] of [[mid - 3.2, F + 0.6, 24.6], [mid + 3.2, F + 0.6, 24.6], [-W - 0.4, -3, 20.4], [-W - 0.4, 3, 20.4]]) w.put(t, beam([x, y - 0.4, z], [x, y + 3.6, z], 0.035, dark, 4), block(0.18, 0.3, 0.18, x, y + 3.7, z, 0xa03020));
  w.put(t, beam([-30.6, H - 0.5, -4.6], [-30.6, H + 3.6, -4.6], 0.12, dark, 6), beam([-30.6, H - 0.5, 4.6], [-30.6, H + 2.4, 4.6], 0.1, dark, 6));
  // Lamps under tin shades over the doors, and a board with the name.
  const lamp = (x: number, y: number, z: number, wide?: number, far?: number) => w.lamp(t, x, y, z, wide, far); w.side();
  for (const e of sides) { lamp(mid + e * 2.2, 5.9, F, 3.6, 6.4); lamp(lefts[0] + e * 1.7, 4.9, Z - 0.14, 3.8, 5.4); } for (const x of bays.slice(0, -1)) lamp(x + span / 2, 4.9, -D - 0.14, 4.6, 5.4);
  w.side(-W, 0, pi / 2); lamp(0, 7.9, -0.72, 3.4, 4); lamp(6.1, 3.35, -0.14, 3.4, 3.9); lamp(-5.4, 3.35, -0.14, 3.4, 3.9); w.side(W, 0, -pi / 2); for (const x of [-3.7, 3.7]) lamp(x, 4.9, -0.14, 4.6, 5.4);
  w.side(mid - 8.5, F - 5.5, 0); for (const e of sides) w.box(t, e * 2.05 - 0.06, e * 2.05 + 0.06, -0.5, 1.75, -0.02, 0.1, 0x5b5146); w.box(t, -2, 2, 0.75, 1.6, 0, 0.08, 0xe9e4d4); w.name(0, 0, 0.9, 3.8, 0.55, -0.012);
  return group(made(w.all(s), 'concrete'), made(w.all(t), 'paint'), w.windows(), w.light(0x9a6f42));
}
/** A flat shape set up along z. */
function plateOf(pts: P2[], deep: number, z: number) { return new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: deep, bevelEnabled: false }).translate(0, 0, z); }

// ---- The old brewery on Airport Way ----

/** The front line runs along -z = 0. x grows to the northwest, and the lane between the malt house and the brew house comes in at x = -3. */
const BREW = { lat: 47.550065, lon: -122.317555, look: 235.7 };
const BRICK = { malt: 0x8f5040, engine: 0x9c5443, stock: 0xa85c41, brew: 0xa65d44, office: 0xb0604a, boiler: 0x7d4537, bottles: 0xa9705a };
const COPING = 0x8d8672, ROCK = 0xa39a7f, MOSS = 0x77735f, STEEL = 0x44484a, THIN = 0x5f3229;
/** What the houses of the brewery have in common. b takes the brick, everything else goes to the stone of w. */
function mason(w: Works, b: Parts) {
  const s = w.stone, bar_ = (p: P3, q: P3, r: number, c: number) => dye(bar(p, q, r, r, 4), c);
  /** A row of small blocks below a ledge. */
  const teeth = (x0: number, x1: number, y: number, z: number, c: number, gap = 0.5, h = 0.3) => { const n = Math.max(1, Math.round((x1 - x0) / gap)); for (let i = 0; i < n; i++) { const x = x0 + ((i + 0.5) / n) * (x1 - x0); w.box(b, x - 0.1, x + 0.1, y - h, y, z - 0.14, z + 0.02, c, 'flrd'); } };
  const ledge = (x0: number, x1: number, y: number, z: number, c = COPING, h = 0.26, out = 0.26) => w.box(s, x0, x1, y, y + h, z - out, z + 0.1, c, 'flrtd');
  /** A round arch of bricks standing out from the wall. */
  const hood = (x: number, y: number, r: number, wide: number, z: number, c: number) => { const o = new THREE.Shape(); o.absarc(x, y, r + wide, 0, pi, false); o.absarc(x, y, r, pi, 0, true); o.closePath(); w.put(b, facing(plate(o, 0.12, z - 0.1, c, r > 0.9 ? 7 : 4))); };
  /** A low arch of bricks over a window that ends at y. */
  const brow = (x: number, y: number, wide: number, z: number, c: number) => { const r = wide / 2, q = wide * 0.13, o = new THREE.Shape([[r + 0.06, y - q], [r * 0.36, y - q * 0.1], [-r * 0.36, y - q * 0.1], [-r - 0.06, y - q], [-r - 0.2, y - q + 0.3], [-r * 0.4, y + 0.29], [r * 0.4, y + 0.29], [r + 0.2, y - q + 0.3]].map(([a, v]) => new THREE.Vector2(x + a, v))); w.put(b, facing(plate(o, 0.06, z - 0.05, c, 1))); };
  /** Glass behind an opening, with a stone sill. */
  const pane = ([x, y, wide, h]: Hole, z: number, nx: number, ny: number, lit = 0.4, sill = true) => { w.sash(x, y, wide, h, z + 0.24, nx, ny, lit); if (sill) w.box(s, x - wide / 2 - 0.16, x + wide / 2 + 0.16, y - 0.2, y, z - 0.12, z + 0.2, COPING, 'flrtd'); };
  const base = (x0: number, x1: number, h: number, z: number, skip: [number, number][] = []) => { let a = x0; for (const [p, q] of [...skip, [x1, x1]]) { if (p > a) w.box(s, a, p, -1.6, h - 0.45, z - 0.16, z + 0.2, ROCK).box(s, a, p, h - 0.45, h, z - 0.26, z + 0.2, MOSS); a = q; } };
  const quoins = (x: number, y0: number, y1: number, z: number, e: number) => { for (let y = y0, i = 0; y < y1 - 0.1; y += 0.5, i++) w.box(s, Math.min(x, x + e * (i % 2 ? 0.75 : 0.45)), Math.max(x, x + e * (i % 2 ? 0.75 : 0.45)), y, Math.min(y + 0.47, y1), z - 0.07, z + 0.1, ROCK, 'flr'); };
  /** Big doors of boards with a cross of beams. */
  const gate = (x: number, y: number, wide: number, h: number, z: number, c: number) => { w.box(s, x - wide / 2, x + wide / 2, y, y + h, z, z + 0.1, c); for (const v of [0.02, 0.5, 0.95]) w.box(s, x - wide / 2, x + wide / 2, y + h * v, y + h * v + 0.18, z - 0.05, z, c); for (const e of [-1, 0, 1]) w.box(s, x + e * (wide / 2 - 0.1) - 0.09, x + e * (wide / 2 - 0.1) + 0.09, y, y + h, z - 0.05, z, c); for (const e of sides) w.put(s, bar_([x + e * 0.15, y + h * 0.95, z - 0.03], [x + e * (wide / 2 - 0.2), y + h * 0.55, z - 0.03], 0.09, c)); };
  /** The rest of a house: side and back walls, and a flat roof behind the parapet. */
  const body = (x0: number, x1: number, z0: number, z1: number, h: number, c: number, drop = 0.9) => { w.box(b, x0, x1, -1.6, h - drop, z0 + 0.3, z1, c); w.box(s, x0 + 0.3, x1 - 0.3, h - drop, h - drop + 0.06, z0 + 0.3, z1 - 0.3, 0x5b5a57); for (const [p, q, r, t] of [[x0, x0 + 0.35, z0 + 0.3, z1], [x1 - 0.35, x1, z0 + 0.3, z1], [x0, x1, z1 - 0.35, z1]]) w.box(b, p, q, h - drop - 0.1, h, r, t, c).box(s, p - 0.05, q + 0.05, h, h + 0.14, r - 0.05, t + 0.05, COPING); };
  const front = (x0: number, x1: number, y0: number, y1: number, z: number, holes: Hole[], c: number) => w.wall(b, x0, x1, y0, y1, z, 0.36, holes, c);
  const lamp = (x: number, y: number, z: number, wide?: number, far?: number) => w.lamp(s, x, y, z, wide, far ?? Math.min(6.4, y + 0.9));
  return { s, bar_, teeth, ledge, hood, brow, pane, base, quoins, gate, body, front, lamp };
}
function brewery() {
  const w = new Works(), b: Parts = [], { s, bar_, teeth, ledge, hood, brow, pane, base, quoins, gate, body, front, lamp } = mason(w, b), coping = COPING, rock = ROCK, moss = MOSS, steel = STEEL, thin = THIN, green = 0x3d6470, timber = 0x6f8b96;

  // The engine house: great arches in banded brick, two rows of wide windows above. It turns the corner into the lane.
  const E = 19.4, HE = 17.9, c = BRICK.engine; w.side(); body(0.32, E, 0, 22.4, HE, c);
  const engine = (x0: number, x1: number, n: number) => {
    const at = Array.from({ length: n }, (_, i) => mix(x0, x1, (i + 0.5) / n) + ((n - 1) / 2 - i) * -0.12), low = at.map((x): Hole => [x, 1.55, 2.45, 5.45, true]), mid = at.map((x): Hole => [x, 9.95, 2.6, 2.5]), top = at.map((x): Hole => [x, 14, 2.6, 1.25]), groove = 0x46261f;
    front(x0, x1, 1.5, 9.3, 0, low, c); front(x0, x1, 9.3, HE, 0, [...mid, ...top], c); base(x0, x1, 1.5, 0);
    low.forEach((h) => { pane(h, 0, 4, 8, 0.95, false); w.box(s, h[0] - 0.07, h[0] + 0.07, 1.55, 5.7, 0.12, 0.26, steel).box(s, h[0] - 1.2, h[0] + 1.2, 5.62, 5.8, 0.1, 0.26, steel); for (const e of sides) for (const [a, x, y] of [[0.42, 1.95, 6.655], [0.86, 1.5, 7.375], [1.32, 0.52, 8.35]]) w.put(s, bar_([h[0] + e * Math.cos(a) * 1.24, 5.78 + Math.sin(a) * 1.24, 0], [h[0] + e * x, y, 0], 0.035, groove)); });
    mid.forEach((h) => { for (const e of sides) w.box(s, h[0] + e * 0.66 - 0.6, h[0] + e * 0.66 + 0.6, h[1], h[1] + h[3], 0.2, 0.3, 0xb3b0a6); w.box(s, h[0] - 0.08, h[0] + 0.08, h[1], h[1] + h[3], 0.05, 0.3, steel).box(s, h[0] - 1.55, h[0] + 1.55, h[1] + h[3], h[1] + h[3] + 0.42, -0.1, 0.2, moss).box(s, h[0] - 1.6, h[0] + 1.6, h[1] - 0.24, h[1], -0.16, 0.2, coping); });
    top.forEach((h) => { for (const e of sides) w.sash(h[0] + e * 0.66, h[1], 1.2, h[3], 0.24, 3, 2, 0.5); w.box(s, h[0] - 0.08, h[0] + 0.08, h[1], h[1] + h[3], 0.05, 0.3, steel).box(s, h[0] - 1.6, h[0] + 1.6, h[1] - 0.2, h[1], -0.16, 0.2, coping).box(s, h[0] - 1.5, h[0] + 1.5, h[1] + h[3], h[1] + h[3] + 0.16, -0.12, 0.2, moss); });
    // Deep joints between the bands, and flat posts between the windows.
    const gaps = [x0, ...at.flatMap((x) => [x - 1.24, x + 1.24]), x1]; for (let y = 2.3; y < 7.6; y += 0.72) for (let i = 0; i < gaps.length; i += 2) { const d = y > 7 ? 0.26 : y > 6 ? 0.71 : 0; w.box(s, gaps[i] + (i ? d : 0), gaps[i + 1] - (i + 2 < gaps.length ? d : 0), y, y + 0.07, -0.025, 0.05, groove, 'ftd'); }
    for (const x of [x0 + 0.62, ...at.slice(1).map((x, i) => (x + at[i]) / 2), x1 - 0.62]) w.box(b, x - 0.62, x + 0.62, 9.3, 15.9, -0.17, 0.05, c, 'flrtd');
    ledge(x0, x1, 8.75, 0, moss, 0.42, 0.34); teeth(x0 + 0.1, x1 - 0.1, 8.72, 0, c); w.box(b, x0, x1, 15.9, 16.35, -0.2, 0.05, c, 'flrtd'); teeth(x0 + 0.1, x1 - 0.1, 16.95, 0, c, 0.4, 0.55); ledge(x0, x1, 16.95, 0, moss, 0.22, 0.3); ledge(x0, x1, HE, 0, coping, 0.16, 0.1);
    for (const x of at.slice(1).map((x, i) => (x + at[i]) / 2)) lamp(x, 7.6, 0, 4.4, 7);
  };
  engine(0, E, 4); w.side(0, 11.2, pi / 2); engine(-11.2, 11.2, 5); w.side(); w.put(s, lathe([[0.95, HE - 0.9], [0.95, HE + 0.3], [0.6, HE + 0.75], [0, HE + 0.9]], 0x9a988c, 14).translate(10.4, 0, 3));

  // The tall malt house: a door between two slim windows, blind arches under one running moulding, small windows high up.
  const T1 = 30.8, HT = 21.6, k1 = BRICK.malt, trio = [22, 25.1, 28.2]; body(E, T1, 0, 24, HT, k1); quoins(E, 1.3, 7.3, 0, 1);
  const foot = trio.map((x, i): Hole => (i === 1 ? [x, -1.6, 2.1, 7.7, true] : [x, 1.35, 1, 5, true])), blind = trio.map((x): Hole => [x, 7.95, 0.95, 5.9, true]), row1 = trio.map((x): Hole => [x, 15.8, 0.85, 1.7, true]), row2 = trio.map((x): Hole => [x, 18.5, 0.85, 1.6]);
  front(E, T1, -1.6, 7.35, 0, foot, k1); front(E, T1, 7.35, HT, 0, [...blind, ...row1, ...row2], k1); base(E, T1, 1.3, 0, [[24.05, 26.15]]); [...row1, ...row2].forEach((h) => pane(h, 0, 2, 3, 0.3));
  foot.forEach((h, i) => { const r = h[2] / 2, y = h[1] + h[3] - r; hood(h[0], y, r + 0.02, 0.34, 0, thin); w.box(s, h[0] - 0.17, h[0] + 0.17, y + r + 0.22, y + r + 0.72, -0.22, 0.05, moss); for (const e of sides) w.box(s, h[0] + e * (r + 0.3) - 0.2, h[0] + e * (r + 0.3) + 0.2, y - 0.2, y, -0.2, 0.05, moss); if (i === 1) { gate(h[0], 0, 2.1, 4.9, 0.2, timber); w.sash(h[0], 4.9, 2.1, 1.25, 0.24, 4, 2, 0.9); } else pane(h, 0, 2, 8, 0.6); });
  blind.forEach((h, i) => { hood(h[0], h[1] + h[3] - 0.47, 0.5, 0.26, 0, thin); if (i === 1) pane([h[0], 8, 0.8, 1.7], -0.02, 2, 3, 0.4, false); }); [E + 0.5, ...trio.flatMap((x) => [x - 0.62, x + 0.62]), T1 - 0.5].forEach((x, i, all) => { if (i % 2) w.box(b, all[i - 1], x, 13.25, 13.5, -0.1, 0.05, thin, 'flrtd'); });
  w.box(s, E, T1, 15.2, 15.42, -0.14, 0.05, coping); for (const x of [E, T1 - 0.55]) w.box(b, x, x + 0.55, 7.6, HT, -0.14, 0.05, k1, 'flrtd'); ledge(E - 0.04, T1 + 0.04, HT, 0, coping, 0.18, 0.12); ledge(E, T1, 7.35, 0, moss, 0.3, 0.3); teeth(E + 0.1, T1 - 0.1, 7.33, 0, k1); lamp(23.5, 6.6, 0, 3.2); lamp(26.7, 6.6, 0, 3.2);
  // The long wall: seven bays of three, one with a raised parapet. The last two are blind.
  const M1 = 109.6, HM = 15, k2 = BRICK.malt, bay = (M1 - T1) / 7; body(T1, 49.3, 0, 23.1, HM, k2); body(49.3, M1, 0, 26.9, HM, k2); quoins(M1, 1.3, 7.3, 0, -1);
  const third = Array.from({ length: 21 }, (_, i) => T1 + (bay / 3) * (i + 0.5)), slits = third.map((x): Hole => [x, 1.4, 0.95, 5.1, true]), attic = third.flatMap((x, i): Hole[] => (i < 15 ? [[x, 7.85, 0.85, 1.4], [x, 10.7, 0.85, 1.8, true]] : [[x, 7.85, 0.85, 1.5]]));
  front(T1, M1, -1.6, 7.35, 0, slits, k2); front(T1, M1, 7.35, HM, 0, attic, k2); base(T1, M1, 1.3, 0); slits.forEach((h) => { pane(h, 0, 2, 8, 0.45); hood(h[0], 6.03, 0.49, 0.24, 0, thin); }); attic.forEach((h) => pane(h, 0, 2, 3, 0.35));
  third.slice(15).forEach((x, i) => { if (i % 3 < 2) w.box(b, x + 1.45, x + 2.3, 7.7, 13.3, -0.12, 0.05, k2, 'flrtd'); });
  for (let i = 0; i < 8; i++) w.box(b, Math.max(T1, T1 + bay * i - 0.35), Math.min(M1, T1 + bay * i + 0.35), 7.5, HM, -0.18, 0.05, k2, 'flrtd'); ledge(T1, M1, 7.35, 0, moss, 0.3, 0.3); w.box(b, T1, M1, 13.3, 13.7, -0.2, 0.05, k2, 'flrtd'); ledge(T1, M1, 13.7, 0, moss, 0.2, 0.32); ledge(T1, M1, HM, 0, coping, 0.16, 0.1);
  const up = T1 + bay; w.box(b, up, up + bay, HM, HM + 1.1, 0, 0.4, k2).box(b, up + 2.4, up + bay - 2.4, HM + 1.1, HM + 1.7, 0, 0.4, k2).box(s, up - 0.05, up + bay + 0.05, HM + 1.1, HM + 1.22, -0.06, 0.46, moss).box(s, up + 2.35, up + bay - 2.35, HM + 1.7, HM + 1.84, -0.06, 0.46, moss); w.name(2, up + bay / 2, HM + 0.32, 6, 0.8, -0.03);
  for (const x of [up, up + bay]) { w.box(b, x - 0.45, x + 0.45, HM, HM + 1.7, -0.2, 0.5, k2); w.put(s, lathe([[0.62, HM + 1.7], [0.62, HM + 1.95], [0.3, HM + 2.1], [0.42, HM + 2.5], [0.2, HM + 2.95], [0, HM + 3]], moss, 10).translate(x, 0, 0.15)); } for (let i = 0; i < 7; i++) lamp(T1 + bay * i + bay / 3, 6.9, 0, 4.2);

  // Beyond the lane: the tall house with its slits and the name on a slab of sandstone.
  const x0 = -27.2, x1 = -5.9, H = 21.6, k = BRICK.stock, slots = Array.from({ length: 7 }, (_, i) => x1 - 1.9 - i * 2.92);
  body(x0, x1, -1.2, 13.4, H, k); const F = -1.2, three = [8.3, 12.4, 16.6].map((y, i) => slots.map((x): Hole => [x, y, 0.85, [2.5, 2.6, 3.5][i], i === 2]));
  const hall: Hole[] = [[-9.3, -1.6, 1.8, 7.6, true], [-23.8, -1.6, 1.8, 7.6, true], ...[-14, -16.6, -19.2].map((x): Hole => [x, 0.9, 0.95, 4.9])];
  front(x0, x1, -1.6, 7.2, F, hall, k); front(x0, x1, 7.2, H, F, three.flat(), k); base(x0, x1, 1.1, F, [[-24.7, -22.9], [-10.2, -8.4]].map(([p, q]) => [p, q] as [number, number])); three.flat().forEach((h) => pane(h, F, 2, h[3] > 3 ? 6 : 4, 0.35)); hall.forEach((h, i) => { w.sash(h[0], Math.max(0.6, h[1]), h[2], Math.min(5.4, h[3]), F + 0.24, i < 2 ? 4 : 2, 8, 0.85); if (i < 2) { w.box(s, h[0] - 0.9, h[0] + 0.9, -0.6, 0.6, F + 0.1, F + 0.3, rock).box(s, h[0] - 0.05, h[0] + 0.05, 0.6, 5.2, F + 0.12, F + 0.24, 0x2f6a58).box(s, h[0] - 0.9, h[0] + 0.9, 3.4, 3.56, F + 0.12, F + 0.24, 0x2f6a58); for (const e of sides) w.box(s, h[0] + e * 0.86 - 0.06, h[0] + e * 0.86 + 0.06, 0.6, 5.1, F + 0.1, F + 0.24, 0x2f6a58); } });
  for (const h of three[2]) hood(h[0], h[1] + h[3] - 0.42, 0.45, 0.24, F, 0x6a382e); for (const h of [hall[0], hall[1]]) hood(h[0], h[1] + h[3] - h[2] / 2, h[2] / 2, 0.36, F, 0x6a382e);
  for (const x of [x0, (slots[1] + slots[2]) / 2 - 0.35, (slots[4] + slots[5]) / 2 - 0.35, x1 - 0.7]) w.box(b, x, x + 0.7, 7.5, H, F - 0.2, F + 0.05, k, 'flrtd'); w.box(b, x0, x1, 20.45, H, F - 0.2, F + 0.05, k, 'flrtd'); quoins(x1, 1.25, 7, F, -1); quoins(x0, 1.25, 7, F, 1); for (const x of [-12.6, -21.4]) quoins(x, 1.25, 7, F, 1);
  ledge(x0, x1, 7.15, F, moss, 0.42, 0.24); ledge(x0 - 0.04, x1 + 0.04, H, F, coping, 0.18, 0.1); w.box(s, -20.6, -12.6, 5.95, 7.1, F - 0.12, F + 0.05, 0x9c8560); w.name(3, -16.6, 6.05, 7.7, 0.94, F - 0.14); lamp(-11.4, 5.2, F, 3); lamp(-21.6, 5.2, F, 3);
  // Its side towards the lane.
  w.side(x1, 6.1, -pi / 2); const deep = [-5.6, -2.8, 0, 2.8, 5.6]; for (const [y, h, arch] of [[8.3, 2.5, false], [12.4, 2.6, false], [16.6, 3.5, true]] as [number, number, boolean][]) { front(-7.3, 7.3, y - 0.6, y + h + 0.9, -0.12, deep.map((x): Hole => [x, y, 0.95, h, arch]), k); deep.forEach((x) => { pane([x, y, 0.95, h], -0.27, 2, h > 3 ? 6 : 4, 0.35); if (arch) hood(x, y + h - 0.47, 0.5, 0.25, -0.12, 0x6a382e); }); } ledge(-7.3, 7.3, 7.15, 0, moss, 0.4, 0.24); base(-7.3, 7.3, 1.1, 0, [[2.5, 4.3]]); gate(3.4, 0, 1.7, 3.3, -0.1, 0x4a3029); for (const x of [-5.6, -2.8, 0]) { w.box(b, x - 0.75, x + 0.75, 1.9, 5.4, -0.1, 0.02, thin, 'flrtd'); w.sash(x, 2.1, 1.05, 3, -0.12, 2, 6, 0.6); w.box(s, x - 0.7, x + 0.7, 1.92, 2.1, -0.2, 0, coping, 'flrtd'); } lamp(3.4, 4.3, 0, 3.2);
  // Behind it a low piece of the old brew house is left.
  const back = -8.7; w.side(); body(-27, back, 12.9, 20.2, 8.4, BRICK.brew); w.side(back, 16.8, -pi / 2, 0.5); gate(1.4, 0, 2.2, 3.1, -0.06, green); w.box(s, 0.1, 2.7, 3.1, 3.34, -0.16, 0, 0xa8483c); for (const y of [1.2, 5.3]) { w.box(s, -2.1, -0.6, y - 0.18, y, -0.14, 0, coping, 'flrtd'); w.sash(-1.35, y, 1.2, 1.9, -0.04, 3, 5, 0.7); brow(-1.35, y + 2, 1.2, 0, thin); } w.sash(1.4, 5.3, 1.2, 1.9, -0.04, 3, 5, 0.7); brow(1.4, 7.3, 1.2, 0, thin); w.box(s, 0.65, 2.15, 5.12, 5.3, -0.14, 0, coping, 'flrtd'); lamp(1.4, 4.1, 0, 3.4);
  // An iron bridge over the lane, and strings of bulbs from hook to hook.
  w.side(); w.box(s, x1, 0, 11.4, 11.55, 3.4, 4.8, steel); for (const z of [3.4, 4.8]) { for (const y of [12, 12.6]) w.box(s, x1, 0, y, y + 0.05, z - 0.03, z + 0.03, steel); for (const u of row(9, 5.8)) w.box(s, -2.95 + u - 0.025, -2.95 + u + 0.025, 11.4, 12.62, z - 0.025, z + 0.025, steel); w.put(s, bar_([x1, 9.8, z], [-2.95, 11.4, z], 0.05, steel), bar_([0, 9.8, z], [-2.95, 11.4, z], 0.05, steel)); }
  for (const [z, end] of [[1.2, x1], [8.6, x1], [12.6, x1], [18.2, back], [23.4, -11.3], [28.4, -11.3]]) { const from = z > 22.4 ? -0.5 : 0, sag = (t: number) => 6.2 - 0.8 * Math.sin(t * pi); w.box(s, from - 0.12, from + 0.1, 6.12, 6.28, z - 0.04, z + 0.04, steel).box(s, end - 0.1, end + 0.12, 6.12, 6.28, z - 0.04, z + 0.04, steel); for (let i = 0; i < 8; i++) { const t = i / 8, u = (i + 1) / 8; w.put(s, dye(bar([mix(from, end, t), sag(t), z], [mix(from, end, u), sag(u), z], 0.014, 0.014, 3), 0x202224)); if (i) w.bulb(mix(from, end, t), sag(t) - 0.09, z, 0.085); } }

  // The stock house, as it was cut: blind arches below, hooded windows above, and grey concrete where the rest was taken away.
  const L1 = x0, U = -44.4, L0 = -46.6, HL = 15.3, m = BRICK.brew, Z = -1.4, cut = 0xa8a393, beige = 0xb5ae9b, seam = 0x948d7c, blue = 0x31505f, slate = 0x7a756c, edge = 0x5d574d; body(U, L1, Z, 27.8, HL, m); w.box(b, L0, U, -1.6, 8.3, Z + 0.3, 27.8, m).box(s, -69.4, -11, -1.6, 12.4, 20.2, 39.6, slate).box(s, -69.2, -11.2, 12.4, 12.46, 20.4, 39.4, 0x8b8a84);
  const hoods = [-30.6, -34.1, -37.4, -39.7, -42.4], lows = [-39.8, -42.5, -45.1].map((x): Hole => [x, 1.9, 1.15, 3.9, true]), ups = hoods.map((x): Hole => [x, 8.75, 1.2, 3.3, true]);
  front(L0, L1, -1.6, 8.3, Z, [[L1 - 2.8, -1.6, 3.2, 5.4], [L1 - 7, -1.6, 2.7, 5.4], ...lows], m); front(U, L1, 8.3, HL, Z, ups, m); base(L0, L1 - 8.6, 1.2, Z);
  for (const [x, , , h] of lows) { w.box(b, x - 0.6, x + 0.6, 1.9, 1.9 + h, Z + 0.12, Z + 0.4, m).box(s, x - 0.75, x + 0.75, 1.72, 1.9, Z - 0.1, Z + 0.2, coping); hood(x, 5.22, 0.6, 0.3, Z, thin); }
  ups.forEach((h, i) => { hood(h[0], 11.45, 0.62, 0.34, Z, thin); w.box(b, h[0] - 0.62, h[0] + 0.62, 8.75, 12.1, Z + 0.14, Z + 0.4, m).box(s, h[0] - 0.62, h[0] + 0.62, 11.1, 11.34, Z + 0.02, Z + 0.3, coping); if (i !== 1) w.sash(h[0], 8.75, 1.1, 2.35, Z + 0.12, 2, 5, 0.5); });
  for (const [x, wide, c] of [[L1 - 2.8, 3.2, 0x4c5254], [L1 - 7, 2.7, 0x33475a]]) { w.box(s, x - wide / 2, x + wide / 2, 0, 3.8, Z + 0.22, Z + 0.34, c); for (let y = 0.5; y < 3.7; y += 0.46) w.box(s, x - wide / 2, x + wide / 2, y, y + 0.03, Z + 0.19, Z + 0.23, 0x2a3136, 'f'); } for (const e of [L1 - 4.7, L1 - 1.1]) w.box(s, e - 0.24, e + 0.24, -0.4, 4.1, Z - 0.08, Z + 0.1, rock); w.box(s, L1 - 5, L1 - 0.86, 3.8, 4.25, Z - 0.1, Z + 0.1, rock);
  ledge(L0, L1, 8.05, Z, moss, 0.26, 0.24); teeth(L0 + 0.1, U, 8, Z, m); ledge(U, L1, HL, Z, coping, 0.18, 0.14); teeth(U + 0.1, L1 - 0.1, 14.9, Z, m, 0.45, 0.4); w.box(b, U, L1, 12.9, 13.1, Z - 0.1, Z + 0.05, m, 'flrtd').box(b, U, L1, 10.1, 10.24, Z - 0.06, Z + 0.05, thin).box(b, L0, L1, 6.1, 6.24, Z - 0.06, Z + 0.05, thin); w.box(s, -44, -39.2, 6.42, 7.42, Z - 0.1, Z + 0.05, 0x9c8560); w.name(5, -41.6, 6.5, 4.6, 0.84, Z - 0.12); w.put(s, dye(rod(0.09, 0.09, 14.6, L1 - 11.6, 0.2, Z - 0.14, 6), 0x2d2a2a)); lamp(L1 - 4.9, 5.2, Z, 3); lamp(L1 - 9.6, 5.2, Z, 3.6);
  w.box(s, U - 0.32, U, 8.2, HL + 1.5, Z - 0.1, 2.4, cut).box(s, U - 0.32, U, 8.2, HL, 2.4, 27.8, cut).box(s, L0 - 0.55, L0, -1.6, 8.6, Z - 0.12, 6, cut);
  // What was added later: sheds of grey sheet on the roof, a dark blue block in the gap.
  const shed = 0x67645f; w.box(s, -41.5, -27.6, HL - 0.8, 19.8, 1.4, 27, shed); for (let x = -41; x < -28; x += 1.2) w.box(s, x - 0.03, x + 0.03, HL, 19.8, 1.36, 1.4, 0x55524e, 'f'); w.box(s, -49.4, U - 0.32, -1.6, 12.6, 1, 14, 0x23384a);

  // The new store at the end: pale panels, tall blue frames with one window each.
  const n0 = -110.8, n1 = -48.6, HB = 10.6; w.box(s, n0, n1, -1.6, HB - 0.5, Z + 0.3, 27.8, slate);
  const count = 9, step = (n1 - n0) / count; for (let i = 0; i < count; i++) {
    const p = n1 - step * (i + 1) + 0.9, r = n1 - step * i, top = HB + (i % 2 ? 0.45 : 0), x = r - 2.7; w.box(s, p, r, -1.6, top, Z, Z + 0.32, beige).box(s, p - 0.04, r + 0.04, top, top + 0.24, Z - 0.1, Z + 0.4, edge);
    for (const y of [3.6, 5, 6.4, 7.8, 9.2]) w.box(s, p, r, y, y + 0.03, Z - 0.012, Z, seam, 'f'); for (const [a, d] of [[p + 0.3, x - 1.1], [x + 1.1, r - 0.3]]) for (let u = a; u < d; u += 0.34) w.box(s, u, u + 0.05, 0.4, 3.4, Z - 0.02, Z, seam, 'f');
    for (const e of sides) w.box(s, x + e * 0.85 - 0.09, x + e * 0.85 + 0.09, 0.2, 8.6, Z - 0.09, Z + 0.02, blue); w.box(s, x - 0.94, x + 0.94, 8.6, 8.8, Z - 0.09, Z + 0.02, blue).box(s, x - 0.7, x + 0.7, 3.15, 3.25, Z - 0.05, Z, blue); w.sash(x, 3.25, 1.4, 1.5, Z - 0.03, 1, 1, 0.5); w.put(s, dye(rod(0.07, 0.07, 9.6, p - 0.45, 0.1, Z + 0.2, 6), 0x3b3733)); w.box(s, p - 0.66, p - 0.24, 9.2, 9.8, Z + 0.05, Z + 0.32, 0x3b3733); if (i % 3 === 1) lamp((p + x - 1.1) / 2, 5.4, Z, 3.6);
  }
  w.box(s, n0, n1, HB - 0.5, HB - 0.44, Z + 0.3, 27.6, 0x8b8a84); for (const x of [-60, -78, -96]) w.box(s, x - 1.6, x + 1.6, HB - 0.5, HB + 0.9, 9, 12, 0x9a9b98);
  /** The same panels on the sides towards the lane, the yard and the offices. Every other one has a gate for lorries under a band of windows. */
  const panels = (n: number, first: number, high = 12.4) => { for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 9.7, top = high + (i % 2 ? 0.4 : 0); w.box(s, x - 4.5, x + 4.5, -2.4, top, -0.3, 0, beige).box(s, x - 4.55, x + 4.55, top, top + 0.22, -0.38, 0.1, edge).box(s, x + 4.5, x + 5.2, -2.4, high, -0.12, 0, 0x4f4b45); for (const y of [4.9, 6.6, 8.3, 10]) w.box(s, x - 4.5, x + 4.5, y, y + 0.03, -0.312, -0.3, seam, 'f');
    if ((i + first) % 2) { w.box(s, x - 1.95, x + 1.95, 0, 3.85, -0.36, -0.3, edge).box(s, x - 1.7, x + 1.7, 0, 3.6, -0.39, -0.3, 0x33475a); for (let y = 0.4; y < 3.5; y += 0.5) w.box(s, x - 1.7, x + 1.7, y, y + 0.03, -0.41, -0.38, 0x24323d, 'f'); lamp(x, 4.4, -0.42, 4.2); for (const u of [-2.7, 0, 2.7]) { w.box(s, x + u - 0.94, x + u + 0.94, 8.42, 9.78, -0.36, -0.3, blue); w.sash(x + u, 8.5, 1.7, 1.2, -0.38, 2, 1, 0.5); } }
    else { for (const e of sides) w.box(s, x + e * 0.85 - 0.08, x + e * 0.85 + 0.08, 0.2, 9.4, -0.38, -0.3, blue); w.box(s, x - 0.93, x + 0.93, 9.4, 9.56, -0.38, -0.3, blue).box(s, x - 0.7, x + 0.7, 3.15, 3.25, -0.36, -0.3, blue); w.sash(x, 3.25, 1.4, 1.5, -0.33, 1, 1, 0.5); for (const e of sides) for (let u = 1.2; u < 4.2; u += 0.5) w.box(s, x + e * u - 0.03, x + e * u + 0.03, 0.4, 3.4, -0.32, -0.3, seam, 'f'); }
  } };
  w.side(-40.2, 39.6, pi, 1.05); panels(6, 0); w.side(-11, 29.9, -pi / 2, 0.8); panels(2, 1); w.side(n0, 13.2, pi / 2); panels(3, 0, HB); w.side(); w.box(s, -11, -10.7, -1.6, 12.9, 39.4, 39.9, edge);

  // The boiler house in the lane, with the chimney behind it. The lane climbs towards the yard.
  const bk = BRICK.boiler, board = 0x8f8e86; w.side(0, 0, 0, 0.85); w.put(b, dye(plateOf([[0, -1.6], [E, -1.6], [E, 5.6], [0.3, 8.2], [0, 8.2]], 30.4, 22.4), bk)).put(s, dye(plateOf([[0.3, 8.22], [E + 0.6, 5.54], [E + 0.6, 5.7], [0.3, 8.38]], 30.5, 22.4), 0x55534f)); w.box(b, 0, 0.35, 8, 10, 22.4, 52.8, bk);
  w.side(0, 37.6, pi / 2, 0.85); const four = [-11.4, -3.8, 3.8, 11.4]; // its front looks southeast
  const big = four.map((x): Hole => [x, -1.6, 4.1, 8, true]); front(-15.2, 15.2, -1.6, 10, -0.36, big, bk); big.forEach((h, i) => {
    hood(h[0], 4.35, 2.07, 0.3, -0.36, 0x633329); hood(h[0], 4.35, 2.42, 0.2, -0.42, 0x54291f); w.box(s, h[0] - 0.3, h[0] + 0.3, 6.6, 7.3, -0.66, -0.3, rock).box(s, h[0] - 0.42, h[0] + 0.42, 7.3, 7.46, -0.74, -0.3, moss);
    w.box(s, h[0] - 2.05, h[0] + 2.05, 4.1, 6.4, -0.1, 0, board); for (let u = -1.8; u < 2; u += 0.36) w.box(s, h[0] + u, h[0] + u + 0.04, 4.1, 6.4, -0.12, -0.1, 0x6f6e67, 'f');
    if (i % 2) for (const e of sides) { w.box(s, h[0] + e * 1.02 - 1, h[0] + e * 1.02 + 1, 0, 4.1, -0.14, -0.04, 0x6d6f6c); for (const u of [-0.48, 0.48]) w.sash(h[0] + e * 1.02 + u, 0.9, 0.8, 2.9, -0.16, 1, 3, 0.95); }
    else if (i) { w.box(s, h[0] - 2.05, h[0] + 2.05, 0, 4.1, -0.14, -0.04, 0x54595a); for (let y = 0.25; y < 4; y += 0.27) w.box(s, h[0] - 2, h[0] + 2, y, y + 0.06, -0.2, -0.14, 0x34383a, 'ftd'); w.box(s, h[0] - 2.05, h[0] + 2.05, 4, 4.5, -0.3, -0.1, 0x7a3d2c); } else gate(h[0], 0, 4.1, 4.1, -0.14, timber);
  });
  for (const x of [-14.7, -7.6, 0, 7.6, 14.7]) { const top = x ? 11 : 11.9; w.box(b, x - 0.55, x + 0.55, -1.6, top, -0.62, 0.1, bk).box(s, x - 0.68, x + 0.68, top, top + 0.28, -0.75, 0.2, moss).box(s, x - 1, x + 1, 4.1, 4.42, -0.74, 0, moss); w.put(s, dye(bar([x, top + 0.28, -0.72], [x, top + 0.28, 0.17], 0.5, 0.5, 10), moss)); }
  for (const [p, r] of [[-14.1, -8.2], [-7, -0.6], [0.6, 7], [8.2, 14.1]]) { teeth(p, r, 8.9, -0.36, bk, 0.4, 0.6); ledge(p, r, 8.9, -0.36, moss, 0.2, 0.22); }
  for (const e of sides) { for (const [p, r, y] of [[5.6, 7, 10.5], [4.2, 5.6, 10.9], [0.6, 4.2, 11.4]]) { const [l, h] = e > 0 ? [p, r] : [-r, -p]; w.box(b, l, h, 9.1, y, -0.36, 0.05, bk).box(s, l - 0.05, h + 0.05, y, y + 0.16, -0.46, 0.1, moss); } w.name(1, e * 2.6, 9.75, 3, 0.72, -0.38, e > 0 ? 0 : 0.5, e > 0 ? 0.5 : 1); } for (const x of [-7.6, 0, 7.6]) lamp(x, 5.4, -0.62, 4.6);
  w.side(); const smoke = (r: number, y: number, c1: number, r2: number, y2: number) => w.put(b, prism(ngon(r, 8, pi / 8, 13, 40), y, y2, c1, ngon(r2, 8, pi / 8, 13, 40))); smoke(2, 6, 0x6f3d32, 1.42, 27.5); smoke(1.42, 27.5, 0x9a6b57, 1.36, 30.4); smoke(1.5, 30.4, 0x6f3d32, 1.6, 31.1); smoke(1.6, 31.1, 0x8a5b4a, 1.6, 31.7); smoke(1.6, 31.7, 0x2a211e, 0.4, 31.75);
  // Its low side to the yard: a grey double door under a roof of tin, and arched windows.
  const tin = 0x8c8379, old = 0x7f8a96, low: Hole[] = [5.1, -2, -4.6, -7.1].map((x): Hole => [x, 1.35, 1.3, 2.3, 'low']); w.side(E, 32.5, -pi / 2, 0.85); front(-8.5, 8.6, -1.6, 5.6, -0.36, [[1.4, -1.6, 2.7, 5.3], ...low], bk); low.forEach((h) => { pane(h, -0.36, 3, 5, 0.6); brow(h[0], h[1] + h[3], h[2], -0.36, 0x5a3027); });
  for (const e of sides) { w.box(s, 1.4 + e * 0.67 - 0.65, 1.4 + e * 0.67 + 0.65, 0, 3.7, -0.2, -0.05, old); for (const y of [0.05, 2.1, 3.5]) w.box(s, 1.4 + e * 0.67 - 0.62, 1.4 + e * 0.67 + 0.62, y, y + 0.16, -0.24, -0.2, old, 'ftd'); } w.box(s, -0.3, 3.1, 3.7, 3.92, -0.5, -0.3, 0x5c5750);
  w.put(s, dye(new THREE.BoxGeometry(5.4, 0.07, 3.4).rotateX(-0.13).translate(1.4, 4.42, -2), tin)); for (const x of [-1.1, 1.4, 3.9]) w.put(s, bar_([x, 4.58, -0.4], [x, 4.16, -3.6], 0.07, 0x6b4d33), bar_([x, 5.4, -0.38], [x, 4.3, -3], 0.03, steel)); w.box(s, -1.3, 4.1, 4.08, 4.2, -3.75, -3.63, 0x6b4d33); lamp(1.4, 3.6, -0.36, 3.6);
  for (let x = -8; x < 8.6; x += 1.1) w.box(s, x - 0.05, x + 0.05, 5.3, 5.5, -0.85, -0.3, 0x3f352c, 'flrd'); w.put(s, bar_([6.9, 5.2, -0.5], [6.9, 0.2, -0.5], 0.07, 0xb9bcb8), bar_([6.9, 5.2, -0.5], [8, 5.5, -0.7], 0.07, 0xb9bcb8));
  // The wing that stands out into the yard: a tall grey gate with a window, and old dark timber under a red hood.
  w.side(0, 0, 0, 1.2); body(E, 30.7, 40.8, 52.8, 7.5, bk, 0.6); w.side(30.7, 46.95, -pi / 2, 1.2); front(-5.85, 5.85, -1.6, 7.5, -0.36, [[3.55, -1.6, 2.9, 6.7], [-2.8, -1.6, 3.5, 5.9]], bk);
  w.box(s, 2.1, 5, -0.6, 5.1, -0.14, 0, 0xa39c91).box(s, 2.62, 4.5, 2.65, 4.05, -0.18, -0.14, 0xd8d6cf).box(s, 2.16, 3.16, 0, 2.15, -0.18, -0.14, 0x8d99a8).box(s, 2.28, 2.36, 1, 1.12, -0.24, -0.18, 0x2e3032); w.sash(3.56, 2.75, 1.7, 1.2, -0.19, 3, 1, 0.9);
  const plank = 0x54382a; w.box(s, -4.55, -1.05, 0, 4.3, -0.14, 0, plank).box(s, -2.86, -2.74, 0, 4.3, -0.2, -0.14, 0x3a2a22); for (let y = 0.3; y < 4.2; y += 0.3) w.box(s, -4.5, -1.1, y, y + 0.03, -0.15, -0.13, 0x33221a, 'f'); w.box(s, -4.8, -0.8, 4.3, 4.5, -0.52, 0, 0x4b3a30); w.put(s, dye(plateOf([[-4.7, 4.5], [-0.9, 4.5], [-1.5, 5.05], [-4.1, 5.05]], 0.12, -0.5), 0xa8564a));
  for (const e of sides) { w.box(b, e * 5.4 - 0.46, e * 5.4 + 0.46, -1.6, 7.66, -0.52, 0, bk); teeth(e * 5.4 - 0.46, e * 5.4 + 0.46, 7.1, -0.5, bk, 0.3, 0.5); w.box(s, e * 5.4 - 0.56, e * 5.4 + 0.56, 7.66, 7.86, -0.62, 0.1, moss); } ledge(-4.94, 4.94, 7.5, -0.36, coping, 0.14, 0.08); lamp(0.6, 5.2, -0.36, 4.4); w.put(s, bar_([-5.95, 7, -0.1], [-5.95, 0, -0.1], 0.08, 0xd9dad6));
  w.side(25, 41.1, 0, 1.1); for (const x of [-2.6, 1.8]) { w.box(s, x - 0.8, x + 0.8, 1.22, 1.4, -0.16, 0, coping, 'flrtd'); w.sash(x, 1.4, 1.3, 2.2, -0.04, 3, 5, 0.6); brow(x, 3.7, 1.3, 0, 0x5a3027); } w.side(15, 52.8, pi, 1.2); for (const x of [-12, -7, -2, 3, 8, 12.5]) { w.box(s, x - 0.8, x + 0.8, 1.72, 1.9, -0.16, 0, coping, 'flrtd'); w.sash(x, 1.9, 1.3, 2.2, -0.04, 3, 5, 0.4); brow(x, 4.2, 1.3, 0, 0x5a3027); }

  // The yard behind, with sliding doors of blue-green boards.
  for (const [x, z, y] of [[40, 23.12, 3.6], [60, 26.92, 4.2], [83, 26.92, 4.2], [101, 26.92, 4]]) { w.side(x, z, pi, 0.85); gate(0, 0, 3.9, y, -0.12, green); w.box(s, -2.3, 2.3, y, y + 0.32, -0.2, 0, 0xa8483c); for (const u of [-5.2, 5.2]) for (const v of [2.2, 9]) { w.box(s, u - 0.75, u + 0.75, v - 0.2, v, -0.16, 0, coping); w.sash(u, v, 1.3, 2.2, -0.05, 4, 6, 0.4); } lamp(0, y + 1, 0, 4.4); }

  offices(w, b);
  return group(made(w.all(b), 'brick'), made(w.all(s), 'stone'), w.windows(), w.light(0x9a6f42));
}
/** The General Offices at the south end: the same on both sides, with a porch of three arches on a plinth in the middle. The pavement lies 35 cm higher here. */
function offices(w: Works, b: Parts) {
  const { s, teeth, hood, pane, lamp, front } = mason(w, b), C = -141.2, o0 = C - 7, o1 = C + 7, O = 2.6, oc = BRICK.office, pale = 0xc9bf9f, sand = 0xb5a887, arch = 0xb96c50, dark = 0x23463f; w.side(0, 0, 0, 0.35);
  w.box(b, o0, o1, -2, 8.9, O + 0.3, 27, oc).box(s, o0 + 0.3, o1 - 0.3, 8.9, 8.96, O + 0.3, 26.7, 0x5b5a57); for (const [p, q, r, t] of [[o0, o0 + 0.35, O + 0.3, 27], [o1 - 0.35, o1, O + 0.3, 27], [o0, o1, 26.65, 27]]) w.box(b, p, q, 8.8, 9.8, r, t, oc).box(s, p - 0.05, q + 0.05, 9.8, 9.94, r - 0.05, t + 0.05, COPING);
  const eyes_ = [C - 5.05, C, C + 5.05].map((x): Hole => [x, 5.05, 1.55, 1.2, true]), wide = [C - 5.05, C + 5.05].map((x): Hole => [x, 1.65, 1.55, 2.05]); front(o0, o1, -2, 9.3, O, [eyes_[0], eyes_[2], ...wide, [C, 5.05, 1.6, 1.25, true]], oc);
  // A raised panel around the middle window, under a small roof of its own.
  w.wall(b, C - 1.95, C + 1.95, 4.4, 7.85, O - 0.14, 0.16, [eyes_[1]], oc); teeth(C - 1.9, C + 1.9, 7.83, O - 0.14, oc, 0.3, 0.24); w.box(s, C - 2.25, C + 2.25, 7.85, 8.05, O - 0.46, O, 0x4a3f36).box(s, C - 2.05, C + 2.05, 8.05, 8.15, O - 0.3, O, 0x5b5347); for (let y = 6.95; y < 7.4; y += 0.14) w.box(b, C - 1.1, C + 1.1, y, y + 0.05, O - 0.17, O - 0.1, 0x7a3f31, 'ftd');
  eyes_.forEach((h, i) => { const z = O - (i === 1 ? 0.14 : 0); pane(h, z, 4, 3, 0.7); hood(h[0], 5.475, 0.79, 0.34, z, arch); for (const e of sides) w.box(s, h[0] + e * 1.3 - 0.27, h[0] + e * 1.3 + 0.27, 5.36, 5.56, z - 0.06, z + 0.05, pale); });
  for (const h of wide) { pane(h, O, 2, 3, 0.8); w.box(s, h[0] - 0.95, h[0] + 0.95, 3.7, 4.02, O - 0.08, O + 0.1, pale).box(s, h[0] - 0.95, h[0] + 0.95, 1.4, 1.66, O - 0.12, O + 0.1, pale).box(s, h[0] - 0.77, h[0] + 0.77, 2.95, 3.07, O + 0.08, O + 0.24, dark); }
  // Bricks laid out like fringes below the cornice, and a parapet that rises in curves at both corners.
  teeth(o0 + 0.1, o1 - 0.1, 9, O - 0.02, 0x9a4e3b, 0.42, 0.85); w.box(s, o0 - 0.35, o1 + 0.35, 9, 9.16, O - 0.36, O + 0.1, 0x5b5347).box(s, o0 - 0.45, o1 + 0.45, 9.16, 9.32, O - 0.48, O + 0.1, COPING);
  const top = new THREE.Shape(); top.moveTo(-7, 9.3); top.lineTo(7, 9.3); for (const e of [1, -1]) { const q: P2[] = e > 0 ? [[7, 10.45], [5.95, 10.45], [5.85, 9.92], [5.1, 9.88], [1.6, 9.88], [0.7, 10.08]] : [[-0.7, 10.08], [-1.6, 9.88], [-5.1, 9.88], [-5.85, 9.92], [-5.95, 10.45], [-7, 10.45]]; q.forEach(([x, y]) => top.lineTo(x, y)); }
  w.put(b, plate(top, 0.36, O, oc).translate(C, 0, 0)); for (const [p, q, y] of [[-7.05, -5.9, 10.45], [5.9, 7.05, 10.45], [-5.2, -1.5, 9.88], [1.5, 5.2, 9.88], [-0.75, 0.75, 10.08]]) w.box(s, C + p, C + q, y, y + 0.13, O - 0.06, O + 0.42, COPING);
  for (const e of sides) for (let y = 1; y < 8; y += 0.5) { const a = C + e * 7, c = C + e * (y % 1 ? 5.95 : 6.2); w.box(b, Math.min(a, c), Math.max(a, c), y, y + 0.42, O - 0.05, O + 0.02, oc, 'flrtd'); } w.box(s, o0 - 0.12, o1 + 0.12, -2, 0.62, O - 0.16, O + 0.1, sand);
  // The porch. One walks in at its south end.
  const p0 = C - 3.95, p1 = C + 3.95, holes = [[C - 2.72, 1.45, 1.2, 1.25, true], [C, 1.45, 2.4, 1.85, true], [C + 2.72, 1.45, 1.2, 1.25, true]] as Hole[], stone = (x: number, wide: number, z0: number, z1: number) => w.box(s, x - wide / 2, x + wide / 2, 0.5, 1.86, z0, z1, pale).box(s, x - wide / 2 - 0.07, x + wide / 2 + 0.07, 1.86, 2.1, z0 - 0.07, z1 + 0.05, 0xd2c6a2);
  front(p0, p1, 0.5, 4.05, -0.1, holes, oc); holes.forEach(([x, , wide]) => { const r = wide / 2; hood(x, 2.1, r + 0.01, 0.36, -0.1, arch); w.put(s, prism([[x - 0.12, -0.3], [x + 0.12, -0.3], [x + 0.12, 0], [x - 0.12, 0]], 2.12 + r, 2.68 + r, pale, [[x - 0.2, -0.3], [x + 0.2, -0.3], [x + 0.2, 0], [x - 0.2, 0]])).box(s, x - r, x + r, 1.38, 1.5, -0.2, 0.3, pale); });
  for (const [x, wide] of [[p0 + 0.31, 0.62], [p1 - 0.31, 0.62], [C - 1.66, 0.92], [C + 1.66, 0.92]]) stone(x, wide, -0.16, 0.42);
  w.box(s, p0 - 0.2, p1 + 0.2, -2, 0.52, -0.4, O, sand).box(s, p0 - 0.28, p1 + 0.28, 0.34, 0.54, -0.48, O, pale); w.box(s, p0 - 0.95, p0 - 0.2, -2, 0.36, 0.2, 2, sand).box(s, p0 - 1.3, p0 - 0.95, -2, 0.18, 0.2, 2, sand);
  for (const [x, turn, h] of [[p0, pi / 2, [0, 0.5, 1.3, 2.5, true]], [p1, -pi / 2, [0, 1.45, 1.1, 1.25, true]]] as [number, number, Hole][]) { w.side(x, 1.25, turn, 0.35); front(-1.35, 1.35, 0.5, 4.05, 0, [h], oc); hood(0, h[1] + h[3] - h[2] / 2, h[2] / 2 + 0.01, 0.3, 0, arch); } w.side(0, 0, 0, 0.35);
  w.box(s, p0 - 0.08, p1 + 0.08, 4.05, 4.42, -0.2, O, 0x1d3a36); w.put(s, prism([[p0 - 0.7, -0.95], [p1 + 0.7, -0.95], [p1 + 0.7, O], [p0 - 0.7, O]], 4.42, 4.56, dark), prism([[p0 - 0.7, -0.95], [p1 + 0.7, -0.95], [p1 + 0.7, O], [p0 - 0.7, O]], 4.56, 4.8, 0x2f5a52, [[p0 + 0.3, 0.2], [p1 - 0.3, 0.2], [p1 - 0.3, O], [p0 + 0.3, O]]));
  w.box(b, p0 + 0.1, p1 - 0.1, 0.5, 4.05, O - 0.08, O, 0x5a3024).box(s, C - 1.1, C + 1.1, 0.52, 3.5, O - 0.18, O - 0.08, 0x2b4a45).box(s, C - 0.05, C + 0.05, 0.52, 2.7, O - 0.24, O - 0.18, 0x1c302d); for (const u of [-0.55, 0.55]) w.sash(C + u, 1.15, 0.8, 1.45, O - 0.22, 1, 2, 1); w.sash(C, 2.82, 2, 0.6, O - 0.22, 3, 1, 1); for (const e of sides) w.sash(C + e * 2.72, 1.2, 1.3, 1.9, O - 0.12, 2, 3, 1);
  for (const [e, u] of [[1, 0], [-1, 0.5]]) { w.box(s, C + e * 2.7 - 1.02, C + e * 2.7 + 1.02, 3.28, 3.84, -0.16, -0.05, 0x927a50); w.name(4, C + e * 2.7, 3.36, 1.88, 0.4, -0.18, u, u + 0.5); }
  w.bulb(C, 3.6, 1.2, 0.13); for (const e of sides) w.bulb(C + e * 2.72, 3.6, 1.2, 0.11); lamp(C - 5.05, 4.5, O, 3); lamp(C + 5.05, 4.5, O, 3);
  // The long side to the car park, and the other one.
  for (const [x, turn] of [[o0, pi / 2], [o1, -pi / 2]]) { w.side(x, 14.8, turn, 0.35); w.box(s, -12, 12.2, -2, 0.62, -0.12, 0.02, sand); for (const x of row(5, 19)) { w.box(b, x - 2.1, x - 1.7, 0.6, 8.2, -0.14, 0.02, oc); for (const [y, h] of [[1.65, 2.2], [5.05, 1.7]]) { w.box(s, x - 0.95, x + 0.95, y - 0.18, y, -0.12, 0.02, pale); w.sash(x, y, 1.6, h, -0.06, 4, 4, 0.5); } } teeth(-12, 12, 8.95, 0, 0x9a4e3b, 0.6, 0.6); w.box(s, -12.2, 12.2, 8.95, 9.1, -0.3, 0, COPING); }
}

// ---- The bottling plant ----

/** The next house to the north. Its middle lies on the front line of the brewery. The south half stands at the pavement, the north half behind a yard. */
const BOTTLES = { lat: 47.551294, lon: -122.318798, look: 235.7 };
function bottling() {
  const w = new Works(), b: Parts = [], { s, bar_, teeth, ledge, brow, gate, front, lamp } = mason(w, b), c = BRICK.bottles, teal = 0x2f6a66, groove = 0x5c3128, sand = 0xb0a58a, X0 = -46.3, XC = 2.3, XT = 6.3, X1 = 46.3, B = 12.15, LOW = 8.3, HIGH = 10.8, back = 45.7, yard = 12.5;
  const row_ = (x: number, u: number[], y: number, wide: number, h: number): Hole[] => u.map((v) => [x + v, y, wide, h, 'low']);
  /** Sashes in frames of green wood. */
  const green = (h: Hole, z: number, nx: number, ny: number, lit = 0.45, bar = 0.66) => { const [x, y, wide, high] = h; w.sash(x, y, wide, high, z + 0.26, nx, ny, lit); for (const e of [-1, 0, 1]) w.box(s, x + e * (wide / 2 - 0.05) - 0.05, x + e * (wide / 2 - 0.05) + 0.05, y, y + high, z + 0.16, z + 0.26, teal, e < 0 ? 'fr' : e ? 'fl' : 'flr'); w.box(s, x - wide / 2, x + wide / 2, y + high * bar, y + high * bar + 0.12, z + 0.14, z + 0.26, teal, 'fd'); };
  /** Boards that close an opening in the wall. */
  const shut = ([x, y, wide, h]: Hole, z: number, colour = teal) => { w.box(s, x - wide / 2, x + wide / 2, y, y + h, z + 0.2, z + 0.3, colour, 'f'); for (let v = y + 0.25; v < y + h - 0.1; v += 0.3) w.box(s, x - wide / 2, x + wide / 2, v, v + 0.035, z + 0.18, z + 0.2, 0x1f4a48, 'f'); };
  const sill = (h: Hole, z: number) => w.box(s, h[0] - h[2] / 2 - 0.14, h[0] + h[2] / 2 + 0.14, h[1] - 0.17, h[1], z - 0.1, z + 0.2, sand, 'flrtd');
  /** The top of a wall: thin grooves, a row of blocks, a parapet with a coping. */
  const crest = (x0: number, x1: number, top: number, z: number) => { for (const y of [1.62, 1.44, 1.26]) w.box(s, x0 + 0.5, x1 - 0.5, top - y, top - y + 0.06, z - 0.05, z + 0.02, groove, 'fd'); teeth(x0 + 0.1, x1 - 0.1, top - 0.5, z, c, 0.52, 0.45); w.box(b, x0, x1, top - 0.5, top - 0.32, z - 0.18, z + 0.02, c, 'flrtd'); ledge(x0 - 0.04, x1 + 0.04, top, z, 0x6d675a, 0.14, 0.1); };
  /** One of the four parts of the street front, from x on. The middle two are higher and have a band of terracotta under small windows. */
  const part = (x: number, u: number[], high: boolean, cellar = true) => {
    const top = high ? HIGH : LOW, tall = row_(x, u, 3.35, 1.7, 3.1), below = row_(x, u, 0.35, 1.7, 1.5), door = high && u.length === 3 && cellar, small = high && cellar ? [0.29, 0.71].flatMap((k) => row(5, 3.2).map((v): Hole => [x + B * k + v, 8.2, 0.42, 1.05, true])) : [];
    front(x, x + B, -2, 2.05, 0, cellar ? below.map((h, i): Hole => (door && i === 1 ? [h[0], -2, 1.7, 4.05] : [h[0], h[1], h[2], h[3]])) : [], c); front(x, x + B, 2.05, top, 0, [...tall, ...small], c);
    tall.forEach((h) => { green(h, 0, 4, 7); sill(h, 0); brow(h[0], h[1] + h[3], h[2], 0, 0x7a4336); }); if (cellar) below.forEach((h, i) => { if (door && i === 1) return; green(h, 0, 4, 3, 0.35, 2); sill(h, 0); w.box(s, h[0] - 1.05, h[0] + 1.05, 1.88, 1.98, -0.12, 0.02, teal, 'flrtd'); });
    if (door) { const d = below[1][0]; w.box(s, d - 0.85, d + 0.85, 0.1, 2.5, 0.16, 0.3, teal).box(s, d - 0.02, d + 0.02, 0.1, 2.5, 0.14, 0.16, 0x1c403e).box(s, d - 1.1, d + 1.1, 2.5, 3.16, -0.12, 0.3, 0x6f7672); w.name(6, d, 2.56, 1.9, 0.5, -0.14, 0, 0.5); w.box(s, d - 1, d + 1, -1, 0.1, -0.5, 0.3, sand); lamp(d - 1.8, 3, 0, 3); lamp(d + 1.8, 3, 0, 3); }
    small.forEach((h) => { w.sash(h[0], h[1], h[2], h[3], 0.2, 1, 3, 0.6); }); if (small.length) for (const k of [0.29, 0.71]) { w.box(b, x + B * k - 2, x + B * k + 2, 7.05, 7.95, -0.03, 0.02, 0xd29c76, 'flrtd').box(s, x + B * k - 2.1, x + B * k + 2.1, 8, 8.16, -0.12, 0.02, groove, 'flrtd'); teeth(x + B * k - 2, x + B * k + 2, 7, 0, c, 0.3, 0.14); }
    crest(x, x + B, top, 0); w.box(b, x, x + 0.45, 2.05, top - 0.5, -0.12, 0.02, c, 'flrtd').box(b, x + B - 0.45, x + B, 2.05, top - 0.5, -0.12, 0.02, c, 'flrtd').box(s, x, x + B, 2, 2.12, -0.1, 0.02, groove, 'flrtd');
  };
  const four = [2.2, 4.75, 7.9, 10.45], parts: [number[], boolean][] = [[four, false], [[2.2, 6.07, 9.9], true], [[1.95, 4.6, 7.55, 10.2], true], [four, false]];
  w.side(); parts.forEach(([u, high], i) => part(X0 + B * i, u, high)); for (const x of [X0 + 0.86, XC - 0.86]) lamp(x, 5.2, -0.12, 1.7, 5);
  // The parapet climbs in small steps to the middle. Piers mark the corners.
  const M = X0 + 2 * B; for (const [a, y] of [[8.6, 0.3], [6.2, 0.6], [3.6, 0.9]]) w.box(b, M - a, M + a, HIGH, HIGH + y, 0, 0.36, c).box(s, M - a - 0.05, M + a + 0.05, HIGH + y, HIGH + y + 0.1, -0.05, 0.42, 0x6d675a);
  for (const z of [0, back]) for (const [x, y] of [[X0 + 0.45, LOW], [X0 + B, HIGH], [X0 + 3 * B, HIGH], [XC - 0.45, LOW]]) w.box(b, x - 0.45, x + 0.45, y - 1.3, y + 0.6, z ? z - 0.6 : -0.22, z ? z + 0.22 : 0.6, c).box(s, x - 0.52, x + 0.52, y + 0.6, y + 0.74, z ? z - 0.68 : -0.3, z ? z + 0.3 : 0.68, 0x6d675a);
  // The houses behind: brick all around, flat roofs, lights of glass on them.
  const house = (x0: number, x1: number, z0: number, z1: number, h: number) => w.box(b, x0, x1, -2, h, z0, z1, c, 'blrt').box(s, x0 + 0.3, x1 - 0.3, h, h + 0.05, z0, z1 - 0.3, 0x5b5a57, 't'); house(X0 + 0.36, X0 + B, 0.36, back - 0.36, LOW - 0.6); house(X0 + B, X0 + 3 * B, 0.36, back - 0.36, HIGH - 0.8); house(X0 + 3 * B, XC - 0.36, 0.36, back - 0.36, LOW - 0.6); house(XC, XT, 11.56, back, 9.9); house(XT, X1, yard + 0.36, back, 9);
  for (const [x, z, y] of [[X0 + 6, 14, LOW - 0.6], [X0 + 6, 30, LOW - 0.6], [M, 12, HIGH - 0.8], [M, 26, HIGH - 0.8], [M, 38, HIGH - 0.8], [20, 28, 9], [34, 28, 9]]) w.put(s, prism(rect(7, 3.2, x, z), y, y + 0.8, 0x8b8a84), prism(rect(7, 3.2, x, z), y + 0.8, y + 1.7, 0x5e7278, rect(7, 0.2, x, z)));

  // The yard side of the south half: a wide door, windows, and a wooden stair up to another door.
  w.side(XC, 5.6, -pi / 2); const doors: Hole[] = [[4.1, 2.3, 1.9, 4.1, 'low'], [-1.9, 2.3, 1.7, 4.1, 'low']], lights_ = [2, 0.35, -4].map((x): Hole => [x, 3.35, 1.35, 3.05, 'low']); front(-5.6, 5.6, -2, LOW - 0.6, 0, [...doors, ...lights_, [-4, 0.35, 1.4, 1.4], [3.4, 0.35, 1.4, 1.4]], c);
  for (const h of lights_) { green(h, 0, 3, 7, 0.8); sill(h, 0); brow(h[0], h[1] + h[3], h[2], 0, 0x7a4336); } for (const h of doors) { w.box(s, h[0] - h[2] / 2, h[0] + h[2] / 2, 2.3, 5.1, 0.16, 0.3, teal).box(s, h[0] - 0.03, h[0] + 0.03, 2.3, 5.1, 0.13, 0.16, 0x1c403e); w.sash(h[0], 5.15, h[2], 1.25, 0.24, 4, 2, 0.8); brow(h[0], h[1] + h[3], h[2], 0, 0x7a4336); } for (const x of [-4, 3.4]) green([x, 0.35, 1.4, 1.4], 0, 3, 3, 0.3, 2);
  w.box(s, -5.6, 5.8, LOW - 0.6, LOW - 0.45, -0.6, 0.3, 0x3c3a36); w.put(s, dye(rod(0.06, 0.06, 7.4, 5.3, 0.1, -0.12, 6), 0xc9cac4)); lamp(-0.55, 6.6, 0, 3.4, 6); const wood = 0x7d5638;
  w.box(s, -2.9, -0.9, 2.14, 2.26, -1.3, 0, wood); for (let i = 0; i < 9; i++) w.box(s, -2.8, -1, 1.9 - i * 0.235, 1.96 - i * 0.235, -1.62 - i * 0.29, -1.28 - i * 0.29, wood); for (const x of [-2.85, -0.95]) { w.put(s, bar_([x, 2.1, -1.2], [x, -0.05, -3.95], 0.09, wood), bar_([x, 3.2, -1.25], [x, 1.05, -3.95], 0.05, wood), bar_([x, 3.2, 0], [x, 3.2, -1.25], 0.05, wood)); for (const [z, y] of [[-1.25, 2.2], [-2.6, 1.1], [-3.95, 0]]) w.box(s, x - 0.05, x + 0.05, y - 0.6, y + 1.06, z - 0.05, z + 0.05, wood); }

  // The north half behind the yard: a tower at the joint and seven bays, each with a tall door between two slits, and three small windows above.
  w.side(0, 11.2); const joint = (XC + XT) / 2, stack: Hole[] = [[joint, 0.35, 1.1, 1.6, 'low'], [joint, 3.1, 1.1, 2.4, 'low'], [joint, 7, 1, 1.5, 'low']]; front(XC, XT, -2, 9.9, 0, stack, c); stack.forEach((h) => { green(h, 0, 2, 5, 0.6); sill(h, 0); }); ledge(XC, XT, 9.9, 0, 0x6d675a, 0.16, 0.1); ledge(XC, XT, 6.5, 0, groove, 0.1, 0.06);
  w.side(0, yard); const bays = 7, step = (X1 - XT) / bays; for (let i = 0; i < bays; i++) {
    const x = XT + step * (i + 0.5), low: Hole[] = [[x, -0.02, 1.95, 2, 'low'], [x - 1.85, 0.5, 0.75, 1.45], [x + 1.85, 0.5, 0.75, 1.45]], main: Hole[] = [[x, 2.45, 1.95, 3.75, 'low'], [x - 1.85, 3, 0.75, 2.9, 'low'], [x + 1.85, 3, 0.75, 2.9, 'low']], small = row_(x, [-1.6, 0, 1.6], 7, 0.95, 1.25), a = x - step / 2;
    front(a, a + step, -2, 2.2, 0, low, c); front(a, a + step, 2.2, 6.5, 0, main, c); front(a, a + step, 6.5, 9, 0, small, c);
    green(low[0], 0, 4, 4, 0.6, 2); w.box(s, x - 0.97, x + 0.97, -0.02, 0.8, 0.14, 0.26, teal); green(main[0], 0, 4, 6, 0.75, 0.72); w.box(s, x - 0.97, x + 0.97, 2.45, 3.5, 0.14, 0.26, teal).box(s, x - 1.1, x + 1.1, 3.5, 3.62, -0.04, 0.26, teal); for (const h of [...low.slice(1), ...main.slice(1)]) shut(h, 0, 0x2c5552); for (const h of small) { green(h, 0, 2, 3, 0.55, 0.5); brow(h[0], h[1] + h[3], h[2], 0, 0x7a4336); } brow(x, 6.2, 1.95, 0, 0x7a4336); brow(x, 1.98, 1.95, 0, 0x7a4336); if (i % 2 === 0 && i < 6) lamp(x + step / 2 - 0.1, 5.4, 0, 4.4, 6);
  }
  w.box(b, XT, X1, 6.4, 6.62, -0.08, 0.02, 0x7a4336, 'ftd').box(b, XT, X1, 2.1, 2.24, -0.06, 0.02, 0x7a4336, 'ftd').box(s, XT, X1 + 0.3, 9, 9.16, -0.55, 0.4, 0x3c3a36);

  // The alley side to the malt house. The ground climbs, so the cellar windows end halfway.
  w.side(X0, back / 2, pi / 2); const A = back / 8, deep = Array.from({ length: 8 }, (_, i) => back / 2 - A * (i + 0.5)), alley = deep.map((x, i): Hole => (i % 2 ? [x, 3.35, 1.35, 3, 'low'] : [x, 2.45, 1.9, 4, 'low'])), under = deep.slice(0, 4).map((x): Hole => [x, 0.45, 1.8, 1.3]); front(-back / 2, back / 2, -2, LOW - 0.6, 0, [...alley, ...under], c);
  alley.forEach((h, i) => { brow(h[0], h[1] + h[3], h[2], 0, 0x7a4336); if (i % 2) { green(h, 0, 3, 7, 0.5); sill(h, 0); } else { gate(h[0], 2.45, 1.9, 2.7, 0.16, teal); w.sash(h[0], 5.2, 1.9, 1.2, 0.24, 5, 2, 0.6); } w.box(b, h[0] + A / 2 - 0.35, h[0] + A / 2 + 0.35, -1.6, LOW - 0.6, -0.12, 0.02, c, 'flrtd'); }); under.forEach((h) => shut(h, 0)); w.box(s, back / 2 - 4 * A, back / 2, 1.95, 2.08, -0.16, 0.02, teal); for (const i of [0, 2, 4, 6]) lamp(deep[i] - A / 2, 5.6, -0.12, 4);
  w.box(s, -back / 2 + 0.6, back / 2 - 0.6, LOW - 0.6, LOW - 0.45, -0.7, 0.3, 0x3c3a36); for (let x = -back / 2 + 1; x < back / 2 - 0.6; x += 1.4) w.box(s, x - 0.05, x + 0.05, LOW - 0.8, LOW - 0.62, -0.62, 0, 0x5a4a3a, 'flrd');
  // The back to the railway, and the north end.
  w.side(0, back, pi); parts.forEach(([u, high], i) => part(-(X0 + B * (i + 1)), u, high, false)); front(-X1, -XC, -2, 0, 0, [], c); for (let i = 0; i < 8; i++) { const x = -XC - 2.9 - i * 5.4; if (i % 3 === 1) { gate(x, 1.1, 3, 3.4, -0.1, 0x55483c); w.box(s, x - 1.8, x + 1.8, 4.5, 4.75, -0.2, 0, 0xa8483c); lamp(x, 5.6, 0, 4.2); } else { sill([x, 3.3, 1.7, 2.6], -0.02); w.sash(x, 3.3, 1.7, 2.6, -0.04, 4, 5, 0.4); brow(x, 6, 1.7, 0, 0x7a4336); } } w.box(s, -X1 - 0.3, -XC, 9, 9.16, -0.5, 0.3, 0x3c3a36);
  w.side(X1, (yard + back) / 2, -pi / 2); for (const x of row(5, 26)) for (const y of [3.2, 7]) { const h: Hole = [x, y, 1.4, y > 5 ? 1.25 : 2.6]; sill(h, -0.02); w.sash(x, y, 1.4, h[3], -0.04, 3, 4, 0.4); brow(x, y + h[3] + 0.08, 1.4, 0, 0x7a4336); } w.box(s, -17, 17, 9, 9.16, -0.4, 0.3, 0x3c3a36);
  return group(made(w.all(b), 'brick'), made(w.all(s), 'stone'), w.windows(), w.light(0x9a6f42));
}

// ---- Visitors ----

/** Who stays in one place: metres east and south of the model's middle, the bearing they look to, what they do in turn, and how much higher they sit. */
type Stay = [x: number, z: number, look: number, ways: Doing[], up?: number];
interface One { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number }
const met = new WeakMap<THREE.Object3D, World>();
/** They are drawn with everybody else in the city, and nobody rides through them. */
const visitors = (stays: Stay[]): NonNullable<Landmark['visit']> => (o, _time, _night, _x, _z, world) => {
  if (met.get(o) === world) return false;
  met.set(o, world); const mine: World['bystanders'][number] = { x: o.position.x, z: o.position.z, bodies: [] }; let all: One[] = []; world.bystanders.push(mine);
  mine.show = (dt, { crowd, chill }, me) => {
    mine.bodies.length = 0; mine.x = me.x; mine.z = me.z; if (!crowd.cast.length || !o.visible) return;
    if (!all.length) stays.forEach((stay, i) => { const dress = unlike(all.slice(-4).map((q) => q.dress).reverse(), crowd.cast, chill), act = new Act(hash(i, 11)); if (stay[3][0].startsWith('sit')) dress.kit &= ~(bit('pack') | bit('purse')); act.to(stay[3][0], hash(i, 12)); all.push({ stay, dress, act, next: 3 + 9 * hash(i, 13), look: 0, aim: 0 }); });
    for (const q of all) {
      const [x, z, look, ways, up = 0] = q.stay, u = o.position.x + x, v = o.position.z + z, away = Math.hypot(u - me.x, v - me.z); if (away > 110) continue;
      q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(ways[Math.floor(Math.random() * ways.length)]); q.aim = (Math.random() - 0.5) * 1.3; } q.look += clamp((q.aim - q.look) * 3, -2, 2) * Math.min(dt, 0.1);
      if (away < 6) mine.bodies.push(u, v, 0.26); crowd.put(q.dress, q.act, u, world.land(u, v) + 0.06 + up, v, (look * pi) / 180, away, q.look, HOLDS[q.act.doing] ?? 0);
    }
  };
  return false;
};
/** A few who talk in a ring. */
const ring = (x: number, z: number, n: number, r = 0.62): Stay[] => Array.from({ length: n }, (_, i): Stay => { const a = (i / n) * 360 + x * 40; return [x + Math.sin((a * pi) / 180) * r, z - Math.cos((a * pi) / 180) * r, a + 180, i % 2 ? ['standL', 'talk', 'drink'] : ['talk', 'standR', 'clasp']]; });
/** The same, given in the frame of a turned model. */
const outside = (look: number, stays: Stay[]): Stay[] => stays.map(([x, z, b, ...rest]): Stay => { const a = (look * pi) / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - z * s, x * s + z * c, b + look, ...rest]; });
const PICNIC: Stay[] = [[6.4, 11.2, 18, ['snap', 'standL']], [8.1, 8.6, 200, ['hip', 'clap', 'standR']], [9.3, 9, 196, ['clap', 'standL', 'hip']], [-10.6, 6.6, 8, ['snap', 'standR']], [-22.4, -3.9, 190, ['sitCup', 'sit'], 0.06], [-21.4, -3.9, 200, ['sitTalk', 'sit'], 0.06], ...ring(12.6, 10.4, 2, 0.5)];
const TOUR: Stay[] = outside(STEAM.look, [...ring(20.4, -19, 3), [25.6, -21.5, 170, ['snap', 'standL']], [15.2, -22, 160, ['read', 'pockets']]]);
const AIRPORT_WAY: Stay[] = outside(BREW.look, [...ring(-3.2, 4.2, 3), [-1.2, 15, 60, ['drink', 'standL']], ...ring(14, -2.2, 2, 0.5), [-24.4, -3.2, 150, ['snap', 'standR']], ...ring(-139.6, -2.6, 2, 0.5), [58, -2.1, 10, ['read', 'standL']]]);

const hatAndBoots = (o: THREE.Object3D, name: string) => (o.getObjectByName(name) as THREE.Mesh).material as THREE.MeshStandardMaterial;
export const GEORGETOWN: Landmark[] = [
  { name: "Hat 'n' Boots", ...PARK, look: FACE, build: oxbow, visit: visitors(PICNIC), spots: [[...HAT, 4], [...BOOTS, 4]],
    body: [ngon(2.35, 8, pi / 8).map(([x, z]): P2 => [x + HAT[0], z + HAT[1]]), plinth(0, 16).map(([x, z]): P2 => [x + BOOTS[0], z + BOOTS[1]]), ngon(2.2, 8).map(([x, z]): P2 => [x + PLAY[0], z + PLAY[1]])],
    move(o, _time, night) { flood(o, night, 0xffd9ae, 0.42, 3); hatAndBoots(o, 'boots').emissiveIntensity = night * 0.55; hatAndBoots(o, 'hat').emissiveIntensity = night * 2.2; } },
  { name: 'Georgetown Steam Plant', ...STEAM, build: steamPlant, visit: visitors(TOUR), spots: [[0, 6, 6]],
    body: [[[-33.4, -12], [13.2, -12], [13.2, -12.6], [19.6, -12.6], [19.6, -13.4], [27.3, -13.4], [27.3, -12.6], [33.4, -12.6], [33.4, 12], [29.6, 12], [29.6, 23.6], [8.7, 23.6], [8.7, 12], [-33.4, 12]]],
    move(o, _time, night) { evening(o, night); flood(o, night, 0xffd6a4, 0.07, 9); } },
  { name: 'Old Georgetown Brewery', ...BREW, build: brewery, visit: visitors(AIRPORT_WAY), spots: [[55, 26, 6], [-16.5, 6, 4], [-60, 19, 6], [-140.6, 13.5, 5]],
    body: [[[0, 0], [109.6, 0], [109.6, 27], [49.3, 27], [49.3, 24], [19.4, 24], [19.4, 41.1], [30.7, 41.1], [30.7, 52.8], [0, 52.8]], [[-5.9, -1.4], [-5.9, 13.4], [-8.7, 13.4], [-8.7, 20.2], [-11, 20.2], [-11, 39.9], [-69.4, 39.9], [-69.4, 27.8], [-111.1, 27.8], [-111.1, -1.6]], [[-134.2, 2.5], [-134.2, 27], [-148.2, 27], [-148.2, 2.5], [-145.2, 2.5], [-145.2, -0.3], [-137.2, -0.3], [-137.2, 2.5]]],
    move(o, _time, night) { evening(o, night); flood(o, night, 0xffc890, 0.07, 9); } },
  { name: 'Georgetown Brewery Bottling Plant', ...BOTTLES, build: bottling, spots: [[3, 21.5, 10]],
    body: [[[-46.3, -0.2], [2.3, -0.2], [2.3, 11.2], [6.3, 11.2], [6.3, 12.5], [46.3, 12.5], [46.3, 45.7], [-46.3, 45.7]], [[2.3, 2.6], [6.4, 2.6], [6.4, 4.6], [2.3, 4.6]]],
    move(o, _time, night) { evening(o, night); flood(o, night, 0xffc890, 0.07, 9); } },
];
