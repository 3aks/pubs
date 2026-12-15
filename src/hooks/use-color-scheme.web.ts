import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

import { getThemePref, subscribeThemePref, type ThemePref } from '@/lib/theme-pref';

function subscribeSystem(onStoreChange: () => void) {
  const subscription = Appearance.addChangeListener(onStoreChange);
  return () => subscription.remove();
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(subscribeThemePref, getThemePref, () => 'system');
}

export function useColorScheme() {
  // Match the server's fallback during hydration before reading the browser's color scheme.
  const system = useSyncExternalStore(subscribeSystem, Appearance.getColorScheme, () => 'light');
  const pref = useThemePref();
  return pref === 'system' ? system : pref;
}
