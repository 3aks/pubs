// Finds each pub's whole building in OpenStreetMap for the coloured 3D pub buildings.
//   - A pub mapped as an outline uses that outline.
//   - A pub mapped as a point takes the building it sits in (or the nearest within 15 m).
//   - Neighbouring buildings that share a wall join in when their street number falls in or
//     next to the pub's own range (pubs often span several old shopfronts) and no other pub is in them.
// The parts are merged and pushed out 0.4 m so the walls never fight with the base map's buildings.
// Writes public/map/pub-buildings.geojson.
import fs from 'node:fs';
import path from 'node:path';
import buffer from '@turf/buffer';
import union from '@turf/union';
import { featureCollection, polygon } from '@turf/helpers';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader as Pbf } from 'pbf';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const UA = { 'User-Agent': 'cardiff-pub-tracker-data/0.1' };
const pubs = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/pubs.json'), 'utf8')).pubs.filter((p) => p.osmId);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const nodes = pubs.filter((p) => p.osmId.startsWith('node/'));
const ways = pubs.filter((p) => p.osmId.startsWith('way/'));
let q = '[out:json][timeout:180];(';
q += `way(id:${ways.map((p) => p.osmId.split('/')[1]).join(',')});`;
q += `node(id:${nodes.map((p) => p.osmId.split('/')[1]).join(',')});`;
for (const p of pubs) q += `way(around:45,${p.lat},${p.lon})["building"];way(around:45,${p.lat},${p.lon})["building:part"];`;
q += ');out tags geom;';

// Optional argument: a saved Overpass response, to rerun without hitting the server.
const cache = process.argv[2];
let els = cache && fs.existsSync(cache) ? JSON.parse(fs.readFileSync(cache, 'utf8')) : null;
for (let i = 0; i < 6 && !els; i++) {
  const r = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ data: q }),
  });
  if (r.ok) els = (await r.json()).elements;
  else { console.log('retry', r.status); await sleep(20000 * (i + 1)); }
}
if (!els) throw new Error('Overpass failed');
if (cache && !fs.existsSync(cache)) fs.writeFileSync(cache, JSON.stringify(els));

const tags = new Map(els.map((e) => [`${e.type}/${e.id}`, e.tags ?? {}]));
const outline = (e) => {
  const r = e.geometry.map((g) => [g.lon, g.lat]);
  const [a, b] = [r[0], r[r.length - 1]];
  if (a[0] !== b[0] || a[1] !== b[1]) r.push(a);
  return r;
};
const buildings = els
  .filter((e) => e.type === 'way' && e.geometry?.length >= 4 && e.tags?.building)
  .map((e) => ({ id: `way/${e.id}`, tags: e.tags, ring: outline(e) }));
const partWays = els
  .filter((e) => e.type === 'way' && e.geometry?.length >= 4 && e.tags?.['building:part'] && e.tags['building:part'] !== 'no')
  .map((e) => ({ id: `way/${e.id}`, tags: e.tags, ring: outline(e) }));

function inside([x, y], r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i];
    const [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function metres([x, y], r) {
  const k = Math.cos((y * Math.PI) / 180);
  return Math.min(...r.map(([a, b]) => Math.hypot((a - x) * k, b - y) * 111320));
}
const key = ([x, y]) => `${x.toFixed(7)},${y.toFixed(7)}`;
const sharesWall = (a, b) => {
  const s = new Set(a.ring.map(key));
  return b.ring.filter((p) => s.has(key(p))).length >= 2;
};
function numbers(text) {
  const m = String(text ?? '').match(/^\s*(\d+)\s*[a-z]?\s*(?:[-–,&]\s*(\d+))?/i);
  if (!m) return null;
  const a = +m[1];
  const b = m[2] ? +m[2] : a;
  return [Math.min(a, b), Math.max(a, b)];
}
function minHeight(t) {
  const h = parseFloat(t.min_height);
  if (h > 0) return h;
  const l = parseFloat(t['building:min_level']);
  return l > 0 ? l * 3.2 : 0;
}
/** OSM colour tags are names or hex; keep the ones a map can draw. */
function osmColour(v) {
  if (!v) return '';
  v = String(v).trim().toLowerCase();
  return /^#[0-9a-f]{3}([0-9a-f]{3})?$/.test(v) || /^[a-z]+$/.test(v) ? v : '';
}
const roofRise = (t) => {
  const r = parseFloat(t['roof:height']);
  if (r > 0) return r;
  const shape = t['roof:shape'];
  return shape && shape !== 'flat' ? 2.5 : 0;
};
// The base map draws its 3D buildings from the offline tiles. A pub must stand at least as
// tall as the tile building it sits in, or the base building hides it.
const tileCache = new Map();
function tileHeight([lon, lat]) {
  const z = 14;
  const n = 2 ** z;
  const fx = ((lon + 180) / 360) * n;
  const r = (lat * Math.PI) / 180;
  const fy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const [x, y] = [Math.floor(fx), Math.floor(fy)];
  const file = path.join(ROOT, `public/map/tiles/${z}/${x}/${y}.pbf`);
  if (!tileCache.has(file)) {
    let layer = null;
    if (fs.existsSync(file)) {
      let buf = fs.readFileSync(file);
      if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
      layer = new VectorTile(new Pbf(buf)).layers.building ?? null;
    }
    tileCache.set(file, layer);
  }
  const layer = tileCache.get(file);
  if (!layer) return 0;
  const px = (fx - x) * layer.extent;
  const py = (fy - y) * layer.extent;
  let best = 0;
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i);
    const rings = f.loadGeometry().map((ring) => ring.map((q) => [q.x, q.y]));
    if (rings.some((ring) => inside([px, py], ring))) best = Math.max(best, +f.properties.render_height || 0);
  }
  return best;
}
function height(t) {
  const h = parseFloat(t.height);
  if (h > 0) return h;
  const l = parseFloat(t['building:levels']);
  if (l > 0) return l * 3.2 + 1.5;
  return 8;
}

// Chain colours, taken from each chain's sign/logo; other pubs use the app's own colours.
const CHAIN_COLOUR = { Q6109362: '#1e1c1f', Q3107294: '#c8102e' }; // Wetherspoon, Brains
const OPERATOR = { Brains: 'Q3107294', 'S.A. Brain & Co': 'Q3107294' };
const colour = (t) => CHAIN_COLOUR[t['brand:wikidata'] ?? OPERATOR[t.operator]] ?? '';

const pubPoint = (p) => [p.lon, p.lat];
const features = [];
let joined = 0;
for (const p of pubs) {
  const t = tags.get(p.osmId) ?? {};
  const own = els.find((e) => `${e.type}/${e.id}` === p.osmId && e.type === 'way' && e.geometry);
  let main = own ? { id: p.osmId, tags: t, ring: outline(own) } : null;
  if (!main) {
    const pt = pubPoint(p);
    main = buildings.find((b) => inside(pt, b.ring)) ??
      buildings.filter((b) => metres(pt, b.ring) < 15).sort((a, b) => metres(pt, a.ring) - metres(pt, b.ring))[0];
  }
  if (!main) continue;
  const parts = [main];
  const range = numbers(t['addr:housenumber'] ?? p.address);
  if (range) {
    for (const b of buildings) {
      if (parts.includes(b) || !sharesWall(main, b)) continue;
      if (b.tags.name && b.tags.name !== p.name) continue;
      if (pubs.some((o) => o !== p && inside(pubPoint(o), b.ring))) continue;
      const n = numbers(b.tags['addr:housenumber']);
      if (n && n[0] <= range[1] + 3 && n[1] >= range[0] - 3) { parts.push(b); joined++; }
    }
  }
  let shape = parts.length > 1 ? union(featureCollection(parts.map((b) => polygon([b.ring])))) : polygon([main.ring]);
  const round = (c) => (typeof c[0] === 'number' ? c.map((v) => Math.round(v * 1e6) / 1e6) : c.map(round));
  const grow = (f, m) => {
    const g = buffer(f, m, { units: 'meters', steps: 1 }) ?? f;
    g.geometry.coordinates = round(g.geometry.coordinates);
    return g;
  };
  const chain = colour(t);
  const centre = (ring) => ring.slice(0, -1).reduce((a, q) => [a[0] + q[0], a[1] + q[1]], [0, 0]).map((v) => v / (ring.length - 1));
  const base = Math.max(tileHeight(pubPoint(p)), ...parts.map((b) => tileHeight(centre(b.ring))));
  const top = Math.max(base + 0.5, ...parts.map((b) => height(b.tags)));
  // Building parts inside the pub (towers, wings, lower extensions) keep their own heights.
  const inner = partWays.filter((w) => {
    const c = w.ring.slice(0, -1).reduce((a, q) => [a[0] + q[0], a[1] + q[1]], [0, 0]).map((v) => v / (w.ring.length - 1));
    return parts.some((b) => inside(c, b.ring));
  });
  const pieces = inner.length
    ? inner.map((w) => ({ f: polygon([w.ring]), t: w.tags, h: Math.max(height(w.tags), minHeight(w.tags) + 2), base: minHeight(w.tags) }))
    : [{ f: shape, t: { ...main.tags, ...parts.reduce((a, b) => ({ ...a, ...b.tags }), {}) }, h: top, base: 0 }];
  for (const piece of pieces) {
    const rise = roofRise(piece.t);
    const wallTop = Math.max(piece.base + 2, piece.h - rise);
    const wall = grow(piece.f, 0.4);
    wall.properties = {
      id: p.id, part: 'wall', base: piece.base, height: Math.round(wallTop * 10) / 10,
      color: osmColour(piece.t['building:colour']),
    };
    features.push(wall);
    // The roof carries the pub's accent: chain colour, or the app's ticked/unticked colour.
    // A pitched roof is drawn as a smaller, raised cap so it reads as a roof, not a slab.
    const roof = grow(piece.f, rise > 0 ? -1.2 : 0.5);
    roof.properties = {
      id: p.id, part: 'roof', base: Math.round(wallTop * 10) / 10,
      height: Math.round((wallTop + Math.max(rise, 0.6)) * 10) / 10,
      color: chain, roofColor: osmColour(piece.t['roof:colour']),
    };
    if (roof.geometry.coordinates.length) features.push(roof);
  }
  continue;
}
fs.writeFileSync(path.join(ROOT, 'public/map/pub-buildings.geojson'), JSON.stringify(featureCollection(features)));
console.log(`${new Set(features.map((f) => f.properties.id)).size} of ${pubs.length} pubs have a building, ${features.length} pieces; ${joined} neighbouring parts joined`);
