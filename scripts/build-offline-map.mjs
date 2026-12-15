// Builds the bundled Cardiff map in public/map/, so the app needs no tile server:
//   cardiff.geojson     council boundary (OSM relation 1625787, via Nominatim)
//   tiles/{z}/{x}/{y}.pbf  OpenMapTiles vector tiles for the Cardiff box, z0-14 (from OpenFreeMap)
//   fonts/, sprites/    the glyphs and icons the styles use
//   style-light.json, style-dark.json  OpenFreeMap styles pointed at the files above
//
// Run rarely (the map data changes slowly):  node scripts/build-offline-map.mjs
// Data © OpenStreetMap contributors (ODbL), schema © OpenMapTiles, styles by OpenFreeMap.
import fs from 'node:fs/promises';
import path from 'node:path';

import bboxPolygon from '@turf/bbox-polygon';
import buffer from '@turf/buffer';
import difference from '@turf/difference';
import { featureCollection, polygon } from '@turf/helpers';
import intersect from '@turf/intersect';
import union from '@turf/union';
import polylabel from 'polylabel';

const OUT = path.join(import.meta.dirname, '..', 'public', 'map');
const UA = { 'User-Agent': 'cardiff-pubs-map-build/1.0' };
const BOX = { west: -3.40, south: 51.35, east: -3.01, north: 51.60 }; // Cardiff plus a margin
const MAX_ZOOM = 14;
const FONT_RANGES = ['0-255', '256-511', '8192-8447', '9984-10239'];
const ORIGIN = '{{ORIGIN}}'; // replaced at runtime with the site's origin + base path

async function get(url, as = 'json') {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: UA });
    if (res.ok) return as === 'json' ? res.json() : Buffer.from(await res.arrayBuffer());
    if (res.status === 404 && as === 'buffer') return null;
    if (attempt >= 4) throw new Error(`${res.status} ${url}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
}

async function write(rel, data) {
  const file = path.join(OUT, rel);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
}

const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

async function boundary() {
  const [hit] = await get(
    'https://nominatim.openstreetmap.org/lookup?osm_ids=R1625787&format=geojson&polygon_geojson=1&polygon_threshold=0.0003',
  ).then((d) => d.features);
  // Mainland only: the council area also takes in Flat Holm out in the channel, which we drop
  // and paint over as sea so only the city shows.
  const parts = hit.geometry.type === 'Polygon' ? [hit.geometry.coordinates] : hit.geometry.coordinates;
  const size = (p) => Math.abs(p[0].reduce((a, [x1, y1], i, r) => a + x1 * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y1, 0));
  const byArea = [...parts].sort((a, b) => size(b) - size(a));
  const mainland = { type: 'Polygon', coordinates: byArea[0] };
  const cardiff = { type: 'Feature', properties: { name: 'Cardiff' }, geometry: mainland };
  cardiffGeometry = mainland;
  await write('cardiff.geojson', cardiff);
  await write('islands.geojson', {
    type: 'FeatureCollection',
    features: byArea.slice(1).map((p) => buffer(polygon(p), 0.25, { units: 'kilometers' })),
  });

  // Fade: stacked "world minus Cardiff grown by d km" masks. Each adds a little paint, so the
  // map fades gradually from the city edge outwards instead of stopping at a hard line.
  const world = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
  const rings = [0, 0.4, 0.9, 1.5, 2.2, 3, 4, 5.5];
  const features = rings.map((km) => {
    const grown = km ? buffer(cardiff, km, { units: 'kilometers', steps: 4 }) : cardiff;
    const polys = grown.geometry.type === 'Polygon' ? [grown.geometry.coordinates] : grown.geometry.coordinates;
    return {
      type: 'Feature',
      properties: { km },
      geometry: { type: 'Polygon', coordinates: [world, ...polys.map((p) => p[0])] },
    };
  });
  await write('fade.geojson', { type: 'FeatureCollection', features });
  console.log(`boundary: ok, ${rings.length} fade rings`);
}

// App areas from the ONS ward boundaries (Dec 2024, generalised, OGL). City Centre is the same
// box pull_cardiff_pubs.py uses, cut out of Cathays and Butetown.
const WARD_TO_AREA = { Plasnewydd: 'Roath', Butetown: 'Cardiff Bay', Radyr: 'Radyr & Morganstown' };
const CITY_CENTRE = { south: 51.4745, north: 51.486, west: -3.187, east: -3.168 };

function labelPoint(feature) {
  const polys = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  const ring = (p) => Math.abs(p[0].reduce((a, [x1, y1], i, r) => {
    const [x2, y2] = r[(i + 1) % r.length];
    return a + x1 * y2 - x2 * y1;
  }, 0));
  const biggest = polys.reduce((a, b) => (ring(b) > ring(a) ? b : a));
  return polylabel(biggest, 0.0002);
}

// Drop ward parts that lie offshore (Butetown ward takes in Flat Holm).
function mainlandOnly(geometry, near) {
  if (geometry.type !== 'MultiPolygon') return geometry;
  const keep = geometry.coordinates.filter((p) => intersect(featureCollection([polygon(p), near])));
  return keep.length === 1 ? { type: 'Polygon', coordinates: keep[0] } : { type: 'MultiPolygon', coordinates: keep };
}

async function areas() {
  const url =
    'https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Wards_December_2024_Boundaries_UK_BGC/FeatureServer/0/query' +
    "?where=LAD24CD%3D%27W06000015%27&outFields=WD24NM&outSR=4326&f=geojson";
  const wards = (await get(url)).features;
  const box = bboxPolygon([CITY_CENTRE.west, CITY_CENTRE.south, CITY_CENTRE.east, CITY_CENTRE.north]);
  const near = buffer({ type: 'Feature', properties: {}, geometry: cardiffGeometry }, 1, { units: 'kilometers' });
  const out = [];
  const centre = [];
  for (const w of wards) {
    const ward = w.properties.WD24NM;
    let name = WARD_TO_AREA[ward] ?? ward.replace(' and ', ' & ');
    let geom = w;
    if (ward === 'Cathays' || ward === 'Butetown') {
      const inside = intersect(featureCollection([w, box]));
      if (inside) centre.push(inside);
      geom = difference(featureCollection([w, box])) ?? w;
    }
    out.push({ type: 'Feature', properties: { area: name }, geometry: mainlandOnly(geom.geometry, near) });
  }
  const cc = centre.length > 1 ? union(featureCollection(centre)) : centre[0];
  out.push({ type: 'Feature', properties: { area: 'City Centre' }, geometry: cc.geometry });
  for (const f of out) {
    const [lon, lat] = labelPoint(f);
    f.properties.lon = +lon.toFixed(5);
    f.properties.lat = +lat.toFixed(5);
  }
  await write('areas.geojson', featureCollection(out));
  console.log(`areas: ${out.length}`);
  return out;
}

async function tiles() {
  const tilejson = await get('https://tiles.openfreemap.org/planet');
  const template = tilejson.tiles[0];
  const jobs = [];
  for (let z = 0; z <= MAX_ZOOM; z++) {
    for (let x = lon2x(BOX.west, z); x <= lon2x(BOX.east, z); x++) {
      for (let y = lat2y(BOX.north, z); y <= lat2y(BOX.south, z); y++) jobs.push({ z, x, y });
    }
  }
  let bytes = 0;
  await pool(jobs, 6, async ({ z, x, y }) => {
    const buf = await get(template.replace('{z}', z).replace('{x}', x).replace('{y}', y), 'buffer');
    if (!buf) return;
    bytes += buf.length;
    await write(`tiles/${z}/${x}/${y}.pbf`, buf);
  });
  console.log(`tiles: ${jobs.length} (${(bytes / 1e6).toFixed(1)} MB) from ${template}`);
  return tilejson;
}

let cardiffGeometry;

async function style(name, out, tilejson, fonts) {
  const s = await get(`https://tiles.openfreemap.org/styles/${name}`);
  const keep = Object.entries(s.sources).find(([, src]) => src.url?.includes('openfreemap.org/planet'))[0];
  s.sources = {
    [keep]: {
      type: 'vector',
      tiles: [`${ORIGIN}/map/tiles/{z}/{x}/{y}.pbf`],
      minzoom: 0,
      maxzoom: MAX_ZOOM,
      bounds: [BOX.west, BOX.south, BOX.east, BOX.north],
      attribution:
        '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    },
  };
  s.layers = s.layers.filter((l) => !l.source || l.source === keep);
  // Outside Cardiff keep only land, water and coast: roads, rail and every label stop at the boundary.
  const inside = ['within', cardiffGeometry];
  for (const l of s.layers) {
    if (l.type === 'symbol' || ['transportation', 'aeroway'].includes(l['source-layer'])) {
      l.filter = l.filter ? ['all', l.filter, inside] : inside;
    }
  }
  for (const l of s.layers) {
    const f = l.layout?.['text-font'];
    if (Array.isArray(f) && f.every((x) => typeof x === 'string')) fonts.add(f.join(','));
  }
  const sprites = [];
  if (s.sprite) {
    const list = Array.isArray(s.sprite) ? s.sprite : [{ id: 'default', url: s.sprite }];
    s.sprite = list.map(({ id, url }) => {
      const local = `sprites/${name}-${id}`;
      sprites.push({ url, local });
      return { id, url: `${ORIGIN}/map/${local}` };
    });
  }
  s.glyphs = `${ORIGIN}/map/fonts/{fontstack}/{range}.pbf`;
  for (const { url, local } of sprites) {
    for (const suffix of ['.json', '.png', '@2x.json', '@2x.png']) {
      await write(`${local}${suffix}`, await get(`${url}${suffix}`, 'buffer'));
    }
  }
  await write(out, s);
  console.log(`style ${name}: ${s.layers.length} layers`);
}

await fs.rm(OUT, { recursive: true, force: true });
await boundary();
await areas();
const tilejson = await tiles();
const fonts = new Set(['Noto Sans Bold']); // our own pin labels
await style('liberty', 'style-light.json', tilejson, fonts);
await style('dark', 'style-dark.json', tilejson, fonts);
await pool([...fonts].flatMap((f) => FONT_RANGES.map((r) => ({ f, r }))), 4, async ({ f, r }) => {
  const buf = await get(`https://tiles.openfreemap.org/fonts/${encodeURIComponent(f)}/${r}.pbf`, 'buffer');
  if (buf) await write(`fonts/${f}/${r}.pbf`, buf);
});
console.log(`fonts: ${[...fonts].join(' | ')}`);
