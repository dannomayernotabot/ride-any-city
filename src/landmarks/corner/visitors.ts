import * as THREE from 'three';
import { place, Under } from '../../scene/many';
import { folk, outfit, OWN, type Person } from '../../scene/people';
import type { Site } from '.';

// Fold the illustrated arms of m007 after skinning. The sleeves stay attached to the
// shoulders and the same two bends are applied to the silhouette in the shadow map.
function phone<T extends THREE.Material>(source: T) {
  const m = source.clone();
  m.defines = { ...source.defines };
  m.onBeforeCompile = (s,renderer) => {
    source.onBeforeCompile(s,renderer);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      vec3 lift_(vec3 p, vec3 rest, float mode) {
        float side = sign(rest.x), arm = smoothstep(.172,.255,abs(rest.x))*smoothstep(.75,.87,rest.y);
        if(arm == 0. || mode < .5) return p;
        if (mode > 2.5) {
          if (side > 0.) return p;
          float reach = smoothstep(.35,.58,abs(rest.x));
          return p+vec3(-.075,.36,.07)*reach;
        }
        vec3 elbow = vec3(side*.253,1.102,-.094), shoulder = vec3(side*.19,1.415,-.049);
        float fold = smoothstep(.365,.456,abs(rest.x)), high = step(1.5,mode);
        float a = fold * (1.42 + .08*high), b = .69 + high*.39;
        vec3 q = p - elbow;
        q.yz = mat2(cos(a),sin(a),-sin(a),cos(a))*q.yz;
        q += elbow - shoulder;
        q.yz = mat2(cos(b),sin(b),-sin(b),cos(b))*q.yz;
        q.x -= side * fold * (.1 + .13*smoothstep(.435,.62,abs(rest.x)));
        return mix(p,q+shoulder,arm);
      }`).replace('#include <project_vertex>', 'transformed = lift_(transformed,position,gait.z);\n#include <project_vertex>');
  };
  m.customProgramCacheKey = () => source.customProgramCacheKey() + '-phone';
  return m;
}

function batch(person: Person, level: number, max: number, holds: boolean) {
  const original = person.shapes[level], g = new THREE.BufferGeometry();
  for (const [k,v] of Object.entries(original.attributes)) g.setAttribute(k,v.clone());
  g.setIndex(original.index!.clone());
  const own = OWN.map((k) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(max*4),4);
    g.setAttribute(k,a); return a;
  });
  const m = new THREE.InstancedMesh(g, holds ? phone(person.look) : person.look, max);
  m.castShadow = level !== 2; m.receiveShadow = true;
  m.customDepthMaterial = holds ? phone(person.shade) : person.shade;
  if (holds) m.material.addEventListener('dispose', () => m.customDepthMaterial!.dispose());
  else m.userData.shared = true;
  m.frustumCulled = false; m.visible = false; m.count = 0;
  return { m, own };
}

// Reuse the city's scans, walk cycles and clothes. Only allocate groups we actually use.
export class Visitors {
  private groups = new Map<number, ReturnType<typeof batch>>();
  private people = new Map<number, { clothes: number[]; last: THREE.Vector4 }>();
  private delta = new THREE.Vector3();
  private cast?: Person[];
  readonly shadow: Under;
  constructor(private site: Site, private root: THREE.Group, private capacity: number) {
    this.shadow = new Under(capacity + 3);
    this.shadow.mesh.userData.shared = true;
    root.add(this.shadow.mesh);
    const cancel = folk((people) => { this.cast = people; });
    this.shadow.mesh.addEventListener('dispose', cancel);
  }
  begin() {
    this.shadow.n = 0;
    for (const { m } of this.groups.values()) m.count = 0;
  }
  put(id: number, seed: number, level: number, x: number, y: number, z: number, yaw: number, size = 1, lean = 0, step = 0, walk = 0, hold = 0) {
    if (!this.cast) return;
    this.site.solid(x,z,.24*size);
    const key = id*3+level, p = this.cast[id];
    if (!this.groups.has(key)) {
      const g = batch(p,level,this.capacity,id === 11);
      this.groups.set(key,g); this.root.add(g.m);
    }
    const { m, own } = this.groups.get(key)!, i = m.count++;
    place(m.instanceMatrix.array as Float32Array,i,x,y,z,yaw,0,size,lean);
    // Instance order changes as people approach the rider. Track the previous
    // position by person and turn the displacement into world metres for the film.
    if (!this.people.has(seed)) this.people.set(seed, { clothes: outfit(seed,p), last: new THREE.Vector4(x,y,z,step) });
    const { clothes: c, last } = this.people.get(seed)!;
    const v = this.delta.set(x-last.x,y-last.y,z-last.z).applyQuaternion(this.root.parent!.quaternion);
    if (v.lengthSq() > 1) v.set(0,0,0);
    own[0].setXYZW(i,step,walk,hold,level === 0 ? Math.max(0,step-last.w) : 0);
    own[3].setXYZW(i,v.x,v.y,v.z,0);
    last.set(x,y,z,step);
    own[1].setXYZW(i,c[0],c[1],c[2],c[3]); own[2].setXYZW(i,c[4],c[5],c[6],c[7]);
    if (level < 2) this.shadow.put(.72,.68,.52,x,y,z,yaw);
  }
  end() {
    for (const { m, own } of this.groups.values()) {
      m.visible = !!m.count;
      if (m.visible) { m.instanceMatrix.needsUpdate = true; for (const a of own) a.needsUpdate = true; }
    }
    this.shadow.done();
  }
}
