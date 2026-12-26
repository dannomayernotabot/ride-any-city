import * as THREE from 'three';
import type { Emblem } from '../shared/types';
import type { World } from '../world';
import { patch } from './materials';
import { bar, box, join, rod } from './models';
import { small } from './pack';

// One layer per sign. The two channels say where the sign is and where the ink is.
// A blade lies on its side in the picture so even the last letter gets the full width.
const W = 512, H = 128, BYTES = W * H * 2;
const gothic = 'Impact, "Arial Black", "Overpass Variable", sans-serif', slab = 'Rockwell, "American Typewriter", Georgia, serif';
const deco = 'Futura, "Century Gothic", "Trebuchet MS", sans-serif', script = '"Brush Script MT", "Snell Roundhand", cursive';
const raised = (e: Emblem) => e.shape === 'roof' || e.shape === 'letters';
const tall = (e: Emblem) => e.shape === 'blade' && e.h > e.w * 1.3;
const clock = (e: Emblem) => /clock/i.test(e.thing || '') || (e.shape === 'round' && (!e.text || /clock/i.test(e.text)));

type Pen = CanvasRenderingContext2D;
/** Fit by the outline of the letters. Keep the same baseline and scale throughout a vertical name. */
function write(g: Pen, e: Emblem, w: number, h: number) {
  const { shape, text, light } = e, upright = tall(e), cut = raised(e) || shape === 'window', neon = light === 'neon';
  const face = shape === 'painted' || shape === 'hanging' ? slab : (shape === 'awning' || shape === 'window') && /[a-z]/.test(text) ? script :
    upright || shape === 'letters' || shape === 'round' ? deco : gothic;
  const lines = upright ? Array.from(text.replace(/\s/g, '')) : text.trim().split(/\n+/);
  if (!upright && lines.length === 1 && text.length > 8 && w < 3.4 * h) {
    const gaps = Array.from(text.matchAll(/\s+/g), m => m.index).sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2));
    if (gaps.length) lines.splice(0, 1, text.slice(0, gaps[0]), text.slice(gaps[0]).trim());
  }
  if (!lines.length) return;
  g.font = `${face === script ? 400 : 800} 100px ${face}`;
  const metrics = lines.map(l => g.measureText(l)), width = Math.max(1, ...metrics.map(m => m.actualBoundingBoxLeft + m.actualBoundingBoxRight));
  const top = Math.max(1, ...metrics.map(m => m.actualBoundingBoxAscent)), bottom = Math.max(0, ...metrics.map(m => m.actualBoundingBoxDescent));
  const room = h * (cut ? 1 : upright ? 0.91 : 0.87) / lines.length;
  const sx = w * (cut ? 0.94 : upright ? 0.66 : 0.85) / width, sy = room * (cut && lines.length === 1 ? 0.89 : 0.77) / (top + bottom);
  g.lineJoin = 'round';
  lines.forEach((line, i) => {
    const m = metrics[i], x = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, y = (top - bottom) / 2;
    g.save(); g.translate(w / 2, h / 2 + (i + 0.5 - lines.length / 2) * room);
    g.scale(Math.min(sx, sy * 1.55), Math.min(sy, sx * 1.85));
    if (shape === 'painted') { g.fillStyle = '#111'; g.fillText(line, x + 2, y + 4); }
    g.fillStyle = neon ? '#292929' : 'white'; g.fillText(line, x, y);
    if (neon) {
      g.strokeStyle = '#777'; g.lineWidth = 6; g.strokeText(line, x, y);
      g.strokeStyle = 'white'; g.lineWidth = 3.6; g.strokeText(line, x, y);
    }
    g.restore();
  });
}

function dial(g: Pen, w: number, h: number) {
  g.save(); g.translate(w / 2, h / 2); g.scale(w / 100, h / 100); g.fillStyle = 'white';
  for (let i = 0; i < 60; i++) { g.fillRect(i % 5 ? -0.32 : -1.3, -43, i % 5 ? 0.64 : 2.6, i % 5 ? 2.5 : 7); g.rotate(Math.PI / 30); }
  g.rotate(-Math.PI / 3); g.fillRect(-1.9, -24, 3.8, 29); g.rotate(2 * Math.PI / 3); g.fillRect(-1.3, -34, 2.6, 40);
  g.beginPath(); g.arc(0, 0, 3, 0, Math.PI * 2); g.fill(); g.restore();
}

// Each outline is cut from sheet metal. The second line bends a tube over it.
const drawings: [RegExp, string, string][] = [
  [/fish|salmon|trout|tuna|whale|shark/, 'M4 50Q26 9 55 23L66 8 73 24 66 30 80 41 96 20 91 50 96 80 80 59Q70 71 55 73L44 87 39 74Q18 73 4 50Z', 'M29 31Q41 51 29 67M35 50Q60 31 76 48M44 51L56 59 50 48M15 47h2M7 54l10 2'],
  [/cup|coffee|tea|mug/, 'M12 39H75V45C103 34 104 72 72 70Q65 82 57 83H87Q82 94 44 94T4 83H28Q14 74 12 39ZM76 53L74 63Q94 56 76 53Z', 'M25 45Q27 61 34 67M31 31C19 21 39 16 29 8M48 30C36 19 57 17 46 5M63 31Q55 26 65 16M28 83H61'],
  [/guitar|music/, 'M58 36L81 12 82 5 94 4 96 15 88 20 65 43C73 62 58 58 54 78C48 98 23 98 11 82C-3 65 10 49 26 48C38 47 34 26 58 36Z', 'M39 49a8 8 0 1 0 .1 0M22 66l12 12M30 69L87 12M64 35l5 5M71 28l5 5M51 44l7 6'],
  [/elephant/, 'M6 58Q6 19 32 17Q49 14 58 21Q83 8 86 39L90 62Q94 63 94 51H97Q101 92 80 76L72 55 71 89H58L55 64H38L34 88H19L17 42 10 69Z', 'M50 32Q64 14 70 29Q78 51 56 60Q48 51 50 32ZM78 39v1M73 51Q84 62 89 45M27 72v14'],
  [/crab|lobster/, 'M17 54Q22 35 43 35V28H48V35H56V28H61V35Q82 39 83 54L91 43Q70 43 73 11L82 23 91 10Q104 31 96 45L84 64Q49 93 16 64L4 45Q-4 32 9 10L18 23 27 11Q30 43 9 43Z', 'M23 56L11 59 4 70M28 65L17 72 13 86M39 72L32 80 30 91M77 56L89 59 96 70M72 65L83 72 87 86M61 72L68 80 70 91M39 54Q50 62 61 54'],
  [/boot|shoe/, 'M13 6Q30 19 57 5L50 57Q58 69 82 71Q96 72 96 85Q93 92 57 92L31 81 28 92H8L9 68Q25 54 13 6Z', 'M17 20L32 39 54 18M34 54V32M14 65L30 61 49 68M10 75Q30 68 50 81Q70 89 94 80'],
  [/bike|bicycle|cycle/, 'M25 41a21 28 0 1 0 .1 0M25 48a16 21 0 1 0 .1 0M76 41a21 28 0 1 0 .1 0M76 48a16 21 0 1 0 .1 0', 'M25 69L39 34H65L50 69H25M50 69L34 18H28 43M76 69L61 12H73L77 19'],
  [/arrow|pointer/, 'M4 34H56V8L96 50 56 92V66H4Z', 'M10 50H78M62 31L82 50 62 69'],
  [/pig|hog|pork/, 'M10 54Q6 16 47 24L70 11 73 27 86 44H96V66H83L77 75 75 90H65L60 78H34L31 90H20L18 74Z', 'M74 45v1M89 51v7M14 48Q0 37 7 28Q15 20 16 32L9 32M25 48Q28 34 47 35M52 26L60 43 68 23'],
  [/dragon|serpent/, 'M6 76Q51 103 62 73C71 49 22 77 25 40L14 44 22 30 8 25 28 19 18 6 43 12 54 4 57 19 80 22 91 16 96 33 78 43 75 36 53 32C46 48 97 34 91 70Q80 115 6 76Z', 'M39 17L48 22 37 24ZM67 26l8 3M34 35Q34 52 59 53T79 75M43 60L33 71 23 66M72 87L88 89 95 82M58 32Q60 46 82 48'],
  [/star/, 'M50 4L63 35 96 37 70 59 78 93 50 74 22 93 30 59 4 37 37 35Z', 'M50 22L59 43 79 44 62 56 67 76 50 64 33 76 38 56 21 44 41 43Z'],
];
function figure(g: Pen, e: Emblem) {
  const name = (e.thing || e.text).toLowerCase(), [, outline, detail] = drawings.find(([re]) => re.test(name)) ?? drawings[drawings.length - 1];
  const label = e.text.trim(), height = label ? e.h * 0.75 : e.h;
  g.save(); g.scale(e.w / 100, height / 100); g.lineCap = g.lineJoin = 'round';
  const shape = new Path2D(outline), lines = new Path2D(detail);
  g.fillStyle = g.strokeStyle = 'black'; g.lineWidth = 5.5;
  g.fill(shape, 'evenodd'); g.stroke(shape); g.stroke(lines);
  g.strokeStyle = 'white'; g.lineWidth = 2.5; g.stroke(shape); g.stroke(lines); g.restore();
  if (label) {
    g.translate(0, height); g.fillStyle = 'black'; g.fillRect(0, 0, e.w, e.h - height);
    write(g, e, e.w, e.h - height);
  }
}

class Picture {
  readonly most = small() ? 48 : 128;
  readonly map = new THREE.DataArrayTexture(new Uint8Array(BYTES * this.most), W, H, this.most);
  private g: Pen;
  constructor() {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    this.g = c.getContext('2d', { willReadFrequently: true })!;
    Object.assign(this.map, { format: THREE.RGFormat, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 });
  }
  paint(e: Emblem, layer: number) {
    const g = this.g, { shape, w, h } = e, height = shape === 'awning' ? h * 0.44 : h;
    g.resetTransform(); g.clearRect(0, 0, W, H);
    if (tall(e)) { g.translate(0, H); g.rotate(-Math.PI / 2); g.scale(H / w, W / h); }
    else g.scale(W / w, H / height);
    if (!raised(e) && shape !== 'figure' && shape !== 'window' && shape !== 'painted') { g.fillStyle = 'black'; g.fillRect(0, 0, w, height); }
    if (clock(e)) {
      if (shape === 'figure') {
        g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.48, h * 0.48, 0, 0, Math.PI * 2); g.fillStyle = 'black'; g.fill();
        g.strokeStyle = 'white'; g.lineWidth = 0.02 * h; g.stroke();
      }
      dial(g, w, height);
      if (e.text && !/^clock$/i.test(e.text)) { g.translate(w * 0.28, h * 0.58); write(g, e, w * 0.44, h * 0.15); }
    } else if (shape === 'figure') figure(g, e);
    else if (shape === 'round') { g.translate(w * 0.07, h * 0.18); write(g, e, w * 0.86, h * 0.64); }
    else {
      write(g, e, w, height);
      if (shape === 'hanging') {
        g.lineWidth = height * 0.014; g.strokeStyle = 'white';
        g.beginPath(); g.roundRect(w * 0.035, h * 0.065, w * 0.93, h * 0.87, h * 0.087); g.stroke();
      }
    }
    const from = g.getImageData(0, 0, W, H).data, to = (this.map.image.data as Uint8Array).subarray(layer * BYTES, (layer + 1) * BYTES);
    for (let i = 0, k = 0; i < BYTES; i += 2, k += 4) { to[i] = from[k + 3]; to[i + 1] = from[k]; }
    this.map.addLayerUpdate(layer);
    return to;
  }
}

// The metal sides of the letters. Follow the edge of the same ink that makes the face.
// Straight runs need just one quad, even on a very large sign.
function sides(mask: Uint8Array, w: number, h: number, depth: number) {
  const step = W + 1, edges = new Map<number, number>(), inside = (i: number) => mask[i * 2] >= 128;
  for (let y = 0; y < H; y++) for (let x = 0, i = y * W; x < W; x++, i++) if (inside(i)) {
    const p = y * step + x;
    if (!y || !inside(i - W)) edges.set(p, p + 1);
    if (x === W - 1 || !inside(i + 1)) edges.set(p + 1, p + 1 + step);
    if (y === H - 1 || !inside(i + W)) edges.set(p + 1 + step, p + step);
    if (!x || !inside(i - 1)) edges.set(p + step, p);
  }
  const pos: number[] = [], idx: number[] = [];
  for (const first of edges.keys()) {
    let last = first, p = first, n = pos.length / 3;
    const put = () => {
      const x = (p % step / W - 0.5) * w, y = (0.5 - Math.floor(p / step) / H) * h;
      pos.push(x, y, 0, x, y, depth);
      if (p !== first || last !== first) idx.push(n - 2, n + 1, n, n - 2, n - 1, n + 1);
      last = p; n += 2;
    };
    put();
    while (edges.has(p)) {
      const q = edges.get(p)!, dir = q - p; edges.delete(p); p = q;
      if (p === first || !edges.has(p) || (edges.get(p)! - p !== dir && Math.abs(p % step - last % step) + Math.abs(Math.floor(p / step) - Math.floor(last / step)) >= 4)) put();
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const VARY = 'varying vec3 vInk; varying vec4 vPrint;';
const FACE = /* glsl */ `
  float sMetal = 0., sRough = .52;
  vec2 at = vPrint.xy; float lamp = vPrint.w;
  vec2 pic = texture(uSigns, vec3(at, vPrint.z)).rg;
  float a = pic.r, k = pic.g;
  vec2 slope = vec2(dFdx(k), dFdy(k));
  vec3 c = mix(vColor.rgb, vInk, k);
  if (lamp < -.5) {
    // Old paint has worn away in flecks and in the joints of the brick.
    vec2 p = at * vec2(91., 37.);
    float wear = vnoise(p) * .42 + vnoise(p * 5.) * .32 + vnoise(p * .18) * .26;
    a *= smoothstep(.16, .52, wear) * .92; c *= .55 + .6 * wear; sRough = .97;
    lamp = -lamp - 1.;
  }
  if (a <= sift_()) discard;
  vec3 sGlow = c * uNight * .1;
  if (lamp > 3.5) {
    float d = fract(at.x * 3.) - .5;
    sGlow = c * vec3(1., .82, .58) * uNight * (.28 + .95 * exp(-3. * d * d - 1.4 * at.y));
  } else if (lamp > 2.5) sGlow = c * vec3(1., .8, .54) * uNight * .68;
  else if (lamp > 1.5) {
    float tube = smoothstep(.16, .92, k);
    c = mix(c, vInk * .73 + vec3(.13), tube); sRough = .52 - .37 * tube;
    sGlow += (vInk * (tube * 2.6 + k * .38) + vec3(.14) * pow(k, 5.)) * uNight;
  } else if (lamp > .5) {
    sGlow = c * (uNight * mix(1.1, 1.9, smoothstep(.05, .7, dot(c, vec3(.3, .59, .11)))) + .05); sRough = .3;
  }
  diffuseColor.rgb = c;
`;
// The sides of a glass tube catch different parts of the sky as you ride by.
const GLASS = /* glsl */ `
  if (lamp > 1.5 && lamp < 2.5 && k > .16 && uNight < .95) {
    vec3 eye = normalize(vViewPosition);
    normal = normalize(normal - vec3(slope, 0.) * (1. - smoothstep(8., 30., length(vViewPosition))));
    vec3 r = (vec4(reflect(-eye, normal), 0.) * viewMatrix).xyz;
    sGlow += street_(r) * k * (.12 + .4 * pow(1. - max(dot(eye, normal), 0.), 4.));
  }
`;
const CASE = /* glsl */ `
  float sRough = vLamp > .8 ? .16 : .54, sMetal = vLamp < 0. ? .52 : 0.;
  vec3 sGlow = vColor.rgb * uNight * max(vLamp, 0.);
  diffuseColor.rgb = vColor.rgb;
`;

type Part = THREE.BufferGeometry;
const metal = 0x313639, edge = 0x978774, gold = 0xc99b53, warm = 0xffcd83;
const globe = new THREE.SphereGeometry(1, 6, 3);
const lights = { none: 0, lit: 1, neon: 2, bulbs: 3, spots: 4 };
const tint = (g: Part, name: string, c: THREE.ColorRepresentation) => {
  const a = new Float32Array(g.attributes.position.count * 3), rgb = new THREE.Color(c);
  for (let i = 0; i < a.length; i += 3) rgb.toArray(a, i);
  g.setAttribute(name, new THREE.BufferAttribute(a, 3));
};

/** Work at the foot of the sign, looking at a wall that faces +z. */
function make(e: Emblem, layer: number, mask: Uint8Array, ground: number) {
  const { shape, w, h, board, ink, light } = e, lamp = lights[light], mid = h / 2, bulbs = light === 'bulbs', neon = light === 'neon';
  const bodies: Part[] = [], faces: Part[] = [];
  function body(g: Part, c: THREE.ColorRepresentation = metal, glow = -1) {
    g.deleteAttribute('uv'); tint(g, 'color', c);
    g.setAttribute('lamp', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(glow), 1)); bodies.push(g);
  }
  function face(width: number, height: number, x: number, y: number, z: number, turn = 0, round = false) {
    const g = round ? new THREE.CircleGeometry(0.5, 48).scale(width, height, 1) : new THREE.PlaneGeometry(width, height);
    g.rotateY(turn).translate(x, y, z);
    tint(g, 'color', board); tint(g, 'ink', ink);
    const uv = g.attributes.uv, a = new Float32Array(uv.count * 4);
    for (let i = 0; i < uv.count; i++) {
      const u = shape === 'roof' && turn ? 1 - uv.getX(i) : uv.getX(i), v = uv.getY(i);
      a.set([tall(e) ? 1 - v : u, tall(e) ? 1 - u : 1 - v, layer, shape === 'painted' ? -1 - lamp : lamp], i * 4);
    }
    g.deleteAttribute('uv'); g.setAttribute('printAt', new THREE.BufferAttribute(a, 4)); faces.push(g);
  }
  const rail = bulbs ? gold : edge, rim = Math.min(0.065, h * 0.055, w * 0.05), pi = Math.PI;
  const lampRow = (x: number, y: number, z: number, dx: number, dy: number, dz: number) => {
    const n = Math.max(2, Math.round(Math.hypot(dx, dy, dz) / 0.165)), r = Math.min(0.042, rim * 0.79);
    const unit = globe.attributes.position, a = globe.index!, pos = new Float32Array(n * unit.count * 3), nor = new Float32Array(pos.length), idx = new Uint16Array(n * a.count);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, start = i * unit.count;
      nor.set(unit.array, start * 3);
      for (let j = 0, k = start * 3; j < unit.count; j++, k += 3) {
        pos[k] = x + dx * t + r * nor[k]; pos[k + 1] = y + dy * t + r * nor[k + 1]; pos[k + 2] = z + dz * t + r * nor[k + 2];
      }
      for (let j = 0; j < a.count; j++) idx[i * a.count + j] = start + a.array[j];
    }
    const row = new THREE.BufferGeometry();
    row.setAttribute('position', new THREE.BufferAttribute(pos, 3)); row.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); row.setIndex(new THREE.BufferAttribute(idx, 1));
    body(row, warm, 3.6);
  };
  const trim = (g: Part) => body(g, neon ? ink : rail, neon ? 1.9 : 0.08);
  if (shape === 'blade' || shape === 'hanging' || shape === 'round') {
    const blade = shape === 'blade', round = shape === 'round', gap = blade ? 0.34 : 0.19, z = gap + w / 2, d = blade ? 0.16 : round ? 0.105 : 0.047;
    if (blade || round) {
      for (const y of [h * 0.18, h * 0.82]) {
        body(box(0.21, 0.32, 0.08, 0, y, 0.04)); body(box(0.095, 0.085, z, 0, y, z / 2));
      }
      if (blade) for (const s of [-1, 1]) body(bar([s * 0.68, h + 0.46, 0], [s * d, h + rim, gap + w * 0.82], 0.014));
    } else {
      body(box(0.115, 0.58, 0.055, 0, h + 0.18, 0.025));
      body(bar([0, h + 0.26, 0], [0, h + 0.26, gap + w + 0.13], 0.034));
      body(bar([0, h + 0.45, 0], [0, h + 0.26, z], 0.019));
      for (const s of [-1, 1]) body(bar([0, h, z + s * 0.34 * w], [0, h + 0.26, z + s * 0.34 * w], 0.014), rail);
    }
    if (round) {
      body(new THREE.CylinderGeometry(0.5, 0.5, 2 * d, 48).rotateZ(pi / 2).scale(1, h, w).translate(0, mid, z));
      for (const s of [-1, 1]) {
        face(w * 0.94, h * 0.94, s * (d + 0.005), mid, z, s * pi / 2, true);
        trim(new THREE.TorusGeometry(0.47, 0.021, 6, 44).scale(w, h, w).rotateY(pi / 2).translate(s * d, mid, z));
      }
    } else {
      body(box(d * 2, h, w, 0, mid, z), board, 0.13);
      for (const s of [-1, 1]) {
        face(w - 2 * rim, h - 2 * rim, s * (d + 0.005), mid, z, s * pi / 2);
        const y = mid + s * (mid - rim / 2), end = z + s * (w - rim) / 2;
        body(box(d * 2 + rim, rim, w, 0, y, z), rail);
        body(box(d * 2 + rim * 0.55, h - 2 * rim, rim, 0, mid, end), rail);
        if (blade) {
          body(box(2 * d + 0.09, rim, w + 0.12, 0, y + s * rim, z), metal);
          trim(box(2 * d + 0.13, rim * 0.6, w + 0.18, 0, y + s * rim * 1.75, z));
        }
        if (bulbs || neon) for (const side of [-1, 1]) {
          const x = side * (d + rim * 0.36);
          if (bulbs) lampRow(x, 0, end, 0, h, 0);
          else trim(bar([x, rim, end], [x, h - rim, end], 0.017));
        }
      }
    }
  }
  if (shape === 'band' || shape === 'marquee' || shape === 'pole') {
    const canopy = shape === 'marquee', pole = shape === 'pole', deep = canopy ? Math.min(3.6, w * 0.46) : pole ? 0.36 : 0.16;
    const front = pole ? 1.5 + deep / 2 : deep, z = front - deep / 2, band = canopy || bulbs ? h * 0.145 : rim;
    body(box(w, h, deep, 0, mid, z), board, 0.13);
    face(w - 2 * rim, h - 2 * band, 0, mid, front + 0.007);
    if (pole) {
      face(w - 2 * rim, h - 2 * band, 0, mid, z - deep / 2 - 0.007, pi);
      body(rod(0.11, 0.085, -ground, 0, ground, z));
      body(rod(0.18, 0.14, 0.55, 0, ground, z), rail);
      body(box(w * 0.39, 0.12, 0.26, 0, -0.06, z));
    }
    for (const s of [-1, 1]) {
      const y = mid + s * (mid - band / 2);
      body(box(w + 0.04, band, deep + 0.04, 0, y, z), canopy || bulbs ? metal : rail);
      trim(box(w + 0.09, band * 0.25, deep + 0.08, 0, y + s * band * 0.38, z));
      body(box(rim, h - band * 2, deep + 0.03, s * (w - rim) / 2, mid, z), rail);
      if (bulbs) {
        lampRow(-w / 2, y, front + 0.035, w, 0, 0);
        if (canopy) for (const side of [-1, 1]) lampRow(side * (w / 2 + 0.035), y, 0, 0, 0, deep);
      }
      if (canopy) {
        face(deep - 2 * rim, h - 2 * band, s * (w / 2 + 0.018), mid, z, s * pi / 2);
        body(bar([s * w * 0.39, h + deep * 0.64, 0], [s * w * 0.39, h, deep * 0.87], 0.023));
        trim(box(w * 0.96, 0.03, 0.07, 0, -0.009, z + s * deep * 0.32));
        if (bulbs) lampRow(-w * 0.47, -0.032, z + s * deep * 0.32, w * 0.94, 0, 0);
      }
    }
  }
  if (shape === 'awning') {
    const drop = h * 0.44, reach = Math.min(2.2, h * 1.15, w * 0.5), slant = Math.hypot(reach, h - drop), tilt = Math.atan2(reach, h - drop);
    const n = Math.ceil(w / 0.49), radius = w / n / 2, hem = Math.min(radius * 0.48, drop * 0.23);
    body(box(w, 0.025, 0.06, 0, h, 0.03));
    body(box(w, drop - hem, 0.027, 0, (drop + hem) / 2, reach), board, 0.08);
    face(w, drop - hem, 0, (drop + hem) / 2, reach + 0.018);
    body(box(w, slant, 0.028).rotateX(-tilt).translate(0, (h + drop) / 2, reach / 2), board, 0.07);
    for (let i = 0; i <= n; i++) {
      const x = w * (i / n - 0.5);
      body(bar([x, h, 0], [x, drop, reach], 0.023, 0.023, 6), i === 0 || i === n ? ink : board, 0.06);
      if (i === 0 || i === n) body(bar([x, drop, 0], [x, drop, reach], 0.021));
      if (i < n) {
        const scallop = (r: number, d: number) => new THREE.CylinderGeometry(r, r, d, 12, 1, false, pi / 2, pi).rotateX(-pi / 2).scale(radius, hem, 1).translate(x + radius, hem, reach);
        body(scallop(1, 0.022), ink, 0.1); body(scallop(0.86, 0.028), board, 0.08);
      }
    }
  }
  if (shape === 'painted' || shape === 'window') face(w, h, 0, mid, shape === 'window' ? 0.044 : 0.014);
  if (raised(e) || shape === 'figure') {
    const roof = shape === 'roof', d = Math.min(roof ? 0.32 : 0.14, h * 0.14), z = roof ? 0 : 0.045;
    if (roof) {
      const n = Math.max(2, Math.ceil(w / 2.6));
      for (let i = 0; i < n; i++) {
        const x = 0.88 * w * (i / (n - 1) - 0.5);
        body(box(0.077, h * 0.9, 0.09, x, h * 0.45, -0.11));
        body(bar([x, h * 0.83, -0.11], [x, 0, -h * 0.59], 0.038));
      }
      for (const y of [0.18, 0.78]) body(box(w * 0.96, 0.065, 0.08, 0, y * h, -0.04));
      face(w, h, 0, mid, -0.003, pi);
    }
    body(sides(mask, w, h, d).translate(0, mid, z), board, light === 'lit' ? 0.4 : 0.08);
    face(w, h, 0, mid, z + d);
  }
  if (light === 'spots') for (const x of [-w / 3, 0, w / 3]) {
    body(bar([x, h + 0.14, 0], [x, h + 0.14, 0.55], 0.018));
    body(rod(0.115, 0.05, 0.14, x, h + 0.01, 0.55)); body(rod(0.088, 0.088, 0.015, x, h, 0.55), warm, 2.4);
  }
  const place = (parts: Part[]) => parts.length ? join(parts).rotateY(Math.atan2(e.nx, e.nz)).translate(e.x, e.y, e.z) : null;
  return { body: place(bodies), face: place(faces), layer };
}

/** Only the signs that have come into reach need new type and metalwork. */
export class Emblems {
  readonly group = new THREE.Group();
  private picture?: Picture;
  private body?: THREE.Mesh<Part, THREE.Material>; private face?: THREE.Mesh<Part, THREE.Material>;
  private built = new Map<Emblem, ReturnType<typeof make>>(); private free: number[] = []; private todo: Emblem[] = []; private changed = false; private sent = 0;
  private open() {
    const pic = this.picture = new Picture();
    this.free = Array.from({ length: pic.most }, (_, i) => i);
    const material = () => new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 0.58 });
    this.body = new THREE.Mesh(new THREE.BufferGeometry(), patch(material(), 'sign cases', [
      'attribute float lamp; varying float vLamp;', 'vLamp = lamp;',
    ], ['varying float vLamp;', CASE, '']));
    this.body.castShadow = this.body.receiveShadow = true;
    this.face = new THREE.Mesh(new THREE.BufferGeometry(), patch(material(), 'book signs', [
      'attribute vec3 ink; attribute vec4 printAt; ' + VARY, 'vInk = ink; vPrint = printAt;',
    ], ['uniform highp sampler2DArray uSigns; ' + VARY, FACE, GLASS], undefined, { uSigns: { value: pic.map } }));
    this.face.receiveShadow = true;
    this.group.add(this.body, this.face);
  }
  /** Screen space occupied by the lettering, including signs at right angles to the wall. */
  letters(camera: THREE.Camera, w: number, h: number) {
    const out: [number, number, number, number][] = [];
    if (!this.built.size) return out;
    const view = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), box = new THREE.Box3();
    for (const { face } of this.built.values()) {
      if (!face) continue;
      if (!face.boundingBox) face.computeBoundingBox();
      const { min, max } = box.copy(face.boundingBox!).applyMatrix4(view);
      if (min.z < -1 || max.z > 1 || min.x > 1 || max.x < -1 || min.y > 1 || max.y < -1) continue;
      out.push([(min.x + 1) * w / 2, (1 - max.y) * h / 2, (max.x + 1) * w / 2, (1 - min.y) * h / 2]);
    }
    return out;
  }
  look(world: World, x: number, z: number) {
    const all: Emblem[] = [], range = (e: Emblem) => Math.hypot(e.x - x, e.z - z);
    for (const { data } of world.tiles.values()) if (data.emblems) for (const e of data.emblems) {
      if (e.shape === 'roof' || range(e) < 250) all.push(e);
    }
    if (!all.length && !this.picture) return;
    if (!this.picture) this.open();
    const want = new Set(all.sort((a, b) => range(a) - range(b)).slice(0, this.picture!.most));
    for (const [e, parts] of this.built) if (!want.has(e)) {
      this.free.push(parts.layer); this.built.delete(e); this.changed = true;
    }
    this.todo = [...want].filter(e => !this.built.has(e));
  }
  update(world: World) {
    if (!this.changed && !this.todo.length) return;
    // Pay for a few names each frame. Send the nearest ones first, then larger groups.
    const picture = this.picture!, start = performance.now();
    for (let i = 0; i < 4 && this.todo.length && (i === 0 || performance.now() - start < 2); i++) {
      const e = this.todo.shift()!, layer = this.free.pop()!, mask = picture.paint(e, layer);
      const ground = e.shape === 'pole' ? Math.min(0, world.land(e.x + 1.5 * e.nx, e.z + 1.5 * e.nz) - e.y) : 0;
      this.built.set(e, make(e, layer, mask, ground));
    }
    if (this.todo.length && !this.changed && this.sent && this.built.size < this.sent + 12) return;
    if (picture.map.layerUpdates.size) picture.map.needsUpdate = true;
    for (const part of ['body', 'face'] as const) {
      const mesh = this[part]!, pieces: Part[] = [];
      for (const sign of this.built.values()) if (sign[part]) pieces.push(sign[part]);
      mesh.geometry.dispose(); mesh.visible = !!pieces.length;
      mesh.geometry = pieces.length ? join(pieces) : new THREE.BufferGeometry();
    }
    this.sent = this.built.size; this.changed = false;
  }
  close() {
    for (const mesh of [this.body, this.face]) if (mesh) { mesh.geometry.dispose(); mesh.material.dispose(); }
    this.picture?.map.dispose();
  }
}
