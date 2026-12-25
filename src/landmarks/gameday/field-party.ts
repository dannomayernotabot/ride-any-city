import * as THREE from 'three';
import { back, moving } from '../../scene/film/marks';
import { patch } from '../../scene/materials';

// After a touchdown: paper from cannons along the field, rockets over the roof, and white jets behind the end line. Where each
// piece is at a time is worked out in the shader. Between parties nothing of it is drawn.

const LONG = 15;
const PIECE = /* glsl */ `
attribute vec4 seed; uniform float uAge, uWas, uBig; varying vec3 vDye; varying float vHot;
/** Where a piece is at an age. The second number says how large it is just now. */
vec4 piece_(float t) {
  if (seed.w > .74) { // a rocket: it bursts, and its sparks fall and go out
    float b = floor(seed.x * 9.), r = (seed.w - .74) / .26, a = t - .25 - b * .62 - .3 * fract(b * .37); if (uBig < .5 && b > 2.5) return vec4(0., -50., 0., 0.); if (a < 0. || a > 2.3) return vec4(0., -50., 0., 0.);
    float side = mod(b, 3.) - 1., wide = 15. + 7. * fract(b * .71), h = seed.y * 6.2832, c = seed.z * 2. - 1., s = sqrt(1. - c * c); vec3 from = vec3(side * 84., side == 0. ? 88. : 82. + 6. * fract(b * .53), side == 0. ? -106. : -30. + 60. * fract(b * .29));
    return vec4(from + vec3(cos(h) * s, c, sin(h) * s) * wide * (.8 + .2 * r) * (1. - exp(-2.1 * a)) - vec3(0., 1.9 * a * a, 0.), smoothstep(2.3, .9, a) * (.7 + .5 * sin(a * 40. + seed.x * 90.) * smoothstep(1., 2., a)));
  }
  float n = floor(seed.x * 14.), side = mod(n, 2.) * 2. - 1., row = floor(n * .5), wait = .15 + .5 * seed.y + (seed.z > .6 ? 1.5 : 0.), a = t - wait; if (a < 0.) return vec4(0., -50., 0., 0.);
  float turn = (fract(seed.x * 14.) - .5) * 2.4, v = 14. + 34. * sqrt(fract(seed.y * 17.3)), lift = .72 + .6 * fract(seed.z * 7.1), k = 1.15, gone = (1. - exp(-k * a)) / k; vec3 from = vec3(side * 27.2, .6, (row - 3.) * 16.), go = vec3(-side * cos(turn) * cos(lift), sin(lift), sin(turn) * cos(lift)) * v;
  vec3 p = from + go * gone + vec3(.7 * sin(a * .7 + seed.x * 40.) + a * .35, -(1.5 + 1.1 * seed.z) * (a - gone), .7 * cos(a * .8 + seed.y * 40.)); p.y = max(p.y, .12); return vec4(p, smoothstep(${LONG}., ${LONG - 2}., t + seed.y));
}`;
const MOVE = /* glsl */ `
  vec4 now_ = piece_(uAge), was_ = piece_(uWas); vec3 moved_ = was_.w > 0. && now_.w > 0. ? now_.xyz - was_.xyz : vec3(0.); vHot = step(.74, seed.w);
  float far_ = length(cameraPosition - (modelMatrix * vec4(now_.xyz, 1.)).xyz), a1 = uAge * (3. + 5. * seed.y) + seed.x * 40., a2 = uAge * (2. + 4. * seed.z) + seed.y * 40.; if (now_.y < .13) { a1 = seed.x * 6.; a2 = 1.5708; }
  vec3 r_ = vec3(cos(a1), 0., sin(a1)), u_ = vec3(-sin(a1) * sin(a2), cos(a2), cos(a1) * sin(a2)); vec2 size_ = max(vec2(.065, .11), vec2(.0011, .0016) * far_) * step(fract(seed.x * 53.7), clamp(90. / far_, .3, 1.)); // from far off fewer pieces are left, not larger ones
  if (vHot > .5) { r_ = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); u_ = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); size_ = vec2(max(.11, .0013 * far_)); }
  transformed = now_.xyz + (r_ * position.x * size_.x + u_ * position.y * size_.y) * now_.w; vNormal = normalize(normalMatrix * (vHot > .5 ? vec3(0., 1., 0.) : cross(r_, u_)));
  float d_ = fract(seed.x * 91.7 + seed.z * 13.); vDye = d_ < .42 ? vec3(.2, .62, .03) : d_ < .64 ? vec3(.02, .09, .32) : d_ < .92 ? vec3(.85, .87, .87) : vec3(.36, .4, .43); if (vHot > .5) vDye = mod(floor(seed.x * 9.), 2.) < .5 ? vec3(.35, 1., .08) : vec3(.55, .75, 1.);
`;
const SMOKE = /* glsl */ `
attribute vec4 seed; uniform float uAge, uEnd; varying vec3 vPuff; varying float vThick;`;
const RISE = /* glsl */ `
  float jet_ = floor(seed.x * 14.), a_ = uAge - seed.y * 1.5, up_ = 1. - exp(-2.6 * max(a_, 0.)), wide_ = (.45 + 2.6 * up_ + .5 * max(a_, 0.)) * step(0., a_); vThick = a_ < 0. ? 0. : (.95 - .5 * up_) * exp(-1.9 * max(a_ - .2, 0.)) * smoothstep(0., .05, a_) * smoothstep(2.6, 1.6, a_);
  vec3 r_ = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u_ = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  transformed = vec3((jet_ - 3.5) * 5.6 + (seed.z - .5) * 1.3 * up_ + .5 * a_, .2 + 9.5 * up_ * (.7 + .5 * seed.w), uEnd * 58.4 + (seed.w - .5) * 1.3 * up_) + (r_ * position.x + u_ * position.y) * wide_; vPuff = vec3(position.xy, seed.x * 60.); vNormal = normalize(normalMatrix * vec3(0., 1., 0.));
`;

export function party(small: boolean): { group: THREE.Group; go(big: boolean, end: number): void; update(dt: number): void } {
  const quad = (n: number) => {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, Math.random), 4)); g.instanceCount = n; return g;
  };
  const age = { value: 0 }, was = { value: 0 }, big = { value: 1 }, end = { value: 1 }, group = new THREE.Group(); let on = false;
  const paper = moving(patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), 'gamepaper', [PIECE, MOVE], ['varying vec3 vDye; varying float vHot;', 'float sRough = .6, sMetal = 0.; vec3 sGlow = vHot > .5 ? vDye * 14. : vDye * (uSunColour * .35 + .25 + uNight * .5); /* the sun shines through paper */ diffuseColor.rgb = vHot > .5 ? vec3(0.) : vDye;', ''], undefined, { uAge: age, uWas: was, uBig: big, ...back }));
  const smoke = patch(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false }), 'gamesmoke', [SMOKE, RISE], ['varying vec3 vPuff; varying float vThick;', /* glsl */ `
    float r_ = length(vPuff.xy), body_ = 1. - smoothstep(.15, 1., r_ + (vnoise(vPuff.xy * 2.6 + vPuff.z) - .5) * .7), sRough = 1., sMetal = 0.; diffuseColor = vec4(vec3(.93, .95, .97), body_ * vThick); if (diffuseColor.a < .004) discard; vec3 sGlow = mix(vec3(.24, .27, .31), vec3(.6, .72, .75) * .5, uNight); // steam is white in any light`, ''], undefined, { uAge: age, uEnd: end });
  for (const [m, n] of [[paper, small ? 1500 : 5200], [smoke, small ? 40 : 120]] as const) { const o = new THREE.Mesh(quad(n), m); o.frustumCulled = false; o.visible = false; group.add(o); }
  group.children[1].renderOrder = 5;
  return { group, go(all, z) { on = true; age.value = was.value = 0; big.value = all ? 1 : 0; end.value = z; }, update(dt) {
    was.value = age.value; if (on) { age.value += dt; if (age.value > LONG) on = false; }
    group.children[0].visible = on; group.children[1].visible = on && age.value < 4.4;
  } };
}
