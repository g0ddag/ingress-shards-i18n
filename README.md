<div align="center">

<img src="docs/assets/logo.png" width="160" alt="Ingress Shards Map logo">

# Ingress Shards Map

**Interactive 2D and 3D map of historic Ingress Shard and XM Anomaly data.**

[![Live App](https://img.shields.io/badge/live_app-shards.ingress.observer-0ea5e9?style=flat-square&logo=googlechrome&logoColor=white)](https://shards.ingress.observer/)
[![React & MUI](https://img.shields.io/badge/React_19_·_MUI_9-007fff?style=flat-square&logo=mui&logoColor=white)](https://mui.com)
[![Leaflet & CesiumJS](https://img.shields.io/badge/Leaflet_·_CesiumJS-199900?style=flat-square&logo=leaflet&logoColor=white)](https://cesium.com)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare-Pages-f38020?style=flat-square&logo=cloudflarepages&logoColor=white)](https://shards.ingress.observer/)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](LICENSE)

[Preview](#preview) · [Features](#features) · [Adding Data](#adding-data-to-project) · [Development](#development) · [Deployment](#cloudflare-pages-deployment) · [Upstream Sync](#upstream-sync) · [Configuration](#shards-configuration)

</div>

---

Interactive map of historic Ingress Shard and XM Anomaly data, deployed at [shards.ingress.observer](https://shards.ingress.observer/). Built with React, TypeScript, and Material UI, using Leaflet and MapLibre GL for the 2D map and CesiumJS for perspective city and globe views.

> [!TIP]
> **Explore live at [shards.ingress.observer](https://shards.ingress.observer/)** or browse the **[2026 Year in Review](https://shards.ingress.observer/review/2026/)**.

This is a fork of [ingress-shards/ingress-shards.github.io](https://github.com/ingress-shards/ingress-shards.github.io). Thanks to [Yeggstry](https://github.com/Yeggstry) and [Nick Young](https://github.com/neon-ninja) for the original project this builds on. The original MIT copyright and permission notice is retained in [LICENSE](LICENSE).

---

## Preview

<div align="center">
<table>
  <tr>
    <th align="center">Season Overview · 2D</th>
    <th align="center">City &amp; Wave View · 2D</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/series-overview-2d.jpg" width="420" alt="Apollo season overview in the 2D map"></td>
    <td align="center"><img src="docs/assets/site-wave-2d.jpg" width="420" alt="Helsinki Wave 2 with Portals, Shards, links and faction scores"></td>
  </tr>
  <tr>
    <th align="center">Shard Animation Controls · 2D</th>
    <th align="center">Light Theme · 2D</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/animation-controls-2d.png" width="420" alt="Helsinki with looping, 2x speed and per-link Shard animation enabled"></td>
    <td align="center"><img src="docs/assets/site-light-theme.jpg" width="420" alt="Helsinki event map in the light theme"></td>
  </tr>
  <tr>
    <th align="center">Season Globe · 3D</th>
    <th align="center">City &amp; Curved Links · 3D</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/series-overview-3d.jpg" width="420" alt="CesiumJS season globe with the 3D season picker"></td>
    <td align="center"><img src="docs/assets/site-terrain-3d.jpg" width="420" alt="CesiumJS city view with curved links, Shards, Targets and the wave picker"></td>
  </tr>
</table>
<table>
  <tr>
    <th align="center">繁體中文 · Localisation</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/localisation-zh-hk.jpg" width="520" alt="Apollo site view in Traditional Chinese"></td>
  </tr>
</table>
</div>

---

## Features

- **Ingress Intel Telemetry:** Parses Shard jump, Ornamented Portal, and Target Portal JSON exports from [Ingress Intel](https://intel.ingress.com/).
- **Season & City Views:** Displays Portal Ornaments, Target Portals, faction scores, Shard movements, links, country flags, official season points, upcoming dates, and site search. Multi-wave events support per-wave filtering while keeping the full score table visible, and series data loads on demand.
- **Shared 2D & 3D Animation Controls:** Play or pause Shard movement, toggle continuous looping, pick `0.5×`, `1×`, `2×`, or `4×` playback speed, or filter playback to Shards traversing a single selected link. Controls appear whenever the active city or wave contains animated Shard routes (looping and link filtering are off by default).
- **CesiumJS 3D Globe & City View:** Loaded on demand when entering 3D view, using keyless Esri gray canvas imagery and optional Cesium World Terrain at city scale. Links arc smoothly above the surface between Portals while season and wave pickers stay available without returning to 2D. Inspired by [homanw104/iitc-next](https://github.com/homanw104/iitc-next) and its [r/Ingress introduction](https://www.reddit.com/r/Ingress/comments/1ty6av5/i_made_a_new_iitc/).
- **Adaptive Themes & Basemaps:** Independent dark and light interface themes switching between CARTO Positron / Dark Matter vector basemaps in 2D and Esri Light / Dark Gray Canvas imagery in 3D, plus a 2D elevation hillshade overlay and GCJ-02 label alignment for Google Hybrid in mainland China.
- **Annual Year in Review:** Standalone annual telemetry summaries linked from the season details panel (for example, [/review/2026/](https://shards.ingress.observer/review/2026/)).
- **Localisation:** Supports English (UK), English (US), Simplified Chinese (`zh-CN`), and Traditional Chinese (`zh-Hant`). Official Ingress event names remain untranslated when no official localisation exists.

---

## Assumptions Made

Distances are calculated with the [Haversine formula](https://rosettacode.org/wiki/Haversine_formula), using the Mean Earth Radius (`6371km`). General understanding is that Niantic uses the same calculation for distances.

The colour of each portal is based on the last relevant action which occurred at that portal:

- The same colour as the last link which the shard jumped along.
- The colour of the portal when the shard spawned (may be neutral).

Portal alignment at the time a shard despawns is deemed not relevant for display, though it is included in the portal history tooltip.

---

## Adding Data to Project

To include new data on the shard map, make the following updates:

- **New series:** Add an entry in `conf/series_metadata.json` (prefer Niantic's series ID, such as `2025-plusbeta` for +Beta). Event branding, ornament styles, and shard/target mechanics live in `conf/event_blueprints.json`.
- **Official season points:** Add or update the matching entry in `conf/series_results.json`. Keep each scoring programme (for example, `xm-anomaly` and `first-saturday`) separate and record its source URL, status, and update date. `displayScore` defines the season points shown above the map and records which programmes contribute to them. Never calculate season points from shard and link counts in individual site data.
- **Event JSON exports:** Place files in the matching series folder under `data/` (for example, `data/2025-plusbeta/`). Files matching `shard-jump-times-*.json`, `ornamented-portals-*.json`, and `target-portals-*.json` are parsed and matched to the site and date automatically; multiple jump exports for the same site are merged by fragment ID.
- **Validation reports:** Build-time validation and statistics reports are written to `gen/reports/` (see [docs/validation-and-reporting.md](docs/validation-and-reporting.md)).

---

## Development

### Requirements

- A current Node.js LTS release
- [uv](https://docs.astral.sh/uv/)

### Setup & Commands

```sh
npm install
uv run --with-requirements requirements.txt npm start
```

Optional local build variables (`CARTO_API_KEY`, `CESIUM_ION_TOKEN`) can be placed in a git-ignored `.secrets` file (see [.secrets.example](.secrets.example)).

| Command | Description |
| --- | --- |
| `uv run --with-requirements requirements.txt npm run validate` | Clean, geocode, process/validate data, and build `dist/` |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`; requires `gen/` from `prepare:data` or `validate`) |
| `npm test` | Run unit tests (3D geometry/terrain and GCJ-02 offset) |
| `npm run analyze` | Production build with Webpack bundle analyzer report |

The UI entry point is `src/js/index.tsx`. React components live in `src/js/ui/react`, 2D/3D map rendering and basemaps live in `src/js/ui/map`, and localisation dictionaries live in `src/js/i18n/index.ts`. `src/js/ui/react/liquid-glass` holds [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) controls copied verbatim: do not edit them, copy them again to update. Tailwind is only there for their classes (`src/assets/liquid-glass.css`). Per-series processed data is generated under `gen/data/` during `prepare:data`.

---

### Keeping it at 60 frames a second

- **2D:** all moving Shards of a view belong to one `ShardMotionLayer` with a single animation loop, and each is an image whose transform alone changes. Do not go back to one animated polyline per Shard: every one of them is projected and painted again in each frame.
- **3D:** the globe draws only when something has changed (`requestRenderMode`), so call `keepRendering()` after adding anything to the scene. Moving Shards are billboards of one collection, and their crystal models exist only near the camera. Popup HTML is made when a popup opens.
- **UI:** panels over the map are solid. A `backdrop-filter` there is drawn again for every frame of a moving map.

---

## Cloudflare Pages Deployment

`https://shards.ingress.observer/` is the Cloudflare Pages project `ingress-shards-i18n`, connected to this repository: Cloudflare builds and deploys every push to `master` automatically.

| Setting | Value |
| --- | --- |
| Production branch | `master` |
| Build command | `python -m pip install --prefer-binary -r requirements.txt && npm run build` |
| Build output directory | `dist` |
| Root directory | `/` |

Optional build variables:

- `CESIUM_ION_TOKEN`: Enables Cesium World Terrain in the 3D view (use a public token with only `assets:read`, restricted to the World Terrain asset and the production domain; without it, the 3D view falls back to the WGS84 ellipsoid).
- `CARTO_API_KEY`: Appended to CARTO vector basemap style URLs.
- `SITE_URL`: Overrides the canonical and Open Graph URL (`https://shards.ingress.observer/` by default).

Pages builds (`CF_PAGES`) emit root-relative asset URLs and show `branch@commit` (from `CF_PAGES_BRANCH` / `CF_PAGES_COMMIT_SHA`) as the version in the details panel (`APP_VERSION` overrides it). Other production builds keep the GitHub Pages project subpath (`PUBLIC_PATH` overrides it).

The build runs the geocoder, processes and validates source data, computes statistics, and bundles the React/TypeScript application with Webpack. [`.github/workflows/release.yml`](.github/workflows/release.yml) runs `semantic-release` on pushes to `master` to tag releases and upload zipped `dist` archives (skipping upstream PR comments and keeping GitHub Pages deployment disabled unless the repository variable `DEPLOY_GITHUB_PAGES` is set to `true`).

---

## Upstream Sync

[`.github/workflows/sync-upstream.yml`](.github/workflows/sync-upstream.yml) checks [ingress-shards/ingress-shards.github.io](https://github.com/ingress-shards/ingress-shards.github.io) daily. A clean merge (lockfile-only conflicts are regenerated) that passes the build, typecheck, and tests is pushed to `master`, which Cloudflare Pages then deploys. Anything else is pushed to the `upstream-sync` branch with a pull request for manual review.

Add a `SYNC_TOKEN` secret (fine-grained PAT with Contents, Workflows, and Pull requests read/write on this repository) so merges that change workflow files can be pushed (`GITHUB_TOKEN` cannot push workflow changes).

---

## Shards Configuration

Published configuration JSON endpoints:

- [Event blueprints](https://shards.ingress.observer/public/conf/event_blueprints.json)
- [Series metadata](https://shards.ingress.observer/public/conf/series_metadata.json)
- [Official series results](https://shards.ingress.observer/public/conf/series_results.json)
- [Series geocode](https://shards.ingress.observer/public/conf/series_geocode.json)
- [Map version](https://shards.ingress.observer/public/conf/version.json) (used to check for configuration updates)

---

## Third-Party Assets & Licence

The segmented controls and the play button are [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) (MIT, see [its licence](src/js/ui/react/liquid-glass/LICENSE)), built on UI SDK (`@ui-sdk/core` and `@ui-sdk/react`, Apache-2.0).

The alternate Enlightened and Resistance faction symbols are adapted from [cr0ybot/ingress-logos](https://github.com/cr0ybot/ingress-logos) and are licensed under [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/). Ingress names and faction marks belong to their respective trademark owners.
