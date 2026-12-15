# Cardiff Pubs

Tick off every proper pub in Cardiff, area by area. A local-first web app (installable PWA)
built with Expo, so the same code later ships to the App Store and Google Play.

- Web: served from GitHub Pages at `/pubs` (`experiments.baseUrl` in `app.json`).
- Data: `src/data/pubs.json`, built from the OpenStreetMap / FSA pull by
  `build_pubs_json.py` (in the parent `pub-tracker-cardiff` folder).
- Storage: ticks and settings live in the browser's IndexedDB. No account, nothing uploaded.

## Commands

```sh
npm install          # also copies the MapLibre worker into public/
npm run web          # dev server
npm test             # unit tests (Jest)
npm run typecheck
npm run build:web    # static export to dist/ (with 404.html)
```

## Credits

Pub data © OpenStreetMap contributors (ODbL). Map tiles by OpenFreeMap. Licensed premises
data from the Food Standards Agency (Open Government Licence).
