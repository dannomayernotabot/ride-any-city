import * as THREE from 'three';
import { patch, world } from './materials';
import { lights, READABLE } from './readable';

// What the rider wears, all in one material: jacket, trousers and shoes after the picture of the scan, and the helmet, gloves and pack that tools/rider.mjs adds.

/** The openings in the helmet: how far from the middle, from where to where along it, half as wide. The same numbers as in tools/rider.mjs. */
const SLOTS = [[0, -0.1, -0.03, 0.0085], [0, 0, 0.095, 0.0085], [0.036, -0.085, -0.012, 0.0085], [0.034, 0.018, 0.1, 0.008], [0.069, -0.062, 0.004, 0.008], [0.064, 0.03, 0.085, 0.0075]];

const SHAPES = /* glsl */ `
/** How far the wind lifts loose cloth: ripples that run from the front to the back. */
float ripple_(vec3 p, float t) { return sin(p.y * 34. + p.z * 21. + t * 23. + sin(p.x * 17. + t * 9.) * 1.6) * .6 + sin(p.y * 61. - p.x * 43. + t * 37.) * .4; }`;
const HELMET = /* glsl */ `
/** How far a point on the shell is from the edge of the nearest opening, below zero inside. */
float slot_(vec3 p) {
  p -= vec3(0., 1.735, -.026); float x = abs(p.x) / (1. + .12 * smoothstep(.03, .1, abs(p.z))), d = 9.;
  vec4 s[${SLOTS.length}] = vec4[${SLOTS.length}](${SLOTS.map((s) => `vec4(${s.map((v) => v.toFixed(4)).join()})`).join()});
  for (int i = 0; i < ${SLOTS.length}; i++) d = min(d, length(vec2(x - s[i].x, max(max(s[i].y - p.z, p.z - s[i].z), 0.))) - s[i].w);
  return max(d, .03 - p.y);
}`;

/** wind: how hard it blows, from 0 to 1. */
export function cloth(map: THREE.Texture, wind: THREE.IUniform): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: 0.9, alphaToCoverage: true, side: THREE.DoubleSide });
  return patch(m, 'cyclist', [`attribute float part, loose; varying float vPart, vLoose; varying vec3 vAt; varying vec2 vPic; uniform float uWind, uTime; ${SHAPES}`, 'vPart = part; vLoose = loose; vAt = position; vPic = uv; transformed += normal * loose * uWind * (.004 + .0075 * ripple_(position, uTime));'],
    [`varying float vPart, vLoose; varying vec3 vAt; varying vec2 vPic; uniform sampler2D uPic; uniform float uWind; ${SHAPES} ${HELMET}`, /* glsl */ `
    float sRough = .8, sMetal = 0., part = floor(vPart + .5), away = length(vViewPosition), near_ = 1. - smoothstep(1.5, 6., away), bump = 0., gloss = 0.; vec3 sGlow = vec3(0.), c, atX = dFdx(vAt), atY = dFdy(vAt); vec4 texel = vec4(1.); diffuseColor.a = 1.;
    vec2 dx = dFdx(vPic), dy = dFdy(vPic); if (part < 5.5 || part > 12.5) texel = texture2D(uPic, vPic); c = texel.rgb; float lum = grey(c);
    if (part == 0.) { float most = max(c.r, max(c.g, c.b)), sat = (most - min(c.r, min(c.g, c.b))) / max(most, .001); c = mix(c, vec3(.05, .056, .066) * (.6 + lum * 1.4), smoothstep(.3, .55, sat)); }
    else if (part == 1.) { c = vec3(.6, .245, .016) * pow(clamp(lum / .0242, .05, 2.1), .6); sRough = .5; bump = .019; } // no brighter, or the teeth of the zip look like a string of lamps
    else if (part == 2.) { c = vec3(.03, .038, .052) * pow(clamp(lum / .0301, .05, 3.2), .8); sRough = .86; bump = .009; }
    else if (part == 13.) { c *= vec3(.62, .6, .56); bump = .004; sRough = .95; }
    else if (part == 3.) { sRough = .52; bump = .0015; }
    else if (part == 4.) { float a = texel.a * (1. + min(away * .03, .6)); diffuseColor.a = clamp((a - .45) / max(fwidth(a), .08) + .5, 0., 1.); if (diffuseColor.a < .02) discard; sRough = .5; c *= 1.3; }
    else if (part == 5.) { float a = vnoise(vAt.xy * 700. + vAt.z * 500.); c = vec3(.028, .017, .011) * (.75 + .5 * a) * (.7 + .8 * smoothstep(.02, .5, lum)); sRough = .5 + .2 * a; bump = .002; }
    else if (part == 6.) { c = vec3(.62, .585, .5) * (.97 + .05 * vnoise(vAt.xz * 50.)); sRough = .36; float d = slot_(vAt), e = max(fwidth(d), .0003), hole = 1. - smoothstep(-e, e, d); c = mix(c, vec3(.006), hole); sRough = mix(sRough, .9, hole); gloss = .5 * (1. - hole); }
    else if (part == 7.) { c = vec3(.012); sRough = .9; }
    else if (part == 8.) { vec2 q = abs(vAt.x) > .149 ? vAt.zy : vAt.xy, t = abs(fract(q * 380.) - .5), e = fwidth(q) * 380.; c = vec3(.026, .038, .045) * (.84 + (.6 * t.x * t.y * 4. - .15) * (1. - smoothstep(.15, .45, max(e.x, e.y))) + .2 * vnoise(q * 14.) + .12 * vnoise(q * 47.)); sRough = .62; }
    else if (part == 9.) { c = vec3(.014) * (.8 + .5 * abs(fract(vAt.y * 420.) - .5) * near_); sRough = .8; }
    else if (part == 10.) { c = vec3(.018); sRough = .38; }
    else if (part == 11.) { vec2 g = abs(fract(vAt.xy * 260.) - .5); c = vec3(.4, .41, .4) * (.8 + .3 * max(g.x, g.y) * near_); sRough = .3; sGlow = vec3(.5, .52, .55) * uNight * .45; }
    else if (part == 12.) { c = vec3(.35, .01, .008); sRough = .2; sGlow = vec3(1., .03, .012) * (.2 + (3.4 * uNight + .35) * (.35 + .65 * smoothstep(-.2, .4, sin(uTime * 7.)))); }
    if (part == 1. || part == 8.) { // rain stands on the coating in beads
      vec2 q = part == 8. ? vAt.xy * 130. : vPic * 420., i = floor(q); vec2 f = fract(q) - .5 - (vec2(h21(i), h21(i + 7.)) - .5) * .5; float bead = (1. - smoothstep(.1, .28, length(f))) * step(.45, h21(i + 3.)) * uWet * near_; sRough = mix(mix(sRough, sRough * .72, uWet), .08, bead); c *= 1. - .22 * uWet; gloss = max(gloss, bead * .8); }
    diffuseColor.rgb = c;`, /* glsl */ `
    if (!gl_FrontFacing) { normal = -normal; if (part != 4.) diffuseColor.rgb *= .45; }
    { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec2 d = vec2(0.);
      // Folds, seams and pores: where the picture is darker, the cloth lies a little deeper.
      if (bump > 0. && away < 16.) { float h = sqrt(lum); d += vec2(sqrt(grey(texture2D(uPic, vPic + dx).rgb)) - h, sqrt(grey(texture2D(uPic, vPic + dy).rgb)) - h) * bump * (1. - away / 16.); }
      if (vLoose > .02 && uWind > .02) { float h = ripple_(vAt, uTime); d += vec2(ripple_(vAt + atX, uTime) - h, ripple_(vAt + atY, uTime) - h) * vLoose * uWind * .0068; }
      if (part == 6.) d -= vec2((1. - smoothstep(-.003, .005, slot_(vAt + atX))), (1. - smoothstep(-.003, .005, slot_(vAt + atY)))) * .005 - (1. - smoothstep(-.003, .005, slot_(vAt))) * .005;
      if (part == 8.) { vec3 k = vec3(21., 30., 17.), a = vAt * k, u = (vAt + atX) * k, v = (vAt + atY) * k; float h = vnoise(a.xy + a.z); d += vec2(vnoise(u.xy + u.z) - h, vnoise(v.xy + v.z) - h) * .006; }
      normal = normalize(abs(det) * normal - sign(det) * (d.x * r1 + d.y * r2)); }
    if (gloss > 0.) { vec3 vw = normalize(vViewPosition), rw = normalize((vec4(reflect(-vw, normal), 0.) * viewMatrix).xyz); sGlow += street_(rw) * gloss * mix(.05, .5, pow(1. - max(dot(vw, normal), 0.), 4.)); }`],
    // Light gets a little way into skin and comes out red.
    (s) => lights(s).replace('#include <opaque_fragment>', `if (part == 3.) outgoingLight += diffuseColor.rgb * vec3(.055, .012, .006) * max(0., 1. - abs(dot(normal, normalize(vViewPosition)))) * grey(outgoingLight) * 6.;\n#include <opaque_fragment>`),
    { uPic: { value: map }, uWind: wind, uTime: world.time, ...READABLE });
}
