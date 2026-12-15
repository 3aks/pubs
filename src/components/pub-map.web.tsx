import 'maplibre-gl/dist/maplibre-gl.css';

import { Link } from 'expo-router';
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { TickButton } from '@/components/tick-button';
import { BASE_URL } from '@/lib/base';
import { Colors, Radius, Spacing, TabBarHeight } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { coarsePosition, distanceMetres, formatDistance } from '@/lib/geo';
import { areaProgress, cityProgress, countedPubs } from '@/lib/progress';
import { AREAS, PUBS, pubById } from '@/lib/pubs';
import { useIsKnown, useLocation } from '@/state/location';
import { useTracker } from '@/state/tracker';

/** The Cardiff map ships with the app (scripts/build-offline-map.mjs), so no tile server is needed. */
async function loadStyle(scheme: 'light' | 'dark') {
  const root = new URL(`${BASE_URL}/`, location.href).href.replace(/\/$/, '');
  const text = await fetch(`${root}/map/style-${scheme}.json`).then((r) => r.text());
  return { root, style: JSON.parse(text.replaceAll('{{ORIGIN}}', root)) };
}
const CARDIFF = { center: [-3.18, 51.49] as [number, number], zoom: 12 };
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

  const pubs = useMemo(() => countedPubs(PUBS, settings.studentMode), [settings.studentMode]);
  const city = useMemo(
    () => cityProgress(areaProgress(AREAS, PUBS, ticks, settings.studentMode)),
    [ticks, settings.studentMode],
  );

  const data = useMemo(() => {
    const known: GeoJSON.Feature[] = [];
    const secrets: GeoJSON.Feature[] = [];
    for (const p of pubs) {
      const ticked = !!ticks[p.id];
      if (isKnown(p, ticked)) {
        known.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
          properties: { id: p.id, visited: ticked ? 1 : 0, secret: p.secret ? 1 : 0 },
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
    Promise.all([import('maplibre-gl'), loadStyle(scheme)]).then(([mod, { root, style }]) => {
      const maplibregl = ((mod as { default?: typeof mod }).default ?? mod) as typeof mod;
      if (cancelled || !container.current) return;
      maplibregl.setWorkerUrl(new URL(`${BASE_URL}/maplibre-gl-worker.mjs`, location.href).href);
      const created = new maplibregl.Map({
        container: container.current,
        style,
        center: CARDIFF.center,
        zoom: CARDIFF.zoom,
        minZoom: 10,
        maxBounds: [
          [-3.48, 51.32],
          [-2.93, 51.63],
        ],
        attributionControl: { compact: true },
        cooperativeGestures: false,
      });
      map = created;
      mapRef.current = created;
      created.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      const geo = new maplibregl.GeolocateControl({
        positionOptions: { enableHighAccuracy: true },
        trackUserLocation: true,
        showAccuracyCircle: false,
      });
      created.addControl(geo, 'top-right');
      geo.on('geolocate', (e) =>
        setPosition({ lat: e.coords.latitude, lon: e.coords.longitude }),
      );

      created.on('load', () => {
        const m = created;
        m.addSource('pubs', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
          cluster: true,
          clusterRadius: 44,
          clusterMaxZoom: 14,
          clusterProperties: { visited: ['+', ['get', 'visited']] },
        });
        // Fade the map gradually from the Cardiff boundary outwards; outlines stay visible.
        m.addSource('fade', { type: 'geojson', data: `${root}/map/fade.geojson` });
        m.addSource('cardiff', { type: 'geojson', data: `${root}/map/cardiff.geojson` });
        m.addLayer({
          id: 'fade',
          type: 'fill',
          source: 'fade',
          paint: { 'fill-color': theme.background, 'fill-opacity': 0.18, 'fill-antialias': false },
        });
        m.addLayer({
          id: 'cardiff-edge',
          type: 'line',
          source: 'cardiff',
          paint: { 'line-color': theme.brand, 'line-width': 2, 'line-opacity': 0.55, 'line-dasharray': [3, 2] },
        });
        m.addSource('secrets', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });

        m.addLayer({
          id: 'secret-dots',
          type: 'circle',
          source: 'secrets',
          paint: {
            'circle-radius': 14,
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
          layout: { 'text-field': '?', 'text-font': FONT, 'text-size': 16, 'text-allow-overlap': true },
          paint: { 'text-color': theme.background },
        });
        m.addLayer({
          id: 'clusters',
          type: 'circle',
          source: 'pubs',
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': theme.brand,
            'circle-radius': ['step', ['get', 'point_count'], 17, 10, 21, 30, 26],
            'circle-stroke-width': 3,
            'circle-stroke-color': theme.background,
          },
        });
        m.addLayer({
          id: 'cluster-count',
          type: 'symbol',
          source: 'pubs',
          filter: ['has', 'point_count'],
          layout: {
            'text-field': ['concat', ['to-string', ['get', 'visited']], '/', ['get', 'point_count_abbreviated']],
            'text-font': FONT,
            'text-size': 12,
            'text-allow-overlap': true,
          },
          paint: { 'text-color': theme.onBrand },
        });
        m.addLayer({
          id: 'pub-dots',
          type: 'circle',
          source: 'pubs',
          filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-radius': 9,
            'circle-color': ['case', ['==', ['get', 'visited'], 1], theme.visited, theme.brand],
            'circle-stroke-width': 3,
            'circle-stroke-color': ['case', ['==', ['get', 'secret'], 1], theme.secret, theme.background],
          },
        });
        m.addLayer({
          id: 'pub-check',
          type: 'symbol',
          source: 'pubs',
          filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'visited'], 1]],
          layout: { 'text-field': '✓', 'text-font': FONT, 'text-size': 12, 'text-allow-overlap': true },
          paint: { 'text-color': theme.background },
        });

        m.on('click', 'clusters', async (e) => {
          const f = e.features?.[0];
          if (!f) return;
          const src = m.getSource('pubs') as GeoJSONSource;
          const zoom = await src.getClusterExpansionZoom(f.properties.cluster_id);
          m.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom });
        });
        m.on('click', 'pub-dots', (e) => setSelected(e.features?.[0]?.properties.id ?? null));
        m.on('click', 'secret-dots', () => setSelected('secret'));
        m.on('click', (e) => {
          const hit = m.queryRenderedFeatures(e.point, { layers: ['pub-dots', 'clusters', 'secret-dots'] });
          if (!hit.length) setSelected(null);
        });
        for (const layer of ['clusters', 'pub-dots', 'secret-dots']) {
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
  }, [ready, data]);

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
