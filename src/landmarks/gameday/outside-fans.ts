import * as THREE from 'three';
import { clamp, hash, smooth } from '../../shared/geo';
import { back, moving } from '../../scene/film/marks';
import { world as shared } from '../../scene/materials';
import { Act, dress, type Dress, type Person } from '../../scene/people';
import { type Doing, KID } from '../../scene/poses';
import { NEARER } from '../../scene/shade';
import { pivot, turnTo, yawTo } from '../../scene/streets';
import { HOLDS, type Me, type Walkers } from '../../scene/walkers';
import { bit, type Item } from '../../scene/wear';
import { NUMBERS } from './outside-air';
import { COLOURS, type Site } from './types';

// The fans on the streets. All of them walk along fixed ways, so a small shader knows where each one is at any moment: far ones
// cost the main thread nothing. Those close by are the scanned people of the city, who take the places of the simple figures.

/** How people move from the station to a gate. lanes: how many go side by side, wide: how far apart. slow: metres before the end where they queue. up: over the footbridge. */
export interface Way { at: [number, number][]; lanes: number; wide: number; slow: number; gate: number; up?: boolean; /** A closed ring on which so many drummers march. */ march?: number; /** How far to the sides the crowd spreads. */ spread?: number }
/** Free places around the stadium: from, to, and how many of a hundred stand there. */
const AREAS: [number, number, number, number, number][] = [[-62, -262, 80, -180, 40], [-60, -176, 60, -132, 22], [-125, -330, -107, 82, 22], [-14, -334, 18, -264, 8], [-100, -346, 100, -339, 8]];
/** What somebody does who stays: 0 waits, 1 talks, 2 takes pictures, 3 drinks, 4 sits, 5 cheers, 6 sells, 7 guards. */
export interface Spot { x: number; z: number; yaw: number; does: number; /** On a step or in a truck. */ up?: number; /** Says in each frame what they do, for those who play a part. */ cue?: () => { doing: Doing; at?: number }; drum?: 'snare' | 'bass' | 'plates'; kid?: boolean }

const WIDE = 320, EACH = 15, PACE = 1.28, GAP = 2.15, RIDER = 76, SEEN = 60, FINE = 62;
/** Shirts, how many wear them, and what is printed on them. The last is for those who came with the visitors. */
const SHIRTS: [colour: number, share: number, number: number][] = [[COLOURS.navy, 0.44, COLOURS.white], [COLOURS.green, 0.2, COLOURS.navy], [COLOURS.grey, 0.1, COLOURS.navy], [COLOURS.white, 0.08, COLOURS.navy], [0x1d2126, 0.09, 0], [0x2f3b46, 0.05, 0], [COLOURS.away.shirt, 0.02, 0], [COLOURS.away.trim, 0.02, 0]];
const HATS = [COLOURS.navy, COLOURS.navy, COLOURS.green, COLOURS.green, COLOURS.grey, 0x20262d], LEGS = [0x1c1e22, 0x2c3a52, 0x3f5270, 0x2a2b2d, 0x33302b, 0x4a4d52], SKIN = [0xd9a98a, 0xc68c68, 0x8d5a3c, 0x5d3a28, 0xe3b89c, 0xb07a55];
const pick = <T,>(l: T[], k: number) => l[Math.min(l.length - 1, Math.floor(k * l.length))];

interface Fan { drum?: 'snare' | 'bass' | 'plates'; shirt: number; print: number; /** Which number: 0 is the 12, the others are in outside-air.ts. */ wears?: number; hat: number; legs: number; skin: number; size: number; flag: boolean; kid: boolean }
const DOES: Doing[][] = [['standL', 'pockets', 'folded', 'standR', 'clasp', 'hip'], ['talk', 'standL', 'pockets'], ['snap', 'snap', 'read'], ['drink', 'drink', 'standR'], ['sitCup', 'sitTalk', 'sit'], ['clap', 'standL'], ['sell', 'sell', 'talk'], ['clasp', 'standL', 'folded']];
/** Which clip takes how much of a hand: a flag is held like an umbrella. */
const HELD = { walk: 'shelter', stand: 'brolly' } as const;

/** A simple figure. Its bones: 0 body, 1 head, 2 and 3 the left arm, 4 and 5 the right, 6 and 7 the left leg, 8 and 9 the right, 10 a flag, 11 the shade on the ground. Colours: 0 shirt, 1 legs, 2 skin, 3 hat, 4 shoes, 5 print, 6 flag, 7 pole, 8 shade, 9 scarf. */
function figure(fine: boolean, speck = false): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], part: number[] = [], index: number[] = [];
  /** Rings one over the other: height, how wide and deep, where the middle is. */
  const limb = (rows: [y: number, a: number, b: number, x?: number, z?: number][], n: number, bone: number, hue: number) => rows.forEach(([y, a, b, x = 0, z = 0], j) => {
    const p = rows[Math.max(0, j - 1)], q = rows[Math.min(rows.length - 1, j + 1)], slope = -(q[1] - p[1]) / ((q[0] - p[0]) || 1e-3);
    for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), l = Math.hypot(1, clamp(slope, -4, 4)); pos.push(x + c * a, y, z + s * b); nor.push(c / l, clamp(slope, -4, 4) / l, s / l); part.push(bone, hue); }
    if (j) for (let i = 0; i < n; i++) { const b0 = pos.length / 3 - n + i, b1 = b0 - i + ((i + 1) % n), a0 = b0 - n, a1 = b1 - n; index.push(a0, b0, a1, a1, b0, b1); }
  });
  const card = (p: number[][], n: number[], bone: number, hue: number) => { const i = pos.length / 3; for (const q of p) { pos.push(...q); nor.push(...n); part.push(bone, hue); } index.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const [T, L] = fine ? [9, 6] : [5, 3], end = () => { card([[-0.5, 0.03, 0.5], [0.5, 0.03, 0.5], [0.5, 0.03, -0.5], [-0.5, 0.03, -0.5]], [0, 1, 0], 11, 8); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 2)); g.setIndex(index); return g; };
  // From the air shoulders, a hat and a shadow are enough.
  if (speck) { limb([[0, 0.12, 0.13], [0.86, 0.17, 0.13]], 3, 0, 1); limb([[0.84, 0.22, 0.16], [1.42, 0.25, 0.16], [1.53, 0.03, 0.03]], 4, 0, 0); limb([[1.5, 0.08, 0.09], [1.74, 0.1, 0.11], [1.82, 0.01, 0.01]], 4, 1, 3); return end(); }
  limb(fine ? [[0.79, 0.2, 0.142], [0.83, 0.212, 0.152], [0.98, 0.186, 0.13], [1.16, 0.178, 0.125], [1.32, 0.2, 0.128, 0, 0.005], [1.43, 0.185, 0.105, 0, 0.01], [1.5, 0.105, 0.08, 0, 0.012], [1.55, 0.06, 0.06, 0, 0]] : [[0.8, 0.205, 0.15], [1.32, 0.2, 0.13], [1.52, 0.08, 0.07]], T, 0, 0);
  limb(fine ? [[1.52, 0.055, 0.058, 0, -0.005], [1.57, 0.066, 0.075, 0, -0.018], [1.64, 0.076, 0.092, 0, -0.012], [1.7, 0.076, 0.094, 0, -0.006]] : [[1.52, 0.06, 0.065, 0, -0.01], [1.7, 0.08, 0.095, 0, -0.008]], fine ? 8 : 5, 1, 2);
  limb(fine ? [[1.665, 0.086, 0.104, 0, 0.004], [1.72, 0.086, 0.103, 0, 0.004], [1.775, 0.06, 0.074, 0, 0.004], [1.79, 0.02, 0.02, 0, 0.004], [1.8, 0.034, 0.034, 0, 0.004], [1.83, 0.034, 0.034, 0, 0.004], [1.845, 0.004, 0.004, 0, 0.004]] : [[1.67, 0.09, 0.107, 0, 0.004], [1.765, 0.07, 0.085, 0, 0.004], [1.8, 0.012, 0.012, 0, 0.004]], fine ? 8 : 5, 1, 3);
  for (const s of [-1, 1]) {
    const a = s < 0 ? 2 : 4, l = s < 0 ? 6 : 8, X = 0.225 * s, H = 0.095 * s;
    limb(fine ? [[1.13, 0.05, 0.053, X * 1.06], [1.28, 0.058, 0.062, X * 1.02], [1.4, 0.06, 0.066, X * 0.93], [1.455, 0.03, 0.04, X * 0.76]] : [[1.13, 0.055, 0.058, X * 1.06], [1.42, 0.062, 0.066, X * 0.92]], L, a, 0);
    limb(fine ? [[0.9, 0.04, 0.04, X * 1.08], [0.97, 0.045, 0.046, X * 1.08], [1.02, 0.047, 0.05, X * 1.07], [1.13, 0.05, 0.053, X * 1.06]] : [[0.9, 0.045, 0.045, X * 1.08], [1.13, 0.054, 0.056, X * 1.06]], L, a + 1, 0);
    limb(fine ? [[0.79, 0.018, 0.026, X * 1.06], [0.84, 0.026, 0.044, X * 1.08], [0.905, 0.024, 0.032, X * 1.08]] : [[0.8, 0.025, 0.035, X * 1.06], [0.91, 0.028, 0.035, X * 1.08]], fine ? 6 : 3, a + 1, 2);
    limb(fine ? [[0.48, 0.062, 0.068, H * 1.03], [0.68, 0.076, 0.084, H], [0.88, 0.084, 0.1, H * 0.95]] : [[0.48, 0.066, 0.072, H * 1.03], [0.88, 0.084, 0.1, H * 0.95]], L, l, 1);
    limb(fine ? [[0.09, 0.05, 0.056, H * 1.08], [0.3, 0.056, 0.064, H * 1.05, 0.006], [0.48, 0.062, 0.068, H * 1.03]] : [[0.07, 0.055, 0.06, H * 1.08], [0.48, 0.064, 0.07, H * 1.03]], L, l + 1, 1);
    limb(fine ? [[0, 0.045, 0.125, H * 1.12, -0.05], [0.045, 0.047, 0.13, H * 1.12, -0.05], [0.09, 0.036, 0.07, H * 1.1, -0.015]] : [[0, 0.046, 0.13, H * 1.12, -0.05], [0.09, 0.036, 0.07, H * 1.1, -0.015]], fine ? 8 : 4, l + 1, 4);
  }
  if (fine) { limb([[1.45, 0.128, 0.118, 0, -0.006], [1.5, 0.122, 0.112, 0, -0.012], [1.548, 0.088, 0.092, 0, -0.012]], 9, 0, 9); for (const [x, y] of [[-0.055, 1.02], [0.035, 1.12]]) card([[x + 0.036, y, -0.142], [x - 0.036, y, -0.142], [x - 0.036, 1.48, -0.122], [x + 0.036, 1.48, -0.122]], [0, 0, -1], 0, 9); }
  limb([[0.95, 0.014, 0.014, 0.17, -0.25], [2.95, 0.011, 0.011, 0.17, -0.25]], 3, 10, 7);
  for (let i = 0; i < 4; i++) card([[0.18 + i * 0.27, 2.25, -0.25], [0.45 + i * 0.27, 2.25, -0.25], [0.45 + i * 0.27, 2.92, -0.25], [0.18 + i * 0.27, 2.92, -0.25]], [0, 0, 1], 10, 6);
  return end();
}

/** way: which row of the table, or -1 minus what they do; the share of the way they have done, or a number of their own; how far to the right; how tall.
 * spot: ways: how much of the way in a second (below 0 for those who come back), how much they dawdle; else x, y, z and yaw. hues: shirt, legs, hat, skin. more: print, flag, how much of a lamp there is at night. */
const HEAD = /* glsl */ `
  attribute vec2 part; attribute vec3 more; attribute vec4 way, spot, hues; uniform sampler2D uWays; uniform float uT, uStep, uJoy; varying vec4 vDye; varying vec3 vBind;
  vec3 hex_(float v) { vec3 c = vec3(floor(v / 65536.), mod(floor(v / 256.), 256.), mod(v, 256.)) / 255.; return c * c * (c * .305 + .682) + c * .0125; }
  void bow_(inout vec3 p, inout vec3 n, vec2 o, float a) { float s = sin(a), c = cos(a); p.yz -= o; p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z) + o; n.yz = vec2(c * n.y - s * n.z, s * n.y + c * n.z); }
  void tip_(inout vec3 p, inout vec3 n, vec2 o, float a) { float s = sin(a), c = cos(a); p.xy -= o; p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + o; n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y); }
  /** Puts a point of the figure where it is now, and says how far it has come. */
  void fan_(inout vec3 p, inout vec3 n, out vec3 gone) {
    int b = int(part.x + .5); bool walks = way.x > -.5; float does = floor(-way.x - .5), seed = way.y, size = way.w, ph = 0., t = uT + seed * 60.; vec3 at = spot.xyz; vec2 d = vec2(sin(spot.w), -cos(spot.w)); gone = vec3(0.);
    if (walks) {
      float w = ${(WIDE - 1).toFixed(1)}, u = fract(way.y + uT * spot.x + spot.y * sin(uT * .23 + way.y * 90.)) * w, i = floor(u), f = u - i; ivec2 q = ivec2(int(i), int(way.x + .5)), one = ivec2(1, 0);
      vec4 a = texelFetch(uWays, q, 0), c = texelFetch(uWays, q + one, 0), z = i > .5 ? texelFetch(uWays, q - one, 0) : a * 2. - c, e = i < w - 1.5 ? texelFetch(uWays, q + one * 2, 0) : c * 2. - a;
      d = normalize(mix(c.xz - z.xz, e.xz - a.xz, f)); at = mix(a.xyz, c.xyz, f) + way.z * vec3(-d.y, 0., d.x); gone = (c.xyz - a.xyz) * w * spot.x * uStep; ph = mix(a.w, c.w, f) / (.76 * size) * sign(spot.x) * 3.1416 + seed * 40.;
      if (spot.z < .5) size *= smoothstep(0., .9, u) * smoothstep(0., .7, w - u); if (spot.x < 0.) d = -d;
    }
    if (b == 10 && more.y < .5 || part.y > 8.5 && fract(seed * 5.3) > .42) { p = vec3(0.); return; }
    if (b == 11) { n = vec3(0., 1., 0.); p = at + vec3(p.x * d.x - p.z * d.y, p.y, p.x * d.y + p.z * d.x) * (walks ? 1. : 1.15) * step(.1, size); return; }
    float s = sin(ph), joy = walks ? 0. : smoothstep(.25, .7, uJoy * 1.4 - fract(seed * 7.)) * step(does, 5.5), hop = 0.;
    if (b >= 6 && b <= 9) { // legs
      float e = b < 8 ? 1. : -1.; if (walks) { if (b == 7 || b == 9) bow_(p, n, vec2(.48, 0.), -.1 - .95 * pow(max(0., cos(ph) * e), 1.4)); bow_(p, n, vec2(.92, 0.), .43 * s * e + .06); }
      else if (does > 3.5 && does < 4.5) { if (b == 7 || b == 9) bow_(p, n, vec2(.48, 0.), -1.45); bow_(p, n, vec2(.92, 0.), 1.5); }
    } else if (b >= 2 && b <= 5) { // arms
      bool left = b < 4, low = b == 3 || b == 5; float e = left ? 1. : -1., x = left ? -.21 : .21, fore = .3, up = 0., out_ = 0.;
      if (walks) { up = -.42 * s * e; fore = .35 + .25 * max(0., -s * e); if (fract(seed * 13.) < .25) { up = .1; fore = .75; } if (spot.z > .5) { up = .3; fore = 1.05 + .16 * sin(uT * 25. + e * 1.6); } }
      else { fore = .35; up = .05; if (does < 1.5 && does > .5 && !left) { fore = 1.4 + .4 * sin(t * 2.7); up = .35 + .2 * sin(t * 1.9); } if (does > 1.5 && does < 2.5) { up = 1.15; fore = .95; } if (does > 2.5 && does < 3.5 && !left) { up = .5; fore = 1.6 + .5 * smoothstep(.5, .9, sin(t * .7)); } if (does > 3.5 && does < 4.5) { up = .5; fore = .8; } if (does > 5.5 && does < 6.5) { up = .5 + .25 * sin(t * 1.3 + e); fore = .7; } if (does > 6.5) { up = .15; fore = 1.1; } }
      if (more.y > .5 && !left) { up = .25; fore = 1.35; }
      float lift = joy * (more.y > .5 && !left ? 0. : 1.); up = mix(up, 2.75 + .3 * sin(t * 9.), lift); fore = mix(fore, .35 + .3 * sin(t * 8. + e), lift); out_ = lift * .25 * e;
      if (low) bow_(p, n, vec2(1.13, 0.), fore); bow_(p, n, vec2(1.42, 0.), up); if (lift > 0.) tip_(p, n, vec2(x, 1.42), -out_);
    } else if (b == 10) { float l = max(0., p.x - .17); p.z += .13 * sin(uT * 7. - l * 5. + seed * 50.) * l; p.y -= .1 * l * l; n = normalize(vec3(-.7 * cos(uT * 7. - l * 5. + seed * 50.) * step(.01, l), 0., 1.)); tip_(p, n, vec2(.17, 1.1), .06 * sin(t * 1.6)); }
    if (walks) p.y -= .035 * s * s; else { if (does > 3.5 && does < 4.5) p.y -= .47; if (b < 6) p.x += .012 * sin(t * .8); hop = joy * .22 * max(0., sin(t * 7.5)); }
    if (b == 1 && !walks) { float a = .5 * sin(t * .37) * sin(t * .23 + 2.); p.xz = vec2(cos(a) * p.x - sin(a) * p.z, sin(a) * p.x + cos(a) * p.z); }
    p.y += hop; p *= size; p = at + vec3(-d.y * p.x - d.x * p.z, p.y, d.x * p.x - d.y * p.z); n = vec3(-d.y * n.x - d.x * n.z, n.y, d.x * n.x - d.y * n.z);
  }`;
const INK = /* glsl */ `
  { int c_ = int(part.y + .5); vBind = position; vDye = vec4(c_ == 0 ? hex_(hues.x) : c_ == 1 ? hex_(hues.y) : c_ == 2 ? hex_(hues.w) : c_ == 3 ? hex_(hues.z) : c_ == 6 ? hex_(more.y) : c_ == 7 ? vec3(.3) : c_ == 8 ? vec3(0.) : vec3(.03), c_ == 0 && part.x < .5 && more.x > .5 ? 10. : c_ == 9 ? 11. : float(c_)); if (c_ == 9) vDye.rgb = hues.x > 7000000. && hues.x < 9000000. || hues.z > 8000000. && hues.z < 8300000. ? vec3(.2, .008, .014) : vec3(.0033, .0168, .0531); vPrint = hex_(more.x); if (c_ == 0 && part.x > .5 && more.x > .5 && position.y > 1.2 && position.y < 1.27) vDye.rgb = vPrint; }`;
const LOOK = /* glsl */ `
  diffuseColor.rgb = vDye.rgb; if (vDye.a > 7.5 && vDye.a < 8.5) { float r = length(vBind.xz) * 2.; diffuseColor.a = .62 * pow(max(0., 1. - r), 1.3); }
  else if (vDye.a > 10.5) diffuseColor.rgb = mix(vDye.rgb, vDye.r > .1 ? vec3(.8) : vec3(.141, .515, .0212), step(.5, fract((abs(vBind.x) > .1 || vBind.y > 1.46 ? atan(vBind.x, vBind.z) * 1.6 : vBind.y * 9.))));
  else if (vDye.a > 9.5) diffuseColor.rgb = mix(diffuseColor.rgb, vPrint, number_(vec2(vBind.z > 0. ? vBind.x : -vBind.x, vBind.y - 1.22))); // on the chest and on the back
  else if (vDye.a > 5.5 && vDye.a < 6.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.85), number_(vec2(gl_FrontFacing ? vBind.x - .71 : .71 - vBind.x, vBind.y - 2.585) * .42));`;

/** The number 12, twenty centimetres high, around the middle. */
const NUMBER = /* glsl */ `float number_(vec2 q) {
  vec2 e = abs(q - vec2(-.062, 0.)); float ink = step(e.x, .016) * step(e.y, .1); q.x -= .034; vec2 a = abs(q);
  return min(1., ink + step(a.x, .05) * step(min(a.y, abs(a.y - .086)), .014) + step(abs(q.x - .036), .015) * step(abs(q.y - .043), .043) + step(abs(q.x + .036), .015) * step(abs(q.y + .043), .043)); }`;
type Uniforms = Record<string, THREE.IUniform>;
function looks(own: Uniforms): [THREE.Material, THREE.Material] {
  const m = moving(new THREE.MeshStandardMaterial({ roughness: 0.88, envMapIntensity: 0.6, alphaToCoverage: true, side: THREE.DoubleSide })), dark = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own, back, { uNight: shared.night });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD} varying vec3 vPrint; varying float vLit;`).replace('#include <beginnormal_vertex>', 'vec3 placed_ = position, objectNormal = normal, moved_; fan_(placed_, objectNormal, moved_);').replace('#include <begin_vertex>', `vec3 transformed = placed_; vLit = more.z * clamp(.35 + position.y * .45, .35, 1.1); ${INK}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vDye; varying vec3 vBind, vPrint; varying float vLit; uniform float uNight;\n' + NUMBER).replace('#include <map_fragment>', LOOK).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .74, .46) * vLit * uNight * .55;');
  };
  dark.onBeforeCompile = (s) => { Object.assign(s.uniforms, own); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', 'vec3 transformed = position, turn_ = vec3(0., 1., 0.), far_; fan_(transformed, turn_, far_); if (part.x > 10.5) transformed = vec3(0., -99., 0.);'); };
  m.customProgramCacheKey = () => 'gameday-fan'; dark.customProgramCacheKey = () => 'gameday-fan-dark'; return [m, dark];
}

/** Whoever is close enough to be a real person right now. */
interface Near { dress: Dress; act: Act; does: Doing; side: number; aside: number; yaw: number; look: number; aim: number; until: number; change: number; x: number; z: number; seen: number }
/** For what is carried by the scanned people, see things in outside.ts. */
export type Hold = (kind: 'back' | 'flag' | 'snare' | 'bass' | 'plates', x: number, y: number, z: number, yaw: number, colour: number, who: object, size: number, pitch?: number, /** Which of the numbers. */ more?: number) => void;

export class Fans {
  readonly group = new THREE.Group(); private data: Float32Array; private all: Fan[] = []; private n = 0;
  private ways: Float32Array; private table: THREE.DataTexture; private long: number[] = []; private time: number[] = []; private track: Float64Array[] = [];
  private batches: { mesh: THREE.Mesh; at: THREE.InstancedBufferAttribute[]; n: number }[] = []; private uniforms: Uniforms;
  /** 0: too far for a face, 1: across the street, 2: a scanned person. */ private lod: Uint8Array; private turn = 0; private found: [number, number][] = []; private people = new Set<number>(); private next: Set<number> | null = null; private near = new Map<number, Near>();
  private noise = 0; /** Where the back of each of the cast is, and how it leans. */ private spine: [number, number][] = []; /** The drummers. */ private band: number[] = [];
  /** Thousands more, whom one only sees from the air. */ private mass: { mesh: THREE.Mesh; spot: THREE.InstancedBufferAttribute; most: number } | null = null;
  constructor(private site: Site, private list: Way[], private spots: Spot[], private lamps: readonly [number, number, number, number][], private hold: Hold) {
    const rows = list.length; this.ways = new Float32Array(WIDE * rows * 4); this.table = new THREE.DataTexture(this.ways, WIDE, rows, THREE.RGBAFormat, THREE.FloatType);
    for (const w of list) this.lay(w);
    this.data = new Float32Array(4000 * EACH); this.lod = new Uint8Array(4000);
    this.uniforms = { uWays: { value: this.table }, uT: { value: 0 }, uStep: { value: 0 }, uJoy: { value: 0 } };
  }
  /** Turns the corners of a way into bends, and says where somebody is after each part of the time. They go slower where they queue. */
  private lay(w: Way) {
    let p = w.at; for (let k = 0; k < 3; k++) p = [p[0], ...p.slice(1).flatMap((b, i): [number, number][] => { const a = p[i]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }), p[p.length - 1]];
    const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const all = s[s.length - 1], fine = Math.ceil(all / 0.5), t = [0], pace = (d: number) => (d < w.gate + w.slow && d > w.gate - 2 ? 0.62 : d < w.gate - 2 ? 1.05 : PACE); // d: metres still to go
    for (let i = 1; i <= fine; i++) t.push(t[i - 1] + all / fine / pace(all - ((i - 0.5) / fine) * all));
    const T = t[fine], out = new Float64Array(WIDE * 3); let j = 1, k = 1;
    for (let i = 0; i < WIDE; i++) {
      const at = (i / (WIDE - 1)) * T; while (j < fine && t[j] < at) j++; const d = ((j - 1 + (at - t[j - 1]) / (t[j] - t[j - 1])) / fine) * all; while (k < p.length - 1 && s[k] < d) k++;
      const f = (d - s[k - 1]) / (s[k] - s[k - 1] || 1); out[i * 3] = p[k - 1][0] + (p[k][0] - p[k - 1][0]) * f; out[i * 3 + 1] = p[k - 1][1] + (p[k][1] - p[k - 1][1]) * f; out[i * 3 + 2] = d;
    }
    this.track.push(out); this.long.push(all); this.time.push(T);
  }
  /** Puts the ways and those who stand on the ground. */
  *settle(): Generator<void> {
    const { site, ways } = this, w = site.world;
    for (const [r, way] of this.list.entries()) {
      for (let i = 0; i < WIDE; i++) { const o = (r * WIDE + i) * 4, x = this.track[r][i * 3], z = this.track[r][i * 3 + 1]; ways[o] = x; ways[o + 1] = way.up && w ? w.floor(site.at.x + x, site.at.z + z, site.at.y + 40).y - site.at.y : site.ground(x, z); ways[o + 2] = z; ways[o + 3] = this.track[r][i * 3 + 2]; if (i % 80 === 79) yield; }
    }
    this.table.needsUpdate = true;
    for (let i = this.n - this.spots.length, k = 0; k < this.spots.length; i++, k++) { const s = this.spots[k]; this.data[i * EACH + 5] = site.ground(s.x, s.z) + (s.up ?? 0); if (k % 60 === 59) yield; }
    if (this.mass) { const { spot } = this.mass, a = spot.array as Float32Array; for (let k = 0; k < a.length / 4; k++) if (a[k * 4 + 2]) { a[k * 4 + 1] = site.ground(a[k * 4], a[k * 4 + 2]); if (k % 60 === 59) yield; } spot.needsUpdate = true; }
  }
  /** Streams of people along all ways and on the streets that are closed, and groups on every free place. */
  private *many(look: THREE.Material): Generator<void> {
    const most = this.site.small ? 1200 : 4200, way = new Float32Array(most * 4), spot = new Float32Array(most * 4), hues = new Float32Array(most * 4), more = new Float32Array(most * 3), ways = this.list.map((w, r) => (w.march ? 0 : this.long[r])), all = ways.reduce((a, b) => a + b, 0), area = AREAS.reduce((a, [, , , , n]) => a + n, 0);
    for (let i = 0; i < most; i++) {
      const h = (k: number) => hash(i, k, 37), f = this.who(i + 9000, -1);
      if (h(1) < 0.55) { let r = 0, v = h(2) * all; while (r < ways.length - 1 && (v -= ways[r]) >= 0) r++; const T = this.time[r]; way.set([r, h(3), (h(4) + h(5) - 1) * (this.list[r].spread ?? 3.2), f.size], i * 4); spot.set([(h(6) < 0.75 ? 1 : -1) / T, 0.35 / this.long[r], 0, 0], i * 4); }
      else { let k = 0, v = h(2) * area; while (k < AREAS.length - 1 && (v -= AREAS[k][4]) >= 0) k++; const [x0, z0, x1, z1] = AREAS[k], g = Math.floor(h(3) * 90), a = h(4) * 6.28, r = 0.5 + 2.4 * h(5) ** 2; way.set([-1, h(6), 0, f.size], i * 4); spot.set([x0 + (x1 - x0) * hash(g, 1, k) + Math.cos(a) * r, 0, z0 + (z1 - z0) * hash(g, 2, k) + Math.sin(a) * r, a - 1.57], i * 4); }
      hues.set([f.shirt, f.legs, f.hat, f.skin], i * 4); if (i % 500 === 499) yield;
    }
    const g = figure(false, true), b = new THREE.InstancedBufferGeometry(); for (const [name, a] of Object.entries(g.attributes)) b.setAttribute(name, a); b.setIndex(g.index); b.instanceCount = 1;
    const s = new THREE.InstancedBufferAttribute(spot, 4); for (const [name, a] of [['way', new THREE.InstancedBufferAttribute(way, 4)], ['spot', s], ['hues', new THREE.InstancedBufferAttribute(hues, 4)], ['more', new THREE.InstancedBufferAttribute(more, 3)]] as const) b.setAttribute(name, a);
    const mesh = new THREE.Mesh(b, look); mesh.frustumCulled = mesh.visible = false; mesh.name = 'Fans from the air'; this.group.add(mesh); this.mass = { mesh, spot: s, most };
  }
  private who(i: number, does: number): Fan {
    const h = (k: number) => hash(i, k, 71); let v = h(1), k = 0; while (k < SHIRTS.length - 1 && (v -= SHIRTS[k][1]) >= 0) k++;
    if (does === 7) return { shirt: 0xd6e82a, print: 0, hat: 0x16191d, legs: 0x15171a, skin: pick(SKIN, h(5)), size: 0.98 + 0.08 * h(6), flag: false, kid: false };
    const kid = does < 0 && h(9) < 0.07, plain = h(10) < 0.22; return { shirt: SHIRTS[k][0], print: plain ? 0 : SHIRTS[k][2], wears: h(11) < 0.58 ? 0 : 1 + Math.floor(h(12) * NUMBERS.length), hat: k > 5 ? COLOURS.away.trim : pick(HATS, h(3)), legs: pick(LEGS, h(4)), skin: pick(SKIN, h(5)), size: kid ? 0.72 : 0.94 + 0.12 * h(6), flag: !kid && does < 0 && h(8) < 0.035, kid };
  }
  /** Who goes where. Friends walk side by side. */
  *fill(): Generator<void> {
    const { data, site } = this; let i = 0;
    const put = (a: number, b: number, c: number, x: number, y: number, z: number, yaw: number, does: number, lit = 0) => {
      const f = this.who(i, does), o = i * EACH; this.all.push(f); data.set([a, b, c, f.size, x, y, z, yaw, f.shirt, f.legs, f.hat, f.skin, f.print, f.flag ? (f.shirt === COLOURS.navy ? COLOURS.green : COLOURS.navy) : 0, lit], o); i++;
    };
    for (const [r, w] of this.list.entries()) {
      if (w.march) { for (let k = 0; k < w.march; k++) { const row = Math.floor(k / w.lanes), l = k % w.lanes; put(r, 0.5 - (row * 1.75) / this.long[r], (l - (w.lanes - 1) / 2) * w.wide, 1 / this.time[r], 0, 1, 0, -1); const f = this.all[i - 1], o = (i - 1) * EACH; Object.assign(f, { drum: row === 1 ? 'bass' : row === 3 && l !== 1 ? 'plates' : 'snare', shirt: COLOURS.navy, print: 0, hat: COLOURS.green, legs: 0x15181c, size: 1, flag: false, kid: false }); data.set([1], o + 3); data.set([f.shirt, f.legs, f.hat], o + 8); data[o + 12] = data[o + 13] = 0; this.band.push(i - 1); } continue; }
      const T = this.time[r], many = Math.floor(T / (site.small ? GAP * 3 : GAP)); let beside: number[] = [];
      for (let l = 0; l < w.lanes; l++) {
        // The outer lane is for the few who come back.
        const home = l === 0 && w.lanes > 3, lane: number[] = [];
        for (let k = 0; k < many; k++) { if (hash(k, l, r) < (home ? 0.7 : 0.13)) { lane.push(-1); continue; } const with_ = !home && beside[k] >= 0 && hash(k, l, r + 9) < 0.42, at = with_ ? beside[k] + 0.05 / many : (k + 0.5 * (l % 2) + 0.42 * hash(k, l, r + 5)) / many; lane.push(with_ ? -1 : at); put(r, at % 1, (l - (w.lanes - 1) / 2) * w.wide, (home ? -1 : 1) / T, 0.35 / this.long[r], 0, 0, -1); }
        beside = lane; yield;
      }
    }
    for (const s of this.spots) { if (i % 32 === 31) yield; put(-1 - s.does, hash(i, 3), 0, s.x, 0, s.z, s.yaw, s.does, s.up ? 1 : Math.min(1, this.lamps.reduce((a, [x, z, r, much]) => a + much * Math.max(0, 1 - ((s.x - x) ** 2 + (s.z - z) ** 2) / (r * r)), 0))); const o = (i - 1) * EACH, f = this.all[i - 1]; if (s.cue) data[o + 3] = f.size = s.kid ? 0.76 : 1; if (s.kid) f.kid = true; if (s.drum) { Object.assign(f, { drum: s.drum, shirt: COLOURS.navy, print: 0, hat: COLOURS.green, size: 1, flag: false }); data[o + 3] = 1; data[o + 8] = f.shirt; data[o + 10] = f.hat; data[o + 12] = data[o + 13] = 0; this.band.push(i - 1); } }
    this.n = i; if (i * EACH > data.length) console.warn('too many fans', i);
    const [look, dark] = looks(this.uniforms); yield* this.many(look); yield* this.settle();
    const max = [i, Math.min(i, 700)];
    for (const [k, fine] of [false, true].entries()) {
      const g = figure(fine) as THREE.InstancedBufferGeometry, b = new THREE.InstancedBufferGeometry(); for (const [name, a] of Object.entries(g.attributes)) b.setAttribute(name, a); b.setIndex(g.index); b.instanceCount = 0;
      const at = ([['way', 4], ['spot', 4], ['hues', 4], ['more', 3]] as [string, number][]).map(([name, size]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max[k] * size), size); a.setUsage(THREE.DynamicDrawUsage); b.setAttribute(name, a); return a; });
      const mesh = new THREE.Mesh(b, look); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'Fans'; this.group.add(mesh); this.batches.push({ mesh, at, n: 0 });
      if (!k) continue;
      // The shadows of those across the street come from the plain shape.
      const s = new THREE.InstancedBufferGeometry(), plain = this.batches[0].mesh.geometry; for (const name of ['position', 'normal', 'part']) s.setAttribute(name, plain.attributes[name]); s.setIndex(plain.index); for (const name of ['way', 'spot', 'hues', 'more']) s.setAttribute(name, b.attributes[name]); s.instanceCount = 0;
      const shade = new THREE.Mesh(s, look); shade.customDepthMaterial = dark; shade.castShadow = true; shade.frustumCulled = false; shade.layers.set(NEARER); this.group.add(shade); this.batches.push({ mesh: shade, at: [], n: 0 }); yield;
    }
    this.table.needsUpdate = true;
  }
  /** Where somebody is at this moment: x, y, z, and which way they go. The same sums as in the shader. */
  private at = { x: 0, y: 0, z: 0, yaw: 0, gone: 0 };
  private find(i: number, t: number) {
    const { data, ways, at } = this, o = i * EACH, r = data[o];
    if (r < 0) { at.x = data[o + 4]; at.y = data[o + 5]; at.z = data[o + 6]; at.yaw = data[o + 7]; at.gone = 0; return at; }
    const b = data[o + 1], v = b + t * data[o + 4] + data[o + 5] * Math.sin(t * 0.23 + b * 90), u = (v - Math.floor(v)) * (WIDE - 1), k = Math.min(WIDE - 2, Math.floor(u)), f = u - k, p = (r * WIDE + k) * 4, q = p + 4, a = k > 0 ? p - 4 : p, c = k < WIDE - 2 ? q + 4 : q;
    let dx = (ways[q] - ways[a]) * (1 - f) + (ways[c] - ways[p]) * f, dz = (ways[q + 2] - ways[a + 2]) * (1 - f) + (ways[c + 2] - ways[p + 2]) * f; const l = Math.hypot(dx, dz) || 1, e = data[o + 2]; dx /= l; dz /= l;
    at.x = ways[p] + (ways[q] - ways[p]) * f - dz * e; at.y = ways[p + 1] + (ways[q + 1] - ways[p + 1]) * f; at.z = ways[p + 2] + (ways[q + 2] - ways[p + 2]) * f + dx * e; at.gone = ways[p + 3] + (ways[q + 3] - ways[p + 3]) * f;
    at.yaw = data[o + 4] < 0 ? Math.atan2(-dx, dz) : Math.atan2(dx, -dz); if ((u < 1 || u > WIDE - 1.8) && !data[o + 6]) at.gone = -1; return at;
  }
  /** Sorts everybody by how far they are, a few hundred with each picture. */
  private sort(t: number, folk: boolean) {
    const { me } = this.site, { lod } = this, from = this.turn, to = Math.min(this.n, from + 260);
    for (let i = from; i < to; i++) { const p = this.find(i, t), d = Math.hypot(p.x - me.x, p.z - me.z, (p.y - me.y) * 1.5); lod[i] = d < FINE ? 1 : 0; if (folk && d < SEEN && p.gone >= 0) this.found.push([i, d * (this.people.has(i) ? 0.85 : 1)]); }
    this.turn = to; if (to < this.n) return;
    this.turn = 0; this.found.sort((a, b) => a[1] - b[1]); this.next = new Set(this.found.slice(0, this.site.small ? 30 : RIDER).map(([i]) => i)); this.found = [];
    for (const i of this.next) this.people.add(i);
  }
  private build() {
    const { data, batches } = this, [far, close, shade] = batches; far.n = close.n = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.people.has(i)) continue; const b = this.lod[i] && close.n < close.at[0].count ? close : far, o = i * EACH, k = b.n++;
      let c = o; for (const a of b.at) { const l = a.array as Float32Array, s = a.itemSize; for (let j = 0; j < s; j++) l[k * s + j] = data[c++]; }
    }
    for (const b of [far, close]) { (b.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = b.n; b.mesh.visible = b.n > 0; for (const a of b.at) { a.clearUpdateRanges(); a.addUpdateRange(0, b.n * a.itemSize); a.needsUpdate = true; } }
    (shade.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = close.n; shade.mesh.visible = close.n > 0;
  }
  /** Whether the scanned people are there and lately drawn. */ private drawn = -9;
  update(dt: number) {
    const { game } = this.site, u = this.uniforms, home = game.mood > 0.25 ? clamp((game.thrill - 0.55) * 2.6, 0, 1) : 0;
    this.noise += (home - this.noise) * Math.min(1, dt * (home > this.noise ? 3 : 0.5)); u.uT.value = game.t; u.uStep.value = dt; u.uJoy.value = this.noise;
    if (this.next) { this.people = this.next; this.next = null; for (const i of this.near.keys()) if (!this.people.has(i)) { const g = this.near.get(i)!; if (game.t - g.seen > 20) this.near.delete(i); } this.build(); }
    this.sort(game.t, game.t - this.drawn < 0.3);
    if (this.mass) { const { mesh, most } = this.mass, k = smooth(26, 75, this.site.me.y); mesh.visible = k > 0.02; if (mesh.visible) (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.ceil(most * k); }
    if (this.site.me.away < 420) for (const i of this.band) { const p = this.find(i, game.t), g = this.near.get(i), real = g && game.t - g.seen < 0.05 && this.people.has(i); this.hold(this.all[i].drum!, real ? g.x : p.x, p.y, real ? g.z : p.z, real ? g.yaw : p.yaw, 0, this.all[i], 1); }
  }
  /** The scanned people, drawn with all others of the city. */
  show(dt: number, walkers: Walkers, me: Me) {
    const { site, data } = this, { cast } = walkers.crowd; if (!cast.length || site.me.away > 520) return; const t = site.game.t; this.drawn = t; if (!this.spine.length) this.spine = cast.map(spine);
    dt = Math.min(dt, 0.1); const mx = me.x - site.at.x, mz = me.z - site.at.z, night = shared.night.value > 0.5, ahead = Math.sin(me.yaw), over = -Math.cos(me.yaw), pace = 1.9 + 0.12 * me.v;
    for (const i of this.people) {
      const f = this.all[i], p = this.find(i, t), walks = data[i * EACH] >= 0, does = walks ? -1 : -1 - data[i * EACH]; if (p.gone < 0) continue;
      let g = this.near.get(i); if (!g) this.near.set(i, (g = this.meet(i, f, cast, walkers.chill, does, p.yaw, p.x, p.z)));
      // They go around the rider: whoever comes from behind or from ahead takes the side on which they already are.
      const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = p.x - mx, rz = p.z - mz, along = rx * fx + rz * fz, off = rz * fx - rx * fz, room = 0.62 + 0.72 * Math.abs(ahead * fz - over * fx), front = 0.62 + 0.75 * Math.abs(ahead * fx + over * fz), high = Math.abs(p.y + site.at.y - me.y) > 2.4;
      const k = walks && !high ? 1 - smooth(front, front + 2.2 + 0.4 * me.v, Math.abs(along)) : 0; if (k <= 0 || !g.side) g.side = off < 0 ? -1 : 1; const want = k > 0 && off * g.side < room ? (g.side * room - off) * k : 0, step = clamp(want - g.aside, -pace * dt, pace * dt); g.aside += step;
      const x = p.x - fz * g.aside, z = p.z + fx * g.aside, away = Math.hypot(x - mx, z - mz), moved = g.seen > t - 0.3 ? Math.min(0.25, Math.hypot(x - g.x, z - g.z)) : 0; g.x = x; g.z = z; g.seen = t;
      const cue = walks ? undefined : f.drum ? DRUMS : this.spots[i - this.n + this.spots.length].cue?.(), joy = !walks && does < 6 && this.noise > 0.3 + 0.5 * hash(i, 33); let doing: Doing;
      if (walks) { const [by] = pivot(g.yaw, p.yaw + clamp(step / (dt || 1) / 1.6, -0.6, 0.6), dt); g.yaw += by; doing = f.flag ? HELD.walk : g.does; }
      else { g.yaw = p.yaw; if ((g.change -= dt) < 0) { g.change = 5 + 12 * Math.random(); g.does = f.flag ? HELD.stand : pick(DOES[does], Math.random()); } doing = cue?.doing ?? (joy && does !== 4 ? 'clap' : g.does); }
      g.act.to(doing, cue?.at); if (cue?.at !== undefined) g.act.t = cue.at; g.act.step(dt, moved / cast[g.dress.who].stride / g.dress.size);
      if ((g.until -= dt) < 0) { g.until = 1.2 + 4 * Math.random(); const you = -turnTo(g.yaw, yawTo(mx - x, mz - z)), k2 = Math.random(); g.aim = away < 9 && Math.abs(you) < 1.5 && k2 < 0.4 ? clamp(you, -1.1, 1.1) : (k2 - 0.5) * (walks ? 0.9 : 1.6); }
      g.look += clamp((g.aim - g.look) * 4, -2.2, 2.2) * dt;
      walkers.crowd.put(g.dress, g.act, site.at.x + x, site.at.y + p.y, site.at.z + z, g.yaw, Math.hypot(away, me.y - site.at.y - p.y), g.look, f.flag ? 0 : HOLDS[doing] ?? 0, 0, 0, undefined, night && !walks ? data[i * EACH + 14] : 0);
      if (away < 6 && !high) site.solid(x, z, 0.22);
      if (away < 32 && f.print && does < 4 && !(g.dress.kit & NUMBERLESS)) { const [b, lean] = this.spine[g.dress.who], q = (b + 0.012) * g.dress.size; this.hold('back', x - Math.sin(g.yaw) * q, p.y + 1.27 * g.dress.size, z + Math.cos(g.yaw) * q, g.yaw, f.print, g, g.dress.size, lean, f.wears); }
      if (f.flag) this.hold('flag', x, p.y, z, g.yaw, data[i * EACH + 13], g, g.dress.size);
    }
  }
  /** Dresses a real person like the figure whose place they take. */
  private meet(i: number, f: Fan, cast: Person[], chill: number, does: number, yaw: number, x: number, z: number): Near {
    const h = (k: number) => hash(i, k, 13); let who = Math.floor(h(1) * cast.length); for (let k = 0; k < cast.length && f.kid && !cast[who].young; k++) who = (who + 1) % cast.length;
    // Nobody meets a twin.
    const t = this.site.game.t, twin = () => { for (const g of this.near.values()) if (g.dress.who === who && t - g.seen < 1 && Math.hypot(g.x - x, g.z - z) < 15) return true; return false; }; if (!f.kid) for (let k = 0; k < cast.length && (twin() || cast[who].young); k++) who = (who + 1) % cast.length;
    const has: Item[] = []; if (h(2) < 0.55) has.push('scarf'); if (!cast[who].wild && h(3) < 0.8) has.push(h(4) < 0.62 ? 'beanie' : 'cap'); if (does === 6) has.push('apron');
    const d = dress(h(5), cast[who], who, Math.min(chill, 0.3), false, has); new THREE.Color(f.shirt).toArray(d.ink, 0); d.ink[3] = (f.print ? (h(6) < 0.25 ? 3 : 0) : h(6) < 0.5 ? 2 : 3) * 2 + 1; d.ink[8] = f.hat; d.ink[9] = does === 6 ? COLOURS.navy : h(7) < 0.5 ? COLOURS.navy : 0x2a2d31; if (f.print || does === 6) d.kit &= ~(bit('pack') | bit('collar')); if (does === 4 || does === 6 || f.kid) d.kit &= ~(bit('pack') | bit('purse'));
    if (does === 7) { d.kit = bit('cap'); d.ink[3] = 5; } if (f.kid) { d.size = KID; d.head = 0.26; } if (f.drum) { d.kit = bit('cap'); d.ink[3] = 5; d.size = 1; } if (this.spots[i - this.n + this.spots.length]?.cue && !f.kid) d.size = 1; const way = f.flag ? 'shelter' : pick<Doing>(['walk', 'walk', 'walk', 'stroll', 'sip', 'walk', 'text'], h(8));
    return { dress: d, act: new Act(h(9)), does: f.drum ? 'push' : does < 0 ? way : pick(DOES[does], h(10)), side: 0, aside: 0, yaw, look: 0, aim: 0, until: h(11) * 3, change: 3 + 9 * h(12), x: 0, z: 0, seen: -9 };
  }
  close() { this.table.dispose(); }
}
const DRUMS: { doing: Doing; at?: number } = { doing: 'push' };
const NUMBERLESS = bit('pack') | bit('apron') | bit('hood');
/** How far behind the middle somebody's back is at the height of a number, and how much it leans. */
function spine(p: Person): [number, number] {
  const a = p.shapes[0].g.attributes, pos = a.position.array, wear = a.wear?.array; let low = 0, high = 0;
  for (let i = 0; i < pos.length / 3; i++) { if ((wear && (wear[i] >= 48 || (wear[i] >> 2) & 3)) || Math.abs(pos[i * 3]) > 0.06) continue; const y = pos[i * 3 + 1], z = pos[i * 3 + 2]; if (Math.abs(y - 1.19) < 0.035) low = Math.max(low, z); else if (Math.abs(y - 1.35) < 0.035) high = Math.max(high, z); }
  return [(low + high) / 2, Math.atan2(high - low, 0.16)];
}
