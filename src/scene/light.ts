import * as THREE from 'three';

// How light falls on everything. Three's own light code is replaced in one place, so houses, streets, trees, cars, people, landmarks and the rider all get:
// the sun with shadows from three maps (scene/shade.ts) and, beyond those, from a map of heights; the light of the part of the sky that can be seen from there;
// and the light that sunny ground and walls around throw back (both from scene/around.ts).
// Everything in it that shaders of others can see begins with lx or uLx.
// Three marks for materials, set in material.defines. LEAF: the sun shines through it; its shader needs a varying vShade. INSIDE: a room with light of its own, from a light map, lamps
// or a glow. No sky reaches it, only sun through its doors. FLAT, together with LEAF: a picture of leaves. SHEET: flat, but it stands for something solid, like far mountains; light goes by its drawn normal alone.

/** So many numbers in fours that all materials share. */
const N = 25;
const all = new Float32Array(N * 4);
/** Names for them. at[k] is where each four begins. */
export const LIT = {
  /** Towards the sun. w: how much softer a shadow gets for each metre between a thing and its shadow. */ sun: 0,
  /** The two directions across the light, in which the shadow maps lie. */ right: 1, up: 2,
  /** Light of the sun on something that faces it. w: 1 when there are shadow maps to read. */ power: 3,
  /** Each shadow map: its middle along right and up, how far towards the sun it begins, half its width. */ maps: 4,
  /** The same for the two maps of what stands above. */ over: 7,
  /** How bright the sky is overhead and near the horizon. */ top: 9, low: 10,
  /** The square around the rider in which the light was worked out: its corner, one over its side, how much it counts. */ near: 11,
  /** The height that heights in it are measured from, how many points it has along a side and how far they are apart. w: the height for the larger square. */ base: 12,
  /** The larger square in which only long shadows are known. */ wide: 13,
  /** What the ground throws back where nothing is known. */ ground: 14,
  /** w: how much the lamps in the map of night lights count. */ lamps: 15,
  /** The square with moving headlights: its corner, one over its side, how much it counts. */ beams: 16,
  /** The five nearest lamps, whose gleam lies on wet ground and varnish: where they are, how strong. Below zero if it has the colour in hue. */ gleam: 17,
  /** Colour of street lamps where they are not orange. w: whether lamps stand on bridges around here. */ hue: 22,
  /** Light of the sky on water and far mountains, as a multiple of that in town. */ apart: 23,
  /** The same for whatever faces up. w: how high the bridge is that the rider is on, 1e5 if there is none. */ flat: 24,
};
export const lit = {
  all,
  set(k: number, x: number, y: number, z: number, w = all[k * 4 + 3]) { all[k * 4] = x; all[k * 4 + 1] = y; all[k * 4 + 2] = z; all[k * 4 + 3] = w; },
};
/** How deep the shadow maps reach along the light, in metres, and how much of that lies towards the sun: a tower of 250 m throws a long shadow when the sun is low. */
export const DEEP = 1700, TOWARDS = 1200;
/** The heights above the ground for which light is known, in metres. */
export const LEVELS = [1.2, 6, 18, 50];

/** Phones get a coarser grid. */
const little = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
/** So many points of the grid along the side of the square around the rider, and how far they are apart. */
export const POINTS = little ? 256 : 512, APART = little ? 5 : 2.5;
/** Points along the side of the map that shows what stands above, and of a shadow map. */
export const OVER = 256, SHARP = little ? 1024 : 2048, /** The same for the map that wide soft edges are read from. */ SOFT = little ? 256 : 512;
/** The heights above the ground for which the light of lamps is known. */
export const LAMP_AT = [0.3, 5.3];
/** Points along the side of the square with headlights, and how far they are apart. */
export const BEAMS = 256, BEAM = 0.5;
/** Beside them there is room for the lamps of bridges, in points twice as far apart as the others. Phones have none. */
export const ALOFT = POINTS * 2 >= BEAMS * 4;
const half = { type: THREE.HalfFloatType, depthBuffer: false };
/** The pictures that light is kept in. All materials read them, so each stays the same object and only what is in it changes. */
export const kept = {
  /** For each of the four levels, side by side: how much sky is open and where, what is thrown back, and from where. */ around: new THREE.WebGLRenderTarget(POINTS * 2, POINTS * 2, { ...half, count: 3 }),
  /** Heights up to which there is shadow: left around the rider, right for the whole town. */ long: new THREE.WebGLRenderTarget(POINTS * 2, POINTS, { ...half, format: THREE.RedFormat }),
  /** Lights of the night, see scene/lamps.ts. Below the colours, above them where the light comes from; left near the ground, right higher up. In the last rows the same for headlights, and for lamps on bridges, there with the height of the bridge in the fourth number of the colour. */ lamps: new THREE.WebGLRenderTarget(POINTS * 2, POINTS * 2 + BEAMS, half),
  /** For the first two shadow maps, side by side: how much of a spot is covered, how high that stands and its square (both times the first), and in a the highest thing above the spot. */
  over: new THREE.WebGLRenderTarget(SOFT * 2, SOFT, { ...half, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }),
};
// Three makes copies of the textures of its own materials, unless they don't look like textures to it.
const read = (t: THREE.Texture) => { (t as { isTexture: boolean }).isTexture = false; return { value: t }; };

const glsl = (v: number) => v.toFixed(9);
const LIGHTS = /* glsl */ `
uniform vec4 uLxAll[${N}]; uniform sampler2D uLxOpen, uLxBack, uLxWay, uLxLong, uLxOver, uLxLamps; uniform mat4 projectionMatrix;
/** Another number for each point of the picture, and for each picture while it is smoothed over time. */
float lxGrain() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + dot(projectionMatrix[2].xy, vec2(7919., 6101.))); }
/** The highest point at a place that still lies in the shadow of something. Read a step and a half towards the sun, or every wall and roof would lie in its own shadow. */
float lxShaded(vec2 p) {
  vec3 to = uLxAll[${LIT.sun}].xyz; float flat_ = max(length(to.xz), .001), rise = to.y / flat_; to /= flat_;
  float a = uLxAll[${LIT.base}].z * 1.5, b = 1.5 / (uLxAll[${LIT.wide}].z * uLxAll[${LIT.base}].y + 1e-9); vec2 u = (p + to.xz * a - uLxAll[${LIT.near}].xy) * uLxAll[${LIT.near}].z, v = (p + to.xz * b - uLxAll[${LIT.wide}].xy) * uLxAll[${LIT.wide}].z;
  if (uLxAll[${LIT.near}].w > .5 && all(greaterThan(u, vec2(.01))) && all(lessThan(u, vec2(.99)))) return uLxAll[${LIT.base}].x + texture2D(uLxLong, vec2(u.x * .5, u.y)).r - a * rise;
  if (uLxAll[${LIT.wide}].w > .5 && all(greaterThan(v, vec2(.01))) && all(lessThan(v, vec2(.99)))) return uLxAll[${LIT.base}].w + texture2D(uLxLong, vec2(.5 + v.x * .5, v.y)).r - b * rise;
  return -1e4;
}
/** Light from all around that falls on a point p with the direction n, and what can be seen from there: open is the sky, back the light thrown back by what hides it, way where most of that comes from. */
struct LxAround { vec4 open; vec3 back; vec3 way; };
LxAround lxAround(vec3 p, vec3 flat_) {
  vec4 q = uLxAll[${LIT.near}], b = uLxAll[${LIT.base}]; vec3 sky = uLxAll[${LIT.low}].rgb, ground = uLxAll[${LIT.ground}].rgb; LxAround o;
  // Where nothing is known: more sky the higher up.
  float free = mix(.72, 1., smoothstep(0., 60., p.y - b.x)); o.open = vec4(0., .5 * free, 0., free); o.back = ground * (1. + .5 * (1. - free)); o.way = vec3(0., -.42, 0.);
  // Read a little in front of a wall, not in it.
  vec2 u = (p.xz + flat_.xz * b.z * .9 - q.xy) * q.z, rim = min(u, 1. - u); float in_ = q.w * smoothstep(.0, .05, min(rim.x, rim.y));
  if (in_ > .001) {
    vec2 c = clamp(u, vec2(.75 / b.y), vec2(1. - .75 / b.y)) * .5; float high = p.y - b.x - texture2D(uLxWay, c).a, l = high < ${glsl(LEVELS[1])} ? (high - ${glsl(LEVELS[0])}) / ${glsl(LEVELS[1] - LEVELS[0])} : high < ${glsl(LEVELS[2])} ? 1. + (high - ${glsl(LEVELS[1])}) / ${glsl(LEVELS[2] - LEVELS[1])} : 2. + (high - ${glsl(LEVELS[2])}) / ${glsl(LEVELS[3] - LEVELS[2])};
    // A roof takes its light from the level above it: the one below is inside the house.
    l = clamp(l, 0., 3.); if (flat_.y > .6 && high > 2.5) l = ceil(l);
    float i = min(floor(l), 2.), f = l - i; vec2 A = c + vec2(mod(i, 2.), floor(i * .5)) * .5, B = c + vec2(mod(i + 1., 2.), floor((i + 1.) * .5)) * .5;
    vec4 open = mix(texture2D(uLxOpen, A), texture2D(uLxOpen, B), f); float above = smoothstep(50., 160., high); vec4 back = mix(mix(texture2D(uLxBack, A), texture2D(uLxBack, B), f), vec4(ground, 1.), above * vec4(.6, .6, .6, 1.));
    // back.a: how much of that light trees let through. To the leaves of a crown more of it comes than to the ground under it.
    #ifdef LEAF
      open *= mix(1., back.a, .2);
    #else
      open *= back.a;
    #endif
    open = mix(open, vec4(0., .5, 0., 1.), above); o.open = mix(o.open, open, in_); o.back = mix(o.back, back.rgb, in_); o.way = mix(o.way, mix(texture2D(uLxWay, A).xyz, texture2D(uLxWay, B).xyz, f), in_);
  }
  return o;
}
/** Deep blue from straight above, paler from the side: a narrow street sees only the first. */
vec3 lxSkyOf(float open) { return mix(uLxAll[${LIT.top}].rgb, uLxAll[${LIT.low}].rgb, .15 + .45 * open); }
/** Between houses light goes back and forth: the less sky there is, the more often what comes in is thrown on before it is lost. */
vec3 lxLightOn(LxAround o, vec3 n) { float more = 1. / mix(.3, 1., clamp(o.open.w, 0., 1.)); return PI * (lxSkyOf(o.open.w) * mix(vec3(1.), uLxAll[${LIT.flat}].rgb, clamp(n.y, 0., 1.)) * max(o.open.w * .5 + dot(o.open.xyz, n), 0.) * more + o.back * max(.5 + dot(o.way, n), 0.) * mix(1., more, .7)); }
/** For windows: the light that comes from the houses in the direction r, and how high their roofs reach, height over distance. */
vec4 lxAcross(vec3 p, vec3 n, vec3 r) {
  LxAround o = lxAround(p, n); vec2 d = r.xz / max(length(r.xz), 1e-3); float hidden = clamp(1. - o.open.w - 2.2 * dot(o.open.xz, d), .02, .97);
  return vec4(o.back * clamp(1. + 1.5 * dot(o.way.xz, d), .4, 2.), hidden / sqrt(1. - hidden * hidden));
}
/** Light of lamps, windows and headlights. way: where it comes from on average, the longer the clearer. */
vec3 lxLampOn(vec3 colour, vec4 way, vec3 n) { vec3 to = way.xyz / max(way.w, 1e-4);
  #ifdef LEAF
    return colour * .5;
  #else
    return colour * max(dot(to, n) + .3 * (1. - length(to)), 0.);
  #endif
}
vec3 lxLamps(vec3 p, vec3 flat_, vec3 n) {
  vec3 sum = vec3(0.); vec4 q = uLxAll[${LIT.near}], b = uLxAll[${LIT.base}], m = uLxAll[${LIT.beams}]; float on = uLxAll[${LIT.lamps}].w * q.w; if (on <= 0.) return sum;
  vec2 u = (p.xz + flat_.xz * b.z * .5 - q.xy) * q.z; if (any(lessThan(u, vec2(.005))) || any(greaterThan(u, vec2(.995)))) return sum;
  float high = p.y - b.x - texture2D(uLxWay, u * .5).a, f = clamp((high - ${glsl(LAMP_AT[0])}) / ${glsl(LAMP_AT[1] - LAMP_AT[0])}, 0., 1.), rows = ${glsl(POINTS * 2 + BEAMS)}; vec2 c = vec2(u.x * .5, u.y * ${glsl(POINTS)} / rows), r = vec2(.5, 0.), a = vec2(0., ${glsl(POINTS)} / rows);
  f *= f; // under a lamp it gets brighter faster and faster on the way up
  if (high < 18.) sum = lxLampOn(mix(texture2D(uLxLamps, c).rgb, texture2D(uLxLamps, c + r).rgb, f), mix(texture2D(uLxLamps, c + a), texture2D(uLxLamps, c + a + r), f), n) * (1. - smoothstep(7., 18., high));
  vec2 v = (p.xz - m.xy) * m.z;
  // Headlights belong to the level the rider is on.
  float own = uLxAll[${LIT.flat}].w, low = own < 9e4 ? abs(p.y - own) : high;
  if (m.w > 0. && low < 4. && all(greaterThan(v, vec2(.01))) && all(lessThan(v, vec2(.99)))) { vec2 d = vec2(v.x * ${glsl(BEAMS / (POINTS * 2))}, (${glsl(POINTS * 2)} + v.y * ${glsl(BEAMS)}) / rows); sum += lxLampOn(texture2D(uLxLamps, d).rgb, texture2D(uLxLamps, d + vec2(${glsl(BEAMS / (POINTS * 2))}, 0.)), n) * (1. - smoothstep(.8, 2.6, low)); }
  ${ALOFT ? `if (uLxAll[${LIT.hue}].w > 0.) {
    vec2 d = vec2(.5 + u.x * ${glsl(BEAMS / (POINTS * 2))}, (${glsl(POINTS * 2)} + u.y * ${glsl(BEAMS)}) / rows); vec4 hue = texture2D(uLxLamps, d), way = texture2D(uLxLamps, d + vec2(${glsl(BEAMS / (POINTS * 2))}, 0.)); float over = p.y - b.x - hue.a / max(way.w, 1e-4);
    sum += lxLampOn(hue.rgb, way, n) * smoothstep(-2.5, -1., over) * (1. - smoothstep(6., 10., over));
  }` : ''}
  // Several lights on one spot add up. The more there is, the less another one adds, so that no road turns white and no coat glows.
  float most = max(sum.r, max(sum.g, sum.b)), over = max(most - 2., 0.); return sum * on * (most - over + over / (1. + over * .5)) / max(most, 1e-4);
}
`;

/** The sun behind three shadow maps. Heights along the light are measured towards the sun. */
// Turn the whole spiral once per pixel. Its first n points fill a disc of radius sqrt(n).
const disc = Array.from({ length: 9 }, (_, i) => {
  const a = i * 2.399963, r = Math.sqrt(i + 0.5);
  return `vec2(${glsl(Math.cos(a) * r)}, ${glsl(Math.sin(a) * r)})`;
});
const SHADOWS = /* glsl */ `
/** How far below the top of whatever shades it the last point asked for lies, in metres along the light. */
float lxDeep = 0.;
const vec2 lxDisc[${disc.length}] = vec2[](${disc.join(', ')});
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 2
uniform sampler2DShadow directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];
/** Part of the sun that reaches q through one map. slope: how the surface itself rises towards the sun, so that it does not shade itself. r: width of the soft edge in metres. */
float lxThrough(sampler2DShadow m, vec3 q, vec4 c, vec2 slope, float r, float texel, int n, float turn) {
  float k = .5 / c.w, s = 0., lift = .012 + texel * (.35 + .8 * (abs(slope.x) + abs(slope.y))); vec2 u = (q.xy - c.xy) * k + .5;
  float a = turn * 6.283185; vec2 v = vec2(cos(a), sin(a)) * (r * inversesqrt(float(n)));
  mat2 spin = mat2(v, -v.y, v.x);
  for (int i = 0; i < ${disc.length}; i++) { if (i >= n) break; vec2 o = spin * lxDisc[i]; s += texture(m, vec3(u + o * k, (c.z - q.z - dot(o, slope) - lift) * ${glsl(1 / DEEP)})); }
  return s / float(n);
}
/** A wide soft edge. u: the place in the map from 0 to 1, side: which of the two maps, t: height of the surface along the light, r: width of the edge as a part of the map. */
float lxVeil(vec2 u, float side, float t, float r) {
  float lod = clamp(log2(r * ${glsl(SOFT)} * .9), 0., 4.5); vec3 m = vec3(0.);
  for (int i = 0; i < 5; i++) { float a = float(i) * 1.5707963; vec2 v = clamp(u + (i < 4 ? vec2(cos(a), sin(a)) * r * .6 : vec2(0.)), .01, .99); m += textureLod(uLxOver, vec2((v.x + side) * .5, v.y), lod).rgb * .2; }
  if (m.x < .002) return 1.;
  // Whatever covers the spot shades it, if it stands above the surface: by Chebyshev, from its mean height and how much that varies.
  float mid = m.y / m.x, vary = max(m.z / m.x - mid * mid, 6e-5), d = mid - t / 256.;
  return d > 0. ? 1. - m.x * (1. - smoothstep(.3, 1., vary / (vary + d * d))) : 1.;
}
float lxShadow(vec3 p, vec3 n) {
  vec3 q = vec3(dot(p, uLxAll[${LIT.right}].xyz), dot(p, uLxAll[${LIT.up}].xyz), dot(p, uLxAll[${LIT.sun}].xyz)), m = vec3(dot(n, uLxAll[${LIT.right}].xyz), dot(n, uLxAll[${LIT.up}].xyz), dot(n, uLxAll[${LIT.sun}].xyz));
  if (m.z < 0.) m = -m; // the back of a leaf
  vec2 slope = clamp(-m.xy / max(m.z, .1), -7., 7.); float turn = lxGrain(), pick = fract(turn * 7.31) * .06;
  vec2 a = abs(q.xy - uLxAll[${LIT.maps}].xy) / uLxAll[${LIT.maps}].w, b = abs(q.xy - uLxAll[${LIT.maps + 1}].xy) / uLxAll[${LIT.maps + 1}].w, c = abs(q.xy - uLxAll[${LIT.maps + 2}].xy) / uLxAll[${LIT.maps + 2}].w;
  bool first = max(a.x, a.y) < .92 + pick;
  if (first || max(b.x, b.y) < .92 + pick) {
    // How far above does the thing that throws the shadow stand? The farther, the softer its edge.
    vec4 o = uLxAll[first ? ${LIT.over} : ${LIT.over + 1}]; vec2 w = clamp((q.xy - o.xy) * (.5 / max(o.w, .001)) + .5, .003, .997); float side = first ? 0. : 1.; float texel = first ? ${glsl(2 / SHARP)} * uLxAll[${LIT.maps}].w : ${glsl(2 / SHARP)} * uLxAll[${LIT.maps + 1}].w;
    float high = o.w > 0. ? textureLod(uLxOver, vec2((w.x + side) * .5, w.y), 0.).a + o.z - q.z : 0., r = clamp(high * uLxAll[${LIT.sun}].w, texel * 1.3, first ? 1.1 : 2.6);
    lxDeep = max(high, 0.); int many = r < texel * 2.5 ? 5 : 9; float part = r * .5 / max(o.w, .001), wide = o.w > 0. ? smoothstep(${glsl(2.5 / SOFT)}, ${glsl(5 / SOFT)}, part) : 0., v = wide > 0. ? lxVeil(w, side, q.z - o.z, part) : 1.;
    if (wide >= 1.) return v;
    return mix(first ? lxThrough(directionalShadowMap[0], q, uLxAll[${LIT.maps}], slope, r, texel, many, turn) : lxThrough(directionalShadowMap[1], q, uLxAll[${LIT.maps + 1}], slope, r, texel, many, turn), v, wide);
  }
  float far_ = max(c.x, c.y), below = lxShaded(p.xz) - p.y, beyond = (1. - smoothstep(-1.2, 1.2, below)); lxDeep = max(below, 0.); if (far_ > 1.) return beyond;
  return mix(lxThrough(directionalShadowMap[2], q, uLxAll[${LIT.maps + 2}], slope, .5, uLxAll[${LIT.maps + 2}].w * ${glsl(2 / SHARP)}, 5, turn), beyond, smoothstep(.88, 1., far_));
}
#else
float lxShadow(vec3 p, vec3 n) { float below = lxShaded(p.xz) - p.y; lxDeep = max(below, 0.); return (1. - smoothstep(-1.5, 1.5, below)); }
#endif
`;

const chunk = THREE.ShaderChunk as Record<string, string>;
// Fills in place of three's own: one sun, no light that is the same everywhere.
chunk.lights_pars_begin += LIGHTS;
chunk.shadowmap_pars_vertex = ''; chunk.shadowmap_vertex = '';
chunk.shadowmap_pars_fragment = SHADOWS;
{
  const from = chunk.lights_fragment_begin, sun = from.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), after = from.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )'), rest = from.indexOf('#if defined( RE_IndirectDiffuse )');
  if (sun < 0 || after < sun || rest < after) throw new Error('three has changed its light code');
  // Of the nearest lamps only the gleam: what they throw on things is in the map of night lights already. They are no lights of three's, because all shaders would have to be made anew at nightfall.
  chunk.lights_fragment_begin = `${from.slice(0, sun)}
#if defined( RE_Direct ) && !defined( INSIDE )
  if (uLxAll[${LIT.lamps}].w > 0.) {
    vec3 litSoFar = reflectedLight.directDiffuse;
    for (int i = 0; i < 5; i++) {
      vec4 one = uLxAll[${LIT.gleam} + i]; if (one.w == 0.) continue;
      vec3 to = (viewMatrix * vec4(one.xyz, 1.)).xyz + vViewPosition; float away = length(to), edge = clamp(1. - pow(away / 34., 4.), 0., 1.); if (edge <= 0.) continue;
      directLight.direction = to / away; directLight.color = (one.w < 0. ? uLxAll[${LIT.hue}].rgb : vec3(1., .584, .254)) * abs(one.w) * edge * edge * pow(away, -1.4); directLight.visible = true;
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
    reflectedLight.directDiffuse = litSoFar;
  }
#endif
vec3 litAt = cameraPosition + (vec4(-vViewPosition, 0.) * viewMatrix).xyz, litFlat = cross(dFdx(vViewPosition), dFdy(vViewPosition)); litFlat *= sign(dot(litFlat, vViewPosition)) / max(length(litFlat), 1e-12); litFlat = (vec4(litFlat, 0.) * viewMatrix).xyz;
vec3 litTurn = (vec4(geometryNormal, 0.) * viewMatrix).xyz;
#ifdef SHEET
  litFlat = litTurn;
#endif
LxAround litAround = lxAround(litAt, litFlat);
#ifdef INSIDE
  litAround = LxAround(vec4(0.), vec3(0.), vec3(0.));
#endif
#if NUM_DIR_LIGHTS > 0 && defined( RE_Direct )
  {
    directLight.direction = directionalLights[0].direction; directLight.color = directionalLights[0].color; directLight.visible = true;
    #ifdef LEAF
      float facing = 1.;
    #else
      float facing = smoothstep(-.03, .05, dot(litFlat, uLxAll[${LIT.sun}].xyz)) * step(0., dot(geometryNormal, directLight.direction));
    #endif
    #ifdef FLAT
      // The picture of a crown on a card. own_: how far to step towards the sun out of its own shadow, then what part of the sun the crown itself lets through there, how deep inside it that is, and 0 for wood.
      float sun_ = (receiveShadow ? lxShadow(litAt + uLxAll[${LIT.sun}].xyz * own_.x, litFlat) : 1.) * own_.y; lxDeep += own_.z;
    #else
      float sun_ = facing > 0. && receiveShadow ? facing * lxShadow(litAt, litFlat) : facing;
    #endif
    directLight.color *= sun_;
    if (sun_ > 0.) RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    #ifdef LEAF
      // The sun shines through leaves, most of all when you look towards it. Inside the crown a little of it comes from leaf to leaf, less with every metre.
      float behind = max(-dot(litFlat, uLxAll[${LIT.sun}].xyz) * sign(dot(litFlat, normalize(cameraPosition - litAt))), 0.), to = max(dot(normalize(litAt - cameraPosition), uLxAll[${LIT.sun}].xyz), 0.);
      float thin = .3 + .7 * abs(vShade);
      #ifdef FLAT
        behind = .25 - .25 * dot(litFlat, uLxAll[${LIT.sun}].xyz); thin *= own_.w; // its leaves face all ways, not only yours
      #endif
      to *= to * to; reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.05, 1.1, .45) * RECIPROCAL_PI * thin * (sun_ * (.16 + .5 * behind + .9 * to) + exp(-.3 * lxDeep) * (.2 + .4 * to));
    #endif
  }
#endif
#if defined( RE_IndirectDiffuse )
  vec3 irradiance = lxLightOn(litAround, litTurn);
  #ifndef INSIDE
    irradiance += lxLamps(litAt, litFlat, litTurn);
  #endif
  #ifdef LEAF
    vec3 other = lxLightOn(litAround, -litTurn) * vec3(.85, .95, .5); // a leaf is thin: what falls on its other side comes through
    #ifdef FLAT
      other *= min(own_.w, 1.);
    #endif
    irradiance += other;
  #endif
#endif
#if defined( RE_IndirectSpecular )
  vec3 radiance = vec3(0.), clearcoatRadiance = vec3(0.);
#endif
`;
  // Mirrored light: the sky only where it can be seen, otherwise what stands in front of it.
  chunk.lights_fragment_maps = /* glsl */ `
#if defined( RE_IndirectDiffuse ) && defined( USE_LIGHTMAP )
  irradiance += texture2D(lightMap, vLightMapUv).rgb * lightMapIntensity;
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  { vec3 r = (vec4(reflect(-geometryViewDir, geometryNormal), 0.) * viewMatrix).xyz; float seen = smoothstep(.22, .8, litAround.open.w * .5 + 1.5 * dot(litAround.open.xyz, r) + .12 * (1. - material.roughness));
    radiance += mix(litAround.back * max(.5 + 1.5 * dot(litAround.way, r), .1), getIBLRadiance(geometryViewDir, geometryNormal, material.roughness), seen); }
  #ifdef USE_CLEARCOAT
    clearcoatRadiance += getIBLRadiance(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness);
  #endif
#endif`;
}
for (const k of ['standard', 'physical', 'lambert'] as const) Object.assign(THREE.ShaderLib[k].uniforms, { uLxAll: { value: all }, uLxOpen: read(kept.around.textures[0]), uLxBack: read(kept.around.textures[1]), uLxWay: read(kept.around.textures[2]), uLxLong: read(kept.long.texture), uLxOver: read(kept.over.texture), uLxLamps: read(kept.lamps.texture) });
