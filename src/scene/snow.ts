import * as THREE from 'three';
import type { World } from '../world';
import { back, moving } from './film/marks';
import { makeRoom, world } from './materials';
import { Many } from './many';
import { box, dye, join } from './models';
import { hash } from '../shared/geo';

// Only winter materials compile these passes. Normals are taken before the scanned surface bumps.
const GROUND = /* glsl */ `
  float grain = vnoise(at * 5.7) * .3 + .7 * vnoise(at * .64);
  vec3 white = vec3(.76, .84, .98) * (.77 + .18 * big + .18 * grain);
  if (kind < .5) {
    // Pairs of wheel ruts. Keep them in road coordinates even through a bend.
    float lateral = vGrid.y + (vnoise(at * .09 + 12.) - .5) * .38;
    float rut = abs(abs(fract(lateral / 3.4) - .5) * 3.4 - .82);
    float churn = vnoise(vec2(vGrid.x * .42, lateral * 9.));
    float slush = smoothstep(.12, .43, rut + .24 * (churn - .5)) * smoothstep(.22, .83, .46 * big + .32 * grain + .22 * churn);
    diffuseColor.rgb *= vec3(.50,.53,.58);
    white *= vec3(.68,.66,.63);
    // Gutters use distance from the kerb, not distance from the centre line.
    powder *= sub == 2. ? mix(.82, .32, smoothstep(.14, .92, vGrid.y + (grain - .5) * .4)) : .64 * slush;
    sRough = .32 + .24 * grain;
  } else if (kind < 1.5 || kind == 13. || kind == 14. || (kind == 7. && sub == 3.)) {
    diffuseColor.rgb *= .69 + .23 * grain - .32 * fine * step(.79, vnoise(at * 53.));
    powder *= .72 * smoothstep(.52,.83,grain * .73 + big * .27);
  } else if (kind == 4. || kind == 15.) powder *= .07;
  else if (kind == 3. && sub == 3.) {
    // Beyond individual trees the surveyed wood still casts broken shade.
    float crown = smoothstep(.24, .76, mix(big, grain, .58));
    white *= mix(vec3(1.), vec3(.19,.26,.30) + .45 * crown, smoothstep(140., 380., dist));
  } else if (kind == 10.) white *= .63 + .28 * grain;
  else if (kind == 11.) powder = 0.;
  sShade = mix(sShade, 1., powder);
  slope = mix(slope, vec2(grain - .5, big - .5) * .19, powder);
  sRough = mix(sRough, .82, powder);
  #ifndef DOUBLE_SIDED
  // The same terrain carries the whole run. Where passes meet, soften the ribs
  // as soon as their spacing on screen gets too fine or the direction changes.
  float lateral = (piste.x * 255. - 128. + (piste.y * 255. - 128.) / 128.) * .25;
  vec2 change = vec2(dFdx(lateral), dFdy(lateral));
  if (piste.y > .25) {
    float packed = smoothstep(.35, .5, piste.y), snow = smoothstep(.25, .34, piste.y);
    powder = mix(powder, 1., snow);
    white *= mix(vec3(1.), vec3(1.1,1.08,1.05), snow);
    vec2 across = vec2(change.x * atY.y - change.y * atX.y, change.y * atX.x - change.x * atY.x) / (atX.x * atY.y - atY.x * atX.y + 1e-12);
    float fade = packed * (1. - smoothstep(.16, .52, abs(length(across) - 1.)));
    float rib = lateral * 69.81, seen = fade * (1. - smoothstep(.012, .038, length(change)));
    float turn = abs(fract(lateral / 4.8) - .5) * 4.8;
    float lip = (1. - smoothstep(.04, .18, turn)) * fade * (1. - smoothstep(.04, .3, length(change)));
    white *= 1. - .095 * seen * cos(rib) - .09 * lip;
    slope = mix(slope, slope * .42, packed) + clamp(across, -1., 1.) * (.22 * seen * sin(rib) + lip * .1);
    float soft = (1. - packed) * snow;
    vec2 wind = vec2(at.x + at.y * .52, at.y - at.x * .52);
    vec2 drift = vec2(vnoise(wind * vec2(.57, .18)), vnoise(wind * vec2(.41, .25) + 71.)) - .5;
    slope += soft * drift * .36;
    white *= 1. + soft * .14 * drift.x;
    sRough = mix(sRough, .63, packed);
  }
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, white, powder);
  sGlow += vec3(.8,.91,1.) * powder * fine * step(.997, h21(floor(at * 82.))) * pow(grain, 2.) * (1. - uNight);
`;
const ICE = /* glsl */ `
  // On the shore strip the grid measures distance to the bank. Elsewhere
  // its spare first coordinate carries the interpolated frozen fraction.
  float bank = vGrid.y < 50. ? 1. - smoothstep(.2, 2.4, vGrid.y) : vGrid.x;
  float ice = smoothstep(.38, .68, bank + (vnoise(vAt.xz * 1.7) - .5) * .27);
  outgoingLight = mix(outgoingLight, totalDiffuse / max(diffuseColor.rgb, vec3(.001)) *
    vec3(.37,.48,.59) * (.68 + .42 * vnoise(vAt.xz * 4.)), ice);
`;
const WOODS = /* glsl */ `
  float dust = smoothstep(.12,.87,who * .32 + .45 * (1. - near_) + .33 * vnoise(vSpot * .66));
  diffuseColor.rgb = mix(mix(vec3(.024,.049,.052), vec3(.45,.57,.68), dust), vec3(.59,.69,.84), close_);
`;
const NEEDLES = /* glsl */ `
  float mantle = smoothstep(.39, .86, lit_ * .55 + sampledDiffuseColor.g * .48 + .19 * sin(vMapUv.x * 23.));
  diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.49,.6,.82), vec3(.59,.69,.8) * (.55 + lit_ * .45), mantle);
`;

/** Add a cap only to the parts that face the sky. The same seat or car can be dry in another city. */
export function frost(m: THREE.Material, what: 'ground' | 'water' | 'woods' | 'car' | 'fir' | 'branch' | 'bark' | 'cap' = 'cap') {
  if (what === 'fir' || what === 'branch' || what === 'bark') makeRoom(m, what === 'bark');
  const old = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + '/snow/' + what;
  m.onBeforeCompile = function (s, renderer) {
    old.call(this, s, renderer);
    if (what === 'ground') s.fragmentShader = '#define SNOW\n' + s.fragmentShader;
    const at = what === 'water' ? '#include <opaque_fragment>' : '#include <alphamap_fragment>';
    const coat = what === 'ground' ? GROUND : what === 'water' ? ICE : what === 'woods' ? WOODS : what === 'fir' ? NEEDLES : `
      float snow_ = smoothstep(.35, .83, normalize(vNormal * mat3(viewMatrix)).y);
      ${what === 'car' ? `
        // Drivers clear the glass before setting off. Parked cars can still be snowed in.
        snow_ *= float(gl_FrontFacing) * (1. - pane * step(.5, abs(vGo.z))) * smoothstep(.39,.69,vAt.y) * (.65 + .35 * vnoise(vAt.xz * 4.));
        lack *= 1. - snow_; pane *= 1. - smoothstep(.1, .45, snow_); sMetal *= 1. - snow_; sRough = mix(sRough, .79, snow_);` : ''}
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.71,.8,.94), snow_);`;
    s.fragmentShader = s.fragmentShader.replace(at, coat + '\n' + at);
  };
}

// The landmark loader builds some meshes only when their tile arrives.
export function capLandmark(group: THREE.Object3D) {
  group.traverse(o => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material) || o.material.userData.frosted) return;
    if (o.userData.needles) frost(o.material, 'fir');
    else if (o.material instanceof THREE.MeshStandardMaterial && o.geometry.hasAttribute('color')) frost(o.material);
    else return;
    o.material.userData.frosted = true;
  });
}

// Flakes wrap around the eye. Steam rises in place, but breath also follows
// the rider. The phase in w controls the size and opacity of each puff.
function particles(path: string, size: string, fade: string, colour: string) {
  const was = new THREE.Matrix4();
  const m = moving(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ...back, uTime: world.time, uWas: world.was, uModelWas: { value: was }, speed: { value: 0 } },
    vertexShader: `
      #include <fog_pars_vertex>
      uniform float uTime, uWas, speed; uniform mat4 uModelWas; varying float opacity_;
      vec4 atTime(float seconds) { ${path} }
      void main() {
        vec4 p = atTime(uTime), q = atTime(uWas);
        vec4 mvPosition = modelViewMatrix * vec4(p.xyz, 1.);
        vec3 moved_ = (modelMatrix * vec4(p.xyz, 1.) - uModelWas * vec4(q.xyz, 1.)).xyz;
        gl_Position = projectionMatrix * mvPosition;
        float f = p.w;
        gl_PointSize = ${size};
        opacity_ = ${fade};
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying float opacity_;
      void main() {
        gl_FragColor = vec4(${colour}, opacity_ * (1. - smoothstep(.0,.5,length(gl_PointCoord - .5))));
        #include <fog_fragment>
        // A thin puff leaves the mark of what is behind it alone. Half of either would read as wet ground, which mirrors.
        gMark.a = step(.5, gl_FragColor.a);
      }`,
  }));
  const puff = new THREE.Points(new THREE.BufferGeometry(), m);
  puff.onAfterRender = () => { was.copy(puff.matrixWorld); };
  puff.frustumCulled = false;
  return puff;
}

/** A small volume of flakes around the camera, wrapped in world space as the rider moves. */
export class Flurries {
  readonly smoke = vapour(32);
  readonly breath = vapour(1, 'breath');
  private last = new THREE.Vector3(Infinity, 0, 0);
  private seen = -1;
  readonly cloud = particles(`
    vec3 p = position + vec3(.45 * seconds + .38 * sin(seconds + position.z), -seconds * (.75 + position.x * .025), .27 * seconds);
    return vec4(cameraPosition + mod(p - cameraPosition, 24.) - 12., 0.);
  `, 'clamp(11. / max(.4, gl_Position.w), 1., 6.)', '.7', '.9,.94,1.');
  constructor() {
    this.cloud.geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: 4608 }, (_, i) => hash(i, 17) * 24), 3));
    this.cloud.frustumCulled = false;
  }
  update(p: THREE.Vector3, on: boolean, w: World) {
    this.cloud.visible = on;
    if (this.seen === w.version && this.last.distanceTo(p) < 25) return;
    this.seen = w.version; this.last.copy(p);
    const sources: number[][] = [];
    for (const { data: d } of w.tiles.values()) if (d.flues) for (let i = 0; i < d.flues.length; i += 3) {
      const x = d.x + d.flues[i], z = d.z + d.flues[i + 2], away = Math.hypot(x - p.x, z - p.z);
      if (away < 250) sources.push([x, d.flues[i + 1], z, away]);
    }
    const a = this.smoke.geometry.getAttribute('position');
    let n = 0;
    for (const [x, y, z] of sources.sort((a, b) => a[3] - b[3]).slice(0, 32)) for (let k = 0; k < 12; k++) a.setXYZ(n++, x, y, z);
    a.needsUpdate = true; this.smoke.geometry.setDrawRange(0, n);
  }
  close() { for (const p of [this.cloud, this.smoke, this.breath]) { p.removeFromParent(); p.geometry.dispose(); p.material.dispose(); } }
}

/** Twelve overlapping puffs per source. Also used over warm water. */
export function vapour(count: number, source: 'chimney' | 'pool' | 'breath' = 'chimney') {
  const colour = '.86,.9,.96';
  const puff = source === 'breath' ? particles(`
    float i = float(gl_VertexID), f = min(1., fract(seconds * .4 - i * .014) * 2.9);
    return vec4(f * (.17 + .08 * sin(i)), -.14 + f * (.11 + .04 * cos(i)), -.19 - f * .67, f);
  `, 'clamp((.05 + f * .39) * 530. / max(.1,gl_Position.w), 1., 138.)', '.048 * (1. - f) * smoothstep(0.,.14,f) / (1. + speed * .35)', colour) : particles(`
    float i = float(gl_VertexID), f = fract(i / 12. + seconds * .16 + position.x * .34);
    return vec4(position + vec3(f * f * 3. + sin(i + seconds) * f * .5, ${source === 'pool' ? '2.8' : '7.'} * f, f * sin(i * 5.)), f);
  `, 'clamp((.38 + f * 2.8) * 630. / max(.1,gl_Position.w), 1., 124.)', '.15 * (1. - f) * smoothstep(0.,.09,f)', colour);
  puff.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 36), 3));
  return puff;
}

export function skiRack() {
  const parts = [-.45, .45].flatMap((z) => [dye(box(1.28, .06, .08, 0, .12, z), 0x272b31), ...[-.54,.54].map((x) => dye(box(.1,.22,.09,x,0,z),0x273139))]);
  for (const x of [-.31,-.17,.17,.31]) {
    const colour = x < 0 ? 0xb83219 : 0x32799d;
    parts.push(dye(box(.104,.026,1.73,x,.17,0),colour), dye(box(.1,.029,.18).rotateX(.45).translate(x,.21,-.94),colour));
    for (const z of [-.16,.17]) parts.push(dye(box(.085,.087,.13,x,.22,z),0x343236));
  }
  return new Many(join(parts), new THREE.MeshStandardMaterial({ vertexColors: true }), 32, true);
}
