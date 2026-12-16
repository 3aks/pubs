import { Link, Stack, useLocalSearchParams } from 'expo-router';
import type { Metadata } from 'expo-router/server';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ExternalLink } from '@/components/external-link';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { PubPhoto } from '@/components/pub-photo';
import { TickButton } from '@/components/tick-button';
import { Spacing } from '@/constants/theme';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useTheme } from '@/hooks/use-theme';
import { distanceMetres, formatDistance, REVEAL_METRES } from '@/lib/geo';
import { openExternal } from '@/lib/open-external';
import { PUBS, areaSlug, pubBySlug } from '@/lib/pubs';
import { useIsKnown, useLocation } from '@/state/location';
import { useFriends } from '@/state/friends';
import { useTracker } from '@/state/tracker';

/** One static page per public pub; secret pubs get no page in the HTML, so they stay secret. */
export async function generateStaticParams(): Promise<Record<string, string>[]> {
  return PUBS.filter((p) => !p.secret).map((p) => ({ slug: p.slug }));
}

export function generateMetadata(_req: unknown, params: { slug: string }): Metadata {
  const pub = pubBySlug(params.slug);
  if (!pub || pub.secret) return { title: 'Secret pub · Cardiff Pubs' };
  return {
    title: `${pub.name}, ${pub.area} · Cardiff Pubs`,
    description: `${pub.name} in ${pub.area}, Cardiff. Tick it off on Cardiff Pubs.`,
  };
}

export default function PubScreen() {
  const theme = useTheme();
  const { friends } = useFriends();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { ticks } = useTracker();
  const { position } = useLocation();
  const isKnown = useIsKnown();
  const pub = pubBySlug(slug);
  useDocumentTitle(pub && isKnown(pub, !!ticks[pub.id]) ? pub.name : 'Secret pub');

  if (!pub) {
    return (
      <Screen title="Pub not found" tabBar={false}>
        <Link href="/search">
          <ThemedText type="defaultBold">Back to the pub list ›</ThemedText>
        </Link>
      </Screen>
    );
  }

  if (!isKnown(pub, !!ticks[pub.id])) {
    return (
      <Screen title="Secret pub" tabBar={false}>
        <Stack.Screen options={{ title: 'Secret pub' }} />
        <ThemedText themeColor="textSecondary">
          A secret pub hides in {pub.area}. Get within {REVEAL_METRES} m and tap the locate button
          on the map to reveal it.
        </ThemedText>
      </Screen>
    );
  }

  const friendsHere = friends.filter((f) => f.ticks[pub.id]);
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${pub.lat},${pub.lon}&travelmode=walking`;
  const osm = pub.osmId ? `https://www.openstreetmap.org/${pub.osmId}` : null;
  const distance = position ? formatDistance(distanceMetres(position, pub)) : null;

  return (
    <Screen tabBar={false}>
      <Stack.Screen options={{ title: pub.name }} />
      <View style={{ gap: Spacing.one }}>
        {pub.secret ? (
          <ThemedText type="smallBold" style={{ color: theme.secret }}>
            ✦ SECRET PUB
          </ThemedText>
        ) : null}
        <ThemedText type="title" role="heading" aria-level={1}>
          {pub.name}
        </ThemedText>
        <Link href={{ pathname: '/area/[slug]', params: { slug: areaSlug(pub.area) } }}>
          <ThemedText type="defaultBold" style={{ color: theme.brand }}>
            {pub.area} ›
          </ThemedText>
        </Link>
      </View>

      <PubPhoto pubId={pub.id} />
      <TickButton pub={pub} />
      {friendsHere.length ? (
        <ThemedText themeColor="textSecondary">
          Also ticked by {friendsHere.map((f) => f.name).join(', ')}
        </ThemedText>
      ) : null}

      <View style={styles.facts}>
        <ThemedText selectable>
          {[pub.address, pub.postcode].filter(Boolean).join(', ') || 'Address not known yet'}
        </ThemedText>
        {distance ? <ThemedText themeColor="textSecondary">{distance} from you</ThemedText> : null}
        {pub.studentsOnly ? (
          <ThemedText themeColor="textSecondary">
            🎓 Students only. Counts in student mode.
          </ThemedText>
        ) : null}
      </View>

      <Button kind="primary" label="Walking directions" onPress={() => openExternal(directions)} />
      {pub.website ? (
        <Button label="Website and opening hours" onPress={() => openExternal(pub.website)} />
      ) : null}
      {osm ? (
        <ExternalLink href={osm as never}>
          <ThemedText type="small" style={{ color: theme.brand }}>
            See it on OpenStreetMap ›
          </ThemedText>
        </ExternalLink>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  facts: { gap: Spacing.one },
});
