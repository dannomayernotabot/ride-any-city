import * as THREE from 'three';
import { within } from '../worker/geom';
import type { Landmark } from './index';
import { dye, Facade, flood, group, lights, made, type P2, type P3, type Parts, prism, rect, rod, shine } from './kit';

// The clock in seattle.ts is the survey point. x follows First Avenue, z goes down Pike to the bay.
const corner: P2[] = [[-40.4, -39.5], [-12, -39], [-12, -15.1], [-40.4, -6.7]];
const sanitary: P2[] = [[-76.7, -39.5], corner[0], corner[3], [-46, -6], [-76.7, -4.8]];
const triangle: P2[] = [[-112.6, -0.6], [-68.1, -0.3], [-67.8, 0.8], [-112.9, 14.4]];
const economy = rect(37.8, 34.2, 35.2, -22.5);
const theatre: P2[] = [[16.4, 0.2], [53.5, 0.2], [53.5, 9.1], [35.3, 9.1], [35.3, 21.5], [16.4, 21.5]];
const green = 0x305744, fir = 0x1d3934, iron = 0x30373a, chalk = 0xeee3c9, clay = 0x944938, buff = 0xc3aa86;
const roof = 0x686760, soot = 0x332b29, red = 0xa92c24, cedar = 0x945631;

// The Arcade turns sixteen degrees away from the grid.
function frame(a: P2, b: P2) {
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz), c = dx / length, s = dz / length;
  const at = (x: number, z: number): P2 => [a[0] + x * c - z * s, a[1] + x * s + z * c];
  const pt = (x: number, y: number, z: number): P3 => [a[0] + x * c - z * s, y, a[1] + x * s + z * c];
  return { at, pt, length };
}
type Frame = ReturnType<typeof frame>;
const grid = frame([0, 0], [1, 0]), arcade = frame([0, 0], [0.96126, -0.27564]);

// Write the little things straight into one buffer per finish. A separate geometry per apple is expensive.
class Batch {
  parts: Parts = [];
  private pos: number[] = [];
  private rgb: number[] = [];
  private colour = new THREE.Color();
  tri(k: number, a: P3, b: P3, c: P3) {
    const { r, g, b: blue } = this.colour.setHex(k);
    this.pos.push(...a, ...b, ...c);
    this.rgb.push(r, g, blue, r, g, blue, r, g, blue);
  }
  quad(k: number, a: P3, b: P3, c: P3, d: P3) {
    this.tri(k, a, b, c); this.tri(k, a, c, d);
  }
  box(f: Frame, k: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const p = f.pt, l = x - w / 2, r = x + w / 2, t = y + h / 2, u = y - h / 2, m = z - d / 2, n = z + d / 2;
    const a = p(l, u, m), b = p(r, u, m), c = p(r, u, n), e = p(l, u, n);
    const A = p(l, t, m), B = p(r, t, m), C = p(r, t, n), E = p(l, t, n);
    this.quad(k, a, A, B, b); this.quad(k, b, B, C, c); this.quad(k, c, C, E, e); this.quad(k, e, E, A, a);
    this.quad(k, A, E, C, B); this.quad(k, a, b, c, e);
  }
  finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb, 3));
    g.computeVertexNormals();
    return [...this.parts, g];
  }
}

// One sheet of lettering for painted lintels, hanging boards and handwritten prices.
class Lettering {
  private canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private lines = new Map<string, { row: number; span: number }>();
  private pos: number[] = [];
  private uv: number[] = [];
  constructor() { this.canvas.width = 1024; this.canvas.height = 2048; }
  put(f: Frame, text: string, x: number, y: number, z: number, w: number, h: number, colour = '#ffebbd', script = false) {
    const key = text + colour, g = this.g;
    if (!this.lines.has(key)) {
      const row = this.lines.size;
      g.font = script ? 'italic 800 46px Georgia' : '900 49px Arial';
      g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, 512, 64 * row + 34, 990);
      this.lines.set(key, { row, span: Math.min(503, g.measureText(text).width / 2 + 10) / 1024 });
    }
    const { row, span } = this.lines.get(key)!;
    const l = x - w / 2, r = x + w / 2, t = y + h / 2, b = y - h / 2;
    for (const [u, v] of [[l, b], [l, t], [r, t], [l, b], [r, t], [r, b]]) {
      this.pos.push(...f.pt(u, v, z));
      this.uv.push(0.5 + (u === l ? span : -span), 1 - (row + (v === t ? 0 : 1)) / 32);
    }
  }
  mesh() {
    const map = new THREE.CanvasTexture(this.canvas), geo = new THREE.BufferGeometry();
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, alphaTest: 0.26 }));
  }
}

class Market {
  walls = new Facade();
  paint = new Batch();
  brick = new Batch();
  cement = new Batch();
  glass = new Batch();
  lamps = new Batch();
  signs = new Lettering();
  private seed = 1907;
  rand() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  mesh() {
    return group(this.walls.mesh(), made(this.brick.finish(), 'brick'), made(this.cement.finish(), 'concrete'),
      made(this.paint.finish(), 'paint'), made(this.glass.finish(), 'glass'), lights(this.lamps.finish(), 0xffbb67), this.signs.mesh());
  }
}

// The upper sash is set back inside a projecting arch of pale concrete.
function arches(m: Market, f: Frame, n: number, y: number, h: number) {
  const bay = f.length / n, r = Math.min(1.15, bay * 0.24), spring = y + h * 0.84 - r, sill = y + h * 0.2;
  const { cement, paint } = m, p = f.pt;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * bay;
    cement.box(f, buff, x, sill - 0.1, -0.09, bay - 0.42, 0.19, 0.37);
    for (const side of [-1, 1]) {
      cement.box(f, buff, x + side * (r + 0.1), (sill + spring) / 2, -0.06, 0.2, spring - sill, 0.19);
      paint.box(f, fir, x + side * r / 3, (spring + r * 0.91 + sill) / 2, -0.04, 0.07, spring + r * 0.91 - sill, 0.1);
    }
    paint.box(f, fir, x, spring, -0.05, 2 * r, 0.08, 0.1);
    const arc = (j: number, radius: number, z: number) => p(x + radius * Math.cos(j * Math.PI / 12), spring + radius * Math.sin(j * Math.PI / 12), z);
    for (let j = 0; j < 12; j++) {
      cement.quad(j % 3 ? buff : 0xb9a17f, arc(j, r, -0.16), arc(j + 1, r, -0.16), arc(j + 1, r + 0.2, -0.16), arc(j, r + 0.2, -0.16));
      for (const a of [r, r + 0.2]) cement.quad(buff, arc(j, a, 0), arc(j, a, -0.16), arc(j + 1, a, -0.16), arc(j + 1, a, 0));
    }
    cement.box(f, 0xdbc5a4, x, spring + r + 0.1, -0.1, 0.25, 0.37, 0.24);
  }
}

function marquee(m: Market, f: Frame, x: number, y: number, w: number, d = 2.9) {
  const { paint } = m, p = f.pt;
  paint.box(f, green, x, y, -d / 2, w, 0.15, d + 0.1);
  paint.box(f, fir, x, y, -d, w, 0.3, 0.13);
  paint.box(f, 0x92a38c, x, y + 0.12, -d - 0.07, w, 0.045, 0.05);
  for (const a of [-1, 1]) {
    const u = x + a * (w / 2 - 0.38);
    paint.quad(iron, p(u, y, -d), p(u, y + 0.07, -d), p(u, y + 1.82, 0), p(u, y + 1.75, 0));
    paint.box(f, fir, u, y - 0.19, -d / 2, 0.095, 0.24, d);
  }
}

function shops(m: Market, ring: P2[], base: number, top: number, colour: number, bay: number) {
  m.cement.parts.push(prism(ring, -12, base, 0x736b62));
  m.walls.ring(ring, base, top, { style: 'loft', bay, floor: top - base, colour, shop: true });
}

function cornice(m: Market, ring: P2[], y: number, colour: number) {
  m.cement.parts.push(prism(ring, y, y + 0.14, roof));
  ring.forEach((a, i) => {
    const f = frame(a, ring[(i + 1) % ring.length]), w = f.length;
    m.brick.box(f, colour, w / 2, y + 0.1, 0.05, w, 0.76, 0.34);
    m.cement.box(f, 0xafa48c, w / 2, y + 0.54, 0.04, w + 0.34, 0.13, 0.54);
    m.paint.box(f, soot, w / 2, y - 0.29, -0.11, w + 0.18, 0.13, 0.2);
  });
}

// First is one storey higher than Pike Place. The marquees descend the hill in short flights.
function eastSide(m: Market) {
  const { walls, paint, brick, cement, signs } = m, top = 14, spring = 8.9;
  shops(m, corner, -0.5, 4.6, clay, 4.2);
  walls.ring(corner, 4.6, spring, { style: 'loft', bay: 4.1, colour: clay, floor: 4.3, above: true, skip: [0] });
  walls.ring(corner, 4.6, spring, { style: 'loft', bay: 4.1, colour: clay, floor: 4.3, shop: true, skip: [1, 2, 3] });
  walls.ring(corner, spring, top, { style: 'hall', bay: 3.9, colour: 0x994d38, floor: 5, above: true });
  cornice(m, corner, top, clay);
  for (let k = 0; k < 3; k++) {
    const f = frame(corner[k], corner[k + 1]), w = f.length, n = Math.round(w / 3.9), span = w / n;
    arches(m, f, n, spring, top - spring);
    brick.box(f, 0x703a2b, w / 2, 9.07, -0.04, w, 0.99, 0.13);
    for (const y of [8.55, 9.58, 13.62]) cement.box(f, buff, w / 2, y, -0.08, w, 0.095, 0.25);
    for (let i = 0; i <= n; i++) {
      const x = span * i;
      brick.box(f, clay, x, 6.72, -0.08, 0.37, 13.94, 0.34);
      cement.box(f, buff, x, 13.52, -0.14, 0.56, 0.26, 0.48);
      if (i < n) marquee(m, f, x + span / 2, k === 0 ? 8.1 : k === 1 ? 7.98 - i * 0.76 : 4.05, span, k === 0 ? 2 : 2.7);
    }
    signs.put(f, 'C O R N E R   M A R K E T', w / 2, 9.06, -0.27, 12.9, 1.05);
    if (k === 2) continue;
    for (const [width, h] of [[8, 0.55], [6.3, 1.04], [4.6, 1.56]]) {
      brick.box(f, clay, w / 2, top + h, 0.17, width, 0.65, 0.59);
      cement.box(f, buff, w / 2, top + h + 0.34, 0.17, width + 0.2, 0.11, 0.76);
    }
    const dial = (i: number, r: number, z: number) => f.pt(w / 2 + r * Math.sin(i * Math.PI / 12), top + 0.84 + r * Math.cos(i * Math.PI / 12), z);
    for (let j = 0; j < 24; j++) {
      paint.tri(chalk, dial(0, 0, -0.36), dial(j, 0.77, -0.36), dial(j + 1, 0.77, -0.36));
      paint.quad(iron, dial(j, 0.77, -0.36), dial(j + 1, 0.77, -0.36), dial(j + 1, 0.9, -0.31), dial(j, 0.9, -0.31));
      if (!(j % 2)) paint.tri(iron, dial(j, 0.56, -0.37), dial(j - 0.28, 0.7, -0.37), dial(j + 0.28, 0.7, -0.37));
    }
    for (const j of [0, 6]) paint.tri(iron, dial(j, j ? 0.47 : 0.66, -0.4), dial(j - 6, 0.08, -0.4), dial(j + 6, 0.08, -0.4));
  }

  shops(m, sanitary, -0.7, 4.55, 0x844734, 4.4);
  walls.ring(sanitary, 4.55, 11.1, { style: 'loft', colour: 0xab7557, bay: 4.6, floor: 3.4, above: true });
  cornice(m, sanitary, 11.1, 0x925039);
  for (const k of [0, 2, 3]) {
    const f = frame(sanitary[k], sanitary[k + 1]), w = f.length, n = Math.round(w / 5), h = k ? 4.1 : 7.65;
    for (let j = 0; j < n; j++) marquee(m, f, (j + 0.5) * w / n, h, w / n, k ? 2.8 : 1.9);
    if (k === 2) continue;
    paint.box(f, fir, w / 2, h + 1.09, -0.16, w, 1.14, 0.33);
    signs.put(f, 'SANITARY  PUBLIC  MARKET', w / 2, h + 1.09, -0.34, 17, 1.29);
  }
  shops(m, triangle, -1, 4.35, clay, 5.8);
  walls.ring(triangle, 4.35, 8.25, { style: 'brick', bay: 2.05, floor: 4, colour: 0x9e5238, above: true });
  cornice(m, triangle, 8.25, clay);
  const f = frame(triangle[2], triangle[3]), w = f.length;
  for (let j = 0; j < 4; j++) {
    const x = 4.8 + j * 8.12;
    paint.box(f, j % 2 ? 0x783932 : fir, x, 3.27, -0.12, 7.76, 0.86, 0.27);
    signs.put(f, ['TRIANGLE  BUILDING', 'PASTRIES', 'BAKERY', 'GROCERIES'][j], x, 3.27, -0.28, j ? 4.35 : 6.86, 0.82);
  }
  paint.box(f, green, w / 2, 4.16, -1.53, w, 0.32, 3.08);
  for (let i = 0; i <= 16; i++) {
    paint.box(f, fir, i * w / 16, 4.89, -3, 0.065, 1.19, 0.065);
    if (!(i % 2)) {
      paint.box(f, green, i * w / 16, 1.5, -2.92, 0.17, 5.12, 0.17);
      cement.box(f, 0x867866, i * w / 16, -0.27, -2.92, 0.38, 2.1, 0.38);
    }
  }
  for (const h of [4.55, 4.96, 5.48]) paint.box(f, fir, w / 2, h, -3, w, 0.06, 0.06);
}

// Spun enamel shades and the warm underside of the reflector.
function pendant(m: Market, f: Frame, x: number, z: number, y: number, ceiling: number) {
  const p = f.pt, rim = (i: number, r: number, h: number) => p(x + Math.cos(i * Math.PI / 4) * r, y + h, z + Math.sin(i * Math.PI / 4) * r);
  m.paint.box(f, iron, x, (ceiling + y) / 2, z, 0.029, ceiling - y, 0.029);
  for (let i = 0; i < 8; i++) {
    m.paint.quad(fir, rim(i, 0.32, 0), rim(i, 0.073, 0.22), rim(i + 1, 0.073, 0.22), rim(i + 1, 0.32, 0));
    m.lamps.tri(0xffedbb, rim(i, 0.32, 0), rim(i + 1, 0.32, 0), p(x, y - 0.09, z));
  }
}

function awning(m: Market, f: Frame, x: number, y: number, z: number, w: number, k: number) {
  const p = f.pt, n = Math.ceil(w / 0.34);
  for (let j = 0; j < n; j++) {
    const l = x - w / 2 + j * w / n, r = l + w / n, c = j % 2 ? 0xdcc8a1 : k;
    const a = p(l, y, z), b = p(r, y, z);
    m.paint.quad(c, a, b, p(r, y + 0.76, z + 1.9), p(l, y + 0.76, z + 1.9));
    m.paint.quad(c, a, b, p(r, y - 0.24, z), p(l, y - 0.24, z));
    m.paint.tri(c, p(l, y - 0.24, z), p(r, y - 0.24, z), p((l + r) / 2, y - 0.305, z));
  }
  for (const s of [-1, 1]) {
    const u = x + s * (w / 2 - 0.05);
    m.paint.box(f, iron, u, y, z + 0.95, 0.047, 0.054, 1.94);
    m.paint.box(f, fir, u, y + 0.71, z + 1.89, 0.061, 1.52, 0.062);
  }
}

function fish(m: Market, x: number, y: number, z: number) {
  const { paint } = m, p = arcade.pt;
  const at = (u: number, v: number, w: number) => p(x + u + w * 0.24, y + v + 0.32 * w, z + w);
  const head = at(0, 0, -0.51), tail = at(0, 0, 0.41);
  const ring = (r: number, w: number) => [at(-r, 0, w), at(-r * 0.59, r * 0.82, w), at(r * 0.52, r * 0.9, w), at(r, 0, w), at(0, -r * 0.76, w)];
  const neck = ring(0.113, -0.32), belly = ring(0.141, -0.03);
  for (let i = 0; i < 5; i++) {
    const j = (i + 1) % 5, shade = [0x3d5457, 0x7d999a, 0xcfcebf, 0xeee6df, 0x485459][i];
    paint.tri(i < 2 ? 0x4c6264 : 0xa3ada9, head, neck[i], neck[j]);
    paint.quad(shade, neck[i], belly[i], belly[j], neck[j]);
    paint.tri(shade, tail, belly[j], belly[i]);
  }
  for (const s of [-1, 1]) paint.tri(0x364e52, tail, at(s * 0.15, 0.06, 0.6), at(0, 0.03, 0.53));
  paint.tri(0x233d42, at(-0.1, 0.04, -0.1), at(-0.19, 0.095, 0.13), at(-0.06, 0.035, 0.17));
  paint.tri(0x101516, at(-0.041, 0.074, -0.385), at(-0.002, 0.078, -0.37), at(-0.037, 0.091, -0.344));
}

function stall(m: Market, x: number, y: number, z: number, id: number) {
  const { paint, signs } = m, f = arcade, p = f.pt, rand = () => m.rand();
  const seafood = id === 0 || id === 8, flowers = id % 3 === 1;
  const title = seafood ? 'FRESH  FISH' : flowers ? 'CUT  FLOWERS' : ['ORCHARD  FRUIT', 'FARM  STAND', 'LOCAL  PRODUCE'][id % 3];
  const k = seafood ? 0x294453 : flowers ? 0x833539 : 0x34452b;
  paint.box(f, k, x, y + 2.92, z + 1.25, 4.68, 0.68, 0.14);
  signs.put(f, title, x, y + 2.92, z + 1.17, 3.76, 0.71);
  for (const s of [-1, 1]) {
    paint.box(f, iron, x + s * 1.95, (y + 8.3) / 2, z + 1.25, 0.034, 1.97 - y, 0.034);
    pendant(m, f, x + s * 1.43, z - 0.42, y + 2.59 + rand() * 0.27, 5.14);
  }
  paint.box(f, soot, x, y + 0.02, z + 0.27, 5.55, 1.48, 1.36);
  for (let i = 0; i < 5; i++) paint.box(f, i % 2 ? 0x794530 : cedar, x, y + 0.08 + i * 0.15, z - 0.43, 5.56, 0.126, 0.07);
  paint.box(f, seafood ? 0xb5c4bf : 0xc69561, x, y + 0.79, z + 0.21, 5.7, 0.14, 1.59);
  const fruits = [0x9bae30, 0xe88c14, 0xba2920, 0x739338, 0xcab43e, 0x912732];
  const prices = seafood ? ['KING SALMON', 'SOCKEYE', 'HALIBUT'] : flowers ? ['$15', 'DAHLIAS', '$10'] : ['PEARS', 'APPLES', 'PEACHES'];
  for (let i = 0; i < 3; i++) {
    const u = x + (i - 1) * 1.86;
    paint.box(f, seafood ? 0x708681 : 0xb78451, u, y + 0.94, z - 0.55, 1.8, 0.17, 0.08);
    if (!flowers) paint.quad(seafood ? 0xdce9e7 : 0x4a5024, p(u - 0.9, y + 0.94, z - 0.53), p(u + 0.9, y + 0.94, z - 0.53),
      p(u + 0.9, y + 1.4, z + 0.94), p(u - 0.9, y + 1.4, z + 0.94));
    const price = flowers ? y + 0.99 : y + 1.45 + 0.06 * Math.sin(i + id);
    paint.box(f, chalk, u, price, z - 0.62, 0.83, 0.27, 0.03);
    signs.put(f, prices[i], u, price, z - 0.642, prices[i].startsWith('$') ? 0.43 : 0.76, 0.239, '#731e16', true);
    if (!flowers) paint.box(f, 0x995831, u, price - 0.31, z - 0.6, 0.032, 0.61, 0.04);
    if (seafood) {
      for (let j = -2; j <= 2; j++) fish(m, u + j * 0.332, y + 1.265, z + 0.11 + rand() * 0.16);
      for (let j = 0; j < 24; j++) {
        const a = u + rand() * 1.68 - 0.84, b = rand() * 1.31 - 0.49, h = y + 1.12 + b * 0.31;
        paint.tri(j % 2 ? 0xf6f7f3 : 0xb7ced1, p(a - 0.1, h - 0.04, z + b), p(a, h + 0.065, z + b), p(a + 0.1, h - 0.03, z + b + 0.05));
      }
    } else if (flowers) {
      for (let j = -1; j <= 1; j++) {
        const a = u + j * 0.56, h = y + 1.58 + rand() * 0.45, tint = [0xb92444, 0xf5b21a, 0xec927f, 0xac518e][Math.floor(rand() * 4)];
        for (let l = 0; l < 6; l++) {
          const v = l * Math.PI / 3, pot = (angle: number, dy: number, r: number) => p(a + r * Math.cos(angle), y + dy, z - 0.12 + r * Math.sin(angle));
          paint.quad(0x637575, pot(v, 0.86, 0.13), pot(v, 1.31, 0.21), pot(v + Math.PI / 3, 1.31, 0.21), pot(v + Math.PI / 3, 0.86, 0.13));
          const b = a + Math.cos(v) * 0.19, d = z - 0.12 + Math.sin(v) * 0.17, e = h - rand() * 0.21;
          paint.tri(0x386032, p(a, y + 1.17, z - 0.12), p(b - 0.05, e, d), p(b + 0.05, e, d));
          paint.tri(0x688237, p(a, y + 1.2, z - 0.11), p(b + 0.07, e - 0.19, d), p(b + 0.17, e + 0.09, d));
          for (let lobe = 0; lobe < 6; lobe++) {
            const v = 1.0472 * lobe + l, petal = (t: number) => p(b + 0.103 * Math.cos(t), e + 0.102 * Math.sin(t), d + 0.05 * Math.sin(t));
            paint.tri(lobe === 0 ? 0xffdb76 : tint, p(b, e, d - 0.055), petal(v - 0.14), petal(v + 1.18));
          }
        }
      }
    } else {
      for (let j = 0; j < 39; j++) {
        const a = u + (j % 9 - 4) * 0.188 + rand() * 0.06, b = Math.floor(j / 9) * 0.24 - 0.4 + rand() * 0.09;
        const h = y + 1.167 + b * 0.38 + rand() * 0.078, r = 0.106 + rand() * 0.035;
        const skin = fruits[(id + i + (rand() < 0.12 ? 3 : 0)) % fruits.length];
        const edge = (v: number) => p(a + Math.cos(v) * r, h + Math.sin(v) * r * 0.56, z + b + Math.sin(v) * r);
        for (let l = 0; l < 5; l++) paint.tri(skin, p(a, h + r, z + b - r * 0.42), edge(l * 1.257), edge((l + 1) * 1.257));
      }
    }
  }
}

// The through passage on Post Alley stays clear under the bridge between the markets.
function south(m: Market) {
  const { paint, walls, brick, signs, glass, cement } = m;
  const across = frame(economy[3], economy[0]);
  shops(m, economy, -2.3, 4.32, 0x895443, 4.24);
  walls.ring(economy, 4.32, 8.64, { style: 'loft', bay: 4.35, floor: 4.32, colour: 0xb89167, shop: true });
  walls.ring(economy, 8.64, 13.23, { style: 'loft', bay: 4.31, floor: 4.59, colour: 0xb89167, above: true });
  cornice(m, economy, 13.23, 0xae784e);
  for (const f of [frame(economy[0], economy[1]), across]) {
    const w = f.length, n = f === across ? 8 : 5;
    for (let i = 0; i <= n; i++) {
      const x = i * w / n;
      brick.box(f, 0xad774e, x, 6.95, -0.12, 0.48, 12.08, 0.36);
      if (i < n) marquee(m, f, x + w / n / 2, 8.01, w / n, f === across ? 4.8 : 2.1);
    }
    for (const [h, b, d] of [[12.55, 0.28, 0.6], [12.97, 0.2, 0.98], [8.83, 0.24, 0.48]]) cement.box(f, buff, w / 2, h, -0.12, w + 0.52, b, d);
    for (let j = 0; j < w - 0.4; j += 0.65) cement.box(f, buff, j, 12.78, -0.35, 0.23, 0.27, 0.32);
    paint.box(f, green, w / 2, 8.05, -0.45, w, 1.15, 0.18);
    signs.put(f, 'ECONOMY  MARKET', w / 2, 8.03, -0.57, 12, 1.15);
  }
  // The covered stalls along Pike, lit from above.
  for (let i = 0; i < 8; i++) {
    const x = 2.14 + 4.27 * i;
    paint.box(across, green, x - 2.1, 2.94, -4.61, 0.21, 10, 0.21);
    cement.box(across, buff, x - 2.1, 7.55, -4.61, 0.54, 0.55, 0.54);
    pendant(m, across, x, -2.32, 5.25 + i * 0.2, 8.04);
  }
  brick.parts.push(prism(rect(21.4, 5.64, 27, -2.6), 4.1, 8.15, 0x8d553b));
  walls.ring(theatre, 3.6, 8.2, { style: 'loft', bay: 3.6, colour: 0x814632, floor: 4, above: true });
  brick.parts.push(prism(theatre, -14, 3.6, 0x84432e));
  cornice(m, theatre, 8.2, clay);
  paint.box(grid, fir, 15.98, 4.14, -2.63, 0.86, 0.52, 5.88);
  signs.put(across, 'POST  ALLEY', -2.77, 4.15, -0.78, 3.46, 0.56);
  for (const x of [20, 34, 42, 51]) {
    const y = x === 20 ? -1.86 : x === 34 ? -4.83 : x === 42 ? -5.56 : -6.19;
    paint.box(grid, fir, x, y + 1.43, 0.1, 2.2, 4.04, 0.24);
    glass.box(grid, 0x414a49, x, y + 1.53, -0.04, 1.86, 3.05, 0.06);
    paint.box(grid, green, x, y + 1.55, -0.07, 0.09, 3.16, 0.06);
    if (x < 38) pendant(m, grid, x, -2.72, y + 4.5, 4.12);
  }
  // Pipes and the theatre's sheltered box office on the downhill side.
  for (const x of [17.44, 32.92, 37.2, 48.5]) {
    paint.parts.push(dye(rod(0.086, 0.086, 11.2, x, -7.64, 0.095, 6), iron));
    for (const y of [-3.3, -0.1, 3.12]) paint.box(grid, 0x826d58, x, y, 0.09, 0.29, 0.09, 0.26);
  }
  paint.box(grid, red, 34, -1.36, -0.21, 5, 0.81, 0.6);
  signs.put(grid, 'MARKET THEATER', 34, -1.36, -0.52, 4.61, 0.76);
  // Lumps of gum, thickest at shoulder level, with a few long pulled strands.
  const colours = [0xf08ca1, 0xda314a, 0xe8b6b2, 0xc82d68, 0xde705f, 0x66b5ac, 0xb0bd5c, 0x633667, 0xd79a2a, 0xd0bd9a];
  for (let j = 0; j < 1350; j++) {
    const x = 21.18 + m.rand() * 11.63, y = -0.45 - (x - 20) * 0.218 + (m.rand() + m.rand() - 1) * 1.93;
    const r = 0.019 + 0.068 * m.rand(), k = colours[Math.floor(m.rand() * colours.length)], h = j % 19 ? r : r * 4.5;
    const tip: P3 = [x, y, 0.18 - r * 0.45], a: P3 = [x - r, y - r * 0.38, 0.202], b: P3 = [x + r, y + r * 0.31, 0.202];
    for (const v of [[x - 0.43 * r, y + r, 0.202], [x + 0.34 * r, y - h, 0.202]] as P3[]) {
      paint.tri(k, a, tip, v); paint.tri(k, b, tip, v);
    }
  }
}

const main: P2[] = [arcade.at(-99.7, 6.7), arcade.at(-5.6, 6.7), [0.6, 8.2], [13.8, 8.2], [13.8, 22.4], [5.7, 22.4], [5.7, 40.2],
  [-4.3, 40.2], [-4.3, 39.3], [-22.1, 39.3], [-22.1, 35.7], [-64, 35.7], [-64, 38], [-94, 38]];
const north: P2[] = [[-213.8, 61.9], [-163.3, 46.5], [-96.1, 26.3], [-94, 38], [-101.8, 38.4], [-155.5, 54.3],
  [-158.5, 69.9], [-179.8, 76.6], [-177, 60.7], [-193.6, 66], [-196.1, 64], [-212, 68.2]];
const terrace: P2[] = [[-226, 91.3], [-123.6, 58.6], [-124.1, 111.3], [-135.5, 111.3], [-135.5, 107.5], [-152.2, 107.5], [-217.8, 120.7]];
const stands: P2[][] = [rect(1.69, 0.64, 1.05, 0.52)];
for (const x of [-7.6, -3.8, 3.8, 7.6]) stands.push(rect(0.52, 0.52, x, -0.6));
// The tables step down at the north end. The hillside behind them drops much more sharply.
const levels = [0.11, 0.45, 0.76, 0.23, 0.72, 0.05, -0.02, 0.04, -1.52, -0.33, -1.18, -1.61, -1.55];
for (let i = 0; i < 13; i++) {
  const x = -3 - i * 7.42;
  stands.push(rect(5.95, 5.14, x, 4.13).map(([u, v]) => arcade.at(u, v)),
    rect(0.4, 0.4, x - 3.71, 0.81).map(([u, v]) => arcade.at(u, v)));
}

function mainArcade(m: Market) {
  const { walls, cement, paint, glass, signs } = m, f = arcade;
  walls.ring(main, -22, 4.85, { style: 'loft', colour: 0xc5ad87, bay: 3.8, floor: 3.54, above: true });
  cement.parts.push(prism(main, 4.85, 5.21, roof));
  const hotel: P2[] = [[-21.1, 13.2], [-4.3, 8.4], [5.55, 8.4], [5.55, 39.2], [-21.1, 39.2]];
  walls.ring(hotel, 5.2, 12.25, { style: 'brick', colour: 0x975338, bay: 2.54, floor: 3.5, above: true });
  cornice(m, hotel, 12.25, 0x8b5039);
  for (const x of [-18.5, -11.5, -5.3, 2.4]) {
    cement.box(grid, buff, x, 8.67, 39.31, 0.39, 7.2, 0.46);
    cement.box(grid, 0x90795d, x, 0.24, 39.29, 0.49, 9.45, 0.53);
  }
  // Short runs of ridge glazing and ventilators break up the long roofs.
  for (const [x, z, y, w, d] of [[-22, -27, 14, 11, 5], [-62, -21, 11.1, 18, 5], [30, -21, 13.23, 14, 8],
    [-39, 24, 5.21, 21, 4], [-84, 33, 5.21, 14, 3], [-8, 27, 12.25, 9, 4]]) {
    paint.box(grid, iron, x, y + 0.34, z, w, 0.59, d);
    glass.parts.push(prism(rect(w, d, x, z), y + 0.63, y + 1.64, 0x728785, rect(w - 1.5, 0.24, x, z)));
    paint.box(grid, fir, x, y + 1.67, z, w - 1, 0.11, 0.39);
    for (let j = 1; j < w - 1; j += 1.4) for (const s of [-1, 1]) {
      const a = x - w / 2 + j, b = z + s * d / 2;
      paint.quad(iron, [a, y + 0.65, b], [a + 0.09, y + 0.65, b], [a + 0.09, y + 1.69, z], [a, y + 1.69, z]);
    }
    paint.box(grid, 0x868079, x - w / 2, y + 0.83, z - d / 2 - 2, 2.3, 1.45, 1.49);
    paint.box(grid, iron, x - w / 2, y + 1.57, z - d / 2 - 2, 2.42, 0.1, 1.59);
  }
  for (let i = 0; i < 13; i++) {
    const x = -3 - i * 7.42, y = levels[i], z = i ? 2.46 : 3;
    stall(m, x, y, z, i);
    cement.box(f, 0x766952, x, y - 2.64, 4.2, 7.42, 5.24, 5.34);
    const top = 5.21;
    paint.box(f, 0x604f3c, x, top, 4.07, 7.42, 0.26, 6.7);
    paint.box(f, green, x, top + 0.19, 3.8, 7.42, 0.22, 7.36);
    paint.box(f, green, x, top - 0.34, 0.8, 7.42, 0.6, 0.34);
    paint.box(f, buff, x, top - 0.11, 0.57, 7.42, 0.14, 0.25);
    const u = x - 3.71;
    paint.box(f, green, u, 0.4, 0.81, 0.22, 9.5, 0.22);
    cement.box(f, 0x817a68, u, y - 0.99, 0.81, 0.41, 3.4, 0.41);
    paint.box(f, chalk, u, top - 0.78, 0.81, 0.44, 0.24, 0.46);
    for (const s of [-1, 1]) {
      paint.tri(green, f.pt(u, top - 1.53, 0.77), f.pt(u, top - 0.55, 0.77), f.pt(u + s * 1.18, top - 0.55, 0.77));
      paint.box(f, green, x + s * 2.92, (top + y) / 2, 5.12, 0.15, top - y + 0.2, 3.3);
    }
    if (i && i % 4 !== 2) awning(m, f, x, 3.41, -1, 7.26, i % 3 === 2 ? green : red);
    else {
      glass.box(f, 0x6b8276, x, 4.18, 0.86, 6.73, 0.89, 0.1);
      for (let j = -4; j <= 4; j++) paint.box(f, fir, x + j * 0.85, 4.18, 0.78, 0.074, 0.94, 0.13);
      paint.box(f, fir, x, 3.73, 0.78, 7.4, 0.12, 0.23);
    }
  }
  // Crates against the partitions at the back of the high stalls.
  for (let i = 0; i < 13; i++) {
    const x = -3 - i * 7.42;
    paint.box(f, i % 3 ? 0x764736 : fir, x, levels[i] + 1.91, 6.47, 6.56, 3.91, 0.33);
    for (let j = -1; j <= 1; j++) {
      paint.box(f, 0x9b734e, x + j * 1.91, levels[i] + 1.49, 6.03, 1.79, 1.16, 0.67);
      signs.put(f, ['WASHINGTON', 'FRESH', 'LOCAL'][j + 1], x + j * 1.91, levels[i] + 1.78, 5.68, j === -1 ? 1.33 : 0.71, 0.29, '#4f301a');
    }
  }
  // A clerestory behind the row of transoms, interrupted by the hotel.
  glass.box(f, 0x698080, -61.76, 5.87, 4.36, 76, 1.33, 2.86);
  paint.box(f, fir, -61.76, 6.59, 4.36, 76.3, 0.21, 3.46);
  for (let i = 0; i <= 38; i++) paint.box(f, fir, -23.82 - i * 2, 5.98, 2.9, 0.1, 1.19, 0.14);
  // Rachel, the bronze piggy bank beside the fish counter.
  const bronze = 0x966733, gold = 0xc49157;
  const oval = (x: number, y: number, z: number, a: number, b: number, d: number, c: number) =>
    paint.parts.push(dye(new THREE.SphereGeometry(1, 9, 6).scale(a, b, d).translate(x, y, z), c));
  oval(1.24, 0.59, 0.52, 0.69, 0.37, 0.33, bronze);
  oval(0.69, 0.62, 0.52, 0.37, 0.31, 0.295, gold);
  paint.parts.push(dye(rod(0.115, 0.145, 0.28, 0, 0, 0, 9).rotateZ(Math.PI / 2).translate(0.48, 0.56, 0.52), gold));
  paint.box(grid, iron, 1.25, 0.96, 0.52, 0.19, 0.015, 0.025);
  for (const s of [-1, 1]) {
    for (const x of [0.86, 1.7]) paint.parts.push(dye(rod(0.065, 0.13, 0.69, x, -0.19, 0.52 + s * 0.17, 6), bronze));
    paint.tri(bronze, [0.57, 0.73, 0.52 + s * 0.14], [0.88, 0.77, 0.52 + s * 0.17], [0.8, 1.01, 0.52 + s * 0.31]);
    paint.box(grid, soot, 0.47, 0.69, 0.52 + s * 0.228, 0.046, 0.045, 0.045);
    paint.box(grid, soot, 0.191, 0.57, 0.52 + s * 0.057, 0.025, 0.043, 0.026);
  }
  // Carry the clock's steelwork down to the existing green roof.
  for (let i = -4; i <= 4; i++) paint.box(grid, iron, i * 1.85, 8.25, 0, 0.116, 1.65, 0.116);
  for (const x of [-7.6, -3.8, 3.8, 7.6]) {
    cement.box(grid, 0x6b6c60, x, -0.55, -0.6, 0.55, 2.29, 0.56);
    paint.box(grid, green, x, 6.75, 3.15, 0.21, 0.56, 8.51);
  }
  for (let i = 0; i < 8; i++) {
    const x = 1.85 * (i - 4);
    paint.quad(iron, [x, 7.41, 0], [x + 0.11, 7.41, 0], [x + 1.91, 9.2, 0], [x + 1.8, 9.2, 0]);
    pendant(m, grid, x + 0.92, -0.33, 4.69, 6.98);
  }
  paint.box(grid, fir, 0, 5.76, -0.82, 16.4, 0.87, 0.31);
  signs.put(grid, 'F A R M E R S    M A R K E T', 0, 5.76, -1, 11.6, 0.91);
  walls.ring(north, -20, 4.41, { style: 'loft', colour: 0xd3ba95, bay: 3.46, floor: 3.7, above: true });
  cement.parts.push(prism(north, 4.41, 4.68, roof));
  const n = frame(north[0], north[2]);
  paint.box(n, green, n.length / 2, 4.5, -0.85, n.length, 0.47, 1.94);
  for (let i = 0; i < 21; i++) {
    paint.box(n, fir, n.length * i / 21, -1.76, -1.51, 0.17, 12.54, 0.17);
    if (i % 3 === 0) awning(m, n, n.length * (i + 0.5) / 21, 3.44, -1.83, 5.4, green);
  }
}

function marketFront(m: Market) {
  const { walls, cement, glass, paint } = m;
  walls.ring(terrace, -31, -2.3, { style: 'bands', bay: 3.4, colour: 0x897e6e, floor: 4.2, above: true });
  cement.parts.push(prism(terrace, -2.3, -1.45, 0xb1a696));
  const f = frame(terrace[0], terrace[1]), w = f.length;
  // Bay-facing steel and timber shed, with an open apron around it.
  for (let i = 0; i <= 10; i++) {
    const x = w - 6.45 - i * 5.13;
    for (const z of [3.5, 16.7]) {
      paint.box(f, green, x, 1.45, z, 0.28, 6.24, 0.36);
      paint.tri(fir, f.pt(x, 2.26, z), f.pt(x, 4.47, z), f.pt(x, 4.47, z + (z < 10 ? 3.8 : -3.8)));
    }
    paint.box(f, fir, x, 4.36, 10.4, 0.32, 0.5, 18.14);
    if (i < 10) {
      pendant(m, f, x - 2.56, 9.2, 2.4, 4.68);
      for (const z of [6, 13.4]) {
        paint.box(f, i % 3 === 0 ? 0x8f4c38 : 0x65776b, x - 2.56, -1.02, z, 4.38, 0.88, 1.36);
        paint.box(f, 0xc5a581, x - 2.56, -0.53, z, 4.57, 0.14, 1.55);
      }
    }
  }
  paint.box(f, 0x926543, w - 32.1, 4.69, 10.4, 55, 0.24, 19);
  cement.box(f, 0x9e9b8e, w - 32.1, 4.89, 10.4, 55.3, 0.16, 19.24);
  // Light seams on the long metal roof.
  for (let i = 0; i <= 35; i++) {
    const x = w - 58.95 + i * 1.54;
    paint.quad(0x827e70, f.pt(x, 4.96, 0.81), f.pt(x, 5.04, 0.81), f.pt(x, 5.04, 20), f.pt(x, 4.96, 20));
  }
  // The walkway over Western Avenue has glass rails and a short open span.
  const bridge = frame([-119, 43.5], [-119, 60.3]);
  cement.box(bridge, 0x968779, 8.4, -1.65, 8.2, 17.8, 0.41, 5.6);
  for (const z of [5.5, 10.9]) {
    glass.box(bridge, 0x879994, 8.4, -0.89, z, 17.8, 1.19, 0.09);
    paint.box(bridge, iron, 8.4, -0.24, z, 17.8, 0.11, 0.13);
  }
  for (let i = 0; i < terrace.length; i++) {
    const r = frame(terrace[i], terrace[(i + 1) % terrace.length]), n = Math.ceil(r.length / 2.36);
    glass.box(r, 0x72878c, r.length / 2, -0.84, 0.25, r.length, 1.13, 0.08);
    paint.box(r, iron, r.length / 2, -0.25, 0.25, r.length, 0.085, 0.13);
    for (let j = 0; j < n; j++) paint.box(r, iron, j * r.length / n, -0.86, 0.24, 0.09, 1.29, 0.14);
  }
  // Broad seat steps face Elliott Bay. Break the long run for the crossing path.
  for (const x of [w - 22, w - 40]) for (let i = 0; i < 5; i++) {
    const z = 26.7 - i * 0.84;
    cement.box(f, 0xa9a297, x, -1.47 + i * 0.17, z, 14, 0.38 + i * 0.34, 0.84);
    paint.box(f, 0x955834, x, -1.25 + i * 0.34, z + 0.11, 13.71, 0.093, 0.69);
  }
  for (const x of [w - 11.75, w - 54, w - 64, w - 74, w - 84]) {
    paint.box(f, 0x83523d, x, -1.01, 23, 5.1, 0.91, 1.7);
    paint.box(f, 0x594536, x, -0.51, 23, 4.9, 0.12, 1.51);
    for (let j = 0; j < 21; j++) {
      const a = x + (m.rand() - 0.5) * 4.3, b = 22.56 + m.rand(), h = m.rand() * 0.62 + 0.19;
      paint.tri(j % 2 ? 0x586037 : 0x758353, f.pt(a - 0.41, -0.5, b), f.pt(a + 0.23, -0.5, b), f.pt(a + m.rand() - 0.5, h - 0.39, b + 0.2));
    }
  }
  const wing: P2[] = [[-225, 95.2], [-209.8, 90.6], [-211, 86.8], [-181.6, 77.4], [-178.9, 86.5], [-222.4, 104.5]];
  walls.ring(wing, -1.45, 8.64, { style: 'modern', colour: 0x905d44, floor: 3.37, bay: 3.54, above: true });
  cement.parts.push(prism(wing, 8.64, 9, roof));
}

// Surveyed heights around Pike Place and Post Alley, in diagonal strips of the city terrain grid.
// Clip the paving to each triangle of the hill so the existing road never pokes through.
const heights = [
  [4.546, 1.11, 0.195, -1.13, -3.01, -5.187], [3.05, 1.556, 0.359, -2.224, -3.87, -6.308],
  [3.778, 1.423, 0.239, -0.894, -3.777, -8.362], [1.948, 0.277, 0.365, 0.129, -4.737, -9.179],
  [1.016, 0.395, 0.527, 0.55, -2.622, -10.843], [0.873, 0.57, 0.725, 0.741, -1.043, -10.861],
  [0.886, 0.75, 0.836, 0.695, -0.56, -10.036], [0.873, 0.685, 0.39, -0.212, -1.239, -7.384],
  [1.512, 0.771, -0.301, -1.959, -4.883, -5.79], [2.475, 1.234, -2.893, -5.379, -6.245, -6.764],
  [2.902, -1.743, -5.991, -6.567],
];
function paving() {
  const step = 12.88329, road = new Batch();
  function strip(f: Frame, a: number, b: number, z0: number, z1: number, w: number, colour: number) {
    const line = [f.at(a, z0), f.at(b, z1), f.at(b, z1 + w), f.at(a, z0 + w)].flat();
    for (let col = 0; col < heights.length - 1; col++) for (let j = 1; j < 5; j++) for (const side of [1, -1]) {
      const i = col - 7, k = i + j - 3, u = side === 1 ? 0 : 1;
      const east = (i + u) * step - 0.758, south = (k + u) * step + 4.065;
      const turn = (x: number, z: number): P2 => [0.529919 * x + 0.848048 * z, 0.529919 * z - 0.848048 * x];
      const poly = within(line, [...turn(east, south), ...turn(east + side * step, south), ...turn(east, south + side * step)]);
      if (poly.length < 6) continue;
      const y = heights[col + u][j], dx = heights[col + 1 - u][j - side] - y, dz = heights[col + u][j + side] - y;
      if (!Number.isFinite(dx + dz)) continue;
      const pt = (n: number): P3 => {
        const x = poly[n], z = poly[n + 1];
        const h = y + side * (dx * (0.529919 * x - 0.848048 * z - east) + dz * (0.848048 * x + 0.529919 * z - south)) / step;
        return [0.96126 * x - 0.27564 * z, h + 0.104, 0.27564 * x + 0.96126 * z];
      };
      for (let n = 2; n + 3 < poly.length; n += 2) road.tri(colour, pt(0), pt(n + 2), pt(n));
    }
  }
  strip(arcade, -106, 4, -12.09, -12.86, 7.12, 0x684037);
  for (const z of [-12.43, -4.97]) strip(arcade, -106, 4, z, z - 0.77, 0.34, 0x503934);
  strip(grid, 16.2, 49, -4.91, -4.91, 4.74, 0x674136);
  const bricks = made(road.finish(), 'brick');
  // Asphalt and paint in the city have a depth bias, especially noticeable at grazing angles.
  Object.assign(bricks.material, { polygonOffset: true, polygonOffsetFactor: -2.9, polygonOffsetUnits: -44 });
  bricks.castShadow = false;
  bricks.rotation.y = 16 * Math.PI / 180;
  return bricks;
}

function market() {
  const m = new Market();
  mainArcade(m); south(m); eastSide(m); marketFront(m);
  const street = paving();
  return m.mesh().add(street);
}

// Only one district mesh. The map takes circular exclusions, so use several small ones to keep
// First & Pine, the buildings on Western and the apartments south of Post Alley.
function clearing(x: number, z: number, clear: number): Landmark {
  return { name: 'Market footprint', lat: 47.60863 - (x * 0.848048 + z * 0.529919) / 111320,
    lon: -122.34065 + (x * 0.529919 - z * 0.848048) / 75051, clear, build: () => new THREE.Group() };
}

export const PIKEPLACE: Landmark[] = [
  { name: 'Pike Place Market', lat: 47.60863, lon: -122.34065, look: 58, clear: 27,
    body: [main, economy, corner, sanitary, triangle, theatre, north, terrace, ...stands], build: market,
    move(o, _, night) { shine(o, night, 3.5); flood(o, night, 0xffd297, 0.35, 9); } },
  clearing(26, -12, 25), clearing(-45, -1, 31), clearing(-91, 6, 21), clearing(-179, 87, 52),
];
