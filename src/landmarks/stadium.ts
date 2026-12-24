import * as THREE from 'three';
import { diamond, fabric, football, soccer } from '../scene/fields';
import { patch } from '../scene/materials';
import type { P3 } from './kit';

const iron = 0x273140, sides = [-1, 1];
export const lamps = 0xe6f5ff;
type UV = [number, number, number, number];
const blank: UV = [2000, 1400, 0, 0], screen: UV = [4, 1040, 1008, 356], sign: UV = [4, 1410, 1008, 118];
const seats: UV = [1032, 1032, 512, 496], front: UV = [1552, 1032, 344, 496];

/** Field, scoreboard, nameplate, one bay of seats and one of the concourse. */
function sheet(name: string, trim: string, accent: string) {
  const canvas = document.createElement('canvas'); canvas.width = 2048; canvas.height = 1536;
  const g = canvas.getContext('2d')!, ball = name === 'T-Mobile Park', rio = name === 'Maracanã';
  g.fillStyle = '#fff'; g.fillRect(0, 0, 2048, 1536);
  g.save(); g.beginPath(); g.rect(0, 0, 2048, 1024); g.clip(); g.translate(1024, 512);
  if (ball) { g.scale(2048 / 152, 1024 / 148); g.fillStyle = '#985037'; g.fillRect(-76, -74, 152, 148); g.translate(-30, 49); g.rotate(.39); diamond(g); }
  else if (rio) { g.scale(2048 / 126, 1024 / 86); soccer(g); }
  else {
    g.scale(2048 / 132, 1024 / 70); football(g, name === 'Husky Stadium' ? 'WASHINGTON' : 'SEATTLE');
    g.strokeStyle = trim; g.lineWidth = 4; g.beginPath(); g.roundRect(-63, -33, 126, 66, 10); g.stroke();
    g.strokeStyle = '#c6c2b0'; g.lineWidth = .09;
    for (let i = 0; i <= 3; i++) { g.beginPath(); g.roundRect(-61 - i * 1.25, -31 - i * 1.25, 122 + i * 2.5, 62 + i * 2.5, 8 + i * 1.25); g.stroke(); }
  }
  g.restore();
  const text = (s: string, x: number, y: number, size: number, colour: string) => {
    g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = colour; g.font = '900 ' + size + 'px Arial, sans-serif'; g.fillText(s, x, y);
  };
  g.fillStyle = '#070e19'; g.fillRect(0, 1032, 1020, 370);
  g.fillStyle = trim; g.fillRect(4, 1040, 1008, 68); g.fillRect(4, 1323, 1008, 73);
  g.fillStyle = accent; g.fillRect(4, 1108, 1008, 6); g.fillRect(4, 1320, 1008, 4);
  text(rio ? 'MARACANÃ' : name.toUpperCase(), 508, 1078, 49, '#fff');
  text(rio ? 'CASA' : name === 'Husky Stadium' ? 'HUSKIES' : 'SEATTLE', 165, 1155, 42, '#e6efff');
  text(rio ? 'FORA' : 'VISITORS', 851, 1155, 42, '#e6efff');
  text(ball ? '5' : rio ? '2' : '27', 165, 1258, 145, '#ffca43'); text(ball ? '3' : rio ? '1' : '21', 851, 1258, 145, '#ffca43');
  text(ball ? '7 ▼' : rio ? '78:24' : '04:38', 508, 1203, 111, '#fff');
  text(ball ? 'INNING' : rio ? '2º TEMPO' : 'QTR   4', 508, 1280, 43, accent);
  text(ball ? 'BALL   2       STRIKE   1       OUT   1' : rio ? 'RIO DE JANEIRO' : '2ND   &   6      •      BALL ON   34', 508, 1364, 47, '#fff');
  g.fillStyle = '#03061844'; for (let i = 0; i < 70; i++) g.fillRect(4, 1040 + i * 5, 1008, 1);
  g.fillStyle = trim; g.fillRect(0, 1405, 1020, 131); text(name.toUpperCase(), 508, 1474, 92, '#fff');
  // Shaded seat backs, concrete steps, a dark tunnel halfway up and its rail.
  g.save(); g.translate(seats[0], seats[1]); g.fillStyle = '#414553'; g.fillRect(0, 0, 512, 496);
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
  g.save(); g.translate(front[0], front[1]); g.fillStyle = '#914f3c'; g.fillRect(0, 0, 344, 496);
  for (let i = 0; i < 4; i++) {
    const y = 124 * i; g.fillStyle = '#beaea0'; g.fillRect(0, y, 344, 14);
    g.fillStyle = '#233341'; g.fillRect(12, y + 26, 320, 86);
    for (let x = 20; x < 322; x += 42) { g.fillStyle = '#53606b'; g.fillRect(x, y + 29, 37, 32); g.fillStyle = '#959799'; g.fillRect(x, y + 26, 3, 86); }
  }
  g.restore();
  return fabric(canvas);
}

/** One draw. Light on the steel is separate from white light on the playing surface.
 * Both follow the city's night setting, including in the water's reflection. */
export class Bowl {
  private index: number[] = []; private pos: number[] = []; private uv: number[] = []; private rgb: number[] = []; private glow: number[] = [];
  private colour = new THREE.Color();
  constructor(private name: string, private trim: string, private accent: string) {}
  face(c: number, a: P3, b: P3, d: P3, e: P3, light = 0, [x, y, w, h] = blank) {
    const { r, g, b: blue } = this.colour.setHex(c), lamp = this.colour.setHex(light);
    const n = this.pos.length / 3;
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    for (const p of [a, b, d, e]) { this.pos.push(...p); this.rgb.push(r, g, blue); this.glow.push(lamp.r, lamp.g, lamp.b); }
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) this.uv.push((x + u * w) / 2048, (y + v * h) / 1536);
  }
  beam(c: number, a: P3, b: P3, r: number, light = 0) {
    const dir = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
    const u = new THREE.Vector3(...(Math.abs(dir.y) < .95 ? [0, 1, 0] : [0, 0, 1])).cross(dir).normalize().multiplyScalar(r);
    const v = dir.clone().cross(u);
    const at = ([x, y, z]: P3, i: number): P3 => {
      const s = i === 1 || i === 2 ? 1 : -1, t = i === 2 || i === 3 ? 1 : -1;
      return [x + s * u.x + t * v.x, y + s * u.y + t * v.y, z + s * u.z + t * v.z];
    };
    for (let i = 0; i < 4; i++) this.face(c, at(a, i), at(a, i + 1), at(b, i + 1), at(b, i), light);
  }
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, light = 0) {
    const p = (i: number, s: number): P3 => [x + (i === 1 || i === 2 ? w : -w) / 2, y + h * s / 2, z + (i === 2 || i === 3 ? d : -d) / 2];
    for (const s of sides) this.face(c, p(0, s), p(1, s), p(2, s), p(3, s), light);
    for (let i = 0; i < 4; i++) this.face(c, p(i, 1), p(i + 1, 1), p(i + 1, -1), p(i, -1), light);
  }
  board(x: number, y: number, z: number, w: number, h: number, turn: number, label = false) {
    const u = Math.cos(turn), v = Math.sin(turn);
    const p = (s: number, t: number): P3 => [x + s * u * w / 2, y + t * h / 2, z + s * v * w / 2];
    this.face(0xffffff, p(-1, 1), p(1, 1), p(1, -1), p(-1, -1), 0, label ? sign : screen);
  }
  terrace(a: P3, b: P3, c: P3, d: P3, tint = 0xffffff) {
    this.face(tint, d, c, b, a, 0, seats);
    const raise = ([x, y, z]: P3, v: number): P3 => [x, y + v, z];
    this.face(iron, a, b, raise(b, -1.6), raise(a, -1.6));
    this.beam(0xb2babe, raise(a, .6), raise(b, .6), .055);
    this.beam(0xb2babe, a, raise(a, .6), .055);
    this.beam(0xc2c1ba, raise(a, .58), raise(d, .58), .055);
  }
  wall(a: P3, b: P3, c: P3, d: P3) { this.face(0xffffff, d, c, b, a, 0, front); }
  field(w: number, h: number, angle = 0, x = 0, z = 0) {
    const u = Math.cos(angle), v = Math.sin(angle);
    const p = (a: number, b: number): P3 => [x + a * w * u / 2 - b * h * v / 2, .085, z + b * h * u / 2 + a * w * v / 2];
    this.face(0xffffff, p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), 0, [1, 1, 2046, 1022]);
  }
  soccer() {
    this.field(126, 86);
    for (const s of sides) {
      const x = 52.5 * s, back = 54.6 * s;
      for (const z of [-3.66, 3.66]) {
        this.beam(0xffffff, [x, .1, z], [x, 2.54, z], .064);
        this.beam(0xffffff, [x, 2.54, z], [back, 2.26, z], .035);
        this.beam(0xffffff, [back, .1, z], [back, 2.26, z], .035);
        this.beam(0xfac833, [x, .1, z * 34 / 3.66], [x, 1.65, z * 34 / 3.66], .033);
      }
      this.beam(0xffffff, [x, 2.54, -3.66], [x, 2.54, 3.66], .064);
      for (let i = -16; i <= 16; i++) this.beam(0xcad3d7, [back, .1, i * .228], [back, 2.26, i * .228], .009);
      for (let i = 0; i < 10; i++) this.beam(0xcad3d7, [back, .2 + i * .228, -3.66], [back, .2 + i * .228, 3.66], .009);
    }
  }
  football(pro = false) {
    this.field(132, 70, pro ? -Math.PI / 2 : 0);
    const p = (x: number, y: number, z: number): P3 => pro ? [z, y, -x] : [x, y, z];
    const block = (c: number, x: number, y: number, z: number, w: number, h: number, d: number) => this.box(c, ...p(x, y, z), pro ? d : w, h, pro ? w : d);
    const gold = 0xffc720, team = pro ? 0x0e3561 : 0x482469;
    for (const s of sides) {
      const end = 54.864 * s, back = 56.7 * s;
      block(team, back, .96, 0, .48, 1.84, .48);
      this.beam(gold, p(back, 1.75, 0), p(end, 3.13, 0), .12);
      this.beam(gold, p(end, 3.13, -2.82), p(end, 3.13, 2.82), .09);
      for (const t of sides) {
        this.beam(gold, p(end, 3.13, t * 2.82), p(end, 13.3, t * 2.82), .084);
        this.beam(iron, p(s * 59, .1, 8 * t), p(s * 59, 14, 8 * t), .075);
        for (const x of [45.72, 54.86]) block(0xff5316, x * s, .31, 24.43 * t, .13, .46, .13);
      }
      for (let i = -16; i <= 16; i++) this.beam(0xb3bbc0, p(59 * s, .2, i / 2), p(59 * s, 14, i / 2), .009);
      for (let i = 1; i <= 28; i++) this.beam(0xb3bbc0, p(59 * s, i / 2, -8), p(59 * s, i / 2, 8), .009);
      for (const x of [-18, -9, 0, 9, 18]) {
        block(0xbbc0ba, x, .55, s * 29.2, 7, .14, .51); block(team, x, .88, s * 29.48, 7, .63, .12);
        for (const t of [-3, 0, 3]) block(iron, x + t, .29, s * 29.2, .13, .5, .49);
      }
      for (let i = -4; i <= 4; i++) block(0xff6729, i * 9.144, .27, s * 26.6, .42, .38, .24);
    }
  }
  finish() {
    const g = new THREE.BufferGeometry();
    for (const [name, data] of Object.entries({ position: this.pos, color: this.rgb, uv: this.uv, lit: this.glow })) g.setAttribute(name, new THREE.Float32BufferAttribute(data, name === 'uv' ? 2 : 3));
    g.setIndex(this.index); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, map: sheet(this.name, this.trim, this.accent) });
    // Keep the paint ahead of the grass below it even from the upper deck.
    m.polygonOffset = true; m.polygonOffsetFactor = -1.2; m.polygonOffsetUnits = -18;
    const mat = patch(m, 'stadium', ['attribute vec3 lit; varying vec3 vLit, vHere;', 'vLit = lit; vHere = position;'],
      ['varying vec3 vLit, vHere;', `
        vec3 paint = diffuseColor.rgb * vColor.rgb;
        bool grass = vMapUv.y < .668, board = vMapUv.y > .67 && vMapUv.x < .5;
        float sRough = grass ? .95 : .65, sMetal = 0.;
        if (grass) paint *= .88 + .16 * vnoise(vHere.xz * 22.) + .08 * vnoise(vHere.xz * 2.);
        diffuseColor.rgb = paint;
        float light = grass ? .90 : .36;
        vec3 sGlow = paint * (board ? 1.45 : uNight * light);
        sGlow += vLit * uNight * (vLit.g > .7 ? 4. : .82) * (.78 + .22 * sin(vHere.x * .56 + vHere.z * .19));
      `, '']);
    const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true;
    return o;
  }
}
