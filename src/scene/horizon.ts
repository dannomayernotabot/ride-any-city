import * as THREE from 'three';
import type { Region } from '../shared/region';
import { clamp, smooth } from '../shared/geo';
import type { HorizonData } from '../shared/types';
import { NOISE, WATER_COLOUR } from './materials';

/** The land you see but cannot reach. It sinks with the curve of the earth, so far mountains stand as high as they really look. */
export class Horizon {
  readonly group = new THREE.Group();
  private hole = { value: new THREE.Vector4(0, 0, 0, 0) };

  constructor(d: HorizonData, region: Region) {
    const drop = (x: number, z: number) => (x * x + z * z) / (2 * 7.4e6);
    const make = (s: HorizonData['far'], colour: ((h: number, slope: number) => number[]) | null, low: number, hole: { value: THREE.Vector4 }, map?: THREE.Texture) => {
      const n = s.n, w = n + 1, step = s.size / n, pos = new Float32Array(w * w * 3), uv = new Float32Array(w * w * 2), col = new Float32Array(w * w * 3), idx = new Uint32Array(n * n * 6);
      for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++, k++) {
        const x = s.x + i * step, z = s.z + j * step, h = s.heights[k];
        pos.set([x, h - drop(x, z) - low, z], k * 3);
        uv.set([i / n, j / n], k * 2);
        if (colour) {
          const a = s.heights[k - (i ? 1 : 0)], b = s.heights[k + (i < n ? 1 : 0)], c = s.heights[k - (j ? w : 0)], e = s.heights[k + (j < n ? w : 0)];
          col.set(colour(h, Math.hypot(b - a, e - c) / (2 * step)), k * 3);
        }
      }
      for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 6) { const o = j * w + i; idx.set([o, o + w, o + 1, o + 1, o + w, o + w + 1], k); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      if (colour) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeVertexNormals();
      const m = new THREE.MeshLambertMaterial({ vertexColors: !!colour, map: map ?? null });
      m.onBeforeCompile = (q) => {
        q.uniforms.uHole = hole;
        q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz;');
        q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt; uniform vec4 uHole;')
          .replace('#include <map_fragment>', '#include <map_fragment>\nif (vAt.x > uHole.x && vAt.y > uHole.y && vAt.x < uHole.z && vAt.y < uHole.w) discard;')
          // Far water shines like the near water does: deep colour from above, sky at a low angle.
          // Land gets a grain of roofs and tree tops, so that it does not look bare from above.
          .replace('#include <opaque_fragment>', `#ifdef USE_MAP
            float wet = smoothstep(.02, .045, sampledDiffuseColor.b - sampledDiffuseColor.r), town = 1. - smoothstep(.0, .06, sampledDiffuseColor.g - sampledDiffuseColor.r);
            vec2 px = fwidth(vAt); float fine = 1. - smoothstep(14., 60., max(px.x, px.y)), one = h21(floor(vAt / vec2(19., 23.))), tree = h21(floor(vAt / 13. + 7.));
            outgoingLight *= 1. + fine * (one - .5) * mix(.35, .9, town); outgoingLight = mix(outgoingLight, vec3(.05, .075, .035) * (fogColor.r + fogColor.g + fogColor.b) * .5, fine * step(.7, tree) * mix(.75, .55, town));
            outgoingLight = mix(outgoingLight, waterColour(normalize(cameraPosition - vWhere).y, fogColor), wet);
          #endif
          #include <opaque_fragment>`)
          .replace('varying vec2 vAt;', `varying vec2 vAt; varying vec3 vWhere;\n${NOISE}\n${WATER_COLOUR}`);
        q.vertexShader = q.vertexShader.replace('varying vec2 vAt;', 'varying vec2 vAt; varying vec3 vWhere;').replace('vAt = position.xz;', 'vAt = position.xz; vWhere = (modelMatrix * vec4(position, 1.)).xyz;');
      };
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      this.group.add(mesh);
    };
    const paint = new THREE.Texture(d.mid.paint as unknown as HTMLImageElement);
    paint.colorSpace = THREE.SRGBColorSpace;
    paint.flipY = false;
    paint.anisotropy = 8;
    paint.needsUpdate = true;
    const e = d.mid.size * 0.012;
    make(d.mid, null, 6, this.hole, paint);
    const c = (hex: number) => new THREE.Color(hex), sea = c(0x3d5e69), low = c(region.dry > 0.5 ? 0x9c8a66 : 0x5d6b4c), wood = c(region.dry > 0.5 ? 0x8d7d5c : 0x3f5238), rock = c(0x6d675f), snow = c(0xf1f4f8);
    make(d.far, (h, slope) => {
      if (h <= 0) return sea.toArray();
      const line = region.snowline, q = low.clone().lerp(wood, smooth(80, 500, h)).lerp(rock, smooth(line * 0.62, line * 0.9, h) * 0.9);
      return q.lerp(snow, clamp(smooth(line * 0.82, line * 1.12, h) * (1.25 - slope * 0.7), 0, 1)).toArray();
    }, 40, { value: new THREE.Vector4(d.mid.x + e, d.mid.z + e, d.mid.x + d.mid.size - e, d.mid.z + d.mid.size - e) });
  }
  /** Leaves out the part where the real city stands. */
  cut(r: [number, number, number, number] | null) { if (r) this.hole.value.set(...r); else this.hole.value.set(0, 0, 0, 0); }
  close() {
    this.group.removeFromParent();
    for (const m of this.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>[]) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); }
  }
}
