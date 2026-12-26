export function outerRight(sign) {
    return (sign.outer ?? sign.arrow) === 'right';
}
const cities = {
    'san-francisco': ['san francisco', 'sf'],
    'new-york': ['new york', 'new york city', 'nyc', 'manhattan', 'brooklyn', 'queens', 'bronx', 'staten island'],
    'los-angeles': ['los angeles', 'la'],
    london: ['london', 'city of london', 'westminster'],
    'new-orleans': ['french quarter', 'vieux carre', 'new orleans french quarter'],
    korea: ['seoul', '서울', '서울특별시', 'busan', 'incheon', 'gimpo', 'south korea', 'korea'],
    paris: ['paris'],
    berlin: ['berlin'],
    tokyo: ['tokyo', '東京', '東京都'],
    'hong-kong': ['hong kong', '香港', 'kowloon'],
    waikiki: ['waikiki', 'honolulu waikiki'],
    chicago: ['chicago'],
};
const countries = {
    'san-francisco': 'us', 'new-york': 'us', 'los-angeles': 'us', 'new-orleans': 'us',
    chicago: 'us', waikiki: 'us', london: 'gb', korea: 'kr', paris: 'fr', berlin: 'de',
    tokyo: 'jp', 'hong-kong': 'hk',
};
// South, west, north, east. These are lookup hints, not municipal boundaries.
const boxes = {
    'san-francisco': [37.707, -122.52, 37.834, -122.35],
    'los-angeles': [33.70, -118.67, 34.34, -118.15],
    london: [51.28, -0.51, 51.69, 0.34],
    korea: [33.1, 126.1, 38.62, 129.7],
    paris: [48.81, 2.22, 48.91, 2.48],
    berlin: [52.33, 13.08, 52.68, 13.77],
    tokyo: [35.51, 139.55, 35.9, 139.93],
    'hong-kong': [22.15, 113.82, 22.56, 114.44],
    chicago: [41.64, -87.95, 42.03, -87.52],
};
// Follow the Hudson past Manhattan; keep Staten Island separate across the harbour.
const newYork = [
    [40.698, -74.023], [40.750, -74.011], [40.805, -73.982], [40.883, -73.929],
    [40.915, -73.910], [40.882, -73.782], [40.838, -73.765], [40.805, -73.790],
    [40.755, -73.700], [40.725, -73.730], [40.650, -73.725], [40.611, -73.765],
    [40.592, -73.740], [40.540, -73.945], [40.570, -74.015], [40.640, -74.045],
];
const statenIsland = [
    [40.496, -74.256], [40.550, -74.248], [40.640, -74.205], [40.650, -74.085],
    [40.603, -74.047], [40.545, -74.118], [40.500, -74.222],
];
// Canal, Rampart, Esplanade and the bend of the Mississippi.
const quarter = [
    [29.9490, -90.0624], [29.9569, -90.0730], [29.9666, -90.0639],
    [29.9607, -90.0547], [29.9564, -90.0592], [29.9523, -90.0614],
];
const waikiki = [
    [21.2825, -157.841], [21.2891, -157.835], [21.2838, -157.823],
    [21.2748, -157.813], [21.2664, -157.822], [21.2759, -157.834],
];
function inside(lat, lon, polygon) {
    let hit = false;
    let [y, x] = polygon[polygon.length - 1];
    for (const [v, u] of polygon) {
        if ((v > lat) !== (y > lat) && lon < (x - u) * (lat - v) / (y - v) + u)
            hit = !hit;
        y = v;
        x = u;
    }
    return hit;
}
function key(text = '') {
    return text.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC')
        .toLowerCase().replace(/[-_,.\s]+/g, ' ').trim();
}
function localStyle(place, lat, lon) {
    if (lat !== undefined && lon !== undefined) {
        if (inside(lat, lon, quarter))
            return 'new-orleans';
        if (inside(lat, lon, waikiki))
            return 'waikiki';
        if (inside(lat, lon, newYork) || inside(lat, lon, statenIsland))
            return 'new-york';
        if (cities['new-york'].includes(place))
            return;
        if (['new orleans', 'nola', 'honolulu', ...cities['new-orleans'], ...cities.waikiki].includes(place))
            return;
        for (const id of Object.keys(boxes)) {
            const [s, w, n, e] = boxes[id];
            if (lat >= s && lat <= n && lon >= w && lon <= e)
                return id;
        }
    }
    return Object.keys(cities).find(id => cities[id].includes(place));
}
export function styleFor({ city, country, lat, lon }) {
    const id = localStyle(key(city), lat, lon);
    const code = key(country);
    if (!code)
        return id;
    if (['kr', 'kor', 'korea', 'south korea', 'republic of korea', '대한민국'].includes(code)) {
        return !id || id === 'korea' ? 'korea' : undefined;
    }
    return id && countries[id] === code ? id : undefined;
}
const directions = { NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W' };
const endings = {
    ST: ['STREET', 'ST'], AVE: ['AVENUE', 'AVE', 'AV'], BLVD: ['BOULEVARD', 'BLVD', 'BL'],
    DR: ['DRIVE', 'DR'], RD: ['ROAD', 'RD'], LN: ['LANE', 'LN'], WAY: ['WAY'],
    PLAZA: ['PLAZA', 'PLZ'], TER: ['TERRACE', 'TER', 'TERR'], CT: ['COURT', 'CT'],
    PL: ['PLACE', 'PL'], ALY: ['ALLEY', 'ALY'], HWY: ['HIGHWAY', 'HWY'],
    PKWY: ['PARKWAY', 'PKWY'], CIR: ['CIRCLE', 'CIR'], SQ: ['SQUARE', 'SQ'],
};
export function abbreviate(style, input) {
    let name = input.normalize('NFC').trim().replace(/\s+/g, ' ');
    let prefix = '', suffix = '';
    if (['san-francisco', 'new-york', 'los-angeles', 'chicago', 'waikiki', 'new-orleans'].includes(style)) {
        const words = name.split(' ');
        const last = words[words.length - 1].toUpperCase().replace(/\.$/, '');
        const type = Object.entries(endings).find(([, list]) => list.includes(last))?.[0];
        const quarterType = type === 'ST' || (type === 'AVE' && /^(Orleans|Ursulines) /i.test(name));
        if (words.length > 1 && type && (style !== 'new-orleans' || quarterType)) {
            words.pop();
            suffix = type;
        }
        name = words.join(' ');
    }
    switch (style) {
        case 'san-francisco':
            if (suffix === 'ST' || (suffix === 'AVE' && !/\b\d+(?:st|nd|rd|th)?$/i.test(name)))
                suffix = '';
            name = [name.toUpperCase(), suffix].filter(Boolean).join(' ');
            suffix = '';
            break;
        case 'new-york':
        case 'chicago': {
            name = name.toUpperCase().replace(/^(NORTH|SOUTH|EAST|WEST)(?= )/, d => directions[d]);
            if (style === 'new-york') {
                name = name.replace(/\b(\d+)(ST|ND|RD|TH)\b/g, '$1');
                if (suffix === 'AVE')
                    suffix = 'AV';
            }
            else if (/^[NSEW]\.? /.test(name)) {
                prefix = name[0];
                name = name.slice(name.indexOf(' ') + 1);
            }
            break;
        }
        case 'los-angeles':
            name = name.replace(/^(North|South|East|West)(?= )/i, d => directions[d.toUpperCase()]);
            if (suffix === 'BLVD')
                suffix = 'BL';
            if (suffix === 'AVE')
                suffix = 'AV';
            suffix = suffix.slice(0, 1) + suffix.slice(1).toLowerCase();
            break;
        case 'waikiki':
            name = name.toUpperCase();
            if (suffix === 'AVE')
                suffix = 'AV';
            break;
        case 'new-orleans':
            if (name === name.toUpperCase() || name === name.toLowerCase()) {
                name = name.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
            }
            name = name.replace(/^(?:st\.?|saint) /i, 'St. ').replace(/^(?:gov\.?|governor) Nicholls$/i, 'Gov. Nicholls');
            suffix = '';
            break;
        case 'paris':
        case 'london':
            name = name.toUpperCase();
    }
    return { name, prefix, suffix };
}
export const frenchNames = new Map([
    ['barracks', { name: 'Rue du Quartier', source: 'https://vcs.hnoc.org/property_info.php?lot=22867' }],
    ['bienville', { name: 'Rue Bienville', source: 'https://vcs.hnoc.org/property_info.php?lot=11254' }],
    ['bourbon', { name: 'Rue Bourbon', source: 'https://commons.wikimedia.org/wiki/File:Rue_Bourbon_street.jpg' }],
    ['burgundy', { name: 'Rue Bourgogne', source: 'https://vcs.hnoc.org/property_info.php?lot=19101' }],
    ['canal', { name: 'Rue du Canal', source: 'https://en.wikipedia.org/wiki/Canal_Street,_New_Orleans' }],
    ['chartres', { name: 'Rue de Chartres', source: 'https://vcs.hnoc.org/property_info.php?lot=18488' }],
    ['conti', { name: 'Rue Conti', source: 'https://vcs.hnoc.org/property_info.php?lot=11263-01' }],
    ['dauphine', { name: 'Rue Dauphine', source: 'https://vcs.hnoc.org/property_info.php?lot=18885' }],
    ['decatur', { name: 'Rue de la Levée', source: 'https://vcs.hnoc.org/property_info.php?lot=18432' }],
    ['dumaine', { name: 'Rue Dumaine', source: 'https://vcs.hnoc.org/property_info.php?lot=18589' }],
    ['gov. nicholls', { name: 'Rue de l’Hôpital', source: 'https://vcs.hnoc.org/property_info.php?lot=23155-30' }],
    ['iberville', { name: 'Rue de la Douane', source: 'https://vcs.hnoc.org/property_info.php?lot=11535' }],
    ['orleans', { name: 'Rue d’Orléans', source: 'https://vcs.hnoc.org/property_info.php?lot=18916' }],
    ['royal', { name: 'Rue Royale', source: 'https://vcs.hnoc.org/property_info.php?lot=11263-01' }],
    ['st. ann', { name: 'Rue Ste. Anne', source: 'https://vcs.hnoc.org/property_info.php?cotpage=2&lot=18519' }],
    ['st. louis', { name: 'Rue St. Louis', source: 'https://vcs.hnoc.org/property_info.php?lot=18707' }],
    ['st. peter', { name: 'Rue St. Pierre', source: 'https://vcs.hnoc.org/property_info.php?lot=18673' }],
    ['st. philip', { name: 'Rue St. Philippe', source: 'https://vcs.hnoc.org/property_info.php?lot=22928-01' }],
    ['toulouse', { name: 'Rue Toulouse', source: 'https://vcs.hnoc.org/property_info.php?lot=19021' }],
    ['ursulines', { name: 'Rue des Ursulines', source: 'https://vcs.hnoc.org/property_info.php?lot=22981' }],
]);
