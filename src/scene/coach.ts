import * as THREE from 'three';
import { back, DRIFT, DRIFTED, moving } from './film/marks';
import { carried, type Eye, Many, Under } from './many';
import { patch } from './materials';
import { NEARER } from './shade';
import { Sewing } from './wear';

// Buses, trams, trains and vans of our own: a shell with round corners, and everything on it is painted by the graphics card from where a point lies on the vehicle.

type V = [number, number, number];
/** z runs from the leading axle at 0 to the back; the nose is at ends[0]. */
export interface Section { ends: [number, number]; /** Whether it has a face in front and at the back, or a joint. */ caps: [boolean, boolean]; wide: number; low: number; high: number; /** The radius of its corners seen from above, how much the front leans back, and the radius of the roof. */ plan: number; rake: number; roof: number; /** The front of a van from the side: heights, and how far back it is there. */ face?: [number, number][]; wheels: number[]; r: number; doors: [number, number, number, number]; style: number; extra?: (w: Sewing) => void; /** The two points on the trail that carry it: how far behind the leading axle. */ from: number; to: number }
export const STYLE = { bus: 0, tram: 1, train: 2, van: 3, garbage: 4, food: 5, trailer: 6 };

/** How far the front leans back at a height: for vans along the line of bonnet, windscreen and roof, for all others evenly. */
const lean = (s: Section, y: number) => {
  if (!s.caps[0]) return 0; const l = s.face; if (!l) return s.rake * Math.max(0, (y - 1) / (s.high - 1)) ** 1.3;
  const i = Math.max(1, l.findIndex((q) => q[0] >= y)), [y0, b0] = l[i - 1], [y1, b1] = l[y > l[l.length - 1][0] ? l.length - 1 : i]; return b0 + (b1 - b0) * Math.min(1, Math.max(0, (y - y0) / (y1 - y0 || 1)));
};
/** The outline of a section, as rings from front to back. */
function shell(w: Sewing, s: Section, fine: boolean) {
  const W = s.wide / 2, p = s.plan, arc = fine ? 5 : 2, n = fine ? 5 : 2, [z0, z1] = s.ends, most = lean(s, s.high);
  const steps = (s.face ? s.face.map((q) => q[0]) : fine || s.rake > 0.3 ? [1, 1.5, 2, 2.45] : []).filter((y) => y > s.low + p * 0.35 + 0.2 && y < s.high - p * 0.55 - s.roof - 0.08);
  // Half of the outline seen from the front, d inwards: from the floor up the side to the middle of the roof.
  const half = (d: number): [number, number][] => { const x = W - d, top = s.high - d * 0.55, low = s.low + d * 0.35, r = Math.min(s.roof, x * 0.9); return [[x - 0.12, low], [x, low + 0.12], ...steps.map((y): [number, number] => [x, y]), ...Array.from({ length: arc + 1 }, (_, i): [number, number] => { const a = (i / arc) * Math.PI * 0.5; return [x - r + Math.cos(a) * r, top - r + Math.sin(a) * r * 0.8]; })]; };
  const ring = (z: number, d: number, front = false): V[] => { const h = half(d), up = h[h.length - 1][1] + 0.03, l: [number, number][] = [[0, h[0][1]], ...h, [0, up]], at = (y: number) => z + (front ? lean(s, y) : 0); return [...l.map(([x, y]): V => [x, y, at(y)]), ...l.slice(1, -1).reverse().map(([x, y]): V => [-x, y, at(y)])]; };
  const cap = (z: number, way: number, front: boolean) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 0.5; return ring(z + way * p * (1 - Math.sin(a)), p * (1 - Math.cos(a)), front); });
  w.joint = 0; w.net([...(s.caps[0] ? cap(z0, 1, true).reverse() : [ring(z0, 0.02)]), ring(z0 + p + most + 0.15, 0), ring(z1 - p - 0.25, 0), ...(s.caps[1] ? cap(z1, -1, false) : [ring(z1, 0.02)])], 0);
  // The face and the back are sheets of their own, a little curved, with the same edge as the last ring.
  for (const [k, z, way] of [[0, z0, -1], [1, z1, 1]] as const) if (s.caps[k]) {
    const h = half(p), c = fine ? 10 : 4, low = h[0][1], end = h[h.length - 1][1];
    w.net(h.map(([x, y], j) => Array.from({ length: c + 1 }, (_, i): V => { const u = (i / c) * 2 - 1; return [u * x, y + (j === h.length - 1 ? 0.03 * (1 - Math.abs(u)) : 0), z + (k ? 0 : lean(s, y)) + way * 0.07 * (1 - u * u) * Math.sqrt(Math.max(0, Math.sin(Math.min(1, ((y - low) / (end - low)) * 1.15) * Math.PI)))]; })), 0, 1, false, !k);
  }
}
/** joint: 0 the body, 1 what is dark and dull, 2 grey metal, 3 a tyre, 4 a rim, 5 painted like the body. */
function build(s: Section, fine: boolean): THREE.BufferGeometry {
  const w = new Sewing(), W = s.wide / 2; shell(w, s, fine);
  for (const z of s.wheels) for (const e of [-1, 1]) {
    const x = e * (W - 0.3), r = s.r; w.joint = 3; w.lathe([x, r, z], [e, 0, 0], fine ? [[0, 0.01], [0, r * 0.94], [0.03, r], [0.24, r], [0.28, r * 0.95], [0.285, r * 0.62]] : [[0.05, r], [0.28, r * 0.97], [0.285, r * 0.6]], 0, fine ? 22 : 9);
    w.joint = 4; w.lathe([x, r, z], [e, 0, 0], fine ? [[0.285, r * 0.62], [0.24, r * 0.56], [0.21, r * 0.3], [0.25, r * 0.24], [0.26, 0.001]] : [[0.285, r * 0.6], [0.22, 0.001]], 0, fine ? 22 : 9);
  }
  if (fine || s.style > 2) s.extra?.(w);
  const { pos, nor, joint, index } = w.out, g = new THREE.BufferGeometry(), hub = new Float32Array(joint.length * 2);
  // Of the body: how far behind the face, along the lean. The paint finds the windscreen and the lamps by it.
  for (let i = 0; i < joint.length; i++) if (joint[i] < 0.5) hub[i * 2] = pos[i * 3 + 2] - s.ends[0] - lean(s, pos[i * 3 + 1]); else if (joint[i] > 2.5 && joint[i] < 4.5) { hub[i * 2] = s.r; hub[i * 2 + 1] = s.wheels.reduce((a, z) => (Math.abs(z - pos[i * 3 + 2]) < Math.abs(a - pos[i * 3 + 2]) ? z : a), 1e3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(joint, 1)); g.setAttribute('hub', new THREE.BufferAttribute(hub, 2));
  return g.setIndex(index);
}

const LOOKS = /* glsl */ `
varying vec3 vAt, vRay, vGo; varying float vPart, vFace; uniform vec4 uBox, uDoors, uWheels; uniform vec2 uEnds, uCaps, uSignSize; uniform float uStyle; uniform sampler2D uSign;
float in_(float x, float a, float b) { float w = max(fwidth(x), .002); return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x)); }
float line_(float x, float a, float r) { float w = max(fwidth(x), .002); return 1. - smoothstep(r - w * .5, r + w, abs(x - a)); }
/** The room behind the windows: seats, some people on them, and the windows of the other side. */
vec3 room_(vec3 o, vec3 d, float lit) {
  float X = uBox.x - .08; vec3 c = vec3(.035, .037, .04), wall = (vec3(sign(d.x) * X, d.y > 0. ? uBox.z - .25 : .95, d.z > 0. ? (uStyle > 2.5 ? uEnds.x + uDoors.z : uEnds.y) : uEnds.x) - o) / d; float t = min(abs(wall.x), abs(wall.y)); vec3 e = o + d * t; float day = 1. - lit;
  if (abs(e.x) > X - .02 && e.y > 1.35 && e.y < 2.4) c = mix(uLow, uTop, .4) * .42 * day + .03; else if (e.y > uBox.z - .3) c = vec3(.16) + .5 * lit * step(abs(abs(e.x) - .55), .07);
  // Who drives: on the left, in a tram in the middle.
  float far_ = (uEnds.x + (uStyle > 2.5 ? uDoors.z - .7 : 1.35) - o.z) / d.z; if (uCaps.x > .5 && far_ > 0. && far_ < t) {
    vec2 h = (o + d * far_).xy - vec2(uStyle > .5 && uStyle < 2.5 ? 0. : -.5, uStyle > 2.5 ? mix(uDoors.x, uDoors.y, .56) : 1.93); if (length(h * vec2(1., .82)) < .1) return mix(vec3(.23, .14, .1), vec3(.03, .025, .02), step(.02, h.y)) * (.55 + lit); if (h.y < -.1 && abs(h.x) < .25 - .16 * smoothstep(-.24, -.1, h.y)) return vec3(.03, .045, .07) * (.6 + lit);
  }
  if (uStyle < 2.5 && abs(d.x) > .36) for (int i = 0; i < 2; i++) { // Two rows of seats, on either side of the aisle.
    float x = (i == 0 ? 1. : -1.) * sign(d.x) * -.62, k = (x - o.x) / d.x; if (k < 0. || k > t) continue; vec3 q = o + d * k; float seat = floor(q.z / .84), f = fract(q.z / .84) - .5; bool there = h21(vec2(seat, float(i) + uEnds.y + floor(vGo.z))) > .52;
    float who = h21(vec2(seat, 3. + float(i))), sit_ = f * .84 + .05 * (who - .5), tall_ = q.y + .1 * (who - .6); // round shoulders, a neck, a head; no two alike
    if (there && (length(vec2(sit_, (tall_ - 1.99) * .82)) < .108 || (abs(sit_) < .05 && tall_ > 1.8 && tall_ < 1.95))) { c = mix(vec3(.2, .13, .09), vec3(.05, .035, .03), max(fract(who * 7.), step(2.02, tall_))) * .7; break; } if (there && tall_ < 1.85 && abs(sit_) < .21 * sqrt(1. - pow(clamp((tall_ - 1.58) / .27, 0., 1.), 2.))) { float dye_ = fract(who * 13.); c = dye_ < .3 ? vec3(.03, .035, .045) : dye_ < .5 ? vec3(.13, .035, .03) : dye_ < .7 ? vec3(.05, .08, .06) : dye_ < .85 ? vec3(.12, .1, .07) : vec3(.04, .06, .12); break; }
    if (q.y < 1.72 && abs(f + .24) < .06) { c = vec3(.03, .05, .1); break; }
  }
  return c * (.55 + lit * 2.6);
}
/** Letters of light, from a sheet with one line for each destination. at: from 0 to 1 across it. */
float led_(vec2 at, float row, float from, float to) { if (at.x < 0. || at.x > 1. || at.y < 0. || at.y > 1.) return 0.; return texture2D(uSign, vec2(mix(from, to, at.x), 1. - (row + 1. - at.y) / uSignSize.y)).r; }
`;
const PAINT = /* glsl */ `
  float sRough = .5, sMetal = 0., pane = 0., lack = 0.; vec3 sGlow = vec3(0.), c = vColor.rgb, p = vAt; float W = uBox.x, away = length(vViewPosition), lit = uNight, side = step(W - .06, abs(p.x)), nose = uCaps.x * (1. - smoothstep(uBox.w * .6, uBox.w * .6 + .03, vFace)), tail = uCaps.y * smoothstep(uEnds.y - .1, uEnds.y - .06, p.z), row = floor(vGo.z), brake = step(.5, mod(vGo.y, 2.)), blink = floor(vGo.y * .5) - 1.;
  float mud = (1. - smoothstep(.25, .75, p.y)) * (.4 + .6 * vnoise(p.zy * 5. + p.x));
  if (vPart < .5 || vPart > 4.5) {
    float arch = 0.; for (int i = 0; i < 4; i++) if (uWheels[i] > -50.) arch = max(arch, 1. - smoothstep(uBox.y * 1.2, uBox.y * 1.2 + .015, length(vec2(p.z - uWheels[i], p.y - uBox.y)))); arch *= step(W * .8, abs(p.x));
    float y0 = 1.18, y1 = 2.42, door = 0., frame = 0., right = step(0., p.x);
    lack = 1.;
    if (uStyle < .5) { // King County's buses: one colour, a yellow wave that rises to the front, and a dark band with the windows.
      bool rapid = c.r > c.b * 3.; vec3 warm = rapid ? vec3(.55, .33, .06) : vec3(.86, .55, .03); float z = p.z - uEnds.x, wave = .62 + 1.55 * exp(-max(z, 0.) * .42) * uCaps.x + .03 * sin(z * .7), w = max(fwidth(p.y), .004);
      vec3 low = rapid ? vec3(.09, .09, .1) : c * .3 + vec3(.004, .008, .02); c = mix(c, low, (1. - smoothstep(wave + .1 - w, wave + .11, p.y))); c = mix(c, warm, (1. - smoothstep(wave + .1, wave + .1 + w, p.y)) * smoothstep(wave - .02 - w, wave - .02, p.y) + nose * step(p.y, .98) * .9 * (1. - step(p.y, .42)));
      if (rapid) c = mix(c, warm, in_(p.y, 2.56, 2.66));
      float band = in_(p.y, y0 - .06, y1 + .12) * side * smoothstep(uEnds.x + .5, uEnds.x + .52, p.z) * (1. - uCaps.y * smoothstep(uEnds.y - .9, uEnds.y - .88, p.z)); c = mix(c, vec3(.012), band); lack = mix(lack, .7, band);
      float g = fract((p.z - uEnds.x - .25) / 1.46); pane = band * in_(p.y, y0, y1) * in_(g, .035, .965) * (1. - line_(p.y, y1 - .42, .012));
    } else if (uStyle < 1.5) { // A streetcar: its colour, a dark band all around, and a pale skirt.
      float band = in_(p.y, 1.05, 2.72); c = mix(c, vec3(.5, .5, .49), (1. - smoothstep(.55, .56, p.y))); c = mix(c, vec3(.012), band * max(side, max(nose, tail))); y0 = 1.12; y1 = 2.55; float g = fract((p.z - uEnds.x) / 1.62); pane = band * side * in_(p.y, y0, y1) * in_(g, .03, .97) * smoothstep(uEnds.x + .7 * uCaps.x, uEnds.x + .72 * uCaps.x, p.z) * (1. - uCaps.y * smoothstep(uEnds.y - .72, uEnds.y - .7, p.z));
    } else if (uStyle < 2.5) { // A train: white, with a wave in blue and green under the windows.
      float w1 = .82 + .1 * sin(p.z * .55 + 1.), w2 = .66 + .13 * sin(p.z * .42); c = vec3(.72, .73, .72); c = mix(c, vec3(.02, .13, .33), (1. - smoothstep(w1, w1 + .01, p.y))); c = mix(c, vec3(.03, .33, .3), (1. - smoothstep(w2, w2 + .01, p.y))); c = mix(c, vec3(.3), (1. - smoothstep(.49, .5, p.y))); y0 = 1.32; y1 = 2.5;
      float band = in_(p.y, 1.24, 2.6) * max(side, max(nose, tail)); c = mix(c, vec3(.012), band); float g = fract((p.z - uEnds.x) / 1.75); pane = band * side * in_(p.y, y0, y1) * in_(g, .05, .95) * smoothstep(uEnds.x + uCaps.x, uEnds.x + .02 + uCaps.x, p.z) * (1. - uCaps.y * smoothstep(uEnds.y - 1., uEnds.y - .98, p.z));
    } else if (uStyle < 3.5) { // A delivery van: only the cab has windows, and seams show the doors.
      float end = uEnds.x + uDoors.z; pane = side * smoothstep(uBox.w + .08, uBox.w + .1, vFace) * in_(p.y, uDoors.x + .05, uDoors.y - .05) * (1. - smoothstep(end - .13, end - .12, p.z)); float seam = side * step(.5, p.y) * step(p.y, uBox.z - .2) * max(max(line_(p.z, end, .006), line_(p.z, end - 1.12, .006) * step(p.y, uDoors.x)), right * max(line_(p.z, end + 1.2, .006), line_(p.y, 1.28, .005) * step(end, p.z))); c *= 1. - .75 * seam;
      c = mix(c, vec3(.02), max(step(p.y, .52), nose * in_(p.y, .62, .9) * step(abs(p.x), W - .56))); lack = mix(1., .1, step(p.y, .52)); if (tail > .5) { c *= 1. - .8 * line_(p.x, 0., .006); pane = max(pane, in_(abs(p.x), .12, .72) * in_(p.y, 1.42, 2.0)); }
    } else if (uStyle < 4.5) { // A garbage truck: ribs along the body, stripes at the back.
      float box_ = smoothstep(uEnds.x + 2.2, uEnds.x + 2.22, p.z); c *= 1. - box_ * side * .4 * smoothstep(.36, .5, abs(fract(p.z / .62) - .5)); pane = (1. - box_) * side * in_(p.y, 1.55, 2.4) * in_(p.z, uEnds.x + .55, uEnds.x + 1.6); c = mix(c, vec3(.03), (1. - box_) * step(p.y, .75)); if (tail > .5) c = mix(c, mix(vec3(.6, .02, .01), vec3(.75), step(.5, fract((p.x + p.y) * 2.2))), in_(p.y, .7, 1.0)); mud = max(mud, .5 * vnoise(p.zy * 3.));
    } else if (uStyle > 5.5) { // The trailer of a lorry: white sheets with seams, a rail below, red and white marks, and two doors at the back.
      float z = p.z - uEnds.x, rail = 1. - smoothstep(uBox.y * 2. + .3, uBox.y * 2. + .31, p.y); c = mix(c, vec3(.7, .71, .7), .88); c *= 1. - side * .35 * line_(fract(z / 1.22), .5, .004); c = mix(c, vec3(.32, .33, .34), rail);
      c = mix(c, mix(vec3(.6, .02, .015), vec3(.75), step(.5, fract(z / .9))), rail * side * step(.5, fract(z / 1.8)) * in_(p.y, uBox.y * 2. + .14, uBox.y * 2. + .2)); if (tail > .5) c *= 1. - .8 * max(line_(p.x, 0., .008), max(line_(abs(p.x), .42, .014), line_(abs(p.x), .84, .014)) * step(.5, 1. - rail)); lack *= .5;
    } else { // A food truck: a wide hatch on the side of the kerb, with light behind it, and a painted belt.
      float z = p.z - uEnds.x; c = mix(c, vec3(.78, .74, .62), in_(p.y + .05 * sin(z * 2.3), .95, 1.12)); c = mix(c, vec3(.05), step(p.y, .5)); pane = side * in_(z, .75, 1.65) * in_(p.y, 1.45, 2.15); float hatch = right * side * in_(z, 2.5, 5.) * in_(p.y, 1.35, 2.3); float back = .5 + .5 * vnoise(vec2(z * 6., p.y * 9.)); vec3 shelf_ = mix(vec3(.5, .33, .17), vec3(.62, .6, .55), step(1.75, p.y)) * back; c = mix(c, shelf_ * .5, hatch); sGlow += shelf_ * hatch * (.5 + uNight * .8); lack *= 1. - hatch;
    }
    // Doors: tall panes with a dark frame, on the side of the kerb. Trams and trains have them on both sides.
    if (uStyle < 2.5) for (int i = 0; i < 4; i++) if (uDoors[i] > -50. && (right > .5 || uStyle > .5)) { float q = p.z - uDoors[i], h = .66; float d = side * in_(q, -h, h) * in_(p.y, .36, 2.5), leaf = abs(q) - h * .5; door = max(door, d); c = mix(c, vec3(.02), d); pane = mix(pane, in_(leaf, -h * .5 + .05, h * .5 - .05) * in_(abs(q), .05, h - .05) * in_(p.y, .52, 2.36), d); frame = d; }
    // The face, with a wide windscreen; the back of a bus has none.
    float x = abs(p.x), glass = nose * in_(p.y, uStyle > 2.5 ? uDoors.x : uStyle > .5 ? 1.12 : 1.08, uStyle > 2.5 ? uDoors.y : 2.5) * step(x, W - .1); if (uStyle > .5 && uStyle < 2.5) glass = max(glass, tail * in_(p.y, 1.12, 2.5) * step(x, W - .16)); if (glass > .01) { c = mix(c, vec3(.012), glass); pane = max(pane, glass * (1. - line_(p.x, 0., .012) * step(uStyle, .5))); }
    c = mix(c, vec3(.01), arch); lack *= 1. - arch; pane *= 1. - arch;
    if (uStyle < 2.5) { // Where it goes, in amber letters.
      vec2 at = vec2((.82 - p.x) / 1.64, (p.y - 2.58) / .24); float sign_ = nose * step(abs(at.x - .5), .54) * step(abs(at.y - .5), .62); vec3 amber = vec3(3.4, 1.35, .1); c = mix(c, vec3(.008), sign_); sGlow += amber * sign_ * led_(at, row, 0., 1.);
      if (uStyle < .5) { vec2 b = vec2((uEnds.x + 3.55 - p.z) / 1.5, (p.y - 2.16) / .2); float on = right * side * uCaps.x * step(abs(b.x - .5), .5) * step(abs(b.y - .5), .55); c = mix(c, vec3(.008), on); pane *= 1. - on; sGlow += amber * on * led_(b, row, 0., 1.); b = vec2((p.x + .45) / .9, (p.y - 2.3) / .26); on = tail * step(abs(b.x - .5), .5) * step(abs(b.y - .5), .55); c = mix(c, vec3(.008), on); sGlow += amber * on * led_(b, row, 0., .3); }
    }
    float ly = uStyle > 2.5 ? .82 : .66, head = nose * in_(x, W - .5, W - .16) * in_(p.y, ly - .1, ly + .1), rear = tail * in_(x, W - .27, W - .1) * in_(p.y, .75, 1.35), turn_ = step(.5, abs(blink)) * step(0., p.x * blink) * step(.45, fract(uTime * 1.4));
    c = mix(c, vec3(.6), head); sGlow += head * vec3(1., .95, .86) * (.9 + 4.5 * uNight); c = mix(c, vec3(.25, .01, .008), rear); sGlow += rear * vec3(1., .03, .01) * (.25 + 1.2 * uNight + 3.4 * brake); sGlow = mix(sGlow, vec3(3.2, .95, .04), max(rear * step(1.1, p.y), head * step(x, W - .38)) * turn_);
    if (nose > .5 && uStyle < .5) c = mix(c, vec3(.02), in_(p.y, .3, .46));
    sMetal = .2 * lack * (1. - pane); sRough = mix(.5, .22, lack); if (vPart > 4.5) pane = 0.;
    if (pane > .01) c = mix(c, away < 45. ? room_(p, normalize(vRay), lit) * vec3(.7, .74, .72) : mix(vec3(.02, .022, .025), vec3(.5, .44, .34), lit * .7), pane * (1. - glass * .6)); if (pane > .01 && away < 90.) sGlow += pane * (1. - glass * .8) * lit * vec3(.75, .68, .55) * (away < 45. ? room_(p, normalize(vRay), lit) : vec3(.3));
    sRough = mix(sRough, .05, pane); lack = max(lack, .2) * (1. - pane) * (1. - mud * .6); c = mix(c, vec3(.13, .12, .105), mud * .4 * (1. - pane)); sRough += mud * .3 * (1. - pane);
  } else if (vPart < 1.5) { c = vec3(.016) * (.7 + .6 * step(.5, fract(p.z * 7.))); sRough = .85; }
  else if (vPart < 2.5) { c = vec3(.3, .31, .32); sRough = .5; sMetal = .4; }
  else if (vPart < 3.5) { c = vec3(.017); sRough = .9; } else { c = uStyle < 2.5 ? vec3(.42) : vec3(.2); float a = atan(p.y - uBox.y, 1.); c *= .8 + .2 * sin(a * 20.); sRough = .4; sMetal = .6; }
  diffuseColor.rgb = c;`;
const SHINE = /* glsl */ `if (lack + pane > .01) { vec3 vw = normalize(vViewPosition), rw = normalize((vec4(reflect(-vw, normal), 0.) * viewMatrix).xyz), mi = street_(rw); float to = 1. - max(dot(vw, normal), 0.); sGlow += mix(mi, vec3(grey(mi)), .3 * pane) * mix(lack * mix(.05, .5, pow(to, 4.5)), mix(.07, .8, pow(to, 4.)), pane); }`;

/** What the signs say: one line for each destination, white on black. */
function board(rows: string[]): THREE.CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = 512; c.height = 40 * rows.length; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = '600 33px "Overpass Variable", sans-serif';
  rows.forEach((r, i) => { const [id, to = ''] = r.split('|'); g.fillText(id, 14, 40 * i + 22, 120); g.fillText(to, 150, 40 * i + 22, 350); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

/** One vehicle: the trail of its leading axle, and what it shows. */
export interface Ride { /** Who it is, for the way it has come; nobody, if it stands. */ who?: object; model: number; colour: THREE.Color; at: (behind: number) => V; roll?: number; rolled: number; brake: boolean; blink: number; row: number; /** Where the shoes meet the two wires behind it. */ poles?: (p: V, dx: number, dz: number) => [V, V] | null }
/** All of them, of all models. Each frame only those in view are drawn. */
export class Coaches {
  readonly group = new THREE.Group(); private rows: { s: Section; near: Many; far: Many; dark: Many }[][]; private under = new Under(60); private joints: Many; private sign: THREE.CanvasTexture; private poles: Many;
  constructor(readonly models: Section[][], signs: string[], private eye: Eye) {
    this.sign = board(signs); const boxes = new Map<Section, THREE.MeshStandardMaterial>(), size = { value: new THREE.Vector2(1, signs.length) };
    const look = (s: Section) => {
      const pad = (l: number[]) => new THREE.Vector4(...([0, 1, 2, 3].map((i) => l[i] ?? -99) as [number, number, number, number])), m = patch(moving(new THREE.MeshStandardMaterial({ envMapIntensity: 0.9 })), 'coach', [DRIFT + ' attribute float part; attribute vec2 hub; attribute vec3 go; varying vec3 vAt, vRay, vGo; varying float vPart, vFace;', /* glsl */ `
        vAt = position; vPart = part; vFace = part < .5 ? hub.x : 9.; vGo = go; if (part > 2.5 && part < 4.5) { float a = -go.x / max(hub.x, .2), k = cos(a), s_ = sin(a); vec2 q = position.yz - hub; transformed.yz = hub + vec2(q.x * k - q.y * s_, q.x * s_ + q.y * k); }
        vRay = position - (inverse(modelMatrix * instanceMatrix) * vec4(cameraPosition, 1.)).xyz; ${DRIFTED}`], [LOOKS, PAINT, SHINE], undefined, { ...back, uBox: { value: new THREE.Vector4(s.wide / 2, s.r, s.high, s.plan) }, uDoors: { value: new THREE.Vector4(...s.doors) }, uWheels: { value: pad(s.wheels) }, uEnds: { value: new THREE.Vector2(...s.ends) }, uCaps: { value: new THREE.Vector2(+s.caps[0], +s.caps[1]) }, uStyle: { value: s.style }, uSign: { value: this.sign }, uSignSize: size });
      boxes.set(s, m); return m;
    };
    this.rows = models.map((sections) => sections.map((s) => { const m = look(s), g = build(s, false), near = new Many(build(s, true), m, 8, false, true, 'go', true), far = new Many(g, m, 14, false, true, 'go', true), dark = new Many(g.clone(), new THREE.MeshBasicMaterial(), 8, true); near.mesh.receiveShadow = far.mesh.receiveShadow = true; dark.mesh.layers.set(NEARER); this.group.add(near.mesh, far.mesh, dark.mesh); return { s, near, far, dark }; }));
    // The bellows between two sections: folds of black rubber, a little narrower than the vehicle.
    const w = new Sewing(), folds = 9; w.net(Array.from({ length: folds * 2 + 1 }, (_, j) => { const d = j % 2 ? 0.07 : 0, z = (j / (folds * 2) - 0.5) * 1.15; return [[-1.18 + d, 0.42], [-1.22 + d, 1.2], [-1.2 + d, 2.6 - d], [-0.95, 2.86 - d], [0.95, 2.86 - d], [1.2 - d, 2.6 - d], [1.22 - d, 1.2], [1.18 - d, 0.42]].map(([x, y]): V => [x, y, z]); }), 0, (j) => (j % 2 ? 0.4 : 1), true);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(w.out.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(w.out.nor, 3)); g.setIndex(w.out.index); this.joints = new Many(g, carried(new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.85, side: THREE.DoubleSide })), 30, true, false, undefined, true);
    // A trolley pole: one metre long, drawn as long as it must be.
    const q = new Sewing(); q.lathe([0, 0, 0], [0, 0, 1], [[0, 0.001], [0, 0.006], [0.98, 0.0035], [1, 0.001]], 0, 6); q.lump([0, 0, 1], [0.007, 0.008, 0.016], 0, 0.5, 6, 4); const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(q.out.pos, 3)); pg.setAttribute('normal', new THREE.Float32BufferAttribute(q.out.nor, 3)); pg.setIndex(q.out.index);
    this.poles = new Many(pg, carried(new THREE.MeshStandardMaterial({ color: 0x55585a, roughness: 0.5, metalness: 0.3 })), 24, true, false, undefined, true);
    this.group.add(this.under.mesh, this.joints.mesh, this.poles.mesh); this.begin(); this.done();
  }
  begin() { for (const r of this.rows.flat()) r.near.n = r.far.n = r.dark.n = 0; this.under.n = this.joints.n = this.poles.n = 0; }
  put(r: Ride) {
    const sections = this.rows[r.model]; let last: [V, number, number] | null = null;
    sections.forEach(({ s, near, far, dark }, i) => {
      const a = r.at(s.from), b = r.at(s.to), dx = a[0] - b[0], dz = a[2] - b[2], l = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, -dz), pitch = Math.atan2(a[1] - b[1], l), mid = (s.ends[0] + s.ends[1]) / 2, x = a[0] - (dx / l) * mid, z = a[2] - (dz / l) * mid, away = Math.hypot(x - this.eye.at.x, z - this.eye.at.z), half = (s.ends[1] - s.ends[0]) / 2;
      if (last && i && sections[i - 1].s.style === 0 && !this.joints.full) { const half = last[1] + Math.atan2(Math.sin(yaw - last[1]), Math.cos(yaw - last[1])) / 2; this.joints.follow(this.joints.add(last[0][0], a[1], last[0][2], half, pitch), r.who ?? null, half, 20 + i); }
      last = [[a[0] - (dx / l) * s.ends[1], a[1], a[2] - (dz / l) * s.ends[1]], yaw, pitch];
      if (away < 60 && !dark.full) dark.add(a[0], a[1], a[2], yaw, pitch, 1, r.roll);
      if (!this.eye.in(x, a[1] + 1.5, z, half + 1.5)) return;
      const m = away < 34 && !near.full ? near : far; if (m.full) return; const k = m.add(a[0], a[1], a[2], yaw, pitch, 1, r.roll); m.tint(k, r.colour); m.own!.setXYZ(k, r.rolled, (r.brake ? 1 : 0) + 2 * (r.blink + 1), r.row + 0.5); m.follow(k, r.who ?? null, yaw, i);
      if (away < 90) this.under.put(s.wide * 1.25, half * 2.1, 0.75, x, a[1], z, yaw, pitch, r.roll);
      if (r.poles && i === sections.length - 1 && away < 160) {
        const p = r.at(s.from + 7), q = r.at(s.from + 6), d = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1;
        const shoes = r.poles(p, (q[0] - p[0]) / d, (q[2] - p[2]) / d), t = this.poles;
        if (shoes) shoes.forEach(([X, Y, Z], j) => {
          // The foot turns with the roof, the shoe with the wire. The pole model points along +z.
          const e = j ? 0.18 : -0.18, back = 1.4 * Math.cos(pitch) + s.high * Math.sin(pitch);
          const x = a[0] - (dx * back + dz * e) / l, z = a[2] - (dz * back - dx * e) / l, y = a[1] + s.high * Math.cos(pitch) - 1.4 * Math.sin(pitch) - 0.05;
          const turn = Math.atan2(x - X, Z - z), rise = Y - y - 0.03, run = Math.hypot(X - x, Z - z);
          if (!t.full) t.follow(t.add(x, y, z, turn, -Math.atan2(rise, run), Math.hypot(run, rise)), r.who ?? null, turn, 18 + j);
        });
      }
    });
  }
  done() { for (const r of this.rows.flat()) { r.near.done(); r.far.done(); r.dark.done(); } this.under.done(); this.joints.done(); this.poles.done(); }
  close() { this.group.removeFromParent(); this.sign.dispose(); this.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); o.dispose(); } }); }
}

const NONE = -99, UNIT = (w: Sewing, z: number, long: number, y: number) => { w.joint = 2; w.lump([0, y, z], [0.82, 0.16, long / 2], 0, 0.8, 12, 4); };
const bus = (o: Partial<Section> & Pick<Section, 'ends' | 'caps' | 'from' | 'to' | 'wheels' | 'doors'>): Section => ({ wide: 2.55, low: 0.32, high: 3.05, plan: 0.24, rake: 0.16, roof: 0.3, r: 0.48, style: STYLE.bus, ...o });
/** Mirrors on arms, and the rack for bikes that hangs in front of every bus here. */
const FACE = (z: number) => (w: Sewing) => { w.joint = 1; for (const e of [-1, 1]) { w.tube([[e * 1.15, 2.5, z + 0.25], [e * 1.38, 2.45, z - 0.12], [e * 1.4, 2.2, z - 0.16]], 0.022, 0, 5); w.lump([e * 1.4, 2.0, z - 0.16], [0.1, 0.21, 0.07], 0, 0.6, 8, 5); } w.tube([[-0.72, 0.62, z - 0.02], [-0.75, 0.95, z - 0.2], [-0.72, 1.02, z - 0.24], [0.72, 1.02, z - 0.24], [0.75, 0.95, z - 0.2], [0.72, 0.62, z - 0.02]], 0.018, 0, 5); w.tube([[-0.7, 0.8, z - 0.12], [0.7, 0.8, z - 0.12]], 0.014, 0, 5); };
const tramNose = (w: Sewing) => { w.joint = 2; w.lump([0, 3.42, 1.4], [0.75, 0.14, 1.1], 0, 0.7, 12, 4); };
/** The models by name; the numbers in them are metres. */
export const MODELS = {
  /** 18 metres with a joint, and the same with poles for the wires. */
  long: [bus({ ends: [-2.65, 7.45], caps: [true, false], from: 0, to: 5.8, wheels: [0, 5.8], doors: [-1.75, 3.2, NONE, NONE], extra: (w) => { FACE(-2.65)(w); UNIT(w, 2.6, 2.6, 3.14); } }), bus({ ends: [0, 7.25], caps: [false, true], from: 8.6, to: 13.4, wheels: [4.8], doors: [2.6, NONE, NONE, NONE], extra: (w) => { UNIT(w, 3.4, 2.8, 3.14); UNIT(w, 6.1, 1.3, 3.12); } })],
  /** 12 metres. */
  short: [bus({ ends: [-2.65, 9.55], caps: [true, true], from: 0, to: 6.5, wheels: [0, 6.5], doors: [-1.75, 4.1, NONE, NONE], extra: (w) => { FACE(-2.65)(w); UNIT(w, 3.2, 2.8, 3.14); UNIT(w, 7.9, 1.8, 3.12); } })],
  tram: [
    { ends: [-3.3, 2.95], caps: [true, false], wide: 2.46, low: 0.24, high: 3.32, plan: 0.42, rake: 0.75, roof: 0.34, wheels: [], r: 0.3, doors: [NONE, NONE, NONE, NONE], style: STYLE.tram, from: 0, to: 3.2, extra: tramNose },
    { ends: [0.12, 7.9], caps: [false, false], wide: 2.46, low: 0.24, high: 3.32, plan: 0.05, rake: 0, roof: 0.34, wheels: [], r: 0.3, doors: [2.3, 5.7, NONE, NONE], style: STYLE.tram, from: 3.1, to: 11.1, extra: (w) => { w.joint = 2; w.lump([0, 3.42, 4], [0.8, 0.16, 2.6], 0, 0.75, 12, 4); w.joint = 1; w.tube([[0, 3.5, 3.4], [0, 4.4, 4.6], [0, 5.35, 3.7]], 0.03, 0, 5); w.tube([[-0.75, 5.36, 3.7], [0.75, 5.36, 3.7]], 0.025, 0, 5); } },
    { ends: [0.12, 6.25], caps: [false, true], wide: 2.46, low: 0.24, high: 3.32, plan: 0.42, rake: 0, roof: 0.34, wheels: [], r: 0.3, doors: [NONE, NONE, NONE, NONE], style: STYLE.tram, from: 11.1, to: 14.2 },
  ],
  train: [0, 1, 2].flatMap((k): Section[] => { const o = k * 29.4, car = (e: Partial<Section>): Section => ({ ends: [0, 1], caps: [false, false], wide: 2.65, low: 0.3, high: 3.65, plan: 0.3, rake: 0.4, roof: 0.4, wheels: [], r: 0.35, doors: [NONE, NONE, NONE, NONE], style: STYLE.train, from: 0, to: 1, ...e }); return [
    car({ ends: [-3.2, 9.0], caps: [true, false], doors: [0.6, 5.6, NONE, NONE], from: o, to: o + 8, extra: (w) => { w.joint = 2; w.lump([0, 3.75, 4], [0.9, 0.16, 2.8], 0, 0.75, 12, 4); w.joint = 1; w.tube([[0, 3.8, 6], [0, 4.7, 7.2], [0, 5.35, 6.3]], 0.035, 0, 5); w.tube([[-0.8, 5.36, 6.3], [0.8, 5.36, 6.3]], 0.028, 0, 5); } }),
    car({ ends: [0.15, 4.3], from: o + 9.05, to: o + 13.5 }), car({ ends: [0.15, 12.3], caps: [false, true], rake: 0, doors: [3.4, 8.4, NONE, NONE], from: o + 13.5, to: o + 23 })]; }),
} satisfies Record<string, Section[]>;
/** Vans and lorries, each in one piece. In the place of the doors stands where the glass of the cab begins and ends, how high, and how long the cab is. */
const van = (o: Partial<Section>): Section => ({ ends: [-0.95, 4.95], caps: [true, true], wide: 2.02, low: 0.3, high: 2.62, plan: 0.28, rake: 0, face: [[0.3, 0.05], [0.62, 0], [0.95, 0.07], [1.2, 0.7], [2.1, 1.42], [2.45, 1.72], [2.62, 2]], roof: 0.26, wheels: [0, 3.7], r: 0.35, doors: [1.24, 2.1, 2.45, 0], style: STYLE.van, from: 0, to: 3.7, ...o });
export const WORK = {
  van: [van({ extra: (w) => { w.joint = 1; for (const e of [-1, 1]) w.lump([e * 1.12, 1.42, 0.12], [0.1, 0.15, 0.08], 0, 0.5, 8, 5); } })],
  /** The square van that brings parcels. */ parcel: [van({ ends: [-1.0, 6.1], wide: 2.25, high: 2.95, face: [[0.4, 0.04], [0.7, 0], [1.12, 0.05], [1.3, 0.38], [2.4, 0.66], [2.7, 0.8], [2.95, 1.05]], doors: [1.34, 2.42, 1.95, 0], plan: 0.16, roof: 0.14, wheels: [0, 4.4], r: 0.4, to: 4.4 })],
  garbage: [van({ ends: [-1.5, 7.6], wide: 2.5, high: 3.3, low: 0.55, face: [[0.55, 0], [1.3, 0.02], [2.9, 0.14], [3.3, 0.3]], doors: [1.5, 2.62, 1.75, 0], plan: 0.12, roof: 0.2, wheels: [0, 4.6, 5.9], r: 0.52, to: 5.2, style: STYLE.garbage, extra: (w) => { w.joint = 1; w.lump([0, 3.0, 1.0], [1.27, 0.5, 0.12], 0, 0.8, 8, 4); w.joint = 2; for (const e of [-1, 1]) w.tube([[e * 1.3, 0.9, 6.2], [e * 1.32, 2.6, 6.6], [e * 1.3, 3.1, 7.4]], 0.07, 0, 6); w.joint = 1; w.lump([0, 1.5, 7.75], [1.1, 0.8, 0.3], 0, 0.8, 10, 4); } })],
  food: [van({ ends: [-1.0, 6.2], wide: 2.3, high: 2.95, face: [[0.4, 0], [1.2, 0.05], [1.38, 0.42], [2.35, 0.58], [2.7, 0.66], [2.95, 0.9]], doors: [1.42, 2.3, 1.75, 0], plan: 0.14, roof: 0.14, wheels: [0, 4.4], r: 0.4, to: 4.4, style: STYLE.food, extra: (w) => { w.joint = 5; w.net([[[1.16, 2.32, 1.5], [1.16, 2.32, 4.0]], [[2.05, 2.75, 1.5], [2.05, 2.75, 4.0]]] as V[][], 0, 1, false); w.net([[[1.16, 2.3, 1.5], [1.16, 2.3, 4.0]], [[2.05, 2.73, 1.5], [2.05, 2.73, 4.0]]] as V[][], 0, 1, false, true); w.joint = 2; w.lump([1.3, 1.3, 2.75], [0.18, 0.02, 1.25], 0, 0.85, 8, 3); w.lump([0, 3.1, 3.4], [0.35, 0.2, 0.35], 0, 0.7, 8, 4); for (const z of [1.6, 3.9]) w.tube([[1.17, 1.8, z], [1.95, 2.7, z]], 0.012, 0, 4); } })],
} satisfies Record<string, Section[]>;
