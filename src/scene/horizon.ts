import * as THREE from 'three';
import type { Region } from '../shared/region';
import { clamp, smooth } from '../shared/geo';
import type { HorizonData } from '../shared/types';
import { LIT } from './light';
import { NOISE, world } from './materials';
import type { Ranges } from './ranges';
import { shores } from './shores';
import { water, WATER } from './water';

/** The land you see but cannot reach. It sinks with the curve of the earth, so far mountains stand as high as they really look. */
export class Horizon {
  readonly group = new THREE.Group();
  // From a summit the valley floor can lie beyond all the street tiles.
  readonly valley = Infinity;
  private hole = { value: new THREE.Vector4(0, 0, 0, 0) };
  private curtain: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>; private was = '';

  private far: THREE.Object3D; private ranges: Ranges | null = null; private gone = false;
  /** 1 where trees stand on the far shores, so that the ground between them lies in their shade. */ private woods = { value: 0 };

  constructor(private d: HorizonData, region: Region, ranges: Promise<Ranges | null>, private forest?: { map: THREE.Texture; area: THREE.Vector4 }) {
    if (region.alpine) for (const y of d.mid.near.heights) if (y > 0 && y < this.valley) this.valley = y;
    const drop = (x: number, z: number) => (x * x + z * z) / (2 * 7.4e6);
    const make = (s: HorizonData['far'] & Partial<HorizonData['mid']>, colour: ((h: number, slope: number) => number[]) | null, low: number, hole: { value: THREE.Vector4 }, map?: THREE.Texture) => {
      const n = s.n, w = n + 1, step = s.size / n, f = s.near, fine = f ? f.n * f.k : 0, all = w * w + (f ? (fine + 1) ** 2 : 0), pos = new Float32Array(all * 3), uv = new Float32Array(all * 2), col = new Float32Array(colour ? all * 3 : 0), idx = new Uint32Array((n * n + (f ? fine * fine - f.n * f.n : 0)) * 6);
      for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++, k++) {
        const x = s.x + i * step, z = s.z + j * step, h = s.heights[k];
        pos.set([x, h - drop(x, z) - low, z], k * 3);
        uv.set([i / n, j / n], k * 2);
        if (colour) {
          const a = s.heights[k - (i ? 1 : 0)], b = s.heights[k + (i < n ? 1 : 0)], c = s.heights[k - (j ? w : 0)], e = s.heights[k + (j < n ? w : 0)];
          col.set(colour(h, Math.hypot(b - a, e - c) / (2 * step)), k * 3);
        }
      }
      let k = 0;
      const square = (o: number, w: number) => { idx.set([o, o + w, o + 1, o + 1, o + w, o + w + 1], k); k += 6; };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (!f || i < f.i || j < f.j || i >= f.i + f.n || j >= f.j + f.n) square(j * w + i, w);
      if (f) for (let j = 0, q = 0; j <= fine; j++) for (let i = 0; i <= fine; i++, q++) {
        const u = f.i + i / f.k, v = f.j + j / f.k, x = s.x + u * step, z = s.z + v * step;
        pos.set([x, f.heights[q] - drop(x, z) - low, z], (w * w + q) * 3); uv.set([u / n, v / n], (w * w + q) * 2);
        if (i < fine && j < fine) square(w * w + q, fine + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      if (colour) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({ vertexColors: !!colour, map: map ?? null, envMapIntensity: 0 });
      if (region.snow) m.defines = { ...m.defines, WINTER: 1 };
      if (map && forest) m.defines = { ...m.defines, SKI: 1 };
      m.onBeforeCompile = (q) => {
        if (map && forest) {
          q.uniforms.uForest = { value: forest.map };
          q.uniforms.uArea = { value: forest.area };
        }
        Object.assign(q.uniforms, water, { uHole: hole, uTime: world.time, uWoods: this.woods });
        q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz;');
        q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt; uniform vec4 uHole;')
          .replace('#include <map_fragment>', `#include <map_fragment>
            if (vAt.x > uHole.x && vAt.y > uHole.y && vAt.x < uHole.z && vAt.y < uHole.w) discard;
            #ifdef SKI
              vec2 uv_ = (vAt - uArea.xy) / uArea.zw;
              float edge_ = 1. - smoothstep(.435,.5,max(abs(uv_.x),abs(uv_.y)));
              float woods_ = texture2D(uForest,uv_ + .5).r;
              diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.17,.225,.092),vec3(.047,.087,.035),woods_),edge_);
            #endif
            #ifdef WINTER
              float grove = 0.;
              #ifdef USE_MAP
                grove = 1. - smoothstep(.073,.165,sampledDiffuseColor.g);
              #endif
              #ifdef SKI
                grove = mix(grove, woods_, edge_);
              #endif
              vec3 cold = mix(vec3(.68,.77,.9),vec3(.075,.125,.145),grove);
              diffuseColor.rgb = cold * (.68 + .45 * vnoise(vAt * .004) + .19 * vnoise(vAt * .028));
            #endif
            // Too steep for soil: rock in layers, darker where the rain runs down.
            float crag = (1. - smoothstep(.7, .84, abs(normalize(vNormal * mat3(viewMatrix)).y) + (vnoise(vAt * .004) - .5) * .1));
            if (crag > 0.) { float side_ = vnoise(vAt * .02), layer = vnoise(vec2(vAt.x * .001, vWhere.y * .035)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.19, .17, .145), vec3(.38, .335, .285), layer * .6 + .4 * side_), crag); }`)
          // Far water shines like the near water does: deep colour from above, sky at a low angle.
          // Land gets a grain of roofs and tree tops, so that it does not look bare from above.
          .replace('#include <opaque_fragment>', `#ifdef USE_MAP
            float wet = smoothstep(.02, .045, sampledDiffuseColor.b - sampledDiffuseColor.r), town = 1. - smoothstep(.0, .06, sampledDiffuseColor.g - sampledDiffuseColor.r);
            wet *= 1. - crag;
            vec2 px = fwidth(vAt); float fine = (1. - smoothstep(14., 60., max(px.x, px.y))) * (1. - crag), one = h21(floor(vAt / vec2(19., 23.))), tree = h21(floor(vAt / 13. + 7.));
            #ifdef WINTER
              outgoingLight *= 1. + fine * (vnoise(vAt * .108) - .5) * (.25 + .65 * grove);
            #else
            #ifdef SKI
              outgoingLight *= 1. + fine * (vnoise(vAt * .108) - .5) * .52;
            #else
            outgoingLight *= 1. + fine * (one - .5) * mix(.35, .9, town); outgoingLight = mix(outgoingLight, vec3(.05, .075, .035) * (fogColor.r + fogColor.g + fogColor.b) * .5, fine * step(.7, tree) * mix(.75, .55, town));
            outgoingLight *= 1. - uWoods * mix(.62, .36, town) * (.75 + .5 * vnoise(vAt * .006));
            #endif
            #endif
            if (wet > 0.) {
              vec3 l = vec3(0., 1., 0.), sun = vec3(0.), under = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse * uLxAll[${LIT.apart}].rgb) / max(diffuseColor.rgb, vec3(1e-3)) * sampledDiffuseColor.rgb * .55;
              #if NUM_DIR_LIGHTS > 0
                l = transformDirectionByInverseViewMatrix(directionalLights[0].direction, viewMatrix); sun = directionalLights[0].color;
              #endif
              outgoingLight = mix(outgoingLight, waterLight(vWhere, normalize(cameraPosition - vWhere), length(vViewPosition), wavesAt(vWhere.xz, 1.), under, l, sun), wet);
            }
          #endif
          #include <opaque_fragment>`)
          .replace('varying vec2 vAt;', `varying vec2 vAt; varying vec3 vWhere; uniform float uTime, uWoods;
          #ifdef SKI
            uniform sampler2D uForest;
            uniform vec4 uArea;
          #endif\n${NOISE}`).replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${WATER}`);
        q.vertexShader = q.vertexShader.replace('varying vec2 vAt;', 'varying vec2 vAt; varying vec3 vWhere;').replace('vAt = position.xz;', 'vAt = position.xz; vWhere = (modelMatrix * vec4(position, 1.)).xyz;');
      };
      // In blocks, so that only those in view are drawn.
      const B = 6, all_ = new THREE.Group(), box = new THREE.Box3(), v = new THREE.Vector3(), at = new Uint8Array(idx.length / 6), many = new Uint32Array(B * B), cell = (c: number, o: number) => clamp(Math.floor(((c - o) / s.size) * B), 0, B - 1);
      for (let q = 0; q < at.length; q++) { const a = idx[q * 6] * 3, b = idx[q * 6 + 5] * 3; many[(at[q] = cell((pos[a + 2] + pos[b + 2]) / 2, s.z) * B + cell((pos[a] + pos[b]) / 2, s.x))]++; }
      const parts = Array.from(many, (n) => new Uint32Array(n * 6));
      many.fill(0);
      for (let q = 0; q < at.length; q++) { const p = parts[at[q]], o = many[at[q]]++ * 6; for (let i = 0; i < 6; i++) p[o + i] = idx[q * 6 + i]; }
      for (const p of parts) if (p.length) {
        const o = new THREE.BufferGeometry();
        for (const k in g.attributes) o.setAttribute(k, g.attributes[k]);
        o.setIndex(new THREE.BufferAttribute(p, 1)); box.makeEmpty();
        for (let i = 0; i < p.length; i += 6) box.expandByPoint(v.fromArray(pos, p[i] * 3)).expandByPoint(v.fromArray(pos, p[i + 5] * 3));
        // The other two corners of a square may lie a little higher or lower.
        o.boundingSphere = box.expandByScalar(300).getBoundingSphere(new THREE.Sphere()); all_.add(new THREE.Mesh(o, m));
      }
      this.group.add(all_);
      return all_;
    };
    const paint = new THREE.Texture(d.mid.paint as unknown as HTMLImageElement);
    paint.colorSpace = THREE.SRGBColorSpace;
    paint.flipY = false;
    paint.anisotropy = 8;
    paint.needsUpdate = true;
    this.curtain = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ map: paint, side: THREE.DoubleSide }));
    this.curtain.frustumCulled = false;
    const e = d.mid.size * 0.012;
    make(d.mid, null, 6, this.hole, paint);
    const c = (hex: number) => new THREE.Color(hex), sea = c(region.sea[0]), low = c(region.dry > 0.5 ? 0x9c8a66 : 0x5d6b4c), wood = c(region.dry > 0.5 ? 0x8d7d5c : 0x3f5238), rock = c(0x6d675f), snow = c(0xf1f4f8);
    this.far = make(d.far, (h, slope) => {
      if (h <= 0) return sea.toArray();
      const line = region.snowline, q = low.clone().lerp(wood, smooth(80, 500, h)).lerp(rock, Math.max(smooth(line * 0.62, line * 0.9, h), smooth(0.45, 0.75, slope)) * 0.9);
      return q.lerp(snow, clamp(smooth(line * 0.82, line * 1.12, h) * (1.25 - slope * 0.7), 0, 1)).toArray();
    }, 40, { value: new THREE.Vector4(d.mid.x + e, d.mid.z + e, d.mid.x + d.mid.size - e, d.mid.z + d.mid.size - e) });
    void this.better(ranges, paint).catch((e) => console.warn('mountains', e));
  }
  /** Where somebody has worked out the mountains ahead, they take the place of the coarse ones, and the shores in front of them get their woods. */
  private async better(ranges: Promise<Ranges | null>, paint: THREE.Texture) {
    const r = await ranges;
    if (!r) return;
    if (this.gone) { r.close(); return; }
    this.ranges = r; this.far.visible = false; this.woods.value = 1; this.group.add(r.mesh, shores(this.d, paint, this.hole));
  }
  /** Leaves out the part where the real city stands, and hangs a strip of land around the opening. */
  cut(r: [number, number, number, number] | null) {
    if (r) this.hole.value.set(...r); else this.hole.value.set(0, 0, 0, 0);
    if (String(r) === this.was) return;
    this.was = String(r);
    this.curtain.geometry.dispose();
    this.curtain.removeFromParent();
    if (!r) return;
    const s = this.d.mid, f = s.near, step = s.size / s.n, pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
    // Along the edge, a point wherever it crosses a line of the grid, so that the strip meets the land exactly.
    const top = (x: number, z: number) => {
      let u = clamp((x - s.x) / step, 0, s.n - 1e-6), v = clamp((z - s.z) / step, 0, s.n - 1e-6), w = s.n + 1, h = s.heights;
      if (u >= f.i && v >= f.j && u < f.i + f.n && v < f.j + f.n) { u = (u - f.i) * f.k; v = (v - f.j) * f.k; w = f.n * f.k + 1; h = f.heights; }
      const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * w + i;
      return a + b <= 1 ? h[o] + a * (h[o + 1] - h[o]) + b * (h[o + w] - h[o]) : h[o + w + 1] + (1 - a) * (h[o + w] - h[o + w + 1]) + (1 - b) * (h[o + 1] - h[o + w + 1]);
    };
    for (const [ax, az, bx, bz] of [[r[0], r[1], r[2], r[1]], [r[2], r[1], r[2], r[3]], [r[2], r[3], r[0], r[3]], [r[0], r[3], r[0], r[1]]]) {
      const l = Math.hypot(bx - ax, bz - az), n = Math.ceil((l / step) * 4 * f.k), from = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n, y = top(x, z) - (x * x + z * z) / (2 * 7.4e6) - 6;
        for (const q of [y + 1, y - 700]) { pos.push(x, q, z); nor.push(0, 1, 0); uv.push((x - s.x) / s.size, (z - s.z) / s.size); }
        if (i) { const o = from + i * 2; idx.push(o - 2, o - 1, o, o, o - 1, o + 1); }
      }
    }
    const g = (this.curtain.geometry = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.group.add(this.curtain);
  }
  close() {
    this.gone = true;
    this.ranges?.close();
    this.forest?.map.dispose();
    this.group.removeFromParent();
    this.group.add(this.curtain);
    this.group.traverse((o) => { const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>; if (m.isMesh) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } });
  }
}
