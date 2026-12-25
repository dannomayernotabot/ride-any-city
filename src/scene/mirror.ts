import * as THREE from 'three';
import { FORM } from '../shared/species';
import type { TileData } from '../shared/types';

// A small index of vertical walls around the rider. Each cell names the three nearest faces and a tree.
// The rest of the same texture holds their measurements. Only the search is coarse: the reflection
// meets the actual plane of the wall, so even an oblique roof line stays straight.
const SIDE = 96, STEP = 4, WIDTH = SIDE * STEP, CELLS = SIDE * SIDE;
const STRIDE = 11.25, STEPS = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 5 : 8;
const data = new Float32Array(CELLS * 8), distances = new Float32Array(CELLS * 4);
const pixels = new Float32Array(data.length), map = new THREE.DataTexture(pixels, SIDE, SIDE * 2, THREE.RGBAFormat, THREE.FloatType);
const box = new THREE.Vector4(0, 0, 0, 0);
export const mirrors = { uGlass: { value: map }, uGlassBox: { value: box } };
type Block = Pick<TileData, 'x' | 'z' | 'size' | 'faces' | 'trees' | 'forms'>;
let last = -1, job: Generator | undefined;
export function reflectTown(blocks: Iterable<Block>, version: number, x: number, z: number, ground: number, fade: number) {
  if (version < 0) { job = undefined; last = -1; box.w = 0; return; }
  if (!job && (last !== version || Math.max(Math.abs(x - box.x - WIDTH / 2), Math.abs(z - box.y - WIDTH / 2)) >= 36)) {
    job = index([...blocks], version, x, z, ground);
  }
  if (job?.next().done) job = undefined;
  box.w = last < 0 ? 0 : Math.min(fade, box.w + .05);
}

// Spread the work over several frames. The old texture and corner stay together until the last one.
function* index(blocks: Block[], version: number, x: number, z: number, ground: number) {
  const left = Math.round(x / STEP) * STEP - WIDTH / 2, back = Math.round(z / STEP) * STEP - WIDTH / 2, base = Math.floor(ground) - 128;
  let until = performance.now() + .15;
  data.fill(0, 0, CELLS * 4); distances.fill(Infinity);
  let at = CELLS * 4;
  // The integer part points into the second half. Nine bits after the point give an upper
  // bound in two-metre steps, so a ray over a roof needn't look up the wall at all.
  const key = (top: number) => at / 4 + Math.min(511, Math.max(1, Math.ceil((top - base) / 2))) / 512;
  // Extend each face by half a stride of the ray, plus the distance to the middle of a cell.
  const reach = Math.ceil(STRIDE / 2 + STEP / Math.SQRT2), lo = (q: number) => Math.max(0, Math.floor((q - reach) / STEP)), hi = (q: number) => Math.min(SIDE - 1, Math.floor((q + reach) / STEP));
  for (const b of blocks) {
    const f = b.faces, ox = b.x - left, oz = b.z - back;
    if (!f || ox > WIDTH + 40 || oz > WIDTH + 40 || ox + b.size < -40 || oz + b.size < -40) continue;
    for (let k = 0; k < f.length && at + 12 <= data.length; k += 12) {
      if (k % 192 === 0 && performance.now() >= until) { yield; until = performance.now() + .15; }
      const ax = ox + f[k], az = oz + f[k + 1], dx = f[k + 2], dz = f[k + 3], bx = ax + dx, bz = az + dz;
      const x0 = lo(Math.min(ax, bx)), x1 = hi(Math.max(ax, bx)), z0 = lo(Math.min(az, bz)), z1 = hi(Math.max(az, bz));
      if (x0 > x1 || z0 > z1) continue;
      const inv = 1 / (dx * dx + dz * dz), id = key(f[k + 5]);
      data[at] = ax; data[at + 1] = az;
      for (let l = 2; l < 12; l++) data[at + l] = f[k + l];
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
        const u = (i + .5) * STEP - ax, v = (j + .5) * STEP - az, t = Math.max(0, Math.min(1, (u * dx + v * dz) * inv));
        const d = (u - dx * t) ** 2 + (v - dz * t) ** 2, o = (j * SIDE + i) * 4;
        if (d > reach * reach || d >= distances[o + 2]) continue;
        let slot = o + 2;
        while (slot > o && d < distances[slot - 1]) { distances[slot] = distances[slot - 1]; data[slot] = data[slot - 1]; slot--; }
        distances[slot] = d; data[slot] = id;
      }
      at += 12;
    }
    const trees = b.trees, forms = b.forms;
    for (let k = 0, m = 0; k < trees.length && at + 4 <= data.length; k += 6, m += 4) {
      if (k % 192 === 0 && performance.now() >= until) { yield; until = performance.now() + .15; }
      const u = trees[k] - left, v = trees[k + 2] - back;
      if (u < -reach || v < -reach || u > WIDTH + reach || v > WIDTH + reach) continue;
      const shape = FORM[trees[k + 4]], h = forms ? forms[m + 1] : shape[0] * trees[k + 3], r = forms ? forms[m + 2] : shape[1] * trees[k + 3];
      if (h < 3) continue;
      data[at] = u; data[at + 1] = v; data[at + 2] = trees[k + 1]; data[at + 3] = Math.round(h * 10) * 32 + Math.min(31, r);
      const id = key(trees[k + 1] + h);
      for (let j = lo(v); j <= hi(v); j++) for (let i = lo(u); i <= hi(u); i++) {
        const d = ((i + .5) * STEP - u) ** 2 + ((j + .5) * STEP - v) ** 2, o = (j * SIDE + i) * 4 + 3;
        if (d > reach * reach || d >= distances[o]) continue;
        distances[o] = d; data[o] = id;
      }
      at += 4;
    }
  }
  pixels.set(data); box.set(left, back, base, box.w); map.needsUpdate = true; last = version;
}

export const MIRROR = /* glsl */ `
uniform highp sampler2D uGlass;
uniform vec4 uGlassBox;
float lxShaded(vec2 p);
vec4 lxAcross(vec3 p, vec3 n, vec3 r);
vec4 mirrorAt(int i) { return texelFetch(uGlass, ivec2(i % ${SIDE}, i / ${SIDE}), 0); }

// A side is three texels: the line on the ground, the floors and the finish.
// Project onto that line in metres, then use the same bays and lit rooms as the wall itself.
vec3 opposite(vec3 hit, vec2 n, vec2 grid, vec4 coat, float high, float blur) {
  float style = mod(coat.y, 16.), seed = coat.z;
  if (style > 11.5) style = 0.;
  vec3 rgb = mod(floor(coat.x / vec3(65536., 256., 1.)), 256.) / 255.;
  float facing = max(dot(n, uSun.xz), 0.), sunny = facing > 0. ? facing * smoothstep(-1., 1., hit.y - lxShaded(hit.xz)) : 0.;
  vec3 light = (uTop + uLow) * (.16 + .14 * smoothstep(0., 26., high)) + uSunColour * sunny * 2.4;
  vec3 wall = rgb * rgb * light;
  if (style != 7. && style != 8.) {
    grid.x *= coat.w;
    vec2 cell = floor(grid), f = abs(fract(grid) - .5);
    float lit = h21(cell + seed * 91.), who = h21(cell * 1.7 + seed * 37. + 5.);
    bool shop = coat.y >= 16. && cell.y == 0., tower = style == 3.;
    vec2 size = shop ? vec2(.45, .32) : tower ? vec2(.47, .36) : style == 4. ? vec2(.5, .25) : style == 10. ? vec2(.4, .32) : vec2(.18 + .08 * fract(seed * 7.), .29);
    if (!shop && style == 5.) { f.y = abs(fract(grid.y) - .72); size = vec2(.2, .1); }
    vec2 pane = 1. - smoothstep(size - blur, size + blur, f);
    float glass = pane.x * pane.y * step(0., grid.y) * smoothstep(0., 1.4, high);
    if (!shop && ((style == 0. && lit > .74) || (style == 5. && lit > .35))) glass = 0.;
    if (tower) wall *= .52;
    vec3 window_ = mix(uLow, uTop, .55) * (.045 + .12 * who + .18 * smoothstep(4., 50., high)) * (tower ? rgb * 1.45 : vec3(1.));
    float on = shop ? 1. : step(style > 2.5 ? .58 : .66, lit * .98 + .01);
    vec3 warm = mix(vec3(1., .62, .3), vec3(.85, .92, 1.), step(.7, who) * step(2.5, style));
    wall = mix(wall, window_ + warm * on * uNight * (.06 + .16 * lit), glass);
  }
  return mix(uLow * .105, wall, smoothstep(-.2, 1., high));
}

vec3 mirrored(vec3 r, float up) {
  vec3 p = cameraPosition + (vec4(-vViewPosition, 0.) * viewMatrix).xyz;
  float flat_ = max(length(r.xz), .001), slope = r.y / flat_, dist = length(vViewPosition);
  vec2 d = r.xz / flat_, start = p.xz - uGlassBox.xy;
  const float reach = ${(STEPS * STRIDE).toFixed(2)}, stride = ${STRIDE};
  float local = uGlassBox.w * (1. - smoothstep(reach * .58, reach, dist)), best = reach, tree = reach, high = 0.;
  vec2 normal_ = vec2(0.), grid = vec2(0.); vec3 leaf = vec3(0.); int face = 0;
  if (local > 0.) for (int i = 0; i < ${STEPS}; i++) {
    float t = stride * (.5 + float(i)), low = (p.y - uGlassBox.z + slope * t - abs(slope) * stride * .5) / 1024.;
    vec2 at = (start + t * d) / ${STEP}.;
    if (any(lessThan(at, vec2(0.))) || any(greaterThanEqual(at, vec2(${SIDE}.)))) break;
    vec4 cell = texelFetch(uGlass, ivec2(at), 0);
    ivec4 ids = ivec4(cell * step(vec4(low), fract(cell)));
    if (all(equal(ids, ivec4(0)))) continue;
    if (ids.w > 0 && tree > t - stride) {
      vec4 crown = mirrorAt(ids.w); vec2 delta = crown.xy - start;
      float along = dot(delta, d), h = floor(crown.w / 32.) * .1;
      vec2 q = vec2(dot(delta, vec2(d.y, -d.x)) / max(mod(crown.w, 32.), .3), (p.y + slope * along - crown.z) / h);
      if (along > .6 && along < tree && abs(q.x) < 1.1 && q.y > 0. && q.y < 1.1) { leaf = vec3(q, crown.x + uGlassBox.x); tree = along; }
    }
    for (int j = 0; j < 3; j++) {
      int id = ids[j]; if (id == 0) continue;
      vec4 line = mirrorAt(id); vec2 n = vec2(line.w, -line.z), delta = line.xy - start;
      float det = dot(d, n); if (det >= -.001) continue;
      vec2 meet = vec2(dot(delta, n), dot(delta, vec2(d.y, -d.x))) / det;
      if (meet.x < 1.2 || meet.x >= best || meet.y < 0. || meet.y > 1.) continue;
      vec4 floors = mirrorAt(id + 1); float y = p.y + slope * meet.x;
      if (y > floors.y || y < floors.w - .6) continue;
      best = meet.x; face = id; normal_ = n; high = y - floors.w; grid = vec2(meet.y, (y - floors.x) / max(.1, floors.z));
    }
    if (best <= t + stride * .5) break;
  }
  float covered = 1. - smoothstep(reach * .76, reach, best);
  vec3 colour = vec3(0.), distant = vec3(0.);
  if (covered < 1. || local < 1.) {
    // Sky alpha tells how much sun gets through the clouds.
    vec4 sky = textureLod(uLxSky, lxDomeAt(r), .6);
    sky.rgb += uSunColour * sky.a * pow(max(dot(r, uSun), 0.), 1800.) * 18.;
    vec3 road = uLow * .105, haze = mix(road, uLow * .42, smoothstep(-.14, .02, slope));
    colour = mix(haze, sky.rgb, smoothstep(-.01, .09, slope + smoothstep(8., 45., up) * .06));
    if (local < 1.) {
      // In the distance keep the broad light and roof angle from the lighting grid.
      vec3 n = r + (cameraPosition - p) / max(dist, .001);
      vec4 far_ = lxAcross(p, n / max(length(n), .001), r);
      vec3 town = mix(road, far_.rgb, smoothstep(-.12, .02, slope));
      distant = mix(town, sky.rgb, smoothstep(far_.w - .06, far_.w + .06, slope));
    }
  }
  if (face > 0) {
    vec3 hit = p + r * (best / flat_);
    vec3 house = opposite(hit, normalize(normal_), grid, mirrorAt(face + 2), high, .025 + .00065 * (dist + best));
    colour = mix(colour, house, covered);
  }
  if (tree < best) {
    vec2 q = (leaf.xy - vec2(0., .65)) * vec2(1., 2.65);
    float tufts = vnoise(q * 4. + leaf.z) * .6 + vnoise(q * 17. + leaf.z) * .4;
    float shade = 1. - smoothstep(.53, 1.32, dot(q, q) + .85 * (tufts - .5));
    float trunk = (1. - smoothstep(.025, .075, abs(q.x))) * step(leaf.y, .65);
    vec3 green = mix(vec3(.075, .12, .047), vec3(.32, .12, .025), uFall * smoothstep(.6, .95, fract(leaf.z))) * (uLow + uSunColour * .6) * (.38 + tufts);
    colour = mix(colour, green, max(trunk, shade * .85) * (1. - smoothstep(reach * .45, reach, tree)));
  }
  return mix(distant, colour, local);
}
`;
