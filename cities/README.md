# Add your own city

**Give this prompt to your AI agent. It does all the work, and we expect nothing else from you.** Replace `<city>` with a city, region and country. Any AI coding agent on your computer works: Codex, Cursor, Claude Code, Gemini CLI, GitHub Copilot or any other. A plain chat can’t do it.

```text
Add <city> to the bike game Ride Any City.
Clone https://github.com/dannomayernotabot/ride-any-city and follow cities/README.md.
Do all the work yourself, setup included, until it passes the checklist there.
Then open a pull request. Only ask me if you need a sign-in or my OK.
```

Everything below is written for the agent.

## Start here

The person who gave you the prompt may never have written code. Do the setup, research, building and checks yourself, and decide small things without asking. Ask only for a sign-in, for the public name to credit, and for an OK before you publish. Explain those in plain words. Without a GitHub account, show where to make a free one and let the person type the password.

Use Git, Node 22.12 or newer (we test with 24) with npm, Google Chrome with WebGL2 and an internet connection for the game's maps. Install the GitHub CLI (`gh`) for handoff. From a fresh checkout run the following. Skip the first two lines if you are already in the repo.

```sh
git clone https://github.com/dannomayernotabot/ride-any-city
cd ride-any-city
npm install
npm run city -- new "Portland, Oregon"
git switch -c city/portland-oregon
```

Use your city in place of Portland. The command prints the folder name, called the slug. Use it in every command below. To choose one yourself, add it after the name. If the city already has a folder, improve it there.

Some large cities, such as Chicago, Paris or London, have a simple start in the game but no folder yet. If `new` says that the slug is taken, choose one yourself: `npm run city -- new "Chicago" chicago-city`. A few of their landmarks already have models in `src/landmarks/`, for example in `chicago.ts`, `newyork.ts` and `famous.ts`. Do not model those again, or both will stand in the same place. If yours should replace one, say so in the pull request.

Work only in `cities/<slug>/`. The game finds it by itself. [Detroit](detroit/city.ts) is a small example, but its models use older helpers than the kit below. [Steamboat Springs](steamboat-springs/city.ts) shows how far you can take it.

- **city.ts** holds [the small city record](../src/city.ts). Fill in the two-letter lower-case country code and the start. Keep `state: 'soon'`. Leave `author: 'TODO'` until the end. Import types only.
- **landmarks.ts** holds your models.
- **book.json** corrects ordinary houses.
- **NOTES.md** starts as your work list. The site publishes what stands under `## Sources`.

## Build the ride in this order

1. **Start with the view.** Pick a public street where a local would recognise the city in a second. `npm run city -- outline "Fox Theatre, Detroit"` finds a place on OpenStreetMap. Put the rider on clear ground, with room to pedal. The start has no `up`, so stand 40 metres or more from a tall sight.
2. **Choose 10–15 sights.** Mix famous buildings with streets, parks, neighbourhoods and long views. Ten strong ones beat fifteen. Put each within 30 km of the start. Give the rider a real standing point and a bearing.

   ```ts
   { name: 'Fox Theatre', kind: 'Stage', lat: 42.33835, lon: -83.05150, look: 285, exact: true, up: 14 },
   ```

   South and west are negative. `look` goes clockwise from north (0) through east (90). `up` tilts the view in degrees. Use `exact: true` on open ground. Omit it to find a nearby street. Pick a [kind](../src/guide.ts) that fits.
   After the sights you can add useful addresses. Give each a description such as `everyday: 'Groceries'` and omit `look` if the game should find a street facing it.

3. **Get photos to compare with.** `npm run city -- photos portland-oregon` fetches free ones for every sight, with their credits. It takes minutes, so run it in the background. Delete photos that do not help, and copy the credits of the others into NOTES.md. Stand where the best photographer stood.
4. **Build the 5–10 landmarks people know best.** Start with the outline against the sky. Match the roof, bays, entrances and street-level details.
5. **Make the street belong here.** Where the map has no height, the game guesses one. Correct the 20–40 houses people see from the start and the street sights in `book.json`. `at` lies inside the house, `sure` runs from 0.6 to 1.

   ```json
   [{ "at": [42.370285, -83.469676], "name": "Corner cafe", "source": "https://www.openstreetmap.org/node/…", "sure": 0.8,
      "wall": "brick", "color": "#a17b65", "trim": "#f3c780", "floors": 2, "windows": "punched", "top": "cornice",
      "signs": [{ "text": "CAFE", "shape": "band", "street": "Main Street", "board": "#214539", "ink": "#efdcaa", "light": "lit" }] }]
   ```

   [All allowed words](../tools/book-rules.mjs) are in one file. Note wider gaps in NOTES.md, such as a railway crossing without tracks.

| Before | After | Example from the game |
| --- | --- | --- |
| A pin at the foot of a tower fills the frame with a wall. | Back up across a park until the whole skyline fits. | [Space Needle from Kerry Park](../docs/kerry-park.jpg) |
| A market seen from the side loses its sign. | Stand in the street that leads to it, with the sign at the end. | [Pike Place Market](../docs/pike-street.jpg) |
| A plain downtown street could be anywhere. | Give it its own roofs, signs and trees, and the hill at its end. | [Ninth Street in Steamboat Springs](../docs/steamboat-springs.jpg) |

## Make one landmark

Use [the kit](../src/landmarks/kit.ts) and the [Landmark type](../src/landmarks/index.ts). Replace the numbers in this starter with real measurements.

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

- Run `npm run city -- outline way/32113664 215` with your building and the bearing its front faces (this one is the Idaho State Capitol). If the search shows only a node, look up the building’s way on openstreetmap.org. It prints the centre, exact bearing, size, `clear` and `body`, ready to paste. Look up the height.
- Use the same name as its sight, so that the camera and the checks find it. Model in metres. Ground is `y = 0`. Build the front towards −z. Seen from the front, **+x is on your left**. Test that with one word of lettering first. `look` is where the **front** faces.
- Let the base reach into slopes. `body` holds solid x,z outlines **before** rotation. Leave openings between piers.
- Try `new Facade().ring(...).mesh()` for windows, `lathe` for a dome, `plate` for an arch and `bar` for beams. Combine coloured parts with `made` once per material. Use `lights` with `shine` or `flood` for night. Make anything flat on the ground, such as a sports field, one plane with one painted texture. Stacked planes flicker.
- Stay within **60,000 triangles, 24 draws and 16 ms per model**, and **300,000 triangles and 100 draws per city**. Aim well below. Split a large complex into independent pieces.

| Option | What it does |
| --- | --- |
| `clear` | Removes map buildings whose middle is within this many metres. Check the neighbours from above. |
| `spots` | More such circles, `[x, z, radius]` in the model's own frame, for annexes and canopies. |
| `frontage` | `{ width, noParking }` removes the game's own shop signs across this width and parked cars within this radius. |
| `fit` | Gets the height of the ground, to lay long or sloping parts on it. |
| `stadium` | `{ outline, floor }`, the outer wall and half the size of the level ground inside. |
| `move` | Runs every frame, for light at night. Never build geometry in it. |

### Places of Seattle

Seattle has so many models that a ride there begins without most of them. Each place is a file `src/landmarks/places/<name>.ts` that exports one array of `Landmark`. Run `node tools/places.mjs` after adding a file, and again whenever a name, position, bearing, clearing or outline has changed. It writes `src/landmarks/places/index.ts`, the short list the map needs at the start. A test compares both.

The file itself is fetched and built once somebody comes within 1.5 km, on phones nearer, and let go 1 km farther out. Set `near`, in metres, for what is seen from farther away: about forty times its height. What its `visit` has added to the walkways and bystanders of the world goes with it. Add them at once, not after waiting for a file.

## Look, fix, repeat

```sh
npm run city -- look portland-oregon both
npm run city -- look portland-oregon "Fox Theatre" --at 42.33835,-83.0515,285,14 --at 42.3383,-83.0514,290,12
```

The first photographs the whole ride by day and by night, or by day only without `both`. Each run gets a new folder. Open every `sheet-….jpg`. Each row shows the view from the bike, from above and your photo.

The second tries up to 12 standing points for one sight, or for `start`, written as `lat,lon,look,up`. Copy the best line into city.ts.

Amber headings need a closer look. The tool measures how much of a landmark is in clear view, not whether it looks right. Close a view that is meant to be that way with a line such as `- Table Rock: an open hilltop` under `## Reviewed views` in NOTES.md.

**Repeat until all of this is true.**

- The start shows the best-known sight large and unblocked. It would work as a postcard.
- At least four in five sights could not be mistaken for another city.
- Every landmark is at least 60% in clear view and looks right at night too.
- Beside its photo, each model has the same outline, storeys, bays and colours. The back has windows and doors too.
- No picture shows a bare wall, the inside of a tree, a floating part or flickering lines.

**Then do the blind test.** Give only `blind.jpg` from the last round to a fresh agent and ask "Which city is this, and what does each picture show?" Compare with `blind-answers.txt`, improve what it calls ordinary and write the result into NOTES.md.

## Checklist before publishing

- [ ] The list above is true, or the gap is in NOTES.md.
- [ ] Use only open data and free licences. For every source give the author, URL, licence and use under `## Sources`. Never use Google Maps, Street View or Earth. No logos, copied models or pictures of real people.
- [ ] No keys, trackers, network services or new packages. Only your city files changed.
- [ ] `npm run city -- check portland-oregon` passes. The first ride must start within **5 seconds**. If maps time out, retry on an idle machine. If a test fails that is not about your city, leave it alone and carry on. The pull request will say so.

## Hand it in

Make small commits as you go. **The name and e-mail in them become public.** So before the first one, set both for this clone only: `git config user.name "Ride Any City contributor"` and `git config user.email "noreply@example.com"`, or the noreply address of the person’s GitHub account. At the end commit, take one last round with `look portland-oregon both` and run

```sh
npm run city -- hand-in portland-oregon
```

It publishes nothing. It writes the pull request and prints one message for your person: a sign-in if needed, the public name to credit and an OK. **Wait for a clear yes.** Then run the commands it prints.

A person reviews the ride. A merged city starts under **Coming soon**. Only the maintainer moves it to **Currently available**.
