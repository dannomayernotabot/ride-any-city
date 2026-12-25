import * as THREE from 'three';
import { Act, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import { bit } from '../../scene/wear';
import { hash } from '../../shared/geo';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { flood, group, made, type Made, ngon, type P2, type P3, rect } from '../kit';

// Chinatown–International District: the Panama Hotel, the East Kong Yick Building with the Wing Luke Museum, the Eastern Hotel,
// the big market with its blue roofs, and the lamp posts and lanterns of King Street. The gate and the pavilion are in pioneer.ts.
// Outlines from OpenStreetMap; windows, shops and colours measured on pictures by Joe Mabel and others on Wikimedia Commons.

const pi = Math.PI, tau = pi * 2, rad = pi / 180, sides = [-1, 1], { sin, cos } = Math;
/** The same number for the same place, between 0 and 1. */
const luck = (a: number, b = 0) => { const s = sin(a * 127.1 + b * 311.7) * 43758.5; return s - Math.floor(s); };
/** Heights between known points (x, y), for pavements that climb. */
const along = (line: P2[]) => (x: number) => { let i = 1; while (i < line.length - 1 && line[i][0] < x) i++; const [a, b] = line[i - 1], [c, d] = line[i]; return b + ((d - b) * (x - a)) / (c - a); };
/** An opening in a wall: x from, x to, y from, y to, and how much of that is a round top. */
type Hole = [x0: number, x1: number, y0: number, y1: number, rise?: number];

// ---- One small picture holds every sign, lamp and shop window, so that all that shines is one draw per house. ----

const SIZE = 1024;
/** Plain colours of light. */
const LIT = { warm: 0, white: 1, red: 2, gold: 3, green: 4, dim: 5, ink: 6 } as const;
const SHADES = ['#ffcf8a', '#ffe6bd', '#9c0a06', '#f0a030', '#3fd98c', '#35261a', '#161413'];
/** What the picture of a shop shows: metres across, and metres up from the sill. How many there are. */
const ROOM: P2 = [3.7, 2], SHOPS = 6;
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
/** A piece of a picture: left, bottom, right, top. */
type Cut = [number, number, number, number];
const cells = new Map<string, Cut>();
let sheet: THREE.MeshStandardMaterial | undefined;
/** Where a picture is on the sheet. Any of the models may be the first to ask, and then it is drawn. */
const cell = (name: string): Cut => { shining(); return cells.get(name)!; };
/** The strokes of old neon letters, ten high, and how wide each is. */
const TUBES: Record<string, [string, number]> = {
  P: ['M0 10V0H2.4Q5 0 5 2.7Q5 5.4 2.4 5.4H1.4', 5], A: ['M0 10V0H2.4Q5 0 5 3.4V10M0 5.6H5', 5], N: ['M0 10V0H2.4Q5 0 5 3.4V10', 5], M: ['M0 10V0H5Q7.6 0 7.6 3.4V10M3.8 0V10', 7.6],
  H: ['M0 0V10M5.2 0V10M0 4.8H5.2', 5.2], O: ['M3 0Q6 0 6 5Q6 10 3 10Q0 10 0 5Q0 0 3 0Z', 6], T: ['M0 0H6M3 0V10', 6], E: ['M4.8 0H0V10H4.8M0 4.8H4', 4.8], L: ['M0 0V10H4.8', 4.8],
};
function shining(): THREE.MeshStandardMaterial {
  if (sheet) return sheet;
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!; canvas.width = canvas.height = SIZE;
  let x = 0, y = 34, tall = 0;
  const put = (name: string, w: number, h: number, draw: Draw) => {
    if (x + w > SIZE) { x = 0; y += tall + 2; tall = 0; }
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(g, w, h); g.restore();
    cells.set(name, [(x + 1) / SIZE, 1 - (y + h - 1) / SIZE, (x + w - 1) / SIZE, 1 - (y + 1) / SIZE]); x += w + 2; tall = Math.max(tall, h);
  };
  const say = (lines: string[], ink: string, font: string, back?: string): Draw => (c, w, h) => {
    if (back) { c.fillStyle = back; c.fillRect(0, 0, w, h); }
    const step = h / lines.length; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = ink; c.font = font.replace('#', String(Math.round(step * 0.76)));
    lines.forEach((l, i) => c.fillText(l, w / 2, (i + 0.55) * step, w * 0.95));
  };
  SHADES.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 64, 0, 64, 32); });
  // Neon: a glass tube runs around the edge of every letter, and the tin inside it stays darker.
  const neon = (text: string, halo: string, tube: string, tin: string): Draw => (c, w, h) => {
    const wide = [...text].reduce((a, ch) => a + TUBES[ch][1] + 3.6, -3.6) + 3.2; c.scale(w / wide, h / 13.4); c.translate(1.6, 1.7); c.lineJoin = 'round'; c.lineCap = 'square';
    for (const ch of text) { const p = new Path2D(TUBES[ch][0]); for (const [col, l] of [[halo, 3.1], [tube, 2.5], [tin, 1.15]] as [string, number][]) { c.strokeStyle = col; c.lineWidth = l; c.stroke(p); } c.translate(TUBES[ch][1] + 3.6, 0); }
  };
  put('panama', 400, 100, neon('PANAMA', '#0c4a2a', '#2cf06c', '#17633d')); put('hotel', 460, 118, neon('HOTEL', '#5e0d06', '#ff3f1d', '#8c2412'));
  // Paper and gold, brightest where the lamp hangs, with ribs all around.
  put('lantern', 128, 128, (c, w, h) => {
    const f = c.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#650604'); f.addColorStop(0.5, '#b8140a'); f.addColorStop(1, '#650604'); c.fillStyle = f; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(70,2,2,.55)'; for (let k = 0; k < 8; k++) c.fillRect(k * 16, 0, 2.5, h);
    c.fillStyle = '#ffc64a'; c.fillRect(0, 0, w, 7); c.fillRect(0, h - 7, w, 7); c.font = 'bold 58px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('福', w / 2, h * 0.53);
  });
  put('museum', 620, 58, say(['WING LUKE MUSEUM'], '#fbeecb', 'bold #px Georgia, serif'));
  put('tea', 256, 118, (c, w, h) => {
    // Gold with a dark edge, so that it can be read in front of the bright room.
    const ink = (text: string, x: number, y: number, col: string, wide?: number) => { c.lineJoin = 'round'; c.lineWidth = 9; c.strokeStyle = '#2a120a'; c.strokeText(text, x, y, wide); c.fillStyle = col; c.fillText(text, x, y, wide); }; c.textAlign = 'center';
    [...'Panama'].forEach((ch, i) => { const a = (i - 2.5) * 0.17; c.save(); c.translate(w / 2 + sin(a) * 230, 262 - cos(a) * 214); c.rotate(a); c.font = 'bold 54px Georgia, serif'; ink(ch, 0, 0, '#f0bd4e'); c.restore(); });
    c.font = 'bold 30px Georgia, serif'; ink('HOTEL', w / 2, 80, '#e05a30'); c.font = 'bold 27px Georgia, serif'; ink('TEA & COFFEE', w / 2, h - 8, '#fbeecb', w * 0.88);
  });
  put('board', 96, 150, say(['PANAMA', 'HOTEL', 'TEA &', 'COFFEE', 'OPEN'], '#f3e2b8', 'bold #px Georgia, serif', '#7a3f14'));
  put('eastern', 46, 150, (c, w, h) => { c.fillStyle = '#2b2f33'; c.fillRect(0, 0, w, h); c.fillStyle = '#efece2'; c.font = 'bold 20px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; [...'EASTERN'].forEach((ch, i) => c.fillText(ch, w / 2, 15 + i * 20)); });
  put('market', 620, 92, (c, w, h) => { c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 108px Arial, sans-serif'; c.fillStyle = '#b3060e'; c.fillText('UWAJIMAYA', w / 2, h * 0.55, w * 0.97); });
  put('kanji', 330, 80, say(['宇 和 島 屋'], '#ffd23c', 'bold #px sans-serif', '#a8080e'));
  // Rooms upstairs behind curtains and blinds.
  const curtains = (cloth: string, fold: string, light: string, gap: number): Draw => (c, w, h) => { c.fillStyle = cloth; c.fillRect(0, 0, w, h); c.fillStyle = fold; for (let k = 0; k < 7; k++) c.fillRect(k * 8 + 2, 0, 3, h); c.fillStyle = light; c.fillRect(w * (0.5 - gap / 2), 5, w * gap, h); };
  put('room0', 56, 90, curtains('#a8794a', '#6f4a2c', '#d6a869', 0.28));

  // What one sees through a shop window. Nobody stands in there: real people stand in front of it. Every room is dark under its ceiling, so that a tall pane can go on with the picture of the ceiling.
  const pick = (l: string[], a: number, b: number) => l[Math.floor(luck(a, b) * l.length)], TOP = '#2a1f16';
  const glowing = (c: CanvasRenderingContext2D, u: number, v: number, r: number, core: string) => { const f = c.createRadialGradient(u, v, 1, u, v, r); f.addColorStop(0, core); f.addColorStop(0.25, 'rgba(255,214,140,.6)'); f.addColorStop(1, 'rgba(255,190,100,0)'); c.fillStyle = f; c.fillRect(u - r, v - r, r * 2, r * 2); };
  const room = (name: string, wall: string, floor: string, more: Draw) => put(name, 336, 180, (c, w, h) => {
    const f = c.createLinearGradient(0, 0, 0, h); f.addColorStop(0, TOP); f.addColorStop(0.16, wall); f.addColorStop(0.62, wall); f.addColorStop(1, floor); c.fillStyle = f; c.fillRect(0, 0, w, h); more(c, w, h);
    const s = c.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(16,9,4,.6)'); s.addColorStop(0.22, 'rgba(16,9,4,0)'); s.addColorStop(0.8, 'rgba(16,9,4,0)'); s.addColorStop(1, 'rgba(16,9,4,.5)'); c.fillStyle = s; c.fillRect(0, 0, w, h);
  });
  const bits = (c: CanvasRenderingContext2D, list: [string, number, number, number, number][]) => { for (const [col, u, v, l, t] of list) { c.fillStyle = col; c.fillRect(u, v, l, t); } };
  // A tea house: old pictures, a shelf of jars, a counter with a machine for coffee, chairs.
  room('shop0', '#8d6434', '#2c1c0f', (c, w, h) => {
    for (let k = 0; k < 6; k++) bits(c, [['#23170e', 18 + k * 54, 42, 36, 29], ['#cbb891', 22 + k * 54, 46, 28, 21], ['#8c7c62', 26 + k * 54, 56, 20, 9]]);
    bits(c, [['#4a2c17', 0, 98, w, 4]]); for (let k = 0; k < 26; k++) { const t = 9 + 6 * luck(k, 2); bits(c, [[pick(['#c9c3a8', '#7d5a33', '#a83c28', '#5f7a4b', '#d8b25a'], k, 1), 4 + k * 13, 98 - t, 9, t], ['#2b1c10', 6 + k * 13, 96 - t, 5, 2]]); }
    bits(c, [['#d2bb92', 0, 122, w, 5], ['#5c351c', 0, 127, w, h], ['#9aa0a2', 212, 98, 50, 25], ['#50565a', 217, 108, 40, 12], ['#efe6d2', 120, 114, 22, 8]]); for (let k = 0; k < 11; k++) bits(c, [['#48280f', k * 32, 131, 2, h]]);
    for (const u of [26, 88, 290]) { c.strokeStyle = '#1d2a28'; c.lineWidth = 4; c.beginPath(); c.moveTo(u, h); c.lineTo(u, 142); c.quadraticCurveTo(u + 15, 132, u + 30, 142); c.lineTo(u + 30, h); c.moveTo(u, 162); c.lineTo(u + 30, 162); c.stroke(); }
    for (let k = 0; k < 4; k++) { bits(c, [['#2a1c12', 41 + k * 84, 0, 2, 16]]); glowing(c, 42 + k * 84, 24, 34, '#fff8e0'); }
  });
  // A grocer: shelves at the back, fruit in slanting boxes, and price cards.
  room('shop1', '#a39a78', '#33291c', (c, w) => {
    for (const v of [66, 92]) { for (let u = 4, k = 0; u < w; k++) { const l = 7 + 8 * luck(k, v); bits(c, [[pick(['#7c8f6a', '#b4543c', '#c9a75a', '#6a7f93', '#ddd3bb'], k, v), u, v - 16, l, 16]]); u += l + 1.5; } bits(c, [['#5a4a35', 0, v, w, 3]]); }
    for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) {
      const u = 1 + k * 56, v = 110 + r * 37, col = pick(['#d9822b', '#c23327', '#7da23a', '#e4c33c', '#5c8a34', '#d8c9a0', '#b8452f'], k, r); bits(c, [['#6a4a2c', u, v, 54, 34], ['#8a6540', u, v + 29, 54, 5]]);
      for (let q = 0; q < 24; q++) { const a = u + 6 + (q % 8) * 6.1 + (q % 3), b = v + 5 + Math.floor(q / 8) * 8.5; c.fillStyle = col; c.beginPath(); c.arc(a, b, 4.6, 0, 7); c.fill(); c.fillStyle = 'rgba(255,245,215,.35)'; c.beginPath(); c.arc(a - 1.2, b - 1.5, 1.5, 0, 7); c.fill(); }
      bits(c, [['#f5efdc', u + 19, v - 9, 17, 11], ['#a8322a', u + 22, v - 5, 11, 2]]);
    }
    for (let k = 0; k < 3; k++) { bits(c, [['#f4f1e4', 22 + k * 112, 15, 70, 5]]); glowing(c, 57 + k * 112, 18, 42, 'rgba(255,250,230,.8)'); }
  });
  // A dining room: red lanterns, scrolls, tables with cloths, tea and bowls.
  room('shop2', '#8f3a22', '#2b120c', (c, w, h) => {
    bits(c, [['#d9a441', 0, 46, w, 2], ['#5d1f14', 0, 104, w, 20], ['#d9a441', 0, 102, w, 2]]); for (const u of [54, 160, 268]) bits(c, [['#e9dcc0', u, 54, 24, 42], ['#6b5a45', u + 9, 60, 5, 26], ['#3a1b12', u - 3, 52, 30, 3], ['#3a1b12', u - 3, 95, 30, 3]]);
    for (let k = 0; k < 3; k++) {
      const u = 56 + k * 112; for (const s of sides) bits(c, [['#3b1d11', u + s * 48 - 8, 112, 16, 60], ['#56301c', u + s * 48 - 5, 117, 10, 18]]); bits(c, [['#efe7d3', u - 38, 136, 76, 14], ['#cfc2a4', u - 38, 150, 76, h]]);
      c.fillStyle = '#f9f5ea'; for (const [a, r] of [[-24, 7], [22, 7], [6, 5]]) { c.beginPath(); c.arc(u + a, 129, r, 0, pi); c.fill(); } c.fillStyle = '#5b7f86'; c.beginPath(); c.arc(u - 6, 129, 7, 0, 7); c.fill(); bits(c, [['#5b7f86', u, 126, 8, 2.5]]);
    }
    for (let k = 0; k < 5; k++) { const u = 34 + k * 67; c.fillStyle = '#c8261a'; c.beginPath(); c.ellipse(u, 26, 14, 11, 0, 0, 7); c.fill(); glowing(c, u, 26, 30, '#ffc27a'); }
  });
  // Shelves: tins, sacks and bright packets.
  room('shop3', '#8b7a55', '#2c2318', (c, w) => {
    for (let r = 0; r < 4; r++) { const b = 66 + r * 36; for (let u = 2, k = 0; u < w; k++) { const l = 9 + 13 * luck(k, r), t = 14 + 12 * luck(k + 5, r); bits(c, [[pick(['#b8443a', '#d9b45a', '#e6dcc4', '#4b7f68', '#5b7d9c', '#c9814a', '#7d3b4c'], k, r + 3), u, b - t, l - 1.5, t], ['rgba(255,250,235,.6)', u + 2, b - t * 0.62, l - 5.5, t * 0.22]]); u += l; } bits(c, [['#4b3826', 0, b, w, 4], ['rgba(0,0,0,.3)', 0, b + 4, w, 4]]); }
    for (let k = 0; k < 4; k++) glowing(c, 42 + k * 84, 16, 36, '#fff2d2');
  });
  // Herbs and teas: a wall of small drawers with brass knobs, big glasses on the counter, a scale.
  room('shop4', '#7a4f2b', '#24160c', (c, w, h) => {
    for (let r = 0; r < 5; r++) for (let k = 0; k < 14; k++) bits(c, [[pick(['#8d5a30', '#99663a', '#834f28'], k, r), 1 + k * 24, 36 + r * 15, 22, 13], ['#e0bd6a', 11 + k * 24, 41 + r * 15, 3, 3], ['#e9dfc6', 6 + k * 24, 46 + r * 15, 12, 2]]);
    bits(c, [['#caa673', 0, 134, w, 5], ['#4a2a15', 0, 139, w, h]]); for (let k = 0; k < 9; k++) { const u = 10 + k * 37; if (k === 5) continue; bits(c, [['rgba(214,226,214,.55)', u, 108, 22, 26], [pick(['#b5813c', '#7c8a45', '#a5492b', '#d8c79a'], k, 9), u + 2, 116, 18, 17], ['#3b2415', u + 2, 104, 18, 5]]); }
    bits(c, [['#d9b354', 205, 110, 2, 24], ['#d9b354', 190, 111, 32, 2], ['#d9b354', 186, 121, 12, 2], ['#d9b354', 214, 121, 12, 2]]); for (let k = 0; k < 8; k++) bits(c, [['#603819', 6 + k * 43, 145, 36, h - 150]]);
    for (let k = 0; k < 3; k++) { c.fillStyle = '#c8261a'; c.beginPath(); c.ellipse(58 + k * 112, 20, 12, 10, 0, 0, 7); c.fill(); glowing(c, 58 + k * 112, 20, 32, '#ffd9a0'); }
  });
  // A bakery: boards with the menu, buns behind glass.
  room('shop5', '#c3ab80', '#3a2a1a', (c, w, h) => {
    for (let k = 0; k < 4; k++) { bits(c, [['#23201c', 10 + k * 82, 36, 70, 40]]); for (let r = 0; r < 4; r++) bits(c, [[r ? '#cfc6ae' : '#e2b85c', 16 + k * 82, 42 + r * 8, 24 + 30 * luck(k, r), 2.5]]); }
    bits(c, [['#efe6d0', 0, 96, w, 5], ['#e9d5a6', 0, 101, w, 48], ['#6e4a2c', 0, 149, w, h]]);
    for (let r = 0; r < 2; r++) { for (let k = 0; k < 21; k++) { if (luck(k, r) < 0.12) continue; c.fillStyle = pick(['#c98a3c', '#b8742c', '#e0b064', '#8a4f22', '#e8d3a0', '#9fb06a'], Math.floor(k / 4), r + 7); c.beginPath(); c.ellipse(9 + k * 16, 121 + r * 24, 7.4, 5.6, 0, pi, 0); c.fill(); } bits(c, [['#f8f4e8', 0, 121 + r * 24, w, 2.5]]); }
    for (let k = 0; k < 5; k++) bits(c, [['#9a9a92', k * 84, 96, 2, 54]]); for (let k = 0; k < 4; k++) { bits(c, [['#2a1c12', 41 + k * 84, 0, 2, 12]]); glowing(c, 42 + k * 84, 18, 34, '#fff4d8'); }
  });
  // The hall of the museum: a wall of pale wood, a dark board, white walls, a long desk and one thing under glass.
  room('hall', '#e6dfd0', '#4a4038', (c, w, h) => {
    bits(c, [['#c98f43', 96, 16, 170, 112]]); for (const u of [138, 181, 224]) bits(c, [['#a9742f', u, 16, 1.5, 112]]); bits(c, [['#26282b', 122, 34, 122, 36]]); for (let k = 0; k < 4; k++) for (let r = 0; r < 4; r++) bits(c, [[r ? '#b9b6aa' : '#f1ead6', 128 + k * 29, 39 + r * 7, 12 + 10 * luck(k, r), 2]]);
    bits(c, [['#b0752f', 288, 40, 34, 88], ['#c98f43', 291, 44, 28, 84], ['#3a322b', 0, 128, w, h], ['#26221f', 96, 112, 176, 6], ['#8a8471', 100, 118, 168, 34], ['#f2ead4', 96, 112, 5, 42], ['#fbf8ef', 22, 116, 40, 44], ['rgba(190,214,214,.8)', 24, 92, 36, 24], ['#a4342a', 36, 102, 12, 14]]);
    for (let k = 0; k < 9; k++) bits(c, [[k % 2 ? '#7d7764' : '#969079', 102 + k * 18.4, 120, 17, 31]]); for (let k = 0; k < 4; k++) glowing(c, 42 + k * 84, 12, 40, '#fffaf0');
  });
  // And what is above that in a tall window: beams in the dark, and lamps that hang from them.
  put('above', 336, 180, (c, w, h) => {
    const f = c.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#0f0b08'); f.addColorStop(1, TOP); c.fillStyle = f; c.fillRect(0, 0, w, h); for (let k = 0; k < 5; k++) bits(c, [['#1a130d', 0, 12 + k * 34, w, 7]]);
    for (let k = 0; k < 3; k++) { const u = 48 + k * 118, v = h - [58, 44, 66][k]; bits(c, [['#0a0705', u - 1, 0, 2, v - 14]]); glowing(c, u, v + 5, 24, '#ffe7b8'); c.fillStyle = '#5a4830'; c.beginPath(); c.moveTo(u - 14, v); c.lineTo(u - 4, v - 15); c.lineTo(u + 4, v - 15); c.lineTo(u + 14, v); c.fill(); }
  });
  put('room1', 56, 90, (c, w, h) => { c.fillStyle = '#7b5c3c'; c.fillRect(0, 0, w, h); c.fillStyle = '#c9ad83'; for (let k = 0; k < 11; k++) c.fillRect(0, k * 5, w, 3.6); });
  put('room2', 56, 90, curtains('#b9a98c', '#8f7f66', '#e8c48a', 0.42));
  put('room3', 56, 90, (c, w, h) => { const f = c.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#c79a62'); f.addColorStop(1, '#6b4526'); c.fillStyle = f; c.fillRect(0, 0, w, h); c.fillStyle = '#3f2a1a'; c.fillRect(6, 58, 26, 32); c.fillStyle = '#e8d6ae'; c.fillRect(36, 22, 14, 18); glowing(c, 18, 40, 18, '#fff0cc'); });
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return (sheet = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.3, alphaTest: 0.45, roughness: 0.45, side: THREE.DoubleSide }));
}

// ---- Walls, frames and mouldings, gathered into one mesh per material. ----

const area = (p: P2[]) => p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * y; }, 0);
/** The curve over a round opening, from its left foot to its right one. */
const bow = ([a, b, , d, r = 0]: Hole, n = r < 0.3 ? 4 : 8): P2[] => Array.from({ length: n + 1 }, (_, i) => { const t = pi * (1 - i / n); return [(a + b) / 2 + (cos(t) * (b - a)) / 2, d - r + sin(t) * r]; });

const tones = new Map<number, P3>();
/** A colour as the light works with it, worked out once. */
const tone = (col: number): P3 => { let t = tones.get(col); if (!t) { const { r, g, b } = new THREE.Color(col); tones.set(col, (t = [r, g, b])); } return t; };

/** Flat faces in one list. at() sets a frame of its own, so that the same lines draw every side of a house: outwards is -z, and seen from the street +x is on the left. */
class Work {
  p: number[] = []; q: number[] = [];
  /** Normals of round things, written over the flat ones: the place in the list, x, y, z. */
  private bent: number[] = [];
  private x = 0; private y = 0; private z = 0; private u = 1; private v = 0;
  /** A lit list takes a number from LIT in place of a colour. */
  constructor(private lit = false) {}
  at(x = 0, z = 0, turn = 0, y = 0) { this.x = x; this.y = y; this.z = z; this.u = cos(turn); this.v = sin(turn); return this; }
  private put(p: P3) { this.p.push(this.x + p[0] * this.u - p[2] * this.v, this.y + p[1], this.z + p[0] * this.v + p[2] * this.u); }
  face(col: number, a: P3, b: P3, c: P3, d?: P3) {
    for (const p of d ? [a, b, c, a, c, d] : [a, b, c]) {
      this.put(p);
      if (this.lit) this.q.push((col * 64 + 32) / SIZE, 1 - 16 / SIZE); else this.q.push(...tone(col));
    }
  }
  /** An upright piece of wall at depth z. */
  flat(col: number, x0: number, x1: number, y0: number, y1: number, z: number) { this.face(col, [x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z]); }
  level(col: number, x0: number, x1: number, z0: number, z1: number, y: number) { this.face(col, [x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]); }
  /** An upright piece along z. */
  cheek(col: number, x: number, y0: number, y1: number, z0: number, z1: number) { this.face(col, [x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]); }
  /** A block, its front at z0. The side towards the wall is left out unless `back`. */
  slab(col: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, back = false) {
    this.flat(col, x0, x1, y0, y1, z0); this.level(col, x0, x1, z0, z1, y1); this.level(col, x0, x1, z0, z1, y0); this.cheek(col, x0, y0, y1, z0, z1); this.cheek(col, x1, y0, y1, z0, z1);
    if (back) this.flat(col, x0, x1, y0, y1, z1);
  }
  /** An upright shape (x, y) at depth z. */
  shape(col: number, ring: P2[], z: number) { for (const t of THREE.ShapeUtils.triangulateShape(ring.map(([x, y]) => new THREE.Vector2(x, y)), [])) { const [a, b, c] = (area(t.map((k) => ring[k])) > 0 ? t.reverse() : t).map((k): P3 => [ring[k][0], ring[k][1], z]); this.face(col, a, b, c); } }
  /** A beam with n sides that may end thinner than it begins. */
  tube(col: number, a: P3, b: P3, r: number, s = r, n = 4) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(...(Math.abs(d.y) > 0.9 ? [1, 0, 0] : [0, 1, 0])).cross(d).normalize(), v = d.clone().cross(u);
    const at = (p: P3, i: number, k: number): P3 => { const c = cos(((i + 0.5) / n) * tau) * k, e = sin(((i + 0.5) / n) * tau) * k; return [p[0] + u.x * c + v.x * e, p[1] + u.y * c + v.y * e, p[2] + u.z * c + v.z * e]; };
    for (let i = 0; i < n; i++) if (s) this.face(col, at(a, i, r), at(a, i + 1, r), at(b, i + 1, s), at(b, i, s)); else this.face(col, at(a, i, r), at(a, i + 1, r), b);
  }
  /** A round body: pairs of radius and height, from the bottom up. */
  turned(col: number, x: number, z: number, line: P2[], n = 10) {
    for (let k = 1; k < line.length; k++) for (let i = 0; i < n; i++) {
      const at = ([r, y]: P2, j: number): P3 => [x + cos((j / n) * tau) * r, y, z + sin((j / n) * tau) * r], [a, b] = [line[k - 1], line[k]];
      if (b[0] < 1e-3) this.face(col, at(a, i), at(b, i), at(a, i + 1)); else if (a[0] < 1e-3) this.face(col, at(a, i), at(b, i), at(b, i + 1)); else this.face(col, at(a, i), at(b, i), at(b, i + 1), at(a, i + 1));
    }
  }
  /** A wall with openings, their sides `deep` metres thick. */
  wall(col: number, x0: number, x1: number, y0: number, y1: number, holes: Hole[], deep: number, side = col) {
    const ys = [...new Set([y0, y1, ...holes.flatMap((h) => [h[2], h[3]])])].filter((y) => y >= y0 && y <= y1).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i++) {
      const m = (ys[i] + ys[i - 1]) / 2; let x = x0;
      for (const h of holes.filter((o) => o[2] < m && o[3] > m).sort((a, b) => a[0] - b[0])) { if (h[0] > x) this.flat(col, x, h[0], ys[i - 1], ys[i], 0); x = h[1]; }
      if (x1 > x) this.flat(col, x, x1, ys[i - 1], ys[i], 0);
    }
    for (const h of holes) {
      const [a, b, c, d, r = 0] = h; this.level(side, a, b, 0, deep, c); this.cheek(side, a, c, d - r, 0, deep); this.cheek(side, b, c, d - r, 0, deep);
      if (!r) { this.level(side, a, b, 0, deep, d); continue; }
      bow(h).forEach(([x, y], i, l) => { if (!i) return; const [u, v] = l[i - 1]; this.face(col, [u, v, 0], [u, d, 0], [x, d, 0], [x, y, 0]); this.face(side, [u, v, 0], [x, y, 0], [x, y, deep], [u, v, deep]); });
    }
  }
  /** Half of a round tile between its two long edges, each from the lower to the upper end, and where these look. Bright at its lip, dark where the next one covers it. */
  half([lip, end]: P2, [a, d]: [P3, P3], [b, c]: [P3, P3], left: P3, right: P3) {
    for (const [p, col, [x, y, z]] of [[a, lip, left], [d, end, left], [c, end, right], [a, lip, left], [c, end, right], [b, lip, right]] as [P3, number, P3][]) { this.bent.push(this.p.length, x * this.u - z * this.v, y, x * this.v + z * this.u); this.put(p); this.q.push(...tone(col)); }
  }
  /** A picture from the sheet, or a piece of it, between four corners: lower left, lower right, upper right, upper left. */
  picture(name: string, at: [P3, P3, P3, P3], cut: Cut = [0, 0, 1, 1]) { const [l, b, r, t] = cell(name), [x, y, w, h] = cut.map((v, i) => (i % 2 ? b + (t - b) * v : l + (r - l) * v)), uv = [[x, y], [w, y], [w, h], [x, h]]; for (const k of [0, 1, 2, 0, 2, 3]) { this.put(at[k]); this.q.push(...uv[k]); } }
  /** The same, upright and read from the front. */
  sign(name: string, x0: number, x1: number, y0: number, y1: number, z: number, cut?: Cut) { this.picture(name, [[x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z]], cut); }
  /** A look into a room in its true size: as much of its picture as fits into the pane, and above that the ceiling. part: which piece it is of a row of panes, so that the room goes on from one to the next. */
  view(name: string, x0: number, x1: number, y0: number, y1: number, z: number, part = 0) {
    const w = Math.min(1, (x1 - x0) / ROOM[0]), a = Math.min(1 - w, part * w), turned = luck(x0 - part * (x1 - x0), z) > 0.5, mid = Math.min(y1, y0 + ROOM[1]), cut = (h: number): Cut => turned ? [a + w, 0, a, Math.min(1, h / ROOM[1])] : [1 - a - w, 0, 1 - a, Math.min(1, h / ROOM[1])];
    this.sign(name, x0, x1, y0, mid, z, cut(mid - y0)); if (y1 > mid + 0.02) this.sign('above', x0, x1, mid, y1, z, cut(y1 - mid));
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute(this.lit ? 'uv' : 'color', new THREE.Float32BufferAttribute(this.q, this.lit ? 2 : 3)); g.computeVertexNormals(); const n = g.attributes.normal.array, b = this.bent; for (let i = 0; i < b.length; i += 4) for (let k = 0; k < 3; k++) n[b[i] + k] = b[i + 1 + k]; return g; }
  mesh(what: Made | 'glow'): THREE.Mesh {
    if (what === 'glow') { const o = new THREE.Mesh(this.geometry(), shining()); o.receiveShadow = true; return o; }
    if (what !== 'glass') return made([this.geometry()], what);
    // The kit lights glass at night by the metre, across frames. Kept small and enlarged again it stays dark, and only the rooms drawn here have light.
    const o = made([this.geometry().scale(0.01, 0.01, 0.01).translate(1.5, 1.85, 1.5)], what); o.scale.setScalar(100); o.position.set(-150, -185, -150); return o;
  }
}
/** The four lists of a house: its walls, everything painted, glass, and what shines. */
class House {
  wall = new Work(); trim = new Work(); glass = new Work(); glow = new Work(true);
  constructor() { shining(); }
  at(x = 0, z = 0, turn = 0) { for (const w of [this.wall, this.trim, this.glass, this.glow]) w.at(x, z, turn); return this; }
  done(wall: Made, trim: Made = 'paint') { return group(this.wall.mesh(wall), this.trim.mesh(trim), this.glass.mesh('glass'), this.glow.mesh('glow')); }
}

/** A sash window in its opening. Behind some of them somebody is at home. */
function sash(k: House, [a, b, c, top, r = 0]: Hole, col: number, deep = 0.22) {
  const d = top - r, w = 0.065, z = deep - 0.05, m = (c + d) / 2, id = luck(a * 3.7 + c, top + deep);
  if (id > 0.68) k.glow.sign(`room${Math.floor((id - 0.68) * 12.4)}`, a, b, c, d, deep); else k.glass.flat(0x5b6b70, a, b, c, d, deep);
  for (const [x0, x1, y0, y1] of [[a, a + w, c, d], [b - w, b, c, d], [a, b, d - w, d], [a, b, c, c + w * 1.3], [a, b, m - 0.035, m + 0.035]]) k.trim.flat(col, x0, x1, y0, y1, z);
  if (id > 0.3 && id < 0.68) k.trim.flat(0xb9b2a0, a + w, b - w, d - (d - c) * (0.15 + 0.5 * luck(id * 9, 3)), d - w, deep - 0.015);
}
/** What fills the front of a shop: a low wall, big panes, a beam, and a row of small panes above. door: where one goes in, x from and to. */
function shopfront(k: House, [a, b, c, d]: Hole, o: { col: number; beam: number; bars: number; door?: P2; deep?: number; low?: number; cross?: number; pic: number; same?: boolean }) {
  const { col, beam, bars, door, deep = 0.35, low = 0.6, cross = 0 } = o, z = deep - 0.08, t = k.trim, panes: P2[] = door ? [[a, door[0]], [door[1], b]] : [[a, b]];
  let n = o.pic;
  t.flat(0x8f8b83, a, b, c - 0.7, c + 0.03, -0.025); t.level(0x9d9990, a, b, -0.025, deep, c + 0.03);
  for (const [x0, x1] of panes) {
    if (x1 - x0 < 0.15) continue;
    t.slab(col, x0, x1, c, c + low, z - 0.06, deep); t.flat(col, x0 + 0.15, x1 - 0.15, c + 0.12, c + low - 0.12, z - 0.075);
    const m = Math.max(1, Math.round((x1 - x0) / 2)), fit = Math.max(1, Math.floor((ROOM[0] * m) / (x1 - x0) + 0.05));
    for (let i = 0; i < m; i++) { const u = x0 + ((x1 - x0) * i) / m, v = x0 + ((x1 - x0) * (i + 1)) / m; if (i && !(i % fit) && !o.same) n++; k.glow.view(`shop${n % SHOPS}`, u, v, c + low, beam - 0.1, deep, i % fit); if (i) t.slab(col, u - 0.045, u + 0.045, c + low, beam, z, deep); } if (!o.same) n++;
  }
  if (door) {
    const [x0, x1] = door, w = 0.11, in_ = deep + 0.95, h = beam - 0.1; k.glow.level(LIT.dim, x0, x1, deep, in_, h); t.level(0x7b756b, x0, x1, deep - 0.05, in_, c + 0.035);
    const sill = c + low, mid = Math.min(h, sill + ROOM[1]);
    for (const [i, x] of door.entries()) { const side = (name: string, y0: number, y1: number) => k.glow.picture(name, [[x, y0, deep], [x, y0, in_], [x, y1, in_], [x, y1, deep]], [0.1 + i * 0.5, 0, 0.36 + i * 0.5, Math.min(1, (y1 - y0) / ROOM[1])]); side(`shop${(o.pic + i) % SHOPS}`, sill, mid); if (h > mid + 0.02) side('above', mid, h); t.cheek(col, x, c, sill, deep, in_); t.slab(col, x - 0.05, x + 0.05, c, h, z, deep); }
    t.flat(col, x0, x1, c, c + 0.5, in_ - 0.01); k.glow.view(`shop${o.pic % SHOPS}`, x0, x1, c + 0.5, h, in_); const m = (x0 + x1) / 2, dh = Math.min(h, c + 2.25);
    for (const [u, v] of x1 - x0 > 1.5 ? [[x0, m], [m, x1]] : [[x0, x1]]) for (const [p, q, r, s] of [[u, u + w, c, dh], [v - w, v, c, dh], [u, v, dh - w, dh], [u, v, c, c + 0.5]]) t.flat(col, p, q, r, s, in_ - 0.03);
    t.flat(0xc9b27a, m - 0.16, m - 0.12, c + 0.95, c + 1.35, in_ - 0.07);
  }
  t.slab(col, a, b, beam - 0.12, beam + 0.12, z - 0.12, deep); k.glass.flat(0x55666a, a, b, beam + 0.12, d, deep);
  for (let i = 0; i <= bars; i++) { const x = a + ((b - a) * i) / bars; t.flat(col, x - 0.035, x + 0.035, beam, d, z); }
  for (let i = 1; i <= cross; i++) { const y = beam + ((d - beam) * i) / (cross + 1); t.flat(col, a, b, y - 0.02, y + 0.02, z + 0.02); }
  for (const x of [a + 0.05, b - 0.05]) t.slab(col, x - 0.05, x + 0.05, c, d, z, deep); t.slab(col, a, b, d - 0.1, d, z, deep);
}
/** The flat roof of a house with the wall around it, a hut over the stairs, chimneys and a skylight. */
function flatRoof(k: House, w: number, d: number, y: number, top: number, brick: number, cap: number) {
  const t = 0.35; k.trim.level(0x55524e, -w, w, 0, d, y);
  for (const s of sides) { k.wall.cheek(brick, s * (w - t), y, top, 0, d); k.trim.slab(cap, Math.min(s * w, s * (w - t)), Math.max(s * w, s * (w - t)), top, top + 0.1, 0, d, true); }
  for (const [a, b] of [[0, t], [d - t, d]]) { k.wall.flat(brick, -w, w, y, top, a ? a : b); k.trim.slab(cap, -w, w, top, top + 0.1, a - 0.04, b + 0.04, true); }
  k.wall.slab(brick, w * 0.2, w * 0.2 + 3, y, y + 2.5, d * 0.62, d * 0.62 + 2.8, true); k.trim.slab(0x6a6863, w * 0.2 - 0.15, w * 0.2 + 3.15, y + 2.5, y + 2.65, d * 0.62 - 0.15, d * 0.62 + 2.95, true); k.trim.flat(0x3d4a46, w * 0.2 + 0.9, w * 0.2 + 1.9, y, y + 2.05, d * 0.62 - 0.03);
  for (const [x, z, h] of [[-0.86, 0.3, 2], [0.88, 0.44, 1.7], [-0.4, 0.93, 2.2]]) { k.wall.slab(brick, x * w - 0.4, x * w + 0.4, y, top + h * 0.6, z * d - 0.35, z * d + 0.35, true); k.trim.slab(cap, x * w - 0.48, x * w + 0.48, top + h * 0.6, top + h * 0.6 + 0.14, z * d - 0.43, z * d + 0.43, true); }
  k.trim.slab(0x7c7f7e, -w * 0.45, -w * 0.45 + 2.4, y, y + 0.45, d * 0.45, d * 0.45 + 3.4, true); const x = -w * 0.45, z = d * 0.45, m = x + 1.2;
  k.glass.face(0x8fa6a8, [x, y + 0.45, z], [m, y + 1.1, z + 0.4], [m, y + 1.1, z + 3], [x, y + 0.45, z + 3.4]); k.glass.face(0x8fa6a8, [x + 2.4, y + 0.45, z], [m, y + 1.1, z + 0.4], [m, y + 1.1, z + 3], [x + 2.4, y + 0.45, z + 3.4]); k.glass.face(0x8fa6a8, [x, y + 0.45, z], [m, y + 1.1, z + 0.4], [x + 2.4, y + 0.45, z]);
  for (const [u, v] of [[0.1, 0.25], [0.55, 0.2], [-0.15, 0.75]]) k.trim.turned(0x8d908e, u * w, v * d, [[0.13, y], [0.13, y + 0.8], [0.24, y + 0.85], [0, y + 1.05]], 7);
}
/** A gull on the edge of a roof. */
function gull(w: Work, x: number, y: number, z: number, turn: number) { const c = cos(turn), s = sin(turn), at = (a: number, b: number): P3 => [x + a * c, y + b, z + a * s]; w.tube(0xf1f0ea, at(-0.2, 0.16), at(0.1, 0.2), 0.05, 0.1, 5); w.tube(0x9aa2a8, at(0.02, 0.25), at(-0.34, 0.17), 0.09, 0, 4); w.tube(0xf4f3ee, at(0.09, 0.18), at(0.16, 0.36), 0.075, 0.055, 5); w.tube(0xe5b13a, at(0.17, 0.35), at(0.29, 0.33), 0.028, 0, 3); w.tube(0xd79a63, at(0, 0), at(0, 0.14), 0.014, 0.014, 3); }

// ---- The Eastern Hotel on Maynard Avenue: black brick laid into red, arches over two floors. ----

function eastern() {
  const k = new House(), W = 9.31, D = 35.9, red = 0xb96247, dark = 0x44322f, green = 0x1d4c3d, stone = 0xb0a68e, { wall: w, trim: t, glow } = k;
  const cols = Array.from({ length: 11 }, (_, i) => 8 - i * 1.6), rows: [number, number, number][] = [[6.35, 2.6, 0.5], [9.75, 2.55, 0.5], [13.1, 1.95, 0]], g = (x: number) => 0.043 * x + 0.06;
  const holes = rows.flatMap(([y, h, r]) => cols.map((x): Hole => [x - 0.5, x + 0.5, y, y + h, r])), bays: Hole[] = [[2.11, 6.66, g(4.4), 4.95], [-3.89, 1.56, g(-1.2), 4.95], [-8.89, -4.39, g(-6.6), 4.95]], door: Hole = [7.42, 8.72, g(8), 2.75];
  w.wall(red, -W, W, -1.6, 17, [...holes, ...bays, door], 0.3, 0x8f4732);
  holes.forEach((h, n) => {
    const [a, b, y, top, r = 0] = h, m = (a + b) / 2, spring = top - r; sash(k, h, green, 0.26); t.slab(stone, a - 0.1, b + 0.1, y - 0.2, y, -0.09, 0.1);
    if (!r) return;
    // The field under each arch: a chequer above, tumbling blocks below.
    w.shape(0x9a4b36, bow(h), 0.17); t.flat(green, a, b, spring - 0.05, spring + 0.05, 0.14);
    for (let j = 0; j < 4; j++) for (let i = -3; i <= 3; i++) { const x = m + (i + (j % 2) / 2) * 0.15, v = spring + 0.06 + j * 0.105; if (Math.hypot(Math.abs(x - m) + 0.06, v + 0.1 - spring) > r) continue; if (n < 11) { w.face(dark, [x - 0.075, v, 0.16], [x - 0.02, v + 0.1, 0.16], [x + 0.06, v + 0.1, 0.16], [x + 0.005, v, 0.16]); w.face(0xb59a7c, [x + 0.005, v, 0.16], [x + 0.06, v + 0.1, 0.16], [x + 0.09, v + 0.06, 0.16]); } else w.flat(dark, x - 0.04, x + 0.035, v, v + 0.09, 0.16); }
    for (let i = 0; i < 15; i += 2) { const u = (i / 15) * pi, v = ((i + 1) / 15) * pi, p = (q: number, e: number): P3 => [m + cos(q) * e, spring + sin(q) * e, -0.012]; w.face(dark, p(u, 0.51), p(u, 0.75), p(v, 0.75), p(v, 0.51)); }
  });
  // Thin black courses between the arches, dashes, and the key pattern over the shops.
  for (const [y, h, r] of rows) for (let i = 0; i <= 11; i++) { const x0 = i < 11 ? cols[i] + 0.5 : -W, x1 = i ? cols[i - 1] - 0.5 : W; for (const v of r ? [y + h - r - 0.1, y + h - r + 0.02, y - 0.09] : [y - 0.09]) w.flat(dark, x0, x1, v, v + 0.06, -0.01); }
  for (const y of [5.2, 5.33, 6.02]) w.flat(dark, -W, W, y, y + 0.06, -0.01);
  for (let x = -W + 0.35, u = 0.6; x < W - 0.5; x += u) for (const [a, b, c, d] of [[0, 1, 0, 0.17], [0, 0.17, 0, 1], [0, 0.8, 0.83, 1], [0.63, 0.8, 0.32, 1], [0.34, 0.8, 0.32, 0.49]]) w.flat(dark, x + a * u, x + b * u, 5.46 + c * 0.5, 5.46 + d * 0.5, -0.011);
  for (const [a, b, s] of [...bays.flatMap(([a, b]): [number, number, number][] => [[a, a, -1], [b, b, 1]]), [7.42, 7.42, -1], [8.72, 8.72, 1]] as [number, number, number][]) for (let y = 0.4; y < (a > 7 ? 2.7 : 4.9); y += 0.42) w.flat(dark, Math.min(a, b + s * 0.24), Math.max(a, b + s * 0.24), y, y + 0.16, -0.01);
  // The round window over the door.
  for (let i = 0; i < 24; i++) { const u = (i / 24) * tau, v = ((i + 1) / 24) * tau, p = (q: number, e: number, z: number): P3 => [8.07 + cos(q) * e, 4.05 + sin(q) * e, z]; w.face(i % 2 ? dark : red, p(u, 0.5, -0.03), p(u, 0.82, -0.03), p(v, 0.82, -0.03), p(v, 0.5, -0.03)); t.face(green, p(u, 0.42, -0.05), p(u, 0.51, -0.05), p(v, 0.51, -0.05), p(v, 0.42, -0.05)); k.glass.face(0x5b6b70, p(u, 0.43, -0.02), p(v, 0.43, -0.02), [8.07, 4.05, -0.02]); }
  t.flat(green, 7.65, 8.49, 4.03, 4.07, -0.045);
  shopfront(k, bays[0], { col: green, beam: 3.05, bars: 7, door: [3.5, 5.2], pic: 0, low: 0.65 }); shopfront(k, bays[1], { col: green, beam: 3.05, bars: 9, door: [-1.4, 0.2], pic: 2, low: 0.65 }); shopfront(k, bays[2], { col: green, beam: 3.05, bars: 8, door: [-6.4, -5.1], pic: 1, low: 0.65 });
  t.flat(0x14211c, 7.42, 8.72, g(8), 2.75, 0.3); t.slab(green, 7.5, 8.64, g(8), 2.4, 0.2, 0.3); glow.sign('room0', 7.68, 8.46, 1.35, 2.2, 0.19); t.flat(0xc9b27a, 7.62, 7.68, 1.1, 1.4, 0.15);
  // Steps of brick between the top windows, brackets, and the green cornice.
  for (let i = 0; i <= 11; i++) for (const [q, y] of [[0.16, 14.15], [0.28, 14.45], [0.4, 14.75]]) w.slab(red, Math.min(W, 8.8 - i * 1.6 + 0.14), Math.max(-W, 8.8 - i * 1.6 - 0.14), y, y + 0.3, -q * 0.5, 0);
  for (let x = -W + 0.2; x < W - 0.2; x += 0.42) for (const y of [15.22, 15.4]) w.flat(dark, x + (y > 15.3 ? 0.2 : 0), x + 0.2 + (y > 15.3 ? 0.2 : 0), y, y + 0.09, -0.01);
  for (let i = 0; i < 12; i++) { const x = W - 0.4 - i * ((2 * W - 0.8) / 11); t.slab(green, x - 0.16, x + 0.16, 15.4, 15.86, -0.52, 0); t.slab(green, x - 0.13, x + 0.13, 15.16, 15.4, -0.3, 0); }
  t.slab(green, -W - 0.1, W + 0.1, 15.62, 15.84, -0.2, 0); t.slab(green, -W - 0.28, W + 0.28, 15.84, 16.06, -0.74, 0, true); t.slab(0x24594a, -W - 0.36, W + 0.36, 16.06, 16.2, -0.86, 0, true);
  for (const x of [8.95, 5.85, 2.55, -2.55, -5.85, -8.95]) { w.slab(red, x - 0.3, x + 0.3, 16.2, 17.2, -0.13, 0.35, true); t.slab(stone, x - 0.36, x + 0.36, 17.2, 17.34, -0.19, 0.41, true); }
  for (const [a, b] of [[-8.6, -6.2], [-5.5, -2.9], [-2.2, 2.2], [2.9, 5.5], [6.2, 8.6]]) for (let x = a + 0.1; x < b - 0.2; x += 0.42) for (const y of [16.52, 16.72]) w.flat(dark, x + (y > 16.6 ? 0.18 : 0), x + 0.24 + (y > 16.6 ? 0.18 : 0), y, y + 0.09, -0.01);
  // The sides are plain. The south one still shows the plaster of a house that is gone.
  for (const s of sides) w.cheek(0xa35b45, s * W, -1.8, 17, 0, D);
  { const edge = Array.from({ length: 27 }, (_, i): P2 => [0.35 + i * 0.87, 9 - i * 0.135 + 0.22 * (luck(i, 7) - 0.5)]); t.at(-W, 0, pi / 2); t.shape(0xd2ccbe, [[0.35, -1.8], ...edge, [23, -1.8]], 0.02); t.shape(0xb9b1a1, [[0.35, -1.8], ...edge.map(([x], i): P2 => [x, 1.3 + 1.6 * luck(i >> 1, 8)]), [23, -1.8]], 0.026); t.at(); }
  k.at(0, D, pi); const back = [-6.4, -3.2, 0, 3.2, 6.4].flatMap((x) => [6.35, 9.75, 13.1].map((y): Hole => [x - 0.5, x + 0.5, y, y + 1.8, 0.18])); w.wall(0x96523f, -W, W, -1, 17, back, 0.25); back.forEach((h) => sash(k, h, green, 0.25)); k.at();
  flatRoof(k, W, D, 16.1, 17, 0x8d4c3a, stone); for (const [x, z, a] of [[5.85, 0.1, 2], [-2.55, 0.1, -1.1], [-8.95, 0.1, 0.6]]) gull(t, x, 17.34, z, a);
  // A narrow sign across the pavement.
  t.slab(0x2b2f33, -4.22, -4.06, 2.75, 4.65, -1.05, -0.55, true); for (const y of [2.95, 4.45]) t.tube(0x23282a, [-4.14, y, -0.55], [-4.14, y, 0], 0.03);
  for (const [x, a, b] of [[-4.05, -0.56, -1.04], [-4.23, -1.04, -0.56]]) glow.picture('eastern', [[x, 2.78, a], [x, 2.78, b], [x, 4.62, b], [x, 4.62, a]]);
  return k.done('brick');
}

// ---- The Panama Hotel on Main Street: concrete shops on the hill, four floors of brick, the tea house and its neon sign. ----

const PANAMA = along([[-17.9, -1.57], [-13, -1.15], [-9, -0.77], [0, 0.12], [4, 0.53], [9, 1.1], [13, 1.42], [17.9, 1.95]]);
function panama() {
  const k = new House(), W = 17.9, D = 18.5, brown = 0x9c5646, dim = 0x8a4e40, tan = 0xc4aa8c, conc = 0xcdb994, white = 0xe9e5d8, frame = 0x3b352f, { wall: w, trim: t, glow } = k, g = PANAMA;
  const ys = [3.9, 7.05, 10.2, 13.35], pane = (x: number, y: number): Hole => [x - 0.5, x + 0.5, y, y + 1.75], fit = (h: Hole) => { sash(k, h, white, 0.2); const [a, b, y, top] = h; t.slab(tan, a - 0.1, b + 0.1, y - 0.14, y, -0.07, 0.05); w.flat(tan, a - 0.14, b + 0.14, top, top + 0.26, -0.012); w.flat(0xc4ac90, (a + b) / 2 - 0.13, (a + b) / 2 + 0.13, top - 0.02, top + 0.36, -0.02); };
  const west = [-16.2, -13.7, -11.2, -8.7, -6.2, -3.7], east = [0, 2.55, 5.1, 7.65, 10.2, 12.75, 15.3], a = west.flatMap((x) => ys.map((y) => pane(x, y))), b = east.flatMap((x) => ys.slice(1).map((y) => pane(x, y)));
  w.wall(brown, -W, -1.9, 3.6, 16.1, a, 0.22, dim); w.wall(brown, -1.9, W, 6.2, 16.1, b, 0.22, dim); [...a, ...b].forEach(fit);
  // The concrete below, its openings cut to the hill.
  const low: Hole[] = [[-17.1, -12.7, g(-13.6), 1.6], [-11.9, -8, g(-9), 1.75], [-7.2, -3, g(-4), 2]], door: Hole = [-1.6, 0.15, g(-0.8), 5.4], tea: Hole = [0.95, 8.35, g(5.1), 4.95], next: Hole = [9.2, 16.7, g(11), 5.5];
  t.wall(conc, -W, -1.9, -3, 3.6, low, 0.35); t.wall(conc, -1.9, W, -1.6, 6.2, [door, tea, next], 0.35);
  for (const [x0, x1, y] of [[-W - 0.06, -1.9, 3.42], [-1.9, W + 0.06, 6.02]]) t.slab(0xd6c5a4, x0, x1, y, y + 0.2, -0.13, 0); for (const x of [-1.95, 0.55, 8.75, 17.3]) t.slab(0xc0b59d, x - 0.22, x + 0.22, g(x) - 0.6, 6, -0.07, 0);
  shopfront(k, low[0], { col: frame, beam: 0.95, bars: 4, door: [-14.2, -13], pic: 1, low: 0.5 }); shopfront(k, low[1], { col: frame, beam: 1.35, bars: 4, pic: 3, low: 0.5 }); shopfront(k, low[2], { col: frame, beam: 1.65, bars: 4, pic: 0, low: 0.45 });
  shopfront(k, tea, { col: 0xd8cfb6, beam: 3.2, bars: 11, door: [4.15, 6.05], pic: 0, same: true, low: 0.6 }); for (const [x0, x1] of [[6.2, 8.1], [1.5, 3.6]]) glow.sign('tea', x0, x1, 2.2, 3, 0.3); for (const x of [1.05, 8.25]) t.slab(0x2c2623, x - 0.1, x + 0.1, g(x), 3.05, -0.02, 0.35);
  shopfront(k, next, { col: 0xd8cfb6, beam: 3.75, bars: 10, door: [10.2, 11.8], pic: 2, low: 0.8 });
  // The door of the hotel, red under a small roof, with a wall of glass above it.
  const [x0, x1, y0] = door; t.level(0x6d665b, x0, x1, 0, 0.8, y0); t.flat(0x33261e, x0, x1, y0, 2.6, 0.8); for (const x of [x0, x1]) t.cheek(conc, x, y0, 5.4, 0.3, 0.8);
  for (const s of sides) { const m = -0.725 + s * 0.42; t.slab(0x5b3722, m - 0.4, m + 0.4, y0 + 0.02, 2.38, 0.68, 0.8); t.flat(0xb3202a, m - 0.27, m + 0.27, y0 + 0.4, 2.2, 0.67); t.tube(0xc6c2b6, [m - s * 0.3, 1.0, 0.63], [m + s * 0.24, 1.5, 0.63], 0.02); t.flat(0xa5a49e, m - 0.36, m + 0.36, y0 + 0.05, y0 + 0.32, 0.665); }
  t.slab(0x5b93a0, x0 - 0.3, x1 + 0.25, 2.55, 2.8, -1.35, 0.3); t.slab(0xd9d6cc, x0 - 0.33, x1 + 0.28, 2.62, 2.73, -1.39, -1.3); for (const x of [-1.1, -0.3]) glow.slab(LIT.white, x - 0.12, x + 0.12, 2.48, 2.55, -0.85, -0.6, true);
  k.glass.flat(0x4d6d66, x0, x1, 2.8, 5.4, 0.3); for (let i = 0; i <= 2; i++) t.slab(0x3f4a48, x0 + i * 0.875 - 0.03, x0 + i * 0.875 + 0.03, 2.8, 5.4, 0.22, 0.3); for (let i = 1; i < 4; i++) t.flat(0x3f4a48, x0, x1, 2.8 + i * 0.65 - 0.025, 2.8 + i * 0.65 + 0.025, 0.24);
  // The sign: two steps of green tin, round at their outer corners, with tubes of neon, to be read from both ends of the street.
  const sx = -0.95, teal = 0x22877f, round = (d: number, y: number, r: number) => [0, 1, 2, 3].map((i): P2 => [d - r + sin((i * pi) / 6) * r, y - r + cos((i * pi) / 6) * r]), tin: P2[] = [[0.35, 4.12], [0.35, 5.98], ...round(2.98, 5.98, 0.42), [2.98, 5.22], ...round(3.4, 5.22, 0.3), [3.4, 4.12]];
  t.at(sx, 0, -pi / 2); for (const s of sides) t.shape(teal, tin, s * 0.17); tin.forEach(([a, b], i) => { const [c, e] = tin[(i + 1) % tin.length]; t.face(0x1f7a73, [a, b, -0.17], [a, b, 0.17], [c, e, 0.17], [c, e, -0.17]); }); t.at(); t.slab(0x176058, sx - 0.2, sx + 0.2, 4.06, 4.2, -3.43, -0.33, true);
  for (const [x, f, e] of [[sx + 0.185, -0.5, -3.22], [sx - 0.185, -3.22, -0.5]]) { glow.picture('hotel', [[x, 4.27, f], [x, 4.27, e], [x, 5.12, e], [x, 5.12, f]]); const u = Math.max(f, -2.82), v = Math.max(e, -2.82); glow.picture('panama', [[x, 5.24, u], [x, 5.24, v], [x, 5.88, v], [x, 5.88, u]]); }
  for (const z of [-1, -2.5]) t.tube(0x2a2a2a, [sx, 5.95, z], [sx, 7.1, 0], 0.016, 0.016, 3); for (const y of [4.6, 5.6]) t.tube(0x3a3f40, [sx, y, -0.35], [sx, y, 0], 0.05);
  // Chairs and small tables in front of the tea house, boxes with herbs, and the board.
  const chair = (x: number, z: number, turn: number) => { const y = g(x) + 0.28; t.at(x, z, turn, y); t.slab(0x2f6f66, -0.24, 0.24, 0.42, 0.46, -0.24, 0.24, true); t.slab(0x2f6f66, -0.24, 0.24, 0.58, 0.92, 0.22, 0.26, true); for (const s of sides) { t.tube(0x2a5f58, [s * 0.23, 0, -0.22], [s * 0.23, 0.66, -0.2], 0.018, 0.018, 3); t.tube(0x2a5f58, [s * 0.23, 0, 0.26], [s * 0.23, 0.92, 0.24], 0.018, 0.018, 3); t.tube(0x2a5f58, [s * 0.23, 0.66, -0.22], [s * 0.23, 0.66, 0.24], 0.022, 0.022, 3); } t.at(); };
  for (const [x, turn] of [[8, 0.2], [6.5, -0.2], [2.9, 0.25], [1.3, -0.15]]) chair(x, -0.75, turn); for (const x of [7.25, 2.1]) { const y = g(x) + 0.28; t.turned(0x24504a, x, -0.8, [[0.2, y], [0.03, y + 0.04], [0.03, y + 0.62], [0.27, y + 0.62], [0.27, y + 0.65], [0, y + 0.65]], 8); t.turned(0xe9e2d0, x + 0.08, -0.85, [[0.04, y + 0.65], [0.05, y + 0.74]], 6); }
  for (const x of [0.45, -2.2]) { const y = g(x) + 0.2; t.slab(0x7b4a37, x - 0.3, x + 0.3, y, y + 0.42, -0.75, -0.25, true); for (let i = 0; i < 9; i++) t.tube(i % 3 ? 0x5c7f4a : 0x7c9a5a, [x, y + 0.4, -0.5], [x + cos(i * 2.4) * 0.26, y + 0.62 + 0.24 * luck(i, x), -0.5 + sin(i * 2.4) * 0.24], 0.07, 0, 3); }
  { const x = -3.6, y = g(x) + 0.25; for (const s of sides) glow.picture('board', [[x + s * 0.32, y, -1.6 + s * 0.36], [x + s * 0.32, y, -1.6 - s * 0.36], [x + s * 0.05, y + 1.15, -1.6 - s * 0.36], [x + s * 0.05, y + 1.15, -1.6 + s * 0.36]]); for (const s of sides) t.face(0x5c2f12, [x + s * 0.31, y, -1.24], [x + s * 0.31, y, -1.96], [x + s * 0.04, y + 1.15, -1.96], [x + s * 0.04, y + 1.15, -1.24]); }

  // Sixth Avenue: the fire escape, a long black pipe, and a ground floor that grows as the street falls.
  k.at(-W, D / 2, -pi / 2); const d = (m: number) => 9.25 - m, six = [2.2, 5, 7.2, 10.9, 13.5, 16.2].map(d), up = six.flatMap((x) => ys.map((y) => pane(x, y)));
  w.wall(brown, -9.25, 9.25, 3.6, 16.1, up, 0.22, dim); up.forEach(fit); t.flat(conc, -9.25, 9.25, 2.9, 3.6, 0); t.slab(0xd6c5a4, -9.25, 9.31, 3.42, 3.62, -0.13, 0);
  const corner: Hole = [d(3.2), d(0.8), -1.9, 1.6], base: Hole[] = [[d(8.4), d(5.6), -2.55, -0.35], [d(13), d(12), 1, 1.9], [d(16), d(15), 1, 1.9], [d(12.6), d(10.3), -3.1, -0.8], [d(17.4), d(16.3), -3.65, -1.5]];
  t.wall(conc, d(4), 9.25, -3.2, 2.9, [corner], 0.35); shopfront(k, corner, { col: frame, beam: 0.95, bars: 3, pic: 2, low: 0.6 }); w.wall(brown, -9.25, d(4), -5.6, 2.9, base, 0.25, dim); for (const [p, q, r, s] of base) { t.flat(r > 0 ? 0x2b2f30 : 0x5d5f58, p, q, r, s, 0.25); for (let y = r + 0.3; y < s; y += 0.32) t.flat(0x3c3d39, p, q, y, y + 0.03, 0.24); }
  t.tube(0x26241f, [d(9.45), 0.6, -0.32], [d(9.45), 18.4, -0.32], 0.17, 0.17, 8); for (const y of [2, 6, 10, 14]) t.slab(0x26241f, d(9.7), d(9.2), y, y + 0.08, -0.5, 0);
  // Four landings with rails, and ladders of steps between them that cross to and fro.
  const p0 = d(8.05), p1 = d(4.15), black = 0x24211f; ys.forEach((y, n) => {
    const f = y - 0.42; t.slab(black, p0, p1, f, f + 0.06, -1.15, 0); for (const h of [0.5, 0.95]) { t.tube(black, [p0, f + h, -1.12], [p1, f + h, -1.12], 0.022, 0.022, 3); for (const x of [p0, p1]) t.tube(black, [x, f + h, -1.12], [x, f + h, 0], 0.022, 0.022, 3); }
    for (let x = p0; x <= p1 + 0.01; x += (p1 - p0) / 12) t.flat(black, x - 0.012, x + 0.012, f, f + 0.95, -1.12);
    const down = n ? 3.15 : 3.4, from = n % 2 ? p1 - 0.5 : p0 + 0.5, to = n % 2 ? p0 + 0.9 : p1 - 0.9; for (const z of [-1.02, -0.5]) t.tube(black, [from, f, z], [to, f - down, z], 0.045, 0.045, 3); for (let i = 1; i < 12; i++) t.level(black, from + ((to - from) * i) / 12 - 0.1, from + ((to - from) * i) / 12 + 0.1, -1.02, -0.5, f - (down * i) / 12);
  });
  k.at(W, D / 2, pi / 2); const alley = [-7.4, -4.4, -1.5, 1.5, 4.4, 7.4].flatMap((x) => ys.map((y) => pane(x, y + (y < 4 ? 0.5 : 0)))); w.wall(brown, -9.25, 9.25, -2.4, 16.1, alley, 0.22, dim); alley.forEach((h) => sash(k, h, white, 0.2)); k.at();
  w.flat(dim, -W, W, -5.6, 16.1, D);
  // Blocks of pale brick up the corners, and the plain band under the roof.
  for (const [x, z, turn, m] of [[-W, 0, 0, 1], [W, 0, 0, -1], [-W, 0, -pi / 2, -1], [W, 0, pi / 2, 1], [-W, D, -pi / 2, 1]]) { w.at(x, z, turn); for (let i = 0; i < 29; i++) { const l = i % 2 ? 0.5 : 0.78, y = 3.7 + i * 0.427; w.slab(i % 2 ? tan : 0xa88d74, Math.min(0, m * l), Math.max(0, m * l), y, y + 0.36, -0.035, 0); } } w.at();
  for (const [x, z, turn, l] of [[0, 0, 0, W], [-W, D / 2, -pi / 2, D / 2], [W, D / 2, pi / 2, D / 2]]) { t.at(x, z, turn); t.slab(conc, -l, l, 16.1, 17.75, -0.06, 0.3); t.slab(0xd6c5a4, -l - 0.14, l + 0.14, 17.75, 17.95, -0.2, 0.4, true); t.slab(0xd6c5a4, -l - 0.1, l + 0.1, 16.02, 16.18, -0.14, 0); } t.at(); t.flat(conc, -W, W, 16.1, 17.75, D);
  flatRoof(k, W, D, 16.9, 17.7, dim, 0xd6c5a4);
  return k.done('brick', 'concrete');
}

// ---- The East Kong Yick Building on King Street, home of the Wing Luke Museum. The windows stand where they stand, no two groups alike. ----

const KONG = along([[-18.2, -1.04], [-13.5, -0.76], [-9, -0.44], [-4.5, -0.22], [0, 0.12], [4.5, 0.35], [9, 0.68], [13.5, 0.9], [18.2, 1.22]]);
function kongYick() {
  const k = new House(), W = 18.2, D = 36.5, red = 0x8f4136, dim = 0x7b3a30, grey = 0x454c4e, pale = 0xdcd6c6, { wall: w, trim: t, glow } = k, g = KONG;
  // From the corner of Eighth Avenue, in metres. A long opening is a door that once led out to a balcony.
  const upper: [number, number, number?][] = [[0.22, 0.98], [1.4, 2.75, 1], [3.2, 3.95], [5.4, 6.9], [7.45, 9, 1], [9.55, 11], [13.15, 14.1], [14.55, 15.5], [16.9, 18.35], [18.9, 20.4, 1], [20.87, 22.3], [23.5, 24.4], [24.85, 25.75], [27.1, 28], [28.4, 29.3], [31.1, 32.35], [32.75, 34.1, 1], [34.5, 35.75]];
  const lower: [number, number, number?][] = [[0.87, 1.9], [2.3, 3.3], [4.9, 5.9], [6.35, 7.35], [9, 9.95], [10.4, 11.4], [13.2, 14.2], [14.65, 15.65], [17.9, 18.8], [19.35, 20.3], [20.9, 21.8], [23.85, 24.8], [25.15, 26.1], [27.4, 28.4], [28.7, 29.7], [31.15, 32], [32.35, 33.2], [34.2, 35.05], [35.35, 36.1]];
  const flank: [number, number, number?][] = [[0.7, 1.6], [2, 3.4, 1], [3.8, 4.7], [6.4, 7.4], [7.9, 8.9], [11.2, 12.1], [12.5, 13.4], [15.6, 16.6], [17, 18, 1], [18.4, 19.4], [22, 23], [23.4, 24.4], [27, 28], [28.4, 29.4], [32.4, 33.4], [33.8, 34.8]];
  const rows = (up: typeof upper, down: typeof upper, at: (m: number) => number, l: number) => {
    const holes = [...down.map(([a, b]) => [a, b, 8.65, 10.35]), ...up.map(([a, b, door]) => [a, b, door ? 11.05 : 11.6, 13.2])].map(([a, b, c, d]): Hole => [Math.min(at(a), at(b)), Math.max(at(a), at(b)), c, d]);
    w.wall(red, -l, l, 7.5, 15.1, holes, 0.24, dim);
    for (const h of holes) {
      const [a, b, c, d] = h, m = (a + b) / 2; if (c > 10.9 && c < 11.2) { t.flat(0x3c4446, a, b, c, d, 0.16); for (const x of [a, m]) for (const [y0, y1] of [[c + 0.12, c + 0.7], [c + 0.85, d - 0.1]]) t.flat(0x596163, x + 0.09, x + (b - a) / 2 - 0.09, y0, y1, 0.13); t.flat(0x23292b, m - 0.015, m + 0.015, c, d, 0.12); } else sash(k, h, 0x33393b, 0.22);
      t.slab(pale, a - 0.08, b + 0.08, c - 0.12, c, -0.06, 0.05); t.shape(pale, [[m - 0.1, d], [m + 0.1, d], [m + 0.16, d + 0.33], [m - 0.16, d + 0.33]], -0.03); w.flat(0x7d392f, a - 0.05, m - 0.17, d, d + 0.24, -0.01); w.flat(0x7d392f, m + 0.17, b + 0.05, d, d + 0.24, -0.01);
    }
    t.slab(grey, -l, l, 8.02, 8.52, -0.05, 0); t.slab(grey, -l, l, 13.62, 14.42, -0.05, 0); t.slab(grey, -l - 0.1, l + 0.1, 15.1, 15.28, -0.14, 0.4, true); t.slab(grey, -l - 0.12, l + 0.12, 7.28, 7.56, -0.42, 0, true); t.slab(grey, -l - 0.05, l + 0.05, 7.08, 7.28, -0.22, 0);
  };
  const f = (m: number) => W - m; rows(upper, lower, f, W);
  // King Street: iron and glass between a few piers, five metres tall at the alley and two at the corner.
  const bay = (a: number, b: number): Hole => [f(b), f(a), g(f((a + b) / 2)) - 0.05, 7.08], bays = [[0.45, 3.72], [3.92, 8.1], [8.32, 12.2], [12.45, 18.1]].map(([a, b]) => bay(a, b)), side = bay(19.1, 20.6), hall: Hole = bay(21.45, 27), last = bay(27.35, 32.3), end: Hole = bay(32.6, 36);
  w.wall(red, -W, W, -2.6, 7.5, [...bays, side, hall, last, end], 0.4, dim); for (const m of [18.6, 21.02]) { w.slab(red, f(m) - 0.42, f(m) + 0.42, -1.4, 6.8, -0.12, 0); t.slab(grey, f(m) - 0.48, f(m) + 0.48, 6.62, 7.1, -0.2, 0); } for (const m of [3.82, 8.21, 12.32, 27.18, 32.45]) t.slab(grey, f(m) - 0.12, f(m) + 0.12, g(f(m)) - 0.3, 7.08, -0.08, 0);
  const iron = { col: grey, beam: 4.75, deep: 0.4, cross: 2 }; shopfront(k, bays[0], { ...iron, bars: 4, pic: 1, low: 0.35 }); shopfront(k, bays[1], { ...iron, bars: 6, pic: 2, door: [f(6.9), f(5.6)], low: 0.35 }); shopfront(k, bays[2], { ...iron, bars: 6, pic: 0 }); shopfront(k, bays[3], { ...iron, bars: 9, pic: 3, door: [f(16.2), f(14.4)] });
  shopfront(k, side, { ...iron, bars: 2, pic: 1, door: [f(20.45), f(19.25)] }); shopfront(k, last, { ...iron, bars: 6, pic: 2 }); shopfront(k, [end[0], end[1], end[2], 4.7], { ...iron, beam: 4.4, bars: 5, cross: 0, pic: 3, door: [f(35.2), f(33.9)] });
  // The open gallery at the alley, with its rail.
  t.slab(grey, end[0], end[1], 4.7, 4.86, -0.06, 0.5); k.glass.flat(0x47565a, end[0], end[1], 4.86, 7.08, 1.6); t.level(0x5a5650, end[0], end[1], 0, 1.6, 4.87); t.level(0x8d8573, end[0], end[1], 0, 1.6, 7.07); for (const x of [end[0], end[1]]) t.cheek(dim, x, 4.8, 7.08, 0.3, 1.6); t.flat(0xd8d2c0, end[0] + 0.1, end[1] - 0.1, 4.88, 5.6, 1.57);
  for (const y of [5, 5.85]) t.tube(0x24292b, [end[0], y, 0.05], [end[1], y, 0.05], 0.03, 0.03, 4); for (let x = end[0] + 0.12; x < end[1]; x += 0.17) t.flat(0x24292b, x - 0.012, x + 0.012, 5, 5.85, 0.05); for (let i = 0; i < 7; i++) glow.slab(LIT.warm, end[0] + 0.3 + i * 0.46, end[0] + 0.37 + i * 0.46, 6.9, 6.97, 0.06, 0.13, true);
  // The way into the museum: doors of warm wood under a folded roof of steel, with its name above.
  { const [a, b, c] = hall, m = (a + b) / 2; t.level(0x8f8b83, a, b, -0.03, 1.3, c + 0.02); t.flat(0x8f8b83, a, b, c - 0.8, c + 0.02, -0.03); glow.level(LIT.dim, a, b, 0.1, 1.3, 4.6); for (const x of [a, b]) t.cheek(0x6b6257, x, c, 4.6, 0.35, 1.3);
    for (const [u, v] of [[a, m - 1.15], [m + 1.15, b]]) { glow.view('hall', u, v, c + 0.4, 4.5, 1.3); t.slab(grey, u, v, c, c + 0.42, 1.2, 1.3); t.slab(grey, (u + v) / 2 - 0.05, (u + v) / 2 + 0.05, c, 4.6, 1.2, 1.3); }
    glow.view('hall', m - 1.15, m + 1.15, c + 0.5, 4.5, 1.32); t.slab(0x9a5226, m - 1.2, m + 1.2, 2.95, 3.1, 1.16, 1.3); for (const s of [-1.1, -0.06, 0.06, 1.1]) t.slab(0x9a5226, m + s - 0.09, m + s + 0.09, c, 4.5, 1.18, 1.3); for (const s of sides) { t.slab(0x9a5226, m + s * 0.55 - 0.45, m + s * 0.55 + 0.45, c + 0.02, c + 0.55, 1.2, 1.3); t.slab(0xd9b56a, m + s * 0.18 - 0.03, m + s * 0.18 + 0.03, c + 0.9, c + 1.6, 1.1, 1.18); }
    t.slab(grey, a, b, 4.5, 4.86, 0.2, 0.4); k.glass.flat(0x55666a, a, b, 4.86, 7.08, 0.4); for (let i = 0; i <= 8; i++) t.flat(grey, a + ((b - a) * i) / 8 - 0.03, a + ((b - a) * i) / 8 + 0.03, 4.86, 7.08, 0.33); for (const y of [5.6, 6.35]) t.flat(grey, a, b, y - 0.02, y + 0.02, 0.35);
    for (let i = 0; i < 8; i++) { const u = a - 0.2 + ((b - a + 0.4) * i) / 8, v = a - 0.2 + ((b - a + 0.4) * (i + 1)) / 8, y = i % 2 ? 4.55 : 4.86, q = i % 2 ? 4.86 : 4.55; for (const e of [0, 0.06]) t.face(0x2f3537, [u, y + e, 0.2], [u, y + e, -1.75], [v, q + e, -1.75], [v, q + e, 0.2]); t.face(0x596163, [u, y, -1.75], [u, y + 0.09, -1.75], [v, q + 0.09, -1.75], [v, q, -1.75]); }
    for (const x of [a + 0.6, b - 0.6]) t.tube(0x2f3537, [x, 4.8, -1.5], [x, 6.7, 0], 0.025, 0.025, 4); t.slab(0x2c3335, a + 0.1, b - 0.1, 4.94, 5.56, -1.86, -1.76, true); glow.sign('museum', a + 0.2, b - 0.2, 5.01, 5.49, -1.87); for (const x of [a + 1, m, b - 1]) glow.slab(LIT.white, x - 0.1, x + 0.1, 4.52, 4.58, 0.5, 0.7, true); }
  // Eighth Avenue climbs to the corner from the other side; brick with one tall shop at each end.
  k.at(W, D / 2, pi / 2); const e = (m: number) => m - D / 2, h = along([[e(0), 1.24], [e(5), 1.08], [e(10), 0.96], [e(18), 0.67], [e(27), 0.35], [e(36.5), 0.12]]), open = (a: number, b: number, top = 7.08, up = 0): Hole => [e(a), e(b), h(e((a + b) / 2)) + up, top];
  rows(flank, flank.map(([a, b, d]) => (d ? [a + 0.2, b - 0.2] : [a, b])), e, D / 2); const s0 = open(0.9, 5.2), s1 = open(21.5, 33.5), way = open(9.2, 10.8, 4.9), over: Hole = [e(9.2), e(10.8), 5.2, 6.8], more = [[6.4, 7.4], [12.6, 13.6], [16, 17]].map(([a, b]): Hole => [e(a), e(b), 5.1, 6.8]);
  w.wall(red, -D / 2, D / 2, -2.4, 7.5, [s0, s1, way, over, ...more], 0.4, dim); shopfront(k, s0, { ...iron, bars: 5, pic: 0, low: 0.35 }); shopfront(k, s1, { ...iron, bars: 14, pic: 1, door: [e(26.6), e(28.4)] }); for (const x of [25.4, 29.5]) t.slab(grey, e(x) - 0.12, e(x) + 0.12, 0.2, 7.08, -0.06, 0); [over, ...more].forEach((q) => sash(k, q, 0x33393b, 0.3)); t.flat(0x30383a, way[0], way[1], way[2], way[3], 0.4); glow.sign('room1', way[0] + 0.25, way[1] - 0.25, 3.1, 4.6, 0.38);
  // Canton Alley and the back, with round-topped windows that were bricked up long ago.
  const old = (xs: number[], ys: number[]) => xs.flatMap((x) => ys.map((y): Hole => [x - 0.5, x + 0.5, y, y + 1.8, 0.16])), plain = (l: number, holes: Hole[]) => { w.wall(dim, -l, l, -3.6, 15.1, holes, 0.18); holes.forEach((q, i) => { if (luck(i, l) > 0.45) sash(k, q, 0x33393b, 0.18); else w.flat(0x8c4a3b, q[0], q[1], q[2], q[3], 0.1); t.slab(0x5a3a33, q[0] - 0.08, q[1] + 0.08, q[2] - 0.1, q[2], -0.05, 0); }); };
  k.at(-W, D / 2, -pi / 2); plain(D / 2, old([-15, -11.6, -8.2, -4.8, -1.4, 2, 5.4, 8.8, 12.2, 15.4], [1.4, 5, 8.6, 11.6])); for (const x of [-9.9, 7.1]) t.tube(0x5d5f5c, [x, -2, -0.12], [x, 15, -0.12], 0.07, 0.07, 5);
  k.at(0, D, pi); plain(W, old([-15, -11, -4, 0, 4, 11, 15], [5, 8.6, 11.6])); k.at();
  flatRoof(k, W, D, 14.2, 15.1, dim, grey); t.slab(0x9aa09f, -9, -4, 14.2, 15.9, 21, 25, true); t.slab(0x7b8180, -8.6, -4.4, 15.9, 16.1, 21.4, 24.6, true);
  return k.done('brick');
}

// ---- The big Asian market between Fifth and Sixth: striped walls of cut block, roofs of blue glazed tiles on timber posts, flats above. ----

const BLOCK = 0xd6b9a4, BAND = 0x766d66, CLAD = 0x87939a, SEAM = 0x6d787f, CEDAR = 0x94683f, TIMBER = 0x948a7b, COAL = 0x2b2c30, EDGE = 0x2e3439, FLASH = 0x4f7fb6, TRIM = 0xe8e6df;
/** The pavement along each side, seen from that side: the plaza in front falls to Fifth Avenue, and Sixth climbs to Weller Street. */
const PLAZA = along([[-39.3, 0.3], [-25, 0.2], [-12, 0.14], [0, 0.08], [12, 0], [20, -0.3], [28, -0.55], [34, -0.8], [39, -1.07]]);
const FIFTH = along([[-39.8, -1.1], [-30, -1.15], [-20, -1], [0, -0.94], [20, -0.8], [39.8, -0.73]]), SIXTH = along([[-39.8, 1], [-20, 0.66], [0, 0.54], [20, 0.4], [39.8, 0.3]]), WELLER = along([[-39, -0.7], [-30, -0.3], [-15, -0.13], [0, 0.18], [15, 0.55], [30, 0.78], [39, 1]]);
/** From where to where the two big roofs reach, and the wall behind them, which swings out to the way in. */
const WEST: P2 = [4.1, 19.3], EAST: P2 = [-32.4, -4.6], front = along([[-14.3, 0], [-5.9, -2.65], [-4.6, -2.85], [4.1, -2.85], [5.1, -2.65], [12.2, 0]]), swing = (x: number) => (x < -14.3 || x > 12.2 ? 0 : front(x));
const OUT = 5.3, STEP = 0.85, feet = ([a, b]: P2, n: number) => Array.from({ length: n }, (_, i) => a + 0.8 + ((b - a - 1.6) * i) / (n - 1));
/** The round wall on the plaza. */
const ROUND: P2 = [-35.9, -10.7], WIDE = 4.3;

/** A slope covered with rows of round tiles, all of one blue. at: a point of the slope by its place across, from the eave 0 to the top 1, and by metres above the boards. reach: how far up it goes there. */
function tiles(t: Work, at: (x: number, s: number, up: number) => P3, x0: number, x1: number, wide: number, rows: number, reach = (_x: number) => 1) {
  const n = Math.round((x1 - x0) / wide), w = (x1 - x0) / n / 2, a = at(x0, 0, 0), b = at(x0, 1, 0), dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dy, dz), s = Math.sign(dz), up: P3 = [0, Math.abs(dz) / l, (-dy * s) / l], thick = wide * 0.3;
  for (let i = 0; i < n; i++) {
    const x = x0 + (2 * i + 1) * w, top = reach(x);
    for (let j = 0; j < rows; j++) {
      const lo = j / rows, hi = Math.min(top, (j + 1) / rows + 0.01); if (lo >= top - 0.02) break;
      const k = Math.floor(luck(i, j) * 3), cols: P2 = [[0x2350ac, 0x2655b4, 0x1f4ba3][k], [0x0d2560, 0x0f2967, 0x0c225a][k]];
      for (const h of sides) { const v = x + h * w, side: P3 = [h * 0.75, up[1] * 0.66, up[2] * 0.66], p: [P3, P3] = [at(v, lo, 0.04), at(v, hi, 0)], q: [P3, P3] = [at(x, lo, thick + 0.04), at(x, hi, thick)]; if (h * s < 0) t.half(cols, p, q, side, up); else t.half(cols, q, p, up, side); }
    }
  }
}
/** A roof of tiles that leans on a wall, on rafters and posts. bends: where the wall behind it turns. */
function tiled(k: House, [x0, x1]: P2, o: { out: number; low: number; high: number; posts: number; foot: (x: number) => number; rows: number; wide?: number; wall?: (x: number) => number; bends?: number[] }) {
  const { out, low, high, posts, foot, wall = () => 0, wide = 0.35 } = o, t = k.trim, at = (x: number, s: number, up = 0): P3 => [x, low + (high - low) * s + up, -out * (1 - s)], reach = (x: number) => 1 + wall(x) / out, xs = [x0, ...(o.bends ?? []), x1];
  tiles(k.wall, at, x0, x1, wide, o.rows, reach);
  for (let i = 1; i < xs.length; i++) {
    const [a, b] = [xs[i - 1], xs[i]], p = at(a, reach(a)), q = at(b, reach(b)), up = (r: P3, h: number): P3 => [r[0], r[1] + h, r[2] - 0.05];
    k.wall.face(0x0c1f4c, at(a, 0), p, q, at(b, 0)); t.face(0x8f8473, at(a, 0, -0.1), at(b, 0, -0.1), at(b, reach(b), -0.1), at(a, reach(a), -0.1)); t.face(FLASH, up(p, 0), up(p, 0.42), up(q, 0.42), up(q, 0)); t.face(0x7fa6d0, up(p, 0.42), [p[0], p[1] + 0.42, p[2]], [q[0], q[1] + 0.42, q[2]], up(q, 0.42));
  }
  t.slab(0x2f5f96, x0 - 0.06, x1 + 0.06, low - 0.22, low + 0.05, -out - 0.12, -out, true); for (const x of [x0, x1]) t.tube(FLASH, at(x, 0, 0.05), at(x, reach(x), 0.05), 0.13, 0.13, 4);
  for (let x = x0 + 0.7; x < x1 - 0.4; x += 1.45) t.tube(TIMBER, at(x, 0.02, -0.18), at(x, reach(x), -0.2), 0.1, 0.1, 4);
  const z = -out + STEP; if (!posts) { for (let x = x0 + 1; x < x1; x += 4.8) { t.slab(TIMBER, x - 0.1, x + 0.1, low - 0.42, low - 0.16, -out + 0.3, 0); t.tube(TIMBER, [x, low - 1.5, 0], [x, low - 0.35, -out * 0.62], 0.09, 0.09, 4); } return; }
  t.slab(TIMBER, x0 + 0.3, x1 - 0.3, low - 0.62, low - 0.22, z - 0.13, z + 0.13, true);
  for (const x of feet([x0, x1], posts)) {
    const y = foot(x); for (const s of sides) t.slab(0x7d6048, Math.min(x + s * 0.12, x + s * 0.28), Math.max(x + s * 0.12, x + s * 0.28), y + 0.7, low - 0.5, z - 0.13, z + 0.13, true); t.slab(COAL, x - 0.12, x + 0.12, y + 0.7, low - 0.6, z - 0.08, z + 0.08);
    k.wall.turned(0xb3aea4, x, z, [[0.64, y - 0.45], [0.42, y + 0.78], [0, y + 0.78]], 4); for (const [w, h] of [[1.05, 0.62], [0.62, 0.84]]) t.slab(TIMBER, x - w, x + w, low - h - 0.22, low - h, z - 0.12, z + 0.12, true);
    k.glow.slab(LIT.warm, x - 0.08, x + 0.08, low - 1.5, low - 1.16, z - 0.3, z - 0.14, true);
  }
}
/** Cut block with dark courses, broken by its openings, on a low base of concrete that climbs with the pavement g. */
function striped(k: House, x0: number, x1: number, y0: number, y1: number, holes: Hole[], g: (x: number) => number) {
  k.wall.wall(BLOCK, x0, x1, y0, y1, holes, 0.3, 0x9b8576); for (let y = 0.35; y < y1 - 0.2; y += y < 3 ? 0.62 : 0.93) { let x = x0; for (const h of [...holes.filter((o) => o[2] < y + 0.1 && o[3] > y - 0.1).sort((a, b) => a[0] - b[0]), [x1, x1, 0, 0]]) { if (h[0] > x) k.wall.flat(BAND, x, h[0], y, y + 0.16, -0.012); x = h[1]; } }
  let x = x0; const w = k.wall; for (const h of [...holes].sort((a, b) => a[0] - b[0]).concat([[x1, x1, 0, 0]])) { if (h[0] > x + 0.02) { const [a, b] = [g(x) + 0.42, g(h[0]) + 0.42]; w.face(0xaaa69c, [x, y0, -0.07], [x, a, -0.07], [h[0], b, -0.07], [h[0], y0, -0.07]); w.face(0xb9b5ab, [x, a, -0.07], [x, a + 0.05, 0], [h[0], b + 0.05, 0], [h[0], b, -0.07]); w.cheek(0xaaa69c, x, y0, a, -0.07, 0); w.cheek(0xaaa69c, h[0], y0, b, -0.07, 0); } x = h[1]; }
}
/** The black rail along a terrace. */
function rail(t: Work, x0: number, x1: number, y: number, z: number, col = 0x26282b) { for (const h of [0.12, 0.95]) t.tube(col, [x0, y + h, z], [x1, y + h, z], 0.03, 0.03, 3); for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.round((x1 - x0) / 0.36)) t.flat(col, x - 0.016, x + 0.016, y, y + 0.95, z); }
/** A lamp post of the district: a pale pole and a red head with six panes. */
function lamp(t: Work, glow: Work, x: number, z: number, y: number, tall: number) {
  const red = 0x8a1f2b; t.turned(red, x, z, [[0.21, y - 0.7], [0.2, y + 0.35], [0.12, y + 0.55]], 6); t.turned(0xb7b1a4, x, z, [[0.085, y + 0.5], [0.07, tall]], 6); t.turned(red, x, z, [[0.09, tall - 0.12], [0.14, tall], [0.2, tall + 0.16]], 6);
  glow.turned(LIT.white, x, z, [[0.16, tall + 0.16], [0.27, tall + 0.72]], 6); t.turned(red, x, z, [[0.36, tall + 0.7], [0.34, tall + 0.78], [0.12, tall + 1]], 6); t.turned(0xd6a53a, x, z, [[0.05, tall + 0.98], [0.085, tall + 1.1], [0, tall + 1.22]], 5);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * tau; const p = (r: number, y: number, s: number): P3 => [x + cos(a) * r - sin(a) * s, y, z + sin(a) * r + cos(a) * s]; t.face(red, p(0.18, tall + 0.14, -0.022), p(0.18, tall + 0.14, 0.022), p(0.315, tall + 0.76, 0.022), p(0.315, tall + 0.76, -0.022)); }
}

function market() {
  const k = new House(), { wall: w, trim: t, glow } = k, L = 38.7, R = -39.3, B = 79.5;
  const f = { col: COAL, beam: 2.5, deep: 0.3, low: 0.4 }, bend = (x0: number, x1: number): [number, number, number, number] => { const [a, b] = [swing(x0), swing(x1)]; return [(x0 + x1) / 2, (a + b) / 2, Math.atan2(b - a, x1 - x0), Math.hypot(b - a, x1 - x0) / 2]; };
  /** An opening whose floor is level with the pavement: at its door, or at the higher end if it is only a window. */
  const open = (g: (x: number) => number, a: number, b: number, top: number, door?: P2): Hole => [a, b, (door ? g((door[0] + door[1]) / 2) : Math.max(g(a), g(b))) + 0.02, top];
  // The south front, from Fifth Avenue on the left to Sixth on the right. It swings out to the way in.
  const cafe = open(PLAZA, 33.4, 37.6, 3.1, [33.7, 35.1]), bar = open(PLAZA, 28.4, 32.4, 3.1), link = open(PLAZA, 21.2, 25.6, 2.9), store = open(PLAZA, 14.4, 18.4, 3.1), side = open(PLAZA, -21, -17.2, 3.1, [-20.2, -18]), bank = open(PLAZA, -37.9, -33.6, 3.1, [-35.2, -33.8]);
  striped(k, 12.2, L, -1.9, 8, [cafe, bar, link, store], PLAZA); striped(k, R, -14.3, -1.4, 8, [side, bank], PLAZA);
  shopfront(k, cafe, { ...f, bars: 4, pic: 0, door: [33.7, 35.1] }); shopfront(k, bar, { ...f, bars: 4, pic: 5 }); shopfront(k, link, { ...f, beam: 2.4, bars: 4, pic: 4 }); shopfront(k, store, { ...f, bars: 4, pic: 3 }); shopfront(k, side, { ...f, bars: 4, pic: 5, door: [-20.2, -18] }); shopfront(k, bank, { ...f, bars: 4, pic: 0, door: [-35.2, -33.8] });
  // Under the big roofs, next to the way in: crates of fruit in front of wide windows.
  const FRUIT = [0xe08a1e, 0xc8322b, 0x7fae3a, 0xe8c63a, 0xb7d06a, 0xd8602a, 0x5d8a35, 0xf0a93a], level = () => 0.08;
  const crate = (x: number, y: number) => { t.slab(0x6d4f33, x, x + 1.15, y - 0.3, y + 0.75, -1.35, -0.25, true); for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) { const u = x + 0.05 + c * 0.55, col = FRUIT[Math.floor(luck(x + c, r) * 8)], v = y + 0.76 + r * 0.16, z = -1.32 + r * 0.52; t.slab(0xa98a5c, u, u + 0.5, v - 0.05, v + 0.08, z, z + 0.48); for (let q = 0; q < 6; q++) t.turned(col, u + 0.1 + (q % 3) * 0.15, z + 0.13 + (q > 2 ? 0.2 : 0), [[0.095, v + 0.07], [0, v + 0.2]], 4); } };
  for (const [x0, x1, holes, crates, pic] of [[5.1, 12.2, [[-3.3, -0.5], [0.3, 3.3, 0.6, 2.1]], [-3.1, -1.8], 1], [-14.3, -5.9, [[1.5, 3.5], [-0.3, 0.6], [-4.1, -1.2]], [1.9, -3.9, -2.6], 3]] as [number, number, number[][], number[], number][]) {
    const [x, z, turn, l] = bend(x0, x1); k.at(x, z, turn); const all = holes.map(([a, b]): Hole => [a, b, 0.1, 3.2]); striped(k, -l, l, -1, 8, all, level); all.forEach((h, i) => shopfront(k, h, { ...f, bars: 3, pic: pic + i, door: holes[i].length > 2 ? [holes[i][2], holes[i][3]] : undefined })); crates.forEach((c) => crate(c, 0.08)); k.at();
  }
  crate(15.2, -0.1); crate(16.5, -0.15);
  for (const [a, b] of [[28.2, 32.6], [33.2, 37.8]]) { t.face(0xb23c28, [a, 3.95, 0], [b, 3.95, 0], [b, 3.05, -1.5], [a, 3.05, -1.5]); t.flat(0x9c3523, a, b, 2.83, 3.05, -1.5); for (const x of [a, b]) t.face(0x9c3523, [x, 3.95, 0], [x, 3.05, -1.5], [x, 3.05, 0]); }
  // The two big roofs are flat slopes, cut off by the wall behind them where it swings out.
  const big = { out: OUT, low: 3.95, high: 7.1, wide: 0.42, rows: 15, wall: swing, foot: PLAZA }; tiled(k, WEST, { ...big, posts: 3, bends: [5.1, 12.2] }); tiled(k, EAST, { ...big, posts: 5, bends: [-14.3, -5.9] });
  tiled(k, [19.4, 27.2], { out: 2.6, low: 3.5, high: 4.8, rows: 6, wide: 0.45, posts: 3, foot: PLAZA }); tiled(k, [-39.2, -33], { out: 2.2, low: 3.6, high: 4.7, rows: 5, wide: 0.45, posts: 2, foot: PLAZA });
  // The way in: a dark block between the two roofs with red letters, and under it a hall of glass set back between two plain walls.
  { const a = -5.95, b = 5.15, z = -2.85, grey = 0x4a4846, d = -1.5; w.slab(grey, a, b, 4.9, 8.45, z, 6); for (const [u, v] of [[a, -4.2], [3.4, b]]) w.slab(grey, u, v, -0.5, 4.9, z, d + 0.1); t.slab(0x3a3937, a - 0.06, b + 0.06, 8.45, 8.6, z - 0.08, 6, true); t.level(0x35332f, -4.2, 3.4, z, d, 4.89); t.level(0x77736a, -4.2, 3.4, z, d, 0.09);
    for (let i = 0; i < 4; i++) { const u = -4.2 + i * 1.9; glow.view(`shop${[3, 1, 1, 3][i]}`, u, u + 1.9, i === 1 || i === 2 ? 0.42 : 0.5, 3, d, i % 2); t.flat(COAL, u, u + 1.9, 0, i === 1 || i === 2 ? 0.42 : 0.5, d - 0.02); } k.glass.flat(0x5b6b70, -4.2, 3.4, 3.1, 4.9, d);
    for (let i = 0; i <= 8; i++) { const x = -4.2 + i * 0.95; t.slab(0x1d1f22, x - (i % 2 ? 0.035 : 0.06), x + (i % 2 ? 0.035 : 0.06), 0.05, 4.9, d - 0.12, d); } for (const y of [2.55, 3.08]) t.slab(0x1d1f22, -4.2, 3.4, y, y + 0.1, d - 0.1, d);
    glow.sign('market', -4.7, 3.9, 6, 7.28, z - 0.12); for (const x of [-3.2, -0.4, 2.4]) glow.level(LIT.white, x - 0.14, x + 0.14, -2.4, -2.1, 4.86); }
  // Blue pots, stone posts and lamps on the plaza.
  const leaves = (x: number, y: number, z: number, s: number, green: number[], count = 26) => { for (let i = 0; i < count; i++) { const a = i * 2.399, r = (0.45 + 0.75 * luck(i, x)) * s, h = y + (1.4 - 0.85 * luck(i, x)) * s, c = green[i % 3], m: P3 = [x + cos(a) * r * 0.45, y + (h - y) * 0.8, z + sin(a) * r * 0.45], n: P3 = [-sin(a) * 0.075 * s, 0, cos(a) * 0.075 * s]; t.face(c, [x - n[0], y, z - n[2]], [x + n[0], y, z + n[2]], [m[0] + n[0], m[1], m[2] + n[2]], [m[0] - n[0], m[1], m[2] - n[2]]); t.face(c, [m[0] - n[0], m[1], m[2] - n[2]], [m[0] + n[0], m[1], m[2] + n[2]], [x + cos(a) * r * 1.25, y + (h - y) * 0.86, z + sin(a) * r * 1.25]); } };
  for (const [x, z, s] of POTS) { t.turned(0x1b3f9a, x, z, [[0.32 * s, -0.5], [0.34 * s, 0.05], [0.55 * s, 0.5 * s], [0.52 * s, 0.75 * s], [0.58 * s, 0.84 * s], [0, 0.76 * s]], 9); leaves(x, 0.75 * s, z, s, [0x6d6b34, 0x8a6a3a, 0x55622f]); } for (const x of STONES) { w.turned(0x9c9a93, x, -8.2, [[0.24, -0.6], [0.24, 0.72]], 8); w.face(0xaaa8a0, [x - 0.24, 0.95, -8.2], [x, 0.72, -8.44], [x + 0.24, 0.72, -8.2], [x, 0.95, -7.96]); w.turned(0x9c9a93, x, -8.2, [[0.24, 0.72], [0.18, 0.95]], 8); }
  for (const x of [19.8, -16.2, -27.2]) lamp(t, glow, x, -8, PLAZA(x), 4);
  // The round wall of concrete with its rail. What stands in it in the city is the work of an artist, so here it holds only grasses.
  { const [x, z] = ROUND, n = 24; w.turned(0xb9b4a6, x, z, [[WIDE, -0.6], [WIDE, 1.02]], n); w.turned(0x86827a, x, z, [[WIDE - 0.03, 1.02], [WIDE - 0.03, 1.06]], n); w.turned(0xc3beb0, x, z, [[WIDE, 1.06], [WIDE, 1.34], [WIDE - 0.28, 1.34], [WIDE - 0.28, 0.6]], n); w.turned(0x4d4234, x, z, [[WIDE - 0.2, 0.75], [0, 0.95]], n / 2);
    const p = (i: number, y: number): P3 => [x + cos((i / n) * tau) * (WIDE - 0.13), y, z + sin((i / n) * tau) * (WIDE - 0.13)]; for (let i = 0; i < n; i++) { t.tube(0x7f7580, p(i, 1.72), p(i + 1, 1.72), 0.05, 0.05, 4); if (i % 4 === 0) t.tube(0x7f7580, p(i, 1.3), p(i, 1.7), 0.035, 0.035, 4); }
    for (let i = 1; i < 10; i++) { const a = i * 2.399, r = 1.1 * Math.sqrt(i); leaves(x + cos(a) * r, 0.85, z + sin(a) * r, 0.62 + 0.25 * luck(i, 5), [0x5d7038, 0x7a7a45, 0x4b6232], 20); } }
  // A tall garden lantern of granite, as they stand by old temples.
  { const x = 12.6, z = -11.5, c = 0xc7c2b4, n = 6; w.turned(c, x, z, [[1.25, -0.7], [1.2, 0.35], [0.85, 0.5], [0.8, 0.62]], n); w.turned(c, x, z, [[0.52, 0.6], [0.42, 0.95], [0.4, 1.9], [0.5, 2.3], [0.85, 2.55], [1.02, 2.75], [1.02, 2.95], [0.62, 3.0]], 12); w.turned(c, x, z, [[0.56, 3], [0.56, 3.95]], n); w.turned(c, x, z, [[0.62, 3.95], [1.32, 4.02], [1.4, 4.2], [0.85, 4.5], [0.4, 4.85], [0.34, 4.95], [0.42, 5.05], [0.4, 5.25], [0.12, 5.5], [0, 5.75]], n); for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * tau, u = cos(a) * 0.5, v = sin(a) * 0.5, p = (s: number, y: number): P3 => [x + u - sin(a) * s * 0.17, y, z + v + cos(a) * s * 0.17]; if (i % 3 !== 2) glow.face(LIT.warm, p(-1, 3.2), p(1, 3.2), p(1, 3.75), p(-1, 3.75)); w.tube(c, [x + cos(a - pi / 6) * 1.3, 4.1, z + sin(a - pi / 6) * 1.3], [x + cos(a - pi / 6) * 1.55, 4.42, z + sin(a - pi / 6) * 1.55], 0.12, 0.05, 4); } }

  // The other three streets. Every shop stands on its own piece of pavement. Along Fifth a roof covers the way, with signs to walk under.
  for (const [x, z, turn, l, n, g, low] of [[L, B / 2, pi / 2, B / 2, 9, FIFTH, -2], [R, B / 2, -pi / 2, B / 2, 8, SIXTH, -0.6], [-0.3, B, pi, 39, 9, WELLER, -1.6]] as [number, number, number, number, number, (x: number) => number, number][]) {
    k.at(x, z, turn); const holes = Array.from({ length: n }, (_, i): [Hole, P2 | undefined] => { const m = -l + ((i + 0.5) * 2 * l) / n, h = l / n - 0.9, door: P2 | undefined = i % 3 === 1 ? [m - 0.7, m + 0.7] : undefined; return [open(g, m - h, m + h, 3.4, door), door]; });
    striped(k, -l, l, low, 8, holes.map(([h]) => h), g); holes.forEach(([h, door], i) => shopfront(k, h, { ...f, beam: Math.max(2.6, h[2] + 2.3), bars: 4, low: 0.3, pic: i * 2, door }));
    if (g === FIFTH) { tiled(k, [-l + 14, -l + 44.5], { out: 3.2, low: 3.6, high: 5.2, rows: 4, wide: 0.5, posts: 0, foot: g });
      for (const u of [-l + 19, -l + 38]) { t.slab(0x1f4f8f, u - 0.05, u + 0.05, 2.42, 2.92, -2.75, -0.55, true); for (const v of [-2.4, -0.9]) t.tube(COAL, [u, 2.9, v], [u, 3.6, v], 0.02, 0.02, 3); for (const s of sides) { const e = u + s * 0.06, q = s > 0 ? [-0.65, -2.65] : [-2.65, -0.65], m = s > 0 ? [-1.05, -2.25] : [-2.25, -1.05]; glow.picture('market', [[e, 2.47, q[0]], [e, 2.47, q[1]], [e, 2.87, q[1]], [e, 2.87, q[0]]]); glow.picture('kanji', [[e, 2.08, m[0]], [e, 2.08, m[1]], [e, 2.4, m[1]], [e, 2.4, m[0]]]); } } }
  } k.at();
  // Terraces, and the flats around their courts.
  t.level(0x8b867d, R, L, 0, B, 7.9); w.slab(BLOCK, -27.3, -21.7, 8, 8.85, 0, 0.3, true); w.flat(BAND, -27.3, -21.7, 8.3, 8.46, -0.012); for (const [a, b, y] of [[-27.4, -21.6, 8.85], [12.2, L, 7.98], [-21.7, -14.3, 7.98], [R, -27.3, 7.98]]) t.slab(0x23499a, a, b, y, y + 0.13, -0.12, 0.35); for (const [a, b] of [[12.4, 38.5], [-21.5, -14.5], [-39.1, -27.5]]) rail(t, a, b, 8.05, 0.3); for (const [x0, x1] of [[5.1, 12.2], [-14.3, -5.9]]) { const [x, z, turn, l] = bend(x0, x1); k.at(x, z, turn); t.slab(0x23499a, -l, l, 7.98, 8.11, -0.12, 0.35); rail(t, -l, l, 8.05, 0.3); k.at(); const a = x0 > 0 ? x0 : x1; t.face(0x8b867d, [x0, 7.6, swing(x0) + 0.05], [x1, 7.6, swing(x1) + 0.05], [a, 7.6, 0.1]); }
  const pane = (x0: number, x1: number, y0: number, y1: number, z: number, thin = false) => { if (thin) t.flat(TRIM, x0 - 0.09, x1 + 0.09, y0 - 0.09, y1 + 0.09, z - 0.03); else t.slab(TRIM, x0 - 0.09, x1 + 0.09, y0 - 0.09, y1 + 0.09, z - 0.05, z); const id = luck(x0, y0 + z); if (id > 0.68) glow.sign(`room${Math.floor(luck(x0, y1) * 4)}`, x0, x1, y0, y1, z - 0.06); else k.glass.flat(0x62757d, x0, x1, y0, y1, z - 0.06); if (x1 - x0 > 0.8) t.flat(TRIM, (x0 + x1) / 2 - 0.03, (x0 + x1) / 2 + 0.03, y0, y1, z - 0.07); };
  // seen: the sides with windows, of front, left, right and back. The others only look into the courts.
  const box = (x0: number, x1: number, z0: number, z1: number, y1: number, seen: number[] = [], free: P2[] = []) => {
    for (const [side, [x, z, turn, l]] of [[(x0 + x1) / 2, z0, 0, (x1 - x0) / 2], [x1, (z0 + z1) / 2, pi / 2, (z1 - z0) / 2], [x0, (z0 + z1) / 2, -pi / 2, (z1 - z0) / 2], [(x0 + x1) / 2, z1, pi, (x1 - x0) / 2]].entries()) {
      k.at(x, z, turn); t.flat(CLAD, -l, l, 7.9, y1, 0); const n = Math.max(1, Math.round((l * 2) / 3.3)), floors = Math.round((y1 - 7.9) / 3.2), h = (y1 - 7.9) / floors;
      // Boards with open joints, and a white window in every field that has room for one.
      for (let j = 0; j < floors; j++) { const y = 7.9 + j * h; for (const v of [0.62, 2.55]) t.flat(SEAM, -l, l, y + v, y + v + 0.035, -0.006); if (seen.includes(side)) for (let i = 0; i < n; i++) { const u = -l + ((i + 0.5) * 2 * l) / n; if (side || !free.some(([a, b]) => x + u + 0.9 > a && x + u - 0.9 < b)) pane(u - 0.72, u + 0.72, y + 0.85, y + 2.4, 0, true); } } for (let i = 1; i < n; i++) t.flat(SEAM, -l + (i * 2 * l) / n - 0.018, -l + (i * 2 * l) / n + 0.018, 7.9, y1, -0.006);
    }
    k.at(); t.level(0x6a6e70, x0, x1, z0, z1, y1 - 0.35); for (const [a, b, c, d] of [[x0, x1, z0 - 0.12, z0 + 0.2], [x0, x1, z1 - 0.2, z1 + 0.12], [x0 - 0.12, x0 + 0.2, z0, z1], [x1 - 0.2, x1 + 0.12, z0, z1]]) t.slab(EDGE, a, b, y1, y1 + 0.16, c, d); };
  box(5.2, 18.6, 2.4, 22, 14.4, [0, 1, 2], [[7, 16.4]]); box(25.4, 30.6, 2.4, 22, 14.4, [2]); box(18.6, 25.4, 9, 22, 14.4, [0]); box(-31.6, -6.2, 2.4, 22, 14.4, [0, 1], [[-23.9, -14.5], [-31.6, -27.4]]); box(-6.2, 5.2, 8.5, 22, 14.4, [0]); box(28.2, L - 0.1, 9, 52, 14.4, [1]); box(7, 28.2, 32, 52, 14.4); box(R + 0.1, -10, 31, 52, 14.4, [2]); box(R + 0.1, -28.5, 9, 31, 14.4, [2]); box(R + 0.1, L - 0.1, 58, B - 0.1, 17.6, [1, 2, 3]);
  // A step of the terrace over the way in, on two posts.
  for (const x of [-5.4, 4.6]) t.tube(0xa98d64, [x, 8.4, 3], [x, 11, 3], 0.13, 0.13, 6); t.slab(CLAD, -6.2, 5.2, 11, 11.5, 2.6, 8.5, true); rail(t, -6.2, 5.2, 11.5, 2.7, TRIM);
  /** A bay with three sides on one floor or more. */
  const bay = (m: number, y0: number, y1: number, z: number, floors: number[], half = 1.15, deep = 0.85, cut = 0.8) => {
    const a = Math.atan2(deep, cut), l = Math.hypot(deep, cut) / 2; for (const [x, v, turn, e, big] of [[m, z - deep, 0, half, 1], [m + half + cut / 2, z - deep / 2, a, l, 0], [m - half - cut / 2, z - deep / 2, -a, l, 0]] as number[][]) { k.at(x, v, turn); t.flat(CLAD, -e, e, y0, y1, 0); for (const y of floors) { pane(-e + (big ? 0.2 : 0.18), e - (big ? 0.2 : 0.18), y + 0.85, y + 2.4, 0, true); for (const q of [0.62, 2.55]) t.flat(SEAM, -e, e, y + q, y + q + 0.035, -0.006); } t.flat(EDGE, -e - 0.05, e + 0.05, y1, y1 + 0.16, -0.08); } k.at();
    t.face(0x5d6468, [m - half - cut, y1 + 0.1, z], [m + half + cut, y1 + 0.1, z], [m + half, y1 + 0.1, z - deep], [m - half, y1 + 0.1, z - deep]); };
  // Two wide gables, each over a pair of balconies with a pier between them that opens like a hand under the roof.
  for (const m of [11.7, -19.2]) {
    const half = 4.7, eave = 14.15, peak = 16.75, z0 = 0.5, z1 = 9, under = (x: number) => peak - 0.2 - ((peak - eave) * Math.abs(x - m)) / half;
    for (const s of sides) { const e = m + s * half; t.face(0x4a5157, [e, eave, z0], [m, peak, z0], [m, peak, z1], [e, eave, z1]); t.face(EDGE, [e, eave - 0.32, z0], [m, peak - 0.32, z0], [m, peak + 0.02, z0], [e, eave + 0.02, z0]); t.face(EDGE, [e, eave - 0.32, z0], [e, eave + 0.02, z0], [e, eave + 0.02, z1], [e, eave - 0.32, z1]); t.face(0x7d8990, [e, eave - 0.18, z0], [m, peak - 0.18, z0], [m, peak - 0.18, z1], [e, eave - 0.18, z1]); }
    t.tube(EDGE, [m, peak + 0.03, z0 - 0.05], [m, peak + 0.03, z1], 0.1, 0.1, 5); for (const z of [2.4, z1]) t.face(CLAD, [m - half + 0.05, eave - 0.1, z], [m, peak - 0.1, z], [m + half - 0.05, eave - 0.1, z]);
    t.slab(CLAD, m - 0.55, m + 0.55, 7.9, 13.2, 1.1, 2.4); t.shape(CLAD, [[m - 0.55, 13.2], [m + 0.55, 13.2], [m + 2.3, under(m + 2.3)], [m, peak - 0.2], [m - 2.3, under(m - 2.3)]], 1.1); for (const s of sides) t.face(0x76828a, [m + s * 0.55, 13.2, 1.1], [m + s * 2.3, under(m + s * 2.3), 1.1], [m + s * 2.3, under(m + s * 2.3), 2.4], [m + s * 0.55, 13.2, 2.4]);
    for (const s of sides) {
      const c = m + s * 2.45; bay(c, 7.9, 10.95, 2.4, [7.9], 0.95, 0.85, 0.75); t.face(0x9aa3a8, [c - 1.75, 11.12, 2.4], [c + 1.75, 11.12, 2.4], [c + 1, 11.12, 1.4], [c - 1, 11.12, 1.4]);
      pane(c - 0.95, c + 0.95, 11.3, 13.35, 2.4); t.shape(TRIM, [[c - 1.04, 13.45], [c + 1.04, 13.45], [c + 1.04, 13.6], [c, 14.35], [c - 1.04, 13.6]], 2.35); k.glass.face(0x62757d, [c - 0.88, 13.55, 2.33], [c, 14.22, 2.33], [c + 0.88, 13.55, 2.33]);
      const rim: P2[] = [[c - 1.72, 2.35], [c - 1, 1.42], [c + 1, 1.42], [c + 1.72, 2.35]]; for (let i = 1; i < 4; i++) { const [[a, u], [b, v]] = [rim[i - 1], rim[i]]; k.glass.face(0xa9bcc0, [a, 11.25, u], [a, 12.1, u], [b, 12.1, v], [b, 11.25, v]); for (const y of [11.2, 12.15]) t.tube(TRIM, [a, y, u], [b, y, v], 0.035, 0.035, 3); t.tube(TRIM, [a, 11.12, u], [a, 12.18, u], 0.035, 0.035, 3); } }
  }
  // A bay of three sides over both floors next to each corner.
  for (const m of [28.2, -29.3]) bay(m, 7.9, 14.55, 2.4, [7.9, 11.15], 1, 0.9, 0.7);
  // At each corner a house of cedar: half of its front is a bay with a small gable and one wide window, the other half has the boards of the flats, and over all lies a low roof of blue tiles.
  for (const [corner, s] of [[L - 0.1, -1], [R + 0.1, 1]]) {
    const X = (o: number) => corner + s * o, span = (a: number, b: number): P2 => [Math.min(X(a), X(b)), Math.max(X(a), X(b))], ridge = 17.2, eave = 15.8, z0 = 1.5, z1 = 10.4, zm = (z0 + z1) / 2, m = X(2.85), [a, b] = span(0, 8.2);
    const boards = (col: number, x0: number, x1: number, y0: number, y1: number, z = 0) => { t.flat(col, x0, x1, y0, y1, z); for (let y = y0 + 0.2; y < y1; y += 0.3) t.flat(luck(y, x0) > 0.5 ? 0x7a5230 : 0x845a36, x0, x1, y, Math.min(y1, y + 0.04), z - 0.008); };
    boards(CEDAR, ...span(0, 1.3), 7.9, eave, z0); boards(CEDAR, ...span(4.4, 8.2), 14.4, eave, z0); { const [u, v] = span(4.4, 8.2); t.flat(CLAD, u, v, 7.9, 14.4, z0); for (const y of [8.52, 10.45, 11.72, 13.65]) t.flat(SEAM, u, v, y, y + 0.035, z0 - 0.006); t.slab(EDGE, u, v, 14.35, 14.5, z0 - 0.1, z0); for (const y of [8.75, 11.95]) pane((u + v) / 2 - 0.8, (u + v) / 2 + 0.8, y, y + 1.5, z0, true); }
    k.at(corner, zm, (-s * pi) / 2); boards(CEDAR, -4.45, 4.45, 7.9, eave); for (const x of [-2.7, 0, 2.7]) for (const y of [8.6, 11.8]) pane(x - 0.8, x + 0.8, y, y + 1.55, 0, true); k.at(X(8.2), zm, (s * pi) / 2); boards(CEDAR, -4.45, 4.45, 14, eave); t.flat(CLAD, -4.45, 4.45, 7.9, 14.05, 0); k.at((a + b) / 2, z1, pi); boards(CEDAR, -4.1, 4.1, 14, eave); k.at();
    // The bay with its wide window, and the narrow one beside it at the very corner.
    { const [u, v] = span(1.3, 4.4), z = 0.35; for (const x of [u, v]) t.cheek(0x86603a, x, 7.9, eave + 0.35, z, z0); boards(CEDAR, u, v, 7.9, eave + 0.35, z); t.shape(CEDAR, [[u, eave + 0.35], [v, eave + 0.35], [m, ridge - 0.12]], z); pane(m - 1.15, m + 1.15, 11.75, 13.3, z); pane(m - 0.95, m + 0.95, 8.45, 9.95, z); }
    { const [u, v] = span(0.45, 1.3), z = 0.85; for (const x of [u, v]) t.cheek(0x86603a, x, 7.9, 14, z, z0); boards(CEDAR, u, v, 7.9, 14, z); t.slab(EDGE, u - 0.2, v + 0.2, 14, 14.18, z - 0.25, z0); for (const y of [8.45, 11.4]) pane(u + 0.2, v - 0.2, y, y + 1.75, z, true); }
    // Roofs: the long one with its ridge along the street, and the gable of the bay running into it.
    const over = 0.5, [c, d] = span(-0.45, 8.65), e0 = z0 - over, e1 = z1 + over; for (const [e, q] of [[e0, zm], [e1, zm]]) { tiles(w, (x, h, up) => [x, eave - 0.05 + (ridge - eave) * h + up, e + (q - e) * h], c, d, 0.5, e < q ? 5 : 1); w.face(0x0c1f4c, [c, eave - 0.06, e], [d, eave - 0.06, e], [d, ridge - 0.02, q], [c, ridge - 0.02, q]); t.slab(EDGE, c, d, eave - 0.32, eave + 0.02, Math.min(e, e + 0.06), Math.max(e, e + 0.06), true); }
    t.tube(0x24498f, [c, ridge + 0.12, zm], [d, ridge + 0.12, zm], 0.15, 0.15, 6); for (const [x, g] of [[a, c], [b, d]]) { t.face(CEDAR, [x, eave, z0], [x, ridge - 0.12, zm], [x, eave, z1]); for (const e of [e0, e1]) t.face(EDGE, [g, eave - 0.32, e], [g, eave + 0.1, e], [g, ridge + 0.1, zm], [g, ridge - 0.3, zm]); } t.level(0x4a3a2c, c, d, e0, e1, eave - 0.2);
    const w2 = 2, y0 = eave + 0.25, top = ridge + 0.05; for (const h of sides) { k.at(m + h * w2, 2.9, (h * pi) / 2); tiles(w, (x, q, up) => [x, y0 + (top - y0) * q + up, w2 * q], -3, 3, 0.5, 3); t.face(0x3a332c, [-3, y0 - 0.08, 0], [3, y0 - 0.08, 0], [3, top - 0.08, w2], [-3, top - 0.08, w2]); k.at(); t.face(EDGE, [m + h * w2, y0 - 0.3, -0.12], [m, top - 0.3, -0.12], [m, top + 0.14, -0.12], [m + h * w2, y0 + 0.14, -0.12]); } t.tube(0x24498f, [m, top + 0.14, -0.2], [m, top + 0.14, 5.6], 0.14, 0.14, 6);
  }
  for (const [x, z, a, b, h] of [[14, 14, 3, 2.4, 1.4], [-20, 14, 3.4, 2.4, 1.5], [0, 68, 6, 4, 2.4], [24, 68, 3, 3, 1.6], [-24, 69, 4, 3, 1.6]]) { const y = z > 50 ? 17.25 : 14.05; t.slab(0x9da3a4, x, x + a, y, y + h, z, z + b, true); t.slab(0x6f7678, x + 0.2, x + a - 0.2, y + h, y + h + 0.12, z + 0.2, z + b - 0.2); }
  return k.done('concrete');
}
const POTS: P3[] = [[6.2, -7.4, 1], [-7.2, -7.6, 1.05], [-13.6, -7.8, 0.9], [15.4, -7.4, 0.9]], STONES = [10.6, 2.6, -2.6, -10.2];

// ---- King Street: a dragon of our own around every lamp post, and lanterns from side to side. ----

/** Where the pairs of posts stand, in metres east of Maynard Avenue, clear of trees, lamps and alleys. */
const SPANS = [-64.6, -29.4, -11, 17.5, 37, 71, 116, 134, 170], CROSS: P2 = [47.598365, -122.32504], HALF = 5.68;
/** The kerb drifts a little against the compass. */
const middle = (x: number) => -0.66 + (x + 130) * 0.0044, cable = (z: number) => 5.62 + 0.5 * (z / HALF) ** 2;
/** The lanterns on a wire, and how far from its post a dragon holds one more. */
const HANG = [-2.7, -1.35, 0, 1.35, 2.7], BITE = 1.62;
/** Jade, red, gold and blue: every pair of dragons has a skin of its own. */
const SKINS = [0x2f9a6c, 0xc42c21, 0xe0a32c, 0x2f69bf];

/** What has its own colour goes into t, the skin into skin, which is white here and takes the colour of its pair. */
function dragon(t: Work, skin: Work) {
  const gold = 0xe3b04a, flame = 0xe8641f, red = 0xb4231c, cream = [0xf3dcaa, 0xe3c68c], scale = [0xffffff, 0xd2d2d2], N = 28, n = 6, spine: THREE.Vector3[] = [];
  // Twice around the pole, then out over the street.
  for (let i = 0; i <= 28; i++) { const s = i / 28, a = (1 - s) * 2.1 * tau, r = 0.14 + 0.22 * Math.min(1, s * 2.2); spine.push(new THREE.Vector3(cos(a) * r, 1.2 + 3.1 * s, sin(a) * r)); }
  for (const p of [[0.34, 4.7, -0.42], [0.13, 5, -0.74], [0, 5.04, -1.02]]) spine.push(new THREE.Vector3(...(p as P3)));
  const line = new THREE.CatmullRomCurve3(spine), rings: { p: THREE.Vector3; out: THREE.Vector3; r: number; ring: P3[] }[] = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N, p = line.getPointAt(s), d = line.getTangentAt(s), out = new THREE.Vector3(p.x, 0, p.z); if (s > 0.8) out.lerp(new THREE.Vector3(0, 0.4, 0), (s - 0.8) / 0.2); out.addScaledVector(d, -out.dot(d)).normalize(); const w = d.clone().cross(out), r = 0.045 + 0.205 * Math.min(1, s * 2.2) * (1 - 0.15 * s);
    rings.push({ p, out, r, ring: Array.from({ length: n }, (_, j) => { const a = ((j + 0.5) / n) * tau, q = p.clone().addScaledVector(out, cos(a) * r).addScaledVector(w, sin(a) * r); return [q.x, q.y, q.z]; }) });
    if (!i) continue;
    // The belly is pale and looks inwards and down, where one sees it from the street. A row of flames runs along the back.
    const b = rings[i - 1]; for (let j = 0; j < n; j++) { const pale = j === 1 || j === 2; (pale ? t : skin).face(pale ? cream[i % 2] : scale[(i + j) % 2], b.ring[j], b.ring[(j + 1) % n], rings[i].ring[(j + 1) % n], rings[i].ring[j]); }
    if (i > 3) { const e = p.clone().addScaledVector(out, r * 0.8), f = b.p.clone().addScaledVector(b.out, b.r * 0.8), h = f.clone().addScaledVector(out, 0.12 + 0.13 * Math.min(1, s * 2)).addScaledVector(d, -0.05); t.face(i % 2 ? flame : gold, [f.x, f.y, f.z], [h.x, h.y, h.z], [e.x, e.y, e.z]); }
  }
  // A tuft on the tail, and four short legs with golden claws.
  { const { p } = rings[0]; for (const [a, b] of [[0.2, 0], [0.13, 0.15], [0.13, -0.15]]) t.tube(flame, [p.x, p.y, p.z], [p.x + a, p.y - 0.2, p.z + b], 0.04, 0, 3); }
  for (const s of [0.34, 0.46, 0.7, 0.82]) { const { p, out } = rings[Math.round(s * N)], q = p.clone().addScaledVector(out, 0.42), a: P3 = [q.x, q.y + 0.04, q.z], b: P3 = [q.x + out.x * 0.12, q.y - 0.27, q.z + out.z * 0.12]; skin.tube(scale[1], [p.x, p.y, p.z], a, 0.15, 0.085, 5); skin.tube(scale[0], a, b, 0.085, 0.055, 4); for (const m of [-0.09, 0, 0.09]) t.tube(gold, b, [b[0] + out.x * 0.13 - out.z * m, b[1] - 0.1, b[2] + out.z * 0.13 + out.x * m], 0.028, 0, 3); }
  // The head: sections from the neck to the nose, a jaw that hangs open, horns, mane, eyes and whiskers.
  const from = [t.p.length, skin.p.length], Y = 5.04, Z = -1, loft = (cs: [number, number, number, number][], under: number) => { for (let i = 1; i < cs.length; i++) { const c = ([z, w, a, b]: number[]): P3[] => [[-w * 0.9, Y + a, Z + z], [-w, Y + a + (b - a) * 0.5, Z + z], [-w * 0.55, Y + b, Z + z], [w * 0.55, Y + b, Z + z], [w, Y + a + (b - a) * 0.5, Z + z], [w * 0.9, Y + a, Z + z]], p = c(cs[i - 1]), q = c(cs[i]); for (let j = 0; j < 6; j++) (j === 5 ? t : skin).face(j === 5 ? under : scale[i === cs.length - 1 ? 1 : 0], p[j], p[(j + 1) % 6], q[(j + 1) % 6], q[j]); } };
  loft([[0.16, 0.13, -0.12, 0.13], [-0.06, 0.21, -0.09, 0.22], [-0.24, 0.18, -0.05, 0.17], [-0.36, 0.125, -0.02, 0.08], [-0.54, 0.15, -0.03, 0.13], [-0.66, 0.115, -0.01, 0.1], [-0.71, 0.04, 0.02, 0.05]], red); loft([[0.02, 0.15, -0.2, -0.1], [-0.3, 0.12, -0.25, -0.16], [-0.5, 0.09, -0.23, -0.15], [-0.57, 0.03, -0.2, -0.16]], cream[0]);
  t.tube(red, [0, Y - 0.12, Z - 0.1], [0, Y - 0.13, Z - 0.6], 0.045, 0.015, 3);
  for (const s of sides) {
    t.tube(gold, [s * 0.1, Y + 0.18, Z - 0.1], [s * 0.17, Y + 0.36, Z + 0.12], 0.045, 0.03, 4); t.tube(gold, [s * 0.17, Y + 0.36, Z + 0.12], [s * 0.15, Y + 0.52, Z + 0.24], 0.03, 0, 4); t.tube(gold, [s * 0.16, Y + 0.33, Z + 0.08], [s * 0.3, Y + 0.42, Z + 0.06], 0.024, 0, 3);
    t.tube(0xfaf3dc, [s * 0.15, Y + 0.15, Z - 0.22], [s * 0.2, Y + 0.165, Z - 0.26], 0.055, 0.04, 6); t.tube(0x1a1412, [s * 0.195, Y + 0.163, Z - 0.256], [s * 0.212, Y + 0.166, Z - 0.268], 0.026, 0.02, 4); t.tube(flame, [s * 0.09, Y + 0.23, Z - 0.28], [s * 0.21, Y + 0.25, Z - 0.12], 0.04, 0, 3);
    t.tube(gold, [s * 0.13, Y + 0.04, Z - 0.58], [s * 0.36, Y + 0.12, Z - 0.62], 0.014, 0.01, 3); t.tube(gold, [s * 0.36, Y + 0.12, Z - 0.62], [s * 0.46, Y - 0.1, Z - 0.42], 0.01, 0, 3); for (const z of [-0.38, -0.56]) t.tube(0xfaf3dc, [s * 0.1, Y - 0.02, Z + z], [s * 0.1, Y - 0.11, Z + z - 0.01], 0.022, 0, 3);
    for (const [y, z, l] of [[0.14, 0.05, 0.28], [0, 0.08, 0.32], [-0.14, 0.06, 0.26]]) t.tube(y ? flame : gold, [s * 0.14, Y + y, Z + z], [s * (0.14 + l * 0.8), Y + y + 0.06, Z + z + l * 0.7], 0.06, 0, 3);
  }
  // Drawn at the size of a dog's head, wanted half as large again.
  [t, skin].forEach((w, k) => { for (let i = from[k]; i < w.p.length; i += 3) { w.p[i] *= 1.5; w.p[i + 1] = Y + (w.p[i + 1] - Y) * 1.5; w.p[i + 2] = Z + (w.p[i + 2] - Z) * 1.5; } });
}
/** Round things get one light over all their faces; edges sharper than about sixty degrees stay edges. */
function soften(g: THREE.BufferGeometry) {
  const p = g.attributes.position.array, n = g.attributes.normal.array as Float32Array, old = n.slice(), near = new Map<string, number[]>(); let key = '';
  for (let i = 0; i < p.length; i += 3) { key = `${Math.round(p[i] * 500)},${Math.round(p[i + 1] * 500)},${Math.round(p[i + 2] * 500)}`; const l = near.get(key); if (l) l.push(i); else near.set(key, [i]); }
  for (const l of near.values()) for (const i of l) { let x = 0, y = 0, z = 0; for (const j of l) if (old[i] * old[j] + old[i + 1] * old[j + 1] + old[i + 2] * old[j + 2] > 0.45) { x += old[j]; y += old[j + 1]; z += old[j + 2]; } const m = Math.hypot(x, y, z) || 1; n[i] = x / m; n[i + 1] = y / m; n[i + 2] = z / m; }
  return g;
}
function lanterns() {
  const p = new Work(), s = new Work(), g = new Work(true); lamp(p, g, 0, 0, 0.1, 6.15); dragon(p, s); const ink = 0x23282a;
  // Each post holds its half of the wire.
  p.tube(ink, [0, cable(HALF), 0.1], [0, cable(HALF), -0.12], 0.04, 0.04, 4); for (let i = 0; i < 5; i++) { const a = (i / 5) * HALF, b = ((i + 1) / 5) * HALF; p.tube(ink, [0, cable(HALF - a), -a], [0, cable(HALF - b), -b], 0.012, 0.012, 3); } p.tube(ink, [0, 4.72, -BITE], [0, 4.52, -BITE], 0.012, 0.012, 3);
  const paper = new Work(true), [a, b, c, d] = cell('lantern'), line: P2[] = [[0.13, 0], [0.3, -0.15], [0.3, -0.37], [0.13, -0.52]], m = 8;
  paper.turned(LIT.gold, 0, 0, [[0.13, -0.01], [0, 0.07]], 6); paper.turned(LIT.gold, 0, 0, [[0, -0.6], [0.13, -0.5]], 6); paper.turned(LIT.red, 0, 0, [[0.05, -0.92], [0.02, -0.56]], 4);
  const uv: number[] = [], pos: number[] = []; for (let i = 0; i < m; i++) for (let j = 1; j < line.length; j++) for (const [x, y] of [[i, j - 1], [i, j], [i + 1, j], [i, j - 1], [i + 1, j], [i + 1, j - 1]]) { const [r, h] = line[y], q = (x / m) * tau + pi / 8; pos.push(cos(q) * r, h, sin(q) * r); const u = (x % 4) / 4 + (x > i && x % 4 === 0 ? 1 : 0); uv.push(a + (c - a) * (1 - u), d - ((d - b) * -h) / 0.52); }
  paper.p.push(...pos); paper.q.push(...uv);
  const count = SPANS.length * 2, many = (w: Work) => { const one = made([soften(w.geometry())], 'paint'), all = new THREE.InstancedMesh(one.geometry, one.material, count); all.userData.flood = one.userData.flood; all.castShadow = all.receiveShadow = true; return all; }, posts = many(p), skins = many(s), heads = new THREE.InstancedMesh(g.geometry(), shining(), count), hang = new THREE.InstancedMesh(soften(paper.geometry()), shining(), SPANS.length * (HANG.length + 2));
  for (let i = 0; i < count; i++) skins.setColorAt(i, new THREE.Color(SKINS[(i >> 1) % SKINS.length]));
  hang.castShadow = true; const o = group(posts, skins, heads, hang); o.userData.base = SPANS.map(() => 0); stand(o); sway(o, 0); return o;
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
/** Both posts of a pair face the street, at the height of the pavement there. */
function stand(o: THREE.Object3D) {
  const parts = o.children.slice(0, 3) as THREE.InstancedMesh[], base = o.userData.base as number[];
  SPANS.forEach((x, i) => sides.forEach((s, j) => { M.makeRotationY(s > 0 ? 0 : pi).setPosition(x, base[i], middle(x) + s * HALF); for (const m of parts) m.setMatrixAt(i * 2 + j, M); }));
  for (const m of parts) { m.instanceMatrix.needsUpdate = true; m.computeBoundingBox(); m.computeBoundingSphere(); }
}
/** The lanterns swing a little in the wind, each in its own time. */
function sway(o: THREE.Object3D, time: number) {
  const hang = o.children[3] as THREE.InstancedMesh, base = o.userData.base as number[]; let n = 0;
  SPANS.forEach((x, i) => { for (const [k, z] of [...HANG, HALF - BITE, BITE - HALF].entries()) { const t = time * 1.3 + x * 0.7 + z * 1.9; E.set(0.05 * sin(t), z + x, 0.07 * sin(t * 0.8 + 1)); V.set(x, base[i] + (k < HANG.length ? cable(z) - 0.08 : 4.48), middle(x) + z); hang.setMatrixAt(n++, M.compose(V, Q.setFromEuler(E), ONE)); } });
  hang.instanceMatrix.needsUpdate = true; if (!hang.boundingSphere || o.userData.moved) { hang.computeBoundingBox(); hang.computeBoundingSphere(); o.userData.moved = false; }
}
function settle(o: THREE.Object3D, land: (x: number, z: number) => number | null) {
  const { x: X, y: Y, z: Z } = o.position; o.userData.base = SPANS.map((x, i) => { const h = sides.map((s) => land(X + x, Z + middle(x) + s * HALF)).filter((v) => v !== null); return h.length ? h.reduce((a, b) => a + b, 0) / h.length - Y : o.userData.base[i]; });
  stand(o); o.userData.moved = true;
}

// ---- People, drawn with everybody else in the city. ----

/** Where somebody is, the bearing they look to, what they do in turn. */
type Stay = [x: number, z: number, way: number, ways: Doing[]];
interface One { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number }
const look: Doing[] = ['standL', 'hip', 'snap', 'pockets'], chat: Doing[] = ['talk', 'standR', 'folded', 'drink'], sit: Doing[] = ['sitCup', 'sitTalk', 'sit'];
function folk(turn: number, stays: Stay[]): NonNullable<Landmark['visit']> {
  const c = cos(turn * rad), s = sin(turn * rad);
  return (o, _time, _night, _x, _z, world: World) => {
    if (o.userData.world === world) return false;
    o.userData.world = world; const mine: World['bystanders'][number] = { x: 0, z: 0, bodies: [] }; let all: One[] = []; world.bystanders.push(mine);
    mine.show = (dt, { crowd, chill }, me) => {
      mine.bodies.length = 0; mine.x = me.x; mine.z = me.z; if (!crowd.cast.length || !o.visible || Math.hypot(me.x - o.position.x, me.z - o.position.z) > 130) return;
      if (!all.length) all = stays.map((stay, i) => { const d = unlike(all.slice(-4).map((q) => q.dress).reverse(), crowd.cast, chill), act = new Act(hash(i, 11)); if (stay[3][0].startsWith('sit')) d.kit &= ~(bit('pack') | bit('purse')); act.to(stay[3][0], hash(i, 12)); return { stay, dress: d, act, next: 3 + 9 * hash(i, 13), look: 0, aim: 0 }; });
      for (const q of all) {
        const [u, v, way, ways] = q.stay, X = o.position.x + u * c - v * s, Z = o.position.z + u * s + v * c, away = Math.hypot(X - me.x, Z - me.z); if (away > 100) continue;
        q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(ways[Math.floor(Math.random() * ways.length)]); q.aim = (Math.random() - 0.5) * 1.2; } q.look += Math.max(-2, Math.min(2, (q.aim - q.look) * 3)) * Math.min(dt, 0.1);
        if (away < 6) mine.bodies.push(X, Z, 0.26); crowd.put(q.dress, q.act, X, world.land(X, Z) + world.rise(X, Z), Z, (way + turn) * rad, away, q.look, HOLDS[q.act.doing] ?? 0);
      }
    };
    return false;
  };
}

/** Lamps and signs at dusk, and a little warmth from the street on the walls. */
const lit = (power: number) => (o: THREE.Object3D, _time: number, night: number) => { shining().emissiveIntensity = 0.3 + night * 0.75; flood(o, night, 0xffc68c, power, 7); };

export const CHINATOWN: Landmark[] = [
  { name: 'Eastern Hotel', lat: 47.5980184, lon: -122.3249229, look: 270, spots: [[0, 18, 7]], body: [rect(18.6, 35.9, 0, 17.95)], build: eastern, move: lit(0.16), visit: folk(270, [[-1.8, -1.3, 100, chat], [-0.9, -1.4, 265, chat], [4.9, -1.2, 180, look]]) },
  { name: 'Panama Hotel', lat: 47.5999437, lon: -122.3259867, look: 0, spots: [[0, 9.3, 7]], body: [rect(35.8, 18.5, 0, 9.25)], build: panama, move: lit(0.14), visit: folk(0, [[6.5, -0.78, 12, sit], [2.9, -0.78, 345, sit], [-0.2, -1.9, 170, look], [10.9, -1.4, 80, chat], [11.8, -1.3, 260, chat]]) },
  { name: 'East Kong Yick Building – Wing Luke Museum', lat: 47.5982625, lon: -122.3228386, look: 0, spots: [[0, 18.3, 9]], body: [rect(36.4, 36.5, 0, 18.25)], build: kongYick, move: lit(0.16), visit: folk(0, [[-4.2, -2.2, 175, look], [-7.6, -1.6, 85, chat], [-6.7, -1.7, 270, chat], [8.6, -1.3, 180, look]]) },
  { name: 'Uwajimaya', lat: 47.5967171, lon: -122.327043, look: 180, spots: [[0, 38.5, 29], [0, 68, 12], [11.7, -2.4, 6], [-18.5, -2.6, 6], [-13.5, -16.9, 3], [-14.9, -22.9, 3]], build: market, move: lit(0.1),
    body: [[[-39.3, 0], [-14.3, 0], [-5.9, -2.8], [5.1, -2.8], [12.2, 0], [38.7, 0], [38.7, 79.5], [-39.3, 79.5]], ngon(WIDE, 16, 0, ...ROUND), rect(2.3, 2.3, 12.6, -11.5), ...POTS.map(([x, z]) => rect(1, 1, x, z)), ...STONES.map((x) => rect(0.5, 0.5, x, -8.2)), ...[...feet(WEST, 3), ...feet(EAST, 5)].map((x) => rect(0.9, 0.9, x, STEP - OUT))],
    visit: folk(180, [[8.6, -3.7, 165, look], [10.4, -2.9, 190, look], [-8.4, -4.1, 190, look], [0.4, -4.3, 100, chat], [1.3, -4.1, 275, chat], [-3.2, -5.9, 20, look], [16.6, -2.4, 175, chat], [-13.6, -2.4, 200, look], [-19.1, -1.9, 0, chat]]) },
  { name: 'King Street lanterns', lat: CROSS[0], lon: CROSS[1], look: 0, build: lanterns, fit: settle, body: SPANS.flatMap((x) => sides.map((s) => rect(0.4, 0.4, x, middle(x) + s * HALF))), move: (o, time, night) => { lit(0.12)(o, time, night); sway(o, time); } },
];
