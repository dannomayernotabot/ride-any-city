import * as THREE from 'three';
import { CONCRETE as POURED, FENCE } from './concrete';
import { PLOTS } from './cover';
import { MIRRORS } from './film/mirror';
import { BEAMS, LIT, POINTS } from './light';
import { patch, world } from './materials';
import { soils } from './textures';

// What lies under the wheels: asphalt, concrete, stone, lawn, earth, gravel, beach. Colours are honest linear ones, so that any light falls on them as it does outside:
// dry asphalt reflects about 0.12 of it, wet 0.05, concrete 0.35 to 0.45, grass about 0.1 in green.

/** Scans with their heights, see tools/pack-ground.mjs. The numbers are the order of SOILS in textures.ts. */
const SOIL = /* glsl */ `
#define TARMAC 0
#define CONCRETE 1
#define PAVERS 2
#define TURF 3
#define EARTH 4
#define LEAVES 5
#define SHINGLE_ 6
#define LITTER 7
#define CHIPS 8
uniform sampler2DArray uSoilC, uSoilN; uniform vec3 uSoilMean[9]; uniform float uFine, uBlades, uBaseWet;
/** How many metres a scan is wide. */
const float SPAN[9] = float[9](2., 3., 2., 1.4, 2.35, 2.14, 2.17, 2.3, 2.1);
struct Soil { vec3 rel; vec2 n; float r; float h; };
// What every function here needs to know about the point: the way to the eye, straight up from the ground, how far at moves to the next pixel, the distance. sShade: how much sun small bumps leave.
// gLean: how far whatever stands upright here leans the light towards the sun.
// gTurn: cosine and sine of the angle by which m is turned against the world.
vec3 gEye, gUp; vec2 gX, gY, gTurn = vec2(1., 0.); float gFar, sShade = 1., gLean = 0.;
vec2 along_(vec2 v) { return vec2(v.x * gTurn.x - v.y * gTurn.y, v.x * gTurn.y + v.y * gTurn.x); }
vec2 spin(vec2 p, float a) { float s = sin(a), c = cos(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
/** One copy of a scan, turned and shifted by its number. */
vec3 copy_(int l, vec2 m, float i, out vec2 x, out vec2 y) {
  float a = i * 2.4; vec2 p = spin(m, a) / SPAN[l] + fract(vec2(.37, .71) * i), k = vec2(1., -1.); x = spin(gX, a) / SPAN[l] * k; y = spin(gY, a) / SPAN[l] * k; return vec3(p * k, float(l));
}
float high_(int l, vec2 m, float i) { vec2 x, y; vec3 uv = copy_(l, m, i, x, y); return textureGrad(uSoilN, uv, x, y).a; }
Soil one_(int l, vec2 m, float i) {
  vec2 x, y; vec3 uv = copy_(l, m, i, x, y); vec4 n = textureGrad(uSoilN, uv, x, y); return Soil(textureGrad(uSoilC, uv, x, y).rgb / uSoilMean[l], spin(n.xy * 2. - 1., -i * 2.4), n.z, n.a);
}
float copies_(int l, vec2 m) { return l == PAVERS ? 0. : vnoise(m * (.45 / SPAN[l]) + float(l) * 7.) * 9.; }
/** A scan that never repeats: everywhere lie two of many copies, and what stands out of one covers what lies low in the other. */
Soil soil(int l, vec2 m) {
  float k = copies_(l, m), i = floor(k), f = k - i; Soil a = one_(l, m, f > .84 ? i + 1. : i);
  if (f < .16 || f > .84) return a;
  Soil b = one_(l, m, i + 1.); f = smoothstep(.42, .58, f + (b.h - a.h) * .25); return Soil(mix(a.rel, b.rel, f), mix(a.n, b.n, f), mix(a.r, b.r, f), mix(a.h, b.h, f));
}
/** The same close to the eye, with heights deep metres apart: the line of sight is followed down to where it meets the ground, and from there towards the sun. */
Soil sunk_(int l, vec2 m, float deep) {
  float near_ = uFine * (1. - smoothstep(7., 13., gFar));
  if (near_ > 0.) {
    float k = copies_(l, m), i = floor(k + .5), up = max(dot(gEye, gUp), .1), t = 0., h = 0., t0 = 0., h0 = 1.; vec2 go = -along_((gEye - gUp * dot(gEye, gUp)).xz) / up * deep * near_;
    for (int j = 0; j < 7; j++) { t = float(j) / 6.; h = high_(l, m + go * t, i); if (h >= 1. - t) break; t0 = t; h0 = h; }
    float a = 1. - t0 - h0, b = h - 1. + t; m += go * mix(t0, t, clamp(a / (a + b + 1e-4), 0., 1.));
    float rise = max(uSun.y, .06) / max(length(uSun.xz), .05), far_ = min(deep / rise, .16), dark = 0.; vec2 to = along_(normalize(uSun.xz + 1e-4)); h = high_(l, m, i);
    for (int j = 1; j < 5; j++) { float q = far_ * float(j) * .25; dark = max(dark, (high_(l, m + to * q, i) - h) * deep - q * rise); }
    sShade *= 1. - .85 * near_ * smoothstep(0., deep * .3, dark);
  }
  return soil(l, m);
}
/** A line on the ground, d metres from its middle and w wide to each side. e: half a pixel. What is thinner than that grows pale instead of flickering. */
float ink(float d, float w, float e) { return (1. - smoothstep(w - e, w + e, abs(d))) * min(1., w / e); }
/** How far a crack strays from its way after x metres. */
float stray(float x, float s) { return (vnoise(vec2(x * .23, s)) - .5) * .7 + (vnoise(vec2(x * 1.3, s + 9.)) - .5) * .16 + (vnoise(vec2(x * 6., s + 5.)) - .5) * .035; }
/** How level the ground is: 1 where water stands, 0 where it runs off. gPool: how much of a mirror the place is. gStream: how much water covers the kerbside. */
float gWet, gLevel = 1., gPool = 0., gStream = 0., gReflection = 1.;
/** Rain an hour ago. hold: how well the place keeps water, 0 to 1. x: a damp film, y: water that stands. */
vec2 rain(float wet, float hold) {
  if (gWet < .01) return vec2(0.);
  float l = hold * .55 + wet, dry = 1. - gWet * 1.35, deep = .93 - gWet * .5;
  float off = smoothstep(18., 80., gFar); // far away a pool is a thin bright line at most, and its edge is lost
  return vec2(smoothstep(dry - .13, dry + .13, l), smoothstep(deep - .03, deep + .05 + .12 * off, l) * smoothstep(0., .4, gLevel) * (1. - .5 * off));
}
/** Where the street has sunk beside the kerb. */
float pool(vec2 at) { return gLevel * smoothstep(.44, .6, vnoise(at * .12 + 9.) * .8 + .2 * vnoise(at * .9)); }
/** Water darkens what soaks it up, and smooths it. */
void soak(vec2 w, float dark, inout vec3 c, inout vec2 slope, inout float rough) { c *= mix(1., dark, w.x) * mix(1., .72, w.y); slope *= 1. - .94 * w.y; rough = mix(mix(rough, .42, w.x * .85), .04, w.y); }
`;

const RUNOFF = /* glsl */ `
uniform vec2 uRunoff;
// One strand of noise at each corner. Turn about those corners, not the
// origin, so the threads stay together where the slope changes.
vec4 strands_(vec4 p) {
  vec4 f = fract(p), a = fract(floor(p) * .1031), b = fract((floor(p) + 1.) * .1031);
  a *= a + 33.33; b *= b + 33.33;
  return mix(fract(a * (a + a)), fract(b * (b + b)), f * f * (3. - 2. * f)) - .5;
}
vec3 wakes_(vec2 p, vec2 along, bool deep) {
  float bend = vnoise(p * 3.3) - .5;
  float grain = vnoise(p * 14. + bend) - .5;
  if (uFine < .5) return vec3(grain, bend, 0.);
  vec2 f = fract(p), w = smoothstep(0., 1., f);
  vec4 x = f.x - vec4(0., 1., 0., 1.), y = f.y - vec4(0., 0., 1., 1.);
  vec4 share = vec4(1. - w.x, w.x, 1. - w.x, w.x) * vec4(1. - w.yy, w.yy);
  vec4 seed = mod(dot(floor(p), vec2(47., 91.)) + vec4(0., 47., 91., 138.), 4096.);
  vec4 spacing = 22. + 16. * fract(seed * .357);
  float thread = dot(share, strands_(seed + (y * along.x - x * along.y) * spacing + 2.2 * bend + .45 * grain));
  float crest = dot(share, strands_(-seed + (x * along.x + y * along.y) * 14. + grain));
  float broken = deep ? vnoise(p * 78.) - .5 : 0.;
  return vec3(thread + .23 * broken, .35 * grain + .42 * bend + .29 * smoothstep(.27, .48, crest + .23 * grain) + .17 * broken,
              deep ? smoothstep(.42, .73, thread + .7 * broken) : 0.);
}
void runoff_(vec2 at, float kind, float sub, bool stoneRoad, bool rill, bool channel, float big, inout vec2 water, inout vec3 c, inout vec2 slope, inout float rough) {
  bool gutter = kind == 0. && (sub == 2. || channel || rill), street = kind == 0. && sub > 0. && sub != 7. || stoneRoad;
  float half_ = vTint.g * 255. / 8., edge = gutter ? vGrid.y : half_ - abs(vGrid.y);
  if (rill) {
    float end_ = dot(vTint.rg, vec2(256., 1.)) * (255. / 64.);
    edge = length(vec2(max(abs(vGrid.x) - end_, 0.), vGrid.y));
  }
  vec2 step_ = vec2(dFdx(edge), dFdy(edge));
  vec3 dx = dFdx(vSpot), dy = dFdy(vSpot);
  if (gFar >= 48. || gUp.y < .5 || !(kind < 1.5 || kind == 13. || kind == 14.)) return;
  float near_ = 1. - smoothstep(9., mix(22., 48., uFine), gFar), film = (1. - gLevel) * uRunoff.x * near_;
  float reach = uRunoff.y * near_ * float(gutter);
  if (film + reach < .001) return;
  vec2 down = gUp.xz / max(.1, gUp.y), way = down / max(length(down), .001);
  float grade = 0., still = 0., width = 0., stream = 0.;
  vec2 along = vec2(0.);
  if (street) {
    // Follow a line at constant distance from the kerb, including its actual rise.
    vec3 tangent = dx * step_.y - dy * step_.x;
    along = tangent.xz / max(length(tangent.xz), 1e-8);
    vec2 across = vec2(along.y, -along.x) * sign(dx.x * dy.z - dx.z * dy.x);
    way = normalize(way + .34 * across * (gutter ? 1. : smoothstep(0., .8, half_ - edge)) + 1e-6);
    if (reach > 0.) {
      // The kerb steers the water, but turning across a hill doesn't make it level.
      grade = length(down);
      still = gLevel;
      float fall = dot(down, along);
      along = mix(way, along * sign(fall), smoothstep(0., .04, abs(fall)) * float(fall * tangent.y < 0.));
      float spread = .24 + .72 * vTint.b + .27 * still - .06 * smoothstep(.04, .32, grade);
      width = .04 + uRunoff.y * (min(spread, .76 + .3 * still) + .2 * (vnoise(at * 1.7) - .5) + .07 * (vnoise(at * 6.) - .5));
      if (channel) {
        // Away from the kerb both banks wander. Flare over the corner streams.
        float end_ = min(vGrid.x, 1. - vGrid.x), corner = 1. - smoothstep(.03, .23, end_);
        float centre = .69 - .18 * corner + .32 * (vnoise(at * .53 + 8.) - .5) + .09 * (vnoise(at * 2.4) - .5);
        float wide = mix(.67, 1.33, smoothstep(.15, .85, vnoise(at * .72 + 21.)));
        width *= .5 * mix(wide, 1.45, corner);
        reach *= smoothstep(0., .09, end_) * smoothstep(0., .22, min(edge, 1.4 - edge));
        edge = abs(edge - centre);
      }
      stream = 1. - smoothstep(width, width + .17, edge);
    }
  }
  if (film + stream * reach < .001) return;
  float detail = (1. - still * stream) * (1. - smoothstep(.012, channel ? .075 : .043, max(length(dx), length(dy))));
  vec3 wave = vec3(0.); vec2 axis = way;
  if (detail > .001) {
    float speed = min(1.05, .12 + 2.7 * length(down));
    float rush = (1. - still) * (.28 + 1.1 * min(grade * 3., 1.)) * (.72 + .66 * vTint.b) * (.55 + .45 * uRunoff.y);
    vec2 velocity = mix(way * speed, along * rush, stream);
    // Pick a new patch only while the other hides it. Keep the same ripple
    // strength in the overlap, where two unrelated patterns tend to cancel.
    vec2 clock = uTime * .8 + .24 * big + vec2(0., .5), phase = fract(clock) - .5;
    vec2 seed = fract(floor(clock) * vec2(.3727, .618) + vec2(.13, .79)) * 113.;
    float blend = smoothstep(0., .5, abs(phase.x));
    vec2 travel = velocity / .8; axis = normalize(velocity + 1e-6);
    wave = detail * mix(wakes_(at + seed.x - travel * phase.x, axis, stream > 0.), wakes_(at + seed.y - travel * phase.y, axis, stream > 0.), blend);
    wave.xy *= inversesqrt(blend * blend + (1. - blend) * (1. - blend));
  }
  float e = .09 + .6 * length(step_), rim = edge - width + .065 * wave.y;
  vec2 tilt = wave.x * vec2(-axis.y, axis.x) + .62 * wave.y * axis;
  if (channel) {
    // Only a thin mirror. Leave the paving and its paint to the road underneath.
    gStream = .8 * reach * (1. - smoothstep(-.18 - e, .14 + e, rim));
    float glint = smoothstep(-.06, .23, wave.y - dot(tilt, gEye.xz));
    c += normalize(uLow + 1e-5) * (.022 + .085 * glint);
    slope = .27 * tilt;
    rough = .13;
    return;
  }
  // Leave the grain under a moving sheet. Its long ripples catch the sky at a low angle.
  float depth = .72 * vnoise(at * .64 + 13.) + .28 * big + .28 * wave.x;
  float sheet = film * smoothstep(.12, .52, depth) * (kind == 1. ? .7 : 1.);
  float margin = reach * (1. - smoothstep(-e, .13 + e, rim));
  float cover_ = max(sheet, .86 * margin);
  float grazing = 1. - smoothstep(.05, .7, dot(gEye, gUp));
  slope = mix(slope, .42 * slope + .32 * tilt, cover_);
  rough = mix(rough, .32 + .1 * smoothstep(.04, .32, length(down)) + .1 * wave.x - .07 * grazing, cover_);
  c *= 1. - .18 * cover_;
  c += uLow * (.035 * grazing * sheet * smoothstep(-.28, .35, wave.x));
  gStream = reach * (1. - smoothstep(-e, e, rim));
  if (gStream > 0.) {
    water = max(water, vec2(gStream, still * gStream));
    slope = mix(slope, .36 * tilt, gStream);
    rough = mix(rough, mix(.17, .04, still), gStream);
    // A rill lies over the paving. Let the real joints show through it, as in a crossing.
    float deep = 1. - smoothstep(0., width + e, edge);
    float veil = (.42 + .34 * deep) * (1. - .16 * smoothstep(.45, .95, dot(gEye, gUp)));
    if (rill) gStream *= veil;
    else c = mix(c, vec3(.016, .019, .021), gStream * veil);
    float froth = smoothstep(.06, .22, grade) * (1. - .8 * smoothstep(.02, .18, edge));
    float glint = smoothstep(.05, .38, wave.y - dot(tilt, gEye.xz));
    c += (rill ? 1. : gStream) * (uLow * (.035 * grazing + .28 * glint) + vec3(.81, .9, 1.) * .4 * wave.z * froth);
  }
}
`;

/** Fallen leaves, blown together in heaps. */
const LEAVES = /* glsl */ `
float heaps(vec2 at) { return smoothstep(.5, .85, vnoise(at * .31 + 3.) * .65 + vnoise(at * 1.9 + 8.) * .35); }
/** Leaves cut out of a scan, each with a number: many says which part of them lies here. Two sizes, the larger ones maple. rgb and how surely there is one; dark: their shadow beside them. */
vec4 strewn(vec2 at, float many, out vec2 n, out float dark) {
  vec4 o = vec4(0.); n = vec2(0.); dark = 1.; many = min(many, 1.); if (many < .004) return o;
  float far_ = smoothstep(9., 26., gFar); vec2 k = vec2(1., -1.), sun = normalize(uSun.xz + 1e-4) * .016;
  for (int q = 0; q < 2; q++) {
    float size = SPAN[LEAVES] * (q == 0 ? 1.15 : 2.3), a = q == 0 ? .5 : 2.1; vec2 p = spin(at, a) / size + float(q) * .37, x = spin(gX, a) / size * k, y = spin(gY, a) / size * k; float own = h21(floor(p) + float(q) * 31.);
    vec4 N = textureGrad(uSoilN, vec3(p * k, float(LEAVES)), x, y); float on = smoothstep(.08, .2, N.a) * (1. - smoothstep(many - .012, many + .012, fract(N.b + own))); on = mix(on, .17 * many, far_);
    if (far_ < .9) { vec4 S = textureGrad(uSoilN, vec3((p + spin(sun, a) / size) * k, float(LEAVES)), x, y); dark *= 1. - .6 * (1. - far_) * smoothstep(.1, .3, S.a) * (1. - smoothstep(many - .012, many + .012, fract(S.b + own))); }
    if (on < .01) continue;
    vec3 c = mix(textureGrad(uSoilC, vec3(p * k, float(LEAVES)), x, y).rgb, uSoilMean[LEAVES], far_ * .7); c *= mix(vec3(.62, .6, .5), vec3(.85, .7, .5), own) * (.55 + .6 * N.a);
    o = vec4(mix(o.rgb, c, on), max(o.a, on)); n = mix(n, spin(N.xy * 2. - 1., -a), on);
  }
  return o;
}`;
/** What the lawn and the blades on it must agree about. */
export const GRASSY = /* glsl */ `
uniform sampler2DArray uPlots; uniform vec4 uPlot[${PLOTS}];
/** How surely the ground is paved here and how light it is, from the aerial photo. x is -1 where nothing is known. z is above 0 where there is no photo: then x is a guess, and y says whether the quarter is an old one. */
vec3 photo_(vec2 at, float layer, vec2 dx, vec2 dy) {
  if (layer < .5) return vec3(-1.);
  int i = int(layer - .5); vec2 u = (at - uPlot[i].xy) * uPlot[i].z; if (any(lessThan(u, vec2(-1e-3))) || any(greaterThan(u, vec2(1.001)))) return vec3(-1.);
  return vec3(textureGrad(uPlots, vec3(u, float(i)), dx * uPlot[i].z, dy * uPlot[i].z).rg, uPlot[i].w);
}
/** The green of a photo, that knows no colours but only how dry the place is. */
vec3 photoGreen(float dry) { return mix(vec3(.115, .2, .05), vec3(.235, .215, .1), dry); }
/** Nobody mows a meadow: dry stands beside green hollows, seen from far away too. */
vec3 meadow_(vec2 at, vec3 g) { float low = smoothstep(.42, .7, vnoise(at * .045 + 20.) * .7 + vnoise(at * .4) * .3); return mix(g, g * vec3(.55, .78, .5), low) * (.42 + .62 * vnoise(at * .13 + 3.) + .46 * vnoise(at * vec2(1.1, .6))); }
/** How tall the grass grows. sub 1: a meadow, 2: a playing field. */
float tall_(vec2 at, float sub) { float a = vnoise(at * .23 + 71.), b = vnoise(at * 1.1 + 5.); return sub > 1.5 ? .032 : sub > .5 ? .2 + .4 * a + .12 * b : .042 + .05 * a * a + .035 * smoothstep(.6, .9, b); }
/** The colour of the grass. No lawn is one green: clover, moss where it is damp, yellow where it is thin. worn: bare earth, moss. */
vec3 green_(vec2 at, vec3 c, float dry, out vec2 worn) {
  float a = fbm(at * .5), wide = vnoise(at * .055 + 9.), b = vnoise(at * .21 + 5.), t = vnoise(at * 1.3 + 17.); vec3 g = c * .5;
  g = mix(g, g * vec3(1.3, 1.06, .62), smoothstep(.5, .9, wide + dry * .6) * .55); g = mix(g, g * vec3(.72, .92, .95), smoothstep(.5, .66, b * .7 + t * .3));
  worn = vec2(smoothstep(.77, .92, vnoise(at * .16 + 31.) * .72 + t * .28 + dry * .1), smoothstep(.56, .72, vnoise(at * .17 + 51.) * .7 + t * .3) * (1. - dry));
  return mix(g, vec3(.085, .105, .018), .6 * worn.y) * (.6 + .62 * a + .2 * wide);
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
/** Street bricks, u along the street and v across it: a row of broad ones, a row of narrow ones, each shifted by half a brick. x: how much of it is joint, yz: which way it leans, w: the brick's own number. Four looks for each pixel, as above. */
vec4 courses_(vec2 p, vec2 dx, vec2 dy) {
  const float BROAD = .115, NARROW = .079, LONG = .226; vec4 sum = vec4(0.);
  vec2 far_ = dot(dx, dx) > dot(dy, dy) ? dx : dy, thin = dot(dx, dx) > dot(dy, dy) ? dy : dx, wide = abs(far_) * .3 + abs(thin), seen = 1. - smoothstep(vec2(.22), vec2(.75), wide / vec2(.097, LONG)); float all_ = min(seen.x, seen.y);
  for (int k = 0; k < 4; k++) {
    vec2 q = p + far_ * (float(k) - 1.5) * .25; float two = floor(q.x / (BROAD + NARROW)), x = q.x - two * (BROAD + NARROW), odd = step(BROAD, x), w = mix(BROAD, NARROW, odd), row = two * 2. + odd; x -= odd * BROAD;
    float y = q.y / LONG + .5 * odd + .12 * h21(vec2(row, 3.)), i = floor(y), f = y - i; vec2 e = vec2(min(x, w - x), min(f, 1. - f) * LONG) + .004 * (vec2(h21(vec2(row, i)), h21(vec2(i, row))) - .5), gap = 1. - smoothstep(vec2(.0035), vec2(.0095) + wide * .5, e);
    sum += vec4(max(gap.x * seen.x, gap.y * seen.y), sign(x - w * .5) * smoothstep(.2, .5, abs(x / w - .5)) * seen.x, sign(f - .5) * smoothstep(.4, .5, abs(f - .5)) * seen.y, mix(.5, h21(vec2(row, i) + 11.), all_));
  }
  sum *= .25; sum.x += .13 * (1. - all_); return sum;
}
/** Setts across the street, or in arcs as on old squares; and bricks where the colour is that of bricks. */
vec3 setts_(vec2 p, bool arcs, vec3 c, vec2 dx, vec2 dy) {
  bool brick = c.r > c.g * 1.5; vec2 size = brick ? vec2(.21, .1) : vec2(.19, .145);
  if (arcs && !brick) { float x = (fract(p.x / 1.36) - .5) * 1.36, up = .9 * (1. - sqrt(max(.05, 1. - x * x))); p = vec2(x + floor(p.x / 1.36) * 7.7, p.y - up * 1.25); size = vec2(.1); }
  else { p = p.yx; dx = dx.yx; dy = dy.yx; }
  return rows_(p, size, .5, dx, dy);
}`;

/** The surfaces themselves. Each fills in colour, slope and roughness; hold is how well it keeps water. */
const KINDS = /* glsl */ `
struct Look { vec3 c; vec2 n; float r; float hold; };
Soil plain_() { return Soil(vec3(1.), vec2(0.), .85, .5); }
/** Asphalt. live: 1 on the lanes, 0 at the kerb and wherever nobody drives. g: along the street and across it from its middle, wide: half its width. pp: half a pixel in g. */
Look tarmac(vec2 at, vec2 g, float wide, float live, vec2 pp, bool close_) {
  Soil s = plain_(); if (close_) s = sunk_(TARMAC, at, .005);
  float large = fbm(at * .045), mid = vnoise(at * .31 + 5.), small_ = vnoise(at * 1.7 + 2.); Look o; o.hold = .22 + .3 * (1. - s.h);
  o.c = vec3(.124, .119, .111) * mix(vec3(1.), s.rel, .95) * (.7 + .46 * large + .16 * mid + .06 * small_); o.n = s.n * .85; o.r = .8 - .1 * s.h;
  if (gLevel > 0. && gWet > .01) o.hold += .62 * gLevel * smoothstep(.6, .74, vnoise(at * .17 + 60.) * .85 + .15 * vnoise(at * 1.1 + 4.)); // and wherever it has sunk
  if (live > .001) {
    float lanes = max(1., floor(wide * 2. / 3.3 + .4)), one = wide * 2. / lanes, lane = floor((g.y + wide) / one), y = (fract((g.y + wide) / one) - .5) * one, own = h21(vec2(lane, 3.));
    // Tyres polish two tracks and leave rubber beside them; what drips from engines darkens the middle.
    float track = exp(-pow(abs((abs(y) - .82) / .3), 2.)), oil = exp(-pow(abs(y / .36), 2.)) * (.5 + vnoise(vec2(g.x * .13, lane + 7.))), streak = vnoise(vec2(g.x * .05 + own * 9., g.y * 2.7)) - .5 + .5 * (vnoise(vec2(g.x * .16, g.y * 8.)) - .5);
    o.c *= 1. + live * (.1 * track - .17 * oil + .2 * streak); o.r -= live * .08 * track; o.hold -= live * (.2 * track + .05);
    // Where the street was opened for a pipe it was closed again with a patch, and its edge was sealed.
    vec2 cell = vec2(floor(g.x / 13.), lane); float h = h21(cell + 3.);
    if (h < .3) { vec2 q = vec2(g.x - (cell.x + .5 + (h * 3.3 - .5) * .4) * 13., y - (h21(cell) - .5) * .8), half_ = vec2(.8 + 3.6 * h21(cell + 9.), .5 + .7 * h21(cell + 5.)); q = abs(q + .02 * (vnoise(at * 3.) - .5)) - half_; float d = max(q.x, q.y), e = max(pp.x, pp.y) + .004, in_ = (1. - smoothstep(-e, e, d)) * live; o.c *= mix(1., h < .19 ? .74 : 1.16, in_); o.c = mix(o.c, vec3(.028), .8 * live * ink(d, .03, e)); o.r = mix(o.r, .55, live * ink(d, .03, e)); }
    // Cracks: along the seam between two lanes, across the street every so often, and here and there a long one that goes its own way. Some are sealed with tar.
    float seam = (lane + step(0., y)) * one - wide + .22, side = floor((g.y + wide) / one + .5), black = 0., tar = 0.;
    { float on = smoothstep(.44, .5, vnoise(vec2(g.x * .024, side * 3.1 + 2.))), d = g.y - seam - stray(g.x, side) * .5, sealed = step(.55, vnoise(vec2(g.x * .013, side + 40.))); black = max(black, on * (1. - sealed) * ink(d, .006 + .008 * vnoise(vec2(g.x * 3., 1.)), pp.y)); tar = max(tar, on * sealed * ink(d, .03 + .02 * vnoise(vec2(g.x * 1.4, 4.)), pp.y + .003)); }
    { float i = floor(g.x / 19.), k = h21(vec2(i, 17.)), d = g.x - (i + .25 + .5 * k) * 19. - stray(g.y, i) * 1.3; if (k < .62) { float w = ink(d, k < .3 ? .036 : .008, pp.x + .002); if (k < .3) tar = max(tar, w); else black = max(black, w * smoothstep(-.2, .5, g.y * (k > .46 ? 1. : -1.) + wide * .5)); } }
    { float i = floor(g.x / 58.), k = h21(vec2(i, 23.)), u = fract(g.x / 58.), d = g.y - (k - .5) * wide - (vnoise(vec2(g.x * .085, 61.)) - .5) * 3.4 - stray(g.x, 71.) * .8; if (k < .5) { float on = smoothstep(.02, .1, u) * (1. - smoothstep(.8, .95, u)); black = max(black, on * ink(d, .009 + .008 * vnoise(vec2(g.x * 2., 8.)), pp.y)); } }
    // Old asphalt breaks into a net.
    float worn = smoothstep(.7, .8, vnoise(at * .055 + 70.)) * live;
    if (worn > 0. && close_) { float net = textureGrad(uSoilN, vec3(spin(at, .6) / 3.7, float(TARMAC)), spin(gX, .6) / 3.7, spin(gY, .6) / 3.7).b; black = max(black, worn * .75 * (1. - smoothstep(.22, .42, net))); o.c *= 1. + .1 * worn; }
    if (gLevel > 0.) o.hold += .6 * gLevel * live * track * smoothstep(.55, .72, vnoise(vec2(g.x * .13, lane * 5. + own * 30.))); // water stands in the ruts
    o.c = mix(o.c, vec3(.012), .85 * live * black); o.hold += live * .35 * black; o.c = mix(o.c, vec3(.022, .021, .021), .9 * live * tar); o.r = mix(o.r, .5, live * tar); o.n *= 1. - .7 * live * tar;
  }
  float spill = smoothstep(.76, .83, vnoise(at * .55 + 5.)) * smoothstep(.5, .75, vnoise(at * 2.3)); o.c *= 1. - .4 * spill; o.r -= .22 * spill;
  return o;
}
/** Poured concrete in panels one metres long and wide. tone: how light. pp: half a pixel in g. */
Look concrete(vec2 at, vec2 g, vec2 one, float tone, vec2 pp, float seen, bool close_) {
  Soil s = plain_(); if (close_) s = soil(CONCRETE, at); vec2 i = floor(g / one), q = (fract(g / one) - .5) * one, d = one * .5 - abs(q); float h = h21(i + 5.), k = h21(i + 71.), j = min(d.x, d.y); Look o;
  float large = fbm(at * .13 + 8.), dirt = smoothstep(.45, .8, vnoise(at * .9 + 11.) * .6 + vnoise(at * 3.1) * .4);
  o.c = vec3(1.02, 1., .955) * tone * mix(vec3(1.), pow(s.rel, vec3(1.3)), .9) * (.78 + .34 * large) * (h > .86 ? 1.13 : .93 + .1 * h) * (1. - .2 * dirt); o.r = .84 - .08 * dirt; o.hold = .3 + .16 * k;
  // Every panel has sunk a little in its own way, and its edges were rounded off with a trowel.
  o.n = s.n * .55 + (vec2(h, k) - .5) * .035 * seen; vec2 side = d.x < d.y ? vec2(sign(q.x), 0.) : vec2(0., sign(q.y)); o.n += side * .3 * seen * (1. - smoothstep(.008, .03, j));
  if (k > .93 && close_) { float net = textureGrad(uSoilN, vec3(spin(at, k * 90.) / 3.1, float(TARMAC)), spin(gX, k * 90.) / 3.1, spin(gY, k * 90.) / 3.1).b, w = 1. - smoothstep(.16, .36, net); o.c *= 1. - .7 * w; o.hold += .3 * w; }
  // The joint: dirt, and moss where it stays damp.
  float e = d.x < d.y ? pp.x : pp.y, moss = smoothstep(.42, .66, vnoise(at * .37 + 21.)), w = .005 + .012 * moss * vnoise(at * 7.), line = ink(j, w, e + .001), rim = (1. - smoothstep(w, w + .05 + .05 * moss, j)) * seen;
  o.c *= 1. - .22 * rim; o.c = mix(o.c, mix(vec3(.05, .046, .04), vec3(.04, .062, .016), moss), .88 * line); o.hold += .07 * rim; o.c = mix(o.c, vec3(.07, .095, .03), .4 * moss * rim * smoothstep(.45, .7, vnoise(at * 9.)));
  float gum = smoothstep(.87, .9, vnoise(at * 8.) * .8 + .2 * vnoise(at * 29.)) * seen; o.c *= 1. - .35 * gum;
  return o;
}
/** Pale chips in a dark scan would lie there like confetti. */
vec3 calm(vec3 r) { float l = dot(r, vec3(.3, .59, .11)); return mix(vec3(l), r, .45) / (.55 + .45 * max(l, 1.)); }
/** Bare earth: trodden, with small stones, and leaves and roots where nobody walks. */
Look earth(vec2 at, vec3 c, float trodden, bool close_) {
  Look o; o.c = c; o.n = vec2(0.); o.r = .95; o.hold = .45; if (!close_) { o.c *= .8 + .4 * fbm(at * .3); return o; }
  Soil a = sunk_(EARTH, at, .014), b = soil(SHINGLE_, at); float k = smoothstep(.4, .6, vnoise(at * .7 + 3.) * .6 + .55 * trodden - .2 + (b.h - a.h) * .4);
  o.c *= mix(mix(vec3(1.), calm(a.rel), .85), mix(vec3(1.), b.rel, .7) * 1.12, k) * (.74 + .5 * fbm(at * .9)); o.n = mix(a.n, b.n, k) * .9; o.r = mix(a.r, b.r, k) * .3 + .68; o.hold = .4 + .3 * (1. - mix(a.h, b.h, k)); return o;
}
/** A lawn, a meadow (sub 1), a playing field (sub 2). c: the colour of the grass in this country and season. */
Look lawn(vec2 at, vec3 c, float dry, float sub, bool close_) {
  Soil s = plain_(); if (close_) s = sunk_(TURF, at, .025); vec2 worn; Look o; o.hold = .5; o.r = .92; o.n = s.n; vec3 g = green_(at, c, dry, worn); if (sub > .5) worn *= sub > 1.5 ? 0. : .12; o.n *= 1. - .4 * worn.y;
  g *= mix(vec3(1.), mix(vec3(dot(s.rel, vec3(.3, .59, .11))), s.rel, .55), .95); if (sub > .5 && sub < 1.5) g = meadow_(at, mix(g, vec3(dot(g, vec3(.3, .59, .11))) * vec3(1.75, 1.36, .56), .35 * vnoise(at * .4) + .55));
  if (worn.x > 0. && close_) { Soil e = soil(EARTH, at); float bare = smoothstep(.35, .65, worn.x + (e.h - s.h) * .5); g = mix(g, vec3(.1, .074, .048) * calm(e.rel), bare * .85); o.n = mix(o.n, e.n * .8, bare); o.hold += .25 * bare; }
  if (sub > .5 && sub < 1.5) g *= mix(vec3(1.), vec3(.93, .95, .6), smoothstep(8., 23., gFar)); // light that comes through dry blades is golden
  // Blades stand upright and catch a low sun that the ground hardly gets.
  // Between the blades it is dark. Farther off, where there are none, the ground itself has to look like them.
  float gap = sub > .5 && sub < 1.5 ? .34 + .66 * smoothstep(8., 30., gFar) : .58 + .42 * smoothstep(8., 23., gFar); o.c = g * mix(1., gap, uBlades * (1. - worn.x)); gLean += .24 * (1. - worn.x); return o;
}
/** The floor of a wood: old leaves and needles, moss, here and there earth. */
Look woodland(vec2 at, bool close_) {
  Look o; o.r = .93; o.hold = .5; float moss = smoothstep(.48, .7, vnoise(at * .34 + 13.) * .65 + vnoise(at * 1.9) * .35), a = fbm(at * .4); vec3 brown = vec3(.075, .05, .03), green = vec3(.05, .072, .016);
  if (!close_) { o.c = mix(brown, green, moss * .6) * (.7 + .6 * a); o.n = vec2(0.); return o; }
  Soil s = sunk_(LITTER, at, .03), e = soil(EARTH, at); float k = smoothstep(.4, .6, vnoise(at * .27 + 2.) + (e.h - s.h) * .4 - .12); o.c = mix(brown * s.rel, brown * .8 * calm(e.rel), k); o.n = mix(s.n, e.n, k);
  o.c = mix(o.c, green * (.5 + .8 * s.h), .8 * smoothstep(.35, .65, moss + (.5 - s.h) * .5)) * (.66 + .7 * a); return o;
}`;

// A surface is one of sixteen kinds. The four bits below say more about some of them: see STREET and its neighbours in src/worker/geom.ts.
const SURFACE = /* glsl */ `
  float sRough = .95, sMetal = 0.; vec3 sGlow = vec3(0.);
  float byte_ = floor(vTint.a * 255. + .5), kind = floor(byte_ / 16. + .5), sub = byte_ - kind * 16., dist = length(vViewPosition);
  // The tunnel roof blocks direct sun even where the shadow map leaks at a joint.
  bool covered = sub == 7.;
  gWet = covered ? uBaseWet : uWet;
  if (covered) sub = 0.;
  vec3 c = vTint.rgb; vec2 slope = vec2(0.); vec2 at = vSpot.xz;
  #ifndef DOUBLE_SIDED
  bool channel = kind == 0. && sub == 6., rill = kind == 0. && sub == 4.;
  if ((channel || rill) && uRunoff.y == 0.) discard;
  bool stoneRoad = kind == 13. && sub >= 2.;
  if (stoneRoad) {
    // On these roads the colour bytes carry the gutter instead of the town's usual stones.
    sub -= 2.;
    c = (sub == 1. ? vec3(127., 82., 67.) : floor(sRGBTransferOETF(vec4(uStone, 1.)).rgb * 255. + .5)) / 255.;
  }
  #endif
  c = pow(c, vec3(2.2));
  gUp = normalize(vNormal * mat3(viewMatrix)); gEye = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz); gFar = dist;
  float big = vnoise(at * .09), fine = 1. - smoothstep(12., 45., dist), upright = step(abs(gUp.y), .5); gLevel = 1. - smoothstep(.018, .06, length(gUp.xz) / max(gUp.y, .1));
  #ifndef DOUBLE_SIDED
  // Check both the triangle and the surrounding hill. Neither a small flat face
  // nor a smoothed normal at a fold is enough to hold a puddle.
  if (!covered && uRunoff.x > 0.) {
    vec3 face = cross(dFdx(vSpot), dFdy(vSpot));
    float grade = length(face.xz) / max(abs(face.y), 1e-10);
    gLevel *= 1. - uRunoff.x * smoothstep(.018, .055, grade);
  }
  #endif
  vec2 pp = fwidth(vGrid), atX = dFdx(at), atY = dFdy(at), gridX = dFdx(vGrid), gridY = dFdy(vGrid); bool close_ = dist < 170.; Skin s; s.rel = vec3(1.); s.n = vec2(0.); s.r = .85; gX = atX; gY = atY; pp = max(pp * .6, .0008);
  float litter = 0., many = .035 + .3 * heaps(at); Look o = Look(c, vec2(0.), .9, .3); vec2 water = vec2(0.);
  float wet = .55 * .32 * smoothstep(.7, .84, vnoise(at * .21 + 80.)) + vnoise(at * .13 + 40.) * .27 + vnoise(at * .83 + 3.) * .13 + vnoise(at * 4.1) * .05;
  // Only roofs, railings and retaining walls are drawn on both sides. Leave the whole street out of their shader.
  #ifndef DOUBLE_SIDED
  vec3 cv = kind > 8.5 && kind < 9.5 ? photo_(at, vGrid.y, atX, atY) : vec3(-1.);
  #ifdef SNOW
  vec2 piste = vec2(0.);
  if (cv.z > 2.5) {
    cv.z -= 3.;
    if (cv.y > .25) { piste = cv.xy; cv.xy = vec2(0.); }
    else cv.y *= 4.;
  }
  #endif
  ${POURED} if (kind > 14.5 && kind < 15.5) { // a rail in the street: worn steel with a groove beside it, sealed with tar. Far away the three are one dark line
    float k = abs(vGrid.y) - .72, near_ = 1. - smoothstep(.012, .05, pp.y * 1.6), e = .004 + pp.y * .8, steel = 1. - smoothstep(.026 - e, .026 + e, abs(k)), groove = smoothstep(-.062 - e, -.062 + e, k) * (1. - step(-.024, k));
    c = mix(vec3(.075), mix(mix(vec3(.05, .05, .049), vec3(.008), groove), vec3(.3, .3, .31) * (.8 + .4 * vnoise(vec2(vGrid.x * .7, 2.))), steel), near_); sMetal = .85 * steel * near_; sRough = mix(.85, mix(.36, .24, gWet), steel * near_);
  } else if (kind > 12.5 && kind < 15.5 && c.r > c.g * 1.5) { // bricks: laid along the street, sunken and mended here and there
    bool arcs = kind > 13.5; vec2 m = arcs ? at : vGrid; if (!arcs) { gX = gridX; gY = gridY; float k = max(dot(atX, atX), 1e-9); gTurn = normalize(vec2(dot(atX, gridX), atX.x * gridX.y - atX.y * gridX.x) / k + vec2(1e-6, 0.)); }
    if (sub > .5) { // as American towns laid them: rose and plum mixed, worn round, pale grit in the joints
      vec4 t = courses_(vGrid, gridX, gridY); Soil q = plain_(); if (close_) q = soil(CONCRETE, at * 1.7); float l = dot(q.rel, vec3(.3, .59, .11)), age = fbm(at * .23 + 6.), wear = vnoise(at * 1.3 + 2.);
      vec3 b = c * mix(mix(vec3(.5, .74, 1.02), vec3(1.16, 1.12, 1.1), smoothstep(.26, .38, t.w)), vec3(1.3, 1.02, .88), smoothstep(.84, .9, t.w)) * (.86 + .28 * fract(t.w * 7.3)); float damp_ = smoothstep(.55, .75, vnoise(at * .33 + 4.));
      c = mix(b * mix(1., l, .75), mix(vec3(.15, .135, .118), vec3(.05, .05, .032), damp_) * mix(1., l, .6), t.x * .8) * (.66 + .46 * age + .2 * wear);
      vec2 n = t.yz * .3 + q.n * .5; slope = vec2(n.x * gTurn.x + n.y * gTurn.y, n.y * gTurn.x - n.x * gTurn.y); sRough = mix(.68, .9, t.x); water = rain(wet, .3 + .4 * t.x); soak(water, .5, c, slope, sRough); litter = many * (.8 + t.x);
    } else {
    Soil q = plain_(); if (close_) q = sunk_(PAVERS, m, .016); float tone = h21(floor(m / vec2(.7, 1.1)) + 3.), low = (1. - smoothstep(.2, .45, q.h)), mended = 0.; { vec2 cell = floor(m / vec2(11., 6.5)); float h = h21(cell + 9.); if (h < .16) { vec2 w = abs(m - (cell + .5 + (vec2(h21(cell), h21(cell + 4.)) - .5) * .4) * vec2(11., 6.5)) - vec2(.7 + 2.4 * h21(cell + 2.), .5 + h21(cell + 6.)); mended = 1. - smoothstep(-.01, .01, max(w.x, w.y)); } }
    vec3 b = c * mix(vec3(1.), mix(vec3(dot(q.rel, vec3(.3, .59, .11))), q.rel, .7), .95) * (.62 + .4 * fbm(at * .3) + .22 * vnoise(at * 1.7)) * (.94 + .12 * tone); b = mix(b, vec3(.09, .085, .078) * (.7 + .6 * q.h), .5 * low); b = mix(b, vec3(.05, .07, .02), .6 * low * smoothstep(.5, .7, vnoise(at * .4 + 4.)));
    o = tarmac(at, vec2(0.), 5., 0., pp, close_ && mended > 0.); c = mix(b, o.c, mended * .9); slope = mix(vec2(q.n.x * gTurn.x + q.n.y * gTurn.y, q.n.y * gTurn.x - q.n.x * gTurn.y), o.n, mended); sRough = mix(.62 + .3 * low, o.r, mended); water = rain(wet, .3 + .5 * low); soak(water, .5, c, slope, sRough); litter = many * (1. + low); }
    gX = atX; gY = atY; gTurn = vec2(1., 0.);
  } else if (kind > 12.5 && kind < 15.5) { // setts
    bool arcs = kind > 13.5; vec3 t = setts_(arcs ? at : vGrid, arcs, c, arcs ? atX : gridX, arcs ? atY : gridY); Soil q = plain_(); if (close_) q = soil(CONCRETE, at * 1.6);
    c *= mix(vec3(1.), pow(q.rel, vec3(1.8)), .8) * t.x * (.7 + .34 * big + .26 * vnoise(at * .8)); slope = t.yz * .55 + q.n * .5; sRough = .8 - .16 * smoothstep(.9, 1.15, t.x); float joint = (1. - smoothstep(.5, .75, t.x));
    c = mix(c, vec3(.05, .07, .02), .5 * joint * smoothstep(.5, .7, vnoise(at * .4 + 4.))); water = rain(wet, .3 + .4 * joint); soak(water, .5, c, slope, sRough); litter = many * (1. + joint);
  } else
  #endif
  if (kind > 11.5 && kind < 12.5) { // quay walls: blocks of stone in courses, or poured concrete, dark and wet at the foot
    vec2 b = vec2(vGrid.x, vSpot.y); if (close_) s = skinOf(3, b, 2.4);
    if (uOld > .5) { float row = floor(b.y / .46), x = b.x + .55 * mod(row, 2.) + .3 * h21(vec2(row, 1.)), one = floor(x / 1.1); vec2 e = vec2(.5 - abs(fract(x / 1.1) - .5), .5 - abs(fract(b.y / .46) - .5)) * vec2(1.1, .46); c *= .8 + .34 * h21(vec2(one, row)); c *= 1. - .55 * fine * (1. - smoothstep(.006, .022, min(e.x, e.y))); }
    else c *= 1. - .3 * fine * (1. - smoothstep(.01, .03, (.5 - abs(fract(b.x / 6.) - .5)) * 6.));
    c *= mix(vec3(1.), s.rel, .8) * (.72 + .4 * vnoise(b * vec2(1.7, .3)) + .1 * vnoise(b * 6.)); sRough = mix(.9, .5, gWet); c *= mix(1., .7, gWet);
  } else if (kind > 9.5 && kind < 12.5) { // kerbstones: granite or poured concrete, one after the other, chipped, dark from tyres and dirt at the foot
    float one = floor(vGrid.x / 1.15), j = (.5 - abs(fract(vGrid.x / 1.15) - .5)) * 1.15; vec2 m = upright > .5 ? vec2(vGrid.x, vSpot.y) : at; Soil q = plain_(); if (close_) q = soil(CONCRETE, m * 1.4);
    c *= .8 * mix(vec3(1.), pow(q.rel, vec3(1.5)), .9) * (.76 + .3 * h21(vec2(one, 4.)) + .12 * vnoise(at * 1.3)) * (1. - .6 * fine * (1. - smoothstep(.004, .012, j)));
    if (upright > .5) c *= .42 + .58 * smoothstep(.0, .13, vGrid.y + .05 * (vnoise(vec2(vGrid.x * 1.7, 3.)) - .5)); c = mix(c, vec3(.06, .08, .025), .45 * fine * smoothstep(.55, .8, vnoise(at * 2.3) * .6 + .4 * vnoise(at * .3 + 6.)) * (upright > .5 ? 1. - smoothstep(.02, .1, vGrid.y) : .4));
    slope = q.n * .7; sRough = .82; water = rain(wet, .34) * vec2(1., 1. - upright); soak(water, .55, c, slope, sRough);
  #ifndef DOUBLE_SIDED
  } else if (channel || rill) {
    c = channel ? vec3(.077, .079, .08) : vec3(.016, .019, .021);
  } else if (kind < .5) {
    // On streets the colour carries other things: green the half width in eighths of a metre.
    bool street = sub > .5; float wide = street ? vTint.g * 255. / 8. : 5.;
    if (sub < 2.5) {
      bool gutter = sub > 1.5;
      o = tarmac(at, gutter ? vec2(0.) : vGrid, gutter ? 5. : wide, street && !gutter ? smoothstep(1.35, 2.1, wide - abs(vGrid.y)) : 0., pp, close_);
    }
    if (sub > 2.5) { // concrete panels with tar in the joints
      float lanes = max(1., floor(wide * 2. / 3.6 + .4)), one = wide * 2. / lanes; vec2 g = vec2(vGrid.x, vGrid.y + wide); o = concrete(at, g, vec2(4.6, one), .27, pp, fine, close_); vec2 d = (.5 - abs(fract(g / vec2(4.6, one)) - .5)) * vec2(4.6, one);
      float w = max(ink(d.x - .01 * stray(vGrid.y, 3.), .017 + .012 * vnoise(at * 1.1), pp.x + .002), ink(d.y - .01 * stray(vGrid.x, 5.), .017 + .012 * vnoise(at * 1.3), pp.y + .002)), y = (fract(g.y / one) - .5) * one, live = smoothstep(.6, 1.4, wide - abs(vGrid.y)); o.c = mix(o.c, vec3(.022), .85 * w); o.r = mix(o.r, .5, w); o.c *= 1. - live * (.3 * exp(-pow(abs(y / .42), 2.)) * (.4 + vnoise(vec2(vGrid.x * .13, 7.))) + .2 * (vnoise(vec2(vGrid.x * .05, vGrid.y * 2.7)) - .5)); o.hold -= .1;
    } else if (sub > 1.5) { // the gutter: vGrid.y is how far the kerb is away
      float y = vGrid.y + .03 * (vnoise(at * 2.) - .5), in_ = 1. - smoothstep(.0, .9, y);
      if (vTint.r > .5) { Look p = concrete(at, vec2(vGrid.x, y + 10.), vec2(3., 100.), .27, pp, fine, close_); float k = vTint.r > .9 ? 1. : 1. - smoothstep(-.006, .006, vGrid.y - .4); o.c = mix(o.c, p.c, k); o.n = mix(o.n, p.n, k); o.r = mix(o.r, p.r, k); if (k < 1.) o.c = mix(o.c, vec3(.02), .8 * ink(vGrid.y - .405, .009, pp.y)); }
      // Silt and leaves gather, water runs here and stands longest.
      float silt = smoothstep(.42, .75, vnoise(at * .6 + 7.) * .5 + vnoise(at * 3.7) * .2 + .5 * (1. - smoothstep(0., .34, y))); o.c = mix(o.c, vec3(.07, .057, .042) * (.6 + .8 * vnoise(at * 23.)), .75 * silt); o.r = mix(o.r, .95, silt);
      o.c *= 1. - .45 * (1. - smoothstep(0., .07, vGrid.y)); o.hold += max(.4 * in_ * in_, .8 * pool(at) * (1. - smoothstep(.7, 1.3, y + .5 * (vnoise(at * 1.3 + 7.) - .5)))); litter = many * .6 + in_ * in_ * (.2 + 1.2 * smoothstep(.35, .7, vnoise(at * .35 + 3.)));
    }
    c = o.c * (street ? 1. : clamp(c.g / .1, .8, 1.4)); slope = o.n; sRough = o.r; water = rain(wet, o.hold); soak(water, .42, c, slope, sRough); if (litter == 0.) litter = many * .5;
  } else if (kind < 1.5) { // pavement: poured concrete, or slabs
    if (uOld > .5) { if (close_) s = skinOf(2, vGrid, 2.4); c *= s.rel * (.78 + .3 * big + .12 * vnoise(at * .7)); slope = s.n * .8; sRough = clamp(s.r + .1, .5, 1.); water = rain(wet, .34); }
    else { o = concrete(at, vGrid, vec2(1.5), .37 * clamp(c.g / .38, .8, 1.15), pp, fine, close_); c = o.c; slope = o.n; sRough = o.r; water = rain(wet, o.hold); }
    soak(water, .55, c, slope, sRough); litter = many * .7;
  } else if (kind > 8.5 && (cv.z > .5 || cv.x > -.5)) { // open ground, as seen from above or guessed from the map
    bool guess = cv.z > .5;
    float soft = clamp((length(atX) + length(atY)) * .2, .02, .3), pv = smoothstep(.5 - soft, .5 + soft, cv.x + (vnoise(at * 1.7) - .5) * (guess ? .1 : .16) * fine);
    float dry = guess ? 0. : smoothstep(.45, .95, cv.y); Look g = o;
    if (pv < .99) g = lawn(at, guess ? c : photoGreen(dry), dry, 0., close_);
    if (pv > .01) {
      if (guess && cv.y > .5) { vec3 t = setts_(at, true, uStone, atX, atY); Soil q = plain_(); if (close_) q = soil(CONCRETE, at * 1.6); o = Look(uStone * mix(vec3(1.), pow(q.rel, vec3(1.8)), .8) * t.x * (.74 + .34 * big + .2 * vnoise(at * .8)), t.yz * .55 + q.n * .5, .75, .35); }
      else if (cv.z > 1.5) { if (close_) s = skinOf(2, at, 2.4); o = Look(vec3(.31, .298, .272) * s.rel * (.72 + .3 * big + .26 * fbm(at * .33)), s.n * .8, .86, .35); }
      else if (!guess && 1. - smoothstep(.62, .76, cv.y + (vnoise(at * .3) - .5) * .06) > .5) { o = tarmac(at, vec2(0.), 5., 0., pp, close_); o.c *= clamp(cv.y * 2., .75, 1.3); }
      else o = concrete(at, at, vec2(guess ? 3.2 : 4.5), guess ? .29 : .3 * clamp(cv.y * 1.25, .8, 1.3), max(fwidth(at) * .6, .0008), fine, close_);
    }
    gLean *= 1. - pv; c = mix(g.c, o.c, pv); slope = mix(g.n, o.n, pv); sRough = mix(g.r, o.r, pv); c *= 1. - .35 * fine * (1. - smoothstep(0., .5, abs(pv - .5))); water = rain(wet, mix(g.hold, o.hold, pv)); soak(water * vec2(1., .4 * smoothstep(.75, .98, pv)), mix(.8, guess ? .55 : .48, pv), c, slope, sRough); sRough = mix(.95, sRough, pv); litter = guess ? many : many * 1.2;
  } else if (kind > 8.5 && vGrid.x + (vnoise(at * .22) - .5) * .2 > .5) { // the same from far away
    c = mix(vec3(.26, .25, .235), vec3(.35, .337, .305), uOld) * (.72 + .5 * fbm(at * .5)); sRough = .92; soak(rain(wet, .3), .6, c, slope, sRough);
  #endif
  } else if (kind < 2.5 || kind > 8.5) { // grass
    o = lawn(at, c, 0., sub, close_); c = o.c; slope = o.n; sRough = o.r; water = rain(wet, o.hold); soak(vec2(water.x, 0.), .8, c, slope, sRough); sRough = .95; litter = many * (sub > .5 && sub < 1.5 ? .2 : 1.3);
  #ifndef DOUBLE_SIDED
  } else if (kind < 3.5 || kind > 7.5) { // earth, gravel, beach and what lies under trees
    if (sub > 2.5) { o = woodland(at, close_); litter = many * 1.5 + .06; }
    else if (sub > 1.5) { Soil q = plain_(); if (close_) q = sunk_(CHIPS, at, .026); o = Look(vec3(.13, .078, .046) * mix(vec3(1.), q.rel, .95) * (.6 + .6 * fbm(at * .8)), q.n, .93, .5); litter = many * 1.4; } // bark mulch
    else if (sub > .5) { // gravel and beach: small stones, sorted by size here and there
      Soil q = plain_(); if (close_) q = sunk_(SHINGLE_, at, .02); float w = vnoise(at * .5 + 6.); o = Look(c * mix(vec3(1.), q.rel, .95) * (.66 + .42 * fbm(at * .35) + .2 * w), q.n * (.6 + .6 * w), .9, .5); litter = kind > 7.5 ? 0. : many;
    } else if (kind > 7.5) { Soil q = plain_(); if (close_) q = soil(SHINGLE_, at); o = Look(c * .8 * mix(vec3(1.), q.rel, .25) * (.8 + .4 * fbm(at * 1.3)), q.n * .25, .95, .5); }
    else { o = earth(at, c, 1. - smoothstep(.2, 1.1, abs(vGrid.y)), close_); litter = many; }
    c = o.c; slope = o.n; sRough = o.r; water = rain(wet, o.hold); soak(water * vec2(1., .5), .55, c, slope, sRough);
    if (sub > 2.5) sRough = max(sRough, .75); // leaves and needles drink the rain, as a lawn does: under a lamp every wet crumb would be a white dot
  } else if (kind < 4.5) { // paint, worn off where the asphalt stands up
    Soil q = plain_(); if (close_) q = soil(TARMAC, at); float worn = smoothstep(.58, .8, vnoise(at * 5.) * .42 + vnoise(at * 1.1) * .4 + vnoise(at * 17.) * .16 + (q.h - .5) * .22), l = dot(q.rel, vec3(.3, .59, .11)); water = rain(wet, .3);
    c = mix(c * .78 * (.72 + .28 * l) * (.86 + .2 * vnoise(at * .9)), vec3(.105) * l, worn * .8); slope = q.n * .55; sRough = mix(.6, .82, worn); soak(water, mix(.72, .45, worn), c, slope, sRough);
  #endif
  } else if (kind < 5.5) { // flat roofs
    if (close_) s = skinFree(3, vGrid, 3.); c *= mix(vec3(1.), s.rel, .6) * (.78 + .36 * fbm(at * .4)); slope = s.n * .6;
  } else if (kind < 6.5) { // pitched roofs: clay, slate-grey tiles or shingles
    float red = step(c.g * 1.7, c.r), k = uOld * (1. + red);
    if (close_) s = skinOf(k > 1.5 ? 12 : k > .5 ? 11 : 14, vGrid, k > 1.5 ? 2.6 : 2.2);
    c = mix(c * grey(s.rel), c * s.rel, k > .5 ? .55 : .1) * (.82 + .32 * big); slope = s.n; sRough = mix(.86, .4, gWet); c *= mix(1., .7, gWet);
  } else if (kind == 7. && sub == 2.) { // Strip lights under cover.
    sGlow = c * (1. + 2. * uNight);
  } else if (kind == 7. && sub == 3.) { // Each board runs across the trail. Let the gaps fade into the distance.
    float board = vGrid.x / .21, width = pp.x / .21, cut = abs(fract(board) - .5);
    float joint = smoothstep(.44 - width * .5, .5, cut) * (1. - smoothstep(.07, .32, width));
    float streak = vnoise(vGrid * vec2(82., 2.) + floor(board));
    c *= .89 + .23 * h21(vec2(floor(board), 1.)) + (streak - .5) * .24 * fine - .48 * joint;
    sRough = .76; soak(water, .54, c, slope, sRough);
  } else { // plain: kerbs, concrete, bridges
    if (sub > .5 && upright > .5) { // cast between rough boards, no two of which left the same mark. Rain ran down over it for fifty years
      float b = vGrid.x / .17, one = h21(vec2(floor(b), 3.)), seen = 1. - smoothstep(.2, .6, pp.x / .17);
      c *= 1. + seen * ((one - .5) * .22 - .42 * smoothstep(.43, .5, abs(fract(b) - .5)) + .1 * (vnoise(vec2(b * 6., vGrid.y * .7)) - .5)); c *= 1. - .4 * smoothstep(.45, .8, vnoise(vec2(vGrid.x * 1.3, vGrid.y * .12)));
    }
    Soil q = plain_(); if (close_) q = soil(CONCRETE, upright > .5 ? vec2(vGrid.x, vSpot.y) : at); c *= mix(vec3(1.), pow(q.rel, vec3(1.3)), .85) * (.78 + .24 * vnoise(at * .5) + .12 * vnoise(at * 2.7)); slope = q.n * .7; sRough = .86; soak(rain(wet, .3) * vec2(1., 1. - upright), .6, c, slope, sRough);
  }
  #ifndef DOUBLE_SIDED
  if (!covered && uRunoff.x + uRunoff.y > 0.) runoff_(at, kind, sub, stoneRoad, rill, channel, big, water, c, slope, sRough);
  if ((channel || rill) && gStream <= sift_()) discard;
  if (!covered && kind == 0. && gLevel > 0. && water.y > .3 && uRain > .01) { vec2 d = fract(at * 3.) - .5; float q = h21(floor(at * 3.)), t = fract(uTime * 1.3 + q * 7.), ring = length(d) - t * .45; slope += normalize(d + 1e-3) * sin(ring * 70.) * exp(-ring * ring * 900.) * (1. - t) * .5 * fine * uRain; }
  #endif
  // Where the land is too steep for soil the rock shows: layer upon layer, with dark streaks where the rain runs down. In town people hold it with walls of stone, and plant what is left between them.
  float flat_ = abs(normalize(vNormal * mat3(viewMatrix)).y), soil = float(kind > 8.5 && kind < 9.5 || kind > 1.5 && kind < 3.5), wild = kind > 15.5 ? 1. : soil * (1. - smoothstep(.7, .83, flat_ + (vnoise(at * .06) - .5) * .12)), town_ = kind > 8.5 && kind < 9.5 ? smoothstep(.35, .6, vGrid.x) * (1. - smoothstep(.92, .95, flat_)) : 0.;
  if (wild + town_ > .01) {
    vec3 n = normalize(vNormal * mat3(viewMatrix)); vec2 out_ = normalize(n.xz + 1e-4);
    if (wild > .01) {
      // Fade between projections of the rock itself. Blending the coordinates would stretch it around bends.
      gLean *= 1. - wild; float top = smoothstep(.65, .94, flat_), side = smoothstep(-.45, .45, abs(n.x) - abs(n.z)); vec3 rock = vec3(0.); vec2 tilt = vec2(0.);
      for (int j = 0; j < 3; j++) {
        float weight = j == 0 ? top : (1. - top) * (j == 1 ? side : 1. - side); if (weight < .001) continue;
        vec2 b = j == 0 ? at : vec2(j == 1 ? at.y : at.x, vSpot.y); Skin q; q.rel = vec3(1.); q.n = vec2(0.); if (close_) q = skinOf(3, b, 5.);
        float layer = vnoise(vec2(b.x * .012, b.y * .16 + vnoise(b * .02) * 2.)), thin = vnoise(vec2(b.x * .05, b.y * .9)), wetted = smoothstep(.5, .85, vnoise(vec2(b.x * .4, b.y * .02)) * .65 + vnoise(vec2(b.x * 1.3, b.y * .05 + 7.)) * .35), moss = smoothstep(.55, .75, vnoise(at * .11 + 50.)) * smoothstep(.6, .8, flat_);
        vec3 r = mix(vec3(.2, .175, .15), vec3(.4, .355, .3), layer * .7 + .3 * fbm(b * .13)) * (.8 + .35 * thin) * mix(vec3(1.), q.rel, .7) * (1. - .5 * wetted * (1. - smoothstep(.7, .95, flat_)));
        rock += weight * mix(r, vec3(.1, .13, .045), moss * .8); tilt += weight * (q.n * .8 + (j == 0 ? vec2(0.) : out_ * (thin - .45) * 1.1));
      }
      c = mix(c, rock, wild); slope = mix(slope, tilt, wild); sRough = mix(sRough, .9, wild);
    }
    if (town_ > .01) {
      vec2 b = vec2(abs(n.x) > abs(n.z) ? at.y : at.x, vSpot.y); Skin q; q.rel = vec3(1.); q.n = vec2(0.); if (close_) q = skinOf(3, b, 5.);
      float up = (b.y + vnoise(at * .02) * 5.) / 3.4, i = floor(up), f = fract(up), high = mix(.5, .88, (1. - smoothstep(.6, .92, flat_))), e = fwidth(up), wall_ = smoothstep(0., .02 + e, f) * (1. - smoothstep(high - e, high + .01, f)), seen = 1. - smoothstep(.25, .7, e);
      float row = floor(f * 9.), x = b.x / .8 + .5 * mod(row, 2.) + h21(vec2(row, i)) * .4; vec2 j = vec2(.5 - abs(fract(x) - .5), .5 - abs(fract(f * 9.) - .5)) * vec2(.8, .38);
      vec3 stone = mix(vec3(.23, .215, .19), vec3(.36, .335, .3), h21(vec2(floor(x), row + i * 9.))) * mix(vec3(1.), q.rel, .7) * (1. - .5 * fine * (1. - smoothstep(.008, .03, min(j.x, j.y)))) * (.72 + .28 * smoothstep(0., .5, f)) * (1. - .3 * smoothstep(.55, .8, vnoise(vec2(b.x * .7, b.y * .1))));
      vec3 bush = mix(vec3(.045, .07, .022), vec3(.13, .19, .06), vnoise(at * 1.4) * .6 + vnoise(at * 5.) * .4); float lip = seen * smoothstep(high - .05, high - .03, f) * wall_;
      vec3 t = mix(bush, mix(stone, vec3(.4, .38, .34), lip), mix(high, wall_, seen)); c = mix(c, t, town_); slope = mix(slope, mix(-out_ * .5, out_ * .9, wall_) * seen, town_); sRough = mix(sRough, .92, town_);
    }
  }
  litter *= 1. - smoothstep(.1, .5, wild + town_);
  if (upright < .5 && dist < 90. && litter * uFall > .002) {
    // The leaf shows through the water but only its curled edges break the reflection.
    vec2 n; float dark; vec4 l = strewn(at + .055 * slope * gStream, litter * uFall, n, dark); l.a *= 1. - smoothstep(60., 90., dist);
    c = mix(c * mix(dark, 1., gStream), l.rgb * mix(1., .7, water.x), l.a * (1. - .85 * gStream));
    l.a *= 1. - gStream * (1. - .24 * smoothstep(.18, .5, length(n)));
    slope = mix(slope, n * .8, l.a); sRough = mix(sRough, mix(.72, .34, water.x), l.a); sShade = mix(sShade, 1., l.a);
  }
  slope = slope * (1. - smoothstep(60., 170., dist)) + normalize(uSun.xz + 1e-4) * gLean;
  if (upright < .5) gPool = 1. - smoothstep(.06, .3, sRough);
  #ifndef DOUBLE_SIDED
  // The city in the sky and the one traced on screen must agree about what stands.
  if (!covered && uRunoff.x > 0. && (kind < 1.5 || kind == 13. || kind == 14.)) {
    float mirror = max(gLevel * water.y, (channel ? .52 : .24) * gStream);
    gReflection = mix(1., mirror, uRunoff.x);
    gPool *= gReflection;
  }
  #endif
  diffuseColor.rgb = c;
  if (covered) sShade = 0.;
`;
/** Standing water mirrors the sky, and below it a row of houses with windows. The mean of both, that is enough for anything rough, would look like mud. The ground has no texture unit left for uLxSky, so the sky comes from the environment. */
const POOL = /* glsl */ `
#ifdef USE_ENVMAP
  if (gPool > .01) {
    float late_ = uLxAll[${LIT.lamps}].w;
    vec3 lamp_ = vec3(0.), r = (vec4(reflect(-geometryViewDir, geometryNormal), 0.) * viewMatrix).xyz; r.y = max(r.y, .01); vec4 far_ = lxAcross(vSpot, vec3(0., 1., 0.), r);
    float high = r.y / (length(r.xz) + 1e-3), a = atan(r.x, r.z) * 5., roof = far_.a * .6 * (.8 + .4 * h21(vec2(floor(a), 3.))); vec2 w = abs(fract(vec2(a * 4., high * 11.)) - .5);
    vec3 house = far_.rgb * mix(vec3(1.05, .9, .78), vec3(.8, .92, 1.05), h21(vec2(floor(a), 8.))) * (1. - .45 * (1. - smoothstep(.2, .3, w.x)) * (1. - smoothstep(.26, .36, w.y)));
    // At night some windows are lit. Lamps, signs and headlights come from the map of the night's lights: how much falls on this spot, and from where. Water throws it back only towards whoever looks along that line, as a long streak.
    if (late_ > 0.) {
      vec2 row_ = vec2(a * 6. + (vnoise(vSpot.xz * 1.7) - .5) * .42, high * 8.), pane = floor(row_), in_ = row_ - pane - .5; // the water never lies quite still, so no window has a clear edge
      house += step(.52, h21(pane + 40.)) * exp(-in_.x * in_.x * 34. - in_.y * in_.y * 8.) * late_ * mix(vec3(1., .6, .27), vec3(.7, .85, 1.), step(.8, h21(pane))) * (.12 + .5 * h21(pane + 9.));
      vec4 q = uLxAll[${LIT.near}], m = uLxAll[${LIT.beams}]; float rows = ${(POINTS * 2 + BEAMS).toFixed(1)}; vec2 u = (vSpot.xz - q.xy) * q.z, v = (vSpot.xz - m.xy) * m.z, along_ = r.xz / (length(r.xz) + 1e-4);
      if (q.w > 0. && all(greaterThan(u, vec2(.005))) && all(lessThan(u, vec2(.995)))) {
        vec2 k = vec2(u.x * .5, u.y * ${POINTS.toFixed(1)} / rows); vec4 way = texture2D(uLxLamps, k + vec2(0., ${POINTS.toFixed(1)} / rows)); way.xyz /= max(way.w, 1e-4); float far2 = length(way.xz), side = max(dot(along_, way.xz) / max(far2, 1e-4), 0.), up_ = high - way.y / max(far2, .05);
        lamp_ += texture2D(uLxLamps, k).rgb * smoothstep(.05, .5, far2) * (pow(side, 300.) * 6. + pow(side, 60.) * .5) * (.2 + .8 * exp(-up_ * up_ * 5.));
      }
      if (m.w > 0. && all(greaterThan(v, vec2(.01))) && all(lessThan(v, vec2(.99)))) {
        vec2 k = vec2(v.x * ${(BEAMS / (POINTS * 2)).toFixed(6)}, (${(POINTS * 2).toFixed(1)} + v.y * ${BEAMS.toFixed(1)}) / rows); vec4 way = texture2D(uLxLamps, k + vec2(${(BEAMS / (POINTS * 2)).toFixed(6)}, 0.)); vec2 to = way.xz / max(length(way.xz), 1e-4);
        lamp_ += texture2D(uLxLamps, k).rgb * pow(max(dot(along_, to), 0.), 200.) * 6.;
      }
      lamp_ *= late_ / (1. + .3 * max(lamp_.r, max(lamp_.g, lamp_.b)));
    }
    radiance = mix(radiance, mix(house, getIBLRadiance(geometryViewDir, geometryNormal, .1), smoothstep(roof - .06, roof + .06, high)) + lamp_, gPool);
  }
#endif`;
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
  const iron = side === THREE.DoubleSide, m = new THREE.MeshStandardMaterial({ side, alphaToCoverage: iron });
  m.defines = { ...m.defines, MIRROR: `vec2(${MIRRORS.MIRROR}) * vec2(step(.001, gReflection), gReflection)` };
  // Layers that lie on top of each other are told apart by a small push toward the eye.
  if (step) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -step * 0.4, polygonOffsetUnits: -step * 6 });
  // The shadows that pebbles and bricks throw take sun away, but no light from the sky.
  const sunny = (s: string) => s.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('directLight.color *= sun_;', 'directLight.color *= sun_ * sShade;')).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${POOL}`);
  return patch(m, iron ? 'surface+iron' : 'surface', [
    'attribute vec4 tint; attribute vec2 grid; varying vec4 vTint; varying vec2 vGrid; varying vec3 vSpot;',
    'vTint = tint; vGrid = grid; vSpot = (modelMatrix * vec4(position, 1.)).xyz;',
  ], ['varying vec4 vTint; varying vec2 vGrid; varying vec3 vSpot; uniform vec3 uStone;\n' + SOIL + (iron ? '' : RUNOFF) + LEAVES + GRASSY + STONES + KINDS, SURFACE + (iron ? RAILING + FENCE : ''), TILT], sunny, { ...soils, uRunoff: world.runoff, uBaseWet: world.baseWet });
}
