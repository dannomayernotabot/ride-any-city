import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bit, sculpt, type Bit } from './clay';
import { world } from './materials';

/** What each point of a person is; the shader gives every person their own colours for these. */
const SKIN = 0, TOP = 1, LEGS = 2, HAIR = 3, SHOES = 4, BAG = 5;
type V = [number, number, number];

/** Two figures, 1.78 m tall, that look to -z: one in a jacket with a rucksack, one with long hair and a coat. */
export function figure(kind: number, coarse = 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // swing: how far a point goes with the steps (1 and -1 for left and right), and the height it turns around. knee: 1 below the knee.
  const add = (bits: Bit[], cell: number, fuse: number, part: number, swing = 0, from = 0, crinkle?: (x: number, y: number, z: number) => number, skirt = false) => {
    const g = sculpt(bits, cell * coarse, fuse, coarse > 1 ? undefined : crinkle), n = g.attributes.position.count, p = g.attributes.position, a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const y = p.getY(i); a[i * 4] = part; a[i * 4 + 1] = skirt ? THREE.MathUtils.clamp(p.getX(i) / 0.048, -1, 1) * 0.98 * (1 - THREE.MathUtils.smoothstep(y, 0.84, 0.97)) : swing; a[i * 4 + 2] = skirt ? 0.92 : from; a[i * 4 + 3] = !skirt && from > 0.5 && from < 1.2 ? 1 - THREE.MathUtils.smoothstep(y, 0.45, 0.56) : 0; }
    g.setAttribute('limb', new THREE.BufferAttribute(a, 4));
    parts.push(g);
  };
  const both = (s: number, ...p: V[]): V[] => p.map(([x, y, z]) => [x * s, y, z]);
  const folds = (k: number) => (x: number, y: number, z: number) => Math.sin(y * 46 + Math.sin(x * 23 + z * 17) * 2) * k;
  for (const s of [-1, 1]) {
    const [hip, knee, ankle, heel, ball, toe] = both(s, [0.088, 0.9, 0.005], [0.095, 0.5, -0.012], [0.098, 0.1, 0.03], [0.1, 0.045, 0.055], [0.108, 0.036, -0.09], [0.106, 0.03, -0.15]);
    const wide = kind ? 0.046 : 0.056;
    add([bit(hip, knee, 0.096, 0.066), bit(knee, ankle, 0.064, wide)], 0.03, 0.05, LEGS, s, 0.92, folds(0.0025));
    add([bit(heel, ball, 0.042, 0.043), bit(ball, toe, 0.041, 0.029), bit(ankle, heel, 0.045, 0.042)], 0.019, 0.03, SHOES, s, 0.92);
    const [shoulder, elbow, wrist, palm, tips] = both(s, [0.178, 1.405, 0.008], [0.238, 1.14, 0.045], [0.236, 0.915, -0.045], [0.236, 0.862, -0.066], [0.226, 0.79, -0.088]);
    add([bit(shoulder, elbow, 0.064, 0.05), bit(elbow, wrist, 0.05, 0.041)], 0.026, 0.045, TOP, -s * 0.75, 1.4, folds(0.003));
    add([bit(wrist, palm, 0.026, 0.034), bit(palm, tips, 0.03, 0.017), bit([palm[0] - s * 0.012, palm[1], palm[2] - 0.028], [tips[0] - s * 0.012, tips[1] + 0.03, tips[2] - 0.03], 0.012, 0.009)], 0.014, 0.012, SKIN, -s * 0.75, 1.4);
  }
  const hem = kind ? 0.68 : 0.86, body = [bit([-0.055, 1.02, 0], [0.055, 1.02, 0], 0.118, 0.118), bit([-0.075, 1.24, -0.005], [0.075, 1.24, -0.005], 0.118, 0.118), bit([-0.13, 1.395, 0.01], [0.13, 1.395, 0.01], 0.072, 0.072), bit([0, 1.42, 0.012], [0, 1.475, 0.008], 0.075, 0.06)];
  body.push(bit([-0.06, hem + 0.06, 0.005], [0.06, hem + 0.06, 0.005], kind ? 0.135 : 0.122, kind ? 0.135 : 0.122), bit([-0.05, hem - 0.1, 0], [0.05, hem - 0.1, 0], 0.13, 0.13, -1));
  if (kind) body.push(bit([-0.066, 0.885, 0.004], [0.066, 0.885, 0.004], 0.134, 0.134)); // a coat goes over the hips
  add(body, 0.028, 0.09, TOP, 0, 0, folds(0.0025), true); // the hem goes along with the legs
  add([bit([0, 1.45, 0.012], [0, 1.57, 0], 0.05, 0.05), bit([0, 1.655, 0.008], [0, 1.695, 0.006], 0.083, 0.082), bit([0, 1.612, -0.034], [0, 1.6, -0.044], 0.05, 0.036), bit([0, 1.652, -0.083], [0, 1.634, -0.099], 0.009, 0.013), bit([-0.082, 1.65, 0.008], [-0.082, 1.63, 0.004], 0.015, 0.01), bit([0.082, 1.65, 0.008], [0.082, 1.63, 0.004], 0.015, 0.01)], 0.015, 0.022, SKIN);
  if (kind) add([bit([0, 1.7, 0.02], [0, 1.72, 0.012], 0.096, 0.09), bit([0, 1.62, 0.05], [0, 1.5, 0.07], 0.085, 0.07), bit([-0.075, 1.62, 0.02], [-0.085, 1.45, 0.03], 0.028, 0.02), bit([0.075, 1.62, 0.02], [0.085, 1.45, 0.03], 0.028, 0.02)], 0.018, 0.04, HAIR, 0, 0, (x, y, z) => Math.sin(Math.atan2(x, z) * 26 + y * 5) * 0.0025);
  else add([bit([0, 1.708, 0.017], [0, 1.722, 0.008], 0.09, 0.086), bit([0, 1.655, 0.045], [0, 1.6, 0.045], 0.07, 0.05)], 0.018, 0.03, HAIR, 0, 0, (x, y, z) => Math.sin(x * 130) * Math.sin(z * 110 + y * 40) * 0.003);
  if (!kind) {
    add([bit([-0.07, 1.33, 0.165], [0.07, 1.33, 0.165], 0.068, 0.068), bit([-0.075, 1.1, 0.17], [0.075, 1.1, 0.17], 0.075, 0.075)], 0.026, 0.09, BAG);
    for (const s of [-1, 1]) add([bit([0.1 * s, 1.46, 0.08], [0.105 * s, 1.462, -0.045], 0.016), bit([0.105 * s, 1.462, -0.045], [0.12 * s, 1.24, -0.118], 0.016), bit([0.12 * s, 1.24, -0.118], [0.15 * s, 1.1, 0.0], 0.014)], 0.0175, 0.02, BAG);
  } else add([bit([0.17, 0.98, 0.1], [0.17, 0.98, -0.06], 0.05), bit([0.17, 1.03, 0.09], [-0.1, 1.46, 0.02], 0.011)], 0.02, 0.05, BAG);
  return mergeGeometries(parts)!;
}

/** The names of the colours that every person has of their own. */
export const LOOKS = ['skin', 'top', 'legs', 'hair', 'gait'];
export function cloth(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.88, envMapIntensity: 0.4 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = world.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 limb; attribute vec3 skin, top, legs, hair, gait; varying vec3 vLook; varying vec4 vWeave; uniform float uTime;
      vec3 lean_(vec3 p, float y, float a) { float s = sin(a), c = cos(a), q = p.y - y; return vec3(p.x, y + q * c - p.z * s, q * s + p.z * c); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float phase = uTime * gait.x + gait.y, hipA = sin(phase) * .52 * limb.y * gait.z, kneeA = -max(0., cos(phase) * sign(limb.y)) * .95 * gait.z * limb.w - .1 * limb.w * gait.z;
        objectNormal = lean_(lean_(objectNormal, 0., kneeA), 0., hipA);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLook = limb.x < .5 ? skin : limb.x < 1.5 ? top : limb.x < 2.5 ? legs : limb.x < 3.5 ? hair : limb.x < 4.5 ? vec3(.035, .03, .028) : hair.bgr * .5 + .03; vWeave = vec4(position, limb.x);
        transformed = lean_(transformed, .5, kneeA); transformed = lean_(transformed, limb.z, hipA); transformed.y += abs(cos(phase)) * .032 * gait.z;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLook; varying vec4 vWeave;').replace('#include <color_fragment>', `diffuseColor.rgb = vLook;
      if (vWeave.w > .5 && vWeave.w < 2.5) { diffuseColor.rgb *= .9 + .1 * sin(vWeave.y * 900.) * sin((vWeave.x + vWeave.z) * 900.) * (1. - smoothstep(2., 6., length(vViewPosition))); if (vWeave.w < 1.5 && abs(vWeave.x) < .006 && vWeave.z < 0.) diffuseColor.rgb *= .45; }
      // Eyes, brows and lips are only a few points of colour, but without them a face is a mask.
      if (vWeave.w < .5 && vWeave.z < -.04 && vWeave.y > 1.56) { vec2 e = vec2(abs(vWeave.x) - .031, vWeave.y - 1.668); float eye = 1. - smoothstep(.75, 1., length(e / vec2(.0125, .0065))), iris = 1. - smoothstep(.004, .0055, length(e)), brow = 1. - smoothstep(.6, 1., length((e - vec2(.002, .019 - abs(e.x) * .15)) / vec2(.019, .005))), lip = 1. - smoothstep(.7, 1., length(vec2(vWeave.x, vWeave.y - 1.602) / vec2(.022, .0065)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62), eye); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .02, .015), max(iris, brow * .7)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.75, .42, .4), lip); }`);
  };
  m.customProgramCacheKey = () => 'cloth';
  return m;
}
