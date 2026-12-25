import * as THREE from 'three';
import { back, DRIFT, DRIFTED, moving } from '../../scene/film/marks';
import { carried, Many, send } from '../../scene/many';
import { patch } from '../../scene/materials';
import { wakes } from '../../scene/water';
import { clamp, mix, smooth } from '../../shared/geo';
import { Detail } from '../corner/detail';
import type { P3 } from '../kit';
import type { Regatta } from './race';
import { BLADE, COX_Y, COX_Z, HEEL_Y, HEEL_Z, INBOARD, LONG, OUTBOARD, PIN_X, PIN_Y, pinZ, SEAT_Y, SEATS, type Shell, sideOf, stroke, TALL, WIDE } from './stroke';

const WHITE = 0xf7f6ee, BLACK = 0x202329, STEEL = 0xadb5bb, GREEN = 0x1b7a52, RED = 0xb82932, PURPLE = 0x4b2e83, BLUE = 0x2352a1;
const CEDAR = 0x984e25, ASH = 0xd39751, BRASS = 0xc39448, GOLD = 0xe3d04a, /** The shafts of the oars. Against dark water a black one is not to be seen from the bank. */ PALE = 0xe2dccb;
// Small integers in a Detail stand for paint that changes with the crew. Each row is one livery.
const HULL = 1, LINE = 2, RIM = 3, KNEE = 4, PIN = 5, SHAFT = 6, SLEEVE = 7, BLADE_ROOT = 8, BAND = 9, TIP = 10, PLANK = 11;
const colours = [
  [GOLD, PURPLE, GOLD, BLACK, STEEL, PALE, PURPLE, WHITE, WHITE, WHITE, GOLD],
  [GREEN, WHITE, GREEN, BLACK, STEEL, PALE, GREEN, WHITE, GREEN, WHITE, GREEN],
  [RED, WHITE, WHITE, BLACK, STEEL, PALE, RED, WHITE, RED, WHITE, RED],
  [CEDAR, ASH, 0x683519, ASH, BRASS, ASH, 0x6c3922, WHITE, WHITE, WHITE, 0xb36632],
  [WHITE, WHITE, WHITE, BLACK, STEEL, PALE, BLUE, WHITE, BLUE, WHITE, WHITE],
].flat().map(k => new THREE.Color(k));
const finish = { vertexColors: true, roughness: 0.38, side: THREE.DoubleSide };
const easyHips = stroke(0.62).hips;
function paint(oar: boolean) {
  const m = moving(new THREE.MeshStandardMaterial(finish));
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, back, { colours_: { value: colours } });
    s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */ `#include <common>
      ${DRIFT} attribute vec3 kit; attribute float part; uniform vec3 colours_[55];
      ${oar ? 'attribute mat3 previous_;' : 'varying vec3 timber_;'}`)
      .replace('#include <color_vertex>', /* glsl */ `#include <color_vertex>
        if (part > .5 && part < 11.5) vColor.rgb = colours_[int(kit.x * 11. + part - .5)];
        ${oar ? 'if (part > 7.5) vColor.rgb *= 1.45;' : ''}
        if (part > 11.5) vColor.rgb = mod(floor(part / exp2(kit.y)), 2.) > .5 ? vec3(.012) : vec3(.93);
        ${oar ? '' : 'timber_ = vec3(position.x * 245. + position.y * 331., position.z, kit.x == 3. && (part == 1. || part == 11. || part == 3.) ? 1. : 0.);'}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${oar ? `// From the bank a shaft would be thinner than a dot of the picture. So the farther away, the thicker it is drawn, and the larger the blade.
          float far_ = distance(cameraPosition, (modelMatrix * instanceMatrix * vec4(2.4, 0., 0., 1.)).xyz);
          if (part >= 8.) {
            transformed = vec3(2.4, 0., 0.) + (transformed - vec3(2.4, 0., 0.)) * clamp(far_ / 26., 1., 2.1);
            transformed.z *= kit.z;
            if (kit.x == 3.) transformed.y = (transformed.y + .018) * (.24 + .48 * smoothstep(2.15, 2.6, position.x));
          } else transformed.yz *= clamp(far_ / 17., 1., 4.5);
          vec3 moved_ = drift.xyz + (mat3(instanceMatrix) - previous_) * transformed;` : `
          if (kit.x > 2.5 && part >= 12.) transformed = vec3(0.);
          ${DRIFTED}`}`);
    if (!oar) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 timber_;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grain_ = timber_.x + 1.7 * sin(timber_.y * 3. + timber_.x * .12);
        diffuseColor.rgb *= 1. + timber_.z * (1. - smoothstep(.4, 2., fwidth(grain_))) * (.09 * sin(grain_) + .06 * sin(grain_ * 2.7));`);
  };
  m.customProgramCacheKey = () => 'regatta' + oar;
  return m;
}

function model(d: Detail, m: THREE.MeshStandardMaterial) {
  const g = d.mesh(m).geometry, c = g.getAttribute('color'), tag = new Float32Array(c.count), ink = new THREE.Color();
  for (let i = 0; i < c.count; i++) {
    const k = ink.fromBufferAttribute(c, i).getHex();
    if (k < 32) tag[i] = k;
  }
  g.setAttribute('part', new THREE.BufferAttribute(tag, 1)); return g;
}

function* eight(d: Detail, lod: number) {
  const end = LONG / 2, half = WIDE / 2, fine = !lod;
  const width = (z: number) => 0.004 + (half - 0.004) * (1 - (Math.abs(z) / end) ** 3.6);
  const lip = (z: number) => 0.2 - 0.08 * (z / end) ** 4;
  const stations = fine ? [-end, -8.35, -7.85, -7.3, -6.6, -5.85, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 6.9, 7.45, 8, 8.45, end]
    : lod === 1 ? [-end, -7, -5, -2, 2, 5, 7, end] : [-end, -4, 4, end];
  for (let j = 1; j < stations.length; j++) {
    const a = stations[j - 1], b = stations[j], deck = b <= -5.85 || a >= 6.9;
    for (const sign of [-1, 1]) {
      const at = (z: number, w: number, y: number): P3 => [sign * w * width(z), y, z];
      const strip = (k: number, w: number, y: number, r: number, h: number) =>
        d.quad(k, at(a, w, lip(a) * y), at(b, w, lip(b) * y), at(b, r, lip(b) * h), at(a, r, lip(a) * h));
      if (!fine) {
        strip(HULL, 0.6, -0.6, 1, 1); strip(deck ? RIM : 0x4b4a45, 1, 1, 0, deck ? 1.1 : 0.5); continue;
      }
      strip(HULL, 0, -0.82, 0.49, -0.67); strip(HULL, 0.49, -0.67, 0.82, -0.34);
      strip(PLANK, 0.82, -0.34, 0.97, 0.06); strip(HULL, 0.97, 0.06, 1, 0.37);
      strip(PLANK, 1, 0.37, 1, 0.64); strip(LINE, 1, 0.64, 0.99, 0.76);
      strip(HULL, 0.99, 0.76, 0.97, 0.95); strip(RIM, 0.97, 0.95, 0.88, 1);
      if (deck) {
        strip(RIM, 0.88, 1, 0.56, 1.13); strip(HULL, 0.56, 1.13, 0.12, 1.2); strip(PLANK, 0.12, 1.2, 0, 1.21);
      } else {
        strip(0x58554b, 0.88, 1, 0.83, 0.12); strip(0x383b3b, 0.83, 0.12, 0.62, -0.28); strip(0x4b4e50, 0.62, -0.28, 0, -0.28);
      }
    }
    if (j % 8 === 0) yield;
  }
  if (lod === 2) return;
  for (let i = 1; i <= SEATS; i++) {
    const z = pinZ(i), side = sideOf(i), x = side * PIN_X, foot: P3 = [x, PIN_Y - 0.045, z];
    for (const dz of [-0.5, 0, 0.5]) {
      const from: P3 = [width(z + dz) * side * 0.94, lip(z + dz), z + dz];
      if (fine) d.tube(KNEE, [from, foot], [dz ? 0.013 : 0.023, 0.012], 6);
      else d.quad(KNEE, from, foot, [x, PIN_Y, z], [from[0], from[1] + 0.033, from[2]]);
    }
    if (!fine) continue;
    d.tube(PIN, [[x, PIN_Y - 0.07, z], [x, PIN_Y + 0.06, z]], [0.012, 0.012]);
    d.box(BLACK, x, PIN_Y - 0.042, z, 0.085, 0.032, 0.097);
    d.box(PIN, x, PIN_Y + 0.052, z, 0.07, 0.012, 0.086);
    const h = HEEL_Y, f = z + HEEL_Z;
    d.tube(KNEE, [[-0.24, 0.18, z - 0.36], [-0.18, -0.04, z - 0.36], [0.18, -0.04, z - 0.36], [0.24, 0.18, z - 0.36]], [0.018, 0.022, 0.022, 0.018], 5);
    for (const a of [-1, 1]) {
      const u = 0.08 * a;
      d.box(0x393939, u, 0.01, z - 0.32, 0.04, 0.12, 0.84);
      d.box(STEEL, u, SEAT_Y - 0.06, z - 0.32, 0.023, 0.022, 0.91);
      d.tube(BLACK, [[u, -0.045, f], [u, h - 0.012, f], [u, h + 0.14, f + 0.19]], [0.038, 0.055, 0.048], 5);
      d.tube(0xdcdad0, [[u, h, f - 0.045], [u, h + 0.03, f + 0.01], [u, h + 0.16, f + 0.15], [u, h + 0.175, f + 0.19]], [0.032, 0.055, 0.049, 0.018], 7);
      d.tube(BLACK, [[u, h + 0.082, f + 0.06], [u, h + 0.11, f + 0.09]], [0.057, 0.056], 7);
    }
    d.box(STEEL, 0, 0.064, f, 0.45, 0.028, 0.03);
    yield;
  }
  if (!fine) return;
  for (const z of [-5.85, 6.9]) {
    const w = width(z), h = lip(z);
    for (const a of [-1, 1]) {
      d.quad(0x514e48, [0, -0.06, z], [a * w * 0.62, -0.06, z], [a * w * 0.88, h, z], [0, 1.21 * h, z]);
    }
  }
  d.box(KNEE, 0, -0.028, 0.45, 0.038, 0.062, 12.65);
  d.box(0x363737, 0, COX_Y - 0.028, COX_Z, 0.31, 0.06, 0.36);
  d.box(BLACK, 0, 0.11, COX_Z + 0.18, 0.28, 0.23, 0.06);
  d.tube(BLACK, [[0, 0.12, 5.7], [0, 0.12, 5.58], [0, 0.12, 5.57]], [0.038, 0.074, 0], 12);
  d.box(STEEL, 0, 0.01, 5.65, 0.036, 0.14, 0.04);
  for (const a of [-1, 1]) {
    d.tube(BLACK, [[a * 0.21, 0.245, COX_Z - 0.21], [a * 0.13, 0.21, 6.88], [a * 0.06, 0.18, 8]], [0.006, 0.005, 0.005], 4);
    d.tube(PIN, [[0, 0.16, a * 8.36], [0, 0.195, a * 8.36]], [0.04, 0.028]);
    d.quad(RIM, [0, 0.215, -6.19], [a * 0.216, 0.18, -5.85], [a * 0.216, 0.26, -5.85], [0, 0.335, -6.19]);
  }
  d.quad(BLACK, [0, -0.11, 7.22], [0, -0.36, 7.5], [0, -0.36, 7.77], [0, -0.11, 7.73]);
  d.tube(WHITE, [[0, 0.144, -8.79], [0, 0.144, -8.77], [0, 0.144, -8.74], [0, 0.144, -8.71]], [0.006, 0.036, 0.04, 0.014], 10);
  // Three bits select the lanes that paint each bar of the digit.
  d.box(16, 0, 0.327, -7.65, 0.021, 0.3, 0.21);
  for (const a of [-1, 1]) {
    const bar = (mask: number, y: number, z: number, h: number, w: number) => {
      const x = a * 0.031, l = -7.65 - a * z;
      d.quad(16 + mask, [x, y, l - w / 2], [x, y, l + w / 2], [x, y + h, l + w / 2], [x, y + h, l - w / 2]);
    };
    for (const y of [0.22, 0.32, 0.42]) bar(6, y, 0, 0.027, 0.134);
    bar(7, 0.347, 0.053, 0.073, 0.028); bar(5, 0.247, 0.053, 0.073, 0.028); bar(2, 0.247, -0.053, 0.073, 0.028);
  }
}

function seat(d: Detail) {
  for (const a of [-1, 1]) {
    d.box(0x26282a, a * 0.074, -0.018, 0, 0.14, 0.036, 0.19);
    for (const z of [-0.06, 0.06]) d.tube(0x434648, [[a * 0.06, -0.034, z], [a * 0.1, -0.034, z]], [0.018, 0.018], 8);
  }
}

function oar(d: Detail) {
  const root = OUTBOARD - BLADE / 2;
  d.tube(BLACK, [[-INBOARD, 0, 0], [-INBOARD + 0.006, 0, 0], [-INBOARD + 0.48, 0, 0]], [0, 0.019, 0.022], 6);
  d.tube(SHAFT, [[-INBOARD + 0.48, 0, 0], [-0.18, 0, 0]], [0.022, 0.026], 5);
  d.tube(SLEEVE, [[-0.18, 0, 0], [0.13, 0, 0]], [0.031, 0.031], 6);
  d.tube(0xe7ae35, [[-0.075, 0, 0], [-0.063, 0, 0], [-0.028, 0, 0]], [0.03, 0.05, 0.045], 6);
  d.tube(SHAFT, [[0.13, 0, 0], [root + 0.035, 0, 0]], [0.026, 0.014], 6);
  // A spoon with a straight top edge and a deep heel. Separate strips leave sharp paint boundaries.
  const edge = (t: number, top: number, bottom: number, cup: number): P3[] =>
    [[root + t * BLADE, top * TALL, cup], [root + t * BLADE, bottom * TALL, cup]];
  let [a, b] = edge(0, 0.05, -0.06, 0);
  for (const [k, t, h, l, z] of [[BLADE_ROOT, 0.24, 0.33, -0.41, 0.012], [BLADE_ROOT, 0.49, 0.41, -0.59, 0.016], [BAND, 0.67, 0.41, -0.59, 0.013], [BLADE_ROOT, 0.8, 0.41, -0.59, 0.01], [TIP, 1, 0.37, -0.56, 0]]) {
    const [c, e] = edge(t, h, l, z); d.quad(k, a, b, e, c); a = c; b = e;
  }
}

function* launch(d: Detail, light: boolean) {
  const sheet = 0xc1c9cc, deck = 0x727e85;
  const sections = [[-3, 0.03, 0.82], [-2.49, 0.59, 0.71], [-1.7, 0.9, 0.63], [-1.2, 0.98, 0.6], [1.6, 0.98, 0.6], [3, 0.91, 0.54]];
  for (const a of [-1, 1]) {
    for (let j = 1; j < sections.length; j++) {
      const [z, w, h] = sections[j - 1], [u, v, k] = sections[j];
      d.quad(sheet, [a * w * 0.9, -0.12, z], [a * w, h, z], [a * v, k, u], [a * v * 0.9, -0.12, u]);
      d.quad(deck, [0, 0.26, z], [a * w * 0.949, 0.26, z], [a * v * 0.949, 0.26, u], [0, 0.26, u]);
      if (light) continue;
      d.quad(0x515860, [0, -0.35, z], [a * w * 0.9, -0.12, z], [a * v * 0.9, -0.12, u], [0, -0.35, u]);
      d.tube(0x353936, [[a * w, h, z], [a * v, k, u]], [0.038, 0.038], 6);
      d.tube(STEEL, [[a * w * 0.98, 0.14, z], [a * v * 0.98, 0.14, u]], [0.025, 0.025], 5);
    }
    const aft = a > 0 ? 0.61 : 1.49;
    d.box(BLACK, a * 0.38, 0.67, aft, 0.47, 0.1, 0.46);
    d.box(WHITE, a * 0.38, 0.88, aft + 0.23, 0.47, 0.43, 0.1);
    d.tube(STEEL, [[a * 0.38, 0.26, aft], [a * 0.38, 0.63, aft]], [0.054, 0.047], 6);
    if (light) continue;
    d.tube(STEEL, [[a * 0.67, 1.19, -0.8], [a * 0.67, 1.55, -0.58], [0, 1.55, -0.58]], [0.025, 0.021, 0.021]);
    // Stencil made from horizontal runs of paint, read fore to aft on the port side.
    const text = ['101 10001 111 111 110 111', '101 11011 101 010 101 100', '101 10101 111 010 110 110', '101 10001 100 010 101 100', '111 10001 100 111 101 111'];
    for (let j = 0; j < text.length; j++) for (const run of text[j].matchAll(/1+/g)) {
      const y = 0.49 - j * 0.055, z = 0.1 + a * (12.5 - run.index!) * 0.058, u = z - a * run[0].length * 0.058;
      const pos = (v: number, t: number): P3 => [a * (1.002 + (v - 0.6) * 0.136), v, t];
      d.quad(0x192743, pos(y, z), pos(y, u), pos(y - 0.055, u), pos(y - 0.055, z));
    }
    yield;
  }
  d.box(sheet, 0, 0.21, 2.97, 1.82, 0.65, 0.07);
  d.box(sheet, 0, 0.53, -2.89, 0.112, 0.54, 0.09);
  d.box(sheet, 0, 0.425, 2.89, 0.112, 0.33, 0.09);
  d.box(WHITE, 0, 0.73, -0.63, 1.34, 0.94, 0.43);
  d.quad(0x628190, [-0.67, 1.19, -0.8], [0.67, 1.19, -0.8], [0.67, 1.55, -0.58], [-0.67, 1.55, -0.58]);
  d.tube(BLACK, [[0, -0.38, 3.31], [0, 0.35, 3.22], [0, 0.54, 3.22], [0, 0.96, 3.25], [0, 1, 3.25]], [0.088, 0.11, 0.32, 0.29, 0], 8);
  d.box(deck, 0, 0.36, 3.09, 0.39, 0.25, 0.37);
  d.tube(STEEL, [[-0.83, 0.08, 1.73], [-0.83, 2.53, 1.73]], [0.03, 0.017]);
  for (const [y, k] of [[2.5, WHITE], [2.04, RED]]) {
    d.quad(k, [-0.83, y, 1.73], [-0.83, y - 0.34, 1.73], [-0.74, y - 0.38, 2.03], [-0.74, y - 0.04, 2.03]);
    d.quad(k, [-0.74, y - 0.04, 2.03], [-0.74, y - 0.38, 2.03], [-0.87, y - 0.32, 2.34], [-0.87, y + 0.02, 2.34]);
  }
  if (light) return;
  d.tube(WHITE, [[0.73, 0.68, 1.64], [0.73, 0.68, 1.46], [0.73, 0.68, 1.17]], [0.064, 0.068, 0.17], 12);
  d.tube(BLACK, [[0.94, 0.58, 1.44], [0.74, 0.51, 1.44], [0.73, 0.67, 1.44]], [0.025, 0.027, 0.032]);
  d.tube(BLACK, [[0.36, 1.13, -0.48], [0.36, 1.35, -0.26]], [0.047, 0.038]);
  const wheel: P3[] = [];
  for (let j = 0; j <= 14; j++) {
    const t = j * Math.PI / 7;
    wheel.push([0.36 + 0.17 * Math.cos(t), 1.35 + 0.146 * Math.sin(t), -0.26 - 0.085 * Math.sin(t)]);
    if (j % 5 === 0) d.tube(STEEL, [[0.36, 1.35, -0.26], wheel[j]], [0.02, 0.009], 5);
  }
  d.tube(BLACK, wheel, wheel.map(() => 0.015), 5);
}

// Stationary eddies and the fine V at a shell's bow. The launch uses the harbour's full prop wash.
function surface(rings: boolean) {
  const m = moving(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -45 }));
  patch(m, rings ? 'puddles' : 'shellWake', [`attribute vec3 go; varying vec3 vSheet; ${DRIFT}`, `
    vSheet = vec3(position.xz * 2., go.x);
    transformed.xz *= go.yz; ${DRIFTED}`],
  ['varying vec3 vSheet;', /* glsl */ `
    float sRough = .76, sMetal = 0.; vec3 sGlow = vec3(0.);
    vec2 p = vSheet.xy;
    ${rings ? `
      float t = vSheet.z, a = atan(p.y, p.x + .00001), r = length(p);
      float wave = r + .04 * sin(a * 4. + 2. * t) + .04 * sin(a * 7. - t);
      float froth = smoothstep(.59, .82, vnoise(p * 9. + t * .22)) * (.6 + .4 * sin(a * 3. + 14. * r - t * 4.));
      diffuseColor.rgb = mix(vec3(.014,.059,.065), vec3(.93,.98,1.), froth);
      diffuseColor.a = (.51 + .32 * froth) * (1. - smoothstep(.04, .23, abs(wave - .71))) * (1. - smoothstep(.2, 6., t));` : `
      float d = (p.y + 1.) * .5, x = abs(p.x), lace = vnoise(vec2(x * 21., d * 140. + uTime * 1.4));
      float line = 1. - smoothstep(.01, .035 + .052 * d, abs(x - d * .88 - .025));
      float wash = (1. - smoothstep(.02, .13, x)) * smoothstep(.42, .55, d);
      diffuseColor.rgb = vec3(.69,.79,.85);
      diffuseColor.a = (line + wash) * (.12 + .42 * lace) * smoothstep(0., .05, d) * (1. - smoothstep(.22, 1., d)) * smoothstep(.5, 5., vSheet.z);`}
  `, ''], undefined, back);
  return new Many(new THREE.PlaneGeometry().rotateX(-Math.PI / 2), m, rings ? 360 : 5, false, false, 'go', true);
}

type Eye = { x: number; y: number; z: number };
const boat = new THREE.Matrix4(), part = new THREE.Matrix4(), tip = new THREE.Vector3(), motion = stroke(0);
export class Boats {
  readonly group = new THREE.Group();
  private all: Many[] = [];
  private shells: Many[] = [];
  private motors: Many[] = [];
  private hull = paint(false);
  private metal = carried(new THREE.MeshStandardMaterial(finish));
  private bulbs = carried(new THREE.MeshStandardMaterial({ emissive: WHITE, emissiveIntensity: 0 }));
  private lamps = new Many(new THREE.OctahedronGeometry(0.055), this.bulbs, 12, false, false, undefined, true);
  private spray = new Many(new THREE.PlaneGeometry(), carried(new THREE.MeshBasicMaterial({ color: 0xeef8ff, side: THREE.DoubleSide })), 420, false, false, undefined, true);
  private rings = surface(true);
  private trail = surface(false);
  private wash = wakes(1);
  private puddles = Array.from({ length: 360 }, () => ({ x: 0, y: 0, z: 0, age: 6 }));
  private drops = Array.from({ length: 420 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, big: 0 }));
  private last = Array.from({ length: 6 }, () => ({ u: -1, y: NaN, basis: new Float32Array(9 * SEATS) }));
  private time = 0; private ring = 0; private drop = 0;
  private oars: Many;
  private seats: Many;
  private prior = new THREE.InstancedBufferAttribute(new Float32Array(40 * 9), 9).setUsage(THREE.DynamicDrawUsage);
  private work: Generator<void> | undefined = this.build();
  constructor() {
    const d = new Detail(), s = new Detail(), carbon = paint(true);
    oar(d); seat(s);
    this.oars = new Many(model(d, carbon), carbon, 40, false, false, 'kit', true);
    this.oars.mesh.geometry.setAttribute('previous_', this.prior);
    this.seats = new Many(model(s, this.metal), this.metal, 40, false, false, undefined, true);
    this.add(this.seats, 'Seats'); this.add(this.oars, 'Oars'); this.add(this.lamps, 'Lights');
    this.add(this.rings, 'Puddles'); this.add(this.spray, 'Drops'); this.add(this.trail, 'Bow waves');
    this.wash.mesh.name = 'Prop wash'; this.group.add(this.wash.mesh);
  }
  private add(batch: Many, name: string) {
    batch.mesh.name = name; batch.mesh.frustumCulled = true;
    this.all.push(batch); this.group.add(batch.mesh); return batch;
  }
  private *build() {
    // First put every boat on the water. The close fit-out can take several pictures.
    for (const lod of [1, 2, 0]) {
      const d = new Detail(); yield* eight(d, lod);
      this.shells[lod] = this.add(new Many(model(d, this.hull), this.hull, 5, false, false, 'kit', true), 'Eight ' + lod);
      yield;
      if (lod === 2) continue;
      const l = new Detail(); yield* launch(l, !!lod);
      this.motors[lod] = this.add(new Many(model(l, this.metal), this.metal, 1, false, false, undefined, true), 'Launch ' + lod);
      yield;
    }
  }
  update(dt: number, r: Regatta, eye: Eye, night: number, water: (x: number, z: number) => number) {
    const until = performance.now() + 1.8;
    while (this.work && performance.now() < until) if (this.work.next().done) this.work = undefined;
    dt = Math.min(2, dt); this.time += dt; this.bulbs.emissiveIntensity = 4 * night;
    for (const b of this.all) b.n = 0;
    this.wash.clear();
    for (let i = 0; i < 6; i++) {
      const s = r.shells[i], b = s ?? r.launch, h = this.last[i];
      const distance = Math.hypot(b.x - eye.x, b.z - eye.z, eye.y);
      if (b.away || distance > 1500) { h.y = NaN; h.u = -1; continue; }
      const y = water(b.x, b.z), t = this.time * 1.8 + 2.3 * i;
      h.y = Number.isFinite(h.y) ? mix(h.y, y, 1 - Math.exp(-dt * 7)) : y;
      const hull = s ? (this.shells[distance < 90 ? 0 : distance < 700 ? 1 : 2] ?? this.shells[1]) : (this.motors[distance < 90 ? 0 : 1] ?? this.motors[1]);
      if (!hull) continue;
      const pitch = s ? 0.0052 * Math.sin(s.u * 2 * Math.PI) * (1 - s.easy) : 0.006 * b.v;
      const j = hull.add(b.x, h.y + Math.sin(t) * 0.01, b.z, b.yaw, pitch, 1, 0.011 * Math.sin(0.7 * t));
      hull.follow(j, b, b.yaw); boat.fromArray(hull.mesh.instanceMatrix.array, j * 16);
      for (let a = -1; a <= 1; a += 2) {
        tip.set(0, s ? 0.21 : a === 1 ? 0.61 : 0.83, a * (s ? 8.36 : 2.89)).applyMatrix4(boat);
        const k = this.lamps.add(tip.x, tip.y, tip.z, b.yaw);
        this.lamps.follow(k, b, b.yaw, a === 1 ? 1 : 2);
      }
      if (!s) {
        if (b.v > 1.5 && distance < 700) this.wash.add(b.x, h.y, b.z, b.yaw, 6, 1.96, b.v);
        continue;
      }
      hull.own!.setXYZ(j, s.livery, i, 0);
      if (distance < 700 && s.v > 0.5) {
        const k = this.trail.add(s.x - 8.75 * Math.sin(s.yaw), h.y + 0.044, s.z + 8.75 * Math.cos(s.yaw), s.yaw);
        this.trail.own!.setXYZ(k, s.v, 5.5, 35); this.trail.follow(k, s, s.yaw, 3);
      }
      if (distance < 700) this.row(s, i, distance, dt);
      h.u = distance < 150 ? s.u : -1;
    }
    this.effects(dt, eye);
    this.wash.done();
    for (const b of this.all) {
      b.done();
      if (b.n) {
        b.mesh.computeBoundingSphere();
        if (b === this.trail) b.mesh.boundingSphere!.radius += 18;
      }
    }
    if (this.oars.n) send(this.prior, this.oars.n);
  }
  private row(s: Shell, i: number, d: number, dt: number) {
    const f = stroke(s.u, motion), h = this.last[i], sweep = mix(f.sweep, 0.15, s.easy);
    const c = Math.cos(sweep), l = Math.sin(sweep), tilt = (PIN_Y - f.dip * (1 - s.easy)) / OUTBOARD, n = 1 / Math.sqrt(1 + tilt * tilt);
    const roll = mix(f.flat, 1, s.easy) * Math.PI / 2, p = Math.cos(roll), q = Math.sin(roll);
    for (let seat = 1; seat <= SEATS; seat++) {
      const a = sideOf(seat), z = pinZ(seat);
      if (d < 90) {
        part.makeTranslation(0, SEAT_Y, z + mix(f.hips, easyHips, smooth(0, 1, s.easy))).premultiply(boat);
        const j = this.seats.n++; this.seats.mesh.setMatrixAt(j, part); this.seats.follow(j, s, s.yaw, seat + 3);
      }
      // X points outboard. onOar measures horizontal reach, so only that axis keeps the extra length
      // from the slope. Rotate the other two unit vectors about it to feather, then carry all three by the hull.
      const x = a * c, y = n * tilt, v = a * q;
      part.set(x, x * y * p + l * v, l * p - x * y * v, a * PIN_X,
        -tilt, n * p, -n * v, PIN_Y,
        -l, -l * y * p + x * v, x * p + l * y * v, z,
        0, 0, 0, 1).premultiply(boat);
      const j = this.oars.n++; this.oars.mesh.setMatrixAt(j, part); this.oars.own!.setXYZ(j, s.livery, i, a);
      const seen = this.oars.follow(j, s, s.yaw, seat + 11);
      for (let k = 0; k < 9; k++) {
        const u = 9 * (seat - 1) + k, value = part.elements[k + Math.floor(k / 3)];
        this.prior.array[9 * j + k] = seen ? h.basis[u] : value; h.basis[u] = value;
      }
      if (d >= 150 || h.u < 0 || s.easy > 0.1 || dt > 0.3) continue;
      const exit = h.u < 0.5 && s.u >= 0.5, catch_ = h.u > s.u, drip = h.u < 0.62 && s.u >= 0.62;
      if (!exit && !catch_ && !drip) continue;
      tip.set(OUTBOARD, 0, 0).applyMatrix4(part);
      // A puddle stays behind where the blade leaves the water, and a fleck of foam where it goes in.
      if (!drip) {
        const e = this.puddles[this.ring++ % this.puddles.length];
        e.x = tip.x; e.y = h.y + 0.038; e.z = tip.z; e.age = exit ? 0 : 2.6;
      }
      for (let k = 0; k < (catch_ ? 8 : exit ? 4 : 1); k++) {
        const e = this.drops[this.drop++ % this.drops.length], angle = seat * 8 + 2.27 * k + s.strokes;
        e.x = tip.x; e.y = Math.max(h.y + 0.04, tip.y); e.z = tip.z; e.t = 0;
        const wide = catch_ ? 1.25 : 0.8;
        e.vx = wide * Math.sin(angle); e.vz = wide * Math.cos(angle); e.vy = (catch_ ? 2.7 : 1.3) - (catch_ ? 0.24 : 0.2) * k; e.big = clamp(d / 22, 1, 2.4) * (catch_ ? 0.085 : 0.055);
      }
    }
  }
  private effects(dt: number, eye: Eye) {
    for (const e of this.puddles) {
      if (e.age >= 6 || (e.age += dt) >= 6 || (eye.x - e.x) ** 2 + (eye.z - e.z) ** 2 > 170 ** 2) continue;
      const w = (0.35 + 0.55 * Math.sqrt(e.age / 6)) / 0.71, j = this.rings.add(e.x, e.y, e.z, 0);
      this.rings.own!.setXYZ(j, e.age, w, w); this.rings.follow(j, null, 0);
    }
    for (const e of this.drops) {
      if (e.t >= 0.6 || (e.t += dt) >= 0.6) continue;
      const t = e.t, j = this.spray.add(e.x + e.vx * t, e.y + (e.vy - 4.9 * t) * t, e.z + t * e.vz, 5 * e.vx, 0, e.big * (1 - 1.5 * t), e.vz, 1.6);
      this.spray.follow(j, e, 5 * e.vx);
    }
  }
  close() {
    this.work = undefined; this.group.removeFromParent();
    const materials = new Set<THREE.Material>([this.hull, this.metal]);
    for (const mesh of this.group.children as THREE.InstancedMesh[]) { mesh.geometry.dispose(); mesh.dispose(); materials.add(mesh.material as THREE.Material); }
    for (const m of materials) m.dispose();
    this.group.clear();
  }
}
