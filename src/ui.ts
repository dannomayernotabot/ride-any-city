import { ICONS, say, type Kind } from './guide';
import { phone } from './machine';
import { fits, join, suggest, type Found } from './cities';
import { READY, search, SOON, type Place, type Stop } from './places';
import { distance, tileAt, toLocal } from './shared/geo';
import type { World } from './world';
import type { BigMap, MapRide } from './map';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
const SVG = 'http://www.w3.org/2000/svg';
const icon = (name: string) => { const s = document.createElementNS(SVG, 'svg'), u = document.createElementNS(SVG, 'use'); u.setAttribute('href', `#i-${name}`); s.append(u); return s; };
const swap = (id: string, name: string) => $(id).querySelector('use')!.setAttribute('href', `#i-${name}`);
/** The little picture that goes with a kind of place. */
export const symbol = (k: Kind | ''): SVGElement | null => (k ? icon(ICONS[k]) : null);
const SKIES: Record<string, string> = { 'October afternoon': 'sun', 'Wet night': 'moon', 'Winter sun': 'sun', 'Snowy night': 'moon', 'Summer sun': 'sun' };

export interface Actions {
  at(): MapRide | null;
  firstMap(): boolean;
  go(p: Place): void; jump(s: Stop): void; /** Right to a point of the city, in metres. */ drop(x: number, z: number, result?: Stop): void; light(): void; season(): void; mute(): boolean; share(): string; reset(): void; opened(open: boolean): void; again(): void;
  /** Where the rider is, and whether distances are in miles. */ here(): { lat: number; lon: number; miles: boolean } | null;
  /** Looks for places again after it did not work. */ guide(): void;
  /** Shows or hides the name tags, and says which it is now. */ names(): boolean;
  /** Changes between the view from behind and the one from the saddle; true for the first. */ view(): boolean;
  /** On with the jetpack, or down again. */ pack(): void;
}

/** The pictures are the ones on the buttons. On a keyboard the key itself takes their place. */
function lessons(skiing: boolean) {
  $('lessons').querySelectorAll('section').forEach(s => s.remove());
  const group = (title: string, rows: [string, string][]) => {
    const section = el('section'), list = el('ul');
    for (const [sign, words] of rows) {
      const line = el('li'), mark = el('span');
      const keys = /^[A-Z]/.test(sign);
      if (keys) mark.append(...sign.split(' ').map((k) => el('kbd', '', k)));
      else mark.append(icon(sign));
      if (phone || !keys) mark.setAttribute('aria-hidden', 'true');
      line.append(mark, words); list.append(line);
    }
    section.append(el('h3', '', title), list);
    $('lessons').querySelector('footer')!.before(section);
  };
  group('Getting around', [
    ['expand', phone ? 'Tap anywhere on the map to drop in' : 'Click anywhere on the map to drop in'],
    ['search', 'Find a street or place by name'],
    phone ? ['pin', 'Tap Landmarks to visit a sight'] : ['L', 'Visit a landmark'],
    phone ? ['down', 'Tap the city name to switch cities'] : ['C', 'Search all cities'],
    phone ? ['more', 'Tap Time of day in the menu'] : ['T', 'Switch between day and night'],
  ]);
  if (skiing) group('On skis', phone ? [
    ['hold', 'Hold to glide'], ['slide', 'Slide left or right to carve'], ['brake', 'Slide down to brake'], ['fast', 'Slide up to tuck'], ['Jump', 'Tap Jump'], ['pack', 'Double-tap to fly uphill'],
  ] : [
    ['W', 'Glide or push on the flat'], ['A D', 'Carve left or right'], ['S', 'Brake, hold to stop'], ['Shift', 'Tuck'], ['Space', 'Jump'], ['J', 'Fly uphill'],
  ]);
  else group('On the bike', phone ? [
    ['hold', 'Hold anywhere to pedal'], ['slide', 'Slide left or right to steer'], ['brake', 'Slide down to brake'], ['pack', 'Double-tap to fly'],
  ] : [
    ['W', 'Pedal'], ['A D', 'Steer left or right'], ['S', 'Brake'], ['Shift', 'Sprint'], ['Space', 'Hop'], ['J', 'Take off'],
  ]);
  group('With the jetpack', phone ? [
    ['hold', 'Hold anywhere to fly forward'], ['slide', 'Slide left or right to steer'], ['Up', 'Hold Up to climb'],
    ['fast', 'Fly straight to pick up speed'], ['Down', 'Hold Down to descend'], ['bike', 'Double-tap to land'],
  ] : [
    ['W', 'Fly forward'], ['A D', 'Steer left or right'], ['Space', 'Climb'], ['Shift', 'Fly faster'], ['Q', 'Descend'], ['J', 'Land'],
  ]);
}

export class Ui {
  open = false;
  private map = $<HTMLCanvasElement>('map'); private note = 0; private copied = 0; private wait = 0; private hello = 0; private seek: AbortController | null = null; private picks: Place[] = []; private at = -1;
  /** What the results on show belong to, and whether Enter was pressed before they came. */
  private found = ''; private eager = false;
  /** Everything the search has answered so far. */ private heard: Found[] = [];
  private sights: Stop[] | null | 'none' = null;
  private how = $<HTMLDialogElement>('how');
  /** Comes when somebody opens it for the first time. */ private big: BigMap | null = null;

  constructor(private act: Actions) {
    // The two groups change width with the city, season and light. Keep the
    // title centred if possible, then slide it, then give it its own row.
    const title = $('arrive'), bar = $('bar'), left = bar.firstElementChild!, right = $(phone ? 'more' : 'tools');
    const fit = new ResizeObserver(() => {
      const half = title.offsetWidth / 2 + 12, a = left.getBoundingClientRect().right + half, b = right.getBoundingClientRect().left - half;
      title.classList.toggle('below', a > b || title.offsetHeight > 54);
      title.style.setProperty('--centre', `${Math.max(a, Math.min(b, innerWidth / 2))}px`);
    });
    for (const e of [title, bar, left, right]) fit.observe(e);
    const how = this.how;
    $('help').onmousedown = (e) => e.preventDefault();
    $('help').onclick = () => {
      if (this.busy) return;
      lessons(this.onSkis);
      act.opened(true); how.showModal(); $('lessons').scrollTop = 0;
    };
    $('howclose').onclick = () => how.close();
    // A phone can move a tap just outside the card onto its edge before sending the click.
    let outside = false;
    how.onpointerdown = (e) => {
      const r = how.firstElementChild!.getBoundingClientRect();
      outside = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    how.onclick = (e) => { if (e.target === how || (e.detail && outside)) how.close(); };
    how.onkeydown = (e) => e.stopPropagation();
    // Back to the ride so Space hops or climbs after a keyboard visit.
    how.onclose = () => { act.opened(false); if (!this.busy) $('view').focus(); };
    $('mapopen').onmousedown = (e) => e.preventDefault();
    $('mapopen').onclick = () => void this.enlarge();
    $('where').onclick = () => this.toggle(true);
    $('close').onclick = () => this.toggle(false);
    $('see').onclick = () => this.guide();
    $('guideclose').onclick = () => { this.guide(false); $('view').focus(); };
    $('season').onclick = () => act.season();
    $('light').onclick = () => act.light();
    $('sound').onclick = () => this.sound(act.mute());
    $('back').onclick = () => act.reset();
    $('names').onclick = $('tags').onclick = () => { const on = act.names(); this.names(on); this.say(on ? 'Labels are on' : 'Labels are off'); };
    $('seat').onclick = () => this.view(act.view());
    $('pack').onclick = () => act.pack();
    $('again').onclick = () => act.again();
    $('share').onclick = () => {
      const url = act.share();
      // Some browsers have no clipboard here, or do not allow it: then show the link itself.
      (navigator.clipboard?.writeText(url) ?? Promise.reject()).then(() => this.say('Link copied. It opens on this exact spot.'), () => this.say(url, 12));
    };
    $('panel').onclick = (e) => { if (e.target === $('panel')) this.toggle(false); };
    const input = $<HTMLInputElement>('search');
    input.oninput = () => { this.eager = false; this.look(input.value); };
    $<HTMLFormElement>('form').onsubmit = (e) => { e.preventDefault(); const text = input.value.trim(), p = this.picks[Math.max(0, this.at)] as Found | undefined;
      // What was picked with the arrows, or a name that is plainly the one: no need to wait for the search.
      if (p && (this.at >= 0 || this.found === text || fits(text, p.name) > 2)) { this.choose(p); return; }
      if (this.found !== text) { this.eager = true; this.look(input.value, 0); } };
    input.onkeydown = (e) => {
      if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || !this.picks.length) return;
      e.preventDefault();
      this.at = (this.at + (e.key === 'ArrowDown' ? 1 : -1) + this.picks.length) % this.picks.length;
      this.mark();
    };
    const lands = (() => { try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch { return null; } })();
    const land = (c: Place) => (c.cc === 'hk' ? 'China' : (lands?.of(c.cc.toUpperCase()) ?? ''));
    $('ready').append(...READY.map((c) => this.row(c.name, land(c), 'bike', () => this.choose(c))));
    $('cities').append(...SOON.map((c) => this.row(c.name, land(c), 'bike', () => this.choose(c))));
    const wish = $<HTMLInputElement>('addcity'), tell = () => { $('promptcity').textContent = wish.value.trim() || '<city>'; };
    // What was typed into the search is most likely the city that is missing. On a phone the keyboard would hide the steps.
    $('add').onclick = () => { wish.value = input.value.trim(); tell(); this.adding(true); if (matchMedia('(pointer: fine)').matches) wish.focus(); };
    $('addback').onclick = () => { this.adding(false); $('add').focus(); };
    wish.oninput = tell;
    const copy = $('addcopy'), answer = (t: string) => { copy.textContent = t; clearTimeout(this.copied); this.copied = window.setTimeout(() => { copy.textContent = 'Copy prompt'; }, 5000); };
    copy.onclick = () => {
      if (!wish.value.trim()) { answer('Type your city first'); wish.focus(); return; }
      // Some browsers have no clipboard here, or do not allow it: then select the text, so that it can be copied by hand.
      (navigator.clipboard?.writeText($('prompt').textContent ?? '') ?? Promise.reject()).then(() => answer(matchMedia('(pointer: fine)').matches ? 'Copied. Now give it to your agent' : 'Copied. Paste it on your computer'), () => { getSelection()?.selectAllChildren($('prompt')); answer('Selected. Now copy it by hand'); });
    };
    addEventListener('pointermove', (e) => this.wave(e));
    // Phones have room for two buttons in the bar. The others are in a list behind the second one.
    $('menu').onclick = () => this.menu();
    $('tools').addEventListener('click', () => this.menu(false));
  }

  /** One line of a list: a picture, a name, a few words more, and something at the end. */
  private row(name: string, more: string, picture: string, pick: () => void, end = ''): HTMLLIElement {
    const li = el('li'), b = el('button', 'row'), tile = el('span', 'tile'), text = el('span');
    b.type = 'button';
    if (picture) { tile.append(icon(picture)); b.append(tile); }
    text.append(el('strong', '', name));
    if (more) text.append(el('small', '', more));
    b.append(text);
    if (end) b.append(el('em', '', end));
    b.onclick = pick;
    li.append(b);
    return li;
  }

  /** The page of the panel that says how to add a city. */
  private adding(on: boolean) { $('adding').hidden = !on; $('popular').hidden = on || this.picks.length > 0; $('form').hidden = $('add').hidden = $('results').hidden = on; this.hint(''); }
  /** Whoever waves the mouse about looks for something: then the line comes back that says which key does what. */
  private wave(e: PointerEvent) {
    const w = this.waved;
    if (this.open || e.pointerType !== 'mouse' || e.buttons || e.timeStamp - w.t > 350) { Object.assign(w, { t: e.timeStamp, x: e.clientX, y: e.clientY, dx: 0, dy: 0, way: 0, turns: 0 }); return; }
    const dx = e.clientX - w.x, dy = e.clientY - w.y, d = Math.hypot(dx, dy);
    w.t = e.timeStamp;
    if (d < 24) return;
    if (dx * w.dx + dy * w.dy < 0) w.turns++;
    Object.assign(w, { x: e.clientX, y: e.clientY, dx, dy, way: w.way + d });
    // Two changes of direction: on the way to a button there is hardly ever more than one.
    if (w.turns < 2 || w.way < 220) return;
    this.asked = true; this.line();
    clearTimeout(this.help); this.help = window.setTimeout(() => { this.asked = false; this.line(); }, 6000);
  }

  /** Something is open that covers the ride. */ get busy() { return this.open || this.mapped || this.helping || !$('guide').hidden || document.body.classList.contains('menu'); }
  get helping() { return this.how.open; }
  /** The large map is open, and the ride stands still. */ get mapped() { return !!this.big?.open; }
  private async enlarge() {
    try {
      const { BigMap } = await import('./map');
      this.big ??= new BigMap({ ...this.act, sights: () => (Array.isArray(this.sights) ? this.sights : null), world: (text) => { this.toggle(true); $<HTMLInputElement>('search').value = text; this.look(text, 0); } });
    } catch (e) { console.warn('map', e); this.say('The map could not be loaded.'); return; }
    if (this.open || this.helping) return;
    this.guide(false); this.menu(false); this.big.show();
  }
  private menu(open = !document.body.classList.contains('menu')) { document.body.classList.toggle('menu', open); $('menu').setAttribute('aria-expanded', String(open)); if (open) this.guide(false); }
  /** Closes whatever lies over the street, and says whether there was anything. */
  shut() { const open = document.body.classList.contains('menu') || !$('guide').hidden; if (open) { this.menu(false); this.guide(false); } return open; }
  /** The address of the spot where the rider is. */
  spot() { return this.act.share(); }
  /** How much of the city this phone gets, for people who tell us about it. more: starts with everything again. */
  machine(text: string, eased: boolean, less: boolean, more: () => void) {
    $('machine').hidden = $('eased').hidden = !text;
    $('machine').querySelector('span')!.textContent = text;
    const b = $('machine').querySelector('button')!; b.hidden = !less; b.onclick = more;
    $('eased').textContent = eased ? text : '';
  }
  toggle(open: boolean, why = '') {
    if (open) { this.big?.close(); this.adding(false); }
    this.open = open;
    $('panel').hidden = !open;
    if (open) this.guide(false);
    // What lies behind the panel can not be reached with the keyboard.
    for (const id of ['view', 'hud', 'bar']) $(id).inert = open;
    this.act.opened(open);
    if (open) { const i = $<HTMLInputElement>('search'); i.value = ''; this.eager = false; this.results([]); this.hint(why); if (!phone) i.focus(); } else { this.seek?.abort(); clearTimeout(this.wait); $('view').focus(); }
  }
  private choose(p: Place) {
    this.toggle(false);
    if (p.result && this.act.at()?.world.pistes?.stops.includes(p.result)) { this.act.jump(p.result); return; }
    this.act.go({ name: p.name, lat: p.lat, lon: p.lon, cc: p.cc, look: p.look, exact: p.exact, town: p.town, result: p.result });
  }
  private hint(t: string) { $('hint').textContent = t; }
  private look(typed: string, wait = 250) {
    const text = typed.trim();
    clearTimeout(this.wait);
    this.seek?.abort();
    if (!text) { this.results([]); this.hint(''); return; }
    // First what is known here: well-known cities and whatever was found before. The rest of the world follows a moment later.
    const world = this.act.at()?.world;
    const runs = (world?.pistes?.stops ?? []).filter(s => fits(text, s.name)).sort((a,b) => fits(text,b.name)-fits(text,a.name)).slice(0, 4);
    const local = runs.map(s => ({ ...s, result: s, cc: world!.region.cc, detail: s.everyday! }));
    const have = join([...local, ...suggest(text)], this.heard.filter((p) => fits(text, p.name, p.detail)));
    this.results(have);
    this.hint('');
    // One letter says too little to ask the whole world about, unless the script needs no more.
    if (text.length < 2 && /^[\u0000-\u024f]$/.test(text)) { this.found = text; if (this.eager && have.length) this.choose(have[0]); return; }
    this.wait = window.setTimeout(async () => {
      const s = (this.seek = new AbortController());
      if (!have.length) this.hint('Searching…');
      try {
        const r = await search(text, s.signal);
        for (const p of r) if (!this.heard.some((o) => o.name === p.name && o.detail === p.detail)) this.heard.unshift(p);
        this.heard.length = Math.min(this.heard.length, 200);
        const fit = (p: Found) => +(fits(text, p.name, p.detail) > 0), list = join([...local, ...suggest(text)], [...r].sort((a, b) => fit(b) - fit(a))), at = this.at < 0 ? null : this.picks[this.at];
        this.results(list);
        if (at) { this.at = list.findIndex((p) => p.name === at.name && p.lat === at.lat); this.mark(); }
        this.found = text;
        if (this.eager && list.length) { this.choose(list[0]); return; }
        this.hint(list.length ? '' : 'Nothing found. Try the city together with its country.');
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
        this.found = text;
        if (this.eager && have.length) { this.choose(have[0]); return; }
        this.hint(have.length ? '' : 'The search is not answering. Pick a city below, or enter coordinates like 47.61, -122.33.');
      }
    }, wait);
  }
  private results(list: (Place & { detail?: string })[]) {
    this.picks = list; this.at = -1; this.found = '';
    $('results').replaceChildren(...list.map((p) => this.row(p.name, p.detail ?? '', 'pin', () => this.choose(p))));
    $('popular').hidden = list.length > 0;
  }
  private mark() { [...$('results').querySelectorAll('.row')].forEach((b, i) => { b.classList.toggle('on', i === this.at); if (i === this.at) b.scrollIntoView({ block: 'nearest' }); }); }

  city(p: Place) {
    document.title = `${p.name} by bike · Jetpack City`;
    $('title').textContent = $('cityname').textContent = p.name;
    $('guidename').textContent = `Landmarks in ${p.name}`;
    this.guide(false);
  }
  /** Places to see: a list, null while it is on its way, 'none' when it could not be had. */
  places(list: Stop[] | null | 'none', own = false) { this.sights = list; $('guidefrom').hidden = own || !Array.isArray(list) || !list.length; if (!$('guide').hidden) this.fill(); }
  guide(open = !!$('guide').hidden) {
    if (open) { this.big?.close(); this.fill(); this.menu(false); }
    $('guide').hidden = !open;
    $('see').setAttribute('aria-expanded', String(open));
  }
  private fill() {
    const box = $('sights'), here = this.act.here(), list = this.sights;
    if (list === null) { box.replaceChildren(...Array.from({ length: 5 }, () => { const li = el('li', 'row ghost'), t = el('span'); t.append(el('i'), el('i')); li.append(el('span', 'tile'), t); return li; })); return; }
    if (list === 'none' || !list.length) {
      const p = el('li', 'empty', list === 'none' ? 'The list could not be loaded. ' : 'No well-known landmarks around here. Just ride and see.');
      if (list === 'none') { const b = el('button', '', 'Try again'); b.onclick = () => this.act.guide(); p.append(b); }
      box.replaceChildren(p);
      return;
    }
    const far = (s: Stop) => { if (!here) return ''; const m = distance(here, s), q = here.miles ? m / 1609.34 : m / 1000; return m < 60 ? 'Here' : `${q < 0.1 ? '< 0.1' : q < 10 ? q.toFixed(1) : Math.round(q)} ${here.miles ? 'mi' : 'km'}`; };
    const rows = list.map((s) => this.row(s.name, s.everyday ?? say(s.kind), ICONS[s.kind], () => { this.guide(false); $('view').focus(); this.act.jump(s); }, far(s)));
    const start = list.findIndex((s) => s.everyday);
    if (start >= 0) rows.splice(start, 0, el('li', 'everyday', 'Everyday'));
    box.replaceChildren(...rows);
  }

  cover(on: boolean, text = '') { $('cover').classList.toggle('gone', !on); if (on) this.status(text, 0.04); }
  /** What is going on while the city is built, and how far it is, from 0 to 1. */
  status(text: string, done?: number, failed = false) {
    if (text) $('status').textContent = text;
    if (done !== undefined) $('gauge').style.transform = `scaleX(${done})`;
    $('again').hidden = !failed; $('track').hidden = failed;
    document.body.classList.toggle('stuck', failed);
  }
  riding(on: boolean) { if (!on) { this.big?.close(true); this.how.close(); } else $('note').classList.remove('on'); document.body.classList.toggle('riding', on); }
  names(on: boolean) { $('names').setAttribute('aria-pressed', String(on)); $('tags').setAttribute('aria-checked', String(on)); }
  private onSkis = false;
  skiing(on: boolean, outside: boolean) {
    if (on === this.onSkis) return;
    this.onSkis = on; document.body.classList.toggle('skiing', on);
    for (const e of document.querySelectorAll<HTMLElement>('[data-ski]')) {
      e.dataset.bike ??= e.lastChild!.textContent!;
      e.lastChild!.textContent = on ? e.dataset.ski! : e.dataset.bike;
    }
    $('view').setAttribute('aria-label', on ? 'Skiing down the mountain' : 'The city from the saddle of a bike');
    this.view(outside); this.keys(true);
  }
  view(outside: boolean) { swap('seat', outside ? this.onSkis ? 'snow' : 'bike' : 'eye'); $('seat').setAttribute('aria-label', outside ? 'View: from behind' : this.onSkis ? 'View: on skis' : 'View: from the saddle'); }
  /** With the jetpack on, keys and buttons mean something else. */
  flying(on: boolean) {
    document.body.classList.toggle('aloft', on); $('pack').setAttribute('aria-pressed', String(on)); $('pack').setAttribute('aria-label', on ? 'Land' : 'Jetpack'); $('pack').dataset.tip = on ? 'Land' : 'Jetpack';
    $('fly').setAttribute('aria-label', on ? 'Land' : 'Jetpack'); $('fly').lastElementChild!.textContent = on ? 'Land' : 'Fly';
  }
  height(text: string) { const e = $('high'); if (e.textContent !== text) e.textContent = text; e.hidden = !text; }
  sound(muted: boolean) { swap('sound', muted ? 'mute' : 'sound'); $('sound').setAttribute('aria-pressed', String(!muted)); }
  season(available: boolean, snow: boolean) {
    const b = $('season');
    b.hidden = !available;
    b.dataset.tip = snow ? 'Switch to summer' : 'Switch to winter';
    b.setAttribute('aria-label', b.dataset.tip);
    b.querySelector('span')!.textContent = snow ? 'Winter' : 'Summer';
    swap('season', snow ? 'snow' : 'sun');
  }
  lightName(t: string) { $('light').querySelector('span')!.textContent = t; swap('light', SKIES[t] ?? 'sun'); }
  say(t: string, long = 3.2) { $('note').textContent = t; $('note').classList.add('on'); clearTimeout(this.note); this.note = window.setTimeout(() => $('note').classList.remove('on'), long * 1000); }
  /** The name of the place that you have come to, for a few seconds. */
  arrive(name: string, more: string) {
    const [a, b] = $('arrive').children;
    a.textContent = name; b.textContent = more;
    $('arrive').classList.add('on');
    clearTimeout(this.hello);
    this.hello = window.setTimeout(() => $('arrive').classList.remove('on'), 4200);
  }
  keys(on: boolean) { if (on !== this.taught) { this.taught = on; this.line(); } }
  private taught = true; private asked = false; private help = 0; private waved = { t: 0, x: 0, y: 0, dx: 0, dy: 0, way: 0, turns: 0 };
  private line() { $('keys').classList.toggle('gone', !this.taught && !this.asked); }

  hud(street: string, detail: string, speed: string, unit: string) {
    const set = (id: string, t: string) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
    set('street', street); $('street').hidden = !street; set('detail', detail); set('speed', speed); set('unit', unit);
  }

  /** The round map: the rider in the middle, the way ahead up. The ring around it is the compass. */
  drawMap(world: World, x: number, z: number, yaw: number) {
    const c = this.map, g = c.getContext('2d')!, dpr = Math.min(2, devicePixelRatio || 1), all = Math.round(c.clientWidth * dpr), band = Math.round(all * 0.125), s = all - 2 * band;
    if (!all) return;
    if (c.width !== all) c.width = c.height = all;
    const k = s / 460;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, all, all);
    g.save(); g.beginPath(); g.arc(all / 2, all / 2, s / 2, 0, 7); g.clip();
    g.fillStyle = '#eceeec'; g.fillRect(0, 0, all, all);
    g.translate(all / 2, band + s * 0.6); g.rotate(-yaw); g.scale(k, k);
    const [cx, cy] = tileAt(world.origin, x, z);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const t = world.tiles.get(`${cx + i}/${cy + j}`)?.data;
      if (t?.map) g.drawImage(t.map, t.x - x, t.z - z, t.size + 0.5, t.size + 0.5);
    }
    // Sights are dots; one that lies beyond the rim sits on it.
    g.setTransform(1, 0, 0, 1, all / 2, band + s * 0.6);
    if (Array.isArray(this.sights)) for (const p of this.sights) {
      const [a, b] = toLocal(world.origin, p.lat, p.lon), dx = (a - x) * k, dz = (b - z) * k, u = dx * Math.cos(yaw) + dz * Math.sin(yaw), v = dz * Math.cos(yaw) - dx * Math.sin(yaw);
      if (Math.hypot(dx, dz) > s * 4) continue;
      let px = u, py = v + s * 0.1; // from the middle of the circle
      const d = Math.hypot(px, py), rim = s / 2 - 5 * dpr, out = d > rim;
      if (out) { px *= rim / d; py *= rim / d; }
      g.beginPath(); g.arc(px, py - s * 0.1, (out ? 2.2 : 3.4) * dpr, 0, 7);
      g.fillStyle = '#e0562f'; g.strokeStyle = '#fff'; g.lineWidth = 1.5 * dpr; g.stroke(); g.fill();
    }
    const r = s * 0.062;
    g.beginPath(); g.moveTo(0, -r * 1.25); g.lineTo(r * 0.85, r); g.lineTo(0, r * 0.5); g.lineTo(-r * 0.85, r); g.closePath();
    g.fillStyle = '#14181f'; g.strokeStyle = '#fff'; g.lineWidth = 2.2 * dpr; g.lineJoin = 'round'; g.stroke(); g.fill();
    g.restore();
    g.setTransform(1, 0, 0, 1, all / 2, all / 2);
    g.beginPath(); g.arc(0, 0, all / 2, 0, 7); g.arc(0, 0, s / 2, 0, 7, true); g.fillStyle = 'rgb(20 26 36 / .84)'; g.fill();
    g.beginPath(); g.arc(0, 0, s / 2, 0, 7); g.strokeStyle = '#fff'; g.lineWidth = 1.5 * dpr; g.stroke();
    // The letters turn with the city but stay upright.
    const mid = s / 2 + band * 0.53;
    g.font = `700 ${band * 0.82}px system-ui, -apple-system, "Segoe UI", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 1.3 * dpr;
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12 - yaw, u = Math.sin(a), v = -Math.cos(a);
      if (i % 6 === 0) { g.fillStyle = i ? '#fff' : '#ff8a5c'; g.fillText('NESW'[i / 6], u * mid, v * mid + band * 0.05); continue; }
      const l = band * (i % 3 ? 0.13 : 0.24);
      g.strokeStyle = i % 3 ? 'rgb(255 255 255 / .42)' : 'rgb(255 255 255 / .8)';
      g.beginPath(); g.moveTo(u * (mid - l), v * (mid - l)); g.lineTo(u * (mid + l), v * (mid + l)); g.stroke();
    }
  }
}
