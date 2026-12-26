import * as THREE from 'three';
import type { Skis } from '../ski';
import { smooth } from '../shared/geo';
import { patch } from './materials';

const STEPS = 64, FLAKES = 192;
const p = new THREE.Vector3(), across = new THREE.Vector3(), m = new THREE.Matrix4(), colour = new THREE.Color();
const strip = [-1, -.63, -.2, .48, 1], n = strip.length;
const dynamic = (count: number, size: number) => new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);

/** A narrow cut, a blue shadow on one wall and a raised lip on the other. Both tracks in one draw. */
function tracks() {
  const g = new THREE.BufferGeometry(), count = STEPS * 2 * n, index = [];
  g.setAttribute('position', dynamic(count, 3)); g.setAttribute('color', dynamic(count, 4));
  for (let i = 1; i < STEPS; i++) for (let j = 0; j < 2*n; j++) if (j % n) {
    const k = i*2*n + j;
    index.push(k-2*n-1, k-1, k, k, k-2*n, k-2*n-1);
  }
  g.setIndex(index);
  // Scale the light already on the snow by (1 + colour - alpha), including shadows and pools of floodlight.
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -22, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  mat.forceSinglePass = true;
  return new THREE.Mesh(g, mat);
}

/** One instanced sheet for each tuft or ice crystal. Face the eye, light as snow pointing up. */
function spray(flood: THREE.IUniform) {
  const g = new THREE.PlaneGeometry(2, 2);
  for (let i = 0; i < 4; i++) g.attributes.normal.setXYZ(i, 0, 1, 0);
  const mat = patch(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false }), 'ski spray',
    ['varying vec2 corner;', 'corner = position.xy; transformed = transpose(mat3(viewMatrix)) * position;'],
    ['varying vec2 corner; uniform float uFlood;', /* glsl */ `
      float sMetal = 0., sRough = .86, grain = vColor.g, edge = dot(corner, corner);
      float fleck = vnoise(corner * 7. + vColor.b * 50.);
      float alpha = grain > .5 ? 1. - smoothstep(.12, .89, edge) :
        (1. - smoothstep(.01, 1., edge)) * (.13 + .74 * fleck * vnoise(corner * 16. + vColor.b));
      float flash = grain * smoothstep(.6, 1., vColor.b) * (.6 + .4*sin(uTime*29. + vColor.b*70.));
      vec3 snow = vec3(.78, .87, 1.);
      diffuseColor = vec4(snow * (1.18 + uFlood * 15. + flash), alpha * vColor.r);
      vec3 sGlow = snow * (mix(.54,.065,uNight) + .84*uFlood + flash * (2. + uFlood));
    `, ''], undefined, { uFlood: flood });
  mat.defines = { ...mat.defines, SHEET: '' };
  const mesh = new THREE.InstancedMesh(g, mat, FLAKES);
  mesh.setColorAt(0, colour); mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.receiveShadow = true; mesh.renderOrder = 6;
  return mesh;
}

interface Foot { e: number; ski: THREE.Mesh }
export class SkiSnow {
  readonly group = new THREE.Group();
  private flood = { value: 0 };
  private cuts = tracks(); private mist = spray(this.flood);
  private rows = Array.from({ length: STEPS }, () => ({ points: new Float32Array(n*6), at: 0, gap: false }));
  private flakes = Array.from({ length: FLAKES }, () => ({ pos: new THREE.Vector3(), v: new THREE.Vector3(), age: 1, life: 0, seed: 0, grain: false, size: 0, alpha: 0 }));
  private head = 0; private count = 0; private next = 0; private due = 0; private last = -1; private distance = -1; private gap = true;
  constructor() {
    this.group.matrixAutoUpdate = false;
    this.mist.frustumCulled = this.cuts.frustumCulled = false;
    this.group.add(this.cuts, this.mist);
  }

  /** Leave the last tracks behind when changing gear. */
  clear() {
    this.group.visible = false; this.count = this.due = 0; this.distance = this.last = -1; this.gap = true;
    for (const f of this.flakes) f.life = 0;
  }

  private cut(s: Skis, body: THREE.Matrix4, pair: Foot[]) {
    const row = this.rows[this.head];
    row.gap = this.gap; row.at = this.distance = s.distance; this.gap = false;
    let i = 0;
    for (const { ski } of pair) {
      const edge = Math.sin(ski.rotation.z);
      p.set(-.058*edge,0,.36).applyQuaternion(ski.quaternion).add(ski.position).applyMatrix4(body);
      across.set(1,0,0).applyQuaternion(ski.quaternion).transformDirection(body);
      const width = .068 - .037*Math.abs(edge) + .08*s.stop;
      for (const u of strip) {
        const x = p.x + across.x*u*width, z = p.z + across.z*u*width;
        row.points[i++] = x; row.points[i++] = s.hill.land(x,z) + .009; row.points[i++] = z;
      }
    }
    this.head = (this.head+1)%STEPS; this.count = Math.min(STEPS,this.count+1);
    const g = this.cuts.geometry, { position, color } = g.attributes;
    for (let j = 0; j < this.count; j++) {
      const r = this.rows[(this.head+STEPS-1-j)%STEPS];
      position.array.set(r.points, j*6*n);
      // Leave a break at both ends of a jump. Fade the oldest cuts before recycling them.
      const gap = r.gap || (j && this.rows[(this.head+STEPS-j)%STEPS].gap);
      const strength = gap ? 0 : (1-smooth(STEPS*.66,STEPS-1,j)) * (1-smooth(13,22,s.distance-r.at));
      for (let k = 0; k < n*2; k++) {
        const a = k%n, lip = a === 3 ? .18*strength : 0, shade = (a === 1 ? .39 : a === 2 ? .19 : 0)*strength;
        color.setXYZW(j*2*n+k, lip, lip + .06*shade, lip + .16*shade, shade);
      }
    }
    position.needsUpdate = color.needsUpdate = true; g.setDrawRange(0,(this.count-1)*12*(n-1));
  }

  update(s: Skis, body: THREE.Matrix4, pair: Foot[], speed: number, time: number) {
    // Points stay where the skier left them as the camera and the whole figure move on.
    if (time < this.last || s.distance < this.distance || (!s.distance && this.count)) this.clear();
    this.group.matrix.copy(body).invert(); this.group.visible = true;
    const dt = this.last < 0 ? 0 : Math.min(.06, time-this.last);
    this.last = time; this.flood.value = s.flood;
    const down = body.elements[13] <= s.y + .001;
    if (!down) this.gap = true;
    else if (s.distance && (this.gap || s.distance-this.distance > .14)) this.cut(s,body,pair);
    this.cuts.visible = this.count > 1;

    const power = Math.min(1, 1.28*s.spray + s.impact*.98), stop = s.stop*power;
    const side = Math.sign(s.skid + s.lean);
    if (down && speed > .1) this.due += dt * (Math.min(speed,14)*2 + power*195 + stop*130);
    motion.setFromMatrix4(body);
    while (this.due >= 1) {
      this.due--; const f = this.flakes[this.next]; this.next = (this.next+1)%FLAKES;
      const { ski,e } = pair[Math.random() < .5 - .32*side ? 0 : 1], seed = Math.random();
      const out = side && s.plough < .3 ? -side : e, kick = power*(.42 + .58*seed);
      f.seed = seed; f.age = 0; f.grain = Math.random() < .49;
      f.life = .18 + kick*(.28 + .35*stop);
      f.size = f.grain ? .003 + seed*.008 : .085 + .15*kick + .15*stop;
      f.alpha = (.24 + .76*Math.sqrt(power)) * (f.grain ? 1 : .87);
      f.pos.set(out*.05, .028, .67 - Math.random()*(.25 + .92*stop)).applyQuaternion(ski.quaternion).add(ski.position).applyMatrix4(body);
      f.v.set(out*(.24 + (2.2 + 2*stop)*kick), .4 + kick*(1.83 + stop*1.4), (Math.random()-.53)*1.7 - speed*.25);
      f.v.applyMatrix3(motion);
    }
    let count = 0;
    for (const f of this.flakes) {
      if (f.age >= f.life) continue;
      const t = f.age/f.life, size = f.size * (f.grain ? 1 : .65 + 1.4*t);
      f.pos.addScaledVector(f.v,dt); f.v.y -= dt*(f.grain ? 9.8 : 5.3); f.age += dt;
      this.mist.setMatrixAt(count, m.makeScale(size,size,size).setPosition(f.pos));
      this.mist.setColorAt(count++, colour.setRGB(f.alpha*(1-t*t), +f.grain, f.seed));
    }
    this.mist.visible = count > 0; this.mist.count = count;
    if (count) this.mist.instanceMatrix.needsUpdate = this.mist.instanceColor!.needsUpdate = true;
  }
}
const motion = new THREE.Matrix3();
