import * as THREE from 'three';
import { carried, Many } from '../../scene/many';
import { Act, dress, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import { bit } from '../../scene/wear';
import { clamp, hash } from '../../shared/geo';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { bar, box, dye, flood, group, join, lathe, made, ngon, type P2, type P3, type Parts, plate, prism, rect, rod, shine } from '../kit';
import { fell } from '../fell';

// The heart of Fremont beside the bridge, the troll and the rocket: the dinosaurs of ivy, the signpost at the center of the universe,
// the old brick wedge behind it, the Sunday market on N 34th Street, and the bank of the canal.
// Outlines from OpenStreetMap, heights from the state's laser survey, looks from pictures by Joe Mabel on Wikimedia Commons.
// Where nothing else is said, places are metres east and south of 47.65, -122.352.

type G = THREE.BufferGeometry;
type V = THREE.Vector3;
const pi = Math.PI, tau = pi * 2, rad = pi / 180, sides = [-1, 1];
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
/** Only some sides of a box, for small things of which nobody sees the rest: 0 right, 1 left, 2 top, 4 back, 5 front. */
const part = (keep: number[], w: number, h: number, d: number, x: number, y: number, z: number, c: number) => { const g = box(w, h, d, x, y, z), i = Array.from(g.index!.array); g.setIndex(keep.flatMap((k) => i.slice(k * 6, k * 6 + 6))); return dye(g, c); };
const crate = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => part([0, 1, 2, 4, 5], w, h, d, x, y, z, c), stick = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => part([0, 1, 4, 5], w, h, d, x, y, z, c), card = (w: number, h: number, x: number, y: number, z: number, c: number) => part([5], w, h, 0.001, x, y, z, c);
const tube = (r0: number, r1: number, h: number, x: number, y: number, z: number, c: number, n = 5) => dye(new THREE.CylinderGeometry(r1, r0, h, n, 1, true).translate(x, y + h / 2, z), c);
const pole = (r0: number, r1: number, h: number, x: number, y: number, z: number, c: number, n = 7) => dye(rod(r0, r1, h, x, y, z, n), c);
const pipe = (a: P3, b: P3, r: number, c: number, n = 5) => dye(bar(a, b, r, r, n), c);
/** A cord or a thin bar as a flat band, seen from both sides. */
const cord = (p: P3[], r: number, c: number) => { const pos: number[] = [], g = new THREE.BufferGeometry(); for (let i = 1; i < p.length; i++) { const [a, b, d, e] = ([[p[i - 1], -r], [p[i], -r], [p[i], r], [p[i - 1], r]] as [P3, number][]).map(([[u, v, w], y]) => [u, v + y, w]); pos.push(...a, ...b, ...d, ...a, ...d, ...e); } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return dye(g, c); };
const shape = (p: P2[]) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
/** The same row of numbers every time, from 0 to 1. */
const dice = (seed: number) => { let s = (Math.floor(Math.abs(seed) * 7919) % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const stamp = (g: G, x: number, y: number, z: number, turn = 0, size = 1) => { const c = g.clone(); if (size !== 1) c.scale(size, size, size); return c.rotateY(turn).translate(x, y, z); };

/** A model's own frame: its middle on the map and the bearing its front looks to. */
function frame(mid: P2, look: number) {
  const c = Math.cos(look * rad), s = Math.sin(look * rad), into = ([x, z]: P2): P2 => [(x - mid[0]) * c + (z - mid[1]) * s, -(x - mid[0]) * s + (z - mid[1]) * c], out = ([u, v]: P2): P2 => [mid[0] + u * c - v * s, mid[1] + u * s + v * c];
  return { mid, look, into, out, at: { lat: 47.65 - mid[1] / 111195, lon: -122.352 + mid[0] / 74992, look } };
}

// ---- Two pictures: one for signs, windows and wares, one for leaves. Beside each lies what shines of it at night.

const SIZE = 1024;
type Cell = [x: number, y: number, w: number, h: number];
type Pen = CanvasRenderingContext2D;
interface Sheet { map: THREE.CanvasTexture; glow: THREE.CanvasTexture; n: Pen }
function sheet(draw: (g: Pen, n: Pen, copy: (c: Cell, tint: string | CanvasGradient) => void) => void): Sheet {
  const pen = (k: number) => { const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = SIZE * k; g.scale(k, k); return [c, g] as const; };
  const end = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const [day, g] = pen(1), [night, n] = pen(0.5); n.fillStyle = '#000'; n.fillRect(0, 0, SIZE, SIZE);
  // What lamps shine on: the same picture once more, in their colour.
  draw(g, n, ([x, y, w, h], tint) => { n.drawImage(day, x, y, w, h, x, y, w, h); n.save(); n.globalCompositeOperation = 'multiply'; n.fillStyle = tint; n.fillRect(x, y, w, h); n.restore(); });
  return { map: end(day), glow: end(night), n };
}
const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const word = (q: Pen, s: string, x: number, y: number, size: number, wide: number, c: string, align: CanvasTextAlign = 'center') => { q.fillStyle = c; q.font = `bold ${size}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`; q.textAlign = align; q.textBaseline = 'middle'; q.fillText(s, x, y, wide); };

const WORDS = ['VINTAGE', 'RECORDS', 'HOT FOOD', 'FLOWERS', 'FRESH FRUIT', 'POTTERY'], small = (i: number): Cell => [(i % 4) * 256, 40 + Math.floor(i / 4) * 72, 256, 72];
const TALE: Cell = [512, 112, 256, 72], TODAY: Cell = [768, 112, 256, 72], WARES: Cell = [0, 184, 512, 72], TAVERN: Cell = [512, 184, 216, 72], RUG: Cell = [768, 256, 256, 128], SLATE: Cell = [768, 384, 256, 64], RUBBLE: Cell = [0, 768, 512, 256];
const sash = (i: number): Cell => [(i % 6) * 128, 256, 128, 192], shop = (i: number): Cell => [(i % 5) * 204, 448, 204, 192], heapOf = (i: number): Cell => [i * 128, 640, 128, 128], art = (i: number): Cell => [512 + (i % 4) * 128, 768 + Math.floor((i % 8) / 4) * 128, 128, 128];
/** Fruit by the crate: its colour, how large and how long it is. */
const FRUIT: [colour: number, r: number, long: number][] = [[0xb8322a, 11, 1], [0x86a83c, 11, 1], [0xe08a2a, 12, 1], [0x5d2a48, 9, 1.15], [0xd9c23c, 10, 1.3], [0x4a7a34, 9, 2.4], [0xd0602c, 8, 2.8], [0xc23a2a, 9, 0.9]];
/** A sash window. By day the sky lies on the glass, before a blind or curtains. By night there is a lamp in the room, or nobody is at home. */
function drawSash(g: Pen, n: Pen, i: number) {
  const [x, y, w, h] = sash(i), r = dice(200 + i), on = [0.78, 0.12, 0.52, 0.66, 0, 0.36][i], blind = [0.28, 0, 0.55, 0, 0.42, 0.2][i];
  for (const q of [g, n]) {
    const night = q === n, back = q.createLinearGradient(x, y, x + w * 0.3, y + h), at = (c: number, k: number) => css(shade(c, night ? k * on : 1)); q.save(); q.beginPath(); q.rect(x, y, w, h); q.clip();
    for (const [s, a, b] of [[0, 0x8fa2ad, 0xffc473], [0.45, 0x52626b, 0xd08a42], [1, 0x262e32, 0x6a3f1e]]) back.addColorStop(s, night ? at(b, 1) : css(a)); q.fillStyle = back; q.fillRect(x, y, w, h);
    // Curtains hang in folds at both sides, the blind comes down from the top.
    if (i % 2) for (const s of [0, 1]) for (let j = 0; j < 7; j++) { q.fillStyle = at([0xd8cfb9, 0xbfb59d, 0xc9bfa8][j % 3], 0.5); q.fillRect(x + (s ? w - 6 - j * 5.5 : j * 5.5), y, 6, h * (0.96 + 0.04 * r())); }
    if (blind) { q.fillStyle = at(0xd6ccb2, 0.75); q.fillRect(x, y, w, h * blind); q.fillStyle = at(0x8f8671, 0.5); q.fillRect(x, y + h * blind, w, 3); }
    if (night && on > 0.3) { const l = q.createRadialGradient(x + w * 0.62, y + h * 0.6, 2, x + w * 0.62, y + h * 0.6, 46); l.addColorStop(0, 'rgba(255,240,200,0.95)'); l.addColorStop(1, 'rgba(255,190,100,0)'); q.fillStyle = l; q.fillRect(x, y, w, h); }
    if (!night) { q.fillStyle = 'rgba(214,228,236,0.2)'; q.beginPath(); q.moveTo(x + w * 0.1, y); q.lineTo(x + w * 0.62, y); q.lineTo(x + w * 0.2, y + h); q.lineTo(x - w * 0.3, y + h); q.fill(); }
    q.restore();
  }
}
/** What one sees through the window of a tavern: shelves with bottles, lamps, people at their tables. */
function drawShop(g: Pen, n: Pen, i: number) {
  const [x, y, w, h] = shop(i);
  for (const q of [g, n]) {
    const night = q === n, r = dice(40 + i), back = q.createLinearGradient(x, y, x, y + h); q.save(); q.beginPath(); q.rect(x, y, w, h); q.clip();
    back.addColorStop(0, night ? '#a8662c' : '#2b2824'); back.addColorStop(0.6, night ? '#8a5024' : '#37302a'); back.addColorStop(1, night ? '#2e180b' : '#171615'); q.fillStyle = back; q.fillRect(x, y, w, h);
    for (let j = 0; j < 2; j++) { const at = y + 74 + j * 30; q.fillStyle = night ? '#3c2210' : '#110f0d'; q.fillRect(x + 14, at, w - 28, 4); for (let k = 0; k < 17; k++) { const a = 9 + 13 * r(); q.fillStyle = `hsl(${[20, 38, 95, 8, 48, 190][Math.floor(r() * 6)]},${45 + 30 * r()}%,${night ? 34 + 26 * r() : 14 + 12 * r()}%)`; q.fillRect(x + 20 + k * 9.7, at - a, 5, a); } }
    for (let k = 0; k < 4; k++) { const a = x + 24 + k * 50 + 12 * r(), b = y + 118 + 16 * r(), half = 15 + 5 * r(); if (r() < 0.32) continue; q.fillStyle = night ? ['#2a170b', '#3a2010', '#23130a'][k % 3] : ['#191613', '#211c18', '#141210'][k % 3]; q.beginPath(); q.ellipse(a + 2 * r(), b, 7, 9, 0, 0, tau); q.fill(); q.fillRect(a - 3, b + 6, 7, 8); q.beginPath(); q.roundRect(a - half, b + 12, half * 2, 60, [13, 13, 2, 2]); q.fill(); }
    q.fillStyle = night ? '#4e2c14' : '#231b14'; q.fillRect(x, y + 164, w, 6);
    for (let k = 0; k < 3; k++) { const a = x + 34 + k * 68, b = y + 40 + 8 * (k % 2); q.fillStyle = night ? '#2a160a' : '#0c0c0b'; q.fillRect(a - 0.7, y, 1.4, 40 + 8 * (k % 2)); const l = q.createRadialGradient(a, b, 1, a, b, night ? 30 : 11); l.addColorStop(0, night ? 'rgba(255,236,190,1)' : 'rgba(255,206,130,0.95)'); l.addColorStop(night ? 0.22 : 0.4, night ? 'rgba(255,205,120,0.75)' : 'rgba(220,150,80,0.4)'); l.addColorStop(1, 'rgba(255,170,80,0)'); q.fillStyle = l; q.fillRect(a - 30, b - 30, 60, 60); }
    if (!night) { const s = q.createLinearGradient(x, y, x + w * 0.4, y + h); s.addColorStop(0, 'rgba(160,180,192,0.62)'); s.addColorStop(0.42, 'rgba(120,138,148,0.22)'); s.addColorStop(1, 'rgba(90,100,106,0.05)'); q.fillStyle = s; q.fillRect(x, y, w, h); q.fillStyle = 'rgba(210,224,232,0.14)'; q.beginPath(); q.moveTo(x + 50, y); q.lineTo(x + 118, y); q.lineTo(x + 58, y + h); q.lineTo(x - 10, y + h); q.fill(); }
    q.restore();
  }
}
function drawArt(g: Pen, i: number) {
  const [x, y, w, h] = art(i), r = dice(300 + i), sky = [0x8fb4c8, 0xe0a35c, 0xc9d3d0, 0x5f7fa6, 0xe6c79a, 0x3f5677, 0xb7c9b0, 0xd98c6a][i], land = [0x47683f, 0x7a4630, 0x2f5566, 0x8a6a45, 0x566b4a, 0x22303f, 0x9a5a3a, 0x3c4d6b][i], far = y + h * (0.42 + 0.16 * r());
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const s = g.createLinearGradient(0, y, 0, far); s.addColorStop(0, css(shade(sky, 0.75))); s.addColorStop(1, css(sky)); g.fillStyle = s; g.fillRect(x, y, w, h); g.fillStyle = i % 2 ? '#f6e3a8' : '#f4efe2'; g.beginPath(); g.arc(x + w * (0.25 + 0.5 * r()), far - 12 - 18 * r(), 9, 0, tau); g.fill();
  for (let j = 0; j < 4; j++) { g.fillStyle = css(shade(land, 1.35 - 0.24 * j)); g.beginPath(); g.moveTo(x, y + h); for (let k = 0; k <= 8; k++) g.lineTo(x + (w * k) / 8, far + j * 15 + 14 * (r() - 0.7)); g.lineTo(x + w, y + h); g.fill(); }
  g.strokeStyle = '#f3efe4'; g.lineWidth = 9; g.strokeRect(x + 4, y + 4, w - 8, h - 8); g.restore();
}
/** Broken rock, one block over the other, with dark gaps between them. */
function drawRubble(g: Pen) {
  const [x, y, w, h] = RUBBLE, r = dice(77); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#1d1c19'; g.fillRect(x, y, w, h);
  for (let i = 0; i < 260; i++) {
    const a = x + r() * w, b = y + r() * h, s = 13 + 27 * r() * r(), l = 74 + 58 * r(), turn = r() * tau, p = Array.from({ length: 6 }, (_, k): P2 => { const q = turn + ((k + 0.5 * r()) / 6) * tau, m = s * (0.72 + 0.4 * r()); return [a + Math.cos(q) * m, b + Math.sin(q) * m * 0.72]; }), way = (list: P2[]) => { g.beginPath(); list.forEach(([u, v], k) => (k ? g.lineTo(u, v) : g.moveTo(u, v))); g.fill(); };
    g.fillStyle = 'rgba(12,11,9,0.75)'; way(p.map(([u, v]) => [u + 2, v + 4])); g.fillStyle = `rgb(${l * 1.04},${l},${l * 0.92})`; way(p); g.fillStyle = 'rgba(0,0,0,0.26)'; way([p[0], p[1], p[2], [a, b]]); g.fillStyle = 'rgba(255,250,235,0.16)'; way([p[3], p[4], p[5], [a, b]]);
  }
  g.restore();
}
let first: Sheet | undefined, second: Sheet | undefined;
const signs = () => (first ??= sheet((g, n, copy) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, SIZE, SIZE); const r = dice(5), warm = '#6e5535';
  const plaque = ([x, y, w, h]: Cell, s: string, back: string, ink: string) => { g.fillStyle = back; g.fillRect(x, y, w, h); g.strokeStyle = ink; g.lineWidth = 2; g.globalAlpha = 0.5; g.strokeRect(x + 6, y + 6, w - 12, h - 12); g.globalAlpha = 1; word(g, s, x + w / 2, y + h / 2 + 3, h * 0.62, w * 0.84, ink); };
  WORDS.forEach((s, i) => plaque(small(i), s, ['#23282a', '#2f3a55', '#7c261c', '#e7e2d2', '#e0b048', '#e7e2d2'][i], ['#efe9d8', '#efe9d8', '#ffe9b0', '#3f6b3a', '#2a2018', '#7a3b22'][i])); plaque(WARES, 'SUNDAY MARKET', '#f0e9d6', '#8c2a20'); plaque(TODAY, 'MARKET TODAY', '#f0e9d6', '#1f4d3c');
  { const [x, y, w, h] = TALE; g.fillStyle = '#e9e4d2'; g.fillRect(x, y, w, h); g.fillStyle = '#365c38'; g.fillRect(x, y, w, 20); word(g, 'THE TALE OF THE DINOSAURS', x + w / 2, y + 11, 16, w - 14, '#f1ecdb'); g.fillStyle = '#6f8f5a'; g.fillRect(x + 8, y + 26, 96, 40); for (let i = 0; i < 6; i++) { g.fillStyle = '#6a675c'; g.fillRect(x + 114, y + 27 + i * 7, 128 - 40 * r(), 2); } }
  { const [x, y, w, h] = TAVERN; g.fillStyle = '#2c1512'; g.fillRect(x, y, w, h); word(g, 'TAVERN', x + w / 2, y + h / 2 + 3, h * 0.72, w * 0.88, '#a9ecc0'); n.fillStyle = '#0d1a10'; n.fillRect(x, y, w, h); word(n, 'TAVERN', x + w / 2, y + h / 2 + 3, h * 0.72, w * 0.88, '#4dff92'); }
  { const [x, y, w, h] = RUG; g.fillStyle = '#6d2a27'; g.fillRect(x, y, w, h); [['#d1b67f', 7], ['#2b3c5a', 11], ['#d1b67f', 24], ['#7c2f2a', 27]].forEach(([c, d]) => { g.fillStyle = c as string; g.fillRect(x + (d as number), y + (d as number), w - 2 * (d as number), h - 2 * (d as number)); }); for (let i = 0; i < 5; i++) for (const [s, c] of [[26, '#22324d'], [17, '#d1b67f'], [9, '#8f3a30']] as [number, string][]) { const a = x + 52 + i * 38, b = y + h / 2; g.fillStyle = c; g.beginPath(); g.moveTo(a - s, b); g.lineTo(a, b - s * 1.2); g.lineTo(a + s, b); g.lineTo(a, b + s * 1.2); g.fill(); } }
  { const [x, y, w, h] = SLATE; g.fillStyle = '#20302a'; g.fillRect(x, y, w, h); for (let i = 0; i < 5; i++) for (let k = 0; k < 2; k++) { g.fillStyle = `rgba(236,232,215,${0.55 + 0.3 * r()})`; g.fillRect(x + 12 + k * 124, y + 9 + i * 11, 60 + 30 * r(), 3); g.fillRect(x + 108 + k * 122, y + 9 + i * 11, 12, 3); } }
  for (let i = 0; i < 6; i++) drawSash(g, n, i); for (let i = 0; i < 5; i++) drawShop(g, n, i); for (let i = 0; i < 8; i++) drawArt(g, i); drawRubble(g);
  FRUIT.forEach(([c, s, long], i) => {
    const [x, y, w, h] = heapOf(i); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = css(shade(c, 0.16)); g.fillRect(x, y, w, h);
    for (let j = 0; j < 130; j++) { const a = x + r() * w, b = y + r() * h, k = (0.55 + 0.5 * (j / 130)) * (0.85 + 0.3 * r()), turn = (r() - 0.5) * 1.1; g.save(); g.translate(a, b); g.rotate(turn); g.scale(long, 1); g.fillStyle = css(shade(c, 0.22)); g.beginPath(); g.arc(0.8, 1.8, s, 0, tau); g.fill(); g.fillStyle = css(shade(c, k)); g.beginPath(); g.arc(0, 0, s, 0, tau); g.fill(); g.fillStyle = 'rgba(255,248,225,0.3)'; g.beginPath(); g.arc(-s * 0.3, -s * 0.36, s * 0.34, 0, tau); g.fill(); g.restore(); }
    g.restore();
  });
  for (const c of [[0, 40, 512, 72], [512, 40, 512, 72], [0, 112, 512, 72], TALE, TODAY, WARES, RUG, SLATE, [0, 640, SIZE, 128], [512, 768, 512, 256]] as Cell[]) copy(c, warm);
}));

/** Small spots at the top of the first picture that shine in one colour, given out as they are asked for. Each is dark above and bright below. */
const spots = new Map<number, number>([[0, 0]]);
const LAMP = 0xffdca0, RED = 0xff3a1c, GREEN = 0x37f07a, WINDOW = 0x8a5c30;
function spotOf(c: number, bright = 1): P2 {
  let i = spots.get(c);
  if (i === undefined && spots.size < 128) { spots.set(c, (i = spots.size)); const { n, glow } = signs(), y = (i >> 6) * 16, fade = n.createLinearGradient(0, y + 2, 0, y + 13); fade.addColorStop(0, '#000'); fade.addColorStop(1, css(c)); n.fillStyle = fade; n.fillRect((i % 64) * 16, y, 16, 16); glow.needsUpdate = true; }
  i ??= 0; return [(i % 64) * 16 + 8, (i >> 6) * 16 + 2 + 12 * bright];
}
const lit = (g: G, c: number) => { g.userData = { ...g.userData, glow: c }; return g; };
/** Gives every point of a part without a picture its place on the sheet. */
const pinned = (g: G, at: (i: number) => P2) => { const a = new Float32Array(g.attributes.position.count * 2); for (let i = 0; i < a.length; i += 2) { const [x, y] = at(i / 2); a[i] = x / SIZE; a[i + 1] = 1 - y / SIZE; } g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return g; };
const skin = (parts: Parts): Parts => { for (const g of parts) if (!g.attributes.uv) { const { glow = 0, soft } = g.userData as { glow?: number; soft?: Float32Array }; pinned(g, (i) => spotOf(glow, soft ? soft[i] : 1)); } return parts; };
/** Wares below the row of bulbs at the front of a tent: whatever has no light of its own shines faintly in its own colour, the more the closer it is and the more it faces them. through: canvas, which light comes through. */
const lamplit = (parts: Parts, k: number, through = false): Parts => {
  for (const g of parts) if (!g.attributes.uv && g.userData.glow === undefined) {
    const { color: c, position: p, normal: n } = g.attributes, soft = new Float32Array(p.count), q = (v: number) => (Math.round(new THREE.Color(v, v, v).convertLinearToSRGB().r * 15) / 15) * 255;
    for (let i = 0; i < p.count; i++) { const x = clamp(p.getX(i), -1.2, 1.2) - p.getX(i), y = 2.06 - p.getY(i), z = -1.1 - p.getZ(i), d = Math.hypot(x, y, z) || 1, f = (n.getX(i) * x + n.getY(i) * y + n.getZ(i) * z) / d; soft[i] = clamp((through ? 0.5 + 0.5 * Math.abs(f) : 0.25 + 0.75 * Math.max(0, f)) / (0.5 + 0.24 * d * d), 0, 1); }
    lit(g, (Math.round(q(c.getX(0) * k)) << 16) | (Math.round(q(c.getY(0) * k * 0.72)) << 8) | Math.round(q(c.getZ(0) * k * 0.42))); g.userData.soft = soft;
  }
  return parts;
};
const whole = (parts: Parts) => join(skin(parts));
const paint = () => { const { map, glow } = signs(); return new THREE.MeshStandardMaterial({ vertexColors: true, map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.82, side: THREE.DoubleSide }); };
function painted(parts: Parts): THREE.Mesh { const m = new THREE.Mesh(whole(parts), paint()); m.castShadow = m.receiveShadow = m.userData.lamp = true; return m; }
/** Puts a piece of the picture on a flat part that still has its own coordinates from 0 to 1. */
const pasted = (g: G, [x, y, w, h]: Cell, c = 0xffffff): G => { const flat = g.index ? g.toNonIndexed() : g, uv = flat.attributes.uv.clone(); for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + w * uv.getX(i)) / SIZE, 1 - (y + h * (1 - uv.getY(i))) / SIZE); return dye(flat, c).setAttribute('uv', uv); };
/** A picture that looks to +z, and a lettered board that looks to -z. */
const picture = (cell: Cell, w: number, h: number, c = 0xffffff) => pasted(new THREE.PlaneGeometry(w, h), cell, c), label = (cell: Cell, w: number, h: number, c = 0xffffff) => picture(cell, w, h, c).rotateY(pi);

// ---- Leaves.

const SIGNS: [string, string][] = [['TROLL', '2 BLKS'], ['INTERURBAN', '1 BLK'], ['ROCKET', '1 BLK'], ['DINOSAURS', '4 BLKS'], ['LENIN', '2 BLKS'], ['TIMBUKTU', '6627 MI'], ['RIO DE JANEIRO', '6898 MI'], ['NORTH POLE', '2927 MI'], ['TOKYO', '4780 MI'], ['REYKJAVIK', '3611 MI'], ['BALLARD', '2 MI'], ['THE MOON', '238,855 MI'], ['MILKY WAY', 'ALL AROUND'], ['CENTER OF THE EARTH', '3959 MI']];
const board = (i: number): Cell => [(i % 2) * 512, Math.floor(i / 2) * 64, 512, 64];
/** Closed coats of leaves, and twigs with gaps between them. */
const IVY: Cell = [2, 530, 316, 316], LAUREL: Cell = [322, 690, 156, 156], LEAFY: Cell = [482, 690, 156, 156], CARPET: Cell = [642, 690, 156, 156], SPRIG: Cell = [320, 528, 160, 160], SHOOT: Cell = [480, 528, 160, 160], TWIG: Cell = [640, 528, 160, 160], PLAIN: P2 = [728, 930], strand = (i: number): Cell => [800 + (i % 2) * 112, 528, 112, 496], bunch = (i: number): Cell => [(i % 4) * 176, 848, 176, 176];
const greens = () => (second ??= sheet((g, _n, copy) => {
  const r = dice(9);
  // Boards of weathered wood with letters from a stencil. Both ends stay free, for the post and for the point.
  SIGNS.forEach(([big, less], i) => {
    const [x, y, w, h] = board(i), part = (330 * big.length) / (big.length + less.length * 0.72) - 8, coat = css(BOARDS.find(([sign]) => sign === i)![4]); g.fillStyle = coat; g.fillRect(x, y, w, h);
    for (let j = 0; j < 30; j++) { g.fillStyle = `rgba(60,50,38,${0.05 + 0.13 * r()})`; g.fillRect(x + r() * w * 0.6, y + r() * h, 60 + r() * 200, 1 + r() * 2); }
    word(g, big, x + 94, y + h / 2 + 2, 50, part, '#22241f', 'left'); word(g, less, x + 104 + part, y + h / 2 + 5, 36, 318 - part, '#2c2e28', 'left');
    g.fillStyle = coat; for (let j = 0; j < 70; j++) { g.globalAlpha = 0.25 + 0.5 * r(); g.fillRect(x + r() * w, y + r() * h, 1 + r() * 4, 1 + r() * 1.5); } g.globalAlpha = 1;
  });
  // Up the post, one letter under the other: dark on the red sides, light on the black ones.
  for (const [y, back, ink] of [[448, '#992b37', '#17120f'], [488, '#1b1a19', '#d8d2c2']] as [number, string, string][]) { g.fillStyle = back; g.fillRect(0, y, SIZE, 40); [...'CENTER OF THE UNIVERSE'].forEach((s, i) => { g.save(); g.translate(446 + i * 22.6, y + 20); g.rotate(-pi / 2); word(g, s, 0, 0, 25, 30, ink); g.restore(); }); }
  // A leaf hangs down from its stem. One half is darker, the rib is pale.
  const leaf = (half: P2[]) => {
    const way = (p: P2[]) => { const q = new Path2D(); p.forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y))); return q; }, one = way([[0, 0.05], ...half, [0, 1]]), all = way([[0, 0.05], ...half, [0, 1], ...half.map(([x, y]): P2 => [-x, y]).reverse()]);
    return (x: number, y: number, size: number, turn: number, light: number) => { const v = 240 * light, q = 0.9 + 0.12 * r(); g.save(); g.translate(x, y); g.rotate(turn); g.scale(size, size); g.fillStyle = `rgb(${v * q},${v},${v * 0.7})`; g.fill(all); g.fillStyle = 'rgba(4,14,2,0.24)'; g.fill(one); g.fillStyle = `rgba(250,255,215,${0.32 * light})`; g.fillRect(-0.022, 0.08, 0.044, 0.76); g.restore(); };
  };
  const ivy = leaf([[0.2, 0], [0.5, 0.12], [0.36, 0.34], [0.44, 0.58], [0.19, 0.64]]), laurel = leaf([[0.1, 0.08], [0.18, 0.32], [0.18, 0.6], [0.1, 0.84]]), oval = leaf([[0.2, 0.1], [0.34, 0.35], [0.31, 0.62], [0.16, 0.86]]), lance = leaf([[0.06, 0.16], [0.085, 0.45], [0.05, 0.76]]);
  type Leaf = typeof ivy;
  const inside = ([x, y, w, h]: Cell, draw: () => void) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); draw(); g.restore(); };
  const coat = (c: Cell, one: Leaf, count: number, size: number) => inside(c, () => { const [x, y, w, h] = c; g.fillStyle = '#12170d'; g.fillRect(x, y, w, h); for (let i = 0; i < count; i++) { const k = i / count, a = x + (r() * 1.1 - 0.05) * w, b = y + (r() * 1.14 - 0.12) * h, s = size * (0.75 + 0.5 * r()), turn = (r() - 0.5) * 2.6; if (k > 0.45) one(a + 1.5, b + 2.5, s * 1.08, turn, 0.1); one(a, b, s, turn, (0.24 + 0.72 * k) * (0.78 + 0.34 * r())); } });
  const veil = '#96a57811', twig = (c: Cell, one: Leaf, count: number, size: number) => inside(c, () => { const [x, y, w, h] = c; g.fillStyle = veil; g.fillRect(x, y, w, h); for (let i = 0; i < count; i++) { const k = i / count, v = 0.02 + 0.76 * (1 - k) ** 0.8, side = (r() - 0.5) * 2, wide = Math.sin(pi * Math.min(1, 0.22 + v * 0.95)); one(x + w * (0.5 + side * 0.4 * wide), y + h * v, size * (0.8 + 0.4 * r()), -side * 1.1 + (r() - 0.5) * 0.7, (0.5 + 0.45 * k) * (0.85 + 0.25 * r())); } });
  coat(IVY, ivy, 480, 30); coat(CARPET, ivy, 330, 18); coat(LAUREL, laurel, 190, 46); coat(LEAFY, oval, 260, 25); twig(SPRIG, ivy, 30, 38); twig(SHOOT, laurel, 22, 66); twig(TWIG, oval, 34, 34);
  for (const i of [0, 1]) inside(strand(i), () => {
    const [x, y, w, h] = strand(i); g.fillStyle = veil; g.fillRect(x, y, w, h);
    for (let j = 0; j < 5; j++) { const from = x + w * (0.14 + 0.18 * j), top = y + 40 * r(), long = h * (0.62 + 0.3 * r()), sway = 6 + 6 * r(), at = (k: number) => from + sway * Math.sin(k * 5 + j * 2 + i) * k, dim = 0.62 + 0.36 * r(); g.strokeStyle = '#6d7440'; g.lineWidth = 2; g.beginPath(); g.moveTo(at(0), top); for (let k = 0.05; k <= 1; k += 0.05) g.lineTo(at(k), top + long * k); g.stroke(); for (let k = 0; k < long - 14; k += 8) { const q = k / long; lance(at(q), top + k, (22 + 8 * r()) * (1.05 - 0.3 * q), (Math.round(k / 8) % 2 ? 1 : -1) * (0.22 + 0.28 * r()), dim * (0.85 + 0.25 * r())); } }
  });
  ([['#d8455f', '#f09aa4'], ['#e9b92c', '#e5762c'], ['#f0ece2', '#7f8fd0'], ['#a04fae', '#d85a94']] as const).forEach((tones, i) => inside(bunch(i), () => {
    const [x, y, w, h] = bunch(i); g.fillStyle = veil; g.fillRect(x, y, w, h); for (let j = 0; j < 30; j++) { const a = (r() - 0.5) * 2; oval(x + w * (0.5 + a * 0.34), y + h * (0.95 - 0.5 * r() * (1 - a * a * 0.4)), 34, pi + a * 0.9 + (r() - 0.5) * 0.5, 0.35 + 0.3 * r()); }
    for (let j = 0; j < 24; j++) { const a = (r() - 0.5) * 2, u = x + w * (0.5 + a * 0.38), v = y + h * (0.12 + 0.46 * r() * (1 - 0.35 * Math.abs(a)) + 0.1 * a * a), s = 8 + 6 * r(), c = tones[j % 3 ? 0 : 1], k = 0.72 + 0.4 * (j / 24); for (let q = 0; q < 6; q++) { g.fillStyle = css(shade(parseInt(c.slice(1), 16), k * (0.8 + 0.06 * q))); g.beginPath(); g.arc(u + Math.cos(q * 1.05) * s * 0.62, v + Math.sin(q * 1.05) * s * 0.5, s * 0.56, 0, tau); g.fill(); } g.fillStyle = i === 1 ? '#6b3a14' : '#e8c65a'; g.beginPath(); g.arc(u, v, s * 0.3, 0, tau); g.fill(); }
  }));
  g.fillStyle = '#fff'; g.fillRect(704, 848, 96, 176);
  // Lamps stand at the feet of the dinosaurs, so the carpet there is the brightest.
  for (const [c, tint] of [[IVY, '#26340f'], [CARPET, '#74853a'], [SPRIG, '#46571f'], [[320, 688, 320, 160], '#222c14'], [[480, 528, 320, 160], '#2b3718'], [[800, 528, 224, 496], '#24270f'], [[0, 848, 704, 176], '#6a5632'], [[0, 0, SIZE, 528], '#4d402b']] as [Cell, string][]) copy(c, tint);
}));
/** Soil, stones and wood between the leaves. */
const plain = (parts: Parts): Parts => { for (const g of parts) if (!g.attributes.uv) pinned(g, () => PLAIN); return parts; };
function planted(parts: Parts): THREE.Mesh {
  const { map, glow } = greens(), m = new THREE.Mesh(join(plain(parts)), new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, roughness: 0.95, shadowSide: THREE.DoubleSide, vertexColors: true, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 0 }));
  m.castShadow = m.receiveShadow = m.userData.lamp = true; return m;
}
interface Growth { young?: number; share?: number; hang?: number; lift?: number; wide?: number; dim?: number }
/** What is covered with leaves: closed coats on round bodies, and small cards with a twig on each. */
class Leaves {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private u: number[] = []; readonly r: () => number;
  constructor(seed: number) { this.r = dice(seed); }
  /** Four corners, clockwise from the upper left, with their normals, the piece of the picture, the colour and how light each corner is. both: seen from behind too, and just as light there, as leaves let the sun through. */
  face(q: V[], n: V[], [x, y, w, h]: Cell, c: THREE.Color, light: number[], both = false) {
    for (const i of both ? [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { const a = q[i], m = n[i] ?? n[0], l = light[i] ?? light[0]; this.p.push(a.x, a.y, a.z); this.n.push(m.x, m.y, m.z); this.c.push(c.r * l, c.g * l, c.b * l); this.u.push((x + (i === 1 || i === 2 ? w : 0)) / SIZE, 1 - (y + (i > 1 ? h : 0)) / SIZE); }
    return this;
  }
  /** A coat over a body made by limb(). metres: how much of it the whole picture covers. low: up to where the lamps at its feet shine. */
  coat(g: G, cell: Cell, metres: number, c: number, low = -9) {
    const n = g.userData.n as number, at = g.attributes.position, nor = g.attributes.normal, P = Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i)), N = P.map((_, i) => new THREE.Vector3().fromBufferAttribute(nor, i)), light = N.map((m) => (0.74 + 0.4 * this.r()) * (0.82 + 0.24 * m.y)), colour = new THREE.Color(c);
    for (let i = n; i < at.count; i += n) for (let k = 0; k < n; k++) {
      const l = (k + 1) % n, q = [i - n + l, i - n + k, i + k, i + l], near = (P[q[0]].y + P[q[2]].y) / 2 < low * (0.6 + 0.8 * this.r()), m = near ? 1.3 : metres, [x, y, w, h] = near ? CARPET : cell, a = Math.min(1, P[q[0]].distanceTo(P[q[1]]) / m), b = Math.min(1, P[q[1]].distanceTo(P[q[2]]) / m);
      this.face(q.map((j) => P[j]), q.map((j) => N[j]), [x + w * (1 - a) * this.r(), y + h * (1 - b) * this.r(), w * a, h * b], colour, q.map((j) => light[j]));
    }
    return this;
  }
  /** One twig, from where it is held along the surface there. */
  twig(p: V, m: V, cell: Cell, size: number, c: THREE.Color, light: number, { hang = 0.8, lift = 0.35, wide = 1 }: Growth) {
    const a = v3(this.r() - 0.5, this.r() - 0.5, this.r() - 0.5).cross(m).normalize(); a.y -= hang; a.addScaledVector(m, -a.dot(m)).normalize(); const b = new THREE.Vector3().crossVectors(a, m).multiplyScalar(size * wide * 0.5), e = a.clone().addScaledVector(m, lift * (0.5 + this.r())).normalize().multiplyScalar(size), o = p.clone().addScaledVector(a, -size * 0.4), n = m.clone(); n.y += 0.25; n.normalize();
    return this.face([o.clone().sub(b), o.clone().add(b), o.clone().add(b).add(e), o.sub(b).add(e)], [n], cell, c, [light * 0.8, light * 0.8, light * 1.1, light * 1.1], m.y > 0.5 || hang < 0.5);
  }
  /** Strews twigs over bodies: the smaller they are at a place, the more of them. */
  strew(bodies: G[], count: number, cell: Cell, size: number | ((p: V) => number), c: number, how: Growth = {}) {
    const { young = c, share = 0.2, dim = 1 } = how, tris: [V[], V[]][] = [], sum: number[] = [], tone = new THREE.Color(c), fresh = new THREE.Color(young), big = typeof size === 'number' ? () => size : size, e = v3(0, 0, 0), f = v3(0, 0, 0); let all = 0;
    for (const g of bodies) { const { position: p, normal: n } = g.attributes, idx = g.index!.array; for (let i = 0; i < idx.length; i += 3) { const q = [idx[i], idx[i + 1], idx[i + 2]], P = q.map((j) => new THREE.Vector3().fromBufferAttribute(p, j)), a = e.subVectors(P[1], P[0]).cross(f.subVectors(P[2], P[0])).length(); if (P.every((v) => v.y < 0)) continue; tris.push([P, q.map((j) => new THREE.Vector3().fromBufferAttribute(n, j))]); sum.push((all += a / big(P[0]) ** 2)); } }
    for (let i = 0, k = 0; i < count; i++) {
      const want = ((i + this.r()) / count) * all; while (k < sum.length - 1 && sum[k] < want) k++;
      let u = this.r(), v = this.r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const [P, N] = tris[k], mix = ([a, b, d]: V[]) => a.clone().multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(d, v), p = mix(P);
      this.twig(p, mix(N).normalize(), cell, big(p) * (0.75 + 0.5 * this.r()), this.r() < share ? fresh : tone, dim * (0.72 + 0.5 * this.r()), how);
    }
    return this;
  }
  /** A bunch that stands upright: three cards that cross each other. */
  bunch(x: number, y: number, z: number, w: number, h: number, i: number, light = 1) {
    const from = this.r() * pi, white = new THREE.Color(0xffffff);
    for (let k = 0; k < 3; k++) { const a = from + (k * pi) / 3, u = (Math.cos(a) * w) / 2, v = (Math.sin(a) * w) / 2; this.face([v3(x - u, y + h, z - v), v3(x + u, y + h, z + v), v3(x + u, y, z + v), v3(x - u, y, z - v)], [v3(-Math.sin(a) * 0.5, 0.85, Math.cos(a) * 0.5)], bunch(i), white, [light, light, light * 0.75, light * 0.75], true); }
    return this;
  }
  geometry(): G { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['uv', this.u, 2]] as [string, number[], number][]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; }
}
/** A round body along a line of points: x, y, z, half its width, half its height. rough: how far its skin goes in and out. */
function limb(line: number[][], n = 12, steps = 4, up = v3(0, 1, 0), rough = 0): G {
  const rings: number[][] = [], at = (i: number) => line[clamp(i, 0, line.length - 1)], r = dice(line.length + line[0][0]);
  for (let i = 0; i < line.length - 1; i++) for (let j = 0; j < steps; j++) { const t = j / steps, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; rings.push(b.map((v, q) => 0.5 * (2 * v + (c[q] - a[q]) * t + (2 * a[q] - 5 * v + 4 * c[q] - d[q]) * t * t + (3 * v - a[q] - 3 * c[q] + d[q]) * t * t * t))); }
  rings.push(line[line.length - 1]);
  const pos: number[] = [], index: number[] = [], way = v3(0, 0, 0), side = v3(0, 0, 0), top = v3(0, 0, 0);
  rings.forEach((e, i) => {
    const a = rings[Math.max(0, i - 1)], b = rings[Math.min(rings.length - 1, i + 1)]; way.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); side.crossVectors(way, up).normalize(); top.crossVectors(side, way);
    for (let k = 0; k < n; k++) { const f = (k / n) * tau, more = 1 + rough * (r() - 0.5), w = Math.cos(f) * e[3] * more, h = Math.sin(f) * e[4] * more; pos.push(e[0] + side.x * w + top.x * h, e[1] + side.y * w + top.y * h, e[2] + side.z * w + top.z * h); if (i) { const l = (k + 1) % n, p = (i - 1) * n, q = i * n; index.push(p + k, q + k, p + l, p + l, q + k, q + l); } }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); g.userData.n = n; return g;
}
/** A bush. */
function bush(w: number, h: number, c: number, seed: number, young: number): G {
  const body = limb([[0, -0.4, 0, w * 0.8, w * 0.78], [0, h * 0.2, 0, w * 0.86, w * 0.82], [0, h * 0.6, 0, w * 0.74, w * 0.78], [0, h * 0.86, 0, w * 0.4, w * 0.42], [0, h * 0.93, 0, 0.03, 0.03]], 9, 1, v3(1, 0, 0), 0.3);
  return new Leaves(seed).coat(body, LEAFY, 0.9, shade(c, 0.7)).strew([body], 74, TWIG, 0.42, c, { young, share: 0.3, hang: -0.5, lift: 0.7 }).geometry();
}
/** A block of broken rock, about one metre wide. Nobody sees it from below. */
function rock(seed: number, c: number): G {
  const r = dice(seed), n = 5, ring = (R: number, y: number, by: number): P3[] => Array.from({ length: n }, (_, i) => { const a = ((i + 0.7 * r()) / n) * tau, q = R * (0.78 + 0.44 * r()); return [Math.cos(a) * q, y + by * (r() - 0.5), Math.sin(a) * q]; }), low = ring(0.56, -0.3, 0), top = ring(0.36, 0.3, 0.26), pos: number[] = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; pos.push(...low[i], ...top[i], ...low[j], ...low[j], ...top[i], ...top[j]); } for (let i = 2; i < n; i++) pos.push(...top[0], ...top[i], ...top[i - 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); dye(g, c);
  const a = g.attributes.color; for (let i = 0; i < a.count; i += 3) { const k = i < n * 6 ? 0.72 + 0.3 * r() : 1.12; for (let j = i; j < i + 3; j++) a.setXYZ(j, a.getX(j) * k, a.getY(j) * k, a.getZ(j) * k); } return g;
}

// ---- What stands on uneven ground is set down piece by piece.

/** One piece of a mesh: where it stands in the frame of the model, and which of its points belong to it. lie: over how many metres it follows the slope. */
interface Piece { x: number; z: number; from: number; to: number; set: P3; wet: boolean; lie: number }
type Pile = { x: number; z: number; parts: Parts; wet?: boolean; lie?: number }[];
function piled(pile: Pile, make = painted): THREE.Mesh {
  let n = 0; const all: Parts = [], pieces: Piece[] = [];
  for (const { x, z, parts, wet = false, lie = 0 } of pile) { const from = n; for (const g of parts) { n += g.attributes.position.count; all.push(g); } pieces.push({ x, z, from, to: n, set: [0, 0, 0], wet, lie }); }
  const m = make(all); m.userData.pieces = pieces; return m;
}
function settle(o: THREE.Object3D, land: (x: number, z: number) => number | null, wet = false) {
  const a = -o.rotation.y, c = Math.cos(a), s = Math.sin(a), high = (x: number, z: number) => { const y = land(o.position.x + x * c - z * s, o.position.z + x * s + z * c); return y === null ? null : y - o.position.y; };
  o.traverse((q) => {
    const pieces = q.userData.pieces as Piece[] | undefined; if (!pieces) return; const p = (q as THREE.Mesh).geometry.attributes.position, at = p.array; let moved = false;
    for (const e of pieces) {
      if (e.wet !== wet) continue; const y = high(e.x, e.z); if (y === null) continue;
      const slope = (x: number, z: number) => { if (!e.lie) return 0; const u = high(e.x + x * e.lie, e.z + z * e.lie), v = high(e.x - x * e.lie, e.z - z * e.lie), k = u === null || v === null ? 0 : (u - v) / (2 * e.lie); return Math.abs(k) < 0.3 ? k : 0; }, to: P3 = [y, slope(1, 0), slope(0, 1)], [by, bx, bz] = to.map((v, i) => v - e.set[i]);
      if (Math.abs(by) < 0.004 && Math.abs(bx) + Math.abs(bz) < 0.001) continue; e.set = to; moved = true;
      for (let i = e.from * 3; i < e.to * 3; i += 3) at[i + 1] += by + bx * (at[i] - e.x) + bz * (at[i + 2] - e.z);
    }
    if (moved) { p.needsUpdate = true; (q as THREE.Mesh).geometry.computeBoundingSphere(); (q as THREE.Mesh).geometry.computeBoundingBox(); }
  });
}
/** Puts the pieces so high above the bare ground: pavements are a step above it. */
const fitted = (rise = 0): NonNullable<Landmark['fit']> => (o, land) => settle(o, (x, z) => { const y = land(x, z); return y === null ? null : y + rise; });

// ---- The dinosaurs: a mother and her young one, of ivy over a frame of steel. Made for a science show, they moved to the canal in the 1990s.

const DINO = frame([-209.7, -51.1], 33);
/** Where the survey from the air took them for three firs. */
const FIRS: P2[] = [[-209.83, -49.92], [-207.41, -49.92], [-204.8, -51.93]];
/** From the tip of the tail to the neck: along, up, across, half as wide, half as high. The mother is 66 feet long. */
const MOTHER = [[-13.1, 0.55, 2.15, 0.05, 0.05], [-11.8, 0.55, 1.85, 0.14, 0.15], [-10.3, 0.72, 1.55, 0.25, 0.27], [-8.6, 1.18, 1.22, 0.39, 0.43], [-6.9, 1.8, 0.92, 0.57, 0.63], [-5.1, 2.44, 0.65, 0.85, 0.95], [-3.4, 2.84, 0.5, 1.17, 1.24], [-1.6, 2.88, 0.45, 1.33, 1.38], [0.1, 2.76, 0.45, 1.2, 1.26], [1.4, 2.96, 0.4, 0.84, 0.98], [2.35, 3.5, 0.3, 0.56, 0.7], [3.15, 4.2, 0.15, 0.42, 0.5], [3.95, 4.86, 0, 0.33, 0.39], [4.75, 5.28, -0.12, 0.29, 0.31], [5.4, 5.4, -0.2, 0.27, 0.28]];
/** A flat skull with a brow, and a jaw a little open below it. */
const SKULL = [[5.1, 5.38, -0.16, 0.2, 0.2], [5.5, 5.5, -0.21, 0.37, 0.31], [5.85, 5.48, -0.26, 0.4, 0.29], [6.25, 5.3, -0.32, 0.29, 0.19], [6.65, 5.18, -0.38, 0.28, 0.16], [6.95, 5.12, -0.43, 0.23, 0.13], [7.04, 5.1, -0.44, 0.05, 0.04]], JAW = [[5.3, 5.2, -0.19, 0.2, 0.14], [5.75, 5.06, -0.25, 0.3, 0.13], [6.2, 4.91, -0.32, 0.24, 0.09], [6.6, 4.82, -0.38, 0.2, 0.07], [6.8, 4.8, -0.41, 0.05, 0.03]];
const YOUNG = [[-4.4, 0.5, 0.45, 0.04, 0.04], [-3.5, 0.62, 0.27, 0.12, 0.13], [-2.5, 0.96, 0.12, 0.25, 0.28], [-1.6, 1.32, 0.04, 0.47, 0.51], [-0.7, 1.5, 0, 0.65, 0.69], [0.15, 1.5, 0, 0.62, 0.66], [0.85, 1.7, 0, 0.42, 0.5], [1.3, 2.12, 0.04, 0.29, 0.35], [1.65, 2.6, 0.1, 0.21, 0.26], [2.05, 2.98, 0.18, 0.18, 0.2], [2.3, 3.08, 0.24, 0.17, 0.18]], YOUNG_SKULL = [[2.15, 3.06, 0.2, 0.13, 0.14], [2.4, 3.16, 0.26, 0.26, 0.22], [2.65, 3.12, 0.32, 0.26, 0.19], [2.95, 2.99, 0.39, 0.19, 0.12], [3.2, 2.93, 0.45, 0.16, 0.09], [3.28, 2.92, 0.47, 0.03, 0.03]], YOUNG_JAW = [[2.25, 2.94, 0.22, 0.13, 0.09], [2.6, 2.86, 0.31, 0.19, 0.08], [2.95, 2.76, 0.39, 0.14, 0.05], [3.1, 2.74, 0.43, 0.03, 0.02]];
const YOUNG_AT: P2 = [3.1, -3.35], YOUNG_TURN = 0.2;
/** The edge of the bed around their feet: how far it lies from its middle in this direction. */
const BED: P2 = [-1.5, -0.95], bed = (a: number): P2 => { const k = 1 + 0.05 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 5); return [Math.cos(a) * 11.9 * k, Math.sin(a) * 3.3 * k]; };
const legs = (list: [x: number, z: number, step: number, top: number, r: number][]) => list.map(([x, z, step, top, r]) => limb([[x, top, z * 0.82, r * 1.15, r * 1.25], [x + step * 0.35, top * 0.62, z, r, r * 1.05], [x + step * 0.8, top * 0.28, z, r * 0.8, r * 0.82], [x + step, 0.12, z, r * 0.98, r], [x + step, -0.25, z, r, r * 1.02]], 9, 3, v3(1, 0, 0), 0.16));
function dinosaurs() {
  const l = new Leaves(3), green = 0x5b8840, light = 0x86a548, r = l.r, up = v3(0, 1, 0), p: Parts = [], eye = (x: number, y: number, z: number, s: number) => dye(new THREE.SphereGeometry(s, 6, 4).scale(1.25, 0.8, 0.7).translate(x, y, z), 0x0b0f08);
  const body = limb(MOTHER, 14, 3, up, 0.13), stand = legs([[0.35, 1.2, 0.35, 2.7, 0.46], [0.15, -0.35, -0.3, 2.7, 0.46], [-2.9, 1.28, -0.45, 2.75, 0.56], [-2.7, -0.38, 0.3, 2.75, 0.56]]), head = [limb(SKULL, 10, 2, up, 0.06), limb(JAW, 8, 2, up, 0.06)];
  const turned = (g: G) => { g.rotateY(YOUNG_TURN).translate(YOUNG_AT[0], 0, YOUNG_AT[1]); return g; }, small = [limb(YOUNG, 11, 2, up, 0.12), ...legs([[0.3, 0.38, 0.22, 1.35, 0.23], [0.15, -0.38, -0.16, 1.35, 0.23], [-1.05, 0.42, -0.24, 1.35, 0.27], [-0.95, -0.42, 0.16, 1.35, 0.27]])].map(turned), face = [limb(YOUNG_SKULL, 9, 2, up, 0.06), limb(YOUNG_JAW, 7, 2, up, 0.06)].map(turned);
  for (const g of [body, ...stand, ...head]) l.coat(g, IVY, 1.5, green, 1.35); for (const g of [...small, ...face]) l.coat(g, IVY, 1.35, shade(green, 1.08), 0.8);
  // Where the body is slender the leaves are small, so that its outline stays clear.
  l.strew([body, ...stand], 980, SPRIG, ({ x }) => (x < -6.5 || x > 2.2 ? 0.25 : 0.42), green, { young: light }).strew(head, 130, SPRIG, 0.17, green, { young: light, lift: 0.2 }).strew(small, 440, SPRIG, ({ x }) => (x > 4.1 ? 0.18 : 0.29), shade(green, 1.08), { young: light, share: 0.28 }).strew(face, 70, SPRIG, 0.12, shade(green, 1.08), { young: light, lift: 0.2 });
  p.push(...sides.map((s) => eye(5.88, 5.55, -0.26 + s * 0.4, 0.125)), ...sides.map((s) => turned(eye(2.64, 3.17, 0.32 + s * 0.265, 0.08))));
  // A low carpet of ivy around their feet, with a few stones along its edge.
  const step = 1.2, spot = (i: number, j: number) => { let x = i * step, z = j * step, y = 0.13 + 0.09 * hash(i, j, 3); const a = Math.atan2(z / 3.3, x / 11.9), [u, v] = bed(a), k = Math.hypot(x, z) / Math.hypot(u, v); if (k > 0.97) { x = u; z = v; y = -0.05; } return { at: v3(BED[0] + x, y, BED[1] + z), out: k > 0.97 }; }, dark = new THREE.Color(0x4a7a32), fresh = new THREE.Color(0x86a448);
  for (let i = -11; i < 11; i++) for (let j = -4; j < 4; j++) { const q = [spot(i, j + 1), spot(i + 1, j + 1), spot(i + 1, j), spot(i, j)]; if (q.every((e) => e.out)) continue; const w = CARPET[2] * 0.85; l.face(q.map((e) => e.at), [up], [CARPET[0] + r() * w * 0.17, CARPET[1] + r() * w * 0.17, w, w], dark, q.map((e) => (e.out ? 0.6 : 0.8 + 0.35 * r()))); }
  for (let i = 0; i < 360; i++) { const a = r() * tau, k = Math.sqrt(r()) * 0.98, [u, v] = bed(a); l.twig(v3(BED[0] + u * k, 0.1 * (1.1 - k * 0.6) + 0.04, BED[1] + v * k), up, SPRIG, 0.3 + 0.16 * r(), r() < 0.2 ? fresh : dark, 0.8 + 0.4 * r(), { hang: 0, lift: 0.35 }); }
  for (let i = 0; i < 64; i++) { const [u, v] = bed(((i + 0.5 * r()) / 64) * tau); p.push(stamp(rock(i % 5, 0x7b776c), BED[0] + u * 1.01, 0, BED[1] + v * 1.01, r() * 6, 0.24 + 0.3 * r() * r())); }
  return group(piled([{ x: 0, z: -1, lie: 6, parts: [l.geometry(), ...p] }], planted));
}
/** Lamps in the bed below them, and their story on a board beside the path. They are part of the painted things on the bank. */
const SPOTS = ([[-7.6, -2.9], [-0.2, -3.9], [6.6, -2.4], [-3.4, 1.9], [3.6, 1.6]] as P2[]).map(DINO.out), STORY: P2 = [-198.6, -43];
const spot = (): Parts => [pole(0.09, 0.11, 0.26, 0, 0.1, 0, 0x2a2d2c, 8), lit(pole(0.085, 0.085, 0.02, 0, 0.36, 0, 0xffe8bd, 8), LAMP)];
const story = (): Parts => [...sides.map((s) => block(0.09, 1.5, 0.09, s * 0.52, 0.55, 0.12, 0x4d3c2b)), dye(box(1.3, 0.92, 0.06).rotateX(0.32).translate(0, 1.32, 0.08), 0x4d3c2b), label(TALE, 1.18, 0.8).rotateX(0.32).translate(0, 1.308, 0.044), block(1.5, 0.08, 0.5, 0, 1.86, 0.2, 0x5b4631)];

// ---- The signpost at the center of the universe, on its island in Fremont Place.

// The map has it at 146.5, -54. The wider street of the game reaches that far, so it stands a step back from the kerb.
const POST = frame([147.45, -54.95], 225), PINK = 0xbd4a56, WHITE = 0xe2dfd4, MINT = 0x8fc79b, YELLOW = 0xd0b244, ROSE = 0xc98a80;
/** Which board, how high, its true bearing, how far it is tilted, its paint. */
const BOARDS: [sign: number, y: number, bearing: number, tilt: number, colour: number][] = [[11, 3.85, 318, 58, PINK], [12, 3.87, 128, 44, WHITE], [0, 3.63, 74, 9, WHITE], [2, 3.57, 279, 4, YELLOW], [1, 3.37, 160, -4, PINK], [7, 3.35, 0, 3, WHITE], [6, 3.13, 113, 2, WHITE], [10, 3.15, 308, -3, MINT], [5, 2.93, 57, 6, WHITE], [3, 2.91, 270, 5, MINT], [9, 2.69, 33, -3, WHITE], [8, 2.71, 301, 2, ROSE], [4, 2.49, 325, 5, PINK], [13, 2.55, 146, -37, WHITE]];
/** A board that ends in a point, with its words on both sides. Its foot reaches 9 cm across the middle of the post, the words begin outside of it. */
function pointer(sign: number, colour: number): Parts {
  const l = 1.1, foot = 0.09, h = 0.2, t = 0.034, [x, y, w, e] = board(sign), wide = (l + foot) * 1.09, out: P2[] = [[-foot, -h / 2], [l - 0.1, -h / 2], [l, -h * 0.12], [l, h * 0.12], [l - 0.1, h / 2], [-foot, h / 2]], p: Parts = [plate(shape(out), t, -t / 2, shade(colour, 0.6))];
  for (const s of sides) {
    const g = new THREE.ShapeGeometry(shape(s > 0 ? out : out.map(([a, b]): P2 => [-a, b]).reverse())), at = g.attributes.position, uv = new Float32Array(at.count * 2);
    for (let i = 0; i < at.count; i++) { const k = (s > 0 ? at.getX(i) + foot : wide + at.getX(i) - foot) / wide; uv[i * 2] = clamp(k, 0, 1); uv[i * 2 + 1] = at.getY(i) / h + 0.5; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); p.push(pasted(g, [x + 2, y + 2, w - 4, e - 4]).rotateY(s > 0 ? 0 : pi).translate(0, 0, s * (t / 2 + 0.002)));
    for (const [u, v] of [[-0.05, 0.055], [-0.05, -0.055], [0.05, 0.055], [0.05, -0.055]]) p.push(card(0.022, 0.022, 0, 0, 0, 0x2b241f).rotateY(s > 0 ? pi : 0).translate(u, v, s * (t / 2 + 0.006)));
  }
  return p;
}
function signpost() {
  const p: Parts = [], w = 0.17, top = 4.05, l = new Leaves(21), r = l.r;
  // Red and black in turn. The letters go down from the lowest board to the flowers.
  p.push(stick(w, top + 0.4, w, 0, top / 2 - 0.2, 0, 0x2a1a18));
  for (let i = 0; i < 4; i++) {
    const g = new THREE.PlaneGeometry(w, top).rotateY(pi).translate(0, top / 2, -w / 2 - 0.002), at = g.attributes.position, uv = g.attributes.uv;
    for (let j = 0; j < at.count; j++) uv.setXY(j, 1 - at.getY(j) / top, 0.5 - at.getX(j) / w); p.push(pasted(g, [4, 449 + (i % 2) * 40, 1016, 38]).rotateY((-i * pi) / 2));
  }
  p.push(dye(new THREE.ConeGeometry(0.15, 0.1, 4).rotateY(pi / 4).translate(0, top + 0.05, 0), 0x57504a));
  // Each board touches the post where it is widest from there.
  BOARDS.forEach(([sign, y, bearing, tilt, colour], i) => { const turn = pi / 2 - (bearing - POST.look) * rad, off = (w / 2) * (Math.abs(Math.cos(turn)) + Math.abs(Math.sin(turn))) + 0.02; for (const g of pointer(sign, colour)) p.push(g.rotateZ(tilt * rad).translate(0, 0, (i % 2 ? 1 : -1) * off).rotateY(turn).translate(0, y, 0)); });
  // Stones and flowers at its foot.
  for (let i = 0; i < 12; i++) p.push(stamp(rock(i % 4, 0x8f8b80), Math.cos((i / 12) * tau) * 0.52, 0.03, Math.sin((i / 12) * tau) * 0.52, r() * 6, 0.24 + 0.08 * r()));
  p.push(pole(0.52, 0.48, 0.12, 0, -0.04, 0, 0x3f3124, 12)); for (let i = 0; i < 9; i++) { const a = (i / 9) * tau + 0.3, q = 0.26 + 0.08 * r(); l.bunch(Math.cos(a) * q, 0.02, Math.sin(a) * q, 0.3, 0.27 + 0.05 * r(), i); }
  p.push(l.geometry());
  // The laurel hedge on the other half of the island.
  const [[ax, az], [bx, bz]] = [[152.95, -54.3], [153.05, -49.8]].map((q) => POST.into(q as P2)), mid: P2 = [(ax + bx) / 2, (az + bz) / 2], bumps = [0.03, 0.82, 0.96, 0.88, 0.98, 0.9, 0.95, 0.78, 0.03], h = new Leaves(41);
  const body = limb(bumps.map((k, i) => { const t = Math.min(7.7, Math.max(0.3, i)) / 8; return [ax + (bx - ax) * t, 0.38, az + (bz - az) * t, 0.74 * k, 0.54 * k]; }), 11, 2, v3(0, 1, 0), 0.16), deep = 0x487440;
  h.coat(body, LAUREL, 0.9, shade(deep, 0.85)).strew([body], 330, SHOOT, 0.34, deep, { young: 0x74994a, share: 0.24, hang: -0.9, lift: 0.55 });
  return group(piled([{ x: 0, z: 0, parts: p }, { x: mid[0], z: mid[1], lie: 2, parts: [h.geometry()] }], planted));
}

// ---- The brick wedge between Fremont Avenue and Fremont Place.

const WEDGE = frame([133, -95], 86.5), CORNERS = ([[116.04, -107.38], [143.47, -77.89], [146.62, -79.62], [145, -106.05], [117.98, -111.36], [114.95, -108.56]] as P2[]).map(WEDGE.into);
type Hole = [from: number, to: number, y0: number, y1: number];
/** The same outline, d metres further in. */
const inset = (ring: P2[], d: number): P2[] => ring.map((p, i) => {
  const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length], n = (u: P2, v: P2): P2 => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]); return [(v[1] - u[1]) / l, (u[0] - v[0]) / l]; }, m = n(a, p), k = n(p, b), e = d / (1 + m[0] * k[0] + m[1] * k[1]);
  return [p[0] + (m[0] + k[0]) * e, p[1] + (m[1] + k[1]) * e];
});
/** A wall seen from outside, from its left to its right end. Its parts are made with x along it, y up and z out of it. */
function wall(a: P2, b: P2) {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / long, dz = (b[1] - a[1]) / long, m = new THREE.Matrix4().set(dx, 0, -dz, a[0], 0, 1, 0, 0, dz, 0, dx, a[1], 0, 0, 0, 1);
  return { long, put: <T extends G>(g: T) => g.applyMatrix4(m) as T, at: (s: number, off: number): P2 => [a[0] + dx * s - dz * off, a[1] + dz * s + dx * off] };
}
const TIP: P2 = [146, -78];
/** The floor is level with the pavement at the tip. The avenue climbs more than two metres along the wall, and the doors climb with it. */
function wedge() {
  const brick: Parts = [], p: Parts = [], loose: Pile = [], r = dice(61), red = 0x8c6054, dim = 0x5f463f, old = 0x5b534d, stone = 0xcfc6b2, timber = 0x5d6364, cream = 0xd9d3c2, black = 0x222726, deep = 0.3, band = 7.45, high = 8.6;
  const upper = (at: number[], w = 1.05, y0 = 5.4, y1 = 7.0): Hole[] => at.map((s) => [s - w / 2, s + w / 2, y0, y1]), slice = ([x, y, w]: Cell): Cell => [x, y, w, 44];
  const walls: { a: number; low: Hole[]; up: Hole[]; doors: Hole[] }[] = [
    { a: 0, low: [[1.2, 4.6, 0.95, 3.3], [6, 9.4, 0.95, 3.3], [13, 16.4, 0.8, 3.3], [18, 21.4, 0.7, 3.3], [25, 28.4, 0.75, 3.3], [30, 33.4, 0.8, 3.3], [35.8, 39.4, 0.6, 3.3]], doors: [[10.6, 11.8, 0.36, 3.1], [22.7, 23.9, 0.1, 3.1]], up: upper([2.4, 5.4, 8.4, 11.6, 14.8, 18, 21, 24, 27, 30, 33, 35.6, 38]) },
    { a: 1, low: [], doors: [], up: [[1.05, 2.5, 5.35, 7.05]] },
    { a: 2, low: [[0.6, 5.5, 1.25, 3.6], [9.9, 11.9, 2.8, 3.8], [16.9, 20.6, 2.5, 4.6], [21.6, 25.6, 2.95, 4.75]], doors: [[7.6, 8.7, 1.12, 3.65], [13.4, 15.2, 1.5, 4.2]], up: [[2.5, 4.4, 5.35, 7.05], ...upper([7.8, 14, 18.2, 20.1, 22, 23.9, 25.6]), [10.6, 11.6, 5.9, 6.9]] },
  ];
  // The back of the house, plain, and the roof.
  brick.push(prism(inset(CORNERS, 0.42), -1.5, 7.7, 0x3a2723));
  for (let i = 3; i < 6; i++) { const w = wall(CORNERS[i], CORNERS[(i + 1) % 6]); brick.push(w.put(block(w.long, band + 1.5, deep, w.long / 2, band / 2 - 0.75, -deep / 2, red)), w.put(block(w.long, high - band, deep, w.long / 2, (high + band) / 2, -deep / 2, old))); }
  p.push(prism(inset(CORNERS, 0.24), 7.7, 7.86, 0x55534e));
  for (const { a, low, up, doors } of walls) {
    const w = wall(CORNERS[a], CORNERS[a + 1]), L = w.long, put = (...g: Parts) => { for (const q of g) p.push(w.put(q)); }, face = shape([[0, -1.5], [L, -1.5], [L, band], [0, band]]);
    for (const [s0, s1, y0, y1] of [...low, ...up, ...doors, ...(a === 1 ? [[0.22, L - 0.22, 0.02, 3.5] as Hole] : [])]) face.holes.push(new THREE.Path([[s0, y0], [s1, y0], [s1, y1], [s0, y1]].map(([x, y]) => new THREE.Vector2(x, y))));
    // Above the pale band the brick has gone dark with the weather.
    brick.push(w.put(plate(face, deep, -deep, red)), w.put(block(L, high - band, deep, L / 2, (high + band) / 2, -deep / 2, old)), w.put(block(L, 0.12, 0.05, L / 2, 8.2, 0.02, shade(old, 0.8))));
    put(block(L + 0.16, 0.26, 0.2, L / 2, 7.52, 0.05, stone), block(L + 0.1, 0.1, 0.12, L / 2, 7.7, 0.03, 0xb9b09c), block(L + 0.1, 0.12, 0.46, L / 2, high + 0.05, -0.12, 0x8f887a));
    for (const [s0, s1, y0, y1] of up) {
      const W = s1 - s0, H = y1 - y0, n = W > 1.6 ? 2 : 1, one = W / n, x = (s0 + s1) / 2;
      for (let i = 0; i < n; i++) put(picture(sash(Math.floor(r() * 6)), one, H).translate(s0 + one * (i + 0.5), (y0 + y1) / 2, -0.19));
      put(block(W + 0.24, 0.13, 0.16, x, y0 - 0.06, 0.03, stone), block(W, 0.08, 0.09, x, (y0 + y1) / 2, -0.15, cream)); for (let i = 0; i <= n; i++) put(block(0.08, H, 0.12, s0 + 0.04 + ((W - 0.08) * i) / n, (y0 + y1) / 2, -0.15, cream)); for (const v of [y0 + 0.04, y1 - 0.04]) put(block(W, 0.08, 0.12, x, v, -0.15, cream));
      brick.push(w.put(block(W + 0.3, 0.24, 0.05, x, y1 + 0.12, 0.012, dim)));
    }
    for (const [s0, s1, y0, y1] of low) {
      const x = (s0 + s1) / 2, W = s1 - s0, H = y1 - y0, m = Math.max(1, Math.round(W / 1.9)), n = m * 2, one = W / m, t = H > 1.5 ? y1 - Math.min(0.72, H * 0.3) : y1, k = Math.floor(r() * 5);
      for (let i = 0; i < m; i++) { const at = s0 + one * (i + 0.5); put(picture(shop(k + i), one, t - y0).translate(at, (y0 + t) / 2, -0.2)); if (t < y1) put(picture(slice(shop(k + i + 2)), one, y1 - t).translate(at, (y1 + t) / 2, -0.2)); }
      if (t < y1) put(block(W, 0.11, 0.14, x, t, -0.14, timber)); put(block(W + 0.12, 0.12, 0.22, x, y0 - 0.05, 0.02, timber), block(W, 0.1, 0.14, x, y1 - 0.05, -0.14, timber)); for (let i = 0; i <= n; i++) put(block(i % 2 ? 0.05 : 0.1, H, 0.14, s0 + 0.05 + ((W - 0.1) * i) / n, (y0 + y1) / 2, -0.14, timber));
      if (H > 1.8) put(block(W + 0.1, 0.5, 0.06, x, y0 - 0.34, 0.01, shade(timber, 0.85)));
    }
    for (const [s0, s1, y0, y1] of doors) { const x = (s0 + s1) / 2, W = s1 - s0, H = y1 - y0, leaves = W > 1.4 ? 2 : 1; put(block(W, H, 0.06, x, (y0 + y1) / 2, -0.24, black)); for (let i = 0; i < leaves; i++) { const one = W / leaves, at = s0 + one * (i + 0.5); put(picture(shop(i + 1), one * 0.66, 1.35).translate(at, y0 + 1.42, -0.2), block(0.04, 0.4, 0.07, at + one * 0.38 * (i ? -1 : 1), y0 + 1.1, -0.17, 0xb99c56)); } put(picture(slice(shop(3)), W * 0.86, H - 2.45).translate(x, y0 + 2.28 + (H - 2.45) / 2, -0.2), block(W + 0.24, 0.5, 0.55, x, y0 - 0.25, 0.12, 0x8d897e), block(0.12, 0.05, 0.12, s0 - 0.28, y0 + 2.24, 0.1, black), lit(block(0.09, 0.16, 0.09, s0 - 0.28, y0 + 2.13, 0.1, 0xffe2ae), LAMP), block(0.12, 0.04, 0.12, s0 - 0.28, y0 + 2.03, 0.1, black)); }
  }
  // The tip: a front of grey timber with two panes and four small ones above them, and a raised parapet with a plain shield of cast stone.
  const tip = wall(CORNERS[1], CORNERS[2]), T = tip.long, c = T / 2, put = (...g: Parts) => { for (const q of g) p.push(tip.put(q)); };
  for (const s of sides) put(picture(shop(s > 0 ? 0 : 3), 1.34, 1.62).translate(c + s * 0.75, 1.57, -0.16), block(0.2, 3.5, 0.2, c + s * 1.48, 1.7, -0.08, timber), block(1.1, 0.42, 0.04, c + s * 0.75, 0.42, -0.03, shade(timber, 1.18))); for (let i = 0; i < 4; i++) put(picture(slice(shop(i)), 0.68, 0.6).translate(c - 1.08 + i * 0.72, 2.92, -0.16), block(0.06, 0.66, 0.14, c - 0.72 + i * 0.72, 2.92, -0.1, timber));
  put(block(3.1, 0.74, 0.12, c, 0.38, -0.12, timber), block(3.1, 0.1, 0.24, c, 0.77, -0.04, shade(timber, 1.15)), block(0.12, 1.7, 0.16, c, 1.57, -0.1, timber), block(3.1, 0.2, 0.2, c, 2.48, -0.08, timber), block(3.25, 0.26, 0.26, c, 3.36, -0.02, timber), block(3.35, 0.06, 0.36, c, 3.5, 0, shade(timber, 1.15)));
  brick.push(tip.put(block(T, 0.62, 0.42, c, high + 0.3, -0.16, old))); put(block(T + 0.14, 0.12, 0.56, c, high + 0.66, -0.16, 0x8f887a), plate(shape([[c - 0.42, 8.25], [c, 8.05], [c + 0.42, 8.25], [c + 0.42, 9.0], [c, 9.2], [c - 0.42, 9.0]]), 0.12, 0.02, stone));
  // Its sign stands a little askew at the corner: three red tubes around a plain word in green ones.
  const sign: Parts = [], A: P2 = [-1.5, 0.78], B: P2 = [1.05, 0.42], C: P2 = [-0.95, -0.95], rim = shape([[-1.68, 0.92], [1.45, 0.42], [-1.0, -1.25]]); rim.holes.push(new THREE.Path([[-1.3, 0.62], [-0.86, -0.72], [0.62, 0.32]].map(([x, y]) => new THREE.Vector2(x, y)))); sign.push(lit(plate(rim, 0.1, -0.05, 0x4a1512), 0x5e160a), block(1.95, 0.56, 0.2, 0.5, -0.02, 0, 0x2c1512));
  for (const s of sides) { for (const [u, v] of [[A, B], [B, C], [C, A]] as [P2, P2][]) sign.push(lit(pipe([u[0], u[1], s * 0.1], [v[0], v[1], s * 0.1], 0.03, 0xff6a50, 6), RED)); sign.push(picture(TAVERN, 1.85, 0.5).rotateY(s > 0 ? 0 : pi).translate(0.5, -0.02, s * 0.105)); }
  for (const g of skin(sign)) put(g.rotateY(0.42).translate(c + 0.75, 4.42, 0.82)); for (const [x, y] of [[c - 0.4, 5.1], [c + 1.2, 4.75], [c - 0.1, 3.72]]) put(pipe([x, y, -0.1], [x + 0.1, y, 0.75], 0.03, black));
  // The bent red arrow with its bulbs, down to the door on the avenue.
  const east = wall(CORNERS[2], CORNERS[3]), on = (...g: Parts) => { for (const q of g) p.push(east.put(q)); }, cx = 14.6, cy = 5.7, R = 1.5, turn = (i: number, n: number, d: number): P2 => { const a = 1.75 - (i / n) * 2.5; return [cx + Math.cos(a) * (R + d), cy + Math.sin(a) * (R + d)]; }, arc = [...Array.from({ length: 15 }, (_, i) => turn(i, 14, 0.26)), ...Array.from({ length: 15 }, (_, i) => turn(14 - i, 14, -0.26))];
  const end = -0.75, ex = cx + Math.cos(end) * R, ey = cy + Math.sin(end) * R, wx = Math.sin(end), wy = -Math.cos(end), nose = shape([[ex - wy * 0.62, ey + wx * 0.62], [ex + wx * 1.15, ey + wy * 1.15], [ex + wy * 0.62, ey - wx * 0.62]]);
  on(...[shape(arc), nose].map((q) => lit(plate(q, 0.16, 0.28, 0x7c1c17, 2), 0x2e0905))); for (let i = 0; i <= 16; i++) for (const d of [-0.12, 0.12]) { const [x, y] = turn(i, 16, d); on(lit(card(0.09, 0.09, 0, 0, 0, 0xff8a6a).rotateY(pi).translate(x, y, 0.45), RED)); } for (const k of [0.1, 0.35, 0.6]) for (const s of sides) on(lit(card(0.09, 0.09, 0, 0, 0, 0xff8a6a).rotateY(pi).translate(ex + wx * k + s * wy * (0.42 - k * 0.4), ey + wy * k - s * wx * (0.42 - k * 0.4), 0.45), RED)); on(pipe([cx + 0.6, 7, 0], [cx + 0.6, 7, 0.3], 0.03, black), pipe([cx + 1.45, 5.2, 0], [cx + 1.45, 5.2, 0.3], 0.03, black));
  // A small balcony of the fire stairs, and below it a dark awning.
  on(block(3.1, 0.05, 0.95, 19.15, 5.08, 0.5, black)); for (const y of [5.6, 6.05]) on(pipe([17.6, y, 0.95], [20.7, y, 0.95], 0.02, black, 4), ...[17.6, 20.7].map((x) => pipe([x, y, 0], [x, y, 0.95], 0.02, black, 4))); for (let i = 0; i <= 10; i++) on(stick(0.022, 0.98, 0.022, 17.6 + i * 0.31, 5.57, 0.95, black));
  on(dye(box(4.3, 0.05, 1.2).rotateX(0.45).translate(18.75, 4.72, 0.58), 0x1f2121), block(4.3, 0.22, 0.03, 18.75, 4.36, 1.1, 0x1f2121));
  // The roof over the terrace on Fremont Place, tables there and behind a rail on the avenue. Each stands on its own piece of ground.
  const west = wall(CORNERS[0], CORNERS[1]), over = (...g: Parts) => { for (const q of g) p.push(west.put(q)); }; over(dye(box(38, 0.12, 2.2).rotateX(0.09).translate(19.8, 3.72, 1.12), 0x3d4442), block(38, 0.16, 0.08, 19.8, 3.56, 2.2, 0x2f3533)); for (let i = 0; i < 9; i++) over(stick(0.1, 4, 0.1, 1.2 + i * 4.65, 1.55, 2.14, 0x2f3533)); const bulbs = Array.from({ length: 41 }, (_, i): P3 => [1.2 + i * 0.93, 3.44 - 0.2 * Math.sin((pi * (i % 5)) / 5) ** 2, 2.02]); over(cord(bulbs, 0.008, black)); for (const [x, y, z] of bulbs) over(lit(dye(new THREE.OctahedronGeometry(0.055).translate(x, y - 0.055, z), 0xffe2ae), LAMP));
  const wood = 0x6b4c30, iron = 0x2b2e2d, table = whole([block(0.75, 0.05, 1.2, 0, 0.74, 0, wood), ...[-0.68, 0.68].flatMap((x) => [block(0.3, 0.05, 1.2, x, 0.45, 0, wood), ...sides.map((s) => stick(0.05, 0.6, 0.05, x, 0.15, s * 0.45, iron))]), ...sides.map((s) => stick(0.06, 0.9, 0.5, 0, 0.29, s * 0.45, iron))]);
  const set = (w: typeof east, s: number, off: number, lie: number, parts: Parts) => { const [x, z] = w.at(s, off); loose.push({ x, z, lie, parts: skin(parts).map(w.put) }); };
  for (const s of [3, 8.6, 14.8, 25, 30.4, 36]) set(west, s, 0.95, 0.6, [stamp(table, s, 0, 0.95, pi / 2)]); for (let i = 0; i < 4; i++) set(east, 17.3 + i * 2.3, 1.05, 0.6, [stamp(table, 17.3 + i * 2.3, 0, 1.05)]);
  set(east, 20.7, 2, 3, [...Array.from({ length: 11 }, (_, i) => stick(0.05, 1.15, 0.05, 16.2 + i * 0.9, 0.42, 2, black)), ...[0.15, 0.55, 0.98].map((y) => pipe([16.2, y, 2], [25.2, y, 2], 0.022, black)), ...Array.from({ length: 40 }, (_, i) => stick(0.014, 0.8, 0.014, 16.4 + i * 0.22, 0.56, 2, black))]);
  // Two tubs with small trees beside the door.
  for (const s of [12.85, 15.75]) { const g: Parts = [pole(0.2, 0.32, 0.55, s, 0, 0.55, 0xb7b1a2, 10), pole(0.34, 0.34, 0.08, s, 0.52, 0.55, 0xc6c0b0, 10), pole(0.03, 0.02, 0.5, s, 0.6, 0.55, 0x4f3d2b, 5)]; for (const [y, q] of [[1.05, 0.3], [1.42, 0.22], [1.7, 0.13]]) g.push(dye(new THREE.IcosahedronGeometry(q, 1).translate(s, y, 0.55), 0x3c5a30)); set(east, s, 0.55, 0, g); }
  // On the roof: vents and a small house for the stairs.
  for (const [x, z, w, h] of [[-9, -4, 2.4, 1.9], [-3, -6, 1.2, 0.9], [4, -9, 0.9, 0.7], [-12, 5, 1.4, 1]]) p.push(block(w, h, w * 0.8, x, 7.8 + h / 2, z, 0x9b9a92));
  const [x, z] = WEDGE.into(TIP); return group(piled([{ x, z, parts: brick }], (all) => made(all, 'brick')), piled([{ x, z, parts: p }, ...loose]));
}

// ---- The Sunday market on N 34th Street: a row of tents along either kerb, and the street between them left to those on foot and on bikes.

const MARKET = frame([-92.1, -23.4], 108.3);
/** Lamps and signs of the street that already stand at its kerbs, along the market: on the north side, on the south side. */
const TAKEN = [[15.3, -18.7, 21.3, -4.7, -35.7, 1.6], [32.3, 29.3, -1.7, -35.7, 1.6]], KINDS = ['clothes', 'produce', 'records', 'pots', 'flowers', 'food', 'things', 'pictures'] as const;
const CANVAS = [0xe6e3da, 0xdfdcd2, 0xe9e5dc, 0x2f5f94, 0xe6e3da, 0xa63a2e, 0xe3e0d6, 0x2f6b4c, 0xd8a53c, 0xe6e3da];
/** The road is 3.5 m wide to each side of its middle. The tents begin behind the kerb, so they stand on the pavement as a whole. */
const KERB = 3.5, ROW = 5.1;
interface Tent { side: number; x: number; z: number; kind: (typeof KINDS)[number]; canvas: number; turn: number; tall: number }
const TENTS: Tent[] = sides.flatMap((side, s) => {
  const out: Tent[] = [], r = dice(71 + s);
  for (let z = -43; z < 42; ) { const hit = TAKEN[s].filter((t) => t > z - 0.35 && t < z + 3.35); if (hit.length) { z = Math.max(...hit) + 0.4; continue; } out.push({ side, x: side * (ROW + 0.12 * r()), z: z + 1.5 + 0.1 * (r() - 0.5), kind: KINDS[(out.length * 3 + s * 4 + Math.floor(r() * 2)) % 8], canvas: Math.floor(r() * CANVAS.length), turn: (r() - 0.5) * 0.07, tall: 0.94 + 0.13 * r() }); z += 3.14 + (r() < 0.24 ? 1.5 : 0); }
  return out;
});
/** A folding tent, three metres each way. Everything of the market looks to -z, to the middle of the street. */
function tent(c: number, seed: number): Parts {
  const p: Parts = [], w = 1.45, eave = 2.2, r = dice(seed + 400), metal = 0xb9bcbc;
  // Four sagging sides with an edge that hangs in small waves, legs with feet, and bulbs on a wire along the front.
  for (let i = 0; i < 4; i++) {
    const a: P3 = [-w, eave, -w], b: P3 = [w, eave, -w], d: P3 = [-w * 0.5, eave + 0.36, -w * 0.5], e: P3 = [w * 0.5, eave + 0.36, -w * 0.5], t: P3 = [0, eave + 0.95, 0], roof = new THREE.BufferGeometry(), edge = new THREE.BufferGeometry(), hem = Array.from({ length: 5 }, (_, k): [P3, P3] => { const x = -w + (2 * w * k) / 4; return [[x, eave, -w], [x, eave - 0.24 - 0.03 * (k % 2), -w - 0.02 - 0.03 * r()]]; }), pos: number[] = [];
    roof.setAttribute('position', new THREE.Float32BufferAttribute([b, a, d, b, d, e, e, d, t].flat(), 3)); roof.computeVertexNormals(); for (let k = 1; k < 5; k++) pos.push(...hem[k][0], ...hem[k][1], ...hem[k - 1][1], ...hem[k][0], ...hem[k - 1][1], ...hem[k - 1][0]); edge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); edge.computeVertexNormals();
    p.push(dye(roof, c).rotateY((i * pi) / 2), dye(edge, shade(c, 0.92)).rotateY((i * pi) / 2));
  }
  for (const x of sides) { for (const z of sides) p.push(stick(0.045, eave + 0.1, 0.045, x * w * 0.985, eave / 2 - 0.05, z * w * 0.985, metal), part([2], 0.13, 0.03, 0.13, x * w * 0.985, 0.012, z * w * 0.985, metal)); p.push(tube(0.13, 0.13, 0.26, x * w * 0.86, 0, w * 0.86, 0xd9d6cc)); }
  for (const z of [-w, w]) for (const s of sides) p.push(cord([[s * w, eave - 0.05, z * 0.97], [0, eave - 0.32, z * 0.97]], 0.011, metal));
  const bulbs = Array.from({ length: 7 }, (_, i): P3 => { const x = -1.44 + i * 0.48; return [x, eave - 0.05 - 0.14 * (1 - (x / w) ** 2), -w * 0.78]; }); p.push(cord(bulbs, 0.006, 0x26282a)); for (const [x, y, z] of bulbs.slice(1, 6)) p.push(lit(dye(new THREE.OctahedronGeometry(0.042).translate(x, y - 0.045, z), 0xffe6b8), LAMP));
  return p;
}
/** A table under a cloth that falls in folds almost to the ground. */
function desk(w: number, d: number, x: number, z: number, c: number, h = 0.76): Parts {
  const ring: P2[] = [], n = [w, d, w, d].map((l) => Math.max(2, Math.round(l / 0.2))), way: P2[] = [[1, 0], [0, 1], [-1, 0], [0, -1]]; let [a, b] = [-w / 2, -d / 2];
  n.forEach((m, i) => { for (let k = 0; k < m; k++) { ring.push([a, b]); a += (way[i][0] * (i % 2 ? d : w)) / m; b += (way[i][1] * (i % 2 ? d : w)) / m; } });
  const pos: number[] = [], col: number[] = [], tone = new THREE.Color(c), put = ([u, v]: P2, y: number, k: number) => { pos.push(x + u, y, z + v); col.push(tone.r * k, tone.g * k, tone.b * k); }, low = (i: number): P2 => { const [u, v] = ring[i % ring.length], q = 1 + (i % 2 ? 0.075 : 0.015) / Math.hypot(u, v) ** 0.9; return [u * q, v * q]; };
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], j = i + 1, dark = (k: number) => (k % 2 ? 0.86 : 0.56), foot = 0.05; put(p, h, 1); put(q, h, 1); put(low(j), foot, dark(j)); put(p, h, 1); put(low(j), foot, dark(j)); put(low(i), foot, dark(i)); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return [g, part([2], w, 0.01, d, x, h - 0.004, z, c)];
}
/** One piece of clothing on its hanger, seen from the side: shoulders, a hem, and a little cloth between them. */
const CUT: P2[] = [[0, 0], [0.21, -0.1], [0.23, -1], [-0.23, -1], [-0.21, -0.1]];
function dome(r: number, x: number, y: number, z: number, c: number, long = 1): G {
  const g = new THREE.SphereGeometry(1, 6, 2, 0, tau, 0, pi * 0.55).scale(r * long, r, r).translate(x, y, z); return dye(g, c);
}
interface Stall { wares: Parts; green?: G }
function stall(kind: Tent['kind']): Stall {
  const p: Parts = [], l = new Leaves(kind.length + 90), r = dice(kind.length * 13 + kind.charCodeAt(1)), bright = [0xa63a2e, 0x2f5f94, 0xd8a53c, 0x4c7a4a, 0x7c4a7a, 0xe0d9c6, 0x2b2f38, 0xc7743a, 0x6fa0a8], any = (list: number[]) => list[Math.floor(r() * list.length)], wood = 0x8a6a45; let green = false;
  const sign = (i: number, w = 1.3, y = 1.86, z = -1.53) => { p.push(card(w + 0.07, w * 0.28 + 0.07, 0, y, z + 0.012, 0x3a2f25), label(small(i), w, w * 0.28).translate(0, y, z)); for (const s of sides) p.push(stick(0.012, 0.2, 0.012, s * w * 0.4, y + w * 0.14 + 0.08, z + 0.012, 0x26282a)); };
  if (kind === 'clothes') {
    const base = plate(shape(CUT), 0.05, -0.025, 0xffffff, 1);
    for (const [x, z, turn, n] of [[-0.72, -0.95, 0, 11], [0.98, -0.2, 1, 12]]) {
      const rail: Parts = [crate(1.3, 0.03, 0.03, 0, 1.55, 0, 0x9b9fa0), ...sides.map((s) => stick(0.03, 1.55, 0.03, s * 0.65, 0.78, 0, 0x9b9fa0)), ...sides.map((s) => stick(0.03, 0.03, 0.5, s * 0.65, 0.02, 0, 0x9b9fa0))];
      for (let i = 0; i < n; i++) rail.push(dye(base.clone().scale(1, 0.62 + 0.5 * r(), 0.8 + 0.7 * r()), any(bright)).rotateY(pi / 2 + 0.5 * (r() - 0.5)).translate(-0.57 + (1.14 * i) / (n - 1), 1.5, 0));
      for (const g of rail) p.push(g.rotateY((turn * pi) / 2).translate(x, 0, z));
    }
    p.push(...desk(1.1, 0.6, -0.8, 0.75, 0x5a4a3a)); for (let i = 0; i < 9; i++) p.push(crate(0.3, 0.05, 0.28, 0, 0, 0, any(bright)).rotateY(0.2 * (r() - 0.5)).translate(-1.15 + (i % 3) * 0.35, 0.79 + Math.floor(i / 3) * 0.052, 0.75)); sign(0);
  } else if (kind === 'produce') {
    // Two rows of tilted crates, each full of one kind. A few pieces lie on top, and two crates hold greens.
    for (let i = 0; i < 8; i++) {
      const x = -1.05 + (i % 4) * 0.7, back = Math.floor(i / 4), y = 0.7 + back * 0.24, z = -1.05 + back * 0.5, [c, s, long] = FRUIT[i], q: Parts = [part([0, 1, 4, 5], 0.64, 0.17, 0.47, 0, 0, 0, 0x9a7748), stick(0.66, 0.02, 0.49, 0, 0.075, 0, 0xb08c58)];
      if (i === 1 || i === 6) { green = true; const ways: V[] = []; for (let j = 0; j < 11; j++) ways.push(v3(-0.24 + (j % 4) * 0.16, 0.04, -0.15 + Math.floor(j / 4) * 0.15)); for (const at of ways) { at.applyAxisAngle(v3(1, 0, 0), -0.28).add(v3(x, y, z)); l.twig(at, v3(0, 1, 0), i === 1 ? TWIG : SHOOT, 0.26, new THREE.Color(i === 1 ? 0xa8d060 : 0x6fa84c), 0.95 + 0.3 * r(), { hang: 0, lift: 1 }); } q.push(card(0.6, 0.43, 0, 0, 0, 0x2f4a22).rotateX(pi / 2).translate(0, 0.05, 0)); }
      else {
        const heap = new THREE.PlaneGeometry(0.62, 0.45, 4, 2).rotateX(-pi / 2), at = heap.attributes.position; for (let j = 0; j < at.count; j++) { const u = at.getX(j) / 0.31, v = at.getZ(j) / 0.225; at.setY(j, 0.05 + 0.09 * (1 - u * u) * (1 - v * v) + 0.02 * r()); } heap.computeVertexNormals(); q.push(pasted(heap, heapOf(i)));
        for (let j = 0; j < 3; j++) { const u = (r() - 0.5) * 0.8, v = (r() - 0.5) * 0.8; q.push(dome(s * 0.0046, 0, 0, 0, shade(c, 0.85 + 0.35 * r()), long).rotateY((r() - 0.5) * 1.2).translate(u * 0.31, 0.05 + 0.09 * (1 - u * u) * (1 - v * v), v * 0.225)); }
      }
      for (const g of q) p.push(g.rotateX(-0.28).translate(x, y, z)); p.push(card(0.2, 0.12, 0, 0, 0, 0xefe9d8).rotateX(0.2).translate(x, y - 0.02, z - 0.26));
    }
    p.push(...desk(2.8, 0.95, 0, -0.78, 0x3c5c40, 0.62)); sign(4);
  } else if (kind === 'records') {
    p.push(...desk(2.7, 0.75, 0, -0.95, 0x4a3f52), ...desk(0.75, 1.3, 1, 0.45, 0x4a3f52));
    for (let i = 0; i < 7; i++) { const x = i < 5 ? -1.05 + i * 0.53 : 1, z = i < 5 ? -0.95 : 0.1 + (i - 5) * 0.6; p.push(stick(0.44, 0.24, 0.52, x, 0.88, z, wood)); for (let j = 0; j < 8; j++) { const y = 0.96 + 0.05 * r(), back = z - 0.21 + j * 0.056; p.push((j ? card(0.36, 0.34, 0, 0, 0, any(bright)) : label(art(i), 0.36, 0.34)).rotateX(0.2).translate(x + 0.02 * (r() - 0.5), y, back)); } } sign(1);
  } else if (kind === 'pots') {
    p.push(...desk(2.7, 0.7, 0, -0.98, 0xd9d3c4)); for (const [y, z] of [[1.1, 0.7], [1.5, 0.75]]) p.push(crate(2.4, 0.04, 0.34, 0, y, z, wood)); for (const x of [-1.15, 1.15]) p.push(stick(0.05, 1.6, 0.34, x, 0.76, 0.72, wood));
    // Vases, bowls and mugs, thrown on the wheel.
    const forms: P2[][] = [[[0.05, 0], [0.095, 0.08], [0.1, 0.15], [0.045, 0.25], [0.06, 0.29]], [[0.05, 0], [0.1, 0.04], [0.14, 0.11], [0.13, 0.105]], [[0.05, 0], [0.062, 0.05], [0.058, 0.13], [0.05, 0.125]]], glaze = [0x4a7f8c, 0xb9744a, 0xe3ddcc, 0x31465f, 0x7f9a6a];
    for (let i = 0; i < 15; i++) { const front = i < 8, x = front ? -1.2 + i * 0.34 : -0.95 + ((i - 8) % 4) * 0.6, y = front ? 0.76 : i < 12 ? 1.12 : 1.52, z = front ? -1 + 0.24 * (i % 2) : 0.73, s = 0.9 + 0.35 * r(), form = forms[front ? i % 3 : i % 2]; p.push(lathe(form, any(glaze), 6).scale(s, s, s).translate(x + 0.05 * r(), y, z)); } sign(5);
  } else if (kind === 'flowers') {
    green = true; for (let i = 0; i < 9; i++) { const x = -1.12 + (i % 5) * 0.55 + (i < 5 ? 0 : 0.28), z = i < 5 ? -1.12 : -0.52, y = i < 5 ? 0 : 0.32; p.push(tube(0.12, 0.165, 0.34, x, y, z, 0x8e979a, 8)); l.bunch(x, y + 0.26, z, 0.52, 0.5 + 0.12 * r(), Math.floor(r() * 4), 1.05); }
    p.push(crate(2.6, 0.32, 0.5, 0, 0.16, -0.52, 0x7c5e3c), ...desk(1.6, 0.6, 0.2, 0.7, 0x4a5a48)); for (let i = 0; i < 3; i++) l.bunch(-0.3 + i * 0.5, 0.76, 0.7, 0.36, 0.34, i + 1, 1.05); sign(3);
  } else if (kind === 'food') {
    p.push(...desk(2.7, 0.6, 0, -1.02, 0x9c2f24, 0.95), ...desk(2.2, 0.6, 0, 0.8, 0x8f9697, 0.86), crate(1.1, 0.16, 0.5, -0.4, 0.94, 0.8, 0x33373a), crate(0.5, 0.34, 0.4, 0.75, 1.03, 0.8, 0xb9bcbc), pole(0.17, 0.17, 0.3, -0.7, 1.01, 0.8, 0xb9bcbc, 10), pole(0.02, 0.02, 0.24, -0.7, 1.31, 0.8, 0x33373a, 5));
    for (let i = 0; i < 6; i++) p.push(tube(0.036, 0.03, 0.15, -1.1 + i * 0.11, 0.95, -1.04, any([0xb8322a, 0xd9b23c, 0xe6e3da]), 6), dye(new THREE.ConeGeometry(0.028, 0.05, 6, 1, true).translate(-1.1 + i * 0.11, 1.125, -1.04), 0xe6e3da)); p.push(crate(0.6, 0.02, 0.32, 0.85, 1.2, -0.95, 0xc9ced0), ...sides.map((s) => stick(0.02, 0.26, 0.3, 0.85 + s * 0.29, 1.08, -0.95, 0xc9ced0))); for (let i = 0; i < 6; i++) p.push(dome(0.06, 0.65 + (i % 3) * 0.2, 0.96, -1.03 + Math.floor(i / 3) * 0.16, 0xc48a4a, 1.3));
    p.push(label(SLATE, 0.95, 0.3).rotateX(0.12).translate(-0.12, 1.12, -1.12), block(1, 0.35, 0.02, -0.12, 1.12, -1.1, 0x5b4631)); sign(2, 1.9, 1.84);
  } else if (kind === 'things') {
    // Old things: a chest of drawers, a chair, a mirror, a trunk, lamps, on a rug.
    p.push(crate(0.95, 0.87, 0.48, -0.85, 0.44, 0.2, 0x6b4528), crate(1.01, 0.04, 0.53, -0.85, 0.88, 0.2, 0x7a5232)); for (let i = 0; i < 3; i++) p.push(card(0.85, 0.22, -0.85, 0.2 + i * 0.27, -0.045, 0x7f5634), ...sides.map((s) => dome(0.022, 0, 0, 0, 0xc7a55a).rotateX(-pi / 2).translate(-0.85 + s * 0.24, 0.2 + i * 0.27, -0.047)));
    p.push(crate(0.85, 0.42, 0.5, 0.75, 0.22, -0.95, 0x3f5a4a), stick(0.87, 0.04, 0.52, 0.75, 0.33, -0.95, 0xb08a4a), ...sides.map((s) => stick(0.05, 0.43, 0.515, 0.75 + s * 0.28, 0.22, -0.95, 0xb08a4a)), dye(box(0.6, 0.95, 0.05).rotateX(-0.12).translate(0.95, 0.75, 0.75), 0x9c7a3c), card(0.48, 0.8, 0, 0, 0, 0xa9b9bd).rotateX(-0.12).translate(0.95, 0.75, 0.71));
    for (const x of [0.75, 1.15]) p.push(stick(0.04, 0.3, 0.04, x, 0.15, 0.8, 0x9c7a3c));
    for (const [x, z] of [[-0.18, -0.2], [0.22, -0.2], [-0.18, -0.6], [0.22, -0.6]]) p.push(stick(0.035, z < -0.5 ? 0.45 : 0.95, 0.035, x, z < -0.5 ? 0.22 : 0.47, z, 0x8a4a2c)); p.push(crate(0.46, 0.05, 0.46, 0.02, 0.46, -0.4, 0xa88a55)); for (const y of [0.62, 0.76, 0.9]) p.push(block(0.4, 0.06, 0.02, 0.02, y, -0.2, 0x8a4a2c));
    for (const x of [-1.1, -0.65]) p.push(lathe([[0.08, 0], [0.03, 0.03], [0.055, 0.12], [0.02, 0.26]], 0xb08a4a, 8).translate(x, 0.9, 0.2), lit(tube(0.16, 0.09, 0.2, x, 1.13, 0.2, 0xe9d3a0, 10), 0xc08a4a));
    p.push(pasted(new THREE.PlaneGeometry(2.5, 1.7).rotateX(-pi / 2), RUG).translate(0, 0.022, -0.55)); for (let i = 0; i < 5; i++) p.push(crate(0.2, 0.035, 0.15, 0, 0, 0, any(bright)).rotateY(r()).translate(0.75, 0.45 + i * 0.036, -0.95)); sign(0);
  } else {
    p.push(...desk(2.6, 0.7, 0, -0.98, 0x2f343c)); for (let i = 0; i < 12; i++) { const c = any([0xc7a55a, 0xb9bcbc, 0x6fa0a8, 0xa63a2e]); p.push(i % 3 ? crate(0.17, 0.03 + 0.05 * r(), 0.2, 0, 0, 0, c).rotateY(r()).translate(-1.12 + (i % 6) * 0.45, 0.79, -1.12 + 0.3 * Math.floor(i / 6)) : label(art(i), 0.24, 0.24).rotateX(0.5).translate(-1.12 + (i % 6) * 0.45, 0.88, -1.12 + 0.3 * Math.floor(i / 6))); }
    // A wall of pictures on two posts with feet.
    p.push(crate(2.6, 1.5, 0.04, 0, 1.15, 0.92, 0x3a3d40)); for (const s of sides) p.push(stick(0.06, 1.95, 0.06, s * 1.24, 0.95, 0.97, wood), crate(0.07, 0.05, 0.7, s * 1.24, 0.03, 0.97, wood));
    for (let i = 0; i < 8; i++) { const w = 0.4 + 0.14 * r(), h = 0.4 + 0.16 * r(), x = -0.95 + (i % 4) * 0.63, y = 1.53 - 0.72 * Math.floor(i / 4); p.push(crate(w + 0.06, h + 0.06, 0.03, x, y, 0.89, any([0x20201f, 0xe6e0d0, wood])), label(art(i + 3), w, h).translate(x, y, 0.872)); }
  }
  return { wares: p, green: green ? l.geometry() : undefined };
}
function market() {
  const covers = CANVAS.map((c, i) => whole(lamplit(tent(c, i), 0.34, true))), all = Object.fromEntries(KINDS.map((k) => { const { wares, green } = stall(k); return [k, { wares: whole(lamplit(wares, 0.3)), green }]; })) as Record<Tent['kind'], { wares: G; green?: G }>, pile: Pile = [], garden: Pile = [];
  // On the south side they look north, to -x here, on the north side to +x.
  for (const { side, x, z, kind, canvas, turn, tall } of TENTS) {
    const a = (side * pi) / 2 + turn, { wares, green } = all[kind]; pile.push({ x, z, lie: 1.4, parts: [stamp(covers[canvas].clone().scale(1, tall, 1), x, 0, z, a), stamp(wares, x, 0, z, a)] }); if (green) garden.push({ x, z, lie: 1.4, parts: [stamp(green, x, 0, z, a)] });
  }
  // A folding board at each end.
  for (const [x, z, turn] of [[3.95, -45.6, 0], [-3.95, 45.1, pi]]) { const a: Parts = []; for (const s of sides) for (const g of [block(1.0, 1.15, 0.04, 0, 0, 0, 0x7c5a38), label(s < 0 ? WARES : TODAY, 0.9, s < 0 ? 0.2 : 0.26).translate(0, 0.2, -0.025), label(SLATE, 0.9, 0.42).translate(0, -0.22, -0.024)]) a.push(g.rotateX(0.2).translate(0, 0.6, -0.17).rotateY(s < 0 ? 0 : pi)); pile.push({ x, z, parts: skin(a).map((g) => g.rotateY(turn).translate(x, 0, z)) }); }
  return group(piled(pile), piled(garden, planted));
}
/** On market day no cars drive in: for the traffic a street of the lowest rank is none. */
const quiet = new WeakSet<object>();
function closeStreet(world: World, x: number, z: number) {
  const t = world.tile(x, z)?.data; if (!t || quiet.has(t)) return; quiet.add(t);
  for (const road of t.roads) { const p = road.pts; if (road.rank === 2) for (let i = 3; i < p.length; i += 3) { const dx = p[i] - p[i - 3], dz = p[i + 2] - p[i - 1], k = clamp(((x - p[i - 3]) * dx + (z - p[i - 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(p[i - 3] + dx * k - x, p[i - 1] + dz * k - z) < 1.5) { road.rank = 1; break; } } }
}

// ---- The bank of the canal: broken rock at the foot of the wall, plants that hang over it, benches, lamps, bushes, two willows, and what goes by on the water.

const BANK = frame([-166, -10], 214.5);
/** Along the wall that the game builds here. Third: how high the rock lies above the water. A low edge of the wall stays free, as it is there. */
const EDGE: P3[] = [[-248.79, -58.82, 2.95], [-225.1, -42.81, 2.95], [-197.64, -23.81, 2.95], [-166.59, -3.44, 2.85], [-140.68, 13.88, 2.4], [-123.69, 25.55, 2.1], [-113.69, 26.33, 2.1], [-72.37, 53.69, 0.75]];
/** Benches between the poplars and at the bend, with a view of the water. */
const BENCHES: [x: number, z: number, look: number][] = [[-207, -37, 214], [-196.2, -29.2, 214], [-184.8, -21, 214], [-163, -8.2, 214], [-151, 1.2, 214], [-128, 14.9, 212], [-124.4, 17.5, 212], [-120.8, 19.6, 208]];
const LIGHTS: P2[] = [[-215.6, -46.6], [-193.6, -29.6], [-171.6, -17.2], [-149.8, -3], [-127.6, 10.4], [-103, 31.4]], WILLOWS: [number, number, number, number][] = [[-168.4, -7.8, 8.4, 3.9], [-133.5, 11.9, 9.4, 4.2]];
const BUSHES: [number, number, number, number, number][] = [[-201.2, -28.9, 1.5, 1.6, 0xb9803c], [-190.2, -21.2, 1.4, 1.4, 0x8a9c50], [-174, -10.6, 1.2, 1.2, 0x74964a], [-156.8, 0.9, 1.4, 1.3, 0xb9803c], [-145.4, 7.6, 1.3, 1.2, 0x8a9c50], [-228.2, -49.2, 1.3, 1.5, 0x7f9a4a], [-110.4, 26.2, 0.9, 1, 0xc4924a]];
/** A willow: a forked trunk, five uneven crowns, and from each of them long twigs in bundles, with gaps to see through. */
function willow(h: number, wide: number, seed: number): Parts {
  const l = new Leaves(seed), r = l.r, bark = 0x5c4f3f, wood: Parts = [], green = [new THREE.Color(0x9db052), new THREE.Color(0xb9bd5e), new THREE.Color(0x86a04a)], turn = r() * tau, fork: P3 = [0.12, h * 0.24, -0.08], log = (line: number[][], n = 6) => { const g = limb(line, n, 2, v3(0.3, 0, 1), 0.12); wood.push(dye(g, bark)); };
  log([[0, -0.4, 0, 0.42, 0.4], [0, 0.15, 0, 0.32, 0.3], [0.08, h * 0.13, -0.03, 0.26, 0.25], [...fork, 0.24, 0.24]], 9);
  for (let i = 0; i < 5; i++) {
    const mid = i === 4, a = turn + i * 1.62 + 0.4 * r(), out = mid ? 0.15 * wide : wide * (0.42 + 0.16 * r()), R = wide * (mid ? 0.44 : 0.36 + 0.14 * r()), x = Math.cos(a) * out, z = Math.sin(a) * out, top = h * (mid ? 0.98 : 0.72 + 0.16 * r());
    log([[...fork, 0.2, 0.2], [x * 0.35, h * 0.45, z * 0.35, 0.15, 0.15], [x * 0.8, top - h * 0.2, z * 0.8, 0.1, 0.1], [x, top - 0.25, z, 0.04, 0.04]]);
    l.coat(limb([[x, top - R * 0.95, z, R * 0.2, R * 0.2], [x, top - R * 0.55, z, R * 0.5, R * 0.5], [x, top - R * 0.24, z, R * 0.42, R * 0.42], [x, top - R * 0.08, z, 0.05, 0.05]], 7, 1, v3(1, 0, 0), 0.3), LEAFY, 0.8, 0xa3b45c);
    const tone = green[Math.floor(r() * 3)], count = mid ? 24 : 30;
    for (let j = 0; j < count; j++) {
      // It arches from the middle of the crown over its round edge and hangs down, some almost to the grass and some not even half as far.
      const b = ((j + r()) / count) * tau * 3, q = Math.sqrt(0.05 + 0.95 * r()), c = Math.cos(b), s = Math.sin(b), up = top - 0.35 * r(), low = Math.max(0.55 + 0.9 * r(), top - R * 0.7 * q - h * (0.26 + 0.46 * r())), w = 0.2 + 0.14 * r(), face = b + pi / 2 + (r() - 0.5) * 1.1, u = Math.cos(face) * w, v = Math.sin(face) * w, light = 0.76 + 0.34 * r(), cell = strand(j), cut = [0, 0.1, 0.2, 0.58, 1];
      const at = [0.1, 0.6, 0.96, 1.06, 1.02].map((far, k) => { const reach = q * far, over = up - R * 0.72 * reach * reach; return v3(x + c * reach * R, k < 3 ? over : k < 4 ? (over + low) * 0.5 : low, z + s * reach * R); }), n = [0.15, 0.6, 1.1, 1.5, 1.5].map((k) => v3(c * q * k, 0.8, s * q * k).normalize());
      for (let k = 1; k < 5; k++) { const [p, e] = [at[k - 1], at[k]]; l.face([v3(p.x - u, p.y, p.z - v), v3(p.x + u, p.y, p.z + v), v3(e.x + u, e.y, e.z + v), v3(e.x - u, e.y, e.z - v)], [n[k - 1], n[k - 1], n[k], n[k]], [cell[0], cell[1] + cell[3] * cut[k - 1], cell[2], cell[3] * (cut[k] - cut[k - 1])], tone, [1.1, 1.1, 1, 1].map((m) => m * light * (1.1 - 0.08 * k)), true); }
    }
  }
  return [...wood, l.geometry()];
}
function bench(): G {
  const p: Parts = [], wood = 0x8a6845, iron = 0x33403c;
  for (let i = 0; i < 4; i++) p.push(block(1.9, 0.045, 0.11, 0, 0.45, -0.22 + i * 0.13, i % 2 ? wood : 0x7a5b3b)); for (let i = 0; i < 3; i++) p.push(block(1.9, 0.11, 0.04, 0, 0.6 + i * 0.14, 0.25 + i * 0.035, i % 2 ? wood : 0x7a5b3b));
  for (const x of [-0.8, 0.8]) p.push(block(0.07, 0.6, 0.5, x, 0.14, 0, iron), block(0.07, 0.55, 0.06, x, 0.7, 0.31, iron), block(0.07, 0.05, 0.5, x, 0.64, 0, iron));
  p.push(block(2.4, 0.3, 1.1, 0, -0.12, 0, 0x9d998e)); return whole(p);
}
interface Shore { x: number; z: number; ox: number; oz: number; top: number }
/** The shore in steps of so many metres: where, the way out to the water, and how high the rock lies. */
const shore = (step: number) => EDGE.slice(1).flatMap((to, i): Shore[] => { const from = EDGE[i], long = Math.hypot(to[0] - from[0], to[1] - from[1]), dx = (to[0] - from[0]) / long, dz = (to[1] - from[1]) / long, n = Math.round(long / step); return Array.from({ length: n }, (_, k) => ({ x: from[0] + dx * ((k + 0.5) / n) * long, z: from[1] + dz * ((k + 0.5) / n) * long, ox: -dz, oz: dx, top: from[2] + ((to[2] - from[2]) * (k + 0.5)) / n })); });
function bank() {
  const pile: Pile = [], garden: Pile = [], seat = bench(), r = dice(91), put = (to: Pile, [x, z]: P2, parts: Parts, lie = 0) => { const [u, v] = BANK.into([x, z]); to.push({ x: u, z: v, lie, parts: (to === pile ? skin(parts) : plain(parts)).map((g) => g.translate(u, 0, v)) }); };
  for (const [x, z, look] of BENCHES) put(pile, [x, z], [stamp(seat, 0, 0, 0, -(look - BANK.look) * rad)]);
  for (const at of SPOTS) put(pile, at, spot()); put(pile, STORY, story().map((g) => g.rotateY(-(33 + 180 - BANK.look) * rad)));
  for (const at of LIGHTS) put(pile, at, [pole(0.13, 0.1, 0.5, 0, -0.1, 0, 0x2c3a35, 8), pole(0.06, 0.045, 3.5, 0, 0.3, 0, 0x2c3a35, 8), pole(0.05, 0.2, 0.1, 0, 3.78, 0, 0x2c3a35, 10), lit(pole(0.13, 0.17, 0.36, 0, 3.88, 0, 0xfff0cf, 10), LAMP), pole(0.24, 0.05, 0.16, 0, 4.24, 0, 0x2c3a35, 10)]);
  for (const [x, z, w, h, c] of BUSHES) put(garden, [x, z], [bush(w, h, c, x + z, c === 0xb9803c || c === 0xc4924a ? 0xe0b052 : 0xb4c066)]);
  WILLOWS.forEach(([x, z, h, w], i) => put(garden, [x, z], willow(h, w, 17 + i * 5)));
  // What grows on top of the wall hangs over its edge.
  shore(6.5).forEach(({ x, z, ox, oz }, i) => { if (hash(i, 7) < 0.3) return; const l = new Leaves(i + 500), c = new THREE.Color([0x7f9a4a, 0x94904a, 0x6f8f46][i % 3]), n = v3(...(([u, v]: P2): P3 => { const [a, b] = BANK.into([BANK.mid[0] + u, BANK.mid[1] + v]); return [a, 0.5, b]; })([ox, oz])).normalize(), wide = 1.2 + 1.6 * hash(i, 9); for (let k = 0; k < 13; k++) { const s = (l.r() - 0.5) * wide; const off = 0.85 + 0.5 * l.r(); l.twig(v3(n.x * off - n.z * s, 0.3 + 0.12 * l.r(), n.z * off + n.x * s), n, k % 3 ? TWIG : SPRIG, 0.5 + 0.35 * l.r(), c, 0.75 + 0.4 * l.r(), { hang: 1.6, lift: 0.5 }); } put(garden, [x - ox * 1.2, z - oz * 1.2], [l.geometry()]); });
  // A closed slope of rubble from the wall down into the water, and on it blocks that lie over each other, dark where they are wet.
  const heap: Parts = [], tones = [0x56544c, 0x65625a, 0x4a4a46, 0x716d62], blocks = Array.from({ length: 16 }, (_, i) => pinned(rock(i + 3, shade(tones[i % 4], i < 10 ? 1 : 0.45)), () => spotOf(0))), steps = shore(2.3), rows = [0, 0.28, 0.54, 0.79, 1];
  const on = (e: Shore, t: number, by = 0): P3 => { const off = t * (e.top * 1.15 + 0.7) - 0.1, [a, b] = BANK.into([e.x + e.ox * off - e.oz * by, e.z + e.oz * off + e.ox * by]); return [a, e.top - t * (e.top + 0.5), b]; }, pos: number[] = [], uv: number[] = [], col: number[] = [], rough = (i: number, j: number): P3 => { const [x, y, z] = on(steps[i], j ? clamp(rows[j] + 0.08 * (hash(i, j, 5) - 0.5), 0, 1) : 0); return [x, y + 0.24 * (hash(i, j, 6) - 0.5), z]; };
  for (let i = 1; i < steps.length; i++) for (let j = 1; j < 5; j++) for (const [a, b] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) { const row = j - 1 + b, k = [0.5, 0.48, 0.42, 0.22, 0.1][row]; pos.push(...rough(i - 1 + a, row)); col.push(k, k * 0.97, k * 0.88); uv.push((RUBBLE[0] + 4 + 252 * (a + ((i - 1) % 2))) / SIZE, 1 - (RUBBLE[1] + 4 + 124 * (2 - Math.abs(2 - row))) / SIZE); }
  const slope = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['color', col, 3], ['uv', uv, 2]] as [string, number[], number][]) slope.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); slope.computeVertexNormals(); heap.push(slope);
  for (const [t, size] of [[0.05, 0.75], [0.25, 0.9], [0.46, 0.95], [0.67, 1], [0.87, 0.95]]) for (const e of shore(2.25)) { if (r() < 0.1) continue; const at = t + 0.12 * (r() - 0.5), [x, y, z] = on(e, at, 1.5 * (r() - 0.5)); heap.push(stamp(blocks[at < 0.72 ? Math.floor(r() * 10) : 10 + Math.floor(r() * 6)], x, y, z, r() * 6, size * (0.6 + 0.9 * r() * r() + 0.3 * r()))); }
  // Tufts that found a hold between them.
  const wild = new Leaves(77); shore(5.5).forEach((e, i) => { if (hash(i, 3) < 0.35) return; const [x, y, z] = on(e, 0.08 + 0.5 * hash(i, 4)), c = new THREE.Color([0x8a9c50, 0x9c8f4a, 0x6f8f46][i % 3]); for (let k = 0; k < 6; k++) wild.twig(v3(x + 0.7 * (wild.r() - 0.5), y + 0.35, z + 0.7 * (wild.r() - 0.5)), v3(0, 1, 0), TWIG, 0.5 + 0.35 * wild.r(), c, 0.8 + 0.4 * wild.r(), { hang: 0, lift: 1.1 }); });
  const [wx, wz] = BANK.into([-170, 40]); pile.push({ x: wx, z: wz, parts: heap, wet: true }); garden.push({ x: wx, z: wz, parts: [wild.geometry()], wet: true });
  const own = carried(paint()), many = (g: G, n: number) => { const m = new Many(g, own, n, true, false, undefined, true); m.mesh.userData.lamp = true; return m; };
  const boats = { kayaks: many(kayak(), 4), paddles: many(paddle(), 4), yachts: many(yacht(), 1), tugs: many(tug(), 1), ducks: many(ducks(), 6) }, o = group(piled(pile), piled(garden, planted), ...Object.values(boats).map((m) => m.mesh)); o.userData.boats = boats; return o;
}

// Boats look to -z and float at y = 0.
function kayak(): G {
  const hull = dye(limb([[0, 0.24, -2.45, 0.02, 0.02], [0, 0.17, -1.9, 0.13, 0.09], [0, 0.12, -0.9, 0.26, 0.15], [0, 0.1, 0, 0.3, 0.17], [0, 0.12, 0.9, 0.26, 0.15], [0, 0.17, 1.9, 0.13, 0.09], [0, 0.24, 2.45, 0.02, 0.02]], 8, 2), 0x9c2b26), at = hull.attributes.position, c = hull.attributes.color, pale = new THREE.Color(0xe6e2d6); for (let i = 0; i < at.count; i++) if (at.getY(i) < 0.1) c.setXYZ(i, pale.r, pale.g, pale.b);
  const p: Parts = [hull, dye(new THREE.TorusGeometry(0.29, 0.03, 4, 10).scale(0.8, 1.35, 1).rotateX(pi / 2).translate(0, 0.27, 0.1), 0x1f2224), dye(limb([[0, 0.2, 0.12, 0.17, 0.13], [0, 0.45, 0.1, 0.2, 0.14], [0, 0.72, 0.06, 0.21, 0.13], [0, 0.84, 0.05, 0.08, 0.07]], 8, 1, v3(0, 0, 1)), 0xe07a24), dye(new THREE.SphereGeometry(0.115, 8, 5).scale(0.88, 1.12, 1).translate(0, 0.99, 0.03), 0xc79a7b), dye(new THREE.SphereGeometry(0.125, 8, 2, 0, tau, 0, pi / 2).translate(0, 1.02, 0.03), 0x2f4a6a), block(0.17, 0.015, 0.12, 0, 1.03, -0.13, 0x2f4a6a)];
  for (const s of sides) p.push(pipe([s * 0.2, 0.74, 0.05], [s * 0.36, 0.52, -0.2], 0.048, 0x2f4a6a, 6), pipe([s * 0.36, 0.52, -0.2], [s * 0.33, 0.56, -0.45], 0.038, 0xc79a7b, 6));
  return whole(p);
}
const paddle = () => whole([dye(bar([-0.95, 0, 0], [0.95, 0, 0], 0.016, 0.016, 5), 0x24282a), ...sides.map((s) => dye(limb([[s * 0.9, 0, 0, 0.02, 0.02], [s * 1.02, 0, 0, 0.02, 0.075], [s * 1.25, 0, 0, 0.015, 0.085], [s * 1.36, 0, 0, 0.01, 0.03]], 6, 1), 0xe6e2d6))]);
/** The outline of a boat: half as wide, from bow to stern. */
const deck = (long: number, half: number, blunt = 0): P2[] => { const l: P2[] = []; for (let i = 0; i <= 7; i++) { const k = i / 7; l.push([half * Math.min(1, Math.max(blunt, Math.sin(Math.min(1, k * 1.5) * pi / 2) ** 0.8)) * (k > 0.7 ? 1 - (k - 0.7) * 0.35 : 1), -long / 2 + long * k]); } return [...l, ...l.slice().reverse().map(([x, z]): P2 => [-x, z])].filter(([x], i) => x !== 0 || i < 8); };
const less = (p: P2[], k: number, l: number): P2[] => p.map(([x, z]) => [x * k, z * l]);
function yacht(): G {
  const d = deck(13.4, 2.05), white = 0xe9e7df, glass = 0x28343c, p: Parts = [prism(less(d, 0.62, 0.86), -0.7, 0.35, 0x7c2a24, less(d, 0.88, 0.95)), prism(less(d, 0.88, 0.95), 0.35, 1.5, white, d), prism(less(d, 1.01, 1.002), 1.2, 1.32, 0x1f3352), prism(less(d, 0.94, 0.97), 1.5, 1.54, 0xb08c5c)];
  const house = (w: number, l: number, h: number, y: number, z: number, lean = 0.9) => { p.push(prism(rect(w, l, 0, z), y, y + h, white, rect(w * lean, l * 0.93, 0, z + 0.12)), prism(rect(w * lean + 0.35, l + 0.35, 0, z + 0.2), y + h, y + h + 0.1, white)); for (const s of sides) for (let i = 0; i < 4; i++) p.push(lit(block(0.04, h * 0.44, l * 0.19, s * (w * (0.5 + lean * 0.5) * 0.5 + 0.01), y + h * 0.58, z - l * 0.33 + i * l * 0.22, glass), WINDOW)); p.push(lit(dye(box(w * 0.8, h * 0.46, 0.05).rotateX(0.12).translate(0, y + h * 0.6, z - l * 0.48), glass), WINDOW)); };
  house(3, 6.2, 1.65, 1.5, 0.5); house(2.5, 2.7, 1.35, 3.25, -0.6, 0.86); p.push(pole(0.05, 0.03, 1.7, 0, 4.7, -0.2, white, 6), block(1, 0.06, 0.2, 0, 5.6, -0.2, white), lit(block(0.12, 0.12, 0.12, 0, 6.4, -0.2, 0xfff0cf), LAMP), lit(block(0.1, 0.12, 0.16, 1.5, 3.0, -2.4, 0x37c06a), GREEN), lit(block(0.1, 0.12, 0.16, -1.5, 3.0, -2.4, 0xd2402c), RED));
  const rim = less(d, 0.95, 0.98); rim.forEach(([x, z], i) => { const [u, v] = rim[(i + 1) % rim.length]; if (Math.max(z, v) < 5) p.push(stick(0.035, 0.75, 0.035, x, 1.87, z, 0xb9bcbc), pipe([x, 2.25, z], [u, 2.25, v], 0.018, 0xb9bcbc, 4)); });
  p.push(dye(box(1.2, 0.5, 2).translate(0, 3.6, 2.4), 0xd6d2c6), pole(0.02, 0.02, 1.3, 0, 1.6, 6.3, 0x8a6845, 5)); return whole(p);
}
function tug(): G {
  const d = deck(9.4, 1.75, 0.28), p: Parts = [prism(less(d, 0.7, 0.9), -0.7, 0.2, 0x6e2a22, less(d, 0.92, 0.96)), prism(less(d, 0.92, 0.96), 0.2, 1.25, 0x24483a, d), prism(less(d, 1.03, 1.01), 1.05, 1.25, 0x2a2622), prism(less(d, 0.95, 0.97), 1.25, 1.29, 0x9a7a50), prism(rect(2.1, 3.9, 0, 0.5), 1.29, 2.75, 0xdcd2b4), prism(rect(2.4, 4.3, 0, 0.5), 2.75, 2.85, 0x7a2f25), prism(rect(1.9, 1.9, 0, -0.5), 2.85, 4.35, 0xdcd2b4, rect(1.8, 1.75, 0, -0.5)), prism(rect(2.3, 2.3, 0, -0.5), 4.35, 4.47, 0x7a2f25), pole(0.34, 0.3, 1.7, 0, 2.85, 1.6, 0x24483a, 10), pole(0.31, 0.31, 0.3, 0, 4.2, 1.6, 0x1f2224, 10), pole(0.05, 0.03, 2, 0, 4.4, -0.2, 0x9a7a50, 6), lit(block(0.14, 0.14, 0.14, 0, 6.3, -0.2, 0xfff0cf), LAMP)];
  for (const s of sides) { for (const [y, z, w] of [[2.15, -0.6, 0.55], [2.15, 0.5, 0.55], [2.15, 1.6, 0.55], [3.75, -0.95, 0.6], [3.75, -0.15, 0.6]]) p.push(lit(block(0.05, 0.5, w, s * (y > 3 ? 0.94 : 1.06), y, z, 0x28343c), WINDOW)); for (let i = 0; i < 4; i++) p.push(dye(new THREE.TorusGeometry(0.24, 0.09, 5, 9).rotateY(pi / 2).translate(s * (i ? 1.82 : 1.6), 0.85, -2.2 + i * 1.6), 0x1f2224)); }
  for (const x of [-0.6, 0, 0.6]) p.push(lit(block(0.5, 0.52, 0.05, x, 3.75, -1.42, 0x28343c), WINDOW)); return whole(p);
}
/** A drake and a duck. */
function ducks(): G {
  const p: Parts = [], egg = (x: number, y: number, z: number, w: number, h: number, l: number, c: number) => dye(new THREE.SphereGeometry(1, 6, 4).scale(w, h, l).translate(x, y, z), c);
  for (const [x, z, male] of [[0, 0, 1], [0.7, 0.55, 0]]) p.push(egg(x, 0.07, z, 0.13, 0.12, 0.25, male ? 0xa5a39a : 0x7d6243), egg(x, 0.09, z - 0.14, 0.1, 0.1, 0.12, male ? 0x54301f : 0x8c7050), pole(0.045, 0.04, 0.15, x, 0.13, z - 0.18, male ? 0x1d5a3b : 0x8c7050, 5), egg(x, 0.31, z - 0.2, 0.055, 0.06, 0.075, male ? 0x1d6b43 : 0x84684a), block(0.05, 0.02, 0.09, x, 0.295, z - 0.3, 0xcfa02c));
  return whole(p);
}
/** Closed ways on the water, in the frame of the bank: the kayaks near the shore, the larger boats in the channel. */
const way = (p: P2[]) => { const c = new THREE.CatmullRomCurve3(p.map(BANK.into).map(([x, z]) => v3(x, 0, z)), true, 'centripetal'); return { at: c.getSpacedPoints(400), long: c.getLength() }; };
const PADDLED = way([[-262, -46], [-206, -10], [-150, 27], [-96, 62], [-84, 78], [-104, 80], [-156, 46], [-212, 8], [-262, -26], [-274, -40]]), CHANNEL = way([[-470, -196], [-300, -72], [-180, 14], [-40, 110], [40, 166], [62, 196], [30, 184], [-50, 128], [-190, 32], [-310, -54], [-470, -168], [-500, -194]]);
const FLOCKS: [number, number, number][] = [[-206, -20, 1], [-158, 14, 3], [-112, 40, 4]], crew = Array.from({ length: 6 }, () => ({})), flock = Array.from({ length: 6 }, () => ({}));
function sail(o: THREE.Object3D, time: number, night: number) {
  const { kayaks, paddles, yachts, tugs, ducks: birds } = o.userData.boats as Record<'kayaks' | 'paddles' | 'yachts' | 'tugs' | 'ducks', Many>, level = (o.userData.level as number | undefined) ?? 0;
  for (const m of [kayaks, paddles, yachts, tugs, birds]) m.n = 0;
  const on = ({ at, long }: typeof CHANNEL, gone: number) => { const s = (((gone / long) % 1) + 1) % 1 * 400, i = Math.floor(s), p = at[i], q = at[(i + 1) % 400], n = at[(i + 2) % 400], k = s - i, a = Math.atan2(q.x - p.x, p.z - q.z), b = Math.atan2(n.x - q.x, q.z - n.z) - a; return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, yaw: a + Math.atan2(Math.sin(b), Math.cos(b)) * k }; };
  if (night < 0.5) [0, 5.2, 96, 210].forEach((from, i) => {
    const { x, z, yaw } = on(PADDLED, time * 1.35 + from), side = i === 1 ? 2.2 : 0, beat = time * 3.1 + i * 2, X = x + Math.cos(yaw) * side, Z = z + Math.sin(yaw) * side, y = level - 0.03 + 0.015 * Math.sin(time * 1.7 + i);
    kayaks.follow(kayaks.add(X, y, Z, yaw, 0, 1, 0.03 * Math.sin(beat)), crew[i], yaw); const px = X + Math.sin(yaw) * 0.45, pz = Z - Math.cos(yaw) * 0.45; paddles.follow(paddles.add(px, y + 0.6, pz, yaw + 0.45 * Math.cos(beat), 0, 1, 0.5 * Math.sin(beat)), crew[i], yaw, 1);
  });
  for (const [m, from, v, i] of [[yachts, 330, 2.6, 4], [tugs, 870, 2.2, 5]] as const) { const { x, z, yaw } = on(CHANNEL, time * v + from); m.follow(m.add(x, level + 0.03 * Math.sin(time * 1.1 + i), z, yaw, 0.006 * Math.sin(time * 0.9), 1, 0.012 * Math.sin(time * 0.7 + i)), crew[i], yaw); }
  FLOCKS.forEach(([x, z, s], i) => [0, 1].forEach((j) => { const [u, v] = BANK.into([x, z]), a = s * 2 + j * 2.4 + time * (j ? -0.06 : 0.08), R = 1.8 + j * 2, yaw = j ? Math.atan2(Math.sin(a), Math.cos(a) * 0.7) : Math.atan2(-Math.sin(a), -Math.cos(a) * 0.7), n = i * 2 + j; birds.follow(birds.add(u + Math.cos(a) * R, level - 0.02 + 0.012 * Math.sin(time * 1.6 + n), v + Math.sin(a) * R * 0.7, yaw, -Math.max(0, Math.sin(time * 0.31 + n * 5) - 0.93) * 5), flock[n], yaw); }));
  for (const m of [kayaks, paddles, yachts, tugs, birds]) m.done();
}

// ---- People: who sells, who looks and who strolls by, drawn with everybody else in the city. Nobody rides through them.

/** up: how much higher than the road they stand. */
type Stay = [x: number, z: number, look: number, ways: Doing[], up?: number];
/** Somebody who goes up and down between the tents: how far from the middle, how fast, from where. */
type Stroll = [off: number, speed: number, from: number, way: Doing, rest: Doing];
interface One { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number }
interface Goer { how: Stroll; dress: Dress; act: Act; s: number; dir: number; v: number; yaw: number }
/** A pavement lies so much higher than the road. */
const STEP = 0.13;
const met = new WeakMap<THREE.Object3D, World>();
function folk(o: THREE.Object3D, world: World, mid: P2, stays: Stay[], strolls: Stroll[] = []) {
  if (met.get(o) === world) return; met.set(o, world);
  const mine: World['bystanders'][number] = { x: o.position.x, z: o.position.z, bodies: [] }, all: One[] = [], goers: Goer[] = []; world.bystanders.push(mine);
  mine.show = (dt, { crowd, chill }, me) => {
    mine.bodies.length = 0; mine.x = me.x; mine.z = me.z; if (!crowd.cast.length || !o.visible) return;
    if (!all.length) {
      const fresh = (last: Dress[]) => unlike(last.slice(-4).reverse(), crowd.cast, chill);
      stays.forEach((stay, i) => { const [first] = stay[3], plays = first === 'strum', d = plays ? dress(hash(i, 31), crowd.cast[8], 8, 0) : fresh(all.map((q) => q.dress)), act = new Act(hash(i, 31)); if (plays || first.startsWith('sit')) d.kit &= ~(bit('pack') | bit('purse')); if (plays) d.kit |= bit('guitar'); if (first === 'sell') d.kit |= bit('apron'); act.to(first, hash(i, 32)); all.push({ stay, dress: d, act, next: 3 + 9 * hash(i, 33), look: 0, aim: 0 }); });
      strolls.forEach((how, i) => { const act = new Act(hash(i, 41)), dir = i % 4 < 2 ? 1 : -1; act.to(how[3], hash(i, 42)); goers.push({ how, dress: fresh(goers.map((q) => q.dress)), act, s: how[2], dir, v: how[1], yaw: MARKET.look * rad + (dir > 0 ? pi : 0) }); });
    }
    for (const q of all) {
      const [x, z, look, ways, up = 0] = q.stay, u = o.position.x + x - mid[0], v = o.position.z + z - mid[1], away = Math.hypot(u - me.x, v - me.z); if (away > 100) continue;
      q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(ways[Math.floor(Math.random() * ways.length)]); q.aim = (Math.random() - 0.5) * 1.3; } q.look += clamp((q.aim - q.look) * 3, -2, 2) * Math.min(dt, 0.1);
      if (away < 6) mine.bodies.push(u, v, 0.26); crowd.put(q.dress, q.act, u, world.land(u, v) + 0.06 + up, v, look * rad, away, q.look, HOLDS[q.act.doing] ?? 0);
    }
    for (const q of goers) {
      const [off, speed, , walk, rest] = q.how, step = Math.min(dt, 0.1), at = (s: number, dir: number) => { const [x, z] = MARKET.out([off * dir, s]); return [o.position.x + x - mid[0], o.position.z + z - mid[1]]; };
      // Everybody keeps to one side. At the end they turn around, and they wait for a bike that stands in their way.
      if (Math.abs(q.s) > 45 && q.s * q.dir > 0) q.dir *= -1;
      const [x, z] = at(q.s, q.dir), [fx, fz] = at(q.s + q.dir, q.dir), ahead = (me.x - x) * (fx - x) + (me.z - z) * (fz - z), beside = Math.abs((me.x - x) * (fz - z) - (me.z - z) * (fx - x)), stop = ahead > -0.4 && ahead < 1.9 && beside < 0.95;
      q.v = clamp(stop ? 0 : speed, q.v - 3 * step, q.v + 1.5 * step); q.s += q.v * step * q.dir; const [X, Z] = at(q.s, q.dir), away = Math.hypot(X - me.x, Z - me.z), to = Math.atan2(fx - x, z - fz); if (away > 100) continue;
      q.yaw += clamp(Math.atan2(Math.sin(to - q.yaw), Math.cos(to - q.yaw)) * 5, -2.6, 2.6) * step; q.act.to(q.v > 0.2 ? walk : rest); q.act.step(dt, 0); q.act.step(0, (q.v * step) / crowd.cast[q.dress.who].stride / q.dress.size);
      if (away < 6) mine.bodies.push(X, Z, 0.26); crowd.put(q.dress, q.act, X, world.land(X, Z) + 0.06, Z, q.yaw, away, 0.4 * Math.sin(q.s * 0.35 + off * 9), HOLDS[q.act.doing] ?? 0);
    }
  };
}
const TRADE: Stay[] = TENTS.flatMap(({ side, x, z, kind }, i): Stay[] => {
  const to = MARKET.look + (side > 0 ? -90 : 90), seller: P2 = MARKET.out([x + side * (kind === 'food' ? 0.05 : 0.15), z + (kind === 'food' ? 0.1 : 0.35)]), guest = (d: number, across = 0): P2 => MARKET.out([side * (KERB - 0.42 - across), z + d]), out: Stay[] = [];
  if (i % 5 !== 3) out.push([...seller, to, kind === 'food' ? ['sell'] : ['standL', 'talk', 'folded', 'drink', 'hip'], STEP]);
  if (i % 3 === 0) out.push([...guest(-0.5), to + 180, ['standR', 'talk', 'pockets']], [...guest(0.25, 0.1), to + 170, ['standL', 'read', 'talk']]); else if (i % 3 === 1) out.push([...guest(0.4), to + 188, ['hip', 'standL', 'snap']]); else if (i % 2) out.push([...guest(-0.3, 0.5), to + 100, ['talk', 'standL']], [...guest(0.55, 0.5), to - 80, ['drink', 'standR', 'talk']]);
  return out;
});
/** Pairs and single people, on the right side of the street each way. */
const STROLLS: Stroll[] = Array.from({ length: 16 }, (_, i): Stroll => { const pair = Math.floor(i / 2), side = i % 2, alone = pair % 3 === 2; return [1.05 + (alone ? side * 0.9 : side * 0.68), 0.85 + 0.3 * hash(pair, 51) + (alone ? 0.12 * side : 0), -42 + pair * 11.4 + (alone ? side * 5 : 0), (['stroll', 'walk', 'sip', 'walk', 'stroll'] as Doing[])[i % 5], (['standL', 'pockets', 'drink', 'standR', 'folded'] as Doing[])[i % 5]]; });
const PLAYER = MARKET.out([-2.9, 44.6]);
/** The bearing from one place to another. */
const towards = ([x, z]: P2, [u, v]: P2) => Math.atan2(u - x, z - v) / rad;
const DINO_FOLK: Stay[] = [[...DINO.out([-1.5, -5.75]), 200, ['snap', 'standL', 'hip']], [...DINO.out([1.1, -5.85]), 215, ['standR', 'talk', 'folded']], [...DINO.out([1.85, -5.7]), 235, ['talk', 'standL', 'drink']]];
// They stand on the island, not on the road in front of it.
const SIGN_FOLK: Stay[] = ([[[1.75, 0.35], ['snap', 'standL']], [[1.45, 1.35], ['standR', 'talk', 'hip']], [[-1.7, 0.5], ['standL', 'folded', 'drink']]] as [P2, Doing[]][]).map(([p, ways]): Stay => { const at = POST.out(p); return [...at, towards(at, POST.mid), ways, STEP]; });
const BANK_FOLK: Stay[] = [0, 2, 5, 6].flatMap((i): Stay[] => { const [x, z, look] = BENCHES[i], c = Math.cos(look * rad), s = Math.sin(look * rad), at = (u: number): P2 => [x + u * c + 0.02 * s, z + u * s - 0.02 * c]; return i % 2 ? [[...at(0.35), look, ['sitText', 'sit']]] : [[...at(-0.4), look, ['sitTalk', 'sit']], [...at(0.4), look, ['sitCup', 'sitTalk', 'sit']]]; });

/** The three firs of the survey are the dinosaurs themselves. */
function uproot(world: World, x0: number, z0: number) {
  const t = world.tile(x0 - 207, z0 - 50)?.data; if (!t || t.trees === cleared.get(world)) return;
  const keep = Array.from({ length: t.trees.length / 6 }, (_, i) => i).filter((i) => !FIRS.some(([x, z]) => Math.hypot(t.trees[i * 6] - x0 - x, t.trees[i * 6 + 2] - z0 - z) < 0.8));
  fell(t, keep); cleared.set(world, t.trees);
}
const cleared = new WeakMap<World, Float32Array>();
const evening = (o: THREE.Object3D, night: number, power = 1.6) => shine(o, night, power);
const leg = (x: number, z: number, r = 0.6) => rect(r * 2, r * 2, x, z);
const EAST = wall(CORNERS[2], CORNERS[3]);

export const FREMONT_CENTER: Landmark[] = [
  { name: 'Fremont topiary dinosaurs', ...DINO.at, near: 1500, build: dinosaurs, fit: fitted(), move: (o, _t, night) => evening(o, night, 1.3), visit(o, _t, _n, _x, _z, world) { folk(o, world, DINO.mid, DINO_FOLK); uproot(world, o.position.x - DINO.mid[0], o.position.z - DINO.mid[1]); return false; },
    body: [rect(6.6, 3, -1.4, 0.45), rect(4.4, 0.9, -7.6, 1.2), rect(3.4, 0.6, -11.5, 1.75), rect(3, 1.4, ...YOUNG_AT)] },
  { name: 'Center of the Universe signpost', ...POST.at, near: 900, build: signpost, fit: fitted(0.19), move: (o, _t, night) => evening(o, night, 0.9), visit(o, _t, _n, _x, _z, world) { folk(o, world, POST.mid, SIGN_FOLK); return false; },
    body: [ngon(0.6, 8), ([[152.2, -54.2], [153.7, -54.2], [153.8, -49.9], [152.3, -49.9]] as P2[]).map(POST.into)] },
  { name: 'Fremont Place wedge building', ...WEDGE.at, spots: [[...WEDGE.into([132.7, -99.6]), 6], [...WEDGE.into([124.1, -97.6]), 4]], build: wedge, fit: fitted(0.04), move(o, _t, night) { evening(o, night); flood(o, night, 0xffb070, 0.16, 5); }, body: [CORNERS, ([[16.2, 0], [25.2, 0], [25.2, 2.05], [16.2, 2.05]] as P2[]).map(([s, off]) => EAST.at(s, off))] },
  { name: 'Fremont Sunday Market', ...MARKET.at, near: 1200, frontage: { width: 6, noParking: 47 }, build: market, fit: fitted(0.19), move: (o, _t, night) => evening(o, night, 1.5), visit(o, _t, _n, _x, _z, world) { closeStreet(world, o.position.x, o.position.z); folk(o, world, MARKET.mid, [...TRADE, [...PLAYER, MARKET.look + 20, ['strum']]], STROLLS); return false; },
    body: TENTS.map(({ x, z }) => rect(2.95, 2.95, x, z)) },
  { name: 'Fremont canal bank', ...BANK.at, near: 1500, build: bank, fit: fitted(), move(o, time, night) { evening(o, night); sail(o, time, night); },
    visit(o, _t, _n, _x, _z, world) {
      folk(o, world, BANK.mid, BANK_FOLK); const x = o.position.x - 170 - BANK.mid[0], z = o.position.z + 40 - BANK.mid[1]; if (!world.tile(x, z)) return false;
      const y = world.bed(x, z); if (o.userData.level !== y - o.position.y) { o.userData.level = y - o.position.y; settle(o, () => y, true); } return false;
    }, body: [leg(...BANK.into(STORY), 0.55), ...BENCHES.map(([x, z]) => leg(...BANK.into([x, z]), 0.7)), ...LIGHTS.map((p) => leg(...BANK.into(p), 0.16)), ...WILLOWS.map(([x, z]) => leg(...BANK.into([x, z]), 0.35)), ...BUSHES.map(([x, z, w]) => leg(...BANK.into([x, z]), w * 0.6))] },
];
