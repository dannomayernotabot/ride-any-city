import { fits, plain } from './cities';
import { ICONS, say } from './guide';
import { around, type Nearby, type Stop } from './places';
import { distance } from './shared/geo';

// The search on the large map: type the name of a place in this city, pick it, and the map takes you there.

export interface SearchActs {
  sights(): Stop[] | null; here(): { lat: number; lon: number; miles: boolean } | null;
  /** Over to a place that was picked. */ visit(s: Stop): void;
  /** Looks for the same text among all the cities of the world. */ world(text: string): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
function icon(name: string) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', `#i-${name}`); s.setAttribute('aria-hidden', 'true'); s.append(u);
  return s;
}
/** "dicks" finds Dick’s as well. */
const tight = (s: string) => plain(s).replace(/ /g, '');
const MOST = 7;
/** Of the shops of one chain the nearest comes first. Everything else stays in its place. */
function nearest(list: Nearby[], here: { lat: number; lon: number }) {
  const chain = (p: Nearby) => tight(p.name.split(/ [-–] /)[0]), first = list.length ? chain(list[0]) : '', same = list.filter((p) => chain(p) === first).sort((a, b) => distance(here, a) - distance(here, b));
  return list.map((p) => (chain(p) === first ? same.shift()! : p));
}

export class MapSearch {
  readonly box = el('form', 'find');
  private input = el('input'); private clear = el('button', 'wipe'); private list = el('div', 'found'); private rows = el('ul'); private note = el('p');
  private picks: Nearby[] = []; private at = -1; /** What the picks belong to, once the whole answer is there. */ private found = '';
  /** Enter was pressed before the answer came. */ private eager = false;
  private wait = 0; private asked: AbortController | null = null;

  /** reach: how far away a place may be, in metres. */
  constructor(private act: SearchActs, private reach: number) {
    const { box, input, clear, list, rows, note } = this;
    box.setAttribute('role', 'search');
    Object.assign(input, { type: 'search', placeholder: 'Your old street, school, favorite place…', autocomplete: 'off', spellcheck: false, enterKeyHint: 'go' });
    input.setAttribute('aria-label', 'Search a place or address in this city');
    clear.type = 'button'; clear.setAttribute('aria-label', 'Clear the search'); clear.append(icon('close')); clear.hidden = list.hidden = true;
    note.setAttribute('role', 'status');
    list.append(note, rows); box.append(icon('search'), input, clear, list);
    // The ride and the map have their own ideas about these keys.
    box.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || input.value) e.stopPropagation(); });
    input.oninput = () => { this.eager = false; this.look(250); };
    // What is still there from the last time is in nobody's way.
    input.onfocus = () => { if (input.value.trim()) { input.select(); this.show(true); } };
    input.onkeydown = (e) => {
      if (e.key === 'Escape' && input.value) { e.preventDefault(); this.reset(); input.focus(); return; }
      if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || !this.picks.length) return;
      e.preventDefault();
      this.at = (this.at + (e.key === 'ArrowDown' ? 1 : -1) + this.picks.length) % this.picks.length;
      this.mark();
    };
    clear.onclick = () => { this.reset(); input.focus(); };
    box.onsubmit = (e) => {
      e.preventDefault();
      const text = input.value.trim(), p = this.picks[Math.max(0, this.at)];
      if (p && (this.at >= 0 || this.found === text || fits(text, p.name) > 2)) this.choose(p);
      else if (text && this.found !== text) { this.eager = true; this.look(0); }
    };
    // The keyboard of a phone covers the lower half.
    visualViewport?.addEventListener('resize', this.room);
  }

  /** Something is being looked for: a tap beside it only ends that. */
  get open() { return !this.list.hidden || (document.activeElement === this.input && matchMedia('(pointer: coarse)').matches); }
  focus() { this.input.focus(); }
  /** Back to the map, with the text still there. */
  rest() { this.input.blur(); this.show(false); }
  reset() { this.halt(); this.input.value = ''; this.fill([]); this.note.textContent = ''; this.show(false); }
  private halt() { clearTimeout(this.wait); this.asked?.abort(); this.eager = false; }
  private show(on: boolean) { this.list.hidden = !on; this.clear.hidden = !this.input.value; this.box.classList.toggle('open', on); if (on) this.room(); }
  private room = () => { if (!this.list.hidden) this.list.style.maxHeight = `${Math.max(120, (visualViewport?.height ?? innerHeight) - this.list.getBoundingClientRect().top - 12)}px`; };

  private look(wait: number) {
    const text = this.input.value.trim(), t = tight(text), here = this.act.here();
    clearTimeout(this.wait); this.asked?.abort();
    if (!text || !here) { this.fill([]); this.note.textContent = ''; this.show(false); return; }
    // The landmarks are known already. Everything else follows a moment later.
    const known = (this.act.sights() ?? []).map((s) => ({ s, fit: fits(text, s.name, s.everyday ?? say(s.kind)) || +(t.length > 2 && tight(s.name).includes(t)) }))
      .filter((o) => o.fit).sort((a, b) => b.fit - a.fit).slice(0, 4).map(({ s }): Nearby => ({ ...s, detail: s.everyday ?? say(s.kind) }));
    this.fill(known); this.note.textContent = ''; this.show(true);
    // One letter says too little to ask about, unless the script needs no more.
    if (text.length < 2 && /^[\u0000-\u024f]$/.test(text)) { this.found = text; return; }
    if (!known.length) this.note.textContent = 'Searching…';
    this.wait = window.setTimeout(async () => {
      const s = (this.asked = new AbortController()), at = this.at < 0 ? null : this.picks[this.at];
      try {
        const more = await around(text, here, this.reach, s.signal), all = [...known];
        for (const m of more) {
          const match = all.find((o) => tight(o.name) === tight(m.name) && distance(o, m) < 700);
          if (!match) all.push(m);
          else if (!match.site && match.look === undefined && distance(match, m) < 100) match.site = m.site;
        }
        this.fill(nearest(all, here).slice(0, MOST));
        if (at) { this.at = this.picks.indexOf(at); this.mark(); }
        this.note.textContent = all.length ? '' : 'Nothing found around here.';
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
        this.note.textContent = known.length ? '' : 'The search is not answering. You can still pick a point on the map.';
      }
      this.found = text;
      if (this.eager && this.picks.length) this.choose(this.picks[0]);
    }, wait);
  }
  private fill(picks: Nearby[]) {
    const here = this.act.here(), text = this.input.value.trim();
    const far = (s: Stop) => { if (!here) return ''; const m = distance(here, s), q = here.miles ? m / 1609.34 : m / 1000; return m < 60 ? 'Here' : `${q < 0.1 ? '< 0.1' : q < 10 ? q.toFixed(1) : Math.round(q)} ${here.miles ? 'mi' : 'km'}`; };
    this.picks = picks; this.at = -1; this.found = '';
    this.rows.replaceChildren(...picks.map((p) => this.row(p.name, p.detail, ICONS[p.kind], () => this.choose(p), far(p))));
    if (text.length > 1) this.rows.append(this.row(`Search “${text}” everywhere`, 'Any city in the world', 'search', () => { this.reset(); this.act.world(text); }));
  }
  private row(name: string, more: string, picture: string, pick: () => void, end = '') {
    const li = el('li'), b = el('button', 'row'), tile = el('span', 'tile'), text = el('span');
    b.type = 'button'; tile.append(icon(picture)); text.append(el('strong', '', name), el('small', '', more)); b.append(tile, text);
    if (end) b.append(el('em', '', end));
    b.onclick = pick; li.append(b);
    return li;
  }
  private mark() { [...this.rows.querySelectorAll('.row')].forEach((b, i) => { b.classList.toggle('on', i === this.at); if (i === this.at) b.scrollIntoView({ block: 'nearest' }); }); }
  private choose(p: Nearby) {
    this.halt(); this.input.value = p.name; this.rest();
    const { detail: _, ...stop } = p;
    if (stop.look === undefined) stop.site ??= { shop: false };
    this.act.visit(stop);
  }
}
