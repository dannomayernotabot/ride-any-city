import * as THREE from 'three';
import { clamp, hash } from '../../shared/geo';
import { Act, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import { bit } from '../../scene/wear';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { flood, made, type Made, type P2, type P3 } from '../kit';

// Columbia City: the library of 1915, the former church that is now the arts center, and the old blocks on Rainier Avenue down to the theatre.
// Outlines are from OpenStreetMap, heights were measured in free photographs. Films, shops and posters are invented.
// All plans are in metres east and south of one point on the map.

const HERE: P2 = [47.5597, -122.2867], pi = Math.PI, tau = pi * 2, sides = [-1, 1];
const degrees = (x: number, z: number) => ({ lat: HERE[0] - z / 111195, lon: HERE[1] + x / (111320 * Math.cos((HERE[0] * pi) / 180)) });
/** The same number for the same place, between 0 and 1. */
const luck = (a: number, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return s - Math.floor(s); };
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1) - 0.5) * w);

const WHITE = 0xe9e4d8, IRON = 0x22262a, BLUE = 0x1f5c96, WINE = 0x4d2227, GREEN = 0x1f5546;

// ---- One painted sheet for everything that is written, lit or shown in a window. Plain paint is on it too, so all the trim is one draw. ----

const SIZE = 1024;
type Pen = CanvasRenderingContext2D;
type Cell = [number, number, number, number];
const cells = new Map<string, Cell>();
let sheet: THREE.MeshStandardMaterial | undefined;
const LIGHTS = { warm: '#ffdf9e', white: '#fff6e2', red: '#ff3a22', blue: '#3f8cff', gold: '#ffb02e', dim: '#8d7147' };
function write(p: Pen, words: string, x: number, y: number, size: number, ink: string, most = 1e4, font = 'bold {}px Georgia, serif') {
  p.font = font.replace('{}', String(size)); p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillStyle = ink; p.fillText(words, x, y, most);
}
const PLAIN = 'bold {}px Arial, sans-serif', NARROW = 'bold {}px Arial Narrow, Arial, sans-serif';
function painted(): THREE.MeshStandardMaterial {
  if (sheet) return sheet;
  const paper = document.createElement('canvas'), lamp = document.createElement('canvas'), pen = paper.getContext('2d')!, glow = lamp.getContext('2d')!;
  paper.width = paper.height = SIZE; lamp.width = lamp.height = SIZE / 2; glow.fillRect(0, 0, SIZE, SIZE);
  type Draw = (p: Pen, w: number, h: number) => void;
  const list: { name: string; w: number; h: number; shine: number; draw: Draw; dark: number; day?: Draw }[] = [];
  /** shine: how much of its own light it has at night; below zero: paint that takes up so much of the light of the lamps. dark: how much darker it is by day, as rooms behind glass are. day: what is seen by day instead. */
  const cell = (name: string, w: number, h: number, shine: number, draw: Draw, dark = 0, day?: Draw) => list.push({ name, w, h, shine, draw, dark, day }), LIT = -1;
  /** Puts them on the sheet, the tall ones first, each as high up as it fits. */
  const place = () => {
    const low = new Array<number>(SIZE / 4).fill(0);
    for (const { name, w, h, shine, draw, dark, day } of list.sort((a, b) => b.h - a.h || b.w - a.w)) {
      const n = Math.ceil((w + 2) / 4); let x = 0, y = Infinity;
      for (let i = 0; i * 4 + w <= SIZE; i++) { let t = 0; for (let k = i; k < i + n && k < low.length; k++) t = Math.max(t, low[k]); if (t < y) { y = t; x = i * 4; } }
      if (y + h > SIZE) throw new Error(`No room for ${name}`);
      low.fill(Math.ceil((y + h + 2) / 2) * 2, x / 4, x / 4 + n);
      const put = (d: Draw) => { pen.save(); pen.beginPath(); pen.rect(x, y, w, h); pen.clip(); pen.translate(x, y); d(pen, w, h); pen.restore(); }; put(draw);
      if (shine > 0) { glow.globalAlpha = shine; glow.drawImage(paper, x, y, w, h, x / 2, y / 2, w / 2, h / 2); } else if (shine < 0) { glow.globalAlpha = -shine; glow.fillStyle = '#4a3a24'; glow.fillRect(x / 2, y / 2, w / 2, h / 2); glow.globalAlpha = 1; glow.globalCompositeOperation = 'multiply'; glow.drawImage(paper, x, y, w, h, x / 2, y / 2, w / 2, h / 2); glow.globalCompositeOperation = 'source-over'; }
      if (day) put(day); if (dark) { pen.fillStyle = `rgba(16,20,24,${dark})`; pen.fillRect(x, y, w, h); }
      const e = name in LIGHTS || name === 'even' || name === 'mint' ? 7 : name === 'laid' || name === 'slates' ? 20 : name === 'stones' ? 16 : 1; cells.set(name, [(x + e) / SIZE, 1 - (y + h - e) / SIZE, (x + w - e) / SIZE, 1 - (y + e) / SIZE]);
    }
  };
  const fill = (p: Pen, c: string, a = 0, b = 0, w = SIZE, h = SIZE) => { p.fillStyle = c; p.fillRect(a, b, w, h); };
  const spots = (p: Pen, w: number, h: number, n: number, r: number, dark: string, light: string) => { for (let i = 0; i < n; i++) { p.fillStyle = i % 2 ? dark : light; p.beginPath(); p.arc(luck(i, 1) * w, luck(i, 2) * h, r * (0.4 + luck(i, 3)), 0, 7); p.fill(); } };
  // Paint that has seen some rain, and the gravel of flat roofs.
  const paint = (p: Pen, w: number, h: number) => { fill(p, '#f1f0ee'); spots(p, w, h, 90, 26, 'rgba(120,115,105,.035)', 'rgba(255,255,255,.05)'); for (let i = 0; i < 26; i++) fill(p, 'rgba(90,85,75,.05)', luck(i, 4) * w, luck(i, 5) * h, 1.5, 20 + 50 * luck(i, 6)); };
  cell('plain', 128, 160, 0, paint);
  cell('pale', 128, 160, LIT, paint); cell('even', 24, 24, LIT, (p) => fill(p, '#f4f3f1')); cell('mint', 24, 24, LIT * 0.8, (p) => fill(p, '#9cb494'));
  // Brick under many coats of white paint, and slates: the middle 120 dots are 2.4 metres and go on without a seam on all sides.
  const courses = (n: number, m: number, one: (x: number, y: number, k: number) => void) => { for (let j = -n; j < 2 * n; j++) for (let i = -m; i < 2 * m; i++) one(20 + ((i + (Math.abs(j) % 2) * 0.5) * 120) / m, 20 + (j * 120) / n, luck((i + m) % m, (j + n) % n)); };
  cell('laid', 160, 160, LIT, (p) => { fill(p, '#efeeea'); courses(24, 10, (x, y, k) => { fill(p, k > 0.5 ? 'rgba(120,112,100,.06)' : 'rgba(255,255,255,.14)', x + 1, y + 1, 11, 4); fill(p, 'rgba(110,104,94,.24)', x, y, 0.9, 5); fill(p, 'rgba(110,104,94,.3)', x, y, 12, 0.9); }); });
  cell('slates', 160, 160, 0, (p) => { fill(p, '#dcdcd8'); courses(12, 10, (x, y, k) => { fill(p, `rgba(${k > 0.85 ? '96,104,70' : k > 0.4 ? '80,84,88' : '255,255,255'},${0.1 + 0.25 * luck(k, 3)})`, x, y, 12, 10); fill(p, 'rgba(40,42,44,.5)', x, y + 9, 12, 1.1); fill(p, 'rgba(40,42,44,.38)', x, y, 0.9, 10); }); });
  // Cut stone in low courses of uneven height, 2.4 metres wide and high.
  cell('stones', 232, 232, LIT, (p) => {
    fill(p, '#a5a29b'); for (const du of [-200, 0, 200]) for (const dv of [-200, 0, 200]) { let y = 16 + dv; [26, 20, 30, 22, 26, 34, 20, 22].forEach((h, j) => {
      const parts = Array.from({ length: 4 + Math.round(luck(j, 52)) }, (_, i) => 0.55 + luck(j, 53 + i)), all = parts.reduce((a, b) => a + b); let x = 16 + du + 40 * luck(j, 51);
      parts.forEach((q, i) => { const w = (q / all) * 200, k = luck(j * 7 + i, 57), g = 212 + Math.round(34 * k), b = g - 5 - Math.round(5 * luck(i, j + 58)); fill(p, `rgb(${g},${g - 2},${b})`, x + 0.9, y + 0.9, w - 1.8, h - 1.8); fill(p, 'rgba(255,255,255,.22)', x + 0.9, y + 0.9, w - 1.8, 1.6); fill(p, 'rgba(70,66,60,.2)', x + 0.9, y + h - 2.8, w - 1.8, 1.9); for (let m = 0; m < 5; m++) fill(p, m % 2 ? 'rgba(90,86,80,.09)' : 'rgba(255,255,255,.13)', x + 3 + (w - 14) * luck(m, i + j * 3), y + 3 + (h - 9) * luck(m + 5, i + j * 3), 5 + 6 * luck(m, 9), 2.5); x += w; }); y += h; }); }
  });
  // Bricks set on end around an arch: outwards to the right, along the arch upwards.
  cell('voussoir', 60, 48, LIT * 0.85, (p) => { fill(p, '#ddd0c0'); for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { const k = 178 + Math.round(60 * luck(i, j + 61)); fill(p, `rgb(${k},${Math.round(k * 0.84)},${Math.round(k * 0.76)})`, i * 20 + 0.8, j * 12 + 1, 18.4, 10); } });
  cell('gravel', 160, 160, 0, (p, w, h) => { fill(p, '#c9c6c0'); spots(p, w, h, 700, 2.2, 'rgba(60,58,55,.36)', 'rgba(255,255,255,.36)'); spots(p, w, h, 12, 30, 'rgba(60,58,55,.08)', 'rgba(70,66,60,.07)'); });
  cell('bricks', 128, 96, LIT, (p) => { fill(p, '#a89b8c'); for (let j = 0; j < 12; j++) for (let i = -1; i < 7; i++) fill(p, ['#7a4a3a', '#875443', '#6b3f33', '#8f5d4b'][Math.floor(luck(i, j) * 4)], i * 21 + (j % 2) * 10.5, j * 8 + 1, 19.5, 6.6); });
  cell('tiles', 64, 64, 0, (p) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) fill(p, (i + j) % 2 ? '#1c3a38' : luck(i, j) > 0.5 ? '#2f6e66' : '#275f59', i * 16, j * 16, 15, 15); });
  Object.entries(LIGHTS).forEach(([n, c]) => cell(n, 24, 32, n === 'dim' ? 0.08 : 1, (p) => fill(p, c)));
  cell('open', 88, 44, 0.95, (p, w, h) => { fill(p, '#15110f'); p.strokeStyle = '#4f8dff'; p.lineWidth = 3; p.beginPath(); p.ellipse(w / 2, h / 2, 40, 18, 0, 0, 7); p.stroke(); write(p, 'OPEN', w / 2, h / 2 + 1, 23, '#ff4a2e', 60, PLAIN); });
  // The face of the street clock. Its hands are real ones.
  cell('clock', 180, 180, 0.62, (p, w) => {
    const r = w / 2; p.translate(r, r); p.fillStyle = '#e6e3d8'; p.beginPath(); p.arc(0, 0, r, 0, 7); p.fill(); p.strokeStyle = '#b9b4a4'; p.lineWidth = 2; p.beginPath(); p.arc(0, 0, r - 5, 0, 7); p.stroke();
    ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => { p.save(); p.rotate((i * pi) / 6); write(p, n, 0, -r + 23, 19, '#2a2724', 30); p.restore(); });
    for (let i = 0; i < 60; i++) { p.save(); p.rotate((i * pi) / 30); fill(p, '#2a2724', -1, -r + 5, 2, i % 5 ? 4 : 7); p.restore(); }
    write(p, 'COLUMBIA', 0, -26, 13, '#a07c3c'); write(p, 'CITY', 0, -12, 13, '#a07c3c'); write(p, 'Landmark', 0, 17, 12, '#a07c3c'); write(p, 'District', 0, 31, 12, '#a07c3c');
  });
  // Rooms behind the shop windows: a back wall with shelves, a counter, lamps, and the street as a pale shine on the glass.
  /** Somebody in a room, s dots to the metre: whoever stands farther back is smaller, but all eyes are about as high as one's own. */
  const figure = (p: Pen, x: number, s: number, seed: number, eye: number) => {
    const of = (list: string[], k: number) => list[Math.floor(luck(seed, k) * list.length)], tall = 0.92 + 0.13 * luck(seed, 1), side = luck(seed, 2) > 0.5 ? 1 : -1, ground = eye + 1.6 * s, skin = of(['#dcae8a', '#b98058', '#8a5a3c', '#63402e'], 3), coat = of(['#2f4257', '#6d2f2a', '#4d5a3a', '#8a7450', '#2c2c32', '#6f7d86', '#9a5530'], 4), legs = of(['#20242c', '#2f3a4d', '#3a2f28'], 5), hair = of(['#1d1613', '#3a2417', '#6b4a2a', '#8d8a85'], 6), ways = luck(seed, 7);
    const line = (c: string, wide: number, pts: P2[]) => { p.strokeStyle = c; p.lineWidth = wide * s; p.lineCap = p.lineJoin = 'round'; p.beginPath(); for (const [u, v] of pts) p.lineTo(x + side * u * s, ground - v * tall * s); p.stroke(); };
    line(legs, 0.16, [[-0.09, 0.86], [-0.11, 0.05]]); line(legs, 0.16, [[0.09, 0.86], [0.13, 0.05]]); line(coat, 0.1, [[-0.24, 1.36], [-0.3, 1.1], [-0.25, 0.84]]);
    p.fillStyle = coat; p.beginPath(); for (const [u, v] of [[-0.2, 0.78], [-0.17, 1.05], [-0.25, 1.38], [-0.1, 1.47], [0.1, 1.47], [0.25, 1.38], [0.17, 1.05], [0.2, 0.78]]) p.lineTo(x + side * u * s, ground - v * tall * s); p.fill();
    line(coat, 0.1, ways < 0.4 ? [[0.24, 1.36], [0.31, 1.12], [0.12, 1.16]] : ways < 0.7 ? [[0.24, 1.36], [0.44, 1.24], [0.6, 1.36]] : [[0.24, 1.36], [0.29, 1.1], [0.26, 0.84]]); line(skin, 0.1, [[0.01, 1.46], [0.02, 1.56]]);
    const head = (c: string, u: number, v: number, a: number, b: number) => { p.fillStyle = c; p.beginPath(); p.ellipse(x + side * u * s, ground - v * tall * s, a * s, b * s, 0, 0, 7); p.fill(); }; if (ways > 0.55) head(hair, -0.03, 1.57, 0.12, 0.17); head(skin, 0.025, 1.62, 0.09, 0.125); head(hair, -0.01, 1.7, 0.105, 0.075);
  };
  /** folk: who is there, as a part of the width, how large, and which one. Those of less than 44 dots stand behind the counter. */
  const room = (seed: number, back: string, low: string, goods: string[], globes: boolean, folk: P3[]) => (p: Pen, w: number, h: number) => {
    const g = p.createLinearGradient(0, 0, 0, h), eye = h * 0.47; g.addColorStop(0, back); g.addColorStop(1, low); p.fillStyle = g; p.fillRect(0, 0, w, h); fill(p, 'rgba(20,14,10,.5)', 0, 0, w, h * 0.16);
    for (let s = 0; s < 3; s++) { const u = h * (0.34 + s * 0.16); for (let i = 0; i < 26; i++) if (luck(i, s + seed) > 0.22) fill(p, goods[Math.floor(luck(i + 9, s + seed) * goods.length)], w * (0.05 + (i / 26) * 0.56), u - 4 - 10 * luck(i, s + seed + 4), w / 40, 14); fill(p, 'rgba(45,26,14,.9)', w * 0.04, u, w * 0.6, 3); }
    for (const [u, s, n] of folk) if (s < 44) figure(p, w * u, s, n, eye);
    fill(p, 'rgba(38,22,14,.95)', w * 0.3, h * 0.72, w * 0.62, h * 0.28); fill(p, '#b98a55', w * 0.29, h * 0.7, w * 0.64, 4); for (let i = 0; i < 9; i++) fill(p, goods[i % goods.length], w * (0.34 + i * 0.062), h * 0.7 - 6 - 6 * luck(i, seed), 9, 6 + 6 * luck(i, seed));
    for (let i = 0; i < 4; i++) { const u = w * (0.16 + i * 0.23), v = h * (0.2 + 0.05 * luck(i, seed)); fill(p, '#2a2018', u - 0.7, 0, 1.4, v); p.fillStyle = '#fff1c6'; p.beginPath(); if (globes) p.arc(u, v, 7.5, 0, 7); else { p.moveTo(u - 11, v + 6); p.lineTo(u, v - 5); p.lineTo(u + 11, v + 6); } p.fill(); const k = p.createRadialGradient(u, v, 2, u, v, 34); k.addColorStop(0, 'rgba(255,225,150,.55)'); k.addColorStop(1, 'rgba(255,225,150,0)'); p.fillStyle = k; p.fillRect(u - 34, v - 34, 68, 68); }
    for (const [u, s, n] of folk) if (s >= 44) figure(p, w * u, s, n, eye);
    p.fillStyle = 'rgba(200,215,225,.13)'; for (const u of [0.08, 0.52]) { p.beginPath(); p.moveTo(w * u, h); p.lineTo(w * (u + 0.2), 0); p.lineTo(w * (u + 0.33), 0); p.lineTo(w * (u + 0.13), h); p.fill(); }
  };
  cell('cafe', 250, 130, 0.62, room(1, '#7a4a26', '#b9824a', ['#e9ddc4', '#c9a25e', '#7e3b22', '#4e6b52'], true, [[0.44, 40, 3], [0.79, 41, 8], [0.12, 54, 12], [0.27, 49, 17]]), 0.72);
  cell('bakery', 250, 130, 0.62, room(5, '#a45327', '#d0a066', ['#d9a14f', '#b87431', '#f0d9a8', '#8a4c22'], true, [[0.62, 41, 21], [0.93, 55, 26]]), 0.72);
  cell('books', 250, 130, 0.55, room(9, '#5d4732', '#8c7250', ['#8f2f28', '#2f5a7c', '#c9a23f', '#3f6e4c', '#d8cdb4', '#5a3a6a'], false, [[0.2, 46, 33], [0.7, 40, 35]]), 0.72);
  cell('market', 250, 130, 0.55, room(13, '#55695a', '#8f9a76', ['#c1392b', '#e2a02f', '#5d8f3c', '#d9d2bf', '#8d4a86'], false, [[0.52, 39, 41], [0.84, 57, 44], [0.08, 45, 47]]), 0.72);
  cell('bar', 250, 130, 0.6, room(17, '#4a1d1c', '#7d4028', ['#c98a2f', '#3f6e4c', '#8f2f28', '#d8cdb4', '#5a3018'], true, [[0.36, 40, 52], [0.58, 42, 55], [0.75, 47, 58], [0.1, 52, 61], [0.21, 50, 64]]), 0.72);
  // What is seen behind the other windows at night: a lamp, a blind that is down, curtains, a shelf, a hall, the ceiling of a shop, or nothing.
  const warm = (p: Pen, w: number, h: number, a = '#d9a05c', b = '#8a5529') => { const g = p.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); p.fillStyle = g; p.fillRect(0, 0, w, h); };
  const halo = (p: Pen, x: number, y: number, r: number, k = 0.8) => { const g = p.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, `rgba(255,240,200,${k})`); g.addColorStop(1, 'rgba(255,225,150,0)'); p.fillStyle = g; p.fillRect(x - r, y - r, r * 2, r * 2); };
  const cloth = (p: Pen, x: number, w: number, h: number, k: number) => { for (let i = 0; i < w; i++) { const v = Math.sin(i * 0.9 + k) * 0.5 + 0.5; fill(p, `rgb(${Math.round(150 + 60 * v)},${Math.round(98 + 48 * v)},${Math.round(56 + 34 * v)})`, x + i, 0, 1.2, h); } };
  const shade = (p: Pen, x: number, y: number) => { p.fillStyle = '#fff3cf'; p.beginPath(); p.moveTo(x - 9, y + 9); p.lineTo(x - 4, y); p.lineTo(x + 4, y); p.lineTo(x + 9, y + 9); p.fill(); }, books = (p: Pen, x: number, y: number, n: number, seed: number) => { for (let i = 0; i < n; i++) fill(p, ['#8f2f28', '#2f5a7c', '#c9a23f', '#3f6e4c', '#d8cdb4', '#6b4a2a'][Math.floor(luck(i, seed) * 6)], x + i * 3.2, y + 3 * luck(i, seed + 4), 2.6, 12); fill(p, '#4a2c18', x - 2, y + 12, n * 3.2 + 3, 2); };
  cell('lit0', 64, 96, 0.72, (p, w, h) => { warm(p, w, h); fill(p, '#6e4020', 38, 34, 15, 19); fill(p, '#c9b48a', 40, 36, 11, 15); fill(p, '#4d2c18', 0, 80, w, 16); halo(p, 25, 26, 30); fill(p, '#3a2416', 24.5, 0, 1, 20); shade(p, 25, 19); cloth(p, 0, 9, h, 1); cloth(p, 55, 9, h, 3); });
  cell('lit1', 64, 96, 0.6, (p, w, h) => { warm(p, w, h, '#dcb47a', '#b98950'); halo(p, 40, 40, 44, 0.45); for (let y = 2; y < h; y += 4) fill(p, 'rgba(80,48,22,.22)', 0, y, w, 1); });
  cell('lit2', 64, 96, 0.62, (p, w, h) => { cloth(p, 0, w, h, 0); halo(p, 30, 46, 46, 0.35); fill(p, 'rgba(255,232,180,.7)', 31, 0, 2.2, h); });
  cell('lit3', 64, 96, 0.72, (p, w, h) => { warm(p, w, h, '#c98f50', '#7a4824'); for (let r = 0; r < 4; r++) books(p, 35, 22 + r * 14, 9, r + 71); halo(p, 14, 40, 30); shade(p, 14, 36); fill(p, '#3a2416', 13.4, 45, 1.4, 51); });
  cell('hall', 96, 128, 0.72, (p, w, h) => { warm(p, w, h, '#e6bc80', '#a06c3a'); for (let r = 0; r < 3; r++) books(p, 4, 84 + r * 15, 28, r + 81); for (const x of [26, 70]) { fill(p, '#4a2c18', x - 0.6, 0, 1.2, 46); halo(p, x, 52, 34); p.fillStyle = '#fff6dc'; p.beginPath(); p.arc(x, 52, 7, 0, 7); p.fill(); } });
  cell('strip', 40, 32, 0.6, (p, w, h) => warm(p, w, h, '#a8713c', '#dda864'));
  cell('unlit', 24, 32, 0, (p, w, h) => warm(p, w, h, '#26303a', '#12171c'));
  // The boards of the cinema, white with black letters on rails.
  const board = (lines: string[]) => (p: Pen, w: number, h: number) => { fill(p, '#f3efe2'); for (let i = 1; i < 9; i++) fill(p, '#cbc5b4', 0, (i * h) / 9, w, 1.4); lines.forEach((l, i) => write(p, l, w / 2, ((i + 0.55) * h) / 3, 25, i ? '#1a1714' : '#a32018', w * 0.92, NARROW)); };
  cell('board0', 300, 88, 0.9, board(['THE LAST FERRY HOME', '2.15   4.40   7.10   9.30', 'MOON OVER MOUNT BAKER  7.00']));
  cell('board1', 210, 88, 0.9, board(['MATINEE EVERY DAY', 'CROWS IN THE RAIN', '3.00   5.20   8.00']));
  cell('cinema', 60, 330, 0.95, (p, w, h) => { fill(p, '#4a1018'); p.strokeStyle = '#ffb02e'; p.lineWidth = 3; p.beginPath(); p.moveTo(6, h - 5); p.lineTo(6, 34); p.arc(w / 2, 34, w / 2 - 6, pi, 0); p.lineTo(w - 6, h - 5); p.closePath(); p.stroke(); [...'CINEMA'].forEach((l, i) => { write(p, l, w / 2, 58 + i * 47, 42, '#ff3b26', 34, PLAIN); write(p, l, w / 2, 58 + i * 47, 38, '#ff9c78', 27, PLAIN); }); });
  cell('canopy', 420, 34, 0.75, (p, w, h) => { fill(p, '#1f5c96'); write(p, 'A R K   L O D G E   C I N E M A S', w / 2, h / 2 + 1, 23, '#fdf8ea', w * 0.9, PLAIN); });
  cell('lodge', 780, 50, LIT, (p, w, h) => { fill(p, '#e9e8e4'); const t = '•  A R K  •  L O D G E  •  1 2 6  •  F  •  &  •  A  •  M  •'; write(p, t, w / 2, h / 2 + 1, 33, '#0b34a4', w * 0.8); p.strokeStyle = '#0b34a4'; p.lineWidth = 2.4; p.strokeText(t, w / 2, h / 2 + 1, w * 0.8); });
  cell('public', 400, 42, LIT, (p, w, h) => { fill(p, '#f1f0ee'); write(p, 'SEATTLE  PVBLIC  LIBRARY', w / 2, h / 2 + 2, 27, '#3c3532', w * 0.8, '{}px Georgia, serif'); p.fillStyle = '#7d3a30'; for (const u of [17, w - 17]) { p.beginPath(); p.arc(u, h / 2, 8, 0, 7); p.fill(); } });
  cell('branch', 170, 62, LIT, (p, w) => { fill(p, '#f1f0ee'); write(p, 'C O L V M B I A', w / 2, 20, 18, '#4a4540', w * 0.8, '{}px Georgia, serif'); write(p, 'B R A N C H', w / 2, 43, 18, '#4a4540', w * 0.62, '{}px Georgia, serif'); });
  // The board with flowers at the corner of the park.
  cell('district', 300, 104, 0.12, (p, w, h) => { fill(p, '#2b2523'); p.strokeStyle = '#a8702f'; p.lineWidth = 4; p.strokeRect(5, 5, w - 10, h - 10); write(p, 'Columbia City', w / 2, 42, 37, '#d49a3e', w * 0.84); write(p, 'Landmark District', w / 2, 75, 23, '#d49a3e', w * 0.7); });
  cell('arts', 330, 40, 0.3, (p, w, h) => { fill(p, '#26231f'); write(p, 'RAINIER ARTS CENTER', w / 2, h / 2 + 2, 24, '#efe3c4', w * 0.9); });
  // Doors, two leaves each: oak with panes, and dark ones with one large pane. By day the glass is dark, at night there is light behind it.
  const doors = (wood: string, edge: string, rows: number, above: string, below: string) => (p: Pen, w: number, h: number) => {
    const top = h * 0.07, end = rows > 1 ? h * 0.62 : h * 0.82, n = rows > 1 ? 2 : 1, pane = p.createLinearGradient(0, top, w * 0.3, end); pane.addColorStop(0, above); pane.addColorStop(1, below); fill(p, edge);
    for (const u of [3, w / 2 + 1]) {
      const b = w / 2 - 4, c = (b - 18) / n, d = (end - top) / rows; fill(p, wood, u, 3, b, h - 3); fill(p, edge, u + 7, top - 2, b - 14, end - top + 4); p.fillStyle = pane; for (let r = 0; r < rows; r++) for (let q = 0; q < n; q++) p.fillRect(u + 9 + q * c, top + r * d, c - 2, d - 2);
      if (rows > 1) { fill(p, edge, u + 7, h * 0.68, b - 14, h * 0.24); fill(p, wood, u + 9, h * 0.69, b - 18, h * 0.22); } fill(p, '#d2b06a', u < 9 ? u + b - 5 : u + 2, h * 0.5, 3, 16);
    }
  };
  for (const [n, wood, edge, rows, a, b] of [['oak', '#7a4a26', '#4c2b16', 3, '#5a6264', '#25282a'], ['dark', '#3a2320', '#1f1312', 1, '#454f55', '#1c2023'], ['door-white', '#ece8dd', '#b9b3a4', 4, '#737d80', '#3f4647'], ['door-gold', '#a06a2c', '#6a4018', 2, '#4d565a', '#23272a']] as [string, string, string, number, string, string][]) cell(n, 100, 150, 0.62, doors(...(n === 'door-white' ? ['#775e3a', '#4a3b25'] : ['#2a1c12', '#120c08']) as [string, string], rows, '#ffd894', '#b07a40'), 0, doors(wood, edge, rows, a, b));
  for (const [n, words, ground, ink, font] of [['s-coffee', 'COFFEE', '#2b2320', '#f2dfb8', PLAIN], ['s-ice', 'ICE CREAM', '#a33a55', '#fbeedd', PLAIN], ['s-books', 'BOOKS', '#1e3a4a', '#f0dfae', undefined], ['s-bakery', 'BAKERY', '#7a1f1c', '#f7e8c6', undefined], ['s-flowers', 'FLOWERS', '#1f5546', '#f2ecd8', undefined], ['s-market', 'MARKET', '#a8201c', '#fff1d6', PLAIN], ['s-records', 'RECORDS', '#1c1a1c', '#ffb02e', NARROW], ['s-toys', 'TOYS', '#e0a52c', '#2a2320', PLAIN], ['s-italian', 'ITALIAN', '#1b5936', '#f1efe6', PLAIN], ['s-pizzeria', 'PIZZERIA', '#1b5936', '#f1efe6', PLAIN]] as [string, string, string, string, string?][]) cell(n, 150, 36, 0.45, (p, w, h) => { fill(p, ground); write(p, words, w / 2, h / 2 + 2, 25, ink, w * 0.86, font); });
  cell('s-theatre', 300, 38, 0.5, (p, w, h) => { fill(p, '#4e0f24'); write(p, 'Columbia City Theatre', w / 2, h / 2 + 1, 26, '#f6f1ea', w * 0.92, PLAIN); });
  cell('s-pizza', 420, 44, 0.4, (p, w, h) => { fill(p, '#1f5638'); fill(p, '#ece8da', 7, 5, w - 14, h - 10); write(p, 'W O O D   F I R E D   P I Z Z A', w / 2, h / 2 + 1, 24, '#97180f', w * 0.84, PLAIN); });
  for (let n = 0; n < 5; n++) cell(`poster${n}`, 64, 92, 0.35, (p, w) => {
    const [a, b, c] = [['#1d3b57', '#f0b545', '#e9e2cc'], ['#b5392c', '#f4dcae', '#2a1d1c'], ['#e0c270', '#2c4a46', '#7e2b22'], ['#35264d', '#e48a72', '#f3e9d2'], ['#e8e1d0', '#2f6a78', '#c1472f']][n]; fill(p, a);
    p.fillStyle = b; if (n % 3 === 0) { p.beginPath(); p.arc(w * 0.6, 32, 17, 0, 7); p.fill(); fill(p, c, 0, 52, w, 5); } else if (n % 3 === 1) for (let k = 0; k < 5; k++) fill(p, k % 2 ? b : c, 8 + k * 10, 56 - k * 9, 7, k * 9 + 6); else { p.beginPath(); p.moveTo(6, 58); p.lineTo(32, 12); p.lineTo(58, 58); p.fill(); }
    fill(p, c, 7, 66, w - 14, 7); fill(p, c, 14, 77, w - 28, 3); fill(p, c, 18, 83, w - 36, 2);
  });
  // A banner of our own on the lamp posts: a leaf over a street.
  cell('banner', 64, 128, 0.15, (p, w, h) => { fill(p, '#4b2f79'); fill(p, '#e2a72e', 0, h - 26, w, 26); p.fillStyle = '#5da04a'; p.beginPath(); p.ellipse(w / 2, 48, 19, 32, 0, 0, 7); p.fill(); p.strokeStyle = '#e9f0c8'; p.lineWidth = 2; p.beginPath(); p.moveTo(w / 2, 86); p.lineTo(w / 2, 20); for (const k of [34, 48, 62]) { p.moveTo(w / 2 - 12, k - 9); p.lineTo(w / 2, k); p.lineTo(w / 2 + 12, k - 9); } p.stroke(); write(p, 'COLUMBIA', w / 2, h - 17, 10, '#3a2260', 56, PLAIN); write(p, 'CITY', w / 2, h - 7, 10, '#3a2260', 56, PLAIN); });
  place();
  const [map, emissiveMap] = [paper, lamp].map((c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; });
  sheet = new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.2, vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
  sheet.addEventListener('dispose', () => emissiveMap.dispose());
  return sheet;
}

// ---- Walls, frames and mouldings, gathered into one mesh per material. ----

/** wall: brick or cut stone. glass: panes. trim: paint, signs and lamps from the sheet. */
type Kind = 'wall' | 'glass' | 'trim';
/** An opening in a wall: x from, x to, y from, y to, and whether its top is round. */
type Hole = [x0: number, x1: number, y0: number, y1: number, round?: boolean];
interface List { p: number[]; n: number[]; c: number[]; t: number[] }
/** Something that stands on the ground at one point: how far its faces reach in each list, and how high it stands now. */
interface Piece { x: number; z: number; from: Partial<Record<Kind, number>>; to: Partial<Record<Kind, number>>; y: number }
/** Cells that take the colour of what is painted with them. */
const TINTED = new Set(['gravel', 'bricks', 'tiles', 'laid', 'slates', 'stones', 'voussoir', 'even', 'lodge', 'public', 'branch']);
/** What lies behind a pane at night waits this far behind the glass by day, and comes forward by STEP. */
const BEHIND = 0.04, STEP = 0.07;
const tints = new Map<number, [number, number, number]>();
const tint = (c: number) => { let t = tints.get(c); if (!t) { const k = new THREE.Color(c); tints.set(c, (t = [k.r, k.g, k.b])); } return t; };

/**
 * Everything is drawn as seen by somebody in front of a wall: x to the right, y up, z towards the one who looks.
 * on() goes to a wall, given by its left and its right end on the map.
 */
class Work {
  private list: Record<Kind, List> = { wall: { p: [], n: [], c: [], t: [] }, glass: { p: [], n: [], c: [], t: [] }, trim: { p: [], n: [], c: [], t: [] } };
  /** What plain paint is drawn with: '' or 'laid' for painted brick, 'stones' for cut stone. */
  skin = '';
  /** Which rooms are behind the windows at night, and how many of them have light. */
  homes = ['lit0', 'lit1', 'lit2', 'lit3', 'lit0']; share = 0.55;
  /** From which corner to which these rooms are in the trim, and where the street is. */
  readonly panes: [from: number, to: number, x: number, z: number][] = [];
  private ox = 0; private oz = 0; private rx = 1; private rz = 0; private cos: number; private sin: number; private count = 0;
  readonly pieces: Piece[] = [];
  constructor(private mid: P2, look: number) { this.cos = Math.cos((look * pi) / 180); this.sin = Math.sin((look * pi) / 180); }
  /** From the map into the frame of the model. */
  map = ([x, z]: P2): P2 => { x -= this.mid[0]; z -= this.mid[1]; return [x * this.cos + z * this.sin, z * this.cos - x * this.sin]; };
  on(a: P2, b: P2) { const [ax, az] = this.map(a), [bx, bz] = this.map(b), l = Math.hypot(bx - ax, bz - az); this.ox = ax; this.oz = az; this.rx = (bx - ax) / l; this.rz = (bz - az) / l; return l; }
  /** What follows stands on the ground at this point of the map. */
  stand(at: P2) { const now = () => Object.fromEntries((Object.keys(this.list) as Kind[]).map((k) => [k, this.list[k].p.length / 3])); const last = this.pieces.at(-1); if (last) last.to = now(); const [x, z] = this.map(at); this.pieces.push({ x, z, from: now(), to: {}, y: 0 }); return this; }
  size(kind: Kind) { return this.list[kind].p.length / 3; }
  /** One corner. n is its normal in the frame of the wall. */
  private put(l: List, [x, y, z]: P3, n: P3, c: [number, number, number], u: number, v: number) {
    l.p.push(this.ox + x * this.rx - z * this.rz, y, this.oz + x * this.rz + z * this.rx); l.n.push(n[0] * this.rx - n[2] * this.rz, n[1], n[0] * this.rz + n[2] * this.rx); l.c.push(...c); l.t.push(u, v);
  }
  /** Four corners against the clock, from the lower left. cell: a picture from the sheet. ns: normals of a round body. */
  quad(kind: Kind, col: number, a: P3, b: P3, c: P3, d: P3, cell = '', ns?: P3[]): this {
    const l = this.list[kind], t = tint(cell && !TINTED.has(cell) ? 0xffffff : col); let u0 = 0, v0 = 0, u1 = 0, v1 = 0;
    if (kind === 'trim') {
      [u0, v0, u1, v1] = cells.get(cell || (t[0] + t[1] + t[2] > 1.1 ? 'pale' : 'plain'))!;
      if (!cell) { const w = Math.min(1, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 9), h = Math.min(1, Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / 9), i = this.count++, x = u0 + (u1 - u0) * (1 - w) * luck(i), y = v0 + (v1 - v0) * (1 - h) * luck(i, 2); u1 = x + (u1 - u0) * w; v1 = y + (v1 - v0) * h; u0 = x; v0 = y; }
    }
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; if (Math.abs(f[0]) + Math.abs(f[1]) + Math.abs(f[2]) < 1e-6) { f[0] = c[0] - a[0]; f[1] = c[1] - a[1]; f[2] = c[2] - a[2]; }
    const q: P3 = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], k = Math.hypot(...q) || 1; q[0] /= k; q[1] /= k; q[2] /= k;
    const [na, nb, nc, nd] = ns ?? [q, q, q, q];
    this.put(l, a, na, t, u0, v0); this.put(l, b, nb, t, u1, v0); this.put(l, c, nc, t, u1, v1); this.put(l, a, na, t, u0, v0); this.put(l, c, nc, t, u1, v1); this.put(l, d, nd, t, u0, v1); return this;
  }
  tri(kind: Kind, col: number, a: P3, b: P3, c: P3) {
    const l = this.list[kind], t = tint(col), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], q: P3 = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], k = Math.hypot(...q) || 1; q[0] /= k; q[1] /= k; q[2] /= k;
    const [u, v, w, h] = cells.get(t[0] + t[1] + t[2] > 1.1 ? 'pale' : 'plain')!, m = (u + w) / 2, o = (v + h) / 2; for (const p of [a, b, c]) this.put(l, p, q, t, m, o);
  }
  flat(kind: Kind, col: number, x0: number, x1: number, y0: number, y1: number, z = 0, cell = kind === 'trim' ? this.skin : '') {
    if (cell === 'laid' || cell === 'stones') { // in squares of 2.4 metres, each with its own part of the picture
      const [u, v, w, h] = cells.get(cell)!, k = 2.4, l = this.list.trim, t = tint(col), n: P3 = [0, 0, 1];
      for (let i = Math.floor(x0 / k); i * k < x1 - 1e-4; i++) for (let j = Math.floor(y0 / k); j * k < y1 - 1e-4; j++) {
        const a = Math.max(x0, i * k), b = Math.min(x1, i * k + k), c = Math.max(y0, j * k), d = Math.min(y1, j * k + k); if (b - a < 1e-4 || d - c < 1e-4) continue;
        const at = (x: number, y: number) => this.put(l, [x, y, z], n, t, u + (w - u) * (x / k - i), v + (h - v) * (y / k - j)); at(a, c); at(b, c); at(b, d); at(a, c); at(b, d); at(a, d);
      }
      return this;
    }
    if (x1 > x0 && y1 > y0) this.quad(kind, col, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], cell);
    return this;
  }
  /** A room behind a window. A narrow window shows only a part of it. part: where that begins, between 0 and 1. */
  view(room: string, x0: number, x1: number, y0: number, y1: number, z: number, part = luck(x0, x1)) { const [u, v, w, h] = cells.get(room)!, wide = Math.min(1, (x1 - x0) / (y1 - y0) / 1.75), a = u + (w - u) * (1 - wide) * part, b = a + (w - u) * wide, turned = luck(x1 * 3, y1 + part) > 0.5; cells.set('part', turned ? [b, v, a, h] : [a, v, b, h]); return this.flat('trim', 0, x0, x1, y0, y1, z, 'part'); }
  /** A room that is seen only at night, over the part a to b, c to d of a wall. what() gives its corners, three for each triangle. */
  behind(cell: string, [a, b, c, d]: Hole, z: number, what: (at: (x: number, y: number) => void) => void) {
    const l = this.list.trim, from = l.p.length / 3, [u, v, w, h] = cells.get(cell)!, t = tint(0xffffff), n: P3 = [0, 0, 1];
    what((x, y) => this.put(l, [x, y, z - BEHIND], n, t, u + ((w - u) * (x - a)) / (b - a), v + ((h - v) * (y - c)) / (d - c))); this.panes.push([from, l.p.length / 3, -this.rz, this.rx]); return this;
  }
  night(h: Hole, z: number, cell = luck(this.ox + h[0], this.oz + h[2]) < this.share ? this.homes[Math.floor(luck(this.ox + h[1], h[3] * 5) * this.homes.length)] : 'unlit') {
    const [a, b, c, d, round] = h, r = (b - a) / 2, s = round ? d - r : d;
    return this.behind(cell, h, z, (at) => { at(a, c); at(b, c); at(b, s); at(a, c); at(b, s); at(a, s); if (round) this.arc(a + r, s, r, 12).forEach((p, i, l) => { if (i) { at(a + r, s); at(...l[i - 1]); at(...p); } }); });
  }
  /** A flat piece with a sloping top, papered with a picture that repeats every 2.4 metres. It must be lower than that. breaks: where the slope changes. */
  papered(col: number, cell: string, x0: number, x1: number, y0: number, breaks: number[], top: (x: number) => number, z: number) {
    const [u, v, w, h] = cells.get(cell)!, k = 2.4, l = this.list.trim, t = tint(col), n: P3 = [0, 0, 1], xs = [x0, ...breaks, x1]; for (let i = Math.floor(x0 / k) + 1; i * k < x1; i++) xs.push(i * k); xs.sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) { const [a, b] = [xs[i - 1], xs[i]], j = Math.floor((a + b) / 2 / k), at = (x: number, y: number) => this.put(l, [x, y, z], n, t, u + (w - u) * (x / k - j), v + ((h - v) * (y - y0)) / k); at(a, y0); at(b, y0); at(b, top(b)); at(a, y0); at(b, top(b)); at(a, top(a)); }
    return this;
  }
  /** A level piece, seen from above. */
  level(kind: Kind, col: number, x0: number, x1: number, z0: number, z1: number, y: number, cell = '') { this.quad(kind, col, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], cell); return this; }
  /** A block from z0 at the back to z1 in front. faces: f front, k back, l left, r right, t top, b bottom. */
  box(kind: Kind, col: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, faces = 'flrtb') {
    for (const f of faces) {
      if (f === 'f') this.quad(kind, col, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); else if (f === 'k') this.quad(kind, col, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
      else if (f === 'l') this.quad(kind, col, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); else if (f === 'r') this.quad(kind, col, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
      else if (f === 't') this.quad(kind, col, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); else this.quad(kind, col, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    }
    return this;
  }
  /** Points along an arc around x, y from angle a to b, against the clock. */
  private arc = (x: number, y: number, r: number, n: number, a = 0, b = pi): P2[] => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [x + Math.cos(t) * r, y + Math.sin(t) * r]; });
  /** A wall with openings that are `deep` metres deep. */
  wall(kind: Kind, col: number, x0: number, x1: number, y0: number, y1: number, holes: Hole[] = [], deep = 0.2, z = 0, side = col) {
    const ys = [...new Set([y0, y1, ...holes.flatMap((h) => [h[2], h[3]])])].filter((y) => y >= y0 && y <= y1).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i++) {
      const m = (ys[i] + ys[i - 1]) / 2; let x = x0;
      for (const h of holes.filter((o) => o[2] < m && o[3] > m).sort((a, b) => a[0] - b[0])) { this.flat(kind, col, x, h[0], ys[i - 1], ys[i], z); x = h[1]; }
      this.flat(kind, col, x, x1, ys[i - 1], ys[i], z);
    }
    for (const [a, b, c, d, round] of holes) {
      const r = (b - a) / 2, s = round ? d - r : d, w = z - deep;
      this.quad(kind, side, [a, c, w], [a, c, z], [a, s, z], [a, s, w]); this.quad(kind, side, [b, c, z], [b, c, w], [b, s, w], [b, s, z]); this.quad(kind, side, [a, c, z], [a, c, w], [b, c, w], [b, c, z]);
      if (!round) { this.quad(kind, side, [a, d, w], [a, d, z], [b, d, z], [b, d, w]); continue; }
      const p = this.arc(a + r, s, r, 12); p.slice(1).forEach(([u, v], i) => { const [e, f] = p[i], k: P3 = [i < 6 ? b : a, d, z]; this.tri(kind, col, [e, f, z], k, [u, v, z]); this.quad(kind, side, [e, f, w], [e, f, z], [u, v, z], [u, v, w]); });
      this.tri(kind, col, [b, d, z], [a, d, z], [a + r, d, z]);
    }
    return this;
  }
  /** Part of a ring that stands out of a wall from z0 to z1. */
  ring(kind: Kind, col: number, x: number, y: number, r0: number, r1: number, z0: number, z1: number, a = 0, b = pi, n = 12, cell = '') {
    const p = this.arc(x, y, r0, n, a, b), q = this.arc(x, y, r1, n, a, b);
    for (let i = 0; i < n; i++) { const [s, t, u, v] = [p[i], q[i], q[i + 1], p[i + 1]]; this.quad(kind, col, [s[0], s[1], z1], [t[0], t[1], z1], [u[0], u[1], z1], [v[0], v[1], z1], cell); this.quad(kind, col, [t[0], t[1], z1], [t[0], t[1], z0], [u[0], u[1], z0], [u[0], u[1], z1]); if (r0 > 0.02) this.quad(kind, col, [s[0], s[1], z0], [s[0], s[1], z1], [v[0], v[1], z1], [v[0], v[1], z0]); }
    return this;
  }
  /** A round or half round pane, or a round picture. */
  disc(kind: Kind, col: number, x: number, y: number, r: number, z: number, a = 0, b = tau, n = 16, cell = '') {
    const l = this.list[kind], t = tint(cell ? 0xffffff : col), [u, v, w, h] = cells.get(cell || (t[0] + t[1] + t[2] > 1.1 ? 'pale' : 'plain'))!, p = this.arc(x, y, r, n, a, b), at = (q: P2) => this.put(l, [q[0], q[1], z], [0, 0, 1], t, (u + w) / 2 + ((q[0] - x) / r) * (w - u) * 0.5, (v + h) / 2 + ((q[1] - y) / r) * (h - v) * 0.5);
    for (let i = 0; i < n; i++) { at([x, y]); at(p[i]); at(p[i + 1]); } return this;
  }
  /** A shape cut out of a board: corners against the clock, front at z1. */
  plate(kind: Kind, col: number, ring: P2[], z0: number, z1: number, edge = col, back = false) {
    for (const t of THREE.ShapeUtils.triangulateShape(ring.map(([x, y]) => new THREE.Vector2(x, y)), [])) { const [a, b, c] = t.map((k) => ring[k]); this.tri(kind, col, [a[0], a[1], z1], [b[0], b[1], z1], [c[0], c[1], z1]); if (back) this.tri(kind, col, [c[0], c[1], z0], [b[0], b[1], z0], [a[0], a[1], z0]); }
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; this.quad(kind, edge, [a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1]); }); return this;
  }
  /** A moulding led along points x, z from left to right. line: how far out and how high, from the bottom up. */
  lead(kind: Kind, col: number, path: P2[], line: P2[]) {
    const one = (a: P2, b: P2): P2 => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
    const out = path.map((p, i): P2 => { const c = i ? one(path[i - 1], p) : one(p, path[1]), d = i < path.length - 1 ? one(p, path[i + 1]) : c, m: P2 = [c[0] + d[0], c[1] + d[1]], k = 2 / Math.max(0.5, m[0] ** 2 + m[1] ** 2); return [m[0] * k, m[1] * k]; });
    const at = (i: number, [o, y]: P2): P3 => [path[i][0] + out[i][0] * o, y, path[i][1] + out[i][1] * o];
    for (let i = 1; i < path.length; i++) for (let k = 1; k < line.length; k++) this.quad(kind, col, at(i - 1, line[k - 1]), at(i, line[k - 1]), at(i, line[k]), at(i - 1, line[k]));
    return this;
  }
  /** A round body around x, z: radius and height from the bottom up. */
  turn(kind: Kind, col: number, x: number, z: number, line: P2[], n = 10, cell = '') {
    for (let k = 1; k < line.length; k++) { const [r0, y0] = line[k - 1], [r1, y1] = line[k], s = Math.hypot(y1 - y0, r0 - r1) || 1, up = (r0 - r1) / s, o = (y1 - y0) / s;
      for (let i = 0; i < n; i++) { const [a, b] = [-(i / n) * tau, -((i + 1) / n) * tau], [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)], na: P3 = [ca * o, up, sa * o], nb: P3 = [cb * o, up, sb * o]; this.quad(kind, col, [x + ca * r0, y0, z + sa * r0], [x + cb * r0, y0, z + sb * r0], [x + cb * r1, y1, z + sb * r1], [x + ca * r1, y1, z + sa * r1], cell, [na, nb, nb, na]); } }
    return this;
  }
  /** A globe that rests on a neck. */
  globe(x: number, y: number, z: number, r: number, cell: string, n = 12) {
    const at = (i: number, k: number): P3 => { const a = -(i / n) * tau, b = -1.1 + k * 0.534, c = Math.cos(b); return [Math.cos(a) * c, Math.sin(b), Math.sin(a) * c]; };
    for (let k = 0; k < 5; k++) for (let i = 0; i < n; i++) { const ns = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)], [a, b, c, d] = ns.map((q): P3 => [x + q[0] * r, y + q[1] * r, z + q[2] * r]); this.quad('trim', 0, a, b, c, d, cell, ns); }
    return this;
  }
  /** A straight rod. */
  bar(col: number, a: P3, b: P3, r = 0.02, n = 4, cell = '') {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(...(Math.abs(d.y) > 0.9 ? [1, 0, 0] as P3 : [0, 1, 0] as P3)).cross(d).normalize(), t = d.clone().cross(s), at = (p: P3, i: number): P3 => { const c = Math.cos((i / n) * tau) * r, e = Math.sin((i / n) * tau) * r; return [p[0] + s.x * c + t.x * e, p[1] + s.y * c + t.y * e, p[2] + s.z * c + t.z * e]; };
    for (let i = 0; i < n; i++) this.quad('trim', col, at(a, i), at(a, i + 1), at(b, i + 1), at(b, i), cell); return this;
  }
  /** Walls around an outline on the map, and a roof of gravel a little below their top. */
  mass(kind: Kind, col: number, ring: P2[], y0: number, y1: number, lid = 0x77736c, low = 0.5, skip: number[] = []) {
    const keep = [this.ox, this.oz, this.rx, this.rz], area = ring.reduce((a, [x, z], i) => { const [u, v] = ring[(i + 1) % ring.length]; return a + x * v - u * z; }, 0), way = area > 0 ? [...ring].reverse() : ring;
    way.forEach((a, i) => { const j = area > 0 ? (2 * ring.length - 2 - i) % ring.length : i; if (skip.includes(j)) return; const l = this.on(a, way[(i + 1) % way.length]); this.flat(kind, col, 0, l, y0, y1); });
    [this.ox, this.oz, this.rx, this.rz] = keep; return this.lid(lid, ring, y1 - low);
  }
  /** Does something in the frame of the model instead of that of a wall. */
  private whole(what: () => void) { const keep = [this.ox, this.oz, this.rx, this.rz]; [this.ox, this.oz, this.rx, this.rz] = [0, 0, 1, 0]; what(); [this.ox, this.oz, this.rx, this.rz] = keep; return this; }
  /** A level floor over an outline on the map: gravel, or plain paint if it is seen from below. */
  lid(col: number, ring: P2[], y: number, below = false) {
    return this.whole(() => {
      const p = ring.map(this.map), l = this.list.trim, t = tint(col), [u, v, w, h] = cells.get(below ? 'plain' : 'gravel')!, wave = (q: number) => 0.5 + 0.49 * Math.sin(q * 0.35);
      for (const f of THREE.ShapeUtils.triangulateShape(p.map(([x, z]) => new THREE.Vector2(x, z)), [])) for (const k of f) this.put(l, [p[k][0], y, p[k][1]], [0, below ? -1 : 1, 0], t, u + (w - u) * wave(p[k][0]), v + (h - v) * wave(p[k][1]));
    });
  }
  /** A moulding along points on the map, from left to right for somebody outside. */
  around(col: number, path: P2[], line: P2[]) { return this.whole(() => this.lead('trim', col, path.map(this.map), line)); }
  /** Leaves around a dark core. */
  bush(x: number, y: number, z: number, w: number, h: number, d: number, n: number, col = 0x3f5f2a, r = 0.12) {
    this.turn('trim', 0x3b5229, x, z, [[0.02, y - h], [Math.min(w, d) * 0.8, y - h * 0.8], [Math.min(w, d) * 0.86, y + h * 0.3], [0.02, y + h * 0.85]], 7);
    for (let i = 0; i < n; i++) { const a = luck(i, x * 3 + z) * tau, e = Math.asin(luck(i, z + 7) * 1.7 - 0.7), o: P3 = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; this.leaf([x + o[0] * w, y + o[1] * h, z + o[2] * d], o, i, col, r); } return this;
  }
  leaf(at: P3, out: P3, i: number, col: number, r = 0.17) {
    const k = new THREE.Vector3(out[0] + luck(i, 3) - 0.5, out[1] + luck(i, 4) * 0.8 - 0.2, out[2] + luck(i, 5) - 0.5).normalize(), s = new THREE.Vector3(luck(i, 6) - 0.5, luck(i, 8) - 0.5, luck(i, 9) - 0.5).cross(k).normalize().multiplyScalar(r * (0.7 + 0.7 * luck(i, 10))), t = k.clone().cross(s), p = (a: number, b: number): P3 => [at[0] + s.x * a + t.x * b, at[1] + s.y * a + t.y * b, at[2] + s.z * a + t.z * b], n: P3 = [out[0] * 0.8, out[1] * 0.8 + 0.35, out[2] * 0.8], f = 0.62 + 0.6 * luck(i, 11);
    const c = new THREE.Color(col).multiplyScalar(f).getHex(); this.quad('trim', c, p(-1, -0.7), p(1, -0.7), p(0.8, 0.8), p(-0.8, 0.8), '', [n, n, n, n]);
  }
  /** A window in an opening: a frame, posts between its parts, rails at parts of its height, and thin bars across and up. */
  sash(h: Hole, deep: number, col: number, posts = 1, rails = [0.5], bars: [number, number] = [0, 0], z = 0, pane = 0x5f7076, room?: string) {
    const [a, b, c, d, round] = h, w = 0.075, q = z - deep, f = q + 0.07, r = (b - a) / 2, s = round ? d - r : d, k = (b - a) / posts;
    this.flat('glass', pane, a, b, c, s, q); if (round) this.disc('glass', pane, a + r, s, r, q, 0, pi, 12); this.night(h, q, room);
    for (const [u, v] of [[a, a + w], [b - w, b]]) this.box('trim', col, u, v, c, s, q, f, 'flr'); this.box('trim', col, a, b, c, c + w * 1.3, q, f, 'ft'); this.box('trim', col, a, b, s - w, s, q, f, 'fb');
    for (let i = 1; i < posts; i++) this.box('trim', col, a + k * i - w * 0.7, a + k * i + w * 0.7, c, s, q, f, 'flr');
    for (const t of rails) this.box('trim', col, a, b, c + (s - c) * t - 0.035, c + (s - c) * t + 0.035, q, f - 0.02, 'fb');
    const thin = 0.014, y = q + 0.045; for (let p = 0; p < posts; p++) for (let i = 1; i < bars[0]; i++) this.flat('trim', col, a + k * (p + i / bars[0]) - thin, a + k * (p + i / bars[0]) + thin, c, s, y); for (let i = 1; i < bars[1]; i++) this.flat('trim', col, a, b, c + ((s - c) * i) / bars[1] - thin, c + ((s - c) * i) / bars[1] + thin, y);
    if (round) { this.ring('trim', col, a + r, s, r - w, r, q, f, 0, pi, 12); if (bars[0]) { this.ring('trim', col, a + r, s, r * 0.4, r * 0.4 + 0.03, q, y, 0, pi, 8); for (let i = 1; i < 6; i++) { const t = (i / 6) * pi, m: P2 = [Math.cos(t), Math.sin(t)]; this.quad('trim', col, [a + r + m[0] * r * 0.4 + m[1] * thin, s + m[1] * r * 0.4 - m[0] * thin, y], [a + r + m[0] * r + m[1] * thin, s + m[1] * r - m[0] * thin, y], [a + r + m[0] * r - m[1] * thin, s + m[1] * r + m[0] * thin, y], [a + r + m[0] * r * 0.4 - m[1] * thin, s + m[1] * r * 0.4 + m[0] * thin, y]); } } }
    return this;
  }
  /** Small blocks in a row, as dentils or brackets. */
  teeth(col: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, pitch: number, wide = 0.5, kind: Kind = 'trim') { const n = Math.max(1, Math.round((x1 - x0) / pitch)), k = (x1 - x0) / n; for (let i = 0; i < n; i++) this.box(kind, col, x0 + k * (i + 0.5 - wide / 2), x0 + k * (i + 0.5 + wide / 2), y0, y1, z0, z1, 'flrb'); return this; }
  /** An awning over x0 to x1: its cloth hangs from y1 at the wall to y0 in front. Two colours make stripes. */
  awning(x0: number, x1: number, y0: number, y1: number, out: number, a: number, b = a, drop = 0.22, z = 0) {
    const n = a === b ? 1 : Math.round((x1 - x0) / 0.24), k = (x1 - x0) / n; for (let i = 0; i < n; i++) { const c = i % 2 ? b : a, u = x0 + k * i, v = u + k; this.quad('trim', c, [u, y0, z + out], [v, y0, z + out], [v, y1, z], [u, y1, z]); this.flat('trim', c, u, v, y0 - drop, y0, z + out); }
    for (const x of [x0, x1]) { this.tri('trim', a, [x, y0, z], [x, y0, z + out], [x, y1, z]); this.flat('trim', a, x, x, y0, y0); } return this;
  }
  /** One globe or three on a cast post. */
  lamp(x: number, z: number, three: boolean, banner = false) {
    const c = 0x5a2723; this.turn('trim', c, x, z, [[0.24, -0.5], [0.24, 0.16], [0.17, 0.24], [0.17, 0.6], [0.09, 0.75], [0.065, 3.45], [0.1, 3.5], [0.1, 3.58]], 8);
    const globe = (u: number, y: number) => { this.turn('trim', c, u, z, [[0.06, y - 0.25], [0.12, y - 0.17]], 8); this.globe(u, y + 0.02, z, 0.22, 'white'); };
    if (three) { this.box('trim', c, x - 0.55, x + 0.55, 3.5, 3.62, z - 0.05, z + 0.05, 'fklrtb'); globe(x - 0.5, 3.88); globe(x + 0.5, 3.88); this.turn('trim', c, x, z, [[0.05, 3.6], [0.05, 4]], 6); globe(x, 4.25); } else globe(x, 3.85);
    if (banner) { for (const y of [2.1, 3.35]) this.bar(IRON, [x, y, z], [x + 0.72, y, z], 0.015); this.flat('trim', 0, x + 0.1, x + 0.7, 2.12, 3.33, z, 'banner'); } return this;
  }
  bench(x: number, z: number, col: number) { for (const u of [-0.7, 0.7]) { this.box('trim', IRON, x + u - 0.03, x + u + 0.03, 0, 0.43, z - 0.25, z + 0.2, 'flr'); this.box('trim', IRON, x + u - 0.03, x + u + 0.03, 0.43, 0.86, z - 0.29, z - 0.22, 'flr'); } for (const v of [-0.2, -0.05, 0.1]) this.box('trim', col, x - 0.85, x + 0.85, 0.42, 0.46, z + v, z + v + 0.12, 'flrtb'); for (const y of [0.57, 0.72]) this.box('trim', col, x - 0.85, x + 0.85, y, y + 0.11, z - 0.23, z - 0.19, 'fklrt'); return this; }
  post(x: number, z: number) { this.turn('trim', 0x4a2b26, x, z, [[0.11, -0.4], [0.11, 0.86], [0.13, 0.88], [0.13, 0.94], [0.02, 1.02]], 8); return this; }
  tub(x: number, z: number, r = 0.27, col = 0x8d4b35, leaves = 60, bloom = 0xc9402f) { this.turn('trim', col, x, z, [[r * 0.72, -0.2], [r, 0.42], [r * 1.08, 0.44], [r * 1.08, 0.5], [0.02, 0.48]], 9); for (let i = 0; i < leaves; i++) { const a = luck(i, x) * tau, q = luck(i, z) * r * 1.1; this.leaf([x + Math.cos(a) * q, 0.52 + 0.3 * luck(i, x + z), z + Math.sin(a) * q], [Math.cos(a), 0.6, Math.sin(a)], i, i % 3 ? 0x466c2e : bloom, i % 3 ? 0.085 : 0.06); } return this; }
  /**
   * The ground floor of a shop from x0 to x1 below y1: piers, a bulkhead, a window with a room behind it, small panes above, and a door that is set back.
   * door: where its middle is, as a part of the width.
   */
  shop(x0: number, x1: number, y1: number, o: { paint: number; frame: number; room: string; door?: number; leaf?: string; low?: number; tiles?: boolean; panes?: number; open?: boolean; poster?: number }) {
    const { paint, frame, room, door, low = 0.6, panes = 6 } = o, a = x0 + 0.22, b = x1 - 0.22, top = y1 - 0.95, holes: Hole[] = [[a, b, top + 0.16, y1 - 0.16]], m = door === undefined ? 0 : a + 0.6 + (b - a - 1.2) * door, d0 = m - 0.6, d1 = m + 0.6, parts: P2[] = door === undefined ? [[a, b]] : [[a, d0 - 0.1], [d1 + 0.1, b]].filter(([u, v]) => v - u > 0.5) as P2[];
    for (const [u, v] of parts) holes.push([u, v, low, top]); if (door !== undefined) holes.push([d0, d1, 0.03, top]);
    this.wall('trim', paint, x0, x1, -1.4, y1, holes, 0.16, 0, frame);
    this.sash([a, b, top + 0.16, y1 - 0.16], 0.12, frame, panes, [], [0, 0], 0, undefined, 'strip');
    for (const [u, v] of parts) { this.view(room, u, v, low, top, -0.16); const n = Math.max(1, Math.round((v - u) / 1.7)); for (let i = 0; i <= n; i++) { const x = u + ((v - u) * i) / n; this.box('trim', frame, x - 0.04, x + 0.04, low, top, -0.16, -0.05, 'flr'); } this.box('trim', frame, u, v, low, low + 0.08, -0.16, -0.03, 'ft').box('trim', frame, u, v, top - 0.07, top, -0.16, -0.05, 'fb'); if (o.tiles) for (let i = 0, m = Math.round((v - u) / 0.46), k = (v - u - 0.12) / m; i < m; i++) this.flat('trim', 0xffffff, u + 0.06 + k * i, u + 0.06 + k * (i + 1), 0.1, low - 0.08, 0.012, 'tiles'); else this.box('trim', frame, u + 0.1, v - 0.1, 0.12, low - 0.12, 0, 0.02, 'fltr'); }
    if (door !== undefined) { const z = -0.85; const inner = new THREE.Color(paint).multiplyScalar(0.55).getHex(); this.quad('trim', inner, [d0, 0, -0.1], [d0, 0, z], [d0, top, z], [d0, top, -0.1]); this.quad('trim', inner, [d1, 0, z], [d1, 0, -0.1], [d1, top, -0.1], [d1, top, z]); this.level('trim', 0x6e6a63, d0, d1, z, 0, 0.03); this.quad('trim', 0x8d8678, [d0, top, z], [d1, top, z], [d1, top, 0], [d0, top, 0]); this.flat('trim', 0, d0, d1, 0.03, top, z, o.leaf ?? 'dark'); this.box('trim', 0, (d0 + d1) / 2 - 0.12, (d0 + d1) / 2 + 0.12, top - 0.09, top - 0.02, z + 0.3, z + 0.5); this.level('trim', 0, m - 0.13, m + 0.13, z + 0.3, z + 0.52, top - 0.1, 'warm'); }
    const w = parts[parts.length - 1]; if (o.open) this.flat('trim', 0, w[1] - 0.95, w[1] - 0.25, top - 0.55, top - 0.2, -0.13, 'open'); if (o.poster !== undefined) this.flat('trim', 0, w[0] + 0.12, w[0] + 0.5, low + 0.2, low + 0.75, -0.13, `poster${o.poster}`);
    return this;
  }
  /** The meshes: one for each material that was used. */
  done(what: Made): THREE.Group {
    this.stand(this.mid); this.pieces.pop();
    const g = new THREE.Group(); for (const [k, l] of Object.entries(this.list) as [Kind, List][]) {
      if (!l.p.length) continue; const b = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', l.p, 3], ['normal', l.n, 3], ['color', l.c, 3]] as const) b.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
      if (k === 'trim') b.setAttribute('uv', new THREE.Float32BufferAttribute(l.t, 2)); const m = k === 'trim' ? new THREE.Mesh(b, painted()) : made([b], k === 'wall' ? what : 'glass'); m.castShadow = m.receiveShadow = true; m.name = k; g.add(m);
    }
    g.userData.pieces = this.pieces; g.userData.panes = this.panes; return g;
  }
}
/** Sends all corners to the graphics card again. Parts that change in the same picture then count as well. */
const renew = (m: THREE.Mesh) => { const at = m.geometry.attributes.position as THREE.BufferAttribute; at.clearUpdateRanges(); at.addUpdateRange(0, at.array.length); at.needsUpdate = true; };
/** Sets every piece on the ground below it. The street climbs, a wall does not. */
const settle: NonNullable<Landmark['fit']> = (o, land) => {
  const a = -o.rotation.y, c = Math.cos(a), s = Math.sin(a), moved = new Set<string>();
  for (const p of o.userData.pieces as Piece[]) {
    const g = land(o.position.x + p.x * c - p.z * s, o.position.z + p.x * s + p.z * c); if (g === null) continue; const y = g - o.position.y, by = y - p.y; if (Math.abs(by) < 0.004) continue; p.y = y;
    for (const m of o.children as THREE.Mesh[]) { const k = m.name as Kind, from = p.from[k], to = p.to[k]; if (from === undefined || to === undefined || to <= from) continue; const at = m.geometry.attributes.position.array; for (let i = from; i < to; i++) at[i * 3 + 1] += by; moved.add(k); }
  }
  for (const m of o.children as THREE.Mesh[]) if (moved.has(m.name)) { renew(m); m.geometry.computeBoundingSphere(); m.geometry.computeBoundingBox(); }
};
const trimOf = (o: THREE.Object3D) => o.children.find((m) => m.name === 'trim') as THREE.Mesh;
/** Lamps, rooms and signs at night, and warm light on the walls. */
const evening = (o: THREE.Object3D, night: number, power = 0.3, reach = 7) => {
  painted().emissiveIntensity = 0.22 + 0.95 * night; flood(o, night, 0xffc98a, power, reach);
  // The rooms behind the panes come forward when it gets dark.
  const lit = night > 0.4; if (lit === !!o.userData.lit) return; o.userData.lit = lit;
  const m = trimOf(o), a = m.geometry.attributes.position.array, k = lit ? STEP : -STEP; for (const [from, to, x, z] of o.userData.panes as Work['panes']) for (let i = from; i < to; i++) { a[i * 3] += x * k; a[i * 3 + 2] += z * k; } renew(m);
};

// ---- The library, 1915: brick with white terra-cotta below a steep roof of slates. ----

const LIB = { mid: [-13.4, -28.2] as P2, look: 61.3 };
function library() {
  painted();
  const w = new Work(LIB.mid, LIB.look), A: P2 = [-2.2, -20.7], B: P2 = [-13.7, -41.7], C: P2 = [-24.7, -35.6], E: P2 = [-13.1, -14.8], brick = 0x785b4d, light = 0xb0958a, y0 = 1.3, y1 = 6.6; w.homes = ['hall']; w.share = 1;
  w.stand([-7, -31.7]); const W = w.on(A, B), mid = W / 2, D = 12.5, slope = 4.5, ridge = 7.95 + slope;
  // A tall window with a round top, its brick arch, white keystone and the box below.
  const arched = (x: number, box = true) => {
    const s = 4.86; w.sash([x - 0.9, x + 0.9, 2.85, 5.76, true], 0.26, WHITE, 2, [0.86], [3, 0]); for (let i = 1; i < 4; i++) w.flat('trim', WHITE, x - 0.9, x + 0.9, 2.85 + 1.72 * (i / 4) - 0.014, 2.85 + 1.72 * (i / 4) + 0.014, -0.22);
    w.box('trim', WHITE, x - 0.9, x + 0.9, 4.72, 4.95, -0.26, -0.1, 'ftb'); w.ring('trim', light, x, s, 0.92, 1.32, 0, 0.06, 0, pi, 12, 'voussoir');
    for (const e of sides) { const a = x + e * 1.12 - 0.2, b = a + 0.4; w.box('trim', light, a, b, box ? 2.86 : y0, s, 0, 0.06, 'lr'); for (let v = box ? 2.86 : y0, k = (s - v) / Math.round((s - v) / 0.3); v < s - 0.01; v += k) w.flat('trim', light, a, b, v, v + k, 0.06, 'voussoir'); }
    w.plate('trim', WHITE, [[x - 0.13, 5.72], [x + 0.13, 5.72], [x + 0.2, 6.28], [x - 0.2, 6.28]], 0, 0.14); w.box('trim', WHITE, x - 0.24, x + 0.24, 6.28, 6.36, 0, 0.2);
    for (const e of sides) w.box('trim', WHITE, x + e * 1.55 - 0.2, x + e * 1.55 + 0.2, s - 0.12, s + 0.12, 0, 0.07);
    w.box('trim', WHITE, x - 1, x + 1, 2.68, 2.86, 0, 0.22); if (!box) return; w.box('trim', WHITE, x - 1.05, x + 1.05, 2.5, 2.68, 0, 0.32).flat('trim', WHITE, x - 0.98, x + 0.98, 1.3, 2.5, 0.05); w.box('trim', 0xd9d3c5, x - 0.55, x + 0.55, 1.5, 2.25, 0.05, 0.09, 'flrt');
    for (const e of sides) { w.box('trim', WHITE, x + e * 0.8 - 0.12, x + e * 0.8 + 0.12, 2.1, 2.5, 0.05, 0.28); w.box('trim', WHITE, x + e * 0.8 - 0.1, x + e * 0.8 + 0.1, 1.62, 2.1, 0.05, 0.16); }
  };
  const windows = [-7.8, -3.9, 3.9, 7.8].map((x) => mid + x), hole = (x: number): Hole => [x - 0.9, x + 0.9, 2.85, 5.76, true];
  w.wall('wall', brick, 0, W, y0, y1, [...windows.map(hole), [mid - 0.78, mid + 0.78, y0, 3.85], [mid - 0.88, mid + 0.88, 4.93, 5.81, true]], 0.26); windows.forEach((x) => arched(x));
  // The way in: pilasters, a small cornice and a fan of glass over it.
  w.sash([mid - 0.88, mid + 0.88, 4.93, 5.81, true], 0.2, WHITE, 1, [], [3, 0]); w.ring('trim', light, mid, 4.93, 0.9, 1.3, 0, 0.06, 0, pi, 12, 'voussoir'); w.plate('trim', WHITE, [[mid - 0.13, 5.78], [mid + 0.13, 5.78], [mid + 0.2, 6.32], [mid - 0.2, 6.32]], 0, 0.14);
  for (const e of sides) { const x = mid + e * 1.02; w.box('trim', WHITE, x - 0.24, x + 0.24, y0, 3.95, 0, 0.16); for (const u of [-0.12, 0, 0.12]) w.box('trim', 0xd2ccbe, x + u - 0.025, x + u + 0.025, 1.55, 3.7, 0.16, 0.18, 'flr'); w.box('trim', WHITE, x - 0.28, x + 0.28, 3.8, 3.95, 0, 0.22).box('trim', WHITE, x - 0.28, x + 0.28, y0, 1.5, 0, 0.22); }
  w.box('trim', WHITE, mid - 1.3, mid + 1.3, 3.95, 4.62, 0, 0.18).flat('trim', WHITE, mid - 0.84, mid + 0.84, 3.99, 4.58, 0.185, 'branch'); w.teeth(WHITE, mid - 1.36, mid + 1.36, 4.62, 4.7, 0, 0.26, 0.13); w.box('trim', WHITE, mid - 1.55, mid + 1.55, 4.7, 4.93, 0, 0.42);
  w.flat('trim', 0, mid - 0.78, mid + 0.78, y0, 3.85, -0.24, 'oak');
  for (const e of sides) { const x = mid + e * 2.02; w.box('trim', IRON, x - 0.05, x + 0.05, 2.75, 3.35, 0, 0.1).bar(IRON, [x, 2.95, 0.05], [x, 3.12, 0.3], 0.025).turn('trim', 0, x, 0.32, [[0.1, 3.2], [0.17, 3.75]], 6, 'warm').turn('trim', IRON, x, 0.32, [[0.02, 3.02], [0.11, 3.2]], 6).turn('trim', IRON, x, 0.32, [[0.22, 3.74], [0.2, 3.82], [0.05, 4.05], [0.02, 4.25]], 6); for (let i = 0; i < 6; i++) { const a = (i / 6) * tau; w.bar(IRON, [x + Math.cos(a) * 0.105, 3.2, 0.32 + Math.sin(a) * 0.105], [x + Math.cos(a) * 0.178, 3.76, 0.32 + Math.sin(a) * 0.178], 0.012, 3); } }
  w.box('trim', 0x3b2d22, mid + 1.42, mid + 1.78, 2.2, 3.1, 0, 0.04);
  // Base, white corners, frieze and cornice, led around the ends.
  const around: P2[] = [[0, -D], [0, 0], [W, 0], [W, -D]]; w.lead('trim', WHITE, around, [[0.06, -2.4], [0.06, 1], [0.14, 1.04], [0.14, 1.24], [0, 1.32]]);
  const back: P2[] = [[-0, -1.5], [0, 0], [W, 0], [W, -1.5]]; w.lead('trim', WHITE, back, [[0, 6.58], [0.06, 6.62], [0.06, 7.22], [0.14, 7.28], [0.14, 7.44], [0.42, 7.5], [0.46, 7.66], [0.58, 7.78], [0.62, 7.95], [0, 7.98]]); w.teeth(WHITE, 0.1, W - 0.1, 7.28, 7.43, 0.14, 0.28, 0.27);
  w.box('trim', WHITE, mid - 2.75, mid + 2.75, 6.5, 7.24, 0, 0.1, 'flrb').flat('trim', WHITE, mid - 2.7, mid + 2.7, 6.6, 7.18, 0.105, 'public');
  for (const [p, q] of [[A, B], [E, A], [B, C]] as [P2, P2][]) { const l = w.on(p, q), ends = p === A ? [0, l] : p === E ? [l] : [0]; for (const x of ends) for (let i = 0; i < 12; i++) { const k = (i % 2 ? 0.52 : 0.78) * (x ? -1 : 1), y = y0 + 0.02 + i * 0.44; w.box('trim', WHITE, Math.min(x, x + k), Math.max(x, x + k), y, y + 0.4, 0, 0.05, 'flrtb'); } }
  w.on(A, B); for (const x of [1.35, W - 1.35]) { w.bar(WHITE, [x, 0.6, 0.12], [x, 6.6, 0.12], 0.05, 6); w.box('trim', WHITE, x - 0.14, x + 0.14, 6.35, 6.65, 0, 0.26); }
  // The two ends, each with a chimney at the top of its gable.
  for (const [p, q] of [[E, A], [B, C]] as [P2, P2][]) {
    const l = w.on(p, q), m = l / 2, two = [m - 2.6, m + 2.6]; w.wall('wall', brick, 0, l, y0, y1, two.map(hole), 0.26); two.forEach((x) => arched(x, false));
    const rake: P2[] = [[0, 8.6], [m - 0.75, ridge + 0.42], [m - 0.75, ridge + 1.05], [m + 0.75, ridge + 1.05], [m + 0.75, ridge + 0.42], [l, 8.6]];
    w.plate('wall', brick, [[0, y1], [l, y1], ...[...rake].reverse()], -0.42, 0.001, brick, true); for (const [a, b] of [[rake[0], rake[1]], [rake[4], rake[5]]]) { const t = 0.13; w.quad('trim', WHITE, [a[0], a[1], 0.08], [b[0], b[1], 0.08], [b[0], b[1] + t, 0.08], [a[0], a[1] + t, 0.08]); w.quad('trim', WHITE, [a[0], a[1] + t, 0.08], [b[0], b[1] + t, 0.08], [b[0], b[1] + t, -0.52], [a[0], a[1] + t, -0.52]); w.quad('trim', WHITE, [b[0], b[1], -0.52], [a[0], a[1], -0.52], [a[0], a[1] + t, -0.52], [b[0], b[1] + t, -0.52]); }
    for (const x of [0, l]) w.box('wall', brick, x ? l - 0.62 : 0, x ? l : 0.62, 7.9, 8.75, -0.42, 0.01, 'fklrt').box('trim', WHITE, x ? l - 0.68 : -0.06, x ? l + 0.06 : 0.68, 8.75, 8.88, -0.5, 0.09, 'fklrtb');
    w.box('trim', WHITE, m - 0.85, m + 0.85, ridge + 1.05, ridge + 1.17, -0.54, 0.12, 'fklrtb').box('trim', WHITE, m - 1, m + 1, ridge + 1.17, ridge + 1.36, -0.68, 0.26, 'fklrtb').box('trim', WHITE, m - 0.8, m + 0.8, ridge + 1.36, ridge + 1.46, -0.5, 0.08, 'fklrt');
    w.ring('trim', WHITE, m, 9.9, 0.46, 0.62, 0, 0.07, 0, tau, 20).disc('trim', 0x4c4843, m, 9.9, 0.46, 0.02, 0, tau, 20); for (let i = -3; i < 4; i++) { const h = Math.sqrt(0.2 - (i * 0.12) ** 2); w.box('trim', 0xc9c2b2, m - h, m + h, 9.88 + i * 0.12, 9.92 + i * 0.12, 0.02, 0.06, 'fb'); } for (let i = 0; i < 4; i++) { const a = (i * pi) / 2, c = Math.cos(a) * 0.68, s = Math.sin(a) * 0.68; w.box('trim', WHITE, m + c - 0.11, m + c + 0.11, 9.9 + s - 0.13, 9.9 + s + 0.13, 0, 0.12); }
    w.lead('trim', WHITE, [[0, 0], [l, 0]], [[0, y1 - 0.02], [0.05, y1], [0.05, y1 + 0.16], [0, y1 + 0.18]]);
  }
  w.on(A, B); const zr = -D / 2, slate = 0x7e8783, at = (i: number, k: number, e: number): P3 => [0.4 + ((W - 0.8) * i) / 10, 7.95 + ((ridge - 7.95) * k) / 3, zr + e * ((1 - k / 3) * (e > 0 ? 0.6 - zr : D + 0.4 + zr))];
  for (let i = 0; i < 10; i++) for (let k = 0; k < 3; k++) { w.quad('trim', slate, at(i, k, 1), at(i + 1, k, 1), at(i + 1, k + 1, 1), at(i, k + 1, 1), 'slates'); w.quad('trim', slate, at(i + 1, k, -1), at(i, k, -1), at(i, k + 1, -1), at(i + 1, k + 1, -1), 'slates'); }
  w.box('trim', 0x4d6a60, 0.4, W - 0.4, ridge - 0.05, ridge + 0.07, zr - 0.13, zr + 0.13);
  // Up seven steps between white blocks with iron rails.
  for (let i = 0; i < 7; i++) w.box('trim', 0xa5a198, mid - 1.62, mid + 1.62, -1, y0 - (i + 1) * 0.186 + 0.186, 0.05, 1.15 + i * 0.31, 'ft');
  for (const e of sides) {
    const x = mid + e * 2.05, a = x - 0.4, b = x + 0.4; w.box('trim', WHITE, a, b, -1, y0, 0, 1.5).box('trim', WHITE, a - 0.05, b + 0.05, y0, y0 + 0.1, 0, 1.55); w.box('trim', WHITE, a, b, -1, 0.75, 1.5, 2.9).box('trim', WHITE, a - 0.05, b + 0.05, 0.75, 0.87, 1.5, 2.96);
    for (const y of [y0 + 0.28, y0 + 0.98]) w.bar(IRON, [x, y, 0.1], [x, y, 1.42], 0.025); for (let i = 0; i < 9; i++) w.bar(IRON, [x, y0 + 0.1, 0.14 + i * 0.16], [x, y0 + 0.98, 0.14 + i * 0.16], 0.011, 3); w.turn('trim', IRON, x, 1.44, [[0.06, y0 + 0.1], [0.05, y0 + 1.1], [0.09, y0 + 1.16], [0.02, y0 + 1.32]], 6);
    const u = mid + e * 1.05; w.bar(IRON, [u, y0 + 0.9, 0.95], [u, 0.88, 3.15], 0.024); for (const t of [0, 0.5, 1]) w.bar(IRON, [u, y0 - t * 1.3 - 0.1, 0.95 + t * 2.2], [u, y0 + 0.9 - t * 1.32, 0.95 + t * 2.2], 0.02);
  }
  // The low wing of 2004 behind, then green around the foot of the walls.
  const wing: P2[] = [C, [-21.9, -30.3], [-24.7, -28.8], [-27.8, -34.3], [-36.4, -29.6], [-37.9, -26.8], [-30.5, -11.6], [-34.1, -9.6], [-31.1, -4], [-24.7, -8.5], [-15.7, -12.5], [-17.2, -15.3], E]; w.on(C, E); w.flat('wall', brick, 0, W, -2, y1).lead('trim', WHITE, [[0, 0], [W, 0]], [[0, 6.6], [0.06, 6.64], [0.06, 7.2], [0.46, 7.6], [0.5, 7.95], [0, 7.98]]); w.stand([-20, -14]); w.mass('trim', 0x9a9384, wing, -2, 4.1, 0x8b8881, 0.3, [12]);
  wing.forEach((p, i) => { if (i === 12) return; const l = w.on(p, wing[(i + 1) % 13]); w.box('trim', 0x4b4a47, -0.05, l + 0.05, 4.1, 4.28, -0.3, 0.12, 'fklrtb'); if (l < 3) return; const n = Math.round(l / 1.5); w.box('trim', 0x3d4143, 0.4, l - 0.4, 1, 3.55, 0, 0.05, 'flrtb').flat('glass', 0x5d7076, 0.5, l - 0.5, 1.1, 3.45, 0.055); for (let k = 0, m = Math.ceil(l / 4.5), d = (l - 1) / m; k < m; k++) w.night([0.5 + k * d, 0.5 + k * d + d, 1.1, 3.45], 0.055, 'books'); for (let k = 1; k < n; k++) w.box('trim', 0x3d4143, 0.5 + ((l - 1) * k) / n - 0.04, 0.5 + ((l - 1) * k) / n + 0.04, 1.1, 3.45, 0.05, 0.1, 'flr'); w.box('trim', 0x3d4143, 0.5, l - 0.5, 2.6, 2.68, 0.05, 0.1, 'ftb'); });
  [0.5, 1.7, 2.9, 4.1, 5.3, 6.5, 7.6, 8.7, 15.2, 16.4, 17.6, 18.8, 20, 21.2, 22.4, 23.5].forEach((x, i) => { const [px, pz] = [A[0] + ((B[0] - A[0]) * x) / W, A[1] + ((B[1] - A[1]) * x) / W], t = 0.55 + 0.3 * luck(i, 3); w.stand([px + 1.2, pz - 0.66]); w.on(A, B); w.bush(x, t * 0.8, 1.2 + 0.3 * luck(i), 0.85, t, 0.7, 120, [0x56693c, 0x5f6d45, 0x4a6232, 0x6a5a40][Math.floor(luck(i, 5) * 3.4)]); });
  // The board of the district at the corner of the park, in front of it a bed of flowers.
  w.stand([-27.3, -91.5]); w.on([-27.3 + 1.07, -91.5 + 0.9], [-27.3 - 1.07, -91.5 - 0.9]); const n = 2.8;
  for (const x of [0, n]) w.turn('trim', 0x4a2a24, x, 0, [[0.13, -0.6], [0.13, 1.42], [0.16, 1.45], [0.16, 1.52], [0.02, 1.6]], 8); w.box('trim', 0x3a2420, 0.13, n - 0.13, 0.42, 1.4, -0.06, 0.06, 'fklrtb').flat('trim', 0, 0.16, n - 0.16, 0.45, 1.37, 0.065, 'district'); w.quad('trim', 0, [n - 0.16, 0.45, -0.065], [0.16, 0.45, -0.065], [0.16, 1.37, -0.065], [n - 0.16, 1.37, -0.065], 'district');
  w.plate('trim', 0x3a2a20, [[-0.4, -0.6], [n + 0.4, -0.6], [n + 0.4, 0.03], [-0.4, 0.03]], 0.05, 1.75); for (let i = 0; i < 230; i++) { const x = -0.35 + (n + 0.7) * luck(i, 41), z = 0.2 + 1.5 * luck(i, 42), far = z < 0.75, kind = i % 3; w.leaf([x, (far ? 0.3 : 0.16) + 0.1 * luck(i, 43) - (kind ? 0 : 0.08), z], [0, 1, 0.5], i, kind === 0 ? 0x4d7a33 : far ? 0xf1efe6 : [0xe98a2a, 0xd8483a, 0xf0c23c, 0xd9658c][i % 4], kind ? 0.055 : 0.11); }
  for (const [x, z] of [[-0.75, 0.3], [n + 0.75, 0.2]]) w.bush(x, 0.35, z, 0.5, 0.42, 0.45, 60, 0x3f5b2c);
  return w.done('brick');
}

// ---- The arts center: a church of 1921 of grey stone, with four white columns above the lawn of the park. ----

const ARTS = { mid: [-97, -77.8] as P2, look: 90 };
function artsCenter() {
  painted();
  const w = new Work(ARTS.mid, ARTS.look), X = -84.1, Zs = -70.1, Zn = -85.4, back = -112.5, stone = 0xc3c1b6, clay = 0xe6ddd2, F = 2, y1 = 6.05; w.homes = ['hall', 'hall', 'lit2']; w.share = 0.8; w.stand([-79.5, -78]);
  const W = w.on([X, Zs], [X, Zn]), mid = W / 2, p0 = mid - 5.3, p1 = mid + 5.3, out = 2.7;
  /** A window with teeth of brick around it. */
  const bricked = (x: number, a: number, y: number, h: number) => { const l = x - a / 2, r = x + a / 2; w.sash([l, r, y, y + h], 0.2, WHITE, 1, [0.5], [3, 6]); for (let i = 0; i * 0.3 < h + 0.3; i++) for (const e of sides) { const b = i % 2 ? 0.2 : 0.34, u = e < 0 ? l - b : r; w.flat('trim', clay, u, u + b, y - 0.05 + i * 0.3, y + 0.25 + i * 0.3, 0.025, 'bricks'); } w.flat('trim', clay, l - 0.3, r + 0.3, y + h, y + h + 0.3, 0.03, 'bricks'); w.box('trim', WHITE, l - 0.12, r + 0.12, y - 0.13, y, 0, 0.12); };
  const doors = [-3.15, 0, 3.15].map((x) => mid + x), eyes = [1.15, W - 1.15], stones = (l: number, holes: Hole[], deep: number) => { w.skin = 'stones'; w.wall('trim', stone, 0, l, -2, y1, holes, deep); w.skin = ''; }; stones(W, [...doors.map((x): Hole => [x - 0.88, x + 0.88, F, 5.3, true]), ...eyes.map((x): Hole => [x - 0.58, x + 0.58, 2.9, 5.2])], 0.22); eyes.forEach((x) => bricked(x, 1.16, 2.9, 2.3));
  for (const x of doors) { w.flat('trim', 0, x - 0.88, x + 0.88, F, 4.42, -0.2, 'door-white'); w.sash([x - 0.88, x + 0.88, 4.42, 5.3, true], 0.2, WHITE, 1, [], [3, 0]); w.ring('trim', clay, x, 4.42, 0.88, 1.26, 0, 0.03, 0, pi, 12, 'bricks'); for (const e of sides) w.flat('trim', clay, x + (e < 0 ? -1.13 : 0.88), x + (e < 0 ? -0.88 : 1.13), 3.2, 4.42, 0.025, 'bricks'); w.bar(IRON, [x, 5.95, 1.35], [x, 5.35, 1.35], 0.012, 3).turn('trim', 0, x, 1.35, [[0.02, 5.12], [0.2, 5.22], [0.22, 5.3]], 10, 'white').turn('trim', 0x4a4742, x, 1.35, [[0.23, 5.3], [0.05, 5.42]], 10); }
  // The porch: a floor, four columns, the beam and the gable.
  w.box('trim', 0xaba79b, p0 - 0.1, p1 + 0.1, -2, F, 0, out).box('trim', 0xbdb8aa, p0 - 0.2, p1 + 0.2, F - 0.16, F + 0.01, 0, out + 0.1);
  const columns = [0, 1, 2, 3].map((i) => p0 + 0.45 + ((p1 - p0 - 0.9) * i) / 3), column = (x: number, z: number) => w.box('trim', WHITE, x - 0.36, x + 0.36, F, F + 0.14, z - 0.36, z + 0.36, 'fklrt').turn('trim', WHITE, x, z, [[0.35, F + 0.14], [0.36, F + 0.24], [0.29, F + 0.3], [0.285, F + 1.4], [0.25, 5.62], [0.28, 5.66], [0.25, 5.7], [0.25, 5.76], [0.36, 5.88]], 18, 'even').box('trim', WHITE, x - 0.38, x + 0.38, 5.88, 6, z - 0.38, z + 0.38, 'fklrb');
  columns.forEach((x) => column(x, out - 0.4)); for (const x of [columns[0], columns[3]]) w.box('trim', WHITE, x - 0.28, x + 0.28, F, 6, 0, 0.14);
  w.box('trim', WHITE, p0 - 0.02, p1 + 0.02, 6, 7, 0, out - 0.06).box('trim', 0xdad4c6, p0 + 0.9, p1 - 0.9, 5.98, 6.02, 0.1, out - 0.85, 'b');
  const eave: P2[] = [[0, 0.98], [0.08, 1.02], [0.08, 1.12], [0.42, 1.16], [0.46, 1.3], [0.54, 1.4], [0, 1.42]].map(([a, b]): P2 => [a, b + 5.9]);
  w.lead('trim', WHITE, [[p0 - 0.02, 0], [p0 - 0.02, out - 0.06], [p1 + 0.02, out - 0.06], [p1 + 0.02, 0]], eave); w.teeth(WHITE, p0, p1, 6.92, 7.05, out, out + 0.36, 0.62, 0.34);
  const g0 = 7.32, top = 9.45, half = (p1 - p0) / 2 + 0.1; w.papered(stone, 'stones', mid - half, mid + half, g0, [mid], (x) => top - (Math.abs(x - mid) / half) * (top - g0), out - 0.12);
  for (const e of sides) { // the raking cornice, its blocks and the roof behind it
    const a: P2 = [mid + e * (half + 0.48), g0 - 0.02], b: P2 = [mid, top + 0.2], k = (z: number, y: number): [P3, P3] => e < 0 ? [[a[0], a[1] + y, z], [b[0], b[1] + y, z]] : [[b[0], b[1] + y, z], [a[0], a[1] + y, z]], band = (z: number, y: number, v: number, u: number, c = WHITE) => { const [s, t] = k(z, y), [p, q] = k(v, u); w.quad('trim', c, s, t, q, p); };
    band(out + 0.05, -0.28, out + 0.05, -0.1); band(out + 0.05, -0.1, out + 0.42, -0.06); band(out + 0.42, -0.06, out + 0.46, 0.13); band(out + 0.46, 0.13, -7.4, 0.14, 0xd9d8d2); band(out - 0.1, -0.28, out + 0.05, -0.28);
    for (let i = 1; i < 9; i++) { const t = i / 9.4, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - 0.1; w.box('trim', WHITE, x - 0.1, x + 0.1, y - 0.12, y + 0.05, out + 0.05, out + 0.36, 'flrb'); }
  }
  w.ring('trim', clay, mid, 8.12, 0.4, 0.62, out - 0.12, out - 0.07, 0, tau, 20, 'bricks').ring('trim', WHITE, mid, 8.12, 0.31, 0.41, out - 0.12, out - 0.04, 0, tau, 20).disc('glass', 0x5f7076, mid, 8.12, 0.32, out - 0.1, 0, tau, 20).night([mid - 0.29, mid + 0.29, 7.83, 8.41], out - 0.1, 'lit2'); for (const a of [0, 1, 2, 3]) { const c = Math.round(Math.cos((a * pi) / 2)), s = Math.round(Math.sin((a * pi) / 2)); w.box('trim', WHITE, mid + c * 0.55 - 0.1, mid + c * 0.55 + 0.1, 8.12 + s * 0.55 - 0.1, 8.12 + s * 0.55 + 0.1, out - 0.12, out); } w.flat('trim', WHITE, mid - 0.31, mid + 0.31, 8.105, 8.135, out - 0.06).flat('trim', WHITE, mid - 0.015, mid + 0.015, 7.81, 8.43, out - 0.06);
  // The long sides and the back. The ground climbs to the west, so the lower windows sink into it.
  const beam = (a: number, b: number) => w.flat('trim', WHITE, a ? a : -0.03, b === p0 ? b : b + 0.03, y1, 7, 0.03).box('trim', WHITE, a ? a : -0.1, b === p0 ? b : b + 0.1, y1 - 0.1, y1 + 0.06, 0, 0.1, 'fbt'); beam(0, p0); beam(p1, W);
  for (const [a, b] of [[[X, Zn], [back, Zn]], [[back, Zs], [X, Zs]]] as [P2, P2][]) {
    const l = w.on(a, b), n = 7, at = row(n, l - 5).map((x) => x + l / 2); stones(l, at.map((x): Hole => [x - 0.65, x + 0.65, 2.75, 5.3]), 0.22); beam(0, l); at.forEach((x, i) => { bricked(x, 1.3, 2.75, 2.55); if ((a[0] === X ? i : n - 1 - i) < 4) { w.box('trim', WHITE, x - 0.5, x + 0.5, 0.55, 1.35, 0, 0.05).flat('glass', 0x4e5a5e, x - 0.42, x + 0.42, 0.62, 1.28, 0.055).night([x - 0.42, x + 0.42, 0.62, 1.28], 0.055, i % 3 ? 'unlit' : 'lit1').box('trim', WHITE, x - 0.03, x + 0.03, 0.6, 1.3, 0.05, 0.08, 'flr'); } }); w.bar(WHITE, [0.4, -0.5, 0.1], [0.4, 6.1, 0.1], 0.05, 6).bar(WHITE, [l - 0.4, -0.5, 0.1], [l - 0.4, 6.1, 0.1], 0.05, 6);
  }
  const bl = w.on([back, Zn], [back, Zs]); stones(bl, [[bl / 2 - 0.7, bl / 2 + 0.7, 2.9, 5.2]], 0.2); beam(0, bl); bricked(bl / 2, 1.4, 2.9, 2.3);
  // A low roof of pale sheet on all four sides, cut off level at the top.
  w.on([X, Zs], [X, Zn]); const L = X - back, e0 = 0.55, pale = 0xcfcfc9; w.lead('trim', WHITE, [[W / 2, -L], [0, -L], [0, 0], [W, 0], [W, -L], [W / 2, -L]], eave);
  const q: P3[] = [[-e0, 7.32, e0], [W + e0, 7.32, e0], [W + e0, 7.32, -L - e0], [-e0, 7.32, -L - e0]], in_ = 6.4, t: P3[] = [[in_, 10, -in_], [W - in_, 10, -in_], [W - in_, 10, -L + in_], [in_, 10, -L + in_]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; w.quad('trim', pale, q[i], q[j], t[j], t[i]); const n = i % 2 ? 26 : 13; for (let k = 1; k < n; k++) { const s = k / n, mix = (a: P3, b: P3): P3 => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s + 0.02, a[2] + (b[2] - a[2]) * s], u = mix(q[i], q[j]), v = mix(t[i], t[j]); w.bar(0xb9b9b3, u, v, 0.025, 3); } } w.level('trim', pale, in_, W - in_, -L + in_, -in_, 10).box('trim', WHITE, in_ - 0.15, W - in_ + 0.15, 9.95, 10.18, -L + in_ - 0.15, -in_ + 0.15, 'fklrt');
  // A white upstand stands on the eaves, open only where the roof of the porch comes in.
  const up: P2[] = [[-0.02, 7.3], [0, 7.95], [0.07, 7.98], [0.07, 8.08], [-0.22, 8.1], [-0.22, 7.4]], u0 = p0 - 0.65, u1 = p1 + 0.65; w.lead('trim', WHITE, [[u1, -0.3], [W - 0.3, -0.3], [W - 0.3, 0.3 - L], [0.3, 0.3 - L], [0.3, -0.3], [u0, -0.3]], up).box('trim', WHITE, u0 - 0.02, u0, 7.3, 8.08, -0.52, -0.23, 'fkr').box('trim', WHITE, u1, u1 + 0.02, 7.3, 8.08, -0.52, -0.23, 'fkl');
  // On the north side a door under a white covered way.
  w.on([X, Zn], [back, Zn]); w.box('trim', WHITE, 3.86, 5.04, 0.2, 2.5, 0, 0.08).flat('trim', 0, 3.95, 4.95, 0.25, 2.4, 0.085, 'dark'); w.box('trim', WHITE, 3.55, 5.35, 2.72, 3.1, 0, 5.2, 'flrtb').box('trim', WHITE, 3.47, 5.43, 3.1, 3.2, 0, 5.28, 'flrtb'); for (const z of [2.5, 4.95]) for (const x of [3.7, 5.2]) w.box('trim', WHITE, x - 0.09, x + 0.09, -1, 2.72, z - 0.09, z + 0.09, 'fklr'); w.box('trim', 0xaba79b, 3.55, 5.35, -1, 0.22, 0, 1.2, 'flrt').level('trim', 0, 4.3, 4.6, 0.7, 1, 2.71, 'warm');
  w.on([X, Zs], [X, Zn]);
  // The stairs run down beside the porch to the north, behind a wall that ivy has taken.
  const s0 = 8.2, z0 = out + 0.1, z1 = out + 1.3; w.box('trim', 0xaba79b, 5.2, s0, -2, F, z0, z1); for (let i = 0; i < 14; i++) w.box('trim', 0xaba79b, s0 + i * 0.31, s0 + (i + 1) * 0.31, -2.2, F - (i + 1) * 0.17, z0, z1, 'frt');
  const high = (x: number) => (x < 4.6 ? 2.5 : x < 5.2 ? 3 : x < 7.6 ? 2.55 : x < 8.4 ? 3.1 : 2.65 - (x - 8.4) * 0.52); for (let i = 0; i < 1500; i++) { const x = 1.9 + 11 * luck(i, 21), y = -0.4 + (high(x) + 0.4) * luck(i, 22), over = luck(i, 23) > 0.8; w.leaf([x, over ? high(x) + 0.04 : y, z1 + (over ? -0.35 + 0.4 * luck(i, 24) : 0.12 + 0.12 * luck(i, 24))], over ? [0, 1, 0.2] : [0, 0.1, 1], i, luck(i, 25) > 0.8 ? 0x5a7a35 : 0x3a5a2a, 0.105); }
  for (let i = 0; i < 22; i++) { const a = 1.9 + i * 0.5, b = a + 0.5; w.quad('trim', 0x40592f, [a, -2, z1 + 0.1], [b, -2, z1 + 0.1], [b, high(b), z1 + 0.1], [a, high(a), z1 + 0.1]); w.quad('trim', 0x40592f, [a, high(a), z1 + 0.1], [b, high(b), z1 + 0.1], [b, high(b), z1 - 0.3], [a, high(a), z1 - 0.3]); }
  const rail = (a: P3, b: P3, n: number) => { for (const h of [0.12, 0.95]) w.bar(IRON, [a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.022); for (let i = 0; i <= n; i++) { const s = i / n, x = a[0] + (b[0] - a[0]) * s, y = a[1] + (b[1] - a[1]) * s, z = a[2] + (b[2] - a[2]) * s; w.bar(IRON, [x, y, z], [x, y + 0.95, z], i % 8 ? 0.01 : 0.022, 3); } };
  rail([p0 + 0.7, F, out - 0.4], [5.2, F, out - 0.4], 14); rail([s0, F, out - 0.4], [p1 - 0.7, F, out - 0.4], 18); rail([s0, F, z0 + 0.06], [s0 + 4.3, F - 2.38, z0 + 0.06], 24); for (const x of [p0 + 0.05, p1 - 0.05]) rail([x, F, 0.2], [x, F, out - 0.8], 9);
  for (const [x, z, r] of [[0.9, 1.3, 0.9], [2, 3.6, 0.8], [14.4, 1.4, 0.8]] as P3[]) w.bush(x, 0.75 * r, z, 0.85 * r, 1.15 * r, 0.8 * r, 130, 0x3d5c2e);
  // Its name on a board by the path.
  w.stand([-76.7, -84.2]); w.on([-76.7, -83.2], [-76.7, -85.2]); for (const x of [0.1, 1.9]) w.box('trim', 0x4a3a2c, x - 0.05, x + 0.05, -0.4, 1.3, -0.05, 0.05, 'fklrt'); w.box('trim', 0x26231f, 0.05, 1.95, 0.7, 1.2, 0.05, 0.1, 'fklrtb').flat('trim', 0, 0.1, 1.9, 0.82, 1.08, 0.105, 'arts');
  return w.done('ashlar');
}

// ---- Rainier and Edmunds: the lodge that became a cinema, the old state bank on one corner and the Toby Building with its bay on the other. ----

const EDMUNDS = { mid: [104, 105] as P2, look: 248 };
const LODGE: P2[] = [[89.1, 73.1], [94.3, 85.2], [125.7, 85.3], [125.8, 72.6]], BANK: P2[] = [[94.3, 85.2], [102.35, 105.05], [104.3, 106.4], [119.5, 106.4], [119.5, 96], [118.1, 96], [118.1, 85.3]], TOBY: P2[] = [[137.5, 124.6], [111.3, 124.6], [109.25, 127.6], [113.9, 139.9], [137.4, 140]];
/** Bulbs around the boards of the cinema: from which corner on in the painted mesh, and how many. */
function lodge(w: Work) {
  const [A, B, C, D] = LODGE, white = 0xe2ded3; w.stand([90.5, 79.8]); w.skin = 'laid'; const W = w.on(A, B), mid = W / 2, P = 1.15, pil = [0.24, 3.04, W - 4.19, W - 1.39], y1 = 7.8;
  const big: Hole[] = [[1.47, 2.96, 4.66, 7.7], [W - 2.96, W - 1.47, 4.66, 7.7], ...[0, 1, 2, 3].map((i): Hole => [4.27 + i * 1.2, 4.27 + i * 1.2 + 1.03, 4.66, 7.7])], hall: Hole = [4.19, W - 4.19, 0, 3.1];
  w.wall('trim', white, 0, W, -1.5, y1, [...big, hall, [1.6, 2.92, 1.1, 2.7], [W - 2.95, W - 1.5, 0, 2.6]], 0.26); for (const h of big) { w.sash(h, 0.2, BLUE, 1, [0.62, 0.7], [2, 0]); w.box('trim', white, h[0] - 0.08, h[1] + 0.08, 4.52, 4.66, 0, 0.1); }
  w.sash([1.6, 2.92, 1.1, 2.7], 0.16, 0x2c4c42, 2, []); w.flat('trim', 0, 1.75, 2.6, 1.95, 2.45, -0.06, 'open'); w.flat('trim', 0, W - 2.95, W - 1.5, 0.02, 2.6, -0.2, 'door-gold').box('trim', white, W - 3, W - 1.45, 2.6, 2.75, 0, 0.08);
  // Four pilasters with scrolls.
  for (const x of pil) {
    w.flat('trim', white, x, x + P, 0.95, 7.25, 0.26).box('trim', white, x, x + P, 0.95, 7.25, 0, 0.26, 'lr').box('trim', white, x - 0.1, x + P + 0.1, -1.5, 0.78, 0, 0.4, 'flrt').box('trim', white, x - 0.05, x + P + 0.05, 0.78, 0.95, 0, 0.33, 'flrt').box('trim', white, x - 0.02, x + P + 0.02, 7.25, 7.33, 0, 0.32); w.box('trim', white, x, x + P, 7.33, 7.66, 0, 0.3).box('trim', white, x - 0.12, x + P + 0.12, 7.66, y1, 0, 0.42);
    for (const e of sides) { const u = x + P / 2 + e * (P / 2 - 0.02); w.ring('trim', white, u, 7.42, 0.02, 0.23, 0, 0.42, 0, tau, 14).ring('trim', 0xbfb9ab, u, 7.42, 0.1, 0.14, 0.42, 0.44, 0, tau, 12).ring('trim', 0xbfb9ab, u, 7.42, 0, 0.05, 0.42, 0.45, 0, tau, 8); }
  }
  // The beam with the name, the cornice and the stepped top.
  w.box('trim', white, 0, W, y1, 8, 0, 0.3, 'flrtb').box('trim', white, 0, W, 8, 8.85, 0, 0.24, 'lrt').flat('trim', white, 0, W, 8, 8.82, 0.24, 'lodge'); const run: P2[] = [[0, -1], [0, 0], [W, 0], [W, -1]];
  w.lead('trim', white, run, [[0.24, 8.8], [0.3, 8.9], [0.3, 9.06], [0.52, 9.1], [0.6, 9.24], [0.74, 9.36], [0.78, 9.55], [0, 9.62]]).teeth(white, 0.05, W - 0.05, 8.9, 9.05, 0.3, 0.44, 0.3); w.flat('trim', white, 0, W, 9.5, 10.8, 0.02); w.plate('trim', white, [[3, 10.8], [W - 3, 10.8], [W - 3, 11.4], [3, 11.4]], -0.35, 0.02, white, true);
  for (const [a, b, y] of [[-0.06, 3, 10.8], [W - 3, W + 0.06, 10.8], [2.92, W - 2.92, 11.4]]) w.box('trim', BLUE, a, b, y, y + 0.2, -0.42, 0.12, 'fklrtb'); w.ring('trim', white, mid, 11.35, 0, 0.44, -0.2, 0.2, 0, tau, 20).ring('trim', BLUE, mid, 11.35, 0.33, 0.42, 0.2, 0.24, 0, tau, 20);
  // The way in lies back below the canopy, with posters between its doors.
  const z = -1.2, [h0, h1] = hall; w.flat('trim', 0xd8d2c3, h0, h1, 0, 3.1, z).level('trim', 0x7a4a3a, h0, h1, z, 0.3, 0.03).quad('trim', 0xe6e0d0, [h0, 3.1, z], [h1, 3.1, z], [h1, 3.1, 0], [h0, 3.1, 0]); for (const [x, e] of [[h0, 1], [h1, -1]]) { const a: P3 = [x, 0, e > 0 ? z : 0], b: P3 = [x, 0, e > 0 ? 0 : z]; w.quad('trim', white, a, b, [x, 3.1, b[2]], [x, 3.1, a[2]]); }
  for (const x of [h0 + 0.85, h1 - 0.85]) w.flat('trim', 0, x - 0.75, x + 0.75, 0.03, 2.45, z + 0.03, 'dark').box('trim', WINE, x - 0.82, x + 0.82, 2.45, 2.56, z, z + 0.08); w.box('trim', WINE, mid - 0.62, mid + 0.62, 0.03, 1.05, z, z + 0.5).flat('trim', 0, mid - 0.55, mid + 0.55, 1.05, 2.2, z + 0.3, 'bakery').box('trim', WINE, mid - 0.62, mid + 0.62, 2.2, 2.34, z, z + 0.5);
  [[pil[1] + 0.2, 0.42, 0], [pil[2] + 0.2, 0.42, 1]].forEach(([x, u, n]) => w.box('trim', 0xb08a3e, x, x + 0.75, 1.15, 2.25, u - 0.02, u + 0.02).flat('trim', 0, x + 0.05, x + 0.7, 1.2, 2.2, u + 0.025, `poster${n}`));
  // The canopy, two boards with running bulbs, and the upright sign between them.
  const c0 = 3.3, c1 = W - 0.25, sign = 8.62, ring: P2[] = [[c0, 0.1], [c0, 1.75], [c1, 1.75], [c1, 0.1]]; w.box('trim', 0xd9d2c0, c0, c1, 3.14, 3.18, 0, 1.72, 'b'); w.lead('trim', BLUE, ring, [[0, 3.14], [0.06, 3.18], [0.06, 3.52], [0, 3.56]]).level('trim', 0x37506a, c0, c1, 0, 1.75, 3.56); w.flat('trim', 0, 5.4, 11, 3.19, 3.5, 1.815, 'canopy');
  for (let i = 0; i < 14; i++) for (const u of [0.45, 1.25]) w.level('trim', 0, c0 + 0.5 + i * 0.66, c0 + 0.62 + i * 0.66, u, u + 0.12, 3.13, 'warm'); for (const x of [c0 + 0.6, sign, c1 - 0.6]) w.bar(IRON, [x, 3.5, 1.6], [x, 6.3, 0.02], 0.018);
  const boards: [number, number, string][] = [[3.75, 8.3, 'board0'], [8.95, 12.2, 'board1']], rim: P3[] = [];
  for (const [a, b, n] of boards) { w.box('trim', WINE, a, b, 3.62, 5.16, 0.75, 1.1, 'fklrtb').flat('trim', 0, a + 0.14, b - 0.14, 3.76, 5.02, 1.11, n); const m = Math.round((b - a) / 0.21); for (let i = 0; i < m; i++) rim.push([a + ((b - a) * (i + 0.5)) / m, 3.69, 1.12]); for (let i = 0; i < 6; i++) rim.push([b - 0.07, 3.8 + i * 0.22, 1.12]); for (let i = 0; i < m; i++) rim.push([b - ((b - a) * (i + 0.5)) / m, 5.09, 1.12]); for (let i = 0; i < 6; i++) rim.push([a + 0.07, 4.9 - i * 0.22, 1.12]); }
  const s0 = sign - 0.3, s1 = sign + 0.3, dome = (r: number): P2[] => [[s0, 3.56], [s1, 3.56], ...Array.from({ length: 9 }, (_, i): P2 => [sign + Math.cos((i / 8) * pi) * r, 6.15 + Math.sin((i / 8) * pi) * r])]; w.plate('trim', WINE, dome(0.3), 0.35, 1.75, 0xb8893c, true); for (const e of sides) w.quad('trim', 0, e > 0 ? [s1 + 0.01, 3.7, 1.7] : [s0 - 0.01, 3.7, 0.4], e > 0 ? [s1 + 0.01, 3.7, 0.4] : [s0 - 0.01, 3.7, 1.7], e > 0 ? [s1 + 0.01, 6.15, 0.4] : [s0 - 0.01, 6.15, 1.7], e > 0 ? [s1 + 0.01, 6.15, 1.7] : [s0 - 0.01, 6.15, 0.4], 'cinema'); w.flat('trim', 0, s0 + 0.02, s1 - 0.02, 3.7, 6.35, 1.76, 'cinema');
  const from = w.size('trim'), out: P3[] = [0, 1, 2, 3].map(() => [0, 0, 1]); for (const [x, y, v] of rim) { const r = 0.045; for (const [a, b] of [[-r, -r], [r, -r], [r, r], [-r, r]].map((p, i, l) => [p, l[(i + 1) % 4]])) w.quad('trim', 0, [x + a[0], y + a[1], v], [x + b[0], y + b[1], v], [x, y, v + 0.06], [x, y, v + 0.06], 'warm', out); }
  // The plain sides, the back and the roof.
  const l = w.on(D, A), small = [6, 13, 20, 27].map((x): Hole => [x - 0.6, x + 0.6, 5.2, 7]); w.wall('trim', white, 0, l, -1.5, 10.2, small, 0.18); small.forEach((h) => w.sash(h, 0.16, BLUE, 1, [0.5], [2, 0])); w.box('trim', BLUE, 0, l - 0.36, 10.2, 10.34, -0.3, 0.06, 'fklrtb').box('trim', 0x55595a, 22, 23.2, 0, 2.2, 0, 0.05).flat('trim', white, l - 0.36, l + 0.02, 10.2, 10.8, 0).flat('trim', white, l - 0.01, l + 0.02, 9.5, 10.2, 0).box('trim', 0x7d8284, 10.2, 11.4, 2.6, 3.5, 0, 0.7);
  w.mass('trim', 0xcfcabd, LODGE, -1.5, 10.2, 0x75726c, 0.5, [0, 3]); w.on(B, C); w.box('trim', BLUE, 0.36, 31, 10.2, 10.34, -0.3, 0.06, 'fklrtb').flat('trim', white, -0.02, 0.36, 10.2, 10.8, 0); w.on(A, B); w.flat('trim', white, 0.03, W - 0.03, 9.8, 10.8, -0.35).box('trim', 0x9b9d9a, 5, 7, 9.7, 11, -14, -12, 'fklrt').box('trim', 0x8d8f8c, 8, 9.2, 9.7, 10.6, -20, -18.6, 'fklrt');
  w.skin = ''; return [from, rim.length] as const;
}

function bank(w: Work) {
  const [A, K, L, E] = BANK, brick = 0x412927, cream = 0xe0dac8, brown = 0x3f2a22, stripe = 0x24564a, y = 4.1, eave = 6.9; w.stand([100, 97.5]);
  /** A front above the shops: d two sashes, s a small window. awn: with a striped awning. */
  const upper = (l: number, at: [number, 'd' | 's' | 'o', boolean?][], low = y) => {
    const holes = at.map(([x, k]): Hole => k === 'd' ? [x - 0.95, x + 0.95, 4.85, 6.35] : k === 'o' ? [x - 0.5, x + 0.5, 4.85, 6.35] : [x - 0.36, x + 0.36, 5.3, 6.2]); w.wall('wall', brick, 0, l, low, 8, holes, 0.18);
    at.forEach(([, k, awn], i) => { const h = holes[i]; w.sash(h, 0.14, WHITE, k === 'd' ? 2 : 1, [0.5], k === 's' ? [2, 0] : [0, 0]); w.box('trim', cream, h[0] - 0.12, h[1] + 0.12, h[2] - 0.13, h[2], 0, 0.1); for (const u of [h[0] - 0.17, h[1] + 0.03]) w.box('trim', cream, u, u + 0.14, h[3] - 0.02, h[3] + 0.13, 0, 0.04); if (awn) w.awning(h[0] - 0.08, h[1] + 0.08, 6.05, 6.62, 0.75, stripe, 0xeae5d6, 0.16); });
  };
  const W = w.on(A, K); upper(W, [[1.9, 'd'], [5, 's'], [7.4, 'd'], [10.3, 's'], [12.8, 'd'], [16, 's'], [19, 'd']]);
  const shops: [number, number, string, string, number, number, string][] = [[0, 5.3, 'books', 's-books', 0.5, 0x33454a, 'dark'], [5.3, 10.7, 'market', 's-ice', 0.08, 0x8a3a4a, 'door-white'], [10.7, 16.1, 'books', 's-records', 0.92, brown, 'dark'], [16.1, W, 'cafe', 's-coffee', -1, brown, 'dark']];
  for (const [a, b, room, sign, door, frame, leaf] of shops) { w.shop(a, b, 3.5, { paint: cream, frame, room, door: door < 0 ? undefined : door, leaf, panes: 5, open: sign === 's-records', poster: sign === 's-books' ? 2 : undefined }); const m = (a + b) / 2; w.flat('trim', 0, m - 1.25, m + 1.25, 3.56, 4.02, 0.2, sign); for (const x of [a, b]) w.box('trim', cream, x - 0.2, x + 0.2, -1.4, 3.5, 0, 0.12, 'flr').box('trim', cream, x - 0.26, x + 0.26, -1.4, 0.42, 0, 0.18, 'flrt').box('trim', cream, x - 0.26, x + 0.26, 3.3, 3.5, 0, 0.18); for (const x of [m - 0.8, m + 0.8]) w.bar(IRON, [x, 4.35, 0.1], [x, 4.45, 0.55], 0.015).turn('trim', IRON, x, 0.6, [[0.12, 4.28], [0.03, 4.42]], 8).level('trim', 0, x - 0.07, x + 0.07, 0.53, 0.67, 4.29, 'warm'); }
  // The cut corner with the door.
  const c = w.on(K, L); w.shop(0, c, 3.5, { paint: cream, frame: brown, room: 'cafe', door: 0.5, panes: 2 }); w.flat('wall', brick, 0, c, y, 8); w.flat('trim', 0, c / 2 - 0.8, c / 2 + 0.8, 3.58, 4, 0.2, 's-coffee');
  const S = w.on(L, E); upper(S, [[1.9, 'o', true], [4.7, 's'], [7.5, 'd', true], [10, 's'], [11.5, 's'], [13.5, 'd', true]]); w.shop(0, 7.2, 3.5, { paint: cream, frame: brown, room: 'cafe', panes: 8, open: true }); w.wall('wall', brick, 7.2, S, -1.4, y, [[12.4, 13.7, 0, 2.7]], 0.5).flat('trim', 0, 12.4, 13.7, 0, 2.7, -0.4, 'dark').box('trim', cream, 12.2, 13.9, 2.7, 2.9, 0, 0.1).box('trim', 0x2b4a6b, 8.6, 9.2, 0, 1.25, 0.2, 0.7).box('trim', 0xa3261f, 9.4, 9.85, 0, 1.15, 0.2, 0.6).box('trim', 0xb8982f, 10, 10.45, 0, 1.15, 0.2, 0.6);
  // Belts of cream all the way around both fronts, then the plain back and the roof.
  const street = [A, K, L, E]; w.around(cream, street, [[0, 3.48], [0.16, 3.52], [0.16, 4.02], [0.3, 4.08], [0.34, 4.18], [0, 4.24]]).around(cream, street, [[0, eave], [0.12, eave + 0.04], [0.12, eave + 0.24], [0.3, eave + 0.32], [0.32, eave + 0.44], [0, eave + 0.48]]).around(cream, street, [[0, 7.96], [0.06, 7.98], [0.06, 8.1], [-0.34, 8.12], [-0.34, 7.2]]);
  w.mass('wall', brick, BANK, -1.4, 8, 0x6f6c66, 0.8, [0, 1, 2]); w.on(A, K); w.box('trim', 0x9a9d9a, 6, 7.6, 7.2, 8.3, -9, -7.4, 'fklrt').turn('trim', 0x8b8e8c, 13, -8, [[0.2, 7.2], [0.2, 8.5], [0.32, 8.6], [0.32, 8.75], [0.02, 8.9]], 8);
}

function toby(w: Work) {
  const [E, P, Q, S] = TOBY, brick = 0x522a2b, stone = 0xc9b48c, cream = 0xd8cbae, tan = 0xab8a66, c: P2 = [110.15, 125.9], r = 2.4, top = 10.75; w.stand([111, 132.5]);
  const bay = [0, 1, 2, 3, 4, 5].map((i): P2 => { const a = -0.572 - i * 0.7725; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; });
  /** Flat arches of pale stone over the windows, and the frames in them. */
  const rows = (at: number[], x0: number, x1: number, half = 0.55) => { const holes = at.flatMap((x): Hole[] => [[x - half, x + half, 4.95, 6.85], [x - half, x + half, 8.15, 10.05]]); w.wall('wall', brick, x0, x1, 4.15, top, holes, 0.2); for (const h of holes) { w.sash(h, 0.15, cream, 1, [0.5], [0, 0]); w.plate('trim', stone, [[h[0] - 0.1, h[3]], [h[1] + 0.1, h[3]], [h[1] + 0.24, h[3] + 0.42], [h[0] - 0.24, h[3] + 0.42]], 0, 0.05); w.box('trim', stone, h[0] - 0.12, h[1] + 0.12, h[2] - 0.13, h[2], 0, 0.1); } };
  const quoins = (x: number, e: number) => { for (let i = 0; i < 18; i++) { const k = i % 2 ? 0.36 : 0.6, y = 4.3 + i * 0.35; w.box('trim', stone, e > 0 ? x : x - k, e > 0 ? x + k : x, y, y + 0.33, 0, 0.04, 'flrtb'); } };
  // Along Rainier: three pairs of windows above shops of tan wood.
  let l = w.on(bay[5], S); rows([2.35, 3.95, 6.55, 8.15, 10.75, 12.35].map((x) => x * (l / 14.3)), 0, l, 0.56); quoins(0.16, 1); quoins(l, -1);
  const g = w.on(Q, S); w.shop(0, 4.3, 3.8, { paint: tan, frame: tan - 0x181410, room: 'books', tiles: true, panes: 5, poster: 3 }).shop(4.3, 8.7, 3.8, { paint: tan, frame: tan - 0x181410, room: 'market', tiles: true, panes: 6 }).shop(8.7, g, 3.8, { paint: tan, frame: tan - 0x181410, room: 'cafe', tiles: true, panes: 6, door: 0.42, leaf: 'door-gold', open: true }); w.flat('trim', 0, 0.5, 2.1, 2.36, 2.74, -0.12, 's-toys').flat('trim', 0, 4.8, 6.4, 2.36, 2.74, -0.12, 's-flowers');
  // The corner: the door stands below the bay.
  const d = w.on(P, Q); w.shop(0, d, 3.8, { paint: tan, frame: tan - 0x181410, room: 'books', door: 0.5, leaf: 'door-gold', panes: 4, tiles: true });
  // Along Edmunds: single windows, the fire stairs, a side door and one more shop at the far end.
  l = w.on(E, bay[0]); const at = row(10, l - 2.4).map((x) => x + l / 2); rows(at, 0, l, 0.5); quoins(0, 1); quoins(l - 0.1, -1);
  const f = w.on(E, P); w.wall('wall', brick, 7.4, f - 6.6, -1.4, 4.15, [[9, 10.2, 0, 2.7], [12, 13.2, 1.2, 2.8], [15.4, 16.6, 1.2, 2.8]], 0.3); w.flat('trim', 0, 9, 10.2, 0, 2.7, -0.28, 'dark').box('trim', cream, 8.7, 10.5, 2.75, 3.1, 0, 0.3).box('trim', cream, 8.55, 10.65, 3.1, 3.25, 0, 0.45); for (const x of [12, 15.4]) w.sash([x, x + 1.2, 1.2, 2.8], 0.2, cream, 1, [0.5]); w.shop(0, 7.4, 3.8, { paint: cream, frame: 0x6a6f5a, room: 'bakery', door: 0.5, leaf: 'door-gold', panes: 9 }).shop(f - 6.6, f, 3.8, { paint: tan, frame: tan - 0x181410, room: 'books', panes: 8, tiles: true }); w.flat('trim', 0, 2.5, 4.9, 3.3, 3.76, 0.14, 's-bakery');
  const fx = f - 5.4; for (const y of [7.55, 4.42]) { w.box('trim', IRON, fx - 1.9, fx + 1.5, y - 0.07, y, 0, 1.05, 'flrtb'); for (const h of [0.5, 0.95]) w.bar(IRON, [fx - 1.9, y + h, 1.03], [fx + 1.5, y + h, 1.03], 0.02).bar(IRON, [fx - 1.9, y + h, 0], [fx - 1.9, y + h, 1.03], 0.02).bar(IRON, [fx + 1.5, y + h, 0], [fx + 1.5, y + h, 1.03], 0.02); for (let i = 0; i < 13; i++) w.bar(IRON, [fx - 1.9 + i * 0.283, y, 1.03], [fx - 1.9 + i * 0.283, y + 0.95, 1.03], 0.011, 3); for (const e of [-1.7, 1.3]) w.bar(IRON, [fx + e, y - 0.05, 0.95], [fx + e, y - 0.85, 0.02], 0.025); } for (const x of [0.55, 0.95]) w.bar(IRON, [fx + x, 3.4, 0.9], [fx + x, top + 1.3, 0.9], 0.018); for (let y = 3.6; y < top + 1.2; y += 0.34) w.bar(IRON, [fx + 0.55, y, 0.9], [fx + 0.95, y, 0.9], 0.011, 3);
  // The bay: two storeys of painted wood, five sides, one window in each.
  for (let i = 0; i < 5; i++) {
    const b = w.on(bay[i], bay[i + 1]), h: Hole[] = [[0.38, b - 0.38, 5, 7], [0.38, b - 0.38, 8.2, 10.15]]; w.wall('trim', cream, 0, b, 4.15, top, h, 0.12); for (const q of h) { w.sash(q, 0.12, tan, 1, [0.5], [0, 0], 0, 0x5b6d73); w.box('trim', cream, q[0] - 0.16, q[1] + 0.16, q[2] - 0.14, q[2], 0, 0.09); }
    for (const [y0, y1] of [[4.35, 4.75], [7.35, 7.92]]) { w.box('trim', cream, 0.3, b - 0.3, y0, y1, 0, 0.035, 'flrtb').flat('trim', cream - 0x151515, 0.4, b - 0.4, y0 + 0.08, y1 - 0.08, 0.037); } for (const x of [0, b]) for (const y of [7.12, 10.3]) w.box('trim', cream, x - 0.12, x + 0.12, y, y + 0.14, 0, 0.1); w.teeth(cream, 0, b, 10.38, 10.6, 0, 0.09, 0.3, 0.5);
  }
  // The belt above the shops swells out under the bay, the eaves run around everything.
  const belt: P2[] = [E, bay[0], ...bay.slice(1, 5), bay[5], S]; w.around(cream, belt, [[0, 3.74], [0.12, 3.8], [0.12, 3.95], [0.34, 4.06], [0.36, 4.2], [0, 4.34]]); w.around(cream, belt, [[0, top - 0.1], [0.1, top - 0.05], [0.12, top + 0.08], [0.5, top + 0.18], [0.56, top + 0.34], [0.62, top + 0.52], [0.56, top + 0.6], [-0.4, top + 0.66]]); for (const [p, q] of [[E, bay[0]], [bay[5], S]]) { const n = w.on(p, q); w.teeth(brick - 0x100806, 0, n, top - 0.42, top - 0.1, 0, 0.1, 0.34, 0.5, 'wall'); }
  w.lid(0xb9a57e, [...bay, Q, P], 3.8, true); w.mass('wall', brick, TOBY, -1.4, top + 0.5, 0x6b6862, 0.4, [0, 1, 2]); w.lid(0x6b6862, bay, top + 0.62); w.on(E, bay[0]); for (const [x, z] of [[7, -4], [15, -9]]) w.box('wall', 0x6b352c, x, x + 1.1, top, top + 1.7, z, z + 0.9, 'fklrt').box('trim', 0xa39a86, x - 0.08, x + 1.18, top + 1.7, top + 1.85, z - 0.08, z + 0.98, 'fklrt');
}
function edmunds() {
  painted(); const w = new Work(EDMUNDS.mid, EDMUNDS.look), bulbs = lodge(w); bank(w); toby(w);
  // What stands on the pavement.
  const at = (x: number, z: number) => { w.stand([x, z]); w.on([x, z], [x + 0.36, z + 0.93]); }; for (const [x, z, k] of [[88.1, 83, 0], [96.2, 105, 1], [107, 131.8, 1], [113.3, 150.5, 0]]) { at(x, z); w.lamp(0, 0, false, !!k); }
  at(86.5, 76.4); w.bench(0, 0, 0x9a2720); at(109.5, 137.6); w.bench(0, 0, 0x3c3630); for (const [x, z] of [[86.9, 80.8], [90.6, 90], [94.2, 100], [105.3, 126.5], [108.1, 134.9], [110.9, 143.2]]) { at(x, z); w.post(0, 0); } for (const [x, z] of [[95.7, 90.8], [100.7, 102.8], [109.8, 131.1], [112.3, 138.1]]) { at(x, z); w.tub(0, 0); }
  for (const [x, z, n] of [[99.2, 101.2, 's-coffee'], [110.8, 134.6, 's-flowers']] as [number, number, string][]) { at(x, z); for (const e of sides) w.quad('trim', 0x2a2622, [-0.28, 0, e * 0.26], [0.28, 0, e * 0.26], [0.24, 0.95, 0], [-0.24, 0.95, 0]); w.quad('trim', 0, [-0.24, 0.42, 0.155], [0.24, 0.42, 0.155], [0.23, 0.72, 0.072], [-0.23, 0.72, 0.072], n); }
  const o = w.done('brick'); o.userData.bulbs = bulbs; return o;
}
/** Every third bulb around the boards is dark, and the dark ones run. */
function run(o: THREE.Object3D, time: number) {
  const now = Math.floor(time * 7) % 3; if (o.userData.now === now) return; o.userData.now = now;
  const [from, n] = o.userData.bulbs as [number, number], at = trimOf(o).geometry.attributes.uv as THREE.BufferAttribute, [on, off] = ['warm', 'dim'].map((k) => { const [a, b, c, d] = cells.get(k)!; return [(a + c) / 2, (b + d) / 2]; });
  for (let i = 0; i < n; i++) { const [u, v] = i % 3 === now ? off : on; for (let k = from + i * 24; k < from + i * 24 + 24; k++) at.setXY(k, u, v); }
  at.clearUpdateRanges(); at.addUpdateRange(from * 2, n * 48); at.needsUpdate = true;
}

// ---- Rainier at Ferdinand: the brick corner with its round white bay, the street clock, and the row of small shops beside it. ----

const FERDINAND = { mid: [96, 178] as P2, look: 70 };
function ferdinand() {
  painted();
  const w = new Work(FERDINAND.mid, FERDINAND.look), dir: P2 = [-0.339, -0.941], along = (d: number): P2 => [107.2 + dir[0] * d, 194 + dir[1] * d], brick = 0x664a48, wine = 0x4a2e38, cream = 0xe0d9c5, tin = GREEN, N = along(14), y = 4.25, top = 8.75, crown = top + 0.5, deep: P2 = [83.1, 195.65];
  w.stand([106.2, 190]); const R = 1.75, c0 = along(R * 1.18), s0: P2 = [106.5 - R * 1.1, 195.67], W = w.on(c0, N); // the front along Rainier
  const third = (x: number): Hole[] => [[x - 1.3, x - 0.72, 5.25, 7.4], [x - 0.6, x + 0.6, 5.25, 7.4], [x + 0.72, x + 1.3, 5.25, 7.4]], single = (x: number): Hole => [x - 0.42, x + 0.42, 5.25, 7.3], front: Hole[] = [...third(1.95), single(4.35), ...third(6.4), single(8.5), ...third(10.4)];
  w.wall('wall', brick, 0, W, y, top - 0.3, front, 0.2); for (const h of front) w.sash(h, 0.16, wine, 1, [0.62], [0, 0]); for (const x of [1.95, 6.4, 10.4]) w.box('trim', brick - 0x140a08, x - 1.45, x + 1.45, 5.1, 5.25, 0, 0.1); for (const x of [4.35, 8.5]) w.box('trim', brick - 0x140a08, x - 0.55, x + 0.55, 5.1, 5.25, 0, 0.1); for (const x of [2.35, 10.8]) w.box('trim', 0xb6b2a6, x - 0.33, x + 0.33, 5.3, 5.75, 0, 0.35).flat('trim', 0x6d6a62, x - 0.27, x + 0.27, 5.36, 5.69, 0.352);
  const arch: P2[] = [[0, top - 0.3], [W, top - 0.3], [W, top + 0.15], [8.1, top + 0.15], [8.1, top + 0.3], ...Array.from({ length: 9 }, (_, i): P2 => [6.4 + Math.cos((i / 8) * pi) * 1.35, top + 0.35 + Math.sin((i / 8) * pi) * 0.95]), [4.7, top + 0.3], [4.7, top + 0.15], [1.3, top + 0.15], [1.08, top + 0.22], [0.95, top + 0.42], [0.76, crown], [0, crown]];
  /** Plum sheet along the top of a wall, from right to left. */
  const cope = (p: P2[]) => p.slice(1).forEach((b, i) => { const a = p[i], k = 0.09; w.quad('trim', wine, [a[0], a[1] + 0.02, 0.08], [a[0], a[1] + 0.02, -0.42], [b[0], b[1] + 0.02, -0.42], [b[0], b[1] + 0.02, 0.08]).quad('trim', wine, [b[0], b[1] - k, 0.08], [a[0], a[1] - k, 0.08], [a[0], a[1] + 0.02, 0.08], [b[0], b[1] + 0.02, 0.08]); });
  w.plate('wall', brick, arch, -0.35, 0.001, brick, true); cope(arch.slice(2));
  for (const [a, b] of [[0.15, 4.2], [8.75, W - 0.05]]) { w.lead('trim', cream, [[a, 0], [a, 0.001], [b, 0.001], [b, 0]], [[0, 7.62], [0.08, 7.66], [0.08, 7.86], [0.42, 7.98], [0.46, 8.14], [0.56, 8.24], [0, 8.34]]).teeth(cream, a + 0.1, b - 0.1, 7.72, 7.94, 0.08, 0.34, 0.5, 0.34); }
  // Shops below the green canopy, a row of small panes above it.
  w.shop(0, 4.1, 3.05, { paint: wine, frame: 0x2a2024, room: 'market', panes: 1, low: 0.5, poster: 4 }).shop(4.1, 8.2, 3.05, { paint: wine, frame: 0x2a2024, room: 'bakery', door: 0.45, panes: 1, low: 0.5 }).shop(8.2, W, 3.05, { paint: wine, frame: 0x2a2024, room: 'books', door: 0.2, panes: 1, low: 0.5, open: true }); w.wall('trim', wine, 0, W, 3.05, y, [[0.1, W - 0.1, 3.42, 4.05]], 0.12).sash([0.1, W - 0.1, 3.42, 4.05], 0.1, wine, 13, [], [0, 0], 0, undefined, 'strip');
  w.box('trim', wine, -0.05, W, y - 0.04, y + 0.1, 0, 0.1); for (const x of [1, 3.4, 5.8, 8.2, 10.6]) w.bar(0x8d7a78, [x, 3.3, 1.9], [x, 5.05, 0.02], 0.016, 3).ring('trim', tin, x, 3.24, 0, 0.2, 1.86, 1.96, 0, pi, 8);
  // The bay on the corner is white and round. Its windows are flat panes in plum frames: two above, three each in the band and at the street.
  const cuts = 24, white = 0xf1efe8, hub: P2 = [107.35, 195.75], part = (i: number) => (i < cuts / 2 ? (1.16 * i) / cuts : 0.16 + (0.84 * i) / cuts), curve = (t: number, k: 0 | 1) => s0[k] * (1 - t) ** 2 + 2 * (1 - t) * t * hub[k] + c0[k] * t * t, turn = Array.from({ length: cuts + 1 }, (_, i): P2 => [curve(part(i), 0), curve(part(i), 1)]);
  for (let i = 0; i < cuts; i++) {
    // The light follows the true curve, not the flat pieces it is made of.
    const [p, q] = [turn[i], turn[i + 1]], l = w.on(p, q), way = Math.atan2(q[0] - p[0], q[1] - p[1]), lean = (k: number): P3 => { const t = part(k), [x, z] = [0, 1].map((m) => (1 - t) * (hub[m] - s0[m]) + t * (c0[m] - hub[m])), a = Math.atan2(x, z) - way; return [Math.sin(a), 0, Math.cos(a)]; }, a = lean(i), b = lean(i + 1);
    for (const [c, u, v] of [[white, y, 5.32], [white, 7.4, crown], [white, -1.4, 0.55], [wine, 3, 3.42], [wine, 4.05, y]]) w.quad('trim', c, [0, u, 0], [l, u, 0], [l, v, 0], [0, v, 0], 'even', [a, b, b, a]);
  }
  for (const v of [5.32, 7.32]) w.around(wine, turn, [[-0.4, v], [0.05, v], [0.05, v + 0.08], [-0.4, v + 0.08]]); w.around(white, turn, [[0, 0.5], [0.02, 0.56], [-0.2, 0.56]]).around(wine, turn, [[-0.2, 3], [0.02, 3], [0.02, 3.06]]).around(wine, turn, [[-0.2, 3.42], [0.03, 3.42], [0.03, 3.36]]).around(wine, turn, [[0.03, 4.12], [0.03, 4.05], [-0.2, 4.05]]).around(wine, turn, [[0, crown - 0.07], [0.08, crown - 0.07], [0.08, crown + 0.02], [-0.42, crown + 0.02], [-0.42, top - 0.3]]);
  for (const k of [0, 12]) { const l = w.on(turn[k], turn[k + 12]); for (const [a, b] of [[0, 0.16], [l - 0.16, l]]) w.box('trim', wine, a, b, 5.38, 7.34, -0.12, 0.05, 'flr'); w.box('trim', wine, 0.1, l - 0.1, 7.2, 7.34, -0.12, 0.04, 'fb').sash([0.16, l - 0.16, 5.42, 7.24], 0.06, 0xd8d3cb, 1, [0.24, 0.76], [0, 0], 0, 0x64777c, k ? 'lit0' : 'lit3'); }
  for (const k of [0, 8, 16]) { const l = w.on(turn[k], turn[k + 8]); w.view('cafe', 0.05, l - 0.05, 0.55, 3, -0.02, k / 16); w.sash([0.05, l - 0.05, 3.42, 4.05], 0.02, wine, 1, [], [0, 0], 0, 0x55656a, 'strip'); for (const x of [0, l]) w.box('trim', wine, x - 0.06, x + 0.06, 0.55, 3, -0.04, 0.05, 'flr'); }
  // Along Ferdinand: a long wall of brick with windows above, two green awnings below.
  const l = w.on(deep, s0), high = [2, 4.4, 6.9, 8.6, 11.1, 12.9, 15.3, 17.3, 19.6].map((x): Hole => [x - 0.48, x + 0.48, 5.25, 7.3]), lower: Hole[] = [[3, 4.3, 0, 2.5], [8.6, 9.6, 1.4, 2.7], [13.4, 14.7, 0, 2.5], [17.8, 18.8, 1.4, 2.7]]; w.wall('wall', brick, 0, l, -1.4, top + 0.15, [...high, ...lower], 0.2); for (const h of [...high, lower[1], lower[3]]) { w.sash(h, 0.16, wine, 1, [0.5]); w.box('trim', brick - 0x140a08, h[0] - 0.1, h[1] + 0.1, h[2] - 0.13, h[2], 0, 0.08); } for (const h of [lower[0], lower[2]]) w.flat('trim', 0, h[0], h[1], 0, 2.5, -0.18, 'dark').awning(h[0] - 0.35, h[1] + 0.35, 2.45, 3.75, 1.05, tin, tin, 0.12);
  w.box('trim', wine, 0, l - 1.3, top + 0.15, top + 0.27, -0.35, 0.08, 'fklrtb'); const rise: P2[] = [[l, crown], [l - 0.76, crown], [l - 0.95, top + 0.42], [l - 1.08, top + 0.22], [l - 1.3, top + 0.15]]; w.plate('wall', brick, [[l - 1.3, top + 0.14], [l, top + 0.14], ...rise.slice(0, 4)], -0.35, 0.001, brick, true); cope(rise); w.lead('trim', cream, [[11.6, 0], [11.6, 0.001], [l, 0.001]], [[0, 7.72], [0.08, 7.76], [0.08, 7.92], [0.4, 8.04], [0.52, 8.28], [0, 8.36]]).teeth(cream, 11.7, l, 7.8, 8, 0.08, 0.34, 0.55, 0.34); for (const x of [6.9, 12.9]) w.box('trim', 0xb6b2a6, x - 0.33, x + 0.33, 5.3, 5.75, 0, 0.35);
  w.around(tin, [[96, 195.66], ...turn, along(13.6)], [[1.9, 2.98], [1.98, 3], [1.98, 3.22], [1.9, 3.26], [0, 3.34]]).around(0x9a8d72, [[96, 195.66], ...turn, along(13.6)], [[0, 2.98], [1.9, 2.98]]);
  const house: P2[] = [deep, s0, ...turn.slice(1), N, [83.1, 181]]; w.mass('wall', brick, house, -1.4, top + 0.15, 0x6d6a64, 0.5, Array.from({ length: cuts + 2 }, (_, i) => i)); w.on(deep, s0); w.box('trim', 0x9b9e9b, 8, 10, top - 0.35, top + 0.9, -6, -4.2, 'fklrt');

  // The next house: brown brick, one storey, a dark canopy.
  const shops = (from: number, to: number) => { w.stand(along((from + to) / 2)); return w.on(along(from), along(to)); }, umber = 0x5b4238; let n = shops(14, 23.6);
  w.wall('wall', umber, 0, n, 3.6, 5.5, [[0.5, n - 0.5, 3.72, 4.4]], 0.14).sash([0.5, n - 0.5, 3.72, 4.4], 0.12, IRON, 9, []); w.shop(0, 4.8, 3.6, { paint: 0x5b4234, frame: IRON, room: 'cafe', door: 0.95, panes: 1 }).shop(4.8, n, 3.6, { paint: 0x5b4234, frame: IRON, room: 'bar', panes: 1, open: true }); w.box('trim', 0x2b2f2c, 0.1, n - 0.1, 3.2, 3.42, 0, 1.7).box('trim', 0x51382b, -0.02, n + 0.02, 5.5, 5.64, -0.3, 0.1, 'fklrtb').teeth(umber - 0x101010, 0.1, n - 0.1, 5.1, 5.3, 0, 0.07, 0.4, 0.5, 'wall'); for (const x of [1, 4.8, 8.6]) w.bar(IRON, [x, 3.42, 1.6], [x, 4.75, 0.02], 0.014, 3);
  const back = (from: number, to: number, h: number, col: number, kind: Kind, west = 83.1) => w.mass(kind, col, [along(from), along(to), [west, along(to)[1]], [west, along(from)[1]]], -1.4, h, 0x7a7770, 0.5, [0]); back(14, 23.6, 5.5, umber, 'wall');
  // Two pale fronts with a stepped top: the bakery in red, the shop beside it in black.
  n = shops(23.6, 39.5); const pale = 0xd6cfc0, red = 0xa32a24; w.plate('trim', pale, [[0, 3.5], [n, 3.5], [n, 5.7], [n - 1.6, 5.7], [n - 1.6, 6.1], [n / 2 + 2.6, 6.1], [n / 2 + 2.6, 6.45], [n / 2 - 2.6, 6.45], [n / 2 - 2.6, 6.1], [1.6, 6.1], [1.6, 5.7], [0, 5.7]], -0.3, 0, 0x8e2f28, true);
  w.shop(0, 3.9, 3.5, { paint: red, frame: 0x7c1c18, room: 'bakery', panes: 6, poster: 1 }).shop(3.9, n / 2, 3.5, { paint: red, frame: 0x7c1c18, room: 'cafe', door: 0.12, leaf: 'door-gold', panes: 6, open: true }).shop(n / 2, n / 2 + 4, 3.5, { paint: 0x3a3632, frame: 0x24211f, room: 'market', panes: 6 }).shop(n / 2 + 4, n, 3.5, { paint: 0x3a3632, frame: 0x24211f, room: 'books', door: 0.9, panes: 6 }); w.box('trim', 0x2b2f2c, 0.1, n - 0.1, 2.42, 2.6, 0, 1.6); for (const x of [1, 5, 9, 12, 15]) w.bar(IRON, [x, 2.6, 1.5], [x, 4.3, 0.02], 0.014, 3);
  w.flat('trim', 0, 2.2, 5.4, 4.3, 5.05, 0.03, 's-bakery').box('trim', GREEN, 10, 13.2, 4.2, 4.95, 0, 0.14).flat('trim', 0, 10.1, 13.1, 4.27, 4.88, 0.145, 's-flowers'); for (const x of [2.6, 5, 10.4, 12.8]) w.bar(IRON, [x, 5.35, 0.02], [x, 5.5, 0.6], 0.015).turn('trim', IRON, x, 0.64, [[0.13, 5.3], [0.03, 5.46]], 8).level('trim', 0, x - 0.07, x + 0.07, 0.57, 0.71, 5.31, 'warm'); back(23.6, 39.5, 5.5, 0xbab3a4, 'trim', 73); w.stand([78, 197]);
  // Behind it, on Ferdinand: a low workshop of painted brick with a roll door.
  const yard: P2[] = [[73.5, 171.8], [73.5, 196.6], [83, 196.6], [83, 171.8]], putty = 0xb1a88f, steel = 0x3f4a4b; w.skin = 'laid'; w.mass('trim', putty, yard, -1.4, 5.2, 0x7a7770, 0.4); w.skin = ''; w.around(0x5b4a40, [yard[0], yard[1], yard[2]], [[0, 5.16], [0.07, 5.18], [0.07, 5.34], [-0.3, 5.36], [-0.3, 4.8]]).around(0x7d7566, [yard[0], yard[1], yard[2]], [[0.05, -1.4], [0.05, 0.42], [0, 0.46]]);
  w.on(yard[1], yard[2]); w.box('trim', steel, 0.85, 4.35, 0, 3.2, 0, 0.09, 'flrt'); for (let i = 0; i < 13; i++) w.quad('trim', i % 2 ? 0x8f9793 : 0x868e8b, [1, i * 0.235, 0.1], [4.2, i * 0.235, 0.1], [4.2, i * 0.235 + 0.225, 0.13], [1, i * 0.235 + 0.225, 0.13]); w.box('trim', steel, 0.85, 4.35, 3.2, 3.55, 0, 0.32);
  w.box('trim', steel, 5.3, 6.5, 0, 2.3, 0, 0.07, 'flrt').flat('trim', 0, 5.4, 6.4, 0.02, 2.2, 0.075, 'dark').bar(IRON, [5.9, 2.75, 0], [5.9, 2.85, 0.4], 0.02).turn('trim', IRON, 5.9, 0.42, [[0.16, 2.62], [0.04, 2.82]], 8).level('trim', 0, 5.82, 5.98, 0.34, 0.5, 2.63, 'warm').bar(0x8a8474, [9.25, -0.5, 0.08], [9.25, 5.1, 0.08], 0.045, 6);
  const windows = (at: number[], y0: number) => { for (const x of at) w.sash([x, x + 1.5, y0, y0 + 1.15], 0, steel, 3, [0.5], [0, 0], 0.02).box('trim', 0x7d7566, x - 0.08, x + 1.58, y0 - 0.12, y0, 0, 0.12); }; windows([1.85, 7.1], 3.75); windows([7.1], 1.3); w.on(yard[0], yard[1]); windows([2, 6.5, 11, 15.5, 20], 2.6);
  // The yellow front of boards with its striped awning.
  w.stand([93.4, 153.1]); const Y: P2[] = [[94.7, 156.8], [92.2, 149.4], [71.9, 149.3], [71.9, 156.6]], board = 0xd9b45e; n = w.on(Y[0], Y[1]); const eyes: Hole[] = [[2.1, 3.1, 4.75, 6.6], [4.7, 5.7, 4.75, 6.6]], step = 0.21;
  for (const e of eyes) { w.sash(e, 0.05, WHITE, 1, [0.5], [0, 0], 0.03).box('trim', 0x5a2a28, e[0] - 0.12, e[0], e[2] - 0.12, e[3] + 0.12, 0, 0.06).box('trim', 0x5a2a28, e[1], e[1] + 0.12, e[2] - 0.12, e[3] + 0.12, 0, 0.06).box('trim', 0x5a2a28, e[0] - 0.12, e[1] + 0.12, e[3], e[3] + 0.12, 0, 0.07).box('trim', 0x5a2a28, e[0] - 0.16, e[1] + 0.16, e[2] - 0.12, e[2], 0, 0.09); }
  for (let v = 3.3; v < 8.05; v += step) { const [a, b] = v < 7.3 ? [0, n] : [1.3, n - 1.3], cut: number[] = [a]; for (const e of eyes) if (e[2] < v + step && e[3] > v) cut.push(e[0] - 0.02, e[1] + 0.02); cut.push(b); for (let i = 0; i < cut.length; i += 2) { w.quad('trim', board, [cut[i], v, 0.045], [cut[i + 1], v, 0.045], [cut[i + 1], v + step, 0.01], [cut[i], v + step, 0.01]); w.flat('trim', 0x8a6c30, cut[i], cut[i + 1], v - 0.012, v + 0.012, 0.046); } }
  for (const [p, q, from] of [[Y[1], Y[2], -0.2], [Y[3], Y[0], 5.35]] as [P2, P2, number][]) { const l = w.on(p, q); for (let v = from; v < 7.1; v += step) w.quad('trim', board - 0x080805, [0, v, 0.045], [l, v, 0.045], [l, v + step, 0.01], [0, v + step, 0.01]).flat('trim', 0x8a6c30, 0, l, v - 0.012, v + 0.012, 0.046); w.box('trim', 0x5a2a28, p === Y[1] ? -0.02 : l - 0.14, p === Y[1] ? 0.14 : l + 0.02, from, 7.2, 0, 0.07, 'flr').box('trim', 0x5a2a28, 0, l, 7.1, 7.3, -0.3, 0.12, 'fklrtb'); if (p === Y[1]) for (const x of [4, 9.5, 14]) w.sash([x, x + 0.95, 4.5, 6.2], 0, WHITE, 1, [0.5], [0, 0], 0.05); } w.on(Y[0], Y[1]);
  for (const [a, b, h] of [[-0.1, 1.35, 7.4], [n - 1.35, n + 0.1, 7.4], [1.2, n - 1.2, 8.12]]) w.box('trim', 0x5a2a28, a, b, h, h + 0.17, -0.3, 0.2, 'fklrtb'); w.box('trim', board - 0x0c0c08, 1.3, n - 1.3, 7.3, 8.1, -0.3, 0, 'klr'); w.shop(0, n, 3.3, { paint: board, frame: 0x5a2a28, room: 'market', door: 0.62, panes: 8, open: true }).awning(0.2, n - 0.2, 2.75, 4.1, 1.75, 0x6d2326, 0xe6dfcf, 0.24, 0.05); w.flat('trim', 0, 0.5, 2.6, 2.4, 2.72, 0.02, 's-market'); w.mass('trim', board - 0x101008, Y, -1.4, 7.2, 0x75726b, 0.3, [0]);

  // The clock on its post tells the time of Seattle to both sides of the street.
  w.stand([109.1, 189.6]); const post = w.pieces.at(-1)!; w.on([109.1, 189.6], [109.1 - 0.941, 189.6 + 0.339]); const iron = 0x3a2a2e; w.box('trim', iron, -0.3, 0.3, -0.5, 0.12, -0.3, 0.3, 'fklrt').box('trim', iron, -0.24, 0.24, 0.12, 0.75, -0.24, 0.24, 'fklrt').box('trim', 0x4d3a3e, -0.17, 0.17, 0.22, 0.65, -0.245, 0.245, 'fk').box('trim', iron, -0.28, 0.28, 0.75, 0.83, -0.28, 0.28, 'fklrtb');
  w.turn('trim', iron, 0, 0, [[0.2, 0.83], [0.13, 0.95], [0.1, 2.65], [0.13, 2.7], [0.11, 2.76], [0.24, 3], [0.24, 3.05]], 12); for (let i = 0; i < 12; i++) { const a = (i / 12) * tau; w.bar(0x241a1d, [Math.cos(a) * 0.13, 0.98, Math.sin(a) * 0.13], [Math.cos(a) * 0.104, 2.6, Math.sin(a) * 0.104], 0.01, 3); }
  w.plate('trim', iron, [[-0.34, 3.05], [0.34, 3.05], [0.42, 3.2], [0.26, 3.3], [-0.26, 3.3], [-0.42, 3.2]], -0.2, 0.2, iron, true); const cy = 3.78; w.ring('trim', iron, 0, cy, 0, 0.6, -0.17, 0.17, 0, tau, 28).disc('trim', iron, 0, cy, 0.6, -0.17, 0, tau, 28); w.plate('trim', iron, [[-0.5, 4.13], [0.5, 4.13], [0.2, 4.46], [0.12, 4.56], [-0.12, 4.56], [-0.2, 4.46]], -0.15, 0.15, iron, true);
  for (const e of sides) for (const [x, r] of [[0.1, 0.07], [0.27, 0.08], [0.46, 0.09]]) for (let i = 0; i < 9; i++) { const p = (k: number): P3 => { const a = (k / 9) * 5.2, q = r * (1 - k / 14); return [e * (x - Math.cos(a) * q), 4.62 - x * 0.72 + Math.sin(a) * q, 0]; }; w.bar(iron, p(i), p(i + 1), 0.013, 4); }
  const hands: number[] = []; for (const e of sides) { w.on([109.1, 189.6], [109.1 - e * 0.941, 189.6 + e * 0.339]); w.ring('trim', 0xe9e5da, 0, cy, 0.5, 0.6, 0.17, 0.22, 0, tau, 28).disc('trim', 0, 0, cy, 0.505, 0.175, 0, tau, 28, 'clock'); hands.push(w.size('trim')); for (const m of [0.3, 0.42]) w.flat('trim', 0x1c1a19, -0.02, 0.02, cy - 0.08, cy + m, 0.19); }
  // Lamps, benches, posts and tubs along the kerb.
  const at = (x: number, z: number) => { w.stand([x, z]); w.on([x, z], [x - 0.339, z - 0.941]); }; for (const [x, z, k] of [[111.1, 194.2, 1], [104.6, 199.8, 1], [101.7, 167, 0], [95.1, 148, 0]]) { at(x, z); w.lamp(0, 0, !!k, !k); }
  for (const [x, z] of [[105.5, 179.4], [103.7, 174.2]]) { at(x, z); w.bench(0, 0, 0x9a2720); } for (const [x, z] of [[110.7, 192.4], [107.9, 184.6], [102.2, 169.2], [99.2, 158.6]]) { at(x, z); w.post(0, 0); } for (const [x, z] of [[106.6, 190.7], [105.8, 188.3], [101, 174.6], [96.6, 162.3], [94.5, 154.7]]) { at(x, z); w.tub(0, 0); }
  const o = w.done('brick'), at0 = trimOf(o).geometry.attributes.position.array as Float32Array; Object.assign(o.userData, { hands, mid: cy, stand: post, rest: hands.map((k) => at0.slice(k * 3, k * 3 + 36)) }); return o;
}
/** Both pairs of hands follow the time of Seattle, once a minute. */
const local = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: 'numeric', hour12: false });
function tell(o: THREE.Object3D) {
  const [h, m] = local.format(new Date()).split(':').map(Number), now = (h % 12) * 60 + m; if (o.userData.told === now) return; o.userData.told = now;
  const at = trimOf(o).geometry.attributes.position as THREE.BufferAttribute, a = at.array, { hands, rest, mid, stand } = o.userData as { hands: number[]; rest: Float32Array[]; mid: number; stand: Piece };
  hands.forEach((from, s) => {
    for (let k = 0; k < 2; k++) {
      // u runs to the right along the face, from the first corner of a hand to the second, v runs up.
      const r = rest[s].subarray(k * 18, k * 18 + 18), dx = r[3] - r[0], dz = r[5] - r[2], l = Math.hypot(dx, dz), mx = (r[0] + r[3]) / 2, mz = (r[2] + r[5]) / 2, turn = (k ? m / 60 : now / 720) * tau, c = Math.cos(turn), q = Math.sin(turn);
      for (let i = 0; i < 18; i += 3) { const u = ((r[i] - mx) * dx + (r[i + 2] - mz) * dz) / l, v = r[i + 1] - mid, x = (u * c + v * q) / l; a.set([mx + dx * x, stand.y + mid + v * c - u * q, mz + dz * x], (from + k * 6) * 3 + i); }
    }
    at.addUpdateRange(from * 3, 36);
  });
  at.needsUpdate = true;
}

// ---- Rainier at Hudson: the old theatre of 1917 behind its low white front, a green house on its left and the long brown brick corner on its right. ----

const THEATRE = { mid: [167, 269] as P2, look: 251 };
const FRONT: P2[] = [[152.2, 252.4], [155, 260.5], [156.2, 263.95], [158.9, 265.9], [158.9, 268.85]], CORNER: P2[] = [[157.8, 268.8], [163.7, 286], [178, 286], [178.1, 268.9]], STAGE: P2[] = [[178.1, 252.5], [178, 286], [186.7, 286.1], [186.8, 252.5]];
function theatre() {
  painted(); const w = new Work(THEATRE.mid, THEATRE.look), milk = 0xe9e4d4, red = 0x5c0f29, slate = 0x20344a, green = 0x145540, umber = 0x503f3a; let l = 0;
  /** A bay of the white front: a slate board over a flat arch of plum wood, leaded panes below it, then a shop window or the door. */
  const bay = (from: P2, to: P2, a: number, d: number, door = false) => {
    l = w.on(from, to); const b = l - d, m = (a + b) / 2, half = (b - a) / 2, top = 4.06, n = 12, bow = (x: number) => 3.32 + 0.34 * (1 - ((x - m) / half) ** 2), xs = Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n), p0 = a + half * 0.49, p1 = b - half * 0.49, g = -0.14;
    w.skin = 'laid'; w.wall('trim', milk, 0, l, -1.4, 5.15, [[a, b, door ? 0 : 0.98, top]], 0.16); w.skin = '';
    /** A band that follows the arch, from u to v above it. */
    const band = (c: number, u: number, v: number | null, z: number) => { for (let i = 0; i < n; i++) { const [x, y] = [xs[i], xs[i + 1]], [f, k] = [bow(x), bow(y)]; w.quad('trim', c, [x, f + u, z], [y, k + u, z], [y, v === null ? top : k + v, z], [x, v === null ? top : f + v, z]).quad('trim', c, [x, f + u, g], [y, k + u, g], [y, k + u, z], [x, f + u, z]); } };
    band(slate, 0.1, null, -0.09); band(slate + 0x0b0b0b, 0.09, 0.29, -0.05); band(red, 0.29, 0.33, -0.04); band(red, -0.09, 0.1, -0.03); w.box('trim', red, a, b, top - 0.05, top, -0.1, -0.03, 'fb');
    const under = (at: (x: number, y: number) => void) => { for (let i = 0; i < n; i++) { const [x, y] = [xs[i], xs[i + 1]]; at(x, 2.84); at(y, 2.84); at(y, bow(y)); at(x, 2.84); at(y, bow(y)); at(x, bow(x)); } };
    for (let i = 0; i < n; i++) w.quad('glass', 0x59676b, [xs[i], 2.84, g], [xs[i + 1], 2.84, g], [xs[i + 1], bow(xs[i + 1]), g], [xs[i], bow(xs[i]), g]); w.behind('strip', [a, b, 2.84, 3.7], g, under);
    for (const x of [a + 0.04, p0, p1, b - 0.04]) w.box('trim', red, x - 0.05, x + 0.05, door ? 0 : 1.14, bow(x), g, -0.03, 'flr'); w.box('trim', red, a, b, 2.8, 2.9, g, -0.03, 'ftb').box('trim', slate, a, b, 2.64, 2.8, g, -0.05, 'fb').box('trim', red, a, b, 2.56, 2.64, g, -0.03, 'fb');
    if (!door) for (const [u, v] of [[a + 0.09, p0 - 0.05], [p0 + 0.05, p1 - 0.05], [p1 + 0.05, b - 0.09]]) { const k = Math.round((v - u) / 0.155); for (let i = 1; i < k; i++) { const x = u + ((v - u) * i) / k; w.flat('trim', 0xd9d9d2, x - 0.007, x + 0.007, 2.9, bow(x), g + 0.05); } for (let y = 3.055; y < 3.6; y += 0.155) if (bow(u) > y || bow(v) > y) w.flat('trim', 0xd9d9d2, bow(u) > y ? u : m - half * Math.sqrt(1 - (y - 3.32) / 0.34), bow(v) > y ? v : m + half * Math.sqrt(1 - (y - 3.32) / 0.34), y - 0.007, y + 0.007, g + 0.05); }
    if (!door) {
      w.flat('glass', 0x4c585c, a, b, 1.14, 2.56, g).night([a, b, 1.14, 2.56], g, 'bar').box('trim', red, a, b, 1.1, 1.18, g, -0.02, 'ft').box('trim', slate, a - 0.04, b + 0.04, 0.96, 1.1, -0.16, 0.03, 'fltrb');
    } else {
      for (const [u, v] of [[a, p0], [p1, b]]) w.box('trim', milk, u, v, -1, 1.06, -0.2, -0.05, 'f').box('trim', red, u, v, 1.06, 1.14, g, -0.03, 'ft').flat('glass', 0x4c585c, u, v, 1.14, 2.56, g).night([u, v, 1.14, 2.56], g, 'strip');
      const [u, v] = [p0 + 0.05, p1 - 0.05], pink = 0xc9aba0; w.flat('glass', 0x4c585c, u, v, 2.22, 2.56, g).night([u, v, 2.22, 2.56], g, 'strip').box('trim', red, u, v, 2.12, 2.24, g, -0.02, 'fb').flat('trim', pink, u, v, 0.02, 2.12, g).flat('glass', 0x3c474b, u + 0.14, v - 0.14, 0.42, 1.98, g + 0.02).night([u + 0.14, v - 0.14, 0.42, 1.98], g + 0.02, 'strip').box('trim', 0xb08a3e, m - 0.13, m + 0.13, 0.24, 0.3, g, g + 0.02).box('trim', 0xc9c4ba, u + 0.04, u + 0.09, 1, 1.12, g, g + 0.07).flat('trim', 0, m - 0.2, m + 0.12, 0.62, 1.08, g + 0.065, 'poster3');
    }
    return [a, b, m];
  };
  w.stand([157, 265.4]); const [G0, G1, F1, F2, F3] = FRONT;
  let [a, b, m] = bay(G1, F1, 0.62, 0.45); w.flat('trim', 0, a + 0.2, a + 0.55, 1.3, 1.8, -0.09, 'poster0').flat('trim', 0, m + 0.1, m + 0.42, 1.24, 1.7, -0.09, 'poster4');
  [a, b, m] = bay(F1, F2, 0.36, 0.36); w.flat('trim', 0, m - 0.42, m + 0.3, 2.1, 2.46, -0.09, 'open').flat('trim', 0, m - 0.5, m - 0.18, 1.5, 1.96, -0.09, 'poster2').flat('trim', 0, b - 0.62, b - 0.3, 1.22, 1.68, -0.09, 'poster1');
  [a, b, m] = bay(F2, F3, 0.26, 0.14, true); w.box('trim', red, a - 0.04, b + 0.04, 4.2, 4.58, 0, 0.1, 'flrtb').flat('trim', 0, a, b, 4.22, 4.56, 0.105, 's-theatre'); for (const x of [m - 0.75, m + 0.75]) w.bar(IRON, [x, 4.95, 0.05], [x, 4.98, 0.5], 0.015).turn('trim', IRON, x, 0.53, [[0.11, 4.8], [0.03, 4.95]], 8).level('trim', 0, x - 0.06, x + 0.06, 0.47, 0.59, 4.81, 'warm');
  // The smooth band, the rim and a higher middle in each part of the parapet.
  const line = FRONT.slice(1); w.around(milk, line, [[0, 4.28], [0.05, 4.3], [0.05, 4.56], [0, 4.58]]).around(milk, line, [[0, 5.08], [0.05, 5.1], [0.05, 5.22], [-0.3, 5.22], [-0.3, 4.6]]);
  for (let i = 1; i < 4; i++) { l = w.on(FRONT[i], FRONT[i + 1]); const [u, v] = [i === 1 ? 0.6 : 0.4, l - (i === 1 ? 0.45 : i === 2 ? 0.6 : 0.3)]; w.skin = 'laid'; w.flat('trim', milk, u, v, 5.2, 5.42, 0.012); w.skin = ''; w.box('trim', milk, u, v, 5.2, 5.42, -0.28, 0.01, 'klr').box('trim', milk, u - 0.05, v + 0.05, 5.42, 5.52, -0.33, 0.07, 'fklrtb'); }
  w.lid(0x77736c, [G1, F1, F2, F3, [178.1, 268.9], [178.1, 260.6]], 4.7);
  // The red mast that once carried the sign, on its two braces.
  w.on(G1, F1); const mast = 0x7a2a24; w.turn('trim', mast, 3.25, -0.62, [[0.11, 4.6], [0.11, 7.4], [0.085, 7.45], [0.085, 9.3], [0.12, 9.34], [0.02, 9.46]], 10); for (const [x, z] of [[0.9, -1.3], [4.1, -1.9]]) w.bar(0x5d2f2b, [3.25, 7, -0.62], [x, 4.7, z], 0.045, 5); w.box('trim', mast, 2.75, 3.75, 7.05, 7.17, -0.68, -0.56, 'fklrtb'); for (const y of [7.6, 8.4, 9.1]) w.box('trim', mast, 3.2, 3.3, y, y + 0.06, -0.55, 0.12, 'fklrtb');
  w.on(F2, F3); w.box('trim', 0x6e3c28, -4.4, 2.2, 4.6, 5.85, -12, -5, 'fklr').box('trim', 0x4a4440, -5, 2.7, 5.85, 6, -12.4, -4.2, 'fklrtb');

  // The house on the left: two storeys of green boards.
  w.stand([152.7, 256.6]); l = w.on(G0, G1); const pine = 0x31503f, eyes: Hole[] = [1.5, 4.3, 7.1].map((x) => [x - 0.5, x + 0.5, 4.9, 6.5]);
  w.shop(0, 4.3, 3.7, { paint: pine, frame: 0x1f2f28, room: 'bar', panes: 5, open: true }).shop(4.3, l, 3.7, { paint: pine, frame: 0x1f2f28, room: 'cafe', door: 0.62, leaf: 'door-gold', panes: 5 }); w.box('trim', 0xe4e2d4, -0.02, l + 0.02, 3.7, 3.95, 0, 0.14, 'flrtb').box('trim', 0x26302c, 0.1, l - 0.1, 2.72, 2.86, 0, 1.35);
  for (let v = 3.95; v < 7.3; v += 0.21) { const cut = [0]; for (const e of eyes) if (e[2] < v + 0.21 && e[3] > v) cut.push(e[0] - 0.02, e[1] + 0.02); cut.push(l); for (let i = 0; i < cut.length; i += 2) w.quad('trim', 0, [cut[i], v, 0.045], [cut[i + 1], v, 0.045], [cut[i + 1], v + 0.21, 0.01], [cut[i], v + 0.21, 0.01], 'mint').flat('trim', 0x849a7c, cut[i], cut[i + 1], v - 0.012, v + 0.012, 0.046); }
  for (const e of eyes) w.sash(e, 0.05, WHITE, 1, [0.5], [0, 0], 0.03).box('trim', 0xe4e2d4, e[0] - 0.12, e[1] + 0.12, e[3], e[3] + 0.14, 0, 0.08).box('trim', 0xe4e2d4, e[0] - 0.12, e[0], e[2], e[3], 0, 0.06, 'flr').box('trim', 0xe4e2d4, e[1], e[1] + 0.12, e[2], e[3], 0, 0.06, 'flr').box('trim', 0xe4e2d4, e[0] - 0.16, e[1] + 0.16, e[2] - 0.1, e[2], 0, 0.1);
  w.box('trim', 0xe4e2d4, -0.08, l + 0.08, 7.3, 7.75, -0.3, 0.1, 'fklrtb').box('trim', 0x4a4440, -0.14, l + 0.14, 7.75, 7.86, -0.36, 0.3, 'fklrtb');
  const side: P2[] = [G0, G1, [178.1, 260.6], [178.1, 252.5]]; w.mass('trim', 0x98b090, side, -1.4, 7.2, 0x77736c, 0.3, [0, 1, 3]); for (const [p, q, y] of [[side[3], G0, 0], [G1, side[2], 4.7]] as [P2, P2, number][]) { l = w.on(p, q); w.flat('trim', 0, 0, l, -1.4, 7.2, 0, 'mint'); for (let x = 0.3; x < l; x += 0.42) w.flat('trim', 0x809678, x - 0.02, x + 0.02, y, 7.1, 0.012); w.box('trim', 0x4a4440, 0, l, 7.1, 7.26, -0.3, 0.14, 'fklrtb'); }
  w.sash([18.6, 19.6, 5.3, 6.4], 0, 0x7a4a40, 2, [], [0, 0], 0.03);

  // The brick corner: four bays with green panes over dark windows, and plain boards for the signs.
  w.stand([161, 279]); const [C0, C1, C2] = CORNER, high = 6.35, bays = [[0.62, 4.36], [5, 8.66], [9.3, 12.96], [13.6, 17.25]], ink = 0x23282b, bone = 0xe6e1d2;
  /** The panes above a window, the dark beam under them, the window itself and its paper blinds. */
  const glazed = (u: number, v: number, door: number, low: number) => {
    w.sash([u, v, 3.25, 4.3], 0.16, green, 3, [], [4, 2], 0, 0x7d6f5c, 'strip'); w.box('trim', ink, u, v, 2.92, 3.25, -0.16, 0.02, 'fb'); const parts = door < 0 ? [[u, v]] : [[u, door - 0.56], [door + 0.56, v]];
    for (const [p, q] of parts) { if (q - p < 0.3) continue; w.view('bakery', p, q, low, 2.92, -0.2); const n = Math.max(1, Math.round((q - p) / 1.35)); for (let i = 0; i <= n; i++) { const x = p + ((q - p) * i) / n; w.box('trim', ink, x - 0.035, x + 0.035, low, 2.92, -0.2, -0.09, 'flr'); if (i < n && luck(x, u) > 0.35) w.flat('trim', 0xd9d6cc, x + 0.04, p + ((q - p) * (i + 1)) / n - 0.04, 2.36, 2.9, -0.185); } w.box('trim', ink, p, q, low, low + 0.07, -0.2, -0.07, 'ft'); }
    if (door >= 0) w.flat('trim', 0, door - 0.52, door + 0.52, 0.02, 2.3, -0.17, 'dark').box('trim', ink, door - 0.6, door + 0.6, 2.3, 2.4, -0.2, -0.06, 'fb').view('bakery', door - 0.52, door + 0.52, 2.4, 2.92, -0.19); for (const e of door < 0 ? [] : sides) w.box('trim', ink, door + e * 0.56 - 0.04, door + e * 0.56 + 0.04, 0, 2.92, -0.2, -0.06, 'flr');
  };
  /** A sign on the wall, with two lamps that look down on it. */
  const board = (u: number, v: number, cell: string, rim = bone, y = 4.72) => { w.box('trim', rim, u, v, y, y + 1.14, 0, 0.09, 'flrtb').flat('trim', 0, u + 0.2, v - 0.2, y + 0.17, y + 0.97, 0.095, cell); for (const x of [u + (v - u) * 0.27, u + (v - u) * 0.73]) w.bar(IRON, [x, 6.2, 0.02], [x, 6.24, 0.5], 0.015).turn('trim', IRON, x, 0.54, [[0.12, 6.06], [0.03, 6.22]], 8).level('trim', 0, x - 0.07, x + 0.07, 0.47, 0.61, 6.07, 'warm'); };
  l = w.on(C0, C1); const doors = [-1, 6.9, 11.8, 14.6]; w.wall('wall', umber, 0, l, -1.4, high, bays.flatMap(([u, v], i): Hole[] => [[u, v, 3.25, 4.3], ...(doors[i] < 0 ? [[u, v, 0.55, 3.25] as Hole] : [[u, doors[i] - 0.6, 0.55, 3.25], [doors[i] - 0.6, doors[i] + 0.6, 0, 3.25], [doors[i] + 0.6, v, 0.55, 3.25]] as Hole[])]), 0.24);
  bays.forEach(([u, v], i) => glazed(u, v, doors[i], 0.55)); board(0.55, 4.45, 's-italian'); board(4.95, 13.05, 's-pizza', 0x1f5638); board(13.55, 17.3, 's-pizzeria');
  for (const x of [4.68, 8.98]) { w.bar(IRON, [x, 3.3, 0], [x, 3.4, 0.55], 0.014); for (const e of sides) w.bar(IRON, [x, 3.4, 0.55], [x + e * 0.18, 2.72, 0.55], 0.007, 3); w.turn('trim', 0x9c3a2c, x, 0.55, [[0.1, 2.46], [0.21, 2.7], [0.22, 2.74], [0.02, 2.7]], 9); for (let i = 0; i < 26; i++) { const t = luck(i, x) * tau; w.leaf([x + Math.cos(t) * 0.18, 2.72 + 0.16 * luck(i, 3), 0.55 + Math.sin(t) * 0.18], [Math.cos(t), 0.6, Math.sin(t)], i, i % 3 ? 0x4b7433 : 0xd9658c, 0.075); } }
  // A rail around the tables at the street.
  const rail = (p: P2, q: P2) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(d / 0.95); for (const y of [0.5, 0.98]) w.bar(IRON, [p[0], y, p[1]], [q[0], y, q[1]], 0.018); for (let i = 0; i <= n; i++) { const k = i / n, x = p[0] + (q[0] - p[0]) * k, z = p[1] + (q[1] - p[1]) * k; w.bar(IRON, [x, -0.2, z], [x, 1, z], 0.02); } }; for (const [u, v] of [[8.9, 11.1], [12.5, 13.9], [15.3, 17.6]]) { rail([u, 1.35], [v, 1.35]); rail([u, 0.05], [u, 1.35]); rail([v, 0.05], [v, 1.35]); }
  for (const x of [10, 16.4]) { w.turn('trim', 0x4a4d4e, x, 0.75, [[0.2, 0], [0.03, 0.05], [0.03, 0.7], [0.32, 0.72], [0.32, 0.75], [0.01, 0.75]], 10); for (const e of sides) w.box('trim', 0x7a4a2e, x + e * 0.62 - 0.19, x + e * 0.62 + 0.19, 0.43, 0.47, 0.56, 0.94, 'fklrtb').box('trim', 0x7a4a2e, x + e * 0.8 - 0.02, x + e * 0.8 + 0.02, 0.47, 0.88, 0.58, 0.92, 'fklrt').box('trim', IRON, x + e * 0.62 - 0.16, x + e * 0.62 + 0.16, 0, 0.43, 0.6, 0.63, 'lr').box('trim', IRON, x + e * 0.62 - 0.16, x + e * 0.62 + 0.16, 0, 0.43, 0.88, 0.91, 'lr'); }
  // Along Hudson one more window, two small ones, a long sign and an arched way in at the far end.
  l = w.on(C1, C2); const slits: Hole[] = [[5.7, 6.7, 2.75, 3.6], [8.2, 10.3, 3.3, 4.35]]; w.wall('wall', umber, 0, l, -1.4, high, [[0.5, 3, 3.25, 4.3], [0.5, 3, 0.55, 3.25], ...slits, [12.5, 13.6, 0.2, 2.75, true]], 0.24); glazed(0.5, 3, -1, 0.55); for (const h of slits) { w.sash(h, 0.12, green, h[0] > 7 ? 2 : 1, [], [0, 0]).box('trim', 0x9b9284, h[0] - 0.1, h[1] + 0.1, h[2] - 0.12, h[2], 0, 0.09); }
  board(0.5, 13.7, 's-pizza', 0x1f5638); w.flat('trim', 0x3a4042, 12.5, 13.6, 0.2, 2.75, -0.23).ring('trim', 0x9c8a80, 13.05, 2.2, 0.55, 0.85, 0, 0.03, 0, pi, 10, 'voussoir');
  w.around(0x8a4b3c, [C0, C1, C2], [[0, high - 0.02], [0.07, high], [0.07, high + 0.1], [-0.36, high + 0.12], [-0.36, high - 0.8]]); w.mass('wall', umber, CORNER, -1.4, high, 0x6f6c66, 0.7, [0, 1]); w.on(C1, C2); for (const [x, z, h] of [[4, -5, 1.1], [9, -9, 1.5]]) w.box('trim', 0x9da19e, x, x + 1.8, high - 0.7, high - 0.7 + h, z - 1.4, z, 'fklrt'); w.on(C0, C1);

  // The back of the theatre on Hudson: plaster with lines of brick, two doors for the stage and two windows of glass blocks.
  w.stand([182.4, 287]); l = w.on([178, 286], [186.7, 286.1]); const plaster = 0xc6c2b8, ways: Hole[] = [[0.5, 1.55, -0.2, 2], [7.1, 8.15, 0.1, 2.3]], blocks: Hole[] = [[0.75, 1.5, 3.2, 4.5], [7.15, 7.9, 3.2, 4.5]]; w.wall('trim', plaster, 0, l, -1.4, 6.65, [...ways, ...blocks], 0.2);
  const brick = 0xd8b4a8, edge = (u: number, v: number, y0: number, y1: number, k = 0.13) => { for (const [p, q, y, h] of [[u, v, y0 - k, y0], [u, v, y1, y1 + k], [u - k, u, y0 - k, y1 + k], [v, v + k, y0 - k, y1 + k]]) for (let i = 0, n = Math.max(1, Math.round(Math.max(q - p, h - y) / 0.8)); i < n; i++) { const wide = q - p > h - y; w.flat('trim', brick, wide ? p + ((q - p) * i) / n : p, wide ? p + ((q - p) * (i + 1)) / n : q, wide ? y : y + ((h - y) * i) / n, wide ? h : y + ((h - y) * (i + 1)) / n, 0.02, 'bricks'); } };
  edge(2.5, 6.2, 0.55, 4.6); edge(2.5, 6.2, 5.45, 6.3); edge(1, 1.4, 5.45, 6.3); edge(7.35, 7.75, 5.45, 6.3); for (const h of blocks) { edge(h[0], h[1], h[2], h[3]); w.flat('trim', 0x9fb0aa, ...h.slice(0, 4) as [number, number, number, number], -0.08); for (let i = 1; i < 4; i++) w.flat('trim', 0xd5d8d0, h[0] + i * 0.1875 - 0.01, h[0] + i * 0.1875 + 0.01, h[2], h[3], -0.075); for (let i = 1; i < 7; i++) w.flat('trim', 0xd5d8d0, h[0], h[1], h[2] + i * 0.186 - 0.01, h[2] + i * 0.186 + 0.01, -0.075); }
  for (const h of ways) w.flat('trim', 0x4b5256, h[0], h[1], h[2], h[3], -0.17).box('trim', 0x8f9493, h[1] - 0.2, h[1] - 0.12, h[2] + 1, h[2] + 1.12, -0.17, -0.1); for (const x of [0.4, 1.7, 2.9, 4, 5.2, 6.4, 7.95]) w.turn('trim', 0xa9a69c, x, 0.03, [[0.02, 6.05], [0.07, 6.08], [0.07, 6.16], [0.02, 6.19]], 7);
  w.box('trim', plaster, 2.1, 6.6, 6.65, 6.9, -0.35, 0.001, 'fklrt').box('trim', 0x57534d, -0.03, l + 0.03, 6.64, 6.72, -0.37, 0.05, 'fklrtb').box('trim', 0x57534d, 2.05, 6.65, 6.9, 6.98, -0.4, 0.05, 'fklrtb'); w.mass('trim', plaster - 0x080808, STAGE, -1.4, 6.65, 0x77736c, 0.4, [1]); w.level('trim', 0, 1.7, 2.05, 0.1, 0.35, 3.05, 'warm').bar(IRON, [1.87, 3.1, 0], [1.87, 3.1, 0.3], 0.02).turn('trim', IRON, 1.87, 0.24, [[0.19, 3.04], [0.05, 3.2]], 8);
  // On the pavement.
  const at = (x: number, z: number) => { w.stand([x, z]); w.on([x, z], [x + 0.324, z + 0.946]); }; at(154.7, 270.4); w.bench(0, 0, 0x8e1510); for (const [x, z] of [[151.6, 261], [155.3, 274.5], [157.5, 281]]) { at(x, z); w.post(0, 0); } for (const [x, z] of [[153.6, 256.8], [157.3, 270.3]]) { at(x, z); w.tub(0, 0, 0.25); }
  return w.done('brick');
}

// ---- Visitors ----

/** Who stays in one place: metres east and south on the map, the bearing they look to, what they do in turn, and how much higher they are. */
type Stay = [x: number, z: number, look: number, ways: Doing[], up?: number];
interface One { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number }
const met = new WeakMap<THREE.Object3D, World>();
/** They are drawn with everybody else in the city, and nobody rides through them. */
const visitors = (mid: P2, stays: Stay[]): NonNullable<Landmark['visit']> => (o, _time, _night, _x, _z, world) => {
  if (met.get(o) === world) return false;
  met.set(o, world); const mine: World['bystanders'][number] = { x: o.position.x, z: o.position.z, bodies: [] }, all: One[] = []; world.bystanders.push(mine);
  mine.show = (dt, { crowd, chill }, me) => {
    mine.bodies.length = 0; mine.x = me.x; mine.z = me.z; if (!crowd.cast.length || !o.visible) return;
    if (!all.length) stays.forEach((stay, i) => { const dress = unlike(all.slice(-4).map((q) => q.dress).reverse(), crowd.cast, chill), act = new Act(hash(i, 31)); if (stay[3][0].startsWith('sit')) dress.kit &= ~(bit('pack') | bit('purse')); act.to(stay[3][0], hash(i, 32)); all.push({ stay, dress, act, next: 3 + 9 * hash(i, 33), look: 0, aim: 0 }); });
    for (const q of all) {
      const [x, z, look, ways, up = 0] = q.stay, u = o.position.x + x - mid[0], v = o.position.z + z - mid[1], away = Math.hypot(u - me.x, v - me.z); if (away > 110) continue;
      q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(ways[Math.floor(Math.random() * ways.length)]); q.aim = (Math.random() - 0.5) * 1.3; } q.look += clamp((q.aim - q.look) * 3, -2, 2) * Math.min(dt, 0.1);
      if (away < 6) mine.bodies.push(u, v, 0.26); crowd.put(q.dress, q.act, u, world.land(u, v) + 0.06 + up, v, (look * pi) / 180, away, q.look, HOLDS[q.act.doing] ?? 0);
    }
  };
  return false;
};
/** Two or three who talk in a ring. */
const ring = (x: number, z: number, n: number, r = 0.6): Stay[] => Array.from({ length: n }, (_, i): Stay => { const a = (i / n) * 360 + x * 40; return [x + Math.sin((a * pi) / 180) * r, z - Math.cos((a * pi) / 180) * r, a + 180, i % 2 ? ['standL', 'talk', 'drink'] : ['talk', 'standR', 'clasp']]; });
/** A line in front of the box office. */
const QUEUE: Stay[] = [0, 1, 2, 3, 4].map((i): Stay => [90.44 - i * 0.335, 79.27 - i * 0.78, i ? 157 : 67, i % 2 ? ['read', 'standL', 'pockets'] : ['standR', 'talk', 'standL']]);

/** What the map has where a model stands, and what nobody can ride through, both from the map into the frame of the model. */
const site = ({ mid, look }: { mid: P2; look: number }, clear: P2[], body: P2[][]) => { const { map } = new Work(mid, look); return { ...degrees(...mid), look, spots: clear.map((p): [number, number, number] => [...map(p), 4]), body: body.map((r) => r.map(map)), fit: settle }; };
const post = (x: number, z: number, r = 0.3): P2[] => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]];

export const COLUMBIA_CITY: Landmark[] = [
  { name: 'Columbia City Library', ...site(LIB, [[-20, -22.9]], [[[-2.2, -20.7], [-6.4, -28.4], [-3.8, -29.8], [-6.3, -34.4], [-8.9, -33], [-13.7, -41.7], [-24.7, -35.6], [-21.9, -30.3], [-24.7, -28.8], [-27.8, -34.3], [-36.4, -29.6], [-37.9, -26.8], [-30.5, -11.6], [-34.1, -9.6], [-31.1, -4], [-15.7, -12.5], [-13.1, -14.8]]]),
    build: library, move: (o, _t, night) => evening(o, night, 0.09, 6), visit: visitors(LIB.mid, [...ring(0.6, -37.4, 2), [-2.6, -35.2, 70, ['read', 'standL']]]) },
  { name: 'Rainier Arts Center', ...site(ARTS, [[-96.9, -77.75]], [[[-112.5, -85.4], [-83.6, -85.4], [-79.4, -85.4], [-79.4, -72], [-83.6, -72], [-83.6, -70.1], [-112.5, -70.1]]]),
    build: artsCenter, move: (o, _t, night) => evening(o, night, 0.1, 8), visit: visitors(ARTS.mid, [...ring(-74.6, -76.2, 3), [-73, -81.4, 280, ['strum', 'standR']], [-70.8, -80.2, 250, ['clap', 'standL']]]) },
  { name: 'Ark Lodge Cinemas and the Toby Building', ...site(EDMUNDS, [[107.5, 78.9], [106.9, 95.8], [122.6, 131.7]], [LODGE, BANK, TOBY]),
    build: edmunds, move: (o, t, night) => { evening(o, night, 0.12, 5); run(o, t); }, visit: visitors(EDMUNDS.mid, [...QUEUE, ...ring(98.9, 104.9, 2, 0.5), [110.2, 132.8, 250, ['read', 'pockets']]]) },
  { name: 'Columbia City Street Clock', ...site(FERDINAND, [[89.8, 176.65], [83.3, 153.05]], [[[73.5, 156.8], [71.9, 156.6], [71.9, 149.3], [92.2, 149.4], [94.7, 156.8], [107.2, 194], [106.5, 195.7], [73.5, 196.6]], post(109.1, 189.6)]),
    build: ferdinand, move: (o, _t, night) => { evening(o, night, 0.12, 5); tell(o); }, visit: visitors(FERDINAND.mid, [...ring(107.3, 186.9, 2, 0.5), ...ring(102.6, 177, 3), [98.6, 166.2, 70, ['drink', 'standL']]]) },
  { name: 'Columbia City Theater', ...site(THEATRE, [[165.6, 256.5], [170.9, 269.3], [176.8, 267.5], [168.7, 277.1]], [[...FRONT, CORNER[0], CORNER[1], STAGE[2], STAGE[3]]]),
    build: theatre, move: (o, _t, night) => evening(o, night, 0.12, 5), visit: visitors(THEATRE.mid, [...ring(156.7, 267.2, 3, 0.55), [152.5, 258.2, 251, ['read', 'pockets', 'standR']], [156.1, 278.2, 200, ['talk', 'standL']], [155.8, 277.2, 20, ['drink', 'talk']]]) },
];
