import * as THREE from 'three';
import { patch } from '../../scene/materials';
import { DIGIT, HIGH, INK, NORTH, SOUTH, type Spot, WIDE, WING } from './field-ink';
import { TUNNEL } from './types';

// The turf. All lines are worked out in the shader, so they are as wide as the rules say and sharp at any distance; words,
// numbers and the wings come from the one picture of field-ink.ts. The blades are a small tile that is drawn here.

/** One tile of blades: how they lean (red, green) and how bright they are (blue). Blades that leave it on one side come back on the other. */
function* pile(small: boolean): Generator<void, THREE.CanvasTexture> {
  const n = small ? 256 : 512, canvas = document.createElement('canvas'); canvas.width = canvas.height = n;
  const g = canvas.getContext('2d')!; g.fillStyle = 'rgb(128,128,26)'; g.fillRect(0, 0, n, n); g.lineCap = 'butt';
  let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const many = small ? 3000 : 9000;
  for (let i = 0; i < many; i++) {
    // Those that are drawn last stand highest and are the brightest.
    const x = r() * n, y = r() * n, up = i / many, a = -Math.PI / 2 + (r() - 0.5) * 2.1, long = (small ? 8 : 14) + r() * (small ? 7 : 13), u = Math.cos(a) * long, v = Math.sin(a) * long, tone = 60 + 120 * up + 50 * r(), lean = 128 + 90 * Math.cos(a), back = 128 + 62 * Math.sin(a);
    for (const p of x + u < 0 ? [0, n] : x + u > n ? [0, -n] : [0]) for (const q of y + v < 0 ? [0, n] : [0]) {
      g.lineWidth = (small ? 1.6 : 3) * (0.75 + 0.5 * r()); g.strokeStyle = `rgb(${lean | 0},${back | 0},${(tone * 0.6) | 0})`; g.beginPath(); g.moveTo(x + p, y + q); g.lineTo(x + p + u * 0.55, y + q + v * 0.55); g.stroke();
      g.strokeStyle = `rgb(${lean | 0},${back | 0},${tone | 0})`; g.beginPath(); g.moveTo(x + p + u * 0.5, y + q + v * 0.5); g.lineTo(x + p + u, y + q + v); g.stroke();
    }
    if (i % 600 === 599) yield;
  }
  const map = new THREE.CanvasTexture(canvas); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4;
  map.onUpdate = () => { map.onUpdate = null; canvas.width = canvas.height = 1; };
  return map;
}

/** The part of the picture for a word, as where it begins and how much of the picture it takes. */
const uv = ({ x, y, w, h }: Spot) => `vec4(${(x / WIDE).toFixed(6)}, ${(y / HIGH).toFixed(6)}, ${(w / WIDE).toFixed(6)}, ${(h / HIGH).toFixed(6)})`;
const PAINT = /* glsl */ `
${INK}
varying vec3 vAt; varying float vHall; uniform sampler2D uPile;
/** How much of a point of the screen a line covers. d: how far its middle is, w: half its width, f: how wide the point is. */
float line_(float d, float w, float f) { f = max(f, 1e-4); return (clamp(d + w, -.5 * f, .5 * f) - clamp(d - w, -.5 * f, .5 * f)) / f; }
/** The same for lines that come again and again. */
float lines_(float d, float each, float w, float f) { f = min(f, each); return line_(mod(d + each * .5, each) - each * .5, w, f); }
/** Where a word is written. q: 0 to 1 across and down. x: how the place in the picture changes with x and z of the field. */
struct Word { vec2 uv; mat2 way; float on; float what; };
Word word_(vec4 spot, vec2 q, vec2 right, vec2 down, float what) { Word o; vec2 a = step(vec2(0.), q) * step(q, vec2(1.)); o.on = a.x * a.y; o.uv = spot.xy + clamp(q, 0., 1.) * spot.zw; o.way = mat2(right.x * spot.z, down.x * spot.w, right.y * spot.z, down.y * spot.w); o.what = what; return o; }
`;
const M = (v: number) => v.toFixed(4);
const YARD = 0.9144, CHALK = 0.0508, SIDE = 24.384, GOAL = 45.72, END = 54.864, HASH = 2.8194, RIM = 1.8288;
const GROUND = /* glsl */ `
  vec2 p = vAt.xz, P = abs(p), gx = dFdx(p), gy = dFdy(p), e = max(sqrt(gx * gx + gy * gy), 1e-4); float dist = length(vViewPosition), away_ = max(e.x, e.y);
  float sRough = .9, sMetal = 0.; vec3 sGlow = vec3(0.); vec2 lean_ = vec2(0.);
  vec2 r4 = p / vec2(35., 66.); r4 *= r4; r4 *= r4; float rim = sqrt(sqrt(r4.x + r4.y)), hall = vHall;
  // The blades lean to the other side every five yards, so from one end a band is bright and from the other it is dark.
  float bandF = min(e.y, 4.5), s = clamp((abs(mod(p.y + 2.286, 9.144) - 4.572) - 2.286) / (bandF * .7 + .02), -1., 1.); vec3 V = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz);
  float nearby = 1. - smoothstep(.004, .03, away_); vec3 blade = vec3(.5, .5, .42);
  if (away_ < .03) { vec2 t = vec2(p.x, p.y * (s < 0. ? -1. : 1.)) * 1.25; blade = textureGrad(uPile, t, gx * 1.25, gy * 1.25).rgb; vec3 b = textureGrad(uPile, t.yx * .73 + .3, gx.yx * .91, gy.yx * .91).rgb; blade = mix(blade, b, .35); lean_ = (blade.xy * 2. - 1.) * vec2(1., s < 0. ? -1. : 1.); }
  float big = vnoise(p * .11 + 4.), mid = away_ < .4 ? mix(vnoise(p * .9), .5, smoothstep(.2, .4, away_)) : .5, worn = smoothstep(9., 2., P.x) * smoothstep(52., 30., P.y) * (.5 + .5 * mid), pile_ = mix(.5, blade.z, nearby * .9 + .1);
  vec3 green = mix(vec3(.074, .148, .034), vec3(.098, .186, .044), .5 + .5 * s); green = mix(green, vec3(.12, .165, .058), .35 * worn);
  green *= (.82 + .2 * big + .12 * mid) * (1. + s * .2 * V.z) * (1. + .22 * (1. - abs(V.y)) * (1. - abs(V.y)));

  float inX = line_(p.x, ${M(SIDE)}, e.x), inZ = line_(p.y, ${M(GOAL)}, e.y), all = line_(p.y, ${M(END)}, e.y) * inX, edge_ = line_(p.x, ${M(SIDE + RIM)}, e.x) * line_(p.y, ${M(END + RIM)}, e.y);
  float white = lines_(p.y, ${M(5 * YARD)}, ${M(CHALK)}, e.y) * inX * inZ; // every five yards
  float tick = lines_(p.y, ${M(YARD)}, ${M(CHALK)}, e.y) * inZ; // each yard: at the hash marks and at the sidelines
  white = max(white, tick * (line_(P.x - ${M(HASH + 0.3048)}, .3048, e.x) + line_(P.x - ${M(SIDE - 0.1016 - 0.3048)}, .3048, e.x)));
  white = max(white, line_(P.x - ${M(HASH)}, ${M(CHALK)}, e.x) * lines_(p.y, ${M(5 * YARD)}, .3048, e.y) * inZ);
  white = max(white, line_(P.y - ${M(GOAL + 0.1016)}, .1016, e.y) * inX);
  white = max(white, line_(P.y - ${M(GOAL - 2 * YARD)}, ${M(CHALK)}, e.y) * line_(p.x, ${M(YARD / 2)}, e.x)); // from here after a touchdown
  white = max(white, line_(P.y - ${M(GOAL - 15 * YARD)}, .16, e.y) * line_(p.x, .05, e.x));
  white = clamp(white + edge_ - all, 0., 1.);

  // The words: at most one of them at any place.
  Word w; w.on = 0.; w.uv = vec2(0.); w.way = mat2(0.); w.what = 0.; float side = sign(p.x), up = 13.411 - P.x, yard = floor(p.y / 9.144 + .5), along = (p.y - yard * 9.144) * -side, mark = 0.;
  float zone = clamp(all - inZ * inX, 0., 1.);
  if (P.y > ${M(GOAL)} && P.x < 23.) { float n = p.y < 0. ? 1. : -1.; w = word_(p.y < 0. ? ${uv(NORTH)} : ${uv(SOUTH)}, vec2(p.x * n / 45.6 + .5, 1. - (P.y - 46.95) / 7.), vec2(n / 45.6, 0.), vec2(0., n / 7.), 1.); }
  else if (up > -.5 && up < 2.4 && abs(yard) < 4.5) {
    float left = step(along, 0.), n = left > .5 ? 5. - abs(yard) : 0., x = along + (left > .5 ? .93 : -.93), high = ${M((1.8288 * DIGIT.h) / DIGIT.high)}, top = 1.8288 + (high - 1.8288) * .5;
    vec4 spot = ${uv({ ...DIGIT, x: 0 })}; spot.x += n * spot.z; w = word_(spot, vec2(x / 1.52 + .5, (top - up) / high), vec2(0., -side / 1.52), vec2(side / high, 0.), 2.);
    float to = sign(yard) * -side, a = along * to - 1.95; if (abs(yard) > .5) mark = line_(up - 1.12, .24 * clamp(1. - a / .92, 0., 1.), e.x) * step(0., a) * step(a, .92);
  } else if (P.x < 5.6 && P.y < 13.2) {
    if (P.y < 2.8) { vec4 spot = ${uv({ ...DIGIT, x: DIGIT.w })}; spot.x += step(0., p.y) * spot.z; w = word_(spot, vec2((P.y - 1.32) * sign(p.y) / 3. + .5, .5 - p.x / 5.6), vec2(0., 1. / 3.), vec2(-1. / 5.6, 0.), 3.); }
    else w = word_(${uv(WING)}, vec2((P.y - 2.5) / 10.6, .5 - (p.x - .2) / 9.3), vec2(0., sign(p.y) / 10.6), vec2(-1. / 9.3, 0.), 4.);
  } else if (P.x > 28. && P.x < 31.6 && P.y > 25. && P.y < 43.) {
    float n = side; w = word_(p.y * side > 0. ? ${uv(NORTH)} : ${uv(SOUTH)}, vec2((P.y - 34.) * sign(p.y) * n / 17.6 + .5, .5 - (P.x - 29.75) / 2.7), vec2(0., n / 17.6), vec2(-side / 2.7, 0.), 5.);
  }
  vec2 k = vec2(0.); if (w.on > .5) k = inkAt(w.uv, w.way * gx, w.way * gy);

  const vec3 NAVY = vec3(.006, .02, .058), LIME = vec3(.17, .49, .026), CHALKY = vec3(.76, .77, .74);
  vec3 c = green; float dye = 0.; // dye: how much of the green is painted over
  // The end zones are navy, with rows of small feathers that can be seen only against the light.
  float feather = step(.5, fract(p.x / 1.9 + abs(fract(P.y / 1.9) - .5) * .9)); vec3 zoneC = NAVY * (1. + .4 * feather * smoothstep(.5, .1, away_)); c = mix(c, zoneC, zone); dye = zone;
  if (P.x > 26. || P.y > 55.) { // beside the field
  float bench = line_(P.x - 29.75, 2.05, e.x) * line_(p.y, 23.5, e.y), benchIn = line_(P.x - 29.75, 1.93, e.x) * line_(p.y, 23.38, e.y); c = mix(c, CHALKY, bench); c = mix(c, NAVY * 1.25, benchIn); dye = max(dye, bench);
  float dash = line_(P.x - 27.05, .05, e.x) * lines_(p.y, 1.8288, .457, e.y) * line_(p.y, 56., e.y); c = mix(c, vec3(.78, .56, .05), dash); dye = max(dye, dash);
  float ring = smoothstep(-.5, .5, (rim - .945) * 35. / (away_ + .02)), seam = line_((rim - .945) * 35., .09, away_); c = mix(c, vec3(.022, .032, .05) * (.8 + .4 * mid), ring); c = mix(c, LIME, seam); dye = max(dye, max(ring, seam));
  }
  if (w.on > .5) {
    vec3 a = CHALKY, b = LIME; if (w.what == 2.) { b = a; k.y = k.x; } if (w.what == 3.) b = NAVY; if (w.what == 5.) b = NAVY;
    if (w.what == 4.) { vec3 both = NAVY * 1.3; c = c * (1. - k.x) * (1. - k.y) + both * k.x * k.y + CHALKY * (1. - k.x) * k.y + LIME * k.x * (1. - k.y); dye = max(dye, max(k.x, k.y)); }
    else { c = mix(mix(c, b, k.y), a, k.x); dye = max(dye, k.y); }
  }
  white = max(white, mark); if (w.what == 4. || w.what == 3.) white *= 1. - max(k.x, k.y);
  c = mix(c, CHALKY * (.92 + .1 * mid), white); dye = max(dye, white);
  if (hall > .5) { // the way in, laid with rubber
    float x = p.x - ${M((TUNNEL.from + TUNNEL.to) / 2)}, arrow = lines_(p.y + abs(x) * .8, 6., .42, e.y + e.x) * line_(x, 2.1, e.x); c = vec3(.026, .032, .044) * (.8 + .4 * vnoise(p * 7.)); c = mix(c, LIME, arrow * .85); c = mix(c, CHALKY, line_(abs(x) - 4.7, .06, e.x)); dye = 1.;
  }
  // Paint covers the tips of the blades. Between them it is dark.
  float deep = mix(1., .34 + 1.32 * pile_, nearby * (1. - .5 * dye) * (1. - hall)); c *= deep;
  c *= 1. - .3 * uWet; sRough = mix(mix(.93, .8, dye), .5, uWet * .8);
  // Rows of lamps under both roofs shine across the field, on a grey day too. Each blade has a bright and a dark side for them.
  vec3 n_ = normalize(vec3(lean_.x * nearby, 1.5, lean_.y * nearby)), east = normalize(vec3(54. - p.x, 52., 0.)), west = normalize(vec3(-54. - p.x, 52., 0.)); vec2 g2 = max(vec2(dot(n_, normalize(east + V)), dot(n_, normalize(west + V))), 0.); g2 *= g2; g2 *= g2; g2 *= g2; g2 *= g2; float gleam = g2.x + g2.y;
  sGlow = (c * .66 * (max(dot(n_, east), 0.) + max(dot(n_, west), 0.)) + (.012 + .05 * uWet) * gleam) * .42 * vec3(.94, 1., 1.05) * (1.05 - .4 * smoothstep(.5, 1.05, rim)) * (1. - .75 * hall);
  diffuseColor.rgb = c; lean_ *= nearby * (1. - hall);
`;

/** The turf up to the wall of the stands, and the floor of the way in. */
export function* turf(map: THREE.Texture, small: boolean, ground: (x: number, z: number) => number): Generator<void, { mesh: THREE.Mesh; close(): void }> {
  const blades = yield* pile(small), at: number[] = [0, 0.092, 0], index: number[] = [], n = 48;
  for (let j = 0; j < n; j++) {
    const a = (j * Math.PI * 2) / n, u = Math.cos(a), v = Math.sin(a), d = (u ** 4 + v ** 4) ** 0.25; at.push((u / d) * 35, 0.092, (v / d) * 66); index.push(0, 1 + ((j + 1) % n), 1 + j);
  }
  const from = at.length / 3, rows = 16, k = (i: number) => TUNNEL.turf + 2.2 + ((TUNNEL.wall - TUNNEL.turf - 2.2) * i) / rows;
  for (let i = 0; i <= rows; i++) for (const x of [TUNNEL.from, TUNNEL.to]) at.push(x, k(i) > TUNNEL.turf - 3 ? 0.088 : ground(x, k(i)) + 0.05, k(i));
  for (let i = 0; i < rows; i++) { const q = from + i * 2; index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('hall', new THREE.Float32BufferAttribute(at.filter((_, i) => i % 3 === 0).map((_, i) => (i < from ? 0 : 1)), 1)); g.setIndex(index); g.computeVertexNormals();
  const m = patch(new THREE.MeshStandardMaterial(), 'gameturf', ['attribute float hall; varying vec3 vAt; varying float vHall;', 'vAt = position; vHall = hall;'], [PAINT, GROUND, 'normal = normalize(normal + mat3(viewMatrix) * vec3(lean_.x, 0., lean_.y) * .55);'], undefined, { uInk: { value: map }, uPile: { value: blades } });
  // It lies on the old painted field, which stays below it.
  m.polygonOffset = true; m.polygonOffsetFactor = -1.8; m.polygonOffsetUnits = -40;
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = 'turf';
  return { mesh, close() { blades.dispose(); } };
}
