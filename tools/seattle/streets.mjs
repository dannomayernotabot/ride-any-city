// Makes the files with the true streets of Seattle, one for each map square, from the city's open survey:
//   node tools/seattle/streets.mjs <folder with the map layers>[,<another folder>] [trees] [tx/ty ...]
// With the word trees it makes only the files of the trees, in a few seconds.
// Layers that are in none of the folders are fetched into the last one. The files go to public/seattle/s-streets-<tx>-<ty>.bin and s-trees-<tx>-<ty>.bin, how to read them says src/worker/survey.ts.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { read } from './layers.mjs';
import { mx, my, SIZE } from './shape.mjs';
import { ground } from './ground.mjs';
import { paint } from './paint.mjs';
import { things } from './things.mjs';
import { trees } from './trees.mjs';
import { glyphs } from './glyphs.mjs';
import { bridgesAt } from './bridges.mjs';
import { Pack } from './pack.mjs';

const OUT = fileURLToPath(new URL('../../public/seattle/', import.meta.url));
/** What lies this far beyond a square is looked at too, so that neighbours fit together. */
const EDGE = 40;
/** The layers, and which of their fields are used. */
const USE = {
  'paint-0-VerticalElements': 'Type,BlockType', 'paint-3-PanelMarkings': 'Type,Color,Pattern', 'paint-4-Longitudinal_Markings': 'Type,Color,Width', 'paint-5-TransverseMarkings': 'Type,Color', 'paint-6-Legend_and_Symbols': 'Type,BlockType,Color',
  streets: 'COMPKEY,STATUS,ARTCLASS,SURFACEWIDTH,SURFACETYPE_1,PVMTCATEGORY,PVMTCONDINDX1,SLOPE_PCT,ONEWAY', gutters: 'DCH_FEATYPE_TEXT', sidewalks: 'SW_WIDTH,CURBTYPE,FILLERTYPE,FILLERWID,SURFTYPE,SIDE,SEGKEY',
  ramps: 'STYLE,RAMP_WIDTH,DETWARN_EXISTS,DETWARN_COLOR,CURRENT_STATUS', crosswalks: 'MARKING_TYPE,WIDTH,COLOR',
  trees: 'SCIENTIFIC_NAME,COMMON_NAME,DIAM,SPACETYPE', crowns: 'Hgt_Q98,Radius,Type', poles: 'HEIGHT,FACILITYTYPE,HAS_STREETLIGHT', signals: 'SIGNAL_TYPE', walls: 'RETAINWALLMATRL,RETAINWALLMAXHT,RETAINWALLMINHT',
  signs: 'SIGNTYPE,FACING,SUPPORT,TEXT', basins: 'CB_FEATYPE_TEXT', inlets: 'CB_FEATYPE_TEXT', furniture: 'CATEGORY,CURRENT_STATUS', paystations: 'CURRENT_STATUS', racks: 'BIKE_FACILITY,RACK_CAPACITY,CURRENT_STATUS', streetcar: 'STATUS',
};

/** Sorts everything by map square, into files that the workers read. */
async function cut(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const [name, fields] of Object.entries(USE)) {
    if (fs.existsSync(`${to}/${name}.done`)) continue;
    const bins = new Map(), keep = fields.split(','), m = EDGE / SIZE;
    const n = await read(name, from, (a, lines) => {
      const P = lines.map((p) => p.map(([x, y]) => [mx(x), my(y)]));
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of P) for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      if (!(x1 > 0)) return;
      const q = {};
      for (const k of keep) { const v = a[k]; if (v !== null && v !== undefined && v !== '') q[k] = typeof v === 'string' ? v.trim() : v; }
      for (let tx = Math.floor(x0 - m); tx <= Math.floor(x1 + m); tx++) for (let ty = Math.floor(y0 - m); ty <= Math.floor(y1 + m); ty++) {
        const k = `${tx}-${ty}`, line = JSON.stringify([q, P.map((p) => p.map(([x, y]) => [Math.round((x - tx) * SIZE * 1000) / 1000, Math.round((y - ty) * SIZE * 1000) / 1000]))]);
        const b = bins.get(k);
        if (b) b.push(line); else bins.set(k, [line]);
      }
    });
    for (const [k, b] of bins) { fs.mkdirSync(`${to}/${k}`, { recursive: true }); fs.writeFileSync(`${to}/${k}/${name}`, b.join('\n')); }
    fs.writeFileSync(`${to}/${name}.done`, '');
    console.log(`${name}: ${n} in ${bins.size} squares`);
  }
}

/** One square. */
async function square(dir, tx, ty, only) {
  const get = (name) => { const f = `${dir}/${tx}-${ty}/${name}`; return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').map((l) => { const [a, p] = JSON.parse(l); return { a, p }; }) : []; };
  const wood = new Pack();
  trees(get, wood);
  const grown = wood.empty ? null : wood.done();
  if (grown) fs.writeFileSync(`${OUT}s-trees-${tx}-${ty}.bin`, grown);
  if (only) return grown && { size: grown.length, parts: wood.sizes };
  const spans = await bridgesAt(tx, ty, `${dir}/tiles`), out = new Pack();
  const lie = ground(get, spans, out);
  paint(get, lie, out, JSON.parse(fs.readFileSync(`${dir}/signs.json`, 'utf8'))[`${tx}-${ty}`] ?? []);
  things(get, lie, out);
  const b = out.done();
  if (out.empty) return null;
  fs.writeFileSync(`${OUT}s-streets-${tx}-${ty}.bin`, b);
  return { size: b.length, parts: out.sizes };
}

if (isMainThread) {
  const [given, ...only] = process.argv.slice(2), from = given?.split(',') ?? [], dir = path.join(from.at(-1) ?? '', '.cut'), t0 = Date.now();
  if (!given) { console.log('node tools/seattle/streets.mjs <folder with the map layers>[,<another folder>] [trees] [tx/ty ...]'); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  await cut(from, dir);
  const wood = only[0] === 'trees' && !!only.shift();
  if (!wood) await glyphs(dir, OUT);
  const todo = (only.length ? only.map((s) => s.replace('/', '-')) : fs.readdirSync(dir).filter((f) => /^\d+-\d+$/.test(f))).sort(), sizes = {};
  await Promise.all(Array.from({ length: Math.min(4, os.cpus().length, todo.length) }, () => new Promise((ok, no) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { dir, wood }, resourceLimits: { maxOldGenerationSizeMb: 6000 } }), next = () => { const k = todo.shift(); if (k) w.postMessage(k); else { w.terminate(); ok(); } };
    w.on('message', ({ k, r, ms }) => { if (r) sizes[k] = r.size; console.log(k, r ? `${(r.size / 1000).toFixed(0)} kB in ${ms} ms${only.length ? ` ${JSON.stringify(r.parts)}` : ''}` : 'nothing'); next(); });
    w.on('error', no);
    next();
  })));
  // Which squares there are, so that the game never asks for one in vain.
  const all = fs.readdirSync(OUT).map((f) => /^s-((streets|trees)-\d+-\d+)\.bin$/.exec(f)?.[1]).filter(Boolean).sort();
  fs.writeFileSync(`${OUT}s-index.json`, JSON.stringify(all));
  const v = Object.values(sizes);
  console.log(`${v.length} squares, ${(v.reduce((a, b) => a + b, 0) / 1e6).toFixed(1)} MB, largest ${(Math.max(...v) / 1000).toFixed(0)} kB, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
} else parentPort.on('message', async (k) => { const t = Date.now(), [tx, ty] = k.split('-').map(Number); parentPort.postMessage({ k, r: await square(workerData.dir, tx, ty, workerData.wood), ms: Date.now() - t }); });
