import { type Game, games } from '../shared/fields';
import * as THREE from 'three';
import { patch } from './materials';
import { small } from './pack';

type Pen = CanvasRenderingContext2D;
const white = '#fffef2', pi = Math.PI;
function line(g: Pen, x: number, z: number, u: number, v: number) {
  g.beginPath(); g.moveTo(x, z); g.lineTo(u, v); g.stroke();
}
function arc(g: Pen, x: number, z: number, r: number, a = 0, b = pi * 2) {
  g.beginPath(); g.arc(x, z, r, a, b); g.stroke();
}
function dot(g: Pen, x: number, z: number, r: number) {
  g.beginPath(); g.arc(x, z, r, 0, 2 * pi); g.fill();
}
function stripes(g: Pen, n: number, w: number, h: number) {
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#42964e' : '#328447'; g.fillRect((i - n / 2) * w, -h / 2, w + .04, h); }
}

/** The coordinates here are yards. The two sets of numbers read from opposite stands. */
export function football(g: Pen, name = '') {
  const pro = name === 'SEATTLE', trim = pro ? '#a5eb54' : '#ffcf65', end = pro ? '#0c2d53' : '#492276', w = 80 / 3;
  g.save(); g.scale(.9144, .9144);
  g.fillStyle = '#26734b'; g.fillRect(-80, -45, 160, 90);
  g.strokeStyle = white; g.lineWidth = 2; g.strokeRect(-61, -w - 1, 122, 2 * w + 2);
  stripes(g, 20, 5, w * 2);
  g.strokeStyle = white; g.lineWidth = .14;
  for (let x = -50; x <= 50; x += 5) line(g, x, -w, x, w);
  // Hashes are sixty feet apart in college and eighteen feet six inches in the pros.
  for (let k = 0; k < 2; k++) {
    g.rotate(pi);
    g.fillStyle = name ? end : '#25673e'; g.fillRect(50.08, -w, 9.92, w * 2);
    if (name) {
      g.save(); g.translate(55, 0); g.rotate(-pi / 2);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '1000 9px Arial Black, sans-serif';
      g.scale(45 / g.measureText(name).width, 1.02); g.lineWidth = .45; g.strokeStyle = trim; g.fillStyle = white;
      g.strokeText(name, 0, .44); g.fillText(name, 0, .44); g.restore();
    }
    g.fillStyle = white;
    for (let i = -49; i < 50; i++) if (i % 5) {
      for (const z of [pro ? 18.5 / 6 : 10, w - .85]) g.fillRect(i - .06, z, .12, 2 / 3);
    }
    g.save(); g.translate(0, w - 8); g.scale(1, 1.13); g.font = '900 2.65px Arial, sans-serif'; g.textAlign = 'center';
    for (let i = -40; i <= 40; i += 10) {
      g.fillText(String(5 - Math.abs(i) / 10), i - .95, .28); g.fillText('0', i + .95, .28);
      if (i) { const s = Math.sign(i); g.beginPath(); g.moveTo(i + s * 2, -.95); g.lineTo(i + s * 2.84, -.67); g.lineTo(i + s * 2, -.39); g.fill(); }
    }
    g.restore();
    g.fillRect(47, -1, .14, 2);
    g.fillStyle = name ? end : '#284766'; g.fillRect(-25, w + 3.9, 50, 2.6);
    g.lineWidth = .14; g.strokeRect(-25, w + 2, 50, 4.5);
    g.setLineDash([1, .7]); line(g, -59, w + 2, 59, w + 2); g.setLineDash([]);
  }
  g.restore();
}

export function soccer(g: Pen) {
  stripes(g, 18, 7, 108);
  g.lineWidth = .16; g.strokeStyle = g.fillStyle = white;
  g.strokeRect(-52.5, -34, 105, 68); line(g, 0, -34, 0, 34); arc(g, 0, 0, 9.15); dot(g, 0, 0, .22);
  for (let i = 0; i < 2; i++) {
    g.rotate(pi); dot(g, -41.5, 0, .2); arc(g, -41.5, 0, 9.15, -.926, .926);
    g.strokeRect(-52.5, -20.16, 16.5, 40.32); g.strokeRect(-52.5, -9.16, 5.5, 18.32);
    arc(g, -52.5, -34, 1, 0, pi / 2); arc(g, -52.5, 34, 1, -pi / 2, 0);
  }
}

/** From home plate looking out over second. A ninety foot baseline. */
export function diamond(g: Pen, park = false) {
  const b = 27.432 / Math.SQRT2, clay = '#cb8757';
  g.fillStyle = park ? '#375e48' : '#a46042'; g.fillRect(-160, -180, 320, 280);
  g.beginPath(); g.moveTo(0, 14); g.lineTo(-76, -59); g.lineTo(-72, -75);
  g.quadraticCurveTo(0, -158, 72, -75); g.lineTo(76, -59); g.closePath();
  g.save(); g.clip(); g.fillStyle = '#35834b'; g.fillRect(-90, -125, 180, 150);
  for (let j = 0; j < 2; j++) {
    g.save(); g.rotate(j ? .5 : -.5); g.fillStyle = 'rgba(192,231,101,.17)';
    for (let i = -150; i < 150; i += 14) g.fillRect(i, -165, 7, 210);
    g.restore();
  }
  g.restore();
  if (park) {
    g.strokeStyle = '#bc744b'; g.lineWidth = 8; g.stroke();
    g.beginPath(); g.moveTo(-74, -74); g.quadraticCurveTo(0, -158, 74, -74); g.stroke();
  }
  g.fillStyle = clay; g.beginPath(); g.moveTo(0, 5); g.lineTo(-28, -23); g.arc(0, -19, 29, pi + .14, 2 * pi - .14); g.lineTo(28, -23); g.fill();
  dot(g, 0, 0, 4.1);
  g.save(); g.translate(0, -b); g.rotate(pi / 4);
  g.fillStyle = '#478747'; g.fillRect(-12.7, -12.7, 25.4, 25.4);
  g.fillStyle = clay; for (const x of [-13.7, 13.7]) for (const z of [-13.7, 13.7]) dot(g, x, z, 2.8);
  g.restore();
  g.fillStyle = clay; dot(g, 0, -18.44, 2.75);
  g.fillStyle = g.strokeStyle = white; g.fillRect(-.31, -18.52, .62, .16); g.fillRect(-.22, -.44, .44, .44); g.lineWidth = .16;
  for (const s of [-1, 1]) {
    line(g, 0, 0, 76 * s, -76); g.strokeRect(.34 * s, -1.1, 1.22 * s, 1.83);
    g.strokeRect(23 * s, -17, 5 * s, -5); arc(g, 13 * s, -2, 1.6);
  }
  for (const [x, z] of [[b, -b], [-b, -b], [0, -2 * b]]) {
    g.save(); g.translate(x, z); g.rotate(pi / 4); g.fillRect(-.25, -.25, .5, .5); g.restore();
  }
}

function tennis(g: Pen) {
  g.fillStyle = '#338778'; g.fillRect(-19, -10, 38, 20);
  g.fillStyle = '#326da0'; g.fillRect(-11.885, -5.485, 23.77, 10.97);
  g.lineWidth = .075; g.strokeStyle = white; g.strokeRect(-11.885, -5.485, 23.77, 10.97);
  g.strokeRect(-11.885, -4.115, 23.77, 8.23); g.strokeRect(-6.4, -4.115, 12.8, 8.23); line(g, -6.4, 0, 6.4, 0);
  g.strokeStyle = '#232c33'; line(g, 0, -6, 0, 6);
}
function basketball(g: Pen) {
  g.fillStyle = '#ac6745'; g.fillRect(-17, -10, 34, 20);
  g.strokeStyle = white; g.lineWidth = .08; g.strokeRect(-14, -7.5, 28, 15); line(g, 0, -7.5, 0, 7.5); arc(g, 0, 0, 1.8);
  for (let i = 0; i < 2; i++) {
    g.rotate(pi); g.fillStyle = '#42768a'; g.fillRect(-14, -2.45, 5.8, 4.9); g.strokeRect(-14, -2.45, 5.8, 4.9); arc(g, -8.2, 0, 1.8);
    arc(g, -12.425, 0, 6.75, -1.36, 1.36); arc(g, -12.425, 0, 1.25, -pi / 2, pi / 2);
    for (const s of [-6.6, 6.6]) line(g, -14, s, -11, s);
  }
}
function track(g: Pen) {
  g.strokeStyle = '#b75337'; g.lineWidth = 9.76;
  const lap = (r: number) => { g.beginPath(); g.arc(42.195, 0, r, -pi / 2, pi / 2); g.arc(-42.195, 0, r, pi / 2, 1.5 * pi); g.closePath(); g.stroke(); };
  lap(41.38); g.strokeStyle = white; g.lineWidth = .108;
  for (let i = 0; i <= 8; i++) { lap(36.5 + i * 1.22); if (i < 8) line(g, 38 - i * 6, 36.5 + i * 1.22, 38 - i * 6, 37.72 + i * 1.22); }
  line(g, 40, 36.5, 40, 46.26);
}

export function benches(g: Pen, left: number, top: number, trim: string, accent: string, rio = false) {
  // Shaded seat backs, concrete steps, a dark tunnel halfway up and its rail.
  g.save(); g.translate(left, top); g.fillStyle = '#414553'; g.fillRect(0, 0, 512, 496);
  for (let j = 0; j < 31; j++) {
    const y = j * 16;
    g.fillStyle = '#aaaeb7'; g.fillRect(0, y, 36, 13);
    for (let i = 0; i < 28; i++) {
      const x = 36 + 17 * i;
      g.fillStyle = (j === 8 || j === 23) && !rio ? accent : rio && j > 18 ? '#f7ce45' : trim; g.fillRect(x, y, 16, 13);
      g.fillStyle = '#ffffff55'; g.fillRect(x, y, 16, 3); g.fillStyle = '#0004'; g.fillRect(x + 1, y + 9, 14, 5);
    }
  }
  g.fillStyle = '#a6aabd'; g.fillRect(210, 254, 112, 103); g.fillStyle = '#111424'; g.fillRect(220, 267, 92, 90);
  g.fillStyle = '#fffbd2'; g.fillRect(234, 275, 64, 5); g.fillRect(210, 352, 112, 4); g.restore();
}

export function fabric(canvas: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false;
  return t;
}

/** Just one copy for the whole city, made when the first pitch comes into view. */
export function fieldPaint() {
  const canvas = document.createElement('canvas'); const size = canvas.width = canvas.height = small() ? 1024 : 2048;
  const g = canvas.getContext('2d')!, draw = { american_football: football, soccer, baseball: diamond, tennis, basketball, track };
  g.scale(size / 2048, size / 2048);
  for (const key of Object.keys(games) as Game[]) {
    const [x, y, w, h, l, d] = games[key];
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x + w / 2, y + h / 2); g.scale(w / l, h / d);
    if (key === 'baseball') g.translate(0, 54);
    draw[key](g); g.restore();
  }
  benches(g, 0, 1536, '#235792', '#e1ebea');
  benches(g, 512, 1536, '#6f99b7', '#305687');
  g.fillStyle = '#f7fbff'; g.fillRect(1024, 1536, 256, 256);
  g.fillStyle = '#ffca19'; g.fillRect(1280, 1536, 256, 256);
  const m = new THREE.MeshStandardMaterial({ map: fabric(canvas), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1.3, polygonOffsetUnits: -18 });
  return patch(m, 'fields', ['attribute vec4 tint; varying vec4 vPaint; varying vec2 vGrass;', 'vPaint = tint; vGrass = position.xz;'],
    ['varying vec4 vPaint; varying vec2 vGrass;', `
      if (diffuseColor.a < .4) discard;
      float sRough = .92, sMetal = 0.;
      diffuseColor.rgb *= .91 + .18 * vnoise(vGrass * 17.);
      vec3 sGlow = diffuseColor.rgb * uNight * vPaint.r;
    `, '']);
}
