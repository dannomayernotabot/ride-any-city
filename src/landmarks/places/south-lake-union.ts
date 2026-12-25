import * as THREE from 'three';
import type { Sound } from '../../audio';
import { beams } from '../../scene/lamps';
import { Act, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS, type Me, type Walkers } from '../../scene/walkers';
import { bit } from '../../scene/wear';
import { clamp, hash, mix } from '../../shared/geo';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { flood, group, made, type P2, type P3, rect, shine } from '../kit';

// South Lake Union: the streetcar up Terry Avenue with its stops and two cars, and three brick landmarks: the Terry Avenue
// Building, the Van Vorst Building and the front of the Troy Laundry. Outlines, track and platforms are from OpenStreetMap,
// the details were measured in free photographs. On Westlake and Fairview the trams of the traffic run already, so nothing is drawn twice there.
// All plans are in metres east (x) and south (z) of Terry Avenue North and Harrison Street.

const spot = (x: number, z: number) => ({ lat: 47.6224 - z / 111320, lon: -122.3371 + x / 75038 });
const pi = Math.PI, tau = pi * 2;
const UP: P3 = [0, 1, 0], DOWN: P3 = [0, -1, 0], NORTH: P3 = [0, 0, -1], SOUTH: P3 = [0, 0, 1], EAST: P3 = [1, 0, 0], WEST: P3 = [-1, 0, 0];
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: P3, or: P3 = UP): P3 => { const l = Math.sqrt(dot(a, a)); return l > 1e-7 ? [a[0] / l, a[1] / l, a[2] / l] : or; };
const tones = new Map<number, P3>();
const tone = (c: number) => { let t = tones.get(c); if (!t) { const k = new THREE.Color(c); tones.set(c, (t = [k.r, k.g, k.b])); } return t; };
/** A colour that much lighter or darker, in steps. */
const tint = (c: number, k: number) => new THREE.Color(c).multiplyScalar(Math.round(k * 12) / 12).getHex();

/** Letters of plain strokes on a grid of four by six. */
const GLYPH: Record<string, string> = {
  A: '00 26 40,12 32', B: '00 06 36 45 44 33 42 41 30 00,03 33', C: '45 36 16 05 01 10 30 41', D: '00 06 26 44 42 20 00', E: '46 06 00 40,03 33', G: '45 36 16 05 01 10 30 41 43 23', H: '00 06,40 46,03 43', I: '20 26', K: '00 06,46 02,13 40', L: '06 00 40', M: '00 06 23 46 40', N: '00 06 40 46',
  O: '10 01 05 16 36 45 41 30 10', P: '00 06 36 45 44 33 03', R: '00 06 36 45 44 33 03,23 40', S: '45 36 16 05 04 13 33 42 41 30 10 01', T: '20 26,06 46', U: '06 01 10 30 41 46', V: '06 20 46', W: '06 10 24 30 46', Y: '06 23 46,23 20', '&': '40 14 15 26 35 34 02 01 10 20 42', 0: '10 01 05 16 36 45 41 30 10', 1: '15 26 20', 3: '05 16 36 45 44 33 13,33 42 41 30 10 01',
};

/** Gathers corners, four for each face. Each belongs to something: a spot on the ground, or a part of the streetcar. */
class Pen {
  pos: number[] = []; nor: number[] = []; col: number[] = []; own: number[] = []; uv: number[] = []; index: number[] = []; at = 0;
  /** Which piece of the picture of rooms lies on the faces that follow: left, bottom, right, top. */
  piece: number[] | null = null;
  /** Four corners in a row around the edge. out: which way it looks. */
  quad(a: P3, b: P3, c: P3, d: P3, colour: number, out: P3, n?: P3[], own?: number[]): this {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.sqrt(x * x + y * y + z * z);
    if (l > 1e-7) { x /= l; y /= l; z /= l; } else [x, y, z] = out;
    const turn = x * out[0] + y * out[1] + z * out[2] < 0, t = tone(colour), first = this.own.length, m = d === c ? 3 : 4, { pos, nor, col, index } = this; if (turn) { x = -x; y = -y; z = -z; }
    for (let i = 0; i < m; i++) {
      const p = i === 0 ? a : i === 1 ? b : i === 2 ? c : d, q = n?.[i]; pos.push(p[0], p[1], p[2]); if (q) nor.push(q[0], q[1], q[2]); else nor.push(x, y, z);
      col.push(t[0], t[1], t[2]); this.own.push(own ? own[i] : this.at); if (this.piece) this.uv.push(this.piece[i === 1 || i === 2 ? 2 : 0], this.piece[i > 1 ? 3 : 1]);
    }
    if (turn) index.push(first, first + 2, first + 1); else index.push(first, first + 1, first + 2); if (m > 3) { if (turn) index.push(first, first + 3, first + 2); else index.push(first, first + 2, first + 3); }
    return this;
  }
  /** A box; its underside is left out unless it hangs. */
  block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number, hangs = false): this {
    const a: P3 = [x0, y0, z0], b: P3 = [x1, y0, z0], d: P3 = [x1, y0, z1], e: P3 = [x0, y0, z1], f: P3 = [x0, y1, z0], g: P3 = [x1, y1, z0], h: P3 = [x1, y1, z1], i: P3 = [x0, y1, z1];
    this.quad(f, g, h, i, c, UP); if (hangs) this.quad(a, b, d, e, c, DOWN);
    return this.quad(a, b, g, f, c, NORTH).quad(e, d, h, i, c, SOUTH).quad(a, e, i, f, c, WEST).quad(b, d, h, g, c, EAST);
  }
  /** A round bar. */
  tube(a: P3, b: P3, r: number, c: number, n = 6, r1 = r, own?: P2): this {
    const k = unit(add(b, a, -1)), s = unit(cross(k, Math.abs(k[1]) < 0.9 ? UP : EAST)), t = cross(k, s), who = own && [own[0], own[0], own[1], own[1]];
    let d: P3 = [s[0], s[1], s[2]];
    for (let i = 1; i <= n; i++) { const q = (i / n) * tau, u = Math.cos(q), v = Math.sin(q), e: P3 = [s[0] * u + t[0] * v, s[1] * u + t[1] * v, s[2] * u + t[2] * v]; this.quad(add(a, d, r), add(a, e, r), add(b, e, r1), add(b, d, r1), c, d, [d, e, e, d], who); d = e; }
    return this;
  }
  /** Bars from point to point. */
  wire(p: P3[], r: number, c: number, n = 5): this { for (let i = 1; i < p.length; i++) this.tube(p[i - 1], p[i], r, c, n); return this; }
  /** A round body: pairs of radius and height, from the bottom up. */
  turned(x: number, y: number, z: number, line: P2[], c: number, n = 10): this {
    const round = Array.from({ length: n + 1 }, (_, k): P2 => [Math.cos((k / n) * tau), Math.sin((k / n) * tau)]);
    for (let j = 1; j < line.length; j++) {
      const [r0, y0] = line[j - 1], [r1, y1] = line[j], l = Math.hypot(r1 - r0, y1 - y0) || 1, h = (y1 - y0) / l, up = (r0 - r1) / l, no = round.map(([u, v]): P3 => [u * h, up, v * h]), low = round.map(([u, v]): P3 => [x + u * r0, y + y0, z + v * r0]), top = round.map(([u, v]): P3 => [x + u * r1, y + y1, z + v * r1]);
      // A round that ends in a point is closed with three corners.
      for (let i = 0; i < n; i++) if (r1 < 0.011) this.quad(low[i], low[i + 1], top[i], top[i], c, no[i], [no[i], no[i + 1], no[i]]); else this.quad(low[i], low[i + 1], top[i + 1], top[i], c, no[i], [no[i], no[i + 1], no[i + 1], no[i]]);
    }
    return this;
  }
  /** A round disc that looks along out. */
  disc(m: P3, r: number, c: number, out: P3, n = 10): this {
    const s = unit(cross(out, Math.abs(out[1]) < 0.9 ? UP : EAST)), t = cross(out, s), at = (i: number) => add(add(m, s, Math.cos((i / n) * tau) * r), t, Math.sin((i / n) * tau) * r);
    for (let i = 0; i < n; i++) { const b = at(i + 1); this.quad(m, at(i), b, b, c, out); } return this;
  }
  /** A word. at: from metres along it, counted from its middle, and up, to a point. */
  text(words: string, h: number, c: number, out: P3, at: (u: number, v: number) => P3, thick = 0.17): this {
    const k = h / 6, step = (q: string) => (q === ' ' ? 3.2 : q === 'I' || q === '1' ? 2.9 : 5.7), wide = [...words].reduce((s, q) => s + step(q), -1.7); let x = -wide / 2;
    for (const q of words) {
      for (const line of (GLYPH[q] ?? '').split(',')) { const p = line ? line.split(' ').map((g): P2 => [(x + +g[0] - (step(q) < 3 ? 1.4 : 0)) * k, +g[1] * k]) : [];
        for (let i = 1; i < p.length; i++) { const [a, b] = p[i - 1], [d, e] = p[i], l = Math.hypot(d - a, e - b), u = ((d - a) / l) * h * thick * 0.5, v = ((e - b) / l) * h * thick * 0.5; this.quad(at(a - u * 0.6 - v, b - v * 0.6 + u), at(a - u * 0.6 + v, b - v * 0.6 - u), at(d + u * 0.6 + v, e + v * 0.6 - u), at(d + u * 0.6 - v, e + v * 0.6 + u), c, out); } }
      x += step(q);
    }
    return this;
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', this.pos], ['normal', this.nor], ['color', this.col]] as [string, number[]][]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
    if (this.uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.index); return g;
  }
}

/** Real panes one can look through. */
const pane = (g: THREE.BufferGeometry) => new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, forceSinglePass: true, roughness: 0.06, metalness: 0.4, envMapIntensity: 1.25, side: THREE.DoubleSide }));

// ---- Rooms behind windows: one picture with eight pieces. A window shows one of them, so it is lit or dark as a whole. ----

const ROOM = { office: 0, meeting: 1, tavern: 2, blinds: 3, hall: 4, shut: 5, dark: 6, lamp: 7 } as const;
type Room = keyof typeof ROOM;
let painted: THREE.CanvasTexture | undefined;
function rooms(): THREE.CanvasTexture {
  if (painted) return painted;
  const k = document.createElement('canvas'), g = k.getContext('2d')!, S = 256; k.width = S * 4; k.height = S * 2;
  let ox = 0, oy = 0; const fill = (c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(ox + p[i], oy + p[i + 1]); g.fill(); }, box = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(ox + x, oy + y, w, h); };
  const glow = (x: number, y: number, r: number, c: string) => { const q = g.createRadialGradient(ox + x, oy + y, 0, ox + x, oy + y, r); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(ox + x - r, oy + y - r, r * 2, r * 2); };
  /** Somebody at the back of the room. */
  const body = (x: number, y: number, h: number, c: string) => { g.fillStyle = c; g.beginPath(); g.ellipse(ox + x, oy + y - h * 0.86, h * 0.09, h * 0.12, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(ox + x, oy + y - h * 0.35, h * 0.17, h * 0.4, 0, 0, 7); g.fill(); };
  /** A room as one sees it from the street: the ceiling, both sides, the wall at the back. */
  const room = (n: number, top: string, wall: string, side: string, low: string) => { ox = (n % 4) * S; oy = (n >> 2) * S; g.save(); g.beginPath(); g.rect(ox, oy, S, S); g.clip(); box(wall, 0, 0, S, S); fill(top, 0, 0, S, 0, 208, 84, 48, 84); fill(side, 0, 0, 48, 84, 48, 214, 0, S); fill(side, S, 0, 208, 84, 208, 214, S, S); fill(low, 0, S, 48, 214, 208, 214, S, S); };
  const strips = (c: string) => { for (const x of [-0.62, 0, 0.62]) for (const [a, b] of [[8, 30], [40, 56], [64, 76]]) { const w = (y: number) => 128 - y * 0.57, u = (y: number, e: number) => 128 + (x + e * 0.09) * w(y); fill(c, u(a, -1), a, u(a, 1), a, u(b, 1), b, u(b, -1), b); } };
  room(0, '#a8895c', '#c9a873', '#8d7048', '#4a3a26'); strips('#fff1cf'); box('#7a6040', 58, 128, 62, 86); for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) box(['#5a3428', '#38506a', '#a8895c', '#3f5a42'][(i + j * 3) % 4], 61 + j * 6.4, 131 + i * 21, 5, 15); box('#e8d3a4', 136, 112, 56, 34); box('#6d5b47', 140, 116, 48, 26); box('#3a2f24', 0, 206, 256, 14); for (const x of [22, 96, 176, 226]) { box('#1d1f22', x, 178, 32, 22); box('#7d97a8', x + 2, 180, 28, 18); } body(150, 214, 74, '#3b3230'); g.restore();
  room(1, '#b9a888', '#d8c8a8', '#a3916f', '#5d4f3b'); strips('#fff6e2'); for (const [x, c] of [[62, '#8a4a34'], [104, '#3f6a78'], [146, '#b98a3a']] as const) { box('#2c261f', x - 2, 112, 38, 50); box(c, x, 114, 34, 46); box('#e4d6b4', x + 6, 130, 18, 12); } box('#6b4e31', 30, 200, 196, 12); body(82, 216, 70, '#2f3a48'); body(178, 216, 72, '#5b3a34'); body(206, 216, 66, '#33363a'); g.restore();
  room(2, '#3d2413', '#8a5128', '#4f2d16', '#2b1a0f'); box('#4a2a15', 56, 104, 144, 92); for (let i = 0; i < 3; i++) { box('#c98a3e', 56, 126 + i * 26, 144, 3); for (let j = 0; j < 22; j++) box(['#e0a850', '#7a9a52', '#b7602e', '#f0d49a'][(i * 5 + j * 7) % 4], 59 + j * 6.4, 126 + i * 26 - 8 - ((j * 13) % 9), 3.4, 8 + ((j * 13) % 9)); } box('#2a180d', 0, 204, 256, 20); for (const x of [30, 78, 128, 178, 226]) { box('#1a120b', x - 0.7, 0, 1.4, 62); glow(x, 72, 46, 'rgba(255,190,105,.85)'); g.fillStyle = '#fff0cc'; g.beginPath(); g.arc(ox + x, oy + 70, 6.5, 0, 7); g.fill(); } body(52, 222, 78, '#2a1a12'); body(104, 222, 70, '#40281a'); body(196, 222, 76, '#23262b'); g.restore();
  room(3, '#cda86a', '#e0bf84', '#c49f62', '#7b6240'); glow(128, 60, 150, 'rgba(255,240,205,.55)'); for (let y = 0; y < 168; y += 8) { box('#f0d6a2', 0, y, S, 5); box('#a8834e', 0, y + 5, S, 3); } box('#8a6b40', 0, 168, S, 5); box('#5a452c', 60, 184, 50, 30); body(172, 226, 60, '#54402c'); g.restore();
  room(4, '#2a241c', '#3c3226', '#241e17', '#15120d'); box('#a07a44', 104, 104, 44, 110); glow(126, 128, 92, 'rgba(255,200,120,.6)'); box('#e9bf7c', 112, 112, 28, 102); g.restore();
  room(5, '#0b0d0e', '#0d0f10', '#090a0b', '#060707'); for (let y = 0; y < 104; y += 8) { box('#202427', 0, y, S, 5); box('#0e1011', 0, y + 5, S, 3); } g.restore();
  room(6, '#0c0e0f', '#121516', '#0a0b0c', '#070808'); box('#191d1f', 64, 100, 40, 64); box('#0d0f10', 128, 150, 70, 64); g.restore();
  ox = S * 3; oy = S; box('#ffd9a0', 0, 0, S, S);
  painted = new THREE.CanvasTexture(k); painted.colorSpace = THREE.SRGBColorSpace; painted.anisotropy = 8; return painted;
}
/** Windows and lamps of a house in one mesh. By day they mirror the sky, and at night one looks into the rooms. */
const panes = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, emissiveMap: rooms(), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.07, metalness: 0.85, side: THREE.DoubleSide })); m.receiveShadow = m.userData.lamp = true; return m; };

// ---- Brick walls. ----

interface Kit { brick: Pen; trim: Pen; glass: Pen }
type Hole = [u0: number, u1: number, v0: number, v1: number];
interface Sash {
  frame: number; nx: number; ny: number; deep?: number; wide?: number; /** A thicker bar across, as a share of the height. */ rail?: number; /** An arch: how much higher its middle lies than its ends. */ rise?: number;
  room: Room; /** The opening whose room is seen, if several windows look into one. */ of?: Hole; /** Without the depth of the wall around it. */ bare?: boolean;
}
/** Points of a flat arch from left to right. v: the height of its ends. out: so much farther out. */
const bow = (um: number, half: number, v: number, rise: number, n: number, out = 0): P2[] => { const R = (half * half + rise * rise) / (2 * rise), t = Math.asin(Math.min(1, half / R)); return Array.from({ length: n + 1 }, (_, i): P2 => { const a = t * ((2 * i) / n - 1); return [um + Math.sin(a) * (R + out), v + rise - R + Math.cos(a) * (R + out)]; }); };

/** One side of a building: u to the right for who stands before it, v up, w out of the wall. */
class Side {
  constructor(private k: Kit, private o: P3, private r: P3, readonly n: P3, private wall_: number) {}
  p(u: number, v: number, w = 0): P3 { const { o, r, n } = this; return [o[0] + r[0] * u + n[0] * w, o[1] + v, o[2] + r[2] * u + n[2] * w]; }
  flat(pen: Pen, u0: number, u1: number, v0: number, v1: number, w: number, c: number, out = this.n) { pen.quad(this.p(u0, v0, w), this.p(u1, v0, w), this.p(u1, v1, w), this.p(u0, v1, w), c, out); return this; }
  /** Something flat that stands out from the wall. */
  slab(pen: Pen, u0: number, u1: number, v0: number, v1: number, w0: number, w1: number, c: number) {
    this.flat(pen, u0, u1, v0, v1, w1, c); const { r } = this;
    pen.quad(this.p(u0, v0, w0), this.p(u1, v0, w0), this.p(u1, v0, w1), this.p(u0, v0, w1), c, DOWN).quad(this.p(u0, v1, w0), this.p(u1, v1, w0), this.p(u1, v1, w1), this.p(u0, v1, w1), c, UP);
    pen.quad(this.p(u0, v0, w0), this.p(u0, v0, w1), this.p(u0, v1, w1), this.p(u0, v1, w0), c, [-r[0], 0, -r[2]]).quad(this.p(u1, v0, w0), this.p(u1, v0, w1), this.p(u1, v1, w1), this.p(u1, v1, w0), c, r);
    return this;
  }
  /** Brick from u0 to u1 with openings left free. */
  brick(u0: number, u1: number, v0: number, v1: number, holes: Hole[] = [], w = 0, c = this.wall_) {
    const cuts = (a: number, b: number, all: number[]) => [...new Set([a, b, ...all.filter((q) => q > a && q < b)])].sort((p, q) => p - q), us = cuts(u0, u1, holes.flatMap((h) => [h[0], h[1]]));
    // Strips from window to window, and in each of them only the cuts it needs.
    for (let i = 1; i < us.length; i++) { const a = (us[i] + us[i - 1]) / 2, mine = holes.filter((h) => a > h[0] && a < h[1]), vs = cuts(v0, v1, mine.flatMap((h) => [h[2], h[3]])); for (let j = 1; j < vs.length; j++) { const b = (vs[j] + vs[j - 1]) / 2; if (!mine.some((h) => b > h[2] && b < h[3])) this.flat(this.k.brick, us[i - 1], us[i], vs[j - 1], vs[j], w, c); } }
    return this;
  }
  /** A pane, with the piece of its room that is seen through it. A room given from right to left is mirrored. */
  glass([u0, u1, v0, v1]: Hole, w: number, room: Room, of: Hole = [u0, u1, v0, v1]) {
    const g = this.k.glass, n = ROOM[room], x = (n % 4) / 4, y = 0.5 - (n >> 2) / 2, s = (u: number) => x + 0.004 + 0.242 * ((u - of[0]) / (of[1] - of[0])), t = (v: number) => y + 0.008 + 0.484 * ((v - of[2]) / (of[3] - of[2]));
    g.piece = [s(u0), t(v0), s(u1), t(v1)]; return this.flat(g, u0, u1, v0, v1, w, 0x67737b);
  }
  /** A lamp on the wall. */
  lamp(u0: number, u1: number, v0: number, v1: number, w0: number, w1: number) { this.k.glass.piece = [0.8, 0.1, 0.9, 0.3]; return this.slab(this.k.glass, u0, u1, v0, v1, w0, w1, 0xd8cdb8); }
  /** What is in an opening: the depth of the wall, a frame with bars, the glass. */
  sash(h: Hole, s: Sash, w = 0) {
    const [u0, u1, v0, v1] = h, { brick, trim } = this.k, d = w - (s.deep ?? 0.16), f = s.wide ?? 0.07, { r } = this, um = (u0 + u1) / 2, half = (u1 - u0) / 2, vs = v1 - (s.rise ?? 0), c = this.wall_, line = s.rise ? bow(um, half, vs, s.rise, 8) : null, R = s.rise ? (half * half + s.rise * s.rise) / (2 * s.rise) : 0, top = (u: number) => (s.rise ? v1 - R + Math.sqrt(R * R - (u - um) ** 2) : v1);
    if (!s.bare) {
      brick.quad(this.p(u0, v0, w), this.p(u0, vs, w), this.p(u0, vs, d), this.p(u0, v0, d), c, r).quad(this.p(u1, v0, w), this.p(u1, vs, w), this.p(u1, vs, d), this.p(u1, v0, d), c, [-r[0], 0, -r[2]]).quad(this.p(u0, v0, w), this.p(u1, v0, w), this.p(u1, v0, d), this.p(u0, v0, d), c, UP);
      if (!line) brick.quad(this.p(u0, v1, w), this.p(u1, v1, w), this.p(u1, v1, d), this.p(u0, v1, d), c, DOWN);
    }
    if (line) for (let i = 1; i < line.length; i++) { const [a, b] = line[i - 1], [e, g] = line[i]; brick.quad(this.p(a, b, w), this.p(e, g, w), this.p(e, v1, w), this.p(a, v1, w), c, this.n).quad(this.p(a, b, w), this.p(e, g, w), this.p(e, g, d), this.p(a, b, d), c, DOWN); trim.quad(this.p(a, b, d + 0.05), this.p(e, g, d + 0.05), this.p(e, g - f, d + 0.05), this.p(a, b - f, d + 0.05), s.frame, this.n); }
    this.glass(h, d, s.room, s.of);
    this.slab(trim, u0, u0 + f, v0, vs, d, d + 0.06, s.frame).slab(trim, u1 - f, u1, v0, vs, d, d + 0.06, s.frame).slab(trim, u0 + f, u1 - f, v0, v0 + f, d, d + 0.06, s.frame); if (!line) this.slab(trim, u0 + f, u1 - f, v1 - f, v1, d, d + 0.06, s.frame);
    for (let i = 1; i < s.nx; i++) { const u = mix(u0 + f, u1 - f, i / s.nx); this.flat(trim, u - 0.018, u + 0.018, v0 + f, top(u) - f, d + 0.025, s.frame); }
    for (let i = 1; i < s.ny; i++) { const v = mix(v0 + f, v1 - f, i / s.ny); if (v < vs + 0.01) this.flat(trim, u0 + f, u1 - f, v - 0.018, v + 0.018, d + 0.028, s.frame); }
    if (s.rail) { const v = mix(v0, v1, s.rail); this.slab(trim, u0 + f, u1 - f, v - 0.045, v + 0.045, d, d + 0.05, s.frame); }
    return this;
  }
  /** Any outline, filled. */
  shape(pen: Pen, line: P2[], w: number, c: number, out = this.n) {
    for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(line.map(([u, v]) => new THREE.Vector2(u, v)), [])) { const q = this.p(line[d][0], line[d][1], w); pen.quad(this.p(...line[a], w), this.p(...line[b], w), q, q, c, out); }
    return this;
  }
  /** A ring of stones or upright bricks over an opening, in turn of these colours. */
  arch(pen: Pen, um: number, half: number, v: number, rise: number, thick: number, w0: number, w1: number, c: number[], n = 9) {
    const a = bow(um, half, v, rise, n), b = bow(um, half, v, rise, n, thick), q = (p: P2, w: number) => this.p(p[0], p[1], w);
    for (let i = 0; i < n; i++) { const k = c[(i * 5 + Math.round(Math.abs(um) * 3)) % c.length]; pen.quad(q(a[i], w1), q(a[i + 1], w1), q(b[i + 1], w1), q(b[i], w1), k, this.n).quad(q(b[i], w0), q(b[i + 1], w0), q(b[i + 1], w1), q(b[i], w1), k, UP).quad(q(a[i], w0), q(a[i + 1], w0), q(a[i + 1], w1), q(a[i], w1), k, DOWN); }
    for (const i of [0, n]) pen.quad(q(a[i], w0), q(b[i], w0), q(b[i], w1), q(a[i], w1), c[0], i ? this.r : [-this.r[0], 0, -this.r[2]]);
    return this;
  }
  /** Stones along the top of a wall, following its outline from left to right, closed at both ends. */
  coping(line: P2[], h: number, w0: number, w1: number, tones: number | number[]) {
    const { trim } = this.k, { r, n } = this, all = [tones].flat(), back: P3 = [-n[0], 0, -n[2]], way = (a: P2, b: P2): P2 => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
    const over = line.map((p, i): P2 => { const a = i ? way(line[i - 1], p) : way(p, line[1]), b = i < line.length - 1 ? way(p, line[i + 1]) : a, k = h / Math.max(0.4, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]; }), q = (p: P2, w: number) => this.p(p[0], p[1], w);
    for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], d = over[i], e = over[i - 1], [x, y] = way(a, b), up: P3 = [r[0] * x, y, r[2] * x], c = all[(i * 5) % all.length]; trim.quad(q(a, w1), q(b, w1), q(d, w1), q(e, w1), c, n).quad(q(a, w0), q(b, w0), q(d, w0), q(e, w0), c, back).quad(q(e, w0), q(d, w0), q(d, w1), q(e, w1), c, up).quad(q(a, w0), q(b, w0), q(b, w1), q(a, w1), c, [-up[0], -up[1], -up[2]]); }
    for (const i of [0, line.length - 1]) trim.quad(q(line[i], w0), q(over[i], w0), q(over[i], w1), q(line[i], w1), all[0], i ? r : [-r[0], 0, -r[2]]);
    return this;
  }
  text(pen: Pen, words: string, h: number, u: number, v: number, w: number, c: number, thick?: number) { pen.text(words, h, c, this.n, (a, b) => this.p(u + a, v + b, w), thick); return this; }
}
const kitOf = (): Kit => ({ brick: new Pen(), trim: new Pen(), glass: new Pen() });
/** The four sides of a box of w by d around the origin: front, the side on the right hand, back, the one on the left. */
const sidesOf = (k: Kit, w: number, d: number, c: number, sides = c) => [new Side(k, [0, 0, -d / 2], WEST, NORTH, c), new Side(k, [-w / 2, 0, 0], SOUTH, WEST, sides), new Side(k, [0, 0, d / 2], EAST, SOUTH, sides), new Side(k, [w / 2, 0, 0], NORTH, EAST, sides)];
/** The meshes of a building, in one group that fit() sets on the sidewalk before the door. */
const house = (k: Kit) => group(group(made([k.brick.geometry()], 'brick'), made([k.trim.geometry()], 'stone'), panes(k.glass.geometry())));
const sit = (reach: number, look: number): Landmark['fit'] => (o, land) => { const a = (look * pi) / 180, h = land(o.position.x + Math.sin(a) * reach, o.position.z - Math.cos(a) * reach); if (h !== null) o.children[0].position.y = h - o.position.y + 0.19; };
/** Low houses between high ones: from far away nobody sees them. */
const near = (far: number): Landmark['visit'] => (o, _t, _n, x, z) => { o.visible = Math.hypot(x, z) < far; return false; };

// ---- The Terry Avenue Building of 1915, a warehouse of two floors. ----

const TERRY: P2 = [23.65, 96.45], TW = 18.5, TD = 36.9;
function terry(): THREE.Object3D {
  const BRICK = 0x9c7463, PIER = 0x977060, UPRIGHT = 0xa67862, STONE = 0xd9d3c4, IRON = 0x161d1c, GREEN = 0x1b2925, MORTAR = 0x8b877d, k = kitOf(), { brick, trim } = k, [front, court, back, north] = sidesOf(k, TW, TD, BRICK), H = TW / 2, low = -2.5, top = 9.95;
  const piers = [-8.8, -4.4, 0, 4.4, 8.8], holes: Hole[] = [];
  /** A star of iron that holds a beam, in a diamond of mortar. */
  const anchor = (u: number, v: number) => front.shape(trim, [[u - 0.15, v], [u, v - 0.15], [u + 0.15, v], [u, v + 0.15]], 0.012, MORTAR).shape(trim, Array.from({ length: 10 }, (_, i): P2 => { const a = (i / 10) * tau + pi / 2, r = i % 2 ? 0.045 : 0.11; return [u + Math.cos(a) * r, v + Math.sin(a) * r]; }), 0.035, 0x37373a);
  piers.slice(1).forEach((p, i) => {
    const a = piers[i] + 0.44, b = p - 0.44, w = (b - a - 0.6) / 3, at = (q: number) => a + 0.1 + q * (w + 0.2), d = -0.2;
    // Both floors: one frame of green wood for three windows, with broad posts between them.
    for (const [v0, v1, room] of [[5.1, 8, (['tavern', 'tavern', 'hall', 'tavern'] as const)[i]], [1.25, 3.35, (['office', 'dark', 'tavern', 'hall'] as const)[i]]] as const) {
      const h: Hole = [a, b, v0, v1]; holes.push(h); front.sash(h, { frame: GREEN, nx: 1, ny: 1, deep: 0.2, wide: 0.1, room, of: i % 2 ? [b, a, v0, v1] : h });
      for (const q of [1, 2]) front.slab(trim, at(q) - 0.2, at(q), v0, v1, d, d + 0.13, GREEN);
      for (const q of [0, 1, 2]) {
        const u = at(q), e = u + w, m = (v0 + v1) / 2; if (i === 3 && q === 1 && v0 < 2) continue;
        for (const [x0, x1] of [[u, u + 0.05], [e - 0.05, e]]) front.flat(trim, x0, x1, v0 + 0.1, v1 - 0.1, d + 0.04, GREEN); front.slab(trim, u, e, m - 0.045, m + 0.045, d, d + 0.07, GREEN);
        for (const x of [1, 2]) front.flat(trim, u + (w * x) / 3 - 0.016, u + (w * x) / 3 + 0.016, v0 + 0.1, v1 - 0.1, d + 0.03, GREEN); for (const y of [1, 2, 4, 5]) { const v = mix(v0 + 0.1, v1 - 0.1, y / 6); front.flat(trim, u + 0.05, e - 0.05, v - 0.016, v + 0.016, d + 0.032, GREEN); }
      }
    }
    // Upright bricks over the windows and as a sill, steel over the ones below.
    front.slab(brick, a, b, 8, 8.24, 0, 0.018, UPRIGHT).slab(brick, a - 0.02, b + 0.02, 4.9, 5.1, 0, 0.08, UPRIGHT).slab(trim, a, b, 3.35, 3.47, 0, 0.04, IRON);
    // A grey line around a field between the floors.
    for (const [x0, x1, y0, y1] of [[a + 0.25, b - 0.25, 4.12, 4.19], [a + 0.25, b - 0.25, 4.65, 4.72], [a + 0.25, a + 0.32, 4.19, 4.65], [b - 0.32, b - 0.25, 4.19, 4.65]]) front.slab(trim, x0, x1, y0, y1, 0, 0.02, MORTAR); front.flat(brick, a + 0.32, b - 0.32, 4.19, 4.65, 0.008, 0xa47c69);
    for (const q of [0.2, 0.5, 0.8]) { anchor(mix(a, b, q), 8.52); anchor(mix(a, b, q), 3.98); }
    // The awning: two arms, an edge and thin slats, all of steel.
    front.slab(trim, a - 0.1, b + 0.1, 3.62, 3.8, 1.42, 1.5, IRON); for (const u of [a - 0.1, (a + b) / 2, b + 0.02]) front.slab(trim, u, u + 0.08, 3.6, 3.78, 0.04, 1.42, IRON); for (let q = 0; q < 6; q++) front.slab(trim, a, b, 3.74, 3.77, 0.12 + q * 0.22, 0.26 + q * 0.22, 0x222b2a);
    // Below: panels of boards between the same posts, and the door of the last bay.
    const door = i === 3, u1 = at(1), u2 = u1 + w; holes.push([a, b, low, 1.25]); for (const [x0, x1] of door ? [[a, u1], [u2, b]] : [[a, b]]) { front.slab(trim, x0, x1, low, 1.25, -0.2, -0.05, GREEN).slab(trim, x0, x1, 1.17, 1.27, -0.05, 0.02, GREEN).slab(trim, x0, x1, low, 0.3, -0.05, 0.02, GREEN); for (const v of [0.48, 0.66, 0.84, 1.02]) front.flat(trim, x0, x1, v, v + 0.012, -0.045, 0x141f1c); }
    for (const q of [1, 2]) front.slab(trim, at(q) - 0.2, at(q), 0.3, 1.17, -0.05, 0, GREEN);
    if (door) { front.sash([u1, u2, 0.1, 2.62], { frame: GREEN, nx: 1, ny: 1, deep: 0.16, wide: 0.13, room: 'hall', bare: true }).slab(trim, u1, u2, 2.58, 2.7, -0.2, -0.08, GREEN).slab(trim, u2 - 0.2, u2 - 0.16, 1, 1.5, -0.1, -0.03, 0xb9b6ac).slab(trim, u1 - 0.06, u2 + 0.06, low, 0.1, -0.2, 0.3, 0x8b8880).text(trim, '310', 0.2, (u1 + u2) / 2, 2.86, -0.17, STONE); }
  });
  front.brick(-H, H, low, top, holes);
  for (const p of piers) {
    const e = Math.abs(p) > 8 ? 0.45 : 0.42; front.slab(brick, p - e, p + e, low, 8.88, 0, 0.13, PIER).slab(trim, p - e - 0.03, p + e + 0.03, low, 1.25, 0, 0.19, GREEN).slab(brick, p - e, p + e, 9.18, top, 0, 0.09, PIER);
    front.shape(trim, [[p - 0.17, 8.88], [p + 0.17, 8.88], [p + 0.08, 8.2], [p - 0.08, 8.2]], 0.15, STONE).slab(trim, p - e - 0.04, p + e + 0.04, 8.87, 9.19, 0, 0.28, STONE);
    // A plain grey box with a lamp in it.
    front.slab(trim, p - 0.17, p + 0.17, 3.42, 3.76, 0.13, 0.36, 0x8d9294).lamp(p - 0.11, p + 0.11, 3.405, 3.43, 0.17, 0.32);
  }
  front.slab(trim, -H - 0.1, H + 0.1, 8.88, 9.18, -0.1, 0.17, STONE);
  // The parapet rises to a flat gable over the first and the last bay.
  const line: P2[] = [[-H, top], [-8.1, top], [-6.6, top + 0.52], [-5.1, top], [5.1, top], [6.6, top + 0.52], [8.1, top], [H, top]];
  for (const s of [-1, 1]) { front.shape(brick, [[s * 6.6 - 1.5, top], [s * 6.6 + 1.5, top], [s * 6.6, top + 0.52]], 0, BRICK).shape(trim, ([[-0.17, 0.17], [0, 0.21], [0.17, 0.17], [0.17, -0.06], [0, -0.22], [-0.17, -0.06]] as P2[]).map(([u, v]): P2 => [s * 6.6 + u, 9.98 + v]), 0.03, STONE); }
  front.coping(line, 0.2, -0.36, 0.12, STONE); front.shape(brick, line, -0.33, BRICK, SOUTH).flat(brick, -H, H, 9.2, top, -0.33, BRICK, SOUTH);
  // The side to the court: a wall of bricks, dark windows under hoods, a deep canopy over the doors.
  const E = TD / 2, u0 = (u: number) => u - E, up: Hole[] = [8.1, 12.9, 17.7, 23.5, 29].map((u): Hole => [u0(u), u0(u + 2.7), 5.15, 7.65]), doors: Hole[] = [8.4, 13.2, 18].map((u): Hole => [u0(u), u0(u + 2.4), 0.35, 3.3]);
  court.brick(-E, E, low, top, [...up, ...doors]);
  up.forEach((h, i) => court.sash(h, { frame: 0x111615, nx: 2, ny: 1, deep: 0.24, wide: 0.1, room: (['tavern', 'tavern', 'tavern', 'hall', 'shut'] as const)[i] }).slab(trim, h[0] - 0.15, h[1] + 0.15, 7.65, 7.78, 0, 0.62, IRON).slab(trim, h[0] - 0.15, h[1] + 0.15, 7.78, 8.02, 0.54, 0.62, IRON).slab(trim, h[0], h[1], 5.02, 5.15, 0, 0.08, 0x7a4f43));
  doors.forEach((h, i) => { court.sash(h, { frame: 0x15201d, nx: 2, ny: 1, rail: 0.82, deep: 0.3, wide: 0.09, room: i === 1 ? 'hall' : 'tavern' }); const m = (h[0] + h[1]) / 2; court.slab(trim, m - 0.07, m + 0.07, h[2], 2.75, -0.3, -0.2, 0x15201d); for (const s of [-1, 1]) court.slab(trim, m + s * 0.16 - 0.02, m + s * 0.16 + 0.02, 1.1, 2.0, -0.2, -0.13, 0xb9b6ac); });
  { const a = u0(6.6), b = u0(22), v = 4.25; court.slab(trim, a, b, v - 0.24, v, 2.55, 2.66, IRON).slab(trim, a, b, v - 0.24, v, 0, 0.1, IRON); for (let i = 0; i <= 11; i++) { const u = mix(a, b - 0.08, i / 11); court.slab(trim, u, u + 0.08, v - 0.2, v - 0.02, 0.1, 2.55, IRON); } for (let i = 0; i < 9; i++) court.slab(trim, a, b, v, v + 0.05, 0.2 + i * 0.27, 0.36 + i * 0.27, 0x222b2a); for (const u of [a + 0.5, (a + b) / 2, b - 0.5]) trim.tube(court.p(u, 6.9, 0.02), court.p(u, v, 2.5), 0.022, IRON); }
  // The names of the house on a black board near the corner.
  { const a = u0(1.1), b = u0(3.9), m = (a + b) / 2; court.slab(trim, a, b, 4.55, 8.45, 0.06, 0.13, 0x15181a); for (const [v0, v1] of [[6.7, 8.35], [4.65, 6.45]]) { for (const v of [v0, v1 - 0.025]) court.flat(trim, a + 0.1, b - 0.1, v, v + 0.025, 0.136, 0xcfc8b4); for (const u of [a + 0.1, b - 0.125]) court.flat(trim, u, u + 0.025, v0, v1, 0.136, 0xcfc8b4); }
    court.text(trim, 'TERRY AVENUE', 0.21, m, 7.65, 0.14, 0xe8e2d0).text(trim, 'BUILDING', 0.17, m, 7.25, 0.14, 0xe8e2d0).text(trim, '310', 0.6, m, 5.4, 0.14, 0xe8e2d0).text(trim, 'TERRY AVE N', 0.15, m, 4.98, 0.14, 0xe8e2d0); }
  for (let i = 0; i < 13; i++) trim.disc(court.p(u0(1.6 + i * 2.8), 8.92, 0.05), 0.13, 0x2a2523, court.n, 8);
  north.brick(-E, E, low, top); const rear: Hole[] = [-6, -2, 2, 6].map((u): Hole => [u - 0.9, u + 0.9, 5.2, 7.8]); back.brick(-H, H, low, top, rear); rear.forEach((h, i) => back.sash(h, { frame: GREEN, nx: 3, ny: 4, room: i % 2 ? 'dark' : 'hall' }).slab(trim, h[0], h[1], 5.08, 5.2, 0, 0.08, STONE));
  for (const s of [court, north]) s.coping([[-E, top], [E, top]], 0.2, -0.36, 0.08, STONE).flat(brick, -E, E, 9.2, top, -0.33, BRICK, [-s.n[0], 0, 0]); back.coping([[-H, top], [H, top]], 0.2, -0.36, 0.08, STONE).flat(brick, -H, H, 9.2, top, -0.33, BRICK, NORTH);
  trim.quad([-H + 0.3, 9.25, -E + 0.3], [H - 0.3, 9.25, -E + 0.3], [H - 0.3, 9.25, E - 0.3], [-H + 0.3, 9.25, E - 0.3], 0x4a4a48, UP).block(1, 5, 9.2, 10.7, 2, 7, 0x8f9391).block(-5, -2.6, 9.2, 10.3, -4, -1.6, 0x9da09e); for (const z of [-9, -2, 9]) trim.turned(4.4, 9.2, z, [[0.16, 0], [0.16, 0.8], [0.3, 0.85], [0.01, 1.05]], 0x8f9391, 8);
  for (const u of [7.5, 12.1, 16.9, 21.4]) court.lamp(u0(u) - 0.08, u0(u) + 0.08, 3, 3.34, 0.12, 0.26);
  return house(k);
}

// ---- The Van Vorst Building of 1909, once stables and a store, with a gable like a Spanish mission. ----
// Widths and heights are from two photographs of 2007 with the perspective taken out, colours from one of 2017.

const VORST: P2 = [75.1, -24.75], VW = 36.9, VD = 16.2;
function vanVorst(): THREE.Object3D {
  const BRICK = 0x8d6b65, RED = 0x7b4f46, RING = [0x855f59, 0x7c5852], GREY = [0x9a958e, 0x7f7a74, 0xaca69d], CAP = 0x9b978d, CREAM = 0xd8cfa8, BOARD = 0xb3ab92, DARK = 0x181d1d, k = kitOf(), { brick, trim } = k, [front, north, back, south] = sidesOf(k, VW, VD, BRICK, RED), H = VW / 2, D = VD / 2, low = -2.4, roof = 9.3;
  // Upstairs fourteen windows under flat arches of upright grey bricks: four tall ones on each side, and six shorter ones between them.
  const upper: Hole[] = [1.4, 3.05, 4.8, 7.7, 9.3, 11.07, 13.9].flatMap((u): Hole[] => { const e = u > 13 ? 0.62 : 0.51; return [-1, 1].map((s): Hole => [s * u - e, s * u + e, u > 7 ? 5.9 : 6.44, 8.08]); });
  // Three windows side by side look into one room.
  const inside = (u: number): [Room, Hole] => (Math.abs(u) > 13 ? [u < 0 ? 'blinds' : 'hall', [u - 0.7, u + 0.7, 5.8, 8.2]] : Math.abs(u) > 7 ? [u < 0 ? 'office' : 'dark', [u < 0 ? -11.7 : 7, u < 0 ? -7 : 11.7, 5.6, 8.4]] : u < 0 ? ['meeting', [-5.4, -0.8, 5.9, 8.3]] : ['office', [5.4, 0.8, 5.9, 8.3]]);
  for (const h of upper) { const [room, of] = inside((h[0] + h[1]) / 2); front.sash(h, { frame: CREAM, nx: 2, ny: 4, rail: 0.5, rise: 0.2, deep: 0.22, wide: 0.075, room, of }).slab(trim, h[0] - 0.07, h[1] + 0.07, h[2] - 0.14, h[2], -0.02, 0.08, GREY[0]); }
  // The street floor from south to north, just as uneven as it is: wide bays for wagons, doors, slim windows, docks for trucks.
  const wide: [Hole, number][] = [[[-17.64, -14.39, 0.85, 3.86], 0.3], [[-10.89, -7.09, 0.35, 4.02], 0.33], [[7.86, 11.46, 0.62, 3.9], 0.3], [[14.77, 17.76, -0.95, 3.12], 0.28]], doors: Hole[] = [[-13.59, -12.63, 0.7, 2.82], [3.13, 5.65, 0.62, 3.34]], slim: Hole[] = [-4.37, -2.59, -0.91, 1.94].map((u): Hole => [u - 0.55, u + 0.55, 1.7, 3.95]), slit: Hole = [13.48, 13.92, 1.5, 3];
  wide.forEach(([h, rise], i) => {
    const m = (h[0] + h[1]) / 2, dock = i === 2; front.sash(h, { frame: DARK, nx: 4, ny: 1, rail: 0.74, rise, deep: 0.34, wide: 0.1, room: (['meeting', 'hall', 'office', 'dark'] as const)[i] }).arch(brick, m, (h[1] - h[0]) / 2, h[3] - rise, rise, 0.36, -0.02, 0.05, RING, 17);
    // Two doors of glass in the middle, where one can walk in.
    if (!dock) for (const s of [-1, 1]) front.slab(trim, m + s * 0.09 - 0.02, m + s * 0.09 + 0.02, h[2] + 0.95, h[2] + 1.6, -0.3, -0.2, 0xb9b6ac).slab(trim, m + s * 0.47 - 0.4, m + s * 0.47 + 0.4, h[2] + 0.1, h[2] + 0.28, -0.34, -0.26, DARK);
    // Stones that kept the wheels off the corners.
    if (i === 1 || i === 2) for (const e of [h[0], h[1]]) trim.turned(...front.p(e, -0.0585 * e - 0.2, 0.05), [[0.24, 0], [0.2, 0.7], [0.1, 0.95], [0.01, 1]], 0xa39f95, 8);
  });
  for (const h of doors) { front.sash(h, { frame: DARK, nx: h[1] - h[0] > 2 ? 3 : 1, ny: 1, rail: 0.8, deep: 0.3, wide: 0.1, room: 'hall' }); for (let u = h[0] - 0.1, i = 0; u < h[1] + 0.05; u += 0.13, i++) front.slab(brick, u, u + 0.115, h[3], h[3] + 0.3, 0, 0.03, RING[i % 2]); }
  for (const h of slim) front.sash(h, { frame: CREAM, nx: 2, ny: 4, rail: 0.5, rise: 0.17, deep: 0.24, wide: 0.075, room: h[0] > 0 ? 'hall' : 'office', of: h[0] > 0 ? h : [-0.2, -5.1, 1.2, 4.1] }).slab(trim, h[0] - 0.05, h[1] + 0.05, 1.56, 1.7, -0.02, 0.06, GREY[0]).arch(brick, (h[0] + h[1]) / 2, 0.55, 3.78, 0.17, 0.26, -0.02, 0.03, RING, 9);
  front.sash(slit, { frame: DARK, nx: 1, ny: 1, rise: 0.08, deep: 0.2, wide: 0.05, room: 'dark' });
  // The two docks, and the steel beam that once carried a roof over all of them.
  for (const [a, b] of [[3.0, 5.78], [7.76, 11.56]]) front.slab(trim, a, b, low, 0.62, 0, 0.42, 0x9c9a93).slab(trim, a, b, 0.44, 0.63, 0.42, 0.48, 0x3a3d3c);
  front.slab(trim, -14.19, 12.26, 4.28, 4.56, 0, 0.14, 0x4a3c38).slab(trim, -14.19, 12.26, 4.53, 4.58, 0, 0.2, 0x4a3c38);
  // The gable: a raised block at the corner, a hollow curve, a post, and a low peak between the posts.
  const curve: P2[] = Array.from({ length: 9 }, (_, i): P2 => { const a = ((i / 8) * pi) / 2; return [9.4 - 2.1 * Math.sin(a), 10.4 + 1.25 * (1 - Math.cos(a))]; }), half: P2[] = [[H, 10.7], [16.4, 10.7], [16.4, 10.4], ...curve, [7.3, 12.6], [5, 12.6], [5, 12.35], [0, 12.8]], flip = (p: P2[]) => p.map(([u, v]): P2 => [-u, v]);
  const outline: P2[] = [[-H, 8.6], ...flip(half), ...half.slice(0, -1).reverse(), [H, 8.6]], blind: Hole = [-1.42, 1.42, 9.2, 11.08], eyes: Hole[] = [-3.1, 3.1].map((u): Hole => [u - 0.49, u + 0.49, 9.78, 11.26]);
  front.brick(-H, H, low, 8.6, [...upper, ...wide.map(([h]) => h), ...doors, ...slim, slit]);
  // Above the windows the wall is one sheet with holes for the three openings of the gable.
  { const all = [outline, ...[blind, ...eyes].map(([a, b, c, d]): P2[] => [[a, c], [a, d], [b, d], [b, c]])], v2 = all.map((r) => r.map(([u, v]) => new THREE.Vector2(u, v))), flat = all.flat(); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v2[0], v2.slice(1))) { const q = front.p(...flat[c]); brick.quad(front.p(...flat[a]), front.p(...flat[b]), q, q, BRICK, front.n); } }
  front.shape(brick, outline, -0.4, BRICK, SOUTH);
  for (const s of [-1, 1]) { const cap = (p: P2[], h: number) => front.coping(s < 0 ? flip(p) : [...p].reverse(), h, -0.52, 0.12, CAP); cap([[H + 0.1, 10.7], [16.4, 10.7]], 0.24); cap([[16.4, 10.4], ...curve], 0.24); cap([[7.42, 12.6], [4.9, 12.6]], 0.26);
    for (const [u, v0, v1, o] of [[16.4, 10.4, 10.7, -s], [7.3, 11.6, 12.6, s], [5, 12.35, 12.6, -s]]) brick.quad(front.p(s * u, v0, 0), front.p(s * u, v1, 0), front.p(s * u, v1, -0.4), front.p(s * u, v0, -0.4), BRICK, [-o, 0, 0]); }
  front.coping([[-4.9, 12.35], [0, 12.8], [4.9, 12.35]], 0.24, -0.5, 0.1, CAP);
  // In the gable a blind window with a cream board in a hollow of brick, and a slim window on each side.
  for (const h of eyes) front.sash(h, { frame: CREAM, nx: 2, ny: 4, rail: 0.5, rise: 0.2, deep: 0.22, wide: 0.075, room: 'dark' }).slab(trim, h[0] - 0.07, h[1] + 0.07, 9.64, 9.78, -0.02, 0.08, GREY[0]);
  { const [a, b, c, d] = blind, rise = 0.62, deep = -0.26, soft = (q: number) => Math.sign(q) * Math.abs(q) ** 0.62, r = Array.from({ length: 19 }, (_, i): P2 => { const t = pi * (1 - i / 18); return [b * soft(Math.cos(t)), d - rise + rise * soft(Math.sin(t))]; });
    for (let i = 1; i < r.length; i++) { const p = r[i - 1], q = r[i]; brick.quad(front.p(...p), front.p(...q), front.p(q[0], d), front.p(p[0], d), BRICK, front.n).quad(front.p(...p), front.p(...q), front.p(...q, deep), front.p(...p, deep), RED, DOWN); trim.quad(front.p(...p, deep), front.p(...q, deep), front.p(q[0], 9.42, deep), front.p(p[0], 9.42, deep), BOARD, front.n); }
    front.flat(brick, a, b, c, 9.42, deep, RED); for (const u of [a, b]) brick.quad(front.p(u, c, 0), front.p(u, d - rise, 0), front.p(u, d - rise, deep), front.p(u, c, deep), RED, [Math.sign(u), 0, 0]);
    // Around it a ring of red bricks and one of grey ones, and a sill.
    const side = (s: number): P2[] => [0, 1, 2, 3, 4, 5].map((i) => [s * b, c + i * 0.21]), ring = [...side(-1), ...r, ...side(1).reverse()]; front.coping(ring, 0.15, -0.02, 0.05, RING).coping(ring, 0.42, -0.02, 0.035, GREY).slab(trim, a - 0.42, b + 0.42, c - 0.18, c, -0.02, 0.14, GREY[0]); }
  // Hoods of upright bricks, grey from the weather.
  for (const h of [...upper, ...eyes]) front.arch(trim, (h[0] + h[1]) / 2, (h[1] - h[0]) / 2, h[3] - 0.2, 0.2, 0.32, -0.02, 0.07, GREY, 9);
  // Plain sides without windows. The raised block goes round the corner, and the wall comes down to the back in steps.
  const steps: P2[] = [[-D, 9.85], [-1.5, 9.85], [-1.5, 10.1], [5.7, 10.1], [5.7, 10.7], [D, 10.7]], hatch: Hole = [-0.8, 0.55, 1.35, 2.75];
  for (const [s, e] of [[south, 1], [north, -1]] as const) {
    const at = (p: P2[]): P2[] => (e > 0 ? p : p.map(([u, v]): P2 => [-u, v]).reverse()), out: P3 = [-s.n[0], 0, 0]; s.brick(-D, D, low, 9.2, e > 0 ? [hatch] : []);
    for (const [w, n] of [[0, s.n], [-0.4, out]] as [number, P3][]) s.shape(brick, at([[-D, 9.2], ...steps, [D, 9.2]]), w, RED, n);
    for (const p of [steps.slice(0, 2), steps.slice(2, 4)]) s.coping(at(p), 0.09, -0.46, 0.06, 0x7c3a33); s.coping(at([[5.7, 10.7], [D, 10.7]]), 0.24, -0.52, 0.12, CAP); for (const u of [-1.5, 5.7]) { const v = u < 0 ? 9.85 : 10.1, t = u < 0 ? 10.1 : 10.7; brick.quad(s.p(e * u, v, 0), s.p(e * u, t, 0), s.p(e * u, t, -0.4), s.p(e * u, v, -0.4), RED, SOUTH); }
  }
  south.sash(hatch, { frame: 0x3c4240, nx: 2, ny: 1, deep: 0.16, wide: 0.09, room: 'shut' });
  // What is left of a painted sign, long washed out. No letters.
  for (let i = 0; i < 26; i++) { const u = -6.3 + i * 0.44, h = hash(i, 3), v0 = 6.3 + 0.35 * hash(i, 1), v1 = 7.9 + 0.3 * hash(i, 2); if (h > 0.2) south.flat(brick, u, u + 0.4, v0, h > 0.75 ? mix(v0, v1, 0.6) : v1, 0.012, [0x8d665c, 0x886056, 0x936d63][i % 3]); }
  back.brick(-H, H, low, 9.85).coping([[-H, 9.85], [H, 9.85]], 0.09, -0.46, 0.06, 0x7c3a33);
  trim.quad([-H + 0.3, roof, -D + 0.3], [H - 0.3, roof, -D + 0.3], [H - 0.3, roof, D - 0.3], [-H + 0.3, roof, D - 0.3], 0x55544f, UP);
  // Machines behind the gable, in a grey box with grooves.
  trim.block(4.4, 14.5, roof, 12.4, -2.6, 6.6, 0x7b8388); for (let i = 0; i < 9; i++) trim.block(4.34, 14.56, 9.5 + i * 0.32, 9.66 + i * 0.32, -2.66, 6.66, 0x8b9399, true); trim.block(4.3, 14.6, 12.4, 12.52, -2.7, 6.7, 0x9aa1a5).block(-9, -6.6, roof, 10.9, -1, 1.6, 0x9da3a5).turned(-3, roof, 2, [[0.5, 0], [0.5, 1.3], [0.7, 1.45], [0.1, 1.7]], 0x8b9399, 10);
  // The part of our days on the west side: glass between thin posts, a room behind each piece of it.
  const plan = ([[50.1, -31.4], [54.5, -33], [62.9, -35.4], [61.7, -41.9], [66.9, -43], [66.9, -6.6], [68.2, -11.3], [60.5, -12.5], [51.3, -14.9], [50.1, -16.1], [50.9, -17.7], [52.1, -25]] as P2[]).map(([x, z]): P2 => [z - VORST[1], VORST[0] - x]), c = plan.reduce((s, p): P2 => [s[0] + p[0] / plan.length, s[1] + p[1] / plan.length], [0, 0] as P2);
  plan.forEach((a, i) => {
    const b = plan[(i + 1) % plan.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (i === 4) return; let n: P3 = [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l]; if (n[0] * ((a[0] + b[0]) / 2 - c[0]) + n[2] * ((a[1] + b[1]) / 2 - c[1]) < 0) n = [-n[0], 0, -n[2]];
    const r: P3 = [n[2], 0, -n[0]], from = r[0] * (b[0] - a[0]) + r[2] * (b[1] - a[1]) > 0 ? a : b, wall = new Side(k, [from[0], 0, from[1]], r, n, RED), m = Math.max(1, Math.round(l / 1.5));
    for (let q = 0; q < m; q++) for (const [v0, v1] of [[0.2, 4.1], [4.1, 8.3]]) wall.glass([(l * q) / m, (l * (q + 1)) / m, v0, v1], 0, (['office', 'dark', 'meeting', 'dark', 'blinds', 'shut', 'office', 'hall'] as const)[Math.floor(hash(i, q, v0) * 8)]);
    wall.flat(trim, 0, l, low, 0.2, 0.02, 0x8d8a83); for (const y of [0.2, 4, 8.2]) wall.flat(trim, 0, l, y, y + 0.4, 0.06, 0x6d7478); for (let q = 0; q <= m; q++) wall.flat(trim, clamp((l * q) / m - 0.03, 0, l), clamp((l * q) / m + 0.03, 0, l), low, 8.6, 0.08, 0x4b5256);
  });
  for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(plan.map(([x, z]) => new THREE.Vector2(x, z)), [])) { const at = (i: number): P3 => [plan[i][0], 8.6, plan[i][1]], q = at(d); trim.quad(at(a), at(b), q, q, 0x6a6d6c, UP); }
  return house(k);
}

// ---- The front of the Troy Laundry of 1927 and its corner on Thomas Street: dark brick and white glazed clay. The towers behind it are on the map. ----

const TROY: P2 = [195.2, 137.45], END = 23.35, STEP = 1.95;
type Bay = 'one' | 'two' | 'three' | 'door';
function troy(): THREE.Object3D {
  const BRICK = 0x7e4842, PIER = 0x76423d, INK = 0x4a2523, WHITE = 0xe9e6dc, IRON = 0x282e2b, BASE = 0xb9b5aa, k = kitOf(), { brick, trim } = k, f = new Side(k, [0, 0, 0], WEST, NORTH, BRICK), thomas = new Side(k, [END, 0, STEP], NORTH, EAST, BRICK), low = -4;
  let seed = 0; const steel = (nx: number, ny: number): Sash => ({ frame: IRON, nx, ny, deep: 0.17, wide: 0.05, room: (['office', 'dark', 'meeting', 'blinds', 'dark', 'office', 'shut'] as const)[seed++ % 7] });
  /** Bricks laid like the bones of a fish, along a strip. */
  const bones = (s: Side, a: number, b: number, v0: number, v1: number, w: number, step = 0.42) => { const m = (v0 + v1) / 2, n = Math.max(1, Math.round((b - a) / step)); for (let i = 0; i < n; i++) { const u = mix(a, b, (i + 0.35) / n), e = step * 0.3; for (const y of [v0, v1]) brick.quad(s.p(u - 0.03, m, w), s.p(u + 0.03, m, w), s.p(u + e + 0.03, y, w), s.p(u + e - 0.03, y, w), INK, s.n); } };
  const panel = (s: Side, a: number, b: number, v0: number, v1: number, w: number) => { for (const v of [v0, v1 - 0.05]) s.slab(brick, a, b, v, v + 0.05, w, w + 0.04, INK); for (const u of [a + 0.05, b - 0.23]) for (const v of [v0 + 0.08, v1 - 0.26]) s.slab(trim, u, u + 0.18, v, v + 0.18, w, w + 0.06, WHITE); bones(s, a + 0.35, b - 0.35, v0 + 0.14, v1 - 0.14, w + 0.012); };
  /** A pilaster with its white capital. */
  const pilaster = (s: Side, u: number, y: number, top: number, w: number, e = 0.4) => { s.slab(brick, u - e, u + e, y, top, w, w + 0.12, PIER).slab(trim, u - e - 0.05, u + e + 0.05, top - 0.12, top + 0.1, w, w + 0.17, WHITE).slab(trim, u - e - 0.12, u + e + 0.12, top + 0.1, top + 0.24, w, w + 0.24, WHITE); for (const x of [-0.2, 0.17]) s.flat(brick, u + x, u + x + 0.03, y + 0.2, top - 0.3, w + 0.126, INK); for (let v = y + 0.4; v < top - 0.5; v += 0.5) for (const o of [-1, 1]) brick.quad(s.p(u, v, w + 0.126), s.p(u, v + 0.06, w + 0.126), s.p(u + o * 0.16, v + 0.22, w + 0.126), s.p(u + o * 0.16, v + 0.16, w + 0.126), INK, s.n); };
  /** Bays between pilasters under two white bands. high: a pavilion at an end of the front, with brick above the upper band. more: how far the bands reach over the left end. */
  const wing = (s: Side, a: number, b: number, bays: Bay[], w: number, high: boolean, base: number, more = 0) => {
    const wide = (b - a) / bays.length, top = high ? 7.46 : 6.95, holes: Hole[] = [];
    bays.forEach((kind, i) => {
      const u = a + i * wide + (i ? 0.62 : 0.98), e = a + (i + 1) * wide - (i < bays.length - 1 ? 0.62 : 0.98), n = kind === 'one' ? 1 : kind === 'two' ? 2 : 3, q = (e - u - 0.42 * (n - 1)) / n, m = (u + e) / 2, up: Hole[] = [];
      if (kind === 'door') up.push([u, e, 4.3, 5.62]); for (let j = 0; j < n; j++) { const x = u + j * (q + 0.42), door = kind === 'door' && j === 1; if (kind !== 'door') up.push([x, x + q, 4.3, 5.62]); const h: Hole = [x, x + q, door ? base - 0.2 : 1.75, 3.05]; holes.push(h); if (door) s.sash(h, { frame: 0x55705f, nx: 2, ny: 1, rail: 0.45, deep: 0.3, wide: 0.14, room: 'hall' }, w); else s.sash(h, steel(Math.max(2, Math.round(q / 0.42)), 4), w).slab(trim, x - 0.08, x + q + 0.08, 1.61, 1.75, w, w + 0.1, WHITE); }
      for (const h of up) s.sash(h, steel(Math.max(2, Math.round((h[1] - h[0]) / 0.46)), 3), w); holes.push(...up); panel(s, u, e, 3.4, 4.08, w);
      // One long sill above, and a white moulding with a keystone over the windows below.
      s.slab(trim, u - 0.1, e + 0.1, 4.16, 4.3, w, w + 0.1, WHITE).slab(trim, u - 0.1, e + 0.1, 3.05, 3.15, w, w + 0.12, WHITE).slab(trim, m - 0.17, m + 0.17, 3.02, 3.32, w, w + 0.16, WHITE);
    });
    s.brick(a, b, low, top, holes, w).flat(brick, a, b, 5.4, top, w - 0.4, BRICK, [-s.n[0], 0, -s.n[2]]);
    for (let i = 0; i <= bays.length; i++) { const u = clamp(a + i * wide, a + 0.5, b - 0.5); pilaster(s, u, base, 5.48, w); s.slab(trim, u - 0.13, u + 0.13, 6.2, 6.52, w, w + 0.07, WHITE); }
    s.slab(trim, a - more, b, 5.72, 5.98, w, w + 0.17, WHITE).slab(trim, a - more, b, 5.98, 6.06, w, w + 0.24, WHITE).slab(trim, a - more, b, 6.66, 6.94, w - (high ? 0 : 0.45), w + 0.17, WHITE).slab(trim, a - more, b, 6.94, 7.02, w - (high ? 0 : 0.5), w + 0.25, WHITE).slab(trim, a, b, low, base, w, w + 0.07, BASE); bones(s, a + 0.2, b - 0.2, 6.12, 6.6, w + 0.012);
    if (high) s.coping([[a, top], [b, top]], 0.07, w - 0.45, w + 0.05, 0x8d8a83);
  };
  // The middle, with its portal and a stepped gable.
  const X = 5.45, win: Hole[] = [-1, 1].flatMap((s): Hole[] => { const a = s < 0 ? -4.36 : 2.28; return [[a, a + 2.08, 4.3, 5.8], [a, a + 2.08, 1.6, 3.05]]; }), R = 1.13, gate: Hole = [-R, R, 0.8, 4.5 + R];
  const line: P2[] = [[-X, 8.05], [-4.3, 8.05], [-4.3, 7.95], [-3.85, 7.95], [-3.85, 8.35], [0, 9.1], [3.85, 8.35], [3.85, 7.95], [4.3, 7.95], [4.3, 8.05], [X, 8.05]];
  f.brick(-X, X, low, 7.9, [...win, gate]).shape(brick, [[-X, 7.9], ...line, [X, 7.9]], 0, BRICK).shape(brick, [[-X, 6.4], ...line, [X, 6.4]], -0.45, BRICK, SOUTH);
  for (const s of [-1, 1]) { const q = (p: P2[]) => (s > 0 ? p : p.map(([u, v]): P2 => [-u, v]).reverse()); f.coping(q([[4.3, 8.05], [X, 8.05]]), 0.13, -0.55, 0.12, WHITE).coping(q([[3.85, 7.95], [4.3, 7.95]]), 0.13, -0.55, 0.1, WHITE); } f.coping([[-3.9, 8.34], [0, 9.1], [3.9, 8.34]], 0.13, -0.55, 0.12, WHITE);
  for (const h of win) { f.sash(h, steel(5, 4)).slab(trim, h[0] - 0.12, h[1] + 0.12, h[2] - 0.14, h[2], 0, 0.11, WHITE); if (h[2] < 2) f.slab(trim, h[0] - 0.12, h[1] + 0.12, 3.05, 3.15, 0, 0.12, WHITE); } for (const s of [-1, 1]) panel(f, s < 0 ? -4.36 : 2.28, s < 0 ? -2.28 : 4.36, 3.3, 4.06, 0);
  for (const s of [-1, 1]) { pilaster(f, s * 4.98, 0.92, 5.66, 0); f.slab(trim, s * 5 - 0.2, s * 5 + 0.2, 6.55, 6.92, 0, 0.09, WHITE).slab(brick, s * 4.98 - 0.42, s * 4.98 + 0.42, 7.5, 8.03, 0, 0.12, PIER).slab(trim, Math.min(s * 1.84, s * (X + 0.1)), Math.max(s * 1.84, s * (X + 0.1)), low, 0.92, 0, 0.08, BASE); }
  f.slab(trim, -X - 0.14, X + 0.14, 5.9, 6.3, 0, 0.18, WHITE).slab(trim, -X - 0.18, X + 0.18, 6.3, 6.38, 0, 0.26, WHITE).slab(trim, -X - 0.14, X + 0.14, 7.06, 7.4, 0, 0.16, WHITE).slab(trim, -X - 0.2, X + 0.2, 7.4, 7.5, 0, 0.28, WHITE);
  f.slab(trim, -2.85, 2.85, 6.46, 6.98, 0, 0.06, 0x1b392b).text(trim, 'TROY LAUNDRY', 0.34, 0, 6.55, 0.068, 0xa9b69a, 0.2); for (const s of [-1, 1]) bones(f, s < 0 ? -4.6 : 3, s < 0 ? -3 : 4.6, 6.5, 6.94, 0.012);
  // White blocks around the arch, and a rope of clay along its edge.
  for (const s of [-1, 1]) { for (let i = 0; i < 9; i++) f.slab(trim, Math.min(s * 1.32, s * 1.82), Math.max(s * 1.32, s * 1.82), 0.72 + i * 0.576, 0.72 + (i + 1) * 0.576 - 0.012, 0, 0.12, WHITE); }
  { const n = 14, at = (i: number, r: number): P2 => { const a = pi - (i / n) * pi; return [Math.cos(a) * r, 4.5 + Math.sin(a) * r]; }, out = (i: number): P2 => { const a = pi - (i / n) * pi, u = Math.cos(a), v = Math.sin(a), m = Math.min(1.82 / Math.max(Math.abs(u), 1e-6), 1.4 / Math.max(v, 1e-6)); return [u * m, 4.5 + v * m]; };
    for (let i = 0; i < n; i++) f.shape(trim, [at(i, 1.32), at(i + 1, 1.32), out(i + 1), out(i)], 0.115, WHITE); for (const s of [-1, 1]) f.shape(trim, [[s * 1.82, 5.9], [s * 1.12, 5.9], [s * 1.82, 5.5]], 0.112, WHITE); f.slab(trim, -0.2, 0.2, 5.62, 6, 0, 0.24, WHITE); }
  { const up = 3.7, arc = pi * 1.22, at = (t: number, o: number, w: number): P3 => { const r = 1.22 + o; if (t > up && t < up + arc) { const a = pi - (t - up) / 1.22; return f.p(Math.cos(a) * r, 4.5 + Math.sin(a) * r, w); } return t <= up ? f.p(-r, 0.8 + t, w) : f.p(r, 4.5 - (t - up - arc), w); };
    trim.wire([0, ...Array.from({ length: 15 }, (_, i) => up + (arc * i) / 14), up * 2 + arc].map((t) => at(t, 0, 0.08)), 0.085, WHITE, 6); for (let t = 0.05; t < up * 2 + arc - 0.15; t += 0.2) trim.wire([at(t, 0.075, 0.12), at(t + 0.07, 0, 0.166), at(t + 0.14, -0.075, 0.12)], 0.012, 0xa9a596, 3); }
  // In the arch: a half round light, a brick field with a rosette, two doors of dark wood up six steps.
  f.sash(gate, { frame: 0x30281f, nx: 1, ny: 1, rise: R, deep: 0.5, wide: 0.06, room: 'hall' }); for (const a of [0.25, 0.5, 0.75]) trim.tube(f.p(Math.cos(a * pi) * 0.4, 4.45 + Math.sin(a * pi) * 0.4, -0.46), f.p(Math.cos(a * pi) * 1.1, 4.45 + Math.sin(a * pi) * 1.1, -0.46), 0.022, 0x30281f, 4); f.arch(trim, 0, 0.38, 4.45, 0.38, 0.04, -0.48, -0.45, [0x30281f], 10);
  f.slab(brick, -R, R, 3.2, 4.38, -0.5, -0.3, BRICK).slab(trim, -R, R, 4.36, 4.48, -0.5, -0.2, WHITE).slab(trim, -R, R, 3.12, 3.24, -0.5, -0.2, WHITE); for (const s of [-1, 1]) for (const v of [3.42, 3.98]) f.slab(trim, s * 0.86 - 0.08, s * 0.86 + 0.08, v, v + 0.16, -0.3, -0.25, WHITE); trim.disc(f.p(0, 3.78, -0.28), 0.17, WHITE, f.n, 14).disc(f.p(0, 3.78, -0.26), 0.08, 0xcfcbbf, f.n, 10);
  for (const s of [-1, 1]) { f.slab(trim, Math.min(0, s * 0.8), Math.max(0, s * 0.8), 0.85, 2.85, -0.5, -0.42, 0x25170f).slab(trim, Math.min(s * 0.16, s * 0.62), Math.max(s * 0.16, s * 0.62), 1.25, 2.6, -0.42, -0.41, 0x7a6a42).slab(trim, Math.min(s * 0.8, s * R), Math.max(s * 0.8, s * R), 0.85, 3.12, -0.5, -0.4, 0x2c1d15).slab(trim, s * 0.07 - 0.02, s * 0.07 + 0.02, 1.7, 2.1, -0.42, -0.36, 0xb59a4e); f.glass([Math.min(s * 0.2, s * 0.58), Math.max(s * 0.2, s * 0.58), 1.3, 2.55], -0.405, 'hall'); }
  for (let i = 0; i < 6; i++) f.slab(trim, -1.75 - i * 0.02, 1.75 + i * 0.02, i ? low : 0.6, 0.8 - i * 0.16, -0.5, 0.35 + i * 0.32, i % 2 ? 0x8c897f : 0x949187); for (const s of [-1, 1]) f.slab(trim, s * 1.98 - 0.16, s * 1.98 + 0.16, low, 0.82, 0, 1.2, BASE);
  // A shield with two loops of leaves, plain, of our own.
  f.shape(trim, Array.from({ length: 16 }, (_, i): P2 => { const a = (i / 16) * tau; return [Math.cos(a) * 0.3, 8.22 + Math.sin(a) * 0.42]; }), 0.09, WHITE); trim.turned(...f.p(0, 8.12, 0.06), [[0.2, -0.24], [0.24, 0], [0.18, 0.24], [0.01, 0.34]], 0xf2efe6, 8); for (const s of [-1, 1]) { const p = [0, 1, 2, 3, 4, 5].map((i) => f.p(s * (0.28 + i * 0.13), 8.36 - 0.2 * Math.sin((i / 5) * pi), 0.09)); trim.wire(p, 0.05, WHITE).tube(f.p(s * 0.93, 8.44, 0.09), f.p(s * 0.93, 7.98, 0.09), 0.055, WHITE, 5, 0.03); } f.slab(trim, -0.3, 0.3, 9.12, 9.3, -0.4, 0.14, WHITE).slab(trim, -0.16, 0.16, 9.3, 9.42, -0.3, 0.1, WHITE);
  // Long wings. Their fronts lie a little farther back, on two lines. Those at the ends are higher, and the southern one goes round the corner.
  wing(f, X, 15.4, ['two', 'one'], -2.75, false, 0.92); wing(f, 15.4, 36.15, ['three', 'three', 'three'], -STEP, true, 0.92); wing(f, -15.65, -X, ['one', 'two'], -2.75, false, 0.92); wing(f, -END, -15.65, ['three'], -STEP, true, 1.32, 0.25); wing(thomas, -7.6, 0, ['door'], 0, true, 1.32);
  // On Thomas Street follow lower bays, once for the wagons: glazed gates and tall windows in turn, under a high white edge.
  { const a = -23.4, b = -7.6, n = 4, s = (b - a) / n, holes: Hole[] = [];
    for (let i = 0; i < n; i++) { const u = a + i * s + 0.55, e = u + s - 1.1, gate_ = i % 2 === 1, h: Hole = [u, e, gate_ ? 0.7 : 1.75, 3.95]; holes.push(h); thomas.sash(h, gate_ ? { frame: 0x6f8076, nx: 3, ny: 5, deep: 0.42, wide: 0.1, room: 'office' } : { ...steel(6, 5), deep: 0.22 }); if (!gate_) thomas.slab(trim, u - 0.08, e + 0.08, 1.61, 1.75, 0, 0.1, WHITE); }
    thomas.brick(a, b, low, 5.9, holes); for (let i = 0; i < n; i++) pilaster(thomas, a + i * s + (i ? 0 : 0.42), 1.2, 3.75, 0, 0.36); for (let i = 0; i < n; i++) if (i % 2 === 0) thomas.slab(trim, a + i * s + 0.55, a + (i + 1) * s - 0.55, low, 1.2, 0, 0.07, BASE);
    thomas.slab(trim, a, b, 3.97, 4.26, 0, 0.17, WHITE).slab(trim, a, b, 4.26, 4.32, 0, 0.22, WHITE).slab(trim, a, b, 4.98, 5.9, -0.35, 0.12, WHITE).slab(trim, a, b, 5.9, 5.98, -0.4, 0.2, WHITE); bones(thomas, a + 0.2, b - 0.2, 4.4, 4.9, 0.012); for (let u = a + 1.2; u < b; u += 1.3) thomas.flat(trim, u, u + 0.012, 5, 5.88, 0.124, 0xa9a69c); }
  // The returns between them.
  for (const [s, u, w0, w1, v, o] of [[f, X, -3.2, 0, 7.9, 1], [f, -X, -3.2, 0, 7.9, -1], [f, 15.4, -3.2, -STEP, 7.46, -1], [f, -15.65, -3.2, -STEP, 7.46, 1], [f, 36.15, -3.2, -STEP, 7.46, 1], [thomas, -7.6, -0.5, 0, 7.46, -1], [thomas, -23.4, -0.5, 0, 5.9, -1]] as [Side, number, number, number, number, number][]) { const r = s === f ? WEST : NORTH; brick.quad(s.p(u, low, w0), s.p(u, low, w1), s.p(u, v, w1), s.p(u, v, w0), BRICK, [r[0] * o, 0, r[2] * o]); }
  for (const s of [-1, 1]) f.lamp(s * 2.05 - 0.09, s * 2.05 + 0.09, 3.2, 3.62, 0.06, 0.28);
  return house(k);
}

// ---- The line up Terry Avenue: track, stops, wire, street lamps, and the court beside the warehouse. ----

/** The northbound track, from Westlake Avenue over Thomas Street and Terry Avenue to Fairview. */
const TRACK: P2[] = [[-97.9, 380.9], [-99.4, 348], [-99.2, 308.6], [-98.7, 190.9], [-98.3, 186.9], [-97, 183], [-95.1, 179.5], [-92.5, 176.3], [-89.4, 173.8], [-85.9, 171.8], [-82.2, 170.6], [-78, 170], [-74, 170.3], [-66.7, 170.6], [-53.9, 171.9], [-31.7, 174.1], [-27.6, 174], [-23.7, 173.2], [-19.9, 171.6], [-17.4, 169.6], [-13.6, 166.5], [-11.3, 163.1], [-9.8, 158.9], [-8.6, 153.4], [-8.6, 148.1], [-8.4, 109], [-8, 49.8], [-7.9, 14.5], [-7.4, -80.1], [-7.2, -113.5], [-6.6, -226.6], [-6.1, -233.1], [-4.2, -245.1], [-3, -252.9], [-2.7, -265.9], [-1.8, -312.6], [-1.4, -359.8], [-1, -364.2], [1, -371.4], [2.9, -374.3], [6.3, -379.2], [11, -383.3], [14.5, -385.2], [18.2, -386.7], [22, -387.6], [25.9, -388], [57.9, -387.8], [184.3, -387], [188.7, -387.6], [193, -388.9], [197, -390.9], [200.7, -393.5], [205.6, -398.5], [217, -411.8], [249.2, -449.3], [285, -491], [324.3, -536.8], [344.8, -560.6], [369.3, -589.2]];
/** The same as points one metre apart, and how fast a car may be at each. */
const ROUTE = (() => {
  const x: number[] = [], z: number[] = []; let left = 0;
  for (let i = 1; i < TRACK.length; i++) { const [a, b] = TRACK[i - 1], [c, d] = TRACK[i], l = Math.hypot(c - a, d - b); let s = left; for (; s < l; s++) { x.push(mix(a, c, s / l)); z.push(mix(b, d, s / l)); } left = s - l; }
  for (let k = 0; k < 3; k++) for (const v of [x, z]) { const was = v.slice(); for (let i = 1; i < v.length - 1; i++) v[i] = (was[i - 1] + was[i] * 2 + was[i + 1]) / 4; }
  const n = x.length, way = (i: number) => { const a = clamp(i, 0, n - 6); return Math.atan2(x[a + 5] - x[a], z[a] - z[a + 5]); }, fast = x.map((_, i) => { const t = way(i) - way(i - 5), turn = Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) / 5; return clamp(Math.sqrt(0.75 / Math.max(turn, 1e-4)), 3.4, 9); });
  fast[n - 1] = 0; for (let i = n - 2; i >= 0; i--) fast[i] = Math.min(fast[i], Math.sqrt(fast[i + 1] ** 2 + 2));
  const at = (s: number, a: ArrayLike<number>) => { const q = clamp(s, 0, n - 1.001), i = Math.floor(q); return mix(a[i], a[i + 1], q - i); };
  return { n, x, z, fast, at, to: (px: number, pz: number) => { let best = 0, least = Infinity; for (let i = 0; i < n; i += 3) { const d = Math.hypot(x[i] - px, z[i] - pz); if (d < least) { least = d; best = i; } } return [best, least]; } };
})();
/** Where the front of a car stands at a stop, and on which side its doors open. */
const HALTS = ([[-8.4, 103.6, -1], [-6.6, -222.2, -1], [59.2, -387.8, 1], [364, -583, -1]] as const).map(([x, z, side]) => ({ s: ROUTE.to(x, z)[0], side }));
const HOME: P2 = [-8.4, 114];

/** Spots on the ground. What belongs to one is set down there by fit(). */
class Spots { list: P2[] = []; private ids = new Map<number, number>(); at(x: number, z: number) { const k = Math.round(x * 2) * 8192 + Math.round(z * 2); let i = this.ids.get(k); if (i === undefined) { this.ids.set(k, (i = this.list.length)); this.list.push([x, z]); } return i; } }

const POSTS: [x: number, z: number, over: number][] = [[-66, 177.4, -1], [-34, 178, -1], [-12, 121.4, 1], [-10.6, 148, 1], [-10.5, 77.5, 1], [-10.4, 49.5, 1], [-10.4, 30, 1], [-10.3, 5.6, 1], [-10.2, -24, 1], [-10.2, -52, 1], [-10.1, -80, 1], [-10, -100.6, 1], [-9.9, -131, 1], [-9.8, -157, 1], [-9.8, -186, 1], [-10.9, -219.8, 1], [-9.4, -236, 1], [-6, -262, 1], [-5.2, -292, 1], [-4.8, -322, 1], [-4.6, -352, 1]];
const LANTERNS: [number, number, number][] = [[-11, 134, 1], [-11, 92, 1], [-11, 60, 1], [0.6, 128, -1], [0.6, 111, -1], [0.6, 88, -1], [0.6, 62, -1], [1.2, -205, -1], [-10.6, -199, 1]];
/** Platforms: the edge at the track, the back, both ends along the track, and which way the track lies from it. */
const DECKS: [edge: number, back: number, a: number, b: number][] = [[-9.78, -12.3, 106.8, 121.1], [-8.02, -10.6, -216.6, -207.7]];
const RISE = 0.36, GREY = 0x9a9d9e, SPRUCE = 0x24332f, EARTH = 0x3a2e24, KERB = 0xa9a69c;
/** How high a platform is at a place along it: level, with a slope of two metres at each end. */
const deckAt = (z: number, a: number, b: number) => mix(0.19, RISE, clamp(Math.min(z - a, b - z) / 2, 0, 1));
/** The paved court and the strip before the warehouse, and how high the stones lie. */
const PAVED: [number, number, number, number][] = [[0.7, 5.2, 86, 106.1], [0.7, 27, 106.1, 123]], FLAG = 0.23;
const TABLES: P2[] = [[13, 109], [16.6, 108.6], [20.2, 109.2], [23.8, 108.7], [14.8, 112.4], [18.6, 112.6], [22.6, 112.3]];
/** Where the lane beside the rails is laid with bricks, as photographs of 2016 show it: brown ones before the warehouse, and a red strip for parked cars south of it.
 * From x east to the kerb, wherever the street of the game has it. */
const LANES: { /** Without it a strip as wide as a parked car. */ x?: number; z0: number; z1: number; c: number[] }[] = [{ x: -7, z0: 48, z1: 123, c: [0x5c524d, 0x564c48, 0x625853] }, { z0: 128, z1: 152, c: [0x745650, 0x6d504b] }];
const LONG = 1.5, ACROSS = 4;

function street(spots: Spots) {
  const stone = new Pen(), steel = new Pen(), glass = new Pen(), bulbs = new Pen(), brick = new Pen(), sat = (x: number, z: number, ...pens: Pen[]) => { for (const p of pens.length ? pens : [stone, steel, glass, bulbs]) p.at = spots.at(x, z); };
  const strip = (x0: number, x1: number, z: number[], y: (z: number, x: number) => number, c: number) => { for (let i = 1; i < z.length; i++) { const own = [spots.at(x0, z[i - 1]), spots.at(x1, z[i - 1]), spots.at(x1, z[i]), spots.at(x0, z[i])]; stone.quad([x0, y(z[i - 1], x0), z[i - 1]], [x1, y(z[i - 1], x1), z[i - 1]], [x1, y(z[i], x1), z[i]], [x0, y(z[i], x0), z[i]], c, UP, undefined, own); } };
  /** A shrub: many leaves over a round heap, darker inside and below. */
  const bush = (x: number, y: number, z: number, r: number, c: number, seed: number) => {
    sat(x, z, stone); stone.turned(x, y - 0.02, z, [[r * 0.6, 0], [r * 0.86, r * 0.42], [r * 0.62, r * 0.98], [0.01, r * 1.18]], tint(c, 0.6), 7);
    for (let i = 0; i < 64; i++) { const a = i * 2.4 + seed, v = ((i + 0.5) / 64) ** 0.8, h = r * 1.35 * v, k = r * 1.12 * Math.sqrt(Math.max(0.02, 1 - (v * 0.96) ** 2)) * (0.86 + 0.28 * hash(i, seed)), l = 0.075 + 0.06 * hash(i, seed, 3), m: P3 = [x + Math.cos(a) * k, y + 0.03 + h, z + Math.sin(a) * k], out = unit([Math.cos(a), 0.5 + v * 1.4, Math.sin(a)]), t = unit([-Math.sin(a), 0.5 * hash(i, 4) - 0.25, Math.cos(a)]), d = unit([Math.cos(a) * 0.8, -0.55 + v * 0.5, Math.sin(a) * 0.8]);
      stone.quad(add(m, d, -l), add(m, t, l * 0.72), add(m, d, l), add(m, t, -l * 0.72), tint(c, 0.62 + 0.5 * v + 0.35 * (((i * 7) % 5) / 5)), out); }
  };
  // ---- Platforms with a yellow edge, a shelter, a machine for tickets, and the name of the stop.
  DECKS.forEach(([x0, x1, a, b], n) => {
    const n_ = 8, zs = [a, a + 1, a + 2, ...Array.from({ length: n_ - 1 }, (_, i) => mix(a + 2, b - 2, (i + 1) / n_)), b - 2, b - 1, b], h = (z: number) => deckAt(z, a, b), t = x0 - 0.16, u = x0 - 0.76;
    strip(x0, t, zs, h, KERB); strip(t, u, zs, (z) => h(z) + 0.006, 0xd9a521); strip(u, x1, zs, h, 0xb4b1a8);
    for (let i = 1; i < zs.length; i++) for (const [x, o] of [[x0, 1], [x1, -1]]) stone.quad([x, -0.4, zs[i - 1]], [x, h(zs[i - 1]), zs[i - 1]], [x, h(zs[i]), zs[i]], [x, -0.4, zs[i]], 0x99968d, [o, 0, 0], undefined, [spots.at(x, zs[i - 1]), spots.at(x, zs[i - 1]), spots.at(x, zs[i]), spots.at(x, zs[i])]);
    // Small round studs that a white cane can feel.
    for (let z = a + 2.1; z < b - 2; z += 0.3) { sat(x0 - 0.46, z, stone); for (let q = 0; q < 2; q++) { const x = t - 0.17 - q * 0.27, y = RISE + 0.016; stone.quad([x - 0.08, y, z], [x, y, z - 0.08], [x + 0.08, y, z], [x, y, z + 0.08], 0xe9b93a, UP); } }
    // The shelter: two round posts, a wall of glass between them, and a roof that reaches out and up towards the track.
    const m = (a + b) / 2 + (n ? 0 : -1.4), px = x1 + 0.62, z0 = m - 2.1, z1 = m + 2.1, y = RISE; sat(px, m);
    for (const z of [z0, z1]) steel.turned(px, y, z, [[0.17, 0], [0.17, 0.07], [0.075, 0.08], [0.075, 2.36]], GREY, 9).block(px - 0.18, px + 0.02, y + 2.3, y + 2.42, z - 0.04, z + 0.04, GREY, true).tube([px, y + 2.3, z], [x0 - 0.75, y + 2.78, z], 0.05, GREY, 6, 0.035);
    steel.tube([px, y + 0.2, z0], [px, y + 0.2, z1], 0.045, GREY).tube([px, y + 2.2, z0], [px, y + 2.2, z1], 0.035, GREY); for (const z of [z0 + 1.4, z1 - 1.4]) steel.tube([px, y + 0.2, z], [px, y + 2.2, z], 0.018, GREY, 5);
    glass.quad([px, y + 0.26, z0 + 0.1], [px, y + 0.26, z1 - 0.1], [px, y + 2.16, z1 - 0.1], [px, y + 2.16, z0 + 0.1], 0x8fa3a4, EAST);
    const over = (w: number, z: number, lift = 0): P3 => [mix(px - 0.32, x0 - 0.62, w), y + mix(2.32, 2.92, w) + lift, z], up: P3 = unit([-0.3, 1, 0]);
    for (let i = 0; i < 9; i++) steel.quad(over(i / 9, z0 - 0.55), over(i / 9, z1 + 0.55), over((i + 0.72) / 9, z1 + 0.55, 0.05), over((i + 0.72) / 9, z0 - 0.55, 0.05), i % 2 ? 0x7e8688 : 0x868e90, up);
    for (const z of [z0 - 0.55, z0 + 0.7, m, z1 - 0.7, z1 + 0.55]) steel.tube(over(0, z), over(1, z), 0.028, GREY, 4); for (const w of [0, 1]) steel.tube(over(w, z0 - 0.58), over(w, z1 + 0.58), 0.04, GREY);
    bulbs.block(x0 - 1.2, x0 - 1.1, y + 2.62, y + 2.66, m - 1.6, m + 1.6, 0xffe9c4, true);
    // A bench without arms, a map of the line, the machine.
    for (let i = 0; i < 3; i++) stone.block(px + 0.1 + i * 0.13, px + 0.21 + i * 0.13, y + 0.42, y + 0.47, z0 + 0.5, z1 - 1.7, 0x8a6238, true); for (const z of [z0 + 0.7, z1 - 1.9]) steel.block(px + 0.24, px + 0.3, y, y + 0.42, z - 0.03, z + 0.03, GREY);
    steel.block(px + 0.02, px + 0.05, y + 0.85, y + 1.95, z1 - 1.05, z1 - 0.45, 0xe8e5da, true); steel.quad([px + 0.055, y + 1.6, z1 - 1], [px + 0.055, y + 1.6, z1 - 0.5], [px + 0.055, y + 1.9, z1 - 0.5], [px + 0.055, y + 1.9, z1 - 1], 0xc4141c, EAST); steel.wire([[px + 0.056, y + 1.0, z1 - 0.95], [px + 0.056, y + 1.2, z1 - 0.7], [px + 0.056, y + 1.5, z1 - 0.62]], 0.012, 0x2b5f9a, 3);
    const mz = z0 - 0.75; sat(px, mz, stone, steel, bulbs); steel.block(px - 0.24, px + 0.24, h(mz), h(mz) + 1.75, mz - 0.22, mz + 0.22, 0x1b1d1f); steel.quad([px + 0.245, h(mz) + 1.05, mz - 0.17], [px + 0.245, h(mz) + 1.05, mz + 0.17], [px + 0.245, h(mz) + 1.6, mz + 0.17], [px + 0.245, h(mz) + 1.6, mz - 0.17], 0x4c5458, EAST); bulbs.quad([px + 0.25, h(mz) + 1.36, mz - 0.13], [px + 0.25, h(mz) + 1.36, mz + 0.05], [px + 0.25, h(mz) + 1.54, mz + 0.05], [px + 0.25, h(mz) + 1.54, mz - 0.13], 0x7f9a96, EAST);
    // The name hangs across the platform, to be read from both ways.
    sat(px, m); const name = n ? 'TERRY & MERCER' : 'TERRY & THOMAS'; for (const s of [-1, 1]) { const z = s < 0 ? z0 - 0.5 : z1 + 0.5; steel.block(x0 - 1.95, x0 - 0.75, y + 2.24, y + 2.52, z - 0.02, z + 0.02, 0x2c3b40, true); for (const x of [x0 - 1.8, x0 - 0.9]) steel.tube([x, y + 2.52, z], [x, y + 2.86, z], 0.008, GREY, 3); for (const o of [-1, 1]) steel.text(name, 0.095, 0xf1efe6, [0, 0, o], (u_, v) => [x0 - 1.35 + u_ * o, y + 2.33 + v, z + o * 0.025]); }
    // A thin post with the sign of the stop at the head of the platform.
    sat(x1 + 0.5, a - 0.9); steel.tube([x1 + 0.5, 0.15, a - 0.9], [x1 + 0.5, 3.1, a - 0.9], 0.03, GREY); for (const o of [-1, 1]) { steel.quad([x1 + 0.28, 2.45, a - 0.9 + o * 0.035], [x1 + 0.72, 2.45, a - 0.9 + o * 0.035], [x1 + 0.72, 3.05, a - 0.9 + o * 0.035], [x1 + 0.28, 3.05, a - 0.9 + o * 0.035], 0xd97a1c, [0, 0, o]); steel.text('STREETCAR', 0.046, 0xffffff, [0, 0, o], (u_, v) => [x1 + 0.5 + u_ * o, 2.55 + v, a - 0.9 + o * 0.04]); steel.block(x1 + 0.4, x1 + 0.6, 2.72, 2.94, a - 0.9 + (o > 0 ? 0.035 : -0.045), a - 0.9 + (o > 0 ? 0.045 : -0.035), 0xffffff, true).block(x1 + 0.43, x1 + 0.57, 2.83, 2.91, a - 0.9 + (o > 0 ? 0.045 : -0.05), a - 0.9 + (o > 0 ? 0.05 : -0.045), 0xd97a1c, true); }
    // Shrubs behind the platform, in a strip of earth with a kerb around it.
    { const e0 = a + 1.4, e1 = b - 1.4, k = Math.round((e1 - e0) / 1.8), w0 = x1 - 0.12, w1 = x1 - 1.12, cut = Array.from({ length: k + 1 }, (_, i) => mix(e0, e1, i / k)); strip(w0, w1, cut, () => 0.27, EARTH);
      for (let i = 1; i <= k; i++) { sat((w0 + w1) / 2, (cut[i - 1] + cut[i]) / 2, stone); stone.block(w1 - 0.13, w1, -0.1, 0.33, cut[i - 1], cut[i], KERB).block(w0, w0 + 0.13, -0.1, 0.33, cut[i - 1], cut[i], KERB); if (i === 1) stone.block(w1 - 0.13, w0 + 0.13, -0.1, 0.33, e0 - 0.13, e0, KERB); if (i === k) stone.block(w1 - 0.13, w0 + 0.13, -0.1, 0.33, e1, e1 + 0.13, KERB); }
      const many = n ? 5 : 9; for (let i = 0; i < many; i++) bush((w0 + w1) / 2 + 0.12 * (hash(i, 7) - 0.5), 0.27, mix(e0 + 0.6, e1 - 0.6, i / (many - 1)), 0.4 + 0.16 * hash(i, n), [0x3d6a2f, 0x4b7a2c, 0x5b7440][i % 3], i); }
  });
  // ---- The wire and what carries it: grey posts with a long arm. Where the track bends the wire goes from post to post as well.
  const wireAt = (i: number): P3 => [ROUTE.x[i], 5.52, ROUTE.z[i]], from = ROUTE.to(-99, 200)[0], to = ROUTE.to(20, -387.2)[0];
  for (const [x, z, over] of POSTS) {
    sat(x, z); const [s] = ROUTE.to(x, z), tx = ROUTE.x[s], tz = ROUTE.z[s], along = Math.abs(ROUTE.x[s + 2] - tx) > Math.abs(ROUTE.z[s + 2] - tz), end: P3 = along ? [x, 5.95, tz + over * 0.5] : [tx + over * 0.6, 5.95, z];
    steel.turned(x, 0, z, [[0.24, 0], [0.24, 0.22], [0.14, 0.25], [0.105, 8], [0.01, 8.12]], 0x9ba0a2, 9);
    steel.tube([x, 5.95, z], end, 0.032, 0x9ba0a2, 5).tube([x, 7.5, z], [mix(x, end[0], 0.72), 5.97, mix(z, end[2], 0.72)], 0.012, 0x6d7274, 3).turned(x, 5.86, z, [[0.16, 0], [0.16, 0.18]], 0x7d8284, 8);
    steel.tube([mix(x, end[0], 0.8), 5.95, mix(z, end[2], 0.8)], [tx, 5.56, tz], 0.014, 0x3a3f42, 3).tube(end, [end[0], 5.75, end[2]], 0.012, 0x3a3f42, 3); steel.turned(mix(x, end[0], 0.45), 5.9, mix(z, end[2], 0.45), [[0.05, 0], [0.05, 0.1]], 0x6b3a2a, 6);
  }
  const hung = [from, ...POSTS.map(([x, z]) => ROUTE.to(x, z)[0]), to].sort((a, b) => a - b), marks = hung.flatMap((s, i) => { const e = hung[i + 1]; if (e === undefined) return [s]; const n = ROUTE.fast.slice(s, e).some((v) => v < 6) ? Math.ceil((e - s) / 4) : 1; return Array.from({ length: n }, (_, k) => Math.round(mix(s, e, k / n))); });
  for (let i = 1; i < marks.length; i++) { const a = wireAt(marks[i - 1]), b = wireAt(marks[i]); steel.tube(a, b, 0.011, 0x2c2f31, 4, 0.011, [spots.at(a[0], a[2]), spots.at(b[0], b[2])]); }
  // ---- Street lamps: a dark green post, an arm, and a lantern like a bell.
  for (const [x, z, over] of LANTERNS) {
    sat(x, z); const u = x + over * 0.95; steel.turned(x, 0.15, z, [[0.2, 0], [0.2, 0.12], [0.13, 0.2], [0.12, 0.7], [0.08, 0.78], [0.06, 5.35], [0.01, 5.5]], SPRUCE, 8).tube([x, 5.1, z], [u + over * 0.06, 5.1, z], 0.032, SPRUCE, 5).wire([[x, 4.55, z], [x + over * 0.22, 4.86, z], [x + over * 0.5, 5.07, z]], 0.02, SPRUCE, 4);
    steel.turned(u, 4.28, z, [[0.31, 0], [0.25, 0.09], [0.15, 0.2], [0.13, 0.42], [0.03, 0.6], [0.03, 0.82]], SPRUCE, 10).turned(u, 3.9, z, [[0.05, 0], [0.13, 0.03], [0.13, 0.05]], SPRUCE, 8); for (let i = 0; i < 6; i++) { const a = (i / 6) * tau; steel.tube([u + Math.cos(a) * 0.17, 4.28, z + Math.sin(a) * 0.17], [u + Math.cos(a) * 0.125, 3.94, z + Math.sin(a) * 0.125], 0.008, SPRUCE, 3); }
    bulbs.turned(u, 3.95, z, [[0.1, 0], [0.15, 0.32]], 0xffe2b0, 10);
  }
  // ---- The court on the south side of the warehouse: tables, red screens, benches, hoops for bikes, long grass.
  for (const [x0, x1, z0, z1] of PAVED) {
    const nx = Math.ceil((x1 - x0) / 1.6), nz = Math.ceil((z1 - z0) / 1.6), p = (i: number, j: number): P2 => [mix(x0, x1, i / nx), mix(z0, z1, j / nz)], tile = (a: P2, b: P2, c: P2, d: P2, y: number, out: P3, k = 0) => brick.quad([a[0], FLAG, a[1]], [b[0], FLAG, b[1]], [c[0], y, c[1]], [d[0], y, d[1]], [0xa9917f, 0xa48b79, 0xad9584][k % 3], out, undefined, [a, b, c, d].map((q) => spots.at(...q)));
    for (let i = 0; i < nx; i++) { for (let j = 0; j < nz; j++) tile(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), FLAG, UP, Math.floor(hash(i, j) * 3)); tile(p(i, 0), p(i + 1, 0), p(i + 1, 0), p(i, 0), -0.4, NORTH); tile(p(i, nz), p(i + 1, nz), p(i + 1, nz), p(i, nz), -0.4, SOUTH); }
    for (let j = 0; j < nz; j++) { tile(p(0, j), p(0, j + 1), p(0, j + 1), p(0, j), -0.4, WEST); tile(p(nx, j), p(nx, j + 1), p(nx, j + 1), p(nx, j), -0.4, EAST); }
  }
  for (const [x, z] of TABLES) {
    sat(x, z); const y = FLAG; steel.turned(x, y, z, [[0.22, 0], [0.22, 0.02], [0.03, 0.05], [0.03, 0.7], [0.36, 0.71], [0.36, 0.74], [0.01, 0.745]], 0x24282a, 9);
    for (const [u, v] of [[-0.72, 0], [0.72, 0]]) { const s = Math.sign(u); stone.block(x + u - 0.2, x + u + 0.2, y + 0.43, y + 0.46, z + v - 0.2, z + v + 0.2, 0x9a6b3a, true).block(x + u + s * 0.19 - 0.015, x + u + s * 0.19 + 0.015, y + 0.62, y + 0.86, z - 0.2, z + 0.2, 0x9a6b3a, true); for (const [i, j] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) steel.tube([x + u + i * 0.17, y, z + j * 0.17], [x + u + i * 0.17, y + (i === s ? 0.86 : 0.44), z + j * 0.17], 0.011, 0x24282a, 3); }
  }
  const fence: P2[] = [[25.6, 114.4], [22.4, 114.5], [19.2, 114.4], [16, 114.5], [12.8, 114.4], [11, 112.6], [11, 109.6]];
  fence.forEach(([x, z], i) => { sat(x, z, steel); steel.turned(x, FLAG, z, [[0.17, 0], [0.17, 0.03], [0.025, 0.05], [0.025, 1.02], [0.04, 1.03], [0.01, 1.08]], 0xa9acac, 7); const q = fence[i + 1]; if (!q) return; const l = Math.hypot(q[0] - x, q[1] - z), u: P2 = [(q[0] - x) / l, (q[1] - z) / l], own = [spots.at(x, z), spots.at(...q)], at = (k: number, y: number): P3 => [x + u[0] * k, y, z + u[1] * k], out: P3 = [-u[1], 0, u[0]];
    for (const [y0, y1, w, c] of [[0.34, 1.06, 0, 0x8c1219], [0.42, 0.44, 0.012, 0xd9a94e], [0.96, 0.98, 0.012, 0xd9a94e]] as const) for (const o of w ? [-1, 1] : [1]) { const m: P3 = [out[0] * w * o, 0, out[2] * w * o]; steel.quad(add(at(0.08, y0), m), add(at(l - 0.08, y0), m), add(at(l - 0.08, y1), m), add(at(0.08, y1), m), c, [out[0] * o, 0, out[2] * o], undefined, [own[0], own[1], own[1], own[0]]); } });
  for (const z of [90, 94, 98.4]) { sat(3.6, z); for (let i = 0; i < 4; i++) stone.block(3.25 + i * 0.13, 3.35 + i * 0.13, 0.61, 0.65, z - 0.95, z + 0.95, 0xa27a4c, true); for (let i = 0; i < 3; i++) stone.block(3.8, 3.84, 0.78 + i * 0.13, 0.88 + i * 0.13, z - 0.95, z + 0.95, 0xa27a4c, true); for (const e of [-0.8, 0.8]) steel.block(3.28, 3.76, 0.19, 0.6, z + e - 0.03, z + e + 0.03, 0x5a5f60).tube([3.78, 0.6, z + e], [3.86, 1.18, z + e], 0.022, 0x5a5f60, 5); }
  for (const z of [108.2, 113.4]) { sat(1.5, z); for (let i = 0; i < 5; i++) steel.wire(Array.from({ length: 8 }, (_, k): P3 => { const a = (k / 7) * pi; return [1.5, k === 0 || k === 7 ? 0.2 : 0.75 + 0.27 * Math.sin(a), z - 1.2 + i * 0.6 - 0.27 * Math.cos(a)]; }), 0.026, 0xb3b7b8, 4); }
  for (const [z, c, s] of [[107.6, 0x9c1a1e, 1], [108.8, 0x23404f, -1], [112.8, 0x2f3331, 1], [114.4, 0xb9b4a4, 1]]) {
    sat(1.5, z); const y = FLAG + 0.34, at = (u: number, v: number): P3 => [1.5 + s * u, y + v, z + 0.08 + v * 0.07], hub: P3 = at(-0.5, 0), fork: P3 = at(0.52, 0), crank = at(-0.06, -0.05), seat = at(-0.22, 0.42), head = at(0.36, 0.45);
    for (const m of [hub, fork]) { const w = Array.from({ length: 13 }, (_, i): P3 => { const a = (i / 12) * tau; return [m[0] + Math.cos(a) * 0.33, m[1] + Math.sin(a) * 0.33, m[2] + Math.sin(a) * 0.023]; }); steel.wire(w, 0.017, 0x17191a, 3); for (let i = 0; i < 6; i++) steel.tube(w[i], w[i + 6], 0.003, 0x9da1a2, 3); }
    for (const [a, b] of [[crank, seat], [crank, head], [seat, head], [hub, crank], [hub, seat], [head, fork]]) steel.tube(a, b, 0.016, c, 4); steel.tube(seat, at(-0.25, 0.56), 0.012, 0x9da1a2, 3).tube(at(-0.36, 0.57), at(-0.13, 0.58), 0.045, 0x1a1a1a, 5, 0.02).tube(head, at(0.34, 0.6), 0.012, 0x9da1a2, 3); const bar = at(0.36, 0.6); steel.tube([bar[0], bar[1], bar[2] - 0.27], [bar[0], bar[1], bar[2] + 0.27], 0.013, 0x1a1a1a, 4);
  }
  strip(0.75, 2.1, [99.6, 102, 104.4, 106], () => 0.265, EARTH); strip(0.75, 2.1, [116.4, 119, 122, 125], () => 0.265, EARTH);
  for (const [z0, z1] of [[99.6, 106], [116.4, 125]]) for (let z = z0; z < z1 - 0.1; z += 1.6) { const e = Math.min(z1, z + 1.6); sat(1.4, (z + e) / 2, stone); stone.block(0.65, 0.77, -0.1, 0.31, z, e, KERB).block(2.08, 2.2, -0.1, 0.31, z, e, KERB); if (z === z0) stone.block(0.65, 2.2, -0.1, 0.31, z - 0.12, z, KERB); if (e === z1) stone.block(0.65, 2.2, -0.1, 0.31, z1, z1 + 0.12, KERB); }
  for (let i = 0; i < 100; i++) {
    const south = i % 2, x = 0.85 + 1.1 * hash(i, 1), z = (south ? 116.8 : 99.9) + (south ? 7.8 : 5.7) * hash(i, 2), h = 0.45 + 0.4 * hash(i, 3); sat(x, z, stone);
    for (let q = 0; q < 6; q++) { const a = q * 1.05 + i, r = h * (0.35 + 0.45 * hash(i, q + 4)), c = [0xa8954a, 0x7f8a3c, 0x647a34, 0xb39d57][(i + q) % 4], w = 0.011, o = (k: number, y: number, e: number): P3 => [x + Math.cos(a) * r * k - Math.sin(a) * w * e, 0.24 + h * y, z + Math.sin(a) * r * k + Math.cos(a) * w * e], up: P3 = [Math.cos(a) * 0.5, 0.9, Math.sin(a) * 0.5], tip = o(1, q % 3 ? 0.78 : 1.12, 0), l = o(0.3, 0.72, 1), k = o(0.3, 0.72, -1);
      stone.quad(o(0.02, 0, 1), o(0.02, 0, -1), k, l, c, up).quad(l, k, tip, tip, c, up); }
  }
  // At night a round of light lies below each lantern and under the roofs of the stops.
  const pool = new Pen(), rings = [[0, 1], [0.9, 0.72], [1.9, 0.33], [3.1, 0.1], [4.6, 0]];
  for (const [x, z, k] of [...LANTERNS.map(([x, z, over]) => [x + over * 0.95, z, 1]), ...DECKS.map(([edge, , a, b], n) => [edge - 1.2, (a + b) / 2 + (n ? 0 : -1.4), 1.3])]) for (let j = 1; j < rings.length; j++) for (let i = 0; i < 14; i++) {
    const at = (r: number, q: number): P3 => [x + Math.cos((q / 14) * tau) * r, k > 1 ? RISE + 0.03 : 0.29, z + Math.sin((q / 14) * tau) * r], [r0, l0] = rings[j - 1], [r1, l1] = rings[j], c = [at(r0, i), at(r1, i), at(r1, i + 1), at(r0, i + 1)] as const, from = pool.col.length; pool.quad(...c, 0xffffff, UP, undefined, c.map((q) => spots.at(q[0], q[2])));
    for (let v = from; v < pool.col.length; v += 3) { const e = Math.hypot(pool.pos[v] - x, pool.pos[v + 2] - z) < (r0 + r1) / 2 ? l0 : l1; pool.col[v] = e * k; pool.col[v + 1] = e * k * 0.6; pool.col[v + 2] = e * k * 0.26; }
  }
  // Lamps of the street shine like those of the cars.
  for (let i = 0; i < bulbs.col.length; i++) bulbs.col[i] *= 1.7;
  // The bricks of the lane come last. pave() lays them between the rails and the kerb.
  const court = brick.own.length; for (const { z0, z1, c } of LANES) { const n = Math.round((z1 - z0) / LONG); for (let i = 0; i < n; i++) for (let k = 0; k < ACROSS; k++) brick.quad([k, 0, i], [k + 1, 0, i], [k + 1, 0, i + 1], [k, 0, i + 1], c[Math.floor(hash(i, k) * c.length)], UP); }
  return { stone, steel, glass, bulbs, brick, court, pool };
}

// ---- One streetcar: three parts on two joints, 20.1 metres long, a cab at both ends. x to the right, the front looks to -z, its middle is at 0. ----
// Doors and windows were measured in side views: each end has one door, on its driver's right. Its other side has a third window there.

/** Half its length, where a part at the end stops and the middle one begins, and the joint between them. */
const HALF = 10.05, TAIL = 3.8, MID = 3, JOINT = (TAIL + MID) / 2, WIDE = 1.23, FLOOR = 0.4, CAB = 0.74, DARK = 0x16191b, PALE = 0xb9bdbf;
/** Two marks that each car replaces by its own colours: for its body and for its bumper. */
const PAINT = 0xffffff, BUMP = 0xffff00;
const COATS: { body: number; bump: number; name: string }[] = [{ body: 0x9a0911, bump: 0x9a0911, name: '301' }, { body: 0x582d8c, bump: 0xe8e8e2, name: '303' }];
/** How far the wall leans in at some heights: on the sides, and at the face. */
const LEAN: P3[] = [[0.28, 0.05, 0.05], [0.36, 0, 0], [2.76, 0, 0], [2.95, 0.06, 0], [3.12, 0.12, 0.02], [3.26, 0.18, 0.05], [3.36, 0.28, 0.14], [3.4, 0.5, 0.4]];
const lean = (y: number, k: 1 | 2) => { let i = 1; while (i < LEAN.length - 1 && LEAN[i][0] < y) i++; const [a, b] = [LEAN[i - 1], LEAN[i]]; return mix(a[k], b[k], clamp((y - a[0]) / (b[0] - a[0]), 0, 1)); };
type Look = 'paint' | 'bump' | 'dark' | 'glass' | 'white' | 'open';
/** A column of the wall: x and q, metres from the front, and which way it looks. */
interface Node_ { x: number; q: number; nx: number; nq: number }
/** Which part a corner follows: this one, or one between two of them by so many sixteenths. */
const joint = (a: number, b = 0, w = 0) => a | (b << 3) | (w << 6);
const within = (v: number, a: number, b: number) => v > a && v < b;
const wall = (qs: number[]): Node_[] => qs.map((q) => ({ x: WIDE, q, nx: 1, nq: 0 }));

function car() {
  const skin = new Pen(), room = new Pen(), glass = new Pen(), beam = new Pen(), all = [skin, room, glass, beam], part = (n: number) => { for (const p of all) p.at = joint(n); };
  /** A sheet over both halves of the outline. put: where a point of it is in the car. */
  const sheet = (nodes: Node_[], levels: number[], look: (side: number, n: Node_, m: Node_, y: number) => Look, put: (x: number, y: number, q: number) => P3) => {
    const at = nodes.map((n) => levels.map((y): P3 => { const f = -n.nq, d = mix(lean(y, 1), lean(y, 2), f), crest = f === 1 && within(y, 1.4, 1.55) ? 0.13 * Math.max(0, 1 - (n.x / 0.5) ** 2) : 0; return [n.x * (1 - d / WIDE), y + crest, n.q + f * (0.17 * Math.max(0, y - 1.2) + d * 1.5)]; }));
    const no = at.map((c, i) => c.map((_, j): P3 => { const a = at[Math.min(i + 1, at.length - 1)][j], b = at[Math.max(i - 1, 0)][j], u = c[Math.min(j + 1, c.length - 1)], v = c[Math.max(j - 1, 0)], n = unit(cross(add(a, b, -1), add(u, v, -1)), EAST); if (!i && nodes[0].x === 0) n[0] = 0; return dot(n, [nodes[i].nx, 0.01, nodes[i].nq]) < 0 ? [-n[0], -n[1], -n[2]] : n; }));
    // The bumper stands out from the wall, at the face more than on the sides.
    if (nodes[0].x === 0) nodes.forEach((n, i) => { if (n.nq < 0 || n.q < 1.56) levels.forEach((y, j) => { if (within(y, 0.595, 0.855)) { const k = mix(0.02, 0.075, -n.nq), p = at[i][j]; at[i][j] = [p[0] + n.nx * k, y, p[2] + n.nq * k]; } }); });
    for (const e of [-1, 1]) {
      const o = put(0, 0, 0), points = at.map((c) => c.map(([x, y, q]) => put(e * x, y, q))), normals = no.map((c) => c.map(([x, y, q]) => add(put(e * x, y, q), o, -1)));
      for (let i = 1; i < nodes.length; i++) {
        // On the sides the wall is flat, and one piece goes on up to where something else begins.
        const n = nodes[i - 1], m = nodes[i], flat = n.nx === 1 && (nodes[0].x > 0 || n.q > 1.56), what = (j: number) => look(e, n, m, (levels[j - 1] + levels[j]) / 2);
        for (let from = 1, j = 1; j < levels.length; from = ++j) {
          const k = what(j); if (flat && levels[j - 1] > 0.35) while (levels[j + 1] < 2.77 && what(j + 1) === k) j++; if (k === 'open') continue;
          const a = normals[i - 1][from - 1], b = normals[i][j], ledge = levels[j] - levels[from - 1] < 0.015;
          (k === 'glass' ? glass : skin).quad(points[i - 1][from - 1], points[i][from - 1], points[i][j], points[i - 1][j], k === 'glass' ? 0x10181b : k === 'white' ? 0xe6e6e0 : k === 'dark' ? 0x0d0f10 : k === 'bump' ? BUMP : PAINT, add(a, b), ledge ? undefined : [a, normals[i][from - 1], b, normals[i - 1][j]]);
        }
        const t = levels.length - 1, a = points[i - 1][t], b = points[i][t]; skin.quad(a, b, [0, 3.42, b[2]], [0, 3.42, a[2]], 0x6f7476, UP);
      }
    }
  };
  // ---- Both ends. The rear one is the front one turned around.
  const LONG = HALF - TAIL, corner = [22, 45, 68, 90].map((a): Node_ => { const r = (a * pi) / 180; return { x: 1.05 + 0.18 * Math.sin(r), q: 0.1 + 0.3 * (1 - Math.cos(r)), nx: a === 90 ? 1 : Math.sin(r), nq: a === 90 ? 0 : -Math.cos(r) }; });
  const ends: Node_[] = [...[0, 0.17, 0.34, 0.5, 0.75, 1.05].map((x): Node_ => ({ x, q: 0.1 * (x / 1.05) ** 2, nx: 0, nq: -1 })), ...corner, ...wall([0.64, 0.68, 1.4, 1.44, 1.55, 1.57, 1.63, 1.66, 1.76, 2.34, 2.44, 2.47, 2.59, 2.62, 4, 4.03, 4.13, 4.16, 5.7, 5.73, LONG])];
  const high = [0.28, 0.36, 0.59, 0.6, 0.68, 0.74, 0.85, 0.86, 1.46, 1.5, 2.4, 2.6, 2.64, 2.76, 2.9, 2.95, 3.12, 3.26, 3.36, 3.4];
  for (const s of [1, -1]) {
    part(s > 0 ? 0 : 2); const put = (x: number, y: number, q: number): P3 => [s * x, y, s * (q - HALF)], box = (pen: Pen, x0: number, x1: number, y0: number, y1: number, q0: number, q1: number, c: number) => { const a = put(x0, y0, q0), b = put(x1, y1, q1); pen.block(Math.min(a[0], b[0]), Math.max(a[0], b[0]), y0, y1, Math.min(a[2], b[2]), Math.max(a[2], b[2]), c, true); }, ahead: P3 = [0, 0, -s];
    sheet(ends, high, (side, a, b, y) => {
      const q = (a.q + b.q) / 2, face = a.nq === -1; if (within(y, 0.6, 0.85) && q < 1.55) return 'bump';
      if (face && b.nq === -1) return within(y, 1.5, 2.9) ? 'glass' : within(y, 1.46, 2.95) ? 'dark' : 'paint'; if (b.nq < 0) return face && within(y, 1.46, 2.95) ? 'dark' : 'paint'; if (a.nq < 0) return 'paint';
      if (within(q, 1.63, 2.47)) { // the door on the right, a window on the left
        if (side > 0) return !within(y, 0.36, 2.64) || within(y, 0.28, 0.36) ? 'paint' : !within(q, 1.66, 2.44) || y > 2.6 ? 'dark' : within(q, 1.76, 2.34) && within(y, 0.74, 2.4) ? 'glass' : 'paint';
        if (within(y, 1.46, 2.64)) return within(q, 1.66, 2.44) && within(y, 1.5, 2.6) ? 'glass' : 'dark';
      }
      if (within(y, 0.68, 0.74) && q > 1.57) return 'white'; if (within(y, 1.5, 2.6) && (within(q, 0.68, 1.4) || within(q, 2.62, 4) || within(q, 4.16, 5.7))) return 'glass';
      return within(y, 1.46, 2.64) && (within(q, 0.64, 1.44) || within(q, 2.59, 4.03) || within(q, 4.13, 5.73)) ? 'dark' : 'paint';
    }, put);
    // Lamps: a large one over two small ones, orange ones high up and along the sides. At the rear red ones.
    const front = s > 0; for (const e of [-1, 1]) {
      for (const [x, y, r, c] of [[0.92, 1.13, 0.068, front ? 0xfff6e2 : 0x5a0808], [0.85, 0.98, 0.045, front ? 0xffffff : 0xff2a1a], [0.98, 0.98, 0.045, front ? 0x9a5208 : 0xff2a1a]] as const) { const q = 0.1 * (x / 1.05) ** 2; skin.disc(put(e * x, y, q - 0.006), r + 0.016, 0x54585a, ahead, 12); room.disc(put(e * x, y, q - 0.014), r, c, ahead, 12); }
      room.disc(put(e * 0.86, 3.05, 0.41), 0.034, 0xff9a2a, ahead, 8).disc(put(e * 0.95, 3, 0.4), 0.034, 0xff2a1a, ahead, 8); for (const q of [2.9, 5.6]) box(room, e * 1.22, e * 1.245, 0.95, 1, q, q + 0.09, 0xff8a1a);
      // The line of the bonnet, the mirrors.
      skin.wire([[0, 1.02, 0.0], [0.34, 1.06, 0.008], [0.7, 1.2, 0.04], [1.02, 1.4, 0.1]].map(([x, y, q]) => put(e * x, y, q - 0.002)), 0.006, 0x3a3a3a, 3).wire([put(e * 1.16, 2.78, 0.36), put(e * 1.4, 2.74, 0.2), put(e * 1.42, 2.6, 0.18)], 0.018, DARK, 4); box(skin, e * 1.42 - 0.09, e * 1.42 + 0.09, 2.16, 2.6, 0.12, 0.22, DARK);
    }
    skin.wire([put(-0.35, 1.52, 0.03), put(-0.62, 2.05, 0.13), put(-0.62, 2.45, 0.2)], 0.011, DARK, 4).wire([put(-0.29, 1.52, 0.03), put(-0.6, 2, 0.12)], 0.008, DARK, 4);
    // The name of the lake in lamps behind the glass. At the rear the board is dark.
    skin.quad(put(-1, 2.6, 0.42), put(1, 2.6, 0.42), put(1, 2.92, 0.45), put(-1, 2.92, 0.45), 0x060707, ahead); if (front) room.text('LAKE UNION', 0.2, 0xffb818, ahead, (u, v) => put(-u, 2.66 + v, 0.39 + v * 0.1), 0.2);
    // The cab: desk, seat, and a wall with a door in it. Then the room with its seats, two steps above the middle of the car.
    room.quad(put(-1.19, CAB, 0.2), put(1.19, CAB, 0.2), put(1.19, CAB, 5.7), put(-1.19, CAB, 5.7), 0x565b5d, UP).quad(put(-1.19, FLOOR, 5.7), put(1.19, FLOOR, 5.7), put(1.19, FLOOR, HALF - JOINT), put(-1.19, FLOOR, HALF - JOINT), 0x565b5d, UP).quad(put(-1.19, FLOOR, 5.7), put(1.19, FLOOR, 5.7), put(1.19, CAB, 5.7), put(-1.19, CAB, 5.7), 0xd9a521, put(0, 0, 99));
    box(room, -1, 1, CAB, 1.36, 0.24, 0.62, 0xa9adad); box(room, -0.26, 0.26, 1.18, 1.24, 1.05, 1.5, 0x2b3034); box(room, -0.26, 0.26, 1.24, 1.95, 1.46, 1.54, 0x2b3034);
    for (const e of [-1, 1]) {
      box(room, Math.min(e * 0.42, e * 1.16), Math.max(e * 0.42, e * 1.16), CAB, 2.95, 1.57, 1.61, 0x6f7476); room.tube(put(e * 0.3, CAB, 5.5), put(e * 0.3, 2.96, 5.5), 0.018, 0xe0b52a, 5);
      for (const q of [2.75, 3.6, 4.45]) { const [a, b] = [Math.min(e * 0.3, e * 1.14), Math.max(e * 0.3, e * 1.14)]; box(room, a, b, CAB + 0.4, CAB + 0.48, q, q + 0.44, 0x40607e); box(room, a, b, CAB + 0.48, CAB + 1.08, q + 0.42, q + 0.48, 0x40607e); box(room, Math.min(e * 0.5, e * 0.6), Math.max(e * 0.5, e * 0.6), CAB, CAB + 0.4, q + 0.18, q + 0.26, 0x7d8284); }
      for (const [a, b] of e > 0 ? [[0.5, 1.62], [2.48, LONG]] : [[0.5, LONG]]) room.quad(put(e * 1.19, FLOOR, a), put(e * 1.19, FLOOR, b), put(e * 1.19, 1.45, b), put(e * 1.19, 1.45, a), PALE, [-e * s, 0, 0]);
      room.quad(put(e * 1.18, 2.65, 0.7), put(e * 1.18, 2.65, LONG), put(e * 1.02, 3, LONG), put(e * 1.02, 3, 0.7), PALE, [-e * s, -0.4, 0]).quad(put(e * 0.64, 2.985, 1.7), put(e * 0.48, 2.985, 1.7), put(e * 0.48, 2.985, 6.2), put(e * 0.64, 2.985, 6.2), 0xfffdf4, DOWN);
    }
    room.quad(put(-1.05, 3, 0.6), put(1.05, 3, 0.6), put(1.05, 3, LONG + 0.4), put(-1.05, 3, LONG + 0.4), 0xcfd2d2, DOWN);
    // Below: the truck with four wheels, close to the ground.
    box(skin, -1.05, 1.05, 0.14, 0.34, 1.7, 4.1, 0x141617); for (const q of [2, 3.8]) for (const e of [-1, 1]) for (let i = 0; i < 12; i++) { const a = (i / 12) * tau, b = ((i + 1) / 12) * tau, w = (t: number, x: number) => put(e * x, 0.36 + Math.sin(t) * 0.3, q + Math.cos(t) * 0.3), rim = w(b, 0.86); skin.quad(w(a, 0.86), rim, w(b, 0.72), w(a, 0.72), 0x33383a, add(w((a + b) / 2, 0.8), put(e * 0.8, 0.36, q), -1)).quad(put(e * 0.86, 0.36, q), w(a, 0.86), rim, rim, 0x2a2e30, [e * s, 0, 0]); }
    // On the roof: boxes for cooling, brakes and cables.
    const grey = 0xa4a9aa; box(skin, -0.72, 0.72, 3.38, 3.74, 1.5, front ? 2.9 : 3.9, grey); box(skin, -0.76, 0.76, 3.7, 3.76, 1.46, front ? 2.94 : 3.94, 0xb7bbbc); for (let i = 0; i < 6; i++) box(skin, -0.735, 0.735, 3.44, 3.66, 1.6 + i * 0.2, 1.68 + i * 0.2, 0x5b6163); if (!front) { box(skin, -0.6, 0.6, 3.38, 3.62, 4.2, 5.9, 0x8c9294); for (let i = 0; i < 4; i++) box(skin, -0.62, 0.62, 3.42, 3.58, 4.35 + i * 0.4, 4.5 + i * 0.4, 0x565c5e); }
    // Its light on the road at night: a long one before the front, a red one behind.
    { const far = front ? [0, 0.7, 2, 4.5, 8, 14] : [0, 0.5, 1.3, 2.6], power = front ? [0.05, 0.2, 0.32, 0.18, 0.07, 0] : [0.2, 0.16, 0.06, 0], c = front ? [1, 0.88, 0.68] : [1, 0.06, 0.03], x = (i: number, j: number) => (j - 3) * (0.42 + far[i] * 0.075), at = (i: number, j: number) => put(x(i, j), 0.05, -0.05 - far[i]), side = [0, 0.3, 0.85, 1, 0.85, 0.3, 0];
      for (let i = 1; i < far.length; i++) for (let j = 1; j < 7; j++) { const from = beam.col.length; beam.quad(at(i - 1, j - 1), at(i - 1, j), at(i, j), at(i, j - 1), PAINT, UP); [[i - 1, j - 1], [i - 1, j], [i, j], [i, j - 1]].forEach(([a, b], v) => c.forEach((k, w) => { beam.col[from + v * 3 + w] = k * power[a] * side[b]; })); } }
  }
  // ---- The middle: two double doors on each side, and two windows between them.
  part(1); const cols = [0.05, 0.08, 1.2, 1.235, 1.35, 1.39, 2.675, 2.715, MID];
  sheet(wall([...cols.map((q) => -q).reverse(), ...cols]), [0.28, 0.36, 0.68, 0.74, 1.16, 1.2, 2.28, 2.32, 2.5, 2.54, 2.76, 2.95, 3.12, 3.26, 3.36, 3.4], (_, a, b, y) => {
    const q = Math.abs(a.q + b.q) / 2; if (within(q, 1.39, 2.675) && within(y, 0.36, 2.5)) return 'open'; if (within(q, 1.35, 2.715) && within(y, 0.36, 2.54)) return 'dark'; if (within(y, 0.68, 0.74)) return 'white';
    return within(q, 0.08, 1.2) && within(y, 1.2, 2.28) ? 'glass' : within(q, 0.05, 1.235) && within(y, 1.16, 2.32) ? 'dark' : 'paint';
  }, (x, y, q) => [x, y, q]);
  room.quad([-1.19, FLOOR, -JOINT], [1.19, FLOOR, -JOINT], [1.19, FLOOR, JOINT], [-1.19, FLOOR, JOINT], 0x565b5d, UP).quad([-1.05, 3, -JOINT], [1.05, 3, -JOINT], [1.05, 3, JOINT], [-1.05, 3, JOINT], 0xcfd2d2, DOWN); skin.block(-1.1, 1.1, 0.16, 0.34, -2.9, 2.9, 0x141617, true);
  for (const e of [-1, 1]) {
    for (const z of [-0.64, 0.64]) room.block(Math.min(e * 0.76, e * 1.16), Math.max(e * 0.76, e * 1.16), FLOOR + 0.4, FLOOR + 0.48, z - 0.55, z + 0.55, 0x40607e, true); room.block(Math.min(e * 1.17, e * 1.2), Math.max(e * 1.17, e * 1.2), FLOOR, 1.15, -1.3, 1.3, PALE); for (const z of [-1.28, 1.28]) room.tube([e * 0.62, FLOOR, z], [e * 0.62, 2.98, z], 0.018, 0xe0b52a, 5);
    room.tube([e * 0.62, 2.05, -1.28], [e * 0.62, 2.05, 1.28], 0.014, 0xe0b52a, 4).quad([e * 1.18, 2.33, -MID], [e * 1.18, 2.33, MID], [e * 1.02, 3, MID], [e * 1.02, 3, -MID], PALE, [-e, -0.4, 0]).quad([e * 0.64, 2.985, -2.9], [e * 0.48, 2.985, -2.9], [e * 0.48, 2.985, 2.9], [e * 0.64, 2.985, 2.9], 0xfffdf4, DOWN);
    // The leaves of the doors. Those that go to the front follow one part, those that go to the back another.
    for (const d of [-2.0325, 2.0325]) for (const w of [0, 1]) { part(3 + (e > 0 ? 2 : 0) + w); const a = d + (w ? 0 : -0.6425), b = a + 0.6425, x = e * (WIDE - 0.008), out: P3 = [e, 0, 0], q = (pen: Pen, z0: number, z1: number, y0: number, y1: number, c: number, o = 0) => pen.quad([x + o, y0, z0], [x + o, y0, z1], [x + o, y1, z1], [x + o, y1, z0], c, out); q(skin, a, a + 0.11, 0.37, 2.5, PAINT); q(skin, b - 0.11, b, 0.37, 2.5, PAINT); q(skin, a + 0.11, b - 0.11, 0.37, 0.7, PAINT); q(skin, a + 0.11, b - 0.11, 2.34, 2.5, PAINT); q(glass, a + 0.11, b - 0.11, 0.7, 2.34, 0x10181b); q(skin, w ? a : b - 0.03, w ? a + 0.03 : b, 0.37, 2.5, 0x0d0f10, e * 0.002); q(room, w ? a + 0.04 : b - 0.07, w ? a + 0.07 : b - 0.04, 1.2, 1.27, 0x46d06a, e * 0.004); }
    part(1);
  }
  // The room throws some light through its windows on the street beside it.
  for (const [n, a, b] of [[0, -9.4, -4.2], [1, -2.8, 2.8], [2, 4.2, 9.4]]) { part(n); for (const e of [-1, 1]) for (const [x0, x1, l0, l1] of [[1.15, 1.6, 0.1, 0.17], [1.6, 2.4, 0.17, 0.07], [2.4, 3.8, 0.07, 0]]) for (const [z0, z1, k0, k1] of [[a - 0.9, a, 0, 1], [a, b, 1, 1], [b, b + 0.9, 1, 0]]) { const from = beam.col.length; beam.quad([e * x0, 0.05, z0], [e * x1, 0.05, z0], [e * x1, 0.05, z1], [e * x0, 0.05, z1], PAINT, UP); [l0 * k0, l1 * k0, l1 * k1, l0 * k1].forEach((l, v) => { beam.col[from + v * 3] = l; beam.col[from + v * 3 + 1] = l * 0.82; beam.col[from + v * 3 + 2] = l * 0.55; }); } } part(1);
  for (const [a, b] of [[-2.4, -1], [-0.7, 0.7], [1, 2.4]]) skin.block(-0.62, 0.62, 3.38, 3.58, a, b, 0x9fa4a5).block(-0.64, 0.64, 3.42, 3.52, a + 0.2, a + 0.4, 0x565c5e).block(-0.64, 0.64, 3.42, 3.52, a + 0.6, a + 0.8, 0x565c5e);
  // The name of the line, small, low on the side.
  part(0); for (const e of [-1, 1]) skin.text('SOUTH LAKE UNION', 0.1, 0xe9e4dc, [e, 0, 0], (u, v) => [e * (WIDE + 0.004), 1.12 + v, -5.9 - u * e], 0.15);
  // ---- The bellows over both joints: ten folds of grey rubber. They begin and end on the outline of the walls, so nothing is left open.
  const ring: P2[] = [0.3, 0.5, 1.6, 2.76, 2.95, 3.2, 3.36, 3.4].map((y): P2 => [WIDE - lean(y, 1), y]), steps = 20; ring.push([0, 3.42]);
  for (const [a, b, z0, z1] of [[0, 1, -TAIL, -MID], [1, 2, MID, TAIL]]) {
    for (let i = 0; i < steps; i++) for (const e of [-1, 1]) for (let j = 1; j < ring.length; j++) { const p = (k: number, h: number): P3 => { const r = k % 2 ? 0.065 : 0; return [e * Math.max(0, ring[h][0] - r), ring[h][1] - (h > 4 ? r * 0.7 : 0), mix(z0, z1, k / steps)]; }, w = [i, i + 1, i + 1, i].map((k) => joint(a, b, Math.round((k / steps) * 16))); skin.quad(p(i, j - 1), p(i + 1, j - 1), p(i + 1, j), p(i, j), i % 2 ? 0x5d6264 : 0x868c8e, [e * ring[j][0] + 0.01 * e, j > 3 ? 2 : 0, 0], undefined, w); }
    // Cables hang from roof to roof.
    for (const x of [-0.8, -0.5, 0.6]) for (let i = 0; i < 4; i++) { const p = (k: number): P3 => [x, 3.42 + 0.2 * Math.sin((k / 4) * pi), mix(z0 - 0.2, z1 + 0.2, k / 4)]; skin.tube(p(i), p(i + 1), 0.022, x < -0.6 ? 0xc9ccca : 0x33383a, 4, 0.022, [joint(a, b, i * 4), joint(a, b, i * 4 + 4)]); }
  }
  // ---- The arm to the wire, on the front part close to the joint.
  part(0); const red = 0x3a2422, iron = 0x33383a, z = -5; skin.block(-0.5, 0.5, 3.4, 3.5, z - 0.9, z + 0.9, 0x4a4f51); for (const [u, v] of [[-0.42, -0.7], [0.42, -0.7], [-0.42, 0.7], [0.42, 0.7]]) skin.turned(u, 3.5, z + v, [[0.06, 0], [0.06, 0.04], [0.045, 0.06], [0.06, 0.09], [0.05, 0.16]], 0x6b3a2a, 7);
  skin.block(-0.48, 0.48, 3.64, 3.7, z + 0.55, z + 0.75, iron, true).tube([0, 3.7, z + 0.62], [0, 4.62, z - 0.55], 0.055, red, 8, 0.045).tube([0.12, 3.66, z + 0.3], [0.08, 4.58, z - 0.6], 0.015, iron, 5).tube([0, 4.62, z - 0.55], [-0.24, 5.4, z + 0.35], 0.022, iron, 6).tube([0, 4.62, z - 0.55], [0.24, 5.4, z + 0.35], 0.022, iron, 6).tube([-0.12, 4.62, z - 0.55], [0.12, 4.62, z - 0.55], 0.03, iron, 6);
  for (const v of [0.2, 0.5]) skin.wire([[-0.86, 5.24, z + v], [-0.68, 5.46, z + v], [0.68, 5.46, z + v], [0.86, 5.24, z + v]], 0.017, 0x1d2021, 5); for (const u of [-0.5, 0.5]) skin.tube([u, 5.44, z + 0.2], [u, 5.44, z + 0.5], 0.014, iron, 4);
  // The room is not lit by the sun but by its own strips under the ceiling: darker below, and darkest where the driver sits. What shines keeps its strength.
  for (let i = 0; i < room.own.length; i++) { const c = i * 3, y = room.pos[c + 1], shines = Math.abs(room.pos[c]) > 1.21 || y > 2.98 && room.col[c + 1] > 0.9 || Math.abs(room.pos[c + 2]) > HALF - 0.45 && y > 0.9, cab = !shines && Math.abs(room.pos[c + 2]) > HALF - 1.65 ? 0.4 : 1, k = shines ? 1.7 : cab * mix(0.3, 0.85, clamp((y - 0.4) / 2.2, 0, 1)) * (0.72 + 0.28 * Math.abs(room.nor[c + 1])); for (let j = 0; j < 3; j++) room.col[c + j] *= k; }
  return { skin, room, glass, beam };
}
/** The number of a car, on its face and in the corner of a window. */
function plate(name: string) {
  const pen = new Pen(); for (const s of [1, -1]) { pen.at = joint(s > 0 ? 0 : 2); const put = (x: number, y: number, q: number): P3 => [s * x, y, s * (q - HALF)]; pen.text(name, 0.1, 0xd2d5d5, [0, 0, -s], (u, v) => put(-u - 0.82, 1.55 + v, 0.095 + v * 0.17), 0.2); for (const e of [-1, 1]) pen.text(name, 0.08, 0xd2d5d5, [e * s, 0, 0], (u, v) => put(e * (WIDE + 0.004), 2.47 + v, 5.5 - u * e), 0.2); }
  return pen;
}

/** A part of a mesh that moves with the cars: whose corners these are. */
interface Piece { pen: Pen; /** Its first bone; without one it stands in the street. */ bone?: number; coat?: number }
const BONES = 7, STREET = BONES * COATS.length, SUNK = 40;
/** Puts both cars, and what stands in the street and is made of the same, into one shape that follows their bones. It is kept deep below the ground until the bones lift it,
 * because the map of roofs is read from the bare corners and must not find a car there. */
function join(pieces: Piece[]): THREE.BufferGeometry {
  const n = pieces.reduce((s, p) => s + p.pen.own.length, 0), m = pieces.reduce((s, p) => s + p.pen.index.length, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), who = new Uint16Array(n * 4), how = new Float32Array(n * 4), index = new Uint32Array(m), plain = tone(PAINT), mark = tone(BUMP); let v = 0, t = 0;
  for (const { pen, bone, coat } of pieces) {
    pos.set(pen.pos, v * 3); nor.set(pen.nor, v * 3); col.set(pen.col, v * 3); for (let i = 0; i < pen.index.length; i++) index[t++] = pen.index[i] + v;
    const body = coat === undefined ? null : tone(COATS[coat].body), bump = coat === undefined ? null : tone(COATS[coat].bump);
    for (const own of pen.own) {
      pos[v * 3 + 1] -= SUNK; if (bone === undefined) { who[v * 4] = STREET; how[v * 4] = 1; } else { const k = (own >> 6) / 16; who[v * 4] = bone + (own & 7); who[v * 4 + 1] = bone + ((own >> 3) & 7); how[v * 4] = 1 - k; how[v * 4 + 1] = k; }
      if (body && col[v * 3] === 1 && col[v * 3 + 1] === 1) { const c = col[v * 3 + 2] === plain[2] ? body : col[v * 3 + 2] === mark[2] ? bump : null; if (c) col.set(c, v * 3); } v++;
    }
  }
  const g = new THREE.BufferGeometry(); for (const [name, a, k] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['skinIndex', who, 4], ['skinWeight', how, 4]] as const) g.setAttribute(name, new THREE.BufferAttribute(a, k)); g.setIndex(new THREE.BufferAttribute(index, 1)); return g;
}

interface Tram { bones: THREE.Bone[]; /** Its middle, and whether it is close enough to be seen. */ at: THREE.Vector3; seen: boolean; /** Where its front is along the track, and its speed. */ s: number; v: number; rest: number; served: number; doors: number; side: number; stuck: number; pass: number; /** How long the doors were kept open for the rider. */ wait: number; rung: number; seats: { dress: Dress; act: Act; at: P3; back: boolean; part: number; next: number; look: number; ways: Doing[] }[] }
interface Trams { cars: Tram[]; bones: THREE.Bone[]; /** Body, room with lamps, glass, light on the road. */ skin: THREE.SkinnedMesh; room: THREE.SkinnedMesh; glass: THREE.SkinnedMesh; pool: THREE.SkinnedMesh }
/** Both cars. panes, light and bulbs: what of the street goes into the same meshes. */
function trams(panes: Pen, light: Pen, bulbs: Pen): Trams {
  const c = car(), names = COATS.map((q) => plate(q.name)), bones = Array.from({ length: STREET + 1 }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; }), lift = new THREE.Matrix4().makeTranslation(0, SUNK, 0), skeleton = new THREE.Skeleton(bones, bones.map(() => lift)), sphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), 12), bounds = new THREE.Box3(new THREE.Vector3(-3, 0, -3), new THREE.Vector3(3, 5.6, 3));
  const both = (pen: Pen) => COATS.map((_, coat): Piece => ({ pen, bone: coat * BONES, coat }));
  const rig = (m: THREE.Mesh) => { const o = new THREE.SkinnedMesh(m.geometry, m.material as THREE.Material); o.userData = m.userData; o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; o.bind(skeleton, new THREE.Matrix4()); o.boundingSphere = sphere; o.boundingBox = bounds; o.frustumCulled = false; return o; };
  const paint = made([join([...both(c.skin), ...names.map((pen, i): Piece => ({ pen, bone: i * BONES }))])], 'paint');
  return {
    cars: COATS.map((_, i): Tram => ({ bones: bones.slice(i * BONES, (i + 1) * BONES), at: new THREE.Vector3(), seen: true, s: 0, v: 0, rest: 0, served: -1, doors: 0, side: -1, stuck: 0, pass: 0, wait: 0, rung: 9, seats: [] })), bones, skin: rig(paint),
    room: rig(new THREE.Mesh(join([{ pen: bulbs }, ...both(c.room).map((p) => ({ ...p, coat: undefined }))]), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))),
    glass: rig(pane(join([{ pen: panes }, ...both(c.glass).map((p) => ({ ...p, coat: undefined }))]))),
    pool: rig(new THREE.Mesh(join([{ pen: light }, ...both(c.beam).map((p) => ({ ...p, coat: undefined }))]), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -40 }))),
  };
}
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z_ = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Vector3();
/** Bends a car along the track: every part between two points on it. Out of sight it shrinks to nothing. */
function pose(c: Tram, high: Float32Array) {
  for (const b of c.bones) b.matrixWorldNeedsUpdate = true; if (!c.seen) { for (const b of c.bones) b.matrix.makeScale(0, 0, 0); return; }
  const at = (z: number, v: THREE.Vector3) => { const s = c.s - (z + HALF); return v.set(ROUTE.at(s, ROUTE.x), ROUTE.at(s, high) + 0.02, ROUTE.at(s, ROUTE.z)); };
  ([[-8.6, -JOINT], [-JOINT, JOINT], [JOINT, 8.6]] as P2[]).forEach(([a, b], i) => {
    at(a, P); at(b, Q); Z_.subVectors(Q, P).normalize(); X.set(0, 1, 0).cross(Z_).normalize(); Y.crossVectors(Z_, X); const m = c.bones[i].matrix.makeBasis(X, Y, Z_), k = i === 2 ? a : b;
    const q = i === 2 ? P : Q; m.setPosition(q.x - Z_.x * k, q.y - Z_.y * k, q.z - Z_.z * k); // joined to the middle part
    if (i !== 1) return; c.at.addVectors(P, Q).multiplyScalar(0.5);
    for (let k_ = 3; k_ < BONES; k_++) { const right = k_ > 4, open = (c.side > 0) === right ? c.doors : 0, out = Math.min(1, open * 5) * 0.07 * (right ? 1 : -1), go = Math.max(0, open - 0.15) * 0.72 * (k_ % 2 ? -1 : 1); c.bones[k_].matrix.copy(m); Y.set(out, 0, go).applyMatrix4(m); c.bones[k_].matrix.setPosition(Y); }
  });
}

/** Everybody on the rails of Terry Avenue, for the traffic: it brakes for people in its way, and so it does for these cars. */
const rails = { at: [] as P2[], seen: -1 }, told = new WeakMap<Walkers, Walkers['crossing']>();
function tell(walkers: Walkers) {
  if (told.has(walkers)) return; const was = walkers.crossing.bind(walkers); told.set(walkers, was);
  walkers.crossing = (fn) => { was(fn); if (performance.now() - rails.seen < 400) for (const [x, z] of rails.at) fn(x, z); };
}

/** Who stays in one place: where, which way they look, what they do, and how much higher they are. */
type Stay = [x: number, z: number, yaw: number, ways: Doing[], up?: number];
const STAYS: Stay[] = [
  [-11, 108.6, 1.4, ['read', 'standL', 'snap'], RISE - 0.06], [-10.95, 115.6, 1.9, ['pockets', 'standR'], RISE - 0.06], [-11.25, 117.4, 1.2, ['talk', 'drink', 'standL'], RISE - 0.06], [-10.6, 117.7, -1.9, ['standR', 'talk', 'folded'], RISE - 0.06], [-11.4, 111.6, pi / 2, ['sitText', 'sit'], RISE - 0.06], [-9.7, -210, 1.5, ['folded', 'standL'], RISE - 0.06], [-9.9, -213.4, 1.7, ['read', 'pockets'], RISE - 0.06],
  ...TABLES.flatMap(([x, z], i): Stay[] => [...(i % 4 !== 3 ? [[x - 0.72, z, pi / 2, i % 2 ? ['sitTalk', 'sit'] : ['sitCup', 'sitTalk'], 0.17] as Stay] : []), ...(i % 3 !== 2 ? [[x + 0.72, z, -pi / 2, i % 2 ? ['sitCup', 'sit'] : ['sitText', 'sitTalk'], 0.17] as Stay] : [])]),
  [3.45, 89.6, -pi / 2, ['sitText', 'sit'], 0.17], [3.45, 98.8, -pi / 2, ['sitCup', 'sitTalk'], 0.17], [3.45, 98, -pi / 2, ['sitTalk', 'sit'], 0.17], [3, 107.5, 2.6, ['hip', 'snap'], 0.17],
];

const SEATS: [P3, back: boolean, part: number, Doing[]][] = [[[0, CAB, -8.75], false, 0, ['sit']], [[-0.72, CAB, -7.1], false, 0, ['sitText', 'sit']], [[0.72, CAB, -6.25], false, 0, ['sit', 'sitTalk']], [[0.72, CAB, -5.4], false, 0, ['sitText']], [[0.35, FLOOR, 1.9], false, 1, ['read', 'standL']], [[-0.72, CAB, 6.25], true, 2, ['sit', 'sitCup']], [[0.72, CAB, 5.4], true, 2, ['sitText', 'sit']]];

/** A mesh with corners that lie on the ground: which spot each belongs to, and how high above it. */
interface Laid { mesh: THREE.Mesh; own: Uint16Array; y: Float32Array }
interface State {
  spots: Spots; laid: Laid[]; track: Float32Array; /** The heights it was last set on. */ up?: number[]; trams: Trams; world?: World; version: number; sound?: Sound; begun: boolean; people: { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number }[];
  /** The bricks of the lanes: their first corner, their places in the grid, and where the kerb is beside each row. */
  bricks: { mesh: THREE.Mesh; from: number; grid: number[]; kerb: number[][] };
}
const stateOf = (o: THREE.Object3D) => o.userData.line as State;
/** How high the ground lies at a place of the plan, above the middle of the model. */
const groundAt = (o: THREE.Object3D, land: (x: number, z: number) => number | null) => (x: number, z: number) => { const h = land(o.position.x + x - HOME[0], o.position.z + z - HOME[1]); return h === null ? null : h - o.position.y; };

function line(): THREE.Object3D {
  const spots = new Spots(), s = street(spots), t = trams(s.glass, s.pool, s.bulbs), brick = made([s.brick.geometry()], 'brick'), inner = group(made([s.stone.geometry()], 'concrete'), made([s.steel.geometry()], 'paint'), brick, t.skin, t.room, t.glass, t.pool, ...t.bones);
  Object.assign(brick.material, { polygonOffset: true, polygonOffsetFactor: -2.9, polygonOffsetUnits: -44 }); brick.castShadow = false;
  // Only the first corners of a mesh lie on the ground. Behind them follow bricks of the lanes, or both cars.
  const laid = ([[s.stone, inner.children[0]], [s.steel, inner.children[1]], [s.brick, brick, s.court], [s.bulbs, t.room], [s.glass, t.glass], [s.pool, t.pool]] as [Pen, THREE.Mesh, number?][]).map(([pen, mesh, n = pen.own.length]): Laid => { const p = mesh.geometry.attributes.position; return { mesh, own: new Uint16Array(pen.own.slice(0, n)), y: Float32Array.from({ length: n }, (_, i) => p.getY(i)) }; });
  const st: State = { spots, laid, track: new Float32Array(ROUTE.n), trams: t, version: -1, begun: false, people: [], bricks: { mesh: brick, from: s.court, grid: s.brick.pos.slice(s.court * 3), kerb: LANES.map((l) => Array(Math.round((l.z1 - l.z0) / LONG) + 1).fill(-2.5)) } };
  // Until the streets are there one car waits at Thomas Street with open doors, and the other one is a block ahead.
  t.cars.forEach((c, i) => { c.s = HALTS[0].s + i * 62; c.served = i ? -1 : 0; c.doors = i ? 0 : 1; c.rest = i ? 0 : 14; }); place(st); pave(st, () => 0);
  inner.position.set(-HOME[0], 0, -HOME[1]); const o = group(inner); o.userData.line = st; return o;
}
/** Puts both cars on the track. Their meshes go along: the picture of what moves looks at them, not at the bones. */
function place({ trams: { cars, skin, room, glass, pool }, track }: State) {
  for (const c of cars) pose(c, track); for (const m of [skin, room, glass, pool]) m.position.addVectors(cars[0].at, cars[1].at).multiplyScalar(0.5);
}
/** Lays the bricks of the lanes from the rails to the kerb, a finger above the street. */
function pave({ bricks: { mesh, from, grid, kerb } }: State, high: (x: number, z: number) => number | null) {
  const p = mesh.geometry.attributes.position as THREE.BufferAttribute; let v = from;
  LANES.forEach(({ x, z0, z1 }, j) => { const n = Math.round((z1 - z0) / LONG); for (let i = n * ACROSS * 4; i--; v++) { const q = (v - from) * 3, r = grid[q + 2], z = mix(z0, z1, r / n), e = kerb[j][r], u = mix(Math.min(e, x ?? e - 2.1), e, grid[q] / ACROSS); p.setXYZ(v, u, (high(u, z) ?? 0) + 0.106, z); } });
  p.needsUpdate = true; mesh.geometry.computeBoundingSphere(); mesh.geometry.computeBoundingBox();
}
/** Sets everything down on its own piece of ground, and learns how high the track lies. */
function lay(o: THREE.Object3D, land: (x: number, z: number) => number | null) {
  const st = stateOf(o), at = groundAt(o, land), up = st.spots.list.map(([x, z]) => at(x, z) ?? 0); if (st.up?.every((h, i) => Math.abs(h - up[i]) < 0.01)) return; st.up = up;
  for (const { mesh, own, y } of st.laid) { const p = mesh.geometry.attributes.position; for (let i = 0; i < own.length; i++) p.setY(i, y[i] + up[own[i]]); p.needsUpdate = true; mesh.geometry.computeBoundingSphere(); mesh.geometry.computeBoundingBox(); }
  let last = 0; const raw = ROUTE.x.map((x, i) => (last = (i % 4 ? null : at(x, ROUTE.z[i])) ?? last)); for (let i = 0; i < ROUTE.n; i++) { let h = 0; for (let k = -5; k <= 5; k++) h += raw[clamp(i + k, 0, ROUTE.n - 1)]; st.track[i] = h / 11 + 0.06; }
  pave(st, at); place(st);
}

/** Drives both cars. me: the rider in the same metres as the track. */
function drive(st: State, dt: number, walkers: Walkers, me: Me, mx: number, mz: number, off: P2, base: number) {
  const { trams: { cars }, track } = st, [near_, apart] = ROUTE.to(mx, mz), mid = (c: Tram): P2 => [ROUTE.at(c.s - HALF, ROUTE.x), ROUTE.at(c.s - HALF, ROUTE.z)], far = (c: Tram) => { const [x, z] = mid(c); return Math.hypot(x - mx, z - mz); }, last = ROUTE.n - 2, free = (s: number, but: Tram) => cars.every((q) => q === but || Math.abs(q.s - s) > 75), gone = (s: number) => Math.hypot(ROUTE.at(s, ROUTE.x) - mx, ROUTE.at(s, ROUTE.z) - mz);
  if (!st.begun) { // One stands at the stop closest to the rider, the other one is on its way there.
    st.begun = true; const n = HALTS.reduce((b, h, i) => (Math.abs(h.s - near_) < Math.abs(HALTS[b].s - near_) ? i : b), 0), [a, b] = cars; a.s = HALTS[n].s; a.served = n; a.side = HALTS[n].side; a.rest = n === HALTS.length - 1 ? 1e6 : 16; a.doors = 1; a.v = 0; b.s = a.s > 330 ? a.s - 300 : a.s + 220; b.served = HALTS.reduce((q, h, i) => (h.s <= b.s ? i : q), -1); b.v = 0; b.rest = b.doors = 0;
  }
  const people: P2[] = []; (told.get(walkers) ?? walkers.crossing).call(walkers, (x, z) => people.push([x - off[0], z - off[1]]));
  for (const c of cars) {
    if (far(c) > 260) { // Out of sight it goes back to where it comes along again.
      if (apart < 230) for (const back of [210, 240, 180, 300]) { const s = near_ - back; if (s > 22 && gone(s) > 150 && gone(s - 20) > 150 && free(s, c)) { c.s = s; c.v = 7; c.rest = c.doors = c.stuck = c.pass = 0; c.served = HALTS.reduce((q, h, i) => (h.s <= s ? i : q), -1); break; } }
      if (far(c) > 260) continue;
    }
    c.rung += dt; c.pass = Math.max(0, c.pass - dt); let gap = last - c.s, held = false;
    // What is on the track ahead: how far it is from the front of the car, and whether it is wide enough to matter.
    const ahead = (x: number, z: number, side: number, long: number) => { for (let d = 0; d <= 34; d += 2) { const px = ROUTE.at(c.s + d, ROUTE.x), pz = ROUTE.at(c.s + d, ROUTE.z); if (Math.hypot(px - x, pz - z) < side) { const g = Math.max(0, d - long); if (g < gap) { gap = g; held = true; } return true; } } return false; };
    if (Math.abs(me.y - track[Math.round(clamp(c.s, 0, last))] - base) < 5 && ahead(mx, mz, 2.1, 2.6) && gap < 9 && c.rung > 7 && c.v > 0.4) { c.rung = 0; st.sound?.bell(); }
    for (const [x, z] of people) ahead(x, z, 2, 2.4); if (!c.pass) for (let i = 4; i < beams.length; i += 4) ahead(beams[i] - off[0], beams[i + 1] - off[1], 2.15, 4.6);
    for (const q of cars) if (q !== c && q.s > c.s) gap = Math.min(gap, q.s - 20.1 - c.s - 4);
    c.stuck = held && c.v < 0.1 && !c.rest ? c.stuck + dt : 0; if (c.stuck > 18) { c.stuck = 0; c.pass = 5; }
    // At a stop it opens its doors for a while, and at the end of the line for good.
    const n = HALTS.findIndex((h, i) => i > c.served && h.s > c.s - 1.5); if (n >= 0) { const to = HALTS[n].s - c.s; if (to < gap + 0.3) gap = Math.max(0, to); if (to < 0.35 && c.v < 0.3) { c.served = n; c.side = HALTS[n].side; c.rest = n === HALTS.length - 1 ? 1e6 : 13 + 4 * Math.random(); } }
    if (c.rest > 0) { // The doors open, and stay open a while longer for a rider who has stopped beside them.
      gap = 0; c.rest -= dt; const [x, z] = mid(c); if (c.rest < 3 && c.rest > 2.8 && Math.abs(me.v) < 1 && Math.hypot(x - mx, z - mz) < 8 && c.wait < 40) { c.rest = 2.9; c.wait += dt; }
      c.doors = clamp(c.doors + (c.rest > 2.8 ? dt : -dt) / 1.3, 0, 1); if (c.rest <= 0) { c.rest = c.doors = c.wait = c.rung = 0; if (Math.hypot(x - mx, z - mz) < 55) st.sound?.bell(); }
    }
    const want = Math.min(ROUTE.at(c.s, ROUTE.fast), Math.sqrt(2 * 1.05 * Math.max(0, gap - 0.05))); c.v = Math.max(0, c.v + clamp(want - c.v, -2.6 * dt, 0.95 * dt)); c.s = Math.min(last, c.s + Math.min(c.v * dt, gap));
  }
}


const SPOT = new THREE.Vector3();
function visit(o: THREE.Object3D, _t: number, night: number, x: number, z: number, world: World, sound?: Sound): boolean {
  const st = stateOf(o), wide = Math.hypot(x, z); st.sound = sound; o.visible = wide < 900;
  // The kerb is where the street of the game ends, so the bricks ask for it whenever the streets change.
  if (wide < 400 && st.version !== world.version) {
    st.version = world.version; const road = (u: number, v: number) => { const h = world.rise(o.position.x + u - HOME[0], o.position.z + v - HOME[1]); return h > 0.05 && h < 0.1; };
    st.bricks.kerb = LANES.map(({ z0, z1 }, j) => st.bricks.kerb[j].map((_, i, { length }) => { const v = mix(z0, z1, i / (length - 1)); let a = -5, b = 4; if (!road(a, v)) return -7; for (let k = 0; k < 8; k++) { const m = (a + b) / 2; if (road(m, v)) a = m; else b = m; } return a - 0.05; })); pave(st, groundAt(o, (u, v) => world.land(u, v)));
  }
  if (st.world === world) return false; st.world = world;
  // Riders and walkers stand on the platforms and on the paving, not in them.
  world.walkways.push((u, v, ground) => { const a = u - o.position.x + HOME[0], b = v - o.position.z + HOME[1];
    // Asked from below everything, it is about a parked car: none may stand on the rails.
    if (ground === -Infinity && a > -92 && a < -1 && b > -372 && b < 180 && ROUTE.to(a, b)[1] < 2.3) return world.land(u, v);
    if (a > 28 || a < -13 || (b > 124 || b < -220)) return undefined; for (const [e, f, c, d] of DECKS) if (a < e && a > f && b > c && b < d) return world.land(u, v) + deckAt(b, c, d); for (const [e, f, c, d] of PAVED) if (a > e && a < f && b > c && b < d) return world.land(u, v) + FLAG; return undefined; });
  world.version++; const mine: World['bystanders'][number] = { x: 0, z: 0, bodies: [] }, { trams: t } = st; world.bystanders.push(mine);
  mine.show = (dt, walkers, me) => {
    const off: P2 = [o.position.x - HOME[0], o.position.z - HOME[1]], mx = me.x - off[0], mz = me.z - off[1], { crowd, chill } = walkers; mine.bodies.length = 0; mine.x = me.x; mine.z = me.z;
    const here = o.visible && ROUTE.to(mx, mz)[1] < 330; if (!here) { if (t.cars.some((c) => c.seen)) { for (const c of t.cars) c.seen = false; place(st); } return; }
    tell(walkers); drive(st, Math.min(dt, 0.1), walkers, me, mx, mz, off, o.position.y); rails.at.length = 0; rails.seen = performance.now();
    for (const c of t.cars) c.seen = Math.hypot(ROUTE.at(c.s - HALF, ROUTE.x) - mx, ROUTE.at(c.s - HALF, ROUTE.z) - mz) < 270; place(st);
    const near = (u: number, v: number, r: number) => { if (Math.hypot(u - me.x, v - me.z) < 7) mine.bodies.push(u, v, r); };
    for (const c of t.cars) {
      if (!c.seen) continue; const away = Math.hypot(c.at.x - mx, c.at.z - mz);
      for (let d = 0.9; d < 20; d += 1.3) { const s = c.s - d, u = ROUTE.at(s, ROUTE.x) + off[0], v = ROUTE.at(s, ROUTE.z) + off[1]; near(u, v, 1.05); if (Math.round(d / 1.3) % 3 === 0) rails.at.push([u, v]); }
      if (away > 75 || !crowd.cast.length) continue;
      if (!c.seats.length) SEATS.forEach(([at, back, part, ways], i) => { const k = unlike(c.seats.map((q) => q.dress), crowd.cast, chill); k.kit &= ~(bit('pack') | bit('purse')); const act = new Act(hash(i, c.s)); act.to(ways[0], hash(i, 5)); c.seats.push({ dress: k, act, at, back, part, ways, next: 4 + 9 * hash(i, 6), look: 0 }); });
      for (const q of c.seats) { q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 5 + 9 * Math.random(); q.act.to(q.ways[Math.floor(Math.random() * q.ways.length)]); q.look = q.at[2] < -8 ? 0 : (Math.random() - 0.5) * 1.2; } SPOT.set(...q.at).applyMatrix4(c.bones[q.part].matrix); const e = c.bones[q.part].matrix.elements, yaw = Math.atan2(-e[8], e[10]) + (q.back ? pi : 0); crowd.put(q.dress, q.act, SPOT.x + off[0], SPOT.y + o.position.y, SPOT.z + off[1], yaw, away, q.look, HOLDS[q.act.doing] ?? 0, 0, 0, undefined, night); }
    }
    if (!crowd.cast.length) return;
    if (!st.people.length) STAYS.forEach((stay, i) => { const d = unlike(st.people.slice(-4).map((q) => q.dress).reverse(), crowd.cast, chill); if (stay[3][0].startsWith('sit')) d.kit &= ~(bit('pack') | bit('purse')); const act = new Act(hash(i, 11)); act.to(stay[3][0], hash(i, 12)); st.people.push({ stay, dress: d, act, next: 3 + 9 * hash(i, 13), look: 0, aim: 0 }); });
    for (const q of st.people) {
      const [u, v, yaw, ways, up = 0] = q.stay, away = Math.hypot(u - mx, v - mz); if (away > 95) continue;
      q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(ways[Math.floor(Math.random() * ways.length)]); q.aim = (Math.random() - 0.5) * 1.3; } q.look += clamp((q.aim - q.look) * 3, -2, 2) * Math.min(dt, 0.1);
      const a = u + off[0], b = v + off[1]; near(a, b, 0.26); crowd.put(q.dress, q.act, a, world.land(a, b) + 0.06 + up, b, yaw, away, q.look, HOLDS[q.act.doing] ?? 0, 0, 0, undefined, night * 0.8);
    }
  };
  return false;
}
/** By day the rooms of the cars are dim behind their glass, at night they shine. */
function glow(o: THREE.Object3D, _time: number, night: number) {
  const { room, glass, pool } = stateOf(o).trams; pool.visible = night > 0.02; (pool.material as THREE.MeshBasicMaterial).opacity = 0.42 * night;
  (room.material as THREE.MeshBasicMaterial).color.setRGB(mix(0.42, 1, night), mix(0.42, 0.93, night), mix(0.42, 0.8, night)); (glass.material as THREE.MeshStandardMaterial).opacity = mix(0.5, 0.22, night);
}

const pad = (x: number, z: number, w: number, d: number) => rect(w, d, x - HOME[0], z - HOME[1]);
/** The rooms and lamps of a house, and at night a little of their light on its walls. */
const lit = (reach: number): Landmark['move'] => (o, _t, night) => { shine(o, night, 0.85); flood(o, night, 0xffc98a, 0.045, reach); };
export const SOUTH_LAKE_UNION: Landmark[] = [
  { name: 'South Lake Union Streetcar', ...spot(...HOME), look: 0, frontage: { width: 1, noParking: 9 }, build: line, fit: lay, visit, move: glow,
    body: [...POSTS.map(([x, z]) => pad(x, z, 0.3, 0.3)), ...LANTERNS.map(([x, z]) => pad(x, z, 0.26, 0.26)), ...DECKS.flatMap(([, back, a, b], n) => { const m = (a + b) / 2 + (n ? 0 : -1.4); return [pad(back + 0.62, m, 0.16, 4.3), pad(back + 0.62, m - 2.85, 0.5, 0.46), pad(back - 0.62, (a + b) / 2, 1.26, b - a - 2.6)]; }), ...TABLES.map(([x, z]) => pad(x, z, 1.9, 0.7)), pad(19.2, 114.45, 13, 0.2), pad(11, 111.2, 0.2, 3.4), ...[90, 94, 98.4].map((z) => pad(3.55, z, 0.6, 1.9)), ...[108.2, 113.4].map((z) => pad(1.5, z, 0.2, 3))] },
  { name: 'Terry Avenue Building', ...spot(...TERRY), look: 270, clear: 6, build: terry, fit: sit(TD / 2 + 1.5, 270), visit: near(520), body: [rect(TW + 0.3, TD + 0.3)], move: lit(6) },
  { name: 'Van Vorst Building', ...spot(...VORST), look: 90, clear: 9.5, build: vanVorst, fit: sit(VD / 2 + 1.5, 90), visit: near(620), body: [rect(VW + 0.2, VD + 0.2), [[-6.6, 25], [-8.2, 20.6], [-10.6, 12.2], [-10.6, 8.2], [13, 8.2], [12.2, 14.6], [9.8, 23.8], [8.6, 25]]], move: lit(7) },
  { name: 'Troy Laundry Building', ...spot(...TROY), look: 90, build: troy, fit: sit(1.5, 90), visit: near(520), body: [[[-36.2, 1.95], [-15.4, 1.95], [-15.4, 2.7], [-5.5, 2.7], [-5.5, -0.1], [-2.1, -0.1], [-2.1, -1.95], [2.1, -1.95], [2.1, -0.1], [5.5, -0.1], [5.5, 2.7], [15.6, 2.7], [15.6, 1.95], [23.5, 1.95], [23.5, 25.4], [19, 25.4], [19, 6], [-36.2, 6]]], move: lit(7) },
];
