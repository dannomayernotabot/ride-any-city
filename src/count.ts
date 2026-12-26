import { CITIES, type Place } from './places';

// Counts visits on the official site: one short message to GoatCounter for the page and one for each city.
// No cookies and no outside code. It never says where in a city somebody rides or what they searched for.
// A copy of the game on another address counts nothing.
const SITES = ['dannomayernotabot.github.io', 'play.pedaljetcity.workers.dev'], told = new Set<string>();

function count(name: string, more: Record<string, string>) {
  if (!SITES.includes(location.hostname) || navigator.webdriver || told.has(name)) return;
  told.add(name);
  navigator.sendBeacon?.(`https://dannooo.goatcounter.com/count?${new URLSearchParams({ p: name, s: String(screen.width), rnd: Math.random().toString(36).slice(2, 7), ...more })}`);
}
export function countVisit() {
  const from = document.referrer.startsWith(location.origin) ? '' : document.referrer;
  count('/', { t: 'Jetpack City', ...(from ? { r: from } : {}) });
}
/** The name only for a city from our own list. */
export function countCity(p: Place) {
  count(CITIES.some((c) => c.name === p.name && c.cc === p.cc) ? p.name : 'Another place', { t: 'Rides started here', e: 'true' });
}
