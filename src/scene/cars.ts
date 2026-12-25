import { frost, skiRack } from './snow';
import * as THREE from 'three';
import { hash } from '../shared/geo';
import { plan } from '../machine';
import type { Taxi } from '../shared/street';
import { back, DRIFT, DRIFTED, moving } from './film/marks';
import { carried, type Eye, Many, Under } from './many';
import { patch, world as shared } from './materials';
import { NEARER } from './shade';
import { once, type Piece, sheet, small, unpack } from './pack';

// The vehicles are models by Open Robotics, rounded off and prepared by tools/cars.mjs. The paint, the glass and the lights are ours.

const FILES = import.meta.glob<string>('../assets/cars/*.{bin,webp}', { eager: true, query: '?url', import: 'default' });
interface Shape { pos: Piece; nor: Piece; uv: Piece; part: Piece; hub: Piece; index: Piece; tris: number }
interface Sheet { id: string; long: number; wide: number; high: number; cabin: [y0: number, y1: number, z0: number, z1: number, x: number]; lods: [Shape, Shape, Shape] }

/** What drives around. size: across, and along with up; the same body makes a small car and a tall one. */
export const KINDS: { body: string; size: [number, number]; long: number; wide: number }[] = [
  { body: 'saloon', size: [0.97, 1], long: 4.6, wide: 1.85 },
  { body: 'hatchback', size: [0.99, 1.13], long: 4.55, wide: 1.85 },
  { body: 'hatchback', size: [0.92, 1], long: 4.05, wide: 1.75 },
  { body: 'pickup', size: [0.95, 1], long: 5.75, wide: 2.05 },
  { body: 'offroad', size: [0.92, 0.97], long: 4.75, wide: 2.05 },
  { body: 'truck', size: [0.94, 1], long: 6.3, wide: 2.3 },
  { body: 'bus', size: [1, 0.97], long: 11.8, wide: 2.6 },
  { body: 'ambulance', size: [0.92, 0.97], long: 6.8, wide: 2.3 },
  { body: 'fire', size: [0.9, 0.95], long: 9.9, wide: 2.5 },
];

const PANEL = { value: new THREE.Vector2(.2, .062) };
const PAINT = /* glsl */ `
// The same serial on both ends, even when the car moves to another batch.
vec3 registration_(vec2 q) {
  float x = (q.x - .055) * 8.2;
  float gap = step(3., x) * step(x, 3.3);
  if (x > 3.) x -= .3;
  int n = int(vWhich) * 19 + 13931, i = int(clamp(floor(x), 0., 6.));
  int divisor[7] = int[7](4000000, 200000, 10000, 1000, 100, 10, 1);
  int glyph = i < 3 ? 10 + (n / divisor[i]) % 20 : (n / divisor[i]) % 10;
  vec2 cell = vec2(float(glyph % 8), float(glyph / 8)), p = abs(q - .5);
  float y = (q.y - (uPanel.y > .07 ? .425 : .5)) / .72 + .5;
  float lod = clamp(log2(max(1., fwidth(q.y) * 68.)), 0., 3.);
  vec2 uv = (cell + vec2(fract(x), clamp(1. - y, .0, 1.))) * vec2(32., 52.);
  float ink = textureLod(uLetters, uv / 256., lod).a * (1. - gap) * step(0., x) * step(x, 7.) * step(abs(y - .5), .5);
  vec3 paper = mix(vec3(.76, .78, .75), vec3(.022, .044, .098), ink);
  if (uPanel.y > .07 && q.y > .7 && p.x < .33) {
    vec2 title = vec2((q.x - .17) / .66, (208. + (1. - q.y) * 160.) / 256.);
    paper = mix(paper, vec3(.42, .035, .022), textureLod(uLetters, title, lod).a);
  }
  float edge = min((.5 - p.x) * uPanel.x, (.5 - p.y) * uPanel.y);
  if (length((p - vec2(.29, .365)) * uPanel) < .002) paper = vec3(.12);
  return mix(vec3(.018), paper, smoothstep(.001, .0028, edge));
}
vec3 lxLamps(vec3 p, vec3 flat_, vec3 n);
/** What varnish mirrors: the sky as it is in that direction, the houses that really stand there, and the road. A bent sheet draws all of it out into long soft bands, so nothing in it is as small as a window.
 * other: light and roofs of the houses, see lxAcross. lamps: light of lamps and shops from there. */
vec3 gloss_(vec3 r, float dull, vec4 other, vec3 lamps) {
  float flat_ = length(r.xz) + 1e-3, high = r.y / flat_, a = atan(r.x, r.z) * 5.5, e = .07 + dull * .3; vec2 d = r.xz / flat_;
  float roof = other.a * (.75 + .5 * vnoise(d * 2.1 + 9.));
  vec3 there = mix(vec3(grey(other.rgb)), other.rgb, .45), sky = lxSkyAt(r, 1. + dull * 2.), front = there * mix(vec3(1.1, .97, .86), vec3(.9, .98, 1.08), vnoise(d * 3.4 + 21.)) * (.65 + .6 * vnoise(vec2(a * .8, high * 2.5)) * (1. - dull)), road = vec3(grey(there)) * vec3(.36, .36, .37);
  // Lamps and shops are one bright band low down.
  front += lamps * .5 * (1. - smoothstep(.05, .7, high)) * (.4 + .8 * vnoise(vec2(a * .7, 5.)));
  return mix(road, mix(front, sky, smoothstep(roof - e, roof + e, high)), smoothstep(-.02 - e, .01 + e, high)) + uSunColour * pow(max(dot(r, uSun), 0.), 1400.) * 22. * (1. - dull);
}
// A seat leans back. Work in that frame so all the cushions and posts share one reciprocal.
float box_(vec3 o, vec3 inv, vec3 r) {
  vec3 mid = -o * inv, half_ = abs(inv) * r, a = mid - half_, b = mid + half_;
  float t = max(0., max(a.x, max(a.y, a.z)));
  return t < min(b.x, min(b.y, b.z)) ? t : 30.;
}
float ball_(vec3 o, vec3 d, vec3 r) {
  vec3 p = o / r, q = d / r;
  float b = dot(p, q), a = dot(q, q), h = b * b - a * (dot(p, p) - 1.);
  return b < 0. && h > 0. ? (-b - sqrt(max(h, 0.))) / a : 30.;
}
/** The nearest upholstery stops the ray. Only the far windows let the street through. */
vec3 cabin_(vec3 o, vec3 d, out float through) {
  vec3 dir = vec3(d.xy, d.z - .2 * d.y), inv = (step(0., dir) * 2. - 1.) / max(abs(dir), vec3(.00001));
  float nearest = 30., cloth = .0, span = uCab.w - uCab.z, front = uCab.z + min(1.34, span * .53);
  // The back bench sits lower. A short cab has just one row.
  for (int i = 0; i < 4; i++) {
    bool rear = i >= 2;
    if (rear && span < 1.9) break;
    vec3 q = o - vec3((i & 1) == 0 ? -.5 * uCabX : .5 * uCabX, uCab.x - (rear ? .105 : .0), rear ? min(uCab.w - .2, front + .97) : front);
    q.z -= .2 * q.y;
    if (box_(q, inv, vec3(.236, .305, .068)) >= nearest) continue;
    float t = box_(q + vec3(.0, .08, .0), inv, vec3(.236, .224, .068));
    if (t < nearest) {
      vec3 p = abs(q + dir * t);
      // Seen broadside, the bevel ends before the posts. Keep the full height there.
      if (p.x + p.y < .343 + .045 * abs(dir.x)) { nearest = t; cloth = .025 + .022 * smoothstep(.10, .15, p.y) + .01 * step(.16, p.x); }
    }
    // A shallow pad on two steel rods, with 45 mm of air below it.
    vec3 h = q - vec3(.0, .244, .0);
    t = box_(h, inv, vec3(.139, .055, .052));
    if (t < nearest) {
      vec3 p = abs(h + dir * t);
      if (p.x + p.y < .18 + .018 * abs(dir.x) && p.z + p.y < .095 + .018 * abs(dir.z)) { nearest = t; cloth = .038 + .024 * smoothstep(.01, .055, p.y); }
    }
    for (int j = -1; j <= 1; j += 2) {
      t = box_(q - vec3(float(j) * .073, .166, .0), inv, vec3(.007, .024, .007));
      if (t < nearest) { nearest = t; cloth = .115; }
    }
  }
  through = 0.;
  if (abs(vGo.z) > .5) {
    vec3 a = o - vec3(vGo.z * .5 * uCabX, uCab.x, front);
    // The driver leans forward, hands at either side of the tilted wheel.
    float face = min(ball_(a - vec3(.0, .232, -.21), d, vec3(.094, .124, .11)), ball_(a - vec3(.0, .21, -.301), d, vec3(.06, .042, .037)));
    float shirt = ball_(a - vec3(.0, .0, -.165), d, vec3(.228, .175, .135));
    for (int j = -1; j <= 1; j += 2) {
      vec3 arm = a - vec3(.163 * float(j), .048, -.407);
      shirt = min(shirt, ball_(arm, d, vec3(.054, .051, .206)));
      face = min(face, ball_(arm + vec3(.0, .0, .20), d, vec3(.04, .042, .05)));
    }
    float den = d.z - d.y * .38;
    if (abs(den) > .001) {
      float wheel = (-.635 - a.z + a.y * .38) / den;
      vec2 p = a.xy + wheel * d.xy;
      if (wheel > 0. && wheel < min(nearest, min(face, shirt)) && (abs(length(p) - .175) < .017 || (abs(p.x) < .174 && abs(p.y) < .022))) return vec3(.019);
    }
    if (shirt < min(face, nearest)) return vec3(.04, .052, .069);
    if (face < nearest) {
      vec3 p = a + face * d;
      return p.y + .42 * (p.z + .21) > .27 ? vec3(.024, .019, .017) : vec3(.15, .085, .054);
    }
  }
  if (nearest < 30.) return vec3(cloth * max(.5, 1. - .14 * nearest));
  float t = (sign(d.x) * uCabX - o.x) * inv.x;
  vec3 e = o + t * d;
  float y = e.y - uCab.x, deep = e.z - uCab.z;
  // Sill, pillars and the rake of the windscreen on the other side.
  if (o.x * d.x < 0. && t > .2 && y > .024 && e.y < uCab.y - .042 && deep > .18 + y * 1.45 && deep < span - .22 - y * .7 && abs(e.z - front - .18 + y * .14) > .067) through = .27 * smoothstep(.24, .85, abs(d.x));
  if (uTrim > .5 && abs(d.z) > .45) {
    float farZ = d.z < 0. ? uCab.z + .49 : uCab.w - .32;
    vec3 end = o + d * ((farZ - o.z) / d.z);
    if ((farZ - o.z) * d.z > .4 && abs(end.x) < .75 * uCabX && end.y > uCab.x + .06 && end.y < uCab.y - .08) through = .21 * smoothstep(.45, .9, abs(d.z));
  }
  return vec3(.019, .022, .026) * (.55 + .65 * smoothstep(-.12, .1, y));
}`;

// One small alphabet for the whole fleet. Draw it after the cars load.
const LETTERS = { value: null as THREE.CanvasTexture | null };
let heading = '';
function letters() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 48px sans-serif';
  [...'0123456789BCDFGHJKLMNPRSTVWXYZ'].forEach((ch, i) => g.fillText(ch, (i % 8) * 32 + 16, (i >> 3) * 52 + 28, 26));
  g.font = 'bold 35px sans-serif'; g.fillText(heading, 128, 234, 246);
  const t = new THREE.CanvasTexture(c); t.flipY = false;
  LETTERS.value?.dispose(); LETTERS.value = t;
}

/** The taxis of the city: the second colour of each and where it goes, 1 on the doors, 2 on the roof, 3 in a stripe. */
const TWO = { value: Array.from({ length: 6 }, () => new THREE.Vector4()) };
export function trafficIn(all: Taxi[], cc: string, title: string) {
  if (heading !== title) { heading = title; if (LETTERS.value) letters(); }
  if (title || ['us', 'ca', 'mx', 'jp'].includes(cc)) PANEL.value.set(.1525, .07625); else PANEL.value.set(.2, .062);
  all.slice(0, 6).forEach((t, i) => { const c = new THREE.Color(t.two ?? 0); TWO.value[i].set(c.r, c.g, c.b, t.where ? ['doors', 'roof', 'stripe'].indexOf(t.where) + 1 : 0); });
}

/** Varnish over any colour, glass that you can look through, lamps, and wheels that turn. */
function paint(p: Sheet, size: [number, number], pic: THREE.Texture): THREE.MeshStandardMaterial {
  const [y0, y1, z0, z1, x] = p.cabin, s = size[1], n = (v: number) => v.toFixed(4), half = n((p.long * s) / 2);
  // Centres of the releases, just ahead of each seam. Trucks and SUVs have their own.
  const pulls = p.id === 'hatchback' ? new THREE.Vector4(.125, .94, 1.03, 1) : p.id === 'saloon' ? new THREE.Vector4(-.03, .85, 1.03, .9) : new THREE.Vector4(0, -1, 0, -1);
  const own = { uPickup: { value: p.id === 'pickup' ? 1 : 0 }, uLetters: LETTERS, uPanel: PANEL, uAlong: { value: s }, uPull: { value: pulls.multiplyScalar(s) }, uPic: { value: pic }, uCab: { value: new THREE.Vector4(y0 * s, y1 * s, z0 * s, z1 * s) }, uCabX: { value: x * size[0] }, uHalf: { value: +half }, uTrim: { value: p.high < 2.2 ? 1 : 0 }, uTwo: TWO, uTrack: { value: 0.42 * Math.min(p.wide, 2.3) * size[0] }, ...back };
  return patch(moving(new THREE.MeshStandardMaterial({ envMapIntensity: 0.9 })), 'car', [
    DRIFT + ' uniform vec2 uPanel; uniform float uAlong, uTrack; attribute float part; attribute vec2 hub; attribute vec3 go; attribute vec4 feel; varying vec4 vFeel; varying float vPart, vCab; flat varying float vWhich; varying vec3 vAt, vRay, vGo; varying vec2 vPic;', /* glsl */ `
    vPart = part; vAt = position; vPic = uv; vCab = floor((go.z + 2.) / 4.); vGo = vec3(go.xy, go.z - 4. * vCab); vWhich = floor(feel.w * .25 + .5);
    if (part > 1.5 && part < 3.5) { float a = -go.x / max(hub.x, .2), c = cos(a), s_ = sin(a); vec2 q = position.yz - hub; transformed.yz = hub + vec2(q.x * c - q.y * s_, q.x * s_ + q.y * c);
      // The front wheels steer.
      if (hub.y < 0. && abs(feel.z) > .002) { vec2 o = vec2(sign(position.x) * uTrack, hub.y), w = transformed.xz - o; float k = cos(feel.z), m_ = sin(feel.z); transformed.xz = o + vec2(w.x * k - w.y * m_, w.x * m_ + w.y * k); } }
    else {
      if (part == 4. || part == 6.) {
        transformed.x = sign(position.x) * uPanel.x;
        transformed.yz += hub * (uPanel.y / (.07625 * uAlong) - 1.);
      }
      transformed.y += (position.z * feel.x - position.x * feel.y) * smoothstep(.15, .5, position.y); transformed.x += feel.y * (position.y - .4);
    }
    vFeel = vec4(feel.xyz, feel.w - 4. * vWhich);
    vRay = position - (inverse(modelMatrix * instanceMatrix) * vec4(cameraPosition, 1.)).xyz; ${DRIFTED}`,
  ], [`varying vec4 vFeel; varying float vPart, vCab; flat varying float vWhich; uniform vec4 uTwo[6]; varying vec3 vAt, vRay, vGo; varying vec2 vPic; uniform sampler2D uPic, uLetters; uniform vec2 uPanel; uniform vec4 uCab, uPull; uniform float uCabX, uHalf, uTrim, uPickup;\n${PAINT}`, /* glsl */ `
    float sRough = .5, sMetal = 0., pane = 0., lack = 0., part = floor(vPart + .5), away = length(vViewPosition); vec3 sGlow = vec3(0.); vec4 t = texture2D(uPic, vPic); vec3 c = t.rgb;
    float near_ = 1. - smoothstep(3., 4., away), through = 0.;
    // Width of a pixel in normalized device coordinates, before any discard.
    float pixel_ = dFdx(vNow.x * gl_FragCoord.w);
    vec2 picStep = fwidth(vPic) * vec2(1280., 1024.);
    // Both pickup lenses have their own island on the sheet. The cover stays put as the bowls behind it shift.
    bool pickup = uPickup > .5 && away < 70.;
    vec2 lens = vec2(826. - vPic.y * 1024., 1004. - vPic.x * 1280.);
    if (pickup && part < .5 && vAt.z < -2.2 && all(greaterThan(lens, vec2(-4.))) && all(lessThan(lens, vec2(101., 79.)))) {
      vec3 ray = normalize(vRay);
      vec2 tilt = vec2(.83 * ray.x * sign(vAt.x) + .55 * ray.z, .95 * ray.y + .31 * ray.z);
      vec2 q = lens + tilt * 5.;
      vec2 bowl = q.x < 37. ? (q - vec2(19., 45.)) / 17. : (q - vec2(52., 45.)) / 14.;
      float r = length(bowl), rim = 1. - smoothstep(.96, 1.06, r), core = 1. - smoothstep(.27, .39, r);
      float strip = (1. - smoothstep(5., 6., abs(q.y - 13.))) * (1. - smoothstep(12., 14., abs(q.x - 17.)));
      float amber = smoothstep(67., 70., lens.x), glint = 1. - smoothstep(.0, .45, length(bowl - tilt * .72 + vec2(.0, .31)));
      float silver = .19 + .4 * abs(bowl.y) + glint * .75 + .07 * cos(28. * r);
      c = mix(vec3(.048, .053, .062), vec3(.9, .94, 1.) * silver, rim);
      c = mix(c, vec3(.35, .38, .42), max(strip, core));
      c = mix(c, vec3(.73, .21, .026) * (.83 + .14 * cos(lens.x * 2.4)), amber);
      float on = step(.5, abs(vGo.z)), flash = step(.5, sign(vAt.x) * vFeel.w) * step(.45, fract(uTime * 1.4 + vWhich / 4194304.));
      sGlow = on * (vec3(1., .95, .86) * (core + .28 * rim + .16 * strip) * (1. - amber) * (1. + uNight * 5.) + vec3(1., .26, .018) * amber * (.22 * uNight + 3. * flash));
      sRough = .105; sMetal = .32 * rim; lack = 1.;
    } else if (part < 1.5) {
      lack = smoothstep(.53, .72, t.a); pane = part > .5 ? 1. : 1. - smoothstep(.12, .4, t.a);
      // The bus windscreen reaches below the side windows. Leave the lenses lower down alone.
      if (near_ > 0. && part < .5 && t.a < .5 && vAt.y > min(uCab.x - .1, 1.25)) {
        // Smooth the steps before cutting a fine edge against the rubber. Phones start one level smaller.
        float mask_ = textureLod(uPic, vPic, textureSize(uPic, 0).x > 640 ? 1.75 : .75).a;
        float w = clamp(.11 * max(picStep.x, picStep.y), .01, .14);
        pane = mix(pane, 1. - smoothstep(.26 - w, .26 + w, mask_), near_);
      }
      vec3 coat = vColor.rgb;
      if (vCab > .5) { // a taxi in two colours
        vec4 two = uTwo[int(vCab + .5) - 1]; float side = step(uCabX * .8, abs(vAt.x)), belt = uCab.x - .05, deep = uCab.w - uCab.z;
        float there = two.w < .5 ? 0. : two.w < 1.5 ? side * step(vAt.y, belt) * step(.3, vAt.y) * step(uCab.z + .2 * deep, vAt.z) * step(vAt.z, uCab.w - .16 * deep) : two.w < 2.5 ? smoothstep(-.01, .01, vAt.y - mix(uCab.x, uCab.y, .72)) : side * step(abs(vAt.y - belt + .22), .075);
        coat = mix(coat, two.rgb, there);
      }
      c = mix(c, c * coat * 1.04, lack); sRough = mix(.42, .34, lack); sMetal = lack * mix(.45, .08, smoothstep(.12, .5, grey(coat))); { float edge_ = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), sparkle = away < 7. ? h21(floor(vAt.xy * 900.) + floor(vAt.z * 900.) * 7.) : .5; c *= 1. - lack * (.45 * edge_ - .1 * (sparkle - .5) * (1. - smoothstep(2., 7., away))); }
      c = mix(c, vec3(.018), uTrim * (1. - lack) * smoothstep(uCab.x - .09, uCab.x - .05, vAt.y));
      // The recess stays in the door. The pull stands 22 mm proud of it.
      if (uPull.y > 0. && away < 24. && abs(vAt.x) > .88 * uCabX) {
        vec2 q = vAt.zy - (vAt.z < .55 ? uPull.xy : uPull.zw);
        if (abs(q.y) < .085 && abs(q.x) < .16) {
          float w = .001 + away * .00065, hollow = length(q * vec2(.54, 1.) + vec2(0., .006));
          float shade = 1. - smoothstep(.042 - w, .042 + w, hollow);
          c = mix(c, c * (.21 - 2. * q.y) + .009, shade);
          vec2 h = q - vRay.zy * (.022 / max(abs(vRay.x), max(.01, .45 * away)));
          float bar = length(vec2(max(abs(h.x) - .075, 0.), h.y)) - .016;
          float trim = 1. - smoothstep(-w, w, abs(h.y - .009) - .003);
          c = mix(c, vec3(.009), 1. - smoothstep(.003 - w, .003 + w, bar));
          c = mix(c, coat * (.47 + 12. * h.y) + vec3(.053 + .39 * trim), 1. - smoothstep(-w, w, bar));
          lack *= 1. - .8 * shade * smoothstep(.0, .007, bar);
        }
      }
      // Dust from the road, low down.
      float mud = (1. - smoothstep(.14, .42, vAt.y)) * (.35 + .65 * vnoise(vAt.zy * 7. + vAt.x)) * (1. - pane); c = mix(c, vec3(.13, .12, .105), mud * .32); sRough += mud * .35; float shine = 1. - mud * .7;
      float end = uHalf - abs(vAt.z);
      if (lack < .3 && pane < .3 && end < 1.1 && (!pickup || vAt.z > 0.)) {
        float red = smoothstep(.22, .4, t.r) * smoothstep(2.2, 3.4, t.r / (max(t.g, t.b) + .02)), white = smoothstep(.35, .6, min(t.r, min(t.g, t.b)));
        // Whoever drives has the lamps on, dimly by day.
        float on = step(.5, abs(vGo.z)); if (vAt.z > 0.) sGlow += c * red * (.05 + on * (.3 + uNight * 1.6) + vGo.y * 3.6); else if (vAt.y > .42 && vAt.y < 1.25 && abs(vAt.x) > uCabX * .45) sGlow += vec3(1., .95, .86) * white * on * (.9 + uNight * 4.);
        if (abs(vFeel.w) > .5) sGlow = mix(sGlow, vec3(3.2, .95, .04), max(red, white) * step(uCabX * .62, vAt.x * vFeel.w) * step(.45, fract(uTime * 1.4 + vWhich / 4194304.)));
        shine = max(shine, .8 * max(red, white)); sRough = mix(sRough, .14, max(red, white));
      }
      if (pane > .01) {
        vec3 inside_ = vec3(.016, .018, .02);
        if (away < 26.) {
          float fade = 1. - smoothstep(18., 26., away);
          vec3 room = cabin_(vAt, normalize(vRay), through);
          through *= fade;
          inside_ = mix(inside_, room * vec3(.62, .68, .66), fade);
        }
        c = mix(c, inside_, pane);
      }
      sRough = mix(sRough, .05, pane); sMetal *= 1. - pane; lack = max(lack, .25) * shine * (1. - pane);
    } else if (part < 2.5) {
      c = vec3(.017) * (.8 + .4 * vnoise(vec2(atan(vAt.y, vAt.z) * 9., vAt.x * 60.))); sRough = .88;
      if (vPic.y == 0. && vPic.x < .595) {
        float disc = step(.22, vPic.x) * step(vPic.x, .51);
        c = mix(vec3(.012), vec3(.072, .065, .058), disc); sMetal = .65; sRough = .62 - .25 * disc;
      }
    }
    else if (part < 3.5) { sRough = .32; sMetal = .75; c = c * 1.15; }
    else if (part > 4.5) { c = vec3(.012); sRough = .95; }
    else { c = registration_(vPic); sRough = .45; }
    diffuseColor.rgb = c;`,
  // Varnish and glass mirror the street, more so at a low angle.
  /* glsl */ `if (lack + pane > .01) { vec3 vw = normalize(vViewPosition), rw = normalize((vec4(reflect(-vw, normal), 0.) * viewMatrix).xyz), at_ = cameraPosition + (vec4(-vViewPosition, 0.) * viewMatrix).xyz, nw = normalize((vec4(normal, 0.) * viewMatrix).xyz), mi = gloss_(rw, clamp(away / 90., 0., .8), lxAcross(at_, nw, rw), lxLamps(at_, nw, normalize(vec3(rw.x, .15, rw.z)))); float to = 1. - max(dot(vw, normal), 0.);
    sGlow += mix(mi, vec3(grey(mi)), .25 * pane) * mix(lack * mix(.075, .95, pow(to, 3.6)), mix(.08, .95, pow(to, 3.6)), pane); }`], (s) => s.replace('#include <opaque_fragment>', /* glsl */ `
    // Wait for snow, lamp glints and the sky. Only rays that cleared the seats and far frame can open.
    if (away >= 4.) { if (through * pane > sift_()) discard; }
    else if (through > 0.) {
      float glare_ = grey(sGlow + totalSpecular) * mix(1., 2.5, uNight);
      float clear_ = smoothstep(.14, .22, dot(geometryNormal, geometryViewDir)) * (1. - smoothstep(.2, .27, glare_));
      // By day a sloping pane mirrors the sky. It would open only in ragged spots between the clouds.
      clear_ *= 1. - (1. - uNight) * smoothstep(.4, .6, (vec4(geometryNormal, 0.) * viewMatrix).y);
      float cut_ = pane * mix(clear_, through, smoothstep(3.6, 4., away));
      if (cut_ >= 1.) discard;
      if (cut_ > 0.) {
        // Use Steady's horizontal jitter in pixels. Scramble the diagonal bands a little.
        float jitter_ = projectionMatrix[2].x / max(pixel_, 1e-6);
        float grain_ = fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)));
        if (cut_ > fract(52.9829189 * grain_ + .32 * h21(gl_FragCoord.xy) + jitter_)) discard;
      }
    }
    #include <opaque_fragment>`), own);
}

interface Car { shapes: [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]; look: THREE.Material; /** The middle of its roof. */ roof: [y: number, z: number] }
/** Fetched once, then kept for every city. */
export const cars = once(async (): Promise<Car[]> => {
  const { head, view } = await unpack<{ cars: Sheet[] }>(FILES['../assets/cars/cars.bin']), half = small();
  const sheets = new Map(await Promise.all(head.cars.map(async (p) => [p.id, { p, pic: await sheet(FILES[`../assets/cars/${p.id}.webp`], half ? [480, 384] : undefined) }] as const)));
  letters();
  return KINDS.map(({ body, size: [across, along] }) => {
    const { p, pic } = sheets.get(body)!;
    const shapes = p.lods.map((l) => {
      const g = new THREE.BufferGeometry(), n = Float32Array.from(view(Int8Array, l.nor), (v, i) => v / (i % 3 ? along : across));
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(view(Int16Array, l.pos), (v, i) => (v / 4000) * (i % 3 ? along : across)), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.normalizeNormals();
      g.setAttribute('uv', new THREE.BufferAttribute(view(Uint16Array, l.uv), 2, true));
      g.setAttribute('part', new THREE.BufferAttribute(Float32Array.from(view(Uint8Array, l.part)), 1));
      g.setAttribute('hub', new THREE.BufferAttribute(Float32Array.from(view(Int16Array, l.hub), (v) => (v / 4000) * along), 2));
      return g.setIndex(new THREE.BufferAttribute(view(Uint16Array, l.index), 1));
    }) as Car['shapes'];
    return { shapes, look: paint(p, [across, along], pic), roof: [p.cabin[1] * along, ((p.cabin[2] + p.cabin[3]) / 2 - 0.15) * along] };
  });
}, plan.cars > 0);

/** The box with a lamp in it on the roof of a taxi. */
function cabSign(): [THREE.BufferGeometry, THREE.Material] {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = 128; c.height = 48;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 48); g.fillStyle = '#15171a'; g.font = '700 38px "Overpass Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TAXI', 64, 27, 112);
  const map = new THREE.CanvasTexture(c), b = new THREE.BoxGeometry(0.46, 0.16, 0.17).translate(0, 0.1, 0), uv = b.attributes.uv;
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  // Only its front and back have letters.
  for (let i = 0; i < 16; i++) uv.setXY(i, 0.02, 0.02);
  return [b, carried(new THREE.MeshStandardMaterial({ map, color: 0xffe9b0, emissiveMap: map, emissive: 0xffd98a, roughness: 0.4 }))];
}

/** A vehicle that stands or drives. rolled: how many metres it has driven. brake: 1 while it slows down. driver: which side someone sits on, -1 left, 1 right, 0 nobody. taxi: which one of the city's, from 1 on. dip, lean: how the body sits on its springs. blink: to the left -1, to the right 1. */
export interface Vehicle { kind: number; seed: number; colour: THREE.Color; x: number; y: number; z: number; yaw: number; pitch: number; roll: number; rolled: number; brake: number; driver: number; taxi: number; dip: number; lean: number; steer: number; blink: number; /** Who it is, for the way it has come. */ who?: object }
export const standing = (kind: number, colour: THREE.Color, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, seed = hash(x * 10, z * 10, kind)): Vehicle => ({ kind, seed, colour, x, y, z, yaw, pitch, roll, rolled: 0, brake: 0, driver: 0, taxi: 0, dip: 0, lean: 0, steer: 0, blink: 0 });

/** One kind of vehicle at one distance. */
export class Row extends Many {
  readonly feel: THREE.InstancedBufferAttribute;
  constructor(g: THREE.BufferGeometry, m: THREE.Material, max: number) { super(g, m, max, false, true, 'go', true); this.mesh.receiveShadow = true; this.feel = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.feel.setUsage(THREE.DynamicDrawUsage); g.setAttribute('feel', this.feel); }
  put(v: Vehicle) {
    const i = this.add(v.x, v.y, v.z, v.yaw, v.pitch, 1, v.roll); this.tint(i, v.colour); this.own!.setXYZ(i, v.rolled, v.brake, v.driver + 4 * v.taxi);
    // Two low bits for the turn signal, leaving 22 for the serial in an exact float.
    this.feel.setXYZW(i, v.dip, v.lean, v.steer, 4 * Math.floor(v.seed * 4194304) + v.blink); this.follow(i, v.who ?? null, v.yaw); return i;
  }
  done() { super.done(); this.feel.needsUpdate = true; }
}
/** All vehicles, those that stand and those that drive. Each frame only those in view are drawn, with as many triangles as one can see from there. */
export class Fleet {
  /** Filled anew every few metres, and every frame. */ readonly parked: Vehicle[] = []; readonly moving: Vehicle[] = [];
  private rack?: Many;
  private rows: Row[][] = []; private dark: Many[] = []; private under = new Under(140); private cabs: Many; private roofs: [number, number][] = []; private cancel: () => void; private closest = 24;
  get ready() { return this.rows.length > 0; }
  constructor(private group: THREE.Group, private eye: Eye, ready?: () => void, snowy = false) {
    if (snowy) { this.rack = skiRack(); group.add(this.rack.mesh); }
    this.cabs = new Many(...cabSign(), 60, false, false, undefined, true); this.group.add(this.under.mesh, this.cabs.mesh);
    this.cancel = cars((all) => {
      this.rows = all.map((c) => {
        const mat = snowy ? c.look.clone() : c.look;
        if (snowy) {
          moving(mat).onBeforeCompile = c.look.onBeforeCompile;
          mat.customProgramCacheKey = c.look.customProgramCacheKey;
          frost(mat, 'car');
        }
        return c.shapes.map((g, i) => new Row(g.clone(), mat, [20, 90, 260][i]));
      });
      this.roofs = all.map((c) => c.roof);
      // Shadows come from a plain body that is not drawn itself.
      this.dark = all.map((c) => { const m = new Many(c.shapes[2].clone(), new THREE.MeshBasicMaterial(), 60, true); m.mesh.layers.set(NEARER); return m; });
      for (const m of [...this.rows.flat(), ...this.dark]) { m.done(); group.add(m.mesh); }
      ready?.();
    });
  }
  show() {
    const { eye, rows } = this; if (!rows.length) return;
    for (const m of [...rows.flat(), ...this.dark, this.under, this.cabs]) m.n = 0;
    if (this.rack) this.rack.n = 0;
    let fine = 0;
    for (const v of [...this.moving, ...this.parked]) {
      const away = Math.hypot(v.x - eye.at.x, v.z - eye.at.z), { long, wide } = KINDS[v.kind], seen = eye.in(v.x, v.y + 1, v.z, long * 0.6);
      if (away < 48 && !this.dark[v.kind].full) this.dark[v.kind].add(v.x, v.y, v.z, v.yaw, v.pitch, 1, v.roll);
      if (!seen) continue;
      const lod = away < this.closest ? 0 : away < 75 ? 1 : 2, set = rows[v.kind], m = set[lod].full ? set[2] : set[lod]; if (m.full) continue;
      if (!lod) fine++;
      const i = m.put(v);
      if (away < 90) this.under.put(wide * 1.3, long * 1.1, 0.72, v.x, v.y, v.z, v.yaw, v.pitch, v.roll);
      const top = v.taxi ? this.cabs : this.rack && !v.who && v.kind !== 3 && away < 85 && Math.abs(Math.sin(v.x * 23 + v.z * 6)) < .34 ? this.rack : null;
      if (!top || top.full) continue;
      const a = m.mesh.instanceMatrix.array, o = i * 16, [up, back] = this.roofs[v.kind];
      top.add(v.x + a[o + 4] * up + a[o + 8] * back, v.y + a[o + 5] * up + a[o + 9] * back, v.z + a[o + 6] * up + a[o + 10] * back, v.yaw, v.pitch, 1, v.roll);
    }
    // Few are drawn finest: where many stand close together, that begins closer.
    this.closest = Math.max(8, Math.min(22, this.closest + (fine > 7 ? -0.4 : 0.2)));
    for (const m of [...rows.flat(), ...this.dark, this.under, this.cabs]) m.done();
    this.rack?.done();
    (this.cabs.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.2 + shared.night.value * 1.6;
  }
  close() {
    this.cancel();
    if (this.rack) {
      const m = this.rack.mesh; m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose();
      for (const rows of this.rows) (rows[0].mesh.material as THREE.Material).dispose();
    }
    const l = this.cabs.mesh.material as THREE.MeshStandardMaterial; l.map?.dispose(); l.dispose();
    for (const m of [...this.rows.flat(), ...this.dark, this.under, this.cabs]) { m.mesh.removeFromParent(); m.mesh.geometry.dispose(); m.mesh.dispose(); }
  }
}

/** How many of a thousand cars are of each kind. Americans drive tall cars and pickups, Europeans and Japanese small ones. */
const STREETS: Record<string, number[]> = { us: [270, 370, 100, 170, 35, 35, 14, 4, 2], ca: [260, 370, 140, 150, 25, 35, 14, 4, 2], au: [240, 330, 210, 130, 30, 40, 14, 4, 2], mx: [340, 240, 260, 80, 15, 40, 20, 4, 1], br: [300, 220, 370, 50, 5, 30, 20, 4, 1], cn: [440, 330, 150, 8, 7, 40, 20, 4, 1], in: [280, 220, 420, 8, 12, 35, 20, 4, 1], jp: [300, 210, 410, 0, 0, 60, 15, 4, 1], '': [270, 260, 380, 6, 9, 50, 20, 4, 1] };
/** Which kind a car is, from a number between 0 and 1 that belongs to it. Buses, ambulances and fire engines don't stand parked along the street, and seldom does a lorry. */
export function kindOf(cc: string, seed: number, parked = false): number {
  const s = STREETS[cc] ?? STREETS[''], n = parked ? 5 : s.length;
  let v = seed * s.slice(0, n).reduce((a, b) => a + b, 0), k = 0;
  while (k < n - 1 && (v -= s[k]) >= 0) k++;
  return k;
}
/** Most cars are white, black or grey, everywhere. Lorries and buses are mostly white. */
const PAINTS = [0xe4e5e3, 0xe4e5e3, 0xe4e5e3, 0xdcdedd, 0xdedbd2, 0x101113, 0x101113, 0x15171a, 0x121416, 0x4b4f53, 0x4b4f53, 0x5d6165, 0x393c40, 0xa3a7aa, 0xa3a7aa, 0x8b9093, 0x1b2a40, 0x24374f, 0x3f566d, 0x5c1518, 0x7b1a1c, 0x2c3a33, 0x6f6759].map((c) => new THREE.Color(c));
export const paintOf = (kind: number, seed: number) => PAINTS[kind > 6 || (kind > 4 && (seed * 613) % 1 < 0.7) ? 0 : Math.floor((seed * 997) % PAINTS.length)];
