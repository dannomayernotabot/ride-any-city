import { KINDS, COLOURS, paintIndex } from '../shared/cars';
export { KINDS, kindOf } from '../shared/cars';
import { frost, skiRack } from './snow';
import * as THREE from 'three';
import { hash, smooth } from '../shared/geo';
import { plan } from '../machine';
import type { Taxi } from '../shared/street';
import { back, DRIFT, DRIFTED, moving } from './film/marks';
import { carried, type Eye, Many, send, Under } from './many';
import { patch, world as shared } from './materials';
import { NEARER } from './shade';
import { once, type Piece, sheet, small, unpack } from './pack';

// The vehicles are models by Open Robotics, rounded off and prepared by tools/cars.mjs. The paint, the glass and the lights are ours.

const FILES = import.meta.glob<string>('../assets/cars/*.{bin,webp}', { eager: true, query: '?url', import: 'default' });
interface Shape { pos: Piece; nor: Piece; uv: Piece; part: Piece; hub: Piece; index: Piece; tris: number }
interface Sheet { id: string; long: number; wide: number; high: number; cabin: [y0: number, y1: number, z0: number, z1: number, x: number]; lods: [Shape, Shape, Shape] }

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
// Light through the windscreen and side windows, with a little bounce up off the dash.
float shade_(vec3 n) {
  vec3 light = mix(vec3(vGo.x, uSun.y, vGo.w), vec3(.4, -.45, -.8), uNight);
  return .45 + .28 * n.y - .18 * n.z + .86 * max(dot(n, light), .0);
}
float soft_(vec2 p, vec2 r) {
  vec2 q = p / r;
  return 1. - smoothstep(.06, 1.4, dot(q, q));
}
// Work in the turning head's frame, in metres from the middle of the skull.
vec3 face_(vec3 p, vec3 n, vec3 flesh, float cut, float beard) {
  float x = abs(p.x), y = p.y, front = smoothstep(.006, .065, -p.z);
  vec3 skin = flesh, hair = mix(vec3(.012, .009, .008), vec3(.123, .076, .043), cut * cut * cut);
  float line = .031 - .57 * p.z - .038 * smoothstep(.05, .075, x) + p.x * (.32 - cut * .5);
  float fringe = smoothstep(line - .012, line, y + .014 * cut);
  fringe = max(fringe, smoothstep(-.025, -.008, p.z) * smoothstep(-.072, -.049, y + .05 * step(.74, cut)));
  float jaw = smoothstep(.055, .084, -y + .55 * x) * (1. - soft_(vec2(x, y + .063), vec2(.032, .018)));
  float moustache = soft_(vec2(x, y + .047 + .14 * x), vec2(.034, .008));
  skin = mix(skin, hair, max(fringe, smoothstep(.41, .96, beard) * max(jaw, .66 * moustache)));
  if (front > .0) {
    vec2 eye = vec2(x - .032, y + .003);
    float socket = soft_(eye, vec2(.026, .021)), lid = soft_(eye, vec2(.016, .0045));
    float brow = soft_(eye - vec2(.0, .016 - 12. * eye.x * eye.x), vec2(.022, .006));
    float lip = soft_(vec2(x, y + .061 - .12 * x), vec2(.026, .006));
    float bridge = soft_(vec2(x, y + .015), vec2(.011, .03));
    skin *= 1. + front * (.32 * bridge - .41 * socket - .51 * brow - .64 * lip);
    skin = mix(skin, skin * (.12 + .51 * smoothstep(.003, .012, abs(eye.x))), front * lid);
    skin *= 1. - .42 * soft_(vec2(x, y + .036), vec2(.016, .007));
  }
  float ear = soft_(vec2(p.z, y + .014), vec2(.018, .031));
  skin = mix(skin, flesh * (.65 + .44 * smoothstep(.0, .75, ear)), ear);
  return skin * shade_(n);
}
void driver_(vec3 a, vec3 d, float detail, inout float nearest, inout vec3 colour) {
  // One stable set of colours per car, independent of the lane or batch.
  vec4 style = fract(vWhich * vec4(.000173, .000331, .000479, .000719));
  vec3 skin = mix(vec3(.087, .034, .019), vec3(.49, .263, .166), style.x);
  vec3 shirt = style.w < .3 ? vec3(.093, .037, .03) : style.w < .6 ? vec3(.035, .043, .041) : vec3(.044, .075, .12);
  vec3 h = a - vec3(.0, .225, -.214), ray = d;
  mat2 rot = mat2(1.);
  if (detail > .0) {
    float turn = vFeel.z * .58 * detail;
    rot = mat2(cos(turn), -sin(turn), sin(turn), cos(turn));
    h.xz = rot * h.xz; ray.xz = rot * ray.xz;
  }
  vec3 skull = vec3(.085, .119, .105);
  // The jaw sits farther forward than the crown.
  vec3 q = vec3(h.xy, h.z - .24 * h.y), l = vec3(ray.xy, ray.z - .24 * ray.y);
  float t = ball_(q, l, skull);
  if (detail > .0) {
    vec3 nose = vec3(.0, -.017, -.103), r = vec3(.015, .024, .019);
    float tip = ball_(h - nose, ray, r);
    if (tip < min(t, nearest)) {
      vec3 n = normalize((h + ray * tip - nose) / (r * r)); n.xz = n.xz * rot;
      nearest = tip; colour = skin * shade_(n) * (.86 + .32 * n.y);
    }
  }
  if (t < nearest) {
    vec3 p = h + ray * t;
    nearest = t; colour = p.y + .55 * p.z > .01 ? vec3(.027, .019, .014) : skin;
    if (detail > .0) {
      vec3 n = (q + l * t) / (skull * skull); n.y -= .24 * n.z; n.xz = n.xz * rot;
      colour = mix(colour, face_(p, normalize(n), skin, style.y, style.z), detail);
    }
  }
  vec3 body = a - vec3(.0, -.153, -.17);
  t = ball_(body, d, vec3(.239, .29, .14));
  if (t < nearest) {
    nearest = t; colour = shirt;
    if (detail > .0) {
      vec3 p = body + d * t;
      // The belt comes over the shoulder nearest the door.
      float strap = abs(vGo.z * p.x - .76 * p.y + .085);
      colour = mix(vec3(.013, .015, .019), shirt, smoothstep(.024, .03, strap));
      colour *= shade_(normalize(p * vec3(.34, .23, 1.))) * (.36 + .64 * smoothstep(.055, .14, length(p.xz)));
    }
  }
  if (detail > .0) {
    t = ball_(a - vec3(.0, .116, -.19), d, vec3(.06, .086, .06));
    if (t < nearest) { nearest = t; colour = skin * .39; }
  }
  // Bent sleeves rise from the elbows to the wheel. The thumb wraps inside the rim.
  vec3 sleeve = vec3(d.x, d.y + .355 * d.z, d.z);
  for (int j = -1; j <= 1; j += 2) {
    float side = float(j);
    if (detail > .0) {
      vec3 shoulder = a - vec3(.18 * side, -.05, -.211);
      t = ball_(shoulder, d, vec3(.071, .149, .09));
      if (t < nearest) {
        vec3 p = shoulder + t * d;
        nearest = t; colour = shirt * shade_(normalize(p * vec3(1., .23, .62))) * (.6 + .4 * smoothstep(-.05, .08, p.y));
      }
    }
    vec3 arm = a - vec3(.186 * side, -.008, -.385);
    arm.y += .355 * arm.z;
    t = ball_(arm, sleeve, vec3(.06, .058, .211));
    if (t < nearest) {
      nearest = t; colour = shirt;
      if (detail > .0) {
        vec3 p = arm + sleeve * t;
        colour *= shade_(normalize(vec3(p.xy, .08 * p.z))) * (.55 + .45 * smoothstep(-.174, -.155, p.z));
      }
    }
    vec3 hand = a - vec3(.166 * side, .063, -.602);
    t = ball_(hand, d, vec3(.034, .047, .06));
    if (t < nearest) {
      nearest = t; colour = skin;
      if (detail > .0) {
        vec3 p = hand + d * t;
        colour *= shade_(normalize(p * vec3(1., .6, .41)));
        colour *= 1. - .24 * smoothstep(.0, .032, -p.z) * smoothstep(.2, .9, cos(355. * (p.y - side * p.x * .33)));
      }
    }
    if (detail > .0) {
      vec3 thumb = hand - vec3(-.03 * side, -.008, .018);
      t = ball_(thumb, d, vec3(.022, .014, .028));
      if (t < nearest) { nearest = t; colour = skin * shade_(normalize((thumb + d * t) * vec3(.45, 1., .25))); }
    }
  }
  float den = d.z - d.y * .38;
  if (abs(den) > .001) {
    float wheel = (-.635 - a.z + a.y * .38) / den;
    vec2 p = a.xy + wheel * d.xy;
    float rim = abs(length(p) - .175);
    if (wheel > 0. && wheel < nearest && (rim < .017 || (abs(p.x) < .174 && abs(p.y) < .022) || length(p) < .077)) {
      float pad = 1. - smoothstep(.052, .076, length(p));
      nearest = wheel; colour = vec3(.009 + .024 * (1. - smoothstep(.0, .017, rim)) + .013 * pad + .06 * max(.0, p.y));
    }
  }
}
/** The nearest upholstery stops the ray. Only the far windows let the street through. */
vec3 cabin_(vec3 o, vec3 d, float detail, out float through) {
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
      vec3 p = q + dir * t;
      // Round the shoulder only. The foot of the seat continues below the sill.
      float side = abs(p.x);
      if (side + p.y < .343 + .045 * abs(dir.x)) {
        nearest = t; cloth = .023 + .024 * smoothstep(.075, .155, p.y);
        if (detail > .0) {
          float bolster = smoothstep(.14, .17, side) - smoothstep(.18, .236, side);
          float seam = 1. - smoothstep(.0, .008, abs(side - .144));
          cloth *= 1. + detail * (.58 * bolster - .45 * seam - .52 * smoothstep(.19, .236, side) - .58 * smoothstep(.01, .25, -p.y));
        }
      }
    }
    // A shallow pad on two steel rods, with 45 mm of air below it.
    vec3 h = q - vec3(.0, .244, .0);
    t = box_(h, inv, vec3(.139, .055, .052));
    if (t < nearest) {
      vec3 p = h + dir * t;
      if (abs(p.x) + abs(p.y) < .18 + .018 * abs(dir.x) && abs(p.z) + abs(p.y) < .095 + .018 * abs(dir.z)) {
        nearest = t; cloth = (.018 + .045 * smoothstep(-.05, .058, p.y)) * (1. - .48 * smoothstep(.10, .14, abs(p.x)));
      }
    }
    for (int j = -1; j <= 1; j += 2) {
      t = box_(q - vec3(float(j) * .073, .166, .0), inv, vec3(.007, .024, .007));
      if (t < nearest) { nearest = t; cloth = .115; }
    }
  }
  through = 0.;
  vec3 colour = vec3(.72, .83, .98) * cloth * max(.42, 1. - .24 * nearest);
  if (detail > .0) {
    // Top and rolled lip of the dash, just beyond the wheel.
    vec3 dash = o - vec3(.0, uCab.x - .13, front - 1.07);
    float t = box_(dash, vec3(inv.xy, (d.z < .0 ? -1. : 1.) / max(abs(d.z), .00001)), vec3(uCabX, .15, .34));
    if (t < nearest) {
      vec3 p = dash + d * t;
      float lip = 1. - smoothstep(.0, .026, abs(p.z - .317));
      float vent = smoothstep(.024, .029, abs(p.z + .06)) + smoothstep(.58, .64, abs(p.x));
      float light = smoothstep(.124, .151, p.y) * smoothstep(-.42, .3, p.z) + .45 * lip;
      nearest = t; colour = vec3(.024, .029, .036) * (.34 + light) * (.51 + .49 * min(1., vent));
    }
  }
  if (abs(vGo.z) > .5) {
    vec3 a = o - vec3(vGo.z * .5 * uCabX, uCab.x, front);
    if (box_(vec3(a.xy, a.z - .2 * a.y + .35), inv, vec3(.25, .35, .4)) < nearest)
      driver_(a, d, detail, nearest, colour);
  }
  if (nearest < 30.) return colour;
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
  float trim = .44 + .52 * smoothstep(-.12, .045, y);
  if (detail > .0 && t > .0 && deep > .0 && deep < span) {
    float rail = 1. - smoothstep(.0, .03, abs(y + .023));
    float latch = soft_(vec2(abs(e.z - front) - .49, y + .105), vec2(.094, .019));
    trim += detail * (.9 * rail + 2.4 * latch);
  }
  return vec3(.018, .022, .029) * trim;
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
  const mirror = new THREE.Vector4();
  if (MIRRORS[p.id]) mirror.fromArray(MIRRORS[p.id], 6).multiply(new THREE.Vector4(size[0], s, size[0], s));
  const own = { uMirror: { value: mirror }, uPickup: { value: p.id === 'pickup' ? 1 : 0 }, uLetters: LETTERS, uPanel: PANEL, uAlong: { value: s }, uPull: { value: pulls.multiplyScalar(s) }, uPic: { value: pic }, uCab: { value: new THREE.Vector4(y0 * s, y1 * s, z0 * s, z1 * s) }, uCabX: { value: x * size[0] }, uHalf: { value: +half }, uTrim: { value: p.high < 2.2 ? 1 : 0 }, uTwo: TWO, uTrack: { value: 0.42 * Math.min(p.wide, 2.3) * size[0] }, ...back };
  return patch(moving(new THREE.MeshStandardMaterial({ envMapIntensity: 0.9 })), 'car', [
    DRIFT + ' uniform vec3 uSun; uniform vec2 uPanel; uniform float uAlong, uTrack; attribute float part; attribute vec2 hub; attribute vec4 go; attribute vec4 feel; varying vec4 vFeel; varying float vPart, vCab, vMirror, vAir; flat varying float vWhich; varying vec3 vAt, vRay; varying vec4 vGo; varying vec2 vPic;', /* glsl */ `
    vMirror = part == 0. && hub.x != 0. ? normal.z : 0.;
    vAir = go.w; vPart = part; vAt = position; vPic = uv; vCab = floor((go.z + 2.) / 4.);
    // Keep the sun direction in car space beside the brake and driver.
    vGo = vec4(dot(instanceMatrix[0].xyz, uSun), go.y, go.z - 4. * vCab, dot(instanceMatrix[2].xyz, uSun)); vWhich = floor(feel.w * .25 + .5);
    if (part > 1.5 && part < 3.5) { float a = vGo.z == 0. ? go.x : -go.x / max(hub.x, .2), c = cos(a), s_ = sin(a); vec2 q = position.yz - hub; transformed.yz = hub + vec2(q.x * c - q.y * s_, q.x * s_ + q.y * c);
      // Parked wheels use the steering channel for suspension travel, in world metres.
      if (vGo.z == 0.) transformed -= vec3(instanceMatrix[0].y, instanceMatrix[1].y, instanceMatrix[2].y) * (sign(position.x * hub.y) * feel.z);
      else if (hub.y < 0. && abs(feel.z) > .002) { vec2 o = vec2(sign(position.x) * uTrack, hub.y), w = transformed.xz - o; float k = cos(feel.z), m_ = sin(feel.z); transformed.xz = o + vec2(w.x * k - w.y * m_, w.x * m_ + w.y * k); } }
    else {
      if (part == 0. && hub.x != 0.) {
        // The glass has its own plane, even where the casing curves away.
        vec3 n = vMirror > .35 ? vec3(-.28 * sign(hub.x), .0, 1.) : normal;
        if (vGo.z == 0.) {
          float s = sign(hub.x) * .94;
          mat2 fold = mat2(.342, s, -s, .342);
          transformed.xz = hub + fold * (position.xz - hub);
          n.xz = fold * n.xz;
        }
        vNormal = normalize(normalMatrix * mat3(instanceMatrix) * n);
      }
      if (part == 4. || part == 6.) {
        transformed.x = sign(position.x) * uPanel.x;
        transformed.yz += hub * (uPanel.y / (.07625 * uAlong) - 1.);
      }
      transformed.y += (position.z * feel.x - position.x * feel.y) * smoothstep(.15, .5, position.y); transformed.x += feel.y * (position.y - .4);
    }
    vFeel = vec4(feel.xyz, feel.w - 4. * vWhich);
    vRay = position - (inverse(modelMatrix * instanceMatrix) * vec4(cameraPosition, 1.)).xyz; ${DRIFTED}`,
  ], [`varying vec4 vFeel; varying float vPart, vCab, vMirror, vAir; flat varying float vWhich; uniform vec4 uTwo[6]; varying vec3 vAt, vRay; varying vec4 vGo; varying vec2 vPic; uniform sampler2D uPic, uLetters; uniform vec2 uPanel; uniform vec4 uCab, uPull, uMirror; uniform float uCabX, uHalf, uTrim, uPickup;\n${PAINT}`, /* glsl */ `
    float sRough = .5, sMetal = 0., pane = 0., lack = 0., part = floor(vPart + .5), away = length(vViewPosition); vec3 sGlow = vec3(0.); vec4 t = texture2D(uPic, vPic); vec3 c = t.rgb;
    float mirror = 0.; vec2 glass = vec2(0.);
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
        float on = step(.5, abs(vGo.z)); if (vAt.z > 0.) sGlow += c * red * (.05 + on * (.3 + uNight * 4.5) + vGo.y * 3.6); else if (vAt.y > .42 && vAt.y < 1.25 && abs(vAt.x) > uCabX * .45) sGlow += vec3(1., .95, .86) * white * on * (.9 + uNight * 4.);
        if (abs(vFeel.w) > .5) sGlow = mix(sGlow, vec3(3.2, .95, .04), max(red, white) * step(uCabX * .62, vAt.x * vFeel.w) * step(.45, fract(uTime * 1.4 + vWhich / 4194304.)));
        shine = max(shine, .8 * max(red, white)); sRough = mix(sRough, .14, max(red, white));
      }
      // Only the rear face of the hinged casing. Cut a soft gasket inside the rim.
      if (vMirror > .5 && away < 9.) {
        glass = (vec2(abs(vAt.x), vAt.y) - uMirror.xy) / uMirror.zw;
        float edge = length(max(abs(glass) - vec2(.66, .56), .0) * vec2(1.34, 1.));
        edge = max(edge, glass.y + .42 * glass.x - .64);
        float w = .018 + away * .014;
        mirror = (1. - smoothstep(.41 - w, .41 + w, edge)) * (1. - smoothstep(6., 9., away));
        c = vec3(.009); pane = lack = 0.; sMetal = mirror; sRough = .37 - .28 * mirror;
      }
      if (pane > .01) {
        vec3 inside_ = vec3(.016, .018, .02);
        if (away < 26.) {
          float fade = 1. - smoothstep(18., 26., away);
          float detail = 1. - smoothstep(6., 9., away);
          vec3 room = cabin_(vAt, normalize(vRay), detail, through);
          sGlow += room * vec3(.043, .059, .082) * (uNight * detail * pane);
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
  /* glsl */ `if (lack + pane + mirror > .01) {
    vec3 vw = normalize(vViewPosition), rw = normalize((vec4(reflect(-vw, normal), 0.) * viewMatrix).xyz);
    vec3 at_ = cameraPosition + (vec4(-vViewPosition, 0.) * viewMatrix).xyz, nw = normalize((vec4(normal, 0.) * viewMatrix).xyz);
    // The convex wing mirror takes in a wider angle, including the street below the horizon.
    if (mirror > .0) {
      rw.xz += vec2(rw.z, -rw.x) * (.39 * sign(vAt.x) * glass.x);
      rw = normalize(vec3(rw.x, .16 + .45 * glass.y + .18 * rw.y, rw.z));
    }
    vec4 other = lxAcross(at_, nw, rw);
    if (mirror > .0) {
      other.a = min(.32, other.a);
      other.rgb += (uLow + .23 * uSunColour + .045) * (.19 * (1. - smoothstep(-.1, .0, rw.y)));
    }
    vec3 mi = gloss_(rw, clamp(away / 90., 0., .8), other, lxLamps(at_, nw, normalize(vec3(rw.x, .15, rw.z))));
    float to = 1. - max(dot(vw, normal), 0.);
    sGlow += mix(mi, vec3(grey(mi)), .25 * pane) * (mix(lack * mix(.075, .95, pow(to, 3.6)), mix(.08, .95, pow(to, 3.6)), pane) + .76 * mirror);
  }`], (s) => s.replace('#include <opaque_fragment>', /* glsl */ `
    // The other pixels belong to the simple body above the street.
    if (vAir > sift_()) discard;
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

// Pivot in model metres, then the mirror on the 1280 by 1024 paint sheet.
// The casing and its arm share this patch. Last four: centre and radii of the glass in model metres.
const MIRRORS: Record<string, number[]> = {
  saloon: [.85, -.84, 448, 44, 758, 322, .876, 1.021, .111, .054],
  hatchback: [.88, -.60, 10, 769, 185, 851, .967, 1.026, .089, .058],
  pickup: [1.01, -1.09, 62, 211, 213, 510, 1.115, 1.38, .116, .086],
  offroad: [1.07, -.90, 897, 156, 1019, 251, 1.147, 1.565, .101, .049],
};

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
      // Body vertices have no wheel hub. Give each mirror its hinge so
      // parked cars fold it as one piece. The far mesh has no mirrors.
      if (MIRRORS[body] && l !== p.lods[2]) {
        const [x, z, u0, v0, u1, v1] = MIRRORS[body], { position, part, uv, hub } = g.attributes;
        for (let i = 0; i < position.count; i++) {
          if (part.getX(i) || position.getY(i) < .85 * along) continue;
          const u = uv.getX(i) * 1280, v = uv.getY(i) * 1024;
          if (u > u0 && u < u1 && v > v0 && v < v1) hub.setXY(i, Math.sign(position.getX(i)) * x * across, z * along);
        }
      }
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
export interface Vehicle { kind: number; seed: number; colour: THREE.Color; x: number; y: number; z: number; yaw: number; pitch: number; roll: number; rolled: number; brake: number; driver: number; taxi: number; dip: number; lean: number; steer: number; travel?: number; blink: number; /** Who it is, for the way it has come. */ who?: object }
export const standing = (kind: number, colour: THREE.Color, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, seed = hash(x * 10, z * 10, kind)): Vehicle => ({ kind, seed, colour, x, y, z, yaw, pitch, roll, rolled: 0, brake: 0, driver: 0, taxi: 0, dip: 0, lean: 0, steer: 0, blink: 0 });

/** One kind of vehicle at one distance. */
export class Row extends Many {
  readonly feel: THREE.InstancedBufferAttribute; private go: THREE.InstancedBufferAttribute;
  constructor(g: THREE.BufferGeometry, m: THREE.Material, max: number, private rest = 0) {
    super(g, m, max, false, true, undefined, true);
    const four = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('go', this.go = four()); g.setAttribute('feel', this.feel = four());
  }
  put(v: Vehicle, air = 0) {
    const i = this.add(v.x, v.y, v.z, v.yaw, v.pitch, 1, v.roll); this.tint(i, v.colour); this.go.setXYZW(i, v.driver ? v.rolled : this.rest, v.brake, v.driver + 4 * v.taxi, air);
    // Two low bits for the turn signal, leaving 22 for the serial in an exact float.
    this.feel.setXYZW(i, v.dip, v.lean, v.travel ?? v.steer, 4 * Math.floor(v.seed * 4194304) + v.blink); this.follow(i, v.who ?? null, v.yaw); return i;
  }
  done() { super.done(); if (this.n) { send(this.go, this.n); send(this.feel, this.n); } }
}

/** One draw for the whole view from above. Two open boxes, with sloping glass
 * between the sill and the roof. The instance axes give the actual dimensions. */
function overhead() {
  const pos: number[] = [], indices: number[] = [];
  const box = (bottom: number, top: number, w: number, l: number, inset: number) => {
    const ring = (x: number, y: number, z: number) => [[-x, y, -z], [-x, y, z], [x, y, z], [x, y, -z]];
    const a = ring(w, bottom, l), b = ring(w - inset * .5, top, l - inset);
    const face = (...points: number[][]) => {
      const i = pos.length / 3;
      pos.push(...points.flat()); indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    };
    face(...b);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(a[i], a[j], b[j], b[i]); }
  };
  box(.02, .64, .52, .515, .055); box(.64, 1, .45, .34, .12);
  const g = new THREE.BufferGeometry().setIndex(indices);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const height = { value: 1 }, m = moving(new THREE.MeshLambertMaterial({ alphaToCoverage: true }));
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, back, { uHeight: height, uSnow: shared.snow });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${DRIFT} attribute vec3 cab; uniform float uHeight, uSnow;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      bool glass = normal.y < .99 && normal.y > .1;
      if (glass || position.y > .64) transformed.z += cab.y;
      vec3 coat = glass ? vec3(.045, .059, .08) : vColor.rgb * smoothstep(.0, .55, position.y);
      float cap = normal.y > .99 ? .82 : glass && cab.z == 0. ? .35 : 0.;
      vColor.rgb = uSnow > 0. ? mix(coat, vec3(.71, .8, .94), cap) : coat;
      // Length and width in the finished picture, including the angle of view.
      mat4 car = modelViewMatrix * instanceMatrix;
      float depth = max(1., -car[3].z);
      vec2 offset = car[3].xy / depth;
      float span = max(length(car[0].xy + offset * car[0].z), length(car[2].xy + offset * car[2].z));
      float pixels = .5 * uHeight * projectionMatrix[1][1] * span / depth;
      vColor.a = cab.x * smoothstep(1., 2., pixels);
      ${DRIFTED}`);
  };
  const air = new Many(g, m, 3072, false, true, 'cab', true);
  air.mesh.onBeforeRender = r => { height.value = r.domElement.height; };
  return air;
}

const PARKING = 400;

/** All vehicles, those that stand and those that drive. Each frame only those in view are drawn, with as many triangles as one can see from there. */
export class Fleet {
  /** Filled anew every few metres, and every frame. */ readonly parked: Vehicle[] = []; readonly moving: Vehicle[] = [];
  private rack?: Many; private air?: Many;
  private rows: Row[][] = []; private dark: Many[] = []; private under = new Under(140); private cabs: Many; private roofs: [number, number][] = []; private cancel: () => void; private closest = 24;
  get ready() { return this.rows.length > 0; }
  private spread = 0;
  constructor(private group: THREE.Group, private eye: Eye, private street: number, ready?: () => void, snowy = false) {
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
        // Put a vertex at six o'clock even on nine- and six-sided tyres.
        return c.shapes.map((g, i) => new Row(g.clone(), mat, [20, 90, 260][i], [0, Math.PI / 18, Math.PI / 6][i]));
      });
      this.air = overhead(); group.add(this.air.mesh);
      this.roofs = all.map((c) => c.roof);
      // Shadows come from a plain body that is not drawn itself.
      this.dark = all.map((c) => { const m = new Many(c.shapes[2].clone(), new THREE.MeshBasicMaterial(), 60, true); m.mesh.layers.set(NEARER); return m; });
      for (const m of [...this.rows.flat(), ...this.dark]) { m.done(); group.add(m.mesh); }
      ready?.();
    });
  }
  /** Allow for a full step between searches and the camera behind the rider. */
  reach(over: number, step: number) {
    this.spread = smooth(25, 95, over);
    return this.spread ? PARKING + step + 10 : this.street;
  }
  show() {
    const { eye, rows, air } = this; if (!air) return;
    air.n = 0;
    for (const m of [...rows.flat(), ...this.dark, this.under, this.cabs]) m.n = 0;
    if (this.rack) this.rack.n = 0;
    let fine = 0;
    for (const list of [this.moving, this.parked]) for (const v of list) {
      const dx = v.x - eye.at.x, dz = v.z - eye.at.z, away = Math.sqrt(dx * dx + dz * dz), { long, wide } = KINDS[v.kind];
      if (away < 48 && !this.dark[v.kind].full) this.dark[v.kind].add(v.x, v.y, v.z, v.yaw, v.pitch, 1, v.roll);
      if (!eye.in(v.x, v.y + 1, v.z, long * 0.6)) continue;
      const above = eye.at.y - v.y;
      let blend = smooth(115, 150, above), cover = blend;
      if (this.spread && list === this.parked && away > this.street) {
        if (away >= PARKING || air.full) continue;
        // Beyond the street models, ease in the extra rows as we rise.
        // At the edge of the search use the live distance, not the last scan.
        const far = smooth(this.street, this.street + 32 * this.spread, away);
        blend += (1 - blend) * far;
        cover += (this.spread * smooth(PARKING, PARKING - 120, away) - cover) * far;
      }
      if (blend && !air.full) {
        const [up, back] = this.roofs[v.kind], j = air.add(v.x, v.y, v.z, v.yaw, v.pitch, wide, v.roll, up / wide), a = air.mesh.instanceMatrix.array;
        for (let o = j * 16 + 8; o < j * 16 + 11; o++) a[o] *= long / wide;
        air.tint(j, v.colour); air.own!.setXYZ(j, cover, v.kind < 5 ? back / long : 0, v.driver);
        if (blend === 1) { air.follow(j, v.who ?? null, v.yaw); continue; }
      } else blend = 0;
      const d = above > 40 ? Math.hypot(away, above - 40) : away;
      const lod = d < this.closest ? 0 : d < 75 ? 1 : 2, set = rows[v.kind], m = set[lod].full ? set[2] : set[lod]; if (m.full) continue;
      if (!lod) fine++;
      const i = m.put(v, blend);
      // During the handover both bodies need the same motion, measured only once.
      if (blend) {
        const a = m.drift!.array, j = i * 4;
        air.drift!.setXYZW(air.n - 1, a[j], a[j + 1], a[j + 2], a[j + 3]);
      }
      if (away < 90) this.under.put(wide * 1.3, long * 1.1, 0.72 * (1 - blend), v.x, v.y, v.z, v.yaw, v.pitch, v.roll);
      const top = v.taxi ? this.cabs : this.rack && !v.who && v.kind !== 3 && away < 85 && (v.seed * 421) % 1 < .22 ? this.rack : null;
      if (!top || top.full) continue;
      const a = m.mesh.instanceMatrix.array, o = i * 16, [up, back] = this.roofs[v.kind];
      top.add(v.x + a[o + 4] * up + a[o + 8] * back, v.y + a[o + 5] * up + a[o + 9] * back, v.z + a[o + 6] * up + a[o + 10] * back, v.yaw, v.pitch, 1 - blend, v.roll);
    }
    // Few are drawn finest: where many stand close together, that begins closer.
    this.closest = Math.max(8, Math.min(22, this.closest + (fine > 7 ? -0.4 : 0.2)));
    for (const m of [...rows.flat(), ...this.dark, this.under, this.cabs]) m.done();
    // Let the renderer prepare this shader before the first climb.
    air.done(); air.mesh.visible = true; this.rack?.done();
    (this.cabs.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.2 + shared.night.value * 1.6;
  }
  close() {
    this.cancel();
    if (this.air) { const m = this.air.mesh; m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }
    if (this.rack) {
      const m = this.rack.mesh; m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose();
      for (const rows of this.rows) (rows[0].mesh.material as THREE.Material).dispose();
    }
    const l = this.cabs.mesh.material as THREE.MeshStandardMaterial; l.map?.dispose(); l.dispose();
    for (const m of [...this.rows.flat(), ...this.dark, this.under, this.cabs]) { m.mesh.removeFromParent(); m.mesh.geometry.dispose(); m.mesh.dispose(); }
  }
}

/** Most cars are white, black or grey, everywhere. Lorries and buses are mostly white. */
const PAINTS = COLOURS.map((c) => new THREE.Color(c));
export const paintOf = (kind: number, seed: number) => PAINTS[kind > 6 || (kind > 4 && (seed * 613) % 1 < 0.7) ? 0 : paintIndex(seed)];
