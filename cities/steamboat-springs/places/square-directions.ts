import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, flood, group, made, prism, rect, type Parts } from '../../../src/landmarks/kit';
import { small } from '../../../src/scene/pack';

const rad = Math.PI / 180;
// In promenade metres, east and south. Up on a panel means straight past it.
const lifts = [
  { name: 'Wild Blue', kind: 'GONDOLA', x: 58.2, z: -65.4 },
  { name: 'Christie Peak Express', kind: 'CHAIRLIFT', x: 63.2, z: -30.7 },
  { name: 'Steamboat', kind: 'GONDOLA', x: 44.9, z: 83.2 },
];

function panel(x: number, z: number, heading: number) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  const scale = small() ? 0.5 : 1;
  c.width = 1024 * scale; c.height = 600 * scale; g.scale(scale, scale);
  g.fillStyle = '#123747'; g.fillRect(0, 0, 1024, 600);
  for (const [i, lift] of lifts.entries()) {
    const y = i * 200;
    if (i) { g.fillStyle = '#66828a'; g.fillRect(22, y - 2, 980, 4); }
    g.fillStyle = '#fff9ea'; g.font = 'bold 100px "Helvetica Neue", Arial, sans-serif';
    g.fillText(lift.name, 200, y + 101, 790);
    g.fillStyle = '#bae0e6'; g.font = 'bold 57px "Helvetica Neue", Arial, sans-serif';
    g.letterSpacing = '5px'; g.fillText(lift.kind, 204, y + 170); g.letterSpacing = '0px';
    g.save(); g.translate(101, y + 100);
    g.rotate(Math.atan2(lift.x - x, z - lift.z) - heading * rad);
    g.fillStyle = '#ffbd48'; g.beginPath();
    g.moveTo(0, -76); g.lineTo(65, -11); g.lineTo(44, 10); g.lineTo(15, -19);
    g.lineTo(15, 66); g.lineTo(-15, 66); g.lineTo(-15, -19); g.lineTo(-44, 10); g.lineTo(-65, -11);
    g.closePath(); g.fill(); g.restore();
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.08, 1.22), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xfff6e7, roughness: 0.6 }));
  face.userData.ownMap = true;
  face.position.set(0, 1.47, 0.145);
  return face;
}

function board(x: number, z: number, heading: number) {
  const wood: Parts = [], metal: Parts = [], iron = 0x23363e, zinc = 0xa4afb0;
  for (const u of [-0.89, 0.89]) {
    wood.push(dye(box(0.16, 2.18, 0.16, u, 1.04, 0), 0x9d582d));
    metal.push(dye(box(0.19, 0.65, 0.19, u, 0.125, 0), iron), dye(box(0.2, 0.04, 0.2, u, 0.45, 0), zinc));
    for (const y of [0.33, 0.68]) metal.push(dye(bar([u, y, -0.11], [u, y, 0.11], 0.025, 0.025, 6), zinc));
  }
  // A cedar sill and a folded cap over the backlit panel.
  wood.push(dye(box(2.23, 0.1, 0.25, 0, 0.77, 0.04), 0xb27040));
  metal.push(dye(box(2.15, 1.3, 0.05, 0, 1.47, 0.106), iron),
    dye(box(2.12, 1.26, 0.012, 0, 1.47, 0.13), zinc),
    dye(box(2.27, 0.04, 0.4, 0, 2.13, 0.06), iron),
    prism(rect(2.27, 0.4, 0, 0.06), 2.15, 2.21, iron, rect(2.2, 0.12, 0, 0.06)));
  for (const u of [-1, 1]) for (const y of [0.9, 2.04]) metal.push(dye(bar([u, y, 0.13], [u, y, 0.157], 0.014, 0.014, 6), zinc));
  for (const y of [0.94, 1.99]) metal.push(dye(box(2.07, 0.08, 0.05, 0, y, -0.1), iron));
  const face = panel(x, z, heading), o = group(made(wood, 'wood'), made(metal, 'paint'), face);
  o.userData.face = face.material;
  o.rotation.y = -heading * rad; o.position.set(x, 0, z);
  return o;
}

export default [{
  name: 'Square lift directions', lat: 40.45782, lon: -106.80389,
  build: () => group(board(12.8, -34.28, 75), board(-11.2, 34.2, 72)),
  fit(o, land) {
    for (const b of o.children) {
      const p = b.position, y = land(o.position.x + p.x, o.position.z + p.z);
      b.visible = y !== null;
      if (y !== null) p.y = y - o.position.y - 0.1;
    }
  },
  move(o, _time, night) {
    if (o.userData.night === night) return;
    o.userData.night = night;
    flood(o, night, 0xffd79c, 0.18);
    for (const b of o.children) b.userData.face.emissiveIntensity = 0.55 - night * 0.17;
  },
}] satisfies Landmark[];
