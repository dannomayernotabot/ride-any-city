import * as THREE from 'three';
import { back } from './film/marks';
import type { Street } from '../shared/street';
import { bar, box, dye, join, rod } from './models';

// Poles in the street and the wires between them.

const TOP = 9.75, LOW = 6.9;

/** A pole. The arms with the wires stand across the street, which runs along z. */
export function pole({ poles: { wood } }: Street, heavy: boolean): THREE.BufferGeometry {
  const c = wood ? 0x5b4a3b : 0x9a9993, iron = 0x6d7274, white = 0xd6d6d0, can = wood ? 0x8e9696 : 0xa9adab, parts = [dye(rod(0.165, 0.105, wood ? 10.4 : 11, 0, 0, 0, 10), c)];
  const arm = (y: number, half: number) => {
    parts.push(dye(box(half * 2, 0.11, 0.09, 0, y, 0.13), wood ? 0x6b5a49 : iron));
    for (const s of [-1, 1]) parts.push(dye(bar([0, y - 0.45, 0.13], [s * half * 0.6, y, 0.13], 0.014, 0.014, 5), iron));
    for (const x of [-half + 0.08, 0.16, half - 0.08]) parts.push(dye(rod(0.045, 0.03, 0.17, x, y + 0.05, 0.13, 7), white));
  };
  arm(TOP - 0.2, 0.9);
  if (!wood) { arm(TOP - 1.1, 0.7); parts.push(dye(box(0.05, 0.5, 0.05, 0.16, 10.95, 0), iron)); }
  parts.push(dye(rod(0.13, 0.13, 0.1, 0, LOW - 0.05, 0, 9), iron), dye(box(0.16, 0.26, 0.12, 0.17, LOW - 0.45, 0), 0x25282a));
  if (heavy) {
    const at = wood ? [[0.32, 8.15]] : [[0.36, 7.75], [-0.36, 7.75]];
    for (const [x, y] of at) parts.push(dye(rod(0.23, 0.23, 0.85, x, y, 0, 12), can), dye(rod(0.245, 0.2, 0.06, x, y + 0.85, 0, 12), can), dye(rod(0.035, 0.03, 0.2, x, y + 0.9, 0, 6), white), dye(box(0.3, 0.05, 0.1, x / 2, y + 0.2, 0), iron));
    parts.push(dye(bar([0.3, 9, 0], [0.8, TOP - 0.2, 0.1], 0.012, 0.012, 5), 0x1a1b1c));
  }
  // The yellow and black sleeve that keeps cars off, and a sign for whoever has to find this pole.
  if (!wood) { for (let i = 0; i < 6; i++) parts.push(dye(rod(0.176, 0.173, 0.2, 0, 0.35 + i * 0.2, 0, 10), i % 2 ? 0x17181a : 0xd9a516)); parts.push(dye(box(0.16, 0.3, 0.02, 0, 2.1, -0.16), 0xdfe3e4)); }
  else parts.push(dye(box(0.09, 0.14, 0.02, 0, 1.8, -0.155), 0xb9bdbd));
  parts.push(dye(bar([0.13, 0.2, 0.06], [0.1, LOW - 0.6, 0.05], 0.028, 0.028, 6), wood ? 0x33383a : 0x7b7f7f));
  return join(parts);
}

const SAG = 9;
/** All wires at once: each instance is the bundle between two poles, or a single wire: 1 to a house, 2 for trolley buses, trams and light rail, 3 a loose span, 4 a taut stay, 5 a clamp or switch. Farther off they are drawn as wide as one dot of the screen and so much fainter. */
export class Wires {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; n = 0;
  private size = { value: new THREE.Vector2() };
  constructor(readonly most = 900, single = false) {
    const at: number[] = [], idx: number[] = [], steps = single ? 3 : SAG;
    for (let k = 0; k < (single ? 1 : 6); k++) for (let i = 0; i <= steps; i++) { at.push(i / steps, -1, k, i / steps, 1, k); if (i) { const o = at.length / 3 - 4; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
    this.g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); this.g.setIndex(idx);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
    for (const t of [this.a, this.b]) t.setUsage(THREE.DynamicDrawUsage);
    this.g.setAttribute('a', this.a); this.g.setAttribute('b', this.b); this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uSize: this.size, ...back }, vertexShader: /* glsl */ `
      attribute vec4 a; attribute vec3 b; uniform vec2 uSize; uniform mat4 uPast; varying float vInk; varying vec3 vNow, vThen;
      vec3 on_(float t, float k) {
        if (a.w > 3.5) return mix(a.xyz, b, t);
        vec3 d = b - a.xyz, side = normalize(vec3(-d.z, 0., d.x)); float l = length(d);
        if (a.w > .5) return mix(a.xyz, b, t) - vec3(0., (a.w < 1.5 ? .018 : a.w < 2.5 ? .0006 : .075) * l * 4. * t * (1. - t), 0.);
        float x = k < .5 ? -.82 : k < 1.5 ? .16 : k < 2.5 ? .82 : k < 3.5 ? -.12 : k < 4.5 ? .1 : 0., y = k < 2.5 ? ${TOP}. : k < 4.5 ? ${LOW}. : ${LOW}. - .5, sag = (k < 2.5 ? .011 : .015 + .004 * (k - 3.)) * l;
        return mix(a.xyz, b, t) + side * x + vec3(0., y - sag * 4. * t * (1. - t), 0.);
      }
      void main() {
        float k = position.z, t = position.x; vec4 p = viewMatrix * vec4(on_(t, k), 1.), q = viewMatrix * vec4(on_(t + .02, k), 1.);
        float thick = a.w > 4.5 ? .085 : a.w > 3.5 ? .016 : k > 2.5 ? .024 : a.w > 1.5 && a.w < 2.5 ? .018 : .013, dot_ = 2. / (projectionMatrix[1][1] * uSize.y) * max(-p.z, .3), wide = max(thick, dot_ * 1.15);
        vInk = min(1., thick / wide) * step(k, a.w > .5 ? .5 : 5.5) * (1. - smoothstep(170., 260., -p.z));
        vec2 way = normalize(q.xy / -q.z - p.xy / -p.z + 1e-6); p.xy += vec2(-way.y, way.x) * position.y * wide * .5;
        vNow = vec3(projectionMatrix[0][0] * p.x, projectionMatrix[1][1] * p.y, -p.z); vThen = (uPast * p).xyw;
        gl_Position = vInk > 0. ? projectionMatrix * p : vec4(2., 2., 2., 1.);
      }`.replace(/(\d+\.\d+)\./g, '$1'),
      // They leave no depth, so that they have to say themselves where they were on the screen.
      fragmentShader: 'layout(location = 1) out highp vec4 gMark; varying float vInk; varying vec3 vNow, vThen; void main() { gl_FragColor = vec4(.012, .013, .015, vInk); gMark = vec4((vNow.xy / vNow.z - vThen.xy / vThen.z) * .5, 3., step(.02, vInk)); }',
    }));
    this.mesh.frustumCulled = false;
    this.mesh.onBeforeRender = (r) => { const t = r.getRenderTarget(); if (t) this.size.value.set(t.width, t.height); else r.getDrawingBufferSize(this.size.value); };
  }
  add(w: Float32Array, i: number) { if (this.n >= this.most) return; this.a.setXYZW(this.n, w[i], w[i + 1], w[i + 2], w[i + 6]); this.b.setXYZ(this.n++, w[i + 3], w[i + 4], w[i + 5]); }
  done() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const t of [this.a, this.b]) t.needsUpdate = true; }
  close() { this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
