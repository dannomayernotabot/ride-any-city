import { tileAt } from './shared/geo';
import { CITIES, search, stopsNear, type Place, type Stop } from './places';
import type { World } from './world';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };

export interface Actions { go(p: Place): void; jump(s: Stop): void; light(): void; mute(): boolean; share(): string; reset(): void; opened(open: boolean): void }

export class Ui {
  open = false;
  private map = $<HTMLCanvasElement>('map'); private note = 0; private wait = 0; private seek: AbortController | null = null; private picks: Place[] = []; private at = -1;

  constructor(private act: Actions) {
    $('where').onclick = () => this.toggle(true);
    $('close').onclick = () => this.toggle(false);
    $('light').onclick = () => act.light();
    $('sound').onclick = () => this.sound(act.mute());
    $('back').onclick = () => act.reset();
    $('share').onclick = () => {
      const url = act.share();
      navigator.clipboard?.writeText(url).then(() => this.say('Link copied. It opens on this exact spot.'), () => this.say(url));
    };
    $('panel').onclick = (e) => { if (e.target === $('panel')) this.toggle(false); };
    const input = $<HTMLInputElement>('search');
    input.oninput = () => this.look(input.value);
    $<HTMLFormElement>('form').onsubmit = (e) => { e.preventDefault(); const p = this.picks[Math.max(0, this.at)]; if (p) this.choose(p); };
    input.onkeydown = (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      this.at = (this.at + (e.key === 'ArrowDown' ? 1 : -1) + this.picks.length) % Math.max(1, this.picks.length);
      this.mark();
    };
    for (const c of CITIES) { const b = el('button', 'chip', c.name); b.type = 'button'; b.onclick = () => this.choose(c); $('cities').append(b); }
  }

  toggle(open: boolean) {
    this.open = open;
    $('panel').hidden = !open;
    this.act.opened(open);
    if (open) { const i = $<HTMLInputElement>('search'); i.value = ''; this.results([]); this.hint('Try your own street.'); i.focus(); } else (document.activeElement as HTMLElement | null)?.blur();
  }
  private choose(p: Place) { this.toggle(false); this.act.go({ name: p.name, lat: p.lat, lon: p.lon, cc: p.cc, look: p.look }); }
  private hint(t: string) { $('hint').textContent = t; }
  private look(text: string) {
    clearTimeout(this.wait);
    this.seek?.abort();
    if (text.trim().length < 2) { this.results([]); this.hint('Try your own street.'); return; }
    this.wait = window.setTimeout(async () => {
      const s = (this.seek = new AbortController());
      this.hint('Searching…');
      try {
        const r = await search(text.trim(), s.signal);
        this.results(r);
        this.hint(r.length ? '' : 'Nothing found. Try the city together with its country.');
      } catch (e) { if ((e as Error).name !== 'AbortError') { this.results([]); this.hint('The search is not answering. Pick a city below, or enter coordinates like 47.61, -122.33.'); } }
    }, 280);
  }
  private results(list: (Place & { detail?: string })[]) {
    this.picks = list; this.at = -1;
    $('results').replaceChildren(...list.map((p) => {
      const li = el('li'), b = el('button', 'result');
      b.type = 'button';
      b.append(el('strong', '', p.name), el('span', '', p.detail ?? ''));
      b.onclick = () => this.choose(p);
      li.append(b);
      return li;
    }));
  }
  private mark() { [...$('results').querySelectorAll('.result')].forEach((b, i) => b.classList.toggle('on', i === this.at)); }

  city(p: Place) {
    document.title = `${p.name} by bike · Ride Any City`;
    $('title').textContent = p.name;
    const stops = stopsNear(p.lat, p.lon);
    $('stops').hidden = !stops.length;
    $('stoplist').replaceChildren(...stops.map((s) => { const b = el('button', 'chip', s.name); b.type = 'button'; b.onclick = () => { this.toggle(false); this.act.jump(s); }; return b; }));
  }
  cover(on: boolean, text = '') { $('cover').classList.toggle('gone', !on); $('status').textContent = text; }
  status(text: string) { $('status').textContent = text; }
  riding(on: boolean) { document.body.classList.toggle('riding', on); }
  sound(muted: boolean) { $('sound').textContent = muted ? 'Sound off' : 'Sound on'; $('sound').setAttribute('aria-pressed', String(!muted)); }
  lightName(t: string) { $('light').textContent = t; }
  say(t: string, long = 3.2) { $('note').textContent = t; $('note').classList.add('on'); clearTimeout(this.note); this.note = window.setTimeout(() => $('note').classList.remove('on'), long * 1000); }
  keys(on: boolean) { $('keys').classList.toggle('gone', !on); }

  hud(street: string, detail: string, speed: string, unit: string) {
    const set = (id: string, t: string) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
    set('street', street); $('street').hidden = !street; set('detail', detail); set('speed', speed); set('unit', unit);
  }

  /** The round map: the rider in the middle, the way ahead up. */
  drawMap(world: World, x: number, z: number, yaw: number) {
    const c = this.map, g = c.getContext('2d')!, dpr = Math.min(2, devicePixelRatio || 1), s = c.clientWidth * dpr;
    if (!s) return;
    if (c.width !== s) c.width = c.height = s;
    const k = s / 460;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#ece8df'; g.fillRect(0, 0, s, s);
    g.translate(s / 2, s * 0.62); g.rotate(-yaw); g.scale(k, k);
    const [cx, cy] = tileAt(world.origin, x, z);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const t = world.tiles.get(`${cx + i}/${cy + j}`)?.data;
      if (t?.map) g.drawImage(t.map, t.x - x, t.z - z, t.size + 0.5, t.size + 0.5);
    }
    g.setTransform(1, 0, 0, 1, s / 2, s * 0.62);
    const r = s * 0.075;
    g.beginPath(); g.moveTo(0, -r * 1.25); g.lineTo(r * 0.85, r); g.lineTo(0, r * 0.5); g.lineTo(-r * 0.85, r); g.closePath();
    g.fillStyle = '#0c5a3c'; g.strokeStyle = '#fff'; g.lineWidth = 2.5 * dpr; g.lineJoin = 'round'; g.stroke(); g.fill();
  }
}
