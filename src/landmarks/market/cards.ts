import * as THREE from 'three';
import { Batch, canvas, surface } from './batch';
import type { P3 } from '../kit';

// One sheet per department. Each card has a slightly crooked stick and a hand-painted rule.
export class Cards {
  private g: CanvasRenderingContext2D;
  private signs = new Batch();
  private labels = new Map<string,number>();
  constructor(private supports: Batch, private rows = 8) {
    this.g = canvas(1024, rows * 128);
  }
  put(title: string, price: string, x: number, y: number, z: number, w: number, brown = false, side = -1) {
    const key = title+price, g = this.g, i = this.labels.get(key) ?? this.labels.size;
    const u = i % 4, v = Math.floor(i/4);
    if (!this.labels.has(key)) {
      this.labels.set(key,i);
      g.save(); g.translate(256*u+128,128*v+64);
      g.fillStyle = brown ? '#be8846' : '#fff8df'; g.fillRect(-128,-64,256,128);
      if (!brown) {
        g.strokeStyle = '#c53320'; g.lineWidth = 5; g.strokeRect(-122,-58,244,116);
      }
      g.fillStyle = '#181611'; g.textBaseline = 'middle'; g.textAlign = 'center';
      g.font = 'italic 900 42px "Trebuchet MS",sans-serif';
      g.rotate(Math.sin(i*41)*0.024);
      g.fillText(title,0,price ? -26 : 0,224);
      g.font = 'italic bold 62px Georgia'; g.fillText(price,0,23,212);
      g.restore();
    }
    const k = Math.sin(x*31)*0.1, h = w*0.54;
    const p = (a: number, b: number): P3 => [x+side*a*w/2-k*b*h/2,y+b*h/2+k*a*w/2,z+side*(0.012-b*0.018)];
    this.supports.box(0x986230,x,y-0.19,z-side*0.027,0.022,0.38,0.024);
    this.signs.quad(0xffffff,p(-1,-1),p(1,-1),p(1,1),p(-1,1));
    const l = u/4+0.002, r = l+0.246, t = 1-v/this.rows-0.002, b = t-1/this.rows+0.004;
    this.signs.uv.push(l,b,r,b,r,t,l,t);
  }
  mesh() {
    const map = surface(this.g), m = new THREE.MeshBasicMaterial({ map, side:THREE.DoubleSide });
    m.addEventListener('dispose',()=>map.dispose());
    return this.signs.mesh(m,false);
  }
}
