import * as THREE from 'three';
import type { Landmark } from './index';
import { bar, box, dye, Facade, flood, group, join, lights, made, ngon, type P2, type P3, type Parts, plate, prism, rect, rod, shine } from './kit';

const pi = Math.PI, tau = 2 * pi, ink = 0x242d31, ivory = 0xeee6d6, zinc = 0x979e9a, bronze = 0x504237, cedar = 0xaa7348;
// Copy just the position and normal buffers for the many short battens.
const cube = box(1, 1, 1).toNonIndexed();
function block(w: number, h: number, d: number, x: number, y: number, z: number, c = ivory) {
  const g = new THREE.BufferGeometry(), p = cube.attributes.position.array, a = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) {
    a[i] = p[i] * w + x; a[i + 1] = p[i + 1] * h + y; a[i + 2] = p[i + 2] * d + z;
  }
  g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('normal', cube.attributes.normal.clone());
  return dye(g, c);
}
const pipe = (a: P3, b: P3, r: number, c = ink, n = 6) => dye(bar(a, b, r, r, n), c);
const shape = (p: P2[]) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
const span = (n: number, width: number) => Array.from({ length: n }, (_, i) => (i / (n - 1) - 0.5) * width);

// Put all the lettering of a building in one draw.
class Signs {
  private faces: THREE.BufferGeometry[] = [];
  private canvas = document.createElement('canvas');
  constructor() { this.canvas.width = 1024; this.canvas.height = 512; }
  add(text: string, w: number, h: number, x: number, y: number, z: number, turn = 0, colour = '#fff0ce', font = 'Georgia') {
    const g = this.canvas.getContext('2d')!, i = this.faces.length;
    g.fillStyle = colour; g.font = 'bold 102px ' + font; g.textAlign = 'center';
    g.save(); g.translate(512, i * 128 + 100); g.scale(970 / g.measureText(text).width, 1); g.fillText(text, 0, 0); g.restore();
    const face = new THREE.PlaneGeometry(w, h).rotateY(pi + turn).translate(x, y, z), uv = face.attributes.uv;
    for (let j = 0; j < 4; j++) uv.setY(j, (3 - i + uv.getY(j)) / 4);
    this.faces.push(face);
  }
  mesh() {
    const map = new THREE.CanvasTexture(this.canvas);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    return new THREE.Mesh(join(this.faces), new THREE.MeshBasicMaterial({ map, alphaTest: 0.3 }));
  }
}

function lit(o: THREE.Object3D, _: number, night: number) {
  if (o.userData.night === night) return;
  o.userData.night = night;
  shine(o, night, 2.2);
  flood(o, night, 0xffd7a8, 0.32, 16);
}

// Freight tracks ran along Alaskan Way. The sheds project west, cut obliquely at the street.
function pier(id: number, lat: number, lon: number, look: number, clear: number, w: number, length: number, h: number, colour: number, trim: number, title: string): Landmark {
  const f = -length / 2, a = w / 2, slope = id === 59 ? 1.08 : 0.62, end = id === 55 || id === 57 ? 0 : slope;
  const plan: P2[] = [[-a, f + a * slope], [a, f - a * slope], [a, -f - a * end], [-a, -f + a * end]];
  function build() {
    const wood: Parts = [], frame: Parts = [], pane: Parts = [], roof: Parts = [], lamps: Parts = [], walls = new Facade(), signs = new Signs();
    const e = h - 5.6, b = w * 0.215, curved = id >= 57, edge = id === 57 ? 0xcda76a : ivory;
    walls.ring(rect(w, length), 0, e, { style: 'loft', colour, bay: 4.5, floor: e / 2, above: true, skip: [0] });
    walls.ring(rect(b * 2, length), e + 1.6, h - 2.1, { style: 'bands', colour: trim, bay: 1.55, floor: 2, above: true, skip: [0] });
    wood.push(block(w, 2.55, length, 0, -0.775, 0, bronze), block(w, e, 0.4, 0, e / 2, f + 0.2, colour),
      plate(shape([[-b, h - 2.2], [0, h], [b, h - 2.2]]), length, f, colour),
      block(b * 2, 3.91, 0.5, 0, h - 4.135, f + 0.235, colour));
    for (const s of [-1, 1]) {
      wood.push(plate(shape([[s * a, e], [s * b, e + 1.7], [s * b, e]]), length, f, colour));
      for (const [x, y, u, v] of [[0, h, b + 0.5, h - 2.22], [b, e + 1.8, a + 0.55, e]]) {
        const pitch = -s * Math.atan2(y - v, u - x), wide = Math.hypot(u - x, y - v);
        const slopePart = (d: number, t: number, z: number, c: number) => dye(box(wide + 0.08, t, d).rotateZ(pitch).translate(s * (x + u) / 2, (y + v) / 2, z), c);
        roof.push(slopePart(length + 1.1, 0.28, 0, 0x535354));
        for (const z of [f - 0.55, -f + 0.55]) frame.push(slopePart(0.24, 0.44, z, trim));
        for (const z of span(Math.round(length / 2), length)) roof.push(slopePart(0.055, 0.37, z, 0x737476));
      }
      frame.push(block(0.24, 0.26, length + 1, s * (a + 0.48), e - 0.15, 0, ink),
        block(0.26, 0.26, length, s * a, 4.1, 0, trim));
      for (const z of span(Math.round(length / 5), length)) wood.push(block(0.27, e, 0.22, s * a, e / 2, z, trim));
      for (const z of span(5, length - 1)) frame.push(block(0.16, e + 0.4, 0.17, s * (a + 0.25), e / 2 - 0.25, z, ink));
    }
    roof.push(block(0.36, 0.24, length + 1.2, 0, h + 0.1, 0, zinc));
    if (curved) {
      const front = new THREE.Shape();
      front.moveTo(-a, e - 0.4); front.lineTo(-a, e + 1.55); front.lineTo(-b, e + 1.55);
      front.lineTo(-b, h - 1.15); front.quadraticCurveTo(0, h + 2.5, b, h - 1.15);
      front.lineTo(b, e + 1.55); front.lineTo(a, e + 1.55); front.lineTo(a, e - 0.4);
      wood.push(plate(front, 1.1, f - 0.86, colour));
      const lip = front.getPoints(14).slice(1, -1);
      for (let i = 1; i < lip.length; i++) {
        const [x, y] = lip[i - 1], [u, v] = lip[i];
        frame.push(dye(box(Math.hypot(u - x, v - y) + 0.09, 0.26, 1.44).rotateZ(Math.atan2(v - y, u - x)).translate((x + u) / 2, (y + v) / 2, f - 0.44), trim));
      }
    }
    // The projecting shopfront has transoms, a recessed pair of doors and a row of sash windows.
    const n = id === 54 || id === 57 ? 9 : id === 56 ? 7 : 5, bay = (w - 0.8) / n;
    for (const x of span(n, bay * (n - 1))) {
      const door = Math.abs(x) < 0.1, low = door ? 0.1 : 0.8, width = bay - 0.42;
      pane.push(block(width, 3.72 - low, 0.12, x, (low + 3.72) / 2, f - 0.08, 0x426170));
      for (const s of [-1, 1]) {
        wood.push(block(0.24, 4.4, 0.5, x + s * width / 2, 2, f - 0.21, trim),
          block(0.44, 0.44, 0.62, x + s * width / 2, 0.24, f - 0.28, bronze));
        frame.push(block(0.07, 3.5 - low, 0.1, x + s * width / 4, (low + 3.5) / 2, f - 0.19, edge));
        if (door) frame.push(block(0.05, 0.78, 0.12, s * 0.16, 1.2, f - 0.29, 0xcdac6b));
      }
      for (const y of [low, 2.84, 3.74]) wood.push(block(width + 0.15, 0.14, 0.44, x, y, f - 0.24, trim));
      frame.push(block(0.1, 3.65 - low, 0.14, x, (low + 3.65) / 2, f - 0.18, trim));
      const y = e - 1.55, sw = width * (id === 55 ? 0.38 : id === 57 ? 0.52 : 0.71);
      wood.push(block(sw + 0.32, 1.99, 0.25, x, y, f - 0.11, trim), block(sw + 0.52, 0.18, 0.5, x, y - 1, f - 0.2, edge));
      pane.push(block(sw, 1.67, 0.1, x, y, f - 0.22, 0x65787b));
      frame.push(block(sw, 0.09, 0.12, x, y, f - 0.3, edge), block(0.08, 1.7, 0.12, x, y, f - 0.3, edge));
      if (!door && id !== 54 && id !== 59) {
        const cloth = id === 56 && x > 0 ? 0x983b2d : id === 55 ? 0x36596a : trim;
        frame.push(dye(box(bay - 0.09, 0.14, 1.94).rotateX(-0.34).translate(x, 4.03, f - 0.88), cloth),
          block(bay - 0.1, 0.31, 0.11, x, 3.57, f - 1.78, cloth));
        for (const s of [-1, 1]) frame.push(pipe([x + s * width / 2, 3, f - 0.4], [x + s * width / 2, 3.72, f - 1.7], 0.045));
      }
      if (id === 56 && x > 0) {
        wood.push(block(width + 0.4, 0.21, 1.02, x, 1.01, f - 0.5, cedar));
        frame.push(block(0.85, 1.16, 0.14, x - 1.15, 1.96, f - 0.42, ink));
        for (let j = 0; j < 6; j++) frame.push(block(j % 2 ? 0.55 : 0.68, 0.04, 0.02, x - 1.15, 1.67 + j * 0.14, f - 0.5, ivory));
      }
      if (!door && id !== 54 && id !== 59) lamps.push(block(0.68, 0.09, 0.28, x, 3.84, f - 0.73, 0xffd999));
      // Shades of the lap siding and the joint just under each board.
      for (let j = 0; j < 15; j++) {
        const cy = 4.72 + j * 0.21;
        if (cy < e) wood.push(block(bay, 0.035, 0.055, x, cy, f - 0.025, 0x74543d));
      }
    }
    if (id === 54 || id === 59) {
      const depth = id === 54 ? 2.8 : 4.4, count = id === 54 ? 7 : 5;
      roof.push(block(w + 0.6, 0.28, depth + 0.3, 0, 4.13, f - depth / 2, trim));
      for (const x of span(count + 1, w - 0.62)) {
        wood.push(block(0.36, 5.2, 0.42, x, 1.5, f - depth, trim), block(0.63, 1.6, 0.65, x, -0.05, f - depth, bronze));
        for (const s of [-1, 1]) if (x * s < a - 1) {
          wood.push(dye(box(0.27, 1.79, 0.33).rotateZ(-s * 0.82).translate(x + s * 0.6, 3.43, f - depth), trim));
        }
        if (id === 59) frame.push(pipe([x, 4.16, f - depth], [x, 6.72, f], 0.078, zinc));
        lamps.push(block(0.52, 0.14, 0.68, x, 3.93, f - depth * 0.5, ivory));
      }
    }
    if (id === 57 || id === 55) {
      const r = id === 57 ? 3.35 : 3, c = id === 57 ? 0x80321f : 0x413126;
      for (const s of [-1, 1]) {
        wood.push(block(0.58, 4.8, 2.9, s * r, 1.5, f - 1.4, c), block(0.86, 0.55, 3.1, s * r, 0.31, f - 1.46, bronze));
        for (const y of [0.92, 2.7, 3.66]) frame.push(block(0.68, 0.16, 3.2, s * r, y, f - 1.46, ink));
      }
      if (id === 57) {
        const arch = new THREE.Shape();
        arch.moveTo(-r - 0.34, 3.8); arch.quadraticCurveTo(0, 7.92, r + 0.34, 3.8);
        arch.lineTo(r - 0.31, 3.51); arch.quadraticCurveTo(0, 6.6, -r + 0.31, 3.51);
        wood.push(plate(arch, 3.05, f - 3, c));
        for (const x of span(25, 2 * r)) lamps.push(block(0.15, 0.15, 0.12, x, 5.47 - 0.144 * x * x, f - 3.06, 0xffce70));
      } else {
        wood.push(block(r * 2 + 1.1, 0.68, 3.17, 0, 3.98, f - 1.5, c));
        for (const x of [-3, 3]) frame.push(pipe([x, 4.32, f - 3], [x, 5.1, f - 0.1], 0.07, zinc));
      }
    }
    // Roof ventilators stand in pairs beside the high strip of glazing.
    for (const z of span(id === 55 ? 2 : 4, length * 0.7)) for (const s of [-1, 1]) {
      const x = s * (b + 2.6);
      frame.push(block(2.1, 1.48, 2.6, x, e + 1.16, z, zinc),
        dye(rod(0.54, 0.52, 1.15, x, e + 1.72, z, 12), zinc),
        dye(rod(0.76, 0.44, 0.27, x, e + 2.85, z, 12), ink));
    }
    // Mooring rings and flower troughs beside the shop windows.
    for (const s of [-1, 1]) {
      const x = s * (a - bay * 0.56);
      if (id === 56 && s > 0) continue;
      wood.push(block(bay * 0.81, 0.44, 0.63, x, 0.43, f - 0.68, bronze));
      for (const u of span(4, bay * 0.78)) frame.push(block(0.064, 0.51, 0.67, x + u, 0.43, f - 0.68, ink));
      for (let i = 0; i < 15; i++) {
        const u = x + (i / 14 - 0.5) * bay * 0.76, v = f - 0.69 + Math.sin(i * 2) * 0.19;
        wood.push(dye(new THREE.IcosahedronGeometry(1).scale(0.25, 0.23 + 0.13 * Math.cos(i * id), 0.2).translate(u, 0.73, v), [0x39432b, 0x6a7134, 0x535f2d, 0x8f5e2d][(i + id) % 4]));
      }
      for (const u of [-1, 1]) wood.push(block(0.2, 0.5, 0.45, x + u * bay * 0.29, 0.01, f - 0.68, ink));
      frame.push(dye(new THREE.TorusGeometry(0.15, 0.036, 5, 12).translate(s * (bay * 0.5 - 0.19), 1.24, f - 0.49), bronze));
    }
    // Pendants above the doors.
    for (const x of [-w * 0.405, w * 0.405]) {
      frame.push(pipe([x, 5, f], [x, 5, f - 1.48], 0.055, ink), dye(rod(0.36, 0.11, 0.3, x, 4.7, f - 1.48, 10), ink));
      lamps.push(dye(rod(0.25, 0.25, 0.14, x, 4.59, f - 1.48, 8), ivory));
    }
    wood.push(block(w + 0.1, 0.26, 0.64, 0, 4.45, f - 0.31, trim),
      block(w * 0.52, 0.34, 0.74, 0, 4.56, f - 0.36, bronze));
    if (id === 57) for (const x of [-9, 9]) frame.push(block(0.19, 0.22, 3, x, 5.85, f - 1.48, ink));
    const projection = id === 54 ? 2.83 : id === 59 ? 4.43 : id === 55 || id === 57 ? 3.14 : 0.77;
    const y = h - 2.24, z = f - (curved ? 1.05 : 0.33);
    wood.push(block(b * 1.6, 0.6, 0.42, 0, y, z + 0.26, bronze));
    for (const [label, width, height, cy, cz] of [['PIER ' + id, b * 1.64, 1.85, y, z], [id === 55 ? 'HARBOR CRUISES' : title, w * (id === 57 ? 0.65 : 0.51), 1.1, id === 57 ? 6.02 : 4.75, f - projection]] as const) {
      wood.push(block(width + 0.36, height + 0.28, 0.42, 0, cy, cz, edge), block(width + 0.19, height + 0.12, 0.16, 0, cy, cz - 0.19, trim));
      signs.add(label, width, height, 0, cy, cz - 0.3);
    }
    const o = group(walls.mesh(), made(wood, 'wood'), made(frame, 'paint'), made(roof, 'copper'), made(pane, 'glass'), lights(lamps, 0xffc076), signs.mesh());
    for (const m of o.children as THREE.Mesh[]) {
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i), k = THREE.MathUtils.clamp((z - f - 2) / (length - 4), 0, 1);
        p.setZ(i, z - p.getX(i) * (slope + (end - slope) * k));
      }
      m.geometry.computeVertexNormals();
    }
    return o;
  }
  return { name: id === 55 ? 'Pier 55' : 'Pier ' + id + ' · ' + title.toLowerCase().replace(/(^| )(?!of )./g, (c) => c.toUpperCase()), lat, lon, look, clear, build, body: [plan], move: lit };
}

export const WATERFRONT: Landmark[] = [
  pier(54, 47.604114, -122.33961, 90.8, 23, 43, 91, 13.4, 0x98694c, 0x314e46, 'ACRES OF CLAMS'),
  pier(55, 47.604792, -122.339907, 90.3, 19, 27, 62, 13.8, 0x954932, 0x344444, 'PIER 55'),
  pier(56, 47.605451, -122.340909, 91.3, 36, 31, 104, 14.7, 0xa39272, 0x254c46, 'OYSTER HOUSE'),
  pier(57, 47.606079, -122.34158, 90.5, 55, 32, 114, 13.3, 0x99462f, 0x542f22, 'MINER’S LANDING'),
  pier(59, 47.607411, -122.343031, 90.4, 56, 22, 122, 15.2, 0x976844, 0x254960, 'SEATTLE AQUARIUM'),
];

// A row of thin rails following a flight, a bulwark or the edge of a roof.
function rail(p: Parts, a: P3, b: P3, c = ink, h = 1.12, spacing = 2.2) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / spacing);
  const at = (t: number, y: number): P3 => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]) + y, a[2] + t * (b[2] - a[2])];
  for (const y of [0.23, h * 0.6, h]) p.push(pipe(at(0, y), at(1, y), y === h ? 0.052 : 0.026, c, 4));
  for (let i = 0; i <= n; i++) p.push(pipe(at(i / n, 0), at(i / n, h), 0.043, c, 4));
}

const aquarium: P2[] = [[-29, 1], [-3, -27], [28, -27], [28, 23], [9, 23], [4, 14], [-6, 24], [-22, 13], [-29, 13]];
function habitats() {
  const wall = new Facade(), wood: Parts = [], steel: Parts = [], glass: Parts = [];
  const base = 0x5b6666, cap = 0x647c79;
  wood.push(prism(aquarium, -2, 4.4, base));
  wall.ring(aquarium, 4.4, 8.3, { style: 'bands', colour: base, bay: 2.6, floor: 4, above: true });
  steel.push(prism(aquarium, 8.3, 8.62, ink));
  for (const [x, z, r, y] of [[-9, 5, 13, 15.6], [16, 11, 11.2, 13.1]]) {
    wood.push(dye(rod(r, r, y - 10.9, x, 8.6, z, 32), 0x936f55));
    glass.push(dye(rod(r, r, 1.64, x, y - 2.3, z, 32), 0x628993));
    steel.push(dye(rod(r + 0.45, 3.6, 1, x, y - 0.7, z, 32), cap), dye(rod(3.62, 3.62, 0.26, x, y + 0.29, z, 32), zinc));
    for (const [i, [u, v]] of ngon(r, 32, 0, x, z).entries()) {
      steel.push(block(0.16, y - 9.28, 0.16, u, y / 2 + 3.96, v, ink));
      if (i % 2 === 0) steel.push(pipe([u, y - 0.65, v], [x + (u - x) * 3.6 / r, y + 0.32, z + (v - z) * 3.6 / r], 0.078, zinc));
    }
    steel.push(dye(new THREE.TorusGeometry(r + 0.08, 0.13, 5, 32).rotateX(pi / 2).translate(x, y - 2.28, z), ink));
  }
  // The glass wedge looking out across the plaza.
  const wing: P2[] = [[2, -27.4], [28.5, -27.4], [28.5, -5], [2, -5]];
  wood.push(prism(wing, -2, 0.32, base));
  wall.ring(wing, 0, 10.9, { style: 'glass', colour: 0x648691, bay: 2.1, floor: 5.4, above: true });
  steel.push(prism(wing, 10.9, 11.32, cap), block(27, 0.28, 3.3, 15, 4.5, -28.6, ink));
  for (const x of span(8, 26)) steel.push(block(0.22, 11, 0.22, x + 15.2, 5.5, -27.52, zinc));
  const signs = new Signs();
  steel.push(block(26.6, 1.53, 0.45, 15.1, 4.7, -30.09, 0x1a4857));
  signs.add('SEATTLE AQUARIUM', 19, 1.56, 15, 4.72, -30.35, 0, '#edfbf2', 'Arial');
  for (const x of span(4, 10)) {
    glass.push(block(2.92, 3.72, 0.27, 15 + x, 1.92, -27.6, 0x326274));
    for (const u of [-1.5, 0, 1.5]) steel.push(block(0.14, 3.98, 0.2, 15 + x + u, 1.98, -27.78, zinc));
    steel.push(block(3, 0.09, 0.22, 15 + x, 1.05, -27.9, ivory));
  }
  for (const t of span(6, 1)) {
    const x = -16 + t * 21.3, z = -13.16 - t * 21.3 * 28 / 26;
    steel.push(dye(box(5.99, 3.09, 0.48).rotateY(0.822).translate(x, 2.57, z + 0.158), ink));
    for (const u of span(4, 5.88)) steel.push(dye(box(0.12, 2.88, 0.41).translate(u, 2.55, -0.11).rotateY(0.822).translate(x, 0, z), zinc));
    glass.push(dye(box(5.79, 2.72, 0.29).translate(0, 2.58, -0.07).rotateY(0.822).translate(x, 0, z), 0x234558));
    steel.push(dye(box(6.3, 0.14, 0.61).rotateY(0.822).translate(x, 1.2, z), cap));
  }
  for (const t of span(14, 1)) {
    const x = -16 + t * 25.8, z = -13 - t * 27.7;
    steel.push(dye(box(0.38, 8.64, 0.52).rotateY(0.82).translate(x, 4, z), cap));
  }
  for (const x of span(5, 24)) steel.push(pipe([15 + x, 4.5, -30], [15 + x, 7.54, -27.4], 0.065, zinc));
  return group(wall.mesh(), made(wood, 'wood'), made(steel, 'copper'), made(glass, 'glass'), signs.mesh());
}

// The west wall swells out over the oculus. The stair winds back onto its roof.
const lobby: P2[] = [[-34, -1], [-28, -3], [-14, -4], [6, -12], [17, -12], [26, -5], [32, 8], [24, 16], [-28, 16], [-28, 9], [-34, 9]];
const west = (x: number) => -15.8 + (x - 9) ** 2 * 0.006 + Math.max(x - 16, 0) ** 2 * 0.04;
const stair = (t: number, side: number): P2 => {
  const x = -12 + 40 * t;
  return [x, west(x) - 1.18 - side * (6.6 + 2.2 * t)];
};
function pavilion() {
  const concrete: Parts = [], wood: Parts = [], frame: Parts = [], plants: Parts = [], lamps: Parts = [], wall = new Facade(), signs = new Signs();
  const stone = 0xbab5ac, dark = 0x384449, roof = 13.6;
  wall.ring(lobby, 0, 5.5, { style: 'glass', colour: 0x3a626a, bay: 1.85, floor: 5.5, above: true });
  concrete.push(prism(lobby, -2, 0.3, dark));
  const arc = span(36, 66).map((u): P2 => [u - 1, west(u - 1)]);
  const shell: P2[] = [...arc, [35, 8], [29, 15], [23, 17], [-28, 17], [-28, 10], [-35, 10]];
  concrete.push(prism(shell, 5.48, roof - 0.4, 0x63594f), prism(shell, roof - 0.4, roof, stone));
  // Horizontal courses of yellow cedar, set proud of the dark backing.
  for (let i = 1; i < arc.length; i++) {
    const [x, z] = arc[i - 1], [u, v] = arc[i], turn = -Math.atan2(v - z, u - x);
    for (let k = 0; k < 29; k++) {
      const y = 5.59 + 0.264 * k, bow = Math.sin(pi * k / 29) * (0.55 + Math.cos(x / 9) * 0.4);
      const c = [0xb78d62, 0xcba478, 0xc7a076, 0xb89773, 0xd0ad82][(k * 7 + i * 3 + k * i) % 5];
      wood.push(block(Math.hypot(u - x, v - z) + 0.045, 0.237, 0.22, 0, y, 0, c).rotateY(turn).translate((u + x) / 2, 0, (z + v) / 2 - bow - 0.08));
    }
    if (x < 23) frame.push(pipe([x, roof + 1.15, z], [u, roof + 1.15, v], 0.06), block(0.08, 1.2, 0.08, x, roof + 0.58, z, ink));
  }
  for (let i = arc.length - 1; i < shell.length; i++) {
    if (i === arc.length - 1) continue;
    if (i === arc.length + 2) {
      rail(frame, [-28, roof, 17], [1, roof, 17]); rail(frame, [17, roof, 17], [23, roof, 17]); continue;
    }
    const [x, z] = shell[i], [u, v] = shell[(i + 1) % shell.length];
    rail(frame, [x, roof, z], [u, roof, v]);
  }
  for (const x of span(7, 16)) frame.push(block(0.14, 5.66, 0.18, x - 22, 2.6, -3.66 + x * -0.08, zinc));
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12;
    frame.push(pipe([-18 + 2.85 * Math.sin(a), 5.23, -8 + 2.85 * Math.cos(a)], [-18 + 3.77 * Math.sin(a), 5.48, -8 + 3.77 * Math.cos(a)], 0.07, zinc));
  }
  frame.push(dye(rod(2.98, 3.45, 0.35, -18, 5.15, -8, 44), zinc));
  lamps.push(dye(rod(2.67, 2.67, 0.1, -18, 5.09, -8, 44), 0x36c2bf));
  frame.push(dye(box(13.78, 1.55, 0.46).rotateY(0.34).translate(-21, 7.35, -11.27), dark));
  signs.add('OCEAN PAVILION', 13, 1.17, -21.09, 7.35, -11.53, 0.34);
  // Six flights with a level landing after each one. Broader steps outside for sitting.
  // The concrete face below the seats is broken up by terrace planting.
  for (let k = 0; k < 6; k++) {
    const t = k / 6, u = (k + 1) / 6, y = 0.52 + t * 7;
    const bed = [stair(t, 0.99), stair(u, 0.99), stair(u, 1.23), stair(t, 1.23)];
    concrete.push(prism(bed, -2, y, 0x918c82));
    plants.push(prism(bed, y, y + 0.13, 0x545f39));
    for (let i = 0; i < 13; i++) {
      const [x, z] = stair(t + (i + 0.6) / 80, 1.1 + Math.cos(i * 9) * 0.064);
      plants.push(dye(new THREE.IcosahedronGeometry(1).scale(0.46, 0.38 + 0.24 * Math.sin(i * 4 + k), 0.48).translate(x, y + 0.28, z), [0x597143, 0x414e28, 0x8b8036, 0x967040][(i + k) % 4]));
    }
  }
  const rise = (i: number) => roof * (Math.floor(i / 18) * 14 + Math.min(14, i % 18)) / 84;
  for (let i = 0; i < 108; i++) {
    const t = i / 108, u = (i + 1) / 108, y = rise(i + 1);
    concrete.push(prism([stair(t, 0), stair(u, 0), stair(u, 0.63), stair(t, 0.63)], -2, y, stone));
    if (i % 3 === 0) {
      const next = (i + 3) / 108, top = rise(i + 3), p = [stair(t, 0.63), stair(next, 0.63), stair(next, 1), stair(t, 1)];
      concrete.push(prism(p, -2, top - 0.1, 0xa39d91)); wood.push(prism(p, top - 0.1, top, cedar));
    }
    if (i % 6 === 0) for (const s of [0.03, 0.59]) {
      const [x, z] = stair(t, s), [a, b] = stair((i + 6) / 108, s);
      frame.push(block(0.07, 1.14, 0.07, x, y + 0.45, z, dark), pipe([x, rise(i) + 1.04, z], [a, rise(i + 6) + 1.04, b], 0.05, dark));
    }
  }
  concrete.push(prism([stair(1, 1), [33, -4], [35, 8], [24, 6], stair(0.9, 0)], -2, roof, stone));
  // Narrow cedar strips wrap the stair cheek. Each strip dies into the next planter.
  for (let k = 0; k < 6; k++) {
    const [x, z] = stair(k / 6, 1.23), [u, v] = stair((k + 1) / 6, 1.23);
    const turn = -Math.atan2(v - z, u - x), w = Math.hypot(u - x, v - z);
    for (let j = 0; j < 3 + k * 5; j++) wood.push(block(w, 0.16, 0.12, 0, 0.13 + j * 0.222, -0.04, j % 3 ? 0x8b7053 : 0x987853).rotateY(turn).translate((x + u) / 2, 0, (z + v) / 2));
  }
  // The elevated walk crosses the road. Keep the passage below open.
  for (const [x, z, w, d] of [[9, 37, 16, 40], [12, 67, 22, 20]]) {
    concrete.push(block(w, 1.32, d, x, roof - 0.66, z, stone));
    for (const s of [-1, 1]) {
      if (z === 67 && s === 1) continue;
      rail(frame, [x + s * w / 2, roof, z - d / 2], [x + s * w / 2, roof, z + d / 2]);
    }
  }
  // The upper flights turn north across the bluff to the MarketFront terrace.
  for (let i = 0; i < 5; i++) {
    const x = 23 + i * 12.5, base = roof + i * 2.56;
    const section: P2[] = [[x, base - 1.3], [x + 6.4, base + 1.26], [x + 12.5, base + 1.26], [x + 12.5, base + 2.56]];
    for (let k = 16; k > 0; k--) section.push([x + k * 0.4, base + k * 0.16], [x + (k - 1) * 0.4, base + k * 0.16]);
    concrete.push(plate(shape(section), 11, 62, stone), dye(rod(1.13, 1.68, base + 3.4, x + 9, -2, 67.5, 12), stone));
    for (const z of [62.12, 67.5, 72.88]) {
      rail(frame, [x, base, z], [x + 6.4, base + 2.56, z]);
      rail(frame, [x + 6.4, base + 2.56, z], [x + 12.5, base + 2.56, z]);
    }
  }
  rail(frame, [1, roof, 77], [23, roof, 77]); rail(frame, [23, roof, 77], [23, roof, 73]);
  rail(frame, [17, roof, 57], [23, roof, 57]); rail(frame, [23, roof, 57], [23, roof, 62]);
  rail(frame, [28, roof, stair(1, 1)[1]], [33, roof, -4]); rail(frame, [33, roof, -4], [35, roof, 8]);
  for (const z of [20, 56, 72]) concrete.push(dye(rod(1.6, 2, roof + 1, 9, -2, z, 12), stone));
  for (const z of span(8, 37)) {
    wood.push(block(2.28, 0.19, 3.75, 3.3, roof + 0.51, z + 37, cedar));
    concrete.push(block(1.91, 0.45, 3.5, 3.3, roof + 0.21, z + 37, stone));
  }
  for (const x of [-22, -9, 7, 20]) {
    const z = x < 0 ? 3 : -4;
    concrete.push(dye(rod(5.8, 6, 0.52, x, roof, z, 20).scale(1, 1, 0.62), stone));
    plants.push(dye(rod(5.6, 5.6, 0.16, x, roof + 0.5, z, 20).scale(1, 1, 0.62), 0x546137));
    for (let i = 0; i < 23; i++) plants.push(dye(new THREE.IcosahedronGeometry(1).scale(0.85, 0.55 + 0.4 * Math.cos(i * 7), 0.65).translate(x + Math.cos(i * 3) * 4.8, roof + 0.8, 0.62 * z + Math.sin(i * 2) * 2.6), [0x798146, 0x515c32, 0x8b653d][i % 3]));
  }
  return group(wall.mesh(), made(concrete, 'concrete'), made(wood, 'wood'), made(frame, 'paint'), made(plants, 'grass'), lights(lamps, 0x39cbbd), signs.mesh());
}

WATERFRONT.push(
  { name: 'Seattle Aquarium · Pier 60', lat: 47.60778, lon: -122.343267, look: 90, clear: 30, build: habitats, body: [aquarium], move: lit },
  { name: 'Ocean Pavilion and Overlook Walk', lat: 47.608119, lon: -122.342846, look: 238.2, clear: 26, build: pavilion,
    body: [lobby, [stair(0, 0), stair(0, 1.23), stair(0.4, 1.23), stair(0.7, 1.23), stair(1, 1.23), [33, -4], [35, 8], stair(0.7, 0), stair(0.4, 0)], ...[20, 56, 72].map(z => rect(3.4, 3.4, 9, z)), ...span(5, 50).map(x => rect(2.6, 2.6, 57 + x, 67.5))], move: lit },
);

function colman() {
  const walls = new Facade(), concrete: Parts = [], steel: Parts = [], wood: Parts = [], lamps: Parts = [], signs = new Signs();
  const grey = 0x565f63, teal = 0x235b5b, apron = 6.25;
  // The waiting room spans the vehicle lanes. Its two passenger ramps run to separate slips.
  walls.ring(rect(82.6, 43.4), apron, 13.7, { style: 'glass', colour: 0x6f939d, bay: 2.35, floor: 3.7, above: true });
  concrete.push(block(84, 0.86, 45, 0, apron - 0.43, 0, 0xb2afa7));
  // Covered pedestrian approach from the north end of the waiting hall.
  concrete.push(block(9, 0.67, 35, -32, 5.91, -40, 0x999995));
  steel.push(block(11, 0.34, 35.6, -32, 10.38, -40, grey));
  for (const x of [-36.16, -27.84]) {
    rail(steel, [x, 6.25, -57.5], [x, 6.25, -22.5], teal);
    for (const z of span(7, 34)) steel.push(block(0.24, 4.3, 0.24, x, 8.27, z - 40, grey));
  }
  for (const z of [-53, -35]) concrete.push(dye(rod(0.74, 0.74, 8, -32, -2, z), 0x999995));
  for (const z of span(8, 34)) {
    wood.push(block(10.8, 0.19, 0.32, -32, 10.17, z - 40, cedar));
    lamps.push(block(2.8, 0.14, 0.21, -32, 10.04, z - 40, ivory));
  }
  for (const x of span(9, 80)) for (const z of [-19, 0, 19]) {
    concrete.push(dye(rod(0.68, 0.68, 7.65, x, -2, z, 10), 0x918c85));
    steel.push(block(0.29, 8, 0.35, x, 10, z * 1.155, grey));
    if (z !== 0) for (const s of [-1, 1]) steel.push(pipe([x, 10.6, z * 1.155], [x + s * 3.9, 13.8, z * 1.36], 0.13, grey));
  }
  for (const s of [-1, 1]) {
    wood.push(block(91, 0.4, 26.4, 0, 13.78, s * 13.2, cedar));
    steel.push(block(91.3, 0.47, 26.6, 0, 14.18, s * 13.2, grey));
    for (const x of span(27, 87)) wood.push(block(0.18, 0.32, 4.9, x, 13.47, s * 23.94, 0x85583a));
    for (const y of [6.7, 10.1, 12.9]) steel.push(block(83, 0.19, 0.34, 0, y, s * 21.86, grey));
    const x = s * 31;
    for (const u of span(7, 78)) {
      steel.push(block(0.54, 0.19, 8, u, 5.31, s * 14, grey));
      lamps.push(block(1.88, 0.14, 0.38, u, 5.32, s * 19, ivory));
    }
    for (const u of span(33, 88)) steel.push(block(0.08, 0.14, 21, u, 14.46, s * 15.8, zinc));
    rail(steel, [-41, 6.25, s * 22.24], [41, 6.25, s * 22.24], teal);
    for (const u of span(10, 77)) steel.push(block(0.34, 1.15, 0.34, u, 6.8, s * 22.24, teal));
    walls.ring(rect(6, 44, x, 44), 6.25, 9.6, { style: 'glass', colour: 0x658089, bay: 2.1, floor: 3.35, above: true });
    steel.push(block(7.3, 0.48, 46, x, 9.75, 44, teal), block(6.9, 0.64, 46, x, 6.02, 44, grey));
    for (const z of span(6, 43)) {
      for (const a of [-1, 1]) steel.push(block(0.2, 4.22, 0.2, x + 3.1 * a, 7.94, z + 44, ivory));
      concrete.push(dye(rod(0.85, 0.85, 8, x, -2, z + 44), grey));
    }
    // Linkspan lifting towers and the yellow rubbing strips on the guide piles.
    for (const z of [56, 68]) {
      const u = s * 13.8;
      concrete.push(block(3.5, 6, 5.2, u, -0.65, z, grey));
      for (const a of [-1, 1]) steel.push(block(0.62, 13, 0.62, u + a, 8, z, teal));
      for (const y of [3, 7, 11]) steel.push(pipe([u - 1, y, z], [u + 1, y + 3.5, z], 0.14, zinc));
      steel.push(block(3.25, 1, 2, u, 14.65, z, teal), block(0.42, 7, 0.65, u - s * 1.85, 2, z, 0xe6af47));
      lamps.push(block(0.4, 0.42, 0.4, u, 15.36, z, 0xffaf55));
    }
  }
  walls.ring(rect(73, 9), 14.4, 15.85, { style: 'bands', colour: grey, bay: 2.3, floor: 1.5, above: true });
  steel.push(block(76, 0.36, 11, 0, 15.95, 0, grey), block(24, 0.8, 48, 0, 2.1, 46, grey));
  for (const x of span(7, 22)) steel.push(block(0.11, 0.04, 47, x, 2.505, 46, 0xcdb675));
  for (const z of [56, 68]) {
    steel.push(block(29, 0.54, 0.58, 0, 13.8, z, teal));
    for (const x of span(9, 24)) steel.push(pipe([x - 1.5, 13.7, z], [x, 12, z], 0.12, teal), pipe([x, 12, z], [x + 1.5, 13.7, z], 0.12, teal));
    steel.push(block(28, 0.32, 0.36, 0, 12, z, teal));
  }
  for (const s of [-1, 1]) {
    for (const x of span(4, 34)) steel.push(block(0.32, 0.32, 2.2, x, 11.71, s * 22.61, grey));
    steel.push(block(36, 2.16, 0.6, 0, 11.64, s * 23.54, teal));
    signs.add('WASHINGTON STATE FERRIES', 34, 1.94, 0, 11.64, s * 23.94, s < 0 ? 0 : pi, '#f3ede2', 'Arial');
    walls.ring(rect(5, 11, s * 36, -12), -1, 5.6, { style: 'bands', colour: grey, bay: 2, floor: 3.3, above: true });
  }
  return group(walls.mesh(), made(concrete, 'concrete'), made(wood, 'wood'), made(steel, 'paint'), lights(lamps, 0xffb048), signs.mesh());
}

// Stations along one quarter of a double-ended hull.
function hull(w: number, l: number, bow: number, flat: number): P2[] {
  const side: P2[] = [[bow, -l], [bow + (w - bow) * 0.45, -l + flat * 0.08], [w * 0.94, -l + flat * 0.43], [w, -l + flat]];
  const half: P2[] = [...side, ...side.slice().reverse().map(([x, z]): P2 => [x, -z])];
  return [...half, ...half.slice().reverse().map(([x, z]): P2 => [-x, z])];
}
function tacoma() {
  const white = 0xe5e5da, green = 0x145643, deck = 0x495653, red = 0xcd4926;
  const paint: Parts = [], steel: Parts = [], glass: Parts = [], lamps: Parts = [], foam: Parts = [], walls = new Facade(), signs = new Signs();
  const waterline = hull(12.1, 66, 6, 21), bulwark = hull(13.7, 70, 8, 15);
  paint.push(prism(waterline, -2.8, 2.54, green, bulwark), prism(hull(13.88, 70.15, 8.1, 15), 2.5, 2.92, ink),
    prism(bulwark, 2.92, 3.19, deck), prism(hull(13.9, 60, 9, 9), 8.16, 8.8, white),
    prism(hull(13.95, 60.1, 9.1, 9), 8.65, 8.9, green), prism(hull(13.5, 55, 9, 7), 11.81, 12.3, white),
    prism(hull(10.4, 44, 6, 8), 15.16, 15.66, white));
  for (const [w, l, y, h] of [[25.3, 102, 8.87, 2.95], [18.6, 79, 12.29, 2.89]]) {
    walls.ring(rect(w, l), y, y + h, { style: 'bands', colour: white, bay: 2, floor: h, above: true });
    for (const s of [-1, 1]) {
      paint.push(block(0.32, 0.32, l + 1, w / 2 * s, y + 0.34, 0, white));
      for (const z of span(9, l)) paint.push(block(0.28, h, 0.35, w / 2 * s, y + h / 2, z, white));
    }
  }
  for (const x of span(7, 20)) paint.push(block(0.1, 0.03, 130, x, 3.2, 0, 0xd4b966));
  for (const s of [-1, 1]) {
    // Open car deck with lattice girders at the two loading ends.
    const x = s * 13.36;
    paint.push(block(0.53, 1.12, 108, x, 3.72, 0, white), block(0.65, 0.88, 109, x, 7.77, 0, white),
      block(0.72, 4.55, 19, x, 5.73, 0, white));
    for (const z of span(17, 104)) {
      paint.push(block(0.56, 4, 0.47, x, 5.8, z, white));
      for (const d of [-1, 1]) paint.push(pipe([x, 6.42, z], [x, 7.55, z + d * 1.1], 0.25, white, 4));
    }
    for (const z of span(9, 15)) glass.push(dye(rod(0.32, 0.32, 0.78, 0, -0.39, 0, 12).rotateZ(pi / 2).translate(x, 5.14, z), ink));
    for (const [y, w, l] of [[8.9, 13.64, 51], [12.3, 13.17, 47], [15.66, 10.04, 36]]) rail(steel, [s * w, y, -l], [s * w, y, l], white, 1.1, 2.9);
    for (const z of [-43, -23, 23, 43]) {
      paint.push(block(1, 2.95, 1.84, s * 12.9, 10.35, z, white));
      paint.push(dye(new THREE.TorusGeometry(0.4, 0.11, 6, 16).rotateY(pi / 2).translate(s * 13.52, 10.12, z), red));
    }
    // Inflatable life rafts in cradles on the sun deck.
    for (const v of [-30, -18, 18, 30]) {
      for (const d of [-1, 1]) {
        const z = v + d * 1.14;
        steel.push(block(2.14, 0.3, 1.49, s * 11.13, 12.45, z, green));
        paint.push(dye(rod(0.56, 0.56, 1.96, 0, -0.98, 0, 12).rotateZ(pi / 2).translate(11.13 * s, 13.1, z), white));
        for (const u of [-0.6, 0.6]) paint.push(dye(rod(0.58, 0.58, 0.12, 0, -0.06, 0, 10).rotateZ(pi / 2).translate(11.13 * s + u, 13.1, z), 0xa45832));
      }
    }
    for (const z of [-6, 6]) {
      const u = s * 6;
      paint.push(dye(rod(1.67, 1.45, 5.1, u, 15.62, z, 18), green), dye(rod(1.52, 1.48, 0.74, u, 19.4, z, 18), white),
        dye(rod(1.52, 1.62, 0.62, u, 20.68, z, 18), ink));
      for (const d of [-1, 1]) steel.push(dye(rod(0.48, 0.48, 1.2, u + d * 0.62, 21, z, 8), ink));
    }
    // Flared pilothouse with wraparound dark glazing, radar and mast.
    for (const d of [-1, 1]) {
      const u = 11.3 * d;
      paint.push(pipe([13.36 * d, 3.66, s * 53], [u, 3.66, s * 65], 0.39, white),
        pipe([u, 3.66, s * 65], [8.06 * d, 3.66, s * 69.8], 0.39, white),
        pipe([13.36 * d, 4.16, s * 50], [9.4 * d, 8.22, s * 59.51], 0.37, white),
        pipe([u, 3.5, s * 57], [u, 8.26, s * 57], 0.34, white));
      steel.push(block(1.7, 0.72, 3.6, 10.05 * d, 3.5, s * 62.6, green));
      for (const v of [61.6, 63.5]) steel.push(dye(rod(0.24, 0.29, 0.72, 10.12 * d, 3.8, v * s, 10), ink));
      rail(steel, [13.64 * d, 8.91, 51 * s], [9 * d, 8.91, 60 * s], white);
      rail(steel, [13.17 * d, 12.3, 47 * s], [9 * d, 12.3, 55 * s], white);
      rail(steel, [10.04 * d, 15.66, 36 * s], [6 * d, 15.66, 44 * s], white);
      for (const v of [16, 23, 28]) {
        steel.push(block(2.5, 0.63, 2.64, 6.4 * d, 15.96, s * v, zinc));
        paint.push(dye(rod(0.91, 0.91, 0.28, 6.4 * d, 16.26, s * v, 12), white));
      }
    }
    for (const [w, y, l] of [[9, 8.91, 60], [9, 12.3, 55], [6, 15.66, 44]]) rail(steel, [-w, y, l * s], [w, y, l * s], white);
    for (const u of span(7, 16)) {
      steel.push(block(0.16, 0.23, 9.1, u, 8.05, 55 * s, green));
      lamps.push(block(0.26, 0.12, 1.46, u, 7.9, 55 * s, ivory));
    }
    for (const u of [-1, 1]) for (const v of [42, 47, 52]) steel.push(pipe([u * 13.33, 4.13, s * v], [u * 13.33, 7.6, s * (v - 3)], 0.13, white));
    for (const v of span(12, 94)) lamps.push(block(0.22, 0.13, 1.9, s * 12.9, 11.76, v, ivory));
    const z = s * 34, bottom = hull(6.2, 4, 3.6, 2), upper = hull(6.85, 4.4, 4, 2.1);
    paint.push(prism(bottom, 15.55, 17.1, white).translate(0, 0, z), prism(upper, 19.13, 19.6, green).translate(0, 0, z));
    glass.push(prism(bottom, 17.08, 19.14, 0x34444d, upper).translate(0, 0, z));
    for (const [i, [u, v]] of bottom.entries()) paint.push(pipe([u, 17, z + v], [upper[i][0], 19.3, z + upper[i][1]], 0.1, white));
    for (const u of span(5, 6.6)) paint.push(pipe([u, 17, z + s * 4], [u, 19.28, z + s * 4.4], 0.085, white));
    steel.push(dye(rod(0.22, 0.09, 8, 0, 19.5, z), white), block(5, 0.18, 0.21, 0, 23.7, z, white),
      block(3.5, 0.3, 0.45, 0, 25.2, z, white), dye(rod(0.73, 0.73, 1.32, 2.2, 19.53, z, 12), white));
    lamps.push(dye(rod(0.17, 0.17, 0.29, 0, 27.48, z), 0xffb378));
    for (const u of [-2, 2]) steel.push(pipe([u, 19.5, z], [0, 23.68, z], 0.065, white));
    paint.push(block(0.36, 1.16, 27, x, 7.62, 0, white));
    signs.add('WASHINGTON STATE FERRIES', 26, 1.1, x + s * 0.39, 7.69, 0, -s * pi / 2, '#135236', 'Arial');
    signs.add('TACOMA', 6.8, 1.12, 0, 16.42, z + s * 4.04, s === 1 ? pi : 0, '#134e41');
    for (let i = 0; i < 96; i++) {
      const v = -65 + i * 1.34, u = 13.3 + Math.sin(i * 1.7) * 1.1 + 1.58 * Math.cos(i * 5.32) - Math.max(0, Math.abs(v) - 48) ** 2 * 0.014;
      foam.push(dye(new THREE.CircleGeometry(1, 7).scale(0.18 + i % 3 * 0.18, 0.85 + i % 5 * 0.48, 1).rotateZ(Math.sin(i) * 0.52).rotateX(-pi / 2).translate(u * s, 0.085 + (i % 7) * 0.004, v), i % 4 ? 0x91b6b1 : 0xdce6dc));
    }
  }
  const wash = new THREE.Mesh(join(foam), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.48, depthWrite: false }));
  return group(group(walls.mesh(), made(paint, 'paint'), made(glass, 'glass'), made(steel, 'paint'), lights(lamps, 0xffd99b), signs.mesh()), wash);
}

WATERFRONT.push(
  { name: 'Colman Dock', lat: 47.602481, lon: -122.339078, look: 90, clear: 60, build: colman,
    body: [rect(24, 48, 0, 46), ...[-53, -35].map(z => rect(1.5, 1.5, -32, z)), ...[-36, 36].map(x => rect(5, 11, x, -12)),
      ...span(9, 80).flatMap(x => [-19, 0, 19].map(z => rect(1.3, 1.3, x, z)))], move: lit },
  { name: 'Washington State Ferry · Tacoma', lat: 47.602481, lon: -122.340941, look: 270, build: tacoma,
    move(o, t, night) {
      const [ship, wash] = o.children;
      ship.position.y = -o.position.y + 0.09 * Math.sin(t * 0.81);
      ship.rotation.z = Math.sin(t * 0.59) * 0.005;
      wash.position.y = -o.position.y; wash.scale.x = 1.02 + 0.046 * Math.sin(t * 1.6); wash.position.z = Math.sin(t) * 2;
      if (ship.userData.night !== night) {
        ship.userData.night = night; shine(ship, night); flood(ship, night, 0xc1e0ff, 0.22, 30);
      }
    } },
);

// Two latticed hoops, hinged cabins and a stationary pair of A-frames.
function greatWheel() {
  const steel: Parts = [], wheel: Parts = [], lamps: Parts = [], bulbs: Parts = [], cabin: Parts = [], window: Parts = [];
  const white = 0xebe9df, blue = 0x305575, hub = 28, radius = 24.25;
  for (const s of [-1, 1]) {
    const z = 1.54 * s;
    for (const r of [radius, 22.46]) wheel.push(dye(new THREE.TorusGeometry(r, 0.145, 6, 84).translate(0, 0, z), white));
    lamps.push(dye(new THREE.TorusGeometry(24.26, 0.104, 4, 84).translate(0, 0, z * 1.09), 0xd3e1ec));
    for (let i = 0; i < 42; i++) {
      const at = (r: number, d: number, q = z): P3 => [r * Math.cos((i + d) * tau / 42), r * Math.sin((i + d) * tau / 42), q];
      wheel.push(pipe(at(radius, 0), at(22.46, 0.5), 0.085, white, 4), pipe(at(radius, 0), at(22.46, -0.5), 0.085, white, 4));
      if (s === 1) wheel.push(pipe(at(radius, 0), at(radius, 0, -z), 0.14, zinc), pipe(at(22.46, 0.5), at(22.46, 1.5, -z), 0.064, white, 4));
      if (i % 2 === 0) {
        wheel.push(pipe(at(1.38, 0, z * 1.33), at(22.46, 0.5), 0.14, white),
          pipe(at(1.38, 0, z * 1.33), at(22.46, -1.5), 0.065, zinc, 4));
        lamps.push(pipe(at(2, 0, z * 1.39), at(22.46, 0.5, z * 1.1), 0.089, 0xbdd5ed, 4));
      }
    }
    for (const d of [-1, 1]) {
      const x = 10 * d;
      steel.push(dye(bar([x, 0.6, s * 5.3], [0, hub, s * 2.95], 0.53, 0.78, 12), white),
        block(2.9, 3, 2.6, x, -0.5, 5.3 * s, 0x99938b), block(1.85, 0.42, 1.88, x, 1.14, s * 5.3, blue),
        pipe([x, 1.35, 5.3 * s], [x * 0.36, 18.1, 3.86 * s], 0.22, zinc));
      bulbs.push(pipe([x, 1.6, 5.9 * s], [0, hub, 3.61 * s], 0.075, white));
    }
    steel.push(pipe([-8.7, 4.5, 5 * s], [8.7, 4.5, 5 * s], 0.24, white),
      pipe([0, hub, s * 2.8], [0, hub, s * 3.78], 1.42, white, 32),
      pipe([0, hub, s * 3.75], [0, hub, s * 3.95], 1.12, blue, 32));
    for (const [x, y] of ngon(1.23, 12)) steel.push(pipe([x, y + hub, s * 3.74], [x, y + hub, s * 3.9], 0.083, zinc));
    bulbs.push(dye(new THREE.TorusGeometry(1, 0.09, 5, 32).translate(0, hub, s * 3.97), 0xefe8ce));
  }
  steel.push(pipe([0, hub, -3], [0, hub, 3], 1.04, ink, 24));
  wheel.push(pipe([0, 0, -2.28], [0, 0, 2.28], 1.8, white, 32));
  for (const x of [-10, 10]) {
    steel.push(block(5.3, 0.27, 9.4, x, 0.93, 0, zinc));
    for (const s of [-1, 1]) rail(steel, [x - 2.6, 1, 4.4 * s], [x + 2.6, 1, 4.4 * s], white);
  }
  for (const s of [-1, 1]) for (const d of [-1, 1]) {
    const x = d * 10;
    for (const u of [-0.73, 0.73]) for (const v of [-0.73, 0.73]) steel.push(dye(rod(0.11, 0.11, 0.18, x + u, 1.34, 5.3 * s + v, 6), zinc));
  }
  // The boarding platform sits immediately below the lowest gondola.
  steel.push(block(15.5, 2.9, 9.3, 0, -0.62, 0, 0x6d7677), block(15.62, 0.2, 9.4, 0, 0.9, 0, zinc));
  for (const s of [-1, 1]) {
    rail(steel, [-7.6, 1, 4.38 * s], [7.6, 1, 4.38 * s], white);
    for (const x of span(9, 14)) {
      steel.push(block(0.13, 1.16, 0.13, x, 1.55, 2.33 * s, blue));
      bulbs.push(block(0.15, 0.16, 0.15, x, 2.15, 2.33 * s, ivory));
    }
    steel.push(block(14.1, 0.09, 0.09, 0, 2, 2.33 * s, white));
  }
  // The yokes and windows stay vertical as their pins turn.
  const section = (k: number) => ngon(1, 8, pi / 8).map(([x, z]): P2 => [x * 1.24 * k, z * 1.34 * k]);
  cabin.push(prism(section(0.74), -2.4, -2.03, white, section(1)), prism(section(1), -2.04, -1.86, blue),
    prism(section(0.94), -0.56, -0.31, white, section(0.72)), block(0.36, 0.42, 1.7, 0, -0.16, 0, zinc));
  for (const s of [-1, 1]) {
    cabin.push(block(0.88, 0.08, 0.09, 0, -1.54, 1.22 * s, white),
      block(0.072, 1.38, 0.09, 0, -1.22, 1.21 * s, white),
      block(0.51, 0.065, 0.096, 0.22, -1.32, 1.24 * s, ink),
      pipe([0, -0.03, s * 0.8], [0, -0.5, 1.12 * s], 0.087, zinc, 5));
  }
  window.push(prism(section(1), -1.86, -0.56, 0x374e5b, section(0.94)));
  for (const [x, z] of section(1)) cabin.push(pipe([x, -1.95, z], [x * 0.94, -0.5, z * 0.94], 0.041, white, 4));
  const cabins = (parts: Parts, glass: boolean) => {
    const mesh = made(parts, glass ? 'glass' : 'paint'), m = new THREE.InstancedMesh(mesh.geometry, mesh.material, 42);
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    return m;
  };
  const rim = group(made(wheel, 'paint'), lights(lamps, 0x58acff));
  rim.position.y = hub;
  return group(made(steel, 'paint'), lights(bulbs, 0x8eb6ff), rim, cabins(cabin, false), cabins(window, true));
}
const pin = new THREE.Matrix4();
WATERFRONT.push({
  name: 'Seattle Great Wheel', lat: 47.60616, lon: -122.34257, look: 335.6, clear: 14, build: greatWheel,
  body: [rect(25.3, 9.4), ...[-10, 10].flatMap(x => [-5.65, 5.65].map(z => rect(3, 1.9, x, z)))],
  move(o, time, night) {
    const turn = time * tau / 240;
    o.children[2].rotation.z = turn;
    const car = o.children[3] as THREE.InstancedMesh, glass = o.children[4] as THREE.InstancedMesh;
    for (let i = 0; i < 42; i++) {
      const a = turn + tau * i / 42;
      pin.makeTranslation(24.25 * Math.cos(a), 28 + 24.25 * Math.sin(a), 0);
      car.setMatrixAt(i, pin); glass.setMatrixAt(i, pin);
    }
    car.instanceMatrix.needsUpdate = glass.instanceMatrix.needsUpdate = true;
    const rim = o.children[2].children[1] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    rim.material.emissive.setHSL(0.6 + 0.18 * Math.sin(time * 0.17), 0.82, 0.58);
    shine(o, night, 5);
  },
});

const bell: P2[] = [[15, -24], [15, -31], [22, -37], [22, -43], [41, -43], [41, -40], [82, -40], [82, -32], [75, -30], [75, -21], [81, -21], [93, -10], [93, 17], [81, 17], [81, 10], [64, 24], [58, 16], [48, 25], [41, 17], [31, 25], [21, 13], [8, 24], [1, 16], [-9, 25], [-23, 9]];
const cruise: P2[] = [[15, -24], [-43, 25], [-110, 25], [-52, -25], [-1, -25], [6, -31], [15, -31]];
function bellHarbor() {
  const wall = new Facade(), steel: Parts = [], glass: Parts = [], stone: Parts = [], lamps: Parts = [], signs = new Signs();
  const green = 0x365d59, grey = 0xa9a7a0, top = 12.8;
  for (const p of [bell, cruise]) {
    wall.ring(p, 0, top - 0.5, { style: p === cruise ? 'bands' : 'glass', colour: p === cruise ? 0x898f8b : 0x57747d, bay: 2.6, floor: 4.15, above: true });
    stone.push(prism(p, -2, 0.6, grey), prism(p, top - 0.5, top, grey));
    for (let i = 0; i < p.length; i++) {
      const [x, z] = p[i], [a, b] = p[(i + 1) % p.length];
      if ((p === cruise && i === 0) || (p === bell && i === p.length - 1)) continue;
      for (const y of [4.3, 8.5, 12.2]) steel.push(pipe([x, y, z], [a, y, b], 0.21, green, 4));
      stone.push(block(0.65, 13.2, 0.65, x, 6.4, z, grey));
      rail(steel, [x, top, z], [a, top, b], green, 1.12, 3.1);
    }
  }
  // The inset meeting rooms leave the long terrace open to the bay.
  const upper: P2[] = [[-7, 1], [22, -23], [71, -23], [71, 7], [25, 7], [4, 13]];
  wall.ring(upper, top, 19.9, { style: 'glass', colour: 0x53737a, bay: 2.4, floor: 3.6, above: true });
  steel.push(prism(upper, 19.86, 20.5, green));
  for (const x of span(8, 46)) {
    stone.push(block(0.68, 7.68, 0.74, x + 47, 16.45, -23.12, grey));
    steel.push(pipe([x + 47, 17.7, -23.4], [x + 47, 20.45, -27], 0.14, green));
  }
  steel.push(block(51, 0.44, 6, 47, 20.48, -24.7, green));
  for (const x of [-47, -28, -9]) {
    glass.push(prism(rect(11, 13, x, -3), top, 15.1, 0x638085, rect(9, 0.1, x, -3)));
    for (const u of span(6, 11)) for (const s of [-1, 1]) steel.push(pipe([x + u, top, -3 + 6.5 * s], [x + u * 9 / 11, 15.1, -3], 0.11, green));
  }
  // Street entrance and passenger drop-off.
  for (const x of span(9, 40)) {
    stone.push(dye(rod(0.39, 0.35, 7.1, 61 + x, -2, -44.5, 10), grey));
    steel.push(pipe([61 + x, 3, -44.5], [61 + x, 5.36, -47], 0.15, green), block(0.34, 12.3, 0.54, 61 + x, 6.2, -40.22, green));
    lamps.push(block(2.2, 0.14, 0.35, x + 61, 4.94, -43, ivory));
  }
  steel.push(block(42, 0.52, 7.8, 61, 5.25, -43.45, green), block(30, 1.42, 0.32, 61, 5.64, -47.38, green));
  signs.add('BELL HARBOR INTERNATIONAL CONFERENCE CENTER', 29, 1.1, 61, 5.65, -47.58, 0, '#fff9e2', 'Arial');
  steel.push(block(17, 3.1, 0.32, 31.5, 9.5, -43.14, green));
  signs.add('PIER 66', 13, 3.14, 31.5, 9.5, -43.34);
  signs.add('BELL STREET PIER', 35, 2, -64, 10, 25.35, pi);
  // Staircase to the rooftop park.
  for (let i = 0; i < 80; i++) {
    const y = (i + 1) * top / 80;
    stone.push(block(0.35, y + 2, 6.2, -9.8 + i * 0.35, y / 2 - 1, -35, 0xb6b4ac));
  }
  for (const z of [-38, -35, -32]) rail(steel, [-9.9, 0.1, z], [18, top, z], green);
  stone.push(block(10.2, 1.1, 6.2, 23.1, top - 0.55, -35, grey));
  for (const z of [-38, -32]) rail(steel, [18, top, z], [23, top, z], green);
  for (let i = 0; i < 8; i++) {
    const x = -8.2 + 3.5 * i, y = i * 1.6;
    steel.push(block(0.18, y + 0.5, 0.22, x, y / 2 + 0.16, -38.12, green));
    lamps.push(block(0.19, 0.27, 0.12, x, y + 0.33, -38.26, ivory));
  }
  for (const x of span(10, 48)) {
    const u = x - 25;
    steel.push(block(0.36, 12.61, 0.46, u, 6.14, -25.21, green));
    stone.push(block(0.89, 1.1, 0.75, u, 0.52, -25.32, grey));
    steel.push(pipe([u, 3.3, -25.36], [u, 4.57, -28.85], 0.14, green));
    lamps.push(block(1.1, 0.09, 0.38, u, 4.36, -27.32, ivory));
  }
  steel.push(block(50.5, 0.26, 4.2, -25, 4.61, -27, green));
  // Recessed pairs of entrance doors behind the colonnade.
  for (const [cx, z] of [[31.5, -43], [54, -40], [68, -40], [-33, -25]]) {
    glass.push(block(7.4, 3.6, 0.24, cx, 1.84, z - 0.18, 0x344e53));
    for (const x of span(7, 7.4)) steel.push(block(0.13, 3.7, 0.18, cx + x, 1.88, z - 0.33, zinc));
    for (const y of [0.24, 1.05, 2.82, 3.72]) steel.push(block(7.6, 0.14, 0.21, cx, y, z - 0.42, green));
    for (const x of span(3, 4.92)) for (const d of [-1, 1]) steel.push(block(0.07, 0.93, 0.18, cx + x + d * 0.17, 1.17, z - 0.53, ivory));
  }
  const tower = rect(8, 9, 26, -36);
  wall.ring(tower, top, 22.3, { style: 'glass', colour: 0x50727c, bay: 1.2, floor: 3.16, above: true });
  steel.push(prism(rect(9, 10, 26, -36), 22.2, 22.9, green));
  for (const x of [-50, -38, -26, -14]) {
    steel.push(dye(rod(0.16, 0.07, 10, x, top, 19), ivory));
    steel.push(plate(shape([[x, 22], [x + 3.2, 21.6], [x, 20.1]]), 0.05, 19, x % 4 ? 0x9d3b2c : green));
  }
  return group(wall.mesh(), made(steel, 'paint'), made(stone, 'concrete'), made(glass, 'glass'), signs.mesh(), lights(lamps, 0xffda96));
}
WATERFRONT.push({
  name: 'Pier 66 · Bell Street Pier', lat: 47.611394, lon: -122.34976, look: 40.8, clear: 53,
  build: bellHarbor, body: [bell, cruise, rect(28, 6.2, 4, -35)], move: lit,
});

const station: P2[] = [[-12, 12], [-12, -1.3], [-4.4, -1.3], [-4.4, -7.3], [-1.2, -7.3], [-1.2, -12], [12, -12], [12, 12]];
function fireStation() {
  const red = 0xb6281e, grey = 0xaaa7a1, walls = new Facade(), concrete: Parts = [], steel: Parts = [], glass: Parts = [], lamps: Parts = [], signs = new Signs();
  concrete.push(prism(station, -2, 5.9, grey), block(14.2, 0.36, 25.1, 5.3, 6.02, 0, grey));
  walls.ring(rect(10, 13, -6.7, 5.3), 5.9, 9.2, { style: 'bands', colour: grey, bay: 1.65, floor: 3.3, above: true });
  concrete.push(block(11.3, 0.37, 14.4, -6.7, 9.3, 5.3, grey));
  // Watch office beside the apparatus bay, with a deep red lintel.
  glass.push(block(7.3, 3.18, 0.18, -8.21, 2.57, -1.34, 0x414e53),
    block(0.23, 3.2, 10.3, -12, 2.57, 5.33, 0x414e53));
  steel.push(block(7.81, 0.28, 1.41, -8.15, 4.29, -1.82, red), block(1.13, 0.28, 12, -12.4, 4.29, 4.86, red));
  for (const x of span(6, 7.36)) steel.push(block(0.12, 3.4, 0.21, -8.21 + x, 2.5, -1.47, zinc));
  for (const z of span(7, 10.3)) steel.push(block(0.21, 3.4, 0.12, -12.14, 2.5, 5.33 + z, zinc));
  glass.push(block(0.19, 3, 15.1, 12.04, 2.84, 2, 0x49616b));
  for (const z of span(10, 15.2)) steel.push(block(0.29, 3.16, 0.17, 12.14, 2.84, 2 + z, zinc));
  const tower = rect(4.6, 5.6, -2, -4.35);
  concrete.push(prism(tower, 5.8, 18.64, grey), prism(rect(6.3, 7.3, -2, -4.35), 18.86, 19.5, grey, rect(0.4, 0.4, -2, -4.35)));
  steel.push(block(6.3, 0.36, 7.3, -2, 18.68, -4.35, red));
  for (const x of [-3.92, -0.08]) {
    steel.push(block(0.32, 13, 0.48, x, 12.22, -7.22, red));
    glass.push(block(0.43, 12.2, 0.18, x + (x < -2 ? 0.45 : -0.45), 12, -7.14, 0x445057));
    for (const y of [8, 11, 14, 17]) steel.push(block(0.63, 0.12, 0.26, x + (x < -2 ? 0.45 : -0.45), y, -7.22, ink));
  }
  steel.push(block(14.4, 0.42, 25.3, 5.34, 5.82, 0, red));
  for (const x of [1.8, 6.7]) {
    steel.push(block(4.86, 4.8, 0.36, x, 2.36, -12.1, red));
    glass.push(block(4.44, 3.76, 0.24, x, 2.58, -12.24, 0x485e67));
    for (const y of span(7, 3.8)) steel.push(block(4.6, 0.095, 0.15, x, 2.58 + y, -12.39, red));
    for (const u of span(5, 4.42)) steel.push(block(0.09, 4.05, 0.18, x + u, 2.58, -12.4, red));
  }
  signs.add('SEATTLE FIRE DEPARTMENT', 10.3, 0.84, 4.6, 5.14, -12.06, 0, '#352d2a', 'Arial');
  signs.add('5', 1.76, 3.9, 10.62, 3, -12.14, 0, '#bc251c', 'Arial');
  glass.push(block(1.86, 3.27, 0.18, -2.56, 1.69, -7.42, 0x273139));
  for (const s of [-1, 1]) steel.push(block(0.12, 3.4, 0.17, -2.56 + s * 0.94, 1.69, -7.53, red));
  steel.push(block(2.39, 0.17, 1.71, -2.56, 3.44, -8.1, red), block(0.09, 0.91, 0.12, -3.24, 1.17, -7.57, ivory));
  for (const x of [-0.7, 4.24, 9.38, 11.65]) {
    steel.push(dye(rod(0.14, 0.14, 1.36, x, -0.1, -13.3), red));
    lamps.push(block(0.3, 0.31, 0.3, x, 4.99, -12.31, 0xffd7a3));
    steel.push(block(0.46, 0.12, 0.6, x, 5.2, -12.28, ink));
  }
  // Finger pier alongside Leschi.
  concrete.push(block(3.6, 1.6, 46, -5.8, -0.65, 34, 0x776457));
  for (const z of span(9, 44)) steel.push(dye(rod(0.3, 0.29, 10, -7.4, -8, 34 + z), ink), dye(rod(0.34, 0.32, 0.5, -7.4, 2, 34 + z), ivory));
  rail(steel, [-7.44, 0.15, 12], [-7.44, 0.15, 56]);
  return group(group(walls.mesh(), made(concrete, 'concrete'), made(steel, 'paint'), made(glass, 'glass'), lights(lamps, 0xffad50), signs.mesh()), leschi());
}
function leschi() {
  const paint: Parts = [], red = 0xc72b21, black = 0x202225, signs = new Signs();
  const deck: P2[] = [[0, 16.5], [2.5, 14.7], [3.6, 11], [4.1, 5], [4.1, -15], [3.5, -16.5], [-3.5, -16.5], [-4.1, -15], [-4.1, 5], [-3.6, 11], [-2.5, 14.7]];
  const scale = (k: number) => deck.map(([x, z]): P2 => [x * k, z * k]);
  paint.push(prism(scale(0.86), -2, 0.38, black, scale(0.95)), prism(scale(0.95), 0.38, 2.62, red, deck),
    prism(scale(1.03), 2.24, 2.57, black), prism(deck, 2.6, 2.75, zinc),
    block(5.8, 2.66, 13, 0, 4.05, 0, ivory), block(6.32, 0.27, 14, 0, 5.44, 0, red),
    block(5.3, 1, 6, 0, 6, 1.7, ivory), prism(rect(5.3, 6, 0, 1.7), 6.48, 7.9, 0x243740, rect(5.94, 6.6, 0, 1.7)),
    block(6.4, 0.26, 7, 0, 8, 1.7, red));
  for (const [i, [x, z]] of deck.entries()) {
    const [a, b] = deck[(i + 1) % deck.length];
    rail(paint, [x, 2.74, z], [a, 2.74, b], ivory, 0.94, 1.7);
  }
  for (const s of [-1, 1]) {
    for (const z of span(6, 10)) {
      paint.push(dye(rod(0.36, 0.36, 0.14, 0, -0.07, 0, 12).rotateZ(pi / 2).translate(s * 2.9, 4.54, z), ink));
      paint.push(pipe([s * 2.65, 6.4, 1.7 + z * 0.6], [s * 2.98, 7.95, 1.7 + z * 0.66], 0.066, ivory));
      paint.push(pipe([z * 0.53, 6.4, 1.7 + s * 3], [z * 0.59, 7.95, 1.7 + s * 3.3], 0.066, ivory));
    }
    for (const z of [-13, -8, -2, 4, 9]) paint.push(dye(new THREE.TorusGeometry(0.48, 0.15, 6, 14).rotateY(pi / 2).translate(s * (z === 9 ? 3.85 : 4.2), 2.07, z), black));
    paint.push(dye(rod(0.65, 0.57, 3, s * 1.9, 5.52, -4.7, 10), red), dye(rod(0.58, 0.58, 0.78, s * 1.9, 7.94, -4.7, 10), black));
    paint.push(dye(new THREE.TorusGeometry(0.39, 0.11, 6, 14).rotateY(pi / 2).translate(s * 2.99, 3.69, -2.4), red));
    for (const v of [-9, 9]) {
      paint.push(block(1.16, 0.72, 1.44, s * 2.16, 3.08, v, red));
      for (const d of [-1, 1]) paint.push(dye(rod(0.17, 0.21, 0.42, s * 2.16, 3.39, v + d * 0.4), black));
    }
    signs.add('SEATTLE FIRE', 9.6, 1.6, s * 4.17, 1.44, -3, -s * pi / 2, '#fff8e2', 'Arial');
  }
  // Forward and aft water monitors, hand wheels and tapered nozzles.
  for (const [x, y, z, s] of [[0, 2.7, 12, 1], [0, 2.7, -12, -1], [-2, 8.1, 3.9, 1], [2, 8.1, 3.9, 1]]) {
    paint.push(dye(rod(0.32, 0.21, 1.57, x, y, z), red), pipe([x, y + 1.42, z - s * 0.4], [x, y + 1.87, z + s * 1.24], 0.24, red),
      dye(bar([x, y + 1.87, z + s * 1.24], [x, y + 2.1, z + s * 2], 0.21, 0.106), black),
      dye(new THREE.TorusGeometry(0.27, 0.045, 5, 12).rotateY(pi / 2).translate(x + 0.24, y + 1.4, z), black));
  }
  for (const z of [-8.6, 8.6]) {
    paint.push(block(1.89, 0.34, 1.26, 0, 2.89, z, red));
    for (const u of [-0.74, 0.74]) paint.push(dye(rod(0.78, 0.78, 0.14, 0, -0.07, 0, 14).rotateZ(pi / 2).translate(u, 3.64, z), red));
    for (const u of span(7, 1.21)) paint.push(dye(rod(0.6, 0.6, 0.138, 0, -0.07, 0, 12).rotateZ(pi / 2).translate(u, 3.64, z), 0xceb181));
  }
  paint.push(dye(rod(0.21, 0.075, 6, 0, 8, 1), ink), block(3.2, 0.16, 0.16, 0, 11.4, 1, ivory),
    block(2.4, 0.21, 0.24, 0, 12.7, 1, ivory), dye(rod(0.18, 0.18, 0.3, 0, 14, 1), red));
  for (const d of [-1, 1]) {
    paint.push(pipe([d * 1.6, 8.05, 1], [0, 12.55, 1], 0.053, zinc));
    paint.push(dye(rod(0.24, 0.24, 0.32, d * 2.83, 8.1, 0.2, 10), d > 0 ? 0x166551 : red));
  }
  return group(made(paint, 'paint'), signs.mesh());
}
WATERFRONT.push({
  name: 'Fire Station 5 and fireboat Leschi', lat: 47.603646, lon: -122.338783, look: 90, clear: 17, build: fireStation, body: [station],
  move(o, t, night) {
    const boat = o.children[1];
    boat.position.set(1.6, -o.position.y + Math.sin(t * 1.1) * 0.08, 38);
    boat.rotation.z = Math.sin(t * 0.8) * 0.018;
    lit(o, t, night);
  },
});
