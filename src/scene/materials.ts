import * as THREE from 'three';
import { SHAPES } from './cars';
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
uniform sampler2DArray uMatC, uMatN; uniform vec3 uMean[15]; uniform vec3 uSun, uSunColour, uTop, uLow; uniform float uOld, uFall;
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
/** What a window mirrors: sky above, the other side of the street below. */
vec3 mirrored(vec3 r, float where) {
  float high = r.y / (length(r.xz) + 1e-3), a = atan(r.x, r.z) * 5. + where, roof = .3 + .5 * h21(vec2(floor(a), 3.));
  vec3 sky = mix(uLow, uTop, 1. - pow(1. - clamp(r.y, 0., 1.), 3.)); sky = mix(sky, uLow * 1.1 + uSunColour * .12, smoothstep(.45, .75, fbm(r.xz / (abs(r.y) + .25) * 1.6)) * .6);
  vec3 house = mix(vec3(.2, .13, .09), vec3(.27, .25, .21), h21(vec2(floor(a), 8.))) * (uLow + .15) * .7;
  vec2 w = abs(fract(vec2(a * 4., high * 11.)) - .5); house *= 1. - .38 * smoothstep(.3, .2, w.x) * smoothstep(.36, .26, w.y);
  return mix(house, sky, smoothstep(roof - .03, roof + .03, high)) + uSunColour * pow(max(dot(r, uSun), 0.), 900.) * 14.;
}
`;

const shared = () => ({ uTime: world.time, uNight: world.night, uWet: world.wet, uSun: world.sun, uSunColour: world.sunColour, uTop: world.top, uLow: world.low, uOld: world.old, uFall: world.fall, ...mats });

function patch(m: THREE.MeshStandardMaterial, key: string, vertex: [string, string], fragment: [string, string, string], last = (s: string) => s) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared());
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
const SURFACE = /* glsl */ `
  float sRough = .95, sMetal = 0.; vec3 sGlow = vec3(0.);
  float kind = floor(vTint.a * 255. / 16. + .5), dist = length(vViewPosition);
  vec3 c = pow(vTint.rgb, vec3(2.2)); vec2 slope = vec2(0.); vec2 at = vSpot.xz;
  float big = vnoise(at * .09), fine = 1. - smoothstep(12., 45., dist), upright = step(abs(normalize(vNormal * mat3(viewMatrix)).y), .5);
  vec2 pp = fwidth(vGrid); bool close_ = dist < 170.; Skin s; s.rel = vec3(1.); s.n = vec2(0.); s.r = .85;
  if (kind > 11.5) { // quay walls: blocks of stone in courses, or poured concrete, dark and wet at the foot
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
  } else if (kind > 8.5 && vGrid.x + (vnoise(at * .22) - .5) * .5 > .5) { // open ground between city blocks: worn concrete
    if (close_) s = skinFree(3, at, 3.); vec2 g = (.5 - abs(fract(at / 3.2) - .5)) * 3.2; float joint = (1. - smoothstep(.01, .03, min(g.x, g.y))) * fine;
    c = vec3(.29, .28, .26) * mix(vec3(1.), s.rel, .7) * (.72 + .5 * fbm(at * .5)) * (1. - .4 * joint); slope = s.n * .7; sRough = mix(.92, .42, uWet); c *= mix(1., .65, uWet);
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
  if (upright < .5 && dist < 45. && (kind < 1.5 || kind > 8.5 || kind > 2.5 && kind < 3.5)) { vec4 l = fallen(at, kind > 2.5 && kind < 3.5 ? .16 : 0.); l.a *= 1. - smoothstep(25., 45., dist); c = mix(c, l.rgb, l.a); sRough = mix(sRough, mix(.75, .35, uWet), l.a); }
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
  ], ['varying vec4 vTint; varying vec2 vGrid; varying vec3 vSpot;\n' + LEAVES, SURFACE + (iron ? RAILING : ''), TILT]);
}

/** Colours of awnings, shop fronts and doors; what stands in a room; what a pane of glass shows. */
const FRONT_PARTS = /* glsl */ `
vec3 awning(float r) { return r < .2 ? vec3(.02,.07,.05) : r < .4 ? vec3(.03,.045,.09) : r < .55 ? vec3(.2,.03,.02) : r < .7 ? vec3(.035,.035,.04) : r < .82 ? vec3(.42,.24,.04) : r < .92 ? vec3(.3,.28,.24) : vec3(.05,.13,.16); }
/** The room behind a window: the line of sight d meets a wall, the floor or the ceiling of a box. */
vec3 room(vec2 q, vec2 size, vec3 d, float deep, float r, float shop) {
  vec2 e = vec2(abs(d.x) < 1e-3 ? 1e-3 : d.x, abs(d.y) < 1e-3 ? 1e-3 : d.y), t2 = (step(0., e) * size - q) / e; float tb = deep / max(-d.z, .05), t = min(tb, min(t2.x, t2.y));
  vec3 p = vec3(q, 0.) + d * t; float a = fract(r * 7.3), b = fract(r * 13.1);
  vec3 wall = shop > .5 ? vec3(.62, .58, .52) : mix(mix(vec3(.66, .6, .5), vec3(.42, .5, .52), a), vec3(.6, .42, .34), step(.8, b)), c = wall;
  if (t == t2.y) c = e.y > 0. ? vec3(.8, .78, .74) : vec3(.27, .17, .1) * (.8 + .4 * step(.5, fract(p.x * 4.))); else if (t < tb) c *= .75;
  if (t == tb || (shop > .5 && t == t2.x)) { // pictures and shelves
    vec2 w = t == tb ? p.xy : vec2(-p.z, p.y);
    if (shop > .5) { vec2 g = vec2(w.x / .22, w.y / .42), i = floor(g); float k = h21(i + r * 90.); vec3 hue = vec3(k, fract(k * 7.7), fract(k * 3.1)); hue = mix(vec3(dot(hue, vec3(.33))), hue, .45) * mix(vec3(1.), vec3(1., .8, .6), a); float on = step(.12, fract(g.y)) * step(fract(g.y), .4 + .5 * k) * step(.08, fract(g.x)) * step(w.y, 2.1) * step(.25, h21(vec2(floor(g.x / 5.), r * 50.))); c = mix(c * mix(.75, .4, step(w.y, 2.2)), .06 + .5 * hue, on); }
    else { vec2 m = abs(w - vec2(size.x * (.3 + .4 * a), size.y * .56)); c = mix(c, vec3(b, fract(b * 5.), fract(b * 9.)) * .5, step(m.x, .32) * step(m.y, .24)); c = mix(c, vec3(.12, .08, .06), step(w.y, .75) * step(.35, b)); }
  }
  if (shop > .5 && e.y > 0. && t == t2.y) c += 1.6 * step(length(fract(p.xz / vec2(1.4, 1.7)) - .5), .1);
  return c * (.35 + .65 * exp(-t * .28)) * mix(1.15, .8, clamp(-p.z / deep, 0., 1.));
}`;

const FRONT = /* glsl */ `
  float sRough = .88, sMetal = 0.; vec3 sGlow = vec3(0.);
  float style = floor(vTint.a * 255. / 16. + .5), bay = vInfo.x, fh = vInfo.y, seed = fract(vInfo.z), shop = floor(vInfo.z), floors = mod(vInfo.w, 256.), doorBay = floor(vInfo.w / 256.) - 1.;
  vec3 tone = pow(vTint.rgb, vec3(2.2)), wall = tone;
  vec2 cell = floor(vGrid), f = fract(vGrid), pw = fwidth(vGrid), size = vec2(bay, fh);
  float dist = length(vViewPosition), r1 = h21(cell + seed * 91.), r2 = h21(cell * 1.7 + seed * 37. + 5.);
  float seen = 1. - smoothstep(.35, 1.1, max(pw.x, pw.y)), closeUp = 1. - smoothstep(16., 60., dist);
  float height = vGrid.y * fh, ground = step(height, fh) * step(0., height); vec2 at = vec2(vGrid.x * bay, height);
  // The wall's own axes: along it, up, and out of it.
  vec3 N = normalize(vWallN), V = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz); if (dot(N, V) < 0.) N = -N;
  vec3 T = normalize(vec3(-vWallN.z, 0., vWallN.x)); vec3 look = vec3(dot(V, T), V.y, max(dot(V, N), .06)), sun = vec3(dot(uSun, T), uSun.y, dot(uSun, N));
  vec3 bump = vec3(0., 0., 1.);
  vec2 lo = vec2(0.), hi = vec2(0.); float arch = 1., bars = 0., frame = .0, deep = .14, door = 0.; vec3 trim = mix(vec3(.75), tone, .3), base = vec3(1.);
  bool near_ = dist < 150.; float skinK = 1. - smoothstep(90., 150., dist);
  float brown = step(tone.b * 1.6, tone.r) * step(tone.g * 1.35, tone.r);
  int what = 0; // 1 brick, 2 plaster, 3 stone, 4 boards, 5 shingles, 6 metal sheets
  if (style > 11.5) { what = style < 12.5 ? 5 : style < 13.5 ? 1 : 2; style = 0.; } else if (style < .5) what = 4;
  else if (style > 8.5) what = style < 9.5 ? (brown > .5 ? 1 : 3) : style < 10.5 ? 1 : 7; else if (style > 7.5) what = 2;
  else if (style < 1.5) what = 1; else if (style < 2.5) what = fract(seed * 17.3) > .62 ? 3 : 2; else if (style > 4.5 && style < 5.5) what = 6; else if (style > 5.5) what = brown > .5 ? 1 : style < 6.5 ? 3 : 2; else what = 2;
  if (what == 1) {
    float p = fract(seed * 29.); Skin s; if (near_) { if (p < .4) s = skinOf(4, at, 1.25); else if (p < .62) s = skinOf(5, at, 1.4); else { s = skinOf(6, at, 1.02); s.rel = mix(vec3(1.), s.rel, .4); s.raw = mix(uMean[6], s.raw, .4); } } else { s.raw = uMean[4]; s.rel = vec3(1.); s.n = vec2(0.); s.r = .9; }
    vec3 dyed = tone * s.rel; wall = mix(dyed, style > .5 || brown > .5 ? mix(s.raw, dyed, .62) : tone * grey(s.rel), .7); wall = mix(wall, vec3(grey(wall)), .1) * .84; bump.xy = s.n * 1.15 * skinK; sRough = clamp(s.r + .1, .55, 1.);
  } else if (what == 2 || what == 3) {
    Skin s; if (near_) { if (what == 3) { s = skinOf(7, at, 2.6); s.rel = mix(vec3(1.), s.rel, .5); s.n *= .45; } else s = skinFree(8, at, 2.2); } else { s.rel = vec3(1.); s.n = vec2(0.); s.r = .9; }
    wall *= mix(vec3(1.), s.rel, .9) * (what == 3 ? 1. : .9 + .2 * vnoise(at * vec2(1.6, .25) + seed * 60.)); bump.xy = s.n * skinK; sRough = clamp(s.r, .6, 1.);
  } else if (what == 4) { // boards, each leaning out a little over the one below
    float b = height / .15, e = fract(b); wall *= .93 + .1 * h21(vec2(floor(b), floor(at.x / 3.7 + h21(vec2(floor(b), 2.)) * 5.) + seed * 9.)); float thin = max(pw.y * fh / .15, .001), plain_ = 1. - smoothstep(.3, .8, thin), off_ = abs(fract(e + .445) - .5); wall *= 1. - .55 * closeUp * clamp((.055 + .5 * thin - off_) / thin, 0., min(1., .11 / thin)) * plain_ - .05 * (1. - plain_ * closeUp); bump.y = -.16 * closeUp * plain_; sRough = .72;
  } else if (what == 5) { Skin s; if (near_) s = skinOf(14, at, 1.5); else { s.rel = vec3(1.); s.n = vec2(0.); } wall *= mix(1., grey(s.rel), .9); bump.xy = s.n * skinK; sRough = .85; }
  else if (what == 7) { // panels of several tones, set side by side in broad strips
    float strip = floor(cell.x / 2. + fract(seed * 3.) * 2.), k = h21(vec2(strip, floor(seed * 90.))), band = step(floors - 1.5, cell.y); vec3 dark = vec3(.045, .05, .055), wood_ = vec3(.3, .16, .075), pale = vec3(.6, .59, .56);
    wall = k < .46 ? tone : k < .68 ? pale : k < .86 ? dark : mix(dark, wood_, step(.5, fract(seed * 47.))); wall = mix(wall, dark, band * step(.55, fract(seed * 29.)));
    vec2 g = abs(fract(vec2(at.x / (bay * .5), height / (fh * .5))) - .5) * vec2(bay, fh) * .5; float j = min(bay * .25 - g.x, fh * .25 - g.y); wall *= (.93 + .1 * h21(floor(vec2(at.x / (bay * .5), height / (fh * .5))) + seed * 7.)) * (1. - .5 * closeUp * (1. - smoothstep(.006, .016, j))); sRough = .62;
  }
  else { float w = at.x / .32 * 6.2832; bump.x = -cos(w) * .5 * closeUp; wall *= 1. - .16 * closeUp * (.5 - .5 * sin(w)); sRough = .5; sMetal = .25; }

  if (style < .5) {
    float w = min(.36, .55 / bay); lo = vec2(.5 - w, .32); hi = vec2(.5 + w, .8); trim = mix(vec3(.72, .71, .67), awning(fract(seed * 53.)) + .06, step(.8, fract(seed * 5.))); frame = .11; deep = .09;
    if (r1 > .74) hi = lo; if (cell.y == 0. && cell.x == doorBay) { lo = vec2(.5 - w, 0.); hi = vec2(.5 + w, .72); door = 1.; frame = 0.; deep = .16; }
  } else if (style < 1.5) {
    float w = .2 + .06 * fract(seed * 7.); lo = vec2(.5 - w, .22); hi = vec2(.5 + w, .82); trim = fract(seed * 3.3) < .5 ? vec3(.56, .52, .45) : vec3(.3, .17, .12); frame = .0; deep = .17;
    // Lintel and sill stand out from the brick.
    vec2 m = f * size, L = lo * size, H = hi * size; float top = step(L.x - .12, m.x) * step(m.x, H.x + .12) * step(H.y, m.y) * step(m.y, H.y + .24), sill = step(L.x - .1, m.x) * step(m.x, H.x + .1) * step(L.y - .13, m.y) * step(m.y, L.y);
    float k = max(top, sill) * seen; Skin s; s.rel = vec3(1.); s.n = vec2(0.); if (near_ && k > .01) s = skinOf(3, at, 1.9);
    wall = mix(wall, trim * s.rel, k); bump = mix(bump, vec3(s.n * .4, 1.), k); wall *= 1. - .45 * closeUp * step(L.x - .1, m.x) * step(m.x, H.x + .1) * step(m.y, L.y - .13) * step(L.y - .2, m.y);
    bump.y += k * closeUp * (smoothstep(.05, 0., abs(m.y - H.y - .24)) - smoothstep(.04, 0., abs(m.y - H.y)) + smoothstep(.04, 0., abs(m.y - L.y))) * .8;
  } else if (style < 2.5) {
    float w = .17 + .08 * fract(seed * 5.3); lo = vec2(.5 - w, .13 + .1 * step(.5, fract(seed * 3.1))); hi = vec2(.5 + w, .82); trim = tone * .75 + .16; frame = .13; deep = .2;
    vec2 m = f * size, L = lo * size, H = hi * size;
    if (fract(seed * 23.) > .55) { // shutters with slats
      float side = max(L.x - m.x, m.x - H.x), leaf = (H.x - L.x) * .5, on = step(.03, side) * step(side, leaf) * step(L.y, m.y) * step(m.y, H.y) * seen; vec3 paint_ = pow(vec3(.13 + .3 * fract(seed * 61.), .22 + .14 * fract(seed * 31.), .24), vec3(2.2));
      float slat = fract(m.y / .055), rim = step(.06, side) * step(side, leaf - .05) * step(L.y + .08, m.y) * step(m.y, H.y - .08); wall = mix(wall, paint_ * mix(1., .55 + .6 * slat, rim * closeUp), on); bump = mix(bump, vec3(0., -.5 * rim * closeUp, 1.), on); frame = 0.;
    }
    float course = smoothstep(.945, .95, f.y); wall *= 1. + .1 * seen * course; bump.y += closeUp * (smoothstep(.02, 0., abs(f.y - .99)) - smoothstep(.012, 0., abs(f.y - .945))) * .7;
  } else if (style < 3.5) { lo = vec2(.025); hi = vec2(.975, .985); trim = vec3(.1, .11, .12); wall = trim; frame = 0.; deep = .05; sMetal = .6; sRough = .4; bump = vec3(0., 0., 1.); }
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
    vec2 m = f * size; float slot = smoothstep(1.05, 1.08, m.y) * (1. - smoothstep(fh - .34, fh - .31, m.y)) * step(.28, min(m.x, bay - m.x)) * step(height, (floors - .4) * fh) * step(0., height); vec2 g = m + look.xy / look.z * -2.6;
    float lamp = smoothstep(.12, .0, abs(fract(g.y / fh) - .86)) * step(.6, fract(g.x / 4.)); vec3 dim_ = vec3(.018, .018, .02) + vec3(.05, .05, .045) * smoothstep(.9, .2, fract(g.y / fh)) + lamp * vec3(.5, .47, .38) * (.25 + uNight);
    slot *= mix(1., seen, .4); wall = mix(wall * (.9 + .16 * step(m.y, 1.06)), dim_, slot); sGlow = lamp * slot * vec3(.4, .37, .28) * (.12 + .6 * uNight); bump = mix(bump, vec3(0., 0., 1.), slot);
  } else if (style < 9.5) { // the towers of the 1920s: piers from the street to the top, windows and dark panels set back between them
    lo = vec2(.23, .3); hi = vec2(.77, .88); trim = vec3(.07, .075, .07); deep = .24; frame = 0.; float back = step(.17, f.x) * step(f.x, .83), base_ = step(cell.y, min(2., floors * .2)), crown = step(floors - 1.5, cell.y), mid = back * (1. - max(base_, crown));
    vec3 panel = mix(tone * .5, vec3(.09, .085, .07), step(.6, fract(seed * 11.))); wall = mix(wall, panel * (.85 + .3 * step(.5, abs(fract(f.x * 3.) - .5) * 2.)), mid * mix(.4, .92, seen));
    bump.x += closeUp * (smoothstep(.02, 0., abs(f.x - .17)) - smoothstep(.02, 0., abs(f.x - .83))) * -1.1; wall *= 1. + .12 * max(base_, crown);
  } else if (style < 10.5) { // brick lofts: wide windows with many small panes
    lo = vec2(.1, .2); hi = vec2(.9, .86); trim = vec3(.05, .06, .055); deep = .2; bars = 2.; float slab = step(.93, f.y) * step(.4, fract(seed * 9.)) * seen; wall = mix(wall, vec3(.42, .4, .37), slab);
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
  bool hole = hi.x > lo.x && height > 0.; float glass = 0.; vec3 pane = vec3(0.);
  if (hole && height > floors * fh - .25) hole = false;
  float grime = .86 + .18 * fbm(at * .35 + seed * 50.), streak = hole ? smoothstep(lo.y, lo.y - .35, f.y) * smoothstep(.36, .1, abs(f.x - .5)) * vnoise(vec2(at.x * 9., 3.)) : 0.;
  wall *= grime * (1. - .22 * streak * closeUp) * (.66 + .34 * smoothstep(-.4, 3., height)) * mix(1., .8, uWet * step(style, 2.5));

  if (hole) {
    vec2 m = f * size, L = lo * size, H = hi * size, e = pw * size * .6 + 1e-4;
    vec2 a = smoothstep(L - e, L + e, m) * (1. - smoothstep(H - e, H + e, m)); float in_ = a.x * a.y * mix(1., arch, seen);
    float rim = frame > 0. ? step(L.x - frame, m.x) * step(m.x, H.x + frame) * step(L.y - frame * (door > .5 ? 0. : 1.), m.y) * step(m.y, H.y + frame) : 0.;
    if (rim > .5) { wall = mix(wall, trim * (.85 + .15 * grime), seen); bump = vec3(0., 0., 1.); sRough = .6; bump.y += closeUp * smoothstep(.02, 0., abs(m.y - H.y - frame)) * .8; }
    // Follow the line of sight to the glass, which sits back in the wall. On the way it may meet the side of the opening.
    vec2 go = look.xy / look.z, q = m - go * deep; vec2 over = max(L - q, q - H); float depthK = seen * step(dist, 130.);
    if (depthK < .5) { q = m; over = vec2(-1.); }
    vec2 s = q + sun.xy / max(sun.z, .02) * deep; float shade = sun.z < 0. ? 0. : smoothstep(-.03, .03, min(min(s.x - L.x, H.x - s.x), min(s.y - L.y, H.y - s.y)));
    if (max(over.x, over.y) > 0.) { // the side of the opening
      vec3 rev = (style < 1.5 && style > .5 && door < .5 ? wall : trim * .8) * .62; if (in_ < .5) rev = wall; else if (over.x > over.y) bump = vec3(-sign(q.x - m.x), 0., .05); else bump = vec3(0., -sign(q.y - m.y), .05);
      wall = mix(wall, rev, in_);
    } else {
      vec2 w = H - L, u = (q - L) / w; float stile = .045; vec2 b = min(q - L, H - q); float wood = 0.;
      if (door > .5 && door < 1.5) { // a panelled door with a pane on top
        float above = smoothstep(w.y - .5, w.y - .48, q.y - L.y); vec2 pn = abs(fract(vec2(u.x * 2., (q.y - L.y) / (w.y - .5) * 2.5)) - .5); float inset = step(pn.x, .34) * step(pn.y, .36);
        wood = 1. - above * step(.05, min(b.x, b.y)); vec3 paint_ = awning(fract(seed * 53. + r1)) * 1.2 + .015; pane = paint_ * (1. - .3 * inset * closeUp); float knob = 1. - smoothstep(.035, .045, length(q - vec2(H.x - .12, L.y + 1.02))); pane = mix(pane, vec3(.6, .45, .16), knob);
        wall = mix(wall, pane, in_ * wood); if (wood > .5 && in_ > .5) { bump = vec3(0., 0., 1.); sRough = .32; }
      } else {
        float cross_ = 1.; if (bars > 1.5) cross_ = step(.016, (.5 - abs(fract((q.x - L.x) / .46) - .5)) * .46) * step(.016, (.5 - abs(fract((q.y - L.y) / .52) - .5)) * .52); else if (bars > .5) cross_ = step(.05, abs(fract(q.x / bay * 2.) - .5) * bay * .5); else if (style > 2.5 && style < 3.5) stile = .0; else if (bars > 1.5) { } else if (shop * ground > .5) stile = .035;
        else { float mid = abs(u.y - .5) * w.y; cross_ = step(.028, mid); if (style < 1.5 || fract(seed * 41.) > .5) cross_ *= step(.013, abs(fract(u.x * (style < .5 ? 2. : 2.)) - .5) * w.x * .5); if (style > 1.5 && style < 8.5) cross_ *= step(.03, abs(u.x - .5) * w.x); if (fract(seed * 19.) > .6 && style < 2.5) cross_ *= step(.011, abs(fract(u.y * 4.) - .5) * w.y * .25); }
        wood = 1. - step(stile, min(b.x, b.y)) * mix(1., cross_, closeUp); vec3 lac = style < 2.5 ? mix(vec3(.62, .61, .57), vec3(.03, .035, .035), step(style > .5 && style < 1.5 ? .72 : .55, fract(seed * 71.))) : vec3(.06);
        wall = mix(wall, lac * mix(.5, 1., shade), in_ * wood); if (wood > .5 && in_ > .5) { bump = vec3(0., 0., 1.); sRough = .5; }
      }
      glass = in_ * (1. - wood);
      if (glass > .01) {
        // Behind the glass: a curtain or a blind close by, then the room. In front: whatever the pane mirrors.
        vec3 d = normalize(vec3(-look.xy, -look.z)); float lit = step(1. - (style > 2.5 ? .42 : .34) - shop * ground * .7, r1 * .98 + .01), sh = shop * ground;
        vec2 span_ = sh > .5 ? vec2(bay * 3., fh) : size; vec2 o = sh > .5 ? vec2(mod(cell.x, 3.) * bay, 0.) : vec2(0.); float who = sh > .5 ? h21(vec2(floor(cell.x / 3.), seed)) : r2;
        vec3 inside = seen > .2 && dist < 110. ? room(q + o, span_, d, sh > .5 ? 6. : 3.6, who, sh) : vec3(.4, .36, .3); float drape_ = 0.; vec3 cloth = mix(vec3(.72, .68, .6), vec3(.4, .3, .26), step(.75, fract(r2 * 9.)));
        if ((style < 2.5 || style > 8.5) && sh < .5) { vec2 k = q - go * .1; float open_ = .16 + .3 * fract(r2 * 5.); vec2 ku = (k - L) / w; if (r2 > .35) drape_ = step(open_, .5 - abs(ku.x - .5)) < .5 ? 1. : 0.; if (r1 > .62) drape_ = max(drape_, step(1. - .75 * fract(r1 * 11.), ku.y)); cloth *= .72 + .28 * sin(k.x * 70. + sin(k.y * 3.)); if (r1 > .62 && ku.y > 1. - .75 * fract(r1 * 11.)) cloth = vec3(.7, .67, .58) * (.8 + .2 * step(.25, fract(k.y / .05))); }
        float day = (1. - uNight) * mix(.03, .15, sh); vec3 warm = mix(vec3(1., .62, .3), vec3(.85, .92, 1.), step(.7, r2) * step(2.5, style));
        vec3 seenIn = mix(inside, cloth, drape_) * (day * mix(vec3(1.), uLow + .3, .5) * (drape_ > .5 ? 5. * (.35 + .65 * shade) : 1.) + lit * uNight * warm * (sh > .5 ? 1.5 : .95) + sh * .15 * (1. - uNight) * vec3(1., .85, .66));
        vec3 gn = normalize(vec3((h21(cell + 3.) - .5) * .02 + (vnoise(q * 1.3 + cell * 5.) - .5) * .008, (h21(cell + 9.) - .5) * .014 + (vnoise(q * 1.2 + 40.) - .5) * .008, 1.)), mir = reflect(-look, gn);
        vec3 back = mirrored(normalize(T * mir.x + vec3(0., mir.y, 0.) + N * mir.z), seed * 40.); float fres = mix(style > 2.5 && style < 3.5 ? .36 : sh > .5 ? .1 : .17, 1., pow(1. - clamp(look.z, 0., 1.), 4.5));
        vec3 dyedGlass = style > 2.5 && style < 3.5 ? tone * 1.6 + .25 : vec3(1.);
        sGlow = (seenIn * (1. - fres) * mix(vec3(1.), tone * 1.5 + .1, style > 2.5 && style < 3.5 ? .7 : 0.) + back * fres * dyedGlass) * glass; pane = vec3(.012); wall = mix(wall, pane, glass); sRough = mix(sRough, .3, glass); sMetal *= 1. - glass; if (glass > .5) bump = vec3(0., 0., 1.);
      }
    }
  }
  bump = normalize(bump); vec3 sNormal = normalize((viewMatrix * vec4(T * bump.x + vec3(0., bump.y, 0.) + N * bump.z, 0.)).xyz);
  diffuseColor.rgb = wall;
`;

/** House fronts. */
export function front() {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, envMapIntensity: 0.6 });
  return patch(m, 'front', [
    'attribute vec4 tint; attribute vec2 grid; attribute vec4 info; varying vec4 vTint; varying vec2 vGrid; flat varying vec4 vInfo; flat varying vec3 vWallN;',
    'vTint = tint; vGrid = grid; vInfo = info; vWallN = normal;',
  ], [`varying vec4 vTint; varying vec2 vGrid; flat varying vec4 vInfo; flat varying vec3 vWallN;\n${FRONT_PARTS}`, FRONT, 'normal = sNormal;']);
}

const RIPPLES = /* glsl */ `
  { float d = length(vViewPosition); vec2 p = vSpot; float t = uTime;
    vec2 g = vec2(vnoise(p*.5+vec2(t*.5,t*.2)) - vnoise(p*.5+vec2(.6+t*.5,t*.2)), vnoise(p*.5+vec2(t*.5,t*.2)) - vnoise(p*.5+vec2(t*.5,.6+t*.2)));
    g += .6 * (vec2(vnoise(p*1.7-vec2(t*.7,0.)), vnoise(p*1.7+vec2(9.,t*.8))) - .5) * (1. - smoothstep(20., 160., d));
    normal = normalize(normal + (viewMatrix * vec4(g.x, 0., g.y, 0.)).xyz * .28 / (1. + d * .004)); }`;

/** The colour of open water: deep from above, the sky at a low angle. Near and far water share it, so no edge shows between them. */
export const WATER_COLOUR = /* glsl */ `
vec3 waterColour(float down, vec3 air) { return mix(vec3(.05, .13, .155) * (air.r + air.g + air.b) * .42, air * .74, pow(1. - clamp(down, 0., 1.), 3.2)); }`;
export function water() {
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -14 });
  const shaded = (s: string) => s.replace('#include <opaque_fragment>', `outgoingLight = waterColour(dot(normalize(vViewPosition), normal), fogColor) + reflectedLight.directSpecular * .8;\n#include <opaque_fragment>`);
  return patch(m, 'water', [
    'attribute vec4 tint; varying vec4 vTint; varying vec2 vSpot;', 'vTint = tint; vSpot = (modelMatrix * vec4(position, 1.)).xz;',
  ], [`varying vec4 vTint; varying vec2 vSpot;\n${WATER_COLOUR}`, 'float sRough = .2, sMetal = 0.; vec3 sGlow = vec3(0.);', RIPPLES], shaded);
}

/** Trunks and branches. */
export function bark() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 0.3 });
  return patch(m, 'bark', ['attribute vec2 skin; varying vec2 vSkin;', 'vSkin = skin;'], ['varying vec2 vSkin;',
    'float sRough = .95, sMetal = 0.; vec3 sGlow = vec3(0.); Skin k = skinOf(13, vSkin, 1.1); diffuseColor.rgb = vColor.rgb * mix(vec3(1.), k.rel, .9);',
    'normal = normalize(frameOf(-vViewPosition, normal, vSkin) * vec3(k.n * 1.2 * (1. - smoothstep(20., 60., length(vViewPosition))), 1.));']);
}

/** Cars: paint under clear varnish, dark glass, rubber, chrome and lamps, told apart by the part number of each point. */
export function carPaint(kind: number) {
  const S = SHAPES[kind], n = (v: number) => v.toFixed(4), L = S.long, z = (t: number) => n((t - 0.5) * L);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1 });
  // Between the side windows there are dark posts, and the gaps around the doors are below them.
  const posts = S.posts.map((t) => `smoothstep(.0055, .0045, abs(t - ${n(t)}))`).concat('0.').reduce((a, b) => `max(${a}, ${b})`);
  const gaps = [S.w0 + 0.035, ...(S.posts.length ? S.posts : [S.last + 0.01]), Math.min(S.last, S.axles[1] - 0.06)].map((t) => `1. - smoothstep(.003, .007, abs(vAt.z - ${z(t)}))`).reduce((a, b) => `max(${a}, ${b})`);
  return patch(m, `car${kind}`, [
    'attribute float part; attribute vec2 cab; varying float vPart; varying vec3 vAt, vOwn; varying vec2 vCab;', 'vPart = part; vAt = position; vCab = cab; vOwn = color;',
  ], ['varying float vPart; varying vec3 vAt, vOwn; varying vec2 vCab;', /* glsl */ `
    float sRough = .5, sMetal = 0., pane = 0., lack = 0.; vec3 sGlow = vec3(0.); vec3 c = vColor.rgb; float part = floor(vPart + .5), distC = length(vViewPosition), sharp = .003 + distC * .0007;
    #define BAND(v, a, b) (smoothstep(a - sharp, a + sharp, v) * (1. - smoothstep(b - sharp, b + sharp, v)))
    if (part == 1.) {
      vec2 hub = vec2(${z(S.axles[0])}, ${z(S.axles[1])}); float arch = ${n(S.wheel + 0.05)}, r = min(length(vAt.zy - vec2(hub.x, ${n(S.wheel)})), length(vAt.zy - vec2(hub.y, ${n(S.wheel)})));
      if (vAt.y < 1.1 && r < arch) discard;
      lack = 1.; sRough = .34; sMetal = .22; float near_ = 1. - smoothstep(12., 34., distC);
      float gap = abs(vAt.x) > .6 && vAt.y > .34 ? ${gaps} : 0.; if (abs(vAt.x) > .6) gap = max(gap, (1. - smoothstep(.003, .007, abs(vAt.y - .36))) * step(${z(S.w0 + 0.035)}, vAt.z) * step(vAt.z, ${z(S.axles[1] - 0.06)}));
      float hood = (1. - smoothstep(.004, .008, abs(abs(vAt.x) - ${n(S.wide * 0.41)}))) * step(vAt.z, ${z(S.w0)}) * step(${n(S.nose - 0.02)}, vAt.y); gap = max(gap, hood * .8);
      c *= 1. - .82 * gap * near_;
      float wide = abs(vAt.x) / ${n(S.wide / 2)}, front_ = -vAt.z - ${n(L / 2)}, back = vAt.z - ${n(L / 2)};
      float sill = max(1. - smoothstep(${n(S.sill)} - .01, ${n(S.sill)} + .01, vAt.y), ${S.sill > 0.3 && kind < 4 ? 'smoothstep(arch + .055, arch + .045, r)' : '0.'});
      c = mix(c, vec3(.022), sill); sRough = mix(sRough, .7, sill); sMetal *= 1. - sill; lack *= 1. - sill;
      float mud = smoothstep(.6, .2, vAt.y) * vnoise(vAt.zy * 9.); c = mix(c, vec3(.15, .14, .12), mud * .3); sRough += mud * .4; lack *= 1. - mud * .6;
      if (front_ > -.62) {
        float y = vAt.y - ${n(S.nose)}, on = smoothstep(-.6, -.45, front_), lamp_ = BAND(y, -.15, -.05 + wide * .012) * smoothstep(.56 - sharp, .56 + sharp, wide) * on, in_ = BAND(y, -.138, -.066 + wide * .012) * smoothstep(.59, .6, wide);
        float grille = BAND(y, -.07 - ${n(S.grille)}, -.06) * (1. - smoothstep(.54 - sharp, .54 + sharp, wide + (y + .1) * -.25)) * step(-.3, front_), low_ = BAND(vAt.y, ${n(S.sill + 0.02)}, ${n(S.sill + 0.1)}) * (1. - smoothstep(.7, .71, wide)) * step(-.3, front_);
        c = mix(c, vec3(.01) + .05 * step(.55, fract(y * 26.)) * (1. - smoothstep(6., 20., distC)), grille); c = mix(c, vec3(.012), max(low_, lamp_)); float hard = max(max(grille, lamp_), low_); sRough = mix(sRough, .22, hard); lack = mix(lack, .5, hard); sMetal *= 1. - hard;
        sGlow += lamp_ * in_ * (vec3(.9, .95, 1.) * (.1 + .35 * smoothstep(-.098, -.09, y) * smoothstep(-.074, -.082, y)) + vec3(1., .93, .8) * uNight * 3.);
      } else if (back > -.5) {
        float y = vAt.y - ${n(S.tail)}, tall = ${n(S.lamps)}, lamp_ = BAND(y, -.19 - tall, -.085) * smoothstep(${S.lamps > 0.15 ? '.86' : '.6'} - sharp, ${S.lamps > 0.15 ? '.86' : '.6'} + sharp, wide) * smoothstep(-.32 - sharp, -.32 + sharp, back);
        ${S.lamps < 0.15 ? 'lamp_ = max(lamp_, BAND(y, -.125, -.105) * step(-.3, back) * .8);' : ''}
        c = mix(c, vec3(.2, .008, .007), lamp_); sRough = mix(sRough, .16, lamp_); sMetal *= 1. - lamp_; sGlow += lamp_ * vec3(.8, .025, .02) * (.045 + .05 * step(.5, fract(y * 30.)) + uNight * 1.1);
        c *= 1. - .75 * (1. - smoothstep(.003, .007, min(abs(y + ${n(S.lamps > 0.15 ? 0.6 : 0.42)}), abs(wide - .8) + step(y, -.4)))) * step(wide, .81) * near_; // the edge of the boot
        float bumper = BAND(vAt.y, ${n(S.sill)}, ${n(S.sill + 0.07)}) * step(-.3, back); c = mix(c, vec3(.02), bumper); lack *= 1. - bumper;
      }
    } else if (part == 4.) {
      // The windows: at the sides below the edge of the roof, and in front and behind between the posts.
      float v = vCab.x, t = vCab.y, e = sharp * .8, flank = (1. - smoothstep(.43 - e, .43 + e, v)) * smoothstep(.055, .055 + e * 2., v) * smoothstep(${n(S.w0 + 0.03)}, ${n(S.w0 + 0.034)}, t) * (1. - smoothstep(${n(S.last)}, ${n(S.last + 0.004)}, t));
      float ahead = smoothstep(.56 - e, .56 + e, v) * smoothstep(${n(S.w0 + 0.002)}, ${n(S.w0 + 0.006)}, t) * (1. - smoothstep(${n(S.w1 - 0.012)}, ${n(S.w1 - 0.006)}, t));
      float behind = smoothstep(.57 - e, .57 + e, v) * smoothstep(${n(S.r0 + (S.r1 - S.r0) * 0.12)}, ${n(S.r0 + (S.r1 - S.r0) * 0.16)}, t) * (1. - smoothstep(${n(S.r1 - (S.r1 - S.r0) * 0.2)}, ${n(S.r1 - (S.r1 - S.r0) * 0.14)}, t))${kind === 4 ? ' * 0.' : ''};
      float post = flank * ${posts}; pane = max(max(flank, ahead), behind) * (1. - post); lack = 1.; sRough = .34; sMetal = .22;
      float rim = smoothstep(.02, .045, v) * (1. - smoothstep(.45, .47, v)) * smoothstep(${n(S.w0 + 0.02)}, ${n(S.w0 + 0.03)}, t) * (1. - smoothstep(${n(S.last + 0.004)}, ${n(S.last + 0.01)}, t));
      c = mix(c, vec3(.014), max(rim, post)); sMetal *= 1. - rim;
      // Behind the glass it is dark, apart from what comes in through the other windows.
      vec3 cabin = vec3(.012, .013, .015) + .035 * uLow * smoothstep(.1, .4, v) * flank; c = mix(c, cabin, pane); sRough = mix(sRough, .07, pane); sMetal *= 1. - pane;
    } else if (part == 3.) { c = vOwn * .75; sRough = .3; sMetal = .85; } else { c = vOwn; sRough = .85; }
    diffuseColor.rgb = c;`,
  // Varnish and glass mirror the street, more so at a low angle. Tinted glass takes the blue out of the sky.
  `if (lack + pane > .01) { vec3 vw = normalize(vViewPosition), rw = normalize((vec4(reflect(-vw, normal), 0.) * viewMatrix).xyz), mi = mirrored(rw, 3.); float to = 1. - max(dot(vw, normal), 0.), grey_ = grey(mi); sGlow += mix(mi, vec3(grey_), .35 * pane) * mix(lack * mix(.04, .6, pow(to, 5.)), mix(.07, .75, pow(to, 4.)), pane) * .85; }`]);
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
