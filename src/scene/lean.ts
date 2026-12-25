import * as THREE from 'three';

// The graphics card has a copy of its own of every shape and every picture. A phone has no room for ours as well, so ours goes as soon as the card has got it.
// If the card loses its copy, a phone starts anew anyway (see main.ts).

const NOTHING = new Float32Array(0), SHADED = ['normal', 'color', 'uv'];
/** For what stays as it is: only has to know where its points are, for its size and for whoever lands on it. Large painted signs get half as wide. shapes: false if somebody moves them point by point. */
export function slim(o: THREE.Object3D, shapes = true) {
  const small = new Map<HTMLCanvasElement, HTMLCanvasElement>();
  const shrink = (t: unknown) => {
    if (!(t instanceof THREE.CanvasTexture)) return;
    const c = t.image as HTMLCanvasElement;
    if (c.width * c.height < 300000) return;
    let s = small.get(c);
    if (!s) { small.set(c, s = document.createElement('canvas')); s.width = c.width >> 1; s.height = c.height >> 1; s.getContext('2d')!.drawImage(c, 0, 0, s.width, s.height); }
    t.image = s; t.needsUpdate = true;
  };
  o.traverse((m) => {
    if (!(m instanceof THREE.Mesh)) return;
    if (shapes) for (const k of SHADED) { const a = (m.geometry as THREE.BufferGeometry).getAttribute(k); if (a instanceof THREE.BufferAttribute) a.onUpload(function (this: THREE.BufferAttribute) { this.array = NOTHING; }); }
    for (const t of pictures(m)) shrink(t);
  });
  for (const c of small.keys()) c.width = c.height = 1;
}
function pictures(m: THREE.Mesh): unknown[] {
  return ((Array.isArray(m.material) ? m.material : [m.material]) as (THREE.Material & { map?: unknown; uniforms?: Record<string, THREE.IUniform> })[]).flatMap((l) => [l.map, ...Object.values(l.uniforms ?? {}).map((u) => u.value)]);
}

/** Empties large canvases under o whose pictures are on the card. They are all painted once. */
export function drain(r: THREE.WebGLRenderer, o: THREE.Object3D) {
  const sheets = new Map<HTMLCanvasElement, boolean>();
  const see = (t: unknown) => {
    if (!(t instanceof THREE.CanvasTexture)) return;
    const c = t.image as HTMLCanvasElement;
    if (c.width * c.height > 100000) sheets.set(c, sheets.get(c) !== false && (r.properties.get(t) as { __version?: number }).__version === t.version);
  };
  o.traverse((m) => { if (m instanceof THREE.Mesh) pictures(m).forEach(see); });
  for (const [c, sent] of sheets) if (sent) c.width = c.height = 1;
}
