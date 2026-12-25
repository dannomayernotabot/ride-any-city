import * as THREE from 'three';
import type { Game } from './types';

/** So many points across and down, and how many pictures a second: during a play, and between plays. */
const WIDE = 512, HIGH = 288, RATE = 15, CALM = 8;

/**
 * The live picture on the southern board. A second camera high in the west follows the ball, and sees nothing but the turf and
 * whoever is on it. It borrows the scene of the city for that, so lights, shadows and shaders are the same and nothing new is compiled.
 */
export class Feed {
  // Like the picture of the city itself, or the card would have to prepare each shader anew.
  readonly to = new THREE.WebGLRenderTarget(WIDE, HIGH, { count: 2, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(WIDE, HIGH, THREE.UnsignedIntType) });
  /** Whether it has filmed anything yet. */ ready = false;
  private eye = new THREE.PerspectiveCamera(13, WIDE / HIGH, 8, 260); private by: { r: THREE.WebGLRenderer; near: THREE.Scene; camera: THREE.Camera } | null = null;
  private wait = 0; private at = new THREE.Vector3(); private look = new THREE.Vector3(NaN, 0, 0); private zoom = 13; private ahead = new THREE.Vector3(); private grey = new THREE.Color();
  constructor(/** Whatever is drawn in each frame. */ o: THREE.Mesh) {
    this.to.textures[0].minFilter = THREE.LinearMipmapLinearFilter; this.to.textures[0].generateMipmaps = true;
    o.onBeforeRender = (r, near, camera) => { if (!this.by) this.by = { r, near: near as THREE.Scene, camera }; else if (near === this.by.near) this.by.camera = camera; };
  }
  /** Films, if anybody can see the board. seen: what stands on the field. */
  update(dt: number, game: Game, seen: THREE.Object3D[], away: number) {
    const { by, eye, look, at } = this, { ball } = game, wide = game.phase === 'set' || game.phase === 'play', k = Math.min(1, dt * (ball.flies ? 3.4 : 2.2));
    // The camera follows a little late, as somebody does who turns it by hand.
    if (!(Math.abs(look.x) < 1e3)) look.set(ball.x, 1, ball.z); look.x += (ball.x * 0.85 - look.x) * k; look.y += (Math.min(ball.y, 9) * 0.6 + 0.6 - look.y) * k; look.z += (ball.z + (game.phase === 'set' ? game.way * 3 : 0) - look.z) * k;
    this.zoom += ((wide ? 15 : 10.5) - this.zoom) * Math.min(1, dt * 0.8);
    if (!by || (this.wait -= dt) > 0 || away > 330 || !seen.length) return;
    this.wait = 1 / (game.phase === 'play' ? RATE : CALM); const { r, near, camera } = by, home = seen[0].parent!.matrixWorld;
    // Only while the board stands somewhere in front of the rider.
    this.at.set(0, 37, 106).applyMatrix4(home).sub(eye.position.setFromMatrixPosition(camera.matrixWorld)); if (camera.getWorldDirection(this.ahead).dot(at.normalize()) < 0.35) return;
    eye.position.set(-66, 27, look.z * 0.55).applyMatrix4(home); eye.lookAt(at.copy(look).applyMatrix4(home)); eye.fov = this.zoom; eye.updateProjectionMatrix(); eye.updateMatrixWorld();
    const was = { to: r.getRenderTarget(), auto: r.autoClear, shadow: r.shadowMap.autoUpdate, alpha: r.getClearAlpha(), children: near.children, own: near.matrixWorldAutoUpdate, back: near.background }; r.getClearColor(this.grey);
    near.children = [...was.children.filter((o) => o instanceof THREE.Light), ...seen]; near.matrixWorldAutoUpdate = false; near.background = null; r.autoClear = true; r.shadowMap.autoUpdate = false; r.setClearColor(0x0a1a08, 1);
    try { r.setRenderTarget(this.to); r.render(near, eye); this.ready = true; }
    finally { near.children = was.children; near.matrixWorldAutoUpdate = was.own; near.background = was.back; r.autoClear = was.auto; r.shadowMap.autoUpdate = was.shadow; r.setClearColor(this.grey, was.alpha); r.setRenderTarget(was.to); }
  }
  close() { this.to.depthTexture?.dispose(); this.to.dispose(); }
}
