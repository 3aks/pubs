// Fetch freely licensed brand logos for pubs that OpenStreetMap tags with a brand.
// Logo file comes from Wikidata (P154); only Commons files with a free or public-domain
// licence are kept. Writes public/logos/<qid>.png and src/data/brands.json.
// Usage: node scripts/fetch-brand-logos.mjs <osm_tags.json from Overpass>
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const UA = { 'User-Agent': 'cardiff-pub-tracker-data/0.1 (personal project)' };
const FREE = /^(cc0|public domain|pd|cc by(-sa)? [\d.]+)/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, as = 'json') {
  for (let i = 0; i < 8; i++) {
    const r = await fetch(url, { headers: UA });
    if (r.status === 429 || r.status >= 500) {
      const wait = Number(r.headers.get('retry-after') || 0) * 1000 || 5000 * 2 ** i;
      await sleep(Math.min(wait, 120000));
      continue;
    }
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return as === 'json' ? r.json() : Buffer.from(await r.arrayBuffer());
  }
  throw new Error(`gave up ${url}`);
}

// Pubs whose sign shows the brewery/chain rather than the OSM brand tag.
const OPERATOR_BRAND = { Brains: 'Q3107294', 'S.A. Brain & Co': 'Q3107294', Marstons: 'Q6773982' };

const osm = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).elements;
const pubs = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/pubs.json'), 'utf8')).pubs;
const byOsm = new Map(pubs.map((p) => [p.osmId, p]));
const pubBrand = {};
for (const e of osm) {
  const t = e.tags ?? {};
  const qid = t['brand:wikidata'] ?? OPERATOR_BRAND[t.operator];
  const pub = byOsm.get(`${e.type}/${e.id}`);
  if (qid && pub) pubBrand[pub.id] = qid;
}
const qids = [...new Set(Object.values(pubBrand))];
const ents = (await get(`https://www.wikidata.org/w/api.php?action=wbgetentities&props=claims|labels&languages=en&format=json&ids=${qids.join('|')}`)).entities;

const brands = {};
fs.mkdirSync(path.join(ROOT, 'public/logos'), { recursive: true });
for (const q of qids) {
  const file = ents[q]?.claims?.P154?.[0]?.mainsnak?.datavalue?.value;
  const name = ents[q]?.labels?.en?.value ?? q;
  if (!file) { console.log(`${name}: no logo on Wikidata`); continue; }
  // Some Wikidata "logo" values are photos of a pub; keep real logo files only.
  if (!/logo|\.svg$/i.test(file)) { console.log(`${name}: skipped, ${file} is not a logo`); continue; }
  await sleep(1500);
  const info = await get(`https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&iiprop=extmetadata|url&iiurlwidth=128&format=json&titles=${encodeURIComponent('File:' + file)}`);
  const ii = Object.values(info.query.pages)[0]?.imageinfo?.[0];
  const lic = ii?.extmetadata?.LicenseShortName?.value ?? '';
  if (!ii || !FREE.test(lic)) { console.log(`${name}: skipped, licence "${lic}"`); continue; }
  await sleep(1500);
  fs.writeFileSync(path.join(ROOT, 'public/logos', `${q}.png`), await get(ii.thumburl, 'buf'));
  brands[q] = { name, file, license: lic, page: ii.descriptionurl };
  console.log(`${name}: ${file} (${lic})`);
}
const out = { brands, pubs: Object.fromEntries(Object.entries(pubBrand).filter(([, q]) => brands[q])) };
fs.writeFileSync(path.join(ROOT, 'src/data/brands.json'), JSON.stringify(out, null, 1));
console.log(`${Object.keys(out.pubs).length} pubs get a logo`);
