// A short ride in a real browser. Usage: node test/ride.mjs <name> [hash] [steps] [base url]
// steps: a comma list of  cover  fly:<0..1>  skip  shot:<name>  w:<seconds>  a:<s>  d:<s>  s:<s>  light:<n>  look:<yaw>:<pitch>  jump:<lat>:<lon>:<look>  wait:<s>  tiles:<n>
//        deck:<lat>:<lon>:<look> (onto a bridge)  click:<selector>  type:<text>  bare (hides the display)
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const [name = 'seattle', hash = '', steps = 'fly:0.25,shot:sky,skip,wait:3,shot:start,w:6,shot:ride', base = 'http://127.0.0.1:5199/'] = process.argv.slice(2);
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const phone = process.env.PHONE ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } };
const page = await browser.newPage(phone);
const problems = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text().slice(0, 600)); });
page.on('pageerror', (e) => problems.push(`page: ${e.message}`));
const info = () => page.evaluate(() => window.ride.info());
const t0 = Date.now(), since = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
let bad = false;
try {
  await page.goto(base + (hash ? `#${hash}` : ''), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.ride && window.ride.info().mode !== 'loading', null, { timeout: 45000 });
  console.log(name, 'ready after', since());
  for (const step of steps.split(',')) {
    const [what, a, b, c] = step.split(':');
    if (what === 'fly') await page.waitForFunction((f) => window.ride.info().fly >= f, Number(a), { timeout: 30000 });
    else if (what === 'skip') { await page.evaluate(() => window.ride.skip()); await page.waitForFunction(() => window.ride.info().mode === 'riding'); }
    else if (what === 'shot') { await page.screenshot({ path: `shots/${name}-${a}.png` }); const i = await info(); console.log(name, a, since(), JSON.stringify({ x: +i.x.toFixed(0), y: +i.y.toFixed(1), z: +i.z.toFixed(0), v: +i.v.toFixed(1), deck: i.deck, tiles: i.tiles.length, failed: i.failed, calls: i.calls, tris: i.tris, ratio: +i.ratio.toFixed(2) })); }
    else if ('wasd'.includes(what)) { await page.keyboard.down(what); await page.waitForTimeout(a * 1000); await page.keyboard.up(what); }
    else if (what === 'light') await page.evaluate((n) => window.ride.setLight(n), Number(a));
    else if (what === 'look') await page.evaluate(([y, p]) => { Object.defineProperty(window.ride.rider.look, 'yaw', { value: y, writable: false, configurable: true }); Object.defineProperty(window.ride.rider.look, 'pitch', { value: p, writable: false, configurable: true }); }, [Number(a), Number(b)]);
    else if (what === 'jump') { await page.evaluate(([lat, lon, look]) => window.ride.jump({ name: '', lat, lon, look }), [Number(a), Number(b), Number(c)]); await page.waitForTimeout(500); await page.waitForFunction(() => window.ride.info().mode !== 'loading', null, { timeout: 45000 }); }
    else if (what === 'deck') await page.evaluate(([lat, lon, look]) => {
      const { world } = window.ride.city(), o = world.origin, r = window.ride.rider, m = Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
      const x = ((lon + 180) / 360 - o.x) * o.scale, z = ((1 - m / Math.PI) / 2 - o.y) * o.scale;
      r.put(x, z, (look * Math.PI) / 180, world); Object.assign(r, world.floor(x, z, 1e5)); r.pose(0);
    }, [Number(a), Number(b), Number(c)]);
    else if (what === 'tiles') await page.waitForFunction((n) => window.ride.info().tiles.length >= n, Number(a), { timeout: 40000 });
    else if (what === 'click') await page.click(a);
    else if (what === 'type') await page.keyboard.type(a);
    else if (what === 'bare') await page.addStyleTag({ content: '#hud, #bar, #keys, #credit { display: none !important }' });
    else if (what === 'wait') await page.waitForTimeout(a * 1000);
  }
  const fps = await page.evaluate(() => new Promise((ok) => { let n = 0; const t = performance.now(); const f = () => (++n, performance.now() - t < 1500 ? requestAnimationFrame(f) : ok(n / 1.5)); requestAnimationFrame(f); }));
  console.log(name, 'frames a second', fps.toFixed(0), 'done after', since());
} catch (e) { bad = true; console.log(name, 'FAILED', String(e).slice(0, 300)); await page.screenshot({ path: `shots/${name}-failed.png` }).catch(() => {}); }
for (const p of [...new Set(problems)].slice(0, 8)) console.log(name, 'problem:', p);
await browser.close();
process.exit(bad ? 1 : 0);
