import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { SHEET, steps } from './film/kit';
import { plan } from '../machine';
import { DEEP, kept, LIT, lit, OVER, SHARP, SOFT, TOWARDS } from './light';

const FILL = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) => { const q = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: FILL, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...more })); steps.add(q); return q; };
/** Fills a picture, or the part of it that its viewport names, and leaves the rest as it is. */
export function draw(r: THREE.WebGLRenderer, q: FullScreenQuad, to: THREE.WebGLRenderTarget) { const was = r.autoClear; r.autoClear = false; r.setRenderTarget(to); q.render(r); r.autoClear = was; }
/** Gets the shaders ready while the page goes on. What is drawn before that would stop everything for a good part of a second. */
export function warm(r: THREE.WebGLRenderer, all: [FullScreenQuad, THREE.WebGLRenderTarget][]): Promise<unknown> {
  const eye = new THREE.Camera(), was = r.getRenderTarget();
  // The shader depends on what it draws into.
  const jobs = all.map(([q, to]) => { r.setRenderTarget(to); return r.compileAsync(new THREE.Mesh(SHEET, q.material as THREE.Material), eye); });
  r.setRenderTarget(was);
  return Promise.all(jobs);
}
/** Things on this layer throw shadows only into the widest map. The camera has to see it too. */
export const FARTHER = 1;
/** Things on this layer are seen by nobody: they only throw shadows, and only into the two maps that are drawn often. For whatever moves. */
export const NEARER = 31;

/** Three shadow maps around the rider: very sharp close by, one for the street, one for the quarter. Each is drawn anew as often as it needs to be. */
export class Shade {
  /** Half the width of each map in metres, and how far ahead of the rider its middle lies. */ wide = [13, 56, 300]; private lead = [9, 36, 0];
  readonly lights = [0, 1, 2].map(() => new THREE.DirectionalLight(0x000000, 0));
  private right = new THREE.Vector3(); private up = new THREE.Vector3(); private to = new THREE.Vector3();
  /** Where the middle of each map lay when it was last drawn, measured along right, up and towards the sun. */ private mid = [0, 1, 2].map(() => new THREE.Vector3());
  private frame = 0; private age = 0; private was = -1; private fresh = [false, false, false];
  private high: FullScreenQuad; private spread: FullScreenQuad; private join: FullScreenQuad; private other = new THREE.WebGLRenderTarget(OVER, OVER, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    for (const [i, l] of this.lights.entries()) {
      l.castShadow = plan.shade; l.shadow.mapSize.set(SHARP, SHARP); l.shadow.autoUpdate = false; l.shadow.bias = l.shadow.normalBias = 0;
      Object.assign(l.shadow.camera, { near: 0, far: DEEP }); l.shadow.camera.layers.enable(i === 2 ? FARTHER : NEARER); // three looks at these layers only when there is one besides the first
      l.layers.enableAll(); // a camera that did not see the sun would have three.js build every shadow shader anew
      scene.add(l, l.target);
    }
    // The highest thing in every eight by eight points of a shadow map, measured towards the sun from the middle of the map.
    this.high = pass({ tDepth: { value: null } }, /* glsl */ `
      uniform sampler2D tDepth;
      void main(){ ivec2 p = ivec2(floor(gl_FragCoord.xy)) * ${SHARP / OVER}; float d = 1.; for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) d = min(d, texelFetch(tDepth, p + ivec2(i, j) * ${SHARP / OVER / 4}, 0).r); gl_FragColor = vec4(${TOWARDS}. - d * ${DEEP}., 0., 0., 1.); }`);
    // Whatever stands high has a soft shadow that reaches far to the side, so its height is told to the places around.
    this.spread = pass({ tPic: { value: null }, uWay: { value: new THREE.Vector2() }, uCell: { value: 1 }, uSoft: { value: 0 } }, /* glsl */ `
      uniform sampler2D tPic; uniform vec2 uWay; uniform float uCell, uSoft;
      void main(){ ivec2 p = ivec2(gl_FragCoord.xy); float own = texelFetch(tPic, p, 0).r, top = own;
        for (int i = 1; i < 8; i++) for (int s = -1; s <= 1; s += 2) { ivec2 q = clamp(p + ivec2(uWay) * i * s, ivec2(0), ivec2(${OVER - 1})); float h = texelFetch(tPic, q, 0).r; if ((h - own) * uSoft * 1.1 + uCell > float(i) * uCell) top = max(top, h); }
        gl_FragColor = vec4(top, 0., 0., 1.); }`);
    // For wide soft edges: how much of a spot is covered, how high that stands, and the square of that height. All three may be averaged, so a soft edge is a look at a smaller copy, without grain.
    this.join = pass({ tDepth: { value: null }, tPic: { value: null }, uFrom: { value: new THREE.Vector2() } }, /* glsl */ `
      uniform sampler2D tDepth, tPic; uniform vec2 uFrom;
      void main(){ ivec2 p = ivec2(gl_FragCoord.xy - uFrom); vec3 s = vec3(0.);
        for (int j = 0; j < ${SHARP / SOFT}; j++) for (int i = 0; i < ${SHARP / SOFT}; i++) { float d = texelFetch(tDepth, p * ${SHARP / SOFT} + ivec2(i, j), 0).r; if (d < 1.) { float h = clamp((${TOWARDS}. - d * ${DEEP}.) / 256., -1., 1.); s += vec3(1., h, h * h); } }
        gl_FragColor = vec4(s / ${((SHARP / SOFT) ** 2).toFixed(1)}, texture2D(tPic, (vec2(p) + .5) / ${SOFT}.).r); }`);
  }

  /** After the sun has moved. */
  aim(towards: THREE.Vector3) {
    this.to.copy(towards); this.right.set(0, 1, 0).cross(towards).normalize(); this.up.copy(towards).cross(this.right);
    lit.set(LIT.sun, towards.x, towards.y, towards.z); lit.set(LIT.right, this.right.x, this.right.y, this.right.z); lit.set(LIT.up, this.up.x, this.up.y, this.up.z);
    this.age = 1e9; for (const i of [0, 1]) { lit.set(LIT.over + i, 0, 0, 0, 0); this.fresh[i] = false; }
  }
  /** version: counts up when the town has changed. all: draw every map now. */
  follow(p: THREE.Vector3, ahead: THREE.Vector3, version: number, all = false) {
    const f = this.frame++, spot = new THREE.Vector3();
    for (const i of [0, 1]) if (this.fresh[i]) this.look(i);
    if (this.age > 1e8) all = true;
    for (const [i, l] of this.lights.entries()) {
      const half = this.wide[i], step = (half * 2) / SHARP;
      spot.copy(p).addScaledVector(ahead, this.lead[i]);
      const a = spot.dot(this.right), b = spot.dot(this.up), d = spot.dot(this.to), m = this.mid[i];
      if (i === 2) { this.age++; if (!all && !(Math.hypot(a - m.x, b - m.y) > half * 0.16 && this.age > 12) && !(version !== this.was && this.age > 45) && this.age < 420) continue; this.was = version; this.age = 0; }
      else if (i === 1 && !all && f % 2 && Math.hypot(a - m.x, b - m.y) < half * 0.4) continue;
      // Moved in whole points, so that edges don't crawl.
      m.set(Math.round(a / step) * step, Math.round(b / step) * step, d);
      l.target.position.set(0, 0, 0).addScaledVector(this.right, m.x).addScaledVector(this.up, m.y).addScaledVector(this.to, m.z);
      l.position.copy(l.target.position).addScaledVector(this.to, TOWARDS);
      const c = l.shadow.camera; if (c.right !== half) { Object.assign(c, { left: -half, right: half, top: half, bottom: -half }); c.updateProjectionMatrix(); }
      l.shadow.needsUpdate = this.fresh[i] = true;
      lit.set(LIT.maps + i, m.x, m.y, m.z + TOWARDS, half);
    }
  }
  /** Finds out what stands high in the shadow map that was drawn last. */
  private look(i: number) {
    const r = this.renderer, t = this.lights[i].shadow.map?.depthTexture, m = lit.all, o = (LIT.maps + i) * 4;
    if (!t || !this.raw(t, true)) return;
    const run = (q: FullScreenQuad, to: THREE.WebGLRenderTarget) => draw(r, q, to), u = (this.spread.material as THREE.ShaderMaterial).uniforms, over = kept.over, x = i * SOFT, v = (this.join.material as THREE.ShaderMaterial).uniforms;
    (this.high.material as THREE.ShaderMaterial).uniforms.tDepth.value = t;
    run(this.high, this.other);
    u.uCell.value = (m[o + 3] * 2) / OVER; u.uSoft.value = m[LIT.sun * 4 + 3];
    u.tPic.value = this.other.texture; u.uWay.value.set(1, 0); run(this.spread, this.last ??= this.other.clone());
    u.tPic.value = this.last.texture; u.uWay.value.set(0, 1); run(this.spread, this.other);
    v.tDepth.value = t; v.tPic.value = this.other.texture; v.uFrom.value.set(x, 0); over.viewport.set(x, 0, SOFT, SOFT); run(this.join, over); this.raw(t, false);
    r.setRenderTarget(null);
    lit.set(LIT.over + i, m[o], m[o + 1], m[o + 2] - TOWARDS, m[o + 3]);
    this.fresh[i] = false;
  }
  private last?: THREE.WebGLRenderTarget;
  /** A shadow map answers only "is this in the shade?". For a moment it is made to tell its depths. */
  private raw(t: THREE.DepthTexture, on: boolean): boolean {
    const g = this.renderer.getContext() as WebGL2RenderingContext, own = (this.renderer.properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!own) return false;
    this.renderer.state.bindTexture(g.TEXTURE_2D, own);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_MODE, on ? g.NONE : g.COMPARE_REF_TO_TEXTURE);
    for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, on ? g.NEAREST : g.LINEAR);
    return true;
  }
  /** The shadow maps as they are now, the sharpest first. matrix leads from the world into the map, box is the part of the texture. */
  maps(): { map: THREE.Texture; matrix: THREE.Matrix4; box: [number, number, number, number] }[] {
    return this.lights.flatMap((l) => (l.shadow.map?.depthTexture ? [{ map: l.shadow.map.depthTexture as THREE.Texture, matrix: l.shadow.matrix, box: [0, 0, 1, 1] as [number, number, number, number] }] : []));
  }
}
