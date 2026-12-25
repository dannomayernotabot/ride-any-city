import * as THREE from 'three';
import { mix, smooth, toLocal, type Origin } from '../shared/geo';
import { LIT } from './light';
import { world } from './materials';
import { unpack, type Piece } from './pack';

interface Head { lat: number; lon: number; /** Seen from so many metres above the sea. */ eye: number; /** Points around and up. */ n: number; h: number; /** The lowest line of sight, and from one to the next, in degrees. */ low: number; step: number; from: number; to: number; /** How far away the ridges are, all around. */ hang: number[]; map: Piece }
/** Towns whose mountains have been worked out ahead by tools/ranges.mjs. closer: a mountain that everybody there knows, its bearing, and half its width in degrees. */
const TOWNS: { lat: number; lon: number; file: string; closer: [number, number][] }[] = [{ lat: 47.61, lon: -122.34, file: 'seattle/ranges.bin', closer: [[153, 9]] }];
/** A wide lens makes far things small, and this game looks through a very wide one. So mountains are drawn as large as a usual camera would show them. */
const TALL = 1.45, CLOSER = 1.85;

export async function rangesFor(o: Origin, limit: number): Promise<Ranges | null> {
  const t = TOWNS.find((t) => Math.hypot(...toLocal(o, t.lat, t.lon)) < 25000);
  if (!t) return null;
  const { head, view } = await unpack<Head>(import.meta.env.BASE_URL + t.file);
  return new Ranges(head, view(Uint8Array, head.map), o, t.closer, limit);
}

/**
 * The mountains around a town, on a sheet that hangs far out, where the ridges are. The sheet knows for each point which way the slope faces, how far away
 * it is and what covers it. So it costs only a few hundred triangles, and still the sun moves over every gully.
 */
export class Ranges {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private maps: THREE.DataTexture[];
  constructor(d: Head, packed: Uint8Array, o: Origin, closer: [number, number][], limit: number) {
    const { n, h } = d, all = n * h, face = new Uint8Array(all * 4), cover = new Uint8Array(all);
    for (let k = 0; k < 5; k++) for (let r = 0; r < h; r++) for (let x = 0, v = 0; x < n; x++) { const i = r * n + x; v = (v + packed[k * all + i]) & 255; if (k) face[i * 4 + k - 1] = v; else cover[i] = v; }
    // Above the ridge goes on what lies below it, so that its edge does not mix with nothing.
    for (let x = 0; x < n; x++) for (let r = 1; r < h; r++) { const i = r * n + x; if (cover[i] < 8) for (let c = 0; c < 4; c++) face[i * 4 + c] = face[(i - n) * 4 + c]; }
    // The panorama can be wider than the card allows. Keep the same bearings on both sheets.
    const width = Math.min(n, limit);
    if (width < n) for (let y = 0; y < h; y++) for (let x = 0; x < width; x++) {
      const from = y * n + Math.floor((x + 0.5) * n / width), to = y * width + x;
      cover[to] = cover[from]; face.copyWithin(to * 4, from * 4, from * 4 + 4);
    }
    const map = (a: Uint8Array<ArrayBuffer>, f: THREE.PixelFormat) => { const t = new THREE.DataTexture(a, width, h, f); t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
    this.maps = [map(face.subarray(0, width * h * 4), THREE.RGBAFormat), map(cover.subarray(0, width * h), THREE.RedFormat)];

    // Around such a mountain the sheet is stretched, and a little farther out, where only foothills are, drawn together again.
    const near = (a: number, c: number) => ((a - c + 540) % 360) - 180, S = d.hang.length, pos: number[] = [], uv: number[] = [], idx: number[] = [], [ox, oz] = toLocal(o, d.lat, d.lon);
    const bearing = (a: number) => { for (const [c, w] of closer) { const q = near(a, c), s = Math.sign(q), v = Math.abs(q); if (v < w * 3.2) return c + s * (v < w ? v * CLOSER : mix(w * CLOSER, w * 3.2, (v - w) / (w * 2.2))); } return a; };
    const tall = (a: number) => { let k = TALL; for (const [c, w] of closer) k = mix(CLOSER, k, smooth(w * 0.8, w * 2.6, Math.abs(near(a, c)))); return k; };
    for (let s = 0; s <= S; s++) {
      const a = (s / S) * 360, b = (bearing(a) * Math.PI) / 180, R = d.hang[s % S], k = tall(a);
      for (const v of [0, 1]) { pos.push(ox + Math.sin(b) * R, d.eye + Math.tan(((d.low + v * h * d.step) * k * Math.PI) / 180) * R, oz - Math.cos(b) * R); uv.push(s / S, v); }
      if (s) { const i = s * 2; idx.push(i - 2, i, i - 1, i - 1, i, i + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setIndex(idx);
    // Not called transparent, or it would be drawn after the land in front of it.
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthFunc: THREE.AlwaysDepth, roughness: 1, envMapIntensity: 0 });
    m.defines!.SHEET = '';
    m.onBeforeCompile = (q) => {
      Object.assign(q.uniforms, { uFace: { value: this.maps[0] }, uCover: { value: this.maps[1] }, uSun: world.sun, uNight: world.night });
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = uv;');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt; uniform sampler2D uFace, uCover; uniform vec3 uSun; uniform float uNight;')
        .replace('#include <map_fragment>', /* glsl */ `
          float solid = texture2D(uCover, vAt).r; if (solid < .01) discard; vec4 f = texture2D(uFace, vAt); diffuseColor.a = solid;
          float kind = f.b, far_ = ${d.from.toFixed(1)} * exp(f.a * ${Math.log(d.to / d.from).toFixed(5)}), up = ${d.eye.toFixed(1)} + far_ * tan((${d.low.toFixed(4)} + vAt.y * ${(h * d.step).toFixed(4)}) * .0174533) + far_ * far_ / 14.8e6;
          diffuseColor.rgb = kind < .5 ? mix(vec3(.018, .03, .022), vec3(.13, .12, .115), kind * 2.) : mix(vec3(.13, .12, .115), vec3(.8, .84, .9), smoothstep(.5, .85, kind));`)
        .replace('#include <normal_fragment_maps>', 'vec2 lie = (f.rg * 255. - 128.) / 127.; normal = normalize((viewMatrix * vec4(lie.x, sqrt(max(.02, 1. - dot(lie, lie))), lie.y, 0.)).xyz);')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= uLxAll[${LIT.apart}].rgb;`)
        // When the sun has set in town, the summits still see it.
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .47, .38) * 5. * uNight * (1. - uNight) * smoothstep(1100., 2600., up) * max(dot(normal, (viewMatrix * vec4(uSun, 0.)).xyz) + .15, 0.);')
        // The sheet hangs in one place, but every ridge on it says how far away it really is. So the camera puts the right air in front of it: less before a summit than before its foot.
        .replace('#include <fog_fragment>', /* glsl */ `#include <fog_fragment>
          float deep_ = far_ * vViewPosition.z / length(vViewPosition); gl_FragDepth = gl_DepthRange.near + gl_DepthRange.diff * clamp(.5 - .5 * projectionMatrix[2][2] + .5 * projectionMatrix[3][2] / deep_, 0., .99999);`);
    };
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -5;
  }
  close() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); for (const t of this.maps) t.dispose(); }
}
