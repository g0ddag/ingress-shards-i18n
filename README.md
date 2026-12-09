# Ingress Shards Map

Interactive map of historic Ingress Shard and XM Anomaly data, deployed at
[shards.ingress.observer](https://shards.ingress.observer/). The application
uses React, TypeScript and Material UI, with Leaflet and MapLibre GL for the 2D
map and CesiumJS for perspective city and globe views.

The map includes:

-   Shard jump JSON retrieved from the [Ingress Intel](https://intel.ingress.com/) site.
-   Season and city views with Portal Ornaments, Target Portals, faction scores,
    Shard movements, links, country flags and site search.
-   Per-wave filtering for multi-wave events and on-demand per-series data
    loading.
-   A CesiumJS 3D globe and city view with elevated curved links, animated
    Shards and optional Cesium World Terrain.
-   Shared 2D and 3D animation controls for playback, looping, speed and
    per-link filtering.
-   Annual year-in-review summaries (for example,
    [/review/2026/](https://shards.ingress.observer/review/2026/)).
-   English, Simplified Chinese and Traditional Chinese localisation.
-   Independent light and dark themes with matching CARTO vector basemaps in 2D
    and Esri gray canvas imagery in 3D, plus a 2D elevation hillshade overlay
    and GCJ-02 label alignment for Google Hybrid in mainland China.

This is a fork of [ingress-shards/ingress-shards.github.io](https://github.com/ingress-shards/ingress-shards.github.io). Thanks to [Yeggstry](https://github.com/Yeggstry) and [Nick Young](https://github.com/neon-ninja) for the original project this builds on.

The original MIT copyright and permission notice is retained in
[LICENSE](LICENSE).

## Season overview

Displays all event sites for a selected series, including official season
points, event-type artwork, upcoming dates, country flags and faction results
where available. The details panel supports searching sites by name and links to
annual year-in-review pages when present. The season picker can switch between
the archived event series or load custom data.

![Apollo season overview in the 2D map](docs/assets/series-overview-2d.jpg)

## City and wave view

Displays Portal, Shard, Link and faction-score details for an individual event
city. Multi-wave events can be filtered to inspect a single wave while keeping
the full score table visible.

![Helsinki Wave 2 with Portals, Shards, links and faction scores](docs/assets/site-wave-2d.jpg)

## Shard animation controls

City views provide the same animation controls in 2D and 3D:

-   Play or pause Shard movement.
-   Turn continuous looping on or off.
-   Choose 0.5×, 1×, 2× or 4× playback speed.
-   Select the link button, then click a map link to animate only Shards whose
    route traverses it. Select the button again to restore all links.

The controls only appear when the current city or wave contains animated Shard
routes. Looping and link filtering are off by default.

![Helsinki with looping, 2x speed and per-link Shard animation enabled](docs/assets/animation-controls-2d.png)

## CesiumJS 3D view

Switch to the CesiumJS view for a globe-scale season overview or a perspective
city view. CesiumJS is loaded on demand when entering the 3D view and uses
keyless Esri gray canvas imagery, with optional Cesium World Terrain at city
scale. City labels and event artwork stay readable on the visible hemisphere; at
city scale, links rise smoothly above the map and meet their Portals while Shard
movement and Target artwork stay aligned with the map surface. Season and wave
controls remain available without returning to 2D.

The 3D presentation was inspired by
[homanw104/iitc-next](https://github.com/homanw104/iitc-next) and its
[r/Ingress introduction](https://www.reddit.com/r/Ingress/comments/1ty6av5/i_made_a_new_iitc/).

![CesiumJS season globe with the 3D season picker](docs/assets/series-overview-3d.jpg)

![CesiumJS city view with curved links, Shards, Targets and the wave picker](docs/assets/site-terrain-3d.jpg)

## Themes

Both 2D and 3D views follow the independent light and dark interface themes,
switching between CARTO Positron / Dark Matter vector basemaps in 2D and Esri
Light / Dark Gray Canvas imagery in 3D.

![Helsinki event map in the light theme](docs/assets/site-light-theme.jpg)

## Localisation

The interface supports English (UK), English (US), Simplified Chinese,
Traditional Chinese (Hong Kong) and Traditional Chinese (Taiwan). Official
Ingress event names remain untranslated when no official localisation exists.

![Apollo site view in Traditional Chinese for Hong Kong](docs/assets/localisation-zh-hk.jpg)

## Assumptions made

Distances are calculated with the [Haversine formula](https://rosettacode.org/wiki/Haversine_formula), using the Mean Earth Radius (6371km). General understanding is that Niantic uses the same calculation for distances.

The colour of each portal is based on the last relevant action which occurred at that portal. This is either:

-   The same colour of the last link which the shard jumped along.
-   The colour of the portal when the shard spawned (may be neutral).

Portal alignment at the time a shard despawns is deemed to be not relevant for display, however it is included in the history (hover over portal).

## Adding data to project

In order to ensure that new data is included on the shard map, the following configuration changes are required to the project:

-   For a new series, add a new entry in _conf/series_metadata.json_. See other entries for example properties available.
    -   Is it preferable to use the same series ID as Niantic use i.e. 2025-plusbeta for the +Beta series.
    -   Event branding, ornament styles and shard/target mechanics are defined in _conf/event_blueprints.json_.
-   When Niantic publishes official season points, add or update the matching entry in _conf/series_results.json_. Keep each scoring programme (for example, `xm-anomaly` and `first-saturday`) separate and record its source URL, status and update date. `displayScore` defines the season points shown above the map and records which programmes contribute to them. Never calculate season points from shard and link counts in individual site data.
-   For new shard jump, ornamented portal or target portal data, enter it in the relevant series folder in _data_. For example, the +Beta series files are located in _data/2025-plusbeta_.
    -   Files matching `shard-jump-times-*.json`, `ornamented-portals-*.json` and `target-portals-*.json` are automatically parsed and matched to the site (and date) within the series. Multiple jump exports for the same site are merged by fragment ID.
    -   Build-time validation and statistics reports are written to `gen/reports/` (see [docs/validation-and-reporting.md](docs/validation-and-reporting.md)).

## Development

Requirements:

-   A current Node.js LTS release
-   [uv](https://docs.astral.sh/uv/)

Install dependencies and start the development server:

```sh
npm install
uv run --with-requirements requirements.txt npm start
```

Optional local build variables (`CARTO_API_KEY`, `CESIUM_ION_TOKEN`) can be
placed in a git-ignored `.secrets` file (see `.secrets.example`).

Useful checks:

```sh
uv run --with-requirements requirements.txt npm run validate
npm run typecheck
npm test
npm run analyze
```

`npm run typecheck` checks imports from `gen/` (such as `gen/series_geocode.json`),
so run `npm run prepare:data` or `npm run validate` first on a fresh checkout.

The UI entry point is `src/js/index.tsx`. React components live in
`src/js/ui/react`, 2D/3D map rendering and basemaps live in `src/js/ui/map`, and
localisation dictionaries live in `src/js/i18n/index.ts`. Per-series processed
data is generated under `gen/data/` during `prepare:data`.

## Cloudflare Pages deployment

`https://shards.ingress.observer/` is the Cloudflare Pages project
`ingress-shards-i18n`, connected to this repository: Cloudflare builds and
deploys every push to `main` on its own (no GitHub Action involved).

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `python -m pip install --prefer-binary -r requirements.txt && npm run build` |
| Build output directory | `dist` |
| Root directory | `/` |

Optional build variables: `CESIUM_ION_TOKEN` enables Cesium World Terrain in the
3D view (use a public token with only `assets:read`, restricted to the World
Terrain asset and the production domain; without it the 3D view falls back to
the WGS84 ellipsoid), `CARTO_API_KEY` is appended to the CARTO vector basemap
styles, and `SITE_URL` overrides the canonical and Open Graph URL
(`https://shards.ingress.observer/` by default).

Pages builds (`CF_PAGES`) emit root-relative asset URLs and show
`branch@commit` (from `CF_PAGES_BRANCH` / `CF_PAGES_COMMIT_SHA`) as the version
in the details panel; `APP_VERSION` overrides it. Other production builds keep
the GitHub Pages project subpath (`PUBLIC_PATH` overrides it).

The build runs the geocoder, processes and validates the source data, performs
the statistics pass, and then bundles the React/TypeScript application with
Webpack.

`.github/workflows/release.yml` runs `semantic-release` on pushes to `main` to
tag releases and upload zipped `dist` archives (skipping upstream PR comments
and keeping GitHub Pages deployment disabled unless the repository variable
`DEPLOY_GITHUB_PAGES` is set to `true`).

## Upstream sync

`.github/workflows/sync-upstream.yml` checks
[ingress-shards/ingress-shards.github.io](https://github.com/ingress-shards/ingress-shards.github.io)
daily. A clean merge (lockfile-only conflicts are regenerated) that passes the
build, typecheck and tests is pushed to `main`, which Cloudflare Pages then
deploys. Anything else is pushed to the `upstream-sync` branch with a pull
request for a manual merge.
Add a `SYNC_TOKEN` secret (fine-grained PAT with Contents, Workflows and Pull
requests read/write on this repository) so merges that change workflow files can
be pushed; `GITHUB_TOKEN` cannot push those.

## Third-party assets

The alternate Enlightened and Resistance faction symbols are adapted from
[cr0ybot/ingress-logos](https://github.com/cr0ybot/ingress-logos) and are
licensed under
[CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/).
Ingress names and faction marks belong to their respective trademark owners.

## Shards configuration

The configuration of the shards are available at the following locations:

-   [Event blueprints](https://shards.ingress.observer/public/conf/event_blueprints.json)
-   [Series metadata](https://shards.ingress.observer/public/conf/series_metadata.json)
-   [Official series results](https://shards.ingress.observer/public/conf/series_results.json)
-   [Series geocode](https://shards.ingress.observer/public/conf/series_geocode.json)
-   [Map version](https://shards.ingress.observer/public/conf/version.json) (used to check for configuration updates)
