import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, flood, group, lights, made, prism, rect, shine, type Parts } from '../../../src/landmarks/kit';

function board(name: string, stop: string) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 1024; c.height = 216;
  const ink = '#123946', cream = '#fff6df';
  g.fillStyle = ink; g.fillRect(0, 0, 1024, 216);
  g.fillStyle = '#ffbd50'; g.fillRect(0, 0, 216, 216);
  const line = (s: string, x: number, y: number, size: number, w: number) => {
    g.font = `bold ${size}px "Helvetica Neue", Arial, sans-serif`; g.fillText(s, x, y, w);
  };
  g.textAlign = 'center'; g.fillStyle = ink;
  line('STOP', 108, 55, 49, 166); line(stop, 108, 185, 152, 188);
  g.textAlign = 'left'; g.fillStyle = cream;
  line(name, 249, 114, 126, 746); line('TRANSIT CENTER', 252, 189, 60, 740);
  for (const x of [13, 1011]) for (const y of [13, 203]) {
    g.fillStyle = '#889391'; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(3.24, 0.68), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, roughness: 0.46 }));
  face.rotation.y = Math.PI; face.userData.ownMap = true;
  return face;
}

const iron = 0x273b3e, cedar = 0x975131, zinc = 0x798483;
function bench(wood: Parts, metal: Parts) {
  const slats = [0xc98750, 0xb86e3b, 0xcf8d55, 0xbf7c46, 0xb77440];
  slats.forEach((c, i) => {
    wood.push(dye(box(2.55, 0.055, 0.085, 0, 0.45, 0.09 + i * 0.1), c));
    if (i < 4) wood.push(dye(box(2.55, 0.095, 0.045).rotateX(0.16).translate(0, 0.615 + i * 0.11, 0.535 + i * 0.018), c));
  });
  for (const x of [-1.12, 0, 1.12]) {
    metal.push(dye(box(0.09, 0.42, 0.14, x, 0.2, 0.31), iron), dye(box(0.16, 0.045, 0.43, x, 0.022, 0.31), iron),
      dye(box(0.075, 0.08, 0.56, x, 0.39, 0.325), iron), dye(box(0.07, 0.6, 0.055).rotateX(0.16).translate(x, 0.66, 0.6), iron));
    if (x) metal.push(dye(bar([x, 0.46, 0.15], [x, 0.7, 0.2], 0.023), iron), dye(bar([x, 0.7, 0.19], [x, 0.7, 0.57], 0.025), iron));
  }
}

// A level pad with open space in front of the seat. The roof is hipped like the one behind Stockbridge.
function shelter(name: string, stop: string, paintEdge: boolean) {
  const face = board(name, stop), wood: Parts = [], metal: Parts = [], pad: Parts = [];
  bench(wood, metal);
  for (const x of [-1.75, 1.75]) {
    for (const z of [-0.66, 0.82]) {
      for (const y of [0.23, 2.53]) metal.push(dye(bar([x, y, z - 0.12], [x, y, z + 0.12], 0.031, 0.031, 6), zinc));
      wood.push(dye(box(0.17, 2.76, 0.17, x, 1.43, z), cedar));
      metal.push(dye(box(0.21, 0.32, 0.21, x, 0.16, z), iron), dye(box(0.26, 0.06, 0.26, x, 0.03, z), zinc),
        dye(box(0.2, 0.06, 0.2, x, 0.32, z), zinc), dye(box(0.19, 0.16, 0.19, x, 2.53, z), iron));
    }
    wood.push(dye(box(0.2, 0.21, 2.36, x, 2.71, 0), cedar));
    for (const s of [-1, 1]) wood.push(dye(box(0.13, 0.65, 0.13).rotateX(-s * Math.PI / 4).translate(x, 2.41, 0.08 + s * 0.5), cedar));
    for (const y of [0.26, 1.13, 2.15]) metal.push(dye(box(0.07, 0.06, 1.45, x, y, 0.08), iron));
  }
  for (const y of [0.25, 1.14, 2.15]) metal.push(dye(box(3.5, 0.07, 0.075, 0, y, 0.82), iron));
  for (const x of [-0.85, 0.85]) metal.push(dye(box(0.055, 2.41, 0.07, x, 1.42, 0.82), iron));
  // Oiled boards keep kicked snow off the lower panes.
  for (let i = 0; i < 4; i++) {
    const y = 0.36 + i * 0.137, c = i % 2 ? 0x89492a : 0x9b5d32;
    for (const x of [-1.75, 1.75]) wood.push(dye(box(0.085, 0.124, 1.4, x, y, 0.08), c));
    wood.push(dye(box(3.4, 0.124, 0.05, 0, y, 0.88), c));
  }
  const panes = new THREE.Mesh(new THREE.PlaneGeometry(3.36, 1.9), new THREE.MeshStandardMaterial({ color: 0x60828a, roughness: 0.16, transparent: true, opacity: 0.44, depthWrite: false, side: THREE.DoubleSide }));
  panes.position.set(0, 1.2, 0.82);
  const glass = group(panes);
  for (const x of [-1.75, 1.75]) {
    const end = panes.clone(); end.rotation.y = Math.PI / 2; end.scale.x = 0.43; end.position.set(x, 1.2, 0.08); glass.add(end);
  }
  wood.push(dye(box(4.14, 0.14, 2.38, 0, 2.87, 0), cedar));
  for (let i = -3; i <= 3; i++) wood.push(dye(box(0.115, 0.12, 2.53, i * 0.55, 2.84, 0), 0xb47243));
  const roof = made([prism(rect(4.44, 2.68), 2.93, 3.07, iron), prism(rect(4.54, 2.78), 3.055, 3.11, 0x587372),
    prism(rect(4.48, 2.72), 3.11, 3.79, 0x426161, rect(1.92, 0.12)), dye(box(2, 0.075, 0.16, 0, 3.79, 0), zinc)], 'paint');
  metal.push(dye(box(3.39, 0.78, 0.12, 0, 2.42, -0.85), iron), dye(box(2.6, 0.08, 0.2, 0, 2.77, -0.24), iron));
  face.position.set(0, 2.42, -0.917);
  const lamp = lights([dye(box(2.52, 0.045, 0.155, 0, 2.72, -0.24), 0xffedc5),
    dye(box(2.86, 0.029, 0.068, 0, 2.022, -0.84), 0xffedc5)], 0xffda9f);
  pad.push(prism(rect(4.7, 3.2, 0, -0.45), -0.4, 0, 0x999893));
  for (const x of [-1.41, -0.47, 0.47, 1.41]) pad.push(dye(box(0.016, 0.01, 3.19, x, 0, -0.45), 0x5a5b55));
  // In a parking lot the whole boarding edge is painted along the aisle.
  if (paintEdge) for (let i = -2; i <= 2; i++) metal.push(dye(box(0.92, 0.016, 0.115, 0.94 * i, 0, -1.92), 0xe7a642));
  const bay = group(made(wood, 'wood'), made(metal, 'paint'), made(pad, 'concrete'), glass, face, lamp);
  // The seat and the paving under cover stay clear of snow.
  for (const o of bay.children) if (o instanceof THREE.Mesh) o.material.userData.frosted = true;
  bay.add(roof); bay.position.y = 0.16;
  const o = group(bay); o.userData.board = face.material; return o;
}

const body: Landmark['body'] = [[[-1.86,-0.78],[-1.64,-0.78],[-1.64,0.06],[1.64,0.06],[1.64,-0.78],[1.86,-0.78],[1.86,0.94],[-1.86,0.94]]];
function move(o: THREE.Object3D, _time: number, night: number) {
  shine(o, night, 1.8); flood(o, night, 0xffdeb0, 0.42);
  o.userData.board.emissiveIntensity = 0.44 + night * 0.2;
}

export default [
  { name: 'Stockbridge boarding', lat: 40.4938197, lon: -106.849989, look: 195, body, build: () => shelter('Stockbridge', '10', false), move },
  { name: 'Gondola boarding', lat: 40.457697, lon: -106.805863, look: 325, body, build: () => shelter('Gondola', '101', true), move },
] satisfies Landmark[];
