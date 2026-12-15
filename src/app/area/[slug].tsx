import { Link, Stack, useLocalSearchParams } from 'expo-router';
import type { Metadata } from 'expo-router/server';
import { useMemo } from 'react';
import { View } from 'react-native';

import { ProgressBar } from '@/components/progress-bar';
import { PubRow } from '@/components/pub-row';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { areaProgress, countedPubs } from '@/lib/progress';
import { AREAS, PUBS, areaFromSlug, areaSlug } from '@/lib/pubs';
import { useIsKnown } from '@/state/location';
import { useTracker } from '@/state/tracker';

export async function generateStaticParams(): Promise<Record<string, string>[]> {
  return AREAS.map((a) => ({ slug: areaSlug(a) }));
}

export function generateMetadata(_req: unknown, params: { slug: string }): Metadata {
  const area = areaFromSlug(params.slug) ?? 'Area';
  return { title: `Pubs in ${area} · Cardiff Pubs`, description: `Every pub in ${area}, Cardiff.` };
}

export default function AreaScreen() {
  const theme = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { ticks, settings } = useTracker();
  const isKnown = useIsKnown();
  const area = areaFromSlug(slug);

  const pubs = useMemo(
    () => countedPubs(PUBS, settings.studentMode).filter((p) => p.area === area),
    [area, settings.studentMode],
  );
  if (!area) {
    return (
      <Screen title="Area not found" tabBar={false}>
        <Link href="/areas">
          <ThemedText type="defaultBold">Back to areas ›</ThemedText>
        </Link>
      </Screen>
    );
  }
  const row = areaProgress([area], PUBS, ticks, settings.studentMode)[0];
  const known = pubs.filter((p) => isKnown(p, !!ticks[p.id]));

  return (
    <Screen title={area} subtitle={`${row.visited} of ${row.total} visited`} tabBar={false}>
      <Stack.Screen options={{ title: area }} />
      <ProgressBar visited={row.visited} total={row.total} label={`${area} progress`} height={10} />
      {row.secretsLeft ? (
        <ThemedText style={{ color: theme.secret }}>
          ✦ {row.secretsLeft} secret {row.secretsLeft === 1 ? 'pub hides' : 'pubs hide'} here. Get
          close to one on the map to reveal it.
        </ThemedText>
      ) : null}
      <View style={{ gap: Spacing.two }}>
        {known.map((p) => (
          <PubRow key={p.id} pub={p} showArea={false} />
        ))}
        {row.total === 0 ? (
          <ThemedText themeColor="textSecondary">
            No pubs on the list here yet. Know one? Suggesting pubs is coming soon.
          </ThemedText>
        ) : null}
      </View>
    </Screen>
  );
}
