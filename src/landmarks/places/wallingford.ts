import * as THREE from 'three';
import { clamp, hash } from '../../shared/geo';
import { Act, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import { bit } from '../../scene/wear';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { flood, made, type Made, type P2, type P3 } from '../kit';

// Wallingford along 45th: the school of 1904 that is now a house of shops, the letters over the grocery, the two movie houses
// as they stood until 2017, and the brick blocks at the corner of Wallingford Avenue.
// Outlines are from OpenStreetMap, heights were measured in free photographs. Films, shops and posters are invented.
// All plans are in metres east and south of one point on the map.

const HERE: P2 = [47.6615, -122.3365], pi = Math.PI, tau = pi * 2, sides = [-1, 1];
const degrees = (x: number, z: number) => ({ lat: HERE[0] - z / 111195, lon: HERE[1] + x / (111320 * Math.cos((HERE[0] * pi) / 180)) });
/** The same number for the same place, between 0 and 1. */
const luck = (a: number, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return s - Math.floor(s); };
/** The same, thrown beforehand, for what is needed often. */
const DICE = Float32Array.from({ length: 512 }, (_, i) => luck(i));
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1) - 0.5) * w);

const IRON = 0x1f2426, WHITE = 0xecebe4, CREAM = 0xd8c9a2;

// ---- One painted sheet for everything that is written, lit or shown in a window. Plain paint is on it too, so all the trim is one draw. ----

const SIZE = 1024;
type Pen = CanvasRenderingContext2D;
type Draw = (p: Pen, w: number, h: number) => void;
/** Where each picture is: its left, lower, right and upper edge as parts of the sheet. */
const cells = new Map<string, [number, number, number, number]>();
let sheet: THREE.MeshStandardMaterial | undefined;
const LIGHTS = { warm: '#ffdf9e', white: '#f4f7ff', red: '#ff3a22', gold: '#ffc23e', dim: '#7d6340' };
/** Pictures that go on without a seam. Their middle 120 dots are 2.4 metres. */
const ENDLESS = new Set(['laid', 'siding', 'slates', 'gravel']);
/** Pictures in grey that take the colour of what they belong to. */
const TINTED = new Set(['course', 'leaves', 'petals']);
const SERIF = 'bold {}px Georgia, serif', PLAIN = 'bold {}px Arial, sans-serif';
function write(p: Pen, words: string, x: number, y: number, size: number, ink: string, most = 1e4, font = PLAIN) {
  p.font = font.replace('{}', String(size)); p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillStyle = ink; p.fillText(words, x, y, most);
}
function painted(): THREE.MeshStandardMaterial {
  if (sheet) return sheet;
  const paper = document.createElement('canvas'), lamp = document.createElement('canvas'), pen = paper.getContext('2d')!, glow = lamp.getContext('2d')!;
  paper.width = paper.height = SIZE; lamp.width = lamp.height = SIZE / 2;
  interface Cell { name: string; w: number; h: number; shine: number | string; night: Draw; day?: number | Draw; x: number; y: number }
  const list: Cell[] = [];
  /** shine: how much of its own light it has at night, or the light of the lamps that lies on it. day: how much darker it is by day, as rooms behind glass are, or how it looks then. */
  const cell = (name: string, w: number, h: number, shine: number | string, night: Draw, day?: number | Draw) => list.push({ name, w, h, shine, night, day, x: 0, y: 0 });
  const fill = (p: Pen, c: string | CanvasGradient, a = 0, b = 0, w = SIZE, h = SIZE) => { p.fillStyle = c; p.fillRect(a, b, w, h); };
  const dot = (p: Pen, c: string, x: number, y: number, r: number, s = r, turn = 0) => { p.fillStyle = c; p.beginPath(); p.ellipse(x, y, r, s, turn, 0, 7); p.fill(); };
  // Paint that has seen some rain.
  const paint: Draw = (p, w, h) => { fill(p, '#f1f0ee'); for (let i = 0; i < 44; i++) dot(p, i % 2 ? 'rgba(120,115,105,.045)' : 'rgba(255,255,255,.07)', luck(i, 1) * w, luck(i, 2) * h, 12 + 24 * luck(i, 3)); for (let i = 0; i < 18; i++) fill(p, 'rgba(90,85,75,.055)', luck(i, 4) * w, luck(i, 5) * h, 1.5, 20 + 50 * luck(i, 6)); };
  cell('plain', 90, 160, 0, paint); cell('pale', 90, 160, '#382c1b', paint); cell('rose', 80, 160, '#331815', paint); cell('sea', 80, 160, '#0a2227', paint);
  /** Rows of bricks, boards or slates: what each row has, then what each piece has. */
  const courses = (n: number, m: number, line: (y: number) => void, one: (x: number, y: number, k: number) => void) => { const a = Math.ceil(n / 6), b = Math.ceil(m / 6) + 1; for (let j = -a; j < n + a; j++) { const y = 20 + (j * 120) / n; for (let i = -b; i < m + b; i++) one(20 + ((i + (Math.abs(j) % 2) * 0.5) * 120) / m, y, luck((i + m) % m, (j + n) % n)); line(y); } };
  cell('laid', 160, 160, '#2c2317', (p) => { fill(p, '#efeeea'); courses(24, 10, (y) => fill(p, 'rgba(110,104,94,.3)', 0, y, 160, 0.9), (x, y, k) => { fill(p, k > 0.5 ? 'rgba(120,112,100,.07)' : 'rgba(255,255,255,.16)', x + 1, y + 1, 11, 4); fill(p, 'rgba(110,104,94,.24)', x, y, 0.9, 5); }); });
  // Bricks that stand upright, side by side.
  cell('course', 160, 22, '#241d13', (p) => { fill(p, '#efeeea'); for (let i = 0; i < 24; i++) { fill(p, luck(i, 8) > 0.5 ? 'rgba(120,112,100,.12)' : 'rgba(255,255,255,.2)', i * 6.67, 1, 6, 20); fill(p, 'rgba(90,82,72,.42)', i * 6.67, 0, 1.1, 22); } fill(p, 'rgba(90,82,72,.42)', 0, 0, 160, 1.2); fill(p, 'rgba(90,82,72,.42)', 0, 20.8, 160, 1.2); });
  // Narrow boards, each with the shadow of the one above.
  cell('siding', 160, 160, '#1b1110', (p) => { fill(p, '#f0eeec'); courses(20, 3, (y) => { fill(p, 'rgba(24,18,18,.42)', 0, y, 160, 1.1); fill(p, 'rgba(24,18,18,.16)', 0, y + 1.1, 160, 1.1); fill(p, 'rgba(255,255,255,.28)', 0, y + 5, 160, 1); }, (x, y, k) => { fill(p, k > 0.5 ? 'rgba(80,70,64,.05)' : 'rgba(255,255,255,.1)', x, y, 40, 6); if (k > 0.72) fill(p, 'rgba(24,18,18,.3)', x, y, 0.8, 6); }); });
  cell('slates', 160, 160, 0, (p) => { fill(p, '#dcdcd8'); courses(12, 10, (y) => fill(p, 'rgba(40,42,44,.5)', 0, y + 9, 160, 1.1), (x, y, k) => { fill(p, `rgba(${k > 0.85 ? '96,104,70' : k > 0.4 ? '80,84,88' : '255,255,255'},${0.1 + 0.25 * luck(k, 3)})`, x, y, 12, 9); fill(p, 'rgba(40,42,44,.38)', x, y, 0.9, 10); }); });
  cell('gravel', 160, 160, 0, (p) => { fill(p, '#c9c6c0'); for (let i = 0; i < 170; i++) for (const a of [-100, 20, 140]) for (const b of [-100, 20, 140]) { const x = a + luck(i, 1) * 120, y = b + luck(i, 2) * 120, r = 1.6 + 2.6 * luck(i, 3); if (x > -3 && y > -3 && x < 163 && y < 163) fill(p, i % 2 ? 'rgba(60,58,55,.34)' : 'rgba(255,255,255,.36)', x, y, r, r); } });
  Object.entries(LIGHTS).forEach(([n, c]) => cell(n, 24, 32, n === 'dim' ? 0.08 : 1, (p) => fill(p, c)));
  cell('milk', 24, 32, 0.8, (p) => fill(p, '#f3f4f2')); cell('globe', 24, 32, 1, (p) => fill(p, '#ffe3a8'), (p) => fill(p, '#f1efe6'));
  cell('open', 88, 44, 0.95, (p, w, h) => { fill(p, '#15110f'); p.strokeStyle = '#4f8dff'; p.lineWidth = 3; p.beginPath(); p.ellipse(w / 2, h / 2, 40, 18, 0, 0, 7); p.stroke(); write(p, 'OPEN', w / 2, h / 2 + 1, 23, '#ff4a2e', 60); });
  // Twigs with leaves and with flowers, for the cards around every bush. The dark ones lie below.
  const twigs = (n: number, inks: string[], one: (p: Pen, c: string, x: number, y: number, a: number) => void): Draw => (p) => { for (let i = 0; i < n; i++) { const a = luck(i, 1) * tau, d = 31 * Math.sqrt(luck(i, 2)) * (0.76 + 0.24 * Math.sin(a * 5 + 1)); one(p, inks[Math.floor((i / n) * inks.length)], 36 + Math.cos(a) * d, 36 + Math.sin(a) * d, a + luck(i, 4) * 2 - 1); } };
  cell('leaves', 72, 72, 0, twigs(120, ['#6f7a5a', '#a3ae88', '#d3dabd', '#fdfde8'], (p, c, x, y, a) => dot(p, c, x, y, 7, 3.3, a))); cell('petals', 72, 72, 0, twigs(48, ['#5d6b45', '#b9b0a8', '#e6dfd8', '#ffffff'], (p, c, x, y, a) => { if (c === '#5d6b45') return dot(p, c, x, y, 8, 4, a); for (let k = 0; k < 5; k++) dot(p, c, x + Math.cos(a + k * 1.257) * 3.4, y + Math.sin(a + k * 1.257) * 3.4, 2.9); dot(p, '#d8b860', x, y, 1.7); }));
  cell('curtain', 48, 64, '#2a2013', (p, w, h) => { fill(p, '#d8d2c2'); for (let i = 0; i < 9; i++) { const g = p.createLinearGradient(i * 5.4, 0, i * 5.4 + 5.4, 0); g.addColorStop(0, 'rgba(60,50,40,.42)'); g.addColorStop(0.45, 'rgba(255,252,240,.35)'); g.addColorStop(1, 'rgba(60,50,40,.3)'); fill(p, g, i * 5.4, 0, 5.4, h); } fill(p, 'rgba(40,32,24,.35)', 0, 0, w, 4); }, 0.3);
  // Rooms behind the shop windows, each with its own fittings: lamps under the ceiling, and the street as a pale shine on the glass.
  const room = (name: string, back: string, low: string, shine: number, dark: number, fit: Draw) => cell(name, 250, 124, shine, (p, w, h) => {
    const g = p.createLinearGradient(0, 0, 0, h); g.addColorStop(0, back); g.addColorStop(1, low); fill(p, g); fill(p, 'rgba(20,14,10,.5)', 0, 0, w, h * 0.12); fit(p, w, h);
    for (let i = 0; i < 4; i++) { const u = w * (0.13 + i * 0.25), v = h * (0.16 + 0.05 * luck(i, w)), k = p.createRadialGradient(u, v, 2, u, v, 34); k.addColorStop(0, 'rgba(255,225,150,.55)'); k.addColorStop(1, 'rgba(255,225,150,0)'); fill(p, k, u - 34, v - 34, 68, 68); fill(p, 'rgba(20,14,10,.6)', u - 0.6, 0, 1.2, v); dot(p, '#fff1c6', u, v, 6, 5); }
    p.fillStyle = 'rgba(200,215,225,.12)'; for (const u of [0.08, 0.52]) { p.beginPath(); p.moveTo(w * u, h); p.lineTo(w * (u + 0.2), 0); p.lineTo(w * (u + 0.33), 0); p.lineTo(w * (u + 0.13), h); p.fill(); }
  }, dark);
  const goods = (inks: string[], a: number, b = 0) => inks[Math.floor(luck(a, b) * inks.length)];
  room('cafe', '#7a4a26', '#b9824a', 0.62, 0.64, (p) => {
    for (const x of [18, 72, 126]) { fill(p, '#1b1f1d', x, 24, 46, 27); for (let i = 0; i < 4; i++) fill(p, 'rgba(240,235,215,.6)', x + 5, 29 + i * 5, 16 + 18 * luck(i, x), 1.6); }
    fill(p, '#3f2614', 14, 66, 162, 3); for (let i = 0; i < 15; i++) fill(p, ['#efe6d2', '#c96f4a', '#7f9a8c'][i % 3], 18 + i * 10.5, 59, 6, 7);
    fill(p, '#5a3820', 0, 90, 196, 34); fill(p, '#d9b27c', 0, 86, 200, 4); for (let i = 0; i < 9; i++) fill(p, 'rgba(20,12,6,.35)', 10 + i * 22, 91, 1.5, 33);
    fill(p, '#b9bcbc', 26, 72, 34, 14); fill(p, '#3a3d3e', 30, 77, 26, 6); fill(p, 'rgba(240,232,200,.5)', 100, 73, 62, 13); for (let i = 0; i < 6; i++) fill(p, goods(['#8a4a26', '#e9c98a', '#c4574a'], i), 104 + i * 9.5, 79, 6, 6); fill(p, '#33200f', 212, 98, 34, 3); fill(p, '#33200f', 228, 98, 3, 26);
  });
  room('books', '#5d4732', '#8c7250', 0.55, 0.6, (p) => {
    for (let s = 0; s < 5; s++) { const u = 33 + s * 16.5; for (let i = 0; i < 45; i++) { const k = 9 + 5 * luck(i, s + 2); if (luck(i, s) > 0.07) fill(p, goods(['#8f2f28', '#2f5a7c', '#c9a23f', '#3f6e4c', '#d8cdb4', '#5a3a6a', '#26343a'], i, s + 9), 3 + i * 5.5, u - k, 4.7, k); } fill(p, '#2a190d', 0, u, 250, 2.4); }
    for (const x of [0, 82, 164, 246]) fill(p, '#36210f', x, 15, 4, 88); fill(p, '#6b4526', 54, 106, 132, 5); for (let i = 0; i < 11; i++) for (let k = 0; k < 1 + 3 * luck(i, 7); k++) fill(p, goods(['#c9a23f', '#8f2f28', '#d8cdb4', '#2f5a7c'], i, k), 60 + i * 11, 103 - k * 3, 9, 2.6);
  });
  room('market', '#7d8a78', '#b0b18e', 0.62, 0.58, (p) => {
    for (let s = 0; s < 3; s++) { const u = 44 + s * 19; for (let i = 0; i < 24; i++) { const k = 9 + 4 * luck(i, s + 5); fill(p, goods(['#c1392b', '#e2a02f', '#5d8f3c', '#d9d2bf', '#8d4a86', '#e6c84a', '#3f7da6'], Math.floor(i / 3), s + 13), 4 + i * 10.2, u - k, 8.6, k); } fill(p, '#e4dfcf', 0, u, 250, 2); }
    for (let c = 0; c < 5; c++) { fill(p, '#7a5430', 3 + c * 50, 104, 45, 20); for (let i = 0; i < 16; i++) dot(p, ['#d0482c', '#e79a2c', '#7da43a', '#c9cf52', '#7b3550'][c], 7 + c * 50 + (i % 8) * 5.2, 103 - Math.floor(i / 8) * 4, 3.2); }
  });
  // The hall of the bank: a long counter behind panes, a clock, a plant, and nothing to buy.
  room('hall', '#a99f88', '#c9bfa4', 0.6, 0.6, (p) => {
    fill(p, 'rgba(90,70,46,.35)', 0, 66, 250, 58); for (const x of [38, 196]) { fill(p, '#5b4027', x - 15, 32, 30, 22); fill(p, '#8fa39a', x - 12, 35, 24, 16); } dot(p, '#3a2a1a', 118, 40, 10); dot(p, '#f3efe0', 118, 40, 8.4); fill(p, '#2a1f15', 117.3, 34, 1.4, 6.5); fill(p, '#2a1f15', 118, 39.3, 5, 1.4);
    fill(p, '#64452b', 10, 88, 188, 36); fill(p, '#c8a274', 6, 84, 196, 4.5); for (let i = 0; i < 4; i++) { fill(p, 'rgba(30,18,8,.28)', 16 + i * 47, 94, 38, 24); fill(p, 'rgba(235,245,240,.34)', 14 + i * 47, 62, 38, 22); fill(p, '#c9ad6e', 52 + i * 47, 60, 1.8, 24); }
    fill(p, '#7c4a32', 220, 104, 16, 20); for (let i = 0; i < 34; i++) dot(p, ['#2f4a2a', '#44643a', '#5c7c48'][i % 3], 228 + (luck(i, 1) - 0.5) * 34, 88 + (luck(i, 2) - 0.5) * 36, 7, 2.6, luck(i, 3) * 3);
  });
  room('florist', '#5f7458', '#9aa583', 0.6, 0.58, (p) => {
    const inks = ['#e07a92', '#f2ecdc', '#e2a23a', '#b8405a', '#8f6fb0', '#f0d25a']; for (let s = 0; s < 3; s++) { const u = 62 + s * 26; for (let i = 0; i < 11; i++) { const x = 13 + i * 22.4 + s * 5, c = goods(inks, i, s + 3); for (let k = 0; k < 9; k++) dot(p, k < 5 ? '#3f5f35' : c, x + (luck(i, k + s) - 0.5) * 18, u - 12 - luck(k, i + s) * 10 + (k < 5 ? 5 : -1), 4.2, 3.2); fill(p, s % 2 ? '#8d979a' : '#a8623c', x - 5, u - 7, 10, 9); } fill(p, '#4a3421', 0, u + 2, 250, 2.6); }
    for (let i = 0; i < 46; i++) dot(p, i % 4 ? '#466b3c' : '#7f9f5a', luck(i, 31) * 250, 12 + luck(i, 32) * 15, 7, 2.6, luck(i, 33) * 3);
  });
  room('tools', '#8b6f4a', '#a98c62', 0.6, 0.6, (p) => {
    for (let i = 0; i < 17; i++) { const x = 9 + i * 14.4, c = goods(['#b23a2e', '#2f5a7c', '#c9a23f', '#3a3d3e'], i, 6), k = i % 4; if (k === 1) { p.strokeStyle = '#2b2c2d'; p.lineWidth = 2.6; p.beginPath(); p.arc(x + 1, 44, 9, 0, 7); p.stroke(); } else { fill(p, k ? c : '#4a3421', x, 34, 2.6, 26); if (k === 0) fill(p, '#8d979a', x - 4, 31, 11, 5); else if (k === 2) fill(p, '#c3c8c8', x - 3, 52, 9, 11); else dot(p, '#c3c8c8', x + 1.3, 34, 4.5); } }
    for (let s = 0; s < 2; s++) { const u = 84 + s * 17; for (let i = 0; i < 20; i++) { const k = 6 + 7 * luck(i, s + 41); fill(p, goods(['#c3c8c8', '#b23a2e', '#d9c27a', '#3f6e8c', '#4a4d4f'], Math.floor(i / 2), s + 17), 4 + i * 12.3, u - k, 10, k); } fill(p, '#3b2a1a', 0, u, 250, 2.4); }
    fill(p, '#5a3d25', 0, 106, 250, 18); for (let i = 0; i < 12; i++) { fill(p, 'rgba(20,12,6,.4)', i * 21, 106, 1.5, 18); fill(p, '#c9ad6e', 8 + i * 21, 113, 6, 1.8); }
  });
  // Whoever is inside is a cell of its own, so that no two windows are alike.
  for (let n = 0; n < 3; n++) cell(`folk${n}`, 44, 96, 0.34, (p) => {
    const [coat, legs, hair, skin] = [['#46586b', '#23262c', '#2b1c14', '#c08a68'], ['#8a5a3c', '#33302e', '#6b4526', '#d9ab88'], ['#56693f', '#2b3445', '#191512', '#7c5238']][n], limb = (c: string, w: number, ...q: number[]) => { p.strokeStyle = c; p.lineWidth = w; p.lineCap = p.lineJoin = 'round'; p.beginPath(); for (let i = 0; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); p.stroke(); };
    limb(legs, 7.5, 18.5, 54, 17.5, 74, 17, 92); limb(legs, 7.5, 26, 54, 27.5, 74, 28, 92); p.fillStyle = coat; p.beginPath(); p.moveTo(17, 18); p.quadraticCurveTo(22, 15.5, 27, 18); p.quadraticCurveTo(33.5, 20, 33, 30); p.lineTo(31, n === 2 ? 64 : 55); p.lineTo(13, n === 2 ? 64 : 55); p.lineTo(11, 30); p.quadraticCurveTo(10.5, 20, 17, 18); p.fill();
    if (n === 1) { limb(coat, 5.5, 13, 23, 9.5, 37, 18, 42); limb(coat, 5.5, 31, 23, 36, 35, 29, 28); fill(p, '#efe6d2', 25, 22, 5, 6); } else { limb(coat, 5.5, 13, 23, 9.5, 38, 10.5, 51); limb(coat, 5.5, 31, 23, 35, 37, n ? 24 : 35, n ? 41 : 51); if (!n) { fill(p, '#c9b98e', 29, 53, 12, 15); limb('#c9b98e', 1.4, 32, 53, 35, 48, 38, 53); } }
    fill(p, skin, 19.8, 13, 4.6, 6); dot(p, skin, 22, 9.5, 5, 6.2); dot(p, hair, 22, 6.8, 5.7, 4.4); if (n === 1) { dot(p, hair, 17.4, 11, 2.4, 6.5); dot(p, hair, 26.6, 11, 2.4, 6.5); }
  }, 0.5);
  // The hall behind the tall window: pale walls, a round lamp, leaves on the landing.
  cell('stairs', 120, 200, 0.7, (p, w, h) => {
    const g = p.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fdf8e6'); g.addColorStop(1, '#cfd3ae'); fill(p, g); fill(p, 'rgba(90,70,40,.35)', 0, h * 0.8, w, h * 0.2); dot(p, '#fffdf0', w * 0.62, h * 0.42, 15, 9); fill(p, '#8a7a55', w * 0.62 - 1, 0, 2, h * 0.38);
    for (let i = 0; i < 90; i++) dot(p, ['#2f4a2a', '#44643a', '#5c7c48'][i % 3], w * (i % 2 ? 0.82 : 0.17) + (luck(i, 1) - 0.5) * 44, h * 0.72 + (luck(i, 2) - 0.5) * 50, 7, 3, luck(i, 3) * 3);
  }, 0.42);
  // Names. The two words of the first can also stand one above the other.
  cell('centre', 620, 56, 0.85, (p, _w, h) => { write(p, 'WALLINGFORD', 199, h / 2 + 2, 52, '#fbfaf2', 386, SERIF); write(p, 'CENTER', 512, h / 2 + 2, 52, '#fbfaf2', 208, SERIF); });
  cell('retail', 420, 34, 0.3, (p, w, h) => { fill(p, '#d9c79a'); write(p, 'RETAIL  SHOPS  AND  RESTAURANTS', w / 2, h / 2 + 1, 19, '#33302a', w * 0.86); });
  cell('school', 420, 32, 0.12, (p, w, h) => { fill(p, '#e8e6de'); write(p, 'INTERLAKE  PUBLIC  SCHOOL', w / 2, h / 2 + 1, 22, '#2d3430', w * 0.8); });
  // The deco letters of the movie house: low, broad and fat on one side, a thin line on the other, neon all around.
  cell('guild', 408, 92, 0.85, (p) => {
    const face = '#efdf93', tube = '#ff8468', part = (draw: () => void, thin = false) => { p.beginPath(); draw(); p.fillStyle = face; if (!thin) p.fill(); p.lineWidth = thin ? 7.5 : 3.2; p.strokeStyle = thin ? face : tube; p.stroke(); if (thin) { p.lineWidth = 3.2; p.strokeStyle = tube; p.stroke(); } };
    part(() => { p.arc(44, 46, 40, pi / 2, pi * 1.5); p.closePath(); }); part(() => p.arc(44, 46, 39, pi * 1.5, pi * 1.5 + 1.02), true); part(() => { p.moveTo(52, 45); p.lineTo(86, 45); p.arc(44, 45, 42, 0, pi / 2); }, true);
    part(() => { p.moveTo(126, 80); p.quadraticCurveTo(146, 92, 170, 80); }, true); part(() => p.rect(118, 26, 30, 58)); part(() => p.rect(163, 26, 30, 60));
    part(() => p.rect(221, 30, 30, 56)); part(() => p.ellipse(236, 16, 17, 9, 0, 0, 7)); part(() => p.rect(277, 14, 30, 72));
    part(() => { p.ellipse(374, 58, 43, 28, 0, pi / 2, pi * 1.5); p.lineTo(374, 40); p.ellipse(374, 58, 18, 18, 0, pi * 1.5, pi / 2, true); p.closePath(); }); part(() => p.rect(374, 14, 30, 72));
  });
  cell('blade', 150, 276, 0.42, (p, w, h) => {
    p.fillStyle = '#c4bcb6'; p.beginPath(); p.roundRect(0, 0, w, h + 40, 24); p.fill(); for (let i = 0; i < 12; i++) fill(p, 'rgba(110,84,70,.13)', luck(i, 1) * w, luck(i, 2) * h * 0.5, 2, 40 + 60 * luck(i, 3));
    const line = (draw: () => void) => { p.lineJoin = 'round'; for (const [t, c] of [[20, '#5b3733'], [15, '#a56f67'], [3.6, '#ffb3a0']] as const) { p.lineWidth = t; p.strokeStyle = c; p.beginPath(); draw(); p.stroke(); } };
    line(() => { p.moveTo(58, 42); p.lineTo(16, 146); p.lineTo(84, 144); }); line(() => { p.moveTo(60, 44); p.lineTo(60, 192); }); line(() => { p.moveTo(134, 74); p.lineTo(94, 92); p.lineTo(88, 134); p.quadraticCurveTo(138, 124, 136, 176); p.quadraticCurveTo(130, 226, 72, 244); });
    write(p, 'TH', 32, 220, 26, '#8c5a52');
  });
  const board = (lines: string[], inks: string[]): Draw => (p, w, h) => { fill(p, '#f1eee2'); for (let i = 1; i < 6; i++) fill(p, '#b9bdc0', 0, (i * h) / 6, w, 1.3); for (let i = 1; i < 6; i++) fill(p, '#cfcfc8', (i * w) / 6, 0, 1.3, h); lines.forEach((l, i) => write(p, l, w / 2, ((i + 0.55) * h) / 3, 32, inks[i], w * (l.length < 12 ? 0.6 : 0.92))); };
  cell('board0', 300, 116, 0.9, board(['TWO WHEELS', 'AND A LOT OF RAIN', '7.00   9.15'], ['#a5241c', '#1c1a18', '#22408c']));
  cell('board1', 300, 116, 0.9, board(['SATURDAY MATINEE', 'THE HOUSE ON BURKE', 'ALL SEATS 2.30'], ['#22408c', '#1c1a18', '#a5241c']));
  cell('tickets', 120, 30, 0.95, (p, w, h) => { fill(p, '#1c1412'); write(p, 'TICKETS', w / 2, h / 2 + 1, 23, '#ff4a35', w * 0.86); });
  cell('number', 64, 26, 0.1, (p, w, h) => { fill(p, '#cb8078'); write(p, '2115', w / 2, h / 2 + 1, 24, '#2c1d1b'); });
  [...'GUILD'].forEach((l, i) => cell(`disc${i}`, 56, 56, 0.9, (p, w) => { dot(p, '#f0a432', w / 2, w / 2, 27); dot(p, '#8c2f2a', w / 2, w / 2, 19); write(p, l, w / 2, w / 2 + 2, 27, '#ffd98a'); }));
  cell('forty', 150, 66, 0.7, (p, w, h) => { fill(p, '#2d5f86'); write(p, '45', w / 2 - 14, h / 2 + 4, 62, '#f3ead2'); write(p, 'TH', w - 36, 22, 24, '#f3ead2'); });
  cell('rails', 220, 56, 0.85, (p, w, h) => { fill(p, '#ecebe2'); for (let i = 1; i < 6; i++) fill(p, '#a9aaa6', 0, (i * h) / 6, w, 1.4); write(p, 'BACK IN A MINUTE', w / 2, h / 2 + 2, 22, '#2a2624', w * 0.8); });
  cell('patio', 96, 30, 0.2, (p, w, h) => { fill(p, '#efe7d2'); write(p, 'PATIO', w / 2, h / 2 + 1, 24, '#2b2421', w * 0.8); });
  // Signs. A number is the colour of the awning that carries the letters. Only the letters shine at night.
  const RED = 0xa3242c, WINE = 0x7a2430, GREEN = 0x1f5a4a, CLOTH = 0x1b1c1e;
  for (const [n, words, ground, ink, font = PLAIN, shine = 0.5] of [
    ['pharmacy', 'PHARMACY', CLOTH, '#f4f2ea'], ['hardware', 'HARDWARE', CLOTH, '#f4e6d2'], ['bakery', 'BAKERY', CLOTH, '#f3d9a4', SERIF], ['food', 'FOOD MARKET', '#14171a', '#f2b632', PLAIN, 0.95], ['late', 'OPEN  LATE', '#14171a', '#f2b632', PLAIN, 0.95], ['entrance', 'ENTRANCE', '#14171a', '#e8e4da'], ['exit', 'EXIT', '#1c1412', '#ff4a35', PLAIN, 0.95],
    ['kitchen', 'KITCHEN  &  BAR', 0x2f6fae, '#f7f2e4', PLAIN, 0.6], ['bicycles', 'BICYCLES', 0x1f4a3a, '#f1e7c9'], ['toys', 'TOYS', GREEN, '#ffd257'], ['tea', 'TEA  ROOM', GREEN, '#f2ecd8', SERIF], ['flowers', 'FLOWERS', GREEN, '#f7cfd4', SERIF], ['records', 'RECORDS', GREEN, '#f2ecd8'], ['yarn', 'YARN', GREEN, '#f3c9a0', SERIF],
    ['books', 'BOOKS', WINE, '#f0dfae', SERIF], ['tailor', 'TAILOR', WINE, '#f2ecd8', SERIF], ['shoes', 'SHOES', WINE, '#f7e8c6'], ['barber', 'BARBER', RED, '#fbf3e4'], ['cameras', 'CAMERAS', RED, '#fbf3e4'], ['bank', 'BANK', 0x8e1f27, '#f3c945', SERIF, 0.75],
  ] as [string, string, number | string, string, string?, number?][]) { const text = (back: string): Draw => (p, w, h) => { fill(p, back); write(p, words, w / 2, h / 2 + 2, 24, ink, w * 0.88, font); }; cell(`s-${n}`, 168, 34, shine, text('#000'), text(typeof ground === 'string' ? ground : `#${new THREE.Color(ground).multiplyScalar(0.87).getHexString()}`)); }
  // Doors, two leaves each.
  const doors = (wood: string, edge: string, pane: string, high: number): Draw => (p, w, h) => { fill(p, edge); for (const u of [3, w / 2 + 1]) { const b = w / 2 - 4; fill(p, wood, u, 3, b, h - 3); fill(p, edge, u + 6, h * 0.06, b - 12, h * high); fill(p, pane, u + 8, h * 0.06 + 2, b - 16, h * high - 4); fill(p, '#c9c4b8', u < 9 ? u + b - 5 : u + 2, h * 0.48, 3, 20); } };
  cell('dark', 100, 140, 0.45, doors('#2c2a2a', '#151515', '#a9824e', 0.76), doors('#262a2b', '#141617', '#2f3b40', 0.76)); cell('steel', 100, 140, 0.12, doors('#a9aaa6', '#76777a', '#c3c4c0', 0.8)); cell('glazed', 100, 140, 0.5, doors('#d6d5ce', '#a8a8a2', '#a08f62', 0.84), doors('#d6d5ce', '#8f908c', '#27343a', 0.84)); cell('maroon', 100, 140, 0.05, doors('#54242a', '#30161a', '#5e2a30', 0.8));
  for (let n = 0; n < 5; n++) cell(`poster${n}`, 64, 92, 0.35, (p, w) => {
    const [a, b, c] = [['#1d3b57', '#f0b545', '#e9e2cc'], ['#b5392c', '#f4dcae', '#2a1d1c'], ['#e0c270', '#2c4a46', '#7e2b22'], ['#35264d', '#e48a72', '#f3e9d2'], ['#e8e1d0', '#2f6a78', '#c1472f']][n]; fill(p, a);
    if (n % 3 === 0) { dot(p, b, w * 0.6, 32, 17); fill(p, c, 0, 52, w, 5); } else if (n % 3 === 1) for (let k = 0; k < 5; k++) fill(p, k % 2 ? b : c, 8 + k * 10, 56 - k * 9, 7, k * 9 + 6); else { p.fillStyle = b; p.beginPath(); p.moveTo(6, 58); p.lineTo(32, 12); p.lineTo(58, 58); p.fill(); }
    fill(p, c, 7, 66, w - 14, 7); fill(p, c, 14, 77, w - 28, 3); fill(p, c, 18, 83, w - 36, 2);
  });
  // Puts them on the sheet, the tall ones first, each into the first gap that is large enough.
  const gaps: [number, number, number, number][] = [[0, 0, SIZE, SIZE]]; list.sort((a, b) => b.h - a.h);
  for (const c of list) {
    const i = gaps.findIndex((g) => g[2] >= c.w && g[3] >= c.h); if (i < 0) { console.warn('wallingford: the sheet is full', c.name); continue; }
    const [x, y, w, h] = gaps[i], e = ENDLESS.has(c.name) ? 20 : c.w === 24 ? 7 : 1; gaps.splice(i, 1, [x + c.w + 2, y, w - c.w - 2, c.h], [x, y + c.h + 2, w, h - c.h - 2]); c.x = x; c.y = y;
    cells.set(c.name, [(x + e) / SIZE, 1 - (y + c.h - e) / SIZE, (x + c.w - e) / SIZE, 1 - (y + e) / SIZE]);
  }
  const [l, b, r, t] = cells.get('centre')!; cells.set('centre0', [l, b, l + (r - l) * 0.64, t]).set('centre1', [l + (r - l) * 0.655, b, r, t]);
  // Every other shop shows only the shelves of the market, not its crates of fruit.
  const [ml, mb, mr, mt] = cells.get('market')!; cells.set('wares', [ml, mb + (mt - mb) * 0.31, mr, mt]);
  // What is clear stays clear by day. The second sheet, half as large, holds the light at night: a picture made as bright as it shines, or one colour.
  const put = (p: Pen, c: Cell, what: Draw) => { p.save(); p.beginPath(); p.rect(c.x, c.y, c.w, c.h); p.clip(); p.translate(c.x, c.y); what(p, c.w, c.h); p.restore(); };
  glow.fillRect(0, 0, SIZE, SIZE); glow.scale(0.5, 0.5);
  for (const c of list) {
    if (typeof c.shine === 'string') fill(glow, c.shine, c.x, c.y, c.w, c.h); else if (c.shine) { put(glow, c, c.night); fill(glow, `rgba(0,0,0,${1 - c.shine})`, c.x, c.y, c.w, c.h); }
    put(pen, c, typeof c.day === 'function' ? c.day : c.night); if (typeof c.day === 'number') { pen.globalCompositeOperation = 'source-atop'; fill(pen, `rgba(14,20,26,${c.day})`, c.x, c.y, c.w, c.h); pen.globalCompositeOperation = 'source-over'; }
  }
  const [map, emissiveMap] = [paper, lamp].map((c) => { const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; return m; });
  sheet = new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.2, vertexColors: true, roughness: 0.86, side: THREE.DoubleSide, alphaTest: 0.45 });
  sheet.addEventListener('dispose', () => emissiveMap.dispose());
  return sheet;
}

// ---- Walls, frames and mouldings, gathered into one mesh per material. ----

/** wall: brick. glass: panes. trim: paint, signs and lamps from the sheet. */
type Kind = 'wall' | 'glass' | 'trim';
/** An opening in a wall: x from, x to, y from, y to, and whether its top is round. */
type Hole = [x0: number, x1: number, y0: number, y1: number, round?: boolean];
/** Corners drawn so far with one material. The arrays grow as they fill. */
interface List { p: Float32Array; n: Float32Array; c: Float32Array; t: Float32Array; size: number }
const empty = (n: number): List => ({ p: new Float32Array(n * 3), n: new Float32Array(n * 3), c: new Float32Array(n * 3), t: new Float32Array(n * 2), size: 0 });
/** Something that stands on the ground at one point: how far its faces reach in each list, and how high it stands now. */
interface Piece { x: number; z: number; from: Partial<Record<Kind, number>>; to: Partial<Record<Kind, number>>; y: number }
const tints = new Map<number, P3>();
const tint = (c: number) => { let t = tints.get(c); if (!t) { const k = new THREE.Color(c); tints.set(c, (t = [k.r, k.g, k.b])); } return t; };
const shades = new Map<number, number>();
const shade = (c: number, by: number) => { const k = c * 512 + Math.round(by * 100); let s = shades.get(k); if (s === undefined) shades.set(k, (s = new THREE.Color(c).multiplyScalar(by).getHex())); return s; };
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const less = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Roughly how long the way from a to b is. */
const span = (a: P3, b: P3) => Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) + Math.abs(b[2] - a[2]);
const four = (...n: P3): P3[] => [n, n, n, n];
/** Where each side of a block looks: f front, k back, l left, r right, t top, b bottom. */
const LOOK = { f: four(0, 0, 1), k: four(0, 0, -1), l: four(-1, 0, 0), r: four(1, 0, 0), t: four(0, 1, 0), b: four(0, -1, 0) };
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Points along an arc around x, y from angle a to b, against the clock. */
const arc = (x: number, y: number, r: number, n: number, a = 0, b = pi): P2[] => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [x + Math.cos(t) * r, y + Math.sin(t) * r]; });
/** For each point of a line the way to its left, longer at a bend. */
const beside = (p: P2[], closed: boolean): P2[] => p.map((q, i) => {
  const n = p.length, one = (a: P2, b: P2): P2 => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }, back = closed || i > 0 ? p[(i + n - 1) % n] : null, next = closed || i < n - 1 ? p[(i + 1) % n] : null;
  const c = back ? one(back, q) : one(q, next!), d = next ? one(q, next) : c, m: P2 = [c[0] + d[0], c[1] + d[1]], k = 2 / Math.max(0.62, m[0] ** 2 + m[1] ** 2); return [m[0] * k, m[1] * k];
});

/**
 * Everything is drawn as seen by somebody in front of a wall: x to the right, y up, z towards the one who looks.
 * on() goes to a wall, given by its left and its right end on the map.
 */
class Work {
  private list: Record<Kind, List>;
  /** How plain painted walls look: '' or one of the endless pictures. */
  skin = '';
  /** The picture for light paint: whose light lies on it at night. */
  lit = 'pale';
  /** How much higher everything is drawn. */
  lift = 0;
  private ox = 0; private oz = 0; private rx = 1; private rz = 0; private cos: number; private sin: number; private count = 0;
  /** Who stood in the last window: nobody is seen twice in a row. */
  private last = 0;
  readonly pieces: Piece[] = [];
  /** room: how many corners it will need, roughly. More are made when it is too few. */
  constructor(private mid: P2, look: number, room = 40000) { this.list = { wall: empty(4000), glass: empty(2000), trim: empty(room) }; this.cos = Math.cos((look * pi) / 180); this.sin = Math.sin((look * pi) / 180); }
  /** From the map into the frame of the model. */
  map = ([x, z]: P2): P2 => { x -= this.mid[0]; z -= this.mid[1]; return [x * this.cos + z * this.sin, z * this.cos - x * this.sin]; };
  on(a: P2, b: P2) { const [ax, az] = this.map(a), [bx, bz] = this.map(b), l = Math.hypot(bx - ax, bz - az); this.ox = ax; this.oz = az; this.rx = (bx - ax) / l; this.rz = (bz - az) / l; return l; }
  /** What follows stands on the ground at this point of the map, seen from the south, or turned by so many degrees. */
  stand(at: P2, turn = 0) { const now = () => Object.fromEntries((Object.keys(this.list) as Kind[]).map((k) => [k, this.size(k)])), last = this.pieces.at(-1); if (last) last.to = now(); const [x, z] = this.map(at), a = (turn * pi) / 180; this.pieces.push({ x, z, from: now(), to: {}, y: 0 }); this.lift = 0; this.on(at, [at[0] + Math.cos(a), at[1] + Math.sin(a)]); return this; }
  size(kind: Kind) { return this.list[kind].size; }
  /** One corner. n is its normal in the frame of the wall. */
  private put(l: List, a: P3, n: P3, c: P3, u: number, v: number) {
    const i = l.size++, j = i * 3, rx = this.rx, rz = this.rz; if (j >= l.p.length) for (const k of ['p', 'n', 'c', 't'] as const) { const more = new Float32Array(l[k].length * 2); more.set(l[k]); l[k] = more; }
    l.p[j] = this.ox + a[0] * rx - a[2] * rz; l.p[j + 1] = a[1] + this.lift; l.p[j + 2] = this.oz + a[0] * rz + a[2] * rx;
    l.n[j] = n[0] * rx - n[2] * rz; l.n[j + 1] = n[1]; l.n[j + 2] = n[0] * rz + n[2] * rx;
    l.c[j] = c[0]; l.c[j + 1] = c[1]; l.c[j + 2] = c[2]; l.t[i * 2] = u; l.t[i * 2 + 1] = v;
  }
  /** Four corners against the clock, from the lower left. cell: a picture from the sheet. ns: normals of a round body. */
  quad(kind: Kind, col: number, a: P3, b: P3, c: P3, d: P3, cell = '', ns?: P3[]) {
    const l = this.list[kind], t = tint(cell && !TINTED.has(cell) ? 0xffffff : col); let u0 = 0, v0 = 0, u1 = 0, v1 = 0;
    if (kind === 'trim') {
      const q = cells.get(cell || (t[0] + t[1] + t[2] > 0.97 ? this.lit : 'plain'))!; u0 = q[0]; v0 = q[1]; u1 = q[2]; v1 = q[3];
      if (!cell) { const w = Math.min(1, span(a, b) / 9), h = Math.min(1, span(a, d) / 9), i = this.count++; u0 += (u1 - u0) * (1 - w) * DICE[i & 511]; v0 += (v1 - v0) * (1 - h) * DICE[(i * 7 + 3) & 511]; u1 = u0 + (q[2] - q[0]) * w; v1 = v0 + (q[3] - q[1]) * h; }
    }
    let na: P3, nb: P3, nc: P3, nd: P3;
    if (ns) { na = ns[0]; nb = ns[1]; nc = ns[2]; nd = ns[3]; } else { let f = less(d, a); if (Math.abs(f[0]) + Math.abs(f[1]) + Math.abs(f[2]) < 1e-6) f = less(c, a); na = nb = nc = nd = unit(cross(less(b, a), f)); }
    this.put(l, a, na, t, u0, v0); this.put(l, b, nb, t, u1, v0); this.put(l, c, nc, t, u1, v1); this.put(l, a, na, t, u0, v0); this.put(l, c, nc, t, u1, v1); this.put(l, d, nd, t, u0, v1);
  }
  tri(kind: Kind, col: number, a: P3, b: P3, c: P3) {
    const l = this.list[kind], t = tint(col), q = unit(cross(less(b, a), less(c, a))), e = cells.get(t[0] + t[1] + t[2] > 0.97 ? this.lit : 'plain')!, m = (e[0] + e[2]) / 2, o = (e[1] + e[3]) / 2; for (const p of [a, b, c]) this.put(l, p, q, t, m, o);
  }
  /** A flat shape under an endless picture, corners against the clock. along: which way its rows run. */
  cover(cell: string, col: number, pts: P3[], along?: P3) {
    const k = 2.4, l = this.list.trim, t = tint(col), [u0, v0, u1, v1] = cells.get(cell)!, n = unit(cross(less(pts[1], pts[0]), less(pts[2], pts[0]))), u = unit(along ?? less(pts[1], pts[0])), v = cross(n, u), far = dot(pts[0], n), q = pts.map((p): P2 => [dot(p, u) / k, dot(p, v) / k]);
    const cut = (p: P2[], i: 0 | 1, at: number, s: number) => p.flatMap((a, j): P2[] => { const b = p[(j + 1) % p.length], da = (a[i] - at) * s, db = (b[i] - at) * s, m = da / (da - db); return [...(da >= 0 ? [a] : []), ...(da >= 0 !== db >= 0 ? [[a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m] as P2] : [])]; });
    const low = (i: 0 | 1) => Math.floor(Math.min(...q.map((p) => p[i])) + 1e-6), high = (i: 0 | 1) => Math.max(...q.map((p) => p[i])) - 1e-6;
    for (let i = low(0); i < high(0); i++) { const strip = cut(cut(q, 0, i, 1), 0, i + 1, -1); for (let j = low(1); j < high(1); j++) {
      const p = cut(cut(strip, 1, j, 1), 1, j + 1, -1), at = ([a, b]: P2) => this.put(l, [u[0] * a * k + v[0] * b * k + n[0] * far, u[1] * a * k + v[1] * b * k + n[1] * far, u[2] * a * k + v[2] * b * k + n[2] * far], n, t, u0 + (u1 - u0) * (a - i), v0 + (v1 - v0) * (b - j));
      for (let m = 2; m < p.length; m++) { at(p[0]); at(p[m - 1]); at(p[m]); }
    } }
    return this;
  }
  flat(kind: Kind, col: number, x0: number, x1: number, y0: number, y1: number, z = 0, cell = kind === 'trim' ? this.skin : '') {
    if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4) return this;
    if (ENDLESS.has(cell)) {
      const k = 2.4, l = this.list.trim, t = tint(col), n: P3 = [0, 0, 1], [u0, v0, u1, v1] = cells.get(cell)!;
      for (let i = Math.floor(x0 / k + 1e-6); i * k < x1 - 1e-6; i++) for (let j = Math.floor(y0 / k + 1e-6); j * k < y1 - 1e-6; j++) {
        const a = Math.max(x0, i * k), b = Math.min(x1, (i + 1) * k), c = Math.max(y0, j * k), d = Math.min(y1, (j + 1) * k), at = (x: number, y: number) => this.put(l, [x, y, z], n, t, u0 + (u1 - u0) * (x / k - i), v0 + (v1 - v0) * (y / k - j));
        at(a, c); at(b, c); at(b, d); at(a, c); at(b, d); at(a, d);
      }
      return this;
    }
    this.quad(kind, col, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], cell, LOOK.f); return this;
  }
  /** A room behind a window, now and then turned round, with people in it. A narrow window shows only a part of it. floor: how high they stand. */
  view(room: string, x0: number, x1: number, y0: number, y1: number, z: number, part = luck(x0, x1), floor = y0 - 0.55) {
    const [u, v, r, t] = cells.get(room)!, wide = Math.min(1, (x1 - x0) / (y1 - y0) / 1.85), a = u + (r - u) * (1 - wide) * part, b = a + (r - u) * wide, seed = x0 + this.ox * 3 + this.oz; cells.set('part', luck(seed, 1) > 0.5 ? [b, v, a, t] : [a, v, b, t]); this.flat('trim', 0, x0, x1, y0, y1, z, 'part');
    const high = 1.72, half = 0.39, low = Math.max(y0, floor), top = Math.min(y1, floor + high); if (room === 'stairs' || top - low < 0.7 || x1 - x0 < 0.8) return this;
    for (let i = 0, n = Math.max(1, Math.round((x1 - x0) / 1.9)); i < n; i++) { if (luck(seed + i, 2) < 0.3) continue; const [e, f, g, h] = cells.get(`folk${(this.last = (this.last + 1 + Math.round(luck(seed + i, 3))) % 3)}`)!, c = clamp(x0 + ((i + 0.2 + 0.6 * luck(seed + i, 4)) / n) * (x1 - x0), x0 + half, x1 - half), k = (y: number) => f + ((h - f) * (y - floor)) / high, s = luck(seed + i, 5) > 0.5; cells.set('part', [s ? g : e, k(low), s ? e : g, k(top)]); this.flat('trim', 0, c - half, c + half, low, top, z + 0.02, 'part'); }
    return this;
  }
  /** A row of bricks that stand upright. */
  course(col: number, x0: number, x1: number, y0: number, y1: number, z = 0.012) { const n = Math.max(1, Math.round((x1 - x0) / 2.4)), k = (x1 - x0) / n; for (let i = 0; i < n; i++) this.flat('trim', col, x0 + k * i, x0 + k * (i + 1), y0, y1, z, 'course'); return this; }
  /** A curved bracket under a cornice, its middle at x and its top at y: deep above, thin at the foot. */
  corbel(col: number, x: number, y: number, out = 0.44, high = 0.86, half = 0.065) {
    const p = [[1, 0], [1, 0.15], [0.62, 0.36], [0.32, 0.6], [0.44, 0.8], [0.3, 0.95], [0, 1]], a = x - half, b = x + half;
    for (let i = 1; i < p.length; i++) { const z0 = p[i][0] * out, y0 = y - p[i][1] * high, z1 = p[i - 1][0] * out, y1 = y - p[i - 1][1] * high; this.quad('trim', col, [a, y0, z0], [b, y0, z0], [b, y1, z1], [a, y1, z1]); this.quad('trim', col, [a, y0, 0], [a, y0, z0], [a, y1, z1], [a, y1, 0]); this.quad('trim', col, [b, y0, z0], [b, y0, 0], [b, y1, 0], [b, y1, z1]); }
    return this;
  }
  /** A block from z0 at the back to z1 in front. faces: f front, k back, l left, r right, t top, b bottom. */
  box(kind: Kind, col: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, faces = 'flrtb') {
    for (const f of faces) {
      if (f === 'f') this.quad(kind, col, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], '', LOOK.f); else if (f === 'k') this.quad(kind, col, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], '', LOOK.k);
      else if (f === 'l') this.quad(kind, col, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], '', LOOK.l); else if (f === 'r') this.quad(kind, col, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], '', LOOK.r);
      else if (f === 't') this.quad(kind, col, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], '', LOOK.t); else this.quad(kind, col, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], '', LOOK.b);
    }
    return this;
  }
  /** Something flat that is seen from below: a soffit, or a lamp in it. */
  under(x0: number, x1: number, z0: number, z1: number, y: number, cell = '', col = WHITE) { this.quad('trim', col, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], cell); return this; }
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
      const p = arc(a + r, s, r, 12); p.slice(1).forEach(([u, v], i) => { const [e, f] = p[i], k: P3 = [i < 6 ? b : a, d, z]; this.tri(kind, col, [e, f, z], k, [u, v, z]); this.quad(kind, side, [e, f, w], [e, f, z], [u, v, z], [u, v, w]); });
      this.tri(kind, col, [b, d, z], [a, d, z], [a + r, d, z]);
    }
    return this;
  }
  /** Part of a ring that stands out of a wall from z0 to z1. */
  ring(col: number, x: number, y: number, r0: number, r1: number, z0: number, z1: number, a = 0, b = pi, n = 12, cell = '') {
    const p = arc(x, y, r0, n, a, b), q = arc(x, y, r1, n, a, b);
    for (let i = 0; i < n; i++) { const [s, t, u, v] = [p[i], q[i], q[i + 1], p[i + 1]]; this.quad('trim', col, [s[0], s[1], z1], [t[0], t[1], z1], [u[0], u[1], z1], [v[0], v[1], z1], cell); if (z1 > z0) { this.quad('trim', col, [t[0], t[1], z1], [t[0], t[1], z0], [u[0], u[1], z0], [u[0], u[1], z1]); this.quad('trim', col, [s[0], s[1], z0], [s[0], s[1], z1], [v[0], v[1], z1], [v[0], v[1], z0]); } }
    return this;
  }
  /** A round or half round pane, or a round picture. */
  disc(kind: Kind, col: number, x: number, y: number, r: number, z: number, a = 0, b = tau, n = 16, cell = '') {
    const l = this.list[kind], t = tint(cell ? 0xffffff : col), [u, v, w, h] = cells.get(cell || (t[0] + t[1] + t[2] > 1.1 ? 'pale' : 'plain'))!, p = arc(x, y, r, n, a, b), at = (q: P2) => this.put(l, [q[0], q[1], z], [0, 0, 1], t, (u + w) / 2 + ((q[0] - x) / r) * (w - u) * 0.5, (v + h) / 2 + ((q[1] - y) / r) * (h - v) * 0.5);
    for (let i = 0; i < n; i++) { at([x, y]); at(p[i]); at(p[i + 1]); } return this;
  }
  /** A shape cut out of a board: corners against the clock, front at z1. */
  plate(col: number, ring: P2[], z0: number, z1: number, edge = col) {
    for (const t of THREE.ShapeUtils.triangulateShape(ring.map(([x, y]) => new THREE.Vector2(x, y)), [])) { const [a, b, c] = t.map((k) => ring[k]); this.tri('trim', col, [a[0], a[1], z1], [b[0], b[1], z1], [c[0], c[1], z1]); }
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; this.quad('trim', edge, [a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1]); }); return this;
  }
  /** A stroke along points x, y in the face of a wall, from a to b beside the line, its front at z1, its sides back to z0. */
  stroke(col: number, p: P2[], closed: boolean, a: number, b: number, z1: number, z0 = z1, cell = '', back = false) {
    const out = beside(p, closed), n = p.length, at = (i: number, o: number, z: number): P3 => [p[i % n][0] + out[i % n][0] * o, p[i % n][1] + out[i % n][1] * o, z];
    for (let i = 0; i < (closed ? n : n - 1); i++) { const j = i + 1; this.quad('trim', col, at(i, a, z1), at(j, a, z1), at(j, b, z1), at(i, b, z1), cell); if (z0 < z1) { this.quad('trim', col, at(i, a, z0), at(j, a, z0), at(j, a, z1), at(i, a, z1)); this.quad('trim', col, at(j, b, z0), at(i, b, z0), at(i, b, z1), at(j, b, z1)); if (back) this.quad('trim', col, at(j, a, z0), at(i, a, z0), at(i, b, z0), at(j, b, z0)); } }
    if (!closed && z0 < z1) { this.quad('trim', col, at(0, b, z0), at(0, a, z0), at(0, a, z1), at(0, b, z1)); this.quad('trim', col, at(n - 1, a, z0), at(n - 1, b, z0), at(n - 1, b, z1), at(n - 1, a, z1)); } return this;
  }
  /** A moulding led along points x, z from left to right. line: how far out and how high, from the bottom up. */
  lead(col: number, path: P2[], line: P2[], closed = false, cell = '') {
    const out = beside(path, closed), n = path.length, at = (i: number, [o, y]: P2): P3 => [path[i % n][0] + out[i % n][0] * o, y, path[i % n][1] + out[i % n][1] * o];
    for (let i = 1; i < (closed ? n + 1 : n); i++) for (let k = 1; k < line.length; k++) this.quad('trim', col, at(i - 1, line[k - 1]), at(i, line[k - 1]), at(i, line[k]), at(i - 1, line[k]), cell);
    return this;
  }
  /** A round body around x, z: radius and height from the bottom up. groove: how deep every second edge lies, for the shaft of a column. */
  turn(col: number, x: number, z: number, line: P2[], n = 10, cell = '', groove = 1) {
    for (let k = 1; k < line.length; k++) { const [r0, y0] = line[k - 1], [r1, y1] = line[k], s = Math.hypot(y1 - y0, r0 - r1) || 1, up = (r0 - r1) / s, o = (y1 - y0) / s;
      for (let i = 0; i < n; i++) { const [a, b] = [-(i / n) * tau, -((i + 1) / n) * tau], [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)], na: P3 = [ca * o, up, sa * o], nb: P3 = [cb * o, up, sb * o], g = i % 2 ? groove : 1, h = i % 2 ? 1 : groove; this.quad('trim', col, [x + ca * r0 * g, y0, z + sa * r0 * g], [x + cb * r0 * h, y0, z + sb * r0 * h], [x + cb * r1 * h, y1, z + sb * r1 * h], [x + ca * r1 * g, y1, z + sa * r1 * g], cell, groove < 1 ? undefined : [na, nb, nb, na]); } }
    return this;
  }
  /** A straight rod. */
  bar(col: number, a: P3, b: P3, r = 0.02, n = 4, cell = '') {
    const d = unit(less(b, a)), s = unit(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), t = cross(d, s), at = (p: P3, i: number): P3 => { const c = Math.cos((i / n) * tau) * r, e = Math.sin((i / n) * tau) * r; return [p[0] + s[0] * c + t[0] * e, p[1] + s[1] * c + t[1] * e, p[2] + s[2] * c + t[2] * e]; };
    for (let i = 0; i < n; i++) this.quad('trim', col, at(a, i), at(a, i + 1), at(b, i + 1), at(b, i), cell); return this;
  }
  /** Walls around an outline on the map, given clockwise as the map is seen, and a roof of gravel a little below their top. skip: sides that are drawn otherwise. */
  mass(kind: Kind, col: number, ring: P2[], y0: number, y1: number, skip: number[] = [], low = 0.45, lid = 0x8b8781) {
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], l = this.on(b, a); if (!skip.includes(i)) this.flat(kind, col, 0, l, y0, y1); this.quad(kind === 'glass' ? 'trim' : kind, shade(col, 0.8), [l, y1 - low, -0.25], [0, y1 - low, -0.25], [0, y1, -0.25], [l, y1, -0.25]); this.quad(kind === 'glass' ? 'trim' : kind, col, [0, y1, 0], [l, y1, 0], [l, y1, -0.25], [0, y1, -0.25]); });
    return this.lid(lid, ring, y1 - low);
  }
  /** Does something in the frame of the model instead of that of a wall. */
  whole(what: () => void) { const keep = [this.ox, this.oz, this.rx, this.rz]; [this.ox, this.oz, this.rx, this.rz] = [0, 0, 1, 0]; what(); [this.ox, this.oz, this.rx, this.rz] = keep; return this; }
  /** A level floor of gravel over an outline on the map. */
  lid(col: number, ring: P2[], y: number) { return this.whole(() => { const p = ring.map(this.map); for (const f of THREE.ShapeUtils.triangulateShape(p.map(([x, z]) => new THREE.Vector2(x, z)), [])) { const t = f.map((k): P3 => [p[k][0], y, p[k][1]]); if (cross(less(t[1], t[0]), less(t[2], t[0]))[1] < 0) t.reverse(); this.cover('gravel', col, t, [1, 0, 0]); } }); }
  /** A roof, or anything else, over points of the map with their heights, against the clock from above. The first two are its eaves. */
  slope(cell: string, col: number, pts: P3[]) { return this.whole(() => { const p = pts.map(([x, y, z]): P3 => { const [u, v] = this.map([x, z]); return [u, y, v]; }); this.cover(cell, col, p); }); }
  /** A moulding along points on the map, from left to right for somebody outside. */
  around(col: number, path: P2[], line: P2[], closed = true) { return this.whole(() => this.lead(col, path.map(this.map), line, closed)); }
  /** A card full of leaves or flowers that looks away from the heart of its bush. */
  private card(at: P3, out: P3, i: number, col: number, r: number, cell: string) {
    const k = unit([out[0] + luck(i, 3) - 0.5, out[1] + luck(i, 4) * 0.8 - 0.2, out[2] + luck(i, 5) - 0.5]), q = unit(cross([luck(i, 6) - 0.5, luck(i, 8) - 0.5, luck(i, 9) - 0.5], k)), t = cross(k, q), m = r * (0.8 + 0.45 * luck(i, 10)), p = (a: number, b: number): P3 => [at[0] + (q[0] * a + t[0] * b) * m, at[1] + (q[1] * a + t[1] * b) * m, at[2] + (q[2] * a + t[2] * b) * m], n: P3 = [out[0] * 0.8, out[1] * 0.8 + 0.4, out[2] * 0.8];
    this.quad('trim', shade(col, Math.round(8 * (0.95 + 0.5 * luck(i, 11) + 0.35 * out[1])) / 8), p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), cell, [n, n, n, n]);
  }
  /** Cards of leaves around a dark heart, some of them flowers. r: how large a card is. */
  bush(x: number, y: number, z: number, w: number, h: number, d: number, n: number, col = 0x3f5f2a, r = 0.22, bloom = 0, share = 0.3) {
    n = Math.round(n * 1.5); const line = [[0.46, -0.92], [0.74, -0.35], [0.66, 0.3], [0.04, 0.7]], way = (i: number, k: number): P3 => { const a = (-i / 7) * tau; return [Math.cos(a) * line[k][0], line[k][1], Math.sin(a) * line[k][0]]; };
    for (let k = 1; k < line.length; k++) for (let i = 0; i < 7; i++) { const s = [way(i, k - 1), way(i + 1, k - 1), way(i + 1, k), way(i, k)], [a, b, c, e] = s.map((q): P3 => [x + q[0] * w, y + q[1] * h, z + q[2] * d]); this.quad('trim', shade(col, 0.2 + 0.05 * k), a, b, c, e, '', s); }
    for (let i = 0; i < n; i++) { const a = i * 2.39996 + x + z, up = -0.62 + (1.6 * (i + 0.5)) / n, c = Math.sqrt(1 - up * up), o: P3 = [Math.cos(a) * c, up, Math.sin(a) * c], f = bloom && luck(i, x + 21) < share, j = (f ? 0.98 : 0.8) + 0.22 * luck(i, z + 12); this.card([x + o[0] * w * j, y + o[1] * h * j, z + o[2] * d * j], o, i, f ? bloom : col, f ? r * 0.8 : r, f ? 'petals' : 'leaves'); } return this;
  }
  /** A round lamp. */
  ball(x: number, y: number, z: number, r: number, cell = 'globe', n = 16, m = 7) {
    const way = (i: number, k: number): P3 => { const a = (-i / n) * tau, b = (k / m - 0.5) * pi; return [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; };
    for (let k = 0; k < m; k++) for (let i = 0; i < n; i++) { const s = [way(i, k), way(i + 1, k), way(i + 1, k + 1), way(i, k + 1)], [a, b, c, d] = s.map((q): P3 => [x + q[0] * r, y + q[1] * r, z + q[2] * r]); this.quad('trim', 0, a, b, c, d, cell, s); } return this;
  }
  /** A window in an opening: a frame, posts between its parts, a rail, and thin bars across and up. */
  sash(h: Hole, deep: number, col: number, posts = 1, rails = [0.5], bars: P2 = [0, 0], z = 0, pane = 0x5f7076) {
    const [a, b, c, d] = h, w = 0.07, q = z - deep, f = q + 0.07, k = (b - a) / posts; this.flat('glass', pane, a, b, c, d, q);
    // Behind glass of the kit a room ends every three metres, sometimes in the middle of a window. A curtain covers the smaller part.
    const along = Math.abs(this.rz) > Math.abs(this.rx), o = along ? this.oz : this.ox, m = along ? this.rz : this.rx, e = (Math.round((o + (m * (a + b)) / 2) / 3) * 3 - o) / m; if (e > a + 0.1 && e < b - 0.1) this.flat('trim', 0, e - a < b - e ? a : e, e - a < b - e ? e : b, c, d, q + 0.012, 'curtain');
    this.box('trim', col, a, a + w, c, d, q, f, 'fr').box('trim', col, b - w, b, c, d, q, f, 'fl').box('trim', col, a, b, c, c + w * 1.3, q, f, 'ft'); this.box('trim', col, a, b, d - w, d, q, f, 'fb');
    for (let i = 1; i < posts; i++) this.box('trim', col, a + k * i - w * 0.7, a + k * i + w * 0.7, c, d, q, f, 'flr');
    for (const t of rails) this.box('trim', col, a, b, c + (d - c) * t - 0.035, c + (d - c) * t + 0.035, q, f - 0.02, 'fb');
    const thin = 0.014, y = q + 0.03; for (let p = 0; p < posts; p++) for (let i = 1; i < bars[0]; i++) this.quad('trim', col, [a + k * (p + i / bars[0]) - thin, c, y], [a + k * (p + i / bars[0]) + thin, c, y], [a + k * (p + i / bars[0]) + thin, d, y], [a + k * (p + i / bars[0]) - thin, d, y]);
    for (let i = 1; i < bars[1]; i++) { const v = c + ((d - c) * i) / bars[1]; this.quad('trim', col, [a, v - thin, y], [b, v - thin, y], [b, v + thin, y], [a, v + thin, y]); } return this;
  }
  /** A casing around an opening, with a cap over it and a sill. */
  frame(col: number, x0: number, x1: number, y0: number, y1: number, w = 0.17, out = 0.06) { this.box('trim', col, x0 - w, x0, y0, y1, 0, out, 'flr').box('trim', col, x1, x1 + w, y0, y1, 0, out, 'flr').box('trim', col, x0 - w, x1 + w, y1, y1 + w * 1.25, 0, out, 'flrb').box('trim', col, x0 - w - 0.07, x1 + w + 0.07, y1 + w * 1.25, y1 + w * 1.25 + 0.08, 0, out + 0.09); return this.box('trim', col, x0 - w - 0.05, x1 + w + 0.05, y0 - 0.11, y0, 0, out + 0.07); }
  /** Small blocks in a row, as dentils or brackets. */
  teeth(col: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, pitch: number, wide = 0.5) { const n = Math.max(1, Math.round((x1 - x0) / pitch)), k = (x1 - x0) / n; for (let i = 0; i < n; i++) this.box('trim', col, x0 + k * (i + 0.5 - wide / 2), x0 + k * (i + 0.5 + wide / 2), y0, y1, z0, z1, 'flr'); return this; }
  /** An awning over x0 to x1: its cloth hangs from y1 at the wall to y0 in front. Two colours make stripes. */
  awning(x0: number, x1: number, y0: number, y1: number, out: number, a: number, b = a, drop = 0.3, sign = '') {
    const n = a === b ? 1 : Math.round((x1 - x0) / 0.3), k = (x1 - x0) / n; for (let i = 0; i < n; i++) { const c = i % 2 ? b : a, u = x0 + k * i, v = u + k; this.quad('trim', c, [u, y0, out], [v, y0, out], [v, y1, 0], [u, y1, 0]); this.quad('trim', a, [u, y0 - drop, out], [v, y0 - drop, out], [v, y0, out], [u, y0, out]); }
    for (const x of [x0, x1]) { this.tri('trim', a, [x, y0, 0], [x, y0, out], [x, y1, 0]); this.quad('trim', a, [x, y0 - drop, 0], [x, y0 - drop, out], [x, y0, out], [x, y0, 0]); }
    if (sign) { const m = (x0 + x1) / 2, w = Math.min((x1 - x0) / 2 - 0.1, drop * 2.3); this.flat('trim', 0, m - w, m + w, y0 - drop + 0.02, y0 - 0.02, out + 0.015, sign); } return this;
  }
  steps(col: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, n: number, faces = 'flrt') { const h = (y1 - y0) / n, d = (z1 - z0) / n; for (let i = 0; i < n; i++) this.box('trim', i % 2 ? shade(col, 0.97) : col, x0, x1, y0 - 0.4, y1 - h * i, z0 + d * i, z0 + d * (i + 1), faces); return this; }
  /** Railing of iron from left to right along the wall's frame. */
  railing(x0: number, x1: number, z: number, y = 0, h = 0.95) { for (const v of [h, 0.12]) this.box('trim', IRON, x0, x1, y + v - 0.02, y + v + 0.02, z - 0.02, z + 0.02, 'fkt'); for (let i = 0, n = Math.round((x1 - x0) / 0.17); i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, w = i % 9 ? 0.009 : 0.025; this.quad('trim', IRON, [x - w, y - (i % 9 ? -0.12 : 0.4), z], [x + w, y - (i % 9 ? -0.12 : 0.4), z], [x + w, y + h, z], [x - w, y + h, z]); } return this; }
  /** A globe on a black post, with a basket of flowers on each side. */
  lamp(bloom = 0xd8542f) {
    this.turn(IRON, 0, 0, [[0.2, -0.4], [0.2, 0.14], [0.13, 0.24], [0.1, 0.7], [0.055, 0.8], [0.05, 2.95], [0.1, 3.02], [0.1, 3.12]], 8).ball(0, 3.33, 0, 0.24);
    this.bar(IRON, [-0.62, 2.62, 0], [0.62, 2.62, 0], 0.018); for (const s of sides) { this.bar(IRON, [s * 0.58, 2.62, 0], [s * 0.58, 2.3, 0], 0.01, 3); this.bush(s * 0.58, 2.05, 0, 0.32, 0.27, 0.32, 30, 0x54803a, 0.12, bloom, 0.42); } return this;
  }
  bench(col = 0x23292b) { for (const u of [-0.75, 0.75]) this.box('trim', IRON, u - 0.03, u + 0.03, 0, 0.44, -0.2, 0.22, 'flr'); for (const v of [-0.2, -0.05, 0.1]) this.box('trim', col, -0.9, 0.9, 0.42, 0.46, v, v + 0.12, 'flrtb'); for (const y of [0.57, 0.72]) this.box('trim', col, -0.9, 0.9, y, y + 0.11, -0.25, -0.21, 'fklrt'); return this; }
  /** A box of white boards full of flowers. */
  planter(bloom: number, w = 0.62, h = 0.95) { this.box('trim', 0xd9d8d2, -w, w, -0.3, h - 0.12, -w, w, 'fklr').box('trim', 0xe6e5df, -w - 0.05, w + 0.05, h - 0.12, h, -w - 0.05, w + 0.05, 'fklrtb'); return this.bush(0, h + 0.18, 0, w * 0.98, 0.44, w * 0.98, 52, 0x527a33, 0.17, bloom, 0.36); }
  /** A round table with two chairs, and a parasol if there is a colour for it. */
  table(cloth = 0) {
    this.turn(0x4a4f50, 0, 0, [[0.22, 0], [0.04, 0.05], [0.03, 0.7], [0.36, 0.71], [0.36, 0.74], [0.01, 0.745]], 10);
    for (const s of sides) { this.box('trim', 0x2d3335, s * 0.72 - 0.2, s * 0.72 + 0.2, 0.43, 0.46, -0.2, 0.2); const b = s * 0.93; this.box('trim', 0x2d3335, b - 0.015, b + 0.015, 0.46, 0.86, -0.19, 0.19, 'fklrt'); for (const u of [-0.17, 0.17]) for (const v of [-0.17, 0.17]) this.bar(0x2d3335, [s * 0.72 + u, 0, v], [s * 0.72 + u, 0.44, v], 0.012, 3); }
    if (cloth) { this.turn(0xb9b4a8, 0, 0, [[0.022, 0.7], [0.022, 2.5]], 5); this.turn(cloth, 0, 0, [[1.25, 1.98], [1.22, 2.06], [0.02, 2.55]], 8, '', 0.999); } return this;
  }
  bicycle(col: number) {
    for (const x of [-0.52, 0.52]) { this.ring(0x17191a, x, 0.34, 0.305, 0.34, -0.018, 0.018, 0, tau, 16); for (let i = 0; i < 6; i++) { const a = (i / 6) * pi, c = Math.cos(a) * 0.31, s = Math.sin(a) * 0.31; this.bar(0x9aa0a2, [x - c, 0.34 - s, 0], [x + c, 0.34 + s, 0], 0.003, 3); } }
    for (const [a, b] of [[[-0.52, 0.34], [-0.08, 0.3]], [[-0.52, 0.34], [-0.17, 0.78]], [[-0.08, 0.3], [-0.2, 0.86]], [[-0.08, 0.3], [0.38, 0.72]], [[-0.17, 0.78], [0.36, 0.82]], [[0.52, 0.34], [0.34, 0.95]]] as P2[][]) this.bar(col, [a[0], a[1], 0], [b[0], b[1], 0], 0.017, 5);
    this.bar(0x17191a, [0.34, 0.95, -0.24], [0.34, 0.95, 0.24], 0.014).box('trim', 0x2a211c, -0.32, -0.06, 0.86, 0.9, -0.06, 0.06, 'fklrt'); return this;
  }
  /**
   * The ground floor of a shop from x0 to x1 below y1: piers, a bulkhead, a window with a room behind it, small panes above, and a door that is set back.
   * door: where its middle is, as a part of the width.
   */
  shop(x0: number, x1: number, y1: number, o: { paint: number; frame: number; room: string; door?: number; leaf?: string; low?: number; panes?: number; open?: boolean; poster?: number }) {
    const { paint, frame, room, door, low = 0.55, panes = 6 } = o, a = x0 + 0.22, b = x1 - 0.22, top = y1 - (panes ? 0.95 : 0.2), holes: Hole[] = panes ? [[a, b, top + 0.16, y1 - 0.16]] : [], m = door === undefined ? 0 : a + 0.6 + (b - a - 1.2) * door, d0 = m - 0.6, d1 = m + 0.6, parts = (door === undefined ? [[a, b]] : [[a, d0 - 0.1], [d1 + 0.1, b]]).filter(([u, v]) => v - u > 0.5) as P2[];
    for (const [u, v] of parts) holes.push([u, v, low, top]); if (door !== undefined) holes.push([d0, d1, 0.03, top]);
    this.wall('trim', paint, x0, x1, -1.4, y1, holes, 0.16, 0, frame); if (panes) this.sash([a, b, top + 0.16, y1 - 0.16], 0.12, frame, panes, []);
    for (const [u, v] of parts) { this.view(room, u, v, low, top, -0.16); const n = Math.max(1, Math.round((v - u) / 1.7)); for (let i = 0; i <= n; i++) { const x = u + ((v - u) * i) / n; this.box('trim', frame, x - 0.04, x + 0.04, low, top, -0.16, -0.05, 'flr'); } this.box('trim', frame, u, v, low, low + 0.08, -0.16, -0.03, 'ft').box('trim', frame, u, v, top - 0.07, top, -0.16, -0.05, 'fb').box('trim', frame, u + 0.1, v - 0.1, 0.12, low - 0.12, 0, 0.02, 'fltr'); }
    if (door !== undefined) { const z = -0.85, inner = shade(paint, 0.55); this.quad('trim', inner, [d0, 0, -0.16], [d0, 0, z], [d0, top, z], [d0, top, -0.16]); this.quad('trim', inner, [d1, 0, z], [d1, 0, -0.16], [d1, top, -0.16], [d1, top, z]); this.quad('trim', 0x6e6a63, [d0, 0.036, 0], [d1, 0.036, 0], [d1, 0.036, z], [d0, 0.036, z]); this.under(d0, d1, z, -0.02, top - 0.006, '', 0x8d8678).flat('trim', 0, d0, d1, 0.03, top, z, o.leaf ?? 'dark').under(m - 0.13, m + 0.13, z + 0.3, z + 0.52, top - 0.016, 'warm'); }
    const w = parts[parts.length - 1]; if (o.open) this.flat('trim', 0, w[1] - 0.95, w[1] - 0.25, top - 1.1, top - 0.75, -0.13, 'open'); if (o.poster !== undefined) this.flat('trim', 0, w[0] + 0.12, w[0] + 0.5, low + 0.2, low + 0.75, -0.13, `poster${o.poster}`);
    return this;
  }
  /** The meshes: one for each material that was used. */
  done(what: Made = 'brick'): THREE.Group {
    this.stand(this.mid); this.pieces.pop();
    const g = new THREE.Group(); for (const [k, l] of Object.entries(this.list) as [Kind, List][]) {
      if (!l.size) continue; const b = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', l.p, 3], ['normal', l.n, 3], ['color', l.c, 3], ['uv', l.t, 2]] as const) if (k === 'trim' || s === 3) b.setAttribute(n, new THREE.BufferAttribute(a.slice(0, l.size * s), s));
      const m = k === 'trim' ? new THREE.Mesh(b, painted()) : made([b], k === 'wall' ? what : 'glass'); m.castShadow = m.receiveShadow = true; m.name = k; g.add(m);
    }
    g.userData.pieces = this.pieces; return g;
  }
}
/** Sets every piece on the ground below it. The street climbs, a wall does not. */
const settle: NonNullable<Landmark['fit']> = (o, land) => {
  const a = -o.rotation.y, c = Math.cos(a), s = Math.sin(a), moved = new Set<string>();
  for (const p of o.userData.pieces as Piece[]) {
    const g = land(o.position.x + p.x * c - p.z * s, o.position.z + p.x * s + p.z * c); if (g === null) continue; const y = g - o.position.y, by = y - p.y; if (Math.abs(by) < 0.004) continue; p.y = y;
    for (const m of o.children as THREE.Mesh[]) { const k = m.name as Kind, from = p.from[k], to = p.to[k]; if (from === undefined || to === undefined || to <= from) continue; const at = m.geometry.attributes.position.array; for (let i = from; i < to; i++) at[i * 3 + 1] += by; moved.add(k); }
  }
  for (const m of o.children as THREE.Mesh[]) if (moved.has(m.name)) { m.geometry.attributes.position.needsUpdate = true; m.geometry.computeBoundingSphere(); m.geometry.computeBoundingBox(); }
};
/** Lamps, rooms and signs at night, and warm light on the walls. */
const evening = (o: THREE.Object3D, night: number, power = 0.1, reach = 6) => { painted().emissiveIntensity = 0.22 + 0.95 * night; flood(o, night, 0xffc98a, power, reach); };

// ---- The Interlake School of 1904, now Wallingford Center: dark red boards, white windows, a gable on each side. ----

const CENTER = { mid: [60, 65.7] as P2, look: 0 };
/** How far to the east the low parts beside the eastern gable reach. */
const LOWER = 69.5;
/** The walls, first the north side from east to west, then on around the house. */
const SCHOOL: P2[] = [[74.3, 30.9], [66.6, 30.9], [66.6, 29.7], [54.7, 29.7], [54.7, 30.9], [46.3, 30.9], [46.3, 51.4], [49.6, 51.4], [49.6, 60.2], [48, 60.2], [48, 71.3], [49.6, 71.3], [49.6, 80.6], [46, 80.6], [46, 101], [54.4, 101], [54.4, 101.8], [65.5, 101.8], [65.5, 101], [73.9, 101], [73.9, 80.6], [63, 80.6], [63, 71.7], [69.9, 71.7], [69.9, 60.6], [63, 60.6], [63, 51.4], [74.3, 51.4]];
function school() {
  painted();
  const w = new Work(CENTER.mid, CENTER.look, 90000), wine = 0x874f56, sage = 0x74776b, dark = 0x232c2e, brick = 0xd8d6cd, panel = 0x9a9f8f, bars = 0x3d4643, stone = 0x9d9a92, BAND = 2.4, EAVE = 11.5, TOP = 13.4, LOW: P2 = [3.55, 6.9], HIGH: P2 = [7.85, 11.15];
  /** One wall: boards above, white brick below. from: how high something stands before it. */
  const side = (i: number, holes: Hole[] = [], low: Hole[] = [], from = 0) => { const l = w.on(SCHOOL[i], SCHOOL[(i + 1) % SCHOOL.length]); w.skin = 'siding'; w.wall('trim', wine, 0, l, Math.max(BAND, from), EAVE, holes, 0.14, 0, WHITE); w.skin = 'laid'; if (!from) w.wall('trim', brick, 0, l, -3, BAND, low, 0.3); w.skin = ''; return l; };
  /** Tall sashes side by side in one opening, with dark bars between white posts. */
  const bank = ([a, b, c, d]: Hole, n: number) => {
    const k = (b - a) / n, z = -0.13; w.flat('glass', 0x54666c, a, b, c, d, z);
    for (let i = 0; i <= n; i++) w.box('trim', WHITE, a + k * i - 0.08, a + k * i + 0.08, c, d, z, z + 0.1, 'flr');
    for (let i = 0; i < n; i++) { const u = a + k * i + 0.08, v = u + k - 0.16, q = z + 0.04; for (const [x0, x1, y0, y1] of [[u, u + 0.06, c, d], [v - 0.06, v, c, d], [u, v, c, c + 0.1], [u, v, d - 0.07, d], [u, v, (c + d) / 2 - 0.04, (c + d) / 2 + 0.04]]) w.flat('trim', bars, x0, x1, y0, y1, q); for (const t of [1, 2]) w.flat('trim', bars, u + ((v - u) * t) / 3 - 0.013, u + ((v - u) * t) / 3 + 0.013, c, d, q - 0.01); }
    for (const t of [1, 2, 4, 5]) w.flat('trim', bars, a, b, c + ((d - c) * t) / 6 - 0.013, c + ((d - c) * t) / 6 + 0.013, z + 0.03);
  };
  const group = (c: number, n: number, y: P2): Hole => [c - n * 0.61, c + n * 0.61, ...y];
  /** Two storeys of windows in one white frame, with grey boards between them. */
  const bays = (at: [number, number][]) => at.flatMap(([c, n]) => [group(c, n, LOW), group(c, n, HIGH)]);
  const dress = (at: [number, number][]) => { for (const [c, n] of at) { const h = n * 0.61; bank(group(c, n, LOW), n); bank(group(c, n, HIGH), n); w.frame(WHITE, c - h, c + h, LOW[0], HIGH[1]); w.flat('trim', panel, c - h, c + h, LOW[1] + 0.16, HIGH[0] - 0.14, 0.03, 'siding').box('trim', WHITE, c - h, c + h, LOW[1], LOW[1] + 0.16, 0, 0.06, 'fbt').box('trim', WHITE, c - h, c + h, HIGH[0] - 0.14, HIGH[0], 0, 0.08, 'fbt'); } };
  /** The same without the boards between them. */
  const apart = (c: number, n: number) => { for (const y of [LOW, HIGH]) { bank(group(c, n, y), n); w.frame(WHITE, c - n * 0.61, c + n * 0.61, ...y); } };
  const single = (c: number, y: P2, half = 0.6) => { w.sash([c - half, c + half, ...y], 0.14, bars, 1, [0.5], [3, 6]); w.frame(WHITE, c - half, c + half, ...y); };
  const spout = (x: number) => w.bar(shade(wine, 0.55), [x, -1, 0.07], [x, EAVE + 0.7, 0.07], 0.05, 5);
  /** A gable over the wall that is drawn now: dark mouldings, a grey band, boards and a half round window under a yellow arch. */
  const gable = (c: number, half: number, rise: number, deep: number) => {
    const m = rise / half, line = (d: number, s: number): P3[] => [[c - s * (half - d / m), TOP, 0], [c, TOP + rise - d, 0]], at = (p: P3, z: number): P3 => [p[0], p[1], z];
    w.cover('siding', wine, [[c - half, TOP, 0.03], [c + half, TOP, 0.03], [c, TOP + rise, 0.03]]);
    for (const s of sides) for (const [d0, d1, z, z0, col] of [[0.95, 1.3, 0.07, 0.03, sage], [0.42, 0.95, 0.42, 0.03, dark], [0, 0.42, 0.95, 0.4, dark]]) { const [a, b] = line(d0, s), [e, f] = line(d1, s); w.quad('trim', col, ...((s > 0 ? [e, at(b, 0), b, a] : [e, a, b, f]).map((p) => at(p, z)) as [P3, P3, P3, P3])); w.quad('trim', col, at(a, z), at(b, z), at(f, z), at(e, z)); w.quad('trim', shade(col, 0.7), at(e, z0), at(e, z), at(f, z), at(f, z0)); }
    for (const s of sides) for (let i = 1; i < 13; i++) { const x = c - s * half * (1 - i / 13.5), y = TOP + rise * (i / 13.5) - 0.62; if (y > TOP + 0.05) w.box('trim', dark, x - 0.1, x + 0.1, y - 0.16, y + 0.12, 0.4, 0.62, 'flrb'); }
    const y = TOP + 0.3, r = 0.86; w.disc('glass', 0x46565c, c, y, r, 0.06, 0, pi, 12); w.ring(0xcfa443, c, y, r, r + 0.2, 0.03, 0.16).box('trim', 0xcfa443, c - r - 0.36, c - r + 0.02, y - 0.16, y + 0.06, 0, 0.18).box('trim', 0xcfa443, c + r - 0.02, c + r + 0.36, y - 0.16, y + 0.06, 0, 0.18).box('trim', 0xcfa443, c - 0.11, c + 0.11, y + r - 0.02, y + r + 0.34, 0, 0.22); w.box('trim', dark, c - r, c + r, y - 0.1, y, 0, 0.1); for (const t of [0.25, 0.5, 0.75]) w.bar(WHITE, [c, y, 0.08], [c + Math.cos(t * pi) * r, y + Math.sin(t * pi) * r, 0.08], 0.018, 3);
    // The two slopes of its roof run back into the large one.
    for (const s of sides) { const [a, b] = line(0, s), p: P3[] = [at(a, 0.95), at(a, -deep), at(b, -deep), at(b, 0.95)]; w.cover('slates', 0x676c6f, s > 0 ? [p[1], p[0], p[3], p[2]] : [p[0], p[1], p[2], p[3]], [0, 0, 1]); w.quad('trim', dark, at(a, 0.95), at(b, 0.95), [b[0], b[1] + 0.06, 0.9], [a[0], a[1] + 0.06, 0.9]); }
  };
  /** The tall window over the stairs, with fans of thin bars in its round top. */
  const tall = (c: number) => {
    const y0 = 5.75, y1 = 10.95, r = 1.3, s = y1 - r; w.wall('trim', WHITE, c - 1.62, c + 1.62, y0 - 0.25, y1 + 0.28, [[c - r, c + r, y0, y1, true]], 0.2, 0.07); w.box('trim', WHITE, c - 1.75, c + 1.75, y1 + 0.28, y1 + 0.42, 0, 0.24).box('trim', WHITE, c - 1.7, c + 1.7, y0 - 0.36, y0 - 0.25, 0, 0.2);
    w.view('stairs', c - r, c + r, y0, y1, -0.12); for (const p of [-r, -0.08, r - 0.12]) w.box('trim', WHITE, c + p, c + p + (p ? 0.12 : 0.16), y0, p === -0.08 ? y1 : s, -0.12, 0, 'flr'); w.box('trim', WHITE, c - r, c + r, s - 0.07, s + 0.07, -0.12, 0.01, 'fbt');
    for (const q of sides) { const m = c + q * r * 0.5; w.flat('trim', bars, m - 0.02, m + 0.02, y0, s, -0.09); } for (let i = 1; i < 5; i++) w.flat('trim', bars, c - r, c + r, y0 + ((s - y0) * i) / 5 - 0.02, y0 + ((s - y0) * i) / 5 + 0.02, -0.09);
    for (let i = 1; i < 12; i++) { const a = (i / 12) * pi; if (i !== 6) w.bar(bars, [c + Math.cos(a) * 0.42, s + Math.sin(a) * 0.42, -0.09], [c + Math.cos(a) * r, s + Math.sin(a) * r, -0.09], 0.013, 3); } for (const q of [0.4, 0.86]) w.ring(bars, c, s, q, q + 0.035, -0.09, -0.09);
  };
  const name = (c: number, y: number, z: number, h = 0.62, words = 'centre', l = h * 5.55) => { w.flat('trim', 0, c - l, c + l, y, y + h, z, words); for (const v of [y - 0.05, y + h * 0.16]) w.box('trim', IRON, c - l, c + l, v - 0.02, v + 0.02, z - 0.05, z - 0.02, 'fkt'); for (const x of row(5, l * 1.8)) { w.bar(IRON, [c + x, y - 0.35, z - 0.05], [c + x, y + h * 0.7, z - 0.05], 0.016, 3); w.bar(IRON, [c + x, y - 0.35, z - 0.55], [c + x, y + h * 0.5, z - 0.05], 0.013, 3); } };
  const lampIn = (x: number, z: number, y: number, r = 0.16) => w.under(x - r, x + r, z - r, z + r, y, 'warm');

  // North: a blind wall on each side of the way in, with a shop below.
  for (const [i, sign, a, b, view] of [[0, 's-hardware', 0x1b1c1e, 0x9c2f35, 'tools'], [4, 's-pharmacy', 0x1b1c1e, 0xeceae2, 'wares']] as [number, string, number, number, string][]) {
    const c = i ? 4.3 : 3.7; side(i, [], [[c - 2, c + 2, -0.55, 1.65]]); w.view(view, c - 2, c + 2, -0.55, 1.65, -0.28, 0, -0.55); for (const x of [-2, -0.62, 0.62, 2]) w.box('trim', bars, c + x - 0.05, c + x + 0.05, -0.55, 1.65, -0.28, -0.16, 'flr'); w.flat('trim', 0, c - 0.6, c + 0.6, -0.55, 1.62, -0.2, 'dark'); w.box('trim', bars, c - 2, c + 2, -0.55, -0.2, -0.28, -0.14, 'ft'); w.awning(c - 2.2, c + 2.2, 1.55, 2.45, 1.05, a, b, 0.32, sign);
  }
  side(1); side(3); let l = side(2, [[5.95 - 1.62, 5.95 + 1.62, 5.5, 11.2], [1, 2.2, ...LOW], [1, 2.2, ...HIGH], [9.7, 10.9, ...LOW], [9.7, 10.9, ...HIGH]]); let c = l / 2;
  tall(c); for (const x of [1.6, 10.3]) { single(x, LOW); single(x, HIGH); } for (const x of [0.16, l - 0.16]) spout(x); gable(c, 6.9, 3.4, 9.6);
  // The porch: steps between two walls of brick, pairs of square posts, a flat roof with the name on it.
  w.box('trim', 0xcfcabd, c - 2.7, c + 2.7, 0.9, 3.7, 0, 0.05, 'f'); w.steps(stone, c - 2.35, c + 2.35, -0.62, 0.9, 1.3, 4.1, 9, 'ft').box('trim', stone, c - 2.35, c + 2.35, 0.8, 0.9, 0, 1.3, 't');
  for (const [x, cell] of [[-1.55, 'dark'], [1.55, 'dark']] as const) w.flat('trim', 0, c + x - 0.95, c + x + 0.95, 0.9, 3.25, 0.09, cell); w.view('cafe', c - 0.52, c + 0.52, 1.35, 3.25, 0.09); w.view('cafe', c - 2.5, c + 2.5, 3.32, 3.66, 0.09); for (const x of [-2.55, -0.56, 0.56, 2.55]) w.box('trim', WHITE, c + x - 0.05, c + x + 0.05, 0.9, 3.7, 0.05, 0.16, 'flr'); w.box('trim', WHITE, c - 2.6, c + 2.6, 3.23, 3.34, 0.05, 0.16, 'fbt');
  for (const s of sides) { const x = c + s * 2.85; w.skin = 'laid'; w.flat('trim', brick, x - 0.5, x + 0.5, -1.2, 1.15, 4.2); w.skin = ''; w.box('trim', brick, x - 0.5, x + 0.5, -1.2, 1.15, 0, 4.2, 'lr').box('trim', 0xc4c1b8, x - 0.56, x + 0.56, 1.15, 1.3, 0, 4.26); for (const z of [3.5, 0.75]) { w.box('trim', WHITE, x - 0.23, x + 0.23, 1.45, 3.5, z - 0.23, z + 0.23, 'fklr').box('trim', WHITE, x - 0.3, x + 0.3, 1.3, 1.47, z - 0.3, z + 0.3, 'fklrt').box('trim', WHITE, x - 0.31, x + 0.31, 3.45, 3.7, z - 0.31, z + 0.31, 'fklrb'); w.flat('trim', 0xcfccc2, x - 0.13, x + 0.13, 1.65, 3.3, z + 0.235); } w.bar(IRON, [c + s * 2.25, 1.75, 1.3], [c + s * 2.25, 0.25, 4], 0.025); w.bar(IRON, [c + s * 2.25, 0.25, 4], [c + s * 2.25, -0.6, 4], 0.025); }
  w.box('trim', CREAM, c - 3.45, c + 3.45, 3.7, 4.36, 0, 4.05, 'flr'); w.under(c - 3.45, c + 3.45, 0, 4.05, 3.7, '', 0xd9d4c6); for (const z of [1, 2.8]) for (const x of [-1.6, 0, 1.6]) lampIn(c + x, z, 3.69); w.flat('trim', 0, c - 3.1, c + 3.1, 3.82, 4.25, 4.07, 'retail'); w.lead(dark, [[c - 3.45, 0], [c - 3.45, 4.05], [c + 3.45, 4.05], [c + 3.45, 0]], [[0, 4.3], [0.12, 4.34], [0.16, 4.42], [0.42, 4.48], [0.46, 4.66], [0.36, 4.7]]); w.box('trim', dark, c - 3.85, c + 3.85, 4.6, 4.7, 0, 4.45, 't'); name(c, 5.02, 3.9, 0.56);

  // West: the block to the north with shops below, then the columns of the old front.
  l = side(5, bays([[5.1, 4], [15.4, 4]]), [[3, 7.2, -0.5, 1.6], [13.3, 17.5, -0.4, 1.6]]); dress([[5.1, 4], [15.4, 4]]); spout(10.25);
  for (const [m, view] of [[5.1, 'wares'], [15.4, 'cafe']] as const) { w.view(view, m - 2.1, m + 2.1, -0.5, 1.6, -0.28, 0, -0.5); for (const x of [-2.1, -0.65, 0.65, 2.1]) w.box('trim', bars, m + x - 0.05, m + x + 0.05, -0.5, 1.6, -0.28, -0.16, 'flr'); w.flat('trim', 0, m - 0.6, m + 0.6, -0.5, 1.58, -0.2, 'dark'); w.awning(m - 2.35, m + 2.35, 1.6, 2.5, 1.1, 0x1b1c1e, 0xeceae2, 0.32, view === 'wares' ? 's-pharmacy' : 's-bakery'); }
  side(6); l = side(7, bays([[4.4, 5]]), [[1.2, 2.7, 0.75, 1.9], [4.6, 6.1, 0.75, 1.9]]); apart(4.4, 5); for (const x of [1.2, 4.6]) w.sash([x, x + 1.5, 0.75, 1.9], 0.2, bars, 2, []);
  side(8); l = side(9, [group(5.55, 3, HIGH), [1.1, 2.3, ...HIGH], [8.8, 10, ...HIGH], [2, 2.9, 3.4, 5.5], [8.2, 9.1, 3.4, 5.5]]); c = l / 2; bank(group(c, 3, HIGH), 3); w.frame(WHITE, c - 1.83, c + 1.83, ...HIGH); single(1.7, HIGH); single(9.4, HIGH); single(2.45, [3.4, 5.5], 0.45); single(8.65, [3.4, 5.5], 0.45); gable(c, 6.5, 3.1, 8.2);
  // Doors below a round window.
  w.plate(WHITE, [[c - 1.5, 0.8], [c + 1.5, 0.8], [c + 1.5, 3.45], [c - 1.5, 3.45]], 0, 0.07); w.flat('trim', 0, c - 1.12, c + 1.12, 0.85, 3.25, 0.09, 'dark'); w.disc('trim', 0, c, 3.6, 1.42, 0.08, 0, pi, 14, 'stairs'); w.ring(WHITE, c, 3.6, 1.42, 1.7, 0, 0.18, 0, pi, 16).box('trim', WHITE, c - 1.75, c + 1.75, 3.45, 3.63, 0, 0.2).box('trim', WHITE, c - 0.13, c + 0.13, 4.98, 5.45, 0, 0.26); for (let i = 1; i < 8; i++) { const a = (i / 8) * pi; w.bar(bars, [c + Math.cos(a) * 0.4, 3.6 + Math.sin(a) * 0.4, 0.1], [c + Math.cos(a) * 1.42, 3.6 + Math.sin(a) * 1.42, 0.1], 0.016, 3); } w.ring(bars, c, 3.6, 0.38, 0.43, 0.1, 0.1);
  w.box('trim', stone, c - 4.62, c + 4.62, -0.6, 0.85, 0, 4.2, 'flrt'); w.steps(stone, c - 4.62, c + 4.62, 0.15, 0.85, 4.2, 5.4, 4); w.box('trim', 0x9c9990, c - 6.4, c + 6.4, -0.9, 0.15, 4.2, 7.3, 'flrt'); w.steps(stone, c - 6.4, c + 6.4, -0.5, 0.15, 7.3, 8.3, 4);
  for (const s of sides) for (const o of [2.05, 4.1]) for (const z of [3.72, 0.42]) {
    const x = c + s * o; w.box('trim', WHITE, x - 0.4, x + 0.4, 0.85, 1, z - 0.4, z + 0.4, 'fklrt'); w.turn(WHITE, x, z, [[0.38, 1], [0.4, 1.08], [0.33, 1.17], [0.3, 1.26]], 14); w.turn(0xf0efe9, x, z, [[0.3, 1.26], [0.3, 2.6], [0.25, 5.78]], 24, '', 0.92); w.turn(WHITE, x, z, [[0.25, 5.78], [0.31, 5.86], [0.33, 5.96]], 14);
    // Scrolls to the left and right of each capital.
    for (const q of sides) for (const f of [0.22, -0.3]) w.ring(WHITE, x + q * 0.31, 5.9, 0.055, 0.175, z + f, z + f + 0.09, 0, tau, 10); w.box('trim', WHITE, x - 0.38, x + 0.38, 5.98, 6.08, z - 0.36, z + 0.36, 'fklrb').box('trim', WHITE, x - 0.46, x + 0.46, 6.08, 6.18, z - 0.42, z + 0.42, 'fklrb');
  }
  const porch: P2[] = [[c - 4.6, 0], [c - 4.6, 4.2], [c + 4.6, 4.2], [c + 4.6, 0]]; w.lead(sage, porch, [[0, 6.18], [0, 6.36]]).lead(WHITE, porch, [[0.02, 6.36], [0.05, 6.38], [0.05, 6.88]]).lead(0xcfa443, porch, [[0.05, 6.88], [0.1, 6.9], [0.1, 6.97]]).lead(dark, porch, [[0.06, 6.97], [0.14, 7.04], [0.42, 7.1], [0.46, 7.24], [0.54, 7.34], [0.54, 7.42]]);
  w.under(c - 4.6, c + 4.6, 0, 4.2, 6.18, '', 0xdcd9d0); w.box('trim', dark, c - 5.1, c + 5.1, 7.3, 7.43, 0, 4.72, 't'); w.flat('trim', 0, c - 3, c + 3, 6.4, 6.86, 4.27, 'school'); for (const x of [-3, 0, 3]) lampIn(c + x, 2.1, 6.17, 0.2); name(c, 7.78, 4.4, 0.5);
  side(10); l = side(11, bays([[4.8, 5]]), [[1.7, 3.2, 0.75, 1.9], [5.2, 6.7, 0.75, 1.9]]); apart(4.8, 5); for (const x of [1.7, 5.2]) w.sash([x, x + 1.5, 0.75, 1.9], 0.2, bars, 2, []); side(12);
  l = side(13, bays([[5.1, 4], [15.3, 4]]), [[3.4, 6.8, 0.75, 1.9], [13.6, 17, 0.85, 1.95]]); dress([[5.1, 4], [15.3, 4]]); spout(10.2); w.sash([3.4, 6.8, 0.75, 1.9], 0.2, bars, 4, []); w.sash([13.6, 17, 0.85, 1.95], 0.2, bars, 4, []);
  // South: like the north side, without the porch.
  side(14); side(15); l = side(16, [[5.55 - 1.62, 5.55 + 1.62, 5.5, 11.2], [0.9, 2.1, ...LOW], [0.9, 2.1, ...HIGH], [9, 10.2, ...LOW], [9, 10.2, ...HIGH]]); c = l / 2; tall(c); for (const x of [1.5, 9.6]) { single(x, LOW); single(x, HIGH); } gable(c, 6.5, 3.2, 9.2); w.plate(WHITE, [[c - 1.25, 1.2], [c + 1.25, 1.2], [c + 1.25, 4], [c - 1.25, 4]], 0, 0.1); w.flat('trim', 0, c - 1.05, c + 1.05, 1.45, 3.8, 0.12, 'dark'); w.awning(c - 1.7, c + 1.7, 4.15, 4.8, 1.2, 0x1d1b1c); side(17); side(18);
  // East: the car park. On each side of the gable a low part with one window fills the corner.
  l = side(19, bays([[5.1, 4], [15.3, 4]])); dress([[5.1, 4], [15.3, 4]]); spout(10.2); side(20); for (const [i, m] of [[21, 4.4], [25, 4.6]]) { side(i, [group(m, 5, HIGH)], [], 6.3); bank(group(m, 5, HIGH), 5); w.frame(WHITE, m - 3.05, m + 3.05, ...HIGH); } for (const i of [22, 24]) { side(i, [[2.8, 4, ...HIGH]]); single(3.4, HIGH); }
  for (const [z0, z1, right] of [[71.7, 80.6, 1], [51.4, 60.6, 0]]) {
    const n = w.on([LOWER, z1], [LOWER, z0]), m = right ? n - 1.95 : 1.95, h: Hole = [m - 1.05, m + 1.05, 3.05, 5.65]; w.skin = 'siding'; w.wall('trim', wine, 0, n, BAND, 6.6, [h], 0.14, 0, WHITE); w.skin = 'laid'; w.flat('trim', brick, 0, n, -3, BAND); w.skin = '';
    w.sash(h, 0.14, WHITE, 2, []).frame(WHITE, h[0], h[1], h[2], h[3], 0.13).box('trim', WHITE, 0, n, 2.3, 2.46, 0, 0.07, 'fbt').box('trim', dark, 0, n, 6.48, 6.72, -0.35, 0.17); w.lid(0x8b8781, around(63, LOWER, z0, z1), 6.6);
  }
  // The way in is a box of glass, with the name above it in two lines.
  l = side(23, [group(5.55, 4, HIGH)]); c = l / 2; bank(group(c, 4, HIGH), 4); w.frame(WHITE, c - 2.44, c + 2.44, ...HIGH); gable(c, 6.5, 3.1, 14); w.box('trim', stone, c - 3, c + 3, -1, 0.72, 0, 2.9, 'flrt');
  /** One side of the box: panes from the floor up to a rail, and above it to the beam. */
  const panes = (n: number, at: number[], z: number) => { w.view('cafe', 0, n, 0.72, 3, z, 0.4, 0.72).view('cafe', 0, n, 3.12, 4.05, z, 0.7, 9); for (const x of at) w.box('trim', WHITE, x - 0.07, x + 0.07, 0.72, 4.1, z, z + 0.09, 'flr'); for (const y of [0.72, 3, 3.98]) w.box('trim', WHITE, 0, n, y, y + 0.13, z, z + 0.07, 'fbt'); };
  w.on([71.8, 63.85], [69.9, 63.85]); panes(1.9, [0.07, 0.95, 1.83], 0); w.on([69.9, 68.45], [71.8, 68.45]); panes(1.9, [0.07, 0.95, 1.83], 0); w.on([71.8, 68.45], [71.8, 63.85]); panes(4.6, [0.07, 1.3, 3.3, 4.53], 0); w.box('trim', WHITE, 2.24, 2.36, 3.1, 4, 0, 0.08, 'flr').flat('trim', 0, 1.37, 3.23, 0.76, 2.98, 0.03, 'glazed');
  w.on(SCHOOL[23], SCHOOL[24]); w.box('trim', CREAM, c - 2.75, c + 2.75, 4.1, 4.64, 0, 2.3, 'flrb'); w.flat('trim', 0, c - 2.65, c + 2.65, 4.17, 4.58, 2.32, 'retail').box('trim', dark, c - 3.05, c + 3.05, 4.64, 4.8, 0, 2.65); for (const x of [-1.5, 1.5]) lampIn(c + x, 2.1, 4.09, 0.1); name(c, 5.72, 2.2, 0.5, 'centre0', 1.77); name(c, 5.1, 2.2, 0.5, 'centre1', 0.96);
  side(26); l = side(27, bays([[5.1, 4], [15.4, 4]]), [[3, 7.2, 0.35, 1.75], [13.3, 17.5, 0.35, 1.75]]); dress([[5.1, 4], [15.4, 4]]); spout(10.25); for (const m of [5.1, 15.4]) { w.view('books', m - 2.1, m + 2.1, 0.35, 1.75, -0.28, m / 20, 0); for (const x of row(4, 4.2)) w.box('trim', bars, m + x - 0.05, m + x + 0.05, 0.35, 1.75, -0.28, -0.14, 'flr'); w.awning(m - 2.35, m + 2.35, 1.75, 2.45, 0.95, 0x1d1b1c, 0x9c2f35); }

  // Mouldings all around: a white line over the brick, a grey frieze, dentils, and a wide dark cornice.
  const way = SCHOOL; w.around(WHITE, way, [[0, 2.28], [0.07, 2.31], [0.07, 2.42], [0.02, 2.5]]); w.around(sage, way, [[0, EAVE], [0.05, EAVE + 0.02], [0.05, 12.35]]); w.around(dark, way, [[0.05, 12.3], [0.12, 12.38], [0.18, 12.42], [0.18, 12.72], [0.62, 12.78], [0.66, 12.95], [0.84, 13.08], [0.94, 13.3], [0.95, TOP], [0.3, TOP + 0.05]]);
  way.forEach((a, i) => { const n = w.on(a, way[(i + 1) % way.length]); if (n > 5) w.teeth(dark, 0, n, 12.46, 12.74, 0.16, 0.42, 0.5); });
  // Roofs: a hip over each end with a hood for air on its ridge, a ridge between them.
  const slate = 0x676c6f, hip = (x0: number, x1: number, z0: number, z1: number) => {
    const d = (z1 - z0) / 2, y = TOP + d * 0.43, zm = (z0 + z1) / 2, a = x0 + d, b = x1 - d, T = TOP;
    w.slope('slates', slate, [[x1, T, z0], [x0, T, z0], [a, y, zm], [b, y, zm]]).slope('slates', slate, [[x0, T, z1], [x1, T, z1], [b, y, zm], [a, y, zm]]).slope('slates', slate, [[x0, T, z0], [x0, T, z1], [a, y, zm]]).slope('slates', slate, [[x1, T, z1], [x1, T, z0], [b, y, zm]]);
    const m = (a + b) / 2; w.on([m, zm], [m + 1, zm]); w.box('trim', dark, -1.7, 1.7, y - 0.8, y + 0.75, -1.1, 1.1, 'fklr'); for (const v of [0.2, 0.36, 0.52]) w.box('trim', shade(dark, 0.6), -1.6, 1.6, y + v, y + v + 0.07, -1.13, 1.13, 'fk'); w.lead(dark, [[-1.7, -1.1], [-1.7, 1.1], [1.7, 1.1], [1.7, -1.1]], [[0, y + 0.7], [0.6, y + 0.78], [0.62, y + 0.9], [-0.55, y + 1.45]], true); w.box('trim', dark, -1.2, 1.2, y + 1.4, y + 1.45, -0.6, 0.6, 't');
    for (const [u, v] of [[a - 4.6, zm - 1.5], [b + 4.6, zm + 1.5]]) { const h = TOP + Math.min(u - x0, x1 - u) * 0.43; w.on([u, v], [u + 1, v]); w.box('trim', dark, -0.55, 0.55, h - 0.4, h + 0.5, -0.45, 0.45, 'fklr').box('trim', dark, -0.7, 0.7, h + 0.5, h + 0.62, -0.6, 0.6, 'fklrt'); }
  };
  hip(45.35, 75.25, 29.95, 52.35); hip(45.05, 74.85, 79.65, 101.95); const y = TOP + 7.65 * 0.43; w.slope('slates', slate, [[48.65, TOP, 48], [48.65, TOP, 84], [56.3, y, 84], [56.3, y, 48]]).slope('slates', slate, [[63.95, TOP, 84], [63.95, TOP, 48], [56.3, y, 48], [56.3, y, 84]]);

  // The garden: rails along the sunken shops, lamps with baskets of flowers, white boxes, hedges and tables.
  w.stand([71.5, 27.6], 180).railing(-3, 3.4, 0); w.stand([50.2, 27.6], 180).railing(-3, 3.6, 0);
  for (const at of [[55.6, 24.9], [65.7, 24.9], [40.7, 57.8], [40.7, 73.8], [42.6, 35.2], [42.6, 45.6], [79, 60.4], [79, 72]] as P2[]) w.stand(at, at[1] < 28 ? 0 : 90).lamp(luck(at[0], at[1]) > 0.5 ? 0xe07a2c : 0xd64a6a);
  for (const [at, f] of [[[40.2, 58.6], 0xc8203a], [[40.2, 73], 0xc8203a]] as [P2, number][]) w.stand(at).planter(f);
  for (const [x, z, a, b, n] of [[53, 28.6, 0.8, 0.55, 34], [51.6, 28.7, 0.7, 0.45, 28], [68.3, 28.6, 0.8, 0.6, 34], [46.8, 58.6, 0.75, 0.95, 44], [47.2, 56.8, 0.7, 0.6, 32], [47.3, 54.6, 0.8, 0.5, 32], [47, 73.4, 0.7, 0.85, 40], [47.2, 75.3, 0.8, 0.55, 34], [47.2, 77.4, 0.8, 0.6, 34], [44.8, 83.5, 0.7, 0.5, 28], [44.8, 92.6, 0.7, 0.5, 28], [71.4, 55, 1.15, 1.05, 60], [71.2, 74.6, 0.8, 0.7, 36]] as [number, number, number, number, number][]) w.stand([x, z]).bush(0, b * 0.85, 0, a, b, a * 0.85, n, z > 80 ? 0x55733a : 0x496b33, 0.21, luck(x, z) > 0.55 ? 0xc9577a : 0, 0.2);
  w.stand([37.6, 54.4], 90).railing(-4.2, 4.2, 0); w.stand([41, 50.2]).railing(-3.4, 1.6, 0); for (const [x, z, t, col] of [[40, 52.6, 20, 0x2f6a55], [42.9, 55.2, 75, 0xe4dcc4], [39.6, 56.2, 130, 0]] as const) w.stand([x, z], t).table(col);
  w.stand([42.9, 40.4], 90).bench(); w.stand([59.9, 24.4]).box('trim', 0x3a4043, -0.24, 0.24, 0, 0.95, -0.24, 0.24, 'fklrt').box('trim', IRON, -0.28, 0.28, 0.95, 1.06, -0.28, 0.28, 'fklrt');
  return w.done();
}

// ---- The grocery, with the name of the neighborhood in tall letters of white neon on its roof. ----

const GROCERY = { mid: [40, -30] as P2, look: 180 };
/** Capital letters as strokes: how wide, and lines of points, where a first true closes the line. The letter is 1 high. */
const LETTERS: Record<string, [number, ...{ line: P2[]; closed?: boolean }[]]> = {
  W: [1.06, { line: [[0.12, 1], [0.35, 0.13], [0.6, 0.86], [0.85, 0.13], [1.08, 1]] }], A: [0.98, { line: [[0.12, 0], [0.49, 0.87], [0.86, 0]] }, { line: [[0.28, 0.3], [0.7, 0.3]] }],
  L: [0.64, { line: [[0.11, 1], [0.11, 0.11], [0.64, 0.11]] }], I: [0.22, { line: [[0.11, 0], [0.11, 1]] }], N: [0.86, { line: [[0.11, 0], [0.11, 0.9], [0.75, 0.1], [0.75, 1]] }],
  G: [0.96, { line: [...arc(0.5, 0.5, 0.39, 18, 0.8, tau - 0.5), [0.85, 0.46], [0.52, 0.46]] }], F: [0.68, { line: [[0.11, 0], [0.11, 0.89], [0.68, 0.89]] }, { line: [[0.13, 0.5], [0.6, 0.5]] }],
  O: [1, { line: arc(0.5, 0.5, 0.39, 26, 0, tau).slice(0, -1), closed: true }], R: [0.82, { line: [[0.4, 0.43], [0.72, 0]] }, { line: [[0.11, 0], [0.11, 0.89], [0.42, 0.89], ...arc(0.45, 0.66, 0.23, 8, pi / 2, -pi / 2), [0.13, 0.43]] }],
  D: [0.88, { line: [[0.11, 0.11], [0.36, 0.11], ...arc(0.38, 0.5, 0.39, 14, -pi / 2, pi / 2), [0.36, 0.89], [0.11, 0.89]], closed: true }],
};
function grocery() {
  painted();
  const w = new Work(GROCERY.mid, GROCERY.look), taupe = 0x5d554d, red = 0x8d5a4c, tan = 0x97836d, clay = 0xa05d45, H = 7.2; w.lift = 0.05;
  // The low hall behind, its long wall on the avenue laid in steps.
  w.mass('wall', clay, [[13.1, -57.9], [67.6, -57.9], [67.6, -45.8], [74, -45.8], [74, -27.3], [58.9, -27.3], [58.9, -36], [21.5, -36], [21.5, -27], [13.1, -27]], -1.2, 5.2, [5, 6, 7, 8]);
  let l = w.on([13.1, -57.9], [13.1, -27]); for (let i = 0; i < 25; i++) for (let j = 0; j < 8; j++) if ((i + j * 2) % 5 < 2) { const x = 0.4 + i * 1.2, y = 0.1 + j * 0.61; w.box('wall', shade(clay, 0.86 + 0.26 * luck(i, j)), x, x + 1.2, y, y + 0.61, 0, 0.1, 'flrtb'); } w.box('trim', taupe, 0, l, 5.02, 5.3, -0.1, 0.12); for (const x of [6, 16, 26]) { w.box('trim', IRON, x - 0.13, x + 0.13, 3.5, 3.8, 0, 0.24); w.under(x - 0.09, x + 0.09, 0.05, 0.22, 3.49, 'warm'); }
  // The street front: glass over a long canopy.
  w.mass('trim', taupe, [[17.6, -36], [58.9, -36], [58.9, -18.2], [17.6, -18.2]], 5.1, H, [2]); w.on([58.9, -18.2], [58.9, -27.3]); w.flat('wall', red, 0, 9.1, -1.2, 5.1);
  l = w.on([17.6, -18.2], [58.9, -18.2]); w.wall('trim', taupe, 3.2, l, 3, H, [[3.5, 36, 3.45, 6.35]], 0.2); w.flat('glass', 0x596b70, 3.5, 36, 3.45, 6.35, -0.18); for (let i = 0; i <= 15; i++) { const x = 3.5 + (i * 32.5) / 15; w.box('trim', 0xd9dad6, x - 0.04, x + 0.04, 3.45, 6.35, -0.18, -0.08, 'flr'); } for (const y of [4.1, 5.45]) w.box('trim', 0xd9dad6, 3.5, 36, y - 0.035, y + 0.035, -0.18, -0.08, 'fbt');
  w.box('trim', shade(taupe, 0.8), 3.2, l + 0.1, H - 0.12, H + 0.06, -0.25, 0.1);
  for (let i = 0; i < 7; i++) { const a = 3.4 + i * 5, b = a + 4.7; if (i === 3) { w.view('market', a, b, 0, 2.95, -0.9, 0.5, 0); for (const x of [-1.05, 1.05]) w.flat('trim', 0, (a + b) / 2 + x - 1, (a + b) / 2 + x + 1, 0.02, 2.5, -0.5, 'glazed'); w.flat('trim', 0, (a + b) / 2 - 1.1, (a + b) / 2 + 1.1, 2.52, 2.9, -0.4, 's-entrance'); } else { w.box('trim', 0x4b443e, a, b, -0.6, 0.5, -0.4, 0.02, 'ft'); w.view('market', a, b, 0.5, 2.95, -0.2, (i % 3) / 2); for (const x of [1, 2]) w.box('trim', 0xd9dad6, a + (4.7 * x) / 3 - 0.04, a + (4.7 * x) / 3 + 0.04, 0.5, 2.95, -0.2, -0.08, 'flr'); } w.box('wall', red, b, b + 0.3, -1, 3, -0.9, 0.1, 'flr'); } w.flat('wall', red, 38.4, l, -1, 3); w.box('wall', red, 3.05, 3.4, -1, 3, -0.9, 0.1, 'flr');
  // The canopy goes around the corner. Lamps in it light the pavement.
  const corner: P2[] = [[13.1, -22.6], [17.6, -18.2]]; w.around(taupe, [[13.1, -27], ...corner, [58.9, -18.2]], [[0, 2.98], [2.35, 2.98], [2.4, 3.02], [2.4, 3.34], [2.3, 3.4], [0, 3.46]], false); for (let i = 0; i < 12; i++) w.under(4.6 + i * 3.1, 4.95 + i * 3.1, 1, 1.35, 2.97, 'warm');
  w.on(corner[0], corner[1]); for (const x of [0.6, 3.1, 5.6]) w.under(x - 0.17, x + 0.17, 0.9, 1.24, 2.97, 'warm');
  // The corner tower: red brick, a high window in squares, a thin roof on arms, and a lantern of glass above.
  l = w.on(corner[0], corner[1]); const night = 0x1c2528; w.wall('wall', red, 0, l, -1.2, H - 0.1, [[1.05, 5.25, 3.5, 6.9], [1.05, 5.25, -0.2, 2.9]], 0.25); w.box('trim', 0xbab4a8, 1.05, 5.25, -1.2, -0.17, -0.26, 0.03, 'ft'); w.flat('glass', night, 1.05, 5.25, 3.5, 6.9, -0.2).flat('wall', tan, 0.5, 1.02, 3.5, 6.9, 0.012); for (const x of row(5, 4.2)) w.box('trim', 0xe2e2de, 3.15 + x - 0.045, 3.15 + x + 0.045, 3.5, 6.9, -0.2, -0.08, 'flr'); for (const y of [3.5, 4.35, 5.2, 6.05, 6.82]) w.box('trim', 0xe2e2de, 1.05, 5.25, y, y + 0.08, -0.2, -0.08, 'ft');
  w.flat('trim', 0, 1.25, 5.05, 4.78, 5.5, 0.06, 's-food').flat('trim', 0, 1.9, 4.4, 4.22, 4.7, 0.06, 's-late'); for (const x of [2.1, 4.2]) w.flat('trim', 0, x - 1.05, x + 1.05, -0.2, 2.44, -0.24, 'glazed'); w.flat('trim', 0x2e2a27, 1.05, 5.25, 2.44, 2.9, -0.2).flat('trim', 0, 2.25, 4.05, 2.49, 2.85, -0.18, 's-entrance');
  w.box('trim', taupe, -0.6, l + 0.6, 6.95, 7.12, -0.4, 1.7); for (const x of [0.4, 2.2, 4.1, l - 0.4]) { w.box('trim', taupe, x - 0.05, x + 0.05, 6.8, 6.95, 0, 1.6); w.bar(0x8d8a84, [x, 5.9, 0.05], [x, 6.85, 1.1], 0.035); }
  for (const x of [0.35, l - 0.35]) w.bar(0x9a948a, [x, 3.4, 1.9], [x, 4.9, 0.05], 0.05);
  w.on([13.1, -27], [13.1, -22.6]); w.flat('wall', red, 0, 4.4, -1.2, H - 0.1); w.on([17.6, -18.2], [20.9, -18.2]); w.flat('wall', tan, 0, 3.05, -1.2, H - 0.1, 0.03); for (const y of [4.3, 6]) w.flat('wall', red, 0, 3.05, y, y + 0.14, 0.04); w.on([21.5, -27], [13.1, -27]); w.flat('wall', red, 0, 8.4, 5, H - 0.1);
  w.lid(0x8b8781, [[13.1, -27], [21.5, -27], [21.5, -18.2], [17.6, -18.2], [13.1, -22.6]], H - 0.15).around(taupe, [[13.1, -27], ...corner, [20.9, -18.2]], [[0, H - 0.14], [0.07, H - 0.13], [0.07, H + 0.02], [-0.3, H + 0.02], [-0.3, H - 0.15]], false);
  // The lantern stands only over the way in: a plain box of five dark panes under a broad edge.
  w.on(corner[0], corner[1]); w.box('glass', night, 0.35, l - 0.25, 7.05, 8.5, -5, -0.42, 'fklr').box('trim', shade(taupe, 0.86), 0.25, l - 0.15, 8.45, 9.2, -5.1, -0.32, 'fklrtb'); for (let i = 0; i < 6; i++) { const x = 0.35 + ((l - 0.6) * i) / 5; w.box('trim', 0xe2e2de, x - 0.04, x + 0.04, 7.05, 8.45, -0.42, -0.36, 'flr'); } for (const y of [7.05, 8.38]) w.box('trim', 0xe2e2de, 0.35, l - 0.25, y, y + 0.08, -0.42, -0.36, 'ft');
  for (const x of [0.35, l - 0.25]) for (let i = 0; i < 5; i++) w.box('trim', 0xe2e2de, x - 0.05, x + 0.05, 7.05, 8.45, -5 + i * 1.13, -4.92 + i * 1.13, 'fklr');
  // Machines on the roof.
  for (const [x, z, a, h] of [[30, -30, 1.4, 1.3], [44, -31, 1.8, 1.5], [52, -28, 1.1, 1], [35, -46, 1.6, 1.4], [55, -50, 1.4, 1.2]]) { w.on([x, z], [x + 1, z]); const y = z > -36 ? H - 0.45 : 4.75; w.box('trim', 0x9b9d9a, -a, a, y, y + h, -a * 0.7, a * 0.7, 'fklrt'); w.turn(0x55595a, 0, 0, [[a * 0.45, y + h], [a * 0.45, y + h + 0.2], [0.02, y + h + 0.2]], 12); }

  // Every letter is a blue box, open to the street, with two white tubes in it, held by struts.
  l = w.on([17.6, -18.2], [58.9, -18.2]); const tall = 2.45, half = 0.115 * tall, base = 7.62, gap = 0.31 * tall, words = 'WALLINGFORD', long = [...words].reduce((a, c) => a + LETTERS[c][0] * tall + gap, -gap); let x = 21.4 - long / 2;
  for (const c of words) {
    const [wide, ...lines] = LETTERS[c], z = -0.9;
    for (const { line, closed = false } of lines) {
      const p = line.map(([a, b]): P2 => [x + a * tall, base + b * tall]), q = closed ? p : p.map((a, i): P2 => { const o = i === 0 ? p[1] : i === p.length - 1 ? p[i - 1] : null; if (!o) return a; const d = Math.hypot(o[0] - a[0], o[1] - a[1]); return [a[0] + ((o[0] - a[0]) / d) * 0.07, a[1] + ((o[1] - a[1]) / d) * 0.07]; });
      w.stroke(0x27336f, p, closed, -half, half, z + 0.34, z, '', true); for (const s of sides) { const [a, b] = s > 0 ? [0.022, half - 0.04] : [0.04 - half, -0.022]; w.stroke(0, q, closed, a, b, z + 0.352, z + 0.352, 'milk'); w.stroke(0, q, closed, (a + b) / 2 - 0.035, (a + b) / 2 + 0.035, z + 0.37, z + 0.37, 'white'); }
    }
    for (const u of wide > 0.5 ? [0.16, wide - 0.16] : [0.11]) { w.bar(0x4d5152, [x + u * tall, H - 0.5, z + 0.1], [x + u * tall, base + 0.4, z + 0.1], 0.04); w.bar(0x4d5152, [x + u * tall, H - 0.5, z - 1.5], [x + u * tall, base + tall * 0.72, z], 0.035); }
    x += wide * tall + gap;
  }
  w.box('trim', 0x4d5152, 21.4 - long / 2, 21.4 + long / 2, base - 0.18, base - 0.08, -0.85, -0.75, 'fkt');

  // Before the doors: flowers on shelves, carts, a rack with a bicycle. Hedges along 45th.
  const out = (u: number, z: number): P2 => { const k = Math.SQRT1_2; return [13.1 + u * 0.715 - z * k, -22.6 + u * 0.7 + z * k]; };
  w.stand(out(0.15, 1.05), 44.4); for (const [y, z] of [[0.25, 0.55], [0.55, 0.1], [0.85, -0.35]]) w.box('trim', 0x2f2a26, -1.1, 1, y - 0.08, y, z - 0.22, z + 0.22); for (let i = 0; i < 12; i++) { const s = Math.floor(i / 4), y = 0.25 + s * 0.3, z = 0.55 - s * 0.45, u = -0.85 + (i % 4) * 0.52; w.turn(i % 2 ? 0x8a5a3a : 0x6e4a34, u, z, [[0.1, y], [0.14, y + 0.16], [0.02, y + 0.16]], 6); w.bush(u, y + 0.27, z, 0.23, 0.17, 0.21, 20, 0x5a8640, 0.13, [0xe0892c, 0xa3243c, 0xf0d04a, 0xf2efe4, 0xc65a8c][Math.floor(luck(i, 4) * 5)], 0.85); }
  w.stand(out(6.1, 1.3), 44.4); for (let i = 0; i < 7; i++) w.turn(0xd9742a, (i % 4) * 0.36 - 0.5, 0.2 + Math.floor(i / 4) * 0.34, [[0.05, 0], [0.16, 0.05], [0.18, 0.14], [0.13, 0.24], [0.02, 0.23]], 8); w.box('trim', 0xa88458, -0.7, 0.8, 0, 0.5, -0.55, -0.05, 'flrt'); w.bush(0.05, 0.62, -0.3, 0.62, 0.2, 0.27, 24, 0x5f8f42, 0.13, 0xf2efe4, 0.35);
  for (let i = 0; i < 5; i++) { w.stand([12, -28.6 - i * 0.34], 90); w.box('trim', 0x9ca2a4, -0.24, 0.24, 0.5, 0.92, -0.26, 0.26, 'lr'); for (const y of [0.52, 0.72, 0.92]) for (const v of [-0.26, 0.26]) w.bar(0xb8bdbf, [-0.4, y, v], [0.4, y + 0.04, v], 0.01, 3); w.bar(0xb23a2e, [-0.45, 0.98, -0.26], [-0.45, 0.98, 0.26], 0.018); for (const v of [-0.2, 0.2]) w.bar(0x7d8284, [-0.34, 0.06, v], [-0.4, 0.95, v], 0.012, 3); }
  for (const [i, u] of [-0.4, 1, 2.4].entries()) { w.stand([14.6 + u, -13.7], 90); for (const v of [-0.38, 0.38]) w.bar(0x9aa0a2, [v, -0.2, 0], [v, 0.72, 0], 0.028, 6); w.stroke(0x9aa0a2, arc(0, 0.7, 0.38, 8), false, -0.028, 0.028, 0.028, -0.028); if (i < 2) { w.stand([14.95 + u, -13.6], 86 + i * 9); w.bicycle(i ? 0x2f6d8c : 0xb23a2e); } }
  for (let i = 0; i < 13; i++) { const u = 17.5 + i * 3 + luck(i) * 0.5, k = luck(i, 5); if (i === 6 || i === 7) continue; w.stand([u, 2.7]).bush(-0.45, 0.4 + 0.08 * k, 0, 1.15, 0.5 + 0.12 * k, 0.6, 46, i % 3 ? 0x4f7337 : 0x5d7846, 0.22, i % 3 ? 0 : 0x8c74bd, 0.4).bush(0.75, 0.32, 0.05, 0.85, 0.42, 0.55, 26, i % 3 ? 0x587d3c : 0x66824c, 0.2, i % 3 ? 0 : 0x8c74bd, 0.5); }
  return w.done();
}

// ---- Two movie houses with a bar between them: pink Guild 45th, and the blue one. ----

const GUILD = { mid: [250, 36] as P2, look: 0 };
/** A window with round corners in a dark frame, and what is shown in it. */
function porthole(w: Work, x0: number, x1: number, y0: number, y1: number, cell: string, frame: number) {
  const r = 0.22, ring: P2[] = [...arc(x1 - r, y0 + r, r, 4, -pi / 2, 0), ...arc(x1 - r, y1 - r, r, 4, 0, pi / 2), ...arc(x0 + r, y1 - r, r, 4, pi / 2, pi), ...arc(x0 + r, y0 + r, r, 4, pi, pi * 1.5)];
  w.plate(0x17191b, ring, 0, 0.05, frame).stroke(frame, ring, true, -0.02, 0.1, 0.12, 0.02);
  if (cell.startsWith('poster')) for (const s of sides) w.flat('trim', 0, (x0 + x1) / 2 + s * 0.34 - 0.27, (x0 + x1) / 2 + s * 0.34 + 0.27, y0 + 0.18, y1 - 0.16, 0.07, s > 0 ? cell : `poster${(Number(cell[6]) + 2) % 5}`); else w.view(cell, x0 + 0.12, x1 - 0.12, y0 + 0.12, y1 - 0.12, 0.07);
}
function movies() {
  painted();
  const w = new Work(GUILD.mid, GUILD.look, 18000), pink = 0xeea6a1, brown = 0x4d312d, coping = 0x8d9193, E = 268.1, F = 23.4, at = (u: number, z: number): P2 => [E - u, F - z]; w.lift = 0.42; w.lit = 'rose';
  // The hall and the low part beside it.
  w.mass('trim', 0x5a605d, [[256.1, F], [E, F], [E, 58.3], [256.1, 58.3]], -2, 6.55, [0]); w.mass('trim', 0x565c5a, [[251.2, 30.6], [256.1, 30.6], [256.1, 49], [251.2, 49]], -2, 6.1, [1]); w.mass('trim', pink, [[251.2, F], [256.1, F], [256.1, 30.6], [251.2, 30.6]], -2, 4.9, [0, 1, 2]);
  w.on([251.2, F], [251.2, 30.6]); w.flat('trim', pink, 0, 7.2, 4.4, 4.9, 0.01).box('trim', shade(pink, 0.8), 0, 7.2, 4.84, 4.95, -0.3, 0.05); w.on([256.1, F], [256.1, 49]); w.flat('trim', pink, 0, 7.2, 4.4, 6.55, 0.01);
  w.on([E, 58.3], [E, F]); w.flat('trim', pink, 31, 34.9, -2, 6.55, 0.01);
  const l = w.on(at(0, 0), at(16.9, 0)); w.wall('trim', pink, 0, l, -1.5, 2.8, [[4.1, 8, -0.1, 2.55], [12.55, 13.55, -0.1, 2.4]], 0.7); w.flat('trim', pink, 0, 12, 2.8, 6.55).flat('trim', pink, 12, l, 2.8, 4.9); w.box('trim', shade(pink, 0.8), 12, l + 0.05, 4.84, 4.95, -0.3, 0.05);
  // Round corners lead into the way in.
  for (const [u, s] of [[4.1, 1], [8, -1], [12.55, 1], [13.55, -1]]) { const h = s > 0 && u < 9 || u === 8 ? 2.55 : 2.4, p: P3[] = Array.from({ length: 5 }, (_, i) => { const a = (i / 4) * pi * 0.5, r = u < 9 ? 0.45 : 0.2; return [u + s * r * (1 - Math.cos(a)) - s * 0.02, 0, -r * Math.sin(a) + 0.01]; }); for (let i = 1; i < 5; i++) w.quad('trim', pink, [p[i - 1][0], -0.4, p[i - 1][2]], [p[i][0], -0.4, p[i][2]], [p[i][0], h, p[i][2]], [p[i - 1][0], h, p[i - 1][2]]); }
  for (const x of [5.05, 7.05]) w.flat('trim', 0, x - 0.75, x + 0.75, -0.02, 2.2, -0.66, 'steel'); w.flat('trim', pink, 4.1, 8, -0.1, 2.55, -0.69).box('trim', shade(pink, 0.92), 5.86, 6.24, -0.1, 2.55, -0.69, -0.3, 'flr').box('trim', 0x8d9193, 5.93, 6.17, 0.95, 1.65, -0.3, -0.22, 'flrt'); w.flat('trim', 0, 5.75, 6.35, 2.58, 2.76, 0.012, 'number'); w.under(4.3, 7.8, -0.5, -0.3, 2.54, 'warm'); w.flat('trim', 0, 12.6, 13.5, -0.02, 2.1, -0.66, 'maroon').flat('trim', pink, 12.55, 13.55, 2.1, 2.4, -0.66);
  porthole(w, 1.05, 2.55, 0.72, 1.98, 'cafe', brown); porthole(w, 9.35, 10.95, 0.72, 2, 'poster0', brown); porthole(w, 14.5, 16.1, 0.72, 2, 'poster1', brown);
  for (const y of [1, 1.36, 1.7]) for (const [a, b] of [[0.08, 1], [2.62, 3.95], [8.12, 9.28], [11.02, 12.45], [13.65, 14.42], [16.18, 16.82]]) w.box('trim', brown, a, b, y - 0.04, y + 0.04, 0, 0.09, 'flrtb');
  // A thin canopy with lines of neon runs along the whole front.
  const wave: P2[][] = [[[0, 0.42], [1.2, 0.5], [2.7, 0.62]], [[9.3, 0.62], [11, 0.46], [13, 0.4], [16.9, 0.5]]]; for (const p of wave) { w.lead(brown, p, [[-0.6, 2.72], [0, 2.72], [0.02, 2.76], [0.02, 2.92], [-0.6, 3]]); for (const y of [2.79, 2.88]) w.lead(0, p, [[0.03, y - 0.015], [0.05, y], [0.03, y + 0.015]], false, 'gold'); }
  for (const [u, c] of [[1.8, 'tickets'], [13.05, 's-exit']] as const) { w.box('trim', 0x241a18, u - 0.5, u + 0.5, 2.42, 2.7, 0.1, 0.42); w.flat('trim', 0, u - 0.46, u + 0.46, 2.45, 2.68, 0.43, c); }
  // The top: brown bands at the ends, two ribbed towers and a raised middle.
  for (const [a, b] of [[0, 2.7], [9.35, 12]]) w.box('trim', brown, a, b, 6.25, 6.52, -0.1, 0.04, 'flrb').box('trim', coping, a, b + (b > 9 ? 0.06 : 0), 6.52, 6.62, -0.35, 0.08); w.box('trim', pink, 4.5, 7.55, 6.4, 7.35, -0.5, 0.02, 'fklrt').box('trim', coping, 4.45, 7.6, 7.35, 7.44, -0.55, 0.08);
  for (const a of [2.7, 7.5]) { const b = a + 1.85, ribs: P2[] = [[a, 0]]; for (let i = 0; i < 9; i++) for (const [t, z] of [[0.08, 0.1], [0.3, 0.17], [0.7, 0.17], [0.92, 0.1]]) ribs.push([a + ((i + t) * 1.85) / 9, z]); ribs.push([b, 0]); w.lead(pink, ribs, [[0, 4.9], [0, 6.45]]); w.box('trim', pink, a, b, 6.45, 7.1, -0.5, 0.16, 'fklr'); for (const y of [6.42, 6.65, 6.88]) w.box('trim', brown, a - 0.05, b + 0.05, y, y + 0.1, -0.4, 0.24, 'flrtb'); w.box('trim', coping, a - 0.06, b + 0.06, 7.1, 7.19, -0.55, 0.22); }
  // The marquee stands out like the bow of a ship: two boards with letters on rails, and the name on ribs above each.
  const A: P2 = [2.65, 0], B: P2 = [5.87, 2.35], C: P2 = [6.17, 2.35], D: P2 = [9.4, 0], bow = [A, B, C, D]; w.lead(brown, bow, [[0, 2.72], [0.1, 2.76], [0.12, 2.92], [0, 2.95], [0, 4.36], [0.08, 4.4], [0.08, 4.48], [0, 4.52], [0, 5.12]]); for (const y of [2.79, 2.87, 4.44]) w.lead(0, bow, [[0.12, y - 0.018], [0.15, y], [0.12, y + 0.018]], false, 'gold'); for (let i = 0; i < 6; i++) { const y = 4.545 + i * 0.096; w.lead(shade(brown, 0.6), bow, [[0.005, y], [0.05, y + 0.015], [0.05, y + 0.045], [0.005, y + 0.06]]); }
  w.lit = 'pale'; for (const [y, col] of [[5.11, brown], [2.73, 0xb9a98f]]) w.quad('trim', col, [A[0], y, 0], [B[0], y, B[1]], [C[0], y, C[1]], [D[0], y, 0]);
  const first = w.size('trim'); let count = 0; for (let i = 0; i < 6; i++) { const z = 0.25 + i * 0.36, half = (1 - z / 2.75) * 3.2; for (const x of row(Math.max(2, Math.round(half * 2.6)), half * 1.9)) { w.under(6.02 + x - 0.05, 6.02 + x + 0.05, z - 0.05, z + 0.05, 2.715, count % 3 ? 'warm' : 'dim'); count++; } }
  for (const [a, b, c] of [[A, B, 'board0'], [C, D, 'board1']] as [P2, P2, string][]) { const n = w.on(at(...a), at(...b)); w.box('trim', 0xb8b5ac, 0.16, n - 0.16, 2.97, 4.34, 0, 0.06, 'flrtb'); w.flat('trim', 0, 0.22, n - 0.22, 3.01, 4.3, 0.07, c); w.flat('trim', 0, 0.16, n - 0.16, 4.55, 5.38, 0.17, 'guild'); w.box('trim', 0x2c2220, 0.2, n - 0.2, 4.56, 4.6, 0.05, 0.16, 'ft'); }
  // The blade over its bow with the number of the street, an arm back to the wall, and a wheel.
  const x = 6.02; for (const s of sides) { const a = at(x + s * 0.13, s > 0 ? 2.5 : 0.92), b = at(x + s * 0.13, s > 0 ? 0.92 : 2.5); w.on(a, b); w.flat('trim', 0, 0, 1.58, 5, 7.9, 0, 'blade').flat('trim', 0xc4bcb6, s > 0 ? 0 : 1.2, s > 0 ? 0.38 : 1.58, 2.75, 5, 0.002); }
  w.on(at(0, 0), at(16.9, 0)); w.box('trim', 0xc4bcb6, x - 0.13, x + 0.13, 2.7, 7.68, 0.94, 2.49, 'fk'); for (const o of [-0.08, 0, 0.08]) w.bar(0, [x + o, 2.9, 2.53], [x + o, 7.62, 2.53], 0.016, 4, 'white');
  w.on(at(x + 0.31, 0), at(x + 0.31, -1)); // seen from the west: x runs to the south
  const arm: P2[] = [[-2.62, 7.62], [-2.6, 7.9], [-2.42, 8.12], [-2.14, 8.12], [-0.08, 6.46], [-0.42, 6.02]]; w.plate(0xcfc8b4, [...arm].reverse(), -0.62, 0, 0xc2bba6); w.on(at(x - 0.31, -1), at(x - 0.31, 0)); w.plate(0xcfc8b4, arm.map(([a, b]): P2 => [1 - a, b]), 0, 0.004);
  for (const s of sides) { w.on(at(x + s * 0.33, s > 0 ? 0 : -1), at(x + s * 0.33, s > 0 ? -1 : 0)); const m = (a: number) => (s > 0 ? a : 1 - a); for (const k of [0.1, 0.22, 0.34]) w.bar(0, [m(-2.2 - k * 0.63), 8.09 - k * 0.77, 0], [m(-0.18 - k * 0.63), 6.46 - k * 0.77, 0], 0.012, 3, 'white'); }
  w.on(at(x, 0), at(x, -1)); w.ring(brown, -0.42, 5.68, 0.2, 0.34, -0.06, 0.06, 0, tau, 16); w.bar(coping, [-0.42, 5.68, 0], [-1.1, 5.9, 0], 0.035); w.bar(IRON, [-0.42, 5.68, 0], [0, 5.68, 0], 0.03);

  // The bar in the old house: a gable to the street, a covered yard with strings of lamps behind a fence of planks.
  w.lift = 0; const sand = 0xb9ac93, white = 0xe2ddd0, moss = 0x6a6156; w.mass('trim', sand, [[241.2, 29], [249.6, 29], [249.6, 42.5], [241.2, 42.5]], -1.5, 3.7, [0], 0.1);
  w.on([249.6, 29], [241.2, 29]); w.skin = 'siding'; w.wall('trim', sand, 0, 8.4, -1.5, 3.7, [[1.1, 3.3, 1.5, 2.9]], 0.12); w.skin = ''; w.cover('siding', sand, [[0, 3.7, 0], [8.4, 3.7, 0], [4.2, 7, 0]]); w.sash([1.1, 3.3, 1.5, 2.9], 0.12, white, 3, [0.62], [2, 0]); w.frame(white, 1.1, 3.3, 1.5, 2.9, 0.12); w.frame(white, 3.4, 5, 4.5, 5.5, 0.1); w.flat('glass', 0x5f7076, 3.4, 5, 4.5, 5.5, 0.03); w.box('trim', white, 4.15, 4.25, 4.5, 5.5, 0, 0.08, 'flr');
  for (const s of sides) { const e: P3 = [245.4 + s * 5, 3.05, 0], r = 7.12; w.slope('slates', moss, s > 0 ? [[e[0], e[1], 42.9], [e[0], e[1], 28.1], [245.4, r, 28.1], [245.4, r, 42.9]] : [[e[0], e[1], 28.1], [e[0], e[1], 42.9], [245.4, r, 42.9], [245.4, r, 28.1]]); w.on([249.6, 28.1], [241.2, 28.1]); const m = 4.2 + s * 5; w.quad('trim', white, [m, 2.83, 0], [4.2, 6.9, 0], [4.2, 7.12, 0], [m, 3.05, 0]); }
  w.on([246, 25.4], [240.4, 25.4]); for (const a of [0.1, 2.8, 5.5]) w.box('trim', 0x6b4a34, a - 0.08, a + 0.08, -1, 2.85, -0.08, 0.08, 'fklr'); w.box('trim', 0x6b4a34, 0, 5.6, 2.75, 2.95, -0.1, 0.1); w.tri('trim', shade(sand, 0.45), [0, 2.95, 0], [5.6, 2.95, 0], [2.8, 4.45, 0]); w.flat('trim', 0, 2.1, 3.5, 3.02, 3.45, 0.04, 'patio');
  for (const s of sides) { const e = 243.2 + s * 3.3; w.slope('slates', moss, s > 0 ? [[e, 2.68, 29.2], [e, 2.68, 24.9], [243.2, 4.5, 24.9], [243.2, 4.5, 29.2]] : [[e, 2.68, 24.9], [e, 2.68, 29.2], [243.2, 4.5, 29.2], [243.2, 4.5, 24.9]]); w.on([246, 24.9], [240.4, 24.9]); const m = 2.8 + s * 3.3; w.quad('trim', white, [m, 2.5, 0], [2.8, 4.32, 0], [2.8, 4.52, 0], [m, 2.7, 0]); }
  w.on([246, 25.3], [240.4, 25.3]); for (let i = 0; i < 15; i++) w.turn(0, 0.2 + i * 0.37, 0.12, [[0.02, 2.44 - Math.abs(Math.sin(i * 0.63)) * 0.22], [0.045, 2.49 - Math.abs(Math.sin(i * 0.63)) * 0.22], [0.01, 2.55 - Math.abs(Math.sin(i * 0.63)) * 0.22]], 5, 'warm');
  w.on([246.4, 24.2], [240.3, 24.2]); for (let i = 0; i < 7; i++) w.box('trim', [0x7a4230, 0x86503a, 0x70392a][i % 3], 0, 6.1, -0.6 + i * 0.3, -0.32 + i * 0.3, -0.06, 0, 'flrt'); w.flat('trim', 0x3a2a22, 0, 6.1, -0.9, 1.45, -0.05); w.steps(0x9d9a92, -2.6, -0.4, -0.4, 0.55, -2.6, -0.4, 5);

  // The second house: blue plaster, round corners with lines, a tall panel framed in tubes.
  w.lift = -0.32; w.lit = 'sea'; const blue = 0x7ab4b6, wine = 0x5b2b35, G = (u: number, z: number): P2 => [240.2 - u, F - z]; const n = w.on(G(0, 0), G(12.8, 0)), r = 1.1, west: P2[] = [[0, -20.5], ...arc(r, -r, r, 6, pi, pi / 2)], east: P2[] = [...arc(n - r, -r, r, 6, pi / 2, 0), [n, -20.5]];
  w.wall('trim', blue, r, n - r, -1.5, 3.2, [[1.15, 2.35, 0, 2.4], [10.5, 11.7, 0, 2.4]], 0.9, 0, shade(blue, 0.8)); w.lead(blue, west, [[0, -1.5], [0, 8.6]]).lead(blue, east, [[0, -1.5], [0, 8.6]]); w.flat('trim', blue, r, n - r, 3.2, 8.6); w.on(G(12.8, -20.5), G(0, -20.5)); w.flat('trim', shade(blue, 0.8), 0, 12.8, -1.5, 8.6); w.lid(0x8b8781, [G(0, -20.5), G(12.8, -20.5), G(12.8, -0.6), G(0, -0.6)], 8.2); w.on(G(0, 0), G(12.8, 0)); w.quad('trim', blue, [0.4, 8.58, -0.2], [12.4, 8.58, -0.2], [12.4, 8.58, -1.2], [0.4, 8.58, -1.2]);
  // Four lines run around each corner up to the tubes.
  for (const a of [[[0, -5], ...west.slice(1), [2, 0]], [[10.8, 0], ...east.slice(0, -1), [n, -5]]] as P2[][]) for (const y of [7.35, 7.62, 7.89, 8.16]) w.lead(wine, a, [[0, y], [0.09, y + 0.01], [0.09, y + 0.12], [0, y + 0.13]]);
  const q = 0.7, tube: P2[] = [[2, 3.35], [2, 9.3 - q], ...arc(2 + q, 9.3 - q, q, 6, pi, pi / 2), ...arc(10.8 - q, 9.3 - q, q, 6, pi / 2, 0), [10.8, 3.35]]; w.plate(shade(blue, 1.04), [...tube].reverse(), -0.5, 0.1, blue); w.stroke(wine, tube, false, -0.2, 0.06, 0.24, 0.08); for (const [a, b] of [[-0.16, -0.1], [-0.03, 0.02]]) w.stroke(0, tube, false, a, b, 0.27, 0.27, 'milk');
  for (let i = 0; i < 5; i++) w.disc('trim', 0, 6.4 + (i - 2) * 0.7, 7.4, 0.37, 0.2 + i * 0.004, 0, tau, 18, `disc${i}`); w.box('trim', wine, 5.05, 7.75, 5.62, 6.86, 0.1, 0.2, 'flrtb').flat('trim', 0, 5.13, 7.67, 5.7, 6.78, 0.21, 'forty'); for (const y of [5.66, 6.82]) w.bar(0, [5.09, y, 0.23], [7.71, y, 0.23], 0.018, 4, 'gold');
  const rim: P2[] = [...arc(8.95, 4.05, 0.25, 4, -pi / 2, 0), ...arc(8.95, 4.75, 0.25, 4, 0, pi / 2), ...arc(3.85, 4.75, 0.25, 4, pi / 2, pi), ...arc(3.85, 4.05, 0.25, 4, pi, pi * 1.5)]; w.plate(0xe6e4da, rim, 0.1, 0.2).stroke(wine, rim, true, -0.12, 0.05, 0.3, 0.1); w.flat('trim', 0, 3.8, 9, 3.88, 4.92, 0.22, 'rails'); for (let i = 0; i < 34; i++) { const s = i < 17, u = 3.75 + ((i % 17) * 5.3) / 16, v = s ? 3.76 : 5.04; w.flat('trim', 0, u - 0.035, u + 0.035, v - 0.035, v + 0.035, 0.31, 'warm'); }
  w.lead(wine, [[-0.15, 0.1], [0.6, 0.5], [12.2, 0.5], [12.95, 0.1]], [[-0.6, 2.98], [0, 2.98], [0.02, 3.02], [0.02, 3.2], [-0.6, 3.26]]); w.lead(0, [[0.6, 0.5], [12.2, 0.5]], [[0.03, 3.07], [0.06, 3.1], [0.03, 3.14]], false, 'milk');
  for (const u of [1.75, 11.1]) w.flat('trim', 0, u - 0.55, u + 0.55, 0, 2.15, -0.88, 'maroon').flat('trim', shade(blue, 0.6), u - 0.6, u + 0.6, 2.15, 2.4, -0.88).under(u - 0.12, u + 0.12, -0.55, -0.31, 2.394, 'warm'); w.box('trim', wine, 2.75, 3.95, 0.25, 2.2, 0, 0.08); w.flat('trim', 0, 2.85, 3.85, 0.35, 2.1, 0.09, 'poster3'); porthole(w, 4.6, 6.4, 0.7, 2.05, 'poster4', wine); porthole(w, 7.3, 9.1, 0.7, 2.05, 'poster2', wine); for (const y of [1, 1.36, 1.7]) for (const [a, b] of [[4.05, 4.5], [6.5, 7.2], [9.2, 10.4]]) w.box('trim', y === 1.36 ? 0xd9d2c4 : wine, a, b, y - 0.035, y + 0.035, 0, 0.08, 'flrtb');
  // A rope for the line, a board on the pavement.
  for (const u of [0.9, 2.1, 3.3]) { w.stand(at(u, 1.15), 180); w.turn(0xb8964f, 0, 0, [[0.16, 0], [0.15, 0.03], [0.025, 0.05], [0.025, 0.92], [0.045, 0.95], [0.01, 1]], 8); if (u < 3) for (let i = 0; i < 4; i++) { const h = (t: number) => 0.86 - Math.sin(t * pi) * 0.2; w.bar(0x7a1f2a, [i * 0.3, h(i / 4), 0], [(i + 1) * 0.3, h((i + 1) / 4), 0], 0.022); } }
  w.stand([239.4, 22.4], 170); for (const s of sides) { w.quad('trim', 0x2b2622, [-0.32, 0, s * 0.3], [0.32, 0, s * 0.3], [0.32, 1, 0], [-0.32, 1, 0]); } w.quad('trim', 0, [-0.26, 0.5, 0.17], [0.26, 0.5, 0.17], [0.26, 0.78, 0.085], [-0.26, 0.78, 0.085], 'open');
  const o = w.done(); o.userData.bulbs = [first, count]; return o;
}
/** Three bulbs in turn, one of them dark, run along under the marquee. */
function run(o: THREE.Object3D, time: number) {
  const step = Math.floor(time * 4) % 3; if (o.userData.step === step) return; o.userData.step = step;
  const uv = (o.children.find((m) => m.name === 'trim') as THREE.Mesh).geometry.attributes.uv as THREE.BufferAttribute, [first, count] = o.userData.bulbs as [number, number], [a, b] = ['warm', 'dim'].map((n) => cells.get(n)!);
  for (let i = 0; i < count; i++) { const [u0, v0, u1, v1] = i % 3 === step ? b : a; uv.array.set([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], (first + i * 6) * 2); }
  uv.addUpdateRange(first * 2, count * 12); uv.needsUpdate = true;
}

// ---- The south side of 45th west of Wallingford Avenue: four fronts of brick over shops. ----

const BLOCK = { mid: [-22, 36] as P2, look: 0 };
function corner() {
  painted();
  const w = new Work(BLOCK.mid, BLOCK.look), umber = 0x7a5140, green = 0x1f5a4a, tan = 0xb99f79, sand = 0xb5a688, stucco = 0xd9d2c0;
  /** Windows over the shops in one wall of brick. */
  const upper = (kind: Kind, col: number, x0: number, x1: number, y0: number, y1: number, at: [number, number][], y: P2, frame: number, posts: (w: number) => number, sill = frame) => { const holes = at.map(([c, h]): Hole => [c - h, c + h, ...y]); if (kind === 'trim') w.skin = 'laid'; w.wall(kind, col, x0, x1, y0, y1, holes, 0.2); w.skin = ''; for (const h of holes) { w.sash(h, 0.18, frame, posts(h[1] - h[0]), [0.5], [0, 0]); w.box('trim', sill, h[0] - 0.12, h[1] + 0.12, y[0] - 0.13, y[0], 0, 0.1); } return holes; };
  // The corner house: dark brick, green tiles along the top with a small gabled head every metre.
  w.lift = 0.3; const H = 7.7, N: P2 = [11.9, 22.5], S: P2 = [12.7, 24.1], W: P2 = [-5.4, 22.5], E: P2 = [12.7, 52.2], sash = 0xe4e4de;
  w.around(green, [E, S, N, W], [[0, H - 0.1], [0.1, H - 0.06], [0.1, H + 0.18], [0.15, H + 0.2], [0.15, H + 0.27], [-0.3, H + 0.27], [-0.3, H - 0.3]], false); for (const [a, b] of [[E, S], [S, N], [N, W]]) { const l = w.on(a, b), n = Math.max(1, Math.round(l / 1.08)); for (let i = 0; i < n; i++) { const c = ((i + 0.5) * l) / n; w.plate(green, [[c - 0.23, H - 0.2], [c + 0.23, H - 0.2], [c + 0.23, H + 0.36], [c, H + 0.51], [c - 0.23, H + 0.36]], -0.22, 0.2, shade(green, 0.8)).flat('trim', shade(green, 1.35), c - 0.13, c + 0.13, H - 0.09, H + 0.29, 0.206); } }
  /** Windows two by two in green frames, upright bricks above them between two green tiles. */
  const lintel = (hs: Hole[]) => { for (const [a, b, c, d] of hs) { for (const [u, v, faces] of [[a, a + 0.09, 'fr'], [b - 0.09, b, 'fl'], [(a + b) / 2 - 0.09, (a + b) / 2 + 0.09, 'flr']] as [number, number, string][]) w.box('trim', green, u, v, c, d, -0.18, -0.02, faces); w.box('trim', green, a, b, d - 0.09, d, -0.18, -0.02, 'fb').box('trim', green, a - 0.3, a - 0.06, d + 0.02, d + 0.26, 0, 0.06).box('trim', green, b + 0.06, b + 0.3, d + 0.02, d + 0.26, 0, 0.06).course(0x9c6048, a - 0.06, b + 0.06, d + 0.02, d + 0.26, 0.02); } };
  let l = w.on(N, W); lintel(upper('wall', umber, 0, l, 3.95, H, [[2.1, 1.15], [6.3, 1.15], [10.6, 1.15], [14.9, 1.15]], [4.75, 6.4], sash, () => 2, green)); [['s-toys', 'wares', 0.12, 1], ['s-tea', 'cafe', 0.85, 0], ['s-flowers', 'florist', 0.5, 3]].forEach(([sign, view, door, poster], i) => { const a = i * 5.77; w.shop(a, a + 5.77, 3.95, { paint: umber, frame: green, room: view as string, door: door as number, open: i === 1, poster: poster as number }); w.awning(a + 0.25, a + 5.5, 2.78, 3.6, 1.15, green, green, 0.36, sign as string); });
  l = w.on(S, N); w.flat('wall', umber, 0, l, 3.95, H); w.flat('trim', green, 0, l, 3, 3.95).box('trim', green, 0, 0.2, -1, 3, 0, 0.05, 'flr').box('trim', green, l - 0.2, l, -1, 3, 0, 0.05, 'flr').flat('trim', 0, 0.2, l - 0.2, 0.03, 3, 0.01, 'dark').flat('trim', 0x6e6a63, 0.2, l - 0.2, -1, 0.03, 0.01);
  l = w.on(E, S); lintel(upper('wall', umber, 0, l, 3.95, H, Array.from({ length: 6 }, (_, i): [number, number] => [2.6 + i * 4.55, 1.15]), [4.75, 6.4], sash, () => 2, green)); (['books', 'wares', 'hall', 'books', 'wares'] as const).forEach((view, i) => { const a = (i * l) / 5; w.shop(a, a + l / 5, 3.95, { paint: umber, frame: green, room: view, door: [0.15, 0.9, 0.5, 0.1, 0.9][i], low: 0.75, open: i === 3, poster: i % 2 ? i : undefined }); w.awning(a + 0.25, a + l / 5 - 0.25, 2.78, 3.6, 1.1, i % 2 ? green : 0x7a2430, i % 2 ? green : 0x7a2430, 0.36, ['s-books', 's-yarn', 's-tailor', 's-records', 's-shoes'][i]); });
  w.on([-5.4, 52.2], E); w.flat('wall', shade(umber, 0.92), 0, 18.1, -2, H); w.on([-5.4, 50.2], [-5.4, 52.2]); w.flat('wall', shade(umber, 0.92), 0, 2, -2, H); w.lid(0x8b8781, [W, N, S, E, [-5.4, 52.2]], H - 0.3); for (const [x, z] of [[2, 34], [6, 42]]) { w.on([x, z], [x + 1, z]); w.box('trim', 0x9b9d9a, -0.9, 0.9, H - 0.3, H + 0.8, -0.7, 0.7, 'fklrt'); }

  // Light brick over a blue sign, with lamps on bent arms. Of its sides only what the neighbours leave free is there.
  w.lift = 0.05; const T = 8.2; l = w.on([-5.4, 22.1], [-17.5, 22.1]); upper('trim', tan, 0, l, 3.55, T, [[1.5, 0.62], [4.5, 0.62], [7.6, 0.62], [10.6, 0.62]], [5.2, 6.8], 0x5a2630, () => 1, 0xe2dccb); w.box('trim', 0xe9e4d8, 0, l, T - 0.1, T + 0.1, -0.35, 0.1, 'flrb').box('trim', 0x9c3b32, 0, l, T + 0.1, T + 0.17, -0.38, 0.14, 'fklrtb'); w.course(0xa8694f, 0, l, 7.15, 7.4).course(0xa8694f, 0, l, 4.45, 4.7);
  w.box('trim', 0x2f6fae, 2.9, l - 0.2, 3.1, 3.62, 0, 0.12); w.flat('trim', 0, 5, 9.2, 3.12, 3.6, 0.13, 's-kitchen'); for (let i = 0; i < 5; i++) { const x = 3.7 + i * 1.75; w.stroke(0xe9e4d8, [...arc(x, 4.35, 0.28, 6, 0, pi * 0.95)], false, -0.018, 0.018, 0.5, 0.46); w.bar(0xe9e4d8, [x + 0.28, 4.35, 0.48], [x + 0.28, 4.2, 0], 0.018, 3); w.turn(0xe9e4d8, x - 0.28, 0.48, [[0.13, 4.18], [0.05, 4.34]], 7); w.under(x - 0.36, x - 0.2, 0.4, 0.56, 4.18, 'warm'); }
  w.shop(0, 2.8, 3.55, { paint: 0x5a2036, frame: 0xd9d2c0, room: 'cafe', door: 0.5, panes: 0 }); w.shop(2.8, l, 3.1, { paint: 0x5a2036, frame: 0x2c2422, room: 'cafe', door: 0.95, panes: 0, open: true, poster: 1 }); for (let i = 0; i < 6; i++) { const p = arc(1.4, 2.55, 1.1, 8), a = (i / 6) * pi * 0.5, b = ((i + 1) / 6) * pi * 0.5; for (let j = 0; j < 8; j++) { const v = (k: number, t: number): P3 => [1.4 + (p[k][0] - 1.4) * Math.cos(t), 2.55 + (p[k][1] - 2.55) * Math.cos(t) * 1, Math.sin(t) * 1.1]; w.quad('trim', 0x2f6fae, v(j, a), v(j, b), v(j + 1, b), v(j + 1, a)); } }
  w.on([-17.5, 22.1], [-17.5, 50.2]); w.flat('trim', tan, 0, 28.1, 4.1, T, 0, 'laid').flat('trim', tan, 0, 1.4, -2, 4.1, 0, 'laid').box('trim', 0xe9e4d8, 0, 28.1, T - 0.05, T + 0.12, -0.3, 0.05); w.on([-5.4, 50.2], [-5.4, 22.1]); w.flat('trim', tan, 0, 28.1, 7.5, T, 0, 'laid').flat('trim', tan, 27.6, 28.1, -2, 7.5, 0, 'laid').box('trim', 0xe9e4d8, 0, 28.1, T - 0.05, T + 0.12, -0.3, 0.05); w.on([-17.5, 50.2], [-5.4, 50.2]); w.flat('trim', tan, 0, 12.1, -2, T, 0, 'laid'); w.lid(0x8b8781, [[-17.5, 22.1], [-5.4, 22.1], [-5.4, 50.2], [-17.5, 50.2]], T - 0.3);

  // The low shop under a green roof.
  w.lift = -0.1; l = w.on([-17.5, 22.7], [-26.4, 22.7]); w.shop(0, l, 3.3, { paint: 0xd6cfbc, frame: green, room: 'tools', door: 0.5, panes: 8 }); w.quad('trim', 0x2a6a4c, [-0.05, 3.05, 1.35], [l + 0.05, 3.05, 1.35], [l + 0.05, 4.5, -0.1], [-0.05, 4.5, -0.1]); for (let i = 0; i <= 18; i++) w.bar(0x1f5a4a, [(i * l) / 18, 3.07, 1.35], [(i * l) / 18, 4.52, -0.1], 0.025, 3); w.under(0, l, 0, 1.35, 3.05, '', 0xcfc8b6); w.box('trim', 0x1f4a3a, 0, l, 2.98, 3.12, 1.32, 1.4); w.flat('trim', 0, 2.6, 6.3, 3.35, 4.05, 1.06, 's-bicycles').box('trim', 0x1f4a3a, 2.55, 6.35, 3.3, 4.1, 0.6, 1.05, 'flrt'); w.mass('trim', 0xa9a294, [[-26.4, 23.4], [-17.5, 23.4], [-17.5, 50.2], [-26.4, 50.2]], -2, 4.5, [0, 1, 3], 0.3);

  // The old bank and the flats beside it: pale brick with bands of upright and of darker bricks, and a cornice on pairs of curved brackets, one pair for two windows.
  w.lift = -0.45; const cream = 0xe6dfcd, rose = 0xa37c66, grey = 0x8f867a, line = (y: number): P2[] => [[0, y - 0.36], [0.05, y - 0.34], [0.05, y - 0.3], [0.5, y - 0.22], [0.56, y - 0.12], [0.62, y - 0.03], [0.62, y + 0.02], [0, y + 0.06]];
  /** The top along walls that meet at corners, from left to right for somebody outside. at: where the brackets are on each wall. */
  const crest = (path: P2[], y: number, closed: boolean, at: number[][]) => {
    w.around(cream, path, line(y), closed).around(0xb9b8b2, path, [[0, y + 0.6], [0.05, y + 0.6], [0.05, y + 0.67], [-0.3, y + 0.67], [-0.3, y - 0.35]], closed);
    at.forEach((xs, i) => { const l = w.on(path[i], path[(i + 1) % path.length]); w.flat('trim', grey, 0, l, y + 0.03, y + 0.6, 0, 'laid').course(sand, 0, l, y - 0.68, y - 0.38).box('trim', rose, 0, l, y - 0.78, y - 0.69, 0, 0.03, 'fbt'); for (const x of xs) { for (const o of [-0.16, 0.16]) w.corbel(cream, x + o, y - 0.27); w.box('trim', grey, x - 0.62, x + 0.62, y + 0.6, y + 0.8, -0.32, 0.03, 'fklr').box('trim', 0xb9b8b2, x - 0.67, x + 0.67, y + 0.8, y + 0.87, -0.35, 0.08); } });
  };
  /** Windows in frames of darker brick. The upper sash has small panes. */
  const flats = (len: number, at: [number, number][], floors: number[], y1: number) => floors.forEach((f, i) => {
    const hs = upper('trim', sand, 0, len, f - 1.15, i === floors.length - 1 ? y1 : f + 2.05, at, [f, f + 1.65], cream, () => 1, rose);
    for (const [a, b] of hs) { w.box('trim', rose, a - 0.15, a, f, f + 1.65, 0, 0.03, 'fl').box('trim', rose, b, b + 0.15, f, f + 1.65, 0, 0.03, 'fr').course(rose, a - 0.15, b + 0.15, f + 1.65, f + 1.87, 0.03); const n = Math.round((b - a) / 0.27); for (let k = 1; k < n; k++) { const x = a + ((b - a) * k) / n; w.flat('trim', cream, x - 0.014, x + 0.014, f + 0.82, f + 1.6, -0.12); } }
    if (!i) w.course(sand, 0, len, f - 1.02, f - 0.72).box('trim', rose, 0, len, f - 0.7, f - 0.52, 0, 0.035, 'fbt');
  });
  l = w.on([-26.4, 22.5], [-40.6, 22.5]); flats(l, [[1.4, 0.48], [2.75, 0.48], [5.75, 0.4], [7.55, 0.4], [10.9, 0.48], [12.3, 0.48]], [4.95, 8.15], 10.53); w.box('trim', cream, 0, l, 3.8, 3.92, 0, 0.09); w.shop(0, l * 0.5, 3.8, { paint: sand, frame: 0x2f3432, room: 'hall', door: 0.95, open: true }); w.shop(l * 0.5, l, 3.8, { paint: sand, frame: 0x2f3432, room: 'wares', door: 0.05, poster: 4 }); w.awning(0.4, l * 0.5 - 0.2, 2.8, 3.6, 1.1, 0xa3242c, 0xa3242c, 0.36, 's-barber'); w.awning(l * 0.5 + 0.2, l - 0.4, 2.8, 3.6, 1.1, 0xa3242c, 0xa3242c, 0.36, 's-cameras'); crest([[-26.4, 22.5], [-40.6, 22.5], [-40.6, 50.2], [-26.4, 50.2]], 10.5, true, [[0.42, 4.25, 9.25, l - 0.42]]);
  // The hall of the bank behind smooth plaster, with a solid pier at the corner.
  const plaster = 0xe4ddcb, lobby = (a: number, b: number, c: number, d: number, n: number) => { w.view('hall', a, b, c, d, -0.28); for (const x of row(n, b - a)) w.box('trim', 0x2f3432, (a + b) / 2 + x - 0.05, (a + b) / 2 + x + 0.05, c, d, -0.28, -0.14, 'flr'); w.box('trim', 0x2f3432, a, b, c, c + 0.09, -0.28, -0.12, 'ft'); }, plate = (a: number) => { w.box('trim', 0x8e1f27, a, a + 2.8, 3.12, 3.72, 0.06, 0.24); w.flat('trim', 0, a + 0.05, a + 2.75, 3.15, 3.69, 0.25, 's-bank'); };
  l = w.on([-40.6, 22.5], [-56.5, 22.5]); flats(l, [1.5, 4.1, 6.7, 9.3, 11.9, 14.35].map((x, i): [number, number] => [x, i > 3 ? 0.68 : i % 2 ? 0.58 : 0.48]), [4.95], 7.33); w.wall('trim', stucco, 0, l, -1.5, 3.8, [[1.1, 4.4, 0.7, 3.1], [5.9, 7.2, 0.03, 2.7], [7.2, 9.6, 0.7, 2.7], [11.2, 14.8, 0.7, 3.05]], 0.35, 0.06); lobby(1.1, 4.4, 0.7, 3.1, 3); lobby(7.2, 9.6, 0.7, 2.7, 3); lobby(11.2, 14.8, 0.7, 3.05, 4); w.flat('trim', 0, 5.9, 7.2, 0.03, 2.7, -0.27, 'dark'); for (const x of [0, 5.2, 10.4]) w.box('trim', plaster, x, x + 0.5, -1.5, 3.8, 0.06, 0.18, 'flr');
  w.box('trim', plaster, l - 0.55, l + 0.18, -1.5, 3.8, -0.55, 0.18, 'fklr').box('trim', cream, 0, l + 0.24, 3.76, 3.93, -0.1, 0.24, 'flrtb'); w.awning(5.7, 9.8, 2.75, 3.5, 1.1, 0xa3242c); plate(11.6);
  l = w.on([-56.5, 22.5], [-56.5, 50.2]); flats(l, Array.from({ length: 9 }, (_, i): [number, number] => [1.9 + i * 3, i % 3 ? 0.5 : 0.68]), [4.95], 7.33); w.wall('trim', stucco, 0.5, 9, -1.5, 3.8, [[1.2, 7.8, 0.7, 3.05]], 0.35, 0.06); lobby(1.2, 7.8, 0.7, 3.05, 5); plate(1.4); w.box('trim', plaster, 8.6, 9.1, -1.5, 3.8, 0, 0.18, 'flr').box('trim', cream, 0, 9.2, 3.76, 3.93, 0, 0.24, 'frtb'); w.skin = 'laid'; w.wall('trim', sand, 9, l, -1.5, 3.8, [[12, 13.4, 1.4, 2.9], [16, 17.4, 1.4, 2.9], [20, 21.4, 1.4, 2.9]], 0.2); w.skin = ''; for (const x of [12, 16, 20]) w.sash([x, x + 1.4, 1.4, 2.9], 0.18, cream);
  crest([[-40.6, 22.5], [-56.5, 22.5], [-56.5, 50.2], [-40.6, 50.2]], 7.3, false, [[0.45, 5.4, 10.55, 15.5], [0.42, 6.4, 12.4, 18.4, 24.4]]); w.on([-40.6, 22.5], [-40.6, 21.5]); w.plate(cream, line(7.3), -0.004, 0);
  // Backs, the bare sides above the neighbours, and roofs.
  w.on([-56.5, 50.2], [-26.4, 50.2]); w.flat('trim', sand, 0, 15.9, -2, 7.9, 0, 'laid').flat('trim', sand, 15.9, 30.1, -2, 11.1, 0, 'laid'); w.on([-40.6, 22.5], [-40.6, 50.2]); w.flat('trim', cream, 0, 27.7, 6.9, 11.1); w.on([-26.4, 50.2], [-26.4, 22.5]); w.flat('trim', shade(sand, 0.95), 0, 27.7, 4, 11.1, 0, 'laid').flat('trim', shade(sand, 0.95), 26.4, 27.7, -2, 4, 0, 'laid'); w.lid(0x8b8781, [[-56.5, 22.5], [-40.6, 22.5], [-40.6, 50.2], [-56.5, 50.2]], 7.45).lid(0x8b8781, [[-40.6, 22.5], [-26.4, 22.5], [-26.4, 50.2], [-40.6, 50.2]], 10.65);
  for (const [x, z] of [[-36, 30], [-34.4, 30], [-32.8, 30]]) { w.on([x, z], [x + 1, z]); w.bar(0xc9c9c4, [0, 10.6, 0], [0, 13, 0], 0.05, 6).box('trim', 0xdededa, -0.13, 0.13, 13, 14.6, -0.1, 0.1, 'fklrt'); }
  // On the pavement: benches, tubs, bicycles in front of the bicycle shop.
  w.stand([-3.2, 21.95], 180).bench(0x7a5a3a); w.stand([-34, 21.9], 180).bench(0x7a5a3a); for (const [x, f] of [[-7.1, 0xd8542f], [-24.8, 0xe3b13a], [-43.4, 0xc8406a]] as P2[]) { w.stand([x, 21.7]); w.turn(0x7d4633, 0, 0, [[0.2, -0.2], [0.28, 0.42], [0.31, 0.44], [0.31, 0.5], [0.02, 0.48]], 9); w.bush(0, 0.68, 0, 0.36, 0.28, 0.36, 26, 0x54803a, 0.14, f, 0.4); }
  for (const [x, a, c] of [[-19.6, 84, 0xb23a2e], [-20.5, 92, 0x2f6d8c], [-21.4, 87, 0xd8b23a]]) w.stand([x, 21.9], a).bicycle(c);
  return w.done();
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
    if (!all.length) stays.forEach((stay, i) => { const dress = unlike(all.slice(-4).map((q) => q.dress).reverse(), crowd.cast, chill), act = new Act(hash(i, 41)); if (stay[3][0].startsWith('sit')) dress.kit &= ~(bit('pack') | bit('purse')); act.to(stay[3][0], hash(i, 42)); all.push({ stay, dress, act, next: 3 + 9 * hash(i, 43), look: 0, aim: 0 }); });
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
/** Two at a table that is turned by so many degrees. */
const pair = (x: number, z: number, turn: number): Stay[] => sides.map((s): Stay => { const a = (turn * pi) / 180; return [x + Math.cos(a) * 0.72 * s, z + Math.sin(a) * 0.72 * s, turn - s * 90, s > 0 ? ['sitTalk', 'sitCup'] : ['sitCup', 'sitTalk', 'sitText']]; });
/** A line at the box office. */
const LINE: Stay[] = [0, 1, 2, 3, 4].map((i): Stay => [266.5 - i * 0.78, 22.75 + (i % 2) * 0.12, i ? 90 : 180, i % 2 ? ['read', 'standL', 'pockets'] : ['standR', 'talk', 'standL']]);

/** What the map has where a model stands, and what nobody can ride through, both from the map into the frame of the model. */
const site = ({ mid, look }: { mid: P2; look: number }, clear: P2[], body: P2[][]) => { const { map } = new Work(mid, look, 1); return { ...degrees(...mid), look, spots: clear.map((p): [number, number, number] => [...map(p), 4]), body: body.map((r) => r.map(map)), fit: settle }; };
const around = (x0: number, x1: number, z0: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

export const WALLINGFORD: Landmark[] = [
  { name: 'Wallingford Center', ...site(CENTER, [[60, 65.8]], [SCHOOL, around(57, 64.4, 25.5, 29.7), around(39.8, 48, 59.4, 72.2), around(69.9, 72.8, 63.1, 69.2), around(63, LOWER, 51.4, 60.6), around(63, LOWER, 71.7, 80.6), around(37.4, 44.6, 50, 58.8), around(39.5, 40.9, 72.3, 73.7)]),
    build: school, move: (o, _t, night) => evening(o, night, 0.1, 6), visit: visitors(CENTER.mid, [...pair(40, 52.6, 20), ...pair(39.6, 56.2, 130), ...ring(56.6, 23.6, 2, 0.5), [62.6, 24.4, 200, ['read', 'standL', 'pockets']], ...ring(37.8, 63.4, 3), [42.9, 40.1, 270, ['sit', 'sitText']]]) },
  { name: 'Wallingford Sign', ...site(GROCERY, [[43.6, -37.6]], [[[13.1, -57.9], [67.6, -57.9], [67.6, -45.8], [74, -45.8], [74, -27.3], [58.9, -27.3], [58.9, -18.2], [17.6, -18.2], [13.1, -22.6]], around(17, 34.5, 2.1, 3.3), around(41, 55.6, 2.1, 3.3)]),
    build: grocery, near: 3000, move: (o, _t, night) => evening(o, night, 0.12, 5), visit: visitors(GROCERY.mid, [...ring(19.6, -14.4, 2, 0.5), [14.2, -18.4, 20, ['hip', 'standL', 'standR']], [36.6, -15.8, 190, ['read', 'pockets']]]) },
  { name: 'Guild 45th Theatre', ...site(GUILD, [[259.6, 40.8], [245, 34.8], [255.2, 53]], [[[251.2, 23.4], [268.1, 23.4], [268.1, 58.3], [256.1, 58.3], [256.1, 49], [251.2, 49]], [[227.4, 23.4], [240.2, 23.4], [240.2, 24.2], [246.4, 24.2], [246.4, 28.1], [249.6, 28.1], [249.6, 42.5], [240.2, 42.5], [240.2, 43.9], [227.4, 43.9]]]),
    build: movies, move: (o, t, night) => { evening(o, night, 0.1, 5); run(o, t); }, visit: visitors(GUILD.mid, [...LINE, ...ring(257.6, 22.7, 2, 0.42), [244.2, 26.4, 300, ['talk', 'drink', 'standL'], 0.45], [242.9, 26.1, 120, ['drink', 'standR', 'talk'], 0.45], [241.6, 26.6, 10, ['standL', 'drink'], 0.45]]) },
  { name: 'Wallingford Corner', ...site(BLOCK, [[3.6, 37.4], [-15.9, 36.2], [-41.4, 37.6], [-36.4, 38.4], [-42.6, 38]], [[[-56.5, 22.5], [-17.5, 22.5], [-17.5, 22.1], [-5.4, 22.1], [-5.4, 22.5], [11.9, 22.5], [12.7, 24.1], [12.7, 52.2], [-5.4, 52.2], [-5.4, 50.2], [-56.5, 50.2]]]),
    build: corner, move: (o, _t, night) => evening(o, night, 0.1, 5), visit: visitors(BLOCK.mid, [[-3.5, 21.95, 0, ['sit', 'sitCup']], [-2.8, 21.95, 0, ['sitTalk', 'sitText']], ...ring(-14.4, 20.9 + 0.4, 2, 0.45), [13.9, 27.6, 260, ['read', 'standR']]]) },
];
