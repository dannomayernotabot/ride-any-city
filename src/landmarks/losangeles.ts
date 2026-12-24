import * as THREE from 'three';
import type { Landmark } from './index';
import { bar, box, dye, Facade, flood, group, join, lathe, lights, made, ngon, type P2, type P3, type Parts, plate, prism, rect, rod, shine } from './kit';

const tau = 2 * Math.PI, ivory = 0xe4dfd2, bronze = 0x584933;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
const shape = (p: P2[]) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
const strut = (a: P3, b: P3, r: number, c: number) => dye(bar(a, b, r, r, 5), c);

function lettering(text: string, width: number, height: number, colour: number, radius = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.font = 'bold 112px Arial';
  ctx.fillStyle = '#fff';
  ctx.scale(2048 / ctx.measureText(text).width, 1);
  ctx.fillText(text, 0, 104);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.PlaneGeometry(width, height, radius ? 48 : 1).rotateY(Math.PI);
  if (radius) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) / radius;
      p.setXYZ(i, radius * Math.sin(a), p.getY(i), -radius * Math.cos(a));
    }
    g.computeVertexNormals();
  }
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, color: colour, alphaTest: 0.38 }));
}

function steps(w: number, run: number, rise: number, n: number, colour: number, base = -2) {
  const p: P2[] = [[0, base], [-run, base]];
  for (let i = n; i > 0; i--) p.push([(-run * i) / n, (rise * i) / n], [(-run * (i - 1)) / n, (rise * i) / n]);
  return plate(shape(p), w, -w / 2, colour).rotateY(Math.PI / 2);
}

// The central drum is over the downhill face of the terrace.
const griffithPlan: P2[] = [
  [-10.4, -26.7], [10.4, -26.7], [10.4, -23.8], [29.5, -23.8], [34, -22], [35.9, -17.3], [34, -13], [30, -11], [30, 3], [18, 3], [18, 13], [15.85, 13],
  ...Array.from({ length: 11 }, (_, i): P2 => [16 * Math.cos(((i + 1) * tau) / 24), 10.8 + 16 * Math.sin(((i + 1) * tau) / 24)]),
  [-15.85, 13], [-18, 13], [-18, 3], [-15.7, 3], [-15.7, -11], [-30, -11], [-34, -13], [-35.9, -17.3], [-34, -22], [-29.5, -23.8], [-10.4, -23.8],
];

function griffith() {
  const stone: Parts = [], roof: Parts = [], iron: Parts = [], glass: Parts = [], lamps: Parts = [], walls = new Facade();
  const cream = 0xded7c7, edge = 0xf1ebde, patina = 0x2d4445;
  stone.push(prism(griffithPlan, -14, 0.43, 0xb2a795), block(31.6, 8.2, 24, 0, 4, -0.5, cream), block(36, 7.7, 10.5, 0, 3.85, 8, cream), block(15, 6.2, 16, 22.5, 3, -5, cream));
  // Standing seams follow the meridians of the copper roofs.
  function dome(x: number, z: number, r: number, y: number, h: number, ribs: number) {
    const profile: P2[] = Array.from({ length: 17 }, (_, i) => [r * Math.cos((i * tau) / 64), y + h * Math.sin((i * tau) / 64)]);
    roof.push(lathe(profile, patina, ribs * 2).translate(x, 0, z));
    const path = profile.map(([u, v]) => new THREE.Vector3(u, v, 0));
    const rib = dye(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 14, r * 0.005, 4), 0x394841);
    for (let i = 0; i < ribs; i++)
      roof.push(rib.clone().rotateY((tau * i) / ribs).translate(x, 0, z));
    roof.push(dye(rod(r + 0.08, r + 0.08, 0.25, x, y - 0.22, z, 64), 0x38443d));
  }
  stone.push(lathe([[16, -13], [16, 7.9], [16.4, 8], [16.4, 8.45], [15.4, 8.46], [15.4, 10.1], [15.7, 10.2], [15.7, 10.54], [14.2, 10.6], [14.2, 11.4], [0, 11.4]], ivory, 80).translate(0, 0, 10.8));
  dome(0, 10.8, 14.15, 11.5, 12, 48);
  for (let i = -9; i <= 9; i++) {
    const a = (i * tau) / 40;
    stone.push(block(0.64, 7.7, 0.48, 0, 4.1, 16, edge).rotateY(a).translate(0, 0, 10.8));
  }
  walls.ring(rect(59, 12.7, 0, -17.35), 0.35, 7.35, { style: 'plaster', colour: cream, floor: 7, bay: 3.28, above: true });
  stone.push(block(59.6, 0.5, 13.1, 0, 7.38, -17.35, edge), block(59.2, 0.72, 12.92, 0, 7.91, -17.35, ivory));
  for (const s of [-1, 1]) {
    const x = s * 29.4, z = -17.35;
    stone.push(lathe([[6.44, -12], [6.44, 7.18], [6.66, 7.24], [6.66, 7.6], [6.42, 7.62], [6.42, 8.32], [5.2, 8.33], [5.2, 11.63], [5.42, 11.67], [5.42, 12], [0, 12]], ivory, 48).translate(x, 0, z));
    dome(x, z, 4.85, 12.15, 4.6, 20);
    // The shutters wrap over the zenith, between the tracks.
    roof.push(lathe([[4.93, -1.15], [5.02, -1.02], [5.02, 1.02], [4.93, 1.15]], 0x253737, 32, 0, Math.PI)
      .rotateZ(Math.PI / 2).rotateY(s * 0.42).scale(1, 0.95, 1).translate(x, 12.12, z));
    // The rails either side of the telescope shutter.
    for (const dx of [-1.15, 1.15])
      roof.push(dye(new THREE.TorusGeometry(4.94, 0.15, 6, 40, tau / 2).rotateY(Math.PI / 2).scale(1, 0.96, 1).translate(dx, 12.12, 0).rotateY(s * 0.42).translate(x, 0, z), 0x36423e));
    for (let k = 0; k < 16; k++) {
      const a = (k * tau) / 16;
      stone.push(block(0.29, 3.35, 0.32, 0, 10, 5.2, edge).rotateY(a + tau / 32).translate(x, 0, z));
      if (k % 2) glass.push(block(0.65, 1.5, 0.13, 0, 10, 5.22, 0x374349).rotateY(a).translate(x, 0, z));
      if (s * Math.sin(a) > 0) stone.push(block(0.5, 7.2, 0.28, 0, 3.6, 6.4, edge).rotateY(a).translate(x, 0, z));
    }
    for (let i = 0; i < 6; i++) stone.push(block(0.5, 7.1, 0.45, s * (9.84 + i * 3.28), 3.75, -23.7, edge));
    // A narrow coping returns around the public roof walk.
    for (const side of [-1, 1]) {
      const v = z + 6.21 * side;
      stone.push(block(19.5, 0.65, 0.38, 19.35 * s, 8.52, v, ivory), block(19.6, 0.11, 0.49, 19.35 * s, 8.9, v, edge));
      iron.push(block(19.6, 0.065, 0.065, 19.35 * s, 9.23, v, bronze));
      for (let i = 0; i < 12; i++) iron.push(block(0.055, 0.35, 0.055, s * (9.68 + 1.75 * i), 9.08, v, bronze));
    }
    stone.push(block(19.8, 0.36, 0.54, 19.65 * s, 0.5, -23.7, ivory));
    // Stepped shoulders of the north portal.
    for (let j = 0; j < 3; j++) {
      const w = 6.1 - 1.35 * j, h = 11.1 + j * 0.74;
      stone.push(block(w, h, 9 - j * 0.5, s * 7.4, h / 2, -22.2 - j * 0.39, ivory), block(w + 0.2, 0.24, 9.2 - j * 0.5, s * 7.4, h, -22.2 - j * 0.39, edge));
    }
    for (let i = -2; i <= 2; i++) stone.push(block(0.19, 9, 0.23, s * 7.4 + i * 0.51, 6.3, -27, edge));
    iron.push(block(0.85, 2.8, 0.32, s * 5.31, 4.5, -27, bronze));
    for (const v of [3.5, 3.7, 5.5, 5.7]) iron.push(block(0.65, 0.06, 0.16, s * 5.31, v, -27.24, bronze));
    for (const dx of [-0.22, 0.22]) iron.push(block(0.052, 2.3, 0.16, s * 5.31 + dx, 4.6, -27.24, bronze));
    lamps.push(block(0.54, 2.34, 0.18, s * 5.31, 4.6, -27.2, 0xffedba));
  }
  stone.push(block(18.4, 11.9, 15, 0, 5.95, -17.3, cream), block(9.4, 2.9, 2, 0, 9.97, -25, ivory), block(9.8, 0.28, 2.25, 0, 11.5, -25, edge), steps(10, 6.8, 3.6, 20, ivory).translate(0, -3.1, -33.6));
  glass.push(block(9, 8.3, 0.38, 0, 4.52, -24.95, 0x42433a));
  for (let i = -6; i <= 6; i++) iron.push(block(i % 2 ? 0.07 : 0.2, 8.2, 0.34, i * 0.727, 4.53, -25.22, bronze));
  for (const y of [0.65, 3.4, 3.7, 4.6, 5.5, 6.4, 7.3, 8.2]) iron.push(block(9, 0.13, 0.44, 0, y, -25.24, bronze));
  stone.push(block(9.4, 4.5, 2.1, 0, -1.76, -25.8, cream));
  for (let i = -2; i <= 2; i++) {
    iron.push(block(1.32, 0.51, 0.16, 1.454 * i, 1, -25.45, bronze), block(0.05, 0.78, 0.12, 1.454 * i, 1.79, -25.47, 0xb69a61));
  }
  // Recessed sunburst in the attic over the bronze screen.
  iron.push(dye(new THREE.TorusGeometry(0.71, 0.044, 5, 32).translate(0, 10.52, -26.04), bronze),
    dye(new THREE.SphereGeometry(0.24, 14, 8).scale(1, 1, 0.45).translate(0, 10.52, -26.04), 0xb79c65));
  for (let i = 0; i < 24; i++) iron.push(block(0.044, 0.5, 0.06, 0, 0.44, 0, 0x937c55).rotateZ(i * tau / 24).translate(0, 10.52, -26.02));
  for (const s of [-1, 1]) {
    const x = s * 4.56;
    iron.push(strut([x, -2, -33.35], [x, 1.52, -26.72], 0.055, bronze));
    for (let i = 0; i < 6; i++) iron.push(block(0.075, 1.3, 0.075, x, -2.61 + i * 0.7, -33.35 + i * 1.326, bronze));
  }
  // The hillside falls away below the public terrace.
  stone.push(block(15.4, 0.39, 15, 22.5, 6.25, -4.4, edge));
  for (let i = 0; i <= 12; i++) {
    iron.push(block(0.07, 1.08, 0.07, 15 + i * 1.25, 6.94, 3, bronze));
    if (i) iron.push(block(0.07, 1.08, 0.07, 30, 6.94, 3 - i * 1.2, bronze));
    if (i % 2 === 0) glass.push(block(1.32, 3.7, 0.16, 15.9 + i * 1.08, 3.13, 3, 0x4a595f));
  }
  for (const y of [6.74, 7.12, 7.47]) iron.push(block(15, 0.07, 0.07, 22.5, y, 3, bronze), block(0.07, 0.07, 14.4, 30, y, -4.2, bronze));
  for (let i = -9; i < 9; i++) {
    const a = ((i + 0.5) * tau) / 40;
    glass.push(block(1.44, 3.4, 0.17, 0, 4, 15.98, 0x3a4744).rotateY(a).translate(0, 0, 10.8));
    stone.push(block(1.8, 0.2, 0.48, 0, 2.28, 16, ivory).rotateY(a).translate(0, 0, 10.8));
  }
  // Parapets on the central flat roof, with a row of recessed ventilation grilles.
  for (const s of [-1, 1]) {
    stone.push(block(0.44, 0.69, 10.65, 15.56 * s, 8.4, -5.6, ivory), block(0.57, 0.12, 10.69, 15.56 * s, 8.79, -5.6, edge));
    for (let i = 0; i < 4; i++) {
      const z = -8.93 + 2.24 * i;
      stone.push(block(1.98, 0.27, 1.64, 13.55 * s, 8.19, z, ivory));
      iron.push(block(1.69, 0.08, 1.36, 13.55 * s, 8.34, z, 0x63655e));
      for (let j = -3; j <= 3; j++) iron.push(block(1.73, 0.09, 0.065, 13.55 * s, 8.4, z + 0.18 * j, 0x99978c));
    }
  }
  // The lower gallery follows the curve of the hill, below the planetarium windows.
  const gallery = (r: number, i: number): P2 => [r * Math.sin(i * tau / 56), 10.8 + r * Math.cos(i * tau / 56)];
  const arc = (r: number) => Array.from({ length: 25 }, (_, i) => gallery(r, i - 12));
  stone.push(prism([...arc(15.8), ...arc(16.44).reverse()], -0.24, 0.12, edge));
  for (let i = -12; i < 12; i++) {
    const a = (i + 0.5) * tau / 56;
    for (const x of [-0.37, 0.37]) glass.push(block(0.65, 2.08, 0.16, x, -1.55, 15.99, 0x3b4746).rotateY(a).translate(0, 0, 10.8));
    stone.push(block(1.65, 0.15, 0.34, 0, -2.65, 16, ivory).rotateY(a).translate(0, 0, 10.8));
  }
  const sign = lettering('GRIFFITH OBSERVATORY', 8.35, 0.72, bronze);
  sign.position.set(0, 9.36, -26.04);
  const building = group(walls.mesh(), made(stone, 'stone'), made(roof, 'copper'), made(iron, 'paint'), made(glass, 'glass'), lights(lamps, 0xffda92), sign);
  building.position.y = 3.1;
  return group(building);
}

// Each letter has its own footing and a pair of inclined braces on the uphill side.
function hollywood() {
  const panels: Parts = [], steel: Parts = [], h = 13.72, t = 2.73;
  const widths = [11.8, 12.8, 10.5, 10.5, 13.3, 17.1, 12.9, 12.9, 12.1], gap = (137.2 - widths.reduce((a, b) => a + b)) / 8;
  let left = 68.6;
  widths.forEach((w, i) => {
    const x = left - w / 2, y = [2.7, 4.1, 5.1, 4.5, 2.9, 3.1, 2.9, 1.8, 0.45][i], z = [1.2, 1, -0.2, -0.7, -1, 0, 0.8, 1, 0.3][i];
    left -= w + gap;
    const a = w / 2, mid = h / 2, letter = 'HOLLYWOOD'[i];
    const curve = (inset: number) => {
      const u = a - inset, v = mid - inset, r = v * 0.76;
      const p = new THREE.Shape();
      p.moveTo(letter === 'O' ? 0 : -u, inset);
      if (letter !== 'O') p.lineTo(0, inset);
      p.bezierCurveTo(u * 0.59, inset, u, mid - r * 0.74, u, mid);
      p.bezierCurveTo(u, mid + r * 0.74, u * 0.59, h - inset, 0, h - inset);
      if (letter === 'O') {
        p.bezierCurveTo(-u * 0.59, h - inset, -u, mid + r * 0.74, -u, mid);
        p.bezierCurveTo(-u, mid - r * 0.74, -u * 0.59, inset, 0, inset);
      } else p.lineTo(-u, h - inset);
      return p;
    };
    let face: THREE.Shape;
    if (letter === 'H')
      face = shape([
        [-a, 0], [-a + t, 0], [-a + t, 5.7], [a - t, 5.7], [a - t, 0], [a, 0], [a, h], [a - t, h], [a - t, 8.3], [-a + t, 8.3], [-a + t, h], [-a, h],
      ]);
    else if (letter === 'L')
      face = shape([
        [-a, 0], [a, 0], [a, t], [-a + t, t], [-a + t, h], [-a, h],
      ]);
    else if (letter === 'Y')
      face = shape([
        [-a, h], [-a + 3.4, h], [0, 8.4], [a - 3.4, h], [a, h], [t / 2, 5.3], [t / 2, 0], [-t / 2, 0], [-t / 2, 5.3],
      ]);
    else if (letter === 'W')
      face = shape([
        [-a, h], [-a + 3, h], [-4.3, 4], [-1.6, h], [1.6, h], [4.2, 4], [a - 3, h], [a, h], [5.8, 0], [2.9, 0], [0, 9], [-2.9, 0], [-5.9, 0],
      ]);
    else {
      face = curve(0);
      face.holes.push(curve(t));
    }
    const turn = [0.16, 0.04, 0.07, -0.03, -0.08, -0.07, 0, 0.045, 0.13][i];
    const lean = [-0.018, 0.014, -0.014, -0.032, 0.032, 0.024, -0.017, 0.022, -0.025][i];
    const place = (g: THREE.BufferGeometry) => g.rotateZ(lean).rotateY(turn).translate(x, y, z);
    panels.push(place(plate(face, 0.14, -0.14, 0xf1f0e9, 14).rotateY(Math.PI).translate(0, 0, -0.14)));
    // Narrow raised folds stop at the cut edge, including the inside of each O.
    const lines = [face, ...face.holes].map((p) => p.getPoints(14));
    for (let u = -a + 0.14; u < a; u += 0.29) {
      const ys: number[] = [];
      for (const loop of lines)
        loop.forEach((p, j) => {
          const q = loop[(j + 1) % loop.length];
          if ((p.x > u) !== (q.x > u)) ys.push(p.y + ((q.y - p.y) * (u - p.x)) / (q.x - p.x));
        });
      ys.sort((a, b) => a - b);
      for (let j = 1; j < ys.length; j += 2) {
        const length = ys[j] - ys[j - 1];
        if (length > 0.12) panels.push(place(block(0.036, length - 0.08, 0.035, -u, (ys[j] + ys[j - 1]) / 2, -0.145, 0xe1e0d9)));
      }
    }
    // Short rails behind the sheets stop at the outline of each stroke.
    for (const v of [0.64, 3.76, 6.58, 9.42, 13.06]) {
      const xs: number[] = [];
      for (const loop of lines) loop.forEach((p, j) => {
        const q = loop[(j + 1) % loop.length];
        if ((p.y > v) !== (q.y > v)) xs.push(p.x + (q.x - p.x) * (v - p.y) / (q.y - p.y));
      });
      xs.sort((a, b) => a - b);
      for (let j = 1; j < xs.length; j += 2) {
        const w = xs[j] - xs[j - 1] - 0.11;
        if (w > 0) steel.push(place(block(w, 0.085, 0.14, -(xs[j] + xs[j - 1]) / 2, v, 0.054, 0x888576)));
      }
    }
    // The steel uprights are inset on the round letters and stop short of the curved edge.
    for (const u of letter === 'L' ? [a - 1.1, -a + 1.2] : letter === 'Y' ? [0, -4, 4] : [-a + 1.8, a - 1.8]) {
      const top = letter === 'Y' && u === 0 ? 7.35 : letter === 'L' && u < 0 ? 2.2 : letter === 'O' || (letter === 'D' && u < 0) ? 11.55 : 13.35;
      steel.push(place(block(0.2, top + 10, 0.24, u, (top - 10) / 2, 0.1, 0x68675e)));
      for (const v of [1.7, 6.9, 11.4]) {
        if (v > top) break;
        steel.push(place(block(0.4, 0.35, 0.056, u, v, 0.33, 0x727163)));
        for (const side of [-1, 1]) steel.push(place(dye(new THREE.CylinderGeometry(0.043, 0.043, 0.06, 6).rotateX(tau / 4).translate(u + side * 0.13, v, 0.38), 0xc4bfae)));
      }
      if (top > 4) {
        steel.push(place(strut([u, top - 1, 0.18], [u, -10, 6.3], 0.098, 0x706c62)));
        for (const v of [0, 4, 8]) {
          if (v >= top - 1) continue;
          const d = 6.12 * (top - 1 - v) / (top + 9);
          steel.push(place(strut([u, v, 0.16], [u, v, 0.18 + d], 0.06, 0x928d80)));
        }
      }
    }
    for (const v of [1.7, 6.9, 11.4]) {
      const short = letter === 'L' && v > 2;
      const width = short ? 2.5 : letter === 'Y' ? 8.22 : letter === 'O' || letter === 'D' ? w - 3.48 : w - 1.9;
      steel.push(place(block(width, 0.13, 0.17, short ? a - 1.35 : 0, v, 0.23, 0x817e71)));
    }
  });
  return group(made(panels, 'paint'), made(steel, 'steel'));
}

const studio: P2[] = [
  [-32.2, -15.5], [-6, -15.5], [6, -15], [14, -14], [22.9, -14], [22.9, 20.5], [18, 20.5], [18, 11.4], [12, 11.4], [6, 18.9], [-5, 18.9], [-12, 11.7], [-32.2, 11.7],
];
// The red beacon spells HOLLYWOOD in Morse, one tenth of a second per dot.
const morse =
  ['....', '---', '.-..', '.-..', '-.--', '.--', '---', '---', '-..']
    .map((c) =>
      c
        .split('')
        .map((s) => (s === '.' ? '1' : '111'))
        .join('0'),
    )
    .join('000') + '0000000';

function capitolRecords() {
  const walls = new Facade(), enamel: Parts = [], metal: Parts = [], glass: Parts = [], lamps: Parts = [];
  const white = 0xeeeae1, charcoal = 0x323432, silver = 0xb3b6b2;
  walls.ring(studio, 0.3, 7.8, { style: 'bands', colour: 0xbdb7a7, bay: 2.4, floor: 3.75, above: true });
  enamel.push(prism(studio, -2.7, 0.48, 0x716b63).scale(1.003, 1, 1.003), prism(studio, 7.5, 8, ivory).scale(1.008, 1, 1.008), prism(studio, 3.8, 4.2, white).scale(1.004, 1, 1.004));
  walls.ring(ngon(14.26, 48), 0.4, 4.55, { style: 'glass', colour: 0x566468, bay: 1.9, floor: 4.2, above: true });
  // Each office lights up separately, even where its windows span several facets.
  const ring = ngon(14.25, 48);
  for (let i = 0; i < 48; i += 3) {
    const office = [ring[i], ring[i + 1], ring[i + 2], ring[(i + 3) % 48], [0, 0] as P2];
    walls.ring(office, 4.5, 46.2, { style: 'bands', colour: 0x363d40, bay: 1.87, floor: 3.475, above: true, skip: [3, 4], seed: i * 0.147 });
  }
  enamel.push(dye(rod(14.32, 14.32, 3, 0, -2.4, 0, 64), 0x57534a));
  // Deep vertical fins on the studio windows, below the projecting slab of the tower.
  for (const [x, z, span, n, turn] of [[-19.1, -15.5, 26.2, 11, 0], [-32.2, -1.9, 27.2, 11, Math.PI / 2], [22.9, 3.25, 34.5, 14, -Math.PI / 2]]) {
    for (let i = 0; i <= n; i++) {
      const u = (i / n - 0.5) * span;
      metal.push(block(0.094, 7.3, 0.36, u, 4, -0.09, silver).rotateY(turn).translate(x, 0, z));
    }
    enamel.push(block(span + 0.3, 0.29, 0.81, 0, 7.77, -0.24, white).rotateY(turn).translate(x, 0, z));
  }
  // The white porcelain sunshades turn down at the lip.
  for (let i = 0; i <= 12; i++) {
    const y = 4.5 + i * 3.475;
    enamel.push(lathe([[14, y - 0.29], [15.52, y - 0.32], [15.52, y + 0.17], [14, y + 0.32]], white, 80));
    metal.push(lathe([[14.18, y - 0.44], [15.43, y - 0.44], [15.43, y - 0.31]], charcoal, 80));
  }
  enamel.push(dye(rod(15.51, 15.51, 0.51, 0, 46.28, 0, 80), ivory), dye(rod(8.8, 8.8, 3.2, 0, 46.7, 0, 48), 0xbab6a7));
  metal.push(dye(rod(13.4, 13.4, 2.86, 0, 46.75, 0, 80), charcoal), dye(rod(13.57, 13.57, 0.16, 0, 49.57, 0, 80), silver));
  for (let i = 0; i < 24; i++) metal.push(block(0.14, 44, 0.2, 0, 24, 14.23, silver).rotateY((tau * i) / 24));
  // The folded concrete canopy runs out to Vine Street.
  const fold: P2[] = [];
  for (let i = 0; i <= 10; i++) fold.push([-6.5 + 1.3 * i, 4.05 + (i % 2) * 0.72]);
  enamel.push(plate(shape([...fold, ...fold.map(([x, y]): P2 => [x, y - 0.22]).reverse()]), 7.5, -20.2, white));
  for (const s of [-1, 1]) {
    metal.push(strut([s * 4.8, -2, -19], [s * 5.2, 4, -19], 0.12, charcoal), strut([s * 4.8, -2, -19], [s * 2.6, 4.02, -19], 0.1, charcoal));
    lamps.push(block(0.18, 0.08, 5, s * 2.6, 3.81, -17.2, white));
  }
  enamel.push(block(11, 2.9, 4, 0, -0.87, -15, 0x9d9788), steps(11, 1.3, 0.6, 4, ivory).translate(0, 0, -18.3));
  glass.push(block(9.5, 3.68, 3.14, 0, 2.31, -14.68, 0x4e666e));
  for (let i = -4; i <= 4; i++) metal.push(block(0.11, 3.7, 0.19, i * 1.18, 2.32, -16.32, silver));
  for (const y of [0.7, 3.1, 3.89]) metal.push(block(9.55, 0.1, 0.2, 0, y, -16.34, silver));
  for (const s of [-1, 1]) {
    for (const x of [0.16, 2.2]) metal.push(block(0.06, 0.83, 0.15, x * s, 1.7, -16.44, silver));
    for (let i = 0; i < 3; i++) {
      const z = s * (3.2 + i * 3.4);
      metal.push(block(3.5, 1.45, 2.9, -22, 8.71, z, 0x898b85), dye(rod(1.13, 1.13, 0.16, -22, 9.41, z, 20), charcoal));
      for (let k = -3; k <= 3; k++) metal.push(block(2, 0.065, 0.065, -22, 9.57, z + k * 0.24, silver));
    }
  }
  // The studio end walls carry narrow strips of fluted concrete.
  for (const [x, span] of [[-26.94, 10.6], [19.15, 7.4]]) {
    const z = x < 0 ? -15.79 : -14.29;
    enamel.push(block(span, 8.02, 0.36, x, 4, z + 0.14, 0xd2c9b6));
    for (let j = 0; j < span - 0.18; j += 0.18) enamel.push(block(0.082, 8.09, 0.14, x - span / 2 + 0.1 + j, 4, z, ivory));
  }
  for (let i = 0; i < 16; i++) metal.push(block(1.3, 0.56, 1.9, 0, 49.93, 10.7, silver).rotateY((i * tau) / 16));
  metal.push(dye(rod(1.15, 0.52, 5, 0, 49.7, 0, 20), silver), dye(rod(0.51, 0.095, 21.6, 0, 54.65, 0, 16), white));
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) metal.push(strut([s * 3.1, 49.85, t * 3.1], [0, 56, 0], 0.085, silver));
    for (const x of [2.6, 5.2]) metal.push(strut([s * 4.8, 0, -19], [s * x, 3.96, -16.35], 0.08, charcoal));
  }
  for (const y of [54.7, 61.7, 68.7]) {
    const r = 0.66 - (y - 54.7) / 53;
    metal.push(dye(rod(r, r, 0.32, 0, y, 0, 12), charcoal));
  }
  for (let j = 0; j < 48; j++) {
    const a = tau * j / 48;
    metal.push(block(0.05, 1.04, 0.064, 0, 50.21, 12.65, silver).rotateY(a));
  }
  for (const y of [50.14, 50.7]) metal.push(dye(new THREE.TorusGeometry(12.65, 0.039, 4, 64).rotateX(tau / 4).translate(0, y, 0), silver));
  const beacon = lights([dye(new THREE.SphereGeometry(0.32, 10, 8).translate(0, 76.4, 0), 0xff1812)], 0xff1508);
  beacon.name = 'beacon';
  const names = [0, tau / 2].map((a) => {
    const word = lettering('CAPITOL RECORDS', 30, 2.75, white, 13.46);
    word.rotation.y = a;
    word.position.y = 48.23;
    word.userData.lamp = true;
    word.material.emissive.set(white);
    return word;
  });
  return group(walls.mesh(), made(enamel, 'paint'), made(metal, 'paint'), made(glass, 'glass'), lights(lamps, 0xffe9b7), beacon, ...names);
}

const hallPlan: P2[] = [
  [-69, -26], [-61, -21], [-48, -17], [-38, -20], [-34, -37], [-14, -43], [14, -42], [24, -40], [51, -41], [51, -12], [60, -12], [60, -31], [71, -31], [71, 48], [-59, 48], [-59, 42], [-43, 42], [-43, 31], [-59, 26], [-59, 15], [-44, 11], [-49, 6], [-68, 7],
];

function disney() {
  const sails: Parts = [], stone: Parts = [], trim: Parts = [], glass: Parts = [], lightsOn: Parts = [], walls = new Facade();
  const zinc = 0xc7c5be, silver = 0xe2e1dc, dark = 0x445055;
  // Join two swept edges. The wall bows out between them, then folds back to the roof.
  function sheet(a: P3, b: P3, c: P3, d: P3, curve: number, rise: number, belly: number, depth: number) {
    const dx = b[0] - a[0], dz = b[2] - a[2], span = Math.hypot(dx, dz), nx = dz / span, nz = -dx / span;
    const point = (u: number, v: number, w: number): P3 => {
      const bend = 4 * u * (1 - u), push = (1 - w) * (curve * bend * (0.28 + 0.72 * v) + belly * 4 * v * (1 - v)) - depth * w;
      const mix = (i: number) => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (c[i] * (1 - u) + d[i] * u) * v;
      return [mix(0) + nx * push, mix(1) + v * (rise * bend - w * 1.2), mix(2) + nz * push];
    };
    function surface(n: number, m: number, at: (u: number, v: number) => P3, colour: number) {
      const pos: number[] = [],
        indices: number[] = [],
        uv: number[] = [];
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= m; j++) {
          const p = at(i / n, j / m);
          pos.push(...p);
          uv.push(((i / n) * span) / 3.1, p[1] / 1.2);
          if (i < n && j < m) {
            const k = i * (m + 1) + j, l = k + m + 1;
            indices.push(k, k + 1, l, l, k + 1, l + 1);
          }
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('panel', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(indices);
      g.computeVertexNormals();
      sails.push(dye(g, colour));
    }
    surface(24, 14, (u, v) => point(u, v, 0), silver);
    surface(24, 2, (u, v) => point(u, 1, v), zinc);
    surface(24, 1, (u, v) => point(u, 0, 1 - v), zinc);
    surface(24, 1, (u, v) => point(u, 1 - v, 1), zinc);
    for (const s of [0, 1]) surface(3, 14, (u, v) => point(s, v, s ? u : 1 - u), zinc);
  }
  // Auditorium and fly spaces, then the long ribbons on Grand Avenue.
  stone.push(prism(hallPlan, -5, 1.6, 0xbcb3a0));
  walls.ring(hallPlan, 1.6, 8.1, { style: 'glass', colour: 0x415761, bay: 2.1, floor: 3.4, above: true });
  trim.push(prism(hallPlan, 8.1, 8.6, zinc));
  trim.push(block(73, 19, 49, 1, 17.8, 0, 0x918f86), block(93, 9, 35, -5, 12.8, 4.5, 0x9a9b97));
  sheet([-38, 8, -19], [30, 8, -22], [-25, 39, -21], [43, 33, -19], 7, 4, 3, 31);
  sheet([27, 8, 14], [-38, 8, 11], [33, 36, 13], [-21, 38, 25], 7, 4, 4, 20);
  sheet([-35, 7, -34], [9, 8, -40], [-49, 34, -38], [11, 21, -38], 9, 5, -1.9, 16);
  sheet([3, 7, -39], [48, 8, -36], [7, 26, -40], [51, 18, -37], 5, 4, 3.7, 16);
  sheet([-11, 8, -28], [24, 8, -30], [-6, 27, -34], [33, 36, -31], 5, 4, 4, 14);
  sheet([49, 8, -39], [52, 8, 13], [56, 19, -39], [48, 32, 16], 5, 1, -3, 20);
  // First Street and the small theatre on the corner.
  sheet([-41, 7, 6], [-38, 7, -26], [-50, 27, 9], [-52, 35, -36], 5, 4, -2.7, 21);
  sheet([-66, 7, 4], [-65, 7, -22], [-63, 22, 8], [-70, 27, -31], 5, 4, 2, 18);
  sheet([-66, 6, -21], [-51, 7, -15], [-70, 27, -31], [-47, 15, -17], 3, -2, 1.5, 9);
  sheet([-57, 8, 26], [-56, 8, 16], [-59, 20, 34], [-55, 25, 10], 5, 4, 1, 20);
  sheet([-36, 7, 31], [-38, 7, 8], [-26, 34, 35], [-50, 28, 4], 3, 2, 4, 17);
  sheet([32, 8, 29], [-35, 8, 28], [36, 25, 32], [-21, 32, 31], 6, 3, -3, 17);
  // Thin overlapping folds close the ends of the higher ribbons.
  sheet([31, 8, -15], [34, 8, 23], [45, 31, -17], [31, 29, 26], 5, 3, 1.4, 12);
  sheet([-53, 8, -17], [-36, 8, -24], [-60, 22, -26], [-40, 29, -30], 2, -2, -1.3, 13);
  // The lobby glass turns across the corner beneath the overhanging steel.
  glass.push(prism([[-50, -16], [-35, -35], [-15, -30], [-17, -7]], 1.4, 17.85, 0x537282));
  stone.push(steps(19, 7, 1.68, 10, 0xccc3b0).translate(0, 0, -7).rotateY(0.86).translate(-43, 0, -26));
  for (let i = -6; i <= 6; i++) {
    const x = i * 1.7;
    trim.push(block(0.12, 16.4, 0.54, x, 9.7, -0.07, dark).rotateY(0.89).translate(-42.6, 0, -25.6));
  }
  for (const y of [2, 5, 9, 13, 17.86]) trim.push(block(21, 0.19, 0.27, 0, y, -0.26, dark).rotateY(0.89).translate(-42.6, 0, -25.6));
  for (let i = -8; i <= 8; i++) {
    trim.push(block(0.18, 7.1, 0.32, i * 2, 4.9, -43.11, zinc));
    lightsOn.push(block(0.1, 0.09, 1.6, i * 2, 8.13, -43.65, ivory));
  }
  stone.push(steps(29, 3.6, 1.7, 10, 0xcac1b1).translate(0, 0, -48.15), block(34.2, 4.1, 1.72, 0, -0.54, -43.77, 0xaba492));
  for (const x of [-13.95, -6, 6, 13.95]) {
    trim.push(strut([x, 1.04, -48.05], [x, 2.72, -44.54], 0.049, dark));
    for (const [z, y] of [[-48, 0.53], [-46.3, 1.37], [-44.59, 2.14]]) trim.push(block(0.07, 1.19, 0.07, x, y, z, dark));
  }
  // Pairs of glass doors in the shaded Grand Avenue frontage.
  for (let i = -3; i <= 3; i++) {
    const x = 4 * i;
    trim.push(block(3.98, 0.15, 0.29, x, 4.75, -43.21, silver), block(3.98, 0.16, 0.29, x, 2, -43.21, silver));
    for (const s of [-1, 1]) {
      trim.push(block(0.058, 0.78, 0.13, x + s * 0.19, 3.12, -43.42, dark),
        block(0.094, 0.083, 0.37, x + s * 0.19, 3.44, -43.24, dark), block(0.094, 0.083, 0.37, x + s * 0.19, 2.8, -43.24, dark),
        strut([x + s * 1.8, 7.9, -43.16], [x + s * 1.8, 5.14, -44.94], 0.042, dark));
    }
  }
  trim.push(block(28.9, 0.13, 2.35, 0, 5.08, -44.14, zinc));
  trim.push(block(34, 0.34, 3.4, 0, 8.32, -43, zinc), block(34, 0.36, 3.4, 0, 1.53, -43, zinc));
  glass.push(block(34, 6.8, 1.6, 0, 4.8, -42.29, 0x647c87));
  stone.push(block(34, 4, 2.7, 0, -0.55, -42, 0xbcb3a0));
  // A shallow fan of steel over the doors at First and Grand.
  const lobby = (g: THREE.BufferGeometry) => g.rotateY(0.89).translate(-42.6, 0, -25.6);
  trim.push(lobby(prism([[-11, 1], [-10, -3], [4, -6], [11, -2], [11, 1]], 5.6, 6.02, silver)));
  for (const x of [-6, -3, 0, 3, 6]) {
    glass.push(lobby(block(2.87, 3.65, 0.36, x, 3.48, -0.62, 0x47646c)));
    for (const u of [-1.43, 0, 1.43]) trim.push(lobby(block(0.1, 3.83, 0.15, x + u, 3.54, -0.83, 0x907a62)));
    for (const y of [1.85, 3.13, 5.34]) trim.push(lobby(block(2.99, 0.13, 0.19, x, y, -0.85, zinc)));
    lightsOn.push(lobby(block(2.32, 0.06, 0.21, x, 5.58, -2.5, ivory)));
  }
  const name = lettering('WALT DISNEY CONCERT HALL', 15, 0.94, 0x35383b);
  name.rotation.y = 0.89;
  name.position.set(-43.48, 7.3, -26.31);
  trim.push(lobby(block(16.2, 1.32, 0.37, 0, 7.3, -0.89, silver)));
  // Recessed back of the small hall beside the rooftop garden.
  for (const x of [-43, 32]) {
    glass.push(block(16.8, 6.5, 0.27, x, 12.45, 22, 0x486671));
    for (let i = -4; i <= 4; i++) trim.push(block(0.16, 7.5, 0.48, x + i * 2.05, 12.45, 22.05, zinc));
    trim.push(block(17.3, 0.27, 2.6, x, 15.82, 22.7, silver));
  }
  // The children's amphitheatre opens out like a fan on the garden deck.
  const fan = (r: number, t: number): P2 => [42 + r * Math.cos(t), 19 + r * Math.sin(t)];
  stone.push(dye(rod(5, 5, 0.57, 42, 8.52, 19, 32), 0xb3a392));
  for (let i = 0; i < 10; i++) {
    const r = 5.8 + i * 0.91;
    for (const a of [-0.58, 0.18, 0.94]) {
      const arc = (radius: number) => Array.from({ length: 8 }, (_, j) => fan(radius, a + j * 0.1));
      stone.push(prism([...arc(r), ...arc(r + 0.902).reverse()], 8.58, 9.13 + i * 0.42, 0xc6bcad));
      trim.push(prism([...arc(r + 0.1), ...arc(r + 0.62).reverse()], 9.12 + i * 0.42, 9.23 + i * 0.42, 0xb18460));
    }
  }
  sheet([43, 8.5, 15], [39, 8.5, 24], [48, 14, 15], [42, 17, 28], 1.5, 1.1, -2.2, 6);
  // Garden above the garage on the Hope Street side.
  for (const x of [-32, -14, 4, 22, 40]) {
    stone.push(block(14, 0.88, 6, x, 8.95, 43, 0xd1c3ad));
    trim.push(block(13.4, 0.14, 5.5, x, 9.44, 43, 0x63804a));
    for (const u of [-4, 0, 4]) {
      const h = 2.7 + Math.sin(x + u) * 0.63;
      trim.push(dye(rod(0.18, 0.12, h, x + u, 9.5, 43, 7), 0x796349), dye(new THREE.IcosahedronGeometry(1.97, 1).scale(1, 1.25, 1).translate(x + u, 9.67 + h, 43), u ? 0x4a652f : 0x6e813b));
    }
  }
  for (let k = 0; k <= 32; k++) trim.push(block(0.09, 1.23, 0.09, k * 4 - 58, 9.15, 47.8, dark));
  for (const y of [8.92, 9.32, 9.76]) trim.push(block(128.2, 0.07, 0.1, 6, y, 47.8, dark));
  const steel = made(sails, 'steel'), mat = steel.material as THREE.MeshStandardMaterial;
  // Panel joints follow each bent surface, fading to solid silver at a distance.
  const before = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => 'brushedPanels';
  mat.onBeforeCompile = (shader, r) => {
    before.call(mat, shader, r);
    shader.vertexShader = 'attribute vec2 panel; varying vec2 seams;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nseams=panel;');
    shader.fragmentShader =
      'varying vec2 seams;\n' +
      shader.fragmentShader.replace(
        'diffuseColor.rgb = tone;',
        `
      vec2 edge = abs(fract(seams + .5) - .5) / max(fwidth(seams),vec2(.0001));
      float joint = 1. - smoothstep(.0, .85, min(edge.x,edge.y));
      tone *= (1. - joint*.32*close_) * (.94 + .08*h21(floor(seams)));
      vec3 refl = inverseTransformDirection(reflect(-normalize(vViewPosition), normalize(vNormal)), viewMatrix);
      float horizon = smoothstep(-.38, .25, refl.y);
      tone *= mix(vec3(.50,.49,.47),vec3(1.04,1.07,1.1),horizon);
      sMetal=.71; sRough=.285 + .08*h21(floor(seams));
      diffuseColor.rgb = tone;`,
      );
  };
  return group(walls.mesh(), steel, made(stone, 'concrete'), made(trim, 'paint'), made(glass, 'glass'), lights(lightsOn, 0xffd095), name);
}

const civicPlan: P2[] = [
  [-65.8, -38.3], [-17.6, -38.3], [-17.6, -41.4], [17.6, -41.4], [17.6, -38.3], [65.8, -38.3], [65.8, 39], [-65.8, 39],
];

function cityHall() {
  const walls = new Facade(), terra: Parts = [], tile: Parts = [], brass: Parts = [], glass: Parts = [], lamps: Parts = [];
  const lime = 0xdcd3c3, pale = 0xefe6d5, buff = 0xc6bba8, granite = 0x9d9284, bronzeGreen = 0x445048;
  const windows = { style: 'plaster', colour: lime, bay: 3.3, floor: 4.15, above: true } as const;
  terra.push(prism(civicPlan, -4, 1.65, granite).scale(1.002, 1, 1.002), prism(civicPlan, 1.48, 2.17, buff), prism(civicPlan, 19.24, 20.2, ivory));
  walls.ring(civicPlan, 2.17, 10.2, { ...windows, style: 'hall', bay: 4.8, colour: buff }).ring(civicPlan, 10.2, 19.24, { ...windows, bay: 2.4 });
  // A low stone balustrade caps the long podium.
  for (const s of [-1, 1]) {
    const z = s * 38.6 + 0.35;
    terra.push(block(131.9, 0.36, 0.7, 0, 21.3, z, pale), block(0.7, 0.36, 77.4, 65.56 * s, 21.3, 0.35, pale));
    for (let i = -14; i <= 14; i++) terra.push(block(0.86, 0.83, 0.79, i * 4.67, 20.98, z, ivory));
    for (let i = -7; i <= 7; i++) terra.push(block(0.79, 0.83, 0.86, s * 65.56, 20.98, 0.35 + 4.82 * i, ivory));
  }
  for (const [y, h, e, c] of [
    [10.2, 0.6, 0.5, lime], [18.8, 0.3, 0.66, buff], [19.6, 0.52, 1.4, pale], [20.34, 0.6, 0.4, lime],
  ]) {
    terra.push(block(131.6 + e, h, 77.3 + e, 0, y, 0.35, c));
  }
  // Lanterns on the two stair cheeks, in bronze cages.
  for (const s of [-1, 1]) {
    const x = s * 16.37;
    terra.push(block(1.76, 0.68, 1.84, x, 2.08, -52.41, pale));
    brass.push(dye(rod(0.46, 0.26, 0.34, x, 2.4, -52.41), bronze), dye(rod(0.19, 0.13, 1.13, x, 2.68, -52.41), bronze),
      dye(rod(0.49, 0.38, 0.15, x, 3.79, -52.41), bronze), dye(rod(0.53, 0.09, 0.35, x, 5.02, -52.41), bronze));
    lamps.push(dye(rod(0.35, 0.45, 1.13, x, 3.92, -52.41), ivory));
    for (let i = 0; i < 8; i++) {
      const a = tau * i / 8, u = Math.cos(a), v = Math.sin(a);
      brass.push(strut([x + u * 0.36, 3.89, -52.41 + v * 0.36], [x + u * 0.46, 5.1, -52.41 + v * 0.46], 0.043, bronze));
    }
  }
  // The long tiled roofs end against the cruciform shaft.
  for (const s of [-1, 1]) {
    const x = s * 30.15;
    walls.ring(rect(40.5, 20.5, x, 0), 20.4, 42.4, { ...windows, bay: 2.89, floor: 3.67 });
    terra.push(block(40.9, 0.56, 21, x, 41.5, 0, buff), block(41.1, 0.62, 21.4, x, 42.3, 0, pale));
    tile.push(prism(rect(41.1, 21.6, x, 0), 42.51, 46.5, 0x8a4936, rect(29.8, 0.42, x - 5.55 * s, 0)));
    for (const z of [-10.25, 10.25]) for (let j = 0; j < 13; j++) terra.push(block(0.36, 21.1, 0.34, x + (j - 6) * 40.5 / 14, 31, z, ivory));
    for (const z of [-38.35, 39])
      for (let i = 0; i <= 10; i++) {
        const u = s * (17.6 + i * 4.79);
        terra.push(block(0.74, 16.9, 0.62, u, 10.63, z, ivory), block(1, 0.46, 0.8, u, 18.66, z, pale));
      }
    for (const z of [-23, 23]) {
      terra.push(block(10.7, 2.1, 12, s * 48, 21.5, z, buff));
      tile.push(prism(rect(11.3, 12.6, s * 48, z), 22.46, 24.42, 0x914f39, rect(1.2, 4, s * 48, z)));
    }
  }
  // The shorter stem of the T faces Main Street.
  walls.ring(rect(20.4, 13, 0, 21), 20.4, 42.4, { ...windows, floor: 3.67, bay: 2.9, skip: [0] });
  terra.push(block(21, 0.55, 13.6, 0, 41.5, 21, buff), block(21.6, 0.62, 14, 0, 42.3, 21, pale));
  tile.push(prism(rect(21.6, 14.1, 0, 21), 42.51, 46.5, 0x8a4936, rect(0.41, 5.9, 0, 17.6)));
  for (const s of [-1, 1]) {
    // The side walls have the same deep reveals as the wings.
    for (let k = -7; k <= 7; k++) {
      const z = 0.35 + k * 77.3 / 16;
      terra.push(block(0.63, 16.8, 0.68, s * 65.8, 10.56, z, ivory), block(0.86, 0.6, 0.91, s * 65.8, 18.62, z, pale));
    }
    for (const z of [-38.35, 39]) for (let i = 0; i < 10; i++) {
      const x = s * (20 + i * 4.79);
      terra.push(block(4.13, 0.28, 0.55, x, 10.67, z, pale));
      for (const u of [-1, 1]) terra.push(block(0.27, 0.81, 0.55, x + u * 1.68, 10.03, z, buff));
    }
  }
  // Recessed bronze doors and deep arched reveals on the Main Street side.
  function arcade(n: number, w: number, spring: number, h: number, z: number, y: number, turn: number) {
    const r = w * 0.39;
    const opening = new THREE.Shape();
    opening.moveTo(-w / 2, 0);
    opening.lineTo(-r, 0);
    opening.lineTo(-r, spring);
    opening.absarc(0, spring, r, Math.PI, 0, true);
    opening.lineTo(r, 0);
    opening.lineTo(w / 2, 0);
    opening.lineTo(w / 2, h);
    opening.lineTo(-w / 2, h);
    const arch = plate(opening, 1.25, -0.12, ivory, 9);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * w, put = (g: THREE.BufferGeometry) => g.translate(x, y, z).rotateY(turn);
      terra.push(put(arch.clone()), put(block(w * 0.3, 0.32, 1.57, w / 2, spring, 0.46, pale)));
      glass.push(put(block(w - 0.07, h - 0.1, 0.14, 0, h / 2, 1.03, 0x314043)));
      for (const u of [-0.5, 0, 0.5]) brass.push(put(block(0.11, spring + r, 0.18, u * r, (spring + r) / 2, 0.91, bronzeGreen)));
      for (const v of [0.4, spring * 0.64, spring]) brass.push(put(block(w * 0.8, 0.15, 0.21, 0, v, 0.9, bronzeGreen)));
    }
  }
  arcade(7, 4.65, 7.4, 10.05, -40.16, -0.18, Math.PI);
  terra.push(block(32.8, 4, 1.5, 0, -2, 39.62, granite));
  terra.push(block(33.6, 1.1, 3, 0, 10, 39.2, pale));
  // Spring Street stairs and the fluted entrance piers.
  terra.push(steps(31, 11.6, 6.3, 36, buff).translate(0, 0, -53), block(35.2, 8.5, 4, 0, 2, -40, granite), block(36, 1.38, 5.8, 0, 18.9, -40.2, lime), block(36.9, 0.51, 6.25, 0, 19.71, -40.2, pale));
  for (const s of [-1, 1]) {
    terra.push(plate(shape([[41, -2], [53.2, -2], [53.2, 1.8], [41, 7.15]]), 1.7, s * 16.36 - 0.85, ivory).rotateY(Math.PI / 2));
    brass.push(strut([s * 7, 1, -52.9], [s * 7, 7.3, -41.4], 0.07, bronze));
    for (let i = 0; i < 7; i++) brass.push(block(0.09, 1.1, 0.09, s * 7, 0.58 + i * 1.05, -52.9 + i * 1.91, bronze));
  }
  for (let i = -3; i <= 3; i++) {
    const x = i * 4.91;
    terra.push(block(1.54, 12.6, 2, x, 12.38, -42, ivory), block(1.92, 0.81, 2.4, x, 6.72, -42, buff), block(1.94, 0.53, 2.38, x, 17.97, -42, pale));
    for (let j = -2; j <= 2; j++) terra.push(block(0.12, 10.7, 0.14, x + j * 0.28, 12.42, -43, pale));
    if (i === 3) continue;
    const u = x + 2.455;
    for (const side of [-1, 1]) {
      brass.push(block(1.49, 3.65, 0.19, u + side * 0.8, 8.22, -41.84, 0x52422d));
      for (const y of [7.14, 8.28, 9.42]) brass.push(block(1.24, 0.9, 0.14, u + side * 0.8, y, -41.98, 0x765c39), block(1, 0.65, 0.12, u + side * 0.8, y, -42.07, 0x493b29));
      brass.push(block(0.09, 0.92, 0.24, u + side * 0.25, 7.97, -42.18, 0xbc9a60));
    }
    glass.push(block(3.62, 12, 0.22, u, 12.26, -41.51, 0x34342d));
    for (const v of [-1.1, 0, 1.1]) brass.push(block(0.12, 11.8, 0.24, u + v, 12.2, -41.73, bronze));
    for (const y of [6.7, 10.1, 11, 14, 17]) brass.push(block(3.56, 0.14, 0.22, u, y, -41.86, bronze));
    lamps.push(block(3.16, 0.09, 0.3, u, 18.14, -42.5, ivory));
  }
  for (const [w, d, h] of [
    [20.5, 31.7, 110], [31.7, 20.5, 98.5],
  ]) {
    const start = w > 21 ? 42 : 20.4;
    walls.ring(rect(w, d), start, h, { ...windows, style: 'piers', bay: 2.94, floor: 4.2, colour: ivory });
    terra.push(block(w + 0.42, 0.83, d + 0.42, 0, h - 0.37, 0, pale));
    for (const side of [-1, 1])
      for (let i = -3.5; i <= 3.5; i++) {
        const k = i * 2.93, x = w > 21 ? (side * w) / 2 : k, z = w > 21 ? k : (side * d) / 2;
        terra.push(block(0.62, h - start + 1, 0.62, x, (h + start + 1) / 2, z, pale), block(0.94, 3.2, 0.94, x, h - 1.15, z, ivory));
      }
  }
  terra.push(block(21.3, 1, 21.3, 0, 110, 0, ivory), block(20.3, 11.8, 20.3, 0, 104.36, 0, lime));
  for (let k = 0; k < 4; k++) {
    arcade(7, 2.86, 6.1, 8.6, -10.34, 111, (k * tau) / 4);
    for (let j = -3; j <= 3; j++) {
      glass.push(block(1.28, 8.6, 0.23, j * 2.88, 104.17, -10.21, 0x384246).rotateY((k * tau) / 4));
      terra.push(block(0.61, 9, 0.6, (j + 0.5) * 2.88, 115.1, -10.28, pale).rotateY((k * tau) / 4));
    }
  }
  for (const [w, y, h, c] of [
    [22.2, 110.77, 1.3, pale], [21.2, 119.57, 0.75, buff], [21.8, 120.2, 0.6, pale], [20.2, 121, 1.2, ivory], [17.5, 122, 1.1, lime],
  ])
    terra.push(block(w, h, w, 0, y, 0, c));
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      for (const [x, z, y] of [
        [14.94, 9.59, 98.5], [9.59, 14.94, 110], [9.54, 9.54, 121.5],
      ]) {
        terra.push(block(1.9, 4, 1.9, x * s, y - 0.45, z * t, ivory), block(1.36, 1.48, 1.36, x * s, y + 1.72, z * t, pale), prism(rect(1.51, 1.51, x * s, z * t), y + 2.4, y + 3.2, buff, rect(0.45, 0.45, x * s, z * t)));
      }
    }
  for (let i = 0; i < 12; i++) {
    const w = 15.6 - i * 1.06, y = 122.5 + i * 1.15;
    terra.push(prism(rect(w, w), y, y + 1.16, ivory, rect(w - 0.24, w - 0.24)));
  }
  terra.push(block(3.1, 0.68, 3.1, 0, 136.55, 0, buff), block(3.45, 0.42, 3.45, 0, 138.19, 0, pale));
  lamps.push(block(2.52, 1.2, 2.52, 0, 137.42, 0, ivory));
  for (const s of [-1, 1]) for (const t of [-1, 1]) terra.push(block(0.4, 1.22, 0.4, s * 1.23, 137.42, t * 1.23, pale));
  return group(walls.mesh(), made(terra, 'ashlar'), made(tile, 'tiles'), made(glass, 'glass'), made(brass, 'paint'), lights(lamps, 0xffd69a));
}

const axle = 14.9, radius = 12.36;
function pacificWheel() {
  const frame: Parts = [], base: Parts = [], truss: Parts = [], bulbs: Parts = [], wood: Parts = [];
  const white = 0xf4f1e9, yellow = 0xffb51c, blue = 0x21869c, red = 0xe63a25;
  const at = (i: number, r: number, z: number): P3 => [r * Math.cos((tau * i) / 40), r * Math.sin((tau * i) / 40), z];
  for (const s of [-1, 1]) {
    const z = s * 1.54;
    const sector: Parts = [];
    for (const r of [10.25, 11.27, radius]) sector.push(strut(at(0, r, z), at(1, r, z), 0.086, white));
    sector.push(strut(at(0, 1, z), at(0, radius, z), 0.096, white), strut(at(0, 10.25, z), at(1, 11.27, z), 0.05, white), strut(at(0, radius, z), at(1, 11.27, z), 0.05, white), strut(at(0, 1.35, z), at(1, 10.25, z), 0.037, white));
    const spoke = join(sector);
    const strip = join([block(10.95, 0.185, 0.07, 6.35, 0, z + 0.1 * s, white), strut(at(0, 11.32, z + s * 0.09), at(1, 11.32, z + s * 0.09), 0.065, white)]);
    for (let i = 0; i < 40; i++) {
      truss.push(spoke.clone().rotateZ((tau * i) / 40));
      bulbs.push(strip.clone().rotateZ((tau * i) / 40));
      if (i % 2 === 0) truss.push(strut(at(i, radius, 0), at(i, radius, z), 0.11, white));
    }
    truss.push(dye(new THREE.CylinderGeometry(1.42, 1.42, 0.5, 40).rotateX(tau / 4).translate(0, 0, z), yellow));
    for (const k of [-1, 1]) {
      const p: P3 = [k * 7.1, 0.7, s * 2.95],
        q: P3 = [0, axle, s * 2.15];
      frame.push(dye(bar(p, q, 0.41, 0.32, 8), white), strut([k * 3.8, 0.65, s * 3.05], [0, axle, s * 2.2], 0.16, white), block(1.3, 1.4, 1.18, k * 7, 0.88, s * 2.96, blue));
    }
    frame.push(strut([-5.04, 4.7, 2.72 * s], [5.04, 4.7, 2.72 * s], 0.14, white));
    base.push(block(17, 0.68, 0.52, 0, 0.56, s * 3.1, blue));
    for (let i = -17; i <= 17; i++) if (Math.abs(i) > 4) frame.push(block(0.055, 1.04, 0.055, i * 0.48, 1.34, s * 3.07, white));
    for (const k of [-1, 1]) for (const y of [1.06, 1.85]) frame.push(block(5.95, 0.076, 0.085, k * 5.28, y, s * 3.07, white));
  }
  // Gussets and anchor bolts at the four feet of the A-frames.
  for (const s of [-1, 1]) for (const k of [-1, 1]) {
    const x = s * 7, z = k * 2.96;
    frame.push(block(1.21, 0.13, 1.1, x, 1.62, z, white));
    for (const u of [-1, 1]) for (const v of [-1, 1])
      frame.push(dye(rod(0.075, 0.075, 0.11, x + 0.51 * u, 1.68, z + 0.45 * v, 6), 0x8d989a));
  }
  // Gates and handrails at both loading platforms.
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) {
      const x = k * 2.14;
      frame.push(strut([x, 1.14, s * 4.45], [x, 1.91, s * 3.14], 0.053, white));
      for (const [z, y] of [[4.45, 0.02], [3.15, 0.81]]) frame.push(dye(rod(0.069, 0.069, 1.14, x, y, s * z), white));
      frame.push(block(1.88, 0.21, 0.12, 1.09 * k, 1.77, s * 3.14, blue), block(1.88, 0.076, 0.11, 1.09 * k, 1.04, s * 3.14, white));
      for (let i = 0; i < 8; i++) frame.push(block(0.054, 0.69, 0.064, k * (0.18 + 0.26 * i), 1.37, s * 3.14, white));
    }
    for (let i = 0; i < 12; i++) {
      const angle = i * tau / 12;
      frame.push(dye(new THREE.CylinderGeometry(0.064, 0.064, 0.16, 6).rotateX(tau / 4).translate(0.51 * Math.cos(angle), axle + 0.51 * Math.sin(angle), s * 2.73), yellow));
    }
  }
  frame.push(dye(bar([0, axle, -2.63], [0, axle, 2.63], 0.62, 0.62, 24), blue));
  for (const s of [-1, 1]) frame.push(dye(new THREE.SphereGeometry(0.67, 16, 8).scale(1, 1, 0.44).translate(0, axle, s * 2.58), red));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const a = (tau * i) / 16;
      bulbs.push(dye(new THREE.SphereGeometry(0.105, 6, 4).translate(1.06 * Math.sin(a), 1.06 * Math.cos(a), s * 1.82), yellow));
    }
    for (let i = -7; i <= 7; i++) frame.push(block(0.06, 1, 0.06, s * 8.24, 1.36, i * 0.42, white));
    for (const y of [1.06, 1.85]) frame.push(block(0.08, 0.08, 6.17, s * 8.24, y, 0, white));
  }
  base.push(block(17, 3.3, 6.2, 0, -0.89, 0, 0x525456));
  for (let i = -21; i <= 21; i++) wood.push(block(0.388, 0.12, 6.2, i * 0.395, 0.8, 0, 0xbb9169));
  for (const s of [-1, 1])
    wood.push(steps(4.5, 1.4, 0.86, 5, 0xaf8660).translate(0, 0, -4.51).rotateY(s < 0 ? 0 : Math.PI));
  // A line of bulbs on the edge of the loading deck.
  const deck: Parts = [];
  for (const s of [-1, 1]) for (let i = -16; i <= 16; i++) {
    if (Math.abs(i) < 5 || Math.abs(i) > 13) continue;
    deck.push(dye(new THREE.SphereGeometry(0.076, 7, 5).translate(i * 0.48, 0.6, 3.37 * s), 0xffedbb));
  }
  const leds = lights(bulbs, 0xffffff), display = leds.material as THREE.MeshStandardMaterial;
  const clock = { value: 0 };
  display.onBeforeCompile = (shader) => {
    shader.uniforms.phase = clock;
    shader.vertexShader = 'varying vec2 wheel;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwheel=position.xy;');
    shader.fragmentShader =
      'varying vec2 wheel; uniform float phase;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      float a=atan(wheel.y,wheel.x),r=length(wheel);
      float wave=3.*a+r*.55-phase;
      totalEmissiveRadiance *= pow(.5+.5*cos(vec3(wave,wave-2.1,wave-4.2)),vec3(2.))*(.72+.28*cos(r*2.-phase*2.));`,
      );
  };
  const wheel = group(made(truss, 'paint'), leds);
  wheel.name = 'wheel';
  wheel.position.y = axle;
  wheel.userData.clock = clock;
  // Both the seats and their suspension arms stay upright as the axle turns.
  const tub: Parts = [
    lathe(
      [
        [0, -1.51], [0.86, -1.51], [1.07, -1.36], [1.12, -0.66], [1.15, -0.61], [1.1, -0.53], [1, -0.54], [0.97, -1.31], [0, -1.31],
      ],
      white,
      14,
    ),
    dye(rod(0.46, 0.46, 0.21, 0, -1.34, 0, 12), 0xc27230),
  ];
  const fittings: Parts = [];
  for (const s of [-1, 1]) {
    fittings.push(strut([0, 0, s * 1.14], [0, -1.36, s * 0.97], 0.068, white), strut([0, 0, s * 1.14], [0, 0, s * 1.47], 0.097, white));
  }
  fittings.push(lathe([[1.02, -0.97], [0.66, -0.97], [0.66, -1.33]], 0xffedc7, 14));
  fittings.push(dye(new THREE.TorusGeometry(1.13, 0.055, 5, 14).rotateX(tau / 4).translate(0, -0.56, 0), white));
  for (const s of [-1, 1]) {
    fittings.push(strut([0, 0, s * 1.12], [-0.43, -0.59, s * 1.02], 0.046, white), strut([0, 0, s * 1.12], [0.43, -0.59, s * 1.02], 0.046, white));
  }
  const cabins = new THREE.InstancedMesh(join(tub), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, side: THREE.DoubleSide }), 20);
  const rails = new THREE.InstancedMesh(join(fittings), new THREE.MeshStandardMaterial({ vertexColors: true }), 20);
  for (let i = 0; i < 20; i++) cabins.setColorAt(i, new THREE.Color([red, yellow, 0xfb7225, yellow, 0xce2443][i % 5]));
  for (const mesh of [cabins, rails]) {
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.name = 'cabins';
  }
  const all = group(wheel, made(frame, 'paint'), made(base, 'concrete'), made(wood, 'wood'), cabins, rails, lights(deck, 0xffad42));
  spin(all, 0, 0);
  return all;
}

const pivot = new THREE.Matrix4();
function spin(o: THREE.Object3D, time: number, night: number) {
  const wheel = o.getObjectByName('wheel')!, angle = (time * tau) / 27;
  wheel.rotation.z = angle;
  wheel.userData.clock.value = time * 1.6;
  shine(o, night, 3.7);
  flood(o, night, 0xffeace, 0.13, 10);
  for (const mesh of o.children)
    if (mesh instanceof THREE.InstancedMesh) {
      for (let i = 0; i < 20; i++) {
        const a = (i * tau) / 20 + angle;
        mesh.setMatrixAt(i, pivot.makeTranslation(radius * Math.cos(a), axle + radius * Math.sin(a), 0));
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
}

export const LOSANGELES: Landmark[] = [
  {
    name: 'Griffith Observatory',
    lat: 34.118213,
    lon: -118.300371,
    look: 0,
    clear: 28,
    body: [[griffithPlan[0], [-5, -26.7], [-5, -33.6], [5, -33.6], [5, -26.7], ...griffithPlan.slice(1)]],
    build: griffith,
    move(o, _, night) {
      flood(o, night, 0xffdeac, 0.57);
      shine(o, night);
    },
  },
  { name: 'Hollywood Sign', lat: 34.134115, lon: -118.32155, look: 181, build: hollywood },
  {
    name: 'Capitol Records Building',
    lat: 34.103155,
    lon: -118.326368,
    look: 270,
    clear: 19,
    body: [[...studio.slice(0, 2), [-5.5, -19.1], [5.5, -19.1], ...studio.slice(2)]],
    build: capitolRecords,
    move(o, time, night) {
      flood(o, night, 0xffe1bc, 0.095, 18);
      shine(o, night, 1.7);
      shine(o.getObjectByName('beacon')!, morse[Math.floor(time * 10) % morse.length] === '1' ? 1 : 0, 5);
    },
  },
  {
    name: 'Walt Disney Concert Hall',
    lat: 34.055424,
    lon: -118.249883,
    look: 128,
    clear: 58,
    body: [[...hallPlan.slice(0, 2), [-54.8, -23.2], [-42, -38], hallPlan[4], [-14.5, -43], [-14.5, -48.15], [14.5, -48.15], [14.5, -42], ...hallPlan.slice(7)]],
    build: disney,
    move(o, _, night) {
      flood(o, night, 0xffd9ab, 0.42, 22);
      shine(o, night);
    },
  },
  {
    name: 'Los Angeles City Hall',
    lat: 34.053693,
    lon: -118.24277,
    look: 308,
    clear: 32,
    body: [[civicPlan[0], civicPlan[1], [-17.6, -53], [17.6, -53], ...civicPlan.slice(4, 7), [17, 39], [17, 40.4], [-17, 40.4], [-17, 39], civicPlan[7]]],
    build: cityHall,
    move(o, _, night) {
      flood(o, night, 0xfff2db, 0.52, 180);
      shine(o, night);
    },
  },
  {
    name: 'Pacific Wheel, Santa Monica Pier',
    lat: 34.008227,
    lon: -118.497835,
    look: 90,
    clear: 7,
    body: [
      [
        [-8.5, -3.2], [-2.25, -3.2], [-2.25, -4.5], [2.25, -4.5], [2.25, -3.2], [8.5, -3.2], [8.5, 3.2], [2.25, 3.2], [2.25, 4.5], [-2.25, 4.5], [-2.25, 3.2], [-8.5, 3.2],
      ],
    ],
    build: pacificWheel,
    move: spin,
  },
];
