// Run from a checkout with npm run city -- new|data|photos|outline|look|check|hand-in. Only look and check need Chrome.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { cpus, loadavg, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { build, createServer, parseSync, preview, Visitor } from 'vite';
import { checkData, data, generated, outputs, sources } from './city-data.mjs';
import { entry } from './book-rules.mjs';
import { outline, photos } from './city-research.mjs';

const [command, arg, ...rest] = process.argv.slice(2), looking = command === 'look';
const usage = `Run npm run city -- followed by one of these.
  new "City name" [slug]                 start a folder
  outline "Name, city"                   find a place on the street map
  outline way/123 [bearing]              measure a building for landmarks.ts
  data <slug>                            pack the open sources in data.json
  photos <slug>                          fetch free photos of every sight
  look <slug> [night|both]               photograph the start and stops
  look <slug> "Sight" [night|both] [--at lat,lon,look[,up]]...   try up to 12 points, or use start for streets
  check <slug>                           check files, types, tests, stops and model costs
  hand-in <slug>                         prepare the pull request, publish nothing`;
const HOME = 'dannomayernotabot/jetpack-city';
// Steamboat Springs has more files: a street and the avenue.
const street = { 'aspen.ts': 32, 'streets.ts': 8, 'fences.ts': 8, 'houses.ts': 96, 'lots.ts': 8, 'masonry.ts': 16, 'lincoln.ts': 8 };
const sizes = { 'data.json': 16, 'city.ts': 8, 'landmarks.ts': 128, 'later.ts': 16, 'book.json': 128, 'NOTES.md': 32 };
const folder = (slug) => `cities/${slug}`, pictures = (slug) => join('city-pictures', slug);
const read = (path) => readFileSync(path, 'utf8');
function need(ok, message) { if (!ok) throw new Error(message); }

function scaffold(name, slug) {
  const dir = folder(slug);
  mkdirSync(dir);
  writeFileSync(`${dir}/city.ts`, `import type { City } from '../../src/city';

export default {
  state: 'soon',
  author: 'TODO', // Public name. Ask for it at the very end.
  start: { name: ${JSON.stringify(name)}, cc: '', lat: NaN, lon: NaN, look: 0 },
  stops: [
    // { name: 'Town Hall', kind: 'Landmark', lat: 0, lon: 0, look: 0, exact: true, up: 8 },
  ],
} satisfies City;
`);
  writeFileSync(`${dir}/NOTES.md`, `# ${name}

## Sources

- TODO Name each source, author, URL, licence and what you used.

## Work list

- [ ] Set the country, start and 10–15 sights in city.ts. Record about eight ordinary streets here.
- [ ] Gather open photos and map records for the start, sights and streets. Save the views before building.
- [ ] Model 5–10 landmarks and historic corners in landmarks.ts. Check footprints, entrances and night lighting.
- [ ] Compare trees, shade and sight lines with the photos.
- [ ] Check heights, materials and shopfronts on 20–40 buildings in book.json. Add verified signs last.
- [ ] Each round, check the start, sights and the same eight streets, then ride new streets. Look separately for defects and differences from the real place.
- [ ] Verify each fault against open data or a photo, fix it and have fresh eyes recheck the same spot.
- [ ] Run at least three rounds. Finish with two in a row on new streets with no obvious faults.
- [ ] Show only blind.jpg to a fresh reviewer. Record the result and meet the checklist in cities/README.md.
- [ ] Commit and run npm run city -- look ${slug} both, then npm run city -- check ${slug}.
- [ ] Run npm run city -- hand-in ${slug}. Show the pictures, credit and account. Wait for approval before publishing.

## What I checked

TODO

## What is missing

TODO
`);
  console.log(`Made ${dir}. Fill in city.ts first. See ${dir}/NOTES.md and cities/README.md.\nThen run npm run city -- photos ${slug}`);
}

/** Where a pattern first appears, for a message. */
function find(text, pattern) {
  const at = text.search(pattern);
  return at < 0 ? '' : `line ${text.slice(0, at).split('\n').length}: “${text.match(pattern)[0]}”`;
}

// Only descend one level, and never through a link.
function cityFiles(dir, dataOnly) {
  const list = (path) => readdirSync(path, { withFileTypes: true }).filter((f) => f.name !== '.DS_Store');
  return list(dir).flatMap((f) => f.name === 'places' && f.isDirectory() && !dataOnly
    ? list(`${dir}/places`).map((p) => ({ name: `places/${p.name}`, file: p.isFile() })) : [{ name: f.name, file: f.isFile() }]);
}

// A quick screen for mistakes, not a substitute for reading the diff.
function inspect(slug, final) {
  const dir = folder(slug);
  if (!existsSync(dir) && (looking || command === 'check')) return 'Built-in city';
  const dataOnly = !existsSync(`${dir}/city.ts`) && existsSync(`${dir}/data.json`);
  need(dataOnly || existsSync(`${dir}/city.ts`), `Missing ${dir}/city.ts. Check the slug or start with new.`);
  if (final && existsSync(`${dir}/data.json`)) need(existsSync(`${dir}/NOTES.md`), `Add source credits to ${dir}/NOTES.md.`);
  const aspen = slug === 'steamboat-springs', limits = aspen ? { ...sizes, ...street } : sizes;
  const files = cityFiles(dir, dataOnly), names = new Set(files.filter((f) => f.file).map((f) => f.name));
  const model = (mod) => /^\.\/places\/[a-z-]+$/.test(mod) && names.has(mod.slice(2) + '.ts');
  for (const f of files) {
    const path = `${dir}/${f.name}`, place = /^places\/[a-z-]+\.ts$/.test(f.name);
    const limit = place ? 128 : Object.hasOwn(limits, f.name) && limits[f.name];
    need(f.file && limit && (!dataOnly || ['data.json', 'NOTES.md'].includes(f.name)), `Leave ${path} out. Use only city.ts, landmarks.ts, later.ts, places/*.ts, book.json, data.json and NOTES.md.`);
    need(statSync(path).size <= limit * 1024, `${path} exceeds ${limit} KiB.`);
    const text = read(path);
    // Plain words such as “street views” are fine. The product with capitals is not.
    const banned = find(text, /google\s*(maps|earth|street\s*view)|maps\.google|google\.\w+\/maps|maps\.app\.goo|\b(api[_-]?key|access[_-]?token|google-analytics|gtag)\b/i) || find(text, /\bStreet ?View\b/);
    need(!banned, `${path} ${banned} looks like a forbidden source, key or tracker. Remove it, or reword the line.`);
    if (f.name === 'data.json') {
      const list = sources(slug);
      if (final || looking) row('Map data', checkData(slug, list));
      continue;
    }
    if (f.name === 'book.json') {
      let book;
      try { book = JSON.parse(text); } catch (e) { need(false, `${path} is not valid JSON. ${e.message}`); }
      need(Array.isArray(book), `${path} should be a list of houses. See cities/README.md.`);
      for (const [i, e] of book.entries())
        entry(e, (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite), (ok, why) => need(ok, `${path} #${i + 1} ${e?.name ?? ''}: ${why}.`));
      continue;
    }
    if (f.name === 'NOTES.md') {
      if (final) need(/^## Sources\s*\n[^#\s]/m.test(text) && !/\bTODO\b/i.test(text), `Complete the Sources section and TODOs in ${path}.`);
      continue;
    }
    const reach = find(text, /https?:|\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|Worker|eval|require)\b/);
    need(!reach, `${path} ${reach} looks like a network call, storage, script or URL. Remove it.`);
    // Check the actual imports, including re-exports and comments between tokens.
    const { program, errors } = parseSync(path, text);
    need(!errors.length, `${path} — ${errors[0]?.message}`);
    const list = f.name === 'landmarks.ts', later = f.name === 'later.ts';
    function check({ source, type, importKind }) {
      if (!source) return;
      const mod = source.value, direct = type === 'ImportDeclaration';
      if (f.name === 'city.ts') need(direct && importKind === 'type', `Only import types in ${path}.`);
      const shared = later ? mod === '../../src/landmarks/kit' || (importKind === 'type' && ['../../src/landmarks', '../../src/landmarks/index'].includes(mod))
        : place ? /^\.\.\/\.\.\/\.\.\/src\/(landmarks(\/(index|kit|famous|seattle))?|scene\/(models|people|poses|wear|animals))$/.test(mod)
        : /^\.\.\/\.\.\/src\/(city|landmarks(\/[a-z]+)?|scene\/models)$/.test(mod);
      const local = aspen && (/^\.\/(houses|lots|fences|masonry|lincoln)$/.test(mod)
        || (f.name === 'streets.ts' && ['./aspen', '../../src/worker/local'].includes(mod))
        || (f.name === 'houses.ts' && ['../../src/world', '../../src/machine', '../../src/shared/ask'].includes(mod))
        || (place && /^\.\.\/(lincoln|\.\.\/\.\.\/src\/(landmarks|world|scene|shared)(\/[a-z]+)?)$/.test(mod)));
      const city = direct && ((list && mod === './later' && names.has('later.ts')) || (later && model(mod)));
      need(mod === 'three' || shared || local || city, `Unexpected import “${mod}” in ${path}. Use three and the landmark kit.`);
    }
    new Visitor({
      ImportDeclaration: check, ExportNamedDeclaration: check, ExportAllDeclaration: check,
      MetaProperty({ meta }) { need(meta.name !== 'import', `Remove import.meta in ${path}.`); },
      TSImportType() { need(false, `Use a static type import in ${path}.`); },
      ImportExpression({ source, options }) {
        const mod = source.value;
        const local = aspen && ((list && ['./houses', './aspen'].includes(mod)) || (f.name === 'houses.ts' && mod === '../../src/landmarks/greeters'));
        need(source.type === 'Literal' && !options && (local || ((list || later) && model(mod))),
          `Unexpected lazy import in ${path}. Use a literal import('./places/name') in later.ts or landmarks.ts.`);
      },
    }).visit(program);
    if (f.name === 'city.ts') need(!/\bimport\s+(?!type\b)|\bexport\s+[^;]*\bfrom\s*['"]/.test(text), `Keep ${path} small. Only import types. Put models in landmarks.ts.`);
  }
  return files.map((f) => `${f.name} ${(statSync(`${dir}/${f.name}`).size / 1024).toFixed(1)} KiB`).join(', ');
}

/** Run in the page. Count the opaque pixels of just the nearby plants, before the riding camera clears them.
 * The far plane clips individual branches. The real materials preserve the gaps in the leaf pictures. */
function foliage() {
  const { rider, city, camera, post, fov, clear } = window.ride, { props, marks, world, life } = city();
  if (rider.out !== 1) throw new Error('Cannot check nearby trees until the chase camera is ready.');
  const { renderer } = post, was = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), old = clear.value;
  const { aspect, far } = camera, plants = new props.group.constructor(), target = new post.full.constructor(192, 300, { count: 2 });
  // Borrow the meshes in place, including the ones that belong to a landmark.
  plants.matrixWorldAutoUpdate = false;
  const plant = (m) => m.userData.plant || (m.defines?.LEAF !== undefined && m.defines.FLAT === undefined);
  function add(m) {
    if (!m.isMesh || m.count === 0) return;
    if (m.userData.needles || (Array.isArray(m.material) ? m.material.some(plant) : plant(m.material))) plants.children.push(m);
  }
  function compose(a, end) {
    camera.aspect = a; camera.fov = fov(a < 1); camera.far = end; camera.updateProjectionMatrix();
    // Portrait moves the camera round to a different shoulder. Cropping the wide picture would miss it.
    rider.chase.update(0, rider, world, life); rider.pose(0); rider.rig.updateMatrixWorld(true);
    if (props.flora.on) props.flora.frame(renderer, camera, 0);
  }
  // Pack all three pictures into one buffer. Read it just once so the CPU waits for the GPU only once.
  const boxes = {};
  function draw(name, x, y, w, h) {
    boxes[name] = [x, y, w, h];
    plants.children.length = 0;
    props.group.traverseVisible(add); marks.group.traverseVisible(add);
    target.scissorTest = true; target.viewport.set(x, y, w, h); target.scissor.copy(target.viewport);
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(plants, camera);
  }
  try {
    clear.value = 0; renderer.setClearAlpha(0);
    compose(16 / 9, 6); draw('desktop', 0, 0, 192, 108);
    compose(390 / 844, 6); draw('phone', 0, 108, 88, 192);
    // Phones with less memory keep the simple crowns. Try them from the same shoulder.
    const { flora } = props;
    function detail(on) {
      flora.there = flora.group.visible = on;
      flora.again(); props.update(props.last, false);
    }
    if (flora.there) {
      try { detail(false); draw('simple', 88, 108, 88, 192); }
      finally { detail(true); }
    }
    const pixels = new Uint8Array(target.width * target.height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, pixels);
    function cover(x, y, w, h) {
      let all = 0, middle = 0;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (pixels[4 * ((j + y) * target.width + i + x) + 3]) {
        all++;
        if (i >= w / 4 && i < w * .75 && j >= h / 4 && j < h * .75) middle++;
      }
      return { all: all / (w * h), middle: middle / (w * h / 4) };
    }
    return Object.fromEntries(Object.entries(boxes).map(([name, box]) => [name, cover(...box)]));
  } finally {
    renderer.setRenderTarget(was); renderer.setClearAlpha(alpha); target.dispose(); clear.value = old;
    compose(aspect, far);
  }
}

// Runs in Chrome. Check both the pin and the landing: dry() and start_at() can silently move you.
function standing({ point, start, at: [px, pz] }) {
  const { rider: r, camera, city } = window.ride, { world: w, marks } = city();
  const errors = [], warnings = [], d = Math.hypot(px - r.x, pz - r.z);
  // The pin can be a pier or an island. Report a move even when the game found a dry way there.
  if (d > (point.exact ? 6 : 150)) {
    const tooFar = start || d > (point.exact ? 170 : 250);
    (tooFar ? errors : warnings).push(`landed ${Math.round(d)} m away, check the pin`);
  }
  if (w.wet(r.x, r.z) && !r.deck) errors.push('rider in water, move inland');
  else if (w.wet(px, pz)) (start ? errors : warnings).push('pin in water, the game moved the rider onto land');
  if (w.tile(r.x, r.z)?.data.lod !== 0 || !w.start_at(r.x, r.z)) errors.push('no nearby street');
  // Finish the same roof grid a flyer uses. The rough skyline alone spills onto sidewalks.
  const tile = w.tile(r.x, r.z);
  for (let i = 0; i < 50 && tile?.roofs && (!tile.tops || tile.topped); i++) w.soar(r.x, r.z);
  const wall = (x, z) => w.reach(x, z, x + 0.01, z, 0.35) < 1;
  if ((point.exact && wall(px, pz)) || wall(r.x, r.z)) errors.push('touching a wall or parked car');
  if (!r.deck && w.top(r.x, r.z) > r.y + 2.5) {
    // The flight grid also sees elevated tracks. Check the roofs and piers separately.
    const above = marks.all.filter(m => m.tops?.get(r.x, r.z) > r.y + 2.5);
    const open = tile?.tops && !tile.topped && tile.tops.get(r.x, r.z) <= r.y + 2.5 && !w.indoors(r.x, r.z);
    if (open && above.length && above.every(m => m.mark.rail)) warnings.push('under elevated tracks, check the view');
    else errors.push('under a roof or inside a building');
  }
  const forward = camera.getWorldDirection(camera.position.clone());
  // A wall may fill the whole picture even when there is room for the bike.
  const ahead = Math.atan2(forward.x, -forward.z);
  if ([-0.4, 0, 0.4].every((a) => w.between(r.x, r.z, r.x + 15 * Math.sin(ahead + a), r.z - 15 * Math.cos(ahead + a), 0)))
    warnings.push('a nearby wall fills the view, try moving back or turning');
  const near = marks.all.map((m) => ({ name: m.mark.name, x: m.x - r.x, z: m.z - r.z })).map((m) => ({ ...m, far: Math.hypot(m.x, m.z) }));
  // Let the exposure get used to the view before two pictures of it are compared.
  window.ride.settle();
  const target = near.find((m) => m.name === point.name), seen = target && landmark();
  if (seen) {
    const to = Math.round(Math.atan2(target.x, -target.z) * 180 / Math.PI + 360) % 360;
    if (seen.fills < 0.01) warnings.push(`the landmark is too small or outside the picture. It stands ${Math.round(target.far)} m away at look: ${to}`);
    else if (seen.clear < 0.6) warnings.push('something stands in front of the landmark, try --at with another point');
    if (seen.cut > 0.05) warnings.push('the landmark is cut off at the top, raise up or move back');
  } else {
    const ray = (n) => [r.x + forward.x * n, r.z + forward.z * n];
    if (![20, 50, 100, 200, 350].some((n) => w.top(...ray(n)) > r.y + 3) && !w.between(r.x, r.z, ...ray(350), 0))
      warnings.push('possibly empty view, check the horizon and bearing');
    const other = point.kind && !point.everyday && near.filter((m) => m.far < 150 && (m.x * forward.x + m.z * forward.z) / m.far > 0.85).sort((a, b) => a.far - b.far)[0];
    if (other) warnings.push(`the model “${other.name}” stands in this view. If it is this sight, give both the same name so that the camera and the checks can use it`);
  }
  if (w.reach(r.x, r.z, r.x + Math.sin(r.yaw) * 3, r.z - Math.cos(r.yaw) * 3, 0.4) < 1) warnings.push('blocked in the first three metres');
  if (tile?.data.missing) warnings.push('part of the map did not arrive, so trees, houses or slopes may be wrong here. Take this view again');
  // Street furniture can only be placed once the map has supplied its posts.
  // Record the instances together at each stop, as near and far versions trade places.
  const instances = [];
  for (const { mark, o } of marks.all) if (mark.visit && o) {
    let triangles = 0;
    o.traverse(m => {
      if (m.isInstancedMesh) triangles += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 * m.count;
    });
    if (triangles) instances.push([mark.name, triangles]);
  }
  const spellings = [];
  for (const t of w.tiles.values()) for (const l of t.data.locals) {
    if (l.shop) continue;
    const name = marks.spelling(l, true);
    if (name !== l.name) spellings.push(`Map “${l.name}” and landmark “${name}” differ on the same building. Showing “${marks.spelling(l)}”.`);
  }
  return { errors, warnings, spellings, seen, instances, loaded: near.map((m) => m.name) };

  // A still picture with some things taken out of it. What changes is what they covered.
  function still(without) {
    // Late models switch themselves back on every frame. Skip one in the draw
    // order, keeping its parent and its place among the other models.
    const siblings = without?.parent?.children, at = siblings?.indexOf(without) ?? -1;
    const view = document.getElementById('view'), g = canvas(180);
    if (at >= 0) siblings.splice(at, 1);
    try {
      window.ride.settle();
      g.drawImage(view, 0, 0, 320, 180);
    } finally { if (at >= 0) siblings.splice(at, 0, without); }
    return g.getImageData(0, 0, 320, 180).data;
  }
  function canvas(high) { return Object.assign(document.createElement('canvas'), { width: 320, height: high }).getContext('2d', { willReadFrequently: true }); }
  function changed(a, b, i, gain = 1) { return Math.abs(a[i] - b[i] * gain) + Math.abs(a[i + 1] - b[i + 1] * gain) + Math.abs(a[i + 2] - b[i + 2] * gain) > 30; }
  /** How much of the picture a landmark fills, how much of it is in clear view, and how much sticks out at the top. */
  function landmark() {
    const { o } = marks.all.find((m) => m.mark.name === point.name);
    if (!o?.visible) { warnings.push('the landmark is not ready for a clear view check'); return; }
    let a, b;
    r.show(false);
    try { a = still(); b = still(o); } finally { r.show(true); }
    // Its whole outline, as if nothing else were there. Two more pictures fit above this one, for what is cut off.
    const g = canvas(540), Point = camera.position.constructor, Matrix = camera.matrixWorld.constructor, p = [new Point(), new Point(), new Point()], at = new Matrix(), one = new Matrix();
    o.updateMatrixWorld(true);
    o.traverseVisible((m) => {
      if (!m.isMesh) return;
      const { index, attributes: { position } } = m.geometry, n = index?.count ?? position.count;
      for (let c = 0; c < (m.isInstancedMesh ? m.count : 1); c++) {
        at.multiplyMatrices(camera.matrixWorldInverse, m.matrixWorld);
        if (m.isInstancedMesh) { m.getMatrixAt(c, one); at.multiply(one); }
        g.beginPath();
        for (let i = 0; i < n; i += 3) {
          p.forEach((q, k) => q.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(at));
          if (p.some((q) => q.z > -0.2)) continue;
          // All turned the same way, or two that overlap would cancel out.
          const [u, v, t] = p.map((q) => { q.applyMatrix4(camera.projectionMatrix); return [160 + q.x * 160, 450 - q.y * 90]; }), left = (v[0] - u[0]) * (t[1] - u[1]) - (v[1] - u[1]) * (t[0] - u[0]) < 0;
          g.moveTo(...u); g.lineTo(...(left ? t : v)); g.lineTo(...(left ? v : t)); g.closePath();
        }
        g.fill();
      }
    });
    const all = g.getImageData(0, 0, 320, 540).data;
    // Without a bright wall the exposure rises. Undo that by what happened beside the landmark.
    const beside = [0, 0];
    for (let i = 0; i < a.length; i++) if (i % 4 < 3 && all[320 * 360 * 4 + (i | 3)] < 128) { beside[0] += a[i]; beside[1] += b[i]; }
    const gain = beside[1] ? beside[0] / beside[1] : 1;
    let whole = 0, clear = 0, above = 0;
    for (let i = 0; i < 320 * 540; i++) {
      if (all[i * 4 + 3] < 128) continue;
      if (i < 320 * 360) { above++; continue; }
      whole++;
      if (changed(a, b, (i - 320 * 360) * 4, gain)) clear++;
    }
    return { fills: whole / (320 * 180), clear: whole && clear / whole, cut: above / (above + whole || 1) };
  }
}

// Also runs in Chrome. Inspect the actual lazy chunk, including models too distant to see at the start.
async function measure(url) {
  // The ride is over. Stop streaming tiles and animating the models we're about to rebuild.
  window.dispatchEvent(new Event('city:leave'));
  const marks = (await import(url)).default;
  if (!Array.isArray(marks) || !marks.length) throw new Error('Export a default array of landmarks, or remove the empty landmarks.ts.');
  const results = [];
  for (const mark of marks) {
    // The model itself, also when the ride fetches it only on approach.
    const m = mark.late ? await mark.late.load() : mark;
    if (!m?.name || !Number.isFinite(m.lat) || !Number.isFinite(m.lon) || typeof m.build !== 'function')
      throw new Error('Each landmark needs a name, lat, lon and build function.');
    if ((m.clear !== undefined && !(m.clear >= 0 && Number.isFinite(m.clear))) ||
        (m.look !== undefined && !(m.look >= 0 && m.look < 360)) ||
        // Two points are a fence.
        m.body?.some((ring) => ring.length < 2 || ring.some((p) => p.length !== 2 || !p.every(Number.isFinite))))
      throw new Error(`Check the clearing, bearing and footprint of ${m.name}.`);
    const times = [];
    let draws = 0, triangles = 0, points = 0, instanced = 0;
    for (let i = 0; i < 5; i++) {
      await new Promise(requestAnimationFrame);
      const key = `build:${results.length}:${i}`, start = performance.mark(key), o = m.build();
      // Jumps, tree lines and paths take shape only once there is ground to fit them to.
      m.fit?.(o, () => 0);
      times.push({ key, elapsed: performance.mark(key + ':end').startTime - start.startTime });
      m.move?.(o, 1, 1);
      o.updateMatrixWorld(true);
      o.traverse((mesh) => {
        if (!mesh.isMesh && !mesh.isPoints) return;
        const g = mesh.geometry, p = g.attributes.position;
        if (!i) {
          if (!mesh.matrixWorld.elements.every(Number.isFinite) || !p.array.every(Number.isFinite)) throw new Error(`${m.name} has invalid geometry.`);
          draws += Array.isArray(mesh.material) ? g.groups.length : 1;
          if (mesh.isInstancedMesh) instanced += (g.index?.count ?? p.count) / 3 * mesh.count;
          else if (mesh.isMesh) triangles += (g.index?.count ?? p.count) / 3;
          else points += p.count;
        }
        g.dispose();
        if (mesh.userData.ownMap) mesh.material.map.dispose();
        if (mesh.isInstancedMesh) mesh.dispose();
        for (const mat of [mesh.material].flat()) mat.dispose();
      });
    }
    results.push({ name: m.name, triangles, instanced, points, draws, times, late: !!m.spots?.length && !!m.visit, near: mark.late?.near });
  }
  return results;
}

/** Chrome's thread clock (microseconds) stops when another job gets the CPU.
 * Keep elapsed time on platforms without thread timestamps. */
async function costs(browser, page, url) {
  await browser.startTracing(page, { categories: ['-*', 'blink.user_timing'] });
  let results, trace;
  try { results = await page.evaluate(measure, url); }
  finally { trace = await browser.stopTracing(); }
  const ticks = new Map();
  for (const e of JSON.parse(trace).traceEvents) if (e.name.startsWith('build:')) ticks.set(e.name, e.tts);
  for (const m of results) {
    const times = m.times.map(({ key, elapsed }) => {
      const us = ticks.get(key + ':end') - ticks.get(key);
      return us > 0 ? us / 1000 : elapsed;
    });
    m.ms = times.sort((a, b) => a - b)[Math.floor(times.length / 2)];
  }
  return results;
}

async function photograph(page, path) {
  const frame = async (name) => {
    await page.screenshot({ path: `${path}-${name}.jpg`, type: 'jpeg', quality: 90, timeout: 120000 });
    return `${path}-${name}.jpg`;
  };
  const bike = await frame('bike');
  await page.evaluate(() => {
    const r = window.ride.rider;
    r.show(false);
    r.pose = function () {
      const yaw = this.yaw + this.look.yaw;
      this.rig.position.set(this.x - 30 * Math.sin(yaw), this.y + 130, this.z + 30 * Math.cos(yaw));
      this.rig.rotation.set(0, -yaw, 0);
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(-1.08, 0, 0);
    };
  });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const above = await frame('above');
  await page.evaluate(() => { const r = window.ride.rider; delete r.pose; r.show(true); });
  return [bike, above];
}

// Use Chrome's own image decoder and canvas. No shell commands or image utilities.
async function sheet(browser, path, rows, { wide = 480, columns = 1, note = '' } = {}) {
  const page = await browser.newPage();
  const jpg = await page.evaluate(async ({ rows, wide, columns, note }) => {
    const high = wide * 9 / 16, across = Math.max(...rows.map((r) => r.images.length));
    const canvas = Object.assign(document.createElement('canvas'), { width: across * columns * wide, height: Math.ceil(rows.length / columns) * (high + 40) }), g = canvas.getContext('2d');
    g.fillStyle = '#142029'; g.fillRect(0, 0, canvas.width, canvas.height);
    g.font = 'bold 20px system-ui';
    for (const [i, row] of rows.entries()) {
      const x = (i % columns) * across * wide, y = Math.floor(i / columns) * (high + 40);
      g.fillStyle = row.problem ? '#ffbd74' : 'white';
      g.fillText(row.title, x + 12, y + 28, across * wide - (note ? 340 : 24));
      g.fillStyle = '#afc2ce'; g.fillText(note, x + across * wide - 310, y + 28, 300);
      for (const [j, src] of row.images.entries()) {
        const img = new Image(); img.src = 'data:image/jpeg;base64,' + src;
        await img.decode();
        const k = Math.min(wide / img.width, high / img.height), w = img.width * k, h = img.height * k;
        g.drawImage(img, x + j * wide + (wide - w) / 2, y + 40 + (high - h) / 2, w, h);
      }
    }
    return canvas.toDataURL('image/jpeg', 0.91).split(',')[1];
  }, { rows: rows.map((r) => ({ ...r, images: r.images.map((path) => readFileSync(path, 'base64')) })), wide, columns, note });
  await page.close();
  writeFileSync(path, Buffer.from(jpg, 'base64'));
  return path;
}

const table = [];
function row(what, result, ok = true) {
  table.push(`| ${what} | ${ok ? 'Pass' : 'FAIL'} · ${result} |`);
  if (looking) console.log(`${what} — ${result}`);
  if (!ok) process.exitCode = 1;
}

/** What to photograph: look <slug> ["Sight"] [night|both] [--at lat,lon,look[,up]]... */
function wanted(city) {
  const lights = rest.includes('both') ? ['day', 'night'] : rest.includes('night') ? ['night'] : ['day'], tries = [], names = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--at') tries.push(rest[++i]?.split(',').map(Number) ?? []); else if (!['day', 'night', 'both'].includes(rest[i])) names.push(rest[i]);
  }
  const all = [city.start, ...city.stops].map((point, i) => ({ point, title: `${i || 'Start'} · ${point.name}` }));
  if (!names.length && !tries.length) return { all, lights, whole: true };
  const name = names.join(' ').toLowerCase(), one = name === 'start' ? all[0] : all.find((w, i) => i && w.point.name.toLowerCase() === name);
  need(one, `Name one sight, or start. There is no “${names.join(' ')}” among ${city.stops.map((s) => s.name).join(', ')}.`);
  need(tries.length <= 12 && tries.every((t) => (t.length === 3 || t.length === 4) && t.every(Number.isFinite)), 'Write up to 12 points as --at lat,lon,look or --at lat,lon,look,up.');
  // Keep the real name. The camera turns towards the model that has it.
  const at = tries.map(([lat, lon, look, up], i) => {
    const tilt = up === undefined || one === all[0] ? {} : { up };
    return { point: { ...one.point, lat, lon, look, exact: true, ...tilt }, title: `${'ABCDEFGHIJKL'[i]} · lat: ${lat}, lon: ${lon}, look: ${look}, exact: true${tilt.up === undefined ? '' : `, up: ${up}`}` };
  });
  return { all: at.length ? at : [one], lights, whole: false };
}

/** Which city files these pictures or this check belong to. The author can still be filled in later. */
const stamp = (slug) => {
  const sum = createHash('sha1');
  for (const name of Object.keys({ ...sizes, ...street })) if (existsSync(`${folder(slug)}/${name}`) && name !== 'NOTES.md') sum.update(name + read(`${folder(slug)}/${name}`).replace(/^\s*author:.*$/m, ''));
  for (const name of cityFiles(folder(slug)).filter((f) => f.file && f.name.startsWith('places/')).map((f) => f.name).sort())
    sum.update(name).update(readFileSync(`${folder(slug)}/${name}`));
  if (existsSync(`${folder(slug)}/data.json`)) for (const name of outputs(slug)) sum.update(name).update(readFileSync(`public/${slug}/${name}`));
  return sum.digest('hex');
};
const rounds = (slug) => existsSync(pictures(slug)) ? readdirSync(pictures(slug)).filter((f) => /^round-\d+$/.test(f)).sort() : [];

async function ride(browser, base, slug, city, chunk, { writeHash, toLocal, slugOf }) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, reducedMotion: 'reduce' });
  const { all, lights, whole } = looking ? wanted(city) : { all: [city.start, ...city.stops].map((point, i) => ({ point, title: `${i || 'Start'} · ${point.name}` })), lights: ['day'], whole: true };
  const dir = join(pictures(slug), whole ? `round-${String(Number(rounds(slug).at(-1)?.slice(6) ?? 0) + 1).padStart(2, '0')}` : 'try');
  // A view that is meant to be the way it is can be closed with a line in the notes.
  const notes = existsSync(`${folder(slug)}/NOTES.md`) ? read(`${folder(slug)}/NOTES.md`).split(/^## Reviewed views\s*$/m)[1]?.split(/^## /m)[0] ?? '' : '';
  const agreed = new Set([...notes.matchAll(/^- ([^:\n]+): *\S/gm)].map(([, name]) => name.trim()));
  const photo = (point) => { const d = join(pictures(slug), 'photos'), f = existsSync(d) && readdirSync(d).filter((f) => f.startsWith(slugOf(point.name) + '-') && /-\d+\.jpg$/.test(f)).sort()[0]; return f ? [join(d, f)] : []; };
  const rows = Object.fromEntries(lights.map((l) => [l, []])), loaded = new Set(), instances = new Map(), issues = [];
  const spellings = new Set();
  let failed = 0, warnings = 0, reviewed = 0;
  page.on('pageerror', (e) => issues.push(e.message));
  if (looking) {
    if (!whole) rmSync(dir, { recursive: true, force: true });
    for (const l of lights) mkdirSync(join(dir, l), { recursive: true });
  }
  await page.goto(base + writeHash(whole ? city.start : { ...city.start, ...all[0].point }), { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#hud,#bar,#labels,#tip { display:none!important }' });
  // One stop that breaks must not cost the pictures of all the others.
  let broken;
  try {
    for (const [i, { point, title }] of all.entries()) {
      const start = !point.kind;
      console.log(title);
      if (i || point.kind) {
        if (!i) await page.waitForFunction(() => document.body.classList.contains('stuck') || window.ride?.info().mode !== 'loading', null, { timeout: 55000 });
        // A nearby jump starts a flight immediately. A distant one changes the hash and loads a new world.
        const moved = await page.evaluate(({ point, hash }) => {
          const before = location.hash;
          if (hash) location.hash = hash; else window.ride.jump(point);
          return before !== location.hash || window.ride.info().mode !== 'riding';
        }, { point, hash: start && writeHash(point) });
        if (!moved) { console.error('  Cannot stand here. Check for water or a missing street.'); failed++; continue; }
      }
      await page.waitForFunction(() => {
        if (document.body.classList.contains('stuck')) return true;
        const mode = window.ride?.info().mode;
        if (mode === 'flying') window.ride.skip();
        return mode === 'riding';
      }, null, { timeout: 55000 });
      if (await page.locator('body.stuck').count()) {
        const status = await page.locator('#status').innerText();
        const wet = await page.evaluate(() => window.ride.city()?.world.wet(0, 0));
        const why = wet ? 'This point is in water. Move it inland.' : status;
        if (!i || !wet) throw new Error(`${point.name} — ${why}`);
        console.error('  ' + why); failed++; continue;
      }
      if (!i && whole) {
        const ms = await page.evaluate(() => performance.getEntriesByName('city: ready')[0].startTime);
        const busy = ms >= 5000 && loadavg()[0] > cpus().length ? '. This computer was busy, so measure again when it is idle' : '';
        row('Cold start (<5 s)', `${(ms / 1000).toFixed(2)} s${busy}`, looking || ms < 5000);
      }
      // The game goes on without what the map servers send too late, and only repairs squares nobody can see. Here it may repair them all.
      await page.waitForFunction(() => {
        const { world } = window.ride.city(), poor = [...world.tiles.values()].filter((t) => t.data.lod === 0 && t.data.missing);
        world.outOfSight = () => true;
        for (const t of poor) t.retry = 0;
        return !poor.length;
      }, null, { timeout: 30000, polling: 500 }).catch(() => {});
      // Nobody walks through the picture, and moving cars get five seconds to pass.
      await page.evaluate((again) => { window.ride.city().life.walkers.group.visible = false; if (again) window.ride.setLight(0); }, i > 0 && lights.includes('night'));
      await page.waitForTimeout(1000);
      await page.waitForFunction(() => !window.ride.sky.measuring);
      // Late models spend their first twenty frames out of sight while shaders compile.
      await page.waitForFunction((name) => {
        const m = window.ride.city().marks.find(name);
        return !m?.mark.late || m.o?.visible;
      }, point.name, { timeout: 5000 }).catch(() => {});
      await page.waitForFunction(() => {
        const { rider: r, city } = window.ride, a = r.yaw + r.look.yaw;
        return ![0, 4, 8, 12].some((n) => city().life.cars.push({ x: r.x + n * Math.sin(a), z: r.z - n * Math.cos(a) }, 5, r.y) > 0);
      }, null, { timeout: 5000 }).catch(() => {});
      // The detailed crowns come once, after the first ride starts. Even if they fail to load, check the simple trees.
      if (!i) await page.waitForFunction(() => window.ride.rider.out === 1 && window.ride.city().props.flora.there, null, { timeout: 5000 }).catch(() => {});
      const origin = await page.evaluate(() => window.ride.city().world.origin);
      const at = toLocal(origin, point.lat, point.lon);
      const trees = await page.evaluate(foliage);
      const result = await page.evaluate(standing, { point, at, start });
      for (const warning of result.spellings) if (!spellings.has(warning)) {
        spellings.add(warning);
        console.warn('  Check spelling — ' + warning);
      }
      for (const [view, { all, middle }] of Object.entries(trees)) {
        const cover = `${view === 'simple' ? 'phone with simple trees' : view} — nearby trees cover ${Math.round(all * 100)}% of the picture, ${Math.round(middle * 100)}% of the middle`;
        // At the Quad trees frame 30% of the view. A trunk in the middle can hide a sight with fewer leaves.
        if (all > 0.35 || middle > 0.5) result.errors.push(cover + '. Move the pin a few metres or turn.');
        else console.log('  ' + cover);
      }
      for (const name of result.loaded) loaded.add(name);
      for (const [name, n] of result.instances) instances.set(name, Math.max(n, instances.get(name) ?? 0));
      const { seen } = result, ok = agreed.has(point.name) && result.warnings.length > 0;
      if (seen) console.log(`  The landmark fills ${Math.round(seen.fills * 100)}% of the picture, ${Math.round(seen.clear * 100)}% of it in clear view.`);
      for (const error of result.errors) console.error(`  Fix ${point.name} — ${error}`);
      for (const warning of result.warnings) console.warn(`  ${ok ? 'Reviewed' : 'Look at'} ${point.name} — ${warning}`);
      if (result.errors.length) failed++;
      if (ok) reviewed++; else if (result.warnings.length) warnings++;
      if (looking) for (const light of lights) {
        if (lights.length > 1 || light === 'night') {
          await page.evaluate((n) => window.ride.setLight(n), light === 'night' ? 1 : 0);
          await page.waitForTimeout(1500);
          await page.waitForFunction(() => !window.ride.sky.measuring);
        }
        const images = await photograph(page, join(dir, light, String(whole ? i : i + 1).padStart(2, '0')));
        rows[light].push({ everyday: point.everyday, title: title + (seen ? ` · ${Math.round(seen.clear * 100)}% clear` : ''), problem: result.errors.length + (ok ? 0 : result.warnings.length), images: [...images, ...photo(point)] });
      }
    }
  } catch (e) { if (!looking || !Object.values(rows)[0].length) throw e; broken = e; }
  if (whole) row('Start and sights', `${all.length - failed}/${all.length} reached, ${warnings} view${warnings === 1 ? '' : 's'} to review${reviewed ? `, ${reviewed} reviewed in NOTES.md` : ''}`, !failed);
  if (looking) {
    const open = [];
    for (const light of lights) for (let i = 0; i < rows[light].length; i += 5) {
      const some = rows[light].slice(i, i + 5), page = `${i / 5 + 1}.jpg`, own = some.map((r) => ({ ...r, images: r.images.slice(0, 2) }));
      open.push(await sheet(browser, join(dir, light, `sheet-${page}`), some, { note: `Bike / From above${some.some((r) => r.images.length > 2) ? ' / Photo' : ''}` }));
      // The photos belong to other people. The pages for the pull request do without them.
      if (whole) await sheet(browser, join(dir, light, `share-${page}`), own, { note: 'Bike / From above' });
    }
    if (whole && rows.day?.length) {
      // Without names and in another order, for somebody who does not know what to see.
      const mixed = rows.day.filter((r) => !r.everyday).map((r) => [createHash('sha1').update(r.title).digest('hex'), r]).sort(([a], [b]) => a < b ? -1 : 1).map(([, r], i) => ({ title: String(i + 1), images: [r.images[0]], name: r.title }));
      await sheet(browser, join(dir, 'blind.jpg'), mixed, { columns: 3 });
      writeFileSync(join(dir, 'blind-answers.txt'), mixed.map((r) => `${r.title}. ${r.name}\n`).join(''));
    }
    if (whole && !broken && existsSync(folder(slug))) writeFileSync(join(dir, 'stamp.txt'), stamp(slug));
    console.log(`Open every page, especially amber rows. Compare with real photos and open data. ${whole ? 'Check your eight ordinary streets and ride new ones too.' : 'Save these views before the next try replaces them.'}\n${open.map((p) => `  ${p}`).join('\n')}`);
  }
  if (broken) throw new Error(`Stopped early. The pages show what was done until then.\n${broken.message.split('\n')[0]}`);
  if (issues.length) throw new Error(issues[0]);
  if (chunk && !looking) {
    const results = await costs(browser, page, '/' + chunk.fileName);
    let draws = 0, triangles = 0, particles = 0, slowest = 0, bad = false, more = 0;
    for (const m of results) {
      m.triangles += Math.max(m.instanced, instances.get(m.name) ?? 0);
      slowest = Math.max(slowest, m.ms);
      if (m.near) more += m.triangles; else { draws += m.draws; triangles += m.triangles; particles += m.points; }
      const problem = !loaded.has(m.name) ? 'never loaded near a stop' : !m.late && (!m.draws || !(m.triangles + m.points)) ? 'empty model'
        : m.draws > 24 || m.triangles + m.points > 60000 || m.ms > 16 ? 'over budget' : '';
      console.log(`${m.name} — ${m.triangles} triangles${m.points ? ', '+m.points+' points' : ''}, ${m.draws} draw${m.draws === 1 ? '' : 's'}, ${m.ms.toFixed(1)} ms ${problem || (m.late ? 'a street that comes on approach, its houses are not counted here' : m.near ? `comes within ${m.near} m` : '')}`);
      if (problem) bad = true;
    }
    row('Landmarks', `${results.length} model${results.length === 1 ? '' : 's'}, ${triangles} triangles${particles ? ', '+particles+' points' : ''}, ${draws} draws, ${more ? `${more} more triangles that come on approach, ` : ''}slowest build ${slowest.toFixed(1)} ms`, !bad && triangles + particles <= 300000 && draws <= 100);
  } else if (!chunk) row('Landmarks', 'No custom models');
}

async function visit(slug, city, tools) {
  const outDir = mkdtempSync(join(tmpdir(), 'ride-city-'));
  let browser, server;
  try {
    const config = { build: { outDir }, logLevel: 'error' };
    const { output } = await build(config);
    const chunk = output.find((c) => c.type === 'chunk' && c.facadeModuleId?.endsWith(`/${folder(slug)}/landmarks.ts`));
    if (existsSync(`${folder(slug)}/landmarks.ts`)) need(chunk?.isDynamicEntry, 'Landmarks must load separately. Remove eager imports.');
    if (!looking && existsSync(folder(slug))) need(read(join(outDir, 'licenses.txt')).includes(`\n${slug.toUpperCase()}\n`), 'The credits are missing from licenses.txt. Keep them under ## Sources in NOTES.md.');
    server = await preview({ ...config, preview: { host: '127.0.0.1', port: 0 } });
    try {
      browser = await chromium.launch({ channel: 'chrome', executablePath: process.env.CHROME_PATH, args: [
        '--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
      ] });
    } catch (e) {
      throw new Error(`Could not start Chrome. Install Google Chrome or set CHROME_PATH to its executable.\n${e.message.split('\n')[0]}`);
    }
    await ride(browser, server.resolvedUrls.local[0], slug, city, chunk, tools);
  } finally {
    await browser?.close();
    await server?.close();
    rmSync(outDir, { recursive: true, force: true });
  }
}

const run = (bin, args, input) => execFileSync(bin, args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
/** Writes the pull request and prints what to ask and what to run. Publishes nothing. */
function handIn(slug, city) {
  const dir = folder(slug), name = city.start.name, checked = join(pictures(slug), 'check.md'), body = join(pictures(slug), 'pull-request.md');
  const current = stamp(slug);
  need(existsSync(checked) && read(checked).startsWith(current), `Run npm run city -- check ${slug} first. The files have changed since the last one.`);
  const result = read(checked).split('\n').slice(1).join('\n').trim(), bad = result.split('\n').filter((l) => l.includes('FAIL'));
  need(bad.every((l) => l.startsWith('| Tests')), `Fix what check found first.\n${bad.join('\n')}`);
  const round = rounds(slug).findLast((r) => ['day', 'night', 'stamp.txt'].every((f) => existsSync(join(pictures(slug), r, f))) && read(join(pictures(slug), r, 'stamp.txt')) === current);
  need(round, `Run npm run city -- look ${slug} both, so that the pictures show the city as it is now.`);
  const out = `public/${slug}/`, packed = existsSync(`${dir}/data.json`), scope = packed ? `${dir} and its generated files in ${out}` : dir;
  need(!run('git', ['status', '--porcelain', '--', dir, ...(packed ? [out] : [])]), `Commit your changes in ${scope} first.`);
  // Include deleted squares when the area shrinks. A move from another city must still show both paths.
  const branch = run('git', ['branch', '--show-current']), paths = run('git', ['diff', '--no-renames', '--name-only', 'origin/main...HEAD']);
  const strange = paths.split('\n').filter(f => f && !f.startsWith(dir + '/') && !(packed && f.startsWith(out) && generated(f.slice(out.length))));
  need(branch && branch !== 'main', `Work on a branch of your own: git switch -c city/${slug}`);
  need(!strange.length, `Only ${scope} may change. Take these out: ${strange.join(', ')}`);
  let login = '';
  try { login = run('gh', ['api', 'user', '--jq', '.login']); } catch { /* not signed in, or no gh */ }

  // The pictures go into a commit of their own, beside the branch and not in it. Nothing in the working copy changes.
  const sheets = ['day', 'night'].flatMap((l) => readdirSync(join(pictures(slug), round, l)).filter((f) => f.startsWith('share-')).sort().map((f) => ({ path: join(pictures(slug), round, l, f), as: f.replace('share', l) })));
  const tree = run('git', ['mktree'], sheets.map((s) => `100644 blob ${run('git', ['hash-object', '-w', s.path])}\t${s.as}\n`).join(''));
  const shots = run('git', ['commit-tree', tree, '-m', `Pictures of ${name}`]);
  const { lat, lon, look, cc } = city.start, old = existsSync(body) ? read(body) : '';
  const part = (title, text) => { const [before, after] = form.split(`## ${title}\n`), next = after.indexOf('\n## '); form = `${before}## ${title}\n\n${text.trim()}\n${next < 0 ? '' : after.slice(next)}`; };
  let form = read('.github/pull_request_template.md').replace(/^<!--.*-->\n/, '');
  part('The first view', `${name} (${cc}). The ride starts at ${lat}, ${lon} and looks towards ${look}°.`);
  part('City check', result + (bad.length ? '\n\nA test outside this folder fails. I left it alone.' : ''));
  part('Pictures', sheets.map((s) => `![${s.as}](https://raw.githubusercontent.com/${login || 'LOGIN'}/jetpack-city/${shots}/${s.as})`).join('\n'));
  part('What is still missing', read(`${dir}/NOTES.md`).split(/^## What is missing\s*$/m)[1]?.split(/^## /m)[0] || 'Nothing that I know of.');
  // Keep the boxes that were ticked in an earlier version.
  form = form.replace(/^- \[ \] (.*)$/gm, (line, text) => old.includes(`- [x] ${text}`) ? `- [x] ${text}` : line);
  writeFileSync(body, form);

  const author = city.author !== 'TODO', own = login && HOME.startsWith(login + '/'), to = own ? 'origin' : 'fork';
  console.log(`Wrote ${resolve(body)}. Read it, tick what is true and correct the rest.

Nothing has been published. Ask your person this, in plain words and in one message:
${[
    !login && 'Sign in to GitHub with gh auth login. A free account is made at https://github.com/signup.',
    !author && `Which public name should be credited for the city?${login ? ` “${login}” would do.` : ' The GitHub name would do.'}`,
    `Your ride through ${name} is ready. I would publish ${scope}, the credits, the text and these pictures from the account ${login || 'you sign in with'} to github.com/${HOME}. Everybody can see them there. Is that OK?`,
  ].filter(Boolean).map((q, i) => `  ${i + 1}. ${q}`).join('\n')}
${[body, ...sheets.map((s) => s.path)].map((p) => `     ${resolve(p)}`).join('\n')}
`);
  if (!login || !author) return console.log(`Then ${author ? '' : 'put the name into city.ts, commit, and '}run hand-in again. It prints the last commands.`);
  console.log(`After a clear yes, run these one by one:
${[
    !own && `gh repo fork ${HOME} --clone=false --remote=false`,
    !own && `git remote add fork https://github.com/${login}/jetpack-city.git`,
    `git push -u ${to} ${branch}`,
    `git push -f ${to} ${shots}:refs/heads/pictures-${slug}`,
    `gh pr create --repo ${HOME} --base main --head ${own ? '' : login + ':'}${branch} --title ${JSON.stringify(`Ride through ${name}`)} --body-file ${body}`,
  ].filter(Boolean).map((c) => `  ${c}`).join('\n')}`);
}

async function main() {
  const commands = ['data', 'new', 'outline', 'photos', 'look', 'check', 'hand-in'];
  need(command === 'lint' || (commands.includes(command) && arg?.trim() && (['new', 'outline', 'look'].includes(command) || !rest.length)), usage);
  // Let Vite discover the very same folders as the menu, without starting a dev server.
  const vite = await createServer({ configFile: false, logLevel: 'silent', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  let slug, city, tools;
  try {
    const { slugOf } = await vite.ssrLoadModule('/src/city.ts'), geo = await vite.ssrLoadModule('/src/shared/geo.ts');
    if (command === 'outline') {
      const look = rest.length ? Number(rest[0]) : undefined;
      need(look === undefined || (look >= 0 && look < 360), 'The bearing runs from 0 to just under 360 degrees.');
      return await outline(arg, look, geo);
    }
    slug = command === 'new' ? rest[0] ?? slugOf(arg) : arg;
    if (command !== 'lint') need(slug && slug === slugOf(slug) && !/^(con|prn|aux|nul|com\d|lpt\d)$/.test(slug), 'Use a slug like sao-paulo. For a name in another script add a Latin slug after the name.');
    if (command === 'new') need(!existsSync(folder(slug)), `${folder(slug)} already exists. Keep working there or choose another slug.`);
    const slugs = command === 'lint' ? readdirSync('cities', { withFileTypes: true }).filter((f) => f.isDirectory()).map((f) => f.name) : command === 'new' ? [] : [slug], final = ['lint', 'check', 'hand-in'].includes(command);
    for (const id of slugs) row('Files and source scan', inspect(id, final));
    if (command === 'data') {
      if (!existsSync(`${folder(slug)}/data.json`)) return console.log('No sources configured. See Optional city data in cities/README.md.');
      return await data(slug, vite);
    }
    const places = await vite.ssrLoadModule('/src/places.ts');
    if (command === 'new') {
      need(!places.CITIES.some((p) => slugOf(p.name) === slug), `The slug “${slug}” belongs to a city that is built in without a folder. Choose one yourself, for example: npm run city -- new "${arg.trim()}" ${slug}-city`);
      return scaffold(arg.trim(), slug);
    }
    for (const id of slugs) {
      // A built-in city already has a start and its own list of stops. Ride that list as it stands.
      if (!existsSync(`${folder(id)}/city.ts`)) {
        const start = places.CITIES.find(p => slugOf(p.name) === id);
        need(start, `No built-in city named ${id}. Add ${folder(id)}/city.ts.`);
        city = { start, stops: places.stopsOf(start) };
        continue;
      }
      city = places.FOLDERS.get(id);
      need(city, `No city found in ${folder(id)}.`);
      const sights = city.stops.filter((s) => !s.everyday).length;
      if (final) need(sights >= 10 && sights <= 15, `${id} needs 10–15 sights. Found ${sights}.`);
      if (command === 'lint') need(city.author !== 'TODO', `${id} needs the public name of its author in city.ts.`);
    }
    if (command === 'lint') return console.log(`Checked ${slugs.length} city folders.`);
    if (looking) wanted(city);
    if (command === 'photos') return await photos(join(pictures(slug), 'photos'), slugOf, city);
    if (command === 'hand-in') return handIn(slug, city);
    tools = { writeHash: places.writeHash, toLocal: geo.toLocal, slugOf };
  } finally { await vite.close(); }
  if (command === 'check') {
    for (const [name, bin, ...args] of [['Types', 'typescript/bin/tsc', '--noEmit'], ['Tests', 'vitest/vitest.mjs', 'run']]) {
      // Go on after a failure. One run should show everything that needs work.
      try { execFileSync(process.execPath, [join('node_modules', bin), ...args], { stdio: 'inherit' }); row(name, 'OK'); }
      catch { row(name, 'See the first error above', false); if (name === 'Tests') console.error(`If the failing test is not about ${city.start.name}, do not edit it. Finish your city and say so in the pull request. The maintainer will fix it.`); }
    }
  }
  await visit(slug, city, tools);
}

try { await main(); } catch (e) {
  console.error(`City — ${e.message}`);
  row('Stopped', 'See error above', false);
} finally {
  if (command === 'check') {
    const text = ['| Check | Result |', '| --- | --- |', ...table].join('\n');
    console.log('\n' + text);
    if (existsSync(folder(arg ?? ''))) { mkdirSync(pictures(arg), { recursive: true }); writeFileSync(join(pictures(arg), 'check.md'), `${stamp(arg)}\n${text}\n`); }
  }
}
