import 'maplibre-gl/dist/maplibre-gl.css';

import { Link } from 'expo-router';
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { PubPhoto } from '@/components/pub-photo';
import { TickButton } from '@/components/tick-button';
import { BASE_URL } from '@/lib/base';
import { Colors, Radius, Spacing, TabBarHeight } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { coarsePosition, distanceMetres, formatDistance } from '@/lib/geo';
import { areaProgress, cityProgress, countedPubs, fraction } from '@/lib/progress';
import { shouldUseLite } from '@/lib/lite';
import { pubIcon, pubSignIcon } from '@/lib/pub-icon';
import brandData from '@/data/brands.json';
import mapVersion from '@/data/map-version.json';
import { AREAS, PUBS, pubById } from '@/lib/pubs';
import { useIsKnown, useLocation } from '@/state/location';
import { useTracker } from '@/state/tracker';

/** The Cardiff map ships with the app (scripts/build-offline-map.mjs), so no tile server is needed. */
async function loadStyle(scheme: 'light' | 'dark') {
  const root = new URL(`${BASE_URL}/`, location.href).href.replace(/\/$/, '');
  // The version query makes browsers fetch a fresh copy whenever the map is rebuilt.
  const text = await fetch(`${root}/map/style-${scheme}.json?v=${mapVersion.v}`).then((r) => r.text());
  return { root, style: JSON.parse(text.replaceAll('{{ORIGIN}}', root)) };
}
/** Night palette for the dark map, plus the 3D buildings the dark base style lacks. */
function livenDark(m: MlMap) {
  const set = (layer: string, prop: string, value: unknown) => {
    if (m.getLayer(layer)) m.setPaintProperty(layer, prop as never, value as never);
  };
  // Night palette in the style of familiar dark maps: slate land, near-black water,
  // muted blue-grey roads, dark green parks.
  set('background', 'background-color', '#1f2630');
  set('landuse_residential', 'fill-color', '#222a35');
  set('landuse_residential', 'fill-opacity', 1);
  set('water', 'fill-color', '#0d1117');
  set('waterway', 'line-color', '#0d1117');
  set('landuse_park', 'fill-color', '#1c2f25');
  set('landcover_wood', 'fill-color', '#1c2f25');
  set('building', 'fill-color', '#29313d');
  set('building', 'fill-outline-color', '#323b48');
  set('highway_path', 'line-color', '#2b3442');
  set('highway_minor', 'line-color', '#343e4c');
  set('highway_minor', 'line-width', ['interpolate', ['exponential', 1.55], ['zoom'], 10, 0.5, 13, 1.4, 20, 20]);
  set('highway_minor', 'line-opacity', 1);
  set('highway_major_casing', 'line-color', '#1a2029');
  set('highway_major_inner', 'line-color', '#3f4a5b');
  set('highway_major_subtle', 'line-color', '#3f4a5b');
  set('highway_motorway_casing', 'line-color', '#1a2029');
  set('highway_motorway_inner', 'line-color', '#55627a');
  set('highway_motorway_subtle', 'line-color', '#55627a');
  for (const l of ['railway', 'railway_minor', 'railway_transit']) set(l, 'line-color', '#3a4352');
  for (const l of ['railway_dashline', 'railway_minor_dashline', 'railway_transit_dashline']) set(l, 'line-color', '#1f2630');
  for (const layer of m.getStyle().layers) {
    if (layer.type === 'symbol') {
      set(layer.id, 'text-color', '#8a96a8');
      set(layer.id, 'text-halo-color', 'rgba(15,19,25,0.85)');
    }
  }
  if (!m.getLayer('building-3d')) {
    m.addLayer({
      id: 'building-3d',
      type: 'fill-extrusion',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: 14,
      filter: ['!', ['has', 'hide_3d']],
      paint: {
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
        'fill-extrusion-color': [
          'interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6],
          0, '#2b3340', 15, '#333c4a', 40, '#404a5a', 80, '#4e596b',
        ],
        'fill-extrusion-vertical-gradient': true,
        'fill-extrusion-opacity': 0.92,
      },
    }, m.getLayer('highway_name_other') ? 'highway_name_other' : undefined);
  }
  hideBasePubs(m);
}

/** Our own pins show the pubs; drop the base map's pub and bar icons so nothing doubles up. */
function hideBasePubs(m: MlMap) {
  for (const layer of m.getStyle().layers) {
    if ('source-layer' in layer && layer['source-layer'] === 'poi') {
      const notPub = ['!', ['in', ['get', 'class'], ['literal', ['beer', 'bar']]]];
      const f = m.getFilter(layer.id);
      m.setFilter(layer.id, (f ? ['all', f, notPub] : notPub) as never);
    }
  }
}

/** Richer colours for the light map: greener parks and grass, warm 3D buildings. */
function livenUp(m: MlMap) {
  const set = (layer: string, prop: string, value: unknown) => {
    if (m.getLayer(layer)) m.setPaintProperty(layer, prop as never, value as never);
  };
  set('park', 'fill-color', '#bfe3a6');
  set('park', 'fill-opacity', 0.9);
  set('landcover_grass', 'fill-color', '#b3dc95');
  set('landcover_grass', 'fill-opacity', 0.75);
  set('landcover_wood', 'fill-color', '#93cc7b');
  set('landcover_wood', 'fill-opacity', 0.8);
  set('landuse_pitch', 'fill-color', '#c9e6b0');
  // Buildings rise to their mapped height (OSM height or levels); taller ones shade darker
  // so the skyline reads at a glance.
  set('building-3d', 'fill-extrusion-height', ['coalesce', ['get', 'render_height'], 6]);
  set('building-3d', 'fill-extrusion-color', [
    'interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6],
    0, '#efe6d8', 12, '#e2d2bb', 30, '#cdb593', 70, '#ad916d',
  ]);
  set('building-3d', 'fill-extrusion-vertical-gradient', true);
  set('building-3d', 'fill-extrusion-opacity', 0.9);
  hideBasePubs(m);
}

const CARDIFF = { center: [-3.19, 51.505] as [number, number], zoom: 11 };
const FONT = ['Noto Sans Bold'];

export function PubMap() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const theme = Colors[scheme];
  const insets = useSafeAreaInsets();
  const { ticks, settings } = useTracker();
  const { position, setPosition, revealed } = useLocation();
  const isKnown = useIsKnown();
  const container = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MlMap | null>(null);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const areaShapes = useRef<GeoJSON.FeatureCollection | null>(null);
  const pubShapes = useRef<GeoJSON.FeatureCollection | null>(null);

  const pubs = useMemo(() => countedPubs(PUBS, settings.studentMode), [settings.studentMode]);
  const rows = useMemo(
    () => areaProgress(AREAS, PUBS, ticks, settings.studentMode),
    [ticks, settings.studentMode],
  );
  const city = cityProgress(rows);

  const data = useMemo(() => {
    const known: GeoJSON.Feature[] = [];
    const secrets: GeoJSON.Feature[] = [];
    for (const p of pubs) {
      const ticked = !!ticks[p.id];
      if (isKnown(p, ticked)) {
        known.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
          properties: {
            id: p.id,
            name: p.name,
            visited: ticked ? 1 : 0,
            secret: p.secret ? 1 : 0,
            brand: (brandData.pubs as Record<string, string>)[p.id] ?? '',
          },
        });
      } else {
        const c = coarsePosition(p);
        secrets.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [c.lon, c.lat] },
          properties: { area: p.area },
        });
      }
    }
    return {
      known: { type: 'FeatureCollection', features: known } as GeoJSON.FeatureCollection,
      secrets: { type: 'FeatureCollection', features: secrets } as GeoJSON.FeatureCollection,
    };
    // isKnown depends on `revealed`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pubs, ticks, revealed]);

  // Create the map once per colour scheme.
  useEffect(() => {
    let cancelled = false;
    let map: MlMap | null = null;
    Promise.all([import('maplibre-gl'), loadStyle(scheme), shouldUseLite()]).then(([mod, { root, style }, lite]) => {
      const maplibregl = ((mod as { default?: typeof mod }).default ?? mod) as typeof mod;
      if (cancelled || !container.current) return;
      maplibregl.setWorkerUrl(new URL(`${BASE_URL}/maplibre-gl-worker.mjs`, location.href).href);
      const created = new maplibregl.Map({
        container: container.current,
        style,
        center: CARDIFF.center,
        zoom: CARDIFF.zoom,
        minZoom: 10,
        maxPitch: 65,
        // Same box as the bundled tiles, so the edge of the map never comes into view.
        maxBounds: [
          [-3.4, 51.35],
          [-3.01, 51.6],
        ],
        attributionControl: { compact: true },
        cooperativeGestures: false,
        // Keep memory and GPU work small for phones: cap the drawing resolution, hold
        // fewer tiles in memory and skip tile fade-ins.
        pixelRatio: Math.min(window.devicePixelRatio || 1, lite ? 1 : 2),
        maxTileCacheSize: lite ? 24 : 60,
        fadeDuration: 0,
        refreshExpiredTiles: false,
      });
      map = created;
      mapRef.current = created;
      let tiltedOnce = false;
      created.addControl(
        new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }),
        'top-right',
      );
      // 3D button: tilts the map so buildings stand at their real heights.
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pubs-3d-button';
      btn.textContent = '3D';
      btn.setAttribute('aria-label', '3D buildings');
      const sync = () => btn.setAttribute('aria-pressed', created.getPitch() > 20 ? 'true' : 'false');
      btn.addEventListener('click', () => {
        if (created.getPitch() > 20) created.easeTo({ pitch: 0, bearing: 0, duration: 700 });
        else created.easeTo({ pitch: 60, bearing: -20, zoom: Math.max(created.getZoom(), 16), duration: 900 });
      });
      created.addControl(
        {
          onAdd: () => {
            const box = document.createElement('div');
            box.className = 'maplibregl-ctrl maplibregl-ctrl-group';
            box.appendChild(btn);
            return box;
          },
          onRemove: () => btn.parentElement?.remove(),
        },
        'top-right',
      );
      created.on('pitchend', sync);
      sync();
      // Also tilt on its own once zoomed onto the street, and flatten when zoomed back out.
      created.on('moveend', () => {
        if (created.isMoving()) return;
        const z = created.getZoom();
        const p = created.getPitch();
        if (z >= 15 && p < 5 && !tiltedOnce && !lite) {
          tiltedOnce = true;
          created.easeTo({ pitch: 55, duration: 700 });
        } else if (z < 14) {
          tiltedOnce = false;
          if (p > 0) created.easeTo({ pitch: 0, bearing: 0, duration: 600 });
        }
      });
      const geo = new maplibregl.GeolocateControl({
        positionOptions: { enableHighAccuracy: true },
        trackUserLocation: true,
        showAccuracyCircle: false,
      });
      created.addControl(geo, 'top-right');
      geo.on('geolocate', (e) =>
        setPosition({ lat: e.coords.latitude, lon: e.coords.longitude }),
      );

      created.on('load', async () => {
        const m = created;
        if (scheme === 'light') livenUp(m);
        else livenDark(m);
        // Every Cardiff street for the zoomed-out views: the standard tiles only carry side
        // streets from zoom 13, so a small extra tile set fills zoom 8-13. Lite mode waits
        // until zoom 12 to save memory.
        m.addSource('cardiff-roads', {
          type: 'vector',
          tiles: [`${root}/map/roads/{z}/{x}/{y}.pbf?v=${mapVersion.v}`],
          minzoom: 8,
          maxzoom: 13,
          bounds: [-3.4, 51.35, -3.01, 51.6],
        });
        m.addLayer(
          {
            id: 'cardiff-streets',
            type: 'line',
            source: 'cardiff-roads',
            'source-layer': 'roads',
            filter: ['==', ['get', 'class'], 'minor'],
            minzoom: lite ? 12 : 8,
            maxzoom: 13,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': scheme === 'dark' ? '#3c4757' : '#d6cfc4',
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 11, 0.8, 12, 1.1, 13, 1.5],
            },
          },
          m.getLayer('highway_minor') ? 'highway_minor' : undefined,
        );
        // Lite mode: flat buildings only, unless the person taps 3D themselves.
        const set3d = (on: boolean) => {
          for (const id of ['building-3d', 'pub-buildings']) {
            if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
          }
        };
        if (lite) {
          set3d(false);
          m.on('pitchend', () => set3d(m.getPitch() > 5));
        }
        const ratio = 2;
        m.addImage('pub', pubIcon(theme.brand, theme.background, false), { pixelRatio: ratio });
        m.addImage('pub-visited', pubIcon(theme.visited, theme.background, true), { pixelRatio: ratio });
        m.addImage('pub-secret', pubIcon(theme.secret, theme.background, false), { pixelRatio: ratio });
        // Chain pubs show their brand's logo (freely licensed, from Wikimedia Commons).
        await Promise.all(
          Object.keys(brandData.brands).map(async (q) => {
            const img = new Image();
            img.src = `${root}/logos/${q}.png`;
            try {
              await img.decode();
            } catch {
              return;
            }
            m.addImage(`brand-${q}`, pubSignIcon(theme.brand, img, false), { pixelRatio: 3 });
            m.addImage(`brand-${q}-visited`, pubSignIcon(theme.visited, img, true), { pixelRatio: 3 });
          }),
        );

        // Fade the map gradually from the Cardiff boundary outwards; outlines stay visible.
        // Paint the offshore island in the council area (Flat Holm) over as sea.
        m.addSource('islands', { type: 'geojson', data: `${root}/map/islands.geojson?v=${mapVersion.v}` });
        m.addLayer({
          id: 'islands',
          type: 'fill',
          source: 'islands',
          paint: { 'fill-color': (m.getPaintProperty('water', 'fill-color') as string) ?? theme.background },
        });
        m.addSource('fade', { type: 'geojson', data: `${root}/map/fade.geojson?v=${mapVersion.v}` });
        m.addLayer({
          id: 'fade',
          type: 'fill',
          source: 'fade',
          paint: { 'fill-color': theme.background, 'fill-opacity': 0.18, 'fill-antialias': false },
        });

        // The 29 areas: tinted by progress, with clear borders and a "Roath 2/9" label.
        areaShapes.current = await fetch(`${root}/map/areas.geojson?v=${mapVersion.v}`).then((r) => r.json());
        m.addSource('areas', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        m.addSource('area-labels', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        m.addLayer({
          id: 'area-fill',
          type: 'fill',
          source: 'areas',
          paint: {
            // Deepens from a faint wash to solid green as the area's pubs get ticked off.
            'fill-color': ['interpolate', ['linear'], ['get', 'fraction'], 0, theme.track, 1, theme.visited],
            // Fades back when zoomed onto the street so the 3D buildings keep their own colour.
            'fill-opacity': [
              'interpolate', ['linear'], ['zoom'],
              14, ['interpolate', ['linear'], ['get', 'fraction'], 0, 0.03, 0.5, 0.3, 1, 0.5],
              16, ['interpolate', ['linear'], ['get', 'fraction'], 0, 0, 0.5, 0.08, 1, 0.12],
            ],
          },
        }, m.getLayer('building-3d') ? 'building-3d' : undefined);
        m.addLayer({
          id: 'area-line',
          type: 'line',
          source: 'areas',
          paint: {
            'line-color': theme.brand,
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 14, 1.2],
            'line-opacity': 0.35,
            'line-dasharray': [4, 3],
          },
        });
        // Each pub's own building, raised in 3D in its chain's colour (green once visited).
        pubShapes.current = await fetch(`${root}/map/pub-buildings.geojson?v=${mapVersion.v}`).then((r) => r.json());
        m.addSource('pub-buildings', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        m.addLayer({
          id: 'pub-buildings',
          layout: { visibility: lite ? 'none' : 'visible' },
          type: 'fill-extrusion',
          source: 'pub-buildings',
          minzoom: 14,
          paint: {
            // Walls keep the building's real colour (from OpenStreetMap when mapped);
            // the roof carries the accent: ticked colour, chain colour or the app colour.
            'fill-extrusion-color': [
              'case',
              ['==', ['get', 'part'], 'wall'],
              ['case', ['!=', ['get', 'color'], ''], ['get', 'color'], scheme === 'dark' ? '#4a4339' : '#dccab0'],
              ['==', ['get', 'visited'], 1],
              theme.visited,
              ['!=', ['get', 'color'], ''],
              ['get', 'color'],
              theme.brand,
            ],
            'fill-extrusion-base': ['get', 'base'],
            'fill-extrusion-height': ['get', 'height'],
            'fill-extrusion-vertical-gradient': true,
            'fill-extrusion-opacity': 0.95,
          },
        });
        m.addSource('pubs', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        m.addSource('secrets', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });

        m.addLayer({
          id: 'secret-dots',
          type: 'circle',
          source: 'secrets',
          minzoom: 11,
          paint: {
            'circle-radius': 12,
            'circle-color': theme.secret,
            'circle-opacity': 0.85,
            'circle-stroke-width': 2,
            'circle-stroke-color': theme.background,
          },
        });
        m.addLayer({
          id: 'secret-label',
          type: 'symbol',
          source: 'secrets',
          minzoom: 11,
          layout: { 'text-field': '?', 'text-font': FONT, 'text-size': 15, 'text-allow-overlap': true },
          paint: { 'text-color': theme.background },
        });
        // Zoomed out: small dots. Zoomed in: a pint-glass pub icon, green with a tick once visited.
        m.addLayer({
          id: 'pub-dots',
          type: 'circle',
          source: 'pubs',
          maxzoom: 14,
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2.5, 13.9, 6],
            'circle-color': ['case', ['==', ['get', 'visited'], 1], theme.visited, theme.brand],
            'circle-stroke-width': 1.5,
            'circle-stroke-color': theme.background,
          },
        });
        m.addLayer({
          id: 'pub-icons',
          type: 'symbol',
          source: 'pubs',
          minzoom: 14,
          layout: {
            'icon-image': [
              'coalesce',
              [
                'image',
                [
                  'case',
                  ['==', ['get', 'brand'], ''],
                  '',
                  ['concat', 'brand-', ['get', 'brand'], ['case', ['==', ['get', 'visited'], 1], '-visited', '']],
                ],
              ],
              [
                'image',
                ['case', ['==', ['get', 'visited'], 1], 'pub-visited', ['==', ['get', 'secret'], 1], 'pub-secret', 'pub'],
              ],
            ],
            'icon-allow-overlap': true,
            'icon-anchor': 'bottom',
            'text-field': ['get', 'name'],
            'text-font': FONT,
            'text-size': 12,
            'text-anchor': 'top',
            'text-offset': [0, 0.2],
            'text-optional': true,
          },
          paint: { 'text-color': theme.text, 'text-halo-color': theme.background, 'text-halo-width': 2 },
        });

        // Area names and counts sit on top of the dots so they stay readable.
        m.addLayer({
          id: 'area-label',
          type: 'symbol',
          source: 'area-labels',
          maxzoom: 14.5,
          layout: {
            'text-field': ['format', ['get', 'area'], { 'font-scale': 0.85 }, '\n', {}, ['get', 'count'], { 'font-scale': 1.15 }],
            'text-font': FONT,
            'text-size': ['interpolate', ['linear'], ['zoom'], 10, 11, 13, 14],
            'text-max-width': 8,
            // Every area always shows its count, even where neighbours are tight.
            'text-allow-overlap': true,
          },
          paint: {
            'text-color': theme.brand,
            'text-halo-color': theme.background,
            'text-halo-width': 2,
            'text-opacity': ['interpolate', ['linear'], ['zoom'], 13.5, 1, 14.5, 0],
          },
        });

        const pick = (e: { features?: { properties: Record<string, string> }[] }) =>
          setSelected(e.features?.[0]?.properties.id ?? null);
        m.on('click', 'pub-dots', pick);
        m.on('click', 'pub-icons', pick);
        m.on('click', 'secret-dots', () => setSelected('secret'));
        m.on('click', (e) => {
          const hit = m.queryRenderedFeatures(e.point, { layers: ['pub-dots', 'pub-icons', 'secret-dots'] });
          if (!hit.length) setSelected(null);
        });
        for (const layer of ['pub-dots', 'pub-icons', 'secret-dots']) {
          m.on('mouseenter', layer, () => (m.getCanvas().style.cursor = 'pointer'));
          m.on('mouseleave', layer, () => (m.getCanvas().style.cursor = ''));
        }
        setReady(true);
      });
    });
    return () => {
      cancelled = true;
      setReady(false);
      map?.remove();
      mapRef.current = null;
    };
    // theme colours follow the scheme.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheme]);

  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    (m.getSource('pubs') as GeoJSONSource | undefined)?.setData(data.known);
    (m.getSource('secrets') as GeoJSONSource | undefined)?.setData(data.secrets);
    if (pubShapes.current) {
      const shown = new Map(data.known.features.map((f) => [f.properties!.id, f.properties!.visited]));
      (m.getSource('pub-buildings') as GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: pubShapes.current.features
          .filter((f) => shown.has(f.properties!.id))
          .map((f) => ({ ...f, properties: { ...f.properties, visited: shown.get(f.properties!.id) } })),
      });
    }
    const shapes = areaShapes.current;
    if (shapes) {
      const byArea = new Map(rows.map((r) => [r.area, r]));
      const features = shapes.features.map((f) => {
        const r = byArea.get(f.properties!.area);
        const done = r && r.total > 0 && r.visited >= r.total ? 1 : 0;
        return { ...f, properties: { ...f.properties, fraction: r ? fraction(r.visited, r.total) : 0, done } };
      });
      (m.getSource('areas') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features });
      (m.getSource('area-labels') as GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: shapes.features.map((f) => {
          const r = byArea.get(f.properties!.area);
          return {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [f.properties!.lon, f.properties!.lat] },
            properties: { area: f.properties!.area, count: r ? `${r.visited}/${r.total}` : '0/0' },
          };
        }),
      });
    }
  }, [ready, data, rows]);

  const pub = selected && selected !== 'secret' ? pubById(selected) : undefined;
  const distance = pub && position ? formatDistance(distanceMetres(position, pub)) : null;
  const cardBottom = TabBarHeight + insets.bottom + Spacing.three;

  return (
    <View style={styles.fill}>
      <div
        ref={container}
        role="application"
        aria-label="Map of Cardiff pubs. For a list, use the Pubs tab."
        style={{ position: 'absolute', inset: 0 }}
      />
      <View
        pointerEvents="none"
        style={[styles.pill, { top: insets.top + Spacing.three, backgroundColor: theme.background, borderColor: theme.border }]}>
        <ThemedText type="smallBold" aria-live="polite">
          {city.visited} / {city.total} pubs
          {settings.studentMode ? ' · student mode' : ''}
        </ThemedText>
      </View>
      {pub ? (
        <View
          style={[styles.card, { bottom: cardBottom, backgroundColor: theme.background, borderColor: theme.border }]}
          role="region"
          aria-label={pub.name}>
          <View style={styles.cardHead}>
            <View style={{ flex: 1 }}>
              <ThemedText type="subtitle" numberOfLines={2}>
                {pub.name}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {[pub.area, distance ? `${distance} away` : null].filter(Boolean).join(' · ')}
              </ThemedText>
            </View>
            <Pressable
              aria-label="Close"
              hitSlop={12}
              onPress={() => setSelected(null)}
              style={[styles.close, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="defaultBold">✕</ThemedText>
            </Pressable>
          </View>
          <PubPhoto pubId={pub.id} height={120} />
          <TickButton pub={pub} />
          <Link href={{ pathname: '/pub/[slug]', params: { slug: pub.slug } }} style={styles.more}>
            <ThemedText type="defaultBold" style={{ color: theme.brand }}>
              Directions and details ›
            </ThemedText>
          </Link>
        </View>
      ) : null}
      {selected === 'secret' ? (
        <View
          style={[styles.card, { bottom: cardBottom, backgroundColor: theme.background, borderColor: theme.secret }]}
          role="region"
          aria-label="Secret pub">
          <View style={styles.cardHead}>
            <ThemedText type="subtitle" style={{ flex: 1 }}>
              A secret pub is near here
            </ThemedText>
            <Pressable
              aria-label="Close"
              hitSlop={12}
              onPress={() => setSelected(null)}
              style={[styles.close, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="defaultBold">✕</ThemedText>
            </Pressable>
          </View>
          <ThemedText themeColor="textSecondary">
            Walk within 150 m and tap the locate button to reveal it. Your location stays on this
            phone.
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pill: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: '0 2px 10px rgba(0,0,0,0.12)',
  },
  card: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    maxWidth: 520,
    alignSelf: 'center',
    marginHorizontal: 'auto',
    padding: Spacing.three,
    gap: Spacing.three,
    borderRadius: Radius.large,
    borderWidth: 1,
    boxShadow: '0 8px 30px rgba(0,0,0,0.18)',
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  close: { width: 36, height: 36, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  more: { alignSelf: 'center', paddingVertical: Spacing.one },
});
