import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing, TabBarHeight } from '@/constants/theme';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useTheme } from '@/hooks/use-theme';

/** Scrolling page with a large title, centred to a readable width, clear of the tab bar. */
export function Screen({
  title,
  subtitle,
  children,
  scroll = true,
  tabBar = true,
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  scroll?: boolean;
  tabBar?: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  useDocumentTitle(title);
  const bottom = (tabBar && Platform.OS === 'web' ? TabBarHeight : 0) + insets.bottom + Spacing.four;
  const body = (
    <View style={styles.inner}>
      {title ? (
        <View style={styles.header}>
          <ThemedText type="title" role="heading" aria-level={1}>
            {title}
          </ThemedText>
          {subtitle ? <ThemedText themeColor="textSecondary">{subtitle}</ThemedText> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
  const pad = { paddingTop: insets.top + Spacing.three, paddingBottom: bottom };
  return scroll ? (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[styles.content, pad]}
      keyboardShouldPersistTaps="handled">
      {body}
    </ScrollView>
  ) : (
    <View style={[styles.content, pad, { flex: 1, backgroundColor: theme.background }]}>{body}</View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Spacing.three, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three, flex: 1 },
  header: { gap: Spacing.one, marginBottom: Spacing.one },
});
