import './first';
import { begin, takeCrew } from './crew';
import '@fontsource-variable/overpass/index.css';
import './style.css';
import * as THREE from 'three';
import { anew, eased, less, lighter, phone, plan, stage, stuck, tells } from './machine';
import { Thumb } from './thumb';
import { type Heard, Sound } from './audio';
import { bodiesOf, clearingsOf, floorsOf, frontagesOf, Landmarks, landmarksNear, railsOf, stadiumsOf, type Waiting } from './landmarks';
import { blend, say, sightsNear, type Kind } from './guide';
import { Labels, type Pin } from './labels';
import { CITIES, HOME, readHash, stopsNear, stopsOf, writeHash, type Place, type Stop } from './places';
import { inSteamboat } from './shared/region';
import { Flurries, capLandmark } from './scene/snow';
import { Rider, type Input } from './rider';
import { Horizon } from './scene/horizon';
import { rangesFor } from './scene/ranges';
import { extrasFor, type Extra } from './scene/extras';
import { drain } from './scene/lean';
import { Life } from './scene/life';
import { world as shared } from './scene/materials';
import { Post, type Shot } from './scene/post';
import { Eye } from './scene/many';
import { Props } from './scene/props';
import { Trimmings } from './scene/trimmings';
import { Turf } from './scene/turf';
import { Tips } from './tips';
import { approach, reachOf } from './approach';
import { ashore, footing, ground, type Spot } from './drop';
import { Strewn } from './scene/strewn';
import { Downpour, Storm } from './scene/storm';
import { Signs } from './scene/signs';
import { loadMaterials, sendLayers, SLABS, SLATE, TILES, want } from './scene/textures';
import { settle, turn as inTurn } from './shared/ask';
import { FARTHER } from './scene/shade';
import { lightFor, rains, skiesOf, Sky } from './scene/sky';
import { clamp, distance, originAt, smooth, toLatLon, toLocal } from './shared/geo';
import { bestLocals, destination, EVERYDAY, heartOf, livelier } from './shared/locals';
import { symbol, Ui } from './ui';
import { Cells, World } from './world';
import { WHEELS } from './manner';
import type { Known } from './shared/types';
import { within } from './worker/pull';

let renderer: THREE.WebGLRenderer;
const BLIND = 'blind';
try {
  if (phone && (typeof OffscreenCanvas === 'undefined' || typeof DecompressionStream === 'undefined')) throw new Error('old');
  renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view') as HTMLCanvasElement, antialias: false, powerPreference: 'high-performance' });
  // The sky, shadows and film all draw into 16-bit floating-point textures.
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) throw new Error('No floating-point color buffers.');
  // Pictures in the vertex shader have places of their own. three.js counts them with the others and would warn in every picture near the streetcar.
  { const gl = renderer.getContext(); renderer.capabilities.maxTextures = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS); }
  if (phone) try { sessionStorage.removeItem(BLIND); } catch { /* not allowed here */ }
} catch (e) {
  dispatchEvent(new CustomEvent('city:started', { detail: 'unsupported' }));
  if (!stuck) takeCrew().stop();
  const says = document.getElementById('status')!;
  if (phone) {
    // Nothing of the page is there yet, so the button is made to work by hand.
    stage('');
    // Right after Safari has closed a page there can be no graphics for a moment. So it tries once more by itself.
    const old = (e as Error).message === 'old';
    let tried = true; try { tried = !!sessionStorage.getItem(BLIND); sessionStorage.setItem(BLIND, '1'); } catch { /* not allowed here */ }
    if (!old && !tried) setTimeout(() => location.reload(), 1500);
    else {
      says.textContent = old ? 'This browser is too old for the city. An iPhone needs iOS 16.4 or later.' : 'The phone gave this page no graphics. Close other tabs and apps, then try again.';
      document.getElementById('track')!.hidden = true;
      const b = document.getElementById('again')!; b.hidden = false; b.onclick = () => location.reload();
      document.body.classList.add('stuck');
    }
  } else says.textContent = 'This ride needs WebGL 2 with floating-point color buffers. Turn on graphics acceleration or try another browser or device.';
  throw e;
}
renderer.autoClear = false;
renderer.shadowMap.enabled = plan.shade;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;

const near = new THREE.Scene(), far = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.12, 9000), farCamera = new THREE.PerspectiveCamera(70, 1, 150, 420000);
const rider = new Rider(camera), sky = new Sky(renderer, near, far), sound = new Sound(), post = new Post(renderer);
near.add(rider.rig);
camera.layers.enable(FARTHER);

let summer = false;
interface City { extras: Extra[]; flakes?: Flurries; downpour?: Downpour; place: Place; world: World; props: Props; trim: Trimmings; turf: Turf; strewn: Strewn; life: Life; signs: Signs; marks: Landmarks; horizon: Horizon | null }
let city: City | null = null, mode: 'loading' | 'flying' | 'riding' = 'loading', fly = 0, turnOfCity = 0, lightNo = 0, shownVersion = -1;
const storm = new Storm(); let covered = false, coverWait = 0;

const ui = new Ui({
  at: () => city && mode === 'riding' ? { world: city.world, x: rider.x, z: rider.z, yaw: rider.yaw, find: (name) => city!.marks.find(name) } : null,
  go,
  jump,
  drop: (x, z, s) => void drop(x, z, s),
  season: () => {
    if (!city || mode !== 'riding') return;
    summer = !summer;
    const here = spot(city);
    // The address goes along, for whoever has to begin again with a new version of the page.
    try { history.replaceState(history.state, '', writeHash(here)); } catch (e) { console.warn('spot', e); }
    void load(here);
  },
  light: () => { const skies = skiesOf(city?.world); setLight(skies[(skies.indexOf(lightNo < skies.length ? lightNo : lightNo % 2) + 1) % skies.length]); },
  mute: () => { sound.mute(); return sound.muted; },
  share: () => { const u = new URL(location.href); if (city) u.hash = writeHash(spot(city)); return u.href; },
  reset,
  opened: (open) => { if (open) letGo(); },
  firstMap: () => tips.firstMap(),
  again: () => void load(readHash(location.hash) ?? HOME),
  here: () => { if (!city) return null; const [lat, lon] = toLatLon(city.world.origin, rider.x, rider.z); return { lat, lon, miles: city.world.region.mph }; },
  guide: () => void findPlaces(asked()),
  view: () => { seat(!rider.outside); return rider.outside; },
  pack,
  names: () => { labels.on = !labels.on; try { localStorage.setItem('names', labels.on ? '1' : '0'); } catch { /* not allowed here */ } return labels.on; },
});
/** The city on show, or the one that could not be shown. */
function asked(): Place { return city?.place ?? readHash(location.hash) ?? HOME; }
/** The very spot where the rider is now, up on a bridge or below it. */
function spot({ place, world: w }: City): Place {
  const { x, y, z, yaw } = rider, [lat, lon] = toLatLon(w.origin, x, z), f = w.floor(x, z, Infinity);
  const target = rider.gazing && rider.waiting && !rider.flight.on && focus?.x === x && focus.z === z ? focus.aim : undefined;
  const aim: Place['aim'] = target && [target.x - x, target.z - z, target.up];
  return { ...place, lat, lon, aim, look: ((yaw * 180) / Math.PI + 3600) % 360, exact: true, top: (f.deck && f.y > w.land(x, z) + 1 && y > f.y - 1) || undefined };
}
/** Goes to a place. The address of the page changes with it; when it is the same as before, the browser would say nothing. */
function go(p: Place) {
  dropped = false;
  if (bound && (bound.lat !== p.lat || bound.lon !== p.lon)) bound = null;
  const to = writeHash(p);
  // The link only holds the pin. Pass the postal street and bounds on in memory.
  if (to !== location.hash && !p.result) { location.hash = to; return; }
  if (to !== location.hash) history.pushState(null, '', to);
  void load(p);
}
ui.sound(sound.muted);

const labels = new Labels(document.getElementById('labels')!, symbol, (d) => { const mph = city?.world.region.mph, q = mph ? d / 1609.34 : d / 1000; return `${q < 10 ? q.toFixed(1) : Math.round(q)} ${mph ? 'mi' : 'km'}`; });
try { labels.on = localStorage.getItem('names') !== '0'; } catch { /* not allowed here */ }
ui.names(labels.on);
/** Behind the rider, or in the saddle. The choice stays for the next visit. */
let restoreView = false;
function seat(outside: boolean, keep = true) {
  if (keep) restoreView = false;
  rider.outside = outside;
  if (!outside) rider.equip();
  if (!keep) return;
  if (city) post.prepare(far, farCamera, near, camera, rider.rig);
  try { localStorage.setItem('seat', outside ? '1' : '0'); } catch { /* not allowed here */ }
}
try { rider.outside = localStorage.getItem('seat') !== '0'; } catch { /* not allowed here */ }
/** In the saddle only because there is nobody to look at yet. */
let inside = false;
/** Gets the person onto the bicycle. If the files do not come, the ride goes on in the saddle and they are asked for again, less and less often. */
async function board(turn: number) {
  for (let wait = 2000; turn === turnOfCity; wait = Math.min(wait * 2, 30000)) {
    try {
      const on = await rider.mount();
      if (inside) { inside = false; seat(true, false); ui.view(true); }
      if (on && turn === turnOfCity) post.prepare(far, farCamera, near, camera, rider.rig);
      if (mode === 'riding') soon(2000, strap);
      return;
    } catch (e) { console.warn('rider', e); }
    if (rider.outside) { inside = true; seat(false, false); ui.view(false); }
    await new Promise((ok) => setTimeout(ok, wait));
  }
}
ui.view(rider.outside);

/** The places that go with the city on show: what Wikipedia knows, and what is on the street map. They stay the same when a jump within the city starts it anew. */
let guide: { name: string; lat: number; lon: number; known: Stop[] | null | 'none'; own: Stop[]; /** The town that was asked for, also after a jump to one of its places. */ town: Place | null } | null = null, asking: AbortController | null = null, pins: Pin[] = [];
function showPlaces(p: Place) {
  const picked = guide?.town ? stopsOf(guide.town) : stopsOf(p), known = guide?.known ?? null, own = guide?.own ?? [];
  const list: Stop[] | null | 'none' = picked.length ? picked : Array.isArray(known) ? blend(known, own, guide!) : own.length ? own : known;
  ui.places(list, !!picked.length);
  pins = city && Array.isArray(list) ? list.filter((s) => s.kind !== 'Street' && s.kind !== 'Neighborhood').map((s) => { const [x, z] = toLocal(city!.world.origin, s.lat, s.lon); return { name: s.name, kind: s.kind, x, z, small: !!s.everyday }; }) : [];
}
async function findPlaces(p: Place) {
  asking?.abort();
  const same = guide && guide.name === p.name && distance(guide, p) < 30000;
  if (!same) guide = { name: p.name, lat: p.lat, lon: p.lon, known: null, own: [], town: p.town ? p : null };
  showPlaces(p);
  if (stopsOf(guide!.town ?? p).length || (same && Array.isArray(guide!.known))) return;
  const mine = guide!, a = (asking = new AbortController()), late = setTimeout(() => a.abort('late'), 12000);
  mine.known = null;
  try { mine.known = await sightsNear(p.lat, p.lon, p.name, a.signal); } catch (e) { if (asking === a) { console.warn('places', e); mine.known = 'none'; } }
  clearTimeout(late);
  if (asking === a && guide === mine) showPlaces(p);
}
/** Where a ride through a town begins: in its busiest street, looking to where most is going on. Also finds the places that its people know it by. */
function heart(w: World, begin: boolean): { x: number; z: number; yaw: number; look: number } | null {
  const all = [...w.locals()], h = heartOf(all, 0, 0), first = h && w.start_at(h.x, h.z), s = first && w.start_at(h.x, h.z, livelier(all, first.x, first.z, first.yaw));
  if (guide && !guide.own.length) {
    const stop = (name: string, kind: Kind, x: number, z: number, look?: number): Stop => { const [lat, lon] = toLatLon(w.origin, x, z); return { name, kind, lat, lon, ...(look === undefined ? {} : { look }) }; };
    const street = s ? w.street(s.x, s.z, Math.sin(s.yaw), -Math.cos(s.yaw)) : '';
    guide.own = [...(s && street ? [stop(street, 'Street', s.x, s.z, ((s.yaw * 180) / Math.PI + 360) % 360)] : []), ...bestLocals(all, h?.x ?? 0, h?.z ?? 0).map((l) => {
      const p = stop(l.name, l.kind || 'Address', l.x, l.z);
      if (!l.kind) p.everyday = EVERYDAY.get(l.group!);
      else if (!destination(l)) p.everyday = p.kind;
      return p;
    })];
  }
  return begin && s ? { ...s, look: s.yaw } : null;
}
/** Kinds that you ride into. Everything else you want to see from a little way off, and from how far is here. */
const INSIDE: Kind[] = ['Neighborhood', 'Street', 'Square', 'Beach', 'Viewpoint'];
const FROM: Partial<Record<Kind, number>> = { Tower: 190, Bridge: 130, Stadium: 150, Church: 75, Monument: 65, Palace: 90, Address: 30 };
/** What the map would call the sights of a hand-made list. */
const CALLED: Partial<Record<Kind, [string, string]>> = { Church: ['place_of_worship', 'christian'], Mosque: ['place_of_worship', 'muslim'], Temple: ['place_of_worship', 'buddhist'], Palace: ['castle', 'castle'], Castle: ['castle', 'castle'] };
const known = (p: Place): Known[] => stopsNear(p.lat, p.lon).flatMap((s) => { const c = CALLED[s.kind], [x, z] = toLocal(originAt(p.lat, p.lon), s.lat, s.lon); return c ? [[x, z, ...c, s.yard ?? 0] as Known] : []; });
/** Where you are bound for, until you get there. */
let bound: Stop | null = null;
/** How far to look up there, in degrees. */
const up = (at: Spot) => bound?.up ?? at.aim?.up ?? (bound?.kind === 'Tower' ? 11 : bound?.kind === 'Church' || bound?.kind === 'Monument' ? 5 : 0);
function arrived() { if (bound) ui.arrive(bound.name, bound.everyday ?? say(bound.kind)); else if (dropped) void welcome(); bound = null; dropped = false; }
/** On the way to a point of the map. */
let dropped = false;
/** Says where one has come down: the street, the park or the sight, and the neighbourhood. */
async function welcome() {
  const c = city!, w = c.world, { x, z, yaw } = rider, street = w.street(x, z, Math.sin(yaw), -Math.cos(yaw)), sight = pins.find((p) => Math.hypot(p.x - x, p.z - z) < 60)?.name;
  const run = w.pistes?.at(x, z, Math.sin(yaw), -Math.cos(yaw));
  if (run?.name) { ui.arrive(run.name, run.detail); return; }
  // Only the map knows the parks, and the neighbourhoods whose squares are not here yet.
  const p = await within(w.mapPlace(x, z).catch(() => null), 2500);
  if (c !== city) return;
  const quarter = p?.area || findArea(w), name = (/#/.test(street) && p?.park) || street || p?.park || sight || p?.street || quarter || c.place.name;
  ui.arrive(name, quarter !== name ? quarter : '');
}

function setLight(n: number) {
  lightNo = n;
  sky.set(lightFor(n, city?.world));
  ui.lightName(sky.light.name);
  city?.props.night(sky.light.night > 0.8);
}

function closeCity() {
  const old = city;
  city = null; turnOfCity++; storm.settle(); shared.runoff.value.set(0, 0);
  if (old) { old.flakes?.close(); old.downpour?.close(); old.props.close(); old.trim.close(); old.turf.close(); old.strewn.close(); old.life.close_(); old.signs.close(); old.marks.close(); for (const e of old.extras) e.close(); old.horizon?.close(); old.world.close(); }
}

/** For shots/load.mjs and the browser's own tools: when each step of a start was done. */
const passed = (name: string) => performance.mark(`city: ${name}`);
async function load({ result, aim, ...place }: Place) {
  const wasAlpine = city?.world.region.alpine;
  closeCity();
  const turn = turnOfCity, began = performance.now();
  passed('asked for'); stage('fetching the map');
  mode = 'loading';
  ui.riding(false); ui.city(place); ui.cover(true, 'Looking up the streets…');
  // A page that has been open for a while may be an old one: see index.html.
  if (turn > 1) dispatchEvent(new Event('city:asked'));
  labels.clear(); pins = [];
  void findPlaces(place);
  try {
    begin(place);
    void loadMaterials().then(() => passed('materials'));
    const skyReady = post.finished(2000);
    // A phone gets all the time it needs. It must arrive, and then be quick.
    const slow = phone ? 8 : 1, tell = (text: string, from: number, to: number) => (share: number) => { if (phone) ui.status(text, from + (to - from) * share); };
    // Let the workers build around the models on the first pass when possible.
    const waiting: Waiting[] = [], marks = await landmarksNear(place.lat, place.lon, 8000, waiting, summer), origin = originAt(place.lat, place.lon);
    if (turn !== turnOfCity) return;
    passed('landmarks'); stage('building the first streets');
    const centres = [place, ...CITIES].map((c) => toLocal(origin, c.lat, c.lon)).filter(([x, z], i) => !i || (Math.hypot(x, z) > 1500 && Math.hypot(x, z) < 25000));
    const frontages = frontagesOf(marks);
    const world = new World(place.lat, place.lon, place.cc, clearingsOf(marks), known(place), centres, bodiesOf(marks), frontages, summer, floorsOf(marks));
    for (const { mark, x, z } of marks) mark.arrive?.(world, x, z);
    world.start(railsOf(marks), stadiumsOf(marks));
    // Let the workers raise the first streets while the card is still making the sky.
    const town = !!place.town && place.look === undefined, stop = result ?? bound;
    const reach = stop?.site ? reachOf(origin, stop) : place.see ? 340 : 110;
    // Find land on the map while the sky loads. A street near the middle of a lake may face away from it.
    const shore = result?.kind === 'Water' && !place.exact ? world.mapPlace(0, 0)
      .then((p) => p.wet ? ashore(world, 0, 0) : null).catch(() => null) : null;
    if (!town && !shore) world.update(0, 0, { reach });
    // Neither the streets nor the distant hills need to wait for the sky shaders.
    const hillsFor = () => world.horizon().catch((e) => { if (turn === turnOfCity) console.warn('horizon', e); return null; });
    const distant = town ? null : hillsFor();
    const ranges = rangesFor(origin, renderer.capabilities.maxTextureSize).catch((e) => { console.warn('mountains', e); return null; });
    await skyReady;
    if (turn !== turnOfCity) { world.close(); return; }
    sky.place(place.lat, lightFor(lightNo, world));
    await new Promise((ok) => setTimeout(ok, 0));
    if (turn !== turnOfCity) { world.close(); return; }
    near.add(world.group);
    const flakes = world.region.snow ? new Flurries() : undefined;
    const drawn = post.rehearse(near, camera, world.samples, flakes ? [flakes.cloud, flakes.smoke, flakes.breath] : []);
    const eye = new Eye(), props = new Props(world, eye), now: City = { place, world, props, trim: new Trimmings(world), turf: new Turf(world, near, renderer), strewn: new Strewn(world), life: new Life(world, props, eye), signs: new Signs(world), marks: new Landmarks(marks, sound, world.region.snow ? capLandmark : undefined, waiting), horizon: null, extras: [] };
    world.marks = now.marks.top; world.models = now.marks.near; world.arrive = (o) => post.arrive(o, near, camera);
    if (flakes) {
      now.flakes = flakes;
      near.add(now.flakes.cloud, now.flakes.smoke);
      rider.rig.add(now.flakes.breath);
    }
    ui.season(world.hasWinter, !!world.region.snow);
    ui.lightName(sky.light.name);
    far.add(world.skyline);
    near.add(props.group, now.trim.group, now.turf.group, now.strewn.group, now.life.group, now.signs.group, now.marks.group);
    city = now; shownVersion = -1;
    if (world.region.alpine || wasAlpine) { low = 1e4; lowWait = 0; }
    if (world.region.old) want(SLABS, SLATE, TILES);
    shared.old.value = world.region.old ? 1 : 0; shared.stone.value.set(world.region.setts?.[3] ?? 0x7a7772);
    shared.snow.value = world.region.snow;
    shared.fall.value = world.region.snow ? 0 : world.region.fall ? 0.45 : 0.08;
    props.night(sky.light.night > 0.8);
    post.prepare(far, farCamera, near, camera, rider.rig, !calm.matches);
    passed('drawing');
    // Build the handlebars while waiting for the first streets. Even an idle callback can
    // hold the next picture up for a tenth of a second once the bicycle is moving.
    setTimeout(() => {
      if (turn !== turnOfCity || ((phone || mode !== 'loading') && rider.outside)) return;
      rider.equip();
      if (!rider.outside) post.prepare(far, farCamera, near, camera, rider.rig);
    }, 40);
    const lookUp = () => world.places(0, 0).catch((e) => { if (turn === turnOfCity) console.warn('places', e); return []; });
    // In a town the ride begins in its middle, wherever the map has put its name.
    let to = { x: 0, z: 0 };
    if (town) { ui.status('Looking for the middle of town…', 0.12); to = heartOf(await lookUp(), 0, 0) ?? to; if (turn !== turnOfCity) return; passed('middle'); }
    const search = place.exact && place.look !== undefined ? 175 : 900;
    if (shore) {
      const at = await shore;
      if (turn !== turnOfCity) return;
      if (at) to = { x: at[0], z: at[1] };
    }
    if (town || shore) world.update(to.x, to.z, { reach });
    const forest = inSteamboat(place.lat, place.lon) ? import('./landmarks/lifts').then(m => m.forest(origin)).catch(() => undefined) : undefined;
    const hills = Promise.all([distant ?? hillsFor(), forest]).then(([d, cover]) => {
      if (!d || turn !== turnOfCity) { cover?.map.dispose(); return; }
      const horizon = now.horizon = new Horizon(d, world.region, ranges, cover);
      horizon.cut(world.solidSquare());
      far.add(horizon.group); shownVersion = -1; passed('horizon');
      // The ridges, when ready, join the hills in the next microtask.
      queueMicrotask(() => { if (turn === turnOfCity) post.hills(far, farCamera); });
    }).catch((e) => { if (turn === turnOfCity) console.warn('horizon', e); });
    // On a ski hill a point is taken as it is, and that has to be known first.
    if (world.slopes && !place.exact) { await within(world.slopes, 3000).catch(() => {}); if (turn !== turnOfCity) return; }
    ui.status('Raising the houses…', 0.2);
    // The ride can start as soon as the streets around its first yards are there. The rest comes while the camera flies in, which takes longer.
    let stood = 0, tried = -1, radius = reach, s: ReturnType<typeof stand> = null;
    while (turn === turnOfCity) {
      const waited = performance.now() - began, here = world.tile(to.x, to.z)?.data.lod === 0;
      if (here && world.stands(to.x, to.z, radius)) {
        if (tried !== world.version) {
          tried = world.version;
          s = (town ? heart(world, true) : null) ?? stand(world, to.x, to.z, place.look, place.see, stop, place.exact, place.top, radius);
        }
        if (s) {
          if (!stood) { stood = waited; passed('streets'); stage('the hills'); }
          if (now.horizon || waited > stood + (phone ? 12000 : 250) || waited >= 3000 * slow) break;
        } else {
          if (radius >= search) break;
          // The wider search can include squares we already have from the fly-in.
          radius = search;
          tried = -1;
          if (world.stands(to.x, to.z, radius)) continue;
        }
      }
      // A short failure heals by itself. After nine seconds without a single street, or at once without any connection, say so instead of making people wait.
      const lost = !here && world.failed > 3 && (waited > 9000 * slow || !navigator.onLine);
      if (!world.alive || lost || waited > 45000 * (phone ? 5 : 1)) throw new Error('The map service is not answering.');
      world.update(to.x, to.z, { reach: radius, look: waited > 650 && !calm.matches ? place.look : undefined });
      if (phone) ui.status(stood ? 'Drawing the hills…' : here ? 'Filling in the neighborhood…' : '', stood ? 0.6 : 0.2 + 0.38 * (1 - Math.exp(-waited / 7000)));
      else ui.status(here ? 'Filling in the neighborhood…' : '', 0.2 + 0.75 * Math.min(1, waited / 3500));
      await new Promise((ok) => setTimeout(ok, 40));
    }
    if (turn !== turnOfCity) return;
    if (!s) { closeCity(); bound = null; stage(''); ui.status('There is no street here.', 0); document.body.classList.add('stuck'); ui.toggle(true, 'There is no street at that place. Pick one on land.'); return; }
    stage('getting the picture ready');
    // The first picture needs dozens of shaders. A card that has never seen them takes seconds, so they are all asked for before, and side by side.
    await drawn;
    // If the hills arrive during the first draw their three shaders stop it. Give them what remains of the first three seconds.
    if (!now.horizon && performance.now() - began < 3000) await Promise.race([hills, new Promise((ok) => setTimeout(ok, 3000 - (performance.now() - began)))]);
    if (turn !== turnOfCity) return;
    now.horizon?.cut(world.solidSquare());
    post.prepare(far, farCamera, near, camera, rider.rig, !calm.matches);
    await post.finished(4000 * slow, phone ? tell('Getting the picture ready…', 0.65, 0.95) : undefined);
    if (turn !== turnOfCity) return;
    stage('the first picture'); tell('Almost there…', 0.95, 0.95)(1);
    await post.distance(far, farCamera);
    if (turn !== turnOfCity) return;
    passed('shaders');
    showPlaces(place);
    // The person and the bicycle come while the camera flies in. If they are late, the ride begins in the saddle and the camera moves out when they are there.
    void board(turn);
    soon(2500, () => { if (turn === turnOfCity) now.turf.prepare(); });
    soon(2500, () => { if (turn === turnOfCity) props.winter((o) => post.ready(o, near, camera)).catch((e) => console.warn('twigs', e)); });
    // Ships, birds and the like come once one is riding.
    const more = () => { if (turn !== turnOfCity) return; void now.life.freeways().catch((e) => console.warn('freeways', e)); extrasFor(world, (e) => { if (turn !== turnOfCity) { e.close(); return; } now.extras.push(e); near.add(e.group); }); };
    if (!phone) setTimeout(more, 2500); else if (plan.extras) void inTurn(async () => more());
    if (!town) void lookUp().then(async (all) => {
      const h = heartOf(all, 0, 0) ?? to, since = performance.now();
      while (turn === turnOfCity && !world.stands(h.x, h.z, 200) && performance.now() - since < 15000) await new Promise((ok) => setTimeout(ok, 300));
      if (turn === turnOfCity) { heart(world, false); showPlaces(place); }
    });
    if (aim) {
      const [dx, dz, up] = aim;
      s.look = Math.atan2(dx, -dz);
      s.aim = { x: s.x + dx, z: s.z + dz, up };
    }
    arrive(now, s);
    // Save the finished view immediately. The original search pin may be a whole block away.
    if (dropped || result) history.replaceState(null, '', writeHash(spot(now)));
    rider.ridden = 0;
    fly = 0; mode = 'flying'; world.rising = true;
    ui.cover(false);
    passed('ready'); stage('flying in');
    if (phone && !calm.matches) ui.say('Tap to skip', 2.6);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) land();
  } catch (e) {
    if (turn !== turnOfCity) return;
    console.error(e);
    failed();
  }
}
function failed() {
  dispatchEvent(new Event('city:failed'));
  closeCity();
  stage('');
  ui.status('The city could not be loaded. The free map service may be busy. Check your connection, or try again in a minute.', 0, true);
}
function land() { mode = 'riding'; if (city) city.world.rising = false; rider.show(true); ui.riding(true); ui.keys(rider.skiing || rider.ridden < 60); arrived(); soon(phone ? 9000 : 4500, strap); stage('riding'); if (phone) setTimeout(settle, 1500); }
/** Does something a while later, when there is a moment for it. */
function soon(ms: number, f: () => void) { setTimeout(() => { if ('requestIdleCallback' in window) requestIdleCallback(() => f(), { timeout: 1500 }); else f(); }, ms); } // Safari does not know it
/** Fetches the jetpack: a while after the start, so that it is there before the first tip speaks of it, or right now. */
async function strap() { try { await rider.strap((o) => post.ready(o, near, camera)); } catch (e) { console.warn('jetpack', e); } }
/** Where to put the rider for a point: on the nearest street, or where the thing at that point can be seen well. A point of the map, which is exact but looks nowhere, is taken as it is. */
function stand(w: World, x: number, z: number, look?: number, see = false, stop: Stop | null = null, exact = false, top = false, radius = 900): Spot | null {
  // In winter the nearest street of a ski hill may be a mile away, down in the village.
  exact ||= !!w.pistes?.hill(x, z);
  // A map pick follows the street. A bare ! link keeps the original topmost footing.
  if (exact && look === undefined) return stop?.site ? approach(w, x, z, stop) : ground(w, x, z, dropped);
  if (exact && look !== undefined) {
    const to = (look * Math.PI) / 180, f = bound ? false : footing(w, x, z);
    if (f === null) return null;
    // Where somebody has stood one can stand again, on a bridge and at the very shore. A landmark keeps off the water and off its own walls.
    const p = f && !(w.region.alpine && w.indoors(x + 7 * Math.sin(to), z - 7 * Math.cos(to))) ? { x, z } : w.dry(x, z, to);
    if (!p) return null;
    w.push(p, 0.5, f && (top || w.wet(x, z)) ? f.over : 0);
    return { ...p, yaw: to, look: to, feet: top || w.onPier(p.x, p.z) ? Infinity : undefined };
  }
  if (look !== undefined) { const to = (look * Math.PI) / 180, s = w.start_at(x, z, to, radius); return s && { ...s, look: to }; }
  const kind = stop?.kind;
  if (stop && (stop.site || kind === 'Street')) {
    const at = approach(w, x, z, stop);
    if (at || kind === 'Water') return at;
  }
  const seen = see ? w.view(x, z, (kind && FROM[kind]) ?? 85) : null, s = seen ?? w.start_at(x, z, undefined, radius);
  return s && { look: s.yaw, ...s };
}

let focus: Spot | undefined;
let wide = 0;
function arrive(c: City, at: Spot) {
  focus = at;
  const target = bound && c.marks.find(bound.name);
  const [x, z] = bound && bound.look === undefined ? toLocal(c.world.origin, bound.lat, bound.lon) : [at.x, at.z];
  // Overlooks with a raised camera already show the view over the rider's head.
  const aim = at.aim ?? (bound && !bound.lift ? target ?? { x, z } : null);
  // At a steep overlook keep a few degrees of street below the horizon.
  wide = bound?.lift ? Math.min(86, 2 * up(at) - 5) : 0;
  const flying = rider.flight.on;
  rider.put(at.x, at.z, at.yaw, c.world, at.look, up(at), bound?.lift, aim ? { x: aim.x, z: aim.z, movers: c.life } : undefined, at.feet, at.level);
  if (flying && !rider.flight.on) landed();
}
/** Down to a point that was picked on the map: right there, see drop.ts. */
async function drop(x: number, z: number, result?: Stop) {
  const c = city;
  if (!c) return;
  const w = c.world, turn = turnOfCity;
  const ready = Math.hypot(x, z) <= 12000 && (!result || w.stands(x, z, reachOf(w.origin, result)));
  const at = !ready ? null : result ? approach(w, x, z, result) : ground(w, x, z, true);
  bound = null; dropped = true;
  // Down to the ground, also for whoever hangs in the air.
  if (rider.flight.on) { rider.fly(false, w); landed(); }
  if (at) { arrive(c, at); history.pushState(null, '', writeHash(spot(c))); fly = 0.45; mode = 'flying'; ui.riding(false); return; }
  // There are no streets yet, so the city begins anew at that point.
  mode = 'loading'; ui.riding(false); ui.cover(true, 'Looking up the streets…');
  const wet = await w.mapPlace(x, z).then((p) => p.wet, () => false), [a, b] = wet ? await ashore(w, x, z).catch(() => [x, z]) : [x, z];
  if (turn !== turnOfCity) return;
  const [lat, lon] = toLatLon(w.origin, a, b), to: Place = { ...c.place, result, lat, lon, look: undefined, see: undefined, town: undefined, exact: true, top: undefined };
  history.pushState(null, '', writeHash(to));
  void load(to);
}
async function jump(s: Stop) {
  dropped = false;
  const p = asked(), [x, z] = toLocal(city?.world.origin ?? originAt(p.lat, p.lon), s.lat, s.lon), see = s.look === undefined && !INSIDE.includes(s.kind);
  bound = s;
  // Far from where the city was started the plane map gets less exact, so begin anew there. After a failed start there is no city at all.
  if (!city || Math.hypot(x, z) > 12000 || city.world.tile(x, z)?.data.lod !== 0) { go({ ...p, lat: s.lat, lon: s.lon, look: s.look, see, exact: s.exact, top: undefined, town: undefined, result: s.site ? s : undefined }); return; }
  const w = city.world, reach = s.site ? reachOf(w.origin, s) : 900;
  // A search within the ride can reuse all its streets, including squares already on the way.
  if (s.site && !w.stands(x, z, reach)) {
    const since = performance.now(), turn = turnOfCity;
    mode = 'loading'; ui.riding(false); ui.cover(true, 'Filling in the neighborhood…');
    while (!w.stands(x, z, reach)) {
      if (!w.alive || performance.now() - since > 45000) return failed();
      w.update(x, z, { reach });
      await new Promise((ok) => setTimeout(ok, 40));
      if (turn !== turnOfCity) return;
    }
    ui.cover(false); mode = 'riding'; ui.riding(true);
  }
  const at = stand(w, x, z, s.look, see, s, s.exact, false, reach);
  if (at) {
    arrive(city, at);
    if (s.site) history.pushState(null, '', writeHash(spot(city)));
    fly = 0.45; mode = 'flying'; ui.riding(false);
  } else bound = null;
}
/** On with the jetpack and up, or straight down onto whatever is below. */
async function pack() {
  if (!city || mode !== 'riding' || rider.keen) return;
  const w = city.world, f = rider.flight;
  if (!f.on) {
    if (rider.tunnel === 'covered') { ui.say('Ride out of the tunnel to take off.', 2); return; }
    ui.flying(true); ui.keys(true); sound.ignite();
    // Whoever is very quick gets up on the pedals until the pack is there, but does not wait long for it.
    if (!rider.strapped) {
      const turn = turnOfCity;
      rider.keen = true; await Promise.race([strap(), new Promise((ok) => setTimeout(ok, 1500))]); rider.keen = false;
      if (turn !== turnOfCity || mode !== 'riding' || rider.tunnel) { ui.flying(false); return; }
    }
    aloft = 0;
    if (!drag) looked = 0;
    rider.fly(true, w);
    return;
  }
  // A key pressed twice by mistake still means down.
  if (f.home) { if (f.long > 0.5) { f.home = null; ui.say('Staying up.', 1.5); } return; }
  f.come(rider);
  // Gone before the feet touch down.
  ui.say('Coming down…', clamp(f.high / 22, 0.7, 2.4));
}
/** Feet back on the ground. */
function landed() { ui.flying(false); ui.keys(rider.skiing || rider.ridden < 60); if (rider.skiing) sound.snow(2); else sound.clack(); }
let aloft = 0;
const tips = new Tips($('tip'));

function reset() {
  if (!city || mode !== 'riding') return;
  if (rider.flight.on) { rider.fly(false, city.world); landed(); }
  const at = city.world.start_at(rider.x, rider.z, rider.yaw);
  if (at) { rider.put(at.x, at.z, at.yaw, city.world, at.yaw, 0, 0, undefined, undefined, at.level); ui.say('Back on the street.'); }
}

// Keys, touch and looking around.
const held = new Set<string>(), touch = { up: false, down: false };
let drag: { id: number; x: number; y: number } | null = null, looked = 0;
/** Turns the head by so many points of a finger or a mouse. */
function lookBy(dx: number, dy: number) { rider.look.yaw = rider.outside && rider.mounted ? rider.look.yaw + dx * -0.0042 : clamp(rider.look.yaw + dx * -0.0034, -2.7, 2.7); rider.look.pitch = clamp(rider.look.pitch + dy * 0.0028, -1.1, 1.1); looked = 1.6; }
/** On the way down to a street with the jetpack. */
const landing = () => rider.flight.on && !!rider.flight.home;
/** On a phone. A double tap does what the jetpack's button does, except on the way down, where it would only be a mistake. */
const thumb = new Thumb({
  twice: () => { if (mode === 'riding' && !landing()) $('pack').click(); },
  look: lookBy,
  rests: (left, steering) => { if (!rider.flight.on) document.body.classList.toggle('lefty', left); if (steering && !rider.skiing) tips.steered(rider.flight.on); },
});
// A gesture during loading can already unlock the speakers.
let pictured = false, heard = false;
function listen() {
  heard = true;
  sound.wake(pictured);
}
for (const event of ['keydown', 'pointerdown', 'pointerup', 'touchend', 'click']) addEventListener(event, listen, { capture: true, passive: true });
let hopped = false;
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (ui.open) ui.toggle(false); else ui.guide(false); return; }
  // While Cmd is down a Mac never says that another key was let go, so nothing may stay pressed.
  if (e.metaKey || e.ctrlKey || e.altKey) held.clear();
  if (ui.open || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
  // Keep the steering keys together. Shortcuts follow the letters on the keyboard.
  const move = /^Key[WASDQEX]$/.test(e.code);
  const c = move ? e.code : e.key === '/' ? 'Slash' : /^[a-z]$/i.test(e.key) ? 'Key' + e.key.toUpperCase() : e.code;
  // Nobody rides behind the large map. Only the cities, the landmarks and the sound still listen.
  if (ui.mapped && !/^Key[CLMP]$/.test(c)) return;
  if (/Space|Enter/.test(c) && (e.target as Element).closest?.('button, a')) return; // that key presses the button
  if (move || /^(Arrow|Space$|Slash$|Key[BRTNVJMCLP]$)/.test(c)) e.preventDefault(); // also before a repeat starts Firefox's Quick Find
  if (e.repeat) return;
  held.add(e.code);
  if (mode === 'flying' && fly > 0.05 && /Space|Enter|KeyW|ArrowUp/.test(c)) fly = Math.max(fly, 0.8);
  if (c === 'Space' && mode === 'riding') hopped = true;
  if (c === 'KeyB' && !rider.skiing) sound.bell();
  if (c === 'KeyR') reset();
  if (c === 'KeyT') $('light').click();
  if (c === 'KeyN') $('names').click();
  if (c === 'KeyV') $('seat').click();
  if (c === 'KeyJ') $('pack').click();
  if (c === 'KeyM') { sound.mute(); ui.sound(sound.muted); }
  if (c === 'KeyC' || c === 'Slash') ui.toggle(true);
  if ((c === 'KeyL' || c === 'KeyP') && mode === 'riding') $('see').click();
});
addEventListener('keyup', (e) => held.delete(e.code));
const letGo = () => { held.clear(); drag = null; thumb.clear(); Object.assign(touch, { up: false, down: false }); for (const b of document.querySelectorAll('[data-hold]')) b.classList.remove('on'); };
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); sound.sleep(document.hidden); });
// A click on the bar must not leave the keyboard there, or the space bar would press the button again instead of hopping.
$('bar').addEventListener('mousedown', (e) => e.preventDefault());
const view = renderer.domElement;
if (phone) thumb.listen(view);
view.addEventListener('pointerdown', (e) => { view.focus(); if (phone) { if (ui.shut()) thumb.clear(); /* that touch was for closing */ if (mode === 'flying' && fly > 0.02) fly = Math.max(fly, 0.8); } if (phone && e.pointerType !== 'mouse') return; if (e.pointerType === 'mouse' || e.clientY < innerHeight * 0.5) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; view.setPointerCapture(e.pointerId); } });
view.addEventListener('pointermove', (e) => { if (drag?.id !== e.pointerId) return; lookBy(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; });
for (const n of ['pointerup', 'pointercancel']) view.addEventListener(n, (e) => { if (drag?.id === (e as PointerEvent).pointerId) drag = null; });
for (const b of document.querySelectorAll<HTMLElement>('[data-hold]')) {
  const set = (on: boolean) => { const w = b.dataset.hold; if (w === 'hop') hopped ||= on && mode === 'riding'; else touch[w as 'up' | 'down'] = on; b.classList.toggle('on', on); };
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => set(false));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
$('bell').onclick = $('ring').onclick = () => { sound.bell(); };
$('fly').onclick = () => { if (!landing()) $('pack').click(); };
function $(id: string) { return document.getElementById(id)!; }
function input(): Input {
  const on = (...k: string[]) => k.some((c) => held.has(c)), hop = hopped;
  hopped = false;
  // On the way down to a street only the button for up stops it. A thumb that has just tapped still lies on the glass.
  const air = rider.flight.on, home = landing(), grip = home ? { go: 0, brake: 0, turn: 0 } : thumb.read(performance.now() / 1000, air ? rider.flight.speed : rider.v);
  return { hop, up: on('Space', 'KeyE') || touch.up, down: on('KeyQ', 'KeyX') || (touch.down && !home), go: on('KeyW', 'ArrowUp') ? 1 : grip.go, brake: on('KeyS', 'ArrowDown') ? 1 : air ? 0 : grip.brake, turn: clamp((on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0) + grip.turn, -1, 1), sprint: on('ShiftLeft', 'ShiftRight') || (rider.skiing && thumb.tuck), thumb: phone };
}

let rush = 0;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** The faster the ride, the wider the view. */
const fov = () => {
  const tall = innerWidth < innerHeight, k = smooth(0, 1, rider.out);
  const base = (tall ? 82 : 70) * (1 - k) + (tall ? 72 : 55) * k;
  // The saddle looks four degrees higher. Ease back to normal as the camera drops.
  const extra = Math.max(0, wide + 8 * (1 - k) - base) * smooth(0, 1.4, rider.lift);
  return base + extra + rush * 11;
};
/** The picture is gone, and has to be made anew even while the city rests. */
let blank = false;
function size() {
  post.size(); blank = true;
  for (const c of [camera, farCamera]) { c.aspect = innerWidth / innerHeight; c.fov = fov(); c.updateProjectionMatrix(); }
}
addEventListener('resize', size);
let lost = false, rebuilding = false, seen = -1e9;
document.addEventListener('visibilitychange', () => { if (!document.hidden) seen = performance.now(); });
view.addEventListener('webglcontextlost', () => {
  lost = true;
  if (phone) { again(); return; }
  ui.say('Graphics paused. If the ride doesn’t return, reload the page.', 30);
});
/** Says that it cannot go on, with a button that begins anew at the same spot. */
function stopped(why: string, then = () => location.reload()) {
  keepSpot(); ui.riding(false); ui.cover(true, why); ui.status(why, 0, true);
  $('again').onclick = then;
}
function keepSpot() { if (city && mode !== 'loading') history.replaceState(history.state, '', ui.spot()); }
// A phone closes a page without a word. So the address follows the ride, and one comes back where one was.
if (phone) setInterval(keepSpot, 4000);
/** A phone takes the graphics away from a page that needs too much, or from one that nobody looks at. Then everything begins anew at the same spot, with less of it in the first case. */
function again() {
  keepSpot();
  if (document.hidden) { stage(''); document.addEventListener('visibilitychange', () => location.reload(), { once: true }); return; }
  if (performance.now() - seen < 4000) { stage(''); location.reload(); return; }
  const more = lighter('graphics lost');
  if (!more) { stopped('This phone has no room for the city right now. Close other pages and try again.'); return; }
  ui.riding(false); ui.cover(true, 'Starting again with less detail…');
  setTimeout(() => location.reload(), 700);
}
view.addEventListener('webglcontextrestored', () => {
  lost = false;
  if (phone) return;
  city?.world.clearMeshes();
  rebuilding = !!city; blank = true;
  setLight(lightNo);
  void loadMaterials(true);
});

/** Where the picture begins. From high up nothing is close, and the far things stay apart from each other better. */
function clip(n: number) { if (camera.near !== n) { camera.near = n; camera.updateProjectionMatrix(); } }
/** The way down from the sky to the rider. */
const eye = new THREE.Vector3(), end = new THREE.Vector3(), turn = new THREE.Quaternion();
function descend(t: number) {
  const k = 1 - smooth(0, 1, t), back = 1500 * k ** 2.6, up = 780 * k ** 1.55, side = Math.sin(k * 2.2) * 420 * k ** 2;
  const s = Math.sin(rider.yaw), c = -Math.cos(rider.yaw);
  rider.pose(0);
  rider.rig.updateMatrixWorld(true);
  camera.getWorldPosition(end); camera.getWorldQuaternion(turn);
  eye.set(end.x - s * back - c * side, end.y + up, end.z - c * back + s * side);
  const m = new THREE.Matrix4().lookAt(eye, new THREE.Vector3(rider.x + s * 60, rider.y + 1.6 + up * 0.12, rider.z + c * 60), new THREE.Vector3(0, 1, 0));
  rider.aim(eye, new THREE.Quaternion().setFromRotationMatrix(m).slerp(turn, smooth(0.72, 1, t)));
  clip(up > 40 ? 3 : 0.12);
}
/** Standing still, one looks up at what is tall and in front. */
const TALL: Partial<Record<Kind, number>> = { Tower: 105, Church: 34, Monument: 26, Palace: 16, Stadium: 18, Bridge: 24 };
let stood = 0;
function admire(dt: number) {
  stood = Math.abs(rider.v) < 0.3 ? stood + dt : 0;
  let best = 0, yaw = 0, pitch = 0;
  if (stood > 2) for (const p of pins) {
    const high = TALL[p.kind], d = Math.hypot(p.x - rider.x, p.z - rider.z), a = Math.atan2(p.x - rider.x, rider.z - p.z) - rider.yaw, off = Math.atan2(Math.sin(a), Math.cos(a));
    if (!high || d < 40 || d > 1500 || Math.abs(off) > 0.95) continue;
    const up = Math.atan(high / d); if (up > best && up > 0.07) { best = up; yaw = off * 0.8; pitch = Math.min(0.34, up * 0.85); }
  }
  const q = Math.min(1, dt * (best ? 0.9 : 3));
  rider.look.yaw += (yaw - Math.atan2(Math.sin(rider.look.yaw), Math.cos(rider.look.yaw))) * q; rider.look.pitch += (pitch - rider.look.pitch) * q;
}
/** How near open water is, for the gulls, from 0 to 1. Asked now and then. */
let sea = 0, seaIn = 0;
function shore(w: World, dt: number) {
  if ((seaIn -= dt) > 0) return sea;
  seaIn = 1.5;
  let all = 0;
  for (const [r, much] of [[70, 0.3], [180, 0.35], [380, 0.35]]) { let n = 0; for (let i = 0; i < 12; i++) if (w.wet(rider.x + Math.cos(i * 0.5236) * r, rider.z + Math.sin(i * 0.5236) * r)) n++; all += much * Math.min(1, n / 4); }
  return (sea = all);
}

let last = performance.now(), sparing = 0, hud = 0, wasBump = 0, wasHonk = 0;
const v3 = new THREE.Vector3(), ahead = new THREE.Vector3();
function frame(now: number) {
  requestAnimationFrame(frame);
  if (lost || sky.measuring || (mode === 'flying' && post.busy())) return;
  const real = (now - last) / 1000, dt = Math.min(0.05, real);
  last = now;
  if (document.hidden || mode === 'loading') return;
  if (city && !city.world.alive) {
    try { history.replaceState(history.state, '', writeHash(spot(city))); } catch (e) { console.warn('spot', e); }
    bound = null; dropped = false; mode = 'loading';
    // As on a change of city, keep the jetpack on if it was on.
    ui.riding(false); ui.guide(false); ui.cover(true);
    if (ui.open) ui.toggle(false);
    labels.clear(); pins = [];
    return failed();
  }
  if (rebuilding && city) {
    // Keep the wheels still until the street under them is back.
    if (!city.world.tile(rider.x, rider.z)) {
      city.world.update(rider.x, rider.z, { reach: 100 });
      return;
    }
    rebuilding = false;
    ui.say('Back again.');
  }
  sendLayers(renderer);
  if (ui.mapped || ui.helping) {
    // The ride stands still and its picture stays, so that the graphics card can rest. The town goes on to hum.
    tips.update(0, false, rider.flight.on);
    if (noise) sound.update(dt, { ...noise, v: 0, push: 0, pace: 0, brake: 0, effort: 0, jet: Math.min(noise.jet, 0) });
    if (blank) step(0, 1);
    return;
  }
  if (phone && (sparing -= dt) < 0) { sparing = 2; drain(renderer, near); }
  step(dt, real);
  if (!pictured && city) requestAnimationFrame(() => {
    if (pictured) return;
    pictured = true;
    // Leave the first picture clear of the sharp textures, trees, people and cars. On a phone all of that waits until somebody rides, and then comes one after the other.
    if (!phone) settle();
    if (heard) sound.wake();
    else soon(3500, () => { sound.open(); soon(0, () => sound.build()); });
  });
}
/** Lets a storm come and go: first the drops, then the water in the streets, which stays for a while in the sun. */
function weather(dt: number) {
  if (!city || mode === 'loading') return;
  const c = city, base = lightFor(lightNo % 2, c.world).wet;
  shared.baseWet.value = base;
  if (c.world.region.snow) return;
  storm.on = rains(lightNo);
  if (storm.on && !c.downpour) {
    const { mesh } = c.downpour = new Downpour(phone ? 2200 : 7000);
    // The first drops fall once the card has their shader ready.
    void post.arrive(mesh, near, camera).then(() => { if (city === c) near.add(mesh); });
  }
  shared.wet.value = storm.update(dt, base); shared.rain.value = Math.max(storm.rain, base > 0.9 ? 0.5 : 0);
  shared.runoff.value.set(storm.rain, storm.flow);
  if ((coverWait -= dt) > 0) return;
  // Under a bridge, in a tunnel or in a house no rain falls.
  coverWait = 0.25; covered = storm.rain > 0 && (c.marks.indoors || !!c.world.floor(rider.x, rider.z, rider.y + 0.5).tunnel || c.world.floor(rider.x, rider.z, Infinity).y > rider.y + 3);
}
/** What there was to hear last. */
let noise: Heard | null = null;
function step(dt: number, real: number) {
  blank = false;
  shared.was.value = shared.time.value;
  shared.time.value += dt;
  const time = shared.time.value;
  weather(dt);
  if (city && mode !== 'loading') {
    const c = city, i: Input = mode === 'riding' && !ui.open ? input() : { go: 0, brake: 0, turn: 0, sprint: false, hop: false, thumb: phone };
    rider.still = calm.matches || ui.busy;
    if (mode === 'flying') {
      // A slow phone comes down in the same time as a quick one.
      fly = Math.min(1, fly + (phone ? Math.min(real, 0.3) / 6 : dt / 8.5));
      rider.show(rider.outside && rider.mounted ? fly > 0.4 : fly > 0.965);
      rider.idle(dt);
      descend(fly);
      if (fly >= 1) land();
    } else {
      rider.calm = calm.matches;
      const was = rider.flight.on;
      if (was) { c.world.soar(rider.x, rider.z); aloft += dt; }
      rider.update(dt, i, c.world, c.life);
      if (was && !rider.flight.on) landed();
      // Off a roof and over the water it comes on by itself.
      if (!was && rider.flight.on) { aloft = 0; ui.flying(true); ui.keys(true); sound.ignite(); }
      const f = rider.flight, above = f.on ? f.high : 0;
      clip(above > 40 ? 1 : above > 8 ? 0.5 : 0.12);
      const wide = calm.matches ? 0 : clamp((rider.v - 9) / 13, 0, 1);
      rush += (wide - rush) * Math.min(1, dt * 2.2);
      if (f.on ? aloft > 45 : rider.skiing ? rider.skis.distance > 180 : rider.ridden > 90) ui.keys(false);
      // In the air the view stays where it was turned to, until the flight goes on.
      if (!drag && !thumb.looking && !rider.gazing && (looked -= dt) < 0 && (!f.on || (i.go && f.speed > 4))) admire(dt);
      if (rider.bump > 1.5 && wasBump <= 1.5) rider.skiing ? sound.snow(rider.bump) : sound.thud(rider.bump);
      wasBump = rider.bump;
      if (rider.knock > 0.8) rider.skiing ? sound.snow(rider.knock) : sound.thud(rider.knock * 1.4, rider.hard);
    }
    if (Math.abs(camera.fov - fov()) > 0.02) for (const o of [camera, farCamera]) { o.fov = fov(); o.updateProjectionMatrix(); }
    ui.skiing(rider.skiing, rider.outside);
    const m = rider.manner;
    sound.update(dt, noise = { skiing: rider.skiing, edge: Math.min(1, rider.skis.spray + .35 * Math.abs(rider.skis.lean)), v: rider.flight.on ? Math.hypot(rider.v, rider.flight.vy) : rider.v, push: m.ride.push, pace: m.pace, phase: rider.phase, brake: m.ride.brake, effort: m.effort, air: rider.air, surface: rider.surface, wet: c.flakes ? 0 : shared.wet.value, rain: covered ? shared.rain.value * 0.35 : shared.rain.value, night: shared.night.value, sea: shore(c.world, dt), busy: c.life.traffic, flying: mode === 'flying', outside: rider.out > 0.5, jet: rider.flight.on ? rider.flight.thrust : -1, high: rider.flight.on ? rider.flight.over : rider.roof ? rider.y - c.world.land(rider.x, rider.z) : 0 });
    tips.update(Math.min(real, 0.3), mode === 'riding' && !ui.busy && !landing(), rider.flight.on, rider.skiing);
    c.world.update(rider.x, rider.z, { camera, ...(rider.flight.on ? { flight: rider.flight } : { rider }) });
    c.world.grow(dt);
    if (c.world.blend) c.world.blend = mode === 'riding' ? Math.max(0, c.world.blend - dt) : 0;
    if (shownVersion !== c.world.version) { shownVersion = c.world.version; c.horizon?.cut(c.world.solidSquare()); c.world.thin(); }
    const high = mode === 'flying' ? fly < 0.7 : rider.flight.on && rider.flight.over > 190;
    c.props.update(v3.set(rider.x, rider.y, rider.z), high);
    c.trim.update(rider.x, rider.z, high);
    c.strewn.update(v3, high);
    c.life.update(dt, rider.flight.on && rider.flight.high > 3 ? { x: rider.x, y: rider.y, z: rider.z, yaw: rider.yaw, v: 0 } : rider, camera);
    if (c.life.honk && !wasHonk) sound.honk();
    wasHonk = c.life.honk;
    c.signs.update(dt, rider.x, rider.z);
    for (const e of c.extras) e.update(dt, rider);
    if (c.marks.update(time, shared.night.value, c.world, rider)) post.moving(c.marks.group, near, camera);
    // Floodlights are painted onto the ground. Sample the same pool for the rider and the powder in the air.
    if (rider.skiing) {
      let light = 0;
      if (shared.night.value) for (const o of c.marks.group.children) if (o.visible && typeof o.userData.lit === 'function')
        light = Math.max(light, o.userData.lit(rider.x - o.position.x, rider.z - o.position.z));
      rider.skis.flood = light * shared.night.value;
    }
    // An indoor stop can put the chase camera through a wall. Borrow the saddle view
    // for the visit, and leave the player's saved choice alone.
    if (c.marks.indoors && bound?.exact && rider.outside) { restoreView = true; seat(false, false); ui.view(false); }
    if (restoreView && !c.marks.indoors) { restoreView = false; seat(true, false); ui.view(true); }
    if ((hud -= dt) < 0) { hud = 0.12; showHud(c); }
  }
  rider.rig.updateMatrixWorld(true);
  labels.update(dt, city?.world as World, camera, rider, pins, !!city && !city.marks.indoors && mode === 'riding' && !ui.open, rider.box());
  camera.getWorldPosition(farCamera.position);
  camera.getWorldQuaternion(farCamera.quaternion);
  if (city?.world.region.alpine && mode === 'riding') city.world.alpineView(camera, rider.x, rider.z);
  if (city?.flakes) {
    city.flakes.update(farCamera.position, sky.light.night > 0.8, city.world);
    city.flakes.breath.visible = mode === 'riding';
    city.flakes.breath.material.uniforms.speed.value = Math.abs(rider.v);
  }
  if (city?.downpour) city.downpour.update(dt, farCamera.position, storm.rain, covered);
  sky.dome.position.copy(farCamera.position);
  city?.props.flora.frame(renderer, camera, dt);
  camera.getWorldDirection(ahead).setY(0).normalize();
  // Shadows are worked out where they fall: down on the ground when the flyer is far above it.
  sky.follow(v3.set(rider.x, rider.y - (rider.flight.on && rider.flight.over > 45 ? rider.flight.over : 0), rider.z), mode === 'flying' && fly < 0.8 ? ahead.set(0, 0, 0) : ahead);
  if (city && mode !== 'loading') city.turf.update(dt, camera, mode === 'flying' ? fly < 0.8 : rider.flight.on && rider.flight.over > 25);
  // Sharper on fast machines, smoother on slow ones. Another size empties the picture, so this comes before it is drawn.
  if (mode === 'riding' && !ui.mapped) { post.pace(Math.min(real, 0.2)); Turf.much = Turf.most * post.ease; }
  if (city) post.draw(shot(dt), mode === 'flying', true); else { renderer.setRenderTarget(null); renderer.clear(); }
}
/** What the camera films now. Haze gathers over the lowest ground around, which is looked for again every so often. */
const shot = (dt: number): Shot => {
  if (city && (lowWait -= dt) < 0) {
    lowWait = 1;
    let found = rider.y;
    for (let i = 0; i < 48; i++) { const a = i * 2.4, r = 40 + 26 * i, x = rider.x + Math.cos(a) * r, z = rider.z + Math.sin(a) * r; if (city.world.tile(x, z)) found = Math.min(found, city.world.land(x, z)); }
    low = Math.abs(found - low) > 150 ? found : low + (found - low) * 0.2;
  }
  return { far, farCamera, near, camera, sky, blend: city?.world.blend, me: rider.rig, low: Math.min(low, city?.horizon?.valley ?? Infinity), dt };
};
let low = 1e4, lowWait = 0;
let area = '', areaWait = 0;
/** The nearest name of a neighbourhood. One on the other shore is hardly ever the right one. */
function findArea(w: World): string {
  let best = 2200, name = '';
  for (const o of w.tiles.values()) for (const a of o.data.areas) {
    const dx = a.x - rider.x, dz = a.z - rider.z;
    let d = Math.hypot(dx, dz), over = 0;
    if (d >= best || (a.reach !== undefined && d > a.reach)) continue;
    for (let k = 1; k < 20; k++) if (w.wet(rider.x + (dx * k) / 20, rider.z + (dz * k) / 20)) over++;
    if ((over * d) / 20 > 120) d += 1200;
    if (d < best) { best = d; name = a.name; }
  }
  // The quarters in the menu are where people know them to be. The map puts each name in one single spot, often far from its main street.
  if (city?.world === w) for (const s of stopsOf(city.place)) if (s.kind === 'Neighborhood' || s.kind === 'Square') {
    const [x, z] = toLocal(w.origin, s.lat, s.lon), d = Math.hypot(x - rider.x, z - rider.z);
    if (d >= Math.min(best, 700)) continue;
    // Right beside a public square, prefer its name to a distant quarter.
    // A guide pin alone can be a viewpoint, so check for the park itself.
    if (s.kind === 'Square') {
      if (d > 70) continue;
      const park = w.tile(x, z)?.data.locals.find(l => l.kind === 'Park' && (l.name === s.name || l.name.startsWith(s.name + ' ')));
      if (!park || Math.hypot(park.x - rider.x, park.z - rider.z) > 70) continue;
    }
    best = d; name = s.name;
  }
  return name;
}
function showHud(c: City) {
  const w = c.world, dx = Math.sin(rider.yaw), dz = -Math.cos(rider.yaw), { street, cross, near } = w.address(rider.x, rider.z, dx, dz, rider.waiting);
  if (areaWait-- <= 0) { areaWait = 8; area = findArea(w); }
  const f = rider.flight, mph = w.region.mph, high = f.on ? f.over : rider.roof ? rider.y - w.land(rider.x, rider.z) : 0, up = high > 3 ? high : 0;
  ui.height(up ? `${Math.round(up * (mph ? 3.281 : 1)).toLocaleString('en-US')} ${mph ? 'ft' : 'm'} up` : '');
  const speed = `${Math.round(Math.abs(rider.v) * (w.region.mph ? 2.237 : 3.6))}`, unit = w.region.mph ? 'mph' : 'km/h';
  // High up the neighbourhood says more than the street right below.
  const here = f.on && !f.landed ? '' : c.marks.called(rider.x, rider.z, rider.roof && rider.vy > -5);
  const run = up <= 60 && w.pistes?.at(rider.x, rider.z, dx, dz, rider.skiing ? rider.skis.trail : '');
  if (run && run.name) ui.hud(run.name, run.detail, speed, unit);
  else if (here) ui.hud(here, area || c.place.name, speed, unit);
  else if (up > 60) ui.hud(area || c.place.name, area ? c.place.name : '', speed, unit); else ui.hud(street, [cross ? `at ${cross}` : near && `near ${near}`, area || c.place.name].filter(Boolean).join(', '), speed, unit);
  rider.screenText(speed, unit);
  ui.drawMap(w, rider.x, rider.z, rider.yaw);
}

// A new version of the page is not a death of the old one: see machine.ts.
addEventListener('city:leave', () => { stage(''); closeCity(); });
addEventListener('hashchange', () => { dropped = false; const p = location.hash.length > 1 ? readHash(location.hash) : HOME; if (p) void load(p); });
size();
ui.lightName(lightFor(0).name);
ui.machine(tells(), eased, less, () => { anew(); location.reload(); });
// Let the test rider keep the street triangles before the first tile arrives.
if ('rideRobot' in window && typeof window.rideRobot === 'function') window.rideRobot({ World, Cells, WHEELS, Ray: THREE.Ray, pack });
dispatchEvent(new Event('city:started'));
if (stuck) { stage(''); ui.city(asked()); stopped('The page has stopped twice, even with the least detail. Close other tabs and apps, then try again.', () => void load(asked())); } else void load(readHash(location.hash) ?? HOME);
requestAnimationFrame(frame);

// For the checks in test/ride.mjs.
Object.assign(window, { ride: { rider, held, tips, setLight, step, hop: () => { hopped = true; }, info: () => ({ mode, fly, jet: rider.flight.on, high: rider.flight.high, over: rider.flight.over, landed: rider.flight.landed, air: rider.air, x: rider.x, y: rider.y, z: rider.z, yaw: rider.yaw, v: rider.v, deck: rider.deck, tiles: city ? [...city.world.tiles.values()].map((t) => `${t.data.key}:${t.data.lod}`) : [], failed: city?.world.failed ?? 0, calls: post.calls, tris: post.tris, ratio: post.ratio, scale: post.scale, ms: post.clock.ms }), settle: () => { step(0, 0); post.settle(shot(0)); }, post, sky, skip: () => { fly = 1; }, city: () => city, jump, drop, ui, camera, sound } });
