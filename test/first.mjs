// A first visit to Seattle on a Mac. Serve a production build, then run node test/first.mjs <base url>.
// QUEUE can name a module that waits for a turn at the graphics card.
import { loadavg } from 'node:os';
import { chromium } from 'playwright-core';

const url = process.argv[2];
if (!url) throw new Error('node test/first.mjs <base url>');
if (process.env.QUEUE) await import(process.env.QUEUE);
const end = Date.now() + 55000;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const timer = setTimeout(() => { console.error('Timed out'); process.exitCode = 1; void browser.close(); }, end - Date.now());
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
  await p.addInitScript(() => {
    // The driver remembers shaders across visits and browsers. Give each one a fresh number that cannot affect the picture.
    const gl = WebGL2RenderingContext.prototype, source = gl.shaderSource, salt = 1000 + Math.floor(Math.random() * 9e6);
    let n = 0;
    gl.shaderSource = function (shader, text) {
      const k = (salt + ++n / 1e4).toFixed(4);
      const extra = text.includes('gl_Position') ? 'gl_PointSize = ' + k + ';' : 'if (gl_FragCoord.x < -' + k + ') discard;';
      source.call(this, shader, text.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, '$&' + extra));
    };
    window.pauses = [];
    new PerformanceObserver((list) => { for (const e of list.getEntries()) window.pauses.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  });
  const load = loadavg()[0];
  await p.goto(url);
  await p.waitForFunction(() => { const i = window.ride?.info(); return i && i.mode !== 'loading' && i.calls > 0; });
  const ready = await p.evaluate(() => performance.now());
  await p.waitForFunction(() => window.ride.info().mode === 'riding');
  await p.evaluate(() => { window.night = performance.now(); });
  await p.keyboard.press('KeyT');
  await p.waitForFunction(() => window.ride.sky.light.night === 1);
  await p.waitForTimeout(1000);
  const [startup, flight, night, marks] = await p.evaluate((picture) => {
    let startup = 0, flight = 0, night = 0;
    for (const [t, ms] of window.pauses) {
      if (t < picture) startup = Math.max(startup, ms);
      else if (t < window.night) flight = Math.max(flight, ms);
      else night = Math.max(night, ms);
    }
    const marks = performance.getEntriesByType('mark').filter((e) => e.name.startsWith('city: '));
    return [startup, flight, night, marks.map((e) => e.name.slice(6) + ' ' + Math.round(e.startTime))];
  }, ready);
  console.log(marks.join(', '));
  console.log(`load ${load.toFixed(1)}, first picture ${Math.round(ready)} ms, startup ${startup || '<50'} ms, flight ${flight || '<50'} ms, night ${night || '<50'} ms`);
  if ((load < 30 && ready >= 5000) || Math.max(startup, flight, night) >= 400) process.exitCode = 1;
} finally { await browser.close(); clearTimeout(timer); }
