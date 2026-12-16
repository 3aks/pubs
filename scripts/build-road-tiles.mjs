// Builds extra offline road tiles (zoom 8-13) so the zoomed-out map shows every street,
// not only the main roads the standard tiles keep at those zooms.
// Input: an Overpass JSON of Cardiff highways (see the query in the comment below).
//   area["name"="Cardiff"]["admin_level"="6"]->.c;
//   way(area.c)["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|*_link)$"];
//   out geom qt;
// Output: public/map/roads/{z}/{x}/{y}.pbf, one layer "roads" with a "class" property.
import fs from 'node:fs';
import path from 'node:path';
import { GeoJSONVT } from '@maplibre/geojson-vt';
import { fromGeojsonVt } from '@maplibre/vt-pbf';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'public/map/roads');
const src = process.argv[2];
if (!src) throw new Error('usage: node scripts/build-road-tiles.mjs <overpass-roads.json>');

const CLASS = {
  motorway: 'major', trunk: 'major', primary: 'major', secondary: 'major',
  motorway_link: 'major', trunk_link: 'major', primary_link: 'major', secondary_link: 'major',
  tertiary: 'tertiary', tertiary_link: 'tertiary',
};
const els = JSON.parse(fs.readFileSync(src, 'utf8')).elements;
const features = els
  .filter((e) => e.type === 'way' && e.geometry?.length > 1)
  .map((e) => ({
    type: 'Feature',
    properties: { class: CLASS[e.tags.highway] ?? 'minor' },
    geometry: { type: 'LineString', coordinates: e.geometry.map((g) => [g.lon, g.lat]) },
  }));

const index = new GeoJSONVT({ type: 'FeatureCollection', features }, {
  maxZoom: 13, indexMaxZoom: 13, tolerance: 4, buffer: 32, extent: 4096,
});
const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};
const [W, S, E, N] = [-3.4, 51.35, -3.01, 51.6];
fs.rmSync(OUT, { recursive: true, force: true });
let count = 0;
let bytes = 0;
for (let z = 8; z <= 13; z++) {
  for (let x = lon2x(W, z); x <= lon2x(E, z); x++) {
    for (let y = lat2y(N, z); y <= lat2y(S, z); y++) {
      const tile = index.getTile(z, x, y);
      if (!tile || !tile.features.length) continue;
      const buf = fromGeojsonVt({ roads: tile }, { version: 2, extent: 4096 });
      fs.mkdirSync(path.join(OUT, `${z}/${x}`), { recursive: true });
      fs.writeFileSync(path.join(OUT, `${z}/${x}/${y}.pbf`), buf);
      count++;
      bytes += buf.length;
    }
  }
}
console.log(`${features.length} roads -> ${count} tiles, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
