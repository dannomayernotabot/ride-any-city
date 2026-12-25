import * as THREE from 'three';
import { Facade, dye, join, type P2, type P3, type Parts } from '../../src/landmarks/kit';

// Fronts with real openings. Wall, reveals and the rooms behind the panes join the one mesh of a
// Facade: the same brick as the sides, and at night the same lit rooms as in all houses.
// x and y are the middle and the foot. rise is the height of an arch and part of h.
export interface Hole { x:number; y:number; w:number; h:number; rise?:number; deep?:number }
export const BRICK=16/255, STUCCO=36/255, ASHLAR=40/255, BOARDS=44/255, PANE=48/255, SHINGLES=192/255;
export const edge=({x,y,w,h,rise=0}:Hole):THREE.Vector2[]=>{
  const s=y+h-rise, r:P2[]=[[x-w/2,y],[x+w/2,y],[x+w/2,s]];
  if(rise){
    const R=(w*w/4+rise*rise)/(2*rise), a=Math.acos(Math.min(1,w/2/R)), n=rise>.8?12:6;
    for(let i=1;i<n;i++){ const t=a+(Math.PI-2*a)*i/n; r.push([x+R*Math.cos(t),s+rise-R+R*Math.sin(t)]); }
  }
  r.push([x-w/2,s]);
  return r.map(([u,v])=>new THREE.Vector2(u,v));
};
export const box4=(x0:number,x1:number,y0:number,y1:number):P2[]=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
export class Masonry {
  private a:Record<string,number[]>={position:[],normal:[],grid:[],tint:[],info:[]};
  private m=new THREE.Matrix4();
  constructor(readonly trim:Parts){}
  /** The wall worked on next. quarter: 0 front, 1 the +x side, 2 back, 3 the -x side. tilt leans it back. */
  at(quarter:number,x:number,z:number,y=0,tilt=0){
    this.m.makeRotationY(-quarter*Math.PI/2).multiply(new THREE.Matrix4().makeRotationX(tilt)).setPosition(x,y,z);
    return this;
  }
  private put(p:P3,n:P3,u:number,v:number,skin:number[],info:number[]){
    this.a.position.push(...new THREE.Vector3(...p).applyMatrix4(this.m).toArray());
    this.a.normal.push(...new THREE.Vector3(...n).transformDirection(this.m).toArray());
    this.a.grid.push(u,v);this.a.tint.push(...skin);this.a.info.push(...info);
  }
  private face(q:P3[],n:P3,skin:number[]){
    for(const i of [0,1,2,0,2,3])this.put(q[i],n,(q[i][0]+q[i][2]+200)/20,q[i][1]/20,skin,[20,20,.37,0]);
  }
  private skin(c:number,kind:number){return [(c>>16)/255,((c>>8)&255)/255,(c&255)/255,kind];}
  wall(shape:P2[],holes:Hole[],colour:number,kind=BRICK){
    const skin=this.skin(colour,kind), rings=holes.map(edge), s=new THREE.Shape(shape.map(([x,y])=>new THREE.Vector2(x,y)));
    s.holes.push(...rings.map(r=>new THREE.Path(r)));
    const g=new THREE.ShapeGeometry(s), p=g.attributes.position, k=g.index!;
    for(let i=0;i<k.count;i+=3)for(const j of [0,2,1]){
      const v=k.getX(i+j),x=p.getX(v),y=p.getY(v);
      this.put([x,y,0],[0,0,-1],(x+200)/20,y/20,skin,[20,20,.37,0]);
    }
    rings.forEach((r,i)=>{
      const deep=(holes[i].deep??.15)+.03;
      // The bottom only where a rider can look down on it.
      for(let j=holes[i].y<1.7?0:1;j<r.length;j++){
        const a=r[j],b=r[(j+1)%r.length],l=a.distanceTo(b)||1,nx=(a.y-b.y)/l,ny=(b.x-a.x)/l;
        this.face([[a.x,a.y,0],[b.x,b.y,0],[b.x,b.y,deep],[a.x,a.y,deep]],[nx,ny,Math.abs(ny)>.4?-.3:0],skin);
      }
    });
    return this;
  }
  /** A pilaster that stands out from the wall. */
  pier(x:number,w:number,y0:number,y1:number,out:number,colour:number,kind=BRICK){
    const skin=this.skin(colour,kind),a=x-w/2,b=x+w/2;
    this.face([[a,y0,-out],[a,y1,-out],[b,y1,-out],[b,y0,-out]],[0,0,-1],skin);
    for(const [e,n] of [[a,-1],[b,1]])this.face([[e,y0,-out],[e,y1,-out],[e,y1,0],[e,y0,0]],[n,0,0],skin);
    return this;
  }
  /** A pane z behind the wall. The room behind it begins at x0, is wide and high, its floor at y0.
   *  id and level tell rooms apart, and by their number the material picks where a lamp burns at night:
   *  on level 0 in 6-14, 27-32, 57-62, on level 1 in 0, 1, 34-37, 46-49, 54-57, on level 2 in 48-53. shop: 1 tables, 2 goods, 3 clothes, 4 a counter. */
  pane({x,y,w,h}:Hole,z:number,[x0,wide,y0,tall]:number[],id:number,level:number,shop=0,colour=0x2c363b){
    // Above seven tenths of a shop the material draws its name board.
    const high=shop?Math.max(tall,(y+h-y0)/.69):tall, skin=this.skin(colour,PANE),u=(v:number)=>id+Math.min(.974,Math.max(.026,(v-x0)/wide)),
      t=(v:number)=>level+Math.min(.99,Math.max(.01,(v-y0)/high)),a=x-w/2,b=x+w/2;
    for(const [X,Y] of [[a,y],[a,y+h],[b,y+h],[a,y],[b,y+h],[b,y]])
      this.put([X,Y,z],[0,0,-1],u(X),t(Y),skin,[wide,high,.37+(shop?1+shop:0),6]);
    return this;
  }
  add(g:THREE.BufferGeometry){this.trim.push(g.applyMatrix4(this.m));return this;}
  /** A course, sill or lintel on the wall, from its face outwards. The side nobody sees is left out. */
  slab(colour:number,x:number,y:number,w:number,h:number,out:number,z=0){
    const g=new THREE.BoxGeometry(w,h,out).translate(x,y,z-out/2), k=[...g.index!.array];
    k.splice(24,6); g.setIndex(k);
    return this.add(dye(g,colour));
  }
  flat(colour:number,x:number,y:number,w:number,h:number,z:number,turn=0){
    return this.add(dye(new THREE.PlaneGeometry(w,h).rotateZ(turn).rotateY(Math.PI).translate(x,y,z),colour));
  }
  /** Casing around an opening, with bars across and upright at shares of it. */
  frame(h:Hole,z:number,colour:number,across:number[]=[],upright:number[]=[],t=.07){
    const f=1-2*t/h.w, s=new THREE.Shape(edge({...h,x:-h.x}));
    s.holes.push(new THREE.Path(edge({...h,x:-h.x,y:h.y+t,w:h.w-2*t,h:h.h-2*t,rise:h.rise&&h.rise*f})));
    this.add(dye(new THREE.ShapeGeometry(s).rotateY(Math.PI).translate(0,0,z),colour));
    for(const a of across)this.flat(colour,h.x,h.y+h.h*a,h.w-t,t*.8,z+.02);
    for(const a of upright)this.flat(colour,h.x+h.w*(a-.5),h.y+h.h/2,t*.5,h.h-t,z+.03);
    return this;
  }
  mesh(f=new Facade()){
    const o=f.mesh(), g=new THREE.BufferGeometry();
    for(const [n,v] of Object.entries(this.a))g.setAttribute(n,new THREE.Float32BufferAttribute(v,n==='grid'?2:n==='position'||n==='normal'?3:4));
    o.geometry=join([o.geometry,g]);
    return o;
  }
}
const tone=(s:THREE.BufferGeometry,colour:THREE.Color)=>{
  const a=new Float32Array(s.attributes.position.count*3);
  for(let i=0;i<a.length;i+=3)colour.toArray(a,i);
  return s.setAttribute('color',new THREE.BufferAttribute(a,3));
};
export type Draw=(g:CanvasRenderingContext2D,w:number,h:number)=>void;
/** Lettering and reliefs that share one canvas, and so one draw. In metres: width, height, what is on it, and where it hangs, with waves if it is a flag.
 *  solids: shapes of one plain colour in the same draw. Unlike made() they carry no snow. Their colour lies in the corners over
 *  a nearly black place of the canvas, so that lamps on the lettering leave them dark. */
export function plaques(list:[w:number,h:number,draw:Draw,at:[quarter:number,x:number,y:number,z:number,wave?:number][]][],px:number,solids:[THREE.BufferGeometry,string][]=[]){
  const c=document.createElement('canvas'), places:P2[]=[];
  let x=0,y=0,row=0;
  for(const [w,h] of list){
    if(x+w*px>1024){x=0;y+=row;row=0;}
    places.push([x,y]);x+=Math.ceil(w*px)+4;row=Math.max(row,Math.ceil(h*px)+4);
  }
  c.width=1024;c.height=y+row+8;
  const g=c.getContext('2d')!, parts:Parts=[];
  list.forEach(([w,h,draw,at],i)=>{
    const [u,v]=places[i];
    g.save();g.translate(u,v);g.beginPath();g.rect(0,0,w*px,h*px);g.clip();g.scale(px,px);draw(g,w,h);g.restore();
    for(const [q,X,Y,Z,wave=0] of at){
      const p=new THREE.PlaneGeometry(w,h,wave?7:1,1), t=p.attributes.uv;
      if(wave)for(let k=0;k<t.count;k++){const a=t.getX(k);p.attributes.position.setZ(k,wave*a*Math.sin(a*9));}
      for(let k=0;k<t.count;k++)t.setXY(k,(u+t.getX(k)*w*px)/c.width,1-(v+(1-t.getY(k))*h*px)/c.height);
      parts.push(p.rotateY(Math.PI-q*Math.PI/2).translate(X,Y,Z));
    }
  });
  solids.forEach(([s,colour],i)=>{
    const t=s.attributes.uv;
    if(!i){g.fillStyle='#202020';g.fillRect(0,y+row,1024,8);}
    for(let k=0;k<t.count;k++)t.setXY(k,.5,1-(y+row+4)/c.height);
    parts.push(tone(s,new THREE.Color(colour).multiplyScalar(1/new THREE.Color('#202020').r)));
  });
  if(solids.length)parts.slice(0,-solids.length).forEach(p=>tone(p,new THREE.Color(1,1,1)));
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  const o=new THREE.Mesh(join(parts),new THREE.MeshLambertMaterial({map,emissiveMap:map,vertexColors:solids.length>0}));
  o.userData.ownMap=true;
  return o;
}
export const letters=(g:CanvasRenderingContext2D,text:string,x:number,y:number,size:number,colour:string,most:number,font='bold SIZEpx Georgia, serif')=>{
  // Fonts below one unit are not drawn everywhere, so set them large and scale.
  g.save();g.translate(x,y);g.scale(size/40,size/40);g.font=font.replace('SIZE','40');
  g.fillStyle=colour;g.textAlign='center';g.textBaseline='middle';g.fillText(text,0,0,most*40/size);g.restore();
};
/** A walk cleared of snow, w wide, through points of z and height. */
export const walk=(x:number,w:number,line:P2[]):[THREE.BufferGeometry,string]=>{
  const g=new THREE.PlaneGeometry(w,1,1,line.length-1).rotateX(-Math.PI/2), a=g.attributes.position;
  line.forEach(([z,y],i)=>{for(const k of [0,1])a.setXYZ(i*2+k,x+(k-.5)*w,y,z);});
  g.computeVertexNormals();
  return [g,'#8d8a84'];
};
/** A model whose front does not stand on the level of its middle. */
export const raised=(o:THREE.Group,y:number)=>{for(const c of o.children)c.position.y+=y;return o;};
/** Lamps over a name at night. For move(). */
export const lamps=(power:number)=>(o:THREE.Object3D,_time:number,night:number)=>{
  for(const c of o.children)if(c.userData.ownMap)((c as THREE.Mesh).material as THREE.MeshLambertMaterial).emissive.setScalar(night*power);
};
