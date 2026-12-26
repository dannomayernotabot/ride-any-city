import * as THREE from 'three';
import { plan } from '../machine';
import { clamp, hash, smooth } from '../shared/geo';
import { back, DRIFTED, moving } from './film/marks';
import { Eye, type Many, place, send, since, Under } from './many';
import { world as shared } from './materials';
import { once, type Piece, sheet, small, unpack } from './pack';
import { CLIPS, COLUMNS, column, type Doing, LIMB, poses, ROWS, WINTER_COLUMNS } from './poses';
import { NEARER } from './shade';
import { turnTo, yawTo } from './streets';
import { bit, type Extra, type Item, kit, KIT, skullOf, WINTER_KIT } from './wear';

// The people are scans from the Microsoft Rocketbox library, made small by tools/people.mjs. Each has a skeleton, and a walk
// that was recorded from a real person; src/scene/poses.ts makes all other moves from it. The graphics card bends them: one
// texture holds every bone in every pose, and another one what each person does and wears right now.

const FILES = import.meta.glob<string>('../assets/folk/*.{bin,webp}', { eager: true, query: '?url', import: 'default' });
interface Sheet { id: string; sex: string; count: number; bones: number; stride: number; light: number[]; dye: number[]; pos: Piece; nor: Piece; uv: Piece; joint: Piece; weight: Piece; wear: Piece; joints: Piece; lods: Piece[]; move: Piece }

/** A shape and how much of it to draw: up to the body, or up to the last thing that somebody has. */
interface Shape { g: THREE.BufferGeometry; ends: number[] }
/** Someone who can be drawn: from close by, across the street, farther down and far away. */
export interface Person { id: string; joints: Float32Array; walk: Int16Array; frames: number; shapes: Shape[]; look: THREE.Material; shade: THREE.Material; blank: THREE.Material; /** How many metres one round of the walk covers. */ stride: number; dye: number[]; woman: boolean; /** Too much hair for a hat. */ wild: boolean; /** Has a face that also suits a child. */ young: boolean; uniforms: Record<string, THREE.IUniform> }

/** How many points of the texture belong to each person. */
const WIDE = 8;
const BEND = /* glsl */ `
attribute vec4 joint, weight; attribute float wear, row; uniform sampler2D uMove, uFolk; uniform vec2 uSize; uniform vec3 uNeck, uSkull;
vec4 me_(int k) { return texelFetch(uFolk, ivec2(k, int(row + .5)), 0); }
void at_(float u, float k, inout vec4 a, inout vec4 b, inout vec4 c) {
  for (int i = 0; i < 4; i++) { float w = weight[i] * k; if (w <= 0.) continue; float y = joint[i] * 3.;
    a += w * textureLod(uMove, vec2(u, (y + .5) / uSize.y), 0.); b += w * textureLod(uMove, vec2(u, (y + 1.5) / uSize.y), 0.); c += w * textureLod(uMove, vec2(u, (y + 2.5) / uSize.y), 0.); }
}
vec3 joint_(float u, float b, vec3 p) { vec4 q = vec4(p, 1.); return vec3(dot(textureLod(uMove, vec2(u, (b * 3. + .5) / uSize.y), 0.), q), dot(textureLod(uMove, vec2(u, (b * 3. + 1.5) / uSize.y), 0.), q), dot(textureLod(uMove, vec2(u, (b * 3. + 2.5) / uSize.y), 0.), q)); }
/** The bones at this point, and the head turned to whatever it looks at. A child's is large for its body. */
mat4 bend_(vec4 now, float look) { vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.);
  at_(now.x / uSize.x, 1. - now.z, a, b, c); if (now.z > .002) at_(now.y / uSize.x, now.z, a, b, c);
  mat4 m = transpose(mat4(a, b, c, vec4(0., 0., 0., 1.)));
  float h = 0., big = me_(4).z; for (int i = 0; i < 4; i++) h += weight[i] * (abs(joint[i] - 5.) < .5 ? 1. : abs(joint[i] - 4.) < .5 ? .45 : 0.);
  if (h > .01 && abs(look) + big > .01) { vec3 o = joint_(now.x / uSize.x, 4., uNeck); float g = 1. + big * h, s = sin(look * h) * g, k = cos(look * h) * g; mat4 t = mat4(k, 0., -s, 0., 0., g, 0., 0., s, 0., k, 0., 0., 0., 0., 1.); t[3].xyz = o - mat3(t) * o; m = t * m; }
  return m;
}
bool has_(float zone, float kit) { return zone < 2.5 || ((int(kit + .5) >> (int(zone + .5) - 3)) & 1) == 1; }
/** On a hill the feet follow the ground, and the body stays upright. */
void hill_(inout vec3 p) { vec2 h = me_(4).xy; p.y += (p.x * h.y - p.z * h.x) * (1. - smoothstep(.35, .95, p.y)); }
vec3 hex_(float v) { vec3 c = vec3(floor(v / 65536.), mod(floor(v / 256.), 256.), mod(v, 256.)) / 255.; return c * c * (c * .305 + .682) + c * .0125; }
`;

export function material(map: THREE.Texture, uniforms: Record<string, THREE.IUniform>, winter = false): THREE.MeshStandardMaterial {
  const m = moving(new THREE.MeshStandardMaterial({ map, roughness: 0.9, envMapIntensity: 0.6, alphaToCoverage: true, side: THREE.DoubleSide }));
  if (winter) m.defines = { ...m.defines, WINTER: 1 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, back);
    if (winter) s.vertexShader = 'uniform float uToe;\n' + s.vertexShader;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BEND} flat varying vec4 vKind; varying vec4 vDye; varying vec3 vBind; flat varying vec4 vMe;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec4 now_ = me_(0), top_ = me_(1), legs_ = me_(2), own_ = me_(3); mat4 pose = bend_(now_, own_.w);
        // Loose hair takes the light like the round head it lies on, or every strand would shine on its own.
        if (wear < 47.5 && mod(floor(wear / 4. + .01), 4.) > 1.5) objectNormal = normalize(objectNormal * .25 + normalize(position - vec3(uSkull.x, min(uSkull.y, position.y), uSkull.z)));
        objectNormal = mat3(pose) * objectNormal;`)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 bind = position; float cloth_ = mod(wear, 4.), part_ = mod(floor(wear / 4. + .01), 4.), zone_ = floor(wear / 16. + .01), style_ = floor(top_.a * .5 + .01), long_ = step(1.5, legs_.a);
        vBind = position; vMe = vec4(me_(4).w, me_(7).xyz); vKind = vec4(cloth_, part_, zone_, 0.); vDye = vec4(0.);
        if (zone_ > 2.5) {
          // A thing: its picture place says which colour it has and how bright.
          float ink = floor(uv.x * 16. + .5), k = uv.y * 2.; vec3 c = ink < .5 ? hex_(own_.x) : ink < 1.5 ? hex_(own_.y) : ink < 2.5 ? top_.rgb : ink < 3.5 ? vec3(.012) : ink < 4.5 ? vec3(.8, .78, .72) : ink < 5.5 ? vec3(.33, .19, .09) : ink < 6.5 ? vec3(.3) : ink < 7.5 ? vec3(.3, .12, .04) : vec3(.55, .75, 1.);
          vDye = vec4(c * k, ink); vKind = vec4(9., 0., zone_, style_);
          #ifdef WINTER
          if (ink == 11.) vDye = vec4(hex_(own_.y), 11. + .45 * uv.y);
          #endif
          if (!has_(zone_, own_.z)) bind = vec3(0.);
        } else if (cloth_ > .5 && cloth_ < 1.5 || (zone_ > .5 && zone_ < 1.5 && style_ > .5)) {
          // A jacket stands off a little, also over bare arms.
          vDye = vec4(top_.rgb, top_.a - style_ * 2.); vKind = vec4(1., 0., 0., style_); bind += normal * (style_ < .5 ? 0. : style_ < 1.5 ? .017 : style_ < 2.5 ? .009 : .012);
        } else if (cloth_ > 1.5 || (zone_ > 1.5 && long_ > .5)) {
          // Shorts use the spare bag colour for bare legs below the hem.
          if (legs_.a > 3.5) { vDye = vec4(legs_.rgb, 1.); vKind = vec4(2., 0., 0., own_.y); }
          else { vDye = vec4(legs_.rgb, legs_.a - long_ * 2.); vKind = vec4(2., 0., 0., long_); bind += normal * long_ * .006; }
        }
        #ifdef WINTER
        if (zone_ < 2.5 && part_ < .5) {
          vKind.z = style_; // Keep the cuff level across triangles where trousers meet boots.
          float bone = mod(joint.x - 6., 23.);
          if (joint.x >= 6. && bone >= 3. && bone < 19.) {
            bind += normal * .004; vKind.x = 5.;
          } else if (vBind.y < (style_ > 3.5 ? .26 : .12)) {
            bind.xz += normal.xz * (style_ > 3.5 ? .021 : .012);
            if (style_ > 3.5 && vBind.y < .12) {
              // A broad toe box, even over narrow street shoes.
              float toe = 1. - smoothstep(uToe, uToe + .105, vBind.z);
              bind.x += normal.x * toe * .017;
              bind.z += .68 * max(0., uToe - .008 * abs(normal.z) - bind.z);
              bind.y += max(0., normal.y) * (.018 + .016 * toe) * (1. - smoothstep(.08,.12,vBind.y));
            }
          } else if (vKind.x == 2.) bind.xz += normal.xz * (style_ > 3.5 ? .019 : .009);
          else if (vKind.x == 1.) bind += normal * .009;
        }
        #endif
        vec3 transformed = (pose * vec4(bind, 1.)).xyz; hill_(transformed);
        // How far they have come since the last frame, and close by also how far each limb has.
        vec4 drift = me_(5), was_ = me_(6); ${DRIFTED} if (was_.w > .5) { vec3 old_ = (bend_(was_, own_.w) * vec4(bind, 1.)).xyz; hill_(old_); moved_ += mat3(instanceMatrix) * (transformed - old_); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
        flat varying vec4 vKind; varying vec4 vDye; varying vec3 vBind; flat varying vec4 vMe; uniform vec2 uLight; uniform vec4 uArm; uniform float uWetness;
        float lum_(vec3 c) { return dot(c, vec3(.3, .59, .11)); } float n_(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
        float noise_(vec2 p) { vec2 f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(n_(p), n_(p + vec2(1., 0.)), f.x), mix(n_(p + vec2(0., 1.)), n_(p + 1.), f.x), f.y); }`)
      .replace('#include <map_fragment>', /* glsl */ `
        // All eyes have the same place in the picture. x: from one corner to the other, y: from the brow down. The iris slides to where they look.
        // Some hair at the back of the head uses the edge of that place too, so an eye must also lie in front.
        float part = vKind.y; vec2 eye_ = (vMapUv - vec2(.7544, .4662)) / vec2(.0188, .0292); bool eyes = part > .5 && part < 1.5 && max(abs(eye_.x), abs(eye_.y)) < 1.05 && vBind.z < uArm.z - .05;
        vec4 texel = texture2D(map, eyes ? vec2(.7544, .4662) + clamp(eye_ - vec2(.95, -.92) * vMe.yz, -1., 1.) * vec2(.0188, .0292) : vMapUv); float cloth_ = vKind.x, zone_ = vKind.z, style_ = vKind.w, away = length(vViewPosition), near_ = clamp(1.4 - away / 9., 0., 1.), rise_ = 0., sheen_ = .9, hair_ = 0.;
        diffuseColor.rgb = texel.rgb; diffuseColor.a = 1.; float grain = sqrt(lum_(texel.rgb)) * (part > .5 ? .0025 : .006);
        if (part > 1.5) { float a = texel.a * (1. + min(away * .03, .6)); diffuseColor.a = clamp((a - .45) / max(fwidth(a), .08) + .5, 0., 1.); if (diffuseColor.a < .02) discard; sheen_ = .75; grain = 0.;
          // It takes over how bright the painted hair under it is, or a head of curls looks like patches.
          diffuseColor.rgb *= .92 * mix(1., clamp(lum_(textureLod(map, vec2(.748, .073), 4.).rgb) / max(lum_(textureLod(map, vMapUv, 5.).rgb), .002), .35, 1.5), .8 * near_); }
        else if (cloth_ > 8.) {
          diffuseColor.rgb = vDye.rgb; grain = 0.; float ink = floor(vDye.a + .5); sheen_ = ink < 1.5 ? .85 : ink < 2.5 ? .7 : ink < 3.5 ? .4 : ink < 5.5 ? .75 : .42;
          vec2 p = vec2(atan(vBind.x, vBind.z - uArm.z) * .1, vBind.y);
          #ifdef WINTER
          if (ink == 9.) {
            float blue = mod(style_, 2.), sky = (vec4(reflect(-normalize(vViewPosition), normalize(vNormal)), 0.) * viewMatrix).y;
            vec3 mirror = mix(vec3(.86,.19,.028), vec3(.025,.38,.81), blue);
            diffuseColor.rgb = mirror * (.22 + .45 * vDye.g + .56 * smoothstep(-.14,.01,sky)) + .32 * smoothstep(.69,1.08,vDye.g);
            sheen_ = .13;
          } else if (ink == 10.) { diffuseColor.rgb = vec3(.65,.7,.73); sheen_ = .28; }
          else if (ink == 11.) {
            float t = (vDye.a - 11.) / .45 + vBind.y * .17;
            float stripe = abs(fract(t * 11.) - .5);
            diffuseColor.rgb = mix(vDye.rgb, vec3(.02,.034,.06), .87 * smoothstep(.42,.43,t) * (1. - smoothstep(.79,.8,t)));
            if (t > .62 && t < .89) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78), 1. - smoothstep(.06,.1,stripe));
            sheen_ = .39;
          }
          else
          #endif
          if (zone_ > 5.5 && zone_ < 6.5) { rise_ = .0011 * sin(p.x * 900.) * near_; diffuseColor.rgb *= .92 + .16 * noise_(p * 240.); sheen_ = 1.; }
          else if (zone_ > 11.5 && zone_ < 12.5 && ink < .5) sheen_ = .28;
          else if (zone_ > 4.5 && zone_ < 5.5 || zone_ > 10.5 && zone_ < 11.5) { diffuseColor.rgb *= .9 + .2 * noise_(vBind.xy * 300.); }
        }
        #ifdef WINTER
        else if (cloth_ > 4.5 || (part < .5 && vBind.y < (zone_ > 3.5 ? .245 : .12))) {
          float y = vBind.y, toes = 1. - smoothstep(.025,.035,y);
          diffuseColor.rgb = vec3(.022,.028,.036) * (.64 + .45 * noise_(vBind.xy * 120.) + .55 * sqrt(lum_(texel.rgb)));
          if (zone_ > 3.5 && y < .245) {
            float clip_ = step(.77, fract(y * 22.)) * step(.095,y) * step(y,.213) * (1. - smoothstep(.02,.08,vBind.z));
            float ridge = 1. - smoothstep(.002,.006,abs(y - .028));
            diffuseColor.rgb *= 1. - .5 * smoothstep(.222,.235,y);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.4), clip_ * .62 + ridge * .18);
            sheen_ = .38;
          }
          diffuseColor.rgb *= 1. - .6 * toes;
        }
        #endif
        else if (eyes) {
          // Wet, in the shade of the lids, and now and then shut for a moment. The white is no brighter than a light cheek.
          grain = 0.; sheen_ = .16; diffuseColor.rgb = max(diffuseColor.rgb * .92 / (1. + .8 * lum_(diffuseColor.rgb)), .003); diffuseColor.rgb *= (.48 + .52 * smoothstep(-.62, -.16, eye_.y)) * (.55 + .45 * (1. - smoothstep(.5, .95, abs(eye_.x))));
          float lid = mix(-1.3, .55, vMe.w) - eye_.y; if (vMe.w > .01 && lid > 0.) { diffuseColor.rgb = texture2D(map, vec2(.8105, .13)).rgb * (.35 + .6 * smoothstep(0., .16, lid)); sheen_ = .5; }
        }
        else if (part > .5) {
          // Outside of the face, what is much darker than a cheek is hair that is painted on: dull and in strands, like the loose hair that lies over it.
          hair_ = smoothstep(.85, 1.1, length((vMapUv - vec2(.8327, .151)) / vec2(.065, .112))) * (1. - smoothstep(.195, .225, vMapUv.y)) * (1. - smoothstep(.32, .62, lum_(texel.rgb) / max(lum_(textureLod(map, vec2(.804, .172), 2.).rgb), .01)));
          float strand = .6 * noise_(vBind.xz * 520. + vBind.y * 210.) + .4 * noise_(vBind.zy * 330. + vBind.x * 90.), blush = noise_(vBind.xy * 95. + vBind.z * 60.), pore = noise_(vBind.xy * 820. + vBind.z * 500.) * near_;
          diffuseColor.rgb *= mix(mix(vec3(.95, 1.02, 1.03), vec3(1.07, .965, .95), blush) * (1. - .05 * pore), vec3(.8 + .3 * strand), hair_);
          sheen_ = mix(.5 + .08 * pore, .8, hair_); rise_ = mix(.00008 * pore, .0008 * strand * near_, hair_);
        }
        else if (cloth_ > .5 && cloth_ < 1.5 && style_ > .5) {
          // A jacket of its own: the scan only gives the broad folds. The rest is sewn here, along the body or along the arm.
          float side = abs(vBind.x), down = dot(vec2(side, vBind.y) - uArm.xy, vec2(.707, -.707)), arm = smoothstep(.02, .06, down) * step(uArm.x - .02, side), y = mix(vBind.y, uArm.y - down, arm), front = step(vBind.z, uArm.z - .03) * (1. - arm);
          float fold = lum_(texture2D(map, vMapUv, 3.5).rgb) / max(uLight.x, .01); diffuseColor.rgb = vDye.rgb * mix(1., clamp(fold, .5, 1.7), .4); grain = sqrt(lum_(texture2D(map, vMapUv, 1.5).rgb)) * .008;
          if (style_ < 1.5) { float b = y / .078, c = abs(sin(b * 3.1416)); rise_ = .013 * pow(c, .55) + .0025 * noise_(vec2(side * 60., b * 3.)); diffuseColor.rgb *= .72 + .28 * smoothstep(0., .3, c); sheen_ = .5; }
          else if (style_ < 2.5${winter ? ' || style_ > 3.5' : ''}) { // A shell: matt, with taped seams over the shoulders and down the sleeves.
            sheen_ = .66; rise_ = .005 * noise_(vec2(side * 13., y * 8.) + 7.) + .0022 * noise_(vec2(side * 34., y * 27.)); float seam = 1. - smoothstep(.0015, .004, abs(y - uArm.y + .1 + side * .25) * (1. - arm) + arm * abs(down - .31)); rise_ -= .002 * seam; diffuseColor.rgb *= 1. - .3 * seam; }
          else { sheen_ = 1.; rise_ = .0016 * noise_(vBind.xy * 420.) * near_; diffuseColor.rgb *= .86 + .28 * noise_(vBind.xy * 210.); }
          #ifdef WINTER
          if (style_ > 3.5) {
            float cut = smoothstep(-.004,.004,y - uArm.y + .135 - side * .18);
            float cuff = 1. - smoothstep(.39,.41,down);
            diffuseColor.rgb *= mix(.085, 1., cuff) * mix(1., style_ < 4.5 ? .26 : .72, cut);
          }
          #endif
          // Where the jacket is open one sees what the scan wears under it.
          float under = front * (1. - smoothstep(.085, .125, side)) * (1. - smoothstep(.72, .95, texel.a)), zip = (1. - under) * front * (1. - smoothstep(.003, .006, side)), flap = front * (1. - smoothstep(.011, .013, abs(side - .004))) * .5, pocket = front * (1. - smoothstep(.0018, .0042, abs(side - .125 + (vBind.y - uArm.w) * .32))) * step(abs(vBind.y - uArm.w), .075);
          #ifdef WINTER
          under = 0.; zip = front * (1. - smoothstep(.003,.006,side));
          #endif
          diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .35 * flap) * (1. - .7 * pocket), vec3(.05) + .3 * step(.5, fract(vBind.y * 170.)) * near_, zip); rise_ = (rise_ - .002 * pocket) * (1. - under); diffuseColor.rgb = mix(diffuseColor.rgb, texel.rgb, under); sheen_ = mix(sheen_, .9, under);
          sheen_ *= 1. - .45 * uWetness;
        }
        else if (cloth_ > 1.5 && style_ > 1.5) {
          vec3 skin = vec3(floor(style_ / 65536.), mod(floor(style_ / 256.), 256.), mod(style_, 256.)) / 255.;
          float y = vBind.y + .012 * sin(26. * vBind.x);
          diffuseColor.rgb = mix(skin * skin, vDye.rgb, smoothstep(.655, .661, y)) * (.83 + .3 * noise_(vBind.xy * 45.));
          sheen_ = .74;
        }
        else if (cloth_ > .5) {
          diffuseColor.rgb = cloth_ > 1.5 && style_ > .5 ? vDye.rgb * (.8 + .4 * noise_(vBind.xy * 60.)) : mix(texel.rgb, vDye.rgb * min(lum_(texel.rgb) / (cloth_ < 1.5 ? uLight.x : uLight.y), 3.2), texel.a * vDye.a);
          sheen_ = .9 - .3 * uWetness * step(1.5, cloth_); rise_ = .0006 * n_(vBind.xy * 900.) * near_;
        } else sheen_ = .6;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sheen_;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n if (hair_ > .5 || (part > 1.5 && cloth_ < 8.)) { material.specularColor *= .35; material.specularColorBlended *= .35; }')
      // Folds, seams and pores: where the picture is darker, the cloth lies a little deeper.
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        if (part > 1.5 && cloth_ < 8.) normal = normalize(vNormal);
        if (away < 16.) { vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv), d = vec2(dFdx(rise_), dFdy(rise_));
          if (cloth_ < 8. && part < 1.5 && !eyes) { float b = style_ > .5 && cloth_ < 1.5 ? 1.5 : 0., k = part > .5 ? .0025 : style_ > .5 ? .008 : .006; d += vec2(sqrt(lum_(texture2D(map, vMapUv + dx, b).rgb)) * k - grain, sqrt(lum_(texture2D(map, vMapUv + dy, b).rgb)) * k - grain) * (1. - away / 16.); }
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (d.x * r1 + d.y * r2)); }`)
      .replace('#include <emissivemap_fragment>', `if (cloth_ > 8. && vDye.a > 7.5${winter ? ' && vDye.a < 8.5' : ''}) totalEmissiveRadiance += vDye.rgb * .35;`)
      // Under a roof no sky reaches them, only the lamps above and what sun comes in at the side: INSIDE in light.ts, but for one person at a time.
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/#ifdef INSIDE\s+(litAround = [^\n]+)\s+#endif/, 'if (vMe.x > .5) $1').replace('irradiance += lxLamps', 'if (vMe.x < .5) irradiance += lxLamps'))
      // Light gets a little way into skin and comes out red.
      .replace('#include <opaque_fragment>', `// How bright it is where an eye is: only the light that falls on it tells. What it mirrors stays weaker than that, or a dark iris in a shaded face would shine like a lamp.
 float fall_ = 0.; if (eyes) { fall_ = lum_(totalDiffuse) / max(lum_(diffuseColor.rgb), 1e-4); outgoingLight = totalDiffuse + totalSpecular * (.1 * fall_ / (.1 * fall_ + lum_(totalSpecular) + 1e-5)); if (vMe.x > .5) fall_ = fall_ * .47 + .4; }
 if (vMe.x > .5) outgoingLight = outgoingLight * .47 + (diffuseColor.rgb * vec3(.5, .39, .31) + vec3(.011, .0085, .0065)) * (.75 + .45 * dot(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz));
 // Under a bright canopy at night: light from everywhere, on top of what the lamps give.
 else if (vMe.x > 0.) outgoingLight += (diffuseColor.rgb * vec3(.52, .44, .34) + vec3(.008, .0065, .005)) * vMe.x * 2.;
 // The spark that makes an eye alive: small, high on the iris, only close by, and only as strong as the light there.
 if (eyes) outgoingLight += near_ * min(.8 * fall_, 2.5) * pow(max(0., dot(reflect(-normalize(vViewPosition), normal), normalize(vec3(.2, 0., .95) + .26 * (viewMatrix * vec4(0., 1., 0., 0.)).xyz))), 70.) * step(vMe.w, .3);
 // In the shade skin glows red from within instead of taking on the grey of the sky.
 else if (part > .5 && part < 1.5) outgoingLight = outgoingLight * mix(vec3(1.), vec3(1.1, .985, .93), (1. - hair_) * clamp(lum_(reflectedLight.indirectDiffuse) / max(lum_(reflectedLight.indirectDiffuse + reflectedLight.directDiffuse), 1e-4), 0., 1.)) + (1. - hair_) * diffuseColor.rgb * vec3(.055, .012, .006) * max(0., 1. - abs(dot(normal, normalize(vViewPosition)))) * lum_(outgoingLight) * 6.;\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => winter ? 'folk-winter' : 'folk';
  return m;
}
/** For shadows, which must move along. */
export function shade(uniforms: Record<string, THREE.IUniform>): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BEND}`).replace('#include <begin_vertex>', 'vec4 own_ = me_(3); vec3 transformed = has_(floor(wear / 16. + .01), own_.z) ? (bend_(me_(0), own_.w) * vec4(position, 1.)).xyz : vec3(0.); hill_(transformed);'); };
  m.customProgramCacheKey = () => 'folk-shade';
  return m;
}

/** The old man's hair is painted on his head. The few loose strands above it look like dark marks there, so they are left out. */
const GREY = 'm004', YOUNG = ['f007', 'f011', 'm007', 'm013'];
const scalp = (index: Uint16Array, wear: Uint8Array) => index.filter((_, i) => ((wear[index[i - (i % 3)]] >> 2) & 3) !== 2);
/** Work that takes long is cut into pieces, with a picture in between. */
const breath = () => new Promise<void>((ok) => setTimeout(ok, 0));
async function slices(it: Iterator<unknown>, most = 4) { for (let since = performance.now(); !it.next().done; ) if (performance.now() - since > most) { await breath(); since = performance.now(); } }

async function scans() {
  const half = small(), { head: { frames, people }, view } = await unpack<{ frames: number; people: Sheet[] }>(FILES['../assets/folk/people.bin']), maps = people.map((p) => sheet(FILES[`../assets/folk/${p.id}.webp`], half ? (plan.folk > 50 ? [576, 384] : [384, 256]) : undefined));
  return { frames, people, view, maps };
}
// Switching season reuses the same pictures and scans. Only the snow scene makes the extra kit and poses.
let source: ReturnType<typeof scans> | undefined;
async function load(snow?: typeof import('./skiwear')): Promise<Person[]> {
  const { frames, people, view, maps } = await (source ??= scans().catch(e => { source = undefined; throw e; })), out: Person[] = [], width = snow ? WINTER_COLUMNS : COLUMNS;
  for (const [i, p] of people.entries()) {
    const joints = Float32Array.from(view(Int16Array, p.joints), (x) => x / 8192), data = new Uint16Array(width * ROWS * 4), pos = Float32Array.from(view(Int16Array, p.pos), (x) => x / 8192), nor = Float32Array.from(view(Int8Array, p.nor), (x) => x / 127);
    const walk = view(Int16Array, p.move).slice();
    await slices(poses(joints, walk, frames, (k, v) => { data[k] = THREE.DataUtils.toHalfFloat(v); }, !!snow));
    const bones = new THREE.DataTexture(data, width, ROWS, THREE.RGBAFormat, THREE.HalfFloatType); bones.magFilter = bones.minFilter = THREE.LinearFilter; bones.needsUpdate = true;

    // The body, then what one sees of its things from close by, then what one sees from across the street.
    const body = { pos, nor, joint: view(Uint8Array, p.joint), weight: view(Uint8Array, p.weight), wear: view(Uint8Array, p.wear), index: [] }, fine = kit(body, joints, true, undefined, snow?.sew); await breath();
    const plain = kit(body, joints, false, undefined, snow?.sew), n = pos.length / 3, from = [n, n + fine.pos.length / 3], all = from[1] + plain.pos.length / 3, uv = new Uint16Array(all * 2), joint = new Uint8Array(all * 4), weight = new Uint8Array(all * 4), wear = new Float32Array(all), P = new Float32Array(all * 3), N = new Float32Array(all * 3);
    uv.set(view(Uint16Array, p.uv)); joint.set(body.joint); weight.set(body.weight); wear.set(body.wear); P.set(pos); N.set(nor);
    [fine, plain].forEach((e, k) => { P.set(e.pos, from[k] * 3); N.set(e.nor, from[k] * 3); for (let v = 0, at = from[k]; v < e.joint.length; v++, at++) { joint[at * 4] = e.joint[v]; weight[at * 4] = 255; wear[at] = e.zone[v] * 16; uv[at * 2] = (e.ink[v * 2] / 16) * 65535; uv[at * 2 + 1] = (e.ink[v * 2 + 1] / 2) * 65535; } });
    const whole: [string, THREE.BufferAttribute][] = [['position', new THREE.BufferAttribute(P, 3)], ['normal', new THREE.BufferAttribute(N, 3)], ['uv', new THREE.BufferAttribute(uv, 2, true)], ['joint', new THREE.BufferAttribute(joint, 4)], ['weight', new THREE.BufferAttribute(weight, 4, true)], ['wear', new THREE.BufferAttribute(wear, 1)]];
    const shapes = p.lods.map((l, lod): Shape => {
      const own = GREY === p.id ? scalp(view(Uint16Array, l), body.wear) : view(Uint16Array, l), e: Extra = lod ? plain : fine, base = from[lod ? 1 : 0], lists: number[][] = (snow ? WINTER_KIT : KIT).map(() => []), ends = [own.length];
      for (let v = 0; v < e.index.length; v += 3) lists[e.zone[e.index[v]] - 3].push(base + e.index[v], base + e.index[v + 1], base + e.index[v + 2]);
      for (const q of lists) ends.push(ends[ends.length - 1] + q.length);
      const index = new Uint16Array(ends[ends.length - 1]); index.set(own); lists.forEach((q, k) => index.set(q, ends[k]));
      const g = new THREE.BufferGeometry(); for (const [k, a] of whole) g.setAttribute(k, a); g.setIndex(new THREE.BufferAttribute(index, 1)); return { g, ends };
    });
    const at = (b: number) => new THREE.Vector3(joints[b * 3], joints[b * 3 + 1], joints[b * 3 + 2]), neck = at(4), arm = at(7), skull = skullOf(body, joints);
    const uniforms: Record<string, THREE.IUniform> = { uMove: { value: bones }, uFolk: { value: null }, uSize: { value: new THREE.Vector2(width, ROWS) }, uNeck: { value: neck }, uSkull: { value: new THREE.Vector3(skull.x, skull.top - 0.1, skull.z) }, uLight: { value: new THREE.Vector2(...p.light.map((l) => Math.max(l, 0.004))) }, uArm: { value: new THREE.Vector4(Math.abs(arm.x), arm.y, neck.z, 1.05 * (neck.y / 1.5)) }, uWetness: shared.wet };
    if (snow) uniforms.uToe = { value: at(LIMB[1].toe).z - .058 };
    out.push({ id: p.id, joints, walk, frames, shapes, look: material(await maps[i].catch(e => { source = undefined; throw e; }), uniforms, !!snow), shade: shade(uniforms), blank: new THREE.MeshBasicMaterial(), stride: p.stride, dye: p.dye, woman: p.id[0] === 'f', wild: skull.wild || p.id === 'f011' || p.id === 'm015' || (!!snow && p.id === 'm023') /* hood already up */, young: YOUNG.includes(p.id), uniforms });
    await breath();
  }
  return out;
}
/** Fetched once, then kept for every city. */
export const folk = once(load, plan.folk > 0);
const winterFolk = once(async () => load(await import('./skiwear')), plan.folk > 0);

/** Jackets, coats and jumpers; trousers and skirts. Mostly what people do wear: dark, grey, blue, with some colour here and there. */
const TOPS = [0x23262b, 0x2b3445, 0x3d434a, 0x5b4a3a, 0x8a7a62, 0x4a5240, 0x6b2f33, 0xb8b2a4, 0x46627c, 0x1b1c1f, 0x7d8288, 0xa9713d, 0x2f4f4a, 0xcfcabd], LEGS = [0x1c1e22, 0x2c3a52, 0x3f5270, 0x55503f, 0x8b8069, 0x2a2b2d, 0x4a4d52, 0x36302a];
/** What keeps people warm and dry: down, a shell, fleece. */
const COATS = [[0x17191c, 0x1f2a3a, 0x3b4038, 0x5a2426, 0x2b2d30, 0x6d6a5e, 0x1d3a3c, 0x8a5a2c], [0x1d2a3c, 0x22262b, 0x35503f, 0x20555c, 0x9a3a22, 0xc79a2e, 0x4b5a68, 0x2f3a2c, 0x6f7a80], [0x3a4148, 0x54493a, 0x2e4438, 0x7a7468, 0x25303e, 0x6a3530, 0xa39a86]];
const HATS = [0x22252a, 0x7a2f2a, 0x33475a, 0x8a7a3e, 0x4a4d50, 0x2f4a3c, 0xa9a294, 0xb5652b, 0x1b2230], BAGS = [0x1d1f22, 0x2b3a4c, 0x5a4a34, 0x3c4a3a, 0x6b3a2c, 0x4b4e52, 0x8a6a44, 0x20474a], HELMETS = [0xe6e6e2, 0x1b1d20, 0x9fb23a, 0x2d5f86, 0xb8402c, 0x5b6066];
const inkOf = new THREE.Color(), pick = (l: number[], k: number) => l[Math.min(l.length - 1, Math.floor(k * l.length))];

/** Who somebody is and what they wear. */
export interface Dress { who: number; size: number; /** Colours, one after the other as the shader wants them. */ ink: Float32Array; kit: number; /** How much larger the head is than that of a grown-up of this size. */ head?: number }
/** chill: how many wear a jacket, from 0 to 1. sporty: for runners and riders. */
export function dress(seed: number, p: Person, who: number, chill: number, sporty = false, has: Item[] = []): Dress {
  const h = (k: number) => hash(Math.floor(seed * 1e6), k), ink = new Float32Array(10), warm = h(1) < chill, style = !warm ? 0 : sporty ? (h(2) < 0.7 ? 2 : 3) : h(2) < 0.36 ? 1 : h(2) < 0.72 ? 2 : 3;
  // Every third garment stays as it was.
  const top = style ? pick(COATS[style - 1], h(3)) : pick(TOPS, h(3)), legs = pick(LEGS, h(4)), long = chill === 1 || warm && !(p.woman && h(5) < 0.3);
  inkOf.set(top).toArray(ink, 0); ink[3] = style * 2 + (style ? 1 : h(6) < 0.34 || p.dye[0] < 0.6 ? 0 : 1);
  inkOf.set(legs).toArray(ink, 4); ink[7] = (long ? 2 : 0) + (h(7) < 0.34 || !(p.dye[1] >= 0.6) ? 0 : 1);
  const items = new Set(has); let hat = pick(HATS, h(8));
  if (items.has('helmet')) hat = pick(HELMETS, h(8));
  else if (!p.wild && chill === 1) { if (h(9) < 0.8) items.add('beanie'); }
  else if (!p.wild) { if (sporty) { if (h(9) < 0.45) items.add(chill > 0.3 ? 'beanie' : 'cap'); } else if (h(9) < chill * 0.3) items.add('beanie'); else if (h(9) > 0.92) items.add('cap'); }
  if (style === 2 || (style === 1 && h(10) < 0.4)) items.add('collar');
  if (!sporty) { if (h(11) < 0.24) items.add('pack'); else if (h(11) < (p.woman ? 0.52 : 0.3)) items.add('purse'); if (h(12) < (chill === 1 ? 0.65 : chill * 0.17) && !items.has('collar')) items.add('scarf'); }
  ink[8] = hat; ink[9] = pick(BAGS, h(13));
  return { who, size: 0.94 + h(14) * 0.1, ink, kit: [...items].reduce((a, k) => a | bit(k), 0) };
}

const HATTED = bit('beanie') | bit('cap');
/** Dresses somebody so that they look like none of those who stand next to them: near lists those, the closest first. */
export function unlike(near: Dress[], cast: Person[], chill: number, has: Item[] = [], child = false): Dress {
  let best!: Dress, least = Infinity;
  for (let k = 0; k < 24; k++) {
    const who = Math.floor(Math.random() * cast.length), d = dress(Math.random(), cast[who], who, chill, false, has); let same = child && !cast[who].young ? 20 : 0;
    near.forEach((o, i) => {
      const by = 1 / (1 + i); if (o.who === who) same += i < 7 ? 6 : 1.5 * by;
      if (i > 3) return;
      const c = Math.hypot(...[0, 1, 2].map((j) => Math.sqrt(o.ink[j]) - Math.sqrt(d.ink[j])));
      same += by * (Math.max(0, 0.45 - c) * 5 + (o.ink[3] >> 1 === d.ink[3] >> 1 ? 0.7 : 0) + (o.kit & d.kit & HATTED ? 1 : 0) + (cast[o.who].woman === cast[who].woman ? 0.25 : 0));
    });
    if (same < least) { least = same; best = d; }
  }
  return best;
}

/** What somebody does right now, and how they go over to it from what they did before. */
export class Act {
  doing: Doing = 'walk'; private was: Doing = 'walk'; private wt = 0; private k = 0;
  constructor(public t = 0, doing: Doing = 'walk') { this.doing = this.was = doing; }
  to(what: Doing, at = this.t) {
    if (what === this.doing) return;
    this.was = this.doing; this.wt = this.t; this.k = 1; this.doing = what; this.t = at;
  }
  /** Goes on for a moment. way: how far, as a share of one round of the walk. */
  step(dt: number, way: number) {
    const on = (what: Doing, t: number) => { const { secs } = CLIPS[what]; return (t + (secs ? dt / secs : way)) % 1; };
    this.t = on(this.doing, this.t); if (this.k) { this.wt = on(this.was, this.wt); this.k = Math.max(0, this.k - dt / 0.38); }
  }
  set(a: Float32Array, at: number) { a[at] = column(this.doing, this.t); a[at + 1] = column(this.was, this.wt); a[at + 2] = smooth(0, 1, this.k); }
}

const FLAT: [number, number] = [0, 0];
interface Batch { mesh: THREE.InstancedMesh; row: THREE.InstancedBufferAttribute; ends: number[]; /** The last item worn, or the union of all the bits for a winter batch. */ last: number; whole?: Uint16Array; shown?: number }
/** Draws people: each frame anew, only those in view, and with as many triangles as one can see from there. */
export class Crowd {
  readonly group = new THREE.Group();
  /** Props brought by visitors, hidden again each frame just like their owners. */
  readonly props = new Map<string, Many>();
  cast: Person[] = [];
  /** One for each person, and after them the figures that a place has added. */ readonly sets: { p: Person; extra?: Dress; lods: Batch[]; /** What throws its shadow, close by and farther off. */ dark: Batch[] }[] = []; private feet: Under; private data: Float32Array; private table: THREE.DataTexture; private n = 0; private close = 0; private reach = 7; private cancel: () => void;
  constructor(private most: number, private eye: Eye, ready?: () => void, private winter = false) {
    this.data = new Float32Array(most * WIDE * 4); this.table = new THREE.DataTexture(this.data, WIDE, most, THREE.RGBAFormat, THREE.FloatType); this.feet = new Under(Math.min(most, 260)); this.group.add(this.feet.mesh);
    this.cancel = (winter ? winterFolk : folk)((all) => {
      this.cast = all;
      const max = Math.ceil(most / 3);
      this.sets.push(...all.map((p) => ({ p, lods: p.shapes.map((s, i) => this.batch(p, s, i ? max : 12, false)), dark: [this.batch(p, p.shapes[2], 16, true), this.batch(p, p.shapes[3], 40, true)] })));
      ready?.();
    });
  }
  batch(p: Person, s: Shape, max: number, dark: boolean): Batch {
    const g = new THREE.BufferGeometry(), row = new THREE.InstancedBufferAttribute(new Float32Array(max), 1), mesh = new THREE.InstancedMesh(g, dark ? p.blank : p.look, max);
    for (const [k, a] of Object.entries(s.g.attributes)) g.setAttribute(k, a);
    // When skis are present, skip all intervening equipment nobody in the batch carries.
    const whole = this.winter ? s.g.index!.array as Uint16Array : undefined;
    g.setIndex(whole ? new THREE.BufferAttribute(whole.slice(), 1).setUsage(THREE.DynamicDrawUsage) : s.g.index); row.setUsage(THREE.DynamicDrawUsage); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.setAttribute('row', row);
    mesh.frustumCulled = false; mesh.castShadow = dark; mesh.receiveShadow = !dark; mesh.count = 0; mesh.visible = false; this.group.add(mesh);
    // Only its shadow is wanted, so nothing of it is drawn into the picture itself.
    if (dark) { mesh.customDepthMaterial = p.shade; mesh.layers.set(NEARER); }
    return { mesh, row, ends: s.ends, last: 0, whole };
  }
  begin() {
    for (const { mesh } of this.props.values()) mesh.visible = false;
    // Whoever is drawn finest is few. In a throng that begins closer.
    this.reach = Math.max(2.5, Math.min(8, this.reach + (this.close > 8 ? -0.12 : 0.05))); this.close = 0; this.n = 0; this.feet.n = 0; const t = performance.now() / 1000; this.dt = Math.min(0.1, t - this.now); this.now = t;
    for (const s of this.sets) for (const m of [...s.lods, ...s.dark]) { m.mesh.count = 0; m.last = 0; }
  }
  /** Whether somebody at this place can be seen. */ sees(x: number, y: number, z: number, radius = 1.5) { return this.eye.in(x, y + 0.9, z, radius); }
  /** What the eyes of those close by do: how far to the left and up they look, where they want to look, until when, whether they look at you, and when they blink next. */
  private eyes = new WeakMap<Dress, Float32Array>(); private now = 0; private dt = 0;
  private gaze(d: Dress, kit: number, x: number, y: number, z: number, yaw: number, away: number, look: number, a: Float32Array, at: number) {
    let e = this.eyes.get(d); const t = this.now; if (!e) { this.eyes.set(d, (e = new Float32Array(7))); e[6] = t + Math.random() * 4; }
    const dx = this.eye.at.x - x, dz = this.eye.at.z - z, side = -turnTo(yaw, yawTo(dx, dz)) - look, reads = (kit & bit('phone')) !== 0;
    if (t > e[4]) { const k = Math.random(); e[5] = !reads && away < 6 && Math.abs(side) < 0.65 && k < 0.7 ? 1 : 0; e[4] = t + (e[5] ? 1.2 + 2.6 * Math.random() : 0.4 + 1.7 * Math.random()); e[2] = (Math.random() - 0.5) * (reads ? 0.16 : 0.75); e[3] = reads ? -0.34 : 0.06 - 0.26 * Math.random(); }
    // Eyes stay on you while you move.
    if (e[5]) { e[2] = side; e[3] = Math.atan2(this.eye.at.y - y - 1.62 * d.size, Math.max(0.5, Math.hypot(dx, dz))); }
    const k = Math.min(1, this.dt * 22); e[0] += (clamp(e[2], -0.6, 0.6) - e[0]) * k; e[1] += (clamp(e[3], -0.38, 0.3) - e[1]) * k;
    if (t > e[6] + 0.2) e[6] = t + 1.4 + 4.5 * Math.random();
    a[at] = Math.sin(e[0]); a[at + 1] = Math.sin(e[1]); a[at + 2] = t < e[6] ? 0 : Math.sin(((t - e[6]) / 0.2) * Math.PI);
  }
  /** How everybody stood in the last frame. */ private acts = new WeakMap<Dress, Float32Array>();
  /** look: how far they turn their head to the left. more: what they carry besides. */
  put(d: Dress, act: Pick<Act, 'set'>, x: number, y: number, z: number, yaw: number, away: number, look = 0, more = 0, pitch = 0, bank = 0, slope = FLAT, /** 1 in a room, in the light of lamps only. Below a half: how much a bright roof outside lights them up at night. */ lamp = 0) {
    const s = this.sets[d.who]; if (!s || this.n >= this.most) return;
    const seen = this.eye.in(x, y + 0.9, z, 1.5), dark = away < 30 && lamp < .5; if (!seen && !dark) return;
    const row = this.n++, a = this.data, o = row * WIDE * 4, kit = d.kit | more, last = 32 - Math.clz32(kit);
    act.set(a, o); for (let i = 0; i < 8; i++) a[o + 4 + i] = d.ink[i]; a[o + 12] = d.ink[8]; a[o + 13] = d.ink[9]; a[o + 14] = kit; a[o + 15] = look; a[o + 16] = slope[0]; a[o + 17] = slope[1]; a[o + 18] = d.head ?? 0; a[o + 19] = lamp;
    const had = since(d, x, y, z, yaw, a, o + 20); let was = this.acts.get(d); if (!was) this.acts.set(d, (was = new Float32Array(3)));
    for (let i = 0; i < 3; i++) { a[o + 24 + i] = was[i]; was[i] = a[o + i]; } a[o + 27] = had && away < 24 ? 1 : 0;
    if (away < 9) this.gaze(d, kit, x, y, z, yaw, away, look, a, o + 28); else a[o + 28] = a[o + 29] = a[o + 30] = 0;
    const add = (m: Batch) => { const i = m.mesh.count; if (i >= m.row.count) return; m.mesh.count++; place(m.mesh.instanceMatrix.array as Float32Array, i, x, y, z, yaw, pitch, d.size, bank); m.row.setX(i, row); m.last = m.whole ? m.last | kit : Math.max(m.last, last); };
    if (seen) { const lod = away < (s.extra ? 17 : this.reach) ? 0 : away < 17 ? 1 : away < 46 ? 2 : 3; if (!lod && !s.extra) this.close++; add(s.lods[lod]); if (away < 45 && !pitch) this.feet.put(0.8, 0.8, 0.5, x, y, z, yaw); }
    if (dark) add(s.dark[away < 11 && s.dark[0].mesh.count < 16 ? 0 : 1]);
  }
  done() {
    this.feet.done(); this.table.needsUpdate = true;
    this.sets.forEach((s) => {
      s.p.uniforms.uFolk.value = this.table;
      for (const m of [...s.lods, ...s.dark]) {
        const { mesh, row, ends, last, whole } = m;
        if (!(mesh.visible = mesh.count > 0)) continue;
        if (!whole) mesh.geometry.setDrawRange(0, ends[last]);
        else if (m.shown !== last) {
          m.shown = last;
          const index = mesh.geometry.index!; let n = ends[0];
          for (let j = 1; j < ends.length; j++) if (last & (1 << (j - 1))) {
            index.array.set(whole.subarray(ends[j - 1], ends[j]), n); n += ends[j] - ends[j - 1];
          }
          if (n > ends[0]) { index.clearUpdateRanges(); index.addUpdateRange(ends[0], n - ends[0]); index.needsUpdate = true; }
          mesh.geometry.setDrawRange(0, n);
        }
        send(mesh.instanceMatrix, mesh.count); send(row, mesh.count);
      }
    });
  }
  /** Shapes and materials stay: the next city has the same people. */
  close_() {
    for (const { mesh } of this.props.values()) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); }
    this.cancel(); this.feet.mesh.geometry.dispose(); this.feet.mesh.dispose(); this.table.dispose(); this.group.removeFromParent(); for (const s of this.sets) for (const { mesh } of [...s.lods, ...s.dark]) { mesh.geometry.dispose(); mesh.dispose(); }
    this.sets.length = 0;
  }
}
