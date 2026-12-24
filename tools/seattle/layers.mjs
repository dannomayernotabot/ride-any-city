// The open map layers that the streets of Seattle are made from, and how to fetch those that are not on this computer yet.
import fs from 'node:fs';
import readline from 'node:readline';

const CITY = 'https://services.arcgis.com/ZOyb2t4B0UYuYNYH/arcgis/rest/services', COUNTY = 'https://services.arcgis.com/Ej0PsM5Aw677QF1W/arcgis/rest/services';
/** Name of the file, service, number of the layer, and which of its fields matter. */
const LAYERS = {
  'paint-0-VerticalElements': [CITY, 'SDOT_Channelization_view', 0, '*'], 'paint-2-GENBKGRND': [CITY, 'SDOT_Channelization_view', 2, '*'], 'paint-3-PanelMarkings': [CITY, 'SDOT_Channelization_view', 3, '*'],
  'paint-4-Longitudinal_Markings': [CITY, 'SDOT_Channelization_view', 4, '*'], 'paint-5-TransverseMarkings': [CITY, 'SDOT_Channelization_view', 5, '*'], 'paint-6-Legend_and_Symbols': [CITY, 'SDOT_Channelization_view', 6, '*'],
  crosswalks: [CITY, 'Marked_Crosswalks_(Active)', 0, 'MARKING_TYPE,WIDTH,COLOR,CATEGORY,SEGKEY,APPROACH'],
  sidewalks: [CITY, 'Sidewalks_(Active)', 0, 'SW_WIDTH,CURBTYPE,FILLERTYPE,FILLERWID,SURFTYPE,SIDE,SEGKEY'],
  trees: [CITY, 'SDOT_Trees_(Active)', 0, 'SCIENTIFIC_NAME,COMMON_NAME,DIAM,TREEHEIGHT,SPACETYPE,PLANTED_DATE'],
  crowns: [CITY, 'TreeCrowns_2021_Seattle', 0, 'Hgt_Q98,Radius,Type', 'centroid'],
  poles: [CITY, 'SCL_Light_Poles', 0, 'HEIGHT,FACILITYTYPE,HAS_STREETLIGHT'],
  signs: [CITY, 'SDOT_Street_Signs', 1, 'SIGNTYPE,CATEGORY,UNITDESC,FACING,SUPPORT,TEXT,SIGNSZ,COLOR1'],
  signals: [CITY, 'Traffic_Signal_Assemblies_(Active)', 0, 'SIGNAL_TYPE,DESCRIPTION,UNITDESC'],
  walls: [CITY, 'Retaining_Walls_(Active)', 0, 'RETAINWALLMATRL,RETAINWALLMAXHT,RETAINWALLMINHT'],
  art: [CITY, 'PublicArt2', 0, 'TITLE,CLASSIFICA,DESCRIPTIO,MEDIUM,DIMENSIONS'],
  streets: [CITY, 'Seattle_Streets_1', 0, 'COMPKEY,UNITDESC,STATUS,ARTCLASS,SEGDIR,ONEWAY,ONEWAYDIR,SURFACEWIDTH,SURFACETYPE_1,SURFACETYPE_2,SLOPE_PCT,PVMTCATEGORY,PVMTCONDINDX1'],
  gutters: [CITY, 'SPU_DWW_Surface_Drainage_Curb_and_Gutter', 1, 'DCH_FEATYPE_TEXT,DCH_MATERIAL_TYPE,DCH_WIDTH_IN_NBR,DCH_HEIGHT_IN_NBR,DCH_LIFECYCLE_STAT'],
  basins: [CITY, 'SPU_DWW_Catch_Basins_Inlets_Junction_Boxes_Sandboxes_and_Trash_Racks', 2, 'CB_FEATYPE_TEXT,CB_ROLE_TYPE,CB_ROTATION_NBR,CB_LIFECYCLE_STAT'],
  inlets: [CITY, 'SPU_DWW_Catch_Basins_Inlets_Junction_Boxes_Sandboxes_and_Trash_Racks', 3, 'CB_FEATYPE_TEXT,CB_ROLE_TYPE,CB_ROTATION_NBR,CB_LIFECYCLE_STAT'],
  ramps: [CITY, 'Curb_Ramps_(Active)', 0, 'STYLE,RAMP_WIDTH,DIRECTION,ORIENTATION,DETWARN_EXISTS,DETWARN_COLOR,CURRENT_STATUS'],
  furniture: [CITY, 'Street_Furnishings_(Active)', 0, 'CATEGORY,MATERIAL,STYLE,LENGTH,ASSET_WIDTH,HEIGHT,SIDE,CURRENT_STATUS'],
  paystations: [CITY, 'SDOT_Pay_Stations', 0, 'CURRENT_STATUS,MODEL,SIDE'],
  racks: [CITY, 'Bicycle_Racks_(Active)', 0, 'BIKE_FACILITY,RACK_CAPACITY,FINISH_TYPE,COLOR,SIDE,CURRENT_STATUS'],
  buslanes: [CITY, 'Transit_Lanes', 1, 'Side,Position,ClassAndTiming,Alignment,Status'],
  streetcar: [CITY, 'Streetcar_Lines_CDL', 0, 'NAME,STATUS'],
  guardrails: [CITY, 'Guardrails_(Active)', 1, 'CATEGORY,OBSTACLE,POSTTYPE,STRTSHAPE,STATUS'],
  // King County lets everybody use and pass on these two, but not sell them.
  busstops: [COUNTY, 'TRANSITSTOP_POINT_2648', 0, 'STOP_STATUS,IN_SERVICE_FLAG,STOP_TYPE,AWNING,BIKE_RACK,NUM_SHELTERS,BEARING_CODE,SIGNPOST,ROUTE_LIST,INFOSIGN'],
  trolley: [COUNTY, 'TROLLEY_LINE_399', 0, 'TLINK_ID,UFLAG'],
};

async function ask(url, body) {
  let last;
  for (let k = 0; k < 6; k++) {
    try {
      const r = await fetch(url, { method: body ? 'POST' : 'GET', body, headers: { 'user-agent': 'Mozilla/5.0 (map research)' }, signal: AbortSignal.timeout(90000) }), j = await r.json();
      if (j.error) throw new Error(JSON.stringify(j.error));
      return j;
    } catch (e) { last = e; await new Promise((ok) => setTimeout(ok, 2000 + 3000 * k)); }
  }
  throw last;
}
async function load(name, to) {
  const [host, service, layer, fields, how] = LAYERS[name], u = `${host}/${encodeURIComponent(service)}/FeatureServer/${layer}`, about = await ask(`${u}?f=json`);
  const id = about.objectIdField || 'OBJECTID', have = new Set(about.fields.map((f) => f.name)), out = fields === '*' ? '*' : fields.split(',').filter((f) => have.has(f)).join(',');
  const ids = (await ask(`${u}/query`, new URLSearchParams({ where: '1=1', returnIdsOnly: 'true', f: 'json' }))).objectIds.sort((a, b) => a - b), step = Math.min(2000, about.maxRecordCount || 1000), file = fs.createWriteStream(`${to}.part`);
  for (let k = 0; k < ids.length; k += step) {
    const where = `${id}>=${ids[k]} AND ${id}<=${ids[Math.min(k + step, ids.length) - 1]}`;
    const q = new URLSearchParams({ where, outFields: out, outSR: '4326', geometryPrecision: '7', f: 'json', resultRecordCount: String(step), ...(how ? { returnGeometry: 'false', returnCentroid: 'true' } : {}) });
    for (const f of (await ask(`${u}/query`, q)).features) file.write(`${JSON.stringify(f)}\n`);
  }
  await new Promise((ok) => file.end(ok));
  fs.renameSync(`${to}.part`, to);
  console.log(`fetched ${name}: ${ids.length}`);
}

/** Calls fn(properties, lines) for everything in a layer. Lines are lists of [lon, lat]; a point is a line of one. Folders are searched in turn, what is missing is fetched into the last one. */
export async function read(name, folders, fn) {
  let file = folders.map((f) => `${f}/${name}.ndjson`).find((f) => fs.existsSync(f));
  if (!file) await load(name, (file = `${folders.at(-1)}/${name}.ndjson`));
  let n = 0;
  for await (const line of readline.createInterface({ input: fs.createReadStream(file) })) {
    if (!line) continue;
    const o = JSON.parse(line), g = o.geometry ?? o.centroid;
    if (!g) continue;
    fn(o.attributes, g.paths ?? g.rings ?? (g.points ? g.points.map((p) => [p]) : g.x === undefined ? [] : [[[g.x, g.y]]]));
    n++;
  }
  return n;
}
