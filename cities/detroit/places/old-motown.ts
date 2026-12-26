import * as THREE from 'three';
import { box, dye } from '../../../src/scene/models';
import { group } from '../../../src/landmarks/famous';
import type { Landmark } from '../../../src/landmarks/index';
import { solid } from '../../../src/landmarks/seattle';

type Parts = THREE.BufferGeometry[];

/** Glowing letters on nothing, w by h metres. They are read from the side that `turn` faces. */
function letters(text: string, w: number, h: number, colour: number, x: number, y: number, z: number, turn = 0) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.height = 128; c.width = Math.min(2048, Math.round((128 * w) / h));
  g.fillStyle = '#fff'; g.font = '700 92px Overpass, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, 70, c.width * 0.97);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: colour, transparent: true }));
  m.position.set(x, y, z); m.rotation.y = turn;
  return m;
}

/** Hitsville U.S.A.: a white house with a studio in the garage, and its neighbour. */
function hitsville() {
  const white = 0xf0eee6, blue = 0x2c62a8, slate = 0x55585c, dark = 0x2b3338, p: Parts = [], glass: Parts = [], front = -8;
  for (const [x, wall] of [[-6.6, white], [6.8, 0x9a5a44]] as const) {
    p.push(dye(box(10.4, 6.6, 15, x, 3.3, 0), wall), dye(box(10.9, 0.3, 15.5, x, 6.7, 0), white));
    const s = new THREE.Shape(); s.moveTo(-5.6, 0); s.lineTo(5.6, 0); s.lineTo(0, 4.1); s.closePath();
    p.push(dye(new THREE.ExtrudeGeometry(s, { depth: 15.8, bevelEnabled: false }).translate(x, 6.8, -7.9), slate));
    const g = new THREE.Shape(); g.moveTo(-5, 0); g.lineTo(5, 0); g.lineTo(0, 3.6); g.closePath();
    p.push(dye(new THREE.ExtrudeGeometry(g, { depth: 0.2, bevelEnabled: false }).translate(x, 6.8, front - 0.02), wall), dye(box(1.3, 2.2, 1.3, x + 2.6, 10.4, 3), 0x8a4a38));
    glass.push(dye(box(1.4, 1.1, 0.2, x, 8.6, front - 0.06), dark));
    for (const e of [-3, 3]) { glass.push(dye(box(1.7, 1.7, 0.2, x + e, 5.2, front + 0.45), dark)); p.push(dye(box(2, 0.16, 0.3, x + e, 4.25, front + 0.42), white)); }
  }
  // The large window with its blue frame, the door beside it, and three steps.
  p.push(dye(box(5.6, 2.9, 0.4, -8.4, 1.95, front + 0.4), blue), dye(box(1.7, 2.8, 0.4, -3.6, 1.7, front + 0.4), blue), dye(box(3, 0.5, 2, -3.6, 0.25, front - 0.6), 0xb9b4a8), dye(box(10.6, 0.25, 1.5, -6.6, 3.55, front), blue));
  glass.push(dye(box(5.1, 2.4, 0.3, -8.4, 1.95, front + 0.3), 0x3c4a54), dye(box(1.1, 2.2, 0.3, -3.6, 1.6, front + 0.3), 0x3a2c20), dye(box(3.4, 1.9, 0.3, 6.8, 1.9, front + 0.35), dark), dye(box(1.1, 2.2, 0.3, 9.6, 1.3, front + 0.35), 0x3a2c20));
  return group(solid(p, 0.8, 0), solid(glass, 0.2, 0.3), letters('Hitsville U.S.A.', 9.4, 1.45, 0x1f58a6, -6.6, 6.95, front - 0.3, Math.PI));
}

export default [
  { name: 'Hitsville U.S.A.', lat: 42.364091, lon: -83.088407, clear: 12, look: 334, build: hitsville },
] satisfies Landmark[];
