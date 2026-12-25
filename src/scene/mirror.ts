import * as THREE from 'three';
import { FORM } from '../shared/species';
import type { TileData } from '../shared/types';

// Each cell has three walls and one tree. A byte per slot says which way it faces
// and how high it reaches. Put the lines directly under their cells so the card
// can read them together without waiting for another lookup to find the address.
const SIDE = 96, STEP = 4, WIDTH = SIDE * STEP;
const STRIDE = 11.25, STEPS = 8;
/** Phones keep the sky and the broad light in their panes until somebody has measured there what the opposite street costs. */
const little = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const CELLS = little ? 0 : SIDE * SIDE;
const data = new Uint16Array(CELLS * 4), distances = new Float32Array(CELLS * 4);
const keys = new Uint8Array(CELLS), records = new Uint16Array(CELLS * 4), seeds = new Float32Array(records.buffer);
// A wall may be out of view for the whole rebuild. Keep the previous upload intact until both buffers are ready.
function sheet() {
  const pixels = new Uint16Array(CELLS * 40);
  return { head: new Uint8Array(CELLS * 4), pixels, out: new Uint32Array(pixels.buffer) };
}
let current = sheet(), next = sheet();
const heads = new THREE.DataTexture(current.head, SIDE, SIDE, THREE.RGBAIntegerFormat, THREE.UnsignedByteType);
const map = new THREE.DataTexture(current.pixels, SIDE, SIDE * 10, THREE.RGBAIntegerFormat, THREE.UnsignedShortType);
// Even before the first index, integer samplers need integer textures. Allocate without uploading zeros.
heads.source.dataReady = map.source.dataReady = false;
heads.needsUpdate = map.needsUpdate = true;
const box = new THREE.Vector4(0, 0, 0, 0);
export const mirrors = little ? {} : { uGlass: { value: map }, uGlassHeads: { value: heads }, uGlassBox: { value: box } };
type Block = Pick<TileData, 'x' | 'z' | 'size' | 'faces' | 'trees' | 'forms'>;
let last = -1, job: Generator | undefined;
export function reflectTown(blocks: Iterable<Block>, version: number, x: number, z: number, ground: number, fade: number) {
  if (little) return;
  if (version < 0) { job = undefined; last = -1; box.w = 0; return; }
  if (!job && (last !== version || Math.max(Math.abs(x - box.x - WIDTH / 2), Math.abs(z - box.y - WIDTH / 2)) >= 36)) {
    job = index([...blocks], version, x, z, ground);
  }
  if (job?.next().done) job = undefined;
  box.w = last < 0 ? 0 : Math.min(fade, box.w + .05);
}

// Spread the work over several frames. The old textures and corner stay together until the last one.
function* index(blocks: Block[], version: number, x: number, z: number, ground: number) {
  const left = Math.round(x / STEP) * STEP - WIDTH / 2, back = Math.round(z / STEP) * STEP - WIDTH / 2, base = Math.floor(ground) - 128;
  let until = performance.now() + .15;
  data.fill(0); distances.fill(Infinity);
  let at = 0;
  // Break ties for the last slot in a cell by location, even when the other tile arrived first.
  for (const b of blocks.sort((a, b) => a.z - b.z || a.x - b.x)) {
    const f = b.faces, ox = b.x - left, oz = b.z - back;
    if (!f || ox > WIDTH + 40 || oz > WIDTH + 40 || ox + b.size < -40 || oz + b.size < -40) continue;
    for (let k = 0; k < f.length && at + 12 <= records.length; k += 192) {
      if (performance.now() >= until) { yield; until = performance.now() + .15; }
      at = walls(f, k, ox, oz, base, at);
    }
    for (let k = 0; k < b.trees.length && at + 4 <= records.length; k += 192) {
      if (performance.now() >= until) { yield; until = performance.now() + .15; }
      at = crowns(b, k, left, back, base, at);
    }
  }
  for (let i = 0; i < data.length; i += 1024) {
    if (performance.now() >= until) { yield; until = performance.now() + .15; }
    copy(i);
  }
  [current, next] = [next, current];
  heads.image.data = current.head; map.image.data = current.pixels;
  heads.source.dataReady = map.source.dataReady = true;
  heads.needsUpdate = map.needsUpdate = true; box.set(left, back, base, box.w); last = version;
}

// The usual span is 512 m at 1/128 m per unit. A long wall can begin outside it.
const coord = (v: number, scale: number) => Math.round((v - WIDTH / 2) * scale) + 32768;
const height = (y: number, base: number) => Math.min(65535, Math.max(0, Math.round((y - base) * 64)));
// Extend each face by half a stride of the ray, plus the distance to the middle of a cell.
const reach = Math.ceil(STRIDE / 2 + STEP / Math.SQRT2), lo = (q: number) => Math.max(0, Math.floor((q - reach) / STEP)), hi = (q: number) => Math.min(SIDE - 1, Math.floor((q + reach) / STEP));

function walls(f: Float32Array, start: number, ox: number, oz: number, base: number, at: number) {
  const end = Math.min(f.length, start + 192);
  for (let k = start; k < end && at + 12 <= records.length; k += 12) {
    const ax = ox + f[k], bx = ax + f[k + 2];
    if (Math.min(ax, bx) > WIDTH + reach || Math.max(ax, bx) < -reach) continue;
    const az = oz + f[k + 1], bz = az + f[k + 3], dx = f[k + 2], dz = f[k + 3];
    const x0 = lo(Math.min(ax, bx)), x1 = hi(Math.max(ax, bx)), z0 = lo(Math.min(az, bz)), z1 = hi(Math.max(az, bz));
    if (x0 > x1 || z0 > z1) continue;
    const inv = 1 / (dx * dx + dz * dz), id = at / 4 + 1;
    const wide = Math.min(ax, az, bx, bz) < -64 || Math.max(ax, az, bx, bz) >= WIDTH + 63, scale = wide ? 8 : 128;
    // Five bits for direction. Heights start at street level in 8 m steps. Band 6 has no ceiling and 7 marks long walls.
    const angle = Math.round(Math.atan2(-dx, dz) * (16 / Math.PI)) & 31;
    keys[id - 1] = angle + 32 * (wide ? 7 : Math.min(6, Math.max(1, Math.ceil((f[k + 5] - base - 128) / 8))));
    records[at] = coord(ax, scale); records[at + 1] = coord(az, scale);
    records[at + 2] = coord(bx, scale); records[at + 3] = coord(bz, scale);
    records[at + 4] = height(f[k + 4], base); records[at + 5] = height(f[k + 5], base);
    // Storey height is the full height divided by an integer floor count.
    const bays = Math.min(2047, f[k + 11]);
    records[at + 6] = Math.round((f[k + 5] - f[k + 4]) / f[k + 6]) | (bays << 8); records[at + 7] = height(f[k + 7], base);
    records[at + 8] = f[k + 8]; records[at + 9] = (f[k + 8] >>> 16) + (f[k + 9] << 8) + ((bays >> 8) << 13);
    // Keep all the bits of the seed. Rounding it can switch the lights in a room.
    seeds[at / 2 + 5] = f[k + 10];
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
  return at;
}

function crowns(b: Block, start: number, left: number, back: number, base: number, at: number) {
  const { trees, forms } = b, end = Math.min(trees.length, start + 192);
  for (let k = start, m = start / 6 * 4; k < end && at + 4 <= records.length; k += 6, m += 4) {
    const u = trees[k] - left, v = trees[k + 2] - back;
    if (u < -reach || v < -reach || u > WIDTH + reach || v > WIDTH + reach) continue;
    const shape = FORM[trees[k + 4]], h = forms ? forms[m + 1] : shape[0] * trees[k + 3], r = forms ? forms[m + 2] : shape[1] * trees[k + 3];
    if (h < 3) continue;
    // Ten bits for height, nine for radius and thirteen for ground level.
    const id = at / 4 + 1, radius = Math.min(511, Math.round(r * 16));
    keys[id - 1] = Math.min(255, Math.max(1, Math.ceil((trees[k + 1] + h * 1.16 - base) / 2)));
    records[at] = coord(u, 128); records[at + 1] = coord(v, 128);
    records[at + 2] = Math.min(8191, Math.max(0, Math.round((trees[k + 1] - base) * 8))) | (radius << 13);
    records[at + 3] = Math.min(1023, Math.round(h * 10)) * 64 + (radius >> 3);
    for (let j = lo(v); j <= hi(v); j++) for (let i = lo(u); i <= hi(u); i++) {
      const d = ((i + .5) * STEP - u) ** 2 + ((j + .5) * STEP - v) ** 2, o = (j * SIDE + i) * 4 + 3;
      if (d > reach * reach || d >= distances[o]) continue;
      distances[o] = d; data[o] = id;
    }
    at += 4;
  }
  return at;
}

const words = new Uint32Array(records.buffer);
function copy(start: number) {
  const { head, out } = next;
  // Copy each texel in two words. Layers 0..3 hold lines and crowns, 4..6 floors, 7..9 paint.
  const end = Math.min(start + 1024, data.length);
  for (let i = start; i < end; i++) {
    const id = data[i], slot = i & 3;
    head[i] = id ? keys[id - 1] : 0;
    if (!id) continue;
    const o = (id - 1) * 2, to = ((i - slot) >> 1) + slot * CELLS * 2;
    out[to] = words[o]; out[to + 1] = words[o + 1];
    if (slot === 3) continue;
    out[to + CELLS * 8] = words[o + 2]; out[to + CELLS * 8 + 1] = words[o + 3];
    out[to + CELLS * 14] = words[o + 4]; out[to + CELLS * 14 + 1] = words[o + 5];
  }
}

const BROAD = /* glsl */ `
vec4 lxAcross(vec3 p, vec3 n, vec3 r);
// Sky alpha tells how much sun gets through the clouds.
vec3 openSky(vec3 r) {
  vec4 sky = textureLod(uLxSky, lxDomeAt(r), .6);
  return sky.rgb + uSunColour * sky.a * pow(max(dot(r, uSun), 0.), 1800.) * 18.;
}
// In the distance keep the broad light and roof angle from the lighting grid.
vec3 broad(vec3 p, vec3 r, float slope, float dist, vec3 sky) {
  vec3 n = r + (cameraPosition - p) / max(dist, .001);
  vec4 far_ = lxAcross(p, n / max(length(n), .001), r);
  vec3 town = mix(uLow * .105, far_.rgb, smoothstep(-.12, .02, slope));
  return mix(town, sky, smoothstep(far_.w - .06, far_.w + .06, slope));
}
`;

const PLAIN = /* glsl */ `${BROAD}
vec3 mirrored(vec3 r, float up, float dull) {
  vec3 p = cameraPosition + (vec4(-vViewPosition, 0.) * viewMatrix).xyz;
  return broad(p, r, r.y / max(length(r.xz), .001), length(vViewPosition), openSky(r));
}
`;

export const MIRROR = little ? PLAIN : /* glsl */ `${BROAD}
uniform highp usampler2D uGlass, uGlassHeads;
uniform vec4 uGlassBox;
float lxShaded(vec2 p);
uvec4 mirrorAt(ivec2 cell, int slot) { return texelFetch(uGlass, cell + ivec2(0, slot * ${SIDE}), 0); }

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

// dull: small panes lose their picture this many times sooner than shop windows and towers.
vec3 mirrored(vec3 r, float up, float dull) {
  vec3 p = cameraPosition + (vec4(-vViewPosition, 0.) * viewMatrix).xyz;
  float flat_ = max(length(r.xz), .001), slope = r.y / flat_, dist = length(vViewPosition);
  vec2 d = r.xz / flat_, start = p.xz - uGlassBox.xy;
  // From farther away the search is shorter: nobody can make out there what is missing.
  const float most = ${(STEPS * STRIDE).toFixed(2)}, stride = ${STRIDE};
  float reach = most * mix(1., .625, smoothstep(18., 45., dist)), local = uGlassBox.w * (1. - smoothstep(most * .47, most * .8, dist * dull)), best = reach, tree = reach, airy = 2.6, high = 0.;
  vec2 normal_ = vec2(0.), grid = vec2(0.); vec3 leaf = vec3(0.); ivec3 face = ivec3(-1); float bays = 0.;
  if (local > 0.) {
    // Allow a half sector of rounding on both the ray and the wall normal.
    int sector = int(floor(atan(r.z, r.x) * (16. / PI) + .5));
    float baseY = p.y - uGlassBox.z, rise = slope * stride, low = baseY + min(0., rise);
    vec2 across = vec2(d.y, -d.x);
    for (int i = 0; i < ${STEPS}; i++, low += rise) {
      if (best <= stride * float(i)) break; // also at the end of the search
      float t = stride * (.5 + float(i));
      vec2 at = (start + t * d) / ${STEP}.;
      if (any(lessThan(at, vec2(0.))) || any(greaterThanEqual(at, vec2(${SIDE}.)))) break;
      ivec2 cell = ivec2(at);
      ivec4 info = ivec4(texelFetch(uGlassHeads, cell, 0));
      ivec3 turn = (info.xyz - sector - 8) & 31;
      ivec3 bands = (info.xyz >> 5) * ivec3(lessThanEqual(turn, ivec3(16)));
      int limit = clamp(int(ceil((low - 128.) * .125)), 1, 6);
      if (info.w > 0 && (info.w == 255 || float(info.w) * 2. >= low) && (airy > .53 || tree > t - stride)) {
        uvec4 crown = mirrorAt(cell, 3); vec2 delta = vec2(crown.xy) / 128. - 64. - start;
        float along = dot(delta, d), h = float(crown.w >> 6) * .1;
        float radius = float(((crown.w & 63u) << 3) | (crown.z >> 13)) / 16.;
        vec2 q = vec2(dot(delta, across) / max(radius, .3), (baseY + slope * along - float(crown.z & 8191u) / 8.) / h);
        // Of two trees in a line the denser one counts here, or the nearer one if both are dense. The air beside a crown hides nothing.
        vec2 c = (q - vec2(0., .65)) * vec2(1., 2.65);
        float thin = (abs(q.x) < .075 && q.y < .65 && q.y > -.6 ? .53 : max(dot(c, c), .53)) + .79 * smoothstep(reach * .45, reach, along);
        if (along > .6 && along < best && (thin < airy || (thin == airy && along < tree))) { leaf = vec3(q, float(crown.x) / 128. - 64. + uGlassBox.x); tree = along; airy = thin; }
      }
      if (all(lessThan(bands, ivec3(limit)))) continue;
      for (int j = 0; j < 3; j++) {
        if (bands[j] < limit) continue;
        vec4 line = (vec4(mirrorAt(cell, j)) - 32768.) * (bands[j] == 7 ? 1. / 8. : 1. / 128.) + 192.;
        vec2 n = vec2(line.w - line.y, line.x - line.z), delta = line.xy - start;
        // Test both intervals before dividing. The determinant is negative on the front.
        float det = dot(d, n), tWall = dot(delta, n), along = dot(delta, across);
        if (det >= -.001 || tWall > 1.2 * det || tWall <= best * det || along > 0. || along < det) continue;
        vec4 floors = vec4(mirrorAt(cell, j + 4));
        vec2 meet = vec2(tWall, along) / det; float y = baseY + slope * meet.x;
        if (y > floors.y / 64. || y < floors.w / 64. - .6) continue;
        best = meet.x; face = ivec3(cell, j); normal_ = n; high = y - floors.w / 64.;
        bays = floor(floors.z / 256.);
        grid = vec2(meet.y, (y * 64. - floors.x) * mod(floors.z, 256.) / max(1., floors.y - floors.x));
      }
    }
  }
  float covered = 1. - smoothstep(reach * .76, reach, best);
  vec3 colour = vec3(0.), distant = vec3(0.);
  if (covered < 1. || local < 1.) {
    vec3 sky = openSky(r), road = uLow * .105, haze = mix(road, uLow * .42, smoothstep(-.14, .02, slope));
    colour = mix(haze, sky, smoothstep(-.01, .09, slope + smoothstep(8., 45., up) * .06));
    if (local < 1.) distant = broad(p, r, slope, dist, sky);
  }
  if (face.z >= 0) {
    vec3 hit = p + r * (best / flat_);
    uvec4 paint = mirrorAt(face.xy, face.z + 7);
    vec4 coat = vec4(float(paint.x + ((paint.y & 255u) << 16)), float((paint.y >> 8) & 31u), uintBitsToFloat(paint.z | (paint.w << 16)), bays + float(paint.y >> 13) * 256.);
    vec3 house = opposite(hit, normalize(normal_), grid, coat, high, .025 + .00065 * (dist + best));
    colour = mix(colour, house, covered);
  }
  if (tree < best) {
    vec2 q = (leaf.xy - vec2(0., .65)) * vec2(1., 2.65);
    float tufts = vnoise(q * 4. + leaf.z) * .6 + vnoise(q * 17. + leaf.z) * .4;
    float shade = 1. - smoothstep(.53, 1.32, dot(q, q) + .85 * (tufts - .5));
    float trunk = (1. - smoothstep(.025, .075, abs(q.x))) * step(leaf.y, .65);
    // On a hill the wall behind is drawn down to its lowest corner. Let the trunk go on to where the street begins in the picture.
    if (leaf.y < 0.) trunk *= step(-.6, leaf.y) * mix(smoothstep(-.02, 0., slope), smoothstep(-.2, 0., high), covered);
    vec3 green = mix(vec3(.075, .12, .047), vec3(.32, .12, .025), uFall * smoothstep(.6, .95, fract(leaf.z))) * (uLow + uSunColour * .6) * (.38 + tufts);
    colour = mix(colour, green, max(trunk, shade * .85) * (1. - smoothstep(reach * .45, reach, tree)));
  }
  return mix(distant, colour, local);
}
`;
