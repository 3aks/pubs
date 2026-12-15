import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Pub } from '@/lib/pubs';
import { useTracker } from '@/state/tracker';

export function formatTickDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** The main action: tick a pub as visited, or undo it. Writes to the phone instantly. */
export function TickButton({ pub, compact = false }: { pub: Pub; compact?: boolean }) {
  const theme = useTheme();
  const { ticks, toggleTick } = useTracker();
  const date = ticks[pub.id];
  const visited = !!date;

  if (compact) {
    return (
      <Pressable
        role="button"
        aria-pressed={visited}
        aria-label={`Visited ${pub.name}`}
        hitSlop={8}
        onPress={() => toggleTick(pub.id)}
        style={({ pressed }) => [
          styles.compact,
          {
            backgroundColor: visited ? theme.visited : 'transparent',
            borderColor: visited ? theme.visited : theme.border,
            transform: [{ scale: pressed ? 0.92 : 1 }],
          },
        ]}>
        {visited ? <Icon ios="checkmark" material="check" size={20} color={theme.background} /> : null}
      </Pressable>
    );
  }

  return (
    <View style={{ gap: Spacing.one }}>
      <Pressable
        role="button"
        aria-pressed={visited}
        aria-label={visited ? 'Visited' : "I've been here"}
        onPress={() => toggleTick(pub.id)}
        style={({ pressed }) => [
          styles.big,
          {
            backgroundColor: visited ? theme.visitedSoft : theme.brand,
            borderColor: visited ? theme.visited : theme.brand,
            transform: [{ scale: pressed ? 0.98 : 1 }],
          },
        ]}>
        <Icon
          ios={visited ? 'checkmark.circle.fill' : 'circle'}
          material={visited ? 'check_circle' : 'radio_button_unchecked'}
          color={visited ? theme.visited : theme.onBrand}
        />
        <ThemedText type="defaultBold" style={{ color: visited ? theme.text : theme.onBrand }}>
          {visited ? 'Visited' : "I've been here"}
        </ThemedText>
      </Pressable>
      {visited ? (
        <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
          Ticked {formatTickDate(date)} · tap again to undo
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  compact: {
    width: 32,
    height: 32,
    borderRadius: Radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  big: {
    minHeight: 52,
    borderRadius: Radius.medium,
    borderWidth: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
});
