import * as THREE from 'three';
import type { HorizonData } from '../shared/types';
import { clamp } from '../shared/geo';
import { NOISE, world } from './materials';

/**
 * The woods on far shores. Land that is only painted ends in a smooth line, and nothing gives it away sooner. So upright strips stand on it, row behind row,
 * on which every tree is cut out by the shader: tall evergreens where the map is green, lower ones with houses between them where it is built up.
 */
export function shores(d: HorizonData, paint: THREE.Texture, hole: { value: THREE.Vector4 }): THREE.Mesh {
  const s = d.mid, f = s.near, step = s.size / s.n, reach = 15000, pos: number[] = [], uv: number[] = [], along: number[] = [], idx: number[] = [];
  const top = (x: number, z: number) => {
    let u = clamp((x - s.x) / step, 0, s.n - 1e-6), v = clamp((z - s.z) / step, 0, s.n - 1e-6), w = s.n + 1, h = s.heights;
    if (u >= f.i && v >= f.j && u < f.i + f.n && v < f.j + f.n) { u = (u - f.i) * f.k; v = (v - f.j) * f.k; w = f.n * f.k + 1; h = f.heights; }
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * w + i;
    return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + w] * (1 - a) + h[o + w + 1] * a) * b;
  };
  // Rows that run east and rows that run south, farther apart the farther out they are.
  for (const turn of [0, 1]) for (const side of [-1, 1]) for (let r = 60; r < reach; r += 130 + r * 0.022) {
    let last = false;
    const piece = 150 + r * 0.012, n = Math.ceil((reach * 2) / piece);
    for (let i = 0; i <= n; i++) {
      const a = -reach + i * piece, b = side * r + Math.sin(a * 0.004 + r) * 45, x = turn ? b : a, z = turn ? a : b;
      const h = x > s.x && z > s.z && x < s.x + s.size && z < s.z + s.size && Math.hypot(x, z) < reach ? top(x, z) : 0;
      if (h <= 0.8) { last = false; continue; }
      const y = h - (x * x + z * z) / (2 * 7.4e6) - 6, k = pos.length / 3;
      for (const t of [-3, 44]) { pos.push(x, y + t, z); uv.push((x - s.x) / s.size, (z - s.z) / s.size); along.push(a, t, r * side + turn * 7000); }
      if (last) idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
      last = true;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('along', new THREE.Float32BufferAttribute(along, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
  const m = new THREE.MeshLambertMaterial({ map: paint, side: THREE.DoubleSide });
  m.defines = { SHEET: '' };
  m.onBeforeCompile = (q) => {
    Object.assign(q.uniforms, { uHole: hole, uNight: world.night });
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 along; varying vec3 vAlong; varying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = along; vAt = position.xz;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAlong; varying vec2 vAt; uniform vec4 uHole; uniform float uNight;\n${NOISE}
      /** How high the trees reach here: one row of cones. wide: how much room each has. */
      float cones(float x, float wide, float seed) { float i = floor(x / wide), h = 0.; for (float k = -1.; k < 1.5; k++) { float r = h21(vec2(i + k, seed)), at = (i + k + .5 + (r - .5) * .7) * wide; h = max(h, (.5 + .5 * fract(r * 17.)) * (1. - pow(abs(x - at) / wide, .85) * .8)); } return h; }`)
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        if (vAt.x > uHole.x && vAt.y > uHole.y && vAt.x < uHole.z && vAt.y < uHole.w) discard;
        vec3 p = sampledDiffuseColor.rgb; if (p.b - p.r > .02) discard;
        float green = smoothstep(.0, .05, p.g - p.r), stand = vnoise(vec2(vAlong.x * .006, vAlong.z)) * .55 + vnoise(vec2(vAlong.x * .021, vAlong.z + 3.)) * .45, px = fwidth(vAlong.x);
        float full = mix(20., 36., green) * (.45 + .75 * stand) * smoothstep(-.09, .09, stand - mix(.42, .16, green)), row = mix(cones(vAlong.x, 9., vAlong.z), cones(vAlong.x + 4., 14., vAlong.z + 5.), .4), tree = full * mix(row, .62, smoothstep(4., 14., px));
        vec2 lot = vec2(floor(vAlong.x / 24.), vAlong.z); float r = h21(lot), mid_ = abs(fract(vAlong.x / 24.) - .5) * 24., house = step(r, mix(.4, .07, green)) * (4.5 + 5. * fract(r * 31.) - max(0., mid_ - 3.) * .7) * step(mid_, 6.5) * (1. - smoothstep(10., 22., px));
        bool isHouse = vAlong.y < house && fract(r * 53.) > vAlong.y / max(tree, 1.) * .8; if (vAlong.y > max(tree, house)) discard;
        diffuseColor.rgb = isHouse ? mix(vec3(.42, .4, .37), vec3(.2, .13, .1), step(.7, fract(r * 91.))) * (vAlong.y > house * .62 ? .45 : 1.) : mix(vec3(.022, .038, .024), vec3(.05, .062, .028), fract(stand * 7.) * .6) * (.55 + .6 * vAlong.y / 36.);
        // From afar one sees as much of the ground between the trees as of the trees.
        if (!isHouse) diffuseColor.rgb = mix(diffuseColor.rgb, p * .5, .15 + .45 * smoothstep(3., 16., px));`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += (isHouse || (h21(lot + 9.) > .93 && vAlong.y < 7.)) && mid_ < 2.5 && vAlong.y > 1.5 && vAlong.y < 4.5 ? vec3(1., .62, .3) * uNight * 1.4 : vec3(0.);');
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}
