import '@fontsource-variable/overpass/index.css';
import './style.css';
import * as THREE from 'three';
import { Sound } from './audio';
import { Landmarks, landmarksNear } from './landmarks';
import { CITIES, HOME, readHash, writeHash, type Place, type Stop } from './places';
import { Rider, type Input } from './rider';
import { Horizon } from './scene/horizon';
import { Life } from './scene/life';
import { world as shared } from './scene/materials';
import { Post } from './scene/post';
import { Props } from './scene/props';
import { Signs } from './scene/signs';
import { loadMaterials } from './scene/textures';
import { LIGHTS, Sky } from './scene/sky';
import { clamp, originAt, smooth, toLatLon, toLocal } from './shared/geo';
import { Ui } from './ui';
import { World } from './world';

const TILES = 'https://tiles.openfreemap.org/planet';

let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view') as HTMLCanvasElement, antialias: false, powerPreference: 'high-performance' });
} catch (e) {
  document.getElementById('status')!.textContent = 'This browser has no 3D graphics right now. Turn on graphics acceleration in its settings, or try another browser.';
  throw e;
}
renderer.autoClear = false;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;

const near = new THREE.Scene(), far = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.12, 9000), farCamera = new THREE.PerspectiveCamera(70, 1, 150, 420000);
const rider = new Rider(camera), sky = new Sky(renderer, near, far), sound = new Sound(), post = new Post(renderer);
near.add(rider.rig);

interface City { place: Place; world: World; props: Props; life: Life; signs: Signs; marks: Landmarks; horizon: Horizon | null }
let city: City | null = null, mode: 'loading' | 'flying' | 'riding' = 'loading', fly = 0, turnOfCity = 0, lightNo = 0, shownVersion = -1;

const ui = new Ui({
  go,
  jump,
  light: () => setLight((lightNo + 1) % LIGHTS.length),
  mute: () => { sound.wake(); sound.mute(); return sound.muted; },
  share: () => { const u = new URL(location.href); if (city) { const [lat, lon] = toLatLon(city.world.origin, rider.x, rider.z); u.hash = writeHash({ ...city.place, lat, lon, look: ((rider.yaw * 180) / Math.PI + 3600) % 360 }); } return u.href; },
  reset,
  opened: (open) => { if (open) held.clear(); },
  again: () => void load(readHash(location.hash) ?? HOME),
});
/** Goes to a place. The address of the page changes with it; when it is the same as before, the browser would say nothing. */
function go(p: Place) {
  const to = writeHash(p);
  if (to === location.hash) void load(p); else location.hash = to;
}
ui.sound(sound.muted);

function setLight(n: number) {
  lightNo = n;
  sky.set(LIGHTS[n]);
  ui.lightName(LIGHTS[n].name);
  city?.props.night(LIGHTS[n].night > 0.8);
}

let tileUrl = '';
async function whereTiles(): Promise<string> {
  for (let n = 0; ; n++) {
    try {
      const r = await fetch(TILES, { signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error(`${r.status} for ${TILES}`);
      return ((await r.json()) as { tiles: string[] }).tiles[0];
    } catch (e) {
      if (n === 2) throw e;
      await new Promise((ok) => setTimeout(ok, 700 * (n + 1)));
    }
  }
}
async function load(place: Place) {
  const turn = ++turnOfCity, old = city;
  mode = 'loading'; city = null;
  ui.riding(false); ui.city(place); ui.cover(true, 'Looking up the streets…');
  sound.update(0, 0, true, 0, false);
  if (old) { old.props.close(); old.life.close_(); old.signs.close(); old.marks.close(); old.horizon?.close(); old.world.close(); }
  try {
    const dressed = loadMaterials();
    tileUrl ||= await whereTiles();
    if (turn !== turnOfCity) return;
    const marks = landmarksNear(place.lat, place.lon), origin = originAt(place.lat, place.lon);
    const centres = [place, ...CITIES].map((c) => toLocal(origin, c.lat, c.lon)).filter(([x, z], i) => !i || (Math.hypot(x, z) > 1500 && Math.hypot(x, z) < 25000));
    const world = new World(place.lat, place.lon, place.cc, tileUrl, marks.filter((m) => m.mark.clear).map((m) => [m.x, m.z, m.mark.clear!]), centres);
    const props = new Props(world), now: City = { place, world, props, life: new Life(world, props), signs: new Signs(world), marks: new Landmarks(marks), horizon: null };
    far.add(world.skyline);
    near.add(world.group, props.group, now.life.group, now.signs.group, now.marks.group);
    city = now; shownVersion = -1;
    shared.old.value = world.region.old ? 1 : 0;
    props.night(LIGHTS[lightNo].night > 0.8);
    await world.start();
    if (turn !== turnOfCity) return;
    world.update(0, 0);
    world.horizon().then((d) => { if (turn !== turnOfCity) return; now.horizon = new Horizon(d, world.region); far.add(now.horizon.group); shownVersion = -1; }).catch((e) => console.warn('horizon', e));
    ui.status('Raising the houses…');
    const began = performance.now();
    while (turn === turnOfCity) {
      world.update(0, 0); // asks again for whatever failed
      const ready = !!world.tile(0, 0), around = [...world.tiles.values()].filter((t) => t.data.lod === 0).length, waited = performance.now() - began;
      if (ready && ((around >= 5 && now.horizon) || waited > 14000)) break;
      if (!ready && (world.failed > 2 || waited > 45000)) throw new Error('The map service is not answering.');
      if (ready) ui.status('Filling in the neighbourhood…');
      await new Promise((ok) => setTimeout(ok, 100));
    }
    if (turn !== turnOfCity) return;
    ui.status('Laying the bricks…');
    await Promise.race([dressed, new Promise((ok) => setTimeout(ok, 9000))]);
    if (turn !== turnOfCity) return;
    const s = world.start_at(0, 0, place.look === undefined ? undefined : (place.look * Math.PI) / 180);
    if (!s) { ui.status('There is no street here.'); ui.toggle(true, 'There is no street at that place. Pick one on land.'); return; }
    rider.put(s.x, s.z, s.yaw, world, place.look === undefined ? s.yaw : (place.look * Math.PI) / 180);
    rider.ridden = 0;
    fly = 0; mode = 'flying';
    ui.cover(false);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) land();
  } catch (e) {
    if (turn !== turnOfCity) return;
    console.error(e);
    ui.status('The map could not be loaded. Check your connection.', true);
  }
}
function land() { mode = 'riding'; rider.show(true); ui.riding(true); ui.keys(true); }

function jump(s: Stop) {
  if (!city) return;
  const [x, z] = toLocal(city.world.origin, s.lat, s.lon);
  // Far from where the city was started the plane map gets less exact, so begin anew there.
  if (Math.hypot(x, z) > 12000 || !city.world.tile(x, z) || city.world.tile(x, z)!.data.lod) { go({ ...city.place, lat: s.lat, lon: s.lon, look: s.look }); return; }
  const at = city.world.start_at(x, z, (s.look * Math.PI) / 180);
  if (at) { rider.put(at.x, at.z, at.yaw, city.world, (s.look * Math.PI) / 180); fly = 0.45; mode = 'flying'; ui.riding(false); }
}
function reset() {
  if (!city || mode !== 'riding') return;
  const at = city.world.start_at(rider.x, rider.z, rider.yaw);
  if (at) { rider.put(at.x, at.z, at.yaw, city.world); ui.say('Back on the street.'); }
}

// Keys, touch and looking around.
const held = new Set<string>(), touch = { turn: 0, brake: 0, go: false };
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ui.open) { ui.toggle(false); return; }
  // While Cmd is down a Mac never says that another key was let go, so nothing may stay pressed.
  if (e.metaKey || e.ctrlKey || e.altKey) held.clear();
  if (ui.open || e.metaKey || e.ctrlKey || e.altKey) return;
  const c = e.code;
  if (/Space|Enter/.test(c) && (e.target as Element).closest?.('button, a')) return; // that key presses the button
  sound.wake();
  if (/^Arrow|^Space$/.test(c)) e.preventDefault();
  if (e.repeat) return;
  held.add(c);
  if (mode === 'flying' && fly > 0.05 && /Space|Enter|KeyW|ArrowUp/.test(c)) fly = Math.max(fly, 0.8);
  if (c === 'KeyB') sound.bell();
  if (c === 'KeyR') reset();
  if (c === 'KeyT') setLight((lightNo + 1) % LIGHTS.length);
  if (c === 'KeyM') { sound.mute(); ui.sound(sound.muted); }
  if (c === 'KeyC' || c === 'Slash') { e.preventDefault(); ui.toggle(true); }
});
addEventListener('keyup', (e) => held.delete(e.code));
const letGo = () => { held.clear(); drag = null; Object.assign(touch, { turn: 0, brake: 0, go: false }); for (const b of document.querySelectorAll('[data-hold]')) b.classList.remove('on'); };
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); sound.sleep(document.hidden); });
// A click on the bar must not leave the keyboard there, or the space bar would press the button again instead of braking.
$('bar').addEventListener('mousedown', (e) => e.preventDefault());
const view = renderer.domElement;
let drag: { id: number; x: number; y: number } | null = null, looked = 0;
view.addEventListener('pointerdown', (e) => { sound.wake(); view.focus(); if (e.pointerType === 'mouse' || e.clientY < innerHeight * 0.5) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; view.setPointerCapture(e.pointerId); } });
view.addEventListener('pointermove', (e) => { if (drag?.id !== e.pointerId) return; rider.look.yaw = clamp(rider.look.yaw + (e.clientX - drag.x) * -0.0034, -2.7, 2.7); rider.look.pitch = clamp(rider.look.pitch + (e.clientY - drag.y) * 0.0028, -1.1, 1.1); drag.x = e.clientX; drag.y = e.clientY; looked = 1.6; });
for (const n of ['pointerup', 'pointercancel']) view.addEventListener(n, (e) => { if (drag?.id === (e as PointerEvent).pointerId) drag = null; });
for (const b of document.querySelectorAll<HTMLElement>('[data-hold]')) {
  const set = (on: boolean) => { const w = b.dataset.hold; if (w === 'left') touch.turn = on ? -1 : 0; else if (w === 'right') touch.turn = on ? 1 : 0; else if (w === 'brake') touch.brake = on ? 1 : 0; else touch.go = on; b.classList.toggle('on', on); };
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); sound.wake(); b.setPointerCapture(e.pointerId); set(true); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => set(false));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
$('bell').onclick = () => { sound.wake(); sound.bell(); };
function $(id: string) { return document.getElementById(id)!; }
function input(): Input {
  const on = (...k: string[]) => k.some((c) => held.has(c));
  return { go: on('KeyW', 'ArrowUp') || touch.go ? 1 : 0, brake: on('KeyS', 'ArrowDown', 'Space') ? 1 : touch.brake, turn: clamp((on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0) + touch.turn, -1, 1), sprint: on('ShiftLeft', 'ShiftRight') };
}

let ratio = Math.min(devicePixelRatio || 1, 1.75);
function size() {
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight);
  post.size();
  for (const c of [camera, farCamera]) { c.aspect = innerWidth / innerHeight; c.fov = innerWidth < innerHeight ? 82 : 70; c.updateProjectionMatrix(); }
}
addEventListener('resize', size);
view.addEventListener('webglcontextlost', () => ui.say('The graphics card took a break. One moment…', 8));
view.addEventListener('webglcontextrestored', () => setTimeout(() => { setLight(lightNo); void loadMaterials(true); ui.say('Back again.'); }));

/** The way down from the sky to the saddle. */
function descend(t: number) {
  const k = 1 - smooth(0, 1, t), back = 1500 * k ** 2.6, up = 780 * k ** 1.55, side = Math.sin(k * 2.2) * 420 * k ** 2;
  const s = Math.sin(rider.yaw), c = -Math.cos(rider.yaw), eye = new THREE.Vector3(rider.x - s * back - c * side, rider.y + 1.62 + up, rider.z - c * back + s * side);
  rider.pose(0);
  const end = rider.rig.quaternion.clone(), m = new THREE.Matrix4().lookAt(eye, new THREE.Vector3(rider.x + s * 60, rider.y + 1.6 + up * 0.12, rider.z + c * 60), new THREE.Vector3(0, 1, 0));
  rider.rig.position.copy(eye);
  rider.rig.quaternion.setFromRotationMatrix(m).slerp(end, smooth(0.72, 1, t));
  const n = up > 40 ? 3 : 0.12;
  if (camera.near !== n) { camera.near = n; camera.updateProjectionMatrix(); }
}

let last = performance.now(), hud = 0, slowFor = 0, fastFor = 0, wasBump = 0, wasHonk = 0;
const v3 = new THREE.Vector3(), ahead = new THREE.Vector3();
function frame(now: number) {
  requestAnimationFrame(frame);
  const real = (now - last) / 1000, dt = Math.min(0.05, real);
  last = now;
  if (document.hidden) return;
  step(dt, real);
}
function step(dt: number, real: number) {
  shared.time.value += dt;
  const time = shared.time.value;
  if (city && mode !== 'loading') {
    const c = city, i: Input = mode === 'riding' && !ui.open ? input() : { go: 0, brake: 0, turn: 0, sprint: false };
    if (mode === 'flying') {
      fly = Math.min(1, fly + dt / 8.5);
      rider.show(fly > 0.965);
      descend(fly);
      if (fly >= 1) land();
    } else {
      rider.update(dt, i, c.world);
      if (rider.ridden > 60) ui.keys(false);
      if (!drag && !rider.gazing && (looked -= dt) < 0) { const q = Math.min(1, dt * 3); rider.look.yaw -= rider.look.yaw * q; rider.look.pitch -= rider.look.pitch * q; }
      if (rider.bump > 1.5 && wasBump <= 1.5) sound.thud(rider.bump);
      wasBump = rider.bump;
    }
    sound.update(dt, rider.v, !!i.go, shared.wet.value, mode === 'flying');
    c.world.update(rider.x, rider.z);
    if (shownVersion !== c.world.version) { shownVersion = c.world.version; c.horizon?.cut(c.world.solidSquare()); c.world.thin(); }
    const high = mode === 'flying' && fly < 0.7;
    c.props.update(v3.set(rider.x, rider.y, rider.z), high);
    c.life.update(dt, rider);
    if (c.life.honk && !wasHonk) sound.honk();
    wasHonk = c.life.honk;
    c.signs.update(dt, rider.x, rider.z);
    c.marks.update(time, shared.night.value, (x, z) => (c.world.tile(x, z) ? c.world.land(x, z) : null));
    if ((hud -= dt) < 0) { hud = 0.12; showHud(c); }
  }
  rider.rig.updateMatrixWorld(true);
  camera.getWorldPosition(farCamera.position);
  camera.getWorldQuaternion(farCamera.quaternion);
  sky.dome.position.copy(farCamera.position);
  camera.getWorldDirection(ahead).setY(0).normalize();
  sky.follow(v3.set(rider.x, rider.y, rider.z), mode === 'flying' && fly < 0.8 ? ahead.set(0, 0, 0) : ahead);
  if (city) post.draw(far, farCamera, near, camera, shared.night.value); else { renderer.setRenderTarget(null); renderer.clear(); }

  // Sharper on fast machines, smoother on slow ones.
  if (mode === 'riding' && real < 0.2) {
    slowFor = real > 1 / 38 ? slowFor + real : Math.max(0, slowFor - real * 2); fastFor = real < 1 / 56 ? fastFor + real : 0;
    if (slowFor > 1.6 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.82); slowFor = 0; size(); }
    if (fastFor > 14 && ratio < Math.min(devicePixelRatio || 1, 1.75)) { ratio = Math.min(devicePixelRatio || 1, 1.75, ratio * 1.12); fastFor = 0; size(); }
  }
}
let area = '', areaWait = 0;
/** The nearest name of a neighbourhood. One on the other shore is hardly ever the right one. */
function findArea(w: World): string {
  let best = 2200, name = '';
  for (const o of w.tiles.values()) for (const a of o.data.areas) {
    const dx = a.x - rider.x, dz = a.z - rider.z;
    let d = Math.hypot(dx, dz), over = 0;
    if (d >= best) continue;
    for (let k = 1; k < 20; k++) if (w.wet(rider.x + (dx * k) / 20, rider.z + (dz * k) / 20)) over++;
    if ((over * d) / 20 > 120) d += 1200;
    if (d < best) { best = d; name = a.name; }
  }
  return name;
}
function showHud(c: City) {
  const w = c.world, dx = Math.sin(rider.yaw), dz = -Math.cos(rider.yaw), street = w.street(rider.x, rider.z, dx, dz), t = w.tile(rider.x, rider.z)?.data;
  let best = 160, cross = '';
  if (areaWait-- <= 0) { areaWait = 8; area = findArea(w); }
  for (const k of t?.corners ?? []) { const d = Math.hypot(k.x - rider.x, k.z - rider.z); if (d < best && (k.a === street || k.b === street)) { best = d; cross = k.a === street ? k.b : k.a; } }
  const speed = `${Math.round(Math.abs(rider.v) * (w.region.mph ? 2.237 : 3.6))}`, unit = w.region.mph ? 'mph' : 'km/h';
  ui.hud(street, [cross && `at ${cross}`, area || c.place.name].filter(Boolean).join(', '), speed, unit);
  rider.screenText(speed, unit);
  ui.drawMap(w, rider.x, rider.z, rider.yaw);
}

addEventListener('hashchange', () => { const p = location.hash.length > 1 ? readHash(location.hash) : HOME; if (p) void load(p); });
size();
setLight(0);
void load(readHash(location.hash) ?? HOME);
requestAnimationFrame(frame);

// For the checks in test/ride.mjs.
Object.assign(window, { ride: { rider, held, setLight, step, info: () => ({ mode, fly, x: rider.x, y: rider.y, z: rider.z, yaw: rider.yaw, v: rider.v, deck: rider.deck, tiles: city ? [...city.world.tiles.values()].map((t) => `${t.data.key}:${t.data.lod}`) : [], failed: city?.world.failed ?? 0, calls: post.calls, tris: post.tris, ratio }), skip: () => { fly = 1; }, city: () => city, jump, camera } });
