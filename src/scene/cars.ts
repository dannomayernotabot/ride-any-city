import { frost, skiRack } from './snow';
import * as THREE from 'three';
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

const PAINT = /* glsl */ `
/** A figure made of seven strokes. g: where in it, from 0 to 1. w: how soft its edges are. */
float figure_(vec2 g, int n, float w) {
  int on[10] = int[10](119, 36, 93, 109, 46, 107, 123, 37, 127, 111); int s = on[n]; float d = 9.; vec2 q = g - .5; q.x = abs(q.x);
  if ((s & 1) > 0) d = min(d, max(q.x - .36, abs(g.y - .92))); if ((s & 8) > 0) d = min(d, max(q.x - .36, abs(g.y - .5))); if ((s & 64) > 0) d = min(d, max(q.x - .36, abs(g.y - .08)));
  if ((s & 2) > 0) d = min(d, max(abs(g.x - .12), abs(g.y - .72) - .22)); if ((s & 4) > 0) d = min(d, max(abs(g.x - .88), abs(g.y - .72) - .22));
  if ((s & 16) > 0) d = min(d, max(abs(g.x - .12), abs(g.y - .28) - .22)); if ((s & 32) > 0) d = min(d, max(abs(g.x - .88), abs(g.y - .28) - .22));
  return 1. - smoothstep(.09 - w, .09 + w, d);
}
vec3 lxLamps(vec3 p, vec3 flat_, vec3 n);
/** What varnish mirrors: the sky as it is in that direction, the houses that really stand there, and the road. A bent sheet draws all of it out into long soft bands, so nothing in it is as small as a window.
 * other: light and roofs of the houses, see lxAcross. lamps: light of lamps and shops from there. */
vec3 gloss_(vec3 r, float dull, vec4 other, vec3 lamps) {
  float flat_ = length(r.xz) + 1e-3, high = r.y / flat_, a = atan(r.x, r.z) * 5.5, e = .07 + dull * .3; vec2 d = r.xz / flat_;
  float roof = other.a * (.75 + .5 * vnoise(d * 2.1 + 9.));
  vec3 there = mix(vec3(grey(other.rgb)), other.rgb, .45), sky = lxSkyAt(r, 1. + dull * 2.), front = there * mix(vec3(1.1, .97, .86), vec3(.9, .98, 1.08), vnoise(d * 3.4 + 21.)) * (.65 + .6 * vnoise(vec2(a * .8, high * 2.5)) * (1. - dull)), road = vec3(grey(there)) * vec3(.36, .36, .37);
  // Lamps and shops are one bright band low down.
  front += lamps * .5 * smoothstep(.7, .05, high) * (.4 + .8 * vnoise(vec2(a * .7, 5.)));
  return mix(road, mix(front, sky, smoothstep(roof - e, roof + e, high)), smoothstep(-.02 - e, .01 + e, high)) + uSunColour * pow(max(dot(r, uSun), 0.), 1400.) * 22. * (1. - dull);
}
bool hits_(vec3 o, vec3 d, vec3 r) { vec3 a = (-r - o) / d, b = (r - o) / d, lo = min(a, b), hi = max(a, b); return max(max(lo.x, lo.y), lo.z) < min(min(hi.x, hi.y), hi.z) && min(min(hi.x, hi.y), hi.z) > 0.; }
bool ball_(vec3 o, vec3 d, vec3 r) { vec3 p = o / r, q = d / r; float b = dot(p, q); return b < 0. && b * b > dot(q, q) * (dot(p, p) - 1.); }
/** What you see through a window: seats, someone at the wheel of a car that drives, and daylight in the windows on the other side. o: a point on the glass, d: which way you look. */
vec3 cabin_(vec3 o, vec3 d) {
  vec3 hi = vec3(uCabX, uCab.y, uCab.w), lo = vec3(-uCabX, uCab.x - .55, uCab.z), out_ = (mix(lo, hi, step(0., d)) - o) / d; float t = min(min(out_.x, out_.y), out_.z); vec3 e = o + d * t, c = vec3(.012, .012, .013);
  if (t < out_.y && e.y > uCab.x + .04) c = mix(uLow, uTop, clamp(d.y * 2. + .2, 0., 1.)) * .2;
  float deep = uCab.w - uCab.z;
  for (int i = 0; i < 4; i++) {
    vec2 at = vec2(i < 2 ? -.5 : .5, i == 0 || i == 2 ? .5 : .84); vec3 m = vec3(at.x * uCabX, uCab.x - .06, uCab.z + min(at.y * deep, at.y * 2.7));
    // A box within a ball has round corners.
    vec3 h = o - m - vec3(0., .355, .03); if ((hits_(o - m, d, vec3(.235, .29, .075)) && ball_(o - m + vec3(0., .1, 0.), d, vec3(.275, .425, .12))) || (hits_(h, d, vec3(.13, .075, .05)) && ball_(h, d, vec3(.15, .092, .07)))) c = vec3(.026, .025, .025) * (1.2 - .5 * float(i & 1));
    if (abs(vGo.z) > .5 && i == (vGo.z < 0. ? 0 : 2)) { if (ball_(o - m - vec3(0., .36, -.16), d, vec3(.095, .13, .11))) c = vec3(.085, .058, .045) * (1. - .85 * uNight); else if (ball_(o - m - vec3(0., .02, -.14), d, vec3(.24, .24, .13))) c = vec3(.03, .038, .05) * (1. - .8 * uNight); }
  }
  return c;
}`;

/** The taxis of the city: the second colour of each and where it goes, 1 on the doors, 2 on the roof, 3 in a stripe. */
const TWO = { value: Array.from({ length: 6 }, () => new THREE.Vector4()) };
export function taxisOf(all: Taxi[]) { all.slice(0, 6).forEach((t, i) => { const c = new THREE.Color(t.two ?? 0); TWO.value[i].set(c.r, c.g, c.b, t.where ? ['doors', 'roof', 'stripe'].indexOf(t.where) + 1 : 0); }); }

/** Varnish over any colour, glass that you can look through, lamps, and wheels that turn. */
function paint(p: Sheet, size: [number, number], pic: THREE.Texture): THREE.MeshStandardMaterial {
  const [y0, y1, z0, z1, x] = p.cabin, s = size[1], n = (v: number) => v.toFixed(4), half = n((p.long * s) / 2);
  const own = { uPic: { value: pic }, uCab: { value: new THREE.Vector4(y0 * s, y1 * s, z0 * s, z1 * s) }, uCabX: { value: x * size[0] }, uHalf: { value: +half }, uTrim: { value: p.high < 2.2 ? 1 : 0 }, uTwo: TWO, uTrack: { value: 0.42 * Math.min(p.wide, 2.3) * size[0] }, ...back };
  return patch(moving(new THREE.MeshStandardMaterial({ envMapIntensity: 0.9 })), 'car', [
    DRIFT + ' uniform float uTrack; attribute float part; attribute vec2 hub; attribute vec3 go; attribute vec4 feel; varying vec4 vFeel; varying float vPart, vWhich, vCab; varying vec3 vAt, vRay, vGo; varying vec2 vPic;', /* glsl */ `
    vPart = part; vAt = position; vPic = uv; vCab = floor((go.z + 2.) / 4.); vGo = vec3(go.xy, go.z - 4. * vCab); vWhich = fract(float(gl_InstanceID) * .381);
    if (part > 1.5 && part < 3.5) { float a = -go.x / max(hub.x, .2), c = cos(a), s_ = sin(a); vec2 q = position.yz - hub; transformed.yz = hub + vec2(q.x * c - q.y * s_, q.x * s_ + q.y * c);
      // The front wheels steer.
      if (hub.y < 0. && abs(feel.z) > .002) { vec2 o = vec2(sign(position.x) * uTrack, hub.y), w = transformed.xz - o; float k = cos(feel.z), m_ = sin(feel.z); transformed.xz = o + vec2(w.x * k - w.y * m_, w.x * m_ + w.y * k); } }
    else { transformed.y += (position.z * feel.x - position.x * feel.y) * smoothstep(.15, .5, position.y); transformed.x += feel.y * (position.y - .4); }
    vFeel = feel;
    vRay = position - (inverse(modelMatrix * instanceMatrix) * vec4(cameraPosition, 1.)).xyz; ${DRIFTED}`,
  ], [`varying vec4 vFeel; varying float vPart, vWhich, vCab; uniform vec4 uTwo[6]; varying vec3 vAt, vRay, vGo; varying vec2 vPic; uniform sampler2D uPic; uniform vec4 uCab; uniform float uCabX, uHalf, uTrim;\n${PAINT}`, /* glsl */ `
    float sRough = .5, sMetal = 0., pane = 0., lack = 0., part = floor(vPart + .5), away = length(vViewPosition); vec3 sGlow = vec3(0.); vec4 t = texture2D(uPic, vPic); vec3 c = t.rgb;
    if (part < 1.5) {
      lack = smoothstep(.53, .72, t.a); pane = part > .5 ? 1. : 1. - smoothstep(.12, .4, t.a);
      vec3 coat = vColor.rgb;
      if (vCab > .5) { // a taxi in two colours
        vec4 two = uTwo[int(vCab + .5) - 1]; float side = step(uCabX * .8, abs(vAt.x)), belt = uCab.x - .05, deep = uCab.w - uCab.z;
        float there = two.w < .5 ? 0. : two.w < 1.5 ? side * step(vAt.y, belt) * step(.3, vAt.y) * step(uCab.z + .2 * deep, vAt.z) * step(vAt.z, uCab.w - .16 * deep) : two.w < 2.5 ? smoothstep(-.01, .01, vAt.y - mix(uCab.x, uCab.y, .72)) : side * step(abs(vAt.y - belt + .22), .075);
        coat = mix(coat, two.rgb, there);
      }
      c = mix(c, c * coat * 1.04, lack); sRough = mix(.42, .34, lack); sMetal = lack * mix(.45, .08, smoothstep(.12, .5, grey(coat))); { float edge_ = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), sparkle = away < 7. ? h21(floor(vAt.xy * 900.) + floor(vAt.z * 900.) * 7.) : .5; c *= 1. - lack * (.45 * edge_ - .1 * (sparkle - .5) * smoothstep(7., 2., away)); }
      c = mix(c, vec3(.018), uTrim * (1. - lack) * smoothstep(uCab.x - .09, uCab.x - .05, vAt.y));
      // Dust from the road, low down.
      float mud = smoothstep(.42, .14, vAt.y) * (.35 + .65 * vnoise(vAt.zy * 7. + vAt.x)) * (1. - pane); c = mix(c, vec3(.13, .12, .105), mud * .32); sRough += mud * .35; float shine = 1. - mud * .7;
      float most = max(c.r, max(c.g, c.b)), end = uHalf - abs(vAt.z);
      if (lack < .3 && pane < .3 && end < 1.1) {
        float red = smoothstep(.22, .4, t.r) * smoothstep(2.2, 3.4, t.r / (max(t.g, t.b) + .02)), white = smoothstep(.35, .6, min(t.r, min(t.g, t.b)));
        // Whoever drives has the lamps on, dimly by day.
        float on = step(.5, abs(vGo.z)); if (vAt.z > 0.) sGlow += c * red * (.05 + on * (.3 + uNight * 1.6) + vGo.y * 3.6); else if (vAt.y > .42 && vAt.y < 1.25 && abs(vAt.x) > uCabX * .45) sGlow += vec3(1., .95, .86) * white * on * (.9 + uNight * 4.);
        if (abs(vFeel.w) > .5) sGlow = mix(sGlow, vec3(3.2, .95, .04), max(red, white) * step(uCabX * .62, vAt.x * vFeel.w) * step(.45, fract(uTime * 1.4 + vWhich)));
        shine = max(shine, .8 * max(red, white)); sRough = mix(sRough, .14, max(red, white));
      }
      if (pane > .01) c = mix(c, away < 26. ? mix(cabin_(vAt, normalize(vRay)) * vec3(.62, .68, .66), vec3(.016, .018, .02), smoothstep(18., 26., away)) : vec3(.016, .018, .02), pane);
      sRough = mix(sRough, .05, pane); sMetal *= 1. - pane; lack = max(lack, .25) * shine * (1. - pane);
    } else if (part < 2.5) { c = vec3(.017) * (.8 + .4 * vnoise(vec2(atan(vAt.y, vAt.z) * 9., vAt.x * 60.))); sRough = .88; }
    else if (part < 3.5) { sRough = .32; sMetal = .75; c = c * 1.15; }
    else if (part > 4.5) { c = vec3(.012); sRough = .95; }
    else { // a number plate
      vec2 q = vPic; float edge = step(.03, q.x) * step(q.x, .97) * step(.09, q.y) * step(q.y, .91), i = floor(q.x * 8.6 - .3), sign_ = step(0., i) * step(i, 7.) * step(.5, abs(i - 3.)); vec2 g = vec2((fract(q.x * 8.6 - .3) - .14) / .66, (q.y - .24) / .5);
      float soft_ = clamp(fwidth(vPic.y) * 2., .02, .5), ink = figure_(g, int(h21(vec2(i * 7., floor(vColor.r * 90.) + floor(vWhich * 977.))) * 9.99), soft_) * sign_ * step(-.1, g.x) * step(g.x, 1.1); c = mix(vec3(.05), mix(vec3(.66, .67, .66), vec3(.05, .07, .16), ink), edge); sRough = .45; }
    diffuseColor.rgb = c;`,
  // Varnish and glass mirror the street, more so at a low angle.
  /* glsl */ `if (lack + pane > .01) { vec3 vw = normalize(vViewPosition), rw = normalize((vec4(reflect(-vw, normal), 0.) * viewMatrix).xyz), at_ = cameraPosition + (vec4(-vViewPosition, 0.) * viewMatrix).xyz, nw = normalize((vec4(normal, 0.) * viewMatrix).xyz), mi = gloss_(rw, clamp(away / 90., 0., .8), lxAcross(at_, nw, rw), lxLamps(at_, nw, normalize(vec3(rw.x, .15, rw.z)))); float to = 1. - max(dot(vw, normal), 0.);
    sGlow += mix(mi, vec3(grey(mi)), .25 * pane) * mix(lack * mix(.075, .95, pow(to, 3.6)), mix(.08, .95, pow(to, 3.6)), pane); }`], undefined, own);
}

interface Car { shapes: [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]; look: THREE.Material; /** The middle of its roof. */ roof: [y: number, z: number] }
/** Fetched once, then kept for every city. */
export const cars = once(async (): Promise<Car[]> => {
  const { head, view } = await unpack<{ cars: Sheet[] }>(FILES['../assets/cars/cars.bin']), half = small();
  const sheets = new Map(await Promise.all(head.cars.map(async (p) => [p.id, { p, pic: await sheet(FILES[`../assets/cars/${p.id}.webp`], half ? [640, 512] : undefined) }] as const)));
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
});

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
export interface Vehicle { kind: number; colour: THREE.Color; x: number; y: number; z: number; yaw: number; pitch: number; roll: number; rolled: number; brake: number; driver: number; taxi: number; dip: number; lean: number; steer: number; blink: number; /** Who it is, for the way it has come. */ who?: object }
export const standing = (kind: number, colour: THREE.Color, x: number, y: number, z: number, yaw: number, pitch: number, roll: number): Vehicle => ({ kind, colour, x, y, z, yaw, pitch, roll, rolled: 0, brake: 0, driver: 0, taxi: 0, dip: 0, lean: 0, steer: 0, blink: 0 });

/** One kind of vehicle at one distance. */
export class Row extends Many {
  readonly feel: THREE.InstancedBufferAttribute;
  constructor(g: THREE.BufferGeometry, m: THREE.Material, max: number) { super(g, m, max, false, true, 'go', true); this.mesh.receiveShadow = true; this.feel = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.feel.setUsage(THREE.DynamicDrawUsage); g.setAttribute('feel', this.feel); }
  put(v: Vehicle) { const i = this.add(v.x, v.y, v.z, v.yaw, v.pitch, 1, v.roll); this.tint(i, v.colour); this.own!.setXYZ(i, v.rolled, v.brake, v.driver + 4 * v.taxi); this.feel.setXYZW(i, v.dip, v.lean, v.steer, v.blink); this.follow(i, v.who ?? null, v.yaw); return i; }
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
