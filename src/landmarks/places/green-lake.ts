import * as THREE from 'three';
import { carried, Many } from '../../scene/many';
import { FLOOR } from '../../scene/turf';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { box, dye, flood, group, join, made, type P2, type P3, type Parts, plate, prism, rect, rod, shine } from '../kit';

// Green Lake: the bathhouse theatre, what is left of the Aqua Theater, the boathouses beside it, the wading pool, and what lives on and around the water.
// Outlines from OpenStreetMap, heights from the state's laser survey, looks from pictures by Joe Mabel, Dbratland and FriendlyToaster on Wikimedia Commons.
// No free picture shows the boathouse of 2024. It follows the drawings the Seattle Design Commission approved in April 2019. What was changed while it was built is not in it.

const pi = Math.PI, tau = pi * 2, rad = pi / 180, sides = [-1, 1];
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1) - .5) * w);
const shape = (p: P2[]) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
const oval = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, n = 8) => dye(new THREE.SphereGeometry(1, n, Math.ceil(n * .62)).scale(w, h, d).translate(x, y, z), c);
/** The same number for the same place, from 0 to 1. */
const chance = (a: number, b = 0) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return v - Math.floor(v); };

/** Steps, walls and rails out of single faces, all in one piece. */
class Faces {
  private pos: number[] = []; private col: number[] = []; private inks = new Map<number, THREE.Color>();
  private ink(c: number) { let i = this.inks.get(c); if (!i) this.inks.set(c, (i = new THREE.Color(c))); return i; }
  /** far: another colour at the corners c and d. */
  quad(a: P3, b: P3, c: P3, d: P3, colour: number, k = 1, far = colour) {
    const i = this.ink(colour), j = this.ink(far);
    for (const [p, q] of [[a, i], [b, i], [c, j], [a, i], [c, j], [d, j]] as [P3, THREE.Color][]) { this.pos.push(p[0], p[1], p[2]); this.col.push(q.r * k, q.g * k, q.b * k); }
  }
  /** A thin square bar without ends. */
  tube(a: P3, b: P3, r: number, colour: number) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], flat = Math.hypot(x, z), l = Math.hypot(flat, y) || 1;
    const u: P3 = flat > 1e-4 ? [-z / flat * r, 0, x / flat * r] : [r, 0, 0], v: P3 = flat > 1e-4 ? [-x * y / flat / l * r, flat / l * r, -z * y / flat / l * r] : [0, 0, r];
    const at = (p: P3, i: number): P3 => { const s = i % 4 < 2 ? 1 : -1, t = (i + 1) % 4 < 2 ? 1 : -1; return [p[0] + u[0] * s + v[0] * t, p[1] + u[1] * s + v[1] * t, p[2] + u[2] * s + v[2] * t]; };
    for (let i = 0; i < 4; i++) this.quad(at(a, i), at(a, i + 1), at(b, i + 1), at(b, i), colour);
  }
  /** Tubes from point to point. */
  wire(line: P3[], r: number, colour: number) { for (let i = 1; i < line.length; i++) this.tube(line[i - 1], line[i], r, colour); }
  /** A railing along a line: a post every two metres and at each bend, and some bars. */
  rail(line: P3[], colour: number, bars = 5, h = 1.06) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2.1));
      for (let j = i > 1 ? 1 : 0; j <= n; j++) { const p = a.map((v, q) => v + (b[q] - v) * j / n) as P3; this.tube(p, [p[0], p[1] + h, p[2]], .038, colour); }
      for (let j = 1; j <= bars; j++) this.tube([a[0], a[1] + h * j / bars, a[2]], [b[0], b[1] + h * j / bars, b[2]], j === bars ? .036 : .021, colour);
    }
  }
  part(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.computeVertexNormals();
    return g;
  }
}

/** What shines at night: nothing, a room behind glass, a lamp, an orange lamp. The others are colours that the lamps beside them light up: doors, the board, planters, stone and steel. */
const DARK = 0, ROOM = 1, LAMP = 2, AMBER = 3, RED = 4, BLUE = 5, CREAM = 6, GREEN = 7, GREY = 8, BROWN = 9, DIM = 10, SPOT = 46, W = 512, H = 512;
const GLOW = ['#000', '#6b4a28', '#ffdca0', '#ff8a2a', '#48171a', '#15244f', '#4c4129', '#1d2413', '#3b352c', '#1f1913', '#221f1a'];
/** Plain writing on the sheet: the board of the theatre and the name of the boathouse, from y0 to y1. */
const BOARD: P2 = [48, 256], NAME: P2 = [272, 432];
let sheets: [THREE.CanvasTexture, THREE.CanvasTexture] | undefined;
/** Two small pictures for all painted parts: their colour, with the writing, and what shines of them. */
function pictures() {
  if (sheets) return sheets;
  const make = (glow: boolean) => {
    const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = W; c.height = H;
    g.fillStyle = glow ? '#000' : '#fff'; g.fillRect(0, 0, W, H);
    if (glow) GLOW.forEach((s, i) => { g.fillStyle = s; g.fillRect(i * SPOT, 0, SPOT, 40); });
    g.fillStyle = glow ? '#8a8474' : '#eceae0'; g.fillRect(0, BOARD[0], W, BOARD[1] - BOARD[0]);
    g.fillStyle = glow ? '#050505' : '#17191c'; g.font = 'bold 41px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center';
    ['TONIGHT', 'A PLAY BY THE LAKE', 'CURTAIN 7 30', 'SUNDAY MATINEE AT 2'].forEach((s, i) => g.fillText(s, W / 2, 92 + i * 49, W - 36));
    if (!glow) for (let i = 1; i < 4; i++) { g.fillStyle = '#b9b6aa'; g.fillRect(0, 56 + i * 49, W, 2); }
    if (glow) { g.fillStyle = GLOW[DIM]; g.fillRect(0, NAME[0], W, NAME[1] - NAME[0]); }
    g.fillStyle = glow ? '#000' : '#2c2e30'; g.font = 'bold 46px Arial, sans-serif'; g.textAlign = 'left';
    ['GREEN LAKE', 'COMMUNITY', 'BOATHOUSE'].forEach((s, i) => { let x = 8; for (const l of s) { g.fillText(l, x, 316 + i * 50); x += g.measureText(l).width + 8; } });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  };
  return (sheets = [make(false), make(true)]);
}
const lit = (g: THREE.BufferGeometry, what: number) => { g.userData.glow = what; return g; };
/** A flat sign with a part of the sheet on it, facing +z. */
function sign(w: number, h: number, [y0, y1]: P2, c = 0xffffff) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, 1 - (uv.getY(i) > .5 ? y0 + 1 : y1 - 1) / H);
  const k = new THREE.Color(c); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(4).fill(k.toArray()).flat(), 3));
  return g.toNonIndexed();
}
/** Everything painted, of glass or of metal, together with its lamps, in one mesh. */
function painted(parts: Parts, rough = .5): THREE.Mesh {
  for (const g of parts) if (!g.attributes.uv) {
    const u = ((g.userData.glow ?? DARK) + .5) * SPOT / W, a = new Float32Array(g.attributes.position.count * 2);
    for (let i = 0; i < a.length; i += 2) { a[i] = u; a[i + 1] = 1 - 20 / H; }
    g.setAttribute('uv', new THREE.BufferAttribute(a, 2));
  }
  const [map, emissiveMap] = pictures();
  return shining(join(parts), new THREE.MeshStandardMaterial({ vertexColors: true, map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, roughness: rough, side: THREE.DoubleSide }));
}
function shining(g: THREE.BufferGeometry, m: THREE.MeshStandardMaterial) { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = o.userData.lamp = true; return o; }
function evening(o: THREE.Object3D, night: number, power = .26) { shine(o, night, 2.3); flood(o, night, 0xffd9a6, power, 9); }

/** The points of some parts of a mesh, which come first in it one after the other, so that fit() can bring them to a level of their own. */
const points = (p: Parts) => p.reduce((n, g) => n + g.attributes.position.count, 0);
interface Level { from: number; to: number; y: number }
function level(o: THREE.Object3D, what: string, y: number) {
  o.traverse((m) => {
    const l = m.userData[what] as Level | undefined; if (!l || Math.abs(l.y - y) < .005) return;
    const p = (m as THREE.Mesh).geometry.attributes.position; for (let i = l.from; i < l.to; i++) p.setY(i, p.getY(i) + y - l.y);
    l.y = y; p.needsUpdate = true;
  });
}

// ---- Brick of our own, even and dull like the real wall: ten bricks and thirty-two courses on one tile. White parts have the colour of the wall.
const TILE = 2.4, BRICK = new THREE.Color(0x8d7a67), SKIN = 0xffffff;
/** A colour as seen on the wall. */
const ink = (c: number) => { const a = new THREE.Color(c); return new THREE.Color(Math.min(1, a.r / BRICK.r), Math.min(1, a.g / BRICK.g), Math.min(1, a.b / BRICK.b)).getHex(); };
let bricks: [THREE.CanvasTexture, THREE.CanvasTexture] | undefined;
function masonry() {
  if (bricks) return bricks;
  const draw = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')!); return c; };
  const tones = ['#95816a', '#95816a', '#8d785f', '#8a7461', '#a08c71', '#9a8268', '#947059', '#83735c', '#8c8274', '#8f7a63'], w = 102.4;
  const day = draw(1024, 1024, (g) => {
    g.fillStyle = '#968b7c'; g.fillRect(0, 0, 1024, 1024);
    for (let j = 0; j < 32; j++) for (let i = 0; i < 10; i++) for (const x of i === 9 && j % 2 ? [w * 9.5, -w * .5] : [w * (i + j % 2 / 2)]) {
      const y = j * 32, k = chance(i + 3, j);
      g.fillStyle = tones[Math.floor(k * 10)]; g.fillRect(x + 2, y + 3, w - 5, 26);
      g.fillStyle = `rgba(255,240,215,${.05 + .09 * chance(j, i)})`; g.fillRect(x + 2, y + 3, w - 5, 3);
      g.fillStyle = 'rgba(30,20,12,.24)'; g.fillRect(x + 2, y + 27, w - 5, 3);
      for (let q = 0; q < 3; q++) { g.fillStyle = chance(k * 9, q) > .5 ? 'rgba(40,28,18,.13)' : 'rgba(255,235,205,.1)'; g.fillRect(x + 5 + chance(q, k) * 78, y + 6 + chance(k, q) * 15, 5 + 14 * chance(q + 5, k), 4); }
    }
  });
  // At night lamps light the wall from below. This picture is four tiles high.
  const night = draw(256, 1024, (g) => {
    for (let k = 0; k < 4; k++) g.drawImage(day, 0, k * 256, 256, 256);
    const up = g.createLinearGradient(0, 1024, 0, 0); for (const [y, s] of [[-2.4, .4], [0, .4], [3, .36], [5.8, .2], [7.2, .15]]) up.addColorStop((y + 2.4) / 9.6, `rgb(${[255, 217, 166].map((v) => Math.round(v * s)).join()})`);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = up; g.fillRect(0, 0, 256, 1024); g.fillStyle = '#8c5148'; g.fillRect(0, 880, 256, 144);
  });
  const make = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  bricks = [make(day), make(night)]; bricks[1].repeat.set(1, .25); bricks[1].offset.set(0, .25);
  return bricks;
}
/** For red bricks and dark ones: the lowest part of the night picture, which no wall reaches, is red like them. */
const dusky = (g: THREE.BufferGeometry) => { g.userData.dusky = true; return g; };
/** A course of standing bricks from x = a to b, facing -z (s = -1) or +z. many: how many bricks one piece shows. */
function soldiers(a: number, b: number, y: number, h: number, z: number, s: number, colour: number, many = 1) {
  const n = Math.max(1, Math.round((b - a) / .076 / many)), w = (b - a) / n, red = colour !== SKIN, c = red ? new THREE.Color(ink(colour)) : new THREE.Color(SKIN), pos: number[] = [], uv: number[] = [], col: number[] = [], g = new THREE.BufferGeometry();
  // Bricks from about the same height in the picture, so that they are as bright at night as the wall beside them.
  const low = red ? -32 : Math.floor((y + h / 2) / TILE * 32) - 4;
  for (let i = 0; i < n; i++) {
    const x = a + i * w, r = low + Math.floor(chance(i, a + y) * (red ? 7 : 4)) * 2, u = Math.floor(chance(a, i) * 10) / 10, k = many > 1 ? .94 + .1 * chance(i + 2, b) : .82 + .36 * chance(i + 2, b), at = (e: number, f: number) => { pos.push(x + e * w, y + f * h, z); uv.push(u + f * h / TILE, (r + e * many) / 32); col.push(c.r * k, c.g * k, c.b * k); };
    for (const [e, f] of s > 0 ? [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] : [[1, 0], [0, 0], [0, 1], [1, 0], [0, 1], [1, 1]]) at(e, f);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}
function walls(parts: Parts): THREE.Mesh {
  for (const g of parts) if (!g.attributes.uv) {
    const p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count * 2); let foot = 0; if (g.userData.dusky) { g.computeBoundingBox(); foot = g.boundingBox!.min.y + .98 * TILE; }
    for (let i = 0; i < p.count; i++) { const f = Math.abs(n.getY(i)) > .8; a[i * 2] = (f || Math.abs(n.getZ(i)) > Math.abs(n.getX(i)) ? p.getX(i) : p.getZ(i)) / TILE; a[i * 2 + 1] = f && !foot ? p.getZ(i) / TILE : (p.getY(i) - foot) / TILE; }
    g.setAttribute('uv', new THREE.BufferAttribute(a, 2));
  }
  const [map, emissiveMap] = masonry();
  return shining(join(parts), new THREE.MeshStandardMaterial({ vertexColors: true, map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, roughness: .92, side: THREE.DoubleSide }));
}

// ---- The bathhouse of 1927, a theatre since 1970. The street front looks west, the old bathers' door to the lake.
// The lawn on the lake side lies lower than the street, and the doors there stand on it. LAKE and LAWN: how high water and lawn are, counted from the street. fit() reads them again.
const BATH = 290.2, TALL = 5.75, LOW = 4.1, FRONT = -10.05, BACK = 7.5, LAKE = -3.8, LAWN = -.87;
/** From metres east and south of the middle into the frame of the building. */
const bathed = ([x, z]: P2): P2 => { const c = Math.cos(BATH * rad), s = Math.sin(BATH * rad); return [x * c + z * s, -x * s + z * c]; };
/** The edge of the water in front of it, from north to south. */
const EDGE = ([[39, -42.4], [34.6, -23.4], [37, -2.3], [35.5, 14], [30.2, 27.9], [26.1, 33.8]] as P2[]).map(bathed);
/** The way inland from each corner of that edge. */
const INLAND = EDGE.map((_, i): P2 => { const a = EDGE[Math.max(0, i - 1)], b = EDGE[Math.min(EDGE.length - 1, i + 1)], x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z); return [-z / l, x / l]; });
/** Broad concrete steps for the bathers, from under the water up to the lawn. The bank stands a good metre above the lake, so they go out into it. top: how high the lawn is at each corner. */
function bathing(lake: number, top: number[]) {
  const f = new Faces(), at = (i: number, d: number, y: number): P3 => [EDGE[i][0] + INLAND[i][0] * d, y, EDGE[i][1] + INLAND[i][1] * d], low = lake - .4, rise = (i: number, j: number) => low + (top[i] - low) * (j + 1) / 7;
  for (let i = 1; i < EDGE.length; i++) for (let j = 0; j < 7; j++) {
    const h = i - 1, d = j * .62 - 4, e = j === 6 ? 1.3 : d + .62, k = .82 + .24 * chance(i, j), y = (n: number) => (j ? rise(n, j - 1) : low - 1);
    f.quad(at(h, d, y(h)), at(i, d, y(i)), at(i, d, rise(i, j)), at(h, d, rise(h, j)), 0xa9a69c, k); f.quad(at(h, d, rise(h, j)), at(i, d, rise(i, j)), at(i, e, rise(i, j)), at(h, e, rise(h, j)), 0x99968c, k);
  }
  for (const i of [0, EDGE.length - 1]) for (let j = 0; j < 7; j++) { const d = j * .62 - 4, e = j === 6 ? 1.3 : d + .62; f.quad(at(i, d, low - 1), at(i, e, low - 1), at(i, e, rise(i, j)), at(i, d, rise(i, j)), 0x8b887f); }
  return f.part();
}
function bathhouse() {
  const maroon = 0x4f322b, trim = 0xd6d1c0, base = 0x918f87, cream = 0xd9c48e, dark = 0x2b2a2b, SPRING = 2.31;
  // What stands on the lawn and what floats on the lake is kept apart, for fit().
  const brick: Parts = [], stone: Parts = [], paint: Parts = [], lawn = { brick: [] as Parts, stone: [] as Parts, paint: [] as Parts };
  /** The outline of an arch from its foot. */
  const arch = (r: number, foot: number, spring: number) => { const p: P2[] = [[-r, foot]]; for (let i = 0; i <= 18; i++) { const a = pi - pi * i / 18; p.push([Math.cos(a) * r, spring + Math.sin(a) * r]); } p.push([r, foot]); return p; };
  const holed = (p: P2[], hole: P2[]) => { const s = shape(p); s.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y)))); return s; };
  const diamond = (x: number, y: number, z: number, r = .17) => stone.push(plate(shape([[x - r, y], [x, y - r], [x + r, y], [x, y + r]]), .06, z - .03, trim));
  const cross = (to: Parts, x: number, y: number, z: number) => to.push(dusky(block(.36, .1, .05, x, y, z, ink(maroon))), dusky(block(.12, .3, .05, x, y, z, ink(maroon))));
  brick.push(prism(rect(17.7, 16.6, 0, -1.275), -2.5, TALL, SKIN));
  for (const [z, s, foot, spring] of [[FRONT, -1, 0, 2.7], [BACK, 1, LAWN, SPRING]] as const) {
    const out = (e: number) => z + s * e, own = s < 0 ? { brick, stone, paint } : lawn, hole = arch(1.24, foot - (s < 0 ? 0 : .4), spring);
    brick.push(plate(holed([[-8.85, -2.5], [8.85, -2.5], [8.85, TALL], [-8.85, TALL]], hole), .5, s < 0 ? z : z - .5, SKIN, 4));
    // The bay around the door with its gable, and the arch of cast stone.
    brick.push(plate(holed([[-1.86, -2.5], [1.86, -2.5], [1.86, TALL], [0, 6.36], [-1.86, TALL]], hole), .13, s < 0 ? z - .13 : z, SKIN, 4));
    stone.push(plate(holed(arch(1.55, foot - (s < 0 ? 0 : .5), spring), arch(1.22, foot - (s < 0 ? -.001 : .499), spring)), .5, s < 0 ? z - .17 : z - .33, 0xb9b5a4, 4));
    const n = Math.round((spring - foot) / .54);
    for (const t of sides) for (let i = 0; i < n; i++) stone.push(block(i % 2 ? .4 : .5, .5, .24, t * (1.39 + (i % 2 ? 0 : .06)), foot + .27 + i * .54, out(.1), i % 2 ? 0xaeaa9a : 0xc0bcab));
    for (let i = 1; i < 10; i++) { const a = pi * i / 10; stone.push(dye(box(.05, .36, .06).rotateZ(a - pi / 2).translate(Math.cos(a) * 1.39, spring + Math.sin(a) * 1.39, out(.15)), 0x9a978a)); }
    own.stone.push(block(3.72, 2.5, .8, 0, foot - 1.24, out(-.18), base)); for (const t of sides) own.stone.push(block(.32, 3, .06, t * 1.71, foot - 1.02, out(.14), base));
    for (const t of sides) {
      // Beside the bay the wall steps out a little once more. The bands of stone run on across it.
      for (const [a, b, e] of [[1.86, 3.5, .06], [3.5, 8.85, 0]]) {
        const w = b - a, x = t * (a + b) / 2;
        if (e) brick.push(block(w, TALL + 2.5, .12, x, (TALL - 2.5) / 2, z, SKIN));
        for (const [y, h] of [[TALL - .31, .3], [3.56, .42]]) brick.push(block(w, h, .05, x, y + h / 2, out(e), SKIN), soldiers(x - w / 2, x + w / 2, y, h, out(e + .035), s, SKIN, 4));
        stone.push(block(w, .13, .1, x, 4.04, out(e + .03), trim), block(w, .11, .1, x, 3.51, out(e + .03), s < 0 ? 0x77776f : trim));
        own.stone.push(block(w, 3, .13, x, foot - 1.02, out(e + .02), base)); own.brick.push(dusky(block(w, .22, .05, x, foot + .59, out(e), ink(maroon))), soldiers(x - w / 2, x + w / 2, foot + .48, .22, out(e + .032), s, maroon));
      }
      stone.push(block(.05, TALL - .6, .04, t * 3.52, TALL / 2 + .2, out(.05), 0x4a3f36));
      paint.push(lit(dye(box(1.98, .09, .5).rotateZ(-t * .318).translate(t * .93, 6.1, out(-.02)), s < 0 ? 0x54483f : 0xb9afa2), DARK));
      for (const u of [2.7, 4.85, 6.2, 7.55]) { const e = u < 3 ? .09 : .03; diamond(t * u, 5.5, out(e)); diamond(t * u, 3.78, out(e)); cross(brick, t * u, s < 0 ? 2.92 : 2.42, out(e - .02)); }
      diamond(t * .98, 5.83, out(.14));
    }
  }
  diamond(0, 6.1, BACK + .14);
  // The red doors under a fan of glass, and the board that tells what is on.
  const z = FRONT + .33, red = 0x752327;
  paint.push(lit(block(2.5, 2.7, .08, 0, 1.35, z, red), RED), lit(block(2.5, .13, .2, 0, 2.62, z - .06, 0xd8ccb0), CREAM), lit(block(2.5, .1, .14, 0, 2.47, z - .05, 0x8c2f2e), RED), lit(block(.05, 2.4, .1, 0, 1.2, z - .04, 0xc4bfb2), GREY));
  for (const t of sides) {
    paint.push(lit(block(.62, .95, .04, t * .6, 1.62, z - .05, 0x9aa39a), ROOM), lit(block(.05, .95, .06, t * .6, 1.62, z - .06, red), RED), lit(block(.66, .05, .06, t * .6, 1.62, z - .06, red), RED), lit(block(.7, .5, .05, t * .6, .6, z - .05, 0x7f282b), RED), lit(block(.07, .5, .09, t * .1, 1.12, z - .1, 0xc9c3b4), GREY));
    paint.push(lit(block(.24, .26, .16, t * 1.92, 2.86, FRONT - .24, 0xf08a35), AMBER), block(.34, .34, .06, t * 1.92, 2.86, FRONT - .15, dark));
    // Playbills behind glass, plain ones.
    const x = t * 2.75, y = FRONT - .06;
    paint.push(lit(block(1.08, 1.5, .12, x, 1.5, y - .06, 0x33281f), BROWN), lit(block(.94, 1.34, .03, x, 1.5, y - .125, 0xb7bcb4), ROOM));
    for (let i = 0; i < 5; i++) paint.push(lit(block(.3 + .1 * (i % 2), .36 + .08 * chance(i, t), .02, x - .22 + .43 * (i % 2), 1.98 - Math.floor(i / 2) * .46, y - .145, [0xe3dccb, 0x37617f, 0xc7a24a, 0x8c3a3a, 0xe9e6dd][i]), [CREAM, BLUE, CREAM, RED, CREAM][i]));
    paint.push(lit(dye(rod(.34, .42, .5, t * 6.05, 0, FRONT - .62, 12), 0x5d5a52), GREY), lit(oval(t * 6.05, .78, FRONT - .62, .5, .42, .5, 0x3f5b2d, 8), GREEN));
  }
  paint.push(lit(plate(shape(arch(1.24, 2.7, 2.7)), .06, z - .02, 0x3b2723, 4), ROOM), lit(plate(shape(arch(.52, 2.7, 2.7)), .07, z - .1, 0x2f5fb0, 4), BLUE));
  for (const r of [.55, .86, 1.17]) for (let i = 0; i < 12; i++) { const a = pi * (i + .5) / 12; paint.push(lit(dye(box(r * .27, .045, .07).rotateZ(a - pi / 2).translate(Math.cos(a) * r, 2.7 + Math.sin(a) * r, z - .07), 0xa8433a), RED)); }
  for (let i = 1; i < 8; i++) { const a = pi * i / 8; paint.push(lit(dye(box(.045, .62, .07).rotateZ(a - pi / 2).translate(Math.cos(a) * .85, 2.7 + Math.sin(a) * .85, z - .07), 0xa8433a), RED)); }
  const by = FRONT - .3, blue = 0x18398a;
  paint.push(lit(plate(shape([[-1.5, 4.24], [1.5, 4.24], [1.5, 5.62], [.62, 5.86], [.3, 6.02], [-.3, 6.02], [-.62, 5.86], [-1.5, 5.62]]), .42, by - .12, blue), BLUE));
  for (const [w, h, x, y] of [[2.86, .07, 0, 4.36], [2.86, .07, 0, 5.52], [.07, 1.22, -1.4, 4.94], [.07, 1.22, 1.4, 4.94]]) paint.push(lit(block(w, h, .07, x, y, by - .14, 0xe7e4da), CREAM));
  paint.push(sign(2.72, 1.1, BOARD).rotateY(pi).translate(0, 4.94, by - .13));
  for (let i = 0; i < 26; i++) { const u = i / 26 * 8.1, p: P2 = u < 2.86 ? [u - 1.43, 5.6] : u < 4.05 ? [1.46, 5.52 - (u - 2.86)] : u < 6.91 ? [1.43 - (u - 4.05), 4.29] : [-1.46, 4.36 + (u - 6.91)]; paint.push(lit(block(.055, .055, .05, p[0], p[1], by - .14, 0xffe9bd), LAMP)); }
  for (const t of sides) for (let i = 0; i < 3; i++) paint.push(lit(dye(box(.2 - i * .04, .035, .03).rotateZ(t * (.5 - i * .5)).translate(t * (.42 + i * .1), 5.7 + i * .03, by - .13), 0xe7e4da), CREAM));
  // The lake side: a cream door between red brick under a tall arch filled with crossed bricks, one window on each side and a board for notices.
  const back = BACK - .2;
  lawn.brick.push(...[-1, 1].flatMap((t) => row(8, 1.92).map((y) => dusky(block(.6, .275, .1, t * .94, LAWN + 1.08 + y, back - .02, ink(0x7a3b32))))));
  lawn.paint.push(lit(block(1.3, 2.22, .1, 0, LAWN + 1.09, back + .06, 0xcdb780), CREAM), lit(block(1.02, 2.06, .1, 0, LAWN + 1.03, back + .09, cream), CREAM), lit(block(2.48, .26, .16, 0, LAWN + 2.29, back + .06, cream), CREAM), block(.05, .3, .06, .4, LAWN + 1.1, back + .16, dark));
  brick.push(plate(shape(arch(1.24, LAWN + 2.2, SPRING)), .06, back - .02, ink(0x97805f), 4));
  for (let i = -5; i <= 5; i++) for (let j = 0; j < 11; j++) { const x = i * .21, y = LAWN + 2.6 + j * .19; if (Math.abs(x) < 1.12 && (y < SPRING || Math.hypot(x, y - SPRING) < 1.1)) brick.push(dye(box(.2, .06, .03).rotateZ((i + j) % 2 ? .78 : -.78).translate(x, y, back + .05), ink((i * 3 + j) % 4 ? 0x7c6248 : 0x9c8462))); }
  stone.push(block(.34, .42, .16, 0, SPRING + 1.5, BACK + .22, trim)); for (const t of sides) stone.push(oval(t * .24, SPRING + 1.52, BACK + .2, .13, .1, .08, trim, 6));
  paint.push(lit(block(.36, .34, .26, 0, SPRING + 2.5, BACK + .3, 0xb9b6ac), LAMP), block(.04, .8, .04, 0, SPRING + 1.95, BACK + .2, 0x77736a));
  for (const t of sides) {
    const x = t * 5.9, y = LAWN + 1.3;
    lawn.paint.push(lit(block(1.02, 1.2, .1, x, y, BACK + .01, 0x54463a), BROWN), lit(block(.86, 1.04, .05, x, y, BACK + .05, 0x2c3a42), ROOM), block(.05, 1.04, .05, x, y, BACK + .07, dark), block(.86, .05, .05, x, y, BACK + .07, dark)); lawn.stone.push(block(1, .07, .14, x, y - .6, BACK + .05, trim));
    // Panels of zigzag brick.
    lawn.brick.push(...row(5, 1.2).map((v) => dusky(block(.56, .3, .04, t * 2.67, LAWN + 1.45 + v, BACK + .07, ink(0x5d3931)))), block(.34, 1.3, .04, t * 2.67, LAWN + 1.45, BACK + .08, ink(0x97805f)));
    for (let i = 0; i < 9; i++) for (const e of sides) lawn.brick.push(dye(box(.19, .055, .03).rotateZ(-e * .7).translate(t * 2.67 + e * .08, LAWN + .87 + i * .145, BACK + .1), ink(i % 2 ? 0x7c6248 : 0xa58c67)));
  }
  lawn.paint.push(lit(block(1.1, 1.55, .12, 4.28, LAWN + 1.5, BACK + .05, 0x5a4c40), BROWN), lit(block(.96, 1.38, .03, 4.28, LAWN + 1.5, BACK + .12, 0xdad8cf), CREAM)); for (let i = 0; i < 4; i++) lawn.paint.push(lit(block(.3, .36, .02, 4.05 + .45 * (i % 2), LAWN + 1.83 - Math.floor(i / 2) * .55, BACK + .14, [0x9fb7c4, 0xe9e6dd, 0xd7c7a0, 0xaec0a4][i]), CREAM));
  // The two wings, where one used to change.
  for (const t of sides) {
    const far = t > 0 ? 22.2 : -21, w = Math.abs(far) - 8.85, x = t * 8.85 + t * w / 2;
    brick.push(prism(rect(w, 12.68, x, .01), -2.5, LOW, SKIN));
    for (const [z, s] of [[-6.33, -1], [6.35, 1]] as const) {
      // Towards the north the street falls a little too.
      const foot = s > 0 ? LAWN : t > 0 ? -.16 : -.06, own = s > 0 ? lawn : { brick, stone, paint }, out = (e: number) => z + s * e;
      own.stone.push(block(w, 3, .12, x, foot - 1.1, out(.02), base)); stone.push(block(w, .1, .1, x, 3.51, out(.03), trim)); brick.push(block(w, .44, .05, x, 3.82, out(0), SKIN), soldiers(x - w / 2, x + w / 2, 3.6, .44, out(.035), s, SKIN, 4));
      for (let u = 1.3; u < w - .4; u += 2.3) { diamond(t * (8.85 + u), 3.8, out(.03), .2); if (s > 0) cross(brick, t * (8.85 + u), 2.35, out(.01)); }
      const doors: P2[] = s < 0 ? [[1.05, 1.02], [6.6, 1.02]] : t > 0 ? [[3.35, 1.85], [6.95, 1.02], [11.3, 1.02]] : [[4.1, 1.85], [7.4, 1.02]];
      let from = 0;
      for (const [u, wide] of [...doors, [w, 0]]) {
        const X = t * (8.85 + u), to = u - (wide ? wide / 2 + .08 : 0), e = [t * (8.85 + from), t * (8.85 + to)].sort((p, q) => p - q);
        own.brick.push(dusky(block(e[1] - e[0], .22, .05, (e[0] + e[1]) / 2, foot + .51, out(0), ink(maroon))), soldiers(e[0], e[1], foot + .4, .22, out(.032), s, maroon)); from = u + wide / 2 + .08;
        if (!wide) continue;
        own.paint.push(lit(block(wide + .16, 2.36, .1, X, foot + 1.08, out(.06), 0xb9a671), CREAM), lit(block(wide, 2.3, .1, X, foot + 1.03, out(.09), cream), CREAM), block(.05, .22, .07, X + (wide > 1.5 ? .09 : wide * .36), foot + 1.05, out(.16), dark), block(wide + .1, .06, .3, X, foot + .01, out(.12), 0x8d8b83));
        if (wide > 1.5) own.paint.push(block(.03, 2.3, .03, X, foot + 1.03, out(.14), 0x8a7a50));
      }
      if (s < 0) { stone.push(block(1.02, .62, .1, t * 9.9, 2.98, z - .03, 0xb3ad9b), block(.8, .4, .05, t * 9.9, 2.98, z - .09, 0xc9c3b0)); for (let i = -2; i < 3; i++) stone.push(dye(box(.05, .3, .05).rotateZ(i * .34).translate(t * 9.9 + i * .13, 2.96, z - .12), 0xa39d8b)); }
      paint.push(lit(block(.26, .16, .2, t * 15, 3.16, out(.12), 0xe8dcc0), LAMP));
    }
    for (const v of [-3.8, 0, 3.8]) paint.push(lit(block(.06, .8, 1.3, far + t * .02, 2.4, v, 0x33424a), ROOM));
    stone.push(block(.12, 2.4, 12.7, far + t * .03, -1.1, 0, base), block(.1, .1, 12.7, far + t * .03, 3.51, 0, trim)); brick.push(dusky(block(.05, .22, 12.68, far, .21, 0, ink(maroon))));
    paint.push(block(w - .5, .05, 12.1, x, LOW + .01, 0, 0x7b7a76), block(.34, .1, 12.9, far - t * .1, LOW + .04, 0, 0x5a5048));
    for (const [z, c] of [[-6.25, 0x5a5048], [6.27, 0xa99f92]]) paint.push(block(w + .1, .1, .34, x, LOW + .04, z, c));
    // Screens around the air plant and the hoops of the ladders on the roof.
    paint.push(block(t > 0 ? 4.2 : 3, .8, 3.6, t > 0 ? 11.3 : -12.4, LOW + .42, 2.6, 0x94796b), block(1.4, .5, 1.2, t * 15.4, LOW + .28, 2.4, 0xa9aaa8));
    for (const e of [-.28, .28]) paint.push(dye(rod(.03, .03, .55, t * 6.85 + e, TALL, FRONT + .5, 6), 0x4a4a4a));
    paint.push(block(.6, .05, .05, t * 6.85, TALL + .56, FRONT + .5, 0x4a4a4a), block(.34, .1, 17.6, t * 8.72, TALL + .04, -1.27, 0x5a5048));
    for (const [z, c] of [[FRONT + .1, 0x5a5048], [BACK - .1, 0xb9afa2]]) paint.push(block(7, .1, .4, t * 5.36, TALL + .04, z, c));
  }
  paint.push(block(17.2, .05, 17, 0, TALL + .01, -1.27, 0x7b7a76), block(11.8, .5, .6, 0, 6.72, -6.2, 0x8b7f79), block(.7, .5, 11, 5.2, 6.4, -.7, 0x8b7f79), block(3.4, .9, 2.6, -3.6, 6.25, .9, 0xa39a95));
  for (const x of row(5, 10.6)) paint.push(block(.09, 1.05, .7, x, 6.3, -6.2, 0x5b5552));
  for (let i = 0; i < 5; i++) paint.push(block(1.08, .5 + (i > 1 ? .2 : 0), .08, 3.2 + i * 1.1, TALL + .28, 5.6, i % 2 ? 0xb4835f : i ? 0xc4c0ba : 0x9b8078));
  const shore = bathing(LAKE, EDGE.map(() => LAWN - 1.6));
  const a = walls([...lawn.brick, ...brick]), b = made([shore, ...lawn.stone, ...stone], 'concrete'), s = points([shore]), c = painted([...lawn.paint, ...paint]);
  a.userData.lawn = { from: 0, to: points(lawn.brick), y: LAWN }; b.userData.lawn = { from: s, to: s + points(lawn.stone), y: LAWN }; c.userData.lawn = { from: 0, to: points(lawn.paint), y: LAWN };
  b.layers.enable(FLOOR); // no grass grows through the steps
  return group(a, b, c);
}

// ---- The stand of the Aqua Theater, 1950. Its rows are rings around the old stage in the lake. Angles are counted from south towards west.
const STAGE: P2 = [-.9, -48.7], DECK = -1.3, FIRST = 35, TREAD = .8, rail = 0x8ba2b6;
/** The deck on the water's edge: from which distance to which, and between which angles. */
const BOARDS = [32.06, 35, -25, 12.6], plank = (r: number) => -1.29 - (35 - r) * .035;
const polar = (r: number, a: number, y: number): P3 => [STAGE[0] - r * Math.sin(a * rad), y, STAGE[1] + r * Math.cos(a * rad)];
/** The top of a row, counted from the water: the upper ones are steeper. */
const seat = (k: number) => DECK + .29 * (k + 1) + .095 * Math.max(0, k - 15), slope = (r: number) => seat((r - FIRST) / TREAD - .5);
const CUTS = [-16.7, -14.6, -12.1, -9.4, -7.6, -4.25, -.9, 1.1, 3.2, 6.3, 9.4, 12.6, 15.2, 17.9, 20.5];
/** Whether there are seats: not where the entrance, the two passages and the openings below the rim are, and few beside the main block. */
function sits(k: number, a: number) {
  if (a > 6.3) return k < 16 && k >= (a > 12.6 ? 0 : 8);
  if (k < 8 || k > 35 || (k < 19 && a > -7.6 && a < -.9)) return false;
  if (k > 15 && k < 20 && (a > 3.2 || (a > -12.1 && a < -9.4))) return false;
  return !(k > 30 && k < 35 && (a > -.9 || (a > -14.6 && a < -9.4)));
}
/** The green G that the rowers painted across nine rows, as a plain letter. */
function letter(u: number, v: number) {
  const out = ((u - .47) / .37) ** 2 + ((v - .5) / .43) ** 2 < 1, hole = ((u - .47) / .2) ** 2 + ((v - .5) / .27) ** 2 < 1;
  return (out && !hole && !(u > .56 && v > .52 && v < .67)) || (u > .52 && u < .88 && v > .33 && v < .52) || (u > .68 && u < .84 && v > .12 && v < .4);
}
function theater() {
  const f = new Faces(), steel = new Faces(), stone: Parts = [], paint: Parts = [], grey = 0xa19b8e, tan = 0xb3a994, dark = 0x7f7b72;
  const arc = (to: Faces, r0: number, r1: number, a0: number, a1: number, y0: number, y1: number, c: number, k = 1) => {
    const n = Math.max(1, Math.round((a1 - a0) / 3.2));
    for (let i = 0; i < n; i++) {
      const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n;
      to.quad(polar(r0, a, y1), polar(r0, b, y1), polar(r1, b, y1), polar(r1, a, y1), c, k * 1.05); to.quad(polar(r0, a, y0), polar(r1, a, y0), polar(r1, b, y0), polar(r0, b, y0), c, k * .8);
      for (const r of [r0, r1]) to.quad(polar(r, a, y0), polar(r, b, y0), polar(r, b, y1), polar(r, a, y1), c, k);
    }
    for (const a of [a0, a1]) to.quad(polar(r0, a, y0), polar(r1, a, y0), polar(r1, a, y1), polar(r0, a, y1), c, k * .95);
  };
  /** A slab that stands along a radius, drawn as distance and height. */
  const fin = (a: number, s: THREE.Shape | P2[], thick: number, c: number) => stone.push(plate(Array.isArray(s) ? shape(s) : s, thick, -thick / 2, c, 5).rotateY(-(a + 90) * rad).translate(STAGE[0], 0, STAGE[1]));
  const cell = (k: number, a: number, b: number, c: number, tone: number, low: number) => {
    const r = FIRST + k * TREAD, y = seat(k);
    f.quad(polar(r, a, low), polar(r, b, low), polar(r, b, y), polar(r, a, y), c, tone * .86); f.quad(polar(r, a, y), polar(r, b, y), polar(r + TREAD, b, y), polar(r + TREAD, a, y), c, tone * 1.08);
  };
  for (let k = 0; k < 36; k++) for (let i = 1; i < CUTS.length; i++) {
    const a = CUTS[i - 1], b = CUTS[i], mid = (a + b) / 2, r = FIRST + k * TREAD; if (!sits(k, mid)) continue;
    const low = sits(k - 1, mid) ? seat(k - 1) : seat(k) - .95;
    if (k > 23 && k < 33 && (i === 5 || i === 6)) {
      if (i === 5) for (let j = 0; j < 46; j++) { const u = (j + .5) / 46, g = letter(u, (k - 23.5) / 9); cell(k, -7.6 + 6.7 * j / 46, -7.6 + 6.7 * (j + 1) / 46, g ? 0x1c7a45 : 0xdedcd2, .84 + .2 * chance(Math.floor(j / 5), k), low); }
    } else for (let j = 0; j < 2; j++) cell(k, a + (b - a) * j / 2, a + (b - a) * (j + 1) / 2, chance(i * 2 + j, k) > .72 ? 0x8d867a : grey, .78 + .3 * chance(k, i * 2 + j), low);
    if (k > 16) { // the stepped underside, seen from the path
      const y = seat(k) - .34, z = seat(k - 1) - .34, q = r + .16;
      f.quad(polar(q, a, y), polar(q, b, y), polar(q + TREAD, b, y), polar(q + TREAD, a, y), 0xc4deec, .8); f.quad(polar(q, a, z), polar(q, b, z), polar(q, b, y), polar(q, a, y), tan, .97);
    }
  }
  // Half steps make the aisles.
  for (const [a, from, to] of [[-8.5, 19, 35], [-10.75, 8, 15], [4.75, 8, 15], [18.1, 0, 15], [2.2, 20, 30], [-13.4, 8, 30]]) for (let k = from + 1; k <= to; k++) {
    const r = FIRST + k * TREAD; if (sits(k - 1, a)) arc(f, r - .36, r, a - 38 / r, a + 38 / r, seat(k - 1), (seat(k - 1) + seat(k)) / 2, dark, .84 + .2 * chance(k, a));
  }
  // The wall in front, the low wing's back, the entrance with its broad steps.
  arc(f, 41.2, 41.42, -16.7, -7.6, -3, DECK + 2, grey, 1.04); arc(f, 41.2, 41.42, -.9, 12.6, -3, DECK + 2, grey, 1.04); arc(f, 47.8, 48.05, 6.3, 20.5, -3, seat(15) + .04, grey);
  arc(f, 41.25, 50.2, -7.6, -.9, -3, DECK + 2, dark);
  for (let i = 0; i < 5; i++) { arc(f, 36.7 + i * .9, 41.3, -8.3, -.2, -3, DECK + .33 * (i + 1) - .03, 0x6f6d4c, .9 + .1 * (i % 2)); arc(f, 36.6 + i * .9, 36.8 + i * .9, -8.35, -.15, DECK + .33 * i + .17, DECK + .33 * (i + 1), 0x9a9282); }
  for (const a of [-7.6, -.9]) fin(a, [[41.25, -1], [41.25, DECK + 2.4], [50.2, slope(50.2) + .05], [50.2, -1]], .22, 0xaaa69b);
  fin(12.6, [[35, -3], [41.4, -3], [41.4, slope(41.4)], [35, DECK + .1]], .2, grey);
  fin(20.5, [[34.95, -3], [48, -3], [48, slope(48)], [34.95, DECK + .12]], .24, grey);
  fin(-16.7, [[41.2, -3], [49.6, -3], [49.6, slope(49.6)], [41.2, DECK + 2]], .24, grey);
  arc(f, 49.4, 49.6, -16.7, -14.7, -3, slope(49.4) - .4, grey);
  // The rim, and the sloping wall at the east end that belongs to it.
  const top = seat(35) + 1.05;
  arc(f, 63.8, 64.12, -16.7, 6.3, seat(35) - .6, top, 0xbab09b, 1.02);
  fin(-16.7, [[41.2, slope(41.2) - .5], [41.2, slope(41.2) + .55], [47.4, slope(47.4) + .8], [64.12, top], [64.12, seat(35) - .8], [47.4, slope(47.4) - .8]], .3, 0xbab09b);
  fin(6.3, [[47.6, slope(47.6) - 1.4], [47.6, slope(47.6) + .05], [64.1, slope(64.1) + .1], [64.1, seat(35) - .9], [54.6, slope(54.6) - 1.4]], .24, tan);
  // Four ribs that lean back over their columns.
  for (const a of [-14.7, -9.2, -.9, 6]) {
    const s = new THREE.Shape(), u = (r: number) => slope(r) - .3, l = (r: number) => slope(r) - 1.4;
    s.moveTo(47.6, u(47.6)); s.lineTo(63.95, u(63.95)); s.lineTo(63.95, u(63.95) - .55); s.quadraticCurveTo(59.6, l(59.6) - .5, 58.75, 4.6); s.lineTo(58.55, -3); s.lineTo(57.45, -3); s.lineTo(57.4, 4.2);
    s.quadraticCurveTo(57.1, l(57) - .3, 54.6, l(54.6)); s.lineTo(47.6, l(47.6));
    fin(a, s, .56, tan);
  }
  // Two passages into the rows, closed with panels.
  for (const [a0, a1] of [[-12.1, -9.4], [3.2, 5.7]]) {
    for (const a of [a0, a1]) fin(a, [[47.6, seat(15) - .2], [47.6, seat(16) + .5], [51, seat(19) + .95], [51, seat(15) - .2]], .16, 0xc4bcae);
    arc(f, 50.95, 51.1, a0, a1, seat(15), seat(19) + .95, 0xcbc0b2); arc(f, 47.8, 51, a0, a1, seat(15) - .3, seat(15), dark, .9);
    steel.rail([polar(47.95, a0 + .15, seat(15)), polar(47.95, a1 - .15, seat(15))], rail);
  }
  /** Corrugated sheet between two upright lines that may depend on the height. */
  const sheet = (line: (y: number, out: number) => [P3, P3], y0: number, y1: number, c = 0xa3acae) => {
    for (let y = y0; y < y1 - .01; y += .23) { const [a, b] = line(y, 0), [d, e] = line(y + .115, .075), [g, h] = line(y + .23, 0); steel.quad(a, b, e, d, c, 1.08); steel.quad(d, e, h, g, c, .74); }
  };
  for (const [a, b] of [[-14.7, -11.95], [-11.95, -9.2], [-9.2, -6.4], [-6.4, -3.6], [-3.6, -.9], [-.9, 2.5], [2.5, 6]]) sheet((y, out) => [polar(57.95 + out, a, y), polar(57.95 + out, b, y)], -1.4, 5.1);
  const under = (y: number) => Math.max(49.5, FIRST + TREAD * ((y + 1.2 - DECK - .29 + 1.425) / .385 + .5));
  for (const [a, s] of [[-14.75, -1], [6.1, 1]]) sheet((y, out) => [polar(under(y), a + s * out, y), polar(57.7, a + s * out, y)], -1.4, 6.6);
  sheet((y, out) => [polar(50.15 - out, -7.5, y), polar(50.15 - out, -1, y)], DECK + 2, seat(18) - .35);
  // The white doors with their lamp, the roller door on the east side, notices at the back.
  const face = (a: number, r: number, g: THREE.BufferGeometry) => { const [x, , z] = polar(r, a, 0); return g.rotateY(-a * rad).translate(x, 0, z); };
  paint.push(lit(face(-4.25, 50, block(2.5, 2.42, .12, 0, DECK + 3.21, 0, 0xb4babb)), GREY), lit(face(-4.25, 49.95, block(2.24, 2.3, .12, 0, DECK + 3.15, 0, 0xdcddd8)), CREAM), face(-4.25, 49.86, block(.05, 2.3, .05, 0, DECK + 3.15, 0, 0x8f9494)),
    lit(face(-4.25, 49.95, block(2.5, .5, .16, 0, DECK + 4.7, 0, 0xc9c8c0)), CREAM), lit(face(-4.25, 49.8, block(1.1, .13, .24, 0, DECK + 4.52, 0, 0xffeecb)), LAMP));
  const [dx, , dz] = polar(54.4, -14.98, 0), door = (g: THREE.BufferGeometry) => g.rotateY((14.98 + 90) * rad).translate(dx, 0, dz);
  paint.push(door(block(3.9, 2.95, .1, 0, 1.47, 0, 0x59595a))); for (let i = 0; i < 14; i++) paint.push(door(block(3.6, .15, .16, 0, .15 + i * .2, 0, i % 2 ? 0x7b776f : 0x868279)));
  paint.push(lit(door(block(.24, .26, .5, 0, 3.75, 0, 0xffdca0)), AMBER), lit(face(2.5, 58.2, block(.24, .22, .3, 0, 3.9, 0, 0xffdca0)), AMBER));
  for (const a of [-3.1, -2.1]) paint.push(face(a, 58.1, block(.95, 1.25, .1, 0, 1.5, 0, 0x3a3835)), lit(face(a, 58.17, block(.8, 1.1, .04, 0, 1.5, 0, 0xc9c7ba)), CREAM));
  paint.push(lit(face(-5.6, 58.08, block(1.05, 2.15, .12, 0, 1.07, 0, 0x6f7a7f)), DIM));
  // The timber deck along the water, with a heavy beam at its edge, the concrete beside it, and pale floating docks in front. The water is 2.38 m below the path behind.
  const timber = new Faces();
  for (let j = 0; j < 14; j++) for (let i = 0; i < 18; i++) {
    const r = BOARDS[0] + j * .21, a = BOARDS[2] + (BOARDS[3] - BOARDS[2]) * i / 18, b = BOARDS[2] + (BOARDS[3] - BOARDS[2]) * (i + 1) / 18, k = .8 + .2 * chance(j, i >> 1) + .1 * chance(i >> 1, 3);
    timber.quad(polar(r, a, plank(r)), polar(r, b, plank(r)), polar(r + .195, b, plank(r + .195)), polar(r + .195, a, plank(r + .195)), 0x7c6d5d, k); timber.quad(polar(r + .195, a, plank(r + .195)), polar(r + .195, b, plank(r + .195)), polar(r + .21, b, plank(r + .21)), polar(r + .21, a, plank(r + .21)), 0x57493c);
  }
  arc(timber, 31.86, BOARDS[0], BOARDS[2], BOARDS[3], -1.72, -1.26, 0x5e4f41); arc(timber, 34.98, 35.03, BOARDS[2], BOARDS[3], -3.4, plank(35), 0x5e4f41); timber.quad(polar(31.86, BOARDS[2], -3.6), polar(35.03, BOARDS[2], -3.6), polar(35.03, BOARDS[2], plank(35)), polar(31.86, BOARDS[2], plank(32)), 0x5e4f41); arc(timber, 32.2, 32.3, BOARDS[2], BOARDS[3], -3.2, -1.7, 0x241f1b); arc(f, 31.95, 35.1, BOARDS[3], 26, -3.4, plank(33.5), grey, 1.04);
  for (let a = BOARDS[2] + 1; a < BOARDS[3]; a += 3.9) timber.tube(polar(32, a, -3.6), polar(32, a, -1.7), .13, 0x4d4034);
  for (const [a, c] of [[-6.6, 0xc5c8c6], [-19.4, 0xbcbfbd]]) for (let i = 0; i < 12; i++) {
    const [x, , z] = polar(30.7, a, 0), b = (g: THREE.BufferGeometry) => g.rotateY(-a * rad).translate(x, 0, z); paint.push(b(block(.53, .34, 1.75, (i - 5.5) * .55, -2.2, 0, i % 2 ? c : 0xced1cf)));
  }
  // Railings.
  const along = (r: number, y: number, a0: number, a1: number) => { const n = Math.ceil((a1 - a0) / 4); return Array.from({ length: n + 1 }, (_, i) => polar(r, a0 + (a1 - a0) * i / n, y)); }, up = (a: number, r0: number, r1: number) => steel.rail([polar(r0, a, slope(r0) + .05), polar(r1, a, slope(r1) + .05)], rail);
  steel.rail(along(41.3, DECK + 2, -16.6, -7.7), rail); steel.rail(along(41.3, DECK + 2, -.8, 12.5), rail); steel.rail(along(47.9, seat(15), 6.5, 20.4), rail); steel.rail(along(50.3, seat(19) - .3, -7.6, -.9), rail);
  up(-7.6, 41.4, 50.2); up(-.9, 41.4, 50.2); up(20.4, 35.4, 47.9); up(6.2, 47.9, 63.6);
  for (const [a, b] of [[-14.5, -9.5], [-.8, 6.1]]) { steel.rail(along(59.75, seat(30), a, b), rail); up(a, 59.8, 63); up(b, 59.8, 63); }
  // Lamps along the trail behind, bins and the board with the map of the park.
  for (const [x, z, a] of [[20.4, 15.9, .5], [-12.6, 13.2, .3], [-28.6, 6.6, .9]]) {
    paint.push(dye(rod(.1, .065, 6.1, x, -1, z, 7), 0xa79c86), dye(box(.95, .17, .34).rotateY(-a).translate(x - Math.sin(a) * .3, 5.1, z + Math.cos(a) * .3), 0x4b4d4d), lit(dye(box(.7, .04, .24).rotateY(-a).translate(x - Math.sin(a) * .3, 5, z + Math.cos(a) * .3), 0xfff0cf), LAMP));
  }
  for (const x of [17.4, 18.1]) paint.push(dye(rod(.27, .31, .95, x, 0, 15.6 - (x - 17.4) * .3, 10), 0x3b4546), dye(rod(.33, .3, .16, x, .95, 15.6 - (x - 17.4) * .3, 10), 0x2c3334));
  for (const s of sides) paint.push(block(.1, 2.6, .1, -16.6 + s * .75, .3, 14.6, 0x6b5a47)); paint.push(block(1.5, 1.1, .08, -16.6, 1.5, 14.6, 0xc9b28a), block(1.3, .9, .1, -16.6, 1.5, 14.6, 0x7f9f86), block(1.9, .1, .5, -16.6, 2.15, 14.6, 0x5a4c3e));
  // The game's light from the ground is brown. What looks down gets a colder colour against it, like the steps under the seats.
  const bare = f.part(), looks = bare.attributes.normal, tint = bare.attributes.color; for (let i = 0; i < tint.count; i++) if (looks.getY(i) < -.4) tint.setXYZ(i, tint.getX(i) * 1.15, tint.getY(i) * 1.8, tint.getZ(i) * 2.9);
  const o = group(made([bare, ...stone], 'concrete'), painted([lit(steel.part(), DIM), timber.part(), ...paint])); for (const m of o.children) m.layers.enable(FLOOR); // no grass grows through the deck
  return o;
}

/** A racing shell along z, its bow at -z. */
function hull(f: Faces, long: number, beam: number, deep: number, skin: number, x = 0, y = 0, z = 0, inside = 0x4a4038) {
  const n = 14, m = 6, at = (i: number, j: number): P3 => { const t = i / n * 2 - 1, w = Math.max(.02, (1 - Math.abs(t) ** 2.3) ** .75), a = pi * j / m; return [x + beam / 2 * w * Math.cos(a), y - deep * w ** .6 * Math.sin(a) + .05 * t * t, z + t * long / 2]; };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) f.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), skin, j === 0 || j === m - 1 ? 1 : .8);
    f.quad(at(i, 0), at(i + 1, 0), at(i + 1, m), at(i, m), i > 2 && i < n - 3 ? inside : 0xe9e8e0);
  }
}

// ---- The boathouse of 2024 and the old white shellhouse north of it. Boats below behind three glazed doors, a community room with a deck above, and a glazed lobby set back at the north corner.
// Its front looks at the pier. The ground rises towards the trail, so only half of the lower storey shows there. Roof and outline as on the map, the rest from the drawings.
/** A side of a building: the axis it runs along, the side it looks to, and where it stands. */
interface Side { along: 'x' | 'z'; s: number; at: number }
/** The floor of the upper storey, and the underside of the roof, which comes down towards the trail. */
const UP = 4.2, eaves = (z: number) => 8.6 - (z + 8.1) * .047;
const LOBBY: P2[] = [[-13.5, -4.65], [-7.8, -4.65], [-7.8, 7.2], [-13.5, 7.2]], HOUSE: P2[] = [[-7.8, -7.1], [13.2, -7.1], [13.2, 11.1], [-7.8, 11.1]];

function boathouse() {
  const p: Parts = [], glass: Parts = [], f = new Faces(), concrete = 0xaeaaa1, clad = 0x827d6f, frame = 0x3f4243, fascia = 0x4a4c4c, cedar = 0xa3835c;
  /** A piece on a side, from a to b along it and from y0 to y1, `deep` thick, its face `out` metres in front of the wall. */
  const on = (w: Side, a: number, b: number, y0: number, y1: number, out: number, deep: number, c: number) => {
    const m = w.at + w.s * (out - deep / 2); return w.along === 'x' ? block(b - a, y1 - y0, deep, (a + b) / 2, (y0 + y1) / 2, m, c) : block(deep, y1 - y0, b - a, m, (y0 + y1) / 2, (a + b) / 2, c);
  };
  const spot = (w: Side, a: number, y: number, out: number): P3 => w.along === 'x' ? [a, y, w.at + w.s * out] : [w.at + w.s * out, y, a];
  /** Glass in dark frames. up and across: where bars stand and lie between the edges. */
  const bars = (w: Side, a: number, b: number, y0: number, y1: number, up: number[] = [], across: number[] = []) => {
    for (const x of [a, ...up, b]) p.push(on(w, x - .035, x + .035, y0, y1, .1, .08, frame)); for (const y of [y0, ...across, y1]) p.push(on(w, a, b, y - .035, y + .035, .1, .08, frame));
  };
  const pane: typeof bars = (w, a, b, y0, y1, up, across) => { glass.push(on(w, a, b, y0, y1, .03, .03, 0xa9babb)); bars(w, a, b, y0, y1, up, across); };
  /** Metal siding with upright seams, its top hidden in the roof. */
  const siding = (w: Side, a: number, b: number, y0 = UP) => {
    const n = Math.ceil((b - a) / 3); for (let i = 0; i < n; i++) { const u = a + (b - a) * i / n, v = a + (b - a) * (i + 1) / n; p.push(lit(on(w, u, v, y0, eaves(w.along === 'x' ? w.at : (u + v) / 2) + .1, .16, .16, clad), DIM)); }
    const m = Math.max(1, Math.round((b - a) / .3)); for (let i = 0; i <= m; i++) { const u = a + (b - a) * i / m; const y1 = eaves(w.along === 'x' ? w.at : u); for (const s of sides) f.quad(spot(w, u + s * .022, y0, .15), spot(w, u, y0, .19), spot(w, u, y1, .19), spot(w, u + s * .022, y1, .15), 0x68645a); }
  };
  /** A side view (z, y) drawn out along x. */
  const across = (line: P2[], x0: number, x1: number, c: number) => plate(shape(line.map(([z, y]) => [-z, y])), x1 - x0, 0, c).rotateY(pi / 2).translate(x0, 0, 0);
  const slab = (x0: number, x1: number, z0: number, z1: number, up: number, thick: number, c: number) => p.push(across([[z0, eaves(z0) + up], [z1, eaves(z1) + up], [z1, eaves(z1) + up + thick], [z0, eaves(z0) + up + thick]], x0, x1, c));
  const L: Side = { along: 'x', s: -1, at: -7.1 }, T: Side = { along: 'x', s: 1, at: 11.1 }, S: Side = { along: 'z', s: 1, at: 13.2 }, M: Side = { along: 'z', s: -1, at: -7.8 }, E: Side = { along: 'x', s: -1, at: -4.65 }, N: Side = { along: 'z', s: -1, at: -13.5 }, R: Side = { along: 'x', s: 1, at: 7.2 };
  // The lower storey of concrete, with rooms for the boats behind the three doors.
  const bays: P2[] = [[-5.45, -2.45], [1.18, 4.18], [7.82, 10.82]], deep = 1.75, cast = (g: THREE.BufferGeometry) => { p.push(lit(g, DIM)); };
  cast(prism([[-7.8, -7.1 + deep], [13.2, -7.1 + deep], [13.2, 11.1], [-7.8, 11.1]], -3, UP, concrete)); cast(prism(LOBBY, -3, UP, concrete)); cast(on(L, -7.8, 13.2, 3.34, UP, 0, deep, concrete));
  let from = -7.8; for (const [a, b] of [...bays, [13.2, 0]]) { cast(on(L, from, a, -3, 3.34, 0, deep, concrete)); from = b; }
  p.push(across([[-7.1, UP], [11.1, UP], [11.1, eaves(11.1) + .1], [-7.1, eaves(-7.1) + .1]], -7.8, 13.2, fascia), across([[-4.65, UP], [7.2, UP], [7.2, eaves(7.2) + .1], [-4.65, eaves(-4.65) + .1]], -13.5, -7.8, fascia));
  for (const [a, b] of bays) {
    p.push(on(L, a, b, -.4, .13, .02, deep, 0x8d8b84), lit(on(L, a, b, .13, 3.34, .05 - deep, .04, 0x5b5c57), ROOM));
    // Bows on their racks look out at the lake.
    for (const x of [a + .62, (a + b) / 2, b - .62]) for (let j = 0; j < 5; j++) {
      const c = [0xe9e6dc, 0xd9b33c, 0x2b6f9c, 0xe9e6dc, 0xb23a2e, 0x1f6a45, 0xe5e2d8, 0xd8702c][Math.floor(chance(x, j) * 8)];
      p.push(dye(new THREE.CylinderGeometry(.03, .23, 1.35, 7).rotateX(-pi / 2).scale(1, .62, 1).translate(x, .62 + j * .56, L.at + deep - .72), c), block(.8, .04, .06, x, .45 + j * .56, L.at + deep - .3, 0x83898a));
    }
    bars(L, a, b, .13, 3.34, [a + 1, b - 1], [.75, 1.27, 1.79, 2.31, 2.83]);
  }
  for (const a of [-1.1, 5.55]) pane(L, a, a + .92, .05, 2.36, [], [1.05]);
  // Marks of the moulds on the concrete.
  for (const w of [L, S, T, N, R]) { const [a, b] = w === N ? [1.95, 7.2] : w === S ? [-7.1, 11.1] : w === R ? [-13.5, -7.8] : [-7.8, 13.2]; for (const y of [1.2, 2.5]) if (w !== L) p.push(on(w, a, b, y - .008, y + .008, .008, .03, 0x8f8b83)); for (let x = a + 2.4; x < b - .5; x += 2.4) if (w !== L || !bays.some(([u, v]) => x > u - .1 && x < v + .1)) p.push(on(w, x - .008, x + .008, 0, UP, .008, .03, 0x8f8b83)); }
  // The community room behind the deck.
  for (const [a, b] of bays) { const w = b - a; pane(L, a, b, UP + .34, 8.05, [a + w * .38, a + w * .76], [7]); p.push(on(L, a, b, 6.94, 7.06, .14, .12, frame)); }
  for (const [a, b] of [[-1.83, -.66], [-.03, .55], [4.77, 5.35], [6, 7.2]]) pane(L, a, b, UP + .34, 8.05, [], [7, 5.2]);
  for (const [a, b] of [[-7.8, -5.45], [-2.45, -1.83], [-.66, -.03], [.55, 1.18], [4.18, 4.77], [5.35, 6], [7.2, 7.82], [10.82, 13.2]]) siding(L, a, b);
  p.push(block(16.3, .3, 1.5, 2.68, UP + .15, -7.85, fascia), block(16.2, .04, 1.4, 2.68, UP + .32, -7.85, 0x8a8478)); for (const x of row(7, 15)) p.push(block(.12, .22, 1.4, 2.68 + x, UP - .1, -7.8, frame));
  f.rail([[-5.42, UP + .3, -7.15], [-5.42, UP + .3, -8.52], [10.78, UP + .3, -8.52], [10.78, UP + .3, -7.15]], 0x4b4e4f, 9, 1.08); p.push(block(16.3, .05, .1, 2.68, UP + 1.42, -8.52, 0x8a6c4b));
  // The lobby: glass over both storeys between strips of siding, the doors under a wide pane.
  pane(E, -10.2, -7.85, .05, 2.38, [-9.02]); pane(E, -10.2, -7.85, 2.75, UP - .06); p.push(on(E, -8.98, -8.94, .9, 1.3, .2, .05, 0xb9bcbb), on(E, -9.1, -9.06, .9, 1.3, .2, .05, 0xb9bcbb)); pane(E, -8.38, -7.85, UP + .34, 8, [], [7, 5.2]); pane(E, -10.2, -9.06, UP + .34, 8, [], [7, 5.2]);
  siding(E, -9.06, -8.38); siding(E, -11.5, -10.2, 0); siding(E, -12.7, -12, 0);
  for (const [w, a, b] of [[E, -12, -11.5], [E, -13.5, -12.7], [N, -4.65, -3.8], [N, -3.24, -2.74], [N, -1.69, -.65]] as [Side, number, number][]) { pane(w, a, b, .05, 2.4, []); pane(w, a, b, 2.7, UP - .06); pane(w, a, b, UP + .34, 8, [], [7, 5.2]); }
  for (const [a, b] of [[-3.8, -3.24], [-2.74, -1.69], [-.65, -.1]]) siding(N, a, b, 0);
  pane(N, -.1, 1.92, .05, 2.4, [.9]); pane(N, -.1, 1.92, 2.7, UP - .06); pane(N, -.1, .39, UP + .34, 8, [], [7, 5.2]); pane(N, .92, 1.92, UP + .34, 8, [], [7, 5.2]); siding(N, .39, .92); siding(N, 1.92, 7.2);
  for (const [w, a, b] of [[E, -13.5, -7.85], [N, -4.65, 1.92]] as [Side, number, number][]) p.push(on(w, a, b, UP - .06, UP + .34, .08, .1, frame), on(w, a, b, 2.4, 2.7, .08, .1, frame));
  p.push(sign(2.3, .72, NAME, concrete).rotateY(-pi / 2).translate(-13.52, 3.35, 3.35));
  siding(M, -7.1, -6.85); siding(M, -5.8, -4.65); pane(M, -6.85, -5.8, UP + .34, 8, [], [7, 5.2]); siding(M, 7.2, 11.1); pane(M, 9.4, 10.95, 2.4, 4.1);
  // Towards the trail: long low windows right under the siding.
  siding(T, -7.8, 13.2); for (const [a, b, n] of [[-7.35, -3.9, 3], [-.3, 6.1, 6], [9.7, 13.05, 3]]) pane(T, a, b, 2.45, 4.12, row(n + 1, b - a).slice(1, -1).map((x) => x + (a + b) / 2));
  siding(R, -13.5, -11.2); siding(R, -10.6, -9.4); siding(R, -8.2, -7.8); pane(R, -11.2, -10.6, UP + .34, 7.9, [], [5.2]); pane(R, -9.4, -8.2, UP + .34, 7.9, [], [5.2]); pane(R, -11.2, -8.2, 2.9, 4.12, [-10.6, -9.4]);
  for (const x of [-3.35, 9.1]) p.push(on(T, x - .06, x + .06, -1, 7.7, .32, .12, fascia)); p.push(on(R, -13, -12.88, -1, 7.8, .32, .12, fascia));
  // The south side with the way out of the hall, and its stairs down to the lake.
  siding(S, -7.1, -.1); siding(S, 1.94, 2.45); siding(S, 3, 3.5); siding(S, 4.5, 11.1);
  pane(S, 3.5, 4.5, UP + .34, 7.9, [], [7, 5.2]); pane(S, 2.45, 3, UP + .34, 7.9, [], [7, 5.2]); pane(S, -.1, .9, UP + .34, 7.9, [], [7, 5.2]); pane(S, .9, 1.94, UP + .34, 7.9, [], [6.75]); pane(S, 9.5, 10.95, 2.4, 4.1);
  const land = UP + .3, n = 24, tread = .27, rise = land / (n + 1), X: P2 = [13.42, 14.75];
  p.push(block(1.5, .2, 2.7, 14.05, land - .1, .85, fascia)); const start = -.5;
  /** Height and place of a step, counted from above, with a rest in the middle. */
  const step = (i: number): P2 => [start - i * tread - (i >= 12 ? .75 : 0), land - (i + 1) * rise];
  for (let i = 0; i < n; i++) { const [z, y] = step(i), long = i === 11 ? tread + .75 : tread; f.quad([X[0], y, z], [X[1], y, z], [X[1], y, z - long], [X[0], y, z - long], 0x5d5f5e, i % 2 ? 1 : .92); f.quad([X[0], y + rise, z], [X[1], y + rise, z], [X[1], y, z], [X[0], y, z], 0x4a4c4c); }
  const a = step(11), b = step(12), end = step(n - 1), bend: P2[] = [[start, land], [a[0] - tread, a[1]], [b[0], a[1]], [end[0] - tread, end[1]]];
  for (const x of X) { for (let i = 1; i < 4; i++) f.quad([x, bend[i - 1][1] + .1, bend[i - 1][0]], [x, bend[i][1] + .1, bend[i][0]], [x, bend[i][1] - .32, bend[i][0]], [x, bend[i - 1][1] - .32, bend[i - 1][0]], fascia); }
  f.rail([[X[0] + .05, land, 2.15], [X[1], land, 2.15], [X[1], land, start], ...bend.slice(1).map(([z, y]): P3 => [X[1], y + .05, z])], 0x4b4e4f, 8); f.rail(bend.map(([z, y]): P3 => [X[0], y + .05, z]), 0x4b4e4f, 2);
  for (const [z, y] of [[2, land], [bend[1][0] - .1, bend[1][1]], [bend[2][0] + .1, bend[1][1]]]) p.push(block(.12, y + 1, .12, X[1], (y - 1) / 2 - .1, z, frame));
  // The roof, dark at its edge, pale above and of wood below, a second lower one over the lobby, and the air plant.
  slab(-8.7, 14.2, -8.1, 12.1, 0, .34, fascia); slab(-14.4, -8.7, -8.1, 8.5, 0, .34, fascia); slab(-8.6, 14.1, -8, 12, .32, .05, 0xa9adab); slab(-14.3, -8.6, -8, 8.4, .32, .05, 0xa9adab); slab(-8.6, 14.1, -8, 12, -.04, .05, cedar); slab(-14.3, -8.6, -8, 8.4, -.04, .05, cedar);
  slab(-14.1, -7.85, -6.3, -3.5, -.52, .5, fascia); slab(-14.1, -12.9, -3.5, 2.4, -.52, .5, fascia); slab(-14.05, -7.9, -6.25, -3.5, -.55, .04, cedar); slab(-14.05, -12.95, -3.5, 2.35, -.55, .04, cedar);
  p.push(block(1.5, 1.6, 1.2, -2.7, 9.1, 2.4, 0x868988)); for (let i = 0; i < 7; i++) p.push(block(.9, 1, 1.5, -.25 + i * 1.34, 8.9, 2.4, 0x7a7d7c));
  for (const x of [-3.95, 2.68, 9.32]) p.push(lit(block(.9, .07, .14, x, UP - .06, -7.5, 0xffe4b4), LAMP)); for (const [x, z] of [[-9, -5.4], [-12, -5.4], [-13.5, -1]]) p.push(lit(block(.3, .05, .3, x, eaves(z) - .57, z, 0xffe4b4), LAMP)); p.push(lit(block(.16, .16, .3, 13.45, 7.2, 1.4, 0xffdca0), LAMP));
  // The shellhouse, with white boards, the blue lattice on its roof and a rack of kayaks at its side.
  const old: Parts = [], g = new Faces(), white = 0xdfe2df, blue = 0x5e88ba;
  const shed = (x0: number, x1: number, z0: number, z1: number, h: number) => {
    old.push(lit(block(x1 - x0, h + 2.5, z1 - z0, (x0 + x1) / 2, h / 2 - 1.25, (z0 + z1) / 2, white), DIM), block(x1 - x0 + .5, .22, z1 - z0 + .5, (x0 + x1) / 2, h + .08, (z0 + z1) / 2, 0x8e9294));
    for (let y = .1; y < h - .1; y += .24) { const a = .015; for (const [q, r] of [[[x0 - a, z0 - a], [x1 + a, z0 - a]], [[x1 + a, z0 - a], [x1 + a, z1 + a]], [[x1 + a, z1 + a], [x0 - a, z1 + a]], [[x0 - a, z1 + a], [x0 - a, z0 - a]]]) g.quad([q[0], y, q[1]], [r[0], y, r[1]], [r[0], y + .05, r[1]], [q[0], y + .05, q[1]], 0xa9afae); }
  };
  shed(-10.2, -4.3, -13.9, -1, 2.85); shed(-10.2, -4.3, -1, 5.1, 3.75); shed(-4.3, 11.9, -8, 4, 3.75); shed(-5.6, 9, 4, 11.4, 3.1);
  const lattice = (a: P2, b: P2) => {
    const y = 3.95, l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 1.15), q = (i: number, h: number): P3 => [a[0] + (b[0] - a[0]) * i / n, h, a[1] + (b[1] - a[1]) * i / n];
    for (const h of [y, y + .95]) g.tube(q(0, h), q(n, h), .055, blue);
    for (let i = 0; i < n; i++) { g.tube(q(i, i % 2 ? y : y + .95), q(i + 1, i % 2 ? y + .95 : y), .035, blue); g.tube(q(i, y), q(i, y + .95), .035, blue); }
    old.push(dye(box(l, .13, .05).rotateY(Math.atan2(a[1] - b[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, 3.45, (a[1] + b[1]) / 2), 0xa1482f));
  };
  const ring: P2[] = [[-10.25, -1.05], [-4.35, -1.05], [-4.35, -8.05], [11.95, -8.05], [11.95, 4.05], [-4.35, 4.05], [-4.35, 5.15], [-10.25, 5.15]]; ring.forEach((a, i) => lattice(a, ring[(i + 1) % ring.length]));
  for (const z of [.55, 3.6]) { old.push(lit(block(.1, 2.7, 2.7, -10.24, 1.3, z, 0xeceeea), DIM)); for (let j = 1; j < 6; j++) old.push(block(.12, .03, 2.7, -10.25, j * .45, z, 0xa9afae)); }
  old.push(lit(block(.1, 2.1, .95, -10.24, 1.05, -2, 0xf1f2ee), DIM), block(.12, .1, .1, -10.27, 1, -1.7, 0x555b5d), block(.1, .6, .6, -10.24, 1.7, -5.5, 0x4f6fb5));
  for (const x of [-1, 3.6, 8.2]) { old.push(lit(block(3.6, 2.9, .1, x, 1.4, -8.05, 0xeceeea), DIM)); for (let j = 1; j < 6; j++) old.push(block(3.6, .03, .12, x, j * .48, -8.06, 0xa9afae)); old.push(lit(block(.4, .14, .3, x, 3.15, -8.2, 0xffe4b4), LAMP)); }
  for (const z of [-6, 0]) old.push(lit(block(.3, .14, .3, -10.4, 3, z, 0xffe4b4), LAMP));
  for (const z of [-6.4, -3.4, -.4]) { old.push(block(.08, 3.4, .08, 12.05, 1, z, 0x55606a)); for (let j = 0; j < 3; j++) old.push(block(.85, .06, .06, 12.42, .62 + j * .8, z, 0x55606a)); }
  for (let i = 0; i < 6; i++) hull(g, 3.9, .62, .3, [0xc8472f, 0x2f6fa8, 0xe0b23a, 0x3f8f5d, 0xd8702c, 0xe5e2d8][i], 12.45, .97 + (i % 3) * .8, i < 3 ? -5 : -1.2, 0x24282a);
  p.push(...[...old, g.part()].map((q) => { const glow = q.userData.glow, r = q.rotateY(-15.6 * rad).translate(-36.8, 0, -21); r.userData.glow = glow; return r; }));
  // Two shells on slings on the pier, at the height of the hands. The pier lies .65 m lower than the floor of the house.
  for (const [z, long, c] of [[-21.4, 12.6, 0xe6e3d6], [-23.3, 9.8, 0xd8ae35]]) {
    const h = new Faces(), y = .3; hull(h, long, .5, .26, c); p.push(h.part().rotateY(pi / 2).translate(0, y, z));
    for (const x of [-3, 3]) for (const s of sides) { f.tube([x - .28, -.75, z + s * .4], [x + .28, y - .05, z + s * .3], .025, 0x7d8a92); f.tube([x + .28, -.75, z + s * .4], [x - .28, y - .05, z + s * .3], .025, 0x7d8a92); }
    for (const x of row(4, 6)) for (const s of sides) f.tube([x, y, z + s * .24], [x + .15, y + .12, z + s * .82], .016, 0xb9bfc0);
  }
  return group(painted([...p, f.part()]), made(glass, 'glass'));
}

// ---- The wading pool at the north end: a shallow basin with a winding edge.
const POOL: P2[] = [[-35, 10.2], [-34.6, 12.9], [-33.6, 14.6], [-31.6, 15.1], [-29.2, 12.3], [-26.4, 10.8], [-23, 9.7], [-19.8, 9.1], [-15.6, 10.1], [-11.8, 10.7], [-9.5, 10.9], [-7.4, 10.6], [-5.3, 9.8], [-3.7, 8.4], [-2.7, 6.7], [-1.5, 4.3], [-.1, 2.6], [1.7, 2.7], [3.4, 3.9], [4.8, 5.4], [6.1, 7], [8.2, 8.5], [10.1, 9.1], [15.8, 10.4], [19.1, 10.6], [22.3, 10.3], [24.6, 9], [26.5, 7.3], [28.1, 4.8], [28.8, 2.3], [28.9, -.7], [28.2, -3.1], [26.9, -4.9], [25.2, -6.5], [22.1, -10], [19, -11.7], [17.2, -12.7], [12.9, -12.6], [10.5, -11.8], [7.7, -11.2], [5.7, -11.6], [3.5, -12.7], [1.2, -14.4], [-.9, -14.7], [-4.1, -13.9], [-5.7, -12.3], [-7, -10.7], [-9, -9.1], [-11.4, -6.3], [-13.3, -5.2], [-16.8, -5.6], [-19, -5.1], [-21.8, -4], [-26.1, -2.1], [-29.7, .7], [-33, 4.6], [-34.6, 7.4]];
/** The edge moved outwards by d metres, or inwards. Where it bends back on itself there is less room for all the lines, so they lie closer together and do not cross. */
const wider = (d: number): P2[] => POOL.map((p, i) => {
  const n = POOL.length, a = POOL[(i + n - 2) % n], b = POOL[(i + 2) % n], x = b[0] - a[0], z = b[1] - a[1], s = d < 0 ? -1 : 1, l = Math.hypot(x, z) * s, u = -z / l, v = x / l, all = d < 0 ? 3 : 5, kerb = d < 0 ? 0 : .42;
  let room = all; POOL.forEach((q, j) => { const e = Math.abs(i - j), g = q[0] - p[0], h = q[1] - p[1], far = Math.hypot(g, h); if (Math.min(e, n - e) > 3 && g * u + h * v > far * .5) room = Math.min(room, Math.max(.9, far * .42)); });
  const m = Math.abs(d), o = m <= kerb ? m : kerb + (m - kerb) * (room - kerb) / (all - kerb); return [p[0] + u * o, p[1] + v * o];
});
/** The paving and the kerb from outside in: how far from the water, and how high above it. fit() brings the first four down to the lawn. */
const PAVED: P2[] = [[5, -.9], [4.6, -.5], [3, -.3], [1.6, -.1], [.42, .02], [.42, .13], [0, .13], [0, -.2]], LINES = PAVED.map(([d]) => wider(d));
/** Sets the heights of the paving: six points for each stone, in the order of Faces.quad. */
function pave(g: THREE.BufferGeometry, high: (r: number, i: number) => number) {
  const p = g.attributes.position, n = POOL.length; let k = 0;
  for (let r = 1; r < PAVED.length; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = high(r - 1, i), b = high(r - 1, j), c = high(r, j), d = high(r, i); for (const y of [a, b, c, a, c, d]) p.setY(k++, y); }
  p.needsUpdate = true; g.computeVertexNormals();
}
function wading() {
  const f = new Faces(), n = POOL.length, at = (p: P2, y = 0): P3 => [p[0], y, p[1]];
  for (let r = 1; r < PAVED.length; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = LINES[r - 1], b = LINES[r]; f.quad(at(a[i]), at(a[j]), at(b[j]), at(b[i]), r > 4 ? 0xc6c2b5 : 0xa8a498, .92 + .12 * chance(i >> 1, r)); }
  const edge = made([f.part()], 'concrete'); edge.name = 'edge'; pave(edge.geometry, (r) => PAVED[r][1]);
  // Painted pale blue, lighter where it is shallow: at the edge only a hand deep.
  const w = new Faces(), rows: P2[] = [[0, 0xa3cdcc], [-.7, 0x8dc0c5], [-1.6, 0x72adb8], [-2.8, 0x5c9dad]], lines = rows.map(([d]) => wider(d)), deep = rows[3][1];
  for (let r = 1; r < 4; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; w.quad(at(lines[r - 1][i], .03), at(lines[r - 1][j], .03), at(lines[r][j], .03), at(lines[r][i], .03), rows[r - 1][1], 1, rows[r][1]); }
  const water = [w.part(), dye(new THREE.ShapeGeometry(shape(lines[3].map(([x, z]) => [x, -z]))).rotateX(-pi / 2).translate(0, .03, 0), deep)];
  // Toy boats that somebody has let go, and lamps around the edge.
  const paint: Parts = [];
  for (const [x, z, a, c] of [[-22, 3, .4, 0xc23b2c], [9, -2, 2.1, 0x2f66a3], [18, 2.5, 3.6, 0xe0aa2f], [-5, -7, 5, 0x2f7d55]]) {
    const h = new Faces(); hull(h, .52, .17, .07, c); h.quad([0, .1, -.16], [0, .1, .2], [.015, .3, .08], [0, .62, -.02], 0xf4f1e6); h.quad([0, .1, -.24], [0, .1, -.19], [0, .5, -.05], [0, .5, -.05], 0xf4f1e6); paint.push(h.part().scale(1.15, 1.15, 1.15).rotateY(a).translate(x, .09, z));
  }
  const out = wider(4.2);
  for (const i of [7, 13, 22, 28, 37, 47, 56]) { const [x, z] = out[i]; paint.push(dye(rod(.09, .06, 5.8, x, -1.6, z, 7), 0x3b4a45), dye(rod(.3, .05, .18, x, 4.36, z, 10), 0x33403b), lit(dye(rod(.13, .2, .3, x, 4.08, z, 10), 0xfff0cf), LAMP)); }
  const o = group(edge, painted([...water, ...paint], .1)); for (const m of o.children) m.layers.enable(FLOOR); // no grass grows through it
  return o;
}

// ---- What moves on the lake, around its middle: eights in training, ducks along the shore, and the benches of the trail.
/** Where the open map has a bench: east, south, and the way to the water. */
const BENCHES: [number, number, number, number][] = [[-124.9, -514.4, 37.5, 5], [-144.9, -562.6, 97.5, 11], [221.2, -559.7, 210, 18], [517.1, -388.3, 127.5, 9], [622.3, -415.6, 217.5, 11], [624.7, -248.6, 270, 27], [284.3, -481, 195, 29], [404.3, -424.8, 195, 14], [661.4, -339.5, 270, 26], [477.2, -391.4, 157.5, 19], [261.6, -503.8, 217.5, 42], [539.1, -405.4, 112.5, 9], [630.5, -281.7, 292.5, 21], [227.1, -490.2, 217.5, 8], [654.6, -358.8, 292.5, 19], [622.9, -239.9, 262.5, 26], [394, -434.4, 187.5, 19], [656.3, -343.9, 255, 22], [443.8, -402.8, 210, 12], [224.4, -497.9, 217.5, 10], [643.5, -395.3, 217.5, 12], [625.7, -259, 270, 26], [249.8, 317.8, 0, 7], [382.7, 86.7, 270, 18], [223.7, 337.4, 270, 4], [230.4, 354.1, 300, 18], [345.3, 231.9, 300, 23], [352.7, 125.7, 240, 8], [213.6, 352.9, 292.5, 3], [-312.5, 739.9, 300, 7], [-67.4, 672.9, 315, 17], [124.8, 498.5, 292.5, 15], [-271.4, 724.9, 315, 17], [-287.9, 728.7, 322.5, 10], [27.7, 595.2, 307.5, 15], [478.7, -45, 307.5, 17], [572.1, -54.1, 0, 11], [500.4, -68.9, 0, 4], [634.9, -191.1, 247.5, 27], [547.1, -66.2, 15, 3], [-304.6, -220.1, 315, 22], [-446.6, -323.8, 165, 32], [-401.5, -270.8, 165, 4], [-233.1, -319.9, 195, 26], [-214.4, -322.6, 112.5, 16], [625.9, -107, 277.5, 14]];
/** Flocks lie off the benches (but not where people swim off the east beach), below the theatre, by the bathhouse steps and by the boathouse. */
const FLOCKS: P2[] = [...BENCHES.filter(([x]) => x !== 622.9).map(([x, z, a, d]): P2 => [x + Math.sin(a * rad) * (d + 8), z - Math.cos(a * rad) * (d + 8)]), [-116, -426], [-117, -447], [-371, 725], [-358, 698], [-335, 714]];
/** The way the crews row, clear of the shore, of Duck Island and of the swimming rafts. */
const COURSE: P2[] = [[-352, 662], [-250, 640], [-80, 570], [80, 440], [215, 270], [300, 110], [370, -30], [455, -140], [520, -245], [480, -330], [340, -370], [190, -440], [90, -610], [-10, -660], [-55, -565], [-40, -440], [-105, -305], [-205, -195], [-230, -60], [-330, 60], [-420, 230], [-420, 430], [-405, 590]];

/** The swimming rafts of the map, each with a long side from its second to its third corner, and the posts around the place to swim off the bathhouse. */
const RAFTS: P2[][] = [[[-94.1, -452.6], [-97, -444.7], [-79.5, -438.2], [-76.5, -446.1]], [[-112.6, -401.2], [-116.6, -390.1], [-99.5, -384], [-95.5, -395.1]], [[552.7, -222.2], [550.6, -230.8], [569, -235.2], [571, -226.6]]];
const POSTS: P2[] = [[-108.7, -470], [-106.7, -455], [-106.1, -439], [-107.7, -424], [-110.7, -410]];
function raft(ring: P2[], turn: number): THREE.BufferGeometry {
  const [a, b, c] = ring, f = new Faces(), long = Math.hypot(c[0] - b[0], c[1] - b[1]) / 2 + .1, wide = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + .1, wood = 0x6a5e51, dark = 0x43382e, steel = 0x7f888b, n = 40, top = .46;
  for (let i = 0; i < n; i++) { const x = -long + i * 2 * long / n, e = x + 2 * long / n - .035, k = .82 + .3 * chance(i, long); f.quad([x, top, -wide], [e, top, -wide], [e, top, wide], [x, top, wide], wood, k); f.quad([e, top, -wide], [e + .035, top, -wide], [e + .035, top, wide], [e, top, wide], dark); }
  for (const s of sides) for (const [y0, y1, col] of [[-.4, .08, 0x5d6138], [.08, .27, 0x54463a], [.27, top + .02, 0x6b5a49]]) { f.quad([-long, y0, s * wide], [long, y0, s * wide], [long, y1, s * wide], [-long, y1, s * wide], col); f.quad([s * long, y0, -wide], [s * long, y0, wide], [s * long, y1, wide], [s * long, y1, -wide], col); }
  // Ladders: two hoops of pipe over the edge, down into the water.
  const ladder = (x: number, z: number, u: number, v: number) => {
    for (const s of [-.24, .24]) f.wire(([[-.75, top], [-.7, top + .5], [-.45, top + .75], [-.1, top + .72], [.14, top + .4], [.16, -.6]] as P2[]).map(([d, y]): P3 => [x + u * d + v * s, y, z + v * d + u * s]), .026, 0xb4babb);
    for (const y of [.1, -.2]) f.tube([x + u * .16 - v * .24, y, z + v * .16 - u * .24], [x + u * .16 + v * .24, y, z + v * .16 + u * .24], .03, 0xb4babb);
  };
  for (const s of sides) { ladder(-long * .55, s * wide, 0, s); ladder(long * .4, s * wide, 0, s); } ladder(-long, wide * .1, -1, 0);
  // A low board over the side with rails, and a stand for the high one.
  const at = (x: number, y: number, z: number): P3 => [x, top + y, z];
  for (const s of [-.35, .35]) {
    f.wire([at(-1.5 + s, 0, -wide + 4.4), at(-1.5 + s, 1.75, -wide + 4.3), at(-1.5 + s, 1.7, -wide + 1.2), at(-1.5 + s, 1.2, -wide + .9), at(-1.5 + s, .62, -wide + 1.4)], .028, steel); f.tube(at(-1.5 + s, 1.15, -wide + 4.34), at(-1.5 + s, 1.15, -wide + 1), .022, steel);
    for (const z of [1.5, 2.4, 3.3]) f.tube(at(-1.5 + s, 0, -wide + z + .2), at(-1.5 + s, 1.7, -wide + z), .024, steel);
  }
  f.quad(at(-1.75, .64, -wide - 1.1), at(-1.25, .64, -wide - 1.1), at(-1.25, .6, -wide + 3.6), at(-1.75, .6, -wide + 3.6), 0xc9ccc6);
  const X = long * .5;
  for (const s of sides) for (const e of sides) f.tube(at(X + s * .62, 0, e * .9 - .6), at(X + s * .42, 2.95, e * .55 - .6), .04, steel);
  for (const s of sides) { f.wire([at(X + s * .42, 2.95, -.05), at(X + s * .42, 3.75, -.05), at(X + s * .42, 3.7, -2.1), at(X + s * .42, 2, -2.1)], .028, steel); f.tube(at(X + s * .5, .9, .1), at(X + s * .5, 1.9, -1.4), .024, steel); f.tube(at(X + s * .46, 1.7, -1.35), at(X + s * .43, 2.8, .05), .024, steel); f.tube(at(X + s * .24, 0, .75), at(X + s * .24, 3.1, .05), .026, steel); }
  for (let i = 1; i < 9; i++) f.tube(at(X - .24, i * .34, .75 - i * .08), at(X + .24, i * .34, .75 - i * .08), .02, steel);
  f.quad(at(X - .42, 2.97, -1.3), at(X + .42, 2.97, -1.3), at(X + .42, 2.97, 0), at(X - .42, 2.97, 0), 0x6b6f6e); f.quad(at(X - .25, 3.02, -4.3), at(X + .25, 3.02, -4.3), at(X + .25, 3, -.1), at(X - .25, 3, -.1), 0xc9ccc6);
  const m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
  return f.part().rotateY(-Math.atan2(c[1] - b[1], c[0] - b[0]) + turn).translate(m[0], 0, m[1]);
}

function bench() {
  const p: Parts = [], wood = 0x8a6a45, iron = 0x3a4540;
  for (let i = 0; i < 4; i++) p.push(block(1.9, .045, .11, 0, .45, -.22 + i * .13, i % 2 ? wood : 0x7c5e3c));
  for (let i = 0; i < 3; i++) p.push(block(1.9, .11, .04, 0, .58 + i * .14, .24 + i * .035, i % 2 ? wood : 0x7c5e3c));
  for (const x of [-.75, .75]) p.push(block(.07, .44, .5, x, .2, 0, iron), block(.07, .52, .06, x, .68, .3, iron), block(.09, .5, .56, x, -.2, 0, 0x99968c));
  return join(p);
}
/** A drake and a duck, side by side. */
function pair() {
  const p: Parts = [];
  for (const [x, z, male] of [[0, 0, 1], [.62, .5, 0]]) {
    const at = (g: THREE.BufferGeometry) => { p.push(g.translate(x, 0, z)); }, brown = 0x7d6243;
    at(oval(0, .07, .02, .125, .115, .24, male ? 0xa9a79f : brown, 8)); at(oval(0, .09, -.12, .1, .1, .12, male ? 0x54301f : 0x8c7050, 6)); at(oval(0, .12, .23, .06, .035, .11, male ? 0x1b1c1e : 0x5d4a34, 5));
    if (male) at(block(.09, .03, .09, 0, .2, -.165, 0xf0eee6));
    at(dye(rod(.045, .04, .14, 0, .13, -.17, 6), male ? 0x1d5a3b : 0x8c7050)); at(oval(0, .3, -.19, .055, .06, .072, male ? 0x1d6b43 : 0x84684a, 6)); at(block(.05, .02, .09, 0, .285, -.285, male ? 0xd9b22c : 0xb57a34));
    for (const s of sides) at(oval(s * .1, .1, .05, .04, .07, .19, male ? 0x8d8a82 : 0x6b5238, 5));
  }
  return join(p);
}
function eight() {
  const f = new Faces(), p: Parts = []; hull(f, 17.4, .58, .3, 0xe7e4d9, 0, .2);
  for (let i = 0; i < 8; i++) {
    const z = PLACES[i], s = i % 2 ? 1 : -1;
    for (const d of [-.42, .05, .42]) f.tube([s * .27, .2, z + .35 + d], [s * .8, .33, z + .35], .014, 0xaab0b2);
    for (const t of sides) { f.tube([t * .1, .28, z + .05], [t * .11, .5, z + .42], .055, 0xc79a7b); f.tube([t * .11, .5, z + .42], [t * .1, .2, z + .82], .045, 0xc79a7b); }
  }
  // The one who steers sits in the stern and looks forward.
  p.push(dye(rod(.17, .15, .42, 0, .2, 6.75, 7), 0x1f6a45), oval(0, .76, 6.73, .1, .13, .11, 0xc79a7b, 7), oval(0, .83, 6.72, .115, .06, .13, 0xf0eee6, 7));
  return join([f.part(), ...p]);
}
const PLACES = row(8, 9.6).map((z) => z + .1), PERIOD = 2.35;
function rower() {
  const p: Parts = [dye(rod(.13, .18, .48, 0, 0, 0, 7), 0xe9e7de), dye(rod(.185, .15, .07, 0, .42, 0, 7), 0x1f6a45), oval(0, .7, .02, .095, .125, .11, 0xc79a7b, 7), oval(0, .77, 0, .1, .075, .115, 0x4a3626, 7)], f = new Faces();
  for (const s of sides) { f.tube([s * .19, .43, 0], [s * .17, .3, .28], .045, 0xe9e7de); f.tube([s * .17, .3, .28], [s * .07, .26, .55], .035, 0xc79a7b); }
  return join([...p, f.part()]);
}
/** An oar from its pin outwards along +x. */
function oar() {
  const f = new Faces(); f.tube([-1.1, .06, 0], [2.05, -.02, 0], .021, 0xe9e7de);
  return join([f.part(), block(.55, .24, .025, 2.3, -.03, 0, 0x1f7a49)]);
}
const crew = Array.from({ length: 5 }, () => ({}));
function life() {
  const paint = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: THREE.DoubleSide });
  const seats = new THREE.InstancedMesh(bench(), paint(), BENCHES.length + 6); seats.count = 0; seats.castShadow = seats.receiveShadow = true; seats.frustumCulled = false; seats.name = 'benches';
  const make = (g: THREE.BufferGeometry, n: number) => new Many(g, carried(paint()), n, true, false, undefined, true);
  const all = { hulls: make(eight(), 5), rowers: make(rower(), 40), oars: make(oar(), 40), ducks: make(pair(), 18) };
  const line = new THREE.CatmullRomCurve3(COURSE.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal'), way = line.getSpacedPoints(800);
  const afloat = [...RAFTS.map((r, i) => raft(r, i ? pi : 0)), ...POSTS.flatMap(([x, z]) => [dye(rod(.15, .15, 2.2, x, -.9, z, 10), 0xe6e8e8), dye(rod(.156, .156, .1, x, .95, z, 10), 0x3b63b4), oval(x, 1.3, z, .15, .08, .15, 0xf1f2f0, 10)])], floats = new THREE.Mesh(join(afloat), paint()); floats.castShadow = floats.receiveShadow = true; floats.name = 'afloat';
  const o = group(floats, seats, ...Object.values(all).map((m) => m.mesh)); o.userData.all = all; o.userData.way = way; o.userData.long = line.getLength();
  return o;
}
type All = Record<'hulls' | 'rowers' | 'oars' | 'ducks', Many>;
const flocks = FLOCKS.flatMap(([x, z], i) => [0, 1, 2].map((j) => ({ x, z, r: 2 + j * 2 + chance(i, j), v: (chance(j, i) > .5 ? 1 : -1) * (.05 + .05 * chance(i + 9, j)), a: chance(i, j + 5) * tau })));
function alive(o: THREE.Object3D, time: number, night: number, x: number, z: number, world: World) {
  const { all, way, long } = o.userData as { all: All; way: THREE.Vector3[]; long: number }, at = o.position;
  const water = (u: number, v: number) => (world.tile(u + at.x, v + at.z) && world.wet(u + at.x, v + at.z) ? world.bed(u + at.x, v + at.z) - at.y : null);
  for (const m of Object.values(all)) m.n = 0;
  // By day four crews on their way round, and one waiting beside the pier.
  if (night < .5) for (let b = 0; b < 5; b++) {
    const s = ((time * 4.3 + b * long / 4) % long) / long * 800, i = Math.floor(s), p = way[i], q = way[(i + 1) % 800], r = way[(i + 2) % 800], k = s - i, moored = b === 4;
    const X = moored ? -385.8 : p.x + (q.x - p.x) * k, Z = moored ? 712.5 : p.z + (q.z - p.z) * k, a = Math.atan2(q.x - p.x, p.z - q.z), turn = Math.atan2(r.x - q.x, q.z - r.z) - a, yaw = moored ? .958 : a + Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
    const far = Math.hypot(X - x, Z - z), y = far < 1500 ? water(X, Z) : null; if (y === null) continue;
    const c = Math.cos(yaw), d = Math.sin(yaw), Y = y - .05 + .012 * Math.sin(time * 1.9 + b), n = all.hulls.add(X, Y, Z, yaw); all.hulls.follow(n, crew[b], yaw);
    if (far > 420) continue;
    const t = (time / PERIOD + b * .37) % 1, drive = t < .36, u = drive ? t / .36 : (t - .36) / .64, e = u * u * (3 - 2 * u), back = moored ? .5 : drive ? e : 1 - e; // 0 at the catch, 1 at the finish
    for (let j = 0; j < 8; j++) {
      const side = j % 2 ? 1 : -1, place = PLACES[j], sit = place + .28 - .5 * back, angle = .86 - 1.4 * back;
      all.rowers.follow(all.rowers.add(X - d * sit, Y + .28, Z + c * sit, yaw, .42 - .82 * back), crew[b], yaw, 1 + j);
      const px = side * .82, pz = place + .35, w = all.oars.add(X + px * c - pz * d, Y + .36, Z + px * d + pz * c, side > 0 ? yaw - angle : yaw + pi + angle, 0, 1, moored ? -.1 : drive && u > .06 ? -.155 : -.045);
      all.oars.follow(w, crew[b], yaw, 9 + j);
    }
  }
  const near = flocks.filter((p) => Math.abs(p.x - x) < 170 && Math.abs(p.z - z) < 170).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z)).slice(0, 18);
  for (const p of near) {
    const a = p.a + time * p.v, X = p.x + Math.cos(a) * p.r, Z = p.z + Math.sin(a) * p.r * .7, y = water(X, Z); if (y === null) continue;
    const yaw = Math.atan2(-Math.sin(a) * p.v, -Math.cos(a) * .7 * p.v), dip = Math.max(0, Math.sin(time * .31 + p.a * 5) - .93) * 5;
    all.ducks.follow(all.ducks.add(X, y - .02 + .012 * Math.sin(time * 1.6 + p.a * 9), Z, yaw, -dip), p, yaw);
  }
  for (const m of Object.values(all)) m.done();
  return false;
}

// ---- How high things stand: the models take the middle of a few readings of the ground.
type Land = (x: number, z: number) => number | null;
/** Readings around a model at points in its own frame. */
function read(o: THREE.Object3D, land: Land, look: number, points: P2[]) {
  const c = Math.cos(look * rad), s = Math.sin(look * rad);
  return points.map(([u, v]) => land(o.position.x + u * c - v * s, o.position.z + u * s + v * c)).filter((y): y is number => y !== null);
}
const mean = (a: number[]) => a.reduce((p, q) => p + q, 0) / a.length;
const outline = (...p: P2[]): P2[] => p.map(([r, a]) => { const [x, , z] = polar(r, a, 0); return [x, z]; });
const turned = (p: P2[], a: number, x: number, z: number): P2[] => p.map(([u, v]) => [x + u * Math.cos(a * rad) - v * Math.sin(a * rad), z + u * Math.sin(a * rad) + v * Math.cos(a * rad)]);

export const greenLake: Landmark[] = [
  { name: 'Green Lake Bathhouse Theater', lat: 47.682122, lon: -122.339798, look: BATH, clear: 12, build: bathhouse, move: (o, _, n) => evening(o, n),
    body: [[[-8.85, FRONT], [8.85, FRONT], [8.85, -6.33], [22.2, -6.33], [22.2, 6.35], [8.85, 6.35], [8.85, BACK], [-8.85, BACK], [-8.85, 6.35], [-21, 6.35], [-21, -6.33], [-8.85, -6.33]]],
    fit(o, land) {
      const floor = read(o, land, BATH, [[0, -11], [-6, -11], [6, -11]]); if (floor.length) o.position.y = Math.max(...floor) + .02;
      const lake = read(o, land, BATH, [bathed([60, -5]), bathed([70, 0])]), lawn = read(o, land, BATH, [[-16, 7.4], [-8, 8.5], [0, 8.5], [8, 8.5], [16, 7.4]]);
      if (lawn.length) level(o, 'lawn', mean(lawn) - o.position.y);
      const bank = EDGE.map(([x, z], i) => read(o, land, BATH, [[x + INLAND[i][0] * 1.3, z + INLAND[i][1] * 1.3]])[0]); if (!lake.length || bank.includes(undefined!)) return;
      const g = (o.children[1] as THREE.Mesh).geometry, steps = bathing(Math.min(...lake) - o.position.y, bank.map((y) => y + .03 - o.position.y));
      for (const what of ['position', 'normal']) { (g.attributes[what].array as Float32Array).set(steps.attributes[what].array); g.attributes[what].needsUpdate = true; }
    } },
  { name: 'Green Lake Aqua Theater', lat: 47.671511, lon: -122.34264, look: 0, spots: [[1, 0, 9]], build: theater, move: (o, _, n) => evening(o, n, .1),
    body: [outline([41, -16.9], [41, -8.4], [36.5, -8.4], [36.5, -.1], [41, -.1], [41, 12.5], [34.9, 12.5], [34.9, 20.7], [48.2, 20.7], [48.2, 6.6], [58.6, 6.3], [58.6, -4], [58.6, -14.9], [49.7, -14.9], [49.7, -16.9])],
    fit(o, land) { const y = read(o, land, 0, [[-19, 14.8], [3.5, 19.7], [24, 14]]); if (y.length) o.position.y = mean(y); },
    visit(o, _t, _n, _x, _z, world) {
      if (!o.userData.open) { // The rider rolls on the timber, not through it.
        o.userData.open = true;
        world.walkways.push((x, z) => { const u = x - o.position.x - STAGE[0], v = z - o.position.z - STAGE[1], r = Math.hypot(u, v), a = Math.atan2(-u, v) / rad; return r > 31.9 && r < BOARDS[1] && a > BOARDS[2] && a < 26 ? o.position.y + plank(r) : undefined; });
      }
      return false;
    } },
  { name: 'Green Lake Community Boathouse', lat: 47.671698, lon: -122.343176, look: 55.2, spots: [[0, 0, 7], [-36.8, -21, 8]], build: boathouse, move: (o, _, n) => evening(o, n),
    body: [HOUSE, LOBBY, rect(1.5, 9.5, 14.05, -2.6), rect(12.8, 3, 0, -22.3), turned([[-10.2, -13.9], [-4.3, -13.9], [-4.3, -8], [11.9, -8], [11.9, 4], [9, 4], [9, 11.4], [-5.6, 11.4], [-5.6, 5.1], [-10.2, 5.1]], 15.6, -36.8, -21)],
    fit(o, land) { const y = read(o, land, 55.2, [[-9, -10], [0, -10.5], [9, -10]]); if (y.length) o.position.y = mean(y) + .05; } },
  { name: 'Green Lake Wading Pool', lat: 47.68525, lon: -122.337072, look: 0, body: [wider(2.6)], build: wading,
    // The basin is level and the lawn is not: the water lies above the highest ground in it, and the paving comes down to the lawn all around.
    fit(o, land) {
      const under = read(o, land, 0, [...LINES[4], ...wider(-2)]); if (!under.length) return;
      const y = (o.position.y = Math.max(...under) + .03), lawn = LINES.slice(0, 4).map((l) => l.map(([u, v]) => land(o.position.x + u, o.position.z + v))), last = (i: number) => (lawn[1][i] ?? y) - y;
      pave((o.getObjectByName('edge') as THREE.Mesh).geometry, (r, i) => r > 3 ? PAVED[r][1] : r ? Math.max((lawn[r][i] ?? y) - y + .04, last(i) * [0, 1, .62, .2][r]) : last(i) - .4);
    },
    move: (o, _, n) => shine(o, n) },
  { name: 'Green Lake', lat: 47.6783, lon: -122.3376, look: 0, build: life, visit: alive,
    fit(o, land) {
      const [x0, z0] = RAFTS[0][0], lake = land(o.position.x + x0, o.position.z + z0); if (lake !== null) o.getObjectByName('afloat')!.position.y = lake - o.position.y;
      // Six more benches look at the wading pool.
      const pool = [3, 11, 24, 31, 42, 52].map((i): P2 => wider(3.7)[i]).map(([x, z]) => [x + 39.6, z - 772.8, Math.atan2(-x, z) / rad]);
      const seats = o.getObjectByName('benches') as THREE.InstancedMesh, m = new THREE.Matrix4(); seats.count = 0;
      for (const [x, z, a] of [...BENCHES, ...pool]) { const y = land(o.position.x + x, o.position.z + z); if (y !== null) seats.setMatrixAt(seats.count++, m.makeRotationY(-a * rad).setPosition(x, y - o.position.y, z)); }
      seats.instanceMatrix.needsUpdate = true;
    } },
];
