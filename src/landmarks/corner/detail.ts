import * as THREE from 'three';
import type { P3 } from '../kit';

// Paint and grain run in the local coordinates of the timber, even on short end pieces.
export class Detail {
  private p: number[] = [];
  private c: number[] = [];
  private uv: number[] = [];
  private index: number[] = [];
  private colour = new THREE.Color();
  get vertices() { return this.p.length/3; }
  stretch(from: number, z: number, scale: number) {
    for (let i=from*3+2;i<this.p.length;i+=3) this.p[i] = z+(this.p[i]-z)*scale;
  }
  quad(k: number, a: P3, b: P3, c: P3, d: P3, u = 0, v = 0, r = 1, t = 1) {
    const i = this.p.length / 3, rgb = this.colour.setHex(k);
    this.p.push(...a, ...b, ...c, ...d);
    for (let n = 0; n < 4; n++) this.c.push(rgb.r, rgb.g, rgb.b);
    this.uv.push(u,v, r,v, r,t, u,t);
    this.index.push(i,i+1,i+2, i,i+2,i+3);
  }
  box(k: number, x: number, y: number, z: number, w: number, h: number, depth: number) {
    const l = x-w/2, r = x+w/2, b = y-h/2, t = y+h/2, f = z+depth/2, a = z-depth/2;
    this.quad(k,[l,b,f],[r,b,f],[r,t,f],[l,t,f],l,b,r,t);
    this.quad(k,[r,b,a],[l,b,a],[l,t,a],[r,t,a],r,b,l,t);
    this.quad(k,[l,b,a],[l,b,f],[l,t,f],[l,t,a],a,b,f,t);
    this.quad(k,[r,b,f],[r,b,a],[r,t,a],[r,t,f],f,b,a,t);
    this.quad(k,[l,t,f],[r,t,f],[r,t,a],[l,t,a],l,f,r,a);
    this.quad(k,[l,b,a],[r,b,a],[r,b,f],[l,b,f],l,a,r,f);
  }
  // A tapered tube. Pass several points for a bend, or two with a zero end for a cone.
  tube(k: number, points: P3[], radii: number[], n = 8) {
    const rgb = this.colour.setHex(k), v = new THREE.Vector3(), u = new THREE.Vector3(), axis = new THREE.Vector3();
    for (let j = 0; j < points.length; j++) {
      const p = points[j], at = this.p.length / 3;
      axis.fromArray(points[Math.min(j+1,points.length-1)]).sub(v.fromArray(points[Math.max(0,j-1)])).normalize();
      if (!j) u.set(0, Math.abs(axis.y) < 0.9 ? 1 : 0, Math.abs(axis.y) < 0.9 ? 0 : 1);
      v.crossVectors(axis,u).normalize(); u.crossVectors(v,axis);
      for (let i = 0; i < n; i++) {
        const a = i * Math.PI * 2 / n, s = Math.sin(a) * radii[j], c = Math.cos(a) * radii[j];
        this.p.push(p[0]+u.x*c+v.x*s,p[1]+u.y*c+v.y*s,p[2]+u.z*c+v.z*s);
        this.c.push(rgb.r,rgb.g,rgb.b); this.uv.push(i/n,j);
        const l = at+i, r = at+(i+1)%n;
        if (j) this.index.push(l-n,r-n,l, r-n,r,l);
      }
    }
  }
  mesh(material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.73 }), cast = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p,3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c,3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.index); g.computeVertexNormals();
    const m = new THREE.Mesh(g,material);
    m.castShadow = cast; m.receiveShadow = true;
    return m;
  }
}

export function canvas(w: number, h: number) {
  const el = document.createElement('canvas');
  el.width = w; el.height = h;
  return el.getContext('2d')!;
}
export function painted(g: CanvasRenderingContext2D, extra: THREE.MeshStandardMaterialParameters = {}) {
  const map = new THREE.CanvasTexture(g.canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, ...extra });
  m.addEventListener('dispose', () => map.dispose());
  return m;
}
