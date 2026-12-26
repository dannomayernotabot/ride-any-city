# Jetpack City

Ride a bike or fly a jetpack through a real city, right in your browser. Start in Seattle, or search for any other city or address and ride there. Nothing to install, no account. It works on computers and phones, and looks best on a computer.

**[Start riding in Seattle](https://jetpackcity.com)** &nbsp;·&nbsp; **[Add your own city](#add-your-own-city)**

https://github.com/user-attachments/assets/680404b1-f46d-4607-a99d-ca63190c331c

## Add your own city

**Give one prompt to your AI agent. It does all the work.** We expect nothing else from you. No coding, no design.

1. **Copy this prompt** and replace `<city>` with the city, region and country.

   ```text
   Add <city>. Clone https://github.com/dannomayernotabot/jetpack-city and follow cities/README.md, setup included.
   Check sights and ordinary streets against real photos and open data, and keep fixing until two fresh rounds find no obvious flaws.
   Do all the work yourself. Ask me only for a sign-in or my OK, then open a pull request.
   ```

2. **Paste it into any AI coding agent** on your computer: Codex, Cursor, Claude Code, Gemini CLI, GitHub Copilot or any other. A plain chat can’t do it.

**That’s it, you’re done.** Your agent builds and tests the city, shows you pictures, asks for your OK and sends it to us through GitHub. No GitHub account? Your agent shows you where to make a free one. We review the city, then it joins the menu.

### Why we need your help

You can already ride in any city, but only a few feel like the real place. We want to add many more over time. That’s a lot of work, even for an AI agent. It has to learn what the place is known for, model the landmarks, ride around and fix whatever looks wrong. All of that uses up tokens, the units AI use is measured in, and ours aren’t unlimited.

So if you have tokens to spare, give them to a city you love.

## Where you can ride

| Seattle | Steamboat Springs, Colorado |
| --- | --- |
| ![The Space Needle, downtown Seattle and Mount Rainier from Kerry Park](docs/kerry-park.jpg) | ![Snow on Ninth Street in Steamboat Springs, with Howelsen Hill at its end](docs/steamboat-springs.jpg) |
| Where most of our work goes: Pike Place Market, the Space Needle, a football game at Lumen Field, the Ballard Locks and more. | Downtown, the ski hills and the hot springs. [Find your way around](docs/steamboat-springs.md). |

New York and Detroit have early versions. Everywhere else, the game builds the streets, hills and buildings from open map data while you ride.

## Riding

| Key | What it does |
| --- | --- |
| `W` `A` `S` `D` or arrows | Pedal, steer, brake |
| `Shift` | Sprint |
| `Space` | Hop |
| `J` | Jetpack on, and again to come straight down onto whatever is below: a street, a field, a roof. `Space` climbs, `Q` sinks, `Shift` flies faster |
| `L` | List of landmarks. Pick one to go there |
| `T` | Day or night |
| `V` | See the rider, or ride from the saddle |
| `C` | Ride in another city |
| `N` `B` `M` `R` | Labels, bell, sound, back to the street |
| Drag | Look around |

**On a phone,** hold a finger on the screen to pedal, and slide it to steer. A second finger looks around. Double-tap to fly, and again to come down. In the air, hold **Up** to climb. The longer you hold the screen, the faster you fly. Everything else is behind the menu button.

Click or tap the round map to open a large one. Search it for a place or an address, or pick any point to drop in right there.

The link button copies a link to where you are.

## Run it yourself

You need [Node.js](https://nodejs.org/) 22.12 or newer.

```sh
git clone https://github.com/dannomayernotabot/jetpack-city.git
cd jetpack-city
npm install
npm run dev
```

[How it works](docs/how-it-works.md) explains how a city is built from open data, what is real and what is made up.

## If something goes wrong

- **It does not start.** Use an up-to-date browser. The game needs WebGL 2. If it says so, turn on graphics acceleration in your browser’s settings or try another browser.
- **The page stops on a phone.** Close other tabs and apps, then open it again. It starts with less detail after that.
- **The city does not load.** The map comes from free public servers that are sometimes busy. Wait a moment and press **Try again**.
- **You found a mistake.** [Open an issue](https://github.com/dannomayernotabot/jetpack-city/issues/new) and paste what the link button copies, so that we see the same spot. Wrong streets and missing houses are best fixed in [OpenStreetMap](https://www.openstreetmap.org/).
- **You want a city but can’t add it yourself.** [Request it here](https://github.com/dannomayernotabot/jetpack-city/issues/new?template=city.yml).

## Privacy

This site sets no cookies and shows no ads. It counts visits with [GoatCounter](https://www.goatcounter.com/help/privacy), so its author sees daily totals: how many people came, from which site and country, with which browser and screen size, and which cities they opened. A place that isn't in our city menu is only counted as "Another place". Where you ride in a city and what you search for are never part of the count. GoatCounter keeps your IP address in memory for up to eight hours, so that it counts you only once, and never stores it. A copy of the game on another address counts nothing.

Your browser keeps a few small notes for your next visit: your choices for sound, labels and view, and which hints you no longer need. A phone also notes how the last start went, so that the game can show less if the phone ran out of memory. These notes never leave your device.

The pages are hosted by GitHub Pages, and your browser talks directly to the services listed below. All of them see your IP address. The map services also see which parts of the map you load. The search service, Photon, sees what you type or the coordinates you enter. If you search on the large map, it also sees roughly where you are in the city. When we have no list of landmarks for a city, your browser also asks Wikipedia for the sights around you, so Wikipedia sees which area you are in.

## Data and thanks

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The idea comes from [bikearoundnyc.com](https://bikearoundnyc.com) and [ridearoundsf.com](https://ridearoundsf.com). Go ride those too. This project shares no code or art with them.

<details>
<summary>All sources and their licenses</summary>

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL, in [OpenMapTiles](https://openmaptiles.org/) form, served by [OpenFreeMap](https://openfreemap.org/).
- The Ballard Locks use OpenStreetMap outlines and public-domain elevations from the [U.S. Geological Survey](https://www.usgs.gov/3d-elevation-program) (NAVD 88).
- Heights from the [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS, with [these sources](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- Outlines, heights, uses and materials of buildings from [Overture Maps](https://overturemaps.org/), under the ODbL, with [these sources](https://docs.overturemaps.org/attribution/). If it cannot be reached, the street map has to do.
- Woods from [ESA WorldCover](https://esa-worldcover.org/) 2021 (CC BY 4.0), as part of Overture Maps. © ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.
- Finer heights of the land, where there are any, from [Mapterhorn](https://mapterhorn.com/), with [these sources](https://mapterhorn.com/attribution).
- Aerial photos of the United States from [The National Map](https://www.usgs.gov/programs/national-geospatial-program/national-map) of the U.S. Geological Survey, in the public domain. You never see the photos themselves. Without them, trees are scattered by chance.
- The houses and trees along Aspen Street in Steamboat Springs were measured on the public-domain USGS [3DEP](https://www.usgs.gov/3d-elevation-program) laser scan CO_CONMGaps_D24 (2024). Outlines also draw on OpenStreetMap and the city's 2003 building layer. The city's 2016 aerial was a visual reference for roofs, trees, paths, drives, fences and poles. Building years came from the Routt County and City parcel layer. House styles, fences and porch lamps draw on the city's 2025 Historic Preservation Design Guidelines.
- The trees of Seattle: [City of Seattle open data](https://data-seattlecitygis.opendata.arcgis.com/) (street trees; tree crowns 2021, made by the University of Vermont Spatial Analysis Laboratory for the city), published for public access and use, no formal licence stated. The tree files in `public/seattle/` are made from it by `tools/seattle/`.
- The bus stops and street corners of Seattle: [City of Seattle open data](https://data-seattlecitygis.opendata.arcgis.com/) (street signs; traffic signals), published for public access and use, no formal licence stated. `transit.json` and `stops.json` in `src/assets/seattle` are made from it by `tools/seattle/transit.mjs`.
- The retaining walls of Seattle: [City of Seattle open data](https://data-seattlecitygis.opendata.arcgis.com/) (retaining walls). `public/seattle/walls.bin` is made from it by `tools/walls.mjs`.
- The lanes, exits and destinations of the freeways around Seattle: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). `public/seattle/lanes.bin` is made from it by `tools/seattle/freeways.mjs` and is under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/) too.
- The fronts and signs of known buildings in Seattle and Steamboat Springs were noted down from public pages. Every entry names its source, in `tools/seattle/book/` and `cities/steamboat-springs/book.json`.
- More sources for [Steamboat Springs](cities/steamboat-springs/NOTES.md#sources) and [Detroit](cities/detroit/NOTES.md#sources) are in their notes.
- Search by [Photon](https://photon.komoot.io/).
- Suggestions for places to see from [Wikipedia](https://www.wikipedia.org/), whose text is under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Brick, stone, asphalt, bark and the other surfaces are scans from [Poly Haven](https://polyhaven.com/textures), free for any use under CC0. The copies in `src/assets/mat/` and, with their heights, in `src/assets/ground/` are made smaller (`tools/pack-ground.mjs`). The lawn there is Grass004 from [ambientCG](https://ambientcg.com), also CC0.
- Trees, shrubs and ferns are put together from scanned needles, leaves and bark by [Poly Haven](https://polyhaven.com/models) and [ambientCG](https://ambientcg.com/), free for any use under CC0. `tools/plants/` makes the pictures in `src/assets/flora/`.
- People from the [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) library, under the MIT License. The copies in `src/assets/folk/` are made smaller, and the crowd in `src/assets/crowd/` is made from them.
- Vehicles by Open Robotics from [Gazebo Fuel](https://app.gazebosim.org/fuel), in the public domain except for the box truck, which is under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The copies in `src/assets/cars/` are rounded off, repainted and without badges.
- Built with [three.js](https://threejs.org/) (MIT), [earcut](https://github.com/mapbox/earcut) and [point-geometry](https://github.com/mapbox/point-geometry) (ISC), [pbf](https://github.com/mapbox/pbf) and [vector-tile](https://github.com/mapbox/vector-tile-js) (BSD 3-Clause).
- The street signs are set in [Overpass](https://overpassfont.org/), under the SIL Open Font License.

These services are free and shared by everybody. If you expect a lot of visitors on your own copy, please host the tiles yourself or support the people who do.

</details>

## License

[MIT](LICENSE) for the code. The map data keeps its own licenses, listed above. The terms for the people, vehicles, surfaces, plants and Seattle’s own data are in [licenses.txt](public/licenses.txt).
