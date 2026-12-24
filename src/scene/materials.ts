import * as THREE from 'three';
import { cover, PLOTS } from './cover';
import { mats } from './textures';

// Every surface is a scanned material (scene/textures.ts) that a shader tints, wears down and varies from place to place.
// Windows, doors and shop fronts are not models: the shader follows your line of sight into the wall.

/** Shared by all shaders, changed once a frame. */
export const world = {
  time: { value: 0 },
  night: { value: 0 },
  wet: { value: 0 },
  /** Towards the sun, and the colours of the sky, for reflections in glass. */
  sun: { value: new THREE.Vector3(0, 1, 0) },
  sunColour: { value: new THREE.Color() },
  top: { value: new THREE.Color() },
  low: { value: new THREE.Color() },
  /** 1 where pavements are laid with slabs and roofs with tiles, 0 for poured concrete and shingles. */
  old: { value: 0 },
  /** The colour of the setts on old squares. */
  stone: { value: new THREE.Color() },
  /** How many fallen leaves lie around, 0 to 1. */
  fall: { value: 0 },
};

// Air: things fade into the colour of the horizon with distance.
THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  float airFade = 1.0 - exp( - vFogDepth * fogDensity );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, airFade );
#endif`;

export const NOISE = /* glsl */ `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03+17.; a *= .5; } return s; }
`;

const SKIN = /* glsl */ `
uniform sampler2DArray uMatC, uMatN; uniform vec3 uMean[15]; uniform vec3 uSun, uSunColour, uTop, uLow; uniform float uOld, uFall; uniform sampler2DArray uPlots; uniform vec4 uPlot[${PLOTS}];
/** One material at a point: its colour as it is, its colour compared with its mean, its slope and its roughness. */
struct Skin { vec3 raw; vec3 rel; vec2 n; float r; };
Skin skinOf(int l, vec2 m, float size) {
  vec3 uv = vec3(m.x / size, -m.y / size, float(l)); vec4 b = texture(uMatN, uv); Skin s;
  s.raw = texture(uMatC, uv).rgb; s.rel = s.raw / uMean[l]; s.n = b.xy * 2. - 1.; s.r = b.z; return s;
}
/** The same without visible repeats: two copies, shifted by chance, that fade into each other. */
Skin skinFree(int l, vec2 m, float size) {
  vec2 uv = vec2(m.x, -m.y) / size, dx = dFdx(uv), dy = dFdy(uv); float k = vnoise(uv * .55 + 7.) * 9., i = floor(k), f = smoothstep(.25, .75, fract(k));
  vec3 a = vec3(uv + sin(vec2(3., 7.) * i), float(l)), b = vec3(uv + sin(vec2(3., 7.) * (i + 1.)), float(l));
  vec4 n = mix(textureGrad(uMatN, a, dx, dy), textureGrad(uMatN, b, dx, dy), f); Skin s;
  s.raw = mix(textureGrad(uMatC, a, dx, dy).rgb, textureGrad(uMatC, b, dx, dy).rgb, f); s.rel = s.raw / uMean[l]; s.n = n.xy * 2. - 1.; s.r = n.z; return s;
}
/** The directions in which a picture runs over a surface, for bumps on anything that has picture coordinates. */
mat3 frameOf(vec3 p, vec3 n, vec2 uv) {
  vec3 a = dFdx(p), b = dFdy(p), c = cross(b, n), d = cross(n, a); vec2 s = dFdx(uv), t = dFdy(uv); vec3 T = c * s.x + d * t.x, B = c * s.y + d * t.y;
  float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); return mat3(T * k, B * k, n);
}
float grey(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
/** What a window mirrors: sky above, the other side of the street below. up: how high over the street it is. From the upper floors one looks over the roofs opposite at the haze of the horizon and, below that, at the sunlit city. */
vec3 mirrored(vec3 r, float where, float up) {
  float high = r.y / (length(r.xz) + 1e-3), a = atan(r.x, r.z) * 5. + where, roof = .3 + .5 * h21(vec2(floor(a), 3.)) - max(up - 4., 0.) / 30., over = smoothstep(8., 45., up);
  vec3 sky = mix(uLow, uTop, 1. - pow(1. - clamp(r.y, 0., 1.), 3.)); sky = mix(sky, uLow * 1.1 + uSunColour * .12, smoothstep(.45, .75, fbm(r.xz / (abs(r.y) + .25) * 1.6)) * .6);
  vec3 city = mix(vec3(.19, .18, .17), vec3(.08, .09, .085), vnoise(vec2(a * 3., high * 9.))) * (uLow * .7 + uSunColour * .5); sky = mix(sky, mix(uLow * .55, city, smoothstep(-.05, -.7, high)), smoothstep(.03, -.12, high));
  vec3 house = mix(vec3(.2, .13, .09), vec3(.27, .25, .21), h21(vec2(floor(a), 8.))) * (uLow + .15) * .7;
  vec2 w = abs(fract(vec2(a * 4., high * 11.)) - .5); house *= 1. - .38 * smoothstep(.3, .2, w.x) * smoothstep(.36, .26, w.y); house = mix(house, city, over);
  return mix(house, sky, smoothstep(roof - .03 - over * .1, roof + .03 + over * .1, high)) + uSunColour * pow(max(dot(r, uSun), 0.), 900.) * 14.;
}
vec3 mirrored(vec3 r, float where) { return mirrored(r, where, 40.); }
/** What curved lacquer mirrors: the same street, but nothing in it has a sharp edge, and below the horizon lies the road. */
vec3 street_(vec3 r) {
  float flat_ = length(r.xz) + 1e-3, high = r.y / flat_; vec2 d = r.xz / flat_;
  float roof = .2 + .5 * vnoise(d * 2.1 + 9.) + .16 * vnoise(d * 6.7 + 3.), clouds = smoothstep(.42, .8, fbm(r.xz / (abs(r.y) + .3) * 1.3));
  vec3 sky = mix(mix(uLow, uTop, 1. - pow(1. - clamp(r.y, 0., 1.), 3.)), uLow * 1.1 + uSunColour * .12, clouds * .55);
  vec3 front = mix(vec3(.17, .14, .11), vec3(.27, .25, .21), vnoise(d * 3.4 + 21.)) * (uLow + .15) * (.6 + .3 * vnoise(d * 11. + 5.)), road = vec3(.13, .13, .135) * (uLow + uSunColour * .25 + .1);
  vec3 all = mix(front, sky, smoothstep(roof - .16, roof + .2, high));
  return mix(road, all, smoothstep(-.12, .07, high)) + uSunColour * pow(max(dot(r, uSun), 0.), 900.) * 14.;
}
`;

const shared = () => ({ uTime: world.time, uNight: world.night, uWet: world.wet, uSun: world.sun, uSunColour: world.sunColour, uTop: world.top, uLow: world.low, uOld: world.old, uStone: world.stone, uFall: world.fall, ...mats, ...cover });

export function patch(m: THREE.MeshStandardMaterial, key: string, vertex: [string, string], fragment: [string, string, string], last = (s: string) => s, own: Record<string, THREE.IUniform> = {}) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared(), own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vertex[0]}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex[1]}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime, uNight, uWet;\n${NOISE}\n${SKIN}\n${fragment[0]}`)
      .replace('#include <color_fragment>', fragment[1])
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', fragment[2])
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += sGlow;');
    s.fragmentShader = last(s.fragmentShader);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

/** Fallen leaves, blown together in heaps. */
const LEAVES = /* glsl */ `
vec4 fallen(vec2 at, float more) {
  float heap = smoothstep(.52, .85, vnoise(at * .31 + 3.) * .65 + vnoise(at * 1.9 + 8.) * .35), many = (.012 + .3 * heap + more) * uFall; vec4 o = vec4(0.);
  for (int l = 0; l < 2; l++) {
    vec2 p = (l == 0 ? at : at.yx * vec2(1.04, .97) + 5.3) * 5.2, i = floor(p); float r = h21(i + float(l) * 37.); if (r > many) continue;
    float a = h21(i + 7.) * 6.283, s = sin(a), k = cos(a), size = .26 + .16 * h21(i + 21.); vec2 q = fract(p) - .5 - (vec2(h21(i + 3.), h21(i + 5.)) - .5) * .3; q = vec2(q.x * k + q.y * s, q.y * k - q.x * s) / size;
    float edge = abs(q.y) - .5 * (1. - q.x * q.x) * (1. - .25 * q.x); if (edge > 0. || abs(q.x) > 1.) continue;
    float h = h21(i + 11.); vec3 c = h < .5 ? vec3(.52, .33, .05) : h < .75 ? vec3(.36, .15, .035) : vec3(.42, .36, .07); c *= .7 + .5 * h21(i + 13.) - .3 * smoothstep(.08, .0, abs(q.y)) + .25 * q.y; o = vec4(c, 1.);
  }
  return o;
}`;
const PLOT = /* glsl */ `
/** How surely the ground is paved here and how light it is, from the aerial photo. x is -1 where nothing is known. z is above 0 where there is no photo: then x is a guess, and y says whether the quarter is an old one. */
vec3 photo_(vec2 at, float layer, vec2 dx, vec2 dy) {
  if (layer < .5) return vec3(-1.);
  int i = int(layer - .5); vec2 u = (at - uPlot[i].xy) * uPlot[i].z; if (any(lessThan(u, vec2(-1e-3))) || any(greaterThan(u, vec2(1.001)))) return vec3(-1.);
  return vec3(textureGrad(uPlots, vec3(u, float(i)), dx * uPlot[i].z, dy * uPlot[i].z).rg, uPlot[i].w);
}`;
const STONES = /* glsl */ `
/** Stones laid in rows: how light the place is (x) and which way it leans (yz). one: length and width of a stone. dx and dy: how far p moves to the next pixel.
 * Joints this fine would flicker, so every pixel takes four looks along its longer side, and what is smaller than that turns into the mean. */
vec3 rows_(vec2 p, vec2 one, float bond, vec2 dx, vec2 dy) {
  vec2 far_ = dot(dx, dx) > dot(dy, dy) ? dx : dy, thin = dot(dx, dx) > dot(dy, dy) ? dy : dx, wide = (abs(far_) * .3 + abs(thin)) / one, seen = 1. - smoothstep(vec2(.22), vec2(.75), wide); vec3 sum = vec3(0.);
  for (int k = 0; k < 4; k++) {
    vec2 q = (p + far_ * (float(k) - 1.5) * .25) / one; float row = floor(q.y); q.x += row * bond + .3 * h21(vec2(row, 3.)); vec2 i = floor(q), f = fract(q) - .5, e = (.5 - abs(f)) * one, gap = 1. - smoothstep(vec2(.003), vec2(.011) + wide * one * .6, e);
    sum += vec3((1. - .62 * max(gap.x * seen.x, gap.y * seen.y)) * (1. + (h21(i + 11.) - .5) * .44 * min(seen.x, seen.y)), sign(f) * smoothstep(vec2(.22), vec2(.5), abs(f)) * seen);
  }
  sum *= .25; sum.x *= 1. - .16 * (1. - min(seen.x, seen.y)); return sum;
}
/** Setts across the street, or in arcs as on old squares; and bricks where the colour is that of bricks. */
vec3 setts_(vec2 p, bool arcs, vec3 c, vec2 dx, vec2 dy) {
  if (c.r > c.g * 1.5) return rows_(p.yx, vec2(.21, .1), .5, dx.yx, dy.yx);
  if (!arcs) return rows_(p.yx, vec2(.19, .145), .5, dx.yx, dy.yx);
  float x = (fract(p.x / 1.36) - .5) * 1.36, up = .9 * (1. - sqrt(max(.05, 1. - x * x))); return rows_(vec2(x + floor(p.x / 1.36) * 7.7, p.y - up * 1.25), vec2(.1), .5, dx, dy);
}`;
const SURFACE = /* glsl */ `
  float sRough = .95, sMetal = 0.; vec3 sGlow = vec3(0.);
  float kind = floor(vTint.a * 255. / 16. + .5), dist = length(vViewPosition);
  vec3 c = pow(vTint.rgb, vec3(2.2)); vec2 slope = vec2(0.); vec2 at = vSpot.xz;
  float big = vnoise(at * .09), fine = 1. - smoothstep(12., 45., dist), upright = step(abs(normalize(vNormal * mat3(viewMatrix)).y), .5);
  vec2 pp = fwidth(vGrid), atX = dFdx(at), atY = dFdy(at); bool close_ = dist < 170.; Skin s; s.rel = vec3(1.); s.n = vec2(0.); s.r = .85;
  if (kind > 14.5 && kind < 15.5) { // a rail in the street: worn steel with a groove beside it, sealed with tar. Far away the three are one dark line
    float o = abs(vGrid.y) - .72, near_ = 1. - smoothstep(.012, .05, pp.y), e = .004 + pp.y * .5, steel = 1. - smoothstep(.026 - e, .026 + e, abs(o)), groove = smoothstep(-.062 - e, -.062 + e, o) * (1. - step(-.024, o));
    c = mix(vec3(.075), mix(mix(vec3(.05, .05, .049), vec3(.008), groove), vec3(.3, .3, .31) * (.8 + .4 * vnoise(vec2(vGrid.x * .7, 2.))), steel), near_); sMetal = .85 * steel * near_; sRough = mix(.85, mix(.36, .24, uWet), steel * near_);
  } else if (kind > 12.5 && kind < 15.5) { // setts and bricks
    vec3 t = setts_(kind > 13.5 ? at : vGrid, kind > 13.5, c, kind > 13.5 ? atX : dFdx(vGrid), kind > 13.5 ? atY : dFdy(vGrid)); if (close_) s = skinFree(3, at, 1.7);
    c *= mix(vec3(1.), s.rel, .55) * t.x * (.74 + .34 * big + .2 * vnoise(at * .8)); slope = t.yz * .55 + s.n * .4; sRough = mix(.8 - .16 * smoothstep(.9, 1.15, t.x), .3, uWet); c *= mix(1., .55, uWet);
  } else if (kind > 11.5 && kind < 12.5) { // quay walls: blocks of stone in courses, or poured concrete, dark and wet at the foot
    vec2 b = vec2(vGrid.x, vSpot.y); if (close_) s = skinOf(3, b, 2.4);
    if (uOld > .5) { float row = floor(b.y / .46), x = b.x + .55 * mod(row, 2.) + .3 * h21(vec2(row, 1.)), one = floor(x / 1.1); vec2 e = vec2(.5 - abs(fract(x / 1.1) - .5), .5 - abs(fract(b.y / .46) - .5)) * vec2(1.1, .46); c *= .8 + .34 * h21(vec2(one, row)); c *= 1. - .55 * fine * (1. - smoothstep(.006, .022, min(e.x, e.y))); }
    else c *= 1. - .3 * fine * (1. - smoothstep(.01, .03, (.5 - abs(fract(b.x / 6.) - .5)) * 6.));
    c *= mix(vec3(1.), s.rel, .8) * (.72 + .4 * vnoise(b * vec2(1.7, .3)) + .1 * vnoise(b * 6.)); sRough = mix(.9, .5, uWet); c *= mix(1., .7, uWet);
  } else if (kind > 9.5) { // kerbstones of granite, one after the other
    float one = floor(vGrid.x / 1.15), j = (.5 - abs(fract(vGrid.x / 1.15) - .5)) * 1.15; if (close_) s = skinFree(3, upright > .5 ? vec2(vGrid.x, vSpot.y) : at, 1.7);
    c *= mix(vec3(1.), s.rel, .85) * (.78 + .3 * h21(vec2(one, 4.))) * (1. - .6 * fine * (1. - smoothstep(.004, .012, j))); if (upright > .5) c *= .6 + .4 * smoothstep(.0, .14, vGrid.y); c *= 1. - .3 * fine * smoothstep(.6, .9, vnoise(at * 7.));
    slope = s.n * .8; sRough = mix(.85, .4, uWet); c *= mix(1., .62, uWet);
  } else if (kind < .5) { // asphalt: worn in the wheel tracks, patched, cracked and stained
    if (close_) {
      s = skinFree(0, at, 2.6); float old = smoothstep(.5, .66, vnoise(at * .07 + 31.));
      if (old > .01) { Skin q = skinFree(1, at, 3.4); s.rel = mix(s.rel, q.rel, old); s.n = mix(s.n, q.n, old); s.r = mix(s.r, q.r, old); }
    }
    c *= mix(vec3(1.), pow(s.rel, vec3(1.35)), .95) * (.8 + .32 * big + .1 * vnoise(at * .6)) * vec3(1.05, 1., .93);
    vec2 slab = vec2(floor(vGrid.x / 7.), floor(vGrid.y / 2.6)); float mend = step(.93, h21(slab)); vec2 e = min(fract(vGrid / vec2(7., 2.6)), 1. - fract(vGrid / vec2(7., 2.6))) * vec2(7., 2.6);
    c *= 1. - mend * (.2 + .35 * fine * (1. - smoothstep(.015, .04, min(e.x, e.y))));
    float track = abs(fract(vGrid.y / 3.4) - .5); c *= 1. - .09 * smoothstep(.12, .2, track) * (1. - smoothstep(.28, .36, track));
    float oil = smoothstep(.735, .8, vnoise(at * .55 + 5.)) * smoothstep(.45, .7, vnoise(at * 2.3)); c *= 1. - .5 * oil;
    slope = s.n * .9; sRough = mix(clamp(s.r + .12, .6, 1.), .55, oil * .6);
    float pool = smoothstep(.52, .64, vnoise(at * .23 + 40.) * .75 + vnoise(at * 1.1) * .25) * uWet; // rain gathers in the low spots
    sRough = mix(sRough, mix(.38, .035, pool), uWet); slope *= 1. - .95 * pool; c *= mix(1., mix(.55, .3, pool), uWet);
    if (pool > .3 && uWet > .9) { vec2 d = fract(at * 3.) - .5; float o = h21(floor(at * 3.)), t = fract(uTime * 1.3 + o * 7.), ring = length(d) - t * .45; slope += normalize(d + 1e-3) * sin(ring * 70.) * exp(-ring * ring * 900.) * (1. - t) * .5 * fine; }
  } else if (kind < 1.5) { // pavement: poured concrete in big squares, or slabs
    if (uOld > .5) { if (close_) s = skinOf(2, vGrid, 2.4); c *= s.rel * (.84 + .3 * big); }
    else {
      if (close_) s = skinFree(3, at, 2.2);
      vec2 g = (.5 - abs(fract(vGrid / 1.5) - .5)) * 1.5; float d = min(g.x, g.y), one = h21(floor(vGrid / 1.5)), seen = 1. - smoothstep(12., 45., dist);
      c *= mix(vec3(1.), s.rel, .3) * (.9 + .07 * one + .1 * big); c *= 1. - .55 * seen * (1. - smoothstep(.006, .014 + pp.x, d)) - .1 * seen * (1. - smoothstep(.01, .1, d));
      s.n *= .28; s.n += (g.x < g.y ? vec2(sign(fract(vGrid.x / 1.5) - .5), 0.) : vec2(0., sign(fract(vGrid.y / 1.5) - .5))) * .35 * seen * (1. - smoothstep(.01, .03, d));
      float gum = smoothstep(.86, .9, vnoise(at * 9.) * .8 + .2 * vnoise(at * 31.)); c *= 1. - .16 * gum * fine;
    }
    slope = s.n * .8; sRough = clamp(s.r + .1, .5, 1.); sRough = mix(sRough, .42, uWet); c *= mix(1., .62, uWet);
  } else if (kind > 8.5 && photo_(at, vGrid.y, atX, atY).z > .5) { // open ground as far as it can be guessed: old stones, slabs, worn concrete or lawn
    vec3 cv = photo_(at, vGrid.y, atX, atY); float soft = clamp((length(atX) + length(atY)) * .2, .02, .3), pv = smoothstep(.5 - soft, .5 + soft, cv.x + (vnoise(at * 1.7) - .5) * .1 * fine); vec3 grass = c;
    if (pv < .99) {
      if (close_) s = skinFree(9, at, 2.3);
      grass *= mix(vec3(1.), vec3(grey(s.rel)) * mix(vec3(1.), s.rel / max(grey(s.rel), .05), .45), .95) * (.62 + .55 * fbm(at * .55) + .22 * big); grass = mix(grass, grass * vec3(1.25, 1.1, .6), smoothstep(.55, .8, vnoise(at * .06 + 9.)) * .5); slope = s.n * 1.1; sRough = 1.;
    }
    if (pv > .01) {
      vec3 hard; vec2 n; float r = .86;
      if (cv.y > .5) { vec3 t = setts_(at, true, uStone, atX, atY); if (close_) s = skinFree(3, at, 1.7); hard = uStone * mix(vec3(1.), s.rel, .55) * t.x * (.74 + .34 * big + .2 * vnoise(at * .8)); n = t.yz * .55 + s.n * .4; r = .75; }
      else if (cv.z > 1.5) { if (close_) s = skinOf(2, at, 2.4); hard = vec3(.31, .298, .272) * s.rel * (.72 + .3 * big + .26 * fbm(at * .33)); n = s.n * .8; }
      else { if (close_) s = skinFree(3, at, 3.); vec2 g = (.5 - abs(fract(at / 3.2) - .5)) * 3.2; hard = vec3(.3, .29, .265) * mix(vec3(1.), s.rel, .7) * (.72 + .5 * fbm(at * .5)) * (1. - .4 * fine * (1. - smoothstep(.01, .03, min(g.x, g.y)))); n = s.n * .7; }
      c = mix(grass, hard * mix(1., .62, uWet), pv); slope = mix(slope, n, pv); sRough = mix(sRough, mix(r, .42, uWet), pv);
    } else c = grass;
    c *= 1. - .35 * fine * (1. - smoothstep(0., .5, abs(pv - .5)));
  } else if (kind > 8.5 && photo_(at, vGrid.y, atX, atY).x > -.5) { // open ground as the aerial photo has it: asphalt, concrete, lawn or dry grass
    vec3 cv = photo_(at, vGrid.y, atX, atY); float soft = clamp((length(atX) + length(atY)) * .2, .02, .3), pv = smoothstep(.5 - soft, .5 + soft, cv.x + (vnoise(at * 1.7) - .5) * .1 * fine), tar = 1. - smoothstep(.62, .76, cv.y + (vnoise(at * .3) - .5) * .06); vec3 grass = c;
    if (pv < .99) {
      if (close_) s = skinFree(9, at, 2.3); float a = fbm(at * .55), dry = smoothstep(.45, .95, cv.y);
      grass = mix(vec3(.15, .235, .06), vec3(.33, .27, .13), dry) * mix(vec3(1.), vec3(grey(s.rel)) * mix(vec3(1.), s.rel / max(grey(s.rel), .05), .45), .95) * (.62 + .55 * a + .22 * big); slope = s.n * 1.1; sRough = 1.;
    }
    if (pv > .01) {
      Skin q = s; if (close_) { if (tar > .5) q = skinFree(0, at, 2.6); else q = skinFree(3, at, 3.); } vec2 g = (.5 - abs(fract(at / 4.5) - .5)) * 4.5; float joint = (1. - smoothstep(.01, .03, min(g.x, g.y))) * fine * (1. - tar);
      float oil = smoothstep(.735, .8, vnoise(at * .55 + 5.)) * smoothstep(.45, .7, vnoise(at * 2.3)) * tar, seam = smoothstep(.49, .505, vnoise(at * .35 + 60.)) * (1. - smoothstep(.505, .52, vnoise(at * .35 + 60.))) * fine * tar;
      vec3 hard = mix(vec3(.3, .29, .27) * clamp(cv.y * 1.25, .8, 1.3), vec3(.1, .099, .096) * clamp(cv.y * 2., .7, 1.35), tar) * mix(vec3(1.), pow(q.rel, vec3(1.25)), .85) * (.78 + .36 * fbm(at * .4)) * (1. - .4 * joint) * (1. - .45 * oil) * (1. - .3 * seam);
      c = mix(grass, hard * mix(1., .62, uWet), pv); slope = mix(slope, q.n * .85, pv); sRough = mix(sRough, mix(.92, .45, uWet) - .3 * oil, pv);
    } else c = grass;
    c *= 1. - .35 * fine * (1. - smoothstep(0., .5, abs(pv - .5)));
  } else if (kind > 8.5 && vGrid.x + (vnoise(at * .22) - .5) * .2 > .5) { // the same from far away
    if (close_) s = skinFree(3, at, 3.); vec2 g = (.5 - abs(fract(at / 3.2) - .5)) * 3.2; float joint = (1. - smoothstep(.01, .03, min(g.x, g.y))) * fine;
    c = mix(vec3(.29, .28, .26), vec3(.35, .337, .305), uOld) * mix(vec3(1.), s.rel, .7) * (.72 + .5 * fbm(at * .5)) * (1. - .4 * joint); slope = s.n * .7; sRough = mix(.92, .42, uWet); c *= mix(1., .65, uWet);
  } else if (kind < 2.5 || kind > 8.5) { // grass
    float a = fbm(at * .55); if (close_) s = skinFree(9, at, 2.3);
    c *= mix(vec3(1.), vec3(grey(s.rel)) * mix(vec3(1.), s.rel / max(grey(s.rel), .05), .45), .95) * (.62 + .55 * a + .22 * big); c = mix(c, c * vec3(1.25, 1.1, .6), smoothstep(.55, .8, vnoise(at * .06 + 9.)) * .5);
    slope = s.n * 1.1; sRough = 1.;
  } else if (kind < 3.5 || kind > 7.5) { // earth and sand
    if (close_) s = skinFree(10, at, 2.4); c *= mix(vec3(1.), s.rel, kind > 7.5 ? .3 : .85) * (.8 + .4 * fbm(at * 1.3)); slope = s.n * (kind > 7.5 ? .35 : .9); sRough = 1.;
  } else if (kind < 4.5) { // paint, worn off where the asphalt stands up
    if (close_) s = skinFree(0, at, 2.6);
    float worn = smoothstep(.6, .82, vnoise(at * 5.) * .5 + vnoise(at * 1.1) * .45 + (grey(s.rel) - 1.) * .25); c = mix(c * (.8 + .2 * grey(s.rel)), vec3(.1), worn * .65); slope = s.n * .5; sRough = mix(.62, .3, uWet);
  } else if (kind < 5.5) { // flat roofs
    if (close_) s = skinFree(3, vGrid, 3.); c *= mix(vec3(1.), s.rel, .6) * (.78 + .36 * fbm(at * .4)); slope = s.n * .6;
  } else if (kind < 6.5) { // pitched roofs: clay, slate-grey tiles or shingles
    float red = step(c.g * 1.7, c.r), k = uOld * (1. + red);
    if (close_) s = skinOf(k > 1.5 ? 12 : k > .5 ? 11 : 14, vGrid, k > 1.5 ? 2.6 : 2.2);
    c = mix(c * grey(s.rel), c * s.rel, k > .5 ? .55 : .1) * (.82 + .32 * big); slope = s.n; sRough = mix(.86, .4, uWet); c *= mix(1., .7, uWet);
  } else { // plain: kerbs, concrete, bridges
    if (close_) s = skinFree(3, upright > .5 ? vec2(vGrid.x, vSpot.y) : at, 2.4); c *= mix(vec3(1.), s.rel, .75) * (.84 + .28 * vnoise(at * .5)); slope = s.n * .8; sRough = mix(.9, .45, uWet); c *= mix(1., .68, uWet);
  }
  // Where the land is too steep for soil the rock shows: layer upon layer, with dark streaks where the rain runs down. In town people hold it with walls of stone, and plant what is left between them.
  float flat_ = abs(normalize(vNormal * mat3(viewMatrix)).y), soil = float(kind > 8.5 && kind < 9.5 || kind > 1.5 && kind < 3.5), wild = kind > 15.5 ? 1. : soil * smoothstep(.83, .7, flat_ + (vnoise(at * .06) - .5) * .12), town_ = kind > 8.5 && kind < 9.5 ? smoothstep(.35, .6, vGrid.x) * smoothstep(.95, .92, flat_) : 0.;
  if (wild + town_ > .01) {
    vec3 n = normalize(vNormal * mat3(viewMatrix)); vec2 out_ = normalize(n.xz + 1e-4);
    if (wild > .01) {
      // Fade between projections of the rock itself. Blending the coordinates would stretch it around bends.
      float top = smoothstep(.65, .94, flat_), side = smoothstep(-.45, .45, abs(n.x) - abs(n.z));
      vec3 rock = vec3(0.); vec2 tilt = vec2(0.);
      for (int j = 0; j < 3; j++) {
        float weight = j == 0 ? top : (1. - top) * (j == 1 ? side : 1. - side);
        if (weight < .001) continue;
        vec2 b = j == 0 ? at : vec2(j == 1 ? at.y : at.x, vSpot.y);
        Skin q; q.rel = vec3(1.); q.n = vec2(0.); if (close_) q = skinOf(3, b, 5.);
        float layer = vnoise(vec2(b.x * .012, b.y * .16 + vnoise(b * .02) * 2.)), thin = vnoise(vec2(b.x * .05, b.y * .9)), wetted = smoothstep(.5, .85, vnoise(vec2(b.x * .4, b.y * .02)) * .65 + vnoise(vec2(b.x * 1.3, b.y * .05 + 7.)) * .35), moss = smoothstep(.55, .75, vnoise(at * .11 + 50.)) * smoothstep(.6, .8, flat_);
        vec3 r = mix(vec3(.2, .175, .15), vec3(.4, .355, .3), layer * .7 + .3 * fbm(b * .13)) * (.8 + .35 * thin) * mix(vec3(1.), q.rel, .7) * (1. - .5 * wetted * smoothstep(.95, .7, flat_));
        rock += weight * mix(r, vec3(.1, .13, .045), moss * .8);
        tilt += weight * (q.n * .8 + (j == 0 ? vec2(0.) : out_ * (thin - .45) * 1.1));
      }
      c = mix(c, rock, wild); slope = mix(slope, tilt, wild); sRough = mix(sRough, .9, wild);
    }
    if (town_ > .01) {
      vec2 b = vec2(abs(n.x) > abs(n.z) ? at.y : at.x, vSpot.y); Skin q; q.rel = vec3(1.); if (close_) q = skinOf(3, b, 5.);
      float up = (b.y + vnoise(at * .02) * 5.) / 3.4, i = floor(up), f = fract(up), high = mix(.5, .88, smoothstep(.92, .6, flat_)), e = fwidth(up), wall_ = smoothstep(0., .02 + e, f) * (1. - smoothstep(high - e, high + .01, f)), seen = 1. - smoothstep(.25, .7, e);
      float row = floor(f * 9.), x = b.x / .8 + .5 * mod(row, 2.) + h21(vec2(row, i)) * .4; vec2 j = vec2(.5 - abs(fract(x) - .5), .5 - abs(fract(f * 9.) - .5)) * vec2(.8, .38);
      vec3 stone = mix(vec3(.23, .215, .19), vec3(.36, .335, .3), h21(vec2(floor(x), row + i * 9.))) * mix(vec3(1.), q.rel, .7) * (1. - .5 * fine * (1. - smoothstep(.008, .03, min(j.x, j.y)))) * (.72 + .28 * smoothstep(0., .5, f)) * (1. - .3 * smoothstep(.55, .8, vnoise(vec2(b.x * .7, b.y * .1))));
      vec3 bush = mix(vec3(.045, .07, .022), vec3(.13, .19, .06), vnoise(at * 1.4) * .6 + vnoise(at * 5.) * .4); float lip = seen * smoothstep(high - .05, high - .03, f) * wall_;
      vec3 t = mix(bush, mix(stone, vec3(.4, .38, .34), lip), mix(high, wall_, seen)); c = mix(c, t, town_); slope = mix(slope, mix(-out_ * .5, out_ * .9, wall_) * seen, town_); sRough = mix(sRough, .92, town_);
    }
  }
  if (upright < .5 && wild + town_ < .3 && dist < 45. && (kind < 1.5 || kind > 8.5 || kind > 2.5 && kind < 3.5)) { vec4 l = fallen(at, kind > 2.5 && kind < 3.5 ? .16 : 0.); l.a *= 1. - smoothstep(25., 45., dist); c = mix(c, l.rgb, l.a); sRough = mix(sRough, mix(.75, .35, uWet), l.a); }
  slope *= 1. - smoothstep(60., 170., dist);
  diffuseColor.rgb = c;
`;
/** Wrought iron: upright bars between two rails, with a ring in every third gap. What lies between is cut away. */
const RAILING = /* glsl */ `
  if (kind > 10.5 && kind < 11.5) {
    vec2 g = vGrid, e = fwidth(g) * .7 + 1e-4; float bar_ = abs(fract(g.x / .12) - .5) * .12, rail = min(min(abs(g.y - .95), abs(g.y - .06)), abs(g.y - .78)), ring = abs(length(vec2((fract(g.x / .36) - .5) * .36, g.y - .42)) - .12);
    float far_ = smoothstep(.03, .09, e.x), cover = max(max(1. - smoothstep(.007 - e.x, .007 + e.x, bar_), 1. - smoothstep(.013 - e.y, .013 + e.y, rail)), 1. - smoothstep(.007 - e.x, .007 + e.x, ring));
    diffuseColor = vec4(vec3(.012, .013, .014), mix(cover, .3, far_)); sRough = .5; slope = vec2(0.);
  }
`;
const TILT = 'if (upright < .5) normal = normalize(normal + (viewMatrix * vec4(slope.x, 0., slope.y, 0.)).xyz);';

/** Ground, streets, pavements, paint and roofs. The kind of surface is in the colour's fourth byte. */
export function surface(step: number, side: THREE.Side = THREE.FrontSide) {
  const iron = side === THREE.DoubleSide, m = new THREE.MeshStandardMaterial({ side, envMapIntensity: 0.4, alphaToCoverage: iron });
  // Layers that lie on top of each other are told apart by a small push toward the eye.
  if (step) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -step * 0.4, polygonOffsetUnits: -step * 6 });
  return patch(m, iron ? 'surface+iron' : 'surface', [
    'attribute vec4 tint; attribute vec2 grid; varying vec4 vTint; varying vec2 vGrid; varying vec3 vSpot;',
    'vTint = tint; vGrid = grid; vSpot = (modelMatrix * vec4(position, 1.)).xyz;',
  ], ['varying vec4 vTint; varying vec2 vGrid; varying vec3 vSpot; uniform vec3 uStone;\n' + LEAVES + PLOT + STONES, SURFACE + (iron ? RAILING : ''), TILT]);
}

/** Colours of awnings, shop fronts and doors; what stands in a room; what a pane of glass shows. */
const FRONT_PARTS = /* glsl */ `
vec3 awning(float r) { return r < .2 ? vec3(.02,.07,.05) : r < .4 ? vec3(.03,.045,.09) : r < .55 ? vec3(.2,.03,.02) : r < .7 ? vec3(.035,.035,.04) : r < .82 ? vec3(.42,.24,.04) : r < .92 ? vec3(.3,.28,.24) : vec3(.05,.13,.16); }
/** The room behind a window: the line of sight d meets a wall, the floor or the ceiling of a box. */
vec3 room(vec2 q, vec2 size, vec3 d, float deep, float r) {
  vec2 e = vec2(abs(d.x) < 1e-3 ? 1e-3 : d.x, abs(d.y) < 1e-3 ? 1e-3 : d.y), t2 = (step(0., e) * size - q) / e; float tb = deep / max(-d.z, .05), t = min(tb, min(t2.x, t2.y));
  vec3 p = vec3(q, 0.) + d * t; float a = fract(r * 7.3), b = fract(r * 13.1);
  vec3 wall = mix(mix(vec3(.66, .6, .5), vec3(.42, .5, .52), a), vec3(.6, .42, .34), step(.8, b)), c = wall;
  if (t == t2.y) c = e.y > 0. ? vec3(.8, .78, .74) : vec3(.27, .17, .1) * (.8 + .4 * step(.5, fract(p.x * 4.))); else if (t < tb) c *= .75;
  if (t == tb) { // pictures
    vec2 w = p.xy;
    { vec2 m = abs(w - vec2(size.x * (.3 + .4 * a), size.y * .56)); c = mix(c, vec3(b, fract(b * 5.), fract(b * 9.)) * .5, step(m.x, .32) * step(m.y, .24)); c = mix(c, vec3(.12, .08, .06), step(w.y, .75) * step(.35, b)); }
  }
  return c * (.35 + .65 * exp(-t * .28)) * mix(1.15, .8, clamp(-p.z / deep, 0., 1.));
}
// Shops. Everything is measured in metres: x along the shop, y up from its floor. s: how soft edges have to be at this distance.
float slab_(vec2 p, vec2 r, float s) { vec2 a = abs(p) - r; return 1. - smoothstep(-s, s, max(a.x, a.y)); }
float oval_(vec2 p, vec2 r, float s) { return 1. - smoothstep(-s, s, (length(p / r) - 1.) * min(r.x, r.y)); }
vec3 dye_(float k) { vec3 v = .5 + .5 * cos(6.283 * (k + vec3(0., .33, .67))); v = mix(vec3(dot(v, vec3(.33))), v, .52); return v * v * .72 + .04; }
/** What people wear: mostly black, navy, denim, cream and grey. */
vec3 cloth_(float k) { return k < .16 ? vec3(.022) : k < .3 ? vec3(.03, .045, .1) : k < .43 ? vec3(.12, .2, .32) : k < .55 ? vec3(.68, .62, .5) : k < .65 ? vec3(.26, .26, .27) : k < .74 ? vec3(.44, .31, .19) : k < .82 ? vec3(.13, .15, .07) : k < .89 ? vec3(.27, .03, .05) : k < .95 ? vec3(.78) : vec3(.46, .15, .05); }
/** Shelves full of things, a few of each kind side by side. */
vec3 goods_(vec2 p, float r, float s) {
  vec2 g = vec2(p.x / .13, p.y / .37), c = floor(g), f = fract(g); float same = h21(vec2(floor(g.x / 5.) + r * 31., c.y)), one = h21(c + r * 9.);
  vec3 hue = dye_(same) * (.7 + .5 * one); float on = step(.1, f.y) * step(f.y, .55 + .35 * same) * step(.07, f.x);
  return mix(mix(vec3(.05), hue, on) + vec3(.34, .32, .28) * step(f.y, .08), hue * .62 + .03, smoothstep(.035, .1, s));
}
#define PUT(colour, much) o = mix(o, vec4(colour, 1.), much)
void sits_(inout vec4 o, vec2 p, float k, float s) {
  PUT(cloth_(k) * .8, oval_(p - vec2(0., .84), vec2(.2, .33), s)); PUT(mix(vec3(.5, .33, .24), vec3(.16, .09, .06), step(.6, fract(k * 5.))), oval_(p - vec2(.015, 1.27), vec2(.088, .12), s)); PUT(mix(vec3(.03, .02, .015), vec3(.24, .14, .07), step(.55, fract(k * 9.))), oval_(p - vec2(-.02, 1.33), vec2(.1, .095), s));
}
/** One row of things that stand in a shop, with their outline. row 0 is right behind the glass. */
vec4 stands_(float kind, vec2 p, float row, float r, float s) {
  vec4 o = vec4(0.); float w = kind < 1.5 ? 1.7 : kind < 2.5 ? 2.5 : kind < 3.5 ? 1.35 : 2.2, u = p.x / w + row * .37 + r, i = floor(u), x = (fract(u) - .5) * w, k = h21(vec2(i + row * 17., r * 60.)), k2 = fract(k * 7.7), k3 = fract(k * 23.);
  if (kind < 1.5) {
    vec3 wood = mix(vec3(.3, .16, .08), vec3(.045), step(.6, fract(r * 5.)));
    PUT(vec3(.02), slab_(vec2(x, p.y - 2.75), vec2(.008, .45), s)); PUT(mix(vec3(5., 3., 1.4), vec3(.04), step(2.34, p.y)), oval_(vec2(x, p.y - 2.3), vec2(.17, .13), s));
    if (k > .42) sits_(o, vec2(x + .53, p.y), k2, s); if (k2 > .5) sits_(o, vec2(.53 - x, p.y), k3, s);
    float ax = abs(x); PUT(wood, slab_(vec2(ax - .56, p.y - .45), vec2(.2, .025), s)); PUT(wood, slab_(vec2(ax - .76, p.y - .66), vec2(.022, .25), s)); PUT(wood, slab_(vec2(abs(ax - .56) - .18, p.y - .22), vec2(.016, .22), s));
    PUT(wood * 1.7, slab_(vec2(x, p.y - .74), vec2(.36, .022), s)); PUT(vec3(.03), slab_(vec2(x, p.y - .37), vec2(.028, .36), s)); PUT(vec3(.7, .68, .62), slab_(vec2(x - .12 + .2 * k3, p.y - .8), vec2(.035, .045), s));
  } else if (kind < 2.5) {
    float h = row < .5 ? .55 + .5 * k : 1.35 + .3 * k; if (row > .5 || k2 > .25) PUT(goods_(vec2(p.x, p.y), r + i * .13 + row * .5, s), slab_(vec2(x, p.y - h * .5), vec2(row < .5 ? .85 : .95, h * .5), s));
    if (row < .5 && k3 > .6) PUT(mix(vec3(.75, .72, .64), dye_(k) * 1.3, step(.5, k2)), slab_(vec2(x, p.y - 1.75), vec2(.36, .24), s));
  } else if (kind < 3.5) {
    if (row < .5) { if (k > .2) { // figures in the window
      vec3 top = cloth_(k2), low_ = k3 < .5 ? vec3(.05, .07, .13) : cloth_(fract(k3 * 7.)); PUT(vec3(.72, .7, .66), slab_(vec2(x, p.y - .12), vec2(.46, .12), s));
      PUT(low_, slab_(vec2(abs(x) - .085, p.y - .62), vec2(.066, .44), s)); if (k3 > .55) PUT(top * .8, slab_(vec2(x / (.75 + .6 * (1.15 - p.y)), p.y - .9), vec2(.2, .25), s));
      PUT(top, slab_(vec2(abs(x) - .225 - .04 * (1.5 - p.y), p.y - 1.28), vec2(.042, .29), s)); PUT(top, slab_(vec2(x / (.8 + .35 * abs(p.y - 1.2)), p.y - 1.29), vec2(.2, .28), s)); PUT(vec3(.66, .6, .54), slab_(vec2(x, p.y - 1.61), vec2(.045, .06), s)); PUT(vec3(.7, .64, .57), oval_(vec2(x, p.y - 1.76), vec2(.085, .125), s));
    } } else { float c = floor(p.x / .07), m = slab_(vec2(x, p.y - 1.2), vec2(.56, .3 + .12 * h21(vec2(c, r * 7.))), s); PUT(cloth_(h21(vec2(floor(c / 3.), r * 40.))) * (.6 + .5 * h21(vec2(c, 3.))), m); PUT(vec3(.5), slab_(vec2(x, p.y - 1.66), vec2(.6, .014), s)); PUT(vec3(.4), slab_(vec2(abs(x) - .59, p.y - .83), vec2(.014, .83), s)); }
  } else if (row < .5) {
    if (k > .45) { PUT(mix(vec3(.55, .5, .43), vec3(.07), step(.5, k2)), slab_(vec2(x, p.y - .24), vec2(.17, .24), s)); float leaf = vnoise(vec2(x * 13., p.y * 9.) + k * 40.); PUT(vec3(.05, .13, .035) * (.6 + leaf), oval_(vec2(x, p.y - .95), vec2(.36, .52) * (.65 + .55 * leaf), s)); }
    else PUT(mix(dye_(k3), vec3(.8), step(.18, abs(p.y - 1.62))), slab_(vec2(x, p.y - 1.55), vec2(.32, .45), s));
  } else {
    if (k > .3) sits_(o, vec2(x + .1, p.y - .06), k3, s); PUT(mix(vec3(.5, .46, .4), vec3(.3, .18, .1), step(.5, r)), slab_(vec2(x, p.y - .5), vec2(.8, .5), s)); PUT(vec3(.02), slab_(vec2(x - .36, p.y - 1.2), vec2(.24, .15), s));
  }
  return o;
}
/** What the shop with this number on the wall sells. If the map doesn't say, anything. */
float wares_(float all, float unit, float r) {
  float k = 0.; if (unit < 5.5 && unit > -.5) { for (int i = 0; i < 6; i++) { if (float(i) > unit - .5) break; all = floor(all / 5. + .001); } k = floor(mod(all + .01, 5.)); }
  return k > .5 ? k : r < .34 ? 1. : r < .62 ? 2. : r < .84 ? 3. : 4.;
}
/** What one sees through a shop window. kind: 1 tables, 2 goods, 3 clothes, 4 a counter. */
vec3 store_(vec2 q, vec2 size, vec3 d, float kind, float r, float s) {
  const float deep = 6.5; float a = fract(r * 7.3), dz = max(-d.z, .05);
  vec2 e = vec2(abs(d.x) < 1e-3 ? 1e-3 : d.x, abs(d.y) < 1e-3 ? 1e-3 : d.y), t2 = (step(0., e) * size - q) / e; float tb = deep / dz, t = min(tb, min(t2.x, t2.y));
  vec3 p = vec3(q, 0.) + d * t, wall = kind < 1.5 ? (a < .35 ? vec3(.36, .17, .11) : a < .6 ? vec3(.08, .14, .12) : vec3(.66, .56, .42)) : kind < 2.5 ? vec3(.62, .6, .54) : kind < 3.5 ? vec3(.74, .71, .66) : vec3(.6, .63, .62), c = wall;
  if (t == t2.y) {
    if (e.y > 0.) { c = kind < 1.5 ? vec3(.2, .17, .14) : vec3(.72, .7, .66); vec2 g = abs(fract(p.xz / (kind > 1.5 && kind < 2.5 ? vec2(2.6, 1.6) : vec2(1.5, 1.5))) - .5); c += (kind > 1.5 && kind < 2.5 ? step(g.x, .3) * step(g.y, .045) * 3.2 : step(length(g), .06) * 4.) * vec3(1., .92, .78); }
    else c = kind > 1.5 && kind < 2.5 ? vec3(.42, .41, .38) * (.88 + .12 * step(.03, min(fract(p.x / .6), fract(p.z / .6)))) : vec3(.3, .18, .1) * (.8 + .4 * h21(vec2(floor(p.x * 7.), floor(p.z * .7 + floor(p.x * 7.) * .37))));
  } else {
    vec2 w = t == tb ? p.xy : vec2(-p.z + 3., p.y); if (t < tb) c *= .8;
    if (kind < 1.5) { if (a < .35) c *= .8 + .3 * step(.12, fract(w.y / .075)) * step(.06, fract(w.x / .22 + .5 * floor(mod(w.y / .075, 2.)))); if (t == tb) { c = mix(c, goods_(vec2(w.x * 1.4, w.y), r, s) * vec3(1., .8, .55), step(abs(w.y - 1.75), .37) * step(abs(w.x / size.x - .5), .3)); c = mix(c, vec3(.03), step(abs(w.y - 2.45), .24) * step(abs(w.x / size.x - .5), .3)); c = mix(c, vec3(.2, .11, .06), step(w.y, 1.08)); } else c = mix(c, dye_(fract(r * 3.)) * .6, step(abs(w.y - 1.7), .3) * step(abs(fract(w.x / 1.9) - .5), .16)); }
    else if (kind < 2.5) c = mix(c, goods_(w, r, s), step(w.y, 2.2));
    else if (kind < 3.5) { float n = step(abs(fract(w.x / 1.5) - .5), .38) * step(abs(w.y - 1.4), .85); c = mix(c, mix(vec3(.95, .85, .68), goods_(w * vec2(.55, 1.), r, s), step(fract(w.y / .37), .5) * step(.3, h21(floor(w / vec2(.65, .37))))), n); }
    else c = mix(c, mix(vec3(.75), dye_(a), step(abs(fract(w.x / 2.4) - .5), .12)), step(abs(fract(w.x / 2.4) - .5), .17) * step(abs(w.y - 1.6), .42));
  }
  c *= .4 + .6 * exp(-t * .2);
  for (int i = 1; i >= 0; i--) {
    float to = (i == 1 ? 3.1 : .8) / dz; vec2 at = q + d.xy * to; if (to > t) continue;
    vec4 o = stands_(kind, at, float(i), r, s); c = c * (1. - o.a) + o.rgb * (i == 1 ? .8 : 1.25);
  }
  return c;
}`;

const FRONT = /* glsl */ `
  float sRough = .88, sMetal = 0.; vec3 sGlow = vec3(0.);
  float code = floor(vTint.a * 255. + .5), style = floor(code / 16.), look = code - style * 16., bay = vInfo.x, fh = vInfo.y, seed = fract(vInfo.z), shop = min(floor(vInfo.z), 1.), floors = mod(vInfo.w, 256.), doorBay = floor(vInfo.w / 256.) - 1.;
  vec3 tone = pow(vTint.rgb, vec3(2.2)), wall = tone;
  vec2 cell = floor(vGrid), f = fract(vGrid), pw = fwidth(vGrid), size = vec2(bay, fh);
  float dist = length(vViewPosition), r1 = h21(cell + seed * 91.), r2 = h21(cell * 1.7 + seed * 37. + 5.);
  float seen = 1. - smoothstep(.35, 1.1, max(pw.x, pw.y)), closeUp = 1. - smoothstep(16., 60., dist);
  float height = vGrid.y * fh, ground = step(height, fh) * step(0., height); vec2 at = vec2(vGrid.x * bay, height);
  // The wall's own axes: along it, up, and out of it.
  vec3 N = normalize(vWallN), V = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz); if (dot(N, V) < 0.) N = -N;
  vec3 T = normalize(vec3(-vWallN.z, 0., vWallN.x)); vec3 see = vec3(dot(V, T), V.y, max(dot(V, N), .06)), sun = vec3(dot(uSun, T), uSun.y, dot(uSun, N));
  vec3 bump = vec3(0., 0., 1.);
  vec2 lo = vec2(0.), hi = vec2(0.); float arch = 1., bars = 0., frame = .0, deep = .14, door = 0.; vec3 trim = mix(vec3(.75), tone, .3), base = vec3(1.);
  bool near_ = dist < 150.; float skinK = 1. - smoothstep(90., 150., dist);
  float brown = step(tone.b * 1.6, tone.r) * step(tone.g * 1.35, tone.r);
  // The details of a front, written down by skinOf in worker/buildings.ts. slats: 1 coloured shutters, 2 pale, 3 dark. bare: no mouldings and plain windows. slim: thin frames of metal.
  float slats = 0., bare = 0., slim = 0., mottled = 0., arches = 0., panels = 0., kind = floor(look / 4. + .01), few = look - kind * 4.;
  int what = 0; // 1 brick, 2 plaster, 3 stone, 4 boards, 5 shingles, 6 metal sheets, 7 panels, 8 tiles
  if (style > 11.5 || style < .5) { slim = mod(few, 2.); panels = step(1.5, few); slats = kind; } else if (style < 1.5) { slats = mod(few, 2.) * 3.; mottled = step(1.5, few); arches = kind; }
  else if (style < 2.5) { bare = step(2.5, few); slats = few * (1. - bare); } else if (style > 9.5 && style < 10.5) mottled = step(1.5, few); else if (style > 10.5) slim = min(few, 1.);
  if (style > 11.5) { what = style < 12.5 ? 5 : style < 13.5 ? 1 : 2; style = 0.; } else if (style < .5) what = 4;
  else if (style > 8.5) what = style < 9.5 ? (brown > .5 ? 1 : 3) : style < 10.5 ? 1 : slim > .5 ? (few > 1.5 || fract(seed * 29.) < .55 ? 8 : 2) : 7; else if (style > 7.5) what = 2;
  else if (style < 1.5) what = 1; else if (style < 2.5) what = kind > 2.5 ? 4 : kind > 1.5 || (kind < .5 && fract(seed * 17.3) > .62) ? 3 : 2; else if (style > 4.5 && style < 5.5) what = 6; else if (style > 5.5) what = brown > .5 ? 1 : style < 6.5 ? 3 : 2; else what = 2;
  if (what == 1) {
    // Bricks of one house come out of one kiln: nearly the same colour. Only a few old lofts are patched together from whatever was at hand.
    float p = fract(seed * 29.); Skin s; if (near_) { int l = p < .4 ? 4 : p < .62 ? 5 : 6; s = skinOf(l, at, (l == 4 ? 1.25 : l == 5 ? 1.4 : 1.02) * (arches > 2.5 ? 2.3 : 1.)); float k = mottled > .5 ? .9 : l == 4 ? .34 : .4; s.rel = mix(vec3(1.), s.rel, k); s.raw = mix(uMean[l], s.raw, k); } else { s.raw = uMean[4]; s.rel = vec3(1.); s.n = vec2(0.); s.r = .9; }
    vec3 dyed = tone * s.rel; wall = mix(dyed, style > .5 || brown > .5 ? mix(s.raw, dyed, .74) : tone * grey(s.rel), .7); wall = mix(wall, vec3(grey(wall)), .1) * .84; bump.xy = s.n * 1.15 * skinK; sRough = clamp(s.r + .1, .55, 1.); wall *= .93 + .14 * vnoise(at * vec2(.5, .8) + seed * 70.);
    if (arches > 2.5) { // hollow blocks between posts and floors of concrete, some of it rendered
      float post = max(step(abs(fract(vGrid.x / 2.) - .5) * 2. * bay, .13), step(1. - .24 / fh, f.y)), grey_ = max(post, step(.62, h21(vec2(floor(vGrid.x / 2. + .5), cell.y) + seed * 30.))); vec3 pour = vec3(.36, .35, .33) * (.8 + .35 * vnoise(at * 1.7 + seed * 9.));
      wall = mix(wall, pour, grey_ * mix(.6, 1., seen)); bump.xy *= 1. - grey_;
    }
  } else if (what == 2 || what == 3) {
    Skin s; if (near_) { if (what == 3) { s = skinOf(7, at, 2.6); s.rel = mix(vec3(1.), s.rel, .5); s.n *= .45; } else s = skinFree(8, at, 2.2); } else { s.rel = vec3(1.); s.n = vec2(0.); s.r = .9; }
    wall *= mix(vec3(1.), s.rel, .9) * (what == 3 ? 1. : .9 + .2 * vnoise(at * vec2(1.6, .25) + seed * 60.)); wall = mix(wall, vec3(grey(wall)) * 1.06, (what == 3 ? .1 : .34) * vnoise(at * .23 + seed * 80.)); bump.xy = s.n * skinK; sRough = clamp(s.r, .6, 1.);
  } else if (what == 4 && panels > .5) { // siding of large panels
    vec2 g = at / vec2(3.03, .455), i = floor(g); g.x += .5 * mod(i.y, 2.); float j = min(.5 - abs(fract(g.y) - .5), (.5 - abs(fract(g.x) - .5)) * 6.6) * .455, thin = pw.y * fh; wall *= (.98 + .03 * h21(vec2(floor(g.x), i.y) + seed * 9.)) * (.9 + .16 * vnoise(at * vec2(7., 34.) + seed * 9.)) * (1. - .34 * closeUp * min(1., .006 / (thin + .001)) * (1. - smoothstep(.003, .006 + thin, j))); sRough = .6;
  } else if (what == 4) { // boards, each leaning out a little over the one below
    float b = height / .15, e = fract(b); wall *= .93 + .1 * h21(vec2(floor(b), floor(at.x / 3.7 + h21(vec2(floor(b), 2.)) * 5.) + seed * 9.)); float thin = max(pw.y * fh / .15, .001), plain_ = 1. - smoothstep(.3, .8, thin), off_ = abs(fract(e + .445) - .5); wall *= 1. - .55 * closeUp * clamp((.055 + .5 * thin - off_) / thin, 0., min(1., .11 / thin)) * plain_ - .05 * (1. - plain_ * closeUp); bump.y = -.16 * closeUp * plain_; sRough = .72;
  } else if (what == 5) { Skin s; if (near_) s = skinOf(14, at, 1.5); else { s.rel = vec3(1.); s.n = vec2(0.); } wall *= mix(1., grey(s.rel), .9); bump.xy = s.n * skinK; sRough = .85; }
  else if (what == 8) { // small tiles in rows, with streaks where the rain runs down
    vec2 g = at / vec2(.1, .06), t = pw * size / vec2(.1, .06); float fine = 1. - smoothstep(.25, .7, max(t.x, t.y)); vec2 e = .5 - abs(fract(g) - .5); float joint = 1. - smoothstep(.02, .07 + max(t.x, t.y) * .5, min(e.x * 1.6, e.y));
    wall *= mix(1., (.92 + .14 * h21(floor(g) + seed * 5.)) * (1. - .3 * joint), fine) * (1. - .2 * vnoise(vec2(at.x * 1.1, at.y * .07) + seed * 40.)); sRough = mix(.5, .32, fine);
  }
  else if (what == 7) { // panels of several tones, set side by side in broad strips
    float strip = floor(cell.x / 2. + fract(seed * 3.) * 2.), k = h21(vec2(strip, floor(seed * 90.))), band = step(floors - 1.5, cell.y); vec3 dark = vec3(.045, .05, .055), wood_ = vec3(.3, .16, .075), pale = vec3(.6, .59, .56);
    wall = k < .46 ? tone : k < .68 ? pale : k < .86 ? dark : mix(dark, wood_, step(.5, fract(seed * 47.))); wall = mix(wall, dark, band * step(.55, fract(seed * 29.)));
    vec2 g = abs(fract(vec2(at.x / (bay * .5), height / (fh * .5))) - .5) * vec2(bay, fh) * .5; float j = min(bay * .25 - g.x, fh * .25 - g.y); wall *= (.93 + .1 * h21(floor(vec2(at.x / (bay * .5), height / (fh * .5))) + seed * 7.)) * (1. - .5 * closeUp * (1. - smoothstep(.006, .016, j))); sRough = .62;
  }
  else { float w = at.x / .32 * 6.2832; bump.x = -cos(w) * .5 * closeUp; wall *= 1. - .16 * closeUp * (.5 - .5 * sin(w)); sRough = .5; sMetal = .25; }

  // Where the street falls away the wall goes on below the ground floor: a plain foot without half a window in it.
  if (height < 0. && style < 11.5) { if (style > 2.5 && style < 3.5) wall = vec3(.3, .29, .27); else if (style > .5) wall *= .86; style = 7.; }
  if (style < .5) {
    float w = min(.36, .55 / bay); lo = vec2(.5 - w, .32); hi = vec2(.5 + w, .8); trim = mix(vec3(.72, .71, .67), awning(fract(seed * 53.)) + .06, step(.8, fract(seed * 5.))); frame = .11; deep = .09;
    if (slim > .5) { w = min(.4, .9 / bay); lo = vec2(.5 - w, .34); hi = vec2(.5 + w, .78); trim = fract(seed * 5.) < .5 ? vec3(.07, .06, .05) : vec3(.5, .5, .49); frame = .045; deep = .12; bars = 3.; }
    if (r1 > .74) hi = lo; if (cell.y == 0. && cell.x == doorBay) { lo = vec2(.5 - w, 0.); hi = vec2(.5 + w, .72); door = 1.; frame = 0.; deep = .16; }
  } else if (style < 1.5) {
    float w = .2 + .06 * fract(seed * 7.); lo = vec2(.5 - w, .22); hi = vec2(.5 + w, .82); trim = fract(seed * 3.3) < .5 ? vec3(.56, .52, .45) : vec3(.3, .17, .12); frame = .0; deep = .17;
    if (arches > .5) { lo.y = .2; trim = vec3(.55, .52, .45); if (arches > 2.5) { lo = vec2(.5 - w * .8, .34); hi = vec2(.5 + w * .8, .76); deep = .12; bars = 3.; } }
    if (arches > 1.5 && arches < 2.5 && ground > .5) { // a white ground floor, with grooves as if it were of large blocks
      float groove = smoothstep(.02, .0, abs(fract(height / .42) - .5) * .42) * step(height, fh * .88), band = step(fh * .95, height); wall = vec3(.7, .68, .61) * (.92 + .1 * vnoise(at * .7 + seed)) * (1. - .3 * groove * closeUp + .1 * band); bump = vec3(0., groove * closeUp * .5, 1.); sRough = .8;
    } else {
    // Lintel and sill stand out from the brick. In Europe the lintel is a flat arch of upright bricks.
    vec2 m = f * size, L = lo * size, H = hi * size; float has = step(height, floors * fh), top = has * step(L.x - .12, m.x) * step(m.x, H.x + .12) * step(H.y, m.y) * step(m.y, H.y + .24), sill = has * step(L.x - .1, m.x) * step(m.x, H.x + .1) * step(L.y - .13, m.y) * step(m.y, L.y);
    if (arches > .5) { if (arches < 2.5) { wall = mix(wall, wall * 1.12 * vec3(1.06, .98, .9) * (1. - .3 * closeUp * smoothstep(.36, .46, abs(fract(m.x / .075 + (m.x - bay * .5) * (m.y - H.y) * 3.) - .5))), top * seen); sill *= step(L.y - .08, m.y); } else sill = 0.; top = 0.; }
    float k = max(top, sill) * seen; Skin s; s.rel = vec3(1.); s.n = vec2(0.); if (near_ && k > .01) s = skinOf(3, at, 1.9);
    wall = mix(wall, trim * s.rel, k); bump = mix(bump, vec3(s.n * .4, 1.), k); if (arches < 2.5) wall *= 1. - .45 * has * closeUp * step(L.x - .1, m.x) * step(m.x, H.x + .1) * step(m.y, L.y - .13) * step(L.y - .2, m.y);
    bump.y += k * closeUp * (smoothstep(.05, 0., abs(m.y - H.y - .24)) - smoothstep(.04, 0., abs(m.y - H.y)) + smoothstep(.04, 0., abs(m.y - L.y))) * .8;
    }
  } else if (style < 2.5) {
    float w = .17 + .08 * fract(seed * 5.3); lo = vec2(.5 - w, .13 + .1 * step(.5, fract(seed * 3.1))); hi = vec2(.5 + w, .82); trim = tone * .75 + .16; frame = .13; deep = .2;
    if (bare > .5) { float k = .22 + .14 * fract(seed * 5.3); lo = vec2(.5 - k, .3); hi = vec2(.5 + k, .78); trim = tone * .8; frame = 0.; deep = .13; bars = 3.; }
    else {
    float course = smoothstep(.945, .95, f.y); wall *= 1. + .1 * seen * course; bump.y += closeUp * (smoothstep(.02, 0., abs(f.y - .99)) - smoothstep(.012, 0., abs(f.y - .945))) * .7; }
  } else if (style < 3.5) { lo = vec2(.025, .0); hi = vec2(.975, 1.); trim = fract(seed * 7.7) < .4 ? vec3(.3, .32, .33) : vec3(.1, .11, .12); wall = trim; frame = 0.; deep = .05; sMetal = .6; sRough = .4; bump = vec3(0., 0., 1.); }
  else if (style < 4.5) { lo = vec2(.0, .3); hi = vec2(1., .82); bars = 1.; frame = 0.; deep = .16; if (fract(vGrid.x * .5) < .03) hi = lo; }
  else if (style < 5.5) { lo = vec2(.3, .62); hi = vec2(.7, .82); deep = .06; if (r1 > .35) hi = lo; }
  else if (style < 6.5) { // tall windows with a round top, in a frame of lighter stone
    float w = min(.24, 1.15 / bay); lo = vec2(.5 - w, .2); hi = vec2(.5 + w, .84); deep = .34; trim = tone * .8 + .14; vec2 m = f * size; float r = w * bay, y = hi.y * fh - r;
    float edge = length(vec2(m.x - .5 * bay, max(m.y - y, 0.))) - r; arch = m.y > y && edge > 0. ? 0. : 1.;
    float ring = step(edge, .22) * step(lo.y * fh - .2, m.y) * step(max(abs(m.x - .5 * bay) - r, 0.), .22) * seen; wall = mix(wall, wall * 1.14 + .015, ring); bump.y += ring * closeUp * smoothstep(.03, 0., abs(edge - .2)) * .6;
    float course = smoothstep(.95, .955, f.y); wall *= 1. + .12 * seen * course; bump.y += closeUp * smoothstep(.015, 0., abs(f.y - .95)) * -.6;
  }
  else if (style < 7.5) {}
  else if (style < 8.5) { // open parking decks: dark slots between bands of concrete, with lamps under the ceilings
    vec2 m = f * size; float slot = smoothstep(1.05, 1.08, m.y) * (1. - smoothstep(fh - .34, fh - .31, m.y)) * step(.28, min(m.x, bay - m.x)) * step(height, (floors - .4) * fh) * step(0., height); vec2 g = m + see.xy / see.z * -2.6;
    float lamp = smoothstep(.12, .0, abs(fract(g.y / fh) - .86)) * step(.6, fract(g.x / 4.)); vec3 dim_ = vec3(.018, .018, .02) + vec3(.05, .05, .045) * smoothstep(.9, .2, fract(g.y / fh)) + lamp * vec3(.5, .47, .38) * (.25 + uNight);
    slot *= mix(1., seen, .4); wall = mix(wall * (.9 + .16 * step(m.y, 1.06)), dim_, slot); sGlow = lamp * slot * vec3(.4, .37, .28) * (.12 + .6 * uNight); bump = mix(bump, vec3(0., 0., 1.), slot);
  } else if (style < 9.5) { // the towers of the 1920s: piers from the street to the top, windows and dark panels set back between them
    lo = vec2(.23, .3); hi = vec2(.77, .88); trim = vec3(.07, .075, .07); deep = .24; frame = 0.; float back = step(.17, f.x) * step(f.x, .83), base_ = step(cell.y, min(2., floors * .2)), crown = step(floors - 1.5, cell.y), mid = back * (1. - max(base_, crown));
    vec3 panel = mix(tone * .5, vec3(.09, .085, .07), step(.6, fract(seed * 11.))); wall = mix(wall, panel * (.85 + .3 * step(.5, abs(fract(f.x * 3.) - .5) * 2.)), mid * mix(.4, .92, seen));
    bump.x += closeUp * (smoothstep(.02, 0., abs(f.x - .17)) - smoothstep(.02, 0., abs(f.x - .83))) * -1.1; wall *= 1. + .12 * max(base_, crown);
  } else if (style < 10.5) { // brick lofts: wide windows with many small panes
    lo = vec2(.1, .2); hi = vec2(.9, .86); trim = vec3(.05, .06, .055); deep = .2; bars = 2.; float slab = step(.93, f.y) * step(.4, fract(seed * 9.)) * seen; wall = mix(wall, vec3(.42, .4, .37), slab);
  } else if (style < 11.5 && slim > .5) { // East Asia: wide windows of aluminium, and balconies with a solid front that are cut into the wall
    float sort = fract(seed * 47.), here = h21(vec2(cell.x, floor(seed * 70.))), open_ = step(here, sort < .3 ? .95 : sort < .75 ? .5 : .0) * step(.5, cell.y); bars = 3.;
    if (open_ > .5) { lo = vec2(.035, .37); hi = vec2(.965, .93); deep = 1.1; trim = tone * .7 + .06; door = 3.; wall = mix(wall, fract(seed * 83.) < .4 ? tone * vec3(.62, .6, .56) : wall * 1.05, step(.06, f.y) * step(f.y, .37) * seen); }
    else { float w = .2 + .2 * h21(vec2(here, 4.)); lo = vec2(.5 - w, .32); hi = vec2(.5 + w, .8); frame = .035; deep = .1; trim = vec3(.4, .4, .39); if (here > .93) hi = lo; }
    float slab = step(.955, f.y) * step(.5, fract(seed * 13.)) * seen; wall = mix(wall, wall * .8, slab);
  } else if (style < 11.5) { // flats of this century
    float k = h21(vec2(floor(cell.x / 2. + fract(seed * 3.) * 2.), floor(seed * 70.))); lo = vec2(k < .5 ? .12 : .3, .12); hi = vec2(k < .5 ? .88 : .8, .84); if (r1 * 3. < .5 && k > .5) hi.x = .62; trim = vec3(.03); frame = .05; deep = .12; if (cell.y > floors - 1.5 && k > .8) hi = lo;
  }
  if (style > .5 && ground > .5 && (style < 4.5 || style > 8.5)) {
    vec3 paint_ = awning(h21(vec2(floor(cell.x / 3.), seed)));
    if (shop > .5) { // shop front: a panel below, a sign board above, thin posts between the panes
      lo = vec2(.03, .15); hi = vec2(.97, .7); frame = .0; bars = 0.; deep = .1; trim = paint_;
      float board = step(.72, f.y) * step(f.y, .95), panel = step(f.y, .15); vec2 b = abs(vec2(fract(f.x) - .5, (f.y - .075) / .15)); float inner = step(b.x, .42) * step(b.y, .32);
      wall = mix(wall, paint_ * (1. - .35 * panel * inner * closeUp) + .012, max(max(board, panel), step(.03, abs(.5 - f.x) - .44)) * seen); if (max(board, panel) > .5) { bump = vec3(0., 0., 1.); sRough = .45; }
      if (h21(cell + seed * 11.) < .2) { lo = vec2(.2, .02); hi = vec2(.8, .7); deep = .5; door = 2.; }
    } else if (cell.x == doorBay && style < 3.) { lo = vec2(.3, .0); hi = vec2(.7, .74); door = 1.; deep = .32; frame = 0.; trim = vec3(.62, .6, .55); }
  }
  if (slats > .5 && door < .5 && hi.x > lo.x && shop * ground < .5 && height > 0. && height < floors * fh - .25) { // shutters with slats. The pale ones fold up, so they are narrow.
    vec2 m = f * size, L = lo * size, H = hi * size; float leaf = min((H.x - L.x) * (slats > 1.5 && slats < 2.5 ? .24 : .5), min(L.x, bay - H.x) - .06), side = max(L.x - m.x, m.x - H.x), on = step(.03, side) * step(side, leaf) * step(L.y, m.y) * step(m.y, H.y) * seen, hue = fract(seed * 61.);
    vec3 paint_ = slats > 2.5 ? (hue < .6 ? vec3(.02, .022, .022) : hue < .85 ? vec3(.02, .05, .035) : vec3(.12, .025, .02)) : slats > 1.5 ? mix(vec3(.62, .61, .57), vec3(.36, .38, .37), hue) : hue < .42 ? vec3(.035, .085, .05) : hue < .7 ? vec3(.12, .07, .04) : hue < .86 ? vec3(.16, .2, .19) : vec3(.07, .11, .15);
    float slat = fract(m.y / .055), rim = step(.06, side) * step(side, leaf - .05) * step(L.y + .08, m.y) * step(m.y, H.y - .08); wall = mix(wall, paint_ * mix(1., .55 + .6 * slat, rim * closeUp), on); bump = mix(bump, vec3(0., -.5 * rim * closeUp, 1.), on); frame = 0.;
  }
  bool hole = hi.x > lo.x && height > 0.; float glass = 0.; vec3 pane = vec3(0.);
  if (hole && height > floors * fh - .25) hole = false;
  float grime = .86 + .18 * fbm(at * .35 + seed * 50.), streak = hole ? smoothstep(lo.y, lo.y - .35, f.y) * smoothstep(.36, .1, abs(f.x - .5)) * vnoise(vec2(at.x * 9., 3.)) : 0.;
  wall *= grime * (1. - .22 * streak * closeUp) * (.66 + .34 * smoothstep(-.4, 3., height)) * mix(1., .8, uWet * step(style, 2.5));

  if (hole) {
    vec2 m = f * size, L = lo * size, H = hi * size, e = pw * size * .6 + 1e-4;
    vec2 a = smoothstep(L - e, L + e, m) * (1. - smoothstep(H - e, H + e, m)); float in_ = a.x * a.y * mix(1., arch, seen);
    // Far off a window is smaller than a dot on the screen. Then what counts is how much of the wall is glass.
    bool skin_ = style > 2.5 && style < 3.5; float even = skin_ ? 1. - smoothstep(.35, 1.1, pw.x) : seen; in_ = mix((hi.x - lo.x) * (hi.y - lo.y), in_, even);
    float rim = frame > 0. ? step(L.x - frame, m.x) * step(m.x, H.x + frame) * step(L.y - frame * (door > .5 ? 0. : 1.), m.y) * step(m.y, H.y + frame) : 0.;
    if (rim > .5) { wall = mix(wall, trim * (.85 + .15 * grime), seen); bump = vec3(0., 0., 1.); sRough = .6; bump.y += closeUp * smoothstep(.02, 0., abs(m.y - H.y - frame)) * .8; }
    // Follow the line of sight to the glass, which sits back in the wall. On the way it may meet the side of the opening.
    vec2 go = see.xy / see.z, q = m - go * deep; vec2 over = max(L - q, q - H); float depthK = seen * step(dist, 130.);
    if (depthK < .5) { q = seen < .1 ? mix(L, H, .27) : m; over = vec2(-1.); }
    vec2 s = q + sun.xy / max(sun.z, .02) * deep; float shade = sun.z < 0. ? 0. : smoothstep(-.03, .03, min(min(s.x - L.x, H.x - s.x), min(s.y - L.y, H.y - s.y)));
    if (max(over.x, over.y) > 0.) { // the side of the opening
      vec3 rev = (style < 1.5 && style > .5 && door < .5 ? wall : trim * .8) * .62; if (in_ < .5) rev = wall; else if (over.x > over.y) bump = vec3(-sign(q.x - m.x), 0., .05); else bump = vec3(0., -sign(q.y - m.y), .05);
      wall = mix(wall, rev, in_);
    } else {
      vec2 w = H - L, u = (q - L) / w; float stile = .045; vec2 b = min(q - L, H - q); float wood = 0.;
      if (door > .5 && door < 1.5) { // a panelled door with a pane on top
        float above = smoothstep(w.y - .5, w.y - .48, q.y - L.y); vec2 pn = abs(fract(vec2(u.x * 2., (q.y - L.y) / (w.y - .5) * 2.5)) - .5); float inset = step(pn.x, .34) * step(pn.y, .36);
        wood = 1. - above * step(.05, min(b.x, b.y)); vec3 paint_ = panels > .5 ? mix(vec3(.05, .035, .025), vec3(.17, .16, .15), fract(seed * 53.)) : awning(fract(seed * 53. + r1)) * 1.2 + .015; pane = paint_ * (1. - .3 * inset * closeUp); float knob = 1. - smoothstep(.035, .045, length(q - vec2(H.x - .12, L.y + 1.02))); pane = mix(pane, vec3(.6, .45, .16), knob);
        wall = mix(wall, pane, in_ * wood); if (wood > .5 && in_ > .5) { bump = vec3(0., 0., 1.); sRough = .32; }
      } else {
        float cross_ = 1.; if (bars > 2.5) { float n = max(2., floor(w.x / .85 + .5)); cross_ = step(.022, (.5 - abs(fract(u.x * n) - .5)) * w.x / n); if (door > 2.5) stile = .03; } else if (bars > 1.5) cross_ = step(.016, (.5 - abs(fract((q.x - L.x) / .46) - .5)) * .46) * step(.016, (.5 - abs(fract((q.y - L.y) / .52) - .5)) * .52); else if (bars > .5) cross_ = step(.05, abs(fract(q.x / bay * 2.) - .5) * bay * .5); else if (style > 2.5 && style < 3.5) stile = .0; else if (bars > 1.5) { } else if (shop * ground > .5) stile = .035;
        else { float mid = abs(u.y - .5) * w.y; cross_ = step(.028, mid); if (style < 1.5 || fract(seed * 41.) > .5) cross_ *= step(.013, abs(fract(u.x * (style < .5 ? 2. : 2.)) - .5) * w.x * .5); if (style > 1.5 && style < 8.5) cross_ *= step(.03, abs(u.x - .5) * w.x); if (fract(seed * 19.) > .6 && style < 2.5) cross_ *= step(.011, abs(fract(u.y * 4.) - .5) * w.y * .25); }
        wood = (1. - step(stile, min(b.x, b.y)) * mix(1., cross_, closeUp)) * step(.1, seen); if (skin_ && shop * ground < .5) wood = 0.; vec3 lac = bars > 2.5 && slim + bare > .5 ? (fract(seed * 71.) < .5 ? vec3(.42, .43, .43) : vec3(.05, .048, .045)) : style < 2.5 ? mix(vec3(.62, .61, .57), vec3(.03, .035, .035), step(style > .5 && style < 1.5 ? .72 : .55, fract(seed * 71.))) : vec3(.06);
        wall = mix(wall, lac * mix(.5, 1., shade), in_ * wood); if (wood > .5 && in_ > .5) { bump = vec3(0., 0., 1.); sRough = .5; }
      }
      glass = in_ * (1. - wood);
      if (glass > .01) {
        // Behind the glass: a curtain or a blind close by, then the room. In front: whatever the pane mirrors.
        vec3 d = normalize(vec3(-see.xy, -see.z)); float lit = step(1. - (style > 2.5 ? .42 : .34) - shop * ground * .7, r1 * .98 + .01), sh = shop * ground;
        vec2 span_ = sh > .5 ? vec2(bay * 3., fh) : size; vec2 o = sh > .5 ? vec2(mod(cell.x, 3.) * bay, 0.) : vec2(0.); float who = sh > .5 ? h21(vec2(floor(cell.x / 3.), seed)) : r2;
        vec3 inside = seen > .2 && dist < 110. ? (sh > .5 ? store_(q + o, span_, d, wares_(floor(vInfo.z) - 1., floor(cell.x / 3.), who), who, clamp(max(pw.x * bay, pw.y * fh) * .7, .002, .2)) : room(q, span_, d, 3.6, who)) : vec3(.4, .36, .3); float drape_ = 0.; vec3 cloth = mix(vec3(.72, .68, .6), vec3(.4, .3, .26), step(.75, fract(r2 * 9.)));
        if ((style < 2.5 || style > 8.5) && sh < .5) { vec2 k = q - go * .1; float open_ = .16 + .3 * fract(r2 * 5.); vec2 ku = (k - L) / w; if (r2 > .35) drape_ = step(open_, .5 - abs(ku.x - .5)) < .5 ? 1. : 0.; if (r1 > .62) drape_ = max(drape_, step(1. - .75 * fract(r1 * 11.), ku.y)); cloth *= .72 + .28 * sin(k.x * 70. + sin(k.y * 3.)); if (r1 > .62 && ku.y > 1. - .75 * fract(r1 * 11.)) cloth = vec3(.7, .67, .58) * (.8 + .2 * step(.25, fract(k.y / .05))); }
        float day = (1. - uNight) * mix(.03, .15, sh); vec3 warm = mix(vec3(1., .62, .3), vec3(.85, .92, 1.), step(.7, r2) * step(2.5, style));
        vec3 seenIn = mix(inside, cloth, drape_) * (day * mix(vec3(1.), uLow + .3, .5) * (drape_ > .5 ? 5. * (.35 + .65 * shade) : 1.) + lit * uNight * warm * (sh > .5 ? 1.5 : .95) + sh * .15 * (1. - uNight) * vec3(1., .85, .66));
        float calm_ = mix(.25, 1., seen); vec3 gn = normalize(vec3((h21(cell + 3.) - .5) * .02 * calm_ + (vnoise(q * 1.3 + cell * 5.) - .5) * .008, (h21(cell + 9.) - .5) * .014 * calm_ + (vnoise(q * 1.2 + 40.) - .5) * .008, 1.)), mir = reflect(-see, gn);
        vec3 back = mirrored(normalize(T * mir.x + vec3(0., mir.y, 0.) + N * mir.z), seed * 40., UP); float fres = mix(skin_ ? mix(.24, .46, smoothstep(.04, .3, grey(tone))) : sh > .5 ? .1 : door > 2.5 ? .08 : .17, 1., pow(1. - clamp(see.z, 0., 1.), 4.5));
        vec3 dyedGlass = skin_ ? (tone * 2. + .22) * (.72 + .4 * fract(seed * 91.)) : vec3(1.);
        sGlow = (seenIn * (1. - fres) * mix(vec3(1.), tone * 1.5 + .1, style > 2.5 && style < 3.5 ? .7 : 0.) + back * fres * dyedGlass) * glass; pane = vec3(.012);
        // Between two floors the glass has a solid back. From afar only these lines are left of a tower's floors.
        if (skin_ && sh < .5) { float kind_ = fract(seed * 13.7), part = kind_ < .45 ? .22 : .32, e_ = pw.y * .6 + .002, y_ = fract(f.y + .1), strip = mix(part, smoothstep(0., e_, y_) * (1. - smoothstep(part - e_, part, y_)), 1. - smoothstep(.4, 1.2, pw.y)); vec3 solid = kind_ < .7 ? tone * .55 + .02 : tone * .5 + .13;
          sGlow *= 1. - strip * (kind_ < .7 ? .42 : .7); pane = mix(pane, solid, strip); }
        wall = mix(wall, pane, glass); sRough = mix(sRough, .3, glass); sMetal *= 1. - glass; if (glass > .5) bump = vec3(0., 0., 1.);
      }
    }
  }
  bump = normalize(bump); vec3 sNormal = normalize((viewMatrix * vec4(T * bump.x + vec3(0., bump.y, 0.) + N * bump.z, 0.)).xyz);
  diffuseColor.rgb = wall;
`;

/** House fronts. flood: colour and reach of floodlights from below, for landmarks. */
export function front(flood?: { value: THREE.Vector4 }) {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, envMapIntensity: 0.6 });
  return patch(m, flood ? 'front lit' : 'front', [
    'attribute vec4 tint; attribute vec2 grid; attribute vec4 info; varying vec4 vTint; varying vec2 vGrid; flat varying vec4 vInfo; flat varying vec3 vWallN; varying float vUp;',
    'vTint = tint; vGrid = grid; vInfo = info; vWallN = mat3(modelMatrix) * normal; vUp = position.y;',
  ], [`varying vec4 vTint; varying vec2 vGrid; flat varying vec4 vInfo; flat varying vec3 vWallN; varying float vUp; ${flood ? 'uniform vec4 uFlood;' : ''}\n#define UP ${flood ? 'max(vUp, height)' : 'height'}\n${FRONT_PARTS}`,
    flood ? `${FRONT}\n  sGlow += wall * uFlood.rgb * (.22 + .78 * exp(-max(vUp, 0.) / uFlood.w));` : FRONT, 'normal = sNormal;'], undefined, flood ? { uFlood: flood } : {});
}

const RIPPLES = /* glsl */ `
  { float d = length(vViewPosition); vec2 p = vSpot; float t = uTime;
    vec2 g = vec2(vnoise(p*.5+vec2(t*.5,t*.2)) - vnoise(p*.5+vec2(.6+t*.5,t*.2)), vnoise(p*.5+vec2(t*.5,t*.2)) - vnoise(p*.5+vec2(t*.5,.6+t*.2)));
    g += .6 * (vec2(vnoise(p*1.7-vec2(t*.7,0.)), vnoise(p*1.7+vec2(9.,t*.8))) - .5) * (1. - smoothstep(20., 160., d));
    normal = normalize(normal + (viewMatrix * vec4(g.x, 0., g.y, 0.)).xyz * .28 / (1. + d * .004)); }`;

/** The colour of open water: deep from above, the sky at a low angle. Near and far water share it, so no edge shows between them. */
export const WATER_COLOUR = /* glsl */ `
vec3 waterColour(vec3 body, float down, vec3 air) { return mix(body * (air.r + air.g + air.b) * .42, air * .74, pow(1. - clamp(down, 0., 1.), 3.2)); }`;
export function water() {
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -14 });
  const shaded = (s: string) => s.replace('#include <opaque_fragment>', `outgoingLight = waterColour(pow(vTint.rgb, vec3(2.2)), dot(normalize(vViewPosition), normal), fogColor) + reflectedLight.directSpecular * .8;\n#include <opaque_fragment>`);
  return patch(m, 'water', [
    'attribute vec4 tint; varying vec4 vTint; varying vec2 vSpot;', 'vTint = tint; vSpot = (modelMatrix * vec4(position, 1.)).xz;',
  ], [`varying vec4 vTint; varying vec2 vSpot;\n${WATER_COLOUR}`, 'float sRough = .2, sMetal = 0.; vec3 sGlow = vec3(0.);', RIPPLES], shaded);
}

/** Woods seen from afar: one crown beside the other, each with a light and a dark side, and shadow in between. Up close it is the undergrowth between the trees. */
export function treetops() {
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -0.95, polygonOffsetUnits: -14 });
  return patch(m, 'treetops', ['attribute vec4 tint; varying vec4 vTint; varying vec2 vSpot;', 'vTint = tint; vSpot = (modelMatrix * vec4(position, 1.)).xz;'], ['varying vec4 vTint; varying vec2 vSpot;', /* glsl */ `
    if (abs((vNormal * mat3(viewMatrix)).y) < .68 * length(vNormal)) discard; // nothing grows on a cliff
    float sRough = 1., sMetal = 0.; vec3 sGlow = vec3(0.); float close_ = 1. - smoothstep(18., 90., length(vViewPosition)); vec2 p = vSpot / (vTint.a * 16. > 5. ? 3.7 : 7.6), i = floor(p), way = vec2(0.), e = fwidth(p); float near_ = 9., who = 0.;
    // Lying flat between real trees it is only bushes: smaller, and with less light and shadow. Where no single crown can be made out nobody looks for one.
    float fine = (1. - smoothstep(.35, 1.3, max(e.x, e.y))) * (vTint.a * 16. > 5. ? .3 : 1.);
    if (fine > 0. && close_ < 1.) for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) { vec2 q = i + vec2(a, b), c = q + .5 + (vec2(h21(q), h21(q + 31.)) - .5) * .8 - p; float d = dot(c, c) * (.8 + .5 * h21(q + 7.)); if (d < near_) { near_ = d; way = -c; who = h21(q + 13.); } }
    near_ = sqrt(near_);
    diffuseColor.rgb = pow(vTint.rgb, vec3(2.2)) * mix(.8, (1.08 - .85 * smoothstep(.25, .8, near_)) * (.75 + .5 * who), fine);
    if (close_ > 0.) { float a = vnoise(vSpot * 1.3), b = vnoise(vSpot * 7.); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.052, .064, .022), vec3(.085, .062, .034), smoothstep(.35, .75, a)) * (.55 + .9 * b), close_); }`,
    'normal = normalize(normal + (viewMatrix * vec4(way.x, 0., way.y, 0.)).xyz * 1.1 * fine * (1. - close_));']);
}

/** Trunks and branches, and garden walls: whatever has a skin of its own instead of picture coordinates. layer: which material, size: how many metres it covers. */
export function bark(layer = 13, size = 1.1) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 0.3 });
  return patch(m, `bark${layer}`, ['attribute vec2 skin; varying vec2 vSkin;', 'vSkin = skin;'], ['varying vec2 vSkin;',
    `float sRough = .95, sMetal = 0.; vec3 sGlow = vec3(0.); Skin k = skinOf(${layer}, vSkin, ${size.toFixed(2)}); diffuseColor.rgb = vColor.rgb * mix(vec3(1.), k.rel, .9);`,
    'normal = normalize(frameOf(-vViewPosition, normal, vSkin) * vec3(k.n * 1.2 * (1. - smoothstep(20., 60., length(vViewPosition))), 1.));']);
}

/** What the things close to your eyes are made of. */
export const RUBBER = 0, PAINTED = 1, METAL = 3, LEATHER = 6, WEAVE = 7;
/** Leather, cloth, rubber, metal and lacquer for the handlebars and your hands. */
export function gear() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1 });
  return patch(m, 'gear', ['attribute float part; varying float vPart; varying vec3 vAt, vOut;', 'vPart = part; vAt = position; vOut = normal;'], ['varying float vPart; varying vec3 vAt, vOut;', /* glsl */ `
    float sRough = .5, sMetal = 0., part = floor(vPart + .5); vec3 sGlow = vec3(0.), c = vColor.rgb, w = abs(vOut); vec2 flat_ = w.y > max(w.x, w.z) ? vAt.xz : w.x > w.z ? vAt.zy : vAt.xy; vec2 lump = vec2(0.);
    if (part == 6.) { vec2 p = flat_ * 900.; float a = vnoise(p), b = vnoise(p * .31); lump = vec2(vnoise(p + vec2(.4, 0.)) - a, vnoise(p + vec2(0., .4)) - a) * 1.1; c *= .72 + .4 * a * b + .28 * vnoise(p * .03); sRough = .52 + .25 * b; }
    else if (part == 7.) { vec2 p = flat_ * 1900.; vec2 t = sin(p) * .5 + .5; float near_ = 1. - smoothstep(.5, .95, length(vViewPosition)); lump = cos(p) * .22 * near_; c *= .86 + .14 * t.x * t.y * near_ + .1 * vnoise(flat_ * 40.); sRough = .78; }
    else if (part == 3.) { sRough = .24 + .12 * vnoise(vAt.xz * 60.); sMetal = .92; } else if (part == 1.) { sRough = .28; sMetal = .1; } else { sRough = .72; c *= .85 + .3 * vnoise(flat_ * 1500.); }
    diffuseColor.rgb = c;`,
  // Bumps of a surface that has no picture coordinates: along two directions that lie in it.
  '{ vec3 e = normalize(cross(normal, vec3(.31, .9, .3))); normal = normalize(normal + (e * lump.x + cross(normal, e) * lump.y)); }']);
}
