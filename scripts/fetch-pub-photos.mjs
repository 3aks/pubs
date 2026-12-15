// Finds a freely licensed photo of each pub on Wikimedia Commons and saves a small copy.
//   public/photos/<pub id>.jpg   640px-wide thumbnail
//   src/data/photos.json         { [pubId]: { title, page, artist, license, licenseUrl } }
// A photo is kept only when it was taken within 80 m of the pub AND its file name shares a
// distinctive word with the pub's name, so we never show the wrong building.
// Run:  node scripts/fetch-pub-photos.mjs
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const pubs = JSON.parse(await fs.readFile(path.join(ROOT, 'src/data/pubs.json'), 'utf8')).pubs;
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = { 'User-Agent': 'cardiff-pubs-photo-build/1.0 (static site build script)' };
const OK_LICENSES = /^(CC BY(-SA)? [0-9.]+|CC0|Public domain)/i;
const STOP = new Set(['the', 'and', 'inn', 'pub', 'bar', 'hotel', 'arms', 'tavern', 'house', 'cardiff', 'tap', 'cafe', 'club', 'jpg', 'jpeg', 'png', 'file', 'from', 'with', 'old', 'new']);

// Photos of plates, pints or interiors don't show what the pub looks like from the street.
const NOT_OUTSIDE = /\b(food|meal|plate|menu|interior|inside|pint|glass|beer|ale|toilet|bar ?staff|band|gig|crowd)\b/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const words = (s) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w));

async function api(params) {
  const url = `${API}?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`;
  for (let i = 1; ; i++) {
    const res = await fetch(url, { headers: UA });
    if (res.ok) return res.json();
    if (i >= 6) throw new Error(`${res.status} ${url}`);
    const wait = Number(res.headers.get('retry-after')) || 5 * i;
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
}

const strip = (html = '') => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

const out = {};
await fs.mkdir(path.join(ROOT, 'public/photos'), { recursive: true });
for (const pub of pubs) {
  if (pub.secret) continue; // a photo would give a secret pub away
  const want = new Set(words(pub.name));
  if (!want.size) continue;
  const geo = await api({
    action: 'query', list: 'geosearch', gscoord: `${pub.lat}|${pub.lon}`, gsradius: '80', gsnamespace: '6', gslimit: '50',
  });
  await sleep(800);
  const hits = (geo.query?.geosearch ?? []).filter(
    (h) => words(h.title).some((w) => want.has(w)) && !NOT_OUTSIDE.test(h.title),
  );
  if (!hits.length) continue;
  hits.sort((a, b) => a.dist - b.dist);
  const info = await api({
    action: 'query', prop: 'imageinfo', titles: hits.slice(0, 5).map((h) => h.title).join('|'),
    iiprop: 'url|extmetadata|mime', iiurlwidth: '640',
  });
  const pages = new Map(info.query.pages.map((p) => [p.title, p]));
  for (const h of hits.slice(0, 5)) {
    const ii = pages.get(h.title)?.imageinfo?.[0];
    const meta = ii?.extmetadata ?? {};
    const license = meta.LicenseShortName?.value ?? '';
    if (!ii || ii.mime !== 'image/jpeg' || !OK_LICENSES.test(license)) continue;
    const img = await fetch(ii.thumburl, { headers: UA });
    if (!img.ok) continue;
    await fs.writeFile(path.join(ROOT, 'public/photos', `${pub.id}.jpg`), Buffer.from(await img.arrayBuffer()));
    out[pub.id] = {
      title: h.title.replace(/^File:/, ''),
      page: ii.descriptionurl,
      artist: strip(meta.Artist?.value) || 'Unknown',
      license,
      licenseUrl: meta.LicenseUrl?.value ?? '',
    };
    console.log(`${pub.name}: ${h.title} (${license}, ${Math.round(h.dist)} m)`);
    break;
  }
}
await fs.writeFile(path.join(ROOT, 'src/data/photos.json'), JSON.stringify(out, null, 1));
console.log(`\n${Object.keys(out).length} of ${pubs.length} pubs have a photo`);
