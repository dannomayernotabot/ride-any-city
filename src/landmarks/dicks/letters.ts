import * as THREE from 'three';
import { box, dye, join, type P2, type P3, type Parts } from '../kit';
import { as } from './parts';

// Draw upright, then lean the whole alphabet except the round dot.
// Walk clockwise round the paint and the other way round the opening in the D.
export function outlines(detail = 1): P2[][] {
  const rings: P2[][] = [];
  function pen(x: number, y: number) {
    const p: P2[] = []; rings.push(p);
    return {
      line(u: number, v: number) { p.push([x,y]); x=u; y=v; return this; },
      arc(a: number, b: number, c: number, d: number, u: number, v: number, n: number, bias = 0) {
        // Crowd points at the tight end of a bend. Ink and plain metal can afford more.
        n=Math.round(n*detail);
        for (let i=0;i<n;i++) {
          const q=i/n, t=q+bias*q*(1-q), s=1-t;
          p.push([s*s*s*x+3*s*s*t*a+3*s*t*t*c+t*t*t*u, s*s*s*y+3*s*s*t*b+3*s*t*t*d+t*t*t*v]);
        }
        x=u; y=v; return this;
      },
    };
  }
  pen(0,4).line(0,29.4).arc(0,32,1.4,33,4,33.3,3)
    .arc(16,34.7,24.5,31.2,24.5,17.5,8).arc(24.5,5.7,18.7,0,7.8,0,7)
    .arc(2.2,0,0,.3,0,4,4,.25);
  pen(7.6,5.8).arc(14,5.8,16.9,9.5,16.9,17.4,6)
    .arc(16.9,25.1,13.8,28.1,7.6,27.6,6).line(7.6,5.8);

  pen(26.6,3.8).line(26.6,19.2).arc(26.6,24.3,34,24.6,34,19.7,7)
    .line(34,4.1).arc(34,-1.1,26.6,-1.1,26.6,3.8,7);
  const dot: P2[] = [], count=Math.round(14*detail); rings.push(dot);
  for (let i=0;i<count;i++) {
    const a=i*2*Math.PI/count, y=4*Math.cos(a);
    dot.push([30.3+4*Math.sin(a)-.2*y,30.4+y]);
  }

  pen(35.9,11.3).arc(35.9,19.1,40.5,23.8,47.2,23.8,5)
    .arc(51.7,23.8,54.2,21.5,54.2,18.6,4).arc(54.2,15.9,51.5,14.8,49.5,16.7,5)
    .arc(46.4,19.6,43,17,43,11.9,6,-.24).arc(43,6.9,46.1,4.1,49.6,7.1,6,.25)
    .arc(51.7,8.9,54.3,7.9,54.3,5.4,5).arc(54.3,2.7,51.2,0,46.5,0,4)
    .arc(40,0,35.9,4.3,35.9,11.3,5);

  pen(56.4,3.7).line(56.4,31.2).arc(56.4,36.2,63.6,36.5,63.6,31.7,7)
    .line(63.6,17.1).line(69.8,22.1).arc(73.4,25,78.2,21.8,74.9,17.9,7)
    .line(70,12.5).line(75.3,5.9).arc(78.8,1.5,73.1,-2.1,69.8,1.6,7)
    .line(63.6,8).line(63.6,4).arc(63.6,-1,56.4,-1.1,56.4,3.7,7);

  pen(76.5,31.5).arc(76.5,36.3,84.3,36.5,84.3,31.6,7)
    .arc(84.3,28.6,81.3,25,79.2,25,4).arc(76.1,25,76.5,28.7,76.5,31.5,4,-.35);

  pen(78.5,16.1).arc(78.5,21,82.9,23.8,88.9,23.8,6,-.08)
    .arc(93.1,23.8,97,22.4,97,19.7,4,.1).arc(97,17.4,95.1,16.5,92.9,17.4,5)
    .arc(89.6,18.8,85.6,19.6,85.6,16.9,5,.5).arc(85.6,13.6,97.6,15.9,97.6,7.9,7,-.18)
    .arc(97.6,2.6,92.8,0,87.1,0,6,-.05).arc(81.9,0,78.1,1.9,78.1,4.6,4,.12)
    .arc(78.1,7.1,80.5,8.1,82.9,6.8,5).arc(86.6,4.8,90.4,4.4,90.4,7.1,5,.5)
    .arc(90.4,10.4,78.5,8.3,78.5,16.1,7,-.18);

  const xs=rings.flat().map(([x,y]) => x+.2*y), left=Math.min(...xs), span=Math.max(...xs)-left;
  return rings.map(p => p.map(([x,y]) => [(x+.2*y-left)/span,y/span]));
}

function surface(edges: number) {
  // At most four triangles per edge, for either the box or a tube.
  const pos=new Float32Array(edges*4*9), norm=new Float32Array(pos.length);
  let end=0;
  function vertex(p: P3, n: P3) {
    pos[end]=p[0]; pos[end+1]=p[1]; pos[end+2]=p[2];
    norm[end]=n[0]; norm[end+1]=n[1]; norm[end+2]=n[2]; end+=3;
  }
  return {
    vertex,
    quad(a: P3,b: P3,c: P3,d: P3, u: P3,v: P3,w: P3,t: P3) {
      vertex(a,u); vertex(b,v); vertex(c,w); vertex(a,u); vertex(c,w); vertex(d,t);
    },
    mesh(colour: number) {
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.BufferAttribute(pos.subarray(0,end),3));
      g.setAttribute('normal',new THREE.BufferAttribute(norm.subarray(0,end),3));
      return dye(g,colour);
    },
  };
}

function lettering(long: number, deep: number, colour: number, lit: boolean) {
  const front: P3=[0,0,-1], back: P3=[0,0,1], z=-deep/2;
  const rings=outlines(1.5).map(p => p.map(([x,y]) => new THREE.Vector2((.5-x)*long,y*long)));
  const count=rings.reduce((n,p) => n+p.length,0);
  const body=surface(count), red=surface(lit ? count : 0), gold=surface(lit ? count : 0);
  for (const [i,p] of rings.entries()) {
    if (i===1) continue;
    const holes=i===0 ? [rings[1]] : [], all=p.concat(...holes);
    for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(p,holes)) {
      for (const k of [a,c,b]) body.vertex([all[k].x,all[k].y,z],front);
      for (const k of [a,b,c]) body.vertex([all[k].x,all[k].y,-z],back);
    }
  }

  for (const p of rings) {
    const edges=p.map((a,i) => {
      const b=p[(i+1)%p.length];
      return new THREE.Vector2(b.y-a.y,a.x-b.x).normalize();
    });
    const rim=p.map(({x,y},i) => {
      const a=edges.at(i-1)!, b=edges[i], dot=a.dot(b);
      // Intersect the offset lines. Only the notches in the k and the D have hard edges.
      const m=a.clone().add(b).divideScalar(1+dot), n=m.clone().normalize();
      const point=(r: number,h=z): P3 => [x-r*m.x,y-r*m.y,h];
      return { point, incoming: dot<.4 ? a : n, outgoing: dot<.4 ? b : n };
    });
    for (const [i,a] of rim.entries()) {
      const b=rim[(i+1)%rim.length], u: P3=[a.outgoing.x,a.outgoing.y,0], v: P3=[b.incoming.x,b.incoming.y,0];
      body.quad(a.point(0),b.point(0),b.point(0,-z),a.point(0,-z),u,v,v,u);
      if (!lit) continue;
      // The third side of each triangular tube sits flush on the sheet. Leave it out to avoid coplanar faces.
      function tube(out: ReturnType<typeof surface>, r: number, width: number) {
        const f=a.point(r,z-.014), t=b.point(r,z-.014);
        out.quad(a.point(r-width),f,t,b.point(r-width),u,front,front,v);
        out.quad(f,a.point(r+width),b.point(r+width),t,front,[-u[0],-u[1],0],[-v[0],-v[1],0],front);
      }
      tube(red,.017,.011); tube(gold,.050,.014);
    }
  }

  const metal=as({day:.05,night:lit ? .5 : .9,rough:.36,metal:.35},[body.mesh(colour)]);
  const neon: Parts=[];
  if (lit) {
    neon.push(...as({day:.25,night:6},[red.mesh(0xff2a1c),gold.mesh(0xffc23a)]));
    // Stop the rails in the spine of the D and the two bowls of the s.
    const frame=[[4,92,6],[6,85,16]].map(([a,b,y]) => dye(box((b-a)*.04,.03,.04,(50-(a+b)/2)*.04,y*.04,.11),0x514945));
    for (const [x,y] of [[6,23],[33.5,30],[45,16],[62,21],[84,31],[92,8]]) {
      const h=Math.fround(y*.04);
      frame.push(dye(box(.024,h,.036,(50-x)*.04,h/2,.075),0x53473d));
    }
    metal.push(...as({metal:.6},[join(frame)]));
  }
  return { metal, neon };
}

// All the roof signs use the same bends. The channel depth stays fixed.
let pattern: ReturnType<typeof lettering>;
export function trough(long: number) {
  pattern ??= lettering(4,.12,0xe0202c,true);
  const sized = (g: THREE.BufferGeometry) => {
    const copy=g.clone(), p=copy.attributes.position.array;
    for(let i=0;i<p.length;i+=3) { p[i]*=long/4; p[i+1]*=long/4; }
    return copy;
  };
  return {metal:pattern.metal.map(sized),neon:pattern.neon.map(sized)};
}
export const flat = (long: number, deep: number, colour: number) => lettering(long,deep,colour,false).metal;
