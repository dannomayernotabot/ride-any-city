import * as THREE from 'three';
import { clamp, hash } from '../../shared/geo';
import { world } from '../../scene/materials';
import type { P3 } from '../kit';
import { Stuff } from './outside-kit';
import { type Pic, wing } from './outside-print';
import * as M from './outside-stands';
import { COLOURS, FIELD, type Game, NAMES, YARD } from './types';

// What moves by itself outside: smoke, beams of light, the picture on the big screen, and what people carry.

const NOISE = /* glsl */ `
  float n_(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
  float noise_(vec2 p) { vec2 f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(n_(p), n_(p + vec2(1., 0.)), f.x), mix(n_(p + vec2(0., 1.)), n_(p + 1.), f.x), f.y); }`;

/** Smoke over grills. Each puff rises, grows and goes with the wind, all by itself. */
export class Smoke {
  readonly mesh: THREE.Mesh; private from: THREE.InstancedBufferAttribute;
  constructor(private puffs: M.Puff[], private ground: (x: number, z: number) => number, each: number) {
    const g = new THREE.InstancedBufferGeometry(), n = puffs.length * each; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
    this.from = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('from', this.from); g.setAttribute('kin', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? hash(i, 5) : ((i >> 1) % each) / each + 0.6 * hash(i >> 1, 3) / each)), 2));
    puffs.forEach((p, i) => { for (let k = 0; k < each; k++) this.from.setXYZW(i * each + k, p.x, ground(p.x, p.z) + p.up, p.z, p.much); });
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: world.time, uNight: world.night, uSun: world.sun, uSunColour: world.sunColour },
      vertexShader: /* glsl */ `
        #include <fog_pars_vertex>
        attribute vec4 from; attribute vec2 kin; uniform float uTime; varying vec4 vPuff; varying vec2 q; varying vec3 vEye;
        vec3 at_(float t, out float a) {
          float life = 5.5 + 3. * kin.y, n = t / life + kin.x, round_ = floor(n); a = fract(n); float s = a * life, w = fract(kin.y * 91. + round_ * .37) * 6.283, gust = .7 + .3 * sin(t * .53 + from.x * .02);
          return from.xyz + vec3(.8, 0., .5) * (.16 * s + .085 * s * s) * gust + vec3(0., .75 * s - .038 * s * s, 0.) + vec3(sin(w + s * 1.1), .3 * sin(w * 3. + s), cos(w + s * .9)) * (.05 + .11 * s) * min(1., from.w);
        }
        void main() {
          float a; vec3 p = at_(uTime, a); vec4 mvPosition = modelViewMatrix * vec4(p, 1.); float size = (.1 + 1.25 * pow(a, .8)) * (.55 + .45 * from.w), away = -mvPosition.z;
          q = position.xy; float turn = kin.y * 6.283 + a * (kin.y - .5) * 2.4; vPuff = vec4(kin.y * 37., a, from.w * smoothstep(0., .07, a) * pow(1. - a, 1.35) * smoothstep(.4, 2.2, away) * .4, turn); vEye = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz;
          mvPosition.xy += position.xy * size; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <fog_pars_fragment>
        varying vec4 vPuff; varying vec2 q; varying vec3 vEye; uniform float uNight; uniform vec3 uSun, uSunColour; ${NOISE}
        void main() {
          float c = cos(vPuff.w), s = sin(vPuff.w); vec2 p = vec2(c * q.x - s * q.y, s * q.x + c * q.y) * 1.6 + vPuff.x; float n = .6 * noise_(p + vPuff.y) + .28 * noise_(p * 2.3 - vPuff.y) + .12 * noise_(p * 5.1), r = length(q), a = vPuff.z * smoothstep(1., .1, r + .35 * (n - .5)) * smoothstep(1., .6, r) * (.45 + .9 * n);
          // Seen against the sun it glows, and its upper side is brighter.
          vec3 light = vec3(1.25, 1.42, 1.7) * (1. - uNight) * (.85 + .25 * q.y) + uSunColour * (.045 + .22 * pow(max(0., dot(normalize(vEye), uSun)), 5.)) * (1. - uNight) + vec3(.13, .1, .07) * uNight * (1.5 - vPuff.y);
          gl_FragColor = vec4(light * (.75 + .5 * n), a);
          #include <fog_fragment>
          gMark = vec4(0.); // leaves the marks of what is behind it: half a mark would count as wet ground
        }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  settle() { const each = this.from.count / this.puffs.length; this.puffs.forEach((p, i) => { const y = this.ground(p.x, p.z) + p.up; for (let k = 0; k < each; k++) this.from.setY(i * each + k, y); }); this.from.needsUpdate = true; }
}

/** Beams that feel their way over the clouds. */
export function beams(from: [number, number][], ground: (x: number, z: number) => number): THREE.Mesh {
  const pos: number[] = [], own: number[] = [], index: number[] = [], N = 20, L = 6;
  from.forEach(([x, z], k) => { const first = pos.length / 3; for (let j = 0; j <= L; j++) for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, t = (j / L) ** 2; pos.push(Math.cos(a), t, Math.sin(a)); own.push(x, ground(x, z) + 1.3, z, k * 1.7); } for (let j = 0; j < L; j++) for (let i = 0; i < N; i++) { const a = first + j * N + i, b = first + j * N + ((i + 1) % N); index.push(a, b, a + N, b, b + N, a + N); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('own', new THREE.Float32BufferAttribute(own, 4)); g.setIndex(index);
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, uniforms: { uTime: world.time, uNight: world.night },
    vertexShader: /* glsl */ `attribute vec4 own; uniform float uTime; varying float vT, vEdge; void main() {
      float a = .32 + .2 * sin(uTime * .21 + own.w), b = own.w * 1.9 + uTime * .13 * (mod(own.w, 3.4) < 1.7 ? 1. : -1.), r = .38 + position.y * 8.; vec3 up = vec3(sin(a) * cos(b), cos(a), sin(a) * sin(b)), x = normalize(cross(up, vec3(.3, 0., 1.))), z = cross(x, up), n = x * position.x + z * position.z;
      vec4 p = modelViewMatrix * vec4(own.xyz + up * position.y * 260. + n * r, 1.); vT = position.y; vEdge = abs(dot(normalize(mat3(modelViewMatrix) * n), normalize(p.xyz - dot(p.xyz, mat3(modelViewMatrix) * up) * (mat3(modelViewMatrix) * up)))); gl_Position = projectionMatrix * p; }`,
    fragmentShader: 'varying float vT, vEdge; uniform float uNight; void main() { gl_FragColor = vec4(vec3(.62, .78, 1.) * .1 * pow(vEdge, 2.6) * pow(1. - vT, 1.7) * uNight, 1.); }',
  }));
  o.frustumCulled = false; o.renderOrder = 4; return o;
}

const css = (c: number) => '#' + c.toString(16).padStart(6, '0'), NAVY = css(COLOURS.navy), GREEN = css(COLOURS.green), WHITE = css(COLOURS.white), RED = css(COLOURS.away.trim), FACE = '"Overpass Variable", Arial, sans-serif';
/** The game as it is shown on the big screen on the lawn: seen from the stands, with the score below. */
export class Screen {
  readonly mesh: THREE.Mesh; private map: THREE.CanvasTexture; private g: CanvasRenderingContext2D; private then = -9; private at = 0; private look: THREE.MeshBasicMaterial;
  constructor(x: number, y: number, z: number, yaw: number, w: number, h: number) {
    const c = document.createElement('canvas'); c.width = 416; c.height = 234; this.g = c.getContext('2d')!; this.map = new THREE.CanvasTexture(c); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4;
    this.look = new THREE.MeshBasicMaterial({ map: this.map }); this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(0, 1.5 + h / 2, -0.29), this.look); this.mesh.position.set(x, y, z); this.mesh.rotation.y = -yaw;
  }
  update(game: Game, away: number, night: number) {
    this.look.color.setScalar(1.35 - 0.75 * night); if (away > 190 || Math.abs(game.t - this.then) < 0.16) return; this.then = game.t;
    const { g } = this, W = 416, H = 234, { ball } = game; this.at += (clamp(ball.z, -48, 48) - this.at) * 0.22;
    // The camera stands in the west and looks east, so north is on the left.
    const see = (x: number, z: number, y = 0): [number, number, number] => { const d = 1 / (1 + (x + 24) * 0.0105); return [W / 2 + (z - this.at) * 8.2 * d, H * 0.86 - (1 - d) * 330 - y * 8.2 * d, d]; };
    const quad = (c: string, x0: number, z0: number, x1: number, z1: number) => { g.fillStyle = c; g.beginPath(); for (const [i, [x, z]] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].entries()) { const [u, v] = see(x, z); if (i) g.lineTo(u, v); else g.moveTo(u, v); } g.fill(); };
    const sky = g.createLinearGradient(0, 0, 0, H * 0.4); sky.addColorStop(0, '#0d1826'); sky.addColorStop(1, '#24354a'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) { const u = (hash(i, 1) * 900 - this.at * 5 + 4000) % (W + 40) - 20, v = hash(i, 2) * H * 0.36; g.fillStyle = [NAVY, GREEN, '#35506b', '#8fa0ac', NAVY, '#16283f'][i % 6]; g.fillRect(u, v + 1.5 * Math.sin(game.t * 9 + i) * game.thrill, 3.4, 4.4); }
    g.fillStyle = GREEN; g.fillRect(0, H * 0.365, W, 5); g.fillStyle = NAVY; g.fillRect(0, H * 0.385, W, 6);
    for (let k = -12; k < 12; k++) quad(k % 2 ? '#3f7a35' : '#4a8a3d', -30, k * 5 * YARD, 30, (k + 1) * 5 * YARD); quad(NAVY, -FIELD.side, -FIELD.end, FIELD.side, -FIELD.goal); quad(GREEN, -FIELD.side, FIELD.goal, FIELD.side, FIELD.end);
    for (let k = -10; k <= 10; k++) quad('rgba(255,255,255,.85)', -FIELD.side, k * 5 * YARD - 0.09, FIELD.side, k * 5 * YARD + 0.09); for (const s of [-1, 1]) quad('#fff', s * FIELD.side, -FIELD.end, s * FIELD.side + 0.5, FIELD.end);
    const yard = (n: number) => (n - 50) * YARD; if (game.phase !== 'party' && game.phase !== 'final') { quad('#2a62d8', -FIELD.side, yard(game.spot) - 0.16, FIELD.side, yard(game.spot) + 0.16); quad('#f1cf28', -FIELD.side, yard(game.line) - 0.2, FIELD.side, yard(game.line) + 0.2); }
    // The men are only dots with legs from there. They follow the ball once it is played.
    const line = yard(game.spot), rush = game.phase === 'play' ? clamp(game.since / 3, 0, 1) : game.phase === 'dead' || game.phase === 'party' ? 1 : 0, men = Array.from({ length: 22 }, (_, i) => { const home = i < 11, side = (home === (game.has === 'home') ? -1 : 1) * game.way, k = i % 11, x0 = k < 7 ? (k - 3) * 1.5 : (k % 2 ? 1 : -1) * (9 + 5 * hash(i, 3)), z0 = line + side * (k < 7 ? 1 : 3 + 6 * hash(i, 4)), pull = rush * (0.55 + 0.4 * hash(i, 5)); return { home, x: x0 + (ball.x + 5 * (hash(i, 6) - 0.5) - x0) * pull, z: z0 + (ball.z + 6 * (hash(i, 7) - 0.5) - z0) * pull, i }; }).sort((a, b) => b.x - a.x);
    for (const m of men) { const [u, v, d] = see(m.x, m.z), s = 15 * d, run = game.phase === 'play' ? Math.sin(game.t * 11 + m.i * 2) : 0.25; g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(u, v, s * 0.4, s * 0.12, 0, 0, 7); g.fill(); g.strokeStyle = m.home ? '#0f2b4f' : RED; g.lineWidth = s * 0.16; g.beginPath(); g.moveTo(u - s * 0.2 * run, v); g.lineTo(u, v - s * 0.5); g.lineTo(u + s * 0.2 * run, v); g.stroke(); g.fillStyle = m.home ? '#12335e' : '#f4f1ea'; g.fillRect(u - s * 0.2, v - s * 0.95, s * 0.4, s * 0.5); g.fillStyle = m.home ? GREEN : RED; g.beginPath(); g.arc(u, v - s * 1.08, s * 0.15, 0, 7); g.fill(); }
    { const [u, v, d] = see(ball.x, ball.z, ball.y); g.fillStyle = '#8a4a22'; g.beginPath(); g.ellipse(u, v - 2, 5 * d, 3.2 * d, 0.4, 0, 7); g.fill(); }
    const text = (s: string, x: number, y: number, size: number, c: string, w = 800, a: CanvasTextAlign = 'center') => { g.font = `${w} ${size}px ${FACE}`; g.textAlign = a; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, x, y); };
    if (game.phase === 'party' && Math.floor(game.t * 2.4) % 5) { g.fillStyle = NAVY; g.globalAlpha = 0.9; g.fillRect(0, 62, W, 84); g.globalAlpha = 1; g.fillStyle = GREEN; g.fillRect(0, 60, W, 5); g.fillRect(0, 143, W, 5); wing(g, 18, 136, 62, GREEN, WHITE); wing(g, W - 84, 136, 62, GREEN, WHITE); text(game.kind === 'goal' ? "IT'S GOOD!" : 'TOUCHDOWN', W / 2, 106, 40, WHITE, 900); }
    const y = H - 34; g.fillStyle = '#0a0f16'; g.fillRect(20, y, W - 40, 26); g.fillStyle = NAVY; g.fillRect(20, y, 132, 26); g.fillStyle = RED; g.fillRect(152, y, 112, 26); text(NAMES.home, 27, y + 14, 14, WHITE, 800, 'left'); text(`${game.home}`, 145, y + 14, 18, GREEN, 900, 'right'); text(NAMES.away, 159, y + 14, 14, WHITE, 800, 'left'); text(`${game.away}`, 257, y + 14, 18, WHITE, 900, 'right');
    const s = Math.max(0, Math.floor(game.clock)); text(game.phase === 'final' ? 'FINAL' : `${game.quarter > 4 ? 'OT' : `Q${game.quarter}`}  ${Math.floor(s / 60)}:${`${s % 60}`.padStart(2, '0')}`, 300, y + 14, 14, WHITE); text(game.phase === 'party' || game.phase === 'break' || game.phase === 'final' ? '' : `${['', '1st', '2nd', '3rd', '4th'][game.down] ?? ''} & ${Math.round(game.togo)}`, 365, y + 14, 14, '#f1cf28'); this.map.needsUpdate = true;
  }
}

/** What some have on their shirts instead of the 12. Nobody in particular. */
export const NUMBERS = [33, 81, 47, 90, 66];
/** What is carried and thrown, each with the number by which the shader picks it out. The first four are heavy and few. */
export const KIND = { ball: 1, snare: 2, bass: 3, plates: 4, flag: 5, flagG: 6, car: 7, carG: 8, back: 9 } as const;
/** The ball and the drums in one shape, flags and numbers in another: each copy carries all of its shape along. */
export function things(pic: (name: string) => Pic): [THREE.BufferGeometry, THREE.BufferGeometry] {
  let s = new Stuff(1400, () => 0); const { navy, green, white } = COLOURS, begin = (k: keyof typeof KIND) => { s.at(0, 0); s.loose = KIND[k] / 255; s.phase = s.stir = 0; }, bar = (a: P3, b: P3, r: number, n = 5) => s.tube([a, b], r, n), stick = (a: P3, b: P3, r: number) => { s.phase = 1; s.dye(0xd8b27a, 'wood'); s.stir = 0.1; const from = s.n; bar(a, b, r, 4); void from; s.phase = s.stir = 0; };
  // Forwards is where the ball points.
  begin('ball'); s.dye(0x6b3216, 'food'); s.by(0, 0, 0, Math.PI / 2, () => s.turn(-0.14, 0, 0, [[0, 0], [0.036, 0.018], [0.066, 0.055], [0.084, 0.11], [0.085, 0.17], [0.066, 0.225], [0.036, 0.262], [0, 0.28]], 10, true)); s.dye(white, 'cloth'); s.box(0, 0.083, 0, 0.012, 0.006, 0.09); for (const z of [-0.075, 0.075]) s.by(0, 0, z, Math.PI / 2, () => s.turn(-0.008, 0, 0, [[0.0815, 0], [0.0815, 0.016]], 10, true));
  begin('snare'); s.dye(navy, 'shiny'); s.turn(0, 0.72, -0.46, [[0.175, 0], [0.175, 0.24]], 16); s.dye(0xd7dbde, 'metal'); for (const y of [0.72, 0.945]) s.turn(0, y, -0.46, [[0.181, 0], [0.186, 0.012], [0.181, 0.03]], 16); s.dye(white, 'print'); s.quad([0.155, 0.962, -0.615], [-0.155, 0.962, -0.615], [-0.155, 0.962, -0.305], [0.155, 0.962, -0.305], pic('drum')); s.dye(white, 'cloth'); for (const q of [-1, 1]) s.tube([[q * 0.12, 0.9, -0.31], [q * 0.13, 1.25, -0.17], [q * 0.12, 1.44, 0], [q * 0.1, 1.2, 0.15]], 0.017, 4);
  for (const q of [-1, 1]) stick([q * 0.19, 1.05, -0.36], [q * 0.05, 0.985, -0.6], 0.009);
  begin('bass'); s.dye(green, 'shiny'); s.turn(-0.17, 1.02, -0.52, [[0.33, 0], [0.33, 0.34]], 20, true); s.dye(navy, 'paint'); for (const x of [-0.18, 0.15]) s.turn(x, 1.02, -0.52, [[0.34, 0], [0.352, 0.012], [0.34, 0.03]], 20, true); s.dye(white, 'print'); for (const q of [-1, 1]) s.by(q * 0.181, 1.02, -0.52, q * Math.PI / 2, () => s.quad([0.235, -0.235, 0], [-0.235, -0.235, 0], [-0.235, 0.235, 0], [0.235, 0.235, 0], pic('drum')));
  for (const q of [-1, 1]) { stick([q * 0.21, 1.03, -0.36], [q * 0.235, 1.1, -0.56], 0.01); s.phase = 1; s.stir = 0.15; s.dye(white, 'cloth'); s.ball(q * 0.235, 1.1, -0.58, 0.035, 0.04, 0.04, 7, 5); s.phase = s.stir = 0; }
  begin('plates'); s.dye(0xd8a93a, 'metal'); for (const q of [-1, 1]) { s.phase = 1; s.stir = 0.12 * (q > 0 ? 1 : 0.5); s.turn(q * 0.13, 1.06, -0.42, q > 0 ? [[0.03, 0.03], [0.05, 0.006], [0.2, 0]] : [[0.2, 0], [0.05, -0.006], [0.03, -0.03]], 18, true); s.phase = s.stir = 0; }
  const heavy = s.shape(); s = new Stuff(300, () => 0);
  for (const k of ['flag', 'flagG'] as const) { begin(k); s.dye(0xd9dcde, 'metal'); bar([0.14, 1.05, -0.23], [0.2, 2.95, -0.3], 0.011); s.dye(white, 'print'); s.phase = 0.5; const p = pic(k); for (let i = 0; i < 7; i++) { const u = i / 7, v = (i + 1) / 7, a = (t: number, y: number): P3 => [0.2 + 0.98 * t, y - 0.12 * t * t, -0.29 + 0.05 * Math.sin(t * 6)]; s.stir = v; const q: Pic = [p[0] + (p[2] - p[0]) * u, p[1], p[0] + (p[2] - p[0]) * v, p[3]], m: Pic = [p[2] - (p[2] - p[0]) * v, p[1], p[2] - (p[2] - p[0]) * u, p[3]], b = (t: number, y: number): P3 => { const c = a(t, y); c[2] -= 0.012; return c; }; s.quad(a(u, 2.27), a(v, 2.27), a(v, 2.93), a(u, 2.93), q); s.quad(b(v, 2.27), b(u, 2.27), b(u, 2.93), b(v, 2.93), m); } s.phase = s.stir = 0; }
  for (const k of ['car', 'carG'] as const) { begin(k); s.dye(white, 'paint'); bar([0, -0.08, 0], [0.05, 0.46, 0.02], 0.006, 4); s.dye(white, 'print'); s.phase = 0.5; const p = pic(k === 'car' ? 'flag' : 'flagG'); for (let i = 0; i < 4; i++) { const u = i / 4, v = (i + 1) / 4; s.stir = 0.24 * v; const a = (t: number, y: number): P3 => [0.045 + 0.05 * Math.sin(t * 5), y - 0.05 * t, 0.02 + 0.4 * t]; const q: Pic = [p[0] + (p[2] - p[0]) * u, p[1], p[0] + (p[2] - p[0]) * v, p[3]], m: Pic = [p[2] - (p[2] - p[0]) * v, p[1], p[2] - (p[2] - p[0]) * u, p[3]], b = (t: number, y: number): P3 => { const c = a(t, y); c[0] += 0.01; return c; }; s.quad(a(u, 0.18), a(v, 0.18), a(v, 0.44), a(u, 0.44), q); s.quad(b(v, 0.18), b(u, 0.18), b(u, 0.44), b(v, 0.44), m); } s.phase = s.stir = 0; }
  // The number on a shirt: strokes that follow the round of a back.
  begin('back'); s.dye(0xffffff, 'cloth'); const stroke = (x0: number, y0: number, x1: number, y1: number, l0 = 0, l1 = 0) => { const n = Math.max(1, Math.round((x1 - x0) / 0.04)); for (let i = 0; i < n; i++) { const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n, z = (x: number) => -1.6 * x * x; s.quad([a + l0, y0, z(a)], [b + l0, y0, z(b)], [b + l1, y1, z(b)], [a + l1, y1, z(a)]); } };
  stroke(-0.088, -0.095, -0.05, 0.095); stroke(-0.115, 0.045, -0.088, 0.085, 0, 0.012); stroke(-0.012, -0.095, 0.108, -0.06); stroke(-0.012, -0.06, 0.03, -0.045, 0, 0.012); stroke(0, -0.045, 0.045, 0.02, 0, 0.055); stroke(0.066, 0.02, 0.108, 0.07); stroke(0, 0.062, 0.108, 0.095); stroke(-0.012, 0.035, 0.024, 0.075);
  // The other numbers in bars, as on a clock: which of the seven each digit takes, from the top down.
  const BARS = [[0.066, 0.095, 0, 1], [0, 0.095, 0, 0.3], [0, 0.095, 0.7, 1], [-0.0145, 0.0145, 0, 1], [-0.095, 0, 0, 0.3], [-0.095, 0, 0.7, 1], [-0.095, -0.066, 0, 1]], LIT = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011'];
  NUMBERS.forEach((n, k) => { s.at(0, 0); s.loose = (KIND.back + 1 + k) / 255; s.phase = s.stir = 0; s.dye(0xffffff, 'cloth'); String(n).split('').forEach((d, j) => [...LIT[+d]].forEach((on, b) => { if (on === '1') { const [y0, y1, a, c] = BARS[b], x = j ? 0.012 : -0.108; stroke(x + a * 0.096, y0, x + c * 0.096, y1); } })); });
  return [heavy, s.shape()];
}
