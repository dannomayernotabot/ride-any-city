import * as THREE from 'three';
import { bar, box, dye, join, rod } from '../scene/models';
import type { Landmark } from './index';

const WHITE = 0xe9e7df;
export const solid = (parts: THREE.BufferGeometry[], rough = 0.6, metal = 0.05) => {
  const m = new THREE.Mesh(join(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, side: THREE.DoubleSide }));
  m.castShadow = m.receiveShadow = true;
  return m;
};

/** The wheel on Pier 57: 53 metres, 42 cabins. */
function wheel(): THREE.Object3D {
  const g = new THREE.Group(), turn = new THREE.Group(), R = 24.5, parts: THREE.BufferGeometry[] = [], cabins: THREE.BufferGeometry[] = [];
  for (const z of [-1.3, 1.3]) for (const r of [R, R - 2.4]) parts.push(dye(new THREE.TorusGeometry(r, 0.16, 6, 84).translate(0, 0, z), WHITE));
  for (let i = 0; i < 21; i++) {
    const a = (i / 21) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    for (const z of [-1.3, 1.3]) parts.push(dye(bar([0, 0, z * 1.5], [c * R, s * R, z], 0.09, 0.09, 5), WHITE));
  }
  for (let i = 0; i < 42; i++) { const a = (i / 42) * Math.PI * 2; parts.push(dye(bar([Math.cos(a) * R, Math.sin(a) * R, -1.3], [Math.cos(a) * R, Math.sin(a) * R, 1.3], 0.1, 0.1, 5), WHITE)); }
  cabins.push(dye(new THREE.CapsuleGeometry(0.85, 0.9, 4, 10).rotateX(Math.PI / 2).translate(0, -1.2, 0), 0x3c5866), dye(box(1.5, 0.25, 2.2, 0, -2, 0), WHITE));
  turn.add(solid(parts));
  const cabin = new THREE.InstancedMesh(join(cabins), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.3 }), 42);
  cabin.name = 'cabins';
  cabin.frustumCulled = false;
  turn.name = 'turn';
  turn.position.y = 28;
  const legs: THREE.BufferGeometry[] = [dye(new THREE.CylinderGeometry(0.9, 0.9, 7, 14).rotateX(Math.PI / 2).translate(0, 28, 0), WHITE)];
  for (const z of [-1, 1]) for (const x of [-1, 1]) legs.push(dye(bar([0, 28, z * 2.9], [x * 9, 0, z * 5.2], 0.45, 0.6, 8), WHITE));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.24, 6, 84), new THREE.MeshBasicMaterial({ color: 0x7fd0ff }));
  rim.name = 'rim';
  turn.add(rim);
  g.add(turn, cabin, solid(legs));
  return g;
}

/** The red neon sign and clock above the market. */
function market(): THREE.Object3D {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d')!;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.strokeStyle = g.fillStyle = '#ff2a1c';
  g.font = '800 168px "Overpass Variable", "Arial Narrow", sans-serif';
  g.fillText('PUBLIC MARKET', 512, 120, 1000);
  g.fillText('CENTER', 690, 330, 560);
  g.beginPath(); g.arc(200, 340, 140, 0, 7); g.fillStyle = '#f6f1df'; g.fill(); g.lineWidth = 16; g.stroke();
  g.strokeStyle = '#1b1b1b'; g.lineWidth = 13; g.lineCap = 'round';
  g.beginPath(); g.moveTo(200, 340); g.lineTo(200, 240); g.moveTo(200, 340); g.lineTo(262, 372); g.stroke();
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.moveTo(200 + Math.cos(a) * 112, 340 + Math.sin(a) * 112); g.lineTo(200 + Math.cos(a) * 124, 340 + Math.sin(a) * 124); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const o = new THREE.Group(), y = 11.6;
  for (const back of [0, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(15, 7.5), new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.35 }));
    m.position.set(0, y + 1.6, back ? 0.22 : -0.22);
    m.rotation.y = back ? 0 : Math.PI;
    o.add(m);
  }
  const f: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= 8; i++) f.push(dye(bar([-7.4 + i * 1.85, y - 2.6, 0], [-7.4 + i * 1.85, y + 5.4, 0], 0.05, 0.05, 5), 0x3b3f40));
  for (let i = 0; i <= 5; i++) f.push(dye(bar([-7.4, y - 2.4 + i * 1.5, 0], [7.4, y - 2.4 + i * 1.5, 0], 0.045, 0.045, 5), 0x3b3f40));
  // The long green roof it stands on.
  f.push(dye(box(16.5, 0.5, 9, 0, 7.2, 3.4), 0x2f5b49), dye(box(16.5, 1.1, 0.3, 0, 6.6, -1), 0x2f5b49));
  for (const x of [-7.6, -3.8, 3.8, 7.6]) f.push(dye(rod(0.2, 0.17, 7.2, x, 0, -0.6), 0x2f5b49), dye(rod(0.2, 0.17, 7.2, x, 0, 7), 0x2f5b49));
  o.add(solid(f));
  return o;
}

/** A white and green state ferry. It points to -z. */
function ferry(): THREE.Object3D {
  const hull = (w: number, l: number, h: number, y: number, c: number) => { const s = new THREE.Shape(); s.moveTo(-w, -l * 0.7); s.quadraticCurveTo(-w * 0.9, -l, 0, -l); s.quadraticCurveTo(w * 0.9, -l, w, -l * 0.7); s.lineTo(w, l * 0.7); s.quadraticCurveTo(w * 0.9, l, 0, l); s.quadraticCurveTo(-w * 0.9, l, -w, l * 0.7); return dye(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y + h, 0), c); };
  const parts = [hull(13, 70, 4, 0, 0x1f6b4c), hull(13.2, 70, 6.5, 4, 0xf2f1ec), hull(12, 58, 3.6, 10.5, 0xf2f1ec), hull(12.1, 57, 1.5, 11.6, 0x2b3a40), hull(9, 40, 3.2, 14.1, 0xf2f1ec), hull(9.1, 39, 1.3, 15.1, 0x2b3a40)];
  for (const s of [-1, 1]) { parts.push(dye(box(10, 3, 6, 0, 18.8, s * 34), 0xf2f1ec), dye(box(10.2, 1.2, 6.2, 0, 19.2, s * 34), 0x2b3a40)); for (let i = -9; i <= 9; i++) parts.push(dye(box(0.2, 2.3, 4.6, s * 13.2, 7.8, i * 6), 0x2b3a40)); }
  parts.push(dye(rod(2.4, 2.1, 8, 0, 17, 5, 14), 0x1f6b4c), dye(rod(2.45, 2.2, 1.6, 0, 22, 5, 14), 0xf2f1ec));
  const g = new THREE.Group();
  g.add(solid(parts));
  return g;
}

/** One of the orange cranes of the harbour. */
function crane(): THREE.Object3D {
  const c = 0xe2602a, p: THREE.BufferGeometry[] = [];
  for (const x of [-11, 11]) { for (const z of [-9, 9]) p.push(dye(box(1.6, 44, 1.6, x, 22, z), c)); p.push(dye(box(1.4, 1.6, 18, x, 14, 0), c), dye(box(1.4, 1.6, 18, x, 43, 0), c), dye(bar([x, 14, -9], [x, 43, 9], 0.5, 0.5, 5), c)); }
  for (const z of [-9, 9]) p.push(dye(box(22, 1.6, 1.4, 0, 43, z), c));
  p.push(dye(box(5, 3, 104, 0, 45, -24), c), dye(box(3, 26, 2, 0, 58, 6), c), dye(bar([0, 71, 6], [0, 46.5, -70], 0.35, 0.35, 5), c), dye(bar([0, 71, 6], [0, 46.5, 27], 0.35, 0.35, 5), c), dye(box(8, 5, 12, 0, 49, 18), 0xefece2));
  const g = new THREE.Group();
  g.add(solid(p));
  return g;
}

const m = new THREE.Matrix4();
export const SEATTLE: Landmark[] = [
  {
    name: 'Seattle Great Wheel', lat: 47.60612, lon: -122.34252, look: 330, build: wheel,
    move(o, t, night) {
      const turn = o.getObjectByName('turn')!, cabins = o.getObjectByName('cabins') as THREE.InstancedMesh, a = t * 0.035;
      turn.rotation.z = a;
      turn.getObjectByName('rim')!.visible = night > 0.2;
      for (let i = 0; i < 42; i++) { const q = a + (i / 42) * Math.PI * 2; cabins.setMatrixAt(i, m.makeTranslation(Math.cos(q) * 24.5, 28 + Math.sin(q) * 24.5, 0)); }
      cabins.instanceMatrix.needsUpdate = true;
    },
  },
  { name: 'Pike Place Market sign', lat: 47.60863, lon: -122.34065, look: 58, build: market },
  ...[0, 0.55].map((shift): Landmark => ({
    name: 'Ferry', lat: 47.6052, lon: -122.349, build() { const o = new THREE.Group(); o.add(ferry()); return o; },
    // Back and forth between the terminal and the island, a little faster than in life.
    move(o, t) { const f = ((t / 900 + shift) % 1) * 2, out = f < 1, k = out ? f : 2 - f, b = o.children[0]; b.position.set(-k * 5200, -o.position.y - 0.5, 260 + k * 300); b.rotation.y = out ? Math.PI / 2 + 0.06 : -Math.PI / 2 + 0.06; },
  })),
  ...[[47.5868, -122.3428], [47.5852, -122.3429], [47.5836, -122.343], [47.5815, -122.3621], [47.5798, -122.3621]].map(([lat, lon], i): Landmark => ({ name: 'Harbour crane', lat, lon, look: i < 3 ? 270 : 90, build: crane })),
];
