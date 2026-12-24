import * as THREE from 'three';
import type { Landmark } from './index';
import { bar, box, copies, dye, Facade, flood, group, join, lathe, lights, made, ngon, plate, prism, rect, rod, shine, type P2, type P3, type Parts } from './kit';

const pi = Math.PI, tau = 2 * pi, iron = 0x293439, cream = 0xd9cfb9, granite = 0xa9a49b, brass = 0xb68d53;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
const row = (n: number, span: number) => Array.from({ length: n }, (_, i) => span * (i / (n - 1) - 0.5));
const line = (a: P3, b: P3, r: number, c = iron) => dye(bar(a, b, r, r, 6), c);
const oval = (x: number, y: number, z: number, a: number, b: number, d: number, c: number) => dye(new THREE.SphereGeometry(1, 12, 8).scale(a, b, d).translate(x, y, z), c);
const shape = (p: P2[]) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
const arc = (r: number, w: number, y: number, z: number, d: number, c: number) => {
  const a = new THREE.Shape();
  a.absarc(0, y, r + w, 0, pi, false); a.absarc(0, y, r, pi, 0, true);
  return plate(a, d, z, c, 8);
};
function arch(w: number, h: number, r: number, spring: number, z: number, d: number, c: number) {
  const p = shape([[-w / 2, 0], [-r, 0], [-r, spring]]);
  p.absarc(0, spring, r, pi, 0, true); p.lineTo(r, 0); p.lineTo(w / 2, 0); p.lineTo(w / 2, h); p.lineTo(-w / 2, h);
  return plate(p, d, z, c, 9);
}
function letters(label: string, w: number, h: number, x: number, y: number, z: number, colour: string, font = 'Georgia', segments = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.font = 'bold 96px ' + font; ctx.fillStyle = colour; ctx.textAlign = 'center';
  ctx.translate(512, 0); ctx.scale(990 / ctx.measureText(label).width, 1); ctx.fillText(label, 0, 97);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h, segments).rotateY(pi).translate(x, y, z), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
}
function steps(p: Parts, w: number, z: number, n: number, x = 0) {
  for (let i = 0; i < n; i++) p.push(block(w, 2 + 0.16 * (n - i), 0.36, x, -1 + 0.08 * (n - i), z - 0.18 - 0.36 * i, i % 2 ? granite : 0xb3afa4));
}

// One room behind the entire screen of glass. A shop or a greenhouse has no separate lit flats.
function glazing(parts: Parts) {
  const mesh = made(parts, 'glass'), m = mesh.material as THREE.MeshStandardMaterial;
  const compile = m.onBeforeCompile;
  m.customProgramCacheKey = () => 'capitol-display';
  m.onBeforeCompile = (shader, renderer) => {
    compile.call(m, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('step(.62, h21(c)) * uNight', `(
      (.16 + .46 * streak + .21 * big) * smoothstep(-.9, 3.5, vAt.y)
      * (1. - .68 * smoothstep(4., 10., vAt.y)) * (1. - .6 * w.y)
      * (.35 + .65 * smoothstep(.025, .15, dot(tone, vec3(.333))))
    ) * uNight`);
  };
  return mesh;
}

// Sword ferns. Each frond folds along the midrib and droops at the tip.
function fern(x: number, y: number, z: number, scale: number) {
  const p: number[] = [], colours: number[] = [];
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4 + x, l = 0.51 + 0.29 * Math.sin(i * 5.72 + z), h = 0.82 - l * 0.36;
    const c = new THREE.Color([0x557035, 0x496039, 0x3e5528, 0x738442][i % 4]);
    for (const s of [-0.068, 0.068]) {
      for (const [r, v, u] of [[0, -0.05, 0], [l * 0.55, h, 0], [l * 0.55, h - 0.05, s], [l * 0.55, h, 0], [l, 0.95 - l, 0], [l * 0.55, h - 0.05, s]]) {
        p.push(x + scale * (Math.cos(a) * r - Math.sin(a) * u), y + v * scale, z + scale * (Math.sin(a) * r + Math.cos(a) * u));
        colours.push(c.r, c.g, c.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3)); g.computeVertexNormals();
  return g;
}

// The two stairs spiral in parallel around the standpipe. Only the top gallery is open to the sky beyond.
function waterTower() {
  const brick: Parts = [], stone: Parts = [], metal: Parts = [], red = 0x703c30, dark = 0x553329;
  brick.push(dye(rod(9.84, 9.84, 17.1, 0, -2, 0, 96), red));
  stone.push(lathe([[10, -2], [10, 0.6], [9.84, 0.76]], granite, 96));
  for (const y of [4.65, 14.8, 18.98]) stone.push(lathe([[9.79, y - 0.15], [9.99, y - 0.08], [9.99, y + 0.1], [9.79, y + 0.14]], 0xbfb095, 96));
  const bays = Array.from({ length: 16 }, (_, i) => ({ turn: i * pi / 8 }));
  const opening = arch(3.86, 4, 1.08, 2.22, -9.66, 0.54, red).translate(0, 15, 0);
  brick.push(...copies(join([opening, arc(1.08, 0.26, 17.22, -9.74, 0.25, dark)]), bays));
  stone.push(...copies(block(2.5, 0.19, 0.92, 0, 15.16, -9.43, cream), bays));
  const grate: Parts = [];
  for (const x of row(13, 2)) {
    const h = 2.15 + Math.sqrt(1.16 - x * x);
    grate.push(block(0.024, h, 0.035, x, 15.14 + h / 2, -9.34, iron));
  }
  for (const y of [16, 16.95, 17.72]) grate.push(block(2.19, 0.04, 0.05, 0, y, -9.34, iron));
  metal.push(...copies(join(grate), bays));
  for (let i = 0; i < 20; i++) {
    const a = pi * ((i % 10 + 1) / 7 + Math.floor(i / 10)), y = 1.6 + (i % 10) * 1.22;
    const p = shape([[-0.32, 0], [0.32, 0], [0.32, 1.32]]); p.absarc(0, 1.32, 0.32, 0, pi, false);
    metal.push(plate(p, 0.1, -9.86, 0x191916).translate(0, y, 0).rotateY(a));
    brick.push(arc(0.32, 0.21, y + 1.32, -9.94, 0.22, dark).rotateY(a));
    stone.push(block(0.96, 0.15, 0.36, 0, y, -9.87, granite).rotateY(a));
    for (const x of [-0.16, 0, 0.16]) metal.push(block(0.035, 1.55, 0.04, x, y + 0.78, -9.9, 0x55514a).rotateY(a));
  }
  // Short downpipes turn into the cast iron feet.
  for (let i = 0; i < 4; i++) {
    const a = pi / 4 + i * pi / 2;
    metal.push(lathe([[0.24, -1], [0.24, 0.42], [0.19, 0.52], [0.14, 0.53], [0.14, 2.32], [0.21, 2.41], [0.21, 2.57], [0.11, 2.63]], iron, 12).translate(0, 0, -10.04).rotateY(a),
      line([0, 2.56, -10.04], [0, 2.91, -9.74], 0.11).rotateY(a));
  }
  for (const a of [0, pi]) {
    stone.push(plate(shape([[-2.5, 3.51], [2.5, 3.51], [2.5, 4.07], [0, 4.61], [-2.5, 4.07]]), 1.24, -10.82, 0xbdb4a3).rotateY(a));
    for (const [w, y, h] of [[5.2, 3.47, 0.19], [4.46, 3.25, 0.26], [5.08, 4.04, 0.12]]) stone.push(block(w, h, 1.4, 0, y, -10.24, granite).rotateY(a));
    for (const s of [-1, 1]) {
      stone.push(block(1.48, 2.76, 1.48, s * 1.56, -0.62, -10.17, granite).rotateY(a), block(1.61, 0.14, 1.61, s * 1.56, 0.8, -10.17, cream).rotateY(a),
        prism(ngon(0.54, 8, pi / 8, s * 1.4, -10.16), 0.86, 3.2, 0xc6bba7).rotateY(a), block(1.12, 0.25, 1.18, s * 1.4, 3.02, -10.17, cream).rotateY(a));
      metal.push(block(0.84, 0.06, 0.086, 0.45 * s, 1.25, -10.08, 0x696451), block(0.84, 0.06, 0.086, 0.45 * s, 2.54, -10.08, 0x696451));
      metal.push(block(0.9, 4.4, 0.18, 0.455 * s, 0.96, -9.92, 0x252c29).rotateY(a));
      for (const x of row(6, 0.77)) metal.push(block(0.04, 2.62, 0.06, 0.455 * s + x, 1.67, -10.04, 0x50574f).rotateY(a));
    }
    const stair: Parts = []; steps(stair, 1.97, -10, 2);
    stone.push(join(stair).rotateY(a));
  }
  metal.push(lathe([[0, 18.91], [10.67, 19.15], [10.67, 19.45], [0.31, 22.83], [0, 22.86]], 0x454b48, 96), oval(0, 23, 0, 0.27, 0.31, 0.27, 0x7a7962));
  for (let i = 0; i < 80; i++) metal.push(block(0.21, 0.34, 0.68, 0, 18.99, -10.05, 0x554536).rotateY(i * tau / 80), line([0, 19.46, -10.65], [0, 22.89, -0.15], 0.026, 0x494d46).rotateY(i * tau / 80));
  const ferns: Parts = [];
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    const a = (s > 0 ? 0 : pi) + t * 0.31, start = a + (t > 0 ? 0 : -0.93);
    for (let i = 0; i < 14; i++) {
      const r = 10.63 + 0.31 * Math.sin(11 * i);
      ferns.push(fern(0, 0.32, -r, 0.88 + 0.35 * Math.cos(i * 12)).rotateY(a + t * i * 0.066));
    }
    stone.push(lathe([[9.83, 0.35], [11.51, 0.35], [11.51, -2]], 0x655646, 24, start, 0.93));
    stone.push(lathe([[11.3, 0.33], [11.3, 0.47], [11.68, 0.47], [11.68, -2]], 0x888378, 24, start, 0.93));
    for (const end of [start, start + 0.93]) stone.push(block(0.19, 2.47, 1.93, 0, -0.765, 10.73, 0x888378).rotateY(end));
  }
  return group(made(ferns, 'grass'), made(brick, 'brick'), made(stone, 'stone'), made(metal, 'copper'), letters('A Q U A   P U R A    ·    M C M V I', 3.9, 0.36, 0, 3.79, -10.84, '#51483d'));
}

const glassPlan: P2[] = [
  [-30.68, -8.7], [-22.9, -8.7], [-22.9, -3.54], [-7.67, -3.54], [-7.67, -4.94], [-2.06, -4.94], [-2.06, -6.95],
  [2.06, -6.95], [2.06, -4.94], [7.67, -4.94], [7.67, -3.54], [22.9, -3.54], [22.9, -8.7], [30.68, -8.7],
  [30.68, 3.74], [7.67, 3.74], [7.67, 4], [10.5, 4], [10.5, 10.55], [-10.5, 10.55], [-10.5, 4], [-7.67, 4], [-7.67, 3.74], [-30.68, 3.74],
];
// Each house has a separate ridge. On the Palm House the rafters curve up to a narrow ventilator.
function conservatory() {
  const frame: Parts = [], glass: Parts = [], base: Parts = [], white = 0xe2e1d6;
  function house(x: number, z: number, w: number, d: number, h: number, cross: boolean) {
    const big = h > 8, a = w / 2, e = big ? 5.4 : 2.65, front = -d / 2;
    const at = (g: THREE.BufferGeometry) => g.rotateY(cross ? pi / 2 : 0).translate(x, 0, z);
    const section: P2[] = big ? [[a, e], [a - 0.16, 6.9], [a - 0.68, 8.25], [a - 1.68, 9.64], [1.15, h], [0, h]] : [[a, e], [a - 0.4, 3.44], [0, h]];
    const profile: P2[] = [[-a, 0.65], [a, 0.65], ...section, ...section.slice(0, -1).reverse().map(([v, y]): P2 => [-v, y])];
    glass.push(at(plate(shape(profile), d, front, 0x63938b)));
    base.push(at(block(w + 0.14, 2.86, d + 0.14, 0, -0.57, 0, 0x98725a)), at(block(w + 0.23, 0.17, d + 0.23, 0, 0.87, 0, white)));
    frame.push(at(block(0.15, 0.17, d + 0.25, 0, h, 0, white)));
    if (!cross) for (const u of row(13, w - 0.3)) frame.push(at(block(0.063, e - 0.76, 0.07, u, (e + 0.76) / 2, front - 0.06, white)));
    for (const v of row(16, d)) {
      frame.push(at(dye(rod(0.082, 0.02, 0.42, 0, h + (big ? 1.53 : 0), v, 6), white)));
      if (!big) frame.push(at(line([0, h + 0.23, v], [0, h + 0.23, Math.min(v + d / 15, d / 2 + 0.04)], 0.028, white)));
    }
    const ribs: Parts = [];
    for (const s of [-1, 1]) {
      for (const [i, [u, y]] of section.entries()) {
        const [v, t] = section[i - 1] ?? [u, 0.94];
        ribs.push(line([s * v, t, 0], [s * u, y, 0], i === 0 ? 0.061 : 0.049, white));
        if (u) frame.push(at(block(0.12, 0.11, d + 0.14, u * s, y, 0, white)));
        if (i > 0 && y - t > 1) frame.push(at(block(0.061, 0.063, d + 0.08, (u + v) * s / 2, (y + t) / 2, 0, white)));
      }
      for (const y of big ? [2.5, 4.25] : [2.18]) frame.push(at(block(0.1, 0.08, d + 0.08, s * a, y, 0, white)));
      for (const u of row(Math.ceil(w / 0.78), w - 0.35)) {
        const i = section.findIndex(([v]) => v <= Math.abs(u)), [v, t] = section[i - 1], [b, r] = section[i];
        const top = t + (r - t) * (v - Math.abs(u)) / (v - b);
        frame.push(at(block(0.075, top - 0.9, 0.102, u, (top + 0.9) / 2, s * d / 2, white)));
      }
      for (const y of big ? [2.5, 4.25, 5.4, 6.9, 8.25, 9.64] : [2.18, e]) frame.push(at(block((section.find(([, t]) => t === y)?.[0] ?? a) * 2, 0.105, 0.14, 0, y, s * d / 2, white)));
    }
    const one = join(ribs);
    for (const v of row(Math.round(d / 0.78) + 1, d)) frame.push(at(one.clone().translate(0, 0, v)));
    if (big) {
      glass.push(at(block(2.12, 0.92, d, 0, h + 0.4, 0, 0x719697)));
      frame.push(at(prism(rect(2.61, d + 0.42), h + 0.86, h + 1.56, white, rect(0.08, d + 0.42))));
      for (const v of row(21, d)) for (const s of [-1, 1]) frame.push(at(block(0.09, 0.93, 0.09, s * 1.07, h + 0.42, v, white)));
      for (const v of [front, -front]) frame.push(at(dye(rod(0.13, 0.018, 1.54, 0, h + 1.45, v), white)), at(oval(0, h + 2.15, v, 0.16, 0.16, 0.16, white)));
    }
  }
  for (const s of [-1, 1]) { house(s * 15.35, 0.05, 7.15, 15.7, 5.18, true); house(s * 26.8, -2.48, 7.75, 12.45, 6.45, false); }
  house(0, -0.43, 15.33, 9.02, 12.2, false);
  house(0, -5.65, 4.1, 2.25, 4.7, false);
  base.push(block(21, 5.5, 6.55, 0, 0.75, 7.27, 0x92705c));
  frame.push(block(21.4, 0.21, 6.9, 0, 3.55, 7.27, white));
  glass.push(block(2.63, 3, 0.19, 0, 1.3, -6.87, 0x355058));
  for (const x of [-1.32, 0, 1.32]) frame.push(block(0.15, 4, 0.17, x, 0.86, -6.99, white));
  for (const y of [0.3, 1.13, 2.72]) frame.push(block(2.75, 0.14, 0.16, 0, y, -7, white));
  frame.push(block(3.92, 0.53, 0.21, 0, 3.03, -6.95, white), arc(1.26, 0.13, 2.71, -7.03, 0.22, white));
  for (const s of [-1, 1]) {
    const x = s * 2.63;
    base.push(lathe([[0.32, -0.5], [0.32, 0.06], [0.52, 0.68], [0.57, 0.71], [0.57, 0.81], [0.01, 0.81]], 0x9b5737, 16).translate(x, 0, -5.93));
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4, r = 0.35 + 0.19 * Math.sin(i * 4);
      frame.push(dye(new THREE.SphereGeometry(1, 6, 4).scale(0.12, 0.62, 0.09).rotateZ(0.5 + r).translate(-r, 0.98 + r * 0.5, 0).rotateY(a).translate(x, 0, -5.93), i % 2 ? 0x44633a : 0x617239));
    }
  }
  for (const s of [-1, 1]) {
    const x = s * 26.8;
    frame.push(arc(1.63, 0.095, 2.75, -8.86, 0.17, white).translate(x, 0, 0));
    for (const t of [-1, 1]) frame.push(block(0.16, 3, 0.2, x + t * 1.7, 1.35, -8.8, white));
    glass.push(block(3.29, 2.79, 0.17, x, 1.25, -8.79, 0x496760));
    for (const u of row(5, 3.2)) frame.push(block(0.09, 2.78, 0.18, x + u, 1.34, -8.87, white));
    for (const y of [1.02, 2.68]) frame.push(block(3.5, 0.12, 0.21, x, y, -8.88, white));
  }
  return group(made(base, 'brick'), glazing(glass), made(frame, 'paint'), letters('C O N S E R V A T O R Y', 3.53, 0.42, 0, 3.04, -7.07, '#264937'));
}

const museumPlan: P2[] = [[-39, -24.4], [-32, -24.4], [-32, -23], [-7, -23], [0, -24.3], [7, -23], [26, -23], [26, -23.8], [33, -23.8], [33, -14], [36.4, -14], [36.4, -3], [32, -3], [32, 5.5], [3, 5.5], [3, 9.5], [-6.4, 9.5], [-6.4, 24.5], [-16, 24.5], [-16, 22.7], [-33, 22.7], [-33, -5.5], [-34, -5.5], [-34, -15], [-39, -15]];
function asianArt() {
  const stone: Parts = [], glass: Parts = [], bronze: Parts = [], limestone = 0xcebfa7;
  stone.push(prism(museumPlan, -2, 1.2, 0x898378), prism(museumPlan, 1.2, 8.55, limestone), prism(museumPlan, 8.55, 8.76, 0xe0d7c6),
    block(50, 2.3, 21, 0, 9, -10, 0xa29c91), block(21, 2.34, 23, -18, 9.1, 9, 0x989286));
  for (const x of [-15, 11]) {
    glass.push(prism(rect(13, 11, x, -10), 10.15, 11.22, 0x769095, rect(10, 8, x, -10)));
    for (const u of row(12, 12.9)) bronze.push(line([x + u, 10.15, -15.51], [x + u * 0.77, 11.25, -14], 0.045));
  }
  // Garden extension on the back.
  glass.push(block(23.8, 8, 4.2, -19, 5, 21.46, 0x7b9595));
  for (const x of row(14, 23.8)) bronze.push(block(0.11, 8, 0.17, x - 19, 5, 23.62, iron));
  stone.push(block(24.6, 0.44, 5, -19, 9.2, 21.41, cream));
  for (const s of [-1, 1]) {
    const end = s === 1 ? 29.67 : -35.5;
    stone.push(block(7.48, 10.95, 9.84, end, 3.47, -19.65, limestone), block(7.66, 0.28, 10, end, 9, -19.65, cream));
    for (const y of [1.35, 7.64, 8.25]) stone.push(block(7.6, 0.13, 0.33, end, y, -24.58, cream), block(25, 0.11, 0.18, s * 18, y, -23.04, 0xb9a98e));
    for (let i = 0; i < 4; i++) {
      const x = s * (8.2 + 5.04 * i);
      stone.push(block(0.36, 6.25, 0.29, x, 4.55, -23.06, 0xdfd3bc));
      bronze.push(block(0.04, 6.22, 0.06, x + 0.23, 4.55, -23.04, 0x887e6d));
    }
    stone.push(block(2.6, 12.44, 4, s * 6.56, 4.22, -22.15, limestone));
    for (const v of row(6, 1.96)) stone.push(block(0.16, 8.93, 0.26, s * 6.56 + v, 5.82, -24.18, cream));
    for (const y of [1.1, 9.7, 10.4]) stone.push(block(2.84, 0.22, 4.35, s * 6.56, y, -22.15, cream));
  }
  stone.push(block(10.87, 12.25, 4, 0, 4.13, -22.61, limestone), block(11, 0.26, 4.16, 0, 10.27, -22.61, cream));
  glass.push(block(10.5, 7.83, 0.38, 0, 4.92, -24.68, 0x71958e));
  for (const x of row(7, 10.3)) {
    bronze.push(block(0.13, 7.84, 0.24, x, 4.94, -24.95, 0x504736), block(0.046, 7.84, 0.12, x, 4.94, -25.1, brass));
    if (Math.abs(x) > 2) stone.push(block(0.39, 8.02, 0.57, x, 4.9, -24.99, cream));
  }
  for (const y of [1.25, 3.36, 4, 6.27, 8.78]) bronze.push(block(10.47, 0.106, 0.16, 0, y, -24.96, 0x766347));
  bronze.push(block(10.92, 0.21, 1.71, 0, 3.72, -25.25, 0x47483a));
  steps(stone, 15.4, -24.9, 7);
  // The two kneeling stone camels.
  for (const s of [-1, 1]) {
    const x = 8.9 * s, z=-26.3, c = 0xc6c1b5;
    stone.push(block(2.3, 2.58, 3.7, x, -0.71, z, granite), block(2.47, 0.16, 3.89, x, 0.65, z, cream), oval(x, 1.19, z, 0.64, 0.52, 1.15, c),
      oval(x, 1.66, z + 0.15, 0.46, 0.51, 0.57, c), line([x, 1.15, z - 0.71], [x, 2.25, z - 1.06], 0.27, c), oval(x, 2.25, z - 1.22, 0.25, 0.24, 0.42, c));
    for (const t of [-1, 1]) stone.push(oval(x + 0.42 * t, 0.95, z - 0.1, 0.25, 0.21, 1, c), oval(x + 0.15 * t, 2.47, z - 1.06, 0.07, 0.13, 0.08, c));
  }
  for (const x of row(5, 4.24)) {
    bronze.push(block(0.095, 2.35, 0.24, x, 2.26, -25.1, 0x574c3e));
    for (const s of [-1, 1]) bronze.push(line([x + s * 0.12, 1.94, -25.27], [x + s * 0.12, 2.53, -25.27], 0.04, brass));
  }
  for (const s of [-1, 1]) {
    const x = s * 6.54;
    bronze.push(block(0.91, 3.42, 0.25, x, 5.22, -24.4, 0x605345));
    for (const u of row(5, 0.78)) bronze.push(block(0.067, 3.14, 0.16, x + u, 5.22, -24.58, brass));
    for (const y of [3.53, 4.1, 6.34, 6.92]) bronze.push(block(1.08, 0.09, 0.29, x, y, -24.5, brass));
  }
  for (const s of [-1, 1]) {
    const x = s * 17.22;
    stone.push(block(4.9, 2.25, 1.94, x, -0.18, -23.94, granite), block(5.1, 0.23, 2.06, x, 0.99, -23.96, cream),
      block(1.9, 2.3, 0.23, x, 2.31, -23.19, granite));
    glass.push(block(4.62, 0.14, 1.52, x, 1.13, -24.02, 0x678987));
    bronze.push(block(0.68, 0.16, 0.62, x, 2.24, -23.49, 0x67705c));
    for (const t of [-1, 1]) {
      const u = 8.9 * s + t * 0.11;
      stone.push(oval(u, 2.28, -27.85, 0.147, 0.144, 0.21, 0xb7ae99), oval(u + t * 0.114, 2.34, -27.56, 0.037, 0.035, 0.04, 0x796c5a));
    }
  }
  // The central glass and metal screen bows out toward the reservoir.
  for (const part of [...stone, ...glass, ...bronze]) {
    const p = part.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      if (z < -24.32 && Math.abs(x) < 5.5) p.setZ(i, z - 0.61 * (1 - (x / 5.5) ** 2));
    }
  }
  const front = group(made(stone, 'stone'), glazing(glass), made(bronze, 'copper'), letters('S E A T T L E   A R T   M U S E U M', 9.86, 0.79, 0, 9.51, -24.65, '#564d40', 'Georgia', 24));
  const text = front.children[3] as THREE.Mesh<THREE.PlaneGeometry>;
  const label = text.geometry.attributes.position;
  for (let i = 0; i < label.count; i++) label.setZ(i, -24.65 - 0.61 * (1 - (label.getX(i) / 5.5) ** 2));
  // The paths meet the front two metres above the garden side.
  front.position.y = 2.16;
  return group(front, made([prism(museumPlan, -4, 0.26, 0x807b71)], 'concrete'));
}

// A slightly eccentric bore, and four scoops where the polished faces turn into the rim.
function blackSun() {
  const pos: number[] = [], faces: number[] = [], n = 132, m = 48;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const a = i * tau / n, t = j * tau / m, u = Math.cos(t), v = Math.sin(t);
    const cut = Math.pow(Math.cos(2 * a + 0.28), 12) * Math.max(0, u + 0.25);
    const r = 0.922 + 0.524 * Math.sign(u) * Math.pow(Math.abs(u), 0.72) - 0.075 * cut;
    pos.push(r * Math.cos(a) + 0.04 * (1 - u), 1.72 + r * Math.sin(a) + 0.036 * (1 - u), 0.46 * Math.sign(v) * Math.pow(Math.abs(v), 0.62) * (1 - 0.36 * cut + 0.045 * Math.sin(3 * a + t)));
    const k = i * m + j, l = i * m + (j + 1) % m;
    faces.push(k, (k + m) % (n * m), l, l, (k + m) % (n * m), (l + m) % (n * m));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(faces); g.computeVertexNormals();
  const sun = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x141315, roughness: 0.285, metalness: 0.23 }));
  sun.castShadow = sun.receiveShadow = true;
  return group(sun, made([block(2.32, 2.18, 1.32, 0, -0.91, 0, 0x77746e), block(1.48, 0.23, 0.91, 0, 0.24, 0, 0x36332f)], 'stone'));
}

function rose(stone: Parts, glass: Parts, r: number, y: number, z: number, back = false) {
  const s = back ? 1 : -1;
  const circle = (a: number, t: number, c: number) => dye(new THREE.TorusGeometry(a, t, 8, 48).translate(0, y, z + s * 0.18), c);
  glass.push(dye(rod(r, r, 0.16, 0, -0.08, 0, 48).rotateX(pi / 2).translate(0, y, z), 0x374862));
  stone.push(circle(r, 0.24, cream), circle(0.28 * r, 0.09, granite), circle(0.89 * r, 0.09, granite));
  for (let i = 0; i < 12; i++) {
    const a = i * pi / 6;
    stone.push(line([0, 0.26 * r, 0], [0, r, 0], 0.078, cream).rotateZ(a).translate(0, y, z + s * 0.14),
      dye(new THREE.TorusGeometry(0.146 * r, 0.059, 6, 16).translate(0, 0.66 * r, 0).rotateZ(a + pi / 12).translate(0, y, z + s * 0.14), cream));
  }
}

const markPlan: P2[] = [[-17.3, -37.6], [-7.6, -37.6], [-7.6, -32.5], [9.1, -32.5], [9.1, -20.8], [17.3, -20.8], [17.3, -12.77], [19.96, -12.77], [19.96, -9.57], [17.3, -9.57], [17.3, 2.27], [19.96, 2.27], [19.96, 5.47], [17.3, 5.47], [17.3, 12], [23.35, 12], [23.35, 23], [15.3, 23], ...ngon(15.2, 20, 0, 0, 22.4).slice(0, 11), [-23.35, 23], [-23.35, 12], [-17.3, 12], [-17.3, 5.47], [-19.96, 5.47], [-19.96, 2.27], [-17.3, 2.27], [-17.3, -9.57], [-19.96, -9.57], [-19.96, -12.77], [-17.3, -12.77]];
function stMark() {
  const stone: Parts = [], metal: Parts = [], glass: Parts = [], wall = new Facade(), lime = 0xc5c1b6;
  wall.ring(markPlan, 0.3, 5.8, { style: 'bands', colour: 0x928c81, bay: 3.4, floor: 5.5, above: true });
  stone.push(prism(markPlan, -7, 0.3, granite), prism(markPlan, 5.8, 6.3, lime), block(34.57, 14.1, 34.1, 0, 13, -3.65, lime),
    block(18.1, 17.1, 34.6, 0, 14.5, -3.65, lime), block(34.6, 17, 17.7, 0, 14.49, -3.65, lime), block(17.7, 3.17, 18, 0, 24.41, -3.65, lime));
  for (const [w, d, y] of [[34.9, 34.45, 20.15], [18.4, 34.9, 23.16], [34.9, 18, 23.16], [18, 18.35, 26.1]]) metal.push(block(w, 0.32, d, 0, y, -3.65, 0x635d50));
  // Four concrete stubs from the unfinished crossing.
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    stone.push(block(3, 24, 3.2, s * 18.46, 10, -3.65 + t * 7.52, 0xa6a194), block(3.25, 0.33, 3.45, s * 18.46, 22, -3.65 + t * 7.52, cream));
  }
  for (const s of [-1, 1]) {
    for (const x of [-12.9, -4, 4, 12.9]) {
      const h = Math.abs(x) > 10 ? 10.5 : 13.3, a = s * pi / 2, z=-17.38;
      const at = (g: THREE.BufferGeometry) => g.rotateY(a).translate(0, 0, -3.65);
      const opening = shape([[-2.52, 0], [2.52, 0], [2.52, h - 2.9]]);
      opening.quadraticCurveTo(2.37, h - 1.12, 0, h); opening.quadraticCurveTo(-2.37, h - 1.12, -2.52, h - 2.9);
      glass.push(at(plate(opening, 0.2, z, 0x698187).translate(x, 7.3, 0)));
      for (const v of row(7, 5)) metal.push(at(block(0.082, h - 1.07 * Math.abs(v), 0.15, x + v, 7.3 + (h - 1.07 * Math.abs(v)) / 2, z - 0.08, 0x605d53)));
      for (let y = 1.27; y < h - 2.6; y += 1.25) metal.push(at(block(5.02, 0.076, 0.14, x, 7.3 + y, z - 0.09, iron)));
      stone.push(at(block(5.7, 0.42, 0.68, x, 7.21, z, cream)));
    }
    stone.push(block(2.62, 17.3, 4.2, s * 7.63, 14.53, -21.47, 0xb5ae9e), block(1.12, 15.2, 2.18, s * 16.8, 12.36, -21, lime));
  }
  stone.push(block(12.3, 15.1, 6.75, 0, 13.71, -23.54, 0xd2cfc3), block(12.68, 0.46, 7.18, 0, 21.33, -23.57, cream));
  metal.push(dye(new THREE.TorusGeometry(2.5, 0.32, 10, 48).translate(0, 15, -27.18), 0x73654c),
    block(0.91, 11.3, 0.54, 0, 13.1, -27.17, 0x8c7b56), block(8.25, 0.94, 0.53, 0, 15, -27.21, 0x8c7b56));
  glass.push(block(13.48, 6, 0.65, 0, 3, -32.53, 0x506263));
  for (const x of row(11, 13.4)) metal.push(block(0.14, 6.2, 0.26, x, 3, -32.89, iron));
  for (const y of [1, 3.5, 5.77]) metal.push(block(13.7, 0.14, 0.3, 0, y, -32.92, iron));
  metal.push(block(14.5, 0.38, 3.46, 0, 3.82, -34.14, 0x5e6863));
  for (const x of [-4, 0, 4]) {
    metal.push(block(2.94, 3.45, 0.24, x, 1.7, -33, 0x5d4434));
    for (const s of [-1, 1]) {
      glass.push(block(1.19, 2.13, 0.15, x + s * 0.71, 2.03, -33.14, 0x3e535d));
      metal.push(block(0.06, 0.71, 0.13, x + s * 0.15, 1.44, -33.27, brass));
    }
  }
  for (const x of [-6.52, 6.52]) stone.push(block(0.49, 5.93, 0.9, x, 1.12, -35.17, granite));
  for (const s of [-1, 1]) for (const z of [-11.18, 3.87]) {
    stone.push(block(3.25, 0.39, 3.49, s * 18.47, 6.27, z, granite), block(3.15, 0.33, 3.38, s * 18.46, 20, z, granite));
  }
  for (const x of [-5.95, 5.95]) {
    metal.push(block(0.14, 0.92, 0.32, x, 2.31, -33.07, 0x564736), block(0.38, 0.13, 0.54, x, 2.82, -33.18, 0x4a4638));
    stone.push(block(0.22, 0.82, 0.25, x, 2.28, -33.33, cream));
  }
  for (const s of [-1, 1]) {
    for (const v of [1.7, 3.46, 5.22]) {
      stone.push(block(0.074, 14.96, 0.14, v * s, 13.8, -26.98, 0xc5c2b5));
    }
    for (let k = 0; k < 5; k++) stone.push(block(9.15, 0.13 + k * 0.22, 1.33, s * 11.86, 6.29 + k * 0.11, -24.47 + k * 1.13, 0xb2aa97));
  }
  rose(stone, glass, 4.55, 15, 13.7, true);
  // The entry forecourt sits uphill of the west end above the greenbelt.
  const nave = group(wall.mesh(), made(stone, 'stone'), made(metal, 'copper'), glazing(glass));
  nave.position.y = 1.38;
  return group(nave);
}

// The garages have glass nearly to the kerb. Put the shop behind the piers and hang the steelwork off their faces.
class Shops {
  stone: Parts = []; brick: Parts = []; steel: Parts = []; glass: Parts = []; lamps: Parts = [];
  walls = new Facade();
  roof(p: P2[], h: number, c: number) {
    this.stone.push(prism(p, -3, 0.45, 0x746f68), prism(p, h - 0.27, h + 0.06, 0x504e49));
    for (let i = 0; i < p.length; i++) {
      const [x, z] = p[i], [u, v] = p[(i + 1) % p.length], d = Math.hypot(x - u, z - v), a = Math.atan2(z - v, u - x);
      for (const [w, y, t, k] of [[0.36, 0.21, 0.68, c], [0.53, 0.59, 0.115, cream]]) this.stone.push(block(d + w * 0.55, t, w, 0, h + y, 0, k).rotateY(a).translate((x + u) / 2, 0, (z + v) / 2));
    }
  }
  vents(x: number, y: number, z: number, n: number) {
    for (let i = 0; i < n; i++) {
      const u = x + i * 3.2;
      this.steel.push(block(2.2, 1.11, 3.5, u, y + 0.58, z, 0x888981), block(2.33, 0.16, 3.67, u, y + 1.15, z, 0xb8b5a8),
        dye(rod(0.79, 0.79, 0.09, u, y + 1.21, z, 16), iron));
      for (const v of row(8, 1.36)) this.steel.push(block(1.56, 0.035, 0.025, u, y + 1.31, z + v, 0x767975));
    }
  }
  front(w: number, x: number, z: number, a: number, n: number, doors: number[], h: number, c: number, trim = iron, masonry = false) {
    const at = (g: THREE.BufferGeometry) => g.rotateY(a).translate(x, 0, z), bay = w / n, wall = masonry ? this.brick : this.stone;
    wall.push(at(block(w, h + 2.9, 0.46, 0, h / 2 - 1.55, 0.48, c)));
    for (let i = 0; i <= n; i++) {
      const u = i * bay - w / 2, end = i === 0 || i === n;
      wall.push(at(block(end ? 0.68 : 0.54, h + 2.78, 0.78, u, h / 2 - 1.56, 0.19, c)));
      this.stone.push(at(block(0.8, 3.86, 0.93, u, -1.07, 0.18, 0x928879)), at(block(0.86, 0.18, 0.99, u, 0.81, 0.18, cream)), at(block(0.78, 0.34, 0.95, u, h - 0.61, 0.16, cream)));
      if (i === n) break;
      const mid = u + bay / 2, door = doors.includes(i), base = door ? -1 : 0.72;
      this.glass.push(at(block(bay - 0.45, h - base - 0.8, 0.12, mid, (h + base - 0.8) / 2, 0.14, i % 3 ? 0x4d6266 : 0x48585c)));
      this.steel.push(at(block(bay - 0.53, 0.25, 0.21, mid, h - 0.81, 0.05, trim)));
      for (const y of [0.78, 2.96, h - 1.73]) if (y < h - 0.95 && (!door || y > 1)) this.steel.push(at(block(bay - 0.47, 0.103, 0.23, mid, y, 0.053, trim)));
      const count = Math.max(4, Math.round(bay / 1.15));
      for (const v of row(count + 1, bay - 0.57)) {
        const y = door && Math.abs(v) < 1.23 ? 2.96 : base;
        this.steel.push(at(block(0.071, h - y - 0.75, 0.16, mid + v, (h + y - 0.75) / 2, 0.013, trim)));
      }
      if (door) {
        for (const s of [-1, 1]) {
          this.steel.push(at(block(1.22, 4.38, 0.21, mid + 0.62 * s, 0.8, -0.07, trim)), at(block(0.07, 0.66, 0.14, mid + 0.16 * s, 1.27, -0.29, brass)),
            at(block(1.18, 0.23, 0.04, mid + 0.62 * s, 0.22, -0.2, 0x947a55)));
          this.glass.push(at(block(0.96, 2.18, 0.065, mid + 0.62 * s, 1.63, -0.19, 0x384951)));
        }
        this.steel.push(at(block(bay - 0.47, 0.17, 1.87, mid, 3.3, -0.93, trim)));
        for (const s of [-1, 1]) this.steel.push(at(line([mid + s * bay * 0.35, 3.38, -1.77], [mid + s * bay * 0.35, h - 0.48, 0.22], 0.038, trim)));
        for (const s of [-1, 1]) {
          const x = mid + s * (bay / 2 - 0.31);
          this.steel.push(at(block(0.19, 0.54, 0.23, x, 2.31, -0.14, trim)), at(block(0.32, 0.079, 0.34, x, 2.6, -0.24, trim)));
          this.lamps.push(at(block(0.18, 0.37, 0.16, x, 2.33, -0.28, 0xe3c791)));
        }
        this.lamps.push(at(block(bay - 0.85, 0.038, 0.13, mid, 3.19, -1.47, 0xf5dfab)));
      } else {
        this.stone.push(at(block(bay - 0.51, 0.19, 0.66, mid, 0.68, 0, granite)));
        if (bay > 3) this.steel.push(at(block(bay - 0.54, 0.59, 0.18, mid, 0.34, 0, trim)));
      }
    }
  }
  // Fabric over a shop window, with a shallow valance and steel outriggers.
  awning(x: number, z: number, w: number, y: number, c: number) {
    this.steel.push(block(w, 0.085, 1.71, 0, 0, 0, c).rotateX(-0.33).translate(x, y, z - 0.73),
      block(w, 0.27, 0.087, x, y - 0.38, z - 1.52, c));
    for (const s of [-1, 1]) this.steel.push(line([x + s * (w / 2 - 0.21), y - 0.31, z - 1.46], [x + s * (w / 2 - 0.21), y - 1.06, z + 0.11], 0.034));
  }
  planter(x: number, z: number, w: number) {
    this.steel.push(block(w, 0.82, 0.71, x, 0.17, z, 0x50473a), block(w + 0.06, 0.082, 0.79, x, 0.6, z, 0x75664f));
    for (let i = 0; i < Math.floor(w * 11); i++) {
      const r = 0.21 + 0.11 * Math.sin(i * 15);
      this.steel.push(dye(new THREE.SphereGeometry(1, 6, 4).scale(0.117, r * 1.62, 0.103).rotateZ(Math.sin(i * 4) * 1.07).translate(x + (i / Math.floor(w * 11) - 0.5) * (w - 0.14), 0.7 + r * 0.35, z + 0.26 * Math.sin(i * 8)), [0x445735, 0x62744b, 0x354637, 0x76743d][i % 4]));
    }
  }
  finish(...signs: THREE.Object3D[]) {
    return group(this.walls.mesh(), made(this.stone, 'stone'), made(this.steel, 'paint'), glazing(this.glass), lights(this.lamps, 0xffd295), ...(this.brick.length ? [made(this.brick, 'brick')] : []), ...signs);
  }
}
const shopNight = (o: THREE.Object3D, _: number, night: number) => shine(o, night, 1.85);

function elliottBay() {
  const b = new Shops(), w = 36.4, p = rect(w, 38.55, 0, 1.2), bone = 0xc9b99e, green = 0x303e38;
  b.roof(p, 8.32, bone); b.vents(-11, 8.32, 3, 2);
  b.walls.ring(p, 0.4, 8.22, { style: 'loft', colour: 0x916048, bay: 5.8, floor: 7.8, skip: [0], above: true });
  b.front(w, 0, -18.05, 0, 6, [1], 8.25, bone, green);
  for (const [y, h, d, c] of [[7.47, 0.4, 0.58, bone], [7.87, 0.18, 0.83, cream], [8.25, 0.63, 0.52, bone], [8.86, 0.15, 0.91, cream]]) b.stone.push(block(w + 0.68, h, d, 0, y, -18.12, c));
  for (const x of row(7, w)) {
    b.stone.push(block(0.84, 1.88, 0.71, x, 8.11, -18.19, bone), block(1.03, 0.16, 0.93, x, 9.12, -18.21, cream), block(0.45, 0.45, 0.15, x, 8.33, -18.57, 0x88745b));
  }
  // Exposed framework for the roof letters.
  for (const x of row(8, 19.8)) b.steel.push(block(0.094, 2.66, 0.095, x, 9.62, -17.8, iron), line([x, 10.79, -17.8], [x, 8.33, -15.8], 0.05));
  for (const y of [9.19, 10.53]) b.steel.push(block(21, 0.083, 0.1, 0, y, -17.92, iron));
  for (const x of [-15.1, -3.02, 3.02, 9.12]) {
    for (const y of [2.15, 3.96, 5.15]) b.steel.push(block(5.53, 0.076, 0.12, x, y, -18.1, green));
    b.steel.push(block(5.54, 0.115, 0.32, x, 0.827, -18.13, 0x69533d));
    // The low display shelves, with jackets turned out to the street.
    for (let i = 0; i < 13; i++) {
      const h = 0.33 + 0.22 * Math.abs(Math.sin(i * 7 + x));
      b.steel.push(block(0.29, h, 0.1, x + (i - 6) * 0.38, 0.87 + h / 2, -18.14, [0xbd9856, 0x7a3429, 0x426060, 0xcabda5, 0x3b4857][i % 5]));
    }
  }
  b.planter(-12.17, -18.96, 1.68); b.planter(-6.08, -19.02, 1.48);
  b.steel.push(block(5.45, 0.33, 0.14, -9.1, 3.51, -19.83, green));
  for (let i = 0; i < 7; i++) b.steel.push(block(0.09, 0.51, 0.12, -9.08 + 0.28 * (i - 3), 2.54, -18.31, i % 2 ? 0xa0864e : 0xe3cf95));
  for (const x of row(6, 30.32)) for (const u of [-1.79, 0, 1.79]) b.stone.push(oval(x + u, 7.42, -18.39, 0.29, 0.47, 0.17, bone));
  for (const y of [0.33, 0.92, 1.51, 2.1, 2.69, 3.28]) b.steel.push(block(5.56, 0.54, 0.21, 15.13, y, -18.19, 0x53584c));
  // Odd Fellows Hall occupies the north end of the same block, its main doors on Pine.
  const hall = rect(37.16, 39.4, -36.88, 0.93), red = 0x86422e;
  b.roof(hall, 20.62, red); b.vents(-43, 20.62, 8, 3);
  b.walls.ring(hall, 5.18, 20.39, { style: 'brick', colour: red, bay: 3.3, floor: 5.04, above: true, seed: 0.42 });
  b.front(36.93, -36.85, -18.74, 0, 7, [2, 5], 5.31, red, green, true);
  b.front(39.14, -55.43, 0.9, pi / 2, 7, [1, 3, 5], 5.31, red, green, true);
  b.brick.push(block(37.05, 8.26, 0.64, -36.88, 1.14, 20.32, red), block(0.45, 8.26, 39.27, -18.48, 1.13, 0.94, red));
  for (const a of [0, pi / 2]) {
    const w = a ? 39.39 : 37.16;
    const at = (g: THREE.BufferGeometry) => g.rotateY(a).translate(a ? -55.43 : -36.87, 0, a ? 0.93 : -18.77);
    for (const y of [5.09, 14.94, 15.63, 20.37]) b.stone.push(at(block(w + 0.88, 0.31, 1.1, 0, y, -0.12, cream)));
    for (const u of row(12, w - 0.26)) b.brick.push(at(block(0.61, 15.54, 0.43, u, 12.92, 0, red)));
    for (const u of row(36, w - 0.38)) b.stone.push(at(block(0.27, 0.48, 0.66, u, 19.98, -0.17, 0xbca98e)));
  }
  const at = (g: THREE.BufferGeometry) => g.rotateY(pi / 2).translate(-55.45, 0, 0.94);
  for (const s of [-1, 1]) {
    b.brick.push(at(block(1.24, 22.74, 0.85, s * 5.16, 10.26, -0.2, red)));
    b.stone.push(at(block(1.59, 0.47, 1.21, s * 5.16, 21.43, -0.22, cream)), at(block(5.05, 0.53, 0.95, 0, 0, 0, cream).rotateZ(-s * 0.37).translate(s * 3.25, 22.04, -0.23)));
  }
  b.brick.push(at(plate(shape([[-5.3, 20.58], [5.3, 20.58], [5.3, 21.31], [0, 23.34], [-5.3, 21.31]]), 0.54, -0.34, red)));
  b.stone.push(at(block(10.78, 1.27, 0.84, 0, 15.14, -0.51, cream)), at(arc(1.81, 0.37, 2.95, -0.7, 0.83, cream)));
  const name = letters('O D D   F E L L O W S   H A L L', 9.72, 0.87, 0, 15.15, -0.96, '#51473c');
  name.rotation.y = pi / 2; name.position.set(-55.45, 0, 0.94);
  const blockFront = b.finish(letters('ELLIOTT BAY BOOK CO.', 21.2, 2.14, 0, 9.99, -18.08, '#812e21'), name);
  blockFront.position.set(18.53, 0, -1.2);
  return group(blockFront);
}

// Minor meets Melrose at an acute angle. The long party wall at the north backs onto the Pine shops.
const melrosePlan: P2[] = [[-34.22, -16.3], [-15.9, -16.3], [33.2, -15.9], [34.4, -13.5], [-0.6, 8.3], [-14.18, 16.3]];
function melrose() {
  const b = new Shops(), red = 0x894d39;
  b.roof(melrosePlan, 10.3, red); b.vents(-16, 10.3, -1, 2);
  b.walls.ring(melrosePlan, 5.65, 10.24, { style: 'loft', colour: red, bay: 5.1, floor: 4.7, above: true });
  b.front(67.55, -0.6, -16.09, -0.006, 12, [2, 5, 9], 5.78, red, iron, true);
  b.front(41.1, 16.9, -2.6, -2.584, 7, [3], 5.76, 0x866050, iron, true);
  b.front(15.7, -7.45, 12.3, -2.613, 3, [1], 5.74, red, iron, true);
  b.brick.push(block(38.32, 8.74, 0.47, 0, 1.33, 0.22, red).rotateY(2.123).translate(-24.2, 0, 0));
  b.brick.push(prism([[31.55, -15.84], [33.2, -15.9], [34.4, -13.5], [31.5, -11.7]], -2, 10.52, red));
  for (const y of [5.6, 9.99]) b.stone.push(block(67.9, 0.24, 0.7, 0, y, 0, 0xb7a994).rotateY(-0.006).translate(-0.6, 0, -16.15));
  for (const x of row(13, 67.55)) b.brick.push(block(0.56, 5.3, 0.5, x - 0.6, 8.02, -16.14 + 0.006 * x, red));
  b.steel.push(block(12.8, 1.19, 0.24, -20.3, 4.39, -16.61, 0x353b39));
  for (const x of [-25, -21.75, -18.5, -15.27]) {
    b.steel.push(line([x, 5.4, -16.24], [x, 5.48, -17.32], 0.039), dye(rod(0.32, 0.093, 0.21, x, 5.29, -17.32), iron));
    b.lamps.push(oval(x, 5.29, -17.32, 0.16, 0.093, 0.16, cream));
  }
  for (const x of [-25.94, -14.68, -3.42, 2.21, 13.47, 24.72]) b.awning(x, -16.2 + 0.006 * x, 5.14, 3.62, x < 0 ? 0x393c33 : 0x634234);
  for (const x of [-23.25, -17.48, 5.13]) b.planter(x, -17.15, 1.93);
  return b.finish(letters('M E L R O S E   M A R K E T', 11.9, 0.87, -20.3, 4.39, -16.75, '#f4ead6', 'Arial'));
}

// Two adjoining showrooms on East Pike. The cornice turns onto Tenth.
function pikeRow() {
  const b = new Shops(), west = 0x84412e;
  for (const s of [-1, 1]) {
    const x = s * 6.65, h = s < 0 ? 12.21 : 10.34, c = s < 0 ? west : 0x945c43, p = rect(13.21, 26.21, x - s * 0.045, -0.16);
    b.roof(p, h, c); b.vents(x, h, 5, 1);
    b.walls.ring(p, 5.74, h - 0.16, { style: 'loft', colour: c, bay: s < 0 ? 3.34 : 4.42, floor: 6, above: true, skip: [s < 0 ? 1 : 3], seed: 0.52 + s * 0.2 });
    b.front(13.09, x, -13.26, 0, 3, [s < 0 ? 0 : 1], 5.82, c, s < 0 ? iron : 0x493530, true);
    if (s < 0) b.front(26.39, -13.22, 0, pi / 2, 6, [1, 4], 5.83, c, iron, true);
    else b.brick.push(block(0.46, 8.85, 26.4, 12.98, 1.4, -0.06, c));
    if (s < 0) b.brick.push(block(0.31, 2.45, 26.42, -0.13, 11.15, -0.06, c));
    b.brick.push(block(13.21, 8.84, 0.51, x, 1.41, 12.68, c));
    for (const y of [5.76, h - 0.38, h + 0.57]) {
      b.stone.push(block(13.58, 0.26, 0.86, x, y, -13.24, cream), block(0.86, 0.26, 26.78, s * 13.23, y, 0, cream));
    }
    for (const u of row(4, 12.96)) {
      b.brick.push(block(0.57, h - 5.43, 0.39, x + u, (h + 6) / 2, -13.34, c));
      b.stone.push(block(0.81, 0.35, 0.63, x + u, h - 0.82, -13.42, cream));
    }
    for (const z of row(7, 26.3)) b.brick.push(block(0.51, h - 5.49, 0.5, 13.23 * s, (h + 6) / 2, z, c));
    for (const v of row(17, 12.8)) b.stone.push(block(0.23, 0.34, 0.55, x + v, h - 0.58, -13.48, 0xbca98f));
  }
  for (const x of [-6.65, -2.24, 2.24, 11.06]) b.awning(x, -13.35, 3.79, 3.54, x < 0 ? 0x313934 : 0x7c3c33);
  b.planter(-4.33, -14.07, 1.85);
  b.brick.push(plate(shape([[-11, 12.48], [-2.4, 12.48], [-2.4, 13.12], [-4.6, 13.12], [-5, 13.64], [-8.3, 13.64], [-8.7, 13.12], [-11, 13.12]]), 0.52, -13.49, west));
  b.stone.push(block(3.51, 0.18, 0.77, -6.65, 13.69, -13.24, cream));
  return b.finish();
}

function pineRow() {
  const b = new Shops(), buff = 0xb69772, p = rect(24.3, 17.96, 0, -0.07);
  b.roof(p, 18.64, buff); b.vents(-6, 18.64, 3, 2);
  b.walls.ring(p, 6.33, 18.45, { style: 'loft', colour: buff, bay: 4.64, floor: 6.1, above: true });
  b.front(24.18, 0, -9, 0, 5, [1, 4], 6.49, buff, 0x3e413d, true);
  b.front(17.97, -12.12, 0, pi / 2, 4, [1], 6.42, buff, iron, true);
  b.brick.push(block(0.41, 9.51, 17.83, 11.93, 1.87, 0, 0x946247), block(24.13, 9.47, 0.52, 0, 1.79, 8.65, 0x85543c));
  for (const a of [0, pi / 2]) {
    const w = a ? 18 : 24.18, z = a ? -12.15 : -9.05;
    for (const x of row(a ? 5 : 6, w)) {
      b.brick.push(block(0.71, 12.76, 0.47, x, 12.64, z, buff).rotateY(a));
      b.stone.push(block(0.96, 0.32, 0.75, x, 17.92, z, cream).rotateY(a), block(0.88, 0.6, 0.68, x, 6.54, z, cream).rotateY(a));
      for (const y of [12.39, 17.38]) b.stone.push(block(0.38, 0.38, 0.14, 0, 0, 0, cream).rotateZ(pi / 4).translate(x, y, z - 0.29).rotateY(a));
    }
    for (const [y, h, d] of [[5.94, 0.18, 0.93], [6.18, 0.41, 0.53], [12.22, 0.18, 0.45], [18.25, 0.41, 0.9], [18.55, 0.15, 1.29], [19.24, 0.2, 0.78]]) b.stone.push(block(w + 0.83, h, d, 0, y, z - 0.08, cream).rotateY(a));
    for (const x of row(a ? 24 : 32, w)) b.stone.push(block(0.25, 0.28, 0.7, x, 18.08, z - 0.14, 0xbca890).rotateY(a));
  }
  b.stone.push(block(12, 1.18, 0.51, 0, 18.91, -9.46, cream));
  for (const x of [-9.66, 0, 4.83]) {
    b.awning(x, -9.1, 4.29, 3.74, 0x3c413f);
    for (const u of row(5, 3.57)) b.steel.push(block(0.047, 1.5, 0.14, x + u, 4.63, -9.13, iron));
  }
  return b.finish(letters('W H I T E   M O T O R   C O M P A N Y', 11.16, 0.82, 0, 18.95, -9.74, '#5b5147'));
}

const theatrePlan: P2[] = [[-15.6, -21.8], [18.23, -21.8], [18.23, 21.54], [-18.23, 21.54], [-18.23, -19.17]];
function egyptian() {
  const b = new Shops(), red = 0x774031, gold = 0xc29b57, teal = 0x234242;
  b.roof(theatrePlan, 21.14, red); b.vents(-10, 21.14, 11, 3);
  b.brick.push(block(25.4, 2.45, 22.4, 1, 22.35, 1, 0x673831));
  b.steel.push(block(25.7, 0.24, 22.75, 1, 23.59, 1, 0x575453));
  b.walls.ring(theatrePlan, 6.19, 20.89, { style: 'brick', colour: red, bay: 3.75, floor: 7.34, above: true, seed: 0.69 });
  b.stone.push(prism(theatrePlan, -3, 6.2, 0xb9af9b));
  for (const a of [0, pi / 2]) {
    const w = a ? 40.7 : 33.64, z = a ? -18.23 : -21.8, offset = a ? -1.3 : 1.3;
    const at = (g: THREE.BufferGeometry) => g.translate(offset, 0, z).rotateY(a);
    for (const [y, h, d, c] of [[0.56, 0.82, 0.52, granite], [4.97, 0.3, 0.53, cream], [5.61, 0.63, 0.48, 0xcfc2a9], [6.08, 0.28, 0.96, cream], [18.98, 0.31, 0.56, cream], [19.66, 1.1, 0.35, 0xb9a483], [20.4, 0.41, 0.94, cream], [20.78, 0.33, 1.57, 0xded3bd]]) b.stone.push(at(block(w + 0.53, h, d, 0, y, -0.1, c)));
    for (const x of row(a ? 12 : 10, w - 0.23)) {
      b.brick.push(at(block(0.88, 12.9, 0.41, x, 12.57, 0, red)));
      b.stone.push(at(block(1.03, 0.45, 0.72, x, 6.54, -0.12, cream)), at(block(0.87, 0.5, 0.52, x, 18.69, -0.17, cream)));
      for (let i = 0; i < 7; i++) b.stone.push(at(block(0.86, 0.61, 0.28, x, 1 + i * 0.66, -0.13, i % 2 ? 0xcfc5b1 : 0xc7bda9)));
    }
    for (const x of row(a ? 47 : 39, w)) b.stone.push(at(block(0.3, 0.47, 0.69, x, 20.04, -0.28, cream)));
    for (const x of row(a ? 11 : 9, w - w / (a ? 11 : 9))) {
      if (!a && Math.abs(x) < 5) continue;
      b.glass.push(at(block(2.46, 3.12, 0.18, x, 2.53, -0.11, 0x465256)));
      for (const u of row(4, 2.43)) b.steel.push(at(block(0.078, 3.22, 0.18, x + u, 2.55, -0.22, teal)));
      b.steel.push(at(block(2.5, 0.12, 0.21, x, 3.27, -0.19, teal)));
      b.stone.push(at(block(2.83, 0.26, 0.66, x, 0.98, -0.22, cream)), at(block(2.81, 0.26, 0.56, x, 4.18, -0.21, cream)));
    }
  }
  // Paired pilasters and the projecting light box.
  for (const s of [-1, 1]) for (const v of [5.1, 6.15]) {
    const x = 1.3 + s * v;
    b.stone.push(dye(rod(0.43, 0.36, 11.64, x, 6.78, -22.26, 14), cream), block(1.08, 0.84, 1, x, 6.64, -22.12, cream),
      block(1.05, 0.51, 0.95, x, 18.58, -22.22, cream));
    for (const t of [-1, 1]) b.stone.push(oval(x + t * 0.34, 18.22, -22.56, 0.21, 0.21, 0.14, 0xc3ab87));
  }
  b.steel.push(block(9.4, 5.5, 0.33, 1.3, 1.38, -22.12, teal));
  for (const x of row(6, 6.42)) {
    b.glass.push(block(1.07, 2.49, 0.15, 1.3 + x, 1.71, -22.34, 0x475252));
    b.steel.push(block(1.12, 0.075, 0.12, 1.3 + x, 1.18, -22.47, brass));
  }
  for (const [w, h, y, d, c] of [[11.8, 0.27, 3.55, 3.94, teal], [11.48, 1.74, 4.49, 3.66, 0x83332d], [12, 0.23, 5.43, 4.12, gold], [11.45, 1.36, 6.16, 3.41, teal], [11.77, 0.18, 6.89, 3.73, gold]]) b.steel.push(block(w, h, d, 1.3, y, -23.9, c));
  b.lamps.push(block(11.03, 1.28, 3.86, 1.3, 4.5, -23.89, 0xf3dfbb));
  for (const y of [4.3, 4.7]) b.steel.push(block(11.04, 0.027, 0.04, 1.3, y, -25.83, 0x907f6a));
  for (const x of row(32, 11.3)) {
    for (const y of [3.58, 5.45, 6.87]) b.lamps.push(oval(1.3 + x, y, y === 3.58 ? -25.9 : y === 5.45 ? -25.99 : -25.8, 0.061, 0.061, 0.061, 0xffe6ab));
  }
  // Poster cases flank the doors.
  for (const x of [-5.68, 8.28]) {
    b.steel.push(block(1.7, 2.37, 0.27, x, 1.88, -22.14, teal), block(1.51, 2.19, 0.095, x, 1.88, -22.32, brass),
      block(1.36, 2.03, 0.085, x, 1.88, -22.39, x < 0 ? 0x752e24 : 0x19303b));
    for (let i = -4; i <= 4; i++) b.steel.push(block(0.042, 1.7 - 0.22 * Math.abs(i), 0.049, 0, 0, 0, 0xdbad6a).rotateZ(i * 0.24).translate(x + i * 0.097, 1.89, -22.45));
    b.lamps.push(block(1.63, 0.053, 0.12, x, 3.04, -22.34, cream));
  }
  for (const x of row(6, 6.42)) b.steel.push(block(0.057, 0.71, 0.14, 1.72 + x, 1.28, -22.56, brass));
  return b.finish(letters('E G Y P T I A N', 10.9, 1.62, 1.3, 6.14, -25.65, '#ffae50', 'Arial'));
}

const broadPlan: P2[] = [[-53.41, -30.21], [53.41, -30.21], [53.41, 2], [54.68, 2], [54.68, 30.16], [7.66, 30.16], [7.66, 20.12], [-7.66, 20.12], [-7.66, 30.16], [-54.68, 30.16], [-54.68, 1], [-53.41, 1]];
function broadway() {
  const b = new Shops(), red = 0x955642, trim = 0x354c49;
  b.roof(broadPlan, 8.73, red);
  b.walls.ring(broadPlan, 4.89, 8.61, { style: 'loft', colour: red, bay: 4.76, floor: 3.7, above: true });
  b.walls.ring(broadPlan, 0.4, 4.9, { style: 'bands', colour: 0x928c82, bay: 5.3, floor: 4.5, above: true, skip: [0] });
  b.front(106.65, 0, -30.18, 0, 22, [1, 4, 7, 10, 11, 15, 18, 20], 5.12, red, trim, true);
  for (const s of [-1, 1]) {
    b.vents(26 * s, 8.73, -7, 3);
    for (let i = 0; i < 5; i++) {
      const x = s * (9.7 + i * 9.69);
      b.steel.push(block(9.43, 0.23, 2.45, x, 3.51, -31.64, trim), block(9.38, 0.16, 2.18, x, 3.68, -31.52, 0x869487));
      for (const t of [-1, 1]) b.steel.push(line([x + t * 3.8, 3.63, -32.75], [x + t * 3.8, 5.28, -30.12], 0.044));
    }
    for (const x of [5.02, 24.26, 43.64, 53]) {
      b.brick.push(block(1.21, 11.69, 1.23, x * s, 3.62, -30.41, red));
      b.stone.push(block(1.48, 0.27, 1.54, x * s, 9.55, -30.42, cream), block(1.64, 0.92, 1.66, x * s, 0.47, -30.42, granite));
    }
  }
  // The central vaulted arcade runs back from Broadway.
  const p = shape([[-4.86, 0], [4.86, 0], [4.86, 6.74]]); p.absarc(0, 6.74, 4.86, 0, pi, false);
  b.glass.push(plate(p, 24, -30.94, 0x657e7c).translate(0, 1.41, 0));
  for (const x of row(6, 8.4)) {
    b.steel.push(block(1.68, 5.61, 0.29, x, 0.87, -31.09, trim), block(1.49, 0.14, 0.11, x, 1.13, -31.4, brass));
    b.glass.push(block(1.47, 2.96, 0.13, x, 1.83, -31.28, 0x475e63));
  }
  for (const x of [-8.3, 8.3, 29, -34]) b.planter(x, -31.28, 3.82);
  for (const z of row(10, 24)) b.steel.push(arc(4.84, 0.19, 8.15, z - 18.98, 0.22, trim));
  for (const u of row(11, 9.55)) {
    const y = 8.15 + Math.sqrt(4.86 ** 2 - u * u);
    b.steel.push(block(0.104, y - 3, 0.26, u, (y + 3) / 2, -31.07, trim), block(0.1, 0.1, 24, u, y, -18.98, trim));
  }
  b.steel.push(block(10.36, 0.28, 3.68, 0, 3.67, -32.53, trim), block(10.21, 1.42, 0.46, 0, 5.02, -31.36, 0x453535));
  b.stone.push(arc(4.85, 0.48, 8.15, -31.37, 0.83, cream));
  b.lamps.push(dye(rod(1.3, 1.3, 0.16, 0, 0, 0, 36).rotateX(-pi / 2).translate(0, 9.13, -31.28), cream));
  b.steel.push(dye(new THREE.TorusGeometry(1.34, 0.13, 8, 40).translate(0, 9.13, -31.45), trim), oval(0, 9.13, -31.56, 0.13, 0.13, 0.07, brass));
  for (let i = 0; i < 12; i++) b.steel.push(block(0.074, 0.2, 0.092, 0, 1.09, 0, trim).rotateZ(i * pi / 6).translate(0, 9.13, -31.46));
  const hands = new THREE.InstancedMesh(box(1, 1, 1, 0, 0.42), new THREE.MeshStandardMaterial({ color: trim }), 2);
  hands.name = 'hands'; hands.position.set(0, 9.13, -31.52);
  const matrix = new THREE.Matrix4();
  hands.userData.setTime = (t: number) => {
    hands.setMatrixAt(0, matrix.makeRotationZ(t * tau / 43200).scale(new THREE.Vector3(0.132, 0.9, 0.08)));
    hands.setMatrixAt(1, matrix.makeRotationZ(t * tau / 3600).scale(new THREE.Vector3(0.093, 1.19, 0.12)));
    hands.instanceMatrix.needsUpdate = true;
  };
  hands.userData.setTime(36600);
  return b.finish(hands, letters('BROADWAY MARKET', 9.61, 1.23, 0, 5.02, -31.64, '#e7bf81'));
}

// Waterworks. Shift each course back as the cone rises. The missing wedge on the south feeds the runnel.
function waterworks() {
  const stone: Parts = [], wet: Parts = [], n = 96, sections = 24;
  const point = (i: number, t: number, dr: number): P2 => {
    const r = 5.33 - 4.92 * t + dr, a = tau * (i / n - 0.5);
    return [Math.sin(a) * r, 1.48 * t - Math.cos(a) * r];
  };
  const loop = (t: number, dr: number): P2[] => Array.from({ length: n }, (_, i) => point(i, t, dr));
  stone.push(prism(ngon(6.12, 72), -2, 0.19, 0x7d786d), lathe([[5.91, 0.19], [5.91, 0.35], [6.25, 0.35], [6.25, 0.05], [6.11, 0.03]], 0xada89c, 72));
  wet.push(dye(rod(5.92, 5.92, 0.05, 0, 0.19, 0, 72), 0x639092));
  for (let j = 0; j < sections; j++) {
    const a = j / sections, b = (j + 1) / sections, y = 0.23 + 4.64 * a;
    const core = loop(a, -0.036), top = loop(b, -0.036);
    stone.push(prism(core, y, y + 4.64 / sections, 0x38423f, top));
    const count = 2 * Math.round(5 + 31 * (1 - a));
    for (let i = 0; i < count; i++) {
      const u = (i + (j % 2) * 0.48) * n / count, v = u + 0.962 * n / count;
      if (Math.abs((u + v) / 2 - 48) < 2.2) continue;
      const r = 0.031 + 0.042 * Math.sin(i * 17 + j * 31);
      const brick = (t: number): P2[] => [point(u, t, r), point(v, t, r), point(v, t, -0.15), point(u, t, -0.15)];
      stone.push(prism(brick(a), y, y + 0.183, [0x5c5b53, 0x707770, 0x62675e, 0x6f6a5e, 0x878880][(i * 13 + j * j) % 5], brick(b - 0.0022)));
    }
    const sheet = new THREE.CylinderGeometry(5.388 - 4.92 * b, 5.388 - 4.92 * a, 4.64 / sections, n, 1, true);
    const pos = sheet.attributes.position;
    for (let k = 0; k < pos.count; k++) pos.setZ(k, pos.getZ(k) + 1.48 * (k <= n ? b : a));
    wet.push(dye(sheet.translate(0, y + 2.32 / sections, 0), 0x629199));
  }
  stone.push(block(1.82, 2.18, 9.7, 0, -0.93, -9.67, granite));
  for (const s of [-1, 1]) {
    stone.push(block(0.34, 0.39, 9.8, 0.75 * s, 0.265, -9.67, 0x8f8c80));
    stone.push(line([s * 0.7, 0.38, -5.34], [s * 0.12, 4.82, 1.02], 0.115, 0x68675b));
  }
  wet.push(block(1.2, 0.09, 9.66, 0, 0.27, -9.68, 0x749ca3), oval(0, 4.9, 1.48, 0.48, 0.19, 0.48, 0x9ccace));
  const water = new THREE.Mesh(join(wet), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.27, transparent: true, opacity: 0.57, depthWrite: false, side: THREE.DoubleSide }));
  const clock = { value: 0 };
  water.userData.clock = clock;
  water.material.onBeforeCompile = shader => {
    shader.uniforms.uFlow = clock;
    shader.vertexShader = 'varying vec3 here;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nhere=position;');
    shader.fragmentShader = 'varying vec3 here; uniform float uFlow;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float angle = atan(here.x,here.z-here.y*.31);
      float u = here.z < -5.35 ? here.x*32. : angle*57.;
      float v = (here.z < -5.35 ? here.z : here.y)*27.+uFlow*14.;
      float foam = sin(v+3.*sin(u*1.7))*.32+cos(.61*v+u)*.28+sin(u*2.2+v*.22)*.23;
      diffuseColor.rgb += vec3(.58,.65,.66)*smoothstep(.29,.78,foam);
      diffuseColor.a = .095+.57*smoothstep(.14,.68,foam);
    `);
  };
  return group(made(stone, 'stone'), water);
}

const jamesPlan: P2[] = [[-17.36, -33.18], [19.53, -33.18], [19.53, -25], [13.17, -25], [13.17, -10.33], [16.5, -10.33], [16.5, -6.22], [20, -4.5], [22.16, -1], [22.4, 3], [21, 6.2], [17.65, 9.6], [17.65, 30], [9.4, 30], [2.21, 33.2], [-5.6, 30], [-16.4, 30], [-16.4, 23], [-22.45, 23], [-22.45, 9.23], [-15.34, 9.23], [-18.8, 5.35], [-19, 1], [-17, -3], [-13.35, -5.45], [-13.35, -9.38], [-10, -9.38], [-10, -25], [-17.36, -25]];
function stJames() {
  const brick: Parts = [], stone: Parts = [], roof: Parts = [], glass: Parts = [], bronze: Parts = [], lamps: Parts = [], buff = 0xb89b78, lime = 0xd6c8ad, patina = 0x66857b;
  const walls = new Facade();
  brick.push(prism(jamesPlan, 1.23, 10.25, buff), block(23, 10, 54, 1.5, 15, -0.63, buff), block(33.4, 9.88, 15.5, 1.4, 15, 2, buff));
  stone.push(prism(jamesPlan, -6, 1.23, 0x938b7b), prism(jamesPlan, 10.25, 10.64, 0xc4b498));
  walls.ring(rect(23.19, 48.2, 1.5, 0.46), 10.39, 19.92, { style: 'hall', colour: buff, above: true, bay: 4.6, floor: 9.53 });
  for (const [x, z, r] of [[-10.83, 2.1, 8.23], [14.24, 2.1, 8.1], [1.75, 23.9, 9.1]]) {
    const ring = ngon(r, 20, 0, x, z);
    walls.ring(ring, 10.41, 19.59, { style: 'hall', colour: buff, bay: 3, floor: 9.2, above: true });
    stone.push(prism(ngon(r + 0.32, 20, 0, x, z), 19.47, 20.06, lime));
    roof.push(prism(ngon(r + 0.42, 20, 0, x, z), 20.06, 23.88, 0x62685e, ngon(0.36, 20, 0, x, z)));
  }
  // The dome lost in the 1916 snow was replaced by the low roof over the crossing.
  roof.push(prism(rect(23.95, 54.2, 1.5, -0.61), 19.98, 24.83, 0x636760, rect(0.18, 54.2, 1.5, -0.61)),
    prism(rect(31, 16.7, 1.5, 2.06), 19.98, 23.98, 0x60645f, rect(31, 0.16, 1.5, 2.06)),
    prism(ngon(10.31, 8, pi / 8, 1.5, 2.06), 22.16, 25.48, 0x767569, ngon(3.22, 8, pi / 8, 1.5, 2.06)));
  glass.push(prism(ngon(3.18, 8, pi / 8, 1.5, 2.06), 25.48, 26.1, 0x98aba5));
  for (const s of [-1, 1]) {
    const x = 1.23 + s * 14.28, z=-29.14;
    brick.push(block(8.03, 32.24, 8.02, x, 15.04, z, buff));
    for (const [y, w, h, c] of [[1.28, 8.44, 0.55, granite], [8.85, 8.39, 0.43, lime], [19.73, 8.38, 0.35, lime], [27.61, 8.53, 0.42, lime], [28.15, 8.91, 0.56, cream], [29.33, 8.37, 0.32, lime], [30.76, 8.89, 0.75, lime]]) stone.push(block(w, h, w, x, y, z, c));
    for (const t of [-1, 1]) for (const u of [-1, 1]) {
      stone.push(block(0.86, 28, 0.86, x + t * 3.79, 13.6, z + u * 3.79, lime), block(1.29, 1.36, 1.29, x + t * 3.79, 31.22, z + u * 3.79, lime));
      roof.push(dye(rod(0.67, 0.12, 1.35, x + t * 3.79, 31.92, z + u * 3.79, 4), patina));
    }
    for (let i = 0; i < 4; i++) {
      const at = (g: THREE.BufferGeometry) => g.rotateY(i * pi / 2).translate(x, 0, z);
      for (const y of [11, 21.52]) {
        const h = y > 20 ? 3.6 : 5.3;
        const p = shape([[-1.16, 0], [1.16, 0], [1.16, h]]); p.absarc(0, h, 1.16, 0, pi, false);
        glass.push(at(plate(p, 0.21, -4.08, 0x3e4141).translate(0, y, 0)));
        stone.push(at(arc(1.16, 0.29, y + h, -4.27, 0.41, lime)), at(block(3.51, 0.36, 0.58, 0, y, -4.13, lime)));
        for (const t of [-1, 1]) stone.push(at(block(0.31, h, 0.42, 1.32 * t, y + h / 2, -4.07, lime)));
        for (let k = 0; k < 8; k++) bronze.push(at(block(2.28, 0.13, 0.18, 0, y + 0.39 + k * (h - 0.33) / 8, -4.18, 0x484235)));
      }
    }
    stone.push(prism(ngon(4.33, 8, pi / 8, x, z), 30.97, 32.04, lime), prism(ngon(4.41, 8, pi / 8, x, z), 39.67, 40.24, cream));
    // Open belfry, one arch on each face of the octagon.
    const bay = join([arch(3.3, 7.8, 1.08, 5.48, -3.88, 0.63, lime), arc(1.07, 0.26, 5.48, -4.04, 0.21, cream)]);
    for (let i = 0; i < 8; i++) {
      const a = i * pi / 4;
      stone.push(bay.clone().rotateY(a).translate(x, 31.98, z), dye(rod(0.26, 0.21, 5.91, 1.46, 32, -3.93, 10).rotateY(a).translate(x, 0, z), cream));
    }
    bronze.push(lathe([[0, 33.2], [1.3, 33.2], [1, 33.55], [0.69, 34.77], [0, 35]], 0x765a39, 16).translate(x, 0, z), line([x, 34.9, z], [x, 38.35, z], 0.1), line([x - 3.8, 38.2, z], [x + 3.8, 38.2, z], 0.12));
    roof.push(lathe([[4.46, 40.2], [4.5, 40.61], [3.92, 40.84], [3.77, 41.7], [3.36, 42.79], [2.65, 43.6], [1.4, 44.46], [1.39, 45], [0.92, 45.23], [0.92, 46.44], [1.13, 46.6], [0.93, 47.12], [0.19, 47.86], [0, 47.94]], patina, 24).translate(x, 0, z));
    bronze.push(block(0.17, 2.61, 0.17, x, 48.95, z, brass), block(1.46, 0.18, 0.21, x, 49.52, z, brass));
  }
  const x = 1.22;
  brick.push(block(21.1, 21.2, 7.83, x, 10.07, -29.09, buff), plate(shape([[-10.83, 20.39], [0, 26], [10.83, 20.39]]), 6.44, -33.14, buff).translate(x, 0, 0));
  for (const y of [7.56, 8.33, 19.87, 20.64]) stone.push(block(21.81, 0.44, 1.22, x, y, -33.34, lime));
  for (const s of [-1, 1]) {
    stone.push(block(12.63, 0.72, 1.36, 0, 0, 0, lime).rotateZ(-s * 0.47).translate(x + 5.49 * s, 23.38, -33.43));
    for (const u of [5.17, 8.99]) stone.push(block(0.86, 11.39, 0.99, x + s * u, 14.11, -33.28, lime));
    const u = x + s * 7.11;
    bronze.push(block(2.14, 4, 0.23, u, 13.56, -33.12, 0x5e5141));
    stone.push(arc(1.1, 0.32, 15.59, -33.55, 0.53, lime).translate(u, 0, 0), oval(u, 14.83, -33.57, 0.35, 0.42, 0.33, cream),
      dye(rod(0.69, 0.41, 2.44, u, 12, -33.49, 9), cream), block(2.72, 0.34, 1.41, u, 11.9, -33.29, lime));
  }
  const win = shape([[-4, 10], [4, 10], [4, 14.42]]); win.absarc(0, 14.42, 4, 0, pi, false);
  glass.push(plate(win, 0.29, -33.17, 0x302e26).translate(x, 0, 0));
  stone.push(arc(4, 0.63, 14.42, -33.94, 1.01, lime).translate(x, 0, 0));
  for (const u of row(9, 7.98)) {
    const h = 4.51 + Math.sqrt(16 - u * u);
    bronze.push(block(0.129, h, 0.24, x + u, 10 + h / 2, -33.29, brass));
  }
  for (const u of [-6.65, 0, 6.65]) {
    const m = x + u;
    bronze.push(block(4.27, 5.91, 0.29, m, 3.86, -33.14, 0x494335));
    for (const v of row(4, 3.08)) for (const y of [1.93, 3.71, 5.49]) bronze.push(block(0.89, 1.61, 0.145, m + v, y, -33.36, 0x615540));
    for (const s of [-1, 1]) stone.push(dye(rod(0.49, 0.38, 5.9, m + s * 2.57, 1, -33.84, 16), cream), block(1.23, 0.74, 1.35, m + s * 2.57, 6.78, -33.79, lime));
    lamps.push(block(4.12, 0.12, 0.19, m, 6.91, -33.48, cream));
  }
  for (const u of [-6.65, 0, 6.65]) {
    for (const s of [-1, 1]) {
      bronze.push(block(0.09, 1.36, 0.27, x + u + s * 0.21, 2.71, -33.55, brass));
      for (const y of [1.93, 3.71, 5.49]) bronze.push(oval(x + u + s * 0.98, y, -33.49, 0.29, 0.47, 0.116, 0x443d34));
    }
  }
  bronze.push(dye(new THREE.TorusGeometry(1.39, 0.1, 8, 32).translate(x, 14.89, -33.55), brass),
    block(0.19, 4.67, 0.29, x, 14.45, -33.56, brass), block(2.88, 0.19, 0.29, x, 15.07, -33.56, brass));
  for (const s of [-1, 1]) {
    for (const z of [-21.71, -16.93, -12.15]) {
      const u = s > 0 ? 13.18 : -10.04;
      glass.push(block(0.22, 4.62, 2.08, u, 5.85, z, 0x45535a));
      stone.push(block(0.41, 0.29, 2.66, u, 3.42, z, lime), block(0.43, 0.32, 2.66, u, 8.24, z, lime));
      bronze.push(block(0.2, 4.72, 0.09, u + s * 0.16, 5.84, z, brass));
    }
    for (const z of [-22.35, -17.1, -11.94]) stone.push(block(1.3, 20, 1.02, 1.51 + s * 11.25, 9.72, z, lime));
  }
  for (const [u, z, r] of [[-10.83, 2.1, 8.23], [14.24, 2.1, 8.1], [1.75, 23.9, 9.1]]) {
    for (let i = 0; i < 20; i++) {
      const a = i * pi / 10;
      stone.push(block(0.62, 10.28, 0.56, 0, 5.14, -r, lime).rotateY(a).translate(u, 0, z));
      roof.push(line([0, 20.05, -r - 0.42], [0, 23.95, -0.29], 0.051, 0x828579).rotateY(a).translate(u, 0, z));
    }
  }
  // Ninth Avenue is substantially below the crossing.
  for (let i = 0; i < 36; i++) {
    const top = 1.12 - i * 0.17, z = -33.29 - i * 0.245;
    stone.push(block(21.5, 6 + top, 0.246, x, (top - 6) / 2, z, i % 2 ? granite : 0x9b988f));
    for (const s of [-1, 1]) stone.push(block(0.69, 6.61 + top, 0.247, x + s * 10.74, (top - 5.39) / 2, z, 0xa49c8c));
  }
  for (const u of [-9.81, -3.29, 3.29, 9.81]) {
    bronze.push(line([x + u, 2.08, -33.54], [x + u, -4.04, -42.36], 0.061));
    for (let k = 0; k <= 35; k += 5) bronze.push(line([x + u, 0.83 - 0.17 * k, -33.54 - 0.245 * k], [x + u, 2.08 - 0.17 * k, -33.54 - 0.245 * k], 0.045));
  }
  return group(walls.mesh(), made(brick, 'brick'), made(stone, 'stone'), made(roof, 'copper'), glazing(glass), made(bronze, 'paint'), lights(lamps, 0xffcd83));
}

const roasteryPlan: P2[] = [[-20.63, -9.9], [-14.08, -16.96], [20.57, -16.96], [20.57, 16.46], [-20.63, 16.82]];
function roastery() {
  const b = new Shops(), clay = 0xd0bda1, coffee = 0x422e26;
  b.roof(roasteryPlan, 10.11, clay);
  b.vents(-5, 10.11, 10, 2);
  b.walls.ring(roasteryPlan, 0.43, 9.95, { style: 'loft', colour: 0x935443, bay: 5.62, floor: 4.88, above: true, skip: [0, 1, 2] });
  b.front(34.36, 3.23, -16.93, 0, 6, [2, 3], 9.97, clay, coffee);
  b.front(33.53, 20.55, 0, -pi / 2, 6, [2], 9.94, clay, coffee);
  b.front(9.32, -17.36, -13.43, 0.822, 2, [0], 9.95, clay, coffee);
  for (const [w, x, z, a] of [[34.5, 3.24, -16.99, 0], [33.7, 20.62, 0, -pi / 2], [9.54, -17.38, -13.5, 0.822]]) {
    const at = (g: THREE.BufferGeometry) => g.rotateY(a).translate(x, 0, z), n = w > 10 ? 6 : 2;
    for (const [h, d, y, c] of [[0.29, 0.64, 5.67, clay], [0.31, 0.68, 9.05, cream], [0.7, 0.55, 9.53, clay], [0.26, 1.19, 10.07, cream]]) b.stone.push(at(block(w + 0.61, h, d, 0, y, -0.14, c)));
    for (const u of row(n + 1, w)) {
      b.stone.push(at(block(0.76, 10.22, 0.73, u, 5.01, -0.15, clay)), at(block(0.94, 1.02, 0.92, u, 8.68, -0.18, cream)),
        at(block(1.08, 0.21, 1.07, u, 9.21, -0.19, cream)), at(block(0.99, 1.1, 1.06, u, 0.41, -0.12, 0x8a7865)));
      for (const v of [-0.21, 0, 0.21]) b.stone.push(at(block(0.085, 6.67, 0.21, u + v, 4.6, -0.52, cream)));
      b.stone.push(at(block(0.42, 0.42, 0.16, 0, 0, 0, 0x94785b).rotateZ(pi / 4).translate(u, 8.74, -0.66)));
    }
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n - 0.5) * w;
      for (const y of [4.51, 6.72, 7.53]) b.steel.push(at(block(w / n - 0.65, 0.106, 0.18, u, y, -0.08, coffee)));
      b.steel.push(at(block(w / n - 0.74, 0.27, 1.04, u, 3.59, -0.54, coffee)));
      b.lamps.push(at(block(w / n - 1, 0.064, 0.079, u, 3.42, -0.99, 0xffd899)));
    }
  }
  const crown = shape([[-7, 10.05], [-7, 11.13], [-3.78, 11.13]]);
  crown.bezierCurveTo(-2.13, 11.13, -2.76, 12.91, 0, 12.91); crown.bezierCurveTo(2.76, 12.91, 2.13, 11.13, 3.78, 11.13); crown.lineTo(7, 11.13); crown.lineTo(7, 10.05);
  b.stone.push(plate(crown, 0.75, -17.49, clay).translate(3.22, 0, 0), arc(2.57, 0.21, 10.12, -17.71, 0.47, cream).translate(3.22, 0, 0));
  for (const s of [-1, 1]) b.stone.push(block(4.78, 0.23, 0.93, 3.22 + s * 4.93, 11.2, -17.31, cream));
  for (const x of [-12, 10]) {
    b.steel.push(dye(rod(0.53, 0.53, 3.31, x, 10, 7, 16), 0x6e6253), dye(rod(0.73, 0.68, 0.39, x, 13.24, 7, 16), iron));
    b.glass.push(prism(rect(7, 6, x, -3), 10.17, 11.76, 0x6e7f83, rect(7, 0.15, x, -3)));
  }
  for (const x of [-11.12, -5.36, 11.87, 17.62]) b.planter(x, -17.82, 3.14);
  for (const x of [-2.5, 3.22, 8.94]) {
    b.steel.push(block(0.39, 1.6, 0.44, x, 2.28, -17.51, coffee), block(0.64, 0.19, 0.67, x, 3.17, -17.62, brass));
    b.lamps.push(block(0.28, 1.34, 0.14, x, 2.28, -17.77, 0xf5ce92));
  }
  return b.finish();
}

export const CAPITOL: Landmark[] = [
  { name: 'Volunteer Park Water Tower', lat: 47.629022, lon: -122.314573, look: 180, clear: 12, body: [ngon(9.94, 16)], build: waterTower },
  { name: 'Volunteer Park Conservatory', lat: 47.632109, lon: -122.315735, look: 179, clear: 13, body: [glassPlan], build: conservatory },
  { name: 'Seattle Asian Art Museum', lat: 47.630346, lon: -122.314170, look: 242.4, clear: 19, body: [museumPlan], build: asianArt },
  { name: 'Black Sun', lat: 47.62995, lon: -122.315197, look: 62.4, body: [rect(2.74, 1.25)], build: blackSun },
  { name: "St Mark's Cathedral", lat: 47.631934, lon: -122.321324, look: 90, clear: 26, body: [markPlan], build: stMark },
  { name: 'Elliott Bay Book Company and Odd Fellows Hall', lat: 47.614827, lon: -122.319862, look: 89.4, clear: 23, body: [[[-36.93, -19.97], [0.32, -19.97], [0.32, -19.28], [36.73, -19.28], [36.73, 19.28], [-36.93, 19.43]]], build: elliottBay, move: shopNight },
  { name: 'Melrose Market', lat: 47.614610, lon: -122.328244, look: 90, clear: 23, body: [melrosePlan], build: melrose, move: shopNight },
  { name: 'Auto Row – East Pike', lat: 47.613866, lon: -122.319141, look: 359.1, clear: 10, body: [rect(26.42, 26.21, 0, -0.16)], build: pikeRow, move: shopNight },
  { name: 'Auto Row – White Motor Company on Pine', lat: 47.615085, lon: -122.318465, look: 359, clear: 8, body: [rect(24.3, 17.96, 0, -0.07)], build: pineRow, move: shopNight },
  { name: 'Egyptian Theatre', lat: 47.614957, lon: -122.321759, look: 358.9, clear: 12, body: [theatrePlan], build: egyptian, move: shopNight },
  { name: 'Broadway Market', lat: 47.622566, lon: -122.321507, look: 90.6, clear: 19, body: [broadPlan], build: broadway,
    move(o, time, night) { shine(o, night, 1.85); o.getObjectByName('hands')!.userData.setTime(time + 36600); } },
  { name: 'Cal Anderson Park – Waterworks', lat: 47.618082, lon: -122.319492, look: 180, body: [ngon(6.17, 12), rect(1.78, 8.5, 0, -10.25)], build: waterworks,
    move(o, time) { o.children[1].userData.clock.value = time; } },
  { name: 'St James Cathedral', lat: 47.607671, lon: -122.325848, look: 239, clear: 34, body: [jamesPlan], build: stJames,
    move(o, _, night) { flood(o, night, 0xffd59d, 0.52, 58); shine(o, night); } },
  { name: 'Starbucks Reserve Roastery', lat: 47.614038, lon: -122.328321, look: 148.8, clear: 12, body: [roasteryPlan], build: roastery, move: shopNight },
];
