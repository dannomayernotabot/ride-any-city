import * as THREE from 'three';
import { clamp, hash } from '../../shared/geo';
import { Act, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import { bit } from '../../scene/wear';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { made, type P2, type P3 } from '../kit';

// The light rail: SODO station on the street, Mount Baker station on its bridge, the station of the university, the three
// entrances on Capitol Hill, and the trains. Outlines and tracks are from OpenStreetMap, heights were measured in free
// photographs. The livery, the pictogram and the posters are our own; the art in the stations is left out.

const pi = Math.PI, tau = pi * 2, sides = [-1, 1];
/** The same number for the same place, between 0 and 1. */
const luck = (a: number, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return s - Math.floor(s); };
const span = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
/** A point some metres east and south of another. */
const beside = ([lat, lon]: P2, x: number, z: number) => ({ lat: lat - z / 111195, lon: lon + x / (111320 * Math.cos((lat * pi) / 180)) });

const NAVY = 0x182c45, IRON = 0x20252b, GOLD = 0xdcb863, RED = 0xb92a20, SILVER = 0xc3c8cb, SAFETY = 0xe9a51f, BRONZE = 0x5a4032;

// ---- One painted sheet for signs, lamps, screens and paving. Plain paint is on it too, so all of it is one draw. ----

type Pen = CanvasRenderingContext2D;
type Draw = (p: Pen, w: number, h: number) => void;
type Cell = [number, number, number, number];
const fill = (p: Pen, c: string, x = 0, y = 0, w = 2048, h = 2048) => { p.fillStyle = c; p.fillRect(x, y, w, h); };
const write = (p: Pen, words: string, x: number, y: number, size: number, ink: string, most = 1e4, align: CanvasTextAlign = 'center', font = 'bold {}px Verdana, Arial, sans-serif') => { p.font = font.replace('{}', String(size)); p.textAlign = align; p.textBaseline = 'middle'; p.fillStyle = ink; p.fillText(words, x, y, most); };
const round = (p: Pen, c: string, x: number, y: number, w: number, h: number, r: number) => { p.fillStyle = c; p.beginPath(); p.roundRect(x, y, w, h, r); p.fill(); };
/** Our own sign for the trains: the front of one on its rails. */
const train = (p: Pen, x: number, y: number, s: number, ink: string, back: string) => {
  round(p, ink, x - s * 0.34, y - s * 0.5, s * 0.68, s * 0.76, s * 0.16); round(p, back, x - s * 0.24, y - s * 0.36, s * 0.48, s * 0.28, s * 0.05);
  for (const q of sides) { p.fillStyle = back; p.beginPath(); p.arc(x + q * s * 0.19, y + s * 0.1, s * 0.055, 0, 7); p.fill(); p.strokeStyle = ink; p.lineWidth = s * 0.08; p.beginPath(); p.moveTo(x + q * s * 0.16, y + s * 0.3); p.lineTo(x + q * s * 0.32, y + s * 0.5); p.stroke(); }
};
/** Puts pictures on a sheet, and what shines at night on a second one. night: another picture for that. shine below zero: pale paint that takes up some light of the lamps. */
function lay(w: number, h: number, list: { name: string; w: number; h: number; shine: number; draw: Draw; edge: number; night?: Draw }[], cells: Map<string, Cell>) {
  const [paper, lamp] = [1, 2].map((k) => { const c = document.createElement('canvas'); c.width = w / k; c.height = h / k; return c; }), pen = paper.getContext('2d')!, glow = lamp.getContext('2d')!; fill(glow, '#000');
  const shelves: { x: number; y: number }[] = []; let next = 0;
  for (const c of list.sort((a, b) => b.h - a.h)) {
    let shelf = shelves.find((q) => q.x + c.w <= w); if (!shelf) { shelves.push((shelf = { x: 0, y: next })); next += c.h + 2; } const { x, y } = shelf; shelf.x += c.w + 2;
    pen.save(); pen.beginPath(); pen.rect(x, y, c.w, c.h); pen.clip(); pen.translate(x, y); c.draw(pen, c.w, c.h); pen.restore();
    if (c.night) { glow.save(); glow.globalAlpha = 1; glow.beginPath(); glow.rect(x / 2, y / 2, c.w / 2, c.h / 2); glow.clip(); glow.translate(x / 2, y / 2); glow.scale(0.5, 0.5); c.night(glow, c.w, c.h); glow.restore(); } else if (c.shine > 0) { glow.globalAlpha = c.shine; glow.drawImage(paper, x, y, c.w, c.h, x / 2, y / 2, c.w / 2, c.h / 2); } else if (c.shine < 0) { glow.globalAlpha = 1; fill(glow, '#4a3d2a', x / 2, y / 2, c.w / 2, c.h / 2); }
    cells.set(c.name, [(x + c.edge) / w, 1 - (y + c.h - c.edge) / h, (x + c.w - c.edge) / w, 1 - (y + c.edge) / h]);
  }
  return [paper, lamp].map((c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; });
}

const cells = new Map<string, Cell>();
/** Cells whose middle is 2.4 metres and goes on without a seam on all sides. */
const TILES = new Set(['conc', 'indoor', 'block', 'lit', 'pave', 'tile', 'floor', 'louvre', 'steps']);
/** Cells that take the colour of what is painted with them. */
const TINTED = new Set([...TILES, 'plain', 'pale', 'frost', 'n3720']);
let sheet: THREE.MeshStandardMaterial | undefined;
function painted(): THREE.MeshStandardMaterial {
  if (sheet) return sheet;
  const list: Parameters<typeof lay>[2] = [], cell = (name: string, w: number, h: number, shine: number, draw: Draw, edge = 1, night?: Draw) => list.push({ name, w, h, shine, draw, edge, night }), M = 20, K = 160, T = K + 2 * M;
  const spots = (p: Pen, w: number, h: number, n: number, r: number, dark: string, light: string) => { for (let i = 0; i < n; i++) { p.fillStyle = i % 2 ? dark : light; p.beginPath(); p.arc(luck(i, 1) * w, luck(i, 2) * h, r * (0.4 + luck(i, 3)), 0, 7); p.fill(); } };
  const paint: Draw = (p, w, h) => { fill(p, '#f1f0ee'); spots(p, w, h, 90, 26, 'rgba(120,115,105,.035)', 'rgba(255,255,255,.05)'); };
  cell('plain', 128, 200, 0, paint); cell('pale', 128, 200, -1, paint);
  /** Stones in rows: n rows and m in each, moved by a part of a stone from row to row. */
  const rows = (n: number, m: number, shift: number, one: (x: number, y: number, w: number, h: number, k: number) => void) => { for (let j = -n; j < 2 * n; j++) for (let i = -m; i < 2 * m; i++) one(M + ((i + (Math.abs(j) % 2) * shift) * K) / m, M + (j * K) / n, K / m, K / n, luck((i + m) % m, (j + n) % n)); };
  const cast: Draw = (p) => { fill(p, '#e6e4df'); rows(2, 1, 0, (x, y, w, h, k) => { fill(p, k > 0.5 ? 'rgba(90,86,78,.05)' : 'rgba(255,255,255,.12)', x, y, w, h); fill(p, 'rgba(70,68,62,.3)', x, y, w, 1.1); fill(p, 'rgba(70,68,62,.3)', x, y, 1.1, h); for (const u of [0.25, 0.75]) { p.fillStyle = 'rgba(70,68,62,.34)'; p.beginPath(); p.arc(x + w * u, y + h / 2, 1.3, 0, 7); p.fill(); } }); };
  cell('conc', T, T, 0, cast, M); cell('indoor', T, T, 0, cast, M, (p) => { fill(p, '#57492f'); rows(2, 1, 0, (x, y, w) => { fill(p, '#3b3120', x, y, w, 1.4); fill(p, '#3b3120', x, y, 1.4, 200); }); });
  const blocks: Draw = (p) => { fill(p, '#c9c7c1'); rows(12, 6, 0.5, (x, y, w, h, k) => { fill(p, `rgba(${k > 0.5 ? '255,255,255' : '80,76,70'},${0.05 + 0.14 * luck(k, 2)})`, x + 1, y + 1, w - 1, h - 1); fill(p, 'rgba(84,80,74,.55)', x, y, w, 1.2); fill(p, 'rgba(84,80,74,.55)', x, y, 1.2, h); }); };
  cell('block', T, T, 0, blocks, M); cell('lit', T, T, 0, blocks, M, (p) => { fill(p, '#2a2216'); rows(12, 6, 0.5, (x, y, w, h, k) => fill(p, k > 0.5 ? '#54452d' : '#483b27', x + 1, y + 1, w - 1, h - 1)); });
  cell('pave', T, T, 0.2, (p) => { fill(p, '#a98d7b'); rows(4, 2, 0, (x, y, w, h, k) => { fill(p, ['#b1907c', '#a5806c', '#b39a86', '#a88a79'][Math.floor(k * 4)], x, y, w, h); fill(p, 'rgba(70,55,48,.42)', x, y, w, 1); fill(p, 'rgba(70,55,48,.42)', x, y, 1, h); }); }, M);
  const slabs: Draw = (p) => { fill(p, '#96989a'); rows(8, 4, 0, (x, y, w, h, k) => { fill(p, ['#9b9d9f', '#92959a', '#a1a2a2', '#8e9092'][Math.floor(k * 4)], x, y, w, h); fill(p, 'rgba(52,54,58,.5)', x, y, w, 1); fill(p, 'rgba(52,54,58,.5)', x, y, 1, h); }); };
  // The same slabs under a roof with lamps.
  cell('tile', T, T, 0, slabs, M); cell('floor', T, T, 0, slabs, M, (p) => { fill(p, '#3f3626'); rows(8, 4, 0, (x, y, w, h, k) => fill(p, ['#6b5d42', '#62553c', '#716346', '#5d5139'][Math.floor(k * 4)], x + 1, y + 1, w - 1, h - 1)); });
  cell('louvre', T, T, 0, (p) => { fill(p, '#73777a'); rows(14, 2, 0, (x, y, w, h) => { fill(p, '#c9cdcf', x, y, w, h * 0.55); fill(p, '#3c4043', x, y + h * 0.72, w, h * 0.28); fill(p, '#dde0e1', x, y, 4, h); }); }, M);
  cell('steps', T, T, 0, (p) => { fill(p, '#6f7376'); rows(8, 2, 0, (x, y, w, h) => { fill(p, '#94989a', x, y, w, h * 0.6); fill(p, '#3a3d40', x, y + h * 0.6, w, h * 0.4); fill(p, '#d9a928', x, y, w, 1.6); }); }, M);
  // The rough yellow strip along the edge of a platform, 2.4 by 0.6 metres.
  cell('edge', 162, 44, 0, (p, w, h) => { fill(p, '#dba335'); for (let i = 0; i < 40; i++) for (let j = 0; j < 10; j++) { p.fillStyle = 'rgba(120,76,8,.42)'; p.beginPath(); p.arc(3 + i * 4, 4 + j * 4, 1.3, 0, 7); p.fill(); } for (let i = 0; i < 5; i++) fill(p, 'rgba(90,60,10,.5)', i * 40, 0, 1, h); fill(p, 'rgba(90,60,10,.35)', 0, 0, w, 1); });
  // Frosted panes with a lamp behind them, and the red lanterns by the busway.
  cell('frost', 90, 130, 0.95, (p, w, h) => { const g = p.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#d3e3dc'); g.addColorStop(0.55, '#e6efe6'); g.addColorStop(1, '#fbfbea'); p.fillStyle = g; p.fillRect(0, 0, w, h); }, 1, (p, w, h) => {
    const g = p.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8f8a4c'); g.addColorStop(0.45, '#9c9756'); g.addColorStop(1, '#e2dba0'); p.fillStyle = g; p.fillRect(0, 0, w, h);
    for (const [x, r] of [[0, 0.8], [w, 0.8], [w / 2, 0.55]]) { const c = p.createRadialGradient(x, h, 2, x, h, w * r); c.addColorStop(0, 'rgba(255,246,206,.85)'); c.addColorStop(1, 'rgba(255,246,206,0)'); p.fillStyle = c; p.fillRect(0, 0, w, h); }
  });
  cell('lantern', 70, 170, 0.9, (p) => { fill(p, '#b3261d'); for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) { const g = p.createLinearGradient(0, j * 41, 0, j * 41 + 40); g.addColorStop(0, '#f7ead0'); g.addColorStop(1, '#fffaf0'); p.fillStyle = g; p.fillRect(6 + i * 31, 6 + j * 41, 27, 35); } });
  Object.entries({ warm: '#ffe2ab', white: '#fff8ea', amber: '#ffae38', red: '#ff2a18' }).forEach(([n, c]) => cell(n, 26, 34, 1, (p) => fill(p, c), 8));
  // Machines for tickets, a map of the line and two posters of our own.
  cell('ticket', 84, 160, 0.4, (p, w, h) => { fill(p, '#16375f'); round(p, '#eef0ef', 5, 24, w - 10, h - 32, 4); write(p, 'TICKETS', w / 2, 13, 12, '#fff'); round(p, '#0e2333', 13, 34, 42, 32, 2); round(p, '#5fc3e8', 16, 37, 36, 26, 1); fill(p, '#fff', 20, 42, 22, 3); fill(p, '#fff', 20, 49, 28, 3); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) fill(p, '#9aa3a8', 60 + i * 5, 38 + j * 6, 4, 4); fill(p, '#20262b', 14, 76, 22, 5); fill(p, '#20262b', 46, 76, 22, 5); round(p, '#2a3036', 14, 90, 56, 18, 3); p.fillStyle = '#1f8f86'; p.beginPath(); p.moveTo(5, 134); p.bezierCurveTo(26, 110, 50, 146, w - 5, 116); p.lineTo(w - 5, h - 8); p.lineTo(5, h - 8); p.fill(); });
  cell('map', 110, 160, 0.4, (p, w) => { fill(p, '#f4f4ef'); fill(p, '#16375f', 0, 0, w, 22); write(p, '1 LINE', w / 2, 12, 13, '#fff'); fill(p, '#2f9a4c', 27, 32, 5, 118); for (let i = 0; i < 14; i++) { p.fillStyle = '#fff'; p.strokeStyle = '#22303a'; p.lineWidth = 1.4; p.beginPath(); p.arc(29.5, 34 + i * 8.7, 2.9, 0, 7); p.fill(); p.stroke(); fill(p, '#59636a', 40, 32.5 + i * 8.7, 24 + 34 * luck(i, 6), 3); } });
  for (let n = 0; n < 2; n++) cell(`poster${n}`, 100, 150, 0.4, (p, w, h) => { const [a, b, c] = [['#1d3f5c', '#f0c558', '#e9e6d8'], ['#e9e1cd', '#2f6e6a', '#c6502f']][n]; fill(p, a); p.fillStyle = b; if (n) for (let k = 0; k < 5; k++) { p.fillStyle = k % 2 ? c : b; p.beginPath(); p.moveTo(6 + k * 14, 100); p.lineTo(30 + k * 14, 34 + 14 * luck(k)); p.lineTo(54 + k * 14, 100); p.fill(); } else { p.beginPath(); p.arc(64, 48, 22, 0, 7); p.fill(); p.fillStyle = c; p.beginPath(); p.moveTo(0, 100); p.quadraticCurveTo(50, 62, 100, 96); p.lineTo(100, 106); p.lineTo(0, 106); p.fill(); } fill(p, n ? '#2b2a28' : c, 10, 115, w - 20, 9); fill(p, n ? '#2b2a28' : c, 10, 130, w - 44, 5); fill(p, '#00000022', 0, h - 4, w, 4); });
  // Names in plain letters on dark boards.
  const name = (id: string, w: number, h: number, big: string, small = '', size = 25) => cell(id, w, h, 0.62, (p) => { fill(p, '#7a5a3c'); fill(p, '#14202d', 2, 2, w - 4, h - 4); const y = small ? h * 0.36 : h / 2 + 1; train(p, 26, h / 2, Math.min(34, h * 0.68), '#f5f5f0', '#14202d'); write(p, big, 50 + (w - 58) / 2, y, size, '#fbfbf6', w - 64); if (small) write(p, small, 50 + (w - 58) / 2, h * 0.72, size * 0.62, '#dfe4e6', w - 64); });
  name('sodo', 270, 66, 'SODO Station', 'S Lander St'); name('baker', 330, 44, 'Mount Baker Station'); name('uw', 330, 66, 'University of Washington', 'Station', 23); name('hill', 320, 48, 'Capitol Hill Station');
  const way = (id: string, words: string) => cell(id, 250, 38, 0.6, (p, w, h) => { fill(p, '#14202d'); p.fillStyle = '#2f9a4c'; p.beginPath(); p.arc(22, h / 2, 13, 0, 7); p.fill(); write(p, '1', 22, h / 2 + 1, 17, '#fff'); write(p, words, 44, h / 2 + 1, 18, '#fbfbf6', w - 80, 'left'); write(p, '→', w - 20, h / 2, 22, '#fbfbf6'); });
  way('north', 'Lynnwood'); way('south', 'Airport / Federal Way');
  const led = (id: string, a: string, b: string) => cell(id, 270, 58, 1, (p, w, h) => { fill(p, '#060504'); write(p, a, 8, 18, 19, '#ffa726', w - 16, 'left', 'bold {}px Menlo, Courier New, monospace'); write(p, b, 8, 41, 19, '#ffa726', w - 16, 'left', 'bold {}px Menlo, Courier New, monospace'); for (let i = 0; i < w; i += 3) fill(p, 'rgba(0,0,0,.38)', i, 0, 1, h); for (let i = 0; i < h; i += 3) fill(p, 'rgba(0,0,0,.38)', 0, i, w, 1); });
  led('led0', '1 LINE  LYNNWOOD    2 MIN', '1 LINE  LYNNWOOD    9 MIN'); led('led1', '1 LINE  FEDERAL WAY 4 MIN', 'GO HAWKS - GAME DAY TRAINS');
  for (const n of ['3720', '1827', '935', '140']) cell(`n${n}`, 62, 30, n === '3720' ? 0 : 0.4, (p, w, h) => { fill(p, n === '3720' ? '#f1f0ee' : '#14202d'); write(p, n, w / 2, h / 2 + 1, 20, n === '3720' ? '#2a2f33' : '#fbfbf6', w - 6); });
  cell('blade', 60, 84, 0.8, (p, w) => { fill(p, '#143a6b'); train(p, w / 2, 32, 44, '#fff', '#143a6b'); write(p, 'LINK', w / 2, 70, 18, '#fff'); });
  cell('rail', 210, 28, 0, (p, w, h) => { fill(p, '#f4f4f0'); write(p, 'RAILROAD', 50, h / 2 + 1, 16, '#15171a', 84); write(p, 'CROSSING', w - 50, h / 2 + 1, 16, '#15171a', 84); });
  cell('two', 66, 52, 0, (p, w) => { fill(p, '#f4f4f0'); write(p, '2', w / 2, 17, 23, '#15171a'); write(p, 'TRACKS', w / 2, 39, 13, '#15171a', 58); });
  // Bright rooms: metal panels with a line of lamps, and a plain red and white wall.
  cell('room', 200, 130, 0.72, (p, w, h) => { const g = p.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fff3d6'); g.addColorStop(0.3, '#ddd8cb'); g.addColorStop(1, '#a9a69d'); p.fillStyle = g; p.fillRect(0, 0, w, h); for (let i = 1; i < 6; i++) fill(p, 'rgba(70,66,60,.4)', (i * w) / 6, 0, 1.2, h); fill(p, 'rgba(70,66,60,.4)', 0, h * 0.42, w, 1.2); fill(p, '#fffaf0', 0, 6, w, 5); }, 1, (p, w, h) => {
    // Lamps along the ceiling throw their light down the wall.
    fill(p, '#6f5c38'); for (const x of [w * 0.25, w * 0.75]) { const c = p.createRadialGradient(x, 0, 4, x, h * 0.2, h * 0.95); c.addColorStop(0, '#ffeab8'); c.addColorStop(0.4, 'rgba(236,206,142,.85)'); c.addColorStop(1, 'rgba(150,122,74,0)'); p.fillStyle = c; p.fillRect(0, 0, w, h); }
    for (let i = 1; i < 6; i++) fill(p, 'rgba(50,40,24,.5)', (i * w) / 6, 0, 1.2, h); fill(p, 'rgba(50,40,24,.5)', 0, h * 0.42, w, 1.2); fill(p, '#fff3d2', 0, 6, w, 5);
  });
  cell('stripes', 130, 130, 0.72, (p, w, h) => { fill(p, '#c4281f'); p.fillStyle = '#f6f1e6'; for (let i = -2; i < 4; i++) { const x = (i * w) / 3; p.beginPath(); p.moveTo(x - 30, h); p.lineTo(x + 34, 0); p.lineTo(x + 50, 0); p.lineTo(x - 14, h); p.fill(); } });
  const [map, emissiveMap] = lay(1024, 1024, list, cells);
  sheet = new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.2, vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
  sheet.addEventListener('dispose', () => emissiveMap.dispose());
  return sheet;
}
/** Real panes one can look through. At night the rooms behind them give them some light. */
let panes: THREE.MeshStandardMaterial | undefined;
const pane = () => (panes ??= new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, forceSinglePass: true, roughness: 0.07, metalness: 0.5, envMapIntensity: 1.3, side: THREE.DoubleSide, emissive: 0xffd9a0, emissiveIntensity: 0 }));
/** The underside of milky roofs. The sky shines through them, so by day they are the brightest thing one sees from below. */
let panels: THREE.MeshBasicMaterial | undefined;
const panel = () => (panels ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.FrontSide }));
const DUSK = new THREE.Color(0.2, 0.165, 0.11);
const evening = (_o: THREE.Object3D, _t: number, night: number) => { painted().emissiveIntensity = 0.2 + 0.95 * night; pane().emissiveIntensity = 0.13 * night; panel().color.setRGB(2.6, 2.6, 2.6).lerp(DUSK, night); };

// ---- Walls, frames and rods, gathered into one mesh per material. ----

type Kind = 'sheet' | 'pane' | 'panel' | 'brick' | 'steel';
/** What one can see through. */
const SEEN = new Set<Kind>(['pane', 'panel']);
interface List { p: number[]; n: number[]; c: number[]; t: number[] }
type Rect = [number, number, number, number];
const tints = new Map<number, P3>();
const tint = (c: number) => { let t = tints.get(c); if (!t) { const k = new THREE.Color(c); tints.set(c, (t = [k.r, k.g, k.b])); } return t; };

/**
 * Everything is drawn as seen by somebody in front of it: x to the right, y up, z towards the one who looks.
 * Points of the map are metres east and south; on() goes to a wall, half() to one side of the tracks, sub() turns about a point.
 */
class Work {
  private lists: Record<Kind, List> = { sheet: { p: [], n: [], c: [], t: [] }, pane: { p: [], n: [], c: [], t: [] }, panel: { p: [], n: [], c: [], t: [] }, brick: { p: [], n: [], c: [], t: [] }, steel: { p: [], n: [], c: [], t: [] } };
  private f: [ox: number, oz: number, ax: number, az: number, bx: number, bz: number]; private count = 0;
  constructor(mid: P2 = [0, 0], look = 0) { painted(); const c = Math.cos((look * pi) / 180), s = Math.sin((look * pi) / 180); this.f = [-(mid[0] * c + mid[1] * s), -(mid[1] * c - mid[0] * s), c, -s, s, c]; }
  map = ([x, z]: P2): P2 => { const [ox, oz, ax, az, bx, bz] = this.f; return [ox + x * ax + z * bx, oz + x * az + z * bz]; };
  private in(f: Work['f'], what: () => void) { const keep = this.f; this.f = f; what(); this.f = keep; return this; }
  on(a: P2, b: P2, what: (l: number) => void) { const [x, z] = this.map(a), [u, v] = this.map(b), l = Math.hypot(u - x, v - z), c = (u - x) / l, s = (v - z) / l; return this.in([x, z, c, s, -s, c], () => what(l)); }
  /** x along the tracks, z outwards from the middle of a track. way: to which side. */
  half(at: number, way: number, what: () => void) { const [x, z] = this.map([0, at]), [, , ax, az, bx, bz] = this.f; return this.in([x, z, ax, az, bx * way, bz * way], what); }
  sub(x: number, z: number, turn: number, what: () => void) { const [ox, oz] = this.map([x, z]), [, , ax, az, bx, bz] = this.f, c = Math.cos((turn * pi) / 180), s = Math.sin((turn * pi) / 180); return this.in([ox, oz, c * ax + s * bx, c * az + s * bz, c * bx - s * ax, c * bz - s * az], what); }
  /** Four corners against the clock from the lower left, and which part of the sheet they show. */
  private four(kind: Kind, t: P3, alpha: number, q: P3[], [u0, v0, u1, v1]: Rect, ns?: P3[], swap = true) {
    const l = this.lists[kind], [ox, oz, ax, az, bx, bz] = this.f, turned = ax * bz - az * bx < 0, at = ([x, y, z]: P3): P3 => [ox + x * ax + z * bx, y, oz + x * az + z * bz], one = q[3] === q[2] || q[3] === q[0], order = turned ? (one ? [0, 2, 1] : [0, 3, 2, 0, 2, 1]) : one ? [0, 1, 2] : [0, 1, 2, 0, 2, 3], w = q.map(at);
    if (turned && swap) [u0, u1] = [u1, u0]; const uv = [u0, v0, u1, v0, u1, v1, u0, v1]; let n: P3 = [0, 1, 0];
    if (!ns) { const [a, , c] = w, i = Math.abs(w[1][0] - a[0]) + Math.abs(w[1][1] - a[1]) + Math.abs(w[1][2] - a[2]) < 1e-6 ? 3 : 1, b = w[i], d = i === 3 ? c : w[3], e = i === 3 ? c : b, g = i === 3 ? w[3] : d, h = turned ? -1 : 1; const x = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], y = [g[0] - a[0], g[1] - a[1], g[2] - a[2]]; if (Math.abs(y[0]) + Math.abs(y[1]) + Math.abs(y[2]) < 1e-6) { y[0] = c[0] - a[0]; y[1] = c[1] - a[1]; y[2] = c[2] - a[2]; } n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; const k = (Math.hypot(...n) || 1) * h; n = [n[0] / k, n[1] / k, n[2] / k]; }
    for (const i of order) { const m = ns ? [ns[i][0] * ax + ns[i][2] * bx, ns[i][1], ns[i][0] * az + ns[i][2] * bz] : n; l.p.push(...w[i]); l.n.push(m[0], m[1], m[2]); if (SEEN.has(kind)) l.c.push(t[0], t[1], t[2], alpha); else l.c.push(t[0], t[1], t[2]); if (kind === 'sheet') l.t.push(uv[i * 2], uv[i * 2 + 1]); }
  }
  quad(col: number, a: P3, b: P3, c: P3, d: P3, cell = '', kind: Kind = 'sheet', ns?: P3[]) {
    let r: Rect = [0, 0, 0, 0];
    if (kind === 'sheet') {
      r = cells.get(cell || 'plain')!;
      // Plain paint shows a small part of its cell, another one each time.
      if (!cell || cell === 'plain' || cell === 'pale') { const i = this.count++, [u, v, s, t] = r, w = Math.min(1, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 9), h = Math.min(1, Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / 9), x = u + (s - u) * (1 - w) * luck(i), y = v + (t - v) * (1 - h) * luck(i, 2); r = [x, y, x + (s - u) * w, y + (t - v) * h]; }
    }
    this.four(kind, tint(cell && !TINTED.has(cell) ? 0xffffff : col), 1, [a, b, c, d], r, ns); return this;
  }
  glass(col: number, alpha: number, a: P3, b: P3, c: P3, d: P3) { this.four('pane', tint(col), alpha, [a, b, c, d], [0, 0, 0, 0]); return this; }
  /** The underside of a roof that lets light through, a little below its corners. */
  shade(col: number, alpha: number, a: P3, b: P3, c: P3, d: P3) { const [e, f, g, h] = [a, d, c, b].map(([x, y, z]): P3 => [x, y - 0.015, z]); this.four('panel', tint(col), alpha, [e, f, g, h], [0, 0, 0, 0]); return this; }
  /** The same thing n times, each a step farther on: the first is built, the others are copies of it. */
  row(n: number, dx: number, dy: number, what: () => void) {
    const [, , ax, az] = this.f, all = Object.values(this.lists), from = all.map((l) => [l.p.length, l.n.length, l.c.length, l.t.length]); what();
    const to = all.map((l) => [l.p.length, l.n.length, l.c.length, l.t.length]);
    for (let k = 1; k < n; k++) all.forEach((l, i) => { const [p, m, c, t] = from[i], [P_, N_, C_, T_] = to[i]; for (let j = p; j < P_; j += 3) l.p.push(l.p[j] + k * dx * ax, l.p[j + 1] + k * dy, l.p[j + 2] + k * dx * az); for (let j = m; j < N_; j++) l.n.push(l.n[j]); for (let j = c; j < C_; j++) l.c.push(l.c[j]); for (let j = t; j < T_; j++) l.t.push(l.t[j]); });
    return this;
  }
  /** A large surface in squares of 2.4 metres. at: where a point of the surface is. */
  tiled(cell: string, col: number, p0: number, p1: number, q0: number, q1: number, at: (p: number, q: number) => P3) {
    const [u, v, s, t] = cells.get(cell)!, k = 2.4;
    for (let i = Math.floor(p0 / k); i * k < p1 - 1e-4; i++) for (let j = Math.floor(q0 / k); j * k < q1 - 1e-4; j++) { const a = Math.max(p0, i * k), b = Math.min(p1, i * k + k), c = Math.max(q0, j * k), d = Math.min(q1, j * k + k); if (b - a > 1e-3 && d - c > 1e-3) this.four('sheet', tint(col), 1, [at(a, c), at(b, c), at(b, d), at(a, d)], [u + (s - u) * (a / k - i), v + (t - v) * (c / k - j), u + (s - u) * (b / k - i), v + (t - v) * (d / k - j)], undefined, false); }
    return this;
  }
  flat(col: number, x0: number, x1: number, y0: number, y1: number, z = 0, cell = '', kind: Kind = 'sheet') { return TILES.has(cell) ? this.tiled(cell, col, x0, x1, y0, y1, (p, q) => [p, q, z]) : this.quad(col, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], cell, kind); }
  level(col: number, x0: number, x1: number, z0: number, z1: number, y: number, cell = '', kind: Kind = 'sheet') { return TILES.has(cell) ? this.tiled(cell, col, x0, x1, -z1, -z0, (p, q) => [p, y, -q]) : this.quad(col, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], cell, kind); }
  /** The paving of a hall. y: how high it lies at each place, so that it meets the pavement at its door. */
  paving(col: number, x0: number, x1: number, z0: number, z1: number, y: (x: number, z: number) => number) { return this.tiled('floor', col, x0, x1, -z1, -z0, (p, q) => [p, y(p, -q), -q]); }
  /** A block. faces: f front, k back, l left, r right, t top, b bottom. */
  box(col: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, faces = 'fklrt', cell = '', kind: Kind = 'sheet') {
    const tile = TILES.has(cell);
    for (const f of faces) {
      if (f === 'f') this.flat(col, x0, x1, y0, y1, z1, cell, kind); else if (f === 'k') { if (tile) this.tiled(cell, col, -x1, -x0, y0, y1, (p, q) => [-p, q, z0]); else this.quad(col, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], cell, kind); }
      else if (f === 'l') { if (tile) this.tiled(cell, col, z0, z1, y0, y1, (p, q) => [x0, q, p]); else this.quad(col, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], cell, kind); }
      else if (f === 'r') { if (tile) this.tiled(cell, col, -z1, -z0, y0, y1, (p, q) => [x1, q, -p]); else this.quad(col, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], cell, kind); }
      else if (f === 't') this.level(col, x0, x1, z0, z1, y1, cell, kind); else this.quad(col, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], tile ? '' : cell, kind);
    }
    return this;
  }
  /** An outline drawn out from e0 to e1. at: where its points are. */
  cut(col: number, ring: P2[], e0: number, e1: number, at: (p: number, q: number, e: number) => P3, kind: Kind = 'sheet', edge = col) {
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring.map(([x, y]) => new THREE.Vector2(x, y)), [])) for (const e of [e0, e1]) { const c = at(...ring[k], e); this.quad(col, at(...ring[i], e), at(...ring[j], e), c, c, '', kind); }
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; this.quad(edge, at(...a, e1), at(...a, e0), at(...b, e0), at(...b, e1), '', kind); }); return this;
  }
  /** An outline in x and y, from z0 to z1. */
  plate(col: number, ring: P2[], z0: number, z1: number, kind: Kind = 'sheet', edge = col) { return this.cut(col, ring, z0, z1, (p, q, e) => [p, q, e], kind, edge); }
  /** An outline in z and y, from x0 to x1. */
  rib(col: number, ring: P2[], x0: number, x1: number, kind: Kind = 'sheet') { return this.cut(col, ring, x0, x1, (p, q, e) => [e, q, p], kind); }
  /** A straight rod. */
  bar(col: number, a: P3, b: P3, r = 0.02, n = 4, cell = '') {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(...(Math.abs(d.y) > 0.9 ? [1, 0, 0] as P3 : [0, 1, 0] as P3)).cross(d).normalize(), t = d.clone().cross(s), out = (i: number): P3 => { const c = Math.cos((i / n) * tau), e = Math.sin((i / n) * tau); return [s.x * c + t.x * e, s.y * c + t.y * e, s.z * c + t.z * e]; }, at = (p: P3, o: P3): P3 => [p[0] + o[0] * r, p[1] + o[1] * r, p[2] + o[2] * r];
    for (let i = 0; i < n; i++) { const o = out(i), q = out(i + 1); this.quad(col, at(a, o), at(a, q), at(b, q), at(b, o), cell, 'sheet', [o, q, q, o]); } return this;
  }
  /** A round body around x, z: radius and height from the bottom up. */
  turn(col: number, x: number, z: number, line: P2[], n = 8, cell = '') {
    for (let k = 1; k < line.length; k++) { const [r0, y0] = line[k - 1], [r1, y1] = line[k], s = Math.hypot(y1 - y0, r0 - r1) || 1, up = (r0 - r1) / s, o = (y1 - y0) / s;
      for (let i = 0; i < n; i++) { const [a, b] = [-(i / n) * tau, -((i + 1) / n) * tau], [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)], na: P3 = [ca * o, up, sa * o], nb: P3 = [cb * o, up, sb * o]; this.quad(col, [x + ca * r0, y0, z + sa * r0], [x + cb * r0, y0, z + sb * r0], [x + cb * r1, y1, z + sb * r1], [x + ca * r1, y1, z + sa * r1], cell, 'sheet', [na, nb, nb, na]); } }
    return this;
  }
  disc(col: number, x: number, y: number, z: number, r: number, n = 10, cell = '') { for (let i = 0; i < n; i++) { const [a, b] = [(i / n) * tau, ((i + 1) / n) * tau], c: P3 = [x, y, z]; this.quad(col, c, [x + Math.cos(a) * r, y + Math.sin(a) * r, z], [x + Math.cos(b) * r, y + Math.sin(b) * r, z], c, cell); } return this; }
  /** A board with a picture on both sides. */
  sign(cell: string, x: number, y: number, z: number, w: number, h: number, turn = 0, thick = 0.1, back = cell) { return this.sub(x, z, turn, () => { this.box(IRON, -w / 2, w / 2, y - h / 2, y + h / 2, -thick / 2, thick / 2, 'lrtb'); this.flat(0, -w / 2, w / 2, y - h / 2, y + h / 2, thick / 2, cell); this.sub(0, 0, 180, () => this.flat(0, -w / 2, w / 2, y - h / 2, y + h / 2, thick / 2, back)); }); }
  /** A wall of panes: posts and rails in front of glass. */
  panes(x0: number, x1: number, y0: number, y1: number, z: number, o: { col: number; alpha: number; frame: number; nx: number; ys?: number[]; wide?: number; deep?: number }) {
    const { col, alpha, frame, nx, ys = [], wide = 0.07, deep = 0.12 } = o; this.glass(col, alpha, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]);
    for (const x of span(x0, x1, nx)) this.box(frame, x - wide / 2, x + wide / 2, y0, y1, z - deep / 2, z + deep / 2, 'fklr'); for (const y of [y0, ...ys, y1]) this.box(frame, x0, x1, y - wide / 2, y + wide / 2, z - deep / 2 + 0.01, z + deep / 2 - 0.01, 'fktb'); return this;
  }
  /** A railing with upright bars, or with lines along it. */
  rail(x0: number, x1: number, y: number, z: number, col = IRON, bars = 0.16, high = 1.07) {
    const n = Math.max(1, Math.round((x1 - x0) / 2)); for (const x of span(x0, x1, n)) this.box(col, x - 0.03, x + 0.03, y, y + high, z - 0.03, z + 0.03, 'fklr'); this.box(col, x0, x1, y + high - 0.05, y + high, z - 0.03, z + 0.03, 'fktb');
    if (bars) { this.box(col, x0, x1, y + 0.1, y + 0.14, z - 0.015, z + 0.015, 'fk'); this.row(Math.ceil((x1 - x0 - bars - 0.05) / bars), bars, 0, () => this.flat(col, x0 + bars - 0.012, x0 + bars + 0.012, y + 0.12, y + high - 0.04, z)); } else for (let k = 1; k < 6; k++) this.box(col, x0, x1, y + (k * high) / 6 - 0.012, y + (k * high) / 6 + 0.012, z - 0.012, z + 0.012, 'fkt'); return this;
  }
  /** The railing of a bridge between two points that may differ in height: close flat bars under a round top. */
  guard(a: P3, b: P3, col: number, gap = 0.12, high = 1.1) {
    return this.on([a[0], a[2]], [b[0], b[2]], (l) => {
      const up = (b[1] - a[1]) / l, y = a[1], n = Math.max(1, Math.round(l / gap)), posts = Math.max(1, Math.round(l / 2)), k = l / n;
      this.row(n, k, up * k, () => this.quad(col, [k / 2 - 0.02, y + 0.1, 0], [k / 2 + 0.02, y + 0.1, 0], [k / 2 + 0.02, y + high - 0.03, 0], [k / 2 - 0.02, y + high - 0.03, 0]));
      this.row(posts + 1, l / posts, (up * l) / posts, () => this.box(col, -0.03, 0.03, y - 0.05, y + high, -0.05, 0.03, 'fklr'));
      for (const [h, r] of [[high, 0.035], [0.1, 0.02]]) this.bar(col, [0, y + h, 0], [l, y + up * l + h, 0], r, 5);
    });
  }
  /** Steps of concrete that climb away from whoever stands in front, between two cheeks. */
  stair(col: number, x0: number, x1: number, z0: number, y0: number, z1: number, y1: number) {
    const n = Math.round((y1 - y0) / 0.16), h = (y1 - y0) / n, t = (z0 - z1) / n;
    for (let i = 0; i < n; i++) this.flat(0x8f8d86, x0, x1, y0 + i * h, y0 + (i + 1) * h, z0 - i * t, 'pale').level(col, x0, x1, z0 - (i + 1) * t, z0 - i * t, y0 + (i + 1) * h, 'pale').level(0x55585a, x0, x1, z0 - i * t - 0.05, z0 - i * t, y0 + (i + 1) * h + 0.004);
    this.quad(0x85837d, [x0, y0 - 0.4, z0], [x0, y1 - 0.4, z1], [x1, y1 - 0.4, z1], [x1, y0 - 0.4, z0]); return this;
  }
  bench(x: number, y: number, z: number) { for (const u of [-0.7, 0.7]) this.box(IRON, x + u - 0.05, x + u + 0.05, y, y + 0.42, z - 0.06, z + 0.06, 'fklr'); for (const v of [-0.2, -0.07, 0.06]) this.box(IRON, x - 0.95, x + 0.95, y + 0.42, y + 0.46, z + v, z + v + 0.11, 'fktb'); return this; }
  /** The yellow posts where one holds a card. */
  reader(x: number, y: number, z: number) { this.turn(SAFETY, x, z, [[0.13, y], [0.07, y + 0.06], [0.06, y + 1.02]], 7, 'pale'); return this.box(SAFETY, x - 0.12, x + 0.12, y + 1, y + 1.3, z - 0.07, z + 0.09, 'fklrtb', 'pale').flat(0, x - 0.08, x + 0.08, y + 1.08, y + 1.22, z + 0.095, 'amber'); }
  /** Walls around an outline on the map and a flat roof. The outline goes round as seen from above, with the clock on the map (x east, z south). */
  mass(col: number, ring: P2[], y0: number, y1: number, cell: string, lid = 0x6f6c66, skip: number[] = []) {
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; if (!skip.includes(i)) this.on(b, a, (l) => this.flat(col, 0, l, y0, y1, 0, cell)); });
    for (const t of THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), [])) { const [a, b, c] = t.map((k): P3 => [ring[k][0], y1 - 0.25, ring[k][1]]); this.quad(lid, a, c, b, b); } return this;
  }
  done(): THREE.Group {
    const g = new THREE.Group();
    for (const [k, l] of Object.entries(this.lists) as [Kind, List][]) {
      if (!l.p.length) continue; const b = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', l.p, 3], ['normal', l.n, 3], ['color', l.c, SEEN.has(k) ? 4 : 3]] as const) b.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
      if (k === 'sheet') b.setAttribute('uv', new THREE.Float32BufferAttribute(l.t, 2)); const m = k === 'sheet' ? new THREE.Mesh(b, painted()) : k === 'pane' ? new THREE.Mesh(b, pane()) : k === 'panel' ? new THREE.Mesh(b, panel()) : made([b], k); m.castShadow = !SEEN.has(k); m.receiveShadow = true; m.name = k; m.renderOrder = k === 'pane' ? 2 : k === 'panel' ? 1 : 0; g.add(m);
    }
    return g;
  }
}

// ---- The trains. ----

const LIVERY = new Map<string, Cell>(), HALF = 14.3, CAR = 29, CARS = 3, LONG = CAR * CARS;
let coat: THREE.MeshStandardMaterial | undefined;
/** White with a blue skirt and a green wave. One side of half a car, its front, and plain paint. */
function livery(): THREE.MeshStandardMaterial {
  if (coat) return coat;
  const PX = 1022 / HALF, TOP = 3.42, list: Parameters<typeof lay>[2] = [], rough: [number, number, number, number, number][] = [];
  /** Somebody behind the glass: hair, neck, shoulders, and sometimes an arm that holds on. u, v: the middle of the head. */
  const somebody = (p: Pen, u: number, v: number, seed: number, hold: boolean) => {
    const r = 6.4 + luck(seed, 61), coat = ['#1b1f24', '#2a2624', '#1c2833', '#2b2f2c', '#33302c', '#222033'][Math.floor(luck(seed, 62) * 6)], skin = ['#6e5a4c', '#57463a', '#7a6656', '#45372e'][Math.floor(luck(seed, 63) * 4)], hair = ['#15120f', '#2a1f17', '#3b3128', '#1c1a1a'][Math.floor(luck(seed, 64) * 4)], q = luck(seed, 65) > 0.5 ? 1 : -1;
    p.fillStyle = coat; p.beginPath(); p.moveTo(u - r * 2.5, v + 70); p.lineTo(u - r * 2.25, v + r * 2.9); p.quadraticCurveTo(u - r * 2.1, v + r * 1.75, u - r * 0.6, v + r * 1.35); p.lineTo(u + r * 0.6, v + r * 1.35); p.quadraticCurveTo(u + r * 2.1, v + r * 1.75, u + r * 2.25, v + r * 2.9); p.lineTo(u + r * 2.5, v + 70); p.fill();
    if (hold) { p.strokeStyle = coat; p.lineWidth = 6; p.lineCap = 'round'; p.beginPath(); p.moveTo(u + q * r * 1.9, v + r * 2.4); p.lineTo(u + q * r * 2.9, v + r * 0.6); p.lineTo(u + q * r * 2.3, v - r * 2.2); p.stroke(); }
    fill(p, skin, u - r * 0.42, v + r * 0.5, r * 0.84, r * 1.1); p.fillStyle = skin; p.beginPath(); p.ellipse(u + q * 0.6, v, r * 0.8, r * 1.05, 0, 0, 7); p.fill();
    p.fillStyle = hair; p.beginPath(); p.ellipse(u - q * 0.8, v - r * 0.3, r * 0.95, r * 0.95, 0, 0, 7); p.fill(); if (luck(seed, 66) > 0.55) { p.beginPath(); p.roundRect(u - q * r * 0.9 - r * 0.45, v - r * 0.4, r * 0.9, r * 2.1, r * 0.4); p.fill(); } p.fillStyle = skin; p.beginPath(); p.ellipse(u + q * r * 0.35, v + r * 0.2, r * 0.42, r * 0.7, 0, 0, 7); p.fill();
  };
  const glass = (p: Pen, x: number, y: number, w: number, h: number, seed: number, door = false) => {
    round(p, '#0d1114', x - 3, y - 3, w + 6, h + 6, 8); const g = p.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#6a6f6b'); g.addColorStop(0.16, '#4a504e'); g.addColorStop(1, '#2a3032'); p.fillStyle = g; p.beginPath(); p.roundRect(x, y, w, h, 6); p.fill();
    p.save(); p.clip(); fill(p, '#fff0cc', x, y + 3, w, 3); fill(p, '#7f8c8d', x, y + 14, w, door ? 44 : 34);
    // The windows on the other side, yellow poles, and seats with their backs to the glass or to each other.
    for (let i = 0; i * 74 < w + 74; i++) fill(p, '#3c4343', x + i * 74 - 30 * luck(seed, 3), y + 14, 9, 46);
    if (!door) for (let i = 0; i * 52 < w; i++) { const u = x + 6 + i * 52; round(p, '#27466b', u, y + h - 32, 32, 40, 6); round(p, '#1c3350', u + 4, y + h - 28, 24, 30, 4); if (luck(i, seed) > 0.42) somebody(p, u + 16, y + h - 40 + 5 * luck(i, seed + 1), seed * 31 + i, false); }
    const upright = door ? 1 : Math.round(w / 70); for (let i = 0; i < upright; i++) if (luck(i, seed + 5) > 0.4) somebody(p, x + w * ((i + 0.3 + 0.4 * luck(i, seed + 6)) / upright), y + (door ? 26 : 21) + 6 * luck(i, seed + 7), seed * 17 + i, luck(i, seed + 8) > 0.4);
    fill(p, '#b98f2e', x + w * (door ? 0.86 : 0.58), y, 2.5, h);
    // Dark glass before all of it, with the sky in it.
    fill(p, 'rgba(14,20,23,.42)', x, y, w, h); p.fillStyle = 'rgba(214,228,236,.10)'; p.beginPath(); p.moveTo(x + w * 0.1, y); p.lineTo(x + w * 0.42, y); p.lineTo(x + w * 0.1, y + h); p.lineTo(x - w * 0.22, y + h); p.fill(); p.beginPath(); p.moveTo(x + w * 0.55, y); p.lineTo(x + w * 0.63, y); p.lineTo(x + w * 0.31, y + h); p.lineTo(x + w * 0.23, y + h); p.fill(); p.restore();
  };
  const dim: Draw = (p, w, h) => fill(p, '#1d1a15', 0, 0, w, h);
  list.push({ name: 'side', w: 1022, h: 242, shine: 0, edge: 0, night: dim, draw: (p, w, h) => {
    const y = (m: number) => (TOP - m) * (h / 3.2), x = (m: number) => m * PX; fill(p, '#f3f4f3'); fill(p, 'rgba(40,50,60,.10)', 0, 0, w, 5);
    // The skirt: blue, with a green wave above it that climbs to the front.
    const wave = (c: string, base: number, high: number, lift: number) => { p.fillStyle = c; p.beginPath(); p.moveTo(0, h); p.lineTo(0, y(base + lift)); for (let i = 0; i <= 60; i++) { const s = i / 60, m = s * HALF; p.lineTo(x(m), y(base + lift * Math.pow(1 - s, 5) + high * Math.sin(m * 1.35 + base * 9))); } p.lineTo(w, h); p.fill(); };
    wave('#1f9d8b', 0.98, 0.055, 0.75); wave('#f3f4f3', 0.9, 0.05, 0.62); wave('#1d4f91', 0.83, 0.045, 0.52); wave('#173f78', 0.62, 0, 0);
    const doors = [4.35, 9.55]; for (const d of doors) { fill(p, '#c9cdd0', x(d) - 2, y(3.05), x(1.42) + 4, h); fill(p, '#eceeee', x(d), y(3.02), x(1.42), h); for (const k of [0, 1]) glass(p, x(d + 0.08 + k * 0.7), y(2.72), x(0.56), y(0.95) - y(2.72), d + k, true); fill(p, '#20262b', x(d + 0.71) - 1, y(3.02), 2, h); fill(p, '#1d4f91', x(d), y(0.62), x(1.42), h); }
    for (const [a, l] of [[1.95, 0.95], [3.05, 1.1], [6, 1.6], [7.72, 1.6], [11.2, 1.25]]) glass(p, x(a), y(2.62), x(l), y(1.55) - y(2.62), a);
    for (const m of [1.6, 5.9, 9.45, 11.08, 12.85]) fill(p, 'rgba(60,70,80,.22)', x(m), 0, 1.2, h); fill(p, '#1d2225', x(13.05), 0, w, h); for (let m = 13.1; m < HALF; m += 0.1) fill(p, '#3a4146', x(m), 0, 3, h);
    fill(p, '#0f1316', x(5.86), y(2.95), x(0.02), 4); for (const d of doors) round(p, '#ffb52e', x(d + 0.62), y(3.14), 12, 6, 2);
  } });
  list.push({ name: 'front', w: 216, h: 264, shine: 0, edge: 1, night: (p, w, h) => { fill(p, '#1d1a15', 0, 0, w, h); round(p, '#050505', 15, 31, w - 30, 140, 24); }, draw: (p, w, h) => {
    const y = (m: number) => (3.62 - m) * (h / 3.4); fill(p, '#f3f4f3');
    // The waves of the sides go on around the corners, as high as they are where the sides begin.
    for (const [c, edge, mid] of [['#1f9d8b', 1.438, 1.02], ['#f3f4f3', 1.305, 0.96], ['#1d4f91', 1.197, 0.9]] as const) { p.fillStyle = c; p.beginPath(); p.moveTo(0, h); p.lineTo(0, y(edge)); p.bezierCurveTo(w * 0.1, y(edge - 0.1), w * 0.2, y(mid), w / 2, y(mid)); p.bezierCurveTo(w * 0.8, y(mid), w * 0.9, y(edge - 0.1), w, y(edge)); p.lineTo(w, h); p.fill(); }
    fill(p, '#173f78', 0, y(0.62), w, h);
    round(p, '#0a0d0f', 15, y(3.22), w - 30, y(1.42) - y(3.22), 24); round(p, '#0a0d0f', 22, y(1.32), w - 44, y(1.02) - y(1.32), 9); const g = p.createLinearGradient(0, y(2.7), 0, y(1.5)); g.addColorStop(0, '#2f3e48'); g.addColorStop(1, '#141b20'); p.fillStyle = g; p.beginPath(); p.roundRect(25, y(2.72), w - 50, y(1.53) - y(2.72), 14); p.fill();
    p.save(); p.beginPath(); p.roundRect(25, y(2.72), w - 50, y(1.53) - y(2.72), 14); p.clip(); fill(p, '#1b252c', 100, y(1.95), 70, 60); round(p, '#101619', 52, y(2.12), 44, 60, 9); somebody(p, 74, y(2.06), 5, false); fill(p, '#3f4a50', 25, y(1.62), w - 50, 20); p.restore(); p.globalAlpha = 0.45; fill(p, '#121a1f', 25, y(2.72), w - 50, y(1.53) - y(2.72)); p.globalAlpha = 1; p.strokeStyle = '#050607'; p.lineWidth = 3; p.beginPath(); p.moveTo(w / 2 + 6, y(1.52)); p.lineTo(w / 2 + 42, y(2.3)); p.stroke();
    for (const u of [40, w - 40]) { p.fillStyle = '#dfe6ea'; p.beginPath(); p.arc(u, y(1.17), 8, 0, 7); p.fill(); round(p, '#8e1a14', u < w / 2 ? 54 : w - 70, y(1.22), 16, 8, 3); } p.fillStyle = '#e8ecee'; p.beginPath(); p.arc(w / 2, y(3.36), 6, 0, 7); p.fill();
    fill(p, '#2a3036', w / 2 - 26, y(0.52), 52, 20);
  } });
  list.push({ name: 'sign', w: 380, h: 86, shine: 1, edge: 1, draw: (p, w, h) => { fill(p, '#070707'); write(p, 'GAME DAY', w / 2, h / 2 + 3, 66, '#ff8a1f', w - 20, 'center', 'bold {}px Menlo, Courier New, monospace'); for (let i = 0; i < w; i += 5) fill(p, 'rgba(0,0,0,.4)', i, 0, 1.6, h); for (let i = 0; i < h; i += 5) fill(p, 'rgba(0,0,0,.4)', 0, i, w, 1.6); } });
  list.push({ name: 'paint', w: 60, h: 60, shine: 0, edge: 6, draw: (p) => fill(p, '#ffffff') });
  const [map, emissiveMap] = lay(1024, 512, list, LIVERY);
  // At night the windows are bright and the rest is not: cut them out of the side once more.
  const lamp = emissiveMap.image as HTMLCanvasElement, day = map.image as HTMLCanvasElement, g = lamp.getContext('2d')!, k = 242 / 3.2, top = (1 - LIVERY.get('side')![3]) * 512; g.globalAlpha = 0.9;
  const lit = (a: number, l: number, hi: number, lo: number) => { const x = a * PX, y = top + (TOP - hi) * k, w = l * PX, h = (hi - lo) * k; rough.push([x, y, w, h, 0]); g.filter = 'brightness(2.1) sepia(.5)'; g.drawImage(day, x, y, w, h, x / 2, y / 2, w / 2, h / 2); };
  for (const d of [4.35, 9.55]) for (const q of [0, 1]) lit(d + 0.08 + q * 0.7, 0.56, 2.72, 0.95); for (const [a, l] of [[1.95, 0.95], [3.05, 1.1], [6, 1.6], [7.72, 1.6], [11.2, 1.25]]) lit(a, l, 2.62, 1.55); g.filter = 'none';
  const f = LIVERY.get('front')!; rough.push([f[0] * 1024 + 15, (1 - f[3]) * 512 + 30, 186, 142, 0]);
  // Glass is smooth, paint is not. Roughness is read from the green of this sheet.
  const smooth = document.createElement('canvas'); smooth.width = 512; smooth.height = 256; const s = smooth.getContext('2d')!; fill(s, '#ff5a00'); for (const [x, y, w, h] of rough) fill(s, '#ff0c00', x / 2, y / 2, w / 2, h / 2); const roughnessMap = new THREE.CanvasTexture(smooth);
  coat = new THREE.MeshStandardMaterial({ map, emissiveMap, roughnessMap, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.25, vertexColors: true, side: THREE.DoubleSide });
  coat.addEventListener('dispose', () => { emissiveMap.dispose(); roughnessMap.dispose(); }); return coat;
}

/** How wide a car is at each height, and how far back its front lies there. s: from side to side, -1 to 1. */
const LINE: P2[] = [[1.16, 0.22], [1.29, 0.42], [1.325, 0.95], [1.325, 1.5], [1.3, 2.3], [1.25, 2.9], [1.13, 3.22], [0.92, 3.42]];
const nose = (s: number, w: number, y: number): P3 => [s * w, y, -HALF + 0.05 * Math.max(0, y - 1.2) + 0.32 * Math.max(0, y - 2.5) ** 2 + 0.25 * Math.max(0, 0.6 - y) + 0.16 * s * s + (0.95 * Math.max(0, Math.abs(s) - 0.62) ** 2) / 0.144];
/** Half a car: its middle joint is at 0, its front looks to -z. */
function halfCar(): THREE.BufferGeometry {
  livery(); const p: number[] = [], n: number[] = [], c: number[] = [], t: number[] = [], index: number[] = [], side = LIVERY.get('side')!, front = LIVERY.get('front')!, plain = LIVERY.get('paint')!, mid: Rect = [(plain[0] + plain[2]) / 2, (plain[1] + plain[3]) / 2, 0, 0];
  /** A bent surface over a grid of points, with soft light over its edges. */
  const grid = (rows: { p: P3; uv: P2 }[][], col = 0xffffff, soft = true) => {
    const from = p.length / 3, w = rows[0].length, at = (i: number, j: number) => rows[clamp(i, 0, rows.length - 1)][clamp(j, 0, w - 1)].p, k = tint(col);
    rows.forEach((r, i) => r.forEach((q, j) => { const a = at(i, j - 1), b = at(i, j + 1), d = at(i - 1, j), e = at(i + 1, j), x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [e[0] - d[0], e[1] - d[1], e[2] - d[2]], m = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...m) || 1; p.push(...q.p); n.push(m[0] / l, m[1] / l, m[2] / l); c.push(...k); t.push(...q.uv); if (i && j) { const o = from + i * w + j; index.push(o - w - 1, o - w, o, o - w - 1, o, o - 1); } })); void soft;
  };
  const box = (col: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, faces = 'fklrt') => { const k = tint(col), add = (q: P3[], m: P3) => { const o = p.length / 3; for (const v of q) { p.push(...v); n.push(...m); c.push(...k); t.push(mid[0], mid[1]); } index.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    for (const f of faces) add(...({ f: [[[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1]], k: [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]], l: [[[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]], r: [[[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0]], t: [[[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0]] } as Record<string, [P3[], P3]>)[f]); };
  const S = [-1, -0.94, -0.84, -0.7, -0.45, 0, 0.45, 0.7, 0.84, 0.94, 1];
  const fu = (x: number) => front[0] + ((x / 1.33 + 1) / 2) * (front[2] - front[0]), fv = (y: number) => front[1] + ((y - 0.22) / 3.4) * (front[3] - front[1]);
  grid([...LINE, [0.86, 3.5] as P2].map(([w, y]) => S.map((s) => ({ p: nose(-s, w, y), uv: [fu(s * w), fv(y)] as P2 }))));
  for (const q of sides) grid(LINE.map(([w, y]) => [0, 0.5, 1].map((k) => { const a = nose(1, w, y)[2], z = a * (1 - k); return { p: [q * w, y, q > 0 ? z : -HALF - (z - a) + a + HALF - a + a] as P3, uv: [side[0] + ((HALF + z) / HALF) * (side[2] - side[0]), side[1] + ((y - 0.22) / 3.2) * (side[3] - side[1])] as P2 }; })).map((r) => (q > 0 ? r : r.map((v, i, all) => { const z = all[i].uv[0]; return { p: [-Math.abs(v.p[0]), v.p[1], ((z - side[0]) / (side[2] - side[0])) * HALF - HALF] as P3, uv: v.uv }; }).reverse())));
  // The roof and what stands on it.
  const crown = (x: number) => 3.42 + 0.15 * (1 - (x / 0.92) ** 2), up = 0xeceeee; grid([0, 1, 2].map((k) => S.map((q) => { const [x, y, z] = nose(q, 0.86, 3.5), v = (q * 0.92); return { p: (k ? [v, crown(v), k === 1 ? -HALF + 2.1 : 0] : [x, y, z]) as P3, uv: [mid[0], mid[1]] as P2 }; })), up);
  for (const q of sides) { const a = nose(q, 0.92, 3.42), b = nose(q, 0.86, 3.5), o = p.length / 3; for (const v of [a, b, [q * 0.92, 3.42, -HALF + 2.1] as P3]) { p.push(...v); n.push(q * 0.7, 0.7, 0); c.push(...tint(up)); t.push(mid[0], mid[1]); } index.push(o, o + 1, o + 2); }
  box(0xc4c8c9, -0.78, 0.78, 3.5, 3.86, -11.2, -8.7); box(0x8d9294, -0.6, 0.6, 3.86, 3.89, -11, -8.9, 't'); box(0xc4c8c9, -0.78, 0.78, 3.5, 3.8, -3.6, -1.6); box(0x9ea3a5, -0.5, 0.5, 3.5, 3.68, -8.4, -7.5); for (const q of sides) box(0x767b7d, q * 0.9 - 0.04, q * 0.9 + 0.04, 3.44, 3.55, -8.6, -3.7);
  // What is below: a dark floor, wheels and the coupler.
  box(0x15181a, -1.1, 1.1, 0.16, 0.5, -HALF + 0.75, 0, 'flr'); box(0x15181a, -0.1, 0.1, 0.42, 0.58, -HALF - 0.28, -HALF + 0.4);
  for (const z of [-11.4, -9.5, -0.9]) for (const q of sides) { box(0x35393b, q * 0.72 - 0.07, q * 0.72 + 0.07, 0, 0.6, z - 0.32, z + 0.32); box(0x5b5f60, q * 1.02 - 0.06, q * 1.02 + 0.06, 0.12, 0.42, z - 0.55, z + 0.55); }
  // Where the train goes, on a board that bends with the front and lies a little before it.
  { const s = LIVERY.get('sign')!; grid([2.76, 2.9, 3.04].map((y, j) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => { const [x, , z] = nose(0.62 - (1.24 * k) / 8, 1.25, y); return { p: [x, y, z - 0.03] as P3, uv: [s[0] + ((s[2] - s[0]) * k) / 8, s[1] + ((s[3] - s[1]) * j) / 2] as P2 }; }))); }
  const b = new THREE.BufferGeometry(); for (const [name, a, s] of [['position', p, 3], ['normal', n, 3], ['color', c, 3], ['uv', t, 2]] as const) b.setAttribute(name, new THREE.Float32BufferAttribute(a, s)); b.setIndex(index); return b;
}
/** The arm on the roof that takes the current, folded up to the wire. */
function arm(): THREE.BufferGeometry {
  const p: number[] = [], n: number[] = [], c: number[] = [], t: number[] = [], plain = LIVERY.get('paint')!, u = (plain[0] + plain[2]) / 2, v = (plain[1] + plain[3]) / 2, k = tint(0x3b4043);
  const rod = (a: P3, b: P3, r: number) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(1, 0, 0).cross(d); if (s.length() < 0.1) s.set(0, 1, 0).cross(d); s.normalize(); const q = d.clone().cross(s); for (let i = 0; i < 4; i++) { const o = [i, i + 1].map((j) => s.clone().multiplyScalar(Math.cos((j / 4) * tau)).addScaledVector(q, Math.sin((j / 4) * tau))), at = (e: P3, m: THREE.Vector3) => [e[0] + m.x * r, e[1] + m.y * r, e[2] + m.z * r]; for (const [e, m] of [[a, o[0]], [a, o[1]], [b, o[1]], [a, o[0]], [b, o[1]], [b, o[0]]] as [P3, THREE.Vector3][]) { p.push(...at(e, m)); n.push(m.x, m.y, m.z); c.push(...k); t.push(u, v); } } };
  for (const q of sides) { rod([q * 0.42, 3.6, -5.2], [q * 0.3, 4.25, -6.45], 0.035); rod([q * 0.3, 4.25, -6.45], [q * 0.5, 4.84, -5.5], 0.028); rod([q * 0.6, 3.62, -5.9], [q * 0.6, 3.62, -4.5], 0.05); rod([q * 0.5, 4.88, -5.5], [q * 0.86, 4.72, -5.5], 0.025); } for (const z of [-5.62, -5.38]) rod([-0.52, 4.88, z], [0.52, 4.88, z], 0.028); rod([-0.6, 3.62, -5.2], [0.6, 3.62, -5.2], 0.05); rod([-0.3, 4.25, -6.45], [0.3, 4.25, -6.45], 0.03);
  const b = new THREE.BufferGeometry(); for (const [name, a, s] of [['position', p, 3], ['normal', n, 3], ['color', c, 3], ['uv', t, 2]] as const) b.setAttribute(name, new THREE.Float32BufferAttribute(a, s)); return b;
}

/** One track: points every six metres, how high the rails lie there, and where trains stop. */
interface Track { x: number[]; z: number[]; y: number[]; long: number; stops: number[]; time: number; shift: number }
const STEP = 6, FAST = 15.6, PULL = 1.05, WAIT = 24;
const legTime = (l: number) => l / FAST + FAST / PULL;
function track(line: P2[], stops: P2[], shift: number): Track {
  const x: number[] = [], z: number[] = []; let rest = 0, gone = 0; const at = stops.map(() => [Infinity, 0]);
  line.slice(1).forEach((b, i) => { const a = line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; rest < l; rest += STEP) { x.push(a[0] + ((b[0] - a[0]) * rest) / l); z.push(a[1] + ((b[1] - a[1]) * rest) / l); } rest -= l; stops.forEach((s, j) => { const k = clamp(((s[0] - a[0]) * (b[0] - a[0]) + (s[1] - a[1]) * (b[1] - a[1])) / (l * l), 0, 1), d = Math.hypot(a[0] + (b[0] - a[0]) * k - s[0], a[1] + (b[1] - a[1]) * k - s[1]); if (d < at[j][0]) at[j] = [d, gone + k * l]; }); gone += l; });
  const long = (x.length - 1) * STEP, marks = at.map((a) => a[1] + LONG / 2), ends = [0, ...marks, long + LONG]; let time = 0; for (let i = 1; i < ends.length; i++) time += legTime(ends[i] - ends[i - 1]) + (i < ends.length - 1 ? WAIT : 0);
  return { x, z, y: x.map(() => NaN), long, stops: ends, time, shift };
}
/** How far the front of a train has come after some time. */
function ridden({ stops, time }: Track, t: number): number {
  t = ((t % time) + time) % time;
  for (let i = 1; i < stops.length; i++) { const l = stops[i] - stops[i - 1], all = legTime(l), up = FAST / PULL; if (t < all) return stops[i - 1] + (t < up ? (PULL * t * t) / 2 : t < l / FAST ? FAST * (t - up / 2) : l - (PULL * (all - t) ** 2) / 2); t -= all; if (t < WAIT) return stops[i]; t -= WAIT; }
  return stops[stops.length - 1];
}
const TRAINS = 2;
const fronts = (q: Track, time: number) => Array.from({ length: TRAINS }, (_, i) => ridden(q, time + q.shift + (i * q.time) / TRAINS));

/** Trains on two tracks. Points are metres east and south of the landmark. */
function trains(): THREE.Group {
  const g = new THREE.Group(), most = TRAINS * 2 * CARS * 2, cars = new THREE.InstancedMesh(halfCar(), livery(), most), arms = new THREE.InstancedMesh(arm(), livery(), most), lens = new THREE.BufferGeometry(), v: number[] = [];
  for (const q of sides) for (let i = 0; i < 14; i++) for (const k of [-1, i, i + 1]) { const a = (k / 14) * tau, r = k < 0 ? 0 : 0.105, [x, y, z] = nose((q * 0.83 + Math.cos(a) * r) / 1.325, 1.325, 1.17 + Math.sin(a) * r); v.push(x, y, z - 0.02); }
  lens.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const lamps = new THREE.InstancedMesh(lens, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), TRAINS * 4);
  for (const [m, name] of [[cars, 'cars'], [arms, 'arms'], [lamps, 'lamps']] as const) { m.name = name; m.frustumCulled = false; m.castShadow = name === 'cars'; m.receiveShadow = name !== 'lamps'; g.add(m); }
  lamps.setColorAt(0, new THREE.Color(1, 1, 1));
  return g;
}
interface Running { world: World; at: number; body: World['bystanders'][number] }
const running = new WeakMap<THREE.Object3D, Running>(), M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), WHITE = new THREE.Color(2.4, 2.2, 1.8), DARK = new THREE.Color(0.8, 0.015, 0.01);
/** Measures the tracks bit by bit, and puts every half car on them. */
const run = (tracks: Track[]): NonNullable<Landmark['visit']> => (o, time, night, x, z, world) => {
  let r = running.get(o); if (!r || r.world !== world) { r = { world, at: 0, body: { x: 0, z: 0, bodies: [] } }; running.set(o, r); world.bystanders.push(r.body); for (const q of tracks) q.y.fill(NaN); }
  const cars = o.getObjectByName('cars') as THREE.InstancedMesh, arms = o.getObjectByName('arms') as THREE.InstancedMesh, lamps = o.getObjectByName('lamps') as THREE.InstancedMesh, ox = o.position.x, oy = o.position.y, oz = o.position.z;
  // The other track is always to the left, and the bridge is known best between the two.
  const measure = (q: Track, i: number, first: boolean) => {
    const a = Math.max(0, i - 1), b = Math.min(q.x.length - 1, i + 1), dx = q.x[b] - q.x[a], dz = q.z[b] - q.z[a], l = Math.hypot(dx, dz), u = ox + q.x[i] + (dz / l) * 2.2, w = oz + q.z[i] - (dx / l) * 2.2, near = [q.y[i - 1], q.y[i + 1]].filter((h) => h === h), high = Math.max(...near);
    if (!world.tile(u, w) || (!first && !near.length)) { q.y[i] = NaN; return; } const f = world.floor(u, w, first ? world.land(u, w) + 12 : high + oy), y = f.y + (f.deck ? 0.12 : 0.06) - oy; q.y[i] = !first && Math.abs(y - high) > 1.2 ? high : y;
  };
  const start = tracks.map((q) => q.x.reduce((b, _, i) => (Math.hypot(q.x[i], q.z[i]) < Math.hypot(q.x[b], q.z[b]) ? i : b), 0)), total = Math.max(...tracks.map((q) => q.x.length));
  for (let k = 0; k < (r.at < total ? 60 : 6); k++, r.at++) { const d = r.at % total; tracks.forEach((q, j) => { for (const i of d ? [start[j] + d, start[j] - d] : [start[j]]) if (i >= 0 && i < q.x.length) measure(q, i, !d); }); }
  let n = 0, heads = 0; r.body.bodies.length = 0; r.body.x = ox + x; r.body.z = oz + z;
  const at = (q: Track, s: number, out: THREE.Vector3) => { if (s < 0 || s > q.long) return false; const i = Math.min(q.x.length - 2, Math.floor(s / STEP)), k = s / STEP - i; out.set(q.x[i] + (q.x[i + 1] - q.x[i]) * k, q.y[i] + (q.y[i + 1] - q.y[i]) * k, q.z[i] + (q.z[i + 1] - q.z[i]) * k); return out.y === out.y; };
  for (const q of tracks) for (const s of fronts(q, time)) for (let k = 0; k < CARS * 2; k++) {
    const joint = s - Math.floor(k / 2) * CAR - HALF, end = joint + (k % 2 ? -HALF : HALF); if (!at(q, joint, X) || !at(q, end, Y) || Math.hypot(X.x - x, X.z - z) > 1300) continue;
    const jx = X.x, jy = X.y, jz = X.z; Z.copy(X).sub(Y).normalize(); X.set(0, 1, 0).cross(Z).normalize(); const ex = Y.x, ez = Y.z; Y.copy(Z).cross(X); M.makeBasis(X, Y, Z).setPosition(jx, jy, jz); cars.setMatrixAt(n, M); if (!(k % 2)) arms.setMatrixAt(n >> 1, M);
    if (k === 0 || k === CARS * 2 - 1) { lamps.setMatrixAt(heads, M); lamps.setColorAt(heads++, k ? DARK : WHITE); } n++;
    // Nobody rides through a train.
    if (Math.hypot(jx - x, jz - z) < 45 && Math.abs(jy + oy - world.floor(ox + x, oz + z, jy + oy).y) < 1.5) for (let i = 0; i < 9; i++) r.body.bodies.push(ox + jx + ((ex - jx) * (i + 0.5)) / 9, oz + jz + ((ez - jz) * (i + 0.5)) / 9, 1.3);
  }
  cars.count = n; arms.count = (n + 1) >> 1; lamps.count = heads; for (const m of [cars, arms, lamps]) { m.instanceMatrix.needsUpdate = true; m.visible = m.count > 0; } if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
  livery().emissiveIntensity = 0.25 + 0.85 * night; return false;
};

// ---- Visitors ----

/** Who waits in one place of a model: x, z, the way they look there, what they do in turn, and how high above the floor of the model they stand. Without a height they stand on the ground. */
type Stay = [x: number, z: number, look: number, ways: Doing[], up?: number];
interface One { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number }
const met = new WeakMap<THREE.Object3D, World>(), P = new THREE.Vector3();
/** fans: how many wear blue or green for the game. */
const visitors = (stays: Stay[], fans = 0): NonNullable<Landmark['visit']> => (o, _time, _night, _x, _z, world) => {
  if (met.get(o) === world) return false;
  met.set(o, world); const mine: World['bystanders'][number] = { x: o.position.x, z: o.position.z, bodies: [] }, all: One[] = []; world.bystanders.push(mine);
  mine.show = (dt, { crowd, chill }, me) => {
    mine.bodies.length = 0; mine.x = me.x; mine.z = me.z; if (!crowd.cast.length || !o.visible || Math.hypot(o.position.x - me.x, o.position.z - me.z) > 260) return;
    if (!all.length) stays.forEach((stay, i) => {
      const fan = hash(i, 77) < fans, d = unlike(all.slice(-4).map((q) => q.dress).reverse(), crowd.cast, fan ? 0 : chill), act = new Act(hash(i, 31)); if (stay[3][0].startsWith('sit')) d.kit &= ~(bit('pack') | bit('purse'));
      if (fan) { d.ink = d.ink.slice(); d.ink.set(hash(i, 78) < 0.7 ? [0.012, 0.03, 0.085, 1] : [0.14, 0.5, 0.03, 1], 0); } act.to(stay[3][0], hash(i, 32)); all.push({ stay, dress: d, act, next: 3 + 9 * hash(i, 33), look: 0, aim: 0 });
    });
    const turn = -o.rotation.y;
    for (const q of all) {
      const [x, z, look, ways, up] = q.stay; P.set(x, up ?? 0, z).applyMatrix4(o.matrixWorld); const away = Math.hypot(P.x - me.x, P.z - me.z); if (away > 110) continue;
      q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(ways[Math.floor(Math.random() * ways.length)]); q.aim = (Math.random() - 0.5) * 1.3; } q.look += clamp((q.aim - q.look) * 3, -2, 2) * Math.min(dt, 0.1);
      if (away < 6 && Math.abs(P.y - me.y) < 1.5) mine.bodies.push(P.x, P.z, 0.26); crowd.put(q.dress, q.act, P.x, up === undefined ? world.land(P.x, P.z) + 0.06 : P.y, P.z, (look * pi) / 180 + turn, away, q.look, HOLDS[q.act.doing] ?? 0);
    }
  };
  return false;
};
const WAITS: Doing[][] = [['read', 'standL', 'pockets'], ['standR', 'drink', 'standL'], ['talk', 'standR', 'clasp'], ['text', 'standL'], ['standL', 'hip', 'talk'], ['pockets', 'standR', 'text']];
/** People along a platform: some alone, some in pairs. way: which way is out, away from the track. */
const waiting = (n: number, x0: number, x1: number, z0: number, z1: number, up: number, seed: number, way: number): Stay[] => Array.from({ length: n }, (_, i): Stay => { const pair = i % 3 === 1, k = pair ? i - 1 : i, x = x0 + (x1 - x0) * ((k + 0.5) / n + 0.05 * luck(k, seed)) + (pair ? 0.75 : 0), z = z0 + (z1 - z0) * luck(k, seed + 1); return [x, z, pair ? 270 : i % 3 === 0 ? 90 : way > 0 ? luck(i, seed + 2) * 60 - 30 : 150 + luck(i, seed + 2) * 60, WAITS[Math.floor(luck(i, seed + 3) * 6)], up]; });

// ---- SODO station, on the street. The front looks east; x runs to the south, z to the west. ----

const SODO: P2 = [47.58, -122.3273], FLOOR = 0.46, NB = -2.15, SB = 2.25;
/** How high the platforms and their ramps are, x and z in the frame of the station. */
const platform = (x: number, z: number) => (x > -H && x < H + 7 && ((z < NB - 1.4 && z > NB - 4.8) || (z > SB + 1.4 && z < SB + 4.8)) ? (x < H ? FLOOR : FLOOR - ((x - H) / 7) * (FLOOR - 0.1)) : undefined), H = 62;
const riding: NonNullable<Landmark['visit']> = (o, _t, _n, _x, _z, world) => { if (level.get(o) === -1) return false; level.set(o, -1); world.walkways.push((x, z) => { const h = platform(z - o.position.z, o.position.x - x); return h === undefined ? undefined : o.position.y + h; }); return false; };
const covered = (i: number) => (i >= 2 && i < 7) || (i >= 12 && i < 17);
function sodo() {
  const w = new Work(), E = 1.37, B = 4.9, F = FLOOR, bay = 6;
  for (const [at, way] of [[NB, -1], [SB, 1]]) w.half(at, way, () => {
    // The platform: pavers with a band of carved stone, the rough yellow edge, and walls of concrete.
    w.tiled('pave', 0xffffff, -H, H, -B, -E - 0.6, (p, q) => [p, F, -q]); w.row(50, 2.48, 0, () => w.level(0, -H, -H + 2.48, E, E + 0.6, F, 'edge')); w.level(0xc9c5bc, -H, H, 3.05, 3.3, F + 0.004); w.flat(0xd0cdc5, -H, H, -0.4, F, B, 'conc'); w.tiled('conc', 0xd0cdc5, -H, H, -0.4, F, (p, q) => [p, q, E]); w.box(0xd0cdc5, -H, -H, -0.4, F, E, B, 'l', 'conc');
    // The ramp down to the crossing.
    w.quad(0xb9b6ae, [H, F, B], [H + 7, 0.1, B], [H + 7, 0.1, E + 0.1], [H, F, E + 0.1]); for (const z of [E + 0.1, B]) { w.quad(0xb4b1a9, [H, -0.4, z], [H + 7, -0.4, z], [H + 7, 0.1, z], [H, F, z]); for (const y of [0.55, 1.02]) w.bar(IRON, [H, F + y, z], [H + 7, 0.1 + y, z], 0.03, 5); for (const k of [0, 0.33, 0.66, 1]) w.bar(IRON, [H + 7 * k, F - 0.46 * k, z], [H + 7 * k, F - 0.46 * k + 1.02, z], 0.03, 4); }
    w.rail(E + 0.2, E + 0.2, F, 0); w.sub(-H + 0.1, E + 0.7, 90, () => w.rail(0, B - E - 0.75, F, 0));
    // A mast of two plates that leans back a little, an arm with a round end, and a yellow rod that holds the arm.
    const y = F + 3.3; w.row(21, bay, 0, () => {
      const x = -60;
      for (const s of sides) w.rib(NAVY, [[B - 0.52, -0.3], [B - 0.06, -0.3], [B + 0.22, F + 5.95], [B - 0.1, F + 5.95]], x + s * 0.13 - 0.035, x + s * 0.13 + 0.035);
      w.box(NAVY, x - 0.2, x + 0.2, F, F + 0.5, B - 0.62, B + 0.02, 'fklrt');
      w.rib(NAVY, [[B - 0.08, y - 0.5], [B - 0.02, y + 0.12], [3.2, y + 0.3], [E + 0.75, y + 0.42], [E + 0.55, y + 0.5], [E + 0.34, y + 0.42], [E + 0.27, y + 0.24], [E + 0.36, y + 0.08], [E + 0.55, y + 0.02], [E + 0.85, y + 0.06], [3.2, y - 0.12]], x - 0.085, x + 0.085);
      w.bar(GOLD, [x, F + 5.7, B + 0.02], [x, y + 0.42, E + 0.72], 0.045, 5); w.turn(GOLD, x, E + 0.72, [[0.02, y + 0.36], [0.09, y + 0.4], [0.09, y + 0.5], [0.02, y + 0.54]], 6);
      w.box(0x8f9496, x - 0.11, x + 0.11, y - 0.16, y + 0.06, E + 0.45, E + 0.85, 'fklr'); w.level(0, x - 0.1, x + 0.1, E + 0.47, E + 0.83, y - 0.163, 'warm');
    });
    for (let i = 0; i < 20; i++) {
      const x = -60 + i * bay;
      if (covered(i)) { // milky panels on red bars, that hang between the arms
        const up = (z: number) => y - 0.16 + ((B - 0.25 - z) / 3.2) * 0.38, za = E + 0.02, zb = B - 0.25, at = (u: number, z: number): P3 => [u, up(z) + 0.08, z]; w.quad(0xf4f1e8, at(x, zb), at(x + bay, zb), at(x + bay, za), at(x, za), 'pale').shade(0xf3ead2, 1, at(x, zb), at(x + bay, zb), at(x + bay, za), at(x, za));
        for (const k of span(0, 1, 6)) { const z = za + (zb - za) * k; w.box(RED, x, x + bay, up(z) - 0.06, up(z) + 0.05, z - 0.03, z + 0.03, 'fkb'); } for (const k of [0.25, 0.5, 0.75]) { const u = x + bay * k; w.quad(RED, [u - 0.03, up(zb) + 0.02, zb], [u + 0.03, up(zb) + 0.02, zb], [u + 0.03, up(za) + 0.02, za], [u - 0.03, up(za) + 0.02, za]); } w.box(RED, x, x + bay, up(za) - 0.08, up(za) + 0.13, za - 0.05, za, 'fkt');
      }
      const back = B - 0.12, m = x + bay / 2;
      if (i === 3 || i === 15) { // a wall of steel with machines, a map and posters
        w.box(0x9aa3a9, x + 0.3, x + bay - 0.3, F, F + 2.65, back - 0.12, back, 'fklrt', 'conc'); w.box(NAVY, x + 0.3, x + bay - 0.3, F + 2.3, F + 2.65, back - 0.2, back - 0.1, 'ktb'); w.sub(m, back - 0.13, 180, () => { ['ticket', 'ticket', 'map', 'poster0'].forEach((c, k) => { const u = -2.35 + k * 1.2; w.box(0x6b7073, u - 0.05, u + 0.97, 0.3 + F, F + 2.05, 0, 0.13 - (k > 1 ? 0.1 : 0), 'flrtb'); w.flat(0, u, u + 0.92, F + (k > 1 ? 0.65 : 0.33), F + 2.02, 0.14 - (k > 1 ? 0.1 : 0), c); }); w.flat(0, -1.2, 1.3, F + 2.34, F + 2.62, 0.09, 'sodo'); });
      } else if (i % 3 === 1 || i === 5 || i === 14) { // panes in three rows, with two short ones to the side
        w.panes(x + 0.9, x + bay - 0.9, F + 0.12, F + 2.35, back - 0.1, { col: 0x9fb4b0, alpha: 0.32, frame: NAVY, nx: 3, ys: [F + 0.86, F + 1.6] }); for (const u of [x + 0.9, x + bay - 0.9]) w.sub(u, back - 0.1, -90, () => w.panes(0, 1.25, F + 0.12, F + 2.35, 0, { col: 0x9fb4b0, alpha: 0.32, frame: NAVY, nx: 1, ys: [F + 0.86, F + 1.6] })); w.bench(m, F, back - 0.6); w.rail(x + 0.2, x + bay - 0.2, F, back + 0.05, IRON, 0);
      } else w.rail(x + 0.2, x + bay - 0.2, F, back, IRON, 0.24);
      if (i === 1 || i === 10 || i === 18) { w.sign('sodo', x, F + 2.86, 2.75, 1.9, 0.46, -90); w.bar(IRON, [x, F + 3.05, 2.2], [x, F + 3.45, 2.2], 0.02); w.bar(IRON, [x, F + 3.05, 3.3], [x, F + 3.45, 3.3], 0.02); }
      if (i === 4 || i === 14) { w.sign(way < 0 ? 'led0' : 'led1', x + 3, F + 2.9, 2.6, 1.75, 0.38, -90, 0.16); w.sign(way < 0 ? 'north' : 'south', x, F + 2.8, 2.6, 1.7, 0.27, -90, 0.06); }
      if (i === 6 || i === 13) w.turn(0x3a4148, x + 1, B - 0.55, [[0.24, F], [0.26, F + 0.75], [0.2, F + 0.86], [0.02, F + 0.9]], 8);
    }
    for (const x of [-57, 56.4]) { w.reader(x, F, 3.9); w.reader(x, F, 2.4); } for (let k = 0; k < 4; k++) for (const x of [-20, 20]) w.box(SAFETY, x + k * 0.16, x + k * 0.16 + 0.08, F, F + 0.95, E + 0.16, E + 0.24, 'fklrt');
  });
  // Posts with a chain between the tracks.
  for (let x = -60; x <= 60; x += 6) { w.box(NAVY, x - 0.05, x + 0.05, -0.1, 1.15, -0.05, 0.05, 'fklrt'); if (x < 60 && x % 12 === 0) w.bar(0x6d7275, [x, 1.02, 0], [x + 3, 0.72, 0], 0.012, 3).bar(0x6d7275, [x + 3, 0.72, 0], [x + 6, 1.02, 0], 0.012, 3); }
  // Red lanterns and a black fence along the walk to Lander Street, and the gate at its end.
  w.half(SB, 1, () => {
    const z = B + 0.28; w.rail(H + 8.6, 134.6, 0.05, z - 0.12, IRON, 0.22, 1.15);
    for (let x = 74; x < 132; x += 9.4) { for (const s of sides) w.box(NAVY, x + s * 0.2 - 0.05, x + s * 0.2 + 0.05, -0.4, 4.35, z - 0.2, z + 0.18, 'fklrt'); w.box(NAVY, x - 0.32, x + 0.32, -0.4, 0.75, z - 0.27, z + 0.25); w.box(0, x - 0.31, x + 0.31, 2.55, 4.1, z - 0.31, z + 0.31, 'fklr', 'lantern'); w.box(RED, x - 0.35, x + 0.35, 4.1, 4.2, z - 0.35, z + 0.35, 'fklrtb').box(RED, x - 0.35, x + 0.35, 2.47, 2.55, z - 0.35, z + 0.35, 'fklrtb'); }
    w.box(RED, 135.2, 135.5, -0.4, 3.7, z - 0.15, z + 0.15); w.box(0xe2b52c, 138.2, 138.5, -0.4, 3.7, z - 0.15, z + 0.15); w.box(NAVY, 134.9, 138.8, 3.5, 4, z - 0.2, z + 0.2, 'fklrtb'); w.box(0x2d8fb3, 135.6, 137.9, 4, 4.28, z - 0.05, z + 0.05); for (const s of sides) w.sub(136.85, z, s > 0 ? 0 : 180, () => w.flat(0, -1.1, 1.1, 3.53, 3.97, 0.205, 'sodo'));
  });
  // Crossbucks with two lamps each, that wink while a train is close.
  const lens: number[][] = [[], []];
  for (const [x, z, turn] of [[69.8, -4.1, 90], [72.9, 4.2, -90], [137.1, -4.1, 90], [140.2, 4.2, -90], [153, 5.6, 0], [171.5, -5.4, 180]]) w.sub(x, z, turn, () => {
    w.turn(0xb9bdbf, 0, 0, [[0.16, -0.2], [0.16, 0.25], [0.055, 0.3], [0.055, 3.5]], 7); for (const a of [-0.62, 0.62]) { const c = Math.cos(a), s = Math.sin(a), at = (u: number, v: number): P3 => [u * c - v * s, 3.12 + u * s + v * c, 0.075 + (a > 0 ? 0.01 : 0)]; w.quad(0, at(-0.62, -0.1), at(0.62, -0.1), at(0.62, 0.1), at(-0.62, 0.1), 'rail'); } w.flat(0, -0.26, 0.26, 2.27, 2.66, 0.07, 'two'); w.box(IRON, -0.55, 0.55, 1.98, 2.06, -0.03, 0.05, 'fktb');
    for (const s of sides) for (const f of [0, 180]) w.sub(s * 0.42, 0, f, () => { w.disc(0x16191b, 0, 2.02, 0.08, 0.24, 12).disc(0x4a100c, 0, 2.02, 0.09, 0.1, 10); const list = lens[(s + 1) / 2]; for (let i = 0; i < 10; i++) for (const k of [-1, i, i + 1]) { const a = (k / 10) * tau, r = k < 0 ? 0 : 0.12, [u, v] = w.map([Math.cos(a) * r, 0.11]); list.push(u, 2.02 + Math.sin(a) * r, v); } });
  });
  const g = w.done(), b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(lens.flat(), 3)); const wink = new THREE.Mesh(b, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.1, 0.05), side: THREE.DoubleSide })); wink.name = 'wink'; wink.userData.half = lens[0].length / 3; g.add(wink); return g;
}
const NORTH: P2[] = [[488.2, 278.3], [278.7, 278.1], [261.4, 277.8], [230.9, 275.4], [90.3, 261.3], [63.5, 258.2], [54.1, 256.2], [44.4, 253.1], [39.9, 251.2], [31.7, 246.8], [25.2, 242.3], [19.4, 237.6], [14.2, 232.3], [11.6, 229.1], [5.7, 220.3], [0.5, 209.3], [-2.2, 200.4], [-5, 183.8], [-5.7, 161.7], [-5.3, -890.2], [-4.7, -907.8], [-2.9, -927.3], [-0.8, -941.7], [11.2, -1010.3], [13.5, -1030.6], [14.1, -1043], [14.7, -1349.4], [14.3, -1413.5], [12.8, -1437.4], [10.7, -1451.3], [8.1, -1463.2], [-7, -1512], [-58, -1710.5], [-60.7, -1723.9], [-62.5, -1735.7], [-64, -1749.1], [-64.7, -1763.8]];
const SOUTH: P2[] = [[-69.1, -1767.1], [-68.7, -1754.2], [-67.4, -1732.7], [-66.1, -1719.7], [-62.7, -1698.1], [-2.9, -1461.7], [0.1, -1444.4], [1.9, -1426.7], [2.5, -1416.8], [2.3, -1071.4], [1.3, -1051.7], [-0.5, -1035], [-6.3, -993.2], [-8.1, -976.9], [-9.5, -954], [-9.7, -931.1], [-10, 166.9], [-9.7, 180.6], [-9, 190.4], [-6.5, 203.2], [-2, 215.4], [0.8, 221.3], [3.4, 225.7], [10.7, 235.3], [17.8, 242.4], [26.6, 249.2], [31.3, 252.2], [36.7, 255], [40.9, 256.9], [49.6, 260], [62.6, 262.8], [83.4, 265.5], [230.4, 280.2], [261.8, 282.6], [316.7, 283.1], [487.9, 283.7]];
// The next stop to the north is by the stadiums.
const SODO_TRACKS = [track(NORTH, [[-5.6, -140], [14.6, -1230]], 47), track(SOUTH, [[2.4, -1230], [-9.9, -140]], 24)];
/** Whether a train is on its way to a place along the straight, or on it. */
const close = (time: number, z: number) => SODO_TRACKS.some((q, j) => fronts(q, time).some((s) => { const f = q.z[clamp(Math.round(s / STEP), 0, q.z.length - 1)], ahead = j ? z - f : f - z; return ahead < 130 && ahead > -LONG - 5; }));
/** Posts between the tracks with wires on both sides. Every point knows how far along the row it is, so that the row follows the land. */
function wires(): THREE.Group {
  const w = new Work(), POSTS = Array.from({ length: 22 }, (_, i) => 84 - i * 45.5), MID = -7.72;
  POSTS.forEach((z, i) => {
    w.box(0x8b9195, MID - 0.13, MID + 0.13, -0.3, 8.1, z - 0.02, z + 0.02, 'fklr'); for (const s of sides) w.box(0x8b9195, MID + s * 0.13 - 0.018, MID + s * 0.13 + 0.018, -0.3, 8.1, z - 0.12, z + 0.12, 'fklr'); w.box(0xa9a69e, MID - 0.32, MID + 0.32, -0.3, 0.22, z - 0.32, z + 0.32);
    for (const s of sides) { const t = MID + s * 2.18; w.bar(0x7b8185, [MID, 6.9, z], [t + s * 0.35, 6.3, z], 0.035, 5); w.bar(0x7b8185, [MID, 5.55, z], [t + s * 0.35, 6.3, z], 0.03, 5); w.bar(0x7b8185, [MID + s * 0.9, 5.88, z], [t, 5.12, z], 0.022, 4);
      if (i < POSTS.length - 1) { const n = POSTS[i + 1], at = (k: number) => z + (n - z) * k; w.bar(0x2b2f31, [t, 5.08, z], [t, 5.08, n], 0.016, 3); for (let k = 0; k < 4; k++) { const y = (q: number) => 6.3 - 2.6 * q * (1 - q); w.bar(0x2b2f31, [t, y(k / 4), at(k / 4)], [t, y((k + 1) / 4), at((k + 1) / 4)], 0.014, 3); if (k) w.flat(0x2b2f31, t - 0.006, t + 0.006, 5.08, y(k / 4), at(k / 4)); } } }
  });
  const g = w.done(), m = g.children[0] as THREE.Mesh; m.name = 'wires'; g.userData.row = { posts: POSTS, x: MID, rest: Float32Array.from(m.geometry.attributes.position.array), high: POSTS.map(() => 0) }; return g;
}
const settle: NonNullable<Landmark['fit']> = (o, land) => {
  const m = o.getObjectByName('wires') as THREE.Mesh, r = m.parent!.userData.row as { posts: number[]; x: number; rest: Float32Array; high: number[] }; let moved = false;
  r.posts.forEach((z, i) => { const h = land(o.position.x + r.x, o.position.z + z); if (h !== null && Math.abs(h - o.position.y - r.high[i]) > 0.02) { r.high[i] = h - o.position.y; moved = true; } }); if (!moved) return;
  const a = m.geometry.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const k = clamp((r.posts[0] - r.rest[i + 2]) / 45.5, 0, r.posts.length - 1), j = Math.min(r.posts.length - 2, Math.floor(k)); a[i + 1] = r.rest[i + 1] + r.high[j] + (r.high[j + 1] - r.high[j]) * (k - j); } m.geometry.attributes.position.needsUpdate = true; m.geometry.computeBoundingSphere();
};

// ---- Mount Baker station, on a bridge. The front looks to the plaza in the east; x runs along the tracks to the south, z to the west. ----

const BAKER: P2 = [47.5765, -122.2976], DECK = 8.2, UP = DECK + 0.6, EAST = 1.1, WEST = 6.05, BRICK = 0x7c4436;
function baker() {
  const w = new Work(), E = 1.37, B = 5, F = 11.1, TOP = 13.9, S = 0xb6bcbf, bays = [48, 41.2, 34.4, 27.5, 21.5, 15.5, 9.5, 3.5, -2.5, -8.5, -13, -19, -25, -31.2, -37.4, -43.6, -49.8, -56, -62.2, -68.4];
  for (const [at, way] of [[EAST, -1], [WEST, 1]]) w.half(at, way, () => {
    const from = way < 0 ? -68.4 : -37.4;
    // The platform, its yellow edge, and the pale band one sees from the street.
    w.level(0xffffff, -68.4, 48, E + 0.6, B, UP, 'tile'); w.row(48, 2.425, 0, () => w.level(0, -68.4, -68.4 + 2.425, E, E + 0.6, UP, 'edge')); w.level(0x5f6265, -68.4, 48, 3.3, 3.55, UP + 0.004); w.box(0xb4b2ab, -68.4, 48, UP - 0.4, UP, E, E + 0.35, 'kb'); w.box(0xbdbab3, -68.4, 48, DECK - 1.15, UP + 0.16, B - 0.02, B + 0.24, 'fklrtb'); w.level(0x5a5c5c, -68.4, 48, E + 0.3, B, DECK - 0.9);
    bays.forEach((x, i) => {
      // Brick below, dark steel above, and a beam under the platform.
      const hall = x < 27.6 && x > -13.1, open = x === -19; if (!open) { w.box(BRICK, x - 0.5, x + 0.5, -2.5, 5.7, B - 0.75, B + 0.3, 'fklr', '', 'brick'); w.box(0xbdbab3, x - 0.56, x + 0.56, 5.7, 5.9, B - 0.8, B + 0.36, 'fklrtb'); } for (const s of sides) w.box(IRON, x + s * 0.2 - 0.07, x + s * 0.2 + 0.07, open ? 4.3 : 5.9, UP + 4.3, B - 0.05, B + 0.2, 'fklr'); w.box(0x8f8e89, x - 0.3, x + 0.3, DECK - 1.7, DECK - 0.9, 1.9, B, 'fklrb');
      const n = bays[i + 1]; if (n === undefined) return; const roofed = x <= 28 && n >= from && Math.abs(x - 9.5) > 0.1, m = (x + n) / 2, wide = x - n;
      // The back of the platform: panes in dark frames, with a rail. Behind the halls it is open.
      if (!hall || x < -12.9) { if (x > 28) w.rail(n, x, UP + 0.16, B + 0.1, IRON, 0); else { w.panes(n + 0.27, x - 0.27, UP + 0.3, UP + 4.1, B + 0.08, { col: 0x9ab4bd, alpha: 0.3, frame: IRON, nx: 4, ys: [UP + 1.15, UP + 2.1, UP + 3.1], wide: 0.09 }); w.bar(S, [n + 0.3, UP + 1.02, B - 0.12], [x - 0.3, UP + 1.02, B - 0.12], 0.025, 5); } w.box(IRON, n, x, UP + 4.1, UP + 4.45, B - 0.08, B + 0.26, 'fkbt'); }
      // Tapered beams with a lamp at the end, and glass on top that climbs towards the track.
      for (const u of [x, m]) if (x <= 28 && n >= from) { w.rib(IRON, [[B + 0.2, UP + 3.75], [B + 0.2, UP + 4.25], [E + 0.15, UP + 4.95], [E + 0.15, UP + 4.8], [3.4, UP + 4.22]], u - 0.06, u + 0.06); w.box(0x8f9496, u - 0.11, u + 0.11, UP + 4.72, UP + 4.88, E - 0.25, E + 0.18, 'fklrt'); w.level(0, u - 0.1, u + 0.1, E - 0.23, E + 0.16, UP + 4.717, 'warm'); }
      if (roofed) { const y = (z: number) => UP + 4.4 + ((B + 0.5 - z) / (B + 0.5 - E - 0.2)) * 0.68, za = E + 0.2, zb = B + 0.5; const c = [[n, y(zb), zb], [x, y(zb), zb], [x, y(za), za], [n, y(za), za]] as [P3, P3, P3, P3]; w.glass(0x9cc7bb, 0.5, ...c).shade(0xa9dccb, 0.72, ...c); for (const k of span(0, 1, 4)) { const z = za + (zb - za) * k; w.box(k === 0 || k === 1 ? IRON : S, n, x, y(z) - 0.07, y(z) - 0.005, z - 0.03, z + 0.03, 'fkb'); } for (let k = 1; k < 5; k++) { const u = n + (wide * k) / 5; w.quad(S, [u - 0.02, y(zb) + 0.01, zb], [u + 0.02, y(zb) + 0.01, zb], [u + 0.02, y(za) + 0.01, za], [u - 0.02, y(za) + 0.01, za]); } }
      if (i === 5 || i === 11 || i === 15) w.sign('baker', m, UP + 3.1, 3, 2.1, 0.3, -90, 0.08); if (i === 7 || i === 13) w.sign(way < 0 ? 'led0' : 'led1', m, UP + 3.15, 2.9, 1.75, 0.38, -90, 0.16); if (i % 3 === 1 && x < 28) w.bench(m, UP, B - 0.55); if (i === 6 || i === 12) w.sub(m, B - 0.5, 180, () => { w.box(NAVY, -0.55, 0.55, UP, UP + 2.2, -0.08, 0.04); w.flat(0, -0.5, 0.5, UP + 0.6, UP + 2.1, 0.045, 'map'); });
    });
    // The hall over the stairs: three large frames with a fine grid, brick that follows the stairs, and a flat dark roof.
    for (const [a, b] of [[3.5, 15.5], [15.5, 27.5], [-8.5, 3.5]]) { w.panes(a + 0.18, b - 0.18, 0.7, TOP - 0.45, F, { col: 0x7f98a3, alpha: 0.4, frame: S, nx: 10, ys: span(1.7, TOP - 1.5, 10), wide: 0.055, deep: 0.1 }); }
    for (const x of [-8.5, 3.5, 15.5, 27.5]) w.box(IRON, x - 0.18, x + 0.18, -0.6, TOP, F - 0.22, F + 0.16, 'fklr'); w.box(IRON, -8.7, 27.75, TOP - 0.5, TOP, B, F + 0.42, 'flrtb'); w.box(0x8d8f8c, -8.5, 3.6, -2.5, 0.7, F - 0.2, F + 0.12, 'ft', 'conc');
    w.plate(BRICK, [[2.4, -2.5], [27.8, -2.5], [27.8, 10.2], [20.3, 10.2], [3.1, 1.25], [2.4, 1.25]], F - 0.1, F + 0.24, 'brick'); w.cut(0xc2bfb7, [[27.86, 10.2], [27.86, 10.4], [20.25, 10.4], [3.05, 1.45], [2.34, 1.45], [2.34, 1.25], [3.1, 1.25], [20.3, 10.2]], F - 0.16, F + 0.32, (p, q, e) => [p, q, e]); for (const y of [2.6, 6.2]) w.box(0xc2bfb7, 3.6 + (y - 1.25) * 1.92, 27.82, y, y + 0.1, F + 0.24, F + 0.27, 'ftb');
    w.sub(27.6, F, 90, () => { w.box(BRICK, -(F - B), 0, -2.5, 10.2, -0.1, 0.2, 'ft', '', 'brick'); w.panes(-(F - B) + 0.2, -0.1, 10.4, TOP - 0.45, 0.05, { col: 0x7f98a3, alpha: 0.4, frame: S, nx: 5, ys: [11.5, 12.5], wide: 0.055 }); });
    // Inside: the stairs and the moving stairs, a floor at the height of the platform, and lamps below the roof.
    w.level(0x8a8b88, -8.5, 27.5, B, F, 0.08, 'floor'); for (const [z0, z1] of [[6, 7.5], [8.4, 10.2]]) { w.tiled('steps', 0x8f9396, z0, z1, 0, 19, (p, q) => [4 + (q / 19) * 16.5, 0.1 + (q / 19) * (UP - 0.1), p]); for (const z of [z0, z1]) w.quad(0x74797c, [4, -0.4, z], [20.5, UP - 0.8, z], [20.5, UP + 0.9, z], [4, 1, z]); } w.box(0xb9b7b0, 20.5, 27.5, UP - 0.5, UP, B, F - 0.3, 'fklrtb', 'pale'); w.box(0xc4c1b8, -8.5, 20, -0.5, DECK - 1.1, B + 0.2, B + 0.25, 'f', 'pale');
    for (const x of span(-6, 25, 6)) for (const z of [6.9, 9.3]) w.level(0, x - 0.8, x + 0.8, z - 0.09, z + 0.09, TOP - 0.52, 'white'); for (let k = 0; k < 3; k++) w.sub(-6.6 + k * 1.3, B + 0.3, 0, () => { w.box(0x6b7073, -0.5, 0.5, 0.1, 2, 0, 0.2); w.flat(0, -0.46, 0.46, 0.2, 1.95, 0.21, 'ticket'); });
    // The lift, with a cube of light on top.
    const L = -13, R = -8.7, ys = [0.2, 3.3, 6.4, 9.5, 12.4]; for (const [x, z] of [[L, F + 0.3], [R, F + 0.3], [L, F - 3.6], [R, F - 3.6]]) w.box(IRON, x - 0.16, x + 0.16, -2, TOP + 0.4, z - 0.16, z + 0.16, 'fklr'); for (const y of [...ys, TOP + 0.2]) w.box(IRON, L, R, y - 0.12, y + 0.12, F - 3.6, F + 0.35, 'fklr'); w.box(0x3b4348, L + 1, R - 1, 0, TOP, F - 2.6, F - 0.8, 'fklr'); w.level(IRON, L - 0.2, R + 0.2, F - 3.8, F + 0.5, TOP + 0.42);
    w.panes(L, R, 0.2, TOP, F + 0.28, { col: 0x8fb0ba, alpha: 0.4, frame: IRON, nx: 3, wide: 0.06 }); w.sub(L, F + 0.3, -90, () => w.panes(0, 3.9, 0.2, TOP, 0, { col: 0x8fb0ba, alpha: 0.4, frame: IRON, nx: 3, wide: 0.06 })); for (const [x0, x1, z, t] of [[L + 0.25, R - 0.25, F, 0], [L + 0.25, R - 0.25, F - 3.3, 180]]) { void t; w.box(0xb8d8d2, x0, x1, TOP + 0.45, TOP + 2.35, z, z, 'f', 'frost'); } for (const x of [L + 0.25, R - 0.25]) w.box(0xb8d8d2, x, x, TOP + 0.45, TOP + 2.35, F - 3.3, F, 'l', 'frost'); for (const x of [L + 0.25, (L + R) / 2, R - 0.25]) for (const z of [F, F - 3.3]) w.box(IRON, x - 0.05, x + 0.05, TOP + 0.4, TOP + 2.4, z - 0.05, z + 0.05, 'fklr'); w.box(IRON, L + 0.05, R - 0.05, TOP + 2.35, TOP + 2.6, F - 3.5, F + 0.2, 'fklrt');
    // The way in below the tracks is open from the lift to the next brick: a dark beam with thin posts on it carries the platform. The name of the station, and a thin roof along the front.
    w.box(IRON, -25, -13, 3.5, 4.3, B - 0.1, B + 0.55, 'fkbt'); w.row(5, 1.95, 0, () => w.box(IRON, -23.45, -23.33, 4.3, DECK - 1.15, B + 0.28, B + 0.4, 'fklr')); w.sign('baker', -19, 3.2, B + 0.9, 3.6, 0.5, 0, 0.1); for (const x of [-20.5, -17.5]) w.bar(IRON, [x, 3.4, B + 0.9], [x, 4, B + 0.5], 0.02); w.box(0x4c5052, -25.5, 13.5, 3.42, 3.56, F - 0.2, F + 1.5, 'fklrtb'); w.box(SILVER, -25.5, 13.5, 3.38, 3.6, F + 1.5, F + 1.56, 'fktb'); w.level(0xd8d2c4, -25, -13, 0.8, B + 0.3, 4.6, 'pale'); for (const x of [-22.5, -19, -15.5]) for (const z of [1.6, 3.8]) w.level(0, x - 0.7, x + 0.7, z - 0.1, z + 0.1, 4.59, 'white'); for (const x of [-25.4, -20.2, -13.1]) w.box(IRON, x - 0.09, x + 0.09, -0.3, 3.45, F + 1.1, F + 1.28, 'fklr');
    for (const [x, c] of [[-14.2, 0xb93328], [-14.85, 0xe08a26], [-15.5, 0xe7e6e0], [-16.15, 0x2d7fb5]]) { w.box(c, x - 0.27, x + 0.27, 0.1, 1.15, B + 1, B + 1.45); w.box(0x1c2024, x - 0.2, x + 0.2, 0.55, 1, B + 1.45, B + 1.46, 'f'); } w.reader(-22, 0, B + 1.2); w.reader(-20.9, 0, B + 1.2);
    if (way < 0) { const z = F - 0.9; w.box(BRICK, -62.2, -53, -2.5, 4.4, B + 0.26, z, 'flr', '', 'brick'); w.box(0xc2bfb7, -62.3, -52.9, 4.4, 4.58, B + 0.26, z + 0.08, 'flrt'); w.panes(-62.1, -53.1, 4.6, UP + 3.3, z - 0.1, { col: 0x7f98a3, alpha: 0.42, frame: S, nx: 7, ys: [6.1, 7.6, 9.1, 10.6], wide: 0.055 }); for (const [x, t] of [[-62.1, -90], [-53.1, 90]]) w.sub(x, z - 0.1, t, () => w.panes(t < 0 ? 0 : -(z - B - 0.3), t < 0 ? z - B - 0.3 : 0, 4.6, UP + 3.3, 0, { col: 0x7f98a3, alpha: 0.42, frame: S, nx: 4, ys: [6.1, 7.6, 9.1, 10.6], wide: 0.055 })); for (const x of [-62.1, -53.1]) w.box(IRON, x - 0.14, x + 0.14, 4.6, UP + 3.4, z - 0.26, z + 0.04, 'fklr'); w.box(IRON, -62.4, -52.8, UP + 3.3, UP + 3.62, B + 0.2, z + 0.2, 'fklrtb'); }
  });
  // The kerb and the railing between the tracks.
  w.box(0xa9a79f, -68.4, 48, DECK, DECK + 0.32, 3.42, 3.72, 'fkt'); w.rail(-68.4, 48, DECK + 0.32, 3.57, IRON, 0, 0.95);
  return w.done();
}
/** The station leans with the bridge: read how high it is between the tracks, at two points. */
const level = new WeakMap<THREE.Object3D, number>();
const follow: NonNullable<Landmark['visit']> = (o, _t, _n, _x, _z, world) => {
  if (level.get(o) === world.version) return false; level.set(o, world.version); const a = -o.rotation.y, at = (u: number) => { const x = o.position.x + u * Math.cos(a) - 3.57 * Math.sin(a), z = o.position.z + u * Math.sin(a) + 3.57 * Math.cos(a), g = world.tile(x, z) ? world.floor(x, z, world.bed(o.position.x, o.position.z) + 9) : null; return g?.deck ? g.y - 0.08 : NaN; }, [p, q] = [at(-44), at(28)];
  if (p === p && q === q) { const k = (q - p) / 72; o.rotation.order = 'YXZ'; o.rotation.z = Math.atan(k); o.position.y = p + 44 * k - DECK; o.updateMatrixWorld(true); } return false;
};
const BAKER_SOUTH: P2[] = [[-178.3, -164.1], [-155.5, -159.9], [-138.3, -155.7], [-128.7, -152.4], [-114.4, -146.1], [-101.5, -138.9], [-87.1, -128.4], [-76.9, -119.3], [-63.8, -104.7], [-56.1, -93.7], [-49.3, -82.7], [32.4, 76], [42.2, 99], [46, 110.9], [49.3, 122.9], [51.8, 135.1], [53.7, 147.5], [54.8, 159.9], [55.3, 172.4], [51.9, 412.5], [51.2, 507.9], [50.2, 724.3], [51.3, 827.8], [51.1, 908.3], [50.4, 944.4], [46.7, 1020], [46.1, 1041.1], [47.5, 1072.8], [51.5, 1104.3], [57.1, 1131], [61.5, 1147], [67.9, 1167.4], [74.7, 1185.1], [313.4, 1743.2]];
const BAKER_NORTH: P2[] = [[318.5, 1743.4], [79.2, 1183.3], [70.9, 1161.3], [66, 1145.8], [61.9, 1131.1], [58.6, 1116.1], [55.1, 1096.2], [52.7, 1076.1], [51.5, 1055.8], [51.2, 1035.5], [54.7, 957.8], [56.3, 903.4], [54.9, 615.5], [59.6, 172.4], [59.1, 159.6], [57.9, 147], [56, 134.4], [50.4, 109.6], [42.6, 87.4], [37, 74.3], [-41.9, -79.8], [-49.7, -93.7], [-59.3, -107.2], [-70.1, -119.6], [-83.2, -131.6], [-95.1, -140.4], [-103.6, -145.7], [-112.9, -150.7], [-125.4, -156.4], [-135.9, -160.1], [-177, -171]];
const BAKER_TRACKS = [track(BAKER_NORTH, [[-5.8, -8.9]], 20), track(BAKER_SOUTH, [[-10.2, -6.6]], 75)];

// ---- The station of the university, by the stadium. Points are metres east and south on the map. ----

const HUSKY: P2 = [47.6499, -122.3039], HALL = 5.7, EDGE = 15;
/** The bridge from the hall to the campus, on the line of the map: x, z, half its width, how high it is. It ends flush with the deck that the map has there, and as wide. */
const BRIDGE: [number, number, number, number][] = [[2.4, -17.6, 2.05, 5.7], [2.4, -22.6, 2.05, 5.68], [2.3, -27.5, 2.25, 5.63], [2.2, -32.3, 2.25, 5.57], [1.5, -35.9, 2.25, 5.53], [0.8, -39.5, 2.25, 5.48], [0, -43.1, 2.25, 5.43], [-1.1, -46.3, 2.25, 5.38], [-2.4, -49.4, 2.2, 5.33], [-4, -52.4, 2.05, 5.28], [-6, -55.3, 1.8, 5.22], [-9.9, -60.9, 1.31, 5.12]];
/** How high one stands up there: on the bridge or in the hall. */
const upstairs = (x: number, z: number) => {
  if (x > 0.2 && x < 7 && z > -17.7 && z < EDGE - 0.4) return HALL;
  for (let i = 1; i < BRIDGE.length; i++) { const [ax, az, r, y] = BRIDGE[i - 1], [bx, bz, q, v] = BRIDGE[i], dx = bx - ax, dz = bz - az, k = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz); if (k > -0.05 && k < 1.05 && Math.hypot(x - ax - dx * k, z - az - dz * k) < r + (q - r) * k - 0.1) return y + (v - y) * k; }
  return undefined;
};
/** Who comes over the bridge stays on it. From the ground one does not get up there. */
const crossing: NonNullable<Landmark['visit']> = (o, _t, _n, _x, _z, world) => { if (level.get(o) === -1) return false; level.set(o, -1); world.walkways.push((x, z, _g, height) => { const h = upstairs(x - o.position.x + 3, z - o.position.z + 8); return h === undefined || o.position.y + h > height + 0.6 ? undefined : o.position.y + h; }); return false; };
function husky() {
  const w = new Work([3, 8], 180), D = HALL, TOP = 12.1, G = 0x566a74, S = 0xc9cdcf, C = 0xaeada8, X0 = -0.8, X1 = 7.9, Z0 = -17.6, Z1 = 35.9, STEEL = 0x9aa0a3, long = Z1 - Z0, P = 0.21;
  // The long hall upstairs: glass from below its floor up to a flat silver roof. Posts only on the long sides, a grid at the south end.
  for (const [a, b, r0, r1] of [[[X0, Z0], [X0, Z1], 0.3, EDGE - Z0], [[X1, Z1], [X1, Z0], Z1 - EDGE, long - 0.3]] as [P2, P2, number, number][]) w.on(a, b, (l) => { w.panes(0, l, D - 1.25, TOP, 0, { col: G, alpha: 0.52, frame: S, nx: 42, wide: 0.055, deep: 0.2 }); w.box(S, 0, l, D - 0.62, D - 0.12, -0.3, -0.12, 'f'); w.rail(r0, r1, D, -0.45, STEEL, 0); });
  w.on([X0, Z1], [X1, Z1], (l) => w.panes(0, l, D - 1.25, TOP, 0, { col: G, alpha: 0.5, frame: S, nx: 7, ys: span(D - 0.05, TOP - 1.2, 4), wide: 0.075, deep: 0.2 }));
  // Its floor ends above the entrance: from the plaza one looks through the glass into an open room as high as the house.
  w.box(0xb4b5b2, X0, X1, D - 0.6, D - 0.01, Z0, EDGE, 'fkb', 'pale'); w.level(0x9b9c9a, X0, X1, Z0, EDGE, D, 'floor'); w.box(S, X0 - 0.35, X1 + 0.35, TOP, TOP + 0.62, -23.5, Z1 + 0.35, 'fklrt'); w.level(0xd9dbda, X0 - 0.35, X1 + 0.35, -23.5, Z1 + 0.35, TOP, 'pale');
  for (const z of span(-21, 34, 16)) for (const x of [1.4, 5.7]) w.level(0, x - 0.09, x + 0.09, z - 0.75, z + 0.75, TOP - 0.02, 'white'); for (const z of span(-15, 33, 12)) w.box(0xb9bcbc, X0, X1, TOP - 0.35, TOP - 0.03, z - 0.09, z + 0.09, 'fkb');
  // Frames of concrete carry it, with room to ride through below.
  for (const z of [-22.6, -17.2, -8.6, 0]) for (const x of [X0 + 0.55, X1 - 0.55]) w.box(C, x - 0.45, x + 0.45, -1.5, z < -17 ? TOP : D - 0.6, z - 0.6, z + 0.6, 'fklr', 'conc'); for (const z of [-22.6, -17.2]) w.box(C, X0 + 0.1, X1 - 0.1, D - 1.5, D - 0.6, z - 0.6, z + 0.6, 'fkb', 'conc'); for (const z of [-13, -4.5, 5]) w.level(0, 2.4, 4.7, z - 0.1, z + 0.1, D - 0.61, 'white');
  // The glass room on the west side. Its silver edge runs along the hall and goes on in front of it as a roof over the entrance.
  w.on([-4.9, 10.8], [-4.9, 32.9], (l) => w.panes(0, l, 0.25, D + 0.3, 0, { col: G, alpha: 0.45, frame: S, nx: 19, ys: [1.6, 2.95, 4.3], wide: 0.05, deep: 0.18 })); w.on([-0.6, 10.8], [-4.9, 10.8], (l) => w.panes(0, l, 0.25, D + 0.3, 0, { col: G, alpha: 0.45, frame: S, nx: 4, ys: [1.6, 2.95, 4.3], wide: 0.05, deep: 0.18 })); w.box(C, -5, -0.6, -1.5, 0.25, 10.7, 33, 'fklrt', 'conc'); w.box(S, -5.1, -4.8, 0, D + 0.3, 32.75, 33.05, 'fklr');
  const F = Z1 + 0.12, R = X0 - 0.12, [lo, hi] = [D + 0.25, D + 1.35]; w.on([-5.4, 10.4], [-5.4, 39], (l) => w.flat(S, 0, l, lo, hi).flat(S, 25.3, 26.7, D + 0.52, D + 1.12, 0.012, 'n3720')); w.on([-5.4, 39], [2.7, 39], (l) => w.flat(S, 0, l, lo, hi).flat(0x595e60, 0.6, 7.5, D + 0.4, D + 1.15, 0.02, 'louvre')); w.on([2.7, 39], [2.7, F], (l) => w.flat(S, 0, l, lo, hi)); w.on([R, 10.4], [-5.4, 10.4], (l) => w.flat(S, 0, l, lo, hi)); w.on([2.7, F], [R, F], (l) => w.flat(S, 0, l, lo, hi));
  for (const [x0, x1, z0, z1] of [[-5.4, R, 10.4, 39], [R, 2.7, F, 39]]) w.level(S, x0, x1, z0, z1, hi).level(0xe3e4e2, x0, x1, z0, z1, lo, 'pale'); for (const [x, z] of [[-3.6, 34.4], [-3.6, 37], [-0.6, 37], [1.5, 37], [-3, 15], [-3, 21], [-3, 27]]) w.level(0, x - 0.55, x + 0.55, z - 0.08, z + 0.08, lo - 0.01, 'white');
  // The way in from the plaza: broad posts, a beam, and the name on two rods.
  for (const [x, wide] of [[-0.4, 1.3], [7.2, 1.4]]) w.box(C, x - wide / 2, x + wide / 2, -1.5, D + 0.25, 33.2, 34.6, x > 0 ? 'fr' : 'f', 'conc').box(C, x - wide / 2, x + wide / 2, -1.5, D + 0.25, 33.2, 34.6, x > 0 ? 'kl' : 'klr', 'indoor'); w.box(C, 0.2, 6.5, D - 1.4, D - 0.5, 33.3, 34.5, 'ft', 'conc').box(C, 0.2, 6.5, D - 1.4, D - 0.5, 33.3, 34.5, 'k', 'indoor').level(C, 0.2, 6.5, 33.3, 34.5, D - 1.4, 'pale'); w.sign('uw', 0.9, 3.62, 36.6, 4.2, 0.78, 180, 0.12); for (const x of [-0.7, 2.5]) w.bar(IRON, [x, 4, 36.6], [x, D + 0.25, 36.6], 0.025); w.box(IRON, -3.7, -1.9, 3.7, 4.7, 34.8, 35, 'fklrtb'); w.on([-3.7, 35], [-1.9, 35], () => w.flat(0, 0.08, 1.72, 3.78, 4.62, 0.01, 'led0')); w.bar(IRON, [-2.8, 4.7, 34.9], [-2.8, D + 0.25, 34.9], 0.03);
  // Inside: broad steps on the left, a moving stair on the right, and between them the way down to the trains.
  w.paving(0x8c8d8a, X0, X1, 10.9, 33.2, () => P).paving(0x8c8d8a, X0, X1, 33.2, 34.5, (_x, z) => P - 0.09 * (z - 33.2)).box(C, X0, X1, -0.4, 0.075, 34.3, 34.5, 'f'); w.box(C, X0, X1, 0, D - 0.6, 10.7, 10.9, 'k', 'conc').box(C, X0, X1, 0, D - 0.6, 10.7, 10.9, 'f', 'indoor'); w.on([X1, 33.2], [X1, 10.9], (l) => w.panes(0, l, 0.1, D - 1.25, 0, { col: G, alpha: 0.45, frame: S, nx: 18, ys: [2.2], wide: 0.055, deep: 0.18 }));
  w.stair(0xb7b5ae, 0.75, 2.95, 29.8, P, 23.4, D / 2).box(0xb7b5ae, 0.75, 2.95, D / 2 - 0.4, D / 2, 21.7, 23.4, 'tb', 'pale').stair(0xb7b5ae, 0.75, 2.95, 21.7, D / 2, EDGE, D); const line: P2[] = [[29.8, P], [23.4, D / 2], [21.7, D / 2], [EDGE, D]];
  for (const x of [0.65, 3.05]) line.slice(1).forEach(([z1, y1], i) => { const [z0, y0] = line[i], q = (y: number, z: number): P3 => [x, y, z]; w.quad(0xa3a19a, q(y0 - 0.45, z0), q(y1 - 0.45, z1), q(y1 + 0.18, z1), q(y0 + 0.18, z0), 'pale'); w.guard(q(y0 + 0.1, z0), q(y1 + 0.1, z1), STEEL, 0.13, 0.95); });
  for (const x of [5.05, 6.75]) { // glass, a black band one holds, and its round end
    w.quad(0x3d4347, [x, -0.3, 31.4], [x, D - 0.75, 16.4], [x, D + 0.12, 16.4], [x, 0.24, 30.4]).glass(0x9fb4b8, 0.35, [x, 0.2, 30.4], [x, D + 0.12, 16.4], [x, D + 0.95, 16.4], [x, 1, 30.4]).quad(0x3d4347, [x, 0.06, 31.9], [x, 0.06, 30.4], [x, 0.3, 30.4], [x, 0.3, 31.9]);
    const grip: [number, number][] = [[EDGE - 0.4, D + 0.98], [16.4, D + 0.98], [30.4, 1.04], [31.7, 1], [31.98, 0.86], [32.04, 0.62], [31.9, 0.42]]; grip.slice(1).forEach(([z, y], i) => w.bar(0x16191b, [x, grip[i][1], grip[i][0]], [x, y, z], 0.05, 6));
  }
  w.tiled('steps', 0x8f9396, 5.15, 6.65, 0, 15, (p, q) => [p, 0.12 + (q / 15) * (D - 0.12), 30.4 - (q / 15) * 14]).level(0x9a9ea0, 5.15, 6.65, 30.3, 31.8, P + 0.02).level(0x9a9ea0, 5.15, 6.65, EDGE, 16.4, D + 0.01).quad(0x5c6164, [5.05, -0.4, 31], [5.05, D - 0.75, 16.4], [6.75, D - 0.75, 16.4], [6.75, -0.4, 31]); for (const x of [5, 6.8]) w.box(0x5c6164, x - 0.06, x + 0.06, D - 0.7, D + 0.1, EDGE, 16.4, 'lrtb');
  w.level(0x08090a, 3.3, 4.8, 16, 28.6, P + 0.01); for (let k = 0; k < 4; k++) w.level([0x8f9396, 0x5a5d5f, 0x323435, 0x191b1c][k], 3.4, 4.7, 28.6 + 0.4 * (3 - k), 29 + 0.4 * (3 - k), P + 0.015 - k * 0.001, 'steps'); for (const x of [3.3, 4.8]) { w.glass(0x9fb4b8, 0.35, [x, 0.08, 30.4], [x, 0.08, 16], [x, 1, 16], [x, 1, 30.4]); w.bar(STEEL, [x, 1.02, 30.4], [x, 1.02, 16], 0.03, 5); w.bar(0x16191b, [x + (x < 4 ? 0.1 : -0.1), 1, 30.5], [x + (x < 4 ? 0.1 : -0.1), 0.08, 28.4], 0.045, 6); } w.sub(4.05, 16, 0, () => w.glass(0x9fb4b8, 0.35, [-0.75, 0.08, 0], [0.75, 0.08, 0], [0.75, 1, 0], [-0.75, 1, 0]));
  for (const [a, b] of [[X0 + 0.15, 0.6], [3.1, 5], [6.8, X1 - 0.15]]) w.glass(0xa9bcc0, 0.3, [a, D, EDGE], [b, D, EDGE], [b, D + 1.05, EDGE], [a, D + 1.05, EDGE]).bar(STEEL, [a, D + 1.07, EDGE], [b, D + 1.07, EDGE], 0.03, 5);
  w.box(C, X0 + 0.1, X0 + 0.3, 0, lo, 10.8, 30, 'lrt', 'indoor'); w.on([-0.75, 12], [-0.75, 30], () => { for (let k = 0; k < 4; k++) { w.box(0x6b7073, 2 + k * 1.4, 3.05 + k * 1.4, 0.25, 2.2, 0, 0.3, 'flrt'); w.flat(0, 2.07 + k * 1.4, 2.98 + k * 1.4, 0.45, 2.15, 0.31, 'ticket'); } w.flat(0, 9, 10.2, 0.8, 2.5, 0.03, 'map').flat(0, 11, 12.1, 0.8, 2.45, 0.03, 'poster0').flat(0, 13, 14.1, 0.8, 2.45, 0.03, 'poster1'); });
  w.box(C, X1, 11.4, -1.5, D - 0.7, 0, 10.6, 'fkrt', 'conc'); w.on([11.4, 10.6], [11.4, 0], () => w.flat(0x7d8285, 1, 9.6, 1, 3.6, 0.02, 'louvre')); w.reader(-2.6, 0, 35.4); w.reader(-1.6, 0, 35.4); w.reader(5.6, 0, 35.3);
  // The bridge: a curved deck with close bars at its sides, on pairs of round posts. Where it meets the deck of the map it is open.
  const dir = BRIDGE.map((_, i): P2 => { const a = BRIDGE[Math.max(0, i - 1)], b = BRIDGE[Math.min(BRIDGE.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), at = (i: number, r: number, y: number): P3 => [BRIDGE[i][0] + dir[i][0] * r, BRIDGE[i][3] + y, BRIDGE[i][1] + dir[i][1] * r], last = BRIDGE.length - 1;
  BRIDGE.forEach(([x, z, r], i) => {
    if (i === 3 || i === 7) for (const s of sides) { const [u, , v] = at(i, s * 1.72, 0); w.turn(C, u, v, [[0.27, -1.5], [0.27, HALL - 1.35], [0.42, HALL - 0.95]], 12); }
    if (i === 2 || i === 8) { const [u, y, v] = at(i, r - 0.12, 0); w.turn(0x8f9598, u, v, [[0.07, y], [0.045, y + 4.3]], 6); const [a, , b] = at(i, r - 1.1, 0); w.bar(0x8f9598, [u, y + 4.28, v], [a, y + 4.4, b], 0.04, 5); w.box(0x8f9598, a - 0.2, a + 0.2, y + 4.36, y + 4.46, b - 0.13, b + 0.13, 'fklrt').level(0, a - 0.17, a + 0.17, b - 0.1, b + 0.1, y + 4.355, 'white'); }
    if (!i) return; const q = BRIDGE[i - 1][2]; void x; void z;
    w.quad(0xc4c2bb, at(i - 1, -q, 0), at(i - 1, q, 0), at(i, r, 0), at(i, -r, 0), 'pale').quad(0x9d9b95, at(i - 1, 0.35 - q, -0.85), at(i - 1, q - 0.35, -0.85), at(i, r - 0.35, -0.85), at(i, 0.35 - r, -0.85)); w.quad(0x8b8983, at(i, -r, 0.004), at(i, r, 0.004), at(i, r, 0.004).map((v, k) => v + (at(i - 1, q, 0.004)[k] - v) * 0.006) as P3, at(i, -r, 0.004).map((v, k) => v + (at(i - 1, -q, 0.004)[k] - v) * 0.006) as P3);
    for (const s of sides) { const [a, b] = [at(i - 1, s * q, 0), at(i, s * r, 0)], up = ([u, y, v]: P3, h: number): P3 => [u, y + h, v]; w.quad(0xb7b5ae, up(a, -0.45), up(b, -0.45), up(b, 0.13), up(a, 0.13)).quad(0xc9c7c0, up(a, 0.13), up(b, 0.13), at(i, s * (r - 0.22), 0.13), at(i - 1, s * (q - 0.22), 0.13)).quad(0xb7b5ae, at(i - 1, s * (q - 0.22), 0), at(i, s * (r - 0.22), 0), at(i, s * (r - 0.22), 0.13), at(i - 1, s * (q - 0.22), 0.13)); w.quad(0xa3a19b, at(i - 1, s * (q - 0.35), -0.85), at(i, s * (r - 0.35), -0.85), up(b, -0.45), up(a, -0.45)); w.guard(at(i - 1, s * (q - 0.1), 0.13), at(i, s * (r - (i === last ? 0 : 0.1)), 0.13), STEEL, 0.115, 1.08); }
    if (i === last) w.quad(0xa3a19b, at(i, 0.35 - r, -0.85), at(i, r - 0.35, -0.85), at(i, r, -0.4), at(i, -r, -0.4));
  });
  w.guard([4.45, D, -17.5], [6.9, D, -17.5], STEEL, 0.115, 1.2);
  // Tall dark lamps on the plaza, and a bed with rust-coloured grass behind a low wall.
  for (const [x, z] of [[-9.5, 14], [-8, 44], [6, 47]]) { w.box(IRON, x - 0.07, x + 0.07, -0.4, 4.7, z - 0.07, z + 0.07, 'fklr'); w.box(IRON, x - 0.75, x + 0.1, 4.68, 4.8, z - 0.17, z + 0.17, 'fklrt'); w.level(0, x - 0.7, x - 0.15, z - 0.13, z + 0.13, 4.675, 'white'); }
  const bed: P2[] = [[-20, 45], [-13.6, 45], [-12.2, 41], [-12.2, 24], [-19, 23.4]], soil = 1.38; bed.forEach((a, i) => w.on(a, bed[(i + 1) % bed.length], (l) => w.box(C, 0, l, -0.5, 1.52, -0.32, 0, 'fkt', 'conc')));
  for (let i = 1; i < 4; i++) { const [a, b, c] = [bed[0], bed[i], bed[i + 1]].map(([x, z]): P3 => [x, soil, z]); w.quad(0x54452f, a, b, c, c); }
  for (let i = 0; i < 250; i++) { const x = -19 + 6.3 * luck(i, 11), z = 24.6 + 19.6 * luck(i, 12), bush = z > 40.5 + 2 * luck(i, 13); for (let k = 0; k < 7; k++) { const a = tau * luck(i * 9 + k, 14), r = 0.18 + 0.32 * luck(i * 9 + k, 15), h = (bush ? 0.45 : 0.72) + 0.3 * luck(i, 16), u = Math.cos(a), v = Math.sin(a), e = bush ? 0.09 : 0.05, tip: P3 = [x + u * r, soil + h, z + v * r]; w.quad((bush ? [0x7f8a2c, 0x9aa136, 0x66772a] : [0x9b5b34, 0xb97a49, 0xc89c62, 0x87502f])[Math.floor(luck(i * 9 + k, 17) * (bush ? 3 : 4))], [x + v * e, soil - 0.05, z - u * e], [x - v * e, soil - 0.05, z + u * e], tip, tip); } }
  return w.done();
}

// ---- Capitol Hill: three small houses over one deep station. Points are metres east and south on the map. ----

const HILL: P2 = [47.6194, -122.3202], BLOCK = 0xa8a59d;
/** Frosted panes with a lamp behind, in dark frames. */
const frosted = (w: Work, x0: number, x1: number, y0: number, y1: number, n: number, frame = IRON) => { const k = (x1 - x0) / n; for (let i = 0; i < n; i++) w.flat(0xffffff, x0 + k * i + 0.03, x0 + k * (i + 1) - 0.03, y0, y1, 0, 'frost'); for (const x of span(x0, x1, n)) w.box(frame, x - 0.035, x + 0.035, y0, y1, -0.05, 0.06, 'flr'); for (const y of [y0, y1]) w.box(frame, x0, x1, y - 0.05, y + 0.05, -0.05, 0.07, 'ftb'); };
const machines = (w: Work, x: number, n: number, z = 0) => { for (let k = 0; k < n; k++) { w.box(0x6b7073, x + k * 1.25, x + k * 1.25 + 1, 0.05, 2, z, z + 0.3, 'flrt'); w.flat(0, x + 0.05 + k * 1.25, x + 0.95 + k * 1.25, 0.22, 1.95, z + 0.31, 'ticket'); } };
/** A climbing plant on a post: stems from the ground, thick below and thin above, and many small pointed leaves along them. */
function climb(w: Work, x: number, y: number, z: number, seed: number) {
  for (let s = 0; s < 4; s++) {
    const top = y + 2.6 + 2.6 * luck(seed, s + 20), lean = (s - 1.5) * (0.12 + 0.3 * luck(seed, s + 30)), at = (k: number): P3 => [x + lean * k + 0.1 * Math.sin(k * 9 + s * 2 + seed), y + (top - y) * k, z + 0.07 + 0.05 * Math.cos(k * 11 + s * 1.7)];
    for (let i = 0; i < 6; i++) w.bar(0x5b4a35, at(i / 6), at((i + 1) / 6), 0.016 - i * 0.0018, 3);
    for (let i = 0; i < 96; i++) {
      const n = seed * 400 + s * 100 + i, k = 0.16 + 0.84 * luck(n, 41), [u, v, d] = at(k), wide = 0.44 * (1.12 - k), a = tau * luck(n, 42), p = u + wide * (luck(n, 43) + luck(n, 44) - 1) * 1.5, q = v + 0.16 * (luck(n, 45) - 0.5), r = d + 0.02 + 0.13 * luck(n, 46), size = 0.055 + 0.045 * luck(n, 47), dx = Math.cos(a) * 0.5, dy = -0.45 - 0.55 * Math.abs(Math.sin(a)), dz = 0.35 + 0.3 * luck(n, 48);
      w.quad([0x5c7334, 0x48632c, 0x6f8440, 0x3d5627, 0x7c7a35, 0x864a2c][Math.floor(luck(n, 49) ** 1.5 * 6)], [p - dx * size * 0.3, q - dy * size * 0.3, r], [p + dx * size - dy * size * 0.62, q + dy * size + dx * size * 0.62, r + dz * size * 0.5], [p + dx * size * 2.3, q + dy * size * 2.3, r + dz * size * 0.3], [p + dx * size + dy * size * 0.62, q + dy * size - dx * size * 0.62, r + dz * size * 0.5]);
    }
  }
}
function hillNorth() {
  const w = new Work([-16, -28], 270), Y = 4.35, T = 6.75, low = -2.4;
  // The street side: a low wall of blocks, large panes, a thin roof, and a long band of frosted glass above it.
  w.on([0.4, -46.2], [-32.4, -46.2], (l) => {
    w.flat(BLOCK, 0, 29.6, low, 1, 0, 'block'); w.box(0xb9b6ae, 7.4, 29.6, 1, 1.12, -0.12, 0.06, 'ft'); w.panes(7.6, 29.4, 1.12, 4.1, -0.05, { col: 0x93a7a4, alpha: 0.3, frame: IRON, nx: 17, ys: [2.1, 3.1], wide: 0.06 }); w.box(BRONZE, 7, l + 1.2, Y - 0.12, Y + 0.12, -1, 1.25, 'fklrtb'); w.box(0x8d8a83, 29.4, 29.75, low, Y, -0.3, 0.05, 'fklr', 'conc');
    w.sub(0, -0.9, 0, () => frosted(w, 7.2, l - 0.3, Y + 0.3, T - 0.3, 18)); w.box(IRON, 7, l + 0.2, T - 0.25, T, -9.2, -0.45, 'fklrtb'); w.box(BLOCK, 7, l, Y, T - 0.25, -8.75, -8.55, 'fk', 'block'); w.level(0x9c9a93, 7.2, l, -8.6, -0.9, Y + 0.1, 'pale'); for (let k = 0; k < 7; k++) w.level(0, 9 + k * 3.2, 10.6 + k * 3.2, -3, -2.8, Y - 0.15, 'white');
    // A tower with slats for the air of the tunnels.
    w.box(BLOCK, 0, 7, low, 4.6, -8.4, 0, 'fkl', 'block'); w.box(0xb9bdbe, 0.15, 6.9, 4.6, 9.4, -8.2, -0.15, 'fklr', 'louvre'); w.box(0x8f9496, 0, 7.05, 9.4, 9.6, -8.4, 0, 'fklrt'); for (const x of [0.15, 2.4, 4.65, 6.9]) w.box(0x9ea3a5, x - 0.07, x + 0.07, 4.6, 9.4, -0.2, -0.05, 'flr');
  });
  // The corner on Broadway is open below the roof; a tall pier stands at its right.
  w.on([-32.4, -46.2], [-32.4, -36.4], (l) => { w.sub(0, -0.9, 0, () => frosted(w, 0.9, l - 1.1, Y + 0.3, T - 0.3, 5)); w.box(0xb3ab9c, l - 1.05, l, low, T + 0.75, -6, 0.35, 'fklrt', 'conc').box(0xb3ab9c, l - 1.32, l - 1.05, low, Y, -0.42, 0.35, 'flk', 'conc'); w.box(BRONZE, -1.2, l - 1, Y - 0.13, Y + 0.13, -1, 1.3, 'fklrtb'); w.box(IRON, 1.6, l - 1.05, 3.55, 4.2, -2.6, -2.35, 'fkb'); w.sign('hill', l - 3.4, 3.15, 0.35, 2.9, 0.44, 0, 0.1); for (const x of [l - 4.4, l - 2.4]) w.bar(IRON, [x, 3.35, 0.35], [x, Y - 0.1, 0.35], 0.02); w.flat(0, l - 0.8, l - 0.25, 1.7, 1.96, 0.36, 'n140'); w.sign('blade', 0.3, 3.05, 1.3, 0.62, 0.87, 90, 0.1); w.bar(IRON, [0.3, 3.4, 1.3], [0.3, Y, 1.3], 0.03); });
  // The bright room behind the panes, with machines and a plain wall of red and white.
  w.paving(0x9d9f9f, -32.4, -7, -46, -37.6, (x) => 0.07 + 0.115 * clamp((-26 - x) / 6, 0, 1)).box(0x8b8780, -32.4, -32.3, -0.4, 0.18, -46, -37.6, 'l'); w.on([-7, -37.7], [-32, -37.7], () => { for (let k = 0; k < 5; k++) w.flat(0, k * 5, k * 5 + 5, 0, Y, 0, 'room'); for (let k = 0; k < 5; k++) w.flat(0, 7.5 + k * 3.1, 10.6 + k * 3.1, 2.5, Y - 0.1, 0.03, 'stripes'); machines(w, 17, 3); w.box(0x596065, 13.4, 15, 0, 2.3, 0, 0.05, 'flrt'); w.flat(0, 11.2, 12.4, 0.6, 2.3, 0.03, 'map').flat(0, 9.3, 10.4, 0.6, 2.25, 0.03, 'poster1').flat(0, 5, 6.1, 0.6, 2.25, 0.03, 'poster0'); }); w.on([-6.8, -46], [-6.8, -37.7], (l) => w.flat(0, 0, l, 0, Y, 0, 'room')); w.reader(-29.6, 0, -43.4); w.reader(-29.6, 0, -40.6);
  // The rest of the house goes down the hill in plain blocks.
  w.mass(BLOCK, [[-32.4, -37.6], [-0.2, -37.8], [-0.2, -7.9], [-13.2, -8], [-16.8, -32.9], [-32.3, -36.4]], low, 4.7, 'block', 0x6f6c66, [0]); w.box(0x8f9496, -9, -4, 4.4, 5.8, -30, -24); w.box(0x8f9496, -11, -8, 4.4, 5.4, -18, -15);
  return w.done();
}
function hillSouth() {
  const w = new Work([-5, 100], 0), low = -1.6, Y = 4.75, M = 0xb9bec0;
  // The tower of ribbed metal on a foot of concrete.
  const T0: P2 = [-3, 84.6], T1: P2 = [1.2, 88.7], corners: P2[] = [[T0[0], T0[1]], [T0[0], T1[1]], [T1[0], T1[1]], [T1[0], T0[1]]]; corners.forEach((a, i) => w.on(a, corners[(i + 1) % 4], (l) => { w.box(0xb9b6ae, -0.08, l + 0.08, low, 1, -0.3, 0.08, 'ft', 'conc'); const n = 13, k = l / n; for (let j = 0; j < n; j++) { const x = j * k; w.flat(M, x, x + k * 0.72, 1, 11.2, 0, '', 'steel'); w.quad(M, [x + k * 0.72, 1, 0], [x + k * 0.8, 1, 0.07], [x + k * 0.8, 11.2, 0.07], [x + k * 0.72, 11.2, 0], '', 'steel'); w.flat(M, x + k * 0.8, x + k * 0.94, 1, 11.2, 0.07, '', 'steel'); w.quad(M, [x + k * 0.94, 1, 0.07], [x + k, 1, 0], [x + k, 11.2, 0], [x + k * 0.94, 11.2, 0.07], '', 'steel'); } w.box(0x8b9092, -0.1, l + 0.1, 11.15, 11.32, -0.2, 0.12, 'ftb'); })); w.level(0x8b9092, T0[0], T1[0], T0[1], T1[1], 11.25);
  // The open front on Denny Way: a metal roof that reaches far out, the name, and a lantern of frosted glass above.
  w.box(0x9a9c9b, -12.7, -1.6, Y, Y + 0.32, 79.7, 87, 'fklrt'); w.box(0x9a9c9b, -12.5, -2.9, Y, Y + 0.3, 87, 92.1, 'fklrt'); w.level(0xd6d6d1, -12.6, -2.9, 79.7, 92, Y, 'pale'); w.level(0xd6d6d1, -2.9, -1.6, 79.7, 84.6, Y, 'pale'); for (let x = -12.2; x < -2; x += 1.3) w.box(0x7d8182, x - 0.05, x + 0.05, Y - 0.16, Y, 79.9, 87, 'flrkb'); for (const x of [-10.5, -7.3, -4.1]) w.level(0, x - 0.6, x + 0.6, 81, 81.2, Y - 0.17, 'white');
  const lamp: P2[] = [[-9.6, 83.6], [-9.6, 88.6], [-4.4, 88.6], [-4.4, 83.6]]; lamp.forEach((a, i) => w.on(a, lamp[(i + 1) % 4], (l) => { w.box(BRONZE, 0, l, Y + 0.3, Y + 0.75, -0.1, 0.05, 'ft'); frosted(w, 0, l, Y + 0.75, Y + 3.05, i % 2 ? 3 : 3); })); w.box(IRON, -9.95, -4.05, Y + 3.05, Y + 3.3, 83.25, 88.95, 'fklrtb');
  w.on([-3, 82.4], [-12.6, 82.4], (l) => { w.box(0x8f9496, 0, 0.35, low, Y, -0.35, 0.05, 'flrk'); w.flat(BLOCK, 7, l, low, Y, 0, 'lit'); w.box(IRON, 0.3, 7, 3.75, Y, -0.5, -0.25, 'fkb'); w.box(IRON, 3.55, 3.65, 0, 3.8, -0.45, -0.3, 'fklr'); w.sign('hill', 2.4, 3.45, 0.9, 2.9, 0.44, 0, 0.1); for (const x of [1.4, 3.4]) w.bar(IRON, [x, 3.6, 0.9], [x, Y - 0.05, 0.9], 0.02); w.flat(0, 7.5, 8.05, 1.7, 1.96, 0.02, 'n935'); w.sign('blade', 7.6, 3.3, 0.55, 0.62, 0.87, 90, 0.1); });
  for (const [a, b] of [[82.4, 83.4], [83.4, 84.6], [84.6, 92]]) w.paving(0x9d9f9f, -10, -3.2, a, b, (x, z) => { const k = clamp((z - 83.4) / 1.2, 0, 1); return (0.17 - (x + 6.5) * 0.045) * (1 - k) + 0.1 * k; }); w.on([-3.2, 91.8], [-10, 91.8], (l) => { w.flat(0, 0, l, 0, Y, 0, 'room'); w.flat(0, 2.6, 6.4, 0.9, 4.5, 0.03, 'stripes'); w.box(0x596065, 0.4, 1.9, 0, 2.3, 0, 0.05, 'flrt'); }); w.on([-10, 91.8], [-10, 82.6], (l) => w.flat(0, 0, l, 0, Y, 0, 'room').flat(0, 5.9, 7.1, 0.7, 2.4, 0.03, 'map').flat(0, 4, 5.1, 0.7, 2.35, 0.03, 'poster0')); w.on([-3.2, 82.6], [-3.2, 91.8], (l) => { w.panes(0, 2, 0.1, Y, 0, { col: 0x93a7a4, alpha: 0.3, frame: IRON, nx: 2, ys: [2.1, 3.1], wide: 0.06 }); w.flat(0, 2, l, 0, Y, 0, 'room'); machines(w, 2.6, 3); }); w.reader(-8, 0, 85); w.reader(-5, 0, 85);
  // The side on Nagle Place: blocks with a long window, red frames for climbing plants, and slats at the end.
  const H = 4.9; w.on([0.6, 120.7], [0.6, 88.7], (l) => {
    w.flat(BLOCK, 0, l, low, 1.2, 0, 'block').flat(BLOCK, 0, 15.5, 1.2, H, 0, 'block').flat(BLOCK, 30.5, l, 1.2, H, 0, 'block').flat(BLOCK, 15.5, 30.5, 4, H, 0, 'block'); w.panes(15.5, 30.5, 1.2, 4, -0.12, { col: 0x5e7276, alpha: 0.62, frame: IRON, nx: 11, ys: [2.6], wide: 0.07 }); w.flat(0x4a4d4e, 15.5, 30.5, 1.2, 4, -1.6); w.box(IRON, -0.05, l, H, H + 0.14, -0.4, 0.07, 'ft'); w.sub(0, -2, 0, () => frosted(w, 14, l - 0.6, H + 0.1, H + 1.15, 9)); w.box(IRON, 13.8, l - 0.4, H + 1.15, H + 1.32, -7, -1.75, 'fklrt');
    for (let k = 0; k < 7; k++) { const x = 0.9 + k * 2.1; w.box(0x7d1f1b, x - 0.06, x + 0.06, low, 3.3, 0.5, 0.62, 'fklrt'); w.box(0x7d1f1b, x - 0.05, x + 0.05, 3.18, 3.3, 0, 0.6, 'lrtb'); } for (const y of [1.2, 2.2, 3.2]) w.box(0x7d1f1b, 0.9, 13.5, y, y + 0.08, 0.53, 0.6, 'fktb'); for (let k = 0; k < 7; k++) climb(w, 0.9 + k * 2.1, low, 0.56, k);
  });
  w.mass(BLOCK, [[0.6, 88.7], [0.6, 120.7], [-12.4, 120.8], [-12.6, 82.4], [-10, 82.4], [-10, 91.9], [-3, 91.9], [-3, 88.7]], low, H, 'block', 0x6f6c66, [0, 3, 4, 5, 6]); w.box(0xb9bdbe, -11.6, -1, H - 0.1, 8.6, 111, 120, 'fklr', 'louvre'); w.box(0x8f9496, -11.8, -0.8, 8.6, 8.8, 110.8, 120.2, 'fklrt');
  return w.done();
}
function hillWest() {
  const w = new Work([-74, 111], 90), low = -1.2, Y = 4.45, bronze = 0x6a4a36;
  // The front on Broadway. From the left: an open bay, a wide one, one with the name below the lantern, and a wall of blocks.
  w.on([-62.6, 119.2], [-62.6, 102.7], (l) => {
    w.box(bronze, -0.5, l + 0.5, Y, Y + 0.55, -4.6, 1.5, 'fklrt'); w.box(0x8b8780, 0, l, Y, Y + 0.45, -9.05, -4.6, 'klrt'); w.level(0xd8d3c8, -0.5, l + 0.5, -4.6, 1.5, Y, 'pale'); w.level(0xd8d3c8, 0, l, -9, -4.6, Y, 'pale'); for (let x = 0.4; x < l; x += 2.1) w.box(bronze, x - 0.06, x + 0.06, Y - 0.2, Y, -4.5, 1.3, 'flrkb');
    for (const x of [0.6, 8.9, 14.1]) { w.turn(0xc0beb8, x, 0.1, [[0.3, low], [0.3, 0.2]], 12); w.turn(0xd2d6d8, x, 0.1, [[0.31, 0.2], [0.31, 2.1], [0.27, 2.12]], 12); w.turn(0xaaa79f, x, 0.1, [[0.27, 2.1], [0.27, Y]], 12); }
    w.box(BLOCK, 14.4, l, low, Y, -3, 0, 'flr', 'lit'); w.flat(0, 14.9, 15.5, 1.55, 1.85, 0.02, 'n1827').flat(0, 14.9, 15.5, 0.75, 1.5, 0.02, 'poster0'); w.sign('hill', 11.5, 3.62, 0.5, 3.1, 0.48, 0, 0.1); for (const x of [10.4, 12.6]) w.bar(IRON, [x, 3.8, 0.5], [x, Y, 0.5], 0.02); for (const [a, b] of [[1, 5.5], [10, 13]]) w.box(0, a, b, Y - 0.13, Y - 0.08, 0.95, 1.1, 'fb', 'white'); w.sign('blade', 0.6, 3.1, 0.75, 0.62, 0.87, 90, 0.1);
    w.sub(0, -0.5, 0, () => frosted(w, 8.9, 14.3, Y + 1.05, Y + 3.35, 4)); w.box(bronze, 8.8, 14.4, Y + 0.45, Y + 1.05, -5.4, -0.42, 'fklr'); w.sub(0, -5.3, 0, () => frosted(w, 8.9, 14.3, Y + 1.05, Y + 3.35, 4)); for (const x of [8.9, 14.3]) w.sub(x, -0.5, x < 10 ? -90 : 90, () => frosted(w, x < 10 ? 0 : -4.8, x < 10 ? 4.8 : 0, Y + 1.05, Y + 3.35, 3)); w.box(IRON, 8.55, 14.65, Y + 3.35, Y + 3.6, -5.6, -0.15, 'fklrtb');
    // The bright room: panels, a plain wall of red and white, machines, the lift.
    w.paving(0x9d9f9f, 0, 14.4, -9, 0.4, () => 0.185).flat(0x8b8780, 0, 14.4, -0.4, 0.185, 0.4); w.sub(0, -9, 0, () => { w.flat(0, 0, 7.2, 0, Y, 0, 'room').flat(0, 7.2, 14.4, 0, Y, 0, 'room').flat(0, 9, 14.2, 0.9, Y - 0.1, 0.03, 'stripes'); w.box(0x596065, 5.6, 7.4, 0, 2.4, 0, 0.06, 'ft'); machines(w, 1, 3); }); w.sub(14.36, 0, -90, () => w.flat(0, 0, 9, 0, Y, 0, 'room')); w.sub(0.08, -9, 90, () => { w.flat(0, 0, 9, 0, Y, 0, 'room'); }); w.box(IRON, 4.6, 6.6, 3, 3.75, -3.1, -2.9, 'fklrtb').flat(0, 4.68, 6.52, 3.06, 3.7, -2.89, 'led0'); w.reader(7.4, 0, -2.4); w.reader(3.6, 0, -2.4);
  });
  w.mass(BLOCK, [[-71.6, 102.7], [-71.6, 119.2], [-78.4, 119.2], [-78.4, 112.2], [-87.2, 112.3], [-87.3, 102.7]], low, 5, 'block', 0x6f6c66, [0]); for (const [z, a, b] of [[119.2, -71.6, -62.6], [102.7, -62.6, -71.6]]) w.on([a, z], [b, z], (l) => w.flat(BLOCK, 0, l, low, Y + 0.02, 0, 'block')); w.box(0x8f9496, -85, -81, 4.7, 6.2, 104, 108);
  return w.done();
}

/** Where a place stands, what the map has there, and what nobody can ride through: from the map into the frame of the model. */
const site = (at: P2, mid: P2, look: number, clear: [number, number, number][], body: P2[][]) => { const c = Math.cos((look * pi) / 180), s = Math.sin((look * pi) / 180), map = ([x, z]: P2): P2 => { x -= mid[0]; z -= mid[1]; return [x * c + z * s, z * c - x * s]; }; return { ...beside(at, ...mid), look, spots: clear.map(([x, z, r]): [number, number, number] => [...map([x, z]), r]), body: body.map((r) => r.map(map)), map }; };
const square = (x: number, z: number, r = 0.55, q = r): P2[] => [[x - r, z - q], [x + r, z - q], [x + r, z + q], [x - r, z + q]], strip = (x0: number, x1: number, z0: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** The edges of a platform, open to the ramp. */
const frame = (a: number, b: number): P2[] => [[69, a], [-62, a], [-62, b], [69, b], [69, b - 0.15], [-61.8, b - 0.15], [-61.8, a + 0.15], [69, a + 0.15]];
/** The floor of the model is as high as the land at its door, given on the map. */
const door = (at: P2, look: number): NonNullable<Landmark['fit']> => (o, land) => { const a = (look * pi) / 180, h = land(o.position.x + at[0] * Math.cos(a) - at[1] * Math.sin(a), o.position.z + at[0] * Math.sin(a) + at[1] * Math.cos(a)); if (h !== null) o.position.y = h + 0.04; };
const U = site(HUSKY, [3, 8], 180, [[3, 8, 9]], [strip(-5, 2.6, 10.8, 33), strip(-0.8, 7.9, 10.7, 34.6), strip(7.9, 11.4, 0, 10.6), [[-20, 45], [-13.6, 45], [-12.2, 41], [-12.2, 24], [-19, 23.4]], ...[-22.6, -17.2, -8.6, 0].flatMap((z) => [square(-0.25, z, 0.5, 0.65), square(7.35, z, 0.5, 0.65)]), ...([[3.9, -32.4], [0.5, -32.2], [0.5, -46.9], [-2.7, -45.7]] as P2[]).map(([x, z]) => square(x, z, 0.27))]);
const N = site(HILL, [-16, -28], 270, [[-14, -29, 9]], [[[0.4, -46.3], [-29.2, -46.3], [-29.2, -37.4], [-32.6, -37.4], [-32.4, -36.4], [-16.8, -32.9], [-13.2, -8], [-0.2, -7.9]]]), D = site(HILL, [-5, 100], 0, [[-6, 102, 8]], [[[1.3, 84.5], [1.3, 88.7], [0.7, 88.7], [0.7, 120.8], [-12.4, 120.8], [-12.6, 82.4], [-10, 82.4], [-10, 84], [-3, 84]]]), W = site(HILL, [-74, 111], 90, [[-74, 111, 8]], [[[-64.5, 102.7], [-64.5, 119.2], [-78.4, 119.2], [-78.4, 112.2], [-87.2, 112.3], [-87.3, 102.7]], square(-62.5, 118.6, 0.3), square(-62.5, 110.3, 0.3), square(-62.5, 105.1, 0.3)]);
const both = (...all: NonNullable<Landmark['visit']>[]): NonNullable<Landmark['visit']> => (...a) => { for (const f of all) f(...a); return false; };
/** People by a door, given on the map with the way they look there. */
const by = (s: { map: (p: P2) => P2; look: number }, list: [number, number, number, Doing[]][]): Stay[] => list.map(([x, z, look, ways]) => [...s.map([x, z]), look - s.look, ways]);
const TALK: Doing[] = ['talk', 'standL', 'clasp'], HEAR: Doing[] = ['standR', 'talk', 'drink'], PHONE: Doing[] = ['text', 'read', 'standL'];

export const LIGHT_RAIL: Landmark[] = [
  { name: 'SODO Station', ...beside(SODO, -7.85, -140.15), look: 90, near: 1600, body: [frame(NB - 4.95, NB - 1.35), frame(SB + 1.35, SB + 4.95)], build: sodo,
    move: (o, t, night) => { evening(o, t, night); const m = o.getObjectByName('wink') as THREE.Mesh, on = close(t, -30), k = m.userData.half as number; m.visible = on; if (on) m.geometry.setDrawRange(t % 1.4 < 0.7 ? 0 : k, k); },
    visit: both(riding, visitors([...waiting(14, -50, 52, NB - 2.5, NB - 3.7, FLOOR, 3, -1), ...waiting(14, -52, 50, SB + 2.5, SB + 3.7, FLOOR, 8, 1), [78, 5.9, 180, TALK], [78.4, 5.1, 0, HEAR]], 0.6)) },
  { name: 'Link train at SODO', ...beside(SODO, 0, 0), near: 1600, build: () => { const g = trains(); g.add(wires()); return g; }, fit: settle, move: evening, visit: run(SODO_TRACKS) },
  { name: 'Mount Baker Station', ...beside(BAKER, 0, 0), look: 62.7, near: 1600, spots: [[-19.1, -4.3, 8], [-1.4, 8, 8], [0.3, -4.3, 7]], build: baker, move: evening,
    body: [strip(-13.2, 27.9, EAST - 11.4, EAST - 5), strip(-13.2, 27.9, WEST + 5, WEST + 11.4), strip(-62.2, -53, EAST - 10.4, EAST - 5), ...[48, 41.2, 34.4, -25, -31.2, -37.4, -43.6, -49.8, -68.4].flatMap((x) => [square(x, EAST - 4.8), square(x, WEST + 4.8)])],
    visit: both(follow, visitors([...waiting(10, -45, 30, EAST - 2.4, EAST - 3.8, UP, 5, -1), ...waiting(10, -45, 30, WEST + 2.4, WEST + 3.8, UP, 9, 1), [-21, -9.6, 40, TALK], [-20.3, -10, 230, HEAR], [-16, -7.4, 0, PHONE]])) },
  { name: 'Link train at Mount Baker', ...beside(BAKER, 0, 0), near: 1600, build: trains, visit: run(BAKER_TRACKS) },
  { name: 'University of Washington Station', ...beside(HUSKY, 3, 8), look: 180, spots: U.spots, body: U.body, build: husky, fit: door([1, -26.5], 180), move: evening,
    visit: both(crossing, visitors([...by(U, [[-2.6, 38.4, 120, TALK], [-1.8, 38.9, 300, HEAR], [4.2, 37.2, 180, PHONE], [-7.4, 30, 200, ['standL', 'text']], [9.6, 30, 160, ['drink', 'standR']], [2.4, -10, 90, TALK], [3.3, -10, 270, HEAR]]), ...by(U, [[6.4, 6.2, 90, PHONE], [6.3, 7.1, 60, HEAR], [0.7, -4, 270, ['pockets', 'standL']], [3.7, 1.5, 180, HEAR], [4.4, 0.9, 300, TALK]]).map(([x, z, look, ways]): Stay => [x, z, look, ways, HALL])])) },
  { name: 'Capitol Hill Station, John Street', ...beside(HILL, -16, -28), look: 270, spots: N.spots, body: N.body, build: hillNorth, fit: door([14, -18], 270), move: evening, visit: visitors(by(N, [[-34, -39.4, 290, PHONE], [-33.6, -44.6, 30, TALK], [-33.1, -45.4, 210, HEAR]])) },
  { name: 'Capitol Hill Station, Denny Way', ...beside(HILL, -5, 100), look: 0, spots: D.spots, body: D.body, build: hillSouth, fit: door([-1.5, -19], 0), move: evening, visit: visitors(by(D, [[-8.8, 80.6, 60, TALK], [-8, 80.2, 240, HEAR], [-4, 81, 10, PHONE]])) },
  { name: 'Capitol Hill Station, Broadway', ...beside(HILL, -74, 111), look: 90, spots: W.spots, body: W.body, build: hillWest, fit: door([0, -11.5], 90), move: evening, visit: visitors(by(W, [[-61.6, 113.4, 40, TALK], [-61, 112.8, 220, HEAR], [-61.4, 107.6, 90, PHONE]])) },
];
