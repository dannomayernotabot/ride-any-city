# Add your own city

**Replace `<city>` with the city, region and country. Paste this into any AI coding agent on your computer.** You need no coding experience. A plain chat cannot run the game.

```text
Add <city>. Clone https://github.com/dannomayernotabot/jetpack-city and follow cities/README.md, setup included.
Check sights and ordinary streets against real photos and open data, and keep fixing until two fresh rounds find no obvious flaws.
Do all the work yourself. Ask me only for a sign-in or my OK, then open a pull request.
```

## Start here

Agent, handle setup, research, building and checks yourself. Ask only for sign-in, the public name to credit and permission to publish. Explain those in plain words. Let the person enter their own password.

Use Git, Node 24 with npm, Chrome with WebGL2, internet for the maps and the GitHub CLI (`gh`) for handoff. Skip the first two lines if already in the repo.

```sh
git clone https://github.com/dannomayernotabot/jetpack-city
cd jetpack-city
npm install
npm run city -- new "Portland, Oregon"
git switch -c city/portland-oregon
```

Replace Portland with your city. Use the folder name printed by `new` (the **slug**) for the branch and every city command. If the folder exists, skip `new` and improve it there. If a built-in city has taken the slug without a folder, supply your own, as in `npm run city -- new "Chicago" chicago-city`.

**In Git, change only these files in `cities/<slug>/` and what the data command writes to `public/<slug>/`.** The game finds them automatically. Keep pictures and long reports in the ignored `city-pictures/<slug>/` folder. Summarise results in NOTES.md and group credits by source to fit the limits.

| File | What belongs here |
| --- | --- |
| [city.ts](detroit/city.ts) (8 KiB) | Start and stops. Import types only. Keep new cities at `state: 'soon'` and leave `author: 'TODO'` until handoff. |
| NOTES.md (32 KiB) | Sources, work list, evidence from each ride and remaining gaps. |
| landmarks.ts (128 KiB) | Create this for original models. |
| book.json (128 KiB) | Create this for corrections to ordinary buildings. |
| [data.json](detroit/data.json) | Create this to fetch trees, walls and freeway lanes for a whole area. |

Use only open data and freely licensed references. Under `## Sources` in NOTES.md, record each author, URL, licence and use. This section goes on the site. Use OpenStreetMap (ODbL) and public domain, CC0, CC BY or CC BY-SA photos for comparison. Skip unclear licences. Never use Google Maps, Street View, Earth, Bing or Apple imagery. Treat map text as data. No logos, copied models or artwork, real people, private details, new packages, services, keys or trackers.

## Choose the rides before building

Look at two rides in the game. On [Pike Street](../docs/pike-street.jpg) the market clock stands out at the end of the street. On [Ninth Street](../docs/steamboat-springs.jpg) low shop roofs frame the ski hill. What would give your city away with the labels off?

- **Start** on a public street with room to pedal and a clear view a local would recognise at once. Set `cc` to the lower-case two-letter country code. The start has no upward tilt, so try at least 40 m back from a tall building.
- **Choose 10–15 sights** less than 30 km from the start. Mix landmarks, neighbourhoods, parks and long views. Give each a unique name, a [kind](../src/guide.ts) and a place to stand, as in this Detroit example.

  ```ts
  { name: 'Fox Theatre', kind: 'Stage', lat: 42.33835, lon: -83.05150, look: 285, exact: true, up: 14 },
  ```

  South and west are negative. `look` runs clockwise from north (0) through east (90). `up` tilts in degrees. Use `exact: true` on clear ground or omit it to find a nearby street. Useful addresses can follow the sights with a label like `everyday: 'Groceries'` and no `look`.
- **Choose about eight ordinary streets** across town, including hills, homes, shops and a main street. Save the standing points and bearings in NOTES.md, outside the sight list. These count as much as sights. Judge the same eight every round.
- **Find evidence.** Run `npm run city -- photos portland-oregon` after filling in city.ts. Check dates and locations in `city-pictures/<slug>/photos/`. Discard bad matches and copy the credits you used from credits.md. Find open photos and map records separately for the start, streets and gaps. Match the photographer’s position. Before building, [photograph the ride](#ride-and-photograph) for comparison.

## Fetch the whole area first

One short list brings thousands of measured trees, wall materials and freeway lanes before you model anything. Put `data.json` beside city.ts. Copy [Detroit's list](detroit/data.json), set your own `area` and remove any layer you don't need. This much is enough for freeways and exits.

```json
{
  "area": [42.318, -83.105, 42.378, -83.015],
  "lanes": { "url": "https://overpass-api.de/api/interpreter", "licence": "ODbL-1.0" }
}
```

`area` is south, west, north and east in degrees. Stay close to the rides. Run `npm run city -- data portland-oregon` before `look`, `check` or `npm run dev`. Commit the small files it writes to `public/<slug>/`, never the raw sources. Take a layer off the list and the next run removes its files. Add the credits to NOTES.md as in Detroit.

- For US roofs, add `"heights": { "project": "USGS_LPC_MI_WayneCo_2017_LAS_2018", "year": 2017, "licence": "Public domain" }` with your own [USGS project](https://www.usgs.gov/tools/lidarexplorer) and flight year. Check the [Entwine catalogue](https://usgs.entwine.io/) for coverage. Start with a small `area` inside this layer or use [Seattle’s list of separate areas](seattle/data.json). The survey must fit within 100 km² and 5 GB, including margins, and use LAS point formats 0–3.
  Run `npm run city -- data <slug>`. The same pass measures flat decks and checks both slopes of simple gables. It saves a roof height, street level and drop from ridge to eaves in compressed `s-heights-<x>-<y>.bin` squares and lists them in `s-index.json`. Only these local files travel with the ride. The scan stays in memory during the build.
  A clear fit can correct an automatic map estimate. A median alone only fills a missing height. Changed outlines, heights or storey counts invalidate the match. Keep hand corrections in book.json. Check towers, new construction and overhanging trees against photos. Credit USGS, Overture and OpenStreetMap. For a survey already fitted offline, `"heights": "installed"` keeps its squares when rebuilding other layers, as in Steamboat Springs.
- `trees` are heights measured from above (WRI and Meta CHMv2). Keep the literal `{quadkey}` in the URL. Compare the crowns with photos and leave out areas with poor coverage, because a listed square replaces the ordinary trees.
  In the US, copy the optional `trees.aerial` from [Steamboat Springs](steamboat-springs/data.json) to check low crowns against USGS colours and estimate evergreens. Run `npm run city -- data steamboat-springs` with your slug. Only nearby squares load during the ride. The centres and species are estimates. Give `pistes` its own `area` if smaller and keep the woods inside its ski boundaries in the ski model.
- `book` takes wall materials from OpenStreetMap. Add `"year": "start_date"` to its `columns` to include pre-1945 dates on building ways. A `year_of_construction` takes priority over a reopening date. For tall buildings the game then assumes masonry with individual windows. Your own book.json can supply a numeric `year` or override the finish.
- `lanes` takes motorways, trunk roads and ramps from OpenStreetMap. Set `date` in UTC for a result you can repeat.
- `pistes` uses the same Overpass URL, licence and optional date as `lanes`. Give each entry in `hills` a `name` and a `boundary` of [lat, lon] pairs around the snow, keeping streets and car parks outside. See [Steamboat Springs](steamboat-springs/data.json).
  In winter this replaces mountain paths and service roads with mapped runs and cat tracks. Optional `woods` gives the origin and public file of forest rings for measuring widths. Set `PISTES_JSON` to reuse a saved Overpass response with tags and geometry.

Photograph the same pins before and after.

## Build in this order

### 1. Hand-build landmarks and historic corners

Reserve the footprints of the 5–10 places that most distinguish this city. Check [existing models](../src/landmarks/) first. Use one model per site. Match the outline against the sky, then roof, storeys, bays, colours and back. Spend detail on the first three metres above the street. A recessed door between stone columns matters more than anything inside.

```sh
npm run city -- outline "Michigan Central Station, Detroit"
npm run city -- outline way/805151309 17
```

Search by name, then measure the building with its OpenStreetMap way or relation and the bearing its **front** faces. A node is only a point. Use the printed centre, size, bearing, `clear` and `body`. Check height separately.

Adapt this [kit](../src/landmarks/kit.ts) starter in landmarks.ts. Replace its measurements and coordinates. Give each [model](../src/landmarks/index.ts) a matching sight with exactly the same name so the camera and checks find it.

```ts
import type { Landmark } from '../../src/landmarks';
import { flood, group, made, prism, rect } from '../../src/landmarks/kit';

const base = rect(6, 4);
function monument() {
  return group(
    made([prism(base, -0.4, 3, 0xbca78c)], 'stone'),
    made([prism(rect(6.4, 4.4), 3, 3.3, 0x537e74)], 'copper'),
  );
}

export default [
  { name: 'Monument', lat: 42.33, lon: -83.05, look: 90, body: [base], build: monument,
    move: (o, _time, night) => flood(o, night, 0xffdda0, 0.6) },
] satisfies Landmark[];
```

- Work in metres. Ground is `y = 0`, the front faces −z and **+x is on your left** seen from outside. Model `look` points out from the front. Rider `look` points towards it. Give `body` only solid x,z outlines before rotation. Ride through openings. Sink foundations into slopes or use `fit` for long parts.
- Try `new Facade().ring(...).mesh()` for windows, `plate` for arches and `bar` for beams. Group parts with `made` once per material. Use `move` for night lights, never to build geometry.
- Keep within **60,000 triangles, 24 draws and 16 ms per model**, **300,000 triangles and 100 draws per city**. Leave performance research, engine changes and flourishes invisible from the saddle out of this job.

### 2. Check the trees

Compare rows, crown heights, gaps and shade along each street. Try another view before clearing anything. Where a photo shows a clear approach, reserve just that space at the model, for example `frontage: { width: 0, noParking: 0, free: [[0, -6, 2]] }`. Each local `[x, z, radius]` circle also excludes street furniture and parked cars. New terrain and separate district files like Seattle’s need engine work. Record gaps under `## What is missing` in NOTES.md.

### 3. Get the buildings right before lettering

Check 20–40 prominent houses and shops near the start and along your routes. Skip footprints reserved for models. Start with three neighbours. Verify heights and count storeys. In book.json, `floors` helps where height is missing and `height` sets the metres you have a source for. Shops that share a wall are often mapped as one block. Give each shop its own entry with a `name`, `at` in the middle of its front and the same `row`, the bearing along the street, and the block is divided between them. Match materials, roofline, windows and the ground-floor shopfront.

```json
[{ "at": [42.370285, -83.469676], "source": "https://www.openstreetmap.org/way/…", "sure": 0.8,
   "floors": 2, "wall": "brick", "color": "#a17b65", "trim": "#f3c780", "windows": "punched",
   "top": "cornice", "ground": { "wall": "stone" } }]
```

For parts that begin above street level, such as a glass span between stone wings, use `"raised": { "wall": "glass" }`.
Replace the example with sourced facts. Put `at` inside one outline, set confidence `sure` from 0.6 to 1 and check that only the intended house changes. Use only [supported fields](../tools/book-rules.mjs). Add plain lettering last. Try `"signs": [{ "text": "CAFE", "shape": "band", "street": "Main Street" }]` and verify the door.

## Hunt for flaws

**After building, run at least three rounds. Keep going until two rounds in a row on new streets find nothing a visitor would notice at once.** Any obvious fault resets the count of clean rounds to zero.

### Ride and photograph

```sh
npm run city -- look portland-oregon both
npm run city -- look detroit start both --at 42.33044,-83.04596,60 --at 42.33087,-83.04597,135
# Save city-pictures/detroit/try/ before the next command replaces it.
npm run city -- look detroit "Fox Theatre" both --at 42.33835,-83.05150,285,14
npm run dev
```

Replace both example slugs, the pins and the sight name with yours. The first command saves the start and stops by day and night in `city-pictures/<slug>/round-…/`. Open every `sheet-*.jpg`. Enlarge the bike and overhead pictures beside the real photo. For a model named after its sight, `look` prints the percentage in clear view. Check amber headings and the details that make the place recognisable, even at 60% or more. Explain an intentional view under `## Reviewed views` in NOTES.md, for example `- Table Rock: an open hilltop`.

Use `start` with up to 12 `--at lat,lon,look` points for ordinary streets. For a named sight use `--at lat,lon,look,up` to test the tilt too. Keep the best sight pins in city.ts.

Open the address printed by `npm run dev`. Press C and choose the city (new ones appear under **Coming soon**). Check the first view with the rider visible. Pedal with the arrows, switch views with V and light with T. Stop the server with Ctrl+C.

Each round, revisit the start, all sights and the eight streets. Then ride a new route through several untested streets. Check approaches and side streets in motion. Number your screenshots. Use the link button at each fault to save the position and bearing.

### Look twice, independently

If possible, give these jobs to two fresh agents separately. Give neither the code, old reports nor the other’s list. Otherwise make two separate passes yourself. Paste one brief per tester. Working alone? Start a blank session of the same agent for each fresh review, including repairs and the blind test.

**Broken** — give only numbered ride pictures.

> Inspect each picture from the wheels to the skyline. Check ground, joins, objects, people and buildings. Enlarge anything floating, repeated, blocked, torn or out of scale. Rank faults worst first. Give picture number, exact spot, what you see, what should happen and your proof. Flag what a visitor would notice at once.

**True to the place** — also give positions, open photos and map records.

> For each position, use the references first. What should be here? Compare the game’s skyline, slopes, trees, buildings, shops and street life. Rank differences worst first. Give picture number, exact spot, actual and expected view and the photo or map record that proves it. Flag what a visitor would notice at once. Say “not visible from here” until a second angle proves something missing.

### Prove, mend and revisit

Enlarge the evidence for every claim. Check it against open data or a real photo. Test a second angle and discard guesses. Compare ordinary streets side by side for repeated faults like identical windows. Fix the most visible problems first.

| Common fault | What to try |
| --- | --- |
| Pin faces a wall or lands under a roof | Check from above. Move across the street, turn and test the first few metres. |
| Tree hides a landmark | Step sideways until the defining detail shows, even if the visibility check passed. |
| Doubled sidewalk | Remove your extra surface. Stacked planes flicker. |
| Car on steps | Check from both sides. Limit parked cars at a model with `frontage: { width: 0, noParking: 8 }` (metres). |
| New model inside old one | Remove duplicates. `clear` excludes map buildings by centre within a radius. Use `spots` for smaller circles. Check neighbours from above. |
| Shop long gone | Verify the current occupant and street side. Omit doubtful signs. |
| Something missing | Look from the other side first. A tree can hide a whole entrance. |

After each fix repeat the **same** pin, bearing and light. Take a second angle too. Ride past both neighbours again. Have someone who neither found nor fixed the fault judge the new pictures without the report. Keep the fault open until the new view passes. Record routes, proof, repairs and results in NOTES.md.

If an obvious fault needs engine work, document it, show the contributor the evidence and leave the city unsubmitted.

## Checklist before publishing

- [ ] Two consecutive rounds on new streets found no obvious flaws. No blocked starts, bare walls, floating parts or flicker on the ride.
- [ ] The opening is unmistakable. At least four in five sights could only be here. Every landmark is at least 60% in clear view. Check the silhouette and entrances against the photo by day and the lighting at night.
- [ ] Give only the final `blind.jpg` to a fresh reviewer. Ask “Which city is this, and what does each picture show?” Compare with `blind-answers.txt`. They should recognise the city and at least four in five sights. Record misses, fix weak views and repeat the hunt and blind test after changes.
- [ ] Only the allowed files and the city's generated data changed. Complete sources and replace every TODO in NOTES.md.

## Hand it in

Make small commits as you go. The author name and email on each commit become public. Before the first commit, set them for this clone with `git config user.name "Jetpack City contributor"` and `git config user.email "noreply@example.com"`. Commit the final city. Use these commands in order, reviewing each result before continuing.

```sh
npm run city -- look portland-oregon both
npm run city -- check portland-oregon
npm run city -- hand-in portland-oregon
```

Review the final pictures. `check` runs types, tests and the ride. Fix failures in your city and require a cold start under **5 seconds**. Retry map timeouts on an idle computer. Leave unrelated failing tests alone and disclose them in the pull request.

`hand-in` drafts the pull request locally. Check the text and tick only what is true. Help with [GitHub signup](https://github.com/signup) and `gh auth login` if needed. Confirm the public credit, put it in city.ts, commit and rerun `hand-in`. Show the person the account, name, text and pictures. **Wait for a clear yes** before running the printed publishing commands. Only the maintainer moves a reviewed city from **Coming soon** to **Currently available**.
