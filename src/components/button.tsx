import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Button({
  label,
  onPress,
  kind = 'secondary',
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary';
  accessibilityHint?: string;
}) {
  const theme = useTheme();
  const primary = kind === 'primary';
  return (
    <Pressable
      role="button"
      onPress={onPress}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: primary ? theme.brand : theme.background,
          borderColor: primary ? theme.brand : theme.border,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
      ]}>
      <ThemedText type="defaultBold" style={{ color: primary ? theme.onBrand : theme.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: Radius.medium,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
});
