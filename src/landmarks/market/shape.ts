import * as THREE from 'three';
import type { P3 } from '../kit';

const c = new THREE.Color();
// Sweeps of closed sections. Share the seam so light runs smoothly around a curve.
export class Shape {
  constructor(private coarse = false) {}
  pos: number[] = [];
  rgb: number[] = [];
  idx: number[] = [];
  rough: number[] = [];
  sweep(rows: number, sides: number, k: number, point: (v: number, angle: number, row: number, side: number) => P3, flip = false) {
    for (let j = 0; j <= rows; j++) for (let i = 0; i < sides; i++) {
      const [x,y,z] = point(j / rows, i * Math.PI * 2 / sides, j, i);
      this.add(x,y,z,k);
      if (!j) continue;
      const d = this.pos.length / 3 - 1, a = d - sides, b = a + (i === sides - 1 ? 1 - sides : 1), e = b + sides;
      if (flip) this.idx.push(a,d,b, b,d,e); else this.idx.push(a,b,d, b,e,d);
    }
  }
  add(x: number, y: number, z: number, k: number) {
    this.pos.push(x,y,z); this.rgb.push(...c.setHex(k).toArray());
  }
  oval(k: number, x: number, y: number, z: number, w: number, h: number, d: number, n = 8, rows = 5) {
    this.sweep(this.coarse ? 3 : rows,this.coarse ? 5 : n,k,(t,a) => {
      const r = Math.sin(t*Math.PI);
      return [x + r*w*Math.cos(a), y - h*Math.cos(t*Math.PI), z + r*d*Math.sin(a)];
    }, true);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.rgb,3));
    if (this.rough.length) g.setAttribute('patina',new THREE.Float32BufferAttribute(this.rough,1));
    g.setIndex(this.idx); g.computeVertexNormals();
    return g;
  }
}
