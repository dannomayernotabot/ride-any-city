import * as THREE from 'three';
import { back, moving } from '../../scene/film/marks';
import '../../scene/light';
import { LIT, lit, kept } from '../../scene/light';

// How the graphics card draws the people in the stands. It works out by itself what each of them does: from a few numbers that
// belong to the seat, and from how the whole stadium feels right now. Nobody is moved on the main thread.
// Close by a person is a small shape, whose points lie in a table for every pose. Farther off it is a picture of the same shape
// on a card that turns towards you (tools/crowd.mjs takes them). Both ask act_ for the pose and light_ for the light, so nobody
// changes on the way from one to the other.

/** How many seats belong together: they are left out together when nobody looks there. */
export const BLOCK = 64;
/** Shirts of the visitors begin here. */
export const RED = 12;
const f = (v: number) => v.toFixed(5);

/** What scene/light.ts knows about a place, for once asked for each person instead of each point of the picture. */
const known = THREE.ShaderChunk.lights_pars_begin, from = known.indexOf('uniform vec4 uLxAll'), to = known.indexOf('/** For windows');
if (from < 0 || to < from) throw new Error('scene/light.ts has changed');
const LIGHT = known.slice(from, to).replace('uniform mat4 projectionMatrix;', '').replace(/float lxGrain\(\)[^\n]*/, '');

const PEOPLE = /* glsl */ `
precision highp usampler2D; precision highp isampler2D; precision highp sampler2D;
uniform sampler2D uSeat; uniform usampler2D uWho; uniform vec4 uMood, uMoodWas, uWave, uCalm; uniform vec2 uClock, uBall; uniform vec3 uEye; uniform vec2 uEdge; uniform vec3 uShirts[16], uTrims[16], uHairs[16], uSkins[8], uLegs[8]; uniform float uNight;
flat varying vec3 vShirt, vTrim, vHair, vSkin, vLeg, vSun, vOver, vSide; flat varying vec4 vLamp;
${LIGHT}
/** Two poses, how far on the way from the first to the second, and how high somebody jumps.
 * r: what makes each of them different: how soon they stand up, how soon they cheer, how they do it, and when.
 * mood: how many stand and how much they cheer. wave: where the wave is and how strong. around: where the seat is on its way. calm: how many wave a towel, how many are sad. */
vec4 act_(vec4 r, vec2 mood, vec2 wave, float around, vec2 calm, float t) {
  float d = fract(wave.x - around + .5) - .5, w = wave.y * smoothstep(-.022, .004, d + .01 * r.w) * (1. - smoothstep(.034, .07, d - .012 * r.x)) * step(r.z, .94);
  float up = max(clamp((mood.x * 1.15 - r.x) / .15, 0., 1.), w), glad = mood.y > .01 ? max(mood.y * 1.15 - r.y * .95, 0.) : 0., q = fract(r.z * 7.3 + r.y * 3.1), beat = 6.2832 * r.w;
  // Nobody sits still: every ten seconds or so they sit another way.
  float n = t / (6. + 9. * r.w) + r.z * 40., i = floor(n), turn = smoothstep(.95, 1., fract(n)), s0 = floor(fract(i * .618 + r.y * 7.) * 4.), s1 = floor(fract(i * .618 + .618 + r.y * 7.) * 4.), stand = fract(r.y * 5. + r.w) < .4 ? 7. : 8.;
  vec4 o = vec4(s0, s1, turn, 0.);
  if (up < 1.) {
    if (glad > .0 && r.z < .7) { float in_ = smoothstep(0., .12, glad); o = in_ < 1. ? vec4(turn > .5 ? s1 : s0, 5., in_, 0.) : vec4(5., 4., (.5 - .5 * cos(t * (11. + 4. * r.w) + beat)), 0.); }
    if (up > 0.) o = up < .5 ? vec4(o.z > .5 ? o.y : o.x, 6., up * 2., 0.) : vec4(6., w > .3 ? 12. : stand, up * 2. - 1., 0.);
    return o;
  }
  if (w > .3) return q < .35 ? vec4(17., 16., .5 - .5 * cos(t * 7. + beat), .16 * w) : vec4(12., 13., .3 - .3 * cos(t * 6. + beat), .1 * w);
  if (glad <= 0.) return calm.y > r.y ? vec4(stand, 20., smoothstep(0., .2, calm.y - r.y), 0.) : vec4(stand, stand < 7.5 ? 8. : 10., stand < 7.5 ? turn : turn * .5, 0.);
  float in_ = smoothstep(0., .1, glad), wild = smoothstep(.1, .22, glad), z = r.z; bool cloth = q < calm.x;
  if (cloth) { float p = fract(t * (1.15 + .6 * r.w) + r.y) * 3., k = floor(p); o = vec4(16. + k, 16. + mod(k + 1., 3.), p - k, 0.); }
  else if (z < .3) o = vec4(11., 10., wild * (.5 - .5 * cos(t * (11. + 4. * r.w) + beat)), 0.);
  else if (z < .6) o = vec4(12., 13., wild * (.5 - .5 * cos(t * (5. + 3. * r.w) + beat)), 0.);
  else if (z < .78) o = vec4(14., 15., wild * (.5 - .5 * cos(t * (6.5 + 2. * r.w) + beat)), 0.);
  else if (z < .93) o = vec4(9., 9., 0., 0.); else o = vec4(19., 19., 0., 0.);
  if (in_ < 1.) return vec4(stand, o.x, in_, 0.);
  if (z < .78 || cloth) o.w = .2 * smoothstep(.34, .75, glad) * abs(sin(t * (4.6 + 1.2 * r.y) + beat));
  return o;
}
vec2 feels_(vec4 mood, bool red) { return red ? mood.zw : mood.xy; }
/** They turn a little to where the ball is. */
float turn_(vec4 s) { float a = atan(uBall.x - s.x, s.z - uBall.y) - s.w; return clamp(atan(sin(a), cos(a)), -.65, .65) * .8; }
/** What they wear, and how much light there is. p: in the city, back_: the way towards the camera. */
void light_(uvec4 who, vec4 r, vec4 s, vec3 p, vec3 back_) {
  float some = .82 + .36 * fract(r.x * 13. + r.w * 5.); int shirt = int(who.y);
  vShirt = uShirts[shirt] * some; vTrim = uTrims[shirt]; vHair = uHairs[int(who.z)]; vSkin = uSkins[int(who.w & 7u)] * (.9 + .2 * r.w); vLeg = uLegs[int(who.w >> 3u)] * some;
  vSun = uLxAll[${LIT.power}].rgb * smoothstep(1.2, -1.2, lxShaded(p.xz) - p.y) * RECIPROCAL_PI;
  LxAround o = lxAround(p, vec3(0., 1., 0.)); vOver = lxLightOn(o, vec3(0., 1., 0.)) * RECIPROCAL_PI; vSide = lxLightOn(o, back_) * RECIPROCAL_PI;
  // At night the lamps hang under the edge of the roof on the other side.
  vLamp = vec4(normalize(vec3(-s.x * .8, 46., -s.z * .5)), uNight);
}
float around_(vec4 s) { return fract(atan(s.z, s.x) / 6.2831853 + 1.); }
vec4 seat_(int id) { return texelFetch(uSeat, ivec2(id & 511, id >> 9), 0); }
uvec4 who_(int id, int k) { int i = id * 2 + k; return texelFetch(uWho, ivec2(i & 1023, i >> 10), 0); }
float size_(vec4 r) { return .93 + .12 * fract(r.y * 9. + r.x * 5.) - .2 * step(.965, fract(r.z * 11. + r.w * 3.)); }
`;

/** Puts together the colours that somebody is made of, and the light. one, two: what the pictures say, tall: metres over the feet, n: which way it faces in the frame in which sun and lamp are given. */
const DRESS = /* glsl */ `
flat varying vec3 vShirt, vTrim, vHair, vSkin, vLeg, vSun, vOver, vSide; flat varying vec4 vLamp; uniform sampler2D uCards, uMore;
vec3 shine_(float up, float sun, float lamp, float deep) { return vSun * max(sun, 0.) * mix(.55, 1., deep) + mix(vSide, vOver, up * .5 + .5) * deep + vLamp.w * vec3(.93, .97, 1.) * (.1 + .42 * max(lamp, 0.)) * deep; }
vec3 dress_(vec4 one, vec4 two, vec3 n, float up, float sun, float lamp, float tall) {
  vec3 c = 2. * (one.r * vShirt + one.g * vSkin + one.b * vHair + two.r * vLeg + two.g * vTrim);
  // Between all these people it is dark near the floor.
  return c * shine_(up, sun, lamp, mix(.3, 1., smoothstep(.1, 1.15, tall)));
}
`;

export interface Look { uniforms: Record<string, THREE.IUniform>; /** Poses, views of each and points of all people together. */ poses: number; views: number; points: number; from: number[]; span: number; size: [number, number]; /** 1 if the pictures are half as large, on phones. */ half: number; skin: [number, number, number] }

function material(l: Look, key: string, vertex: [string, string], fragment: [string, string]) {
  const m = moving(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  m.onBeforeCompile = (s) => {
    const lx = { uLxAll: { value: lit.all }, uLxOpen: { value: kept.around.textures[0] }, uLxBack: { value: kept.around.textures[1] }, uLxWay: { value: kept.around.textures[2] }, uLxLong: { value: kept.long.texture }, uLxOver: { value: kept.over.texture }, uLxLamps: { value: kept.lamps.texture } };
    Object.assign(s.uniforms, l.uniforms, lx, back);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PEOPLE}${vertex[0]}`).replace('#include <begin_vertex>', vertex[1])
      // The paint of the stands is pulled towards the camera, see stadium.ts, and the more so the farther away it is. Whoever sits on it has to stay in front.
      .replace('#include <project_vertex>', '#include <project_vertex>\n { vec4 b_ = projectionMatrix * vec4(mvPosition.xy, mvPosition.z * (.996 - min(.0045, -mvPosition.z * 9e-6)) + .03, 1.); gl_Position.z = b_.z / b_.w * gl_Position.w; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${DRESS}${fragment[0]}`).replace('#include <map_fragment>', fragment[1]);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

/** People on cards. The copies are blocks of seats, and each corner knows by its number whose it is. */
export const cards = (l: Look) => material(l, 'gameday cards', [/* glsl */ `
attribute float whom; uniform isampler2D uBox; varying vec2 vCard; flat varying float vLod; varying float vTall; flat varying vec4 vTo; flat varying vec3 vFlash; varying vec2 vSpot;
`, /* glsl */ `
  int id = int(whom + .5) * ${BLOCK} + (gl_VertexID >> 2); vec2 q = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  uvec4 who = who_(id, 0); vec4 s = seat_(id); vec3 transformed = vec3(0., -900., 0.), moved_ = vec3(0.);
  if (who.x < 200u && distance(s.xyz + vec3(0., 1., 0.), uEye) >= uEdge.x) {
    vec4 r = vec4(who_(id, 1)) / 255.; bool red = who.y >= ${RED}u; float round_ = around_(s), size = size_(r);
    vec4 now = act_(r, feels_(uMood, red), uWave.xy, round_, red ? vec2(uCalm.x, uCalm.z) : uCalm.xy, uClock.x), then = act_(r, feels_(uMoodWas, red), uWave.zw, round_, red ? vec2(uCalm.x, uCalm.z) : uCalm.xy, uClock.y);
    vec3 home = modelMatrix[3].xyz, eye = cameraPosition - home - s.xyz - vec3(0., .9, 0.); float far_ = max(length(eye.xz), .01), rise = atan(eye.y, far_), yaw = s.w + turn_(s);
    vec2 to = eye.xz / far_, ahead = vec2(sin(yaw), -cos(yaw)), side = vec2(cos(yaw), sin(yaw));
    float a = atan(dot(to, side), dot(to, ahead)) * 1.2732395, view = clamp(floor(abs(a) + .5 + (r.w - .5) * .3), 0., 4.), flip = view < .5 || view > 3.5 ? (r.x < .5 ? -1. : 1.) : sign(a); bool high = rise > .47 + .1 * (r.z - .5);
    int cell = ((int(who.x) * ${l.poses} + int(now.z < .5 ? now.x : now.y)) * ${l.views} + int(view) + (high ? 5 : 0)) * 2; ivec4 box = texelFetch(uBox, ivec2(cell & 1023, cell >> 10), 0), more = texelFetch(uBox, ivec2((cell + 1) & 1023, cell >> 10), 0);
    float dense = float(more.z); vec2 at = (vec2(more.xy) + q * vec2(box.zw)) / dense * vec2(flip, -1.) * size;
    // From above the card leans back, and not farther than the rows behind it rise.
    float lean = high ? clamp(rise, .5, .75) : 0.; vec3 right = vec3(to.y, 0., -to.x), above = vec3(-to.x * sin(lean), cos(lean), -to.y * sin(lean)), out_ = cross(right, above);
    transformed = s.xyz + right * at.x + above * at.y + vec3(0., now.w, 0.); moved_ = vec3(0., now.w - then.w, 0.);
    vCard = (vec2(box.xy) + q * vec2(box.zw)) / vec2(${f(l.size[0])}, ${f(l.size[1])}); vTall = high ? at.y / cos(.87) : at.y; vSpot = at;
    vLod = clamp(log2(dense * length(eye) / (projectionMatrix[1][1] * uEdge.y) / size) - ${f(l.half)}, 0., 3.);
    // Only the last corner of a triangle, an odd one, says what is the same all over it.
    if ((gl_VertexID & 1) == 1) {
      light_(who, r, s, s.xyz + home + vec3(0., 1., 0.), vec3(to.x, 0., to.y));
      // Across the field faces are too small to be seen, but all together they would make the stands tan. There the colours of the team count for more.
      // Bright shirts and the sun on them are weaker there as well: from so far one sees the shadows between the people too.
      float off_ = smoothstep(12., 62., length(eye)), pale_ = smoothstep(.08, .4, min(vShirt.r, vShirt.b)); vec3 team_ = red ? vec3(.17, .012, .02) : vec3(.007, .026, .062);
      vSkin = mix(vSkin, team_, .74 * off_); vHair = mix(vHair, team_, .7 * off_); vLeg = mix(vLeg, team_, .6 * off_); vShirt = mix(vShirt, red ? team_ : vec3(.075, .1, .125), .7 * off_ * pale_) * (1. + .25 * off_); vTrim = mix(vTrim, vShirt, .6 * off_);
      vSun *= mix(vec3(1.), vec3(.34, .43, .56), off_);
      vec3 sun = uLxAll[${LIT.sun}].xyz; vTo = vec4(dot(sun, right) * flip, dot(sun, above), dot(sun, out_), above.y); vec3 lamp = vLamp.xyz; vLamp.xyz = vec3(dot(lamp, right) * flip, dot(lamp, above), dot(lamp, out_));
    }
    // Now and then somebody takes a picture with a flash.
    float tick = floor(uClock.x * 7.), luck = fract(sin(float(id) * .37 + tick * 1.93) * 4397.13); vFlash = vec3(luck < uCalm.w ? 1. : 0., high ? .9 : 1.35, 0.);
  }`], [/* glsl */ `
varying vec2 vCard; flat varying float vLod; varying float vTall; flat varying vec4 vTo; flat varying vec3 vFlash; varying vec2 vSpot;`, /* glsl */ `
  vec4 one = textureLod(uCards, vCard, vLod), two = textureLod(uMore, vCard, max(vLod - 1., 0.)); float soft = .5 - .13 * vLod;
  if (one.a < .06 || smoothstep(soft - .22, soft + .22, one.a) <= sift_()) discard;
  vec3 n = vec3((two.ba * 2. - one.a) / one.a, 0.); n.z = sqrt(max(1. - dot(n.xy, n.xy), .05)); one.rgb /= one.a; two.rg /= one.a;
  diffuseColor.rgb = dress_(one, two, n, n.y * vTo.w, dot(n, vTo.xyz), dot(n, vLamp.xyz), vTall);
  if (vFlash.x > .5) diffuseColor.rgb += vec3(7., 7.6, 9.) * smoothstep(.16, .02, length(vSpot - vec2(0., vFlash.y)));`]);

/** People as shapes. position: number of the corner, where the list of corners of this fineness begins and how many each of them has. */
export const bodies = (l: Look) => material(l, 'gameday bodies', [/* glsl */ `
attribute float whom; uniform usampler2D uMove, uCorner; varying vec2 vCard; varying vec3 vTurn; varying float vTall; flat varying vec3 vToSun; varying vec2 vPrint; flat varying float vNumber;
vec3 point_(uint v, float pose, out vec3 n) {
  int i = int(pose + .5) * ${l.points} + int(v); uvec4 p = texelFetch(uMove, ivec2(i & 1023, i >> 10), 0); vec2 e = vec2(float(p.w & 255u), float(p.w >> 8u)) / 127.5 - 1.; n = vec3(e, 1. - abs(e.x) - abs(e.y)); if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.);
  return vec3(p.xyz) / 65535. * ${f(l.span)} + vec3(${l.from.map(f).join(', ')});
}`, /* glsl */ `
  int id = int(whom + .5), corner = int(position.y + .5); uvec4 who = who_(id, 0); corner += int(who.x) * int(position.z + .5) + int(position.x + .5); uvec4 c = texelFetch(uCorner, ivec2(corner & 1023, corner >> 10), 0); vec3 transformed = vec3(0., -900., 0.), moved_ = vec3(0.);
  if (c.w > 0u) {
    vec4 s = seat_(id), r = vec4(who_(id, 1)) / 255.; bool red = who.y >= ${RED}u; float round_ = around_(s), size = size_(r), yaw = s.w + turn_(s);
    vec4 now = act_(r, feels_(uMood, red), uWave.xy, round_, red ? vec2(uCalm.x, uCalm.z) : uCalm.xy, uClock.x), then = act_(r, feels_(uMoodWas, red), uWave.zw, round_, red ? vec2(uCalm.x, uCalm.z) : uCalm.xy, uClock.y);
    vec3 n0, n1, none, p = mix(point_(c.x, now.x, n0), point_(c.x, now.y, n1), now.z), was = now.xy == then.xy && now.z == then.z ? p : mix(point_(c.x, then.x, none), point_(c.x, then.y, none), then.z); mat3 way = mat3(cos(yaw), 0., sin(yaw), 0., 1., 0., -sin(yaw), 0., cos(yaw)) * size;
    transformed = s.xyz + way * p + vec3(0., now.w, 0.); moved_ = way * (p - was) + vec3(0., now.w - then.w, 0.); vTurn = way * normalize(mix(n0, n1, now.z)); vTall = p.y * size;
    vec2 tile = vec2(mod(float(who.x), ${f(l.skin[2])}), floor(float(who.x) / ${f(l.skin[2])})); vCard = (tile + vec2(c.yz) / 65535.) * vec2(${f(l.skin[0])}, ${f(l.skin[1])}) / vec2(${f(l.size[0])}, ${f(l.size[1])});
    // Where on the number this is. Most of them wear the one of those who are the twelfth on the field.
    vPrint = c.w > 1u ? vec2(float(c.w >> 8u), float(c.w & 255u)) / 64. - 1. : vec2(-9.);
    // Only the last corner of a triangle says what is the same all over it.
    if (gl_VertexID % 3 == 2) { float k = fract(r.y * 31. + r.w * 7.); vNumber = k < .62 ? 12. : floor(mod(k * 977., 88.)) + 11.; vec3 home = modelMatrix[3].xyz, eye = cameraPosition - home - s.xyz; light_(who, r, s, s.xyz + home + vec3(0., 1., 0.), normalize(vec3(eye.x, .001, eye.z))); vToSun = uLxAll[${LIT.sun}].xyz; }
  }`], [/* glsl */ `
varying vec2 vCard; varying vec3 vTurn; varying float vTall; flat varying vec3 vToSun; varying vec2 vPrint; flat varying float vNumber; uniform sampler2D uCloths;`, /* glsl */ `
  vec4 one = texture2D(uCards, vCard), two = texture2D(uMore, vCard); if (one.a < .4) discard; vec3 n = normalize(vTurn) * (gl_FrontFacing || one.b > .3 * one.a ? 1. : -1.); one.rgb /= one.a; two.rg /= one.a;
  { vec2 q = vPrint, e = vec2(.2, -.1875); float k = q.x < .5 ? floor(vNumber / 10.) : mod(vNumber, 10.); vec2 far_ = vec2(2., 1.) * e, at = vec2(mod(k, 5.), -floor(k / 5.)) * vec2(.2, .1875) + vec2(0., .375) + vec2(fract(q.x * 2.), q.y * .9 + .05) * e, ink = textureGrad(uCloths, at, dFdx(q) * far_, dFdy(q) * far_).rg;
    if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { float much = one.r; one.r *= 1. - ink.r * .92; two.g += much * ink.r; one.rgb *= 1. - .55 * ink.g * (1. - ink.r); } }
  diffuseColor.rgb = dress_(one, two, n, n.y, dot(n, vToSun), dot(n, vLamp.xyz), vTall);`]);

/** Flags over the heads of some of them. position: along the cloth, up, and 1 for the pole. */
export const banners = (l: Look) => material(l, 'gameday flags', [/* glsl */ `
attribute float whom; varying vec2 vCard; flat varying vec3 vToSun; varying vec3 vTurn; varying float vPole;
vec3 flag_(vec3 q, vec4 r, float yaw, float lively, float t, out vec3 n) {
  float big = 1. + .9 * step(.8, fract(r.z * 17.)), a = (.12 + .6 * sin(t * (1.3 + r.w) + r.x * 6.28)) * lively, wave = q.x * 7. - t * (6. + 3. * r.y) + r.x * 20.; vec3 side = vec3(cos(yaw), 0., sin(yaw)), ahead = vec3(sin(yaw), 0., -cos(yaw)), pole = side * sin(a) + vec3(0., cos(a), 0.), out_ = side * cos(a) - vec3(0., sin(a), 0.);
  if (r.z < .5) out_ = -out_;
  n = normalize(ahead + out_ * cos(wave) * .55 * q.x); if (q.z > .5) return vec3(0., 1.15, 0.) + ahead * .25 + pole * q.y * 2.05 * big + side * q.x * .022 * big;
  return vec3(0., 1.15, 0.) + ahead * .25 + pole * (1.25 + .78 * q.y - .1 * q.x * q.x) * big + out_ * q.x * 1.24 * big + ahead * sin(wave) * .11 * q.x * big;
}`, /* glsl */ `
  int id = int(whom + .5); uvec4 who = who_(id, 0); vec4 s = seat_(id), r = vec4(who_(id, 1)) / 255.; float yaw = s.w; vec3 none, home = modelMatrix[3].xyz, at = flag_(position, r, yaw, .4 + .6 * uMood.y, uClock.x, vTurn), transformed = s.xyz + at, moved_ = at - flag_(position, r, yaw, .4 + .6 * uMoodWas.y, uClock.y, none);
  float cloth = floor(r.y * 3.99); vCard = (vec2(mod(cloth, 2.), 1. - floor(cloth * .5)) + vec2(position.x, position.y) * .97 + .015) * vec2(.5, .3125) + vec2(0., .375); vPole = position.z; light_(who, r, s, s.xyz + home + vec3(0., 2., 0.), normalize(cameraPosition - home - s.xyz)); vToSun = uLxAll[${LIT.sun}].xyz;`], [/* glsl */ `
varying vec2 vCard; flat varying vec3 vToSun; varying vec3 vTurn; varying float vPole; uniform sampler2D uCloths;`, /* glsl */ `
  // Sun shines through the cloth.
  vec3 n = normalize(vTurn); n *= sign(dot(n, vLamp.xyz) + 1e-4); float sun = dot(n, vToSun); diffuseColor.rgb = (vPole > .5 ? vec3(.5) : texture2D(uCloths, vec2(gl_FrontFacing ? vCard.x : floor(vCard.x * 2.) + .5 - vCard.x, vCard.y)).rgb) * shine_(n.y, max(sun, -.55 * sun), dot(n, vLamp.xyz), 1.);`]);
