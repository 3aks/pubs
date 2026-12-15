import { Link } from 'expo-router';

import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';

/** The store apps get a native map (react-native-maps) in week 12; the web app uses MapLibre. */
export function PubMap() {
  return (
    <Screen title="Map">
      <ThemedText themeColor="textSecondary">
        The map arrives with the store version. Until then, use the pub list.
      </ThemedText>
      <Link href="/search">
        <ThemedText type="defaultBold">Open the pub list ›</ThemedText>
      </Link>
    </Screen>
  );
}
