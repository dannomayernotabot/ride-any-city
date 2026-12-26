import * as THREE from 'three';
import { Air, COVER } from './film/air';
import { Clock, HALF, Pass, SHEET, SOUND, SPLIT, steps, WHERE } from './film/kit';
import { Eye, Film } from './film/lens';
import { Body } from './film/marks';
import { SHINE } from './film/mirror';
import { Steady, tremble } from './film/steady';
import { Sunlit, Touch } from './film/touch';
import { world } from './materials';
import { phone, plan } from '../machine';
import type { Sky } from './sky';
import { mirror as forWater, prepareMirror, stir, water } from './water';

interface Program { isReady(): boolean; getUniforms(): unknown }
const READY: Program[] = [], kindOf = (o: THREE.Mesh) => (o instanceof THREE.InstancedMesh ? (o.instanceColor ? 2 : 1) : o instanceof THREE.SkinnedMesh ? 3 : 0);
const only = (list: THREE.Object3D[]) => Object.assign(new THREE.Object3D(), { traverse: (f: (o: THREE.Object3D) => void) => list.forEach(f), traverseVisible: () => {} });

/** What the camera is to film. low: the lowest ground around, where haze gathers. me: the rider. dt: seconds since the last picture. */
export interface Shot { far: THREE.Scene; farCamera: THREE.PerspectiveCamera; near: THREE.Scene; camera: THREE.PerspectiveCamera; sky: Sky; me: THREE.Object3D; low: number; dt: number; blend?: number }

/** How many million points are drawn, from the best computers to the weakest. The full picture is put together from several frames, so fewer points cost less than one would think. */
const STEPS = [3.4, 2.2, 1.5, 1.05, 0.75, 0.52, 0.36];
/** Smallest part of its width that a picture is drawn in. */ const LEAST = 0.55;

/**
 * The camera. Films the city and what lies behind it, adds shade in the corners and the air in between, gathers the frames into
 * a steady picture, sets the exposure and develops the film. The parts are in the folder film.
 */
export class Post {
  calls = 0; tris = 0; /** Points of the finished picture for one point of the page. */ ratio = 1; /** Width that is drawn, as a part of the finished width. */ scale = 1;
  clock: Clock; /** Times each part by itself, for shots/views.mjs. */ timing = false;
  private full: THREE.WebGLRenderTarget; private whole: THREE.WebGLRenderTarget;
  private sunlit = new Sunlit(); private touch: Touch; private compose: Pass; private air: Air; private steady: Steady; private eye: Eye; private film: Film; private body = new Body();
  private in = new THREE.Vector2(1, 1); private out = new THREE.Vector2(1, 1); private common: Record<string, THREE.IUniform>;
  private step: number; /** Whether the graphics card builds its shaders without holding up the page. */ private aside: boolean; /** Seconds from one picture to the next, on average. */ private usual = 0; private before = 0; private capped = false; private slow = 0; private quick = 0; private patience = 12; private raised = 1e9;
  private n = 0; private still = 0; private fresh = true; private view = new THREE.Matrix4(); private proj = new THREE.Matrix4(); private place = new THREE.Vector3(); private ahead = new THREE.Vector3(); private light: unknown = null;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.step = plan.step; this.aside = !phone || !!renderer.extensions.get('KHR_parallel_shader_compile');
    renderer.domElement.addEventListener('webglcontextlost', () => { this.pending = null; this.practised = false; this.needs = new WeakMap(); });
    // The timer extension, its queries and the previous frame belong to the old context.
    renderer.domElement.addEventListener('webglcontextrestored', () => { this.clock = new Clock(renderer); this.fresh = true; });
    this.clock = new Clock(renderer);
    const half = { type: THREE.HalfFloatType, depthBuffer: false };
    this.full = new THREE.WebGLRenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.whole = new THREE.WebGLRenderTarget(4, 4, half);
    const [pic, mark] = this.full.textures;
    this.common = {
      tDepth: { value: this.full.depthTexture }, uLens: { value: new THREE.Vector4() }, uLensFar: { value: new THREE.Vector4() }, uIn: { value: this.in }, uJit: { value: new THREE.Vector2() },
      uTurn: { value: new THREE.Matrix4() }, uPast: world.back, uFrame: { value: 0 }, uBase: { value: 1 }, uOdd: { value: new THREE.Vector2() },
    };

    prepareMirror(this.common);
    this.air = new Air(this.common, this.sunlit);
    this.touch = new Touch(this.common, this.sunlit, this.air.on.uOpen, mark);
    this.compose = new Pass({ ...this.common, ...this.air.on, tPic: { value: pic }, tShade: { value: this.touch.out.textures[0] }, uWarm: { value: new THREE.Color() }, tMark: { value: mark }, tMirror: { value: this.touch.out.textures[1] } }, /* glsl */ `
      uniform highp sampler2D tPic; uniform sampler2D tShade; uniform vec3 uWarm; ${WHERE} ${SOUND} ${HALF} ${COVER} ${SHINE}
      void main() {
        ivec2 p = ivec2(gl_FragCoord.xy), last = ivec2(uIn) - 1; vec2 uv = gl_FragCoord.xy / uIn; vec3 c = texelFetch(tPic, p, 0).rgb; float d = texelFetch(tDepth, p, 0).x;
        if (!sound(c) || c.r + c.g + c.b < 0.) c = vec3(.1); c = min(c, 400.); // one broken point must not spoil the picture
        if (d < ${SPLIT}) { // smooth the shading, but not across edges, and small shadows less than the rest
          float z = away(d), all = 0., all2 = 0.; vec2 sum = vec2(0.); float small_ = 0., metres = 2. * z * z / abs(uLens.w) / ${SPLIT}; ivec2 end = textureSize(tShade, 0) - 1;
          float r = texelFetch(tDepth, min(p + ivec2(1, 0), last), 0).x - d, l = d - texelFetch(tDepth, max(p - ivec2(1, 0), ivec2(0)), 0).x, t = texelFetch(tDepth, min(p + ivec2(0, 1), last), 0).x - d, b = d - texelFetch(tDepth, max(p - ivec2(0, 1), ivec2(0)), 0).x;
          vec2 slope = vec2(abs(r) < abs(l) ? r : l, abs(t) < abs(b) ? t : b);
          for (int j = -2; j <= 1; j++) for (int i = -2; i <= 1; i++) {
            ivec2 h = clamp((p - uOdd) / 2 + ivec2(i, j) + ((p - uOdd) & 1), ivec2(0), end), q = whole_(h); float w = 1e-3 + exp(-abs(texelFetch(tDepth, q, 0).x - d - dot(slope, vec2(q - p))) * metres * 9. / (.12 + z * .02));
            vec3 s = texelFetch(tShade, h, 0).xyz; vec2 o = vec2(q - p); float w2 = w * exp(-dot(o, o) * .09); sum += s.xy * w; all += w; small_ += s.z * w2; all2 += w2;
          }
          vec4 m = texelFetch(tMark, p, 0); vec3 more = vec3(0.); if (m.z < .5 && m.w > .01) c = shine(c, m, p, d, slope, metres, mat3(uTurn) * normalize(place(uv, d)), more);
          // Between leaves there are corners everywhere, but none on the picture of a far tree. So all crowns get the same shade, near and far; the dark inside them is in their colours already.
          vec2 got = m.z > 1.1 && m.w > 1.5 ? vec2(.8, 0.) : sum / all; float ao = mix(1., got.x, smoothstep(.75, 1.6, z)), light = dot(c, vec3(.3, .59, .11));
          // Corners lose light of the sky. Small shadows lose that of the sun, which is warmer, so what is left is blue. What shines by itself loses nothing.
          c *= mix(mix(vec3(ao), vec3(1.), .55 * smoothstep(.35, 1.6, light)) * mix(vec3(1.06, 1., .95), vec3(1.), ao), vec3(1.), got.y) * mix(vec3(1.), 1. / (1. + uWarm * got.y / max(1. - got.y, .02)), 1. - small_ / all2); c += more;
        }
        c = cover(c, place(uv, d), d, uv); gl_FragColor = vec4(sound(c) ? c : vec3(.1), 1.);
      }`);
    this.steady = new Steady(this.common, this.whole.texture, mark);
    this.eye = new Eye(this.common);
    this.film = new Film(this.common, this.eye.glow[0].texture, mark);
  }

  /** Fits the picture to the window, and what is drawn to what the computer can do. */
  size() {
    const r = this.renderer, page = innerWidth * innerHeight / 1e6, best = Math.min(devicePixelRatio || 1, plan.ratio), points = STEPS[this.step];
    this.ratio = Math.min(best, Math.sqrt(points / page) / LEAST, r.capabilities.maxTextureSize / Math.max(innerWidth, innerHeight));
    r.setPixelRatio(this.ratio); r.setSize(innerWidth, innerHeight);
    r.getDrawingBufferSize(this.out); this.out.set(Math.max(4, this.out.x), Math.max(4, this.out.y));
    this.scale = Math.min(1, Math.sqrt(points / (page * this.ratio * this.ratio)));
    if (this.scale > 0.94) this.scale = 1; // hardly less work, but softer
    const w = Math.round(this.out.x * this.scale), h = Math.round(this.out.y * this.scale);
    this.in.set(w, h);
    this.full.setSize(w, h); this.whole.setSize(w, h); this.touch.out.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.air.shafts.size(Math.ceil(w / 4), Math.ceil(h / 4));
    this.steady.pair.size(this.out.x, this.out.y); this.eye.size(this.out.x, this.out.y);
    water.uSteps.value = this.step < 3 ? 14 : this.step < 5 ? 7 : 0;
    this.fresh = true;
  }

  /** Watches how long the pictures take. Draws fewer points where the computer can't keep up, and more again when it has been quick for a while. */
  pace(real: number) {
    // A phone that saves its battery shows thirty pictures a second, whatever is in them. Then fewer points would only make them worse.
    this.usual += (real - this.usual) * Math.min(1, real * 2);
    const gpu = this.clock.ms.frame, late = gpu === undefined || this.capped ? real > 1 / (this.capped ? 25 : 38) : gpu > 14.5 && real > 1 / 57, early = gpu === undefined ? real < 1 / 56 : gpu < 7.5 && real < 1 / 50;
    this.slow = late ? this.slow + real : Math.max(0, this.slow - real * 2); this.quick = early ? this.quick + real : 0; this.raised += real;
    if (this.slow > 1.6 && this.step < STEPS.length - 1) {
      if (this.raised < 20) this.patience *= 3; // that was too much for it, so don't try again soon
      if (phone && this.before && this.usual > this.before * 0.94 && Math.abs(this.usual - 1 / 30) < 0.0025) { this.capped = true; this.step--; }
      else { this.before = this.usual; this.step++; }
      this.slow = this.quick = 0; delete this.clock.ms.frame; this.size();
    } else if (this.quick > this.patience && this.step > plan.best) {
      this.quick = 0;
      const was = this.scale * this.ratio; this.step--;
      if (Math.min(1, Math.sqrt(STEPS[this.step] / (innerWidth * innerHeight / 1e6))) <= was) return; // already as good as it gets
      this.raised = 0; delete this.clock.ms.frame; this.size();
    }
  }

  /** From 1 down to 0: how much there is left for extras like grass once the picture itself has to be drawn with fewer points. */
  get ease() { return Math.min(1, 1 - (this.step - 2) / 4); }

  /** Lets the graphics card get ready for what is in the scenes while the map is still on its way. Otherwise it would do that when the first street should appear. */
  prepare(far: THREE.Scene, farCamera: THREE.Camera, near: THREE.Scene, camera: THREE.Camera, me: THREE.Object3D, flight = false) {
    const r = this.renderer;
    this.body.update(me);
    r.setRenderTarget(this.full);
    r.compile(far, farCamera);
    // During the descent introduce() brings in the nearby meshes a program at a time.
    if (!flight) r.compile(near, camera);
    r.compile(only([...steps].map((q) => new THREE.Mesh(SHEET, q.material as THREE.Material))), camera, this.nothing);
    this.shadows(near, camera, near);
    r.setRenderTarget(null);
    r.compile(only([new THREE.Mesh(SHEET, this.film.look)]), camera, this.nothing);
    r.getContext().flush(); // or all of it would lie in the browser until the first picture
  }

  private shadows(near: THREE.Scene, camera: THREE.Camera, part: THREE.Object3D) {
    const r = this.renderer;
    // Whatever throws a shadow is drawn with a shader of its own for that, and without haze.
    const casts: THREE.Mesh[] = [], looks: THREE.Mesh['material'][] = [], fog = near.fog;
    if (plan.shade) part.traverse((o) => { if (o instanceof THREE.Mesh && o.castShadow && !Array.isArray(o.material)) casts.push(o); });
    for (const o of casts) {
      const m = o.material as THREE.MeshStandardMaterial, depth = this.plain(m), own = (o.customDepthMaterial ?? depth) as THREE.MeshDepthMaterial;
      looks.push(m); o.material = own;
      // Exactly what three.js hands over when it draws the shadow, or it would build another shader then.
      own.side = depth.side; own.map = m.map ?? null; own.alphaMap = m.alphaMap ?? null; own.alphaTest = m.alphaToCoverage ? .5 : m.alphaTest;
    }
    near.fog = null;
    try { r.compile(only(casts), camera, near); }
    finally { near.fog = fog; casts.forEach((o, i) => { o.material = looks[i]; }); }
  }
  /** What throws the shadow of something that has no shader of its own for it. */
  private plain(m: THREE.MeshStandardMaterial) { const side = m.shadowSide ?? [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide][m.side]; return this.dark[side + (m.map ? 3 : 0) + (m.alphaToCoverage || m.alphaTest > 0 ? 6 : 0)]; }
  private nothing = new THREE.Scene(); private dark = Array.from({ length: 12 }, (_, i) => new THREE.MeshDepthMaterial({ side: (i % 3) as THREE.Side }));

  /** Waits until the graphics card has everything it was asked for, but not for ever. The page goes on meanwhile. */
  async finished(most: number, tell?: (share: number) => void) {
    const list = this.renderer.info.programs as unknown as Program[], all = list.slice(), until = performance.now() + most;
    while (performance.now() < until && all.some((p) => list.includes(p) && !p.isReady())) { tell?.(all.filter((p) => p.isReady()).length / all.length); await new Promise((ok) => setTimeout(ok, 16)); }
    for (const [i, p] of all.entries()) if (list.includes(p) && p.isReady()) {
      p.getUniforms();
      // Many phones build a shader only when somebody asks for it, and hold up the page meanwhile. So one after the other.
      if (!this.aside) { tell?.(i / all.length); await new Promise((ok) => setTimeout(ok, 0)); }
    }
  }

  /** The card still has to put each shader together with its input and output the first time it draws. Let it do that while the streets load. */
  async rehearse(near: THREE.Scene, camera: THREE.Camera, samples: THREE.Group, weather: THREE.Points[]) {
    const r = this.renderer, gl = r.getContext() as WebGL2RenderingContext, scene = new THREE.Scene();
    r.setRenderTarget(this.full); r.compile(only([...samples.children, ...weather]), camera, near); r.setRenderTarget(null); gl.flush();
    await this.finished(4000);
    if (samples.parent?.parent !== near) return;
    scene.environment = near.environment; scene.fog = near.fog;
    for (const o of near.children) if (o instanceof THREE.DirectionalLight) { o.shadow.needsUpdate = true; scene.children.push(o); }
    scene.children.push(samples, ...weather); samples.visible = true;
    samples.traverse((o) => { const p = o instanceof THREE.Mesh && this.program(o.material); if (p) this.shown.add(p); });
    const to = new THREE.WebGLRenderTarget(1, 1, { count: 2, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    r.setRenderTarget(to);
    try { r.render(scene, camera); }
    finally { r.setRenderTarget(null); samples.visible = false; to.dispose(); }
    await this.idle(gl);
  }

  hills(far: THREE.Scene, camera: THREE.Camera) {
    const r = this.renderer, was = r.getRenderTarget();
    r.setRenderTarget(this.full); r.compile(far, camera); r.setRenderTarget(was);
  }

  async distance(far: THREE.Scene, camera: THREE.Camera) {
    // Finish the hills before sending the large buffers of the streets. Otherwise the upload waits for the first drawing.
    const r = this.renderer, gl = r.getContext() as WebGL2RenderingContext;
    stir(r);
    r.setRenderTarget(this.full);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
    try { r.render(far, camera); }
    finally { gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); r.setRenderTarget(null); }
    this.practise();
    await this.idle(gl);
  }

  /** The steps of the film have a first time too. So each one runs once on the picture of the hills, into the picture that it will always fill, before there is anything to see. The page itself gets one point. */
  private practise() {
    if (this.practised) return;
    const r = this.renderer, pic = this.full.textures[0], o = new THREE.Vector3(), sun = new THREE.Vector4(0.5, 0.5, 0, 1);
    if (!phone || this.step < 5) this.touch.run(r, o, o, 1, 1, this.steady.pair.now.texture, 0); else this.touch.clear(r);
    this.air.draw(r, o, this.in, true, false); this.compose.run(r, this.whole); this.steady.run(r, 0, true, this.scale); this.eye.run(r, pic, sun, 0, 0, true);
    r.setScissor(0, 0, 1, 1); r.setScissorTest(true);
    try { this.film.run(r, pic, this.eye.pair.now.texture, sun, new THREE.Color(), 0, 0.5); }
    finally { r.setScissorTest(false); }
    this.practised = this.fresh = true;
  }
  private practised = false;

  private async idle(gl: WebGL2RenderingContext) {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), until = performance.now() + 6000;
    gl.flush();
    if (fence) {
      while (performance.now() < until && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) await new Promise((ok) => setTimeout(ok, 10));
      gl.deleteSync(fence);
    }
  }

  // During the flight another upload can wait behind the first draw of a new shader. Leave the page free until that draw has finished.
  private pending: WebGLSync | null = null;
  busy() {
    if (!this.pending) return false;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl.clientWaitSync(this.pending, 0, 0) === gl.TIMEOUT_EXPIRED) return true;
    gl.deleteSync(this.pending); this.pending = null;
    return false;
  }
  private shown = new WeakSet<Program>();
  private program(m: THREE.Material) { return (this.renderer.properties.get(m) as { currentProgram?: Program }).currentProgram; }
  /** The shaders that a material needs for a single thing, for a crowd, for a crowd in many colours and for something that bends. READY once all of them have been drawn. */
  private needs = new WeakMap<THREE.Material, Program[][]>(); private known = 0;
  /** What a mesh is drawn with. The first one throws its shadow, if it has any. */
  private wears(o: THREE.Mesh): { m: THREE.Material; shade: boolean }[] {
    if (Array.isArray(o.material)) return o.material.filter((m) => m.visible).map((m) => ({ m, shade: false }));
    const m = o.material; if (!m.visible) return [];
    return o.castShadow && plan.shade ? [{ m: o.customDepthMaterial ?? this.plain(m as THREE.MeshStandardMaterial), shade: true }, { m, shade: false }] : [{ m, shade: false }];
  }
  private lacks(m: THREE.Material, kind: number) { return m.visible && this.needs.get(m)?.[kind] !== READY; }
  /** Whatever joins the scene stays out of the picture until its shaders are there. Otherwise the page would stand still while the card builds them.
   * flying: a lot arrives while the camera comes down. The card builds it all at once, but only one new shader is drawn in any one picture. */
  private introduce(scene: THREE.Scene, camera: THREE.Camera, flying: boolean) {
    const r = this.renderer, late: THREE.Mesh[] = [], wait: THREE.Mesh[] = [], added = new Set<Program>(), sent = !!this.pending, free = !this.busy() && (flying || sent); // on a ride, only once the card has caught up
    scene.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.Material | THREE.Material[], kind = kindOf(o);
      if (Array.isArray(m) ? m.some((q) => this.lacks(q, kind)) : this.lacks(m, kind) || (o.castShadow && plan.shade && m.visible && this.lacks(o.customDepthMaterial ?? this.plain(m as THREE.MeshStandardMaterial), kind))) late.push(o);
    });
    if (!late.length) return { wait, added };
    const fresh = late.filter((o) => this.wears(o).some(({ m }) => !this.needs.get(m)?.[kindOf(o)]));
    if (fresh.length) {
      const part = only(fresh);
      r.compile(part, camera, scene); this.shadows(scene, camera, part);
      for (const o of fresh) for (const { m } of this.wears(o)) {
        const all = this.needs.get(m) ?? [], { programs } = r.properties.get(m) as { programs?: Map<string, Program> };
        all[kindOf(o)] ??= [...programs?.values() ?? []]; this.needs.set(m, all);
      }
    }
    // Asking for the result of one shader makes the page wait for everything sent before it. So never in a picture that has sent new ones.
    const count = r.info.programs?.length ?? 0, ask = free && count === this.known, until = performance.now() + 24; this.known = count;
    let more = false;
    for (const o of late) {
      const kind = kindOf(o); let ok = true;
      for (const { m, shade } of this.wears(o)) {
        const all = this.needs.get(m)!, left = all[kind].filter((p) => !this.shown.has(p));
        if (!left.length) { all[kind] = READY; continue; }
        for (const p of left) {
          if (ask && !added.has(p) && (shade || (!flying && this.aside) || !added.size) && p.isReady()) { p.getUniforms(); if (shade) this.shown.add(p); else added.add(p); }
          if (!added.has(p) && !this.shown.has(p)) ok = false;
        }
        if (!ok || shade) continue;
        // Each car and person has a picture. Send them before the first draw, a few at a time.
        if (performance.now() > until) { ok = false; more = true; continue; }
        const map = (m as THREE.MeshStandardMaterial).map;
        if (map?.image instanceof ImageBitmap) r.initTexture(map);
        const { uniforms } = r.properties.get(m) as { uniforms: Record<string, THREE.IUniform> };
        for (const { value } of Object.values(uniforms ?? {})) if (value instanceof THREE.Texture && value.image instanceof ImageBitmap) r.initTexture(value);
      }
      if (!ok) wait.push(o);
    }
    if (!more) for (const p of added) this.shown.add(p);
    return { wait, added };
  }

  /** The same for a part of the rider that joins later. Done when the graphics card is, without holding up a picture. */
  async ready(part: THREE.Object3D, near: THREE.Scene, camera: THREE.Camera) {
    this.body.update(part);
    this.renderer.setRenderTarget(this.full);
    const done = this.renderer.compileAsync(part, camera, near);
    this.renderer.setRenderTarget(null);
    await done;
    // Fetch the locations before the first draw queues a long wait for the next one.
    part.traverse((o) => { if (o instanceof THREE.Mesh && !Array.isArray(o.material)) this.program(o.material)?.getUniforms(); });
  }

  /** A landmark first shows which parts move after it has been placed. Prepare their shaders
   * then, so that turning towards it later does not interrupt the ride. */
  moving(group: THREE.Group, scene: THREE.Scene, camera: THREE.Camera) {
    const r = this.renderer, was = r.getRenderTarget();
    r.setRenderTarget(this.full);
    r.compile(group, camera, scene);
    r.setRenderTarget(was);
  }

  /** The same for something that comes to the city during the ride, with the shaders of its shadows. Then its pictures go to the card one by one, and each piece is drawn once
   * where nobody sees it, so that nothing is left for the first real picture. Done when the graphics card is. */
  async arrive(part: THREE.Object3D, near: THREE.Scene, camera: THREE.Camera) {
    const r = this.renderer, was = r.getRenderTarget();
    r.setRenderTarget(this.full);
    const done = r.compileAsync(part, camera, near); this.shadows(near, camera, part);
    r.setRenderTarget(was);
    await done;
    const meshes: THREE.Mesh[] = [], pictures = new Set<THREE.Texture>(), gl = r.getContext() as WebGL2RenderingContext;
    part.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; meshes.push(o); for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      this.program(m)?.getUniforms(); const { uniforms } = r.properties.get(m) as { uniforms?: Record<string, THREE.IUniform> };
      for (const t of [m.map, ...Object.values(uniforms ?? {}).map((u) => u.value as unknown)]) if (t instanceof THREE.Texture && !t.isRenderTargetTexture && t.version > 0) pictures.add(t);
    } });
    // Those that the city has too are there already, and cost nothing.
    for (const t of pictures) { const start = performance.now(); r.initTexture(t); if (performance.now() - start > 0.3) await this.idle(gl); }
    // A sun of its own, or the shadows on the streets would be gone for a moment.
    const suns = near.children.filter((o) => o instanceof THREE.DirectionalLight).map((o) => { const l = o.clone(); l.shadow.map = null; l.shadow.mapSize.set(4, 4); return l; });
    const to = new THREE.WebGLRenderTarget(1, 1, { count: 2, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) }), scene = new THREE.Scene();
    scene.matrixWorldAutoUpdate = false; scene.environment = near.environment;
    for (const o of meshes) {
      const { visible, frustumCulled, geometry: g } = o, many = o instanceof THREE.InstancedMesh ? o.count : g instanceof THREE.InstancedBufferGeometry ? g.instanceCount : 0, set = (n: number) => { if (o instanceof THREE.InstancedMesh) o.count = n; else if (g instanceof THREE.InstancedBufferGeometry) g.instanceCount = n; };
      const was = r.getRenderTarget(), { children } = o; o.visible = true; o.frustumCulled = false; o.children = []; set(1); scene.fog = near.fog; scene.children = [...suns, o]; for (const l of suns) l.shadow.needsUpdate = true;
      r.setRenderTarget(to);
      try { r.render(scene, camera); }
      finally { r.setRenderTarget(was); o.visible = visible; o.frustumCulled = frustumCulled; o.children = children; set(many); }
      await this.idle(gl);
    }
    scene.children = []; to.dispose(); to.depthTexture?.dispose(); for (const l of suns) l.dispose();
  }

  /** Films the same moment over and over, until the picture has settled. For photographs. */
  settle(s: Shot, n = 40) { this.fresh = true; for (let i = 0; i < n; i++) this.draw({ ...s, dt: 0.1 }); }

  /** live: more may join the scene from one picture to the next. Not so for photographs, which show everything at once. */
  draw(s: Shot, flying = false, live = flying) {
    const r = this.renderer, gl = r.getContext() as WebGL2RenderingContext, info = r.info.render, { camera, farCamera, sky } = s, u = this.common, P = camera.projectionMatrix, F = farCamera.projectionMatrix;
    const part = <T>(name: string, work: () => T): T => { if (!this.timing) return work(); this.clock.stop(); this.clock.start(name); const v = work(); this.clock.stop(); return v; };
    this.clock.read(); if (!this.timing) this.clock.start('frame');

    // A jump or another light: nothing from before fits any more.
    const at = camera.getWorldPosition(new THREE.Vector3()), ahead = camera.getWorldDirection(new THREE.Vector3());
    if (!(at.distanceTo(this.place) <= 60 && ahead.dot(this.ahead) >= 0.8) || this.light !== sky.light) this.fresh = true; // written so that a broken place counts as a jump
    const go = at.clone().sub(this.place); this.place.copy(at); this.ahead.copy(ahead); this.light = sky.light;
    const fresh = this.fresh; this.fresh = false;

    // From what this camera sees to where it was in the last picture. Worked out here with all digits; the card has only seven.
    const back = world.back.value.multiplyMatrices(this.proj, this.view).multiply(camera.matrixWorld), same = !fresh && back.elements.every((v, i) => Math.abs(v - P.elements[i]) < 2e-6);
    this.still = same ? this.still + 1 : 0;
    this.view.copy(camera.matrixWorldInverse.copy(camera.matrixWorld).invert()); this.proj.copy(P);
    this.body.update(s.me);
    const ride = this.film.ride, me = ride.uMe.value.setFromMatrixPosition(s.me.matrixWorld), long = Math.min(5, 1.5 / Math.max(sky.towards.y, 0.05));
    ride.uShadow.value.copy(me).addScaledVector(sky.towards, -long); ride.uShadow.value.y = me.y;
    me.applyMatrix4(this.view); ride.uShadow.value.applyMatrix4(this.view); ride.uGo.value.copy(go).applyMatrix3(new THREE.Matrix3().setFromMatrix4(this.view));
    ride.uOpen.value = fresh || this.step > 5 || go.length() < 0.01 ? 0 : Math.min(0.6, 0.009 / Math.max(s.dt, 1e-3)); // open for as long at any number of pictures per second

    this.n++;
    const of = this.scale > 0.95 ? 16 : Math.round(8 / this.scale ** 2) * 2, [jx, jy] = tremble(this.n, of), p = P.elements, f = F.elements;
    u.uLens.value.set(1 / p[0], 1 / p[5], p[10], p[14]); u.uLensFar.value.set(1 / f[0], 1 / f[5], f[10], f[14]);
    u.uJit.value.set(jx, jy); u.uTurn.value.copy(camera.matrixWorld).setPosition(0, 0, 0); u.uFrame.value = this.still ? this.n : Math.floor(Math.random() * 1024); // even steps would keep pace with a road that rushes past, and stand still on it
    u.uOdd.value.set(this.n & 1, ((this.n >> 1) ^ this.n) & 1); u.uBase.value = r.toneMappingExposure;
    if (live) r.setRenderTarget(this.full);
    const first = live ? this.introduce(s.near, camera, flying) : null;
    part('sky', () => this.air.ready(r, sky, s.low, at, s.dt));

    part('waves', () => stir(r));

    // The city takes the front part of the depth range and whatever lies behind it the rest.
    const keep = P.clone(), keepFar = F.clone();
    for (const e of [p, f]) { e[8] -= (2 * jx) / this.in.x; e[9] -= (2 * jy) / this.in.y; }
    p[10] = SPLIT * p[10] + (1 - SPLIT); p[14] *= SPLIT;
    part('city', () => {
      r.setRenderTarget(this.full);
      r.clear();
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]); gl.depthRange(SPLIT, 1);
      r.render(s.far, farCamera);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.depthRange(0, 1);
      this.calls = info.calls; this.tris = info.triangles;
      const layers = first?.wait.map((o) => { const { mask } = o.layers; o.layers.mask = 0; return mask; });
      try { r.render(s.near, camera); }
      finally { first?.wait.forEach((o, i) => { o.layers.mask = layers![i]; }); }
      this.calls += info.calls; this.tris += info.triangles;
    });
    P.copy(keep); F.copy(keepFar);

    // Where the sun stands in the picture.
    const q = new THREE.Vector4(sky.towards.x, sky.towards.y, sky.towards.z, 0).applyMatrix4(this.view).applyMatrix4(P), sun = new THREE.Vector4(q.x / q.w / 2 + 0.5, q.y / q.w / 2 + 0.5, 0, this.out.y / this.out.x);
    if (q.w > 0) sun.z = Math.max(0, 1 - 9 * Math.max(0, Math.abs(sun.x - 0.5) - 0.47, Math.abs(sun.y - 0.5) - 0.47));
    const l = sky.light, tint = new THREE.Color(1, 1, 1).lerp(sky.sun.color, 0.35).multiplyScalar(Math.min(1, l.sunPower / 4));

    this.sunlit.update(sky);
    const bright = (c: THREE.Color) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11, dark = new THREE.Color(l.top).lerp(new THREE.Color(l.low), 0.45), s1 = bright(sky.sun.color), s2 = bright(dark);
    (this.compose.on.uWarm.value as THREE.Color).setRGB(sky.sun.color.r / dark.r, sky.sun.color.g / dark.g, sky.sun.color.b / dark.b).multiplyScalar(s2 / s1);
    part('shade', () => { if (!phone || this.step < 5) this.touch.run(r, at, ahead.copy(sky.towards).transformDirection(this.view), s1 * sky.sun.intensity, s2 * l.give * 4, this.steady.pair.now.texture, fresh || l.wet === 0 ? 0 : this.step > 3 ? 12 : 20); else this.touch.clear(r); });
    part('shafts', () => this.air.draw(r, at, this.in, fresh, this.step > 3));
    part('air', () => { Object.assign(this.compose.on.tShafts, { value: this.air.shafts.now.texture }); this.compose.run(r, this.whole); });
    part('water', () => forWater(r, this.whole.texture, camera));
    part('steady', () => this.steady.run(r, this.still, fresh, this.scale, s.blend ? Math.exp(-Math.max(.008, s.dt) / .12) : 0));
    const pic = this.steady.pair.now.texture;
    part('eye and glow', () => this.eye.run(r, pic, sun, l.night, s.dt, fresh));
    // The last step goes to the page and may have to wait for it, which would count as work. So it is timed on a picture of its own.
    this.clock.stop();
    const develop = (to: THREE.WebGLRenderTarget | null) => this.film.run(r, pic, this.eye.pair.now.texture, sun, tint, l.night, this.scale > 0.95 ? 0.55 : 0.8, to);
    if (this.timing) { const t = new THREE.WebGLRenderTarget(this.out.x, this.out.y, { depthBuffer: false }); part('film', () => develop(t)); t.dispose(); }
    develop(null);
    if (first && (first.added.size || first.wait.length || (flying && fresh)) && !this.pending) this.pending = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  }
}
