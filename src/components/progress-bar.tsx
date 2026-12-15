import { StyleSheet, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fraction } from '@/lib/progress';

export function ProgressBar({
  visited,
  total,
  label,
  height = 8,
}: {
  visited: number;
  total: number;
  label: string;
  height?: number;
}) {
  const theme = useTheme();
  const f = fraction(visited, total);
  const done = total > 0 && visited >= total;
  return (
    <View
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={visited}
      style={[styles.track, { height, backgroundColor: theme.track }]}>
      <View
        style={[
          styles.fill,
          { width: `${f * 100}%`, backgroundColor: done ? theme.visited : theme.brand },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: '100%', borderRadius: Radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.pill },
});
