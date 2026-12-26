import * as THREE from 'three';
import { flood, rect, shine } from '../../src/landmarks/kit';
import type { Landmark } from '../../src/landmarks';

// What stands in places/ comes when the rider gets near, and never before the first picture. The streets and houses around it are laid sooner.
// So what they have to know is written here: where it stands, what it replaces and what nobody rides through. test/steamboat.test.ts compares it with the models.

const from = (load: () => Promise<{ default: Landmark[] }>, near: number, ...places: Omit<Landmark, 'build' | 'late'>[]): Landmark[] => places.map((place) => ({
  ...place, build: () => new THREE.Group(),
  late: { near, load: () => load().then((m) => m.default.find((k) => k.name === place.name)!) },
}));
/** A boulder with six sides, from its middle and size. */
const stone = ([x, z, r]: number[]) => Array.from({ length: 6 }, (_, i): [number, number] => [x + Math.cos(i * 1.0472) * r, z + Math.sin(i * 1.0472) * r]);

// Use the same outline for the streets and for the finished model.
const lodges = () => import('./places/square-lodges');
export function atBase(part: keyof Awaited<ReturnType<typeof lodges>>, plan: Omit<Landmark,'build'>): Landmark {
  return { ...plan, build: () => new THREE.Group(), late: { near: 1250, async load() {
    const draw = (await lodges())[part], ring=plan.body![0];
    // Wait for the ground at both ends before laying the sills.
    const fit: Landmark['fit'] = ['grand','shops','christie','sheraton'].includes(part) ? (o,land) => {
      if (o.children.length) return;
      const {x,y,z}=o.position, c=Math.cos(o.rotation.y), s=Math.sin(o.rotation.y);
      const at=(u:number,v:number)=>land(x+c*u+s*v,z-s*u+c*v);
      if (ring.some(([u,v])=>at(u,v)===null)) return;
      o.add(draw(ring,(u,v)=>(at(u,v)??y)-y));
      delete o.userData.dusk;
    } : undefined;
    return { ...plan, build: () => fit ? new THREE.Group() : draw(ring), fit, move(o,_time,night) {
      if (o.userData.dusk === night) return;
      o.userData.dusk = night; flood(o,night,0xffbd81,.38,13); shine(o,night,1.35);
    } };
  } } };
}

// Turn each row of pillars into the landmark's frame, as in everyday-shops.
const post = (w: number, x: number, z: number, turn = -180) => {
  const a = turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return rect(w,w,x,z).map(([u,v]): [number,number] => [u*c-v*s,u*s+v*c]);
};
const doors = (...free: [number, number, number][]) => ({ width: 0, noParking: 0, free });

const skiing = async () => {
  const [{ skiers }, { pylons }] = await Promise.all([import('./places/slope-skiers'), import('./places/pylons')]);
  return { default: skiers(pylons) };
};
export default [
  // Lincoln Avenue and Howelsen Hill, around the start.
  ...from(() => import('./places/lincoln-fronts'), 1000, { name: 'Lincoln Avenue storefronts', lat: 40.486779, lon: -106.835722, look: 0 }),
  ...from(() => import('./places/ninth-books'), 700, { name: 'Ninth and Lincoln shops', lat: 40.4866038, lon: -106.835742, look: 37.69 }),
  ...from(() => import('./places/yampa-ninth'), 600,
    { name: 'Backdoor Sports frontage', lat: 40.4857367, lon: -106.8365264, look: 35.87,
      frontage: { width: 0, noParking: 0, lights: [[-2.94,2.52,-.82,4,4,0,0,1,.72,.43]] },
      body: [[[-2.35,-.92],[.15,-.92],[.15,0],[-2.35,0]]] },
    { name: 'Mountain Tap frontage', lat: 40.4864785, lon: -106.837164, look: 217.76,
      frontage: { width: 0, noParking: 0, wall: [-4.275,0,4.275,0], free: [[-.6,-13,.65]], lights: [[0,2.33,-.91,5,4,0,0,1,.65,.34]] } }),
  ...from(() => import('./places/sixth-corner'), 800, { name: 'Alpen Glow corner', lat: 40.4848196, lon: -106.8327298, look: 37.37 }),
  ...from(() => import('./places/lincoln-lanterns'), 1400, { name: 'Lincoln Avenue lanterns', lat: 40.486779, lon: -106.835722, look: 0 }),
  ...from(() => import('./places/lincoln-tree-lights'), 2000, { name: 'Lincoln Avenue tree lights', lat: 40.486779, lon: -106.835722, look: 38 }),
  ...from(() => import('./places/howelsen-wood'), 3000, { name: 'Howelsen wood', lat: 40.48235, lon: -106.84033 }),
  ...from(() => import('./places/howelsen-runout'), 600, { name: 'Howelsen landing snow', lat: 40.4834964, lon: -106.8391684 }),
  ...from(() => import('./places/ski-jumpers'), 1300,
    { name: 'Howelsen ski jumpers', lat: 40.48261, lon: -106.84031, look: 39 },
    { name: 'Howelsen young jumpers', lat: 40.48292, lon: -106.84029, look: 40 }),
  ...from(skiing, 1500, { high: true, roaming: true, name: 'Skiers on Howelsen Hill', lat: 40.483323, lon: -106.838484 }),
  ...from(() => import('./places/night-skiing'), 3000, { name: 'Howelsen Hill night skiing', lat: 40.4815, lon: -106.839 }),
  // The mountain village and the way there.
  ...from(() => import('./places/transit-centres'), 700, ...[
    { name: 'Stockbridge boarding', lat: 40.4938197, lon: -106.849989, look: 195, walk: false },
    { name: 'Gondola boarding', lat: 40.457697, lon: -106.805863, look: 325, walk: true },
  ].map(({ walk, ...place }): Omit<Landmark, 'build'> => ({
    ...place,
    frontage: { width: 0, noParking: walk ? 0 : 5, level: walk ? [0,-0.9,2.35,2.1] : undefined, lights: [[0,2.88,-0.24,5,5,0,0,1,0.8,0.55]] },
    body: [[[-1.86,-0.78],[-1.64,-0.78],[-1.64,0.06],[1.64,0.06],[1.64,-0.78],[1.86,-0.78],[1.86,0.94],[-1.86,0.94]]],
    // Wheels rise to the finished pad. At Gondola the approach follows the slope of the walk.
    floor() {
      const p = [-2.35,-2.05,2.35,-2.05,2.35,1.15,-2.35,1.15], paving = { rgb: 0x999893, kind: 1, f: { x: 0, z: 0, dx: 1, dz: 0 } };
      const apron = walk ? [{ ...paving, p: [-2.35,-5.23,2.35,-2.26,2.35,-2.05,-2.35,-2.05], up: 0.035 }] : [];
      return { x: 0, z: 0, own: [p, ...apron.map((a) => a.p)], kerbs: [], slabs: [
        { ...paving, p, up: 0.16, share: [1,1,1,1], level: [0.16,0.16,0.16,0.16], under: 0.08 }, ...apron] };
    },
  }))),
  ...from(skiing, 3980, { high: true, roaming: true, name: 'Skiers on Mount Werner', lat: 40.455, lon: -106.772 }),
  ...from(() => import('./places/night-skiing'), 5000,
    { name: 'Christie Peak night skiing', lat: 40.458, lon: -106.796,
      spots: [[520,98,29],[493.8,90,29],[467.5,82,29],[441.3,74,29],[415,66,29],[386.7,57.3,29],[358.3,48.7,29],[330,40,29],[305.7,35.3,29],[281.3,30.7,29],[257,26,29],[649,196,17],[634.2,188.2,17],[619.3,180.3,17],[604.5,172.5,17],[589.7,164.7,17],[574.8,156.8,17],[560,149,17],[546.7,138.7,17],[533.3,128.3,17],[520,118,17],[250,24,15],[235.7,17,15],[221.4,10,15],[207.1,3,15],[192.9,-4,15],[178.6,-11,15],[164.3,-18,15],[150,-25,15],[135.7,-32,15],[121.4,-39,15],[107.1,-46,15],[92.9,-53,15],[78.6,-60,15],[64.3,-67,15],[50,-74,15],[674,262,14],[672,252,14],[670,242,14],[664.8,230.5,14],[659.5,219,14],[654.3,207.5,14],[649,196,14],[430,-12,20],[409.4,-17.6,20],[388.9,-23.1,20],[368.3,-28.7,20],[347.8,-34.2,20],[327.2,-39.8,20],[306.7,-45.3,20],[286.1,-50.9,20],[265.6,-56.4,20],[245,-62,20],[224.4,-67.6,20],[203.9,-73.1,20],[183.3,-78.7,20],[162.8,-84.2,20],[142.2,-89.8,20],[121.7,-95.3,20],[101.1,-100.9,20],[80.6,-106.4,20],[60,-112,20],[500,-60,15],[495.8,-75.2,15],[491.5,-90.5,15],[487.3,-105.7,15],[483,-121,15],[472.8,-132,15],[462.6,-143,15],[452.4,-154,15],[442.2,-165,15],[432,-176,15],[419.3,-183.5,15],[406.5,-191,15],[393.8,-198.5,15],[381,-206,15],[368.3,-213.5,15],[355.5,-221,15],[342.8,-228.5,15],[330,-236,15]] }),
  atBase('range', { name: 'The Range', lat: 40.45704, lon: -106.804514, look: 9, clear: 14, body: [rect(47,14.4)] }),
  atBase('shops', { name: 'Gondola Square shops', lat: 40.457322, lon: -106.805338, look: 118, clear: 10,
    body: [[[-42,-5],[-23,-5],[-23,-24],[-3,-24],[-3,-5],[14,-5],[14,-14],[42,-14],[42,13],[32,13],[32,-2],[24,-2],[24,17],[-23,17],[-23,11],[-42,11]]] }),
  atBase('store', { name: 'Wild Blue service building', lat: 40.458288, lon: -106.802898, look: 253, body: [rect(10.9,7.3)] }),
  atBase('edgemont', { name: 'Edgemont Building A', lat: 40.457824, lon: -106.800004, look: 335.4, clear: 14, body: [rect(71,23)] }),
  atBase('bear', { name: 'Bear Claw II', lat: 40.458162, lon: -106.799, look: 335.4, clear: 14, body: [rect(88,20)] }),
  ...from(() => import('./places/square-directions'), 700, { name: 'Square lift directions', lat: 40.45782, lon: -106.80389 }),
  ...from(() => import('./places/ice-rink'), 900,
    { name: 'Steamboat Square ice rink', lat: 40.45726, lon: -106.804378, look: 28.1,
      stadium: { outline: [[5.85,-9.25],[-14.53,-9.14],[-15.78,-8.8],[-16.95,-8.26],[-18.01,-7.52],[-18.92,-6.61],[-19.66,-5.55],[-20.2,-4.38],[-20.54,-3.13],[-20.65,-1.85],[-20.65,1.85],[-20.54,3.13],[-20.2,4.38],[-19.66,5.55],[-18.92,6.61],[-18.01,7.52],[-16.95,8.26],[-15.78,8.8],[-14.53,9.14],[14.53,9.14],[15.78,8.8],[16.95,8.26],[18.01,7.52],[18.92,6.61],[19.66,5.55],[20.2,4.38],[20.54,3.13],[20.65,1.85],[20.65,-1.85],[20.54,-3.13],[20.2,-4.38],[19.66,-5.55],[18.92,-6.61],[18.01,-7.52],[16.95,-8.26],[15.78,-8.8],[14.53,-9.14],[13.25,-9.25],[8.15,-9.25]], floor: [17.75,6.35] },
      spots: [[18.3,-21.5,8]],
      body: [[[5.85,-9.19],[-14.52,-9.08],[-15.76,-8.75],[-16.92,-8.21],[-17.97,-7.47],[-18.87,-6.57],[-19.61,-5.52],[-20.15,-4.36],[-20.48,-3.12],[-20.59,-1.85],[-20.59,1.85],[-20.48,3.12],[-20.15,4.36],[-19.61,5.52],[-18.87,6.57],[-17.97,7.47],[-16.92,8.21],[-15.76,8.75],[-14.52,9.08],[14.52,9.08],[15.76,8.75],[16.92,8.21],[17.97,7.47],[18.87,6.57],[19.61,5.52],[20.15,4.36],[20.48,3.12],[20.59,1.85],[20.59,-1.85],[20.48,-3.12],[20.15,-4.36],[19.61,-5.52],[18.87,-6.57],[17.97,-7.47],[16.92,-8.21],[15.76,-8.75],[14.52,-9.08],[13.25,-9.19],[8.15,-9.19],[8.15,-8.85],[13.25,-8.85],[14.47,-8.74],[15.64,-8.43],[16.75,-7.91],[17.75,-7.21],[18.61,-6.35],[19.31,-5.35],[19.83,-4.24],[20.14,-3.07],[20.25,-1.85],[20.25,1.85],[20.14,3.07],[19.83,4.24],[19.31,5.35],[18.61,6.35],[17.75,7.21],[16.75,7.91],[15.64,8.43],[14.47,8.74],[-14.47,8.74],[-15.64,8.43],[-16.75,7.91],[-17.75,7.21],[-18.61,6.35],[-19.31,5.35],[-19.83,4.24],[-20.14,3.07],[-20.25,1.85],[-20.25,-1.85],[-20.14,-3.07],[-19.83,-4.24],[-19.31,-5.35],[-18.61,-6.35],[-17.75,-7.21],[-16.75,-7.91],[-15.64,-8.43],[-14.47,-8.74],[5.85,-8.85]],
        [[-12.22,-16.05],[-7.64,-14.32],[-8.38,-12.35],[-12.96,-14.08]],
        [[15.12,-13.79],[14.36,-15.42],[13.32,-14.94],[10.18,-21.64],[11.22,-22.12],[10.45,-23.75],[16.79,-26.72],[21.46,-16.76]],
        [[16.79,-26.83],[18.25,-27.47],[19.85,-27.76],[21.47,-27.58],[22.96,-26.94],[24.21,-25.89],[25.1,-24.54],[25.57,-22.98],[25.57,-21.36],[25.11,-19.8],[24.22,-18.44],[22.97,-17.4],[21.55,-16.69],[21.38,-17.05],[22.76,-17.74],[23.92,-18.71],[24.75,-19.97],[25.18,-21.42],[25.17,-22.92],[24.74,-24.37],[23.91,-25.63],[22.75,-26.6],[21.36,-27.19],[19.86,-27.36],[18.38,-27.09],[16.96,-26.47]]] }),
  ...from(() => import('./places/red-roof-barn'), 1200,
    { name: 'Steamboat Barn', lat: 40.4642036, lon: -106.8196936, look: 250,
      spots: [[-2.4,-1.3,4],[-20.5,10.3,4],[8.6,0.6,5.5],[6.6,-35.1,7],[26.5,-8.3,6]],
      body: [[[-9.25,-4.85],[4.75,-4.85],[4.75,4.85],[-9.25,4.85]],
        [[-24.15,5.4],[-18.35,5.4],[-18.35,15.5],[-24.15,15.5]],
        [[26.61,-23.5],[21.93,-24.67],[21.97,-24.85],[26.65,-23.68]],
        [[21.93,-24.67],[16.58,-25.77],[16.62,-25.94],[21.97,-24.85]],
        [[14.36,-26.45],[11.05,-19.99],[10.89,-20.07],[14.2,-26.53]],
        [[11.05,-19.99],[8.39,-14.15],[8.23,-14.23],[10.89,-20.07]],
        [[8.27,-14.11],[2.6,-17.24],[2.68,-17.4],[8.36,-14.27]],
        [[2.61,-17.23],[-2.75,-18.86],[-2.7,-19.04],[2.67,-17.4]],
        [[-7.1,-18.45],[-14.27,-15.1],[-14.35,-15.27],[-7.17,-18.61]],
        [[-14.24,-15.13],[-20.45,-8.02],[-20.58,-8.14],[-14.38,-15.24]],
        [[-20.43,-8.05],[-24.33,5],[-24.5,4.95],[-20.6,-8.1]],
        [[-2.64,-18.99],[-1.08,-15.64],[-1.24,-15.56],[-2.81,-18.91]],
        [[2.91,-26.42],[1.29,-29.18],[2.33,-29.79],[3.95,-27.03]]] }),
  ...from(() => import('./places/everyday-shops'), 700,
    { name: 'Safeway, porch and gables', lat: 40.4658, lon: -106.8242, look: 270, frontage: doors([19,-30.4,6],[-9.7,-30.5,6]) },
    { name: 'City Market, portals', lat: 40.4629, lon: -106.8215, look: 184.76, frontage: doors([31.2,-20,6],[-3.7,-21,6]) },
    { name: 'Walmart, portal', lat: 40.462, lon: -106.823, look: 95.55, frontage: { ...doors([3.7,-14,6]), wall: [-6.2,-13.2,14.2,-13.2] } },
    { name: 'Walgreens, corner', lat: 40.46575, lon: -106.8266, look: 222, frontage: { ...doors([2.9,-16.5,6]), wall: [.5,-16.4,5.4,-16.4] },
      body: [-5,-.4,4.2,8.6].map(x => post(.5,x,15.5,-222)) },
    { name: 'Post office, roof', lat: 40.48333, lon: -106.82825, look: 218.24, frontage: doors([-3,-21,6]),
      body: [-5.6,.2,6,11.8].map(x => post(.75,x,22.9)) },
    { name: 'Ski Haus, roof', lat: 40.46494, lon: -106.82512, look: 224.55, frontage: doors([0,-15,6],[14,0,6]), clear: 4,
      body: [...[-7.6,-2.6,3,8].map(x => post(.8,x,17.6)),
        [[-8.56,8.17],[-14.01,8.17],[-13.98,-8.52],[-8.52,-8.52],[-8.51,-13.97],[8.19,-13.97],[8.18,-8.52],[13.74,-8.52],[13.7,8.17],[8.13,8.17],[8.12,13.63],[-8.58,13.63]]] },
    { name: 'Ore House, roof', lat: 40.46425, lon: -106.8236, look: 245.85, frontage: doors([0,-13,6]) },
    { name: 'Alpine Bank, roof', lat: 40.4619, lon: -106.8204, look: 319.41, frontage: doors([3.2,-14,6]) },
    { name: 'Starbucks, roof', lat: 40.46735, lon: -106.82545, look: 173.94, frontage: doors([4.2,-8.3,6],[-1.6,4.8,6]) },
    { name: 'Christy Sports, doorways', lat: 40.4618, lon: -106.8216, look: 141, frontage: doors([4.5,-7.2,6],[15,16,6],[-4,15,6]) },
    { name: 'Wildhorse Cinema, portals', lat: 40.4587, lon: -106.8199, look: 31.9, frontage: doors([8.2,-18,6],[9,25.6,6]) },
    { name: 'ACE Hardware, gables', lat: 40.5017, lon: -106.8586, look: 12.5, frontage: doors([22.3,-23.2,6],[-17.7,-15.7,6]) },
    { name: 'Orange Peel Bikes, roof', lat: 40.50094, lon: -106.8565, look: 330.4, frontage: doors([-.15,-1.3,6]) },
    { name: 'Hospital, entrance', lat: 40.4631, lon: -106.8148, look: 147, frontage: { width: 0, noParking: 0, wall: [2,-22.9,9.5,-22.9] },
      body: [9.4,15.6,22.4].flatMap(v => [1.1,9.9].map(u => post(1.45,v,u,-90))) }),
  ...from(() => import('./places/botanic'), 420, { name: 'Yampa River Botanic Park', lat: 40.469539, lon: -106.82913,
    // Low crowns reach across the two walks west of the pond.
    frontage: { width: 0, noParking: 0, free: [[-13.8,14.1,2],[-1.2,30.5,1.4],[4.3,31.2,1.4]],
      unlit: [[-24,-94],[86,-93],[92,77],[7,74],[7,90],[-33,89],[-21,4]] } }),
  // In the forest east of town.
  ...from(() => import('./places/fish-creek-falls'), 1500,
    { name: 'Fish Creek Falls', lat: 40.481454, lon: -106.77144, look: 307,
      body: [[[-96,-32],[-78,-43],[-60,-52],[-52,-61],[-46,-65],[-36,-59],[-30,-53],[-24,-43],[-18,-44],[-12,-56],[0,-56.5],[6,-48],[12,-44],[18,-41],[30,-47],[42,-52],[54,-59],[61,-61],[72,-52],[84,-46],[96,-38],[96,76],[84,108],[66,152],[36,164],[24,182],[0,161],[-36,138],[-54,116],[-78,110],[-96,84]],
        ...[[-14.5,-58.8,1.24],[-14,-59.5,2.07],[-14.3,-61.6,1.67],[-13.1,-62.8,1.11],[-13,-63.6,1.65],[-12.4,-64.3,1.8],[-12,-66.6,1.32],[-10.2,-66.2,1.81],[-9.1,-66.6,2.01],[-0.8,-66,1.21],[1.1,-64,1.26],[2.7,-63.1,2.14],[2.8,-62.3,1.75],[4.1,-61.9,1.58],[4.2,-61.2,2.1],[6.1,-58.9,1.2],[6.8,-57.9,1.75],[6.5,-57,1.92],[-20.8,-47.8,1.3],[-16.2,-48.7,1.7],[17,-49.5,1.87],[-17.7,-49.4,1.33],[4.5,-52,1.76],[-22.1,-44.3,1.96],[4.1,-45.4,2.59],[-26.5,-40.6,2.13],[5.3,-47.1,2.72],[-16.3,-47.8,2.03],[-14.8,-47.3,2.54],[-17.7,-52.4,2.62],[4.9,-41.4,1.17],[-0.2,-73.8,1.55],[-12.2,-73.1,1.12],[-2,-78.2,1.69],[-10.7,-76.6,1.5],[-10.8,-78.2,1.58],[-12.3,-80.3,1.17],[-13.4,-86.9,1.2],[-12.8,-92,1.22],[-12.3,-98.4,1.14],[-21,-132.7,1.16],[-27.8,-134.7,1.72],[-43.9,-136.6,1.64],[-41.7,-147.2,1.2],[-57.4,-158,1.28],[-67.7,-169.1,1.39],[-88.1,-173.9,1.64],[-87.8,-182.9,1.32],[-104.6,-176.2,1.18],[-108.7,-177.6,1.24],[-151.5,-200.9,1.67]].map(stone)] },
    { name: 'Fish Creek Falls footbridge', lat: 40.4819795, lon: -106.772723, look: 61,
      body: [[[-5.15,-1.14],[5.15,-1.14],[5.15,-1.3],[-5.15,-1.3]],
        [[-5.15,1.14],[5.15,1.14],[5.15,1.3],[-5.15,1.3]]] },
    { name: 'Fish Creek Falls overlook', lat: 40.4823984, lon: -106.7730852, look: 163,
      body: [[[4.9,-1.5],[3.7,-2.15],[-3.3,-2.15],[-4.9,-0.7],[-4.9,1.5],[-4.55,1.5],[-4.55,-0.55],[-3.15,-1.8],[3.6,-1.8],[4.75,-1.2]]] }),
] satisfies Landmark[];
