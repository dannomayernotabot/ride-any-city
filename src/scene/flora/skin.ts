import * as THREE from 'three';
import barkC from '../../assets/flora/bark-c.webp?url';
import barkN from '../../assets/flora/bark-n.webp?url';
import cardsC from '../../assets/flora/cards-c.webp?url';
import cardsN from '../../assets/flora/cards-n.webp?url';
import { back, moving } from '../film/marks';
import { world as shared } from '../materials';
import { sheet, small } from '../pack';

/** Brightness that the leaves on the cards have on average: see plain() in tools/plants/cards.mjs. */
const MEAN = 0.3;
/** Barks on their picture, and moss as the last one. */
const BARKS = 5;

export interface Pictures { cards: THREE.Texture; slopes: THREE.Texture; bark: THREE.DataArrayTexture; size: number }
export async function pictures(): Promise<Pictures> {
  const tiny = small(), size = tiny ? 1024 : 2048, part = tiny ? 256 : 512;
  const flat = (url: string) => sheet(url, tiny ? [size, size] : undefined);
  const [cards, slopes, c, n] = await Promise.all([flat(cardsC), flat(cardsN), sheet(barkC, [part, part * BARKS]), sheet(barkN, [part, part * BARKS])]);
  slopes.colorSpace = THREE.NoColorSpace;
  const g = new OffscreenCanvas(part, part * BARKS).getContext('2d', { willReadFrequently: true })!, all = new Uint8Array(part * part * 4 * BARKS * 2);
  for (const [k, t] of [c, n].entries()) { g.drawImage(t.image as ImageBitmap, 0, 0); all.set(g.getImageData(0, 0, part, part * BARKS).data, k * part * part * 4 * BARKS); t.dispose(); }
  const bark = new THREE.DataArrayTexture(all, part, part, BARKS * 2);
  Object.assign(bark, { format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return { cards, slopes, bark, size };
}

/** Moves a plant in the wind: the trunk as a whole, each bough, and the leaves on it. The shadow moves the same way. Needs `transformed` and an instance.
 * moved_ tells the camera how far a point has come since the last picture: see film/marks.ts.
 * own.w: how much thicker this trunk is at its foot than that of its model. On trunks leaf.z says how thick they still are at this height. */
const WIND = /* glsl */ `
  if (leaf.w > 0. && leaf.y < .001) transformed += normal * leaf.z * own.w;
  vec3 moved_ = sway_(uTime); transformed += moved_; moved_ = mat3(instanceMatrix) * (moved_ - sway_(uWas));`;
const HEAD = /* glsl */ `attribute vec4 leaf; attribute vec4 own; varying vec4 vLeaf; varying vec3 vOwn; varying vec2 vCard; uniform float uTime, uWas;
vec3 sway_(float t) {
  vec3 o = instanceMatrix[3].xyz; float high = max(position.y, 0.), gust = .55 + .45 * sin(t * .37 + dot(o.xz, vec2(.021, .013))), k = own.z * 6.283, b = leaf.z * 6.283;
  vec2 trunk = vec2(sin(t * .83 + k + o.x * .02), cos(t * .67 + k * 1.7)) * high * high * .00034 * gust;
  float bough = (sin(t * 1.7 + b + k) + .5 * sin(t * 2.9 + b * 2.3)) * leaf.y * gust, flutter = sin(t * 7.3 + b * 5. + dot(position, vec3(3.1, 2.3, 3.7))) * leaf.y * leaf.x * gust * gust;
  return vec3(trunk.x + bough * .035, bough * .055 + flutter * .012, trunk.y + bough * .03 + flutter * .012);
}`;
const vertex = (s: { vertexShader: string }) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvLeaf = leaf; vOwn = own.xyz; vCard = uv; ${WIND}`); };
/** Two versions of a plant take each other's place point by point. own.x: from 0 to 1 what is there of the one that comes, below 0 what the one that goes has to give up, 2 all. uCome: the same for all new plants together, when they take the place of the simple trees. */
export const SWAP = /* glsl */ `
  // Another pattern in each picture. The camera puts many of them together, so that no dots are seen.
  #define grain2_() sift_()
  uniform float uCome, uSnow;
  // Use the same crown exposure and upward normal on a bough and in its distant picture.
  vec3 frosted(vec3 c, float up, float open_, float grain) {
    if (uSnow <= 0.) return c;
    float coat = smoothstep(.35, .82, up * .51 + open_ * .52 + grain * .32);
    return mix(c * vec3(.67,.76,.98), vec3(.56,.68,.86) * (.48 + .52 * open_), coat);
  }
  void swap_(float f) { if (f >= 0.) f = min(f, uCome); if (f < 1.5) { float g = grain2_(); if (f >= 0. ? g >= f : g < -f) discard; } }
  /** For leaves: one bough after the other changes, so that dots are seen only on the one that is changing. beat: another number for each. */
  void swap_(float f, float beat) { if (f >= 0.) f = min(f, uCome); if (f < 1.5) { float b = fract(beat * 7.31) * .8, g = clamp((abs(f) - b) * 5., 0., 1.), d = grain2_(); if (f >= 0. ? d >= g : d < g) discard; } }`;
/** The two directions of the picture on this surface, to the right and up. */
const WAYS = /* glsl */ `
  vec3 px_ = dFdx(vViewPosition), py_ = dFdy(vViewPosition); vec2 ux_ = dFdx(vCard), uy_ = dFdy(vCard); float turned_ = sign(ux_.x * uy_.y - uy_.x * ux_.y);
  vec3 along_ = normalize(py_ * ux_.y - px_ * uy_.y) * turned_, up_ = normalize(py_ * ux_.x - px_ * uy_.x) * turned_;`;

/** Leaves and needles of all plants. scene/light.ts lets the sun and the sky shine through whatever is marked with LEAF, by vShade: 0 inside the crown, 1 outside. */
export function leafSkin(p: Pictures): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true });
  moving(m).defines!.LEAF = '';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: shared.time, uWas: shared.was, ...back, uCards: { value: p.cards }, uSlopes: { value: p.slopes }, uCome: shared.come, uSnow: shared.snow });
    vertex(s);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vLeaf; varying vec3 vOwn; varying vec2 vCard; uniform sampler2D uCards, uSlopes; float vShade; vec3 bent_;`)
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${SWAP}`)
      .replace('#include <color_fragment>', /* glsl */ `
  swap_(vOwn.x, vLeaf.z); ${WAYS}
  { vec4 c = texture2D(uCards, vCard), s = texture2D(uSlopes, vCard); vec2 step_ = fwidth(vCard) * ${p.size}.; float lod = log2(max(max(step_.x, step_.y), 1.)), green = smoothstep(.04, .16, s.b); vec3 flat_ = normalize(cross(px_, py_));
    // Farther away single leaves melt into each other and would vanish. A card seen from its edge would be a streak.
    diffuseColor.a = min(1., c.a * (1. + .13 * lod)) * smoothstep(.03, .16, abs(dot(flat_, normalize(vViewPosition))));
    // On the cards are twigs too. They keep their colour, and no light comes through them.
    diffuseColor.rgb = mix(c.rgb * .8, vColor.rgb * c.rgb * ${(1 / MEAN).toFixed(4)}, green) * (.55 + .45 * vLeaf.x);
    diffuseColor.rgb = frosted(diffuseColor.rgb, (normalize(vNormal) * mat3(viewMatrix)).y, vLeaf.x, c.g);
    vShade = vLeaf.x * green; bent_ = (along_ * (s.r - .502) + up_ * (s.g - .502)) * 1.5; }`)
      // Leaves never turn a dark side to you: what counts is where they are on the crown.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(normalize(vNormal) + bent_ * faceDirection);');
  };
  m.customProgramCacheKey = () => 'flora leaves';
  return m;
}
/** Trunks and branches. wood: a factor for the colour of the scan. */
export function barkSkin(p: Pictures, wood: number): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), tone = new THREE.Color(wood);
  moving(m);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: shared.time, uWas: shared.was, ...back, uBark: { value: p.bark }, uWood: { value: tone }, uCome: shared.come, uSnow: shared.snow });
    vertex(s);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vLeaf; varying vec3 vOwn; varying vec2 vCard; uniform mediump sampler2DArray uBark; uniform vec3 uWood; vec3 bent_;`)
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${SWAP}`)
      .replace('#include <color_fragment>', /* glsl */ `
  swap_(vOwn.x); ${WAYS}
  { float k = floor(vLeaf.w * 8. + .5) - 1.; vec3 at = vec3(k == 1. ? vCard * vec2(1., .5) : vCard, k), c = texture(uBark, at).rgb, n = texture(uBark, at + vec3(0., 0., ${BARKS}.)).rgb;
    // Moss grows out of the grooves, on what faces up or north.
    vec3 turn = (vec4(normalize(vNormal), 0.) * viewMatrix).xyz;
    float moss = vOwn.y * smoothstep(.35, .75, vOwn.y * .5 + turn.y * .55 - turn.z * .16 + (texture(uBark, vec3(vCard * .37, ${BARKS - 1}.)).g - .35) * 1.1 - n.b * .18 + .12);
    vec3 green = texture(uBark, vec3(vCard * 1.6, ${BARKS - 1}.)).rgb; c = mix(pow(c, vec3(2.2)) * uWood, pow(green, vec3(2.2)) * vec3(.62, .55, .5), moss); // from what a screen shows to light
    diffuseColor.rgb = c * (.45 + .55 * n.b) * (.45 + .55 * vLeaf.x);
    if (uSnow > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.56,.68,.86), smoothstep(.46,.9,turn.y + (n.b - .5) * .3));
    bent_ = (along_ * (n.r - .502) + up_ * (n.g - .502)) * 2.2; }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(normalize(vNormal) + bent_);');
  };
  m.customProgramCacheKey = () => 'flora bark';
  return m;
}
/** The same plants for shadow maps. */
export function shadeOf(p: Pictures): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: shared.time, uWas: shared.was, ...back, uCards: { value: p.cards } });
    vertex(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLeaf; varying vec3 vOwn; varying vec2 vCard; uniform sampler2D uCards;')
      // Light falls through between leaves, so that a crown throws spots of sun.
      .replace('#include <map_fragment>', 'if (vLeaf.w < .06 && texture2D(uCards, vCard).a < .5) discard;');
  };
  m.customProgramCacheKey = () => 'flora shade';
  return m;
}
