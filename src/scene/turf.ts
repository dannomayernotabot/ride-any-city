import * as THREE from 'three';
import { plan as machine } from '../machine';
import type { World } from '../world';
import { cover } from './cover';
import { GRASSY } from './ground';
import { LIT } from './light';
import { NOISE, patch } from './materials';
import { soils } from './textures';

/** Up to where blades stand close together, how far from the rider they still stand on a lawn, in metres, and how far in a meadow. */
const CLOSE = 7, REACH = 22, FAR = 60;
/** The carpets, from near to far: the side of one piece, how many blades it has, of how many parts each, and how many pieces there may be. */
const CARPETS = [[0.5, 270, 2, 1400], [1, 170, 1, 3000], [4, 200, 1, 700]] as const;
/** A map of what grows here, drawn from above: how wide it is in metres and in points, and after how many metres it is drawn anew. */
interface Plan { wide: number; points: number; step: number; map: THREE.WebGLRenderTarget; own: Record<'uHow' | 'uWhat' | 'uFrom', THREE.IUniform>; last: THREE.Vector3; version: number; wait: number }
const plan = (wide: number, points: number, step: number): Plan => {
  const map = new THREE.WebGLRenderTarget(points, points, { count: 2, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  return { wide, points, step, map, own: { uHow: { value: map.textures[0] }, uWhat: { value: map.textures[1] }, uFrom: { value: new THREE.Vector4() } }, last: new THREE.Vector3(NaN, 0, NaN), version: -1, wait: 0 };
};
/** A blade is thin and moves: two looks at the shadows are enough, and nobody sees what it mirrors, except that it gleams when you look towards the sun. That is most of what a meadow costs. */
const plain = (s: string) => s.replace('#include <shadowmap_pars_fragment>', THREE.ShaderChunk.shadowmap_pars_fragment.replace(/int many = [^;]+;/, 'int many = 2;').replace(', 5, turn)', ', 2, turn)').replace(/wide = o\.w > 0\. \? smoothstep[^:]+: 0\./, 'wide = 0.')).replace('#include <lights_fragment_maps>', `{ float to_ = max(dot(normalize(litAt - cameraPosition), uLxAll[${LIT.sun}].xyz), 0.); reflectedLight.directDiffuse *= 1. + 1.6 * to_ * to_; }`);
/** The layer of the camera that sees nothing but the ground. */
export const FLOOR = 5;

/**
 * Grass that stands up and moves in the wind. The ground around the rider is drawn once from above, as a map that says how tall it grows and in which colour.
 * A blade looks up its own place there, so it stands wherever the ground shows lawn, down to the strip along a kerb, and nobody has to plant it.
 */
export class Turf {
  readonly group = new THREE.Group();
  /** 0 to 1: how much of it this computer can draw. */
  static readonly most = machine.turf;
  static much = Turf.most;
  /** One map for all grass, and a coarse one for the meadows beyond it. */
  private near = plan(64, Turf.most ? 640 : 8, 4); private far = plan(136, 272, 8);
  private eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 60);
  private plan = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...cover, uBase: { value: 0 }, uLand: { value: 1 } },
    vertexShader: 'uniform vec3 uGroundGrid; in vec4 tint; in vec2 grid; out vec4 vTint; out vec2 vGrid; out vec3 vSpot; void main(){ vTint = tint; vGrid = grid; vec4 p = modelMatrix * vec4(position, 1.); vSpot = p.xyz; vSpot.xz = p.xz * uGroundGrid.z + uGroundGrid.xy; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* glsl */ `precision highp sampler2DArray; in vec4 vTint; in vec2 vGrid; in vec3 vSpot; uniform float uBase, uLand; layout(location = 0) out vec4 oHow; layout(location = 1) out vec4 oWhat; ${NOISE} ${GRASSY}
      void main(){
        float byte_ = floor(vTint.a * 255. + .5), kind = floor(byte_ / 16. + .5), sub = byte_ - kind * 16., dry = 0., on = 0.; vec2 at = vSpot.xz; vec3 c = pow(vTint.rgb, vec3(2.2));
        if (kind > 1.5 && kind < 2.5) on = 1.;
        else if (kind > 8.5 && kind < 9.5) { vec3 cv = photo_(at, vGrid.y, dFdx(at), dFdy(at)); on = cv.x < -.5 ? step(vGrid.x, .5) : 1. - smoothstep(.44, .54, cv.x + (vnoise(at * 1.7) - .5) * .13); if (cv.x > -.5 && cv.z < .5) { dry = smoothstep(.45, .95, cv.y); c = photoGreen(dry); } }
        vec2 worn; vec3 g = green_(at, c, dry, worn); float tall = tall_(at, sub); if (sub > .5) worn *= .12; if (sub > .5 && sub < 1.5) g = meadow_(at, g);
        oHow = vec4(on * uLand * (1. - .8 * worn.x) * (1. - .6 * worn.y), tall, sub, vSpot.y - uBase); oWhat = vec4(g, 1.);
      }`,
  });
  private own = { uDot: { value: 0.002 }, uMuch: { value: 1 } };
  private carpets: { mesh: THREE.Mesh; cells: THREE.InstancedBufferAttribute; one: number; near: number; reach: number; /** Its places around the rider, the nearest first: what stands in front hides what is behind before that costs anything. */ order: [number, number][] }[] = [];
  constructor(private world: World, private scene: THREE.Scene, private renderer: THREE.WebGLRenderer) {
    // Water keeps its calm where the ground keeps its kind, and a lake is as calm as a lawn is green: no grass on it.
    this.plan.onBeforeRender = (_r, _s, _c, _g, o) => { this.plan.uniforms.uLand.value = o.userData.water ? 0 : 1; this.plan.uniformsNeedUpdate = true; };
    this.eye.layers.set(FLOOR); this.eye.up.set(0, 0, -1);
    // Both maps are read by the same program.
    const skin = (from: Plan) => { const m = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }) as unknown as THREE.MeshStandardMaterial, 'turf', [/* glsl */ `
      attribute vec4 root; attribute vec3 blade; attribute vec3 cell; uniform sampler2D uHow, uWhat; uniform vec4 uFrom; uniform float uDot, uMuch, uTime; uniform vec3 uSun; varying vec3 vBlade; varying float vShade; ${NOISE}`, /* glsl */ `
      vBlade = vec3(0.); vShade = 0.; vNormal = vec3(0., 0., 1.); transformed = vec3(0., -1e3, 0.);
      { float turn = floor(h21(cell.xy) * 4.) * 1.5708, one = cell.z, s = sin(turn), k = cos(turn); vec2 q = root.xy - .5, at = cell.xy + (vec2(q.x * k - q.y * s, q.x * s + q.y * k) + .5) * one; float r = fract(root.z + h21(cell.xy + 7.)), r2 = fract(root.w * 7.3 + r * 3.1);
        vec2 uv = vec2(at.x - uFrom.x, uFrom.y - at.y) / uFrom.z + .5; vec4 how = textureLod(uHow, uv, 0.); vec3 to = cameraPosition - vec3(at.x, how.a + uFrom.w, at.y); float d = length(to), thin_ = one > 2. ? smoothstep(9., 16., d) : one > .75 ? smoothstep(${(CLOSE - 1.5).toFixed(1)}, ${CLOSE.toFixed(1)}, d) : 1. - smoothstep(${(CLOSE - 1.5).toFixed(1)}, ${CLOSE.toFixed(1)}, d);
        float fades = 1. - smoothstep(${(REACH * 0.62).toFixed(1)}, ${REACH.toFixed(1)}, d);
        // Tall blades hide each other. So there are only as many as it takes to cover the ground at that distance. Far away they get lower, and fewer, until the ground has their place.
        bool tall = how.g > .15; float line = max(.0085, 1.4 * d * uDot), sink = 1., much = thin_ * uMuch * (.35 + .65 * fades);
        if (tall) { much = thin_ * uMuch * min(1., 6. / (max(d, 1.5) * line * (one > 2. ? 10. : one > .75 ? 170. : 1080.))); if (one > .75 && one < 2.) much *= 1. - smoothstep(14., 22., d); if (one > 2.) much *= 1. - .85 * smoothstep(24., ${FAR.toFixed(1)}, d); sink = clamp((much - root.w) / (much * .3 + 1e-4), 0., 1.) * (1. - .9 * smoothstep(18., ${FAR.toFixed(1)}, d)); fades = 1.; }
        if (how.r > .25 + .6 * r2 && d > .35 && much > root.w && (tall || one < 2.)) {
          // The longest blades must not all lean the same way.
          float a = (tall ? fract(r + root.x * 7.3) : r) * 6.283, edge = 1. - smoothstep(.2, .7, textureLod(uHow, uv + vec2(cos(a), sin(a)) * .28 / uFrom.z, 0.).r), len = how.g * (.45 + 1.1 * r2 * r2 + .35 * r) * (1. + 1.1 * edge) * (.25 + .75 * fades) * sink, t = blade.y;
          vec2 wind = vec2(.8, .6), side = normalize(vec2(to.z, -to.x)); float gust = vnoise(at * .16 - wind * uTime * .55), sway = (gust - .35) * .9 + .16 * sin(uTime * (3.1 + r) + a * 5. + at.x * 1.7);
          vec2 lean = vec2(cos(a), sin(a)) * (tall ? .12 + .36 * r2 : .22 + .62 * r2) + wind * sway * min(1., len * 7.); float wide = max((.0024 + .0088 * len) * (.7 + .6 * r) * (one > .75 ? 1.35 : 1.), d * uDot * (one > 2. ? 1.5 : 1.));
          transformed = vec3(at.x, how.a + uFrom.w - .006, at.y) + vec3(lean.x, 0., lean.y) * len * t * t + vec3(0., len * t * (1. - .3 * dot(lean, lean) * t), 0.); side = normalize(mix(side, vec2(-sin(a), cos(a)), .35)); transformed.xz += side * blade.x * wide * (1. - t * t * .85);
          // Blades stand in all directions, and light shines through them: whichever way the sun is, half of them glow.
          vec2 n = vec2(-side.y, side.x) * .75 + side * blade.x * .4; n *= sign(dot(n, uSun.xz) + 1e-4); vNormal = normalize((viewMatrix * vec4(normalize(vec3(n.x, .75, n.y)), 0.)).xyz);
          vec3 c = textureLod(uWhat, uv, 0.).rgb; float straw = step(.972, r2) + step(.5, how.b) * step(how.b, 1.5) * step(.35, r); c = mix(c, vec3(dot(c, vec3(.3, .59, .11))) * vec3(1.75, 1.4, .72), min(straw, 1.) * .75); vBlade = c * vec3(.9, 1., .85) * (.4 + .95 * t) * (.78 + .44 * r); vShade = .6 * t;
          if (tall) { float off = smoothstep(10., 38., d); vec2 low = normalize(uSun.xz + 1e-4) * .24; vBlade = mix(vBlade, c * (.84 + .3 * r), off); vShade = mix(vShade, .6, off); vNormal = normalize(mix(vNormal, normalize((viewMatrix * vec4(low.x, 1., low.y, 0.)).xyz), off)); }
        } }`],
      ['varying vec3 vBlade; varying float vShade;', 'vec3 sGlow = vec3(0.); diffuseColor.rgb = vBlade;', 'normal = normalize(vNormal);'], plain, { ...this.own, ...from.own });
      m.defines = { ...m.defines, LEAF: '' }; return m; }; // the sun shines through them: see light.ts
    const skins = [skin(this.near), skin(this.far)];
    // Small pieces with many blades near the wheel, larger ones with fewer and wider blades behind them.
    for (const [k, [one, blades, parts, most]] of CARPETS.entries()) {
      const g = new THREE.InstancedBufferGeometry(), root: number[] = [], blade: number[] = [], idx: number[] = []; let seed = 7;
      const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < blades; i++) {
        const o = [chance(), chance(), chance(), i / blades], n = root.length / 4;
        for (let k = 0; k <= parts; k++) for (const s of k < parts ? [-1, 1] : [0]) { root.push(...o); blade.push(s, k / parts, 0); }
        for (let k = 0; k < parts; k++) { const a = n + k * 2; if (k < parts - 1) idx.push(a, a + 1, a + 3, a, a + 3, a + 2); else idx.push(a, a + 1, a + 2); }
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(blade.length), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(blade.length), 3));
      g.setAttribute('root', new THREE.Float32BufferAttribute(root, 4)); g.setAttribute('blade', new THREE.Float32BufferAttribute(blade, 3)); g.setIndex(idx);
      const c = new THREE.InstancedBufferAttribute(new Float32Array(3 * most), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('cell', c); g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, skins[k >> 1]), reach = [CLOSE, REACH, FAR][k], order: [number, number][] = [], n = Math.ceil(reach / one); mesh.frustumCulled = false; mesh.receiveShadow = true;
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (Math.hypot(i, j) * one < reach + one * 1.5) order.push([i, j]);
      order.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); this.carpets.push({ mesh, cells: c, one, near: [0, CLOSE - 1.6, 9][k], reach, order }); this.group.add(mesh);
    }
  }
  /** Have the overhead map ready before the camera comes down to the grass. */
  prepare() {
    if (this.world.region.snow || !Turf.most) return;
    const r = this.renderer, was = r.getRenderTarget();
    r.setRenderTarget(this.near.map);
    try { r.compile(new THREE.Mesh(this.carpets[0].mesh.geometry, this.plan), this.eye, this.scene); }
    finally { r.setRenderTarget(was); }
  }
  update(dt: number, camera: THREE.PerspectiveCamera, high: boolean) {
    const on = !this.world.region.snow && !high && Turf.much > 0.05; this.group.visible = on && this.near.version >= 0;
    if (!on) { soils.uBlades.value = 0; if (Turf.much < 0.4) soils.uFine.value = 0; return; }
    const e = camera.getWorldPosition(new THREE.Vector3()), look = camera.getWorldDirection(new THREE.Vector3());
    // Is there a meadow in sight?
    let wild = false;
    for (const { data: { tall } } of this.world.tiles.values()) if (tall) for (let i = 0; i < tall.length; i += 4) if (e.x > tall[i] - FAR && e.z > tall[i + 1] - FAR && e.x < tall[i + 2] + FAR && e.z < tall[i + 3] + FAR) wild = true;
    for (const p of wild ? [this.near, this.far] : [this.near]) {
      p.wait -= dt;
      if (Math.hypot(e.x - p.last.x, e.z - p.last.z) > p.step || Number.isNaN(p.last.x) || Math.abs(e.y - p.last.y) > 3 || (p.version !== this.world.version && p.wait < 0)) this.draw(e, p);
    }
    soils.uBlades.value = Turf.much; soils.uFine.value = Turf.much > 0.4 ? 1 : 0;
    this.own.uDot.value = (Math.tan((camera.fov * Math.PI) / 360) / this.renderer.domElement.height) * 1.05; this.own.uMuch.value = Turf.much;
    // Only what lies ahead.
    const l = Math.hypot(look.x, look.z), dx = look.x / (l || 1), dz = look.z / (l || 1), half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 0.12, steep = l < 0.75, c = Math.cos(Math.min(half, 3)), s = Math.sin(half);
    for (const { mesh: m, cells: a, one, near, reach, order } of this.carpets) {
      if (reach === FAR && !(m.visible = wild)) continue;
      const cx = Math.floor(e.x / one), cz = Math.floor(e.z / one); let n = 0;
      for (const [i, j] of order) {
        const x = (cx + i) * one, z = (cz + j) * one, u = x + one / 2 - e.x, v = z + one / 2 - e.z, d = Math.hypot(u, v);
        if (d > reach + one * 0.7 || d < near - one * 0.7 || n >= a.count) continue;
        if (!steep && d > 2.2) { const f = u * dx + v * dz, w = Math.abs(u * dz - v * dx); if (f * s - w * c < -one) continue; }
        a.setXYZ(n++, x, z, one);
      }
      a.clearUpdateRanges(); a.addUpdateRange(0, n * 3); a.needsUpdate = true; (m.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    }
  }
  private draw(e: THREE.Vector3, p: Plan) {
    const r = this.renderer, one = p.wide / p.points, half = p.wide / 2, x = Math.round(e.x / one) * one, z = Math.round(e.z / one) * one, y = Math.round(e.y), was = [r.getRenderTarget(), r.shadowMap.autoUpdate, r.autoClear, this.scene.background, this.scene.environment] as const, colour = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    p.last.copy(e); p.version = this.world.version; p.wait = 1;
    Object.assign(this.eye, { left: -half, right: half, top: half, bottom: -half }); this.eye.updateProjectionMatrix();
    this.eye.position.set(x, y + p.wide / 8, z); this.eye.lookAt(x, y - 10, z); this.eye.updateMatrixWorld(); p.own.uFrom.value.set(x, z, p.wide, y); this.plan.uniforms.uBase.value = y;
    this.scene.overrideMaterial = this.plan; r.shadowMap.autoUpdate = false; r.autoClear = true; r.setClearColor(0, 0); this.scene.background = null;
    r.setRenderTarget(p.map); r.render(this.scene, this.eye);
    this.scene.overrideMaterial = null; r.setRenderTarget(was[0]); r.shadowMap.autoUpdate = was[1]; r.autoClear = was[2]; this.scene.background = was[3]; r.setClearColor(colour, alpha);
  }
  close() { this.group.removeFromParent(); for (const p of [this.near, this.far]) p.map.dispose(); for (const { mesh: m } of this.carpets) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } this.plan.dispose(); }
}
