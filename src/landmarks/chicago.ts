import * as THREE from 'three';
import type { Landmark } from './index';
import { bar, box, dye, Facade, flood, group, join, lathe, lights, made, ngon, type P2, type Parts, plate, prism, rect, rod, shine } from './kit';

const tau = Math.PI * 2, black = 0x222328;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, colour: number) => dye(box(w, h, d, x, y, z), colour);

/** The transmitters stand on a broad steel skirt. The top whip carries a red obstruction light. */
function mast(steel: Parts, red: Parts, x: number, z: number, foot: number, tip: number, striped = false) {
  const h = tip - foot, white = 0xe5e3dc;
  steel.push(dye(rod(3.1, 2, 5, x, foot, z, 12), 0x949392));
  for (let i = 0; i < 10; i++) {
    const y = foot + h * i / 10, r = i < 5 ? 1.7 : i < 8 ? 1 : 0.42;
    steel.push(dye(rod(r, r, h / 10, x, y, z, 10), striped && i % 2 ? 0xb14738 : white));
    if (i && i < 8) steel.push(dye(rod(r + 0.46, r + 0.46, 0.55, x, y, z, 12), 0x747479));
  }
  red.push(dye(rod(0.46, 0.36, 0.85, x, tip - 0.8, z), 0xff3d22));
}

// The Wacker and Franklin Street lobbies have banks of revolving doors.
function doors(frame: Parts, glass: Parts, centre: number, z: number, count: number) {
  for (let k = 0; k < count; k++) {
    const x = centre + (k - (count - 1) / 2) * 3.55;
    glass.push(dye(rod(1.43, 1.43, 3.2, x, 0, z, 24), 0x41505a));
    frame.push(dye(rod(1.5, 1.5, 0.26, x, 3.17, z, 24), black), dye(rod(1.48, 1.48, 0.18, x, -0.05, z, 24), 0x797876));
    for (const s of [-1, 1]) {
      frame.push(block(0.085, 3.1, 0.11, x + s, 1.54, z - 1.04, 0x898681), block(0.08, 3.1, 0.08, x + s * 0.05, 1.54, z - 1.44, black),
        block(0.78, 0.05, 0.06, x + s * 0.5, 1.05, z - 1.37, 0xd6d2bf));
    }
  }
}

const podium = rect(119.2, 92.5), cx = 16.6, cz = 5.2;
/** Wacker Drive is west. The long side of the top floor runs straight away from it. */
function willis() {
  const walls = new Facade(), frame: Parts = [], glass: Parts = [], roof: Parts = [], lamps: Parts = [], red: Parts = [], radio: Parts = [];
  // One row per east-west strip, south to north within each row. Start each face on its neighbour's roof.
  const heights = [[260, 442, 200], [355, 442, 355], [200, 355, 260]], w = 23.35;
  heights.forEach((row, j) => row.forEach((top, i) => {
    const x = cx + (i - 1) * w, z = cz + (j - 1) * w, p = rect(w, w, x, z);
    const start = [heights[j - 1]?.[i], row[i + 1], heights[j + 1]?.[i], row[i - 1]];
    start.forEach((low, k) => {
      const base = low ?? 10;
      if (base >= top) return;
      walls.ring(p, base, top, { style: 'bands', colour: 0x131820, bay: w / 8, floor: 4, above: true, skip: [0, 1, 2, 3].filter(a => a !== k) });
      const side = (u: number, y: number, b: number, h: number, d: number, c: number) =>
        block(b, h, d, u, y, -w / 2, c).rotateY(-k * tau / 4).translate(x, 0, z);
      for (let b = 0; b < 8; b++) frame.push(side((b - 4) * w / 8, (base + top) / 2, 0.52, top - base, 0.68, 0x20262f));
      for (const [a, b] of [[114, 128], [249, 260], [344, 355], [418, 442]]) if (a >= base && b <= top) {
        frame.push(side(0, (a + b) / 2, w, b - a, 0.33, 0x070910));
        for (let y = a + 1; y < b; y += 1.35) frame.push(side(0, y, w, 0.16, 0.48, 0x25272a));
      }
    });
    frame.push(prism(p, top - 0.7, top, black));
    roof.push(block(w - 1, 0.12, w - 1, x, top, z, 0x8e9092));
    if (top < 442) frame.push(dye(rod(4.2, 4.2, 4.9, x, top, z, 16), 0x454747), dye(rod(4.35, 4.35, 0.35, x, top + 4.8, z, 16), 0x999896));
  }));
  for (const s of [-1, 1]) mast(radio, red, cx, cz - 10.7 + s * 13.5, 442, s < 0 ? 527 : 521);
  // The four glass bays of the Ledge project out over Wacker.
  for (const i of [-3, -1, 1, 3]) {
    const x = cx + i * 2.58;
    glass.push(block(3.15, 3.14, 1.7, x, 413.6, -30.57, 0xadc7ce));
    for (const y of [412, 415.2]) frame.push(block(3.35, 0.2, 2, x, y, -30.6, 0xb3bbbd));
  }
  walls.ring(podium, 0, 10, { style: 'glass', colour: 0x485865, bay: 2.4, floor: 5, above: true });
  frame.push(prism(podium, -2, 0.33, black), block(119.6, 0.76, 92.9, 0, 9.7, 0, black));
  for (const s of [-1, 1]) {
    const p = rect(s < 0 ? 66 : 23.7, 86.4, s < 0 ? -26.6 : 40.4, -2.95);
    walls.ring(p, 10, 20, { style: 'glass', colour: 0x344551, bay: 2.3, floor: 5, above: true });
    frame.push(prism(p, 19.6, 20.3, black));
    roof.push(block(s < 0 ? 60 : 20, 0.2, 82, s < 0 ? -26.6 : 40.4, 20.3, -3, 0x69734c));
    for (let i = -12; i <= 12; i++) frame.push(block(0.36, 10, 0.48, i * 4.78, 5, s * 46.25, black));
    for (let i = -9; i <= 9; i++) frame.push(block(0.48, 10, 0.36, s * 59.6, 5, i * 4.87, black));
  }
  glass.push(block(22.3, 8.2, 15, cx, 14, -38.6, 0x597384));
  frame.push(block(22.8, 0.6, 16.9, cx, 17.8, -38.2, black), block(23.4, 0.55, 8.4, cx, 9.9, -50, black));
  for (let i = -7; i <= 7; i++) frame.push(block(0.15, 17.6, 0.36, cx + i * 1.57, 8.8, -46.29, black));
  for (let i = -10; i <= 10; i++) {
    frame.push(block(0.94, 0.16, 7.9, cx + i * 1.07, 9.56, -50, 0xac7146));
    if (i % 4 === 0) lamps.push(block(0.11, 0.09, 7.5, cx + i * 1.07, 9.45, -50, 0xffebc0));
  }
  // The garden runs around the long barrel of the winter garden skylight.
  for (let i = 0; i < 14; i++) {
    const a = (i - 7) * 0.078, b = a + 0.078;
    const at = (v: number): P2 => [19 * Math.sin(v), 4.1 + 19 * Math.cos(v)];
    const [x, y] = at(a), [u, v] = at(b);
    glass.push(block(1.5, 0.18, 28, 0, 0, 0, 0x75939b).rotateZ(-(a + b) / 2).translate((x + u) / 2 - 39, (y + v) / 2, -5));
    frame.push(block(0.18, 0.32, 28, x - 39, y, -5, black));
    if (i === 13) frame.push(block(0.18, 0.32, 28, u - 39, v, -5, black));
    for (let k = -5; k <= 5; k++) frame.push(dye(bar([x - 39, y, k * 2.8 - 5], [u - 39, v, k * 2.8 - 5], 0.17, 0.17, 5), black));
  }
  for (const z of [-19, 9]) glass.push(plate(new THREE.Shape().absarc(-39, 4.1, 19, Math.PI / 2 - 0.546, Math.PI / 2 + 0.546, false), 0.16, z - 0.08, 0x75939b));
  for (const z of [-34, 23, 33]) for (let i = 0; i < 3; i++) {
    const x = -52 + i * 10;
    roof.push(block(8, 0.65, 6, x, 20.6, z, 0xadaba7), block(7.5, 0.5, 5.5, x, 21, z, 0x435729));
    for (const s of [-1, 1]) roof.push(dye(rod(0.14, 0.1, 2, x + s * 2, 21, z), 0x624734),
      dye(new THREE.IcosahedronGeometry(1.68, 1).scale(1, 1.17, 1).translate(x + s * 2, 23.8, z), s < 0 ? 0x516638 : 0x394d28));
  }
  for (const s of [-1, 1]) {
    frame.push(block(119.4, 0.5, 0.45, 0, 5, s * 46.3, black), block(0.47, 0.5, 92.5, s * 59.6, 5, 0, black));
    for (const x of [-48, -32, -16, 41]) {
      frame.push(block(12, 0.28, 2.8, x, 4.93, s * 47.55, 0x28262a));
      for (const u of [-5, 5]) frame.push(dye(bar([x + u, 6.7, s * 46.24], [x + u, 5.05, s * 48.7], 0.045), 0x8b8e90));
    }
  }
  for (const x of [cx - 10.65, cx + 10.65]) {
    frame.push(block(0.68, 10, 0.9, x, 4.96, -46.62, 0x474344));
    lamps.push(block(0.1, 7.8, 0.08, x, 4.7, -47.08, 0xffedcc));
  }
  frame.push(block(21, 0.48, 1.84, cx, 3.53, -47, black));
  lamps.push(block(20.7, 0.09, 0.1, cx, 3.3, -47.91, 0xffdfaa));
  doors(frame, glass, cx, -46.45, 5);
  return group(walls.mesh(), made(frame, 'paint'), made(glass, 'glass'), made(roof, 'concrete'), made(radio, 'paint'), lights(red, 0xff2410), lights(lamps, 0xffe5be));
}

/** Sweep oval sections between the two ends. The lower half curves back up inside the arch. */
function bean() {
  const positions: number[] = [], faces: number[] = [], n = 144, m = 112;
  for (let i = 0; i <= n; i++) {
    const t = (i / n - 0.5) * Math.PI, x = 10.06 * Math.sin(t), r = Math.cos(t);
    const high = 4.6 + 5.46 * r, low = 4.6 - r * (6.04 + 0.011 * x * x);
    for (let j = 0; j < m; j++) {
      const a = j * tau / m, v = (1 - Math.cos(a)) / 2, z = 6.4 * r * Math.sin(a);
      const hollow = (4.99 * Math.exp(-x * x / 14) + 4.25 * Math.exp(-(x * x + z * z) / 7.5)) * r * v ** 2.1;
      positions.push(x, high + (low - high) * v + hollow, z);
      if (i < n) {
        const k = i * m + j, l = i * m + (j + 1) % m;
        if (i > 0) faces.push(k, l, i === n - 1 ? m * n : k + m);
        if (i < n - 1) faces.push(i ? l : 0, l + m, k + m);
      }
    }
  }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); hull.setIndex(faces); hull.computeVertexNormals();
  const o = new THREE.Mesh(hull, new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.03 }));
  // The game's environment map holds only the sky. Put the Michigan Avenue skyline along its horizon.
  o.material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 local;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocal = position;');
    shader.fragmentShader = 'varying vec3 local;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
      float a = atan(r.x, r.z) * 12., h = r.y / max(length(r.xz), .01);
      float b = floor(a), k = fract(sin(b * 7.237) * 472.16);
      float roof = (.14 + .5 * k) * (1. - .78 * smoothstep(-.4,.3,r.x));
      float city = smoothstep(-.16,-.06,h) * (1. - smoothstep(roof-.01,roof+.01,h));
      vec2 pane = abs(fract(vec2(a * 7., h * 58.)) - .5);
      float window = (1.-smoothstep(.26,.46,pane.x)) * (1.-smoothstep(.18,.37,pane.y));
      outgoingLight *= mix(vec3(.54,.61,.72), vec3(1.), smoothstep(-1.,0.,h));
      outgoingLight *= mix(vec3(1.),vec3(.09,.12,.155) * (.7 + .8*k + window),city);
      vec2 floorAt = local.xz + vec2(-r.z, r.x) * max(local.y,0.) / max(-r.y,.01);
      vec2 joint = abs(fract(floorAt * vec2(.8,1.6)) - .5);
      float seams = smoothstep(.46,.5,max(joint.x,joint.y)) * (1.-smoothstep(6.,17.,length(floorAt)));
      float shade = exp(-dot(floorAt * vec2(.125,.25),floorAt * vec2(.125,.25)));
      outgoingLight *= 1. - smoothstep(.05,.3,-r.y) * (.13*seams + .67*shade);
      #include <opaque_fragment>
    `);
  };
  o.castShadow = true;
  return o;
}

/** From Michigan Avenue the short side faces us. The five pairs of diagonals land on the belt girders. */
function hancock() {
  const walls = new Facade(), beams: Parts = [], glass: Parts = [], antenna: Parts = [], red: Parts = [], lamps: Parts = [];
  const width = (y: number) => 52.5 - 21.8 * y / 337, depth = (y: number) => 82.3 - 33.4 * y / 337;
  const outline = (y: number) => rect(width(y), depth(y)), belts = [7, 72, 132, 191, 253, 308];
  walls.ring(outline(0), 0, 7, { style: 'glass', colour: 0x405057, bay: 2.6, floor: 3.5, above: true, top: outline(7) });
  for (const [i, y] of belts.entries()) {
    const end = belts[i + 1] ?? 337;
    walls.ring(outline(y), y, end, { style: 'bands', colour: 0x262c35, bay: 3.2, floor: i < 2 ? 3.65 : 3.19, above: true, top: outline(end), seed: i * 0.16 });
  }
  beams.push(prism(outline(0), -2, 0.32, black), prism(outline(336), 336, 337, black, outline(337)), prism(rect(19.2, 37.8, 0, -3), 337, 343.7, black));
  for (let k = 0; k < 4; k++) {
    const span = k % 2 ? depth : width, across = k % 2 ? width : depth, turn = k * tau / 4, n = k % 2 ? 6 : 4;
    const beam = (a: number, b: number, lo: number, hi: number, w: number, d: number, c: number) => {
      const end = (u: number, y: number) => rect(w, d, u * (span(y) / 2 - 0.43), -across(y) / 2 - 0.12);
      beams.push(prism(end(a, lo), lo, hi, c, end(b, hi)).rotateY(turn));
    };
    for (let i = 0; i <= n; i++) {
      const u = 2 * i / n - 1;
      beam(u, u, -2, 336.8, Math.abs(u) === 1 ? 1.72 : 1.12, 1.5, 0x15171a);
    }
    for (const [i, lo] of belts.entries()) {
      const hi = belts[i + 1];
      if (hi) for (const s of [-1, 1]) {
        const a = s * (1 - 2.35 / span(lo)), b = -s * (1 - 2.35 / span(hi)), w = k % 2 ? 3.55 : 2.75;
        beam(a, b, lo, hi, w + 0.22, s < 0 ? 1.28 : 1.24, 0x454549);
        beam(a, b, lo, hi, w, s < 0 ? 1.57 : 1.53, 0x0d1014);
      }
      beam(0, 0, lo - 1.35, lo + 1.35, span(lo), 1.63, 0x17181a);
    }
    for (const y of [133, 254, 329]) for (let i = 0; i < 8; i++) beam(0, 0, y + i * 0.68, y + i * 0.68 + 0.52, span(y), 0.58, 0x131519);
    for (let i = 1; i < n * 4; i++) {
      const u = 2 * i / (n * 4) - 1;
      if (i % 4) beam(u, u, 8.34, 333.8, 0.16, 0.3, 0x282b30);
      beam(u, u, 0, 7, 0.15, 0.56, black);
    }
    lamps.push(block(span(335), 1.4, 0.68, 0, 335, -across(335) / 2, 0xf1ead7).rotateY(turn));
  }
  for (const s of [-1, 1]) {
    mast(antenna, red, 0, s * 15.7, 337, 457, true);
    // Shorter aerials and screened rooftop plant.
    for (let i = -3; i <= 3; i++) {
      const x = s * 9.6, z = i * 4.6 - 3;
      beams.push(block(0.58, 6.9, 0.62, x, 340.4, z, 0x3a3e40));
      if (i % 2) antenna.push(dye(rod(0.22, 0.11, 12 + i, x, 343, z), 0x636568));
    }
    for (let i = 0; i < 5; i++) beams.push(block(0.45, 0.29, 37.2, s * 9.64, 338.4 + i, -3, 0x101115));
  }
  beams.push(block(5.6, 0.56, 14.2, 27.9, 4.52, -7, black));
  beams.push(block(30.7, 0.52, 4.1, 0, 4.7, -42.45, black), block(5.7, 0.62, 26.8, -27.9, 4.5, 0, black));
  // Recessed downlights between the ribs of the canopy.
  for (let i = -10; i <= 10; i++) {
    beams.push(block(0.11, 0.14, 3.45, i * 1.45, 4.4, -42.69, 0x3b3b3a));
    if (i < 10) for (const z of [-42, -43.78]) {
      beams.push(dye(rod(0.22, 0.22, 0.1, (i + 0.5) * 1.45, 4.36, z, 12), 0x7f7970));
      lamps.push(dye(rod(0.155, 0.155, 0.05, (i + 0.5) * 1.45, 4.32, z, 12), 0xffebce));
    }
  }
  for (const s of [-1, 1]) {
    beams.push(block(1.38, 0.86, 1.84, s * 12.91, 0.4, -41.27, 0x4d4a47), block(1.36, 3.65, 0.24, s * 12.91, 2.59, -42.06, 0x2d2926));
    lamps.push(block(0.13, 2.9, 0.12, s * 12.91, 2.62, -42.2, 0xffedca));
  }
  beams.push(block(20.4, 0.72, 2, 0, 3.63, -41.88, black));
  lamps.push(block(20, 0.06, 0.08, 0, 3.33, -42.89, 0xffedbc));
  doors(beams, glass, 0, -41.25, 5);
  return group(walls.mesh(), made(beams, 'paint'), made(glass, 'glass'), made(antenna, 'paint'), lights(lamps, 0xfff2df), lights(red, 0xff3224));
}

/** The bronze horses rise out of curling fish tails. Each pair shares a low rocky base. */
function seaHorse() {
  const bronze = 0x416057, mane = 0x2b423e, p: Parts = [];
  const oval = (x: number, y: number, z: number, w: number, h: number, d: number, pitch: number, c = bronze) =>
    p.push(dye(new THREE.SphereGeometry(1, 10, 7).scale(w, h, d).rotateX(pitch).translate(x, y, z), c));
  oval(0, 1.45, -0.65, 0.86, 1.04, 2.05, 0.38);
  oval(0, 2.6, 0.76, 0.72, 1.64, 0.84, 0.28);
  oval(0, 3.35, 1.73, 0.52, 0.55, 1.16, 0.37);
  oval(0, 3, 2.59, 0.44, 0.41, 0.47, 0.25);
  p.push(dye(new THREE.TorusGeometry(0.77, 0.31, 6, 12, 4.9).rotateY(Math.PI / 2).translate(0, 1.34, -2.45), bronze));
  for (const s of [-1, 1]) {
    p.push(dye(bar([s * 0.3, 3.7, 1.2], [s * 0.39, 4.51, 1.03], 0.2, 0.02, 6), bronze),
      dye(bar([s * 0.43, 2.13, 1.1], [s * 0.82, 2.55, 2.07], 0.3, 0.2, 7), bronze),
      dye(bar([s * 0.82, 2.55, 2.07], [s * 0.83, 1.73, 2.44], 0.19, 0.15, 6), bronze),
      dye(rod(0.23, 0.17, 0.32, s * 0.83, 1.56, 2.45, 6), mane),
      dye(new THREE.IcosahedronGeometry(0.12).translate(s * 0.49, 3.57, 1.69), mane));
  }
  for (let j = 0; j < 6; j++) p.push(dye(bar([0, 2.4 + j * 0.28, j * 0.16], [0, 2.75 + j * 0.32, j * 0.22 - 0.63], 0.34, 0.06, 6), mane));
  return join(p);
}

const poolRadius = 42.67;
function buckingham() {
  const stone: Parts = [], brass: Parts = [], water: Parts = [], horse = seaHorse(), pink = 0xba8b7b, pale = 0xd4ae9e;
  stone.push(lathe([[43.36, -2], [43.36, 0.17], [43.16, 0.23], [43.16, 0.73], [43.29, 0.78], [43.29, 0.94], [43.21, 1.01], [poolRadius, 1.01], [poolRadius, 0.4]], 0xb59d8e, 144));
  water.push(dye(new THREE.CircleGeometry(poolRadius + 0.02, 144).rotateX(-Math.PI / 2).translate(0, 0.72, 0), 0x589196));
  // A parabolic arc with a thin jet at the nozzle, breaking into a wider spray as it lands.
  const pos: number[] = [], flow: number[] = [], faces: number[] = [];
  function arc(a: number, r: number, y: number, end: number, down: number, rise: number, w: number, side = 0) {
    const n = rise > 15 ? 22 : 11, c = Math.cos(a), s = Math.sin(a), phase = a * 6 + r;
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = r + (end - r) * t, h = 4 * rise * t * (1 - t), v = y + (down - y) * t + h;
      const slope = Math.atan2(down - y + 4 * rise * (1 - 2 * t), end - r);
      const start = pos.length / 3;
      for (let j = 0; j < 4; j++) {
        const b = j * tau / 4, size = w * (0.67 + t * 1.6), z = u - size * Math.sin(b) * Math.sin(slope), x = side + size * Math.cos(b);
        pos.push(x * c + z * s, v + size * Math.sin(b) * Math.cos(slope), z * c - x * s);
        flow.push(t, h, phase + (rise > 15 ? 100 : 0));
        const k = start + j, l = start + (j + 1) % 4;
        if (i) faces.push(k - 4, k, l, k - 4, l, l - 4);
      }
    }
  }
  // Three pink marble bowls, each with arcing jets and smaller spouts around the lip.
  for (const [r, lo, y, count, target] of [[15.7, 0.72, 3.4, 16, 8], [9.14, 3.4, 5.97, 12, 3], [3.66, 5.97, 8.34, 6, 0.7]]) {
    stone.push(lathe([[r - 0.65, lo - 0.3], [r - 0.65, lo + 0.27], [r - 1, lo + 0.51], [r - 1.17, y - 1.27],
      [r - 0.5, y - 1], [r - 0.19, y - 0.63], [r, y - 0.5], [r, y - 0.35], [r - 0.11, y - 0.28], [r, y - 0.16], [r, y], [r - 0.45, y], [r - 0.45, y - 0.45]], pink, 72));
    water.push(dye(new THREE.CircleGeometry(r - 0.38, 72).rotateX(-Math.PI / 2).translate(0, y - 0.1, 0), 0x72a8ae));
    for (let i = 0; i < count; i++) {
      const a = i * tau / count;
      stone.push(lathe([[0.72, lo - 0.15], [0.81, lo + 0.22], [0.61, lo + 0.46], [0.48, y - 0.94], [0.72, y - 0.68], [0.71, y - 0.24], [0, y - 0.18]], pale, 8).translate(0, 0, r - 0.35).rotateY(a));
      stone.push(dye(new THREE.TorusGeometry(0.36, 0.11, 5, 10).translate(0, y - 0.78, r + 0.23).rotateY(a), 0xd9b5a2));
      arc(a, r, y - 0.5, r + 2.5, lo - 0.2, 0.45, 0.12);
    }
    for (let i = 0; i < 12; i++) arc((i + 0.5) * tau / 12, r + 3, lo - 0.17, target, y - 0.24, 4.8, 0.12);
  }
  for (let j = 0; j < 4; j++) {
    const a = j * tau / 4 + tau / 8;
    stone.push(dye(rod(3.24, 3, 0.84, 0, 0, 25, 16).rotateY(a), 0x927869));
    for (const s of [-1, 1]) {
      brass.push(horse.clone().translate(s * 1.22, 0, 25).rotateY(a));
      arc(a, 27.9, 3, 36, 0.62, 3.3, 0.135, s * 1.22);
    }
    for (let i = -2; i <= 2; i++) arc(a - tau / 8 + i * 0.083, 32, 0.55, 19, 0.6, 9 - Math.abs(i) * 1.65, 0.16);
  }
  for (let i = 0; i < 34; i++) arc(i * tau / 34, 2.5, 8.16, 6.1, 5.8, 5.4 + (i % 2) * 1.3, 0.11);
  for (let i = 0; i < 16; i++) arc(i * tau / 16, 0.1, 8.1, 1.6 + i % 3, 8.15, 37.6 - i % 6 * 1.6, 0.21);

  // Short curtains of water spilling over the carved lip.
  for (const [r, low, high, count] of [[15.7, 0.72, 3.4, 16], [9.14, 3.4, 5.97, 12], [3.66, 5.97, 8.34, 6]]) {
    for (let i = 0; i < count; i++) for (let j = -1; j <= 1; j++) {
      const a = (i + 0.5 + j * 0.07) * tau / count, k = pos.length / 3;
      for (let h = 0; h <= 5; h++) {
        const t = h / 5, b = a + 0.04 / r * Math.sin(i + h), radius = r - 0.14 + t * 1.16;
        pos.push(radius * Math.sin(b), high + 0.06 - t * t * (high - low + 0.18), radius * Math.cos(b));
        flow.push(t, 0, a);
        if (j > -1 && h) faces.push(k + h - 7, k + h - 6, k + h, k + h, k + h - 1, k + h - 7);
      }
    }
  }
  // Detached drops follow the main jet as the pressure changes.
  for (let i = 0; i < 1250; i++) {
    const a = i * 2.4, t = (i * 0.618) % 1, d = 1 + i % 13 * 0.27, k = pos.length / 3;
    for (const [x, y] of [[-0.075, 0], [0.075, 0], [0, 0.34]]) {
      pos.push((d + x) * Math.cos(a), 8.2 + y, (d + x) * Math.sin(a));
      flow.push(t, 27 + 10 * Math.sin(a * 33), -1 - i);
    }
    faces.push(k, k + 1, k + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 3)); g.setIndex(faces);
  const jets = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { time: { value: 0 }, night: { value: 0 } },
    vertexShader: `
      attribute vec3 flow;
      varying vec3 spray;
      uniform float time;
      void main() {
        vec3 p = position;
        spray = flow;
        float phase = time * 1.8 + flow.z;
        float pressure = 1. - .235 * (1. - cos(time*.21));
        if (flow.z < 0.) {
          float t = fract(flow.x + time * .175);
          p.y += flow.y * pressure * 4.*t*(1.-t);
          p.xz *= .18 + 1.4*t;
          spray.x = t;
        } else {
          p.y += flow.y * (.066*sin(phase) - .066 + (pressure - 1.) * step(99.,flow.z));
        }
        p.x += .013 * flow.y * sin(phase + flow.x * 7.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 spray;
      uniform float time, night;
      void main() {
        float f = spray.x * 119. - time * 16. + spray.z;
        float mist = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584)) + time*.13));
        float foam = .44 + .12 * (sin(f) + sin(2.43*f)) + mist * .43;
        vec3 colour = mix(vec3(.8,1.,1.12),mix(vec3(.11,.58,2.4),vec3(1.6,.27,.53), .5+.5*sin(time*.43+spray.z*.12)),night);
        gl_FragColor = vec4(colour * (.7+foam),(.72-.41*spray.x) * (.13+.67*foam));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  jets.name = 'jets';
  const pools = new THREE.Mesh(join(water), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.32 }));
  pools.material.onBeforeCompile = shader => {
    shader.uniforms.clock = jets.material.uniforms.time;
    shader.uniforms.dark = jets.material.uniforms.night;
    shader.vertexShader = 'varying vec2 pool;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npool = position.xz;');
    shader.fragmentShader = 'varying vec2 pool; uniform float clock, dark;\n' + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      float d = length(pool);
      vec2 w = sin(pool * vec2(4.,6.) + clock * 2. + 2.*cos(pool.yx*2. - clock));
      w += .65*sin(pool.yx*9. - clock*3. + 3.*w) + .35*cos(pool*18. + clock);
      normal = normalize(normal + mat3(viewMatrix)*vec3(w.x,0.,w.y)*.095);
      float ring = abs(fract(atan(pool.x,pool.y)*.63662+.5)-.5);
      float froth = min(min(abs(d-6.), abs(d-11.6)), min(abs(d-18.2)+3.*ring,abs(d-36.)+16.*(.5-ring)));
      diffuseColor.rgb += .6 * max(0., 1.-froth + .28*w.y);
      totalEmissiveRadiance += dark * vec3(.055,.19,.38) * (.65+.3*w.x);
    `);
  };
  pools.receiveShadow = true;
  return group(made(stone, 'stone'), made(brass, 'copper'), pools, jets);
}

// The two wings follow the river, the avenue and the diagonal of the plaza between them.
const north: P2[] = [[-14.54, 50.06], [-53.29, -5.39], [-51.94, -7.34], [-27.91, -12.97], [15.62, 28.74]];
const south: P2[] = [[29.56, 19.18], [-4.74, -13.14], [-4.48, -14.2], [36.79, -14.2], [51.87, 3.57]];

function wrigley() {
  const cream = 0xded8cb, white = 0xefeae1, sand = 0xc1b6a6, walls = new Facade(), terra: Parts = [], trim: Parts = [], glass: Parts = [], lamps: Parts = [];
  // Lay the mouldings along the actual edges, including the two diagonal shop fronts.
  function wing(p: P2[]) {
    terra.push(prism(p, -2, 0.37, 0x94897d), prism(p, 69.8, 71, sand));
    walls.ring(p, 0, 7.8, { style: 'glass', colour: 0x635d52, bay: 2.7, floor: 7.8, above: true });
    walls.ring(p, 7.8, 16.2, { style: 'hall', colour: 0xccc6b9, bay: 3.45, floor: 8.4, above: true });
    walls.ring(p, 16.2, 61.6, { style: 'plaster', colour: cream, bay: 3.08, floor: 3.78, above: true, seed: 0.45 });
    walls.ring(p, 61.6, 69.9, { style: 'hall', colour: white, bay: 3.08, floor: 8.3, above: true });
    p.forEach(([x, z], i) => {
      const [u, v] = p[(i + 1) % p.length], len = Math.hypot(u - x, v - z), a = Math.atan2(z - v, u - x);
      const put = (g: THREE.BufferGeometry) => g.rotateY(a).translate(x, 0, z);
      for (const [y, h, d, c] of [[0.42, 0.38, 0.55, sand], [7.52, 0.95, 0.7, cream], [8.16, 0.28, 1.16, white], [15.94, 0.76, 0.89, cream],
        [16.53, 0.44, 1.42, white], [61.43, 0.54, 1.12, white], [68.82, 0.74, 0.95, cream], [69.46, 0.54, 1.54, white], [70.83, 0.34, 1.06, white]]) {
        terra.push(put(block(len + d * 0.6, h, d, len / 2, y, 0, c)));
      }
      if (len < 4) return;
      const n = Math.round(len / 5.55), bays = Math.round(len / 3.08);
      for (let j = 0; j <= bays; j++) {
        const t = j * len / bays;
        terra.push(put(block(j === 0 || j === bays ? 0.98 : 0.34, 52, 0.38, t, 42.5, 0, white)),
          put(block(0.66, 0.8, 1.1, t, 68.45, 0, cream)));
      }
      for (let j = 0; j < bays; j++) {
        const t = (j + 0.5) * len / bays;
        terra.push(put(block(1.06, 0.86, 0.22, t, 69.95, -0.14, sand)), put(block(0.59, 0.59, 0.25, 0, 0, 0, white).rotateZ(tau / 8).translate(t, 69.95, -0.28)));
      }
      for (let j = 0; j <= n; j++) {
        const t = j * len / n;
        terra.push(put(block(1.04, 7.6, 0.92, t, 3.8, 0, 0xccc5b9)), put(block(1.3, 0.87, 1.14, t, 0.51, 0, sand)),
          put(block(1.37, 0.61, 1.21, t, 6.91, 0, cream)), put(block(0.6, 4.95, 0.22, t, 3.93, -0.46, cream)));
        if (j === n) break;
        for (const s of [-1, 1]) terra.push(put(block(0.13, 5.62, 0.22, t + s * 0.41, 3.74, -0.48, white)));
        terra.push(put(block(1.24, 0.19, 1.28, t, 1.02, 0, cream)), put(block(1.3, 0.23, 1.36, t, 6.46, 0, sand)));
        const w = len / n, mid = t + w / 2;
        trim.push(put(block(w, 0.22, 0.35, mid, 3.85, -0.12, 0x685039)), put(block(0.13, 6.98, 0.27, mid, 3.52, -0.14, 0x89693e)));
        if (j === Math.floor(n / 2)) {
          glass.push(put(block(3.25, 3.8, 0.51, mid, 1.9, -0.11, 0x384249)));
          for (const dx of [-1.58, 0, 1.58]) trim.push(put(block(0.14, 3.83, 0.25, mid + dx, 1.91, -0.42, 0xc39a57)));
          for (const s of [-1, 1]) trim.push(put(block(0.07, 1.08, 0.17, mid + s * 0.22, 1.28, -0.45, 0xe0be76)));
          trim.push(put(block(w, 0.26, 1.77, mid, 3.96, -0.87, 0x684f30)));
        }
      }
    });
  }
  wing(south); wing(north);
  // The lower bridge rests on three arches. The higher one crosses further back.
  const bridge = new THREE.Shape();
  bridge.moveTo(-29, 0); bridge.lineTo(-29, 10.8); bridge.lineTo(-3.4, 10.8); bridge.lineTo(-3.4, 0);
  for (const [x, r] of [[-7.16, 2.04], [-16.22, 5.76], [-25.28, 2.04]]) {
    for (const z of [-12.07, -5.93]) {
      terra.push(dye(new THREE.TorusGeometry(r + 0.24, 0.22, 6, 36, Math.PI).translate(x, 9.5 - r, z), white),
        block(0.76, 0.88, 0.63, x, 9.88, z, white));
      for (const s of [-1, 1]) terra.push(block(0.4, 9.5 - r, 0.5, x + s * (r + 0.25), (9.5 - r) / 2, z, cream));
    }
    bridge.lineTo(x + r, 0); bridge.absarc(x, 9.5 - r, r, 0, Math.PI, false); bridge.lineTo(x - r, 0);
    for (const s of [-1, 1]) terra.push(block(0.65, 0.37, 6.7, x + s * (r + 0.28), 9.5 - r, -9, white));
  }
  terra.push(plate(bridge, 6, -12, cream));
  for (const x of [-28.1, -22.61, -9.82, -4.35]) {
    terra.push(block(1.51, 2.72, 6.21, x, -0.64, -9, sand), block(1.66, 0.19, 6.42, x, 0.76, -9, white));
    trim.push(block(0.56, 1.72, 0.41, x, 2.66, -12.31, 0x594834));
    lamps.push(block(0.35, 1.4, 0.22, x, 2.66, -12.49, 0xffedc6));
    for (const s of [-1, 1]) trim.push(block(0.055, 1.51, 0.1, x + s * 0.12, 2.66, -12.6, 0x92764c));
  }
  for (const [x, y, z, w] of [[-16.2, 10.5, -9, 27], [0.3, 54, 6.7, 26]]) {
    walls.ring(rect(w, 6, x, z), y, y + 5.4, { style: 'hall', colour: cream, bay: 3, floor: 5.4, above: true });
    for (const h of [y, y + 5.4]) terra.push(block(w + 0.2, 0.68, 6.8, x, h, z, white));
  }
  // Low equipment rooms behind the parapets.
  for (const [x, z, a, w] of [[-17, 12, -0.78, 35], [29, -4, -0.23, 13]]) {
    const put = (g: THREE.BufferGeometry) => g.rotateY(a).translate(x, 0, z);
    terra.push(put(block(w, 3.4, 8, 0, 72.6, 0, sand)), put(block(w + 0.6, 0.31, 8.6, 0, 74.4, 0, cream)));
    for (let i = -1; i <= 1; i++) {
      trim.push(put(dye(rod(1.4, 1.4, 0.6, i * w / 3, 74.5, 0, 12), 0x7b7470)), put(dye(rod(1.19, 1.19, 0.1, i * w / 3, 75.1, 0, 12), 0x464646)));
    }
  }
  // Smaller belfry over the north wing.
  const belfry = rect(14, 14, -35.8, -1.6);
  walls.ring(belfry, 70, 87, { style: 'hall', colour: white, bay: 3.5, floor: 8.5, above: true });
  for (const [y, w, h] of [[78, 14.8, 0.77], [86.8, 15.4, 1.1], [88.3, 12.8, 2.6]]) terra.push(block(w, h, w, -35.8, y, -1.6, white));

  for (const s of [-1, 1]) for (const u of [-1, 1]) {
    const bx = -35.8 + 6.85 * s, bz = -1.6 + 6.85 * u;
    terra.push(block(1.26, 17, 1.26, bx, 78.7, bz, white), block(1.6, 1, 1.6, bx, 87.5, bz, cream),
      dye(rod(0.76, 0.2, 1.67, bx, 87.95, bz, 8), white));
  }
  const x = 15.63, z = -7.98;
  const stage = (w: number, low: number, high: number, c = white) => terra.push(block(w, high - low, w, x, (low + high) / 2, z, c));
  walls.ring(rect(12.25, 12.25, x, z), 70, 91, { style: 'piers', colour: white, bay: 3.06, floor: 4.2, above: true });
  stage(13.48, 90.6, 91.6); stage(12.4, 91.5, 102.5, cream); stage(13.65, 102, 103.3);
  stage(11.46, 103, 115.2); stage(12.68, 114.6, 115.5);
  for (let k = 0; k < 4; k++) {
    const side = (g: THREE.BufferGeometry) => g.rotateY(k * tau / 4).translate(x, 0, z);
    for (const s of [-1, 1]) {
      terra.push(side(block(0.97, 32, 0.9, s * 5.64, 86.42, -6.18, white)), side(block(0.72, 11.4, 1, s * 4.84, 109, -5.82, white)),
        side(dye(rod(0.66, 0.38, 3.5, s * 5.24, 115.2, -5.24, 8), white)));
    }
    for (const t of [-3, 0, 3]) {
      const arch = new THREE.Shape().moveTo(-1.12, 104).lineTo(1.12, 104).absarc(0, 112, 1.12, 0, Math.PI, false);
      glass.push(side(plate(arch, 0.21, -5.82, 0x272529).translate(t, 0, 0)));
      terra.push(side(dye(new THREE.TorusGeometry(1.23, 0.21, 5, 12, Math.PI).translate(t, 112, -5.96), white)));
    }
    for (const s of [-1, 1]) for (const dx of [1.53, 4.5]) {
      terra.push(side(dye(rod(0.33, 0.29, 10.6, s * dx, 103.5, -5.87, 8), cream)),
        side(block(0.86, 0.52, 0.86, s * dx, 111.83, -5.93, white)));
    }
    // Four six-metre dials.
    trim.push(side(dye(new THREE.CircleGeometry(3.1, 48).rotateY(Math.PI).translate(0, 96.8, -6.26), 0x202123)));
    terra.push(side(dye(new THREE.TorusGeometry(3.38, 0.32, 7, 36).translate(0, 96.8, -6.27), white)));
    for (let i = 0; i < 12; i++) {
      const a = i * tau / 12;
      for (const h of [2.23, 2.87]) lamps.push(side(block(0.41, 0.06, 0.08, 0, h, 0, white).rotateZ(a).translate(0, 96.8, -6.39)));
      for (const dx of [-0.1, 0.1]) lamps.push(side(block(0.08, 0.65, 0.08, dx, 2.55, 0, white).rotateZ(a).translate(0, 96.8, -6.39)));
    }
    lamps.push(side(dye(new THREE.SphereGeometry(0.22, 8, 6).translate(0, 96.8, -6.51), white)));
  }
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8;
    terra.push(dye(rod(0.42, 0.35, 6.8, 0, 116.3, 4.1, 8).rotateY(a).translate(x, 0, z), cream),
      dye(rod(0.28, 0.21, 4.55, 0, 123.64, 2.78, 8).rotateY(a).translate(x, 0, z), cream));
    for (const [w, y, h, d] of [[1.56, 119.75, 4.9, 3.73], [0.86, 125.95, 3.12, 2.53]])
      trim.push(block(w, h, 0.2, 0, y, d, 0x525051).rotateY(a + tau / 16).translate(x, 0, z));
  }
  for (const [r, y, h] of [[4.8, 115.4, 1], [4, 116.4, 6.7], [4.6, 123, 0.78], [2.7, 123.7, 4.4], [3, 128, 0.56]])
    terra.push(dye(rod(r, r, h, x, y, z, 8), white));
  terra.push(lathe([[2.8, 128.5], [2.41, 129.6], [1.68, 130.5], [0.4, 131.4], [0.16, 133.5], [0, 133.5]], white, 16).translate(x, 0, z));
  const hands = new THREE.InstancedMesh(box(0.17, 1, 0.09, 0, 0.42, 0), new THREE.MeshStandardMaterial({ color: white, emissive: 0xfff2cb, emissiveIntensity: 0.32 }), 8);
  hands.name = 'hands';
  const place = new THREE.Matrix4(), turn = new THREE.Matrix4();
  hands.userData.setTime = (seconds: number) => {
    for (let i = 0; i < 8; i++) {
      const a = (i >> 1) * tau / 4, length = i % 2 ? 2.5 : 1.86;
      place.makeRotationY(a).setPosition(x, 96.8, z).multiply(turn.makeTranslation(0, 0, -6.5 - i % 2 * 0.1));
      place.multiply(turn.makeRotationZ(seconds * tau / (i % 2 ? 3600 : 43200))).multiply(turn.makeScale(1, length, 1));
      hands.setMatrixAt(i, place);
    }
    hands.instanceMatrix.needsUpdate = true;
  };
  hands.userData.setTime(36600);
  return group(walls.mesh(), made(terra, 'stone'), made(trim, 'paint'), made(glass, 'glass'), lights(lamps, 0xfff0cf), hands);
}

export const CHICAGO: Landmark[] = [
  {
    name: 'Willis Tower', lat: 41.878734, lon: -87.635960, look: 268.9, clear: 70, body: [podium], build: willis,
    move(o, _, night) { shine(o, night); flood(o.children[4], night, 0xe6edff, 1.8, 900); },
  },
  {
    name: 'Cloud Gate', lat: 41.882657, lon: -87.623304, look: 268.7, clear: 9, build: bean,
    body: [-1, 1].map(s => ngon(2.9, 24, 0, s * 6.3).map(([x, z]): P2 => [x, z * 1.27])),
  },
  {
    name: '875 North Michigan Avenue', lat: 41.898817, lon: -87.623093, look: 269.1, clear: 45, build: hancock, body: [rect(52.5, 82.3)],
    move(o, _, night) { shine(o, night); flood(o.children[3], night, 0xfffafa, 0.45, 500); },
  },
  {
    name: 'Buckingham Fountain', lat: 41.875792, lon: -87.618944, look: 269, body: [ngon(43.36, 96)], build: buckingham,
    move(o, time, night) {
      const jets = o.getObjectByName('jets') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
      jets.material.uniforms.time.value = time; jets.material.uniforms.night.value = night;
      flood(o, night, 0xffd0ae, 0.72);
    },
  },
  {
    name: 'Wrigley Building', lat: 41.889660, lon: -87.624800, look: 123.1, clear: 29, build: wrigley, body: [north, south, rect(1.25, 6, -9.82, -9), rect(1.25, 6, -22.61, -9)],
    move(o, time, night) {
      flood(o, night, 0xfff2db, 1.15, 230); shine(o, night, 1.5);
      o.getObjectByName('hands')!.userData.setTime(time + 36600);
    },
  },
];
