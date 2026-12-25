import * as THREE from 'three';
import { originAt, toLocal } from '../../shared/geo';
import type { Landmark } from '../index';
import { flood, lathe, lights, made, ngon, type P2, type P3, prism, rect, shine } from '../kit';

// Discovery Park: the lighthouse at West Point and, up on the bluff, what is left of Fort Lawton.
// Footprints are from OpenStreetMap, the shapes of the houses from the pictures and drawings of the Historic American Buildings Survey.

/** Everything painted, shingles, dark panes, panes with light behind them, lamps, and the light that lamps throw on what is around them. */
type Stuff = 'wall' | 'shingle' | 'glass' | 'lit' | 'lamp' | 'glow';
/** How many times larger a mesh is than its geometry, and where its middle lies there. The kit lights glass by cells of 3 by 3.7 m, which would cut through windows:
 * a thousand times smaller, all panes lie in one cell, a dark one or a lit one. The boards of the kit, a little larger, make shingles. */
const DRAWN: Partial<Record<Stuff, [number, number, number]>> = { shingle: [1.7, 0, 0], glass: [1000, 1.5, 1.85], lit: [1000, 1.5, 5.55] };
interface Pile { pos: number[]; nor: number[]; col: number[]; runs: number[] }
type RGB = [number, number, number];
const tau = Math.PI * 2, sides = [-1, 1], rad = Math.PI / 180;
// The low sun of the game is orange and pales what it shines on, so all of these are cooler and stronger than they shall look.
const yellow = 0xd6c562, cream = 0xe6e5dc, white = 0xe2e3df, stone = 0x868680, slate = 0x4d5960, iron = 0x14191d, brick = 0x5c2418, pane = 0x4a5a62, sage = 0x1a312b, dark = 0x0f1e1d, red = 0x5a0e0d;

/** Walls, roofs, panes and lamps of several buildings, one mesh for each stuff. Every building has a foot of its own, so that it can stand on its own piece of ground. */
class Site {
  private piles = {} as Record<Stuff, Pile>; private tones = new Map<number, RGB>(); private f = { x: 0, z: 0, c: 1, s: 0 };
  readonly feet: P2[] = [];
  wall = yellow; trim = cream; roof = slate; /** The share of windows with light at night. */ home = .5; /** Where the light on a wall lies: in front of pale trim, but behind dark trim, which stays dark. */ skin = -.16;

  /** Draws in a frame of its own: moved to x, z and turned the way landmarks are, with the front to -z. */
  at(x: number, z: number, look: number, draw: () => void) {
    const o = this.f, c = Math.cos(look * rad), s = Math.sin(look * rad);
    this.f = { x: o.x + x * o.c - z * o.s, z: o.z + x * o.s + z * o.c, c: o.c * c - o.s * s, s: o.s * c + o.c * s };
    draw(); this.f = o;
  }
  building([x, z]: P2, look: number, draw: () => void) {
    const from = Object.fromEntries(Object.entries(this.piles).map(([k, p]) => [k, p.pos.length / 3]));
    this.at(x, z, look, draw);
    for (const [k, p] of Object.entries(this.piles)) if (p.pos.length / 3 > (from[k] ?? 0)) p.runs.push(from[k] ?? 0, p.pos.length / 3, this.feet.length);
    this.feet.push([x, z]);
  }
  private pile(w: Stuff) { return (this.piles[w] ??= { pos: [], nor: [], col: [], runs: [] }); }
  private tone(c: number, k: number): RGB { const id = c * 128 + Math.round(k * 100); let t = this.tones.get(id); if (!t) { const q = new THREE.Color(c); this.tones.set(id, t = [q.r * k, q.g * k, q.b * k]); } return t; }
  /** A flat face through its corners in order. The first two may have another shade than the rest: k, and k2 for the others. */
  face(w: Stuff, q: P3[], colour: number, k = 1, k2 = k) {
    const p = this.pile(w), { x, z, c, s } = this.f, at = q.map(([u, y, v]): P3 => [x + u * c - v * s, y, z + u * s + v * c]), [a, b, d] = at, e = at[3] ?? d;
    const ux = d[0] - a[0], uy = d[1] - a[1], uz = d[2] - a[2], vx = e[0] - b[0], vy = e[1] - b[1], vz = e[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    // Roofs that are not steep get their shingles in level rows only if they pass for steep.
    if (w === 'shingle' && Math.abs(ny) > .79 && Math.abs(ny) < .93) { const r = .613 / Math.hypot(nx, nz); nx *= r; nz *= r; ny = Math.sign(ny) * .79; }
    const low = this.tone(colour, k), high = this.tone(colour, k2);
    for (let i = 2; i < at.length; i++) for (const j of [0, i - 1, i]) { p.pos.push(...at[j]); p.nor.push(nx, ny, nz); p.col.push(...(j < 2 ? low : high)); }
  }
  /** A box between two corners. Without `back` its side towards +z is left open, and without `top` and `low` those. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, colour: number, back = true, w: Stuff = 'wall', top = true, low = top) {
    const a: P3 = [x0, y0, z0], b: P3 = [x1, y0, z0], c: P3 = [x1, y1, z0], d: P3 = [x0, y1, z0], e: P3 = [x0, y0, z1], f: P3 = [x1, y0, z1], g: P3 = [x1, y1, z1], h: P3 = [x0, y1, z1];
    for (const q of [[b, a, d, c], [a, e, h, d], [f, b, c, g], ...(top ? [[d, h, g, c]] : []), ...(low ? [[a, b, f, e]] : []), ...(back ? [[e, f, g, h]] : [])]) this.face(w, q, colour);
  }
  /** A piece that is wider or narrower at the top than below, on a wall: b and t are the half widths. */
  wedge(u: number, b: number, t: number, y0: number, y1: number, z: number, colour: number) {
    const q: P2[] = [[u + b, y0], [u - b, y0], [u - t, y1], [u + t, y1]]; this.face('wall', q.map(([x, y]) => [x, y, z]), colour);
    q.forEach(([x, y], i) => { const [v, w] = q[(i + 1) % 4]; this.face('wall', [[v, w, z], [x, y, z], [x, y, 0], [v, w, 0]], colour); });
  }
  /** Takes over a part made with the kit. */
  take(w: Stuff, g: THREE.BufferGeometry) {
    const p = this.pile(w), { x, z, c, s } = this.f, q = g.index ? g.toNonIndexed() : g, a = q.attributes;
    for (let i = 0; i < a.position.count; i++) {
      const u = a.position.getX(i), v = a.position.getZ(i), m = a.normal.getX(i), n = a.normal.getZ(i);
      p.pos.push(x + u * c - v * s, a.position.getY(i), z + u * s + v * c); p.nor.push(m * c - n * s, a.normal.getY(i), m * s + n * c); p.col.push(a.color.getX(i), a.color.getY(i), a.color.getZ(i));
    }
  }
  /** A thin beam with three sides. */
  beam(a: P3, b: P3, r: number, colour: number) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(), v = d.clone().cross(u);
    const at = (p: P3, i: number): P3 => { const c = Math.cos(i * tau / 3) * r, s = Math.sin(i * tau / 3) * r; return [p[0] + u.x * c + v.x * s, p[1] + u.y * c + v.y * s, p[2] + u.z * c + v.z * s]; };
    for (let i = 0; i < 3; i++) this.face('wall', [at(a, i), at(a, i + 1), at(b, i + 1), at(b, i)], colour);
  }
  /** A round post. */
  post(x: number, z: number, y0: number, y1: number, r0: number, colour: number, r1 = r0, n = 8) {
    const p = (y: number, r: number, i: number): P3 => [x + Math.cos(i * tau / n) * r, y, z + Math.sin(i * tau / n) * r];
    for (let i = 0; i < n; i++) this.face('wall', [p(y0, r0, i + 1), p(y0, r0, i), p(y1, r1, i), p(y1, r1, i + 1)], colour);
  }

  // Everything from here to `sash` is drawn on a wall: u runs along it, the outside is towards -z.

  /** Lapped boards, each a little darker where the next one covers it. Above y1 the wall runs up to a gable. */
  boards(len: number, y0: number, y1: number, peak = 0, colour = this.wall, step = .22) {
    const up = (from: number, to: number, wide: (y: number) => number) => {
      const n = Math.max(1, Math.round((to - from) / step));
      for (let i = 0; i < n; i++) { const a = from + ((to - from) * i) / n, b = from + ((to - from) * (i + 1)) / n, p = wide(a), q = wide(b); this.face('wall', [[p, a, -.03], [-p, a, -.03], [-q, b + .04, 0], [q, b + .04, 0]], colour, 1, .6); }
    };
    up(y0, y1, () => len / 2); if (peak > y1) up(y1, peak, (y) => (len / 2) * (peak - y) / (peak - y1));
    for (const s of sides) this.box(s * len / 2 - .09, s * len / 2 + .09, y0, y1, -.07, 0, this.trim, false, 'wall', false);
  }
  /** A pane. Behind the windows of one floor lie rooms, 2.5 m wide, and each of them is lit or dark as a whole. */
  pane(q: P3[]) {
    const h = Math.sin(this.f.x * 12.9 + this.f.z * 78.2 + Math.round((q[0][0] + q[1][0]) / 5) * 37.7 + Math.round(q[0][1] / 3) * 9.1) * 43758.5;
    this.face(h - Math.floor(h) < this.home ? 'lit' : 'glass', q, pane);
  }
  /** A window with two sashes. bars: panes side by side in each sash. */
  sash(u: number, y: number, w = .9, h = 1.75, bars = 2, dark = this.trim) {
    this.box(u - w / 2 - .12, u + w / 2 + .12, y, y + h + .14, -.08, 0, this.trim, false, 'wall', false);
    this.box(u - w / 2 - .19, u + w / 2 + .19, y - .09, y, -.17, 0, this.trim, false);
    this.box(u - w / 2 - .17, u + w / 2 + .17, y + h + .14, y + h + .21, -.15, 0, this.trim, false, 'wall', false, true);
    this.pane([[u + w / 2, y + .05, -.09], [u - w / 2, y + .05, -.09], [u - w / 2, y + h, -.09], [u + w / 2, y + h, -.09]]);
    this.face('wall', [[u + w / 2, y + h / 2 - .035, -.11], [u - w / 2, y + h / 2 - .035, -.11], [u - w / 2, y + h / 2 + .035, -.11], [u + w / 2, y + h / 2 + .035, -.11]], dark);
    for (let i = 1; i < bars; i++) { const x = u - w / 2 + (w * i) / bars; this.face('wall', [[x + .022, y, -.105], [x - .022, y, -.105], [x - .022, y + h, -.105], [x + .022, y + h, -.105]], dark); }
  }
  /** A window with a round top. */
  arch(u: number, y: number, w: number, h: number) {
    const all = (r: number, z: number): P3[] => [[u + r, y, z], [u - r, y, z], ...[6, 5, 4, 3, 2, 1, 0].map((i): P3 => [u + Math.cos(i * tau / 12) * r, y + h + Math.sin(i * tau / 12) * r, z])];
    this.face('wall', all(w / 2 + .13, -.075), this.trim); this.pane(all(w / 2, -.09));
    this.box(u - w / 2 - .2, u + w / 2 + .2, y - .1, y, -.17, 0, this.trim, false);
    this.box(u - w / 2, u + w / 2, y + h * .55, y + h * .55 + .06, -.12, -.09, this.trim, false);
  }
  /** A round window, or an oval one. */
  round(u: number, y: number, r: number, flat = 1) {
    this.take('wall', lathe([[r - .01, -.14], [r + .2, -.14], [r + .2, 0]], cream, 14).scale(1, 1, flat).rotateX(tau / 4).translate(u, y, 0));
    this.pane(Array.from({ length: 14 }, (_, i): P3 => [u - Math.sin(i * tau / 14) * r, y - Math.cos(i * tau / 14) * r * flat, -.12]));
  }
  /** The window all these houses have in their gable: a round one between two small ones. */
  triple(y: number, k = 1) { for (const s of sides) this.sash(s * .85 * k, y, .55 * k, .85 * k, 1); this.arch(0, y, .7 * k, .95 * k); }
  door(u: number, y: number, w = 1, h = 2.15, colour = 0x4b3425, light = true) {
    this.box(u - w / 2 - .14, u + w / 2 + .14, y, y + h + .16, -.07, 0, this.trim, false); this.box(u - w / 2, u + w / 2, y, y + h, -.1, -.07, colour, false);
    if (light) this.pane([[u + w * .33, y + h * .5, -.11], [u - w * .33, y + h * .5, -.11], [u - w * .33, y + h * .9, -.11], [u + w * .33, y + h * .9, -.11]]);
  }

  /** A pitched roof with its ridge along x: wall to wall len and span, eave where the wall meets it. The covers are slate, the edges are painted. */
  pitched(len: number, span: number, eave: number, ridge: number, over = .5, colour = this.roof, what: Stuff = 'shingle', edge = this.trim) {
    const h = span / 2 + over, k = (ridge - eave) / (span / 2), low = eave - over * k, l = len / 2 + over, t = .14;
    for (const s of sides) {
      const e = (y: number, x: number, d = 0): P3 => [x, y, s * (h + d)], r = (y: number, x: number): P3 => [x, y, 0];
      this.face(what, s < 0 ? [e(low + t, l), e(low + t, -l), r(ridge + t, -l), r(ridge + t, l)] : [e(low + t, -l), e(low + t, l), r(ridge + t, l), r(ridge + t, -l)], colour);
      // The boarded underside, the gutter board and the boards up the gables.
      this.face('wall', [e(low - .1, -l), e(low - .1, l), [l, eave - .1 + .1 * k, s * (span / 2 - .1)], [-l, eave - .1 + .1 * k, s * (span / 2 - .1)]], edge, .8);
      this.face('wall', [e(low - .16, l), e(low - .16, -l), e(low + t, -l), e(low + t, l)], edge);
      for (const x of [-l, l]) { this.face('wall', [e(low - .16, x), e(low + t, x), r(ridge + t, x), r(ridge - .24, x)], edge); this.face('wall', [e(low - .16, x), [x - Math.sign(x) * (over + .02), low - .16 + (over - .02) * k, s * (span / 2 + .02)], [x - Math.sign(x) * (over + .02), ridge - .24, 0], r(ridge - .24, x)], edge, .85); }
    }
  }
  /** Steps down towards -z, with iron rails. */
  steps(u: number, z: number, y: number, w = 1.9, colour = cream, rails = iron) {
    const n = Math.max(1, Math.round(y / .19)), t = .3;
    for (let i = 0; i < n + 3; i++) this.box(u - w / 2, u + w / 2, y - (i + 1) * .19 - .2, y - (i + 1) * .19, z - (i + 1) * t, z - i * t, i % 2 ? colour : colour - 0x060606, false, 'wall', true, false);
    for (const s of sides) {
      const x = u + s * w / 2, e = n * t, a = z - .1;
      this.beam([x, y + .95, a], [x, .95, a - e], .028, rails); for (const k of [0, 1]) this.beam([x, y * (1 - k) - .3, a - e * k], [x, y * (1 - k) + 1, a - e * k], .03, rails);
    }
  }
  /** A white rail with thin uprights between two points. */
  rail([x0, z0]: P2, [x1, z1]: P2, y: number, colour = this.trim, gap = .3) {
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / gap);
    this.at((x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(z1 - z0, x1 - x0) / rad, () => {
      this.box(-l / 2, l / 2, y + .82, y + .9, -.05, .05, colour); this.box(-l / 2, l / 2, y + .1, y + .16, -.035, .035, colour);
      for (let i = 1; i < n; i++) { const u = -l / 2 + (l * i) / n; this.face('wall', [[u + .025, y + .16, 0], [u - .025, y + .16, 0], [u - .025, y + .82, 0], [u + .025, y + .82, 0]], colour); }
    });
  }
  /** Slats under a porch. Seen from outside, it goes from the right to the left. */
  skirt([x0, z0]: P2, [x1, z1]: P2, y: number) {
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / .24);
    this.at((x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(z1 - z0, x1 - x0) / rad, () => {
      this.face('wall', [[l / 2, -2, .06], [-l / 2, -2, .06], [-l / 2, y, .06], [l / 2, y, .06]], 0x716f65);
      for (let i = 0; i < n; i++) { const u = -l / 2 + (l * (i + .5)) / n; this.face('wall', [[u + .085, -1.2, 0], [u - .085, -1.2, 0], [u - .085, y - .2, 0], [u + .085, y - .2, 0]], this.trim); }
    });
  }
  column(x: number, z: number, y0: number, y1: number, r = .14) {
    this.post(x, z, y0 + .12, y1 - .14, r, this.trim, r * .84); this.box(x - r * 1.4, x + r * 1.4, y0, y0 + .12, z - r * 1.4, z + r * 1.4, this.trim, true, 'wall', true, false); this.box(x - r * 1.35, x + r * 1.35, y1 - .14, y1, z - r * 1.35, z + r * 1.35, this.trim, true, 'wall', false, true);
  }
  chimney(x: number, z: number, y0: number, y1: number, w = .95, d = .65) {
    this.box(x - w / 2, x + w / 2, y0, y1, z - d / 2, z + d / 2, brick);
    for (const [k, h] of [[.05, .5], [.09, .3]]) this.box(x - w / 2 - k, x + w / 2 + k, y1 - h, y1 - h + .18, z - d / 2 - k, z + d / 2 + k, 0x5e2a1e);
    this.box(x - w / 3, x + w / 3, y1, y1 + .05, z - d / 3, z + d / 3, 0x1c1917);
  }
  /** The light of a lamp at p on a flat piece of something, from its corner a along b and c. It fades out at r metres. gable: the height of the peak and how steep the roof is, where it must not shine past a gable. */
  pool(p: P3, r: number, a: P3, b: P3, c: P3, colour: number, power = .4, gable?: P2) {
    const g = this.pile('glow'), reach = gable ? [-1, -.7, -.45, -.22, 0, .22, .45, .7, 1] : [-1, -.45, -.13, .13, .45, 1], n = reach.length - 1, { x, z, c: cos, s: sin } = this.f, [R, G, B] = this.tone(colour, 1);
    const lines = (d: P3) => { const l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, m = d.reduce((e, v, j) => e + v * (p[j] - a[j]), 0) / l; return reach.map((e) => Math.max(0, Math.min(1, m + (e * r) / Math.sqrt(l)))); }, U = lines(b), V = lines(c);
    const at = (i: number, k: number) => { const q = a.map((v, j) => v + b[j] * U[i] + c[j] * V[k]) as P3; if (gable) { const w = Math.max(0, (gable[0] - q[1]) / gable[1]); q[0] = Math.max(-w, Math.min(w, q[0])); } return { q, f: Math.max(0, 1 - Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / r) ** 3 * power }; };
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
      const q = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)]; if (U[i] === U[i + 1] || V[k] === V[k + 1] || !q.some((e) => e.f)) continue;
      for (const j of [0, 1, 2, 0, 2, 3]) { const { q: [u, y, v], f } = q[j]; g.pos.push(x + u * cos - v * sin, y, z + u * sin + v * cos); g.nor.push(0, 1, 0); g.col.push(R * f, G * f * .76, B * f * .48); }
    }
  }
  /** A lantern on the wall. It lights the wall up to ceil and, in a porch that is deep metres deep, the floor and the ceiling. left and right: how far these reach. */
  lantern(u: number, y: number, floor: number, ceil: number, left: number, right: number, deep = 0, gable?: P2) {
    const p: P3 = [u, y - .12, -.24], w = left + right, x = u - right;
    this.box(u - .075, u + .075, y - .22, y, -.31, -.16, 0xffe9bd, true, 'lit', false); this.box(u - .08, u + .08, y - .22, y, -.315, -.155, 0xffc67c, true, 'glow', false); this.box(u - .11, u + .11, y, y + .05, -.35, -.13, iron); this.box(u - .09, u + .09, y - .25, y - .22, -.33, -.15, iron);
    this.box(u - .02, u + .02, y + .05, y + .1, -.26, -.05, iron); this.box(u - .06, u + .06, y - .06, y + .16, -.09, 0, iron, false);
    this.pool(p, 3.6, [x, floor, this.skin], [w, 0, 0], [0, ceil - floor, 0], this.wall, .4, gable);
    if (deep) { this.pool(p, 3.6, [x, ceil - .02, 0], [w, 0, 0], [0, 0, -deep], this.trim); this.pool(p, 4.2, [x, floor + .02, 0], [w, 0, 0], [0, 0, -deep], 0x8f8d84); }
  }

  meshes(glow = 0xffc774): THREE.Group {
    const o = new THREE.Group(); o.userData.feet = this.feet; o.userData.down = this.feet.map(() => 0);
    for (const [k, p] of Object.entries(this.piles) as [Stuff, Pile][]) {
      const g = new THREE.BufferGeometry();
      const [size, a, b] = DRAWN[k] ?? [1, 0, 0];
      g.setAttribute('position', new THREE.Float32BufferAttribute(size === 1 ? p.pos : p.pos.map((v, i) => v / size + (i % 3 === 1 ? b : a)), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
      const m = k === 'lamp' ? lights([g], glow) : k === 'glow' ? new THREE.Mesh(g, thrown()) : made([g], k === 'shingle' ? 'wood' : k === 'wall' ? 'copper' : 'glass');
      m.scale.setScalar(size); m.position.set(-a * size, -b * size, -a * size); m.name = k; m.userData.runs = p.runs; o.add(m);
    }
    return o;
  }
}
/** Light that is added to what lies behind it. */
const thrown = () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
/** Everything that comes on at night: the lamps, what they throw around them, and a little light on the walls that fades out reach metres up. */
function evening(o: THREE.Object3D, night: number, power: number, colour: number, wash: number, reach: number) {
  shine(o, night, power); flood(o, night, colour, wash, reach);
  for (const n of ['glow', 'beam']) { const m = o.getObjectByName(n) as THREE.Mesh | undefined; if (m) { m.visible = night > .05; (m.material as THREE.MeshBasicMaterial).opacity = night; } }
}
/** Lets every building down, or up, to the ground under it. Things that move say with userData.foot which building they belong to. */
function settle(o: THREE.Object3D, land: (x: number, z: number) => number | null) {
  const c = Math.cos(-o.rotation.y), s = Math.sin(-o.rotation.y), down = o.userData.down as number[], by: number[] = [];
  (o.userData.feet as P2[]).forEach(([x, z], i) => {
    const y = land(o.position.x + x * c - z * s, o.position.z + x * s + z * c), d = y === null ? 0 : y - o.position.y - down[i];
    by[i] = Math.abs(d) > .02 ? d : 0; down[i] += by[i];
  });
  if (!by.some(Boolean)) return;
  for (const m of o.children as THREE.Mesh[]) {
    if (m.userData.foot !== undefined) { m.position.y += by[m.userData.foot]; continue; }
    const runs = (m.userData.runs ?? []) as number[], p = m.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < runs.length; i += 3) if (by[runs[i + 2]]) for (let k = runs[i]; k < runs[i + 1]; k++) p.setY(k, p.getY(k) + by[runs[i + 2]] / m.scale.y);
    p.needsUpdate = true; m.geometry.computeBoundingSphere(); m.geometry.boundingBox = null;
  }
}
/** From the map into the frame of a model that stands at lat, lon and looks to `look`. */
const mapped = (lat: number, lon: number, look: number) => {
  const o = originAt(lat, lon), c = Math.cos(look * rad), s = Math.sin(look * rad);
  return (a: number, b: number): P2 => { const [x, z] = toLocal(o, a, b); return [x * c + z * s, z * c - x * s]; };
};
const ringAt = ([x, z]: P2, look: number, r: P2[]): P2[] => { const c = Math.cos(look * rad), s = Math.sin(look * rad); return r.map(([u, v]) => [x + u * c - v * s, z + u * s + v * c]); };
const span = (x0: number, x1: number, z0: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

// ---------------------------------------------------------------- West Point

const POINT: P2 = [47.66198, -122.43572], west = mapped(...POINT, 180);
const KEEPERS: { at: P2; look: number; k: number }[] = [{ at: west(47.661849, -122.434794), look: 177, k: -1 }, { at: west(47.662012, -122.434812), look: -3, k: 1 }];
const RADAR = west(47.662124, -122.434064), MAST = west(47.662038, -122.435324);

/** One of the two white houses of the keepers. k says on which side its lower wing is. */
function keeper(s: Site, k: number) {
  s.wall = 0xd9dcd9; s.trim = 0x526a78; s.roof = 0x38392f; s.home = .55; s.skin = -.05;
  const f = .7, eave = 3.75, x = -k * 4.45;
  s.box(x - 3.9, x + 3.9, -2, f, -5.3, 5.3, 0xb5b1a5); s.box(Math.min(x, k * 8.1), Math.max(x, k * 8.1), -2, f, 1.2, 5.1, 0xb5b1a5);
  for (const [z, look] of [[-5.3, 0], [5.3, 180]]) s.at(x, z, look, () => { s.boards(7.8, f, eave, 6.9); for (const u of [-2, 2]) s.sash(u, 1.3, .95, 1.6); s.sash(0, 4.35, .95, 1.5); });
  for (const [u, look] of [[-3.9, 270], [3.9, 90]]) s.at(x + u, 0, look, () => { s.boards(10.6, f, eave); for (const v of [-3.4, 0, 3.4]) if (v || u * k > 0) s.sash(v, 1.3, .85, 1.6); });
  s.at(x, 0, 90, () => s.pitched(10.6, 7.8, eave, 6.9, .45, s.roof, 'shingle', white));
  // The dormer over the wing.
  s.at(x + k * 2.6, 0, k * 90, () => { s.boards(2.3, 4.4, 5.55, 6.4); s.sash(0, 4.55, .8, 1); });
  for (const v of sides) s.at(x + k * 1.6, v * 1.15, v < 0 ? 0 : 180, () => s.boards(2, 4.6, 5.55));
  s.at(x + k * 1.5, 0, 90 - 90, () => s.pitched(2.3, 2.3, 5.55, 6.4, .25));
  // The wing itself, with a row of windows in its porch.
  const m = (x + k * 3.9 + k * 8.1) / 2, l = Math.abs(k * 8.1 - x - k * 3.9);
  for (const [z, look] of [[1.2, 0], [5.1, 180]]) s.at(m, z, look, () => { s.boards(l, f, 2.85); s.sash(-2.9, 1.25, .8, 1.35); for (const u of [-.9, .1, 1.1]) s.sash(u, 1.25, .75, 1.35); s.door(2.7, f, .9, 2, 0x6d4a35); });
  s.at(k * 8.1, 3.15, k * 90, () => { s.boards(3.9, f, 2.85, 4.3); s.sash(0, 1.25, .9, 1.35); });
  s.at(m, 3.15, 0, () => s.pitched(l + .4, 3.9, 2.85, 4.3, .4));
  // A small porch towards the lighthouse.
  const o = x - k * 3.9, p = o - k * 1.7;
  s.box(Math.min(o, p), Math.max(o, p), -1.2, f, -1.8, 1.8, 0xb5b1a5);
  for (const v of [-1.65, 0, 1.65]) { s.box(p + k * .15 - .07, p + k * .15 + .07, f, 2.9, v - .07, v + .07, white); if (v) s.beam([p + k * .15, 2.3, v], [p + k * .15, 2.9, v - Math.sign(v) * .6], .05, white); }
  s.face('shingle', k > 0 ? [[p - .25, 2.95, -2.1], [p - .25, 2.95, 2.1], [o, 3.55, 2.1], [o, 3.55, -2.1]] : [[p + .25, 2.95, 2.1], [p + .25, 2.95, -2.1], [o, 3.55, -2.1], [o, 3.55, 2.1]], s.roof);
  s.box(Math.min(p - k * .25, p - k * .2), Math.max(p - k * .25, p - k * .2), 2.78, 2.97, -2.1, 2.1, white);
  s.at(o, 0, -k * 90, () => { s.door(0, f, .95, 2.05, 0xd9ddda); s.lantern(.85, 2.6, f, 3.05, 1.2, 2.4, 1.6); for (const [a, b] of [[2.05, 4.45], [-2.75, -1.55]]) s.pool([.85, 2.48, -.24], 3.6, [a, f, s.skin], [b - a, 0, 0], [0, 3, 0], s.wall); s.pool([.85, 2.48, -.24], 3.6, [-.47, f, -.125], [.94, 0, 0], [0, 2.05, 0], white); });
  s.chimney(x + k * .2, 2.2, 6, 7.9, .7, .7); s.box(x + k * .2 - .28, x + k * .2 + .28, 7.9, 8.25, 1.92, 2.48, 0x8a8d88);
}

/** The outline of the room for the fog signal, d metres out from its walls. Towards the tower both of its corners are cut off. Measured from three photographs. */
const FOG = (d: number): P2[] => { const half: P2[] = [[8.87 + d, 2.95 + d], [3.1 - .24 * d, 2.95 + d], [1.15 - 1.35 * d, 1.95 + .43 * d], [1.15 - .75 * d, 1.3]]; return [...half.map(([x, z]): P2 => [x, AXIS - z]), ...half.reverse().map(([x, z]): P2 => [x, AXIS + z])]; };
/** Tower, workroom and store stand on the same axis. The panes of the lantern reach from one height to the other. */
const AXIS = -1.3, LANTERN = [6.35, 7.33], STORE = span(-13.72, -9.35, AXIS - 1.42, AXIS + 1.42), WORK = span(-7.3, -1.9, AXIS - 1.33, AXIS + 1.33);

function lighthouse() {
  const s = new Site(); s.home = .65;
  s.building([0, 0], 0, () => {
    const c = 0xdfe0dc, lip = 0x2a413c; s.trim = sage; s.wall = c; s.skin = -.035;
    /** A window in stucco: a frame, a sill, and a flat lintel or one of wedges with a keystone. */
    const opening = (u: number, y: number, w: number, h: number, key = false) => {
      s.box(u - w / 2, u + w / 2, y, y + h, -.05, 0, sage, false);
      s.pane([[u + w / 2 - .08, y + .12, -.06], [u - w / 2 + .08, y + .12, -.06], [u - w / 2 + .08, y + h - .06, -.06], [u + w / 2 - .08, y + h - .06, -.06]]);
      s.box(u - w / 2, u + w / 2, y + h * .5 - .04, y + h * .5 + .04, -.09, -.06, sage, false); s.box(u - .022, u + .022, y, y + h, -.08, -.06, sage, false);
      s.box(u - w / 2 - .13, u + w / 2 + .13, y - .16, y, -.18, 0, sage, false);
      if (!key) { s.box(u - w / 2 - .15, u + w / 2 + .15, y + h, y + h + .24, -.1, 0, sage, false); return; }
      s.wedge(u, w / 2 + .04, w / 2 + .14, y + h, y + h + .31, -.13, sage); s.wedge(u, .14, .17, y + h, y + h + .5, -.18, sage);
    };
    const put = (r: P2[], y0: number, y1: number, colour: number, top = r) => s.take('wall', prism(r, y0, y1, colour, top));
    // The room of the fog signal: a flat red roof with seams behind a dark cornice.
    put(FOG(0), .5, 3.8, c); put(FOG(.07), -2, .5, sage); put(FOG(.2), 3.72, 3.86, dark); put(FOG(.33), 3.86, 4, dark); put(FOG(.43), 4, 4.12, dark); put(FOG(.46), 4.12, 4.16, lip);
    const over = FOG(.42), crown = over.map(([x, z]): P2 => [Math.max(3.4, Math.min(6.6, x)), AXIS + Math.sign(z - AXIS) * .4]);
    put(over, 4.16, 4.36, red, crown);
    for (let i = 0; i < 9; i++) for (const v of sides) { const x = 1.6 + i * .85, z = x < 3 ? 2.13 + (x - .58) * .512 : 3.37; s.beam([x, 4.18, AXIS + v * z], [Math.max(3.4, Math.min(6.6, x)), 4.37, AXIS + v * .4], .022, 0x7a1a17); }
    const slant = Math.atan2(1, 1.95) / rad;
    s.at(5.75, AXIS - 2.95, 0, () => opening(0, 1.04, .83, 1.82, true)); s.at(5.75, AXIS + 2.95, 180, () => opening(0, 1.04, .83, 1.82, true));
    s.at(2.05, AXIS - 2.412, -slant, () => opening(0, 1.04, .83, 1.82, true)); s.at(8.87, AXIS, 90, () => opening(0, 1.04, .83, 1.82, true));
    for (const [x, z] of [[1.33, AXIS - 2.14], [3.55, AXIS + 3.02]]) { s.post(x, z, .1, 3.5, .045, white, .045, 5); s.post(x, z, 3.48, 3.76, .06, sage, .17, 6); }
    // The double door on the water side, with small panes.
    s.at(2.05, AXIS + 2.412, 180 + slant, () => {
      s.box(-.68, .68, .1, 2.95, -.04, 0, dark, false); s.box(-.55, .55, .12, 2.2, -.1, -.04, white, false); s.wedge(0, .72, .86, 2.95, 3.27, -.14, sage); s.wedge(0, .14, .17, 2.95, 3.45, -.19, sage);
      s.pane([[.55, 2.32, -.05], [-.55, 2.32, -.05], [-.55, 2.85, -.05], [.55, 2.85, -.05]]); s.box(-.03, .03, 2.25, 2.95, -.08, -.04, sage, false);
      for (const u of [-.27, .27]) { s.pane([[u + .19, 1.05, -.11], [u - .19, 1.05, -.11], [u - .19, 2.08, -.11], [u + .19, 2.08, -.11]]); for (const y of [1.3, 1.56, 1.82]) s.box(u - .19, u + .19, y - .015, y + .015, -.13, -.11, white, false); s.box(u - .015, u + .015, 1.05, 2.08, -.13, -.11, white, false); }
      s.lantern(1.02, 2.5, .1, 3.7, .05, 2.1); s.pool([1.02, 2.38, -.24], 3.6, [-.55, .12, -.14], [1.1, 0, 0], [0, 2.08, 0], white); s.box(-.8, .8, -.6, .12, -.9, 0, 0xaaa79b);
    });
    // Three black trumpets, the stove pipe, and the red chimney breast by the tower.
    for (const [x, d] of [[8.03, 1], [7.02, 1], [6.03, -1]]) s.take('wall', lathe([[.05, 0], [.06, .5], [.1, .72], [.19, .95], [.14, .95], [.02, .7]], iron, 10).rotateZ(-d * tau / 4).rotateY(-.12).translate(x - d * .95, 4.7, -2.2));
    s.box(6.1, 7.9, 4.3, 4.56, -2.3, -2.1, iron); s.post(3.3, -2.2, 4.2, 5.05, .15, iron); s.post(3.3, -2.2, 5.05, 5.25, .26, iron, .25); s.post(3.3, -2.2, 5.25, 5.42, .24, iron, .02); s.box(1.2, 1.55, 4.2, 4.5, -2.5, -1.7, red);
    // The tower.
    const tx = -.33, tz = AXIS, r = 1.58, deck = 4.95, e = 2.05;
    put(rect(r * 2, r * 2, tx, tz), .6, 4.5, c); put(rect(r * 2 + .16, r * 2 + .16, tx, tz), -2, .55, sage); put(rect(r * 2 + .3, r * 2 + .3, tx, tz), .55, .67, sage);
    s.at(tx, tz - r, 0, () => opening(.15, 1.62, .74, 1.66)); s.at(tx, tz + r, 180, () => opening(-.1, 1.05, .74, 2.23));
    put(rect(3.96, 3.96, tx, tz), 4.46, 4.62, dark); put(rect(4.2, 4.2, tx, tz), 4.62, 4.88, sage); put(rect(4.36, 4.36, tx, tz), 4.88, deck, lip);
    const bend = (u: number, i: number): P3 => [u, 3.86 + .54 * Math.sin(i * tau / 12), -r - .04 - .37 * (1 - Math.cos(i * tau / 12))];
    for (const look of [0, 90, 180, 270]) s.at(tx, tz, look, () => {
      for (const u of [-1.4, -.7, .7, 1.4]) { s.box(u - .035, u + .035, 3.82, 4.46, -r - .06, -r, iron); s.box(u - .035, u + .035, 4.38, 4.46, -r - .44, -r, iron); for (let i = 0; i < 3; i++) s.beam(bend(u, i), bend(u, i + 1), .028, iron); }
      for (const y of [deck + .1, deck + .9]) s.box(-e, e, y, y + .04, -e - .02, -e + .02, iron);
      for (let i = 0; i < 24; i++) { const u = -e + (e * i) / 12; if (i % 8) s.face('wall', [[u + .012, deck + .1, -e], [u - .012, deck + .1, -e], [u - .012, deck + .9, -e], [u + .012, deck + .9, -e]], iron); else { s.box(u - .028, u + .028, deck, deck + .97, -e - .028, -e + .028, iron); s.post(u, -e, deck + .95, deck + 1.02, .02, iron, .05, 6); s.post(u, -e, deck + 1.02, deck + 1.08, .05, iron, .01, 6); } }
    });
    // The lantern has eight sides. The glass is a mesh of its own, see below.
    const eight = (q: number) => ngon(q, 8, tau / 16, tx, tz), y = LANTERN[0], up = LANTERN[1];
    put(eight(1.17), deck, y - .08, c); put(eight(1.25), y - .08, y, sage); put(eight(1.24), up, up + .18, dark, eight(1.42)); put(eight(1.43), up + .18, up + .23, sage);
    put(eight(1.34), up + .23, up + .92, red, eight(.16)); s.take('wall', lathe([[.17, up + .9], [.13, up + .98], [.21, up + 1.02], [.12, up + 1.08], [.21, up + 1.17], [.25, up + 1.29], [.2, up + 1.42], [.06, up + 1.52], [.03, up + 1.54], [.01, up + 2.15]], red, 12).translate(tx, 0, tz));
    for (const [x, z] of eight(1.19)) s.box(x - .035, x + .035, y, up + .02, z - .035, z + .035, sage);
    for (const [x, z] of eight(1.34)) s.beam([x, up + .25, z], [tx + (x - tx) * .12, up + .94, tz + (z - tz) * .12], .028, 0x4d0d0c);
    for (const look of [20, 200]) s.at(tx, tz, look + 2.5, () => s.take('wall', lathe([[0, 0], [.13, 0], [.13, .04], [0, .04]], iron, 10).rotateX(-tau / 4).translate(0, deck + .75, -1.1)));
    // The lens stands on a foot of brass. Towards the land hangs a pale curtain, so that the light leaves the houses in peace; at night it glows.
    s.post(tx, tz, y, y + .2, .17, 0x8a7340, .1); s.take('lamp', lathe([[.08, y + .2], [.2, y + .27], [.27, y + .4], [.29, y + .54], [.27, y + .68], [.2, y + .82], [.08, y + .9]], 0xe7eee4, 14).translate(tx, 0, tz));
    for (const h of [.3, .42, .54, .66, .78]) s.take('wall', painted(new THREE.TorusGeometry(.3 - Math.abs(h - .54) * .3, .012, 4, 16).rotateX(tau / 4).translate(tx, y + h, tz), .3));
    s.take('lamp', lathe([[.46, y], [.44, y + .3], [.46, y + .6], [.45, up]], 0x9c9c92, 14, 140 * rad, 220 * rad).translate(tx, 0, tz));
    // The newer lamp at the corner of the gallery.
    const bx = .95, bz = -1.95 - .55;
    s.post(bx, bz, deck, deck + 1.42, .06, white); s.post(bx, bz, deck + 1.4, deck + 1.58, .08, 0x9ba2a2, .2); s.post(bx, bz, deck + 1.58, deck + 1.95, .2, 0xb8bcb8); s.post(bx, bz, deck + 1.95, deck + 2.02, .23, 0x9ba2a2);
    s.at(bx, bz, -40, () => s.box(-.13, .13, deck + 1.6, deck + 1.93, -.21, 0, 0xb22a22, false));
    // The keeper's workroom with its shingled roof.
    const [[wx, wz0], , [, wz1]] = WORK, l0 = wx - .42, l1 = tx - r;
    put(WORK, .12, 2.95, c); put(span(wx - .07, l1, wz0 - .07, wz1 + .07), -2, .12, sage);
    s.at(-4.6, wz0, 0, () => { opening(1.05, .9, .77, 1.7); opening(-1.68, .9, .77, 1.7); s.take('wall', lathe([[0, 0], [.12, 0], [.12, .04], [0, .04]], iron, 10).rotateX(-tau / 4).translate(2.23, 2.56, 0)); });
    s.at(-4.6, wz1, 180, () => { opening(1.3, .9, .7, 1.7); s.box(-1.5, -.55, .1, 2.15, -.06, 0, sage, false); s.arch(-1.02, .12, .78, 1.6); s.lantern(-.1, 2.3, .12, 2.7, 2.2, 2.2); });
    s.face('wall', [[wx, 2.9, wz1], [wx, 2.9, wz0], [wx, 4.02, AXIS]], c);
    for (const v of sides) {
      const at = (x: number, low: boolean, d = 0): P3 => [x, (low ? 2.86 : 4.08) + d, AXIS + (low ? v * 1.66 : 0)];
      s.face('shingle', v < 0 ? [at(l1, true), at(l0, true), at(l0, false), at(l1, false)] : [at(l0, true), at(l1, true), at(l1, false), at(l0, false)], 0x560e0d);
      s.face('wall', [at(l0, true, -.05), at(l1, true, -.05), at(l1, false, -.05), at(l0, false, -.05)], sage);
      s.box(l0, l1, 2.7, 2.86, AXIS + v * 1.67 - .04, AXIS + v * 1.67 + .04, sage);
      // The open truss in the gable.
      s.beam([l0, 2.8, AXIS + v * 1.6], [l0, 3.99, AXIS], .09, sage); s.beam([l0 + .04, 3.35, AXIS + v * .82], [l0 + .04, 3.42, AXIS], .055, sage); s.beam([l0 + .04, 3.42, AXIS + v * .42], [l0 + .04, 3.7, AXIS + v * .3], .045, sage); s.beam([wx, 2.3, AXIS + v * 1.33], [l0, 2.78, AXIS + v * 1.55], .05, sage);
    }
    s.beam([l0 + .04, 3.4, AXIS], [l0 + .04, 4, AXIS], .055, sage);
    s.box(-7.28, -6.58, 3.6, 4.32, AXIS - .35, AXIS + .35, 0x5a100e); s.box(-7.25, -6.61, 4.32, 5.22, AXIS - .32, AXIS + .32, 0x611310); put(span(-7.21, -6.65, AXIS - .28, AXIS + .28), 5.22, 5.36, 0xa9adaa); put(span(-7.2, -6.66, AXIS - .27, AXIS + .27), 5.36, 6.02, 0xb9bcb6, span(-7.02, -6.84, AXIS - .09, AXIS + .09));
    for (const h of [6.02, 6.12]) put(span(-7.05, -6.81, AXIS - .12, AXIS + .12), h, h + .05, 0x9da19c, span(-7.09, -6.77, AXIS - .16, AXIS + .16));
    // The store beside it is made of corrugated iron, white below and red above.
    const [[X0, Z0], [X1], [, Z1]] = STORE, mid = (X0 + X1) / 2;
    s.box(X0 - .05, X1 + .05, -2, .12, Z0 - .05, Z1 + .05, sage); put(STORE, .1, 2.75, white);
    const ribs = (len: number, y0: number, top: (u: number) => number) => { const n = Math.round(len / .05); for (let i = 0; i < n; i++) { const a = len / 2 - (len * i) / n, b = len / 2 - (len * (i + 1)) / n, o = i % 2 ? .03 : .01; s.face('wall', [[a, y0, -o], [b, y0, o - .04], [b, top(b), o - .04], [a, top(a), -o]], i % 2 ? white : 0xd6d7d3); } };
    for (const [z, look] of [[Z0, 0], [Z1, 180]]) s.at(mid - .02, z, look, () => ribs(3.95, .14, () => 2.5));
    for (const [x, look] of [[X0, 270], [X1, 90]]) s.at(x, AXIS, look, () => {
      ribs(2.7, .14, (u) => 4.3 - Math.abs(u) * .97); s.box(-1.42, 1.42, 2.52, 2.57, -.055, 0, white, false); s.box(-.3, .3, 2.68, 3.62, -.07, 0, white, false); for (let i = 0; i < 9; i++) s.face('wall', [[.25, 2.74 + i * .1, -.075], [-.25, 2.74 + i * .1, -.075], [-.25, 2.79 + i * .1, -.075], [.25, 2.79 + i * .1, -.075]], 0x6d706b);
      s.box(-.1, .1, 3.15, 3.42, -.3, -.05, iron); if (look === 270) { s.box(-.07, .07, 3.12, 3.15, -.27, -.08, 0xffe9bd, false, 'lamp'); s.pool([0, 3.1, -.2], 2.6, [-1.4, .5, -.1], [2.8, 0, 0], [0, 2.6, 0], white); }
    });
    const R0 = X0 - .2, R1 = X1 + .25;
    for (const v of sides) {
      const n = 60, z = AXIS + v * 1.75; for (let i = 0; i < n; i++) { const a = R1 - ((R1 - R0) * i) / n, b = R1 - ((R1 - R0) * (i + 1)) / n, o = i % 2 ? .03 : 0; s.face('wall', [[a, 2.72 + o, z], [b, 2.75 - o, z], [b, 4.45 - o, AXIS], [a, 4.42 + o, AXIS]], i % 2 ? 0x6b1412 : i % 12 === 6 ? 0x45100e : 0x5a100e); }
      s.face('wall', [[R0, 2.66, z], [R1, 2.66, z], [R1, 4.38, AXIS], [R0, 4.38, AXIS]], white); s.box(R0, R1, 2.55, 2.72, z - .03, z + .03, white);
      for (const x of [R0, R1]) s.face('wall', [[x, 2.5, z], [x, 2.74, z], [x, 4.44, AXIS], [x, 4.18, AXIS]], white);
    }
    s.box(R0, R1, 4.42, 4.5, AXIS - .09, AXIS + .09, 0x4c0f0d); s.box(X1, X1 + .3, -.1, 2, AXIS - .75, AXIS - .1, white); s.box(X1, X1 + .34, 2, 2.05, AXIS - .8, AXIS - .05, white);
    // Gulls on the ridge of the store and over the corner of the cornice.
    for (const [x, yy, z, look] of [[-11.2, 4.5, AXIS, 200], [-12.1, 4.5, AXIS, 150], [8.7, 4.2, AXIS - 2.9, 60]]) s.at(x, z, look, () => {
      s.take('wall', painted(new THREE.SphereGeometry(1, 7, 5).scale(.085, .095, .2).rotateX(-.25).translate(0, yy + .2, 0), .85));
      s.box(-.09, .09, yy + .2, yy + .29, -.03, .27, 0x8f979b); s.post(0, -.16, yy + .27, yy + .44, .05, white, .045, 6); s.box(-.012, .012, yy + .36, yy + .39, -.3, -.19, 0xe0a52a); for (const u of [-.035, .035]) s.box(u - .008, u + .008, yy, yy + .13, -.02, 0, 0xc99a5a);
    });
    // A board that tells of the lighthouse, by the path.
    s.at(3.2, -6.6, 0, () => { for (const u of [-.6, .6]) s.box(u - .05, u + .05, -.6, 1, -.05, .05, 0x6b5a42); s.face('wall', [[.75, .8, -.32], [-.75, .8, -.32], [-.75, 1.15, .3], [.75, 1.15, .3]], 0xdba63a); });
  });
  for (const h of KEEPERS) s.building(h.at, h.look, () => keeper(s, h.k));
  // The mast that measures the wind.
  s.building(MAST, 0, () => {
    const g = 0xb9bebd, p = (i: number, y: number): P3 => [Math.cos(i * tau / 3) * .22, y, Math.sin(i * tau / 3) * .22];
    for (let i = 0; i < 3; i++) { s.beam(p(i, -1), p(i, 9), .03, g); for (let y = 0; y < 18; y++) s.beam(p(i, y / 2), p(i + 1, y / 2 + .5), .014, g); }
    s.box(-1.1, 1.1, 9, 9.06, -.03, .03, g); s.box(-.3, .3, 1.2, 2.1, -.4, -.22, 0xd8d8d0); s.face('wall', [[.4, 4.6, -.5], [-.4, 4.6, -.5], [-.4, 5, -.25], [.4, 5, -.25]], 0x1f2a3c);
    for (const u of sides) { s.post(u, 0, 9.06, 9.4, .02, g, .02, 4); s.box(u - .16, u + .16, 9.4, 9.5, -.05, .05, iron); }
  });
  // The radar that watches over the ships on the Sound.
  s.building(RADAR, 0, () => {
    const g = 0xe6e8e4, n = 8, top = 22, half = (i: number) => 1.75 - (.95 * i) / n, p = (i: number, k: number): P3 => [half(i) * [-1, 1, 1, -1][k % 4], (top * i) / n, half(i) * [-1, -1, 1, 1][k % 4]];
    for (let k = 0; k < 4; k++) { s.beam([p(0, k)[0], -2, p(0, k)[2]], p(n, k), .1, g); for (let i = 0; i < n; i++) { s.beam(p(i + 1, k), p(i + 1, k + 1), .045, g); s.beam(p(i, k), p(i + 1, k + 1), .04, g); s.beam(p(i, k + 1), p(i + 1, k), .04, g); } }
    s.box(-1.5, 1.5, top, top + .18, -1.5, 1.5, 0x9aa09e); s.box(-.6, .6, top + .18, top + .9, -.6, .6, g);
    for (const look of [0, 90, 180, 270]) s.at(0, 0, look, () => { for (const y of [.6, 1.1]) s.box(-1.5, 1.5, top + y, top + y + .04, -1.52, -1.48, g); for (const u of [-1.5, 0]) s.box(u - .03, u + .03, top, top + 1.14, -1.53, -1.47, g); });
    s.box(-.15, .15, top + .9, top + 1.15, -.15, .15, 0xff5038, true, 'lamp');
  });
  const o = s.meshes(0xffe2ae);
  // One beam is white and the other red: the light of West Point shows them by turns.
  const beam = (d: number, wide: number, r: number, g: number, b: number) => {
    const cone = new THREE.CylinderGeometry(wide, wide * .1, 70, 14, 3, true).translate(0, 35, 0).rotateX(d * tau / 4), p = cone.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const f = (1 - Math.min(1, Math.abs(p.getZ(i)) / 70)) ** 1.5; c.set([r * f, g * f, b * f], i * 3); }
    cone.setAttribute('color', new THREE.BufferAttribute(c, 3)); return cone;
  };
  const light = new THREE.Mesh(joined([.5, .9, 1.3, 1.7, 2.1, 2.5, 2.9].flatMap((w) => [beam(1, w, .0045, .0042, .0034), beam(-1, w, .006, .0006, .0003)])), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  light.name = 'beam'; light.position.set(-.33, LANTERN[0] + .54, AXIS); light.userData.foot = 0;
  o.add(light);
  // The panes around the lens. They mirror the sky a little and let one look through.
  const ring = ngon(1.17, 8, tau / 16, -.33, AXIS), clear = new THREE.BufferGeometry();
  clear.setAttribute('position', new THREE.Float32BufferAttribute(ring.flatMap(([x, z], i) => { const [u, w] = ring[(i + 1) % 8], [a, b] = LANTERN; return [x, a, z, u, b, w, u, a, w, x, a, z, x, b, z, u, b, w]; }), 3)); clear.computeVertexNormals();
  const panes = new THREE.Mesh(clear, new THREE.MeshStandardMaterial({ color: 0xb4c8d2, roughness: .08, metalness: .1, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide }));
  panes.userData.foot = 0; o.add(panes);
  const scan = new Site(); scan.box(-2.7, 2.7, -.17, .17, -.14, .2, white); scan.box(-.2, .2, -.45, -.17, -.2, .2, 0xb8bcb9);
  const bar = scan.meshes().children[0]; bar.name = 'radar'; bar.position.set(RADAR[0], 23.6, RADAR[1]); bar.userData = { ...bar.userData, foot: s.feet.length - 1 };
  o.add(bar);
  return o;
}
/** A part all in one shade of white. */
function painted(g: THREE.BufferGeometry, k: number) { const q = g.index ? g.toNonIndexed() : g; return q.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 3).fill(k), 3)); }
const joined = (g: THREE.BufferGeometry[]) => {
  const out = new THREE.BufferGeometry(), all = g.map((q) => q.toNonIndexed());
  for (const k of ['position', 'color']) out.setAttribute(k, new THREE.Float32BufferAttribute(all.flatMap((q) => Array.from(q.attributes[k].array)), 3));
  return out;
};

// ---------------------------------------------------------------- Fort Lawton

/** A porch before a wall: from the wall at z1 out to z0, with a low roof. open: where the steps go. */
function porch(s: Site, x0: number, x1: number, z0: number, z1: number, floor: number, posts: number[], open: number[], top = 3.05, r = .14) {
  s.box(x0, x1, floor - .22, floor, z0, z1, 0x8f8d84);
  s.skirt([x0, z0 + .1], [x1, z0 + .1], floor); s.skirt([x0 + .1, z1], [x0 + .1, z0], floor); s.skirt([x1 - .1, z0], [x1 - .1, z1], floor);
  for (const x of posts) s.column(x, z0 + .25, floor, floor + top, r);
  s.box(x0, x1, floor + top, floor + top + .34, z0 + .08, z0 + .42, s.trim); for (const x of [x0 + .08, x1 - .42]) s.box(x, x + .34, floor + top, floor + top + .34, z0 + .1, z1, s.trim);
  let from = x0 + .25; for (const u of [...open, NaN]) { const to = Number.isNaN(u) ? x1 - .25 : u - 1; if (to - from > .4) s.rail([from, z0 + .25], [to, z0 + .25], floor); from = u + 1; }
  for (const u of open) s.steps(u, z0, floor);
  s.face('wall', [[x1, floor + top + .1, z1], [x0, floor + top + .1, z1], [x0, floor + top + .1, z0 + .1], [x1, floor + top + .1, z0 + .1]], s.trim, .92);
}
/** The low roof over a porch, down from the wall at z1 to z0. */
function lean(s: Site, x0: number, x1: number, z0: number, z1: number, low: number, high: number, cut0 = 0, cut1 = 0, colour = s.roof) {
  s.face('shingle', [[x1, low, z0], [x0, low, z0], [x0 + cut0, high, z1], [x1 - cut1, high, z1]], colour);
  s.face('wall', [[x1, low - .2, z0], [x0, low - .2, z0], [x0, low, z0], [x1, low, z0]], s.trim); s.face('wall', [[x0, low - .2, z0], [x1, low - .2, z0], [x1, low - .2, z0 + .6], [x0, low - .2, z0 + .6]], s.trim, .85);
  for (const [x, c] of [[x0, cut0], [x1, cut1]]) if (!c) s.face('wall', [[x, low - .3, z0], [x, low, z0], [x, high, z1], [x, low - .3, z1]], s.trim);
}

/** The smaller houses for two officers: one broad roof, a gable in the middle, a porch right across with two little fronts of its own. */
function pair(s: Site) {
  const f = .95, eave = 6.75, top = 10.3, w = 8.35, z0 = -4.2, z1 = 3.2, mid = -.5;
  s.box(-w - .05, w + .05, -2.4, f, z0, z1, stone);
  for (const x of sides) s.at(x * w, mid, x * 90, () => {
    s.boards(7.4, f, eave, top); for (const u of [-2.1, 1.7]) { s.sash(u, 1.75); s.sash(u, 4.65); }
    s.round(0, 8.4, .25);
  });
  s.at(0, z0, 0, () => { s.boards(w * 2, f, eave); for (const x of sides) { s.sash(x * 6.3, 4.6, 1, 1.7); s.sash(x * 6.9, 1.7, 1, 1.9); s.door(x * 5, f); s.sash(x * 1.6, 1.6, 1, 2); } });
  s.at(0, z1, 180, () => { s.boards(w * 2, f, eave); for (const u of [-2.3, 2.3]) { s.sash(u, 1.75); s.sash(u, 4.65); } });
  s.at(0, mid, 0, () => s.pitched(w * 2, 7.4, eave, top));
  // The middle gable, and the low skirts of roof on both sides of it.
  s.at(0, -5.1, 0, () => { s.boards(8, 4.3, eave, top); for (const x of sides) s.sash(x * 1.75, 4.65, 1.1, 1.85); s.triple(7.6); });
  for (const x of sides) { s.at(x * 4, -4.65, x * 90, () => s.boards(.9, 4.3, eave)); s.face('shingle', x < 0 ? [[-4, 5.35, -5.5], [-5.7, 5.35, -5.5], [-5.7, eave + .3, -4.2], [-4, eave + .3, -4.2]] : [[5.7, 5.35, -5.5], [4, 5.35, -5.5], [4, eave + .3, -4.2], [5.7, eave + .3, -4.2]], s.roof); s.face('wall', [[x * 5.7, 5.2, -5.5], [x * 4, 5.2, -5.5], [x * 4, 5.36, -5.5], [x * 5.7, 5.36, -5.5]], cream); s.face('wall', [[x * 5.7, 5.2, -5.5], [x * 5.7, 5.36, -5.5], [x * 5.7, eave + .3, -4.2], [x * 5.7, 5, -4.2]], yellow); }
  s.at(0, -2.9, 90, () => s.pitched(4.4, 8, eave, top));
  // The porch.
  porch(s, -w, w, -8.6, z0, f, [-8.1, -7.75, -5.6, -3.3, -2.95, 2.95, 3.3, 5.6, 7.75, 8.1], [-4.4, 4.4]);
  lean(s, -w - .2, w + .2, -8.9, z0, f + 3.4, f + 3.95);
  for (const x of sides) {
    s.at(x * 5.5, -8.75, 0, () => { s.face('wall', [[2.75, f + 3.38, 0], [-2.75, f + 3.38, 0], [0, f + 4.42, 0]], yellow); s.at(0, .9, 90, () => s.pitched(1.7, 5.3, f + 3.5, f + 4.45, .3)); });
    s.at(0, z0, 0, () => s.lantern(x * 3.55, 3.2, f, f + 3.12, x > 0 ? 2.6 : 3.3, x > 0 ? 3.3 : 2.6, 4)); s.at(x * w, -6.4, x * 90, () => s.rail([-1.9, .25], [1.9, .25], f));
    // The kitchens behind, each with a small porch closed with boards.
    s.box(x * 5.95 - 2.1, x * 5.95 + 2.1, -2.4, f, z1, 8, stone);
    for (const e of sides) s.at(x * 5.95 + e * 2.05, 5.6, e * 90, () => { s.boards(4.8, f, 6.2); s.sash(-.8, 1.75); s.sash(-.8, 4.4); });
    s.at(x * 5.95, 8, 180, () => { s.boards(4.1, f, 6.2, 8.2); s.sash(0, 6.35, .6, .7, 1); });
    s.at(x * 5.95, 4.6, 90, () => s.pitched(6.8, 4.1, 6.2, 8.2, .28));
    for (const e of sides) s.at(x * 5.95 + e * 1.7, 8.7, e * 90, () => s.boards(1.4, f, 5.7));
    s.at(x * 5.95, 9.4, 180, () => { s.boards(3.4, f, 5.7, 6.6); s.sash(0, 4.1, 1, 1); s.door(-.6, f); s.sash(.9, 2, .7, .9, 1); s.steps(-.6, 0, f, 1.3); });
    s.at(x * 5.95, 8.8, 90, () => s.pitched(1.5, 3.4, 5.7, 6.6, .3)); s.box(x * 5.95 - 1.6, x * 5.95 + 1.6, -2, f, 8, 9.3, 0x6f6a5f);
  }
  s.chimney(0, -.1, 9.4, 11.5, 1.3, .7); for (const x of sides) s.chimney(x * 5.95, 4.4, 7.5, 9.4, .7, .6);
}

/** The large houses for two. The porches wrap around the corners and leave the tall gable in the middle free. */
interface Large { hw: number; z0: number; z1: number; bz: number; px: number; pz: number; pe: number; eave: number; top: number; wing: P2; back: number; metal: boolean }
function large(s: Site, o: Large) {
  const f = 1, { hw, z0, z1, bz, px, pz, pe, eave, top } = o, d = z1 - z0, mid = (z0 + z1) / 2, bay = 4.45, tall = eave > 7.2;
  s.box(-hw - .05, hw + .05, -2.4, f, z0, z1, stone); s.box(-bay - .05, bay + .05, -2.4, f, bz, z0, stone);
  for (const x of sides) s.at(x * hw, mid, x * 90, () => {
    s.boards(d, f, eave, top); for (const u of [-d * .28, d * .24]) { s.sash(u, 1.8); s.sash(u, 4.75); if (tall) s.sash(u * .8, eave + .3, .9, 1.55); }
    if (!tall) { s.round(0, 8.5, .37, .8); } else s.sash(0, top - 1.7, .5, .7, 1);
    s.box(.15 - d / 2, d / 2 - .15, eave - .05, eave + .14, -.16, 0, cream, false);
  });
  s.at(0, z0, 0, () => { s.boards(hw * 2, f, eave); for (const x of sides) { s.sash(x * (bay + hw) / 2, 4.75, 1, 1.8); s.door(x * (bay + 1.5), f, 1.05, 2.3); s.sash(x * (hw - 1.3), 1.7, 1, 1.9); } });
  s.at(0, z1, 180, () => { s.boards(hw * 2, f, eave); for (const x of [-1.1, 1.1]) { s.sash(x, 1.8); s.sash(x, 4.7); } });
  s.at(0, mid, 0, () => s.pitched(hw * 2, d, eave, top));
  // The tall middle gable.
  s.at(0, bz, 0, () => {
    s.boards(bay * 2, f, eave, top); for (const x of [-3.2, -1.1, 1.1, 3.2]) { s.sash(x, 1.75, 1, 1.9); s.sash(x, 4.7, 1, 1.8); }
    s.box(.15 - bay, bay - .15, eave - .05, eave + .14, -.18, 0, cream, false);
    if (tall) { for (const x of [-1.5, -.55, .55, 1.5]) s.sash(x, eave + .45, .75, 1.45, 1); s.arch(0, top - 1.35, .45, .4); } else { for (const x of [-.95, .95]) s.sash(x, eave + .75, .8, 1.05); s.arch(0, eave + 1.7, .5, .3); }
  });
  for (const x of sides) s.at(x * bay, (bz + z0) / 2, x * 90, () => { s.boards(z0 - bz, f, eave); if (z0 - bz > 2.2) { s.sash(0, 4.7, .8, 1.75); } });
  s.at(0, (bz + mid) / 2, 90, () => s.pitched(mid - bz, bay * 2, eave, top));
  for (const x of sides) {
    // Dormers over the porches of the taller house.
    if (tall) { const g = x * (bay + hw) / 2, dz = z0 + .9; s.at(g, dz, 0, () => { s.boards(2, eave + .5, eave + 2, eave + 2.9); s.sash(0, eave + .75, .95, 1.2, 1); s.at(0, 1.3, 90, () => s.pitched(2.4, 2, eave + 2, eave + 2.9, .28)); }); for (const e of sides) s.at(g + e, dz + 1, e * 90, () => s.boards(1.9, eave + .7, eave + 2)); }
    // The porch along the front, then the one around the corner.
    const steps = x * (bay + 1.7);
    s.at(0, 0, 0, () => {
      const a = Math.min(x * bay, x * px), b = Math.max(x * bay, x * px), n = 4;
      porch(s, a, b, pz, z0, f, Array.from({ length: n }, (_, i) => a + .25 + ((b - a - .5) * i) / (n - 1)), [steps], 2.95, .16);
      const c = Math.min(x * hw, x * px), e = Math.max(x * hw, x * px); s.box(c, e, f - .22, f, z0, pe, 0x8f8d84); s.skirt([x * (px - .1), x > 0 ? z0 : pe], [x * (px - .1), x > 0 ? pe : z0], f); s.skirt([e, pe - .1], [c, pe - .1], f);
      for (let v = 1; v <= 3; v++) s.column(x * (px - .25), z0 + ((pe - .25 - z0) * v) / 3, f, f + 2.95, .16);
      s.rail([x * (px - .25), pz + .25], [x * (px - .25), pe - .25], f); s.rail([c, pe - .25], [e, pe - .25], f);
      s.box(x * px - (x > 0 ? .42 : -.08), x * px + (x > 0 ? -.08 : .42), f + 2.95, f + 3.29, z0, pe, cream); s.box(c, e, f + 2.95, f + 3.29, pe - .42, pe - .08, cream); s.face('wall', [[c, f + 3.05, z0], [e, f + 3.05, z0], [e, f + 3.05, pe], [c, f + 3.05, pe]], cream, .92);
      // Its roof goes around the corner as well.
      const lo = f + 3.3, hi = f + 3.95, q = px + .3, col = o.metal ? 0xb9beb9 : s.roof, P = (g: number, y: number, v: number): P3 => [x * g, y, v], flat: Stuff = o.metal ? 'wall' : 'shingle';
      s.face(flat, x < 0 ? [P(bay, lo, pz - .3), P(q, lo, pz - .3), P(hw, hi, z0), P(bay, hi, z0)] : [P(q, lo, pz - .3), P(bay, lo, pz - .3), P(bay, hi, z0), P(hw, hi, z0)], col);
      s.face(flat, x < 0 ? [P(q, lo, pz - .3), P(q, lo, pe + .3), P(hw, hi, pe - .6), P(hw, hi, z0)] : [P(q, lo, pe + .3), P(q, lo, pz - .3), P(hw, hi, z0), P(hw, hi, pe - .6)], col);
      s.face(flat, [P(hw, lo, pe + .3), P(q, lo, pe + .3), P(hw, hi, pe - .6)], col);
      if (o.metal) for (let g = bay + .5; g < q; g += .55) { const t = Math.max(0, (g - hw) / (q - hw)); s.beam(P(g, lo + .02, pz - .3), P(g, lo + (hi - lo) * (1 - t) + .02, pz - .3 + (z0 - pz + .3) * (1 - t)), .025, 0xd3d7d2); }
      s.face('wall', [P(q, lo - .2, pz - .3), P(bay, lo - .2, pz - .3), P(bay, lo, pz - .3), P(q, lo, pz - .3)], cream); s.face('wall', [P(q, lo - .2, pe + .3), P(q, lo - .2, pz - .3), P(q, lo, pz - .3), P(q, lo, pe + .3)], cream);
      s.at(0, z0, 0, () => s.lantern(x * (bay + 2.45), 3.3, f, f + 3, x > 0 ? 3.4 : 2.4, x > 0 ? 2.4 : 3.4, z0 - pz - .3));
    });
    // The wings behind.
    const [w0, w1] = o.wing, wc = x * (w0 + w1) / 2, ww = w1 - w0;
    s.box(wc - ww / 2, wc + ww / 2, -2.4, f, z1, o.back, stone);
    for (const e of sides) s.at(wc + e * ww / 2, (z1 + o.back) / 2, e * 90, () => { s.boards(o.back - z1, f, eave - .3); s.sash(0, 1.8); s.sash(0, 4.7); });
    s.at(wc, o.back, 180, () => { s.boards(ww, f, eave - .3, top - .9); for (const e of [-ww * .25, ww * .25]) { s.sash(e, 4.7); s.sash(e * .5, eave + .3, .7, 1.1, 1); } s.sash(ww * .27, 1.8); });
    s.at(wc, (mid + o.back) / 2, 90, () => s.pitched(o.back - mid, ww, eave - .3, top - .9, .4));
    s.at(wc, o.back, 180, () => { s.box(-ww / 2 + .2, -.2, f - .2, f, -1.9, 0, 0x8f8d84); s.skirt([-ww / 2 + .2, -1.9], [-.2, -1.9], f); s.door(-ww * .27, f); for (const e of [-ww / 2 + .4, -.4]) s.column(e, -1.7, f, f + 2.6, .1); lean(s, -ww / 2, 0, -2.2, 0, f + 2.75, f + 3.4); s.steps(-ww * .27, -1.9, f, 1.3); });
    s.chimney(x * (hw - 2.2), mid, top - 1, top + 1.3, .8, .7); s.chimney(wc, o.back - 1.6, top - 1.5, top + .6, .7, .6);
  }
  s.chimney(0, mid + .2, top - .6, top + 1.5, 1.2, .7);
}

/** The house of the commanding officer: a cross of two tall gabled roofs with a porch around the corner. */
function single(s: Site) {
  const f = 1, eave = 7.3, top = 11.4, x = -1, bz = -7.4, ez = 8.7, c0 = -3.8, c1 = 2.8;
  s.box(x - 4.15, x + 4.15, -2.4, f, bz, ez, stone); s.box(-7.45, 4.35, -2.4, f, c0, c1, stone);
  s.at(x, bz, 0, () => { s.boards(8.2, f, eave, top); for (const u of [-2.6, 0, 2.6]) s.sash(u, 4.8, .95, 1.75); s.door(1.4, f, 1.15, 2.4); s.sash(-1.6, 1.7, 1.2, 1.9); s.triple(8.1, 1.15); s.box(-3.9, 3.9, eave, eave + .2, -.2, 0, cream, false); });
  s.at(x, ez, 180, () => { s.boards(8.2, f, eave, top); s.sash(-1.8, 4.8); s.sash(1.8, 4.8); for (const u of [-1.1, 1.1]) s.arch(u, 8.2, .7, .9); s.sash(2.6, 1.8); s.box(-3.9, 3.9, eave, eave + .2, -.2, 0, cream, false); });
  for (const e of sides) for (const [a, b] of [[bz, c0], [c1, ez]]) s.at(x + e * 4.1, (a + b) / 2, e * 90, () => { s.boards(b - a, f, eave); for (const u of b - a > 5 ? [-1.4, 1.4] : [0]) { s.sash(u, 1.8); s.sash(u, 4.8); } });
  for (const [u, look] of [[-7.4, 270], [4.3, 90]]) { s.at(u, (c0 + c1) / 2, look, () => { s.boards(c1 - c0, f, eave, top); for (const v of [-1.6, 1.6]) { s.sash(v, 1.8); s.sash(v, 4.8); } s.arch(0, 8.2, .75, .95); s.box(-3.1, 3.1, eave, eave + .2, -.2, 0, cream, false); }); }
  for (const [z, look] of [[c0, 0], [c1, 180]]) { s.at(-6.25, z, look, () => { s.boards(2.3, f, eave); s.sash(0, 4.8, .8, 1.7); s.sash(0, 1.8, .8, 1.7); }); s.at(3.7, z, look, () => s.boards(1.2, f, eave)); }
  s.at(x, (bz + ez) / 2, 90, () => s.pitched(ez - bz, 8.2, eave, top, .55)); s.at(-1.55, (c0 + c1) / 2, 0, () => s.pitched(11.7, c1 - c0, eave, top, .55));
  porch(s, -6.9, 7.6, -10.8, bz, f, [-6.65, -4, -1.2, 1.6, 4.4, 7.35], [.4], 3.05, .17); lean(s, -7.2, 7.9, -11.1, bz, f + 3.4, f + 4.1, 0, 3.4);
  s.box(3.1, 7.6, f - .22, f, bz, 2.2, 0x8f8d84); s.skirt([7.5, bz], [7.5, 2.2], f); s.skirt([7.6, 2.1], [4.3, 2.1], f);
  for (const z of [-6.6, -3.7, -.8, 1.95]) s.column(7.35, z, f, f + 3.05, .17);
  s.rail([7.35, -10.5], [7.35, 1.95], f); s.rail([4.3, 1.95], [7.35, 1.95], f); s.box(7.18, 7.52, f + 3.05, f + 3.39, bz, 2.2, cream);
  s.face('shingle', [[7.9, f + 3.4, 2.5], [7.9, f + 3.4, -11.1], [4.3, f + 4.1, bz], [4.3, f + 4.1, 2.5]], s.roof); s.face('wall', [[7.9, f + 3.2, 2.5], [7.9, f + 3.2, -11.1], [7.9, f + 3.4, -11.1], [7.9, f + 3.4, 2.5]], cream); s.face('wall', [[4.3, f + 3.2, 2.5], [7.9, f + 3.2, 2.5], [7.9, f + 3.4, 2.5], [4.3, f + 4.1, 2.5]], cream);
  // The porch of the kitchen.
  s.at(x + .9, ez, 180, () => { s.box(-2.6, 2.6, -1.4, f, -2.3, 0, 0x8f8d84); for (const u of [-2.4, 2.4]) s.column(u, -2.1, f, f + 2.7, .12); s.box(-2.6, 0, f, f + 2.6, -2.2, -.05, cream); lean(s, -2.9, 2.9, -2.6, 0, f + 2.95, f + 3.6); s.steps(1.3, -2.3, f, 1.4); s.door(1.3, f); s.lantern(.45, 3.1, f, f + 2.9, 2, .5, 2.2); });
  // The ceiling of the porch around the corner, and the lamp by the door.
  s.face('wall', [[3.1, f + 3.15, bz], [7.6, f + 3.15, bz], [7.6, f + 3.15, 2.2], [3.1, f + 3.15, 2.2]], cream, .92);
  s.at(0, bz, 0, () => s.lantern(-.55, 3.35, f, f + 3.13, 3.6, 3.2, 3.1)); s.chimney(4.1 - .7, (c0 + c1) / 2 + .9, top - 1, top + 1.6, .9, .7); s.chimney(-1, 6.6, top - .5, top + 1.5, .9, .7); s.chimney(-6.4, .4, top - .8, top + 1.3, .8, .7);
}

const ROW: P2 = [47.658, -122.4125], rowLook = 270, row = mapped(...ROW, rowLook);
const HOUSES: { at: P2; look: number; draw(s: Site): void; ring: P2[] }[] = [
  ...([[47.656495, -122.412383, 246], [47.656754, -122.412524, 253], [47.659235, -122.412649, 287], [47.65949, -122.412482, 300]] as const).map(([a, b, look]) => ({ at: row(a, b), look, draw: pair, ring: span(-8.4, 8.4, -8.6, 9.4) })),
  { at: row(47.657054, -122.4126), look: 260, ring: span(-12.9, 12.9, -11, 9.3), draw: (s) => large(s, { hw: 9.6, z0: -6.4, z1: 2.3, bz: -9.2, px: 12.9, pz: -10.8, pe: 2, eave: 6.9, top: 10.7, wing: [2.1, 9.1], back: 8.9, metal: true }) },
  { at: row(47.658617, -122.41276), look: 273, ring: span(-12.2, 12.2, -8.8, 8.9), draw: (s) => large(s, { hw: 9.6, z0: -5, z1: 3.8, bz: -7.6, px: 12.2, pz: -8.8, pe: -1.6, eave: 7.6, top: 12.4, wing: [1.9, 9.1], back: 7.6, metal: false }) },
  { at: row(47.658289, -122.412764), look: 270, ring: span(-7.6, 7.6, -10.8, 11), draw: single },
];
const POLE = row(47.659743, -122.413576);

function officers() {
  const s = new Site();
  for (const h of HOUSES) s.building(h.at, h.look - rowLook, () => h.draw(s));
  // The flag at the viewpoint above the parade ground.
  s.building(POLE, 0, () => { s.post(0, 0, -.4, .35, .9, 0xa8a497, .9, 12); s.take('wall', prism(ngon(.9, 12), .3, .35, 0xb5b1a4)); s.post(0, 0, .35, 13, .09, 0xd9dcda, .045); s.post(0, 0, 13, 13.2, .1, 0xd8b04a, .05, 6); });
  const o = s.meshes(), cloth = new Site(), n = 12, h = 1.52, l = 2.9;
  const at = (i: number, y: number): P3 => { const u = i / n; return [u * l, y - u * u * .35, Math.sin(u * 8.2) * .12 * u ** .7]; };
  for (let i = 0; i < n; i++) for (let k = 0; k < 13; k++) { const y = (j: number) => 12.7 - (h * j) / 13, blue = k < 7 && i < 5; cloth.face('wall', [at(i, y(k + 1)), at(i + 1, y(k + 1)), at(i + 1, y(k)), at(i, y(k))], blue ? 0x2b3a67 : k % 2 ? 0xd6d2c6 : 0x9c2730, i % 4 < 2 ? 1 : .88); }
  for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) { const [x, y, z] = at(a + .5, 12.6 - b * .2); for (const e of sides) cloth.face('wall', [[x + .035, y - .035, z + e * .012], [x - .035, y - .035, z + e * .012], [x - .035, y + .035, z + e * .012], [x + .035, y + .035, z + e * .012]], 0xf4f2ea); }
  const flag = cloth.meshes().children[0]; flag.name = 'flag'; flag.position.set(POLE[0], 0, POLE[1]); flag.userData = { ...flag.userData, foot: s.feet.length - 1 };
  o.add(flag);
  return o;
}

// The white ball on its tower, which one sees from half of Magnolia.
function radome() {
  const s = new Site(), g = 0x242629, deck = 19.4, r = 8.05, mid = deck + 3.9;
  s.building([0, 0], 0, () => {
    // The rings of the ball lie around the way to the afternoon sun, so that the edge of its shaded side is a clean line.
    const ball = new THREE.SphereGeometry(r, 44, 30).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-.562, .292, -.774))).toNonIndexed(), p = ball.attributes.position, keep: number[] = [];
    for (let i = 0; i < p.count; i += 3) if (p.getY(i) + p.getY(i + 1) + p.getY(i + 2) > -11.1) keep.push(i, i + 1, i + 2);
    ball.setIndex(keep); s.take('wall', painted(ball.translate(0, mid, 0), .88));
    s.post(0, 0, mid + r - .05, mid + r + .35, .3, 0xd6d6cf); s.box(-.12, .12, mid + r + .35, mid + r + .62, -.12, .12, 0xff4a35, true, 'lamp');
    s.take('wall', prism(ngon(9.3, 16), deck - .15, deck, 0x35373a)); s.take('wall', prism(ngon(7.25, 20), deck, deck + .5, 0xcac9c2));
    const n = 16, rim = (i: number, y: number, q = 9.3): P3 => [Math.cos(i * tau / n) * q, y, Math.sin(i * tau / n) * q];
    for (let i = 0; i < n; i++) {
      for (const y of [.55, 1.1]) s.beam(rim(i, deck + y), rim(i + 1, deck + y), .035, g); s.beam(rim(i, deck - .1), rim(i, deck + 1.1), .04, g);
      s.beam(rim(i, deck - .3), rim(i + 1, deck - .3), .16, g); s.beam(rim(i, deck - .3), rim(i, deck - .5, 4), .12, g); s.beam(rim(i, deck - .3), rim(i, deck - 3, 4.4), .1, g); s.beam(rim(i, deck - 3, 4.4), rim(i, deck - .4, 4.4), .08, g);
    }
    // Eight legs that spread towards the ground, crossed in four storeys.
    const q = (y: number) => y > 13 ? 4.4 : 4.4 + ((13 - y) / 13) ** 1.5 * 1.9, leg = (i: number, y: number): P3 => [Math.cos((i + .5) * tau / 8) * q(y), y, Math.sin((i + .5) * tau / 8) * q(y)], floors = [-1.5, 4.2, 8.8, 13, 16.4];
    for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) {
      s.beam(leg(i, floors[k]), leg(i, floors[k + 1]), .19, g); s.beam(leg(i, floors[k + 1]), leg(i + 1, floors[k + 1]), .11, g); s.beam(leg(i, Math.max(.2, floors[k])), leg(i + 1, floors[k + 1]), .085, g); s.beam(leg(i + 1, Math.max(.2, floors[k])), leg(i, floors[k + 1]), .085, g);
    }
    for (let i = 0; i < 8; i++) { s.beam(leg(i, 16.4), rim(2 * i + 1, deck - .3, 4.4), .16, g); s.beam(leg(i, 13), leg(i + 4, 13), .08, g); }
    // A pipe for the cables, and the stairs: flights to and fro between small landings.
    s.post(0, 0, -1, deck - .3, .22, 0x3a3d40, .22, 6);
    for (let i = 0, y = 0; i < 10; i++, y += 1.9) {
      const d = i % 2 ? -1 : 1, a = -1.7 * d, b = 1.7 * d, v = i % 2 ? .55 : -1.35, up = y + 1.9;
      s.face('wall', [[a, y, v], [a, y, v + .8], [b, up, v + .8], [b, up, v]], 0x2b2d31, 1, .85);
      for (const e of [0, .8]) { s.beam([a, y, v + e], [b, up, v + e], .06, g); s.beam([a, y + 1, v + e], [b, up + 1, v + e], .03, g); s.beam([b, up, v + e], [b, up + 1, v + e], .03, g); }
      s.box(Math.min(b, b + d * .9), Math.max(b, b + d * .9), up - .08, up, -1.4, 1.4, 0x2b2d31); for (const e of [-1.4, 1.4]) s.beam([b + d * .9, up + 1, e], [b, up + 1, e], .03, g); s.beam([b + d * .9, up + 1, -1.4], [b + d * .9, up + 1, 1.4], .03, g);
    }
  });
  return s.meshes(0xff4a30);
}

function chapel() {
  const s = new Site();
  s.building([0, 0], 0, () => {
    s.wall = 0xdadedb; s.trim = 0xe4e7e4; s.roof = 0x2f4540; s.home = 1;
    const f = .45, eave = 4.75, top = 8.9, w = 5.9, z0 = -14.4, z1 = 10.4, mid = (z0 + z1) / 2, len = z1 - z0, green = 0x1d3b33;
    s.box(-w - .04, w + .04, -2.4, f, z0 - .04, z1 + .04, 0x9a9a92);
    /** A tall window of small amber panes. */
    const tall = (u: number, y: number, a: number, h: number, nx = 4, ny = 6) => {
      s.box(u - a / 2 - .13, u + a / 2 + .13, y - .1, y + h + .13, -.09, 0, white, false); s.box(u - a / 2 - .2, u + a / 2 + .2, y - .17, y - .08, -.2, 0, white, false); s.box(u - a / 2 - .18, u + a / 2 + .18, y + h + .12, y + h + .2, -.17, 0, white, false);
      s.pane([[u + a / 2, y, -.1], [u - a / 2, y, -.1], [u - a / 2, y + h, -.1], [u + a / 2, y + h, -.1]]);
      for (let i = 1; i < nx; i++) { const x = u - a / 2 + (a * i) / nx; s.face('wall', [[x + .016, y, -.115], [x - .016, y, -.115], [x - .016, y + h, -.115], [x + .016, y + h, -.115]], white); }
      for (let i = 1; i < ny; i++) { const v = y + (h * i) / ny, t = i === ny / 2 ? .035 : .016; s.face('wall', [[u + a / 2, v - t, -.117], [u - a / 2, v - t, -.117], [u - a / 2, v + t, -.117], [u + a / 2, v + t, -.117]], white); }
    };
    for (const e of sides) s.at(e * w, mid, e * 90, () => {
      s.boards(len, f, eave, 0, s.wall, .24);
      // Five windows for the nave, a small one at each end.
      for (let i = 0; i < 5; i++) tall(-e * (7.1 - i * 3.35), 1.55, 1.15, 2.25);
      tall(-e * 10.6, 1.75, .8, 1.35, 3, 4); tall(e * 9.6, 1.75, .9, 1.4, 3, 4);
      for (const u of [-e * 8.9, e * 8]) s.post(u, -.1, .2, eave - .15, .055, white, .055, 5);
    });
    s.at(0, z1, 180, () => s.boards(w * 2, f, eave, top, s.wall, .24)); s.at(0, z0, 0, () => s.boards(w * 2, f, eave, top, s.wall, .24));
    s.at(0, mid, 90, () => s.pitched(len, w * 2, eave, top, .38));
    // The front: a small roof with thick edges under the peak, louvres that reach up to it, and the gabled entrance.
    s.at(0, z0, 0, () => {
      s.at(0, -.32, 90, () => s.pitched(.6, 3.6, top - 1.2, top + .06, .12));
      for (const e of sides) { s.face('wall', [[e * 1.96, top - 1.6, 0], [e * 1.96, top - 1.6, -.74], [0, top - .24, -.74], [0, top - .24, 0]], white, .8); s.face('wall', [[e * 1.98, top - 1.66, -.75], [e * 1.98, top - 1.14, -.75], [0, top + .22, -.75], [0, top - .28, -.75]], white); s.face('wall', [[e * 1.98, top - 1.66, -.75], [e * 1.98, top - 1.66, 0], [e * 1.98, top - 1.14, 0], [e * 1.98, top - 1.14, -.75]], white); }
      for (let i = 0; i < 11; i++) s.box(-.2, .2, 6.72 + i * .155, 6.8 + i * .155, -.12, 0, 0xc4c5be, false);
      s.box(-.31, -.2, 6.6, 8.42, -.1, 0, white, false); s.box(.2, .31, 6.6, 8.42, -.1, 0, white, false); s.box(-.33, .33, 6.5, 6.6, -.14, 0, white, false);
      s.lantern(.55, 8, 4.3, 8.6, 3.5, 3.5, 0, [8.72, .703]);
      for (const e of sides) s.at(e * 1.95, -.9, e * 90, () => s.boards(1.8, f, 3.35, 0, s.wall, .24));
      s.box(-2, 2, -2, f, -1.85, 0, 0x9a9a92);
      s.at(0, -1.8, 0, () => { s.boards(3.9, f, 3.35, 4.5, s.wall, .24); s.box(-1, 1, f, f + 2.35, -.09, 0, white, false); for (const e of sides) { s.box(e * .47 - .43, e * .47 + .43, f + .05, f + 2.2, -.13, -.09, 0xe9e9e2, false); for (const y of [.25, 1.25]) s.box(e * .47 - .27, e * .47 + .27, f + y, f + y + .75, -.15, -.13, 0xf8f8f3, false); s.box(e * .1 - .02, e * .1 + .02, f + 1.05, f + 1.15, -.19, -.13, 0x7b6a3c, false); } s.box(-1.25, 1.25, f + 2.35, f + 2.5, -.25, 0, white, false); s.steps(0, 0, f, 2.6, 0xaaa89f); for (const e of sides) s.lantern(e * 1.45, 2.8, f, 4.3, e > 0 ? .5 : 1.45, e > 0 ? 1.45 : .5, 0, [4.35, .59]); });
      s.at(0, -.8, 90, () => s.pitched(2, 3.9, 3.35, 4.5, .2));
    });
    // The steeple: a white box, a little deeper than wide, then a steep shingled spire with a flared foot and a copper tip.
    s.at(0, z0 + 2.3, 0, () => {
      const b = 1.05, y = 9.75, deep = 1.12, wide = (look: number): P2 => look % 180 ? [deep, 1] : [1, deep];
      for (const look of [0, 90, 180, 270]) { const [w, d] = wide(look); s.at(0, 0, look, () => s.at(0, -b * d, 0, () => { s.boards(b * 2 * w, 7.6, y, 0, s.wall, .24); for (let i = 0; i < 6; i++) s.box((-.96 + i * .385) * w - .06, (-.96 + i * .385) * w + .06, y - .13, y, -.17, 0, white, false); })); }
      const q: P2[] = [[1.25, y], [1.02, y + .5], [.9, y + 1], [.07, y + 5.75]];
      for (let i = 0; i < 3; i++) { const [r0, a] = q[i], [r1, c] = q[i + 1], n = Math.round((c - a) / .24); for (let k = 0; k < n; k++) { const at = (h: number): P2 => [r0 + (r1 - r0) * h, a + (c - a) * h], [ra, ya] = at(k / n), [rb, yb] = at((k + 1) / n); for (const look of [0, 90, 180, 270]) { const [w, d] = wide(look); s.at(0, 0, look, () => s.face('shingle', [[ra * w, ya, -ra * d - .02], [-ra * w, ya, -ra * d - .02], [-rb * w, yb, -rb * d], [rb * w, yb, -rb * d]], green, .72, 1.12)); } } }
      s.box(-1.25, 1.25, y - .05, y, -1.25 * deep, 1.25 * deep, white); s.take('wall', lathe([[.11, y + 5.6], [.09, y + 5.8], [.045, y + 5.95], [.02, y + 6.6], [0, y + 6.7]], 0x6f9c88, 8));
    });
    // The lower rooms at the far end, and the tall chimney.
    s.box(-4.6, 4.6, -2, f, z1, z1 + 1.1, 0x9a9a92); s.box(-3.1, 3.1, -2, f, z1, 14.6, 0x9a9a92);
    for (const e of sides) { s.at(e * 4.5, z1 + .55, e * 90, () => s.boards(1.1, f, 3.2, 0, s.wall, .24)); s.at(e * 3.8, z1 + 1.1, 180, () => { s.boards(1.5, f, 3.2, 0, s.wall, .24); s.door(0, f, .85, 2.05, 0xe4e4dc, false); }); s.at(e * 3.05, 12.9, e * 90, () => { s.boards(3.4, f, 3.3, 0, s.wall, .24); tall(0, 1.5, .85, 1.3, 3, 4); }); }
    s.at(0, 14.6, 180, () => { s.boards(6.1, f, 3.3, 5.1, s.wall, .24); tall(-1.3, 1.5, .85, 1.3, 3, 4); tall(1.3, 1.5, .85, 1.3, 3, 4); });
    s.at(0, 12.4, 90, () => s.pitched(4.2, 6.1, 3.3, 5.1, .3)); lean2(s, z1 + 1.35, 3.15, 3.55, z1);
    s.box(1.3, 2.35, 3, 11.2, z1 + .05, z1 + 1, 0x833a28); s.box(1.22, 2.43, 10.9, 11.05, z1 - .03, z1 + 1.08, 0x6f3021);
  });
  return s.meshes(0xffb648);
}
/** The strip of roof over the two small doors behind the chapel. */
function lean2(s: Site, z: number, low: number, high: number, z1: number) { for (const e of sides) s.face('shingle', [[e * 4.9, low, z], [e * 3, low, z], [e * 3, high, z1], [e * 4.9, high, z1]], s.roof); }

const POST: P2 = [47.65995, -122.4154], postLook = 124, fort = mapped(...POST, postLook);
const GUARD = fort(47.660133, -122.415404), BAND = fort(47.659722, -122.415725), SHELTER = fort(47.660323, -122.415046);

/** The guard house: one storey under a steep hipped roof, with a porch and a gable to the front. Measures from the drawings of 1981. */
function guard(s: Site) {
  const f = 1.2, eave = 4.85, w = 6.75, z0 = -6.1, z1 = 8, m = (z0 + z1) / 2, black = iron;
  s.box(-w - .06, w + .06, -2.4, f, z0 - .06, z1 + .06, stone);
  s.at(0, z0, 0, () => { s.boards(w * 2, f, eave); for (const u of [-5, -2.7, 2.7, 5]) s.sash(u, 1.95, 1, 1.9, 2); s.door(-.1, f, 1.1, 2.3, white); s.lantern(1.05, 3.55, f, f + 2.94, 3.4, 3.4, 2); });
  s.at(0, z1, 180, () => { s.boards(w * 2, f, eave); for (const u of [-4.6, -1.5, 1.5, 4.6]) s.sash(u, 1.95, 1, 1.9); });
  for (const e of sides) s.at(e * w, m, e * 90, () => { s.boards(z1 - z0, f, eave); for (const u of [-5, -1.4, .9, 5]) s.sash(u, 1.95, 1, 1.9); if (e > 0) s.door(3, f - .3, 1.5, 2.9, white); });
  const r = span(-w - .65, w + .65, z0 - .65, z1 + .65);
  s.take('wall', prism(r, eave - .1, eave + .16, cream)); s.take('shingle', prism(r, eave + .16, 9.2, slate, span(-.45, .45, m - .45, m + .45)));
  s.at(0, z0 - .25, 0, () => { s.face('wall', [[4.3, eave + .1, 0], [-4.3, eave + .1, 0], [0, 8, 0]], yellow); s.triple(5.75, 1.1); });
  s.at(0, z0 + 1.2, 90, () => s.pitched(3, 8.6, eave + .1, 8, .45));
  // The porch has square posts and plain pipes for a rail.
  const a = z0 - 2.1;
  s.box(-w, w, f - .25, f, a, z0, 0x8e938f); for (const x of [-6.6, -4.4, -2.2, 0, 2.2, 4.4, 6.6]) if (x) s.box(x - .1, x + .1, -1, f, a + .1, a + .3, 0x6f726c);
  for (const x of [-6.6, -4.4, -2.2, -1.1, 1.1, 2.2, 4.4, 6.6]) if (Math.abs(x) !== 1.1) { s.box(x - .09, x + .09, f, f + 2.85, a + .11, a + .29, cream); s.box(x - .15, x + .15, f + 2.7, f + 2.85, a + .05, a + .35, cream); }
  s.box(-w - .1, w + .1, f + 2.85, f + 3.1, a, a + .3, cream); lean(s, -w - .35, w + .35, a - .3, z0, f + 3.15, f + 3.6);
  for (const y of [.35, .65, .95]) { for (const e of sides) { s.beam([e * 1.1, f + y, a + .2], [e * 6.6, f + y, a + .2], .025, black); s.beam([e * 6.6, f + y, a + .2], [e * 6.6, f + y, z0], .025, black); } }
  for (const x of [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5]) s.beam([x, f, a + .2], [x, f + 1, a + .2], .025, black);
  s.steps(0, a, f, 2.1, 0x8e938f); s.face('wall', [[w, f + 2.95, z0], [-w, f + 2.95, z0], [-w, f + 2.95, a], [w, f + 2.95, a]], cream, .92);
  s.chimney(0, m, 8.9, 10.3, 1.2, 1); s.post(-1.6, m - 2.2, 7.5, 8.7, .2, 0x3d4442); s.post(-1.6, m - 2.2, 8.7, 9, .36, 0x3d4442, .28);
}
/** The barracks of the band: two storeys, broad gables on all four sides, a porch with round columns. */
function band(s: Site) {
  const f = 1.1, eave = 7.7, top = 10.9, w = 10.2, d = 4.1, bay = 4.3, bz = 5.3;
  s.box(-w - .05, w + .05, -2.4, f, -d, d, stone); s.box(-bay - .05, bay + .05, -2.4, f, -bz, bz, stone);
  for (const look of [0, 180]) s.at(0, 0, look, () => {
    s.at(0, -d, 0, () => { s.boards(w * 2, f, eave); for (const u of [-8.6, -5.9, 5.9, 8.6]) { s.sash(u, 5, 1, 1.9); if (look || Math.abs(u) > 8) s.sash(u, 1.9, 1, 1.9); } if (!look) for (const e of sides) { s.door(e * 6, f, 1.5, 2.5, cream); s.lantern(e * 4.95, 3.6, f, f + 3.08, e > 0 ? 3 : .6, e > 0 ? .6 : 3, 3.6); } });
    s.at(0, -bz, 0, () => { s.boards(bay * 2, f, eave, top); for (const u of [-2.4, 0, 2.4]) { s.sash(u, 5, 1, 1.9); s.sash(u, 1.9, 1, 1.9); } if (look) for (const u of [-1.2, 1.2]) s.sash(u, 8.3, .8, 1); else s.triple(8.3, 1.1); });
    for (const e of sides) s.at(e * bay, -(bz + d) / 2, e * 90, () => s.boards(bz - d, f, eave));
    s.at(0, -bz / 2, 90, () => s.pitched(bz, bay * 2, eave, top));
  });
  for (const e of sides) s.at(e * w, 0, e * 90, () => { s.boards(d * 2, f, eave, top); for (const u of [-1.9, 1.9]) { s.sash(u, 1.9, 1, 1.9); s.sash(u, 5, 1, 1.9); } s.triple(8.3, 1.1); });
  s.at(0, 0, 0, () => s.pitched(w * 2, d * 2, eave, top));
  const a = -7.9;
  s.box(-8, 8, f - .25, f, a, -d, 0x9aa09f); for (const x of [-7.7, -4.7, -1.6, 1.6, 4.7, 7.7]) { s.column(x, a + .25, f, f + 3, .17); s.post(x, a + .3, -1, f - .2, .07, 0x8a8c86, .07, 5); }
  for (const e of sides) s.column(e * 7.7, -4.5, f, f + 3, .17);
  s.box(-8, 8, f + 3, f + 3.35, a + .08, a + .42, cream); for (const x of [-7.95, 7.6]) s.box(x, x + .35, f + 3, f + 3.35, a + .1, -d, cream); s.face('wall', [[8, f + 3.1, -d], [-8, f + 3.1, -d], [-8, f + 3.1, a], [8, f + 3.1, a]], cream, .92);
  lean(s, -8.3, 8.3, a - .3, -d, f + 3.4, f + 4);
  for (const y of [.35, .65, .95]) for (const e of sides) { s.beam([e * 1.6, f + y, a + .25], [e * 7.7, f + y, a + .25], .025, iron); s.beam([e * 7.7, f + y, a + .25], [e * 7.7, f + y, -d], .025, iron); }
  for (const x of [2.9, 4.2, 5.7, 6.9]) for (const e of sides) s.beam([e * x, f, a + .25], [e * x, f + 1, a + .25], .025, iron);
  s.steps(0, a, f, 2.9, 0x8f8e84);
  for (const x of [-3.4, 3.4]) { s.post(x, .2, top - .3, top + .55, .3, 0x2f3b38); s.post(x, .2, top + .55, top + .85, .62, 0x2f3b38, .55, 12); s.take('wall', prism(ngon(.55, 12, 0, x, .2), top + .85, top + .95, 0x2f3b38, ngon(.2, 12, 0, x, .2))); }
}
/** Where the soldiers waited for the bus: one long bench under a shingled roof. */
function shelter(s: Site) {
  // The ridge lies behind the posts, and the front eave is much higher than the one at the back.
  const w = 11, back = 1.4, front = -.8, ridge: P2 = [3.95, -.3], low: P2 = [2.55, 1.78], high: P2 = [3, -1.75], pale = 0xd9c47c, k = (ridge[0] - low[0]) / (low[1] - ridge[1]);
  s.trim = pale; s.box(-w - .3, w + .3, -.8, .1, -1.75, 1.7, 0x9b9b94);
  s.at(0, back, 180, () => s.boards(w * 2, .1, 2.75, 0, yellow, .24)); s.at(0, back - .1, 0, () => s.boards(w * 2, .1, 2.8, 0, pale, .4));
  for (const [y, z] of [low, high]) {
    const e = w + .35, a: P3 = [e, y + .12, z], b: P3 = [-e, y + .12, z], c: P3 = [-e, ridge[0] + .12, ridge[1]], d: P3 = [e, ridge[0] + .12, ridge[1]], down = ([u, v, q]: P3): P3 => [u, v - .14, q];
    s.face('shingle', z < 0 ? [a, b, c, d] : [b, a, d, c], slate); s.face('wall', [a, b, c, d].map(down), pale, .8); s.box(-e, e, y - .1, y + .12, z - .03, z + .03, pale);
    for (const u of sides) s.face('wall', [[u * e, y - .12, z], [u * e, y + .13, z], [u * e, ridge[0] + .13, ridge[1]], [u * e, ridge[0] - .15, ridge[1]]], pale);
    // Rafters.
    for (let i = 0; i < 25; i++) { const x = -w + .2 + i * .9; for (const u of [-.03, .03]) s.face('wall', [[x + u, y - .1, z], [x + u, ridge[0] - .12, ridge[1]], [x + u, ridge[0], ridge[1]], [x + u, y, z]], pale, .72); }
  }
  // The boarded gables end above one's head. Below them the shelter is open, up to a low cheek beside the bench.
  for (const e of sides) s.at(e * w, 0, e * 90, () => {
    const y0 = 2.3;
    for (let i = 0; i < 6; i++) { const a = y0 + i * .27, b = a + .3, z = (y: number): P2 => [Math.max(-1.7, ridge[1] - (ridge[0] - y) / k), Math.min(back, ridge[1] + (ridge[0] - y) / k)], [p, q] = z(a), [r, t] = z(Math.min(b, ridge[0])); s.face('wall', [[e * p, a, -.03], [e * q, a, -.03], [e * t, Math.min(b, ridge[0]), 0], [e * r, Math.min(b, ridge[0]), 0]], yellow, 1, .7); }
    s.box(Math.min(e * .45, e * back), Math.max(e * .45, e * back), .1, 1.5, -.04, .04, pale);
  });
  // The bench with its slanting back.
  s.box(-w + .1, w - .1, .46, .6, .62, 1.3, pale); s.face('wall', [[w - .1, .6, 1.12], [-w + .1, .6, 1.12], [-w + .1, 1.5, 1.27], [w - .1, 1.5, 1.27]], pale, .92); s.box(-w + .1, w - .1, 1.5, 1.56, 1.2, 1.3, pale); for (let i = 0; i < 12; i++) s.box(-w + .5 + i * 1.9, -w + .6 + i * 1.9, .1, .46, .66, 1.25, pale);
  // Posts, joined by wide flat arches.
  const wide = (w * 2 - .2) / 5, top = 2.98, l = wide * .46, h = 1;
  s.box(-w, w, top, top + .16, front - .06, front + .06, pale);
  for (let i = 0; i < 6; i++) {
    const x = -w + .1 + i * wide; s.box(x - .1, x + .1, .1, top, front - .1, front + .1, pale); s.beam([x, 2, front], [x, 2.95, .5], .05, pale); s.box(x - .1, x + .1, .1, 2.4, back - .3, back - .1, pale);
    for (const e of sides) {
      if (Math.abs(x + e) > w) continue;
      const arc = Array.from({ length: 7 }, (_, j): P2 => { const a = (j / 6) * tau / 4; return [x + e * (.1 + l * (1 - Math.cos(a))), top - h * (1 - Math.sin(a))]; });
      for (const z of [-.04, .04]) s.face('wall', [[x + e * .1, top, front + z], ...arc.map(([u, y]): P3 => [u, y, front + z])], pale);
      for (let j = 0; j < 6; j++) { const [[a, b], [c, d]] = [arc[j], arc[j + 1]]; s.face('wall', [[a, b, front - .04], [a, b, front + .04], [c, d, front + .04], [c, d, front - .04]], pale, .8); }
    }
  }
  s.at(0, back - .13, 0, () => { for (const u of [-5.5, 5.5]) s.lantern(u, 2.4, .6, 2.85, 2.9, 2.9); });
  for (const u of [-5.5, 5.5]) s.pool([u, 2.3, 1], 3.6, [u - 3.2, .13, -1.7], [6.4, 0, 0], [0, 0, 2.4], 0x9b9b94);
}
function post() {
  const s = new Site();
  s.building(GUARD, 139 - postLook, () => guard(s)); s.building(BAND, 124 - postLook, () => band(s)); s.building(SHELTER, 109 - postLook, () => shelter(s));
  return s.meshes();
}

const spot = ([x, z]: P2, r: number): [number, number, number] => [x, z, r];

export const discoveryPark: Landmark[] = [
  { name: 'West Point Lighthouse', lat: POINT[0], lon: POINT[1], look: 180, build: lighthouse, fit: settle,
    spots: [[0, 0, 5], [-11.5, AXIS, 3], ...KEEPERS.map((k) => spot(k.at, 5))],
    body: [FOG(0), rect(3.2, 3.2, -.33, AXIS), WORK, STORE, ringAt(RADAR, 0, rect(3.6, 3.6)),
      ...KEEPERS.flatMap(({ at, look, k }) => [ringAt(at, look, span(...(k > 0 ? [-10.1, -.5] : [.5, 10.1]) as [number, number], -5.4, 5.4)), ringAt(at, look, span(...(k > 0 ? [-.5, 8.2] : [-8.2, .5]) as [number, number], 1.2, 5.2))])],
    move(o, t, night) {
      o.getObjectByName('beam')!.rotation.y = -t * tau / 10; o.getObjectByName('radar')!.rotation.y = t * 2.1; evening(o, night, 3.5, 0xffe6c0, .12, 9);
    } },
  { name: 'Officers’ Row, Fort Lawton', lat: ROW[0], lon: ROW[1], look: rowLook, build: officers, fit: settle, spots: HOUSES.map((h) => spot(h.at, 8)), body: HOUSES.map((h) => ringAt(h.at, h.look - rowLook, h.ring)),
    move(o, t, night) { evening(o, night, 3, 0xffd9a0, .1, 6); const f = o.getObjectByName('flag')!; f.rotation.y = .5 + .16 * Math.sin(t * .7) + .06 * Math.sin(t * 3.1); f.scale.z = .9 + .4 * Math.sin(t * 2.3); } },
  { name: 'Fort Lawton Radar Dome', lat: 47.657658, lon: -122.413069, look: 270, clear: 4, build: radome, body: [ngon(6.4, 8, tau / 16)],
    move: (o, t, night) => { shine(o, night, 1 + 4 * Math.max(0, Math.cos(t * 2.6)) ** 6); flood(o, night, 0xdfe6f2, .1, 60); } },
  { name: 'Fort Lawton Chapel', lat: 47.655752, lon: -122.412902, look: 314, clear: 6, build: chapel, body: [span(-5.9, 5.9, -14.4, 10.4), span(-2, 2, -16.2, -14.4), span(-3.1, 3.1, 10.4, 14.6)],
    move: (o, _, night) => evening(o, night, 3, 0xffe2b4, .1, 12) },
  { name: 'Fort Lawton Guard House and Band Barracks', lat: POST[0], lon: POST[1], look: postLook, build: post, fit: settle, spots: [spot(GUARD, 5), spot(BAND, 5), spot(SHELTER, 5)],
    body: [ringAt(GUARD, 139 - postLook, span(-6.8, 6.8, -8.2, 8)), ringAt(BAND, 0, span(-10.2, 10.2, -7.9, 5.3)), ringAt(SHELTER, 109 - postLook, span(-11, 11, 1.2, 1.7))], move: (o, _, night) => evening(o, night, 3, 0xffd9a0, .1, 6) },
];
