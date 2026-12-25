// Run from a checkout with npm run city -- new|look|check. Only look and check need Chrome.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { build, createServer, preview } from 'vite';

const [command, arg, option] = process.argv.slice(2);
const usage = 'Run npm run city -- new "City name" [slug], look <slug> [night] or check <slug>.';
const street = { 'aspen.ts': 32, 'houses.ts': 96, 'lots.ts': 8 };
const sizes = { 'city.ts': 8, 'landmarks.ts': 128, 'book.json': 128, 'NOTES.md': 16 };
const folder = (slug) => `cities/${slug}`;
const read = (path) => readFileSync(path, 'utf8');
function need(ok, message) { if (!ok) throw new Error(message); }

function scaffold(name, slug) {
  const dir = folder(slug);
  mkdirSync(dir);
  writeFileSync(`${dir}/city.ts`, `import type { City } from '../../src/city';

export default {
  state: 'soon',
  author: '', // Public name or handle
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

- [ ] Fill in the author, country, start and bearing. Check the opening view.
- [ ] Ride to 10–15 sights. Check the standing points and bearings.
- [ ] Model 5–10 landmarks in landmarks.ts. Check scale, footprints and night lighting.
- [ ] Check the local houses, trees, street furniture, colours and light.
- [ ] Run npm run city -- look ${slug} three times. Compare each sheet with real views.
- [ ] Run npm run city -- check ${slug}. Review the changes and account with the contributor.

## What I checked

1. First ride
2. After fixes
3. Final day and night views

## What is missing

TODO
`);
  console.log(`Made ${dir}. Fill in city.ts first. See ${dir}/NOTES.md and cities/README.md.\nThen run npm run city -- look ${slug}`);
}

// A quick screen for mistakes, not a substitute for reading the diff.
function inspect(slug, final) {
  const dir = folder(slug);
  need(existsSync(`${dir}/city.ts`), `Missing ${dir}/city.ts. Check the slug or start with new.`);
  const aspen = slug === 'steamboat-springs', limits = aspen ? { ...sizes, ...street } : sizes;
  const files = readdirSync(dir, { withFileTypes: true }).filter((f) => f.name !== '.DS_Store');
  for (const f of files) {
    const path = `${dir}/${f.name}`;
    need(f.isFile() && Object.hasOwn(limits, f.name), `Leave ${path} out. Use only city.ts, landmarks.ts, book.json and NOTES.md.`);
    need(statSync(path).size <= limits[f.name] * 1024, `${path} exceeds ${limits[f.name]} KiB.`);
    const text = read(path);
    need(!/google\s*(maps|earth)|maps\.google|street\s*view|maps\.app\.goo|\b(api[_-]?key|access[_-]?token|google-analytics|gtag)\b/i.test(text), `${path} mentions a forbidden source, key or tracker. Check the guide.`);
    if (f.name === 'book.json') {
      const book = JSON.parse(text);
      need(Array.isArray(book), `${path} should list fronts and signs like tools/seattle/book.mjs.`);
      for (const [i, e] of book.entries()) {
        need(Array.isArray(e?.at) && e.at.length === 2 && e.at.every(Number.isFinite) && typeof e.source === 'string' && e.source.trim() &&
          Number.isFinite(e.sure) && e.sure >= 0.6 && e.sure <= 1, `${path} #${i+1} needs a position, source and confidence from 0.6 to 1.`);
      }
      continue;
    }
    if (f.name === 'NOTES.md') {
      if (final) need(/^## Sources\s*\n[^#\s]/m.test(text) && !/\bTODO\b/i.test(text), `Complete the Sources section and TODOs in ${path}.`);
      continue;
    }
    const code = aspen && f.name === 'landmarks.ts' ? text.replace(/import\('\.\/(houses|aspen)'\)/g, '') : text;
    need(!/https?:|\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|Worker|eval|require)\b|\bimport\s*[(.]/.test(code), `Remove network calls, storage, scripts and URLs from ${path}.`);
    for (const [, mod] of text.matchAll(/\b(?:from|import)\s*['"]([^'"]+)['"]/g))
      need(mod === 'three' || (aspen && /^\.\/(houses|lots)$/.test(mod)) || /^\.\.\/\.\.\/src\/(city|landmarks(\/[a-z]+)?|scene\/models)$/.test(mod), `Unexpected import “${mod}” in ${path}. Use three and the landmark kit.`);
    if (f.name === 'city.ts') need(!/\bimport\s+(?!type\b)|\bexport\s+[^;]*\bfrom\s*['"]/.test(text), `Keep ${path} small. Only import types. Put models in landmarks.ts.`);
  }
  return files.map((f) => `${f.name} ${(statSync(`${dir}/${f.name}`).size / 1024).toFixed(1)} KiB`).join(', ');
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
  if (wall(px, pz) || wall(r.x, r.z)) errors.push('touching a wall or parked car');
  if (!r.deck && w.top(r.x, r.z) > r.y + 2.5) errors.push('under a roof or inside a building');
  const forward = camera.getWorldDirection(camera.position.clone());
  // A wall may fill the whole picture even when there is room for the bike.
  const ahead = Math.atan2(forward.x, -forward.z);
  if ([-0.4, 0, 0.4].every((a) => w.between(r.x, r.z, r.x + 15 * Math.sin(ahead + a), r.z - 15 * Math.cos(ahead + a), 0)))
    warnings.push('a nearby wall fills the view, try moving back or turning');
  const target = marks.all.find((m) => m.mark.name === point.name);
  if (target) {
    const dx = target.x - r.x, dz = target.z - r.z, length = Math.hypot(dx, dz);
    const cosine = (dx * forward.x + dz * forward.z) / (length * Math.hypot(forward.x, forward.z));
    if (cosine < 0.71) warnings.push(`landmark outside the centre of view, try look: ${Math.round(Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360}`);
    if (w.between(r.x, r.z, target.x, target.z, target.mark.clear || 10)) warnings.push('a wall may hide the landmark');
  } else {
    const ray = (n) => [r.x + forward.x * n, r.z + forward.z * n];
    if (![20, 50, 100, 200, 350].some((n) => w.top(...ray(n)) > r.y + 3) && !w.between(r.x, r.z, ...ray(350), 0))
      warnings.push('possibly empty view, check the horizon and bearing');
  }
  if (w.reach(r.x, r.z, r.x + Math.sin(r.yaw) * 3, r.z - Math.cos(r.yaw) * 3, 0.4) < 1) warnings.push('blocked in the first three metres');
  return { errors, warnings, loaded: marks.all.map((m) => m.mark.name) };
}

// Also runs in Chrome. Inspect the actual lazy chunk, including models too distant to see at the start.
async function measure(url) {
  const marks = (await import(url)).default;
  if (!Array.isArray(marks) || !marks.length) throw new Error('Export a default array of landmarks, or remove the empty landmarks.ts.');
  const results = [];
  for (const m of marks) {
    if (!m?.name || !Number.isFinite(m.lat) || !Number.isFinite(m.lon) || typeof m.build !== 'function')
      throw new Error('Each landmark needs a name, lat, lon and build function.');
    if ((m.clear !== undefined && !(m.clear >= 0 && Number.isFinite(m.clear))) ||
        (m.look !== undefined && !(m.look >= 0 && m.look < 360)) ||
        m.body?.some((ring) => ring.length < 3 || ring.some((p) => p.length !== 2 || !p.every(Number.isFinite))))
      throw new Error(`Check the clearing, bearing and footprint of ${m.name}.`);
    const times = [];
    let draws = 0, triangles = 0, points = 0;
    for (let i = 0; i < 3; i++) {
      await new Promise(requestAnimationFrame);
      const start = performance.now(), o = m.build();
      // Jumps, tree lines and paths take shape only once there is ground to fit them to.
      m.fit?.(o, () => 0);
      times.push(performance.now() - start);
      m.move?.(o, 1, 1);
      o.updateMatrixWorld(true);
      o.traverse((mesh) => {
        if (!mesh.isMesh && !mesh.isPoints) return;
        const g = mesh.geometry, p = g.attributes.position;
        if (!i) {
          if (!mesh.matrixWorld.elements.every(Number.isFinite) || !p.array.every(Number.isFinite)) throw new Error(`${m.name} has invalid geometry.`);
          draws += Array.isArray(mesh.material) ? g.groups.length : 1;
          if (mesh.isMesh) triangles += (g.index?.count ?? p.count) / 3 * (mesh.isInstancedMesh ? mesh.count : 1);
          else points += p.count;
        }
        g.dispose();
        if (mesh.userData.ownMap) mesh.material.map.dispose();
        if (mesh.isInstancedMesh) mesh.dispose();
        for (const mat of [mesh.material].flat()) mat.dispose();
      });
    }
    results.push({ name: m.name, triangles, points, draws, ms: times.sort((a, b) => a - b)[1], late: !!m.spots?.length && !!m.visit });
  }
  return results;
}

async function photograph(page, dir, index) {
  const frame = async (name) => {
    const path = join(dir, `${String(index).padStart(2, '0')}-${name}.jpg`);
    await page.screenshot({ path, type: 'jpeg', quality: 90 });
    return path;
  };
  await page.waitForTimeout(1000);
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
async function sheet(page, dir, rows) {
  await page.goto('about:blank');
  const jpg = await page.evaluate(async (rows) => {
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
    canvas.width = 1280; canvas.height = 400 * rows.length;
    g.fillStyle = '#142029'; g.fillRect(0, 0, canvas.width, canvas.height);
    g.font = 'bold 21px system-ui';
    for (const [i, row] of rows.entries()) {
      const y = i * 400;
      g.fillStyle = row.problem ? '#ffbd74' : 'white';
      g.fillText(row.title, 16, y + 28, 960);
      g.fillStyle = '#afc2ce'; g.fillText('Bike     /     From above', 1010, y + 28);
      for (const [j, src] of row.images.entries()) {
        const img = new Image(); img.src = 'data:image/jpeg;base64,' + src;
        await img.decode(); g.drawImage(img, j * 640, y + 40, 640, 360);
      }
    }
    return canvas.toDataURL('image/jpeg', 0.91).split(',')[1];
  }, rows.map((r) => ({ ...r, images: r.images.map((path) => readFileSync(path, 'base64')) })));
  const path = join(dir, 'sheet.jpg');
  writeFileSync(path, Buffer.from(jpg, 'base64'));
  console.log(`Open ${path} and the full-size views beside it. Review every row, especially amber headings.`);
}

const table = [];
function row(what, result, ok = true) {
  table.push(`| ${what} | ${ok ? 'Pass' : 'FAIL'} · ${result} |`);
  if (command === 'look') console.log(`${what} — ${result}`);
  if (!ok) process.exitCode = 1;
}

async function ride(browser, base, slug, city, chunk, writeHash, toLocal) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, reducedMotion: 'reduce' });
  const dir = join('city-pictures', slug, option ?? 'day'), looking = command === 'look';
  const rows = [], loaded = new Set(), issues = [];
  let failed = 0, warnings = 0;
  page.on('pageerror', (e) => issues.push(e.message));
  if (looking) mkdirSync(dir, { recursive: true });
  await page.goto(base + writeHash(city.start), { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#hud,#bar,#labels,#tip { display:none!important }' });
  const points = [city.start, ...city.stops];
  for (const [i, point] of points.entries()) {
    const title = `${i || 'Start'} · ${point.name} · ${point.look === undefined ? 'nearest street' : point.look + '°'}`;
    console.log(title);
    if (i) {
      // A nearby jump starts a flight immediately. A distant one changes the hash and loads a new world.
      const moved = await page.evaluate((p) => {
        const before = location.hash;
        window.ride.jump(p);
        return before !== location.hash || window.ride.info().mode !== 'riding';
      }, point);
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
    if (!i) {
      const ms = await page.evaluate(() => performance.getEntriesByName('city: ready')[0].startTime);
      row('Cold start (<5 s)', `${(ms / 1000).toFixed(2)} s`, looking || ms < 5000);
      if (option === 'night') await page.evaluate(() => window.ride.setLight(1));
    }
    const origin = await page.evaluate(() => window.ride.city().world.origin);
    const at = toLocal(origin, point.lat, point.lon);
    const result = await page.evaluate(standing, { point, at, start: !i });
    for (const name of result.loaded) loaded.add(name);
    for (const error of result.errors) console.error(`  Fix ${point.name} — ${error}`);
    for (const warning of result.warnings) console.warn(`  Look at ${point.name} — ${warning}`);
    if (result.errors.length) failed++;
    if (result.warnings.length) warnings++;
    if (looking) rows.push({ title, problem: result.errors.length + result.warnings.length, images: await photograph(page, dir, i) });
  }
  row('Start and sights', `${points.length - failed}/${points.length} reached, ${warnings} view${warnings === 1 ? '' : 's'} to review`, !failed);
  if (looking && rows.length) await sheet(page, dir, rows);
  if (issues.length) throw new Error(issues[0]);
  if (chunk && !looking) {
    const results = await page.evaluate(measure, '/' + chunk.fileName);
    let draws = 0, triangles = 0, particles = 0, slowest = 0, bad = false;
    for (const m of results) {
      draws += m.draws; triangles += m.triangles; particles += m.points; slowest = Math.max(slowest, m.ms);
      const problem = !loaded.has(m.name) ? 'never loaded near a stop' : !m.late && (!m.draws || !(m.triangles + m.points)) ? 'empty model'
        : m.draws > 24 || m.triangles + m.points > 60000 || m.ms > 16 ? 'over budget' : '';
      console.log(`${m.name} — ${m.triangles} triangles${m.points ? ', '+m.points+' points' : ''}, ${m.draws} draw${m.draws === 1 ? '' : 's'}, ${m.ms.toFixed(1)} ms ${problem || (m.late ? 'a street that comes on approach, its houses are not counted here' : '')}`);
      if (problem) bad = true;
    }
    row('Landmarks', `${results.length} model${results.length === 1 ? '' : 's'}, ${triangles} triangles${particles ? ', '+particles+' points' : ''}, ${draws} draws, slowest build ${slowest.toFixed(1)} ms`, !bad && triangles + particles <= 300000 && draws <= 100);
  } else if (!chunk) row('Landmarks', 'No custom models');
}

async function visit(slug, city, writeHash, toLocal) {
  const outDir = mkdtempSync(join(tmpdir(), 'ride-city-'));
  let browser, server;
  try {
    const config = { build: { outDir }, logLevel: 'error' };
    const { output } = await build(config);
    const chunk = output.find((c) => c.type === 'chunk' && c.facadeModuleId?.endsWith(`/${folder(slug)}/landmarks.ts`));
    if (existsSync(`${folder(slug)}/landmarks.ts`)) need(chunk?.isDynamicEntry, 'Landmarks must load separately. Remove eager imports.');
    server = await preview({ ...config, preview: { host: '127.0.0.1', port: 0 } });
    try {
      browser = await chromium.launch({ channel: 'chrome', executablePath: process.env.CHROME_PATH, args: [
        '--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
      ] });
    } catch (e) {
      throw new Error(`Could not start Chrome. Install Google Chrome or set CHROME_PATH to its executable.\n${e.message.split('\n')[0]}`);
    }
    await ride(browser, server.resolvedUrls.local[0], slug, city, chunk, writeHash, toLocal);
  } finally {
    await browser?.close();
    await server?.close();
    rmSync(outDir, { recursive: true, force: true });
  }
}

async function main() {
  need(command === 'lint' || (['new', 'check', 'look'].includes(command) && arg?.trim() && (!option || command === 'new' || (command === 'look' && option === 'night'))), usage);
  // Let Vite discover the very same folders as the menu, without starting a dev server.
  const vite = await createServer({ configFile: false, logLevel: 'silent', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  let slug, city, writeHash, toLocal;
  try {
    const { slugOf } = await vite.ssrLoadModule('/src/city.ts');
    slug = command === 'new' ? option ?? slugOf(arg) : arg;
    if (command !== 'lint') need(slug && slug === slugOf(slug) && !/^(con|prn|aux|nul|com\d|lpt\d)$/.test(slug), 'Use a slug like sao-paulo. For a name in another script add a Latin slug after the name.');
    if (command === 'new') need(!existsSync(folder(slug)), `${folder(slug)} already exists. Keep working there or choose another slug.`);
    const slugs = command === 'lint' ? readdirSync('cities', { withFileTypes: true }).filter((f) => f.isDirectory()).map((f) => f.name) : command === 'new' ? [] : [slug];
    for (const id of slugs) row('Files and source scan', inspect(id, command !== 'look'));
    const places = await vite.ssrLoadModule('/src/places.ts');
    if (command === 'new') {
      need(!places.CITIES.some((p) => slugOf(p.name) === slug), `The slug “${slug}” is already on the menu. Choose a different slug.`);
      return scaffold(arg.trim(), slug);
    }
    for (const id of slugs) {
      city = places.FOLDERS.get(id);
      need(city, `No city found in ${folder(id)}.`);
      const sights = city.stops.filter((s) => !s.everyday).length;
      if (command !== 'look') need(sights >= 10 && sights <= 15, `${id} needs 10–15 sights. Found ${sights}.`);
    }
    if (command === 'lint') return console.log(`Checked ${slugs.length} city folders.`);
    writeHash = places.writeHash;
    ({ toLocal } = await vite.ssrLoadModule('/src/shared/geo.ts'));
  } finally { await vite.close(); }
  if (command === 'check') {
    for (const [name, bin, ...args] of [['Types', 'typescript/bin/tsc', '--noEmit'], ['Tests', 'vitest/vitest.mjs', 'run']]) {
      execFileSync(process.execPath, [join('node_modules', bin), ...args], { stdio: 'inherit' });
      row(name, 'OK');
    }
  }
  await visit(slug, city, writeHash, toLocal);
}

try { await main(); } catch (e) {
  console.error(`City — ${e.message}`);
  row('Stopped', 'See error above', false);
} finally {
  if (command === 'check') console.log(['\n| Check | Result |', '| --- | --- |', ...table].join('\n'));
}
