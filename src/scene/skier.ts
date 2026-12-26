import * as THREE from 'three';
import type { Skis } from '../ski';
import type { World } from '../world';
import { clamp, smooth } from '../shared/geo';
import { patch } from './materials';
import { join } from './models';
import { lights, READABLE } from './readable';
import { ankle, equipment, goggles, ribs, staff } from './ski-kit';
import { SkiSnow } from './ski-snow';
import type { Aloft, Ride } from './cyclist';

const Y = new THREE.Vector3(0,1,0), p = new THREE.Vector3();
const mix = THREE.MathUtils.lerp, base = new THREE.Matrix4();
// Sample both steel edges and the middle of long spans where they cross a ridge.
const contact = ribs.flatMap(([z,w,y],i) => {
  const next = ribs[i+1], points = [new THREE.Vector3(w,y,z), new THREE.Vector3(-w,y,z)];
  if (next && next[0]-z > .1) for (const x of [1,-1]) points.push(new THREE.Vector3(x*(w+next[1])/2,(y+next[2])/2,(z+next[0])/2));
  return points;
});

/** One draw, including the hinges. The shadow follows the same seven rigid parts without a bone texture. */
function together(parts: THREE.Mesh[], material: THREE.MeshStandardMaterial) {
  const g = join(parts.map(o => o.geometry)), piece = new Uint8Array(g.attributes.position.count);
  let start = 0;
  parts.forEach((o,i) => { const end = start + o.geometry.attributes.position.count; piece.fill(i,start,end); start = end; });
  g.setAttribute('piece', new THREE.BufferAttribute(piece,1));
  const mesh = new THREE.Mesh(g,material), shadow = new THREE.MeshDepthMaterial();
  const pose = { value: parts.map(o => o.matrix) };
  for (const m of [material,shadow]) {
    const compile = m.onBeforeCompile;
    m.customProgramCacheKey = () => m === shadow ? 'skis-shadow' : 'skis';
    m.onBeforeCompile = function(s,r) {
      compile.call(this,s,r); s.uniforms.uKit = pose;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\nattribute float piece; uniform mat4 uKit[${parts.length}];`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = mat3(uKit[int(piece)]) * objectNormal;')
        .replace('#include <begin_vertex>', 'vec3 transformed = (uKit[int(piece)] * vec4(position,1.)).xyz;');
    };
  }
  mesh.customDepthMaterial = shadow; mesh.frustumCulled = false;
  mesh.renderOrder = 9; mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Works in the plane of the snow, along the skis. Feet and hands have the same targets as the bindings and grips. */
export class Skier {
  readonly group = new THREE.Group();
  readonly show = { value: 0 };
  readonly snow = new SkiSnow();
  private pair; private glasses; private kit; private held = false;
  constructor() {
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, alphaToCoverage: true }), 'skis',
      ['attribute float finish; varying float kind; varying vec3 localAt;', 'kind = finish; localAt = position;'],
      ['uniform float uShow; varying float kind; varying vec3 localAt;', /* glsl */ `
      float sRough = .45, sMetal = .08; vec3 sGlow = vec3(0.), c = vColor.rgb;
      if (kind > 2.5) { sMetal = .56; sRough = .13; }
      else if (kind > 1.5) {
        float z = abs(localAt.z + localAt.x * 1.7), timber = vnoise(localAt.xz * vec2(320., 7.));
        c = mix(c, vec3(.015, .054, .09), step(.53, z));
        if (abs(z-.50)<.01 || abs(z-.61)<.021) c = vec3(.86,.80,.65);
        if (z > .78) c = vec3(.75,.16,.024);
        c *= .8 + .38 * timber; sRough = .29;
      } else if (kind > .5) { sMetal = .68; sRough = .28; }
      diffuseColor = vec4(c, uShow);`, /* glsl */ `
      if (kind > 2.5) {
        vec3 r = normalize((vec4(reflect(-normalize(vViewPosition), normal), 0.) * viewMatrix).xyz);
        vec3 tint = mix(vec3(.9,.28,.12),vec3(.08,.6,.96),smoothstep(-.5,.35,r.y));
        sGlow = (street_(r) * .53 + (.08 + .19 * smoothstep(.1,.7,-r.y))) * tint;
      }`], lights, { ...READABLE, uShow: this.show });
    const mesh = (g: THREE.BufferGeometry) => new THREE.Mesh(g,m);
    const { ski, cuff } = equipment(), pole = staff();
    this.pair = ([1,-1] as const).map(e => ({ e, ski: mesh(ski), cuff: mesh(cuff), pole: mesh(pole), was: new THREE.Matrix4() }));
    this.glasses = mesh(goggles());
    const [a,b] = this.pair;
    this.kit = together([this.glasses,a.ski,b.ski,a.cuff,b.cuff,a.pole,b.pole],m);
    this.group.add(this.kit,this.snow.group);
  }

  private leg(e: 1 | -1, knee: number) {
    const { ski } = this.pair[e > 0 ? 0 : 1];
    const to = ankle.clone().applyQuaternion(ski.quaternion).add(ski.position);
    return { to, knee, boot: ski.quaternion };
  }

  hold() { this.held = true; for (const { ski, was } of this.pair) was.copy(ski.matrix); }

  /** Carry the skis with the legs as the pack takes the weight. */
  private settle(k: number, way: THREE.Matrix4, body: THREE.Matrix4, w: World) {
    for (const { ski, was } of this.pair) {
      if (k < 1 && this.held) {
        const m = new THREE.Matrix4().multiplyMatrices(way, was);
        ski.position.lerp(p.setFromMatrixPosition(m),1-k);
        ski.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(m),1-k);
      }
      this.support(ski,body,w);
    }
    if (k >= 1) this.held = false;
  }

  /** Keep the tails and shovels clear where two triangles of terrain meet under one ski. */
  private support(ski: THREE.Mesh, body: THREE.Matrix4, w: World) {
    ski.updateMatrix(); base.multiplyMatrices(body,ski.matrix);
    let lift = 0;
    for (const point of contact) {
      p.copy(point).applyMatrix4(base);
      lift = Math.max(lift, w.land(p.x,p.z) - p.y + .004);
    }
    // Move straight up rather than along the normal, which would shift the edge across the hill.
    const b = body.elements;
    if (lift) ski.position.addScaledVector(p.set(b[1],b[5],b[9]),lift);
  }

  pose(s: Skis, v: number, time: number, look: number, body: THREE.Matrix4, k: number, way: THREE.Matrix4) {
    const { plough, crouch, stop, skid } = s, push = s.push * (1-s.tuck), tuck = s.tuck * (1-.6*crouch);
    const stroke = Math.sin(s.phase) * push, plant = Math.cos(s.phase) * push, fast = smooth(.2,8,v);
    const lean = s.lean * (1-stop) + .31*skid, turn = Math.abs(lean);
    const low = Math.min(.39, .093*fast + .135*tuck + .17*crouch + .085*stop + .20*turn + .036*plough + .035*stroke);
    const hips = new THREE.Vector3(lean*.63, .899-low, .077 + low*.59 - turn*.075);
    const counter = .84*skid + .22*lean, bow = .31 + fast*.15 + tuck*.68 + stroke*.23 + .25*crouch;
    this.kit.geometry.setDrawRange(0,Infinity);
    for (const { e, ski } of this.pair) {
      const edge = -.99*lean + e*plough*.22;
      ski.position.set(e*(.153 + .146*plough + .07*stop - .025*tuck), 0, -e*(lean*.2 + .097*stroke));
      ski.rotation.set(0,e*.246*plough,edge,'YXZ');
    }
    this.settle(k,way,body,s.hill);
    this.snow.update(s,body,this.pair,v,time);
    const grip = (e: 1 | -1) => {
      const { pole } = this.pair[e > 0 ? 0 : 1];
      const h = .17 + .071*fast - .075*tuck - e*lean*.19 + .13*plant - .067*stroke;
      pole.position.set(e*(.39 - .23*tuck + .11*turn), h, -.447 - .425*tuck + .235*stroke - .195*plant + .035*lean*e);
      pole.position.applyAxisAngle(Y,counter).add(hips);
      const spread = e*(.2 + .14*turn - .07*tuck + .18*stop), plantAngle = Math.acos(clamp(pole.position.y / (1.15 * Math.cos(spread)),0,1));
      const swing = mix(.82 + .09*fast, plantAngle + .36*smooth(-.3,.97,-Math.cos(s.phase)), push);
      pole.rotation.set(-mix(Math.max(plantAngle,swing),1.49,tuck),counter,spread,'YXZ');
      return { at: pole.position, along: new THREE.Vector3(0,-e,0).applyQuaternion(pole.quaternion) };
    };
    const ride: Ride = { v, tuck, time, lean: -s.roll - lean*.26, bend: 0, lookYaw: clamp(look - skid + lean*.28,-1.25,1.25), lookPitch: -s.pitch*.66, side: 1, bars: 0, phase: 0, stand: 0, foot: 0, brake: 0, push: 0, give: 0, slip: 0, lift: 0, shake: 0 };
    const leg = (e: 1 | -1) => this.leg(e, lean*.65 + e*(.08 - plough*.39));
    return { ride, grip, free: { hips, bow: bow + s.pitch*.68, side: -s.roll*.76 - lean*.08, counter, bank: lean*.26, shrug: 0, stand: 1, leg } };
  }

  /** The hands go to the jetpack controls. Let the skis stream back together and level them before touchdown. */
  fly(s: Aloft, k: number, way: THREE.Matrix4, w: World, body: THREE.Matrix4) {
    // The two poles come last in the draw. Stow them to free both hands.
    const g = this.kit.geometry;
    g.setDrawRange(0,g.attributes.position.count - 2*this.pair[0].pole.geometry.attributes.position.count);
    const up = smooth(.04,1.2,s.high), trail = up*(1-s.ready)*clamp(.15 + s.v*.014, .15,.56);
    for (const { e, ski } of this.pair) {
      ski.quaternion.copy(s.ground).slerp(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-trail*.35), up);
      ski.position.set(e*.154,.014 + .135*up,trail*.51-e*.062).applyQuaternion(ski.quaternion);
    }
    if (up < 1 || k < 1) this.settle(k,way,body,w);
    return (e: 1 | -1) => this.leg(e,e*.1);
  }

  fit(head: THREE.Matrix4, shin: (side: 1 | -1) => THREE.Vector3) {
    this.glasses.matrix.copy(head);
    for (const { e, ski, cuff, pole } of this.pair) {
      cuff.position.copy(ankle).applyQuaternion(ski.quaternion).add(ski.position);
      cuff.quaternion.setFromUnitVectors(p.copy(Y).applyQuaternion(ski.quaternion),shin(e)).multiply(ski.quaternion);
      ski.updateMatrix(); cuff.updateMatrix(); pole.updateMatrix();
    }
  }
}
