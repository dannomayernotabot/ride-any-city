import * as THREE from 'three';
import { world } from '../materials';

// While the city is drawn, every surface also leaves a mark in a second picture: how far it has moved on the screen since the
// last frame (x, y), and what it is (z: 0 stands still, 1 moves by itself, 1.25 with w = 2 leaves of a tree, 2 belongs to the rider, 3 a wire, which leaves no depth). For what stands still the
// camera works out the way from the depth. All materials of three.js have the fog parts, so that is where the marks go in. The
// air itself is added to the finished picture, see air.ts. Wet ground stands still, so there is room for how it shines, see mirror.ts: x, y how far
// it leans, z (below a half) how bright the sky is in it, w how rough it is in eighths and, behind the point, how much of the light it throws back.

const chunk = THREE.ShaderChunk as Record<string, string>;
chunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
#endif
#ifdef MOVES
  uniform mat4 uPast; varying vec3 vNow, vThen;
  #ifdef RIGID
    uniform mat4 uShift;
    #ifdef USE_SKINNING
      uniform mat4 uModelWas, uBindWas; uniform highp sampler2D uBones;
      mat4 boneWas(float i) { int n = textureSize(uBones, 0).x, j = int(i) * 4, x = j % n, y = j / n; return mat4(texelFetch(uBones, ivec2(x, y), 0), texelFetch(uBones, ivec2(x + 1, y), 0), texelFetch(uBones, ivec2(x + 2, y), 0), texelFetch(uBones, ivec2(x + 3, y), 0)); }
    #endif
  #endif
#endif`;
// A material that moves says in moved_ how far each point has come since the last frame, in metres in the world.
chunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = -mvPosition.z;
#endif
#ifdef MOVES
  {
    #ifdef RIGID
      vec4 at_ = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        at_ = instanceMatrix * at_;
      #endif
      vec3 moved_ = (uShift * at_).xyz;
      #ifdef USE_SKINNING // limbs also move within the body
        vec4 p_ = bindMatrix * vec4(rest_, 1.), q_ = vec4(0.); for (int i = 0; i < 4; i++) q_ += boneWas(skinIndex[i]) * p_ * skinWeight[i];
        moved_ += mat3(uModelWas) * (transformed - (uBindWas * q_).xyz);
      #endif
    #endif
    vec4 then_ = uPast * vec4(mvPosition.xyz - mat3(viewMatrix) * moved_, 1.);
    vNow = vec3(projectionMatrix[0][0] * mvPosition.x, projectionMatrix[1][1] * mvPosition.y, gl_Position.w); vThen = then_.xyw;
  }
#endif`;
chunk.skinning_vertex = `#if defined(USE_SKINNING) && defined(RIGID)\n  vec3 rest_ = transformed;\n#endif\n${chunk.skinning_vertex}`;
chunk.fog_pars_fragment += /* glsl */ `
layout(location = 1) out highp vec4 gMark;
#if !defined(STANDARD) && !defined(LAMBERT) && !defined(PHONG) && !defined(TOON) // those have it from light.ts
  uniform highp mat4 projectionMatrix;
#endif
#ifdef MOVES
  varying vec3 vNow, vThen;
#endif
/** Even noise, another pattern each frame: the camera trembles by parts of a pixel, which tells the frames apart. */
#define sift_() fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * floor(fract(dot(projectionMatrix[2].xy, vec2(9173.13, 6131.7))) * 64.), vec2(.06711056, .00583715))))`;
chunk.fog_fragment = /* glsl */ `
#ifdef MOVES
  gMark = vec4((vNow.xy / vNow.z - vThen.xy / vThen.z) * .5, MOVES, 1.);
  #ifdef CROWN
    gMark.zw = vec2(1.25, 2.); // both, because snow and smoke mix their own mark with that of what is behind them
  #endif
#elif defined(MIRROR)
  { // Of a rough surface not the slope of each grain counts, but that of the whole.
    vec2 got_ = vec2(MIRROR); float r_ = roughnessFactor / .6; vec3 n_ = (vec4(normalize(mix(normal, normalize(vNormal), min(r_ * 1.5, 1.))), 0.) * viewMatrix).xyz;
    gMark = r_ < 1. && n_.y > .7 && got_.x > 0. ? vec4(n_.xz, .49 * got_.y / (1. + got_.y), floor(r_ * 7.99) + clamp(got_.y / got_.x, 0., .98)) : vec4(0.);
  }
#else
  gMark = vec4(0.);
#endif`;
// Edges of leaves and hair: as many pixels stay as the leaf covers, others in each frame. Over time that is a soft edge.
chunk.alphatest_fragment = /* glsl */ `
#ifdef USE_ALPHATEST
  #ifdef ALPHA_TO_COVERAGE
    if (smoothstep(alphaTest, alphaTest + max(fwidth(diffuseColor.a), 1e-5), diffuseColor.a) <= sift_()) discard;
    diffuseColor.a = 1.;
  #else
    if (diffuseColor.a < alphaTest) discard;
  #endif
#endif`;
chunk.opaque_fragment = /* glsl */ `
#if defined(ALPHA_TO_COVERAGE) && !defined(USE_ALPHATEST)
  if (diffuseColor.a <= sift_()) discard;
  diffuseColor.a = 1.;
#endif
${chunk.opaque_fragment}`;
// Give custom shaders without fog parts a second output too. The card needs both pictures.
THREE.ShaderMaterial.prototype.onBeforeCompile = function (s) {
  if (!s.fragmentShader.includes('layout(location') && !s.fragmentShader.includes('#include <fog_pars_fragment>')) s.fragmentShader = `layout(location = 1) out highp vec4 gMark;\n${s.fragmentShader.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, '$& gMark = vec4(0.);')}`;
};

/** For anything that comes in many copies. drift: how far a copy has come since the last frame, and how far it has turned. */
export const DRIFT = 'attribute vec4 drift;';
export const DRIFTED = 'vec3 moved_; { vec3 r = mat3(instanceMatrix) * transformed; moved_ = drift.xyz + drift.w * vec3(-r.z, 0., r.x); }';
/** Lets a material mark its own way. It needs a moved_ in its vertex shader and the uniform uPast. */
export function moving<M extends THREE.Material>(m: M): M { m.defines = { ...m.defines, MOVES: '1.' }; return m; }
export const back = { uPast: world.back };

interface Part { was: THREE.Matrix4; shift: THREE.Matrix4; model: THREE.Matrix4; bind: THREE.Matrix4; bindWas: THREE.Matrix4; bones: { value: THREE.Texture | null } }
/** Whatever hangs below one group: the rider with bike and limbs (what = 2), or a landmark with parts that turn (1). Knows where each part was one frame ago. */
export class Body {
  private parts = new Map<THREE.Mesh, Part>(); private owner = new Map<THREE.Material, THREE.Mesh>(); private plain = new Map<THREE.Material, [THREE.Material['onBeforeCompile'], () => string]>();
  private bones = new Map<THREE.Skeleton, THREE.DataTexture>();
  constructor(private what = 2) {}
  /** True when a part has started moving and needs a new shader. */
  update(root: THREE.Object3D) {
    const done = new Set<THREE.Skeleton>();
    let changed = false;
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || Array.isArray(o.material) || o.material.transparent) return; // behind glass and soft shadows the street goes on
      const skin = o instanceof THREE.SkinnedMesh ? o : null;
      let p = this.parts.get(o);
      if (!p) this.parts.set(o, (p = { was: o.matrixWorld.clone(), shift: new THREE.Matrix4(), model: new THREE.Matrix4(), bind: (skin?.bindMatrixInverse ?? o.matrixWorld).clone(), bindWas: new THREE.Matrix4(), bones: { value: null } }));
      if (this.what < 2 && !this.owner.has(o.material) && p.was.equals(o.matrixWorld)) return; // most of a landmark never moves
      if (this.owner.get(o.material) !== o) { this.take(o, p); changed = true; }
      p.model.copy(p.was);
      const a = o.matrixWorld.elements, b = p.was.elements, s = p.shift.elements;
      for (let i = 0; i < 16; i++) { s[i] = a[i] - b[i]; b[i] = a[i]; }
      if (!skin) return;
      p.bindWas.copy(p.bind); p.bind.copy(skin.bindMatrixInverse);
      // three.js moves the bones when it draws, so here they still are where they were in the last picture.
      if (!done.has(skin.skeleton)) { done.add(skin.skeleton); this.keep(skin.skeleton); }
      p.bones.value = this.bones.get(skin.skeleton) ?? null;
    });
    return changed;
  }
  private keep(s: THREE.Skeleton) {
    if (!s.boneTexture || !s.boneMatrices) return;
    const data = s.boneMatrices as Float32Array;
    let t = this.bones.get(s);
    if (!t || (t.image.data as Float32Array).length !== data.length) { t?.dispose(); const n = s.boneTexture.image.width; t = new THREE.DataTexture(new Float32Array(data.length), n, n, THREE.RGBAFormat, THREE.FloatType); this.bones.set(s, t); }
    (t.image.data as Float32Array).set(data); t.needsUpdate = true;
  }
  private take(o: THREE.Mesh, p: Part) {
    let m = o.material as THREE.Material;
    const [make, key] = this.plain.get(m) ?? [m.onBeforeCompile, m.customProgramCacheKey];
    // three.js hands numbers to the card once for each material, so two parts can't share one.
    if (this.owner.has(m) || this.what < 2) o.material = m = m.clone();
    this.owner.set(m, o); this.plain.set(m, [make, key]);
    const look = m;
    m.onBeforeCompile = (s, r) => { make.call(look, s, r); Object.assign(s.uniforms, back, { uShift: { value: p.shift }, uModelWas: { value: p.model }, uBindWas: { value: p.bindWas }, uBones: p.bones }); };
    m.customProgramCacheKey = () => `${key.call({ onBeforeCompile: make })} body`;
    m.defines = { ...m.defines, MOVES: `${this.what}.`, RIGID: '' };
    m.needsUpdate = true;
  }
}
