// MapLibre 6 runs its tile parsing in a module worker that Metro cannot bundle.
// Copy it into public/ so the web build serves it next to the app (see pub-map.web.tsx).
const fs = require('fs');
const path = require('path');

const src = require.resolve('maplibre-gl/dist/maplibre-gl-worker.mjs');
const dest = path.join(__dirname, '..', 'public', 'maplibre-gl-worker.mjs');
fs.copyFileSync(src, dest);
console.log(`Copied MapLibre worker to ${path.relative(process.cwd(), dest)}`);
