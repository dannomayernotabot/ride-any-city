import * as THREE from 'three';
import { hash } from '../../shared/geo';
import { Act, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { bar, box, dye, Facade, flood, group, lights, made, type P2, type P3, type Parts, prism, rect, rod, shine } from '../kit';

// The working waterfront: a cruise ship along Pier 66, the fast ferry at Pier 69, a tug in the slip between them and a container ship at anchor.
// Names and liveries are invented. The water is at y = 0. Every bow points to -z, starboard is +x.

const sides = [-1, 1], pi = Math.PI, tau = pi * 2;
const WHITE = 0xf3f2ed, NAVY = 0x12304a, TEAL = 0x0f6f7c, AQUA = 0x58b8be, CORAL = 0xee6a45, BOOT = 0x7a2b22, TEAK = 0xb08d63, GREY = 0xa9afb0, DARK = 0x23292e, PANE = 0x4a6472, BLACK = 0x15181b;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
const beam = (a: P3, b: P3, r: number, c: number, n = 5, end = r) => dye(bar(a, b, r, end, n), c);
const post = (x: number, y: number, z: number, h: number, r: number, c: number, n = 8, top = r) => dye(rod(r, top, h, x, y, z, n), c);
const ball = (x: number, y: number, z: number, r: number, c: number, n = 12, squash = 1) => dye(new THREE.SphereGeometry(r, n, Math.ceil(n * .7)).scale(1, squash, 1).translate(x, y, z), c);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const chance = (i: number) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5; return s - Math.floor(s); };

/** Many flat faces in one go: far quicker than one box after the other. */
class Faces {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private c = new THREE.Color();
  /** A flat outline of three or more points. */
  add(colour: number, ...p: P3[]): this {
    const [a, b, c] = p, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]) || 1;
    this.c.setHex(colour);
    for (let i = 1; i + 1 < p.length; i++) for (const q of [a, p[i], p[i + 1]]) { this.pos.push(q[0], q[1], q[2]); this.nor.push(n[0] / l, n[1] / l, n[2] / l); this.col.push(this.c.r, this.c.g, this.c.b); }
    return this;
  }
  /** A box without its underside. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: number): this {
    const a = x - w / 2, b = x + w / 2, e = z - d / 2, f = z + d / 2, t = y + h;
    return this.add(c, [a, y, e], [a, t, e], [b, t, e], [b, y, e]).add(c, [b, y, f], [b, t, f], [a, t, f], [a, y, f]).add(c, [a, y, f], [a, t, f], [a, t, e], [a, y, e]).add(c, [b, y, e], [b, t, e], [b, t, f], [b, y, f]).add(c, [a, t, e], [a, t, f], [b, t, f], [b, t, e]);
  }
  /** Walls along a line of points, from y0 to y1. */
  wall(c: number, p: P2[], y0: number, y1: number, closed = false): this {
    for (let i = 0; i + (closed ? 0 : 1) < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; this.add(c, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]); }
    return this;
  }
  /** What make() adds around the origin, turned (0 looks to -z) and put somewhere. */
  put(x: number, y: number, z: number, turn: number, make: () => void): this {
    const from = this.pos.length, c = Math.cos(turn), s = Math.sin(turn); make();
    for (const a of [this.pos, this.nor]) { const k = a === this.pos ? 1 : 0; for (let i = from; i < a.length; i += 3) { const u = a[i], v = a[i + 2]; a[i] = u * c - v * s + x * k; a[i + 1] += y * k; a[i + 2] = u * s + v * c + z * k; } }
    return this;
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of [['position', this.pos], ['normal', this.nor], ['color', this.col]] as [string, number[]][]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
    return g;
  }
}
const SHIRTS = [0xc8452f, 0x2f6f9a, 0xf1eee4, 0xe2a83a, 0x3c7d5a, 0x27323f, 0xd98aa0, 0x8fb7c9, 0xf4f1ea], LEGS = [0x2b3442, 0x5a5248, 0xcabfa6, 0x1d2126, 0x3f5570], SKINS = [0xe0ac86, 0xc58c63, 0x8d5a3b, 0xf0c7a4], HAIR = [0x2a211c, 0x5a3f2a, 0xc9a86a, 0xb9b6b0];
/** Somebody on a deck, only ever seen from afar. Some wave. */
function person(f: Faces, x: number, y: number, z: number, turn: number, i: number) {
  const of = (list: number[], k: number) => list[Math.floor(chance(i * 7.7 + k) * list.length)], shirt = of(SHIRTS, 1), skin = of(SKINS, 2), wave = chance(i * 3.1) < .22;
  f.put(x, y, z, turn, () => {
    f.box(.3, .84, .2, 0, 0, 0, of(LEGS, 3)).box(.44, .6, .25, 0, .84, 0, shirt).box(.2, .28, .21, 0, 1.47, 0, skin).add(of(HAIR, 4), [-.11, 1.76, -.11], [-.11, 1.76, .115], [.11, 1.76, .115], [.11, 1.76, -.11]).add(of(HAIR, 4), [-.11, 1.76, .115], [.11, 1.76, .115], [.11, 1.55, .115], [-.11, 1.55, .115]).box(.11, .54, .13, -.28, .88, -.05, shirt);
    if (wave) f.box(.1, .62, .1, .29, 1.32, -.04, skin); else f.box(.11, .54, .13, .28, .88, -.05, shirt);
  });
}
/** A soft skin through rows of points. ring: the end of each row meets its start. A colour below 0 leaves a hole. */
function skin(rows: P3[][], paint: (row: number, k: number) => number, ring = false): THREE.BufferGeometry {
  const m = rows[0].length, idx: number[] = [], tint: number[] = [], c = new THREE.Color();
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < (ring ? m : m - 1); j++) {
    const k = (j + 1) % m, a = i * m + j, b = i * m + k, tone = paint(i, j); if (tone < 0) continue;
    const p = rows[i][j], q = rows[i][k], u = rows[i + 1][j], v = rows[i + 1][k], cut = Math.hypot(p[0] - v[0], p[1] - v[1], p[2] - v[2]) < Math.hypot(q[0] - u[0], q[1] - u[1], q[2] - u[2]);
    if (cut) idx.push(a, a + m, b + m, a, b + m, b); else idx.push(a, a + m, b, b, a + m, b + m); c.setHex(tone);
    for (let q = 0; q < 6; q++) tint.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3)); g.setIndex(idx); g.computeVertexNormals();
  const o = g.toNonIndexed(); o.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  return o;
}
/** A rope that hangs. */
const rope = (a: P3, b: P3, sag: number, r = .06, n = 5): Parts => Array.from({ length: n }, (_, i) => { const at = (t: number): P3 => [mix(a[0], b[0], t), mix(a[1], b[1], t) - sag * 4 * t * (1 - t), mix(a[2], b[2], t)]; return beam(at(i / n), at((i + 1) / n), r, 0xd8d0b8, 4); });
/** Paint that lies on a wall wins against the wall, also a kilometre away. */
const NEARER = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
/** Words on one picture, each on its own line, for signs and names. */
class Words {
  private canvas = document.createElement('canvas'); private faces: THREE.BufferGeometry[] = []; private lines: string[] = [];
  constructor(private rows: number) { this.canvas.width = 1024; this.canvas.height = rows * 64; }
  /** Puts a word on a patch of points: at(u, v) with u from left to right and v from the bottom up. */
  add(text: string, colour: string, at: (u: number, v: number) => P3, n = 1, font = '700 50px Georgia, serif') {
    let i = this.lines.indexOf(text + colour);
    if (i < 0) {
      i = this.lines.push(text + colour) - 1;
      const g = this.canvas.getContext('2d')!; g.save(); g.font = font; g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'middle';
      // A breath of the same colour all around, or the letters would have dark edges.
      g.globalAlpha = .012; g.fillRect(0, i * 64, 1024, 64); g.globalAlpha = 1;
      g.translate(512, i * 64 + 33); g.scale(1010 / g.measureText(text).width, 1); g.fillText(text, 0, 0); g.restore();
    }
    const pos: number[] = [], uv: number[] = [];
    for (let k = 0; k < n; k++) for (const [u, v] of [[k, 0], [k + 1, 0], [k + 1, 1], [k, 0], [k + 1, 1], [k, 1]]) { pos.push(...at(u / n, v)); uv.push(u / n, 1 - (i + 1 - v * .96 - .02) / this.rows); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); this.faces.push(g);
  }
  mesh(light = .7) {
    const map = new THREE.CanvasTexture(this.canvas), pos: number[] = [], uv: number[] = []; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    for (const f of this.faces) { pos.push(...f.attributes.position.array); uv.push(...f.attributes.uv.array); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0, transparent: true, depthWrite: false, roughness: .5, side: THREE.DoubleSide, ...NEARER }));
    m.userData.sign = light; return m;
  }
}

/** What a hull is made from: long, half the width, height of the deck, how far the bow and the stern hang over; then two numbers each, at the water and at the deck:
 * how long the bow is until the full width, how sharp it is, and how much narrower the stern. */
interface Form { long: number; half: number; high: number; rake: number; back: number; run: P2; sharp: P2; tail: P2; /** Size of the corners of the stern. */ corner: number;
  /** Where the bow ends, and the ribs behind it. */ knee?: number; ribs?: number[] }
/** The stem leans forward, the stern a little back. */
const stem = (y: number, o = SHIP) => -o.long / 2 + o.rake * Math.max(0, 1 - y / (o.high * 1.07)) ** 1.5, rear = (y: number, o = SHIP) => o.long / 2 - o.back * Math.max(0, 1 - y / (o.high * .6)) ** 1.5;
const runOf = (y: number, o: Form) => mix(...o.run, clamp(y / o.high));
/** Half the width of the hull at a height: sharp at the water, full at the deck. */
function half(z: number, y: number, o = SHIP): number {
  const k = clamp(y / o.high), q = clamp((z - stem(y, o)) / runOf(y, o)), r = clamp((z / o.long - .3) / .2);
  return o.half * Math.sin((q * pi) / 2) ** mix(...o.sharp, k) * (1 - mix(...o.tail, clamp(k * 1.4)) * r * r);
}
/** One side of the hull at a height, from the stem to the corner of the stern, or only its bow or its stern. Points of the same number lie on one rib at every height, so all pieces meet without a gap. */
function side(y: number, s: number, part: 'all' | 'bow' | 'stern' = 'all', o = SHIP): P3[] {
  const a = stem(y, o), b = rear(y, o), c = o.corner, knee = o.knee ?? -o.long / 2 + o.rake + o.run[0], w = half(b - c, y, o), at: P3[] = [];
  const ribs = (o.ribs ?? [0, .165, .3, .36, .43].map((k) => k * o.long)).filter((z) => z > knee + .5 && z < o.long / 2 - o.back - c - .3), bow = Array.from({ length: 21 }, (_, i) => a + (knee - a) * (i / 20) ** 1.6);
  for (const z of part === 'bow' ? bow : part === 'stern' ? [...ribs.slice(-2), b - c] : [...bow, ...ribs, b - c]) at.push([s * half(z, y, o), y, z]);
  if (part !== 'bow') at.push([s * (w - c * .28), y, b - c * .28], [s * (w - c), y, b]);
  return at;
}
const round = (y: number, o = SHIP) => [...side(y, -1, 'all', o), ...side(y, 1, 'all', o).reverse()];
/** Hull from the keel to the deck, painted in stripes. sheer: how much the deck rises to the bow. */
const shell = (o: Form, levels: number[], paint: (row: number) => number, sheer = 0) => { const n = 3, fine = levels.flatMap((y, i) => i + 1 < levels.length ? [0, 1, 2].map((k) => mix(y, levels[i + 1], k / n)) : [y]); return skin(fine.map((y) => round(y, o).map(([x, h, z]): P3 => [x, h + sheer * clamp(y / o.high) * clamp(-z / o.long * 2) ** 2, z])), (i) => paint(Math.floor(i / n)), true); };
/** The deck inside such a hull: y is its underside, for a bow is wider above than below. */
const floor = (y: number, sheer: number, o: Form) => round(y / (1 + sheer / o.high), o).map(([x, , z]): P2 => [.98 * (z < 0 ? Math.sign(x) * half(z, y / (1 + sheer / o.high * clamp(-z / o.long * 2) ** 2), o) : x), z - (z > 0 ? .1 : 0)]);
/** A window for each metre and a half of a wall between two outlines, at the heights t0 and t1 between them. Some are dark at night. */
function band(low: P2[], high: P2[], y0: number, y1: number, t0: number, t1: number, into: (i: number) => [Faces, number], wide = 1.6, off = .05) {
  let k = 0;
  for (let i = 0; i < low.length; i++) {
    const j = (i + 1) % low.length, at = (u: number, t: number): P3 => { const x = mix(mix(low[i][0], low[j][0], u), mix(high[i][0], high[j][0], u), t), z = mix(mix(low[i][1], low[j][1], u), mix(high[i][1], high[j][1], u), t), nx = low[j][1] - low[i][1], nz = low[i][0] - low[j][0], l = Math.hypot(nx, nz) || 1; return [x + (nx / l) * off, mix(y0, y1, t), z + (nz / l) * off]; };
    const l = Math.hypot(low[j][0] - low[i][0], low[j][1] - low[i][1]), n = Math.round(l / wide), g = Math.min(.12, .12 / wide * 1.2);
    for (let q = 0; q < n; q++, k++) { const [f, c] = into(k), a = (q + g) / n, b = (q + 1 - g) / n; f.add(c, at(a, t0), at(b, t0), at(b, t1), at(a, t1)); }
  }
}

// ---- The cruise ship: 305 m long, 41 m wide, 63 m from the water to the top of its funnel.
const SHIP: Form = { long: 305, half: 20.5, high: 19.6, rake: 12, back: 4, run: [86, 50], sharp: [1.25, .62], tail: [.2, .04], corner: 5, knee: -78, ribs: [-66, -54, -17.2, -10.8, 17, 44.8, 51.2, 74, 91.5, 112, 131] };
const HALF = SHIP.half, BOW = -152.5, STERN = 152.5, PROM = 13.6, FIRST = SHIP.high, FLOOR = 2.85, DECKS = 9, LIDO = FIRST + DECKS * FLOOR, SUN = LIDO + 3.75;
/** The doors to the stores, their sill and their lintel. The hull is flat there and has a hole. */
const DOORS = [-14, 48], SILL = 4.95, LINTEL = 8;
/** How high the apron of Pier 66 lies along the ship, as the map has it. */
const quay = (z: number) => { const at: P2[] = [[-120, 3.3], [-108, 3.6], [-96, 4.1], [-66, 4.4], [-42, 4.6], [-24, 4.7], [-10, 4.87], [18, 4.9], [48, 4.73], [72, 4.52], [96, 4.3], [120, 4.1], [150, 3.9], [162, 3.8]]; let i = 1; while (i < at.length - 1 && at[i][0] < z) i++; const [a, p] = at[i - 1], [b, q] = at[i]; return mix(p, q, clamp((z - a) / (b - a))); };
/** An outline on the skin of the hull, w along it and h up, with soft corners. */
function patch(z: number, y: number, w: number, h: number, s: number, off: number, soft = .3, n = 1): P3[] {
  const u = w / 2, v = h / 2, e = Math.min(u, v) * soft * 2, out: P3[] = [];
  for (let k = 0; k < 4; k++) for (let i = 0; i <= n; i++) { const t = (k + i / n) * pi / 2, a = (k === 1 || k === 2 ? -1 : 1) * (u - e) + Math.cos(t) * e, b = (k > 1 ? -1 : 1) * (v - e) + Math.sin(t) * e; out.push([s * (half(z + a, y + b) + off), y + b, z + a]); }
  return out;
}
/** Outline of a deck: a round front, a slight swelling amidships, soft corners at the stern. */
function deck(front: number, aft: number, w: number, o: { nose?: number; bulge?: number; /** From here on the wall steps back by so much. */ inset?: number } = {}): P2[] {
  const nose = o.nose ?? 15, b = o.bulge ?? 0, i = o.inset ?? 0, right: P2[] = [];
  for (let k = 0; k <= 7; k++) { const a = (k / 7) * pi / 2; right.push([w * Math.sin(a) ** .85, front + nose * (1 - Math.cos(a))]); }
  if (i) right.push([w, RAIL], [w - i, RAIL]);
  if (b) right.push([w - i, -30], [w - i + b, -23], [w - i + b, 35], [w - i, 42]);
  right.push([w - i, aft - 5], [w - i - 1.5, aft - 1.5], [w - i - 5, aft]);
  return [...right, ...right.slice(1).reverse().map(([x, z]): P2 => [-x, z])];
}
/** Where the balconies begin, and how far the hull swells amidships. */
const RAIL = -72, BULGE = 1.1, WIDE = 20.6;
const swell = (z: number) => BULGE * clamp(Math.min((z + 30) / 7, (42 - z) / 7));
const frontOf = (k: number) => -110 + 1.7 * k + (k > 6 ? 4 : 0), aftOf = (k: number) => 150.5 - 1.1 * k - (k > 6 ? (k - 6) * 5 : 0);

function hull({ paint, f, marks, glass, walls, lamps, names, rooms, clear }: Ship) {
  const levels = [-1.4, .6, 2.1, 3.4, SILL, 6.4, LINTEL, 9.3, 10.6, 12, PROM], rows = levels.map((y) => round(y)), bow = [PROM, 15, 16.6, 18, FIRST];
  const open = (i: number, j: number) => { const p = rows[i][j], q = rows[i][(j + 1) % rows[i].length]; return i > 3 && i < 6 && p[0] > 20 && DOORS.some((d) => Math.abs((p[2] + q[2]) / 2 - d) < 1); };
  paint.push(skin(rows, (i, j) => open(i, j) ? -1 : i < 1 ? BOOT : i < 2 ? NAVY : WHITE, true));
  const both = (y: number, part: 'bow' | 'stern') => { const a = side(y, -1, part), b = side(y, 1, part); return part === 'bow' ? [...a.reverse(), ...b.slice(1)] : [...a, ...b.reverse()]; };
  paint.push(skin(bow.map((y) => both(y, 'bow')), () => WHITE), skin([PROM, FIRST].map((y) => both(y, 'stern')), () => WHITE));
  // The bulwark around the foredeck: outside, top and inside. It runs out towards the bridge.
  const edge = both(FIRST, 'bow'), up = (z: number) => FIRST + .06 + 1.3 * clamp((-88 - z) / 12), brim = (k: number, d: number, top: boolean) => edge.map(([x, , z]): P3 => [x * k, top ? up(z) : FIRST, z + d]);
  paint.push(skin([brim(1, 0, false), brim(1.012, -.25, true)], () => WHITE), skin([brim(1.012, -.25, true), brim(.99, .1, true)], () => WHITE), skin([brim(.99, .1, true), brim(.985, .1, false)], () => WHITE));
  // The long recess with the lifeboats, and the promenade behind them. Its ceiling glows at night.
  walls.ring([[-15.6, -78], [15.6, -78], [15.6, 112], [-15.6, 112]], PROM, FIRST, { style: 'bands', colour: 0xeceae3, bay: 3.2, floor: 3, above: true, seed: .22, skip: [0, 2] });
  for (const s of sides) {
    f.add(TEAK, [s * 15.6, PROM, -78], [s * HALF, PROM, -78], [s * HALF, PROM, 112], [s * 15.6, PROM, 112]);
    for (const z of [-78, 112]) f.add(WHITE, [s * 15.6, PROM, z], [s * half(z, 16), PROM, z], [s * half(z, 16), FIRST, z], [s * 15.6, FIRST, z]);
    clear.add(0xcfe0e6, [s * 20.35, PROM, -78], [s * 20.35, PROM, 112], [s * 20.35, PROM + 1, 112], [s * 20.35, PROM + 1, -78]);
    f.box(.1, .07, 190, s * 20.35, PROM + 1, 17, WHITE); if (s > 0) for (let z = -78; z <= 112; z += 3.8) f.add(WHITE, [20.36, PROM, z - .04], [20.36, PROM, z + .04], [20.36, PROM + 1, z + .04], [20.36, PROM + 1, z - .04]);
    rooms.add(0xe9e6de, [s * 15.7, FIRST - .19, -78], [s * 20.3, FIRST - .19, -78], [s * 20.3, FIRST - .19, 112], [s * 15.7, FIRST - .19, 112]);
    for (let i = 0; i < 9; i++) {
      const z = -66 + i * 20.4;
      paint.push(lifeboat().translate(s * 18.8, 16.6, z));
      for (const d of [-5.2, 5.2]) f.box(.55, 5.5, .7, s * 20.1, PROM + .5, z + d, WHITE).box(4.2, .5, .7, s * 18.3, 19, z + d, WHITE);
    }
    for (let z = -73; z < 110; z += 7.2) lamps.push(block(.5, .1, 2.6, s * 17.2, 19.25, z, 0xfff3d8));
    for (let z = -76, i = 0; z < 108; z += 3.2, i++) for (const y of [PROM + .6, PROM + 3.7]) if (chance(i + y * 7) < .85) rooms.add(PANE, [s * 15.66, y, z], [s * 15.66, y, z + 2.7], [s * 15.66, y + 1.7, z + 2.7], [s * 15.66, y + 1.7, z]);
  }
  // Rows of windows, larger from deck to deck. Only on the side of the pier one is near enough to see their rims.
  for (const s of sides) for (const [y, w, h, gap, from, to] of [[4.7, .85, .85, 5.8, -34, 47], [7.6, 1.25, 1.1, 2.9, -36, 46], [10.05, 2.15, 1.5, 2.9, -38, 47]]) for (let n = from; n < to; n += gap / CABIN) {
    const z = .5 + CABIN * (n + .5); if (y > 10 && n % 3 === 0) continue;
    if (s > 0 && y < 9 && DOORS.some((d) => z > d - 11 && z < d + 4.6)) continue;
    const soft = w < 1 ? .5 : .4, k = s < 0 ? 1 : w < 1 ? 2 : 3;
    if (s > 0) marks.add(0x6e7a80, ...patch(z, y, w + .28, h + .28, s, .2, soft, k));
    glass.add(PANE, ...patch(z, y, w, h, s, .24, soft, k));
  }
  // Doors to the stores stand open: a room behind the hull with crates on its floor, a frame, and the leaf slid aside on its rail.
  for (const d of DOORS) {
    const X = HALF, a = d - 3.2, b = d + 3.2, i = X - 3, y = SILL, t = LINTEL, STEEL = 0x7d888d;
    rooms.add(0xc9cdc8, [i, y, a], [i, y, b], [i, t, b], [i, t, a]).add(0xb7bcb8, [i, y, a], [X, y, a], [X, t, a], [i, t, a]).add(0xb7bcb8, [i, y, b], [X, y, b], [X, t, b], [i, t, b]).add(0xd6d8d3, [i, t, a], [X, t, a], [X, t, b], [i, t, b]).add(0x838b8c, [i, y, a], [X, y, a], [X, y, b], [i, y, b]);
    f.box(.22, t - y + .3, .3, X + .08, y - .15, a - .1, STEEL).box(.22, t - y + .3, .3, X + .08, y - .15, b + .1, STEEL).box(.22, .26, 6.9, X + .08, t - .02, d, STEEL).box(.34, .24, 6.9, X + .1, y - .22, d, STEEL);
    for (const [x, z, w, h, c] of [[1.9, -2.5, 1.2, 1.25, 0xb98d57], [1.9, -1.1, 1.25, 2.15, 0xcfcabb], [2, .3, 1.2, 1.4, 0x4d7a9c], [1.9, 1.7, 1.15, 1.9, 0xb98d57], [.75, -2.5, 1, .9, 0x6b8f5c], [.8, 2.6, .9, 1.1, 0xcfa56b]]) { f.box(1.1, .14, w + .1, X - x, y, d + z, 0x7d6241).box(1, h, w, X - x, y + .14, d + z, c); if (h > 1.3) f.box(1.03, .05, w + .03, X - x, y + .14 + h * .5, d + z, 0x57503f); }
    const l = d - 6.95; f.box(.16, 3.35, 6.3, X + .28, 4.8, l, 0xe4e5e1).box(.05, .3, 6.3, X + .38, 6.3, l, TEAL); for (const q of [-2.9, -1, 1, 2.9]) f.box(.07, 3.2, .14, X + .39, 4.88, l + q, 0xbfc3c1);
    f.box(.24, .2, 13.6, X + .22, 8.24, d - 3.4, DARK).box(.2, .12, 6.4, X + .22, 4.62, l, DARK); for (const q of [-2.2, 2.2]) f.box(.3, .34, .5, X + .24, 8, l + q, DARK);
    lamps.push(...[-1.7, 1.7].map((o) => block(.34, .1, 1.9, X - 1.4, t - .16, d + o, 0xfff0cc)), block(.2, .16, 5, X + .3, 8.55, d, 0xffe4b0));
  }
  // Two belts and the seams between the plates.
  for (const s of sides) for (const [y, h, off, c] of [[3.05, .34, .22, NAVY], [PROM - .1, .3, .18, NAVY], [4.1, .035, .05, 0xcfd2cf], [8.8, .035, .05, 0xcfd2cf]]) {
    const line = side(y, s).slice(0, -2); for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i], line[i + 1]], x = (p: P3) => p[0] + s * off; marks.add(c, [x(a), y, a[2]], [x(b), y, b[2]], [x(b), y + h, b[2]], [x(a), y + h, a[2]]); if (h > .1) marks.add(c, [x(a), y + h, a[2]], [x(b), y + h, b[2]], [b[0], y + h, b[2]], [a[0], y + h, a[2]]); }
  }
  // Three ribbons sweep back from the bow. They begin narrow, all their edges upright, and follow the bend of the hull in small steps.
  for (const s of sides) for (const [c, y0, y1, thick, end] of [[TEAL, 12.4, 3.2, 2.5, -22], [AQUA, 10.5, 3, 1.2, -44], [CORAL, 9.1, 2.7, .75, -62]]) {
    const n = 44, z0 = stem(y0 - thick * .25) + .5, edge = (i: number, up: number): P3 => { const t = (i / n) ** 1.45, y = mix(y0, y1, t * t * (3 - 2 * t) * .6 + t * .4) + up * thick * (1 - t) ** .7 * (.3 + .7 * Math.min(1, t * 4.5)), z = mix(z0, end, t); return [s * (half(z, y) + .16), y, z]; };
    for (let i = 0; i < n; i++) for (const u of [-.5, 0]) marks.add(c, edge(i, u), edge(i + 1, u), edge(i + 1, u + .5), edge(i, u + .5));
  }
  // Mooring decks behind openings, anchors, the stern with its wide window and the name.
  for (const s of sides) {
    for (let i = 0; i < 4; i++) marks.add(0x11161a, ...patch(-131 + i * 4.6, 13.2, 3.3, 1.5, s, .24, .25));
    marks.add(0x39424a, ...patch(-139, 9.4, 3.4, 3.2, s, .24, .4));
    const at = (z: number, y: number, o: number): P3 => [s * (half(z, y) + o), y, z];
    paint.push(beam(at(-139, 10.6, .25), at(-139, 7.9, .4), .22, BLACK), beam(at(-140.4, 8.8, .4), at(-139, 7.8, .4), .26, BLACK), beam(at(-137.6, 8.8, .4), at(-139, 7.8, .4), .26, BLACK));
    names.add(NAME, '#12304a', (u, v) => { const z = s > 0 ? mix(-104, -132, u) : mix(-132, -104, u), y = 16.1 + v * 2.3; return at(z, y, .12); }, 20);
  }
  for (let i = 0; i < 9; i++) { const x = -13.4 + i * 3.35; rooms.add(PANE, [x - 1.5, 16, STERN + .05], [x + 1.5, 16, STERN + .05], [x + 1.5, 18.6, STERN + .05], [x - 1.5, 18.6, STERN + .05]); }
  for (const x of [-12, -7.2, 7.2, 12]) marks.add(0x11161a, [x - 1.7, 6.2, rear(6.2) + .06], [x + 1.7, 6.2, rear(6.2) + .06], [x + 1.7, 7.7, rear(7.7) + .06], [x - 1.7, 7.7, rear(7.7) + .06]);
  names.add(NAME, '#12304a', (u, v) => [mix(-13.5, 13.5, u), 11.6 + v * 2.5, STERN + .07], 1);
  names.add('SEATTLE', '#12304b', (u, v) => [mix(-3.6, 3.6, u), 9.6 + v * 1.5, rear(9.6 + v) + .07], 1);
}
const NAME = 'EMERALD PASSAGE';
/** Orange above, white below, 14 m long. */
function lifeboat(): THREE.BufferGeometry {
  const at: P2[] = [[-7.02, .02], [-7, .3], [-6.1, .72], [-3.6, 1], [3.6, 1], [6.2, .8], [7, .35], [7.02, .02]], ring: P2[] = [[0, -1.75], [1.3, -1.3], [2, -.2], [2.05, .3], [1.75, 1.3], [.9, 1.95], [-.9, 1.95], [-1.75, 1.3], [-2.05, .3], [-2, -.2], [-1.3, -1.3]];
  return skin(at.map(([z, k]) => ring.map(([x, y]): P3 => [x * k, y * mix(.55, 1, k), z])), (_, j) => j > 2 && j < 8 ? 0xe8742c : 0xf1efe8, true);
}

/** What the ship is made from. upper: everything on the open decks, in the light of its own lamps at night. marks: paint on the hull. clear: panes one can look through. */
interface Ship { paint: Parts; f: Faces; upper: Parts; uf: Faces; marks: Faces; glass: Faces; clear: Faces; walls: Facade; lamps: Parts; rooms: Faces; pools: Faces; names: Words }
/** Width of a cabin, the wall behind its balcony, its door. */
const CABIN = 2.9, CREAM = 0xf0e9da, BLUE = 0x3a6f9e;
/** Nine decks of cabins. Each has its slab, a rail of clear glass, a fin between two balconies, a blue glass door from floor to ceiling, and two chairs on the side of the pier. */
function cabins({ paint, f, glass, clear, walls, rooms }: Ship) {
  for (let k = 0; k < DECKS; k++) {
    const y = FIRST + k * FLOOR, aft = aftOf(k), front = frontOf(k), out = deck(front - .15, aft, WIDE, { bulge: BULGE }), top = y + FLOOR;
    paint.push(prism(out, y - .17, y + .17, WHITE));
    const inner = deck(front + .1, aft - 1.9, WIDE - .1, { bulge: BULGE, inset: 1.75 }), n = inner.length;
    walls.ring(inner, y, top, { style: 'bands', colour: 0xf0eee7, bay: 3.1, floor: FLOOR, above: true, seed: .13 + k * .07, skip: inner.map((_, i) => i).filter((i) => i > 7 && i < n - 8) });
    f.wall(CREAM, inner.slice(8, n - 7), y, top);
    const right = out.filter(([x, z]) => x > 0 && z > RAIL), rail: P2[] = [[WIDE, RAIL], ...right, ...right.map(([x, z]): P2 => [-x, z]).reverse(), [-WIDE, RAIL]];
    clear.wall(0xcfe3ea, rail, y + .17, y + 1.2); f.wall(WHITE, rail, y + 1.2, y + 1.28);
    /** One balcony. at: along it from 0 to 1, height above the floor, metres in front of the wall. */
    const balcony = (at: (q: number, h: number, o: number) => P3, i: number, near: boolean) => {
      const drawn = chance(i) < .24, quad = (to: Faces, c: number, a: number, b: number, h0: number, h1: number, o0: number, o1 = o0) => to.add(c, at(a, h0, o0), at(b, h0, o0), at(b, h1, o1), at(a, h1, o1));
      f.add(0xe6e4dd, at(0, .17, 0), at(0, .17, 1.76), at(0, FLOOR - .17, 1.76), at(0, FLOOR - .17, 0));
      if (near) quad(f, 0x4b5a63, .13, .87, .17, 2.44, .03);
      quad(drawn ? rooms : glass, drawn ? 0xe8e0cd : BLUE, .16, .84, .2, 2.38, .06);
      // On some a lamp is on: the ceiling glows.
      if (drawn || chance(i * 1.7 + 5) < .4) quad(rooms, 0xe9e6de, .04, .97, FLOOR - .19, FLOOR - .19, .05, 1.74);
      if (!near) return;
      quad(f, WHITE, .485, .515, .2, 2.38, .09); f.add(WHITE, at(-.011, .17, 1.87), at(.011, .17, 1.87), at(.011, 1.2, 1.87), at(-.011, 1.2, 1.87));
      for (const q of [.27, .7]) { const c = chance(i + 3) < .8 ? 0x3b4d5a : 0x8a6f4d; quad(f, c, q - .1, q + .1, .5, .56, 1.12, .62); quad(f, c, q - .1, q + .1, .5, 1.05, .62, .48); }
    };
    for (const s of sides) for (let z = RAIL, i = 0; z < aft - 5.4; z += CABIN, i++) {
      const w0 = WIDE - 1.85 + swell(z), w1 = WIDE - 1.85 + swell(z + CABIN), x = s * (WIDE + swell(z)), id = i * 9 + k * 131 + s * 3;
      balcony((q, h, o) => [s * (mix(w0, w1, q) + o), y + h, z + q * CABIN], id, s > 0);
      if (chance(id + 71) < .05) person(f, x - s * .42, y + .17, z + 1.5, s * pi / 2, id);
      // Every sixth one ends in a white post.
      if (i % 6 === 0) f.add(WHITE, [x + s * .03, y - .17, z - .3], [x + s * .03, y - .17, z + .3], [x + s * .03, top, z + .3], [x + s * .03, top, z - .3]);
    }
    for (const s of sides) { const a: P2 = [17.25, aft - 3.4], b: P2 = [13.75, aft - 1.9], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = (a[0] - b[0]) / l; balcony((q, h, o) => [s * (mix(a[0], b[0], q) + nx * o), y + h, mix(a[1], b[1], q) + nz * o], k * 13 + s * 40 + 700, false); }
    for (let i = -4; i < 4; i++) { balcony((q, h, o) => [(i + q) * CABIN, y + h, aft - 1.9 + o], i * 5 + k * 77 + 900, true); if (chance(i * 3 + k * 17) < .12) person(f, (i + .5) * CABIN, y + .17, aft - .45, pi, i + k * 9); }
  }
  // The bridge: dark windows all around, and wings that reach out over the water.
  const z0 = frontOf(6) - 2.2, y = FIRST + 6 * FLOOR, wings = (g: number): P2[] => { const r = deck(z0 - g, 0, WIDE + .3, { nose: 15 }).slice(0, 8), e = z0 + 14.6, h: P2[] = [...r, [25.6 + g, e], [25.6 + g, e + 4.6], [WIDE - .5, e + 5.4]]; return [...h, ...h.slice(1).reverse().map(([x, z]): P2 => [-x, z])]; };
  paint.push(prism(wings(0), y - .1, y + 1.05, WHITE), prism(wings(.35), y + 2.5, y + 2.95, WHITE));
  f.wall(0x1b2831, wings(.12), y + 1.05, y + 2.5, true);
}

/** Everything above the cabins. */
function top({ paint, f, upper, uf, clear, walls, lamps, rooms, pools }: Ship) {
  const y = LIDO, s0 = SUN, roof = .22;
  paint.push(prism(deck(-94, 132, 21.3), y - .2, y + .25, WHITE));
  walls.ring(deck(-90, 124, 19.9), y, s0, { style: 'glass', colour: 0x27455a, bay: 2.4, floor: 3.75, above: true, seed: .06 });
  f.wall(WHITE, deck(-92, 126, 20.4), s0 - .75, s0 - .2, true);
  // The windows of the restaurants, bright nearly all the way, and a line of light under each edge.
  for (const s of sides) {
    for (let z = -72, i = 0; z < 116; z += 4.8, i++) if (chance(i + s * 31) < .9) rooms.add(0x34505f, [s * 19.97, y + .5, z], [s * 19.97, y + .5, z + 4.6], [s * 19.97, y + 2.9, z + 4.6], [s * 19.97, y + 2.9, z]);
    rooms.add(0xe9e6de, [s * 19.95, s0 - .76, -76], [s * 20.38, s0 - .76, -76], [s * 20.38, s0 - .76, 120], [s * 19.95, s0 - .76, 120]).add(0xe9e6de, [s * 20.7, y - .22, -76], [s * 21.25, y - .22, -76], [s * 21.25, y - .22, 126], [s * 20.7, y - .22, 126]);
  }
  // The sun deck leaves a well open over the pool.
  const front = deck(-92.2, -40, 20.6), back: P2[] = deck(14, 126.2, 20.6, { nose: .01 });
  upper.push(prism(front, s0 - roof, s0 + roof, 0xe6e1d4), prism(back, s0 - roof, s0 + roof, 0xe6e1d4), ...sides.map((s) => prism(rect(7.6, 58, s * 16.8, -13), s0 - roof, s0 + roof, 0xe6e1d4)));
  const rim = deck(-91.8, 125.8, 20.4); clear.wall(0xcfe3ea, rim, s0 + roof, s0 + 1.7, true); uf.wall(WHITE, rim, s0 + 1.7, s0 + 1.8, true);
  for (let z = -76; z < 122; z += 2.75) uf.add(WHITE, [20.41, s0 + roof, z - .04], [20.41, s0 + roof, z + .04], [20.41, s0 + 1.7, z + .04], [20.41, s0 + 1.7, z - .04]);
  for (const s of sides) uf.add(0xc6a47a, [s * 13.2, s0 + roof + .02, -39.6], [s * 20.2, s0 + roof + .02, -39.6], [s * 20.2, s0 + roof + .02, 13.6], [s * 13.2, s0 + roof + .02, 13.6]);
  uf.wall(WHITE, [[-13, -40], [13, -40], [13, 14], [-13, 14]], y, s0 - roof, true).wall(WHITE, [[-13, -40], [13, -40], [13, 14], [-13, 14]], s0 + 1.05, s0 + 1.12, true);
  uf.add(TEAK, [-13, y + .3, -40], [13, y + .3, -40], [13, y + .3, 14], [-13, y + .3, 14]);
  const pool = (w: number, d: number, x: number, h: number, z: number) => { uf.box(w + 1.6, .75, d + 1.6, x, h, z, WHITE); pools.add(0x2fb7c9, [x - w / 2, h + .78, z - d / 2], [x + w / 2, h + .78, z - d / 2], [x + w / 2, h + .78, z + d / 2], [x - w / 2, h + .78, z + d / 2]); };
  pool(12, 9, 0, y + .3, -24); pool(12, 9, 0, y + .3, -6); pool(9, 7, 0, s0 + roof, 114); for (const x of [-9.4, 9.4]) for (const z of [-24, -6]) pool(2.6, 2.6, x, y + .3, z);
  // Beds in rows, in the colours of the ship.
  const bed = (x: number, h: number, z: number, i: number) => { const c = [NAVY, 0xf4f1e6, CORAL, NAVY, TEAL][Math.floor(chance(i) * 5)]; uf.add(c, [x - .35, h + .35, z], [x + .35, h + .35, z], [x + .35, h + .35, z + 1.3], [x - .35, h + .35, z + 1.3]).add(c, [x - .35, h + .35, z], [x + .35, h + .35, z], [x + .35, h + .85, z - .6], [x - .35, h + .85, z - .6]); };
  let n = 0; for (const s of sides) for (const x of [14.8, 16.6, 18.4]) for (let z = -39; z < 13; z += 2.5) bed(s * x, s0 + roof, z, n++);
  for (let x = -12; x <= 12; x += 1.5) for (const z of [105, 121]) if (Math.abs(x) > 1) bed(x, s0 + roof, z, n++);
  // The lounge at the front, all glass and leaning out, with the mast on its roof.
  const low = deck(-88, -52, 16.4, { nose: 13 }), high = deck(-90, -51, 17.8, { nose: 14 });
  upper.push(prism(low, s0 + roof, s0 + 1, WHITE), prism(high, s0 + 4, s0 + 4.7, WHITE, deck(-88, -52, 16, { nose: 13 })));
  for (let i = 0; i < low.length; i++) { const j = (i + 1) % low.length, a = low[i], b = low[j], c = high[j], d = high[i]; rooms.add(0x2f4c60, [a[0], s0 + 1, a[1]], [b[0], s0 + 1, b[1]], [c[0], s0 + 4, c[1]], [d[0], s0 + 4, d[1]]); if (a[1] < -60) upper.push(beam([a[0], s0 + 1, a[1]], [d[0], s0 + 4, d[1]], .13, WHITE, 4)); }
  const m = s0 + 4.6;
  upper.push(prism(rect(6.5, 9, 0, -66), m, m + 7.5, WHITE, rect(3, 4, 0, -63)), prism(rect(2.4, 3, 0, -62.6), m + 7.5, m + 12, WHITE, rect(1.1, 1.4, 0, -61.4)), post(0, m + 12, -61.4, 5.4, .22, WHITE, 6, .08),
    block(9.5, .5, 1, 0, m + 5.4, -64.4, WHITE), block(7, .35, .7, 0, m + 9.6, -62, WHITE), block(2.4, .3, 3.6, 0, m + 7.6, -65.4, WHITE), block(4.4, .3, .35, 0, m + 8.6, -66.4, WHITE), post(0, m + 7.8, -66.4, .8, .15, GREY, 5), post(-4.2, m + 5.6, -64.4, 2.6, .1, WHITE, 5), post(4.2, m + 5.6, -64.4, 2.6, .1, WHITE, 5));
  for (const [x, h, z, r] of [[-10.5, m + 1.9, -57, 2.1], [10.5, m + 1.9, -57, 2.1], [-13, s0 + 3.4, 71, 2.4], [13, s0 + 3.4, 71, 2.4]]) upper.push(ball(x, h, z, r, WHITE, 14), post(x, h - r - 1.3, z, 1.6, 1, WHITE, 8, .7));
  funnel(upper, uf, rooms); slides(upper, uf, clear);
  // The court for ball games in its cage.
  const c0 = s0 + roof; uf.box(20, .25, 24, 0, c0, 88, WHITE); uf.add(0x2f7f74, [-9.6, c0 + .28, 76.4], [9.6, c0 + .28, 76.4], [9.6, c0 + .28, 99.6], [-9.6, c0 + .28, 99.6]).add(0xe08a4f, [-6.6, c0 + .31, 79], [6.6, c0 + .31, 79], [6.6, c0 + .31, 97], [-6.6, c0 + .31, 97]);
  for (const [a, b, w, d] of [[0, 88, 13.4, .18], [0, 79, 13.4, .18], [0, 97, 13.4, .18], [-6.6, 88, .18, 18], [6.6, 88, .18, 18]]) uf.add(0xf6f4ee, [a - w / 2, c0 + .33, b - d / 2], [a + w / 2, c0 + .33, b - d / 2], [a + w / 2, c0 + .33, b + d / 2], [a - w / 2, c0 + .33, b + d / 2]);
  for (const z of [76, 82, 88, 94, 100]) { for (const s of sides) upper.push(post(s * 9.9, c0, z, 5.6, .09, GREY, 4)); upper.push(block(19.8, .12, .12, 0, c0 + 5.5, z, GREY)); }
  for (const s of sides) for (const h of [2, 3.8, 5.5]) upper.push(block(.08, .08, 24, s * 9.9, c0 + h, 88, GREY));
  // Lamps along the rail, and the chain of bulbs from the bow over mast and funnel to the stern.
  for (const s of sides) for (let z = -76; z < 122; z += 11) { upper.push(post(s * 19.6, c0, z, 3, .06, WHITE, 4)); lamps.push(block(.5, .16, .5, s * 19.6, c0 + 3, z, 0xfff0cf)); }
  const line: P3[] = [[0, 21, BOW + 1], [0, m + 16.5, -61.4], [0, s0 + 13.4, 60], [0, s0 + 1, 125]], count = [44, 46, 28];
  for (let i = 0; i < 3; i++) for (let j = 0; j < count[i]; j++) { const t = (j + .5) / count[i], a = line[i], b = line[i + 1]; lamps.push(dye(new THREE.OctahedronGeometry(.3).translate(0, mix(a[1], b[1], t) - 14 * (i ? 1 : .35) * t * (1 - t), mix(a[2], b[2], t)), 0xfff3d6)); }
  // Those who look down at the pier, and those by the water.
  const who = (x: number, h: number, z: number, turn: number, i: number) => person(uf, x, h, z, turn + (chance(i * 5) - .5) * .9, i);
  for (let i = 0; i < 46; i++) who(19.85, c0, mix(-72, 121, chance(i * 3.3 + 1)), pi / 2, i);
  for (let i = 0; i < 14; i++) who(-19.85, c0, mix(-72, 121, chance(i * 4.1 + 2)), -pi / 2, i + 60);
  for (let i = 0; i < 9; i++) who(-13 + i * 3.2, c0, 125.2, pi, i + 90);
  for (let i = 0; i < 12; i++) who(mix(-11.6, 11.6, chance(i + 300)), y + .3, i % 2 ? -15 + 1.4 * chance(i) : mix(2, 12, chance(i + 70)), i, i + 110);
}
/** Teal with a band of coral and white, leaning back. */
function funnel(paint: Parts, f: Faces, rooms: Faces) {
  const y0 = SUN + .2, at = (h: number): P3[] => { const k = h / 11.5, w = mix(6.6, 4.6, k), l = mix(11, 8.4, k), z = 54 + h * .5; return Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * tau, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** .75 * w, y0 + h, z + Math.sign(s) * Math.abs(s) ** .8 * l]; }); };
  const hs = [0, 3, 6.6, 6.61, 7.7, 7.71, 8.6, 8.61, 11.5];
  paint.push(skin(hs.map(at), (i) => i < 2 ? TEAL : i < 4 ? CORAL : i < 6 ? WHITE : NAVY, true)); f.add(BLACK, ...at(11.3));
  for (const x of [-2.2, 0, 2.2]) for (const z of [-4.5, -1.2, 2.1]) paint.push(beam([x, y0 + 10.6, 59.6 + z], [x, y0 + 13.6, 61.2 + z], .62, 0x3b4146, 8));
  f.box(17, 3.6, 24, 0, y0, 55, WHITE);
  for (const s of sides) for (let i = 0; i < 7; i++) rooms.add(0x2a343b, [s * 8.53, y0 + .8, 45.6 + i * 3], [s * 8.53, y0 + .8, 47.8 + i * 3], [s * 8.53, y0 + 2.9, 47.8 + i * 3], [s * 8.53, y0 + 2.9, 45.6 + i * 3]);
}
/** Two water slides that wind down from a tower. */
function slides(paint: Parts, f: Faces, clear: Faces) {
  const y = SUN + .2, z = 27;
  for (const x of [2.4, 7.6]) for (const d of [-2.6, 2.6]) paint.push(post(x, y, z + d, 13.6, .2, WHITE, 5));
  for (const h of [4.5, 9]) f.box(5.8, .25, 5.8, 5, y + h, z, WHITE);
  f.box(6.6, .3, 6.6, 5, y + 11.6, z, WHITE); f.box(6.8, .25, 6.8, 5, y + 14, z, CORAL); clear.wall(0xcfe3ea, [[1.9, z - 3.1], [8.1, z - 3.1], [8.1, z + 3.1], [1.9, z + 3.1]], y + 11.9, y + 13, true);
  const tube = (p: P3[], c: number, r: number) => paint.push(dye(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(q[0], y + q[1], z + q[2]))), 54, r, 6), c));
  tube([[2, 12.6, 0], [-3, 12, 1.5], [-9, 10.8, -1], [-14, 9.8, -6], [-21.4, 8.8, -10], [-23.6, 7.6, -17], [-20, 6.5, -23], [-13, 5.4, -22], [-9, 4.4, -16], [-11, 3.2, -10], [-15, 2, -7], [-15.5, 1, -2]], TEAL, .85);
  tube([[8, 12.6, -1], [11, 12, -5], [9, 10.9, -10], [3, 9.8, -11], [0, 8.6, -6], [4, 7.4, -2], [10, 6.4, -4], [12.5, 5.2, -10], [9, 4, -14.5], [2, 2.9, -14], [-2, 1.7, -9], [-2, .9, -3]], CORAL, .85);
  for (const [x, h, d] of [[-9, 10, -1], [-14, 9, -6], [-13, 4.6, -22], [9, 10, -10], [12.5, 4.4, -10]]) paint.push(post(x, y, z + d, h, .16, WHITE, 5));
}
/** The deck in front of the bridge. */
function foredeck({ paint, f, lamps }: Ship) {
  // It shares every corner with the hull and has no edge of its own that could look out.
  const y = FIRST; f.add(0x4f7d6d, ...[...side(y, -1, 'bow'), ...side(y, 1, 'bow').slice(1).reverse()]);
  const ring = (r0: number, r1: number, c: number, h: number) => { for (let i = 0; i < 32; i++) { const a = (i / 32) * tau, b = ((i + 1) / 32) * tau, at = (r: number, q: number): P3 => [Math.sin(q) * r, y + h, -118 + Math.cos(q) * r]; f.add(c, at(r0, a), at(r1, a), at(r1, b), at(r0, b)); } };
  ring(0, 7.4, 0x2d6a5c, .03); ring(6.7, 7.3, 0xf4f2ea, .06);
  for (const [x, z, w, d] of [[-1.5, -118, .6, 5], [1.5, -118, .6, 5], [0, -118, 3, .6]]) f.add(0xf4f2ea, [x - w / 2, y + .06, z - d / 2], [x + w / 2, y + .06, z - d / 2], [x + w / 2, y + .06, z + d / 2], [x - w / 2, y + .06, z + d / 2]);
  for (const s of sides) { paint.push(beam([s * 2.6, y + .9, -134], [s * 5.2, y + .9, -134], .8, 0x55615f, 8), post(s * 3.2, y, -141, .9, .35, DARK, 6)); f.box(9, 1.1, .3, s * 4.4, y, -130 + 1.4, WHITE); }
  paint.push(post(0, y, -145, 7.5, .3, WHITE, 6, .16), block(2.2, .2, .4, 0, y + 6, -145, WHITE)); lamps.push(ball(0, y + 7.6, -145, .3, 0xffffff, 6));
  for (const [x, z, t] of [[-3.4, -136.6, .4], [1.2, -137.4, -.6], [4.6, -131.6, 2]]) person(f, x, y, z, t, Math.round(z));
}
/** A gangway from a to b, w wide: a tread with bars across, sides, posts and two rails. */
function gangway(paint: Parts, f: Faces, a: P3, b: P3, w: number, c = 0x9ba2a4) {
  const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz), at = (t: number, s: number, up = 0): P3 => [mix(a[0], b[0], t) - (dz / l) * w / 2 * s, mix(a[1], b[1], t) + up, mix(a[2], b[2], t) + (dx / l) * w / 2 * s];
  f.add(c, at(0, -1), at(0, 1), at(1, 1), at(1, -1)).add(0x5c6467, at(0, -1, -.2), at(0, 1, -.2), at(1, 1, -.2), at(1, -1, -.2)).add(c, at(1, -1, -.2), at(1, 1, -.2), at(1, 1), at(1, -1));
  for (let t = .04; t < 1; t += .5 / l) f.add(0x6d7577, at(t, -.92, .015), at(t, .92, .015), at(t + .07 / l, .92, .015), at(t + .07 / l, -.92, .015));
  for (const s of sides) {
    f.add(0xc9cdcc, at(0, s * 1.01, -.24), at(1, s * 1.01, -.24), at(1, s * 1.01, .14), at(0, s * 1.01, .14)).add(0xc9cdcc, at(0, s * .97, 0), at(1, s * .97, 0), at(1, s * .97, .14), at(0, s * .97, .14)).add(0xc9cdcc, at(0, s * 1.01, .14), at(1, s * 1.01, .14), at(1, s * .97, .14), at(0, s * .97, .14));
    for (const h of [.6, 1.08]) paint.push(beam(at(0, s * .985, h), at(1, s * .985, h), .035, WHITE, 5));
    const n = Math.max(2, Math.round(l / 1.3)); for (let i = 0; i <= n; i++) paint.push(beam(at(i / n, s * .985, .1), at(i / n, s * .985, 1.1), .035, WHITE, 5));
  }
}
/** Fenders, lines and the way on board. The edge of the pier runs 2 m from the ship. */
function berth({ paint, f, rooms, lamps, clear }: Ship) {
  for (let i = 0; i < 13; i++) { const z = -96 + i * 17; if (!DOORS.some((d) => z > d - 12 && z < d + 6)) paint.push(post(HALF + 1.05, 1.2, z, 3.4, 1, BLACK, 10)); }
  const tie = (hz: number, hy: number, bz: number, sag: number) => { const a: P3 = [half(hz, hy) + .1, hy, hz], b: P3 = [25.4, quay(bz) + .75, bz]; paint.push(...rope(a, b, sag, .055)); const t = .1; paint.push(beam([mix(a[0], b[0], t), mix(a[1], b[1], t) - sag * .36, mix(a[2], b[2], t)], [mix(a[0], b[0], t + .004), mix(a[1], b[1], t + .004) - sag * .37, mix(a[2], b[2], t + .004)], .55, 0xe9b32e, 8)); };
  tie(-131, 13, -112, .8); tie(-126.4, 13, -108, .8); tie(-117.2, 13, -88, 1); tie(-121.8, 13, -92, 1); tie(148, 7, 156, .4); tie(146, 7, 158, .4); tie(140, 7, 116, 1); tie(138, 7, 112, 1);
  for (const z of [-112, -108, -92, -88, 112, 116, 156, 158]) { const g = quay(z); paint.push(post(25.4, g - .6, z, 1.45, .34, 0x2d3236, 9, .3), post(25.4, g + .85, z, .24, .52, 0x2d3236, 9, .46), post(25.4, g - .1, z, .16, .6, 0x3a4045, 9)); }
  // Two glazed bridges cross high over the apron from the terminal to the ship, on legs with wheels.
  for (const z of [-56, -34]) {
    const y = 10.4, g = quay(z); f.box(22.5, .35, 3.2, 31.4, y - .35, z, 0xd8dbd8).box(22.5, .3, 3.5, 31.4, y + 2.75, z, WHITE).box(1.6, 3.7, 4.2, HALF + .75, y - .5, z, DARK);
    rooms.add(0xe9e6de, [21, y + 2.7, z - 1.4], [42.4, y + 2.7, z - 1.4], [42.4, y + 2.7, z + 1.4], [21, y + 2.7, z + 1.4]);
    for (const s of sides) { clear.add(0xa9c9d4, [20.6, y + .9, z + s * 1.55], [42.6, y + .9, z + s * 1.55], [42.6, y + 2.75, z + s * 1.55], [20.6, y + 2.75, z + s * 1.55]); f.add(TEAL, [20.6, y, z + s * 1.57], [42.6, y, z + s * 1.57], [42.6, y + .9, z + s * 1.57], [20.6, y + .9, z + s * 1.57]); for (let x = 21; x < 43; x += 2.7) f.box(.14, 2.8, .1, x, y, z + s * 1.6, WHITE); }
    for (const x of [27.2, 38.8]) { for (const s of sides) { paint.push(beam([x, g + .5, z + s * 2.5], [x, y - .3, z + s * 1.5], .19, 0xe9b32e, 6), dye(rod(.42, .42, .4, 0, -.2, 0, 12).rotateX(pi / 2).translate(x, g + .42, z + s * 2.5), BLACK)); } paint.push(block(.3, .3, 4.4, x, 6.4, z, 0xe9b32e)); }
    for (let x = 23; x < 43; x += 4) lamps.push(block(1.6, .08, .3, x, y + 2.62, z, 0xfff0cc));
    for (let i = 0; i < 7; i++) person(f, 22.4 + i * 2.8 + chance(i + z), y, z + (chance(i * 3 + z) - .5) * 1.8, -pi / 2 + (chance(i) - .5) * .5, i + z);
  }
  // Stores for a week at sea: a ramp up to each door, crates and cages, and the truck that carries them.
  for (const z of DOORS) { gangway(paint, f, [HALF + .15, SILL + .03, z], [26.6, quay(z) + .1, z], 3.4); paint.push(beam([HALF + .2, SILL, z - 1.85], [HALF + .2, SILL, z + 1.85], .13, DARK, 7)); }
  for (let i = 0; i < 16; i++) { const z = 58 + (i % 8) * 2.1, x = i < 8 ? 27 : 29, y = quay(z), h = .8 + 1.1 * chance(i), c = [0xcfa56b, 0x3f76a3, 0xe8e4d8, 0x5d8a56, 0xcfa56b][Math.floor(chance(i + 40) * 5)]; f.box(1.3, .16, 1.3, x, y, z, 0x8d6f49).box(1.15, h, 1.15, x, y + .16, z, c); for (const q of [.3, .72]) f.box(1.17, .05, 1.17, x, y + .16 + h * q, z, i % 3 ? 0x6b5a40 : 0xb9bdb9); }
  truck(f, 28.2, quay(54.4), 54.4, -.5);
}
/** A fork lift with a crate on its forks. */
function truck(f: Faces, x: number, y: number, z: number, turn: number) {
  const Y = 0xe9b32e; f.put(x, y, z, turn, () => {
    f.box(1.15, .75, 1.5, 0, .28, .5, Y).box(1.15, 1, .55, 0, .28, 1.2, 0x33393d).box(.5, .14, .5, 0, 1.03, .35, DARK).box(.5, .55, .12, 0, 1.1, .66, DARK).box(1.2, .08, 1.5, 0, 2.15, .45, Y);
    for (const s of sides) { f.box(.07, 1.15, .07, s * .52, 1.02, 1.05, DARK).box(.07, 1.85, .07, s * .52, .3, -.22, DARK).box(.1, 2.5, .12, s * .32, .12, -.42, 0x5a6266).box(.12, .06, 1.15, s * .3, .16, -1.05, 0x8d9599).box(.2, .56, .56, s * .56, 0, -.05, BLACK).box(.2, .5, .5, s * .56, 0, 1.15, BLACK); }
    f.box(1.25, .14, 1.15, 0, .22, -1.08, 0x8d6f49).box(1.1, 1.05, 1, 0, .36, -1.08, 0xcfa56b);
  });
}
/** Flat faces are seen from both sides. */
const both = (m: THREE.Mesh) => { (m.material as THREE.Material).side = THREE.DoubleSide; return m; };
/** Windows that are lit at night, softer than a lamp. */
const glow = (f: Faces, colour = 0xffb866) => { const m = both(lights([f.done()], colour)); m.userData.lamp = false; m.userData.room = m.receiveShadow = true; return m; };
/** Panes one can look through. */
const see = (f: Faces) => new THREE.Mesh(f.done(), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: .3, depthWrite: false, forceSinglePass: true, roughness: .06, metalness: .4, envMapIntensity: 1.25, side: THREE.DoubleSide }));
/** A cloth of five metres by three that hangs from its pole at x = 0 and blows towards +x. */
function cloth(w: number, h: number, tone: (row: number) => number, wave = .22, rows = 3) {
  const n = 10, p = (u: number, v: number): P3 => [w * u, -h * v - .1 * w * u * u, wave * Math.sin(u * 7.5 - v * .7) * (.25 + u)];
  return skin(Array.from({ length: rows + 1 }, (_, k) => Array.from({ length: n + 1 }, (_, i) => p(i / n, k / rows))), tone);
}
function cruiser() {
  const q: Ship = { paint: [], f: new Faces(), upper: [], uf: new Faces(), marks: new Faces(), glass: new Faces(), clear: new Faces(), walls: new Facade(), lamps: [], rooms: new Faces(), pools: new Faces(), names: new Words(2) };
  hull(q); cabins(q); top(q); foredeck(q); berth(q);
  q.upper.push(beam([0, SUN + .2, 125.6], [0, SUN + 6.4, 128.4], .09, WHITE, 6, .06));
  const upper = made([...q.upper, q.uf.done()], 'paint'), marks = made([q.marks.done()], 'paint'), ensign = made([cloth(4.6, 2.7, (k) => [NAVY, WHITE, TEAL][k])], 'paint');
  // One light goes on or off in each field of 3 by 3.7 m of this glass. Drawn in other units, a field is just one cabin.
  const unit: P3 = [3 / CABIN, 3.7 / FLOOR, 3 / CABIN], glass = made([q.glass.done().translate(0, -2.5, -.5).scale(...unit)], 'glass'); glass.position.set(0, 2.5, .5); glass.scale.set(1 / unit[0], 1 / unit[1], 1 / unit[2]);
  for (const m of [marks, glass]) { Object.assign(m.material, NEARER); m.castShadow = false; }
  upper.name = 'upper'; ensign.name = 'ensign'; ensign.position.set(0, SUN + 6.2, 128.4);
  return group(made([...q.paint, q.f.done()], 'paint'), upper, marks, glass, q.walls.mesh(), q.names.mesh(.2), both(lights(q.lamps, 0xffdca4)), glow(q.rooms), glow(q.pools, 0x3fd6e6), see(q.clear), ensign);
}

// ---- The fast ferry at Pier 69: a catamaran of 40 m, and the dock with its awning and its crane.
/** Outline of a cabin with a round front. */
const house = (front: number, aft: number, w: number, nose = 4): P2[] => { const r: P2[] = [[w * .5, front + nose * .1], [w * .86, front + nose * .45], [w, front + nose], [w, aft]]; return [[0, front], ...r, ...[...r].reverse().map(([x, z]): P2 => [-x, z])]; };
const GLASS = 0x2b3d49;
function catamaran() {
  const paint: Parts = [], f = new Faces(), rooms = new Faces(), one: Form = { long: 40, half: 1.7, high: 3, rake: 3.4, back: 1, run: [17, 11], sharp: [1.1, .75], tail: [.1, .04], corner: .6 };
  for (const s of sides) {
    paint.push(shell(one, [-.8, .35, .62, 1.8, 3], (i) => i < 1 ? BOOT : i < 2 ? WHITE : NAVY).translate(s * 3.9, 0, 0), prism(round(3, one).map(([x, , z]): P2 => [x + s * 3.9, z]), 2.9, 3.05, GREY));
    // Slashes of coral, white and aqua from the water up over the side.
    for (const [z, w, c] of [[3.4, 1.5, CORAL], [5.6, .7, WHITE], [7, 1.1, AQUA]]) {
      const x = (h: number, q: number) => s * (3.9 + half(q, h, one) + .05);
      f.add(c, [x(.7, z - 2.6), .7, z - 2.6], [x(.7, z - 2.6 + w), .7, z - 2.6 + w], [x(2.95, z + w), 2.95, z + w], [x(2.95, z), 2.95, z]);
      f.add(c, [s * 5.42, 3.08, z + .2], [s * 5.42, 3.08, z + w + .2], [s * 5.2, 5.68, z + w + 3.4], [s * 5.2, 5.68, z + 3.4]);
    }
    f.box(1.5, 1.7, 4.4, s * 4.2, 5.95, 13.4, NAVY).box(.9, .5, 1.2, s * 4.2, 7.65, 14.2, DARK);
    for (let z = 9; z < 17.5; z += 1.4) f.box(.05, 1.05, .05, s * 5.25, 5.95, z, WHITE);
    for (const h of [6.45, 6.98]) f.box(.05, .05, 9, s * 5.25, h, 13, WHITE);
    paint.push(ball(s * 4.8, 8.7, 6.6, .42, CORAL, 8, .7));
  }
  f.box(8, 1.22, 31, 0, 1.75, 3.5, WHITE); for (const h of [6.45, 6.98]) f.box(10.5, .05, .05, 0, h, 17.4, WHITE);
  for (let z = 9.4; z < 12.4; z += 1.4) f.box(5, .45, .5, 0, 5.95, z, 0xd9dcd6);
  const lit = (share: number, seed: number) => (i: number): [Faces, number] => [chance(i + seed) < share ? rooms : f, GLASS];
  const storey = (low: P2[], high: P2[], y0: number, y1: number, c: number, t0: number, t1: number, brim: P2[], wide: number, seed: number) => { paint.push(prism(low, y0, y1, c, high), prism(brim, y1, y1 + .22, WHITE)); band(low, high, y0, y1, t0, t1, lit(.85, seed), wide); };
  storey(house(-13, 16.6, 5.35, 6), house(-9.4, 16.6, 5.1, 6), 3, 5.7, NAVY, .42, .84, house(-10.4, 17.6, 5.4, 6), 1.7, 3);
  storey(house(-7.8, 8, 4.7, 5), house(-4.9, 8, 4.4, 5), 5.9, 8.3, WHITE, .36, .84, house(-5.8, 8.8, 4.9, 5), 1.5, 40);
  storey(house(-5, 1.6, 3.2, 2.6), house(-3.9, 1.4, 2.9, 2.4), 8.5, 10.6, WHITE, .34, .9, house(-5, 2.1, 3.4, 2.6), 1.1, 77);
  paint.push(post(0, 10.8, .2, 4.4, .16, WHITE, 6, .08), block(2.6, .12, .2, 0, 13, .2, WHITE), block(1.9, .2, .22, 0, 14, -.3, WHITE), ball(1.5, 11.5, .6, .5, WHITE, 10), prism(rect(4.4, 4.5, 0, -13.2), 2, 3, WHITE));
  rooms.box(.22, .22, .22, 0, 15.2, .2, 0xffffff);
  return group(made([...paint, f.done()], 'paint'), glow(rooms));
}
const QUAY: P2[] = [[19.5, -55], [24, -55], [24, -7.2], [-18, -7.2], [-18, -17], [14, -17], [14, -13.8], [19.5, -13.8]];
const FONT = '700 50px Arial, sans-serif', FLAG = (i: number) => -9.6 + i * 2.85;
/** Swings the flags about their poles, which lean out over the water. */
const pole = new THREE.Vector3(0, -.843, .537), turning = new THREE.Matrix4(), hung = new THREE.Matrix4();
function blow(m: THREE.InstancedMesh, time: number) {
  for (let i = 0; i < 9; i++) {
    const a = -.35 + .3 * Math.sin(time * 1.3 + i * .9) + .12 * Math.sin(time * 3.1 + i * 2.1); turning.makeRotationAxis(pole, a);
    // The cloth hangs along its pole and is blown a little longer and shorter.
    hung.makeBasis(new THREE.Vector3(1 + .05 * Math.sin(time * 2.3 + i), 0, 0), new THREE.Vector3(0, .843, -.537), new THREE.Vector3(0, .537, .843)); hung.premultiply(turning).setPosition(FLAG(i), 7.86, -18.45); m.setMatrixAt(i, hung);
  }
  m.instanceMatrix.needsUpdate = true;
}
/** The middle of the ferry is the middle of the model. East is +x, the pier with the offices lies to the north. */
function ferryDock() {
  const paint: Parts = [], lamps: Parts = [], f = new Faces(), names = new Words(6), y = 4.75, STEEL = 0x8b979c, WOOD = 0x3d322a;
  paint.push(prism(QUAY, 4.2, y, 0x8f897e)); f.wall(0x4b4137, QUAY, 3.6, 4.2, true);
  for (let x = -17; x < 24; x += 1.4) { const z = x > 14 ? -13.8 : -17; f.add(0x6f695f, [x, y + .01, z], [x + .08, y + .01, z], [x + .08, y + .01, -7.2], [x, y + .01, -7.2]); }
  for (let z = -54; z < -14; z += 1.4) f.add(0x6f695f, [19.5, y + .01, z], [24, y + .01, z], [24, y + .01, z + .08], [19.5, y + .01, z + .08]);
  // Piles below, some of them standing up along the side where the boat lies.
  for (let x = -17; x < 24; x += 4) for (const z of [-7.7, -12.4, x < 14 ? -16.6 : -13.2]) paint.push(post(x, -2.5, z, 6.6, .24, WOOD, 6));
  for (let z = -53; z < -18; z += 4.4) for (const x of [20, 23.5]) paint.push(post(x, -2.5, z, 6.6, .24, WOOD, 6));
  for (let x = -16; x < 24; x += 5.6) paint.push(post(x, -2.5, -6.85, 8.9, .27, WOOD, 7), post(x, 6.4, -6.85, .22, .3, 0xd8d5cb, 7, .16));
  for (const [x, z] of [[-20.6, -10.2], [-19.9, -10.9], [-20.6, -11.6], [-21.3, -10.9]]) paint.push(post(x, -2.5, z, 9.4, .3, WOOD, 7, .27));
  paint.push(post(-20.6, 5.6, -10.9, .5, 1.05, 0x5a6064, 10));
  const rail = (a: P2, b: P2, cloth = false) => {
    const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
    for (let i = 0; i <= n; i++) f.box(.07, 1.1, .07, mix(a[0], b[0], i / n), y, mix(a[1], b[1], i / n), STEEL);
    for (const h of [.55, 1.08]) f.wall(STEEL, [a, b], y + h, y + h + .06);
    if (cloth) f.wall(NAVY, [a, b], y + .1, y + .95);
  };
  rail([-17.8, -16.8], [14.2, -16.8], true); names.add('DAILY SAILINGS', '#f7f4ea', (u, v) => [mix(3, -6, u), y + .2 + v * .7, -16.91], 1, FONT); names.add('WHALE WATCHING', '#f7f4ea', (u, v) => [mix(13.4, 4.4, u), y + .2 + v * .7, -16.91], 1, FONT); rail([19.7, -13.6], [19.7, -54.8]); rail([23.8, -7.4], [23.8, -54.8]); rail([-17.8, -7.4], [-17.8, -16.8]);
  // The long white awning over the waiting line, a small peak at each frame, and what it says on both slopes.
  const A = -11.4, STEP = 3.82, BAYS = 8, MID = -10.9, ridge = (x: number) => 9.7 - .13 * Math.sin(((x - A) / STEP) * pi) ** 2, eave = (x: number) => 7.62 - .07 * Math.sin(((x - A) / STEP) * pi) ** 2;
  /** v: from the eave to the ridge. */
  const slope = (x: number, v: number, s: number, up = 0): P3 => [x, mix(eave(x), ridge(x), v) - .16 * Math.sin(v * pi) + up, MID + s * (2.95 * (1 - v) + up * .6)];
  for (let i = 0; i < BAYS * 4; i++) { const a = A + i * STEP / 4, b = a + STEP / 4; for (const s of sides) { for (let k = 0; k < 3; k++) f.add(0xf6f4ee, slope(a, k / 3, s), slope(b, k / 3, s), slope(b, (k + 1) / 3, s), slope(a, (k + 1) / 3, s)); f.add(0xf6f4ee, slope(a, 0, s), slope(b, 0, s), [b, eave(b) - .3, MID + s * 2.97], [a, eave(a) - .3, MID + s * 2.97]); } }
  for (const x of [A, A + BAYS * STEP]) f.add(0xe9e7e0, slope(x, 0, -1), slope(x, 1, 1), slope(x, 0, 1));
  for (let i = 0; i <= BAYS; i++) { const x = A + i * STEP; for (const s of sides) paint.push(post(x, y, MID + s * 2.75, 2.95, .07, WHITE, 6), beam(slope(x, .02, s, -.1), slope(x, .5, s, -.1), .05, WHITE, 4), beam(slope(x, .5, s, -.1), slope(x, 1, s, -.1), .05, WHITE, 4)); paint.push(beam([x, 7.62, MID - 2.8], [x, 7.62, MID + 2.8], .04, WHITE, 4)); }
  for (const s of sides) for (const [text, c, a, b] of [['FAST FERRY', '#1d4f86', -9.9, 1.6], ['TO VICTORIA', '#c93f2e', 4, 17.4]] as [string, string, number, number][]) { const [l, r] = s > 0 ? [a, b] : [7.76 - a, 7.76 - b]; names.add(text, c, (u, v) => slope(mix(l, r, u), .16 + v * .72, s, .035), 16, FONT); }
  for (let x = -9; x < 18; x += 4.4) lamps.push(block(2, .08, .16, x, 7.52, MID, 0xfff0cf));
  for (let i = 0; i < 10; i++) if (i !== 2 && i !== 6) f.box(1.7, .1, .5, -9.6 + i * 2.6, y + .38, MID + .2, 0x4f6a72).box(.1, .4, .44, -10.2 + i * 2.6, y, MID + .2, DARK).box(.1, .4, .44, -9 + i * 2.6, y, MID + .2, DARK);
  // The steel tower with the long red beam that lifts the gangway.
  const T = 16;
  for (const x of [-17, -12.8]) for (const z of [-16, -8.4]) f.box(.36, T - y, .36, x, y, z, STEEL);
  for (const h of [9, T - .4]) { for (const x of [-17, -12.8]) f.box(.26, .3, 7.6, x, h, -12.2, STEEL); for (const z of [-16, -8.4]) f.box(4.2, .3, .26, -14.9, h, z, STEEL); }
  for (const z of [-16, -8.4]) paint.push(beam([-17, 9.2, z], [-12.8, T - .5, z], .09, STEEL, 4), beam([-12.8, 9.2, z], [-17, T - .5, z], .09, STEEL, 4));
  for (const x of [-17, -12.8]) paint.push(beam([x, 9.2, -16], [x, T - .5, -8.4], .09, STEEL, 4), beam([x, y, -16], [x, 9, -8.4], .09, STEEL, 4));
  f.box(31, .75, .45, -11.4, T - 1.3, -12.2, 0xc23a2b).box(31, .1, .9, -11.4, T - .55, -12.2, 0xc23a2b).box(1.2, .7, 1, -23, T - 2.1, -12.2, 0x3b4347).box(.4, .7, .4, -23, 8.7, -12.2, 0xe9b32e);
  paint.push(beam([-23, T - 2, -12.2], [-23, 9.4, -12.2], .04, DARK, 4));
  for (const s of sides) {
    // The tall banner hangs right down to the deck.
    f.box(3.9, 9.3, .1, -14.9, 5.2, -12.2 + s * 4.1, 0xd2472f);
    for (let i = 0; i < 5; i++) for (let k = 0; k < 12; k++) { const h = (q: number) => 6.1 + i * 1.12 + Math.sin(q * 1.6 + i * .5) * .24, a = -16.7 + k * .3, b = a + .3, z = -12.2 + s * 4.18, t = .3 + .09 * i; f.add(i % 2 ? AQUA : WHITE, [a, h(a), z], [b, h(b), z], [b, h(b) + t, z], [a, h(a) + t, z]); }
    names.add('PIER 69', '#fffaf0', (u, v) => [-14.9 + s * mix(-1.7, 1.7, u), 12.3 + v * 1.9, -12.2 + s * 4.2]);
  }
  // A row of flags leans out over the rail in front of the awning.
  const flag = made([cloth(1.9, 1.35, (k) => [0xffffff, 0xb8b8b8, 0xffffff][k], .13)], 'paint'), flags = new THREE.InstancedMesh(flag.geometry, flag.material, 9); flags.name = 'flags'; flags.userData.flood = flag.userData.flood; flags.castShadow = true; flags.frustumCulled = false;
  for (let i = 0; i < 9; i++) { const x = FLAG(i); paint.push(beam([x, y + .5, -16.78], [x, y + 3.2, -18.5], .035, WHITE, 5), ball(x, y + 3.25, -18.53, .07, 0xe9b32e, 6)); flags.setColorAt(i, new THREE.Color([0xd2472f, 0x3b8fc4, 0xf4f1e8, 0x2f7f74, 0xe9b32e][i % 5])); }
  blow(flags, 0);
  // Two gangways, the hut with the tickets, trolleys full of bags, lamps.
  for (const x of [-5.6, 5.9]) gangway(paint, f, [x, y + .06, -8], [x, 6, -4.6], 1.7);
  f.box(3, 2.7, 3.4, 21.6, y, -20, TEAL).box(3.8, .25, 4.2, 21.6, y + 2.7, -20, WHITE); for (const s of sides) f.box(.06, 1.1, 2.4, 21.6 + s * 1.52, y + 1.1, -20, 0xd8e2e2);
  names.add('TICKETS', '#fffaf1', (u, v) => [21.6 + mix(-1.2, 1.2, 1 - u), y + 2.2 + v * .42, -21.74]);
  for (const [x, z] of [[17, -11], [21.7, -26], [21.7, -29]]) { f.box(1.2, .2, 2, x, y + .3, z, 0x4a5257); for (let i = 0; i < 6; i++) f.box(.5, .35 + .3 * chance(i + x), .55, x - .3 + (i % 2) * .6, y + .5, z - .65 + Math.floor(i / 2) * .65, [NAVY, 0xb5432f, 0x2f7f74, DARK, 0xcaa15a, 0x7a4a7c][i]); }
  for (const [x, z] of [[-17.4, -12], [16.4, -8], [23.6, -20], [23.6, -34], [23.6, -48]]) { paint.push(post(x, y, z, 4.6, .07, STEEL, 5)); lamps.push(block(.5, .16, .5, x, y + 4.7, z, 0xfff0cf)); }
  const boat = catamaran(); boat.position.set(-3, 0, 0); boat.rotation.set(0, pi / 2, 0, 'YXZ');
  return group(made([...paint, f.done()], 'paint'), names.mesh(), both(lights(lamps, 0xffdca4)), boat, flags);
}

// ---- A harbour tug of 30 m, all tyres and engine.
function tug() {
  const paint: Parts = [], f = new Faces(), rooms = new Faces(), o: Form = { long: 30, half: 5.4, high: 2.9, rake: 1.8, back: .8, run: [9, 6.5], sharp: [.8, .52], tail: [.3, .16], corner: 2.6 }, up = (z: number) => 1.5 * clamp(-z / 15) ** 2, CREAM = 0xf2ead6, BUFF = 0xd9a24a;
  paint.push(shell(o, [-.9, .45, .7, 1.8, 2.9], (i) => i < 1 ? BOOT : i < 2 ? WHITE : NAVY, 1.5), prism(floor(1.9, 1.5, o), 2, 2.3, 0x8a5140));
  const edge = round(2.9, o), bend = (s: number, z: number) => new THREE.Vector3(s * (half(z, 2.9, o) + .12), 2.5 + up(z), z - .12), zs = [-8.6, -10, -11.5, -12.9, -14, -14.7];
  // A thick roll around the bow, with the straps that hold it.
  const roll = new THREE.CatmullRomCurve3([...zs.map((z) => bend(-1, z)), new THREE.Vector3(0, 4.02, -15.15), ...[...zs].reverse().map((z) => bend(1, z))]);
  paint.push(dye(new THREE.TubeGeometry(roll, 40, .55, 9), 0x1d1f21)); for (const t of [.002, .998]) { const p = roll.getPoint(t); paint.push(ball(p.x, p.y, p.z, .55, 0x1d1f21, 9)); }
  for (let i = 1; i < 14; i++) { const p = roll.getPoint(i / 14), d = roll.getTangent(i / 14).multiplyScalar(.07); paint.push(beam([p.x - d.x, p.y - d.y, p.z - d.z], [p.x + d.x, p.y + d.y, p.z + d.z], .575, 0x3a3e40, 9)); }
  for (let i = 0; i < edge.length; i++) { const a = edge[i], b = edge[(i + 1) % edge.length], q = (p: P3, y: number): P3 => [p[0] * 1.035, y + up(p[2]), p[2] * 1.012]; f.add(BLACK, q(a, 2.2), q(b, 2.2), q(b, 2.75), q(a, 2.75)).add(BLACK, q(a, 2.75), q(b, 2.75), [b[0], 2.8 + up(b[2]), b[2]], [a[0], 2.8 + up(a[2]), a[2]]); }
  for (const s of sides) {
    // Tyres along the sides.
    for (const z of [-6.4, -4, -1.6, .8, 3.2, 5.6, 8, 10.4]) paint.push(dye(new THREE.TorusGeometry(.52, .2, 5, 11).rotateY(pi / 2).translate(s * (half(z, 2, o) + .24), 1.75, z), 0x1b1c1e));
    // Funnels, a ring to throw, a raft in its barrel, the rail on the roof.
    paint.push(beam([s * 2.3, 5, 4.2], [s * 2.6, 9.2, 5.6], .55, BUFF, 9, .5), beam([s * 2.58, 8.7, 5.45], [s * 2.66, 9.9, 5.85], .56, DARK, 9), dye(new THREE.TorusGeometry(.4, .11, 5, 12).rotateY(pi / 2).translate(s * 3.36, 4, 2.6), CORAL), dye(rod(.34, .34, 1.3, 0, -.65, 0, 8).rotateX(pi / 2).translate(s * 2.2, 5.6, 2), WHITE));
    for (let z = -2; z < 4.6; z += 1.3) f.box(.05, 1, .05, s * 3.2, 5.15, z, WHITE);
    f.box(.06, .06, 6.4, s * 3.2, 6.1, 1.2, WHITE).box(.06, .05, 6.4, s * 3.2, 5.65, 1.2, WHITE);
    for (const z of [11.6, -11.8]) paint.push(post(s * 2.4, 2.3, z, 1.1 + up(z) * .6, .2, DARK, 7));
  }
  const lit = (i: number): [Faces, number] => [chance(i + 9) < .7 ? rooms : f, GLASS], a = house(-7, 5.4, 3.35, 3), b = house(-6.8, 5.4, 3.25, 3), c = house(-5.6, 1.2, 2.7, 2.2), d = house(-5.4, 1, 2.5, 2), e = house(-5.9, 1.4, 2.95, 2.3);
  paint.push(prism(a, 2.3, 5, CREAM, b), prism(house(-7.2, 5.9, 3.5, 3), 5, 5.15, WHITE), prism(c, 5.15, 6.2, CREAM, d), prism(d, 6.2, 8.4, CREAM, e), prism(house(-6.4, 1.9, 3.2, 2.5), 8.4, 8.65, CORAL)); f.wall(CORAL, house(-7.03, 5.43, 3.37, 3), 2.9, 3.15, true);
  band(a, b, 2.3, 5, .52, .8, lit, 2.1); band(d, e, 6.2, 8.4, .24, .92, lit, 1.05);
  paint.push(post(0, 8.6, -1.6, 5.6, .15, WHITE, 6, .08), block(2.6, .12, .14, 0, 11.4, -1.6, WHITE), block(1.8, .2, .22, 0, 12.4, -2, WHITE), post(1.6, 8.6, -4, 1.2, .16, CORAL, 6), beam([1.6, 9.7, -4], [1.6, 10.2, -5.4], .13, CORAL, 6), ball(-1.5, 9.2, 0, .42, WHITE, 8));
  // Winches with their rope, the towing post at the stern, lines to the quay.
  for (const [z, w] of [[-9.6, 2.6], [8, 2.2]]) { paint.push(dye(rod(.85, .85, w, 0, -w / 2, 0, 12).rotateZ(pi / 2).translate(0, 3.5, z), 0xc9b98a)); for (const s of sides) paint.push(dye(rod(1.2, 1.2, .16, 0, -.08, 0, 14).rotateZ(pi / 2).translate(s * w / 2, 3.5, z), CORAL)); f.box(w + 1.2, .9, 1.3, 0, 2.3, z, DARK); }
  paint.push(post(-.7, 2.3, 11, 1.7, .22, BUFF, 7), post(.7, 2.3, 11, 1.7, .22, BUFF, 7), dye(rod(.17, .17, 2.4, 0, -1.2, 0, 7).rotateZ(pi / 2).translate(0, 3.7, 11), BUFF), ...rope([0, 3.9, -10.4], [0, 4.6, -14.6], -.05, .07, 2));
  // The bow line runs over the fender, all of them to bollards on the quay that do not rock with the boat.
  const shore: Parts = [], over = (z: number, h: number): P3 => [half(z, 2.9, o) + .1, h + up(z), z];
  for (const [z, ...way] of [[-15.4, [2.4, 3.9, -11.8], over(-10.8, 3.2)], [4.6, over(-4, 3), over(-3.4, 2.95)], [15.6, [2.4, 3.2, 11.6], over(11.2, 2.98)]] as [number, P3, P3][]) {
    const g = mix(4.05, 3.9, clamp((z + 16) / 32)); shore.push(beam(way[0], way[1], .055, 0xd8d0b8, 5), ...rope(way[1], [8.1, g + .55, z], .18, .055, 6), post(8.1, g - .5, z, 1.1, .2, DARK, 9), post(8.1, g + .6, z, .16, .34, DARK, 9, .3), dye(new THREE.TorusGeometry(.26, .06, 5, 10).rotateX(pi / 2).translate(8.1, g + .5, z), 0xd8d0b8));
  }
  for (const z of [0, -.8]) rooms.box(.24, .24, .24, z, z ? 11.6 : 14.2, -1.6, 0xffffff);
  rooms.box(1, .12, .2, 0, 8.2, 1.62, 0xfff0cf);
  return group(group(made([...paint, f.done()], 'paint'), glow(rooms)), made(shore, 'paint'));
}

// ---- A container ship at anchor, 272 m long.
const CHAIN = 0x33393c, PAINTS = [0x8a3a2a, 0x2c5378, 0x9a9c96, 0x3d6a4c, 0xb8672c, 0x64323a, 0xa8a294, 0x27475a, 0xc9c5b8, 0x8a3a2a, 0x2f6f8a];
function boxship() {
  const paint: Parts = [], f = new Faces(), rooms = new Faces(), names = new Words(1), D = 14, o: Form = { long: 272, half: 20, high: D, rake: 9, back: 5, run: [66, 44], sharp: [1.1, .74], tail: [.3, .06], corner: 4 }, HULL = 0x1e4a3e;
  paint.push(shell(o, [-1.2, 2.7, 3.05, 7, 10.5, D + 1.1], (i) => i < 1 ? BOOT : i < 2 ? WHITE : HULL, 2.4), prism(floor(D - .8, 2.4, o), D - .4, D, 0x7c4a3c));
  // Boxes in rows, up to 15 across. Only faces that somebody can see are drawn.
  const W = 2.55, H = 2.6, L = 12.3; let last: number[] = [];
  for (let b = 0; b < 17; b++) {
    const z = -110 + b * 14; if (z > 36 && z < 66) { last = []; continue; }
    const across = b === 0 ? 9 : b === 1 ? 13 : 15, base = D + 1.9, most = b < 2 ? 4 : z > 66 ? 5 : 6, high = Array.from({ length: across }, (_, i) => Math.max(1, most - Math.floor(chance(b * 20 + Math.floor(i / 3)) * 3)));
    f.box(across * W + .4, 1.8, L + .6, 0, D, z, 0x5b4038);
    for (let i = 0; i < across; i++) {
      const x = (i - across / 2) * W + .05, e = x + W - .1, z0 = z - L / 2, z1 = z + L / 2;
      for (let t = 0; t < high[i]; t++) {
        const c = PAINTS[Math.floor(chance(b * 300 + i * 11 + t * 3.3) * PAINTS.length)], y0 = base + t * H, y1 = y0 + H - .06;
        if (t === high[i] - 1) f.add(c, [x, y1, z0], [e, y1, z0], [e, y1, z1], [x, y1, z1]);
        if (t >= (high[i - 1] ?? 0)) f.add(c, [x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]);
        if (t >= (high[i + 1] ?? 0)) f.add(c, [e, y0, z0], [e, y0, z1], [e, y1, z1], [e, y1, z0]);
        if (t >= (last[i] ?? 0) - 1) f.add(c, [x, y0, z0], [e, y0, z0], [e, y1, z0], [x, y1, z0]);
        if (t >= high[i] - 2 || z > 24) f.add(c, [x, y0, z1], [e, y0, z1], [e, y1, z1], [x, y1, z1]);
      }
    }
    last = high;
    // Steel racks between the rows, for those who lash the boxes down.
    if (b > 1) { for (const x of [-18.6, -9.3, 0, 9.3, 18.6]) f.box(.4, 7.2, .5, x, D, z + 7, 0x9ba1a0); for (const y of [4.4, 7]) f.box(37.6, .25, .8, 0, D + y, z + 7, 0x9ba1a0); }
  }
  // The house with the bridge on top, its wings as wide as the ship, and the funnel behind.
  const w = rect(33, 12, 0, 50), low = rect(41, 8, 0, 48.6), high = rect(41.6, 9, 0, 48.4), Y = 45, lit = (seed: number, share: number) => (i: number): [Faces, number] => [chance(i * 3 + seed) < share ? rooms : f, GLASS];
  paint.push(prism(w, D, Y, WHITE), prism(low, Y, Y + 3.2, WHITE, high), prism(rect(42.6, 10, 0, 48.6), Y + 3.2, Y + 3.7, WHITE)); band(low, high, Y, Y + 3.2, .42, .86, lit(5, .12), 1.9);
  for (let i = 0; i < 9; i++) { const y = D + 3.2 + i * 3.1; f.wall(0xd2d3cd, rect(33.3, 12.3, 0, 50), y - .5, y - .3, true); band(w, w, y, y + 1.4, 0, 1, lit(i * 50, .5), 3.1); }
  for (const s of sides) { paint.push(lifeboat().scale(.8, .9, .7).translate(s * 18.4, D + 12, 50)); f.box(.4, 5, .5, s * 18, D + 9, 45, WHITE).box(.4, 5, .5, s * 18, D + 9, 55, WHITE).box(4, .3, 12, s * 18, D + 8.8, 50, WHITE); }
  paint.push(prism(rect(10, 8, 0, 61.5), D, Y - 6, HULL, rect(9, 7, 0, 61.5)), prism(rect(9.4, 7.4, 0, 61.5), Y - 9.4, Y - 7.6, WHITE), prism(rect(1.8, 2.6, 0, 49), Y + 3.7, Y + 11, WHITE, rect(.8, 1, 0, 49)), post(0, Y + 11, 49, 5, .2, WHITE, 6, .08), block(6, .3, .5, 0, Y + 7.6, 48.2, WHITE), block(4, .3, .3, 0, Y + 9.4, 48, WHITE), ball(5, Y + 5, 50, 1, WHITE, 10));
  for (const x of [-2.6, 0, 2.6]) paint.push(post(x, Y - 6, 61.5, 3, .55, DARK, 7));
  // Bow: a breakwater, a mast, a winch and the chain down to the anchor.
  f.box(20.5, 2.7, .5, 0, D + 1.5, -120.6, WHITE); paint.push(post(0, D, -128, 11, .4, WHITE, 6, .2), dye(rod(.8, .8, 3.4, 0, -1.7, 0, 9).rotateZ(pi / 2).translate(0, D + 2.7, -124.4), 0x4b5557));
  /** On the plates of the bow, whose deck rises. */
  const on = (s: number, z: number, y: number, off: number): P3 => [s * (half(z, y, o) + off), y + 2.4 * clamp(y / D) * clamp(-z / 136) ** 2, z];
  for (const s of sides) f.add(0x14201d, ...([[-1.3, -.5], [-.7, 1], [.7, 1], [1.3, -.5], [.8, -1.2], [-.8, -1.2]] as P2[]).map(([a, b]) => on(s, -119 + a, 9.4 + b, .1)));
  // One anchor is up, the other one lies on the ground: its chain falls steeply from the hawse.
  paint.push(beam(on(1, -119, 9.6, .35), on(1, -119, 6.6, .6), .3, CHAIN, 6), beam(on(1, -119, 6.5, .6), on(1, -120.9, 7.7, .6), .34, CHAIN, 6, .1), beam(on(1, -119, 6.5, .6), on(1, -117.1, 7.7, .6), .34, CHAIN, 6, .1));
  const from = on(-1, -119, 9.1, .12), to: P3 = [from[0] - 2.4, -1.6, -123.5], n = 26, link = (i: number): P3 => { const t = i / n; return [mix(from[0], to[0], t), mix(from[1], to[1], t) - 1.2 * t * (1 - t), mix(from[2], to[2], t)]; };
  for (let i = 0; i < n; i++) paint.push(beam(link(i), link(i + 1.25), i % 2 ? .2 : .11, CHAIN, 4));
  for (const s of sides) names.add('NORTH CASCADE', '#f3f1ea', (u, v) => { const z = s > 0 ? mix(34, -62, u) : mix(-62, 34, u), y = 5.4 + v * 5.6; return [s * (half(z, y, o) + .12), y, z]; }, 8, '700 50px Arial, sans-serif');
  names.add('NORTH CASCADE', '#f3f1ea', (u, v) => [mix(-9, 9, u), 9.4 + v * 1.8, 136.1]);
  for (const s of sides) for (const z of [-104, -62, -20, 22, 72, 100]) rooms.box(1.6, 1, 1.6, s * 18.6, D + 8, z + 7, 0xfff4dc);
  rooms.box(1.4, 1.4, 1.4, 0, Y + 16, 49, 0xffffff).box(1.4, 1.4, 1.4, 0, D + 11.2, -128, 0xffffff); for (const x of [-12, 0, 12]) rooms.box(1.8, .5, .4, x, Y - .8, 43.7, 0xfff4dc).box(1.8, .5, .4, x, Y - .8, 56.3, 0xfff4dc);
  return group(made([...paint, f.done()], 'paint'), names.mesh(), glow(rooms));
}

/** Lamps shine, rooms and signs glow, and some light from the quay falls on the lower walls. The open decks have their own. */
function dusk(o: THREE.Object3D, night: number, power = .07, high = 14) {
  if (o.userData.night === night) return;
  o.userData.night = night; shine(o, night, 2.6); flood(o, night, 0xffd9a8, power, high);
  const upper = o.getObjectByName('upper'); if (upper) flood(upper, night, 0xffe3b8, .34, 1e4);
  o.traverse((m) => { const k = m.userData.room ? .85 : (m.userData.sign as number) ?? 0; if (k) ((m as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = night * k; });
}

/** Who stays in one place, in the frame of the model: x and z, the bearing they look to, what they do in turn. */
type Stay = [x: number, z: number, look: number, ways: Doing[]];
interface One { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number }
const met = new WeakMap<THREE.Object3D, World>();
/** They are drawn with everybody else in the city, and nobody rides through them. look: how the model is turned, deck: metres above the water, or they stand on the ground. */
const visitors = (look: number, stays: Stay[], deck?: number): NonNullable<Landmark['visit']> => (o, _time, _night, _x, _z, world) => {
  if (met.get(o) === world) return false;
  met.set(o, world); const mine: World['bystanders'][number] = { x: o.position.x, z: o.position.z, bodies: [] }, rad = pi / 180, c = Math.cos(look * rad), s = Math.sin(look * rad); let all: One[] = []; world.bystanders.push(mine);
  mine.show = (dt, { crowd, chill }, me) => {
    mine.bodies.length = 0; mine.x = me.x; mine.z = me.z; if (!crowd.cast.length || !o.visible) return;
    if (!all.length) all = stays.map((stay, i) => { const act = new Act(hash(i, 11)); act.to(stay[3][0], hash(i, 12)); return { stay, dress: unlike([], crowd.cast, chill), act, next: 3 + 9 * hash(i, 13), look: 0, aim: 0 }; });
    for (const q of all) {
      const [x, z, to, ways] = q.stay, u = o.position.x + x * c - z * s, v = o.position.z + x * s + z * c, away = Math.hypot(u - me.x, v - me.z); if (away > 130) continue;
      q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(ways[Math.floor(Math.random() * ways.length)]); q.aim = (Math.random() - .5) * 1.3; }
      q.look += Math.min(2, Math.max(-2, (q.aim - q.look) * 3)) * Math.min(dt, .1);
      if (away < 6) mine.bodies.push(u, v, .26); crowd.put(q.dress, q.act, u, deck === undefined ? world.land(u, v) + .06 : o.position.y + deck, v, (to + look) * rad, away, q.look, HOLDS[q.act.doing] ?? 0);
    }
  };
  return false;
};
/** A few who talk in a ring. */
const ring = (x: number, z: number, n: number, r = .62): Stay[] => Array.from({ length: n }, (_, i): Stay => { const a = (i / n) * 360 + x * 40; return [x + Math.sin(a * pi / 180) * r, z - Math.cos(a * pi / 180) * r, a + 180, i % 2 ? ['standL', 'talk', 'clasp'] : ['talk', 'standR', 'hip']]; });
const APRON: Stay[] = [...ring(33.4, 49.2, 3), [30.8, 56.6, 250, ['read', 'standL']], [31.2, 62, 270, ['hip', 'clasp', 'standR']], ...ring(32.6, 69, 2, .5), [28.6, -10.4, 270, ['read', 'hip']], [29.4, -15.6, 300, ['clasp', 'standL']], ...ring(34.6, -30, 3), ...ring(31.8, -62, 2, .5), [35.4, 22, 275, ['snap', 'standL']], [36.4, 23, 268, ['standR', 'pockets']], [33.2, 92, 290, ['snap', 'hip']], [34.4, 92.6, 300, ['straps', 'standL']]];
const DOCK: Stay[] = [...ring(-9.2, -11.4, 3), [-6.2, -9.4, 170, ['straps', 'standL']], [-5.2, -9.6, 190, ['standR', 'read']], [-4.4, -10.6, 200, ['talk', 'standL']], ...ring(-1, -12.2, 2, .5), [1.8, -12.6, 180, ['pockets', 'standR']], [4.6, -9.3, 200, ['standL', 'straps']], [6, -9.4, 170, ['read', 'standR']], [7.2, -10.4, 160, ['clasp', 'talk']], ...ring(10.4, -11.8, 3), [16, -9.4, 220, ['drink', 'standL']], [9, -16, 0, ['snap', 'standR']], [-2.6, -16, 350, ['standL', 'hip']], [21.2, -22.9, 180, ['standL', 'read']], [21.9, -24, 175, ['standR', 'straps']]];

export const CRUISE_PIER: Landmark[] = [
  { name: 'Cruise ship at Pier 66', lat: 47.611075, lon: -122.350574, look: 311.3, near: 6000, build: cruiser, visit: visitors(311.3, APRON),
    // The hull, the ramps to its stores, the crates on the quay and the legs of the two bridges.
    body: [round(10).map(([x, , z]): P2 => [x, z]), ...DOORS.map((z) => rect(6.4, 3.6, 23.5, z)), rect(3.6, 21.6, 28.1, 62.8), ...[27.2, 38.8].flatMap((x) => [-56, -34].map((z) => rect(0.9, 5.9, x, z)))],
    move(o, time, night) { dusk(o, night); const e = o.getObjectByName('ensign')!; e.rotation.y = -.5 + .22 * Math.sin(time * .9) + .06 * Math.sin(time * 2.7); e.scale.x = 1 + .04 * Math.sin(time * 1.9); } },
  { name: 'Fast ferry dock at Pier 69', lat: 47.613076, lon: -122.353345, look: 0, build: ferryDock, body: [QUAY], visit: visitors(0, DOCK, 4.77),
    // The boat rocks between its ropes.
    move(o, time, night) { dusk(o, night, .18, 12); blow(o.children[4] as THREE.InstancedMesh, time); const b = o.children[3]; b.position.y = .07 * Math.sin(time * .8); b.rotation.x = .006 * Math.sin(time * .62); b.rotation.z = .014 * Math.sin(time * .9 + 1); } },
  { name: 'Tug between Pier 66 and Pier 67', lat: 47.612064, lon: -122.350867, look: 90, build: tug,
    move(o, time, night) { dusk(o, night); const b = o.children[0]; b.position.y = .08 * Math.sin(time * 1.05); b.rotation.x = .012 * Math.sin(time * .8 + 2); b.rotation.z = .02 * Math.sin(time * 1.1); } },
  { name: 'Container ship at anchor in Elliott Bay', lat: 47.6152, lon: -122.3712, look: 208, near: 5000, build: boxship, move: (o, _time, night) => dusk(o, night, .2, 46) },
];
