import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { box, dye, group, join, lathe, type Parts } from '../../../src/landmarks/kit';

// The map supplies the five towers, even from across the river. Follow their
// roof elevations in metres above sea level without waiting for street tiles.
function crowns() {
  const red = 0xff0905, p: Parts = [lathe([[20.1,390],[20.1,394]],0xabc6dc)];
  for (const [x,z,top] of [[-46.2,-49,337.6],[46.5,-48.1,335.2],[-47.4,46.1,336.1],[47.4,46.4,334.1]]) {
    for (let i=0;i<8;i++) {
      const diagonal = i%2;
      p.push(dye(box(diagonal?24.7:12.6,3.2,1,0,-1.6,diagonal?20.85:23.2)
        .rotateY(i*Math.PI/4).translate(x,top,z),red));
    }
    // Narrow illuminated ribs on the round outer shafts.
    for (const a of [-1,1]) p.push(lathe([[5.93,203],[5.93,top+3]],red,4,a*1.5-.19,.38)
      .translate(x,0,z+Math.sign(z)*28.5));
  }
  return group(new THREE.Mesh(join(p),new THREE.MeshBasicMaterial({vertexColors:true})));
}

export default [{
  name: 'Renaissance Center lights', lat: 42.3289835, lon: -83.039758, look: 330.5, roaming: true,
  build: crowns,
  visit(o,_,night,x,z,world) {
    const lamps = o.children[0] as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
    const at = o.position, size = world.tile(at.x+x,at.z+z)?.data.size ?? 0;
    // Wait for the towers themselves, not just the first square of the skyline.
    lamps.visible = night > .01 && (!!world.tile(at.x,at.z) || world.skyline.children.some(({position:p}) =>
      at.x >= p.x && at.x < p.x+size && at.z >= p.z && at.z < p.z+size));
    // From the island a whole strip is less than one pixel wide.
    lamps.material.color.setScalar((2.4+27*THREE.MathUtils.smoothstep(Math.hypot(x,z),650,3000))*night);
    return false;
  },
}] satisfies Landmark[];
