import * as THREE from 'three';
import type { P2, P3 } from '../kit';
import { grade } from '../pikeplace';

export const brass = 0xb59359, iron = 0x242423, teal = 0x276263, cream = 0xf0e2c4;
export const pitch = 7.42 / 18, mid = 2.45;
const colour = new THREE.Color();
export const frac = (n: number) => n - Math.floor(n);
export const sq = (x: number) => x * x;
export const angle = (i: number, n: number) => Math.PI * 2 * i / n;

// Light trapped in the arcade. Bake it in linear colour, keeping the contribution from the
// open street separate so we can dim it after sunset. The origin of each bay is under its pendant.
export function light(x: number, y: number, z: number) {
  const h = y - grade(x), d = Math.abs(z - mid);
  const edge = Math.max(0, 1 - Math.abs(d - 1.61) * 0.68);
  const bulbs = edge / (0.48 + sq(h - 3.36));
  const shade = Math.max(0, Math.min(1, (h - 0.08) * 1.1 + (1.88 - d) * 1.9));
  const lamps = 1 / (0.68 + sq(h - 2.38) + sq(d - 2.23));
  const wash = 1 / (0.9 + sq(h - 3.25) + d * d + sq((frac((x + 3) / 3.71 + 0.5) - 0.5) * 3.71));
  const warm = (0.18 + 0.66 * lamps + 0.35 * wash + 0.67 * bulbs) * (0.26 + 0.74 * shade);
  const red = Math.max(0, h - 2.6) * Math.max(0, 1 - d / 3) / (1 + sq((frac((x + 5.08) / 14.84 + 0.5) - 0.5) * 7));
  const sky = Math.min(1.15, Math.max(0.02, (1.2 - z) * 0.46, (x + 7) * 0.085, (-x - 92) * 0.11));
  return [warm + red * 1.6, warm * 0.81 + red * 0.08, warm * 0.58 + red * 0.04, sky];
}

export type Land = (x: number, z: number) => number;
export type Tick = (x: number, z: number, time: number, night: number) => void;

export class Batch {
  pos: number[] = [];
  rgb: number[] = [];
  uv: number[] = [];
  index: number[] = [];
  gain = 1;
  private point(k: number, p: P3) {
    const { r, g, b } = colour.setHex(k), f = this.gain;
    this.pos.push(...p);
    this.rgb.push(r * f, g * f, b * f);
  }
  tri(k: number, a: P3, b: P3, c: P3) {
    const i = this.pos.length / 3;
    this.point(k, a); this.point(k, b); this.point(k, c);
    this.index.push(i, i + 1, i + 2);
  }
  quad(k: number, a: P3, b: P3, c: P3, d: P3) {
    const i = this.pos.length / 3;
    this.point(k, a); this.point(k, b); this.point(k, c); this.point(k, d);
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  box(k: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const p = (u: number, v: number, t: number): P3 => [x + u * w / 2, y + v * h / 2, z + t * d / 2];
    for (const s of [-1, 1]) {
      this.quad(k, p(-s,-1,s), p(s,-1,s), p(s,1,s), p(-s,1,s));
      this.quad(k, p(s,-1,s), p(s,-1,-s), p(s,1,-s), p(s,1,s));
      this.quad(k, p(-1,s,s), p(1,s,s), p(1,s,-s), p(-1,s,-s));
    }
  }
  spin(k: number, x: number, y: number, z: number, rings: P2[], n = 10, flute = 0) {
    const pt = (i: number, [r, h]: P2): P3 => {
      const a = angle(i, n), q = r * (i % 2 ? 1 - flute : 1);
      return [x + q * Math.cos(a), y + h, z + q * Math.sin(a)];
    };
    for (let i = 0; i < n; i++) for (let j = 1; j < rings.length; j++)
      this.quad(k, pt(i, rings[j - 1]), pt(i, rings[j]), pt(i + 1, rings[j]), pt(i + 1, rings[j - 1]));
  }
  geometry(lit = true) {
    const g = new THREE.BufferGeometry(), attr = (a: number[], n = 3) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', attr(this.pos)); g.setAttribute('color', attr(this.rgb)); g.setIndex(this.index);
    if (this.uv.length) g.setAttribute('uv', attr(this.uv, 2));
    if (lit) {
      const values = new Float32Array(this.pos.length * 4 / 3);
      for (let i = 0; i < this.pos.length; i += 3) values.set(light(this.pos[i], this.pos[i + 1], this.pos[i + 2]), i * 4 / 3);
      g.setAttribute('lit', new THREE.BufferAttribute(values, 4));
      g.computeVertexNormals();
    }
    return g;
  }
  mesh(m: THREE.Material, lit = true) { return new THREE.Mesh(this.geometry(lit), m); }
}

// All the enamel, stained wood and cast iron can share a draw. Highlights follow the eye.
export function finish(night: THREE.IUniform, gloss = 0.08) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, vertexColors: true, uniforms: { night, gloss: { value: gloss } },
    vertexShader: `
      attribute vec4 lit; uniform float night; varying vec3 tone, n, eye, p, localEye;
      void main(){
        vec4 q = modelViewMatrix * vec4(position,1.);
        eye = -q.xyz; localEye = eye * mat3(modelViewMatrix); p = position; n = normalMatrix * normal;
        tone = color * (lit.rgb + vec3(.68,.79,1.) * lit.a * (1.-night*.96));
        gl_Position = projectionMatrix * q;
      }`,
    fragmentShader: `
      varying vec3 tone, n, eye, p, localEye; uniform float gloss;
      void main(){
        vec3 N = normalize(n) * (gl_FrontFacing ? 1. : -1.);
        vec3 V = normalize(eye), R = reflect(-V,N);
        vec3 up = viewMatrix[1].xyz;
        float a = dot(N,up);
        float grain = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        float shine = pow(max(0.,dot(R,up)),16.) + .24*pow(1.-abs(dot(N,V)),4.);
        vec3 c = tone * (.82 + .24*a + .07*grain) + gloss*shine*vec3(1.,.81,.56);
        // Reflection in the enamel, a second, softer row a hand's breadth behind the bulbs.
        if (p.y > 2.8 && abs(a) > .78 && abs(p.z - 2.45) < 1.96) {
          vec3 v = normalize(localEye);
          float slope = sign(p.z-2.45) * step(1.12,abs(p.z-2.45));
          vec3 face = normalize(vec3(0.,-1.,-slope*.566));
          vec3 ray = reflect(-v,face);
          vec2 hit = p.xz + .135 * ray.xz / max(.18,dot(ray,face));
          vec2 d = vec2((fract((hit.x-.71)/.4122222)-.5)*.4122222,abs(hit.y-2.45)-1.53);
          float reflection = exp(-dot(d,d)*100.) + .26*exp(-d.y*d.y*15.);
          float seam = smoothstep(.486,.5,abs(fract((p.x+3.)/.9275)-.5));
          c = c * (1.-seam*.16) + vec3(1.,.72,.36) * reflection * .82;
        }
        gl_FragColor = vec4(c,1.);
      }`,
  });
}

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d')!;
}
export function surface(g: CanvasRenderingContext2D) {
  const map = new THREE.CanvasTexture(g.canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return map;
}
