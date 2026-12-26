import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { box, dye, flood, group, made, plate, type Parts } from '../../../src/landmarks/kit';

// The nine panes along Bagley are 1.23 m apart. Keep the light and the room behind each opening.
function tamales() {
  const wall = new THREE.Shape(), trim: Parts = [], iron = 0x26262a;
  wall.moveTo(-5.52,-.15); wall.lineTo(5.52,-.15); wall.lineTo(5.52,4.4); wall.lineTo(-5.52,4.4); wall.closePath();
  for (const x of [2.46,-1.23,-4.92]) {
    const hole = new THREE.Path();
    hole.moveTo(x-.38,.93); hole.lineTo(x-.38,2.32); hole.absarc(x,2.32,.38,Math.PI,0,true);
    hole.lineTo(x+.38,.93); hole.closePath(); wall.holes.push(hole);
    for (let i = -5; i <= 5; i++) {
      const a = i * Math.PI / 11;
      trim.push(dye(box(.12,.16,.07,0,.46,0).rotateZ(a).translate(x,2.32,-.14),i % 2 ? 0x944635 : 0xb46240));
    }
    for (const k of [-2,-1,0,1,2]) trim.push(dye(box(.027,1.82,.032,x+k*.14,1.82,-.08),iron));
    for (const y of [1.12,2.19,2.28]) trim.push(dye(box(.8,.038,.039,x,y,-.085),iron));
    trim.push(dye(box(.98,.105,.29,x,.91,-.09),0xc1936d));
  }
  trim.push(dye(box(1.19,2.45,.11,3.69,1.4,-.17),iron),dye(box(1.05,2.36,.09,3.69,1.38,-.21),0xb62d25),
    dye(box(.17,1.33,.04,4,1.68,-.26),0x282f38),dye(box(.06,.37,.08,3.3,1.24,-.29),0xeac473));
  return group(made([plate(wall,.18,-.14,0x904b37,6)],'brick'), made(trim,'paint'));
}

export default [{
  name: "Evie's Tamales", lat: 42.3231156, lon: -83.0857238, look: 156.5,
  build: tamales, move(o, _, night) { flood(o, night, 0xffc185, .09); },
}] satisfies Landmark[];
