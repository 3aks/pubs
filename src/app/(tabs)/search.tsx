import type { Metadata } from 'expo-router/server';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Chip } from '@/components/chip';
import { PubRow } from '@/components/pub-row';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { distanceMetres, formatDistance } from '@/lib/geo';
import { countedPubs } from '@/lib/progress';
import { AREAS, PUBS } from '@/lib/pubs';
import { searchPubs, type VisitFilter } from '@/lib/search';
import { useIsKnown, useLocation } from '@/state/location';
import { useTracker } from '@/state/tracker';

const VISIT: { value: VisitFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'not-visited', label: 'Not visited' },
  { value: 'visited', label: 'Visited' },
];

export function generateMetadata(): Metadata {
  return { title: 'Pubs · Cardiff Pubs' };
}

export default function SearchScreen() {
  const theme = useTheme();
  const { ticks, settings } = useTracker();
  const { position } = useLocation();
  const isKnown = useIsKnown();
  const [text, setText] = useState('');
  const [visit, setVisit] = useState<VisitFilter>('all');
  const [area, setArea] = useState<string | null>(null);

  const results = useMemo(() => {
    const list = searchPubs(
      countedPubs(PUBS, settings.studentMode),
      ticks,
      { text, area, visit },
      (p) => isKnown(p, !!ticks[p.id]),
    );
    return position
      ? [...list].sort((a, b) => distanceMetres(position, a) - distanceMetres(position, b))
      : list;
    // isKnown reads revealed secrets from context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, area, visit, ticks, settings.studentMode, position]);

  return (
    <Screen title="Pubs">
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Search name, street or postcode"
        placeholderTextColor={theme.textSecondary}
        aria-label="Search pubs"
        inputMode="search"
        enterKeyHint="search"
        autoCorrect={false}
        style={[
          styles.input,
          { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}
      />
      <View role="group" aria-label="Visited filter" style={styles.chips}>
        {VISIT.map((v) => (
          <Chip key={v.value} label={v.label} selected={visit === v.value} onPress={() => setVisit(v.value)} />
        ))}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        role="group"
        aria-label="Area filter"
        contentContainerStyle={styles.chips}>
        <Chip label="All areas" selected={area === null} onPress={() => setArea(null)} />
        {AREAS.map((a) => (
          <Chip key={a} label={a} selected={area === a} onPress={() => setArea(a)} />
        ))}
      </ScrollView>
      <ThemedText type="small" themeColor="textSecondary" aria-live="polite">
        {results.length} {results.length === 1 ? 'pub' : 'pubs'}
        {position ? ' · nearest first' : ''}
      </ThemedText>
      <View style={styles.list}>
        {results.map((p) => (
          <PubRow
            key={p.id}
            pub={p}
            distance={position ? formatDistance(distanceMetres(position, p)) : undefined}
          />
        ))}
        {results.length === 0 ? (
          <ThemedText themeColor="textSecondary" style={{ textAlign: 'center', padding: Spacing.four }}>
            No pubs match. Missing one? Adding pubs is coming soon.
          </ThemedText>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    borderRadius: Radius.medium,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    fontSize: 16,
  },
  chips: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  list: { gap: Spacing.two },
});
