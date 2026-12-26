import * as THREE from 'three';
import { SHOP_HEAD } from '../shared/types';
import { cover } from './cover';
import { DOME } from './heaven';
import { MIRROR, mirrors } from './mirror';
import { mats } from './textures';

// A new shader costs most when it first draws. Share one program across materials by passing differences as uniforms.
// The card can copy a function at every call, so choose the arguments first and call a large function just once.

// Every surface is a scanned material (scene/textures.ts) that a shader tints, wears down and varies from place to place.
// Windows, doors and shop fronts are not models: the shader follows your line of sight into the wall.

/** Shared by all shaders, changed once a frame. */
export const world = {
  time: { value: 0 },
  /** The time in the last frame. */ was: { value: 0 },
  /** From where a point lies in front of the camera now to where it was in the last picture. */ back: { value: new THREE.Matrix4() },
  /** How far the scanned plants have taken the place of the simple trees: from 0 to 1, then 2. */ come: { value: 0 },
  /** Leaves closer to the camera than this many metres make room for the view: see rider.ts. */ clear: { value: 0 },
  /** From the rider's chest to the lens, in camera space. */ path: { value: new THREE.Vector3() },
  night: { value: 0 },
  wet: { value: 0 },
  snow: { value: 0 },
  /** Towards the sun, and the colours of the sky, for reflections in glass. */
  sun: { value: new THREE.Vector3(0, 1, 0) },
  sunColour: { value: new THREE.Color() },
  top: { value: new THREE.Color() },
  low: { value: new THREE.Color() },
  /** The picture of the sky with its clouds, for whatever mirrors it. */
  sky: { value: null as THREE.Texture | null },
  /** 1 where pavements are laid with slabs and roofs with tiles, 0 for poured concrete and shingles. */
  old: { value: 0 },
  /** The colour of the setts on old squares. */
  stone: { value: new THREE.Color() },
  /** How many fallen leaves lie around, 0 to 1. */
  fall: { value: 0 },
};

/** Right before the camera a plant can make room, point by point. */
const ROOM = 'if (vViewPosition.z < uClear && sift_() >= smoothstep(uClear - 1.3, uClear, length(vViewPosition))) discard;';

// A trunk at the edge stays solid. Soften only the strip between lens and rider, wherever the chase camera swings.
// Use the same grain at every depth, or a second layer of leaves or the back of a trunk would fill the gaps.
const RIDER = /* glsl */ `
  if (vViewPosition.z < uPath.z && uClear > 0.) {
    float t = vViewPosition.z / uPath.z;
    vec2 off = vViewPosition.xy - t * uPath.xy;
    float side = length(off * vec2(1., .52));
    float fade = smoothstep(0., .4, uPath.z - vViewPosition.z) * (1. - smoothstep(.32, .78, side));
    if (sift_() >= 1. - fade) discard;
  }`;

/** Only for the colour pass. Even an invisible branch still shades the street. */
export function makeRoom<M extends THREE.Material>(m: M, wood = false): M {
  if (m.userData.plant) return m;
  const old = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + (wood ? '/stem' : '/leaves');
  m.userData.plant = true;
  m.onBeforeCompile = function (s, renderer) {
    old.call(this, s, renderer);
    s.uniforms.uClear = world.clear;
    s.uniforms.uPath = world.path;
    const at = '#include <clipping_planes_fragment>';
    s.fragmentShader = 'uniform float uClear; uniform vec3 uPath;\n' + s.fragmentShader.replace(at, at + '\n' + (wood ? '' : ROOM) + RIDER);
  };
  return m;
}

export const NOISE = /* glsl */ `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03+17.; a *= .5; } return s; }
`;

const SKIN = /* glsl */ `${DOME}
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
/** What curved lacquer mirrors: the same street, but nothing in it has a sharp edge, and below the horizon lies the road. */
vec3 street_(vec3 r) {
  float flat_ = length(r.xz) + 1e-3, high = r.y / flat_; vec2 d = r.xz / flat_;
  float roof = .2 + .5 * vnoise(d * 2.1 + 9.) + .16 * vnoise(d * 6.7 + 3.);
  vec3 sky = lxSkyAt(r, 1.5);
  vec3 front = mix(vec3(.17, .14, .11), vec3(.27, .25, .21), vnoise(d * 3.4 + 21.)) * (uLow + .15) * (.6 + .3 * vnoise(d * 4. + 5.)) * (1. - .6 * uNight), road = vec3(.13, .13, .135) * (uLow + uSunColour * .25 + .1);
  vec3 all = mix(front, sky, smoothstep(roof - .16, roof + .2, high));
  return mix(road, all, smoothstep(-.12, .07, high)) + uSunColour * pow(max(dot(r, uSun), 0.), 900.) * 14.;
}
`;

const shared = () => ({ uTime: world.time, uNight: world.night, uWet: world.wet, uSun: world.sun, uSunColour: world.sunColour, uTop: world.top, uLow: world.low, uLxSky: world.sky, uOld: world.old, uStone: world.stone, uFall: world.fall, ...mats, ...cover });

export function patch(m: THREE.MeshStandardMaterial, key: string, vertex: [string, string], fragment: [string, string, string], last = (s: string) => s, own: Record<string, THREE.IUniform> = {}) {
  const glass = fragment[1].includes('mirrored(');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared(), glass && mirrors, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vertex[0]}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex[1]}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime, uNight, uWet;\n${NOISE}\n${SKIN}\n${glass ? MIRROR : ''}\n${fragment[0]}`)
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

export { surface } from './ground';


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
vec3 cloth_(float k) { return k < .25 ? vec3(.03,.035,.045) : k < .46 ? vec3(.065,.115,.16) : k < .62 ? vec3(.18,.19,.12) : k < .77 ? vec3(.26,.08,.05) : k < .88 ? vec3(.38,.23,.12) : vec3(.54,.48,.38); }
#define PUT(colour, much) o = mix(o, vec4(colour, 1.), much)
float limb_(vec2 p, vec2 a, vec2 b, float r, float s) { vec2 d = b - a, q = p - a; return 1. - smoothstep(-s, s, length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r); }
/** In profile, facing right. The standing figure is behind a counter. */
void guest_(inout vec4 o, vec2 p, float k, float s, bool staff) {
  if (abs(p.x - .1) > .5 + s || p.y > 1.6 + s) return;
  float a = fract(k * 13.), b = fract(k * 9.), pose = fract(k * 31.);
  vec3 top = cloth_(k) * .58, skin = mix(vec3(.4,.23,.14), vec3(.11,.06,.04), b), hair = mix(vec3(.018,.012,.01), vec3(.18,.09,.045), a * a);
  if (p.y < .7 + s && !staff) {
    vec2 knee = vec2(.36,.52), foot = vec2(.22 + .27 * b,.07);
    PUT(vec3(.038,.045,.06), limb_(p, vec2(0.,.54), knee, .078, s));
    PUT(vec3(.03), max(limb_(p, knee, foot, .055, s), limb_(p, foot, foot + vec2(.14,-.03), .04, s)));
  }
  if (p.y < .4 - s) return;
  vec2 shoulder = vec2(.28 * a - .1, 1. + .14 * b), head = shoulder + vec2(.035 + .09 * a,.23 - .055 * a);
  vec2 elbow = vec2(.06 + .17 * pose,.81), hand = pose > .72 ? head + vec2(.1,-.085) : vec2(.4,.805 + .08 * pose);
  PUT(skin, limb_(p, shoulder, head, .058, s));
  PUT(top, limb_(p, vec2(-.025,.61), shoulder, .125 + .03 * b, s));
  vec2 h = p - head; h.x += h.y * (.23 - a * .48);
  PUT(skin, max(oval_(h, vec2(.092,.123), s), oval_(h - vec2(.084,-.014), vec2(.036,.023), s)));
  PUT(hair, max(oval_(h - vec2(-.016,.064), vec2(.109,.083), s), oval_(h + vec2(.077,.024), vec2(.057, b < .4 ? .19 : .082), s)));
  if (a > .74) PUT(hair, oval_(h + vec2(.13,-.08), vec2(.063,.067), s));
  PUT(top * 1.45, max(limb_(p, shoulder, elbow, .062, s), limb_(p, elbow, hand, .041, s)));
  PUT(skin, oval_(p - hand, vec2(.046,.036), s));
}
/** A case with recessed shelves. Spines, jars and cartons have different outlines. */
vec3 goods_(vec2 p, float k, float s, bool books) {
  float pitch = (books ? .31 : .39) + .1 * k, row = floor(p.y / pitch), y = fract(p.y / pitch);
  float u = (p.x + row * .31) / (books ? .066 : .138), one = h21(vec2(floor(u), row + k * 17.));
  float batch = h21(vec2(floor(u / 3.), row + k * 41.));
  float h = books ? .55 + .4 * one : .48 + .4 * batch, x = abs(fract(u) - .5);
  float wide = books ? .45 : .41 - .23 * step(.55, batch) * smoothstep(h - .19, h - .12, y);
  float on = step(.13, batch) * step(.1, one) * step(x, wide) * step(y, h);
  vec3 stock = cloth_(books ? one : batch) * (.65 + .42 * one + .42 * step(abs(y - h * .68), books ? .035 : .12));
  vec3 c = mix(vec3(.042,.029,.021), stock, on) * (.68 + .4 * y - .31 * x);
  c = mix(c, vec3(.25,.15,.085), step(y,.075));
  return mix(c, vec3(.165,.12,.085), smoothstep(.014,.066,s));
}
/** The first row starts on either side of the entrance. The second can have a counter across the back. */
vec4 stands_(float kind, vec2 p, bool rear, float r, float s, float aisle, float span, vec3 wood) {
  vec4 o = vec4(0.); float y = p.y, a = fract(r * 17.), b = fract(r * 31.);
  // 1 dining, 2 retail, 3 clothes, 4 reception, 5 cafe, 6 bar, 7 books, 8 salon, 9 gallery, 10 groceries, 11 bicycles.
  if (kind == 11. && rear) kind = 4.; // Service counter behind the bikes.
  bool counter = rear && kind >= 4. && kind <= 6., dining = kind == 1. || kind == 5. || kind == 6., books = kind == 7.;
  if (y > (dining && !counter ? 4.6 : 2.24) + s) return o;
  float x, w, k, j;
  if (counter) {
    float halfW = min(span * .46, 1.45 + b);
    x = (p.x - span * .5) * (a < .5 ? -1. : 1.) + (span * .5 - halfW) * .61;
    if (abs(x) > halfW + s || y > 2. + s) return o;
    if (y < 1.025) {
      vec3 front = wood * (.74 + .23 * step(.065,fract(x * 8.))) * (.46 + .54 * smoothstep(.78,1.,1. - abs(y - .55) * .53));
      return vec4(y > .96 ? vec3(.55,.42,.28) : front, 1.);
    }
    w = span; k = a; j = b;
  } else {
    // In a narrow shop the aisle ends at a single display against the back.
    float gap = rear ? .58 : .76, run = (p.x < aisle ? aisle : span - aisle) - gap, fromDoor = abs(p.x - aisle) - gap;
    if (rear && span < 3.85) { run = span; fromDoor = p.x; }
    if (fromDoor < 0. || run < .68) return o;
    float pitch = kind == 11. ? 2.2 : (dining ? 1.83 : 1.44) + .91 * fract(r * 13. + (rear ? .49 : 0.));
    w = run / max(1., floor(run / pitch + .24));
    float u = fromDoor / w;
    k = h21(vec2(floor(u) + (p.x < aisle && run < span ? 7. : 0.) + (rear ? 13. : 0.),r * 57.)); j = fract(k * 21.);
    x = (fract(u) - .5) * w + (k - .5) * clamp(w - 1.78,0.,.65);
  }
  float ax = abs(x), rise = kind == 6. ? .23 : 0., seat = .49 + .1 * b;
  bool solo = w < 1.68;
  float dx = solo ? (j < .5 ? x : -x) + .23 : seat - ax;
  // One profile per half table. Only evaluate the figure on this side.
  vec2 person = vec2(0.); float suit = -1.;
  if (counter) {
    person = vec2(.47 - x, y - (kind == 4. ? .08 : .41)); if (b > .17) suit = a;
  } else if (dining) {
    if (w < 1.07) return o;
    if (y > 1.79) {
      if (j < .25 || (rear && a < .6)) return o;
      float dy = y - (2.06 + .42 * b + .13 * j);
      PUT(vec3(.024), slab_(vec2(x,dy - 1.3), vec2(.009,1.3), s));
      float shade = a < .45 ? oval_(vec2(x,dy), vec2(.115,.154), s) : slab_(vec2(x,dy), vec2(.162 - dy * .52,.105), s);
      PUT(dy > -.05 && a > .45 ? wood * .48 : vec3(3.8,2.55,1.35), shade);
      return o;
    }
    y -= rise; person = vec2(dx,y);
    float guest = solo || x < 0. ? k : fract(k * 7.7);
    if (guest > .24 + .26 * a) suit = fract(guest * 13.7);
  } else if (kind == 8. && !rear && k > .27) { person = vec2(x,y - .11); suit = j; }
  if (suit >= 0.) guest_(o, person, suit, s, counter && kind != 4.);
  if (counter) {
    vec2 q = vec2(x + .35, y - 1.025);
    if (kind == 5.) { // Espresso machine, group heads, cups and a grinder.
      PUT(vec3(.12), slab_(q - vec2(0.,.21), vec2(.42,.21), s));
      PUT(vec3(.52,.47,.39), slab_(q - vec2(0.,.35), vec2(.45,.12), s));
      PUT(vec3(.03), slab_(vec2(abs(q.x) - .19,q.y - .22), vec2(.075,.055), s));
      PUT(vec3(.8,.74,.62), slab_(vec2(abs(q.x) - .19,q.y - .064), vec2(.06,.064), s));
      PUT(vec3(.07), slab_(q - vec2(.61,.19), vec2(.09,.19), s));
      PUT(wood, slab_(q - vec2(.61,.5), vec2(.08 + .28 * (q.y - .38),.13), s));
    } else if (kind == 6.) {
      PUT(vec3(.57,.34,.11), max(slab_(vec2(abs(q.x) - .19,q.y - .18), vec2(.034,.18), s), slab_(q - vec2(0.,.34), vec2(.29,.038), s)));
      PUT(vec3(.085), slab_(vec2(abs(q.x) - .11,q.y - .395), vec2(.034,.11), s));
    } else PUT(vec3(.028), max(slab_(q - vec2(0.,.25), vec2(.28,.17), s), slab_(q, vec2(.036,.14), s)));
  } else if (dining) {
    float tableX = solo ? dx - .44 : x;
    if (rise > .0) PUT(wood, slab_(vec2(dx,y - .02), vec2(.19,.024), s));
    PUT(wood, slab_(vec2(dx,y - .445), vec2(.21,.029), s));
    PUT(wood * .67, slab_(vec2(dx + .19,y - .69), vec2(rear && b > .5 ? .067 : .024,.27 + .15 * a), s));
    PUT(wood, slab_(vec2(abs(dx) - .17,y - .19), vec2(.021,.25 + rise), s));
    PUT(vec3(.026), slab_(vec2(tableX,y - .32), vec2(.036,.4 + rise), s));
    PUT(wood * 1.6, slab_(vec2(tableX,y - .74), vec2(solo ? .26 : seat - .16,.029), s));
    PUT(vec3(.76,.69,.55), slab_(vec2(tableX + .2 * j - .1,y - .823), vec2(.042,.055), s));
  } else if (kind == 2. || books || kind == 10.) {
    float halfW = min(w * .45, .51 + .38 * j), h = rear ? 1.41 + .79 * k : .5 + .42 * k;
    if (ax > halfW + s || y > h + .47 + s) return o;
    if (y <= h) {
      vec3 stock = wood;
      if (rear && ax < halfW - .045 && y < h - .05) stock = goods_(vec2(x,y), k, s, books);
      else stock *= .63 + .34 * smoothstep(.0,.14,h - y) + .26 * step(halfW - .056,ax);
      return vec4(y > h - .046 ? wood * 1.8 : stock, 1.);
    }
    if (rear) return o;
    float pitch = kind == 10. ? .17 : .26, u = (x + halfW) / pitch, v = h21(vec2(floor(u),k * 9.)), off = (fract(u) - .5) * pitch;
    if (v > .16 && u >= 0. && (floor(u) + 1.) * pitch <= halfW * 2.) {
      if (books) {
        PUT(cloth_(v), slab_(vec2(off,y - h - .155), vec2(.106,.155), s));
        PUT(vec3(.74,.65,.49), slab_(vec2(off,y - h - .225), vec2(.073,.018), s));
      } else if (kind == 2.) {
        float tall = .14 + .29 * v;
        PUT(cloth_(j) * (.93 - off * 2.), slab_(vec2(off,y - h - tall * .5), vec2(.093,tall * .5), s));
        PUT(vec3(.62,.55,.42), slab_(vec2(off,y - h - tall * .63), vec2(.085,.048), s));
      } else {
        PUT(mix(vec3(.2,.28,.055),vec3(.55,.14,.042),j) * (.65 + v), oval_(vec2(off,y - h - .065), vec2(.085,.072 + .035 * v), s));
      }
    }
  } else if (kind == 11.) {
    // A bike on a low plinth, with the aisle clear between the displays.
    if (w < 1.46) return o;
    vec2 q = vec2(x * (p.x < aisle ? 1. : -1.),y - .61) / min(1.,w * .49);
    if (q.y < 0.) return vec4(wood * (q.y > -.05 ? 1.6 : .7),1.);
    float radius = length(vec2(abs(q.x) - .54,q.y - .35));
    vec3 dark = vec3(.012), paint = j < .5 ? vec3(.74,.12,.024) : vec3(.015,.32,.35);
    PUT(dark, 1. - smoothstep(-s,s,abs(radius - .316) - .036));
    PUT(vec3(.31), 1. - smoothstep(-s,s,abs(radius - .285) - .008));
    vec2 hub = vec2(-.54,.35), crank = vec2(-.1,.31), seat = vec2(-.23,.79), head = vec2(.34,.88);
    PUT(dark, max(limb_(q,seat,vec2(-.27,.96),.02,s),limb_(q,head,vec2(.31,1.09),.021,s)));
    PUT(dark, max(slab_(q - vec2(-.28,.96),vec2(.135,.033),s),slab_(q - vec2(.36,1.09),vec2(.082,.027),s)));
    PUT(paint, max(limb_(q,hub,crank,.018,s),limb_(q,hub,seat,.018,s)));
    PUT(paint, max(limb_(q,seat,head,.025,s),limb_(q,seat,crank,.029,s)));
    PUT(paint, max(limb_(q,crank,head,.045,s),limb_(q,head,vec2(.54,.35),.027,s)));
    PUT(dark, oval_(q - crank,vec2(.093),s));
    PUT(vec3(.25), limb_(q,crank,crank + vec2(.11,-.11),.016,s));
    PUT(dark, slab_(q - crank - vec2(.11,-.11),vec2(.06,.017),s));
  } else if (kind == 3.) {
    // Some windows mix a rail with the figures. The two never occupy the same spot.
    if (rear == (p.x < aisle && a > .58 && span >= 3.85)) {
      vec3 top = cloth_(k), low_ = cloth_(j);
      float lean = (j - .5) * .21;
      PUT(wood, slab_(vec2(x,y - .09), vec2(.36,.09), s));
      x -= lean * clamp(y - .18,0.,.92); ax = abs(x);
      PUT(low_, slab_(vec2(ax - .09 - .07 * (.96 - y),y - .59), vec2(.052 + .025 * y,.41), s));
      if (j > .55) PUT(top * .8, slab_(vec2(x,y - .9), vec2(.19 + .24 * (1.1 - y),.25), s));
      PUT(top * .65, slab_(vec2(ax - .224 - .08 * (1.5 - y),y - 1.28), vec2(.05,.29), s));
      PUT(top * (1. - .23 * step(x,.0)), slab_(vec2(x,y - 1.29), vec2(.165 + .2 * abs(y - 1.2),.28), s));
      PUT(vec3(.62,.57,.5), max(slab_(vec2(x,y - 1.61), vec2(.05,.06), s), oval_(vec2(x,y - 1.76), vec2(.085,.125), s)));
    } else {
      float rail = min(.8,w * .42), hook = x * 11., fold = h21(vec2(floor(hook),r * 40.));
      PUT(vec3(.32), max(slab_(vec2(x,y - 1.74), vec2(rail,.017), s), slab_(vec2(ax - rail,y - .87), vec2(.017,.87), s)));
      if (ax < rail - .045 && fold > .1) {
        PUT(vec3(.16), slab_(vec2((fract(hook) - .5) * .09,y - 1.66), vec2(.009,.08), s));
        PUT(cloth_(fract(floor(hook * .31) * .3 + j)) * (.62 + .47 * fold), slab_(vec2(0.,y - 1.24 + .15 * fold), vec2(1.,.38 + .15 * fold), s));
      }
    }
  } else if (kind == 8.) { // Salon chair with a footrest, facing a lit mirror.
    if (rear) {
      float rim = max(ax - .42, abs(y - 1.52) - .64);
      PUT(rim > -.035 ? vec3(1.65,1.32,.94) : vec3(.24,.3,.32) * (.65 + .4 * step(.3,y - x)), 1. - smoothstep(-s,s,rim));
      PUT(wood, slab_(vec2(x,y - .46), vec2(.47,.46), s));
    } else {
      PUT(vec3(.32), max(slab_(vec2(x,y - .26), vec2(.052,.26), s), slab_(vec2(x - .23,y - .16), vec2(.29,.023), s)));
      PUT(vec3(.032), max(slab_(vec2(x,y - .49), vec2(.27,.09), s), slab_(vec2(x + .22,y - .78), vec2(.07,.29), s)));
    }
  } else if (kind == 9.) { // Glazed pots on plinths.
    float h = .66 + .43 * k, dy = y - h, belly = .12 + .1 * j;
    PUT(vec3(.57,.53,.45), slab_(vec2(x,y - h * .5), vec2(.3,h * .5), s));
    PUT(cloth_(j) * (1.35 - x * 2.), max(oval_(vec2(x,dy - .2), vec2(belly,.22), s), slab_(vec2(x,dy - .37), vec2(.076,.11 + .22 * k), s)));
  } else {
    if (ax > .48 + s || y > 1.61 + s) return o;
    PUT(wood, slab_(vec2(x,y - .24), vec2(.17,.24), s));
    float leaf = vnoise(vec2(x * 13., y * 9.) + k * 40.);
    PUT(vec3(.05,.13,.035) * (.6 + leaf), oval_(vec2(x,y - .95), vec2(.36,.52) * (.65 + .55 * leaf), s));
  }
  return o;
}
#undef PUT
// WARES in shared/locals.ts. Use the street map where it knows the shop.
float wares_(float k, float r) {
  if (k > .5) return k;
  float pick = fract(r * 23.);
  return pick < .22 ? 1. : pick < .38 ? 2. : pick < .53 ? 3. : pick < .65 ? 4. : 5. + floor((pick - .65) * (6. / .35));
}
/** A pool of light on the wall above each panel. */
vec3 panel_(vec2 p, float kind, float r, float s, vec3 wood) {
  float a = fract(r * 11.), u = p.x / (1.67 + 1.12 * a) + r, k = h21(vec2(floor(u),r * 19.));
  float x = fract(u) - .5, ax = abs(x), y = p.y;
  vec3 wall = mix(vec3(.66,.56,.43), a < .5 ? vec3(.14,.21,.18) : vec3(.4,.18,.108), fract(r * 37.));
  if (y < .91) return wood * (.66 + .4 * step(.06,fract(p.x * 7.))) * (.55 + .45 * y);
  if (kind == 6. && ax < .425 && y < 2.42) {
    vec2 f = fract(vec2(p.x * 7.5, (y - .9) * 2.));
    float one = h21(floor(vec2(p.x * 7.5,(y - .9) * 2.)) + r * 8.);
    float h = .52 + .37 * one, w = .31 - .2 * smoothstep(h - .28,h - .2,f.y);
    vec3 glass = mix(vec3(.084,.14,.065),vec3(.5,.18,.045),one) + .42 * step(abs(f.y - .26),.077);
    vec3 shelf = mix(vec3(1.35,.67,.24) * (1. - f.y * .86),glass,step(.14,one) * step(abs(f.x - .5),w) * step(f.y,h));
    return f.y < .082 ? wood : mix(shelf,vec3(.34,.17,.06),smoothstep(.024,.08,s));
  }
  vec2 q = vec2(x * 2., y - 1.68);
  if (kind == 2. || kind == 7. || kind == 10.) {
    if (ax < .44 && y < 2.42) return goods_(p, k, s, kind == 7.);
  } else if (kind == 1. || kind == 5.) {
    // A printed list above the counter, chalk specials beside the tables.
    bool cafe = kind == 5.;
    q.y -= cafe ? .35 : .06;
    float w = cafe ? .84 : .32 + .24 * k, h = cafe ? .42 : .53;
    if (mod(floor(u), 3.) < 1. && abs(q.x) < w && abs(q.y) < h) {
      if (abs(q.x) > w - .04 || abs(q.y) > h - .04) return wood;
      float row = (q.y + h) * (7. + 4. * a), col = q.x / w;
      float line = step(.78,fract(row)) * step(abs(q.y),h - .14) * step(abs(col),.82);
      line *= step(col,.1 + .43 * fract(floor(row) * .38 + k)) + step(.63,col);
      float ink = line + .8 * step(abs(q.y - h + .1),.023) * step(abs(col),.46);
      if (cafe) return mix(vec3(.81,.65,.4), vec3(.21,.05,.025), ink);
      return mix(vec3(.03,.06,.05), vec3(.14,.034,.02), r) + vec3(.69,.58,.43) * ink;
    }
  } else if (kind == 9.) {
    // Only the gallery hangs prints. Neighbouring units alternate portrait and landscape.
    vec2 halfSize = r < .5 ? vec2(.32 + .16*k,.64) : vec2(.75,.32 + .13*k);
    vec2 edge = abs(q) - halfSize;
    float rim = max(edge.x,edge.y);
    if (rim < s) {
      vec2 uv = q / halfSize;
      vec2 at = uv - vec2(1.6*k - .8,1.8*a - .9);
      float sweep = mod(floor(u),2.) < 1. ? length(at) : max(abs(at.x),abs(at.y));
      vec3 art = mix(vec3(.75,.61,.42),cloth_(fract(k*5.)),step(sweep,.42 + .5*r));
      if (uv.y < (a - .5)*uv.x + k - .64) art = mix(art,cloth_(fract(k*3. + r)),.79);
      wall = mix(wall, rim > -.035 ? wood : rim > -.093 ? vec3(.8,.76,.66) : art, 1. - smoothstep(-s,s,rim));
    }
  } else if (kind == 11.) {
    float rim = abs(length(q) - .34);
    if (rim < .04 + s) wall = mix(vec3(.026),wall,smoothstep(.025,.04 + s,rim));
  } else if ((kind == 8. || kind == 3.) && k > .23 && ax < .23 && y < 2.32) {
    wall = ax > .21 || y > 2.27 ? wood : vec3(.26,.34,.36) + .13 * step(.42,fract(x - y*.54));
  } else if (k < .56) {
    wall = mix(wood * .49,wood, smoothstep(.07,.18,fract(p.x * 12.)));
  }
  vec2 spot = vec2(x * 4., (y - 2.14) * .78);
  return wall * (.53 + 1.23 / (1. + 2.7 * dot(spot,spot)));
}
/** Stop as soon as a piece of furniture hides the rest of the room. */
vec3 store_(vec2 q, vec2 size, vec3 d, float kind, float r, float s, float aisle) {
  float a = fract(r * 7.3), b = fract(r * 19.3), deep = 4.85 + 2.25 * a, dz = max(-d.z,.05);
  vec2 e = vec2(abs(d.x) < 1e-3 ? 1e-3 : d.x, abs(d.y) < 1e-3 ? 1e-3 : d.y), t2 = (step(0.,e) * size - q) / e;
  float tb = deep / dz, t = min(tb,min(t2.x,t2.y));
  vec3 wood = mix(vec3(.32,.155,.073),vec3(.055,.042,.038),b);
  vec4 seen = vec4(0.);
  for (int i = 0; i < 2; i++) {
    bool rear = i == 1;
    float to = (rear ? 2.72 + 1.28 * b : .68 + .72 * fract(r * 29.)) / dz;
    if (to >= t) break;
    vec2 at = q + d.xy * to;
    vec4 o = stands_(kind, at, rear, r, s, aisle, size.x, wood);
    o.rgb *= (rear ? .82 : 1.17) * (.59 + .41 * smoothstep(.0,1.2,at.y));
    seen += o * (1. - seen.a);
    if (seen.a > .995) return seen.rgb;
  }
  vec3 p = vec3(q,0.) + d * t, c;
  if (t == t2.y) {
    if (e.y > 0.) {
      vec2 g = abs(fract(p.xz / vec2(1.65 + a,1.6 + b)) - .5);
      c = wood + .085 + vec3(3.2,2.7,2.) * step(length(g),.055);
    } else {
      c = mix(wood,vec3(.42,.36,.29),a) * (.77 + .3 * h21(vec2(floor(p.x * 6.),floor(p.z * .7 + p.x))));
      c *= .55 + .45 * smoothstep(.0,.64,min(min(p.x,size.x - p.x),deep + p.z));
    }
  } else {
    // Continue around the corners instead of mirroring the same display on both sides.
    c = panel_(t == tb ? p.xy : vec2(e.x < 0. ? -deep - p.z : size.x + deep + p.z,p.y), kind, r, s, wood);
    c *= (t == tb ? 1. : .8) * (.57 + .43 * smoothstep(0.,.6,min(size.y - p.y,p.y)));
  }
  return seen.rgb + (1. - seen.a) * c * (.36 + .64 * exp(-t * .21));
}`;

const FRONT = /* glsl */ `
  float sRough = .88, sMetal = 0.; vec3 sGlow = vec3(0.);
  float code = floor(vTint.a * 255. + .5), style = floor(code / 16.), look = code - style * 16., bay = abs(vInfo.x), fh = vInfo.y, seed = fract(vInfo.z), shop = min(floor(vInfo.z), 1.);
  int rooms = int(abs(vInfo.w)), garages = vInfo.w < 0. ? rooms >> 12 : 0;
  float count_ = float(rooms & 255), floors = shop > .5 ? 1. : count_, doorBay = float((rooms >> 8) - (garages << 4)) - 1.;
  if (doorBay >= 32767.) doorBay -= 65536.;
  vec3 tone = pow(vTint.rgb, vec3(2.2)), wall = tone;
  vec2 cell = floor(vGrid), f = fract(vGrid), pw = fwidth(vGrid), size = vec2(bay, fh);
  // Landmark shops have no encoded door. Their panel spans the whole wall, including the floors above.
  if (shop > .5 && rooms < 256) { floors = count_; count_ = 3.; doorBay = floor(cell.x / 3.) * 3.; }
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
  else if (style < 1.5) what = 1; else if (style < 2.5) what = kind > 2.5 ? 4 : kind > 1.5 || (kind < .5 && bare < .5 && fract(seed * 17.3) > .62) ? 3 : 2; else if (style > 4.5 && style < 5.5) what = 6; else if (style > 5.5) what = brown > .5 ? 1 : style < 6.5 ? 3 : 2; else what = 2;
  if (shop > .5 && height < 0.) { what = 3; wall = vec3(.36, .33, .29); }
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
  // Keep brightly coloured cladding in its own finish, like the metal sheets below.
  else if (what == 7 && max(max(vTint.r, vTint.g), vTint.b) - min(min(vTint.r, vTint.g), vTint.b) < .5) {
    float strip = floor(cell.x / 2. + fract(seed * 3.) * 2.), k = h21(vec2(strip, floor(seed * 90.))), band = step(floors - 1.5, cell.y); vec3 dark = vec3(.045, .05, .055), wood_ = vec3(.3, .16, .075), pale = vec3(.6, .59, .56);
    wall = k < .46 ? tone : k < .68 ? pale : k < .86 ? dark : mix(dark, wood_, step(.5, fract(seed * 47.))); wall = mix(wall, dark, band * step(.55, fract(seed * 29.)));
    vec2 g = abs(fract(vec2(at.x / (bay * .5), height / (fh * .5))) - .5) * vec2(bay, fh) * .5; float j = min(bay * .25 - g.x, fh * .25 - g.y); wall *= (.93 + .1 * h21(floor(vec2(at.x / (bay * .5), height / (fh * .5))) + seed * 7.)) * (1. - .5 * closeUp * (1. - smoothstep(.006, .016, j))); sRough = .62;
  }
  else { float w = at.x / .32 * 6.2832; bump.x = -cos(w) * .5 * closeUp; wall *= 1. - .16 * closeUp * (.5 - .5 * sin(w)); sRough = .5; sMetal = .25; }

  // Where the street falls away the wall goes on below the ground floor: a plain foot without half a window in it.
  if (cell.y < max(0., -1. - doorBay)) { if (shop < .5 && style > 2.5 && style < 3.5) wall = vec3(.3, .29, .27); else if (style > .5) wall *= .86; style = 7.; }
  // The grid counts from the start of the wall, even on a strip halfway up the street.
  if (cell.y == 0. && garages != 0 && ((garages >> clamp(int(cell.x), 0, 12)) & 1) != 0) {}
  else if (style < .5) {
    float w = min(.36, .55 / bay); lo = vec2(.5 - w, .32); hi = vec2(.5 + w, .8); trim = mix(vec3(.72, .71, .67), awning(fract(seed * 53.)) + .06, step(.8, fract(seed * 5.))); frame = .11; deep = .09;
    if (slim > .5) { w = min(.4, .9 / bay); lo = vec2(.5 - w, .34); hi = vec2(.5 + w, .78); trim = fract(seed * 5.) < .5 ? vec3(.07, .06, .05) : vec3(.5, .5, .49); frame = .045; deep = .12; bars = 3.; }
    if (r1 > .74) hi = lo; if (cell.y == 0. && cell.x == doorBay && vInfo.x > 0.) { lo = vec2(.5 - w, 0.); hi = vec2(.5 + w, .72); door = 1.; frame = 0.; deep = .16; }
  } else if (style < 1.5) {
    float w = .2 + .06 * fract(seed * 7.); lo = vec2(.5 - w, .22); hi = vec2(.5 + w, .82); trim = fract(seed * 3.3) < .5 ? vec3(.56, .52, .45) : vec3(.3, .17, .12); frame = .0; deep = .17;
    if (arches > .5) { lo.y = .2; trim = vec3(.55, .52, .45); if (arches > 2.5) { lo = vec2(.5 - w * .8, .34); hi = vec2(.5 + w * .8, .76); deep = .12; bars = 3.; } }
    if (arches > 1.5 && arches < 2.5 && ground > .5) { // a white ground floor, with grooves as if it were of large blocks
      float groove = (1. - smoothstep(.0, .02, abs(fract(height / .42) - .5) * .42)) * step(height, fh * .88), band = step(fh * .95, height); wall = vec3(.7, .68, .61) * (.92 + .1 * vnoise(at * .7 + seed)) * (1. - .3 * groove * closeUp + .1 * band); bump = vec3(0., groove * closeUp * .5, 1.); sRough = .8;
    } else {
    // Lintel and sill stand out from the brick. In Europe the lintel is a flat arch of upright bricks.
    vec2 m = f * size, L = lo * size, H = hi * size; float has = step(height, floors * fh), top = has * step(L.x - .12, m.x) * step(m.x, H.x + .12) * step(H.y, m.y) * step(m.y, H.y + .24), sill = has * step(L.x - .1, m.x) * step(m.x, H.x + .1) * step(L.y - .13, m.y) * step(m.y, L.y);
    if (arches > .5) { if (arches < 2.5) { wall = mix(wall, wall * 1.12 * vec3(1.06, .98, .9) * (1. - .3 * closeUp * smoothstep(.36, .46, abs(fract(m.x / .075 + (m.x - bay * .5) * (m.y - H.y) * 3.) - .5))), top * seen); sill *= step(L.y - .08, m.y); } else sill = 0.; top = 0.; }
    float k = max(top, sill) * seen; Skin s; s.rel = vec3(1.); s.n = vec2(0.); if (near_ && k > .01) s = skinOf(3, at, 1.9);
    wall = mix(wall, trim * s.rel, k); bump = mix(bump, vec3(s.n * .4, 1.), k); if (arches < 2.5) wall *= 1. - .45 * has * closeUp * step(L.x - .1, m.x) * step(m.x, H.x + .1) * step(m.y, L.y - .13) * step(L.y - .2, m.y);
    bump.y += k * closeUp * ((1. - smoothstep(0., .05, abs(m.y - H.y - .24))) - (1. - smoothstep(0., .04, abs(m.y - H.y))) + (1. - smoothstep(0., .04, abs(m.y - L.y)))) * .8;
    }
  } else if (style < 2.5) {
    float w = .17 + .08 * fract(seed * 5.3); lo = vec2(.5 - w, .13 + .1 * step(.5, fract(seed * 3.1))); hi = vec2(.5 + w, .82); trim = tone * .75 + .16; frame = .13; deep = .2;
    if (bare > .5 && kind != 1.) { // Lodge windows, paired doors above the stone base
      bool base_ = kind == 2.; float k = min(.37, (base_ ? 1.03 : 1.35) / bay);
      lo = vec2(.5 - k, base_ ? .24 : .08); hi = vec2(.5 + k, .8); bars = 3.; frame = .09; deep = .23; trim = vec3(.085, .046, .027);
      wall *= .7 + .3 * smoothstep(.0, .22, 1. - f.y);
    }
    else if (bare > .5) { float k = .22 + .14 * fract(seed * 5.3); lo = vec2(.5 - k, .3); hi = vec2(.5 + k, .78); trim = tone * .8; frame = 0.; deep = .13; bars = 3.; }
    else {
    float course = smoothstep(.945, .95, f.y); wall *= 1. + .1 * seen * course; bump.y += closeUp * ((1. - smoothstep(0., .02, abs(f.y - .99))) - (1. - smoothstep(0., .012, abs(f.y - .945)))) * .7; }
  } else if (style < 3.5) { lo = vec2(.025, .0); hi = vec2(.975, 1.); trim = fract(seed * 7.7) < .4 ? vec3(.3, .32, .33) : vec3(.1, .11, .12); wall = trim; frame = 0.; deep = .05; sMetal = .6; sRough = .4; bump = vec3(0., 0., 1.); }
  else if (style < 4.5) { lo = vec2(.0, .3); hi = vec2(1., .82); bars = 1.; frame = 0.; deep = .16; if (fract(vGrid.x * .5) < .03) hi = lo; }
  else if (style < 5.5) { lo = vec2(.3, .62); hi = vec2(.7, .82); deep = .06; if (r1 > .35) hi = lo; }
  else if (style < 6.5) { // tall windows with a round top, in a frame of lighter stone
    float w = min(.24, 1.15 / bay); lo = vec2(.5 - w, .2); hi = vec2(.5 + w, .84); deep = .34; trim = tone * .8 + .14; vec2 m = f * size; float r = w * bay, y = hi.y * fh - r;
    float edge = length(vec2(m.x - .5 * bay, max(m.y - y, 0.))) - r; arch = m.y > y && edge > 0. ? 0. : 1.;
    float ring = step(edge, .22) * step(lo.y * fh - .2, m.y) * step(max(abs(m.x - .5 * bay) - r, 0.), .22) * seen; wall = mix(wall, wall * 1.14 + .015, ring); bump.y += ring * closeUp * (1. - smoothstep(0., .03, abs(edge - .2))) * .6;
    float course = smoothstep(.95, .955, f.y); wall *= 1. + .12 * seen * course; bump.y += closeUp * (1. - smoothstep(0., .015, abs(f.y - .95))) * -.6;
  }
  else if (style < 7.5) {}
  else if (style < 8.5) { // open parking decks: dark slots between bands of concrete, with lamps under the ceilings
    vec2 m = f * size; float slot = smoothstep(1.05, 1.08, m.y) * (1. - smoothstep(fh - .34, fh - .31, m.y)) * step(.28, min(m.x, bay - m.x)) * step(height, (floors - .4) * fh) * step(0., height); vec2 g = m + see.xy / see.z * -2.6;
    float lamp = (1. - smoothstep(.0, .12, abs(fract(g.y / fh) - .86))) * step(.6, fract(g.x / 4.)); vec3 dim_ = vec3(.018, .018, .02) + vec3(.05, .05, .045) * (1. - smoothstep(.2, .9, fract(g.y / fh))) + lamp * vec3(.5, .47, .38) * (.25 + uNight);
    slot *= mix(1., seen, .4); wall = mix(wall * (.9 + .16 * step(m.y, 1.06)), dim_, slot); sGlow = lamp * slot * vec3(.4, .37, .28) * (.12 + .6 * uNight); bump = mix(bump, vec3(0., 0., 1.), slot);
  } else if (style < 9.5) { // the towers of the 1920s: piers from the street to the top, windows and dark panels set back between them
    lo = vec2(.23, .3); hi = vec2(.77, .88); trim = vec3(.07, .075, .07); deep = .24; frame = 0.; float back = step(.17, f.x) * step(f.x, .83), base_ = step(cell.y, min(2., floors * .2)), crown = step(floors - 1.5, cell.y), mid = back * (1. - max(base_, crown));
    vec3 panel = mix(tone * .5, vec3(.09, .085, .07), step(.6, fract(seed * 11.))); wall = mix(wall, panel * (.85 + .3 * step(.5, abs(fract(f.x * 3.) - .5) * 2.)), mid * mix(.4, .92, seen));
    bump.x += closeUp * ((1. - smoothstep(0., .02, abs(f.x - .17))) - (1. - smoothstep(0., .02, abs(f.x - .83)))) * -1.1; wall *= 1. + .12 * max(base_, crown);
  } else if (style < 10.5 && kind == 1.) { // classrooms
    lo = vec2(.15, .26); hi = vec2(.85, .78); trim = vec3(.18, .2, .19); frame = .075; deep = .18; bars = 3.;
  } else if (style < 10.5) { // brick lofts: wide windows with many small panes
    lo = vec2(.1, .2); hi = vec2(.9, .86); trim = vec3(.05, .06, .055); deep = .2; bars = 2.; float slab = step(.93, f.y) * step(.4, fract(seed * 9.)) * seen; wall = mix(wall, vec3(.42, .4, .37), slab);
  } else if (style < 11.5 && slim > .5) { // East Asia: wide windows of aluminium, and balconies with a solid front that are cut into the wall
    float sort = fract(seed * 47.), here = h21(vec2(cell.x, floor(seed * 70.))), open_ = step(here, sort < .3 ? .95 : sort < .75 ? .5 : .0) * step(.5, cell.y); bars = 3.;
    if (open_ > .5) { lo = vec2(.035, .37); hi = vec2(.965, .93); deep = 1.1; trim = tone * .7 + .06; door = 3.; wall = mix(wall, fract(seed * 83.) < .4 ? tone * vec3(.62, .6, .56) : wall * 1.05, step(.06, f.y) * step(f.y, .37) * seen); }
    else { float w = .2 + .2 * h21(vec2(here, 4.)); lo = vec2(.5 - w, .32); hi = vec2(.5 + w, .8); frame = .035; deep = .1; trim = vec3(.4, .4, .39); if (here > .93) hi = lo; }
    float slab = step(.955, f.y) * step(.5, fract(seed * 13.)) * seen; wall = mix(wall, wall * .8, slab);
  } else if (style < 11.5) { // flats of this century
    float k = h21(vec2(floor(cell.x / 2. + fract(seed * 3.) * 2.), floor(seed * 70.))); lo = vec2(k < .5 ? .12 : .3, .12); hi = vec2(k < .5 ? .88 : .8, .84); if (r1 * 3. < .5 && k > .5) hi.x = .62; trim = vec3(.03); frame = .05; deep = .12;
    if (kind == 1. && cell.y > .5) { float w = (hi.x - lo.x) * .5; lo.x = .5 - w; hi.x = .5 + w; }
    else if (cell.y > floors - 1.5 && k > .8) hi = lo;
  }
  // One strip per shop. The door and the clear aisle share its bay.
  float unit = floor(cell.x / 3.), aisle = (doorBay - unit * 3. + .5) * bay, pavement = vPavement;
  bool entry = cell.x == doorBay, lobby = vInfo.x < 0. && entry;
  if (shop * ground > .5 || (lobby && cell.y * fh < max(fh, pavement + 2.35))) {
    f.y = height / fh; ground = 1.; bars = 0.; arch = 1.; frame = 0.; door = 0.;
    float head = max(fh * .7, pavement + ${SHOP_HEAD}), dx = abs(f.x - .5) * bay;
    if (!lobby) {
      trim = awning(h21(vec2(unit, seed)));
      lo = vec2(.03, max(.15, (pavement + .28) / fh)); hi = vec2(.97, head / fh); deep = .1;
      float board = step(head / fh + .02, f.y) * step(f.y, .95), panel = step(f.y, lo.y); vec2 b = abs(vec2(f.x - .5, (f.y - .075) / .15)); float inner = step(b.x, .42) * step(b.y, .32);
      wall = mix(wall, trim * (1. - .35 * panel * inner * closeUp) + .012, max(max(board, panel), step(.03, abs(.5 - f.x) - .44)) * seen); if (max(board, panel) > .5) { bump = vec3(0., 0., 1.); sRough = .45; }
    }
    float halfW = min(bay * .46, lobby || bay > 3.6 ? 1.04 : .65);
    if (entry && (lobby || dx < halfW + .105)) {
      float high = lobby ? clamp(fh * .79 - pavement, 2.22, 3.) : head - pavement;
      lo = vec2(.5 - halfW / bay, pavement / fh); hi = vec2(.5 + halfW / bay, (pavement + high) / fh);
      door = 2.; deep = lobby ? .48 : .32; frame = .11;
      trim = lobby ? vec3(.16, .15, .13) : trim * .5 + .035;
      if (lobby) {
        vec2 lamp = vec2(dx, height - pavement - high - .045);
        sGlow = vec3(1., .72, .4) * (2.5 + uNight) * slab_(lamp, vec2(halfW * .7, .038), pw.y * fh + .002);
      }
    }
  } else if (ground > .5 && cell.x == doorBay && style > .5 && style < 3. && shop < .5) {
    lo = vec2(.3, .0); hi = vec2(.7, .74); door = 1.; deep = .32; frame = 0.; trim = vec3(.62, .6, .55);
  }
  bool entry_ = door == 2.;
  if (slats > .5 && door < .5 && hi.x > lo.x && shop * ground < .5 && height > 0. && height < floors * fh - .25) { // shutters with slats. The pale ones fold up, so they are narrow.
    vec2 m = f * size, L = lo * size, H = hi * size; float leaf = min((H.x - L.x) * (slats > 1.5 && slats < 2.5 ? .24 : .5), min(L.x, bay - H.x) - .06), side = max(L.x - m.x, m.x - H.x), on = step(.03, side) * step(side, leaf) * step(L.y, m.y) * step(m.y, H.y) * seen, hue = fract(seed * 61.);
    vec3 paint_ = slats > 2.5 ? (hue < .6 ? vec3(.02, .022, .022) : hue < .85 ? vec3(.02, .05, .035) : vec3(.12, .025, .02)) : slats > 1.5 ? mix(vec3(.62, .61, .57), vec3(.36, .38, .37), hue) : hue < .42 ? vec3(.035, .085, .05) : hue < .7 ? vec3(.12, .07, .04) : hue < .86 ? vec3(.16, .2, .19) : vec3(.07, .11, .15);
    float slat = fract(m.y / .055), rim = step(.06, side) * step(side, leaf - .05) * step(L.y + .08, m.y) * step(m.y, H.y - .08); wall = mix(wall, paint_ * mix(1., .55 + .6 * slat, rim * closeUp), on); bump = mix(bump, vec3(0., -.5 * rim * closeUp, 1.), on); frame = 0.;
  }
  bool hole = hi.x > lo.x && (height > 0. || entry_); float glass = 0.; vec3 pane = vec3(0.);
  if (hole && height > floors * vInfo.y - .25) hole = false;
  float grime = .86 + .18 * fbm(at * .35 + seed * 50.), streak = hole ? (1. - smoothstep(lo.y - .35, lo.y, f.y)) * (1. - smoothstep(.1, .36, abs(f.x - .5))) * vnoise(vec2(at.x * 9., 3.)) : 0.;
  wall *= grime * (1. - .22 * streak * closeUp) * (.66 + .34 * smoothstep(-.4, 3., height)) * mix(1., .8, uWet * step(style, 2.5));

  if (hole) {
    vec2 m = f * size, L = lo * size, H = hi * size, e = pw * size * .6 + 1e-4;
    vec2 a = smoothstep(L - e, L + e, m) * (1. - smoothstep(H - e, H + e, m)); float in_ = a.x * a.y * mix(1., arch, seen);
    // Far off a window is smaller than a dot on the screen. Then what counts is how much of the wall is glass.
    bool skin_ = style > 2.5 && style < 3.5 && !entry_; float even = skin_ ? 1. - smoothstep(.35, 1.1, pw.x) : seen; in_ = mix((hi.x - lo.x) * (hi.y - lo.y), in_, even);
    float rim = frame > 0. ? step(L.x - frame, m.x) * step(m.x, H.x + frame) * step(L.y - frame * (door > .5 ? 0. : 1.), m.y) * step(m.y, H.y + frame) : 0.;
    if (rim > .5) { wall = mix(wall, trim * (.85 + .15 * grime), seen); bump = vec3(0., 0., 1.); sRough = .6; bump.y += closeUp * (1. - smoothstep(0., .02, abs(m.y - H.y - frame))) * .8; }
    // Follow the line of sight to the glass, which sits back in the wall. On the way it may meet the side of the opening.
    vec2 go = see.xy / see.z, q = m - go * deep; vec2 over = max(L - q, q - H); float depthK = seen * step(dist, 130.);
    if (depthK < .5) { q = seen < .1 ? mix(L, H, .27) : m; over = vec2(-1.); }
    vec2 s = q + sun.xy / max(sun.z, .02) * deep; float shade = sun.z < 0. ? 0. : smoothstep(-.03, .03, min(min(s.x - L.x, H.x - s.x), min(s.y - L.y, H.y - s.y)));
    if (max(over.x, over.y) > 0.) { // the side of the opening
      vec3 rev = (style < 1.5 && style > .5 && door < .5 ? wall : trim * .8) * .62; if (in_ < .5) rev = wall; else if (over.x > over.y) bump = vec3(-sign(q.x - m.x), 0., .05); else bump = vec3(0., -sign(q.y - m.y), .05);
      if (entry_ && over.y > over.x && q.y < L.y && in_ > .5) { // ribbed mat on the step in front of the glass
        float run = (m.y - L.y) / max(go.y, .001), across = abs(m.x - go.x * run - bay * .5);
        rev = mix(vec3(.23, .21, .17), vec3(.025) * (1. + .3 * closeUp * sin(run * 180.)), step(.035, run) * step(across, (H.x - L.x) * .46));
      }
      wall = mix(wall, rev, in_);
    } else {
      vec2 w = H - L, u = (q - L) / w; float stile = .045; vec2 b = min(q - L, H - q); float wood = 0.;
      if (door > .5 && door < 1.5) { // a panelled door with a pane on top
        float above = smoothstep(w.y - .5, w.y - .48, q.y - L.y); vec2 pn = abs(fract(vec2(u.x * 2., (q.y - L.y) / (w.y - .5) * 2.5)) - .5); float inset = step(pn.x, .34) * step(pn.y, .36);
        wood = 1. - above * step(.05, min(b.x, b.y)); vec3 paint_ = panels > .5 ? mix(vec3(.05, .035, .025), vec3(.17, .16, .15), fract(seed * 53.)) : awning(fract(seed * 53. + r1)) * 1.2 + .015; pane = paint_ * (1. - .3 * inset * closeUp); float knob = 1. - smoothstep(.035, .045, length(q - vec2(H.x - .12, L.y + 1.02))); pane = mix(pane, vec3(.6, .45, .16), knob);
        wall = mix(wall, pane, in_ * wood); if (wood > .5 && in_ > .5) { bump = vec3(0., 0., 1.); sRough = .32; }
      } else if (entry_) {
        // A pair of leaves in a wide opening. The pulls stand proud of the stiles.
        vec2 leaf = q - L; bool pair = w.x > 1.75;
        float side = pair ? abs(leaf.x - .5 * w.x) : w.x - leaf.x, aa = min(.08, max(e.x, e.y));
        float rail = min(min(b.x, side), w.y - leaf.y), plate = abs(leaf.y - .152);
        if (w.y > 2.56) rail = min(rail, abs(leaf.y - 2.32) + .03); // transom
        wood = 1. - smoothstep(-aa, aa, min(rail - .078, leaf.y - .27));
        vec3 metal = mix(vec3(.32, .29, .23), vec3(.62, .61, .57), step(.5, fract(seed * 47.)));
        vec3 finish = mix(vec3(.024, .027, .029), metal, .65 * step(plate, .093) * step(.09, rail) + .3 * step(leaf.y, .035));
        finish += metal * .4 * slab_(vec2(rail - .065, 0.), vec2(.009, 1.), aa);
        if (closeUp > 0.) {
          vec2 pull = vec2(side - .143, leaf.y - 1.06);
          float handle = slab_(pull, vec2(.027, .35), aa), foot = slab_(vec2(pull.x, abs(pull.y) - .285), vec2(.054, .046), aa);
          float bar = max(handle, foot);
          finish = mix(finish, metal * (.45 + 1.5 * (1. - smoothstep(.0, .026, abs(pull.x + .009)))) * (1. + shade), bar);
          wood = max(wood, bar);
          if ((!lobby || style == 7.) && (!pair || leaf.x < .5 * w.x)) {
            vec2 card = vec2(side - .48, leaf.y - 1.53);
            float label = slab_(card, vec2(.116, .145), aa) * closeUp;
            float print_ = step(.02, abs(card.x)) * step(.38, fract(card.y * 29.)) * step(abs(card.y + .02), .081);
            finish = mix(finish, card.y > .081 ? vec3(.32, .04, .018) : vec3(.82, .78, .64) * (1. - .82 * print_), label);
            wood = max(wood, label);
          }
        }
        wall = mix(wall, finish * (.75 + .25 * shade), in_ * wood); bump = vec3(0., 0., 1.); sRough = .34;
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
        // Each short lodge wing starts at bay zero. Vary occupancy between wings.
        if (bare > .5 && kind != 1. && sh < .5) lit = step(.56, h21(cell + seed * 91. + floor(vWallN.xz * 13. + bay * 6.)));
        // Houses are lit room by room. Offices are lit by floor: on some all lamps burn, where somebody cleans or works late, on others a few groups of rooms next to each other, and many are dark. In a tower of homes a flat has two or three windows in a row.
        float desks = step(2.5, style) * step(floors > 12. ? .15 : .4, fract(seed * 61.)) * (1. - sh), by = h21(vec2(cell.y, floor(seed * 570.))), row_ = 1.;
        if (desks > .5) { float many = 2. + floor(fract(by * 17.) * 5.); lit = step(1. - (by < .14 ? 1. : by < .5 ? .05 : by < .8 ? .3 : .62), h21(vec2(floor(cell.x / many + by * 7.), cell.y + floor(seed * 310.)))) * step(.04, r1); row_ = .55 + .6 * fract(by * 29.); }
        else if (style > 2.5 && sh < .5) { float flat_ = h21(vec2(floor(cell.x / (2. + step(.5, fract(by * 13.))) + by * 5.), cell.y + floor(seed * 170.))); lit = step(.72, flat_) * step(.12, r1); r2 = fract(flat_ * 37.); }
        // The room starts at the same depth even through the recessed door.
        vec2 span_ = sh > .5 ? vec2(bay * count_, max(fh, hi.y * fh - pavement + .12)) : size; vec2 o = sh > .5 ? vec2(mod(cell.x, 3.) * bay, 0.) : vec2(0.);
        // Even and odd neighbours cannot get the same room if the hash rounds to the same value.
        float who = sh > .5 ? .5 * (mod(unit, 2.) + h21(vec2(unit, seed) + vWallN.xz * 3.7)) : r2;
        vec3 inside = seen > .2 && dist < 110. ? (sh > .5 ? store_(m - go * .1 + o - vec2(0., pavement), span_, d, wares_(floor(vInfo.z) - 1., who), who, clamp(max(pw.x * bay, pw.y * fh) * .7, .002, .2), aisle) : room(entry_ ? q - L : q, entry_ ? w : span_, d, 3.6, who)) : vec3(.4, .36, .3); float drape_ = 0.; vec3 cloth = mix(vec3(.72, .68, .6), vec3(.4, .3, .26), step(.75, fract(r2 * 9.)));
        if (entry_ && lobby) { lit = 1.; sh = 1.; row_ = 1.; }
        if ((style < 2.5 || style > 8.5) && sh < .5) { vec2 k = q - go * .1; float open_ = .16 + .3 * fract(r2 * 5.); vec2 ku = (k - L) / w; if (r2 > .35) drape_ = step(open_, .5 - abs(ku.x - .5)) < .5 ? 1. : 0.; if (r1 > .62) drape_ = max(drape_, step(1. - .75 * fract(r1 * 11.), ku.y)); cloth *= .72 + .28 * sin(k.x * 70. + sin(k.y * 3.)); if (r1 > .62 && ku.y > 1. - .75 * fract(r1 * 11.)) cloth = vec3(.7, .67, .58) * (.8 + .2 * step(.25, fract(k.y / .05))); }
        float day = (1. - uNight) * mix(.03, .15, sh); vec3 warm = shop * ground > .5 ? mix(vec3(1., .57, .26), vec3(1., .8, .55), fract(who * 41.)) : desks > .5 ? mix(vec3(1., .8, .56), vec3(.9, .96, 1.), step(.45, fract(seed * 23. + step(.88, fract(by * 41.)) * .5))) * row_ : mix(vec3(1., .62, .3), vec3(1., .8, .58), step(.7, r2));
        // When whole rooms fit in one pixel the averaged glass and the haze
        // together swallow even the brightest windows across the water.
        lit *= 1. + 7. * smoothstep(1600., 3800., dist) * (1. - seen);
        vec3 seenIn = mix(inside, cloth, drape_) * (day * mix(vec3(1.), uLow + .3, .5) * (drape_ > .5 ? 5. * (.35 + .65 * shade) : 1.) + lit * uNight * warm * (sh > .5 ? 1.5 : .95) + sh * .15 * (1. - uNight) * vec3(1., .85, .66));
        // One tilt per pane. Even a slight change within it bends the lines of the opposite wall.
        vec2 tilt = (vec2(h21(cell + 3.), h21(cell + 9.)) - .5) * vec2(.006, .004);
        vec3 out_ = reflect(-V, normalize(N + T * tilt.x + vec3(0., tilt.y, 0.))), back = mirrored(out_, UP, sh > .5 || skin_ ? 1. : 1.75);
        float fres = mix(sh > .5 ? .1 : skin_ ? mix(.24, .46, smoothstep(.04, .3, grey(tone))) : door > 2.5 ? .08 : .17, 1., pow(1. - clamp(see.z, 0., 1.), 4.5));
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
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  return patch(m, 'front', [
    'attribute vec4 tint; attribute vec2 grid; attribute vec4 info; varying vec4 vTint; varying vec2 vGrid; flat varying vec4 vInfo; flat varying vec3 vWallN; varying float vUp; flat varying float vPavement;',
    'vTint = tint; vGrid = grid; vInfo = info; vWallN = mat3(modelMatrix) * normal; vUp = position.y; vPavement = 0.; if (info.x < 0.) { float rise_ = floor(-info.x / 16.); vInfo.x += rise_ * 16.; vPavement = rise_ / 64. - 4.; }',
  ], [`varying vec4 vTint; varying vec2 vGrid; flat varying vec4 vInfo; flat varying vec3 vWallN; varying float vUp; flat varying float vPavement; uniform vec4 uFlood;\n#define UP (uFlood.w > 0. ? max(vUp, height) : height)\n${FRONT_PARTS}`,
    `${FRONT}\n  if (uFlood.w > 0.) sGlow += wall * uFlood.rgb * (.22 + .78 * exp(-max(vUp, 0.) / uFlood.w));`, 'normal = sNormal;'], undefined, { uFlood: flood ?? { value: new THREE.Vector4(0, 0, 0, 0) } });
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
