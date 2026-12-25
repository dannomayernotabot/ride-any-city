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

Use Git, Node 24 with npm, Google Chrome with WebGL2 and an internet connection for the game's maps. Install the GitHub CLI (`gh`) for handoff. From a fresh checkout run the following. Skip the first two lines if you are already in the repo.

```sh
git clone https://github.com/dannomayernotabot/ride-any-city
cd ride-any-city
npm install
npm run city -- new "Portland, Oregon"
git switch -c city/portland-oregon
```

Use your city in place of Portland. The command prints the folder name, called the slug. Use it in every command below. To choose one yourself, try `npm run city -- new "São Paulo" sao-paulo`. Check [the existing menu](../src/places.ts) and the folders first. Improve an existing city in its folder. If it still lives in the engine, propose moving it separately.

Work only in `cities/<slug>/`. [Detroit](detroit/city.ts) is a complete example, and [Steamboat Springs](steamboat-springs/city.ts) shows how far you can take it. Vite finds these folders by itself. No central list to edit.

- **city.ts** holds [the small city record](../src/city.ts). Fill in a public author name, two-letter lower-case country code and starting point before opening the game. Keep `state: 'soon'`. Import types only.
- **NOTES.md** starts as your work list. Record sources, what you checked and what is missing. Keep the `## Sources` heading. Its text goes into the site's public `licenses.txt` automatically, alongside [the shared credits](../public/licenses.txt). Check it at `/licenses.txt` on the dev server.
- **landmarks.ts** is optional. The game fetches it only near your city. Create it when you start modelling.

## Build the ride in this order

1. **Start with the view.** Pick a public street where a local would recognise the city in a second. Look up coordinates on [OpenStreetMap](https://www.openstreetmap.org/). Put the rider on clear ground, with room to pedal. Run `npm run dev`, open the printed URL and choose your city. Press `L` for Landmarks and `T` to change the light. Stop the server with Ctrl+C when finished.
2. **Choose 10–15 sights.** Mix famous buildings with streets, parks, neighbourhoods and long views. Put each within 30 km of the start. Give the rider a real standing point and a bearing, then ride away from it. Try this shape in `stops` with your own values.

   ```ts
   { name: 'Fox Theatre', kind: 'Stage', lat: 42.33835, lon: -83.05150, look: 285, exact: true, up: 14 },
   ```

   Latitude comes first. South and west are negative. `look` goes clockwise from north (0), through east (90), south (180) and west (270). `up` tilts the view in degrees. Use `exact: true` on open ground. Omit it to find a nearby street. Pick a [kind](../src/guide.ts) that fits.
   After the sights you can add useful addresses such as a grocery store or a trailhead. Give each an `everyday` description, for example `everyday: 'Groceries'`. These appear under Everyday in Landmarks and are checked separately from the 10–15 sight count. Omit `look` for a shop address if you want the game to find a street facing it.

3. **Build the 5–10 landmarks people know best.** Start with the outline against the sky. Match the roof, bays, entrances and street-level details. Compare with freely licensed real views from the same direction.
4. **Make the street belong here.** Check houses, trees, street furniture, colours and light. Use local details in your models. Note wider gaps in NOTES.md. Send engine improvements in a separate pull request.

| Before | After | Example from the game |
| --- | --- | --- |
| A pin at the foot of a tower fills the frame with a wall. | Back up across a park until the whole skyline fits. | [Space Needle from Kerry Park](../docs/kerry-park.jpg) |
| A market seen from the side loses its sign. | Stand in the street that leads to it, with the sign at the end. | [Pike Place Market](../docs/pike-street.jpg) |
| A plain downtown street could be anywhere. | Give it its own roofs, signs and trees, and the hill at its end. | [Ninth Street in Steamboat Springs](../docs/steamboat-springs.jpg) |

## Make one landmark

Use [the kit](../src/landmarks/kit.ts) and the [Landmark type](../src/landmarks/index.ts). This small starter shows how a stone base and a metal cap fit together. Replace the sample dimensions and coordinates with real measurements before using it.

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

- Put the model at its real centre. Use the same name as its sight so the checker can test the direction. Model in metres. Ground is `y = 0`. East is +x, south is +z. Build the front towards −z. Here `look` is the direction the **front** faces. To see an east-facing front, stand east of it looking west.
- Measure width and depth on an open map. Check height against published dimensions. Extend the base into slopes. `body` holds solid x,z outlines **before** rotation. Leave openings between piers. Use the smallest `clear` radius in metres that removes the old map building by its centre. Check the neighbours from above.
- Try `new Facade().ring(...).mesh()` for windows, `lathe` for a dome, `plate` for an arch and `bar` for beams. Combine coloured parts with `made` once per material. Use `lights` with `shine` or `flood` for night. Never rebuild geometry in `move`.
- Stay within **60,000 triangles, 24 draws and 16 ms per model**, and **300,000 triangles and 100 draws per city**. Aim well below these ceilings. The game gives nearby builds a 60 ms opening slice, then starts at most one more per frame. Split a large complex into independent pieces. Each `build()` runs synchronously. The check reports the median of three builds per model.

## Look, fix, repeat

```sh
npm run city -- look portland-oregon
npm run city -- look portland-oregon night
```

These commands build and serve the game themselves. They use the installed Chrome through Playwright. If Chrome cannot start, install it or set `CHROME_PATH` to its executable. Check graphics acceleration if WebGL fails.

Open `city-pictures/portland-oregon/day/sheet.jpg` and the full-size pictures beside it. Each row pairs the bike view with the view from above. Night has its own folder. Save a copy of each round outside the repo before rerunning. **Do at least three rounds.**

1. Check the start and each landing. Fix walls, water and wrong bearings. Use the overhead view to move a pin across the street.
2. Compare each view with an open reference. Fix scale, silhouettes, orientation, blocked views and duplicate buildings. Ride around the back.
3. Look again by day and night. Check the first few metres on the bike and what a local would miss. Record changes and remaining gaps.

Amber headings need a closer look. If the game moved you off a wet pin, find the dry spot on the map and use it directly. The check fails for a start in water or a wet landing. A sight with a dry landing nearby gets a warning. An empty horizon may be intentional. A clean report cannot tell you whether the right building is in the picture.

## Checklist before publishing

- [ ] The start, sights, models and three rounds above are complete. Explain any gaps.
- [ ] Use only open data and free licences. For every source give the author, URL, licence and use under `## Sources` in NOTES.md. Verify the served credits. Never use Google Maps, Street View or Earth. No logos, copied models or pictures of real people.
- [ ] No keys, trackers, network services or new packages. Keep only your city files in the diff. Limits are 8 KiB for city.ts, 128 KiB for landmarks.ts and 16 KiB for NOTES.md.
- [ ] Run `npm run city -- check portland-oregon`. Fix failures and repeat. It checks files, common forbidden code, types, tests, a production build, landings and model costs. It measures the first ride in a fresh Chrome profile with the opening flight skipped. Stay below **5 seconds**. If maps time out, check the connection and retry on an idle machine. Review the diff for things the scan cannot judge, especially licences.
- [ ] Save the printed Markdown table and final picture sheet for the [pull request template](../.github/pull_request_template.md).

## Hand it in

Make small commits as you go, for example `git add cities/portland-oregon` then `git commit -m "Start the Portland ride at the river"`. Check `git status --short`, `git diff origin/main...HEAD` and `gh auth status`. If needed, sign in with `gh auth login`.

**Before publishing**, show your person the GitHub account, destination, branch, changes, credits, pictures and proposed title and body. Get their agreement. Use the signed-in login in place of `LOGIN`. Fill out the template in a file outside the repo. Fork once and push to the fork.

```sh
gh repo fork dannomayernotabot/ride-any-city --clone=false --remote=false
git remote add fork https://github.com/LOGIN/ride-any-city.git
git push -u fork city/portland-oregon
gh pr create --repo dannomayernotabot/ride-any-city --base main --head LOGIN:city/portland-oregon --title "Ride through Portland, Oregon" --body-file ../city-pr.md
```

Attach the sheet to the pull request description on GitHub. Keep pictures out of Git. Tests run automatically. A person reviews the ride. A merged city starts under **Coming soon**. Only the maintainer changes the state to `ready` for **Currently available**.
