import * as THREE from 'three';
import latin from '@fontsource-variable/overpass/files/overpass-latin-wght-normal.woff2?url';
import extra from '@fontsource-variable/overpass/files/overpass-latin-ext-wght-normal.woff2?url';
import cyrillic from '@fontsource-variable/overpass/files/overpass-cyrillic-wght-normal.woff2?url';
import type { StreetSign } from '../shared/types';
import { draw, fontsFor, type Font, type Sign } from '../signs';
import { Layers } from './layers';
import { patch } from './materials';
import { small } from './pack';
import { frost } from './snow';

// URLs only. Give the game's variable font the names and weight the painter expects.
const files = import.meta.glob<string>('../signs/fonts/*.woff2', { eager: true, query: '?url', import: 'default' });
const overpass: Record<string, string> = {
  'overpass-latin-600-normal.woff2': latin, 'overpass-latin-ext-600-normal.woff2': extra, 'overpass-cyrillic-600-normal.woff2': cyrillic,
};
const loaded = new Map<string, Promise<FontFace>>();
function load({ file, family, weight }: Font) {
  let pending = loaded.get(file);
  if (!pending) {
    const url = overpass[file] ?? files['../signs/fonts/' + file];
    if (!url) throw Error(`No street sign font: ${file}`);
    pending = new FontFace(family, `url("${url}")`, { weight: String(weight) }).load().then(face => {
      document.fonts.add(face); return face;
    });
    loaded.set(file, pending);
  }
  return pending;
}

export interface Placed { x: number; y: number; z: number; nx: number; nz: number; metal: StreetSign; d: number; wall?: boolean }
interface Picture { metal: StreetSign; ready: boolean }
const W = 384, H = 96, MOST = 320;
const VERTEX: [string, string] = [
  'attribute vec2 sheets; varying vec4 vPlate;',
  'vPlate = vec4(.5 + (normal.z < 0. ? -position.x : position.x), .5 - position.y, normal.z < 0. ? sheets.y : sheets.x, abs(normal.z));',
];
const MAP = 'uniform sampler2DArray uPlates; varying vec4 vPlate;';
const CUT = /* glsl */ `
  vec4 enamel = texture(uPlates, vPlate.xyz);
  if (vPlate.z < -.5 || enamel.a < .45) discard;
`;
const FACE = CUT + /* glsl */ `
  float sRough = .5, sMetal = .45 * (1. - vPlate.w);
  diffuseColor.rgb = mix(vec3(.32), enamel.rgb, vPlate.w);
  vec3 sGlow = diffuseColor.rgb * uNight * .1 * vPlate.w;
`;

/** Turn the metal round, not the lettering. Symmetric faces share a layer. */
export function faces({ style, sign }: StreetSign): [Sign, Sign] {
  const sided = style === 'los-angeles' || style === 'korea' || style === 'tokyo' || style === 'hong-kong';
  const front = { ...sign, outer: sided ? sign.outer ?? 'right' : undefined };
  if (!sided && !front.arrow) return [front, front];
  const back = { ...front };
  if (front.outer) back.outer = front.outer === 'left' ? 'right' : 'left';
  if (front.arrow) back.arrow = front.arrow === 'left' ? 'right' : 'left';
  return [front, back];
}

export class Plates extends Layers {
  readonly mesh: THREE.InstancedMesh;
  private sheets = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2);
  private all: { at: Placed; front: string; back: string }[] = [];
  private todo = new Map<string, Picture>();
  constructor(snow: boolean) {
    // RGBA8, 384x96 down to 1x1: 196,600 bytes per layer, 23,592,000 or 7,864,000 bytes with all mipmaps.
    super(W, H, small() ? 40 : 120, true);
    const g = new THREE.BoxGeometry(), uPlates = { value: this.map };
    g.setAttribute('sheets', this.sheets);
    const m = patch(new THREE.MeshStandardMaterial({ envMapIntensity: 0.6 }), 'plates', VERTEX, [MAP, FACE, ''], undefined, { uPlates });
    if (snow) frost(m);
    m.shadowSide = THREE.FrontSide;
    const shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    shadow.customProgramCacheKey = () => 'plates-shadow';
    shadow.onBeforeCompile = s => {
      s.uniforms.uPlates = uPlates;
      s.vertexShader = VERTEX[0] + '\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX[1]}`);
      s.fragmentShader = MAP + '\n' + s.fragmentShader.replace('#include <alphatest_fragment>', CUT);
    };
    this.mesh = new THREE.InstancedMesh(g, m, MOST);
    this.mesh.customDepthMaterial = shadow;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = this.mesh.visible = false;
  }
  look(near: Placed[]) {
    this.next(); this.all = [];
    const seen = new Set<string>(), todo = new Map<string, Picture>();
    const need = (key: string, metal: StreetSign, sign: Sign) => {
      if (seen.has(key)) return;
      seen.add(key);
      if (this.find(key) < 0) {
        const old = this.todo.get(key), job = old ?? { metal: { ...metal, sign }, ready: false };
        todo.set(key, job);
        if (!old) this.prepare(job);
      }
    };
    for (const at of near.sort((a, b) => a.d - b.d)) {
      if (this.all.length === MOST) break;
      const [a, b] = faces(at.metal), front = JSON.stringify([at.metal.style, a]);
      const back = at.wall ? '' : a === b ? front : JSON.stringify([at.metal.style, b]);
      // Reserve both faces together, or a last half-filled pair can never be shown.
      if (seen.size + Number(!seen.has(front)) + Number(!!back && back !== front && !seen.has(back)) > this.most) continue;
      need(front, at.metal, a);
      if (back && back !== front) need(back, at.metal, b);
      this.all.push({ at, front, back });
    }
    this.todo = todo;
    this.fill();
  }
  private async prepare(job: Picture) {
    const { style, sign } = job.metal;
    try {
      await Promise.all(fontsFor(style, sign).map(load));
      job.ready = true;
    } catch (e) { console.warn('street sign font', e); }
  }
  update() {
    let n = 3;
    for (const [key, job] of this.todo) {
      if (!job.ready) continue;
      const { style, sign, w, h } = job.metal;
      try {
        this.write(key, () => {
          const g = this.g, width = H * w / h;
          g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
          g.scale(W / width, 1);
          draw(g, style, sign, { width, height: H });
        });
        this.todo.delete(key);
      } catch (e) { job.ready = false; console.warn('street sign', e); }
      if (!--n) break;
    }
    if (this.send()) this.fill();
  }
  private fill() {
    const m = this.mesh.instanceMatrix.array;
    let n = 0;
    for (const { at, front, back } of this.all) {
      const a = this.layer(front), b = this.layer(back);
      if (a < 0 || (back && b < 0)) continue;
      const { x, y, z, nx, nz, metal: { w, h } } = at;
      m.set([nz * w, 0, -nx * w, 0, 0, h, 0, 0, nx * 0.018, 0, nz * 0.018, 0, x, y, z, 1], n * 16);
      this.sheets.setXY(n++, a, b);
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = this.sheets.needsUpdate = true;
  }
  close() {
    this.map.dispose(); this.mesh.geometry.dispose(); this.mesh.customDepthMaterial!.dispose();
    (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose();
  }
}
