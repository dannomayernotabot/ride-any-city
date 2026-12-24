import * as THREE from 'three';
import { hash } from '../shared/geo';
import { back, DRIFT, DRIFTED, moving } from './film/marks';
import { once, type Piece, sheet, small, unpack } from './pack';

// The people are scans from the Microsoft Rocketbox library, made small by tools/people.mjs. Each has a skeleton, and a walk
// that was recorded from a real person. The graphics card bends them: a texture holds every bone in every pose.

const FILES = import.meta.glob<string>('../assets/folk/*.{bin,webp}', { eager: true, query: '?url', import: 'default' });
interface Sheet { id: string; sex: string; count: number; bones: number; stride: number; light: number[]; dye: number[]; pos: Piece; nor: Piece; uv: Piece; joint: Piece; weight: Piece; wear: Piece; lods: Piece[]; move: Piece }

/** Someone who can be drawn: from close by, across the street and far away. */
export interface Person { shapes: THREE.BufferGeometry[]; look: THREE.Material; shade: THREE.Material; /** How many metres one round of the walk covers. */ stride: number; dye: number[] }

/** What each copy of a person has of its own. gait: where in the walk (0 to 1), how much of it (0 stands still), chance, how far in the walk since the last frame (0 for people far away). drift: how far they have come since then. top, legs: the colour of the cloth and how much of it shows. */
export const OWN = ['gait', 'top', 'legs', 'drift'] as const;

const BEND = /* glsl */ `
attribute vec4 joint, weight, gait; uniform sampler2D uMove; uniform vec2 uSize; uniform float uFrames;
void poseAt(float u, float k, inout vec4 a, inout vec4 b, inout vec4 c) {
  for (int i = 0; i < 4; i++) { float w = weight[i] * k; if (w <= 0.) continue; float y = joint[i] * 3.;
    a += w * textureLod(uMove, vec2(u, (y + .5) / uSize.y), 0.); b += w * textureLod(uMove, vec2(u, (y + 1.5) / uSize.y), 0.); c += w * textureLod(uMove, vec2(u, (y + 2.5) / uSize.y), 0.); }
}
mat4 bend_(float at) { vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.);
  if (gait.y > .001) poseAt((.5 + fract(at) * uFrames) / uSize.x, gait.y, a, b, c); if (gait.y < .999) poseAt((uFrames + 1.5) / uSize.x, 1. - gait.y, a, b, c);
  return transpose(mat4(a, b, c, vec4(0., 0., 0., 1.))); }
`;

function material(map: THREE.Texture, uniforms: Record<string, THREE.IUniform>): THREE.MeshStandardMaterial {
  const m = moving(new THREE.MeshStandardMaterial({ map, roughness: 0.9, envMapIntensity: 0.55, alphaToCoverage: true, side: THREE.DoubleSide }));
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, back);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BEND} ${DRIFT} attribute float wear; attribute vec4 top, legs; varying float vWear; varying vec4 vDye;`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat4 pose = bend_(gait.x); objectNormal = mat3(pose) * objectNormal;')
      .replace('#include <begin_vertex>', 'vec3 transformed = (pose * vec4(position, 1.)).xyz; vWear = wear; float cloth_ = mod(wear, 4.); vDye = cloth_ < .5 ? vec4(0.) : cloth_ < 1.5 ? top : legs; ' + DRIFTED + ' if (gait.w != 0.) moved_ += mat3(instanceMatrix) * (transformed - (bend_(gait.x - gait.w) * vec4(position, 1.)).xyz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWear; varying vec4 vDye; uniform vec2 uLight;\nfloat lum_(vec3 c) { return dot(c, vec3(.3, .59, .11)); }')
      .replace('#include <map_fragment>', /* glsl */ `
        vec4 texel = texture2D(map, vMapUv); float part = floor(vWear / 4. + .1), cloth_ = mod(floor(vWear + .5), 4.), away = length(vViewPosition);
        diffuseColor.rgb = texel.rgb; diffuseColor.a = 1.;
        if (part > 1.5) { float a = texel.a * (1. + min(away * .03, .6)); diffuseColor.a = clamp((a - .45) / max(fwidth(a), .08) + .5, 0., 1.); if (diffuseColor.a < .02) discard; }
        else if (part < .5 && cloth_ > .5) diffuseColor.rgb = mix(texel.rgb, vDye.rgb * min(lum_(texel.rgb) / (cloth_ < 1.5 ? uLight.x : uLight.y), 3.2), texel.a * vDye.a);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = part > 1.5 ? .55 : part > .5 ? .56 : cloth_ > .5 ? .88 : .6;')
      // Folds, seams and pores: where the picture is darker, the cloth lies a little deeper.
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        if (away < 16.) { vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv); float h = sqrt(lum_(texel.rgb)), k = (part > .5 ? .0025 : .006) * (1. - away / 16.);
          vec2 d = vec2(sqrt(lum_(texture2D(map, vMapUv + dx).rgb)) - h, sqrt(lum_(texture2D(map, vMapUv + dy).rgb)) - h) * k; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (d.x * r1 + d.y * r2)); }`)
      // Light gets a little way into skin and comes out red.
      .replace('#include <opaque_fragment>', `if (part > .5 && part < 1.5) outgoingLight += diffuseColor.rgb * vec3(.055, .012, .006) * max(0., 1. - abs(dot(normal, normalize(vViewPosition)))) * lum_(outgoingLight) * 6.;\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'folk';
  return m;
}
/** For shadows, which must walk along. */
function shade(uniforms: Record<string, THREE.IUniform>): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BEND}`).replace('#include <begin_vertex>', 'vec3 transformed = (bend_(gait.x) * vec4(position, 1.)).xyz;'); };
  m.customProgramCacheKey = () => 'folk-shade';
  return m;
}

async function load(): Promise<Person[]> {
  const half = small(), { head: { frames, people }, view } = await unpack<{ frames: number; people: Sheet[] }>(FILES['../assets/folk/people.bin']);
  return Promise.all(people.map(async (p): Promise<Person> => {
    const map = await sheet(FILES[`../assets/folk/${p.id}.webp`], half ? [768, 512] : undefined);

    // The bones: three rows for each, one column for each moment of the walk, then its first moment again, then standing.
    const wide = frames + 2, high = p.bones * 3, data = new Uint16Array(wide * high * 4), move = view(Int16Array, p.move), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), m = new THREE.Matrix4();
    for (let c = 0; c < wide; c++) for (let b = 0; b < p.bones; b++) {
      const i = ((c < frames ? c : c === frames ? 0 : frames) * p.bones + b) * 7, e = m.compose(v.set(move[i + 4], move[i + 5], move[i + 6]).divideScalar(8192), q.set(move[i], move[i + 1], move[i + 2], move[i + 3]).normalize(), one).elements;
      for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) data[((b * 3 + r) * wide + c) * 4 + k] = THREE.DataUtils.toHalfFloat(e[k * 4 + r]);
    }
    const bones = new THREE.DataTexture(data, wide, high, THREE.RGBAFormat, THREE.HalfFloatType); bones.magFilter = bones.minFilter = THREE.LinearFilter; bones.needsUpdate = true;

    const pos = Float32Array.from(view(Int16Array, p.pos), (x) => x / 8192), whole = new THREE.BufferGeometry();
    whole.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    whole.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(view(Int8Array, p.nor), (x) => x / 127), 3));
    whole.setAttribute('uv', new THREE.BufferAttribute(view(Uint16Array, p.uv), 2, true));
    whole.setAttribute('joint', new THREE.BufferAttribute(view(Uint8Array, p.joint), 4));
    whole.setAttribute('weight', new THREE.BufferAttribute(view(Uint8Array, p.weight), 4, true));
    whole.setAttribute('wear', new THREE.BufferAttribute(Float32Array.from(view(Uint8Array, p.wear)), 1));
    const shapes = p.lods.map((l) => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(whole.attributes)) g.setAttribute(k, a); g.setIndex(new THREE.BufferAttribute(view(Uint16Array, l), 1)); return g; });
    const uniforms = { uMove: { value: bones }, uSize: { value: new THREE.Vector2(wide, high) }, uFrames: { value: frames }, uLight: { value: new THREE.Vector2(...p.light.map((l) => Math.max(l, 0.004))) } };
    return { shapes, look: material(map, uniforms), shade: shade(uniforms), stride: p.stride, dye: p.dye };
  }));
}
/** Fetched once, then kept for every city. */
export const folk = once(load);

/** Jackets, coats and jumpers; trousers and skirts. Mostly what people do wear: dark, grey, blue, with some colour here and there. */
const TOPS = [0x23262b, 0x2b3445, 0x3d434a, 0x5b4a3a, 0x8a7a62, 0x4a5240, 0x6b2f33, 0xb8b2a4, 0x46627c, 0x1b1c1f, 0x7d8288, 0xa9713d, 0x2f4f4a, 0xcfcabd], LEGS = [0x1c1e22, 0x2c3a52, 0x3f5270, 0x55503f, 0x8b8069, 0x2a2b2d, 0x4a4d52, 0x36302a];
/** What someone wears: two colours, each with how much of it shows. Every third garment stays as it was. */
export function outfit(i: number, p: Person): number[] {
  const c = new THREE.Color(), pick = (l: number[], k: number, dye: number) => [...c.set(l[Math.floor(hash(i, k) * l.length)]).toArray(), hash(i, k + 10) < 0.34 || dye < 0.6 ? 0 : 1];
  return [...pick(TOPS, 2, p.dye[0]), ...pick(LEGS, 3, p.dye[1])];
}
