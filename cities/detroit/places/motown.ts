import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, flood, group, join, lights, made, prism, rect, shine, type Parts } from '../../../src/landmarks/kit';

const white = 0xfcfaf3, trim = 0xeeeae1, blue = 0x214f96, navy = 0x122d55, iron = 0x24272b;
const red = 0x854b39, stone = 0xb8b2a4, roof = 0x32353c, left = 5.3, right = -4.85;

// Plain type above the window and an original record sleeve behind the centre mullion.
function display() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 768; c.height = 576;
  const circle = (x: number, y: number, r: number, fill: string) => {
    g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  };
  g.fillStyle = '#193b52'; g.fillRect(0, 104, 768, 472);
  for (let i = 7; i >= 0; i--) circle(547, 340, 207 + 28 * i, i % 2 ? '#579196' : '#e6d6aa');
  for (let i = 0; i < 7; i++) circle(547, 340, 208 - i * 21, i % 2 ? '#263444' : '#1b2432');
  circle(547, 340, 77, '#d79e4f'); circle(547, 340, 8, '#242938');
  for (let i = 0; i < 5; i++) { g.fillStyle = '#d6ad6a'; g.fillRect(36 + i * 21, 245 - i * 20, 9, 190 + i * 40); }
  // Sky reflected in the glass, falling away towards the bottom of the display.
  const sky = g.createLinearGradient(0, 104, 0, 576);
  sky.addColorStop(0, '#c2d4e033'); sky.addColorStop(0.64, '#b5c7d612'); sky.addColorStop(1, '#24313a33');
  g.fillStyle = sky; g.fillRect(0, 104, 768, 472);
  g.fillStyle = '#fffdf5'; g.fillRect(0, 0, 768, 104);
  g.shadowColor = '#29374390'; g.shadowOffsetY = 3; g.shadowBlur = 2;
  g.font = 'bold 91px Arial, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#1b568f';
  g.fillText('Hitsville U.S.A.', 384, 85, 716);
  const face = (w: number, h: number, y: number, z: number, a: number, b: number) => {
    const p = new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(left, y, z), uv = p.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setY(i, 1 - (uv.getY(i) ? a : b) / c.height);
    return p;
  };
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const o = new THREE.Mesh(join([face(6.13, 0.76, 4.55, -12.82, 4, 100), face(3.77, 2.09, 2.68, -12.35, 109, 571)]),
    new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xfff5df, roughness: 0.37 }));
  o.userData.ownMap = o.userData.lamp = true;
  return o;
}

// Short sprays of foliage, tightly clipped by the steps, looser over the bed.
function planting() {
  const p: number[] = [], rgb: number[] = [], leaf = new THREE.Color();
  let seed = 17;
  const next = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function shrub(x: number, z: number, height: number, width: number) {
    for (let i = 0; i < 155 * height; i++) {
      const a = i * 2.4, c = Math.cos(a), s = Math.sin(a), h = next(), y = 0.14 + h * height;
      const r = width * (0.65 + next() * 0.35) * (height > 1 ? 1 - 0.83 * h : Math.sqrt(1 - h * h));
      const u = x + c * r, v = z + s * r;
      leaf.set(height > 1 ? 0x49613d : next() < 0.16 ? 0x99603a : 0x748444).multiplyScalar((0.48 + h) * (0.65 + next() * 0.6));
      for (let j = -2; j <= 2; j++) {
        const b = a + j * 0.88, l = 0.08 + next() * 0.09, dx = Math.cos(b) * l, dz = Math.sin(b) * l;
        const rise = next() * 0.18 - 0.04, mx = u + dx * 0.52, mz = v + dz * 0.52, my = y + rise * 0.5 + 0.03;
        p.push(u, y, v, mx - dz * 0.3, my, mz + dx * 0.3, u + dx, y + rise, v + dz,
          u + dx, y + rise, v + dz, mx + dz * 0.3, my, mz - dx * 0.3, u, y, v);
        for (const shade of [0.29, 0.87, 1.24, 1.24, 1, 0.29]) rgb.push(leaf.r * shade, leaf.g * shade, leaf.b * shade);
      }
    }
  }
  for (const s of [-1, 1]) {
    shrub(left + s * 1.94, -14.05, 1.13, 0.41);
    for (let i = 0; i < 4; i++) shrub(left + s * (2.42 + i * 0.42), -13.96, 0.38 + next() * 0.22, 0.38);
  }
  for (let i = 0; i < 10; i++) shrub(-4.63 - i * 0.48, -13.94, 0.38 + next() * 0.25, 0.39);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3)); g.computeVertexNormals();
  return made([g], 'grass');
}

function museum() {
  const paint: Parts = [], brick: Parts = [], slate: Parts = [], walls: Parts = [], cement: Parts = [], glass: Parts = [], lamps: Parts = [];
  // The rails and windows use hundreds of short lengths. Unpack the box only once.
  const cube = box(1, 1, 1).toNonIndexed(), at = new THREE.Matrix4();
  cube.deleteAttribute('uv');
  const block = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    cube.clone().applyMatrix4(at.makeScale(w, h, d).setPosition(x, y, z));
  const put = (p: Parts, colour: number, w: number, h: number, d: number, x: number, y: number, z: number) =>
    p.push(dye(block(w, h, d, x, y, z), colour));
  const line = (x: number, y: number, z: number, u: number, v: number, t: number, r: number, colour = iron) =>
    paint.push(dye(bar([x, y, z], [u, v, t], r, r, 6), colour));

  // The sash sits behind the casing. Turn the whole opening together for the side and rear walls.
  function sash(x: number, y: number, z: number, w: number, h: number, colour: number, turn = 0, fixed = false) {
    const pane = (p: Parts, c: number, a: number, b: number, d: number, u: number, v: number, t: number) =>
      p.push(dye(block(a, b, d, u, v, -t).rotateY(turn).translate(x, y, z), c));
    // Bury the glass edges under the trim so they never share its outer faces.
    pane(glass, 0x8595a8, w - 0.12, h - 0.12, 0.05, 0, 0, 0.02);
    for (const s of [-1, 1]) {
      pane(paint, colour, 0.085, h, 0.14, s * (w - 0.085) / 2, 0, 0.06);
      pane(paint, colour, w - 0.17, 0.08, 0.13, 0, s * (h - 0.08) / 2, 0.06);
    }
    if (fixed) return; // The three fixed panes share one sill around the bay.
    pane(paint, colour, w - 0.17, 0.045, 0.065, 0, 0, 0.087);
    pane(cement, trim, w + (colour === blue ? 0 : 0.03), 0.08, 0.23, 0, -h / 2 - 0.04, 0.1);
  }

  // Both roofs flare out over a broad white soffit. The back of each dormer meets the slope.
  function house(x: number, w: number, z: number, y: number, back: number, colour: number) {
    const studio = x === left, middle = (back + z) / 2, depth = back - z;
    put(studio ? walls : brick, colour, w, y + 0.45, depth, x, y / 2 - 0.375, middle);
    put(paint, trim, w + 0.09, 0.23, depth + 0.08, x, y - 0.38, middle);
    put(paint, white, w + 1.56, 0.13, depth + 1.56, x, y - 0.2, middle);
    put(paint, trim, w + 1.63, 0.075, depth + 1.63, x, y - 0.098, middle);
    const skirt = rect(w - 1.05, depth - 1.05, x, middle);
    slate.push(prism(rect(w + 1.49, depth + 1.49, x, middle), y - 0.06, y + 0.52, roof, skirt),
      prism(skirt, y + 0.52, y + 2.75, roof, rect(0.09, depth - w, x, middle)));
    const dz = z + 0.35;
    put(paint, white, 3.05, 1.32, 2.36, x, y + 0.98, dz + 1.18);
    put(paint, trim, 3.1, 0.068, 0.14, x, y + 0.5, dz - 0.04);
    put(paint, trim, 3.64, 0.12, 2.69, x, y + 1.68, dz + 0.92);
    put(slate, roof, 3.69, 0.055, 2.74, x, y + 1.765, dz + 0.92);
    for (const dx of [-0.82, 0, 0.82]) {
      put(paint, 0xcac8bf, 0.68, 0.83, 0.05, x + dx, y + 1.03, dz - 0.02);
      for (const s of [-1, 1]) {
        put(paint, white, 0.03, 0.83, 0.04, x + dx + s * 0.113, y + 1.03, dz - 0.06);
        put(paint, white, 0.68, 0.03, 0.045, x + dx, y + 1.03 + s * 0.138, dz - 0.065);
      }
    }
    const sign = studio ? 1 : -1;
    for (const v of [-8.7, -6, -5, -1.8, 1.1]) {
      sash(x + sign * w / 2, y - 1.52, v, 0.94, 1.52, trim, -sign * Math.PI / 2);
      if (v !== -5) sash(x + sign * w / 2, 2.51, v, 0.94, 1.66, trim, -sign * Math.PI / 2);
    }
    for (const dx of [-2.45, -0.5, 0.5, 2.45]) sash(x + dx, y - 1.56, back, 0.94, 1.48, trim, Math.PI);
    for (const s of [-1, 1]) {
      const u = x + s * (w / 2 + 0.036);
      line(u, 0.18, z + 0.07, u, y - 0.76, z + 0.07, 0.043, trim);
      line(u, y - 0.76, z + 0.07, u + s * 0.67, y - 0.26, z + 0.07, 0.043, trim);
    }
  }
  house(left, 8, -11.8, 7.04, 3.3, white);
  house(right, 8.9, -11.1, 6.76, 3.85, red);

  // Low rear rooms, with a further bay in the middle. The upstairs link spans an open gate.
  const rear: [number, number][] = [[-9.3, 3.85], [-9.3, 10.6], [-2.6, 10.6], [-2.6, 13.4], [3, 13.4],
    [3, 10.6], [9.3, 10.6], [9.3, 3.3], [1.3, 3.3], [1.3, 2], [-0.4, 2], [-0.4, 3.85]];
  walls.push(prism(rear, -0.6, 3.66, 0xd5cfc0));
  paint.push(prism(rear, 3.66, 3.83, 0x858681));
  for (const [i, [x, z]] of rear.entries()) {
    const [u, v] = rear[(i + 1) % rear.length];
    if (z > 4 || v > 4) put(paint, 0xbab8ae, Math.abs(x - u) + 0.12, 0.14, Math.abs(z - v) + 0.12, (x + u) / 2, 3.87, (z + v) / 2);
  }
  for (const s of [-1, 1]) {
    for (const v of [5.7, 8.7]) sash(s * 9.3, 2.3, v, 1.82, 0.91, trim, -s * Math.PI / 2);
    for (const u of [4.55, 7.35]) sash(s * u, 2.3, 10.6, 1.86, 0.91, trim, Math.PI);
    put(paint, navy, 0.95, 2.2, 0.09, 0.2 + 0.49 * s, 1.1, 13.43);
    put(glass, 0x65747c, 0.59, 0.72, 0.05, 0.2 + 0.49 * s, 1.61, 13.5);
  }
  put(paint, trim, 2.6, 0.12, 0.88, 0.2, 2.47, 13.8);
  put(walls, trim, 1.7, 2.62, 5.4, 0.45, 4.83, -6.2);
  put(paint, white, 1.7, 0.13, 5.77, 0.45, 6.205, -6.2);
  put(paint, navy, 1.2, 2.5, 0.13, 0.45, 1.25, 1.96);
  put(glass, 0x8a948f, 0.86, 1.21, 0.06, 0.45, 1.55, 1.87);
  put(lamps, white, 0.24, 0.075, 0.24, 0.45, 3.49, -8.1);
  for (const x of [-0.31, 1.21]) {
    put(paint, iron, 0.07, 1.64, 0.07, x, 0.8, -11.4);
    for (const y of [0.13, 1.26, 1.55]) put(paint, iron, 0.04, 0.04, 1.84, x, y, -10.48);
    for (let j = 1; j <= 10; j++) put(paint, iron, 0.024, 1.4, 0.024, x, 0.83, -11.4 + j * 0.18);
  }

  function steps(x: number, z: number, w: number) {
    for (let j = 0; j < 5; j++) {
      const h = 0.18 * (j + 1), riser = h - 0.052, v = z - 1.395 + j * 0.31;
      put(cement, 0xa6a094, w, riser + 0.38, 0.31, x, (riser - 0.38) / 2, v);
      put(cement, stone, w + 0.03, 0.052, 0.35, x, h - 0.026, v - 0.02);
    }
    for (const s of [-1, 1]) {
      const u = x + (w / 2 - 0.07) * s;
      line(u, 0.98, z - 1.55, u, 1.88, z, 0.034);
      for (let j = 0; j < 5; j++) {
        const v = z - 1.49 + j * 0.31;
        line(u, 0.18 * (j + 1), v, u, 1.015 + 0.18 * j, v, j ? 0.017 : 0.032);
      }
      line(u, 1.08, z, u, 1.88, z, 0.032);
    }
  }

  // The two light strips in the plaza lead to the steps. Stop short of the boulevard walk.
  const edges = [-9.4, -6.75, -4.3, -1.9, 0, 1.9, 3.85, 6.75, 9.4];
  for (let i = 1; i < edges.length; i++) for (let j = 0; j < 6; j++) {
    const a = edges[i - 1], b = edges[i], tint = i === 3 || i === 7 ? 0xa49c8b : (i + j) % 3 ? 0x87837c : 0x817d76;
    put(cement, tint, b - a - 0.018, 0.12, 1.49, (a + b) / 2, -0.034, -15.7 - j * 1.5);
  }
  for (const [x, w] of [[2.575, 2.55], [8.025, 2.55], [-6.8, 5]]) {
    put(cement, 0x573f31, w, 0.23, 1.2, x, 0.015, -13.94);
    put(cement, stone, w, 0.24, 0.09, x, 0.04, -14.57);
  }

  // A single flight serves both doors. The blue hoods have open fans and struts under the corners.
  put(paint, navy, 8, 1.53, 1.6, left, 0.195, -12.6);
  put(cement, 0xddd5c5, 8.06, 0.12, 1.65, left, 1.02, -12.625);
  steps(left, -13.4, 2.9);
  for (const s of [-1, 1]) {
    const x = left + s * 3.05;
    put(paint, navy, 1.07, 2.31, 0.12, x, 2.235, -11.85);
    put(paint, blue, 0.92, 2.23, 0.075, x, 2.195, -11.91);
    put(paint, stone, 0.86, 0.26, 0.03, x, 1.26, -11.96);
    put(paint, stone, 0.086, 0.32, 0.018, x + 0.36, 2.05, -11.955);
    line(x + 0.36, 1.95, -12, x + 0.36, 2.15, -12, 0.02);
    for (const y of [1.95, 2.15]) line(x + 0.36, y, -12, x + 0.36, y, -11.95, 0.02);
    if (s < 0) {
      paint.push(dye(box(0.265, 0.265, 0.042).rotateZ(Math.PI / 4).translate(x, 2.9, -11.96), navy));
      glass.push(dye(box(0.208, 0.208, 0.045).rotateZ(Math.PI / 4).translate(x, 2.9, -11.99), 0xb6c4c8));
    }
    put(paint, blue, 1.43, 0.075, 0.115, x, 3.6, -12.72);
    for (const e of [-1, 1]) {
      paint.push(dye(box(1.16, 0.105, 1.04).rotateZ(-e * 0.56).translate(x + 0.48 * e, 3.79, -12.3), blue));
      put(paint, navy, 0.087, 0.68, 0.11, x + e * 0.67, 3.19, -11.85);
      line(x + e * 0.67, 2.94, -11.85, x + e * 0.67, 3.59, -12.66, 0.044, blue);
      for (const k of [0.12, 0.29]) line(x + k * e, 3.6, -12.72, x + 1.38 * k * e, 4.09 - 0.87 * k, -12.72, 0.04, blue);
    }
    const end = left + s * 3.93, start = left + s * 1.38;
    for (const y of [1.73, 1.88]) {
      put(paint, iron, 2.55, 0.04, 0.046, (end + start) / 2, y, -13.4);
      put(paint, iron, 0.046, 0.04, 1.6, end, y, -12.6);
    }
    for (let j = 1; j <= 13; j++) put(paint, iron, 0.03, 0.81, 0.03, start + j * (end - start) / 13, 1.48, -13.4);
    for (let j = 1; j < 8; j++) put(paint, iron, 0.03, 0.81, 0.03, end, 1.48, -13.4 + 0.2 * j);
  }
  sash(7.35, 5.47, -11.8, 0.86, 1.68, blue);
  for (const x of [2.38, 3.39, 4.4]) {
    sash(x, 5.47, -11.8, 1, 1.68, blue);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
      put(paint, i % 2 ? 0x878581 : 0xb3b1a9, 0.051, 1.52, 0.024, x + s * (0.39 - 0.05 * i), 5.47, -11.86);
  }
  put(paint, navy, 4.2, 3.04, 0.54, left, 2.6, -12.06);
  for (const s of [-1, 1]) put(paint, blue, 0.19, 3.08, 0.74, left + s * 1.99, 2.62, -12.17);
  put(paint, blue, 4.34, 0.15, 0.92, left, 4.065, -12.24);
  put(paint, trim, 3.81, 0.065, 0.24, left, 1.595, -12.37);
  for (let i = -7; i <= 7; i++) for (const y of [1.2, 1.44]) put(glass, 0x809598, 0.235, 0.219, 0.08, left + i * 0.25, y, -12.35);
  put(paint, iron, 0.053, 2.1, 0.045, left, 2.68, -12.4);
  put(paint, blue, 4.12, 0.12, 0.72, left, 3.84, -12.16);
  put(lamps, white, 3.71, 0.043, 0.061, left, 3.759, -12.43);
  put(paint, 0x867d6d, 6.2, 0.82, 0.16, left, 4.55, -12.72);
  for (const s of [-1, 1]) line(left + s * 2.82, 4.16, -12.68, left + s * 2.82, 4.37, -11.8, 0.023, trim);

  // Brick porch, with a balcony carried on square piers and a projecting bay behind the rail.
  put(brick, red, 8.9, 1.56, 2.2, right, 0.18, -12.2);
  put(cement, stone, 8.95, 0.12, 2.23, right, 1.02, -12.215);
  steps(-3.1, -13.3, 1.76);
  for (const x of [-4.13, -2.07]) {
    put(brick, red, 0.34, 1.26, 0.4, x, 0.48, -14.6);
    put(cement, trim, 0.41, 0.08, 0.45, x, 1.15, -14.6);
  }
  for (const x of [-8.9, -5.3, -0.85]) {
    put(brick, red, 0.43, 2.57, 0.43, x, 2.365, -12.98);
    put(cement, trim, 0.55, 0.11, 0.55, x, 3.665, -12.98);
    put(paint, white, 0.13, 0.9, 0.13, x, 4.43, -13.16);
    put(paint, white, 0.17, 0.07, 0.17, x, 4.905, -13.16);
  }
  put(brick, red, 5.2, 0.76, 0.29, -6.7, 1.46, -12.97);
  put(cement, stone, 5.24, 0.09, 0.36, -6.7, 1.885, -12.97);
  put(paint, trim, 9.1, 0.2, 2.31, right, 3.82, -12.255);
  put(paint, white, 9.22, 0.095, 2.37, right, 3.965, -12.285);
  for (const y of [4.08, 4.81]) {
    put(paint, trim, 8.05, 0.07, 0.08, -4.875, y, -13.16);
    for (const x of [-8.9, -0.85]) put(paint, trim, 0.08, 0.07, 2.04, x, y, -12.1);
  }
  for (let i = 1; i < 44; i++) put(paint, white, 0.043, 0.7, 0.043, -8.9 + i * 8.05 / 44, 4.45, -13.16);
  for (const x of [-8.9, -0.85]) for (let i = 1; i < 11; i++) put(paint, white, 0.043, 0.7, 0.043, x, 4.45, -13.16 + 0.185 * i);
  sash(-2.54, 5.2, -11.1, 0.94, 1.73, trim);
  const bay: [number, number][] = [[-8.57, -11.08], [-7.47, -11.68], [-5.87, -11.68], [-4.77, -11.08]];
  const ledge: [number, number][] = [[-8.88, -11.08], [-7.51, -11.84], [-5.83, -11.84], [-4.46, -11.08]];
  paint.push(prism(bay, 4, 6.27, trim), prism(ledge, 4.32, 4.4, white), prism(ledge, 6.27, 6.5, trim));
  for (let i = 1; i < bay.length; i++) {
    const [x, z] = bay[i - 1], [u, v] = bay[i];
    sash((x + u) / 2, 5.33, (z + v) / 2, Math.hypot(u - x, v - z) - 0.2, 1.86, white, Math.atan2(z - v, u - x), true);
  }
  for (const x of [-2.5, -4.34, -6.31]) {
    sash(x, 2.49, -11.1, 1.13, 1.74, trim);
    for (let j = -2; j <= 2; j++) {
      put(paint, trim, 0.025, 1.57, 0.04, x + j * 0.174, 2.49, -11.18);
      if (j) put(paint, trim, 1, 0.029, 0.035, x, 2.49 + j * 0.266, -11.205);
    }
  }
  put(paint, white, 1.29, 2.32, 0.13, -7.78, 2.24, -11.16);
  put(paint, navy, 1.06, 2.21, 0.08, -7.78, 2.19, -11.26);
  put(glass, 0x768388, 0.78, 1.31, 0.04, -7.78, 2.5, -11.31);
  for (const x of [-3.1, -7.78]) put(lamps, white, 0.26, 0.12, 0.26, x, 3.66, -12.52);

  return group(made(walls, 'stone'), made(brick, 'brick'), made(slate, 'slate'), made(paint, 'paint'),
    made(cement, 'concrete'), made(glass, 'glass'), lights(lamps, 0xffe2bb), display(), planting());
}

export default [
  {
    name: 'Motown Museum', lat: 42.364092, lon: -83.088406, look: 333.9, clear: 3,
    body: [[[-9.3, -14.5], [-9.3, 10.6], [-2.6, 10.6], [-2.6, 13.4], [3, 13.4], [3, 10.6], [9.3, 10.6],
      [9.3, -14.6], [6.75, -14.6], [6.75, -14.95], [3.85, -14.95], [3.85, -14.6], [1.3, -14.6],
      [1.3, 2], [-0.4, 2], [-0.4, -13.3], [-1.9, -13.3], [-1.9, -14.85], [-4.3, -14.85], [-4.3, -14.5]]],
    frontage: { width: 19, noParking: 16, level: [0, -5, 9.4, 19],
      free: [[-14.4, -30.1, 2.4], [19.1, -28.7, 1.2], [21.9, -34.1, 1.2]],
      lights: [[5.3, 3.9, -12.7, 12, 8, 0, -1, 1, 0.92, 0.8], [-3.1, 3.5, -12.8, 8, 7, 0, -1, 1, 0.8, 0.6]] },
    build: museum, move: (o, _time, night) => { flood(o, night, 0xffeddc, 0.17, 5); shine(o, night, 0.55); },
  },
] satisfies Landmark[];
