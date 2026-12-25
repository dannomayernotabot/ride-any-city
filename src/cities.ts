import { CITIES, type Place } from './places';

export interface Found extends Place { detail: string }

// Name, country, state, latitude, longitude, other names. The best known come first: that is the order in which they are suggested.
// It is here so that the first letter already finds something. Everything else in the world comes from the search service.
const LIST = `New York|us|New York|40.7419|-73.9894|NYC,Manhattan
London|gb||51.5136|-0.1365|
Paris|fr||48.8567|2.3508|
Tokyo|jp||35.6812|139.7671|
Los Angeles|us|California|34.0505|-118.2487|LA
San Francisco|us|California|37.7885|-122.4075|SF
Chicago|us|Illinois|41.8819|-87.6278|
Seattle|us|Washington|47.6093|-122.3394|
Boston|us|Massachusetts|42.3580|-71.0605|
Detroit|us|Michigan|42.3316|-83.0466|
Rome|it||41.8986|12.4769|Roma
Berlin|de||52.5170|13.3889|
Barcelona|es||41.3870|2.1701|
Amsterdam|nl||52.3731|4.8926|
Miami|us|Florida|25.7743|-80.1937|
Washington|us|D.C.|38.8951|-77.0364|DC,District of Columbia
Denver|us|Colorado|39.7475|-104.9925|
Austin|us|Texas|30.2672|-97.7431|
Portland|us|Oregon|45.5189|-122.6794|
Philadelphia|us|Pennsylvania|39.9526|-75.1652|Philly
San Diego|us|California|32.7157|-117.1611|
Dallas|us|Texas|32.7801|-96.8005|
Houston|us|Texas|29.7604|-95.3698|
Atlanta|us|Georgia|33.7550|-84.3900|
New Orleans|us|Louisiana|29.9561|-90.0673|NOLA
Las Vegas|us|Nevada|36.1147|-115.1728|Vegas
Nashville|us|Tennessee|36.1627|-86.7785|
Minneapolis|us|Minnesota|44.9778|-93.2700|
Phoenix|us|Arizona|33.4484|-112.0740|
Pittsburgh|us|Pennsylvania|40.4406|-79.9990|
Brooklyn|us|New York|40.6928|-73.9903|
Toronto|ca|Ontario|43.6511|-79.3820|
Vancouver|ca|British Columbia|49.2827|-123.1207|
Montreal|ca|Quebec|45.5019|-73.5674|
Mexico City|mx||19.4326|-99.1400|Ciudad de Mexico,CDMX
Madrid|es||40.4169|-3.7035|
Lisbon|pt||38.7115|-9.1370|Lisboa
Dublin|ie||53.3478|-6.2597|
Edinburgh|gb||55.9520|-3.1930|
Vienna|at||48.2085|16.3721|Wien
Prague|cz||50.0870|14.4210|Praha
Copenhagen|dk||55.6771|12.5745|Kobenhavn
Stockholm|se||59.3300|18.0650|
Oslo|no||59.9127|10.7440|
Helsinki|fi||60.1690|24.9430|
Istanbul|tr||41.0115|28.9760|
Athens|gr||37.9755|23.7348|
Budapest|hu||47.4980|19.0510|
Warsaw|pl||52.2300|21.0110|Warszawa
Krakow|pl||50.0617|19.9373|Cracow
Munich|de||48.1372|11.5756|Muenchen,Munchen
Hamburg|de||53.5503|10.0006|
Milan|it||45.4654|9.1866|Milano
Florence|it||43.7714|11.2542|Firenze
Venice|it||45.4384|12.3359|Venezia
Naples|it||40.8400|14.2520|Napoli
Zurich|ch||47.3717|8.5390|
Geneva|ch||46.2022|6.1457|
Brussels|be||50.8467|4.3525|Bruxelles
Hong Kong|hk||22.2985|114.1722|
Singapore|sg||1.2897|103.8500|
Sydney|au|New South Wales|-33.8688|151.2093|
Melbourne|au|Victoria|-37.8136|144.9631|
Dubai|ae||25.1972|55.2744|
Shanghai|cn||31.2360|121.4800|
Beijing|cn||39.9075|116.3972|Peking
Seoul|kr||37.5663|126.9780|
Kyoto|jp||35.0036|135.7690|
Osaka|jp||34.6687|135.5013|
Bangkok|th||13.7460|100.5347|
Taipei|tw||25.0400|121.5650|
Mumbai|in|Maharashtra|18.9320|72.8310|Bombay
Delhi|in||28.6315|77.2197|New Delhi
Cairo|eg||30.0444|31.2357|
Cape Town|za||-33.9253|18.4239|
Johannesburg|za||-26.2041|28.0473|Joburg
Nairobi|ke||-1.2864|36.8230|
Lagos|ng||6.4541|3.3947|
Marrakesh|ma||31.6258|-7.9892|Marrakech
Tel Aviv|il||32.0740|34.7750|
Jerusalem|il||31.7780|35.2250|
Rio de Janeiro|br||-22.9068|-43.1760|
Sao Paulo|br||-23.5505|-46.6333|São Paulo
Buenos Aires|ar||-34.6037|-58.3816|
Santiago|cl||-33.4378|-70.6505|
Lima|pe||-12.0464|-77.0300|
Bogota|co||4.5981|-74.0760|Bogotá
Medellin|co||6.2470|-75.5680|Medellín
Quito|ec||-0.2202|-78.5123|
Havana|cu||23.1365|-82.3590|La Habana
Honolulu|us|Hawaii|21.3070|-157.8580|
Salt Lake City|us|Utah|40.7608|-111.8910|
Kansas City|us|Missouri|39.0997|-94.5786|
St. Louis|us|Missouri|38.6270|-90.1994|Saint Louis
Cleveland|us|Ohio|41.4995|-81.6954|
Columbus|us|Ohio|39.9612|-82.9988|
Cincinnati|us|Ohio|39.1015|-84.5125|
Indianapolis|us|Indiana|39.7684|-86.1581|
Milwaukee|us|Wisconsin|43.0389|-87.9065|
Baltimore|us|Maryland|39.2864|-76.6122|
Charlotte|us|North Carolina|35.2271|-80.8431|
Raleigh|us|North Carolina|35.7796|-78.6382|
Tampa|us|Florida|27.9477|-82.4584|
Orlando|us|Florida|28.5384|-81.3789|
Jacksonville|us|Florida|30.3270|-81.6590|
San Antonio|us|Texas|29.4246|-98.4951|
Fort Worth|us|Texas|32.7555|-97.3308|
Oakland|us|California|37.8044|-122.2712|
San Jose|us|California|37.3337|-121.8907|
Sacramento|us|California|38.5767|-121.4934|
Berkeley|us|California|37.8703|-122.2680|
Santa Monica|us|California|34.0155|-118.4965|
Santa Barbara|us|California|34.4208|-119.6982|
Long Beach|us|California|33.7683|-118.1956|
Savannah|us|Georgia|32.0790|-81.0920|
Charleston|us|South Carolina|32.7787|-79.9327|
Memphis|us|Tennessee|35.1420|-90.0520|
Louisville|us|Kentucky|38.2540|-85.7590|
Richmond|us|Virginia|37.5407|-77.4360|
Buffalo|us|New York|42.8864|-78.8784|
Rochester|us|New York|43.1566|-77.6088|
Albany|us|New York|42.6526|-73.7562|
Providence|us|Rhode Island|41.8240|-71.4128|
Hartford|us|Connecticut|41.7658|-72.6734|
New Haven|us|Connecticut|41.3083|-72.9279|
Cambridge|us|Massachusetts|42.3736|-71.1190|
Portland|us|Maine|43.6573|-70.2589|
Burlington|us|Vermont|44.4780|-73.2121|
Ann Arbor|us|Michigan|42.2800|-83.7480|
Grand Rapids|us|Michigan|42.9634|-85.6681|
Madison|us|Wisconsin|43.0747|-89.3840|
Des Moines|us|Iowa|41.5868|-93.6250|
Omaha|us|Nebraska|41.2587|-95.9378|
St. Paul|us|Minnesota|44.9447|-93.0930|Saint Paul
Oklahoma City|us|Oklahoma|35.4690|-97.5170|OKC
Tulsa|us|Oklahoma|36.1540|-95.9928|
Little Rock|us|Arkansas|34.7465|-92.2896|
Birmingham|us|Alabama|33.5186|-86.8104|
Albuquerque|us|New Mexico|35.0844|-106.6504|
Santa Fe|us|New Mexico|35.6870|-105.9378|
Tucson|us|Arizona|32.2217|-110.9720|
El Paso|us|Texas|31.7587|-106.4869|
Boise|us|Idaho|43.6150|-116.2023|
Spokane|us|Washington|47.6580|-117.4240|
Tacoma|us|Washington|47.2540|-122.4400|
Bellevue|us|Washington|47.6150|-122.1960|
Anchorage|us|Alaska|61.2175|-149.8950|
Boulder|us|Colorado|40.0180|-105.2780|
Steamboat Springs|us|Colorado|40.4848|-106.8317|
Colorado Springs|us|Colorado|38.8339|-104.8214|
Reno|us|Nevada|39.5270|-119.8130|
Asheville|us|North Carolina|35.5951|-82.5515|
Chattanooga|us|Tennessee|35.0456|-85.3097|
Knoxville|us|Tennessee|35.9650|-83.9190|
Norfolk|us|Virginia|36.8468|-76.2885|
Newark|us|New Jersey|40.7357|-74.1724|
Jersey City|us|New Jersey|40.7178|-74.0431|
Hoboken|us|New Jersey|40.7370|-74.0310|
Fargo|us|North Dakota|46.8772|-96.7898|
Dayton|us|Ohio|39.7589|-84.1916|
Toledo|us|Ohio|41.6520|-83.5370|
Akron|us|Ohio|41.0814|-81.5190|
Key West|us|Florida|24.5551|-81.8000|
Galveston|us|Texas|29.3040|-94.7920|
Ottawa|ca|Ontario|45.4215|-75.6972|
Quebec City|ca|Quebec|46.8131|-71.2075|Québec
Calgary|ca|Alberta|51.0447|-114.0719|
Edmonton|ca|Alberta|53.5444|-113.4909|
Winnipeg|ca|Manitoba|49.8951|-97.1384|
Halifax|ca|Nova Scotia|44.6488|-63.5752|
Victoria|ca|British Columbia|48.4260|-123.3680|
Windsor|ca|Ontario|42.3170|-83.0390|
Guadalajara|mx||20.6767|-103.3475|
Monterrey|mx||25.6714|-100.3090|
Oaxaca|mx||17.0610|-96.7253|
Cancun|mx||21.1619|-86.8515|
Tijuana|mx||32.5330|-117.0380|
San Juan|pr||18.4655|-66.1160|
Panama City|pa||8.9824|-79.5199|
San Jose|cr||9.9330|-84.0780|
Cartagena|co||10.4236|-75.5500|
Montevideo|uy||-34.9060|-56.1990|
Valparaiso|cl||-33.0458|-71.6197|
Cusco|pe||-13.5167|-71.9788|Cuzco
La Paz|bo||-16.4957|-68.1336|
Brasilia|br||-15.7942|-47.8822|
Salvador|br||-12.9730|-38.5100|
Curitiba|br||-25.4296|-49.2713|
Manchester|gb||53.4794|-2.2453|
Liverpool|gb||53.4060|-2.9830|
Birmingham|gb||52.4797|-1.9027|
Glasgow|gb||55.8611|-4.2500|
Bristol|gb||51.4538|-2.5973|
Oxford|gb||51.7520|-1.2577|
Cambridge|gb||52.2053|0.1192|
Bath|gb||51.3813|-2.3590|
Brighton|gb||50.8220|-0.1390|
York|gb||53.9600|-1.0800|
Leeds|gb||53.7970|-1.5430|
Newcastle upon Tyne|gb||54.9730|-1.6140|
Cardiff|gb||51.4800|-3.1780|
Belfast|gb||54.5968|-5.9301|
Cork|ie||51.8985|-8.4720|
Galway|ie||53.2744|-9.0490|
Reykjavik|is||64.1466|-21.9390|
Bergen|no||60.3940|5.3250|
Trondheim|no||63.4305|10.3950|
Gothenburg|se||57.7072|11.9670|Göteborg
Malmo|se||55.6060|13.0000|
Aarhus|dk||56.1570|10.2070|
Rotterdam|nl||51.9205|4.4790|
Utrecht|nl||52.0907|5.1214|
The Hague|nl||52.0790|4.3120|Den Haag
Groningen|nl||53.2190|6.5680|
Antwerp|be||51.2213|4.3997|Antwerpen
Ghent|be||51.0540|3.7250|Gent
Bruges|be||51.2090|3.2247|Brugge
Luxembourg|lu||49.6113|6.1294|
Cologne|de||50.9384|6.9580|Köln,Koeln
Frankfurt|de||50.1109|8.6821|
Dresden|de||51.0505|13.7373|
Leipzig|de||51.3400|12.3750|
Stuttgart|de||48.7784|9.1800|
Dusseldorf|de||51.2254|6.7763|Düsseldorf
Heidelberg|de||49.4110|8.7060|
Nuremberg|de||49.4539|11.0775|Nürnberg
Freiburg|de||47.9960|7.8500|
Salzburg|at||47.8000|13.0450|
Innsbruck|at||47.2680|11.3930|
Basel|ch||47.5580|7.5880|
Bern|ch||46.9480|7.4474|
Lucerne|ch||47.0510|8.3060|Luzern
Lyon|fr||45.7600|4.8357|
Marseille|fr||43.2960|5.3730|
Nice|fr||43.6970|7.2700|
Bordeaux|fr||44.8400|-0.5760|
Toulouse|fr||43.6043|1.4437|
Strasbourg|fr||48.5830|7.7460|
Lille|fr||50.6370|3.0630|
Nantes|fr||47.2140|-1.5570|
Monaco|mc||43.7384|7.4246|Monte Carlo
Seville|es||37.3886|-5.9950|Sevilla
Valencia|es||39.4700|-0.3763|
Granada|es||37.1760|-3.5980|
Bilbao|es||43.2627|-2.9350|
San Sebastian|es||43.3210|-1.9840|Donostia
Malaga|es||36.7200|-4.4200|
Palma|es||39.5700|2.6500|Mallorca
Porto|pt||41.1480|-8.6110|Oporto
Turin|it||45.0680|7.6830|Torino
Bologna|it||44.4940|11.3430|
Verona|it||45.4390|10.9940|
Genoa|it||44.4070|8.9340|Genova
Palermo|it||38.1157|13.3613|
Pisa|it||43.7190|10.3990|
Siena|it||43.3186|11.3306|
Valletta|mt||35.8980|14.5130|
Zagreb|hr||45.8130|15.9770|
Split|hr||43.5090|16.4400|
Dubrovnik|hr||42.6410|18.1090|
Ljubljana|si||46.0510|14.5060|
Belgrade|rs||44.8160|20.4600|Beograd
Sarajevo|ba||43.8590|18.4270|
Bucharest|ro||44.4350|26.1000|
Sofia|bg||42.6970|23.3230|
Bratislava|sk||48.1440|17.1090|
Gdansk|pl||54.3490|18.6530|Danzig
Wroclaw|pl||51.1100|17.0320|Breslau
Vilnius|lt||54.6830|25.2850|
Riga|lv||56.9490|24.1070|
Tallinn|ee||59.4370|24.7450|
Kyiv|ua||50.4500|30.5240|Kiev
Lviv|ua||49.8420|24.0320|
Moscow|ru||55.7540|37.6200|Moskva
Saint Petersburg|ru||59.9340|30.3340|St. Petersburg
Thessaloniki|gr||40.6330|22.9420|
Tbilisi|ge||41.6930|44.8010|
Yerevan|am||40.1776|44.5126|
Baku|az||40.3700|49.8370|
Ankara|tr||39.9200|32.8540|
Izmir|tr||38.4190|27.1290|
Beirut|lb||33.8960|35.5050|
Amman|jo||31.9516|35.9340|
Doha|qa||25.2867|51.5333|
Abu Dhabi|ae||24.4870|54.3570|
Riyadh|sa||24.6900|46.6850|
Jeddah|sa||21.4870|39.1860|
Tehran|ir||35.6890|51.3890|
Isfahan|ir||32.6570|51.6776|
Samarkand|uz||39.6550|66.9750|
Tashkent|uz||41.3110|69.2797|
Almaty|kz||43.2570|76.9450|
Karachi|pk||24.8530|67.0170|
Lahore|pk||31.5650|74.3140|
Bangalore|in|Karnataka|12.9750|77.6060|Bengaluru
Kolkata|in|West Bengal|22.5620|88.3520|Calcutta
Chennai|in|Tamil Nadu|13.0820|80.2750|Madras
Hyderabad|in|Telangana|17.3616|78.4747|
Jaipur|in|Rajasthan|26.9240|75.8260|
Agra|in|Uttar Pradesh|27.1700|78.0400|
Varanasi|in|Uttar Pradesh|25.3080|83.0100|Benares
Kathmandu|np||27.7040|85.3070|
Dhaka|bd||23.7290|90.4080|
Colombo|lk||6.9340|79.8450|
Hanoi|vn||21.0287|105.8520|
Ho Chi Minh City|vn||10.7760|106.7010|Saigon
Phnom Penh|kh||11.5680|104.9260|
Siem Reap|kh||13.3560|103.8560|
Chiang Mai|th||18.7880|98.9930|
Kuala Lumpur|my||3.1478|101.6953|KL
George Town|my||5.4170|100.3380|Penang
Jakarta|id||-6.1950|106.8230|
Yogyakarta|id||-7.7930|110.3660|
Manila|ph||14.5890|120.9750|
Guangzhou|cn||23.1290|113.2640|Canton
Shenzhen|cn||22.5410|114.0600|
Chengdu|cn||30.6570|104.0660|
Chongqing|cn||29.5570|106.5770|
Xi'an|cn||34.2610|108.9420|Xian
Hangzhou|cn||30.2500|120.1650|
Suzhou|cn||31.3110|120.6200|
Nanjing|cn||32.0430|118.7780|
Wuhan|cn||30.5840|114.2900|
Macau|mo||22.1930|113.5400|Macao
Busan|kr||35.1000|129.0320|Pusan
Yokohama|jp||35.4437|139.6380|
Nagoya|jp||35.1700|136.8990|
Sapporo|jp||43.0610|141.3540|
Fukuoka|jp||33.5900|130.4010|
Hiroshima|jp||34.3940|132.4550|
Nara|jp||34.6830|135.8280|
Kanazawa|jp||36.5610|136.6560|
Nagasaki|jp||32.7500|129.8770|
Ulaanbaatar|mn||47.9180|106.9170|
Brisbane|au|Queensland|-27.4690|153.0250|
Perth|au|Western Australia|-31.9530|115.8570|
Adelaide|au|South Australia|-34.9280|138.6000|
Hobart|au|Tasmania|-42.8820|147.3300|
Canberra|au||-35.2790|149.1290|
Darwin|au|Northern Territory|-12.4630|130.8410|
Auckland|nz||-36.8480|174.7650|
Wellington|nz||-41.2890|174.7770|
Queenstown|nz||-45.0310|168.6620|
Christchurch|nz||-43.5310|172.6370|
Casablanca|ma||33.5930|-7.6190|
Fez|ma||34.0640|-4.9750|Fes
Tunis|tn||36.7990|10.1800|
Algiers|dz||36.7750|3.0590|
Alexandria|eg||31.2000|29.8990|
Accra|gh||5.5480|-0.2060|
Dakar|sn||14.6700|-17.4330|
Addis Ababa|et||9.0270|38.7510|
Kampala|ug||0.3130|32.5810|
Kigali|rw||-1.9440|30.0600|
Dar es Salaam|tz||-6.8160|39.2890|
Zanzibar|tz||-6.1630|39.1890|
Durban|za||-29.8590|31.0250|
Windhoek|na||-22.5700|17.0830|`;

/** Small letters without accents, so that "sao" finds São Paulo. */
export const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[.,'’]/g, ' ').replace(/\s+/g, ' ').trim();

const LANDS: Record<string, string> = { hk: 'China', mo: 'China', gb: 'United Kingdom', us: 'United States' };
let lands: Intl.DisplayNames | null = null;
try { lands = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* an old browser shows the code */ }
export const landOf = (cc: string) => { try { return LANDS[cc] ?? lands?.of(cc.toUpperCase()) ?? cc.toUpperCase(); } catch { return ''; } };

interface Known extends Found { also: string[] }
let known: Known[] | null = null;
const all = (): Known[] => (known ??= LIST.split('\n').map((l) => {
  const [name, cc, state, lat, lon, also] = l.split('|'), detail = [state, landOf(cc)].filter(Boolean).join(', ');
  // The cities of the menu have a corner that was picked by hand.
  const at = CITIES.find((c) => c.name === name && c.cc === cc) ?? { name: name === 'Sao Paulo' ? 'São Paulo' : name, cc, lat: +lat, lon: +lon, town: true };
  return { ...at, detail, also: also ? also.split(',').map(plain) : [] };
}));

/** How well a text fits a place: 0 not at all, 3 when its name begins that way. */
export function fits(text: string, name: string, detail = '', also: string[] = []): number {
  const t = plain(text), n = plain(name);
  if (!t) return 0;
  if (n.startsWith(t)) return 3;
  if (also.some((a) => a === t || (t.length > 2 && a.startsWith(t)))) return 2;
  if (t.length < 2) return 0;
  // Each word that was typed begins a word of the place, and the first one belongs to its name.
  const typed = t.split(' '), words = `${n} ${plain(detail)}`.split(' ');
  return n.split(' ').some((w) => w.startsWith(typed[0])) && typed.every((q) => words.some((w) => w.startsWith(q))) ? 1 : 0;
}

/** Well-known cities that begin with these letters, at once and without asking anybody. */
export function suggest(text: string, most = 7): Found[] {
  return all().map((c) => ({ c, fit: fits(text, c.name, c.detail, c.also) })).filter((o) => o.fit).sort((a, b) => +(b.fit > 1) - +(a.fit > 1)).slice(0, most).map(({ c: { also: _, ...c } }) => c);
}

const near = (a: Found, b: Found) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)) < 0.35;
/** Puts two lists together. What is on show already keeps its place, so that nothing jumps away under the finger. */
export function join(first: Found[], more: Found[], most = 8): Found[] {
  const out = [...first];
  for (const m of more) if (!out.some((o) => (plain(o.name) === plain(m.name) && near(o, m)) || (o.name === m.name && o.detail === m.detail))) out.push(m);
  return out.slice(0, most);
}
