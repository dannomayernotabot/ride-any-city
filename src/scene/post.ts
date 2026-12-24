import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const FILL = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: FILL, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));

/** Where a point of the picture lies in front of the camera, from its depth. */
const WHERE = /* glsl */ `
uniform sampler2D tDepth; uniform vec4 uLens; // 1 / P00, 1 / P11, P22, P32
float away(float d) { return uLens.w / (d * 2. - 1. + uLens.z); }
vec3 place(vec2 uv, float d) { float z = away(d); return vec3((uv * 2. - 1.) * uLens.xy * z, -z); }
vec3 seen(vec2 uv, vec2 px) { vec2 m = (floor(uv / px) + .5) * px; return place(m, texture2D(tDepth, m).x); }`;

/**
 * What happens between drawing the scene and showing it: little light in corners and under things (ambient occlusion),
 * a glow around whatever is very bright, then the way a camera turns light into a picture.
 */
export class Post {
  calls = 0; tris = 0;
  private full: THREE.WebGLRenderTarget; private shade: THREE.WebGLRenderTarget; private glow: THREE.WebGLRenderTarget[] = [];
  private occlude: FullScreenQuad; private bright: FullScreenQuad; private smaller: FullScreenQuad; private larger: FullScreenQuad; private last: FullScreenQuad;
  private lens = new THREE.Vector4(); private px = new THREE.Vector2();

  constructor(private renderer: THREE.WebGLRenderer) {
    const half = { type: THREE.HalfFloatType, depthBuffer: false };
    this.full = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.shade = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    for (let i = 0; i < 5; i++) this.glow.push(new THREE.WebGLRenderTarget(4, 4, half));
    const depth = { value: this.full.depthTexture }, lens = { value: this.lens }, px = { value: this.px };

    // For a few directions across the picture: how high does the neighbourhood rise above this spot?
    this.occlude = pass({ tDepth: depth, uLens: lens, uPx: px }, /* glsl */ `
      varying vec2 vUv; uniform vec2 uPx; ${WHERE}
      void main(){
        vec2 at = (floor(gl_FragCoord.xy) * 2. + .5) * uPx; float d = texture2D(tDepth, at).x; if (d > .99999) { gl_FragColor = vec4(1.); return; }
        vec3 p = place(at, d); if (p.z < -1000.) { gl_FragColor = vec4(1.); return; } // out there depth comes in steps of metres, which look like black specks on the sea
        vec3 r = seen(at + vec2(uPx.x, 0.), uPx), l = seen(at - vec2(uPx.x, 0.), uPx), t = seen(at + vec2(0., uPx.y), uPx), b = seen(at - vec2(0., uPx.y), uPx);
        vec3 dx = abs(r.z - p.z) < abs(p.z - l.z) ? r - p : p - l, dy = abs(t.z - p.z) < abs(p.z - b.z) ? t - p : p - b, n = normalize(cross(dx, dy)), v = normalize(-p);
        float far_ = -p.z, reach = mix(.9, 3., smoothstep(4., 60., far_)), span = clamp(reach / (far_ * uLens.y * 2.), 3. * uPx.y, .16), sum = 0.;
        float noise = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))), turn = noise * 3.14159;
        for (int i = 0; i < 3; i++) {
          float a = turn + float(i) * 1.0472; vec2 way = vec2(cos(a) * uPx.x / uPx.y, sin(a)) * span;
          for (int s = -1; s <= 1; s += 2) {
            float top = 0.;
            for (int k = 1; k <= 4; k++) {
              float f = (float(k) - .5 + fract(noise * 7.13) * .5) / 4.; vec2 u = at + way * float(s) * f * f; vec3 q = seen(u, uPx) - p; float len = length(q);
              top = max(top, (dot(q, n) / (len + 1e-4) - .08) * (1. - smoothstep(reach * .5, reach * 1.6, len)));
            }
            sum += top;
          }
        }
        gl_FragColor = vec4(clamp(1. - sum / 6. * 1.55 * (1. - smoothstep(400., 1000., far_)), 0., 1.), 0., 0., 1.);
      }`);
    this.bright = pass({ tPic: { value: this.full.texture }, uPx: px }, /* glsl */ `
      varying vec2 vUv; uniform sampler2D tPic; uniform vec2 uPx;
      void main(){ vec3 s = vec3(0.); float all = 0.;
        for (int j = -1; j <= 1; j += 2) for (int i = -1; i <= 1; i += 2) { vec3 c = min(texture2D(tPic, vUv + vec2(i, j) * uPx).rgb, 24.); if (!(c.r + c.g + c.b >= 0.)) c = vec3(0.); float l = max(c.r, max(c.g, c.b)), w = 1. / (1. + l); s += c * smoothstep(.9, 2.2, l) * w; all += w; }
        gl_FragColor = vec4(s / all, 1.); }`);
    const spread = (up: boolean) => pass({ tPic: { value: null }, uStep: { value: new THREE.Vector2() } }, /* glsl */ `
      varying vec2 vUv; uniform sampler2D tPic; uniform vec2 uStep;
      void main(){ vec3 s = texture2D(tPic, vUv).rgb * 4.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) if (i != 0 || j != 0) s += texture2D(tPic, vUv + vec2(i, j) * uStep).rgb * (i == 0 || j == 0 ? 2. : 1.); gl_FragColor = vec4(s / 16., ${up ? '.7' : '1.'}); }`);
    this.smaller = spread(false); this.larger = spread(true);
    Object.assign(this.larger.material as THREE.ShaderMaterial, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor });

    this.last = pass({ tPic: { value: this.full.texture }, tShade: { value: this.shade.texture }, tGlow: { value: this.glow[0].texture }, tDepth: depth, uLens: lens, uPx: px, uGlow: { value: 0.1 } }, /* glsl */ `
      varying vec2 vUv; uniform sampler2D tPic, tShade, tGlow; uniform vec2 uPx; uniform float uGlow; ${WHERE}
      void main(){
        vec3 c = texture2D(tPic, vUv).rgb; float d = texture2D(tDepth, vUv).x; if (!(c.r + c.g + c.b >= 0.)) c = vec3(.1); // one broken point must not spoil the picture
        if (d < .99999) { // smooth the shading, but not across edges
          float z = away(d), sum = 0., all = 0., metres = 2. * z * z / abs(uLens.w); ivec2 p = ivec2(gl_FragCoord.xy), end = textureSize(tShade, 0) - 1;
          float r = texelFetch(tDepth, p + ivec2(1, 0), 0).x - d, l = d - texelFetch(tDepth, p - ivec2(1, 0), 0).x, t = texelFetch(tDepth, p + ivec2(0, 1), 0).x - d, b = d - texelFetch(tDepth, p - ivec2(0, 1), 0).x;
          vec2 slope = vec2(abs(r) < abs(l) ? r : l, abs(t) < abs(b) ? t : b);
          for (int j = -2; j <= 1; j++) for (int i = -2; i <= 1; i++) {
            ivec2 h = clamp(p / 2 + ivec2(i, j) + (p & 1), ivec2(0), end), q = h * 2; float w = exp(-abs(texelFetch(tDepth, q, 0).x - d - dot(slope, vec2(q - p))) * metres * 9. / (.12 + z * .02));
            sum += texelFetch(tShade, h, 0).x * w; all += w;
          }
          float ao = mix(1., all > .02 ? sum / all : 1., smoothstep(.75, 1.6, z)), light = dot(c, vec3(.3, .59, .11));
          c *= mix(vec3(ao), vec3(1.), .55 * smoothstep(.35, 1.6, light)) * mix(vec3(1.05, 1., .96), vec3(1.), ao); // sunlit spots keep more of their light
        }
        c += texture2D(tGlow, vUv).rgb * uGlow;
        vec2 e = vUv - .5; c *= 1. - dot(e, e) * .34;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        c = gl_FragColor.rgb; float g = dot(c, vec3(.2126, .7152, .0722));
        c = mix(vec3(g), c, 1.3); c = pow(max(c, 0.), vec3(1.42)) * 1.22; gl_FragColor.rgb = clamp(c, 0., 1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
      }`);
  }

  size() {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, s.x), h = Math.max(2, s.y);
    this.px.set(1 / w, 1 / h);
    this.full.setSize(w, h);
    this.shade.setSize(w >> 1, h >> 1);
    this.glow.forEach((g, i) => g.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
  }

  /** Lets the graphics card get ready for what is in the scenes while the map is still on its way. Otherwise it would do that when the first street should appear. */
  prepare(far: THREE.Scene, farCamera: THREE.Camera, near: THREE.Scene, camera: THREE.Camera) {
    this.renderer.setRenderTarget(this.full);
    this.renderer.compile(far, farCamera);
    this.renderer.compile(near, camera);
    this.renderer.setRenderTarget(null);
  }
  draw(far: THREE.Scene, farCamera: THREE.Camera, near: THREE.Scene, camera: THREE.PerspectiveCamera, night: number) {
    const r = this.renderer, info = r.info.render;
    r.setRenderTarget(this.full);
    r.clear();
    r.render(far, farCamera);
    this.calls = info.calls; this.tris = info.triangles;
    r.clearDepth();
    r.render(near, camera);
    this.calls += info.calls; this.tris += info.triangles;

    const p = camera.projectionMatrix.elements;
    this.lens.set(1 / p[0], 1 / p[5], p[10], p[14]);
    const run = (q: FullScreenQuad, to: THREE.WebGLRenderTarget | null) => { r.setRenderTarget(to); q.render(r); };
    run(this.occlude, this.shade);
    run(this.bright, this.glow[0]);
    const uniforms = (q: FullScreenQuad) => (q.material as THREE.ShaderMaterial).uniforms;
    const from = (q: FullScreenQuad, g: THREE.WebGLRenderTarget) => { const u = uniforms(q); u.tPic.value = g.texture; u.uStep.value.set(1 / g.width, 1 / g.height); };
    for (let i = 1; i < this.glow.length; i++) { from(this.smaller, this.glow[i - 1]); run(this.smaller, this.glow[i]); }
    for (let i = this.glow.length - 1; i > 0; i--) { from(this.larger, this.glow[i]); run(this.larger, this.glow[i - 1]); }
    uniforms(this.last).uGlow.value = 0.05 + night * 0.07;
    run(this.last, null);
  }
}
