// Turns Seattle's open data into what the game needs for buses and trams: transit.json and stops.json in src/assets/seattle.
// Take signals.ndjson (Traffic Signal Assemblies (Active)) and signs.ndjson (SDOT Street Signs) from data-seattlecitygis.opendata.arcgis.com, then: node tools/seattle/transit.mjs <folder>
// City of Seattle open data, published for public access and use, no formal licence stated. Nothing here comes from King County, and it has to stay that way: their stops and wires may not be sold on.
// The lines are written down here as the corners they pass. Between two corners they follow the street.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const from = process.argv[2], to = 'src/assets/seattle', rows = (f) => readFileSync(`${from}/${f}.ndjson`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const words = (s) => s.trim().split(/\s+/).join(' ');
const corners = rows('signals').map(({ attributes: a, geometry: g }) => ({ name: words(a.UNITDESC ?? '').split(' AND '), at: g.points[0] }));
/** "3RD AVE|PIKE ST": where these two streets cross. The second name may be cut short. Also takes a plain pair of numbers. */
const corner = (q) => {
  if (typeof q !== 'string') return [q[1], q[0]];
  const [a, b] = q.split('|'), hit = corners.find(({ name: [x, y = ''] }) => (x === a && y.startsWith(b)) || (y === a && x.startsWith(b)) || (x.startsWith(a) && y === b) || (y.startsWith(a) && x === b));
  if (!hit) throw new Error(`no corner ${q}`);
  return hit.at;
};
// Keep shared corners identical so several lines can hang from one pair of wires. Extra bends follow the OpenStreetMap road centrelines.
const PINE = [47.61069, -122.33868], back = (l) => [...l].reverse(), THIRD = ['3RD AVE|BROAD ST', '3RD AVE|BATTERY ST', '3RD AVE|VIRGINIA ST', '3RD AVE|STEWART ST', PINE, '3RD AVE|PIKE ST', '3RD AVE|SENECA ST', '3RD AVE|JAMES ST', '3RD AVE|YESLER WAY', '3RD AVE S|S JACKSON ST'], until = (k) => THIRD.slice(0, THIRD.findIndex((c) => typeof c === 'string' && c.includes(k)) + 1), since = (k) => THIRD.slice(THIRD.findIndex((c) => typeof c === 'string' && c.includes(k)));
const VIA_PINE = ['3RD AVE|PIKE ST', PINE, '9TH AVE|PINE ST', [47.61523, -122.3279], 'BROADWAY|E PINE ST'];
const HILL = ['QUEEN ANNE AVE N|THOMAS ST', 'MERCER ST|QUEEN ANNE AVE N', 'QUEEN ANNE AVE N|W ROY ST', 'HIGHLAND DR|QUEEN ANNE AVE N', [47.63217, -122.35662], [47.63232, -122.35696], [47.6391, -122.35696]], BRIDGE = ['EASTLAKE AVE E|HARVARD AVE E', 'EASTLAKE AVE E|FUHRMAN AVE E', 'EASTLAKE AVE NE|ROOSEVELT WAY NE'];
/** kind: trolley (on wires), rapid (red), tram, train. */
const LINES = [
  { id: '7', to: 'RAINIER BEACH', kind: 'trolley', at: [...since('VIRGINIA'), '12TH AVE S|S JACKSON ST', [47.5993, -122.3146], 'RAINIER AVE S|S DEARBORN ST', '23RD AVE S|RAINIER AVE S', 'M L KING JR WAY S|RAINIER AVE S', 'RAINIER AVE S|S GENESEE', 'RAINIER AVE S|S EDMUNDS ST', 'RAINIER AVE S|S ORCAS ST', 'RAINIER AVE S|S HOLLY ST', 'RAINIER AVE S|S HENDERSON ST'] },
  { id: '36', to: 'BEACON HILL', kind: 'trolley', at: [...since('VIRGINIA'), '12TH AVE S|S JACKSON ST', '12TH AVE S|S WELLER ST', '15TH AVE S|BEACON AVE S', 'BEACON AVE S|S MCCLELLAN ST', 'BEACON AVE S|S HANFORD ST', 'BEACON AVE S|S SPOKANE ST', 'BEACON ER AVE S|S COLUMBIAN WAY', 'BEACON WR AVE S|S GRAHAM ST', 'BEACON WR AVE S|S MYRTLE ST'] },
  { id: '14', to: 'MOUNT BAKER', kind: 'trolley', at: [...since('PIKE'), '12TH AVE S|S JACKSON ST', '20TH AVE S|S JACKSON ST', '23RD AVE S|S JACKSON ST', 'M L KING JR WAY S|S JACKSON ST', [47.5991, -122.2925]] },
  { id: '13', to: 'QUEEN ANNE', kind: 'trolley', at: [...back(until('SENECA')), '1ST AVE|BROAD ST', ...HILL, [47.6391, -122.3609], [47.6500, -122.3609]] },
  { id: '2', to: 'MADRONA PARK', kind: 'trolley', at: [...back(HILL), '1ST AVE|BROAD ST', ...until('SENECA'), 'BROADWAY|E UNION ST', '14TH AVE|E UNION ST', '23RD AVE|E UNION ST', 'M L KING JR WAY|E UNION ST', [47.6129, -122.2893]] },
  { id: '3', to: 'FIRST HILL', kind: 'trolley', at: ['5TH AVE N|MERCER ST', '5TH AVE N|BROAD ST', ...until('JAMES'), '6TH AVE|JAMES ST', '9TH AVE|JAMES ST', 'BROADWAY|JEFFERSON ST', '12TH AVE|E JEFFERSON ST', '23RD AVE|E JEFFERSON ST'] },
  { id: '10', to: 'CAPITOL HILL', kind: 'trolley', at: [...VIA_PINE, [47.61525, -122.3128], '15TH AVE E|E THOMAS', '15TH AVE E|E REPUBLICAN', [47.6324, -122.3127]] },
  { id: '49', to: 'UNIVERSITY DIST', kind: 'trolley', at: ['3RD AVE|SENECA ST', '3RD AVE|PIKE ST', [47.61391, -122.32782], [47.61409, -122.32083], 'BROADWAY|E PINE ST', 'BROADWAY|E DENNY WAY', 'BROADWAY E|E REPUBLICAN ST', 'BROADWAY E|E ROY', [47.6393, -122.3202], 'BROADWAY E|E ROANOKE ST', ...BRIDGE] },
  { id: '49', to: 'DOWNTOWN', kind: 'trolley', at: ['BROADWAY|E DENNY WAY', ...back(VIA_PINE)] },
  { id: '44', to: 'BALLARD', kind: 'trolley', at: [[47.6613, -122.3131], 'MERIDIAN AVE N|N 45TH ST', 'WALLINGFORD AVE N|N 45TH ST', 'STONE WAY N|N 45TH ST', [47.6617, -122.3473], '3RD AVE NW|NW MARKET ST', '8TH AVE NW|NW MARKET ST', '15TH AVE NW|NW MARKET ST', '24TH AVE NW|NW MARKET ST', '28TH AVE NW|NW MARKET ST'] },
  { id: '70', to: 'UNIVERSITY DIST', kind: 'trolley', at: ['3RD AVE|SENECA ST', '3RD AVE|PIKE ST', PINE, '3RD AVE|STEWART ST', 'BOREN AVE|FAIRVIEW AVE', 'DENNY WAY|FAIRVIEW AVE', 'FAIRVIEW AVE N|MERCER ST', 'ALOHA ST|FAIRVIEW AVE N', 'EASTLAKE AVE E|FAIRVIEW AVE N', 'EASTLAKE AVE E|E LYNN ST', 'EASTLAKE AVE E|E HAMLIN ST', ...BRIDGE] },
  { id: 'D', to: 'BALLARD', kind: 'rapid', at: [...back(THIRD), '1ST AVE|BROAD ST', 'QUEEN ANNE AVE N|THOMAS ST', 'MERCER ST|QUEEN ANNE AVE N', [47.6245, -122.3654], [47.6385, -122.3762], '15TH AVE NW|NW MARKET ST', '15TH AVE NW|NW 85TH ST'] },
  { id: 'E', to: 'AURORA VILLAGE', kind: 'rapid', at: [...back(since('VIRGINIA')), '3RD AVE|WALL ST'] },
  { id: 'G', to: 'MADISON VALLEY', kind: 'rapid', at: ['3RD AVE|MADISON ST', '6TH AVE|MADISON ST', 'BOREN AVE|MADISON ST', 'BROADWAY|MADISON ST', '23RD AVE E|E MADISON ST'] },
  { id: 'SLU', to: 'SOUTH LAKE UNION', kind: 'tram', at: ['STEWART ST|WESTLAKE AVE', '7TH AVE|WESTLAKE AVE', 'DENNY WAY|WESTLAKE AVE', 'HARRISON ST|WESTLAKE AVE N', 'WESTLAKE AVE N|VALLEY ST', 'TERRY AVE N|VALLEY ST', 'FAIRVIEW AVE N|VALLEY', 'ALOHA ST|FAIRVIEW AVE N', 'FAIRVIEW AVE N|WARD ST'] },
  { id: 'FHS', to: 'CAPITOL HILL', kind: 'tram', at: ['OCCIDENTAL AVE S|S JACKSON ST', '5TH AVE S|S JACKSON ST', '12TH AVE S|S JACKSON ST', [47.5993, -122.3143], [47.6017, -122.3143], 'BROADWAY|YESLER WAY', 'BROADWAY|JEFFERSON ST', 'BROADWAY|MADISON ST', 'BROADWAY|E PINE ST', 'BROADWAY|E DENNY WAY'] },
  // Link runs in the open along the busway in SODO and in the middle of M L King Way.
  { id: '1', to: 'ANGLE LAKE', kind: 'train', at: [[47.5925, -122.3273], [47.5865, -122.3273], [47.5801, -122.3274]] },
  { id: '1', to: 'ANGLE LAKE', kind: 'train', at: ['ALASKA', 'ORCAS', 'GRAHAM', 'MYRTLE', 'OTHELLO', 'KENYON', 'CLOVERDALE', 'HENDERSON'].map((s) => `M L KING JR WR WAY S|S ${s} ST`) },
];
const lines = LINES.map(({ at, ...l }) => ({ ...l, at: at.map(corner).flatMap(([x, y]) => [+x.toFixed(5), +y.toFixed(5)]) }));

// A stop has several signs along the kerb. Those close together on one side of a street are one stop, and it is where the sign with the timetable stands.
const far = (a, b) => Math.hypot((a[0] - b[0]) * 75000, (a[1] - b[1]) * 111200), stops = [], first = (s) => (s.attributes.SIGNTYPE === 'R7-BUSI' ? 0 : 1);
for (const s of rows('signs').filter((q) => q.attributes.SIGNTYPE?.startsWith('R7-BUS') && q.geometry?.x).sort((a, b) => first(a) - first(b))) {
  const at = [s.geometry.x, s.geometry.y], key = words(s.attributes.UNITDESC).replace(/\(.*/, '');
  if (!stops.some((o) => far(o.at, at) < (o.key === key ? 60 : 14))) stops.push({ at, key });
}
mkdirSync(to, { recursive: true });
const text = JSON.stringify({ lines }), pins = JSON.stringify(stops.flatMap(({ at }) => [+at[0].toFixed(5), +at[1].toFixed(5)]));
writeFileSync(`${to}/transit.json`, text);
writeFileSync(`${to}/stops.json`, pins);
console.log(lines.length, 'lines', stops.length, 'stops', ((text.length + pins.length) / 1024).toFixed(0), 'KB');
for (const l of lines) { let d = 0; for (let i = 2; i < l.at.length; i += 2) d += far([l.at[i], l.at[i + 1]], [l.at[i - 2], l.at[i - 1]]); console.log(l.id, l.to, (d / 1000).toFixed(1), 'km', l.at.length / 2); }
