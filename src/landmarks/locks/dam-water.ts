import * as THREE from 'three';
import { patch } from '../../scene/materials';
import type { P3 } from '../kit';
import { Plates, mix } from './dam-kit';
import { DAM, SALT } from './plan';
import { still } from './works-water';

export function pools(p: Plates) {
  const g = p.geometry(), col = g.attributes.color, tint = new THREE.BufferAttribute(new Float32Array(col.count*4),4);
  for (let i=0; i<col.count; i++) tint.setXYZW(i,col.getX(i)**.455,col.getY(i)**.455,col.getZ(i)**.455,.25);
  g.setAttribute('tint',tint); g.setAttribute('grid',new THREE.BufferAttribute(new Float32Array(col.count*2).fill(99),2));
  const o = new THREE.Mesh(g,still()); o.receiveShadow = true;
  return o;
}

export const leapPeriod = 4.8, leapTime = .86;
export const toe = DAM.walk[0]-2.2;
const sea = -112, shore = 90.5, wall = (u: number) => u>=-5 ? 21.2 : 19.5;
const unit = (x: number) => Math.max(0,Math.min(1,x));
type Pier = (i: number) => number;

// White water fans out from the three open gates. Two eddies carry some back under the dry arches.
export function density(u: number, v: number, pier: Pier) {
  const d = toe-u, width = 4.6+.16*d, edge = Math.min(v-wall(u),shore-v);
  let jet = 0;
  for (let i=2; i<=4; i++) {
    const centre = pier(i+.5)+unit(d/18)*3*Math.sin(d*Math.PI/22.5+2*i);
    const r = (v-centre)/width;
    jet = Math.max(jet,Math.exp(-.7*r*r*(1+.45*unit(r*r-1))));
  }
  const curl = (z: number, radius: number) => {
    const r = Math.sqrt(((v-z)/radius)**2+(d/32)**2);
    return .25*unit(1-Math.abs(r-1)*2.2);
  };
  const eddy = Math.max(curl(pier(1.5),pier(1)-pier(0)),curl(pier(5),6),.25*unit((v-pier(2))/3)*unit((pier(5)-v)/3));
  const gathered = .35*unit(1-Math.abs(edge-2)/2);
  return Math.max(Math.max(jet,eddy)*Math.exp(-d/85),gathered)*unit((u-sea)/25)*unit(edge/2)*unit((d-1)/2);
}

// 120 plates for the gates, 612 for the boil, 480 for spray, 455 for the bay.
// Leave room for the fish ladder, including sixteen splashes per leap.
const faces = 2048;

export class Current extends Plates {
  clock = { value: 0 };
  private flow = new Float32Array(faces*24);
  private written = 0;
  constructor() { super(faces); }
  *sheet(pier: Pier) {
    type Corner = { point: P3; strength: number };
    const first = this.written/4, corners: Corner[] = [];
    const cell = (a: Corner,b: Corner,c: Corner,d: Corner) => {
      this.face(0,a.point,b.point,c.point,d.point);
      corners.push(a,b,c,a,c,d);
    };
    const row = (u: number, n: number) => {
      const at = (v: number, x = u): Corner => ({ point:[x,SALT+.045,v], strength:density(x,v,pier) });
      const a = wall(u), points = [at(a,u===-10?-5.05:u),at(a+2)];
      for (let j=0; j<=n; j++) points.push(at(mix(a+4,shore-4,j/n)));
      points.push(at(shore-2),at(shore));
      return points;
    };
    let a = row(toe-1,20);
    for (const u of [toe-3,31,27.5,24,20,16,11,6,1,-5,-10,-16,-22,-28,-34,-41,-48,-55,-62,-69,-77,-85,-94,-103,sea]) {
      const b = row(u,u>=-5?20:10);
      for (let j=0; j<b.length-1; j++) {
        if (a.length!==b.length && j>=2 && j<b.length-3) {
          // Four small cells meet two large ones without a gap as the swell passes.
          const i = 2*j-2;
          cell(a[i+1],a[i],b[j],a[i+2]);
          cell(a[i+2],b[j],b[j+1],b[j+2]);
          cell(a[i+3],a[i+2],b[j+2],a[i+4]);
          j++;
        } else {
          const i = j<2 ? j : j+a.length-b.length;
          cell(a[i+1],a[i],b[j],b[j+1]);
        }
      }
      a = b;
      yield;
    }
    const { color } = this.geometry().attributes, flow = new THREE.BufferAttribute(this.flow,4);
    for (let i=0; i<corners.length; i++) {
      const { point, strength } = corners[i], v = point[2], d = toe-point[0];
      flow.setXYZW(first+i,2,v,d,0);
      color.setXYZ(first+i,strength,1-unit(d/120),0);
      if (i%360===359) yield;
    }
    this.written += corners.length*4;
    yield;
  }
  strip(kind: number, c: number, a: P3, b: P3, d: P3, e: P3, from = 0, to = 1, seed = 0, left = -1, right = 1) {
    this.face(c,a,b,d,e);
    this.flow.set([kind,left,from,seed,kind,right,from,seed,kind,right,to,seed,kind,left,from,seed,kind,right,to,seed,kind,left,to,seed],this.written);
    this.written += 24;
  }
  drop(x: number, y: number, z: number, seed: number, leap = -1) {
    const w = leap<0 ? .018+.036*(seed%1) : .018;
    this.strip(leap<0?3:4,0xe1f6f1,[x-w,y,z],[x,y,z+w],[x+w,y+w,z],[x,y+3*w,z-w],leap,leap,seed);
  }
  puff(x: number, y: number, z: number, seed: number) {
    const r = .12+.18*(seed%1), dx = r*Math.cos(.75+.55*Math.sin(seed)), dz = Math.sqrt(r*r-dx*dx);
    this.strip(3,0xffffff,[x-dx,y-r,z-dz],[x+dx,y-r,z+dz],[x+dx,y+r,z+dz],[x-dx,y+r,z-dz],0,1,seed);
  }
  fall(x: number, y: number, z: number, low: number, w: number) {
    const at = (d: number, h: number, s: number): P3 => [x-d,h,z+w*s];
    this.strip(6,0x78b9ac,at(-.12,y+.018,-1),at(-.12,y+.018,1),at(.22,y-.022,1),at(.22,y-.022,-1),0,.25);
    this.strip(6,0xb2dad3,at(.22,y-.022,-1),at(.22,y-.022,1),at(.39,low,1),at(.39,low,-1),.25,.5);
    this.strip(6,0xe2f1e8,at(.32,low+.03,-1),at(.32,low+.03,1),at(1.28,low+.024,1.7),at(1.28,low+.024,-1.7),.5,1);
  }
  mesh() {
    const g = this.geometry();
    g.setAttribute('flow',new THREE.BufferAttribute(this.flow.subarray(0,this.written),4));
    const vary = 'uniform float seconds; varying vec4 vFlow; varying vec3 vPlace;';
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors:true, transparent:true, opacity:.91, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1, side:THREE.DoubleSide }), 'locks spillway', [
      'attribute vec4 flow; '+vary, /* glsl */ `
      vFlow = flow; vPlace = position;
      float kind = flow.x, t = seconds, seed = flow.w;
      if (kind == 1.) {
        float chop = .2*sin(position.x*1.6+t*5.+seed)+.15*sin(position.z*2.1-t*4.);
        transformed.y += chop*(1.-smoothstep(.55,1.,flow.z));
      } else if (kind == 2.) {
        float swell = .5+.3*sin(flow.z*.49-t*1.2)+.2*sin(flow.y*.52+flow.z*.31-t*.7);
        transformed.y += mix(.015,.05,color.g)*swell;
      } else if (kind == 8.) { // the short outflow at the mouth of the fish ladder
        transformed.z += .26*sin(position.x*.28+t*.65+seed)*flow.z;
      } else if (kind == 3.) {
        float f = fract(t*(1.1+fract(seed)*.7)+seed);
        float rise = flow.z<0. ? 1.1 : 1.2;
        transformed += vec3(-2.7*f,4.*f*(1.-f)*(rise+.8*fract(seed*3.)),sin(seed)*f);
        if (flow.z>=0.) vPlace.y = f;
      } else if (kind == 4.) {
        float f = (mod(t, ${leapPeriod*4} ) - flow.z - .12*fract(seed))/.44;
        if (f<0. || f>1.) transformed.y -= 12.;
        else transformed += vec3(cos(seed)*f*.42,1.85*f*(1.-f),sin(seed)*f*.42);
      }`,
    ], [vary+ /* glsl */ `
      float ridge(vec2 q) {
        float r = 1.-abs(2.*vnoise(q)-1.);
        return mix(r,.65,smoothstep(.18,.8,length(fwidth(q))));
      }
      // Bubbles fray the edge of the foam and eat holes into it. From far away they melt into one grey.
      float bubbles(vec2 p) { return mix(.55*vnoise(p*2.7)+.45*vnoise(p*7.9+5.),.5,smoothstep(.12,.7,length(fwidth(p)))); }
      float froth(vec2 q, float fine, float density) {
        float r = ridge(q)*ridge(q*2.73+13.);
        float width = .15+.25*smoothstep(.035,.65,length(fwidth(q)));
        float cut = .82-.77*density;
        return smoothstep(cut-width,cut+width,r+1.1*(fine-.5));
      }`, /* glsl */ `
      float sRough = .38, sMetal = 0.; vec3 sGlow = vec3(0.);
      vec3 up_ = vec3(0.,1.,0.); float kind = floor(vFlow.x+.5), s = vFlow.z, cross_ = abs(vFlow.y), t = seconds, seed = vFlow.w;
      vec2 q = vPlace.xz + vec2(t*(kind < 1.5 ? 5.5 : 2.1),seed);
      if (kind == 0. || kind == 5.) q *= vec2(.36,2.4);
      if (kind == 6.) q = vec2(s*3.-t*3.,vPlace.z*2.);
      float lace = kind == 2. ? 0. : vnoise(q*1.3)*.6 + vnoise(q*4.1)*.4, a = 1.;
      vec3 tint_ = vColor.rgb;
      if (kind == 0.) {
        float streak = smoothstep(.33,.58,s)*smoothstep(.31,.66,lace+.15*s);
        tint_ = mix(tint_,vec3(.89,.97,.94),streak);
        a = .96;
      } else if (kind == 5.) {
        tint_ = mix(tint_,vec3(.89,.97,.94),smoothstep(.55,.86,lace+.18*s));
        a = .12+.21*lace;
      } else if (kind == 1.) {
        // Lumps of white, with the green of the deep between them where the boil dies away.
        vec2 p = vPlace.xz*1.5+vec2(t*4.,.8*sin(t+seed));
        float lump = vnoise(p), fine = bubbles(vPlace.xz*1.4+vec2(t*4.6,0.));
        float crest = .55*lump+.75*fine-.3*pow(cross_,4.)-.62*smoothstep(.3,1.,s);
        a = .98*smoothstep(-.12,.3,crest)*(1.-smoothstep(.62,1.,s));
        tint_ = mix(vec3(.24,.52,.48),vec3(.93,.98,.95),smoothstep(.1,.52,crest))*(.8+.4*fine);
        up_ = normalize(vec3(lump-vnoise(p+vec2(.4,0.)),.62,lump-vnoise(p+vec2(0.,.4))));
      } else if (kind == 2.) {
        // The cells lengthen as the current slows. Each stretch of foam drifts for six seconds.
        float density = vColor.r, speed = mix(.5,1.9,vColor.g);
        float bend = vnoise(vec2(vFlow.y*.13,s*.077-t*.063))-.5;
        q = vec2((vFlow.y-55.)/(1.1+.5*min(s/130.,1.))+1.65*bend,20.*log(1.+s/52.));
        float phase = fract(t/6.);
        vec2 drift = vec2(0.,6.*speed/(2.6+.05*s));
        // The bubbles are counted in metres, a little longer than wide.
        vec2 grain = vec2(vFlow.y,.62*s), along = vec2(0.,.62*6.*speed);
        float one = bubbles(grain-along*(phase-.5)), two = bubbles(grain+31.-along*(fract(phase+.5)-.5));
        float first = froth(q-drift*(phase-.5),one,density);
        float next = froth(q+23.-drift*(fract(phase+.5)-.5),two,density);
        float cover = mix(first,next,abs(2.*phase-1.))*smoothstep(0.,.12,density);
        vec3 white = mix(vec3(.55,.74,.68),vec3(.86,.93,.90),smoothstep(.12,.86,cover))*(.72+.56*mix(one,two,abs(2.*phase-1.)));
        a = mix(.16*density,.93,cover);
        tint_ = mix(vec3(.17,.40,.36),white,.93*cover/max(a,.0001));
      } else if (kind == 3. && s>=0.) {
        float radius = length(vec2(vFlow.y,2.*s-1.));
        a = .84*(1.-smoothstep(.15,1.,radius))*smoothstep(0.,.18,vPlace.y)*(1.-smoothstep(.63,1.,vPlace.y));
        tint_ = vec3(.94,.99,.97);
      } else if (kind == 8.) {
        float f = .5+.5*sin(s*43.-t*1.6+seed+.7*lace);
        a = smoothstep(.22,.75,lace+.24*f-.27*cross_)*(1.-smoothstep(.54,1.,s))*.84;
      } else if (kind == 6.) {
        a = (.65+.34*lace)*(1.-smoothstep(.52,1.,s))*(1.-.45*cross_);
      } else if (kind == 7.) {
        a = .09+.12*lace; sGlow = vec3(.055,.29,.21);
      }
      if (kind >= 4. || (kind == 3. && s<0.)) tint_ *= .75+.38*lace;
      diffuseColor = vec4(tint_,a);`, /* glsl */ `
      // Foam has no flat sides that the sun could pick out one by one.
      if (kind == 1. || kind == 2. || kind == 3. || kind == 8.) normal = normalize((viewMatrix*vec4(up_,0.)).xyz);`], undefined, { seconds:this.clock });
    // The sun asks the soft side of the foam and not the flat plates below it.
    m.defines!.SHEET = '';
    m.forceSinglePass = true;
    const o = new THREE.Mesh(g,m); o.receiveShadow = true;
    return o;
  }
}

export function* foam(w: Current, z: number, half: number, bay: number) {
  const point = (i: number,j: number): P3 => {
    const t = i/17, k = j/6-1, f = .5*Math.sin(1.1*i+.7*j+bay)+.5*Math.sin(1.6*j-.8*i);
    const h = (.82+.32*f+.16*Math.sin(i+j))*(1-t*t);
    return [toe+.85-t*(15+1.35*Math.sin(j*3+bay))+.18*f,SALT+.08+h,z+k*(half+1.1*t)+t*f*.44];
  };
  for (let i=0; i<17; i++) for (let j=0; j<12; j++) {
    const c = i<5 ? 0xe2f3ed : i<10 ? 0xb6d9d1 : 0x86b8af;
    w.strip(1,c,point(i,j),point(i,j+1),point(i+1,j+1),point(i+1,j),i/17,(i+1)/17,bay,j/6-1,(j+1)/6-1);
  }
  yield;
  for (let j=0; j<160; j++) {
    const x = toe+.4+Math.sin(11*j)*.85, v = z+half*Math.sin(j*2.7)*.95, seed = j*2.399+bay;
    if ((j+bay)%3===0) w.puff(x,SALT+.26,v,seed);
    else w.drop(x,SALT+.26,v,seed);
  }
  yield;
}
