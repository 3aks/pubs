import { Link } from 'expo-router';

import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';

export default function NotFound() {
  return (
    <Screen title="Last orders" subtitle="This page doesn't exist." tabBar={false}>
      <Link href="/">
        <ThemedText type="defaultBold">Back to the map ›</ThemedText>
      </Link>
    </Screen>
  );
}
