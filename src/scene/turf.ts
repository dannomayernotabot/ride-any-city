import * as THREE from 'three';
import type { World } from '../world';
import { cover } from './cover';
import { GRASSY } from './ground';
import { NOISE, patch } from './materials';
import { soils } from './textures';

/** How far from the rider blades still stand, in metres, and up to where they stand close together. */
const REACH = 22, CLOSE = 7;
/** The map of what grows here: how wide in metres and in points, and after how many metres it is drawn anew. */
const WIDE = 64, POINTS = 640, STEP = 4;
/** The layer of the camera that sees nothing but the ground. */
export const FLOOR = 5;

/**
 * Grass that stands up and moves in the wind. The ground around the rider is drawn once from above, as a map that says how tall it grows and in which colour.
 * A blade looks up its own place there, so it stands wherever the ground shows lawn, down to the strip along a kerb, and nobody has to plant it.
 */
export class Turf {
  readonly group = new THREE.Group();
  /** 0 to 1: how much of it this computer can draw. */
  static readonly most = matchMedia('(pointer: coarse)').matches ? 0.35 : 1;
  static much = Turf.most;
  private map = new THREE.WebGLRenderTarget(POINTS, POINTS, { count: 2, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  private eye = new THREE.OrthographicCamera(-WIDE / 2, WIDE / 2, WIDE / 2, -WIDE / 2, 1, 40);
  private plan = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...cover, uBase: { value: 0 } },
    vertexShader: 'in vec4 tint; in vec2 grid; out vec4 vTint; out vec2 vGrid; out vec3 vSpot; void main(){ vTint = tint; vGrid = grid; vec4 p = modelMatrix * vec4(position, 1.); vSpot = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* glsl */ `precision highp sampler2DArray; in vec4 vTint; in vec2 vGrid; in vec3 vSpot; uniform float uBase; layout(location = 0) out vec4 oHow; layout(location = 1) out vec4 oWhat; ${NOISE} ${GRASSY}
      void main(){
        float byte_ = floor(vTint.a * 255. + .5), kind = floor(byte_ / 16. + .5), sub = byte_ - kind * 16., dry = 0., on = 0.; vec2 at = vSpot.xz; vec3 c = pow(vTint.rgb, vec3(2.2));
        if (kind > 1.5 && kind < 2.5) on = 1.;
        else if (kind > 8.5 && kind < 9.5) { vec3 cv = photo_(at, vGrid.y, dFdx(at), dFdy(at)); on = cv.x < -.5 ? step(vGrid.x, .5) : 1. - smoothstep(.44, .54, cv.x + (vnoise(at * 1.7) - .5) * .13); if (cv.x > -.5 && cv.z < .5) { dry = smoothstep(.45, .95, cv.y); c = photoGreen(dry); } }
        vec2 worn; vec3 g = green_(at, c, dry, worn); float tall = tall_(at, sub); if (sub > .5) worn *= .12; if (sub > .5 && sub < 1.5) g = meadow_(at, g);
        oHow = vec4(on * (1. - .8 * worn.x) * (1. - .6 * worn.y), tall, sub, vSpot.y - uBase); oWhat = vec4(g, 1.);
      }`,
  });
  private own = { uHow: { value: this.map.textures[0] }, uWhat: { value: this.map.textures[1] }, uFrom: { value: new THREE.Vector4() }, uDot: { value: 0.002 }, uMuch: { value: 1 } };
  private cells: THREE.InstancedBufferAttribute[] = [];
  private meshes: THREE.Mesh[] = [];
  private last = new THREE.Vector3(NaN, 0, NaN); private version = -1; private wait = 0;
  constructor(private world: World, private scene: THREE.Scene, private renderer: THREE.WebGLRenderer) {
    this.eye.layers.set(FLOOR); this.eye.up.set(0, 0, -1);
    const m = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), 'turf', [/* glsl */ `
      attribute vec4 root; attribute vec3 blade; attribute vec3 cell; uniform sampler2D uHow, uWhat; uniform vec4 uFrom; uniform float uDot, uMuch, uTime; uniform vec3 uSun; varying vec3 vBlade; varying float vShade; ${NOISE}`, /* glsl */ `
      vBlade = vec3(0.); vShade = 0.; vNormal = vec3(0., 0., 1.); transformed = vec3(0., -1e3, 0.);
      { float turn = floor(h21(cell.xy) * 4.) * 1.5708, one = cell.z, s = sin(turn), k = cos(turn); vec2 q = root.xy - .5, at = cell.xy + (vec2(q.x * k - q.y * s, q.x * s + q.y * k) + .5) * one; float r = fract(root.z + h21(cell.xy + 7.)), r2 = fract(root.w * 7.3 + r * 3.1);
        vec2 uv = vec2(at.x - uFrom.x, uFrom.y - at.y) / uFrom.z + .5; vec4 how = textureLod(uHow, uv, 0.); vec3 to = cameraPosition - vec3(at.x, how.a + uFrom.w, at.y); float d = length(to), thin_ = one > .75 ? smoothstep(${(CLOSE - 1.5).toFixed(1)}, ${CLOSE.toFixed(1)}, d) : 1. - smoothstep(${(CLOSE - 1.5).toFixed(1)}, ${CLOSE.toFixed(1)}, d);
        float fades = 1. - smoothstep(${(REACH * 0.62).toFixed(1)}, ${REACH.toFixed(1)}, d);
        if (how.r > .25 + .6 * r2 && d > .35 && thin_ * uMuch * (.35 + .65 * fades) * (how.g > .15 ? .5 : 1.) > root.w) {
          float a = r * 6.283, edge = 1. - smoothstep(.2, .7, textureLod(uHow, uv + vec2(cos(a), sin(a)) * .28 / uFrom.z, 0.).r), len = how.g * (.45 + 1.1 * r2 * r2 + .35 * r) * (1. + 1.1 * edge) * (.25 + .75 * fades), t = blade.y;
          vec2 wind = vec2(.8, .6), side = normalize(vec2(to.z, -to.x)); float gust = vnoise(at * .16 - wind * uTime * .55), sway = (gust - .35) * .9 + .16 * sin(uTime * (3.1 + r) + a * 5. + at.x * 1.7);
          vec2 lean = vec2(cos(a), sin(a)) * (.22 + .62 * r2) + wind * sway * min(1., len * 7.); float wide = max((.0024 + .0088 * len) * (.7 + .6 * r) * (one > .75 ? 1.35 : 1.), d * uDot);
          transformed = vec3(at.x, how.a + uFrom.w - .006, at.y) + vec3(lean.x, 0., lean.y) * len * t * t + vec3(0., len * t * (1. - .3 * dot(lean, lean) * t), 0.); side = normalize(mix(side, vec2(-sin(a), cos(a)), .35)); transformed.xz += side * blade.x * wide * (1. - t * t * .85);
          // Blades stand in all directions, and light shines through them: whichever way the sun is, half of them glow.
          vec2 n = vec2(-side.y, side.x) * .75 + side * blade.x * .4; n *= sign(dot(n, uSun.xz) + 1e-4); vNormal = normalize((viewMatrix * vec4(normalize(vec3(n.x, .75, n.y)), 0.)).xyz);
          vec3 c = textureLod(uWhat, uv, 0.).rgb; float straw = step(.972, r2) + step(.5, how.b) * step(how.b, 1.5) * step(.35, r); c = mix(c, vec3(dot(c, vec3(.3, .59, .11))) * vec3(1.75, 1.4, .72), min(straw, 1.) * .75); vBlade = c * vec3(.9, 1., .85) * (.4 + .95 * t) * (.78 + .44 * r); vShade = .6 * t;
        } }`],
      ['varying vec3 vBlade; varying float vShade;', 'float sRough = mix(.62, .4, uWet), sMetal = 0.; vec3 sGlow = vec3(0.); diffuseColor.rgb = vBlade;', 'normal = normalize(vNormal);'], undefined, this.own);
    m.defines = { ...m.defines, LEAF: '' }; // the sun shines through them: see light.ts
    // Two carpets: short pieces with many blades near the wheel, larger ones with fewer and wider blades behind them.
    for (const [side, blades, parts] of [[0.5, 270, 2], [1, 170, 1]] as const) {
      const g = new THREE.InstancedBufferGeometry(), root: number[] = [], blade: number[] = [], idx: number[] = []; let seed = 7;
      const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < blades; i++) {
        const o = [chance(), chance(), chance(), i / blades], n = root.length / 4;
        for (let k = 0; k <= parts; k++) for (const s of k < parts ? [-1, 1] : [0]) { root.push(...o); blade.push(s, k / parts, 0); }
        for (let k = 0; k < parts; k++) { const a = n + k * 2; if (k < parts - 1) idx.push(a, a + 1, a + 3, a, a + 3, a + 2); else idx.push(a, a + 1, a + 2); }
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(blade.length), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(blade.length), 3));
      g.setAttribute('root', new THREE.Float32BufferAttribute(root, 4)); g.setAttribute('blade', new THREE.Float32BufferAttribute(blade, 3)); g.setIndex(idx);
      const c = new THREE.InstancedBufferAttribute(new Float32Array(3 * (side < 1 ? 1400 : 3000)), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('cell', c); g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.userData = { side }; this.cells.push(c); this.meshes.push(mesh); this.group.add(mesh);
    }
  }
  /** Have the overhead map ready before the camera comes down to the grass. */
  prepare() {
    if (this.world.region.snow) return;
    const r = this.renderer, was = r.getRenderTarget();
    r.setRenderTarget(this.map);
    try { r.compile(new THREE.Mesh(this.meshes[0].geometry, this.plan), this.eye, this.scene); }
    finally { r.setRenderTarget(was); }
  }
  update(dt: number, camera: THREE.PerspectiveCamera, high: boolean) {
    const on = !this.world.region.snow && !high && Turf.much > 0.05; this.group.visible = on && this.version >= 0;
    if (!on) { soils.uBlades.value = 0; if (Turf.much < 0.4) soils.uFine.value = 0; return; }
    const e = camera.getWorldPosition(new THREE.Vector3()), look = camera.getWorldDirection(new THREE.Vector3());
    this.wait -= dt;
    if (Math.hypot(e.x - this.last.x, e.z - this.last.z) > STEP || Number.isNaN(this.last.x) || Math.abs(e.y - this.last.y) > 3 || (this.version !== this.world.version && this.wait < 0)) this.draw(e);
    soils.uBlades.value = Turf.much; soils.uFine.value = Turf.much > 0.4 ? 1 : 0;
    this.own.uDot.value = (Math.tan((camera.fov * Math.PI) / 360) / this.renderer.domElement.height) * 1.05; this.own.uMuch.value = Turf.much;
    // Only what lies ahead.
    const l = Math.hypot(look.x, look.z), dx = look.x / (l || 1), dz = look.z / (l || 1), half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 0.12, steep = l < 0.75, c = Math.cos(Math.min(half, 3)), s = Math.sin(half);
    for (const m of this.meshes) {
      const one = m.userData.side as number, a = this.cells[this.meshes.indexOf(m)], reach = one < 1 ? CLOSE : REACH, near = one < 1 ? 0 : CLOSE - 1.6, n0 = Math.ceil(reach / one), cx = Math.floor(e.x / one), cz = Math.floor(e.z / one); let n = 0;
      for (let i = -n0; i <= n0; i++) for (let j = -n0; j <= n0; j++) {
        const x = (cx + i) * one, z = (cz + j) * one, u = x + one / 2 - e.x, v = z + one / 2 - e.z, d = Math.hypot(u, v);
        if (d > reach + one * 0.7 || d < near - one * 0.7 || n >= a.count) continue;
        if (!steep && d > 2.2) { const f = u * dx + v * dz, w = Math.abs(u * dz - v * dx); if (f * s - w * c < -one) continue; }
        a.setXYZ(n++, x, z, one);
      }
      a.clearUpdateRanges(); a.addUpdateRange(0, n * 3); a.needsUpdate = true; (m.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    }
  }
  private draw(e: THREE.Vector3) {
    const r = this.renderer, one = WIDE / POINTS, x = Math.round(e.x / one) * one, z = Math.round(e.z / one) * one, y = Math.round(e.y), was = [r.getRenderTarget(), r.shadowMap.autoUpdate, r.autoClear, this.scene.background, this.scene.environment] as const, colour = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    this.last.copy(e); this.version = this.world.version; this.wait = 1;
    this.eye.position.set(x, y + 8, z); this.eye.lookAt(x, y - 10, z); this.eye.updateMatrixWorld(); this.own.uFrom.value.set(x, z, WIDE, y); this.plan.uniforms.uBase.value = y;
    this.scene.overrideMaterial = this.plan; r.shadowMap.autoUpdate = false; r.autoClear = true; r.setClearColor(0, 0); this.scene.background = null;
    r.setRenderTarget(this.map); r.render(this.scene, this.eye);
    this.scene.overrideMaterial = null; r.setRenderTarget(was[0]); r.shadowMap.autoUpdate = was[1]; r.autoClear = was[2]; this.scene.background = was[3]; r.setClearColor(colour, alpha);
  }
  close() { this.group.removeFromParent(); this.map.dispose(); for (const m of this.meshes) m.geometry.dispose(); (this.meshes[0].material as THREE.Material).dispose(); this.plan.dispose(); }
}
