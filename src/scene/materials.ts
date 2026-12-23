import * as THREE from 'three';

// All surfaces are drawn by a few shaders instead of picture files: that keeps the download small,
// and nothing repeats visibly however far you ride.

/** Shared by all shaders, changed once a frame. */
export const world = {
  time: { value: 0 },
  night: { value: 0 },
  wet: { value: 0 },
};

// Air: things fade into the colour of the horizon with distance.
THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  float airFade = 1.0 - exp( - vFogDepth * fogDensity );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, airFade );
#endif`;

export const NOISE = /* glsl */ `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03+17.; a *= .5; } return s; }
`;

function patch(m: THREE.MeshStandardMaterial, key: string, vertex: [string, string], fragment: [string, string, string], last = (s: string) => s) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: world.time, uNight: world.night, uWet: world.wet });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vertex[0]}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex[1]}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime, uNight, uWet;\n${NOISE}\n${fragment[0]}`)
      .replace('#include <color_fragment>', fragment[1])
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', fragment[2])
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += sGlow;');
    s.fragmentShader = last(s.fragmentShader);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

const SURFACE = /* glsl */ `
  float sRough = .95, sMetal = 0.; vec3 sGlow = vec3(0.);
  float kind = floor(vTint.a * 255. / 16. + .5), dist = length(vViewPosition);
  vec3 c = pow(vTint.rgb, vec3(2.2));
  float big = vnoise(vSpot * .09), fine = 1. - smoothstep(12., 45., dist);
  vec2 pp = fwidth(vGrid);
  if (kind < .5) { // asphalt: grain, patches, cracks, darker wheel tracks
    float grain = h21(floor(vSpot * 55.)) - .5;
    float patchy = vnoise(vSpot * .35) * .6 + big * .4;
    c *= .82 + patchy * .3 + grain * .22 * fine;
    float crack = abs(fbm(vSpot * 1.9 + 3.) - .47);
    c *= 1. - .3 * fine * (1. - smoothstep(.0, .006, crack)) * smoothstep(.55, .7, vnoise(vSpot * .16));
    float slab = step(.9, h21(floor(vGrid / vec2(6.5, 2.3)))); c *= 1. - .13 * slab;
    float track = abs(fract(vGrid.y / 3.4) - .5); c *= 1. - .07 * smoothstep(.12, .2, track) * (1. - smoothstep(.28, .36, track));
    sRough = mix(.92, .32 + .4 * smoothstep(.35, .6, patchy), uWet); c *= mix(1., .55, uWet);
  } else if (kind < 1.5) { // pavement slabs with joints
    vec2 g = abs(fract(vGrid / 1.5) - .5) * 1.5; float joint = smoothstep(.735 - pp.x, .745, g.x) + smoothstep(.735 - pp.y, .745, g.y);
    float each_ = h21(floor(vGrid / 1.5));
    c *= .86 + .13 * each_ + .1 * big + (h21(floor(vSpot * 40.)) - .5) * .08 * fine; c *= 1. - .42 * clamp(joint, 0., 1.) * (1. - smoothstep(10., 40., dist));
    sRough = mix(.9, .45, uWet); c *= mix(1., .7, uWet);
  } else if (kind > 8.5 && vGrid.x + (vnoise(vSpot * .22) - .5) * .5 > .5) { // open ground between city blocks: worn concrete
    vec2 g = abs(fract(vSpot / 3.2) - .5); float joint = step(.492, max(g.x, g.y)) * fine;
    c = vec3(.27, .262, .245) * (.72 + .5 * fbm(vSpot * .5) + .12 * h21(floor(vSpot / 3.2))) * (1. - .3 * joint) + (h21(floor(vSpot * 40.)) - .5) * .02 * fine;
    sRough = mix(.92, .45, uWet); c *= mix(1., .65, uWet);
  } else if (kind < 2.5 || kind > 8.5) { // grass
    float a = fbm(vSpot * .55), b = vnoise(vSpot * vec2(23., 19.));
    c *= .66 + .5 * a + .22 * big; c *= 1. + (b - .5) * .5 * fine; c = mix(c, c * vec3(1.25, 1.1, .6), smoothstep(.55, .8, vnoise(vSpot * .06 + 9.)) * .5);
    sRough = 1.;
  } else if (kind < 3.5 || kind > 7.5) { // earth and sand
    c *= .8 + .4 * fbm(vSpot * 1.3) + (h21(floor(vSpot * 30.)) - .5) * .12 * fine;
  } else if (kind < 4.5) { // paint, worn off here and there
    float worn = smoothstep(.62, .82, vnoise(vSpot * 5.) * .6 + vnoise(vSpot * 1.1) * .5); c = mix(c * .92, vec3(.09), worn * .55); sRough = .7;
  } else if (kind < 5.5) { // flat roofs
    c *= .82 + .3 * fbm(vSpot * .4) + (h21(floor(vSpot * 12.)) - .5) * .1 * fine;
  } else if (kind < 6.5) { // shingles
    float row = floor(vGrid.y / .28); float edge = smoothstep(.0, .25, fract(vGrid.y / .28)); float one = h21(vec2(floor(vGrid.x / .32 + .5 * mod(row, 2.)), row));
    float seen = 1. - smoothstep(.12, .5, pp.y); c *= mix(.9, (.72 + .34 * one) * (.7 + .3 * edge), seen); c *= .88 + .24 * big;
  } else c *= .86 + .24 * vnoise(vSpot * .5) + (h21(floor(vSpot * 40.)) - .5) * .06 * fine;
  diffuseColor.rgb = c;
`;

/** Ground, streets, pavements, paint and roofs. The kind of surface is in the colour's fourth byte. */
export function surface(step: number, side: THREE.Side = THREE.FrontSide) {
  const m = new THREE.MeshStandardMaterial({ side, envMapIntensity: 0.12 });
  // Layers that lie on top of each other are told apart by a small push toward the eye.
  if (step) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -step * 0.4, polygonOffsetUnits: -step * 6 });
  return patch(m, 'surface', [
    'attribute vec4 tint; attribute vec2 grid; varying vec4 vTint; varying vec2 vGrid; varying vec2 vSpot;',
    'vTint = tint; vGrid = grid; vSpot = (modelMatrix * vec4(position, 1.)).xz;',
  ], ['varying vec4 vTint; varying vec2 vGrid; varying vec2 vSpot;', SURFACE, '']);
}

/** Colours of awnings, shop fronts and doors. */
const AWNING = /* glsl */ `
vec3 awning(float r) { return r < .2 ? vec3(.02,.07,.05) : r < .4 ? vec3(.03,.045,.09) : r < .55 ? vec3(.2,.03,.02) : r < .7 ? vec3(.035,.035,.04) : r < .82 ? vec3(.42,.24,.04) : r < .92 ? vec3(.3,.28,.24) : vec3(.05,.13,.16); }`;
const FRONT = /* glsl */ `
  float sRough = .88, sMetal = 0.; vec3 sGlow = vec3(0.);
  float style = floor(vTint.a * 255. / 16. + .5), bay = vInfo.x, fh = vInfo.y, seed = fract(vInfo.z), shop = floor(vInfo.z), floors = vInfo.w;
  vec3 wall = pow(vTint.rgb, vec3(2.2));
  vec2 cell = floor(vGrid), f = fract(vGrid), pw = fwidth(vGrid), m = f * vec2(bay, fh);
  float dist = length(vViewPosition), r1 = h21(cell + seed * 91.), r2 = h21(cell * 1.7 + seed * 37. + 5.);
  float seen = 1. - smoothstep(.35, 1.1, max(pw.x, pw.y)), closeUp = 1. - smoothstep(14., 50., dist);
  float height = vGrid.y * fh, ground = step(height, fh) * step(0., height);
  vec2 lo = vec2(0.), hi = vec2(0.); float bars = 0., glass = 0., frame = 0.; vec3 trim = mix(vec3(.75), wall, .35); vec3 pane = vec3(.035, .05, .06);
  float grime = .84 + .2 * fbm(vec2(vGrid.x * bay, height) * .35 + seed * 50.);

  if (style < .5) { // small house: boards or plaster, windows with white frames
    float boards = step(.38, fract(seed * 13.7));
    wall *= 1. - .22 * boards * closeUp * smoothstep(.75, 1., fract(height / .17));
    float w = min(.36, .62 / bay); lo = vec2(.5 - w, .32); hi = vec2(.5 + w, .8); trim = vec3(.72, .71, .67); frame = .1;
    if (r1 > .74) hi = lo; if (cell.y < .5 && r1 < .16) { lo.y = .0; hi.y = .74; pane = awning(fract(seed * 53.)); }
  } else if (style < 1.5) { // brick, with sills and lintels
    vec2 b = vec2(vGrid.x * bay / .24, height / .078); b.x += .5 * mod(floor(b.y), 2.); vec2 bf = abs(fract(b) - .5);
    float mortar = max(smoothstep(.44, .5, bf.x), smoothstep(.36, .5, bf.y)) * closeUp * (1. - smoothstep(6., 16., dist) * .6);
    wall *= mix(1., .78 + .44 * h21(floor(b)), closeUp * .8); wall = mix(wall, vec3(.42, .39, .35), mortar * .6);
    float w = .27 + .06 * fract(seed * 7.); lo = vec2(.5 - w, .22); hi = vec2(.5 + w, .82); trim = vec3(.5, .47, .41); frame = .07;
    float lintel = step(lo.x - .05, f.x) * step(f.x, hi.x + .05) * (step(hi.y, f.y) * step(f.y, hi.y + .08) + step(lo.y - .05, f.y) * step(f.y, lo.y)); wall = mix(wall, trim, lintel * seen);
  } else if (style < 2.5) { // plaster or stone
    float w = .24 + .1 * fract(seed * 5.3); lo = vec2(.5 - w, .14 + .14 * step(.5, fract(seed * 3.1))); hi = vec2(.5 + w, .82); trim = wall * .8 + .1; frame = .08;
    if (fract(seed * 23.) > .55) { float sh = step(lo.y, f.y) * step(f.y, hi.y) * step(abs(f.x - .5), w + .13) * step(w, abs(f.x - .5)); wall = mix(wall, pow(vec3(.2 + .3 * fract(seed * 61.), .36, .34), vec3(2.2)), sh * seen * .85); }
    wall *= 1. - .14 * seen * step(.955, f.y);
  } else if (style < 3.5) { // glass from floor to floor
    lo = vec2(.03); hi = vec2(.97, .99); pane = pow(vTint.rgb, vec3(2.2)) * (.35 + .28 * r1 * seen); trim = vec3(.12, .13, .14); wall = trim; frame = 0.;
    if (f.y < .24) pane *= .6;
  } else if (style < 4.5) { // rows of windows
    lo = vec2(.0, .3); hi = vec2(1., .82); bars = 1.; frame = 0.; if (fract(vGrid.x * .5) < .03) hi = lo;
  } else if (style < 5.5) { // shed
    wall *= 1. - .16 * closeUp * step(.5, fract(vGrid.x * bay / .4)); lo = vec2(.3, .62); hi = vec2(.7, .82); if (r1 > .35) hi = lo;
  } else hi = lo;
  if (style > .5 && ground > .5 && style < 6.) {
    if (shop > .5) { lo = vec2(.05, .13); hi = vec2(.95, .72); pane = vec3(.05, .055, .055); frame = .04; bars = 0.; trim = awning(h21(vec2(floor(cell.x / 3.), seed)));
      wall = mix(wall, trim, step(.74, f.y) * step(f.y, .96) * seen); }
    else if (r2 < .2 && style < 3.) { lo = vec2(.32, .0); hi = vec2(.68, .72); pane = vec3(.05, .035, .025); }
  }
  if (height > floors * fh - .35 && style != 3. && style < 6.) { wall *= 1.12; }
  if (hi.x > lo.x && height > 0.) {
    vec2 e = pw * .6 + 1e-4; vec2 a = smoothstep(lo - e, lo + e, f) * (1. - smoothstep(hi - e, hi + e, f)); glass = a.x * a.y;
    vec2 fr = vec2(frame / bay, frame / fh); vec2 b = smoothstep(lo - fr - e, lo - fr + e, f) * (1. - smoothstep(hi + fr - e, hi + fr + e, f));
    wall = mix(wall, trim, b.x * b.y * (1. - glass) * step(.001, frame));
    vec2 q = (f - lo) / (hi - lo);
    if (style < 2.5 && shop * ground < .5) glass *= 1. - closeUp * max(1. - smoothstep(.015, .03, abs(q.y - .5)), style < 1.5 ? 0. : 1. - smoothstep(.02, .04, abs(q.x - .5)));
    if (bars > .5) glass *= 1. - .8 * seen * step(.94, fract(f.x * 4.));
    // The wall is thick: the top and one side of each window lie in its shadow. Some have curtains.
    float deep = max(smoothstep(.86, .9, q.y), smoothstep(.93, .96, q.x)) * step(style, 2.5); pane *= 1. - .7 * deep;
    if (style < 3. && r2 > .45 && shop * ground < .5) pane = mix(pane, vec3(.4, .38, .33) * (.5 + .5 * r1), .55 * step(1. - r1 * .75, q.y));
  }
  float mean = glass; if (seen < 1. && hi.x > lo.x && height > 0.) mean = mix((hi.x - lo.x) * (hi.y - lo.y), glass, seen);
  glass = mean;
  wall *= grime * (.72 + .28 * smoothstep(-.5, 3.5, height));
  diffuseColor.rgb = mix(wall, pane, glass);
  sRough = mix(.9, style > 2.5 ? .08 : .14, glass); sMetal = glass * (style > 2.5 && style < 3.5 ? .72 : .28);
  float lit = step(1. - (style > 2.5 ? .42 : .3) - shop * ground * .7, r1 * .98 + .01);
  sGlow = glass * lit * uNight * mix(vec3(1., .62, .3), vec3(.85, .92, 1.), step(.7, r2) * step(2.5, style)) * (.22 + r2 * .4) * (shop * ground > .5 ? 1.5 : 1.)
    * (1. - .55 * seen * vnoise(vec2(vGrid.x * bay * 1.7, height * 1.3) + seed * 40.)) * (.65 + .5 * f.y);
`;

/** House fronts. */
export function front() {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, envMapIntensity: 1 });
  return patch(m, 'front', [
    'attribute vec4 tint; attribute vec2 grid; attribute vec4 info; varying vec4 vTint; varying vec2 vGrid; flat varying vec4 vInfo;',
    'vTint = tint; vGrid = grid; vInfo = info;',
  ], [`varying vec4 vTint; varying vec2 vGrid; flat varying vec4 vInfo;\n${AWNING}`, FRONT, '']);
}

const RIPPLES = /* glsl */ `
  { float d = length(vViewPosition); vec2 p = vSpot; float t = uTime;
    vec2 g = vec2(vnoise(p*.5+vec2(t*.5,t*.2)) - vnoise(p*.5+vec2(.6+t*.5,t*.2)), vnoise(p*.5+vec2(t*.5,t*.2)) - vnoise(p*.5+vec2(t*.5,.6+t*.2)));
    g += .6 * (vec2(vnoise(p*1.7-vec2(t*.7,0.)), vnoise(p*1.7+vec2(9.,t*.8))) - .5) * (1. - smoothstep(20., 160., d));
    normal = normalize(normal + (viewMatrix * vec4(g.x, 0., g.y, 0.)).xyz * .28 / (1. + d * .004)); }`;

/** The colour of open water: deep from above, the sky at a low angle. Near and far water share it, so no edge shows between them. */
export const WATER_COLOUR = /* glsl */ `
vec3 waterColour(float down, vec3 air) { return mix(vec3(.05, .13, .155) * (air.r + air.g + air.b) * .42, air * .74, pow(1. - clamp(down, 0., 1.), 3.2)); }`;
export function water() {
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -14 });
  const shaded = (s: string) => s.replace('#include <opaque_fragment>', `outgoingLight = waterColour(dot(normalize(vViewPosition), normal), fogColor) + reflectedLight.directSpecular * .8;\n#include <opaque_fragment>`);
  return patch(m, 'water', [
    'attribute vec4 tint; varying vec4 vTint; varying vec2 vSpot;', 'vTint = tint; vSpot = (modelMatrix * vec4(position, 1.)).xz;',
  ], [`varying vec4 vTint; varying vec2 vSpot;\n${WATER_COLOUR}`, 'float sRough = .2, sMetal = 0.; vec3 sGlow = vec3(0.);', RIPPLES], shaded);
}
