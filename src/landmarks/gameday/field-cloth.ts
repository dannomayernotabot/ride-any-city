import * as THREE from 'three';
import { back, moving } from '../../scene/film/marks';
import { patch, world } from '../../scene/materials';
import { DIGIT, HIGH, INK, type Ink, type Spot, WIDE, WING } from './field-ink';

// All flags and hanging banners in one draw. The cloth moves in the shader, so the page has nothing to do for them.

/** flag: on a pole in the wind. hang: from its upper edge, turn tells where it looks. swing: a fan waves it. */
export const MODE = { flag: 0, hang: 1, swing: 2 } as const;
/** navy, green, white: a 12 on it. wing, pale: a pair of wings. plain: a green ribbon. */
export const CLOTH = { navy: 0, green: 1, white: 2, wing: 3, pale: 4, plain: 5 } as const;
export interface Flag { x: number; y: number; z: number; wide: number; high: number; pole: number; mode: number; cloth: number; turn?: number }

const part = ({ x, y, w, h }: Spot) => `vec4(${(x / WIDE).toFixed(6)}, ${(y / HIGH).toFixed(6)}, ${(w / WIDE).toFixed(6)}, ${(h / HIGH).toFixed(6)})`;
const WAVE = /* glsl */ `
attribute vec4 spot, size; attribute vec3 kind; attribute float pole; uniform float uTime, uWas, uGust, uHoist; varying vec2 vCloth; varying vec3 vKind; varying float vPole, vFold; ${'' /* uPast comes with the marks */}
/** Where a point of the cloth is at a time, from the foot of the pole. x of q: from the pole to the loose end, y: up. */
vec3 wave_(vec3 q, float t) {
  float seed = spot.w * 43., mode = kind.x, wide = size.x, high = size.y;
  if (mode > .5 && mode < 1.5) { // hangs, without a pole
    if (pole > .5) return vec3(0.);
    float down = 1. - q.y, s = sin(kind.z), c = cos(kind.z), sway = down * down * high * (.05 * sin(t * .9 + seed) + .025 * sin(t * 2.3 + seed * 2. + q.x * 3.) + .05); return vec3((q.x - .5) * wide * c + sway * s, -down * high, (q.x - .5) * wide * s - sway * c);
  }
  float swing = mode > 1.5 ? 1. : 0., a = 1.1 + .22 * sin(t * .21 + seed * .1) + .1 * sin(t * .83 + seed), beat = t * (1.6 + fract(seed) * 1.3) + seed; vec3 lean = vec3(0.);
  if (swing > .5) { a += 1.35 * sin(beat); lean = vec3(cos(a) * .5, 0., sin(a) * .5) * (.4 + .6 * uGust) * cos(beat); }
  vec2 to = vec2(sin(a), -cos(a)), side = vec2(-to.y, to.x); float up = (spot.w < 1e-4 ? mix(high + .6, size.z, uHoist) : size.z) + (q.y - 1.) * high; // the first one can be pulled up
  if (pole > .5) return vec3(q.x * size.w, q.y * size.z, q.z * size.w) + lean * q.y * size.z * .6;
  float reach = q.x * wide, wind = .75 + .25 * sin(t * .5 + seed), ph = reach * 6.3 / max(1.6, wide * .62) - t * (swing > .5 ? 9. : 5.2 / sqrt(max(wide * .3, .5))) + seed * 5., far = smoothstep(0., .55, q.x);
  float out_ = (sin(ph) + .4 * sin(ph * 1.9 + q.y * 2.4 + 1.)) * wide * .055 * far; return vec3(to.x * reach * .95 + side.x * out_, up - q.x * q.x * wide * .16 * (1.3 - wind) - .02 * wide * far * cos(ph), to.y * reach * .95 + side.y * out_) + lean * size.z * .6;
}`;
const MOVE = /* glsl */ `
  vec3 now_ = wave_(position, uTime), moved_ = now_ - wave_(position, uWas), dx_ = wave_(position + vec3(.02, 0., 0.), uTime) - now_, dy_ = wave_(position + vec3(0., .02, 0.), uTime) - now_;
  // Whoever looks from behind can read the 12 as well.
  vec3 out_ = wave_(vec3(1., 1., 0.), uTime) - wave_(vec3(0., 1., 0.), uTime), to_ = cameraPosition - (modelMatrix * vec4(spot.xyz, 1.)).xyz; bool behind_ = out_.x * to_.z - out_.z * to_.x < 0.;
  transformed = spot.xyz + now_; vCloth = vec2(behind_ ? 1. - position.x : position.x, position.y); vKind = vec3(kind.y, size.xy); vPole = pole; vec3 n_ = pole > .5 ? normalize(vec3(position.x, 0., position.z) + 1e-4) : normalize(cross(dx_, dy_) + 1e-6); vNormal = normalize(normalMatrix * n_); vFold = n_.y;
`;
const LOOK = /* glsl */ `
  float sRough = .85, sMetal = 0.; vec3 sGlow = vec3(0.), c; const vec3 NAVY = vec3(.008, .03, .09), LIME = vec3(.15, .46, .03), PALE = vec3(.8, .82, .82);
  if (vPole > .5) { c = vec3(.62, .64, .66); sRough = .35; sMetal = .4; }
  else {
    vec2 q = (vec2(vCloth.x, 1. - vCloth.y) - .5) * vKind.yz, gx = dFdx(q), gy = dFdy(q); float high = min(vKind.z * .66, vKind.y * .52); vec2 k = vec2(0.);
    vec3 a = NAVY, b = LIME, d = PALE; if (vKind.x == 1.) { a = LIME; b = PALE; d = NAVY; } else if (vKind.x == 2.) { a = PALE; b = LIME; d = NAVY; } else if (vKind.x == 3.) { b = PALE; d = LIME; } else if (vKind.x == 4.) { a = PALE; b = vec3(.36, .4, .43); d = NAVY; }
    if (vKind.x < 2.5) { vec4 s = ${part({ ...DIGIT, x: DIGIT.w, w: DIGIT.w * 2 })}; vec2 one = vec2(high * ${(2 * DIGIT.w / DIGIT.high).toFixed(4)} * .86, high * ${(DIGIT.h / DIGIT.high).toFixed(4)}), u = q / one + .5; if (all(greaterThan(u, vec2(0.))) && all(lessThan(u, vec2(1.)))) k = inkAt(s.xy + u * s.zw, gx / one * s.zw, gy / one * s.zw); }
    else if (vKind.x < 4.5) { vec4 s = ${part(WING)}; float w = min(vKind.y * .46, vKind.z * .8); vec2 one = vec2(w, w * ${(WING.h / WING.w).toFixed(4)}), u = vec2(abs(q.x) / one.x, q.y / one.y + .5); if (all(greaterThan(u, vec2(0.))) && all(lessThan(u, vec2(1.)))) k = inkAt(s.xy + u * s.zw, gx / one * s.zw, gy / one * s.zw); }
    else a = LIME;
    c = mix(mix(a, b, k.y), mix(a, d, k.y), k.x); vec2 e = .5 * vKind.yz - abs(q); float hem = min(e.x, e.y), f = length(vec2(length(gx), length(gy))); if (vKind.x < 4.5) c = mix(c, vKind.x == 1. ? NAVY : LIME, 1. - smoothstep(-f, f, hem - vKind.z * .045));
    // Light comes through thin cloth from behind.
    sGlow = c * (uSunColour * .28 + uNight * .5);
  }
  diffuseColor.rgb = c;
`;

// In the folds whole triangles would turn dark and bright: the side comes from the smooth direction, and thin cloth is never quite dark.
const SOFT = 'normal = normalize(vNormal); vec3 see_ = normalize(vViewPosition); normal *= dot(normal, see_) < 0. ? -1. : 1.; normal = normalize(normal + see_ * .55);';

/** gust: 0 to 1, how wildly the fans wave theirs. hoist: how far up its pole the first flag is. */
export function flags(list: Flag[], ink: Ink, small: boolean): { mesh: THREE.Mesh; gust: { value: number }; hoist: { value: number } } {
  const cols = small ? 6 : 10, rows = small ? 3 : 5, pos: number[] = [], pole: number[] = [], index: number[] = [], gust = { value: 0 }, hoist = { value: 1 };
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { pos.push(i / cols, j / rows, 0); pole.push(0); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; index.push(a, a + 1, b + 1, a, b + 1, b); }
  const n = pos.length / 3; for (const y of [0, 1]) for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, z); pole.push(1); }
  for (let i = 0; i < 4; i++) { const a = n + i, b = n + ((i + 1) % 4); index.push(a, b + 4, b, a, a + 4, b + 4); }
  const g = new THREE.InstancedBufferGeometry(), own = (name: string, size: number, f: (q: Flag, i: number) => number[]) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(f)), size));
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); g.setAttribute('pole', new THREE.Float32BufferAttribute(pole, 1)); g.setIndex(index); g.instanceCount = list.length;
  own('spot', 4, (q, i) => [q.x, q.y, q.z, (i * 0.618034) % 1]); own('size', 4, (q) => [q.wide, q.high, q.pole, q.mode === MODE.hang ? 0 : Math.min(0.2, 0.012 + q.pole * 0.008)]); own('kind', 3, (q) => [q.mode, q.cloth, q.turn ?? 0]);
  const m = moving(patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), 'gameflags', [WAVE, MOVE], [`${INK} varying vec2 vCloth; varying vec3 vKind; varying float vPole, vFold;`, LOOK, SOFT], undefined, { uInk: { value: ink.map }, uWas: world.was, uGust: gust, uHoist: hoist, ...back }));
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'flags';
  return { mesh, gust, hoist };
}
