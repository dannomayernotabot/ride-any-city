import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { SHEET } from '../film/kit';
import { back, moving } from '../film/marks';
import { LIT } from '../light';
import { world as shared } from '../materials';
import { small } from '../pack';
import { LOOKS, NAMES } from './grow';
import { AGAINST, HOLES, type Pictures, SWAP, TONE, WOOD } from './skin';

/** Far away a plant is a picture of itself on a card that turns towards you. It is taken here from the full plant: from so many sides, from the ground and from above, with colour and the way each point faces, so that the light on it is the same as on the plant. */
const SIDES = 6, RISES = [6, 48], CELL = small() ? 64 : 128, ACROSS = 12;
const ROWS = Math.ceil((NAMES.length * SIDES * RISES.length) / ACROSS), W = ACROSS * CELL, H = ROWS * CELL;
const rad = Math.PI / 180;
/** Wood in the pictures is a share of this, leaves are a share of the plant's tint. */
const GREY = 0.15;
/** What part of the sun reaches the leaves in the dark half of a crown and in the lit one, and where one becomes the other: -1 is the side turned away. Leaves face many ways, so light goes softly around a crown: LEAN. Found with shots/change.mjs. */
const [LO, HI, FROM, TO, LEAN] = [0.3, 0.44, -1, -0.5, 1.1].map((n) => n.toFixed(3));
/** Half of the width and height that a picture shows, seen from each height. */
const half = (k: number) => { const l = LOOKS[NAMES[k]], w = l.wide * 1.12; return [w, ...RISES.map((e) => (l.high / 2) * 1.03 * Math.cos(e * rad) + w * Math.sin(e * rad))]; };

/** Turns a card towards a point. own.y: which plant it is. TO: from its middle to there. */
const HEAD = /* glsl */ `attribute vec4 own; varying vec3 vOwn; varying vec2 vShot; flat varying vec4 vCells; flat varying vec3 vMix; flat varying vec2 vYaw; uniform vec4 uForm[${NAMES.length}]; uniform float uEnd[${NAMES.length}]; uniform float uTime, uWas;
#ifdef STAND
  uniform vec4 uFrames[6];
#endif
`;
const POSE = /* glsl */ `
  int kind = int(max(0., own.y) + .5);
  vec4 form = own.y < 0. ? vec4(.5, 1., .53, .55) : uForm[kind];
  vec3 foot = instanceMatrix[3].xyz; float wide = length(instanceMatrix[0].xyz), high = instanceMatrix[1].y; vec3 mid = foot + vec3(0., form.x * high, 0.), to = TO;
  vec2 yaw = instanceMatrix[0].xz / wide; float far_ = max(length(to.xz), .01), rise = atan(to.y, far_) * ${(180 / Math.PI).toFixed(4)};
  // Seen from the plant itself: from which side, between which two pictures.
  vec2 d = vec2(dot(to.xz, yaw), dot(to.xz, vec2(-yaw.y, yaw.x))); float side = mod(atan(d.x, d.y) / 6.2831853 * ${SIDES}. + ${SIDES}., ${SIDES}.), one = floor(side);
  float up = smoothstep(20., 34., rise), e = (up > .5 ? ${RISES[1]}. : ${RISES[0]}.) * ${rad.toFixed(8)}, first = own.y * ${SIDES * RISES.length}.;
  vec3 back = vec3(to.x / far_ , 0., to.z / far_), right = vec3(back.z, 0., -back.x), above = vec3(-back.x * sin(e), cos(e), -back.z * sin(e));
  vec2 q = position.xy; float tall = up > .5 ? form.w : form.z;
  // From below or above the card leans no farther than its picture, and a taller plant makes a taller card.
  vec3 at_ = mid + right * q.x * form.y * wide + above * q.y * tall * (up > .5 ? mix(high, wide, .5) : high);
  vec3 moved_ = vec3((q.y + 1.) * (q.y + 1.) * form.x * high * .0022, 0., 0.); at_ += moved_ * sin(uTime * .83 + own.z * 6.283); moved_ *= sin(uTime * .83 + own.z * 6.283) - sin(uWas * .83 + own.z * 6.283);
  vec3 transformed = at_; vShot = q * ${(0.5 * (1 - 16 / (CELL * 2))).toFixed(6)} + .5; vOwn = own.x < 0. ? own.xyz : vec3(min(own.x, 1. - smoothstep(.8, 1., length(to) / uEnd[kind])), own.yz); if (vOwn.x > .999) vOwn.x = 2.; vCells = vec4(first + one + step(.5, up) * ${SIDES}., first + mod(one + 1., ${SIDES}.) + step(.5, up) * ${SIDES}., own.x, 0.); vMix = vec3(side - one, form.y * wide, 0.); vYaw = yaw;
  #ifdef STAND
    // Negative kinds are the winter profiles, already scaled in metres.
    if (own.y < 0.) {
      vCells = uFrames[int(-own.y - .5)]; vShot = q * .5 + .5;
      vOwn.x = max(own.x * (1. - smoothstep(38., 48., distance(cameraPosition, foot))), smoothstep(.74, .98, length(to) / own.w));
    } else if (own.w > 0.) vOwn.x = min(vOwn.x, 1. - smoothstep(own.w - 60., own.w, length(to)));
  #endif
`;

export class Far {
  /** colour (against the tint, wood against GREY) and how solid it is; the way it faces, and how much light gets there: from .5 to 1 for leaves, from 0 to .25 for wood. */
  readonly all = new THREE.WebGLRenderTarget(W, H, { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 2 });
  readonly material: THREE.MeshLambertMaterial;
  private big = new THREE.WebGLRenderTarget(CELL * 2 * SIDES, CELL * 2 * RISES.length, { count: 2, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  readonly shade: THREE.MeshDepthMaterial;
  private form = { uForm: { value: NAMES.map((n, k) => new THREE.Vector4(LOOKS[n].high / 2, ...half(k))) }, uEnd: { value: NAMES.map((n) => LOOKS[n].end ?? 1e6) } };
  private shot: THREE.ShaderMaterial; private copy: FullScreenQuad;

  constructor(p: Pictures) {
    this.shot = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, glslVersion: THREE.GLSL3, uniforms: { uCards: { value: p.cards }, uSlopes: { value: p.slopes }, uBark: { value: p.bark }, uWood: { value: new THREE.Color() }, uPeel: { value: new THREE.Vector4() } },
      vertexShader: 'in vec4 leaf; out vec2 vCard; out vec4 vLeaf; out vec3 vTurn; void main() { vCard = uv; vLeaf = leaf; vTurn = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uCards, uSlopes; uniform mediump sampler2DArray uBark; uniform vec3 uWood; uniform vec4 uPeel; in vec2 vCard; in vec4 vLeaf; in vec3 vTurn; layout(location = 0) out vec4 oColour; layout(location = 1) out vec4 oTurn;${TONE}${WOOD}
        void main() {
          vec3 c; float light = .5 + .5 * vLeaf.x;
          if (vLeaf.w < .06) { vec4 q = texture(uCards, vCard); vec2 s = fwidth(vCard) * ${p.size}.; if (q.a * (1. + .13 * log2(max(max(s.x, s.y), 1.))) < .42) discard; float leafy = smoothstep(.04, .16, texture(uSlopes, vCard).b); c = mix(q.rgb * uWood, q.rgb / .3 * tone_(vLeaf), leafy); }
          // Wood is kept as a share of the light grey that the trunk gets on the card.
          else { float k = floor(vLeaf.w * 8. + .5) - 1.; light = .25 * vLeaf.x; c = (.45 + .55 * vLeaf.x) *  mix(wood_(texture(uBark, vec3(vCard, k)).rgb, k) * uWood, uPeel.rgb, uPeel.a * .5) * (.45 + .55 * texture(uBark, vec3(vCard, k + 5.)).b) / ${GREY}; }
          oColour = vec4(sqrt(clamp(c * .4, 0., 1.)), 1.); oTurn = vec4(normalize(vTurn) * .5 + .5, light);
        }`,
    });
    this.copy = new FullScreenQuad(new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { a: { value: this.big.textures[0] }, b: { value: this.big.textures[1] }, uFrom: { value: new THREE.Vector4() } },
      vertexShader: 'out vec2 q; void main() { q = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform sampler2D a, b; uniform vec4 uFrom; in vec2 q; layout(location = 0) out vec4 x; layout(location = 1) out vec4 y; void main() { vec2 u = uFrom.xy + q * uFrom.zw; x = texture(a, u); y = texture(b, u); }',
    }));
    this.material = this.skin();
    this.shade = this.dark();
  }

  prepare(r: THREE.WebGLRenderer, g: THREE.BufferGeometry) {
    if (H > r.capabilities.maxTextureSize) this.all.setSize(W / 2, H / 2);
    const was = r.getRenderTarget(), cam = new THREE.Camera();
    r.setRenderTarget(this.big);
    const shot = r.compileAsync(new THREE.Mesh(g, this.shot), cam);
    r.setRenderTarget(this.all);
    const copy = r.compileAsync(new THREE.Mesh(SHEET, this.copy.material as THREE.Material), cam);
    r.setRenderTarget(was);
    return Promise.all([shot, copy]);
  }

  /** Takes the pictures of one plant. g: its fullest shape. */
  take(r: THREE.WebGLRenderer, k: number, g: THREE.BufferGeometry) {
    const look = LOOKS[NAMES[k]], [w, ...h] = half(k), mesh = new THREE.Mesh(g, this.shot), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(), was = { to: r.getRenderTarget(), auto: r.autoClear, colour: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha(), shadow: r.shadowMap.autoUpdate };
    (this.shot.uniforms.uWood.value as THREE.Color).set(look.wood ?? 0xffffff); this.shot.uniforms.uPeel.value.set(...(look.peel ?? [0, 0, 0, 0]));
    mesh.frustumCulled = false; scene.add(mesh);
    r.shadowMap.autoUpdate = false; r.autoClear = false; r.setClearColor(0, 0);
    r.setRenderTarget(this.big); this.big.scissorTest = false; this.big.viewport.set(0, 0, this.big.width, this.big.height); r.setRenderTarget(this.big); r.clear();
    for (const [j, e] of RISES.entries()) for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2, d = new THREE.Vector3(Math.sin(a) * Math.cos(e * rad), Math.sin(e * rad), Math.cos(a) * Math.cos(e * rad));
      Object.assign(cam, { left: -w, right: w, top: h[j], bottom: -h[j], near: 0, far: 200 }); cam.updateProjectionMatrix();
      cam.position.set(0, look.high / 2, 0).addScaledVector(d, 100); cam.lookAt(0, look.high / 2, 0); cam.updateMatrixWorld();
      // A little room around each, so that neighbours do not run into each other.
      this.big.viewport.set(i * CELL * 2 + 8, j * CELL * 2 + 8, CELL * 2 - 16, CELL * 2 - 16); r.setRenderTarget(this.big);
      r.render(scene, cam);
    }
    const q = this.copy.material as THREE.ShaderMaterial;
    for (let i = 0; i < SIDES * RISES.length; i++) {
      const n = k * SIDES * RISES.length + i, x = n % ACROSS, y = Math.floor(n / ACROSS);
      q.uniforms.uFrom.value.set((i % SIDES) / SIDES, Math.floor(i / SIDES) / RISES.length, 1 / SIDES, 1 / RISES.length);
      const cell = this.all.width / ACROSS;
      this.all.viewport.set(x * cell, y * cell, cell, cell); r.setRenderTarget(this.all); this.copy.render(r);
    }
    r.setRenderTarget(was.to); r.autoClear = was.auto; r.setClearColor(was.colour, was.alpha); r.shadowMap.autoUpdate = was.shadow;
  }
  /** After the last picture. */
  done() { this.big.dispose(); this.shot.dispose(); (this.copy.material as THREE.Material).dispose(); this.copy.dispose(); }

  /** The same card turned to the sun throws the shadow of a tree far off: its outline is all that counts there. It stands behind the middle, so that the lit half of a crown stays lit. */
  private dark(): THREE.MeshDepthMaterial {
    const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime: shared.time, uWas: shared.was, uSun: shared.sun, uShots: { value: this.all.textures[0] }, ...this.form });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform vec3 uSun; ${HEAD}`).replace('#include <begin_vertex>', `${POSE.replace('TO', 'uSun * 9e3')} transformed -= uSun * form.y * wide * .4;`)
        .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(transformed, 1.); gl_Position = projectionMatrix * mvPosition;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vShot; flat varying vec4 vCells; uniform sampler2D uShots;${HOLES}`)
        .replace('#include <map_fragment>', `{ float n = vCells.x; if (texture2D(uShots, (vec2(mod(n, ${ACROSS}.), floor(n / ${ACROSS}.)) + vShot) / vec2(${ACROSS}., ${ROWS}.)).a < .42 || holes_(vShot * 110.) > vCells.z) discard; }`);
    };
    m.customProgramCacheKey = () => 'flora far shade';
    return m;
  }
  readonly bare = { value: null as THREE.Texture | null };
  readonly frames = { value: Array.from({ length: 6 }, () => new THREE.Vector4()) };
  readonly stand = this.skin(true);
  private skin(stand = false): THREE.MeshLambertMaterial {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: stand ? 0 : .4, alphaToCoverage: !stand });
    Object.assign(moving(m).defines!, { LEAF: '', FLAT: '', CROWN: '' }, stand && { STAND: '' });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime: shared.time, uWas: shared.was, ...back, uShots: { value: this.all.textures[0] }, uTurns: { value: this.all.textures[1] }, ...this.form, uCome: shared.come, uSnow: shared.snow });
      if (stand) Object.assign(s.uniforms, { uBare: this.bare, uFrames: this.frames });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`)
        .replace('#include <begin_vertex>', POSE.replace('TO', 'cameraPosition - mid'))
        .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(transformed, 1.); gl_Position = projectionMatrix * mvPosition;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOwn; varying vec2 vShot; flat varying vec4 vCells; flat varying vec3 vMix; flat varying vec2 vYaw; uniform sampler2D uShots, uTurns; float vShade; vec3 turn_; vec4 own_;
  vec2 cell_(float n) { return (vec2(mod(n, ${ACROSS}.), floor(n / ${ACROSS}.)) + vec2(vShot.x, vShot.y)) / vec2(${ACROSS}., ${ROWS}.); }`)
        .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${SWAP}${AGAINST}`);
      // Distant mountainside. Sample the broad shadow of the terrain once
      // instead of resolving the light between needles and bare twigs.
      if (stand) {
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uBare;')
          .replace('#include <color_fragment>', /* glsl */ `
          vec3 sun = uLxAll[${LIT.sun}].xyz, at = cameraPosition - vViewPosition * mat3(viewMatrix);
          float lit_, open_;
          if (vOwn.y < 0.) {
            vec4 t = texture2D(uBare, vCells.xy + vCells.zw * vShot);
            if (sift_() < vOwn.x || fract(sift_() * 7.13) > t.a * 1.16) discard;
            diffuseColor.rgb = t.rgb * vColor.rgb; lit_ = .33; open_ = .87;
          } else {
            swap_(vOwn.x);
            float cell = fract(grain2_() * 7.13 + .37) < smoothstep(.3, .7, vMix.x) ? vCells.y : vCells.x;
            vec2 u = cell_(cell);
            vec2 px = fwidth(vShot) * ${CELL}.; float lod = log2(max(1., max(px.x, px.y)));
            vec4 c = textureLod(uShots, u, lod);
            if (c.a * (1. + .22 * lod) < .4 + .34 * sift_()) discard;
            vec4 t = textureLod(uTurns, u, lod) / c.a; c.rgb /= c.a;
            vec3 n = t.xyz * 2. - 1.; n.xz = mat2(vYaw, vec2(-vYaw.y, vYaw.x)) * n.xz;
            float shade = clamp(t.a * 2. - 1., 0., 1.);
            vec3 tint = mix(vec3(${GREY}), vColor.rgb * mix(.22, 1.12, smoothstep(.2, .95, shade)), smoothstep(.25, .5, t.a));
            diffuseColor.rgb = frosted(c.rgb * c.rgb * 2.5 * tint, n.y, shade, c.g * c.g * .75);
            lit_ = .22 + .38 * shade + .35 * dot(n, sun);
            open_ = .66 + .48 * shade;
          }
          // Step into the sun by one radius to get out of the crown's own shade.
          at += sun * vMix.y;
          float bright = .29 + .71 * smoothstep(-3., 1.2, at.y - lxShaded(at.xz));
          vec3 sky = lxSkyOf(.8) * vec3(1., 1., .79) + uLxAll[${LIT.ground}].rgb;
          reflectedLight.indirectDiffuse = diffuseColor.rgb * (sky * open_ + uLxAll[${LIT.power}].rgb * RECIPROCAL_PI * max(.05, lit_) * bright);`)
          .replace('#include <lights_fragment_begin>', '').replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '');
        return;
      }
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
  swap_(vOwn.x);
  // Between two pictures some points take one and some the other, so that none is seen twice.
  { vec2 u = cell_(fract(grain2_() * 7.13 + .37) < smoothstep(.3, .7, vMix.x) ? vCells.y : vCells.x), gx = dFdx(vShot) / vec2(${ACROSS}., ${ROWS}.), gy = dFdy(vShot) / vec2(${ACROSS}., ${ROWS}.);
    vec4 c = textureGrad(uShots, u, gx, gy), t = textureGrad(uTurns, u, gx, gy); if (c.a < .05) discard;
    vec2 size_ = vec2(textureSize(uShots, 0)); float lod = log2(max(max(length(gx * size_), length(gy * size_)), 1.)); c.rgb /= c.a; t /= c.a;
    vShade = clamp(t.a * 2. - 1., 0., 1.); vec3 n = t.xyz * 2. - 1.; turn_ = vec3(n.x * vYaw.x - n.z * vYaw.y, n.y, n.x * vYaw.y + n.z * vYaw.x);
    float wood = 1. - smoothstep(.25, .5, t.a);
    diffuseColor = vec4(c.rgb * c.rgb * 2.5 * mix(vColor.rgb * mix(.22, 1.12, smoothstep(.2, .95, vShade)), vec3(${GREY}), wood), min(1., c.a * (1. + .22 * lod)));
    diffuseColor.rgb = frosted(diffuseColor.rgb, turn_.y, vShade, c.g * c.g * .75);
    // The half of a crown that is turned away from the sun lies in the shade of the other. How far out a leaf is and on which side tells how deep.
    float out_ = dot(turn_.xz, uLxAll[${LIT.sun}].xz) / max(length(turn_.xz), .3) * (.35 + .65 * vShade);
    own_ = vec4(vMix.y, mix(mix(${LO}, ${HI}, smoothstep(${FROM}, ${TO}, out_)), mix(.2, 1., smoothstep(.08, .19, t.a)), wood), max(-.2 - out_, 0.) * vMix.y, (1. - wood) * 1.4 * (1. - floor(vOwn.z + .002) / 32. * against_(vViewPosition, viewMatrix))); }`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(turn_ + uLxAll[${LIT.sun}].xyz * ${LEAN} * min(own_.w, 1.), 0.)).xyz);`);
    };
    m.customProgramCacheKey = () => stand ? 'mountain trees' : 'flora far';
    return m;
  }
}
