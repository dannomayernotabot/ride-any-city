import * as THREE from 'three';
import type { Landmark } from './index';
import { bar, box, dye, Facade, flood, group, join, lathe, lights, made, type P2, type Parts, plate, prism, rect, rod, shine } from './kit';

const pi = Math.PI, silver = 0xd3d8da, dark = 0x24252a, lime = 0xcdc3b0;
const cube = box(1, 1, 1).toNonIndexed();
cube.deleteAttribute('uv');
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(cube.clone().scale(w, h, d).translate(x, y, z), c);
const shape = (p: P2[]) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
const row = (n: number, step: number) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * step);
const four = (parts: Parts, motif: Parts) => {
  const side = join(motif);
  for (let i = 0; i < 4; i++) parts.push(side.clone().rotateY(i * pi / 2));
};
const arch = (x: number, y: number, r: number, foot: number) => new THREE.Shape().moveTo(x - r, foot).lineTo(x - r, y)
  .absarc(x, y, r, pi, 0, true).lineTo(x + r, foot).closePath();

// A pair of bronze doors, with kick plates, rails and handles.
function doors(frame: Parts, glass: Parts, x: number, z: number, width: number, c: number) {
  glass.push(block(width, 3.15, 0.12, x, 1.43, z, 0x394549));
  for (const s of [-1, 1]) {
    for (const dx of [0.065, width / 2]) frame.push(block(0.1, 3.1, 0.18, x + s * dx, 1.45, z - 0.04, c));
    frame.push(block(0.06, 0.68, 0.12, x + s * 0.26, 1.18, z - 0.16, 0xc6aa73));
  }
  for (const y of [0.13, 1, 2.95]) frame.push(block(width, y === 1 ? 0.09 : 0.24, 0.17, x, y, z - 0.06, c));
}

// The map gives the building one elevation even when the sidewalk rises along a block.
function landing(parts: Parts, w: number, x: number, z: number, rise: number, c: number, turn = 0) {
  const n = Math.ceil(rise / 0.18);
  for (let i = 0; i < n; i++) {
    const top = rise * (1 - i / n);
    parts.push(block(w, top + 2, 0.33, x, top / 2 - 1, z - 0.165 - i * 0.33, c).rotateY(turn));
  }
}

const lex: P2[] = [[-32.3, -32], [30.6, -32], [30.6, 32], [21.7, 31.8], [-6.7, 23.6], [-32.3, 19.9]];

const lexBody: P2[] = [lex[0], [-8.8, -32], [-8.8, -33.12], [8.8, -33.12], [8.8, -32], ...lex.slice(1),
  [-32.3, 8.8], [-33.42, 8.8], [-33.42, -8.8], [-32.3, -8.8]];

function chrysler() {
  const white = 0xe0ddd5, walls = new Facade(), stone: Parts = [], steel: Parts = [], glass: Parts = [], neon: Parts = [], crown: Parts = [];
  const step = (p: P2[], a: number, b: number, style: 'piers' | 'marble' = 'piers') => {
    walls.ring(p, a + 0.55, b, { style: 'piers', colour: white, floor: 3.35, bay: 2.42, above: true, seed: style === 'marble' ? 0.03 : 0.077 });
    stone.push(prism(p, b, b + 0.55, 0xc9c7bf));
  };
  stone.push(prism(lex, -2, 0.4, dark), prism(lex, 5.05, 6.15, dark));
  walls.ring(lex, 0.4, 5.05, { style: 'glass', colour: dark, bay: 2.3, floor: 5.2, above: true });
  step(lex, 5.6, 15, 'marble');
  // The two light courts leave the shaft visible all the way down to the fourth floor.
  for (const s of [-1, 1]) {
    const left = s < 0;
    const wing = (x: number, u: number, z: number, back: number, end: number): P2[] =>
      [[s * x, -z], [s * u, -z], [s * u, end], [s * x, back]];
    step(wing(left ? 13.8 : 12, left ? 32.3 : 30.6, 32, left ? 22.6 : 25.1, left ? 19.9 : 30.8), 15, 50, 'marble');
    step(wing(left ? 13.8 : 12, left ? 26 : 25, 26.4, left ? 22.6 : 25, left ? 20.8 : 25), 50, 70);
    step(wing(left ? 13.8 : 12, left ? 23.4 : 22.2, 23.4, left ? 22.6 : 23, left ? 21 : 23), 70, 80);
  }
  // Graduated brick fins at the heads of the window strips on Lexington.
  for (const s of [-1, 1]) {
    for (const [y, front, x, width, n] of [[50, 32, s < 0 ? -23.05 : 21.3, 18.55, 8], [70, 26.4, s < 0 ? -19.9 : 18.5, s < 0 ? 12.2 : 13, 5]]) {
      for (const dx of row(n + 1, width / n)) {
        const top = y + 0.44 + (Math.abs(dx) > width * 0.4 ? 0.88 : 0);
        stone.push(block(0.48, top - y + 6.9, 0.53, x + dx, (top + y - 6.9) / 2, -front, white),
          block(0.74, 0.42, 0.73, x + dx, top, -front, 0xbcb6a8));
      }
      stone.push(block(width, 0.56, 0.32, x, y - 0.45, -front, dark));
    }
  }
  step(rect(39.6, 28.5, -0.7), 80, 90);
  step(rect(35, 28.5), 90, 185);
  // Shorten the arms above the eight stainless steel eagles.
  const cross: P2[] = [[-9.5, -14.25], [9.5, -14.25], [9.5, -12.8], [12.7, -9.6], [17.5, -9.6], [17.5, 9.6], [12.7, 9.6], [9.5, 12.8], [9.5, 14.25], [-9.5, 14.25], [-9.5, 12.8], [-12.7, 9.6], [-17.5, 9.6], [-17.5, -9.6], [-12.7, -9.6], [-9.5, -12.8]];
  step(cross, 185, 199);
  // Centre of the H, between the wings.
  step(rect(25.8, 28.5, -0.9), 15, 80);
  for (const [a, z] of [[0, -32], [pi / 2, -32.3]]) {
    const rise = a === 0 ? 2.58 : 0.72;
    landing(stone, 13.6, 0, z - 1.04, rise, 0x787775, a);
    const place = (g: THREE.BufferGeometry) => g.translate(0, 0, z).rotateY(a);
    stone.push(place(block(17.6, 17.3, 0.7, 0, 6.65, -0.28, dark)));
    // Black granite pilasters and stainless lintels continue into the shopfronts.
    for (const x of row(13, 4.76)) if (Math.abs(x) > 9 && (a === 0 || x > -19)) {
      stone.push(place(block(0.54, 6.2, 0.46, x, 2.85, -0.13, dark)));
      steel.push(place(block(0.12, 5, 0.15, x, 2.55, -0.36, silver)));
    }
    for (const s of [-1, 1]) {
      const w = a && s < 0 ? 11 : 21.7;
      for (const y of [5.18, 5.74, 5.95]) steel.push(place(block(w, 0.09, 0.28, s * (8.8 + w / 2), y, -0.12, silver)));
    }
    glass.push(place(plate(arch(0, 7.4, 6.8, 0), 0.18, -0.74, 0x344451)));
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
      steel.push(place(block(0.095, 15.15 - i * 0.35, 0.18, s * (7.53 + i * 0.21), 7.36 - i * 0.15, -0.69, silver)));
    }
    for (const x of row(10, 1.26)) {
      const tip = rise + 4.9 + (6 - Math.abs(x)) * 0.4;
      for (const s of [-1, 1]) steel.push(place(dye(bar([x, rise + 3.5, -0.97], [x + s * 0.62, tip, -0.97], 0.065, 0.065, 5), silver)));
    }
    for (const x of row(21, 0.63)) {
      const h = 7.4 + Math.sqrt(46.24 - x * x);
      steel.push(place(block(0.105, h - 3 - rise, 0.25, x, (h + 3 + rise) / 2, -0.84, silver)));
    }
    for (const r of [6.8, 7.05, 7.32]) {
      steel.push(place(dye(new THREE.TorusGeometry(r, 0.095, 4, 24, pi).translate(0, 7.4, -0.88), silver)));
      for (const s of [-1, 1]) steel.push(place(block(0.18, 7.5, 0.2, r * s, 3.7, -0.88, silver)));
    }
    const f: Parts = [], g: Parts = [];
    for (const x of row(5, 2.6)) doors(f, g, x, -0.98, 2.48, 0xa3a29a);
    steel.push(place(join(f).translate(0, rise, 0)), place(block(13.7, 0.45, 1.5, 0, rise + 3.3, -1.25, silver)));
    glass.push(place(join(g).translate(0, rise, 0)));
    for (const x of row(5, 2.6)) {
      neon.push(place(block(2.18, 0.09, 0.25, x, rise + 3.06, -1.65, 0xfff4de)));
      for (const s of [-1, 1]) steel.push(place(block(0.09, 0.4, 1.65, x + 1.21 * s, rise + 3.25, -1.28, silver)));
    }
    for (const y of [rise + 4, rise + 5.7, rise + 7.4, rise + 9.1]) steel.push(place(block(2 * Math.sqrt(46.24 - Math.max(0, y - 7.4) ** 2), 0.12, 0.26, 0, y, -0.81, silver)));
  }
  for (const [a, w, d] of [[0, 35, 28.5], [pi / 2, 28.5, 35], [pi, 35, 28.5], [-pi / 2, 28.5, 35]]) {
    const turn = (g: THREE.BufferGeometry) => g.translate(0, 0, -d / 2).rotateY(a);
    for (const x of row(9, 2.35)) {
      steel.push(turn(block(0.31, 95, 0.42, x, 151.5, 0, silver)));
    }
    for (const x of row(9, 2.28)) {
      const h = 16 - Math.abs(x) * 0.7;
      glass.push(turn(block(1.05, h, 0.36, x, 199 + h / 2, d / 2 - 13.9, dark)));
      steel.push(turn(block(0.24, h + 2, 0.65, x + 0.86, 199 + h / 2, d / 2 - 13.75, silver)));
    }
    stone.push(turn(block(w, 3.1, 0.45, 0, 103, 0, 0x585756)));
    for (const x of row(7, w / 7)) {
      steel.push(turn(dye(new THREE.TorusGeometry(1.25, 0.24, 4, 10, pi).translate(x, 102.5, -0.24), silver)),
        turn(dye(rod(0.65, 0.65, 0.3, 0, 0, 0, 12).rotateX(-pi / 2).translate(x, 102.5, -0.2), silver)));
    }
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 1);
      steel.push(turn(plate(shape([[-0.8, 182], [-0.8, 186], [3.1, 186.3], [4.1, 185.6], [4.5, 184.3], [3.2, 184.7], [1, 183]]), 1.4, -0.7, silver).rotateY(pi / 2).translate(x, 0, 0)));
      for (const side of [-1, 1]) {
        steel.push(turn(oval(x + side * 0.69, 185.64, -3.1, 0.09, 0.16, 0.18, dark)));
        for (let k = 0; k < 3; k++) steel.push(turn(block(0.18, 0.18, 3.1 - k * 0.57, x + side * 0.69, 185.66 - k * 0.46, -1.15, silver)));
      }
      for (let j = 0; j < 3; j++) steel.push(turn(block(1.4, 0.45, 4 - j * 0.85, x, 104 - j * 0.53, -1.6 + j * 0.4, silver)));
    }
  }
  // Cross two barrel vaults at each terrace. The V lights follow the edges of the triangular windows.
  const face: Parts = [], trim: Parts = [], lit: Parts = [];
  for (const [r, depth, peak, n] of [[11.3, 13.8, 228, 7], [10.4, 11.4, 235, 6], [9.3, 10, 242, 5], [8.1, 8.8, 249, 4], [6.6, 7, 256, 3], [4.6, 5.1, 262, 3], [3.5, 3.9, 267, 2]]) {
    const y = peak - r, z = -depth;
    face.push(plate(arch(0, y, r, peak === 228 ? 199 : peak - 19), depth + 0.1, z, 0xaebcc7, 14));
    // Recessed seams pick out each curved stainless-steel terrace in daylight.
    face.push(dye(new THREE.TorusGeometry(r - 0.42, 0.13, 4, 22, pi).translate(0, y, z - 0.03), 0x52616b));
    for (const radius of [r, r - 0.65]) trim.push(dye(new THREE.TorusGeometry(radius, 0.18, 4, 20, pi).translate(0, y, z), silver));
    for (const a of row(n + 1, 2.48 / n)) {
      const x = Math.sin(a), v = Math.cos(a);
      trim.push(dye(bar([x * r * 0.31, y + v * r * 0.31, z], [x * r, y + v * r, z], 0.07, 0.17, 4), silver));
    }
    for (const angle of row(n, 2.48 / n)) {
      const point = (u: number, t: number): P2 => [u * Math.cos(angle) + t * Math.sin(angle), y + t * Math.cos(angle) - u * Math.sin(angle)];
      const b = (r - 0.9) / n, tip = point(0, (r - 0.85) * 0.49);
      const ends = [point(-b, r - 0.87), point(b, r - 0.87)];
      trim.push(plate(shape([tip, ...ends]), 0.16, z - 0.13, 0x14212b));
      for (const p of ends) lit.push(dye(bar([...tip, z - 0.2], [...p, z - 0.2], 0.16, 0.16, 4), 0xdde5e8));
    }
  }
  four(crown, face); four(steel, trim); four(neon, lit);
  crown.push(prism(rect(22, 22), 199, 282, silver, rect(0.8, 0.8)),
    lathe([[3, 262], [2.9, 267], [2.5, 269], [1.55, 274], [0.78, 282], [0.21, 319]], silver, 12));
  // Include the mapped shop inside the Lexington wing, but spare the low building behind it.
  const tower = group(walls.mesh(), made(stone, 'stone'), made(steel, 'steel'), made(glass, 'glass'), made(crown, 'paint'), lights(neon, 0xe6f4ff));
  for (const part of tower.children) part.position.set(-3, 0, 5);
  return tower;
}

const plaza = rect(65.6, 65.6);

function oneWorld() {
  const frame: Parts = [], podium: Parts = [], glass: Parts = [], lamps: Parts = [], radio: Parts = [], beacon: Parts = [];
  const r = 32.8, h = 56.8, blue = 0x68c1ff, satin = 0xa8b4ba;
  // At the roof the four corners have opened into the four sides of a diamond.
  const octagon = (a: number): P2[] => [[-a, -r], [a, -r], [r, -a], [r, a], [a, r], [-a, r], [-r, a], [-r, -a]];
  const skin = new Facade().ring(octagon(r - 0.08), h, 416, {
    style: 'glass', colour: blue, bay: 1.53, floor: 4.07, above: true, top: octagon(0.08),
  }).mesh();
  // Use the distance along each of the eight planes so the mullions stay vertical even at the tips.
  const { position, grid, info, tint } = skin.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const side = Math.floor(i / 6), a = side * pi / 4;
    grid.setX(i, 24 - (position.getX(i) * Math.cos(a) + position.getZ(i) * Math.sin(a)) / 1.525);
    info.setX(i, 1.525);
    if (side % 2) tint.setXYZ(i, 0.48, 0.78, 0.95);
  }
  const side: Parts = [], fins: Parts = [], windows: Parts = [], strips: Parts = [];
  for (const s of [-1, 1]) {
    side.push(dye(bar([s * r, h, -r], [0, 416, -r], 0.64, 0.47, 5), silver));
    side.push(block(0.6, h, 0.65, s * (r - 0.24), h / 2, -r, silver));
  }
  for (const s of [-1, 1]) side.push(block(22.8, 2.32, 0.78, s * 21.38, -0.84, -32.83, 0x53606b));
  // The glass blades over the louvres turn a little further at each floor.
  for (let j = 0; j < 14; j++) {
    const y = (j + 0.5) * h / 14;
    for (const x of row(80, 0.82)) {
      if (j < 5 && Math.abs(x) < 10) continue;
      const tilt = Math.sin(j * 0.46 + x * 0.058) * 0.74;
      fins.push(dye(new THREE.PlaneGeometry(0.74, 4.01).rotateY(pi / 2 + tilt).translate(x, y, -33.1), tilt < 0 ? 0x9fbac4 : 0xc4d6dd));
    }
    if (j < 5) for (const s of [-1, 1]) side.push(block(22.55, 0.12, 0.87, s * 21.47, y + h / 28, -33, satin));
    else side.push(block(65.5, 0.12, 0.87, 0, y + h / 28, -33, satin));
  }
  podium.push(prism(plaza, -2, h, 0x657b88));
  for (const s of [-1, 1]) side.push(block(1, 20.6, 1.1, s * 10.4, 10, -33.1, silver));
  windows.push(block(20, 20.3, 0.2, 0, 10.1, -32.98, 0x7e9ca9));
  for (const x of row(13, 1.64)) side.push(block(0.09, 20.3, 0.2, x, 10.1, -33.11, satin));
  for (const x of row(6, 3.75)) {
    for (const y of [6.8, 11.4, 15.45, 19.35]) {
      side.push(dye(rod(0.105, 0.105, 0.45, 0, 0, 0, 6).rotateX(pi / 2).translate(x, y, -33.34), silver));
    }
    side.push(block(0.036, 15.2, 0.048, x, 12.65, -33.3, silver));
  }
  for (const y of [9.42, 13.5, 17.4]) side.push(block(20, 0.14, 0.3, 0, y, -33.22, satin));
  for (const y of [52.8, 56.7]) strips.push(block(65.4, 0.18, 0.18, 0, y, -33.41, 0xb0c7d5));
  four(frame, side); four(glass, windows); four(podium, fins); four(lamps, strips);
  // The plaza slopes across the site. Step each entrance up to its own landing.
  const lobby: Parts = [], panes: Parts = [], bulbs: Parts = [];
  for (const x of row(5, 3.75)) {
    doors(lobby, panes, x, -33.32, 3.45, satin);
    lobby.push(block(3.57, 0.1, 0.7, x, 0.035, -33.35, satin),
      block(3.54, 0.09, 0.26, x, 4.23, -33.17, silver));
  }
  // Stainless soffit, canopy and stays.
  lobby.push(block(21, 0.22, 6.5, 0, 5.35, -36, 0x95b2be));
  for (const x of row(9, 2.55)) {
    lobby.push(block(0.15, 0.42, 6.6, x, 5.24, -36, silver),
      dye(bar([x, 5.4, -38.8], [x, 9.35, -32.8], 0.066, 0.066, 5), silver));
    bulbs.push(block(0.09, 0.08, 6.15, x, 5.03, -36, 0xfff4df));
  }
  lobby.push(block(21, 0.4, 0.24, 0, 5.27, -39.26, silver), block(20.3, 0.4, 0.7, 0, 3.22, -33.2, satin));
  for (const x of row(6, 3.75)) {
    lobby.push(block(0.24, 5.05, 0.72, x, 2.5, -33.26, satin), block(0.36, 0.65, 0.81, x, 0.23, -33.28, silver));
    bulbs.push(block(0.075, 2.62, 0.05, x, 1.87, -33.63, 0xe0faff));
  }
  const portals = join(lobby), pane = join(panes), light = join(bulbs);
  [2.8, 1, 0.85, 0.95].forEach((y, i) => {
    const put = (part: THREE.BufferGeometry) => part.clone().translate(0, y, 0).rotateY(i * pi / 2);
    frame.push(put(portals)); glass.push(put(pane)); lamps.push(put(light));
    landing(podium, 20.6, 0, -33.4, y, 0x979992, i * pi / 2);
  });
  // The louvred crown follows the same taper as the glass below it.
  const rim = (y: number) => octagon(0.08 + (416 - y) * (r - 0.16) / (416 - h)).map(([x, z]): P2 => [x * 1.006, z * 1.006]);
  radio.push(prism(rim(395), 395, 415.9, 0x344552, rim(415.9)));
  for (let y = 395; y < 416; y += 1.45) {
    const band = rim(y).map(([x, z]): P2 => [x * 1.005, z * 1.005]);
    frame.push(prism(band, y, y + 0.32, satin));
  }
  frame.push(prism(octagon(0.18), 415.6, 417, silver));
  // Three annular maintenance decks and the guyed mast.
  radio.push(dye(rod(16.8, 16.8, 14, 0, 417, 0, 32), 0x55636d));
  for (const y of [417, 423, 429]) radio.push(lathe([[16, y], [22, y], [22, y + 1.4], [16, y + 1.4]], silver, 48));
  for (let i = 0; i < 32; i++) {
    const a = i * pi / 16;
    radio.push(block(0.44, 13.4, 0.44, 0, 423.7, 21.5, satin).rotateY(a));
    if (i % 4 === 0) radio.push(dye(bar([21 * Math.sin(a), 430, 21 * Math.cos(a)], [0, 481, 0], 0.11, 0.11, 4), silver));
  }
  radio.push(lathe([[4.5, 430], [3.9, 445], [2.6, 458], [2.6, 483], [1.95, 486], [1.95, 510], [1.1, 514], [1.1, 535], [0.54, 541]], satin, 16));
  for (let y = 434; y <= 535; y += 4) {
    const w = y < 448 ? 4.6 : y < 485 ? 3.3 : y < 515 ? 2.5 : 1.6;
    radio.push(dye(rod(w, w, 0.63, 0, y, 0, 12), y % 12 === 2 ? 0x566371 : silver));
  }
  beacon.push(dye(rod(1.2, 1.2, 1.5, 0, 534, 0), 0xf0faff), dye(rod(0.79, 0.5, 1.3, 0, 540, 0), 0xffffff));
  return group(skin, made(frame, 'steel'), made(glass, 'glass'), made(podium, 'paint'), made(radio, 'paint'), lights(lamps, 0xd2edff), lights(beacon, 0xf6fbff));
}

// The two long faces are 23 degrees apart. Round the point and carry the cornices around it.
const wedge = (out = 0): P2[] => {
  const p: P2[] = [];
  for (const a of row(5, 0.686)) p.push([(3.65 + out) * Math.sin(a), -26.1 - (3.65 + out) * Math.cos(a)]);
  return [...p, [14.5 + out, 27], [13.6 + out * 0.8, 28.8 + out * 0.7], [11.5, 29.4 + out],
    [-11.3, 24.8 + out], [-13.2 - out * 0.8, 23.8 + out * 0.65], [-13.65 - out, 22.2]];
};
const shop: P2[] = [[-1.4, -37], [1.4, -37], [3.59, -26.8], [-3.59, -26.8]];

function flatiron() {
  const walls = new Facade(), stone: Parts = [], iron: Parts = [], glass: Parts = [], brass: Parts = [], sand = 0xd1bca1, trim = 0xe2d2b9, bronze = 0x43392d;
  const p = wedge(), lamps: Parts = [];
  function band(y: number, high: number, out: number, c: number) {
    stone.push(prism(wedge(out), y, y + high, c));
  }
  const bay = { style: 'plaster', bay: 2.93, floor: 3.85, colour: sand, seed: 0.279, above: true } as const;
  band(-2, 2.35, 0.08, 0x8c8172);
  walls.ring(p, 0.2, 5.7, { ...bay, style: 'glass', colour: 0x6e736b, bay: 2, floor: 6 });
  // Match the pilasters on both streets even though Broadway has a longer frontage.
  for (const i of [-1, 4, 7, 10]) {
    const skip = i < 0 ? [4, 7, 10] : p.map((_, k) => k).filter(k => k !== i);
    const width = i < 0 ? 5.9 : Math.hypot(p[i][0] - p[(i + 1) % p.length][0], p[i][1] - p[(i + 1) % p.length][1]) / (i === 7 ? 4 : 9);
    const single = { ...bay, bay: width / 2, skip };
    walls.ring(p, 5.6, 14.1, { ...single, style: 'hall', bay: width, floor: 8.5, colour: lime });
    walls.ring(p, 14.1, 60, single).ring(p, 60, 64, { ...single, style: 'hall' }).ring(p, 64, 68, single);
    walls.ring(p, 68, 76.8, { ...single, style: 'hall', bay: width, floor: 8.8 }).ring(p, 76.8, 80.2, single);
  }
  for (const [y, h, d] of [[5.45, 0.36, 0.28], [13.4, 0.48, 0.45], [14, 0.33, 0.68], [17.7, 0.48, 0.35], [25.3, 0.32, 0.23],
    [56, 0.34, 0.23], [63.7, 0.42, 0.53], [67.55, 0.7, 0.82], [76.6, 0.44, 0.39], [79.8, 0.62, 0.56], [80.7, 0.64, 1.25], [81.34, 0.45, 1.7]]) {
    band(y, h, d, trim);
  }
  band(13.89, 0.11, 0.47, 0xa89376);
  band(67.36, 0.19, 0.39, 0xa08b70);
  band(80.34, 0.45, 0.28, 0x9d876e);
  band(81.79, 0.4, 0.19, sand);
  const pent: P2[] = [[-1.75, -21], [0.7, -21], [9.7, 23.9], [-9.9, 20.1]];
  walls.ring(pent, 82.1, 87.6, { ...bay, style: 'loft', floor: 5, colour: 0x877967 });
  iron.push(prism(pent, 87.3, 88, 0x746e65));
  for (const i of [4, 7, 10]) {
    const [x, z] = p[i], [u, v] = p[(i + 1) % p.length], len = Math.hypot(u - x, v - z);
    const at = (g: THREE.BufferGeometry) => g.rotateY(Math.atan2(z - v, u - x)).translate((u + x) / 2, 0, (v + z) / 2);
    const n = i === 7 ? 4 : 9, w = len / n;
    for (const j of row(n + 1, w)) {
      stone.push(at(block(1.42, 14, 0.55, j, 6.5, -0.13, lime)), at(block(1.57, 1.08, 0.8, j, 0.29, -0.2, 0xab9984)),
        at(block(1.15, 8.5, 0.62, j, 72.45, -0.13, sand)), at(block(1.68, 0.8, 0.85, j, 75.4, -0.29, trim)));
      for (let k = 0; k < 16; k++) stone.push(at(block(1.55, 0.42, 0.69, j, 1.3 + k * 0.75, -0.16, trim)));
      for (const y of [16, 65.9]) stone.push(at(dye(rod(0.45, 0.45, 0.32, 0, 0, 0, 10).rotateX(-pi / 2).translate(j, y, -0.03), trim)));
    }
    for (const j of row(n, w)) {
      for (const y of [9.61, 72.26]) {
        iron.push(at(block(2.35, 0.24, 0.21, j, y, -0.08, bronze)));
        stone.push(at(dye(new THREE.TorusGeometry(1.33, 0.135, 5, 16, pi).translate(j, y + 1.98, -0.11), trim)));
        for (const s of [-1, 1]) stone.push(at(block(0.27, 4.5, 0.29, j + s * 1.33, y - 0.27, -0.08, trim)));
        stone.push(at(block(0.48, 0.62, 0.49, j, y + 3.33, -0.18, trim)),
          at(block(3.36, 0.22, 0.57, j, y - 2.48, -0.23, trim)));
        iron.push(at(block(0.085, 5.68, 0.19, j, y + 0.4, -0.07, bronze)));
      }
    }
    for (const j of row(4 * n, w / 4)) {
      stone.push(at(block(0.62, 0.85, 1.06, j, 80.45, -0.48, sand)), at(block(0.42, 0.28, 1.33, j, 80.42, -0.61, trim)));
    }
    for (const j of row(n, w)) {
      iron.push(at(block(w - 1.28, 0.17, 0.26, j, 3.28, -0.08, bronze)));
      for (const s of [-1, 1]) iron.push(at(block(0.13, 5.18, 0.23, j + s * 1.57, 2.8, -0.06, bronze)));
    }
    // Three banks of oriels on Broadway and Fifth. Keep the window rows level with the wall.
    if (i !== 7) for (const j of [-3 * w, 0, 3 * w]) {
      const outline: P2[] = [[j - 1.68, -1.15], [j + 1.68, -1.15], [j + 3.04, 0.05], [j - 3.04, 0.05]];
      const world = outline.map(([a, b]): P2 => [(u + x) / 2 + (a * (u - x) - b * (v - z)) / len, (v + z) / 2 + (a * (v - z) + b * (u - x)) / len]);
      walls.ring(world, 25.58, 56, { ...bay, bay: 2.55 });
      stone.push(at(prism(outline, 25.4, 25.85, sand)), at(prism(outline, 55.65, 56.25, trim)));
      for (let k = 1; k < 8; k++) stone.push(at(prism(outline, 25.43 + k * 3.8, 25.64 + k * 3.8, trim)));
    }
    const f: Parts = [], g: Parts = [];
    // On 22nd Street the centre line falls on a pier between two bays.
    const entry = i === 7 ? w / 2 : 0;
    doors(f, g, entry, -0.29, 3.1, bronze);
    iron.push(at(join(f)), at(block(w - 1.25, 0.22, 1.3, entry, 3.35, -0.6, bronze)),
      at(block(3.25, 3.42, 0.28, entry, 1.62, -0.1, bronze)));
    glass.push(at(join(g)));
  }
  for (const s of [-1, 1]) for (const [y, h] of [[4, 9.8], [68, 8.8]]) {
    const x = s * 2.4, z = -29;
    stone.push(lathe([[0.81, 0], [0.81, 0.45], [0.62, 0.6], [0.56, 1], [0.5, h - 1], [0.8, h - 0.54], [0.8, h]], trim, 14).translate(x, y, z),
      block(1.72, 0.45, 1.65, x, y + h - 0.1, z, trim));
  }
  // Single-storey shop tucked against the foot of the prow.
  iron.push(prism(shop, -2, 0.5, bronze), prism(shop, 3.3, 4, bronze), prism(shop, 4, 4.17, 0x85786b));
  walls.ring(shop, 0.38, 3.42, { ...bay, style: 'glass', bay: 1.45, floor: 3, colour: 0x8f9a99 });
  for (const s of [-1, 1]) for (let k = 0; k <= 7; k++) {
    const x = s * (1.4 + k * 2.19 / 7), z = -37 + k * 10.2 / 7;
    iron.push(block(0.15, 3.85, 0.15, x, 1.95, z, bronze));
    brass.push(block(0.09, 3.34, 0.09, x + s * 0.07, 1.9, z - 0.06, 0xb49b65));
  }
  // Return the bronze fascia and the brass beading down both sides of the shop.
  for (const s of [-1, 1]) {
    const edge = (g: THREE.BufferGeometry) => g.rotateY(s * Math.atan2(2.19, 10.2)).translate(s * 2.5, 0, -31.9);
    for (const y of [0.42, 2.94, 3.35, 3.92]) brass.push(edge(block(0.15, 0.065, 10.4, s * 0.045, y, 0, 0xb69962)));
    for (const z of row(28, 0.373)) brass.push(edge(block(0.09, 0.14, 0.14, 0, 0, 0, 0xbaa273).rotateX(pi / 4).translate(s * 0.06, 3.62, z)));
  }
  for (const y of [3.37, 3.88]) brass.push(block(2.89, 0.075, 0.12, 0, y, -37.05, 0xc3ab73));
  for (const j of row(9, 0.295)) brass.push(block(0.16, 0.16, 0.07, 0, 0, 0, 0xb39862).rotateZ(pi / 4).translate(j, 3.63, -37.04));
  for (const s of [-1, 1]) {
    const dx = s * 1.32;
    iron.push(block(0.24, 0.44, 0.38, dx, 3.08, -37.12, bronze));
    lamps.push(block(0.14, 0.31, 0.12, dx, 3.1, -37.3, 0xffe5ac));
  }
  for (const y of [14.5, 18.35, 64.33, 77.28, 80.5]) {
    for (const a of row(14, 0.192)) {
      stone.push(block(0.28, 0.33, 0.32, 0, y, -3.69, trim).rotateY(a).translate(0, 0, -26.1));
    }
  }
  iron.push(block(2.96, 0.16, 0.61, 0, 3.33, -37.21, bronze));
  lamps.push(block(2.38, 0.06, 0.16, 0, 3.23, -37.37, 0xffedbe));
  doors(iron, glass, 0, -37.11, 2.46, bronze);
  return group(walls.mesh(), made(stone, 'ashlar'), made(iron, 'paint'), made(glass, 'glass'), made(brass, 'gold'), lights(lamps, 0xffdbae));
}

const rockBase: P2[] = [[-28.6, -79.4], [-15.5, -79.4], [-15.5, -81.35], [16.5, -81.35], [16.5, -79.4], [28.6, -79.4],
  [28.6, 61.2], [24, 61.2], [24, 81.3], [-22.2, 81.3], [-22.2, 61.2], [-28.6, 61.2]];

const oval = (x: number, y: number, z: number, w: number, h: number, d: number, c: number) =>
  dye(new THREE.SphereGeometry(1, 10, 6).scale(w, h, d).translate(x, y, z), c);

function rockefeller() {
  const walls = new Facade(), stone: Parts = [], metal: Parts = [], glass: Parts = [], gold: Parts = [], lamps: Parts = [];
  const trim = 0xdad1bc, bronze = 0x584833, granite = 0x5d5751;
  const office = { style: 'piers', colour: lime, bay: 2.4, floor: 3.85, above: true, seed: 0.247 } as const;
  stone.push(prism(rockBase, -2, 0.52, granite), prism(rockBase, 9.45, 10.1, trim));
  walls.ring(rockBase, 0.52, 9.45, { ...office, bay: 4.35, floor: 4.7, style: 'glass', colour: 0x696655 });
  // The long studio block behind the tower has three terraces.
  for (const [a, b, start] of [[10, 20, -66], [20, 40, -42], [40, 43, -16.3]]) {
    const p: P2[] = [[-24, start], [-14.95, start], [-14.95, 1.68], [-8.85, 1.68], [-8.85, 19], [10.45, 19],
      [10.45, 1.68], [16.25, 1.68], [16.25, start], [24, start], [24, 56], [-24, 56]];
    walls.ring(p, a === 10 ? 10.1 : a + 0.56, b - 0.18, { ...office, skip: [1, 2, 3, 4, 5, 6, 7] });
    stone.push(prism(p, b - 0.18, b + 0.56, 0xbcb5a7));
  }
  const west = rect(46, 25.3, 0.92, 68.65);
  walls.ring(west, 10.1, 69.4, { ...office, bay: 2.55 });
  stone.push(prism(west, 69.4, 70, 0x948e83), block(31.5, 2, 12.2, 1, 70.98, 68, granite));
  for (const x of row(15, 2.88)) {
    stone.push(block(0.78, 9.7, 0.84, x + 1, 4.8, 81.3, lime));
    if (Math.abs(x) < 6) {
      const frame: Parts = [], pane: Parts = [];
      doors(frame, pane, 0.44 - x, -81.6, 2.52, bronze);
      metal.push(join(frame).rotateY(pi)); glass.push(join(pane).rotateY(pi));
    }
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      const x = 0.6 + s * (10.24 + 4.25 * j), z = j < 2 ? -81.35 : -79.4;
      stone.push(block(0.96, 9.8, 0.72, x, 4.79, z, trim), block(1.18, 2.24, 0.96, x, 0.08, z, granite));
    }
    metal.push(block(17.9, 0.4, 3.72, 0.6 + s * 18.85, 4.37, -81.18, bronze));
    for (let j = 0; j < 4; j++) {
      const x = 0.6 + s * (12.365 + 4.25 * j), z = j ? -79.55 : -81.48;
      metal.push(block(3.5, 0.19, 0.37, x, 3.34, z, bronze),
        dye(bar([x, 4.5, -82.9], [x, 7.4, z + 0.3], 0.052, 0.052, 5), bronze));
      for (const dx of [-0.59, 0.59]) metal.push(block(0.085, 9.34, 0.35, x + dx, 4.74, z, bronze));
    }
    for (const dx of row(8, 2.1)) lamps.push(block(0.11, 0.08, 2.1, 0.6 + s * 18.85 + dx, 4.16, -81.7, 0xffedc7));
  }
  // Narrow dark spandrels divide the two tiers of shop windows along the avenues.
  for (const s of [-1, 1]) {
    metal.push(block(0.45, 0.7, 139.9, s * 28.6, 5.02, -9.1, bronze));
    for (const z of row(32, 4.32)) {
      metal.push(block(0.22, 9.24, 0.1, s * 28.64, 4.93, z - 9.1, bronze));
    }
  }
  // The eastern edge and both broad shoulders recede independently.
  for (const [low, high, nose, start] of [[10, 45, -81.35, -76.4], [45, 125, -81.35, -72], [125, 133, -81.35, -66.2],
    [133, 175, -78.9, -66.2], [175, 190, -78.9, -59.1], [190, 220, -76.5, -59.1], [220, 235, -76.5, -50.9], [235, 245, -72, -50.9], [245, 259, -72, 0]]) {
    const p: P2[] = high === 259 ? rect(19.4, 70.4, 0.6, -36.8) :
      [[-9.1, nose], [10.3, nose], [10.3, start], [16.25, start], [16.25, 1.68], [10.45, 1.68],
        [10.45, 19], [-8.85, 19], [-8.85, 1.68], [-14.95, 1.68], [-14.95, start], [-9.1, start]];
    walls.ring(p, low === 10 ? 10.1 : low + 0.44, high - 0.25, office);
    stone.push(prism(p, high - 0.25, high + 0.44, trim));
    for (const x of row(9, 2.425)) stone.push(block(0.61, high - low, 0.5, x + 0.6, (low + high) / 2, nose, trim));
    if (high < 259) for (const x of [-14.95, 16.25]) {
      const n = Math.round((1.68 - start) / office.bay);
      for (const z of row(n + 1, (1.68 - start) / n)) stone.push(block(0.45, high - low, 0.52, x, (low + high) / 2, z + (start + 1.68) / 2, trim));
    }
  }
  // Top of the Rock has a narrow upper deck behind the glass windbreaks.
  for (const s of [-1, 1]) {
    glass.push(block(0.14, 2.7, 70, 0.6 + s * 9.4, 260.65, -36.8, 0x809499));
    metal.push(block(0.24, 0.15, 70, 0.6 + s * 9.4, 262, -36.8, bronze));
    for (const z of row(29, 2.45)) metal.push(block(0.11, 2.7, 0.13, 0.6 + s * 9.4, 260.7, z - 36.8, silver));
    for (const z of row(33, 4.32)) {
      stone.push(block(0.77, 9.8, 0.94, s * 28.6, 4.82, z - 9.1, lime),
        block(0.94, 2.1, 1.06, s * 28.6, 0.15, z - 9.1, granite));
    }
    metal.push(block(0.6, 0.45, 140.6, s * 28.74, 4.8, -9.1, bronze));
  }
  stone.push(block(10, 1.2, 41, 0.6, 259.95, -36.8, lime));
  for (const z of [-61, -12]) stone.push(block(9.8, 3.6, 9.4, 0.6, 261.1, z, lime), block(10.6, 0.43, 10, 0.6, 263, z, trim));
  for (const s of [-1, 1]) {
    for (const z of row(5, 17.28)) {
      const f: Parts = [], g: Parts = [];
      doors(f, g, 0, -29.07, 2.74, bronze);
      f.push(block(4.1, 0.38, 2.16, 0, 3.48, -29.54, bronze));
      metal.push(join(f).rotateY(s * pi / 2).translate(0, 0, z - 6.94));
      glass.push(join(g).rotateY(s * pi / 2).translate(0, 0, z - 6.94));
    }
  }
  landing(stone, 18.6, 0.6, -82.77, 0.87, granite);
  // Three bronze portals and a carved, gilded sunburst over the centre door.
  stone.push(block(19.6, 17.2, 0.9, 0.6, 8.2, -81.62, lime));
  for (const i of [-1, 0, 1]) {
    const x = 0.6 + i * 6.05, h = i ? 8.2 : 11, w = i ? 4 : 4.3;
    metal.push(block(w + 0.38, h + 0.42, 0.43, x, h / 2, -82.25, bronze));
    glass.push(block(w, h, 0.16, x, h / 2, -82.48, 0x739696));
    for (const dx of row(7, w / 6)) metal.push(block(0.075, h - 3.97, 0.14, x + dx, (h + 3.97) / 2, -82.61, bronze));
    for (let y = 4.12; y < h; y += 0.64) metal.push(block(w, 0.08, 0.15, x, y, -82.64, bronze));
    const leaves: Parts = [], panes: Parts = [];
    for (const dx of [-0.96, 0.96]) doors(leaves, panes, x + dx, -82.74, 1.88, bronze);
    metal.push(join(leaves).translate(0, 0.87, 0));
    glass.push(join(panes).translate(0, 0.87, 0));
    metal.push(block(w + 0.24, 0.28, 1.04, x, 4.13, -82.96, bronze));
    lamps.push(block(w, 0.08, 0.31, x, 3.97, -83.2, 0xffedc7));
    for (const s of [-1, 1]) {
      stone.push(block(0.84, h + 4, 1.25, x + s * 2.57, (h + 3) / 2, -82.23, trim),
        block(0.94, 2.24, 1.43, x + s * 2.57, 0.08, -82.27, granite));
      metal.push(block(0.25, 4.7, 0.3, x + s * 2.57, 3.63, -82.96, bronze));
      lamps.push(block(0.12, 4.42, 0.09, x + s * 2.57, 3.63, -83.11, 0xffedc7));
    }
    stone.push(block(4.66, 4.25, 0.81, x, h + 2.32, -82.37, 0xbfa886));
    for (const a of row(13, 0.169)) {
      const u = Math.sin(a), v = Math.cos(a);
      gold.push(plate(shape([[x, h + 2], [x + u * 2.36, h + 2 + v * 2.18], [x + u * 2.36 + 0.16, h + 2 + v * 2.18]]), 0.1, -82.88, 0xe2b344));
    }
    stone.push(oval(x, h + 2.3, -82.95, 0.58, 0.78, 0.4, trim),
      oval(x, h + 2.26, -83.32, 0.12, 0.23, 0.18, trim));
    // Eyebrows, long swept locks and the two arms of the compass.
    for (const s of [-1, 1]) {
      stone.push(dye(bar([x + s * 0.04, h + 2.5, -83.32], [x + s * 0.44, h + 2.58, -83.26], 0.095, 0.07, 5), trim));
      for (let k = 0; k < 4; k++) {
        const y = h + 2.91 - k * 0.19;
        stone.push(dye(bar([x + s * 0.24, y, -83.08], [x + s * (1.43 + k * 0.16), y - 0.23 - k * 0.21, -82.94], 0.16, 0.035, 6), trim));
      }
    }
    if (!i) for (const dx of row(7, 0.14)) {
      stone.push(dye(bar([x + dx, h + 2.02, -83.22], [x + dx * 1.44, h + 0.85 + Math.abs(dx), -83.25], 0.15, 0.046, 6), trim));
    }
    for (const s of [-1, 1]) {
      stone.push(dye(bar([x + s * 0.31, h + 1.83, -82.96], [x + s * 1.8, h + 1.06, -83], 0.36, 0.18, 7), trim));
      gold.push(dye(bar([x, h + 2.2, -83.38], [x + s * 2, h - 0.3, -83.12], 0.075, 0.04, 5), 0xf2cb63));
    }
  }
  // Move the origin 15 m towards Sixth Avenue so the clear circle catches both ends.
  return group(group(walls.mesh(), made(stone, 'stone'), made(metal, 'paint'), made(glass, 'glass'), made(gold, 'gold'), lights(lamps, 0xffe2a7)).translateZ(-15));
}

const station: P2[] = [[-59, -51.8], [56.4, -51.8], [59.5, -49.8], [60, -43], [59, 51.8], [-59, 51.8]];

function inscription() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048; canvas.height = 128;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#514334'; pen.font = 'bold 107px serif'; pen.textAlign = 'center';
  pen.fillText('G R A N D   C E N T R A L   T E R M I N A L', 1024, 98, 2020);
  const map = new THREE.CanvasTexture(canvas);
  const o = new THREE.Mesh(new THREE.PlaneGeometry(24, 1.62).rotateY(pi).translate(0, 28.68, -55.33), new THREE.MeshBasicMaterial({ map, alphaTest: 0.42 }));
  o.material.addEventListener('dispose', () => map.dispose());
  return o;
}

function grandCentral() {
  const walls = new Facade(), stone: Parts = [], metal: Parts = [], glass: Parts = [], lamps: Parts = [], roof: Parts = [];
  const grey = 0xb7afa0, trim = 0xdad2c2, bronze = 0x4d4438, patina = 0x516e68;
  const offices = { style: 'piers', colour: lime, bay: 3.1, floor: 4, above: true, seed: 0.035 } as const;
  stone.push(prism(station, -2, 0.65, grey), prism(station, 6.6, 7.25, lime), prism(station, 24.4, 25.5, trim));
  walls.ring(station, 0.4, 6.8, { ...offices, style: 'glass', colour: 0x707265, bay: 2.8, floor: 6.4 });
  walls.ring(station, 7, 24.6, offices);
  // The long shallow ridge is over the main concourse, behind the clock.
  const hall = rect(87, 75, 0, 5.5);
  walls.ring(hall, 25.3, 34, { ...offices, style: 'hall', bay: 4.8, floor: 9 });
  stone.push(prism(hall, 33.4, 34.8, lime));
  roof.push(prism(rect(88.5, 76.6, 0, 5.5), 34.7, 41.2, 0x787d78, rect(76, 9, 0, 5.5)),
    block(76.5, 0.65, 9.3, 0, 41.4, 5.5, 0x636c6c));
  for (const s of [-1, 1]) {
    for (const x of row(23, 3.35)) roof.push(dye(bar([x, 41.3, 5.5 + s * 4.5], [x, 34.8, 5.5 + s * 38.3], 0.13, 0.13, 4), 0xa2a29a));
    for (const z of row(6, 12.6)) {
      roof.push(block(9.2, 1.42, 7.6, s * 51, 26.15, z, 0x777970), block(9.6, 0.28, 7.9, s * 51, 26.9, z, 0x93958b));
    }
    for (const y of [7.1, 20.56, 24.92]) stone.push(block(1.58, 0.53, 102.5, s * 59.15, y, 0, trim));
    for (const z of row(16, 6.36)) {
      stone.push(block(1.3, 24.6, 1.46, s * 59.23, 12.1, z, grey),
        block(1.65, 1.15, 1.85, s * 59.23, 6.76, z, trim));
    }
  }
  // Ten columns flank the three great windows. The vertical bars hide the bridges inside them.
  stone.push(block(72, 33.5, 20.5, 0, 15.4, -42.3, lime));
  for (const x of [-32.6, -20.2, -17.1, -10.3, -7.2, 7.2, 10.3, 17.1, 20.2, 32.6]) {
    const z = -53.34;
    stone.push(block(2.87, 1.55, 2.8, x, 7.22, z, grey),
      lathe([[1.39, 7.88], [1.39, 8.32], [1.12, 8.58], [1.08, 8.91], [0.96, 25.57], [1.17, 25.85], [1.37, 26.3]], trim, 20).translate(x, 0, z),
      block(2.85, 0.65, 2.83, x, 26.59, z, trim));
    // A bell of overlapping acanthus leaves below each abacus.
    for (let k = 0; k < 12; k++) {
      const a = k * pi / 6;
      stone.push(prism(rect(0.31, 0.35, 0, 0.94), 25.27, 26.22, k % 2 ? lime : trim, rect(0.53, 0.46, 0, 1.28)).rotateY(a).translate(x, 0, z));
    }
    for (let i = -6; i <= 6; i++) {
      const a = i * pi / 10;
      stone.push(dye(bar([x + Math.sin(a) * 1.07, 8.74, z - Math.cos(a) * 1.07],
        [x + Math.sin(a) * 0.95, 25.66, z - Math.cos(a) * 0.95], 0.076, 0.067, 4), 0xe2dbc9));
    }
  }
  for (const x of [-26.4, 0, 26.4]) {
    const r = 4.58, y = 21.1;
    lamps.push(plate(arch(x, y, r, 7.5), 0.24, -52.83, 0x253846, 18));
    for (const radius of [r, r + 0.33, r + 0.65]) {
      stone.push(dye(new THREE.TorusGeometry(radius, 0.2, 6, 32, pi).translate(x, y, -52.97), trim));
      for (const s of [-1, 1]) stone.push(block(0.39, 14, 0.74, x + s * radius, 14.1, -52.86, trim));
    }
    for (const dx of row(15, 0.575)) {
      const high = y + Math.sqrt(r * r - dx * dx);
      metal.push(block(0.085, high - 7.5, 0.14, x + dx, (high + 7.5) / 2, -52.96, bronze));
    }
    for (const y0 of [12.3, 16.7, y]) {
      for (const dy of [-0.36, 0.36]) metal.push(block(9.18, 0.09, 0.29, x, y0 + dy, -53.09, bronze));
    }
    for (const s of [-1, 1]) metal.push(block(0.27, 16.54, 0.45, x + 2.85 * s, 15.84, -53.06, bronze));
    metal.push(dye(new THREE.TorusGeometry(1.18, 0.105, 5, 20, pi).translate(x, y, -53.13), bronze));
    for (let k = 1; k <= 7; k++) {
      const a = k * pi / 8;
      metal.push(dye(bar([x, y, -53.03], [x + r * Math.cos(a), y + r * Math.sin(a), -53.03], 0.053, 0.053, 5), bronze));
    }
    for (const v of [8, 12.3, 16.7, y]) metal.push(block(9.22, 0.25, 0.51, x, v, -52.97, bronze));
    for (let i = 1; i < 12; i++) {
      const a = i * pi / 12;
      stone.push(block(0.21, i === 6 ? 1.45 : 0.95, 0.57, 0, 5.02, 0, grey).rotateZ(a - pi / 2).translate(x, y, -53.06));
    }
  }
  for (const x of [-13.7, 13.7]) {
    walls.ring(rect(4.6, 1, x, -52.68), 7, 26.7, { ...offices, bay: 4.6, floor: 6.5 });
    stone.push(block(5.5, 0.58, 1.9, x, 20.05, -53, trim), block(5.4, 0.48, 1.65, x, 13.53, -53, trim));
  }
  for (const [w, h, y, d] of [[73, 0.9, 27, 3], [72, 2.55, 28.71, 2.4], [74, 0.48, 30.05, 3.55], [75, 0.65, 30.56, 4.2], [72, 1.4, 31.56, 2.2], [72.6, 0.26, 32.35, 2.6]]) {
    stone.push(block(w, h, d, 0, y, -54, h > 1 ? lime : trim));
  }
  for (const x of row(60, 1.2)) stone.push(block(0.54, 0.5, 0.68, x, 29.76, -55.4, grey));
  for (let i = 0; i < 8; i++) {
    const top = -0.17 * i;
    stone.push(block(72.2, top + 2, 0.34, 0, top / 2 - 1, -53.45 - 0.34 * i, grey));
  }
  // The entrance bays sit in shadow behind the green copper canopy.
  stone.push(block(72.6, 0.62, 4.75, 0, 6.93, -53.3, trim));
  for (const x of row(12, 6)) {
    metal.push(block(5.6, 6.57, 0.55, x, 3.21, -52.84, bronze));
    glass.push(block(5.22, 3.2, 0.18, x, 4.74, -53.14, 0x70725f));
    for (const dx of [-1.3, 1.3]) doors(metal, glass, x + dx, -53.25, 2.42, bronze);
    for (const dx of row(7, 0.84)) metal.push(block(0.065, 3.15, 0.18, x + dx, 4.8, -53.3, bronze));
    lamps.push(block(3.9, 0.16, 0.45, x, 4.13, -54.32, 0xffdfac));
  }
  for (const x of row(13, 6)) {
    stone.push(block(0.91, 8.6, 1.59, x, 2.4, -53, grey), block(1.12, 1.5, 1.9, x, 0.21, -53, lime));
    metal.push(dye(bar([x, 6.68, -53.6], [x, 4.47, -56.7], 0.07, 0.07, 5), bronze));
  }
  roof.push(block(72.4, 0.34, 4.7, 0, 4.43, -54.75, patina), block(72.6, 0.5, 0.22, 0, 4.4, -57.05, 0x354f49));
  for (const x of row(25, 3)) {
    roof.push(block(0.12, 0.51, 4.1, x, 4.4, -54.98, 0x364d46));
  }
  for (const x of row(12, 6)) {
    roof.push(block(4.12, 0.21, 0.58, x, 4.26, -54.32, bronze));
    for (const dx of [-1.3, 1.3]) metal.push(block(2.44, 0.17, 0.24, x + dx, 3.13, -53.28, bronze));
  }
  // Tiffany dial and the broken pediment.
  const cy = 34.65;
  for (const [r, z, c] of [[3.4, -55.45, trim], [2.75, -55.78, grey], [2.33, -56, bronze], [2.02, -56.12, 0xffebbf]]) {
    (r < 2.1 ? lamps : stone).push(dye(rod(r, r, 1.5, 0, 0, 0, 48).rotateX(pi / 2).translate(0, cy, z), c));
  }
  for (let i = 0; i < 60; i++) {
    metal.push(block(i % 5 ? 0.041 : 0.088, i % 5 ? 0.12 : 0.18, 0.064, 0, 1.87, 0, bronze).rotateZ(i * pi / 30).translate(0, cy, -56.89));
  }
  for (let i = 1; i <= 12; i++) {
    const numeral = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][i - 1];
    const stroke = (x: number, slope: number) => metal.push(block(0.036, 0.32, 0.07, 0, 0, 0, bronze)
      .rotateZ(slope).translate(x, 1.54, 0).rotateZ(i * pi / 6).translate(0, cy, -56.91));
    [...numeral].forEach((letter, j) => {
      const x = ((numeral.length - 1) / 2 - j) * 0.193;
      if (letter === 'I') stroke(x, 0);
      else for (const s of [-1, 1]) stroke(x + (letter === 'V' ? 0.044 * s : 0), -s * 0.31);
    });
  }
  const hands = [1.18, 1.65].map((h, i) => {
    const hand = made([block(0.14 - i * 0.046, h + 0.31, 0.09, 0, h / 2 - 0.16, 0, dark)], 'paint');
    hand.position.set(0, cy, -57 - i * 0.12);
    return hand;
  });
  for (const s of [-1, 1]) {
    stone.push(plate(shape([[s * 1.9, 31], [s * 2.9, 35.6], [s * 10, 32.42], [s * 12, 31]]), 3, -55.4, lime));
    for (let i = 0; i < 4; i++) stone.push(oval(s * (3.2 + i * 1.25), 33.7 - i * 0.39, -55.2, 1.08, 0.84, 0.82, trim));
  }
  for (const s of [-1, 1]) {
    stone.push(oval(s * 6, 33.24, -53.78, 2.9, 1.44, 1.4, grey));
    for (const j of row(5, 0.57)) stone.push(oval(s * (5.88 + j), 33.54, -54.89, 0.68, 0.59, 0.62, lime));
  }
  stone.push(oval(0, 37.58, -53.9, 2.06, 0.84, 1.26, grey));
  // Folded drapery and a wing on either side of the clock.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = s * (3.12 + i * 0.29), y = 35.4 - i * 0.43;
      stone.push(dye(bar([s * 2.38, 34.95, -55.6], [x + s * 1.37, y, -55.76], 0.29, 0.08, 7), trim));
    }
    stone.push(plate(shape([[s * 5, 34.7], [s * 7.3, 36.4], [s * 10.4, 32.2], [s * 7.2, 32]]), 2, -54.62, lime));
  }
  // Mercury stands between the seated figures of Hercules and Minerva.
  for (const s of [-1, 0, 1]) {
    const x = 5.8 * s, z = -54, y = s ? 34.9 : 40.4;
    stone.push(oval(x, y + 4.39, z + 0.08, 0.77, 0.58, 0.76, lime),
      oval(x, y + 3.96, z - 0.66, 0.12, 0.23, 0.17, trim));
    if (!s) {
      stone.push(dye(bar([2.12, 38.93, -54.8], [2.94, 44, -54.8], 0.11, 0.095, 6), lime));
      for (const t of [-1, 1]) stone.push(plate(shape([[2.85, 43.27], [2.84 + t * 0.88, 43.97], [2.84 + t * 0.6, 43.34], [2.73, 43.05]]), 0.24, -54.91, trim));
    }
    stone.push(oval(x, y + 1.7, z, 1.24, 1.86, 0.91, trim), oval(x, y + 3.93, z, 0.67, 0.92, 0.69, trim));
    for (const t of [-1, 1]) {
      const knee = x + t * 0.87 + s * 1.13;
      stone.push(oval(x + t * 0.7, y + 2.68, z, 0.64, 0.62, 0.72, trim),
        oval(x + t * 2.42, y + 0.26 + t * 0.6, z - 0.8, 0.31, 0.39, 0.33, trim),
        oval(x + t * 1.26, y - 3.1, z - 0.46, 0.36, 0.34, 0.72, trim));
      for (let j = 0; j < 4; j++) stone.push(dye(bar([x + t * (0.38 + j * 0.16), y + 1.6, z - 0.64],
        [knee + t * (j - 1.5) * 0.25, y - 1.41 + j * 0.19, z - 0.92], 0.16, 0.22, 6), lime));
      stone.push(dye(bar([x + t * 0.57, y + 0.6, z], [knee, y - 0.93, z - 0.66], 0.6, 0.43, 8), trim),
        dye(bar([knee, y - 0.93, z - 0.66], [x + t * 1.26, y - 3.1, z - 0.18], 0.45, 0.28, 8), trim),
        dye(bar([x + t * 0.74, y + 2.81, z], [x + t * 1.92, y + 1.48, z - 0.34], 0.46, 0.33, 8), trim),
        dye(bar([x + t * 1.92, y + 1.48, z - 0.34], [x + t * 2.42, y + 0.26 + t * 0.6, z - 0.8], 0.34, 0.24, 8), trim));
      if (!s) stone.push(plate(shape([[t * 0.35, 44.3], [t * 1.77, 45.74], [t * 1.32, 44.55], [t * 0.45, 44]]), 0.5, -54.32, trim));
    }
  }
  return group(walls.mesh(), made(stone, 'ashlar'), made([...metal, ...roof], 'copper'), made(glass, 'glass'), lights(lamps, 0xffdf9f), inscription(), ...hands);
}

export const MANHATTAN: Landmark[] = [
  {
    name: 'Chrysler Building', lat: 40.751647, lon: -73.975367, look: 299.1, clear: 34, body: [lexBody.map(([x, z]): P2 => [x - 3, z + 5])], build: chrysler,
    move(o, _, night) { flood(o.children[2], night, 0xe9f3ff, 0.18, 18); flood(o.children[4], night, 0xdfeaff, 0.19, 500); shine(o, night, 5); },
  },
  {
    name: 'One World Trade Center', lat: 40.713001, lon: -74.013189, look: 207.3, clear: 38, body: [rect(66.9, 66.9)], build: oneWorld,
    move(o, _, night) { flood(o.children[3], night, 0x80baff, 0.83, 80); flood(o.children[4], night, 0x789fff, 2, 660); shine(o, night, 3); },
  },
  {
    name: 'Flatiron Building', lat: 40.741045, lon: -73.98964, look: 17.6, clear: 17, build: flatiron, body: [[...shop.slice(0, 2), ...wedge().slice(4), shop[3]]],
    move(o, _, night) { flood(o, night, 0xffe6bf, 0.23, 70); shine(o, night, 1.5); },
  },
  {
    name: '30 Rockefeller Plaza', lat: 40.759228, lon: -73.979803, look: 119.2, clear: 56, build: rockefeller, body: [rockBase.map(([x, z]): P2 => [x, z < -81 ? -97.96 : z - 15])],
    move(o, _, night) { flood(o, night, 0xffe8bb, 0.33, 50); shine(o, night); },
  },
  {
    name: 'Grand Central Terminal', lat: 40.752652, lon: -73.977281, look: 209.2, clear: 42, build: grandCentral,
    body: [[station[0], [-36.5, -51.8], [-36.5, -53.9], [36.5, -53.9], [36.5, -51.8], ...station.slice(1)]],
    move(o, time, night) {
      flood(o, night, 0xffdfa2, 0.49, 82); shine(o, night, 0.87);
      o.children[6].rotation.z = (10 + 10 / 60 + time / 3600) * pi / 6;
      o.children[7].rotation.z = (10 + time / 60) * pi / 30;
    },
  },
];
