import * as THREE from 'three';
import { hash } from '../shared/geo';
import type { World } from '../world';
import { world as shared } from './materials';
import { dye, rod } from './models';
import { Many } from './props';

const W = 1024, H = 512, ROW = 64, COL = 512, SLOTS = (W / COL) * (H / ROW), FACES = 2;
interface Item { id: string; text: string; street: boolean; x: number; y: number; z: number; w: number; h: number; faces: { x: number; z: number; yaw: number }[]; seed: number; d: number }

/** One picture with room for sixteen names. Small pictures are quick to send to the graphics card when a name changes. */
class Page {
  readonly mesh: THREE.InstancedMesh;
  readonly held: (string | null)[] = Array(SLOTS).fill(null);
  private g: CanvasRenderingContext2D; private map: THREE.CanvasTexture; private rect: THREE.InstancedBufferAttribute;
  constructor(private material: THREE.MeshStandardMaterial) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    this.g = c.getContext('2d')!;
    this.map = new THREE.CanvasTexture(c);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 8;
    material.map = material.emissiveMap = this.map;
    const q = new THREE.PlaneGeometry(1, 1);
    this.rect = new THREE.InstancedBufferAttribute(new Float32Array(SLOTS * FACES * 3), 3);
    q.setAttribute('rect', this.rect);
    material.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rect;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vEmissiveMapUv = vec2(rect.x + uv.x * rect.z, rect.y + uv.y * ${ROW / H});`);
    };
    this.mesh = new THREE.InstancedMesh(q, material, SLOTS * FACES);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.array.fill(0);
  }
  private static m = new THREE.Matrix4(); private static q = new THREE.Quaternion(); private static up = new THREE.Vector3(0, 1, 0);
  write(slot: number, it: Item) {
    this.held[slot] = it.id;
    const cx = Math.floor(slot / (H / ROW)) * COL, cy = (slot % (H / ROW)) * ROW, g = this.g, wide = Math.min(COL, (it.w / it.h) * ROW);
    const r = hash(Math.floor(it.seed * 1e6), 5), [back, ink] = it.street ? ['#0c5a3c', '#ffffff'] : BOARDS[Math.floor(r * BOARDS.length)];
    g.fillStyle = back; g.fillRect(cx, cy, COL, ROW);
    if (it.street) { g.strokeStyle = '#e9efe9'; g.lineWidth = 3; g.strokeRect(cx + 4, cy + 4, wide - 8, ROW - 8); }
    let size = it.street ? 40 : 42;
    const face = it.street ? '"Overpass Variable", Overpass, sans-serif' : FACE[Math.floor(it.seed * 91) % FACE.length];
    do { g.font = `${it.street ? 700 : 600} ${size}px ${face}`; size -= 2; } while (size > 12 && g.measureText(it.text).width > wide - 26);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(it.text, cx + wide / 2, cy + ROW / 2 + 3, wide - 16);
    this.map.needsUpdate = true;
    for (let f = 0; f < FACES; f++) {
      const i = slot * FACES + f, o = it.faces[f];
      if (o) { Page.q.setFromAxisAngle(Page.up, Math.PI - o.yaw); Page.m.compose(new THREE.Vector3(o.x, it.y, o.z), Page.q, new THREE.Vector3(it.w, it.h, 1)); } else Page.m.makeScale(0, 0, 0);
      this.mesh.setMatrixAt(i, Page.m);
      this.rect.setXYZ(i, cx / W, 1 - (cy + ROW) / H, wide / W);
    }
    this.rect.needsUpdate = true; this.mesh.instanceMatrix.needsUpdate = true;
  }
  free(slot: number) {
    this.held[slot] = null;
    for (let f = 0; f < FACES; f++) this.mesh.setMatrixAt(slot * FACES + f, Page.m.makeScale(0, 0, 0));
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  close() { this.map.dispose(); this.material.dispose(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
const BOARDS = [['#1f2a2c', '#f4ead2'], ['#f4eee0', '#22302b'], ['#7d2a22', '#fbf1dc'], ['#214a6b', '#ffffff'], ['#f2b21b', '#1c1a14'], ['#2c5b49', '#f6f1df'], ['#ffffff', '#b3261e'], ['#3a2b45', '#f3e6f6']];
const FACE = ['Georgia, serif', '"Overpass Variable", sans-serif', '"Trebuchet MS", sans-serif', 'Futura, "Century Gothic", sans-serif', '"Gill Sans", Optima, sans-serif'];

/** Names of the shops and streets around the rider. Only the nearest are drawn. */
export class Signs {
  readonly group = new THREE.Group();
  private pages: Page[] = []; private posts: Many; private where = new Map<string, [Page, number]>(); private wait = 0;
  constructor(private world: World, pages = 7) {
    for (let i = 0; i < pages; i++) { const p = new Page(new THREE.MeshStandardMaterial({ roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0 })); this.pages.push(p); this.group.add(p.mesh); }
    this.posts = new Many(dye(rod(0.04, 0.04, 3.35, 0, 0, 0, 7), 0x7f8784), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.5 }), 40, true);
    this.group.add(this.posts.mesh);
  }
  update(dt: number, x: number, z: number) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.45;
    const all: Item[] = [], posts: Item[] = [];
    for (const t of this.world.around(x, z, 100)) {
      for (const s of t.data.shops) { const d = Math.hypot(s.x - x, s.z - z); if (d < 85) all.push({ id: `${s.name}${s.x.toFixed(1)}${s.z.toFixed(1)}`, text: s.name, street: false, x: s.x, y: s.y, z: s.z, w: s.w, h: 0.66, faces: [{ x: s.x, z: s.z, yaw: Math.atan2(s.nx, -s.nz) }], seed: hash(Math.round(s.x * 10), Math.round(s.z * 10)), d }); }
      for (const c of t.data.corners) {
        const d = Math.hypot(c.px - x, c.pz - z);
        if (d > 95) continue;
        for (const [name, dx, dz, up] of [[c.a, c.ax, c.az, 3.2], [c.b, c.bx, c.bz, 2.85]] as [string, number, number, number][]) {
          const yaw = Math.atan2(-dz, -dx), w = Math.min(2.6, 0.6 + name.length * 0.105), nx = Math.sin(yaw) * 0.025, nz = -Math.cos(yaw) * 0.025;
          all.push({ id: `${name}${c.px.toFixed(1)}${c.pz.toFixed(1)}`, text: name, street: true, x: c.px, y: c.y + up, z: c.pz, w, h: 0.32, faces: [{ x: c.px + nx, z: c.pz + nz, yaw }, { x: c.px - nx, z: c.pz - nz, yaw: yaw + Math.PI }], seed: 0.5, d: d * 0.75 });
        }
        posts.push({ x: c.px, y: c.y, z: c.pz } as Item);
      }
    }
    all.sort((a, b) => a.d - b.d);
    const want = new Map(all.slice(0, this.pages.length * SLOTS).map((i) => [i.id, i]));
    for (const [id, [p, s]] of this.where) if (!want.has(id)) { p.free(s); this.where.delete(id); }
    let fresh = 0;
    for (const [id, it] of want) {
      if (this.where.has(id) || fresh > 24) continue;
      const p = this.pages.find((q) => q.held.includes(null))!, s = p.held.indexOf(null);
      p.write(s, it); this.where.set(id, [p, s]); fresh++;
    }
    this.posts.n = 0;
    for (const p of posts) if (!this.posts.full) this.posts.add(p.x, p.y, p.z, 0);
    this.posts.done();
    for (const p of this.pages) (p.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = shared.night.value * 0.75;
  }
  close() { this.group.removeFromParent(); for (const p of this.pages) p.close(); this.posts.mesh.geometry.dispose(); this.posts.mesh.dispose(); }
}
