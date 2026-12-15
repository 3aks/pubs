import {
  TabList,
  TabSlot,
  TabTrigger,
  Tabs,
  type TabListProps,
  type TabTriggerSlotProps,
} from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { TabBarHeight } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const TABS = [
  { name: 'index', href: '/', label: 'Map', ios: 'map', material: 'map' },
  { name: 'areas', href: '/areas', label: 'Areas', ios: 'square.grid.2x2', material: 'grid_view' },
  { name: 'search', href: '/search', label: 'Pubs', ios: 'magnifyingglass', material: 'search' },
  { name: 'settings', href: '/settings', label: 'You', ios: 'person', material: 'person' },
] as const;

export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <BottomBar>
          {TABS.map((t) => (
            <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
              <TabButton icon={t}>{t.label}</TabButton>
            </TabTrigger>
          ))}
        </BottomBar>
      </TabList>
    </Tabs>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'> & {
    icon: { ios: string; material: string };
  };

function TabButton({ children, isFocused, icon, ...props }: TabButtonProps) {
  const theme = useTheme();
  const color = isFocused ? theme.brand : theme.textSecondary;
  return (
    <Pressable
      {...props}
      aria-current={isFocused ? 'page' : undefined}
      style={({ pressed }) => [styles.tab, pressed && { opacity: 0.6 }]}>
      <Icon ios={icon.ios} material={icon.material} color={color} size={24} />
      <ThemedText type="smallBold" style={{ color, fontSize: 12, lineHeight: 16 }}>
        {children}
      </ThemedText>
    </Pressable>
  );
}

function BottomBar(props: TabListProps) {
  const theme = useTheme();
  return (
    <View
      {...props}
      role="navigation"
      aria-label="Main"
      style={[
        styles.bar,
        { backgroundColor: theme.background, borderTopColor: theme.border },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    // Tab bar sits above the home indicator.
    paddingBottom: 'env(safe-area-inset-bottom, 0px)' as unknown as number,
    zIndex: 10,
  },
  tab: {
    flex: 1,
    height: TabBarHeight,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
});
