// Writes src/data/map-version.json: a hash of the bundled map files, used as a cache-busting
// query so browsers pick up a rebuilt map instead of a stale cached copy.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const dir = path.join(__dirname, '..', 'public', 'map');
const hash = crypto.createHash('sha1');
for (const f of fs.readdirSync(dir).filter((f) => /\.(json|geojson)$/.test(f)).sort()) {
  hash.update(f).update(fs.readFileSync(path.join(dir, f)));
}
// The extra street tiles count too.
const roads = path.join(dir, 'roads');
if (fs.existsSync(roads)) {
  for (const f of fs.readdirSync(roads, { recursive: true }).filter((f) => f.endsWith('.pbf')).sort()) {
    hash.update(f).update(fs.readFileSync(path.join(roads, f)));
  }
}
const v = hash.digest('hex').slice(0, 10);
fs.writeFileSync(path.join(__dirname, '..', 'src', 'data', 'map-version.json'), JSON.stringify({ v }) + '\n');
console.log(`map version ${v}`);
