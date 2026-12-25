import * as THREE from 'three';
import { COLOURS } from './types';

// Everything around the stadium that is printed: flags, signs, menus and shirts, all on one sheet. Names and patterns are our own.

/** A part of the sheet: left, top, right, bottom, from 0 to 1. */
export type Pic = [number, number, number, number];
type G = CanvasRenderingContext2D;
const css = (c: number) => '#' + c.toString(16).padStart(6, '0'), NAVY = css(COLOURS.navy), GREEN = css(COLOURS.green), GREY = css(COLOURS.grey), WHITE = css(COLOURS.white), RED = css(COLOURS.away.trim);
const FACE = '"Overpass Variable", "Arial Black", Arial, sans-serif';

/** Text that fills a box, whatever font there is. */
function words(g: G, s: string, x: number, y: number, w: number, h: number, colour: string, edge?: string, weight = 900) {
  g.save(); g.font = `${weight} ${h}px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const m = g.measureText(s), high = m.actualBoundingBoxAscent || h * 0.7, k = Math.min(1.25, w / m.width) , t = h / high;
  g.translate(x, y + h / 2); g.scale(Math.min(k, t * 1.1), t); if (edge) { g.lineJoin = 'round'; g.lineWidth = h * 0.16; g.strokeStyle = edge; g.strokeText(s, 0, 0); } g.fillStyle = colour; g.fillText(s, 0, 0); g.restore();
}
/** Our own mark: a wing of seven long feathers, from the bottom left to the top right. */
export function wing(g: G, x: number, y: number, r: number, a: string, b: string, n = 7) {
  g.save(); g.translate(x, y);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), l = r * (1 - 0.42 * t), w = r * 0.13; g.save(); g.rotate(-0.08 - t * 1.25); g.fillStyle = i % 2 ? b : a;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -w * 1.5, l, -w * 0.2); g.quadraticCurveTo(l * 0.72, w * 0.7, 0, w * 0.55); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = Math.max(1, r * 0.012); g.beginPath(); g.moveTo(l * 0.1, 0); g.lineTo(l * 0.86, -w * 0.32); g.stroke(); g.restore();
  }
  g.restore();
}
const fill = (g: G, c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
/** Feathers one over the other like tiles, for tents and banners. */
function plumes(g: G, w: number, h: number, ground: string, tones: string[], s: number) {
  fill(g, ground, 0, 0, w, h);
  for (let j = -1; j * s * 0.6 < h + s; j++) for (let i = -1; i * s < w + s; i++) {
    const x = (i + (j % 2 ? 0.5 : 0)) * s, y = j * s * 0.6; g.fillStyle = tones[Math.abs(i * 7 + j * 3) % tones.length];
    g.beginPath(); g.moveTo(x, y - s * 0.1); g.quadraticCurveTo(x + s * 0.52, y + s * 0.2, x, y + s); g.quadraticCurveTo(x - s * 0.52, y + s * 0.2, x, y - s * 0.1); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + s * 0.86); g.stroke();
  }
}
const board = (a: string, ground = NAVY, ink = WHITE, line = GREEN) => (g: G, w: number, h: number) => { fill(g, ground, 0, 0, w, h); fill(g, line, 0, h - 5, w, 5); fill(g, line, 0, 0, w, 3); words(g, a, w / 2, h / 2 - 1, w - 34, h * 0.5, ink); };
const menu = (title: string, rows: [string, string][], ground: string, ink: string) => (g: G, w: number, h: number) => {
  fill(g, ground, 0, 0, w, h); words(g, title, w / 2, 20, w - 20, 19, ink); fill(g, ink, 10, 36, w - 20, 2); const step = (h - 48) / rows.length;
  rows.forEach(([a, b], i) => { const y = 48 + step * (i + 0.42); g.fillStyle = '#fbfaf2'; g.textBaseline = 'middle'; g.font = `700 13px ${FACE}`; g.textAlign = 'left'; g.fillText(a, 11, y); g.fillStyle = ink; g.textAlign = 'right'; g.fillText(b, w - 11, y); });
};
/** The front or the back of a shirt, laid flat. */
const shirt = (body: string, trim: string, ink: string, number: string) => (g: G, w: number, h: number) => {
  fill(g, body, 0, 0, w, h); fill(g, trim, 0, h * 0.13, w * 0.17, h * 0.05); fill(g, trim, w * 0.83, h * 0.13, w * 0.17, h * 0.05); fill(g, trim, 0, h * 0.95, w, h * 0.05);
  g.fillStyle = trim; g.beginPath(); g.moveTo(w * 0.36, 0); g.lineTo(w * 0.5, h * 0.13); g.lineTo(w * 0.64, 0); g.fill(); g.fillStyle = body; g.beginPath(); g.moveTo(w * 0.4, 0); g.lineTo(w * 0.5, h * 0.09); g.lineTo(w * 0.6, 0); g.fill();
  words(g, number, w / 2, h * 0.47, w * 0.55, h * 0.36, ink, trim);
};
const scarf = (a: string, b: string, text: string) => (g: G, w: number, h: number) => { fill(g, a, 0, 0, w, h); for (let i = 0; i < 3; i++) { fill(g, b, 8 + i * 13, 0, 7, h); fill(g, b, w - 15 - i * 13, 0, 7, h); } words(g, text, w / 2, h / 2, w - 110, h * 0.5, b); };
const flag = (ground: string, ink: string, edge: string) => (g: G, w: number, h: number) => { fill(g, ground, 0, 0, w, h); fill(g, edge, 0, 0, w, h * 0.07); fill(g, edge, 0, h * 0.93, w, h * 0.07); words(g, '12', w / 2, h / 2, w * 0.7, h * 0.56, ink, edge); };
/** What one sees through an open gate: a long bright hall with counters at its sides and people in it. */
function hall(g: G, w: number, h: number) {
  const x = w / 2, y = h * 0.47, back = g.createLinearGradient(0, 0, 0, h); back.addColorStop(0, '#6d5a45'); back.addColorStop(0.47, '#d9b98c'); back.addColorStop(0.5, '#8d7a66'); back.addColorStop(1, '#4d4a4a'); g.fillStyle = back; g.fillRect(0, 0, w, h);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const a = 1 / (1 + i * 0.7), b = 1 / (1.55 + i * 0.7), at = (k: number, v: number): [number, number] => [x + s * k * w * 0.56, y + v * k * h * 0.62];
    g.fillStyle = i % 2 ? '#24405f' : '#7a3b2c'; g.beginPath(); g.moveTo(...at(a, -0.72)); g.lineTo(...at(b, -0.72)); g.lineTo(...at(b, 0.8)); g.lineTo(...at(a, 0.8)); g.fill();
    g.fillStyle = ['#fff0c4', '#d8f2b8', '#ffe2b0'][i % 3]; g.beginPath(); g.moveTo(...at(a, -0.42)); g.lineTo(...at(b, -0.42)); g.lineTo(...at(b, 0.12)); g.lineTo(...at(a, 0.12)); g.fill();
    g.fillStyle = GREEN; g.beginPath(); g.moveTo(...at(a, -0.6)); g.lineTo(...at(b, -0.6)); g.lineTo(...at(b, -0.47)); g.lineTo(...at(a, -0.47)); g.fill();
  }
  g.fillStyle = '#fff8e4'; for (let i = 0; i < 7; i++) { const k = 1 / (1 + i * 0.6); g.fillRect(x - w * 0.16 * k, y - h * 0.45 * k, w * 0.32 * k, Math.max(1.5, h * 0.03 * k)); }
  for (let i = 0; i < 26; i++) { const k = 0.2 + 0.55 * ((i * 0.618) % 1) ** 1.6, px = x + (((i * 0.377) % 1) - 0.5) * w * 0.86 * (0.5 + k), py = y + h * 0.5 * k, s = h * 0.5 * k; g.fillStyle = [NAVY, '#3d6b22', '#59636b', NAVY, '#1a2c3f'][i % 5]; g.beginPath(); g.ellipse(px, py - s * 0.62, s * 0.14, s * 0.26, 0, 0, 7); g.fill(); g.fillStyle = '#161b22'; g.fillRect(px - s * 0.09, py - s * 0.42, s * 0.18, s * 0.42); g.fillStyle = ['#c99a7c', '#7a5138', '#e0b497'][i % 3]; g.beginPath(); g.arc(px, py - s * 0.95, s * 0.085, 0, 7); g.fill(); }
}

const SHEET: Record<string, [w: number, h: number, draw: (g: G, w: number, h: number) => void]> = {
  flag: [192, 128, flag(NAVY, WHITE, GREEN)], flagG: [192, 128, flag(GREEN, NAVY, WHITE)], flagW: [192, 128, (g, w, h) => { fill(g, NAVY, 0, 0, w, h); wing(g, w * 0.14, h * 0.86, w * 0.78, GREEN, GREY); }],
  plumes: [256, 256, (g, w, h) => plumes(g, w, h, NAVY, ['#12325b', '#0e2a4c', '#174070', '#2d5b2a'], 64)], plumesG: [128, 128, (g, w, h) => plumes(g, w, h, GREEN, ['#5bac20', '#74cb31', '#4f981b'], 32)],
  tall: [96, 448, (g, w, h) => { plumes(g, w, h, NAVY, ['#12325b', '#0e2a4c', '#174070'], 48); fill(g, GREEN, 0, 0, 9, h); g.save(); g.translate(w / 2 + 4, h * 0.6); g.rotate(-Math.PI / 2); words(g, 'SEAHAWKS', 0, 0, h * 0.66, w * 0.5, WHITE); g.restore(); words(g, '12', w / 2 + 4, 52, w * 0.62, 50, GREEN); }],
  tallG: [96, 448, (g, w, h) => { fill(g, GREEN, 0, 0, w, h); fill(g, NAVY, 0, 0, 9, h); wing(g, 16, h * 0.97, w * 0.9, NAVY, WHITE); g.save(); g.translate(w / 2 + 4, h * 0.42); g.rotate(-Math.PI / 2); words(g, 'SEATTLE', 0, 0, h * 0.6, w * 0.52, NAVY); g.restore(); }],
  hall: [320, 192, hall],
  mark: [512, 96, (g, w, h) => { fill(g, NAVY, 0, 0, w, h); fill(g, GREEN, 0, 0, w, 6); fill(g, GREEN, 0, h - 6, w, 6); wing(g, 14, h - 14, 74, GREEN, GREY); wing(g, w - 88, h - 14, 74, GREEN, GREY); words(g, 'SEAHAWKS', w / 2, h / 2, w - 210, h * 0.52, WHITE); }],
  welcome: [512, 64, board('WELCOME, 12s', NAVY, WHITE)], northA: [512, 56, board('NORTH GATE A')], northB: [512, 56, board('NORTH GATE B')], northwest: [512, 56, board('NORTHWEST GATE')], northeast: [512, 56, board('NORTHEAST GATE')], southwest: [512, 56, board('SOUTHWEST GATE')], west: [384, 48, board('WEST GATE')], closed: [256, 48, board('ROAD CLOSED', WHITE, '#b8321f')],
  dogs: [384, 56, board('BIG TUNA DOGS', '#8c2a1c', '#fff3d6', '#f0b63a')], corn: [384, 56, board('KETTLE & CORN', '#f0b63a', '#4a2412', '#fff3d6')], tacos: [384, 56, board('RAIN CITY TACOS', '#1f6b62', '#fff3d6', '#f08a3a')], smoke: [384, 56, board('SOUND SMOKE BBQ', '#23211f', '#f3dcae', '#c8452a')],
  goods: [384, 56, board('GAME DAY GOODS', NAVY, GREEN, WHITE)], cocoa: [384, 56, board('PUGET COCOA', '#4c2a1a', '#ffe9cb', '#d59a5a')], ticket: [256, 48, board('HAVE YOUR TICKET READY', WHITE, NAVY)], lot: [256, 48, board('TAILGATE PARTY', GREEN, NAVY, NAVY)],
  menu1: [144, 176, menu('HOT & SMOKED', [['Brisket roll', '14'], ['Ribs', '18'], ['Mac & cheese', '8'], ['Slaw', '5'], ['Corn bread', '4']], '#23211f', '#f0b63a')], menu2: [144, 176, menu('TACOS', [['Salmon', '6'], ['Pork', '5'], ['Mushroom', '5'], ['Chips', '4'], ['Agua fresca', '4']], '#123f3a', '#ffb066')], menu3: [144, 176, menu('DOGS', [['Seattle dog', '9'], ['Cream cheese', '+1'], ['Onions', '+0'], ['Hot cocoa', '4'], ['Water', '3']], '#6e1f14', '#ffd166')],
  shirtN: [96, 112, shirt(NAVY, GREEN, WHITE, '12')], shirtG: [96, 112, shirt(GREEN, NAVY, WHITE, '12')], shirtS: [96, 112, shirt(GREY, NAVY, NAVY, '12')], shirtW: [96, 112, shirt(WHITE, NAVY, NAVY, '12')],
  scarf1: [256, 40, scarf(NAVY, GREEN, 'SEAHAWKS')], scarf2: [256, 40, scarf(GREEN, NAVY, 'SEATTLE')], scarf3: [256, 40, scarf(GREY, NAVY, 'LOUD AND WET')],
  hand: [64, 96, (g, w, h) => { fill(g, GREEN, 0, 0, w, h); words(g, '12', w / 2, h * 0.62, w * 0.6, h * 0.3, NAVY, WHITE); }],
  toss: [96, 192, (g, w, h) => { fill(g, NAVY, 0, 0, w, h); fill(g, WHITE, 0, 0, w, 6); fill(g, WHITE, 0, h - 6, w, 6); fill(g, WHITE, 0, 0, 5, h); fill(g, WHITE, w - 5, 0, 5, h); wing(g, 14, h * 0.93, w * 0.8, GREEN, GREY); g.fillStyle = '#050607'; g.beginPath(); g.arc(w / 2, h * 0.19, w * 0.13, 0, 7); g.fill(); g.strokeStyle = GREEN; g.lineWidth = 4; g.stroke(); }],
  drum: [128, 128, (g, w, h) => { g.fillStyle = WHITE; g.fillRect(0, 0, w, h); wing(g, w * 0.2, h * 0.74, w * 0.62, NAVY, GREEN); }],
  safe: [128, 64, (g, w, h) => { fill(g, '#eceee9', 0, 0, w, h); words(g, 'EVENT STAFF', w / 2, h / 2, w - 16, h * 0.3, '#1b1f24'); }], away: [96, 64, (g, w, h) => { fill(g, WHITE, 0, 0, w, h); fill(g, RED, 0, 0, w, h * 0.3); fill(g, RED, 0, h * 0.7, w, h * 0.3); }],
};
export type Print = keyof typeof SHEET;

/** Lays all of it out on one sheet, a few at a time. */
export function* prints(small: boolean): Generator<void, { map: THREE.Texture; pic: (name: string) => Pic }> {
  const size = 1216, k = (small ? 512 : 1024) / size, c = document.createElement('canvas'), at = new Map<string, Pic>(); c.width = c.height = size * k; const g = c.getContext('2d')!; g.scale(k, k); fill(g, '#fff', 0, 0, size, size);
  let x = 2, y = 2, high = 0;
  for (const [name, [w, h, draw]] of Object.entries(SHEET).sort((a, b) => b[1][1] - a[1][1])) {
    if (x + w + 2 > size) { x = 2; y += high + 4; high = 0; }
    // What lies next to it on the sheet must not shine through from afar, so its edge goes on a little.
    g.save(); g.translate(x - 1, y - 1); g.scale((w + 2) / w, (h + 2) / h); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(g, w, h); g.restore();
    at.set(name, [(x + 0.7) / size, (y + 0.7) / size, (x + w - 0.7) / size, (y + h - 0.7) / size]); x += w + 4; high = Math.max(high, h); yield;
  }
  if (y + high > size) console.warn('the printed sheet is too small', y + high);
  const map = new THREE.CanvasTexture(c); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return { map, pic: (name) => { const p = at.get(name); if (!p) throw new Error(`nothing printed: ${name}`); return p; } };
}
