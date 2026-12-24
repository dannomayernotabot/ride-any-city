import * as THREE from 'three';
import { light } from './batch';

// One shape, one draw. Keep copies sorted along the aisle so the range of fine detail
// can follow the rider without recalculating transforms or lighting.
export class Stock {
  private items: { x: number; matrix: THREE.Matrix4; colour: THREE.Color }[] = [];
  private q = new THREE.Quaternion();
  private pos = new THREE.Vector3();
  private scale = new THREE.Vector3();
  private angles = new THREE.Euler();
  constructor(private shape: THREE.BufferGeometry, private m: THREE.Material, private lit = true) {}
  put(k: number, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, pitch = 0, roll = 0) {
    const colour = new THREE.Color(k);
    if (this.lit) {
      const [r,g,b,day] = light(x,y,z);
      colour.r *= r + day * 0.36; colour.g *= g + day * 0.43; colour.b *= b + day * 0.5;
    }
    const matrix = new THREE.Matrix4().compose(this.pos.set(x,y,z), this.q.setFromEuler(this.angles.set(pitch,yaw,roll,'YXZ')), this.scale.set(w,h,d));
    this.items.push({ x, matrix, colour });
  }
  hang(group: THREE.Object3D, name: string, radius = Infinity) {
    const items = this.items.sort((a,b) => a.x - b.x);
    const mesh = new THREE.InstancedMesh(this.shape, this.m, items.length);
    mesh.name = name;
    mesh.frustumCulled = false;
    group.add(mesh);
    let lo = -1, hi = -1;
    const show = (x: number, reach = radius) => {
      let a = 0, b = items.length;
      while (a < b && items[a].x < x - reach) a++;
      while (b > a && items[b-1].x > x + reach) b--;
      if (lo === a && hi === b) return;
      lo = a; hi = b;
      mesh.count = b - a; mesh.visible = b > a;
      for (let j = a; j < b; j++) { mesh.setMatrixAt(j-a, items[j].matrix); mesh.setColorAt(j-a, items[j].colour); }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    show(0);
    return show;
  }
}

// Direct sunlight is screened by the roof. Preserve the baked lamp colour even after dark.
export function skin(roughness = 0.39, vertexColors = true) {
  const m = new THREE.MeshStandardMaterial({ vertexColors, roughness, envMapIntensity:0.34, side: THREE.DoubleSide });
  m.defines = { ...m.defines, INSIDE: 1 };
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float facing = dot(normal, normalize(vViewPosition));
      outgoingLight = outgoingLight*.27 + diffuseColor.rgb*(.48 + .69*facing + .34*normal.y)
        + vec3(1.,.8,.61)*pow(max(0.,dot(normal,normalize(vec3(-.28,.63,.75)))), 30.)*(1.-roughness)*.44;
      #include <opaque_fragment>`);
  };
  return m;
}
