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

const ROOT = path.resolve(import.meta.dirname, '..');
const UA = { 'User-Agent': 'cardiff-pub-tracker-data/0.1' };
const pubs = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/pubs.json'), 'utf8')).pubs.filter((p) => p.osmId);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const nodes = pubs.filter((p) => p.osmId.startsWith('node/'));
const ways = pubs.filter((p) => p.osmId.startsWith('way/'));
let q = '[out:json][timeout:180];(';
q += `way(id:${ways.map((p) => p.osmId.split('/')[1]).join(',')});`;
q += `node(id:${nodes.map((p) => p.osmId.split('/')[1]).join(',')});`;
for (const p of pubs) q += `way(around:45,${p.lat},${p.lon})["building"];`;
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
  shape = buffer(shape, 0.4, { units: 'meters', steps: 1 }) ?? shape;
  const round = (c) => (typeof c[0] === 'number' ? c.map((v) => Math.round(v * 1e6) / 1e6) : c.map(round));
  shape.geometry.coordinates = round(shape.geometry.coordinates);
  shape.properties = {
    id: p.id,
    height: Math.round(Math.max(...parts.map((b) => height(b.tags))) * 10) / 10,
    color: colour(t),
  };
  features.push(shape);
}
fs.writeFileSync(path.join(ROOT, 'public/map/pub-buildings.geojson'), JSON.stringify(featureCollection(features)));
console.log(`${features.length} of ${pubs.length} pubs have a building; ${joined} neighbouring parts joined`);
