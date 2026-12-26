import * as THREE from 'three';
import { front, patch } from '../scene/materials';
import { SLATE, TILES, want } from '../scene/textures';
import { bar, box, dye, join, rod } from '../scene/models';

// Everything a landmark is built from. Measures are metres, y is up, the front of a model looks towards -z.
// Two ways to build: made() for stone, metal and glass that you shape yourself, and Facade for walls full of windows.

export { bar, box, dye, join, rod };
export type P2 = [number, number];
export type P3 = [number, number, number];
export type Parts = THREE.BufferGeometry[];

/** A round body: pairs of radius and height, from the bottom up. */
export const lathe = (line: P2[], colour: number, n = 48, from = 0, sweep = Math.PI * 2) => dye(new THREE.LatheGeometry(line.map(([r, y]) => new THREE.Vector2(r, y)), n, from, sweep), colour);

const area = (p: P2[]) => p.reduce((a, [x, z], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * z; }, 0) / 2;
/** A body with the outline `ring` (x, z) from y0 up to y1. With `top` it ends in another outline of as many points: a pyramid, a spire, a tower that leans in. */
export function prism(ring: P2[], y0: number, y1: number, colour: number, top: P2[] = ring): THREE.BufferGeometry {
  const pos: number[] = [], n = ring.length, turn = area(ring) > 0, put = (...q: P3[]) => { for (const p of turn ? [q[0], q[2], q[1]] : q) pos.push(...p); };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a: P3 = [ring[i][0], y0, ring[i][1]], b: P3 = [ring[j][0], y0, ring[j][1]], c: P3 = [top[j][0], y1, top[j][1]], d: P3 = [top[i][0], y1, top[i][1]];
    put(a, b, c); put(a, c, d);
  }
  for (const [p, y, flip] of [[ring, y0, true], [top, y1, false]] as [P2[], number, boolean][]) {
    if (Math.abs(area(p)) < 1e-4) continue;
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(p.map(([x, z]) => new THREE.Vector2(x, z)), [])) {
      const t = [a, b, c].map((k): P3 => [p[k][0], y, p[k][1]]), up = (t[1][2] - t[0][2]) * (t[2][0] - t[0][0]) - (t[1][0] - t[0][0]) * (t[2][2] - t[0][2]) > 0;
      for (const q of up !== flip ? t : [t[0], t[2], t[1]]) pos.push(...q);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return dye(g, colour);
}
/** A flat shape with holes (x to the right, y up), `deep` metres thick, its front at z. For arches, gables, tracery, clock faces. */
export const plate = (shape: THREE.Shape, deep: number, z: number, colour: number, curve = 10) => dye(new THREE.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false, curveSegments: curve }).translate(0, 0, z), colour);
/** Corners of a rectangle, w along x and d along z. */
export const rect = (w: number, d: number, x = 0, z = 0): P2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
/** Corners of a regular polygon. */
export const ngon = (r: number, n: number, turn = 0, x = 0, z = 0): P2[] => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
/** The same outline, larger or smaller, around its own origin. */
export const grown = (p: P2[], k: number): P2[] => p.map(([x, z]) => [x * k, z * k]);
/** Copies of a part, each moved and turned about the upright axis. */
export const copies = (g: THREE.BufferGeometry, at: { x?: number; y?: number; z?: number; turn?: number }[]): Parts => at.map((p) => g.clone().rotateY(p.turn ?? 0).translate(p.x ?? 0, p.y ?? 0, p.z ?? 0));

/** What made() can make things of. */
export const MADE = {
  /** Large cut blocks with joints. */ ashlar: 0, /** Smooth or rendered stone, marble. */ stone: 1, concrete: 2, brick: 3, /** Red clay roof tiles. */ tiles: 4, slate: 5,
  /** Painted steel. */ paint: 6, /** Bare metal. */ steel: 7, /** Copper gone green, or any dull old metal: the colour is yours. */ copper: 8, gold: 9, /** Glass without windows in it, tinted by the colour. */ glass: 10, wood: 11, grass: 12,
} as const;
export type Made = keyof typeof MADE;

const ball = new THREE.Sphere(), eye = new THREE.Vector3();
/** One mesh of one material from many parts. Every part brings its own colour. */
export function made(parts: Parts, what: Made): THREE.Mesh {
  const own = { uWhat: { value: MADE[what] as number }, uFlood: { value: new THREE.Vector4(0, 0, 0, 40) } };
  const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.8 }), 'made', ['varying vec3 vAt, vOut;', 'vAt = position; vOut = normal;'], ['varying vec3 vAt, vOut; uniform float uWhat; uniform vec4 uFlood;', SHAPED, 'normal = normalize(frameOf(-vViewPosition, normal, mUv) * vec3(mBump, 1.));'], undefined, own);
  // Sharp tiles are only fetched for a roof that one comes near.
  if (what === 'tiles' || what === 'slate') m.onBeforeRender = (_r, _s, camera, g, q) => {
    if (!(q as THREE.InstancedMesh).isInstancedMesh && g.boundingSphere && ball.copy(g.boundingSphere).applyMatrix4(q.matrixWorld).distanceToPoint(eye.setFromMatrixPosition(camera.matrixWorld)) > 150) return;
    want(what === 'tiles' ? TILES : SLATE); m.onBeforeRender = THREE.Material.prototype.onBeforeRender;
  };
  const o = new THREE.Mesh(join(parts), m);
  o.castShadow = o.receiveShadow = true;
  o.userData.flood = own.uFlood;
  return o;
}
const SHAPED = /* glsl */ `
  float sRough = .8, sMetal = 0.; vec3 sGlow = vec3(0.), tone = vColor.rgb, w = abs(vOut); float dist = length(vViewPosition), what = floor(uWhat + .5), close_ = 1. - smoothstep(110., 260., dist);
  vec2 mUv = w.y > .8 ? vAt.xz : vec2(w.x > w.z ? vAt.z : vAt.x, vAt.y), mBump = vec2(0.); Skin s; s.raw = vec3(.5); s.rel = vec3(1.); s.n = vec2(0.); s.r = .85;
  float big = fbm(mUv * .06 + 4.), streak = vnoise(vec2(mUv.x * 1.3, mUv.y * .1)) * (1. - step(.8, w.y));
  if (what < 6. || what > 10.5) {
    if (close_ > 0.) {
      if (what == 0.) s = skinOf(7, mUv, 3.4); else if (what == 1.) s = skinFree(8, mUv, 3.); else if (what == 2.) s = skinFree(3, mUv, 3.2); else if (what == 3.) s = skinOf(4, mUv, 1.3);
      else if (what == 4.) s = skinOf(12, mUv, 2.4); else if (what == 5.) s = skinOf(11, mUv, 2.4);
      else if (what == 11.) {
        // Long fibres along upright timbers. Fade the fine grain before it shimmers.
        vec2 fibre = mUv * vec2(19., .48);
        fibre.x += .6 * vnoise(fibre * vec2(.28, .72));
        float fine = 1. - smoothstep(10., 38., dist);
        s.rel = vec3(.97 + .34 * (vnoise(fibre) - .5) + .28 * fine * (vnoise(fibre * 3.7) - .5));
      } else s.rel = vec3(.55 + .5 * vnoise(mUv * 2.3) + .4 * vnoise(mUv * 19.));
    }
    float soft = what == 0. ? .75 : what == 1. ? .5 : .9; vec3 rel = mix(vec3(1.), mix(vec3(grey(s.rel)), s.rel, .35), soft * close_);
    tone *= rel * (.84 + .26 * big) * (1. - .2 * smoothstep(.45, .95, streak)); mBump = s.n * close_ * (what == 1. ? .5 : 1.); sRough = clamp(s.r, .55, 1.); if (what == 12.) sRough = 1.;
  } else if (what == 6.) { tone *= .92 + .14 * big; sRough = .42; sMetal = .05; }
  else if (what == 7.) { sRough = .34 + .12 * big; sMetal = .85; }
  else if (what == 8.) { tone *= mix(vec3(.72, .8, .78), vec3(1.12), fbm(mUv * .5 + streak * 2.)); sRough = .7; sMetal = .15; }
  else if (what == 9.) { sRough = .26; sMetal = 1.; }
  else {
    vec3 V = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz), N = normalize((vec4(normalize(vNormal), 0.) * viewMatrix).xyz); if (dot(N, V) < 0.) N = -N;
    float fres = mix(.2, 1., pow(1. - clamp(dot(N, V), 0., 1.), 4.)); vec2 c = floor(mUv / vec2(3., 3.7)); float on = step(.62, h21(c)) * uNight;
    sGlow = mirrored(reflect(-V, N), 3., 1.) * mix(vec3(1.), tone * 1.7 + .1, .75) * fres * 1.6 + vec3(1., .72, .4) * on * .5 * (1. - fres); tone *= .16; sRough = .22;
  }
  diffuseColor.rgb = tone;
  { float up = max(vAt.y, 0.); sGlow += tone * uFlood.rgb * (.22 + .78 * exp(-up / uFlood.w)) * (1. - .5 * step(.8, w.y)); }
`;
/** Floodlights at night, from the ground up. Call it from move(). reach: metres of height over which the light fades. */
export function flood(o: THREE.Object3D, night: number, colour: number, power = 1, reach = 40) {
  const c = new THREE.Color(colour).multiplyScalar(night * power);
  o.traverse((m) => { const f = m.userData.flood as { value: THREE.Vector4 } | undefined; f?.value.set(c.r, c.g, c.b, reach); });
}
/** Things that shine by themselves at night: lamps, beacons, neon, rows of bulbs. */
export function lights(parts: Parts, colour: number): THREE.Mesh {
  const m = new THREE.Mesh(join(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: colour, emissiveIntensity: 0 }));
  m.userData.lamp = true;
  return m;
}
/** Switches everything made with lights() on and off. Call it from move(). */
export function shine(o: THREE.Object3D, night: number, power = 2.5) { o.traverse((m) => { if (m.userData.lamp) ((m as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = 0.05 + night * power; }); }

/** How the windows of a Facade look. */
export const STYLE = {
  /** Timber siding and wide balcony doors, as on the generated lodges. */ timber: 2 + 15 / 16,
  /** Brick, single windows with sills. */ brick: 1, /** Plaster or stone, single windows. */ plaster: 2, /** A skin of glass. */ glass: 3, /** Long bands of windows. */ bands: 4,
  /** Tall windows with round tops. */ hall: 6, /** Skyscrapers of the 1920s: piers from bottom to top, windows and dark panels between them. */ piers: 9, /** Brick lofts with wide windows. */ loft: 10, /** Flats of today. */ modern: 11,
} as const;
/** Walls full of windows, drawn like all other houses of the game: deep reveals, rooms behind the glass, lights at night. */
export class Facade {
  private pos: number[] = []; private nor: number[] = []; private grid: number[] = []; private tint: number[] = []; private info: number[] = [];
  /** Walls around an outline from y0 to y1. bay: width of one window with its piece of wall, floor: height of a storey (both are stretched a little to fit).
   *  above: true for a part that does not begin at the street, so that it gets no ground floor. shop: windows of shops at street level. top: another outline at y1, for walls that lean. */
  ring(p: P2[], y0: number, y1: number, o: { style: keyof typeof STYLE; colour: number; bay: number; floor: number; above?: boolean; shop?: boolean; seed?: number; top?: P2[]; skip?: number[] }): this {
    const out = area(p) > 0 ? p : [...p].reverse(), up = area(p) > 0 ? (o.top ?? p) : [...(o.top ?? p)].reverse(), c = [(o.colour >> 16) / 255, ((o.colour >> 8) & 255) / 255, (o.colour & 255) / 255], from = o.above ? 1 : 0, floors = Math.max(1, Math.round((y1 - y0) / o.floor)), fh = (y1 - y0) / floors;
    out.forEach(([bx, bz], i) => {
      if (o.skip?.includes(i)) return;
      const j = (i + 1) % out.length, [ax, az] = out[j], len = Math.hypot(ax - bx, az - bz); if (len < 0.05) return;
      const bays = Math.max(1, Math.round(len / o.bay)), a: P3 = [ax, y0, az], b: P3 = [bx, y0, bz], d: P3 = [up[j][0], y1, up[j][1]], e: P3 = [up[i][0], y1, up[i][1]];
      const n = new THREE.Vector3(b[0] - a[0], 0, b[2] - a[2]).cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize(); if (n.x * (bz - az) - n.z * (bx - ax) < 0) n.negate();
      for (const [q, u, v] of [[a, 0, 0], [b, bays, 0], [e, bays, floors], [a, 0, 0], [e, bays, floors], [d, 0, floors]] as [P3, number, number][]) {
        this.pos.push(...q); this.nor.push(n.x, n.y, n.z); this.grid.push(u, from + v); this.tint.push(...c, (STYLE[o.style] * 16) / 255); this.info.push(len / bays, fh, (((o.seed ?? 0.37) % 1) + 1) % 1 + (o.shop ? 1 : 0), from + floors);
      }
    });
    return this;
  }
  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry(), put = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    put('position', this.pos, 3); put('normal', this.nor, 3); put('grid', this.grid, 2); put('tint', this.tint, 4); put('info', this.info, 4);
    const lit = { value: new THREE.Vector4(0, 0, 0, 40) }, m = new THREE.Mesh(g, front(lit)); m.castShadow = m.receiveShadow = true;
    m.userData.flood = lit;
    return m;
  }
}
export const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...o); return g; };
