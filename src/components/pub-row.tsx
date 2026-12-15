import { Link } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { TickButton } from '@/components/tick-button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Pub } from '@/lib/pubs';

export const PubRow = memo(function PubRow({
  pub,
  showArea = true,
  distance,
}: {
  pub: Pub;
  showArea?: boolean;
  distance?: string;
}) {
  const theme = useTheme();
  const meta = [showArea ? pub.area : null, pub.address || pub.postcode, distance]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={[styles.row, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      <TickButton pub={pub} compact />
      <Link href={{ pathname: '/pub/[slug]', params: { slug: pub.slug } }} asChild>
        <Pressable style={styles.text}>
          <ThemedText type="defaultBold" numberOfLines={1}>
            {pub.name}
            {pub.studentsOnly ? '  🎓' : ''}
            {pub.secret ? '  ✦' : ''}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {meta}
          </ThemedText>
        </Pressable>
      </Link>
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingLeft: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 64,
  },
  text: { flex: 1, paddingVertical: Spacing.two, paddingRight: Spacing.three, gap: 2 },
});
