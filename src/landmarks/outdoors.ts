import * as THREE from 'three';
import { speciesOf, leafPicture } from '../scene/trees';
import { TREE } from '../shared/types';
export { hash } from '../shared/geo';
export { vapour } from '../scene/snow';

export function firs(count: number) {
  const fir = speciesOf(TREE.fir), tree = new THREE.InstancedMesh(fir.far.leaves, new THREE.MeshLambertMaterial({
    color: 0x738c82, map: leafPicture(fir.away), alphaTest: 0.39, side: THREE.DoubleSide,
  }), count), trunk = new THREE.InstancedMesh(fir.far.wood, new THREE.MeshLambertMaterial({ color: 0x644438 }), count);
  tree.userData.ownMap = tree.userData.needles = true;
  tree.material.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float shade; varying float lit_;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlit_ = shade;');
    s.fragmentShader = 'varying float lit_;\n' + s.fragmentShader;
  };
  return { tree, trunk };
}

// Plain painted names, like the dark timber signs around the square.
export function sign(name: string, w: number, h: number, z: number, y: number, colour = 0x283641, x = 0) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = Math.max(48, Math.round(512*h/w));
  const g = c.getContext('2d')!;
  g.fillStyle = '#' + colour.toString(16).padStart(6,'0');
  g.fillRect(0,0,c.width,c.height);
  g.fillStyle = g.strokeStyle = '#fff2cb';
  g.strokeRect(3,3,506,c.height-6);
  g.font = 'bold ' + c.height*.64 + 'px Georgia, serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(name,256,c.height*.53,480);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w,h).rotateY(Math.PI),new THREE.MeshLambertMaterial({map}));
  o.userData.ownMap = true;
  o.position.set(x,y,z);
  return o;
}
